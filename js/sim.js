// Battle simulation. Pure logic (no DOM / Three.js) so it runs headless in Node for balancing.
import { TERRAIN, UNITS, SMOKE } from './data.js';

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DT = 0.1;
const SPOT_EVERY = 0.4;

// ---------- map helpers ----------
export function makeMap(level) {
  const w = level.w, h = level.h;
  const tiles = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) tiles.push(level.map[y][x]);
  return { w, h, tiles };
}
export function tileAt(map, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return null;
  return map.tiles[ty * map.w + tx];
}
export const terr = (c) => TERRAIN[c] || TERRAIN['.'];
export const inRect = (r, x, y) => x >= r[0] && x <= r[2] + 0.999 && y >= r[1] && y <= r[3] + 0.999;

export function canStand(map, type, tx, ty, garrison) {
  const c = tileAt(map, tx, ty);
  if (c == null) return false;
  const t = terr(c);
  if (t.garrison) return !!garrison && !UNITS[type].vehicle && type !== 'mortar';
  const cost = UNITS[type].vehicle ? t.veh : t.inf;
  return isFinite(cost);
}

// ---------- pathfinding (A* on 8-neighbour grid) ----------
function moveCost(map, vehicle, tx, ty) {
  const c = tileAt(map, tx, ty);
  if (c == null) return Infinity;
  const t = terr(c);
  return vehicle ? t.veh : t.inf;
}

function stepCost(map, vehicle, tx, ty, opts, isGoal) {
  const c = tileAt(map, tx, ty);
  if (c == null) return Infinity;
  const t = terr(c);
  if (t.garrison) {
    if (opts.allowGarrison && isGoal && !vehicle) return 1.3;
    return Infinity;
  }
  let cost = vehicle ? t.veh : t.inf;
  if (!isFinite(cost)) return Infinity;
  if (opts.preferCover && t.cover >= 0.3) cost *= 0.72;
  return cost;
}

export function findPath(map, vehicle, sx, sy, gx, gy, opts = {}) {
  const w = map.w, h = map.h, N = w * h;
  sx = Math.floor(sx); sy = Math.floor(sy); gx = Math.floor(gx); gy = Math.floor(gy);
  if (!isFinite(stepCost(map, vehicle, gx, gy, opts, true))) {
    // nearest walkable tile to the goal
    let best = null, bd = 1e9;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!isFinite(stepCost(map, vehicle, x, y, opts, false))) continue;
      const d = (x - gx) ** 2 + (y - gy) ** 2;
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (!best) return null;
    [gx, gy] = best;
  }
  const g = new Float32Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = [];
  const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const s = sy * w + sx, goal = gy * w + gx;
  g[s] = 0; push(s, 0);
  const hfun = (i) => { const x = i % w, y = (i / w) | 0; const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return 0.6 * (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)); };
  while (heap.length) {
    const [, i] = pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === goal) break;
    const x = i % w, y = (i / w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const goalStep = nx === gx && ny === gy;
      let c = stepCost(map, vehicle, nx, ny, opts, goalStep);
      if (!isFinite(c)) continue;
      if (dx && dy) { // no corner cutting
        if (!isFinite(stepCost(map, vehicle, x + dx, y, opts, false)) || !isFinite(stepCost(map, vehicle, x, y + dy, opts, false))) continue;
        c *= 1.414;
      }
      const j = ny * w + nx;
      const ng = g[i] + c;
      if (ng < g[j]) { g[j] = ng; from[j] = i; push(j, ng + hfun(j)); }
    }
  }
  if (from[goal] === -1 && goal !== s) return null;
  const path = [];
  for (let i = goal; i !== s && i !== -1; i = from[i]) path.push([(i % w) + 0.5, ((i / w) | 0) + 0.5]);
  path.reverse();
  return path;
}

// ---------- line of sight ----------
export function eyeHeight(map, u) {
  const t = terr(tileAt(map, u.x, u.y));
  return t.h + (u.garrison ? 1.3 : 0.6);
}
export function hasLOS(map, ax, ay, aEye, bx, by, bEye) {
  const dx = bx - ax, dy = by - ay;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 0.25));
  const atx = Math.floor(ax), aty = Math.floor(ay), btx = Math.floor(bx), bty = Math.floor(by);
  let forest = 0;
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    const x = ax + dx * f, y = ay + dy * f;
    const tx = Math.floor(x), ty = Math.floor(y);
    if ((tx === atx && ty === aty) || (tx === btx && ty === bty)) continue;
    const t = terr(tileAt(map, x, y));
    if (t.blocksLos) return false;
    if (t.losCost) { forest += 0.25 * t.losCost; if (forest > 1.6) return false; }
    const line = aEye + (bEye - aEye) * f;
    if (t.h > 0 && t.h + 0.05 > line) return false;
  }
  return true;
}

