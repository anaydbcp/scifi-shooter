// Last step for the models: a simpler body for far away and for shadows, no unused clips, and packed for a quick download.
// Usage: node tools/pack.mjs <folder with character.glb and kit.glb as the other two tools made them>
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const from = process.argv[2]; if (!from) throw new Error('give the folder with the two models'); await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), out = new URL('../public/models/', import.meta.url).pathname;
for (const f of ['character', 'kit']) {
  const doc = await io.read(join(from, `${f}.glb`)), R = doc.getRoot(), buf = R.listBuffers()[0];
  if (f === 'character') {
    for (const a of R.listAnimations()) if (/^(Crouch|Slide)/.test(a.getName())) { for (const s of a.listSamplers()) s.dispose(); for (const c of a.listChannels()) c.dispose(); a.dispose(); }
    const node = R.listNodes().find((n) => n.getMesh()), low = doc.createMesh('Low');
    for (const p of node.getMesh().listPrimitives()) {
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), n = P.getCount(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos.set(P.getElement(i, []), i * 3); nor.set(N.getElement(i, []), i * 3); }
      const idx = Uint32Array.from(p.getIndices().getArray()), [less, off] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nor, 3, [.15, .15, .15], null, Math.floor(idx.length * .2 / 3) * 3, .02); console.log('body', idx.length / 3, '>', less.length / 3, 'off by', off.toFixed(4));
      const q = doc.createPrimitive().setMaterial(p.getMaterial()).setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint16Array.from(less)).setBuffer(buf)); for (const s of p.listSemantics()) q.setAttribute(s, p.getAttribute(s)); low.addPrimitive(q);
    }
    const twin = doc.createNode('Low').setMesh(low).setSkin(node.getSkin()); const up = node.getParentNode(); up ? up.addChild(twin) : R.listScenes()[0].addChild(twin);
  }
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true }), ...(f === 'kit' ? [reorder({ encoder: MeshoptEncoder })] : [])); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); await io.write(join(out, `${f}.glb`), doc);
}
