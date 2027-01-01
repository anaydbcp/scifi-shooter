import test from 'node:test';
import assert from 'node:assert/strict';
import { Lobby, COUNT } from '../shared/lobby.js';
import { dice } from '../shared/fighter.js';
import { OVER_TIME } from '../shared/config.js';

/** A room, and the last thing each person was told. */
const room = (mode, names) => { const last = new Map(), hi = new Map(), l = new Lobby({ mode, code: 'FTEST', rnd: dice(3, 8), tell: (id, text) => { const m = JSON.parse(text); last.set(id, m); if (m.t === 'hi') hi.set(id, m); } }), p = names.map((name) => l.join({ name })); const run = (s) => { for (let i = 0; i < s * 20; i++) l.tick(); }; run(.1); return { l, p, last, hi, run }; };
test('private room: one person waits alone, without bots, and cannot start', () => {
  const { l, p, last, run } = room('ffa', ['a']); assert.equal(last.get(1).t, 'lobby'); l.say(p[0].id, { t: 'start' }); run(5); assert.equal(l.game, null); assert.equal(last.get(1).short, 'people');
});
test('private room: the host starts it, everybody goes in together, and comes back afterwards', () => {
  const { l, p, last, hi, run } = room('ffa', ['a', 'b', 'c']); l.say(p[1].id, { t: 'start' }); run(4); assert.equal(l.game, null, 'only the host starts'); l.say(p[0].id, { t: 'start' }); run(1); assert.ok(last.get(3).count > 0); run(COUNT / 1000); assert.equal(hi.size, 3); assert.equal(l.game.fighters.size, 3); assert.ok([...l.game.fighters.values()].every((e) => e.human && e.alive));
  run(30); assert.equal(l.game.fighters.size, 3, 'no bots turn up'); l.game.finish(); run(OVER_TIME + .5); assert.equal(l.game, null); for (const q of p) assert.equal(last.get(q.id).t, 'lobby');
});
test('private room: teams are chosen, kept, and never evened out', () => {
  const { l, p, last, run } = room('tdm', ['a', 'b', 'c', 'd']); assert.deepEqual(p.map((q) => q.team), [0, 1, 0, 1]); l.say(p[1].id, { t: 'team', team: 0 }); l.say(p[3].id, { t: 'team', team: 0 }); run(.1); assert.equal(last.get(1).short, 'sides'); l.say(1, { t: 'start' }); run(4); assert.equal(l.game, null);
  l.say(p[3].id, { t: 'team', team: 1 }); l.say(1, { t: 'start' }); run(4); assert.deepEqual([...l.game.fighters.values()].map((e) => e.team), [0, 0, 0, 1]); l.leave(p[0].id); run(1); assert.ok(l.game); assert.deepEqual([...l.game.fighters.values()].map((e) => e.team), [0, 0, 1]); l.leave(p[3].id); run(.1); assert.equal(l.game, null); assert.match(last.get(p[1].id).note, /empty/);
  for (let i = 0; i < 5; i++) l.join({ name: 'x' }); for (const q of l.people.values()) l.say(q.id, { t: 'team', team: 1 }); assert.equal(l.side(1), 5, 'five to a side'); l.say(p[1].id, { t: 'team', team: 7 }); assert.ok([...l.people.values()].every((q) => q.team === 0 || q.team === 1));
});
test('private room: late joining on lets people straight in, off keeps them for the next match', () => {
  for (const on of [true, false]) { const { l, p, last, run } = room('ffa', ['a', 'b']); l.say(p[1].id, { t: 'late', on: false }); assert.equal(l.late, true, 'only the host decides'); l.say(1, { t: 'late', on }); l.say(1, { t: 'start' }); run(4); const c = l.join({ name: 'c' }); run(.5); assert.equal(l.game.fighters.size, on ? 3 : 2); assert.equal(last.get(c.id).t, on ? 's' : 'lobby'); if (!on) assert.equal(last.get(c.id).busy, true); l.game.finish(); run(OVER_TIME + .5); l.say(1, { t: 'start' }); run(4); assert.equal(l.game.fighters.size, 3); }
});
test('private room: the host leaving passes it on, and a countdown stops when too few are left', () => {
  const { l, p, run } = room('ffa', ['a', 'b', 'c']); l.leave(p[0].id); assert.equal(l.host, p[1].id); l.say(p[1].id, { t: 'start' }); run(1); l.leave(p[2].id); run(4); assert.equal(l.game, null); l.join({ name: 'd' }); l.say(p[1].id, { t: 'start' }); run(1); l.say(p[1].id, { t: 'stop' }); run(4); assert.equal(l.game, null);
});
