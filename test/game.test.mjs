import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../shared/game.js';
import { World } from '../shared/world.js';
import { equip, offer, fresh, copy, step, strike } from '../shared/fighter.js';
import { B, MODES, BODY, TICK_MS, HP, WEAPONS, W, HEADSHOT, CRATE, REGEN } from '../shared/config.js';
import { dice } from '../shared/fighter.js';

const run = (g, seconds, each) => { for (let i = 0; i < seconds * 1000 / TICK_MS; i++) { g.tick(TICK_MS); const news = g.news(); each?.(JSON.parse(news(1)), i); } };
const sane = (g) => { for (const e of g.fighters.values()) { for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch']) assert.ok(Number.isFinite(e.p[k]), `${e.name}.${k}`); assert.ok(Math.abs(e.p.x) <= g.world.half && Math.abs(e.p.z) <= g.world.half && e.p.y >= -15.5 && e.p.y < 20, `${e.name} out of the map ${e.p.x} ${e.p.y} ${e.p.z}`); } };
/** An open stretch of ground with a clear line from a to b. */
const lane = (w, far) => { for (const a of w.node.filter((n) => n.y < .05 && w.at[n.j * w.w + n.i].length).map((n) => [n.x, n.z])) for (const d of [[far, 0], [0, far]]) { const b = [a[0] + d[0], a[1] + d[1]]; if (Math.abs(b[0]) < w.half - 2 && Math.abs(b[1]) < w.half - 2 && w.clear(...a, ...b) && w.sees([a[0], 1.5, a[1]], [b[0], 1.5, b[1]])) return [a, b]; } throw new Error('no lane'); };

for (const mode of ['ffa', 'tdm']) for (const map of [0, 1]) test(`bots play a whole ${mode} match, round ${map + 1}`, () => {
  const g = new Game({ mode, rnd: dice(map + 1, 7) }); g.balance(); let kills = 0, over = 0, next = 0;
  run(g, MODES[mode].time + 20, (m) => { for (const v of m.v) { if (v[0] === 'kill') kills++; if (v[0] === 'map') next++; } if (g.phase === 'over') over++; if (Math.random() < .02) sane(g); });
  assert.equal(g.fighters.size, MODES[mode].fill); assert.ok(kills > 20, `only ${kills} kills`); assert.ok(over > 0, 'never ended'); assert.ok(next > 0, 'never moved on');
});

test('prediction: replaying commands gives exactly what the server has', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(9, 9) }), e = g.join({}), w = new World(g.map), mine = fresh(); const rnd = dice(4, 4); let n = 0;
  g.tick(TICK_MS); copy(JSON.parse(g.news()(e.id)).me, mine); let c = { x: 0, z: 1, yaw: 0, pitch: 0, b: 0 };
  for (let t = 0; t < 400; t++) {
    const list = []; for (let i = 0; i < 3; i++) { if (rnd() < .06) c = { x: (rnd() * 3 | 0) - 1, z: (rnd() * 3 | 0) - 1, yaw: rnd() * 6, pitch: rnd() - .5, b: rnd() * 256 | 0 }; const s = ++n; list.push([s, c.x, c.z, c.yaw, c.pitch, c.b, rnd() < .02 ? rnd() * 3 | 0 : -1]); }
    for (const o of g.fighters.values()) o.safe = 1e12; if (e.p.y < -10) { e.p.y = mine.y = 12; } g.crates.forEach((c) => { c.w = 0; c.at = 1e12; });
    g.input(e.id, JSON.parse(JSON.stringify(list)), g.now); for (const [s, x, z, yaw, pitch, b, k] of list) step(mine, { s, x, z, yaw, pitch, b, w: k }, w);
    const got = JSON.parse(JSON.stringify(copy(e.p))); assert.deepEqual(copy(mine), got, `tick ${t}`); g.tick(TICK_MS); g.events = [];
  }
});

