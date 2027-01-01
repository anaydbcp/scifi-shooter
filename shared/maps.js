// The rooftops, described once: both what you see and what you bump into come from here. Every height is the
// height of the ground you stand on. Everything except the lines marked 'once' is placed twice, the second time
// turned half way round the middle, so both sides are always fair.
//
// A run and jump clears about 4.5 m and a dash on top of it about 9, and a jump alone lifts you about 1.5 m.
// Gaps are made to fit: the short ones are for anyone, the long ones want the dash, and launch pads do the rest.
import { SIZE } from './colliders.js';
import { launch } from './config.js';

// Slabs: [half width, half depth], and the solid block that hangs below, if it has one
const SLAB = {
  Platform_4x4: [4.83, 4.87, [-2.95, -3.4, -3.02, 3.07, -.4, 3.47]], Platform_4x2: [4.83, 2.67, [-4.07, -2.6, -2.39, 4.07, -.4, 1.55]],
  Platform_2x2: [2.67, 2.67, [-1.65, -7, -1.4, 1.5, -.4, 1.7]], Platform_4x1: [4.83, 1.22, [-4.6, -1.3, -.9, 4.5, -.4, .8]],
  Platform_Nest: [2.67, 2.67, [-1.65, -7, -1.4, 1.5, -.4, 1.7]], Platform_2x1_Empty: [2.37, .97], Platform_1x1_Empty: [1.01, .97], Platform_2x2_Empty: [2.37, 2.32], Platform_4x1_Empty: [4.83, 1.22],
};
const ROOFS = {
  id: 'rooftops', name: 'Neon Rooftops', half: 30, deep: -14,
  // [model, x, z, height, quarter turns, 'once']
  slabs: [
    ['4x4', 4.83, 0, 0],                       // the plaza: two big roofs side by side
    ['Nest', 0, 0, 4.6, 0, 'once'],             // the nest over its middle
    ['4x4', 0, 17.4, 0],                       // the yard
    ['4x1', 6.2, 8.7, -.02, 1],                // a bridge from plaza to yard, for anyone
    ['1x1_Empty', -4.2, 8.7, .6],              // or hop across
    ['4x2', 18.6, 0, 1.4, 1],                  // the terrace
    ['1x1_Empty', 12.9, -2.7, .7], ['1x1_Empty', 12.9, 2.7, .7],
    ['2x2', 16.6, 14.6, 2.2],                  // the corner
    ['2x1_Empty', 9.4, 15.8, 1.1],
    ['4x2', -17, 14.6, .9],                    // the landing
    ['4x1', -8.6, 18.8, .45], ['1x1_Empty', -17.2, 8.3, 1.2],
    ['2x2_Empty', -10.4, 8.4, 4.2],            // the perch, by launch pad
    ['4x1_Empty', 0, 7.45, 4.58, 1],           // the catwalk from the nest to the yard
  ],
  // Things to hide behind: [model, x, z, height of the ground, quarter turns]
  props: [
    ['Lootbox', 6.9, 3.2, 0], ['Lootbox', 7.1, -3.1, 0, 1], ['AC_Stacked', 3.6, -3.7, 0], 
    ['Computer_Large', -.6, 17.6, 0, 2], ['Lootbox', 3.3, 14.2, 0], ['Lootbox', -3.4, 20.6, 0, 1], ['Lootbox', -3.4, 14.6, 0, 1],
    ['Lootbox', 19.6, 3.2, 1.4], ['AC_Stacked', 20.2, -2.7, 1.4, 3],
    ['Lootbox', 17.6, 16, 2.2], ['Lootbox', -19.6, 15.8, .9, 1], ['AC_Stacked', -14.2, 15.9, .9],
    ['Light_Street_1', 4.3, 21.7, 0, 2], ['Light_Street_1', 20.6, 4.3, 1.4, 3], ['Light_Street_2', -21, 16.6, .9],
  ],
  // Neon: [model, x, z, height, quarter turns]
  signs: [['Sign_4', 1.56, .1, 2.5, 1], ['Sign_2', 0, 22.2, -1.6]],
  pads: [['health', 9.4, 15.8, 1.1], ['health', -10.4, 8.4, 4.2], ['health', 0, 0, 4.6, 'once']],
  // Launch pads: [x, z, height, where you land: x, z, height]
  lifts: [[-7.6, .2, 0, -.9, 0, 4.6], [-20, 12.9, .9, -10.6, 8.5, 4.2], [18.6, -3.4, 1.4, 16.4, -13.6, .9]],
};
export const MAPS = [ROOFS];

const turn = (x, z, q) => [[x, z], [z, -x], [-x, -z], [-z, x]][q & 3];
/** Turn a model-space box by quarter turns about y and move it into the world. */
export function place(b, p) { const [ax, az] = turn(b[0], b[2], p.q), [bx, bz] = turn(b[3], b[5], p.q); return [Math.min(ax, bx) + p.x, b[1] + p.y, Math.min(az, bz) + p.z, Math.max(ax, bx) + p.x, b[4] + p.y, Math.max(az, bz) + p.z, b[6] || 0]; }
/** Solid shapes of things that are not simply as big as they look. */
const SOLID = { AC_Stacked: [[-.79, -1.33, -.63, .88, 1.19, .53]], Computer_Large: [[-.95, 0, -.73, .95, 4.4, .99]], Light_Street_1: [[-.2, 0, -.2, .2, 6.8, .2]], Light_Street_2: [[-.2, 0, -.2, .2, 6.4, .2]] };

/** Everything there is: parts to draw { m, x, y, z, q, edge }, boxes that are solid [x0, y0, z0, x1, y1, z1, lets
 *  bullets through], pickups and launch pads. */
export function furnish(map) {
  const parts = [], boxes = [], pads = [], lifts = [], both = (list, f) => { for (const e of list) { f(e, 1); if (e.at(-1) !== 'once') f(e, -1); } };
  const put = (m, x, y, z, q = 0, o = {}) => { parts.push({ m, x, y, z, q, ...o }); return { x, y, z, q }; };
  both(map.slabs, ([kind, x, z, y, q = 0], s) => { const m = `Platform_${kind}`, [w, d, block] = SLAB[m], at = put(m, x * s, y, z * s, s > 0 ? q : q + 2 & 3, { edge: y }); boxes.push(place([-w, -.5, -d, w, 0, d], at)); if (block) boxes.push(place(block, at)); });
  both(map.props, ([m, x, z, y, q = 0], s) => { const low = m === 'AC_Stacked' ? 1.33 : 0, at = put(m, x * s, y + low, z * s, s > 0 ? q : q + 2 & 3); for (const b of SOLID[m] || [SIZE[m]]) boxes.push(place(b, at)); });
  both(map.signs, ([m, x, z, y, q = 0], s) => put(m, x * s, y, z * s, s > 0 ? q : q + 2 & 3));
  both(map.pads, ([kind, x, z, y], s) => pads.push({ kind, x: x * s, y, z: z * s }));
  both(map.lifts, ([x, z, y, tx, tz, ty], s) => { put('Turret_Teleporter', x * s, y, z * s); lifts.push({ x: x * s, y: y + .26, z: z * s, r: 1, ...launch([x * s, y + .26, z * s], [tx * s, ty, tz * s]) }); boxes.push([x * s - 1.1, y, z * s - 1.1, x * s + 1.1, y + .26, z * s + 1.1, 0]); });
  return { parts, boxes, pads, lifts };
}
