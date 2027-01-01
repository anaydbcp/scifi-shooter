// Makes public/models/character.glb: the mannequin from Quaternius' Universal Animation Library (CC0) with the clips the game uses.
// Usage: node tools/build-character.mjs <UAL1_Standard.glb>
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, dedup, prune, quantize } from '@gltf-transform/functions';

const KEEP = process.env.ALL ? null : new Set(['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Pistol_Idle_Loop', 'Pistol_Shoot', 'Pistol_Reload', 'Hit_Chest', 'Hit_Head', 'Death01']);
const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS), doc = await io.read(process.argv[2]), R = doc.getRoot();
for (const p of R.listMeshes().flatMap((m) => m.listPrimitives())) for (const s of ['TEXCOORD_0', 'TEXCOORD_1']) p.setAttribute(s, null);   // nothing on it is textured
for (const a of R.listAnimations()) {
  if (KEEP && !KEEP.has(a.getName())) { for (const s of a.listSamplers()) s.dispose(); for (const c of a.listChannels()) c.dispose(); a.dispose(); continue; }
  // Only the turns matter, and where the hips are; the rest never changes
  for (const c of a.listChannels()) { const n = c.getTargetNode()?.getName() || '', path = c.getTargetPath(); if (path === 'scale' || (path === 'translation' && n !== 'pelvis') || /leaf/.test(n) || n === 'root') { const s = c.getSampler(); c.dispose(); s.dispose(); } }
}

// ---- clips the library lacks, posed from the ones it has
globalThis.self ??= globalThis; const file = readFileSync(process.argv[2]), src = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), ''), rig = src.scene, mixer = new THREE.AnimationMixer(rig), bone = {}, bind = {};
rig.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.bones.forEach((b, i) => { bone[b.name] = b; bind[b.name] = new THREE.Quaternion().setFromRotationMatrix(o.skeleton.boneInverses[i].clone().invert()); }); });
const V = (...v) => new THREE.Vector3(...v), turn = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * Math.PI / 180, y * Math.PI / 180, z * Math.PI / 180, 'YXZ')), world = (n) => bone[n].getWorldQuaternion(new THREE.Quaternion()), place = (n) => bone[n].getWorldPosition(V());
const face = (n, q) => { bone[n].quaternion.copy(bone[n].parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); rig.updateMatrixWorld(true); };
const hips = (v) => { bone.pelvis.position.copy(bone.pelvis.parent.worldToLocal(v.clone())); rig.updateMatrixWorld(true); };
const pose = (name, at) => { mixer.stopAllAction(); const c = src.animations.find((k) => k.name === name); mixer.clipAction(c).reset().play(); mixer.setTime(Math.min(c.duration * .9999, c.duration * at)); rig.updateMatrixWorld(true); };
/** Put an ankle somewhere, knee towards `knee`, sole turned by `sole` from flat. */
const leg = (s, to, knee, sole) => { const h = place('thigh_' + s), l1 = .4, l2 = .429, d = to.clone().sub(h), L = Math.min(d.length(), (l1 + l2) * .999); d.normalize(); const k = knee.clone().addScaledVector(d, -knee.dot(d)).normalize(), c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), K = h.clone().addScaledVector(d, c * l1).addScaledVector(k, Math.sqrt(Math.max(0, 1 - c * c)) * l1), end = h.clone().addScaledVector(d, L), y = V(0, 1, 0); for (const [n, a, b] of [['thigh_' + s, h, K], ['calf_' + s, K, end]]) { const q = world(n); face(n, new THREE.Quaternion().setFromUnitVectors(y.clone().applyQuaternion(q), b.clone().sub(a).normalize()).multiply(q)); } face('foot_' + s, sole); };
const TURNS = Object.keys(bone).filter((n) => n !== 'root' && !/leaf/.test(n)), snap = () => Object.fromEntries([...TURNS.map((n) => [n, bone[n].quaternion.toArray()]), ['at', bone.pelvis.position.toArray()]]);
const buf = R.listBuffers()[0], node = Object.fromEntries(R.listNodes().map((n) => [n.getName(), n]));
const write = (name, keys) => { const a = doc.createAnimation(name), t = doc.createAccessor().setType('SCALAR').setArray(Float32Array.from(keys, (k) => k[0])).setBuffer(buf); const add = (n, path, w, get) => { const arr = new Float32Array(keys.length * w); let last; keys.forEach(([, p], i) => { let v = get(p); if (w === 4 && last && v.reduce((z, x, k) => z + x * last[k], 0) < 0) v = v.map((x) => -x); arr.set(v, i * w); last = v; }); const s = doc.createAnimationSampler().setInput(t).setOutput(doc.createAccessor().setType('VEC' + w).setArray(arr).setBuffer(buf)).setInterpolation('LINEAR'); a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node[n]).setTargetPath(path).setSampler(s)); }; for (const n of TURNS) add(n, 'rotation', 4, (p) => p[n]); add('pelvis', 'translation', 3, (p) => p.at); };

