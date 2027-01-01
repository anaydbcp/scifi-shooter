// The rules. A room on the server owns one Game, and so does the browser when you play offline.
import { STEP, WEAPONS, W, B, F, BODY, MODES, TEAMS, GRENADE, SHELLS, BARREL, HEADSHOT, HIGHEST_REWIND, OVER_TIME, SAFE_TIME, REGEN, BOT_NAMES, COLORS } from './config.js';
import { MAPS } from './maps.js';
import { World } from './world.js';
import { fresh, copy, step, gun, eye, tall, stray, strike, dice, facing } from './fighter.js';
import { Brain } from './bots.js';

const r2 = (v) => Math.round(v * 100) / 100;
const PAD = { health: { back: 16 }, nade: { back: 18 } };
export class Game {
  constructor({ mode = 'ffa', map = 0, online = false, skill = 'normal', rnd = Math.random } = {}) { this.mode = MODES[mode]; this.online = online; this.skill = skill; this.rnd = rnd; this.now = 0; this.fighters = new Map(); this.nextId = 1; this.events = []; this.shells = []; this.nextShell = 1; this.names = [...BOT_NAMES].sort(() => rnd() - .5); this.start(map); }

  // ---- matches
  start(map) {
    this.world = new World(map % MAPS.length); this.world.nav(); this.map = this.world.index; this.pads = this.world.pads.map((p) => ({ ...p, up: true, at: 0 })); this.shells = []; this.phase = 'play'; this.until = this.mode.time ? this.now + this.mode.time * 1000 : 0; this.teams = [0, 0]; this.best = null; this.events.push(['map', this.map]);
    for (const e of this.fighters.values()) { e.kills = e.deaths = e.score = e.streak = 0; e.alive = false; } this.balance(); for (const e of this.fighters.values()) this.spawn(e);
    this.roster = this.fresh = true;
  }
  bots() { return [...this.fighters.values()].filter((e) => e.bot); }
  humans() { return [...this.fighters.values()].filter((e) => e.human); }
  foes(a, b) { return this.mode.id === 'ffa' ? a !== b : a.team !== b.team; }

  join({ name = 'Player' } = {}) {
    let team = 0; if (this.mode.id === 'tdm') { const c = [0, 0]; for (const e of this.humans()) c[e.team]++; team = c[0] === c[1] ? (this.teams[0] <= this.teams[1] ? 0 : 1) : c[0] < c[1] ? 0 : 1; }
    const e = this.add({ name, color: this.paint(), team, human: true }); const practice = this.bots().length > 0; this.balance(); this.spawn(e); if (practice && !this.bots().length) this.again(); return e;
  }
  /** The last bot has made way: from here on it is people only, so everybody starts level. */
  again() { this.phase = 'play'; this.until = this.now + this.mode.time * 1000; this.teams = [0, 0]; this.best = null; this.shells = []; for (const e of this.fighters.values()) { e.kills = e.deaths = e.score = e.streak = 0; this.spawn(e); } this.fresh = true; this.events.push(['people']); }
  leave(id) { const e = this.fighters.get(id); if (!e) return; this.fighters.delete(id); this.roster = true; if (this.mode.id === 'tdm') this.level(); this.balance(); }
  /** People have left one side short: move the newest of the bigger side over. */
  level() { for (;;) { const side = [0, 1].map((t) => this.humans().filter((e) => e.team === t)), big = side[0].length > side[1].length ? 0 : 1; if (side[big].length - side[1 - big].length < 2) return; const e = side[big].at(-1); e.team = 1 - big; this.spawn(e); this.roster = true; this.events.push(['swap', e.id]); } }
  add(o) { const e = { id: this.nextId++, kills: 0, deaths: 0, score: 0, streak: 0, hp: 100, max: 100, alive: false, back: 0, safe: 0, hurtAt: -1e9, hist: [], budget: 30, heard: this.now, team: 0, color: 0, ...o, p: fresh() }; this.fighters.set(e.id, e); this.roster = true; return e; }
  /** The colour fewest people wear. */
  paint() { const worn = COLORS.map(() => 0); for (const e of this.fighters.values()) worn[e.color]++; return worn.indexOf(Math.min(...worn)); }
  bot(team) { const R = this.rnd, used = new Set([...this.fighters.values()].map((e) => e.name)), name = this.names.find((n) => !used.has(n)) || `Bot ${this.nextId}`; const e = this.add({ name, team, bot: true, color: this.paint(), brain: new Brain(this.skill, R) }); this.spawn(e); return e; }
  /** Bots make up the numbers. Online they only keep you company until a second person arrives. */
  balance() {
    if (this.online && this.humans().length > 1) { for (const e of this.bots()) { this.fighters.delete(e.id); this.roster = true; } return; } const teams = this.mode.id === 'tdm' ? 2 : 1, each = this.mode.fill / teams;
    for (let t = 0; t < teams; t++) { const all = [...this.fighters.values()].filter((e) => e.team === t), bots = all.filter((e) => e.bot).sort((a, b) => a.score - b.score); let over = all.length - each; while (over > 0 && bots.length) { this.fighters.delete(bots.shift().id); over--; this.roster = true; } while (over < 0) { this.bot(t); over++; } }
  }

