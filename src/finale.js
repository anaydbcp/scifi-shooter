// The end of a match, before the scoreboard: the last kill in bullet time, with the camera riding the shot and then
// circling whoever it hit, and after that one huge word over the winner. Runs on its own clock, in real seconds.
import { facing } from '../shared/fighter.js';
import { BODY } from '../shared/config.js';

const RIDE = .75, SLOW = .13, WORD = 3.6, TAU = Math.PI * 2;
/** When the word comes, and when the scoreboard does. */
export const plan = (kill) => { const word = kill ? 2.9 : 1.6; return { word, board: word + WORD }; };
/** How fast the world runs: next to nothing as the shot lands, then slow, then back up to speed just before the word. */
export const pace = (t, word) => (t < .14 ? .02 : t < word - .7 ? SLOW : t < word ? SLOW + (1 - SLOW) * ((t - word + .7) / .7) ** 2 : 1);
const ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, spot = (a) => (a.alive || !a.bodyAt ? a : a.bodyAt), CONFETTI = ['#ffc45e', '#ff6a4d', '#6fe0ff', '#c79bff', '#ffffff', '#6ff0b0'];

export class Finale {
  /** from: where the shot came from [x, y, z]. prey: who it hit, or whoever to look at when time ran out. pick(): who stands under the word, asked when it comes. end: 'win', 'lose' or 'draw'. kill: was there one? calm: less movement. */
  constructor({ world, fx, from, prey, pick, end, kill, calm }) { Object.assign(this, { world, fx, from, prey, pick, hero: null, end, kill, calm, t: 0, part: 'kill', dust: 0, shake: calm ? 0 : 1, ...plan(kill) }); const a = Math.atan2(from[0] - prey.x, from[2] - prey.z); const near = kill && Math.hypot(from[0] - prey.x, from[2] - prey.z) < 4.5;   // whoever did it stands in the way: stay on the other side
    [this.turn, this.way] = this.open(prey, a, near ? [1.3, -1.3, 1.7, -1.7, 2.1, -2.1] : [.7, -.7, 1.2, -1.2, 1.8, -1.8, 2.6, 0], 3.2, [0, .6, 1.25], near); }
  get rate() { return pace(this.t, this.word); }
  get done() { return this.part === 'board'; }
  /** On by so many seconds. Says which part starts now, if one does. */
  step(dt) {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 2.2); const part = this.t < this.word ? 'kill' : this.t < this.board ? 'word' : 'board'; if (part === this.part) return ''; this.part = part;
    if (part === 'word') { const h = this.hero = this.pick(), y = this.world.floor(h.x, h.z, h.y + BODY.step); this.low = h.alive && y > -50 ? y : null; this.yaw = h.yaw; [this.front] = this.open(h, h.yaw, [.35, -.35, .8, -.8, 1.4, -1.4, 2.4, Math.PI], 3.6, [-.5, 0, .5]); this.up = undefined; if (!this.calm) this.shake = .8; } return part;
  }
  /** Where to start circling somebody, and which way round, so that nothing gets in between. sweep: the angles it will pass. away: only ever further from base. */
  open(a, base, list, far, sweep, away = false) { const o = spot(a); let best = [base + list[0], 1], most = 0; for (const d of list) for (const way of (d < 0 ? [-1, 1] : [1, -1]).slice(0, away ? 1 : 2)) { const r = Math.min(...sweep.map((e) => this.room(o.x, o.y + .9, o.z, base + d + way * e, .2, far))); if (r > most + .25) { most = r; best = [base + d, way]; } } return best; }
  room(x, y, z, a, up, far) { const l = Math.hypot(1, up); return this.world.ray(x, y, z, Math.sin(a) / l, up / l, Math.cos(a) / l, far, null, false); }
  /** The winner stands on the floor, looks up from the gun and waves. */
  pose(a, wave, ground) { if (a !== this.hero || this.part === 'kill' || !a.alive) return; if (this.low !== null) a.y = this.low; a.yaw = this.yaw; a.pitch = 0; a.calm = true; a.flags |= ground; if (this.end !== 'lose' || !a.info.self) a.flags |= wave; }
  /** Put the camera where it belongs. */
  film(cam, dt) {
    const word = this.part !== 'kill', o = spot(word ? this.hero : this.prey), slow = this.calm ? .25 : 1; let a, far, up, aim, fov;
    if (word) { const t = this.t - this.word; a = this.front + Math.sin(t * .28) * .5 * slow; far = 3.15 + .9 * Math.exp(-t * 2.4); up = -.12; aim = this.hero.alive ? .86 : .2; fov = 52; }
    else { a = this.turn + this.way * this.t * .42 * slow; far = 3.1 - ease(this.t / this.word) * .7; up = .2; aim = .85; fov = 56; }
    const y = o.y + (word && this.hero.alive ? 1.05 : .9);
    // Something in the way after all: look over it
    if (this.room(o.x, y, o.z, a, up, 2.2) < 2) up = [.7, 1.3, 2].find((v) => this.room(o.x, y, o.z, a, v, 2.4) >= 2) ?? up; up = this.up = this.up === undefined ? up : this.up + (up - this.up) * Math.min(1, dt * 6);
    const l = Math.hypot(1, up), r = Math.max(.7, Math.min(far, this.room(o.x, y, o.z, a, up, far + .3) - .3)), at = [o.x + Math.sin(a) / l * r, y + up / l * r, o.z + Math.cos(a) / l * r];
    const k = word || this.calm || !this.kill ? 1 : ease(this.t / RIDE); for (let i = 0; i < 3; i++) at[i] = this.from[i] + (at[i] - this.from[i]) * k;
    cam.fov = fov + (word ? 0 : (1 - k) * 22); cam.position.set(...at); cam.lookAt(o.x, o.y + aim, o.z); const s = this.shake * this.shake * .06, n = this.t * 1000; cam.rotateX(Math.sin(n * .071) * s); cam.rotateY(Math.sin(n * .083) * s); cam.rotateZ(Math.sin(n * .067) * s + (word ? -.05 * slow : .09 * this.way * k * slow)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (word && !this.calm) this.rain(o, dt);
  }
  /** Paper for the winners, embers for the others. */
  rain(o, dt) { this.dust += dt * (this.end === 'win' ? 95 : this.end === 'lose' ? 26 : 0); for (; this.dust >= 1; this.dust--) { const a = Math.random() * TAU, r = .5 + Math.random() * 3.2, x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r, side = () => (Math.random() - .5) * 1.6; if (this.end === 'win') this.fx.puff(x, o.y + 2.6 + Math.random() * 1.2, z, { vx: side(), vy: -.8 - Math.random(), vz: side(), drag: .3, g: .5, len: 2 + Math.random(), a: .024, b: .02, c: CONFETTI[Math.random() * CONFETTI.length | 0] }); else this.fx.puff(x, o.y + Math.random() * .5, z, { vx: side() * .3, vy: .7 + Math.random(), vz: side() * .3, drag: .3, len: 1.8, a: .02, b: .004, c: '#ff8a5a', d: '#e23b2a' }); } }
  /** What the picture is made of: how big its squares should be by now, and its colours. */
  get squares() { return this.part === 'kill' ? 4 : this.part === 'board' ? 6 : this.end === 'lose' ? 5 : 3; }
  get look() { const sad = this.end === 'lose'; if (this.part === 'kill') return { steps: 6, grey: .8, tint: sad ? '#ff8d7c' : '#ffdca0' }; return sad ? { steps: 6, grey: .8, tint: '#e07466' } : { steps: 10 }; }
}
/** Where somebody's eyes are. */
export const sight = (a) => { const d = facing(a.yaw, a.pitch); return [a.x + d[0] * .4, a.y + BODY.eye, a.z + d[2] * .4]; };
