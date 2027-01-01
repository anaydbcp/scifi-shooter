// Smoke, sparks, streaks and bangs. Everything is pooled.
import * as THREE from 'three';
import { model } from './kit.js';
import { fly } from '../shared/game.js';
import { sound } from './audio.js';

const PUFFS = 420, LINES = 90, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1);
export class Effects {
  constructor(scene) {
    this.scene = scene; this.puffs = []; this.lines = []; this.shells = new Map(); this.flashes = []; this.rings = []; this.marks = []; this.shake = 0;
    this.pm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), PUFFS); this.lm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, .5), new THREE.MeshBasicMaterial({ transparent: true, opacity: .85, depthWrite: false }), LINES); for (const m of [this.pm, this.lm]) { m.frustumCulled = false; m.count = 0; m.setColorAt(0, C.set('#fff')); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    this.light = new THREE.PointLight('#ffb04a', 0, 16, 1.6); scene.add(this.light);
    const star = new THREE.Shape(); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = i % 2 ? .42 : 1; star.lineTo(Math.cos(a) * r, Math.sin(a) * r); } this.star = new THREE.ShapeGeometry(star); for (let i = 0; i < 10; i++) { const g = new THREE.Group(), a = new THREE.Mesh(this.star, new THREE.MeshBasicMaterial({ color: '#ffb52e', side: THREE.DoubleSide })), b = new THREE.Mesh(this.star, new THREE.MeshBasicMaterial({ color: '#fff6cf', side: THREE.DoubleSide })); b.scale.setScalar(.55); b.position.z = .02; g.add(a, b); g.visible = false; scene.add(g); this.flashes.push({ g, t: 0 }); }
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 40), new THREE.MeshBasicMaterial({ color: '#fff0c2', transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); this.rings.push({ m, t: 1, r: 1 }); }
    const scorch = new THREE.CircleGeometry(1, 20); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(scorch, new THREE.MeshBasicMaterial({ color: '#1c1712', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); this.marks.push({ m, t: 0 }); }
    this.f = this.r = this.k = 0;
  }
  puff(x, y, z, o = {}) { if (this.puffs.length >= PUFFS) this.puffs.shift(); this.puffs.push({ x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 2, t: 0, len: .4, a: .1, b: .02, c: '#fff', d: null, ...o }); }
  burst(n, x, y, z, speed, o) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u) * speed * (.4 + Math.random() * .6); this.puff(x, y, z, { ...o, vx: Math.cos(a) * s + (o.vx || 0), vy: u * speed * .8 + (o.vy || 0), vz: Math.sin(a) * s + (o.vz || 0), len: o.len * (.7 + Math.random() * .6) }); } }
  flash(at, dir, size = .3) { const f = this.flashes[this.f++ % this.flashes.length]; f.g.visible = true; f.t = .05; f.g.position.set(...at); f.g.rotation.set(0, 0, 0); f.dir = dir; f.g.scale.setScalar(size * (.8 + Math.random() * .5)); f.spin = Math.random() * 6; this.glow(at); }
  glow(at) { if (this.light.intensity < 20) { this.light.position.set(...at); this.light.intensity = 9; this.fade = 110; } }
  line(a, b, color = '#ffe9a8', wide = .022) { const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (d < 1.2) return; if (this.lines.length >= LINES) this.lines.shift(); this.lines.push({ a, d, u: [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d], s: 0, color, wide }); }
  spark(p, n = [0, 1, 0], tint = '#dfe7f0') { this.burst(4, ...p, 2.4, { vx: n[0] * 2, vy: n[1] * 2 + .6, vz: n[2] * 2, g: 9, len: .28, a: .05, b: .01, c: '#ffd76a' }); this.burst(2, ...p, .7, { vx: n[0], vy: n[1] + .4, vz: n[2], len: .45, a: .07, b: .16, c: tint, d: '#8e99a8' }); }
  blood(p, head) { this.burst(head ? 9 : 5, ...p, 3, { g: 11, vy: 1, len: .35, a: .075, b: .015, c: head ? '#ffe14a' : '#ff7a3c' }); }
  boom(x, y, z, r, eye) {
    this.burst(16, x, y + .3, z, r * 2.3, { len: .42, a: r * .16, b: r * .05, c: '#fff3b0', d: '#ff8a1f', drag: 5 }); this.burst(18, x, y + .4, z, r * 1.5, { len: .6, a: r * .11, b: r * .03, c: '#ff9a35', d: '#59616c', vy: 2.2, drag: 4 }); this.burst(14, x, y + .2, z, r * 3, { g: 15, vy: 4, len: .8, a: .1, b: .03, c: '#ffcf4a', drag: .6 });
    const k = this.rings[this.r++ % this.rings.length]; k.t = 0; k.r = r; k.m.visible = true; k.m.position.set(x, y + .12, z); this.light.position.set(x, y + 1, z); this.light.intensity = 90; this.fade = 230; if (y < .6) { const m = this.marks[this.k++ % this.marks.length]; m.m.visible = true; m.m.position.set(x, .02 + (this.k % 14) * .0006, z); m.m.scale.setScalar(r * .42); m.t = 14; } const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z); this.shake = Math.min(1, this.shake + Math.max(0, 1 - d / (r * 4)) * .9); sound.boom([x, y, z]);
  }
  shell(id, p, v) { const m = model('Grenade'); m.scale.setScalar(1.25); m.position.set(...p); this.scene.add(m); this.shells.set(id, { kind: 'grenade', m, x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], age: 0, trail: 0 }); }
  endShell(id) { const s = this.shells.get(id); if (!s) return; this.scene.remove(s.m); this.shells.delete(id); }
  update(dt, world, cam) {
    for (const [id, s] of this.shells) { s.age += dt; if (s.age > 6) { this.endShell(id); continue; } const vy = s.vy; if (world) fly(s, Math.min(dt, .05), world); if (vy < -1.5 && s.vy > 0) sound.bounce([s.x, s.y, s.z]); s.m.position.set(s.x, s.y, s.z); s.m.rotation.x += dt * Math.min(12, Math.abs(s.vx) + Math.abs(s.vz)); s.m.rotation.z += dt * 3; s.trail -= dt; if (s.trail <= 0 && s.age > .15) { s.trail = .045; this.puff(s.x, s.y, s.z, { len: .25, a: .06, b: .02, c: '#ffffff', d: '#8d8a86' }); } }
    let n = 0; for (let i = this.puffs.length - 1; i >= 0; i--) { const p = this.puffs[i]; p.t += dt; if (p.t >= p.len) { this.puffs.splice(i, 1); continue; } const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .03) { p.y = .03; p.vy *= -.3; } const u = p.t / p.len, s = (p.a + (p.b - p.a) * u) * (u > .7 ? (1 - u) / .3 : 1); M.makeScale(s, s, s); M.setPosition(p.x, p.y, p.z); this.pm.setMatrixAt(n, M); C.set(p.c); if (p.d) C.lerp(D.set(p.d), u); this.pm.setColorAt(n++, C); } this.pm.count = n; this.pm.instanceMatrix.needsUpdate = true; this.pm.instanceColor.needsUpdate = true;
    n = 0; for (let i = this.lines.length - 1; i >= 0; i--) { const l = this.lines[i], long = Math.min(7, l.d); if (l.s >= l.d) { this.lines.splice(i, 1); continue; } const a = l.s, b = Math.min(l.d, a + long); Q.setFromUnitVectors(Z, V.set(...l.u)); S.set(l.wide, l.wide, b - a); M.compose(V.set(l.a[0] + l.u[0] * a, l.a[1] + l.u[1] * a, l.a[2] + l.u[2] * a), Q, S); this.lm.setMatrixAt(n, M); this.lm.setColorAt(n++, C.set(l.color)); l.s += dt * 260; } this.lm.count = n; this.lm.instanceMatrix.needsUpdate = true; this.lm.instanceColor.needsUpdate = true;
    for (const f of this.flashes) if (f.t > 0) { f.t -= dt; f.g.quaternion.copy(cam.quaternion); f.g.rotateZ(f.spin); if (f.t <= 0) f.g.visible = false; }
    for (const k of this.rings) if (k.t < 1) { k.t += dt * 2.6; const s = k.r * (.2 + Math.min(1, k.t) ** .5 * .95); k.m.scale.setScalar(s); k.m.material.opacity = Math.max(0, 1 - k.t) * .8; if (k.t >= 1) k.m.visible = false; }
    for (const m of this.marks) if (m.t > 0) { m.t -= dt; m.m.material.opacity = Math.min(.5, m.t * .15); if (m.t <= 0) m.m.visible = false; }
    this.light.intensity = Math.max(0, this.light.intensity - dt * (this.fade || 100)); this.shake = Math.max(0, this.shake - dt * 1.9);
  }
  clear() { for (const id of [...this.shells.keys()]) this.endShell(id); this.puffs = []; this.lines = []; for (const m of this.marks) { m.t = 0; m.m.visible = false; } }
}
const D = new THREE.Color();