  spawn(e) {
    const w = this.world, R = this.rnd; let best = w.open[0], most = -1e9; const others = [...this.fighters.values()].filter((o) => o !== e && o.alive && this.foes(e, o)), pals = this.mode.id === 'ffa' ? [] : [...this.fighters.values()].filter((o) => o !== e && o.alive && !this.foes(e, o));
    for (let i = 0; i < 26; i++) { const c = w.open[(R() * w.open.length) | 0]; let d = 45; for (const o of others) { let q = Math.hypot(o.p.x - c[0], o.p.z - c[1]); if (q < 32 && i < 20 && w.sees([c[0], 1.4, c[1]], [o.p.x, o.p.y + 1.4, o.p.z])) q -= 14; d = Math.min(d, q); } if (this.mode.id === 'tdm') d += (e.team ? 1 : -1) * c[1] * .35; if (pals.length) d -= Math.min(40, Math.min(...pals.map((o) => Math.hypot(o.p.x - c[0], o.p.z - c[1])))) * .3; if (Math.hypot(...c) < 8) d -= 10; if (d > most) { most = d; best = c; } }
    const seq = e.p.seq; e.p = fresh(); e.p.seq = seq; e.p.x = best[0]; e.p.z = best[1]; e.p.yaw = Math.atan2(-best[0], -best[1]);
    e.alive = true; e.hp = e.max; e.safe = this.now + SAFE_TIME * 1000; e.hist = []; e.hurtAt = -1e9; e.by = new Map(); e.brain?.reset(); this.events.push(['spawn', e.id, r2(e.p.x), r2(e.p.y), r2(e.p.z), r2(e.p.yaw)]);
  }

  // ---- commands from a person
  input(id, list, seen) {
    const e = this.fighters.get(id); if (!e?.human || !Array.isArray(list)) return; e.heard = this.now; const at = Math.max(this.now - HIGHEST_REWIND, Math.min(this.now, +seen || this.now));
    for (const c of list.slice(0, 12)) {
      if (!Array.isArray(c) || c.length < 7 || !c.every(Number.isFinite)) continue; const [s, x, z, yaw, pitch, b, w] = c; if (s <= e.p.seq || s > e.p.seq + 100000) continue; if (!e.alive || this.phase === 'over') { e.p.seq = s; continue; } if (e.budget < 1) continue; e.budget--;
      this.run(e, { s: s | 0, x, z, yaw, pitch, b: b | 0, w: w | 0 }, at);
    }
  }
  run(e, cmd, at) { e.cmd = cmd; if (cmd.b & (B.fire | B.nade) && e.safe > this.now) e.safe = Math.min(e.safe, this.now + 100); step(e.p, cmd, this.world, (what, data) => { if (e.alive) this.did(e, what, data, at); }); }

