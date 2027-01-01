// Ties it together: one loop that reads the controls, predicts your fighter, plays everybody else back and draws.
import * as THREE from 'three';
import './style.css';
import { STEP, INTERP_MS, WEAPONS, W, B, F, MOVE, MODES, TEAMS, COLORS, GRENADE } from '../shared/config.js';
import { fresh, copy, step, gun, spread, eye, stray, strike, dice, facing, tall } from '../shared/fighter.js';
import { load } from './kit.js';
import { Hands } from './hands.js';
import { Stage } from './stage.js';
import { Actor } from './actors.js';
import { Effects } from './fx.js';
import { Online, Offline } from './net.js';
import { input, setup, read, calm, grab } from './input.js';
import { hud, $ } from './hud.js';
import { menu, hideMenu, pause, invited, wire } from './menu.js';
import { save } from './save.js';
import { sound, wake, listen } from './audio.js';

const canvas = $('#view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(save.fov, 1, .05, 650); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;   // every other frame is plenty
 renderer.toneMapping = THREE.ACESFilmicToneMapping;
const stage = new Stage(renderer, scene), fx = new Effects(scene), hands = new Hands(); hands.scene.environment = scene.environment; hands.scene.environmentIntensity = .5;
const S = { at: 'load', link: null, mode: 'ffa', code: '', me: 0, who: new Map(), actors: new Map(), board: null, world: null, p: null, was: null, pending: [], out: [], seq: 0, owed: 0, off: null, err: [0, 0, 0], hp: 100, max: 100, alive: false, back: 0, killer: '', paused: false, now: 0, fov: save.fov, duck: 0, tilt: 0, streak: 0, lastKill: 0, counted: false, phase: '', scoped: false, tick: 99 };
let doll = null, blast = null;
// The dead crumble into embers
Actor.ash = (a) => { if (Math.random() > .7) return; const b = Object.values(a.b), o = b[(Math.random() * b.length) | 0]; o.getWorldPosition(v3); fx.puff(v3.x, v3.y, v3.z, { vx: (Math.random() - .5) * .5, vy: .5 + Math.random() * .9, vz: (Math.random() - .5) * .5, drag: .6, len: .7 + Math.random() * .5, a: .022, b: .004, c: '#ffd08a', d: '#ff7a2e' }); };

function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(2, devicePixelRatio) * save.scale); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
function quality() { stage.shade(save.shadows, save.quality === 'high'); stage.detail(save.quality); size(); }
addEventListener('resize', size);

// ---- starting and leaving
function play({ mode, online, room }) {
  if (S.link) return; wake(); S.mode = mode; S.code = room || ''; const b = $('#menu .go'); if (b) { b.disabled = true; b.textContent = online ? 'Finding a match' : 'Starting'; } grab(); const hear = (m) => heard(m);
  S.link = online ? new Online({ mode, room, hear, lost: (text) => { leave(); menu(text); } }) : new Offline({ mode, hear });
}
function enter(m) {
  hideMenu(); dropDoll(); sound.music(false); sound.ambience(true); Object.assign(S, { at: 'play', me: m.id, mode: m.mode, code: m.code, pending: [], out: [], seq: 0, owed: 0, off: null, p: null, board: m.board, phase: '', counted: false, streak: 0, paused: false, tick: 99 }); S.who.clear(); setMap(m.map); m.pads.forEach((u, i) => stage.pad(i, !!u)); m.barrels.forEach((u, i) => stage.barrel(i, !!u)); people(m.who); input.live = true; calm(); hud.show(true); $('#touch').hidden = !input.touch; pause(false);
  if (m.code) { try { history.replaceState(null, '', `?room=${m.code}`); } catch { /* fine */ } } hud.news(m.code ? `Room ${m.code}. Press Esc to copy the invite link.` : MODES[m.mode].name); if (!input.locked && !input.touch) grab();
}
function leave() {
  S.link?.close(); S.link = null; for (const a of S.actors.values()) a.remove(); S.actors.clear(); S.p = null; fx.clear(); input.live = false; calm(); hud.show(false); hud.board(false); $('#touch').hidden = true; pause(false); S.paused = false; if (document.pointerLockElement) document.exitPointerLock(); if (location.search) history.replaceState(null, '', location.pathname); S.at = 'menu'; sound.low(false); sound.ambience(false); sound.music(true); setMap(0); dress(); menu('');
}
function hold(on) { if (S.at !== 'play') return; S.paused = on; if (S.link && !S.link.online) S.link.paused = on; pause(on, { code: S.code, online: S.link?.online }); calm(); if (on) { sound.open(); if (document.pointerLockElement) document.exitPointerLock(); } else { sound.close(); grab(); } }
function setMap(i) { if (S.world) { stage.pads.forEach((_, k) => stage.pad(k, true)); stage.barrels.forEach((_, k) => stage.barrel(k, true)); } else Actor.world = S.world = stage.build(i); fx.clear(); }

