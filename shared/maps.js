// The station, described once. Walls stand on a 4 m grid, floors on a 2 m grid, exactly as the kit was made.
// Everything except the lines marked 'once' is placed twice, the second time turned half way round the middle,
// so both sides are always fair.
//
//   z -24  +-----------------------+-----------+      The atrium is open to the sky, with a deck at 2.55 m
//          |   north promenade     D           |      in the middle, a bridge to a gallery on either side
//     -16  +-----D-----W-----D-----+   cargo   |      and two flights of stairs up from each corner.
//          | lab |                 D    east   |
//          | west|     atrium      +-----D-----+ -8
//       8  +--D--+                 |           |
//          |cargo|                 |  lab east |
//      16  | west+-----D-----W-----D-----D-----+
//          |     D    south promenade          |
//      24  +-----+-----------------------------+
import { SIZE } from './colliders.js';

export const DECK = 2.55, ROOF = 4.43;
const HIGH = 12, T = .5;                                   // walls are 1 m thick, face to face
const TEAL = '#1fa3b5', CORAL = '#e0573f';                 // trim: teal wing in the east, coral wing in the west
const PLAIN = ['Wall_1', 'Wall_4', 'Wall_3', 'Wall_Empty', 'Wall_2', 'Wall_5'];
// Panels with a hole: [one side, other side, half width, bottom, top, can you walk through]
const HOLE = { D: ['DoorDouble_Wall_SideA', 'DoorDouble_Wall_SideB', 1.31, 0, 2.76, 1], W: ['Window_Wall_SideA', 'Window_Wall_SideB', 1.45, 1.67, 2.83, 0], L: ['LongWindow_Wall_SideA', 'LongWindow_Wall_SideB', 1.45, 1.86, 2.3, 0] };

const STATION = {
  id: 'station', name: 'Halo Station', half: 24,
  // Inside walls. line: the other coordinate. from: where the first 4 m panel starts. Letters: . plain, E empty, D door, W window, L slit
  walls: [
    { along: 'x', line: 16, from: -12, row: '.DWWD.L.D' },
    { along: 'z', line: 12, from: -24, row: 'D.LD.EE..D' },
    { along: 'x', line: -8, from: 12, row: '.DL' },
  ],
  // Outside walls, looking in. A is an airlock that stays shut
  outer: [{ along: 'z', line: 24, from: -24, row: '.A..TWWTWWTW' }, { along: 'x', line: 24, from: -24, row: '.A.TWWAWWTWW' }],
  upper: [{ along: 'z', line: 12, from: -16, row: '.TW..WT.' }, { along: 'x', line: 16, from: -12, row: '.TWWT.' }],
  props: [
    // ---- atrium
    ['Statue', 0, 0, 0, DECK, 'once'], ['Crate', -3.2, 3.3, 0, DECK], ['CrateLong', 8.75, 1.9, 1, DECK], ['Crate', 8.6, -5.3, 0, DECK],
    ['Low', -5.6, 12, 0], ['Crate', 3, 13.6, 0], ['Crate', 2.1, 13.4, 1], ['Crate', 2.6, 13.5, 0, .8], ['Pod', -10.3, 14.2, 0], ['Chest', -6.1, 2.6, 1], ['ContainerFull', 6.2, -7.5, 0],
    ['Capsule', -10.7, 7, 0, 0, 'bang'], ['Capsule', 4.9, 11.2, 0, 0, 'bang'],
    // ---- lab
    ['Pod', 16.2, 3.4, 0], ['Pod', 19.8, 3.4, 0], ['Laser', 18, 8.2, 0], ['Low', 18, -1.6, 0], ['Shelf_Tall', 13.1, -4.6, 1], ['Shelf_Tall', 22.9, -3.4, 1], ['Shelf', 13.1, 1, 1],
    ['Computer', 23, 5.6, 3], ['Computer', 23, 7, 3], ['ComputerSmall', 23, 8.4, 3], ['ContainerFull', 13.1, 6.9, 1], ['ContainerFull', 13.1, 8.3, 1], ['Chest', 13.1, 7.6, 1, .57],
    ['Crate', 17, 12.3, 0], ['Crate', 17.9, 12.2, 0], ['Crate', 17.5, 12.3, 1, .8], ['Capsule', 22.8, 1.2, 0, 0, 'bang'],
    // ---- cargo
    ['Shelf_Tall', 16.4, -12.4, 1], ['Shelf_Tall', 16.4, -14.5, 1], ['Shelf_Tall', 20.4, -12.4, 1], ['Shelf_Tall', 20.4, -14.5, 1], ['Crate', 14.2, -18.2, 0], ['Crate', 15.1, -18.1, 1], ['Crate', 14.6, -18.2, 0, .8],
    ['ContainerFull', 22.8, -18.4, 1], ['ContainerFull', 22.8, -19.8, 1], ['CrateLong', 22.8, -19.1, 1, .57], ['Chest', 22.7, -9.6, 1], ['Low', 18.6, -18.8, 1], ['Capsule', 16.2, -22.7, 0, 0, 'bang'], ['CrateLong', 13.2, -12, 1],
    // ---- promenade
    ['Low', -8.4, 20, 1], ['Low', 1.2, 19.6, 0], ['Low', 10.2, 20.4, 1], ['Low', 16.6, 19.4, 0], ['Column_3', -3.6, 21.8, 0], ['Column_3', 5.4, 21.8, 0], ['Column_3', 14.4, 21.8, 0],
    ['Chest', -3.6, 20.8, 0], ['CrateLong', 5.4, 20.9, 0], ['Crate', 19.8, 22.6, 0], ['Crate', 20.7, 22.5, 0], ['Crate', 20.3, 22.6, 0, .8], ['Capsule', 8.3, 17.5, 0, 0, 'bang'], ['ComputerSmall', -9.6, 17.1, 0], ['ComputerSmall', 10, 17.1, 0], ['Teleporter_1', 12.6, 22.5, 0],
  ],
  pads: [['health', 21.6, 12.4], ['health', -1.2, 22.4], ['nade', 20.6, -21.6], ['nade', 0, 0, 0, 'once']],
  lifts: [[-6.3, 7.4]],
};
export const MAPS = [STATION];

