// What you see of yourself: both arms and the weapon, drawn over the world so walls never cut into them.
// Same space as the other fighters: +z ahead, +y up, so -x is to your right. at(right, up, ahead) hides that.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { kit, model } from './kit.js';
import { GUNS } from './guns.js';
import { rig, facing, reach, face, fresh, path, dark, paint } from './actors.js';
import { WEAPONS, W, COLORS, TEAMS, MOVE, GRENADE } from '../shared/config.js';

const V = THREE.Vector3, at = (r, u, f) => new V(-r, u, f), X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), clamp01 = (x) => Math.max(0, Math.min(1, x)), smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); }, bump = (x, a, b) => (x <= a || x >= b ? 0 : Math.sin((x - a) / (b - a) * Math.PI)), part = (x, a, b) => smooth((x - a) / (b - a));
// gun: where the right palm is. aim: the same while aiming. R, L: the shoulders, a little further forward than real ones so both hands reach.
const HOLD = {
  sniper: { gun: at(.15, -.19, .27), aim: at(0, -.2, .2), R: at(.3, -.42, -.1), L: at(-.17, -.36, .2) },
  pistol: { gun: at(.13, -.155, .45), aim: at(0, -.114, .44), R: at(.26, -.36, 0), L: at(-.2, -.36, .12) },
  grenade: { gun: at(.2, -.16, .44), aim: at(.2, -.16, .44), R: at(.28, -.38, .02), L: at(-.26, -.42, .05) },
};
// Keyframes. Reload, left hand: [time, 0 at the gun .. 1 at the magazine .. 2 at the belt, how far the magazine is out]
const SWAP = { sniper: [[0, 0, 0], [.1, 1, 0], [.17, 1, 0], [.25, 1, .13], [.36, 2, .13], [.45, 2, .13], [.6, 1, .13], [.67, 1, 0], [.72, 1, 0], [.8, 0, 0], [1, 0, 0]], pistol: [[0, 0, 0], [.14, 1, .02], [.28, 2, .12], [.42, 2, .12], [.64, 1, .1], [.74, 1, 0], [.8, 1, 0], [.94, 0, 0], [1, 0, 0]] };
const BOLT = [[0, 0, 0, 0], [.18, .035, .075, .02], [.3, .03, .095, .02], [.5, .035, .09, -.085], [.66, .03, .095, .02], [.78, .035, .075, .02], [1, 0, 0, 0]];   // right hand from the grip: right, up, ahead
const LOB = [[0, 0, 0, 0], [.16, .05, .16, -.24], [.24, .03, .2, -.2], [.36, -.13, .17, .2], [.5, -.16, -.16, .24], [.66, -.02, -.34, .02], [1, 0, 0, 0]];

