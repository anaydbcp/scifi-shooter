// Draws the station: the shell, its lamps and glass, the sky outside, pickups and light.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { kit, join, model, painted } from './kit.js';
import { World } from '../shared/world.js';

const GLOW = { health: '#45d17c', nade: '#ffb02e' }, CHUNK = 16, SUN = new THREE.Vector3(20, 46, 15), worlds = [];
// Lamps hung in the covered rooms: x, z, colour, strength. Each has a twin on the other side.
const FLOOR = new THREE.Color('#9aa4b0');
const LAMPS = [[18, 4, '#c9f4ff', 30], [18, -16, '#c9f4ff', 26], [6, 20, '#ffe9c9', 30]];
export class Stage {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.group = null; this.t = 0; const s = this.sun = new THREE.DirectionalLight('#fff3df', 2.9), c = s.shadow.camera; c.left = -34; c.right = 34; c.bottom = -34; c.top = 34; c.near = 1; c.far = 110; s.shadow.bias = -.0006; s.shadow.normalBias = .04; s.position.copy(SUN); this.sky = new THREE.HemisphereLight('#dbe8ff', '#8d8478', .75); scene.add(s, s.target, this.sky);
    const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment(); scene.environment = pm.fromScene(room, .04).texture; scene.environmentIntensity = .42; pm.dispose(); scene.background = new THREE.Color('#070a16'); painted.shadowSide = THREE.DoubleSide;
  }
  /** Shadow detail follows the graphics settings. */
  shade(on, fine) { this.sun.castShadow = on; const n = fine ? 4096 : 2048; if (this.sun.shadow.mapSize.x !== n) { this.sun.shadow.mapSize.set(n, n); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } }
  /** Fewer lamps and no distant lamps' cost on weak machines. */
  detail(level) { this.level = level; for (const l of this.lamps || []) l.visible = level !== 'low'; this.sky.intensity = level === 'low' ? 1.5 : .75; }
  build(index) {
    this.clear(); const world = this.world = worlds[index] ??= new World(index); for (const b of world.barrels) b.up = true; const G = this.group = new THREE.Group(); this.scene.add(G);
    // ---- the shell, joined in blocks so that only what is in view gets drawn
    const blocks = new Map(), lamps = [], glass = [], tints = {}, one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), over = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    for (const p of world.parts) { const q = new THREE.Quaternion().setFromAxisAngle(up, p.q * Math.PI / 2); if (p.flip) q.multiply(over); const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), q, p.k ? new THREE.Vector3(...p.k) : one), key = `${Math.floor((p.x + 24) / CHUNK)},${Math.floor((p.z + 24) / CHUNK)}`;
      for (const part of kit.models[p.m]) { if (part.name === 'Glass') { if (!p.open) glass.push({ part, m }); continue; } if (part.name === 'Light') { lamps.push({ part, m }); continue; } if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push({ part, m, color: p.tint && part.name === 'Accent' ? tints[p.tint] ??= new THREE.Color(p.tint) : p.m.startsWith('FloorTile') && part.name === 'Main' ? FLOOR : null }); } }
    for (const list of blocks.values()) { const m = new THREE.Mesh(join(list), painted); m.castShadow = m.receiveShadow = true; m.userData.own = true; G.add(m); }
    const own = (m) => { m.userData.own = m.userData.paint = true; G.add(m); return m; };
    own(new THREE.Mesh(join(lamps), new THREE.MeshBasicMaterial({ color: '#fffdf4' }))); own(new THREE.Mesh(join(glass), new THREE.MeshStandardMaterial({ color: '#8fd8e2', roughness: .08, metalness: 0, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2 })));
    const under = own(new THREE.Mesh(new THREE.PlaneGeometry(49, 49), new THREE.MeshStandardMaterial({ color: '#2a3038' }))); under.rotation.x = -Math.PI / 2; under.position.y = -.09;
    this.lamps = []; for (const [x, z, color, power] of LAMPS) for (const s of [1, -1]) { const l = new THREE.PointLight(color, power, 17, 1.7); l.position.set(x * s, 3.7, z * s); this.lamps.push(l); G.add(l); } this.detail(this.level);
    this.dome = own(space());
    // ---- launch pads
    this.lifts = world.lifts.map((l) => { const rings = [0, 1, 2].map(() => { const r = own(new THREE.Mesh(new THREE.RingGeometry(.72, .8, 40), new THREE.MeshBasicMaterial({ color: '#63e0ff', transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))); r.rotation.x = -Math.PI / 2; r.position.set(l.x, l.y, l.z); return r; }); return rings; });
    // ---- energy cells and pickups
    this.barrels = world.barrels.map((b) => { const m = model(b.m); m.scale.setScalar(b.size); m.receiveShadow = true; m.position.set(b.x, b.y, b.z); const band = new THREE.Mesh(new THREE.CylinderGeometry(b.r + .012, b.r + .012, .1, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ff6a2b' })); band.position.y = .6 / b.size; band.scale.setScalar(1 / b.size); m.add(band); G.add(m); return m; });
    this.pads = world.pads.map((p) => { const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); const ring = new THREE.Mesh(new THREE.RingGeometry(.52, .6, 40), new THREE.MeshBasicMaterial({ color: GLOW[p.kind], transparent: true, opacity: .95 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .02; const disc = new THREE.Mesh(new THREE.CircleGeometry(.52, 40), new THREE.MeshBasicMaterial({ color: GLOW[p.kind], transparent: true, opacity: .25, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = .015; const item = new THREE.Group(); if (p.kind === 'nade') { const m = model('Grenade'); m.scale.setScalar(2.1); item.add(m); } else { const m = new THREE.Mesh(cross(), new THREE.MeshStandardMaterial({ color: GLOW.health, emissive: GLOW.health, emissiveIntensity: .45, roughness: .4 })); m.castShadow = true; item.add(m); } g.add(ring, disc, item); G.add(g); return { g, ring, disc, item, up: true }; });
    return world;
  }
  pad(i, up) { const p = this.pads[i]; if (!p) return; p.up = up; p.item.visible = up; p.ring.material.opacity = up ? .95 : .2; p.disc.material.opacity = up ? .25 : .05; }
  barrel(i, up) { const b = this.world.barrels[i]; if (!b) return; b.up = up; this.barrels[i].visible = up; }
  update(dt, near) { this.t += dt; for (const p of this.pads) { p.item.rotation.y += dt * 1.5; p.item.position.y = .72 + Math.sin(this.t * 2.2 + p.g.position.x) * .06; } for (const l of this.lifts) l.forEach((r, i) => { const u = (this.t * .7 + i / 3) % 1; r.position.y = .33 + u * 1.5; r.material.opacity = Math.sin(u * Math.PI) * .7; r.scale.setScalar(1 - u * .25); }); this.dome.position.set(near.x, 0, near.z); this.dome.rotation.y += dt * .003; }
  clear() { if (!this.group) return; this.scene.remove(this.group); this.group.traverse((m) => { if (m.userData.own) m.geometry.dispose(); if (m.userData.paint) m.material.dispose(); }); this.group = null; }
}
/** The kit's own X, turned upright into a medical cross. */
let plus = null; const cross = () => plus ??= join(kit.models.Details_X.map((part) => ({ part, m: new THREE.Matrix4().makeRotationZ(Math.PI / 4).scale(new THREE.Vector3(1.5, 1.5, 5)) })));
/** Deep space: a soft band of haze, stars, and a ringed planet low on one side. */
function space() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d;
    float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main(){
      vec3 v = normalize(d); float band = exp(-pow(dot(v, normalize(vec3(.35, .55, -.75))) * 2.6, 2.)), haze = n(v * 3.) * .6 + n(v * 7.) * .3 + n(v * 15.) * .1;
      vec3 k = mix(vec3(.006, .009, .024), vec3(.016, .03, .075), v.y * .5 + .5) + band * haze * vec3(.07, .09, .17) + band * pow(haze, 3.) * vec3(.3, .15, .11);
      for (int i = 0; i < 2; i++) { float s = i == 0 ? 90. : 190.; vec3 c = floor(v * s), o = vec3(h(c), h(c + 7.), h(c + 13.)); float r = length(v * s - c - .25 - o * .5), b = h(c + 3.); k += step(.955, b) * smoothstep(.22, .0, r) * (b - .955) * 30. * mix(vec3(1., .85, .7), vec3(.75, .88, 1.), o.x); }
      vec3 p = normalize(vec3(-.62, .5, -.6)); float a = dot(v, p), R = .30; vec3 q = v - p * a; float l = length(q);
      if (a > 0. && l < R) { vec3 nrm = normalize(q + -p * sqrt(R * R - l * l) ); float lit = smoothstep(-.15, .9, dot(nrm, normalize(vec3(.75, .6, .35)))), w = nrm.y * 9. + n(nrm * 4.) * 1.6; vec3 c = mix(vec3(.93, .62, .38), vec3(.72, .36, .25), .5 + .5 * sin(w)); c = mix(c, vec3(.98, .86, .68), .4 * (.5 + .5 * sin(w * 2.3 + 1.))); k = c * (lit * 1.05 + .03) + vec3(.9, .55, .4) * pow(l / R, 9.) * lit * .5; }
      gl_FragColor = vec4(k, 1.);
      #include <colorspace_fragment>
    }` })); m.frustumCulled = false; m.renderOrder = -1; return m;
}
