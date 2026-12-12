// Reference placements used by the balance script and the browser test.
const U = (type, x, y, order = 'hold') => ({ type, x: x + 0.5, y: y + 0.5, order });
export const SETUPS = {
  1: {
    sensible: { units: [
      U('sniper', 8, 4), U('mg', 9, 6), U('at', 9, 8), U('at', 8, 6), U('rifle', 7, 8),
      U('rifle', 5, 6), U('rifle', 5, 8),
    ] },
    openField: { units: [
      U('sniper', 10, 3), U('mg', 10, 6), U('at', 10, 8), U('at', 9, 7), U('rifle', 10, 9),
      U('rifle', 10, 5), U('rifle', 10, 11),
    ] },
    corner: { units: [
      U('rifle', 0, 0), U('rifle', 1, 0), U('rifle', 0, 1), U('mg', 1, 1), U('sniper', 2, 0), U('at', 2, 1), U('at', 0, 2),
    ] },
    charge: { units: Array.from({ length: 9 }, (_, i) => U('rifle', 12, 3 + i, 'advance')) },
    sixSnipers: { units: Array.from({ length: 6 }, (_, i) => U('sniper', 11 + (i % 2), 2 + i * 2)) },
  },
  2: {
    sensible: { units: [
      U('tank', 3, 6, 'advance'), U('rifle', 5, 4, 'advance'), U('rifle', 5, 5, 'advance'), U('rifle', 5, 9, 'advance'),
      U('rifle', 5, 10, 'advance'), U('rifle', 4, 12, 'right'), U('mg', 5, 7, 'advance'), U('sniper', 5, 3, 'advance'),
      U('at', 4, 8, 'advance'), U('mortar', 3, 7),
    ], strikes: [{ x: 16, y: 5.5, time: 25 }] },
    allHold: { units: [
      U('tank', 3, 6), U('rifle', 5, 4), U('rifle', 5, 5), U('rifle', 5, 9), U('rifle', 5, 10), U('mg', 5, 7), U('sniper', 5, 3),
    ] },
  },
  3: {
    sensible: { units: [
      U('sniper', 15, 4), U('sniper', 15, 10), U('mg', 13, 4), U('mg', 13, 10), U('at', 11, 4), U('at', 14, 10),
      U('rifle', 10, 4), U('rifle', 11, 10), U('rifle', 10, 10), U('rifle', 12, 6), U('mortar', 6, 7),
    ], strikes: [{ x: 19.5, y: 7.5, time: 25 }] },
    noCover: { units: [
      U('rifle', 12, 5), U('rifle', 13, 5), U('rifle', 12, 9), U('rifle', 13, 9), U('mg', 11, 7), U('mg', 14, 7),
      U('sniper', 10, 6), U('sniper', 15, 8), U('at', 11, 5), U('at', 14, 9),
    ] },
  },
  4: {
    sensible: { units: [
      U('tank', 6, 3, 'advance'), U('tank', 6, 12, 'advance'), U('rifle', 7, 2, 'advance'), U('rifle', 7, 4, 'advance'),
      U('rifle', 7, 11, 'advance'), U('rifle', 7, 13, 'advance'), U('at', 6, 2, 'advance'), U('mg', 7, 7, 'hold'),
      U('sniper', 7, 8, 'hold'), U('mortar', 5, 7, 'hold'), U('rifle', 6, 8, 'advance'),
      U('rifle', 7, 12, 'advance'), U('at', 6, 13, 'advance'),
    ], strikes: [{ x: 19, y: 7, time: 30 }, { x: 15.5, y: 3.5, time: 15 }] },
    fordOnly: { units: Array.from({ length: 10 }, (_, i) => U('rifle', 6 + (i % 2), 3 + i, 'advance')) },
  },
  5: {
    sensible: { units: [
      U('tank', 3, 7, 'advance'), U('rifle', 4, 5, 'advance'), U('rifle', 4, 6, 'advance'), U('rifle', 4, 9, 'advance'),
      U('rifle', 5, 8, 'advance'), U('mg', 3, 8, 'advance'), U('sniper', 2, 4, 'advance'), U('at', 3, 6, 'advance'),
      U('mortar', 2, 8),
    ], strikes: [{ x: 17, y: 6.5, time: 25 }] },
  },
  6: {
    sensible: { units: [
      U('tank', 6, 7), U('mg', 4, 5), U('sniper', 3, 4), U('at', 5, 6), U('at', 5, 8),
      U('rifle', 3, 6), U('rifle', 3, 8), U('rifle', 6, 5),
    ], strikes: [{ x: 20, y: 7.5, time: 18 }] },
  },
  7: {
    sensible: { units: [
      U('tank', 5, 4, 'advance'), U('tank', 6, 4, 'advance'), U('rifle', 4, 3, 'advance'), U('rifle', 4, 4, 'advance'),
      U('rifle', 4, 5, 'advance'), U('rifle', 5, 5, 'advance'), U('at', 3, 4, 'advance'), U('mg', 2, 4, 'advance'),
      U('sniper', 2, 3, 'advance'), U('mortar', 1, 7, 'hold'),
    ], strikes: [{ x: 19, y: 6, time: 50 }, { x: 20, y: 5, time: 85 }] },
  },
};
