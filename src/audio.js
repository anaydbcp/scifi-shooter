// Recorded CC0 sounds from public/sounds (built by tools/build-sounds.py), with a synthesised stand-in for each one
// that plays until its file has loaded, or for good if the file never arrives. Nothing here throws or waits.
import { save } from './save.js';

const OPEN = 20000, HOME = `${import.meta.env.BASE_URL}sounds/`, LOOPS = ['heart', 'hum', 'music'], MOST = 30;
// How many takes each sound has. They rotate, so the same take never plays twice running.
const TAKES = { sniper: 3, pistol: 4, shotgun: 3, smg: 5, pump: 0, shell: 0, step: 6, impact: 4, whiz: 3, hurt: 3, hit: 0, head: 0, kill: 0, bolt: 0, empty: 0, magout: 0, magin: 0, latch: 0, rack: 0, charge: 0, draw: 2, die: 2, land: 2, jump: 0, dash: 0, lift: 0, fell: 0, slash: 3, parry: 0, clash: 2, cut: 2, take: 0, click: 0, hover: 0, open: 0, close: 0, scopein: 0, scopeout: 0, medal: 0, warn: 0, respawn: 0, far: 4 };
const CAPS = { step: 7, impact: 5, whiz: 3, shot: 12, slam: 8, ui: 5, hurt: 3 };
let ctx, mood, out, beds, room, noise, mine = [], voices = [], farTimer = 0;
const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }, last = {}, bank = {}, turn = {}, want = {}, going = {};

// Setting up. `given` lets test/audio.js record through an offline context.
export function wake(given) {
  if (ctx && !(given instanceof BaseAudioContext)) { if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume?.()?.catch?.(() => {}); return; }
  try { ctx = given instanceof BaseAudioContext ? given : new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
  voices = []; mine = []; for (const k in going) delete going[k];
  out = ctx.createGain(); mood = ctx.createBiquadFilter(); mood.type = 'lowpass'; mood.Q.value = .3; mood.frequency.value = OPEN; beds = ctx.createGain(); beds.connect(out);
  room = ctx.createConvolver(); room.buffer = towers(); room.connect(out); const squash = ctx.createDynamicsCompressor(), trim = ctx.createGain(); squash.threshold.value = -12; squash.knee.value = 10; squash.ratio.value = 8; squash.attack.value = .002; squash.release.value = .16; trim.gain.value = 1.15; const edge = ctx.createWaveShaper(); edge.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = (i - 1024) / 1024 * 2, a = Math.abs(x); return Math.sign(x) * (a < .6 ? a : .6 + .36 * Math.tanh((a - .6) / .36)); }); const half = ctx.createGain(); half.gain.value = .5; out.connect(mood).connect(squash).connect(trim).connect(half).connect(edge).connect(ctx.destination); // the last two round off peaks instead of letting them clip
  loud(); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  loadAll(); for (const k of LOOPS) tend(k);
}
export const loud = () => { if (out) out.gain.value = save.volume * save.volume; };
export function listen(p, yaw) { ear.x = p[0]; ear.y = p[1]; ear.z = p[2]; ear.rx = -Math.cos(yaw); ear.rz = Math.sin(yaw); }

/** What the city gives back: a few hard slaps off the towers around, then a long dull roll. */
function towers() { const R = ctx.sampleRate, n = Math.round(R * 1.7), b = ctx.createBuffer(2, n, R); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; const slaps = [[.085, .5], [.16, .34], [.27, .26], [.41, .16]].map(([t, v]) => [t * (c ? 1.13 : 1), v]); for (let i = 0; i < n; i++) { const t = i / R; let v = t < .03 ? 0 : Math.exp(-t * 4.2) * .16; for (const [s, k] of slaps) if (t > s) v += k * Math.exp(-(t - s) * 55); low += (Math.random() * 2 - 1 - low) * Math.max(.05, .5 * Math.exp(-t * 3)); d[i] = low * v; } } return b; }

