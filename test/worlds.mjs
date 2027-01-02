// Small hand-made worlds for the tests, so they do not depend on the real map.
import { World } from '../shared/world.js';
import { launch } from '../shared/config.js';
import { fresh, step } from '../shared/fighter.js';

const slab = (x, y, z, w, d, thick = .55) => [x - w / 2, y - thick, z - d / 2, x + w / 2, y, z + d / 2, 0];
export const world = (boxes, lifts = [], half = 32) => new World(0, { half }, { parts: [], crates: [], lifts, boxes });
export const plain = (...more) => world([slab(0, 0, 0, 60, 60), ...more]);
/** Two floors with a gap this wide between them, the second one higher by up. Run towards +z from z = 0. */
export const gap = (wide, up = 0) => world([slab(0, 0, -5, 6, 10), slab(0, up, wide + 5, 6, 10)]);
/** Floating platforms like the real map's: a middle, a ring at several heights, small islands, crates, and a launch pad. */
export function islands() {
  const boxes = [slab(0, 0, 0, 9.7, 9.7), slab(0, 0, 13.5, 9.7, 9.7), slab(0, 1, -13, 9.7, 4.7), slab(13, 2, 0, 9.7, 9.7), slab(-12, 1, 0, 4.7, 4.7), slab(-19.5, 2, 0, 4.7, 9.7), slab(13, 2, 15.5, 9.7, 4.7), slab(6.8, 1, 7.6, 2, 2), slab(-9, 0, 10, 2, 2), slab(-13.5, 1, 14, 4.7, 4.7), slab(13, 5, -14, 9.7, 9.7), [-1, 0, -1, 1, 1.1, 1, 0], [11, 2, 2, 12, 3, 3, 0], [-4.8, -6, -4.8, 4.8, -.55, 4.8, 0]];
  const from = [3, 0, -3], to = [12, 5, -13]; return world(boxes, [{ x: from[0], y: from[1], z: from[2], r: .8, ...launch(from, to) }]);
}
/** A body with a remote: go(steps, forward, buttons, sideways, yaw). Returns its speed. */
export function body(w, at = {}) { const p = Object.assign(fresh(), at), said = []; const go = (n, z = 0, b = 0, x = 0, yaw = 0) => { for (let i = 0; i < n; i++) step(p, { s: p.seq + 1, x, z, yaw, pitch: 0, b, w: -1 }, w, (k) => said.push(k)); return Math.hypot(p.vx, p.vz); }; return { p, go, said }; }
