// Ties it together: one loop that reads the controls, predicts your fighter, plays everybody else back and draws.
import * as THREE from 'three';
import './style.css';
import { STEP, INTERP_MS, WEAPONS, W, B, F, BODY, MODES, TEAMS, COLORS, PRIMARIES, GRENADE } from '../shared/config.js';
import { fresh, copy, step, gun, spread, sight, eye, stray, strike, dice, facing } from '../shared/fighter.js';
import { load } from './kit.js';
import { Stage } from './stage.js';
import { Actor, resize } from './actors.js';
import { Effects } from './fx.js';
import { Online, Offline } from './net.js';
import { input, setup, read, calm, grab } from './input.js';
import { hud, Radar, $, esc } from './hud.js';
import { menu, hideMenu, pause, invited, wire } from './menu.js';
import { save, keep } from './save.js';
import { sound, wake, listen } from './audio.js';

const canvas = $('#view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(save.fov, 1, .08, 520); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const stage = new Stage(renderer, scene), fx = new Effects(scene), radar = new Radar();
const S = { at: 'load', link: null, mode: 'ffa', code: '', me: 0, who: new Map(), actors: new Map(), board: null, world: null, p: null, was: null, pending: [], out: [], seq: 0, owed: 0, off: null, err: [0, 0, 0], hp: 100, max: 100, alive: false, back: 0, killer: '', paused: false, map: -1, now: 0, side: BODY.shoulder, dist: 3.5, fov: save.fov, loud: new Map(), streak: 0, lastKill: 0, counted: false, phase: '' };
let doll = null;

function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(save.quality === 'low' ? Math.min(1, devicePixelRatio) : Math.min(2, devicePixelRatio)); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); resize(w, h); }
function quality() { const on = save.quality !== 'low'; stage.sun.castShadow = on; size(); }
addEventListener('resize', size);

// ---- starting and leaving
function play({ mode, online, room }) {
  if (S.link) return; wake(); S.mode = mode; S.code = room || ''; const b = $('#menu .go'); if (b) { b.disabled = true; b.textContent = online ? 'Finding a fight' : 'Dropping in'; } grab(); const hear = (m) => heard(m);
  S.link = online ? new Online({ mode, room, hear, lost: (text) => { leave(); menu(text); } }) : new Offline({ mode, hear });
}
function enter(m) {
  hideMenu(); dropDoll(); S.at = 'play'; S.me = m.id; S.mode = m.mode; S.code = m.code; S.who.clear(); S.pending = []; S.out = []; S.seq = 0; S.owed = 0; S.off = null; S.p = null; S.board = m.board; S.phase = ''; S.counted = false; S.streak = 0; S.map = -1; setMap(m.map); m.pads.forEach((u, i) => stage.pad(i, !!u)); m.barrels.forEach((u, i) => stage.barrel(i, !!u)); people(m.who); input.live = true; calm(); hud.show(true); hud.boss(null); $('#feed').replaceChildren(); $('#chat').firstElementChild.replaceChildren(); $('#touch').hidden = !input.touch; S.paused = false; pause(false);
  if (m.code) { try { history.replaceState(null, '', `?room=${m.code}`); } catch { /* fine */ } } hud.news(MODES[m.mode].name, m.code ? `Room ${m.code}. Press Esc to copy the invite link.` : stage.world.map.name, 3200); save.games++; keep(); if (!input.locked && !input.touch) grab();
}
function leave() {
  S.link?.close(); S.link = null; for (const a of S.actors.values()) a.remove(); S.actors.clear(); S.p = null; fx.clear(); input.live = false; calm(); hud.show(false); hud.board(false); $('#touch').hidden = true; pause(false); S.paused = false; if (document.pointerLockElement) document.exitPointerLock(); if (location.search) history.replaceState(null, '', location.pathname); S.at = 'menu'; if (S.map < 0) setMap(0); dress(); menu('');
}
function hold(on) { if (S.at !== 'play') return; S.paused = on; if (S.link && !S.link.online) S.link.paused = on; pause(on, { code: S.code, online: S.link?.online }); calm(); if (on) { if (document.pointerLockElement) document.exitPointerLock(); } else grab(); }
function setMap(i) { if (S.map === i) return; S.map = i; S.world = stage.build(i); radar.load(S.world); fx.clear(); }

