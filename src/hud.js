// Everything flat on top of the picture while you play.
import { RANKS } from './combo.js';
import { MOVE, WEAPONS, TEAMS, MODES, COLORS } from '../shared/config.js';
export const $ = (s) => document.querySelector(s), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const set = (el, k, v) => { const c = el._c ??= {}; if (c[k] === v) return; c[k] = v; if (k === 'html') el.innerHTML = v; else if (k === 'text') el.textContent = v; else if (k === 'hidden') el.hidden = v; else el.style.setProperty(k, v); };
const el = {}; for (const id of ['hud', 'hurt', 'from', 'cut', 'take', 'marker', 'target', 'style', 'pop', 'score', 'feed', 'news', 'life', 'slots', 'ammo', 'dead', 'board', 'end']) el[id] = document.getElementById(id);
/** Start an animation from its beginning. */
const again = (d, k) => { d.classList.remove(k); void d.offsetWidth; d.classList.add(k); };
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };

// Side views of the weapons, an arrow for a fall, and a ring for headshots
const SHAPES = {
  sniper: 'M1 9h10l2-1h15v1h19v2H29l-1 2h-5l1 5h-4l-2-5h-4l-4 3H1zM13 2h13v4h-3v2h-2V6h-3v2h-2V6h-3z',
  pistol: 'M10 4h27v6H25l-2 4h-4l-2 5H9l3-9h-2zM20 11l-.6 1.6h2.4l.8-1.6z',
  shotgun: 'M3 4h13l2 1h17V3h3v2h7v4h-7v1H24l-1 1h-4l-3 7h-5l3-8H7L3 9zM23 11.5h12v3.5H24z',
  smg: 'M2 4h9v3h4V4h22v2h5v3h-5v2h-3l1 8h-5l-1-8h-4l-2 6h-5l2-6h-5V9h-4l-3 4H2z',
  knife: 'M2 8h11v5H2zM14 5h3v11h-3zM18 7h20l8 2-7 4H18z',
  fall: 'M21 1h6v9h6l-9 9-9-9h6z',
  head: 'M24 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM22 8h4v4h-4z',
};
const icon = (id) => `<svg class="ic ${id}" viewBox="${{ sniper: '0 0 48 20', pistol: '8 2 30 18', shotgun: '2 1 44 18', smg: '0 1 44 19', knife: '0 1 48 19' }[id] ?? '14 0 20 20'}" aria-hidden="true"><path fill-rule="evenodd" d="${SHAPES[id] ?? SHAPES.fall}"/></svg>`;
const name = (o) => `<b><i style="background:${o.color}"></i>${esc(o.name)}</b>`;

