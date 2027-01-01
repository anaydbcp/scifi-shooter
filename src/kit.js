// Loads the models and dresses them in flat cartoon shading.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SKINS } from '../shared/config.js';

const ramp = new THREE.DataTexture(new Uint8Array([105, 175, 235, 255]), 4, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
export const toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...o });
export const kit = { skins: [], models: {} };

export async function load(progress) {
  const loader = new GLTFLoader(), base = import.meta.env.BASE_URL + 'models/', files = [...SKINS, 'kit'], part = files.map(() => 0); const weight = [.19, .19, .19, .43];
  const all = await Promise.all(files.map((f, i) => loader.loadAsync(`${base}${f}.glb`, (e) => { part[i] = Math.min(1, e.loaded / (e.total || 2.2e6)); progress(part.reduce((a, v, k) => a + v * weight[k], 0)); }).then((g) => { part[i] = 1; progress(part.reduce((a, v, k) => a + v * weight[k], 0)); return g; })));
  kit.skins = all.slice(0, 3); const scene = all[3].scene; scene.updateMatrixWorld(true); for (const n of scene.children) kit.models[n.name] = bake(n);
}

/** One model as plain float arrays with its colours on the corners; textured parts stay apart. */
function bake(root) {
  const plain = [], textured = []; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  root.traverse((m) => {
    if (!m.isMesh) return; const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = m.material.map && U ? new Float32Array(n * 2) : null, c = m.material.color; nm.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).toArray(pos, i * 3); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, i * 3); c.toArray(col, i * 3); if (uv) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); if (m.material.map.matrix) { const t = new THREE.Vector2(uv[i * 2], uv[i * 2 + 1]); m.material.map.updateMatrix(); t.applyMatrix3(m.material.map.matrix); uv[i * 2] = t.x; uv[i * 2 + 1] = t.y; } } }
    (uv ? textured : plain).push({ pos, nor, col, uv, map: m.material.map, idx: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i) });
  });
  return { plain, textured };
}
/** Join parts, each under its own matrix, into one geometry. list: [{ part, m }] */
export function join(list, uv = false) {
  let n = 0, k = 0; for (const { part } of list) { n += part.pos.length / 3; k += part.idx.length; } const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), tex = uv ? new Float32Array(n * 2) : null, idx = new Uint32Array(k), v = new THREE.Vector3(), nm = new THREE.Matrix3(); let at = 0, i0 = 0;
  for (const { part, m } of list) { nm.getNormalMatrix(m); const c = part.pos.length / 3; for (let i = 0; i < c; i++) { v.fromArray(part.pos, i * 3).applyMatrix4(m).toArray(pos, (at + i) * 3); v.fromArray(part.nor, i * 3).applyMatrix3(nm).normalize().toArray(nor, (at + i) * 3); } col.set(part.col, at * 3); if (tex) tex.set(part.uv, at * 2); for (let i = 0; i < part.idx.length; i++) idx[i0 + i] = part.idx[i] + at; at += c; i0 += part.idx.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (tex) g.setAttribute('uv', new THREE.BufferAttribute(tex, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}
const made = {}, shared = toon({ vertexColors: true });
/** A single loose model, for things that move or vanish. */
export function model(name) { const g = made[name] ??= join(kit.models[name].plain.map((part) => ({ part, m: new THREE.Matrix4() }))); const m = new THREE.Mesh(g, shared); m.castShadow = true; return m; }
export const painted = shared;
