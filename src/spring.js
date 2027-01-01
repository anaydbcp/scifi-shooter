// A weight on a spring: a knock moves it at once, it swings a little past where it belongs, and settles.
export class Spring {
  /** w: how fast it swings (radians a second). z: how soon it settles, 1 is without any swing. */
  constructor(w, z = .5) { this.w = w; this.z = z; this.x = this.v = 0; }
  /** Knock it: it peaks close to n, and half of that is there in the very first frame. */
  hit(n) { this.x += n * .5; this.v += n * this.w * 1.25; return this; }
  update(dt, to = 0) { const n = Math.ceil(dt / .004), h = dt / (n || 1); for (let i = 0; i < n; i++) { this.v += ((to - this.x) * this.w - 2 * this.z * this.v) * this.w * h; this.x += this.v * h; } return this.x; }
  stop() { this.x = this.v = 0; }
}
