// The rules. A room on the server owns one Game, and so does the browser when you play offline.
import { STEP, WEAPONS, W, KNIFE, B, F, MODES, HEADSHOT, HIGHEST_REWIND, OVER_TIME, SAFE_TIME, REGEN, BOT_NAMES, COLORS } from './config.js';
import { MAPS } from './maps.js';
import { World } from './world.js';
import { fresh, copy, step, eye, stray, strike, cut, dice, facing } from './fighter.js';
import { Brain } from './bots.js';

const r2 = (v) => Math.round(v * 100) / 100;
const PAD = { health: { back: 14, hp: 50 } }, FELL = -3, BLAME = 6000;   // a fall counts for whoever hit you in the last 6 s
export class Game {
  constructor({ mode = 'ffa', map = 0, knife = false, online = false, skill = 'normal', rnd = Math.random } = {}) { this.mode = MODES[mode]; this.knife = knife; this.online = online; this.skill = skill; this.rnd = rnd; this.now = 0; this.fighters = new Map(); this.nextId = this.nextBlade = 1; this.events = []; this.names = [...BOT_NAMES].sort(() => rnd() - .5); this.start(map); }

  // ---- matches
  start(map) {
    this.world = new World(map % MAPS.length); this.world.nav(); this.map = this.world.index; this.pads = this.world.pads.map((p) => ({ ...p, up: true, at: 0 })); this.phase = 'play'; this.until = this.mode.time ? this.now + this.mode.time * 1000 : 0; this.teams = [0, 0]; this.best = null; this.blades = []; this.events.push(['map', this.map]);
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
  again() { this.phase = 'play'; this.until = this.now + this.mode.time * 1000; this.teams = [0, 0]; this.best = null; for (const e of this.fighters.values()) { e.kills = e.deaths = e.score = e.streak = 0; this.spawn(e); } this.fresh = true; this.events.push(['people']); }
  leave(id) { const e = this.fighters.get(id); if (!e) return; this.fighters.delete(id); this.roster = true; if (this.mode.id === 'tdm') this.level(); this.balance(); }
  /** People have left one side short: move the newest of the bigger side over. */
  level() { for (;;) { const side = [0, 1].map((t) => this.humans().filter((e) => e.team === t)), big = side[0].length > side[1].length ? 0 : 1; if (side[big].length - side[1 - big].length < 2) return; const e = side[big].at(-1); e.team = 1 - big; this.spawn(e); this.roster = true; this.events.push(['swap', e.id]); } }
  add(o) { const e = { id: this.nextId++, kills: 0, deaths: 0, score: 0, streak: 0, hp: 100, max: 100, alive: false, back: 0, safe: 0, hurtAt: -1e9, hist: [], budget: 30, heard: this.now, team: 0, color: 0, ...o, p: this.fit() }; this.fighters.set(e.id, e); this.roster = true; return e; }
  /** A new body with what this match lets you carry. */
  fit() { return this.knife ? fresh([W.knife]) : fresh(); }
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
    for (let i = 0; i < 26; i++) { const c = w.open[(R() * w.open.length) | 0]; let d = 45; for (const o of others) { let q = Math.hypot(o.p.x - c[0], o.p.z - c[1]); if (q < 32 && i < 20 && w.sees([c[0], c[2] + 1.4, c[1]], [o.p.x, o.p.y + 1.4, o.p.z])) q -= 14; d = Math.min(d, q); } if (this.mode.id === 'tdm') d += (e.team ? 1 : -1) * c[1] * .35; if (pals.length) d -= Math.min(40, Math.min(...pals.map((o) => Math.hypot(o.p.x - c[0], o.p.z - c[1])))) * .3; if (Math.hypot(...c) < 8) d -= 10; if (d > most) { most = d; best = c; } }
    const seq = e.p.seq; e.p = this.fit(); e.p.seq = seq; e.p.x = best[0]; e.p.y = best[2]; e.p.z = best[1]; e.p.ground = true; const mid = Math.atan2(-best[0], -best[1]), room = (a) => w.ray(best[0], best[2] + 1.5, best[1], Math.sin(a), 0, Math.cos(a), 12); e.p.yaw = [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4].map((o) => mid + o).find((a) => room(a) >= 9) ?? mid;   // towards the middle, but never into a wall
    e.alive = true; e.hp = e.max; e.safe = this.now + SAFE_TIME * 1000; e.hist = []; e.hurtAt = -1e9; e.by = new Map(); e.last = null; e.brain?.reset(); this.events.push(['spawn', e.id, r2(e.p.x), r2(e.p.y), r2(e.p.z), r2(e.p.yaw)]);
  }

