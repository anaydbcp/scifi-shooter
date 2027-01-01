import test from 'node:test';
import assert from 'node:assert/strict';
import { Combo, RANKS, names } from '../src/combo.js';

const shot = { gun: 'pistol', aim: false, aimed: 0, far: 12, left: 4, hp: 150 }, said = (f) => names({ ...shot, ...f }).map((o) => o.text);
test('style: a kill is named by how it was done, at most three ways', () => {
  assert.deepEqual(said({}), []); assert.deepEqual(said({ head: true }), ['HEADSHOT']); assert.deepEqual(said({ gun: 'sniper' }), ['NO SCOPE']);
  assert.deepEqual(said({ gun: 'sniper', aim: true, aimed: .2 }), ['QUICK SCOPE']); assert.deepEqual(said({ gun: 'sniper', aim: true, aimed: 2, far: 50 }), ['LONG SHOT']);
  assert.deepEqual(said({ gun: 'knife', far: 1, left: 0 }), ['SLICED']); assert.deepEqual(said({ gun: 'knife', far: 1, back: true }), ['BACKSTAB']); assert.deepEqual(said({ gun: 'fall', fell: true, up: true }), ['GRAVITY KILL']);
  assert.equal(said({ head: true, up: true, dash: true, hp: 5, left: 0, far: 1 }).length, 3);
});
test('style: quick kills chain, slow ones start again', () => {
  const c = new Combo(); assert.equal(c.kill(shot).big, 'KILL'); c.update(2); const two = c.kill({ ...shot, head: true }); assert.equal(two.big, 'KILL x2'); assert.equal(two.small, 'HEADSHOT'); assert.ok(c.lines.some((l) => l.text === 'DOUBLE KILL'));
  c.update(9); assert.equal(c.kill({ ...shot, head: true }).big, 'HEADSHOT');
});
test('style: ranks rise, drain away, and drop when you are hurt', () => {
  const c = new Combo(); for (let i = 0; i < 40; i++) c.kill({ ...shot, head: true }); assert.equal(c.rank, RANKS.length - 1); assert.equal(c.best, c.rank); assert.ok(c.part <= 1);
  const was = c.points; c.hurt(100); assert.equal(c.points, was - 20); let t = 0; while (c.on && t < 200) { c.update(.1); t += .1; } assert.ok(t > 60 && t < 130, `${t}`); assert.equal(c.rank, 0); assert.equal(c.best, RANKS.length - 1); assert.equal(c.lines.length, 0);
});
test('style: the same trick pays less each time', () => {
  const c = new Combo(); c.add('X', 100); const a = c.points; c.add('X', 100); assert.ok(c.points - a < 100); assert.equal(c.lines.length, 1); assert.equal(c.lines[0].n, 2); for (let i = 0; i < 6; i++) c.add('X', 100); assert.ok(c.lines[0].dull);
});
test('style: one plain kill is worth a B, a few in a row reach the top, and dying keeps half', () => {
  const c = new Combo(), plain = () => { c.hit(150, false); c.kill(shot); c.update(5); }; c.hit(150, false); c.kill(shot); assert.equal(RANKS[c.rank].big, 'B'); c.update(5); plain(); assert.ok(c.rank >= 3, `${c.rank}`); plain(); plain(); plain(); assert.equal(RANKS[c.best].big, 'SSS');
  const was = c.points; c.die(); assert.equal(c.points, was / 2); assert.ok(c.rank >= 2); assert.ok(c.kill(shot).chain === 1);
});
