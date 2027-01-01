// The knife: its shape, how a hand swings it, and knives in the air.
import * as THREE from 'three';
import { KNIFE } from '../shared/config.js';

const V3 = THREE.Vector3, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), clamp01 = (v) => Math.max(0, Math.min(1, v)), ease = (k) => k * k * (3 - 2 * k), turn = (a, r) => new THREE.Quaternion().setFromAxisAngle(a, r);

/** The model as plain parts, like the ones from the kit. The fist closes on the origin, the blade points up, its edge forward. */
export function forge() {
  const part = (name, color, g) => { g = g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]); return { name, color: new THREE.Color(color), pos: new Float32Array(g.attributes.position.array), nor: new Float32Array(g.attributes.normal.array), uv: null, idx: Uint32Array.from(g.index.array) }; };
  const slab = (pts, thick) => { const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(s, { depth: thick * .3, bevelEnabled: true, bevelThickness: thick * .35, bevelSize: thick * .6, bevelSegments: 1 }); g.translate(0, 0, -thick * .15); g.rotateY(-Math.PI / 2); return g; };
  const box = (w, h, d, y, z = 0) => new THREE.BoxGeometry(w, h, d).translate(0, y, z);
  return [part('GunWhite', '#e9eef4', slab([[-.014, .07], [.019, .07], [.024, .19], [.014, .262], [-.012, .318], [-.014, .2]], .009)), part('GunMain', '#f08a24', box(.013, .15, .006, .145, -.017)), part('GunBlack', '#20252c', box(.03, .014, .075, .062)), part('GunGrey', '#4c5460', box(.023, .125, .032, -.005)), part('GunMain', '#f08a24', box(.026, .016, .036, -.072))];
}

// A pose: where the palm is, right, up and ahead of the eye, and how the blade lies: yaw, pitch (0 up, 1.57 ahead), roll of the edge
const P = (r, u, f, yaw, pitch, roll) => ({ p: new V3(-r, u, f), q: turn(Y, yaw).multiply(turn(X, pitch)).multiply(turn(Y, roll)) });
const REST = P(.19, -.2, .44, .45, .62, .7), GUARD = P(.16, -.13, .42, 1.42, 1.22, -1.35), AWAY = P(.24, -.66, .25, 0, .6, 0);
// [seconds since it began, pose]. Each starts from wherever the hand is.
const MOVES = {
  rest: [[.15, REST]],
  slash0: [[.045, P(.33, -.06, .36, -.85, 1.15, 1.4)], [.13, P(-.14, -.17, .5, 1, 1.5, 1.5)], [.2, P(-.22, -.27, .42, 1.6, 1.6, 1.5)], [.4, REST]],
  slash1: [[.045, P(-.17, -.07, .4, 1.25, 1.2, -1.4)], [.13, P(.24, -.16, .5, -.75, 1.5, -1.5)], [.2, P(.34, -.25, .4, -1.3, 1.55, -1.5)], [.4, REST]],
  cock: [[.13, P(.27, -.03, .4, .25, -.4, .5)]],
  throw: [[.05, P(.05, -.07, .6, .1, 1.5, 0)], [.16, P(-.02, -.28, .52, .3, 2, 0)], [.3, AWAY]],
  away: [[.12, AWAY]],
  parry: [[.045, GUARD], [.3, GUARD], [.42, REST]],
  clash: [[.035, P(.12, -.08, .33, 1.5, 1, -1.35)], [.16, GUARD], [.3, REST]],
  stun: [[.06, P(.34, -.02, .36, -1.1, -.15, .3)], [.5, P(.29, -.22, .4, -.6, .3, .5)], [.8, REST]],
};
/** Moves a hand through those poses: read p and q after update(). */
export class Grip {
  constructor() { this.p = REST.p.clone(); this.q = REST.q.clone(); this.a = { p: this.p.clone(), q: this.q.clone() }; this.name = 'rest'; this.t = 9; }
  go(name) { this.name = name; this.t = 0; this.a.p.copy(this.p); this.a.q.copy(this.q); }
  /** What the fighter is doing: { cock, away, stun }. Slashes, throws and parries are told with go(). */
  update(dt, s) {
    this.t += dt; const n = this.name, list = MOVES[n], done = this.t > list.at(-1)[0];
    if (s.stun) { if (n !== 'stun') this.go('stun'); } else if (s.away) { if (n !== 'away' && (n !== 'throw' || done)) this.go('away'); } else if (s.cock) { if (n !== 'cock' && !(n.startsWith('slash') && this.t < .2)) this.go('cock'); } else if (n === 'cock' || n === 'away' || n === 'stun' || (n !== 'rest' && done)) this.go('rest');
    const T = MOVES[this.name]; let i = 0; while (i < T.length - 1 && T[i][0] < this.t) i++; const a = i ? T[i - 1][1] : this.a, t0 = i ? T[i - 1][0] : 0, k = clamp01((this.t - t0) / (T[i][0] - t0)), u = i && i < T.length - 1 ? k : ease(k); this.p.lerpVectors(a.p, T[i][1].p, u); this.q.slerpQuaternions(a.q, T[i][1].q, u);
    return this;
  }
}

