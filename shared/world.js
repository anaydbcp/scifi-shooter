// The solid part of a map: what you bump into, what stops a bullet, and where a bot can go. There is no ground:
// wherever no box is underneath, you fall.
import { MAPS, RAIL, furnish } from './maps.js';
import { BODY, MOVE, launch } from './config.js';

const CELL = 3, NAV = .6, DROP = 9, NONE = -1e9, EASE = .06;   // how far a rail moves you at once: landing on one is no jolt
/** The ways from one place to stand to the next. */
export const GO = { walk: 0, drop: 1, jump: 2, dash: 3, pad: 4, high: 5 };

// Sixteen directions, and the eight neighbours of a cell
const ROUND = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]), ROUND8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** How far before the landing a jumping bot dashes. */
export const LUNGE = 4.7;

export class World {
  /** Launch pads say either how they throw you (vx, vy, vz) or where you should land (to: [x, z, y]). */
  constructor(index, map = MAPS[index], f = furnish(map)) {
    this.index = index; this.map = map; this.parts = f.parts; this.crates = f.crates; this.lifts = f.lifts.map((l) => (l.vy === undefined ? { ...l, ...launch([l.x, l.y, l.z], [l.to[0], l.to[2], l.to[1]]) } : l)); this.half = map.half; this.boxes = f.boxes;
    this.n = Math.ceil((map.half * 2 + 4) / CELL); this.low = -map.half - 2; this.grid = Array.from({ length: this.n * this.n }, () => []);
    for (const b of this.boxes) { const [x0, x1] = [this.cell(b[0] - .6), this.cell(b[3] + .6)], [z0, z1] = [this.cell(b[2] - .6), this.cell(b[5] + .6)]; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.grid[z * this.n + x].push(b); }
  }
  cell(v) { return Math.max(0, Math.min(this.n - 1, Math.floor((v - this.low) / CELL))); }
  around(x, z) { return this.grid[this.cell(z) * this.n + this.cell(x)]; }

  /** Move a standing body, sliding along walls and walking up small steps. Changes p in place. */
  move(p, dt, h = BODY.h) {
    const r = BODY.r, len = Math.hypot(p.vx, p.vz) * dt, parts = Math.max(1, Math.ceil(len / .25)), d = dt / parts;
    for (let i = 0; i < parts; i++) {
      p.x += p.vx * d; p.z += p.vz * d;
      for (let pass = 0; pass < 2; pass++) for (const b of this.around(p.x, p.z)) {
        const rail = b[6] === RAIL; if (b[4] <= p.y + BODY.step || b[1] >= p.y + h) continue;
        if (rail && (p.leapt || (p.x - (b[0] + b[3]) / 2) * b[7] + (p.z - (b[2] + b[5]) / 2) * b[8] < 0)) continue;   // a jump goes over rails, and whoever is on the brim can come in
        const cx = Math.max(b[0], Math.min(p.x, b[3])), cz = Math.max(b[2], Math.min(p.z, b[5])); let dx = p.x - cx, dz = p.z - cz; const q = dx * dx + dz * dz; if (q >= r * r) continue;
        if (q > 1e-9) { const l = Math.sqrt(q), k = (rail ? Math.min(EASE, r - l) : r - l) / l; p.x += dx * k; p.z += dz * k; dx /= l; dz /= l; }
        else { const o = [p.x - b[0], b[3] - p.x, p.z - b[2], b[5] - p.z], m = Math.min(...o), s = o.indexOf(m); dx = s === 0 ? -1 : s === 1 ? 1 : 0; dz = s === 2 ? -1 : s === 3 ? 1 : 0; p.x += dx * (m + r); p.z += dz * (m + r); }
        const into = p.vx * dx + p.vz * dz; if (into < 0) { p.vx -= dx * into; p.vz -= dz * into; }
      }
    }
    const e = this.half - r; p.x = Math.max(-e, Math.min(e, p.x)); p.z = Math.max(-e, Math.min(e, p.z));
    const was = p.y; p.y += p.vy * dt; const floor = this.floor(p.x, p.z, Math.max(was, p.y) + BODY.step, r * .8);
    if (p.vy > 0) { let roof = 1e9; for (const b of this.around(p.x, p.z)) if (b[6] !== RAIL && b[1] >= was + h - .05 && b[1] < roof && this.touches(b, p.x, p.z, r * .8)) roof = b[1]; if (p.y + h > roof) { p.y = Math.max(was, roof - h); p.vy = 0; } }
    if (p.y <= floor && p.vy <= 0) { p.y = floor; p.vy = 0; p.ground = true; }
    else if (p.ground && p.vy <= 0 && p.y - floor < BODY.step) { p.y = floor; p.vy = 0; }   // walking down a step
    else p.ground = false;
  }
  /** The height of an edge straight ahead that is too high to step on, at most reach above the feet, with room to stand on it. Or null. */
  ledge(p, dx, dz, reach) {
    const x = p.x + dx * (BODY.r + .3), z = p.z + dz * (BODY.r + .3), top = this.floor(x, z, p.y + reach, .12); if (top <= p.y + BODY.step || this.blocked(x, top, z, -.06, false)) return null;
    for (const b of this.around(p.x, p.z)) if (b[1] >= p.y + BODY.h - .05 && b[1] < top + BODY.h && this.touches(b, p.x, p.z, BODY.r * .8)) return null; return top;
  }
  /** Is there space to stand here? */
  roomy(p) { return !this.blocked(p.x, p.y, p.z, -.07); }
  touches(b, x, z, r) { const dx = x - Math.max(b[0], Math.min(x, b[3])), dz = z - Math.max(b[2], Math.min(z, b[5])); return dx * dx + dz * dz < r * r; }
  /** The highest floor here that is no higher than top, or far below everything when there is none. */
  floor(x, z, top, r = .3) { let y = NONE; for (const b of this.around(x, z)) if (b[6] !== RAIL && b[4] > y && b[4] <= top && this.touches(b, x, z, r)) y = b[4]; return y; }

