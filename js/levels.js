// Level definitions. x grows to the east (enemy side), y grows to the south.
// Rects are [x0, y0, x1, y1] inclusive, in tiles.

function cityMap() {
  const w = 24, h = 16, rows = [];
  const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  for (let y = 0; y < h; y++) {
    let s = '';
    for (let x = 0; x < w; x++) {
      let c;
      const road = y === 2 || y === 7 || y === 12 || x === 3 || x === 9 || x === 16 || x === 21;
      const plaza = x >= 10 && x <= 15 && y >= 5 && y <= 9;
      if (road) c = 'r';
      else if (plaza) c = (x === 12 || x === 13) && (y === 6 || y === 8) ? 'S' : '.';
      else {
        const v = hash(x, y) % 9;
        c = v === 0 ? '.' : v === 1 ? 'X' : (v === 2 && x < 3) ? 'F' : 'B';
      }
      s += c;
    }
    rows.push(s);
  }
  return rows;
}

export const LEVELS = [
  {
    id: 1,
    name: 'Hold the Village',
    mode: 'defend',
    brief: 'Enemy infantry and a tank are coming from the east. Keep them out of the village (yellow zone) for 100 seconds.',
    intel: 'Scouts saw about 6 infantry squads, a machine gun and one tank. They could come straight down the road or sneak through the forests.',
    timeLimit: 100,
    captureTime: 10,
    budget: 900,
    allowed: ['rifle', 'mg', 'sniper', 'at'],
    abilities: { recon: 1 },
    tutorial: true,
    map: [
      'FFFFFFF....FFFFF........',
      'FFFFF......FFFFFF.......',
      'FFF.........FFFF....RR..',
      'F...........FF..........',
      '.....B..B...............',
      '...........S......FFF...',
      '....BB..BB.S......FFF...',
      'rrrrrrrrrrrrrrrrrrrrrrrr',
      '....BB.B.B.S............',
      '.....B.....S.......R....',
      '...........S.......RR...',
      '.......................F',
      'F...........FF......FFFF',
      'FFF........FFFFF.....FFF',
      'FFFFF......FFFFFF......F',
      'FFFFFFF.....FFFFF.......',
    ],
    zone: [3, 4, 10, 10],
    deploy: [0, 0, 12, 15],
    enemyFrom: [23, 7.5],
    plans: [
      { name: 'Frontal assault', groups: [
        { type: 'rifle', n: 4, area: [19, 5, 23, 10], order: 'advance', delay: [3, 10] },
        { type: 'mg', n: 1, area: [20, 6, 22, 9], order: 'advance', delay: [6, 10] },
        { type: 'tank', n: 1, area: [21, 7, 23, 7], order: 'advance', delay: [12, 16] },
        { type: 'rifle', n: 2, area: [19, 3, 23, 12], order: 'advance', delay: [18, 26] },
      ] },
      { name: 'Northern hook', groups: [
        { type: 'rifle', n: 3, area: [17, 0, 23, 3], order: 'flank', waypoint: [11, 2], delay: [0, 6] },
        { type: 'rifle', n: 3, area: [19, 6, 23, 9], order: 'advance', delay: [14, 20] },
        { type: 'mg', n: 1, area: [20, 6, 22, 9], order: 'advance', delay: [10, 14] },
        { type: 'tank', n: 1, area: [21, 7, 23, 7], order: 'advance', delay: [16, 20] },
      ] },
      { name: 'Southern hook', groups: [
        { type: 'rifle', n: 3, area: [17, 12, 23, 15], order: 'flank', waypoint: [11, 13], delay: [0, 6] },
        { type: 'rifle', n: 3, area: [19, 6, 23, 9], order: 'advance', delay: [14, 20] },
        { type: 'mg', n: 1, area: [20, 6, 22, 9], order: 'advance', delay: [10, 14] },
        { type: 'tank', n: 1, area: [21, 7, 23, 7], order: 'advance', delay: [16, 20] },
      ] },
      { name: 'Probe, then rush', groups: [
        { type: 'rifle', n: 2, area: [18, 4, 21, 11], order: 'advance', delay: [0, 3] },
        { type: 'rifle', n: 4, area: [20, 2, 23, 13], order: 'advance', delay: [28, 36] },
        { type: 'mg', n: 1, area: [20, 6, 22, 9], order: 'advance', delay: [30, 34] },
        { type: 'tank', n: 1, area: [21, 7, 23, 7], order: 'advance', delay: [26, 30] },
      ] },
    ],
  },
  {
    id: 2,
    name: 'Take Hill 112',
    mode: 'conquer',
    brief: 'The enemy holds the hilltop. Capture the yellow zone on top within 240 seconds. Units on high ground see and shoot further.',
    intel: 'The hill is defended by machine guns and probably a sniper. A tank may be waiting behind the hill. The forest in the south gives a covered approach — or hides an ambush.',
    timeLimit: 240,
    captureTime: 12,
    budget: 1600,
    allowed: ['rifle', 'mg', 'sniper', 'at', 'tank', 'mortar'],
    abilities: { air: 1, recon: 1 },
    map: [
      '..........RR....MMM.....',
      '...FF..........HHMMH....',
      '..FFFF.......HHHHHHHH...',
      '..FFF.......HHHTTTTHHH..',
      '...........HHMTTRTTHHH..',
      '.....R.....HHHTTTTTMHH..',
      'rrrr.......HHRTTTTTHHH..',
      '...rrrr....HHHHTTTHHHH..',
      '......rrrrrrHHHHHHHHHrrr',
      '.....FF....HHHMHHRHHH...',
      '....FFFF....HHHHHHHH....',
      '...FFFFFF....HHHHHH..FF.',
      '..FFFFFFFFF....HH...FFFF',
      '...FFFFFFFFFF.......FFF.',
      '....FFFFFFFF.........F..',
      '......FFFF........RR....',
    ],
    zone: [14, 3, 18, 7],
    deploy: [0, 0, 5, 15],
    plans: [
      { name: 'Hilltop fortress', groups: [
        { type: 'mg', n: 2, area: [14, 3, 18, 7], order: 'hold' },
        { type: 'rifle', n: 3, area: [13, 2, 19, 8], order: 'hold' },
        { type: 'sniper', n: 1, area: [12, 3, 14, 7], order: 'hold' },
        { type: 'at', n: 1, area: [12, 7, 15, 9], order: 'hold' },
        { type: 'tank', n: 1, area: [21, 9, 23, 12], order: 'hold', counter: [60, 80] },
        { type: 'rifle', n: 2, area: [20, 9, 23, 13], order: 'hold', counter: [60, 80] },
      ] },
      { name: 'Forest ambush', groups: [
        { type: 'rifle', n: 2, area: [7, 11, 11, 14], order: 'ambush' },
        { type: 'mg', n: 1, area: [8, 10, 11, 13], order: 'ambush' },
        { type: 'rifle', n: 2, area: [14, 3, 18, 7], order: 'hold' },
        { type: 'mg', n: 1, area: [14, 3, 18, 7], order: 'hold' },
        { type: 'sniper', n: 1, area: [12, 3, 14, 7], order: 'hold' },
        { type: 'tank', n: 1, area: [15, 4, 18, 7], order: 'hold' },
        { type: 'at', n: 1, area: [12, 5, 14, 8], order: 'hold' },
      ] },
      { name: 'Reverse slope', groups: [
        { type: 'sniper', n: 1, area: [12, 3, 14, 7], order: 'hold' },
        { type: 'mg', n: 1, area: [14, 3, 18, 7], order: 'hold' },
        { type: 'rifle', n: 4, area: [19, 2, 22, 9], order: 'hold', counter: [40, 60] },
        { type: 'mg', n: 1, area: [19, 3, 21, 8], order: 'hold', counter: [45, 60] },
        { type: 'tank', n: 1, area: [21, 4, 23, 9], order: 'hold', counter: [45, 60] },
        { type: 'at', n: 1, area: [18, 6, 20, 9], order: 'hold' },
      ] },
    ],
  },
  {
    id: 3,
    name: 'Hold the Square',
    mode: 'defend',
    brief: 'Street fight! Hold the town square and the houses around it (yellow) for 150 seconds. Put snipers and machine guns inside buildings — they get strong cover and extra range.',
    intel: 'Enemy tanks with infantry support. They may push down the main street, attack from north and south at once, or send snipers first and shell the square.',
    timeLimit: 150,
    captureTime: 12,
    budget: 1550,
    allowed: ['rifle', 'mg', 'sniper', 'at', 'tank', 'mortar'],
    abilities: { air: 1, recon: 1 },
    map: cityMap(),
    zone: [10, 4, 15, 10],
    deploy: [0, 0, 15, 15],
    plans: [
      { name: 'Armoured push', groups: [
        { type: 'tank', n: 3, area: [21, 6, 23, 8], order: 'advance', delay: [14, 22] },
        { type: 'rifle', n: 6, area: [19, 3, 23, 11], order: 'advance', delay: [6, 14] },
        { type: 'mg', n: 2, area: [20, 5, 23, 9], order: 'advance', delay: [10, 14] },
        { type: 'sniper', n: 1, area: [17, 3, 20, 11], order: 'hold', garrison: true },
        { type: 'at', n: 1, area: [19, 5, 23, 9], order: 'advance', delay: [20, 26] },
      ] },
      { name: 'Pincer', groups: [
        { type: 'tank', n: 1, area: [15, 0, 17, 1], order: 'advance', delay: [12, 18] },
        { type: 'rifle', n: 4, area: [11, 0, 20, 1], order: 'advance', delay: [6, 12] },
        { type: 'mg', n: 1, area: [17, 0, 20, 1], order: 'advance', delay: [8, 12] },
        { type: 'tank', n: 1, area: [15, 14, 17, 15], order: 'advance', delay: [12, 18] },
        { type: 'rifle', n: 4, area: [11, 14, 20, 15], order: 'advance', delay: [6, 12] },
        { type: 'mg', n: 1, area: [17, 14, 20, 15], order: 'advance', delay: [8, 12] },
      ] },
      { name: 'Snipers and shelling', groups: [
        { type: 'sniper', n: 2, area: [17, 3, 20, 11], order: 'hold', garrison: true, counter: [60, 70] },
        { type: 'mg', n: 1, area: [17, 3, 20, 11], order: 'hold', garrison: true, counter: [45, 55] },
        { type: 'rifle', n: 7, area: [20, 2, 23, 13], order: 'advance', delay: [38, 48] },
        { type: 'mg', n: 1, area: [20, 5, 23, 9], order: 'advance', delay: [40, 48] },
        { type: 'tank', n: 2, area: [21, 6, 23, 8], order: 'advance', delay: [44, 52] },
      ], barrages: [{ t: [28, 34], area: [10, 5, 15, 9] }, { t: [70, 80], area: [5, 3, 15, 11] }] },
    ],
  },
  {
    id: 4,
    name: 'River Crossing',
    mode: 'conquer',
    brief: 'Cross the river and capture the town on the far bank (yellow) within 300 seconds. Only the two bridges and a slow, exposed ford lead across.',
    intel: 'Machine guns in the town watch the bridges. Expect sandbag positions on the far bank, a mortar, and a tank in reserve that will counter-attack.',
    timeLimit: 300,
    captureTime: 12,
    budget: 2100,
    allowed: ['rifle', 'mg', 'sniper', 'at', 'tank', 'mortar'],
    abilities: { air: 2, recon: 1 },
    map: [
      '....FF.....WW...FF......',
      '...FFF.....WW....BB.B...',
      '...........WW..R........',
      'rrrrrrrrrrr==rrrrrrrrrrr',
      '....R......WW..S.BB.BB..',
      '..FF.......WW....BBrBB..',
      '..FFF......WW..S.B.r.B..',
      '...........WW....rrrrrrr',
      '...........ff....B.r.B..',
      '.....R.....WW..S.BBrBB..',
      '...FF......WW....BB.BB..',
      '..FFFF.....WW...........',
      'rrrrrrrrrrr==rrrrrrrrrrr',
      '...FFF.....WW..R....FF..',
      '..FFFF.....WW......FFF..',
      '....F......WW.......FF..',
    ],
    zone: [17, 5, 21, 9],
    deploy: [0, 0, 7, 15],
    plans: [
      { name: 'Guard the bridges', groups: [
        { type: 'mg', n: 2, area: [17, 4, 21, 10], order: 'hold', garrison: true },
        { type: 'rifle', n: 2, area: [14, 2, 16, 4], order: 'hold' },
        { type: 'rifle', n: 2, area: [14, 11, 16, 13], order: 'hold' },
        { type: 'at', n: 1, area: [14, 2, 16, 4], order: 'hold' },
        { type: 'at', n: 1, area: [14, 11, 16, 13], order: 'hold' },
        { type: 'mortar', n: 1, area: [22, 4, 23, 10], order: 'hold' },
        { type: 'tank', n: 1, area: [21, 0, 23, 1], order: 'hold', counter: [70, 90] },
        { type: 'sniper', n: 1, area: [17, 1, 21, 10], order: 'hold', garrison: true },
      ] },
      { name: 'Hold the town', groups: [
        { type: 'mg', n: 2, area: [17, 4, 21, 10], order: 'hold', garrison: true },
        { type: 'rifle', n: 3, area: [17, 4, 21, 10], order: 'hold', garrison: true },
        { type: 'at', n: 2, area: [17, 4, 22, 10], order: 'hold' },
        { type: 'mortar', n: 1, area: [22, 4, 23, 10], order: 'hold' },
        { type: 'tank', n: 1, area: [19, 6, 21, 8], order: 'hold' },
        { type: 'rifle', n: 2, area: [14, 6, 16, 9], order: 'ambush' },
      ] },
      { name: 'Mobile defence', groups: [
        { type: 'mg', n: 1, area: [17, 4, 21, 10], order: 'hold', garrison: true },
        { type: 'sniper', n: 1, area: [17, 1, 21, 10], order: 'hold', garrison: true },
        { type: 'rifle', n: 3, area: [14, 2, 16, 13], order: 'hold' },
        { type: 'rifle', n: 3, area: [20, 0, 23, 2], order: 'hold', counter: [40, 55] },
        { type: 'tank', n: 1, area: [21, 13, 23, 15], order: 'hold', counter: [40, 55] },
        { type: 'at', n: 1, area: [17, 4, 21, 10], order: 'hold' },
        { type: 'mortar', n: 1, area: [22, 4, 23, 10], order: 'hold' },
      ], barrages: [{ t: [50, 60], area: [0, 2, 10, 13] }] },
    ],
  },
];

// Normalise map rows to the level width (defensive against typos).
for (const lv of LEVELS) {
  lv.w = 24; lv.h = lv.map.length;
  lv.map = lv.map.map(r => (r + '.'.repeat(lv.w)).slice(0, lv.w));
}
