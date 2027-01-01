// A private room: people gather, pick sides, and one of them starts the match for everybody at once. No bots.
// The first to arrive is in charge; when they leave, whoever has been there longest takes over.
import { MODES, TICK_MS } from './config.js';
import { Game } from './game.js';

export const COUNT = 3000;
export class Lobby {
  /** tell(id, text) sends something to one person. */
  constructor({ mode, code = '', tell, rnd = Math.random }) { this.mode = mode; this.code = code; this.tell = tell; this.rnd = rnd; this.late = true; this.people = new Map(); this.next = 1; this.now = 0; this.at = 0; this.game = null; this.note = ''; this.seats = MODES[mode].full; this.fresh = false; }
  get full() { return this.people.size >= this.seats; }
  get host() { return this.people.keys().next().value; }
  side(t, but = 0) { return [...this.people.values()].filter((p) => p.team === t && p.id !== but).length; }
  /** Why it cannot start yet, or nothing. */
  short(list = [...this.people.values()]) { return this.mode === 'tdm' ? ([0, 1].some((t) => !list.some((p) => p.team === t)) ? 'sides' : '') : list.length < 2 ? 'people' : ''; }

  join({ name = 'Player' } = {}) {
    const p = { id: this.next++, name, team: this.mode === 'tdm' && this.side(1) < this.side(0) ? 1 : 0, e: 0 }; this.people.set(p.id, p); this.fresh = true;
    if (this.game && this.late) this.seat(p); else this.show(p); return p;
  }
  leave(id) { const p = this.people.get(id); if (!p) return; this.people.delete(id); if (p.e) this.game.leave(p.e); this.fresh = true; if (this.at && this.short()) this.at = 0; this.check(); }

  /** What people press. Only whoever is in charge may start, stop and change the rules. */
  say(id, m) {
    const p = this.people.get(id); if (!p || this.game) return; const boss = id === this.host;
    if (m.t === 'team' && this.mode === 'tdm' && (m.team === 0 || m.team === 1) && m.team !== p.team && this.side(m.team) < this.seats / 2) { p.team = m.team; if (this.short()) this.at = 0; }
    else if (m.t === 'late' && boss) this.late = !!m.on;
    else if (m.t === 'start' && boss && !this.at && !this.short()) { this.at = this.now + COUNT; this.note = ''; }
    else if (m.t === 'stop' && boss) this.at = 0; else return;
    this.fresh = true;
  }
  input(id, list, seen) { const p = this.people.get(id); if (p?.e) this.game.input(p.e, list, seen); }
  seat(p) { p.e = this.game.join({ name: p.name, team: p.team }).id; this.greet(p); }
  greet(p) { this.tell(p.id, JSON.stringify({ ...this.game.hello(p.e), code: this.code })); }
  begin() { this.at = 0; this.note = ''; this.game = new Game({ mode: this.mode, online: true, people: true, rnd: this.rnd }); const all = [...this.people.values()]; for (const p of all) p.e = this.game.join({ name: p.name, team: p.team }).id; for (const p of all) this.greet(p); }
  /** Back to the room, all together. */
  end(note = '') { this.game = null; this.note = note; for (const p of this.people.values()) p.e = 0; this.fresh = true; }
  check() { if (!this.game || this.game.phase === 'over') return; const why = this.short([...this.people.values()].filter((p) => p.e)); if (why) this.end(why === 'sides' ? 'The match stopped: one team is empty.' : 'The match stopped: everybody else left.'); }

  tick(ms = TICK_MS) {
    const was = Math.ceil((this.at - this.now) / 1000); this.now += ms;
    if (this.at) { if (this.now >= this.at) this.begin(); else if (Math.ceil((this.at - this.now) / 1000) !== was) this.fresh = true; }
    if (this.game) { this.game.tick(ms); const news = this.game.news(); for (const p of this.people.values()) if (p.e) this.tell(p.id, news(p.e)); if (this.game.phase === 'done') this.end(); }
    if (this.fresh) { this.fresh = false; for (const p of this.people.values()) if (!p.e) this.show(p); }
  }
  show(p) { this.tell(p.id, JSON.stringify({ t: 'lobby', me: p.id, code: this.code, mode: this.mode, host: this.host, late: this.late, busy: !!this.game, short: this.short(), note: this.note, count: this.at ? Math.max(1, Math.ceil((this.at - this.now) / 1000)) : 0, people: [...this.people.values()].map((q) => [q.id, q.name, q.team]) })); }
}
