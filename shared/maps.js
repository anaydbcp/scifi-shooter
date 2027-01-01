// The rooftops, described once: both what you see and what you bump into come from here. Every height is the
// height of the ground you stand on. Everything except the lines marked 'once' is placed twice, the second time
// turned half way round the middle, so both sides are always fair.
//
// A run and jump clears about 4.5 m, a second jump makes that 7.5, and a dash on top of either about 5 more. A jump
// lifts you 1.5 m, two lift you 2.9, and an edge up to 1.5 m above your feet can be climbed. So every step up is
// at most one double jump, every gap is well inside what a jump and a half does, and the top is a climb of five roofs.
import { SIZE } from './colliders.js';
import { launch } from './config.js';

// Slabs: [half width, half depth], and the solid block that hangs below, if it has one
const SLAB = {
  Platform_4x4: [4.83, 4.87, [-2.95, -3.4, -3.02, 3.07, -.4, 3.47]], Platform_4x2: [4.83, 2.67, [-4.07, -2.6, -2.39, 4.07, -.4, 1.55]],
  Platform_2x2: [2.67, 2.67, [-1.65, -7, -1.4, 1.5, -.4, 1.7]], Platform_4x1: [4.83, 1.22, [-4.6, -1.3, -.9, 4.5, -.4, .8]],
  Platform_Nest: [2.67, 2.67, [-1.65, -7, -1.4, 1.5, -.4, 1.7]], Platform_2x1_Empty: [2.37, .97], Platform_1x1_Empty: [1.01, .97], Platform_2x2_Empty: [2.37, 2.32], Platform_4x1_Empty: [4.83, 1.22],
};
const WIDE = 1.35;   // the roofs are drawn and built this much bigger than the kit made them
const ROOFS = {
  id: 'rooftops', name: 'Neon Rooftops', half: 34, deep: -15,
  // [model, x, z, height, quarter turns, 'once']
  slabs: [
    ['4x4', 6.52, 0, 0],                       // the plaza: two big roofs side by side
    ['Nest', 0, 0, 5, 0, 'once'],               // the nest over its middle
    ['4x4', 0, 20, -1.8],                      // the yard, a storey down
    ['2x1_Empty', 7.2, 10, -.9, 1],            // the way down to it
    ['2x2_Empty', -6.4, 10, .5],               // or hop across
    ['4x2', 22, 0, 2.6, 1],                    // the terrace, a storey up
    ['1x1_Empty', 15.7, -3.6, 1.3], ['1x1_Empty', 15.7, 3.6, 1.3],
    ['2x1_Empty', 21.6, 10.3, 3.9],            // the steps to the tower
    ['2x2', 21.5, 17.5, 5.2],                  // the tower
    ['2x1_Empty', 11.2, 19.4, .4], ['1x1_Empty', 15.9, 21.6, 2.7],   // or up from the yard
    ['4x2', -22.4, 17, 1],                     // the landing
    ['4x1', -12.2, 22.4, -.4], ['1x1_Empty', -22, 10, 1.9],
    ['2x2_Empty', -12.6, 10.6, 6.4],           // the perch, by launch pad
    ['4x1_Empty', 0, 10.2, 5, 1],              // the catwalk from the nest out over the yard
    ['1x1_Empty', 4.6, 12.6, 7.2],             // one more step, and
    ['2x2_Empty', 10.6, 12.2, 9.4],            // the spire: you see everybody and everybody sees you
  ],
  // Things to hide behind: [model, x, z, height of the ground, quarter turns]
  props: [
    ['Lootbox', 9.6, 4.3, 0], ['Lootbox', 10, -4.4, 0, 1], ['AC_Stacked', 4.9, -4.9, 0],
    ['Computer_Large', -.8, 20.2, -1.8, 2], ['Lootbox', 4.5, 16.2, -1.8], ['Lootbox', -4.6, 24, -1.8, 1], ['Lootbox', -4.6, 16.6, -1.8, 1],
    ['Lootbox', 23.4, 4.3, 2.6], ['AC_Stacked', 24.2, -3.7, 2.6, 3], ['Lootbox', 19.8, 19.4, 5.2],
    ['Lootbox', -26, 18.6, 1, 1], ['AC_Stacked', -18.8, 18.7, 1], ['Lootbox', 9, 13.8, 9.4],
    ['Light_Street_1', 5.8, 25.8, -1.8, 2], ['Light_Street_1', 24.8, 5.7, 2.6, 3], ['Light_Street_2', -27.8, 19.6, 1],
  ],
  // Neon: [model, x, z, height, quarter turns]
  signs: [['Sign_4', 2.11, .1, 2.6, 1], ['Sign_2', 0, 26.5, -4]],
  pads: [['health', 11.2, 19.4, .4], ['health', -12.6, 10.6, 6.4], ['health', 0, 0, 5, 'once']],
  // Launch pads: [x, z, height, where you land: x, z, height]
  lifts: [[-10.6, .3, 0, -1.4, 0, 5], [-22.6, 15.6, 1, -12.8, 10.8, 6.4], [23.4, 19.5, 5.2, 11.3, 11.6, 9.4], [22, -4.6, 2.6, 21.4, -15.8, 1]],
};
export const MAPS = [ROOFS];

