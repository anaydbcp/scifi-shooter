// The front page, the settings and the pause sheet.
import { MODES, TEAMS } from '../shared/config.js';
import { save, keep } from './save.js';
import { $, esc } from './hud.js';
import { sound, wake } from './audio.js';
// What each quality preset sets; render scale and shadows can still be changed on their own afterwards.
const PRESETS = { low: { scale: .65, shadows: false }, medium: { scale: .85, shadows: true }, high: { scale: 1, shadows: true } };
const SHOW = { scale: (v) => `${Math.round(v * 100)}%`, turn: (v) => v.toFixed(2) };
const range = (k, label, min, max, step) => `<label class="row"><span>${label}</span><input type="range" data-s="${k}" min="${min}" max="${max}" step="${step}" value="${save[k]}"><output>${SHOW[k](save[k])}</output></label>`;
const pick = (k, label, list) => `<div class="row"><span id="l-${k}">${label}</span><div class="seg" role="group" aria-labelledby="l-${k}">${list.map(([v, n]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${String(save[k]) === v}">${n}</button>`).join('')}</div></div>`;
const sets = () => `<div class="sets">${range('turn', 'Sensitivity', .1, 1.9, .05)}${pick('quality', 'Quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}${range('scale', 'Render scale', .5, 1, .05)}${pick('shadows', 'Shadows', [['true', 'On'], ['false', 'Off']])}</div>`;
const KEYS = [['Space', 'jump'], ['Shift', 'dash'], ['R', 'reload'], ['E', 'take'], ['1 2 3', 'swap']].map(([k, n]) => `<span><kbd>${k}</kbd>${n}</span>`).join('');
let hooks = {}, mode = 'ffa', page = 'play', friends = false, invite = '', typed = '', told = '', room = null, begun = -1e9;

export function wire(h) {
  hooks = h; for (const root of [$('#menu'), $('#pause')]) {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; wake(); sound.click?.(); const d = b.dataset;
      if (d.set) choose(root, d.set, d.v); else if (d.team) hooks.say({ t: 'team', team: +d.team }); else if (d.late) hooks.say({ t: 'late', on: d.late === 'on' }); else if (d.mode) { mode = d.mode; menu(); } else GO[d.go]?.(b);
    });
    root.addEventListener('input', (e) => { const t = e.target, k = t.dataset.s; if (t.id === 'code') typed = t.value; else if (t.id === 'name') { save.name = t.value.slice(0, 14); keep(); } else if (k) { save[k] = +t.value; keep(); t.nextElementSibling.textContent = SHOW[k](save[k]); } });
    root.addEventListener('change', (e) => { if (e.target.dataset.s === 'scale') hooks.quality(); });
    root.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; if (e.target.id === 'code') join(); else if (e.target.id === 'name') e.target.blur(); });
  }
}
const GO = {
  // The same button starts and cancels, so a double click must not do both
  start: () => { begun = performance.now(); hooks.say({ t: 'start' }); }, stop: () => { if (performance.now() - begun > 700) hooks.say({ t: 'stop' }); },
  play: () => hooks.play(invite ? { mode, online: true, room: invite } : { mode, online: true }), offline: () => hooks.play({ mode, online: false }), join, resume: () => hooks.resume(), leave: () => hooks.leave(),
  host: () => hooks.play({ mode, online: true, room: MODES[mode].letter + Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v % 32]).join('') }),
  friends: () => { friends = true; menu(); $('#code').focus(); }, other: () => { invite = ''; menu(); }, sets: () => { page = 'sets'; menu(); $('#menu [data-go=back]').focus(); }, back: () => { page = 'play'; menu(); $('#menu [data-go=sets]').focus(); },
  copy: (b) => { const t = `${location.origin}${location.pathname}?room=${b.dataset.code}`; (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => { b.textContent = 'Link copied'; }, () => { b.textContent = t; }); },
};
function choose(root, k, v) {
  save[k] = k === 'shadows' ? v === 'true' : v; if (k === 'quality') Object.assign(save, PRESETS[v]); keep(); hooks.quality();
  for (const b of root.querySelectorAll('[data-set]')) b.setAttribute('aria-pressed', String(save[b.dataset.set]) === b.dataset.v); const s = root.querySelector('[data-s=scale]'); s.value = save.scale; s.nextElementSibling.textContent = SHOW.scale(save.scale);
}
function join() { const c = $('#code').value.trim().toUpperCase(); if (!/^[FT][A-Z0-9]{4}$/.test(c)) { $('#bad').hidden = false; $('#code').focus(); return; } hooks.play({ mode: modeOf(c), online: true, room: c }); }
const modeOf = (c) => Object.values(MODES).find((m) => m.letter === c[0]).id;
export function invited(c) { invite = c; mode = modeOf(c); menu(); }

