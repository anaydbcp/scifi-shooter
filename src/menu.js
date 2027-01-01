// The front page, the settings and the pause sheet.
import { MODES, ROOM, roomOf, letter } from '../shared/config.js';
import { save, keep } from './save.js';
import { $, esc } from './hud.js';
import { sound, wake } from './audio.js';
// What each quality preset sets; render scale and shadows can still be changed on their own afterwards.
const PRESETS = { low: { scale: .65, shadows: false }, medium: { scale: .85, shadows: true }, high: { scale: 1, shadows: true } };
const SHOW = { scale: (v) => `${Math.round(v * 100)}%`, turn: (v) => v.toFixed(2) };
const range = (k, label, min, max, step) => `<label class="row"><span>${label}</span><input type="range" data-s="${k}" min="${min}" max="${max}" step="${step}" value="${save[k]}"><output>${SHOW[k](save[k])}</output></label>`;
const pick = (k, label, list) => `<div class="row"><span id="l-${k}">${label}</span><div class="seg" role="group" aria-labelledby="l-${k}">${list.map(([v, n]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${String(save[k]) === v}">${n}</button>`).join('')}</div></div>`;
const sets = (during) => `<div class="sets">${range('turn', 'Sensitivity', .1, 1.9, .05)}${pick('quality', 'Quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}${range('scale', 'Render scale', .5, 1, .05)}${pick('shadows', 'Shadows', [['true', 'On'], ['false', 'Off']])}${pick('knife', `Knife mode <small>${during ? 'from your next match' : 'experimental'}</small>`, [['true', 'On'], ['false', 'Off']])}</div>`;
const keys = (list) => list.map(([k, n]) => `<span><kbd>${k}</kbd>${n}</span>`).join(''), GUNS = keys([['Space', 'jump'], ['Shift', 'dash'], ['R', 'reload'], ['1 2 3', 'guns']]), KNIVES = keys([['Click', 'slash'], ['Hold', 'throw'], ['Right click', 'parry'], ['Shift', 'dash']]);
let hooks = {}, mode = 'ffa', page = 'play', friends = false, invite = '', typed = '', told = '';

export function wire(h) {
  hooks = h; for (const root of [$('#menu'), $('#pause')]) {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; wake(); sound.click?.(); const d = b.dataset;
      if (d.set) choose(root, d.set, d.v); else if (d.mode) { mode = d.mode; menu(); } else GO[d.go]?.(b);
    });
    root.addEventListener('input', (e) => { const t = e.target, k = t.dataset.s; if (t.id === 'code') typed = t.value; else if (t.id === 'name') { save.name = t.value.slice(0, 14); keep(); } else if (k) { save[k] = +t.value; keep(); t.nextElementSibling.textContent = SHOW[k](save[k]); } });
    root.addEventListener('change', (e) => { if (e.target.dataset.s === 'scale') hooks.quality(); });
    root.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; if (e.target.id === 'code') join(); else if (e.target.id === 'name') e.target.blur(); });
  }
}
const GO = {
  play: () => hooks.play(invite ? { mode, online: true, room: invite } : { mode, knife: save.knife, online: true }), offline: () => hooks.play({ mode, knife: save.knife, online: false }), join, resume: () => hooks.resume(), leave: () => hooks.leave(),
  host: () => hooks.play({ mode, online: true, room: letter(mode, save.knife) + Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v % 32]).join('') }),
  friends: () => { friends = true; menu(); $('#code').focus(); }, other: () => { invite = ''; menu(); }, sets: () => { page = 'sets'; menu(); $('#menu [data-go=back]').focus(); }, back: () => { page = 'play'; menu(); $('#menu [data-go=sets]').focus(); },
  copy: (b) => { const t = `${location.origin}${location.pathname}?room=${b.dataset.code}`; (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => { b.textContent = 'Link copied'; }, () => { b.textContent = t; }); },
};
function choose(root, k, v) {
  save[k] = typeof save[k] === 'boolean' ? v === 'true' : v; if (k === 'quality') Object.assign(save, PRESETS[v]); keep(); hooks.quality();
  for (const b of root.querySelectorAll('[data-set]')) b.setAttribute('aria-pressed', String(save[b.dataset.set]) === b.dataset.v); const s = root.querySelector('[data-s=scale]'); s.value = save.scale; s.nextElementSibling.textContent = SHOW.scale(save.scale);
}
function join() { const c = $('#code').value.trim().toUpperCase(); if (!ROOM.test(c)) { $('#bad').hidden = false; $('#code').focus(); return; } hooks.play({ mode: modeOf(c), online: true, room: c }); }
const modeOf = (c) => roomOf(c).mode;
export function invited(c) { invite = c; mode = modeOf(c); menu(); }

/** Show the front page. A message means the server let us down, so it comes with a way to play offline. */
export function menu(message) {
  if (message !== undefined) { told = message; if (told) page = 'play'; } const m = $('#menu'), at = m.contains(document.activeElement) ? document.activeElement : null; m.hidden = false;
  m.innerHTML = page === 'sets' ? `<section class="sheet"><header><h2>Settings</h2><button class="quiet" data-go="back">Back</button></header>${sets()}</section>` : `<section class="sheet"><h1>Scifi Shooter</h1>
  ${told ? `<div class="note" role="alert"><p>${esc(told)}</p><button data-go="offline">Play offline</button></div>` : ''}
  <input id="name" maxlength="14" placeholder="Your name" aria-label="Your name" value="${esc(save.name)}" autocomplete="off" spellcheck="false">
  ${invite ? '' : `<div class="seg" role="group" aria-label="Mode">${Object.values(MODES).map((o) => `<button data-mode="${o.id}" aria-pressed="${mode === o.id}">${o.name}</button>`).join('')}</div>`}
  <button class="go" data-go="play">${invite ? `Join room ${invite}` : 'Play'}</button>
  ${friends && !invite ? `<div class="friends"><button data-go="host">Open a room</button><span>or</span><input id="code" maxlength="5" placeholder="Room code" aria-label="Room code" aria-describedby="bad" autocomplete="off" spellcheck="false" value="${esc(typed)}"><button data-go="join">Join</button></div><p id="bad" role="alert" hidden>Codes have five characters, like F7K2M.</p>` : ''}
  <div class="more">${invite ? '<button class="quiet" data-go="other">Play something else</button>' : friends ? '' : '<button class="quiet" data-go="friends">Play with friends</button>'}<button class="quiet" data-go="sets">Settings</button></div>
  <p class="keys">${(invite ? roomOf(invite).knife : save.knife) ? KNIVES : GUNS}</p></section>`;
  if (at) m.querySelector(at.id ? `#${at.id}` : at.dataset.mode ? `[data-mode=${at.dataset.mode}]` : `[data-go=${at.dataset.go}]`)?.focus();
}
export const hideMenu = () => { $('#menu').hidden = true; invite = told = ''; page = 'play'; };
export function pause(on, { code = '', online = false } = {}) { const p = $('#pause'); p.hidden = !on; if (on) p.innerHTML = `<section class="sheet"><h2>${online ? 'Menu' : 'Paused'}</h2><button class="go" data-go="resume">Resume</button>${sets(true)}<div class="more">${code ? `<button class="quiet" data-go="copy" data-code="${code}">Copy invite link</button>` : ''}<button class="quiet" data-go="leave">Leave match</button></div></section>`; }