// ---- the figure on the front page, standing on the deck
const DOLL = { x: 1.9, y: 2.55, z: 2.2, yaw: .75 };
function dress() { doll ??= new Actor(scene, { name: '', color: 0, team: 0, teams: false, scale: 1, max: 100, self: true }); doll.calm = true; doll.hold(W.sniper); doll.snap(DOLL.x, DOLL.y, DOLL.z, DOLL.yaw); }
function dropDoll() { doll?.remove(); doll = null; }

// ---- what the server says
function heard(m) {
  if (m.t === 'hi') return enter(m); if (m.t !== 's' || S.at !== 'play') return; const here = performance.now(), off = m.n - here; S.off = S.off === null || off > S.off || Math.abs(off - S.off) > 400 ? off : S.off + (off - S.off) * .02;
  for (const e of m.v) event(e); const seen = new Set(); for (const r of m.e) { seen.add(r[0]); if (r[0] === S.me) { S.hp = r[6]; S.flags = r[8]; const a = !!(r[8] & F.alive); if (a !== S.alive) { S.alive = a; if (!a) { S.pending = []; S.out = []; } } } const a = S.actors.get(r[0]); if (!a) continue; if (r[0] === S.me) { a.hp = r[6]; if (a.alive !== S.alive) S.alive ? a.rise() : a.fall(); } else a.push(m.n, r); }
  for (const [id, a] of S.actors) if (!seen.has(id)) { a.remove(); S.actors.delete(id); } if (m.me) settle(m.me);
}
/** Take the server's word for where we are, then run the commands it has not seen yet on top. */
function settle(me) {
  S.back = me.back; if (!S.alive || !S.p) { S.p = copy(me); S.was = [me.x, me.y, me.z]; S.pending = []; S.err = [0, 0, 0]; S.seq = Math.max(S.seq, me.seq); return; }
  S.pending = S.pending.filter((c) => c.s > me.seq); const p = copy(me); for (const c of S.pending) step(p, c, S.world); const d = [S.p.x - p.x, S.p.y - p.y, S.p.z - p.z], l = Math.hypot(...d); if (l > 1e-4) { if (l < 2.5) { S.err = S.err.map((v, i) => v + d[i]); S.was = S.was.map((v, i) => v - d[i]); } else { S.err = [0, 0, 0]; S.was = [p.x, p.y, p.z]; } } S.p = p;
}
function people(list) {
  S.who.clear(); const mine = list.find((w) => w[0] === S.me), tdm = S.mode === 'tdm'; for (const [id, name, team, color, max, bot] of list) { const info = { id, name, team, color, scale: 1, max, bot: !!bot, self: id === S.me, teams: tdm, pal: id !== S.me && tdm && !!mine && team === mine[2] }; S.who.set(id, info); const a = S.actors.get(id); if (a) a.dress(info); else { const n = new Actor(scene, info); S.actors.set(id, n); n.snap(0, -20, 0, 0); } if (id === S.me) { S.max = max; hands.dress(info); } }
}
const coat = (i) => ({ name: i.self ? 'You' : i.name, color: S.mode === 'tdm' ? TEAMS[i.team].color : COLORS[i.color] });
function event(e) {
  const [k, id] = e, a = S.actors.get(id), who = S.who.get(id);
  if (k === 'f') { if (id === S.me || !a) return; a.fire(); const g = WEAPONS[e[2]], m = a.muzzle(), to = e[3]; sound.shot(g.id, m); if (g.scope) setTimeout(() => sound.bolt([a.x, a.y + 1.3, a.z]), 460); fx.flash(m, null, g.scope ? .34 : .2); fx.line(m, to, who?.pal ? '#8fd8ff' : '#ffb35a'); land(m, to); near(m, to); }
  else if (k === 'hurt') { const [, , by, , head, x, y, z] = e; a?.hurt(); fx.blood([x, y, z], head); if (id === S.me) { const o = S.actors.get(by); sound.hurt(); let t = null; if (o && by !== S.me && S.p) t = -(Math.atan2(o.x - S.p.x, o.z - S.p.z) - input.yaw); hud.hurt(t); fx.shake = Math.min(1, fx.shake + .12); } else if (by === S.me) { sound.hit(head); hud.hit(head, false); } }
  else if (k === 'kill') killed(e, a, who);
  else if (k === 'spawn') { a?.snap(...e.slice(2)); a?.rise(); if (id === S.me) { S.alive = true; S.p = null; S.err = [0, 0, 0]; S.pending = []; S.out = []; input.yaw = e[5]; input.pitch = 0; S.streak = 0; sound.respawn(); } }
  else if (k === 'shell') { fx.shell(id, e.slice(3, 6), e.slice(6, 9)); if (e[2] !== S.me) S.actors.get(e[2])?.toss(); } else if (k === 'boom') { blast = { x: e[2], z: e[4], t: performance.now() }; fx.endShell(id); fx.boom(e[2], e[3], e[4], e[5], cam.position); }
  else if (k === 'pad') stage.pad(id, !!e[2]); else if (k === 'barrel') stage.barrel(id, !!e[2]); else if (k === 'got') { if (id === S.me) sound.take(e[2]); }
  else if (k === 'who') people(id); else if (k === 'board') board(id); else if (k === 'map') setMap(id); else if (k === 'people') { hud.news('Players only. Scores start at 0.'); sound.horn(true); S.counted = false; } else if (k === 'swap') { if (id === S.me) hud.news('You switched sides to even the teams.'); }
}
function killed([, id, by, w, head], a, who) {
  const k = S.who.get(by); const from = blast && performance.now() - blast.t < 400 && w !== W.sniper && w !== W.pistol ? [blast.x, blast.z] : k && by !== id && S.actors.get(by) ? [S.actors.get(by).x, S.actors.get(by).z] : null, thrown = from && from[0] === blast?.x; if (a) { a.fall(from, thrown ? 5.5 : w === W.sniper ? 3.6 : 2.2); if (id !== S.me) sound.die([a.x, a.y + 1, a.z]); } if (!who) return; hud.feed({ by: k && by !== id ? coat(k) : undefined, to: coat(who), gun: WEAPONS[w]?.id, head, me: by === S.me || id === S.me });
  if (by === S.me && id !== S.me) { sound.kill(); hud.hit(head, true); const t = performance.now(); S.streak = t - S.lastKill < 4000 ? S.streak + 1 : 1; S.lastKill = t; if (S.streak > 1) sound.medal(S.streak); }
  if (id === S.me) { S.alive = false; S.pending = []; S.out = []; S.killer = k && by !== id ? `${k.name} got you` : 'You blew yourself up'; }
}
function board(b) { const was = S.phase; S.board = b; S.phase = b.phase; if (b.phase === 'over' && was && was !== 'over' && !S.counted) { S.counted = true; sound.horn(S.mode === 'tdm' ? b.best === S.who.get(S.me)?.team : b.best === S.me); } if (b.phase !== 'over') S.counted = false; }
function land(from, to) { const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]); if (d > 150) return; fx.spark(to, to[1] < .06 ? [0, 1, 0] : [(from[0] - to[0]) / d, .3, (from[2] - to[2]) / d]); sound.impact(to); }
/** Did somebody's shot pass close by? */
function near(a, b) { if (!S.p || !S.alive) return; const c = cam.position, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, t = ((c.x - a[0]) * d[0] + (c.y - a[1]) * d[1] + (c.z - a[2]) * d[2]) / l; if (t < 2 || t > l - .5) return; const q = d.map((v, i) => a[i] + v * t / l); if (Math.hypot(q[0] - c.x, q[1] - c.y, q[2] - c.z) < 1.8) sound.whiz(q); }

