// Numbers both sides agree on. Change anything here that alters the simulation and bump VERSION.
export const VERSION = 1;
export const STEP = 1 / 60;          // one command covers this much time
export const TICK_MS = 50;           // server tick
export const INTERP_MS = 110;        // how far in the past other fighters are drawn
export const HIGHEST_REWIND = 400;

export const BODY = { r: .4, h: 1.95, step: .45, eye: 1.5, head: 1.66, headR: .4, shoulder: .74, lift: 1.72 };
export const MOVE = { walk: 5.4, sprint: 7.9, aim: 3.1, ground: 62, air: 16, friction: 11, jump: 8.1, gravity: 21 };

// kind: gun (instant hit), shell (flies and bursts), melee
export const WEAPONS = [
  { id: 'ak', name: 'AK', node: 'AK', kind: 'gun', dmg: 21, rate: .105, mag: 30, reload: 1.9, spread: .012, bloom: .0065, top: .05, auto: true, near: 28, far: 70, least: .6, zoom: 50, kick: .011 },
  { id: 'smg', name: 'SMG', node: 'SMG', kind: 'gun', dmg: 15, rate: .07, mag: 36, reload: 1.6, spread: .02, bloom: .0045, top: .055, auto: true, near: 16, far: 45, least: .45, zoom: 54, kick: .007 },
  { id: 'shotgun', name: 'Shotgun', node: 'Shotgun', kind: 'gun', dmg: 11, pellets: 9, rate: .82, mag: 6, reload: 2.2, spread: .055, bloom: 0, top: .055, near: 9, far: 26, least: .2, zoom: 54, kick: .04 },
  { id: 'sniper', name: 'Sniper', node: 'Sniper', kind: 'gun', dmg: 82, rate: 1.25, mag: 5, reload: 2.5, spread: .06, bloom: 0, top: .06, near: 200, far: 300, least: 1, zoom: 17, scope: true, kick: .05 },
  { id: 'pistol', name: 'Pistol', node: 'Pistol', kind: 'gun', dmg: 22, rate: .17, mag: 12, reload: 1.15, spread: .012, bloom: .012, top: .05, near: 20, far: 50, least: .55, zoom: 54, kick: .014 },
  { id: 'revolver', name: 'Revolver', node: 'Revolver', kind: 'gun', dmg: 46, rate: .46, mag: 6, reload: 1.9, spread: .009, bloom: .03, top: .06, near: 26, far: 60, least: .6, zoom: 50, kick: .035 },
  { id: 'knife', name: 'Knife', node: 'Knife_1', kind: 'melee', dmg: 55, rate: .5, mag: 0, reload: 0, spread: 0, bloom: 0, top: 0, auto: true, reach: 2.5, zoom: 60, kick: 0 },
  { id: 'cannon', name: 'Short Cannon', node: 'ShortCannon', kind: 'gun', dmg: 15, pellets: 12, rate: .7, mag: 8, spread: .085, bloom: 0, top: .085, near: 8, far: 22, least: .2, zoom: 56, kick: .06, power: true },
  { id: 'launcher', name: 'Grenade Launcher', node: 'GrenadeLauncher', kind: 'shell', shell: 'bomblet', dmg: 90, radius: 4.2, rate: .65, mag: 6, speed: 24, spread: .006, bloom: 0, top: .006, zoom: 54, kick: .03, power: true },
  { id: 'rocket', name: 'Rocket Launcher', node: 'RocketLauncher', kind: 'shell', shell: 'rocket', dmg: 115, radius: 5, rate: 1.05, mag: 4, speed: 34, spread: .002, bloom: 0, top: .002, zoom: 50, kick: .05, power: true },
];
export const W = Object.fromEntries(WEAPONS.map((w, i) => [w.id, i]));
export const PRIMARIES = [W.ak, W.smg, W.shotgun, W.sniper], SIDEARMS = [W.pistol, W.revolver];
export const HEADSHOT = 1.6;
export const GRENADE = { dmg: 105, radius: 5.2, fuse: 1.5, speed: 17, max: 3, start: 2, rate: .8 };
export const SHELLS = { grenade: { g: 18, bounce: .45, fuse: GRENADE.fuse, r: .18 }, bomblet: { g: 11, bounce: 0, fuse: 4, r: .15 }, rocket: { g: 0, bounce: 0, fuse: 4, r: .15 } };
export const BARREL = { dmg: 95, radius: 4.6, hp: 40, back: 25 };

// Buttons held down during one command
export const B = { fire: 1, aim: 2, jump: 4, sprint: 8, reload: 16, nade: 32, wave: 64 };
// What other players see of a fighter
export const F = { alive: 1, ground: 2, fire: 4, reload: 8, aim: 16, sprint: 32, safe: 64, wave: 128 };

export const SKINS = ['soldier', 'enemy', 'hazmat'];
export const COLORS = ['#5b8c2a', '#d8342c', '#f2a81d', '#2f6fde', '#8a49d6', '#18a79b', '#ef6fa8', '#39414d'];
export const TEAMS = [{ name: 'Blue', color: '#2f6fde' }, { name: 'Red', color: '#d8342c' }];

export const MODES = {
  ffa: { id: 'ffa', letter: 'F', name: 'Free-for-all', goal: 25, time: 480, fill: 8, full: 10, respawn: 3 },
  tdm: { id: 'tdm', letter: 'T', name: 'Team deathmatch', goal: 50, time: 600, fill: 8, full: 10, respawn: 3.5 },
  survival: { id: 'survival', letter: 'S', name: 'Survival', goal: 0, time: 0, fill: 0, full: 6, respawn: 0 },
};
export const OVER_TIME = 12, REST_TIME = 9, SAFE_TIME = 2;
export const REGEN = { wait: 6, rate: 9 };
export const BOT_NAMES = ['Biscuit', 'Gravel', 'Pickles', 'Sarge', 'Noodle', 'Torque', 'Mango', 'Dozer', 'Waffles', 'Crouton', 'Bramble', 'Spanner', 'Turnip', 'Gasket', 'Pepper', 'Moose'];
