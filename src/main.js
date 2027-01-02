// Ties it together: one loop that reads the controls, predicts your fighter, plays everybody else back and draws.
import * as THREE from 'three';
import './style.css';
import { STEP, INTERP_MS, WEAPONS, W, B, F, BODY, MODES, TEAMS, COLORS, KNIFE, MOVE } from '../shared/config.js';
import { fresh, copy, step, gun, handy, spread, eye, stray, strike, cut, dice, facing } from '../shared/fighter.js';
import { load } from './kit.js';
import { Streak } from './knife.js';
import { Hands } from './hands.js';
import { Fit } from './fit.js';
import { Spring } from './spring.js';
import { Combo, TINT } from './combo.js';
import { Pixels } from './pixels.js';
import { Stage } from './stage.js';
import { Actor } from './actors.js';
import { Effects } from './fx.js';
import { Finale, sight } from './finale.js';
import { Online, Offline } from './net.js';
import { input, setup, read, calm, grab, release, coming, knife } from './input.js';
import { hud, $ } from './hud.js';
import { menu, hideMenu, pause, invited, gather, wire } from './menu.js';
import { save } from './save.js';
import { sound, wake, listen } from './audio.js';

const FOV = 74;   // one view for everyone
const canvas = $('#view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .05, 650); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;   // every other frame is plenty
 renderer.toneMapping = THREE.ACESFilmicToneMapping;
const pixels = new Pixels(renderer), combo = new Combo(), stage = new Stage(renderer, scene), fx = new Effects(scene), hands = new Hands(), streaks = Array.from({ length: 5 }, () => new Streak(scene)); hands.scene.environment = scene.environment; hands.scene.environmentIntensity = .5;
// Size of the squares the world is drawn with: now, and where it is heading. Below 2 it is drawn as usual.
const big = { px: 1, to: 1, jump(px, to) { this.px = px; this.to = to; } };
const S = { at: 'load', link: null, mode: 'ffa', code: '', me: 0, who: new Map(), actors: new Map(), board: null, world: null, p: null, was: null, pending: [], out: [], seq: 0, owed: 0, off: null, err: [0, 0, 0], hp: 100, max: 100, alive: false, back: 0, killer: '', paused: false, now: 0, fov: FOV, tilt: 0, lean: 0, rush: 0, fell: false, streak: 0, lastKill: 0, counted: false, phase: '', scoped: false, tick: 99, end: null, last: null, lag: 0 };
// Your own head: what a shot, a landing and a blow do to it. None of this moves where you aim.
const head = { back: new Spring(24, .6), roll: new Spring(22, .5), dip: new Spring(23, .62), zoom: new Spring(27, .6) }, LESS = matchMedia('(prefers-reduced-motion: reduce)').matches ? .3 : 1;
const shake = (n) => { fx.shake = Math.min(1, fx.shake + n * LESS); };
let doll = null;
// The dead crumble into embers
Actor.ash = (a) => { if (Math.random() > .7) return; const b = Object.values(a.b), o = b[(Math.random() * b.length) | 0]; o.getWorldPosition(v3); fx.puff(v3.x, v3.y, v3.z, { vx: (Math.random() - .5) * .5, vy: .5 + Math.random() * .9, vz: (Math.random() - .5) * .5, drag: .6, len: .7 + Math.random() * .5, a: .022, b: .004, c: '#ffd08a', d: '#ff7a2e' }); };

const fit = new Fit(), view = new THREE.Frustum(), ball = new THREE.Sphere(new THREE.Vector3(), 2.6), seen = new THREE.Matrix4();
// For the other fighters: where you look from, and whether a spot could be on screen
const eyes = { x: 0, y: 0, z: 0, k: 1, sees: (x, y, z) => view.intersectsSphere((ball.center.set(x, y, z), ball)), look() { this.x = cam.position.x; this.y = cam.position.y; this.z = cam.position.z; this.k = Math.tan(cam.fov * Math.PI / 360) / .7536; view.setFromProjectionMatrix(seen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); } };
// More than one and a half dots to the point costs nearly twice as much and is hard to tell apart
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(1.5, devicePixelRatio) * save.scale * fit.k); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
function quality() { stage.shade(save.shadows, save.quality === 'high'); size(); }
addEventListener('resize', size);

// ---- starting and leaving
function play({ mode, online, room }) {
  if (S.link) return; wake(); S.mode = mode; S.code = room || ''; const b = $('#menu .go'); if (b) { b.disabled = true; b.textContent = room ? 'Joining the room' : online ? 'Finding a match' : 'Starting'; } if (!room) grab(); const hear = (m) => heard(m);
  S.link = online ? new Online({ mode, room, hear, lost: (text) => { leave(); menu(text); } }) : new Offline({ mode, hear });
}
function enter(m) {
  hideMenu(); dropDoll(); curtain(); sound.music(false); sound.ambience(true); Object.assign(S, { at: 'play', me: m.id, mode: m.mode, code: m.code, pending: [], out: [], seq: 0, owed: 0, off: null, p: null, board: m.board, phase: '', counted: false, streak: 0, paused: false, tick: 99 }); S.who.clear(); setMap(m.map); stage.skin([0, 0, 0], [0, 1, 0], 1); m.crates.forEach((w, i) => stage.crate(i, w)); people(m.who); input.live = true; calm(); hud.show(true); $('#touch').hidden = !input.touch; pause(false);
  combo.best = 0; combo.reset(); big.jump(22, 1); hud.pop('FIGHT', MODES[m.mode].name.toUpperCase(), TINT.head, 1.5); if (m.code) { try { history.replaceState(null, '', `?room=${m.code}`); } catch { /* fine */ } } if (!input.locked && !input.touch) grab();
}
/** Out of a match and back to the front page, or to the private room it was played in. */
function out() {
  curtain();
  for (const a of S.actors.values()) a.remove(); S.actors.clear(); S.p = null; fx.clear(); input.live = false; calm(); hud.show(false); hud.board(false); $('#touch').hidden = true; pause(false); S.paused = false; release(); S.at = 'menu'; sound.low(false); sound.ambience(false); sound.music(true); setMap(0); dress(); big.jump(22, 3);
}
function leave() { S.link?.close(); S.link = null; gather(null); out(); if (location.search) history.replaceState(null, '', location.pathname); menu(''); }
function lobby(m) { if (S.at === 'play') out(); if (m.count && m.count !== S.count) sound.warn(); S.count = m.count; try { history.replaceState(null, '', `?room=${m.code}`); } catch { /* fine */ } gather(m); }
function hold(on) { if (S.at !== 'play' || S.paused === on) return; S.paused = on; if (S.link && !S.link.online) S.link.paused = on; pause(on, { code: S.code, online: S.link?.online }); calm(); if (on) { sound.open(); release(); } else { sound.close(); grab(); } }
function setMap(i) { if (S.world) { S.world.crates.forEach((c, k) => stage.crate(k, c.w)); } else Actor.world = S.world = stage.build(i); fx.clear(); }

// ---- the figure on the front page, high up with the sun behind
const DOLL = { x: -3.3, y: 4.6, z: 5, yaw: 2.28 };
function dress() { doll ??= new Actor(scene, { name: '', color: 0, team: 0, teams: false, scale: 1, max: 100, self: true }); doll.calm = true; doll.hold(W.sniper); doll.snap(DOLL.x, DOLL.y, DOLL.z, DOLL.yaw); }
function dropDoll() { doll?.remove(); doll = null; }

