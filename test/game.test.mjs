import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../shared/game.js';
import { World } from '../shared/world.js';
import { fresh, copy, step, gun, tall, strike } from '../shared/fighter.js';
import { B, W, WEAPONS, STEP, MODES, BODY, TICK_MS } from '../shared/config.js';
import { dice } from '../shared/fighter.js';

const run = (g, seconds, each) => { for (let i = 0; i < seconds * 1000 / TICK_MS; i++) { g.tick(TICK_MS); const news = g.news(); each?.(JSON.parse(news(1)), i); } };
const sane = (g) => { for (const e of g.fighters.values()) { for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch']) assert.ok(Number.isFinite(e.p[k]), `${e.name}.${k}`); assert.ok(Math.abs(e.p.x) <= g.world.half && Math.abs(e.p.z) <= g.world.half && e.p.y >= 0 && e.p.y < 20, `${e.name} out of the map ${e.p.x} ${e.p.y} ${e.p.z}`); } };
/** An open stretch of ground with a clear line from a to b. */
const lane = (w, far) => { for (const a of w.node.filter((n) => n.y < .05 && w.at[n.j * w.w + n.i].length).map((n) => [n.x, n.z])) for (const d of [[far, 0], [0, far]]) { const b = [a[0] + d[0], a[1] + d[1]]; if (Math.abs(b[0]) < w.half - 2 && Math.abs(b[1]) < w.half - 2 && w.clear(...a, ...b) && w.sees([a[0], 1.5, a[1]], [b[0], 1.5, b[1]])) return [a, b]; } throw new Error('no lane'); };

for (const mode of ['ffa', 'tdm']) for (const map of [0, 1]) test(`bots play a whole ${mode} match, round ${map + 1}`, () => {
  const g = new Game({ mode, rnd: dice(map + 1, 7) }); g.balance(); let kills = 0, over = 0, next = 0;
  run(g, MODES[mode].time + 20, (m) => { for (const v of m.v) { if (v[0] === 'kill') kills++; if (v[0] === 'map') next++; } if (g.phase === 'over') over++; if (Math.random() < .02) sane(g); });
  assert.equal(g.fighters.size, 8); assert.ok(kills > 20, `only ${kills} kills`); assert.ok(over > 0, 'never ended'); assert.ok(next > 0, 'never moved on');
});

test('prediction: replaying commands gives exactly what the server has', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(9, 9) }), e = g.join({}), w = new World(g.map), mine = fresh(); const rnd = dice(4, 4); let n = 0;
  g.tick(TICK_MS); copy(JSON.parse(g.news()(e.id)).me, mine); let c = { x: 0, z: 1, yaw: 0, pitch: 0, b: 0 };
  for (let t = 0; t < 400; t++) {
    const list = []; for (let i = 0; i < 3; i++) { if (rnd() < .06) c = { x: (rnd() * 3 | 0) - 1, z: (rnd() * 3 | 0) - 1, yaw: rnd() * 6, pitch: rnd() - .5, b: rnd() * 256 | 0 }; const s = ++n; list.push([s, c.x, c.z, c.yaw, c.pitch, c.b, rnd() < .02 ? rnd() * 3 | 0 : -1]); }
    for (const o of g.fighters.values()) o.safe = 1e12; g.shells = []; const barrels = g.world.barrels.map((b) => b.up); w.barrels.forEach((b, i) => { b.up = barrels[i]; }); g.pads.forEach((p) => { p.up = false; p.at = 1e12; });
    g.input(e.id, JSON.parse(JSON.stringify(list)), g.now); for (const [s, x, z, yaw, pitch, b, k] of list) step(mine, { s, x, z, yaw, pitch, b, w: k }, w);
    const got = JSON.parse(JSON.stringify(copy(e.p))); assert.deepEqual(copy(mine), got, `tick ${t}`); g.tick(TICK_MS); g.events = [];
  }
});

