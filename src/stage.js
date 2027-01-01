// Draws a map: sky, ground, props, pickups, light.
import * as THREE from 'three';
import { kit, join, toon, model, painted } from './kit.js';
import { World } from '../shared/world.js';
import { MAPS } from '../shared/maps.js';

const GUNPAD = { rocket: 'RocketLauncher', launcher: 'GrenadeLauncher', cannon: 'ShortCannon', nade: 'Grenade', health: 'Health' };
const GLOW = { health: '#58d26b', nade: '#f2b632', rocket: '#ff5a3c', launcher: '#ff8d3c', cannon: '#ffb13c' };
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
let worlds = [];

export class Stage {
  constructor(renderer, scene) { this.renderer = renderer; this.scene = scene; this.group = null; this.sun = new THREE.DirectionalLight('#fff', 2.5); this.sun.shadow.mapSize.set(2048, 2048); const c = this.sun.shadow.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 1; c.far = 150; this.sun.shadow.bias = -.0012; this.sun.shadow.normalBias = .09; this.sky = new THREE.HemisphereLight('#fff', '#8a7a60', 1.4); scene.add(this.sun, this.sun.target, this.sky); this.t = 0; }
  build(index) {
    this.clear(); const world = this.world = worlds[index] ??= new World(index), map = world.map; for (const b of world.barrels) b.up = true; const G = this.group = new THREE.Group(), R = seeded(index * 77 + 5); this.scene.add(G);
    // ---- props, joined into a single mesh
    const list = [], tex = new Map(), put = (name, x, y, z, q, k = 1) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), q), new THREE.Vector3(k, k, k)), mod = kit.models[name]; for (const part of mod.plain) list.push({ part, m }); for (const part of mod.textured) { if (!tex.has(part.map)) tex.set(part.map, []); tex.get(part.map).push({ part, m }); } };
    for (const p of world.props) if (!p.bang) put(p.m, p.x, p.y, p.z, p.q * Math.PI / 2);
    // Scenery beyond the fence
    const e = map.half; for (let i = 0; i < 66; i++) { const a = R() * Math.PI * 2, r = e * 1.45 + R() * 34, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.max(Math.abs(x), Math.abs(z)) < e + 7) continue; const s = R(); if (s < .66) put(`Tree_${1 + (R() * 4 | 0)}`, x, 0, z, R() * 6, 1 + R() * .7); else if (s < .9) { const q = (R() * 4 | 0) * Math.PI / 2, n = 1 + (R() * 3 | 0); for (let h = 0; h < n; h++) put('Container_Long', x + (R() - .5) * .5, h * 2.14, z, q); } else put(['Structure_3', 'Structure_1', 'WaterTank_Platform'][(R() * 3) | 0], x, 0, z, Math.atan2(-x, -z)); }
    const yard = new THREE.Mesh(join(list), painted); yard.castShadow = yard.receiveShadow = true; G.add(yard);
    for (const [map_, parts] of tex) { map_.wrapS = map_.wrapT = THREE.RepeatWrapping; map_.matrixAutoUpdate = false; map_.matrix.identity(); map_.anisotropy = 4; const m = new THREE.Mesh(join(parts, true), toon({ map: map_, alphaTest: .4, side: THREE.DoubleSide, vertexColors: true })); m.castShadow = false; m.receiveShadow = true; m.userData.own = true; G.add(m); }
    // ---- ground and sky
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(e * 2, e * 2), toon({ map: paintGround(map, world, R) })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.userData.own = true; G.add(ground);
    const beyond = new THREE.Mesh(new THREE.CircleGeometry(220, 40), toon({ color: map.ground[0] })); beyond.rotation.x = -Math.PI / 2; beyond.position.y = -.03; beyond.receiveShadow = true; beyond.userData.own = true; G.add(beyond);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(230, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color(map.sky[0]) }, b: { value: new THREE.Color(map.sky[1]) }, s: { value: new THREE.Vector3(...map.sunFrom).normalize() }, c: { value: new THREE.Color(map.sun) } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 d; uniform vec3 a, b, s, c; void main(){ vec3 n = normalize(d); float h = clamp(n.y * 1.9 + .04, 0., 1.); h = floor(h * 9. + .5) / 9. * .55 + h * .45; float g = dot(n, s); vec3 k = mix(b, a, h); k = mix(k, c, smoothstep(.9965, .9972, g)); k += c * pow(max(g, 0.), 7.) * .2; gl_FragColor = vec4(k, 1.); #include <colorspace_fragment>\n }'.replace('#include', '\n#include') })); dome.frustumCulled = false; dome.userData.own = true; G.add(dome); this.dome = dome;
    const cloud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: index ? '#a8657a' : '#ffffff', fog: false }), 60), M = new THREE.Matrix4(); for (let i = 0; i < 60; i += 5) { const a = R() * 6.3, x = Math.cos(a) * 170, z = Math.sin(a) * 170, y = 52 + R() * 44; for (let k = 0; k < 5; k++) { const s = 7 + R() * 7; M.makeScale(s * 1.5, s * .62, s); M.setPosition(x - Math.sin(a) * (k - 2) * 9, y + R() * 3, z + Math.cos(a) * (k - 2) * 9); cloud.setMatrixAt(i + k, M); } } cloud.frustumCulled = false; cloud.userData.own = true; G.add(cloud); this.cloud = cloud;
    this.scene.fog = new THREE.Fog(map.fog, 55, 190); this.sun.color.set(map.sun); this.sun.intensity = map.sunPower; this.sky.intensity = map.ambient; this.sky.color.set(map.sky[1]).lerp(new THREE.Color('#fff'), .45); this.sky.groundColor.set(map.ground[1]); this.dir = new THREE.Vector3(...map.sunFrom);
    // ---- street lamps
    for (const p of world.props) if (p.m === 'StreetLight') { const a = p.q * Math.PI / 2, x = p.x + Math.sin(a) * 1.5, z = p.z + Math.cos(a) * 1.5; if (index) { const pool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 28), new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(x, .03, z); const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: .045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); cone.position.set(x, 2.7, z); pool.userData.own = cone.userData.own = true; G.add(pool, cone); } }
    // ---- barrels and pickups
    this.barrels = world.barrels.map((b) => { const m = model(b.m); m.receiveShadow = true; m.position.set(b.x, b.y, b.z); G.add(m); return m; });
    this.pads = world.pads.map((p) => { const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); const ring = new THREE.Mesh(new THREE.RingGeometry(.72, .92, 28), new THREE.MeshBasicMaterial({ color: GLOW[p.kind], transparent: true, opacity: .9 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .035; const disc = new THREE.Mesh(new THREE.CircleGeometry(.72, 28), new THREE.MeshBasicMaterial({ color: GLOW[p.kind], transparent: true, opacity: .22, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = .03; const item = model(GUNPAD[p.kind]); item.position.y = .75; item.scale.setScalar(p.kind === 'nade' ? .8 : p.kind === 'health' ? .85 : 1.15); ring.userData.own = disc.userData.own = true; g.add(ring, disc, item); G.add(g); return { g, ring, disc, item, up: true }; });
    return world;
  }
  pad(i, up) { const p = this.pads[i]; if (!p) return; p.up = up; p.item.visible = up; p.ring.material.opacity = up ? .9 : .22; p.disc.material.opacity = up ? .22 : .05; }
  barrel(i, up) { const b = this.world.barrels[i]; if (!b) return; b.up = up; this.barrels[i].visible = up; }
  update(dt, near) { this.t += dt; for (const p of this.pads) { p.item.rotation.y += dt * 1.6; p.item.position.y = .62 + Math.sin(this.t * 2.2 + p.g.position.x) * .09; } this.cloud.rotation.y += dt * .004; const k = 68 / 2048, x = Math.round(near.x / k) * k, z = Math.round(near.z / k) * k; this.sun.target.position.set(x, 0, z); this.sun.position.copy(this.dir).add(this.sun.target.position); this.dome.position.set(near.x, 0, near.z); }
  clear() { if (!this.group) return; this.scene.remove(this.group); this.group.traverse((m) => { if (m.userData.own) { m.geometry?.dispose(); m.material?.map?.isCanvasTexture && m.material.map.dispose(); m.material?.dispose(); } else if (m.isMesh && m.geometry.attributes.position.count > 20000) m.geometry.dispose(); }); this.group = null; }
}

function paintGround(map, world, R) {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), k = S / (map.half * 2), at = (v) => (v + map.half) * k; g.fillStyle = map.ground[0]; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 150; i++) { g.fillStyle = map.ground[1 + (R() < .3 ? 1 : 0)]; g.globalAlpha = .12 + R() * .22; g.beginPath(); const x = R() * S, y = R() * S, r = 20 + R() * 150; for (let a = 0; a < 9; a++) { const q = a / 9 * Math.PI * 2, d = r * (.65 + R() * .5); g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d * .8); } g.fill(); }
  // dark skirts where things stand
  g.globalAlpha = .16; g.fillStyle = '#1c2126'; for (const b of world.boxes) if (b[1] < .3 && b[4] > .4 && !b.barrel && b[3] - b[0] < 20 && b[5] - b[2] < 20) g.fillRect(at(b[0]) - 7, at(b[2]) - 7, (b[3] - b[0]) * k + 14, (b[5] - b[2]) * k + 14);
  // tyre tracks
  g.globalAlpha = .13; g.lineWidth = .34 * k; g.setLineDash([9, 6]); g.strokeStyle = '#20180e'; for (let i = 0; i < 7; i++) { const a = R() * 6.28, x = R() * S, y = R() * S, q = 400 + R() * 700; for (const o of [0, 1.5 * k]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + Math.cos(a) * q + o, y + Math.sin(a) * q, x + Math.cos(a + .7) * q * 1.7 + o, y + Math.sin(a + .7) * q * 1.7); g.stroke(); } } g.setLineDash([]);
  // painted ring and lanes
  g.globalAlpha = .5; g.strokeStyle = map.id === 'depot' ? '#f2c744' : '#fff2d0'; g.lineWidth = .2 * k; g.beginPath(); g.arc(S / 2, S / 2, 8 * k, 0, 7); g.stroke(); g.setLineDash([1.6 * k, 1.2 * k]); for (const v of [-20, 20]) { g.beginPath(); g.moveTo(0, at(v)); g.lineTo(S, at(v)); g.moveTo(at(v), 0); g.lineTo(at(v), S); g.stroke(); } g.setLineDash([]);
  g.globalAlpha = .3; for (let i = 0; i < 1600; i++) { g.fillStyle = R() < .5 ? map.ground[2] : '#fff4dc'; g.fillRect(R() * S, R() * S, 2 + R() * 4, 2 + R() * 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
