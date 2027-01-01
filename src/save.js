// Settings, kept in this browser.
const KEY = 'scifi-shooter', START = { name: '', sens: 1, fov: 74, quality: 'high', scale: 1, shadows: true };
let had = {}; try { had = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private window */ }
export const save = { ...START, volume: .7 }; for (const k in START) if (typeof had[k] === typeof START[k]) save[k] = had[k];
export function keep() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } }
