// Movement, the three guns, and the ways bots find, on small hand-made worlds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, fresh, gun, spread, canDash } from '../shared/fighter.js';
import { B, W, WEAPONS, STEP, BODY, MOVE } from '../shared/config.js';
import { GO } from '../shared/world.js';
import { Brain } from '../shared/bots.js';
import { dice } from '../shared/fighter.js';
import { plain, gap, islands, world, body } from './worlds.mjs';

test('running: quick starts, stops and turns; aiming slows you down', () => {
  const { p, go } = body(plain()); assert.ok(go(4, 1) > MOVE.run * .99, 'slow start'); assert.ok(go(3) < .05, 'slides on'); go(20, 0, 0, 1); go(6, 0, 0, -1); assert.ok(p.vx > MOVE.run * .99, 'slow to turn round'); assert.ok(Math.abs(go(10, 1, B.aim) - MOVE.aim) < .01);
});
test('jump: 1.5 m in about .65 s, falling faster than rising, steered without drift', () => {
  const { p, go } = body(plain()); go(1, 0, B.jump); let n = 1, up = 0, top = 0; while (!p.ground) { if (p.vy > 0) up++; go(1); n++; top = Math.max(top, p.y); } assert.ok(Math.abs(top - 1.5) < .05, `jump ${top}`); assert.ok(Math.abs(n * STEP - .65) < .03, `${n * STEP} s`); assert.ok(up > n / 2);
  go(20, 1); go(1, 1, B.jump); let z = p.z; while (!p.ground) go(1); assert.ok(p.z - z < 1.2, 'drifts'); go(20, 1); go(1, 1, B.jump); go(20, -1); assert.ok(p.vz < -7, 'no control in the air');
});
test('jumping just after an edge, and just before landing, both work', () => {
  const off = (late) => { const { p, go, said } = body(gap(4)); while (p.ground) go(1, 1); go(late, 1); go(1, 1, B.jump); return said.includes('jump'); }; assert.ok(off(4)); assert.ok(!off(9));
  const { p, go, said } = body(plain()); go(1, 0, B.jump); while (p.vy > 0 || p.y > .3) go(1); go(1, 0, B.jump); assert.equal(said.filter((k) => k === 'jump').length, 1); go(6); assert.equal(said.filter((k) => k === 'jump').length, 2);
});
test('dash: 5 m flat, ends at a run, once in the air, back after landing and a wait', () => {
  let { p, go, said } = body(plain()); go(1, 0, B.dash); const z = -p.z; let n = 1; while (p.dash > 0) { go(1); n++; } assert.ok(Math.abs(p.z + z - 5 + .45) < .15 || Math.abs(p.z - 4.95) < .1, `${p.z} m`); assert.ok(Math.abs(n * STEP - .18) < .02); assert.ok(Math.hypot(p.vx, p.vz) <= MOVE.run + 1e-9); go(3); assert.ok(Math.hypot(p.vx, p.vz) < .1, 'glides on'); go(1, 0, B.dash); assert.equal(said.filter((k) => k === 'dash').length, 1); go(50); assert.ok(canDash(p));
  ({ p, go } = body(plain())); go(1, 0, B.dash, 1); assert.ok(p.vx < -20 && Math.abs(p.vz) < 1e-6, 'not along the keys');
  ({ p, go, said } = body(plain(), { y: 60, ground: false })); go(1, 1, B.dash); const y = p.y; go(8, 1); assert.equal(p.y, y, 'falls during a dash'); go(70, 1); assert.equal(p.dashWait, 0); assert.ok(!p.ground); go(1, 1, B.dash); assert.equal(said.filter((k) => k === 'dash').length, 1, 'twice in one flight'); while (!p.ground) go(1); go(2); assert.ok(canDash(p));
});
test('what a jump and a dash clear', () => {
  const clears = (wide, up, dash) => { const { p, go } = body(gap(wide, up), { z: -4 }); let b = 0; while (p.z < 0) go(1, 1); go(1, 1, B.jump); while (p.z < wide - .3 || !p.ground) { b = dash && p.vy <= 0 && canDash(p) ? B.dash : 0; go(1, 1, b); if (p.y < -5) return false; } return Math.abs(p.y - up) < .01; };
  assert.ok(clears(4.5, 0)); assert.ok(clears(4, 1.2)); assert.ok(!clears(7, 0)); assert.ok(clears(9, 0, true)); assert.ok(clears(8, 1, true)); assert.ok(!clears(12, 0, true));
});
test('double jump: once more in the air, and again only after landing', () => {
  const { p, go, said } = body(plain()); go(1, 0, B.jump); let top = 0; while (p.vy > 0) go(1); go(1, 0, B.jump); while (!p.ground) { go(1); top = Math.max(top, p.y); if (p.y > .8) go(1, 0, B.jump); } assert.ok(top > 2.7 && top < 3.1, `${top} m`); assert.ok(said.filter((k) => k === 'again').length === 1, 'more than twice'); go(30); go(1, 0, B.jump); go(12); go(1, 0, B.jump); assert.equal(said.filter((k) => k === 'again').length, 2);
  const back = body(plain()); back.go(20, 1); back.go(1, 1, B.jump); back.go(8, 1); back.go(1, -1, B.jump); assert.ok(back.p.vz < -7, 'the second jump turns you round');
});
test('vaulting: over a crate from the ground, onto an edge you just missed, not onto what is too high or has no room', () => {
  const crate = plain([-1, 0, 2, 1, 1.28, 3.5, 0]), a = body(crate); a.go(30, 1); assert.ok(a.p.z < 1.7 && a.p.y === 0, 'climbs without being asked'); a.go(1, 1, B.jump); assert.ok(a.said.includes('vault')); let n = 0; while (!a.p.ground && n++ < 60) a.go(1, 1); assert.ok(Math.abs(a.p.y - 1.28) < 1e-6, `at ${a.p.y}`); assert.ok(n < 22, `${n} steps`);
  const b = body(gap(4.5, 1.9), { z: -4 }); while (b.p.z < 0) b.go(1, 1); b.go(1, 1, B.jump); while (!b.p.ground && b.p.y > -4) b.go(1, 1); assert.ok(b.said.includes('vault')); assert.ok(Math.abs(b.p.y - 1.9) < 1e-6, `missed: ${b.p.y}`);
  const wall = body(plain([-1, 0, 2, 1, 1.7, 3.5, 0])); wall.go(30, 1); wall.go(1, 1, B.jump); assert.ok(!wall.said.includes('vault')); const low = body(plain([-1, 0, 2, 1, 1.2, 3.5, 0], [-3, 2.4, 1, 3, 3, 5, 0])); low.go(30, 1); low.go(1, 1, B.jump); low.go(40, 1); assert.ok(!low.said.includes('vault')); assert.equal(low.p.y, 0);
});
test('a dash never goes through a wall, from any side', () => {
  const rnd = dice(3, 3), wall = [[-3, 0, 4, 3, 3, 4.1, 0], [-3, 0, -4.1, 3, 3, -4, 0], [3, 0, -4.1, 3.1, 3, 4.1, 0], [-3.1, 0, -4.1, -3, 3, 4.1, 0]], w = plain(...wall);
  for (let i = 0; i < 400; i++) { const { p, go } = body(w, { x: rnd() * 5 - 2.5, z: rnd() * 7 - 3.5 }), yaw = rnd() * 6.3; go(1, 1, B.dash, 0, yaw); go(14, 1, 0, 0, yaw); assert.ok(Math.abs(p.x) < 3 && Math.abs(p.z) < 4, `out at ${p.x} ${p.z}`); }
});
test('nothing underneath means falling, and launch pads land where they aim', () => {
  const w = islands(), a = body(w, { z: 4 }); a.go(60, 1); assert.ok(a.p.y < -5 && !a.p.ground); const l = w.lifts[0];
  for (const keys of [0, 1, -1]) { const { p, go, said } = body(w, { x: l.x, z: l.z }); go(1); assert.ok(said.includes('lift')); while (!p.ground && p.y > -9) go(1, keys); assert.ok(Math.abs(p.y - 5) < .01 && Math.hypot(p.x - 12, p.z + 13) < 3.2, `lands at ${p.x} ${p.y} ${p.z}`); }
});
test('weapons: 1 2 3 pick sniper, pistol, knife; empty reloads; swapping cancels a reload; a click a moment early counts once', () => {
  assert.deepEqual(WEAPONS.map((g) => g.id), ['sniper', 'pistol', 'knife', 'shotgun', 'smg']); const w = plain(), p = fresh(); let fired = 0; const go = (n, b, slot = -1) => { for (let i = 0; i < n; i++) step(p, { s: p.seq + 1, x: 0, z: 0, yaw: 0, pitch: 0, b, w: i ? -1 : slot }, w, (k) => { if (k === 'fire') fired++; }); };
  for (let i = 0; i < 5; i++) { go(1, B.fire); go(76, 0); } assert.equal(fired, 5); go(160, 0); assert.equal(p.mags[W.sniper], 5); go(1, B.fire); go(90, 0); go(2, B.reload); assert.ok(p.load > 0); go(1, 0, 1); assert.equal(p.load, 0); assert.equal(gun(p).id, 'pistol'); go(20, 0);
  const calm = spread(p); for (let i = 0; i < 4; i++) { go(1, B.fire); go(11, 0); } assert.ok(spread(p) > calm, 'never spreads'); go(30, 0); assert.ok(Math.abs(spread(p) - calm) < 1e-9, 'never settles'); go(1, 0, 0); go(20, 0); go(1, 0, 1); go(3, 0); fired = 0; go(1, B.fire); assert.equal(fired, 0); go(20, 0); assert.equal(fired, 1); go(60, B.fire); assert.equal(fired, 2, 'holding is one shot'); go(1, 0, 2); assert.equal(gun(p).id, 'knife'); go(1, 0, 3); assert.equal(p.slot, 2);
});
test('bots: every platform can be reached and left, and nobody falls off', () => {
  const w = islands().nav(), kinds = new Set(w.node.flatMap((a) => a.go.map((g) => g[2]))); for (const k of ['walk', 'jump', 'high', 'dash', 'pad']) assert.ok(kinds.has(GO[k]), k); assert.equal(w.lost.length, 0); const hub = w.open[0]; for (const o of w.open) assert.ok(w.path(...hub.slice(0, 2), ...o.slice(0, 2), hub[2], o[2]) && w.path(...o.slice(0, 2), ...hub.slice(0, 2), o[2], hub[2]), `no way to ${o}`);
  const alone = world([[-5, -.5, -5, 5, 0, 5, 0], [20, -.5, -5, 30, 0, 5, 0]]).nav(); assert.ok(alone.lost.length > 50); assert.ok(alone.open.every((o) => o[0] < 5) || alone.open.every((o) => o[0] > 20));
  for (const foes of [false, true]) { const rnd = dice(5, foes ? 1 : 2), game = { world: w, fighters: new Map(), now: 0, crates: [], foes: () => foes }; for (let i = 0; i < 8; i++) { const o = w.open[(rnd() * w.open.length) | 0]; game.fighters.set(i, { id: i, alive: true, safe: 0, hurtAt: -1e9, hp: 100, max: 100, p: Object.assign(fresh(), { x: o[0], z: o[1], y: o[2] }), brain: new Brain('normal', rnd) }); } for (let t = 0; t < 20 * 90; t++) { game.now += 50; for (const e of game.fighters.values()) { if (foes && rnd() < .02) e.hurtAt = game.now; const c = e.brain.think(e, game, .05); for (let k = 0; k < 3; k++) step(e.p, { ...c, s: e.p.seq + 1, w: k ? -1 : c.w }, w); assert.ok(e.p.y > -3, `bot ${e.id} fell at ${t / 20} s`); } } }
});
