// Turns the raw Quaternius packs into public/models/kit.glb, one named node per model, and measures
// the city pieces for shared/colliders.js.
// Usage: node tools/build-assets.mjs <folder holding city/, guns/, parts/ and the signs.png made by build-signs.py>
//   city  Cyberpunk Game Kit     guns, parts  Sci-Fi Modular Guns
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const raw = process.argv[2]; if (!raw) throw new Error('give the folder with the raw packs');
const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS), out = new URL('../public/models/', import.meta.url).pathname; mkdirSync(out, { recursive: true }); await MeshoptSimplifier.ready;
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('kit'), mats = new Map(), colliders = {}, r3 = (v) => Math.round(v * 1000) / 1000;
// One calm family of slates for everything you stand on; coral and the neon edge are the only loud parts
const PAINT = { Floor: '#a3adbd', LightGrey: '#c3ccd8', Grey: '#5d6a80', DarkGrey: '#3c475c', Black: '#1e2636', MetalLight: '#8b98ac', Pipe: '#6c7c94', Orange: '#f0764a', Screen: '#63e6ff', Light: '#ffe9c4', Edge: '#ffffff', Sign: '#ffffff', LightGreen: '#5cf0a0', Green: '#2f8f6a', Gold: '#e8b04a', Red: '#ff4f5e', GunWhite: '#e3e7ec', GunGrey: '#4c5460', GunBlack: '#20252c', GunMain: '#f08a24', GunGlass: '#54c8dc' };
const linear = (h) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const material = (name) => { if (!PAINT[name]) throw new Error(`no colour for ${name}`); if (!mats.has(name)) mats.set(name, doc.createMaterial(name).setBaseColorFactor([...linear(PAINT[name]), 1])); if (name === 'Sign') mats.get(name).setBaseColorTexture(doc.createTexture('signs').setImage(readFileSync(join(raw, 'signs.png'))).setMimeType('image/png')); return mats.get(name); };

/** tris: [{ mat, p: [3 points], n: [3 normals] }] */
function add(name, tris, keep = 1) {
  const node = doc.createNode(name), mesh = doc.createMesh(name), by = new Map(); node.setMesh(mesh); scene.addChild(node); for (const t of tris) { if (!by.has(t.mat)) by.set(t.mat, []); by.get(t.mat).push(t); } let count = 0;
  for (const [mat, list] of by) {
    const seen = new Map(), pos = [], nor = [], tex = [], uv = mat === 'Sign'; let idx = []; for (const t of list) for (let i = 0; i < 3; i++) { const k = [...t.p[i], ...t.n[i], ...(uv ? t.uv[i] : [])].map((v) => v.toFixed(3)).join(); if (!seen.has(k)) { seen.set(k, pos.length / 3); pos.push(...t.p[i]); nor.push(...t.n[i]); if (uv) tex.push(...t.uv[i]); } idx.push(seen.get(k)); }
    idx = idx.reduce((a, v, i) => (i % 3 === 2 ? (a.at(-1) !== a.at(-2) && a.at(-1) !== v && a.at(-2) !== v ? [...a, v] : a.slice(0, -2)) : (a.push(v), a)), []);
    if (keep < 1 && idx.length > 150) { const [less] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), new Float32Array(pos), 3, new Float32Array(nor), 3, [.25, .25, .25], null, Math.floor(idx.length * keep / 3) * 3, .012, ['LockBorder']); idx = [...less]; }
    count += idx.length / 3; const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer); const prim = doc.createPrimitive().setMaterial(material(mat)).setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor))).setIndices(acc('SCALAR', new Uint32Array(idx))); if (uv) prim.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(tex))); mesh.addPrimitive(prim);
  }
  return count;
}
async function gltf(file, prefix = 'Gun') {
  const d = await io.read(file), res = []; for (const node of d.getRoot().listNodes()) { const m = node.getWorldMatrix(), mesh = node.getMesh(); if (!mesh) continue; for (const q of mesh.listPrimitives()) { const P = q.getAttribute('POSITION'), N = q.getAttribute('NORMAL'), I = q.getIndices(), U = q.getAttribute('TEXCOORD_0'), pt = (i) => { const [x, y, z] = P.getElement(i, []); return [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]); }, nm = (i) => { const [x, y, z] = N.getElement(i, []), v = [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z), l = Math.hypot(...v) || 1; return v.map((c) => c / l); }; for (let i = 0; i < I.getCount(); i += 3) { const a = [0, 1, 2].map((k) => I.getScalar(i + k)); res.push({ mat: prefix + q.getMaterial().getName(), uv: U && a.map((i) => U.getElement(i, [])), p: a.map(pt), n: a.map(nm), node: node.getName() }); } } } return res;
}
const box = (tris) => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const t of tris) for (const p of t.p) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[k]); b[k + 3] = Math.max(b[k + 3], p[k]); } return b.map(r3); };
/** Turn a gun (barrel along +x) to face +z, scale it to metres and put the grip on the origin. */
const fit = (tris, s, grip) => tris.map((t) => ({ mat: t.mat, p: t.p.map(([x, y, z]) => [-(z - grip[2]) * s, (y - grip[1]) * s, (x - grip[0]) * s]), n: t.n.map(([x, y, z]) => [-z, y, x]) }));
const move = (tris, d) => tris.map((t) => ({ ...t, p: t.p.map((p) => p.map((v, k) => v + d[k])) }));

