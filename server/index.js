// Toon Shooter's server. Each Durable Object is one room running one Game; the Worker finds you a room.
import { DurableObject } from 'cloudflare:workers';
import { Game } from '../shared/game.js';
import { MODES, VERSION, TICK_MS, SKINS, COLORS, PRIMARIES, SIDEARMS } from '../shared/config.js';

const HOME = /^https:\/\/anaydbcp\.github\.io$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const ROOMS = 12, IDLE = 120000, CODE = /^[FTS][A-Z0-9]{4}$/;
const pick = (v, n, or = 0) => (Number.isInteger(+v) && +v >= 0 && +v < n ? +v : or);
const clean = (v, n) => String(v ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, n);

export default {
  async fetch(req, env) {
    const url = new URL(req.url); if (url.pathname === '/') return new Response('Toon Shooter server'); if (url.pathname !== '/play') return new Response('not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 }); if (!HOME.test(req.headers.get('Origin') || '')) return new Response('not from here', { status: 403 });
    const ask = url.searchParams, go = (name) => env.ROOM.get(env.ROOM.idFromName(`v${VERSION}-${name}`)).fetch(req);
    // A refusal before the handshake is invisible to a browser, so reasons travel over an accepted socket
    if (ask.get('v') !== String(VERSION)) return refuse('old'); const code = ask.get('room');
    if (code) { if (!CODE.test(code)) return refuse('code'); const res = await go(`room-${code}`); return res.status === 503 ? refuse('full') : res; }
    const mode = ask.get('mode'); if (!Object.hasOwn(MODES, mode)) return refuse('mode');
    for (let i = 1; i <= ROOMS; i++) { const res = await go(`open-${mode}-${i}`); if (res.status !== 503) return res; } return refuse('full');
  },
};
function refuse(why) { const [client, ws] = Object.values(new WebSocketPair()); ws.accept(); ws.send(JSON.stringify({ t: 'no', why })); ws.close(4000, why); return new Response(null, { status: 101, webSocket: client }); }

export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.people = new Map(); this.game = null; this.timer = null; }

  async fetch(req) {
    const ask = new URL(req.url).searchParams, code = ask.get('room'), mode = code ? Object.values(MODES).find((m) => m.letter === code[0]).id : ask.get('mode'); if (this.people.size >= MODES[mode].full) return new Response('full', { status: 503 });
    if (!this.game) { this.game = new Game({ mode, map: (Math.random() * 2) | 0 }); this.last = Date.now(); this.timer = setInterval(() => this.tick(), TICK_MS); }
    const [client, ws] = Object.values(new WebSocketPair()); ws.accept(); const e = this.game.join({ name: clean(ask.get('name'), 14) || 'Player', skin: pick(ask.get('skin'), SKINS.length), color: pick(ask.get('color'), COLORS.length), primary: PRIMARIES.includes(+ask.get('p')) ? +ask.get('p') : PRIMARIES[0], side: SIDEARMS.includes(+ask.get('s')) ? +ask.get('s') : SIDEARMS[0] });
    const q = { ws, id: e.id, budget: 80, at: Date.now(), active: Date.now(), heard: Date.now(), said: 0 }; this.people.set(ws, q); this.tell(ws, JSON.stringify({ ...this.game.hello(e.id), code: code || '' }));
    ws.addEventListener('message', (m) => this.hear(q, m.data)); ws.addEventListener('close', () => this.gone(q)); ws.addEventListener('error', () => this.gone(q)); return new Response(null, { status: 101, webSocket: client });
  }
  tell(ws, text) { try { ws.send(text); } catch { /* closing already */ } }

  hear(q, data) {
    if (!this.people.has(q.ws)) return; const now = Date.now(); q.budget = Math.min(120, q.budget + (now - q.at) * .06); q.at = q.heard = now; if (--q.budget < 0) return this.drop(q, 'busy'); if (typeof data !== 'string' || data.length > 2500) return; let m; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'i') { if (Array.isArray(m.c) && m.c.some((c) => Array.isArray(c) && (c[1] || c[2] || c[5]))) q.active = now; this.game.input(q.id, m.c, m.n); }
    else if (m.t === 'p') this.tell(q.ws, JSON.stringify({ t: 'p', c: +m.c || 0 }));
    else if (m.t === 'load') this.game.load(q.id, m.p, m.s);
    else if (m.t === 'say') { const text = clean(m.m, 90); if (text && now - q.said > 700) { q.said = now; this.game.events.push(['say', q.id, text]); } }
  }
  tick() {
    // Timers wobble, so count whole ticks owed instead of trusting one call to mean one tick
    const now = Date.now(); let n = Math.floor((now - this.last + 12) / TICK_MS); if (n < 1) return; if (n > 5) { n = 5; this.last = now; } else this.last += n * TICK_MS;
    while (n--) this.game.tick(TICK_MS); const news = this.game.news(); for (const q of [...this.people.values()]) { if (now - q.heard > 20000) { this.drop(q, 'lost'); continue; } if (now - q.active > IDLE) { this.drop(q, 'idle'); continue; } this.tell(q.ws, news(q.id)); }
  }
  drop(q, why) { this.tell(q.ws, JSON.stringify({ t: 'no', why })); try { q.ws.close(4001, why); } catch { /* gone */ } this.gone(q); }
  gone(q) { if (!this.people.delete(q.ws)) return; try { q.ws.close(1000); } catch { /* gone */ } this.game.leave(q.id); if (!this.people.size) { clearInterval(this.timer); this.timer = null; this.game = null; } }
}
