/* Number Forge game engine: the forging rules, the solver, the puzzle generator, and a run (tiles,
 * picks, undo, hints, skips, the puzzle clock, hearts, score, streak and unlocks). No DOM here, so
 * the same code runs the page (app.js), the puzzle worker (worker.js) and the Node test script.
 *
 * Time only moves when step(dt) is called, so pausing is exact: the page simply stops calling it.
 */
(function (root) {
  'use strict';

  const Levels = typeof module !== 'undefined' && module.exports ? require('./levels.js') : root.ForgeLevels;

  // ---------- Forging rules ----------
  const MAX_VALUE = 9999;
  const SIGN = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  // Forge a and b with op. Subtraction and division always take the bigger tile first.
  // Returns { ok: true, a, b, op, r } or { ok: false, reason: 'zero' | 'remainder' | 'big', a, b, op, rem }.
  function forge(x, y, op) {
    let a = x, b = y;
    if ((op === '-' || op === '/') && b > a) { a = y; b = x; }
    let r;
    if (op === '+') r = a + b;
    else if (op === '-') { r = a - b; if (r <= 0) return { ok: false, reason: 'zero', a, b, op }; }
    else if (op === '*') r = a * b;
    else if (op === '/') { if (a % b) return { ok: false, reason: 'remainder', a, b, op, rem: a % b, q: Math.floor(a / b) }; r = a / b; }
    else return { ok: false, reason: 'op', a, b, op };
    if (r > MAX_VALUE) return { ok: false, reason: 'big', a, b, op };
    return { ok: true, a, b, op, r };
  }
  const stepText = (s) => `${s.a} ${SIGN[s.op]} ${s.b} = ${s.r}`;

  // Every move from a sorted list of values: [i, j, op, result], with pairs of equal values tried once.
  function movesOf(vals, ops) {
    const out = [];
    const n = vals.length;
    for (let i = 0; i < n; i++) {
      if (i > 0 && vals[i] === vals[i - 1]) continue;
      for (let j = i + 1; j < n; j++) {
        if (j > i + 1 && vals[j] === vals[j - 1]) continue;
        for (const op of ops) {
          const f = forge(vals[i], vals[j], op);
          if (f.ok) out.push([i, j, op, f.r, f.a, f.b]);
        }
      }
    }
    return out;
  }
  // The values after a move, still sorted.
  function after(vals, i, j, r) {
    const out = [];
    let put = false;
    for (let k = 0; k < vals.length; k++) {
      if (k === i || k === j) continue;
      if (!put && r <= vals[k]) { out.push(r); put = true; }
      out.push(vals[k]);
    }
    if (!put) out.push(r);
    return out;
  }
  const sortNum = (a) => a.slice().sort((x, y) => x - y);

  // ---------- Solver ----------
  // Shortest list of moves from `values` that reaches `target`: some tile equal to the target, or with
  // useAll, a single tile left that equals it. Returns [{a, b, op, r}] or null. Iterative deepening
  // with a memo of positions already known to fail at a given depth.
  function solve(values, target, ops, useAll, maxDepth) {
    const start = sortNum(values);
    const goal = (v) => (useAll ? v.length === 1 && v[0] === target : v.includes(target));
    if (goal(start)) return [];
    const limit = Math.min(start.length - 1, maxDepth == null ? 99 : maxDepth);
    const fail = new Map();
    const path = [];
    function dfs(v, left) {
      if (goal(v)) return true;
      if (left === 0 || v.length < 2) return false;
      if (useAll && v.length - 1 !== left) return false;
      const k = v.join(',');
      const f = fail.get(k);
      if (f !== undefined && f >= left) return false;
      for (const [i, j, op, r, a, b] of movesOf(v, ops)) {
        path.push({ a, b, op, r });
        if (dfs(after(v, i, j, r), left - 1)) return true;
        path.pop();
      }
      fail.set(k, Math.max(left, f || 0));
      return false;
    }
    const from = useAll ? start.length - 1 : 1;
    for (let d = from; d <= limit; d++) {
      if (dfs(start, d)) return path.slice();
      if (useAll) break;
    }
    return null;
  }

  // Layer-by-layer search of every chain from the dealt tiles, up to `depth` moves. A position with k
  // tiles is always k-less-than-the-start moves deep, so layers never mix. For every value made at the
  // last layer it returns how many move sequences make it (wins), how many different positions one
  // move before make it (chains), and the depth at which every value first appears.
  //   { first: Map value -> depth first seen, total: sequences of `depth` moves,
  //     wins: Map value -> sequences of `depth` moves that end with that value made,
  //     chains: Map value -> different positions one move before that make it,
  //     finals: (useAll) Map value -> sequences ending in that single tile }
  function analyse(values, ops, depth, useAll) {
    const start = sortNum(values);
    const first = new Map();
    for (const v of start) if (!first.has(v)) first.set(v, 0);
    let layer = new Map([[start.join(','), { v: start, n: 1 }]]);
    let total = 0;
    const wins = new Map(), chains = new Map(), lastParent = new Map();
    for (let d = 1; d <= depth; d++) {
      const last = d === depth;
      const next = new Map();
      let pid = 0;
      total = 0;
      for (const st of layer.values()) {
        pid++;
        for (const [i, j, op, r] of movesOf(st.v, ops)) {
          total += st.n;
          if (!first.has(r)) first.set(r, d);
          if (last) {
            if (!useAll || st.v.length === 2) {
              wins.set(r, (wins.get(r) || 0) + st.n);
              if (lastParent.get(r) !== pid) { lastParent.set(r, pid); chains.set(r, (chains.get(r) || 0) + 1); }
            }
          } else {
            const nv = after(st.v, i, j, r);
            const k = nv.join(',');
            const e = next.get(k);
            if (e) e.n += st.n; else next.set(k, { v: nv, n: 1 * st.n });
          }
        }
      }
      if (!last) layer = next;
    }
    return { first, total, wins, chains };
  }

  // ---------- Puzzle generator ----------
  function isPrime(n) { if (n < 2) return false; for (let k = 2; k * k <= n; k++) if (n % k === 0) return false; return true; }
  // Less friendly targets as `odd` grows: round numbers are picked less often, primes more often.
  function targetWeight(t, odd) {
    if (!odd) return 1;
    let w = 1;
    if (t % 10 === 0) w /= 1 + odd; else if (t % 5 === 0) w /= 1 + odd / 2;
    if (isPrime(t)) w *= 1 + odd / 2;
    return w;
  }
  function deal(spec, rand) {
    // One tile per entry of spec.notches, each drawn from its notch's number range.
    for (let tries = 0; tries < 200; tries++) {
      const tiles = [];
      const count = {};
      let ok = true;
      for (const k of spec.notches) {
        const [lo, hi, step] = Levels.notchRange(k);
        let v, guard = 0;
        do {
          v = lo + step * Math.floor(rand() * ((hi - lo) / step + 1));
          guard++;
        } while (guard < 30 && ((count[v] || 0) >= 2 || (v === 1 && count[1])));  // never three of a kind, at most one 1
        if ((count[v] || 0) >= 2 || (v === 1 && count[1])) { ok = false; break; }
        count[v] = (count[v] || 0) + 1;
        tiles.push(v);
      }
      if (!ok) continue;
      // Shuffle so big tiles are not always in the same place.
      for (let i = tiles.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
      return tiles;
    }
    throw new Error('deal: could not deal tiles for level ' + spec.level);
  }

  // Operation weights for the intended solution: + and − equally often, × and ÷ rarer (spec.mulWeight
  // each, relative to 1 for + and −).
  function opWeights(spec) { const m = spec.mulWeight == null ? 0.4 : spec.mulWeight; return { '+': 1, '-': 1, '*': m, '/': m }; }
  function pickOp(w, ops, rand) {
    const list = ops.split('');
    const tot = list.reduce((t, o) => t + w[o], 0);
    let r = rand() * tot;
    for (const o of list) { if ((r -= w[o]) < 0) return o; }
    return list[list.length - 1];
  }
  // A random chain of `steps` forges from the tiles, each step's operation drawn with the weights and
  // each step building on the one before (the new tile is always one of the next pair). With useAll
  // the chain forges every tile into one. Returns the steps, or null if this draw found no legal chain.
  // `key` (optional): this operation is used at step `keyAt`, so every puzzle features a chosen operation.
  function randomChain(tiles, spec, rand, key, keyAt) {
    const w = opWeights(spec);
    const steps = spec.useAll ? tiles.length - 1 : spec.steps;
    let pool = tiles.slice();
    const out = [];
    let last = -1;   // index in pool of the tile made by the previous step
    for (let k = 0; k < steps; k++) {
      let done = false;
      for (let tries = 0; tries < 16 && !done; tries++) {
        const op = key && k === keyAt ? key : pickOp(w, spec.ops, rand);
        // With useAll, any two tiles may be forged (a final step joins the separate branches); otherwise
        // each step uses the tile the step before made, so every step counts toward the target.
        const i = last >= 0 && !(spec.useAll && rand() < 0.35) ? last : Math.floor(rand() * pool.length);
        let j = Math.floor(rand() * (pool.length - 1));
        if (j >= i) j++;
        const f = forge(pool[i], pool[j], op);
        if (!f.ok) continue;
        out.push({ a: f.a, b: f.b, op, r: f.r });
        const rest = pool.filter((_, x) => x !== i && x !== j);
        rest.push(f.r);
        pool = rest;
        last = pool.length - 1;
        done = true;
      }
      if (!done) return null;
    }
    return out;
  }

  // A puzzle for a level spec: { tiles, target, steps, total, wins, chains, solution, … }.
  // The intended solution is a random chain whose operations follow the level's weights (+ and −
  // equally often, × and ÷ rarer). Its target needs exactly spec.steps moves with any of the four
  // operations (no shorter route), or with useAll a chain that uses every tile, and it has at least
  // spec.minChains different winning positions one move before.
  function generate(spec, rand) {
    rand = rand || Math.random;
    const depth = spec.useAll ? spec.tiles - 1 : spec.steps;
    // Each puzzle features one operation, drawn with the weights before anything else, so + and −
    // lead equally often and × and ÷ less often, whatever the target range happens to favour.
    const key = pickOp(opWeights(spec), spec.ops, rand);
    for (let attempt = 0; attempt < 400; attempt++) {
      const tiles = deal(spec, rand);
      const a = analyse(tiles, spec.ops, depth, spec.useAll);
      for (let c = 0; c < 40; c++) {
        const chain = randomChain(tiles, spec, rand, attempt < 300 ? key : null, Math.floor(rand() * depth));
        if (!chain) continue;
        const target = chain[chain.length - 1].r;
        if (target < spec.targetMin || target > spec.targetMax || tiles.includes(target)) continue;
        if (!spec.useAll && a.first.get(target) !== spec.steps) continue;
        if ((a.chains.get(target) || 0) < spec.minChains) continue;
        if (rand() > targetWeight(target, spec.odd) / (1 + spec.odd / 2)) continue;
        return {
          level: spec.level, tiles, target, ops: spec.ops, useAll: spec.useAll,
          steps: chain.length, total: a.total, wins: a.wins.get(target), chains: a.chains.get(target) || 0, solution: chain,
        };
      }
    }
    throw new Error('generate: no puzzle found for level ' + spec.level);
  }

  // ---------- Timing and scoring ----------
  const FORGE_MS = 260;          // the forge animation (clock paused)
  const REVEAL_MS = 3000;        // a timed-out or skipped puzzle shows one solution this long
  const POINTS_PER_LEVEL = 10;   // a solve earns 10 x level points
  const TIDY = 0.5;              // +50% for a solve in the fewest possible steps
  const HEARTS = 3;
  const SOLVES_TO_UNLOCK = 8;
  const PRACTICE = { tiles: [2, 3, 4], target: 20, ops: '+-*/' };
  const PRACTICE_SPEC = { level: 0, tiles: 3, steps: 2, ops: '+-*/', notches: [0, 0, 0], targetMin: 20, targetMax: 20,
    odd: 0, useAll: false, hint: true, minChains: 1, clockS: 0, changes: [] };

  const starsFor = (p) => (!p.hint && !p.undo ? (p.tidy ? 3 : 2) : 1);

  // ---------- A run ----------
  // opts: { level, practice, rand, supply(spec) -> puzzle }.
  function create(opts) {
    const rand = opts.rand || Math.random;
    const practice = !!opts.practice;
    const supply = opts.supply || ((spec) => generate(spec, rand));
    let uid = 0;

    const g = {
      practice,
      level: practice ? 1 : opts.level || 1,
      spec: null,
      puzzle: null,
      slots: [],                 // tiles by position: { id, value, made } or null once forged away
      work: [],                  // the steps forged so far: { a, b, op, r, i, j }
      history: [],               // snapshots for undo
      first: -1, op: null,       // the current picks
      hintUsed: false, undoUsed: false, hintMove: null,
      clock: 0, budget: 0, timed: false, animLeft: 0,
      phase: 'play',             // play | solved | reveal | over
      phaseLeft: 0,
      hearts: HEARTS,
      score: 0, streak: 0,
      puzzleNo: 0, solvedHere: 0, readyFor: 0,
      over: false,
      playMs: 0,
      stats: { solved: 0, hints: 0, timeouts: 0, skips: 0, stars: 0, tidy: 0, solveSecs: 0, playSecs: 0, maxLevel: 1, bestStreak: 0, log: [] },
    };
    g.spec = practice ? PRACTICE_SPEC : Levels.levelSpec(g.level);
    g.stats.maxLevel = g.level;

    function load(p) {
      g.puzzle = p;
      g.slots = p.tiles.map((v) => ({ id: ++uid, value: v, made: false }));
      g.work = []; g.history = [];
      g.first = -1; g.op = null;
      g.hintUsed = false; g.undoUsed = false; g.hintMove = null;
      g.timed = !practice && g.spec.clockS > 0;
      g.budget = g.clock = g.timed ? g.spec.clockS : 0;
      g.animLeft = 0;
      g.playMs = 0;
      g.phase = 'play';
      g.puzzleNo++;
    }
    function newPuzzle() {
      if (practice) {
        const solution = solve(PRACTICE.tiles, PRACTICE.target, PRACTICE.ops, false, 2);
        load({ level: 0, tiles: PRACTICE.tiles.slice(), target: PRACTICE.target, ops: PRACTICE.ops, useAll: false, steps: 2, total: 0, wins: 0, chains: 1, solution });
      } else load(supply(g.spec));
    }

    const values = () => g.slots.filter(Boolean).map((s) => s.value);
    const live = () => g.slots.filter(Boolean).length;
    g.values = values;
    g.ops = () => g.spec.ops;

    function snapshot() { return { slots: g.slots.map((s) => (s ? { ...s } : null)), work: g.work.slice() }; }

    // Tap a tile (by slot). Returns { type: 'pick' | 'unpick' | 'forge' | 'bad' | 'ignored', … }.
    g.tapTile = function (slot) {
      if (g.phase !== 'play' || g.over) return { type: 'ignored' };
      const t = g.slots[slot];
      if (!t) return { type: 'ignored' };
      if (g.first === slot) { g.first = -1; g.op = null; return { type: 'unpick', slot }; }
      if (g.first < 0 || !g.op) { g.first = slot; return { type: 'pick', slot }; }
      return g.forgeSlots(g.first, slot, g.op);
    };
    // Pick an operator. A second operator replaces the first.
    g.tapOp = function (op) {
      if (g.phase !== 'play' || g.over || !g.spec.ops.includes(op)) return { type: 'ignored' };
      if (g.first < 0) return { type: 'needTile', op };
      g.op = op;
      return { type: 'op', op };
    };
    // Forge the tiles in slots i and j (i is the first picked: the new tile takes its place).
    g.forgeSlots = function (i, j, op) {
      if (g.phase !== 'play' || g.over || i === j || !g.slots[i] || !g.slots[j] || !g.spec.ops.includes(op)) return { type: 'ignored' };
      const f = forge(g.slots[i].value, g.slots[j].value, op);
      if (!f.ok) { g.first = i; g.op = op; return { type: 'bad', ...f, i, j }; }
      g.history.push(snapshot());
      const step = { a: f.a, b: f.b, op, r: f.r, i, j, ids: [g.slots[i].id, g.slots[j].id] };
      g.slots[i] = { id: ++uid, value: f.r, made: true };
      g.slots[j] = null;
      step.id = g.slots[i].id;
      g.work.push(step);
      g.first = -1; g.op = null; g.hintMove = null;
      g.animLeft = FORGE_MS;
      const events = [];
      const res = { type: 'forge', step, events };
      const left = live();
      if (f.r === g.puzzle.target && (!g.puzzle.useAll || left === 1)) solvedNow(events);
      else if (f.r === g.puzzle.target && g.puzzle.useAll) res.notAll = true;
      else if (left === 1) res.stuck = true;
      return res;
    };

    g.canUndo = () => g.phase === 'play' && g.history.length > 0;
    g.undo = function () {
      if (!g.canUndo()) return false;
      const s = g.history.pop();
      g.slots = s.slots; g.work = s.work;
      g.first = -1; g.op = null; g.hintMove = null;
      g.undoUsed = true;
      return true;
    };
    g.reset = function () {
      if (!g.canUndo()) return false;
      const s = g.history[0];
      g.history = [];
      g.slots = s.slots; g.work = s.work;
      g.first = -1; g.op = null; g.hintMove = null;
      g.undoUsed = true;
      return true;
    };

    // The first step of one shortest solution from the current tiles, as slots:
    // { i, j, op, step, reset } (reset: the current tiles could not reach the target, so they were put back).
    function nextMove() {
      let sol = solve(values(), g.puzzle.target, g.spec.ops, g.puzzle.useAll);
      let reset = false;
      if (!sol || !sol.length) {
        if (g.history.length) { const s = g.history[0]; g.history = []; g.slots = s.slots; g.work = s.work; g.undoUsed = true; }
        reset = true;
        sol = g.puzzle.solution;
      }
      const m = sol[0];
      // Find slots holding a and b (a different slot for each, even when a = b).
      const i = g.slots.findIndex((s) => s && s.value === m.a);
      const j = g.slots.findIndex((s, k) => s && k !== i && s.value === m.b);
      return { i, j, op: m.op, step: m, reset, left: sol.length };
    }
    g.canHint = () => g.phase === 'play' && !g.over && (practice || (g.spec.hint && !g.hintUsed));
    g.hint = function () {
      if (!g.canHint()) return null;
      const mv = nextMove();
      g.first = -1; g.op = null;
      g.hintMove = mv;
      if (!practice) {
        const lost = g.streak;
        g.hintUsed = true; g.stats.hints++;
        g.streak = 0;
        mv.lostStreak = lost;
      }
      return mv;
    };
    // Practice guide: the next move to highlight, without using up anything.
    g.guide = function () { return g.phase === 'play' ? nextMove() : null; };

    g.canSkip = () => g.phase === 'play' && !g.over && !practice && !g.spec.hint;
    g.skip = function () {
      if (!g.canSkip()) return [];
      const events = [];
      g.stats.skips++;
      fail('skip', events);
      return events;
    };

    function logPuzzle(entry) {
      g.stats.log.push(entry);
      return entry;
    }
    function opsUsed() { const o = { '+': 0, '-': 0, '*': 0, '/': 0 }; for (const s of g.work) o[s.op]++; return o; }

    function solvedNow(events) {
      const p = g.puzzle;
      const moves = g.work.length;
      const tidy = moves <= p.steps;
      const secs = g.playMs / 1000;
      let base = practice ? 0 : POINTS_PER_LEVEL * g.level;
      if (g.hintUsed) base /= 2;
      if (tidy) base *= 1 + TIDY;
      const bonus = practice || !g.timed ? 0 : g.level * Math.floor(g.clock);
      const points = Math.round(base + bonus);
      g.score += points;
      const doubled = !g.hintUsed && !practice && (() => { g.streak++; return g.streak >= 2 && (g.streak & (g.streak - 1)) === 0; })();
      g.stats.bestStreak = Math.max(g.stats.bestStreak, g.streak);
      const stars = starsFor({ hint: g.hintUsed, undo: g.undoUsed, tidy });
      g.phase = 'solved';
      const entry = logPuzzle({ level: g.level, steps: p.steps, moves, secs: Math.round(secs * 10) / 10, solved: true, hint: g.hintUsed, undo: g.undoUsed,
        tidy, stars, points, bonus, timed: g.timed, left: g.timed ? Math.floor(g.clock) : null, ops: opsUsed(), target: p.target });
      if (!practice) {
        g.stats.solved++; g.stats.stars += stars; g.stats.solveSecs += secs;
        if (tidy) g.stats.tidy++;
        g.solvedHere++;
      }
      events.push({ type: 'solved', puzzle: entry, points, bonus, streak: g.streak, doubled, shortest: p.steps, chain: g.work.slice() });
      if (practice) { g.over = true; events.push({ type: 'end', reason: 'practice' }); return; }
      if (g.solvedHere >= SOLVES_TO_UNLOCK && g.level < Levels.MAX_LEVEL && g.level + 1 > g.readyFor) {
        g.readyFor = g.level + 1;
        events.push({ type: 'ready', level: g.level + 1 });
      }
    }

    // A time-out or a skip: one heart, the streak, and a 3 s look at one solution.
    function fail(why, events) {
      const lost = g.streak;
      g.hearts--;
      g.streak = 0;
      if (why === 'timeout') g.stats.timeouts++;
      g.phase = 'reveal';
      g.phaseLeft = REVEAL_MS;
      g.first = -1; g.op = null; g.hintMove = null;
      const entry = logPuzzle({ level: g.level, steps: g.puzzle.steps, moves: g.work.length, secs: Math.round(g.playMs / 100) / 10, solved: false,
        hint: g.hintUsed, undo: g.undoUsed, tidy: false, stars: 0, points: 0, bonus: 0, timed: g.timed, left: 0, ops: opsUsed(), target: g.puzzle.target,
        timeout: why === 'timeout', skipped: why === 'skip' });
      events.push({ type: why, puzzle: entry, hearts: g.hearts, lostStreak: lost, solution: g.puzzle.solution });
      if (g.hearts <= 0) g.lastHeart = true;
    }

    // After a solved puzzle (or the reveal): the next puzzle, or the end of the run.
    g.next = function () {
      if (g.over) return false;
      if (g.phase === 'reveal' && g.hearts <= 0) { g.over = true; g.phase = 'over'; return false; }
      if (g.phase !== 'solved' && g.phase !== 'reveal') return false;
      newPuzzle();
      return true;
    };
    // Change level: the next puzzle comes from the new level (now, if mid-puzzle).
    g.setLevel = function (n) {
      if (g.over) return;
      g.level = n;
      g.spec = Levels.levelSpec(n);
      g.solvedHere = 0;
      g.stats.maxLevel = Math.max(g.stats.maxLevel, n);
      newPuzzle();
    };
    g.stop = function () { g.over = true; g.phase = 'over'; };

    // Advance the game by dt milliseconds. Returns the things that happened.
    g.step = function (dt) {
      const events = [];
      if (g.over) return events;
      if (g.phase === 'play') {
        if (g.animLeft > 0) { const used = Math.min(g.animLeft, dt); g.animLeft -= used; dt -= used; }
        if (dt <= 0) return events;
        g.playMs += dt;
        g.stats.playSecs += dt / 1000;
        if (g.timed) {
          g.clock = Math.max(0, g.clock - dt / 1000);
          if (g.clock <= 0) fail('timeout', events);
        }
      } else if (g.phase === 'reveal') {
        g.phaseLeft -= dt;
        if (g.phaseLeft <= 0) events.push({ type: 'revealDone', last: g.hearts <= 0 });
      }
      return events;
    };

    newPuzzle();
    return g;
  }

  const api = { create, forge, stepText, movesOf, solve, analyse, generate, randomChain, opWeights, deal, isPrime, targetWeight, starsFor, SIGN, MAX_VALUE,
    FORGE_MS, REVEAL_MS, POINTS_PER_LEVEL, TIDY, HEARTS, SOLVES_TO_UNLOCK, PRACTICE, PRACTICE_SPEC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ForgeEngine = api;
})(typeof self !== 'undefined' ? self : this);