// ---------- unit creation ----------
let tmpId = 0;
function makeUnit(st, side, type, x, y, order, extra = {}) {
  const def = UNITS[type];
  const garrison = terr(tileAt(st.map, x, y)).garrison ? true : false;
  const u = {
    id: st.nextId++, side, type, def, x, y, hp: def.hp, maxHp: def.hp, order: order || 'hold',
    garrison, path: null, pathGoal: null, repath: 0, cd: st.rng() * def.rof, target: null, retarget: 0,
    lastFired: -99, supp: 0, alive: true, facing: side === 'player' ? 0 : Math.PI, moving: false,
    waypoint: extra.waypoint || null, delay: extra.delay || 0, counter: extra.counter || 0,
    triggered: false, triggerDist: extra.triggerDist || 3.5, zoneSpot: null, kills: 0, startX: x, startY: y,
    route: extra.route ? extra.route.map(p => [p[0], p[1]]) : null,
    hideSpot: null, retreatSpot: null, regroupAt: extra.regroupAt ? [extra.regroupAt[0], extra.regroupAt[1]] : null,
    hiding: false, pinned: false, brokenUntil: 0, savedOrder: null, breakReady: 0,
  };
  st.units.push(u);
  return u;
}

// Deterministic enemy deployment for a level + seed (used by placement preview AND the battle).
export function deployEnemies(level, seed) {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const map = makeMap(level);
  const planIndex = Math.floor(rng() * level.plans.length);
  const plan = level.plans[planIndex];
  const out = [];
  const used = new Set();
  const rr = (a) => Array.isArray(a) ? a[0] + rng() * (a[1] - a[0]) : (a || 0);
  for (const g of plan.groups) {
    for (let k = 0; k < g.n; k++) {
      const [x0, y0, x1, y1] = g.area;
      let pos = null;
      const cands = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (used.has(x + ',' + y)) continue;
        const c = tileAt(map, x, y);
        if (c == null) continue;
        const isB = terr(c).garrison;
        if (g.garrison ? isB && canStand(map, g.type, x, y, true) : canStand(map, g.type, x, y, false)) cands.push([x, y]);
      }
      if (!cands.length) { // fallback: anywhere walkable nearby
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!used.has(x + ',' + y) && canStand(map, g.type, x, y, false)) cands.push([x, y]);
      }
      if (!cands.length) continue;
      pos = cands[Math.floor(rng() * cands.length)];
      used.add(pos[0] + ',' + pos[1]);
      let order = g.order, waypoint = g.waypoint ? [g.waypoint[0] + (rng() - 0.5) * 3, g.waypoint[1] + (rng() - 0.5) * 2] : null;
      if (order === 'flank') order = 'advance';
      out.push({
        type: g.type, x: pos[0] + 0.5, y: pos[1] + 0.5, order, waypoint,
        delay: rr(g.delay), counter: g.counter ? rr(g.counter) : 0, triggerDist: 3 + rng() * 2,
      });
    }
  }
  const barrages = (plan.barrages || []).map(b => ({ t: rr(b.t), x: b.area[0] + rng() * (b.area[2] - b.area[0] + 1), y: b.area[1] + rng() * (b.area[3] - b.area[1] + 1) }));
  return { planIndex, planName: plan.name, units: out, barrages };
}

// setup = { units: [{type,x,y,order}], strikes: [{x,y,time}] }
export function createBattle(level, setup, seed) {
  const st = {
    level, map: makeMap(level), rng: mulberry32(seed), seed, t: 0, units: [], events: [], nextId: 1,
    strikes: [], result: null, capture: 0, attacker: level.mode === 'defend' ? 'enemy' : 'player',
    spotted: { player: new Set(), enemy: new Set() }, spotTimer: 0, acc: 0, pending: [],
    stats: { player: { lost: 0, kills: 0 }, enemy: { lost: 0, kills: 0 } },
    smokes: [], smokeCharges: SMOKE.charges,
  };
  for (const p of setup.units) makeUnit(st, 'player', p.type, p.x, p.y, p.order, { waypoint: p.waypoint, route: p.route, regroupAt: p.regroupAt });
  for (const s of setup.strikes || []) st.strikes.push({ side: 'player', x: s.x, y: s.y, t: s.time, kind: 'air', stage: 0 });
  const dep = deployEnemies(level, seed);
  st.planName = dep.planName;
  for (const e of dep.units) makeUnit(st, 'enemy', e.type, e.x, e.y, e.order, e);
  for (const b of dep.barrages) st.strikes.push({ side: 'enemy', x: b.x, y: b.y, t: b.t, kind: 'barrage', stage: 0 });
  st.startValue = { player: valueOf(st, 'player'), enemy: valueOf(st, 'enemy') };
  updateSpotting(st);
  return st;
}