// Loading: six files at a time, weapons first. Loops wait until something asks for them.
let loading;
function loadAll() { if (loading) return; const list = Object.entries(TAKES).flatMap(([k, n]) => n ? Array.from({ length: n }, (_, i) => k + (i + 1)) : [k]); const next = async () => { while (list.length) await load(list.shift()); }; loading = Promise.all(Array.from({ length: 6 }, next)); }
async function load(name) {
  if (bank[name] !== undefined) return; bank[name] = null;
  try {
    const r = await fetch(`${HOME}${name}.m4a`); if (!r.ok) throw r.status; const b = await ctx.decodeAudioData(await r.arrayBuffer()), d = b.getChannelData(0); let i = 0;
    if (!LOOPS.includes(name)) while (i < d.length && Math.abs(d[i]) < .004) i++; // some decoders leave a few hundredths of silence in front
    if (i === d.length) throw 'silent'; bank[name] = { b, from: Math.max(0, i / b.sampleRate - .001), loop: [.1, b.duration] };
    if (LOOPS.includes(name)) bank[name].loop = [.1, .1 + { heart: .94, hum: 15.5, music: 910452 / 44100 }[name]];
  } catch { bank[name] = LOOPS.includes(name) ? spare(name) : false; }
  if (LOOPS.includes(name)) tend(name);
}
export const ready = async () => { await loading; return Object.entries(bank).filter(([, v]) => !v).map(([k]) => k); };

// A place in the mix: volume, side and dullness from distance. Returns null when it would be too faint or too crowded.
function spot(kind, at, gain, { reach = 11, rank = 1, len = .5, pan = 0, dull = 0, echo = 0 } = {}) {
  let v = gain, cut = dull;
  if (at) { const dx = at[0] - ear.x, dy = at[1] - ear.y, dz = at[2] - ear.z, d = Math.hypot(dx, dy, dz), side = d > .5 ? (dx * ear.rx + dz * ear.rz) / d : 0, ahead = d > .5 ? (dx * ear.rz - dz * ear.rx) / d : 1; v *= 1 / (1 + (d / reach) ** 1.7); pan = Math.max(-.8, Math.min(.8, side)); cut = 19000 / (1 + (d / (reach * .6)) ** 1.6) * (ahead < 0 ? 1 + ahead * .35 : 1); }
  if (!(v > .004)) return null;
  const now = ctx.currentTime; voices = voices.filter((o) => o.end > now); const same = voices.filter((o) => o.kind === kind);
  if (same.length >= (CAPS[kind] || 6)) hush(same[0]); else if (voices.length >= MOST) { const low = voices.reduce((a, b) => b.rank < a.rank ? b : a); if (low.rank > rank) return null; hush(low); }
  const g = ctx.createGain(); g.gain.value = v; let end = g; if (cut && cut < 17000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .3; f.frequency.value = Math.max(350, cut); end = end.connect(f); } if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; end = end.connect(p); } end.connect(out); if (echo) { const e = ctx.createGain(); e.gain.value = echo; end.connect(e).connect(room); }
  const voice = { kind, rank, g, end: now + len, nodes: [] }; voices.push(voice); g.voice = voice; return g;
}
function hush(v) { voices = voices.filter((o) => o !== v); const t = ctx.currentTime; try { v.g.gain.setTargetAtTime(0, t, .008); for (const n of v.nodes) n.stop(t + .06); } catch {} }
const often = (k, ms) => { const n = performance.now(); if (n - (last[k] ?? -1e9) < ms) return true; last[k] = n; return false; };