  // ---- commands from a person
  input(id, list, seen) {
    const e = this.fighters.get(id); if (!e?.human || !Array.isArray(list)) return; e.heard = this.now; const at = Math.max(this.now - HIGHEST_REWIND, Math.min(this.now, +seen || this.now));
    for (const c of list.slice(0, 12)) {
      if (!Array.isArray(c) || c.length < 7 || !c.every(Number.isFinite)) continue; const [s, x, z, yaw, pitch, b, w] = c; if (s <= e.p.seq || s > e.p.seq + 100000) continue; if (!e.alive || this.phase === 'over') { e.p.seq = s; continue; } if (e.budget < 1) continue; e.budget--;
      this.run(e, { s: s | 0, x, z, yaw, pitch, b: b | 0, w: w | 0 }, at);
    }
  }
  run(e, cmd, at) { e.cmd = cmd; if (cmd.b & (B.fire) && e.safe > this.now) e.safe = Math.min(e.safe, this.now + 100); step(e.p, cmd, this.world, (what, data) => { if (e.alive) this.did(e, what, data, at); }); }

  did(e, what, data, at) {
    const p = e.p; if (what === 'swing') { e.side = e.side ? 0 : 1; this.events.push(['swing', e.id, e.side]); } else if (what === 'slash') this.slash(e, at); else if (what === 'throw') this.fling(e, at);
    if (what === 'fire') {
      const g = WEAPONS[data.w], rnd = dice(e.id, p.seq), from = eye(p), d = facing(p.yaw, p.pitch);
      e.shot = this.now;
      const v = stray(d, data.wide, rnd), h = this.cast(e, from, v, 220, at), end = v.map((q, k) => from[k] + q * h.t); this.events.push(['f', e.id, data.w, end.map(r2)]);
      // A sniper shot to the head always kills
      if (h.who) { const fall = h.t <= g.near ? 1 : h.t >= g.far ? g.least : 1 - (1 - g.least) * (h.t - g.near) / (g.far - g.near); this.hurt(h.who, h.head && g.scope ? Math.max(h.who.max, g.dmg * HEADSHOT) : g.dmg * fall * (h.head ? HEADSHOT : 1), e, data.w, h.head, end); }
    }
  }
  // ---- knives
  slash(e, at) {
    const from = eye(e.p), d = facing(e.p.yaw, e.p.pitch); let who = null, near = 99; for (const q of this.fighters.values()) { if (q === e || !q.alive || !this.foes(e, q)) continue; const o = e.human ? this.back(q, at) : [q.p.x, q.p.y, q.p.z], s = cut(from, d, ...o); if (s >= 0 && s < near && this.world.sees(from, [o[0], o[1] + 1.2, o[2]])) { near = s; who = q; } }
    if (!who) return; const k = Math.max(.3, near - .3), to = [who.p.x, who.p.y + 1.2, who.p.z], l = Math.hypot(...to.map((v, i) => v - from[i])) || 1, point = to.map((v, i) => from[i] + (v - from[i]) / l * k);
    if (!this.guards(who, e.p.x, e.p.z)) return this.hurt(who, WEAPONS[W.knife].dmg, e, W.knife, false, point);
    this.relieve(who); e.p.stun = KNIFE.stun; e.p.cock = e.p.blow = e.p.guard = 0; this.events.push(['clash', who.id, e.id, point.map(r2)]);
  }
  /** Is q parrying what comes from there? */
  guards(q, x, z) { if (!(q.p.guard > 0)) return false; const a = Math.atan2(x - q.p.x, z - q.p.z) - q.p.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < KNIFE.front; }
  /** A parry that worked leaves you free to strike back, or to parry again. */
  relieve(q) { q.p.guard = .1; q.p.rest = q.p.cool = .1; }
  fling(e, at) { const d = facing(e.p.yaw, e.p.pitch), b = { id: this.nextBlade++, e, p: eye(e.p), v: d.map((q) => q * KNIFE.speed), lag: e.human ? this.now - at : 0, t: 0 }; this.blades.push(b); this.events.push(['throw', b.id, e.id, b.p.map(r2), b.v.map(r2)]); }
  /** Move every knife in the air. One that is parried turns round and belongs to whoever parried it. */
  glide(dt) {
    const out = {}; this.blades = this.blades.filter((b) => {
      for (let i = 0; i < 3; i++) {
        const h = dt / 3; b.t += h; b.v[1] -= KNIFE.gravity * h; const v = Math.hypot(...b.v), d = b.v.map((q) => q / v), far = v * h; let t = this.world.ray(...b.p, ...d, far), who = null, head = false; const wall = t < far;
        for (const q of this.fighters.values()) { if (q === b.e || !q.alive || !this.foes(b.e, q)) continue; const s = strike(b.p, d, ...(b.lag ? this.back(q, this.now - b.lag) : [q.p.x, q.p.y, q.p.z]), out, KNIFE.fat); if (s >= 0 && s <= t) { t = s; who = q; head = out.head; } }
        b.p = b.p.map((q, k) => q + d[k] * t);
        if (who && this.guards(who, b.p[0] - d[0] * 3, b.p[2] - d[2] * 3)) { const e = b.e, from = eye(who.p), to = e.alive ? [e.p.x, e.p.y + 1.2, e.p.z] : from.map((q, k) => q - d[k] * 9), w = to.map((q, k) => q - from[k]), l = Math.hypot(...w) || 1; w[1] += .5 * KNIFE.gravity * (l / KNIFE.speed) ** 2; this.relieve(who); b.e = who; b.p = from; b.v = w.map((q) => q / l * KNIFE.speed); b.lag = 0; b.t = 0; this.events.push(['back', b.id, who.id, from.map(r2), b.v.map(r2)]); return true; }
        if (who || wall || b.p[1] < this.world.map.deep || b.t > 4) { this.events.push(['stuck', b.id, b.p.map(r2), who?.id || 0]); if (who) this.hurt(who, head ? Math.max(who.max, KNIFE.thrown) : KNIFE.thrown, b.e, W.knife, head, b.p); return false; }
      } return true; });
  }
  /** Where somebody was at an earlier moment. */
  back(o, at) { const h = o.hist; for (let i = h.length - 1; i > 0; i--) if (h[i - 1][0] <= at) { const a = h[i - 1], b = h[i], k = Math.max(0, Math.min(1, (at - a[0]) / (b[0] - a[0] || 1))); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; } return h.length && h[0][0] > at ? h[0].slice(1) : [o.p.x, o.p.y, o.p.z]; }
  cast(e, o, d, far, at) { const t = this.world.ray(...o, ...d, far); const res = { t, who: null, head: false }, out = {}; for (const q of this.fighters.values()) { if (q === e || !q.alive || !this.foes(e, q)) continue; const s = strike(o, d, ...(e.human ? this.back(q, at) : [q.p.x, q.p.y, q.p.z]), out); if (s >= 0 && s < res.t) { res.t = s; res.who = q; res.head = out.head; } } return res; }