/** Show the front page. A message means the server let us down, so it comes with a way to play offline. */
export function menu(message) {
  if (message !== undefined) { told = message; if (told) page = 'play'; } const m = $('#menu'), at = m.contains(document.activeElement) ? document.activeElement : null; m.hidden = false;
  m.classList.toggle('room', !!room); m.innerHTML = room && page !== 'sets' ? waiting(room) : page === 'sets' ? `<section class="sheet"><header><h2>Settings</h2><button class="quiet" data-go="back">Back</button></header>${sets()}</section>` : `<section class="sheet"><h1>Scifi Shooter</h1>
  ${told ? `<div class="note" role="alert"><p>${esc(told)}</p><button data-go="offline">Play offline</button></div>` : ''}
  <input id="name" maxlength="14" placeholder="Your name" aria-label="Your name" value="${esc(save.name)}" autocomplete="off" spellcheck="false">
  ${invite ? '' : `<div class="seg" role="group" aria-label="Mode">${Object.values(MODES).map((o) => `<button data-mode="${o.id}" aria-pressed="${mode === o.id}">${o.name}</button>`).join('')}</div>`}
  <button class="go" data-go="play">${invite ? `Join room ${invite}` : 'Play'}</button>
  ${friends && !invite ? `<div class="friends"><button data-go="host">Open a room</button><span>or</span><input id="code" maxlength="5" placeholder="Room code" aria-label="Room code" aria-describedby="bad" autocomplete="off" spellcheck="false" value="${esc(typed)}"><button data-go="join">Join</button></div><p id="bad" role="alert" hidden>Codes have five characters, like F7K2M.</p>` : ''}
  <div class="more">${invite ? '<button class="quiet" data-go="other">Play something else</button>' : friends ? '' : '<button class="quiet" data-go="friends">Play with friends</button>'}<button class="quiet" data-go="sets">Settings</button></div>
  <p class="keys">${KEYS}</p></section>`;
  if (at) m.querySelector(at.id ? `#${at.id}` : ['mode', 'team', 'late', 'go'].filter((k) => at.dataset[k]).map((k) => `[data-${k}="${at.dataset[k]}"]`)[0] || 'button')?.focus();
}
/** The private room everybody waits in. null: no longer in one. */
export function gather(r) { room = r; if (r) { mode = r.mode; if (page !== 'sets' || $('#menu').hidden) menu(); } }
function waiting({ me, code, mode, host, late, busy, short, note, count, people }) {
  const tdm = mode === 'tdm', boss = me === host, chief = esc(people.find((p) => p[0] === host)?.[1] ?? ''), seats = MODES[mode].full, mine = people.find((p) => p[0] === me)?.[2];
  const seat = (p) => (p ? `<li class="${p[0] === me ? 'me' : ''}"><span>${esc(p[1])}</span>${p[0] === host ? '<small>host</small>' : p[0] === me ? '<small>you</small>' : ''}</li>` : '<li class="free">Open</li>'), list = (l, n) => `<ul>${Array.from({ length: n }, (_, i) => seat(l[i])).join('')}</ul>`;
  const sides = tdm ? `<div class="sides">${TEAMS.map((t, k) => { const l = people.filter((p) => p[2] === k); return `<div style="--team:${t.color}"><h3>${t.name}<b>${l.length}</b></h3>${list(l, seats / 2)}<button data-team="${k}" ${mine === k || l.length >= seats / 2 || busy ? 'disabled' : ''}>${mine === k ? 'Your team' : l.length >= seats / 2 ? 'Full' : `Join ${t.name}`}</button></div>`; }).join('')}</div>` : `<div class="sides one"><div>${list(people, seats)}</div></div>`;
  const need = short === 'people' ? 'Waiting for one more player' : short === 'sides' ? (people.length < 2 ? 'Waiting for one more player' : 'Each team needs a player') : '';
  const go = busy ? '<p class="wait">A match is on. You play in the next one.</p>' : count ? `<button class="go" data-go="stop" ${boss ? '' : 'disabled'}>${boss ? `Starting in ${count}. Cancel` : `Starting in ${count}`}</button>` : boss ? `<button class="go" data-go="start" ${need ? 'disabled' : ''}>${need || 'Start match'}</button>` : `<p class="wait">${need || `Waiting for ${chief} to start`}</p>`;
  return `<section class="sheet"><header><h2>Room ${code}</h2><button class="copy" data-go="copy" data-code="${code}">Copy link</button></header><p class="sub">${MODES[mode].name}, first to ${MODES[mode].goal}. ${people.length} of ${seats} players.</p>
  ${note ? `<div class="note" role="status"><p>${esc(note)}</p></div>` : ''}${sides}
  <div class="row"><span id="l-late">Late joining</span><div class="seg" role="group" aria-labelledby="l-late">${[['on', 'On'], ['off', 'Off']].map(([v, n]) => `<button data-late="${v}" aria-pressed="${late === (v === 'on')}" ${boss && !busy ? '' : 'disabled'}>${n}</button>`).join('')}</div></div>
  <div role="status">${go}</div><div class="more"><button class="quiet" data-go="leave">Leave room</button><button class="quiet" data-go="sets">Settings</button></div></section>`;
}
export const hideMenu = () => { $('#menu').hidden = true; invite = told = ''; page = 'play'; };
export function pause(on, { code = '', online = false } = {}) { const p = $('#pause'); p.hidden = !on; if (on) p.innerHTML = `<section class="sheet"><h2>${online ? 'Menu' : 'Paused'}</h2><button class="go" data-go="resume">Resume</button>${sets()}<div class="more">${code ? `<button class="quiet" data-go="copy" data-code="${code}">Copy invite link</button>` : ''}<button class="quiet" data-go="leave">Leave match</button></div></section>`; }
