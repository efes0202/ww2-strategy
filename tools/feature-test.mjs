// Browser checks for routes and mid-battle orders.
// PW=/tmp/pwtest/node_modules/playwright-core/index.mjs node tools/feature-test.mjs
import { mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PW || 'playwright-core');
const SHOTS = process.env.SHOTS || '/opt/cursor/artifacts/blockfront';
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'],
});
const errors = [];
const results = [];
function check(name, ok, extra = {}) {
  results.push({ test: name, ok: !!ok, ...extra });
  console.log(`${ok ? 'OK ' : 'FAIL'} ${name}${extra.detail ? ' — ' + extra.detail : ''}`);
}

async function newPage(viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[error] ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  return page;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function clickTile(page, x, y) {
  const pt = await page.evaluate(([tx, ty]) => {
    const [sx, sy] = window.__game.api.tileToScreen(tx, ty, 0.5);
    const el = document.elementFromPoint(sx, sy);
    return { sx, sy, id: el && el.id, tag: el && el.tagName };
  }, [x, y]);
  if (pt.tag !== 'CANVAS') throw new Error(`tile ${x},${y} hit ${pt.tag}#${pt.id} at ${Math.round(pt.sx)},${Math.round(pt.sy)}`);
  await page.mouse.click(pt.sx, pt.sy);
  return pt;
}

async function openLevel(page, id) {
  await page.goto(BASE + '?notut&unlockall&seed=3');
  await page.waitForSelector(`.lv-card[data-level="${id}"]`);
  await page.click(`.lv-card[data-level="${id}"]`);
  await page.waitForFunction((n) => window.__game.level && window.__game.level.id === n && window.__game.mode === 'place', id);
  await sleep(400);
}

// ---------- desktop: draw a route with the mouse and follow it ----------
{
  const page = await newPage({ width: 1280, height: 800 });
  await openLevel(page, 1);
  await page.click('.card[data-card="rifle"]');
  await clickTile(page, 2, 7);
  await page.click('.card[data-card="rifle"]');
  await clickTile(page, 2, 7);
  await page.click('#pRoute');
  const drawing = await page.evaluate(() => window.__game.place.routeMode);
  check('route mode toggles from the panel', drawing === true);
  await clickTile(page, 6, 7);
  await clickTile(page, 10, 7);
  await clickTile(page, 14, 7);
  const beforeDrag = await page.evaluate(() => window.__game.place.units[0].route.length);
  const camBefore = await page.evaluate(() => window.__game.api.view.camera.position.toArray());
  const dragFrom = await page.evaluate(() => window.__game.api.tileToScreen(8, 4, 0.2));
  await page.mouse.move(dragFrom[0], dragFrom[1]);
  await page.mouse.down();
  await page.mouse.move(dragFrom[0] + 90, dragFrom[1] + 30, { steps: 8 });
  await page.mouse.up();
  await sleep(200);
  const afterDrag = await page.evaluate(() => window.__game.place.units[0].route.length);
  const camAfter = await page.evaluate(() => window.__game.api.view.camera.position.toArray());
  const camMoved = camBefore.some((v, i) => Math.abs(v - camAfter[i]) > 0.2);
  check('drag rotates the camera and does not add a waypoint', beforeDrag === afterDrag && beforeDrag === 3 && camMoved, { detail: `points ${beforeDrag}->${afterDrag} cam ${camMoved}` });
  await sleep(250);
  await page.screenshot({ path: `${SHOTS}/route-drawing-desktop.png` });
  await page.click('#btnStart');
  await page.waitForFunction(() => window.__game.mode === 'battle');
  const x0 = await page.evaluate(() => window.__game.battle.units.find(u => u.side === 'player').x);
  await page.evaluate(() => window.__game.api.speed(8));
  await page.waitForFunction(() => window.__game.battle.units.find(u => u.side === 'player').x > 8, null, { timeout: 20000 });
  await page.evaluate(() => window.__game.api.speed(0));
  await sleep(300);
  const followed = await page.evaluate(() => {
    const u = window.__game.battle.units.find(v => v.side === 'player');
    return { x: u.x, y: u.y, left: (u.route || []).length };
  });
  check('unit follows the drawn route along the road', followed.x > x0 + 4 && Math.abs(followed.y - 7.5) < 1.2, { detail: `x ${x0.toFixed(1)} -> ${followed.x.toFixed(1)} y ${followed.y.toFixed(1)}` });
  await page.screenshot({ path: `${SHOTS}/route-follow-battle.png` });
  await page.context().close();
}

async function placeHold(page, tiles, level = 1) {
  await openLevel(page, level);
  for (const [x, y] of tiles) {
    await page.click('.card[data-card="rifle"]');
    await clickTile(page, x, y);
    await page.click('.card[data-card="rifle"]');
  }
  await page.click('#btnStart');
  await page.waitForFunction(() => window.__game.mode === 'battle');
  await page.evaluate(() => window.__game.api.speed(0));
}

async function selectByClick(page, index) {
  const pt = await page.evaluate((i) => {
    const u = window.__game.battle.units.filter(v => v.side === 'player')[i];
    const [sx, sy] = window.__game.api.tileToScreen(Math.floor(u.x), Math.floor(u.y), 0.8);
    const el = document.elementFromPoint(sx, sy);
    return { sx, sy, tag: el && el.tagName, id: el && el.id, x: u.x, y: u.y };
  }, index);
  if (pt.tag !== 'CANVAS') throw new Error(`unit click hit ${pt.tag}#${pt.id}`);
  await page.mouse.click(pt.sx, pt.sy);
}

// Retreat, regroup, hide, smoke on the defence map. Advance on the attack map.
{
  const page = await newPage({ width: 1280, height: 800 });

  await placeHold(page, [[11, 7]]);
  await selectByClick(page, 0);
  const xBeforeRetreat = await page.evaluate(() => window.__game.battle.units.find(u => u.side === 'player').x);
  await page.click('#orderBar [data-cmd="retreat"]');
  await page.evaluate(() => window.__game.api.speed(8));
  await page.waitForFunction((x0) => window.__game.battle.units.find(u => u.side === 'player').x < x0 - 2, xBeforeRetreat, { timeout: 20000 });
  await page.evaluate(() => window.__game.api.speed(0));
  const retreat = await page.evaluate(() => {
    const u = window.__game.battle.units.find(v => v.side === 'player');
    return { x: u.x, order: u.order, label: document.getElementById('selInfo').textContent };
  });
  check('retreat falls back toward own lines', retreat.x < xBeforeRetreat - 2 && retreat.order === 'retreat', { detail: `${xBeforeRetreat.toFixed(1)} -> ${retreat.x.toFixed(1)} ${retreat.order}` });
  await sleep(200);
  await page.screenshot({ path: `${SHOTS}/order-retreat.png` });

  await placeHold(page, [[3, 5], [8, 5]]);
  await page.click('#btnAddSel');
  await selectByClick(page, 0);
  await selectByClick(page, 1);
  const nSel = await page.evaluate(() => window.__game.battleSel.size);
  check('add-select keeps both units', nSel === 2, { detail: 'selected ' + nSel });
  await page.click('#orderBar [data-cmd="regroup"]');
  await clickTile(page, 6, 7);
  const goal = await page.evaluate(() => window.__game.battle.units.find(u => u.side === 'player').regroupAt);
  await page.evaluate(() => window.__game.api.speed(8));
  await page.waitForFunction((g) => {
    const us = window.__game.battle.units.filter(u => u.side === 'player' && u.alive);
    return us.length === 2 && us.every(u => Math.hypot(u.x - g[0], u.y - g[1]) < 2.4);
  }, goal, { timeout: 20000 });
  await page.evaluate(() => window.__game.api.speed(0));
  const regroup = await page.evaluate((g) => window.__game.battle.units.filter(u => u.side === 'player').map(u => ({ x: +u.x.toFixed(1), y: +u.y.toFixed(1), order: u.order, d: +Math.hypot(u.x - g[0], u.y - g[1]).toFixed(2) })), goal);
  check('regroup gathers both units on the tapped point', regroup.every(u => u.d < 2.4), { detail: `goal ${goal.map(n => n.toFixed(1)).join(',')} ${JSON.stringify(regroup)}` });
  await sleep(200);
  await page.screenshot({ path: `${SHOTS}/order-regroup.png` });

  await placeHold(page, [[4, 3]]);
  await selectByClick(page, 0);
  await page.click('#orderBar [data-cmd="hide"]');
  const spot = await page.evaluate(() => {
    const u = window.__game.battle.units.find(v => v.side === 'player');
    return u.hideSpot;
  });
  await page.evaluate(() => window.__game.api.speed(8));
  await page.waitForFunction(() => {
    const u = window.__game.battle.units.find(v => v.side === 'player');
    return u.hiding && (u.garrison || u.order === 'hide');
  }, null, { timeout: 20000 });
  await page.evaluate(() => window.__game.api.speed(0));
  const hide = await page.evaluate(() => {
    const u = window.__game.battle.units.find(v => v.side === 'player');
    const t = window.__game.level.map[Math.floor(u.y)][Math.floor(u.x)];
    return { x: +u.x.toFixed(1), y: +u.y.toFixed(1), tile: t, hiding: u.hiding, garrison: u.garrison, order: u.order };
  });
  check('hide moves into cover and stays low', hide.hiding && (hide.garrison || 'FRB'.includes(hide.tile)), { detail: JSON.stringify(hide) + ' spot ' + JSON.stringify(spot) });
  await page.evaluate(() => window.__game.api.smoke(8.5, 3.5));
  const smoke = await page.evaluate(() => ({ n: window.__game.battle.smokes.length, left: window.__game.battle.smokeCharges }));
  check('smoke grenade is placed and uses a charge', smoke.n === 1 && smoke.left === 1, { detail: JSON.stringify(smoke) });
  await sleep(400);
  await page.screenshot({ path: `${SHOTS}/order-hide-smoke.png` });

  await placeHold(page, [[2, 7]], 2);
  await selectByClick(page, 0);
  const ax = await page.evaluate(() => window.__game.battle.units.find(u => u.side === 'player').x);
  await page.click('#orderBar [data-cmd="advance"]');
  await page.evaluate(() => window.__game.api.speed(8));
  await page.waitForFunction((x0) => window.__game.battle.units.find(u => u.side === 'player').x > x0 + 2, ax, { timeout: 20000 });
  await page.evaluate(() => window.__game.api.speed(0));
  const adv = await page.evaluate(() => {
    const u = window.__game.battle.units.find(v => v.side === 'player');
    return { x: +u.x.toFixed(1), order: u.order };
  });
  check('advance pushes toward the objective', adv.order === 'advance' && adv.x > ax + 2, { detail: `${ax.toFixed(1)} -> ${adv.x}` });
  await sleep(200);
  await page.screenshot({ path: `${SHOTS}/order-advance.png` });
  await page.context().close();
}

// ---------- mobile: tap a route, a drag does not extend it ----------
{
  const page = await newPage({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  await openLevel(page, 1);
  const tap = async (x, y) => {
    const [sx, sy] = await page.evaluate(([tx, ty]) => window.__game.api.tileToScreen(tx, ty, 0.15), [x, y]);
    const hit = await page.evaluate(([sx, sy]) => { const el = document.elementFromPoint(sx, sy); return el && el.tagName; }, [sx, sy]);
    if (hit !== 'CANVAS') throw new Error(`mobile tap ${x},${y} hit ${hit} at ${Math.round(sx)},${Math.round(sy)}`);
    await page.touchscreen.tap(sx, sy);
    await sleep(80);
  };
  await page.click('.card[data-card="rifle"]');
  await tap(8, 3);
  await page.click('.card[data-card="rifle"]');
  await tap(8, 3);
  await page.click('#pRoute');
  await tap(10, 3);
  await tap(14, 3);
  const n = await page.evaluate(() => window.__game.place.units[0].route.length);
  const from = await page.evaluate(() => window.__game.api.tileToScreen(12, 5, 0.2));
  const before = n;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await touch('touchStart', from[0], from[1]);
  await touch('touchMove', from[0] + 36, from[1] + 28);
  await touch('touchEnd', from[0] + 36, from[1] + 28);
  await sleep(200);
  const after = await page.evaluate(() => window.__game.place.units[0].route.length);
  check('mobile taps add waypoints', n >= 2, { detail: 'waypoints ' + n });
  check('mobile drag does not add a waypoint', after === before, { detail: `${before} -> ${after}` });
  await page.screenshot({ path: `${SHOTS}/route-drawing-mobile.png` });
  await page.click('#btnStart');
  await page.waitForFunction(() => window.__game.mode === 'battle');
  await sleep(300);
  const bar = await page.evaluate(() => {
    const el = document.getElementById('orderBar');
    const r = el.getBoundingClientRect();
    return { hidden: el.classList.contains('hidden'), w: r.width, labels: [...el.querySelectorAll('button')].map(b => b.textContent) };
  });
  check('mobile battle shows retreat, regroup, advance and hide', !bar.hidden && ['Retreat', 'Regroup', 'Advance', 'Hide'].every(name => bar.labels.includes(name)), { detail: bar.labels.join(', ') });
  await page.screenshot({ path: `${SHOTS}/orders-mobile.png` });
  await page.context().close();
}

const failed = results.filter(r => !r.ok);
console.log(JSON.stringify({ failed: failed.length, results, errors }, null, 2));
await browser.close();
if (failed.length || errors.length) process.exit(1);