  // ---- harm
  hurt(o, dmg, by, w, head = false, at = null) {
    if (!o.alive || this.phase === 'over' || o.safe > this.now) return; if (by?.bot) dmg *= w === W.knife ? (1 + by.brain.s.hurt) / 2 : by.brain.s.hurt; dmg = Math.max(1, Math.round(dmg)); const real = Math.min(o.hp, dmg); o.hp -= dmg; o.hurtAt = this.now; if (by && by !== o) { o.last = { by, at: this.now, w }; o.by.set(by.id, (o.by.get(by.id) || 0) + real); if (o.brain && !o.brain.visible && this.fighters.has(by.id)) { o.brain.last = [by.p.x, by.p.z]; o.brain.plan = Math.min(o.brain.plan, .1); } }
    const c = at || [o.p.x, o.p.y + 1, o.p.z]; this.events.push(['hurt', o.id, by?.id || 0, dmg, head ? 1 : 0, r2(c[0]), r2(c[1]), r2(c[2])]); if (o.hp <= 0) this.kill(o, by, w, head);
  }
  kill(o, by, w, head) {
    o.hp = 0; o.alive = false; o.deaths++; o.streak = 0; o.back = this.now + this.mode.respawn * 1000; o.p.vx = o.p.vz = 0; this.fresh = true; const good = by && by !== o && this.foes(by, o);
    if (good) { by.kills++; by.streak++; by.score += 100 + (head ? 25 : 0); if (this.mode.id === 'tdm') this.teams[by.team]++; } else if (this.mode.id === 'ffa' && by === o) o.kills = Math.max(0, o.kills - 1);
    for (const [id, d] of o.by || []) { const a = this.fighters.get(id); if (a && a !== by && a !== o && d >= 30) a.score += 40; }
    this.events.push(['kill', o.id, by?.id || 0, w, head ? 1 : 0, by?.streak || 0]);
    if (this.mode.id === 'ffa' && good && by.kills >= this.mode.goal) this.finish(); if (this.mode.id === 'tdm' && good && this.teams[by.team] >= this.mode.goal) this.finish();
  }
  /** Off the edge. Whoever knocked you about just before gets the credit. */
  fall(o) { const l = o.last, by = l && this.now - l.at < BLAME && this.fighters.get(l.by.id) === l.by ? l.by : null; this.kill(o, by, FELL, false); }

