// Campaign map, briefing, forced win, debrief, unlock, and saved progress.
// PW=/tmp/pwtest/node_modules/playwright-core/index.mjs node tools/campaign-test.mjs
import { mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PW || 'playwright-core');
const SHOTS = process.env.SHOTS || '/opt/cursor/artifacts/blockfront-campaign';
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
mkdirSync(SHOTS, { recursive: true });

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

async function boot(viewport, mobile, init) {
  const ctx = await browser.newContext({ viewport, hasTouch: !!mobile, isMobile: !!mobile });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '?seed=11');
  await page.waitForSelector('#campMap');
  return page;
}

for (const [name, w, h, mobile] of [['desktop', 1280, 800, false], ['phone-390', 390, 844, true], ['phone-360', 360, 740, true], ['landscape', 844, 390, true]]) {
  const page = await boot({ width: w, height: h }, mobile);
  const fit = await page.evaluate(() => {
    const map = document.getElementById('campMap').getBoundingClientRect();
    const cities = [...document.querySelectorAll('.city')].map(el => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.level, w: r.width, h: r.height, in: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 80 };
    });
    return {
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      cities: cities.length,
      small: cities.filter(c => c.w < 40 || c.h < 40 || c.w > 52 || c.h > 52).map(c => c.id),
      now: document.querySelector('.city.now')?.dataset.level || '',
    };
  });
  check(`${name} map shows 7 cities, city 1 current, no overflow`, fit.cities === 7 && fit.now === '1' && !fit.overflow && fit.small.length === 0, JSON.stringify(fit));
  if (name === 'desktop' || name === 'phone-390' || name === 'landscape') await page.screenshot({ path: `${SHOTS}/${name}-map.png` });
  await page.context().close();
}

{
  const page = await boot({ width: 390, height: 844 }, true);
  await page.click('.city.now');
  await page.waitForSelector('#briefGo');
  const brief = await page.locator('#briefing').innerText();
  check('briefing names the place and the objective', /Sainte-Mère/.test(brief) && /Hold the houses/.test(brief), brief.slice(0, 80));
  await page.screenshot({ path: `${SHOTS}/phone-briefing.png` });
  await page.click('#briefGo');
  if (await page.locator('#tutSkip').isVisible()) await page.click('#tutSkip');
  await page.evaluate(() => {
    window.__game.api.place([{ type: 'rifle', x: 5.5, y: 7.5, order: 'hold' }]);
    window.__game.api.battle();
    window.__game.battle.units.forEach(u => { if (u.side === 'enemy') { u.alive = false; u.hp = 0; } });
    window.__game.api.speed(30);
  });
  await page.waitForFunction(() => window.__game.mode === 'result', null, { timeout: 20000 });
  const debrief = await page.locator('#resReason').innerText();
  check('debrief tells where to go next', /Hill 112/.test(debrief), debrief.slice(0, 90));
  await page.screenshot({ path: `${SHOTS}/phone-debrief.png` });
  await page.click('#resNext');
  await page.waitForSelector('.city.now[data-level="2"]');
  const saved = await page.evaluate(() => ({
    stars: JSON.parse(localStorage.getItem('blockfront44-progress-v1')).stars,
    done: !!document.querySelector('.city.done[data-level="1"]'),
    now: document.querySelector('.city.now')?.dataset.level,
    locked: !!document.querySelector('.city.locked[data-level="3"]'),
  }));
  check('win unlocks Hill 112 and saves stars', saved.stars['1'] >= 1 && saved.done && saved.now === '2' && saved.locked, JSON.stringify(saved));
  await page.reload();
  await page.waitForSelector('.city.done[data-level="1"]');
  const after = await page.evaluate(() => ({
    done: !!document.querySelector('.city.done[data-level="1"]'),
    now: document.querySelector('.city.now')?.dataset.level,
  }));
  check('progress is still there after reload', after.done && after.now === '2', JSON.stringify(after));
  await page.context().close();
}

{
  const page = await boot({ width: 1280, height: 800 }, false, () => {
    localStorage.setItem('blockfront44-progress-v1', JSON.stringify({ unlocked: 3, stars: { 1: 2 }, tutorialDone: true }));
  });
  const mig = await page.evaluate(() => ({
    d1: document.querySelector('.city.done[data-level="1"]')?.className,
    d2: document.querySelector('.city.done[data-level="2"]')?.className,
    now: document.querySelector('.city.now')?.dataset.level,
    stars: JSON.parse(localStorage.getItem('blockfront44-progress-v1')).stars,
  }));
  check('old level progress becomes cleared cities', mig.now === '3' && !!mig.d1 && !!mig.d2, JSON.stringify(mig));
  await page.context().close();
}

console.log(JSON.stringify({ failed: results.filter(r => !r.ok).length, errors }, null, 2));
await browser.close();
if (results.some(r => !r.ok) || errors.length) process.exit(1);