// One take of a recording into a spot. False means it is not here yet, so the caller synthesises instead.
function tape(g, name, { t = 0, rate = 1, vary = .05, v = 1 } = {}) {
  const n = TAKES[name]; if (n) { let i = Math.floor(Math.random() * n); if (i === turn[name]) i = (i + 1) % n; turn[name] = i; name += i + 1; }
  const s = bank[name]; if (!s) return false; const src = ctx.createBufferSource(), a = ctx.currentTime + t; src.buffer = s.b; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
  if (v !== 1) { const q = ctx.createGain(); q.gain.value = v; src.connect(q).connect(g); } else src.connect(g);
  src.start(a, s.from); g.voice.nodes.push(src); g.voice.end = Math.max(g.voice.end, a + (s.b.duration - s.from) / src.playbackRate.value); return true;
}
function hiss(g, { t = 0, len = .1, from = 3000, end = 400, type = 'lowpass', v = 1, q = .7 }) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.currentTime + t; s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, a); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), a + len); s.connect(f).connect(fade(a, len, v * 3)).connect(g); s.start(a, Math.random() * .9); s.stop(a + len + .02); g.voice.nodes.push(s); g.voice.end = Math.max(g.voice.end, a + len); }
function tone(g, { t = 0, len = .1, from = 200, end = from, type = 'sine', v = 1 }) { const o = ctx.createOscillator(), a = ctx.currentTime + t; o.type = type; o.frequency.setValueAtTime(from, a); o.frequency.exponentialRampToValueAtTime(Math.max(20, end), a + len); o.connect(fade(a, len, v)).connect(g); o.start(a); o.stop(a + len + .02); g.voice.nodes.push(o); g.voice.end = Math.max(g.voice.end, a + len); }
function fade(a, len, v) { const g = ctx.createGain(); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.001, a + len); return g; }

