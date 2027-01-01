// Numbers both sides agree on. Change anything here that alters the simulation and bump VERSION.
export const VERSION = 2;
export const STEP = 1 / 60;          // one command covers this much time
export const TICK_MS = 50;           // server tick
export const INTERP_MS = 110;        // how far in the past other fighters are drawn
export const HIGHEST_REWIND = 400;

// low: the same measures while crouching or sliding
export const BODY = { r: .36, step: .45, h: 1.84, eye: 1.66, head: 1.69, top: 1.5, headR: .2, wide: .34, low: { h: 1.28, eye: 1.08, head: 1.1, top: .94 } };
export const MOVE = { walk: 4.9, sprint: 7.4, aim: 2.7, crouch: 2.5, ground: 105, air: 16, friction: 11, jump: 7.5, gravity: 21, lift: 12.4, duck: 7.5, slide: .72, slideSpeed: 10.4, slideDrag: .9, slideRest: .45 };

// The same three for everybody. The place in this list is also the key you press, less one.
export const WEAPONS = [
  { id: 'sniper', name: 'Sniper', kind: 'gun', dmg: 82, rate: 1.25, mag: 5, reload: 2.5, spread: .06, bloom: 0, top: .06, near: 200, far: 300, least: 1, zoom: 17, scope: true, kick: .05 },
  { id: 'pistol', name: 'Pistol', kind: 'gun', dmg: 24, rate: .17, mag: 12, reload: 1.15, spread: .012, bloom: .012, top: .05, near: 20, far: 50, least: .55, zoom: 54, kick: .014 },
  { id: 'grenade', name: 'Grenade', kind: 'throw', dmg: 105, rate: .85, mag: 0, reload: 0, spread: 0, bloom: 0, top: 0, zoom: 60, kick: 0 },
];
export const W = Object.fromEntries(WEAPONS.map((w, i) => [w.id, i]));
export const HEADSHOT = 1.6;
export const GRENADE = { dmg: 105, radius: 5.2, fuse: 1.5, speed: 17, max: 3, start: 2, rate: .85 };
export const SHELLS = { grenade: { g: 18, bounce: .45, fuse: GRENADE.fuse, r: .18 } };
export const BARREL = { dmg: 95, radius: 4.6, hp: 40, back: 25 };

// Buttons held down during one command
export const B = { fire: 1, aim: 2, jump: 4, sprint: 8, reload: 16, nade: 32, wave: 64, crouch: 128 };
// What other players see of a fighter
export const F = { alive: 1, ground: 2, fire: 4, reload: 8, aim: 16, sprint: 32, safe: 64, wave: 128, crouch: 256, slide: 512 };

export const COLORS = ['#2f6fde', '#d8342c', '#8a49d6', '#3f9e3a', '#e35fa4', '#e2c52f', '#15968a', '#343b47'];
export const TEAMS = [{ name: 'Blue', color: '#2f6fde' }, { name: 'Red', color: '#d8342c' }];

export const MODES = {
  ffa: { id: 'ffa', letter: 'F', name: 'Free-for-all', goal: 25, time: 480, fill: 8, full: 10, respawn: 3 },
  tdm: { id: 'tdm', letter: 'T', name: 'Team deathmatch', goal: 50, time: 600, fill: 8, full: 10, respawn: 3.5 },
};
export const OVER_TIME = 12, SAFE_TIME = 2;
export const REGEN = { wait: 6, rate: 9 };
export const BOT_NAMES = ['Biscuit', 'Gravel', 'Pickles', 'Sarge', 'Noodle', 'Torque', 'Mango', 'Dozer', 'Waffles', 'Crouton', 'Bramble', 'Spanner', 'Turnip', 'Gasket', 'Pepper', 'Moose'];
