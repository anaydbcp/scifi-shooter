// Draws the rooftops: platforms, neon, the night, the other roofs out in it, guns on their crates and light.
import * as THREE from 'three';
import { kit, join, weapon, painted, SHADE } from './kit.js';
import { GUNS } from './guns.js';
import { WEAPONS, W } from '../shared/config.js';
import { offer } from '../shared/fighter.js';
import { World } from '../shared/world.js';

const PICK = new THREE.Ray(), V = new THREE.Vector3(), U = new THREE.Vector3(), AT = new THREE.Vector3(), CELL = 2, CHUNK = 20, SIDE = new THREE.Vector3(0, 0, 1), SUN = new THREE.Vector3(-26, 46, 20), HAZE = '#07080c', worlds = [];
// Roofs throw the shadow of their plain shape: nobody sees the one of every pipe underneath
const PLAIN = { Platform_4x4: 'Tower_4x4', Platform_Crown: 'Tower_4x4', Platform_2x2: 'Tower_2x2' };
// What colour each sign throws on the floor
const THROWN = { Sign_1: '#ffb31f', Sign_2: '#19e08c', Sign_3: '#e83cf0', Light_Square: '#ffe2b0' };
export class Stage {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.group = null; this.t = 0; const s = this.sun = new THREE.DirectionalLight('#fff1e0', 3), c = s.shadow.camera; c.left = c.bottom = -38; c.right = c.top = 38; c.near = 1; c.far = 120; s.shadow.bias = -.0005; s.shadow.normalBias = .06; s.position.copy(SUN);
    this.sky = new THREE.HemisphereLight('#b9c6ea', '#4a4460', 1.25); s.shadow.camera.layers.set(SHADE); scene.add(s, s.target, this.sky); scene.fog = new THREE.Fog(HAZE, 40, 190); scene.background = new THREE.Color(HAZE); this.dome = night(); scene.add(this.dome);
    const pm = new THREE.PMREMGenerator(renderer), sky = new THREE.Scene(); sky.add(night(true)); scene.environment = pm.fromScene(sky, .03, .1, 1000).texture; scene.environmentIntensity = .5; pm.dispose(); painted.shadowSide = THREE.DoubleSide;
  }
  /** Shadow detail follows the graphics settings. */
  shade(on, fine) { this.sun.castShadow = on; const n = fine ? 2048 : 1536; if (this.sun.shadow.mapSize.x !== n) { this.sun.shadow.mapSize.set(n, n); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } }
  build(index) {
    this.clear(); const world = this.world = worlds[index] ??= new World(index), G = this.group = new THREE.Group(); this.scene.add(G);
    const blocks = new Map(), shapes = [], lamps = [], lines = [], signs = [], spots = [], one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), own = (m) => { m.userData.own = m.userData.paint = true; G.add(m); return m; };
    const sort = (p, m, block) => { for (const part of kit.models[p.m]) { if (part.name === 'Sign') signs.push({ part, m }); else if (part.name === 'Light' || part.name === 'Screen') lamps.push({ part, m }); else if (part.name === 'Trim') lines.push({ part, m }); else block.push({ part, m }); } };
    for (const p of world.parts) { const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(up, p.q * Math.PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(SIDE, p.tilt || 0)), p.s ? one.set(...p.s) : one.setScalar(p.k || 1)), key = `${Math.floor((p.x + 30) / CHUNK)},${Math.floor((p.z + 30) / CHUNK)}`; if (!blocks.has(key)) blocks.set(key, []); sort(p, m, blocks.get(key)); for (const part of kit.models[PLAIN[p.m] || p.m]) if (!/Sign|Light$/.test(part.name)) shapes.push({ part, m }); if (THROWN[p.m] && p.y < 9) spots.push({ x: p.x, y: world.floor(p.x, p.z, p.y + .1), z: p.z, r: p.m === 'Light_Square' ? 2.4 : 3, color: THROWN[p.m] }); }
    this.solid = []; this.cells = null; for (const list of blocks.values()) { if (!list.length) continue; const m = new THREE.Mesh(join(list), painted); m.receiveShadow = true; m.userData.own = true; G.add(m); this.solid.push(m); }
    const cast = new THREE.Mesh(join(shapes.map(({ part, m }) => ({ part: { ...part, uv: null }, m }))), painted); cast.castShadow = cast.userData.own = true; cast.layers.set(SHADE); G.add(cast);
    for (const m of [...this.solid, cast]) { m.updateMatrixWorld(true); m.matrixAutoUpdate = false; }
    own(new THREE.Mesh(join(lines), new THREE.MeshStandardMaterial({ map: kit.signs, roughness: .6 }))).receiveShadow = true; own(pools(spots)); if (lamps.length) own(new THREE.Mesh(join(lamps), new THREE.MeshBasicMaterial({ vertexColors: true }))); if (signs.length) own(new THREE.Mesh(join(signs), new THREE.MeshBasicMaterial({ map: kit.signs, color: new THREE.Color().setScalar(1.4) })));
    this.city = skyline(); G.add(this.city);
    // ---- launch pads
    this.lifts = world.lifts.map((l) => [0, 1, 2].map(() => { const r = own(new THREE.Mesh(new THREE.RingGeometry(.78, .88, 40), new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))); r.rotation.x = -Math.PI / 2; r.position.set(l.x, l.y, l.z); return r; }));
    // ---- crates: what is in one turns in the air above it, in a shaft of light of its own colour that shows from far off
    this.crates = world.crates.map((c) => {
      const g = new THREE.Group(), glow = (geo, o) => { const m = own(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, ...o }))); g.add(m); return m; }; g.position.set(c.x, c.y, c.z); G.add(g);
      const ring = glow(new THREE.RingGeometry(.74, .82, 40), { blending: THREE.NormalBlending }), shaft = glow(new THREE.CylinderGeometry(.2, .3, 3.2, 24, 1, true), { map: fade() }); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; shaft.position.y = .74 + 1.6;
      const items = {}; for (const id of Object.keys(GUNS)) if (GUNS[id].tint) { const o = items[id] = new THREE.Group(), m = weapon(GUNS[id]), box = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()); m.position.copy(box).negate(); o.add(m); o.scale.setScalar(id === 'pistol' ? 2 : 1.5); o.visible = false; g.add(o); } return { ...c, g, ring, shaft, items, born: 9 };
    }); this.side = W.pistol; this.crates.forEach((c, i) => this.crate(i, c.w));
    return world;
  }
  /** What is drawn where a shot ends: solid boxes stand in for round things, so a hole has to look for the real surface. from: just before the wall, u: which way. */
  skin(from, u, far) {
    const cells = this.cells ??= sorted(this.solid), to = from.map((v, i) => v + u[i] * far), lo = [0, 2].map((k) => Math.floor(Math.min(from[k], to[k]) / CELL)), hi = [0, 2].map((k) => Math.floor(Math.max(from[k], to[k]) / CELL)); let best = far, n = null; PICK.set(V.set(...from), U.set(...u));
    for (let x = lo[0]; x <= hi[0]; x++) for (let z = lo[1]; z <= hi[1]; z++) for (const t of cells.get(x * 1000 + z) || []) { if (!PICK.intersectTriangle(t.a, t.b, t.c, true, AT)) continue; const d = AT.distanceTo(V); if (d < best) { best = d; n = t; } }
    return n && { p: from.map((v, i) => v + u[i] * best), n: new THREE.Triangle(n.a, n.b, n.c).getNormal(AT).toArray() };
  }
