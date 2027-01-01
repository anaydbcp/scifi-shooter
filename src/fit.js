// Keeps the game smooth on slow machines: when frames come late for a while, draw fewer pixels. If that does not help,
// something else is slow (or the browser only allows 30 frames), so go back to sharp and leave it.
// A few late frames are enough: a game that is mostly quick but stumbles every half second feels worse than a steady one.
const DUE = 16.7, LATE = 21, MANY = .07, STEP = .15, LEAST = .5;
export class Fit {
  constructor() { this.k = 1; this.off = false; this.n = this.late = this.time = this.slow = this.good = this.before = 0; this.wait = 20; }
  /** ms: how long this frame took. True when k, the share of the full resolution, has changed. */
  frame(ms) {
    if (this.off || ms > 200) return false; this.n++; this.time += ms; if (ms > LATE) this.late++; if (this.time < 1000) return false;
    const mean = this.time / this.n, bad = this.late / this.n > MANY || mean > 19.5; this.n = this.late = this.time = 0;
    if (this.before) { const was = this.before; this.before = 0; if (bad && was - mean < (was - DUE) * .15 && this.k >= 1 - STEP * 1.01) { this.off = true; this.k = 1; return true; } }
    if (bad) { this.good = 0; if (++this.slow < 2 || this.k <= LEAST) return false; this.slow = 0; if (this.tried) { this.tried = false; this.wait *= 3; } this.before = mean; this.k = Math.max(LEAST, this.k - STEP); return true; }
    this.slow = 0; if (this.k < 1 && ++this.good >= this.wait) { this.good = 0; this.tried = true; this.k = Math.min(1, this.k + STEP); return true; } return false;
  }
}