// ---- what the server says
function heard(m) {
  if (m.t === 'hi') return enter(m); if (m.t === 'lobby') return lobby(m); if (m.t !== 's' || S.at !== 'play') return; const here = performance.now(), off = m.n - here; S.off = S.off === null || off > S.off || Math.abs(off - S.off) > 400 ? off : S.off + (off - S.off) * .02;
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
  if (k === 'f') { if (id === S.me || !a) return; a.fire(); const g = WEAPONS[e[2]], m = a.muzzle(), ends = e.slice(3); sound.shot(g.id, m); if (g.pellets) setTimeout(() => a.alive && sound.pump([a.x, a.y + 1.3, a.z]), 260); if (g.scope) setTimeout(() => sound.bolt([a.x, a.y + 1.3, a.z]), 460); fx.glow(m, g.scope || g.pellets ? 22 : 11); for (const to of ends) { fx.line(m, to, who?.pal ? '#8fd8ff' : '#ffb35a', g.pellets ? .018 : .03); if (g.scope) fx.beam(m, to, who?.pal ? '#7cc8ff' : '#ff9a55'); land(m, to, g.scope, g.pellets); } near(m, ends[0]); }
  else if (k === 'hurt') { const [, , by, dmg, head, x, y, z] = e; const o = S.actors.get(by), d = push(o, [x, y, z]), hard = Math.min(1, dmg / 80); a?.hurt(by === S.me && id !== S.me, hard, a ? Math.sign(d[0] * -Math.cos(a.yaw) + d[2] * Math.sin(a.yaw)) : 0); const cut = e[8] === W.knife; if (cut) { sound.cut([x, y, z]); if (id !== S.me) fx.slit([x, y, z], by === S.me ? hands.hand ? 1 : 0 : o?.side ?? 0); } if (id !== S.me) { fx.blood([x, y, z], head, by === S.me); fx.armour([x, y, z], d, coat(who).color, hard, head); } if (id === S.me) { combo.hurt(dmg); sound.hurt(hard); const at = o && by !== S.me ? [o.x, o.z] : null; hud.hurt(at && (() => S.p && -(Math.atan2(at[0] - S.p.x, at[1] - S.p.z) - input.yaw)), hard, by, cut ? o?.side ?? 0 : -1); shake(.24 + hard * .34); const side = d[0] * -Math.cos(input.yaw) + d[2] * Math.sin(input.yaw); head_(side, hard); } else if (by === S.me) { sound.hit(head, hard); const was = a ? a.hp / S.max : 0; if (a) a.hp = Math.max(0, a.hp - dmg); hud.hit(head, false, id, was, a ? a.hp / S.max : 0); if (!a || a.hp > 0) combo.hit(dmg, head); } }
  else if (k === 'swing') { if (id === S.me || !a) return; a.side = e[2]; a.act('slash' + e[2]); sound.slash([a.x, a.y + 1.3, a.z]); streak(a, e[2]); }
  else if (k === 'clash') { const at = e[3], o = S.actors.get(e[2]); fx.clash(at); sound.clash(at); if (id === S.me) { hands.act('clash'); combo.add('PARRY', 70, TINT.style); hud.pop('PARRY', '', TINT.style); } else a?.act('clash'); if (id === S.me || e[2] === S.me) { shake(.5); head.back.hit(.05 * LESS); } else o?.act('stun'); }
  else if (k === 'kill') killed(e, a, who);
  else if (k === 'spawn') { a?.snap(...e.slice(2)); a?.rise(); if (id === S.me) { S.alive = true; S.p = null; S.err = [0, 0, 0]; S.pending = []; S.out = []; input.yaw = e[5]; input.pitch = 0; S.streak = 0; if (S.back) big.jump(18, 1); sound.respawn(); } }
  else if (k === 'crate') stage.crate(id, e[2]); else if (k === 'got') { if (id === S.me) { sound.take(); sound.draw(WEAPONS[e[2]].id); } else if (a) sound.take([a.x, a.y + 1, a.z]); }
  else if (k === 'who') people(id); else if (k === 'board') board(id); else if (k === 'map') setMap(id); else if (k === 'people') { hud.news('Players only. Scores start at 0.'); sound.horn(true); S.counted = false; } else if (k === 'swap') { if (id === S.me) hud.news('You switched sides to even the teams.'); }
}
function killed([, id, by, w, head, , help = []], a, who) {
  S.last = { id, by, w, head, at: performance.now() }; const k = S.who.get(by); const o = by !== id && S.actors.get(by), fell = w === FELL, mine = by === S.me && id !== S.me; if (a) { const big = w === W.sniper; if (!fell) { const at = [a.x, a.y + (head ? 1.65 : 1.15), a.z], d = push(o, at); fx.armour(at, d, who ? coat(who).color : '#fff', 1, head); if (w !== W.knife && id !== S.me) fx.glow(at); } a.fall(o ? [o.x, o.z] : null, big ? 6.4 : 3.6, fell ? 0 : mine ? .075 : .03); if (fell) { a.gone = 9; sound.fell(id === S.me ? null : [a.x, a.y + 4, a.z]); } else if (id !== S.me) sound.die([a.x, a.y + 1, a.z]); } if (!who) return; hud.feed({ by: k && by !== id ? coat(k) : undefined, to: coat(who), help: S.who.get(help[0]) && coat(S.who.get(help.includes(S.me) ? S.me : help[0])), gun: WEAPONS[w]?.id, head, me: by === S.me || id === S.me || help.includes(S.me) });
  if (help.includes(S.me)) { sound.assist(); combo.add('ASSIST', 55, TINT.odd); }
  if (by === S.me && id !== S.me) { sound.kill(head); hud.hit(head, true); head_.zoom(fell ? 0 : -3.2); const t = S.took || {}, d = push(o, [a?.x ?? 0, (a?.y ?? 0) + 1.2, a?.z ?? 0]), said = combo.kill({ ...t, gun: fell ? 'fall' : WEAPONS[w].id, head, fell, hp: S.hp, far: a && S.p ? Math.hypot(a.x - S.p.x, a.y - S.p.y, a.z - S.p.z) : 9, high: !!a && !(a.flags & F.ground), back: !!a && d[0] * Math.sin(a.yaw) + d[2] * Math.cos(a.yaw) > .4, pay: S.foe === id, first: !!S.board?.rows.every((r) => !r[1]) }); if (S.foe === id) S.foe = 0; hud.pop(said.big, said.small, said.tint, 1 + Math.min(.6, (said.chain - 1) * .15)); if (said.chain > 1) sound.medal(said.chain); }
  if (id === S.me) { combo.die(); big.jump(20, 4); S.foe = k && by !== id ? by : 0; S.alive = false; S.pending = []; S.out = []; S.fell = fell; S.killer = k && by !== id ? (fell ? `${k.name} knocked you off` : `${k.name} got you`) : 'You fell'; }
}
function board(b) { const was = S.phase; S.board = b; S.phase = b.phase; if (b.phase === 'over' && was && was !== 'over' && !S.counted) { S.counted = true; finale(b); } if (b.phase !== 'over') { S.counted = false; curtain(); } }
// ---- the end of a match: the last kill in bullet time, one big word, and only then the scores
const NTH = ['', '1st', '2nd', '3rd'];
function finale(b) {
  const team = S.mode === 'tdm', me = S.actors.get(S.me), side = S.who.get(S.me)?.team, l = S.last && performance.now() - S.last.at < 250 ? S.last : null, prey = l && S.actors.get(l.id), by = l && S.actors.get(l.by); if (!me) return;
  const kind = team && b.best < 0 ? 'draw' : (team ? b.best === side : b.best === S.me) ? 'win' : 'lose', alive = (r) => { const a = S.actors.get(r[0]); return a?.alive && (!team || b.best < 0 || a.info.team === b.best) ? a : null; }, star = S.actors.get(b.best), pick = () => (team ? me.alive && kind !== 'lose' && me : star?.alive && star) || b.rows.map(alive).find(Boolean) || me;
  const fell = l?.w === FELL, seen = prey && !fell ? prey : by || me, self = (a) => a === me && S.p, from = by && !fell ? (self(by) && S.alive ? cam.position.toArray() : sight(by)) : cam.position.toArray(), e = S.end = new Finale({ world: S.world, fx, from, prey: seen, pick, end: kind, kill: !!(prey && by && !fell), calm: LESS < 1 }); e.yaw0 = input.yaw; S.lag = 0;
  const tie = (i) => S.who.get(i), best = tie(b.best), rank = b.rows.findIndex((r) => r[0] === S.me) + 1, kills = (i) => b.rows.find((r) => r[0] === i)?.[1] ?? 0;
  e.word_ = team ? { line: `${b.teams[side]} to ${b.teams[1 - side]}`, more: kind === 'win' ? `${TEAMS[side].name} team wins` : kind === 'lose' ? `${TEAMS[1 - side].name} team wins` : '' } : { line: kind === 'win' ? `${kills(S.me)} kills` : `${best?.name ?? 'Nobody'} wins with ${kills(b.best)} kills`, more: kind === 'win' ? 'You win the match' : `You came ${NTH[rank] || `${rank}th`}` };
  hud.end({ kind, title: l ? 'Final kill' : 'Time\'s up', by: by && coat(by.info), to: prey && coat(prey.info), gun: WEAPONS[l?.w]?.id, head: l?.head }); sound.low(false); sound.final(); sound.muffle(true); big.jump(LESS < 1 ? 6 : 20, e.squares);
  if (e.kill) { prey.stop = .012; const at = [seen.x, seen.y + (l.head ? 1.65 : 1.15), seen.z], d = push(by, at), c = coat(prey.info).color; fx.burst(46, ...at, 6.5, { vx: d[0] * 3, vy: 1.5, vz: d[2] * 3, g: 5, drag: 1.4, len: .55, a: .035, b: .008, c: '#fff6da', d: '#ff7a3c' }); fx.chip(26, at, d, 6, .07, c, { len: 2.6 }); fx.glow(at, 40); if (l.w === W.knife) fx.slit(at, by.side ?? 0, 1.1); else for (const k of [0, 1]) fx.beam([from[0], from[1] - .12 - k * .01, from[2]], at, '#ffd9a0'); }
}
/** The next part begins. */
function act(part) {
  const e = S.end; hud.end(part === 'word' ? { kind: e.end, word: { win: 'Victory', lose: 'Defeat', draw: 'Draw' }[e.end], ...e.word_ } : null); big.jump(LESS < 1 ? 6 : part === 'word' ? 34 : 16, e.squares); if (part !== 'word') return sound.open();
  sound.muffle(false); sound.horn(e.end === 'win'); const n = e.end === 'draw' ? 4 : 7; for (let i = 0; i < n; i++) setTimeout(() => S.end === e && sound.slam(i, e.end === 'win'), 60 + i * 70);
}
/** Everything back as it was, for the next match or the menu. */
function curtain() { const e = S.end; S.last = null; S.lag = 0; if (!e) return; S.end = null; if (e.hero) e.hero.calm = false; hud.end(); sound.muffle(false); big.to = 1; S.high = undefined; S.fov = FOV; }
/** The end of a shot. Only a wall takes a hole: what hits a fighter is told apart by there being no wall. */
function land(from, to, big, clear) { const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]); if (d > 150 || d < .01) return; const u = to.map((v, i) => (v - from[i]) / d), b = Math.min(.4, d * .5), wall = {}; S.world.ray(to[0] - u[0] * b, to[1] - u[1] * b, to[2] - u[2] * b, ...u, b + .3, wall); if (!wall.n) return; const r = Math.min(1.2, d * .7), real = stage.skin(to.map((v, i) => v - u[i] * r), u, r + 1); fx.impact(real?.p ?? to, real?.n ?? wall.n, big, clear, !!real); sound.impact(to, big); }
/** Which way a blow from o pushes at p. */
function push(o, p) { if (!o) return [0, 0, 0]; const d = o.info.self ? [p[0] - cam.position.x, p[1] - cam.position.y, p[2] - cam.position.z] : [p[0] - o.x, p[1] - o.y - 1.4, p[2] - o.z], l = Math.hypot(...d) || 1; return d.map((v) => v / l); }
/** A blow to your own head, from the side it came from. */
function head_(side, hard) { head.roll.hit((side || (Math.random() < .5 ? -1 : 1)) * (.025 + hard * .05) * LESS); head.back.hit((.03 + hard * .05) * LESS); }
head_.zoom = (n) => { if (n) head.zoom.hit(n * LESS); };
/** The mark a slash leaves in the air. */
function streak(a, side) { const s = streaks.reduce((m, o) => (o.t > m.t ? o : m)); s.go(side, [a.x, a.y + 1.35, a.z], a.yaw, a.pitch, 1.35); }
/** Did somebody's shot pass close by? */
function near(a, b) { if (!S.p || !S.alive) return; const c = cam.position, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, t = ((c.x - a[0]) * d[0] + (c.y - a[1]) * d[1] + (c.z - a[2]) * d[2]) / l; if (t < 2 || t > l - .5) return; const q = d.map((v, i) => a[i] + v * t / l); if (Math.hypot(q[0] - c.x, q[1] - c.y, q[2] - c.z) < 1.8) sound.whiz(q); }

