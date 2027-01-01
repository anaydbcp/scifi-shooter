import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../shared/game.js';
import { World } from '../shared/world.js';
import { fresh, copy, step, strike, facing, sight, eye } from '../shared/fighter.js';
import { B, W, WEAPONS, STEP, MODES, BODY, TICK_MS } from '../shared/config.js';
import { dice } from '../shared/fighter.js';

const run = (g, seconds, each) => { for (let i = 0; i < seconds * 1000 / TICK_MS; i++) { g.tick(TICK_MS); const news = g.news(); each?.(JSON.parse(news(1)), i); } };
const sane = (g) => { for (const e of g.fighters.values()) { for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch']) assert.ok(Number.isFinite(e.p[k]), `${e.name}.${k}`); assert.ok(Math.abs(e.p.x) <= g.world.half && Math.abs(e.p.z) <= g.world.half && e.p.y >= 0 && e.p.y < 20, `${e.name} out of the map ${e.p.x} ${e.p.y} ${e.p.z}`); } };
/** An open stretch of ground with a clear line from a to b. */
const lane = (w, far) => { for (const a of w.open) for (const d of [[far, 0], [0, far]]) { const b = [a[0] + d[0], a[1] + d[1]]; if (Math.abs(b[0]) < w.half - 2 && Math.abs(b[1]) < w.half - 2 && w.clear(...a, ...b) && w.sees([a[0], 1.5, a[1]], [b[0], 1.5, b[1]])) return [a, b]; } throw new Error('no lane'); };

for (const mode of ['ffa', 'tdm']) for (const map of [0, 1]) test(`bots play a whole ${mode} match on map ${map}`, () => {
  const g = new Game({ mode, map, rnd: dice(map + 1, 7) }); g.balance(); let kills = 0, over = 0, next = 0; const start = g.map;
  run(g, MODES[mode].time + 20, (m) => { for (const v of m.v) { if (v[0] === 'kill') kills++; if (v[0] === 'map' && v[1] !== start) next++; } if (g.phase === 'over') over++; if (Math.random() < .02) sane(g); });
  assert.equal(g.fighters.size, 8); assert.ok(kills > 20, `only ${kills} kills`); assert.ok(over > 0, 'never ended'); assert.ok(next > 0, 'never moved on');
});

test('survival: waves grow, and losing everybody ends and restarts it', () => {
  const g = new Game({ mode: 'survival', rnd: dice(3, 3) }); const e = g.join({ name: 'A' }); let most = 0, over = false;
  run(g, 400, () => { most = Math.max(most, g.wave); if (g.phase === 'play' && g.wave < 6) for (const o of g.fighters.values()) if (o.kind && o.alive && Math.random() < .03) g.hurt(o, 9999, e, 0); if (g.wave < 6 && e.alive) e.hp = 100; if (g.phase === 'over') over = true; });
  assert.ok(most >= 6, `reached ${most}`); assert.ok(over); sane(g);
});

test('prediction: replaying commands gives exactly what the server has', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(9, 9) }), e = g.join({}), w = new World(g.map), mine = fresh(); const rnd = dice(4, 4); let n = 0;
  g.tick(TICK_MS); copy(JSON.parse(g.news()(e.id)).me, mine); let c = { x: 0, z: 1, yaw: 0, pitch: 0, b: 0 };
  for (let t = 0; t < 400; t++) {
    const list = []; for (let i = 0; i < 3; i++) { if (rnd() < .06) c = { x: (rnd() * 3 | 0) - 1, z: (rnd() * 3 | 0) - 1, yaw: rnd() * 6, pitch: rnd() - .5, b: rnd() * 64 | 0 }; const s = ++n; list.push([s, c.x, c.z, c.yaw, c.pitch, c.b, rnd() < .02 ? rnd() * 3 | 0 : -1]); }
    for (const o of g.fighters.values()) o.safe = 1e12; g.shells = []; const barrels = g.world.barrels.map((b) => b.up); w.barrels.forEach((b, i) => { b.up = barrels[i]; }); e.p.guns[3] = -1; g.pads.forEach((p) => { p.up = false; p.at = 1e12; });
    g.input(e.id, JSON.parse(JSON.stringify(list)), g.now); for (const [s, x, z, yaw, pitch, b, k] of list) step(mine, { s, x, z, yaw, pitch, b, w: k }, w);
    const got = JSON.parse(JSON.stringify(copy(e.p))); assert.deepEqual(copy(mine), got, `tick ${t}`); g.tick(TICK_MS); g.events = [];
  }
});