// ---- the figure on the front page
function dress() { const info = { name: '', skin: save.skin, color: save.color, team: 0, teams: false, scale: 1, max: 100, self: true }; if (doll) doll.dress(info); else doll = new Actor(scene, info); doll.calm = true; doll.hold(save.primary); doll.snap(DOLL[S.map].x, 0, DOLL[S.map].z, DOLL[S.map].yaw); }
function dropDoll() { doll?.remove(); doll = null; }
const DOLL = [{ x: 9.5, z: -2.5, yaw: .5 }, { x: 8.2, z: -4.2, yaw: .6 }];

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
  S.who.clear(); const mine = list.find((w) => w[0] === S.me), tdm = S.mode === 'tdm'; for (const [id, name, team, skin, color, scale, max, bot, kind] of list) { const info = { id, name, team, skin, color, scale, max, bot: !!bot, kind, self: id === S.me, teams: tdm, pal: id !== S.me && S.mode !== 'ffa' && !!mine && team === mine[2] }; S.who.set(id, info); const a = S.actors.get(id); if (a) a.dress(info); else { const n = new Actor(scene, info); S.actors.set(id, n); n.snap(0, -20, 0, 0); } if (id === S.me) S.max = max; }
}
const tint = (i) => (!i ? '#fff6e3' : S.mode === 'tdm' ? ['#8db6ff', '#ff9a90'][i.team] : i.self ? '#ffd066' : i.pal ? '#9fe3ff' : '#fff6e3');
function event(e) {
  const [k, id] = e, a = S.actors.get(id), who = S.who.get(id);
  if (k === 'f') { if (id === S.me || !a) return; S.loud.set(id, performance.now()); a.fire(); const g = WEAPONS[e[2]], m = a.muzzle(); sound.shot(g.id, m); fx.flash(m, null, g.pellets || g.kind === 'shell' ? .42 : .28); for (let i = 0; i < e[3].length; i += 3) { const to = e[3].slice(i, i + 3); fx.line(m, to, who?.pal ? '#bfe6ff' : '#ffd08a'); land(m, to); } }
  else if (k === 'stab') { if (id === S.me || !a) return; a.stab(); sound.stab([a.x, a.y + 1, a.z]); }
  else if (k === 'hurt') { const [, , by, dmg, head, x, y, z] = e, at = [x, y, z]; a?.hurt(); fx.blood(at, head); if (id === S.me) { const o = S.actors.get(by); sound.hurt(); let t = null; if (o && by !== S.me && S.p) t = -(Math.atan2(o.x - S.p.x, o.z - S.p.z) - input.yaw); hud.hurt(t); fx.shake = Math.min(1, fx.shake + .12); } else if (by === S.me) { sound.hit(head); hud.hit(head, false); const v = new THREE.Vector3(x, y + .5, z).project(cam); if (v.z < 1) hud.number((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, dmg, head); } }
  else if (k === 'kill') killed(e, a, who);
  else if (k === 'spawn') { a?.snap(...e.slice(2)); a?.rise(); if (id === S.me) { S.alive = true; S.p = null; S.err = [0, 0, 0]; S.pending = []; S.out = []; input.yaw = e[5]; input.pitch = 0; S.streak = 0; } else if (who?.kind) fx.burst(10, e[2], .6, e[4], 2, { len: .5, a: .25, b: .05, c: '#ffffff', d: '#b9b2a4' }); }
  else if (k === 'shell') fx.shell(id, e[2], e.slice(4, 7), e.slice(7, 10)); else if (k === 'boom') { fx.endShell(id); fx.boom(e[2], e[3], e[4], e[5], cam.position); }
  else if (k === 'pad') stage.pad(id, !!e[2]); else if (k === 'barrel') stage.barrel(id, !!e[2]);
  else if (k === 'got') { if (id === S.me) { sound.take(e[2]); hud.medal({ health: 'Patched up', nade: 'Grenades' }[e[2]] || `${WEAPONS[W[e[2]]].name}, press 4`); } }
  else if (k === 'who') people(id); else if (k === 'board') board(id); else if (k === 'map') setMap(id); else if (k === 'say') { if (who) hud.say(who.name, e[2], tint(who)); } else if (k === 'boss') { S.boss = id; hud.news('The Foreman is here', 'Bring rockets', 3000); sound.horn(false); }
}
function killed([, id, by, w, head, streak], a, who) {
  const k = S.who.get(by), how = w >= 0 ? WEAPONS[w].name : 'Blast'; if (a) { a.fall(); fx.pop(a.x, a.y, a.z, a.main); if (id !== S.me) sound.die([a.x, a.y + 1, a.z]); } if (!who) return; const name = (i) => `<span style="color:${tint(i)}">${esc(i.name)}</span>`; if (!who.kind || by === S.me) hud.feed(k && by !== id ? `${name(k)}<em>${how}${head ? ', headshot' : ''}</em>${name(who)}` : `${name(who)}<em>blew up</em>`);
  if (by === S.me && id !== S.me) { sound.kill(); hud.hit(head, true); save.kills++; keep(); const t = performance.now(); S.streak = t - S.lastKill < 4000 ? S.streak + 1 : 1; S.lastKill = t; const many = ['', '', 'Double kill', 'Triple kill', 'Quad kill', 'Rampage'][Math.min(5, S.streak)]; if (many) hud.medal(many); else if (head) hud.medal('Headshot'); else if (streak && streak % 5 === 0) hud.medal(`${streak} in a row`); else if (S.mode !== 'survival') hud.medal(`Got ${who.name}`); }
  if (id === S.me) { S.alive = false; S.pending = []; S.out = []; S.killer = k && by !== id ? `${k.name} got you` : 'You blew yourself up'; }
}
function board(b) {
  const was = S.phase, w = S.board?.wave; S.board = b; S.phase = b.phase; if (S.mode === 'survival' && was) { if (b.phase === 'play' && (was === 'rest' || b.wave !== w)) { hud.news(`Wave ${b.wave}`, b.wave % 5 === 0 ? 'Something big is coming' : '', 2200); sound.horn(true); } else if (b.phase === 'rest' && was === 'play') { hud.news('Wave cleared', 'Catch your breath', 2600); sound.horn(true); } }
  if (b.phase === 'over' && was !== 'over' && !S.counted) { S.counted = true; const won = S.mode === 'tdm' ? b.best === S.who.get(S.me)?.team : S.mode === 'ffa' ? b.best === S.me : false; if (won) save.wins++; if (S.mode === 'survival') save.wave = Math.max(save.wave, b.wave); keep(); if (was) sound.horn(won); } if (b.phase !== 'over') S.counted = false;
}
function land(from, to) { const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]); if (d > 150) return; if (to[1] < .06) fx.spark(to, [0, 1, 0]); else fx.spark(to, [(from[0] - to[0]) / d, .3, (from[2] - to[2]) / d]); }

// ---- my own fighter
function mine(what, data) {
  const p = S.p, a = S.actors.get(S.me); if (what === 'fire') {
    const g = WEAPONS[data.w]; a?.fire(); sound.shot(g.id); const s = sight(p, S.world), from = eye(p), far = aimed(s.o, s.d, 1.2), to = s.o.map((v, i) => v + s.d[i] * far), v = to.map((q, i) => q - from[i]), l = Math.hypot(...v) || 1; let d = facing(p.yaw, p.pitch); if (v[0] * s.d[0] + v[1] * s.d[1] + v[2] * s.d[2] > .2) d = v.map((q) => q / l); const m = g.scope && p.aim ? [from[0] + d[0], from[1] - .25, from[2] + d[2]] : a ? a.muzzle() : from; if (!(g.scope && p.aim)) fx.flash(m, null, g.pellets || g.kind === 'shell' ? .4 : .26);
    if (g.kind === 'gun') { const rnd = dice(S.me, p.seq); for (let i = 0; i < (g.pellets || 1); i++) { const r = stray(d, data.wide, rnd), t = aimed(from, r, 0), end = from.map((q, k) => q + r[k] * t); fx.line(m, end, '#fff0b8'); if (!aimed.who) land(from, end); } } const k = g.kick * (p.aim ? .7 : 1); input.pitch = Math.min(1.45, input.pitch + k); S.recoil = (S.recoil || 0) + k * .75; input.yaw += (Math.random() - .5) * k * .5; fx.shake = Math.min(1, fx.shake + g.kick * 2.2);
  } else if (what === 'stab') { a?.stab(); sound.stab(); } else if (what === 'reload') sound.reload(); else if (what === 'draw') sound.draw(); else if (what === 'jump') sound.jump(); else if (what === 'land') { sound.land(); S.dip = .12; } else if (what === 'nade') { a?.stab(); sound.stab(); }
}
/** First thing along a line, as things look on this screen. */
function aimed(o, d, skip) { let t = S.world.ray(...o, ...d, 220); const out = {}; aimed.who = null; for (const a of S.actors.values()) { if (a.info.self || !a.alive || a.info.pal) continue; const s = strike(o, d, a.x, a.y, a.z, a.scale, out); if (s >= skip && s < t) { t = s; aimed.who = a; } } return t; }
function command() {
  const typing = !$('#chat input').hidden, c = read(!S.paused && !typing && (input.locked || input.touch)); const cmd = { s: ++S.seq, x: c.x, z: c.z, yaw: Math.round(input.yaw * 1e4) / 1e4, pitch: Math.round(input.pitch * 1e4) / 1e4, b: c.b, w: c.w }; S.was = [S.p.x, S.p.y, S.p.z]; if (c.b & B.fire && S.p.mags[S.p.slot] === 0 && gun(S.p).kind !== 'melee' && S.p.load <= 0) sound.empty(); step(S.p, cmd, S.world, mine); S.pending.push(cmd); if (S.pending.length > 90) S.pending.shift(); S.out.push([cmd.s, cmd.x, cmd.z, cmd.yaw, cmd.pitch, cmd.b, cmd.w]); if (S.out.length >= 3 || (cmd.b & B.fire && S.p.cool === gun(S.p).rate)) flush();
}
function flush() { if (!S.out.length) return; S.link.send({ t: 'i', n: Math.round(S.now - INTERP_MS), c: S.out }); S.out = []; }

