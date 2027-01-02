// Loads the two model files and joins kit pieces into as few meshes as possible.
import * as THREE from 'three';
import { forge } from './knife.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const kit = { body: null, models: {}, signs: null };
export async function load(progress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), base = import.meta.env.BASE_URL + 'models/', files = [['character', .3], ['kit', .7]], part = [0, 0], tell = () => progress(files.reduce((a, [, w], i) => a + w * part[i], 0));
  const [body, all] = await Promise.all(files.map(([f], i) => loader.loadAsync(`${base}${f}.glb`, (e) => { part[i] = Math.min(1, e.loaded / (e.total || 5e5)); tell(); }).then((g) => { part[i] = 1; tell(); return g; })));
  kit.body = body; all.scene.updateMatrixWorld(true); for (const n of all.scene.children) kit.models[n.name] = bake(n); kit.models.Knife = forge();
}
/** One model as plain float arrays, one entry for each material. */
function bake(root) {
  const list = [], v = new THREE.Vector3(), nm = new THREE.Matrix3(); root.traverse((m) => {
    if (!m.isMesh) return; const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, n = P.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); nm.getNormalMatrix(m.matrixWorld); for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).toArray(pos, i * 3); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, i * 3); }
    const U = g.attributes.uv, uv = m.material.map && U ? new Float32Array(n * 2) : null; if (uv) { kit.signs = m.material.map; for (let i = 0; i < n; i++) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); } }
    list.push({ name: m.material.name, color: m.material.color, pos, nor, uv, idx: Uint32Array.from(g.index.array) });
  }); return list;
}
/** Join parts, each under its own matrix, into one geometry. list: [{ part, m, color }] */
export function join(list) {
  let n = 0, k = 0; for (const { part } of list) { n += part.pos.length / 3; k += part.idx.length; } const tex = list.length && list.every((e) => e.part.uv) ? new Float32Array(n * 2) : null, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), idx = new Uint32Array(k), v = new THREE.Vector3(), nm = new THREE.Matrix3(); let at = 0, i0 = 0;
  for (const { part, m, color } of list) { nm.getNormalMatrix(m); const c = part.pos.length / 3, q = color || part.color, turned = m.determinant() < 0; if (tex) tex.set(part.uv, at * 2); for (let i = 0; i < c; i++) { const o = at + i; v.fromArray(part.pos, i * 3).applyMatrix4(m).toArray(pos, o * 3); v.fromArray(part.nor, i * 3).applyMatrix3(nm).normalize(); nor[o * 4] = v.x * 127; nor[o * 4 + 1] = v.y * 127; nor[o * 4 + 2] = v.z * 127; col[o * 4] = q.r * 255; col[o * 4 + 1] = q.g * 255; col[o * 4 + 2] = q.b * 255; col[o * 4 + 3] = 255; } for (let i = 0; i < part.idx.length; i++) idx[i0 + i] = part.idx[turned ? i - i % 3 + 2 - i % 3 : i] + at; at += c; i0 += part.idx.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); if (tex) g.setAttribute('uv', new THREE.BufferAttribute(tex, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
export const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .05 });
/** Layer 1 is what the sun sees. Nothing is drawn on screen from it. */
export const SHADE = 1;
const made = {}, still = new THREE.Matrix4();
/** A whole weapon from its pieces. g: one of GUNS. */
export function weapon(g) { const o = new THREE.Group(); o.add(model(g.model)); if (g.clip) o.add(model(g.clip)); if (g.pump) { o.pump = model(g.pump); o.add(o.pump); } return o; }
/** A single loose model, for things that move or vanish. */
export function model(name) { const m = new THREE.Mesh(made[name] ??= join(kit.models[name].map((part) => ({ part, m: still }))), painted); m.castShadow = true; m.layers.enable(SHADE); return m; }
