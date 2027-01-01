// Each map is half a yard: every prop is placed twice, the second time turned half way round the middle,
// so both sides are always fair. Entry: [model, x, z, quarter turns, y, flags]
export const MAPS = [
  {
    id: 'scrapyard', name: 'Scrapyard', half: 36,
    sky: ['#58b4e8', '#d9f0f2'], fog: '#cfe9ec', sun: '#fff1cf', sunPower: 2.6, ambient: 1.5, sunFrom: [30, 48, 18], ground: ['#b9a47c', '#a8926b', '#8d7a59'],
    props: [
      // middle: the tank hill
      ['Tank', 0, 0, 1, 0, 'once'], ['SackTrench', 0, 5.2, 0], ['SackTrench_Small', -5.4, 1.6, 1],
      ['Crate', 3.6, 3.4, 0], ['Crate', 4.4, 3.4, 0], ['Crate', 4, 3.4, 0, .8], ['TrafficCone', -3.2, 3.9, 0],
      // big structures
      ['Structure_2', -15, 12.5, 2], ['Structure_1', 14.5, 13.5, 2], ['Structure_4', 1, 21.5, 2],
      // climb onto the roofs and containers
      ['Container_Long', -9, -3.5, 1], ['Crate', -7.3, -6, 0], ['CardboardBoxes_2', -7.3, -5, 1],
      ['Container_Small', -22, 2.5, 0], ['Crate', -20.3, 1.9, 0], ['Crate', -20.3, 3, 0], ['Crate', -20.3, 3, 0, .79],
      ['Container_Long', 23.5, 5, 0], ['Container_Small', 24.6, 5, 1, 2.16], ['Crate', 20.7, 4.7, 0], ['Crate', 20.7, 5.5, 0], ['Crate', 20.7, 5.5, 0, .79],
      // cover
      ['Barrier_Large', 8.5, 9, 0], ['Barrier_Trash', -6.5, 10.5, 1], ['Barrier_Single', 11.5, 4.5, 1], ['Barrier_Single', 11.5, 2.4, 1],
      ['Debris_BrokenCar', -27.5, 12, 0], ['Debris_BrokenCar', 9, 29, 1], ['Debris_Tires', -24, 9, 0], ['SackTrench', -27.5, 20, 1], ['SackTrench', 24, 20.5, 0],
      ['Sofa', -11, 23.5, 1], ['Sofa_Small', -13.3, 26.5, 2], ['Pallet', -12.8, 23.6, 0], ['TrashContainer', 19.5, 27.5, 1], ['TrashContainer_Open', -21, 29.5, 0],
      ['WaterTank_Platform', 30.5, 13, 0], ['WaterTank_Floor', -31.5, 27, 0], ['Pipes', 30.8, 27, 0], ['CardboardBoxes_3', 7.5, 24.5, 0], ['CardboardBoxes_4', 27.5, 9.5, 1],
      ['Crate', -3.5, 29.5, 0], ['Crate', -2.7, 29.5, 0], ['Crate', -3.1, 29.5, 0, .79], ['Fence_Long', 17, 20.5, 0], ['Fence_Long', 18.4, 20.5, 0], ['Sign', 5.5, 12.5, 1],
      ['ExplodingBarrel', -11.2, 5.6, 0, 0, 'bang'], ['ExplodingBarrel', 9.9, 9.2, 0, 0, 'bang'], ['ExplodingBarrel', 21.5, 17.5, 0, 0, 'bang'], ['GasTank', -25, 16, 0, 0, 'bang'], ['ExplodingBarrel', 3.5, 31.5, 0, 0, 'bang'],
      ['StreetLight', -8.5, 16.6, 2], ['StreetLight', 28.5, 1, 3],
      ['Tree_1', -32.5, 33, 0], ['Tree_2', 33, 33, 1], ['Tree_3', -32.8, 7, 1], ['Tree_4', 15, 33.2, 0], ['Tree_2', -9, 33, 2],
      ['Debris_Papers_1', 5, 8, 1], ['Debris_Papers_2', -18, 21, 0], ['Debris_Pile', -29, 1, 0], ['Debris_Papers_3', 14, 22, 2], ['WoodPlanks', 12, 18.6, 1],
    ],
    pads: [['rocket', 0, 2.9, 0, 'once'], ['health', -12, 1], ['health', 16.5, 23], ['nade', -24.5, 24.5], ['launcher', 12, 20, 0], ['cannon', -18, 3.2, 0]],
  },
  {
    id: 'depot', name: 'Dusk Depot', half: 34,
    sky: ['#1d2350', '#e0785a'], fog: '#7d5a78', sun: '#ffd9b8', sunPower: 2.7, ambient: 1.7, sunFrom: [-42, 26, 20], ground: ['#67707e', '#5b6472', '#4b5361'],
    props: [
      // middle: two stacked container lanes with a gap to fight over
      ['Container_Long', 0, 3.4, 0], ['Container_Small', 4.3, 3.4, 0], ['Container_Long', 1, 3.4, 0, 2.16], ['Crate', -3.2, 3, 0], ['Crate', -3.2, 3.85, 0], ['Crate', -3.2, 3.85, 0, .79],
      ['Barrier_Single', -7, 1.2, 1], ['SackTrench', 9.5, 2.2, 1],
      // container rows
      ['Container_Long', -13, 6, 1], ['Container_Long', -13, 11.2, 1], ['Container_Small', -13, 6, 1, 2.16], ['Container_Long', -18.5, 3, 0], ['Crate', -14.6, 8.8, 0], ['CardboardBoxes_2', -11.4, 8.6, 1],
      ['Structure_3', 15, 13, 2], ['Structure_1', -4, 17.5, 2], ['Structure_4', -23.5, 20.5, 1],
      ['Container_Long', 24.5, 3, 1], ['Container_Long', 24.5, 3, 1, 2.16], ['Crate', 22.6, 4.3, 0], ['Crate', 22.6, 5.1, 0], ['Crate', 22.6, 5.1, 0, .79],
      // cover
      ['Tank', 5, 26, 2], ['SackTrench', 11, 23, 0], ['SackTrench_Small', -11.5, 24, 1], ['Barrier_Large', 5.5, 10.5, 1], ['Barrier_Fixed', 20, 20.5, 0], ['Barrier_Trash', -7, 11.2, 0],
      ['Debris_BrokenCar', 26, 24.5, 0], ['TrashContainer', -29, 10, 1], ['TrashContainer_Open', 15, 29.5, 2], ['Pipes', -30, 3, 0], ['WaterTank_Floor', 30, 14, 0], ['WaterTank_Platform', -9, 29.5, 0],
      ['Pallet', 9.5, 14.5, 0], ['Pallet', 9.5, 14.5, 1, .19], ['Crate', 29, 29, 0], ['Crate', 28.2, 29, 0], ['Crate', 28.6, 29, 0, .79], ['CardboardBoxes_4', 19.5, 27, 0], ['CardboardBoxes_3', -17, 29.5, 1],
      ['ExplodingBarrel', -9.2, 5, 0, 0, 'bang'], ['ExplodingBarrel', 20.5, 7.5, 0, 0, 'bang'], ['GasTank', 2.5, 13.8, 0, 0, 'bang'], ['ExplodingBarrel', -18, 13.5, 0, 0, 'bang'], ['ExplodingBarrel', 8, 29.5, 0, 0, 'bang'],
      ['StreetLight', 7.5, 7, 2], ['StreetLight', -18.5, 26, 2], ['StreetLight', 29.5, 8.5, 3],
      ['Tree_2', -31, 31, 0], ['Tree_4', 31.2, 31.5, 1], ['TrafficCone', -6, 24, 0], ['TrafficCone', -7.2, 24.5, 0], ['Sign', 12.3, 7.4, 1], ['Debris_Papers_1', -3, 9, 0], ['Debris_Papers_2', 17, 23.5, 1],
    ],
    pads: [['rocket', 0, 0, 0, 'once'], ['health', -16, 0.3], ['health', 22, 16], ['nade', -9.5, 20.5], ['cannon', 11.5, 5.5], ['launcher', -26, 29]],
  },
];

