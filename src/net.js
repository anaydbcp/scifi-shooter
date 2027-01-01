// Two ways to reach a game that look the same from outside: a room on the server, or one running right here.
import { VERSION, TICK_MS } from '../shared/config.js';
import { Game } from '../shared/game.js';
import { save } from './save.js';

export const SERVER = import.meta.env.DEV ? 'ws://localhost:8787' : (import.meta.env.VITE_SERVER || '');
const WHY = { full: 'Every seat is taken. Try again in a moment.', old: 'A new version is out. Reload the page to get it.', code: 'That room code doesn\'t look right.', mode: 'That mode doesn\'t exist.', idle: 'You were away for a while, so your seat was given up.', lost: 'The connection dropped.', busy: 'The connection was sending too much.' };

export class Online {
  constructor({ mode, knife, room, hear, lost }) {
    this.online = true; this.hear = hear; this.ping = 0; this.over = false; const q = new URLSearchParams({ v: VERSION, name: save.name || 'Player', ...(room ? { room } : { mode, ...(knife && { knife: 1 }) }) });
    const end = (why) => { if (this.over) return; this.over = true; clearInterval(this.beat); clearTimeout(this.slow); try { this.ws.close(); } catch { /* closed */ } lost(WHY[why] || (this.joined ? WHY.lost : 'Can\'t reach the server right now. You can still play offline.'), why); };
    try { this.ws = new WebSocket(`${SERVER}/play?${q}`); } catch { setTimeout(() => end('reach')); return; }
    this.slow = setTimeout(() => end('reach'), 12000); this.ws.onmessage = (e) => { if (this.over) return; const m = JSON.parse(e.data); if (m.t === 'p') { const r = performance.now() - m.c; this.ping = this.ping ? this.ping * .7 + r * .3 : r; return; } if (m.t === 'no') return end(m.why); if (m.t === 'hi') { this.joined = true; clearTimeout(this.slow); } hear(m); };
    this.ws.onclose = () => end('closed'); this.ws.onerror = () => { }; this.beat = setInterval(() => this.send({ t: 'p', c: performance.now() }), 2000);
  }
  send(m) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 60000) this.ws.send(JSON.stringify(m)); }
  update() { }
  close() { this.over = true; clearInterval(this.beat); clearTimeout(this.slow); try { this.ws.close(1000); } catch { /* closed */ } }
}

export class Offline {
  constructor({ mode, knife, hear }) { this.online = false; this.ping = 0; this.hear = hear; this.paused = false; this.owed = 0; this.game = new Game({ mode, knife }); this.me = this.game.join({ name: save.name || 'You' }).id; setTimeout(() => { if (!this.over) { hear(JSON.parse(JSON.stringify({ ...this.game.hello(this.me), code: '' }))); this.ready = true; } }); }
  send(m) { m = JSON.parse(JSON.stringify(m)); if (m.t === 'i') this.game.input(this.me, m.c, m.n); else if (m.t === 'say') this.game.events.push(['say', this.me, m.m]); }
  update(ms) { if (this.paused || !this.ready || this.over) return; this.owed = Math.min(250, this.owed + ms); while (this.owed >= TICK_MS) { this.owed -= TICK_MS; this.game.tick(TICK_MS); this.hear(JSON.parse(this.game.news()(this.me))); } }
  close() { this.over = true; }
}
