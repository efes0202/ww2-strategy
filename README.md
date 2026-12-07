# Blockfront '44 — WW2 placement strategy (test build)

A small browser game: place blocky WW2 troops **before** the battle, then watch the fight play out on its own.
No build step. It is a static site (plain HTML/JS + a local copy of Three.js), so it can be hosted on GitHub Pages for free.

## Play locally
```
cd ww2-strategy
python3 -m http.server 8765
# open http://localhost:8765
```
(Opening `index.html` straight from disk does not work because browsers block ES modules on `file://`.)

## How it works
1. Pick a level. You see the map, the **green deploy zone** and the **yellow objective**.
2. Tap a unit card, then tap a tile in the deploy zone. Tap a **house** to put infantry inside (cover 60%, +1 range, +vision).
3. Tap a placed unit to give it an order: **Hold, Advance, Flank L/R, Ambush**. Tap an empty tile to move it.
4. Abilities: **Recon Plane** reveals hidden enemies around a spot before the battle. **Air Strike** bombs an area at a chosen time and hits everyone there.
5. Press **Start battle**. From then on you only watch (pause, 1×, 2×, 4×, 8×).

The enemy picks one of 3–4 plans per level at random (for example a frontal assault, a flank through the forest, or an ambush) and spreads its units at random inside each plan, so it is never quite the same.

## Controls
- Desktop: left-drag rotates, right-drag pans, the mouse wheel zooms, click places or selects. Esc deselects, Delete removes the selected unit, and keys 0/1/2/4/8 set the battle speed.
- Mobile: one finger rotates, two fingers pan and zoom, tap places or selects.

## Levels
1. Hold the Village (defend). Field, forest, a village with houses and sandbags. Includes a tutorial.
2. Take Hill 112 (conquer). Hills, a hilltop, rocky peaks, a forest approach.
3. Hold the Square (defend). A dense city: snipers and MGs in buildings against tanks.
4. River Crossing (conquer). A river with two bridges and a slow, exposed ford, and a town on the far bank.

## Code
- `js/data.js`: terrain and unit stats.
- `js/levels.js`: maps, zones, enemy plans.
- `js/sim.js`: the battle simulation (pure JS, runs in Node too).
- `js/render.js`: the Three.js voxel rendering.
- `js/game.js`: UI and game flow.
- `tools/balance.mjs`: runs many headless battles per level (`node tools/balance.mjs [level] [runs]`).
- `tools/browser-test.mjs`: headless Chrome smoke test with screenshots (needs `playwright-core`).