// ---- the city. Everything is made 2.5 times bigger, which turns the 4x4 platform into a 9.7 m one and the door into a real door
const K = 2.5;
const PLATFORM = /^Platform_/, LOUD = /^(Lootbox|Turret_Teleporter)$/, SKIP = /^(Character|Enemy|Turret_(Cannon|Gun)|Collectible|Lever|Pickup_(Heart|Tank)|Cable|Pipe|Rail|TV|Antenna|Sign_Corner_(Small|Hazard|3_Fenced))/;
/** Pieces of a model that hang together. */
function chunks(tris) { const par = new Map(), root = (k) => { while (par.get(k) !== k) k = par.get(k); return k; }, key = (p) => p.map((v) => v.toFixed(2)).join(); for (const t of tris) { const k = t.p.map(key); for (const q of k) if (!par.has(q)) par.set(q, q); for (const q of k.slice(1)) { const a = root(k[0]), b = root(q); if (a !== b) par.set(a, b); } } const by = new Map(); for (const t of tris) { const r = root(key(t.p[0])); if (!by.has(r)) by.set(r, []); by.get(r).push(t); } return [...by.values()]; }
const files = []; (function walk(d) { for (const e of readdirSync(d + '/', { withFileTypes: true })) if (e.isDirectory()) walk(join(d, e.name)); else if (e.name.endsWith('.gltf')) files.push(join(d, e.name)); })(join(raw, 'city')); files.sort(); const report = [];
for (const f of files) {
  const name = basename(f, '.gltf'); if (SKIP.test(name)) continue;
  let tris = (await gltf(f, '')).map((t) => { const v = t.uv ? (t.uv[0][1] + t.uv[1][1] + t.uv[2][1]) / 3 : 0; return { ...t, p: t.p.map((p) => p.map((c) => c * K)), mat: /^Texture/.test(t.mat) ? (v > .68 && v < .73 ? (PLATFORM.test(name) ? 'Edge' : 'LightGrey') : 'Sign') : t.mat === 'Orange' && !LOUD.test(name) ? 'Pipe' : t.mat }; });
  if (PLATFORM.test(name)) { // the ground you stand on goes to y = 0 and gets its own colour
    const area = new Map(), size = (t) => { const [a, b, c] = t.p; return Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2; }; for (const t of tris) if (t.n[0][1] > .95) { const y = t.p[0][1].toFixed(2); area.set(y, (area.get(y) || 0) + size(t)); } const top = +[...area].sort((a, b) => b[1] - a[1])[0][0]; report.push(`${name} ground at ${top}`);
    tris = tris.map((t) => ({ ...t, mat: t.n[0][1] > .95 && Math.abs(t.p[0][1] - top) < .03 && size(t) > .3 ? 'Floor' : t.mat, p: t.p.map(([x, y, z]) => [x, y - top, z]) }));
    if (name === 'Platform_4x4' || name === 'Platform_4x2' || name === 'Platform_2x2') add(name.replace('Platform', 'Tower'), chunks(tris).filter((c) => { const b = box(c); return c.length <= 80 && (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]) > 1; }).flat());
  }
  if (name === 'Platform_2x2') { const near = chunks(tris).filter((c) => { const b = box(c); return b[0] > -2.75 && b[3] < 2.75 && b[2] > -2.75 && b[5] < 2.75; }).flat(); colliders.Platform_Nest = box(near); add('Platform_Nest', near, .6); }   // nothing sticking out, for where people run underneath
  colliders[name] = box(tris); const n = add(name, tris, tris.length > 4000 ? .55 : 1); report.push(`${name} ${tris.length}>${n}`);
}
// ---- the guns: a long rifle with a scope from the parts set, a sidearm, a canister
const rifle = await gltf(join(raw, 'guns', 'Sniper_1.gltf')), scope = await gltf(join(raw, 'parts', 'Scope_1.gltf')), sb = box(scope), rb = box(rifle); const top = rifle.flatMap((t) => t.p).filter((p) => p[0] > .1 && p[0] < .45).reduce((m, p) => Math.max(m, p[1]), 0);
const RIFLE = { s: .54, grip: [-.15, .04, 0] }, whole = [...rifle.filter((t) => !t.node.startsWith('Magazine')), ...move(scope, [.28 - (sb[0] + sb[3]) / 2, top - sb[1] - .025, 0])]; add('Sniper', fit(whole, RIFLE.s, RIFLE.grip), .7); add('Sniper_Mag', fit(rifle.filter((t) => t.node.startsWith('Magazine')), RIFLE.s, RIFLE.grip));
const hand = await gltf(join(raw, 'guns', 'Pistol_2.gltf')); add('Pistol', fit(hand, .36, [-.06, -.05, 0]));
const SMG = { s: .46, grip: [-.1, -.02, 0] }, smg = chunks(await gltf(join(raw, 'guns', 'SMG_1.gltf'))).filter((c) => { const b = box(c); return (b[0] + b[3]) / 2 > -.3; }).flat(),   // without its stock, which would fill half the screen
  isMag = (t) => t.node.startsWith('Magazine'); add('Smg', fit(smg.filter((t) => !isMag(t)), SMG.s, SMG.grip)); add('Smg_Mag', fit(smg.filter(isMag), SMG.s, SMG.grip));
for (const n of new Set(smg.map((t) => t.node))) console.log('smg part', n, box(smg.filter((t) => t.node === n)).join(' ')); for (const [n, t] of [['Smg', fit(smg.filter((t) => !isMag(t)), SMG.s, SMG.grip)], ['Smg_Mag', fit(smg.filter(isMag), SMG.s, SMG.grip)]]) console.log(n, box(t).join(' '));
await doc.transform(dedup(), prune({ keepAttributes: true }), quantize({ quantizePosition: 14, quantizeNormal: 8 })); await io.write(join(out, 'kit.glb'), doc);
writeFileSync(new URL('../shared/colliders.js', import.meta.url), `// Made by tools/build-assets.mjs: the size of every model, [x0, y0, z0, x1, y1, z1].\nexport const SIZE = {\n${Object.entries(colliders).map(([k, v]) => `  ${k}: [${v.join(', ')}],`).join('\n')}\n};\n`);
console.log(report.join('\n'), 'rifle top', r3(top), rb.join(' '));