const THROUGH = new Set(['MetalFence', 'Fence_Long', 'Fence']);           // stops people, not bullets
const LOOSE = new Set(['Debris_Papers_1', 'Debris_Papers_2', 'Debris_Papers_3', 'Debris_Pile', 'WoodPlanks', 'TrafficCone', 'Sign']);
const TRUNK = { Tree_1: .28, Tree_2: .22, Tree_3: .28, Tree_4: .24 };

/** The full list of props and pads of a map, fence included: { m, x, y, z, q, bang }. */
export function furnish(map) {
  const props = [], pads = [];
  for (const [m, x, z, q = 0, y = 0, flag = ''] of map.props) { props.push({ m, x, y, z, q, bang: flag === 'bang' }); if (flag !== 'once') props.push({ m, x: -x, y, z: -z, q: (q + 2) % 4, bang: flag === 'bang' }); }
  for (const [kind, x, z, y = 0, flag = ''] of map.pads) { pads.push({ kind, x, y, z }); if (flag !== 'once') pads.push({ kind, x: -x, y, z: -z }); }
  const wide = 3.54, n = Math.ceil((map.half * 2) / wide), gap = (map.half * 2) / n;
  for (let i = 0; i < n; i++) { const a = -map.half + gap * (i + .5), e = map.half; props.push({ m: 'MetalFence', x: a, y: 0, z: -e, q: 0, edge: 1 }, { m: 'MetalFence', x: a, y: 0, z: e, q: 2, edge: 1 }, { m: 'MetalFence', x: -e, y: 0, z: a, q: 1, edge: 1 }, { m: 'MetalFence', x: e, y: 0, z: a, q: 3, edge: 1 }); }
  return { props, pads };
}

