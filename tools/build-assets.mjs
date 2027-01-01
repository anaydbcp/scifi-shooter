// Turns the raw Quaternius packs into public/models/kit.glb, one named node per model, and measures
// the props for shared/colliders.js.
// Usage: node tools/build-assets.mjs <folder holding scene/*.obj, guns/*.gltf and parts/*.gltf>
//   scene  Ultimate Modular Sci-Fi     guns, parts  Sci-Fi Modular Guns
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

import { MAPS, furnish } from '../shared/maps.js';

const raw = process.argv[2]; if (!raw) throw new Error('give the folder with the raw packs');
const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS), out = new URL('../public/models/', import.meta.url).pathname; mkdirSync(out, { recursive: true }); await MeshoptSimplifier.ready;
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('kit'), mats = new Map(), colliders = {}, r3 = (v) => Math.round(v * 1000) / 1000;
const PAINT = { Main: '#d5dbe3', DarkGrey: '#59626f', Accent: '#f0a437', DarkAccent: '#9a5a1a', Black: '#1e232b', Pipes: '#38404c', Light: '#ffffff', Glass: '#7fd0dd', GunWhite: '#e3e7ec', GunGrey: '#4c5460', GunBlack: '#20252c', GunMain: '#f08a24', GunGlass: '#54c8dc' };
const linear = (h) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const material = (name) => { if (!PAINT[name]) throw new Error(`no colour for ${name}`); if (!mats.has(name)) mats.set(name, doc.createMaterial(name).setBaseColorFactor([...linear(PAINT[name]), 1])); return mats.get(name); };

/** tris: [{ mat, p: [3 points], n: [3 normals] }] */
function add(name, tris, keep = 1) {
  const node = doc.createNode(name), mesh = doc.createMesh(name), by = new Map(); node.setMesh(mesh); scene.addChild(node); for (const t of tris) { if (!by.has(t.mat)) by.set(t.mat, []); by.get(t.mat).push(t); } let count = 0;
  for (const [mat, list] of by) {
    const seen = new Map(), pos = [], nor = []; let idx = []; for (const t of list) for (let i = 0; i < 3; i++) { const k = [...t.p[i], ...t.n[i]].map((v) => v.toFixed(3)).join(); if (!seen.has(k)) { seen.set(k, pos.length / 3); pos.push(...t.p[i]); nor.push(...t.n[i]); } idx.push(seen.get(k)); }
    idx = idx.reduce((a, v, i) => (i % 3 === 2 ? (a.at(-1) !== a.at(-2) && a.at(-1) !== v && a.at(-2) !== v ? [...a, v] : a.slice(0, -2)) : (a.push(v), a)), []);
    if (keep < 1 && idx.length > 150) { const [less] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), new Float32Array(pos), 3, new Float32Array(nor), 3, [.25, .25, .25], null, Math.floor(idx.length * keep / 3) * 3, .012, ['LockBorder']); idx = [...less]; }
    count += idx.length / 3; const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer); mesh.addPrimitive(doc.createPrimitive().setMaterial(material(mat)).setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor))).setIndices(acc('SCALAR', new Uint32Array(idx))));
  }
  return count;
}
function obj(file) {
  const V = [], N = [], res = []; let mat = ''; for (const l of readFileSync(file, 'utf8').split('\n')) { const w = l.trim().split(/\s+/); if (w[0] === 'v') V.push(w.slice(1, 4).map(Number)); else if (w[0] === 'vn') N.push(w.slice(1, 4).map(Number)); else if (w[0] === 'usemtl') mat = w[1]; else if (w[0] === 'f') { const c = w.slice(1).map((s) => { const [v, , n] = s.split('/').map(Number); return [V[v - 1], N[n - 1]]; }); for (let i = 1; i < c.length - 1; i++) res.push({ mat, p: [c[0][0], c[i][0], c[i + 1][0]], n: [c[0][1], c[i][1], c[i + 1][1]] }); } } return res;
}
async function gltf(file) {
  const d = await io.read(file), res = []; for (const node of d.getRoot().listNodes()) { const m = node.getWorldMatrix(), mesh = node.getMesh(); if (!mesh) continue; for (const q of mesh.listPrimitives()) { const P = q.getAttribute('POSITION'), N = q.getAttribute('NORMAL'), I = q.getIndices(), pt = (i) => { const [x, y, z] = P.getElement(i, []); return [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]); }, nm = (i) => { const [x, y, z] = N.getElement(i, []), v = [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z), l = Math.hypot(...v) || 1; return v.map((c) => c / l); }; for (let i = 0; i < I.getCount(); i += 3) { const a = [0, 1, 2].map((k) => I.getScalar(i + k)); res.push({ mat: `Gun${q.getMaterial().getName()}`, p: a.map(pt), n: a.map(nm), node: node.getName() }); } } } return res;
}
/** Cut everything above a height off. */
function below(tris, h) {
  const res = []; for (const t of tris) { let poly = t.p.map((p, i) => [p, t.n[i]]); const keep = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], A = a[0][1] <= h, B = b[0][1] <= h; if (A) keep.push(a); if (A !== B) { const k = (h - a[0][1]) / (b[0][1] - a[0][1]); keep.push([0, 1].map((j) => a[j].map((v, c) => v + (b[j][c] - v) * k))); } } for (let i = 1; i < keep.length - 1; i++) res.push({ mat: t.mat, p: [keep[0][0], keep[i][0], keep[i + 1][0]], n: [keep[0][1], keep[i][1], keep[i + 1][1]] }); } return res;
}
const box = (tris) => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const t of tris) for (const p of t.p) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[k]); b[k + 3] = Math.max(b[k + 3], p[k]); } return b.map(r3); };
/** Turn a gun (barrel along +x) to face +z, scale it to metres and put the grip on the origin. */
const fit = (tris, s, grip) => tris.map((t) => ({ mat: t.mat, p: t.p.map(([x, y, z]) => [-(z - grip[2]) * s, (y - grip[1]) * s, (x - grip[0]) * s]), n: t.n.map(([x, y, z]) => [-z, y, x]) }));
const move = (tris, d) => tris.map((t) => ({ ...t, p: t.p.map((p) => p.map((v, k) => v + d[k])) }));

