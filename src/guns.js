// How each weapon is held. Metres; the barrel runs along +z, up is +y, and the right palm closes on the origin.
// clip, pump: pieces that move by themselves. muzzle: where the barrel ends. left: where the left palm supports it. sight: what the eye lines up with.
export const GUNS = {
  sniper: { model: 'Sniper', clip: 'Sniper_Mag', mag: .21, muzzle: [0, .07, .91], left: [0, .005, .33], sight: [0, .195, .05], well: [0, -.04, .2] },
  pistol: { model: 'Pistol', muzzle: [0, .078, .32], left: [0, -.01, .03], sight: [0, .112, .1], well: [0, -.05, -.01], tint: '#f2f5fa' },
  shotgun: { model: 'Shotgun', pump: 'Shotgun_Pump', mag: .14, muzzle: [0, .16, .585], left: [0, -.01, .28], sight: [0, .24, .1], well: [0, -.03, .12], tint: '#ff9a3c' },
  smg: { model: 'Smg', clip: 'Smg_Mag', mag: .17, muzzle: [0, .135, .355], left: [0, -.05, .262], sight: [0, .222, .06], well: [0, -.05, .262], tint: '#54d8ff' },
  knife: { model: 'Knife', muzzle: [0, .3, 0] },
};
/** How far back the fore-end of a shotgun is, 0 to 1. t: seconds since the shot, load: how much of a reload is done. */
export const pumped = (t, load) => { const u = load > 0 ? (load - .84) / .14 : (t - .24) / .36; return u <= 0 || u >= 1 ? 0 : Math.sin(u * Math.PI) ** .7; };
