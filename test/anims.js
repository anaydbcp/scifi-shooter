// Preview of the fighters' animations. Open /test/anims.html with the dev server running.
// window.clips() draws the raw clips, window.states() the finished fighter, both as contact sheets.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { kit, load } from '../src/kit.js';
import { Actor } from '../src/actors.js';
import { F } from '../shared/config.js';

const gl = new THREE.WebGLRenderer({ antialias: true }); document.body.prepend(gl.domElement); gl.setSize(innerWidth, innerHeight); gl.setPixelRatio(1);
const tags = document.querySelector('#tags'), body = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/character.glb'); if ('body' in kit) await load(() => {}); else kit.body = body; let scene, cam, grid;
let crowd = null;
function fresh(cols, rows, w = 1.9, h = 2.1) {
  crowd = null;
  scene = new THREE.Scene(); scene.background = new THREE.Color('#c9d6dc'); scene.add(new THREE.HemisphereLight('#ffffff', '#7a8a8f', 2)); const sun = new THREE.DirectionalLight('#fff', 2); sun.position.set(3, 6, 5); scene.add(sun); tags.textContent = '';
  const k = Math.max(cols * w / innerWidth, rows * h / innerHeight), W = innerWidth * k, H = innerHeight * k; cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, .1, 400); cam.position.set(0, 0, 100); grid = { at: (c, r) => [-W / 2 + (c + .5) * w, H / 2 - (r + 1) * h + .15], tag(text, c, r) { const s = document.createElement('span'); s.textContent = text; s.style.left = c * w / k + 4 + 'px'; s.style.top = r * h / k + 3 + 'px'; tags.append(s); } };
  for (let r = 0; r < rows; r++) { const l = new THREE.Mesh(new THREE.BoxGeometry(W, .01, .01), new THREE.MeshBasicMaterial({ color: '#40545e' })); l.position.set(0, grid.at(0, r)[1], -3); scene.add(l); }
}
const shoot = () => { cam.updateMatrixWorld(); gl.render(scene, cam); };
/** The raw clips: a column per moment. */
window.clips = (names, { cols = 6, turn = -.9, per = 1, from = 0, to = 1 } = {}) => {
  fresh(cols * per, Math.ceil(names.length / per)); names.forEach((name, i) => { const r = Math.floor(i / per), c0 = (i % per) * cols, clip = body.animations.find((c) => c.name === name); if (!clip) return grid.tag('missing ' + name, c0, r); for (let c = 0; c < cols; c++) {
    const b = clone(body.scene); b.traverse((o) => { o.frustumCulled = false; }); const m = new THREE.AnimationMixer(b), a = m.clipAction(clip); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.play(); m.setTime(clip.duration * (from + (to - from) * c / (cols - 1)) * .999); const [x, y] = grid.at(c0 + c, r); b.position.set(x, y, 0); b.rotation.y = turn; scene.add(b);
  } grid.tag(`${name} ${clip.duration.toFixed(2)}s`, c0, r); }); shoot();
};
const G = F.alive | F.ground, STATES = {
  idle: {}, walk: { v: 2 }, aimwalk: { v: 4, f: F.aim }, run: { v: 7.5 }, back: { v: 7.5, go: 180 }, left: { v: 7.5, go: 90 }, right: { v: 7.5, go: -90 }, slant: { v: 7.5, go: 45 }, backslant: { v: 7.5, go: 135 },
  dash: { v: 27, f: F.dash, len: .18 }, dashleft: { v: 27, f: F.dash, go: 90, len: .18 }, dashback: { v: 27, f: F.dash, go: 180, len: .18 }, jump: { jump: 1 }, aim: { f: F.aim }, up: { pitch: .7 }, down: { pitch: -.7 }, steepup: { pitch: 1.3 }, steepdown: { pitch: -1.3 },
  fire: { act: 'fire', len: .5 }, bolt: { act: 'fire', len: 1.25 }, reload0: { f: F.reload, len: 2.6 }, reload1: { f: F.reload, len: 1.6 }, reload2: { f: F.reload, len: 1.25 }, runload: { v: 7.5, f: F.reload, len: 1.6 }, hurt: { act: 'hurt', len: .35 }, wave: { f: F.wave }, calm: { calm: 1 }, fall: { act: 'fall', len: 1.8 }, switch: { swap: 1, len: .4 }, land: { jump: 1, len: 1.3 } };
