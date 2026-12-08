// Terrain and unit definitions. Pure data, no DOM, so the simulation also runs in Node.

// h = height level (range/vision bonus), cover = fraction of hits avoided,
// inf/veh = movement cost multiplier (Infinity = blocked), conceal = hides units that hold fire.
export const TERRAIN = {
  '.': { name: 'Open field', h: 0, cover: 0,    inf: 1.0, veh: 1.0, color: 0x7fb24a },
  'r': { name: 'Road',       h: 0, cover: 0,    inf: 0.8, veh: 0.6, color: 0xc9b38a },
  'F': { name: 'Forest',     h: 0, cover: 0.35, inf: 1.4, veh: 2.4, conceal: true, losCost: 1, color: 0x4f7f31 },
  'R': { name: 'Rocks',      h: 0, cover: 0.45, inf: 1.7, veh: Infinity, color: 0x9a9a96 },
  'S': { name: 'Sandbags',   h: 0, cover: 0.5,  inf: 1.2, veh: 1.6, color: 0xb59a64 },
  'H': { name: 'Hill',       h: 1, cover: 0.1,  inf: 1.5, veh: 1.8, color: 0x93b957 },
  'T': { name: 'Hilltop',    h: 2, cover: 0.15, inf: 1.8, veh: 2.2, color: 0xa3b866 },
  'M': { name: 'Mountain',   h: 3, cover: 0.3,  inf: 2.6, veh: Infinity, color: 0x8a7d66 },
  'B': { name: 'Building',   h: 0, cover: 0.6,  inf: Infinity, veh: Infinity, garrison: true, blocksLos: true, conceal: true, color: 0xd7c7a3 },
  'X': { name: 'Rubble',     h: 0, cover: 0.4,  inf: 1.6, veh: 2.0, color: 0x8f857a },
  'W': { name: 'River',      h: 0, cover: 0,    inf: Infinity, veh: Infinity, water: true, color: 0x3d7fc1 },
  'f': { name: 'Ford (shallow)', h: 0, cover: -0.15, inf: 2.6, veh: 3.0, water: true, color: 0x6fa6d6 },
  '=': { name: 'Bridge',     h: 0, cover: 0,    inf: 0.8, veh: 0.7, color: 0x8b5a2b },
};

export const UNITS = {
  rifle: {
    name: 'Rifle Squad', icon: '🪖', cost: 100, hp: 100, men: 4, range: 5, vision: 7,
    dmgInf: 9, dmgArm: 1, rof: 1.1, acc: 0.55, speed: 1.3,
    good: 'Infantry, holding cover', weak: 'Tanks, MGs, mortars',
    desc: 'Cheap all-rounder. Strong when placed in a building, forest or behind rocks.',
  },
  mg: {
    name: 'Machine Gun', icon: '🔫', cost: 150, hp: 75, men: 2, range: 6, vision: 7,
    dmgInf: 5, dmgArm: 0.3, rof: 0.3, acc: 0.42, speed: 1.0, suppress: 0.14,
    good: 'Infantry in the open (pins them down)', weak: 'Tanks, snipers, mortars',
    desc: 'Pins enemy infantry: suppressed units shoot worse and move slower. Best covering a road or field.',
  },
  sniper: {
    name: 'Sniper', icon: '🎯', cost: 150, hp: 35, men: 1, range: 9, vision: 10,
    dmgInf: 42, dmgArm: 0, rof: 3.2, acc: 0.85, speed: 1.2, pierce: 0.5, stealth: true,
    good: 'Long range, picks off infantry, hard to spot', weak: 'Tanks, mortars, close assault',
    desc: 'Very long range and hard to see. Put it in a building or on a hill for extra range.',
  },
  at: {
    name: 'Bazooka Team', icon: '🚀', cost: 150, hp: 60, men: 2, range: 4.5, vision: 7,
    dmgInf: 6, dmgArm: 140, rof: 3.4, acc: 0.65, speed: 1.2, prefersArmor: true,
    good: 'Tanks (big damage)', weak: 'Infantry, short range',
    desc: 'Tank killer. Hide it near a road where tanks must pass.',
  },
  tank: {
    name: 'Tank', icon: '🛡️', cost: 350, hp: 400, armored: true, vehicle: true, range: 6.5, vision: 7,
    dmgInf: 30, dmgArm: 60, rof: 2.6, acc: 0.6, speed: 1.5, splash: 0.9,
    good: 'Infantry, buildings, other tanks', weak: 'Bazookas, air strikes; cannot enter rocks/mountains/buildings',
    desc: 'Heavy armour: rifles and MGs barely scratch it. Its shells blast infantry out of buildings.',
  },
  mortar: {
    name: 'Mortar', icon: '💥', cost: 200, hp: 50, men: 2, range: 12, minRange: 3, vision: 6,
    dmgInf: 34, dmgArm: 14, rof: 4.5, acc: 1, speed: 0.8, splash: 1.3, indirect: true,
    good: 'Groups of infantry, units in cover', weak: 'Anything close (min range 3), tanks',
    desc: 'Fires over obstacles at any enemy your other units can see. Keep it far behind the front.',
  },
};

export const ABILITIES = {
  air: { name: 'Air Strike', icon: '✈️', desc: 'A plane bombs the marked area (radius 2) at the time you choose. Hits EVERYONE there, also your own men.' },
  recon: { name: 'Recon Plane', icon: '🔭', desc: 'Before the battle: reveals all enemies within 5.5 tiles of the marked spot, even hidden ones.' },
};

export const ORDERS = {
  hold:   { name: 'Hold',    desc: 'Stay in place and fire at anything in range.' },
  advance:{ name: 'Advance', desc: 'Move toward the objective (attack) or the nearest seen enemy (defence). Stops to shoot.' },
  left:   { name: 'Flank L', desc: 'Swing around the left (north) side first, then advance.' },
  right:  { name: 'Flank R', desc: 'Swing around the right (south) side first, then advance.' },
  ambush: { name: 'Ambush',  desc: 'Stay hidden and hold fire until an enemy comes within ~3.5 tiles.' },
};

// Orders you can give while the battle is running.
export const BATTLE_ORDERS = {
  retreat: { name: 'Retreat', short: 'Retreat', desc: 'Fall back toward your own lines, preferring forest, rocks and buildings.' },
  regroup: { name: 'Regroup', short: 'Regroup', desc: 'Gather at the point you tap (or the middle of the group), then hold.' },
  advance: { name: 'Advance', short: 'Advance', desc: 'Push toward the objective, or toward the nearest enemy you can see.' },
  hide:    { name: 'Hide',    short: 'Hide',    desc: 'Run to nearby forest, rocks or a building, stay low, and hold fire until the enemy is close.' },
};

export const SMOKE = { charges: 2, radius: 2.2, duration: 14 };

export const AIR_TIMES = [10, 25, 45, 70, 100];