  did(e, what, data, at) {
    const p = e.p; if (what === 'fire') {
      const g = WEAPONS[data.w], rnd = dice(e.id, p.seq), from = eye(p), d = facing(p.yaw, p.pitch);
      e.shot = this.now;
      const v = stray(d, data.wide, rnd), h = this.cast(e, from, v, 220, at), end = v.map((q, k) => from[k] + q * h.t); this.events.push(['f', e.id, data.w, end.map(r2)]);
      if (h.who) { const fall = h.t <= g.near ? 1 : h.t >= g.far ? g.least : 1 - (1 - g.least) * (h.t - g.near) / (g.far - g.near); this.hurt(h.who, g.dmg * fall * (h.head ? HEADSHOT : 1), e, data.w, h.head, end); } else if (h.barrel) this.dent(h.barrel, g.dmg, e);
    } else if (what === 'nade') { const v = facing(p.yaw, Math.min(1.3, p.pitch + .12)), from = eye(p); this.launch(e, [from[0] + v[0] * .6, from[1] + .1, from[2] + v[2] * .6], [v[0] * GRENADE.speed + p.vx * .5, v[1] * GRENADE.speed + 1.5, v[2] * GRENADE.speed + p.vz * .5]); }
  }
  /** Where somebody was at an earlier moment. */
  back(o, at) { const h = o.hist; for (let i = h.length - 1; i > 0; i--) if (h[i - 1][0] <= at) { const a = h[i - 1], b = h[i], k = Math.max(0, Math.min(1, (at - a[0]) / (b[0] - a[0] || 1))); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, a[4] + (b[4] - a[4]) * k]; } return h.length && h[0][0] > at ? h[0].slice(1) : [o.p.x, o.p.y, o.p.z, o.p.duck]; }
  cast(e, o, d, far, at) { const hit = {}, t = this.world.ray(...o, ...d, far, hit); const res = { t, who: null, head: false, barrel: hit.barrel }, out = {}; for (const q of this.fighters.values()) { if (q === e || !q.alive || !this.foes(e, q)) continue; const s = strike(o, d, ...(e.human ? this.back(q, at) : [q.p.x, q.p.y, q.p.z, q.p.duck]), out); if (s >= 0 && s < res.t) { res.t = s; res.who = q; res.head = out.head; res.barrel = null; } } return res; }

  // ---- harm
  hurt(o, dmg, by, w, head = false, at = null) {
    if (!o.alive || this.phase === 'over' || o.safe > this.now) return; if (by?.bot) dmg *= by.brain.s.hurt; dmg = Math.max(1, Math.round(dmg)); const real = Math.min(o.hp, dmg); o.hp -= dmg; o.hurtAt = this.now; if (by && by !== o) { o.by.set(by.id, (o.by.get(by.id) || 0) + real); if (o.brain && !o.brain.visible && this.fighters.has(by.id)) { o.brain.last = [by.p.x, by.p.z]; o.brain.plan = Math.min(o.brain.plan, .1); } }
    const c = at || [o.p.x, o.p.y + 1, o.p.z]; this.events.push(['hurt', o.id, by?.id || 0, dmg, head ? 1 : 0, r2(c[0]), r2(c[1]), r2(c[2])]); if (o.hp <= 0) this.kill(o, by, w, head);
  }
  kill(o, by, w, head) {
    o.hp = 0; o.alive = false; o.deaths++; o.streak = 0; o.back = this.now + this.mode.respawn * 1000; o.p.vx = o.p.vz = 0; this.fresh = true; const good = by && by !== o && this.foes(by, o);
    if (good) { by.kills++; by.streak++; by.score += 100 + (head ? 25 : 0); if (this.mode.id === 'tdm') this.teams[by.team]++; } else if (this.mode.id === 'ffa' && by === o) o.kills = Math.max(0, o.kills - 1);
    for (const [id, d] of o.by || []) { const a = this.fighters.get(id); if (a && a !== by && a !== o && d >= 30) a.score += 40; }
    this.events.push(['kill', o.id, by?.id || 0, w, head ? 1 : 0, by?.streak || 0]);
    if (this.mode.id === 'ffa' && good && by.kills >= this.mode.goal) this.finish(); if (this.mode.id === 'tdm' && good && this.teams[by.team] >= this.mode.goal) this.finish();
  }
  launch(e, pos, v) { const s = { id: this.nextShell++, kind: 'grenade', by: e.id, e, x: pos[0], y: pos[1], z: pos[2], vx: v[0], vy: v[1], vz: v[2], left: GRENADE.fuse }; this.shells.push(s); this.events.push(['shell', s.id, e.id, ...pos.map(r2), ...v.map(r2)]); }
  boom(x, y, z, radius, dmg, by, w, id = 0) {
    this.events.push(['boom', id, r2(x), r2(y), r2(z), radius]); const c = [x, y + .15, z];
    for (const o of [...this.fighters.values()]) {
      if (!o.alive || (by && o !== by && !this.foes(by, o))) continue; const mid = [o.p.x, o.p.y + tall(o.p, 'top') * .75, o.p.z], v = mid.map((q, i) => q - c[i]), d = Math.max(0, Math.hypot(...v) - .5); if (d > radius || !(this.world.sees(c, mid) || this.world.sees(c, [o.p.x, o.p.y + tall(o.p, 'head'), o.p.z]))) continue;
      const k = 1 - .75 * d / radius, l = Math.hypot(...v) || 1, push = 9 * k; if (o.safe <= this.now) { o.p.vx += v[0] / l * push; o.p.vz += v[2] / l * push; o.p.vy = Math.max(o.p.vy, 3 + 4 * k); o.p.ground = false; } this.hurt(o, dmg * k * (o === by ? .5 : 1), by, w, false, mid);
    }
    for (const b of this.world.barrels) if (b.up && Math.hypot(b.x - x, b.y + .5 - y, b.z - z) < radius * .8) { b.fuse ??= this.now + 140; b.by ||= by; }
  }
  dent(b, dmg, by) { b.hp = (b.hp ?? BARREL.hp) - dmg; b.by = by; if (b.hp <= 0) b.fuse ??= this.now; }

  // ---- time
  tick(ms) {
    this.now += ms; const dt = ms / 1000, t = this.now;
    for (const e of [...this.fighters.values()]) {
      if (e.human) { e.budget = Math.min(36, e.budget + dt * 63); if (e.alive && this.phase !== 'over' && t - e.heard > 350) for (let i = 0; i < 3 && e.budget >= 1; i++) { e.budget--; const held = e.p.seq; this.run(e, { s: held, x: 0, z: 0, yaw: e.p.yaw, pitch: e.p.pitch, b: 0, w: -1 }, t); } }
      else if (e.alive && this.phase !== 'over') { const c = e.brain.think(e, this, dt); for (let i = 0; i < Math.round(dt / STEP) && e.alive; i++) this.run(e, { ...c, s: e.p.seq + 1, w: i ? -1 : c.w, b: i && c.b & B.jump ? c.b & ~B.jump : c.b }, t); }
      if (!e.alive) { if (this.phase !== 'over' && t >= e.back) this.spawn(e); continue; }
      e.hist.push([t, e.p.x, e.p.y, e.p.z, e.p.duck]); if (e.hist.length > 14) e.hist.shift(); if (e.hp < e.max && t - e.hurtAt > REGEN.wait * 1000) e.hp = Math.min(e.max, e.hp + REGEN.rate * dt);
      this.pick(e);
    }
    for (let i = this.shells.length - 1; i >= 0; i--) { const s = this.shells[i]; let burst = false; for (let k = 0; k < 3 && !burst; k++) { fly(s, dt / 3, this.world); burst = (s.left -= dt / 3) <= 0; } if (burst) { this.shells.splice(i, 1); this.boom(s.x, s.y, s.z, GRENADE.radius, GRENADE.dmg, s.e, -1, s.id); } }
    for (const b of this.world.barrels) { if (b.up && b.fuse <= t) { b.up = false; b.at = t + BARREL.back * 1000; b.fuse = undefined; b.hp = BARREL.hp; const by = b.by; b.by = null; this.events.push(['barrel', b.id, 0]); this.boom(b.x, b.y + .6, b.z, BARREL.radius, BARREL.dmg, by && this.fighters.has(by.id) ? by : null, -2); } else if (!b.up && t > b.at && ![...this.fighters.values()].some((e) => e.alive && Math.hypot(e.p.x - b.x, e.p.z - b.z) < 1.5)) { b.up = true; this.events.push(['barrel', b.id, 1]); } }
    this.pads.forEach((q, i) => { if (!q.up && t > q.at) { q.up = true; this.events.push(['pad', i, 1]); } });
    this.referee();
    if (this.fresh || t - (this.told || 0) > 5000) { this.told = t; this.fresh = false; this.events.push(['board', this.board()]); } if (this.roster) { this.roster = false; this.events.push(['who', this.who()]); }
  }
  pick(e) {
    const p = e.p; this.pads.forEach((q, i) => { if (!q.up || Math.hypot(q.x - p.x, q.z - p.z) > 1.15 || Math.abs(q.y - p.y) > 1.3) return;
      if (q.kind === 'health') { if (e.hp >= e.max) return; e.hp = Math.min(e.max, e.hp + 50); } else { if (p.nades >= GRENADE.max) return; p.nades = GRENADE.max; }
      q.up = false; q.at = this.now + PAD[q.kind].back * 1000; this.events.push(['pad', i, 0], ['got', e.id, q.kind]); });
  }
  referee() {
    const t = this.now; if (this.phase === 'over') { if (t >= this.until) this.start(this.map + 1); return; } if (t >= this.until) this.finish(); }
  finish() {
    this.phase = 'over'; this.until = this.now + OVER_TIME * 1000; this.shells = []; const top = this.ranked()[0]; if (this.mode.id === 'tdm') this.best = this.teams[0] === this.teams[1] ? -1 : this.teams[0] > this.teams[1] ? 0 : 1; else this.best = top?.id || 0; this.fresh = true;
  }
  ranked() { return [...this.fighters.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || b.score - a.score); }

  // ---- telling
  who() { return [...this.fighters.values()].map((e) => [e.id, e.name, e.team, e.color, e.max, e.bot ? 1 : 0]); }
  board() { return { phase: this.phase, until: this.until, teams: this.teams, best: this.best, rows: this.ranked().map((e) => [e.id, e.kills, e.deaths, e.score]) }; }
  rows() { const t = this.now; return [...this.fighters.values()].map((e) => { const p = e.p; return [e.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw % (Math.PI * 2)), r2(p.pitch), Math.ceil(e.hp), p.guns[p.slot], (e.alive ? F.alive : 0) | (p.ground ? F.ground : 0) | (t - (e.shot ?? -1e9) < 180 ? F.fire : 0) | (p.load > 0 ? F.reload : 0) | (p.aim ? F.aim : 0) | (p.sprint ? F.sprint : 0) | (e.safe > t ? F.safe : 0) | (e.cmd?.b & B.wave ? F.wave : 0) | (p.slide > 0 ? F.slide : p.duck > .4 ? F.crouch : 0)]; }); }
  hello(id) { return { t: 'hi', id, mode: this.mode.id, map: this.map, n: this.now, who: this.who(), board: this.board(), pads: this.pads.map((p) => (p.up ? 1 : 0)), barrels: this.world.barrels.map((b) => (b.up ? 1 : 0)) }; }
  /** The news of this tick: the same body for everybody, plus each person's own exact state. */
  news() { const body = JSON.stringify({ n: this.now, e: this.rows(), v: this.events }).slice(1); this.events = []; return (id) => { const e = this.fighters.get(id); return `{"t":"s","me":${e ? JSON.stringify({ ...copy(e.p), back: e.alive ? 0 : e.back }) : 'null'},${body}`; }; }
}

/** Move a grenade in the air, bouncing off things. Shared with the browser, which draws it. */
export function fly(s, dt, world) {
  const k = SHELLS[s.kind]; s.vy -= k.g * dt; const l = Math.hypot(s.vx, s.vy, s.vz) * dt; if (l < 1e-6) return; const d = [s.vx * dt / l, s.vy * dt / l, s.vz * dt / l], hit = {}, t = world.ray(s.x, s.y, s.z, ...d, l + k.r, hit);
  if (t >= l + k.r) { s.x += d[0] * l; s.y += d[1] * l; s.z += d[2] * l; return; } const go = Math.max(0, t - k.r); s.x += d[0] * go; s.y += d[1] * go; s.z += d[2] * go; 
  const n = hit.n || [0, 1, 0], v = s.vx * n[0] + s.vy * n[1] + s.vz * n[2]; s.vx = (s.vx - n[0] * v * (1 + k.bounce)) * .78; s.vy = (s.vy - n[1] * v * (1 + k.bounce)) * (n[1] ? 1 : .9); s.vz = (s.vz - n[2] * v * (1 + k.bounce)) * .78; if (n[1] > 0 && Math.abs(s.vy) < .9) s.vy = 0; return;
}