/** w: the gun in crate i from now on, or 0. */
  crate(i, w) { const c = this.crates[i]; if (!c) return; c.real = w; w = offer(w, this.side, i); if (w && w !== c.w) c.born = 0; c.w = w; const id = w ? WEAPONS[w].id : ''; for (const k in c.items) c.items[k].visible = k === id; c.shaft.visible = !!w; c.ring.material.color.set(w ? GUNS[id].tint : '#55606f'); c.ring.material.opacity = w ? .95 : .16; if (w) c.shaft.material.color.set(GUNS[id].tint); }
  /** Your second weapon: crates show you something else instead of it. */
  holds(side) { if (side === this.side) return; this.side = side; this.crates.forEach((c, i) => this.crate(i, c.real)); }
  update(dt, near) { this.t += dt; for (const c of this.crates) { if (!c.w) continue; c.born += dt; const o = c.items[WEAPONS[c.w].id], k = Math.min(1, c.born / .35); o.rotation.y += dt * 1.8; o.position.y = 1.2 + Math.sin(this.t * 2.4 + c.x) * .06 - (1 - k) * .6; c.shaft.material.opacity = (.07 + Math.min(1, Math.hypot(c.x - near.x, c.z - near.z) / 16) * .45) * k; }   // faint when you stand in front of it
     this.lifts.forEach((l, k) => l.forEach((r, i) => { const u = (this.t * 1.1 + i / 3) % 1; r.position.y = this.world.lifts[k].y + .32 + u * 1.9; r.material.opacity = Math.sin(u * Math.PI) * .8; r.scale.setScalar(1 - u * .3); })); this.dome.position.set(near.x, 0, near.z); }
  clear() { if (!this.group) return; this.scene.remove(this.group); this.group.traverse((m) => { if (m.userData.own) m.geometry.dispose(); if (m.userData.paint) m.material.dispose(); }); this.group = null; }
}
/** White at the bottom and gone at the top, for a shaft of light. */
let faded; const fade = () => { if (faded) return faded; const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), f = g.createLinearGradient(0, 64, 0, 0); f.addColorStop(0, '#fff'); f.addColorStop(.5, '#555'); f.addColorStop(1, '#000'); g.fillStyle = f; g.fillRect(0, 0, 4, 64); return (faded = new THREE.CanvasTexture(c)); };
/** Every drawn triangle, by the squares of floor it is above. */
function sorted(meshes) { const cells = new Map(); for (const m of meshes) { const p = m.geometry.attributes.position, i = m.geometry.index, at = (k) => new THREE.Vector3().fromBufferAttribute(p, i.getX(k)), c = (v) => Math.floor(v / CELL); for (let k = 0; k < i.count; k += 3) { const t = { a: at(k), b: at(k + 1), c: at(k + 2) }, xs = [t.a.x, t.b.x, t.c.x], zs = [t.a.z, t.b.z, t.c.z]; for (let x = c(Math.min(...xs)); x <= c(Math.max(...xs)); x++) for (let z = c(Math.min(...zs)); z <= c(Math.max(...zs)); z++) { const key = x * 1000 + z; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(t); } } } return cells; }
/** More roofs like these, hanging in the dark all round. Plain copies, already shaded, so they cost next to nothing. */
function skyline() {
  const list = [], glow = [], up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(); let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const near = i < 14, a = (i * 2.39996) + rnd() * .5, far = near ? 52 + rnd() * 26 : 90 + rnd() * 60, name = ['Far_4x4', 'Far_4x2', 'Far_2x2'][i % 3], x = Math.cos(a) * far, z = Math.sin(a) * far, y = near ? -16 + rnd() * 26 : -30 + rnd() * 52, k = near ? 1.35 + rnd() * .5 : 2 + rnd() * 1.6, dim = Math.max(.1, 1 - far / 165), q = Math.floor(rnd() * 4);
    const add = (n, dx, dz, dy = 0, size = k) => { const c = Math.cos(q * Math.PI / 2), d = Math.sin(q * Math.PI / 2), m = new THREE.Matrix4().compose(new THREE.Vector3(x + dx * c + dz * d, y + dy, z + dz * c - dx * d), new THREE.Quaternion().setFromAxisAngle(up, q * Math.PI / 2), one.setScalar(size)); for (const part of kit.models[n]) (part.uv ? glow : list).push({ part, m, color: part.uv ? new THREE.Color().setScalar(part.name === 'Trim' ? dim * .5 : .35 + dim * .65) : part.color.clone().multiplyScalar(dim) }); };
    add(name, 0, 0); add('Light_Street_' + (1 + i % 2), 1.6 * k, 1.5 * k, 0, 1.3); add(['Computer_Large', 'Lootbox', 'TV_2', 'AC_Stacked'][i % 4], -1.2 * k, -.8 * k, i % 4 === 3 ? 1.7 : 0, 1.3); if (i % 2) add('Sign_Corner_' + (1 + i % 3), 2.2 * k, 2.2 * k, -1.6 * k, k);
  }
  const g = join(list), n = g.attributes.normal, c = g.attributes.color, sun = SUN.clone().normalize(); for (let i = 0; i < n.count; i++) { const l = .16 + .1 * n.getY(i) + .75 * Math.max(0, n.getX(i) * sun.x + n.getY(i) * sun.y + n.getZ(i) * sun.z); c.setXYZ(i, c.getX(i) * l, c.getY(i) * l, c.getZ(i) * l); }
  const all = new THREE.Group(), body = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), signs = new THREE.Mesh(join(glow), new THREE.MeshBasicMaterial({ vertexColors: true, map: kit.signs, fog: false })); for (const m of [body, signs]) { m.frustumCulled = false; m.renderOrder = 1;   // after the roofs in front of them, so that what is hidden costs nothing
    m.userData.own = m.userData.paint = true; all.add(m); } return all;
}
/** Coloured light on the floor next to whatever glows. spots: [{ x, y, z, r, color }] */
function pools(spots) {
  const pos = [], col = [], idx = []; for (const { x, y, z, r, color } of spots) { const at = pos.length / 3, c = new THREE.Color(color); pos.push(x, y + .012, z); col.push(c.r, c.g, c.b); for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; for (const [k, v] of [[.45, .34], [1, 0]]) { pos.push(x + Math.cos(a) * r * k, y + .012, z + Math.sin(a) * r * k); col.push(c.r * v, c.g * v, c.b * v); } const n = (i + 1) % 20, [p, o, P, O] = [at + 1 + i * 2, at + 2 + i * 2, at + 1 + n * 2, at + 2 + n * 2]; idx.push(at, P, p, p, P, o, P, O, o); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
}
/** Night: almost black, a breath of blue low down. lit: the brighter one that only reflections see. */
function night(lit) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { lit: { value: lit ? 1 : 0 } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d; uniform float lit;
    void main(){ float h = normalize(d).y; vec3 k = vec3(.0035, .004, .0065) + vec3(.012, .016, .034) * exp(-pow((h + .12) * 3.2, 2.)) + vec3(.03, .006, .035) * smoothstep(-.1, -.9, h);
      k = mix(k, mix(vec3(.16, .15, .2), vec3(.75, .8, .9), smoothstep(-.3, .8, h)), lit); gl_FragColor = vec4(k, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); m.frustumCulled = false; m.renderOrder = 2; return m;
}
