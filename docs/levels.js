/* Number Forge levels: every level's settings come from one formula, nothing is written by hand
 * except the clock table, which comes from the time simulation in scripts/test.mjs.
 *
 * Each level is harder than the one below in exactly one visible way:
 *   tile    one more tile: 3 tiles at level 1, 4 at level 8, 5 at 20, 6 at 32
 *   number  one tile's numbers go up a notch: 1–9, then 10–12, 13–15, 16–20, 21–25, 26–30,
 *           31–40, 41–50, 51–60, 61–75, 76–100 (above 30, only multiples of 5)
 *   all     level 41 only: "use every tile" (the spare tile joins the chain, so one more step)
 * The steps needed grow with the tiles: one tile is always spare below level 41 (steps = tiles − 2),
 * and from 41 every tile is used (steps = tiles − 1). All four operations are possible on every level.
 * The target range grows with the level. A seeded pseudo-random choice decides which tile grows at
 * each "number" level, so the mix is a surprise but the same on every play.
 *
 * Works in the browser (window.ForgeLevels) and in Node (module.exports) for the test script.
 */
(function (root) {
  'use strict';

  const MAX_LEVEL = 50;
  const SEED = 20261208;
  // Number notches: a tile at notch k holds numbers above NOTCH[k − 1] up to NOTCH[k] (notch 0: 1 to 9).
  const NOTCH = [9, 12, 15, 20, 25, 30, 40, 50, 60, 75, 100];
  const TILE_LEVELS = { 8: 4, 20: 5, 32: 6 };   // the level each extra tile arrives at
  const USE_ALL_LEVEL = 41, CLOCK_LEVEL = 11, NO_HINT_LEVEL = 31;
  // Where each tile ends up at level 50 (notch index), in the order the tiles arrive. 45 notches in all:
  // one for each "number" level (49 level steps − 3 extra tiles − the "use every tile" level).
  const FINAL = [10, 10, 10, 8, 5, 2];
  // Seconds per puzzle from level 11 (index = level), sized by the clock simulation in scripts/test.mjs
  // so the typical player beats it on about 91% of puzzles. The clock never goes down.
  const CLOCK = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    45, 45, 45, 45, 45, 45, 45, 45, 45,            // 11 to 19: 4 tiles, 2 steps
    60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60,    // 20 to 30: 5 tiles, 3 steps
    65,                                            // 31: no more hints
    80, 80, 80, 80, 80, 80, 80, 80, 80,            // 32 to 40: 6 tiles, 4 steps
    85, 85, 85, 85, 85, 85, 85, 85, 85, 85];       // 41 to 50: every tile, 5 steps

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const isNumberLevel = (n) => !TILE_LEVELS[n] && n !== USE_ALL_LEVEL;
  // notches[n] = the notch of each tile at level n; change[n] = what level n changes.
  const notches = [], change = [];
  (function build() {
    const rand = rng(SEED);
    const cur = [0, 0, 0];
    notches[1] = cur.slice();
    let total = 0;
    for (let n = 2; n <= MAX_LEVEL; n++) if (isNumberLevel(n)) total++;
    if (total !== FINAL.reduce((t, x) => t + x, 0)) throw new Error('levels: FINAL must add up to ' + total + ' notches');
    for (let n = 2; n <= MAX_LEVEL; n++) {
      if (TILE_LEVELS[n]) { cur.push(0); change[n] = { type: 'tile' }; }
      else if (n === USE_ALL_LEVEL) change[n] = { type: 'all' };
      else {
        // The tile furthest behind its own finish line grows; a tile that has already grown is a little
        // more likely to grow again (so one or two tiles get big while the rest stay small), with a
        // seeded shuffle on top. Notches for tiles not dealt yet are kept back for later.
        let left = 0;
        for (let k = n; k <= MAX_LEVEL; k++) if (isNumberLevel(k)) left++;
        const later = FINAL.slice(cur.length).reduce((t, x) => t + x, 0);
        let best = -1, bestScore = -Infinity;
        cur.forEach((c, i) => {
          const need = FINAL[i] - c;
          if (need <= 0) return;
          const score = need / Math.max(1, left - later) + 0.06 * c + rand() * 0.25;
          if (score > bestScore) { bestScore = score; best = i; }
        });
        if (best < 0) throw new Error('levels: no tile can grow at level ' + n);
        cur[best]++;
        change[n] = { type: 'number', tile: best, notch: cur[best] };
      }
      notches[n] = cur.slice();
    }
    cur.forEach((c, i) => { if (c !== FINAL[i]) throw new Error('levels: tile ' + (i + 1) + ' ends at notch ' + c + ', not ' + FINAL[i]); });
  })();

  // The numbers a tile at notch k can hold: [lowest, highest, step].
  function notchRange(k) {
    if (k === 0) return [1, 9, 1];
    const lo = NOTCH[k - 1] + 1, hi = NOTCH[k];
    return hi > 30 ? [Math.ceil(lo / 5) * 5, hi, 5] : [lo, hi, 1];
  }
  const rangeText = (k) => { const [lo, hi] = notchRange(k); return lo === hi ? String(lo) : `${lo}–${hi}`; };

  function levelSpec(n) {
    n = Math.max(1, Math.min(MAX_LEVEL, Math.round(n) || 1));
    const tn = notches[n].slice();
    const tiles = tn.length;
    const useAll = n >= USE_ALL_LEVEL;
    // Targets grow with the level, geometrically from 3–20 at level 1 to 100–999 at level 50.
    const targetMax = Math.round(20 * Math.pow(999 / 20, (n - 1) / (MAX_LEVEL - 1)));
    const targetMin = Math.max(3, Math.round(targetMax / 10));
    return {
      level: n,
      tiles,
      notches: tn,                               // one per tile, in the order the tiles arrived
      steps: useAll ? tiles - 1 : tiles - 2,
      ops: '+-*/',                               // all four, on every level
      mulWeight: Math.round((0.3 + (0.3 * (n - 1)) / (MAX_LEVEL - 1)) * 100) / 100, // × and ÷ each, vs 1 for + and −
      targetMin, targetMax,
      odd: 0,
      useAll,
      hint: n < NO_HINT_LEVEL,
      // At least 3 different winning routes on 2-step to 4-step levels below 31 (a one-step puzzle on
      // three tiles has only one route).
      minChains: !useAll && tiles - 2 >= 2 && n < NO_HINT_LEVEL ? 3 : 1,
      clockS: CLOCK[n],
      changes: n === 1 ? [] : [change[n].type],
      grew: n === 1 ? null : change[n],
    };
  }

  const OP_NAMES = { '+': 'add', '-': 'take away', '*': 'times', '/': 'share' };
  const OP_SIGNS = { '+': '+', '-': '−', '*': '×', '/': '÷' };
  // The tiles of a level in words, smallest first, e.g. "1–9, 1–9, 21–25".
  const tilesText = (s) => s.notches.slice().sort((a, b) => a - b).map(rangeText).join(', ');
  const ORD = ['', '', '', 'third', 'fourth', 'fifth', 'sixth'];
  // What is new at level n, in words.
  function levelNews(n) {
    if (n <= 1) return '';
    const s = levelSpec(n), c = change[n];
    let t;
    if (c.type === 'tile') t = `a ${ORD[s.tiles]} tile (${s.steps} steps, one tile spare)`;
    else if (c.type === 'all') t = `use every tile (${s.steps} steps)`;
    else t = `bigger numbers: a tile goes up to ${rangeText(c.notch)}`;
    if (n === CLOCK_LEVEL) t += `, and a puzzle clock (${s.clockS} s)`;
    else if (n > CLOCK_LEVEL && s.clockS > levelSpec(n - 1).clockS) t += ` (clock ${s.clockS} s)`;
    if (n === NO_HINT_LEVEL) t += ', and no more hints (Skip instead)';
    return t;
  }

  const api = { MAX_LEVEL, NOTCH, TILE_LEVELS, FINAL, CLOCK, CLOCK_LEVEL, NO_HINT_LEVEL, USE_ALL_LEVEL, OP_NAMES, OP_SIGNS,
    levelSpec, levelNews, notchRange, rangeText, tilesText, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ForgeLevels = api;
})(typeof self !== 'undefined' ? self : this);
