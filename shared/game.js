// The rules. A room on the server owns one Game, and so does the browser when you play offline.
import { STEP, WEAPONS, W, B, F, BODY, MODES, TEAMS, GRENADE, SHELLS, BARREL, HEADSHOT, HIGHEST_REWIND, OVER_TIME, REST_TIME, SAFE_TIME, REGEN, BOT_NAMES, PRIMARIES, SIDEARMS, SKINS, COLORS } from './config.js';
import { MAPS } from './maps.js';
import { World } from './world.js';
import { fresh, copy, step, gun, sight, eye, stray, strike, dice, facing } from './fighter.js';
import { Brain } from './bots.js';

const r2 = (v) => Math.round(v * 100) / 100;
const PAD = { health: { back: 16 }, nade: { back: 18 }, rocket: { back: 45 }, launcher: { back: 35 }, cannon: { back: 28 } };
// Survival opponents. from: first wave they show up in
const FOES = {
  runner: { from: 1, name: 'Runner', guns: ['knife'], hp: 45, fast: 1.12, skin: 1, color: 1, worth: 1, odds: 3 },
  grunt: { from: 1, name: 'Grunt', guns: ['pistol', 'smg'], hp: 60, fast: .8, skin: 1, color: 1, worth: 1, odds: 4 },
  gunner: { from: 3, name: 'Gunner', guns: ['ak'], hp: 90, fast: .8, skin: 1, color: 7, worth: 2, odds: 3 },
  breacher: { from: 4, name: 'Breacher', guns: ['shotgun'], hp: 120, fast: .95, skin: 2, color: 2, worth: 2, odds: 2 },
  marksman: { from: 6, name: 'Marksman', guns: ['sniper'], hp: 70, fast: .7, skin: 1, color: 4, worth: 3, odds: 1 },
  heavy: { from: 5, name: 'Heavy', guns: ['launcher'], hp: 320, fast: .6, scale: 1.3, skin: 2, color: 7, worth: 5, odds: 1 },
  boss: { from: 99, name: 'The Foreman', guns: ['rocket'], hp: 1100, fast: .62, scale: 1.65, skin: 2, color: 1, worth: 20, odds: 0 },
};

export class Game {
  constructor({ mode = 'ffa', map = 0, skill = 'normal', rnd = Math.random } = {}) { this.mode = MODES[mode]; this.skill = skill; this.rnd = rnd; this.now = 0; this.fighters = new Map(); this.nextId = 1; this.events = []; this.shells = []; this.nextShell = 1; this.names = [...BOT_NAMES].sort(() => rnd() - .5); this.start(map); }

  // ---- matches
  start(map) {
    this.world = new World(map % MAPS.length); this.world.nav(); this.map = this.world.index; this.pads = this.world.pads.map((p) => ({ ...p, up: true, at: 0 })); this.shells = []; this.phase = 'play'; this.until = this.mode.time ? this.now + this.mode.time * 1000 : 0; this.teams = [0, 0]; this.wave = 0; this.toCome = []; this.best = null; this.events.push(['map', this.map]);
    for (const e of [...this.fighters.values()]) { if (e.kind) { this.fighters.delete(e.id); continue; } e.kills = e.deaths = e.score = e.streak = 0; e.alive = false; } this.balance(); for (const e of this.fighters.values()) this.spawn(e);
    if (this.mode.id === 'survival') { this.phase = 'rest'; this.until = this.now + 6000; } this.roster = this.fresh = true;
  }
  humans() { return [...this.fighters.values()].filter((e) => e.human); }
  foes(a, b) { return this.mode.id === 'ffa' ? a !== b : a.team !== b.team; }

