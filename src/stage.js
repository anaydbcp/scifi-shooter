// Draws the rooftops: platforms, neon, the dusk sky, the city far below, pickups and light.
import * as THREE from 'three';
import { kit, join, model, painted, SHADE } from './kit.js';
import { World } from '../shared/world.js';

const PICK = new THREE.Ray(), V = new THREE.Vector3(), U = new THREE.Vector3(), AT = new THREE.Vector3(), CELL = 2, CHUNK = 20, SUN = new THREE.Vector3(-34, 40, 24), HAZE = '#5b7396', worlds = [];
// The lit line round every roof tells you how high it is: low, middle, high, top
const LINES = [[-99, '#3fd8ff'], [.8, '#ff6fae'], [4, '#ffc45e'], [8, '#b9a2ff']], lineAt = (y) => new THREE.Color(LINES.findLast(([h]) => y >= h)[1]);
export class Stage {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.group = null; this.t = 0; const s = this.sun = new THREE.DirectionalLight('#ffdcb8', 3.2), c = s.shadow.camera; c.left = c.bottom = -38; c.right = c.top = 38; c.near = 1; c.far = 120; s.shadow.bias = -.0005; s.shadow.normalBias = .06; s.position.copy(SUN);
    this.sky = new THREE.HemisphereLight('#c4d6ff', '#6b6f8c', 1.5); s.shadow.camera.layers.set(SHADE); scene.add(s, s.target, this.sky); scene.fog = new THREE.Fog(HAZE, 45, 330); scene.background = new THREE.Color(HAZE); this.dome = dusk(); scene.add(this.dome);
    const pm = new THREE.PMREMGenerator(renderer), sky = new THREE.Scene(); sky.add(dusk()); scene.environment = pm.fromScene(sky, .03, .1, 1000).texture; scene.environmentIntensity = .5; pm.dispose(); painted.shadowSide = THREE.DoubleSide;
  }
  /** Shadow detail follows the graphics settings. */
  shade(on, fine) { this.sun.castShadow = on; const n = fine ? 3072 : 2048; if (this.sun.shadow.mapSize.x !== n) { this.sun.shadow.mapSize.set(n, n); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } }
  /** On weak machines the city below is left out. */
  detail(level) { this.level = level; if (this.city) this.city.visible = level !== 'low'; }
  build(index) {
    this.clear(); const world = this.world = worlds[index] ??= new World(index), G = this.group = new THREE.Group(); this.scene.add(G);
    const blocks = new Map(), lamps = [], lines = [], signs = [], one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), own = (m) => { m.userData.own = m.userData.paint = true; G.add(m); return m; };
    const sort = (p, m, block) => { for (const part of kit.models[p.m]) { if (part.name === 'Sign') signs.push({ part, m }); else if (part.name === 'Light' || part.name === 'Screen') lamps.push({ part, m }); else if (part.name === 'Edge') lines.push({ part, m, color: lineAt(p.edge ?? 9) }); else block.push({ part, m }); } };
    for (const p of world.parts) { const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(up, p.q * Math.PI / 2), one.setScalar(p.k || 1)), key = `${Math.floor((p.x + 30) / CHUNK)},${Math.floor((p.z + 30) / CHUNK)}`; if (!blocks.has(key)) blocks.set(key, []); sort(p, m, blocks.get(key)); }
    this.solid = []; this.cells = null; for (const list of blocks.values()) { if (!list.length) continue; const m = new THREE.Mesh(join(list), painted); m.castShadow = m.receiveShadow = true; m.userData.own = true; m.layers.enable(SHADE); G.add(m); this.solid.push(m); }
    for (const m of this.solid) { m.updateMatrixWorld(true); m.matrixAutoUpdate = false; }
    own(new THREE.Mesh(join(lines), new THREE.MeshBasicMaterial({ vertexColors: true }))); if (lamps.length) own(new THREE.Mesh(join(lamps), new THREE.MeshBasicMaterial({ vertexColors: true }))); if (signs.length) own(new THREE.Mesh(join(signs), new THREE.MeshBasicMaterial({ map: kit.signs })));
    this.city = own(skyline()); this.detail(this.level);
    // ---- launch pads
    this.lifts = world.lifts.map((l) => [0, 1, 2].map(() => { const r = own(new THREE.Mesh(new THREE.RingGeometry(.78, .88, 40), new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))); r.rotation.x = -Math.PI / 2; r.position.set(l.x, l.y, l.z); return r; }));
    // ---- pickups
    this.pads = world.pads.map((p) => { const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); const ring = new THREE.Mesh(new THREE.RingGeometry(.52, .6, 40), new THREE.MeshBasicMaterial({ color: '#5cf0a0', transparent: true, opacity: .95 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .07; const item = model('Pickup_Health'); item.scale.setScalar(1.25); g.add(ring, item); G.add(g); return { g, ring, item, up: true }; });
    return world;
  }
  /** What is drawn where a shot ends: solid boxes stand in for round things, so a hole has to look for the real surface. from: just before the wall, u: which way. */
  skin(from, u, far) {
    const cells = this.cells ??= sorted(this.solid), to = from.map((v, i) => v + u[i] * far), lo = [0, 2].map((k) => Math.floor(Math.min(from[k], to[k]) / CELL)), hi = [0, 2].map((k) => Math.floor(Math.max(from[k], to[k]) / CELL)); let best = far, n = null; PICK.set(V.set(...from), U.set(...u));
    for (let x = lo[0]; x <= hi[0]; x++) for (let z = lo[1]; z <= hi[1]; z++) for (const t of cells.get(x * 1000 + z) || []) { if (!PICK.intersectTriangle(t.a, t.b, t.c, true, AT)) continue; const d = AT.distanceTo(V); if (d < best) { best = d; n = t; } }
    return n && { p: from.map((v, i) => v + u[i] * best), n: new THREE.Triangle(n.a, n.b, n.c).getNormal(AT).toArray() };
  }
  pad(i, up) { const p = this.pads[i]; if (!p) return; p.up = up; p.item.visible = up; p.ring.material.opacity = up ? .95 : .2; }
  update(dt, near) { this.t += dt; for (const p of this.pads) { p.item.rotation.y += dt * 1.8; p.item.position.y = .85 + Math.sin(this.t * 2.4 + p.g.position.x) * .07; } this.lifts.forEach((l, k) => l.forEach((r, i) => { const u = (this.t * 1.1 + i / 3) % 1; r.position.y = this.world.lifts[k].y + .32 + u * 1.9; r.material.opacity = Math.sin(u * Math.PI) * .8; r.scale.setScalar(1 - u * .3); })); this.dome.position.set(near.x, 0, near.z); }
  clear() { if (!this.group) return; this.scene.remove(this.group); this.group.traverse((m) => { if (m.userData.own) m.geometry.dispose(); if (m.userData.paint) m.material.dispose(); }); this.group = null; }
}
/** Every drawn triangle, by the squares of floor it is above. */
function sorted(meshes) { const cells = new Map(); for (const m of meshes) { const p = m.geometry.attributes.position, i = m.geometry.index, at = (k) => new THREE.Vector3().fromBufferAttribute(p, i.getX(k)), c = (v) => Math.floor(v / CELL); for (let k = 0; k < i.count; k += 3) { const t = { a: at(k), b: at(k + 1), c: at(k + 2) }, xs = [t.a.x, t.b.x, t.c.x], zs = [t.a.z, t.b.z, t.c.z]; for (let x = c(Math.min(...xs)); x <= c(Math.max(...xs)); x++) for (let z = c(Math.min(...zs)); z <= c(Math.max(...zs)); z++) { const key = x * 1000 + z; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(t); } } } return cells; }
/** The same roofs, grown to towers and sunk into the haze, so the world goes on without pulling the eye. */
function skyline() {
  const list = [], up = new THREE.Vector3(0, 1, 0); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, tone = new THREE.Color();
  for (let i = 0; i < 54; i++) { const a = i / 54 * Math.PI * 2 + rnd() * .1, far = 75 + rnd() * 150, k = 3 + rnd() * 3.4, top = -46 + rnd() * 50 * (far / 200), name = ['Tower_4x4', 'Tower_4x2', 'Tower_2x2'][i % 3], m = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * far, top, Math.sin(a) * far), new THREE.Quaternion().setFromAxisAngle(up, Math.floor(rnd() * 4) * Math.PI / 2), new THREE.Vector3(k, k * (2.6 + rnd() * 2.5), k)); for (const part of kit.models[name]) if (part.name !== 'Sign') list.push({ part, m, color: part.name === 'Edge' ? tone.clone().set(['#c9a08a', '#b98aa8', '#7fb4cf'][i % 3]) : tone.clone().set('#3d5072') }); }
  const m = new THREE.Mesh(join(list), new THREE.MeshBasicMaterial({ vertexColors: true })); m.frustumCulled = false; return m;
}
/** Dusk: indigo overhead, rose and peach along the edge of the world, and a low sun. */
function dusk() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN.clone().setY(9).normalize() } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d; uniform vec3 sun;
    void main(){ vec3 v = normalize(d); float h = v.y, s = max(dot(v, sun), 0.);
      vec3 haze = vec3(.105, .171, .305), rose = vec3(.62, .33, .36), peach = vec3(1.05, .58, .32), deep = vec3(.022, .062, .170);
      vec3 k = mix(haze, rose, smoothstep(-.16, .05, h) * (.12 + .88 * pow(s, 1.3))); k = mix(k, peach, exp(-pow((h - .05) * 9., 2.)) * pow(s, 2.) * .8); k = mix(k, deep, smoothstep(.02, .62, h)); k = mix(k, haze, smoothstep(-.02, -.3, h));
      k += vec3(1.3, .62, .3) * pow(s, 60.) * .5; k = mix(k, vec3(2.2, 1.5, .95), smoothstep(.9966, .9974, s));
      gl_FragColor = vec4(k, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); m.frustumCulled = false; m.renderOrder = -1; return m;
}