/** Collision boxes of one prop in model space, each [x0,y0,z0,x1,y1,z1,through]. */
export function shape(m, colliders) {
  if (LOOSE.has(m)) return [];
  if (TRUNK[m]) { const r = TRUNK[m]; return [[-r, 0, -r, r, 3, r, 0]]; }
  if (m === 'StreetLight') return [[-.16, 0, -.16, .16, 5.4, .16, 0]];
  if (m === 'Barrier_Large' || m === 'Barrier_Fixed') { const [b] = colliders[m]; return [[b[0], 0, b[2], b[3], .85, b[5], 0], [b[0], .85, -.12, b[3], b[4], .12, m === 'Barrier_Large' ? 1 : 0]]; }
  if (m === 'TrashContainer_Open') return [[-1.22, 0, -.65, 1.22, 1.6, .65, 0]];
  if (m === 'Barrier_Trash') return [[-2.2, 0, -.35, 2.1, 2.4, .35, 0]];
  if (m === 'SackTrench' || m === 'SackTrench_Small') { const [b] = colliders[m]; return [[b[0], 0, -.4, b[3], b[4] - .04, .28, 0]]; }
  return colliders[m].map((b) => [...b, THROUGH.has(m) ? 1 : 0]);
}

/** Turn a model-space box by quarter turns about y and move it into the world. */
export function place(b, p) {
  const c = [1, 0, -1, 0][p.q], s = [0, 1, 0, -1][p.q], xs = [], zs = [];
  for (const x of [b[0], b[3]]) for (const z of [b[2], b[5]]) { xs.push(x * c + z * s + p.x); zs.push(-x * s + z * c + p.z); }
  return [Math.min(...xs), b[1] + p.y, Math.min(...zs), Math.max(...xs), b[4] + p.y, Math.max(...zs), b[6]];
}
