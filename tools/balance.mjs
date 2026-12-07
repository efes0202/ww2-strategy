// Headless balance check: node tools/balance.mjs [level]
import { LEVELS } from '../js/levels.js';
import { createBattle, runToEnd } from '../js/sim.js';
import { SETUPS } from './setups.mjs';

const only = process.argv[2] ? +process.argv[2] : null;
const N = +(process.argv[3] || 60);
for (const lv of LEVELS) {
  if (only && lv.id !== only) continue;
  for (const [name, setup] of Object.entries(SETUPS[lv.id] || {})) {
    let wins = 0, stars = 0, t = 0; const byPlan = {};
    for (let s = 1; s <= N; s++) {
      const st = createBattle(lv, setup, s * 7919);
      const r = runToEnd(st);
      wins += r.won ? 1 : 0; stars += r.stars; t += r.time;
      byPlan[r.plan] = byPlan[r.plan] || [0, 0]; byPlan[r.plan][0] += r.won ? 1 : 0; byPlan[r.plan][1]++;
    }
    const cost = setup.units.reduce((a, u) => a, 0);
    console.log(`L${lv.id} ${name.padEnd(14)} win ${(100 * wins / N).toFixed(0).padStart(3)}%  stars ${(stars / N).toFixed(2)}  avgT ${(t / N).toFixed(0)}  ` +
      Object.entries(byPlan).map(([k, v]) => `${k}:${v[0]}/${v[1]}`).join('  '));
  }
}