  join({ name = 'Player', skin = 0, color = 0, primary = W.ak, side = W.pistol } = {}) {
    let team = 0; if (this.mode.id === 'tdm') { const c = [0, 0]; for (const e of this.humans()) c[e.team]++; team = c[0] === c[1] ? (this.teams[0] <= this.teams[1] ? 0 : 1) : c[0] < c[1] ? 0 : 1; }
    const e = this.add({ name, skin, color, team, human: true, primary, side }); this.balance(); this.spawn(e); return e;
  }
  leave(id) { const e = this.fighters.get(id); if (!e) return; this.fighters.delete(id); this.roster = true; this.balance(); }
  add(o) { const e = { id: this.nextId++, kills: 0, deaths: 0, score: 0, streak: 0, hp: 100, max: 100, alive: false, back: 0, safe: 0, hurtAt: -1e9, hist: [], budget: 30, heard: this.now, primary: W.ak, side: W.pistol, team: 0, skin: 0, color: 0, ...o, p: fresh(o.primary ?? W.ak, o.side ?? W.pistol) }; this.fighters.set(e.id, e); this.roster = true; return e; }
  bot(team) { const R = this.rnd, used = new Set([...this.fighters.values()].map((e) => e.name)), name = this.names.find((n) => !used.has(n)) || `Bot ${this.nextId}`; const e = this.add({ name, team, bot: true, skin: (R() * SKINS.length) | 0, color: (R() * COLORS.length) | 0, primary: PRIMARIES[[0, 0, 0, 1, 1, 2, 2, 3][(R() * 8) | 0]], side: SIDEARMS[(R() * 2) | 0], brain: new Brain(this.skill, R) }); this.spawn(e); return e; }
  /** Bots make up the numbers and step aside for people. */
  balance() {
    if (!this.mode.fill) return; const teams = this.mode.id === 'tdm' ? 2 : 1, each = this.mode.fill / teams;
    for (let t = 0; t < teams; t++) { const all = [...this.fighters.values()].filter((e) => e.team === t), bots = all.filter((e) => e.bot).sort((a, b) => a.score - b.score); let over = all.length - each; while (over > 0 && bots.length) { this.fighters.delete(bots.shift().id); over--; this.roster = true; } while (over < 0) { this.bot(t); over++; } }
  }
  load(id, primary, side) { const e = this.fighters.get(id); if (!e) return; if (PRIMARIES.includes(primary)) e.primary = primary; if (SIDEARMS.includes(side)) e.side = side; }