// ---- my own fighter
const FELL = -3;   // the 'weapon' of a fall
function mine(what, data) {
  const p = S.p; if (what === 'fire' || what === 'slash') S.took = { aim: !!p.aim, aimed: (performance.now() - (S.scopeAt || 0)) / 1000, up: !p.ground, dash: performance.now() - (S.dashAt || -1e9) < 650, left: p.mags[p.slot] };
  if (what === 'fire') {
    const g = WEAPONS[data.w], from = eye(p), rnd = dice(S.me, p.seq), look = facing(p.yaw, p.pitch), heavy = g.scope || g.pellets; let r = look; hands.fire(g); sound.shot(g.id); if (g.pellets) setTimeout(() => S.alive && gun(S.p) === g && sound.pump(), 240); if (g.scope) setTimeout(() => S.alive && sound.bolt(), 460); const q = hands.tip(v3).applyQuaternion(cam.quaternion).add(cam.position), m = g.scope && p.aim ? [from[0] + look[0], from[1] - .2, from[2] + look[2]] : q.toArray(); for (let i = 0; i < (g.pellets || 1); i++) { r = stray(look, data.wide, rnd); const t = aimed(from, r), end = from.map((q, k) => q + r[k] * t); fx.line(m, end, '#ffd39a', g.pellets ? .018 : .03); if (g.scope) fx.beam(m, end); if (aimed.who) fx.armour(end, r, coat(aimed.who.info).color, .1, false); else land(from, end, g.scope, (g.scope && p.aim) || g.pellets || g.auto); } fx.glow(m, g.scope ? (p.aim ? 18 : 60) : g.pellets ? 46 : g.auto ? 18 : 26); const right = [-Math.cos(input.yaw), .15, Math.sin(input.yaw)], at = [cam.position.x + right[0] * .17 + r[0] * .5, cam.position.y - .13, cam.position.z + right[2] * .17 + r[2] * .5], big = heavy; setTimeout(() => S.alive && fx.casing(big ? [S.p.x + right[0] * .25 + Math.sin(input.yaw) * .45, S.p.y + BODY.eye - .18, S.p.z + right[2] * .25 + Math.cos(input.yaw) * .45] : at, right, big), g.scope ? 620 : g.pellets ? 340 : 0); const k = g.kick * (p.aim ? .7 : 1); input.pitch = Math.min(1.45, input.pitch + k); S.recoil = (S.recoil || 0) + k * .75; input.yaw += (Math.random() - .5) * k * .5; const firm = p.aim ? .55 : 1; shake((g.scope ? .6 : g.pellets ? .5 : g.auto ? .13 : .26) * firm); head.back.hit((g.scope ? .13 : g.pellets ? .1 : g.auto ? .008 : .035) * firm * LESS); head.roll.hit((Math.random() < .5 ? -1 : 1) * (g.scope ? .03 : g.pellets ? .022 : g.auto ? .003 : .009) * firm * LESS); head_.zoom(g.scope ? 5 : g.pellets ? 3.6 : g.auto ? .25 : 1.1);
  } else if (what === 'swing') { hands.act('slash'); sound.slash(); S.urgent = true; }
  else if (what === 'slash') { S.urgent = true; const from = eye(p), d = facing(p.yaw, p.pitch); if (within(from, d)) { hands.bite(); shake(.34); head.roll.hit((hands.hand ? .022 : -.022) * LESS); head_.zoom(-1.6); } else { const t = S.world.ray(...from, ...d, KNIFE.reach); if (t < KNIFE.reach) { const at = from.map((q, i) => q + d[i] * t); hands.bite(); shake(.2); land(from, at); } } }
  else if (what === 'parry') { hands.act('parry'); sound.parry(); S.urgent = true; }
  else if (what === 'reload') { if (!gun(p).melee) sound.reload(gun(p).id); } else if (what === 'draw') sound.draw(gun(p).id); else if (what === 'jump') { sound.jump(); hands.thud(.35); head.dip.hit(.012); } else if (what === 'again') { sound.again(); fx.hop(p.x, p.y, p.z); hands.thud(.6); head.dip.hit(.02); S.rush = Math.max(S.rush || 0, .35); } else if (what === 'vault') { sound.vault(); hands.climb = 1; head.dip.hit(.03); S.lean = (Math.random() < .5 ? -1 : 1) * .03; } else if (what === 'dash') { S.dashAt = performance.now(); sound.dash(); hands.dash?.(); S.rush = 1; fx.dash(p.x, p.y, p.z, [p.vx, p.vz]); const side = (p.vx * -Math.cos(p.yaw) + p.vz * Math.sin(p.yaw)) / Math.hypot(p.vx, p.vz); S.lean = side * .045; }
  else if (what === 'lift') { sound.lift(); S.rush = .8; } else if (what === 'land') { const n = Math.min(1, Math.max(0, -data - 3) / 15); sound.land(n); head.dip.hit(.03 + n * .1); hands.thud(.35 + n * .75); if (n > .45) { shake(n * .3); fx.hop(p.x, p.y, p.z); } }
}
/** First thing along a line, as things look on this screen. */
function aimed(o, d) { let t = S.world.ray(...o, ...d, 220); const out = {}; aimed.who = null; for (const a of S.actors.values()) { if (a.info.self || !a.alive || a.info.pal) continue; const s = strike(o, d, a.x, a.y, a.z, out); if (s >= 0 && s < t) { t = s; aimed.who = a; } } return t; }
/** Another weapon in hand: what the touch buttons say, and how a knife works the first time you draw it. */
function holding(g) { S.holds = g.id; knife(!!g.melee); for (const [k, t] of [['fire', g.melee ? 'Slash' : 'Fire'], ['aim', g.melee ? 'Parry' : 'Aim']]) $(`#touch [data-b=${k}]`).textContent = t; if (g.melee && !S.told) { S.told = true; hud.news(input.touch ? 'Parry stops a slash' : 'Click to slash, right click to parry'); } }
/** Whoever a slash would reach right now. */
function within(o, d) { let near = 99, who = null; for (const a of S.actors.values()) { if (a.info.self || !a.alive || a.info.pal) continue; const s = cut(o, d, a.x, a.y, a.z); if (s >= 0 && s < near) { near = s; who = a; } } return who; }
function command() {
  const c = read(!S.paused && (input.locked || input.touch || input.seek)), cmd = { s: ++S.seq, x: c.x, z: c.z, yaw: Math.round(input.yaw * 1e4) / 1e4, pitch: Math.round(input.pitch * 1e4) / 1e4, b: c.b, w: c.w }; S.was = [S.p.x, S.p.y, S.p.z]; if (c.b & B.fire && !(S.p.held & B.fire) && S.p.mags[S.p.slot] === 0 && S.p.load <= 0 && !gun(S.p).melee) sound.empty(); step(S.p, cmd, S.world, mine); S.pending.push(cmd); if (S.pending.length > 90) S.pending.shift(); S.out.push([cmd.s, cmd.x, cmd.z, cmd.yaw, cmd.pitch, cmd.b, cmd.w]); if (S.out.length >= 3 || S.urgent || (cmd.b & B.fire && S.p.cool === gun(S.p).rate)) flush();
}
function flush() { if (!S.out.length) return; S.link.send({ t: 'i', n: Math.round(S.now - INTERP_MS), c: S.out }); S.out = []; S.urgent = false; }

