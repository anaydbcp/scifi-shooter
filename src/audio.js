// Every sound is made on the spot from noise and oscillators, so there is nothing to download.
import { save } from './save.js';
let ctx, out, noise; const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }; const last = {};
export function wake() { if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } try { ctx = new AudioContext(); } catch { return; } out = ctx.createGain(); const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 6; out.connect(squash).connect(ctx.destination); loud(); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
export const loud = () => { if (out) out.gain.value = save.volume * save.volume; };
export function listen(p, yaw) { ear.x = p[0]; ear.y = p[1]; ear.z = p[2]; ear.rx = -Math.cos(yaw); ear.rz = Math.sin(yaw); }
function spot(at, gain, reach = 11) { const g = ctx.createGain(); let v = gain, pan = 0; if (at) { const dx = at[0] - ear.x, dy = at[1] - ear.y, dz = at[2] - ear.z, d = Math.hypot(dx, dy, dz); v *= 1 / (1 + (d / reach) ** 1.7); pan = d > .5 ? Math.max(-.8, Math.min(.8, (dx * ear.rx + dz * ear.rz) / d)) : 0; } if (v < .004) return null; g.gain.value = v; if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(out); } else g.connect(out); return g; }
function hiss(to, { t = 0, len = .1, from = 3000, end = 400, type = 'lowpass', v = 1, q = .7 }) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), a = ctx.currentTime + t; s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, a); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), a + len); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.001, a + len); s.connect(f).connect(g).connect(to); s.start(a, Math.random() * .9); s.stop(a + len + .02); }
function tone(to, { t = 0, len = .1, from = 200, end = from, type = 'sine', v = 1 }) { const o = ctx.createOscillator(), g = ctx.createGain(), a = ctx.currentTime + t; o.type = type; o.frequency.setValueAtTime(from, a); o.frequency.exponentialRampToValueAtTime(Math.max(20, end), a + len); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.001, a + len); o.connect(g).connect(to); o.start(a); o.stop(a + len + .02); }
const often = (k, ms) => { const n = performance.now(); if (n - (last[k] || 0) < ms) return true; last[k] = n; return false; };
const SHOTS = {
  ak: (g) => { hiss(g, { len: .15, from: 5200, end: 500, v: .8 }); tone(g, { len: .1, from: 190, end: 55, type: 'triangle', v: .9 }); },
  smg: (g) => { hiss(g, { len: .09, from: 6500, end: 1100, v: .6 }); tone(g, { len: .06, from: 260, end: 90, type: 'triangle', v: .55 }); },
  shotgun: (g) => { hiss(g, { len: .32, from: 3600, end: 180, v: 1.2 }); tone(g, { len: .2, from: 140, end: 36, v: 1.3 }); hiss(g, { t: .38, len: .05, from: 2600, end: 1500, type: 'bandpass', v: .35 }); hiss(g, { t: .5, len: .05, from: 1900, end: 1200, type: 'bandpass', v: .35 }); },
  sniper: (g) => { hiss(g, { len: .55, from: 7500, end: 160, v: 1.1 }); tone(g, { len: .24, from: 260, end: 34, type: 'triangle', v: 1.3 }); hiss(g, { t: .55, len: .05, from: 3000, end: 2000, type: 'bandpass', v: .3 }); },
  pistol: (g) => { hiss(g, { len: .11, from: 5600, end: 800, v: .7 }); tone(g, { len: .07, from: 300, end: 90, type: 'triangle', v: .6 }); },
  revolver: (g) => { hiss(g, { len: .26, from: 5000, end: 260, v: 1 }); tone(g, { len: .15, from: 210, end: 44, type: 'triangle', v: 1.1 }); },
  cannon: (g) => { hiss(g, { len: .42, from: 3000, end: 120, v: 1.4 }); tone(g, { len: .28, from: 110, end: 30, v: 1.5 }); },
  launcher: (g) => { tone(g, { len: .16, from: 320, end: 70, v: 1 }); hiss(g, { len: .1, from: 1400, end: 300, v: .6 }); },
  rocket: (g) => { hiss(g, { len: .7, from: 900, end: 3200, type: 'bandpass', v: .9 }); tone(g, { len: .2, from: 120, end: 40, v: 1 }); },
};
export const sound = {
  shot(id, at) { if (!ctx || (at && often('s' + id, 24))) return; const g = spot(at, at ? .5 : .38, 15); if (g) SHOTS[id]?.(g); },
  boom(at) { if (!ctx) return; const g = spot(at, 1, 22); if (!g) return; hiss(g, { len: 1, from: 1900, end: 50, v: 1.3 }); tone(g, { len: .6, from: 95, end: 24, v: 1.6 }); },
  stab(at) { if (!ctx) return; const g = spot(at, .4); if (g) hiss(g, { len: .14, from: 900, end: 4200, type: 'bandpass', v: .9 }); },
  hit(head) { if (!ctx) return; const g = spot(null, .3); tone(g, { len: .06, from: head ? 1900 : 1150, end: head ? 1500 : 900, type: 'square', v: .35 }); if (head) tone(g, { t: .05, len: .1, from: 2500, end: 2300, v: .5 }); },
  kill() { if (!ctx) return; const g = spot(null, .32); tone(g, { len: .09, from: 620, type: 'triangle', v: .8 }); tone(g, { t: .08, len: .16, from: 930, type: 'triangle', v: .9 }); },
  hurt() { if (!ctx || often('hurt', 90)) return; const g = spot(null, .5); hiss(g, { len: .12, from: 700, end: 150, v: 1 }); tone(g, { len: .12, from: 170, end: 70, type: 'sawtooth', v: .35 }); },
  die(at) { if (!ctx) return; const g = spot(at, .5); if (g) tone(g, { len: .35, from: 420, end: 90, type: 'triangle', v: .7 }); },
  reload(at) { if (!ctx) return; const g = spot(at, .3, 6); if (!g) return; for (const [t, f] of [[.05, 2100], [.3, 1500], [.62, 2600]]) hiss(g, { t, len: .05, from: f, end: f * .6, type: 'bandpass', v: .9, q: 2 }); },
  draw() { if (!ctx) return; const g = spot(null, .18); hiss(g, { len: .07, from: 1700, end: 3000, type: 'bandpass', v: .9 }); },
  empty() { if (!ctx || often('e', 200)) return; const g = spot(null, .2); tone(g, { len: .03, from: 900, end: 700, type: 'square', v: .5 }); },
  step(at, hard) { if (!ctx) return; const g = spot(at, at ? .24 : .09, 6); if (g) hiss(g, { len: .07, from: hard ? 900 : 620, end: 160, v: .9 }); },
  jump() { if (!ctx) return; const g = spot(null, .12); tone(g, { len: .12, from: 230, end: 420, v: .6 }); },
  land() { if (!ctx) return; const g = spot(null, .25); hiss(g, { len: .12, from: 500, end: 90, v: 1 }); },
  take(kind) { if (!ctx) return; const g = spot(null, .28), b = kind === 'health' ? 520 : 390; [0, 4, 7].forEach((n, i) => tone(g, { t: i * .06, len: .14, from: b * 2 ** (n / 12), type: 'triangle', v: .7 })); },
  bounce(at) { if (!ctx || often('b', 60)) return; const g = spot(at, .3, 6); if (g) tone(g, { len: .05, from: 780, end: 500, type: 'square', v: .35 }); },
  click() { if (!ctx) return; const g = spot(null, .2); tone(g, { len: .05, from: 480, end: 720, type: 'triangle', v: .8 }); },
  horn(win) { if (!ctx) return; const g = spot(null, .3); (win ? [0, 4, 7, 12] : [7, 3, 0]).forEach((n, i) => tone(g, { t: i * .15, len: .32, from: 262 * 2 ** (n / 12), type: 'sawtooth', v: .35 })); },
};