// ---- my own fighter
function mine(what, data) {
  const p = S.p; if (what === 'fire') {
    const g = WEAPONS[data.w], from = eye(p), r = stray(facing(p.yaw, p.pitch), data.wide, dice(S.me, p.seq)), t = aimed(from, r), end = from.map((q, k) => q + r[k] * t); hands.fire(); sound.shot(g.id); if (g.scope) setTimeout(() => S.alive && sound.bolt(), 460); const q = hands.tip(v3).applyQuaternion(cam.quaternion).add(cam.position), m = g.scope && p.aim ? [from[0] + r[0], from[1] - .2, from[2] + r[2]] : q.toArray(); fx.line(m, end, '#ffd39a'); if (!aimed.who) land(from, end); fx.glow(m); const k = g.kick * (p.aim ? .7 : 1); input.pitch = Math.min(1.45, input.pitch + k); S.recoil = (S.recoil || 0) + k * .75; input.yaw += (Math.random() - .5) * k * .5; fx.shake = Math.min(1, fx.shake + g.kick * 2);
  } else if (what === 'reload') sound.reload(gun(p).id); else if (what === 'draw') sound.draw(gun(p).id); else if (what === 'jump') sound.jump(); else if (what === 'lift') { sound.jump(); sound.throw(); } else if (what === 'land') { sound.land(data < -9); S.dip = Math.min(.16, -data * .011); hands.land = 1; } else if (what === 'nade') { hands.throw(); sound.pin(); setTimeout(() => sound.throw(), 200); } else if (what === 'slide') { sound.slide(); S.dip = .05; fx.burst(6, p.x, .1 + p.y, p.z, 1.4, { len: .4, a: .05, b: .12, c: '#ffffff', d: '#aab4c0' }); }
}
/** First thing along a line, as things look on this screen. */
function aimed(o, d) { let t = S.world.ray(...o, ...d, 220); const out = {}; aimed.who = null; for (const a of S.actors.values()) { if (a.info.self || !a.alive || a.info.pal) continue; const s = strike(o, d, a.x, a.y, a.z, a.duck || 0, out); if (s >= 0 && s < t) { t = s; aimed.who = a; } } return t; }
function command() {
  const c = read(!S.paused && (input.locked || input.touch)), cmd = { s: ++S.seq, x: c.x, z: c.z, yaw: Math.round(input.yaw * 1e4) / 1e4, pitch: Math.round(input.pitch * 1e4) / 1e4, b: c.b, w: c.w }; S.was = [S.p.x, S.p.y, S.p.z]; if (c.b & B.fire && !(S.p.held & B.fire) && gun(S.p).kind === 'gun' && S.p.mags[S.p.slot] === 0 && S.p.load <= 0) sound.empty(); step(S.p, cmd, S.world, mine); S.pending.push(cmd); if (S.pending.length > 90) S.pending.shift(); S.out.push([cmd.s, cmd.x, cmd.z, cmd.yaw, cmd.pitch, cmd.b, cmd.w]); if (S.out.length >= 3 || (cmd.b & B.fire && S.p.cool === gun(S.p).rate)) flush();
}
function flush() { if (!S.out.length) return; S.link.send({ t: 'i', n: Math.round(S.now - INTERP_MS), c: S.out }); S.out = []; }