input.on.swap = (d) => { const p = S.p; if (!p || !S.alive) return; const i = input.want >= 0 ? input.want : p.slot; input.want = (i + (d > 0 ? 1 : 2)) % 3; };
input.on.unlock = () => { if (S.at === 'play' && !S.paused) hold(true); }; // The press that took the mouse away may arrive as a key as well: that is still one press
input.on.escape = () => { if (S.at === 'play' && !(S.paused && performance.now() - input.lostAt < 250)) hold(!S.paused); }; input.on.touch = () => { $('#touch').hidden = S.at !== 'play'; };
canvas.addEventListener('click', () => { wake(); if (S.at === 'play' && !S.paused) grab(); });
// Sound may only start after a click or a key
for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { wake(); if (S.at === 'menu') sound.music(true); }, { once: true });
document.addEventListener('pointerover', (e) => { if (e.target.closest?.('.sheet button') && e.target !== document._over) { document._over = e.target; sound.hover(); } });
wire({ play, resume: () => hold(false), leave, quality, say: (m) => S.link?.send(m) });

// ---- drawing
const v3 = new THREE.Vector3(), SUN = stage.sun.position.clone().normalize(); let last = performance.now(), beat = false;
function frame(t) {
  requestAnimationFrame(frame); const ms = Math.min(250, Math.max(0, t - last)), dt = Math.min(.1, ms / 1000); last = t; if (S.at === 'load') return; if (S.link) S.link.update(ms); if (S.at === 'play') playing(dt, ms); else showing(dt, t); renderer.shadowMap.needsUpdate = (beat = !beat); const draw = () => { renderer.autoClear = true; renderer.render(scene, cam); if (S.at === 'play' && S.arms) { renderer.autoClear = false; hands.render(renderer, cam.aspect); } };
  big.px += (big.to - big.px) * Math.min(1, dt * 7); const px = Math.round(big.px); if (px < 2) draw(); else { const out = S.at === 'play' && !S.alive && !!S.p; pixels.render(px, draw, S.end ? S.end.look : out ? { steps: 6, grey: .85, tint: '#e07466' } : { steps: 9 }); }
}
function showing(dt, t) { Actor.eye = null; if (!doll) return; doll.flags = F.alive | F.ground; doll.update(dt); const d = DOLL, wide = innerWidth > innerHeight, a = d.yaw + .12 + Math.sin(t * .0002) * .1, r = wide ? 3.5 : 4.4; cam.fov = 42; cam.position.set(d.x + Math.sin(a) * r, d.y + 1.35, d.z + Math.cos(a) * r); cam.lookAt(d.x, d.y + (wide ? 1.05 : .3), d.z); if (wide) cam.translateX(-Math.min(1.05, cam.aspect * .55)); cam.updateProjectionMatrix(); stage.update(dt, cam.position); fx.update(dt, null, cam); }
function playing(dt, ms) {
  const still = S.paused && !S.link.online; if (still) dt = 0; S.now = S.off === null ? 0 : performance.now() + S.off; if (still) S.off -= ms; if (S.phase === 'over') S.out = [];
  const end = S.end, real = dt; if (end && dt) { const part = end.step(ms / 1000); if (part) act(part); dt *= end.rate; S.lag += ms * (1 - end.rate); }
  const me = S.actors.get(S.me), p0 = S.p; if (S.alive && p0 && S.phase !== 'over' && !still) { S.owed = Math.min(.25, S.owed + ms / 1000); while (S.owed >= STEP && S.p) { S.owed -= STEP; command(); } } const p = S.p; if (S.recoil > 0) { const r = Math.min(S.recoil, S.recoil * dt * 16); S.recoil -= r; input.pitch -= r; }
  for (const k of [0, 1, 2]) S.err[k] *= Math.exp(-dt * 13); const u = S.owed / STEP, pos = p ? [S.was[0] + (p.x - S.was[0]) * u + S.err[0], S.was[1] + (p.y - S.was[1]) * u + S.err[1], S.was[2] + (p.z - S.was[2]) * u + S.err[2]] : [0, 0, 0];
  const g = p ? gun(p) : WEAPONS[0], scope = !!(S.alive && p && p.aim && g.scope && !end); if (scope !== S.scoped) { S.scoped = scope; S.scopeAt = performance.now(); sound.scope(scope); } if (me && p) { if (S.alive) me.place(...pos, end?.yaw0 ?? input.yaw, end ? 0 : input.pitch, dt); if (me.weapon !== p.guns[p.slot]) me.hold(p.guns[p.slot]); me.flags = (S.alive ? F.alive : 0) | (p.ground ? F.ground : 0) | (p.dash > 0 && !end ? F.dash : 0); }
  if (S.holds !== g.id) holding(g);
  // camera: in your own eyes, or hanging over your body once you are down
  if (p) {
    if (S.alive) { const d = facing(input.yaw, input.pitch), bob = p.ground && !p.aim ? -Math.cos(hands.step * 2) * .011 * LESS * Math.min(1, (me?.speed || 0) / 5) : 0; S.high = (S.high ?? pos[1]) + (pos[1] - (S.high ?? pos[1])) * (p.ground ? Math.min(1, dt * 24) : 1); if (Math.abs(S.high - pos[1]) > .6) S.high = pos[1]; cam.position.set(pos[0], S.high + BODY.eye - head.dip.update(dt) + bob, pos[2]); cam.lookAt(cam.position.x + d[0], cam.position.y + d[1], cam.position.z + d[2]); S.lean = (S.lean || 0) * Math.exp(-dt * 7); S.tilt += (S.lean - S.tilt) * Math.min(1, dt * 30); S.rush = Math.max(0, (S.rush || 0) - dt * 4); const slide = p.dash > 0 || p.aim ? 0 : (p.vx * -Math.cos(input.yaw) + p.vz * Math.sin(input.yaw)) / MOVE.run * .011 * LESS; S.strafe = (S.strafe || 0) + (slide - (S.strafe || 0)) * Math.min(1, dt * 14); cam.rotateZ(S.tilt + S.strafe + head.roll.update(dt)); const back = Math.max(-.02, head.back.update(dt)); cam.position.x -= d[0] * back; cam.position.y -= d[1] * back; cam.position.z -= d[2] * back; }
    else if (!S.fell) { if (me?.bodyAt) { pos[0] = me.bodyAt.x; pos[1] = Math.max(-6, me.bodyAt.y); pos[2] = me.bodyAt.z; } const k = Math.max(.3, S.world.ray(pos[0], pos[1] + 1.4, pos[2], -Math.sin(input.yaw) * .8, .6, -Math.cos(input.yaw) * .8, 4.2, null, false) - .3); cam.position.lerp(v3.set(pos[0] - Math.sin(input.yaw) * .8 * k, pos[1] + 1.4 + .6 * k, pos[2] - Math.cos(input.yaw) * .8 * k), Math.min(1, dt * 5)); cam.lookAt(pos[0], pos[1] + .5, pos[2]); S.high = undefined; }
    const near = Math.min(1, S.fov / FOV), shaken = fx.shake * fx.shake * .085 * near, n = performance.now(); cam.rotateX(Math.sin(n * .071) * shaken); cam.rotateY(Math.sin(n * .083) * shaken); cam.rotateZ(Math.sin(n * .067) * shaken * .7); const fov = S.alive && p.aim ? Math.min(g.zoom, FOV) : FOV + (S.alive ? S.rush * 11 : 0); S.fov += (fov - S.fov) * Math.min(1, dt * 26); cam.fov = S.fov + head.zoom.update(dt) * near; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); input.scale = S.alive && p.aim ? Math.tan(Math.min(S.fov, FOV) * Math.PI / 360) / Math.tan(FOV * Math.PI / 360) : 1; listen([cam.position.x, cam.position.y, cam.position.z], input.yaw);
  }
  if (end) { end.pose(me, F.wave, F.ground); end.film(cam, real); listen(cam.position.toArray(), Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10]) + Math.PI); }
  const click = input.locked || coming() || input.touch || S.paused || S.phase === 'over' || !S.alive; if (click !== $('#click').hidden) $('#click').hidden = click;
  if (!still && fit.frame(ms)) size(); cam.updateMatrixWorld(); eyes.look(); Actor.eye = eyes; const then = S.now - INTERP_MS - S.lag; for (const a of S.actors.values()) { const self = a.info.self; if (!self) { if (a.alive) a.sample(then, dt); end?.pose(a, F.wave, F.ground); const d = Math.hypot(a.x - pos[0], a.z - pos[2]); a.tagged = !end && (a.info.pal || (d < 14 && a.alive && S.world.sees([cam.position.x, cam.position.y, cam.position.z], [a.x, a.y + 1.5, a.z]))); const load = a.flags & F.reload; if (load && !a.loading && a.alive && a.weapon !== W.knife) sound.reload(WEAPONS[a.weapon]?.id, [a.x, a.y + 1.2, a.z]); a.loading = load; const dash = a.flags & F.dash; if (dash && !a.dashed) { sound.dash([a.x, a.y + 1, a.z]); fx.dash(a.x, a.y, a.z, [a.vx || Math.sin(a.yaw), a.vz || Math.cos(a.yaw)]); } a.dashed = dash; } a.update(dt, !self || !S.alive || (!!end && Math.hypot(a.x - cam.position.x, a.y + 1.3 - cam.position.y, a.z - cam.position.z) > 1.1)); if (self) { const foot = Math.floor(hands.step / Math.PI); if (foot !== S.foot && S.alive && p?.ground && a.speed > 1.5) sound.step(null, a.speed > 6); S.foot = foot; } else if (a.alive && a.flags & F.ground && a.speed > 1.5) { a.stepD += a.speed * dt; if (a.stepD > 2.5) { a.stepD = 0; sound.step([a.x, a.y, a.z], a.speed > 6); } } }
  stage.update(dt, { x: pos[0], z: pos[2] }); fx.update(dt, S.world, cam, ms / 1000); for (const s of streaks) s.update(dt);
  S.arms = S.alive && !end && !!p && !scope && !!hands.b; if (S.arms) { const turned = Math.atan2(Math.sin(input.yaw - (S.lookY ?? input.yaw)), Math.cos(input.yaw - (S.lookY ?? input.yaw))); hands.look(turned, (S.lookP ?? input.pitch) - input.pitch); hands.update(dt, p, me?.speed || 0, input.yaw, SUN, S.world.ray(cam.position.x, cam.position.y, cam.position.z, SUN.x, SUN.y, SUN.z, 60, null, false) >= 60); } S.lookY = input.yaw; S.lookP = input.pitch;
  // ---- what is flat on the screen
  const over = S.phase === 'over', left = S.board?.until ? Math.ceil((S.board.until - S.now) / 1000) : 99; if (!over && left <= 10 && left > 0 && left !== S.tick) sound.warn(); S.tick = left; sound.low(S.alive && !over && S.hp > 0 && S.hp < S.max * .35);
  if (p) { const px = Math.tan(spread(p)) / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2, d = facing(input.yaw, input.pitch); if (S.alive) { if (g.melee) aimed.who = within(eye(p), d); else aimed(eye(p), d); } hud.aim({ id: g.id, gap: px + Math.max(0, hands.k.x) * (g.melee ? 0 : 9), scope, aim: !!p.aim, hide: !S.alive || over || S.paused, target: S.alive && !!aimed.who, cool: 1 - p.cool / g.rate, load: p.load > 0 ? 1 - p.load / g.reload : p.stun > 0 ? 1 - p.stun / KNIFE.stun : 0 }); hud.life(S.hp, S.max); hud.arms(p); } hud.turn();
  if (p) stage.holds(p.guns[1]); const box = p && S.alive && !over ? handy(p, stage.crates) : -1; hud.take(box < 0 ? null : WEAPONS[stage.crates[box].w]); $('#touch [data-b=take]').hidden = box < 0;
  if (!still && !over) combo.update(dt); const top = combo.rank, lines = combo.id || 0; if (top > (S.top || 0)) sound.rank(top); else if (lines !== S.lines) sound.tick(top); S.top = top; S.lines = lines; hud.style(combo);
  hud.score(S.mode, S.board, S.me, S.now, S.who); hud.dead(!S.alive && !over && !!p, S.killer, S.back - S.now, S.fell ? 'SPLAT' : 'DELETED'); hud.board(end ? end.done : input.board || over, { mode: S.mode, board: S.board, who: S.who, me: S.me, now: S.now, code: S.code, best: combo.best });
}

