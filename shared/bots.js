// What a computer-played fighter decides to press.
import { WEAPONS, W, B, BODY, MOVE, KNIFE } from './config.js';
import { gun, eye, canDash } from './fighter.js';
import { GO, LUNGE } from './world.js';

export const SKILL = {
  easy: { react: .8, wobble: .1, turn: 3.8, hurt: .32, dodge: .3, parry: .12 },
  normal: { react: .5, wobble: .062, turn: 5.5, hurt: .42, dodge: .8, parry: .3 },
  hard: { react: .26, wobble: .032, turn: 9, hurt: .7, dodge: 1.8, parry: .6 },
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// The distance each weapon likes to fight at, and where one takes over from the next
const LIKES = { sniper: 26, pistol: 12, knife: 1.8 }, NEAR = 3.6, FAR = 23;

export class Brain {
  constructor(skill = 'normal', rnd = Math.random) { this.rnd = rnd; this.s = SKILL[skill] || SKILL.normal; this.reset(); }
  reset() { this.foe = null; this.seen = 0; this.look = 0; this.visible = false; this.last = null; this.path = null; this.plan = 0; this.side = 1; this.swap = 0; this.wx = this.wy = 0; this.px = this.pz = 0; this.check = 0; this.rest = this.burst = 0; this.goal = null; this.leap = null; this.stood = null; this.wind = 0; this.saw = null; this.hurl = false; }

  /** dt seconds have passed; returns the command template to run until next time. */
  think(e, game, dt) {
    const p = e.p, w = game.world, R = this.rnd, cmd = { x: 0, z: 0, yaw: p.yaw, pitch: p.pitch, b: 0, w: -1, f: true }; this.look -= dt; this.plan -= dt; this.swap -= dt; this.rest -= dt; this.burst -= dt; if (p.ground || this.stood === null) this.stood = p.y;
    // ---- who to fight
    if (this.look <= 0) {
      this.look = .25 + R() * .2; let best = null, cost = 1e9; const from = eye(p);
      for (const o of game.fighters.values()) { if (o === e || !o.alive || !game.foes(e, o) || (o.safe > game.now)) continue; const d = Math.hypot(o.p.x - p.x, o.p.y - p.y, o.p.z - p.z); let c = d; const near = d < 60 && (w.sees(from, [o.p.x, o.p.y + BODY.top * .8, o.p.z]) || w.sees(from, [o.p.x, o.p.y + BODY.head, o.p.z])); if (!near) c += 60; if (o === this.foe) c -= 5; if (c < cost) { cost = c; best = o; this.can = near; } }
      const had = this.visible; if (best !== this.foe) { this.seen = 0; this.foe = best; } this.visible = !!best && this.can; if (this.visible && !had) this.seen = 0; if (this.visible && best.p.ground) this.last = [best.p.x, best.p.z, best.p.y];
      this.wx = (R() - .5) * 2 * this.s.wobble; this.wy = (R() - .5) * 2 * this.s.wobble;
    }
    const foe = this.foe?.alive ? this.foe : null, g = gun(p); if (!foe) this.visible = false; if (this.visible) this.seen += dt;
    const dist = foe ? Math.hypot(foe.p.x - p.x, foe.p.z - p.z) : 99;
    // ---- which weapon: the knife only for somebody right here, and the pistol again once it is thrown
    if (g.melee && !p.mags[p.slot]) this.swap = 0;
    if (this.swap <= 0) { this.swap = .8; const near = this.visible && !p.lost && Math.abs(foe.p.y - p.y) < .9 ? NEAR + (g.melee ? 2.5 : 0) : 0, far = FAR + (g.id === 'sniper' ? -3 : 0); let s = dist < near ? W.knife : dist < far ? W.pistol : W.sniper; if (this.visible && p.mags[s] === 0) s = [W.pistol, W.sniper].find((k) => p.mags[k] > 0) ?? s; if (this.visible && !p.lost && dist > 5 && dist < 16 && R() < .08) { s = W.knife; this.swap = 2; this.hurl = true; } if (s !== p.slot) cmd.w = s; }
    if (!this.visible && p.mags[p.slot] < g.mag * .5 && !p.load) cmd.b |= B.reload;
    // ---- where to go. Nobody changes their mind in mid-air
    const like = LIKES[g.id];
    if (!this.leap && p.ground && (this.plan <= 0 || (this.path && !this.path.length))) {
      this.plan = .8 + R() * .5; let to = null;
      if (e.hp < e.max * .45) to = this.pad(p, game, ['health'], 30);
      if (!to && foe && this.last && !(this.visible && dist < like * 1.15)) to = this.last;
      if (!to && !this.visible) { if (!this.goal || Math.hypot(this.goal[0] - p.x, this.goal[1] - p.z) < 2.5 || R() < .06) this.goal = w.open[(R() * w.open.length) | 0]; to = this.goal; }
      if (to && this.last && !this.visible && Math.hypot(this.last[0] - p.x, this.last[1] - p.z) < 2) this.last = null;
      this.path = to ? w.path(p.x, p.z, to[0], to[1], p.y, to[2] || 0) : null; if (R() < .45) this.side = -this.side;
    }
    let mx = 0, mz = 0;
    if (this.leap) [mx, mz] = this.fly(p, w, cmd);
    else if (!p.ground && w.floor(p.x, p.z, p.y + BODY.step) < p.y - 7) [mx, mz] = this.rescue(p, w, cmd);
    else if (g.melee && foe && this.visible && dist < 7 && Math.abs(foe.p.y - p.y) < .6 && this.safe(p, w, foe.p.x - p.x, foe.p.z - p.z, dist)) {
      // straight at them, then round them; back off while the knife is away
      const ux = (foe.p.x - p.x) / (dist || 1), uz = (foe.p.z - p.z) / (dist || 1), on = p.mags[0] && !p.stun ? (dist > 1.9 ? 1 : dist < 1.2 ? -.4 : .1) : -.8, s = this.side * (dist > 3 ? .25 : .8); this.path = null; mx = ux * on - uz * s; mz = uz * on + ux * s; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
      if (!this.safe(p, w, mx, mz, 1.7)) { this.side = -this.side; mx = mz = 0; } else if (canDash(p) && on === 1 && dist > 4 && R() < dt * this.s.dodge * 2 && this.safe(p, w, mx, mz, 6.4)) cmd.b |= B.dash;
    }
    else {
      while (this.path?.length && this.path[0][3] === GO.walk && Math.hypot(this.path[0][0] - p.x, this.path[0][1] - p.z) < (this.path[1]?.[3] ? .2 : .5)) this.path.shift();
      const to = this.path?.[0];
      if (to && to[3] !== GO.walk) { if (p.ground) { this.leap = { x: to[0], z: to[1], y: to[2], how: to[3], pad: to[4], t: 0, up: p.y }; this.path.shift(); [mx, mz] = this.fly(p, w, cmd); } }
      else if (to) { [mx, mz] = aim(p, to[0], to[1], !!this.path[1]?.[3]); if (!this.visible && canDash(p) && R() < dt * .7 && Math.hypot(to[0] - p.x, to[1] - p.z) > 7 && this.safe(p, w, mx, mz, 6.4)) cmd.b |= B.dash; }
      else if (foe && this.visible) {
        const a = Math.atan2(foe.p.x - p.x, foe.p.z - p.z), back = dist < like * .45 ? -.7 : 0, s = this.side; mx = Math.sin(a) * back - Math.cos(a) * s; mz = Math.cos(a) * back + Math.sin(a) * s; const l = Math.hypot(mx, mz); mx /= l; mz /= l; if (!this.safe(p, w, mx, mz, 1.7)) { if (p.ground) this.side = -s; mx = mz = 0; }
        // out of the line of fire, sharply
        if ((mx || mz) && canDash(p) && R() < dt * this.s.dodge * (game.now - e.hurtAt < 500 ? 3 : .5) && this.safe(p, w, mx, mz, 6.4)) cmd.b |= B.dash;
      }
      // an edge is deadly: stop, and think again
      if ((mx || mz) && p.ground && w.floor(p.x + mx * .5, p.z + mz * .5, p.y + BODY.step, .2) < p.y - BODY.step) { cmd.b &= ~B.dash; const k = w.spot(p.x, p.z, p.y), o = w.node[k]; [mx, mz] = o ? aim(p, o.x, o.z, true) : [0, 0]; if (to) this.plan = Math.min(this.plan, .15); }
    }
    // ---- where to look
    let yaw = p.yaw, pitch = 0; if (foe && this.visible) { yaw = Math.atan2(foe.p.x - p.x, foe.p.z - p.z) + this.wx; pitch = Math.atan2(foe.p.y + BODY.top * .8 - eye(p)[1], Math.max(.6, dist)) + this.wy * .6; if (g.melee && dist > 4) { const t = dist / KNIFE.speed; yaw = Math.atan2(foe.p.x + foe.p.vx * t - p.x, foe.p.z + foe.p.vz * t - p.z) + this.wx * .6; pitch += .5 * KNIFE.gravity * t * t / dist; } } else if (mx || mz) yaw = Math.atan2(mx, mz);
    const turn = this.s.turn * dt, dy = wrap(yaw - p.yaw), dp = pitch - p.pitch; cmd.yaw = p.yaw + Math.max(-turn, Math.min(turn, dy * .5)); cmd.pitch = p.pitch + Math.max(-turn, Math.min(turn, dp * .5));
    const s = Math.sin(cmd.yaw), c = Math.cos(cmd.yaw); cmd.z = mx * s + mz * c; cmd.x = -mx * c + mz * s;
    // ---- pull the trigger
    const off = Math.abs(wrap(yaw - cmd.yaw)) * Math.max(3, dist);
    if (g.melee) this.duel(p, e, game, cmd, foe, dist, off, dt);
    else if (foe && this.visible && this.seen > this.s.react && off < .9 && dist < 60) {
      if (this.rest <= 0) { cmd.b |= B.fire; this.rest = g.rate + R() * .3; }
      if (g.scope && !this.leap) cmd.b |= B.aim;
    }
    // ---- not getting anywhere? Think again. And now and then a hop in a fight, where there is floor to land on
    this.check -= dt; if (this.check <= 0) { this.check = .8; const moved = Math.hypot(p.x - this.px, p.z - this.pz); this.px = p.x; this.pz = p.z; if (this.path?.length && moved < .3 && !this.leap) { this.plan = 0; this.goal = null; } else if (this.visible && !this.leap && p.ground && R() < .12 && ((!mx && !mz) || this.safe(p, w, mx, mz, 5.6))) cmd.b |= B.jump; }
    return cmd;
  }
  /** Knife in hand: parry what it sees coming, slash up close, throw from further off. */
  duel(p, e, game, cmd, foe, dist, off, dt) {
    const R = this.rnd, see = (key) => { if (this.saw === key) return false; this.saw = key; return R() < this.s.parry; };
    for (const b of game.blades) if (b.e !== e && game.foes(b.e, e)) { const dx = p.x - b.p[0], dz = p.z - b.p[2], d = Math.hypot(dx, dz); if (d < KNIFE.speed * .2 && (dx * b.v[0] + dz * b.v[2]) / (d * KNIFE.speed || 1) > .9 && see(b.id)) { cmd.b |= B.aim; cmd.yaw = Math.atan2(-dx, -dz); this.wind = 0; return; } }
    if (!foe || !this.visible) { this.wind = 0; return; } if (foe.p.blow > 0 && dist < KNIFE.reach + .4) { if (see(`${foe.id}:${foe.p.seq >> 4}`)) { cmd.b |= B.aim; this.wind = 0; return; } }
    if (this.wind > 0) { this.wind -= dt; if (this.wind > 0 || off > .6) { this.wind = Math.max(this.wind, .01); cmd.b |= B.fire; } else { this.wind = 0; this.rest = .5 + R(); } return; }
    if (this.seen < this.s.react || this.rest > 0 || !p.mags[0]) return;
    if (dist < KNIFE.reach - .3 && Math.abs(foe.p.y - p.y) < 1.5) { cmd.b |= B.fire; this.rest = .45 + R() * .5 + this.s.react * .5; } else if (dist > 5 && dist < 24 && off < 2) { if (this.hurl || R() < dt * 1.3) { this.hurl = false; this.wind = KNIFE.hold + .1 + R() * .4; cmd.b |= B.fire; } }
  }
  /** Floor all the way, this far in this direction? */
  safe(p, w, mx, mz, far) { const l = Math.hypot(mx, mz) || 1; return w.clear(p.x, p.z, p.x + mx / l * far, p.z + mz / l * far, this.stood); }
  /** From one floor to another: jump, steer, dash at the top if it takes one, and stop over the landing. */
  fly(p, w, cmd) {
    const l = this.leap, left = Math.hypot(l.x - p.x, l.z - p.z); l.t += STEPS; if (p.ground && l.off && Math.abs(p.y - l.y) <= BODY.step) { this.leap = null; return aim(p, l.x, l.z, true); }
    if (l.t > 3 || (p.ground && l.off && l.t > .3)) { this.leap = null; this.plan = 0; return [0, 0]; } if (!p.ground) l.off = true;
    if (l.how === GO.pad) { if (!p.fly) return l.off ? aim(p, l.x, l.z, true) : aim(p, l.pad.x, l.pad.z, true); return [0, 0]; }
    if (l.how === GO.drop) return aim(p, l.x, l.z, true);
    if (!l.off && l.how === GO.dash && p.dashWait > .3) { l.t = 0; return [0, 0]; }   // not before the dash is back
    if (!l.off) cmd.b |= B.jump; if (l.how === GO.high && l.off && p.more && p.vy < .6) cmd.b |= B.jump; if (p.y < l.y - 1 && p.vy < 0 && canDash(p)) return this.rescue(p, w, cmd);
    if (l.how === GO.dash && !p.spent) { if (l.off && p.vy < 1.2) { cmd.b |= B.dash; return aim(p, l.x, l.z, false); } const k = Math.max(0, left - LUNGE) / (left || 1); return aim(p, p.x + (l.x - p.x) * k, p.z + (l.z - p.z) * k, true); }
    return aim(p, l.x, l.z, true);
  }
  /** Falling past everything: back to the nearest floor, with a dash if there is one left. */
  rescue(p, w, cmd) { const k = w.spot(p.x, p.z, p.y); if (k < 0) return [0, 0]; const o = w.node[k], d = Math.hypot(o.x - p.x, o.z - p.z); if (p.vy < 0 && o.y > p.y - 1.2) { if (p.more) cmd.b |= B.jump; else if (canDash(p) && d > 1.5) cmd.b |= B.dash; } return aim(p, o.x, o.z, d < 1); }
  pad(p, game, kinds, far) { let best = null, d = far; game.pads.forEach((q) => { if (!q.up || !kinds.includes(q.kind)) return; const l = Math.hypot(q.x - p.x, q.z - p.z); if (l < d) { d = l; best = [q.x, q.z, q.y]; } }); return best; }
}
const STEPS = .05;
/** Keys to press to get there; stop: slow down in time to arrive exactly. */
function aim(p, x, z, stop) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < .06) return [0, 0]; const k = (stop ? Math.min(1, d / (MOVE.run * (p.ground ? .05 : .09))) : 1) / d; return [dx * k, dz * k]; }
