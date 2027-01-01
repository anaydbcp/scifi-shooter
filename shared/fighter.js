// One fighter moving and shooting for one command. The browser runs this to predict, the server runs it to decide,
// so it may only depend on the fighter, the command and the world.
import { STEP, BODY, MOVE, WEAPONS, W, B, GRENADE } from './config.js';

export const fresh = () => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: true, yaw: 0, pitch: 0, duck: 0, slide: 0, rest: 0,
  slot: 0, last: 0, guns: [W.sniper, W.pistol, W.grenade], mags: WEAPONS.map((w) => w.mag),
  cool: 0, load: 0, bloom: 0, nades: GRENADE.start, toss: 0, held: 0, aim: 0, sprint: 0, seq: 0,
});
const KEEP = Object.keys(fresh());
export const copy = (from, to = {}) => { for (const k of KEEP) to[k] = Array.isArray(from[k]) ? from[k].slice() : from[k]; return to; };
/** One of the body's heights, somewhere between standing and crouched. */
export const tall = (p, k) => BODY[k] + (BODY.low[k] - BODY[k]) * (p.duck || 0);
export const gun = (p) => WEAPONS[p.guns[p.slot]];

/** Small repeatable random numbers, so a shot scatters the same on both sides. */
export function dice(a, b) { let s = (Math.imul(a + 17, 73856093) ^ Math.imul(b + 29, 19349663)) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const facing = (yaw, pitch) => { const c = Math.cos(pitch); return [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c]; };

/** cmd: { s: number, x, z: -1..1, yaw, pitch, b: buttons, w: wanted slot or -1 }. does(kind, data) hears about shots. */
export function step(p, cmd, world, does = null) {
  const dt = STEP, b = cmd.b; p.seq = cmd.s; p.yaw = cmd.yaw; p.pitch = Math.max(-1.45, Math.min(1.45, cmd.pitch)); const pressed = b & ~p.held; p.held = b;
  // ---- weapon in hand
  p.cool = Math.max(0, p.cool - dt); p.toss = Math.max(0, p.toss - dt);
  if (cmd.w >= 0 && cmd.w < 3 && cmd.w !== p.slot && p.guns[cmd.w] >= 0 && (cmd.w !== W.grenade || p.nades > 0)) { if (p.slot !== W.grenade) p.last = p.slot; p.slot = cmd.w; p.load = 0; p.cool = Math.max(.22, Math.min(p.cool, .5)); p.bloom = 0; does?.('draw'); }
  let g = gun(p); p.bloom = Math.max(0, p.bloom - dt * .11);
  if (p.load > 0) { p.load -= dt; if (p.load <= 0) { p.load = 0; p.mags[p.slot] = g.mag; } }
  else if (g.reload && p.mags[p.slot] < g.mag && ((pressed & B.reload) || (p.mags[p.slot] === 0 && p.cool <= 0))) { p.load = g.reload; does?.('reload'); }
  // ---- walking
  let x = Math.max(-1, Math.min(1, cmd.x)), z = Math.max(-1, Math.min(1, cmd.z)); const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
  p.aim = b & B.aim && g.kind === 'gun' ? 1 : 0; const ran = p.sprint; p.sprint = b & B.sprint && z > .3 && !p.aim && !(b & B.fire) && !p.load && !(b & B.crouch) ? 1 : 0;
  // ---- crouching, and sliding when it starts from a sprint
  p.rest = Math.max(0, p.rest - dt); if (pressed & B.crouch && ran && p.ground && p.rest <= 0) { const v = Math.hypot(p.vx, p.vz); if (v > MOVE.walk) { p.slide = MOVE.slide; p.vx *= MOVE.slideSpeed / v; p.vz *= MOVE.slideSpeed / v; does?.('slide'); } }
  if (p.slide > 0) { p.slide = Math.max(0, p.slide - dt); if (!p.ground || Math.hypot(p.vx, p.vz) < MOVE.crouch) p.slide = 0; if (!p.slide) p.rest = MOVE.slideRest; }
  const low = b & B.crouch || p.slide > 0 || (p.duck > 0 && !world.roomy(p, BODY.h)); p.duck = low ? Math.min(1, p.duck + dt * MOVE.duck) : Math.max(0, p.duck - dt * MOVE.duck);
  const top = (low ? MOVE.crouch : p.aim ? MOVE.aim : p.sprint ? MOVE.sprint : MOVE.walk), s = Math.sin(p.yaw), c = Math.cos(p.yaw), wx = (s * z - c * x) * top, wz = (c * z + s * x) * top;
  if (p.slide > 0) { const k = 1 - MOVE.slideDrag * dt; p.vx *= k; p.vz *= k; } else if (p.ground) { const k = Math.max(0, 1 - MOVE.friction * dt); p.vx *= k; p.vz *= k; }
  const ax = wx - p.vx, az = wz - p.vz, a = Math.hypot(ax, az), most = (p.slide > 0 ? 0 : p.ground ? MOVE.ground : (l > .05 ? MOVE.air : 0)) * dt; if (a > 1e-6) { const k = Math.min(1, most / a); p.vx += ax * k; p.vz += az * k; }
  if (b & B.jump && p.ground && (p.duck === 0 || world.roomy(p, BODY.h))) { p.vy = MOVE.jump; p.ground = false; does?.('jump'); }
  p.vy = Math.max(-30, p.vy - MOVE.gravity * dt); const falling = p.vy, was = p.ground; world.move(p, dt, tall(p, 'h')); if (!was && p.ground && falling < -4) does?.('land', falling);
  if (p.ground) for (const l of world.lifts) if (Math.hypot(p.x - l.x, p.z - l.z) < l.r && p.y < l.y + .1 && p.y > l.y - .1) { p.vy = MOVE.lift; p.ground = false; p.slide = 0; does?.('lift'); }
  // ---- shooting
  if ((pressed & B.nade || (g.kind === 'throw' && pressed & B.fire)) && p.nades > 0 && p.toss <= 0) { p.nades--; p.toss = GRENADE.rate; p.cool = Math.max(p.cool, .5); p.load = 0; does?.('nade'); }
  else if (g.kind === 'throw') { if (p.nades <= 0 && p.toss <= 0) { p.slot = p.last; p.cool = Math.max(p.cool, .3); does?.('draw'); } }
  else if (b & B.fire && (g.auto || pressed & B.fire || cmd.f) && p.cool <= 0 && p.load <= 0) {
    if (p.mags[p.slot] > 0) {
      p.mags[p.slot]--; p.cool = g.rate; const wide = spread(p, g); p.bloom = Math.min(g.top, p.bloom + g.bloom); does?.('fire', { w: p.guns[p.slot], wide });
    }
  }
}
/** How far shots stray right now, in radians. */
export function spread(p, g = gun(p)) { if (g.scope && p.aim) return p.ground ? 0 : .03; const m = Math.min(1, Math.hypot(p.vx, p.vz) / MOVE.walk); return (g.spread + p.bloom) * (p.aim ? .45 : 1) * (1 - p.duck * .25) * (1 + m * .6) * (p.ground ? 1 : 1.8); }

/** Where the eyes are: every shot starts here and goes where you look. */
export const eye = (p) => [p.x, p.y + tall(p, 'eye'), p.z];
/** Turn a direction a little, by chance. */
export function stray(d, wide, rnd) { if (!wide) return d; const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * wide; const u = Math.hypot(d[0], d[2]) > 1e-4 ? [d[2], 0, -d[0]] : [1, 0, 0], l = Math.hypot(...u); u[0] /= l; u[2] /= l; const v = [d[1] * u[2], d[2] * u[0] - d[0] * u[2], -d[1] * u[0]]; const x = Math.cos(a) * r, y = Math.sin(a) * r, o = [0, 1, 2].map((i) => d[i] + u[i] * x + v[i] * y), m = Math.hypot(...o); return o.map((q) => q / m); }

/** Distance at which a ray meets a fighter at (x,y,z), crouched by duck (0 to 1), or -1. out.head says where. */
export function strike(o, d, x, y, z, duck, out) {
  let best = -1; out.head = false; const p = { duck }, hy = y + tall(p, 'head'), r = BODY.headR, lx = o[0] - x, ly = o[1] - hy, lz = o[2] - z;
  const b = lx * d[0] + ly * d[1] + lz * d[2], c = lx * lx + ly * ly + lz * lz - r * r, q = b * b - c; if (q >= 0) { const t = -b - Math.sqrt(q); if (t >= 0) { best = t; out.head = true; } else if (c < 0) { best = 0; out.head = true; } }
  const R = BODY.wide, a = d[0] * d[0] + d[2] * d[2], e = lx * d[0] + lz * d[2], f = lx * lx + lz * lz - R * R, top = y + tall(p, 'top'), low = y + .02;
  if (a > 1e-8) { const s = e * e - a * f; if (s >= 0) { const w = Math.sqrt(s); let t0 = (-e - w) / a, t1 = (-e + w) / a; if (Math.abs(d[1]) > 1e-8) { const p = (low - o[1]) / d[1], m = (top - o[1]) / d[1]; t0 = Math.max(t0, Math.min(p, m)); t1 = Math.min(t1, Math.max(p, m)); } else if (o[1] < low || o[1] > top) t1 = -1; if (t1 >= 0 && t0 <= t1) { const t = Math.max(0, t0); if (best < 0 || t < best) { best = t; out.head = false; } } } }
  return best;
}
