// Settings and career numbers, kept in this browser.
const KEY = 'toon-shooter', START = { name: '', skin: 0, color: 0, primary: 0, side: 4, sens: 1, volume: .7, fov: 68, quality: 'high', invert: false, skill: 'normal', kills: 0, wins: 0, wave: 0, games: 0 };
let had = {}; try { had = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private window */ }
export const save = { ...START }; for (const k in START) if (typeof had[k] === typeof START[k]) save[k] = had[k];
export function keep() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } }
