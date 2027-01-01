// The solid part of a map: what you bump into, what stops a bullet, and where a bot can walk.
import { MAPS, furnish } from './maps.js';
import { BODY } from './config.js';

const CELL = 3, NAV = .6, DROP = 3.2;

export class World {
  constructor(index) {
    this.index = index; const map = this.map = MAPS[index], f = furnish(map); this.parts = f.parts; this.pads = f.pads; this.lifts = f.lifts; this.half = map.half; this.boxes = f.boxes; this.barrels = f.barrels.map((b, id) => ({ ...b, id, up: true })); const e = map.half;
    // Barrels are boxes too, switched off while they are gone
    for (const b of this.barrels) { b.box = [b.x - b.r, b.y, b.z - b.r, b.x + b.r, b.y + b.h, b.z + b.r, 0]; b.box.barrel = b; this.boxes.push(b.box); }
    this.n = Math.ceil((e * 2 + 4) / CELL); this.low = -e - 2; this.grid = Array.from({ length: this.n * this.n }, () => []);
    this.boxes.forEach((b) => { const [x0, x1] = [this.cell(b[0] - .6), this.cell(b[3] + .6)], [z0, z1] = [this.cell(b[2] - .6), this.cell(b[5] + .6)]; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.grid[z * this.n + x].push(b); });
  }
  cell(v) { return Math.max(0, Math.min(this.n - 1, Math.floor((v - this.low) / CELL))); }
  around(x, z) { return this.grid[this.cell(z) * this.n + this.cell(x)]; }
  on(b) { return !b.barrel || b.barrel.up; }

  /** Move a standing body, sliding along walls and walking up small steps. Changes p in place. */
  move(p, dt, h = BODY.h) {
    const r = BODY.r, len = Math.hypot(p.vx, p.vz) * dt, parts = Math.max(1, Math.ceil(len / .25)), d = dt / parts;
    for (let i = 0; i < parts; i++) {
      p.x += p.vx * d; p.z += p.vz * d;
      for (let pass = 0; pass < 2; pass++) for (const b of this.around(p.x, p.z)) {
        if (b[4] <= p.y + BODY.step || b[1] >= p.y + h || !this.on(b)) continue;
        const cx = Math.max(b[0], Math.min(p.x, b[3])), cz = Math.max(b[2], Math.min(p.z, b[5])); let dx = p.x - cx, dz = p.z - cz; const q = dx * dx + dz * dz; if (q >= r * r) continue;
        if (q > 1e-9) { const l = Math.sqrt(q), k = (r - l) / l; p.x += dx * k; p.z += dz * k; dx /= l; dz /= l; }
        else { const o = [p.x - b[0], b[3] - p.x, p.z - b[2], b[5] - p.z], m = Math.min(...o), s = o.indexOf(m); dx = s === 0 ? -1 : s === 1 ? 1 : 0; dz = s === 2 ? -1 : s === 3 ? 1 : 0; p.x += dx * (m + r); p.z += dz * (m + r); }
        const into = p.vx * dx + p.vz * dz; if (into < 0) { p.vx -= dx * into; p.vz -= dz * into; }
      }
    }
    const e = this.half - r; p.x = Math.max(-e, Math.min(e, p.x)); p.z = Math.max(-e, Math.min(e, p.z));
    const was = p.y; p.y += p.vy * dt; const floor = this.floor(p.x, p.z, Math.max(was, p.y) + BODY.step, r * .8);
    if (p.vy > 0) { let roof = 1e9; for (const b of this.around(p.x, p.z)) if (b[1] >= was + h - .05 && b[1] < roof && this.on(b) && this.touches(b, p.x, p.z, r * .8)) roof = b[1]; if (p.y + h > roof) { p.y = Math.max(was, roof - h); p.vy = 0; } }
    if (p.y <= floor && p.vy <= 0) { p.y = floor; p.vy = 0; p.ground = true; }
    else if (p.ground && p.vy <= 0 && p.y - floor < BODY.step) { p.y = floor; p.vy = 0; }   // walking down a step
    else p.ground = false;
  }
  /** Is there space to be this tall here? */
  roomy(p, h) { for (const b of this.around(p.x, p.z)) if (b[1] < p.y + h && b[4] > p.y + BODY.step && this.on(b) && this.touches(b, p.x, p.z, BODY.r * .8)) return false; return true; }
  touches(b, x, z, r) { const dx = x - Math.max(b[0], Math.min(x, b[3])), dz = z - Math.max(b[2], Math.min(z, b[5])); return dx * dx + dz * dz < r * r; }
  floor(x, z, top, r = .3) { let y = 0; for (const b of this.around(x, z)) if (b[4] > y && b[4] <= top && this.on(b) && this.touches(b, x, z, r)) y = b[4]; return y; }

