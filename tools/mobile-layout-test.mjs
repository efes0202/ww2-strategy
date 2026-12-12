// Layout checks for phones, a short landscape screen, a tablet, and desktop.
// PW=/tmp/pwtest/node_modules/playwright-core/index.mjs node tools/mobile-layout-test.mjs
import { mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PW || 'playwright-core');
const SHOTS = process.env.SHOTS || '/opt/cursor/artifacts/blockfront-mobile';
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
mkdirSync(SHOTS, { recursive: true });

const VIEWS = [
  ['phone-390', 390, 844, true],
  ['phone-360', 360, 740, true],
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
  results.push({ test: name, ok: !!ok, detail });
  console.log(`${ok ? 'OK ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
};

async function newPage(w, h, mobile) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    hasTouch: mobile,
    isMobile: mobile,
  });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${w}x${h} error] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${w}x${h} pageerror] ${e.message}`));
  return page;
}

async function openLevel(page) {
  await page.goto(BASE + '?notut&unlockall&seed=4');
  await page.waitForSelector('.lv-card[data-level="1"]');
  await page.click('.lv-card[data-level="1"]');
  await page.waitForFunction(() => window.__game.mode === 'place');
  await page.waitForTimeout(250);
}

const audit = () => {
  const viewOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
    const cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const hit = document.elementFromPoint(cx, cy);
    const inView = r.width > 2 && r.height > 2 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    return {
      inView, h: Math.round(r.height), w: Math.round(r.width),
      top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom),
      owned: !!(hit && (hit === el || el.contains(hit))),
      hit: hit ? (hit.id || hit.tagName) : 'none',
    };
  };
  const boxes = (sel) => [...document.querySelectorAll(sel)].filter(el => !el.closest('.hidden')).map(viewOf);
  const rect = (sel) => { const el = document.querySelector(sel); return el ? el.getBoundingClientRect() : null; };
  const overlap = (a, b) => a && b && a.right > b.left + 2 && a.left < b.right - 2 && a.bottom > b.top + 2 && a.top < b.bottom - 2;
  const bar = document.getElementById('orderBar');
  return {
    vw: innerWidth, vh: innerHeight,
    docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
    orderOverflow: bar && !bar.classList.contains('hidden') ? bar.scrollWidth > bar.clientWidth + 2 : false,
    orderButtons: boxes('#orderBar button'),
    speedButtons: boxes('#battleBar button'),
    routeButtons: boxes('#pRoute, #pUndo, #pClearRoute, #pRemove'),
    close: viewOf(document.querySelector('#panel .panel-close')),
    panelRight: document.getElementById('panel').getBoundingClientRect().right,
    start: viewOf(document.getElementById('btnStart')),
    clear: viewOf(document.getElementById('btnClear')),
    menu: viewOf(document.getElementById('btnMenu')),
    cards: boxes('#palette .card').slice(0, 2),
    panel: rect('#panel'),
    toast: document.getElementById('toast').classList.contains('show') ? rect('#toast') : null,
    intel: rect('#intelBox'),
    capture: document.getElementById('captureWrap').classList.contains('hidden') ? null : rect('#captureWrap'),
    overlapToastPanel: overlap(rect('#toast') && document.getElementById('toast').classList.contains('show') ? rect('#toast') : null, document.getElementById('panel').classList.contains('hidden') ? null : rect('#panel')),
    overlapIntelCapture: overlap(rect('#intelBox'), document.getElementById('captureWrap').classList.contains('hidden') ? null : rect('#captureWrap')),
  };
};