function valueOf(st, side) {
  let v = 0;
  for (const u of st.units) if (u.side === side && u.alive) v += u.def.cost * (0.4 + 0.6 * u.hp / u.maxHp);
  return v;
}

// ---------- spotting ----------
function inSmoke(st, x, y) {
  for (const s of st.smokes) {
    if (st.t > s.until) continue;
    if (Math.hypot(x - s.x, y - s.y) <= s.r) return true;
  }
  return false;
}
function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-6) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function smokeBlocks(st, ax, ay, bx, by) {
  for (const s of st.smokes) {
    if (st.t > s.until) continue;
    const da = Math.hypot(ax - s.x, ay - s.y), db = Math.hypot(bx - s.x, by - s.y);
    if (da <= s.r && db <= s.r && Math.hypot(ax - bx, ay - by) < 2.2) continue;
    if (distToSeg(s.x, s.y, ax, ay, bx, by) <= s.r * 0.85) return true;
  }
  return false;
}
function concealed(st, u) {
  const t = terr(tileAt(st.map, u.x, u.y));
  const quiet = st.t - u.lastFired > (u.def.stealth ? 1.2 : 2.5);
  if (!quiet) return false;
  if (u.hiding || inSmoke(st, u.x, u.y)) return true;
  return !!t.conceal || u.order === 'ambush' && !u.triggered || !!u.def.stealth;
}
export function spotRange(st, observer, target) {
  const t = terr(tileAt(st.map, observer.x, observer.y));
  let vis = observer.def.vision + t.h * 1.2 + (observer.garrison ? 1.5 : 0);
  if (concealed(st, target)) {
    const tt = terr(tileAt(st.map, target.x, target.y));
    let d = target.def.stealth ? 2.5 : 3.5;
    if (!tt.conceal && !target.def.stealth) d = 5; // lying still in the open
    if (target.def.stealth && !tt.conceal) d = 4;
    vis = Math.min(vis, d);
  }
  if (target.def.vehicle) vis += 1;
  return vis;
}
function canSee(st, a, b) {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  if (d > spotRange(st, a, b)) return false;
  if (smokeBlocks(st, a.x, a.y, b.x, b.y)) return false;
  return hasLOS(st.map, a.x, a.y, eyeHeight(st.map, a), b.x, b.y, eyeHeight(st.map, b));
}
function updateSpotting(st) {
  for (const side of ['player', 'enemy']) {
    const seen = new Set();
    const mine = st.units.filter(u => u.alive && u.side === side && u.delay <= 0);
    for (const e of st.units) {
      if (!e.alive || e.side === side) continue;
      for (const m of mine) if (canSee(st, m, e)) { seen.add(e.id); break; }
    }
    st.spotted[side] = seen;
  }
}

// Which enemies the player can see before the battle starts (from the edge of the deploy zone).
export function placementVisible(level, seed, recons) {
  const map = makeMap(level);
  const dep = deployEnemies(level, seed);
  const d = level.deploy;
  const observers = [];
  for (let y = d[1]; y <= d[3]; y += 2) observers.push({ x: d[2] + 0.5, y: y + 0.5 });
  const res = [];
  for (const e of dep.units) {
    let vis = false;
    const t = terr(tileAt(map, e.x, e.y));
    const hidden = t.conceal || e.order === 'ambush' || UNITS[e.type].stealth;
    if (!hidden) {
      for (const o of observers) {
        const dist = Math.hypot(o.x - e.x, o.y - e.y);
        const ot = terr(tileAt(map, o.x, o.y));
        if (dist <= 7 + ot.h && hasLOS(map, o.x, o.y, ot.h + 0.6, e.x, e.y, t.h + (t.garrison ? 1.3 : 0.6))) { vis = true; break; }
      }
    }
    let scouted = false;
    for (const r of recons || []) if (Math.hypot(r.x - e.x, r.y - e.y) <= 5.5) scouted = true;
    if (vis || scouted) res.push({ ...e, scouted });
  }
  return { visible: res, total: dep.units.length, dep };
}

