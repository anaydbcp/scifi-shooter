// Keeps the game smooth on slow machines: when frames come late for a while, draw fewer pixels. If that does not help,
// something else is slow (or the browser only allows 30 frames), so go back to sharp and leave it.
const LATE = 19.5, STEP = .15, LEAST = .5;
export class Fit {
  constructor() { this.k = 1; this.off = false; this.list = []; this.time = 0; this.slow = this.good = 0; this.wait = 20; this.before = 0; }
  /** ms: how long this frame took. True when k, the share of the full resolution, has changed. */
  frame(ms) {
    if (this.off || ms > 200) return false; this.list.push(ms); this.time += ms; if (this.time < 1000) return false;
    const mid = this.list.sort((a, b) => a - b)[this.list.length >> 1]; this.list = []; this.time = 0;
    if (this.before) { const was = this.before; this.before = 0; if (mid > was * .93) { if (this.k >= 1 - STEP * 1.01) { this.off = true; this.k = 1; return true; } } }
    if (mid > LATE) { this.good = 0; if (++this.slow < 2 || this.k <= LEAST) return false; this.slow = 0; if (this.tried) { this.tried = false; this.wait *= 3; } this.before = mid; this.k = Math.max(LEAST, this.k - STEP); return true; }
    this.slow = 0; if (this.k < 1 && ++this.good >= this.wait) { this.good = 0; this.tried = true; this.k = Math.min(1, this.k + STEP); return true; } return false;
  }
}
