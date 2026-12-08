/* Number Forge levels: every level's settings come from one formula, nothing is written by hand.
 *
 * The plan's ladder is a list of bands. The first level of a band brings the band's big change
 * (more tiles, more steps, a new operation, the clock, big tiles, no hints, "use every tile").
 * Every other level inside a band takes one small secondary step, and a seeded pseudo-random
 * choice decides which one, so neighbouring levels feel different but the mix is the same on
 * every play:
 *   range  the target range creeps up toward the band's limit
 *   odd    targets get less friendly (fewer round numbers, more primes)
 *   ten    small tiles go up to 10 instead of 9 (once, from level 21)
 *
 * Works in the browser (window.ForgeLevels), in the puzzle worker (self.ForgeLevels) and in Node
 * (module.exports) for the test script.
 */
(function (root) {
  'use strict';

  const MAX_LEVEL = 50;
  const SEED = 20261207;
  const SMALL_BIG = [10, 15, 20, 25];          // the one big tile of levels 21 to 35
  const LARGE_BIG = [25, 50, 75, 100];         // the two big tiles from level 36
  const MAX_ODD = 7;

  // Each band: the level it starts at and its settings. tMax creeps toward tMaxEnd inside the band.
  // tMin creeps toward tMinEnd (when given) the same way. clock: seconds per puzzle (0 = no clock). news: what the band's first level brings, in words.
  const BANDS = [
    { from: 1, tiles: 2, steps: 1, ops: '+', big: 0, tMin: 3, tMax: 8, tMaxEnd: 10, clock: 0, news: '' },
    { from: 3, tiles: 3, steps: 1, ops: '+', big: 0, tMin: 3, tMax: 14, tMaxEnd: 17, clock: 0, news: 'three tiles: one of them is spare' },
    { from: 4, tiles: 3, steps: 1, ops: '+-', big: 0, tMin: 3, tMax: 17, tMaxEnd: 20, clock: 0, news: 'take away (−) arrives' },
    { from: 6, tiles: 3, steps: 2, ops: '+-', big: 0, tMin: 5, tMax: 20, tMaxEnd: 20, clock: 0, news: 'two steps: forge, then forge again' },
    { from: 8, tiles: 4, steps: 2, ops: '+-', big: 0, tMin: 5, tMax: 20, tMaxEnd: 20, clock: 0, news: 'four tiles' },
    { from: 9, tiles: 4, steps: 2, ops: '+-*', big: 0, tMin: 5, tMax: 25, tMaxEnd: 30, clock: 0, news: 'times (×) arrives' },
    { from: 11, tiles: 4, steps: 2, ops: '+-*', big: 0, tMin: 10, tMax: 40, tMaxEnd: 60, clock: 45, news: 'a puzzle clock' },
    { from: 15, tiles: 5, steps: 3, ops: '+-*', big: 0, tMin: 10, tMax: 60, tMaxEnd: 70, clock: 60, news: 'three steps, five tiles' },
    { from: 17, tiles: 5, steps: 3, ops: '+-*/', big: 0, tMin: 10, tMax: 70, tMaxEnd: 100, clock: 65, news: 'share (÷) arrives' },
    { from: 21, tiles: 5, steps: 3, ops: '+-*/', big: 1, bigSet: SMALL_BIG, tMin: 20, tMax: 120, tMaxEnd: 200, clock: 70, news: 'a big tile (10, 15, 20 or 25)' },
    { from: 28, tiles: 6, steps: 3, ops: '+-*/', big: 1, bigSet: SMALL_BIG, tMin: 30, tMinEnd: 50, tMax: 200, tMaxEnd: 200, clock: 75, news: 'six tiles' },
    { from: 31, tiles: 5, steps: 4, ops: '+-*/', big: 1, bigSet: SMALL_BIG, tMin: 50, tMax: 300, tMaxEnd: 500, clock: 85, hint: false, news: 'four steps, no hints (Skip instead)' },
    { from: 36, tiles: 6, steps: 4, ops: '+-*/', big: 2, bigSet: LARGE_BIG, tMin: 50, tMinEnd: 100, tMax: 500, tMaxEnd: 500, clock: 90, hint: false, news: 'six tiles with two big ones (25, 50, 75, 100)' },
    { from: 41, tiles: 6, steps: 5, ops: '+-*/', big: 2, bigSet: LARGE_BIG, tMin: 101, tMax: 600, tMaxEnd: 999, clock: 110, hint: false, useAll: true, news: 'use every tile' },
  ];
  const CLOCK_LEVEL = 11, DIVIDE_LEVEL = 17, NO_HINT_LEVEL = 31, USE_ALL_LEVEL = 41;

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

  const bandOf = (n) => { let b = BANDS[0]; for (const x of BANDS) if (x.from <= n) b = x; return b; };
  const grows = (b) => b.tMaxEnd > b.tMax || (b.tMinEnd || b.tMin) > b.tMin;
  const bandEnd = (b) => { const i = BANDS.indexOf(b); return i + 1 < BANDS.length ? BANDS[i + 1].from - 1 : MAX_LEVEL; };

  // The secondary step each level takes (null on a band's first level), from one seeded pass.
  const second = [];
  (function build() {
    const rand = rng(SEED);
    let odd = 0, ten = false;
    for (const b of BANDS) {
      const end = bandEnd(b);
      let ranged = false;
      for (let n = b.from + 1; n <= end; n++) {
        const opts = [];
        if (grows(b)) opts.push(['range', 0.5]);
        if (odd < Math.min(MAX_ODD, Math.floor(n / 7))) opts.push(['odd', 0.3]);
        if (!ten && n >= 21) opts.push(['ten', 0.25]);
        // A band with room to grow always reaches its top target by its last level.
        let pick;
        if (n === end && grows(b) && !ranged) pick = 'range';
        else if (!opts.length) throw new Error('levels: nothing can step at level ' + n);
        else {
          const tot = opts.reduce((t, o) => t + o[1], 0);
          let r = rand() * tot;
          pick = opts[opts.length - 1][0];
          for (const [k, w] of opts) { if ((r -= w) < 0) { pick = k; break; } }
        }
        if (pick === 'odd') odd++;
        if (pick === 'ten') ten = true;
        if (pick === 'range') ranged = true;
        second[n] = pick;
      }
    }
  })();

  function levelSpec(n) {
    n = Math.max(1, Math.min(MAX_LEVEL, Math.round(n) || 1));
    const b = bandOf(n), end = bandEnd(b);
    let ranges = 0, rangesDone = 0, odd = 0, ten = false;
    for (let k = b.from + 1; k <= end; k++) if (second[k] === 'range') { ranges++; if (k <= n) rangesDone++; }
    for (let k = 2; k <= n; k++) { if (second[k] === 'odd') odd++; if (second[k] === 'ten') ten = true; }
    const creep = (from, to) => (ranges ? Math.round(from + ((to - from) * rangesDone) / ranges) : from);
    const tMax = creep(b.tMax, b.tMaxEnd), tMin = creep(b.tMin, b.tMinEnd || b.tMin);
    const spec = {
      level: n,
      tiles: b.tiles,
      steps: b.steps,
      ops: b.ops,
      small: b.tiles - b.big,
      smallMax: ten ? 10 : 9,
      big: b.big,
      bigSet: b.bigSet || [],
      targetMin: tMin,
      targetMax: tMax,
      odd,
      useAll: !!b.useAll,
      hint: b.hint !== false,
      // At least 3 different winning routes on 2-step to 4-step levels below 31 (one-step puzzles on
      // two or three tiles can only ever have one route).
      minChains: b.steps >= 2 && n < NO_HINT_LEVEL ? 3 : 1,
      clockS: b.clock,
      changes: n === 1 ? [] : n === b.from ? ['band'] : [second[n]],
    };
    return spec;
  }

  const OP_NAMES = { '+': 'add', '-': 'take away', '*': 'times', '/': 'share' };
  const OP_SIGNS = { '+': '+', '-': '−', '*': '×', '/': '÷' };
  // What is new at level n, in words.
  function levelNews(n) {
    if (n <= 1) return '';
    const s = levelSpec(n), p = levelSpec(n - 1), b = bandOf(n);
    const c = s.changes[0];
    if (c === 'band') {
      let t = b.news;
      if (s.clockS && s.clockS !== p.clockS && n !== CLOCK_LEVEL) t += ` (clock ${s.clockS} s)`;
      if (n === CLOCK_LEVEL) t += ` (${s.clockS} s a puzzle)`;
      return t;
    }
    if (c === 'range') return `bigger targets (${s.targetMin} to ${s.targetMax})`;
    if (c === 'odd') return 'less friendly targets (fewer round numbers)';
    if (c === 'ten') return 'small tiles go up to 10';
    return '';
  }

  const api = { MAX_LEVEL, BANDS, SMALL_BIG, LARGE_BIG, CLOCK_LEVEL, DIVIDE_LEVEL, NO_HINT_LEVEL, USE_ALL_LEVEL, OP_NAMES, OP_SIGNS,
    levelSpec, levelNews, bandOf, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ForgeLevels = api;
})(typeof self !== 'undefined' ? self : this);