export const hud = {
  aim,
  show(on) { el.hud.hidden = !on; if (!on) { el.feed.replaceChildren(); el.from.replaceChildren(); el.cut.className = ''; el.news.className = ''; el.marker.setAttribute('class', ''); el.target.className = el.pop.className = el.style.className = ''; } },
  /** The style panel: rank, how much of it is left, and what earned it. Returns nothing; called every frame. */
  style(c) {
    const on = c.on || c.lines.length > 0, r = RANKS[c.rank], [h, bar, ul] = el.style.children; if (el.style.on !== on) { el.style.on = on; el.style.classList.toggle('on', on); } if (!on) return;
    if (this.rank !== c.rank) { const up = c.rank > (this.rank ?? 0); this.rank = c.rank; h.children[0].textContent = r.big; h.children[1].textContent = r.word; el.style.dataset.rank = c.rank; el.style.style.setProperty('--tint', r.color); if (up) again(h, 'up'); }
    set(bar.firstChild, 'width', `${Math.round(c.part * 100)}%`); const key = c.lines.map((l) => `${l.id}.${l.n}`).join(); if (key === this.lines) return; this.lines = key;
    const old = new Map([...ul.children].map((d) => [d.id, d])); for (const l of c.lines) { const id = `s${l.id}`; let d = old.get(id); old.delete(id); if (!d) { d = document.createElement('li'); d.id = id; ul.append(d); } else if (d.n !== l.n) again(d, 'more'); if (d.n !== l.n) { d.n = l.n; d.innerHTML = `<i>+</i>${esc(l.text)}${l.n > 1 ? `<b>x${l.n}</b>` : ''}`; } d.style.color = l.dull ? '#8b97ab' : l.tint; } for (const d of old.values()) d.remove();
  },
  /** One big word under the crosshair. Every letter lands by itself. */
  pop(big, small = '', tint = '#fff', size = 1) { const d = el.pop; d.style.setProperty('--tint', tint); d.style.setProperty('--size', size); d.innerHTML = `<b aria-label="${esc(big)}">${[...big].map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('')}</b>${small ? `<span>${esc(small)}</span>` : ''}`; again(d, 'on'); },
  life(hp, max) { const k = Math.max(0, hp / max); set(el.life.querySelector('i'), 'width', `${k * 100}%`); set(el.life.querySelector('u'), 'width', `${k * 100}%`); set(el.life.querySelector('b'), 'text', String(Math.max(0, Math.ceil(hp)))); el.life.classList.toggle('low', k < .35); set(el.hurt, '--low', k < .35 && hp > 0 ? (.75 - k).toFixed(2) : '0'); },
  arms(p) {
    const g = WEAPONS[p.guns[p.slot]], left = p.mags[p.slot], load = p.load > 0;
    set(el.slots, 'html', p.guns.map((w, i) => `<div class="${i === p.slot ? 'on' : ''}">${icon(WEAPONS[w].id)}</div>`).join(''));
    set(el.ammo, 'hidden', !!g.melee); set(el.ammo.querySelector('b'), 'text', String(left)); el.ammo.classList.toggle('low', !load && left <= g.mag * .2); el.ammo.classList.toggle('load', load);
    set(el.life.querySelector('s'), 'width', `${Math.round((p.spent ? 0 : 1 - p.dashWait / MOVE.dashWait) * 50) * 2}%`);
  },
  /** What the crate in front of you holds: one of WEAPONS, or nothing. */
  take(g) { const id = g?.id ?? ''; if (el.take.at === id) return; el.take.at = id; el.take.hidden = !g; if (g) el.take.innerHTML = `<kbd>E</kbd>${icon(g.id)}<b>${g.name}</b>`; },
  /** Yours on the left, then the best of the others. */
  score(mode, board, me, now, who) {
    if (!board) return; const part = (color, n, mine) => `<b class="${mine ? 'me' : ''}"><i style="background:${color}"></i>${n}</b>`, left = board.until ? Math.ceil((board.until - now) / 1000) : 99, time = `<time class="${board.phase !== 'over' && left <= 10 ? 'soon' : ''}">${board.phase === 'over' ? 'Final' : board.until ? clock(board.until - now) : ''}</time>`; let a, b;
    if (mode === 'tdm') { const t = who.get(me)?.team ?? 0; [a, b] = [t, 1 - t].map((k) => part(TEAMS[k].color, board.teams[k], k === t)); }
    else { const other = board.rows.find((r) => r[0] !== me), tint = (id) => COLORS[who.get(id)?.color] ?? '#fff'; a = part(tint(me), board.rows.find((r) => r[0] === me)?.[1] ?? 0, true); b = other ? part(tint(other[0]), other[1]) : ''; }
    set(el.score, 'html', a + time + b);
  },
  /** o = { by, to, gun, head, me }: by and to are { name, color }, leave by out for an accident; gun is a weapon id, anything else shows a fall; me lights the line up. */
  feed(o) { const d = document.createElement('div'); d.className = o.me ? 'me' : ''; d.innerHTML = `${o.by ? name(o.by) : ''}${o.help ? `<span>+</span>${name(o.help)}` : ''}${icon(o.gun)}${o.head ? icon('head') : ''}${name(o.to)}`; el.feed.append(d); while (el.feed.children.length > 4) el.feed.firstChild.remove(); setTimeout(() => d.remove(), 5000); },
  news(text) { clearTimeout(this.nt); el.news.textContent = text; el.news.className = 'on'; this.nt = setTimeout(() => { el.news.className = ''; }, 3500); },
  /** A hit of yours. id, was, left: who it was and how much of their health there was and is, 0 to 1. */
  hit(head, kill, id, was, left) {
    el.marker.setAttribute('class', ''); void el.marker.getBoundingClientRect(); el.marker.setAttribute('class', `on${head ? ' head' : ''}${kill ? ' kill' : ''}`); if (id === undefined) return;
    const t = performance.now(), d = el.target, [u, i] = d.firstChild.children; if (id !== this.at || t - this.hitAt > 1300) { u.style.transition = 'none'; u.style.width = `${was * 100}%`; } this.at = id; this.hitAt = t;
    d.classList.remove('on'); void d.offsetWidth; d.classList.add('on'); u.style.transition = ''; i.style.width = u.style.width = `${left * 100}%`;
  },
  /** where: gives the angle to whoever did it, asked again every frame so the mark stays true while you turn. hard: 0 to 1. key: who, so one person is one mark. side: for a knife, which way it went: a cut across the picture, and a mark only if you cannot see who it was. */
  hurt(where, hard = .4, key = 0, side = -1) { const knife = side >= 0, a = knife && where?.(), last = knife ? 650 : 1400; if (knife) { el.cut.style.setProperty('--way', side ? -1 : 1); again(el.cut, 'on'); } el.life.classList.remove('hit'); void el.life.offsetWidth; el.life.classList.add('hit'); if (!where || (knife && a !== null && Math.cos(a) > .55)) return; for (const d of [...el.from.children]) if (d.key === key) d.remove(); while (el.from.children.length > 3) el.from.firstChild.remove(); const d = document.createElement('i'); Object.assign(d, { where, key }); d.style.animationDuration = `${last}ms`; d.style.setProperty('--arc', `${Math.round(26 + hard * 44)}deg`); el.from.append(d); this.turn(); setTimeout(() => d.remove(), last); },
  turn() { for (const d of el.from.children) { const a = d.where(); if (a !== null) d.style.rotate = `${a}rad`; } },
  dead(on, by = '', left = 0, word = 'DELETED') { set(el.dead, 'hidden', !on); if (on) set(el.dead, 'html', `<h2>${word}</h2><p>${esc(by)}</p><span>Back in <b></b></span>`), el.dead.querySelector('b').textContent = Math.max(0, Math.ceil(left / 1000)); },
  /** The end of a match, over the whole picture. Without an argument it goes away.
   *  First { title, by, to, gun, head }, like a line of the feed, then { word, line, more }. kind: 'win', 'lose' or 'draw'. */
  end(o) {
    el.hud.classList.toggle('ending', !!o); set(el.end, 'hidden', !o); if (!o) { set(el.end, 'html', ''); return; } el.end.dataset.end = o.kind; el.end.dataset.part = o.word ? 'word' : 'kill'; const split = (s) => [...s].map((c, i) => `<span style="--i:${i}">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
    set(el.end, 'html', o.word ? `<u></u><u></u><u></u><div><h2 aria-label="${esc(o.word)}">${split(o.word)}</h2><p>${esc(o.line)}</p>${o.more ? `<small>${esc(o.more)}</small>` : ''}</div>` : `<div><h3 aria-label="${esc(o.title)}">${split(o.title)}</h3>${o.to ? `<p>${o.by ? name(o.by) : ''}${icon(o.gun)}${o.head ? icon('head') : ''}${name(o.to)}</p>` : ''}</div>`);
  },
  board(on, o) {
    set(el.board, 'hidden', !on); if (!on || !o.board) return; const { mode, board, who, me, now, code, best } = o, rows = board.rows.map((r) => ({ r, i: who.get(r[0]) })).filter((q) => q.i), team = mode === 'tdm';
    const line = ({ r, i }) => `<tr class="${r[0] === me ? 'me' : ''}"><td>${team ? '' : `<i style="background:${COLORS[i.color]}"></i>`}${esc(i.name)}${i.bot ? '<small>bot</small>' : ''}</td><td>${r[1]}</td><td>${r[4] ?? 0}</td><td>${r[2]}</td></tr>`, table = (list, cap = '') => `<table>${cap}<tr><th>Player</th><th>Kills</th><th>Assists</th><th>Deaths</th></tr>${list.map(line).join('')}</table>`;
    let title = MODES[mode].name, sub = code ? `Room ${code}` : `First to ${MODES[mode].goal}`;
    if (board.phase === 'over') { const win = team ? (board.best < 0 ? null : who.get(me)?.team === board.best) : board.best === me; title = win === null ? 'A draw' : win ? (team ? 'Your team wins' : 'You win') : team ? `${TEAMS[board.best].name} wins` : `${who.get(board.best)?.name ?? 'Nobody'} wins`; sub = `${best ? `Best style ${RANKS[best].big}${RANKS[best].word}. ` : ''}${code ? 'Back to the room' : 'Next match'} in ${Math.max(0, Math.ceil((board.until - now) / 1000))}`; el.board.dataset.end = win === null ? '' : win ? 'win' : 'lose'; } else delete el.board.dataset.end;
    set(el.board, 'html', `<header><h2>${esc(title)}</h2><p></p></header><div>${team ? TEAMS.map((t, k) => table(rows.filter((q) => q.i.team === k), `<caption><i style="background:${t.color}"></i>${t.name}<b>${board.teams[k]}</b></caption>`)).join('') : table(rows)}</div>`); set(el.board.querySelector('p'), 'text', sub);   // by itself, so that the countdown does not start the animations again
  },
};

// ---- crosshairs
// The crosshairs, drawn straight in screen pixels so they stay sharp and sit exactly on the centre.
const cross = document.getElementById('cross'), scope = document.getElementById('scope'), g = cross.getContext('2d'), s = scope.getContext('2d');
const DARK = 'rgba(16, 18, 19, .82)', LIGHT = '#fff', ENEMY = '#ff6a4d', BOX = 110, TAU = Math.PI * 2;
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

  if (glass) { dot(2); if (load) ring(30, load, LIGHT); else if (cool < 1) ring(30, cool, LIGHT); }
  else if (o.id === 'knife') {
    // A dot to slash by, and a ring while you are stunned
    dot(4); if (load) ring(14, load, LIGHT);
  } else if (o.id === 'shotgun') {
    // A circle as wide as the shot spreads
    const r = Math.max(20, Math.min(84, o.gap)); if (load) ring(20, load, LIGHT); else for (let i = 0; i < 4; i++) { const m = i * Math.PI / 2, v = .52; arc(r, m - v, m + v, 2, cool < 1 ? 'rgba(255, 255, 255, .5)' : ink); } dot(3);
  } else if (o.id !== 'sniper') {
    const len = Math.round((o.aim ? 5 : 9) * k), a = fit(2 * k, w), b = fit(2 * k, h), gx = gap + (w & 1) / 2, gy = gap + (h & 1) / 2;
    if (load) ring(20, load, LIGHT); else { bar(-gx - len, -b / 2, len, b); bar(gx, -b / 2, len, b); bar(-a / 2, gy, a, len); if (!o.aim) bar(-a / 2, -gy - len, a, len); } dot(2);
  } else {
    // Four loose arcs and no centre: from the hip it only shows roughly where the shot may go.
    const r = Math.max(18, Math.min(64, o.gap)); if (load) ring(r, load, LIGHT); else for (let i = 0; i < 4; i++) { const m = Math.PI / 4 + i * Math.PI / 2, v = .36; arc(r, m - v, m + v, 2, cool < 1 ? 'rgba(255, 255, 255, .35)' : ink); const part = Math.max(0, Math.min(1, cool * 4 - i)); if (cool < 1 && part > 0) arc(r, m - v, m - v + part * v * 2, 2, LIGHT, false); }
  }

  g.lineCap = 'butt'; for (const [r, a, b, t, , back] of arcs) if (back) { const e = b - a < TAU ? edge / r : 0; g.strokeStyle = DARK; g.lineWidth = t + edge * 2; g.beginPath(); g.arc(cx, cy, r, a - e, b + e); g.stroke(); }
  g.fillStyle = DARK; for (const [x, y, bw, bh] of bars) g.fillRect(x - edge, y - edge, bw + edge * 2, bh + edge * 2);
  for (const [r, a, b, t, c] of arcs) { g.strokeStyle = c; g.lineWidth = t; g.beginPath(); g.arc(cx, cy, r, a, b); g.stroke(); }
  g.fillStyle = ink; for (const [x, y, bw, bh] of bars) g.fillRect(x, y, bw, bh);
}

/** The glass itself only changes with the window, so it is drawn once. */
function drawScope(W, H, k) {
  scope.width = W; scope.height = H; const cx = W / 2, cy = H / 2, R = Math.round(Math.min(W, H) * .42), edge = Math.max(1, Math.round(k)), thin = [fit(2 * k, W), fit(2 * k, H)], open = Math.round(14 * k), bars = [];
  const shade = s.createRadialGradient(cx, cy, R * .8, cx, cy, R); shade.addColorStop(0, 'rgba(16, 18, 19, 0)'); shade.addColorStop(1, 'rgba(16, 18, 19, .6)'); s.fillStyle = shade; s.beginPath(); s.arc(cx, cy, R, 0, TAU); s.fill();
  for (const d of [-1, 1]) { const at = (n) => (d < 0 ? -R - (n & 1) / 2 : open + (n & 1) / 2); bars.push([at(W), -thin[1] / 2, R - open, thin[1]], [-thin[0] / 2, at(H), thin[0], R - open]); }
  const step = Math.round(R * .2), tick = Math.round(6 * k) * 2; for (let i = 1; i <= 3; i++) { const o = i * step; for (const d of [-1, 1]) bars.push([d * o - thin[0] / 2, -(tick + (H & 1)) / 2, thin[0], tick + (H & 1)]); bars.push([-(tick + (W & 1)) / 2, o - thin[1] / 2, tick + (W & 1), thin[1]]); }
  s.fillStyle = DARK; for (const [x, y, w, h] of bars) s.fillRect(cx + x - edge, cy + y - edge, w + edge * 2, h + edge * 2); s.fillStyle = LIGHT; for (const [x, y, w, h] of bars) s.fillRect(cx + x, cy + y, w, h);
  s.fillStyle = '#10161f'; s.beginPath(); s.rect(0, 0, W, H); s.arc(cx, cy, R, 0, TAU, true); s.fill(); s.lineWidth = 2 * k; s.strokeStyle = '#47536a'; s.beginPath(); s.arc(cx, cy, R + k, 0, TAU); s.stroke();
}