for (const [name, w, h, mobile] of VIEWS) {
  const page = await newPage(w, h, mobile);
  await openLevel(page);
  await page.evaluate(() => {
    window.__game.api.place([{ type: 'rifle', x: 4.5, y: 5.5, order: 'hold' }]);
    window.__game.api.focusPlaced();
  });
  const placed = await page.evaluate(audit);
  const placeOk = placed.start && placed.start.inView && placed.start.owned && placed.start.h >= 40
    && placed.clear && placed.clear.inView && placed.clear.owned
    && placed.cards.length >= 1 && placed.cards[0].inView && placed.cards[0].owned
    && !placed.docOverflow;
  check(`${name} placement picker and start are on screen`, placeOk, JSON.stringify({ start: placed.start, clear: placed.clear, card: placed.cards[0], doc: placed.docOverflow }));

  if (await page.$('#pMore')) await page.click('#pMore');
  await page.click('#pRoute');
  await page.waitForTimeout(150);
  const drawing = await page.evaluate(audit);
  const finger = w <= 1100 || h <= 520;
  const closeOk = !finger || !drawing.close || (drawing.close.owned && drawing.close.right > drawing.panelRight - 56);
  const routeOk = drawing.routeButtons.length >= 3
    && drawing.routeButtons.every(b => b.inView && b.owned && b.h >= (finger ? (h <= 520 ? 34 : 40) : 24))
    && closeOk
    && !drawing.overlapToastPanel
    && !drawing.docOverflow;
  check(`${name} route buttons are tappable and not covered`, routeOk, JSON.stringify({ buttons: drawing.routeButtons, toastOverPanel: drawing.overlapToastPanel }));
  await page.screenshot({ path: `${SHOTS}/${name}-route.png` });

  const before = await page.evaluate(() => (window.__game.place.units[0].route || []).length);
  if (mobile) {
    const from = await page.evaluate(() => {
      const r = document.getElementById('view').getBoundingClientRect();
      return [r.left + r.width * 0.45, r.top + r.height * 0.28];
    });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await touch('touchStart', from[0], from[1]);
    await touch('touchMove', from[0] + 50, from[1] + 36);
    await touch('touchEnd', from[0] + 50, from[1] + 36);
  } else {
    const from = await page.evaluate(() => {
      const r = document.getElementById('view').getBoundingClientRect();
      return [r.left + r.width * 0.4, r.top + r.height * 0.35];
    });
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down();
    await page.mouse.move(from[0] + 80, from[1] + 30, { steps: 6 });
    await page.mouse.up();
  }
  await page.waitForTimeout(100);
  const after = await page.evaluate(() => (window.__game.place.units[0].route || []).length);
  check(`${name} drag does not add a waypoint`, after === before, `${before} -> ${after}`);

  await page.click('#btnStart');
  await page.waitForFunction(() => window.__game.mode === 'battle');
  await page.evaluate(() => {
    const u = window.__game.battle.units.find(x => x.side === 'player');
    window.__game.api.select([u.id]);
  });
  await page.waitForTimeout(200);
  const battle = await page.evaluate(audit);
  const minOrder = finger ? (h <= 520 ? 36 : 40) : 24;
  const battleOk = battle.orderButtons.length >= 10
    && battle.orderButtons.every(b => b.inView && b.owned && b.h >= minOrder)
    && battle.speedButtons.every(b => b.inView && b.owned && b.h >= minOrder)
    && !battle.orderOverflow && !battle.docOverflow && !battle.overlapIntelCapture;
  check(`${name} battle orders, speed and restart fit on screen`, battleOk, JSON.stringify({
    orders: battle.orderButtons.map(b => [b.hit, b.inView, b.owned, b.h, b.right]),
    speeds: battle.speedButtons.map(b => [b.hit, b.inView, b.h]),
    orderOverflow: battle.orderOverflow, intelOverCapture: battle.overlapIntelCapture,
  }));
  if (name === 'desktop') {
    const desk = await page.evaluate(() => {
      const p = document.getElementById('panel');
      const tops = [...document.querySelectorAll('#orderBar button')].map(b => Math.round(b.getBoundingClientRect().top));
      return { panelHidden: p.classList.contains('hidden'), tops, spread: Math.max(...tops) - Math.min(...tops) };
    });
    check('desktop order bar stays on one row', desk.spread <= 8, 'spread ' + desk.spread);
  }
  await page.click('#orderBar [data-cmd="retreat"]');
  const retreated = await page.evaluate(() => window.__game.battle.units.find(u => u.side === 'player').order === 'retreat');
  check(`${name} Retreat button works`, retreated);
  await page.screenshot({ path: `${SHOTS}/${name}-orders.png` });
  await page.context().close();
}

const failed = results.filter(r => !r.ok);
console.log(JSON.stringify({ failed: failed.length, errors }, null, 2));
await browser.close();
if (failed.length || errors.length) process.exit(1);