const turn = (x, z, q) => [[x, z], [z, -x], [-x, -z], [-z, x]][q & 3];
/** Turn a model-space box by quarter turns about y and move it into the world. */
export function place(b, p) { const [ax, az] = turn(b[0], b[2], p.q), [bx, bz] = turn(b[3], b[5], p.q); return [Math.min(ax, bx) + p.x, b[1] + p.y, Math.min(az, bz) + p.z, Math.max(ax, bx) + p.x, b[4] + p.y, Math.max(az, bz) + p.z, b[6] || 0]; }

/** Everything there is: parts to draw { m, x, y, z, q, k: scale, flip, tint, open }, boxes that are solid
 *  [x0, y0, z0, x1, y1, z1, lets bullets through], barrels, pads and lifts. */
export function furnish(map) {
  const parts = [], boxes = [], barrels = [], pads = [], lifts = []; const wing = (x) => (x > 12 ? TEAL : x < -12 ? CORAL : undefined), put = (m, x, y, z, q = 0, o = {}) => parts.push({ m, x, y, z, q, tint: wing(x), ...o });
  const both = (x, z, q, f) => { f(x, z, q); f(-x, -z, (q + 2) & 3); }; let n = 0; const plain = () => PLAIN[(n = (n * 7 + 3) % 41) % PLAIN.length];
  const solid = (a, along, b0, b1, y0, y1, c0, c1, through = 0) => a.push(along === 'x' ? [b0, y0, c0, b1, y1, c1, through] : [c0, y0, b0, c1, y1, b1, through]);

  // ---- walls
  for (const w of map.walls) [...w.row].forEach((ch, i) => {
    const mid = w.from + i * 4 + 2, h = HOLE[ch], names = h ? [h[0], h[1]] : ch === 'E' ? ['Wall_Empty', 'Wall_Empty'] : [plain(), plain()], list = []; const s = (b0, b1, y0, y1, t) => solid(list, w.along, mid + b0, mid + b1, y0, y1, w.line - T, w.line + T, t);
    if (!h) s(-2, 2, 0, HIGH); else { const [, , wide, lo, hi, walk] = h; s(-2, -wide, 0, HIGH); s(wide, 2, 0, HIGH); s(-wide, wide, hi, HIGH); if (lo) s(-wide, wide, 0, lo); if (!walk) s(-wide, wide, lo, hi, 1); }
    for (const b of list) boxes.push(b, [-b[3], b[1], -b[5], -b[0], b[4], -b[2], b[6]]);
    for (const side of [0, 1]) { const off = side ? -T : T, x = w.along === 'x' ? mid : w.line + off, z = w.along === 'x' ? w.line + off : mid, q = w.along === 'x' ? side * 2 : 1 + side * 2; both(x, z, q, (X, Z, Q) => put(names[side], X, 0, Z, Q, { open: 1 })); }
  });
  const facing = (w, y, line) => [...w.row].forEach((ch, i) => { const mid = w.from + i * 4 + 2, names = { W: ['Window_Wall_SideA'], T: ['ThreeWindows_Wall_SideA'], A: ['DoorDouble_Wall_SideA', 'Door_Double'] }[ch] || [plain()]; both(w.along === 'x' ? mid : line, w.along === 'x' ? line : mid, w.along === 'x' ? 2 : 3, (x, z, q) => names.forEach((m) => put(m, x, y, z, q))); });
  for (const w of map.outer) facing(w, 0, w.line - T); for (const w of map.upper) facing(w, ROOF, w.line - T);
  const e = map.half - T; for (const b of [[-e - 3, 0, -e - 3, e + 3, 40, -e], [-e - 3, 0, e, e + 3, 40, e + 3], [-e - 3, 0, -e, -e, 40, e], [e, 0, -e, e + 3, 40, e]]) boxes.push([...b, 0]);
  // Columns where walls meet
  for (const [x, z, y = 0] of [[11.3, 15.3], [11.3, -15.3], [11.3, 15.3, ROOF], [11.3, -15.3, ROOF], [12.8, 15.2], [23.2, 15.2], [12.8, -7.2], [23.2, -7.2], [12.8, -8.8], [23.2, -8.8], [12.8, -23.2], [23.2, -23.2], [23.2, 23.2], [-11.2, 23.2], [-11.2, 16.8], [23.2, 16.8]]) both(x, z, 0, (X, Z) => { put('Column_3', X, y, Z); if (!y) boxes.push([X - .34, 0, Z - .34, X + .34, ROOF, Z + .34, 0]); });

  // ---- floor and ceiling
  const inside = (x, z) => Math.abs(x) < 12 && Math.abs(z) < 16; const TOP = { FloorTile_Basic: .08, FloorTile_Basic2: .04, FloorTile_Empty: .07, FloorTile_Side: .04, FloorTile_Corner: .04, RoofTile_Vents: .07, RoofTile_OrangeVent: .07 };
  for (let j = -12; j < 12; j++) for (let i = -12; i < 12; i++) {
    const x = i * 2 + 1, z = j * 2 + 1, ax = Math.abs(x), az = Math.abs(z), at = (a, b) => Math.abs(a) === b; let m = 'FloorTile_Basic', q = 0;
    if (inside(x, z)) { if (ax < 4 && az < 4) m = ax < 2 && az < 2 ? 'RoofTile_Vents' : 'FloorTile_Empty'; else if (at(x, 5) && az < 14) m = 'FloorTile_Basic2', q = 1; else if (az > 12) m = 'FloorTile_Empty'; }
    else if (az > 16) { m = at(z, 19) || at(z, 21) ? 'FloorTile_Basic' : 'FloorTile_Empty'; if (at(z, 21) && (ax + 1) % 8 === 0) m = 'FloorTile_Basic2'; }
    else if (at(x, 17) || at(x, 19)) m = (az + 1) % 4 ? 'FloorTile_Basic' : 'FloorTile_Basic2'; else m = 'FloorTile_Empty';
    put(m, x, -TOP[m], z, q);
    if (!inside(x, z)) { const sky = (ax === 17 || ax === 19) && (x * z > 0 ? [9, 11, 1, 3].includes(az) : [13, 15, 19, 21].includes(az)) && az < 22 ? 1 : (az === 19 || az === 21) && [1, 3, 9, 11].includes(ax) ? 1 : 0; if (!sky) put(['RoofTile_Empty', 'RoofTile_Plate', 'RoofTile_Empty', 'RoofTile_Pipes1', 'RoofTile_SmallVents', 'RoofTile_Empty', 'RoofTile_Plate2'][(ax * 3 + az * 5) % 7], x, ROOF + .05, z, 0, { flip: 1 }); }
  }
  for (const b of [[-24, -24, 24, -16], [-24, 16, 24, 24], [-24, -16, -12, 16], [12, -16, 24, 16]]) boxes.push([b[0], ROOF, b[1], b[2], ROOF + .6, b[3], 0]);

  // ---- the deck, its bridges and galleries
  const deck = new Set(); for (let z = -3; z <= 3; z += 2) for (let x = -3; x <= 3; x += 2) deck.add(`${x},${z}`); for (const s of [1, -1]) { for (const x of [5, 7]) for (const z of [-1, 1]) deck.add(`${x * s},${z}`); for (const x of [9, 11]) for (let z = -5; z <= 5; z += 2) deck.add(`${x * s},${z}`); }
  for (const k of deck) { const [x, z] = k.split(',').map(Number), gone = (a, b) => !deck.has(`${a},${b}`) && Math.abs(a) < 12, L = gone(x - 2, z), R = gone(x + 2, z), N = gone(x, z - 2), P = gone(x, z + 2); let m = 'FloorTile_Basic', q = 0; if (L && N) m = 'FloorTile_Corner'; else if (L && P) { m = 'FloorTile_Corner'; q = 1; } else if (R && P) { m = 'FloorTile_Corner'; q = 2; } else if (R && N) { m = 'FloorTile_Corner'; q = 3; } else if (L || R || N || P) { m = 'FloorTile_Side'; q = L ? 0 : P ? 1 : R ? 2 : 3; } put(m, x, DECK - TOP[m], z, q); put('RoofTile_Plate2', x, DECK - .05, z, 0, { flip: 1 }); }
  for (const b of [[-4, -4, 4, 4], [4, -2, 8, 2], [-8, -2, -4, 2], [8, -6, 12, 6], [-12, -6, -8, 6]]) boxes.push([b[0], DECK - .13, b[1], b[2], DECK, b[3], 0]);
  for (const [x, z] of [[3.5, 3.5], [3.5, -3.5], [8.5, 5.5], [8.5, -5.5]]) both(x, z, 0, (X, Z) => { put('Column_Low', X, 0, Z); boxes.push([X - .32, 0, Z - .32, X + .32, DECK - .1, Z + .32, 0]); });
  // Two flights, seven treads each: [far edge of the tread]
  const TREAD = [0, .5, .92, 1.32, 1.72, 2.2, 2.6, 3], UP = DECK / 2, k = UP / 1.0166;
  const stairs = (x, z, wide) => both(x, z, 0, (X, Z, Q) => { const s = Q ? -1 : 1, half = 1.89 * wide; for (const f of [0, 1]) { put('Staircase', X, DECK - f * UP - .02, Z + s * f * 3, Q, { k: [wide, k, 1] }); for (let i = 0; i < 7; i++) { const a = Z + s * (f * 3 + TREAD[i]), b = Z + s * (f * 3 + TREAD[i + 1]); boxes.push([X - half, 0, Math.min(a, b), X + half, DECK - f * UP - i * .1455 * k, Math.max(a, b), 0]); } } for (const side of [1, -1]) put('Wall_Low', X + side * (half - .02), 0, Z + s * 1.5, side > 0 ? 1 : 3, { k: [.75, .95, .4] }); for (const y of [0, 1.16]) put('Wall_Low', X, y, Z + s * .1, Q ? 0 : 2, { k: [.945 * wide, 1.05, .6] }); });
  stairs(2, 4, 1); stairs(9.75, 6, .9);

  // ---- things standing about
  for (const [m, x, z, q = 0, y = 0, flag = ''] of map.props) { const one = (X, Z, Q) => {
    if (flag === 'bang') return barrels.push({ m: 'Props_Capsule', x: X, y, z: Z, q: Q, r: .32, h: 1.17, size: .72 });
    if (m === 'Low') { const along = Q & 1 ? 'z' : 'x', w = (a, b, c = 0, d = 0) => put(a, X + (along === 'x' ? b : c), d, Z + (along === 'x' ? c : b), 0); void w; put('Wall_Low', X + (along === 'x' ? 0 : .26), 0, Z + (along === 'x' ? .26 : 0), along === 'x' ? 0 : 1); put('Wall_Low', X - (along === 'x' ? 0 : .26), 0, Z - (along === 'x' ? .26 : 0), along === 'x' ? 2 : 3); put('FloorTile_Empty', X, 1.11, Z, along === 'x' ? 0 : 1, { k: [1.98, 1, .11] }); for (const s of [1.95, -1.95]) { const px = X + (along === 'x' ? s : 0), pz = Z + (along === 'x' ? 0 : s); put('Column_Low', px, 0, pz, 0, { k: [.9, .51, .9] }); put('FloorTile_Empty', px, 1.18, pz, 0, { k: [.31, .8, .31] }); } return solid(boxes, along, (along === 'x' ? X : Z) - 2.25, (along === 'x' ? X : Z) + 2.25, 0, 1.2, (along === 'x' ? Z : X) - .28, (along === 'x' ? Z : X) + .28); }
    const name = m.startsWith('Column') ? m : `Props_${m}`, s = SIZE[name]; put(name, X, y, Z, Q); if (m === 'Shelf' || m === 'Shelf_Tall') { boxes.push(place([s[0], 0, -.38, s[3], s[4], .38, 1], { x: X, y, z: Z, q: Q })); for (const h of m === 'Shelf' ? [.41, 1.02, 1.63, 2.23] : [.41, 1.02, 1.63, 2.24, 2.85]) boxes.push(place([s[0] + .05, h - .06, -.36, s[3] - .05, h, .36, 0], { x: X, y, z: Z, q: Q })); } else boxes.push(place([...s, 0], { x: X, y, z: Z, q: Q }));
  }; if (flag === 'once') one(x, z, q); else both(x, z, q, one); }
  for (const [kind, x, z, y = 0, flag = ''] of map.pads) { pads.push({ kind, x, y, z }); if (flag !== 'once') pads.push({ kind, x: -x, y, z: -z }); }
  for (const [x, z] of map.lifts) both(x, z, 0, (X, Z) => { put('Props_Base', X, 0, Z); lifts.push({ x: X, z: Z, r: .95, y: .3 }); boxes.push([X - .85, 0, Z - .85, X + .85, .3, Z + .85, 0]); });
  return { parts, boxes, barrels, pads, lifts };
}
