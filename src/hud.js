// Everything flat on top of the picture while you play.
import { WEAPONS, TEAMS, MODES, COLORS, GRENADE } from '../shared/config.js';
export const $ = (s) => document.querySelector(s), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const set = (el, k, v) => { const c = el._c ??= {}; if (c[k] === v) return; c[k] = v; if (k === 'html') el.innerHTML = v; else if (k === 'text') el.textContent = v; else if (k === 'hidden') el.hidden = v; else el.style.setProperty(k, v); };
const el = {}; for (const id of ['hud', 'hurt', 'from', 'marker', 'score', 'feed', 'news', 'life', 'slots', 'ammo', 'dead', 'board']) el[id] = document.getElementById(id);
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };

// Side views of the three weapons, a blast for barrels, and a ring for headshots
const SHAPES = {
  sniper: 'M1 9h10l2-1h15v1h19v2H29l-1 2h-5l1 5h-4l-2-5h-4l-4 3H1zM13 2h13v4h-3v2h-2V6h-3v2h-2V6h-3z',
  pistol: 'M10 4h27v6H25l-2 4h-4l-2 5H9l3-9h-2zM20 11l-.6 1.6h2.4l.8-1.6z',
  grenade: 'M20 1h7l6 7-1.5 1.5L27 5v2a6.5 6.5 0 1 1-7 0z',
  blast: 'M24 0l2.6 5.6L32 3l-1 5.6 6 1.4-5 3.2 3 5-6-1-2 3-3-4-3 4-2-3-6 1 3-5-5-3.2 6-1.4L16 3l5.4 2.6z',
  head: 'M24 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM22 8h4v4h-4z',
};
const icon = (id) => `<svg class="ic ${id}" viewBox="${{ sniper: '0 0 48 20', pistol: '8 2 30 18', grenade: '16 0 20 20' }[id] ?? '14 0 20 20'}" aria-hidden="true"><path fill-rule="evenodd" d="${SHAPES[id] ?? SHAPES.blast}"/></svg>`;
const name = (o) => `<b><i style="background:${o.color}"></i>${esc(o.name)}</b>`;

