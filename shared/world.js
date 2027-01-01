// The solid part of a map: what you bump into, what stops a bullet, and where a bot can walk.
import { COLLIDERS } from './colliders.js';
import { MAPS, furnish, shape, place } from './maps.js';
import { BODY } from './config.js';

const CELL = 3, NAV = .7;

export class World {
  constructor(index) {
    this.index = index; const map = this.map = MAPS[index], { props, pads } = furnish(map); this.props = props; this.pads = pads; this.half = map.half;
    this.boxes = []; this.barrels = [];
    for (const p of props) { if (p.bang) { this.barrels.push({ id: this.barrels.length, m: p.m, x: p.x, y: p.y, z: p.z, r: .42, h: p.m === 'GasTank' ? 1.39 : 1.02, up: true }); continue; } for (const b of shape(p.m, COLLIDERS)) this.boxes.push(place(b, p)); }
    const e = map.half, t = 2; for (const b of [[-e - t, 0, -e - t, e + t, 40, -e], [-e - t, 0, e, e + t, 40, e + t], [-e - t, 0, -e, -e, 40, e], [e, 0, -e, e + t, 40, e]]) this.boxes.push([...b, 1]);
    // Barrels are boxes too, switched off while they are gone
    for (const b of this.barrels) { b.box = [b.x - .36, b.y, b.z - .36, b.x + .36, b.y + b.h, b.z + .36, 0]; b.box.barrel = b; this.boxes.push(b.box); }
    this.n = Math.ceil((e * 2 + 4) / CELL); this.low = -e - 2; this.grid = Array.from({ length: this.n * this.n }, () => []);
    this.boxes.forEach((b) => { const [x0, x1] = [this.cell(b[0] - .6), this.cell(b[3] + .6)], [z0, z1] = [this.cell(b[2] - .6), this.cell(b[5] + .6)]; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.grid[z * this.n + x].push(b); });
  }
  cell(v) { return Math.max(0, Math.min(this.n - 1, Math.floor((v - this.low) / CELL))); }
  around(x, z) { return this.grid[this.cell(z) * this.n + this.cell(x)]; }
  on(b) { return !b.barrel || b.barrel.up; }

  /** Move a standing body, sliding along walls and walking up small steps. Changes p in place. */
  move(p, dt, scale = 1) {
    const r = BODY.r * scale, h = BODY.h * scale, len = Math.hypot(p.vx, p.vz) * dt, parts = Math.max(1, Math.ceil(len / .25)), d = dt / parts;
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

  // ---- walking for bots: a fine grid on the ground
  nav() {
    if (this.free) return this; const n = this.w = Math.floor((this.half * 2) / NAV), free = this.free = new Uint8Array(n * n), r = BODY.r + .12;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = this.nx(i), z = this.nx(j); let ok = Math.abs(x) < this.half - .7 && Math.abs(z) < this.half - .7; if (ok) for (const b of this.around(x, z)) if (b[4] > BODY.step && b[1] < BODY.h && this.touches(b, x, z, r)) { ok = false; break; } free[j * n + i] = ok ? 1 : 0; }
    // Keep only the largest connected piece
    const part = new Int32Array(n * n); let id = 0, big = 0, most = 0; for (let s = 0; s < n * n; s++) { if (!free[s] || part[s]) continue; id++; let c = 0; const todo = [s]; part[s] = id; while (todo.length) { const k = todo.pop(); c++; for (const o of [k - 1, k + 1, k - n, k + n]) if (o >= 0 && o < n * n && free[o] && !part[o]) { part[o] = id; todo.push(o); } } if (c > most) { most = c; big = id; } }
    for (let s = 0; s < n * n; s++) if (part[s] !== big) free[s] = 0;
    this.open = []; for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { let c = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) c += free[(j + b) * n + i + a]; if (c === 25) this.open.push([this.nx(i), this.nx(j)]); }
    this.cost = new Float32Array(n * n); this.from = new Int32Array(n * n); this.mark = new Int32Array(n * n); this.turn = 0; return this;
  }
  nx(i) { return -this.half + (i + .5) * NAV; }
  spot(x, z) { const n = this.w, c = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + this.half) / NAV))), i = c(x), j = c(z); if (this.free[j * n + i]) return j * n + i; for (let r = 1; r < 14; r++) { let best = -1, d = 1e9; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= n || J >= n || !this.free[J * n + I]) continue; const q = a * a + b * b; if (q < d) { d = q; best = J * n + I; } } if (best >= 0) return best; } return -1; }
  /** Straight walk possible? */
  clear(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), k = Math.ceil(d / (NAV * .5)); for (let i = 0; i <= k; i++) { const t = k ? i / k : 0, x = Math.floor((ax + (bx - ax) * t + this.half) / NAV), z = Math.floor((az + (bz - az) * t + this.half) / NAV); if (x < 0 || z < 0 || x >= this.w || z >= this.w || !this.free[z * this.w + x]) return false; } return true; }
  /** A* over the grid. Returns corner points, or null. */
  path(ax, az, bx, bz) {
    const n = this.w, s = this.spot(ax, az), g = this.spot(bx, bz); if (s < 0 || g < 0) return null; if (s === g) return [[bx, bz]];
    const { cost, from, mark } = this, turn = ++this.turn, gx = g % n, gz = (g / n) | 0, heap = [], rank = []; const est = (k) => { const a = Math.abs(k % n - gx), b = Math.abs(((k / n) | 0) - gz); return Math.max(a, b) + .414 * Math.min(a, b); };
    const push = (k, f) => { let i = heap.length; heap.push(k); rank.push(f); while (i) { const p = (i - 1) >> 1; if (rank[p] <= f) break; heap[i] = heap[p]; rank[i] = rank[p]; i = p; } heap[i] = k; rank[i] = f; };
    const pop = () => { const top = heap[0], k = heap.pop(), f = rank.pop(), l = heap.length; if (l) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= l) break; if (c + 1 < l && rank[c + 1] < rank[c]) c++; if (rank[c] >= f) break; heap[i] = heap[c]; rank[i] = rank[c]; i = c; } heap[i] = k; rank[i] = f; } return top; };
    cost[s] = 0; from[s] = -1; mark[s] = turn; push(s, est(s)); let found = false, left = 9000;
    while (heap.length && left--) {
      const k = pop(); if (k === g) { found = true; break; } const x = k % n, z = (k / n) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const X = x + a, Z = z + b; if (X < 0 || Z < 0 || X >= n || Z >= n) continue; const o = Z * n + X; if (!this.free[o] || (a && b && (!this.free[z * n + X] || !this.free[Z * n + x]))) continue; const c = cost[k] + (a && b ? 1.414 : 1); if (mark[o] === turn && cost[o] <= c) continue; mark[o] = turn; cost[o] = c; from[o] = k; push(o, c + est(o)); }
    }
    if (!found) return null; const cells = []; for (let k = g; k >= 0; k = from[k]) cells.push([this.nx(k % n), this.nx((k / n) | 0)]); cells.reverse();
    const out = []; let i = 0; while (i < cells.length - 1) { let j = Math.min(cells.length - 1, i + 24); while (j > i + 1 && !this.clear(...cells[i], ...cells[j])) j--; out.push(cells[j]); i = j; } return out;
  }
}