  spawn(e) {
    const w = this.world, R = this.rnd; let best = w.open[0], most = -1e9; const others = [...this.fighters.values()].filter((o) => o !== e && o.alive && this.foes(e, o)), pals = this.mode.id === 'ffa' ? [] : [...this.fighters.values()].filter((o) => o !== e && o.alive && !this.foes(e, o));
    for (let i = 0; i < 26; i++) { const c = w.open[(R() * w.open.length) | 0]; let d = 45; for (const o of others) { let q = Math.hypot(o.p.x - c[0], o.p.z - c[1]); if (q < 32 && i < 20 && w.sees([c[0], 1.4, c[1]], [o.p.x, o.p.y + 1.4, o.p.z])) q -= 14; d = Math.min(d, q); } if (this.mode.id === 'tdm') d += (e.team ? 1 : -1) * c[1] * .35; if (pals.length && !e.kind) d -= Math.min(40, Math.min(...pals.map((o) => Math.hypot(o.p.x - c[0], o.p.z - c[1])))) * .3; if (Math.hypot(...c) < 8) d -= 10; if (d > most) { most = d; best = c; } }
    const seq = e.p.seq, k = e.kind ? FOES[e.kind] : null; e.p = fresh(e.primary, e.side); e.p.seq = seq; e.p.x = best[0]; e.p.z = best[1]; e.p.yaw = Math.atan2(-best[0], -best[1]); e.p.scale = k?.scale || 1; e.p.fast = k?.fast || 1;
    if (k) { const g = W[k.guns[(R() * k.guns.length) | 0]]; e.p.guns = [g, -1, -1, -1]; e.p.mags = [WEAPONS[g].power ? 9999 : WEAPONS[g].mag, 0, 0, 0]; e.p.nades = e.kind === 'gunner' ? 1 : 0; }
    e.alive = true; e.hp = e.max; e.safe = k ? 0 : this.now + SAFE_TIME * 1000; e.hist = []; e.hurtAt = -1e9; e.by = new Map(); e.brain?.reset(); this.events.push(['spawn', e.id, r2(e.p.x), r2(e.p.y), r2(e.p.z), r2(e.p.yaw)]);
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
      const g = WEAPONS[data.w], rnd = dice(e.id, p.seq), from = eye(p); let d = facing(p.yaw, p.pitch); if (e.human) { const s = sight(p, this.world), far = this.cast(e, s.o, s.d, 220, at, 1.2); const to = [0, 1, 2].map((i) => s.o[i] + s.d[i] * far.t), v = to.map((q, i) => q - from[i]), l = Math.hypot(...v) || 1; if (v[0] * s.d[0] + v[1] * s.d[1] + v[2] * s.d[2] > .2) d = v.map((q) => q / l); }
      e.shot = this.now;
      if (g.kind === 'shell') { const v = stray(d, data.wide, rnd); this.launch(g.shell, e, [from[0] + v[0] * .7, from[1] + v[1] * .7 - .1, from[2] + v[2] * .7], v.map((q) => q * g.speed), data.w); this.events.push(['f', e.id, data.w, []]); return; }
      const ends = [], sum = new Map(); for (let i = 0; i < (g.pellets || 1); i++) { const v = stray(d, data.wide, rnd), h = this.cast(e, from, v, 220, at); ends.push(...v.map((q, k) => r2(from[k] + q * h.t))); if (h.who) { const fall = h.t <= g.near ? 1 : h.t >= g.far ? g.least : 1 - (1 - g.least) * (h.t - g.near) / (g.far - g.near), s = sum.get(h.who) || { dmg: 0, head: false, at: null }; s.dmg += g.dmg * fall * (h.head ? HEADSHOT : 1); s.head ||= h.head; s.at = v.map((q, k) => from[k] + q * h.t); sum.set(h.who, s); } else if (h.barrel) this.dent(h.barrel, g.dmg, e); }
      this.events.push(['f', e.id, data.w, ends]); for (const [o, s] of sum) this.hurt(o, s.dmg, e, data.w, s.head, s.at);
    } else if (what === 'stab') {
      e.shot = this.now; const g = gun(p), from = eye(p), s = facing(p.yaw, p.pitch); let hit = null, near = g.reach * p.scale + .5; this.events.push(['stab', e.id]);
      for (const o of this.fighters.values()) { if (o === e || !o.alive || !this.foes(e, o)) continue; const q = this.back(o, at), v = [q[0] - p.x, q[1] + 1 - from[1], q[2] - p.z], l = Math.hypot(...v); if (l < near && (v[0] * s[0] + v[2] * s[2]) / (Math.hypot(v[0], v[2]) || 1) > .55 && this.world.sees(from, [q[0], q[1] + 1.1, q[2]])) { near = l; hit = o; } }
      if (hit) { const away = Math.cos(hit.p.yaw - p.yaw) > .5; this.hurt(hit, g.dmg * (away && e.human ? 2 : 1), e, p.guns[p.slot], false, [hit.p.x, hit.p.y + 1.1, hit.p.z]); }
    } else if (what === 'nade') { const v = facing(p.yaw, Math.min(1.3, p.pitch + .12)), from = eye(p); this.launch('grenade', e, [from[0] + v[0] * .6, from[1] + .1, from[2] + v[2] * .6], [v[0] * GRENADE.speed + p.vx * .5, v[1] * GRENADE.speed + 1.5, v[2] * GRENADE.speed + p.vz * .5], -1); }
  }
  /** Where somebody was at an earlier moment. */
  back(o, at) { const h = o.hist; for (let i = h.length - 1; i > 0; i--) if (h[i - 1][0] <= at) { const a = h[i - 1], b = h[i], k = Math.max(0, Math.min(1, (at - a[0]) / (b[0] - a[0] || 1))); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; } return h.length && h[0][0] > at ? h[0].slice(1) : [o.p.x, o.p.y, o.p.z]; }
  cast(e, o, d, far, at, skip = 0) { const hit = {}, t = this.world.ray(...o, ...d, far, hit); const res = { t, who: null, head: false, barrel: hit.barrel }, out = {}; for (const q of this.fighters.values()) { if (q === e || !q.alive || (!this.foes(e, q) && !skip)) continue; const [x, y, z] = e.human ? this.back(q, at) : [q.p.x, q.p.y, q.p.z], s = strike(o, d, x, y, z, q.p.scale, out); if (s >= skip && s < res.t && this.foes(e, q)) { res.t = s; res.who = q; res.head = out.head; res.barrel = null; } } return res; }

  // ---- harm
  hurt(o, dmg, by, w, head = false, at = null) {
    if (!o.alive || this.phase === 'over' || o.safe > this.now) return; if (by?.bot && !o.kind) dmg *= by.kind ? .42 : by.brain.s.hurt; dmg = Math.max(1, Math.round(dmg)); const real = Math.min(o.hp, dmg); o.hp -= dmg; o.hurtAt = this.now; if (by && by !== o) { o.by.set(by.id, (o.by.get(by.id) || 0) + real); if (o.brain && !o.brain.visible && this.fighters.has(by.id)) { o.brain.last = [by.p.x, by.p.z]; o.brain.plan = Math.min(o.brain.plan, .1); } }
    const c = at || [o.p.x, o.p.y + 1, o.p.z]; this.events.push(['hurt', o.id, by?.id || 0, dmg, head ? 1 : 0, r2(c[0]), r2(c[1]), r2(c[2])]); if (o.hp <= 0) this.kill(o, by, w, head);
  }
  kill(o, by, w, head) {
    o.hp = 0; o.alive = false; o.deaths++; o.streak = 0; o.back = this.now + this.mode.respawn * 1000; o.p.vx = o.p.vz = 0; this.fresh = true; const good = by && by !== o && this.foes(by, o);
    if (good) { by.kills++; by.streak++; by.score += this.mode.id === 'survival' ? (FOES[o.kind]?.worth || 1) * 10 : 100 + (head ? 25 : 0); if (this.mode.id === 'tdm') this.teams[by.team]++; if (this.mode.id === 'survival' && by.human) by.hp = Math.min(by.max, by.hp + 4); } else if (this.mode.id === 'ffa' && by === o) o.kills = Math.max(0, o.kills - 1);
    for (const [id, d] of o.by || []) { const a = this.fighters.get(id); if (a && a !== by && a !== o && d >= 30) a.score += this.mode.id === 'survival' ? 5 : 40; }
    this.events.push(['kill', o.id, by?.id || 0, w, head ? 1 : 0, by?.streak || 0]); if (o.kind) o.back = this.now + 2500;
    if (this.mode.id === 'ffa' && good && by.kills >= this.mode.goal) this.finish(); if (this.mode.id === 'tdm' && good && this.teams[by.team] >= this.mode.goal) this.finish();
  }
  launch(kind, e, pos, v, w) { const s = { id: this.nextShell++, kind, by: e.id, e, w, x: pos[0], y: pos[1], z: pos[2], vx: v[0], vy: v[1], vz: v[2], left: SHELLS[kind].fuse }; this.shells.push(s); this.events.push(['shell', s.id, kind, e.id, ...pos.map(r2), ...v.map(r2)]); }
  fly(s, dt) {
    const k = SHELLS[s.kind]; s.left -= dt; if (fly(s, dt, this.world)) return true; if (s.left <= 0) return true;
    if (s.kind !== 'grenade') { const l = Math.hypot(s.vx, s.vy, s.vz) * dt, d = [s.vx, s.vy, s.vz].map((v) => v * dt / (l || 1)), from = [s.x - d[0] * l, s.y - d[1] * l, s.z - d[2] * l], out = {}; for (const o of this.fighters.values()) { if (o === s.e || !o.alive || !this.foes(s.e, o)) continue; const t = strike(from, d, o.p.x, o.p.y, o.p.z, o.p.scale * 1.1, out); if (t >= 0 && t <= l + k.r) { s.x = from[0] + d[0] * t; s.y = from[1] + d[1] * t; s.z = from[2] + d[2] * t; return true; } } }
    return false;
  }
  boom(x, y, z, radius, dmg, by, w, id = 0) {
    this.events.push(['boom', id, r2(x), r2(y), r2(z), radius]); const c = [x, y + .15, z];
    for (const o of [...this.fighters.values()]) {
      if (!o.alive || (by && o !== by && !this.foes(by, o))) continue; const mid = [o.p.x, o.p.y + .95 * o.p.scale, o.p.z], v = mid.map((q, i) => q - c[i]), d = Math.max(0, Math.hypot(...v) - .5 * o.p.scale); if (d > radius || !(this.world.sees(c, mid) || this.world.sees(c, [o.p.x, o.p.y + 1.6 * o.p.scale, o.p.z]))) continue;
      const k = 1 - .75 * d / radius, l = Math.hypot(...v) || 1, push = 9 * k / o.p.scale; if (o.safe <= this.now) { o.p.vx += v[0] / l * push; o.p.vz += v[2] / l * push; o.p.vy = Math.max(o.p.vy, 3 + 4 * k); o.p.ground = false; } this.hurt(o, dmg * k * (o === by ? .5 : 1), by, w, false, mid);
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
      if (!e.alive) { if (e.kind) { if (t > e.back) { this.fighters.delete(e.id); this.roster = true; } } else if (this.phase !== 'over' && this.mode.respawn && t >= e.back) this.spawn(e); continue; }
      e.hist.push([t, e.p.x, e.p.y, e.p.z]); if (e.hist.length > 14) e.hist.shift(); if (!e.kind && e.hp < e.max && t - e.hurtAt > REGEN.wait * 1000) e.hp = Math.min(e.max, e.hp + REGEN.rate * dt);
      if (!e.kind) this.pick(e);
    }
    for (let i = this.shells.length - 1; i >= 0; i--) { const s = this.shells[i]; let burst = false; for (let k = 0; k < 3 && !burst; k++) burst = this.fly(s, dt / 3); if (burst) { this.shells.splice(i, 1); const g = s.w >= 0 ? WEAPONS[s.w] : GRENADE; this.boom(s.x, s.y, s.z, g.radius, g.dmg, s.e, s.w, s.id); } }
    for (const b of this.world.barrels) { if (b.up && b.fuse <= t) { b.up = false; b.at = t + BARREL.back * 1000; b.fuse = undefined; b.hp = BARREL.hp; const by = b.by; b.by = null; this.events.push(['barrel', b.id, 0]); this.boom(b.x, b.y + .6, b.z, BARREL.radius, BARREL.dmg, by && this.fighters.has(by.id) ? by : null, -2); } else if (!b.up && t > b.at && ![...this.fighters.values()].some((e) => e.alive && Math.hypot(e.p.x - b.x, e.p.z - b.z) < 1.5)) { b.up = true; this.events.push(['barrel', b.id, 1]); } }
    this.pads.forEach((q, i) => { if (!q.up && t > q.at) { q.up = true; this.events.push(['pad', i, 1]); } });
    this.referee();
    if (this.fresh || t - (this.told || 0) > 5000) { this.told = t; this.fresh = false; this.events.push(['board', this.board()]); } if (this.roster) { this.roster = false; this.events.push(['who', this.who()]); }
  }
  pick(e) {
    const p = e.p; this.pads.forEach((q, i) => { if (!q.up || Math.hypot(q.x - p.x, q.z - p.z) > 1.15 || Math.abs(q.y - p.y) > 1.3) return;
      if (q.kind === 'health') { if (e.hp >= e.max) return; e.hp = Math.min(e.max, e.hp + 50); } else if (q.kind === 'nade') { if (p.nades >= GRENADE.max) return; p.nades = GRENADE.max; } else { const w = W[q.kind]; if (p.guns[3] === w && p.mags[3] >= WEAPONS[w].mag) return; p.guns[3] = w; p.mags[3] = WEAPONS[w].mag; }
      q.up = false; q.at = this.now + PAD[q.kind].back * 1000; this.events.push(['pad', i, 0], ['got', e.id, q.kind]); });
  }
  referee() {
    const t = this.now; if (this.phase === 'over') { if (t >= this.until) this.start(this.map + 1); return; } if (this.mode.time && t >= this.until) return this.finish(); if (this.mode.id !== 'survival') return;
    const people = this.humans(); if (!people.length) return;
    if (this.phase === 'rest') { if (t >= this.until) { this.phase = 'play'; this.wave++; this.toCome = this.plan(this.wave, people.length); this.nextIn = 0; this.fresh = true; } return; }
    const foes = [...this.fighters.values()].filter((e) => e.kind && e.alive); if (this.toCome.length && foes.length < 11 && t >= this.nextIn) { this.nextIn = t + 420; this.foe(this.toCome.shift()); this.fresh = true; }
    if (!people.some((e) => e.alive)) return this.finish();
    if (!this.toCome.length && !foes.length) { this.phase = 'rest'; this.until = t + REST_TIME * 1000; this.fresh = true; for (const e of people) { if (!e.alive) this.spawn(e); else { e.hp = e.max; e.p.nades = Math.min(GRENADE.max, e.p.nades + 1); } e.score += this.wave * 20; } }
  }
  plan(wave, people) { const list = [], n = Math.min(44, Math.round((4 + wave * 2.2) * (.7 + people * .35))), can = Object.entries(FOES).filter(([, f]) => f.from <= wave && f.odds), sum = can.reduce((a, [, f]) => a + f.odds, 0); for (let i = 0; i < n; i++) { let r = this.rnd() * sum, k = can[0][0]; for (const [id, f] of can) { r -= f.odds; if (r <= 0) { k = id; break; } } list.push(k); } if (wave % 5 === 0) for (let i = 0; i < Math.ceil(people / 3); i++) list.splice(2, 0, 'boss'); return list; }
  foe(kind) { const f = FOES[kind], hp = Math.round(f.hp * (1 + Math.max(0, this.wave - 5) * .06)), e = this.add({ name: f.name, kind, bot: true, hunter: true, team: 1, skin: f.skin, color: f.color, hp, max: hp, brain: new Brain(this.wave < 4 ? 'easy' : this.wave < 10 ? 'normal' : 'hard', this.rnd) }); this.spawn(e); if (kind === 'boss') this.events.push(['boss', e.id]); return e; }
  finish() {
    this.phase = 'over'; this.until = this.now + OVER_TIME * 1000; this.shells = []; const top = this.ranked()[0]; if (this.mode.id === 'tdm') this.best = this.teams[0] === this.teams[1] ? -1 : this.teams[0] > this.teams[1] ? 0 : 1; else this.best = top?.id || 0; this.fresh = true;
  }
  ranked() { return [...this.fighters.values()].filter((e) => !e.kind).sort((a, b) => (this.mode.id === 'survival' ? b.score - a.score : b.kills - a.kills || a.deaths - b.deaths || b.score - a.score)); }

  // ---- telling
  who() { return [...this.fighters.values()].map((e) => [e.id, e.name, e.team, e.skin, e.color, e.p.scale, e.max, e.bot ? 1 : 0, e.kind || '']); }
  board() { return { phase: this.phase, until: this.until, teams: this.teams, wave: this.wave, foes: this.toCome.length + [...this.fighters.values()].filter((e) => e.kind && e.alive).length, best: this.best, rows: this.ranked().map((e) => [e.id, e.kills, e.deaths, e.score]) }; }
  rows() { const t = this.now; return [...this.fighters.values()].map((e) => { const p = e.p; return [e.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw % (Math.PI * 2)), r2(p.pitch), Math.ceil(e.hp), p.guns[p.slot], (e.alive ? F.alive : 0) | (p.ground ? F.ground : 0) | (t - (e.shot ?? -1e9) < 180 ? F.fire : 0) | (p.load > 0 ? F.reload : 0) | (p.aim ? F.aim : 0) | (p.sprint ? F.sprint : 0) | (e.safe > t ? F.safe : 0) | (e.cmd?.b & B.wave ? F.wave : 0)]; }); }
  hello(id) { return { t: 'hi', id, mode: this.mode.id, map: this.map, n: this.now, who: this.who(), board: this.board(), pads: this.pads.map((p) => (p.up ? 1 : 0)), barrels: this.world.barrels.map((b) => (b.up ? 1 : 0)) }; }
  /** The news of this tick: the same body for everybody, plus each person's own exact state. */
  news() { const body = JSON.stringify({ n: this.now, e: this.rows(), v: this.events }).slice(1); this.events = []; return (id) => { const e = this.fighters.get(id); return `{"t":"s","me":${e ? JSON.stringify({ ...copy(e.p), back: e.alive ? 0 : e.back }) : 'null'},${body}`; }; }
}

/** Move a shell; true when it has hit something that sets it off. Shared with the browser, which draws it. */
export function fly(s, dt, world) {
  const k = SHELLS[s.kind]; s.vy -= k.g * dt; const l = Math.hypot(s.vx, s.vy, s.vz) * dt; if (l < 1e-6) return false; const d = [s.vx * dt / l, s.vy * dt / l, s.vz * dt / l], hit = {}, t = world.ray(s.x, s.y, s.z, ...d, l + k.r, hit);
  if (t >= l + k.r) { s.x += d[0] * l; s.y += d[1] * l; s.z += d[2] * l; return false; } const go = Math.max(0, t - k.r); s.x += d[0] * go; s.y += d[1] * go; s.z += d[2] * go; if (!k.bounce) return true;
  const n = hit.n || [0, 1, 0], v = s.vx * n[0] + s.vy * n[1] + s.vz * n[2]; s.vx = (s.vx - n[0] * v * (1 + k.bounce)) * .78; s.vy = (s.vy - n[1] * v * (1 + k.bounce)) * (n[1] ? 1 : .9); s.vz = (s.vz - n[2] * v * (1 + k.bounce)) * .78; if (n[1] > 0 && Math.abs(s.vy) < .9) s.vy = 0; return false;
}