export const hud = {
  aim,
  show(on) { el.hud.hidden = !on; if (!on) { el.feed.replaceChildren(); el.from.replaceChildren(); el.news.className = ''; el.marker.setAttribute('class', ''); } },
  life(hp, max) { const k = Math.max(0, hp / max); set(el.life.querySelector('i'), 'width', `${k * 100}%`); set(el.life.querySelector('b'), 'text', String(Math.max(0, Math.ceil(hp)))); el.life.classList.toggle('low', k < .35); set(el.hurt, '--low', k < .35 && hp > 0 ? (.95 - k).toFixed(2) : '0'); },
  arms(p) {
    const g = WEAPONS[p.guns[p.slot]], gun = g.kind === 'gun', left = gun ? p.mags[p.slot] : p.nades, load = gun && p.load > 0;
    set(el.slots, 'html', p.guns.map((w, i) => (w < 0 ? '' : `<div class="${i === p.slot ? 'on' : ''}${WEAPONS[w].kind !== 'gun' && !p.nades ? ' none' : ''}"><kbd>${i + 1}</kbd>${icon(WEAPONS[w].id)}${WEAPONS[w].kind === 'gun' ? '' : `<b>${p.nades}</b>`}</div>`)).join(''));
    set(el.ammo.querySelector('b'), 'text', String(left)); set(el.ammo.querySelector('span'), 'text', load ? 'Reloading' : `/ ${gun ? g.mag : GRENADE.max}`); el.ammo.classList.toggle('low', !load && left <= (gun ? g.mag * .2 : 0)); set(el.ammo, '--load', load ? (1 - p.load / g.reload).toFixed(3) : '0');
  },
  score(mode, board, me, now) {
    if (!board) return; const time = `<time>${board.phase === 'over' ? 'Final' : board.until ? clock(board.until - now) : ''}</time>`; let h;
    if (mode === 'tdm') h = `<b style="background:${TEAMS[0].color}">${board.teams[0]}</b>${time}<b style="background:${TEAMS[1].color}">${board.teams[1]}</b>`;
    else { const mine = board.rows.find((r) => r[0] === me), lead = board.rows[0]?.[0] === me, other = board.rows[lead ? 1 : 0]; h = `<b class="you"><small>You</small>${mine?.[1] ?? 0}</b>${time}<b>${other?.[1] ?? 0}<small>${lead ? 'Next' : 'Best'}</small></b>`; }
    set(el.score, 'html', h);
  },
  /** o = { by, to, gun, head, me }: by and to are { name, color }, leave by out for an accident; gun is a weapon id, anything else shows a blast; me lights the line up. */
  feed(o) { const d = document.createElement('div'); d.className = o.me ? 'me' : ''; d.innerHTML = `${o.by ? name(o.by) : ''}${icon(o.gun)}${o.head ? icon('head') : ''}${name(o.to)}`; el.feed.append(d); while (el.feed.children.length > 4) el.feed.firstChild.remove(); setTimeout(() => d.remove(), 5000); },
  news(text) { clearTimeout(this.nt); el.news.textContent = text; el.news.className = 'on'; this.nt = setTimeout(() => { el.news.className = ''; }, 3500); },
  hit(head, kill) { el.marker.setAttribute('class', ''); void el.marker.getBoundingClientRect(); el.marker.setAttribute('class', `on${head ? ' head' : ''}${kill ? ' kill' : ''}`); },
  hurt(angle) { el.hurt.className = ''; void el.hurt.offsetWidth; el.hurt.className = 'on'; if (angle === null) return; const d = document.createElement('i'); d.style.transform = `rotate(${angle}rad)`; el.from.append(d); setTimeout(() => d.remove(), 1100); },
  dead(on, by = '', left = 0) { set(el.dead, 'hidden', !on); if (on) set(el.dead, 'html', `<b>${esc(by)}</b><span>Back in ${Math.max(0, Math.ceil(left / 1000))}</span>`); },
  board(on, o) {
    set(el.board, 'hidden', !on); if (!on || !o.board) return; const { mode, board, who, me, now, code } = o, rows = board.rows.map((r) => ({ r, i: who.get(r[0]) })).filter((q) => q.i), team = mode === 'tdm';
    const line = ({ r, i }) => `<tr class="${r[0] === me ? 'me' : ''}"><td>${team ? '' : `<i style="background:${COLORS[i.color]}"></i>`}${esc(i.name)}${i.bot ? '<small>bot</small>' : ''}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`, table = (list, cap = '') => `<table>${cap}<tr><th>Player</th><th>Kills</th><th>Deaths</th></tr>${list.map(line).join('')}</table>`;
    let title = MODES[mode].name, sub = code ? `Room ${code}` : `First to ${MODES[mode].goal}`;
    if (board.phase === 'over') { const win = team ? (board.best < 0 ? null : who.get(me)?.team === board.best) : board.best === me; title = win === null ? 'A draw' : win ? (team ? 'Your team wins' : 'You win') : team ? `${TEAMS[board.best].name} wins` : `${who.get(board.best)?.name ?? 'Nobody'} wins`; sub = `Next match in ${Math.max(0, Math.ceil((board.until - now) / 1000))}`; }
    set(el.board, 'html', `<header><h2>${esc(title)}</h2><p>${esc(sub)}</p></header><div>${team ? TEAMS.map((t, k) => table(rows.filter((q) => q.i.team === k), `<caption style="background:${t.color}">${t.name}<b>${board.teams[k]}</b></caption>`)).join('') : table(rows)}</div>`);
  },
};

// ---- crosshairs
// The crosshairs, drawn straight in screen pixels so they stay sharp and sit exactly on the centre.
const cross = document.getElementById('cross'), scope = document.getElementById('scope'), g = cross.getContext('2d'), s = scope.getContext('2d');
const DARK = 'rgba(16, 18, 19, .82)', LIGHT = '#fff', ENEMY = '#ff4b33', WARM = '#f59a3c', BOX = 110, TAU = Math.PI * 2;
let was = '', lens = '';