// ---------- combat ----------
function coverOf(st, u) {
  const t = terr(tileAt(st.map, u.x, u.y));
  let c = t.cover;
  if (u.def.vehicle) c = Math.max(0, c) * 0.5;
  if (u.moving && !u.def.vehicle) c *= 0.5;
  return c;
}
function effRange(st, u) {
  const t = terr(tileAt(st.map, u.x, u.y));
  return u.def.range + t.h * 0.75 + (u.garrison ? 1 : 0);
}
function damage(st, shooter, target, amount) {
  if (!target.alive) return;
  target.hp -= amount;
    if (target.order === 'ambush' || target.order === 'hide') target.triggered = true;
  if (target.hp <= 0) {
    target.hp = 0; target.alive = false;
    st.events.push({ type: 'death', id: target.id, x: target.x, y: target.y });
    st.stats[target.side].lost++;
    if (shooter) { shooter.kills++; st.stats[shooter.side].kills++; }
  }
}
function explode(st, x, y, r, dmgInf, dmgArm, shooter, friendly, kind) {
  st.events.push({ type: 'explosion', x, y, r, kind: kind || 'shell' });
  for (const u of st.units) {
    if (!u.alive || u.delay > 0) continue;
    if (!friendly && shooter && u.side === shooter.side) continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (d > r) continue;
    const t = terr(tileAt(st.map, u.x, u.y));
    const coverRed = u.garrison ? 0.35 : Math.max(0, t.cover) * 0.5;
    const base = u.def.armored ? dmgArm : dmgInf;
    damage(st, shooter, u, base * (1 - 0.6 * d / r) * (1 - coverRed) * (0.8 + 0.4 * st.rng()));
    if (!u.def.armored) u.supp = Math.min(1, u.supp + 0.35);
  }
}

function targetScore(st, u, e, d) {
  let s = 10 / (1 + d);
  if (u.def.prefersArmor) s *= e.def.armored ? 6 : 0.6;
  else if (e.def.armored) s *= (u.def.dmgArm >= 20 ? 1.5 : 0.08);
  if (u.def.indirect) s *= e.garrison ? 1.5 : 1;
  if (u.type === 'sniper' && (e.type === 'sniper' || e.type === 'mg' || e.type === 'mortar')) s *= 1.6;
  if (u.type === 'mg' && !e.def.armored) s *= 1.3;
  s *= 1.3 - 0.3 * e.hp / e.maxHp;
  if (e.id === u.target) s *= 1.25; // stickiness
  return s;
}

function pickTarget(st, u) {
  const spotted = st.spotted[u.side];
  const er = effRange(st, u);
  const eye = eyeHeight(st.map, u);
  let best = null, bs = 0;
  for (const e of st.units) {
    if (!e.alive || e.side === u.side || e.delay > 0 || !spotted.has(e.id)) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    if (d > er) continue;
    if (u.def.indirect) { if (d < u.def.minRange) continue; }
    else if (smokeBlocks(st, u.x, u.y, e.x, e.y) || !hasLOS(st.map, u.x, u.y, eye, e.x, e.y, eyeHeight(st.map, e))) continue;
    const s = targetScore(st, u, e, d);
    if (s > bs) { bs = s; best = e; }
  }
  return best;
}

function fire(st, u, e) {
  const d = Math.hypot(e.x - u.x, e.y - u.y);
  u.lastFired = st.t;
  u.facing = Math.atan2(e.y - u.y, e.x - u.x);
  if (u.def.indirect) {
    const scatter = 0.4 + 0.07 * d;
    const a = st.rng() * Math.PI * 2, r = Math.sqrt(st.rng()) * scatter;
    const ix = e.x + Math.cos(a) * r, iy = e.y + Math.sin(a) * r;
    st.events.push({ type: 'shot', from: u.id, x0: u.x, y0: u.y, x1: ix, y1: iy, kind: 'mortar', delay: 1.2 });
    st.pending.push({ at: st.t + 1.2, fn: () => explode(st, ix, iy, u.def.splash, u.def.dmgInf, u.def.dmgArm, u, false, 'mortar') });
    return;
  }
  const ut = terr(tileAt(st.map, u.x, u.y)), et = terr(tileAt(st.map, e.x, e.y));
  let p = u.def.acc * (1 - 0.45 * d / effRange(st, u));
  p *= 1 - coverOf(st, e) * (1 - (u.def.pierce || 0));
  if (u.moving) p *= u.def.vehicle ? 0.7 : 0.6;
  if (u.supp > 0.5) p *= 0.5;
  if (ut.h + (u.garrison ? 1 : 0) > et.h + (e.garrison ? 1 : 0)) p *= 1.15;
  if (e.def.vehicle && !u.def.vehicle && !u.def.prefersArmor) p *= 1.2; // big target
  const hit = st.rng() < p;
  const kind = u.type === 'tank' ? 'cannon' : u.type === 'at' ? 'rocket' : u.type === 'sniper' ? 'sniper' : u.type === 'mg' ? 'mg' : 'rifle';
  let x1 = e.x, y1 = e.y;
  if (!hit) { const a = st.rng() * 6.283; x1 += Math.cos(a) * 0.8; y1 += Math.sin(a) * 0.8; }
  st.events.push({ type: 'shot', from: u.id, to: e.id, x0: u.x, y0: u.y, x1, y1, hit, kind });
  if (u.def.suppress && !e.def.armored) e.supp = Math.min(1, e.supp + u.def.suppress);
  else if (!e.def.armored) e.supp = Math.min(1, e.supp + 0.03);
  if (e.order === 'ambush' || e.order === 'hide') e.triggered = true;
  if (hit) {
    const base = e.def.armored ? u.def.dmgArm : u.def.dmgInf;
    let dmg = base * (0.8 + 0.4 * st.rng());
    if (e.garrison && u.type === 'tank') dmg *= 1.6; // HE shells vs buildings
    damage(st, u, e, dmg);
  }
  if (u.def.splash) explode(st, x1, y1, u.def.splash, u.def.dmgInf * 0.45, 0, u, false, 'cannon');
}

