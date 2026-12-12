# Blockfront '44 — WW2 placement strategy (test build)

A small browser game: place blocky WW2 troops, draw the paths they should walk, then command them during the battle.
No build step. It is a static site (plain HTML/JS + a local copy of Three.js), so it can be hosted on GitHub Pages for free.

## Play locally
```
cd ww2-strategy
python3 -m http.server 8765
# open http://localhost:8765
```
(Opening `index.html` straight from disk does not work because browsers block ES modules on `file://`.)

## How it works
1. The campaign map is Fox Company's road from Normandy to the Scheldt. Tap the current city, read the briefing, then deploy. Cleared cities stay open. A war chest of supply (40 per star, up to +200) is added to later cities.
2. Tap a unit card, then tap a tile in the deploy zone. Tap a **house** to put infantry inside (cover 60%, +1 range, +vision).
3. Tap a placed unit to give it an order: **Hold, Advance, Flank L/R, Ambush**. Tap an empty tile to move it.
4. **Draw route**: with a unit selected, press Draw route and tap tiles. The line follows ground that unit can walk (forest and hills are slow, water and mountains are blocked, tanks cannot enter rocks or buildings). Clear or undo a route any time. With no route, the unit uses its order automatically.
5. Abilities: **Recon Plane** reveals hidden enemies around a spot before the battle. **Air Strike** bombs an area at a chosen time and hits everyone there.
6. Press **Start battle**. Tap your own men (Add or All to select several; Shift+tap also adds) and give **Retreat**, **Regroup**, **Advance** or **Hide**. The battle pauses while a unit is selected. You can still draw a route, and you have two **smoke** grenades that block sight for 14 seconds. Heavy fire **pins** infantry (they stop advancing) and can make them **break** and fall back.

The order each unit is following is written above it.

The enemy picks one of 3–4 plans per level at random (for example a frontal assault, a flank through the forest, or an ambush) and spreads its units at random inside each plan, so it is never quite the same.

## Controls
- Desktop: left-drag rotates, right-drag pans, the mouse wheel zooms, click places, selects, or adds a waypoint. Esc deselects, Delete removes the selected unit, and keys 0/1/2/4/8 set the battle speed. Shift+click adds to the selection during a battle.
- Mobile: one finger rotates, two fingers pan and zoom, tap places, selects, or adds a waypoint. Use Add to select more than one unit. A drag does not lay a waypoint.

## The road
1. Sainte-Mère (defend) — hold the village. Includes a tutorial.
2. Hill 112 (conquer) — take the crest.
3. Caen (defend) — hold the square.
4. The Orne (conquer) — cross the river.
5. Falaise (conquer) — break the gap.
6. Antwerp (defend) — hold the docks.
7. Walcheren (conquer) — the causeway finale.

## Code
- `js/data.js`: terrain and unit stats.
- `js/levels.js`: maps, zones, enemy plans.
- `js/sim.js`: the battle simulation (pure JS, runs in Node too).
- `js/render.js`: the Three.js voxel rendering.
- `js/game.js`: UI and game flow.
- `tools/balance.mjs`: runs many headless battles per level (`node tools/balance.mjs [level] [runs]`).
- `tools/browser-test.mjs`: headless Chrome smoke test with screenshots (needs `playwright-core`).