/** A thickness in whole screen pixels that can be centred on a screen n pixels wide: odd on odd, even on even. */
const fit = (v, n) => { const t = Math.max(1, Math.round(v)); return (t ^ n) & 1 ? t + 1 : t; };

/** o = { id, gap, scope, aim, hide, target, cool, load } */
function aim(o) {
  const k = devicePixelRatio || 1, W = Math.round(innerWidth * k), H = Math.round(innerHeight * k), on = !o.hide, glass = !!(on && o.scope), load = o.load > 0 ? Math.min(1, o.load) : 0, cool = Math.max(0, Math.min(1, o.cool ?? 1));
  const key = [W, H, k, on, glass, o.id, Math.round(o.gap * k), !!o.aim, !!o.target, Math.round(cool * 50), Math.round(load * 90)].join(); if (key === was) return; was = key;
  cross.hidden = !on; scope.hidden = !glass; if (!on) return; if (glass && lens !== `${W},${H},${k}`) { lens = `${W},${H},${k}`; drawScope(W, H, k); }
  const left = Math.round(innerWidth / 2 - BOX), top = Math.round(innerHeight / 2 - BOX), wide = innerWidth - left * 2, high = innerHeight - top * 2, w = Math.round(wide * k), h = Math.round(high * k); if (cross.width !== w || cross.height !== h) { cross.width = w; cross.height = h; } else g.clearRect(0, 0, w, h);
  Object.assign(cross.style, { width: `${wide}px`, height: `${high}px`, left: `${left}px`, top: `${top}px` });
  const cx = w / 2, cy = h / 2, edge = Math.max(1, Math.round(k)), ink = o.target ? ENEMY : LIGHT, gap = Math.round(Math.max(6, Math.min(86, o.gap)) * k);
  const bars = [], arcs = [], bar = (x, y, bw, bh) => bars.push([cx + x, cy + y, bw, bh]), arc = (r, a, b, t, c, back = true) => arcs.push([r * k, a, b, t * k, c, back]);
  const dot = (v) => { const a = fit(v * k, w), b = fit(v * k, h); bar(-a / 2, -b / 2, a, b); };
  const ring = (r, v, c) => { arc(r, 0, TAU, 2, 'rgba(255, 255, 255, .35)'); arc(r, -Math.PI / 2, -Math.PI / 2 + v * TAU, 2, c, false); };
  g.globalAlpha = 1;

  if (glass) { dot(2); if (load) ring(30, load, WARM); else if (cool < 1) ring(30, cool, LIGHT); }
  else if (o.id === 'pistol') {
    const len = Math.round((o.aim ? 5 : 9) * k), a = fit(2 * k, w), b = fit(2 * k, h), gx = gap + (w & 1) / 2, gy = gap + (h & 1) / 2;
    if (load) ring(20, load, WARM); else { bar(-gx - len, -b / 2, len, b); bar(gx, -b / 2, len, b); bar(-a / 2, gy, a, len); if (!o.aim) bar(-a / 2, -gy - len, a, len); } dot(2);
  } else if (o.id === 'sniper') {
    // Four loose arcs and no centre: from the hip it only shows roughly where the shot may go.
    const r = Math.max(18, Math.min(64, o.gap)); if (load) ring(r, load, WARM); else for (let i = 0; i < 4; i++) { const m = Math.PI / 4 + i * Math.PI / 2, v = .36; arc(r, m - v, m + v, 2, cool < 1 ? 'rgba(255, 255, 255, .35)' : ink); const part = Math.max(0, Math.min(1, cool * 4 - i)); if (cool < 1 && part > 0) arc(r, m - v, m - v + part * v * 2, 2, LIGHT, false); }
  } else {
    // A lob: the arc it flies over, the aim point, and shorter and shorter steps for the drop.
    const t = fit(2 * k, h), ready = cool >= 1 ? ink : 'rgba(255, 255, 255, .4)'; arc(22, -Math.PI * .84, -Math.PI * .16, 2, ready); dot(3); [[11, 18], [19, 12], [27, 6]].forEach(([y, l]) => { const q = fit(l * k, w); bar(-q / 2, Math.round(y * k) - t / 2, q, t); });
  }

  g.lineCap = 'butt'; for (const [r, a, b, t, , back] of arcs) if (back) { const e = b - a < TAU ? edge / r : 0; g.strokeStyle = DARK; g.lineWidth = t + edge * 2; g.beginPath(); g.arc(cx, cy, r, a - e, b + e); g.stroke(); }
  g.fillStyle = DARK; for (const [x, y, bw, bh] of bars) g.fillRect(x - edge, y - edge, bw + edge * 2, bh + edge * 2);
  for (const [r, a, b, t, c] of arcs) { g.strokeStyle = c; g.lineWidth = t; g.beginPath(); g.arc(cx, cy, r, a, b); g.stroke(); }
  g.fillStyle = ink; for (const [x, y, bw, bh] of bars) g.fillRect(x, y, bw, bh);
}

