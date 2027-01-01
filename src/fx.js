// Sparks, streaks and flashes. Everything is pooled.
import * as THREE from 'three';

const PUFFS = 420, LINES = 90, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1);
export class Effects {
  constructor(scene) {
    this.scene = scene; this.puffs = []; this.lines = []; this.flashes = []; this.shake = 0;
    this.pm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), PUFFS); this.lm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, .5), new THREE.MeshBasicMaterial({ transparent: true, opacity: .85, depthWrite: false }), LINES); for (const m of [this.pm, this.lm]) { m.frustumCulled = false; m.count = 0; m.setColorAt(0, C.set('#fff')); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    this.light = new THREE.PointLight('#ffb04a', 0, 16, 1.6); scene.add(this.light);
    const star = new THREE.Shape(); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = i % 2 ? .42 : 1; star.lineTo(Math.cos(a) * r, Math.sin(a) * r); } this.star = new THREE.ShapeGeometry(star); for (let i = 0; i < 10; i++) { const g = new THREE.Group(), a = new THREE.Mesh(this.star, new THREE.MeshBasicMaterial({ color: '#ffb52e', side: THREE.DoubleSide })), b = new THREE.Mesh(this.star, new THREE.MeshBasicMaterial({ color: '#fff6cf', side: THREE.DoubleSide })); b.scale.setScalar(.55); b.position.z = .02; g.add(a, b); g.visible = false; scene.add(g); this.flashes.push({ g, t: 0 }); }
    this.f = 0;
  }
  puff(x, y, z, o = {}) { if (this.puffs.length >= PUFFS) this.puffs.shift(); this.puffs.push({ x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 2, t: 0, len: .4, a: .1, b: .02, c: '#fff', d: null, ...o }); }
  burst(n, x, y, z, speed, o) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u) * speed * (.4 + Math.random() * .6); this.puff(x, y, z, { ...o, vx: Math.cos(a) * s + (o.vx || 0), vy: u * speed * .8 + (o.vy || 0), vz: Math.sin(a) * s + (o.vz || 0), len: o.len * (.7 + Math.random() * .6) }); } }
  flash(at, dir, size = .3) { const f = this.flashes[this.f++ % this.flashes.length]; f.g.visible = true; f.t = .05; f.g.position.set(...at); f.g.rotation.set(0, 0, 0); f.dir = dir; f.g.scale.setScalar(size * (.8 + Math.random() * .5)); f.spin = Math.random() * 6; this.glow(at); }
  glow(at) { if (this.light.intensity < 20) { this.light.position.set(...at); this.light.intensity = 9; this.fade = 110; } }
  line(a, b, color = '#ffe9a8', wide = .022, pace = 260) { const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (d < 1.2) return; if (this.lines.length >= LINES) this.lines.shift(); this.lines.push({ a, d, u: [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d], s: 0, color, wide, pace }); }
  spark(p, n = [0, 1, 0], tint = '#dfe7f0') { this.burst(4, ...p, 2.4, { vx: n[0] * 2, vy: n[1] * 2 + .6, vz: n[2] * 2, g: 9, len: .28, a: .05, b: .01, c: '#ffd76a' }); this.burst(2, ...p, .7, { vx: n[0], vy: n[1] + .4, vz: n[2], len: .45, a: .07, b: .16, c: tint, d: '#8e99a8' }); }
  blood(p, head, mine) { if (mine) this.burst(8, ...p, 5, { g: 6, vy: 1, len: .3, a: .05, b: .01, c: '#ffffff', d: head ? '#ffd23a' : '#ff7a3c' }); this.burst(head ? 9 : 5, ...p, 3, { g: 11, vy: 1, len: .35, a: .075, b: .015, c: head ? '#ffe14a' : '#ff7a3c' }); }
  /** A ring of air under the second jump. */
  hop(x, y, z) { for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; this.puff(x + Math.cos(a) * .25, y + .05, z + Math.sin(a) * .25, { vx: Math.cos(a) * 3.4, vz: Math.sin(a) * 3.4, vy: -.6, drag: 5, len: .32, a: .06, b: .012, c: '#eefaff', d: '#8fc4dc' }); } }
  /** Two blades meeting. */
  clash(p) { this.burst(16, ...p, 6, { g: 9, vy: 1, len: .34, a: .045, b: .008, c: '#ffffff', d: '#ffc04a' }); this.flash(p, null, .3); }
  /** Streaks left behind by a dash. v: which way it went. */
  dash(x, y, z, v) { const l = Math.hypot(v[0], v[1]) || 1, u = [v[0] / l, v[1] / l]; for (let i = 0; i < 7; i++) { const a = (Math.random() - .5) * .9, h = .2 + Math.random() * 1.5, b = Math.random() * 1.2; this.line([x - u[1] * a + u[0] * b, y + h, z + u[0] * a + u[1] * b], [x - u[1] * a + u[0] * (b + 3.6), y + h, z + u[0] * a + u[1] * (b + 3.6)], '#bff4ff', .014, 30); } this.burst(7, x, y + .12, z, 1.6, { vx: -u[0] * 2.5, vz: -u[1] * 2.5, len: .3, a: .07, b: .02, c: '#e9f7ff', d: '#8fb6cc' }); }
  update(dt, world, cam) {
    let n = 0; for (let i = this.puffs.length - 1; i >= 0; i--) { const p = this.puffs[i]; p.t += dt; if (p.t >= p.len) { this.puffs.splice(i, 1); continue; } const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const u = p.t / p.len, s = (p.a + (p.b - p.a) * u) * (u > .7 ? (1 - u) / .3 : 1); M.makeScale(s, s, s); M.setPosition(p.x, p.y, p.z); this.pm.setMatrixAt(n, M); C.set(p.c); if (p.d) C.lerp(D.set(p.d), u); this.pm.setColorAt(n++, C); } this.pm.count = n; this.pm.instanceMatrix.needsUpdate = true; this.pm.instanceColor.needsUpdate = true;
    n = 0; for (let i = this.lines.length - 1; i >= 0; i--) { const l = this.lines[i], long = Math.min(7, l.d); if (l.s >= l.d) { this.lines.splice(i, 1); continue; } const a = l.s, b = Math.min(l.d, a + long); Q.setFromUnitVectors(Z, V.set(...l.u)); S.set(l.wide, l.wide, b - a); M.compose(V.set(l.a[0] + l.u[0] * a, l.a[1] + l.u[1] * a, l.a[2] + l.u[2] * a), Q, S); this.lm.setMatrixAt(n, M); this.lm.setColorAt(n++, C.set(l.color)); l.s += dt * l.pace; } this.lm.count = n; this.lm.instanceMatrix.needsUpdate = true; this.lm.instanceColor.needsUpdate = true;
    for (const f of this.flashes) if (f.t > 0) { f.t -= dt; f.g.quaternion.copy(cam.quaternion); f.g.rotateZ(f.spin); if (f.t <= 0) f.g.visible = false; }
    this.light.intensity = Math.max(0, this.light.intensity - dt * (this.fade || 100)); this.shake = Math.max(0, this.shake - dt * 1.9);
  }
  clear() { this.puffs = []; this.lines = []; }
}
const D = new THREE.Color();
