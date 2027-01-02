// One fighter moving and shooting for one command. The browser runs this to predict, the server runs it to decide,
// so it may only depend on the fighter, the command and the world.
import { STEP, BODY, MOVE, READY, WEAPONS, W, KNIFE, CRATE, B } from './config.js';

// dash: seconds of it left. dashWait: seconds until the next. spent: used since the feet last touched the floor.
// edge: seconds left in which a jump still counts after walking off. hop, want: a jump or a click waiting for its moment.
// fly: a launch pad is carrying you. leapt: in the air by a jump, a climb or a launch pad, and not by walking off something: rails let you over. more: jumps left in the air. vault: seconds left to get over an edge at height vh, going (ux, uz).
// Knife: blow: seconds until the slash lands. guard: seconds of parry left.
// rest: until the next parry. stun: after being parried, when nothing works.
export const fresh = () => ({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: true, yaw: 0, pitch: 0, dash: 0, dashWait: 0, spent: 0, edge: 0, hop: 0, fly: 0, leapt: 0, more: 1, vault: 0, vh: 0, ux: 0, uz: 0,
  slot: 0, guns: [0, 1, 2], mags: [0, 1, 2].map((w) => WEAPONS[w].mag), cool: 0, load: 0, bloom: 0, held: 0, want: 0, aim: 0, seq: 0, blow: 0, guard: 0, rest: 0, stun: 0,
});
const KEEP = Object.keys(fresh());
export const copy = (from, to = {}) => { for (const k of KEEP) to[k] = Array.isArray(from[k]) ? from[k].slice() : from[k]; return to; };
export const gun = (p) => WEAPONS[p.guns[p.slot]];
/** A gun out of a crate: it takes the second place, full, and you hold it at once. */
export function equip(p, w) { p.guns[1] = w; p.mags[1] = WEAPONS[w].mag; p.slot = 1; p.load = p.blow = p.guard = p.bloom = p.want = 0; p.cool = READY.draw; }
/** What crate i, with gun w in it, has for somebody whose second weapon is `side`: never the one they have already, but another in its place. */
export const offer = (w, side, i) => (w !== side ? w : w === W.shotgun ? W.smg : w === W.smg ? W.shotgun : w === W.pistol ? [W.shotgun, W.smg][i % 2] : w);
/** The crate in reach with something in it, or -1. crates: [{ x, y, z, w }], w: the gun in it, 0 for none. */
export function handy(p, crates) { let best = -1, near = CRATE.reach; crates.forEach((c, i) => { const d = Math.hypot(c.x - p.x, c.z - p.z); if (c.w && d < near && Math.abs(c.y - p.y) < 1.4) { near = d; best = i; } }); return best; }
export const canDash = (p) => p.dashWait <= 0 && !p.spent;

