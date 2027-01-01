// Turns the raw Quaternius glTF files into what the game ships:
//   public/models/*.glb    compact models
//   shared/colliders.js    collision boxes measured from the real meshes
// Usage: node tools/build-assets.mjs <folder holding Characters/ Environment/ Guns/>
import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, quantize, mergeDocuments, unpartition } from '@gltf-transform/functions';

const raw = process.argv[2]; if (!raw) throw new Error('give the folder with the raw pack');
const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
const out = new URL('../public/models/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const r3 = (v) => Math.round(v * 1000) / 1000;

for (const name of ['Soldier', 'Enemy', 'Hazmat']) {
  const doc = await io.read(join(raw, 'Characters', `Character_${name}.gltf`));
  await doc.transform(resample(), dedup(), prune(), quantize());
  await io.write(join(out, `${name.toLowerCase()}.glb`), doc);
}

// Everything static goes into one file, each model a named root node
const all = (await import('@gltf-transform/core')).Document; const kit = new all(); const scene = kit.createScene('kit'); const colliders = {};
const VOX = { Structure_1: .25, Structure_2: .25, Structure_3: .25, Structure_4: .25, Tank: .2, Debris_BrokenCar: .25, WaterTank_Platform: .25, WaterTank_Floor: .25, Pipes: .25, Sofa: .2, Sofa_Small: .2, Debris_Tires: .25 };
for (const dir of ['Environment', 'Guns']) for (const f of readdirSync(join(raw, dir)).filter((n) => n.endsWith('.gltf')).sort()) {
  const name = basename(f, '.gltf'), doc = await io.read(join(raw, dir, f)); const tris = triangles(doc);
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of tris) for (const p of t) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  if (dir === 'Environment') colliders[name] = VOX[name] ? voxelise(tris, VOX[name]) : [[...lo, ...hi].map(r3)];
  const map = mergeDocuments(kit, doc); const root = kit.createNode(name); scene.addChild(root);
  for (const s of doc.getRoot().listScenes()) { const t = map.get(s); for (const c of t.listChildren()) { c.setName(`${name}_mesh`); root.addChild(c); } t.dispose(); }
}
for (const a of kit.getRoot().listAnimations()) a.dispose();
await kit.transform(dedup(), prune(), quantize(), unpartition());
await io.write(join(out, 'kit.glb'), kit);
writeFileSync(new URL('../shared/colliders.js', import.meta.url), `// Made by tools/build-assets.mjs. Boxes are [x0, y0, z0, x1, y1, z1] in model space.\nexport const COLLIDERS = {\n${Object.entries(colliders).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join('\n')}\n};\n`);
console.log(Object.entries(colliders).filter(([, v]) => v.length > 1).map(([k, v]) => `${k}:${v.length}`).join(' '));

function triangles(doc) {
  const res = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue; const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), pts = [];
      for (let i = 0; i < pos.getCount(); i++) { const [x, y, z] = pos.getElement(i, []); pts.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]); }
      for (let i = 0; i < idx.getCount(); i += 3) res.push([pts[idx.getScalar(i)], pts[idx.getScalar(i + 1)], pts[idx.getScalar(i + 2)]]);
    }
  }
  return res;
}

/** Fill the shape with small cubes, close its inside, then join the cubes into as few boxes as possible. */
function voxelise(tris, s) {
  const key = (x, y, z) => `${x},${y},${z}`, cells = new Map();
  for (const [a, b, c] of tris) {
    const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), n = Math.max(1, Math.ceil(Math.max(len(a, b), len(a, c), len(b, c)) / (s * .45)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v); if (p[1] < .02) p[1] = .02;
      const k = key(...p.map((q) => Math.floor(q / s))), e = cells.get(k); if (e) for (let d = 0; d < 3; d++) { e[d] = Math.min(e[d], p[d]); e[d + 3] = Math.max(e[d + 3], p[d]); } else cells.set(k, [...p, ...p]);
    }
  }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const k of cells.keys()) k.split(',').forEach((v, i) => { lo[i] = Math.min(lo[i], +v); hi[i] = Math.max(hi[i], +v); });
  const outside = new Set(), todo = [[lo[0] - 1, lo[1] - 1, lo[2] - 1]]; outside.add(key(...todo[0]));
  while (todo.length) { const p = todo.pop(); for (const [d, e] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const q = [...p]; q[d] += e; if (q[d] < lo[d] - 1 || q[d] > hi[d] + 1) continue; const k = key(...q); if (outside.has(k) || cells.has(k)) continue; outside.add(k); todo.push(q); } }
  const full = (x, y, z) => x >= lo[0] && x <= hi[0] && y >= lo[1] && y <= hi[1] && z >= lo[2] && z <= hi[2] && !outside.has(key(x, y, z));
  const used = new Set(), boxes = []; const free = (x, y, z) => full(x, y, z) && !used.has(key(x, y, z));
  const every = (b, f) => { for (let x = b[0]; x <= b[3]; x++) for (let y = b[1]; y <= b[4]; y++) for (let z = b[2]; z <= b[5]; z++) if (!f(x, y, z)) return false; return true; };
  for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) for (let z = lo[2]; z <= hi[2]; z++) {
    if (!free(x, y, z)) continue; let best = null;
    for (const order of [[0, 2, 1], [2, 0, 1], [1, 0, 2], [1, 2, 0]]) { const b = [x, y, z, x, y, z]; for (const d of order) for (;;) { const layer = [...b]; layer[d] = layer[d + 3] = b[d + 3] + 1; if (!every(layer, free)) break; b[d + 3]++; } const vol = (b[3] - b[0] + 1) * (b[4] - b[1] + 1) * (b[5] - b[2] + 1); if (!best || vol > best.vol) best = { b, vol }; }
    const b = best.b; every(b, (i, j, k) => used.add(key(i, j, k))); const box = [b[0] * s, b[1] * s, b[2] * s, (b[3] + 1) * s, (b[4] + 1) * s, (b[5] + 1) * s];
    // Pull a face in to where the mesh really is, as long as nothing leans on that face
    for (let d = 0; d < 3; d++) for (const side of [0, 3]) {
      const beyond = [...b]; beyond[d] = beyond[d + 3] = b[d + side] + (side ? 1 : -1); if (!every(beyond, (i, j, k) => !full(i, j, k))) continue;
      const face = [...b]; face[d] = face[d + 3] = b[d + side]; let v = side ? -1e9 : 1e9; every(face, (i, j, k) => { const e = cells.get(key(i, j, k)); if (e) v = side ? Math.max(v, e[d + 3]) : Math.min(v, e[d]); return true; }); if (Math.abs(v) < 1e8) box[d + side] = v;
    }
    if (box[1] < .06) box[1] = 0; if (box[3] - box[0] > .02 && box[4] - box[1] > .02 && box[5] - box[2] > .02) boxes.push(box.map(r3));
  }
  return boxes;
}