test('a shot lands on the target the shooter saw, not where it is now', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(1, 1) }); g.mode = { ...g.mode, fill: 0 }; g.fighters.clear(); const a = g.join({ name: 'a' }), b = g.join({ name: 'b' }), [p, q] = lane(g.world, 9);
  a.safe = b.safe = 0; a.p.slot = 1; a.p.x = p[0]; a.p.z = p[1]; a.p.y = b.p.y = 0; b.p.x = q[0]; b.p.z = q[1]; for (let i = 0; i < 6; i++) { a.heard = b.heard = g.now; g.tick(TICK_MS); } const then = g.now - 100; const side = [-(q[1] - p[1]) / 9, (q[0] - p[0]) / 9]; b.p.x += side[0] * 3; b.p.z += side[1] * 3; b.hist[b.hist.length - 1] = [g.now, b.p.x, 0, b.p.z, 0];
  const yaw = Math.atan2(q[0] - p[0], q[1] - p[1]), pitch = Math.atan2(1 - BODY.eye, 9);
  g.input(a.id, [[a.p.seq + 1, 0, 0, yaw, pitch, B.fire, -1]], then); assert.ok(b.hp < HP, 'missed'); const hp = b.hp; a.p.cool = 0; a.p.bloom = 0; a.p.held = 0; g.input(a.id, [[a.p.seq + 1, 0, 0, yaw, pitch, B.fire, -1]], g.now + 50); assert.equal(b.hp, hp, 'hit a ghost');
});

test('hit shape: head, body, and a miss', () => {
  const out = {}; assert.ok(strike([0, 1.7, -5], [0, 0, 1], 0, 0, 0, out) > 4); assert.ok(out.head); assert.ok(strike([0, .8, -5], [0, 0, 1], 0, 0, 0, out) > 4); assert.ok(!out.head); assert.equal(strike([1, .8, -5], [0, 0, 1], 0, 0, 0, out), -1); assert.equal(strike([0, .8, 5], [0, 0, 1], 0, 0, 0, out), -1);
  for (const from of [[0, BODY.head, -12], [0, -9, -4], [0, 12, -4], [3, -6, 1], [.5, -4, 0]]) { const d = [0, BODY.head, 0].map((v, i) => v - from[i]), l = Math.hypot(...d), t = strike(from, d.map((v) => v / l), 0, 0, 0, out); assert.ok(out.head, `body hit from ${from}`); assert.ok(Math.abs(t - (l - BODY.headR)) < 1e-6); }
});

test('nobody can move faster than time allows, and rubbish is ignored', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(2, 2) }), e = g.join({}); let s = 0; const at = [e.p.x, e.p.z]; for (let i = 0; i < 100; i++) g.input(e.id, Array.from({ length: 12 }, () => [++s, 0, 1, 0, 0, B.sprint, -1]), 0); assert.ok(Math.hypot(e.p.x - at[0], e.p.z - at[1]) < 6);
  for (const bad of [null, 5, 'x', {}, [null], [[1]], [[1, 2, 3, 'a', 5, 6, 7]], [[NaN, 0, 0, 0, 0, 0, 0]], [[s + 1, 1e300, -1e300, 1e300, 1e300, 1e12, 99]], [[s + 2, 0, 0, 0, 0, 4294967295, -5]]]) g.input(e.id, bad, 'zzz'); g.tick(50); sane(g); g.input(999, [[1, 0, 0, 0, 0, 0, 0]], 0); g.leave(999);
});

test('people replace bots, and teams stay even', () => {
  const g = new Game({ mode: 'tdm', rnd: dice(5, 5) }), ids = []; assert.equal(g.fighters.size, MODES.tdm.fill); for (let i = 0; i < 10; i++) ids.push(g.join({ name: 'p' + i }).id); const count = (t) => [...g.fighters.values()].filter((e) => e.team === t).length; assert.equal(count(0), 5); assert.equal(count(1), 5); assert.equal([...g.fighters.values()].filter((e) => e.bot).length, 0); ids.forEach((i) => g.leave(i)); assert.equal(count(0), MODES.tdm.fill / 2); assert.equal(count(1), MODES.tdm.fill / 2);
});

test('online: bots only until a second person comes, then people alone and level scores', () => {
  const g = new Game({ mode: 'ffa', online: true, rnd: dice(6, 6) }), a = g.join({ name: 'a' }); assert.equal(g.fighters.size, MODES.ffa.fill); run(g, 20, () => { a.heard = g.now; }); a.kills = 4; const b = g.join({ name: 'b' }); assert.equal(g.fighters.size, 2); assert.equal(a.kills, 0); assert.ok(a.alive && b.alive); b.kills = 2; g.join({ name: 'c' }); assert.equal(g.fighters.size, 3); assert.equal(b.kills, 2); run(g, 5); assert.equal(g.fighters.size, 3); g.leave(b.id); g.leave(3e3); assert.equal(g.fighters.size, 2); g.leave(a.id); assert.equal(g.fighters.size, MODES.ffa.fill);
  const t = new Game({ mode: 'tdm', online: true, rnd: dice(7, 7) }), p = [1, 2, 3, 4].map((i) => t.join({ name: 'p' + i })), side = (k) => p.filter((e) => t.fighters.has(e.id) && e.team === k).length; assert.equal(side(0), 2); assert.equal(side(1), 2); for (const e of p.filter((e) => e.team === 0)) t.leave(e.id); assert.equal(side(0), 1); assert.equal(side(1), 1); assert.equal(t.fighters.size, 2);
});

// ---- knives
/** Two people facing each other on open floor, knives in hand. */
const duel = (far) => {
  const g = new Game({ mode: 'ffa', rnd: dice(3, 3) }); g.mode = { ...g.mode, fill: 0 }; g.fighters.clear(); const a = g.join({ name: 'a' }), b = g.join({ name: 'b' }), [p, q] = lane(g.world, Math.max(far, 4)), l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  Object.assign(a.p, { x: p[0], z: p[1], y: 0 }); Object.assign(b.p, { x: p[0] + (q[0] - p[0]) / l * far, z: p[1] + (q[1] - p[1]) / l * far, y: 0 }); a.safe = b.safe = 0; a.p.slot = b.p.slot = 2; const yaw = Math.atan2(q[0] - p[0], q[1] - p[1]); a.p.yaw = yaw; b.p.yaw = yaw + Math.PI; g.events = []; const log = [];
  /** Hold these buttons for so many commands, then let the clock run to match. */
  const go = (ba, bb, n, pitch = 0) => { for (let i = 0; i < n; i++) { for (const [e, k] of [[a, ba], [b, bb]]) g.input(e.id, [[e.p.seq + 1, 0, 0, e === a ? yaw : yaw + Math.PI, e === a ? pitch : 0, k, -1]], g.now); if (i % 3 === 2) { g.tick(TICK_MS); log.push(...g.events); g.events = []; } } };
  return { g, a, b, go, log };
};
test('knife: a click slashes, three slashes kill, and nobody is cut from too far off', () => {
  const { a, b, go } = duel(1.8); go(B.fire, 0, 3); go(0, 0, 9); assert.equal(b.hp, HP - 50); for (let i = 0; i < 2; i++) { go(0, 0, 18); go(B.fire, 0, 3); go(0, 0, 9); } assert.ok(!b.alive); assert.equal(a.kills, 1);
  const far = duel(3.6); far.go(B.fire, 0, 3); far.go(0, 0, 9); assert.equal(far.b.hp, HP);
});
test('knife: a parry stops the slash and leaves the attacker open', () => {
  const { a, b, go, log } = duel(1.8); go(B.fire, B.aim, 3); go(0, 0, 9); assert.equal(b.hp, HP); assert.ok(a.p.stun > 0); assert.ok(log.some((v) => v[0] === 'clash')); go(B.fire, B.fire, 3); go(0, 0, 9); assert.equal(a.hp, HP - 50, 'the answer lands'); assert.equal(b.hp, HP);
  const late = duel(1.8); late.go(0, B.aim, 3); late.go(0, 0, 24); late.go(B.fire, B.aim, 3); late.go(0, 0, 9); assert.equal(late.b.hp, HP - 50, 'no second parry so soon');
});
test('knife: holding the button is one slash and nothing leaves the hand', () => { const { a, b, go, log } = duel(1.8); go(B.fire, 0, 60); go(0, 0, 9); assert.equal(b.hp, HP - 50); assert.ok(!log.some((v) => !['swing', 'hurt', 'board', 'who', 'crate', 'got'].includes(v[0])), 'something else happened'); const far = duel(9); far.go(B.fire, 0, 40); far.go(0, 0, 40); assert.equal(far.b.hp, HP); });
test('bots use all five weapons, and parry now and then', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(8, 8) }); g.balance(); const n = {}, by = {}; for (let k = 0; k < 4; k++) run(g, MODES.ffa.time, (m) => { for (const v of m.v) { n[v[0]] = (n[v[0]] || 0) + 1; if (v[0] === 'kill') by[v[3]] = (by[v[3]] || 0) + 1; } }); console.log(n, by); for (const w of [0, 1, 2, 3, 4]) assert.ok(by[w] > 5, `weapon ${w}: ${by[w]} kills`); for (const k of ['swing', 'clash']) assert.ok(n[k] > 0, `never a ${k}`);
});
test('a stunned fighter cannot shoot', () => {
  const { a, go, log } = duel(9); a.p.slot = 1; a.p.stun = .5; const shots = () => log.filter((v) => v[0] === 'f').length; go(B.fire, 0, 9); assert.equal(shots(), 0); go(0, 0, 30); go(B.fire, 0, 3); assert.equal(shots(), 1);
});
test('knife: prediction matches the server', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(9, 1) }); g.mode = { ...g.mode, fill: 0 }; g.fighters.clear(); const e = g.join({}), w = new World(g.map), mine = copy(e.p); g.crates.forEach((c) => { c.w = 0; c.at = 1e12; }); const rnd = dice(6, 2); let n = 0, c = [0, 0, 0, 0, 0];
  for (let t = 0; t < 400; t++) { const list = []; for (let i = 0; i < 3; i++) { if (rnd() < .08) c = [(rnd() * 3 | 0) - 1, (rnd() * 3 | 0) - 1, rnd() * 6, rnd() - .5, rnd() * 256 | 0]; list.push([++n, ...c, rnd() < .01 ? rnd() * 3 | 0 : rnd() < .03 ? 2 : -1]); } if (e.p.y < -10) { e.p.y = mine.y = 12; } g.input(e.id, list, g.now); for (const [s, x, z, yaw, pitch, b, k] of list) step(mine, { s, x, z, yaw, pitch, b, w: k }, w); assert.deepEqual(copy(mine), copy(e.p), `tick ${t}`); g.tick(TICK_MS); }
});

test('the real map: every launch pad works from anywhere on it, and every roof can be reached', () => {
  const w = new World(0).nav(); for (const l of w.lifts) for (let a = 0; a < 6.2; a += .5) { const p = Object.assign(fresh(), { x: l.x + Math.cos(a) * l.r * .97, z: l.z + Math.sin(a) * l.r * .97, y: l.y }); let n = 0; do step(p, { s: ++n, x: 0, z: 0, yaw: 0, pitch: 0, b: 0, w: -1 }, w); while (!p.ground && n < 300); assert.ok(p.ground && p.y > l.y - 2.5 && Math.hypot(p.x - l.x, p.z - l.z) > 7, `pad ${l.x.toFixed(1)} ${l.z.toFixed(1)} from ${a}: ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`); }
  for (const q of w.crates) { const k = w.spot(q.x, q.z, q.y), o = w.node[k]; assert.ok(Math.hypot(o.x - q.x, o.z - q.z) < CRATE.reach - .5 && Math.abs(o.y - q.y) < .5); } for (const s of w.map.slabs) assert.ok(w.open.some((o) => Math.hypot(o[0] - s[1], o[1] - s[2]) < 3 && Math.abs(o[2] - s[3]) < .1) || /x1/.test(s[0]), `nowhere to stand on ${s}`);
});