  // ---- time
  tick(ms) {
    this.now += ms; const dt = ms / 1000, t = this.now;
    for (const e of [...this.fighters.values()]) {
      if (e.human) { e.budget = Math.min(36, e.budget + dt * 63); if (e.alive && this.phase !== 'over' && t - e.heard > 350) for (let i = 0; i < 3 && e.budget >= 1; i++) { e.budget--; const held = e.p.seq; this.run(e, { s: held, x: 0, z: 0, yaw: e.p.yaw, pitch: e.p.pitch, b: 0, w: -1 }, t); } }
      else if (e.alive && this.phase !== 'over') { const c = e.brain.think(e, this, dt); for (let i = 0; i < Math.round(dt / STEP) && e.alive; i++) this.run(e, { ...c, s: e.p.seq + 1, w: i ? -1 : c.w, b: i && c.b & B.jump ? c.b & ~B.jump : c.b }, t); }
      if (!e.alive) { if (this.phase !== 'over' && t >= e.back) this.spawn(e); continue; }
      e.hist.push([t, e.p.x, e.p.y, e.p.z]); if (e.hist.length > 14) e.hist.shift(); if (e.hp < e.max && t - e.hurtAt > REGEN.wait * 1000) e.hp = Math.min(e.max, e.hp + REGEN.rate * dt);
      if (e.p.y < this.world.map.deep) this.fall(e); else this.pick(e);
    }
    if (this.blades.length && this.phase !== 'over') this.glide(dt);
    this.pads.forEach((q, i) => { if (!q.up && t > q.at) { q.up = true; this.events.push(['pad', i, 1]); } });
    this.referee();
    if (this.fresh || t - (this.told || 0) > 5000) { this.told = t; this.fresh = false; this.events.push(['board', this.board()]); } if (this.roster) { this.roster = false; this.events.push(['who', this.who()]); }
  }
  pick(e) {
    const p = e.p; this.pads.forEach((q, i) => { if (!q.up || Math.hypot(q.x - p.x, q.z - p.z) > 1.15 || Math.abs(q.y - p.y) > 1.3) return;
      if (e.hp >= e.max) return; e.hp = Math.min(e.max, e.hp + PAD[q.kind].hp);
      q.up = false; q.at = this.now + PAD[q.kind].back * 1000; this.events.push(['pad', i, 0], ['got', e.id, q.kind]); });
  }
  referee() {
    const t = this.now; if (this.phase === 'over') { if (t >= this.until) this.start(this.map + 1); return; } if (t >= this.until) this.finish(); }
  finish() {
    this.phase = 'over'; this.until = this.now + OVER_TIME * 1000; const top = this.ranked()[0]; if (this.mode.id === 'tdm') this.best = this.teams[0] === this.teams[1] ? -1 : this.teams[0] > this.teams[1] ? 0 : 1; else this.best = top?.id || 0; this.fresh = true;
  }
  ranked() { return [...this.fighters.values()].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || b.score - a.score); }

  // ---- telling
  who() { return [...this.fighters.values()].map((e) => [e.id, e.name, e.team, e.color, e.max, e.bot ? 1 : 0]); }
  board() { return { phase: this.phase, until: this.until, teams: this.teams, best: this.best, rows: this.ranked().map((e) => [e.id, e.kills, e.deaths, e.score]) }; }
  rows() { const t = this.now; return [...this.fighters.values()].map((e) => { const p = e.p; return [e.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw % (Math.PI * 2)), r2(p.pitch), Math.ceil(e.hp), p.guns[p.slot], (e.alive ? F.alive : 0) | (p.ground ? F.ground : 0) | (t - (e.shot ?? -1e9) < 180 ? F.fire : 0) | (p.load > 0 || (this.knife && !p.mags[0]) ? F.reload : 0) | (p.cock > .18 ? F.cock : 0) | (p.guard > 0 ? F.guard : 0) | (p.stun > 0 ? F.stun : 0) | (p.aim ? F.aim : 0) | (p.dash > 0 ? F.dash : 0) | (e.safe > t ? F.safe : 0) | (e.cmd?.b & B.wave ? F.wave : 0)]; }); }
  hello(id) { return { t: 'hi', id, mode: this.mode.id, knife: this.knife, map: this.map, n: this.now, who: this.who(), board: this.board(), pads: this.pads.map((p) => (p.up ? 1 : 0)) }; }
  /** The news of this tick: the same body for everybody, plus each person's own exact state. */
  news() { const body = JSON.stringify({ n: this.now, e: this.rows(), v: this.events }).slice(1); this.events = []; return (id) => { const e = this.fighters.get(id); return `{"t":"s","me":${e ? JSON.stringify({ ...copy(e.p), back: e.alive ? 0 : e.back }) : 'null'},${body}`; }; }
}
