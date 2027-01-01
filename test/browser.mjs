// Small helpers for driving the real game in Chrome.
import { chromium } from 'playwright-core';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function start({ url = 'http://localhost:5180/', w = 1440, h = 810, touch = false, query = '' } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }); const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }); const page = await ctx.newPage(), errors = []; page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Canvas2D/.test(m.text())) errors.push(m.text().slice(0, 400)); }); page.on('pageerror', (e) => errors.push('THROWN ' + e.stack?.slice(0, 500))); await page.goto(url + query); await page.waitForSelector('#menu .sheet', { timeout: 30000 }); await wait(700); return { browser, ctx, page, errors };
}