  /** Distance along a ray to the first solid thing. hit gets { n, barrel }. */
  ray(ox, oy, oz, dx, dy, dz, far, hit = null, bullets = true) {
    let best = far; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9); if (hit) { hit.n = null; hit.barrel = null; }
    if (dy < 0) { const t = -oy * iy; if (t >= 0 && t < best) { best = t; if (hit) hit.n = [0, 1, 0]; } }
    for (const b of this.boxes) {
      if (bullets && b[6]) continue; let a = (b[0] - ox) * ix, c = (b[3] - ox) * ix; let lo = Math.min(a, c), hi = Math.max(a, c), axis = 0;
      a = (b[1] - oy) * iy; c = (b[4] - oy) * iy; let m = Math.min(a, c); if (m > lo) { lo = m; axis = 1; } hi = Math.min(hi, Math.max(a, c)); if (hi < lo || lo >= best) continue;
      a = (b[2] - oz) * iz; c = (b[5] - oz) * iz; m = Math.min(a, c); if (m > lo) { lo = m; axis = 2; } hi = Math.min(hi, Math.max(a, c)); if (hi < lo || lo >= best || lo < 0 || !this.on(b)) continue;
      best = lo; if (hit) { hit.n = axis === 0 ? [-Math.sign(dx), 0, 0] : axis === 1 ? [0, -Math.sign(dy), 0] : [0, 0, -Math.sign(dz)]; hit.barrel = b.barrel || null; }
    }
    return best;
  }
  sees(a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dy, dz) || 1e-6; return this.ray(a[0], a[1], a[2], dx / d, dy / d, dz / d, d) >= d - .02; }

  // ---- walking for bots: a fine grid, with a place to stand on every level of each cell
  nav() {
    if (this.node) return this; const n = this.w = Math.floor((this.half * 2) / NAV), r = BODY.r + .1, at = this.at = Array.from({ length: n * n }, () => []), node = []; 
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.nx(i), z = this.nx(j), near = this.around(x, z); if (this.lifts.some((l) => Math.hypot(l.x - x, l.z - z) < 1.5)) continue; const tops = [0, ...new Set(near.filter((b) => b[4] < 4 && !b.barrel && this.touches(b, x, z, .05)).map((b) => b[4]))].sort((a, b) => a - b);
      for (const y of tops) { if (tops.some((t) => t > y && t <= y + BODY.step)) continue; if (near.some((b) => b[4] > y + BODY.step && b[1] < y + BODY.h && this.touches(b, x, z, r))) continue; at[j * n + i].push(node.length); node.push({ i, j, x, z, y, go: [] }); }
    }
    const link = (drop) => { for (const a of node) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { if (!b && !c) continue; const I = a.i + c, J = a.j + b; if (I < 0 || J < 0 || I >= n || J >= n) continue; const flat = (i, j) => at[j * n + i].some((k) => Math.abs(node[k].y - a.y) <= BODY.step); for (const k of at[J * n + I]) { const d = a.y - node[k].y; if (!drop && Math.abs(d) <= BODY.step) { if (b && c && (!flat(a.i + c, a.j) || !flat(a.i, a.j + b))) continue; a.go.push([k, b && c ? 1.414 : 1]); } else if (drop && d > BODY.step && d <= DROP && !(b && c) && !at[J * n + I].some((o) => Math.abs(node[o].y - a.y) <= BODY.step) && node[k].part === a.part) a.go.push([k, 3]); } } }; link(false);
    // Keep only the largest piece you can walk all of, then allow hopping down from its edges
    let id = 0, big = 0, most = 0; node.forEach((a, s) => { if (a.part) return; id++; let c = 0; const todo = [s]; a.part = id; while (todo.length) { const k = todo.pop(); c++; for (const [o] of node[k].go) if (!node[o].part) { node[o].part = id; todo.push(o); } } if (c > most) { most = c; big = id; } });
    for (let k = 0; k < at.length; k++) at[k] = at[k].filter((o) => node[o].part === big); link(true); this.node = node; for (const a of node) a.go = a.go.filter(([k]) => node[k].part === big);
    this.open = []; this.high = []; for (const a of node) { if (a.part !== big || a.go.length < 8 || a.go.some(([k]) => Math.abs(node[k].y - a.y) > .01 || node[k].go.length < 8)) continue; (a.y < .05 ? this.open : a.y > 2 ? this.high : []).push([a.x, a.z, a.y]); }
    this.cost = new Float32Array(node.length); this.from = new Int32Array(node.length); this.mark = new Int32Array(node.length); this.turn = 0; return this;
  }
  nx(i) { return -this.half + (i + .5) * NAV; }
  /** The closest place to stand. */
  spot(x, z, y = 0) { const n = this.w, c = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + this.half) / NAV))), i = c(x), j = c(z); let best = -1, d = 1e9; for (let r = 0; r < 12; r++) { if (best >= 0 && r * r * NAV * NAV > d) break; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= n || J >= n) continue; for (const k of this.at[J * n + I]) { const o = this.node[k], h = o.y - y, q = (a * a + b * b) * NAV * NAV + h * h * (h > .6 ? 9 : 1); if (q < d) { d = q; best = k; } } } } return best; }
  /** Straight walk possible, starting from this height? */
  clear(ax, az, bx, bz, y = 0) { const d = Math.hypot(bx - ax, bz - az), k = Math.ceil(d / (NAV * .5)), n = this.w; let last = -1; for (let i = 0; i <= k; i++) { const t = k ? i / k : 0, x = Math.floor((ax + (bx - ax) * t + this.half) / NAV), z = Math.floor((az + (bz - az) * t + this.half) / NAV); if (x < 0 || z < 0 || x >= n || z >= n) return false; if (z * n + x === last) continue; last = z * n + x; const o = this.at[last].find((q) => Math.abs(this.node[q].y - y) <= BODY.step + .1); if (o === undefined) return false; y = this.node[o].y; } return true; }
  /** A* over the places to stand. Returns corner points [x, z, y], or null. */
  path(ax, az, bx, bz, ay = 0, by = 0) {
    const s = this.spot(ax, az, ay), g = this.spot(bx, bz, by); if (s < 0 || g < 0) return null; if (s === g) return [[bx, bz, by]];
    const { cost, from, mark, node } = this, turn = ++this.turn, G = node[g], heap = [], rank = []; const est = (k) => { const a = Math.abs(node[k].i - G.i), b = Math.abs(node[k].j - G.j); return Math.max(a, b) + .414 * Math.min(a, b); };
    const push = (k, f) => { let i = heap.length; heap.push(k); rank.push(f); while (i) { const p = (i - 1) >> 1; if (rank[p] <= f) break; heap[i] = heap[p]; rank[i] = rank[p]; i = p; } heap[i] = k; rank[i] = f; };
    const pop = () => { const top = heap[0], k = heap.pop(), f = rank.pop(), l = heap.length; if (l) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= l) break; if (c + 1 < l && rank[c + 1] < rank[c]) c++; if (rank[c] >= f) break; heap[i] = heap[c]; rank[i] = rank[c]; i = c; } heap[i] = k; rank[i] = f; } return top; };
    cost[s] = 0; from[s] = -1; mark[s] = turn; push(s, est(s)); let found = false, left = 12000;
    while (heap.length && left--) { const k = pop(); if (k === g) { found = true; break; } for (const [o, d] of node[k].go) { const c = cost[k] + d; if (mark[o] === turn && cost[o] <= c) continue; mark[o] = turn; cost[o] = c; from[o] = k; push(o, c + est(o)); } }
    if (!found) return null; const way = []; for (let k = g; k >= 0; k = from[k]) way.push([node[k].x, node[k].z, node[k].y]); way.reverse();
    const out = []; let i = 0; while (i < way.length - 1) { let j = Math.min(way.length - 1, i + 24); while (j > i + 1 && !(this.clear(way[i][0], way[i][1], way[j][0], way[j][1], way[i][2]) && Math.abs(way[j][2] - way[i][2]) < 3)) j--; out.push(way[j]); i = j; } return out;
  }
}