// ---------- movement / orders ----------
function zoneCenter(lv) { const z = lv.zone; return [(z[0] + z[2] + 1) / 2, (z[1] + z[3] + 1) / 2]; }

function pathOpts(u) {
  return {
    allowGarrison: !u.def.vehicle && u.type !== 'mortar' && (u.order === 'hide' || u.order === 'retreat' || !!(u.route && u.route.length)),
    preferCover: u.order === 'retreat' || u.order === 'hide' || u.brokenUntil > 0,
  };
}

function nearestReachable(st, u, cands) {
  let best = null, bs = -1e9;
  for (const c of cands) {
    if (c.score <= bs) continue;
    const path = findPath(st.map, !!u.def.vehicle, u.x, u.y, c.x, c.y, pathOpts(u));
    if (!path) continue;
    bs = c.score;
    best = [c.x, c.y];
  }
  return best;
}

function findRetreatSpot(st, u) {
  const own = u.side === 'player';
  const d = own ? st.level.deploy : null;
  const cands = [];
  const x0 = own ? d[0] : Math.max(0, st.map.w - 7);
  const x1 = own ? d[2] : st.map.w - 1;
  const y0 = own ? d[1] : 0;
  const y1 = own ? d[3] : st.map.h - 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = terr(tileAt(st.map, x, y));
    const vehicle = !!u.def.vehicle;
    if (t.garrison) { if (vehicle || u.type === 'mortar') continue; }
    else if (!isFinite(vehicle ? t.veh : t.inf)) continue;
    let s = t.garrison ? 7 : t.conceal ? 4.5 : Math.max(0, t.cover) * 6;
    s -= Math.hypot(x + 0.5 - u.x, y + 0.5 - u.y) * 0.12;
    s += own ? -x * 0.28 : x * 0.28;
    cands.push({ x: x + 0.5, y: y + 0.5, score: s });
  }
  cands.sort((a, b) => b.score - a.score);
  return nearestReachable(st, u, cands.slice(0, 8));
}

function findHideSpot(st, u) {
  const cands = [];
  const vehicle = !!u.def.vehicle;
  for (let y = 0; y < st.map.h; y++) for (let x = 0; x < st.map.w; x++) {
    const t = terr(tileAt(st.map, x, y));
    let s = 0;
    if (t.garrison && !vehicle && u.type !== 'mortar') s = 9;
    else if (t.conceal && isFinite(vehicle ? t.veh : t.inf)) s = 6;
    else if (t.cover >= 0.4 && isFinite(vehicle ? t.veh : t.inf)) s = 4.5;
    else continue;
    const dist = Math.hypot(x + 0.5 - u.x, y + 0.5 - u.y);
    if (dist > 9) continue;
    if (dist < 0.8) s -= 3;
    s -= dist * 0.55;
    cands.push({ x: x + 0.5, y: y + 0.5, score: s });
  }
  cands.sort((a, b) => b.score - a.score);
  return nearestReachable(st, u, cands.slice(0, 8));
}

function friendlyCentroid(st, side) {
  let n = 0, x = 0, y = 0;
  for (const o of st.units) if (o.alive && o.side === side && o.delay <= 0) { n++; x += o.x; y += o.y; }
  if (!n) return null;
  return [x / n, y / n];
}
function regroupOffset(u) {
  const ang = (u.id % 6) / 6 * Math.PI * 2;
  return [Math.cos(ang) * 0.75, Math.sin(ang) * 0.75];
}
function tryGarrison(st, u) {
  const t = terr(tileAt(st.map, u.x, u.y));
  if (t.garrison && !u.def.vehicle && u.type !== 'mortar') {
    u.garrison = true;
    u.path = null;
    u.moving = false;
    if (u.order === 'hide') u.hiding = true;
  }
}

export function setUnitRoute(u, points) {
  u.route = points && points.length ? points.map(p => [p[0], p[1]]) : null;
  u.path = null;
  u.pathGoal = null;
}