// ---- the station: only what the map uses gets shipped
const used = new Set([...MAPS.flatMap((m) => furnish(m)).flatMap((f) => [...f.parts, ...f.barrels].map((p) => p.m)), 'Details_X']);
const HEAVY = { Props_Chest: .3, Props_ContainerFull: .35, Props_Crate: .42, Props_CrateLong: .4, Props_Pod: .6, Props_Capsule: .7, Door_Double: .6, Wall_2: .6, RoofTile_Vents: .5 }; const report = [];
for (const f of readdirSync(join(raw, 'scene')).filter((n) => n.endsWith('.obj')).sort()) { const name = basename(f, '.obj'), tris = obj(join(raw, 'scene', f)); colliders[name] = box(tris); if (!used.has(name)) continue; const n = add(name, tris, HEAVY[name]); if (HEAVY[name]) report.push(`${name} ${tris.length}>${n}`); }
add('Wall_Low', below(obj(join(raw, 'scene', 'Wall_Empty.obj')), 1.16)); add('Column_Low', below(obj(join(raw, 'scene', 'Column_3.obj')), 2.4));
// ---- the guns: a long rifle with a scope from the parts set, a sidearm, a canister
const rifle = await gltf(join(raw, 'guns', 'Sniper_1.gltf')), scope = await gltf(join(raw, 'parts', 'Scope_1.gltf')), sb = box(scope), rb = box(rifle); const top = rifle.flatMap((t) => t.p).filter((p) => p[0] > .1 && p[0] < .45).reduce((m, p) => Math.max(m, p[1]), 0);
const RIFLE = { s: .54, grip: [-.15, .04, 0] }, whole = [...rifle.filter((t) => !t.node.startsWith('Magazine')), ...move(scope, [.28 - (sb[0] + sb[3]) / 2, top - sb[1] - .025, 0])]; add('Sniper', fit(whole, RIFLE.s, RIFLE.grip), .7); add('Sniper_Mag', fit(rifle.filter((t) => t.node.startsWith('Magazine')), RIFLE.s, RIFLE.grip));
const hand = await gltf(join(raw, 'guns', 'Pistol_2.gltf')); add('Pistol', fit(hand, .36, [-.06, -.05, 0])); const nade = await gltf(join(raw, 'guns', 'Grenade.gltf')); add('Grenade', fit(nade, .46, [0, 0, 0]));
for (const [n, t] of [['Sniper', fit(whole, RIFLE.s, RIFLE.grip)], ['Sniper_Mag', fit(rifle.filter((t) => t.node.startsWith('Magazine')), RIFLE.s, RIFLE.grip)], ['Pistol', fit(hand, .36, [-.06, -.05, 0])], ['Grenade', fit(nade, .46, [0, 0, 0])]]) console.log(n, box(t).join(' '));
await doc.transform(dedup(), prune({ keepAttributes: true }), quantize({ quantizePosition: 14, quantizeNormal: 8 })); await io.write(join(out, 'kit.glb'), doc);
writeFileSync(new URL('../shared/colliders.js', import.meta.url), `// Made by tools/build-assets.mjs: the size of every model, [x0, y0, z0, x1, y1, z1].\nexport const SIZE = {\n${Object.entries(colliders).map(([k, v]) => `  ${k}: [${v.join(', ')}],`).join('\n')}\n};\n`);
console.log(report.join('\n'), 'rifle top', r3(top), rb.join(' '));