// Loops: say what you want as often as you like, and it starts when it can.
const BEDS = { heart: [.2, .25, .5], hum: [.17, 2.5, 1.5], music: [.2, 1.5, .8] };
function bed(name, on) { want[name] = !!on; if (ctx) tend(name); }
function tend(name) {
  const have = going[name], [v, rise, fall] = BEDS[name], t = ctx.currentTime;
  if (want[name] && !have) { if (bank[name] === undefined) { load(name); return; } const s = bank[name]; if (!s) return; const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = s.b; src.loop = true; src.loopStart = s.loop[0]; src.loopEnd = s.loop[1]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + rise); src.connect(g).connect(beds); src.start(t, s.loop[0]); going[name] = { src, g }; }
  else if (!want[name] && have) { delete going[name]; have.g.gain.cancelScheduledValues(t); have.g.gain.setTargetAtTime(0, t, fall / 4); have.src.stop(t + fall + .2); }
}
// Stand-in loops, drawn sample by sample. Every partial fits the length a whole number of times, so they join cleanly.
function spare(name) {
  const len = { heart: .94, hum: 8, music: 16 }[name], R = ctx.sampleRate, n = Math.round(len * R), b = ctx.createBuffer(1, n, R), d = b.getChannelData(0), w = 2 * Math.PI / len, whole = (f) => Math.round(f * len);
  const thump = (t) => t < 0 ? 0 : Math.sin(2 * Math.PI * (58 * t + 1.1 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 16) * Math.min(1, t * 200), chords = [[220, 262, 330], [175, 220, 262], [131, 196, 330], [196, 247, 294]];
  for (let i = 0; i < n; i++) { const t = i / R; if (name === 'heart') d[i] = .7 * thump(t) + .5 * thump(t - .2); else if (name === 'hum') d[i] = [[55, .12], [110.1, .1], [122, .06], [165, .05], [221, .02]].reduce((a, [f, v], k) => a + v * Math.sin(w * whole(f) * t + k) * (1 + .3 * Math.sin(w * (k + 1) * t)), 0); else { const c = Math.floor(t / 4) % 4, q = Math.sin(Math.PI * (t % 4) / 4) ** .6; d[i] = q * chords[c].reduce((a, f) => a + .06 * Math.sin(2 * Math.PI * f * t) + .02 * Math.sin(4 * Math.PI * f * t), .07 * Math.sin(2 * Math.PI * chords[c][0] / 2 * t)); } }
  return { b, loop: [0, len] };
}
function distant() { clearTimeout(farTimer); if (!want.hum) return; farTimer = setTimeout(() => { if (want.hum && ctx?.state === 'running' && !document.hidden) { const g = spot('far', null, .1 + Math.random() * .08, { pan: Math.random() * 1.4 - .7, rank: 0, len: 2.8 }); if (g) tape(g, 'far', { vary: .15 }); } distant(); }, 7000 + Math.random() * 13000); }

// A plain sound: a recording if it is here, otherwise the stand-in.
function play(name, { at, v = .3, kind = name, every = 0, or, ...more } = {}) { if (!ctx || (every && often(name, every))) return null; const g = spot(kind, at, v, more); if (g && !tape(g, name, more)) or?.(g); return g; }
const own = (g, at) => { if (g && !at) mine.push(g.voice); }, drop = () => { for (const v of mine) hush(v); mine = []; };
const RELOAD = { // when each part is heard, in seconds: 2.5 for the sniper, 1.15 for the pistol, 2.1 for the shotgun, 1.5 for the SMG
  sniper: [['latch', .02, .8, .9], ['rack', .16, .7, .85], ['magout', .48, .9, .9], ['magin', 1.28, 1, .9], ['charge', 1.5, .5, 1], ['bolt', 1.93, 1, 1]],
  shotgun: [['shell', .48, .9, 1], ['shell', .98, .9, 1.05], ['shell', 1.49, .9, 1.1], ['pump', 1.74, 1, 1.1]],
  smg: [['magout', .05, .9, 1.05], ['magin', .62, 1, 1.05], ['rack', 1.08, 1, 1]],
  pistol: [['magout', .03, .8, 1.15], ['magin', .44, .9, 1.15], ['rack', .8, .9, 1.1]],
};
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const chime = (g, notes, gap, v = 1, rate = 1) => notes.forEach((n, i) => { const r = rate * 2 ** (n / 12); if (!tape(g, 'medal', { t: i * gap, rate: r, vary: 0, v })) tone(g, { t: i * gap, len: .22, from: 392 * r, type: 'triangle', v: .6 * v }); });
const ui = { kind: 'ui', rank: 2 };

export const sound = {
  shot(id, at) {
    if (!ctx || (at && often('s' + id + Math.round(at[0]) + Math.round(at[2]), 24))) return; const big = id === 'sniper' || id === 'shotgun', light = id === 'smg'; if (!at) drop();
    const g = spot('shot', at, (big ? 1.05 : light ? .6 : .88) * (at ? .95 : 1), { reach: big ? 20 : 13, rank: at ? 4 : 6, len: .3, echo: at ? (big ? .9 : light ? .3 : .5) : big ? .6 : light ? .14 : .26 }); if (!g) return;
    // Your own gun has layers the others do not: a crack at the front, and a blow low down that you feel more than hear
    if (!at) { if (big) { hiss(g, { len: .035, from: 9000, end: 3800, v: .3 }); tone(g, { len: .5, from: 105, end: 29, v: 1.15 }); hiss(g, { t: .01, len: .26, from: 420, end: 60, v: .55 }); } else if (light) { hiss(g, { len: .016, from: 8000, end: 3600, v: .16 }); tone(g, { len: .075, from: 190, end: 60, v: .6 }); } else { hiss(g, { len: .022, from: 8000, end: 3600, v: .22 }); tone(g, { len: .17, from: 165, end: 44, v: .95 }); hiss(g, { t: .004, len: .09, from: 600, end: 110, v: .4 }); } }
    if (tape(g, id, { vary: .035, rate: light ? 1 : big ? .94 : .86 })) return;
    if (big) { hiss(g, { len: .55, from: 7500, end: 160, v: .3 }); tone(g, { len: .24, from: 900, end: 40, type: 'sawtooth', v: .4 }); } else { hiss(g, { len: .11, from: 5600, end: 800, v: .6 }); tone(g, { len: .1, from: 1300, end: 180, type: 'square', v: .25 }); }
  },
  bolt(at) { const g = play('bolt', { at, v: .34, reach: 5, rank: 3, or: (g) => { for (const t of [.02, .22]) hiss(g, { t, len: .06, from: 3000, end: 1500, type: 'bandpass', v: 1, q: 2 }); } }); own(g, at); },
  /** The fore-end of a shotgun, back and forth. */
  pump(at) { const g = play('pump', { at, v: .36, reach: 5, rank: 3, or: (g) => { for (const t of [0, .17]) hiss(g, { t, len: .06, from: 2600, end: 1200, type: 'bandpass', v: 1, q: 2 }); } }); own(g, at); },
  impact(at, big) { play('impact', { at, v: big ? .85 : .55, rate: big ? .8 : 1, reach: big ? 11 : 7, echo: big ? .4 : .15, every: 18, vary: .12, or: (g) => { hiss(g, { len: .05, from: 6000, end: 2500, type: 'bandpass', v: .9 }); tone(g, { len: .12, from: 2300, end: 1900, v: .3 }); } }); },
  whiz(at) { play('whiz', { at, v: .7, reach: 6, every: 50, rank: 3, vary: .1, or: (g) => hiss(g, { len: .2, from: 5200, end: 900, type: 'bandpass', v: .9, q: 3 }) }); },
  hit(head, hard = .4) { const g = play(head ? 'head' : 'hit', { v: head ? .66 : .85, kind: 'hit', rank: 6, len: .1, vary: .03, or: (g) => { tone(g, { len: .06, from: head ? 1900 : 1150, end: head ? 1500 : 900, type: 'square', v: .35 }); if (head) tone(g, { t: .05, len: .1, from: 2500, end: 2300, v: .5 }); } }); if (g) tone(g, { len: .05, from: head ? 2100 : 1400, end: head ? 1700 : 1000, type: 'triangle', v: .4 }); if (g) { tone(g, { len: .07 + hard * .07, from: 210, end: 62, v: .55 + hard * .4 }); hiss(g, { len: .03, from: 1500, end: 300, v: .25 }); } },
  assist() { play('kill', { v: .24, rank: 6, rate: 1.3, or: (g) => { tone(g, { len: .09, from: 780, type: 'triangle', v: .5 }); } }); },
  kill(head) { const g = play('kill', { v: .56, rank: 6, vary: .02, or: (g) => { tone(g, { len: .09, from: 620, type: 'triangle', v: .6 }); tone(g, { t: .08, len: .16, from: 930, type: 'triangle', v: .7 }); } }); if (!g) return; tone(g, { len: .36, from: 125, end: 33, v: 1.25 }); hiss(g, { len: .09, from: 2600, end: 180, v: .4 }); if (head) tape(g, 'head', { t: .03, rate: .8, v: .8 }); },
  hurt(hard = .4) { const g = play('hurt', { v: .7 + hard * .3, every: 90, rank: 5, or: (g) => { hiss(g, { len: .12, from: 700, end: 150, v: .9 }); tone(g, { len: .12, from: 170, end: 70, type: 'sawtooth', v: .35 }); } }); if (g) tone(g, { len: .2, from: 130, end: 45, v: .8 }); },
  die(at) { play('die', { at, v: .5, rank: 4, or: (g) => tone(g, { len: .35, from: 420, end: 90, type: 'triangle', v: .7 }) }); },
  reload(id, at) { if (!ctx) return; const g = spot('reload', at, at ? .3 : .34, { reach: 5, rank: 3, len: 1 }); if (!g) return; if (!at) drop(); own(g, at); for (const [name, t, v, rate] of RELOAD[id] || RELOAD.pistol) if (!tape(g, name, { t, v, rate, vary: .03 })) { if (name === 'charge') tone(g, { t, len: .4, from: 180, end: 620, v: .2 }); else hiss(g, { t, len: .07, from: 2400, end: 1300, type: 'bandpass', v: v, q: 2 }); } },
  draw(id) { if (!ctx) return; if (id === 'knife') { drop(); play('parry', { v: .22, kind: 'draw', rate: .85, rank: 3 }); return; } drop(); play(id === 'sniper' || id === 'shotgun' ? 'draw1' : 'draw2', { v: .24, kind: 'draw', rank: 3, or: (g) => hiss(g, { len: .07, from: 1700, end: 3000, type: 'bandpass', v: .9 }) }); },
  empty() { play('empty', { v: .36, every: 200, rank: 3, or: (g) => tone(g, { len: .03, from: 900, end: 700, type: 'square', v: .5 }) }); },
  step(at, hard) { const g = play('step', { at, v: (at ? .32 : .22) * (hard ? 1.35 : 1), reach: 6.5, every: at ? 0 : 90, rank: at ? 2 : 1, vary: .09, rate: hard ? 1.05 : .95, or: (g) => hiss(g, { len: .07, from: hard ? 1400 : 900, end: 160, v: .9 }) }); if (g && !at) tone(g, { len: .06, from: 100, end: 52, v: hard ? .6 : .35 }); },
  jump(at) { play('jump', { at, v: .15, reach: 5, or: (g) => hiss(g, { len: .12, from: 400, end: 1200, type: 'bandpass', v: .9 }) }); },
  again(at) { const g = play('jump', { at, v: .2, reach: 5, rate: 1.35, or: (g) => hiss(g, { len: .12, from: 700, end: 2200, type: 'bandpass', v: .9 }) }); if (g) tape(g, 'dash', { rate: 1.5, v: .6 }); },
  vault(at) { const g = play('step', { at, v: .34, reach: 6, rank: 2, rate: .85, or: (g) => hiss(g, { len: .1, from: 900, end: 200, v: 1 }) }); if (g) { tape(g, 'jump', { rate: .9, v: .6 }); tape(g, 'step', { t: .17, rate: 1.1, v: .7 }); } },
  /** n: 0 a hop, 1 a long fall. */
  land(n, at) { const g = play('land', { at, v: .22 + n * .34, reach: 6, rate: 1.06 - n * .22, or: (g) => hiss(g, { len: .14, from: 700, end: 90, v: 1 }) }); if (g && !at) tone(g, { len: .1 + n * .16, from: 110, end: 36, v: .5 + n * .7 }); },
  dash(at) { play('dash', { at, v: at ? .42 : .4, reach: 8, rank: 3, vary: .06, or: (g) => hiss(g, { len: .22, from: 900, end: 4200, type: 'bandpass', v: 1 }) }); },
  lift(at) { play('lift', { at, v: .42, reach: 9, rank: 3, vary: .03, or: (g) => tone(g, { len: .35, from: 180, end: 760, type: 'triangle', v: .6 }) }); },
  fell(at) { play('fell', { at, v: .4, reach: 14, rank: 4, or: (g) => tone(g, { len: .7, from: 620, end: 70, type: 'triangle', v: .5 }) }); },
  slash(at) { play('slash', { at, v: .5, reach: 7, rank: 3, vary: .08, or: (g) => hiss(g, { len: .16, from: 5200, end: 1500, type: 'bandpass', v: 1, q: 2 }) }); },
  parry(at) { play('parry', { at, v: .3, reach: 6, rank: 3, or: (g) => tone(g, { len: .08, from: 1500, end: 2100, type: 'triangle', v: .4 }) }); },
  clash(at) { play('clash', { at, v: .75, reach: 15, rank: 5, vary: .04, or: (g) => { hiss(g, { len: .06, from: 8000, end: 3000, v: .8 }); for (const f of [2300, 3470]) tone(g, { len: .4, from: f, v: .35 }); } }); },
  cut(at) { play('cut', { at, v: .55, reach: 8, rank: 4, or: (g) => hiss(g, { len: .1, from: 2600, end: 300, v: 1 }) }); },
  /** A gun out of a crate. */
  take(at) { play('take', { at, v: .34, reach: 7, rank: 3, vary: .01, or: (g) => [0, 4, 7].forEach((n, i) => tone(g, { t: i * .06, len: .14, from: 520 * 2 ** (n / 12), type: 'triangle', v: .5 })) }); },
  scope(on) { play(on ? 'scopein' : 'scopeout', { v: .15, kind: 'scope', rank: 2, vary: .02, or: (g) => tone(g, { len: .07, from: on ? 700 : 1100, end: on ? 1100 : 700, v: .5 }) }); },
  click() { play('click', { ...ui, v: .3, vary: .02, or: (g) => tone(g, { len: .05, from: 480, end: 720, type: 'triangle', v: .7 }) }); },
  hover() { play('hover', { ...ui, v: .26, every: 35, vary: .03, or: (g) => tone(g, { len: .03, from: 1200, v: .5 }) }); },
  open() { play('open', { ...ui, v: .17, vary: 0, or: (g) => tone(g, { len: .14, from: 300, end: 620, v: .6 }) }); },
  close() { play('close', { ...ui, v: .16, vary: 0, or: (g) => tone(g, { len: .14, from: 620, end: 300, v: .6 }) }); },
  respawn() { play('respawn', { v: .28, rank: 4, vary: .01, or: (g) => tone(g, { len: .5, from: 200, end: 900, type: 'triangle', v: .5 }) }); },
  medal(n = 1) { if (!ctx) return; n = Math.max(1, Math.min(6, Math.round(n) || 1)); const g = spot('medal', null, .32, { rank: 5 }); if (g) chime(g, SCALE.slice(n - 1, n - 1 + Math.min(n, 4)), .085); },
  /** One line of style: a tick, higher with every step of the rank. */
  tick(rank) { const g = play('click', { ...ui, v: .2, vary: .01, rate: 1 + rank * .12 }); if (g) tone(g, { len: .05, from: 520 * 2 ** (rank / 6), type: 'square', v: .16 }); },
  /** A new rank. */
  rank(n) { if (!ctx) return; const g = spot('medal', null, .3, { rank: 5 }); if (!g) return; const r = 2 ** (SCALE[n] / 12); chime(g, [0, 7, 12], .055, .8, r); for (const f of [98, 147]) tone(g, { len: .34, from: f * r, end: f * r * 1.02, type: 'sawtooth', v: .14 }); },
  warn() { play('warn', { v: .26, every: 300, rank: 4, vary: 0, or: (g) => tone(g, { len: .1, from: 1000, type: 'square', v: .3 }) }); },
  horn(win) { if (!ctx) return; const g = spot('horn', null, .28, { rank: 7, len: 1.5 }); if (!g) return; chime(g, win ? [0, 4, 7, 12] : [3, 0, -5], win ? .13 : .2, .9, win ? 1 : .75); for (const n of win ? [-12, -5, 0, 4] : [-24, -12, -9]) tone(g, { t: win ? .39 : .4, len: win ? 1.5 : 1.3, from: 392 * 2 ** (n / 12), type: 'triangle', v: .16 }); },
  /** Everything as if through a wall, or clear again: for bullet time. */
  muffle(on) { if (!ctx) return; const t = ctx.currentTime, f = mood.frequency; f.cancelScheduledValues(t); f.setValueAtTime(f.value, t); f.exponentialRampToValueAtTime(on ? 620 : OPEN, t + (on ? .12 : .35)); },
  /** The last shot of a match, stretched out. */
  final() { if (!ctx) return; const g = spot('horn', null, .8, { rank: 8, len: 2.6, echo: .8 }); if (!g) return; tape(g, 'sniper', { rate: .34, vary: 0, v: .9 }); tone(g, { len: 1.9, from: 92, end: 24, v: 1.1 }); hiss(g, { t: .1, len: 2.2, from: 900, end: 70, v: .22 }); for (const t of [.75, 1.45, 2.1]) { tone(g, { t, len: .2, from: 74, end: 38, v: .9 }); tone(g, { t: t + .17, len: .2, from: 62, end: 34, v: .6 }); } },
  /** One letter of the last word. */
  slam(i, win) { const g = spot('slam', null, .5, { rank: 7, len: .3, echo: .3 }); if (!g) return; tone(g, { len: .22, from: win ? 150 + i * 14 : 130 - i * 9, end: 34, v: 1 }); hiss(g, { len: .07, from: 2600, end: 200, v: .4 }); },
  low(on) { bed('heart', on); },
  ambience(on) { if (!!on === !!want.hum) return; bed('hum', on); distant(); },
  music(on) { bed('music', on); },
};
