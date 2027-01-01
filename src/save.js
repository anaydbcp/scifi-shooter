// Settings, kept in this browser.
const KEY = 'scifi-shooter', START = { name: '', turn: 1, quality: 'high', scale: 1, shadows: true, knife: false };
let had = {}; try { had = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private window */ }
export const save = { ...START, volume: .7 }; for (const k in START) if (typeof had[k] === typeof START[k]) save[k] = had[k];
// Sensitivity used to be a third as strong for the same number. Keep what people chose, and give the rest the new normal
if (typeof had.sens === 'number' && had.sens !== 1 && had.turn === undefined) save.turn = Math.min(1.9, Math.max(.1, Math.round(had.sens / 3 * 20) / 20));
export function keep() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window */ } }