input.on.swap = (d) => { const p = S.p; if (!p || !S.alive) return; let i = input.want >= 0 ? input.want : p.slot; for (let n = 0; n < 4; n++) { i = (i + (d > 0 ? 1 : 3)) % 4; if (p.guns[i] >= 0) break; } input.want = i; };
input.on.digit = (n) => { if (!S.alive && S.at === 'play') pick(PRIMARIES[n]); }; input.on.unlock = () => { if (S.at === 'play' && !S.paused && $('#chat input').hidden) hold(true); }; input.on.escape = () => { if (S.at === 'play') hold(!S.paused); }; input.on.touch = () => { $('#touch').hidden = S.at !== 'play'; };
const pick = (w) => { save.primary = w; keep(); arms(); sound.click(); }, arms = () => { S.link?.send({ t: 'load', p: save.primary, s: save.side }); doll?.hold(save.primary); }; $('#dead').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(+b.dataset.w); });
const line = $('#chat input'); input.on.chat = () => { if (S.at !== 'play' || S.paused) return; line.hidden = false; line.value = ''; calm(); line.focus(); }; line.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const m = line.value.trim(); if (m) S.link?.send({ t: 'say', m }); } if (e.key === 'Enter' || e.key === 'Escape') { line.hidden = true; line.blur(); if (!input.locked) grab(); } }); line.addEventListener('blur', () => { line.hidden = true; });
canvas.addEventListener('click', () => { wake(); if (S.at === 'play' && !S.paused) grab(); });
wire({ play, resume: () => hold(false), leave, look: dress, quality, arms });

