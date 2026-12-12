// Game flow + UI: level select -> placement -> battle -> results.
import { TERRAIN, UNITS, ABILITIES, ORDERS, BATTLE_ORDERS, AIR_TIMES } from './data.js';
import { LEVELS } from './levels.js';
import { CAMPAIGN, CITIES } from './campaign.js';
import * as SIM from './sim.js';
import { View, SURF, BUILDING_H } from './render.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'blockfront44-progress-v1';
const params = new URLSearchParams(location.search);

// ---------- progress ----------
function loadProgress() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { raw = {}; }
  const p = { unlocked: 1, stars: {}, tutorialDone: false, campaign: false, ...raw };
  if (!raw.campaign) {
    const unlocked = raw.unlocked || 1;
    for (let id = 1; id < unlocked && id <= 4; id++) if (!p.stars[id]) p.stars[id] = p.stars[id] || 1;
    p.campaign = true;
  }
  return p;
}
function cityCleared(id) { return (progress.stars[id] || 0) > 0; }
function currentCity() { return LEVELS.find(lv => !cityCleared(lv.id)) || null; }
function cityUnlocked(id) {
  const cur = currentCity();
  return !cur || id <= cur.id;
}
function supplyBonus(id) {
  let stars = 0;
  for (const lv of LEVELS) if (lv.id < id) stars += progress.stars[lv.id] || 0;
  return Math.min(200, stars * 40);
}
function purse(lv) { return lv.budget + supplyBonus(lv.id); }
function saveProgress() { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); }
let progress = loadProgress();
if (params.has('unlockall')) { progress.unlocked = LEVELS.length; }

const view = new View($('view'));
const G = { mode: 'menu', level: null, place: null, battle: null, speed: 1, meshes: new Map(), lastSetups: {} };
window.__game = G; // test hook