  /** Distance along a ray to the first solid thing. hit gets { n }. */
  ray(ox, oy, oz, dx, dy, dz, far, hit = null, bullets = true) {
    let best = far; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9); if (hit) hit.n = null;
    for (const b of this.boxes) {
      if (bullets && b[6]) continue; let a = (b[0] - ox) * ix, c = (b[3] - ox) * ix; let lo = Math.min(a, c), hi = Math.max(a, c), axis = 0;
      a = (b[1] - oy) * iy; c = (b[4] - oy) * iy; let m = Math.min(a, c); if (m > lo) { lo = m; axis = 1; } hi = Math.min(hi, Math.max(a, c)); if (hi < lo || lo >= best) continue;
      a = (b[2] - oz) * iz; c = (b[5] - oz) * iz; m = Math.min(a, c); if (m > lo) { lo = m; axis = 2; } hi = Math.min(hi, Math.max(a, c)); if (hi < lo || lo >= best || lo < 0) continue;
      best = lo; if (hit) { hit.n = axis === 0 ? [-Math.sign(dx), 0, 0] : axis === 1 ? [0, -Math.sign(dy), 0] : [0, 0, -Math.sign(dz)]; }
    }
    return best;
  }
  sees(a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dy, dz) || 1e-6; return this.ray(a[0], a[1], a[2], dx / d, dy / d, dz / d, d) >= d - .02; }

  // ---- for bots: a fine grid with every place to stand, and the ways between them
  nav() {
    if (this.node) return this; const n = this.w = Math.floor((this.half * 2) / NAV), at = this.at = Array.from({ length: n * n }, () => []), node = this.node = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.nx(i), z = this.nx(j), near = this.around(x, z), tops = [...new Set(near.filter((b) => b[6] !== RAIL && this.touches(b, x, z, .05)).map((b) => b[4]))].sort((a, b) => a - b);
      for (const y of tops) { if (tops.some((t) => t > y && t <= y + BODY.step) || this.blocked(x, y, z, .1) || this.lifts.some((l) => Math.abs(l.y - y) < .5 && Math.hypot(l.x - x, l.z - z) < l.r + BODY.r)) continue; at[j * n + i].push(node.length); node.push({ i, j, x, z, y, go: [] }); }
    }
    const level = (i, j, y) => (i < 0 || j < 0 || i >= n || j >= n ? -1 : at[j * n + i].find((k) => Math.abs(node[k].y - y) <= BODY.step) ?? -1), firm = (o) => (o.firm ??= ROUND.every(([x, z]) => Math.abs(this.floor(o.x + x * .5, o.z + z * .5, o.y + BODY.step, .01) - o.y) <= BODY.step));
    // on foot, and stepping off an edge onto something below
    for (const a of node) for (const [c, b] of ROUND8) {
      const k = level(a.i + c, a.j + b, a.y); if (k >= 0) { if (!b || !c || (level(a.i + c, a.j, a.y) >= 0 && level(a.i, a.j + b, a.y) >= 0)) a.go.push([k, b && c ? 1.414 : 1, GO.walk]); continue; }
      a.rim = true; if (b && c) continue;
      for (let r = 1; r < 4; r++) { const I = a.i + c * r, J = a.j + b * r; if (I < 0 || J < 0 || I >= n || J >= n || this.blocked(this.nx(I), a.y, this.nx(J), 0) || level(I, J, a.y) >= 0) break; const d = at[J * n + I].filter((o) => node[o].y < a.y).pop(); if (d === undefined) continue; if (a.y - node[d].y <= DROP && firm(node[d])) a.go.push([d, 2 + r, GO.drop]); break; }
    }
    // through the air, from the rims
    for (const a of node) if (a.rim && (a.i + a.j) % 2 === 0) for (const [c, b] of ROUND) {
      if (level(Math.round(a.i + c), Math.round(a.j + b), a.y) >= 0) continue; let done = 0, low = 0;   // the floor below does not end the search: there may be a roof on the far side
      for (let r = 2; r < 17 && !done; r++) { const I = Math.round(a.i + c * r), J = Math.round(a.j + b * r); if (I < 0 || J < 0 || I >= n || J >= n) break; for (const k of at[J * n + I]) { const o = node[k], up = o.y - a.y, d = Math.hypot(o.x - a.x, o.z - a.z); if (up > 2.45 || up < -DROP || (low && up < -1.5) || !firm(o)) continue; const how = up < 1.25 && d < 5.6 && this.flight(a, o, GO.jump) ? GO.jump : d < 7.6 && this.flight(a, o, GO.high) ? GO.high : d > 4.2 && up < 1.05 && this.flight(a, o, GO.dash) ? GO.dash : 0; if (how) { a.go.push([k, d / NAV + (how === GO.dash ? 7 : how === GO.high ? 5 : 3), how]); if (up < -1.5) low = 1; else done = 1; } } }
    }
    for (const l of this.lifts) { const k = this.thrown(l); if (k < 0) continue; const o = node[k], d = Math.hypot(o.x - l.x, o.z - l.z) / NAV; for (const a of node) if (Math.abs(a.y - l.y) <= BODY.step && Math.hypot(a.x - l.x, a.z - l.z) < l.r + 1.2) a.go.push([k, d + 4, GO.pad, l]); }
    // Keep what you can both get to and get back from, starting with the largest floor
    const flood = (from, next, mark) => { const todo = [from]; let c = 0; mark[from] = 1; while (todo.length) { const k = todo.pop(); c++; for (const o of next(k)) if (!mark[o]) { mark[o] = 1; todo.push(o); } } return c; }; const seen = new Uint8Array(node.length); let big = 0, most = 0; node.forEach((a, s) => { if (seen[s]) return; const c = flood(s, (k) => node[k].go.filter((g) => g[2] === GO.walk).map((g) => g[0]), seen); if (c > most) { most = c; big = s; } });
    const back = node.map(() => []), to = new Uint8Array(node.length), fro = new Uint8Array(node.length); node.forEach((a, k) => a.go.forEach((g) => back[g[0]].push(k))); if (node.length) { flood(big, (k) => node[k].go.map((g) => g[0]), to); flood(big, (k) => back[k], fro); } const good = (k) => to[k] && fro[k];
    this.lost = node.filter((a, k) => !good(k)).map((a) => [a.x, a.z, a.y]); for (let k = 0; k < at.length; k++) at[k] = at[k].filter(good); for (const a of node) a.go = a.go.filter((g) => good(g[0]));
    this.open = node.filter((a, k) => good(k) && ROUND.every(([x, z]) => [.6, 1.2].every((r) => this.floor(a.x + x * r, a.z + z * r, a.y + BODY.step, .01) === a.y)) && !this.blocked(a.x, a.y, a.z, .3)).map((a) => [a.x, a.z, a.y]);
    this.cost = new Float32Array(node.length); this.from = new Int32Array(node.length); this.mark = new Int32Array(node.length); this.turn = 0; return this;
  }
  /** Would a body with its feet at this height stick into something? Somebody who jumped need not count rails. */
  blocked(x, y, z, more = 0, rails = true) { for (const b of this.around(x, z)) if ((rails || b[6] !== RAIL) && b[4] > y + BODY.step && b[1] < y + BODY.h && this.touches(b, x, z, BODY.r + more)) return true; return false; }
  /** Does a running jump from a end on o's floor? With a dash or a second jump at its highest point, or without. Leaves room for a clumsy start. */
  flight(a, o, how) {
    const dash = how === GO.dash; let twice = how === GO.high; const d = Math.hypot(o.x - a.x, o.z - a.z), dx = (o.x - a.x) / d, dz = (o.z - a.z) / d, dt = 1 / 30; let s = -.35, y = a.y, was = y, v = MOVE.jump, left = 0, used = !dash; const hold = dash ? Math.max(0, d - LUNGE) : d;
    for (let i = 0; i < 90; i++) {
      if (twice && v <= 0) { twice = false; v = MOVE.again; }
      if (!used && v <= 0) { used = true; left = MOVE.dashTime; } const go = left > 0 ? MOVE.dash * Math.min(dt, left) : Math.min(MOVE.run * dt, Math.max(0, (used ? d : hold) - s)); if (left > 0) left -= dt; else { v -= (v > 0 ? MOVE.gravity : MOVE.fall) * dt; was = y; y += v * dt; }
      const n = Math.ceil(go / .25) || 1; for (let k = 0; k < n; k++) { const q = s + go / n; if (this.blocked(a.x + dx * q, y, a.z + dz * q, .04, false)) { if (used && dash) return false; break; } s = q; }
      if (v <= 0 && left <= 0 && !twice) { const f = this.floor(a.x + dx * s, a.z + dz * s, Math.max(was, y + BODY.step * .6), BODY.r * .6); if (y <= f) { if (Math.abs(f - o.y) > BODY.step) return false; for (let q = s; q < d; q += .3) if (Math.abs(this.floor(a.x + dx * q, a.z + dz * q, f + BODY.step, BODY.r * .6) - f) > BODY.step || this.blocked(a.x + dx * q, f, a.z + dz * q, .02)) return false; return true; } }
      if (y < o.y - 1 && v <= 0 && !twice) return false;
    }
    return false;
  }
  /** Where a launch pad puts you down, as a place to stand, or -1. */
  thrown(l) { let { x, y, z } = l, v = l.vy; const dt = 1 / 60; for (let i = 0; i < 400; i++) { v -= (v > 0 ? MOVE.gravity : MOVE.fall) * dt; x += l.vx * dt; z += l.vz * dt; const was = y; y += v * dt; if (v > 0) continue; const f = this.floor(x, z, Math.max(was, y) + .1, BODY.r * .8); if (y <= f) { const k = this.spot(x, z, f); return k >= 0 && Math.abs(this.node[k].y - f) <= BODY.step && Math.hypot(this.node[k].x - x, this.node[k].z - z) < 1.5 ? k : -1; } } return -1; }
  nx(i) { return -this.half + (i + .5) * NAV; }
  /** The closest place to stand. */
  spot(x, z, y = 0) { const n = this.w, c = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + this.half) / NAV))), i = c(x), j = c(z); let best = -1, d = 1e9; for (let r = 0; r < 12; r++) { if (best >= 0 && r * r * NAV * NAV > d) break; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= n || J >= n) continue; for (const k of this.at[J * n + I]) { const o = this.node[k], h = o.y - y, q = (a * a + b * b) * NAV * NAV + h * h * (h > .6 ? 9 : 1); if (q < d) { d = q; best = k; } } } } return best; }
  /** Straight walk possible, starting from this height? */
  clear(ax, az, bx, bz, y = 0) {
    const d = Math.hypot(bx - ax, bz - az), k = Math.ceil(d / (NAV * .5)), n = this.w; let last = -1;
    for (let i = 0; i <= k; i++) { const t = k ? i / k : 0, X = ax + (bx - ax) * t, Z = az + (bz - az) * t, x = Math.floor((X + this.half) / NAV), z = Math.floor((Z + this.half) / NAV); if (x < 0 || z < 0 || x >= n || z >= n) return false; if (z * n + x !== last) { last = z * n + x; const o = this.at[last].find((q) => Math.abs(this.node[q].y - y) <= BODY.step + .1); if (o === undefined) return false; y = this.node[o].y; } if (i && this.floor(X, Z, y + BODY.step, .05) < y - BODY.step) return false; }
    return true;
  }
  /** A* over the places to stand. Returns corner points [x, z, y, how to get there (GO), launch pad], or null. */
  path(ax, az, bx, bz, ay = 0, by = 0) {
    const s = this.spot(ax, az, ay), g = this.spot(bx, bz, by); if (s < 0 || g < 0) return null; if (s === g) return [[bx, bz, by, GO.walk]];
    const { cost, from, mark, node } = this, turn = ++this.turn, way = {}, pad = {}, G = node[g], heap = [], rank = []; const est = (k) => { const a = Math.abs(node[k].i - G.i), b = Math.abs(node[k].j - G.j); return Math.max(a, b) + .414 * Math.min(a, b); };
    const push = (k, f) => { let i = heap.length; heap.push(k); rank.push(f); while (i) { const p = (i - 1) >> 1; if (rank[p] <= f) break; heap[i] = heap[p]; rank[i] = rank[p]; i = p; } heap[i] = k; rank[i] = f; };
    const pop = () => { const top = heap[0], k = heap.pop(), f = rank.pop(), l = heap.length; if (l) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= l) break; if (c + 1 < l && rank[c + 1] < rank[c]) c++; if (rank[c] >= f) break; heap[i] = heap[c]; rank[i] = rank[c]; i = c; } heap[i] = k; rank[i] = f; } return top; };
    cost[s] = 0; from[s] = -1; mark[s] = turn; push(s, est(s)); let found = false, left = 12000;
    while (heap.length && left--) { const k = pop(); if (k === g) { found = true; break; } for (const [o, d, h, l] of node[k].go) { const c = cost[k] + d; if (mark[o] === turn && cost[o] <= c) continue; mark[o] = turn; cost[o] = c; from[o] = k; way[o] = h; pad[o] = l; push(o, c + est(o)); } }
    if (!found) return null; const line = []; for (let k = g; k >= 0; k = from[k]) line.push([node[k].x, node[k].z, node[k].y, k === s ? GO.walk : way[k], pad[k]]); line.reverse();
    // Walk straight where that is possible; leave every jump as it is
    const out = line[1]?.[3] ? [line[0]] : []; let i = 0; while (i < line.length - 1) { let j = i + 1; if (line[j][3] === GO.walk) { let m = j; while (m < line.length - 1 && m < i + 24 && line[m + 1][3] === GO.walk) m++; while (m > j && !this.clear(line[i][0], line[i][1], line[m][0], line[m][1], line[i][2])) m--; j = m; } out.push(line[j]); i = j; } return out;
  }
}
