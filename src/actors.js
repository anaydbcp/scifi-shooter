// The fighters you see: model, colours, outline, animation, name tag.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { kit, toon } from './kit.js';
import { WEAPONS, COLORS, TEAMS, F, BODY } from '../shared/config.js';

const GUNS = new Set(['AK', 'GrenadeLauncher', 'Knife_1', 'Knife_2', 'Pistol', 'Revolver', 'Revolver_Small', 'RocketLauncher', 'ShortCannon', 'Shotgun', 'Shovel', 'SMG', 'Sniper', 'Sniper_2']), MAIN = new Set(['Character_Main', 'Enemy_Red', 'Hazmat_Main']);
const paints = new Map(), clips = [], res = new THREE.Vector2(1, 1); export const resize = (w, h) => res.set(w, h);
const paint = (m, main) => { const key = m.name + (main || ''); if (!paints.has(key)) { const t = toon({ color: main || m.color }); if (m.name === 'Black') t.color.multiplyScalar(1.6); paints.set(key, t); } return paints.get(key); };
const ink = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { res: { value: res } }, vertexShader: `#include <common>
#include <skinning_pars_vertex>
uniform vec2 res;
void main() {
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
#include <project_vertex>
vec4 c = projectionMatrix * vec4(normalize(normalMatrix * objectNormal), 0.);
float w = min(res.y * .0042, res.y * .04 / gl_Position.w);
gl_Position.xy += c.xy / max(1e-4, length(c.xy)) * w * 2. * gl_Position.w / res;
}`, fragmentShader: 'void main() { gl_FragColor = vec4(.018, .022, .028, 1.); }' });
const UP = new THREE.Vector3(0, 1, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), ax = new THREE.Vector3(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Actor {
  constructor(scene, info) {
    this.scene = scene; this.root = new THREE.Group(); this.lean = new THREE.Group(); this.root.add(this.lean); scene.add(this.root); this.buffer = []; this.alive = true; this.turn = 0; this.air = 0; this.fireT = this.stabT = this.hitT = this.stepD = 0; this.x = this.y = this.z = this.yaw = this.pitch = this.speed = 0; this.flags = F.alive | F.ground; this.hp = 100; this.weapon = 0; this.dress(info);
  }
  dress(info) {
    const was = this.info; this.info = info; const main = info.teams ? TEAMS[info.team].color : COLORS[info.color] || COLORS[0]; if (was && was.skin === info.skin && this.main === main) { this.scale = info.scale; this.lean.scale.setScalar(info.scale); this.tag(true); return; }
    this.main = main; if (this.body) { this.lean.remove(this.body); this.mixer.stopAllAction(); } const src = kit.skins[info.skin], b = this.body = clone(src.scene); this.lean.add(b); this.scale = info.scale; this.lean.scale.setScalar(info.scale); this.guns = {}; const more = [];
    b.traverse((o) => { if (GUNS.has(o.name) && !o.isBone) { this.guns[o.name] = o; o.visible = false; } });
    b.traverse((o) => { if (o.isBone && o.name === 'Abdomen') this.waist = o; if (!o.isMesh) return; o.castShadow = true; o.frustumCulled = false; o.material = paint(o.material, MAIN.has(o.material.name) ? main : null); let gun = false; for (let p = o; p && p !== b; p = p.parent) if (this.guns[p.name] === p) gun = true; if (!gun) more.push(o); });
    for (const o of more) { const line = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, ink) : new THREE.Mesh(o.geometry, ink); if (o.isSkinnedMesh) line.bind(o.skeleton, o.bindMatrix); line.position.copy(o.position); line.quaternion.copy(o.quaternion); line.scale.copy(o.scale); line.frustumCulled = false; o.parent.add(line); }
    // Two layers: whole body, and from the waist up
    if (!clips[info.skin]) { const upper = new Set(); this.waist.traverse((o) => upper.add(o.name)); clips[info.skin] = { full: {}, up: {} }; for (const c of src.animations) { clips[info.skin].full[c.name] = c; clips[info.skin].up[c.name] = new THREE.AnimationClip(c.name + '^', c.duration, c.tracks.filter((t) => upper.has(t.name.split('.')[0]))); } }
    this.mixer = new THREE.AnimationMixer(b); this.acts = {}; this.ups = {}; this.rest = null; const { full, up } = clips[info.skin]; for (const k of ['Idle', 'Walk', 'Run', 'Run_Gun', 'Jump_Idle', 'Death', 'Wave', 'Yes']) { const a = this.acts[k] = this.mixer.clipAction(full[k]); a.play(); a.setEffectiveWeight(k === 'Idle' ? 1 : 0); if (k === 'Death') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } } for (const k of ['Idle_Shoot', 'Punch', 'HitReact', 'Wave']) { const a = this.ups[k] = this.mixer.clipAction(up[k]); a.play(); a.setEffectiveWeight(0); if (k !== 'Wave') a.setLoop(THREE.LoopRepeat); } this.w = { Idle: 1 }; this.u = {}; this.hold(this.weapon); this.tag(true);
  }
  hold(w) { this.weapon = w; for (const [n, o] of Object.entries(this.guns)) o.visible = n === WEAPONS[w]?.node; }
  muzzle() { const g = WEAPONS[this.weapon], o = this.guns[g.node]; if (!o) return [this.x, this.y + 1.3, this.z]; const r = { ak: .95, smg: .9, shotgun: 1.15, sniper: 1.4, pistol: .6, revolver: .7, cannon: .85, launcher: .8, rocket: .8 }[g.id] || .8, k = .55 * this.scale; const s = Math.sin(this.yaw), c = Math.cos(this.yaw), cp = Math.cos(this.pitch), v = new THREE.Vector3(); o.getWorldPosition(v); return [v.x + s * cp * r * k * 1.3, v.y + Math.sin(this.pitch) * r * k * 1.3 + .1 * this.scale, v.z + c * cp * r * k * 1.3]; }

  // ---- other people: play back what the server said, a moment late
  push(t, r) { const last = this.buffer.at(-1); if (last && t <= last.t) return; this.buffer.push({ t, x: r[1], y: r[2], z: r[3], yaw: r[4], pitch: r[5] }); if (this.buffer.length > 30) this.buffer.shift(); if (r[6] !== this.hp) { this.hp = r[6]; this.tag(); } if (r[7] !== this.weapon && r[7] >= 0) this.hold(r[7]); this.flags = r[8]; const up = !!(r[8] & F.alive); if (up !== this.alive) up ? this.rise() : this.fall(); }
  sample(t, dt) { const b = this.buffer; if (!b.length) return; let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--; const B = b[i], A = b[Math.max(0, i - 1)], k = B.t > A.t ? Math.max(0, Math.min(1, (t - A.t) / (B.t - A.t))) : 1; this.place(A.x + (B.x - A.x) * k, A.y + (B.y - A.y) * k, A.z + (B.z - A.z) * k, A.yaw + wrap(B.yaw - A.yaw) * k, A.pitch + (B.pitch - A.pitch) * k, dt); }
  place(x, y, z, yaw, pitch, dt) { if (dt > 0) { const vx = (x - this.x) / dt, vz = (z - this.z) / dt, v = Math.hypot(vx, vz); if (v < 30) { const k = Math.min(1, dt * 14); this.vx = (this.vx || 0) + (vx - (this.vx || 0)) * k; this.vz = (this.vz || 0) + (vz - (this.vz || 0)) * k; this.speed = Math.hypot(this.vx, this.vz); } } this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.pitch = pitch; }
  snap(x, y, z, yaw) { this.buffer = []; this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.pitch = 0; this.speed = this.vx = this.vz = 0; }
  fall() { this.alive = false; this.acts.Death.reset(); this.acts.Death.setEffectiveWeight(this.w.Death || 0); this.gone = 0; if (this.label) this.label.visible = false; }
  rise() { this.alive = true; this.w.Death = 0; this.acts.Death.setEffectiveWeight(0); this.gone = 0; this.hitT = this.fireT = 0; }
  fire() { this.fireT = .2; this.ups.Idle_Shoot.time = .02; }
  stab() { this.stabT = .5; this.ups.Punch.time = .12; }
  hurt() { this.hitT = .22; }

  update(dt, show = true) {
    const f = this.flags, up = this.alive, ground = f & F.ground, sprint = f & F.sprint && this.speed > 5.5, knife = WEAPONS[this.weapon]?.kind === 'melee', moving = up && ground && this.speed > .6; this.fireT -= dt; this.stabT -= dt; this.hitT -= dt; this.air = ground ? 0 : this.air + dt;
    // legs turn towards where they walk, backwards walking plays backwards
    let turn = 0, back = 1; if (moving) { turn = wrap(Math.atan2(this.vx, this.vz) - this.yaw); if (Math.abs(turn) > Math.PI * .6) { turn = wrap(turn + Math.PI); back = -1; } turn = Math.max(-1.25, Math.min(1.25, turn)); } this.turn += (turn - this.turn) * Math.min(1, dt * 12);
    const fast = this.speed > 3.9 * this.scale, want = !up ? 'Death' : !ground && this.air > .09 ? 'Jump_Idle' : moving ? (fast ? (sprint ? 'Run_Gun' : 'Run') : 'Walk') : f & F.wave ? 'Wave' : 'Idle'; if (want !== 'Death') this.acts.Walk.timeScale = back * this.speed / (2.5 * this.scale); this.acts.Run.timeScale = this.acts.Run_Gun.timeScale = back * this.speed / (6.1 * this.scale);
    for (const k in this.acts) { const t = k === want ? 1 : 0, w = this.w[k] || 0, n = w + (t - w) * Math.min(1, dt * (k === 'Death' ? 25 : 13)); this.w[k] = n < .002 ? 0 : n; this.acts[k].setEffectiveWeight(this.w[k]); }
    const aim = up && !this.calm && !knife && !sprint && !(f & F.wave) ? (f & F.reload ? .25 : 1) : 0, set = { Idle_Shoot: aim * 12, Punch: up && this.stabT > 0 ? 40 : 0, HitReact: up && this.hitT > 0 ? 9 : 0, Wave: up && f & F.wave ? 30 : 0 }; for (const k in set) { const w = this.u[k] || 0, n = w + (set[k] - w) * Math.min(1, dt * 15); this.u[k] = n < .01 ? 0 : n; this.ups[k].setEffectiveWeight(this.u[k]); }
    this.ups.Idle_Shoot.timeScale = this.fireT > 0 ? 1 : 0; if (this.fireT <= 0) this.ups.Idle_Shoot.time = 0; this.ups.Punch.timeScale = 1.5;
    this.root.position.set(this.x, this.y, this.z); this.lean.rotation.y = this.yaw + (up ? this.turn : 0); if (!up) { this.gone += dt; this.root.position.y = this.y - Math.max(0, this.gone - 1.9) * 1.1; } this.root.visible = show && !(this.gone > 3.4 && !up); if (!this.root.visible) return;
    // The mixer leaves a bone alone when its value has not changed, so take last frame's twist off first
    if (this.rest) this.waist.quaternion.copy(this.rest); this.mixer.update(dt); this.rest = (this.rest || new THREE.Quaternion()).copy(this.waist.quaternion);
    if (up) { this.lean.updateWorldMatrix(true, false); const b = this.waist; b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(q1); ax.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); q2.setFromAxisAngle(ax, this.pitch * (aim || knife ? .85 : .3) - (f & F.reload ? .28 + Math.sin(performance.now() * .012) * .07 : 0)); q3.setFromAxisAngle(UP, -this.turn); q2.multiply(q3); q3.copy(q1).invert(); b.quaternion.premultiply(q1).premultiply(q2).premultiply(q3); }
    if (this.label) { this.label.visible = up && this.tagged !== false; this.label.position.y = (BODY.h + .52) * this.scale; }
    const blink = f & F.safe && up && !this.info.self ? Math.sin(performance.now() * .03) > -.6 : true; this.body.visible = blink;
  }
  /** Name and health over the head. Hidden behind walls like the fighter is. */
  tag(force) {
    const i = this.info; if (i.self) { if (this.label) { this.root.remove(this.label); this.label = null; } return; } const key = `${i.name}|${i.pal}|${Math.ceil(this.hp)}|${i.max}`; if (!force && key === this.tagKey) return; this.tagKey = key; if (!this.label) { const c = document.createElement('canvas'); c.width = 320; c.height = 84; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); this.label.scale.set(1.7, .446, 1); this.root.add(this.label); }
    const t = this.label.material.map, g = t.image.getContext('2d'); g.clearRect(0, 0, 320, 84); g.font = '700 36px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = '#1c2126'; g.strokeText(i.name, 160, 38); g.fillStyle = i.pal ? '#9fe3ff' : '#fff6e3'; g.fillText(i.name, 160, 38); const k = Math.max(0, Math.min(1, this.hp / i.max)); if (k < 1 || i.pal || i.kind) { g.fillStyle = '#1c2126'; g.fillRect(70, 54, 180, 20); g.fillStyle = i.pal ? '#58d26b' : k > .5 ? '#f2b632' : '#ff5a3c'; g.fillRect(75, 59, 170 * k, 10); } t.needsUpdate = true;
  }
  remove() { this.scene.remove(this.root); this.mixer.stopAllAction(); if (this.label) { this.label.material.map.dispose(); this.label.material.dispose(); } }
}