/** The pale streak behind a slash: a piece of a ring that is drawn on and then fades. */
export class Streak {
  constructor(scene) {
    const N = this.n = 26, pos = [], col = [], idx = []; for (let i = 0; i <= N; i++) { const a = (i / N - .5) * 2.5, k = i / N; for (const [r, v] of [[.66, 0], [.79, .35], [.84, .9], [.855, 0]]) { pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); const c = v * k * k * .6; col.push(c * .8, c * .95, c); } if (i < N) for (let j = 0; j < 3; j++) { const o = i * 4 + j; idx.push(o, o + 4, o + 1, o + 1, o + 4, o + 5); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); this.m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); this.m.visible = false; this.m.frustumCulled = false; this.m.renderOrder = 3; scene.add(this.m); this.t = 9;
  }
  /** side 0: right to left. at: the eye, yaw and pitch: the look. */
  go(side, at, yaw = 0, pitch = 0, size = 1) { this.t = 0; const m = this.m; m.position.set(...at); m.quaternion.copy(turn(Y, yaw)).multiply(turn(X, -pitch)).multiply(turn(new V3(0, 0, 1), side ? -.14 : .2)); m.scale.set(side ? -size : size, size, size); }
  update(dt) { const t = this.t += dt, m = this.m; m.visible = t > .04 && t < .24; if (!m.visible) return; const on = clamp01((t - .04) / .09); m.geometry.setDrawRange(0, Math.ceil(on * this.n) * 18); m.material.opacity = 1 - ease(clamp01((t - .11) / .13)); }
}

/** Knives in the air and in the walls. make: gives a new model. */
export class Blades {
  constructor(scene, make) { this.scene = scene; this.make = make; this.air = new Map(); this.stuck = []; }
  add(id, p, v) { const m = this.make(); m.scale.setScalar(1.35); m.frustumCulled = false; this.scene.add(m); this.air.set(id, { m, p: [...p], v: [...v], t: 0, wait: 0 }); }
  /** The server's word for the one I threw and already see flying. */
  claim(id) { const b = this.air.get('mine'); if (!b) return false; this.air.delete('mine'); this.air.set(id, b); return true; }
  back(id, p, v) { const b = this.air.get(id); if (b) Object.assign(b, { p: [...p], v: [...v], t: 0, wait: 0 }); else this.add(id, p, v); }
  /** It has hit something at p. In a wall it stays a while. */
  stop(id, p, wall) { const b = this.air.get(id); if (!b) return; this.air.delete(id); if (!wall) { this.scene.remove(b.m); return; } const d = new V3(...b.v).normalize(); b.m.quaternion.setFromUnitVectors(Y, d); b.m.position.set(...p).addScaledVector(d, -.28); this.stuck.push({ m: b.m, t: 0 }); if (this.stuck.length > 24) this.scene.remove(this.stuck.shift().m); }
  update(dt, world, trail) {
    for (const [id, b] of this.air) {
      b.t += dt; if (b.t > 4 || b.wait > 1) { this.scene.remove(b.m); this.air.delete(id); continue; } if (b.wait) { b.wait += dt; continue; }
      b.v[1] -= KNIFE.gravity * dt; const v = Math.hypot(...b.v), d = b.v.map((q) => q / v), t = dt > 0 ? world.ray(...b.p, ...d, v * dt) : 0; b.p = b.p.map((q, i) => q + d[i] * t); if (dt > 0 && t < v * dt) b.wait = .001;   // at a wall: stay there until the server says so
      b.m.position.set(...b.p); b.m.quaternion.copy(turn(Y, Math.atan2(d[0], d[2]))).multiply(turn(X, b.t * 24)); trail(b.p, d);
    }
    this.stuck = this.stuck.filter((s) => { s.t += dt; if (s.t > 6) { this.scene.remove(s.m); return false; } if (s.t > 5.5) s.m.scale.setScalar(1.35 * (6 - s.t) * 2); return true; });
  }
  clear() { for (const b of [...this.air.values(), ...this.stuck]) this.scene.remove(b.m); this.air.clear(); this.stuck = []; }
}