input.on.swap = (d) => { const p = S.p; if (!p || !S.alive) return; let i = input.want >= 0 ? input.want : p.slot; do i = (i + (d > 0 ? 1 : 2)) % 3; while (i === W.grenade && !p.nades); input.want = i; };
input.on.unlock = () => { if (S.at === 'play' && !S.paused) hold(true); }; input.on.escape = () => { if (S.at === 'play') hold(!S.paused); }; input.on.touch = () => { $('#touch').hidden = S.at !== 'play'; };
canvas.addEventListener('click', () => { wake(); if (S.at === 'play' && !S.paused) grab(); });
// Sound may only start after a click or a key
for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { wake(); if (S.at === 'menu') sound.music(true); }, { once: true });
document.addEventListener('pointerover', (e) => { if (e.target.closest?.('.sheet button') && e.target !== document._over) { document._over = e.target; sound.hover(); } });
wire({ play, resume: () => hold(false), leave, quality });

// ---- drawing
const v3 = new THREE.Vector3(), SUN = stage.sun.position.clone().normalize(); let last = performance.now(), beat = false;
function frame(t) {
  requestAnimationFrame(frame); const ms = Math.min(250, Math.max(0, t - last)), dt = Math.min(.1, ms / 1000); last = t; if (S.at === 'load') return; if (S.link) S.link.update(ms); if (S.at === 'play') playing(dt, ms); else showing(dt, t); renderer.shadowMap.needsUpdate = (beat = !beat); renderer.autoClear = true; renderer.render(scene, cam); if (S.at === 'play' && S.arms) { renderer.autoClear = false; hands.render(renderer, cam.aspect); }
}
function showing(dt, t) { if (!doll) return; doll.flags = F.alive | F.ground; doll.update(dt); const d = DOLL, wide = innerWidth > innerHeight, a = d.yaw + .12 + Math.sin(t * .0002) * .1, r = wide ? 3.5 : 4.4; cam.fov = 42; cam.position.set(d.x + Math.sin(a) * r, d.y + 1.35, d.z + Math.cos(a) * r); cam.lookAt(d.x, d.y + (wide ? 1.05 : .3), d.z); if (wide) cam.translateX(-Math.min(1.05, cam.aspect * .55)); cam.updateProjectionMatrix(); stage.update(dt, cam.position); fx.update(dt, null, cam); }
function playing(dt, ms) {
  const still = S.paused && !S.link.online; if (still) dt = 0; S.now = S.off === null ? 0 : performance.now() + S.off; if (still) S.off -= ms; if (S.phase === 'over') S.out = [];
  const me = S.actors.get(S.me), p0 = S.p; if (S.alive && p0 && S.phase !== 'over' && !still) { S.owed = Math.min(.25, S.owed + ms / 1000); while (S.owed >= STEP && S.p) { S.owed -= STEP; command(); } } const p = S.p; if (S.recoil > 0) { const r = Math.min(S.recoil, S.recoil * dt * 9); S.recoil -= r; input.pitch -= r; }
  for (const k of [0, 1, 2]) S.err[k] *= Math.exp(-dt * 13); const u = S.owed / STEP, pos = p ? [S.was[0] + (p.x - S.was[0]) * u + S.err[0], S.was[1] + (p.y - S.was[1]) * u + S.err[1], S.was[2] + (p.z - S.was[2]) * u + S.err[2]] : [0, 0, 0];
  const g = p ? gun(p) : WEAPONS[0], scope = !!(S.alive && p && p.aim && g.scope); if (scope !== S.scoped) { S.scoped = scope; sound.scope(scope); } if (me && p) { if (S.alive) me.place(...pos, input.yaw, input.pitch, dt); if (me.weapon !== p.guns[p.slot]) me.hold(p.guns[p.slot]); me.flags = (S.alive ? F.alive : 0) | (p.ground ? F.ground : 0) | (p.sprint ? F.sprint : 0); }
  // camera: in your own eyes, or hanging over your body once you are down
  if (p) {
    S.duck += (p.duck - S.duck) * Math.min(1, dt * 22); if (S.alive) { const d = facing(input.yaw, input.pitch), bob = p.ground && p.slide <= 0 && !p.aim ? Math.sin(hands.step * 2) * .011 * Math.min(1, (me?.speed || 0) / 5) : 0; S.high = (S.high ?? pos[1]) + (pos[1] - (S.high ?? pos[1])) * (p.ground ? Math.min(1, dt * 16) : 1); if (Math.abs(S.high - pos[1]) > .6) S.high = pos[1]; cam.position.set(pos[0], S.high + tall({ duck: S.duck }, 'eye') - (S.dip || 0) + bob, pos[2]); cam.lookAt(cam.position.x + d[0], cam.position.y + d[1], cam.position.z + d[2]); S.tilt += ((p.slide > 0 ? .06 : 0) - S.tilt) * Math.min(1, dt * 11); cam.rotateZ(S.tilt); }
    else { if (me?.bodyAt) { pos[0] = me.bodyAt.x; pos[1] = me.bodyAt.y; pos[2] = me.bodyAt.z; } const k = Math.max(.3, S.world.ray(pos[0], pos[1] + 1.4, pos[2], -Math.sin(input.yaw) * .8, .6, -Math.cos(input.yaw) * .8, 4.2, null, false) - .3); cam.position.lerp(v3.set(pos[0] - Math.sin(input.yaw) * .8 * k, pos[1] + 1.4 + .6 * k, pos[2] - Math.cos(input.yaw) * .8 * k), Math.min(1, dt * 5)); cam.lookAt(pos[0], pos[1] + .5, pos[2]); S.high = undefined; }
    S.dip = Math.max(0, (S.dip || 0) - dt * .7); const shake = fx.shake * fx.shake * .1, n = performance.now(); cam.rotateX(Math.sin(n * .071) * shake); cam.rotateY(Math.sin(n * .083) * shake); cam.rotateZ(Math.sin(n * .067) * shake * .7); const fov = S.alive && p.aim ? Math.min(g.zoom, save.fov) : save.fov + (S.alive && (p.sprint || p.slide > 0) ? 6 : 0); S.fov += (fov - S.fov) * Math.min(1, dt * 14); cam.fov = S.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); input.scale = S.alive && p.aim ? Math.tan(Math.min(g.zoom, save.fov) * Math.PI / 360) / Math.tan(save.fov * Math.PI / 360) : 1; listen([cam.position.x, cam.position.y, cam.position.z], input.yaw);
  }
  const then = S.now - INTERP_MS; for (const a of S.actors.values()) { const self = a.info.self; if (!self) { if (a.alive) a.sample(then, dt); const d = Math.hypot(a.x - pos[0], a.z - pos[2]); a.tagged = a.info.pal || (d < 14 && a.alive && S.world.sees([cam.position.x, cam.position.y, cam.position.z], [a.x, a.y + 1.5, a.z])); const load = a.flags & F.reload; if (load && !a.loading && a.alive) sound.reload(WEAPONS[a.weapon]?.id, [a.x, a.y + 1.2, a.z]); a.loading = load; const slide = a.flags & F.slide; if (slide && !a.slid) sound.slide([a.x, a.y, a.z]); a.slid = slide; } a.duck = Math.max(0, Math.min(1, (a.duck || 0) + (a.flags & (F.crouch | F.slide) ? dt : -dt) * MOVE.duck)); a.update(dt, !self || !S.alive); if (a.alive && a.flags & F.ground && !(a.flags & F.slide) && a.speed > 1.5 && !(self && p?.slide > 0)) { a.stepD += a.speed * dt; if (a.stepD > (a.flags & F.sprint ? 2.5 : 1.8)) { a.stepD = 0; if (!(self ? p?.duck : a.flags & F.crouch)) sound.step(self ? null : [a.x, a.y, a.z], a.flags & F.sprint); } } }
  stage.update(dt, { x: pos[0], z: pos[2] }); fx.update(dt, S.world, cam);
  S.arms = S.alive && !!p && !scope && !!hands.b; if (S.arms) { const turned = Math.atan2(Math.sin(input.yaw - (S.lookY ?? input.yaw)), Math.cos(input.yaw - (S.lookY ?? input.yaw))); hands.look(turned, (S.lookP ?? input.pitch) - input.pitch); hands.update(dt, p, me?.speed || 0, input.yaw, SUN, S.world.ray(cam.position.x, cam.position.y, cam.position.z, SUN.x, SUN.y, SUN.z, 60, null, false) >= 60); } S.lookY = input.yaw; S.lookP = input.pitch;
  // ---- what is flat on the screen
  const over = S.phase === 'over', left = S.board?.until ? Math.ceil((S.board.until - S.now) / 1000) : 99; if (!over && left <= 10 && left > 0 && left !== S.tick) sound.warn(); S.tick = left; sound.low(S.alive && !over && S.hp > 0 && S.hp < S.max * .35);
  if (p) { const px = Math.tan(spread(p)) / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2, d = facing(input.yaw, input.pitch); if (S.alive) aimed(eye(p), d); hud.aim({ id: g.id, gap: px, scope, aim: !!p.aim, hide: !S.alive || over || S.paused, target: S.alive && !!aimed.who, cool: g.kind === 'throw' ? 1 - p.toss / GRENADE.rate : 1 - p.cool / g.rate, load: p.load > 0 ? 1 - p.load / g.reload : 0 }); hud.life(S.hp, S.max); hud.arms(p); }
  hud.score(S.mode, S.board, S.me, S.now); hud.dead(!S.alive && !over && !!p, S.killer, S.back - S.now); hud.board(input.board || over, { mode: S.mode, board: S.board, who: S.who, me: S.me, now: S.now, code: S.code });
}

// ---- begin
(async () => {
  setup(canvas); quality(); const bar = $('#load i'); try { await Promise.all([load((k) => { bar.style.width = `${k * 100}%`; }), document.fonts.load('700 32px Saira').catch(() => { })]); } catch (e) { console.error(e); $('#load p').textContent = 'The models didn\'t load. Check your connection and reload the page.'; return; }
  setMap(0); S.at = 'menu'; dress(); const room = new URLSearchParams(location.search).get('room')?.toUpperCase(); if (room && /^[FT][A-Z0-9]{4}$/.test(room)) invited(room); else menu(); $('#load').style.opacity = 0; setTimeout(() => $('#load').remove(), 450); requestAnimationFrame(frame);
})();
if (import.meta.env.DEV) window.toon = { S, input, cam, scene, renderer, stage, fx, hands, hold, play, leave };