export class Hands {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(58, 1, .01, 10); this.cam.rotation.y = Math.PI; this.sun = new THREE.DirectionalLight('#fff3df', 2.6); this.sky = new THREE.HemisphereLight('#e4ecff', '#8d8478', 1); this.rig = new THREE.Group(); this.scene.add(this.sun, this.sun.target, this.sky, this.rig);
    this.slot = 0; this.draw = this.lit = 1; this.kick = this.land = this.step = this.breath = this.aim = this.run = this.low = this.slide = this.air = 0; this.shot = this.toss = 9; this.sway = [0, 0];
    this.flash = new THREE.Group(); for (const [s, c, z] of [[.1, '#ff9a2e', 0], [.055, '#fff4d6', -.01]]) { const star = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = (i % 2 ? .4 : 1) * s; star.lineTo(Math.cos(a) * r, Math.sin(a) * r); } const m = new THREE.Mesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); m.position.z = z; this.flash.add(m); } this.flash.visible = false; this.scene.add(this.flash);
  }
  /** Take the arms off the character: keep only the triangles that follow arm and finger bones. */
  build() {
    const R = this.R = rig(), body = clone(kit.body.scene), b = this.b = {}, skins = [], m = new THREE.AnimationMixer(body); m.clipAction(R.full.Pistol_Idle_Loop).play(); m.setTime(0); body.updateMatrixWorld(true); body.traverse((o) => { if (o.isBone) b[o.name] = o; if (o.isSkinnedMesh) skins.push(o); });
    const arm = new Set(); for (const n of ['upperarm_r', 'upperarm_l']) { b[n].traverse((o) => arm.add(o)); const q = b[n].getWorldQuaternion(new THREE.Quaternion()); this.rig.add(b[n]); b[n].quaternion.copy(q); b[n].position.set(0, 0, 0); b[n].scale.set(1, 1, 1); } this.shells = []; this.still = ['upperarm', 'lowerarm', 'hand'].flatMap((n) => [`${n}_r`, `${n}_l`]).map((n) => [b[n], b[n].quaternion.clone()]);
    for (const s of skins) { const g = s.geometry, I = g.attributes.skinIndex, A = g.attributes.skinWeight, idx = g.index, list = [], memo = new Map(), mine = (i) => { if (!memo.has(i)) { let w = 0; for (let j = 0; j < 4; j++) if (arm.has(s.skeleton.bones[I.getComponent(i, j)])) w += A.getComponent(i, j); memo.set(i, w > .9); } return memo.get(i); }; for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t.every(mine)) list.push(...t); } if (!list.length) continue; const geo = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) geo.setAttribute(n, a); geo.setIndex(list); const o = new THREE.SkinnedMesh(geo, s.material.name === 'M_Main' ? paint(COLORS[0]) : dark); if (s.material.name === 'M_Main') this.shells.push(o); o.bind(s.skeleton, s.bindMatrix); o.frustumCulled = false; this.rig.add(o); }
    this.guns = WEAPONS.map((w) => { const o = new THREE.Group(); o.add(model(GUNS[w.id].model)); this.rig.add(o); return o; }); this.mag = model('Sniper_Mag'); this.spare = model('Grenade'); this.rig.add(this.mag, this.spare); this.rig.traverse((o) => { o.frustumCulled = false; }); this.hold(this.slot);
  }
  dress({ color, team, teams }) { if (!this.b) this.build(); const c = teams ? TEAMS[team].color : COLORS[color]; for (const s of this.shells) s.material = paint(c); }
  hold(slot) { this.slot = slot; this.guns?.forEach((g, i) => { g.visible = i === slot; }); }
  swap(slot) { if (slot !== this.slot) { this.hold(slot); this.draw = 0; this.kick = 0; this.shot = 9; } }
  fire() { this.kick = 1; this.shot = 0; this.flash.visible = true; this.flashT = .045; this.flash.rotation.z = Math.random() * 6; }
  throw() { this.toss = 0; this.left = this.slot !== W.grenade; }
  look(dx, dy) { this.sway[0] = Math.max(-.06, Math.min(.06, this.sway[0] + dx * .3)); this.sway[1] = Math.max(-.05, Math.min(.05, this.sway[1] + dy * .3)); }

  /** p: the predicted fighter. speed: metres a second. sun: where it stands, lit: does it reach us. */
  update(dt, p, speed, yaw, sun, lit) {
    const slot = p.guns[p.slot], g = WEAPONS[slot], id = g.id, H = HOLD[id], G = GUNS[id], R = this.R, b = this.b, to = (k, t, r) => { this[k] += (t - this[k]) * Math.min(1, dt * r); }; this.swap(slot);
    to('aim', p.aim ? 1 : 0, 15); to('run', p.sprint && speed > 4.5 ? 1 : 0, 9); to('low', p.duck, 14); to('slide', p.slide > 0 ? 1 : 0, 12); to('air', p.ground ? 0 : 1, 8); to('lit', lit ? 1 : 0, 6); this.draw = Math.min(1, this.draw + dt * 3.6); this.kick = Math.max(0, this.kick - dt * (g.scope ? 3.2 : 7.5)); this.shot += dt; this.toss += dt; this.land = Math.max(0, this.land - dt * 5); for (const i of [0, 1]) this.sway[i] *= Math.exp(-dt * 11); if (p.ground && p.slide <= 0) this.step += dt * speed * 1.7; this.breath += dt;
    const calm = 1 - this.aim * .85, walk = Math.min(1, speed / MOVE.walk) * (p.ground && p.slide <= 0 ? 1 : 0) * calm, load = p.load > 0 ? clamp01(1 - p.load / g.reload) : 0, drawn = smooth(this.draw), t = this.toss / GRENADE.rate, throwing = t < 1, sx = this.sway[0] * calm, sy = this.sway[1] * calm;
    // ---- the weapon
    const pos = H.gun.clone().lerp(H.aim, this.aim), e = new THREE.Euler(0, 0, 0, 'YXZ'); pos.x -= Math.sin(this.step) * .011 * walk * (1 + this.run) + sx; pos.y += -Math.abs(Math.cos(this.step)) * .013 * walk * (1 + this.run * 1.2) + Math.sin(this.breath * 1.7) * .0025 * calm + sy - (1 - drawn) * .34 - Math.sin(this.land * Math.PI) * .03 + this.air * .014 - this.low * .01; e.y = -sx * 1.5; e.x = -sy * 1.3 + (1 - drawn) * .9; e.z = sx * 2 + this.slide * .26;
    const k = this.kick * this.kick; pos.z -= k * (g.scope ? .09 : .055) * (1 - this.aim * .4); pos.y += k * .01; e.x -= k * (g.scope ? .1 : .2) * (1 - this.aim * .55);
    if (id === 'sniper') { e.y += this.run * .85; e.x += this.run * .22; e.z += this.run * .18; pos.x += this.run * .02; pos.y -= this.run * .05; pos.z -= this.run * .02; } else if (id === 'pistol') { e.x -= this.run * .75; e.y += this.run * .25; pos.y -= this.run * .07; pos.z -= this.run * .1; }
    let bolt = 0, hand = 0, out = 0; if (load > 0) { [hand, out] = path(SWAP[id], load); const tip = part(load, 0, .12) * (1 - part(load, id === 'sniper' ? .72 : .84, id === 'sniper' ? .84 : 1)), push = bump(load, .62, .76); if (id === 'sniper') { e.z += tip * .5; e.x -= tip * .24; pos.y += tip * .05 + push * .02; pos.x += tip * .03; pos.z += tip * .03; if (load > .8) bolt = (load - .8) / .2; } else { e.z += tip * .42; e.x -= tip * .5; e.y += tip * .3; pos.y += tip * .05 + push * .022; pos.x += tip * .05; } }
    else if (g.scope && this.shot > .26 && this.shot < 1.1 && !throwing) bolt = (this.shot - .26) / .84;
    if (bolt) { const w = bump(bolt, 0, 1); e.z -= w * .16 * (1 - this.aim); e.x -= w * .05; pos.z += bump(bolt, .3, .6) * -.03; }
    if (throwing && this.left) { const d = part(t, 0, .2) * (1 - part(t, .6, 1)); pos.y -= d * .08; pos.x -= d * .05; e.x += d * .25; }
    const Q = new THREE.Quaternion().setFromEuler(e), gun = this.guns[slot];
    // ---- shoulders move with the weapon when it is drawn
    for (const [o, q] of this.still) o.quaternion.copy(q);   // the arm solver bends a resting arm, never its own last answer
    for (const s of ['r', 'l']) { const u = b['upperarm_' + s]; u.position.copy(s === 'r' ? H.R : H.L); u.position.y -= (1 - drawn) * .22; fresh(u); fresh(b['lowerarm_' + s]); fresh(b['hand_' + s]); }
    const grab = (s, palm, q, hint) => { const h = b['hand_' + s], w = R.hand[s].grip.clone().applyQuaternion(q).negate().add(palm); reach(b['upperarm_' + s], b['lowerarm_' + s], h, w, hint, 1); face(h, q); return w; }, lob = throwing ? path(LOB, t) : [0, 0, 0], RH = at(.5, -1, -.25), LH = at(-.55, -1, -.2);
    let wrist, tossed = throwing && t > .33 && t < .72; this.spare.visible = false;
    if (id === 'grenade') {
      const c = pos.clone().add(at(...lob)), q = Q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, throwing ? path([[0, 0], [.16, -.9], [.24, -.8], [.36, .6], [.5, 1], [1, 0]], t)[0] : 0)); grab('r', c, q.clone().multiply(facing('fpEgg', 'r', [.3, .55, .78], [.9, .1, .2])), RH); gun.position.copy(c).add(new V(0, .02, .01).applyQuaternion(q)); gun.quaternion.copy(q); gun.visible = !tossed && p.nades + (throwing && t < .33 ? 1 : 0) > 0;
      const l = at(-.2, -.25, .43).add(new V(0, Math.sin(this.step + 1) * .012 * walk - (1 - drawn) * .3, 0)); if (throwing) l.add(at(.02, bump(t, .02, .34) * .1, bump(t, .02, .34) * .14)); grab('l', l, Q.clone().multiply(facing('fpGuard', 'l', [-.3, .5, .8], [-.8, -.5, .1])), LH);
    } else {
      gun.position.copy(pos); gun.quaternion.copy(Q); const pull = bolt ? path(BOLT, bolt) : [0, 0, 0]; wrist = grab('r', at(...pull).applyQuaternion(Q).add(pos), Q.clone().multiply(R.fist), RH);
      // the left hand: supporting, fetching a magazine, or throwing
      const rest = id === 'sniper' ? { p: new V(...G.left), q: facing('fore', 'l', [-.5, .28, .82], [-.35, .93, -.1]) } : null, well = new V(...G.well), hold = well.clone().add(new V(.012, -.045 - out, 0)); let p0, q0;
      if (rest) { p0 = rest.p.clone().applyQuaternion(Q).add(pos); q0 = Q.clone().multiply(rest.q); } else { q0 = Q.clone().multiply(R.stand.hand_l); p0 = R.stand.cup.clone().applyQuaternion(Q).add(wrist).add(R.hand.l.grip.clone().applyQuaternion(q0)); }
      if (hand > 0) { const pm = hold.applyQuaternion(Q).add(pos), qm = Q.clone().multiply(facing('fpMag', 'l', [-.55, .75, .35], [-.75, -.3, .55])), belt = at(-.12, -.55, .22); p0.lerp(pm, clamp01(hand)); q0.slerp(qm, clamp01(hand)); if (hand > 1) p0.lerp(belt, hand - 1); }
      if (throwing) { const c = at(-.2, -.17, .4).add(at(-lob[0], lob[1], lob[2])), q = facing('fpLob', 'l', [-.2, .6, .78], [-.9, .1, .2]).clone().premultiply(new THREE.Quaternion().setFromAxisAngle(X, path([[0, 0], [.16, -.8], [.24, -.7], [.36, .6], [.5, .9], [1, 0]], t)[0])), w = part(t, 0, .1) * (1 - part(t, .66, 1)); p0.lerp(c, w); q0.slerp(q, w); this.spare.visible = t < .33; this.spare.position.copy(p0); this.spare.quaternion.copy(Q); }
      grab('l', p0, q0, LH);
      // the magazine sits in the rifle, or travels with the hand
      const moving = load > 0 && out > .001 && hand < 1.98; this.mag.visible = id === 'sniper' ? !(load > .36 && load < .45) : moving; const seat = id === 'sniper' ? new V(0, 0, 0) : new V(-.0, .01, -.11), s = id === 'sniper' ? 1 : .55; this.mag.scale.setScalar(s); if (hand > 1) { this.mag.position.copy(p0).sub(new V(...G.well).add(new V(.012, -.045, 0)).applyQuaternion(Q)).add(seat.applyQuaternion(Q)); } else this.mag.position.copy(seat.add(new V(0, -out, 0)).applyQuaternion(Q)).add(pos); this.mag.quaternion.copy(Q);
    }
    if (id === 'grenade') this.mag.visible = false;
    this.muzzle = new V(...G.muzzle).applyQuaternion(gun.quaternion).add(gun.position); if (this.flash.visible) { this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = false; this.flash.position.copy(this.muzzle); this.flash.scale.setScalar(g.scope ? 1.7 : .9); }
    // ---- light from the same side as outside, or only the room's lamps
    this.sun.intensity = .5 + this.lit * 2.7; this.sky.intensity = .85; this.sun.position.copy(sun).applyAxisAngle(Y, -yaw); if (!lit) this.sun.position.lerp(Y.clone().multiplyScalar(40), 1 - this.lit);
  }
  /** Where the barrel ends, in camera space. */
  tip(out) { return this.muzzle ? out.set(-this.muzzle.x, this.muzzle.y, -this.muzzle.z) : out.set(0, 0, 0); }
  render(renderer, aspect) { if (this.cam.aspect !== aspect) { this.cam.aspect = aspect; this.cam.updateProjectionMatrix(); } renderer.clearDepth(); renderer.render(this.scene, this.cam); }
}
