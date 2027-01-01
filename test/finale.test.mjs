// The end of a match: the order of its parts, and that there is time left for the scores.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Finale, pace, plan } from '../src/finale.js';
import { OVER_TIME } from '../shared/config.js';
import { World } from '../shared/world.js';

test('the last kill is slow, the word comes at full speed, and the scores stay up for a while', () => {
  for (const kill of [true, false]) { const p = plan(kill); assert.ok(pace(.05, p.word) < .05); assert.ok(pace(p.word / 2, p.word) < .3); assert.equal(pace(p.word, p.word), 1); assert.ok(OVER_TIME - p.board > 7); }
});
test('kill, word, board: each once, and the camera is never lost or in a wall', () => {
  const w = new World(0), man = (x, z, y = 0) => ({ x, y, z, yaw: 1, pitch: 0, alive: true, info: {} }), cam = { position: { set(...v) { cam.at = v; } }, lookAt() { }, rotateX() { }, rotateY() { }, rotateZ() { }, updateProjectionMatrix() { }, updateMatrixWorld() { } }, fx = { puff() { } };
  for (const [a, b] of [[man(4, 9), man(9, 9)], [man(23, 2, 2), man(0, 0, 4.6)], [man(0, 22, -1.6), man(-21, 19, .4)]]) {
    const prey = { ...b, alive: false, bodyAt: { x: b.x, y: b.y, z: b.z } }, e = new Finale({ world: w, fx, from: [a.x, a.y + 1.6, a.z], prey, pick: () => a, end: 'win', kill: true }), parts = []; for (let t = 0; t < 9; t += 1 / 60) { const p = e.step(1 / 60); if (p) parts.push(p); e.film(cam, 1 / 60); assert.ok(cam.at.every(Number.isFinite)); if (e.t > .8) { const [x, y, z] = cam.at; assert.ok(!w.boxes.some((q) => q[6] !== 2 && x > q[0] && x < q[3] && y > q[1] && y < q[4] && z > q[2] && z < q[5]), `in a wall at ${cam.at}`); } } assert.deepEqual(parts, ['word', 'board']);
  }
});
test('a knife kill is never filmed from inside whoever did it', () => {
  const cam = { position: { set(...v) { cam.at = v; } }, lookAt() { }, rotateX() { }, rotateY() { }, rotateZ() { }, updateProjectionMatrix() { }, updateMatrixWorld() { } }, w = new World(0);
  for (let k = 0; k < 8; k++) { const b = { x: 9, y: 0, z: 9 }, a = { x: 9 + Math.sin(k * .785) * 1.9, y: 0, z: 9 + Math.cos(k * .785) * 1.9 }, prey = { ...b, yaw: 0, alive: false, bodyAt: b, info: {} }, e = new Finale({ world: w, fx: {}, from: [a.x, 1.66, a.z], prey, pick: () => prey, end: 'lose', kill: true }); while (e.t < 2.7) { e.step(1 / 60); e.film(cam, 1 / 60); if (e.t > .8) { const d = Math.hypot(cam.at[0] - a.x, cam.at[2] - a.z); assert.ok(d > .9, `${d.toFixed(2)} m from the killer at ${e.t.toFixed(1)} s, way ${k}`); } } }
});
