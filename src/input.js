// Keyboard, mouse and touch, turned into "what is held right now".
import { B } from '../shared/config.js';
import { save } from './save.js';
const KEYS = { Space: B.jump, ShiftLeft: B.dash, ShiftRight: B.dash, KeyR: B.reload, KeyH: B.wave };
export const input = { yaw: 0, pitch: 0, x: 0, z: 0, b: 0, tapped: 0, want: -1, board: false, locked: false, touch: false, live: false, knife: false, scale: 1, on: {} };
const down = new Set(), held = new Set(); let canvas, sx = 0, sz = 0, tb = 0;
const typing = () => document.activeElement?.tagName === 'INPUT';
export function setup(c) {
  canvas = c; addEventListener('keydown', (e) => {
    if (typing() || !input.live) return; if (e.code === 'Tab' || e.code === 'Space') e.preventDefault(); if (e.repeat) return; down.add(e.code); if (KEYS[e.code]) input.tapped |= KEYS[e.code]; const n = { Digit1: 0, Digit2: 1, Digit3: 2 }[e.code]; if (n !== undefined) { input.want = n; } if (e.code === 'KeyQ') input.on.swap?.(1); if (e.code === 'Tab') input.board = true; if (e.code === 'Escape' || e.code === 'KeyP') input.on.escape?.();
  });
  addEventListener('keyup', (e) => { down.delete(e.code); if (e.code === 'Tab') input.board = false; }); addEventListener('blur', () => { calm(); });
  addEventListener('mousedown', (e) => { if (!input.live || !input.locked) return; held.add(e.button); if (e.button === 0) input.tapped |= B.fire; }); addEventListener('mouseup', (e) => held.delete(e.button)); addEventListener('contextmenu', (e) => { if (input.live) e.preventDefault(); });
  addEventListener('wheel', (e) => { if (input.live && input.locked) input.on.swap?.(Math.sign(e.deltaY)); }, { passive: true });
  addEventListener('mousemove', (e) => { if (!input.live || !input.locked) return; if (Math.abs(e.movementX) > 900 || Math.abs(e.movementY) > 900) return; look(e.movementX, e.movementY, .0069); });
  document.addEventListener('pointerlockchange', () => { const was = input.locked; input.locked = document.pointerLockElement === canvas; if (was && !input.locked) { calm(); input.on.unlock?.(); } });
  // ---- fingers
  const pad = document.getElementById('touch'), stick = document.getElementById('stick'), nub = stick.firstElementChild, used = new Map(); const wake = () => { if (input.touch) return; input.touch = true; document.body.classList.add('touch'); input.on.touch?.(); }; addEventListener('touchstart', wake, { passive: true });
  const move = (t) => { const r = stick.getBoundingClientRect(); let x = (t.clientX - r.left - r.width / 2) / (r.width * .42), y = (t.clientY - r.top - r.height / 2) / (r.height * .42); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } sx = x; sz = -y; nub.style.transform = `translate(${x * 42}px, ${y * 42}px)`; };
  const begin = (e) => { if (!input.live) return; for (const t of e.changedTouches) { const b = t.target.dataset?.b; if (stick.contains(t.target)) { used.set(t.identifier, { k: 'stick' }); move(t); } else if (b) { if (b === 'swap') input.on.swap?.(1); else if (b === 'menu') input.on.escape?.(); else if (b === 'aim' && !input.knife) { tb ^= B[b]; if (tb & B[b]) input.tapped |= B[b]; t.target.classList.toggle('on', !!(tb & B[b])); } else { tb |= B[b]; input.tapped |= B[b]; } used.set(t.identifier, { k: 'b', b, x: t.clientX, y: t.clientY }); } else if (t.target === canvas || t.target.closest?.('#hud')) used.set(t.identifier, { k: 'look', x: t.clientX, y: t.clientY }); } if (e.target === canvas || pad.contains(e.target)) e.preventDefault(); };
  const drag = (e) => { for (const t of e.changedTouches) { const u = used.get(t.identifier); if (!u) continue; if (u.k === 'stick') move(t); else { look(t.clientX - u.x, t.clientY - u.y, .0058); u.x = t.clientX; u.y = t.clientY; } } if (e.cancelable && used.size) e.preventDefault(); };
  const end = (e) => { for (const t of e.changedTouches) { const u = used.get(t.identifier); if (!u) continue; used.delete(t.identifier); if (u.k === 'stick') { sx = sz = 0; nub.style.transform = ''; } else if (u.k === 'b' && (u.b !== 'aim' || input.knife) && B[u.b]) tb &= ~B[u.b]; } };
  for (const el of [canvas, pad]) { el.addEventListener('touchstart', begin, { passive: false }); el.addEventListener('touchmove', drag, { passive: false }); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end); }
}
function look(dx, dy, k) { k *= save.turn * input.scale; input.yaw -= dx * k; if (Math.abs(input.yaw) > 1e3) input.yaw %= Math.PI * 2; input.pitch = Math.max(-1.45, Math.min(1.45, input.pitch - dy * k)); }
/** With a knife in hand the aim button is a parry, so it no longer stays down. */
export function knife(on) { input.knife = on; tb &= ~B.aim; document.querySelector('#touch [data-b=aim]').classList.remove('on'); }
export function calm() { down.clear(); held.clear(); input.tapped = 0; input.board = false; sx = sz = 0; tb = 0; input.want = -1; for (const b of document.querySelectorAll('#touch .on')) b.classList.remove('on'); }
export function grab() { if (input.touch || input.locked) return; const plain = () => canvas.requestPointerLock()?.catch?.(() => { });
  // Ask for the mouse without the system's acceleration, so the same hand movement always turns the same amount
  try { canvas.requestPointerLock({ unadjustedMovement: true })?.catch?.((e) => { if (e.name === 'NotSupportedError') plain(); }); } catch { /* too soon after leaving; the next click gets it */ } }
/** Read the controls once per command. */
export function read(active) {
  let b = input.tapped; input.tapped = 0; const want = input.want; input.want = -1; if (!active) return { x: 0, z: 0, b: 0, w: -1 }; for (const c of down) if (KEYS[c]) b |= KEYS[c]; if (held.has(0)) b |= B.fire; if (held.has(2)) b |= B.aim; b |= tb; const k = (...a) => a.some((c) => down.has(c)); let x = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) + sx, z = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0) + sz; return { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, b, w: want };
}