// Crouch walk: the library's is a slow creep, so take longer steps and quicker ones
{ const keys = [], N = 30, WIDER = 1.6, TIME = 1; for (let i = 0; i <= N; i++) { pose('Crouch_Fwd_Loop', i / N); const mid = place('pelvis').z + .12, feet = ['l', 'r'].map((s) => [s, place('foot_' + s), world('foot_' + s)]); for (const [s, p, q] of feet) { p.z = mid + (p.z - mid) * WIDER; leg(s, p, V(s === 'l' ? .25 : -.25, .3, 1), q); } keys.push([i / N * TIME, snap()]); } write('Crouch_Walk', keys); }
// Slide: sat low and leaning back, left leg out in front, right leg folded under
{ const keys = []; for (const [t, k] of [[0, 0], [.35, 1], [.7, 0]]) { pose('Sitting_Idle_Loop', 0); hips(V(0, .27 + k * .012, -.2)); face('pelvis', turn(-30 - k * 2, -14).multiply(bind.pelvis)); leg('l', V(.13, .13 + k * .02, .58), V(.25, 1, .2), turn(-48, 6).multiply(bind.foot_l)); leg('r', V(-.1, .11, -.02), V(-1, .55, .9), turn(128, 18).multiply(bind.foot_r)); keys.push([t, snap()]); } write('Slide', keys); }
// Falling on the face: knees give way, then flat out (the swimmer's pose, on the floor)
{ const keys = []; pose('Idle_Loop', 0); const up = snap(); pose('Jump_Start', 0); const down = snap(); pose('Swim_Fwd_Loop', .5); hips(V(.02, .18, .62)); const flat = snap(); const mix = (a, b, k) => Object.fromEntries(Object.keys(a).map((n) => [n, n === 'at' ? a[n].map((v, i) => v + (b[n][i] - v) * k) : new THREE.Quaternion(...a[n]).slerp(new THREE.Quaternion(...b[n]), k).toArray()])); const put = (p) => { for (const n of TURNS) bone[n].quaternion.fromArray(p[n]); bone.pelvis.position.fromArray(p.at); rig.updateMatrixWorld(true); }; put(mix(down, flat, .34)); hips(V(.02, .44, .02)); for (const s of ['l', 'r']) leg(s, V(s === 'l' ? .14 : -.14, .09, -.42), V(0, -.2, 1), turn(108).multiply(bind['foot_' + s])); const kneel = snap(); keys.push([0, up], [.12, mix(up, down, .35)], [.34, mix(up, down, .95)], [.48, kneel], [.58, mix(kneel, flat, .3)], [.74, flat], [.79, mix(flat, kneel, .07)], [.88, flat], [1, flat]); write('Death_Front', keys); }
// The library's fall, mirrored
{ const other = (n) => n.replace(/_(l|r)$/, (m) => m === '_l' ? '_r' : '_l'), keys = [], N = 60; for (let i = 0; i <= N; i++) { pose('Death01', i / N); const W = Object.fromEntries(TURNS.map((n) => { const d = world(n).multiply(bind[n].clone().invert()); return [other(n), new THREE.Quaternion(d.x, -d.y, -d.z, d.w).multiply(bind[other(n)])]; })), p = place('pelvis'); p.x *= -1; hips(p); for (const n of TURNS) face(n, W[n]); keys.push([i / N * 2.4, snap()]); } write('Death_Left', keys); }

await doc.transform(resample({ tolerance: 1e-3 }), quantize({ quantizePosition: 14, quantizeNormal: 8 }));
for (const a of R.listAnimations()) for (const c of a.listChannels()) if (c.getTargetPath() === 'rotation') { const o = c.getSampler().getOutput(); if (o.getArray() instanceof Float32Array) o.setArray(Int16Array.from(o.getArray(), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767))).setNormalized(true); }
await doc.transform(dedup(), prune({ keepLeaves: true }));
const out = process.env.OUT || new URL('../public/models/character.glb', import.meta.url).pathname; await io.write(out, doc); console.log(R.listAnimations().map((a) => a.getName()).join(' '), '\n' + out);
