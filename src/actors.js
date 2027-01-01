// The fighters other people see: body, colours, animation, the weapon in their hands, name tag.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as KIT from './kit.js';
import { WEAPONS, COLORS, TEAMS, F, BODY } from '../shared/config.js';
import { GUNS } from './guns.js';
const { kit } = KIT;

const V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), RAD = Math.PI / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (k) => k * k * (3 - 2 * k), near = (v, to, k) => { const n = v + (to - v) * Math.min(1, k); return Math.abs(n - to) < .002 ? to : n; };
const paints = new Map(); export const dark = new THREE.MeshStandardMaterial({ color: '#232932', roughness: .5, metalness: .25 });
/** A copy of a material that can break up into glowing crumbs. gone: 0 whole, 1 nothing left. */
function crumble(from, gone) {
  const m = from.clone(); m.customProgramCacheKey = () => 'crumble'; m.onBeforeCompile = (s) => { s.uniforms.gone = gone; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAt; uniform float gone; float hs(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float ns(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if (gone > 0.) { float q = ns(vAt * 26.) * .7 + ns(vAt * 61.) * .3, e = gone * 1.15 - .05; if (q < e) discard; gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(2.6, 1.15, .35), 1. - smoothstep(e, e + .1, q)); }`); }; return m;
}
// Parts of a body that can touch the ground, and how thick it is there
const TOUCH = { Head: .11, spine_03: .12, spine_01: .11, pelvis: .11, upperarm_l: .06, upperarm_r: .06, lowerarm_l: .045, lowerarm_r: .045, hand_l: .035, hand_r: .035, index_02_l: .012, index_02_r: .012, calf_l: .06, calf_r: .06, foot_l: .05, foot_r: .05, ball_l: .025, ball_r: .025 };
export const paint = (c) => { if (!paints.has(c)) paints.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: .42, metalness: .05, emissive: c, emissiveIntensity: .14 })); return paints.get(c); };

// Ground covered by one full turn of each walk, so that feet do not slide
const GAITS = { Walk: ['Walk_Loop', .98 * 1.33], Jog: ['Jog_Fwd_Loop', 5.91 * .93], Sprint: ['Sprint_Loop', 8.97 * .67], Creep: ['Crouch_Walk', 2.27] };
const LOW = { Idle: 'Idle_Loop', Crouch: 'Crouch_Idle_Loop', Slide: 'Slide', Leap: 'Jump_Start', Air: 'Jump_Loop', Land: 'Jump_Land' }, HIGH = { hold: 'Pistol_Idle_Loop', shoot: 'Pistol_Shoot', reload: 'Pistol_Reload', sprint: 'Sprint_Loop' }, DEATHS = ['Death01', 'Death_Left', 'Death_Front'];
const MOVED = ['pelvis', 'thigh_l', 'thigh_r', 'spine_01', 'spine_03', 'neck_01', 'Head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'];   // turned by hand after the clips
let R = null;   // clips cut in two at the waist, and how the body stands when it aims straight ahead

function prepare() {
  const body = clone(kit.body.scene), bones = {}, bind = {}; body.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) o.skeleton.bones.forEach((b, i) => { bind[b.name] = Q().setFromRotationMatrix(o.skeleton.boneInverses[i].clone().invert()); }); });
  const above = new Set(); bones.spine_01.traverse((o) => above.add(o.name)); const full = {}, low = {}, high = {}, cut = (c, up) => new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => above.has(t.name.split('.')[0]) === up)); for (const c of kit.body.animations) { full[c.name] = c; low[c.name] = cut(c, false); high[c.name] = cut(c, true); }
  const jolt = ['Hit_Chest', 'Hit_Head'].map((n) => { const c = high[n].clone(); c.tracks = c.tracks.filter((t) => /spine_0[23]|neck|Head|clavicle/.test(t.name)); return THREE.AnimationUtils.makeClipAdditive(c, 0, high.Idle_Loop); });
  const m = new THREE.AnimationMixer(body); m.clipAction(full.Pistol_Idle_Loop).play(); m.setTime(0); body.updateMatrixWorld(true); const stand = {}; for (const n of ['spine_01', 'spine_03', 'neck_01', 'Head', 'hand_r', 'hand_l']) stand[n] = bones[n].getWorldQuaternion(Q()); stand.cup = bones.hand_l.getWorldPosition(V()).sub(bones.hand_r.getWorldPosition(V())); m.stopAllAction(); m.clipAction(full.Idle_Loop).play(); m.setTime(0); body.updateMatrixWorld(true); stand.level = bones.Head.getWorldQuaternion(Q());
  // Hands by where the fingers and the palm face
  const hand = {}; for (const s of ['l', 'r']) { const inv = bind['hand_' + s].clone().invert(); hand[s] = { f: V(s === 'l' ? 1 : -1, 0, 0).applyQuaternion(inv), p: V(0, -1, 0).applyQuaternion(inv) }; hand[s].inv = frame(hand[s].f, hand[s].p).invert(); hand[s].grip = V().addScaledVector(hand[s].f, .085).addScaledVector(hand[s].p, .035); }
  m.stopAllAction(); R = { full, low, high, jolt, stand, hand, chest: stand.spine_03.clone().invert(), fist: stand.hand_r.clone() };
}
/** The shared measurements, for the first-person arms. */
export const rig = () => { if (!R) prepare(); return R; };
const M4 = new THREE.Matrix4(), f1 = V(), f2 = V(), f3 = V();
function frame(f, p) { f1.copy(f).normalize(); f2.copy(p).addScaledVector(f1, -p.dot(f1)).normalize(); f3.crossVectors(f1, f2); return Q().setFromRotationMatrix(M4.makeBasis(f1, f2, f3)); }
const FACE = {}; export const facing = (key, side, f, p) => FACE[key] ??= frame(V(...f), V(...p)).multiply(R.hand[side].inv);

// Small bone tools. Everything is in world space; a bone passes its new place on only when asked.
const qa = Q(), qb = Q(), va = V(), vb = V(), vc = V(), vd = V(), ve = V();
export const fresh = (b) => { b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent.matrixWorld, b.matrix); }, where = (b, v) => v.setFromMatrixPosition(b.matrixWorld), way = (b, q) => q.setFromRotationMatrix(b.matrixWorld);
export const face = (b, q) => { b.quaternion.copy(way(b.parent, qa).invert()).multiply(q); fresh(b); }, spin = (b, q) => face(b, qb.copy(q).multiply(way(b, qa.identity())));
/** Bend an arm so the wrist reaches `to`, elbow towards `hint`. k: how much of it to use. */
export function reach(up, low, hand, to, hint, k) {
  if (k <= 0) return; const s = where(up, va), l1 = .274, l2 = .273, d = vb.copy(to).sub(s), L = clamp(d.length(), .12, (l1 + l2) * .998); d.normalize(); const c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), side = vc.copy(hint).addScaledVector(d, -hint.dot(d)).normalize(), elbow = vd.copy(s).addScaledVector(d, c * l1).addScaledVector(side, Math.sqrt(Math.max(0, 1 - c * c)) * l1), wrist = ve.copy(s).addScaledVector(d, L);
  const point = (b, from, end) => { const q = way(b, Q()), y = f1.copy(Y).applyQuaternion(q), t = f2.copy(end).sub(from).normalize(), want = Q().setFromUnitVectors(y, t).multiply(q); face(b, k < 1 ? q.slerp(want, k) : want); }; point(up, s, elbow); fresh(low); point(low, where(low, f3), wrist); fresh(hand);
}
/** Follow a list of [moment, value...] */
export const path = (keys, t) => { let i = 1; while (i < keys.length - 1 && keys[i][0] < t) i++; const a = keys[i - 1], b = keys[i], k = ease(clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k); };
const BOLT = [[0, 0, 0, 0], [.2, -.05, .07, .05], [.3, -.05, .1, .05], [.48, -.055, .1, -.08], [.62, -.055, .1, .05], [.72, -.05, .07, .05], [1, 0, 0, 0]];   // right hand, from the grip
const SWAP = [[0, 0, 0], [.1, 1, 0], [.17, 1, .11], [.3, 2, 0], [.42, 2, 0], [.56, 1, .11], [.63, 1, 0], [.68, 1, -.01], [.78, 0, 0], [1, 0, 0]];   // left hand: 0 fore-end, 1 magazine, 2 belt; how far below
const THROW = [[0, .03, -.14, .3], [.1, -.14, .2, -.2], [.16, -.1, .36, -.02], [.23, .02, .28, .36], [.36, .2, -.12, .42], [.6, .03, -.14, .3]];   // from the shoulder

export class Actor {
  static world = null;   // where the dead land
  static ash = null;     // told where crumbs should fly
  constructor(scene, info) {
    this.scene = scene; this.fade = { value: 0 }; this.root = new THREE.Group(); this.lean = new THREE.Group(); this.root.add(this.lean); scene.add(this.root); this.buffer = []; this.alive = true; this.turn = this.back = this.air = this.phase = this.gone = 0; this.fireT = this.hitT = this.tossT = 99; this.landT = 9; this.flinch = this.stepD = this.vy = this.vx = this.vz = 0; this.x = this.y = this.z = this.yaw = this.pitch = this.speed = 0; this.flags = F.alive | F.ground; this.hp = 100; this.weapon = 0; this.w = { Idle: 1 }; this.s = { aim: 1, ads: 0, low: 0, slide: 0, reload: 0, dead: 0, lean: 0, wave: 0, gun: [0, 0, 0].map((_, i) => +!i) }; this.build(); this.dress(info);
  }
  build() {
    if (!R) prepare(); const b = this.body = clone(kit.body.scene); this.lean.add(b); this.b = {}; b.traverse((o) => { if (o.isBone) this.b[o.name] = o; if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.userData.shell = o.material.name === 'M_Main'; if (!o.userData.shell) o.material = crumble(dark, this.fade); } });
    this.mixer = new THREE.AnimationMixer(b); this.acts = {}; this.ups = {}; const add = (to, k, clip) => { const a = to[k] = this.mixer.clipAction(clip); a.play(); a.setEffectiveWeight(0); return a; };
    for (const k in GAITS) add(this.acts, k, R.low[GAITS[k][0]]).timeScale = 0; for (const k in LOW) add(this.acts, k, R.low[LOW[k]]); for (const k in HIGH) add(this.ups, k, R.high[HIGH[k]]); this.ups.sprint.timeScale = this.ups.reload.timeScale = this.acts.Leap.timeScale = this.acts.Land.timeScale = 0;
    for (const a of [this.ups.shoot, this.acts.Leap, this.acts.Land]) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } this.ups.hold.time = this.acts.Idle.time = Math.random() * 1.6;
    this.deaths = DEATHS.map((n) => { const a = this.mixer.clipAction(R.full[n]); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; return a; }); this.jolts = R.jolt.map((c) => { const a = this.mixer.clipAction(c); a.setLoop(THREE.LoopOnce); return a; });
    this.guns = WEAPONS.map((w) => { const g = GUNS[w.id], o = new THREE.Group(), m = KIT.model(g.model); if (g.clip) m.add(KIT.model(g.clip)); m.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.frustumCulled = false; c.material = this.metal ??= crumble(c.material, this.fade); } }); o.add(m); o.visible = false; this.root.add(o); return o; }); this.hold(this.weapon);
  }
  dress(info) { this.info = info; this.scale = info.scale || 1; this.lean.scale.setScalar(this.scale); const main = info.teams ? TEAMS[info.team].color : COLORS[info.color] || COLORS[0]; if (main !== this.main) { this.main = main; this.skin?.dispose(); this.skin = crumble(paint(main), this.fade); this.body.traverse((o) => { if (o.userData.shell) o.material = this.skin; }); } this.tag(true); }
  hold(w) { if (w !== this.weapon) { this.drawT = 0; this.fireT = 99; } this.weapon = w; this.guns.forEach((g, i) => { g.visible = i === w; }); }
  /** Where the barrel ends, in the world. */
  muzzle() { const g = this.guns[this.weapon]; if (!g || !this.root.visible) { const c = Math.cos(this.pitch); return [this.x + Math.sin(this.yaw) * c * .7, this.y + 1.45 + Math.sin(this.pitch) * .7, this.z + Math.cos(this.yaw) * c * .7]; } g.updateWorldMatrix(true, false); return V(...GUNS[WEAPONS[this.weapon].id].muzzle).applyMatrix4(g.matrixWorld).toArray(); }

  // ---- other people: play back what the server said, a moment late
  push(t, r) { const last = this.buffer.at(-1); if (last && t <= last.t) return; this.buffer.push({ t, x: r[1], y: r[2], z: r[3], yaw: r[4], pitch: r[5] }); if (this.buffer.length > 30) this.buffer.shift(); if (r[6] !== this.hp) { this.hp = r[6]; this.tag(); } if (r[7] !== this.weapon && r[7] >= 0) this.hold(r[7]); this.flags = r[8]; const up = !!(r[8] & F.alive); if (up !== this.alive) up ? this.rise() : this.fall(); }
  sample(t, dt) { const b = this.buffer; if (!b.length) return; let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--; const B = b[i], A = b[Math.max(0, i - 1)], k = B.t > A.t ? clamp((t - A.t) / (B.t - A.t), 0, 1) : 1; this.place(A.x + (B.x - A.x) * k, A.y + (B.y - A.y) * k, A.z + (B.z - A.z) * k, A.yaw + wrap(B.yaw - A.yaw) * k, A.pitch + (B.pitch - A.pitch) * k, dt); }
  place(x, y, z, yaw, pitch, dt) { if (dt > 0) { const vx = (x - this.x) / dt, vz = (z - this.z) / dt, v = Math.hypot(vx, vz); if (v < 30) { const k = Math.min(1, dt * 14); this.vx += (vx - this.vx) * k; this.vz += (vz - this.vz) * k; this.vy += ((y - this.y) / dt - this.vy) * k; this.speed = Math.hypot(this.vx, this.vz); } } this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.pitch = pitch; }
  snap(x, y, z, yaw) { this.buffer = []; this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.pitch = 0; this.speed = this.vx = this.vz = this.vy = 0; }
  /** from: where the blow came from [x, z], hard: how hard it throws. */
  fall(from = null, hard = 2.4) {
    const dx = from ? this.x - from[0] : -Math.sin(this.yaw), dz = from ? this.z - from[1] : -Math.cos(this.yaw), l = Math.hypot(dx, dz) || 1, ahead = (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / l, w = Actor.world;
    // Hit from behind: onto the face. Otherwise onto the back, one way or the other.
    const pick = ahead > .35 ? 2 : Math.random() < .5 ? 0 : 1, lie = pick === 2 ? 0 : Math.PI; this.bodyAt = { x: this.x, y: this.y, z: this.z, vx: this.vx * .55 + dx / l * hard, vz: this.vz * .55 + dz / l * hard, vy: hard > 4 ? 3.2 : Math.min(2, this.vy), ground: false }; this.faceTo = this.yaw + this.turn; this.lift = 0;
    // Turn towards free floor, so nobody ends up lying inside a wall
    if (w) { let best = -1, to = this.yaw; for (const o of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) { const a = this.yaw + o + lie, room = Math.min(...[.25, .7].map((h) => w.ray(this.x, this.y + h, this.z, Math.sin(a), 0, Math.cos(a), 2.3, null, false))); if (room > best + .25) { best = room; to = this.yaw + o; } if (room >= 2.25) break; } this.faceTo = to; }
    this.faceFrom = this.yaw + this.turn; this.alive = false; this.loose = null; this.gone = 0; for (const a of this.deaths) a.stop(); this.death = this.deaths[pick]; this.death.reset().play(); this.death.timeScale = 1.25; this.death.setEffectiveWeight(0); if (this.label) this.label.visible = false; }
  rise() { this.alive = true; this.born = 0; this.bodyAt = null; this.lean.position.y = 0; this.loose = null; for (const a of this.deaths) a.stop(); this.s.dead = 0; this.gone = 0; this.hitT = this.fireT = this.tossT = 99; this.landT = 9; this.air = 0; }
  fire() { if (WEAPONS[this.weapon]?.kind === 'throw') return this.toss(); this.fireT = 0; this.ups.shoot.reset().play(); }
  toss() { this.tossT = 0; }
  hurt() { this.hitT = 0; this.flinch = (Math.random() - .5) * .5; const a = this.jolts[Math.random() < .6 ? 0 : 1]; a.reset().play(); a.setEffectiveWeight(.9); }

  update(dt, show = true) {
    const f = this.flags, up = this.alive, s = this.s, b = this.b, id = WEAPONS[this.weapon]?.id, ground = !!(f & F.ground), slide = up && !!(f & F.slide), low = up && !slide && !!(f & F.crouch), moving = up && !slide && this.speed > .5, sprint = moving && ground && !low && !!(f & F.sprint) && this.speed > 5.9; this.fireT += dt; this.hitT += dt; this.tossT += dt; this.drawT = (this.drawT ?? 9) + dt; this.landT += dt; if (ground) { if (this.air > .3) this.landT = 0; this.air = 0; } else this.air += dt;
    this.root.position.set(this.x, this.y, this.z); if (!up) { this.gone += dt; const o = this.bodyAt; if (o && dt > 0) { o.vy = Math.max(-25, o.vy - 21 * dt); if (Actor.world) Actor.world.move(o, dt, .6); const k = Math.exp(-dt * (o.ground ? 5.5 : .6)); o.vx *= k; o.vz *= k; } if (o) this.root.position.set(o.x, o.y, o.z); } else this.born = (this.born ?? 9) + dt;
    this.fade.value = up ? Math.max(0, .85 - this.born * 2.2) * (this.info.self ? 0 : 1) : clamp((this.gone - 1.55) / .95, 0, 1); const solid = this.fade.value < .45; if (solid !== this.solid) { this.solid = solid; this.root.traverse((o) => { if (o.isMesh) o.castShadow = solid; }); } this.root.visible = show && (up || this.gone < 2.55); if (!up && this.root.visible && this.fade.value > 0) Actor.ash?.(this); if (this.label) { this.label.visible = up && this.tagged !== false; this.label.position.y = BODY.h + .3 - s.low * .5; }
    // ---- legs: face the way they walk; backwards is the same walk in reverse
    let turn = 0; if (moving || slide) { turn = wrap(Math.atan2(this.vx, this.vz) - this.yaw); const a = Math.abs(turn); if (!slide && a > (this.back ? 1.62 : 1.85)) { this.back = 1; turn = wrap(turn + Math.PI); } else this.back = 0; turn = clamp(turn, -1.5, 1.5); } this.turn += (turn - this.turn) * Math.min(1, dt * 11);
    const want = slide ? 'Slide' : !ground && this.air > .06 ? (this.air < .42 && this.leapt ? 'Leap' : 'Air') : low ? (moving ? 'Creep' : 'Crouch') : moving ? (sprint ? 'Sprint' : this.speed > 2.3 ? 'Jog' : 'Walk') : 'Idle'; if (ground) this.leapt = this.vy > 1.5; else if (this.air < .1 && this.vy > 1.5) this.leapt = true;
    this.phase = (this.phase + dt * (this.back ? -1 : 1) * this.speed / (GAITS[want]?.[1] || 5) + 1) % 1; const land = this.landT < .5 && !slide ? (1 - ease(clamp(this.landT / .5, 0, 1))) * (moving ? .25 : .45) : 0; let sum = 0; for (const k in this.acts) { this.w[k] = near(this.w[k] || 0, k === want ? 1 : 0, dt * (k === 'Slide' || want === 'Slide' || low ? 18 : 13)); if (k !== 'Land') sum += this.w[k]; }
    s.dead = near(s.dead, up ? 0 : 1, dt * 20); const live = 1 - s.dead; for (const k in this.acts) { const a = this.acts[k]; a.setEffectiveWeight((k === 'Land' ? land : this.w[k] / sum * (1 - land)) * live); if (GAITS[k]) a.time = this.phase * a.getClip().duration * .9999; } this.acts.Leap.time = clamp(.24 + this.air * 1.1, 0, 1.3); this.acts.Land.time = .1 + this.landT * .9; if (this.death) this.death.setEffectiveWeight(s.dead);
    // ---- arms
    const busy = this.tossT < .6, loading = up && !!(f & F.reload), ease12 = dt * 14; s.aim = near(s.aim, up && !sprint || busy ? 1 : 0, ease12); s.ads = near(s.ads, f & F.aim ? 1 : 0, ease12); s.low = near(s.low, low || slide ? 1 : 0, dt * 16); s.slide = near(s.slide, slide ? 1 : 0, dt * 16); s.wave = near(s.wave, up && f & F.wave ? 1 : 0, dt * 10); s.calm = near(s.calm ?? (this.calm ? 1 : 0), this.calm ? 1 : 0, ease12);
    if (loading) { this.loadT = (this.loadT || 0) + dt; } else this.loadT = s.reload < .05 ? 0 : this.loadT; const need = WEAPONS[this.weapon]?.reload || 1, load = clamp((this.loadT || 0) / need, 0, 1); s.reload = near(s.reload, loading && id !== 'grenade' ? 1 : 0, dt * 12); s.lean = near(s.lean, moving && !low ? Math.cos(turn) * (this.back ? -1 : 1) * (sprint ? 0 : 7) : 0, dt * 8); for (let i = 0; i < 3; i++) s.gun[i] = near(s.gun[i], i === this.weapon ? 1 : 0, dt * 14);
    const reP = s.reload * s.gun[1], sh = this.fireT < .5 && id === 'pistol' ? 1 - ease(clamp((this.fireT - .2) / .3, 0, 1)) : 0, run = (1 - s.aim) * live, rest = s.aim * live; this.ups.sprint.setEffectiveWeight(run); this.ups.sprint.time = this.phase * .6666; this.ups.reload.setEffectiveWeight(rest * reP); this.ups.reload.time = load * 1.66; this.ups.shoot.setEffectiveWeight(rest * (1 - reP) * sh); this.ups.hold.setEffectiveWeight(rest * (1 - reP) * (1 - sh));
    if (!this.root.visible) return; this.body.visible = f & F.safe && up && !this.info.self ? Math.sin(performance.now() * .03) > -.6 : true; this.guns.forEach((g, i) => { g.visible = this.body.visible && i === this.weapon; });
    this.lean.rotation.y = up ? this.yaw + this.turn * live : this.faceFrom + wrap(this.faceTo - this.faceFrom) * ease(clamp(this.gone / .55, 0, 1)); this.lean.position.y = 0;
    // The mixer leaves a bone alone when its value has not changed, so put back what the clips said last time first
    if (this.said) MOVED.forEach((n, i) => b[n].quaternion.copy(this.said[i])); this.mixer.update(dt); this.said ??= MOVED.map(Q); MOVED.forEach((n, i) => this.said[i].copy(b[n].quaternion)); this.root.updateMatrixWorld(true);
    this.pose(live, id, load, busy);
  }
  /** Everything the clips do not know: where this fighter looks, and what is in their hands. */
  pose(live, id, load, busy) {
    const s = this.s, b = this.b, S = R.stand, k = s.aim * live, look = this.pitch * k, yaw = T.yaw.setFromAxisAngle(Y, this.yaw), side = T.side.copy(X).applyQuaternion(yaw), rx = (a, q) => q.setFromAxisAngle(side, a), toss = busy ? this.tossT : 0, long = s.gun[0] * (1 - s.calm * .6), jolt = this.hitT < .32 ? ease(Math.min(1, this.hitT / .05)) * (1 - ease(this.hitT / .32)) : 0;
    // hips take part of a sideways step back, so the waist is not wrung out
    if (Math.abs(this.turn) > .01 && live > 0 && s.slide < 1) { const t = this.turn * live * (1 - s.slide); T.q.setFromAxisAngle(Y, -.45 * t); spin(b.pelvis, T.q); T.q.setFromAxisAngle(Y, .45 * t); for (const n of ['thigh_l', 'thigh_r']) { fresh(b[n]); spin(b[n], T.q); } fresh(b.spine_01); }
    // chest: level with the look whatever the hips do; rifle and throw stand side-on
    const lean = (s.lean + s.low * 22 - s.slide * 27 - jolt * 13) * RAD * k, blade = (busy ? path([[0, 0], [.1, -38], [.23, 24], [.36, 20], [.6, 0]], toss)[0] : -36 * long * (1 - s.reload * .35)) * RAD; if (live > 0) T.q.setFromAxisAngle(Y, -this.turn * live), spin(b.spine_01, T.q); way(b.spine_01, T.now); T.q.setFromAxisAngle(Y, blade + jolt * this.flinch); rx(lean - look * .35, T.want).multiply(T.q).multiply(yaw).multiply(S.spine_01); face(b.spine_01, T.now.slerp(T.want, k)); fresh(b.spine_02); fresh(b.spine_03); spin(b.spine_03, rx(-look * .25, T.q));
    fresh(b.neck_01); const gaze = rx(-look, T.q).multiply(yaw); way(b.neck_01, T.now); T.want.copy(gaze).multiply(S.neck_01); face(b.neck_01, T.now.slerp(T.want, k * .6)); fresh(b.Head); way(b.Head, T.now); T.want.copy(gaze).multiply(T.tilt.setFromAxisAngle(Z, s.gun[0] * (.06 + s.ads * .16) * k)).multiply(s.gun[1] > .5 ? S.Head : S.level); face(b.Head, T.now.slerp(T.want, k * (1 - jolt * .6)));
    for (const n of ['clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']) fresh(b[n]);
    if (!this.alive) this.rest();
    if (live < .5) return this.drop();
    // whatever the chest did not do of the pitch and the lean, the arms do
    if (k > 0) { rx(-look * .4 - lean, T.q); for (const n of ['upperarm_l', 'upperarm_r']) { spin(b[n], T.q); } for (const n of ['lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']) fresh(b[n]); }
    const H = R.hand, gun = this.guns[this.weapon], aim = T.aim.copy(yaw).multiply(T.q.setFromAxisAngle(X, -this.pitch)), t = this.fireT, shoulder = where(b.upperarm_r, T.shoulder), left = where(b.upperarm_l, T.left), draw = ease(clamp(this.drawT / .3, 0, 1)), swing = Math.sin(this.phase * Math.PI * 2) * (this.speed > .6 && !s.slide ? .07 : 0);
    if (id === 'sniper') {
      // The rifle goes where it should be and both arms follow it
      const g = GUNS.sniper, kick = t < .35 ? Math.sin(Math.min(1, t / .05) * Math.PI / 2) * (1 - ease(clamp((t - .05) / .3, 0, 1))) : 0, bolt = t > .28 && t < 1.12 ? (t - .28) / .84 : s.reload > .5 && load > .76 ? (load - .76) / .24 : 0, work = bolt > 0 ? Math.sin(Math.min(1, bolt) * Math.PI) : 0, re = s.reload, port = Math.max(1 - s.aim, s.calm, s.wave) * (1 - re * .5), dip = 1 - draw;
      const q = T.gq.copy(aim).multiply(T.q.setFromEuler(T.e.set(-kick * .075 - re * .3 + dip * .7, 0, re * -.45 - work * .1, 'YXZ'))), p = T.gp.set(.085 - re * .02, -.09 + s.ads * .1 - re * .09 - dip * .25, .2 - kick * .055).applyQuaternion(aim).add(shoulder);
      if (port > 0) { way(b.spine_03, T.q).multiply(R.chest).slerp(yaw, .45); q.slerp(T.want.copy(T.q).multiply(PORT), port); p.lerp(T.v.set(-.13, -.2, .27).applyQuaternion(T.q).add(where(b.spine_03, T.u)), port); }
      gun.position.copy(p).sub(this.root.position); gun.quaternion.copy(q); T.hq.copy(q).multiply(R.fist); T.v.fromArray(path(BOLT, bolt)).applyQuaternion(q).add(p); this.grab('r', T.v, T.hq, T.hint.set(-.75, -.65, -.1).applyQuaternion(yaw), 1);
      const swap = re > .02 ? path(SWAP, load) : ZERO, stage = re * swap[0], fore = T.v.fromArray(g.left), mag = T.u.set(.015, -.06 - swap[1], g.mag); fore.lerp(mag, clamp(stage, 0, 1)).applyQuaternion(q).add(p); if (stage > 1) fore.lerp(where(b.pelvis, T.u).add(T.hint.set(.24, .04, .1).applyQuaternion(yaw)), stage - 1);
      T.hq.copy(q).multiply(facing('fore', 'l', [-.5, .28, .82], [-.35, .93, -.1])); this.grab('l', fore, T.hq, T.hint.set(.55, -.8, 0).applyQuaternion(yaw), 1 - s.wave);
    } else if (id === 'pistol') {
      // The clips hold it; the wrist makes sure it points exactly where they look
      const re = s.reload, kick = t < .22 ? (1 - ease(t / .22)) * Math.min(1, t / .025) : 0, exact = k * (1 - re) * (1 - s.calm); if (exact > 0 && !s.wave) { T.want.copy(aim).multiply(T.q.setFromAxisAngle(X, -kick * .3 + (1 - draw) * .6)).multiply(R.fist); face(b.hand_r, way(b.hand_r, T.now).slerp(T.want, exact)); } this.carry();
      if (s.calm > 0) { T.v.set(.03, -.38, .2).applyQuaternion(yaw).add(shoulder); this.grab('r', T.v, T.hq.copy(yaw).multiply(T.q.setFromAxisAngle(X, .9)).multiply(R.fist), T.hint.set(-.6, -.5, -.6).applyQuaternion(yaw), s.calm); this.carry(); T.v.set(.07, -.56, .04).applyQuaternion(yaw).add(left); this.grab('l', T.v, T.hq.copy(yaw).multiply(facing('rest', 'l', [0, -1, .15], [-1, 0, 0])), T.hint.set(.7, .1, -.7).applyQuaternion(yaw), s.calm * (1 - s.wave)); }
    } else {
      // Grenade: carried at the chest, thrown overhand
      const at = busy ? path(THROW, toss) : THROW[0].slice(1); T.v.fromArray(at); T.v.y -= (1 - draw) * .3; if (!busy) T.v.z += swing; T.v.applyQuaternion(busy ? T.q.copy(yaw).multiply(T.want.setFromAxisAngle(X, -this.pitch * .6)) : yaw).add(shoulder); const over = busy ? path([[0, 0], [.1, 1], [.16, .8], [.23, -.4], [.36, -1], [.6, 0]], toss)[0] : 0;
      T.hq.copy(yaw).multiply(T.q.setFromAxisAngle(X, -over * .9)).multiply(facing('egg', 'r', [.25, .72, .65], [.75, .1, .3])); this.grab('r', T.v, T.hq, T.hint.set(-.8, -.6, -.1).applyQuaternion(yaw), k); this.carry(); gun.visible = gun.visible && !(busy && toss > .18 && toss < .5);
      T.v.set(busy ? .1 : -.03, busy ? path([[0, -.2], [.1, .08], [.23, -.22], [.6, -.2]], toss)[0] : -.2, busy ? path([[0, .28], [.1, .44], [.23, .12], [.6, .28]], toss)[0] : .28 - swing).applyQuaternion(yaw).add(left); T.hq.copy(yaw).multiply(facing('guard', 'l', [-.35, .35, .87], [-.75, -.6, 0])); this.grab('l', T.v, T.hq, T.hint.set(.7, -.7, -.2).applyQuaternion(yaw), k * (1 - s.wave));
    }
    if (s.wave > 0) { T.v.set(.2 + Math.sin(performance.now() * .012) * .1, .46, .08).applyQuaternion(yaw).add(left); T.hq.copy(yaw).multiply(T.q.setFromAxisAngle(Z, -Math.sin(performance.now() * .012) * .35)).multiply(facing('hi', 'l', [.1, 1, 0], [0, 0, 1])); this.grab('l', T.v, T.hq, T.hint.set(1, -.4, 0).applyQuaternion(yaw), s.wave); }
  }
  /** Keep every part of a falling body on top of the floor, and the finished pose flat on it. */
  rest() { let need = -9; for (const n in TOUCH) { const o = this.b[n]; if (o) need = Math.max(need, TOUCH[n] - (where(o, va).y - this.root.position.y)); } const k = ease(clamp((this.gone - .5) / .4, 0, 1)); need = Math.max(need, 0) * (1 - k) + clamp(need, -.3, .6) * k; this.lean.position.y = need; this.lean.updateMatrixWorld(true); }
  /** Put a palm on a point. */
  grab(side, at, q, hint, k) { if (k <= 0) return; const b = this.b, hand = b['hand_' + side]; T.wrist.copy(R.hand[side].grip).applyQuaternion(q).negate().add(at); reach(b['upperarm_' + side], b['lowerarm_' + side], hand, T.wrist, hint, k); face(hand, k < 1 ? way(hand, T.now).slerp(q, k) : q); }
  /** The weapon goes where the right hand is. */
  carry() { const g = this.guns[this.weapon]; if (!g) return; const h = this.b.hand_r; way(h, g.quaternion); g.position.copy(R.hand.r.grip).applyQuaternion(g.quaternion).add(where(h, va)); g.quaternion.multiply(T.q.copy(R.fist).invert()); g.position.sub(this.root.position); }
  /** Dead hands let go: the weapon falls and lies flat. */
  drop() { const g = this.guns[this.weapon]; if (!g) return; if (!this.loose) { this.carry(); this.loose = { v: 1, yaw: T.v.copy(Z).applyQuaternion(g.quaternion).setY(0).lengthSq() > .01 ? Math.atan2(T.v.x, T.v.z) : this.yaw, p: g.position.clone(), q: g.quaternion.clone(), t: this.gone }; } const o = this.loose, t = this.gone, dt = Math.min(.05, t - o.t); o.t = t; o.v -= 9.8 * dt; o.p.y = Math.max(.04, o.p.y + o.v * dt); if (o.p.y > .05) o.p.addScaledVector(T.v.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), dt * .5); o.q.slerp(T.q.setFromEuler(T.e.set(0, o.yaw, Math.PI / 2, 'YXZ')), Math.min(1, dt * 7)); g.position.copy(o.p); g.quaternion.copy(o.q); }
  /** Name and health over the head. Hidden behind walls like the fighter is. */
  tag(force) {
    const i = this.info; if (i.self) { if (this.label) { this.root.remove(this.label); this.label = null; } return; } const key = `${i.name}|${i.pal}|${Math.ceil(this.hp)}|${i.max}`; if (!force && key === this.tagKey) return; this.tagKey = key; if (!this.label) { const c = document.createElement('canvas'); c.width = 320; c.height = 84; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); this.label.scale.set(1.7, .446, 1); this.root.add(this.label); }
    const t = this.label.material.map, g = t.image.getContext('2d'); g.clearRect(0, 0, 320, 84); g.font = '700 32px Saira, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = '#1c2126'; g.strokeText(i.name, 160, 38); g.fillStyle = i.pal ? '#9fe3ff' : '#fff6e3'; g.fillText(i.name, 160, 38); const k = clamp(this.hp / i.max, 0, 1); if (k < 1 || i.pal) { g.fillStyle = '#1c2126'; g.fillRect(70, 54, 180, 20); g.fillStyle = i.pal ? '#58d26b' : k > .5 ? '#f2b632' : '#ff5a3c'; g.fillRect(75, 59, 170 * k, 10); } t.needsUpdate = true;
  }
  remove() { this.scene.remove(this.root); this.mixer.stopAllAction(); this.skin?.dispose(); this.metal?.dispose(); if (this.label) { this.label.material.map.dispose(); this.label.material.dispose(); } }
}
const ZERO = [0, 0], PORT = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(.62, .5, .42), V(), Y)), T = { e: new THREE.Euler() }; for (const n of ['yaw', 'q', 'now', 'want', 'tilt', 'aim', 'gq', 'hq']) T[n] = Q(); for (const n of ['side', 'shoulder', 'left', 'gp', 'v', 'u', 'hint', 'wrist']) T[n] = V();