// ---- drawing
const v3 = new THREE.Vector3(); let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame); const ms = Math.min(250, Math.max(0, t - last)), dt = Math.min(.1, ms / 1000); last = t; if (S.at === 'load') return; if (S.link) S.link.update(ms); if (S.at === 'play') playing(dt, ms); else showing(dt, t); renderer.render(scene, cam);
}
function showing(dt, t) { if (!doll) return; doll.flags = F.alive | F.ground; doll.update(dt); const d = DOLL[S.map], wide = innerWidth > innerHeight, a = d.yaw + Math.sin(t * .0002) * .12, r = wide ? 4.9 : 5.6; cam.fov = 42; cam.position.set(d.x + Math.sin(a) * r, 1.75, d.z + Math.cos(a) * r); cam.lookAt(d.x, wide ? 1.0 : .2, d.z); if (wide) cam.translateX(-Math.min(1.35, cam.aspect * .68)); cam.updateProjectionMatrix(); stage.update(dt, cam.position); fx.update(dt, null, cam); }
function playing(dt, ms) {
  const still = S.paused && !S.link.online; if (still) dt = 0; S.now = S.off === null ? 0 : performance.now() + S.off; if (still) S.off -= ms; if (S.phase === 'over') S.out = [];
  const me = S.actors.get(S.me), p = S.p; if (S.alive && p && S.phase !== 'over' && !still) { S.owed = Math.min(.25, S.owed + ms / 1000); while (S.owed >= STEP && S.p) { S.owed -= STEP; command(); } } if (S.recoil > 0) { const r = Math.min(S.recoil, S.recoil * dt * 9); S.recoil -= r; input.pitch -= r; }
  for (const k of [0, 1, 2]) S.err[k] *= Math.exp(-dt * 13); const u = S.owed / STEP, pos = p ? [S.was[0] + (p.x - S.was[0]) * u + S.err[0], S.was[1] + (p.y - S.was[1]) * u + S.err[1], S.was[2] + (p.z - S.was[2]) * u + S.err[2]] : [0, 0, 0];
  const g = p ? gun(p) : WEAPONS[0], scope = S.alive && p && p.aim && g.scope; if (me && p) { if (S.alive) me.place(...pos, input.yaw, input.pitch, dt); if (me.weapon !== p.guns[p.slot]) me.hold(p.guns[p.slot]); me.flags = (S.alive ? F.alive : 0) | (p.ground ? F.ground : 0) | (p.load > 0 ? F.reload : 0) | (p.aim ? F.aim : 0) | (p.sprint ? F.sprint : 0) | (S.flags & F.safe) | (p.held & B.wave ? F.wave : 0); }
  // camera: sits behind the line the crosshair looks along
  if (p) {
    const q = { ...p, x: pos[0], y: pos[1], z: pos[2], yaw: input.yaw, pitch: input.pitch }; if (S.alive) { const s = sight(q, S.world), rx = -Math.cos(q.yaw), rz = Math.sin(q.yaw), side = (s.o[0] - q.x) * rx + (s.o[2] - q.z) * rz; S.side += (side - S.side) * Math.min(1, dt * (side < S.side ? 30 : 12)); const want = scope ? 0 : p.aim ? 1.9 : 3.6; S.dist += (want - S.dist) * Math.min(1, dt * 13); const o = [q.x + rx * S.side, s.o[1] - (S.dip || 0), q.z + rz * S.side], back = S.world.ray(...o, -s.d[0], -s.d[1], -s.d[2], S.dist + .25, null, false), d = scope ? 0 : Math.max(.1, Math.min(S.dist, back - .25)); cam.position.set(o[0] - s.d[0] * d, Math.max(.12, o[1] - s.d[1] * d), o[2] - s.d[2] * d); cam.lookAt(cam.position.x + s.d[0], cam.position.y + s.d[1], cam.position.z + s.d[2]); S.near = d; }
    else { const k = S.world.ray(q.x, q.y + 1.6, q.z, -Math.sin(input.yaw) * .8, .6, -Math.cos(input.yaw) * .8, 5.2, null, false) - .3; cam.position.lerp(v3.set(q.x - Math.sin(input.yaw) * .8 * k, q.y + 1.6 + .6 * k, q.z - Math.cos(input.yaw) * .8 * k), Math.min(1, dt * 5)); cam.lookAt(q.x, q.y + .7, q.z); S.near = 4; }
    S.dip = Math.max(0, (S.dip || 0) - dt * .7); const shake = fx.shake * fx.shake * .11, n = performance.now(); cam.rotateX(Math.sin(n * .071) * shake); cam.rotateY(Math.sin(n * .083) * shake); cam.rotateZ(Math.sin(n * .067) * shake * .7); const fov = S.alive && p.aim ? Math.min(g.zoom, save.fov) : save.fov + (p.sprint && S.alive ? 5 : 0); S.fov += (fov - S.fov) * Math.min(1, dt * 14); cam.fov = S.fov; cam.updateProjectionMatrix(); input.scale = S.alive && p.aim ? Math.tan(g.zoom * Math.PI / 360) / Math.tan(save.fov * Math.PI / 360) : 1; listen([cam.position.x, cam.position.y, cam.position.z], input.yaw);
  }
  const then = S.now - INTERP_MS; for (const a of S.actors.values()) { if (!a.info.self) { if (a.alive) a.sample(then, dt); a.tagged = a.info.pal || Math.hypot(a.x - pos[0], a.z - pos[2]) < 26; } a.update(dt, a.info.self ? !(scope || S.near < .75) : true); if (a.alive && a.flags & F.ground && a.speed > 2) { a.stepD += a.speed * dt; if (a.stepD > 2.1 * a.scale) { a.stepD = 0; sound.step(a.info.self ? null : [a.x, a.y, a.z], a.flags & F.sprint); } } }
  stage.update(dt, { x: pos[0], z: pos[2] }); fx.update(dt, S.world, cam);
  // ---- hud
  if (p) { const px = Math.tan(spread(p)) / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2; hud.aim(Math.max(4, px), scope, g.kind === 'melee', !S.alive || S.phase === 'over'); hud.life(S.hp, S.max); hud.arms(p); radar.draw({ x: pos[0], z: pos[2] }, input.yaw, [...S.actors.values()].filter((a) => !a.info.self && (a.info.pal || a.info.kind || performance.now() - (S.loud.get(a.info.id) || -1e9) < 1600)), stage.pads); }
  hud.score(S.mode, S.board, S.me, S.now); const over = S.phase === 'over'; hud.dead(!S.alive && !over && !!p, S.killer, S.back - S.now, save.primary, S.mode === 'survival' ? 'You rejoin when this wave is cleared' : ''); hud.board(input.board || over, { mode: S.mode, board: S.board, who: S.who, me: S.me, now: S.now, code: S.code }); const boss = [...S.actors.values()].find((a) => a.info.kind === 'boss' && a.alive); hud.boss(!over && boss || null); hud.net(S.link?.online && S.link.ping ? `${Math.round(S.link.ping)} ms` : '');
}

// ---- begin
(async () => {
  setup(canvas); quality(); const bar = $('#load i'); try { await Promise.all([load((k) => { bar.style.width = `${k * 100}%`; }), document.fonts.load('700 36px "Barlow Condensed"').catch(() => { })]); } catch (e) { console.error(e); $('#load p').textContent = 'The models didn\'t load. Check your connection and reload the page.'; return; }
  setMap((Math.random() * 2) | 0); S.at = 'menu'; dress(); const room = new URLSearchParams(location.search).get('room')?.toUpperCase(); if (room && /^[FTS][A-Z0-9]{4}$/.test(room)) invited(room); else menu(); $('#load').style.opacity = 0; setTimeout(() => $('#load').remove(), 450); requestAnimationFrame(frame);
})();
if (import.meta.env.DEV) window.toon = { S, input, cam, scene, renderer, stage, fx, hold, play, leave };
