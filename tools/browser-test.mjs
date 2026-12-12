// Headless browser smoke test. Needs a static server on :8765 and playwright-core.
// PW=/path/to/playwright-core/index.mjs node tools/browser-test.mjs
import { SETUPS } from './setups.mjs';
const { chromium } = await import(process.env.PW || 'playwright-core');
const SHOTS = process.env.SHOTS || '/workspace/ww2-shots';
const BASE = process.env.BASE || 'http://localhost:8765/index.html';

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function newPage(viewport = { width: 1280, height: 800 }, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', e => errors.push('[pageerror] ' + e.message));
  return page;
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function runBattle(page, level, setup, seedNote) {
  await page.evaluate(([lv, s]) => { const a = window.__game.api; a.start(lv); a.place(s.units, s.strikes || []); }, [level, setup]);
  await page.evaluate(() => window.__game.api.battle());
  await page.evaluate(() => window.__game.api.speed(20));
  await page.waitForFunction(() => window.__game.mode === 'result', null, { timeout: 180000 });
  return page.evaluate(() => ({ ...window.__game.battle.result }));
}

const results = [];
// 1. Menu + real clicks on level 1 with tutorial
{
  const page = await newPage();
  await page.goto(BASE + '?seed=101');
  await page.waitForSelector('.lv-card');
  await sleep(800);
  await page.screenshot({ path: `${SHOTS}/01-menu.png` });
  await page.click('.lv-card[data-level="1"]');
  if (await page.locator('#briefGo').isVisible()) await page.click('#briefGo');
  await sleep(800);
  await page.screenshot({ path: `${SHOTS}/02-level1-tutorial.png` });
  await page.click('#tutSkip');
  // real click: pick the rifle card and tap a house roof (tile 8,6)
  await page.click('.card[data-card="rifle"]');
  const [sx, sy] = await page.evaluate(() => window.__game.api.tileToScreen(8, 6, 1.45));
  await page.mouse.click(sx, sy);
  await sleep(300);
  const placed = await page.evaluate(() => window.__game.place.units.map(u => [u.type, Math.floor(u.x), Math.floor(u.y)]));
  results.push({ test: 'real click places rifle in house (8,6)', ok: placed.length === 1 && placed[0][1] === 8 && placed[0][2] === 6, placed });
  // real click: pick a placed unit and change its order
  await page.click('.card[data-card="rifle"]'); // deselect card
  await page.mouse.click(sx, sy);
  await sleep(200);
  await page.click('[data-order="ambush"]');
  const ord = await page.evaluate(() => window.__game.place.units[0].order);
  results.push({ test: 'select unit + set order via click', ok: ord === 'ambush', ord });
  // full sensible layout, recon on the east, placement screenshot
  await page.evaluate((s) => window.__game.api.place(s.units), SETUPS[1].sensible);
  await page.evaluate(() => { window.__game.api.card('recon'); window.__game.api.tap(20, 7); });
  await page.evaluate(() => { window.__game.api.card('mg'); });
  await sleep(1200);
  await page.screenshot({ path: `${SHOTS}/03-placement-level1.png` });
  // start for real via the button and watch a little at 1x, then speed up
  await page.click('#btnStart');
  await sleep(200);
  await page.evaluate(() => window.__game.api.speed(4));
  await page.waitForFunction(() => { const b = window.__game.battle; return b.t > 25 && b.spotted.player.size >= 4 || b.t > 60; }, null, { timeout: 120000 });
  await page.evaluate(() => window.__game.api.speed(0));
  await sleep(400);
  await page.screenshot({ path: `${SHOTS}/04-battle-level1.png` });
  await page.evaluate(() => window.__game.api.speed(20));
  await page.waitForFunction(() => window.__game.mode === 'result', null, { timeout: 180000 });
  await sleep(1800);
  const r = await page.evaluate(() => window.__game.battle.result);
  await page.screenshot({ path: `${SHOTS}/05-result-level1.png` });
  results.push({ test: 'L1 sensible (button start)', ok: true, won: r.won, stars: r.stars, plan: r.plan });
  const prog = await page.evaluate(() => JSON.parse(localStorage.getItem('blockfront44-progress-v1')));
  results.push({ test: 'progress saved in localStorage', ok: !r.won || prog.unlocked >= 2, prog });
  await page.context().close();
}
// 2. Win/lose reachability on level 1 + all levels with reference setups
{
  const page = await newPage();
  await page.goto(BASE + '?seed=7&notut&unlockall');
  await page.waitForSelector('.lv-card');
  for (const [lv, name] of [[1, 'sensible'], [1, 'corner'], [1, 'charge'], [2, 'sensible'], [2, 'allHold'], [3, 'sensible'], [3, 'noCover'], [4, 'sensible'], [4, 'fordOnly']]) {
    const r = await runBattle(page, lv, SETUPS[lv][name]);
    results.push({ test: `L${lv} ${name}`, ok: true, won: r.won, stars: r.stars, plan: r.plan, t: Math.round(r.time) });
  }
  // City fight screenshot: sniper in a building, mid-battle
  await page.evaluate((s) => { const a = window.__game.api; a.start(3); a.place(s.units, s.strikes); }, SETUPS[3].sensible);
  await sleep(600);
  await page.screenshot({ path: `${SHOTS}/06-placement-city.png` });
  await page.evaluate(() => { window.__game.api.battle(); window.__game.api.speed(4); });
  await page.waitForFunction(() => { const b = window.__game.battle; return b.t > 30 && b.spotted.player.size >= 3 || b.t > 90; }, null, { timeout: 120000 });
  await page.evaluate(() => { window.__game.api.speed(0); const v = window.__game.api.view; v.controls.target.set(14, 1, 7); v.camera.position.set(6, 11, 15); });
  await sleep(500);
  await page.screenshot({ path: `${SHOTS}/07-battle-city-sniper-in-building.png` });
  // level 2 + 4 battle shots
  for (const lv of [2, 4]) {
    await page.evaluate(([l, s]) => { const a = window.__game.api; a.start(l); a.place(s.units, s.strikes); a.battle(); a.speed(4); }, [lv, SETUPS[lv].sensible]);
    await page.waitForFunction(() => window.__game.battle.t > 30, null, { timeout: 120000 });
    await page.evaluate(() => window.__game.api.speed(0));
    await sleep(400);
    await page.screenshot({ path: `${SHOTS}/08-battle-level${lv}.png` });
  }
  await page.context().close();
}
// 3. Mobile viewport with touch
{
  const page = await newPage({ width: 390, height: 844 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await page.goto(BASE + '?seed=5&notut');
  await page.waitForSelector('.lv-card');
  await page.tap('.lv-card[data-level="1"]');
  if (await page.locator('#briefGo').isVisible()) await page.tap('#briefGo');
  await sleep(500);
  await page.tap('.card[data-card="sniper"]');
  const [sx, sy] = await page.evaluate(() => window.__game.api.tileToScreen(5, 6, 1.45));
  await page.touchscreen.tap(sx, sy);
  await sleep(500);
  const placed = await page.evaluate(() => window.__game.place.units.length);
  results.push({ test: 'mobile touch placement', ok: placed === 1, placed });
  await page.screenshot({ path: `${SHOTS}/09-mobile-placement.png` });
  await page.context().close();
}
await browser.close();
for (const r of results) console.log(JSON.stringify(r));
console.log('CONSOLE ERRORS/WARNINGS:', errors.length);
for (const e of [...new Set(errors)].slice(0, 30)) console.log('  ', e);
