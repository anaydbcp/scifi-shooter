// The rooftops, described once: both what you see and what you bump into come from here. Every height is the
// height of the ground you stand on. Everything except the lines marked 'once' is placed twice, the second time
// turned half way round the middle, so both sides are always fair.
//
// One big roof with a second one standing on it, and decks, yards and towers all round, joined by steps of .4 m that
// you simply walk up. Wherever an edge has nothing below it there is a rail, worked out from the slabs (see rails).
// It stops whoever walks, dashes or drops against it; a jump goes over it, out or in.
// The short ways are for jumpers: a jump lifts you 1.5 m, two lift you 2.9 and carry 7.5, and a ledge up to 1.5 m
// above your feet can be climbed.
import { SIZE } from './colliders.js';
import { launch, W } from './config.js';

// Slabs: [half width, half depth], and the solid block that hangs below, if it has one
const SLAB = {
  Platform_4x4: [4.83, 4.87, [-2.95, -3.4, -3.02, 3.07, -.4, 3.47]], Platform_Crown: [4.83, 4.87, [-2.95, -3.4, -3.02, 3.07, -.4, 3.47]],
  Platform_2x2: [2.67, 2.67, [-1.65, -7, -1.4, 1.5, -.4, 1.7]], Platform_2x1_Empty: [2.37, .97], Platform_1x1_Empty: [1.01, .97], Platform_2x2_Empty: [2.37, 2.32], Platform_4x1_Empty: [4.83, 1.22],
};
const WIDE = 1.35;   // the roofs are drawn and built this much bigger than the kit made them
/** A flight of steps: n slabs from (x, z, y), each dx, dz and dy on from the last. Each is only as deep as the part
 *  you tread on, up to where the next one begins, so that none of them cut into each other. The highest stays whole. */