test('assists: enough harm before somebody else finishes it, unless it healed or they only fell', () => {
  const g = new Game({ mode: 'ffa', rnd: dice(4, 2) }); g.mode = { ...g.mode, fill: 0 }; g.fighters.clear(); const [a, b, c, o] = ['a', 'b', 'c', 'o'].map((name) => g.join({ name })), up = () => { g.spawn(o); o.safe = 0; g.events = []; }, last = () => g.events.find((v) => v[0] === 'kill'), all = () => [a, b, c].map((e) => e.assists).join();
  up(); g.hurt(o, 30, b, 1); g.hurt(o, 29, c, 1); g.hurt(o, 200, a, 1); assert.equal(all(), '0,1,0'); assert.deepEqual(last()[6], [b.id]); assert.equal(a.kills, 1); assert.equal(b.kills, 0);
  up(); g.hurt(o, 40, b, 1); g.hurt(o, 60, c, 1); g.hurt(o, 30, a, 1); g.hurt(o, 99, a, 1); assert.equal(all(), '0,2,1'); assert.deepEqual(last()[6], [c.id, b.id], 'most harm first');
  up(); g.hurt(o, 60, b, 1); o.hp = o.max; g.tick(TICK_MS); g.hurt(o, 200, a, 1); assert.equal(all(), '0,2,1', 'it had healed');
  up(); g.hurt(o, 60, b, 1); g.leave(b.id); g.hurt(o, 200, a, 1); assert.deepEqual(last()[6], [], 'gone'); up(); g.hurt(o, 60, c, 1); g.kill(o, null, 1); assert.equal(c.assists, 1, 'nobody killed it'); assert.equal(g.board().rows.find((r) => r[0] === c.id)[4], 1); g.again(); assert.equal(c.assists, 0);
});
test('pistol: five shots to the body or three to the head, in about a second', () => {
  const g = WEAPONS[W.pistol], shots = (k) => Math.ceil(HP / Math.round(g.dmg * k)); assert.equal(shots(1), 5); assert.equal(shots(HEADSHOT), 3); const t = (shots(1) - 1) * g.rate; assert.ok(t > .8 && t < 1.1, `${t}`);
});
test('the real map: running about without jumping never ends in a fall, and a shot passes over a rail', () => {
  const w = new World(0).nav(), R = dice(5, 7); for (let life = 0; life < 40; life++) { const p = fresh(), o = w.open[R() * w.open.length | 0]; [p.x, p.z, p.y] = o; let yaw = R() * 6.28, up = 0; for (let i = 0; i < 1500; i++) { if (R() < 1 / 60) yaw = R() * 6.28; step(p, { s: i + 1, x: 0, z: 1, yaw, pitch: 0, b: 0, w: -1 }, w); up = Math.min(up, p.y); } assert.ok(up > -4, `fell from ${o}`); }
  const rails = w.boxes.filter((b) => b[6] === 2); assert.ok(rails.length > 100); const b = rails.find((r) => r[3] - r[0] > 3), x = (b[0] + b[3]) / 2, z = (b[2] + b[5]) / 2; assert.ok(w.blocked(x, b[1], z)); assert.equal(w.ray(x, b[1] + 1, z - .4, 0, 0, 1, .8), .8);
});
test('the real map: a jump goes over every rail, out and back in, and climbs a railed edge', () => {
  const w = new World(0), rails = w.boxes.filter((b) => b[6] === 2 && b[3] - b[0] + b[5] - b[2] > 1.5); let out = 0, back = 0, up = 0;
  for (const b of rails) {
    const x = (b[0] + b[3]) / 2, z = (b[2] + b[5]) / 2, [ix, iz] = [b[7], b[8]], yaw = Math.atan2(-ix, -iz), far = (p) => (p.x - x) * ix + (p.z - z) * iz, put = (d, y, o) => Object.assign(fresh(), { x: x + ix * d, z: z + iz * d, y }, o), go = (p, n, f, k, b = 0) => { for (let i = 0; i < n; i++) step(p, { s: p.seq + 1, x: 0, z: f, yaw: k, pitch: 0, b, w: -1 }, w); };
    if (w.lifts.some((l) => Math.hypot(l.x - x, l.z - z) < 2.5) || [1, .6].some((d) => w.blocked(x + ix * d, b[1], z + iz * d)) || w.blocked(x - ix, b[1], z - iz, 0, false)) continue;
    const a = put(1, b[1]); go(a, 40, 1, yaw); assert.ok(far(a) > .3 && Math.abs(a.y - b[1]) < .5, `walks through the rail at ${x} ${z}`);
    const j = put(1, b[1]); go(j, 1, 1, yaw, B.jump); go(j, 14, 1, yaw); assert.ok(far(j) < -.3, `no way over the rail at ${x} ${z}`); out++;
    go(j, 1, -1, yaw, B.jump); go(j, 40, -1, yaw); if (far(j) > .3 && j.y > b[1] - .5) back++;
    const c = put(-.7, b[1] - 1, { ground: false, more: 0 }); go(c, 50, 1, yaw + Math.PI); if (far(c) > .3 && c.y > b[1] - .5) up++;
  }
  assert.ok(out > 60, `${out}`); assert.equal(back, out, 'kept out'); assert.equal(up, out, 'cannot climb');
});