const turn = (x, z, q) => [[x, z], [z, -x], [-x, -z], [-z, x]][q & 3];
/** Turn a model-space box by quarter turns about y and move it into the world. */
export function place(b, p) { const [ax, az] = turn(b[0], b[2], p.q), [bx, bz] = turn(b[3], b[5], p.q); return [Math.min(ax, bx) + p.x, b[1] + p.y, Math.min(az, bz) + p.z, Math.max(ax, bx) + p.x, b[4] + p.y, Math.max(az, bz) + p.z, b[6] || 0]; }
/** Solid shapes of things that are not simply as big as they look. */
const SOLID = { AC_Stacked: [[-.79, -1.33, -.63, .88, 1.19, .53]], Computer_Large: [[-.95, 0, -.73, .95, 4.4, .99]], Light_Street_1: [[-.2, 0, -.2, .2, 6.8, .2]], Light_Street_2: [[-.2, 0, -.2, .2, 6.4, .2]] };

/** Everything there is: parts to draw { m, x, y, z, q, edge, k: size }, boxes that are solid [x0, y0, z0, x1, y1, z1, lets
 *  bullets through], pickups and launch pads. */
export function furnish(map) {
  const parts = [], boxes = [], pads = [], lifts = [], both = (list, f) => { for (const e of list) { f(e, 1); if (e.at(-1) !== 'once') f(e, -1); } };
  const put = (m, x, y, z, q = 0, o = {}) => { parts.push({ m, x, y, z, q, ...o }); return { x, y, z, q }; };
  both(map.slabs, ([kind, x, z, y, q = 0], s) => { const m = `Platform_${kind}`, [w, d, block] = SLAB[m], at = put(m, x * s, y, z * s, s > 0 ? q : q + 2 & 3, { edge: y, k: WIDE }), big = (b) => b.map((v) => v * WIDE); boxes.push(place(big([-w, -.5, -d, w, 0, d]), at)); if (block) boxes.push(place(big(block), at)); });
  both(map.props, ([m, x, z, y, q = 0], s) => { const low = m === 'AC_Stacked' ? 1.33 : 0, at = put(m, x * s, y + low, z * s, s > 0 ? q : q + 2 & 3); for (const b of SOLID[m] || [SIZE[m]]) boxes.push(place(b, at)); });
  both(map.signs, ([m, x, z, y, q = 0], s) => put(m, x * s, y, z * s, s > 0 ? q : q + 2 & 3));
  both(map.pads, ([kind, x, z, y], s) => pads.push({ kind, x: x * s, y, z: z * s }));
  both(map.lifts, ([x, z, y, tx, tz, ty], s) => { put('Turret_Teleporter', x * s, y, z * s); lifts.push({ x: x * s, y: y + .26, z: z * s, r: 1, ...launch([x * s, y + .26, z * s], [tx * s, ty, tz * s]) }); boxes.push([x * s - 1.1, y, z * s - 1.1, x * s + 1.1, y + .26, z * s + 1.1, 0]); });
  return { parts, boxes, pads, lifts };
}
