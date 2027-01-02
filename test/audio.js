// A board for listening to every sound, and a measuring pass that renders each one offline and reports what came out.
import { wake, listen, sound, ready } from '../src/audio.js';
const near = (n) => [0, 1.6, n], CALLS = {
  'sniper': () => sound.shot('sniper'), 'sniper 15 m': () => sound.shot('sniper', near(15)), 'sniper 45 m': () => sound.shot('sniper', near(45)), 'pistol': () => sound.shot('pistol'), 'shotgun': () => sound.shot('shotgun'), 'shotgun 15 m': () => sound.shot('shotgun', near(15)), 'smg': () => sound.shot('smg'), 'smg 15 m': () => sound.shot('smg', near(15)), 'pump': () => sound.pump(), 'reload shotgun': () => sound.reload('shotgun'), 'reload smg': () => sound.reload('smg'), 'pistol 15 m': () => sound.shot('pistol', near(15)),
  'bolt': () => sound.bolt(), 'reload sniper': () => sound.reload('sniper'), 'reload pistol': () => sound.reload('pistol'), 'reload pistol 4 m': () => sound.reload('pistol', near(4)), 'draw sniper': () => sound.draw('sniper'), 'draw pistol': () => sound.draw('pistol'), 'draw knife': () => sound.draw('knife'), 'slash': () => sound.slash(), 'parry': () => sound.parry(), 'clash': () => sound.clash(), 'cut': () => sound.cut(), 'empty': () => sound.empty(),
  'hit': () => sound.hit(false), 'headshot': () => sound.hit(true), 'kill': () => sound.kill(), 'assist': () => sound.assist(), 'hurt': () => sound.hurt(), 'die 6 m': () => sound.die(near(6)), 'whiz 1 m': () => sound.whiz(near(1)), 'impact 5 m': () => sound.impact(near(5)),
  'step': () => sound.step(null, false), 'step hard': () => sound.step(null, true), 'step 4 m': () => sound.step(near(4), true), 'jump': () => sound.jump(), 'land': () => sound.land(.1), 'land hard': () => sound.land(1), 'dash': () => sound.dash(), 'dash 4 m': () => sound.dash(near(4)), 'launch pad': () => sound.lift(), 'fell': () => sound.fell(),
  'take': () => sound.take(), 'scope in': () => sound.scope(true), 'scope out': () => sound.scope(false), 'respawn': () => sound.respawn(), 'medal 1': () => sound.medal(1), 'medal 3': () => sound.medal(3), 'medal 5': () => sound.medal(5), 'warn': () => sound.warn(), 'horn win': () => sound.horn(true), 'horn lose': () => sound.horn(false),
  'click': () => sound.click(), 'hover': () => sound.hover(), 'open': () => sound.open(), 'close': () => sound.close(),
};
const LOOPS = { low: 4, ambience: 20, music: 24 };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
function weigh(buf) {
  const a = buf.getChannelData(0), b = buf.getChannelData(1), R = buf.sampleRate; let peak = 0, first = -1, end = 0, l = 0, r = 0;
  for (let i = 0; i < a.length; i++) { const v = Math.max(Math.abs(a[i]), Math.abs(b[i])); if (v > peak) peak = v; l += a[i] * a[i]; r += b[i] * b[i]; }
  for (let i = 0; i < a.length; i++) { const v = Math.max(Math.abs(a[i]), Math.abs(b[i])); if (v > peak * .01) { if (first < 0) first = i; end = i; } }
  let most = 0, hp = 0, was = 0, e = 0; const n = Math.round(R * .08), q = []; const k = Math.exp(-2 * Math.PI * 140 / R); // loudest 80 ms with the lows taken off
  for (let i = 0; i < a.length; i++) { const x = (a[i] + b[i]) / 2; hp = k * (hp + x - was); was = x; const s = hp * hp; q.push(s); e += s; if (i >= n) e -= q[i - n]; if (e > most) most = e; }
  let hi = 0, all = 0; const h = [0, 0, 0, 0], w = [0, 0, 0, 0], c = Math.exp(-2 * Math.PI * 2500 / R); for (let i = 0; i < a.length; i++) { let x = a[i]; all += x * x; for (let s = 0; s < 4; s++) { h[s] = c * (h[s] + x - w[s]); w[s] = x; x = h[s]; } hi += x * x; } // how much of it is above 2.5 kHz
  return { db: +(10 * Math.log10(most / n + 1e-12)).toFixed(1), peak: +peak.toFixed(3), start: Math.round(first / R * 1000), len: +((end - first) / R).toFixed(2), side: +(10 * Math.log10((r + 1e-12) / (l + 1e-12))).toFixed(1), bright: +(10 * Math.log10(hi / (all + 1e-12) + 1e-12)).toFixed(1) };
}
async function render(fn, secs = 3.4) { const off = new OfflineAudioContext(2, 44100 * secs, 44100); wake(off); listen([0, 1.6, 0], 0); fn(); return off.startRendering(); }
window.measure = async () => {
  const out = {}; wake(new OfflineAudioContext(2, 44100, 44100)); out.missing = await ready(); out.rows = {};
  for (const [k, fn] of Object.entries(CALLS)) { await pause(k.includes('warn') || k.includes('empty') ? 320 : 95); out.rows[k] = weigh(await render(fn)); }
  out.rows['right 10 m'] = weigh(await render(() => sound.shot('pistol', [-10, 1.6, 0]))); out.rows['behind 15 m'] = weigh(await render(() => sound.shot('sniper', near(-15))));
  for (const [k, s] of Object.entries(LOOPS)) { sound[k](true); for (let i = 0; i < 40; i++) await pause(50); const b = await render(() => sound[k](true), s); out.rows[k] = { ...weigh(b), ...seam(b, { low: .94, ambience: 15.5, music: 910452 / 44100 }[k]) }; sound[k](false); }
  // Worst case: everything at once, fifty times over.
  out.rows.chaos = weigh(await render(() => { for (let i = 0; i < 50; i++) for (const fn of Object.values(CALLS)) fn(); })); const fight = await render(() => { sound.shot('sniper'); sound.shot('pistol', near(4)); sound.shot('sniper', near(6)); sound.hurt(); sound.kill(); }); out.rows.fight = weigh(fight);
  const dice = Math.random; Math.random = () => .4; for (const m of [2, 10, 20, 30, 45]) { await pause(40); out.rows[`same take ${m} m`] = weigh(await render(() => sound.shot('sniper', near(m)))); } Math.random = dice;
  out.spread = {}; for (const [k, fn] of [['sniper', () => sound.shot('sniper')], ['pistol', () => sound.shot('pistol')], ['step', () => sound.step(near(4))], ['impact', () => sound.impact(near(4))]]) { const v = []; for (let i = 0; i < 10; i++) { await pause(25); v.push(weigh(await render(fn, 1)).db); } out.spread[k] = [Math.min(...v), Math.max(...v)]; }
  const takes = new Set(); for (let i = 0; i < 12; i++) takes.add(JSON.stringify(weigh(await render(() => sound.shot('pistol'))))); out.takes = takes.size; return out;
};
// Is the join of a loop any rougher than the rest of it?
function seam(b, len) { const d = b.getChannelData(0), R = b.sampleRate, at = Math.round(len * R), jump = (c) => { let m = 0; for (let i = c - 40; i < c + 40; i++) m = Math.max(m, Math.abs(d[i + 1] - 2 * d[i] + d[i - 1])); return m; }; if (at + R * .5 > d.length) return {}; const rest = []; for (let i = Math.round(R * 3) % at; i < at - 200; i += 997) if (i > 100) rest.push(jump(i)); rest.sort((a, c) => a - c); return { seam: +jump(at).toExponential(1), usual: +(rest[Math.floor(rest.length * .95)] || 0).toExponential(1) }; }
window.storm = async () => { wake(); let n = 0; for (let i = 0; i < 50; i++) for (const fn of Object.values(CALLS)) { fn(); n++; } for (let i = 0; i < 50; i++) for (const k of Object.keys(LOOPS)) sound[k](i % 2 === 0); for (const k of Object.keys(LOOPS)) sound[k](false); return n; };
const board = document.querySelector('#board'), add = (k, fn) => { const b = document.createElement('button'); b.textContent = k; b.onclick = () => { wake(); listen([0, 1.6, 0], 0); fn(); }; board.append(b); };
for (const [k, fn] of Object.entries(CALLS)) add(k, fn); for (const k of Object.keys(LOOPS)) { let on = false; add(`${k} on/off`, () => sound[k](on = !on)); } add('Far: pistol', () => sound.shot('pistol', [-30, 1.6, 0])); add('Far: sniper', () => sound.shot('sniper', [-30, 1.6, 0]));
document.querySelector('#run').onclick = async () => { document.querySelector('#log').textContent = JSON.stringify(await window.measure(), null, 1); };
