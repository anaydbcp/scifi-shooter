// What you see of yourself: both arms and the weapon, drawn over the world so walls never cut into them.
// Same space as the other fighters: +z ahead, +y up, so -x is to your right. at(right, up, ahead) hides that.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { kit, model } from './kit.js';
import { GUNS, pumped } from './guns.js';
import { Grip, Streak } from './knife.js';
import { rig, facing, reach, face, fresh, path, dark, paint } from './actors.js';
import { Spring } from './spring.js';
import { WEAPONS, COLORS, TEAMS, MOVE, READY } from '../shared/config.js';

const V = THREE.Vector3, at = (r, u, f) => new V(-r, u, f), X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), clamp01 = (x) => Math.max(0, Math.min(1, x)), smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); }, bump = (x, a, b) => (x <= a || x >= b ? 0 : Math.sin((x - a) / (b - a) * Math.PI)), part = (x, a, b) => smooth((x - a) / (b - a));
// gun: where the right palm is. aim: the same while aiming. R, L: the shoulders, a little further forward than real ones so both hands reach.
const HOLD = {
  sniper: { gun: at(.15, -.19, .27), aim: at(0, -.2, .2), R: at(.3, -.42, -.1), L: at(-.17, -.36, .2) },
  pistol: { gun: at(.13, -.155, .45), aim: at(0, -.114, .44), R: at(.26, -.36, 0), L: at(-.2, -.36, .12) },
  shotgun: { gun: at(.165, -.25, .4), aim: at(0, -.27, .38), R: at(.28, -.43, 0), L: at(-.14, -.4, .26) },
  smg: { gun: at(.16, -.235, .43), aim: at(0, -.25, .43), R: at(.27, -.43, .05), L: at(-.13, -.4, .3) },
  knife: { gun: at(0, 0, 0), aim: at(0, 0, 0), R: at(.27, -.44, .06), L: at(-.25, -.44, .06) },
};
// Keyframes. Reload, left hand: [time, 0 at the gun .. 1 at the magazine .. 2 at the belt, how far the magazine is out]
const SWAP = { sniper: [[0, 0, 0], [.1, 1, 0], [.17, 1, 0], [.25, 1, .13], [.36, 2, .13], [.45, 2, .13], [.6, 1, .13], [.67, 1, 0], [.72, 1, 0], [.8, 0, 0], [1, 0, 0]], smg: [[0, 0, 0], [.1, 1, 0], [.2, 1, .14], [.34, 2, .14], [.46, 2, .14], [.64, 1, .14], [.74, 1, 0], [.82, 1, 0], [.9, 0, 0], [1, 0, 0]],
  // three times from the belt to underneath, a shell each
  shotgun: [[0, 0, 0], [.11, 2, .04], [.22, 1, .04], [.25, 1, 0], [.34, 2, 0], [.35, 2, .04], [.46, 1, .04], [.49, 1, 0], [.58, 2, 0], [.59, 2, .04], [.7, 1, .04], [.73, 1, 0], [.82, 0, 0], [1, 0, 0]], pistol: [[0, 0, 0], [.14, 1, .02], [.28, 2, .12], [.42, 2, .12], [.64, 1, .1], [.74, 1, 0], [.8, 1, 0], [.94, 0, 0], [1, 0, 0]] };
const BOLT = [[0, 0, 0, 0], [.18, .035, .075, .02], [.3, .03, .095, .02], [.5, .035, .09, -.085], [.66, .03, .095, .02], [.78, .035, .075, .02], [1, 0, 0, 0]];   // right hand from the grip: right, up, ahead

// A material lit by two different scenes is set up again every time it changes sides, so the hands have copies
const copies = new Map(), own = (m) => { if (!copies.has(m)) { const c = m.clone(); copies.set(m, c); copies.set(c, c); } return copies.get(m); };
/** Radians of the walk for every metre: a foot comes down at each whole turn of pi. */
export const STRIDE = Math.PI / 2.4;
export class Hands {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(58, 1, .01, 10); this.cam.rotation.y = Math.PI; this.sun = new THREE.DirectionalLight('#fff3df', 2.6); this.sky = new THREE.HemisphereLight('#e4ecff', '#8d8478', 1); this.rig = new THREE.Group(); this.scene.add(this.sun, this.sun.target, this.sky, this.rig);
    this.slot = 0; this.draw = this.lit = 1; this.step = this.breath = this.aim = this.air = this.pace = this.rush = this.climb = 0; this.shot = 9; this.way = [0, 1]; this.stall = 0;
    // The weapon hangs on springs: k how far a shot drives it back, and it lags behind when you start, stop, fall or land
    this.k = new Spring(30, .5); this.twist = new Spring(26, .45); this.turn = new Spring(26, .5); this.drop = new Spring(21, .5); this.side = new Spring(24, .62); this.fore = new Spring(24, .62); this.fall = new Spring(20, .7); this.sway = [0, 0];
    this.blaze = new THREE.PointLight('#ffb25a', 0, 3, 1.2); this.scene.add(this.blaze); this.grip = new Grip(); this.streak = new Streak(this.scene);
  }
  /** Take the arms off the character: keep only the triangles that follow arm and finger bones. */
  build() {
    const R = this.R = rig(), body = clone(kit.body.scene), b = this.b = {}, skins = [], m = new THREE.AnimationMixer(body); m.clipAction(R.full.Pistol_Idle_Loop).play(); m.setTime(0); body.updateMatrixWorld(true); body.traverse((o) => { if (o.isBone) b[o.name] = o; if (o.isSkinnedMesh) skins.push(o); });
    const arm = new Set(); for (const n of ['upperarm_r', 'upperarm_l']) { b[n].traverse((o) => arm.add(o)); const q = b[n].getWorldQuaternion(new THREE.Quaternion()); this.rig.add(b[n]); b[n].quaternion.copy(q); b[n].position.set(0, 0, 0); b[n].scale.set(1, 1, 1); } this.shells = []; this.still = ['upperarm', 'lowerarm', 'hand'].flatMap((n) => [`${n}_r`, `${n}_l`]).map((n) => [b[n], b[n].quaternion.clone()]);
    for (const s of skins) { if (/^Low/.test(s.name) || /^Low/.test(s.parent.name)) continue; const g = s.geometry, I = g.attributes.skinIndex, A = g.attributes.skinWeight, idx = g.index, list = [], memo = new Map(), mine = (i) => { if (!memo.has(i)) { let w = 0; for (let j = 0; j < 4; j++) if (arm.has(s.skeleton.bones[I.getComponent(i, j)])) w += A.getComponent(i, j); memo.set(i, w > .9); } return memo.get(i); }; for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t.every(mine)) list.push(...t); } if (!list.length) continue; const geo = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) geo.setAttribute(n, a); geo.setIndex(list); const o = new THREE.SkinnedMesh(geo, s.material.name === 'M_Main' ? paint(COLORS[0]) : dark); if (s.material.name === 'M_Main') this.shells.push(o); o.bind(s.skeleton, s.bindMatrix); o.frustumCulled = false; this.rig.add(o); }
    this.guns = WEAPONS.map((w) => { const o = new THREE.Group(); o.add(model(GUNS[w.id].model)); if (GUNS[w.id].pump) { o.pump = model(GUNS[w.id].pump); o.add(o.pump); } this.rig.add(o); return o; }); this.mags = WEAPONS.map((w) => model(GUNS[w.id].clip ?? 'Sniper_Mag')); this.rig.add(...this.mags); this.rig.traverse((o) => { o.frustumCulled = false; if (o.isMesh) o.material = own(o.material); }); this.hold(this.slot);
  }
  dress({ color, team, teams }) { if (!this.b) this.build(); const c = teams ? TEAMS[team].color : COLORS[color]; for (const s of this.shells) s.material = own(paint(c)); }
  hold(slot) { this.slot = slot; this.guns?.forEach((g, i) => { g.visible = i === slot; }); this.mags?.forEach((m) => { m.visible = false; }); this.mag = this.mags?.[slot]; this.streak.m.visible = false; }
  swap(slot) { if (slot !== this.slot) { this.hold(slot); this.draw = 0; this.k.stop(); this.twist.stop(); this.shot = 9; } }
  /** g: what fired. */
  fire(g) { const big = g.scope || g.pellets, soft = g.auto ? .35 : 1; this.k.w = big ? 17 : g.auto ? 44 : 30; this.k.hit(1); this.twist.hit((Math.random() < .5 ? -1 : 1) * (.6 + Math.random() * .4) * soft); this.turn.hit((Math.random() * 2 - 1) * soft); this.shot = 0; this.blaze.intensity = big ? 9 : 5; }
  /** Weight coming down: 1 is a hard landing. */
  thud(n) { this.drop.hit(n); }
  /** The blade meets something and sticks for an instant. */
  bite() { this.stall = .075; this.twist.hit(.5); }
  dash() { this.rush = 1; }
  /** One thing the knife does: 'slash', 'parry' or 'clash'. */
  act(what) { if (what === 'slash') { this.hand = this.hand ? 0 : 1; what += this.hand; this.streak.go(this.hand, [0, -.16, -.06]); } this.grip.go(what); this.jolt = what === 'clash' ? 1 : 0; }
  look(dx, dy) { this.sway[0] = Math.max(-.016, Math.min(.016, this.sway[0] + dx * .08)); this.sway[1] = Math.max(-.013, Math.min(.013, this.sway[1] + dy * .08)); }

  /** p: the predicted fighter. speed: metres a second. sun: where it stands, lit: does it reach us. */
  update(dt, p, speed, yaw, sun, lit) {
    const slot = p.guns[p.slot], g = WEAPONS[slot], id = g.id, H = HOLD[id], G = GUNS[id], R = this.R, b = this.b, to = (k, t, r) => { this[k] += (t - this[k]) * Math.min(1, dt * r); }; this.swap(slot);
    to('aim', p.aim ? 1 : 0, 30); to('air', p.ground ? 0 : 1, 22); to('pace', p.ground && p.dash <= 0 ? Math.min(1, speed / MOVE.run) : 0, 24); to('lit', lit ? 1 : 0, 6); this.draw = Math.min(1, this.draw + dt / READY.draw); this.shot += dt; const vs = Math.sin(yaw), vc = Math.cos(yaw), run = p.dash > 0 ? 0 : 1 / MOVE.run; this.side.update(dt, (p.vz * vs - p.vx * vc) * run); this.fore.update(dt, (p.vx * vs + p.vz * vc) * run); this.fall.update(dt, p.ground ? 0 : Math.max(-1, Math.min(1, p.vy / 11))); this.drop.update(dt); this.twist.update(dt); this.turn.update(dt); this.blaze.intensity = Math.max(0, this.blaze.intensity - dt * 90); for (const i of [0, 1]) this.sway[i] *= Math.exp(-dt * 30); if (p.ground && p.dash <= 0) this.step += dt * speed * STRIDE; this.rush = Math.max(0, this.rush - dt * 5); this.climb = p.vault > 0 ? 1 : Math.max(0, this.climb - dt * 7); if (p.dash > 0) { const s = Math.sin(yaw), c = Math.cos(yaw), v = Math.hypot(p.vx, p.vz) || 1; this.way = [(p.vz * s - p.vx * c) / v, (p.vx * s + p.vz * c) / v]; } this.breath += dt;
    const calm = 1 - this.aim * .85, walk = this.pace * calm, load = p.load > 0 ? clamp01(1 - p.load / g.reload) : 0, drawn = smooth(this.draw), sx = this.sway[0] * calm, sy = this.sway[1] * calm;
    // ---- the weapon
    const pos = H.gun.clone().lerp(H.aim, this.aim), e = new THREE.Euler(0, 0, 0, 'YXZ'); pos.x -= Math.cos(this.step) * .009 * walk + sx - this.side.x * .014 * calm; pos.z -= this.fore.x * .016 * calm; pos.y += (Math.abs(Math.sin(this.step)) - .6) * .015 * walk - this.fall.x * .026 * calm + Math.sin(this.breath * 1.7) * .001 * calm + sy - (1 - drawn) * .34 - this.drop.x * .05 * (.35 + calm * .65) + this.air * .006; e.y = -sx * 1.5; e.x = -sy * 1.3 + (1 - drawn) * .9 + this.drop.x * .1 * calm + this.fall.x * .05 * calm; e.z = sx * 2 + this.side.x * .045 * calm;
    // a dash leaves the gun behind for an instant, then snaps it back
    const d = this.rush * this.rush; pos.x += this.way[0] * d * .05; pos.z -= this.way[1] * d * .075; pos.y -= d * .03; e.x += this.way[1] * d * .16; e.z += this.way[0] * d * .22;
    // climbing takes the weapon down and across for a moment
    const c = smooth(this.climb); pos.y -= c * .11; pos.x += c * .05; e.z += c * .55; e.x += c * .25;
    const k = this.k.update(dt), held = 1 - this.aim * .5; pos.z -= k * (g.scope ? .15 : g.pellets ? .14 : g.auto ? .034 : .075) * held; pos.y += k * (g.auto ? .004 : g.scope ? .012 : .016) * held; e.x -= k * (g.scope ? .17 : g.pellets ? .26 : g.auto ? .05 : .34) * (1 - this.aim * .62); e.z += this.twist.x * (g.scope ? .07 : .11) * held; e.y += this.turn.x * .04 * held;
    if (g.melee) { this.knife(dt, p, pos, e, H); return this.shine(sun, lit, yaw); }
    let bolt = 0, hand = 0, out = 0, wrist; if (load > 0) { [hand, out] = path(SWAP[id], load); const soon = id === 'sniper' || g.pellets, tip = part(load, 0, .12) * (1 - part(load, soon ? .72 : .84, soon ? .84 : 1)), push = bump(load, .62, .76); if (id === 'sniper') { e.z += tip * .5; e.x -= tip * .24; pos.y += tip * .05 + push * .02; pos.x += tip * .03; pos.z += tip * .03; if (load > .8) bolt = (load - .8) / .2; } else { e.z += tip * .42; e.x -= tip * .5; e.y += tip * .3; pos.y += tip * .05 + push * .022; pos.x += tip * .05; } }
    else if (g.scope && this.shot > .26 && this.shot < 1.1) bolt = (this.shot - .26) / .84;
    const pump = g.pellets ? pumped(this.shot, load) : 0; if (pump) { e.z -= pump * .07; e.x += pump * .05; pos.z -= pump * .012; }
    if (bolt) { const w = bump(bolt, 0, 1); e.z -= w * .16 * (1 - this.aim); e.x -= w * .05; pos.z += bump(bolt, .3, .6) * -.03; }
    const Q = new THREE.Quaternion().setFromEuler(e), gun = this.guns[slot];
    // ---- shoulders move with the weapon when it is drawn
    for (const [o, q] of this.still) o.quaternion.copy(q);   // the arm solver bends a resting arm, never its own last answer
    for (const s of ['r', 'l']) { const u = b['upperarm_' + s]; u.position.copy(s === 'r' ? H.R : H.L); u.position.y -= (1 - drawn) * .22; fresh(u); fresh(b['lowerarm_' + s]); fresh(b['hand_' + s]); }
    const grab = (s, palm, q, hint) => { const h = b['hand_' + s], w = R.hand[s].grip.clone().applyQuaternion(q).negate().add(palm); reach(b['upperarm_' + s], b['lowerarm_' + s], h, w, hint, 1); face(h, q); return w; }, RH = at(.5, -1, -.25), LH = at(-.55, -1, -.2);
    gun.position.copy(pos); gun.quaternion.copy(Q); const pull = bolt ? path(BOLT, bolt) : [0, 0, 0]; wrist = grab('r', at(...pull).applyQuaternion(Q).add(pos), Q.clone().multiply(R.fist), RH);
    // the left hand: supporting, or fetching a magazine
    if (gun.pump) gun.pump.position.z = pump * -.1; const rest = id === 'pistol' ? null : { p: new V(...G.left).add(new V(0, 0, pump * -.1)), q: facing('fore', 'l', [-.5, .28, .82], [-.35, .93, -.1]) }, well = new V(...G.well), hold = well.clone().add(new V(.012, -.045 - out, 0)); let p0, q0;
    if (rest) { p0 = rest.p.clone().applyQuaternion(Q).add(pos); q0 = Q.clone().multiply(rest.q); } else { q0 = Q.clone().multiply(R.stand.hand_l); p0 = R.stand.cup.clone().applyQuaternion(Q).add(wrist).add(R.hand.l.grip.clone().applyQuaternion(q0)); }
    if (hand > 0) { const pm = hold.applyQuaternion(Q).add(pos), qm = Q.clone().multiply(facing('fpMag', 'l', [-.55, .75, .35], [-.75, -.3, .55])), belt = at(-.12, -.55, .22); p0.lerp(pm, clamp01(hand)); q0.slerp(qm, clamp01(hand)); if (hand > 1) p0.lerp(belt, hand - 1); }
    grab('l', p0, q0, LH);
    // the magazine sits in the gun, or travels with the hand
    const moving = load > 0 && out > .001 && hand < 1.98; this.mag.visible = G.clip ? !(load > .36 && load < .45) : moving; const seat = G.clip ? new V(0, 0, 0) : new V(0, .01, -.11), s = G.clip ? 1 : g.pellets ? .36 : .55; this.mag.scale.setScalar(s); if (hand > 1) { this.mag.position.copy(p0).sub(new V(...G.well).add(new V(.012, -.045, 0)).applyQuaternion(Q)).add(seat.applyQuaternion(Q)); } else this.mag.position.copy(seat.add(new V(0, -out, 0)).applyQuaternion(Q)).add(pos); this.mag.quaternion.copy(Q);
    this.muzzle = new V(...G.muzzle).applyQuaternion(gun.quaternion).add(gun.position); this.blaze.position.copy(this.muzzle);
    this.shine(sun, lit, yaw);
  }
  /** The right hand swings the knife, the left one is held ready. pos, e: how far walking and turning push them. */
  knife(dt, p, pos, e, H) {
    const R = this.R, b = this.b, slow = this.stall > 0 ? .06 : 1, k = this.grip.update(dt * slow, { stun: p.stun > 0 }), W = new THREE.Quaternion().setFromEuler(e), to = k.p.clone().applyQuaternion(W).add(pos), q = W.clone().multiply(k.q), gun = this.guns[this.slot]; this.stall = Math.max(0, this.stall - dt); this.streak.update(dt * slow); this.jolt = Math.max(0, (this.jolt || 0) - dt * 6); to.z -= this.jolt * this.jolt * .07;
    for (const [o, r] of this.still) o.quaternion.copy(r);
    const arm = (s, palm, face0, from, hint) => { const u = b['upperarm_' + s], w = R.hand[s].grip.clone().applyQuaternion(face0).negate().add(palm); u.position.copy(from); const d = w.clone().sub(from), l = d.length(); if (l > .5) u.position.addScaledVector(d, (l - .5) / l); fresh(u); fresh(b['lowerarm_' + s]); fresh(b['hand_' + s]); reach(u, b['lowerarm_' + s], b['hand_' + s], w, hint, 1); face(b['hand_' + s], face0); };
    arm('r', to, q.clone().multiply(R.fist), H.R, at(.5, -1, -.25)); gun.position.copy(to); gun.quaternion.copy(q);
    const busy = Math.max(0, k.p.x) * .5, lp = at(-.21 - busy * .2, -.215 - busy * .25, .42 - busy * .3).add(pos); arm('l', lp, W.clone().multiply(facing('ready', 'l', [-.55, .55, .6], [-.55, -.5, .3])), H.L, at(-.55, -1, -.2)); this.muzzle = to;
  }
  // ---- light from the same side as outside, or only the room's lamps
  shine(sun, lit, yaw) {
    this.sun.intensity = .5 + this.lit * 2.7; this.sky.intensity = .85; this.sun.position.copy(sun).applyAxisAngle(Y, -yaw); if (!lit) this.sun.position.lerp(Y.clone().multiplyScalar(40), 1 - this.lit);
  }
  /** Where the barrel ends, in camera space. */
  tip(out) { return this.muzzle ? out.set(-this.muzzle.x, this.muzzle.y, -this.muzzle.z) : out.set(0, 0, 0); }
  render(renderer, aspect) { if (this.cam.aspect !== aspect) { this.cam.aspect = aspect; this.cam.updateProjectionMatrix(); } renderer.clearDepth(); renderer.render(this.scene, this.cam); }
}