export function commandUnit(st, u, order, point) {
  if (!u || !u.alive) return;
  u.savedOrder = null;
  u.brokenUntil = 0;
  u.hiding = false;
  u.triggered = false;
  u.pinned = false;
  u.path = null;
  u.pathGoal = null;
  u.route = null;
  u.waypoint = null;
  u.hideSpot = null;
  u.retreatSpot = null;
  u.regroupAt = null;
  u.order = order;
  if (order === 'regroup') {
    const at = point || friendlyCentroid(st, u.side) || [u.x, u.y];
    u.regroupAt = [at[0], at[1]];
  } else if (order === 'hide') u.hideSpot = findHideSpot(st, u);
  else if (order === 'retreat') u.retreatSpot = findRetreatSpot(st, u);
  else if (order === 'advance') u.zoneSpot = null;
}

export function dropSmoke(st, x, y) {
  if (st.smokeCharges <= 0 || st.result) return false;
  st.smokeCharges--;
  const s = { x, y, r: SMOKE.radius, until: st.t + SMOKE.duration };
  st.smokes.push(s);
  st.events.push({ type: 'smoke', x, y, r: s.r, until: s.until });
  return true;
}

function routeGoal(u) {
  if (!u.route || !u.route.length) return undefined;
  const wp = u.route[0];
  if (Math.hypot(wp[0] - u.x, wp[1] - u.y) < 0.7) {
    u.route.shift();
    u.path = null;
    u.pathGoal = null;
    if (!u.route.length) return undefined;
    return u.route[0];
  }
  return wp;
}

function goalFor(st, u) {
  const lv = st.level;
  const routed = routeGoal(u);
  if (routed) return routed;
  if (u.garrison && (u.order === 'hold' || u.order === 'ambush' || (u.order === 'hide' && u.hiding))) return null;
  if (u.order === 'hide') {
    if (!u.hideSpot) u.hideSpot = findHideSpot(st, u);
    if (!u.hideSpot || Math.hypot(u.hideSpot[0] - u.x, u.hideSpot[1] - u.y) < 0.45) {
      if (u.hideSpot) { u.x = u.hideSpot[0]; u.y = u.hideSpot[1]; }
      u.hiding = true;
      tryGarrison(st, u);
      return null;
    }
    return u.hideSpot;
  }
  if (u.order === 'retreat') {
    if (!u.retreatSpot) u.retreatSpot = findRetreatSpot(st, u);
    if (!u.retreatSpot || Math.hypot(u.retreatSpot[0] - u.x, u.retreatSpot[1] - u.y) < 0.95) {
      tryGarrison(st, u);
      return null;
    }
    return u.retreatSpot;
  }
  if (u.order === 'regroup') {
    if (!u.regroupAt) u.regroupAt = friendlyCentroid(st, u.side) || [u.x, u.y];
    const off = regroupOffset(u);
    const gx = u.regroupAt[0] + off[0], gy = u.regroupAt[1] + off[1];
    if (Math.hypot(gx - u.x, gy - u.y) < 0.9) { u.order = 'hold'; u.path = null; return null; }
    return [gx, gy];
  }
  if (u.order === 'hold' || (u.order === 'ambush' && !u.triggered)) return null;
  if (u.order === 'ambush') return null; // triggered ambushers fight from where they are
  if (u.pinned && (u.order === 'advance' || u.order === 'left' || u.order === 'right')) return null;
  if (u.waypoint) {
    if (Math.hypot(u.waypoint[0] - u.x, u.waypoint[1] - u.y) < 1.2) u.waypoint = null;
    else return u.waypoint;
  }
  const attacking = st.attacker === u.side;
  if (attacking) {
    if (!u.zoneSpot) {
      const z = lv.zone; const cands = [];
      for (let y = z[1]; y <= z[3]; y++) for (let x = z[0]; x <= z[2]; x++) if (canStand(st.map, u.type, x, y, false)) cands.push([x + 0.5, y + 0.5]);
      u.zoneSpot = cands.length ? cands[Math.floor(st.rng() * cands.length)] : zoneCenter(lv);
    }
    if (inRect(lv.zone, u.x, u.y) && Math.hypot(u.zoneSpot[0] - u.x, u.zoneSpot[1] - u.y) < 1.5) return null;
    return u.zoneSpot;
  }
  // defender advancing: go after the nearest seen enemy
  let best = null, bd = 1e9;
  for (const e of st.units) {
    if (!e.alive || e.side === u.side || e.delay > 0 || !st.spotted[u.side].has(e.id)) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    if (d < bd) { bd = d; best = e; }
  }
  if (best) return bd < u.def.range * 0.7 ? null : [best.x, best.y];
  if (u.side === 'enemy') return zoneCenter(lv); // counter-attack the objective
  return null;
}