// ---- begin
(async () => {
  setup(canvas); quality(); const bar = $('#load i'); try { await Promise.all([load((k) => { bar.style.width = `${k * 100}%`; }), document.fonts.load('800 32px Tektur').catch(() => { })]); } catch (e) { console.error(e); $('#load p').textContent = 'The models didn\'t load. Check your connection and reload the page.'; return; }
  setMap(0); S.at = 'menu'; big.jump(26, 3); dress();
  // Get every shader ready while the loading screen is up, so that nothing stops the game the first time it shows
  hands.dress({ color: 0, team: 0, teams: false }); await Promise.race([Promise.all([renderer.compileAsync(scene, cam), renderer.compileAsync(hands.scene, hands.cam)]), new Promise((r) => setTimeout(r, 4000))]).catch(() => { }); const room = new URLSearchParams(location.search).get('room')?.toUpperCase(); if (room && /^[FT][A-Z0-9]{4}$/.test(room)) invited(room); else menu(); $('#load').style.opacity = 0; setTimeout(() => $('#load').remove(), 450); requestAnimationFrame(frame);
})();
if (import.meta.env.DEV) window.toon = { fit, eyes, Actor, combo, big, pixels, hud, S, input, cam, scene, renderer, stage, fx, hands, hold, play, leave };
