// Numbers both sides agree on. Change anything here that alters the simulation and bump VERSION.
export const VERSION = 4;
export const STEP = 1 / 60;          // one command covers this much time
export const TICK_MS = 50;           // server tick
export const INTERP_MS = 110;        // how far in the past other fighters are drawn
export const HIGHEST_REWIND = 400;

export const BODY = { r: .36, step: .45, h: 1.84, eye: 1.66, head: 1.69, top: 1.5, headR: .23, wide: .34 };
// Speeds in metres a second. ground, air and brake are how much of that can change in a second: on the floor, steering
// in the air, and letting go in the air. fall replaces gravity on the way down, so a jump lands harder than it starts.
// dash: how fast, for dashTime seconds, dashWait seconds from one to the next. late: a jump still counts this long after
// walking off an edge. early: and this long before landing. drift: steering while a launch pad carries you.
export const MOVE = { run: 7.5, aim: 4, ground: 200, air: 62, brake: 34, friction: 14, jump: 8.5, gravity: 23.2, fall: 35.6, drift: 4, dash: 27, dashTime: 11 / 60, dashWait: .9, late: .1, early: .1 };
/** What a launch pad must throw you with to land on a point. from, to: [x, y, z] of the two floors. over: how far above the higher one you fly. */
export function launch(from, to, over = 1.6) {
  const vy = Math.sqrt(2 * MOVE.gravity * (Math.max(from[1], to[1]) + over - from[1])); let y = from[1], v = vy, t = 0;
  do { v -= (v > 0 ? MOVE.gravity : MOVE.fall) * STEP; y += v * STEP; t += STEP; } while (v > 0 || y > to[1]); return { vx: (to[0] - from[0]) / t, vy, vz: (to[2] - from[2]) / t };
}
// Changing weapon takes draw seconds. A click that comes up to early seconds too soon still counts.
export const READY = { draw: .15, early: .12, settle: .2 };

// Everybody carries the first three; in knife mode only the last. The place in this list is also the key you press, less one.
// bloom: what each shot adds to the spread, up to top, until the trigger rests. far, least: where damage stops falling, and at what share.
export const WEAPONS = [
  { id: 'sniper', name: 'Sniper', dmg: 82, rate: 1.25, mag: 5, reload: 2.5, spread: .045, bloom: 0, top: 0, near: 200, far: 300, least: 1, zoom: 17, scope: true, kick: .05 },
  { id: 'smg', name: 'SMG', dmg: 13, rate: .083, mag: 32, reload: 1.5, spread: .008, bloom: .0014, top: .026, near: 12, far: 32, least: .4, zoom: 58, auto: true, kick: .005 },
  { id: 'pistol', name: 'Pistol', dmg: 24, rate: .17, mag: 12, reload: 1.15, spread: .004, bloom: .005, top: .025, near: 22, far: 50, least: .55, zoom: 54, kick: .014 },
  { id: 'knife', name: 'Knife', dmg: 50, rate: .42, mag: 1, reload: .85, spread: 0, bloom: 0, top: 0, near: 200, far: 300, least: 1, zoom: 74, melee: true, kick: 0 },
];
export const W = Object.fromEntries(WEAPONS.map((w, i) => [w.id, i]));
export const HEADSHOT = 1.6;
// A slash lands blow seconds after the click, on anyone within reach metres and wide radians of where you look.
// Holding for hold seconds readies a throw. guard: how long a parry protects, against what comes from within front radians;
// rest: from one parry to the next; stun: what a parried attacker waits.
export const KNIFE = { reach: 2.7, wide: .75, blow: .09, hold: .36, thrown: 75, speed: 42, gravity: 7, fat: .1, guard: .34, front: 1.25, rest: .85, stun: .8 };

// Buttons held down during one command
export const B = { fire: 1, aim: 2, jump: 4, dash: 8, reload: 16, wave: 32 };
// What other players see of a fighter
export const F = { alive: 1, ground: 2, fire: 4, reload: 8, aim: 16, dash: 32, safe: 64, wave: 128, cock: 256, guard: 512, stun: 1024 };

export const COLORS = ['#2f6fde', '#d8342c', '#8a49d6', '#3f9e3a', '#e35fa4', '#e2c52f', '#15968a', '#343b47'];
export const TEAMS = [{ name: 'Blue', color: '#2f6fde' }, { name: 'Red', color: '#d8342c' }];

export const MODES = {
  ffa: { id: 'ffa', letter: 'F', name: 'Free-for-all', goal: 25, time: 480, fill: 8, full: 10, respawn: 3 },
  tdm: { id: 'tdm', letter: 'T', name: 'Team deathmatch', goal: 50, time: 600, fill: 8, full: 10, respawn: 3.5 },
};
// A room code starts with a letter for its mode: F and T, or K and N for the same two with knives
export const ROOM = /^[FTKN][A-Z0-9]{4}$/;
export const roomOf = (code) => ({ mode: 'FK'.includes(code[0]) ? 'ffa' : 'tdm', knife: 'KN'.includes(code[0]) });
export const letter = (mode, knife) => (mode === 'ffa' ? 'FK' : 'TN')[+!!knife];
export const OVER_TIME = 12, SAFE_TIME = 2;
export const REGEN = { wait: 6, rate: 9 };
export const BOT_NAMES = ['Biscuit', 'Gravel', 'Pickles', 'Sarge', 'Noodle', 'Torque', 'Mango', 'Dozer', 'Waffles', 'Crouton', 'Bramble', 'Spanner', 'Turnip', 'Gasket', 'Pepper', 'Moose'];