function moveUnit(st, u, goal, dt) {
  if (!goal) { u.moving = false; u.path = null; return; }
  u.repath -= dt;
  const gk = Math.floor(goal[0]) + ',' + Math.floor(goal[1]);
  if (!u.path || u.pathGoal !== gk || u.repath <= 0) {
    u.path = findPath(st.map, !!u.def.vehicle, u.x, u.y, goal[0], goal[1], pathOpts(u));
    u.pathGoal = gk; u.repath = 3 + st.rng() * 2;
    if (u.path && u.path.length && u.garrison) u.garrison = false;
  }
  if (!u.path || !u.path.length) { u.moving = false; return; }
  const [nx, ny] = u.path[0];
  const dx = nx - u.x, dy = ny - u.y, d = Math.hypot(dx, dy);
  const t = terr(tileAt(st.map, u.x, u.y));
  let cost = u.def.vehicle ? t.veh : t.inf;
  if (!isFinite(cost)) cost = 1; // leaving a building
  let sp = u.def.speed / cost;
  if (u.supp > 0.5) sp *= 0.5;
  const stepLen = sp * dt;
  u.garrison = false;
  if (d <= stepLen) {
    u.x = nx; u.y = ny; u.path.shift();
    const landed = terr(tileAt(st.map, u.x, u.y));
    if (landed.garrison && !u.def.vehicle && u.type !== 'mortar') {
      u.garrison = true; u.path = null; u.moving = false;
      if (u.order === 'hide') u.hiding = true;
      return;
    }
  }
  else { u.x += dx / d * stepLen; u.y += dy / d * stepLen; }
  u.facing = Math.atan2(dy, dx);
  u.moving = true;
}

function separate(st) {
  const alive = st.units.filter(u => u.alive && u.delay <= 0 && !u.garrison);
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const a = alive[i], b = alive[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    const min = (a.def.vehicle || b.def.vehicle) ? 0.8 : 0.55;
    if (d < min && d > 1e-4) {
      const push = (min - d) * 0.25;
      const ox = dx / d * push, oy = dy / d * push;
      if (canStand(st.map, a.type, a.x - ox, a.y - oy, false)) { a.x -= ox; a.y -= oy; }
      if (canStand(st.map, b.type, b.x + ox, b.y + oy, false)) { b.x += ox; b.y += oy; }
    }
  }
}

