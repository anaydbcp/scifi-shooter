import test from 'node:test';
import assert from 'node:assert/strict';
import { Fit } from '../src/fit.js';
const run = (f, secs, cost) => { for (let t = 0; t < secs * 1000;) { const ms = cost(f.k); f.frame(ms); t += ms; } return f.k; };
test('resolution: left alone when it is smooth, whatever the screen', () => { assert.equal(run(new Fit(), 60, () => 16.7), 1); assert.equal(run(new Fit(), 60, () => 8.3), 1); });
test('resolution: comes down until it is smooth, and no further', () => { const f = new Fit(), k = run(f, 15, (k) => Math.max(16.7, 30 * k * k)); assert.ok(k < .85 && k >= .7, `${k}`); });
test('resolution: goes back to sharp when fewer pixels do not help', () => { const f = new Fit(); assert.equal(run(f, 30, () => 33.3), 1); assert.ok(f.off); });
test('resolution: tries sharper again later, and less and less often', () => { const f = new Fit(); let n = 0, last = 1; for (let t = 0; t < 600000;) { const ms = Math.max(16.7, 27 * f.k * f.k); if (f.frame(ms) && f.k !== last) { n++; last = f.k; } t += ms; } assert.ok(n < 14, `${n}`); });
