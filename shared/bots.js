// What a computer-played fighter decides to press.
import { WEAPONS, B, BODY, STEP, GRENADE } from './config.js';
import { gun, eye, tall } from './fighter.js';

export const SKILL = {
  easy: { react: .8, wobble: .1, turn: 3.8, hurt: .45 },
  normal: { react: .5, wobble: .062, turn: 5.5, hurt: .62 },
  hard: { react: .26, wobble: .032, turn: 9, hurt: .9 },
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LIKES = { sniper: 26, pistol: 11 };

export class Brain {
  constructor(skill = 'normal', rnd = Math.random) { this.rnd = rnd; this.s = SKILL[skill] || SKILL.normal; this.reset(); }
  reset() { this.foe = null; this.seen = 0; this.look = 0; this.visible = false; this.last = null; this.path = null; this.plan = 0; this.side = 1; this.swap = 0; this.wx = this.wy = 0; this.still = 0; this.px = this.pz = 0; this.check = 0; this.hop = false; this.rest = 0; this.throwAt = 5 + this.rnd() * 8; this.goal = null; }

  /** dt seconds have passed; returns the command template to run until next time. */
  think(e, game, dt) {
    const p = e.p, w = game.world, R = this.rnd, t = game.now / 1000, cmd = { x: 0, z: 0, yaw: p.yaw, pitch: p.pitch, b: 0, w: -1, f: true }; this.look -= dt; this.plan -= dt; this.swap -= dt; this.rest -= dt; this.throwAt -= dt;
    // ---- who to fight
    if (this.look <= 0) {
      this.look = .25 + R() * .2; let best = null, cost = 1e9; const from = eye(p);
      for (const o of game.fighters.values()) { if (o === e || !o.alive || !game.foes(e, o) || (o.safe > game.now)) continue; const d = Math.hypot(o.p.x - p.x, o.p.y - p.y, o.p.z - p.z); let c = d; const near = d < 55 && (w.sees(from, [o.p.x, o.p.y + tall(o.p, 'top') * .8, o.p.z]) || w.sees(from, [o.p.x, o.p.y + tall(o.p, 'head'), o.p.z])); if (!near) c += 60; if (o === this.foe) c -= 5; if (c < cost) { cost = c; best = o; this.can = near; } }
      const had = this.visible; if (best !== this.foe) { this.seen = 0; this.foe = best; } this.visible = !!best && this.can; if (this.visible && !had) this.seen = 0; if (this.visible) this.last = [best.p.x, best.p.z, best.p.y];
      this.wx = (R() - .5) * 2 * this.s.wobble; this.wy = (R() - .5) * 2 * this.s.wobble;
    }
    const foe = this.foe?.alive ? this.foe : null, g = gun(p); if (!foe) this.visible = false; if (this.visible) this.seen += dt;
    const dist = foe ? Math.hypot(foe.p.x - p.x, foe.p.z - p.z) : 99;
    // ---- which gun
    if (this.swap <= 0) { this.swap = 1.2; let s = dist < (p.slot === 1 ? 17 : 12) ? 1 : 0; if (this.visible && p.mags[s] === 0 && p.mags[1 - s] > 0) s = 1 - s; if (s !== p.slot) cmd.w = s; }
    if (!this.visible && g.reload && p.mags[p.slot] < g.mag * .5 && !p.load) cmd.b |= B.reload;
    // ---- where to go
    const like = LIKES[g.id] ?? 12;
    if (this.plan <= 0 || (this.path && !this.path.length)) {
      this.plan = .8 + R() * .5; let to = null;
      if (e.hp < e.max * .45) to = this.pad(p, game, ['health'], 30);
      if (!to && foe && this.last && !(this.visible && dist < like * 1.15)) to = this.last;
      if (!to && !this.visible) { if (!this.goal || Math.hypot(this.goal[0] - p.x, this.goal[1] - p.z) < 2.5 || R() < .06) { const from = R() < .28 ? w.high : w.open; this.goal = from[(R() * from.length) | 0]; }; to = this.goal; }
      if (to && this.last && !this.visible && Math.hypot(this.last[0] - p.x, this.last[1] - p.z) < 2) this.last = null;
      this.path = to ? w.path(p.x, p.z, to[0], to[1], p.y, to[2] || 0) : null; if (R() < .45) this.side = -this.side;
    }
    let mx = 0, mz = 0; while (this.path?.length && Math.hypot(this.path[0][0] - p.x, this.path[0][1] - p.z) < .55) this.path.shift();
    if (this.path?.length) { mx = this.path[0][0] - p.x; mz = this.path[0][1] - p.z; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l; }
    else if (foe && this.visible) { const a = Math.atan2(foe.p.x - p.x, foe.p.z - p.z), back = dist < like * .45 ? -.7 : 0, s = this.side; mx = Math.sin(a) * back - Math.cos(a) * s; mz = Math.cos(a) * back + Math.sin(a) * s; if (!w.clear(p.x, p.z, p.x + mx * 1.1, p.z + mz * 1.1, p.y)) { this.side = -this.side; mx = mz = 0; } }
    // ---- where to look
    let yaw = p.yaw, pitch = 0; if (foe && this.visible) { const tx = foe.p.x, tz = foe.p.z, ty = foe.p.y + tall(foe.p, 'top') * .8; yaw = Math.atan2(tx - p.x, tz - p.z) + this.wx; pitch = Math.atan2(ty - (eye(p)[1]), Math.max(.6, dist)) + this.wy * .6; } else if (mx || mz) yaw = Math.atan2(mx, mz);
    const turn = this.s.turn * dt, dy = wrap(yaw - p.yaw), dp = pitch - p.pitch; cmd.yaw = p.yaw + Math.max(-turn, Math.min(turn, dy * .5)); cmd.pitch = p.pitch + Math.max(-turn, Math.min(turn, dp * .5));
    const s = Math.sin(cmd.yaw), c = Math.cos(cmd.yaw); cmd.z = mx * s + mz * c; cmd.x = -mx * c + mz * s; if (!this.visible && cmd.z > .8) cmd.b |= B.sprint;
    // ---- pull the trigger
    const off = Math.abs(wrap(yaw - cmd.yaw)) * Math.max(3, dist);
    if (foe && this.visible && this.seen > this.s.react && off < .9 && dist < 55) { if (this.rest <= 0) cmd.b |= B.fire; if (this.rest <= 0) this.rest = g.rate + R() * .3; if (g.scope) cmd.b |= B.aim; }
    if (foe && this.visible && this.throwAt <= 0) { this.throwAt = 7 + R() * 12; if (p.nades > 0 && dist > 8 && dist < 19) { cmd.b |= B.nade; cmd.pitch = .32 + (dist - 12) * .02; } }
    // snipers settle down low, and now and then a runner slides in
    if (foe && this.visible && g.scope && dist > 15 && !this.path?.length) cmd.b |= B.crouch; else if (p.sprint && p.slide <= 0 && R() < dt * .12) this.dive = .7; if ((this.dive = (this.dive || 0) - dt) > 0) cmd.b |= B.crouch;
    // ---- not getting anywhere? hop, then think again
    this.check -= dt; if (this.check <= 0) { this.check = .8; const moved = Math.hypot(p.x - this.px, p.z - this.pz); this.px = p.x; this.pz = p.z; if (this.path?.length && moved < .5) { cmd.b |= B.jump; this.plan = 0; } else if (this.visible && R() < .07) cmd.b |= B.jump; }
    return cmd;
  }
  pad(p, game, kinds, far) { let best = null, d = far; game.pads.forEach((q) => { if (!q.up || !kinds.includes(q.kind)) return; const l = Math.hypot(q.x - p.x, q.z - p.z); if (l < d) { d = l; best = [q.x, q.z, q.y]; } }); return best; }
}
