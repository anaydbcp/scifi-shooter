// How each weapon is held. Metres; the barrel runs along +z, up is +y, and the right palm closes on the origin.
// muzzle: where the barrel ends. left: where the left palm supports it. sight: what the eye lines up with.
export const GUNS = {
  sniper: { model: 'Sniper', clip: 'Sniper_Mag', mag: .21, muzzle: [0, .07, .91], left: [0, .005, .33], sight: [0, .195, .05], well: [0, -.04, .2] },
  smg: { model: 'Smg', clip: 'Smg_Mag', mag: .17, muzzle: [0, .135, .355], left: [0, -.05, .262], sight: [0, .222, .06], well: [0, -.05, .262] },
  pistol: { model: 'Pistol', muzzle: [0, .078, .32], left: [0, -.01, .03], sight: [0, .112, .1], well: [0, -.05, -.01] },
  knife: { model: 'Knife', muzzle: [0, .3, 0] },
};
