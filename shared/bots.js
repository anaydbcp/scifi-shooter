// What a computer-played fighter decides to press.
import { WEAPONS, B, BODY, STEP, GRENADE } from './config.js';
import { gun, eye } from './fighter.js';

export const SKILL = {
  easy: { react: .8, wobble: .1, turn: 3.8, burst: .4, hurt: .45 },
  normal: { react: .5, wobble: .062, turn: 5.5, burst: .6, hurt: .62 },
  hard: { react: .26, wobble: .032, turn: 9, burst: .9, hurt: .9 },
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LIKES = { shotgun: 6, cannon: 6, smg: 10, knife: 1.2, sniper: 26, rocket: 16, launcher: 14, ak: 15, pistol: 12, revolver: 14 };

export class Brain {
  constructor(skill = 'normal', rnd = Math.random) { this.rnd = rnd; this.s = SKILL[skill] || SKILL.normal; this.reset(); }
  reset() { this.foe = null; this.seen = 0; this.look = 0; this.visible = false; this.last = null; this.path = null; this.plan = 0; this.side = 1; this.swap = 0; this.wx = this.wy = 0; this.still = 0; this.px = this.pz = 0; this.check = 0; this.hop = false; this.rest = 0; this.throwAt = 5 + this.rnd() * 8; this.goal = null; }

  /** dt seconds have passed; returns the command template to run until next time. */
  think(e, game, dt) {
    const p = e.p, w = game.world, R = this.rnd, t = game.now / 1000, cmd = { x: 0, z: 0, yaw: p.yaw, pitch: p.pitch, b: 0, w: -1, f: true }; this.look -= dt; this.plan -= dt; this.swap -= dt; this.rest -= dt; this.throwAt -= dt;
    // ---- who to fight
    if (this.look <= 0) {
      this.look = .25 + R() * .2; let best = null, cost = 1e9; const from = eye(p);
      for (const o of game.fighters.values()) { if (o === e || !o.alive || !game.foes(e, o) || (o.safe > game.now)) continue; const d = Math.hypot(o.p.x - p.x, o.p.y - p.y, o.p.z - p.z); let c = d; const near = d < 55 && (w.sees(from, [o.p.x, o.p.y + 1.1 * o.p.scale, o.p.z]) || w.sees(from, [o.p.x, o.p.y + BODY.head * o.p.scale, o.p.z])); if (!near) c += e.hunter ? 12 : 60; if (o === this.foe) c -= 5; if (c < cost) { cost = c; best = o; this.can = near; } }
      const had = this.visible; if (best !== this.foe) { this.seen = 0; this.foe = best; } this.visible = !!best && this.can; if (this.visible && !had) this.seen = 0; if (this.visible) this.last = [best.p.x, best.p.z];
      this.wx = (R() - .5) * 2 * this.s.wobble; this.wy = (R() - .5) * 2 * this.s.wobble;
    }
    const foe = this.foe?.alive ? this.foe : null, g = gun(p); if (!foe) this.visible = false; if (this.visible) this.seen += dt;
    const dist = foe ? Math.hypot(foe.p.x - p.x, foe.p.z - p.z) : 99;
    // ---- which gun
    if (this.swap <= 0 && !e.kind) { this.swap = 1.2; let s = 0; if (p.guns[3] >= 0 && dist < 26 && (WEAPONS[p.guns[3]].kind !== 'shell' || dist > 6)) s = 3; else if (p.mags[0] === 0 && p.load > .6 && p.slot === 0 && dist < 12 && p.mags[1] > 0 && this.visible) s = 1; else if (p.slot === 1 && p.mags[1] > 0 && this.visible && p.mags[0] === 0) s = 1; if (s !== p.slot) cmd.w = s; }
    if (!this.visible && g.reload && p.mags[p.slot] < g.mag * .5 && !p.load) cmd.b |= B.reload;
    // ---- where to go
    const melee = g.kind === 'melee', like = LIKES[g.id] ?? 12;
    if (this.plan <= 0 || (this.path && !this.path.length)) {
      this.plan = (melee ? .35 : .8) + R() * .5; let to = null;
      if (!e.kind && e.hp < e.max * .45) to = this.pad(p, game, ['health'], 30); if (!to && !e.kind && p.guns[3] < 0 && !this.visible) to = this.pad(p, game, ['rocket', 'launcher', 'cannon'], 16);
      if (!to && foe && (e.hunter || this.last) && !(this.visible && dist < like * 1.15)) to = e.hunter ? [foe.p.x, foe.p.z] : this.last;
      if (!to && !this.visible) { if (!this.goal || Math.hypot(this.goal[0] - p.x, this.goal[1] - p.z) < 2.5 || R() < .06) this.goal = w.open[(R() * w.open.length) | 0]; to = this.goal; }
      if (to && this.last && !this.visible && Math.hypot(this.last[0] - p.x, this.last[1] - p.z) < 2) this.last = null;
      this.path = to ? w.path(p.x, p.z, to[0], to[1]) : null; if (R() < .45) this.side = -this.side;
    }
    let mx = 0, mz = 0; while (this.path?.length && Math.hypot(this.path[0][0] - p.x, this.path[0][1] - p.z) < .55) this.path.shift();
    if (this.path?.length) { mx = this.path[0][0] - p.x; mz = this.path[0][1] - p.z; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l; }
    else if (foe && this.visible) { const a = Math.atan2(foe.p.x - p.x, foe.p.z - p.z), back = dist < like * .45 && !melee ? -.7 : melee ? 1 : 0, s = melee ? 0 : this.side; mx = Math.sin(a) * back - Math.cos(a) * s; mz = Math.cos(a) * back + Math.sin(a) * s; if (w.nav().free && !w.clear(p.x, p.z, p.x + mx * 1.1, p.z + mz * 1.1)) { this.side = -this.side; mx = mz = 0; } }
    // ---- where to look
    let yaw = p.yaw, pitch = 0; if (foe && this.visible) { const lead = g.kind === 'shell' ? dist / g.speed : 0, tx = foe.p.x + foe.p.vx * lead, tz = foe.p.z + foe.p.vz * lead, ty = foe.p.y + (g.kind === 'shell' ? .3 : 1.05) * foe.p.scale, k = melee ? 0 : 1; yaw = Math.atan2(tx - p.x, tz - p.z) + this.wx * k; pitch = Math.atan2(ty - (p.y + BODY.eye * p.scale), Math.max(.6, dist)) + this.wy * k * .6; if (g.shell === 'bomblet') pitch += dist * .0095; } else if (mx || mz) yaw = Math.atan2(mx, mz);
    const turn = this.s.turn * dt, dy = wrap(yaw - p.yaw), dp = pitch - p.pitch; cmd.yaw = p.yaw + Math.max(-turn, Math.min(turn, dy * .5)); cmd.pitch = p.pitch + Math.max(-turn, Math.min(turn, dp * .5));
    const s = Math.sin(cmd.yaw), c = Math.cos(cmd.yaw); cmd.z = mx * s + mz * c; cmd.x = -mx * c + mz * s; if (!this.visible && cmd.z > .8 && !(e.kind && !melee)) cmd.b |= B.sprint;
    // ---- pull the trigger
    const off = Math.abs(wrap(yaw - cmd.yaw)) * Math.max(3, dist);
    if (foe && this.visible && this.seen > this.s.react && off < (g.pellets ? 1.4 : .9) && dist < (melee ? g.reach * .85 : g.id === 'shotgun' || g.id === 'cannon' ? 16 : 55) && !(g.kind === 'shell' && dist < 5)) { if (this.rest <= 0) cmd.b |= B.fire; if (g.auto && !melee && R() > this.s.burst + .25) this.rest = .2 + R() * .35; else if (!g.auto && this.rest <= 0) this.rest = g.rate + R() * .3; if (g.scope) cmd.b |= B.aim; }
    if (foe && this.visible && this.throwAt <= 0) { this.throwAt = 7 + R() * 12; if (p.nades > 0 && dist > 8 && dist < 19 && !melee && (!e.kind || R() < .3)) { cmd.b |= B.nade; cmd.pitch = .32 + (dist - 12) * .02; } }
    // ---- not getting anywhere? hop, then think again
    this.check -= dt; if (this.check <= 0) { this.check = .8; const moved = Math.hypot(p.x - this.px, p.z - this.pz); this.px = p.x; this.pz = p.z; if (this.path?.length && moved < .5) { cmd.b |= B.jump; this.plan = 0; } else if (this.visible && !melee && R() < .07) cmd.b |= B.jump; }
    return cmd;
  }
  pad(p, game, kinds, far) { let best = null, d = far; game.pads.forEach((q) => { if (!q.up || !kinds.includes(q.kind)) return; const l = Math.hypot(q.x - p.x, q.z - p.z); if (l < d) { d = l; best = [q.x, q.z]; } }); return best; }
}