const steps = (n, x, z, y, dx, dz, dy) => Array.from({ length: n }, (_, i) => {
  const at = [x + dx * i, z + dz * i], k = dx ? 0 : 1, half = SLAB.Platform_1x1_Empty[k] * WIDE, run = Math.abs(k ? dz : dx), down = -Math.sign((k ? dz : dx) * dy), part = [1, 1]; if (i !== (dy > 0 ? n - 1 : 0) && run < half * 2) { part[k] = run / half / 2; at[k] += down * (half - run / 2); } return ['1x1_Empty', ...at, y + dy * i, 0, part];
});
const ROOFS = {
  id: 'rooftops', name: 'Neon Rooftops', half: 34, deep: -15,
  // [model, x, z, height, quarter turns, 'once']
  slabs: [
    ['4x4', 6.52, 6.57, 0], ['4x4', 6.52, -6.57, 0],     // the plaza: four roofs side by side
    ['Crown', 0, 0, 4.6, 0, 'once'],                     // the crown, standing on it
    ...steps(11, 5.4, 7.9, .4, -.8, 0, .4),              // the stairs up to it
    ['4x4', 23.6, 0, 2],                                 // the deck, half a storey up
    ...steps(4, 13.9, 4.3, .4, .9, 0, .4), ...steps(4, 13.9, -4.3, .4, .9, 0, .4),
    ['4x4', 0, 23.4, -1.6],                              // the yard, half a storey down
    ...steps(3, 4.6, 13.1, -.4, 0, 1.22, -.4), ...steps(3, -4.6, 13.1, -.4, 0, 1.22, -.4),
    ['2x2', 22.2, 14.3, 4.4], ...steps(5, 22.2, 7.5, 2.4, 0, .9, .4),          // the tower, from the deck
    ['2x2_Empty', 14.6, 18.6, 1.6], ...steps(7, 7.6, 20.2, -1.2, .7, 0, .4),   // the balcony, between tower and yard
    ['4x4', -21.4, 20.6, .4],                            // the landing, between deck, plaza and yard
    ...steps(3, -22, 7.75, 1.6, 0, 2.5, -.4), ...steps(4, -7.6, 23, -1.2, -2.1, 0, .4), ['1x1_Empty', -14, 13.7, .2],
    ['2x2_Empty', 11.6, 10.2, 4.4],                      // the perch, over the plaza: crown to tower without touching the ground
    ['2x2_Empty', 28.7, 18.9, 6.8],                      // the lookout
  ],
  // Things to hide behind: [model, x, z, height of the ground, quarter turns]
  props: [
    // plaza
    ['Wall_1', 9.4, 0, 0, 1], ['Lootbox', 11.2, 9.6, 0], ['Lootbox', 11.9, 7.9, 0, 1], ['Computer', 7.2, -7.6, 0, 3], ['AC_Stacked', 11.6, -11.4, 0, 1], ['Turret_GunDouble', 10.4, -8, 0, 1], ['Wall_2', 1.2, 11.2, 0], ['Light_Square', 6.3, 3.6, 0], ['Lootbox', -8.2, 11.4, 0],
    // crown
    ['Lootbox', 4.6, -2.6, 4.6], ['Wall_3', 1.6, 3.6, 4.6], ['Light_Square', 5.7, -5.7, 4.6],
    // deck
    ['Wall_2', 20.4, 0, 2, 1], ['AC_Stacked', 24.8, -3.4, 2, 1], ['Lootbox', 25, 3.6, 2], ['Lootbox', 26.6, 3.2, 2, 1], ['Turret_Cannon', 27.2, -.4, 2, 3], ['Computer', 18.8, -5.4, 2],
    // yard
    ['Computer_Large', 0, 24, -1.6, 2], ['Wall_3', -3.6, 19.4, -1.6], ['Wall_1', 1.8, 26.8, -1.6], ['Lootbox', 4.8, 22.6, -1.6], ['Lootbox', -5, 26.6, -1.6, 1], ['AC_Stacked', 1.4, 18.2, -1.6],
    // tower, balcony, landing, lookout
    ['Wall_1', 21, 15.6, 4.4], ['Lootbox', 24.6, 16.8, 4.4], ['Lootbox', 16.8, 17, 1.6], ['Wall_2', 12.5, 19.2, 1.6, 1],
    ['Wall_3', -18, 19.4, .4, 1], ['Computer', -24.4, 17.4, .4, 1], ['Lootbox', -21.4, 23.6, .4], ['Lootbox', -19.8, 24, .4, 1], ['AC_Stacked', -25.6, 23.8, .4], ['Turret_Gun', -22, 20, .4, 2],
    ['Lootbox', 29.8, 20, 6.8],
    // along the edges, for a wall at your back
    ['Fence', 29.6, -3.6, 2, 1], ['Door', 29.6, -1.86, 2, 1], ['Fence', 29.6, -.12, 2, 1], ['Fence', 29.6, 1.62, 2, 1],
    ['Fence', -3.4, 29.6, -1.6], ['Fence', -1.66, 29.6, -1.6], ['Door', .08, 29.6, -1.6], ['Fence', 1.82, 29.6, -1.6],
    ['Fence', -27.4, 19, .4, 1], ['Fence', -27.4, 20.74, .4, 1], ['Fence', -27.4, 22.48, .4, 1],
    ['Light_Street_1', 12.6, 1.7, 0, 2], ['Light_Street_2', 29.2, -5.8, 2], ['Light_Street_1', -6, 29.4, -1.6, 2], ['Light_Street_2', -26.9, 26.2, .4], ['Light_Street_1', 25.2, 11.3, 4.4, 2],
  ],
  // Only to look at: [model, x, z, height, quarter turns]
  signs: [['Sign_Corner_3', 6.8, -6.75, 3.1, 1], ['Sign_4', 4.3, 1.5, 2.3, 1], ['Antenna_1', 30, 6.3, 2], ['Antenna_1', 27.8, 21.6, 6.8], ['Antenna_2', 6, 29.4, -.4]],
  // Crates with a gun in them: [what is in it when a match starts, x, z, height]
  crates: [['shotgun', -2.6, 0, 4.6], ['smg', 9.6, 4.4, 0], ['shotgun', 22.4, 3.6, 2], ['smg', -25, 20.4, .4], ['shotgun', -3.4, 23.2, -1.6], ['smg', 15.4, 20.6, 1.6], ['pistol', 27.2, 20.3, 6.8]],
  // Launch pads: [x, z, height, where you land: x, z, height]
  lifts: [[5.4, 28.2, -1.6, 15.1, 18.4, 1.6], [28.4, 5, 2, 28.2, 17.6, 6.8], [-17.2, 25.4, .4, -3.4, 4.6, 4.6]],
};
export const MAPS = [ROOFS];