// ---------- menu ----------
function showMenu() {
  G.mode = 'menu';
  $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); $('result').classList.add('hidden');
  $('briefing').classList.add('hidden');
  $('levelList').classList.remove('hidden');
  renderCampaign();
  if (G.level) { view.buildLevel(G.level); } else { view.buildLevel(LEVELS[0]); view.setOverlays(LEVELS[0], false); }
}
function renderCampaign() {
  const list = $('levelList');
  const cur = currentCity();
  const pts = LEVELS.map(lv => `${CITIES[lv.id].x},${CITIES[lv.id].y}`).join(' ');
  const travelled = [];
  for (let i = 1; i < LEVELS.length; i++) {
    if (cityUnlocked(LEVELS[i].id)) {
      const a = CITIES[LEVELS[i - 1].id], b = CITIES[LEVELS[i].id];
      travelled.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="road-done"/>`);
    }
  }
  list.innerHTML = `<div class="camp-head"><b>${CAMPAIGN.company}</b> · ${CAMPAIGN.commander}<div class="camp-intro">${CAMPAIGN.intro}</div></div>
    <div id="campMap">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <rect width="100" height="100" fill="#6f8f55"/>
        <path d="M0,0 L18,0 L28,18 L12,34 L0,28 Z" fill="#3d7ea6"/>
        <path d="M0,70 L16,78 L8,100 L0,100 Z" fill="#3d7ea6"/>
        <path d="M70,82 L88,76 L100,88 L100,100 L62,100 Z" fill="#3d7ea6"/>
        <polyline points="${pts}" class="road"/>
        ${travelled.join('')}
      </svg>
      ${LEVELS.map(lv => {
        const c = CITIES[lv.id];
        const done = cityCleared(lv.id);
        const state = done ? 'done' : (cur && cur.id === lv.id ? 'now' : 'locked');
        const stars = progress.stars[lv.id] || 0;
        return `<button type="button" class="city lv-card ${state}" data-level="${lv.id}" style="left:${c.x}%;top:${c.y}%">
          <span class="cdot">${done ? '★' : lv.id}</span><span class="cname">${lv.name}</span>
          ${done ? `<span class="cstars">${'★'.repeat(stars)}</span>` : ''}
        </button>`;
      }).join('')}
    </div>
    <p id="campNote" class="camp-note">${cur ? `Next: ${cur.name}` : 'The road north is finished.'}</p>`;
  list.querySelectorAll('.city').forEach(b => b.onclick = () => openCity(LEVELS.find(l => l.id === +b.dataset.level)));
}
function openCity(lv) {
  if (!cityUnlocked(lv.id)) {
    const prev = LEVELS.find(l => l.id === lv.id - 1);
    $('campNote').textContent = prev ? `The road is closed. Clear ${prev.name} first.` : 'Not yet.';
    return;
  }
  if (params.has('notut')) { startPlacement(lv); return; }
  showBrief(lv);
}
function showBrief(lv) {
  const c = CITIES[lv.id];
  const bonus = supplyBonus(lv.id);
  $('levelList').classList.add('hidden');
  $('briefing').classList.remove('hidden');
  $('briefing').innerHTML = `<div class="brief-kicker">${c.date} · ${c.region}</div><h2>${lv.name}</h2>
    <p>${c.briefing}</p>
    <p class="brief-obj"><b>On the field:</b> ${lv.brief}</p>
    ${bonus ? `<p class="brief-chest">War chest: +${bonus} supply from earlier victories.</p>` : '<p class="brief-chest">War chest: nothing saved yet. Stars on a cleared city add supply later.</p>'}
    <div class="res-btns"><button type="button" class="ghost" id="briefBack">Map</button><button type="button" class="primary" id="briefGo">Deploy</button></div>`;
  $('briefBack').onclick = () => { $('briefing').classList.add('hidden'); $('levelList').classList.remove('hidden'); };
  $('briefGo').onclick = () => { $('briefing').classList.add('hidden'); $('levelList').classList.remove('hidden'); startPlacement(lv); };
}
$('resetProgress').onclick = (e) => { e.preventDefault(); if (confirm('Reset all progress?')) { localStorage.removeItem(SAVE_KEY); progress = loadProgress(); showMenu(); } };

// ---------- placement ----------
function newSeed() { return params.has('seed') ? +params.get('seed') + (G.runCount = (G.runCount || 0) + 1) - 1 : (Math.random() * 2 ** 31) | 0; }

function startPlacement(level, keep) {
  G.mode = 'place';
  G.level = level;
  G.battle = null;
  const prev = keep ? G.lastSetups[level.id] : null;
  G.place = {
    seed: newSeed(),
    units: prev ? prev.units.map(u => ({ ...u, route: u.route ? u.route.map(p => [...p]) : [] })) : [],
    strikes: prev ? prev.strikes.map(s => ({ ...s })) : [],
    recons: [],
    card: null, sel: null, uid: 1000, routeMode: false,
  };
  if (prev) for (const u of G.place.units) u.uid = G.place.uid++;
  $('menu').classList.add('hidden'); $('result').classList.add('hidden'); $('hud').classList.remove('hidden');
  $('palette').classList.remove('hidden'); $('actions').classList.remove('hidden'); $('battleBar').classList.add('hidden');
  $('orderBar').classList.add('hidden');
  $('timer').classList.add('hidden'); $('captureWrap').classList.add('hidden'); $('budget').classList.remove('hidden');
  $('intelBox').classList.remove('open');
  $('lvTitle').textContent = `${level.id}. ${level.name}`;
  $('lvGoal').textContent = level.brief;
  view.buildLevel(level);
  view.setOverlays(level, true);
  G.meshes.clear();
  buildPalette();
  refreshPlacement();
  if (level.tutorial && !progress.tutorialDone && !params.has('notut')) startTutorial(); else $('tutorial').classList.add('hidden');
}

function spent() { return G.place.units.reduce((a, u) => a + UNITS[u.type].cost, 0); }
function abilityLeft(k) {
  const total = (G.level.abilities || {})[k] || 0;
  const used = k === 'air' ? G.place.strikes.length : G.place.recons.length;
  return total - used;
}

function buildPalette() {
  const pal = $('palette'); pal.innerHTML = '';
  for (const t of G.level.allowed) {
    const d = UNITS[t];
    const b = document.createElement('button'); b.className = 'card'; b.dataset.card = t;
    b.innerHTML = `<div class="ic">${d.icon}</div><div class="nm">${d.name}</div><div class="cs">${d.cost}</div>`;
    b.onclick = () => selectCard(t);
    pal.appendChild(b);
  }
  for (const k of Object.keys(G.level.abilities || {})) {
    const a = ABILITIES[k];
    const b = document.createElement('button'); b.className = 'card ability'; b.dataset.card = k;
    b.innerHTML = `<div class="cnt"></div><div class="ic">${a.icon}</div><div class="nm">${a.name}</div><div class="cs">free</div>`;
    b.onclick = () => selectCard(k);
    pal.appendChild(b);
  }
}

function phoneLayout() { return window.innerWidth <= 1100 || window.innerHeight <= 520; }
function selectCard(k) {
  const P = G.place;
  P.card = P.card === k ? null : k;
  P.sel = null;
  P.routeMode = false;
  P.phoneMore = false;
  refreshPlacement();
  if (G.tut) tutEvent('card');
}

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200);
  syncHudInsets();
}
function syncHudInsets() {
  const hud = $('hud');
  const bottom = $('bottom');
  const panel = $('panel');
  if (!hud || !bottom) return;
  hud.style.setProperty('--bottom-h', bottom.offsetHeight + 'px');
  const ph = panel && !panel.classList.contains('hidden') ? panel.offsetHeight : 0;
  hud.style.setProperty('--panel-h', ph + 'px');
}

function unitAt(x, y) { return G.place.units.find(u => Math.floor(u.x) === x && Math.floor(u.y) === y); }
function inDeploy(x, y) { const d = G.level.deploy; return x >= d[0] && x <= d[2] && y >= d[1] && y <= d[3]; }

function validSpot(type, x, y) {
  const map = SIM.makeMap(G.level);
  const c = G.level.map[y][x], t = TERRAIN[c];
  if (!inDeploy(x, y)) return 'Place units inside the green deploy zone.';
  if (t.garrison) {
    if (UNITS[type].vehicle) return 'Tanks cannot go inside buildings.';
    if (type === 'mortar') return 'Mortars need open sky — not inside a building.';
    return null;
  }
  if (!SIM.canStand(map, type, x, y, false)) return `${UNITS[type].name} cannot stand on ${t.name.toLowerCase()}.`;
  return null;
}

function tapTile(x, y) {
  const P = G.place; if (!P) return;
  const lv = G.level;
  const existing = unitAt(x, y);
  if (P.card && UNITS[P.card]) {
    if (existing) { P.sel = existing.uid; P.card = null; refreshPlacement(); return; }
    const err = validSpot(P.card, x, y); if (err) return toast(err);
    if (spent() + UNITS[P.card].cost > purse(lv)) return toast('Not enough budget.');
    const u = { uid: P.uid++, type: P.card, x: x + 0.5, y: y + 0.5, order: P.card === 'at' ? 'ambush' : 'hold', route: [] };
    if (lv.mode === 'conquer' && !['mortar', 'sniper'].includes(P.card)) u.order = 'advance';
    P.units.push(u);
    if (spent() + UNITS[P.card].cost > purse(lv)) P.card = null;
    refreshPlacement();
    if (G.tut) tutEvent('placed', u);
    return;
  }
  if (P.card === 'air') {
    if (abilityLeft('air') <= 0) return;
    P.strikes.push({ x: x + 0.5, y: y + 0.5, time: AIR_TIMES[1] });
    P.card = null; P.sel = 'strike' + (P.strikes.length - 1);
    refreshPlacement(); return;
  }
  if (P.card === 'recon') {
    if (abilityLeft('recon') <= 0) return;
    P.recons.push({ x: x + 0.5, y: y + 0.5 });
    P.card = null; refreshPlacement();
    const vis = SIM.placementVisible(lv, P.seed, P.recons);
    toast(`Recon plane: ${vis.visible.filter(v => v.scouted).length} enemy units spotted in that area.`);
    view.plane(x + 0.5, y + 0.5, false);
    if (G.tut) tutEvent('recon');
    return;
  }
  // no card: select / move / extend a route
  const selU0 = P.units.find(u => u.uid === P.sel);
  if (P.routeMode && selU0) {
    if (existing && existing.uid !== selU0.uid) { P.sel = existing.uid; P.routeMode = true; refreshPlacement(); return; }
    if (!existing) addWaypoint(selU0, x, y);
    return;
  }
  if (existing) { P.sel = P.sel === existing.uid ? null : existing.uid; P.routeMode = false; refreshPlacement(); return; }
  const si = G.place.strikes.findIndex(s => Math.hypot(s.x - x - 0.5, s.y - y - 0.5) < 1.2);
  if (si >= 0) { P.sel = 'strike' + si; refreshPlacement(); return; }
  const selU = P.units.find(u => u.uid === P.sel);
  if (selU) {
    const err = validSpot(selU.type, x, y); if (err) return toast(err);
    selU.x = x + 0.5; selU.y = y + 0.5; selU.route = []; refreshPlacement(); return;
  }
  P.sel = null; refreshPlacement();
}

function statRow(label, v, max, txt) {
  return `<div class="stat"><span>${label}</span><div class="bar"><i style="width:${Math.min(100, 100 * v / max)}%"></i></div><span>${txt ?? v}</span></div>`;
}
const wide = () => window.innerWidth > 1100 && window.innerHeight > 560;
function unitStatsHtml(t) {
  const d = UNITS[t];
  return `<details ${wide() ? 'open' : ''}><summary>Stats & counters</summary>` + statRow('Health', d.hp, 420) + statRow('Range', d.range, 12) +
    statRow('vs infantry', d.dmgInf * d.acc / d.rof, 15, (d.dmgInf * d.acc / d.rof).toFixed(1)) +
    statRow('vs tanks', d.dmgArm * d.acc / d.rof, 30, (d.dmgArm * d.acc / d.rof).toFixed(1)) +
    statRow('Speed', d.speed, 1.6) +
    `<div class="gw"><span class="g">✔ Good vs: ${d.good}</span><br><span class="w">✘ Weak vs: ${d.weak}</span></div></details>`;
}

function tileBlocked(type, x, y) {
  const row = G.level.map[y];
  if (!row || x < 0 || x >= row.length) return 'Off the map.';
  const t = TERRAIN[row[x]];
  if (t.garrison) {
    if (UNITS[type].vehicle || type === 'mortar') return `${UNITS[type].name} cannot enter a building.`;
    return null;
  }
  const cost = UNITS[type].vehicle ? t.veh : t.inf;
  if (!isFinite(cost)) return `${UNITS[type].name} cannot cross ${t.name.toLowerCase()}.`;
  return null;
}
function addWaypoint(u, x, y) {
  const err = tileBlocked(u.type, x, y);
  if (err) return toast(err);
  u.route = u.route || [];
  if (u.route.length >= 12) return toast('Route is full (12 points).');
  const pt = [x + 0.5, y + 0.5];
  const last = u.route[u.route.length - 1] || [u.x, u.y];
  if (Math.hypot(last[0] - pt[0], last[1] - pt[1]) < 0.4) return;
  u.route.push(pt);
  refreshPlacement();
}
function walkedPreview(map, u) {
  const vehicle = !!(UNITS[u.type] && UNITS[u.type].vehicle);
  const opts = { allowGarrison: !vehicle && u.type !== 'mortar' };
  const pts = [[u.x, u.y]];
  let x = u.x, y = u.y;
  for (const wp of u.route || []) {
    const path = SIM.findPath(map, vehicle, x, y, wp[0], wp[1], opts);
    if (path) for (const p of path) pts.push(p);
    else pts.push(wp);
    x = wp[0]; y = wp[1];
  }
  return pts;
}

function refreshPlacement() {
  const P = G.place, lv = G.level;
  // palette state
  document.querySelectorAll('#palette .card').forEach(b => {
    const k = b.dataset.card;
    b.classList.toggle('sel', P.card === k);
    if (UNITS[k]) b.disabled = spent() + UNITS[k].cost > purse(lv);
    else { const left = abilityLeft(k); b.querySelector('.cnt').textContent = '×' + left; b.disabled = left <= 0; }
  });
  $('budget').textContent = `💰 ${purse(lv) - spent()} / ${purse(lv)}`;
  $('btnStart').disabled = P.units.length === 0;
  // meshes for player units
  const keep = new Set();
  for (const u of P.units) {
    let g = G.meshes.get('p' + u.uid);
    if (!g || g.userData.type !== u.type) { g = view.makeUnit(u.type, 'player'); G.meshes.set('p' + u.uid, g); }
    keep.add('p' + u.uid);
    placeMesh(g, u.x, u.y, isBuilding(u.x, u.y));
    view.selectionRing(g, P.sel === u.uid);
  }
  // visible enemies (fog of war)
  const vis = SIM.placementVisible(lv, P.seed, P.recons);
  P.visibleEnemies = vis.visible;
  vis.visible.forEach((e, i) => {
    const key = 'e' + Math.round(e.x * 10) + '_' + Math.round(e.y * 10);
    let g = G.meshes.get(key);
    if (!g) { g = view.makeUnit(e.type, 'enemy'); G.meshes.set(key, g); g.rotation.y = Math.PI; }
    keep.add(key);
    placeMesh(g, e.x, e.y, isBuilding(e.x, e.y));
  });
  for (const [k, g] of G.meshes) if (!keep.has(k)) { view.unitLayer.remove(g); G.meshes.delete(k); }
  // overlays: zone/deploy + strike & recon markers + order arrows
  view.setOverlays(lv, true);
  view.clearRoutes();
  const map = SIM.makeMap(lv);
  for (const u of P.units) {
    if (!u.route || !u.route.length) continue;
    const pts = walkedPreview(map, u);
    view.pathLine(pts, P.sel === u.uid ? 0xfff1a8 : 0x7ec8ff, view.routes);
    for (const p of u.route) view.waypointDot(p[0], p[1], P.sel === u.uid ? 0xffd23a : 0x9ad0ff);
  }
  P.strikes.forEach((s, i) => view.marker(s.x, s.y, P.sel === 'strike' + i ? 0xffd23a : 0xff5a3a, `✈ ${s.time}s`));
  P.recons.forEach(r => { const m = view.marker(r.x, r.y, 0x6ac8ff, null); m.scale.set(5.5 / 2, 1, 5.5 / 2); });
  const selU = P.units.find(u => u.uid === P.sel);
  if (selU && (!selU.route || !selU.route.length) && selU.order !== 'hold' && selU.order !== 'ambush') {
    const pts = orderPreview(selU); if (pts) view.pathLine(pts, 0xffd23a);
  }
  // intel
  const hidden = vis.total - vis.visible.length;
  $('intelBox').innerHTML = `<span class="intel-full"><b>Intel:</b> ${lv.intel}<br></span><b>Spotted:</b> ${vis.visible.length} enemy unit${vis.visible.length === 1 ? '' : 's'}` +
    (hidden > 0 ? ` · ${hidden} more hidden or not yet arrived.` : '.') + (abilityLeft('recon') > 0 ? ' Use the 🔭 Recon Plane to scout.' : '');
  renderPanel();
}

function orderPreview(u) {
  const lv = G.level;
  const z = lv.zone, zc = [(z[0] + z[2] + 1) / 2, (z[1] + z[3] + 1) / 2];
  const goal = lv.mode === 'conquer' ? zc : (lv.enemyFrom || [lv.w - 2, lv.h / 2]);
  const pts = [[u.x, u.y]];
  if (u.order === 'left' || u.order === 'right') pts.push(flankPoint(u));
  pts.push(lv.mode === 'conquer' ? goal : [Math.min(lv.w - 1, u.x + 6), pts[pts.length - 1][1]]);
  return pts;
}
function flankPoint(u) {
  const lv = G.level;
  const z = lv.zone; const gx = lv.mode === 'conquer' ? (z[0] + z[2] + 1) / 2 : lv.w * 0.7;
  const mx = u.x + (gx - u.x) * 0.55;
  return [mx, u.order === 'left' ? 1.5 : lv.h - 1.5];
}

function isBuilding(x, y) { return G.level.map[Math.floor(y)][Math.floor(x)] === 'B'; }
function placeMesh(g, x, y, garrison) {
  let h = view.surface(G.level, x, y);
  if (garrison) h += BUILDING_H - 0.02;
  g.position.set(x, h, y);
  g.scale.setScalar(garrison ? 0.85 : (g.userData.type === 'sniper' ? 1.05 : 0.95));
}

function wireUnitActions(selU) {
  panelQuery('[data-order]').forEach(b => b.onclick = () => { selU.order = b.dataset.order; G.place.phoneMore = false; refreshPlacement(); if (G.tut) tutEvent('order'); });
  const route = $('pRoute');
  if (route) route.onclick = () => { G.place.routeMode = !G.place.routeMode; G.place.phoneMore = false; if (G.place.routeMode && !phoneLayout()) toast('Tap the map to lay waypoints. Drag to move the camera.'); refreshPlacement(); if (G.tut) tutEvent('route'); };
  const undo = $('pUndo'); if (undo) undo.onclick = () => { if (selU.route) selU.route.pop(); refreshPlacement(); };
  const clear = $('pClearRoute'); if (clear) clear.onclick = () => { selU.route = []; refreshPlacement(); };
  const remove = $('pRemove'); if (remove) remove.onclick = () => { G.place.units = G.place.units.filter(u => u !== selU); G.place.sel = null; G.place.routeMode = false; refreshPlacement(); };
}
function panelQuery(sel) { return [...$('panel').querySelectorAll(sel)]; }
function orderButtons(selU) {
  return Object.entries(ORDERS).map(([k, o]) => `<button class="ghost ${selU.order === k ? 'sel' : ''}" data-order="${k}" title="${o.desc}">${o.name}</button>`).join('');
}
function renderPhonePanel(P, selU) {
  const panel = $('panel');
  panel.classList.add('phone-bar');
  if (P.phoneMore) panel.classList.add('phone-open');
  if (P.card && UNITS[P.card]) {
    const d = UNITS[P.card];
    panel.innerHTML = `<div class="phone-line"><span class="phone-title">${d.icon} ${d.name} · tap the green zone or a house</span><button type="button" class="ghost" id="pInfo">${P.phoneMore ? 'Hide' : 'Info'}</button><button type="button" class="ghost" id="pClose">✕</button></div><div class="phone-more ${P.phoneMore ? '' : 'hidden'}">${d.desc}${unitStatsHtml(P.card)}</div>`;
    $('pInfo').onclick = () => { P.phoneMore = !P.phoneMore; renderPanel(); };
  } else if (P.card) {
    const a = ABILITIES[P.card];
    panel.innerHTML = `<div class="phone-line"><span class="phone-title">${a.icon} ${a.name} · tap the map</span><button type="button" class="ghost" id="pInfo">${P.phoneMore ? 'Hide' : 'Info'}</button><button type="button" class="ghost" id="pClose">✕</button></div><div class="phone-more ${P.phoneMore ? '' : 'hidden'}">${a.desc}</div>`;
    $('pInfo').onclick = () => { P.phoneMore = !P.phoneMore; renderPanel(); };
  } else if (selU && P.routeMode) {
    const n = (selU.route && selU.route.length) || 0;
    panel.innerHTML = `<div class="phone-line"><span class="phone-title">Drawing route · ${n} · tap tiles, drag moves the camera</span><button type="button" class="ghost" id="pUndo">Undo</button><button type="button" class="ghost" id="pClearRoute">Clear</button><button type="button" class="ghost sel" id="pRoute">Done</button></div>`;
    wireUnitActions(selU);
  } else if (selU) {
    const d = UNITS[selU.type];
    panel.innerHTML = `<div class="phone-line"><span class="phone-title">${d.icon} ${d.name} · ${ORDERS[selU.order].name}</span><button type="button" class="ghost" id="pMore">${P.phoneMore ? 'Hide' : 'Orders'}</button><button type="button" class="ghost" id="pClose">✕</button></div><div class="phone-more ${P.phoneMore ? '' : 'hidden'}"><div class="orders">${orderButtons(selU)}</div><div class="orders"><button type="button" class="ghost" id="pRoute">Draw route</button><button type="button" class="ghost" id="pUndo">Undo</button><button type="button" class="ghost" id="pClearRoute">Clear route</button><button type="button" class="ghost" id="pRemove">Remove (+${d.cost})</button></div>${unitStatsHtml(selU.type)}</div>`;
    $('pMore').onclick = () => { P.phoneMore = !P.phoneMore; renderPanel(); };
    wireUnitActions(selU);
  } else if (typeof P.sel === 'string' && P.sel.startsWith('strike')) {
    const i = +P.sel.slice(6), s = P.strikes[i];
    panel.innerHTML = `<div class="phone-line"><span class="phone-title">✈️ Air strike · ${s.time}s</span><button type="button" class="ghost" id="pMore">${P.phoneMore ? 'Hide' : 'Time'}</button><button type="button" class="ghost" id="pClose">✕</button></div><div class="phone-more ${P.phoneMore ? '' : 'hidden'}"><div class="orders">${AIR_TIMES.map(t => `<button class="ghost ${s.time === t ? 'sel' : ''}" data-time="${t}">${t}s</button>`).join('')}</div><button type="button" class="ghost" id="pRemove">Cancel strike</button></div>`;
    $('pMore').onclick = () => { P.phoneMore = !P.phoneMore; renderPanel(); };
    panelQuery('[data-time]').forEach(b => b.onclick = () => { s.time = +b.dataset.time; P.phoneMore = false; refreshPlacement(); });
    $('pRemove').onclick = () => { P.strikes.splice(i, 1); P.sel = null; refreshPlacement(); };
  }
  panel.classList.remove('hidden');
  const c = $('pClose'); if (c) c.onclick = () => { P.card = null; P.sel = null; P.routeMode = false; P.phoneMore = false; refreshPlacement(); };
  syncHudInsets();
}
function renderPanel() {
  const P = G.place, panel = $('panel');
  panel.classList.remove('phone-bar', 'phone-open');
  const selU = P.units.find(u => u.uid === P.sel);
  if (phoneLayout() && (P.card || selU || (typeof P.sel === 'string' && P.sel.startsWith('strike')))) {
    renderPhonePanel(P, selU);
    return;
  }
  if (P.card && UNITS[P.card]) {
    const d = UNITS[P.card];
    panel.innerHTML = `<button class="ghost panel-close" id="pClose">✕</button><h3>${d.icon} ${d.name} · ${d.cost}</h3>
      <div class="desc">👉 Tap a tile in the green zone to place. Tap a <b>house</b> to put infantry inside.</div><div class="desc">${d.desc}</div>${unitStatsHtml(P.card)}`;
  } else if (P.card) {
    const a = ABILITIES[P.card];
    panel.innerHTML = `<button class="ghost panel-close" id="pClose">✕</button><h3>${a.icon} ${a.name}</h3><div class="desc">${a.desc}</div><div class="desc">👉 Tap anywhere on the map to mark the target.</div>`;
  } else if (selU) {
    const d = UNITS[selU.type];
    const t = TERRAIN[G.level.map[Math.floor(selU.y)][Math.floor(selU.x)]];
    panel.innerHTML = `<button class="ghost panel-close" id="pClose">✕</button><h3>${d.icon} ${d.name}</h3>
      <div class="desc">On: <b>${t.name}</b>${t.garrison ? ' (inside — strong cover, +1 range)' : t.cover > 0 ? ` (cover ${Math.round(t.cover * 100)}%)` : t.h ? ` (height +${t.h})` : ' (no cover)'}</div>
      <div><b>Order:</b></div><div class="orders">${Object.entries(ORDERS).map(([k, o]) => `<button class="ghost ${selU.order === k ? 'sel' : ''}" data-order="${k}" title="${o.desc}">${o.name}</button>`).join('')}</div>
      <div class="desc">${ORDERS[selU.order].desc}</div>
      <div><b>Route:</b> ${(selU.route && selU.route.length) || 0} waypoint${selU.route && selU.route.length === 1 ? '' : 's'}</div>
      <div class="orders">
        <button class="ghost ${P.routeMode ? 'sel' : ''}" id="pRoute">${P.routeMode ? 'Drawing…' : 'Draw route'}</button>
        <button class="ghost" id="pUndo">Undo</button>
        <button class="ghost" id="pClearRoute">Clear route</button>
      </div>
      <div class="desc">${P.routeMode ? 'Tap tiles to add waypoints. Drag still moves the camera. The line follows ground this unit can walk. Forest, rocks and hills slow it; water, mountains and (for tanks) rocks are blocked.' : 'No route: the order above is automatic. Tap an empty tile to move this unit (that clears its route).'}</div>
      ${unitStatsHtml(selU.type)}
      <button class="ghost" id="pRemove">🗑 Remove (+${d.cost})</button>`;
    wireUnitActions(selU);
  } else if (typeof P.sel === 'string' && P.sel.startsWith('strike')) {
    const i = +P.sel.slice(6), s = P.strikes[i];
    panel.innerHTML = `<button class="ghost panel-close" id="pClose">✕</button><h3>✈️ Air Strike</h3><div class="desc">${ABILITIES.air.desc}</div>
      <div><b>Arrives after:</b></div><div class="orders">${AIR_TIMES.map(t => `<button class="ghost ${s.time === t ? 'sel' : ''}" data-time="${t}">${t}s</button>`).join('')}</div>
      <button class="ghost" id="pRemove">🗑 Cancel strike</button>`;
    panel.querySelectorAll('[data-time]').forEach(b => b.onclick = () => { s.time = +b.dataset.time; refreshPlacement(); });
    $('pRemove').onclick = () => { P.strikes.splice(i, 1); P.sel = null; refreshPlacement(); };
  } else { panel.classList.add('hidden'); syncHudInsets(); return; }
  panel.classList.remove('hidden');
  const c = $('pClose'); if (c) c.onclick = () => { P.card = null; P.sel = null; P.routeMode = false; refreshPlacement(); };
  syncHudInsets();
}

$('intelBox').onclick = () => $('intelBox').classList.toggle('open');
$('btnClear').onclick = () => { if (!G.place) return; G.place.units = []; G.place.strikes = []; G.place.sel = null; refreshPlacement(); };
$('btnStart').onclick = () => startBattle();
$('btnMenu').onclick = () => { if (G.mode === 'battle' && !confirm('Leave this battle?')) return; $('tutorial').classList.add('hidden'); G.tut = null; showMenu(); };

// ---------- battle ----------
function startBattle() {
  const P = G.place, lv = G.level;
  if (!P.units.length) return;
  $('tutorial').classList.add('hidden'); if (G.tut) { G.tut = null; progress.tutorialDone = true; saveProgress(); }
  const setup = {
    units: P.units.map(u => ({
      type: u.type, x: u.x, y: u.y,
      order: u.order === 'left' || u.order === 'right' ? 'advance' : u.order,
      waypoint: (u.route && u.route.length) ? null : ((u.order === 'left' || u.order === 'right') ? flankPoint(u) : null),
      route: u.route && u.route.length ? u.route.map(p => [p[0], p[1]]) : null,
    })),
    strikes: P.strikes.map(s => ({ ...s })),
  };
  G.lastSetups[lv.id] = { units: P.units.map(u => ({ ...u, route: u.route ? u.route.map(p => [...p]) : [] })), strikes: P.strikes.map(s => ({ ...s })) };
  const st = SIM.createBattle(lv, setup, P.seed);
  // apply flank waypoints
  st.units.filter(u => u.side === 'player').forEach((u, i) => { if (setup.units[i].waypoint) u.waypoint = setup.units[i].waypoint; });
  G.battle = st; G.mode = 'battle';
  P.card = null; P.sel = null;
  $('panel').classList.add('hidden'); $('palette').classList.add('hidden'); $('actions').classList.add('hidden');
  $('battleBar').classList.remove('hidden'); $('timer').classList.remove('hidden'); $('captureWrap').classList.remove('hidden'); $('budget').classList.add('hidden');
  $('intelBox').classList.add('open');
  $('intelBox').innerHTML = `<b>Battle.</b> Tap your men, then Retreat, Regroup, Advance or Hide. Draw a route or throw smoke. The fight pauses while you command.`;
  $('orderBar').classList.remove('hidden');
  G.battleSel = new Set();
  G.addSel = false;
  G.routeMode = false;
  G.pickMode = null;
  G.resumeSpeed = G.speed || 1;
  updateOrderBar();
  view.setOverlays(lv, false);
  view.clearRoutes();
  for (const g of G.meshes.values()) view.unitLayer.remove(g);
  G.meshes.clear();
  for (const u of st.units) {
    const g = view.makeUnit(u.type, u.side); G.meshes.set(u.id, g);
    placeMesh(g, u.x, u.y, u.garrison); g.rotation.y = -u.facing;
  }
  setSpeed(params.has('speed') ? +params.get('speed') : 1);
}

function setSpeed(s) {
  G.speed = s;
  document.querySelectorAll('#battleBar [data-speed]').forEach(b => b.classList.toggle('sel', +b.dataset.speed === s));
}
function playerUnits(st = G.battle) {
  return st ? st.units.filter(u => u.alive && u.side === 'player' && u.delay <= 0) : [];
}
function updateOrderBar() {
  const bar = $('orderBar');
  if (G.mode !== 'battle' || !G.battle) { bar.classList.add('hidden'); syncHudInsets(); return; }
  bar.classList.remove('hidden');
  const sel = playerUnits().filter(u => G.battleSel.has(u.id));
  const names = sel.slice(0, 3).map(u => `${UNITS[u.type].name.split(' ')[0]} ${orderLabel(u)}`).join(', ');
  let hint = sel.length ? `${sel.length} selected` + (names ? ` · ${names}` : '') : 'Tap your men';
  if (G.routeMode) hint = 'Tap tiles to add waypoints';
  else if (G.pickMode === 'regroup') hint = 'Tap where they should gather';
  else if (G.pickMode === 'smoke') hint = 'Tap where smoke should land';
  $('selInfo').textContent = hint;
  $('btnSmoke').textContent = `Smoke ×${G.battle.smokeCharges}`;
  $('btnSmoke').disabled = G.battle.smokeCharges <= 0;
  $('btnRoute').classList.toggle('sel', !!G.routeMode);
  $('btnAddSel').classList.toggle('sel', !!G.addSel);
  $('btnSmoke').classList.toggle('sel', G.pickMode === 'smoke');
  document.querySelectorAll('#orderBar [data-cmd]').forEach(b => {
    const on = sel.length && sel.every(u => u.order === b.dataset.cmd && !u.savedOrder);
    b.classList.toggle('sel', on && b.dataset.cmd !== 'regroup');
    b.disabled = sel.length === 0;
  });
  $('btnRoute').disabled = sel.length === 0;
  $('btnClearRoute').disabled = sel.length === 0;
  syncHudInsets();
}
function orderLabel(u) {
  if (u.savedOrder) return 'BREAK';
  if (u.pinned) return 'PINNED';
  if (u.order === 'hide' && u.hiding) return 'HIDDEN';
  if (u.order === 'retreat') return 'RETREAT';
  if (u.order === 'regroup') return 'REGROUP';
  if (u.order === 'advance') return 'ADVANCE';
  if (u.order === 'ambush') return 'AMBUSH';
  if (u.order === 'hold') return u.route && u.route.length ? 'ROUTE' : 'HOLD';
  if (u.order === 'left' || u.order === 'right') return 'FLANK';
  return (u.order || 'HOLD').toUpperCase();
}
function orderColor(u) {
  if (u.savedOrder) return 0xff5a4a;
  if (u.pinned) return 0xffd23a;
  if (u.order === 'hide') return 0x8fd18f;
  if (u.order === 'retreat') return 0xff8a5a;
  if (u.order === 'regroup') return 0x7ec8ff;
  if (u.order === 'advance') return 0xffb347;
  return 0xf4f1e8;
}
function selectBattle(ids, add) {
  const was = G.battleSel.size;
  if (!add) G.battleSel = new Set();
  for (const id of ids) {
    if (add && G.battleSel.has(id)) G.battleSel.delete(id);
    else G.battleSel.add(id);
  }
  if (was === 0 && G.battleSel.size && G.speed > 0) {
    G.resumeSpeed = G.speed;
    setSpeed(0);
    toast('Paused while you give orders. Press Resume or a speed.');
  }
  updateOrderBar();
}
function selectedUnits() {
  return playerUnits().filter(u => G.battleSel.has(u.id));
}
function commandSelected(order, point) {
  for (const u of selectedUnits()) SIM.commandUnit(G.battle, u, order, point || null);
  G.routeMode = false;
  updateOrderBar();
}
function battleTap(x, y) {
  const st = G.battle;
  if (!st || st.result) return;
  const hit = playerUnits(st).filter(u => Math.hypot(u.x - (x + 0.5), u.y - (y + 0.5)) < 0.9);
  if (G.routeMode && G.battleSel.size && !hit.length) {
    let added = 0;
    for (const u of selectedUnits()) {
      const err = tileBlocked(u.type, x, y);
      if (err) { toast(err); continue; }
      u.route = u.route || [];
      if (u.route.length >= 12) { toast('Route is full (12 points).'); continue; }
      const pt = [x + 0.5, y + 0.5];
      const last = u.route[u.route.length - 1] || [u.x, u.y];
      if (Math.hypot(last[0] - pt[0], last[1] - pt[1]) < 0.4) continue;
      u.route.push(pt);
      u.path = null; u.pathGoal = null;
      added++;
    }
    if (added) updateOrderBar();
    return;
  }
  if (G.pickMode === 'smoke') {
    G.pickMode = null;
    if (SIM.dropSmoke(st, x + 0.5, y + 0.5)) toast('Smoke grenade. It hides whoever it covers for 14 seconds.');
    else toast('No smoke grenades left.');
    updateOrderBar();
    return;
  }
  if (G.pickMode === 'regroup' && G.battleSel.size && !hit.length) {
    commandSelected('regroup', [x + 0.5, y + 0.5]);
    G.pickMode = null;
    toast('Regrouping on that point.');
    updateOrderBar();
    return;
  }
  if (hit.length) { selectBattle(hit.map(u => u.id), G.addSel); return; }
  G.battleSel.clear();
  G.routeMode = false;
  G.pickMode = null;
  updateOrderBar();
}
document.querySelectorAll('#orderBar [data-cmd]').forEach(b => b.onclick = () => {
  if (G.mode !== 'battle' || !G.battleSel.size) return toast('Select your own units first.');
  const order = b.dataset.cmd;
  G.pickMode = null;
  if (order === 'regroup') {
    commandSelected('regroup', null);
    G.pickMode = 'regroup';
    toast('Gathering in the middle. Tap the map to choose another point.');
    updateOrderBar();
    return;
  }
  commandSelected(order, null);
  toast(BATTLE_ORDERS[order].name + ' — ' + BATTLE_ORDERS[order].desc);
});
$('btnSmoke').onclick = () => {
  if (G.mode !== 'battle') return;
  if (G.battle.smokeCharges <= 0) return toast('No smoke grenades left.');
  G.pickMode = G.pickMode === 'smoke' ? null : 'smoke';
  G.routeMode = false;
  toast(G.pickMode ? 'Tap the map to throw smoke.' : 'Smoke cancelled.');
  updateOrderBar();
};
$('btnRoute').onclick = () => {
  if (!G.battleSel.size) return toast('Select your own units first.');
  G.routeMode = !G.routeMode;
  G.pickMode = null;
  if (G.routeMode) toast('Tap tiles to lay waypoints. Drag still moves the camera.');
  updateOrderBar();
};
$('btnClearRoute').onclick = () => {
  for (const u of selectedUnits()) SIM.setUnitRoute(u, null);
  G.routeMode = false;
  updateOrderBar();
};
$('btnAddSel').onclick = () => { G.addSel = !G.addSel; updateOrderBar(); };
$('btnAllSel').onclick = () => { if (G.mode !== 'battle') return; selectBattle(playerUnits().map(u => u.id), false); };
$('btnResume').onclick = () => {
  G.battleSel.clear();
  G.routeMode = false;
  G.pickMode = null;
  if (G.speed === 0) setSpeed(G.resumeSpeed || 1);
  updateOrderBar();
};
document.querySelectorAll('#battleBar [data-speed]').forEach(b => b.onclick = () => setSpeed(+b.dataset.speed));
$('btnAbort').onclick = () => { if (confirm('Restart this level? Your placement is kept.')) startPlacement(G.level, true); };

function unitWorld(u) {
  let h = view.surface(G.level, u.x, u.y); if (u.garrison) h += BUILDING_H;
  return [u.x, h, u.y];
}

function battleFrame(dt) {
  const st = G.battle; if (!st) return;
  const sdt = dt * G.speed;
  if (!st.result) SIM.advance(st, sdt);
  const byId = new Map(st.units.map(u => [u.id, u]));
  for (const ev of st.events) {
    if (ev.type === 'shot') {
      const shooter = byId.get(ev.from);
      const seenShooter = shooter && (shooter.side === 'player' || st.spotted.player.has(shooter.id));
      const target = ev.to ? byId.get(ev.to) : null;
      const [sx, sy, sz] = shooter ? unitWorld(shooter) : [ev.x0, 0.5, ev.y0];
      const ty = target ? unitWorld(target)[1] : view.surface(G.level, ev.x1, ev.y1);
      if (ev.kind === 'mortar') view.shell(sx, sy + 0.4, sz, ev.x1, ty, ev.y1, ev.delay / Math.max(1, G.speed));
      else if (seenShooter || (target && target.side === 'player')) view.tracer(sx, sy + 0.45, sz, ev.x1, ty + 0.35, ev.y1, ev.kind);
      const g = G.meshes.get(ev.from); if (g && g.userData.turret && target) g.userData.turret.rotation.y = 0;
    } else if (ev.type === 'explosion') {
      view.explosion(ev.x, view.surface(G.level, ev.x, ev.y), ev.y, ev.r, ev.kind === 'bomb');
    } else if (ev.type === 'death') {
      const g = G.meshes.get(ev.id); if (g) view.killUnit(g);
    } else if (ev.type === 'plane') {
      view.plane(ev.x, ev.y, ev.side === 'enemy');
      if (ev.side === 'enemy') toast('⚠ Enemy artillery barrage incoming!');
    } else if (ev.type === 'smoke') {
      updateOrderBar();
    } else if (ev.type === 'break' && ev.side === 'player') {
      toast('A unit is breaking under fire and falling back!');
    } else if (ev.type === 'end') {
      setTimeout(() => showResult(ev.result), 1200);
    }
  }
  st.events.length = 0;
  for (const u of st.units) {
    const g = G.meshes.get(u.id); if (!g) continue;
    if (g.userData.dead) {
      g.visible = u.side === 'player' || g.userData.wasSeen;
      view.setBadge(g, '');
      if (!view.updateDead(g, sdt)) { view.unitLayer.remove(g); G.meshes.delete(u.id); }
      continue;
    }
    const seen = u.side === 'player' || st.spotted.player.has(u.id);
    g.userData.wasSeen = seen;
    g.visible = seen && u.delay <= 0;
    const [x, y, z] = unitWorld(u);
    const k = Math.min(1, dt * 12);
    g.position.x += (x - g.position.x) * k; g.position.y += (y - g.position.y) * k; g.position.z += (z - g.position.z) * k;
    g.scale.setScalar(u.garrison ? 0.85 : 0.95);
    view.animateUnit(g, u.moving && G.speed > 0, sdt, u.facing);
    view.setHealth(g, u.hp / u.maxHp);
    if (u.side === 'player') {
      view.selectionRing(g, G.battleSel && G.battleSel.has(u.id));
      view.setBadge(g, orderLabel(u), orderColor(u));
    }
  }
  if (G.mode === 'battle') {
    view.clearRoutes();
    const map = st.map;
    for (const u of st.units) {
      if (u.side !== 'player' || !u.alive || !u.route || !u.route.length) continue;
      view.pathLine(walkedPreview(map, u), G.battleSel.has(u.id) ? 0xfff1a8 : 0x7ec8ff, view.routes);
      for (const p of u.route) view.waypointDot(p[0], p[1], 0xffd23a);
    }
    for (const s of st.smokes) if (st.t <= s.until) view.groundDisc(s.x, s.y, s.r, 0xe7ebef, 0.5);
    st._puff = (st._puff || 0) - dt;
    if (st._puff <= 0) {
      st._puff = 0.55;
      for (const s of st.smokes) if (st.t <= s.until) {
        view.smoke(s.x + (Math.random() - 0.5) * s.r, view.surface(G.level, s.x, s.y) + 0.35, s.y + (Math.random() - 0.5) * s.r);
      }
    }
  }
  // HUD
  const lv = G.level;
  const left = Math.max(0, lv.timeLimit - st.t);
  $('timer').textContent = `⏱ ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  const pa = st.units.filter(u => u.alive && u.side === 'player').length;
  const ea = st.units.filter(u => u.alive && u.side === 'enemy');
  const eSeen = ea.filter(u => st.spotted.player.has(u.id)).length;
  $('forces').textContent = `🔵 You: ${pa}   🔴 Enemy seen: ${eSeen}`;
  const attackerIsPlayer = st.attacker === 'player';
  $('captureLabel').textContent = attackerIsPlayer ? `Capturing objective: ${Math.round(st.capture * 100)}%` : `Enemy capture progress: ${Math.round(st.capture * 100)}%`;
  $('captureBar').firstElementChild.style.width = (st.capture * 100) + '%';
  $('captureBar').firstElementChild.style.background = attackerIsPlayer ? '#46a8ff' : '#ff5a4a';
  view.setFlagColor(st.capture > 0.5 ? (attackerIsPlayer ? 0x46a8ff : 0xff4a3a) : (attackerIsPlayer ? 0xff4a3a : 0x46a8ff));
}

// ---------- results ----------
function showResult(r) {
  if (G.mode !== 'battle') return;
  G.mode = 'result';
  const lv = G.level;
  const story = CITIES[lv.id];
  if (r.won) {
    progress.stars[lv.id] = Math.max(progress.stars[lv.id] || 0, r.stars);
    progress.unlocked = Math.max(progress.unlocked || 1, Math.min(LEVELS.length, lv.id + 1));
    progress.campaign = true;
    saveProgress();
  }
  $('orderBar').classList.add('hidden');
  $('result').classList.remove('hidden');
  $('resTitle').textContent = r.won ? '🏆 Victory' : '💀 Defeat';
  $('resStars').innerHTML = [1, 2, 3].map(i => `<span class="${i <= r.stars ? '' : 'off'}">★</span>`).join('');
  $('resReason').textContent = r.won ? story.debrief : story.loss;
  $('resStats').innerHTML = `${r.reason}<br>Enemy plan was: <b>${r.plan}</b><br>Battle time: ${Math.round(r.time)}s<br>
    Your units lost: ${r.lost} of ${r.playerUnits} · Enemy units destroyed: ${r.kills} of ${r.enemyUnits}<br>
    Force strength left: ${Math.round(r.survived * 100)}% <span style="opacity:.7">(★★★ ≥ 50%, ★★ ≥ 20%)</span>` +
    (r.won && supplyBonus(lv.id + 1) ? `<br>War chest for the next city: +${supplyBonus(lv.id + 1)} supply.` : '');
  $('resNext').classList.toggle('hidden', !r.won);
  $('resNext').textContent = currentCity() ? 'Campaign map' : 'Campaign complete';
  $('resNext').onclick = () => showMenu();
  $('resRetry').onclick = () => startPlacement(lv, true);
  $('resMenu').textContent = 'Map';
  $('resMenu').onclick = () => showMenu();
}

// ---------- tutorial (level 1) ----------
const TUT = [
  { text: '👋 <b>Welcome, commander!</b> Enemy troops are coming from the <b>east</b> (far side). Keep them out of the <b>yellow village zone</b> for 100 seconds.' },
  { text: '🎥 <b>Camera:</b> drag to rotate, right-drag (or two fingers) to move, scroll (or pinch) to zoom.' },
  { text: '🪖 Tap a <b>unit card</b> at the bottom, then tap a tile in the <b>green zone</b>. Tip: tap a <b>house</b> to put infantry inside — strong cover and extra range!', wait: 'placed' },
  { text: '🎯 Tap a placed unit to give it an <b>order</b>: Hold, Advance, Flank or Ambush. Then press <b>Draw route</b> and tap tiles to choose the path it walks. Drag still moves the camera.', wait: 'order', skipBtn: true },
  { text: '🔭 You only see enemies close to your lines. Use the <b>Recon Plane</b> card and tap the far side to scout their plan.', wait: 'recon', skipBtn: true },
  { text: '✅ Press <b>▶ Start battle</b> when ready. During the fight, tap your men to <b>Retreat, Regroup, Advance or Hide</b>. You also get two <b>smoke</b> grenades. Heavy fire can <b>pin</b> a squad or make it <b>break</b> and run.' },
];
function startTutorial() { G.tut = { i: 0 }; showTut(); }
function showTut() {
  const s = TUT[G.tut.i];
  $('tutorial').classList.remove('hidden');
  $('tutText').innerHTML = s.text + `<div style="font-size:11px;opacity:.6;margin-top:4px">Tip ${G.tut.i + 1} of ${TUT.length}</div>`;
  $('tutNext').textContent = G.tut.i === TUT.length - 1 ? 'Got it' : s.wait ? (s.skipBtn ? 'Next' : 'Waiting…') : 'Next';
  $('tutNext').disabled = !!s.wait && !s.skipBtn;
}
function tutEvent(kind) {
  if (!G.tut) return;
  const s = TUT[G.tut.i];
  if (s.wait === kind) { G.tut.i++; if (G.tut.i >= TUT.length) endTut(); else showTut(); }
}
function endTut() { G.tut = null; progress.tutorialDone = true; saveProgress(); $('tutorial').classList.add('hidden'); }
$('tutNext').onclick = () => { if (!G.tut) return; G.tut.i++; if (G.tut.i >= TUT.length) endTut(); else showTut(); };
$('tutSkip').onclick = endTut;

// ---------- input ----------
const canvas = $('view');
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, multi: down && down.id !== e.pointerId }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || down.multi) { down = null; return; }
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const quick = performance.now() - down.t < 600;
  down = null;
  if (moved > 8 || !quick || e.button === 2) return;
  if (G.mode !== 'place' && G.mode !== 'battle') return;
  const t = view.pickTile(e.clientX, e.clientY);
  if (G.mode === 'place') { if (t) tapTile(t.x, t.y); return; }
  const mapPick = G.routeMode || G.pickMode === 'smoke' || G.pickMode === 'regroup';
  if (!mapPick) {
    let best = null, bd = 46;
    for (const u of playerUnits()) {
      let h = view.surface(G.level, u.x, u.y);
      if (u.garrison) h += BUILDING_H;
      const [sx, sy] = view.project(u.x, h + 0.55, u.y);
      const d = Math.hypot(sx - e.clientX, sy - e.clientY);
      if (d < bd) { bd = d; best = u; }
    }
    if (best) { selectBattle([best.id], G.addSel); return; }
  }
  if (t) battleTap(t.x, t.y);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || !G.level || G.mode === 'menu') return;
  const t = view.pickTile(e.clientX, e.clientY);
  if (!t) { $('hoverInfo').textContent = ''; return; }
  const tr = TERRAIN[G.level.map[t.y][t.x]];
  const bits = [tr.name];
  if (tr.garrison) bits.push('infantry can go inside');
  if (tr.cover > 0) bits.push(`cover ${Math.round(tr.cover * 100)}%`);
  if (tr.cover < 0) bits.push('exposed');
  if (tr.h) bits.push(`height +${tr.h} (more range)`);
  if (tr.conceal) bits.push('hides units');
  if (!isFinite(tr.veh) && isFinite(tr.inf)) bits.push('no tanks');
  if (!isFinite(tr.inf) && !tr.garrison) bits.push('impassable');
  $('hoverInfo').textContent = bits.join(' · ');
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keyup', (e) => { if (e.key === 'Shift' && !$('btnAddSel').classList.contains('sel')) G.addSel = false; });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Shift') G.addSel = true;
  if (e.key === 'Escape' && G.place && G.mode === 'place') { G.place.card = null; G.place.sel = null; G.place.routeMode = false; refreshPlacement(); }
  if (e.key === 'Escape' && G.mode === 'battle') { G.battleSel.clear(); G.routeMode = false; G.pickMode = null; updateOrderBar(); }
  if (G.mode === 'battle' && '01248'.includes(e.key)) setSpeed(+e.key);
  if ((e.key === 'Delete' || e.key === 'Backspace') && G.mode === 'place' && typeof G.place.sel === 'number') { G.place.units = G.place.units.filter(u => u.uid !== G.place.sel); G.place.sel = null; refreshPlacement(); }
});