// ---------- main step ----------
function stepOnce(st) {
  const dt = DT;
  st.t += dt;
  st.pending = st.pending || [];
  // delayed effects (mortar shells in flight)
  for (let i = st.pending.length - 1; i >= 0; i--) if (st.pending[i].at <= st.t) { const p = st.pending[i]; st.pending.splice(i, 1); p.fn(); }
  // air strikes / barrages
  for (const s of st.strikes) {
    if (s.stage === 0 && st.t >= s.t) { s.stage = 1; st.events.push({ type: 'plane', x: s.x, y: s.y, kind: s.kind, side: s.side }); }
    if (s.stage === 1 && st.t >= s.t + 1.6) {
      s.stage = 2;
      const n = s.kind === 'air' ? 6 : 5;
      for (let k = 0; k < n; k++) {
        const a = st.rng() * 6.283, r = Math.sqrt(st.rng()) * 2;
        const bx = s.x + Math.cos(a) * r, by = s.y + Math.sin(a) * r;
        st.pending.push({ at: st.t + k * 0.18, fn: () => explode(st, bx, by, 1.4, s.kind === 'air' ? 55 : 40, s.kind === 'air' ? 150 : 40, null, true, 'bomb') });
      }
    }
  }
  st.spotTimer -= dt;
  if (st.spotTimer <= 0) { st.spotTimer = SPOT_EVERY; updateSpotting(st); }

  for (const u of st.units) {
    if (!u.alive) continue;
    if (u.delay > 0) { u.delay -= dt; continue; }
    u.supp = Math.max(0, u.supp - 0.22 * dt);
    if (u.savedOrder && u.brokenUntil && st.t >= u.brokenUntil) {
      u.order = u.savedOrder; u.savedOrder = null; u.retreatSpot = null; u.path = null; u.brokenUntil = 0;
      u.supp = Math.min(u.supp, 0.35);
    }
    if (!u.def.vehicle && u.supp >= 0.98 && !u.savedOrder && st.t >= u.breakReady && u.order !== 'retreat' && u.order !== 'hide' && !(u.route && u.route.length)) {
      u.savedOrder = u.order;
      u.order = 'retreat';
      u.retreatSpot = null;
      u.path = null;
      u.brokenUntil = st.t + 4.5;
      u.breakReady = st.t + 18;
      st.events.push({ type: 'break', id: u.id, side: u.side });
    }
    u.pinned = !u.def.vehicle && !u.savedOrder && u.supp >= 0.7 && !(u.route && u.route.length) && (u.order === 'advance' || u.order === 'left' || u.order === 'right');
    if (u.counter && st.t >= u.counter && u.order === 'hold') { u.order = 'advance'; u.counter = 0; }
    // ambush / hide trigger
    if ((u.order === 'ambush' || (u.order === 'hide' && u.hiding)) && !u.triggered) {
      for (const e of st.units) if (e.alive && e.side !== u.side && e.delay <= 0 && Math.hypot(e.x - u.x, e.y - u.y) < u.triggerDist) { u.triggered = true; break; }
    }
    const holdingFire = (u.order === 'ambush' && !u.triggered) || (u.order === 'hide' && u.hiding && !u.triggered);
    u.cd -= dt;
    u.retarget -= dt;
    if (u.retarget <= 0 || !u.target) {
      u.retarget = 0.5 + st.rng() * 0.3;
      const t = holdingFire ? null : pickTarget(st, u);
      u.target = t ? t.id : null;
    }
    let tgt = u.target ? st.units.find(e => e.id === u.target) : null;
    if (tgt && (!tgt.alive || Math.hypot(tgt.x - u.x, tgt.y - u.y) > effRange(st, u) + 0.5)) { tgt = null; u.target = null; u.retarget = 0; }
    const goal = goalFor(st, u);
    // A drawn route, retreat, regroup or hide keeps moving. Other infantry stop to shoot.
    const marching = (u.route && u.route.length) || u.order === 'retreat' || u.order === 'hide' || u.order === 'regroup';
    let stop = false;
    if (tgt && goal) {
      if (marching) stop = false;
      else if (u.def.indirect || !u.def.vehicle) stop = true;
      else stop = Math.hypot(tgt.x - u.x, tgt.y - u.y) < u.def.range * 0.6;
    }
    if (stop) u.moving = false; else moveUnit(st, u, goal, dt);
    if (tgt && u.cd <= 0) {
      fire(st, u, tgt);
      u.cd = u.def.rof * (0.85 + 0.3 * st.rng()) * (u.supp > 0.5 ? 1.6 : 1);
    }
  }
  separate(st);

  // objective
  const lv = st.level;
  let att = 0, def = 0;
  for (const u of st.units) {
    if (!u.alive || u.delay > 0 || !inRect(lv.zone, u.x, u.y)) continue;
    if (u.side === st.attacker) att++; else def++;
  }
  st.zoneCount = { att, def };
  if (att > 0 && def === 0) st.capture = Math.min(1, st.capture + dt / lv.captureTime);
  else if (att === 0 && def > 0) st.capture = Math.max(0, st.capture - dt / lv.captureTime);
  else if (att === 0 && def === 0) st.capture = Math.max(0, st.capture - dt / (lv.captureTime * 3));

  const pAlive = st.units.some(u => u.alive && u.side === 'player');
  const eAlive = st.units.some(u => u.alive && u.side === 'enemy');
  if (lv.mode === 'defend') {
    if (st.capture >= 1) finish(st, false, 'The enemy captured the objective.');
    else if (!pAlive) finish(st, false, 'All your units were lost.');
    else if (!eAlive) finish(st, true, 'All attackers destroyed!');
    else if (st.t >= lv.timeLimit) finish(st, true, 'You held the line until time ran out!');
  } else {
    if (st.capture >= 1) finish(st, true, 'Objective captured!');
    else if (!eAlive) finish(st, true, 'All defenders destroyed!');
    else if (!pAlive) finish(st, false, 'All your units were lost.');
    else if (st.t >= lv.timeLimit) finish(st, false, 'Time ran out before you took the objective.');
  }
}

function finish(st, won, reason) {
  if (st.result) return;
  const pv = valueOf(st, 'player'), frac = st.startValue.player ? pv / st.startValue.player : 0;
  let stars = 0;
  if (won) stars = frac >= 0.5 ? 3 : frac >= 0.2 ? 2 : 1;
  st.result = { won, reason, stars, survived: frac, time: st.t, plan: st.planName,
    lost: st.stats.player.lost, kills: st.stats.player.kills,
    playerUnits: st.units.filter(u => u.side === 'player').length, enemyUnits: st.units.filter(u => u.side === 'enemy').length };
  st.events.push({ type: 'end', result: st.result });
}

// Advance the battle by realSeconds * speed of simulated time (fixed sub-steps).
export function advance(st, seconds) {
  st.acc += seconds;
  let n = 0;
  while (st.acc >= DT && !st.result && n < 400) { stepOnce(st); st.acc -= DT; n++; }
}

export function runToEnd(st, maxT = 1000) {
  while (!st.result && st.t < maxT) { stepOnce(st); st.events.length = 0; }
  return st.result;
}