/** Small repeatable random numbers, so a shot scatters the same on both sides. */
export function dice(a, b) { let s = (Math.imul(a + 17, 73856093) ^ Math.imul(b + 29, 19349663)) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const facing = (yaw, pitch) => { const c = Math.cos(pitch); return [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c]; };

/** cmd: { s: number, x, z: -1..1, yaw, pitch, b: buttons, w: wanted slot or -1 }. does(kind, data) hears what happened. */
export function step(p, cmd, world, does = null) {
  const dt = STEP, b = cmd.b, pressed = b & ~p.held; p.seq = cmd.s; p.yaw = cmd.yaw; p.pitch = Math.max(-1.45, Math.min(1.45, cmd.pitch)); p.held = b;
  // ---- weapon in hand
  p.cool = Math.max(0, p.cool - dt); p.want = pressed & B.fire ? READY.early : Math.max(0, p.want - dt);
  if (cmd.w >= 0 && cmd.w < p.guns.length && cmd.w !== p.slot) { p.slot = cmd.w; p.load = p.blow = p.guard = 0; p.cool = Math.max(READY.draw, Math.min(p.cool, .5)); p.bloom = 0; if (!(pressed & B.fire)) p.want = 0; does?.('draw'); }
  const g = gun(p);
  if (p.load > 0) { p.load -= dt; if (p.load <= 0) { p.load = 0; p.mags[p.slot] = g.mag; } }
  else if (!g.melee && p.mags[p.slot] < g.mag && ((pressed & B.reload) || (p.mags[p.slot] === 0 && p.cool <= 0))) { p.load = g.reload; does?.('reload'); }
  p.guard = Math.max(0, p.guard - dt); p.rest = Math.max(0, p.rest - dt); p.stun = Math.max(0, p.stun - dt);
  p.aim = b & B.aim && !g.melee ? 1 : 0;
  // ---- which way the keys point, in the world
  let x = Math.max(-1, Math.min(1, cmd.x)), z = Math.max(-1, Math.min(1, cmd.z)); const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), keys = l > .05, dx = s * z - c * x, dz = c * z + s * x, v = Math.hypot(p.vx, p.vz);
  // ---- dash: flat and straight, along the keys or else ahead
  p.dashWait = Math.max(0, p.dashWait - dt); if (p.ground) { p.fly = p.leapt = 0; p.more = 1; if (p.dash <= 0) p.spent = 0; }
  if (pressed & B.dash && canDash(p) && p.vault <= 0) { const k = MOVE.dash / (keys ? Math.hypot(x, z) : 1); p.vx = (keys ? dx : s) * k; p.vz = (keys ? dz : c) * k; p.vy = 0; p.dash = MOVE.dashTime; p.dashWait = MOVE.dashWait; p.spent = 1; p.fly = 0; does?.('dash'); }
  // ---- running. In the air you keep the speed you left the floor with, and only steer it
  else if (p.dash <= 0) {
    const top = p.fly || (p.aim && p.ground) ? MOVE.aim : p.aim ? Math.max(MOVE.aim, Math.min(v, MOVE.run)) : MOVE.run;
    if (p.ground) { const k = 1 - MOVE.friction * dt; p.vx *= k; p.vz *= k; }
    if (p.fly) { p.vx += dx * MOVE.drift * dt; p.vz += dz * MOVE.drift * dt; const n = Math.hypot(p.vx, p.vz), most = Math.max(v, top); if (n > most) { p.vx *= most / n; p.vz *= most / n; } }
    else { const ax = dx * top - p.vx, az = dz * top - p.vz, a = Math.hypot(ax, az), most = (p.ground ? MOVE.ground : keys ? MOVE.air : MOVE.brake) * dt; if (a > 1e-6) { const k = Math.min(1, most / a); p.vx += ax * k; p.vz += az * k; } }
  }
  // ---- jumping: a little late or a little early still counts, and a press during a dash waits for its end
  if (p.dash <= 0) p.edge = p.ground ? MOVE.late : Math.max(0, p.edge - dt);
  const was0 = p.ground; p.hop = pressed & B.jump ? MOVE.early : p.dash > 0 ? p.hop : Math.max(0, p.hop - dt);
  if (p.dash <= 0) { if ((p.hop > 0 && p.edge > 0) || (b & B.jump && p.ground)) { p.vy = MOVE.jump; p.leapt = 1; p.ground = false; p.edge = p.hop = 0; does?.('jump'); }
    // once more in the air, unless the floor is so near that the press is meant for the next jump
    else if (p.hop > 0 && !p.ground && p.edge <= 0 && p.more > 0 && p.vault <= 0 && !(p.vy < 0 && p.y - world.floor(p.x, p.z, p.y + .01) < -p.vy * MOVE.early)) { p.more = 0; p.leapt = 1; p.hop = p.fly = 0; p.vy = MOVE.again; if (keys) { const k = MOVE.run / Math.max(1, Math.hypot(x, z)); p.vx = dx * k; p.vz = dz * k; } does?.('again'); }
    p.vy = Math.max(-30, p.vy - (p.vy > 0 ? MOVE.gravity : MOVE.fall) * dt); }
  // ---- over an edge: straight up its side, then onto it. In the air it is enough to push towards one
  if (p.vault <= 0 && keys && p.dash <= 0 && (was0 ? pressed & B.jump : p.vy < 3.5)) { const n = Math.hypot(dx, dz), top = world.ledge(p, dx / n, dz / n, MOVE.vault); if (top !== null) { p.vault = .5; p.leapt = 1; p.vh = top; p.ux = dx / n; p.uz = dz / n; p.ground = false; p.fly = p.hop = p.edge = 0; does?.('vault'); } }
  if (p.vault > 0) { p.vault = Math.max(0, p.vault - dt); const up = p.vh - p.y; if (up > 1e-6) { p.vx = p.vz = 0; p.vy = Math.min(MOVE.climb, up / dt); } else { p.vx = p.ux * MOVE.run; p.vz = p.uz * MOVE.run; p.vy = 0; } }
  const falling = p.vy, was = p.ground; world.move(p, dt, BODY.h); if (!was && p.ground && falling < -4) does?.('land', falling);
  if (p.vault > 0 && p.y >= p.vh - 1e-6 && world.floor(p.x, p.z, p.y + .05, BODY.r * .5) >= p.vh - .01) { p.y = p.vh; p.vy = p.vault = 0; p.ground = true; p.more = 1; p.spent = 0; }
  if (p.dash > 0) { p.dash -= dt; if (p.dash < 1e-6) { p.dash = 0; const n = Math.hypot(p.vx, p.vz); if (n > MOVE.run) { p.vx *= MOVE.run / n; p.vz *= MOVE.run / n; } } }   // ends at running speed, not in a glide
  if (p.ground) for (const q of world.lifts) if (Math.hypot(p.x - q.x, p.z - q.z) < q.r && Math.abs(p.y - q.y) < .1) { p.vx = q.vx; p.vy = q.vy; p.vz = q.vz; p.fly = p.leapt = 1; p.ground = false; p.dash = p.edge = p.hop = p.spent = 0; does?.('lift'); break; }
  // ---- shooting
  if (g.melee) knife(p, pressed, g, does);
  else if (p.stun <= 0 && (p.want > 0 || (b & B.fire && (cmd.f || g.auto))) && p.cool <= 0 && p.load <= 0 && p.mags[p.slot] > 0) { p.want = 0; p.mags[p.slot]--; p.cool = g.rate; const wide = spread(p, g); p.bloom = Math.min(g.top, p.bloom + g.bloom); does?.('fire', { w: p.guns[p.slot], wide }); }
  else if (p.cool <= 0) p.bloom = Math.max(0, p.bloom - dt * READY.settle);   // the trigger rests
}
/** Slash on the click, parry on the other button. */
function knife(p, pressed, g, does) {
  if (p.blow > 0) { p.blow -= STEP; if (p.blow < 1e-6) { p.blow = 0; does?.('slash'); } }
  if (p.stun > 0) { p.want = 0; return; }
  if (pressed & B.aim && p.rest <= 0 && p.blow <= 0) { p.guard = KNIFE.guard; p.rest = KNIFE.rest; p.want = 0; p.cool = Math.max(p.cool, KNIFE.guard); does?.('parry'); return; }
  if (p.guard <= 0 && p.want > 0 && p.cool <= 0) { p.want = 0; p.cool = g.rate; p.blow = KNIFE.blow; does?.('swing'); }
}
/** Can a slash from o along d reach a fighter standing at (x,y,z)? The distance, or -1. */
export function cut(o, d, x, y, z) { const ty = Math.max(y + .3, Math.min(y + BODY.top, o[1])), v = [x - o[0], ty - o[1], z - o[2]], l = Math.hypot(...v); if (l > KNIFE.reach) return -1; return l < .6 || (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l > Math.cos(KNIFE.wide) ? l : -1; }

/** How far shots stray right now, in radians. */
export function spread(p, g = gun(p)) { if (g.scope && p.aim) return p.ground ? 0 : .012; const m = Math.min(1, Math.hypot(p.vx, p.vz) / MOVE.run); return (g.spread + p.bloom) * (p.aim ? .45 : 1) * (1 + m * .2) * (p.ground ? 1 : 1.25); }

/** Where the eyes are: every shot starts here and goes where you look. */
export const eye = (p) => [p.x, p.y + BODY.eye, p.z];
/** Turn a direction a little, by chance. */
export function stray(d, wide, rnd) { if (!wide) return d; const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * wide; const u = Math.hypot(d[0], d[2]) > 1e-4 ? [d[2], 0, -d[0]] : [1, 0, 0], l = Math.hypot(...u); u[0] /= l; u[2] /= l; const v = [d[1] * u[2], d[2] * u[0] - d[0] * u[2], -d[1] * u[0]]; const x = Math.cos(a) * r, y = Math.sin(a) * r, o = [0, 1, 2].map((i) => d[i] + u[i] * x + v[i] * y), m = Math.hypot(...o); return o.map((q) => q / m); }

/** Distance at which a ray meets a fighter at (x,y,z), or -1. out.head says where. */
export function strike(o, d, x, y, z, out) {
  let best = -1; out.head = false; const hy = y + BODY.head, r = BODY.headR, lx = o[0] - x, ly = o[1] - hy, lz = o[2] - z;
  const b = lx * d[0] + ly * d[1] + lz * d[2], c = lx * lx + ly * ly + lz * lz - r * r, q = b * b - c; if (q >= 0) { const t = -b - Math.sqrt(q); if (t >= 0 || c < 0) { out.head = true; return Math.max(0, t); } }   // through the head is a head shot, whatever it meets first
  const R = BODY.wide, a = d[0] * d[0] + d[2] * d[2], e = lx * d[0] + lz * d[2], f = lx * lx + lz * lz - R * R, top = y + BODY.top, low = y + .02;
  if (a > 1e-8) { const s = e * e - a * f; if (s >= 0) { const w = Math.sqrt(s); let t0 = (-e - w) / a, t1 = (-e + w) / a; if (Math.abs(d[1]) > 1e-8) { const p = (low - o[1]) / d[1], m = (top - o[1]) / d[1]; t0 = Math.max(t0, Math.min(p, m)); t1 = Math.min(t1, Math.max(p, m)); } else if (o[1] < low || o[1] > top) t1 = -1; if (t1 >= 0 && t0 <= t1) { const t = Math.max(0, t0); if (best < 0 || t < best) { best = t; out.head = false; } } } }
  return best;
}