// ---------- loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (G.mode === 'battle' || G.mode === 'result') battleFrame(dt);
  else if (G.mode === 'place') { for (const g of G.meshes.values()) view.animateUnit(g, false, dt, null); }
  // clamp the camera target to the map
  if (G.level) { const t = view.controls.target; t.x = Math.max(0, Math.min(G.level.w, t.x)); t.z = Math.max(0, Math.min(G.level.h, t.z)); }
  view.updateEffects(G.mode === 'battle' ? dt * G.speed : dt);
  view.render();
  requestAnimationFrame(loop);
}

// ---------- test API (used by the headless browser test) ----------
G.api = {
  levels: LEVELS,
  start: (i) => startPlacement(LEVELS[i - 1]),
  tap: (x, y) => tapTile(x, y),
  card: (k) => selectCard(k),
  place: (units, strikes = []) => { G.place.units = units.map(u => ({ ...u, uid: G.place.uid++, route: u.route ? u.route.map(p => [...p]) : (u.route || []) })); G.place.strikes = strikes.map(s => ({ ...s })); refreshPlacement(); },
  focusPlaced: () => { const u = G.place && G.place.units[0]; if (!u) return; G.place.card = null; G.place.sel = u.uid; refreshPlacement(); },
  battle: () => startBattle(),
  speed: (s) => setSpeed(s),
  select: (ids, add = false) => selectBattle(ids, add),
  command: (order, x, y) => {
    if (order === 'regroup' && x == null) { commandSelected('regroup', null); G.pickMode = 'regroup'; }
    else { commandSelected(order, x == null ? null : [x, y]); G.pickMode = null; }
    updateOrderBar();
  },
  setRoute: (points) => {
    const pts = (points || []).map(p => [p[0], p[1]]);
    if (G.mode === 'place') {
      const u = G.place.units.find(v => v.uid === G.place.sel) || G.place.units[0];
      if (u) { u.route = pts.map(p => [...p]); refreshPlacement(); }
    } else for (const u of selectedUnits()) SIM.setUnitRoute(u, pts);
  },
  routeMode: (on) => { G.routeMode = !!on; if (G.place && G.mode === 'place') { G.place.routeMode = !!on; refreshPlacement(); } updateOrderBar(); },
  addWaypoint: (x, y) => { if (G.mode === 'place') { const u = G.place.units.find(v => v.uid === G.place.sel) || G.place.units[0]; if (u) addWaypoint(u, x, y); } else battleTap(x, y); },
  smoke: (x, y) => G.battle && SIM.dropSmoke(G.battle, x, y),
  units: () => (G.battle ? G.battle.units : G.place.units).filter(u => !G.battle || u.side === 'player').map(u => ({ id: u.id || u.uid, type: u.type, x: u.x, y: u.y, order: u.order, route: u.route, garrison: !!u.garrison, hiding: !!u.hiding, pinned: !!u.pinned, broken: !!u.savedOrder, alive: u.alive !== false, hp: u.hp })),
  progress: () => progress,
  tileToScreen: (x, y, lift = 0) => { const v = new (view.camera.position.constructor)(x + 0.5, view.surface(G.level, x + 0.5, y + 0.5) + lift, y + 0.5); v.project(view.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
  view,
};

$('loading').remove();
if (window.ResizeObserver) {
  const ro = new ResizeObserver(() => syncHudInsets());
  ro.observe($('bottom'));
  ro.observe($('panel'));
}
window.addEventListener('resize', syncHudInsets);
showMenu();
if (params.has('level')) startPlacement(LEVELS[+params.get('level') - 1]);
requestAnimationFrame(loop);