test('a shot lands on the target the shooter saw, not where it is now', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(1, 1) }); g.mode = { ...g.mode, fill: 0 }; g.fighters.clear(); const a = g.join({ name: 'a' }), b = g.join({ name: 'b' }), [p, q] = lane(g.world, 9);
  a.safe = b.safe = 0; a.p.slot = 1; a.p.x = p[0]; a.p.z = p[1]; a.p.y = b.p.y = 0; b.p.x = q[0]; b.p.z = q[1]; for (let i = 0; i < 6; i++) { a.heard = b.heard = g.now; g.tick(TICK_MS); } const then = g.now - 100; const side = [-(q[1] - p[1]) / 9, (q[0] - p[0]) / 9]; b.p.x += side[0] * 3; b.p.z += side[1] * 3; b.hist[b.hist.length - 1] = [g.now, b.p.x, 0, b.p.z, 0];
  const yaw = Math.atan2(q[0] - p[0], q[1] - p[1]), pitch = Math.atan2(1 - BODY.eye, 9);
  g.input(a.id, [[a.p.seq + 1, 0, 0, yaw, pitch, B.fire, -1]], then); assert.ok(b.hp < 100, 'missed'); const hp = b.hp; a.p.cool = 0; a.p.bloom = 0; a.p.held = 0; g.input(a.id, [[a.p.seq + 1, 0, 0, yaw, pitch, B.fire, -1]], g.now + 50); assert.equal(b.hp, hp, 'hit a ghost');
});

test('hit shape: head, body, and a miss', () => {
  const out = {}; assert.ok(strike([0, 1.7, -5], [0, 0, 1], 0, 0, 0, 0, out) > 4); assert.ok(out.head); assert.ok(strike([0, .8, -5], [0, 0, 1], 0, 0, 0, 0, out) > 4); assert.ok(!out.head); assert.equal(strike([1, .8, -5], [0, 0, 1], 0, 0, 0, 0, out), -1); assert.equal(strike([0, .8, 5], [0, 0, 1], 0, 0, 0, 0, out), -1);
});

test('nobody can move faster than time allows, and rubbish is ignored', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(2, 2) }), e = g.join({}); let s = 0; const at = [e.p.x, e.p.z]; for (let i = 0; i < 100; i++) g.input(e.id, Array.from({ length: 12 }, () => [++s, 0, 1, 0, 0, B.sprint, -1]), 0); assert.ok(Math.hypot(e.p.x - at[0], e.p.z - at[1]) < 6);
  for (const bad of [null, 5, 'x', {}, [null], [[1]], [[1, 2, 3, 'a', 5, 6, 7]], [[NaN, 0, 0, 0, 0, 0, 0]], [[s + 1, 1e300, -1e300, 1e300, 1e300, 1e12, 99]], [[s + 2, 0, 0, 0, 0, 4294967295, -5]]]) g.input(e.id, bad, 'zzz'); g.tick(50); sane(g); g.input(999, [[1, 0, 0, 0, 0, 0, 0]], 0); g.leave(999);
});

test('people replace bots, and teams stay even', () => {
  const g = new Game({ mode: 'tdm', rnd: dice(5, 5) }), ids = []; assert.equal(g.fighters.size, 8); for (let i = 0; i < 10; i++) ids.push(g.join({ name: 'p' + i }).id); const count = (t) => [...g.fighters.values()].filter((e) => e.team === t).length; assert.equal(count(0), 5); assert.equal(count(1), 5); assert.equal([...g.fighters.values()].filter((e) => e.bot).length, 0); ids.forEach((i) => g.leave(i)); assert.equal(count(0), 4); assert.equal(count(1), 4);
});

