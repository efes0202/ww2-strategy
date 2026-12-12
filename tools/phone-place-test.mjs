// Phone placement must leave the deploy zone free. Desktop keeps the side panel.
// PW=/tmp/pwtest/node_modules/playwright-core/index.mjs node tools/phone-place-test.mjs
import { mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PW || 'playwright-core');
const SHOTS = process.env.SHOTS || '/opt/cursor/artifacts/blockfront-place';
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
mkdirSync(SHOTS, { recursive: true });

const VIEWS = [
  ['phone-390', 390, 844, true],
  ['phone-360', 360, 740, true],
  ['phone-375', 375, 667, true],
  ['landscape', 844, 390, true],
  ['tablet', 768, 1024, true],
  ['desktop', 1280, 800, false],
];

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'],
});
const errors = [];
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ test: name, ok: !!ok });
  console.log(`${ok ? 'OK ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
};

async function newPage(w, h, mobile) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${w}x${h}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${w}x${h}] ${e.message}`));
  return page;
}
async function openLevel(page) {
  await page.goto(BASE + '?notut&unlockall&seed=5');
  await page.waitForSelector('.lv-card[data-level="1"]');
  await page.click('.lv-card[data-level="1"]');
  await page.waitForFunction(() => window.__game.mode === 'place');
  await page.waitForTimeout(200);
}
async function freeTiles(page, n) {
  return page.evaluate((n) => {
    const d = window.__game.level.deploy;
    const used = new Set(window.__game.place.units.map(u => Math.floor(u.x) + ',' + Math.floor(u.y)));
    const out = [];
    for (let y = d[1]; y <= d[3] && out.length < n; y++) {
      for (let x = d[0]; x <= d[2] && out.length < n; x++) {
        if (used.has(x + ',' + y)) continue;
        const [sx, sy] = window.__game.api.tileToScreen(x, y, 0.2);
        if (sx < 10 || sy < 80 || sx > innerWidth - 10 || sy > innerHeight - 10) continue;
        const el = document.elementFromPoint(sx, sy);
        if (el && el.id === 'view') out.push({ x, y, sx, sy });
      }
    }
    return out;
  }, n);
}

for (const [name, w, h, mobile] of VIEWS) {
  const page = await newPage(w, h, mobile);
  await openLevel(page);
  await page.click('.card[data-card="rifle"]');
  await page.waitForTimeout(150);
  const hint = await page.evaluate(() => {
    const p = document.getElementById('panel');
    const r = p.getBoundingClientRect();
    return {
      phone: p.classList.contains('phone-bar'),
      open: p.classList.contains('phone-open'),
      h: Math.round(r.height),
      text: p.innerText.replace(/\s+/g, ' ').slice(0, 80),
      left: Math.round(r.left),
      width: Math.round(r.width),
    };
  });
  if (name === 'desktop') {
    check('desktop keeps the full side panel', !hint.phone && hint.left > w * 0.5 && hint.text.includes('Tap a tile'), JSON.stringify(hint));
  } else {
    check(`${name} card hint is a short bar`, hint.phone && !hint.open && hint.h > 0 && hint.h <= 88 && hint.text.toLowerCase().includes('green zone'), JSON.stringify(hint));
  }
  const spots = await freeTiles(page, 3);
  check(`${name} three deploy tiles stay tappable`, spots.length === 3, 'found ' + spots.length);
  for (const s of spots) await page.mouse.click(s.sx, s.sy);
  await page.waitForTimeout(100);
  const placed = await page.evaluate(() => window.__game.place.units.length);
  check(`${name} can place several units without closing the hint`, placed === 3, 'placed ' + placed);
  if (name !== 'desktop') await page.screenshot({ path: `${SHOTS}/${name}-placement.png` });

  await page.evaluate(() => window.__game.api.focusPlaced());
  await page.waitForTimeout(80);
  if (name !== 'desktop') await page.click('#pMore');
  await page.click('[data-order="advance"]');
  const order = await page.evaluate(() => window.__game.place.units[0].order);
  check(`${name} can change a unit order`, order === 'advance', order);
  if (name !== 'desktop') {
    const collapsed = await page.evaluate(() => !document.getElementById('panel').classList.contains('phone-open'));
    check(`${name} order change collapses the sheet`, collapsed);
    await page.click('#pMore');
  }
  await page.click('#pRoute');
  await page.waitForTimeout(80);
  const drawing = await page.evaluate(() => {
    const p = document.getElementById('panel');
    const r = p.getBoundingClientRect();
    return { h: Math.round(r.height), text: p.innerText.replace(/\s+/g, ' ').slice(0, 90), phone: p.classList.contains('phone-bar') };
  });
  if (name !== 'desktop') check(`${name} route bar stays short`, drawing.phone && drawing.h <= 88 && /drawing route/i.test(drawing.text), JSON.stringify(drawing));
  let routeN = 0;
  for (const s of await freeTiles(page, 8)) {
    await page.mouse.click(s.sx, s.sy);
    routeN = await page.evaluate(() => {
      const u = window.__game.place.units.find(v => v.uid === window.__game.place.sel) || window.__game.place.units[0];
      return (u.route || []).length;
    });
    if (routeN > 0) break;
  }
  check(`${name} a tap adds a waypoint`, routeN === 1, 'points ' + routeN);
  const before = routeN;
  const from = await page.evaluate(() => {
    for (const [fx, fy] of [[0.35, 0.28], [0.48, 0.22], [0.4, 0.18], [0.3, 0.4]]) {
      const x = fx * innerWidth, y = fy * innerHeight;
      if (document.elementFromPoint(x, y)?.id === 'view') return [x, y];
    }
    return [innerWidth * 0.4, innerHeight * 0.3];
  });
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await touch('touchStart', from[0], from[1]);
    await touch('touchMove', from[0] + 40, from[1] + 28);
    await touch('touchEnd');
  } else {
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down();
    await page.mouse.move(from[0] + 70, from[1] + 24, { steps: 5 });
    await page.mouse.up();
  }
  const after = await page.evaluate(() => {
    const u = window.__game.place.units.find(v => v.uid === window.__game.place.sel) || window.__game.place.units[0];
    return (u.route || []).length;
  });
  check(`${name} drag does not add a waypoint`, after === before, `${before} -> ${after}`);
  await page.click('#pUndo');
  const undone = await page.evaluate(() => {
    const u = window.__game.place.units.find(v => v.uid === window.__game.place.sel) || window.__game.place.units[0];
    return (u.route || []).length;
  });
  check(`${name} undo removes the waypoint`, undone === 0, 'left ' + undone);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  check(`${name} no horizontal overflow`, !overflow);
  if (name !== 'desktop') await page.screenshot({ path: `${SHOTS}/${name}-route.png` });
  await page.context().close();
}

console.log(JSON.stringify({ failed: results.filter(r => !r.ok).length, errors }, null, 2));
await browser.close();
if (results.some(r => !r.ok) || errors.length) process.exit(1);
