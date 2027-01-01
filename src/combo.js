// Style: what you did, how well, and how long you keep it up. Ranks rise with points and drain away, faster the higher
// you are. Doing the same thing again pays less each time. Only for show: the score of the match does not know about it.
export const RANKS = [
  { big: 'D', word: 'USTY', at: 0, drain: 4, color: '#8fd0ff' }, { big: 'C', word: 'HARGED', at: 60, drain: 5, color: '#6ff0b0' }, { big: 'B', word: 'LAZING', at: 150, drain: 7, color: '#ffe05c' },
  { big: 'A', word: 'TOMIC', at: 260, drain: 9, color: '#ffa03c' }, { big: 'S', word: 'TELLAR', at: 390, drain: 12, color: '#ff5d5d' }, { big: 'SS', word: 'UPERNOVA', at: 540, drain: 15, color: '#ff63d8' }, { big: 'SSS', word: 'INGULARITY', at: 720, drain: 19, color: '#ffffff' },
];
const TOP = 950, CHAIN = 8, LAST = 2.6, MANY = ['KILL', 'KILL', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL'];
export const TINT = { kill: '#ffffff', head: '#ffc45e', style: '#6fe0ff', hot: '#ff6a4d', odd: '#c79bff' };

/** The names for one kill, best first. f: { gun, head, aim, aimed, far, up, high, dash, left, hp, back, fell, pay, first, swap } */
export function names(f) {
  const out = [], say = (is, text, worth, tint = TINT.style) => { if (is) out.push({ text, worth, tint }); }, sniper = f.gun === 'sniper', knife = f.gun === 'knife';
  if (f.fell) { say(true, 'GRAVITY KILL', 70, TINT.odd); say(f.pay, 'PAYBACK', 35, TINT.hot); return out; }
  say(f.head, 'HEADSHOT', 50, TINT.head); say(sniper && !f.aim, 'NO SCOPE', 75, TINT.hot); say(sniper && f.aim && f.aimed < .35, 'QUICK SCOPE', 45); say(!knife && f.far > (sniper ? 38 : 24), 'LONG SHOT', 42); say(!knife && f.far < 3, 'POINT BLANK', 30);
  say(knife && f.back, 'BACKSTAB', 60, TINT.hot); say(knife && !f.back, 'SLICED', 40, TINT.hot); say(f.up, knife ? 'DEATH FROM ABOVE' : 'AIR SHOT', 34); say(f.high && !f.up, 'CLAY PIGEON', 36); say(f.dash, 'DRIVE-BY', 38); say(f.left === 0 && !knife, 'LAST BULLET', 32);
  say(f.hp > 0 && f.hp < 30, 'CLOSE CALL', 48, TINT.odd); say(f.first, 'FIRST BLOOD', 40, TINT.hot); say(f.pay, 'PAYBACK', 35, TINT.hot); say(f.swap, 'SWITCH UP', 26, TINT.odd);
  return out.sort((a, b) => b.worth - a.worth).slice(0, 3);
}

export class Combo {
  constructor() { this.best = 0; this.reset(); }
  reset() { this.points = 0; this.rank = 0; this.chain = 0; this.since = 99; this.lines = []; this.done = {}; this.gun = ''; }
  get on() { return this.points > 0; }
  /** How far into this rank, 0 to 1. */
  get part() { const a = RANKS[this.rank].at, b = RANKS[this.rank + 1]?.at ?? TOP; return Math.min(1, (this.points - a) / (b - a)); }
  give(n) { this.points = Math.min(TOP, this.points + n); while (this.rank < RANKS.length - 1 && this.points >= RANKS[this.rank + 1].at) this.rank++; this.best = Math.max(this.best, this.rank); }
  /** One more line: the same one again counts up instead, and stale ones turn grey. */
  add(text, worth, tint = TINT.style) {
    const k = this.done[text] = (this.done[text] ?? 0) + 1, pay = Math.max(.5, .9 ** (k - 1)), last = this.lines.at(-1); this.give(worth * pay);
    if (last?.text === text) { last.n++; last.t = 0; last.dull = pay < .55; } else { this.lines.push({ id: this.id = (this.id || 0) + 1, text, tint, n: 1, t: 0, dull: pay < .55 }); if (this.lines.length > 6) this.lines.shift(); }
  }
  hit(dmg, head) { this.give(dmg * .5); if (head) this.add('HEADSHOT', 22, TINT.head); }
  /** What to shout about a kill: { big, small, tint, chain }. */
  kill(f) {
    this.chain = this.since < CHAIN ? this.chain + 1 : 1; this.since = 0; const list = names({ ...f, swap: this.gun && this.gun !== f.gun && this.chain > 1 }), n = this.chain; this.gun = f.gun;
    for (const o of [...list].reverse()) this.add(o.text, o.worth, o.tint); this.add(MANY[n] ?? `KILL x${n}`, 90 + (n - 1) * 45, n > 1 ? TINT.hot : TINT.kill);
    const head = list[0]; if (n > 1) return { big: `KILL x${n}`, small: head?.text ?? '', tint: TINT.hot, chain: n }; return head ? { big: head.text, small: list[1]?.text ?? '', tint: head.tint, chain: 1 } : { big: 'KILL', small: '', tint: TINT.kill, chain: 1 };
  }
  hurt(dmg) { this.lose(dmg * .2); }
  /** Dying costs half of it, and the chain. */
  die() { this.lose(this.points / 2); this.chain = 0; this.since = 99; this.gun = ''; }
  lose(n) { this.points = Math.max(0, this.points - n); while (this.rank > 0 && this.points < RANKS[this.rank].at) this.rank--; if (!this.points) this.done = {}; }
  update(dt) { this.since += dt; for (const l of this.lines) l.t += dt; this.lines = this.lines.filter((l) => l.t < LAST); if (this.points > 0) this.lose(RANKS[this.rank].drain * dt); }
}