/** The glass itself only changes with the window, so it is drawn once. */
function drawScope(W, H, k) {
  scope.width = W; scope.height = H; const cx = W / 2, cy = H / 2, R = Math.round(Math.min(W, H) * .42), edge = Math.max(1, Math.round(k / 2)), thin = [fit(k, W), fit(k, H)], post = [fit(4 * k, W), fit(4 * k, H)], open = Math.round(14 * k), stop = Math.round(R * .62), bars = [];
  const shade = s.createRadialGradient(cx, cy, R * .8, cx, cy, R); shade.addColorStop(0, 'rgba(16, 18, 19, 0)'); shade.addColorStop(1, 'rgba(16, 18, 19, .6)'); s.fillStyle = shade; s.beginPath(); s.arc(cx, cy, R, 0, TAU); s.fill();
  for (const d of [-1, 1]) { const at = (a, b, n) => (d < 0 ? -b - (n & 1) / 2 : a + (n & 1) / 2); bars.push([at(open, stop, W), -thin[1] / 2, stop - open, thin[1]], [at(stop, R, W), -post[1] / 2, R - stop, post[1]], [-thin[0] / 2, at(open, stop, H), thin[0], stop - open], [-post[0] / 2, at(stop, R, H), post[0], R - stop]); }
  const step = Math.round(R * .1); for (let i = 1; i <= 5; i++) { const o = i * step, tall = Math.round((i % 2 ? 4 : 7) * k) * 2; for (const d of [-1, 1]) bars.push([d * o - thin[0] / 2, -(tall + (H & 1)) / 2, thin[0], tall + (H & 1)]); const wide = Math.round((i % 2 ? 6 : 10) * k) * 2 + (W & 1); bars.push([-wide / 2, o - thin[1] / 2, wide, thin[1]]); }
  s.fillStyle = DARK; for (const [x, y, w, h] of bars) s.fillRect(cx + x - edge, cy + y - edge, w + edge * 2, h + edge * 2); s.fillStyle = '#e9ebe9'; for (const [x, y, w, h] of bars) s.fillRect(cx + x, cy + y, w, h);
  s.fillStyle = '#141617'; s.beginPath(); s.rect(0, 0, W, H); s.arc(cx, cy, R, 0, TAU, true); s.fill(); s.lineWidth = 3 * k; s.strokeStyle = '#3b3f41'; s.beginPath(); s.arc(cx, cy, R + 7 * k, 0, TAU); s.stroke(); s.lineWidth = 2 * k; s.strokeStyle = '#ce7f2f'; for (const a of [0, 1, 2, 3]) { s.beginPath(); s.arc(cx, cy, R + 7 * k, a * Math.PI / 2 - .05, a * Math.PI / 2 + .05); s.stroke(); }
}