/** One fighter run forward `t` seconds into a state. */
function play(name, t, { weapon = 0, color = 0, yaw = 0, death } = {}) {
  const S = STATES[name], a = new Actor(scene, { name: '', self: true, color, scale: 1, max: 100 }), dt = 1 / 60; if (S.calm) a.calm = true; a.hold(S.swap ? (weapon + 1) % 3 : weapon); a.snap(0, 0, 0, yaw); let x = 0, z = 0; const go = yaw + (S.go || 0) * Math.PI / 180, v = S.v || 0, lead = S.act || S.len ? .7 : 1.2, quiet = S.f & (F.reload | F.dash) ? S.f : 0;
  for (let i = 0; i < Math.round((lead + t) / dt); i++) { const now = i * dt - lead; x += Math.sin(go) * v * dt; z += Math.cos(go) * v * dt; let y = 0, air = false; if (S.jump && now > 0) { y = Math.max(0, 8.5 * now - 13 * now * now); air = y > 0; } a.flags = (air ? F.alive : G) | (quiet && now < 0 ? 0 : S.f || 0); if (S.act && now >= 0 && now < dt) { a[S.act](); if (S.act === 'fall' && death !== undefined) { a.death.stop(); a.death = a.deaths[death]; a.death.reset().play(); a.death.timeScale = 1.25; } } if (S.swap && now >= 0 && now < dt) a.hold(weapon); a.place(x, y, z, yaw, S.pitch || 0, dt); a.update(dt); } return a;
}
/** Finished fighters: list is [state, options], a column per moment. */
window.states = (list, { cols = 6, turn = -.9, per = 1, w, h } = {}) => {
  fresh(cols * per, Math.ceil(list.length / per), w, h); list.forEach(([name, o = {}], i) => { const r = Math.floor(i / per), c0 = (i % per) * cols, S = STATES[name], len = S.len || (S.jump ? .9 : S.v ? 2.27 / Math.max(S.v, 2.27) * .9 : 1); for (let c = 0; c < cols; c++) { const a = play(name, len * c / (cols - 1), o), [x, y] = grid.at(c0 + c, r), g = new THREE.Group(); g.position.set(x, y, 0); g.rotation.y = o.turn ?? turn; scene.add(g); a.root.position.x = a.root.position.z = 0; g.add(a.root);
    if (o.ray && a.alive) { const [mx, my, mz] = [a.muzzle(), 0][0], p = S.pitch || 0, m = new THREE.Mesh(new THREE.BoxGeometry(.008, .008, 1.2).translate(0, 0, .6), new THREE.MeshBasicMaterial({ color: '#ff2a2a' })); g.updateMatrixWorld(true); a.guns[a.weapon].updateWorldMatrix(true, false); const l = g.worldToLocal(new THREE.Vector3(...a.muzzle())); m.position.copy(l); m.rotation.set(-p, 0, 0); g.add(m); } } grid.tag(`${name} ${o.tag || ''}`, c0, r); }); shoot();
};
/** How far the barrel is off the look, in degrees, over a state. */
window.barrel = (name, o = {}) => { fresh(1, 1); const out = []; for (let c = 0; c < 6; c++) { const a = play(name, c * .13, { yaw: .6, ...o }), d = new THREE.Vector3(0, 0, 1).applyQuaternion(a.guns[a.weapon].getWorldQuaternion(new THREE.Quaternion())), p = STATES[name].pitch || 0; out.push(+(d.angleTo(new THREE.Vector3(Math.sin(.6) * Math.cos(p), Math.sin(p), Math.cos(.6) * Math.cos(p))) * 57.3).toFixed(1)); } return [name, ...out]; };
/** Height of the middle of the head over time. */
window.head = (name, o = {}) => { fresh(1, 1); return [name, ...[0, .05, .1, .15, .2, .4].map((t) => { const a = play(name, t, o); return +(a.b.Head.getWorldPosition(new THREE.Vector3()).y + .125).toFixed(2); })]; };
/** Milliseconds a frame for ten fighters doing different things. */
window.speed = () => { fresh(10, 1); const who = Object.keys(STATES).slice(0, 10).map((n, i) => { const a = play(n, .2, { weapon: i % 3, color: i % 8 }); a.S = STATES[n]; return a; }), t0 = performance.now(); for (let i = 0; i < 300; i++) for (const a of who) { a.place(a.x, a.y, a.z + .09, a.yaw, .2, 1 / 60); a.update(1 / 60); } const cpu = (performance.now() - t0) / 300, c = gl.getContext(), px = new Uint8Array(4), t1 = performance.now(); for (let i = 0; i < 60; i++) { for (const a of who) a.update(1 / 60); shoot(); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px); } return { animateMs: +cpu.toFixed(3), animateAndDrawMs: +((performance.now() - t1) / 60).toFixed(2), triangles: gl.info.render.triangles }; };
/** The same pose in every colour. */
window.colours = (name = 'idle', o = {}) => { fresh(8, 1, 1.1, 2); for (let i = 0; i < 8; i++) { const a = play(name, .2, { ...o, color: i, weapon: i % 3 }), [x, y] = grid.at(i, 0); a.root.position.set(x, y, 0); } shoot(); };
window.info = () => { const b = clone(body.scene), o = []; b.updateMatrixWorld(true); b.traverse((n) => o.push(`${n.type}:${n.name}`)); const box = new THREE.Box3().setFromObject(b); return { nodes: o.filter((n) => !n.startsWith('Bone')), bones: o.filter((n) => n.startsWith('Bone')).map((n) => n.slice(5)), y: [box.min.y, box.max.y], clips: body.animations.map((c) => `${c.name} ${c.duration.toFixed(2)}`) }; };
/** Everything at once, moving. */
window.live = () => { const names = Object.keys(STATES); fresh(9, Math.ceil(names.length / 9) * 1, 1.9, 2.2); const list = names.map((n, i) => { const a = new Actor(scene, { name: '', self: true, color: i % 8, scale: 1, max: 100 }), g = new THREE.Group(), [x, y] = grid.at(i % 9, Math.floor(i / 9)); g.position.set(x, y, 0); g.rotation.y = -.7; scene.add(g); g.add(a.root); grid.tag(n, i % 9, Math.floor(i / 9)); a.hold(/1$/.test(n) ? 1 : /2$/.test(n) ? 2 : /reload0|bolt|aim/.test(n) ? 0 : i % 3); if (STATES[n].calm) a.calm = true; return { a, g, S: STATES[n], t: 0, x: 0, z: 0 }; }); crowd = { list, last: performance.now() }; const mine = crowd;
  const frame = (now) => { if (crowd !== mine) return; requestAnimationFrame(frame); const dt = Math.min(.05, (now - mine.last) / 1000); mine.last = now; if (dt <= 0) return; for (const o of list) { const { a, S } = o, len = (S.len || (S.jump ? 1.2 : 0)) + .6, was = o.t; if (S.len || S.jump) o.t = (o.t + dt) % len; const go = (S.go || 0) * Math.PI / 180, on = !(S.len || S.jump) || o.t < len - .6; o.x += Math.sin(go) * (S.v || 0) * dt; o.z += Math.cos(go) * (S.v || 0) * dt; const y = S.jump ? Math.max(0, 8.5 * o.t - 13 * o.t * o.t) : 0; a.flags = (y > 0 ? F.alive : G) | (on || S.act ? S.f || 0 : 0); if (o.t < was) { if (!a.alive) a.rise(); if (S.act) a[S.act](); if (S.swap) a.hold((a.weapon + 1) % 3); } a.place(o.x, y, o.z, 0, S.pitch || 0, dt); scene.add(a.root); a.update(dt); o.g.add(a.root); a.root.position.x = a.root.position.z = 0; } shoot(); }; requestAnimationFrame(frame); };
window.live(); window.ready = true;