test('a shot lands on the target the shooter saw, not where it is now', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(1, 1) }); g.mode = { ...g.mode, fill: 0 }; g.fighters.clear(); const a = g.join({ name: 'a' }), b = g.join({ name: 'b' }), [p, q] = lane(g.world, 9);
  a.safe = b.safe = 0; a.p.x = p[0]; a.p.z = p[1]; a.p.y = b.p.y = 0; b.p.x = q[0]; b.p.z = q[1]; for (let i = 0; i < 6; i++) { a.heard = b.heard = g.now; g.tick(TICK_MS); } const then = g.now - 100; const side = [-(q[1] - p[1]) / 9, (q[0] - p[0]) / 9]; b.p.x += side[0] * 3; b.p.z += side[1] * 3; b.hist[b.hist.length - 1] = [g.now, b.p.x, 0, b.p.z];
  let yaw = Math.atan2(q[0] - p[0], q[1] - p[1]), pitch = 0; for (let i = 0; i < 8; i++) { const s = sight({ ...a.p, yaw, pitch }, g.world); yaw = Math.atan2(q[0] - s.o[0], q[1] - s.o[2]); pitch = Math.atan2(1 - s.o[1], Math.hypot(q[0] - s.o[0], q[1] - s.o[2])); }
  g.input(a.id, [[a.p.seq + 1, 0, 0, yaw, pitch, B.fire, -1]], then); assert.ok(b.hp < 100, 'missed'); const hp = b.hp; a.p.cool = 0; a.p.bloom = 0; a.p.held = 0; g.input(a.id, [[a.p.seq + 1, 0, 0, yaw, pitch, B.fire, -1]], g.now + 50); assert.equal(b.hp, hp, 'hit a ghost');
});

test('hit shape: head, body, and a miss', () => {
  const out = {}; assert.ok(strike([0, 1.7, -5], [0, 0, 1], 0, 0, 0, 1, out) > 4); assert.ok(out.head); assert.ok(strike([0, .8, -5], [0, 0, 1], 0, 0, 0, 1, out) > 4); assert.ok(!out.head); assert.equal(strike([1, .8, -5], [0, 0, 1], 0, 0, 0, 1, out), -1); assert.equal(strike([0, .8, 5], [0, 0, 1], 0, 0, 0, 1, out), -1);
});

test('nobody can move faster than time allows, and rubbish is ignored', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(2, 2) }), e = g.join({}); let s = 0; const at = [e.p.x, e.p.z]; for (let i = 0; i < 100; i++) g.input(e.id, Array.from({ length: 12 }, () => [++s, 0, 1, 0, 0, B.sprint, -1]), 0); assert.ok(Math.hypot(e.p.x - at[0], e.p.z - at[1]) < 6);
  for (const bad of [null, 5, 'x', {}, [null], [[1]], [[1, 2, 3, 'a', 5, 6, 7]], [[NaN, 0, 0, 0, 0, 0, 0]], [[s + 1, 1e300, -1e300, 1e300, 1e300, 1e12, 99]], [[s + 2, 0, 0, 0, 0, 4294967295, -5]]]) g.input(e.id, bad, 'zzz'); g.tick(50); sane(g); g.load(e.id, 'x', null); g.load(e.id, W.rocket, 3); assert.equal(e.primary, W.ak); g.input(999, [[1, 0, 0, 0, 0, 0, 0]], 0); g.leave(999);
});

test('people replace bots, and teams stay even', () => {
  const g = new Game({ mode: 'tdm', rnd: dice(5, 5) }), ids = []; assert.equal(g.fighters.size, 8); for (let i = 0; i < 10; i++) ids.push(g.join({ name: 'p' + i }).id); const count = (t) => [...g.fighters.values()].filter((e) => e.team === t).length; assert.equal(count(0), 5); assert.equal(count(1), 5); assert.equal([...g.fighters.values()].filter((e) => e.bot).length, 0); ids.forEach((i) => g.leave(i)); assert.equal(count(0), 4); assert.equal(count(1), 4);
});

test('weapons: empty reloads, power weapons run out, swapping cancels a reload', () => {
  const w = new World(0), p = fresh(); let fired = 0, s = 0, counting = false; const go = (n, b, slot = -1) => { for (let i = 0; i < n; i++) step(p, { s: ++s, x: 0, z: 0, yaw: 0, pitch: 0, b, w: i ? -1 : slot }, w, (k, d) => { if (k === 'fire' && (!counting || d.w === W.rocket)) fired++; }); };
  go(Math.ceil(WEAPONS[0].mag * .125 * 60), B.fire); assert.equal(fired, WEAPONS[0].mag); go(150, 0); assert.equal(p.mags[0], WEAPONS[0].mag); go(30, B.fire); go(2, B.reload); assert.ok(p.load > 0); go(1, 0, 1); assert.equal(p.load, 0); assert.equal(p.slot, 1);
  p.guns[3] = W.rocket; p.mags[3] = 4; go(40, 0, 3); fired = 0; counting = true; for (let i = 0; i < 4; i++) { go(70, B.fire); go(1, 0); } assert.equal(fired, 4); assert.equal(p.guns[3], -1); assert.equal(p.slot, 0);
});
test('blasts: barrels chain and hurt', () => { const g = new Game({ mode: 'ffa', rnd: dice(8, 8) }), e = g.join({}), b = g.world.barrels[0]; e.safe = 0; e.p.x = b.x + 1.5; e.p.z = b.z; g.dent(b, 999, null); g.tick(50); assert.ok(!b.up); assert.ok(e.hp < 100 || !e.alive); for (let i = 0; i < 600; i++) { e.p.x = 30; g.tick(50); } assert.ok(b.up); });
