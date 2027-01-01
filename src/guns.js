// How each weapon is held. Metres; the barrel runs along +z, up is +y, and the right palm closes on the origin.
// muzzle: where the barrel ends. left: where the left palm supports it. sight: what the eye lines up with.
export const GUNS = {
  sniper: { model: 'Sniper', clip: 'Sniper_Mag', mag: .21, muzzle: [0, .07, .91], left: [0, .005, .33], sight: [0, .195, .05], well: [0, -.04, .2] },
  pistol: { model: 'Pistol', muzzle: [0, .078, .32], left: [0, -.01, .03], sight: [0, .112, .1], well: [0, -.05, -.01] },
  grenade: { model: 'Grenade', muzzle: [0, 0, .05], left: [-.1, -.02, .05], sight: [0, 0, 0], well: [0, 0, 0] },
};