test('weapons: 1 2 3 pick sniper, pistol, grenade; an empty hand goes back to the last gun; empty reloads; swapping cancels a reload', () => {
  assert.deepEqual(WEAPONS.map((g) => g.id), ['sniper', 'pistol', 'grenade']); const w = new World(0), p = fresh(); let fired = 0, thrown = 0, s = 0; const go = (n, b, slot = -1) => { for (let i = 0; i < n; i++) step(p, { s: ++s, x: 0, z: 0, yaw: 0, pitch: 0, b, w: i ? -1 : slot }, w, (k) => { if (k === 'fire') fired++; if (k === 'nade') thrown++; }); };
  for (let i = 0; i < 5; i++) { go(1, B.fire); go(76, 0); } assert.equal(fired, 5); go(160, 0); assert.equal(p.mags[0], 5); go(1, B.fire); go(90, 0); go(2, B.reload); assert.ok(p.load > 0); go(1, 0, 1); assert.equal(p.load, 0); assert.equal(gun(p).id, 'pistol'); go(20, 0); fired = 0; go(1, B.fire); assert.equal(fired, 1); go(1, 0, 2); assert.equal(gun(p).id, 'grenade'); go(20, 0); go(1, B.fire); go(70, 0); go(1, B.fire); assert.equal(thrown, 2); assert.equal(p.nades, 0); go(70, 0); assert.equal(gun(p).id, 'pistol'); go(1, 0, 2); assert.equal(p.slot, 1); go(1, 0, 3); assert.equal(p.slot, 1);
});
test('blasts: barrels chain and hurt', () => { const g = new Game({ mode: 'ffa', rnd: dice(8, 8) }), e = g.join({}), b = g.world.barrels[0]; e.safe = 0; e.p.x = b.x + 1.5; e.p.z = b.z; g.dent(b, 999, null); g.tick(50); assert.ok(!b.up); assert.ok(e.hp < 100 || !e.alive); for (let i = 0; i < 600; i++) { e.p.x = 30; g.tick(50); } assert.ok(b.up); });

test('crouch, crouch walk and slide', () => {
  const w = new World(0).nav(), p = fresh(); let s = 0; const a = lane(w, 14)[0], b = lane(w, 14)[1]; p.x = a[0]; p.z = a[1]; const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), heard = [], go = (n, z, b) => { for (let i = 0; i < n; i++) step(p, { s: ++s, x: 0, z, yaw, pitch: 0, b, w: -1 }, w, (k) => heard.push(k)); return Math.hypot(p.vx, p.vz); };
  go(20, 0, B.crouch); assert.equal(p.duck, 1); assert.equal(p.slide, 0); assert.ok(tall(p, 'eye') < 1.1); const v = go(30, 1, B.crouch); assert.ok(v > 2 && v < 2.9, `crouch walk ${v}`); go(30, 0, 0); assert.equal(p.duck, 0);
  p.x = a[0]; p.z = a[1]; assert.ok(go(40, 1, B.sprint) > 7); const at = [p.x, p.z]; assert.ok(go(4, 1, B.sprint | B.crouch) > 9); assert.ok(p.slide > 0); assert.ok(heard.includes('slide')); go(45, 1, B.crouch); assert.equal(p.slide, 0); assert.ok(Math.hypot(p.x - at[0], p.z - at[1]) > 5); const end = go(20, 1, B.crouch); assert.ok(end < 3, `still fast ${end}`); assert.equal(p.duck, 1);
  const out = {}; assert.ok(strike([0, 1.66, -5], [0, 0, 1], 0, 0, 0, 0, out) > 0); assert.equal(strike([0, 1.66, -5], [0, 0, 1], 0, 0, 0, 1, out), -1);
});
test('online: bots only until a second person comes, then people alone and level scores', () => {
  const g = new Game({ mode: 'ffa', online: true, rnd: dice(6, 6) }), a = g.join({ name: 'a' }); assert.equal(g.fighters.size, 8); run(g, 20, () => { a.heard = g.now; }); a.kills = 4; const b = g.join({ name: 'b' }); assert.equal(g.fighters.size, 2); assert.equal(a.kills, 0); assert.ok(a.alive && b.alive); b.kills = 2; g.join({ name: 'c' }); assert.equal(g.fighters.size, 3); assert.equal(b.kills, 2); run(g, 5); assert.equal(g.fighters.size, 3); g.leave(b.id); g.leave(3e3); assert.equal(g.fighters.size, 2); g.leave(a.id); assert.equal(g.fighters.size, 8);
  const t = new Game({ mode: 'tdm', online: true, rnd: dice(7, 7) }), p = [1, 2, 3, 4].map((i) => t.join({ name: 'p' + i })), side = (k) => p.filter((e) => t.fighters.has(e.id) && e.team === k).length; assert.equal(side(0), 2); assert.equal(side(1), 2); for (const e of p.filter((e) => e.team === 0)) t.leave(e.id); assert.equal(side(0), 1); assert.equal(side(1), 1); assert.equal(t.fighters.size, 2);
});