const turn = (x, z, q) => [[x, z], [z, -x], [-x, -z], [-z, x]][q & 3];
/** Turn a model-space box by quarter turns about y and move it into the world. */
export function place(b, p) { const [ax, az] = turn(b[0], b[2], p.q), [bx, bz] = turn(b[3], b[5], p.q); return [Math.min(ax, bx) + p.x, b[1] + p.y, Math.min(az, bz) + p.z, Math.max(ax, bx) + p.x, b[4] + p.y, Math.max(az, bz) + p.z, b[6] || 0]; }
const TURRET = [[-1.35, 0, -1.35, 1.35, .5, 1.35], [-.75, .5, -.95, .75, 1.45, .95]];
/** Solid shapes of things that are not simply as big as they look. */
const SOLID = { AC_Stacked: [[-.79, -1.33, -.63, .88, 1.19, .53]], Computer_Large: [[-.95, 0, -.73, .95, 4.4, .99]], Light_Street_1: [[-.2, 0, -.2, .2, 6.8, .2]], Light_Street_2: [[-.2, 0, -.2, .2, 6.4, .2]], Computer: [[-.587, 0, -.56, .587, 2.5, .8]], Turret_Cannon: TURRET, Turret_Gun: TURRET, Turret_GunDouble: TURRET };
/** Two glowing signs back to back on the floor: a wall you can look and shoot over. */
const SIGN = 1.16, WALL = [-1.617 * SIGN, 0, -.17, 1.617 * SIGN, 1.155 * SIGN, .17];
export const RAIL = 2;   // the seventh number of a box that stops people who have not jumped, not bullets, and cannot be stood on. Two more say which way is in

/** Everything there is: parts to draw { m, x, y, z, q, edge, k: size }, boxes that are solid [x0, y0, z0, x1, y1, z1, lets
 *  bullets through], crates with guns and launch pads. */