/** Two people a little apart on the plaza, looking at each other, and nobody else. */
const range = (far, gun) => { const g = new Game({ mode: 'ffa', rnd: dice(3, 5) }); g.mode = { ...g.mode, fill: 0 }; g.fighters.clear(); const [a, b] = ['a', 'b'].map((name) => g.join({ name })), [s, t] = lane(g.world, far), log = []; for (const [e, at] of [[a, s], [b, t]]) { Object.assign(e.p, { x: at[0], z: at[1], y: 0 }); e.safe = 0; } const yaw = Math.atan2(t[0] - s[0], t[1] - s[1]), pitch = -Math.atan2(.5, far); if (gun) { equip(a.p, W[gun]); a.p.cool = 0; } let n = 0; const go = (buttons, k) => { for (let i = 0; i < k; i++) { g.input(a.id, [[++n, 0, 0, yaw, pitch, buttons, -1]], g.now); if (n % 3 === 0) { b.heard = g.now; g.tick(TICK_MS); log.push(...JSON.parse(g.news()(a.id)).v); } } }; return { g, a, b, go, log }; };
test('crates: E takes the gun in front of you in place of the second weapon, and another comes later', () => {
  const { g, a, go, log } = range(6), c = g.crates.find((o) => o.w === W.shotgun), old = a.p.guns.slice(); assert.deepEqual(old, [W.sniper, W.pistol, W.knife]); go(B.take, 3); assert.deepEqual(a.p.guns, old, 'nothing in reach');
  Object.assign(a.p, { x: c.x + 1.3, z: c.z, y: c.y, slot: 0 }); a.p.mags[0] = 2; go(0, 3); assert.deepEqual(a.p.guns, old, 'only when asked'); go(B.take, 3);
  assert.deepEqual(a.p.guns, [W.sniper, W.shotgun, W.knife]); assert.equal(a.p.slot, 1); assert.deepEqual(a.p.mags, [2, WEAPONS[W.shotgun].mag, 1]); assert.equal(c.w, 0); assert.ok(log.some((v) => v[0] === 'got' && v[2] === W.shotgun)); assert.equal(g.hello(a.id).crates[g.crates.indexOf(c)], 0);
  go(0, CRATE.back * 60 + 9); assert.ok(CRATE.guns.includes(WEAPONS[c.w].id)); c.w = W.pistol; go(B.take, 3); assert.equal(a.p.guns[1], W.pistol, 'the pistol can be found again'); c.w = W.pistol; go(B.take, 3); assert.ok([W.shotgun, W.smg].includes(a.p.guns[1]), 'never what you have already'); for (const k of [W.pistol, W.shotgun, W.smg]) for (const side of [W.pistol, W.shotgun, W.smg]) for (const i of [0, 1]) { const o = offer(k, side, i); assert.ok(o !== side && o >= 1 && o !== W.knife && (k === side || o === k)); } assert.equal(offer(0, W.smg, 0), 0, 'empty is empty');
  a.p.guns[1] = W.pistol;
  c.w = W.smg; go(B.take, 3); assert.equal(a.p.guns[1], W.smg); g.kill(a, null, 1); g.spawn(a); assert.deepEqual(a.p.guns, [W.sniper, W.smg, W.knife], 'kept after dying'); assert.equal(a.p.mags[1], WEAPONS[W.smg].mag); g.start(0); assert.equal(a.p.guns[1], W.smg, 'and in the next match'); assert.equal(g.join({}).p.guns[1], W.pistol, 'somebody new has the pistol');
});
test('shotgun: nine pellets are one blow, deadly close and weak far off', () => {
  const harm = (far) => { const { b, go, log } = range(far, 'shotgun'); b.hp = b.max = 1000; go(B.fire, 3); go(0, 3); const f = log.filter((v) => v[0] === 'f'); assert.equal(f.length, 1); assert.equal(f[0].length, 3 + 9); assert.ok(log.filter((v) => v[0] === 'hurt').length <= 1); return 1000 - b.hp; };
  const [near, mid, off] = [harm(2), harm(8), harm(17)]; console.log('shotgun at 2, 8 and 17 m:', near, mid, off); assert.ok(near >= 140); assert.ok(mid < near && mid > 30); assert.ok(off < 50);
});
test('SMG: holding the button keeps firing, and kills in under a second up close', () => {
  const { b, go, log } = range(6, 'smg'); let n = 0; while (b.alive && n < 200) { go(B.fire, 3); n += 3; } assert.ok(!b.alive); assert.ok(n / 60 > .5 && n / 60 < 1.2, `${n / 60}`); assert.ok(log.filter((v) => v[0] === 'f').length >= 9);
  const one = range(6); one.a.p.slot = 1; one.a.p.cool = 0; one.go(B.fire, 60); assert.equal(one.log.filter((v) => v[0] === 'f').length, 1, 'the pistol wants a click for each');
});
test('health comes back by itself, after a pause', () => {
  const { a, b, g, go } = range(9); g.hurt(a, 100, b, W.pistol); go(0, (REGEN.wait - .3) * 60); assert.equal(a.hp, HP - 100); go(0, 120); assert.ok(a.hp > HP - 75 && a.hp < HP); go(0, 300); assert.equal(a.hp, HP);
});