export function furnish(map) {
  const parts = [], boxes = [], crates = [], lifts = [], both = (list, f) => { for (const e of list) { f(e, 1); if (e.at(-1) !== 'once') f(e, -1); } };
  const put = (m, x, y, z, q = 0, o = {}) => { parts.push({ m, x, y, z, q, ...o }); return { x, y, z, q }; };
  both(map.slabs, ([kind, x, z, y, q = 0, part], s) => { const m = `Platform_${kind}`, [W, D, block] = SLAB[m], [pw, pd] = Array.isArray(part) ? part : [1, 1], w = W * pw, d = D * pd, at = put(m, x * s, y, z * s, s > 0 ? q : q + 2 & 3, { edge: y, k: WIDE, ...(pw * pd < 1 && { s: [WIDE * pw, WIDE, WIDE * pd] }) }), big = (b) => b.map((v) => v * WIDE); boxes.push(place(big([-w, -.5, -d, w, 0, d]), at)); if (block) boxes.push(place(big(block), at)); });
  both(map.props, ([m, x, z, y, q = 0], s) => {
    if (s < 0) q = q + 2 & 3; if (/^Wall/.test(m)) { const [ax, az] = turn(0, .15, q); for (const k of [1, -1]) put(m.replace('Wall', 'Sign'), x * s + ax * k, y + .569 * SIGN, z * s + az * k, k > 0 ? q : q + 2 & 3, { k: SIGN }); return boxes.push(place(WALL, { x: x * s, y, z: z * s, q })); }
    const low = m === 'AC_Stacked' ? 1.33 : 0, at = put(m, x * s, y + low, z * s, q); for (const b of SOLID[m] || [SIZE[m]]) boxes.push(place(b, at)); });
  both(map.signs, ([m, x, z, y, q = 0], s) => put(m, x * s, y, z * s, s > 0 ? q : q + 2 & 3));
  both(map.crates, ([id, x, z, y], s) => { crates.push({ w: W[id], x: x * s, y, z: z * s }); put('Lootbox', x * s, y, z * s, 0, { k: .58 }); boxes.push([x * s - .44, y, z * s - .44, x * s + .44, y + .74, z * s + .44, 0]); });
  both(map.lifts, ([x, z, y, tx, tz, ty], s) => { put('Turret_Teleporter', x * s, y, z * s); lifts.push({ x: x * s, y: y + .26, z: z * s, r: 1, ...launch([x * s, y + .26, z * s], [tx * s, ty, tz * s]) }); boxes.push([x * s - 1.1, y, z * s - 1.1, x * s + 1.1, y + .26, z * s + 1.1, 0]); });
  let run = null; const draw = () => { if (run) { const { a, b, q } = run, d = Math.hypot(b.x - a.x, b.z - a.z) + (a.long + b.long) / 2, up = b.y - a.y, back = (b.x - a.x) * turn(1, 0, q)[0] + (b.z - a.z) * turn(1, 0, q)[1] < 0; put('Rail_Short', (a.x + b.x) / 2, (a.y + b.y) / 2 + .32, (a.z + b.z) / 2, q, { s: [Math.hypot(d, up) / 3.14, 1.1, .85], tilt: Math.atan2(back ? -up : up, d) }); } run = null; };
  // The rails of a flight of steps are drawn as one that slopes, but every step has its own box
  const list = rails(map, boxes), left = new Set(list); for (const r of list) { if (!left.delete(r)) continue; run = { a: r, b: r, q: r.q }; if (r.step) for (let on = true; on;) { on = false; for (const o of left) if (o.step && o.q === r.q && Math.abs(Math.abs(o.y - run.b.y) - .4) < .01 && Math.hypot(o.x - run.b.x, o.z - run.b.z) < 2.7 && Math.abs((o.x - run.b.x) * turn(0, 1, r.q)[0] + (o.z - run.b.z) * turn(0, 1, r.q)[1]) < .05 && (run.a === run.b || Math.sign(o.y - run.b.y) === Math.sign(run.b.y - run.a.y))) { run.b = o; left.delete(o); on = true; break; } } draw(); }
  for (const { x, z, y, q, long } of list) { const [ox, oz] = turn(0, 1, q); boxes.push([...place([-long / 2, 0, -.07, long / 2, 2.7, .07, RAIL], { x, y, z, q }), -ox, -oz]); }
  return { parts, boxes, crates, lifts };
}
/** Where a rail is needed: along every stretch of edge that you could walk off with nothing below you. */
function rails(map, boxes) {
  const out = [], tops = []; for (const [kind, x, z, y, q = 0, more] of map.slabs) for (const k of more === 'once' ? [1] : [1, -1]) { const [pw, pd] = Array.isArray(more) ? more : [1, 1], [W, D] = SLAB[`Platform_${kind}`], w = W * pw, d = D * pd, [a, b] = q & 1 ? [d, w] : [w, d]; tops.push({ step: kind === '1x1_Empty', x: x * k, z: z * k, y, a: a * WIDE, b: b * WIDE }); }
  const over = (t, x, z) => Math.abs(x - t.x) < t.a && Math.abs(z - t.z) < t.b, wall = (x, y, z) => boxes.some((b) => x > b[0] - .25 && x < b[3] + .25 && z > b[2] - .25 && z < b[5] + .25 && b[1] < y + .6 && b[4] > y + 1.6);
  for (const t of tops) for (let q = 0; q < 4; q++) {
    const [ux, uz] = turn(1, 0, q), [nx, nz] = turn(0, 1, q), half = q & 1 ? t.b : t.a, deep = (q & 1 ? t.a : t.b) - .12, N = Math.round(half * 20); let from = null;
    for (let i = 0; i <= N; i++) {
      const u = -half + (i + .5) * .1, x = t.x + ux * u + nx * deep, z = t.z + uz * u + nz * deep, X = x + nx * .75, Z = z + nz * .75;
      const bad = i < N && !tops.some((o) => o !== t && ((over(o, x, z) && o.y > t.y && o.y < t.y + 2) || (over(o, X, Z) && o.y > t.y - 6.5 && o.y < t.y + 2.4))) && !wall(x, t.y, z);
      if (bad && from === null) from = u - .05; if (!bad && from !== null) { const long = u - .05 - from; if (long > .35) { const n = Math.ceil(long / 5); for (let k = 0; k < n; k++) { const m = from + long * (k + .5) / n; out.push({ x: t.x + ux * m + nx * deep, z: t.z + uz * m + nz * deep, y: t.y, q, long: long / n, step: t.step }); } } from = null; }
    }
  }
  return out;
}
