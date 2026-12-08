// Checks the levels, the forging rules, the solver, the puzzle generator and the run engine, then
// re-runs the plan's clock simulation on the real generator (PLAN.md, "Why these clock numbers" and
// "Keeping every level survivable"). Exits with an error if anything breaks a rule.
//
//   node scripts/test.mjs            (200 puzzles per level)
//   node scripts/test.mjs 50         (quicker)
//
// The time model, per puzzle, for a typical adult:
//   3 s to read
//   + per step: the calculation (+ 2 s, − 2.5 s, × 3 s, ÷ 3.5 s; +0.5 s when the bigger number has
//     two digits, +1 s when it has three or more) and 1.2 s to tap it
//   + search: 1.5 s per halving of the search, 1.5 × log2(1 + chains / winning chains), where chains
//     counts every move sequence of the puzzle's length and winning chains those that hit the target
// Each attempt varies around that (log-normal, spread 0.5). The slow player takes 1.5 × as long.
// The typical player must beat the clock on >= 88% of puzzles (aim: about 91%) and the slow player
// on >= 60% (aim: about 70%), at every timed level.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Levels = require('../docs/levels.js');
const Engine = require('../docs/engine.js');

const PUZZLES = Number(process.argv[2]) || 200;
let bad = 0;
const fail = (where, why) => { if (bad++ < 40) console.error(`✗ ${where}: ${why}`); };
const S = Levels.levelSpec;

// ---------- Level ladder ----------
const opsRank = (o) => ['+', '+-', '+-*', '+-*/'].indexOf(o);
for (let n = 1; n <= 50; n++) {
  const s = S(n);
  if (s.tiles < 2 || s.tiles > 6) fail('L' + n, 'tiles outside 2 to 6');
  if (s.steps < 1 || s.steps > 5 || s.steps > s.tiles - 1) fail('L' + n, 'steps outside 1 to 5 or more than the tiles allow');
  if (opsRank(s.ops) < 0) fail('L' + n, 'unknown operation set ' + s.ops);
  if (s.small + s.big !== s.tiles) fail('L' + n, 'small + big tiles is not the tile count');
  if (n <= 20 && s.big) fail('L' + n, 'big tiles before level 21');
  if (n < 11 && s.clockS) fail('L' + n, 'clock before level 11');
  if (n >= 11 && !s.clockS) fail('L' + n, 'no clock from level 11');
  if ((n <= 30) !== s.hint) fail('L' + n, 'hints must be on to level 30 and off from 31');
  if ((n >= 41) !== s.useAll) fail('L' + n, '"use every tile" must be on from level 41 only');
  if (s.useAll && s.steps !== s.tiles - 1) fail('L' + n, '"use every tile" needs steps = tiles − 1');
  if (s.targetMin > s.targetMax) fail('L' + n, 'empty target range');
  if (n <= 5 && (s.steps > 1 || s.clockS || s.ops.length > 2)) fail('L' + n, 'levels 1 to 5 must stay easy');
  if (n > 1) {
    const p = S(n - 1);
    if (s.changes.length !== 1) fail('L' + n, 'each level takes exactly one step');
    if (opsRank(s.ops) < opsRank(p.ops)) fail('L' + n, 'operations went down');
    if (s.steps < p.steps) fail('L' + n, 'steps went down');
    if (s.targetMax < p.targetMax || s.targetMin < p.targetMin) fail('L' + n, 'target range went down');
    if (s.clockS < p.clockS) fail('L' + n, 'the clock shrank');
    if (s.odd < p.odd || s.smallMax < p.smallMax) fail('L' + n, 'numbers got friendlier');
    if (!Levels.levelNews(n)) fail('L' + n, 'no news for the level');
  }
}
// Fixed points from the plan's ladder.
const want = [[1, { tiles: 2, steps: 1, ops: '+' }], [3, { tiles: 3 }], [4, { ops: '+-' }], [6, { steps: 2 }], [8, { tiles: 4 }], [9, { ops: '+-*' }],
  [11, { clockS: 45 }], [15, { steps: 3, tiles: 5, clockS: 60 }], [17, { ops: '+-*/', clockS: 65 }], [21, { big: 1, clockS: 70 }], [28, { tiles: 6, clockS: 75 }],
  [31, { steps: 4, tiles: 5, hint: false, clockS: 85 }], [36, { tiles: 6, big: 2, clockS: 90 }], [41, { useAll: true, steps: 5, tiles: 6, clockS: 110 }]];
for (const [n, w] of want) for (const k in w) if (S(n)[k] !== w[k]) fail('L' + n, `${k} is ${S(n)[k]}, the plan says ${w[k]}`);
if (S(50).targetMin !== 101 || S(50).targetMax !== 999 || S(50).smallMax !== 10) fail('L50', 'level 50 limits do not match the plan (targets 101 to 999, small tiles to 10)');
if (S(1).targetMin !== 3 || S(2).targetMax !== 10) fail('L1', 'level 1 to 2 targets should be 3 to 10');

// ---------- Forging rules ----------
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const F = Engine.forge;
if (F(3, 8, '-').r !== 5 || F(3, 8, '-').a !== 8) fail('forge', '3 − 8 must become 8 − 3');
if (F(8, 8, '-').ok || F(8, 8, '-').reason !== 'zero') fail('forge', '8 − 8 must be refused (tiles stay above 0)');
if (F(17, 5, '/').ok || F(17, 5, '/').rem !== 2) fail('forge', '17 ÷ 5 must be refused with remainder 2');
if (F(5, 20, '/').r !== 4) fail('forge', '5 ÷ 20 must become 20 ÷ 5');
if (F(100, 100, '*').ok || F(100, 100, '*').reason !== 'big') fail('forge', 'results above 9,999 must be refused');
if (F(99, 101, '*').r !== 9999) fail('forge', '9,999 itself is allowed');
if (F(8, 25, '*').r !== 200 || F(7, 6, '+').r !== 13) fail('forge', 'basic + and × are wrong');

// ---------- Solver ----------
const sol1 = Engine.solve([3, 7, 8, 25, 50, 6], 147, '+-*/', false);
if (!sol1) fail('solve', 'no route to 147 from 3 7 8 25 50 6');
const replay = (tiles, sol) => { let v = tiles.slice(); for (const s of sol) { const i = v.indexOf(s.a); if (i < 0) return null; v.splice(i, 1); const j = v.indexOf(s.b); if (j < 0) return null; v.splice(j, 1); const f = F(s.a, s.b, s.op); if (!f.ok || f.r !== s.r) return null; v.push(s.r); } return v; };
if (sol1 && !(replay([3, 7, 8, 25, 50, 6], sol1) || []).includes(147)) fail('solve', 'the route to 147 does not replay');
if (Engine.solve([2, 3], 7, '+', false) !== null) fail('solve', '2 and 3 cannot make 7');
if (Engine.solve([2, 3, 4], 9, '+', false).length !== 2) fail('solve', '2 3 4 → 9 needs two steps');
if (Engine.solve([2, 3, 4], 7, '+', true) !== null) fail('solve', 'use-every-tile: 2 3 4 cannot make 7 with all tiles');
if (Engine.solve([2, 3, 4], 9, '+', true).length !== 2) fail('solve', 'use-every-tile: 2 + 3 + 4 = 9');

// ---------- Generator: every level, PUZZLES puzzles ----------
const byLevel = [];
const t0 = Date.now();
for (let n = 1; n <= 50; n++) {
  const s = S(n);
  const list = [];
  for (let k = 0; k < PUZZLES; k++) {
    const rand = Levels.rng(n * 100003 + k);
    let p;
    try { p = Engine.generate(s, rand); } catch (e) { fail('L' + n, e.message); break; }
    list.push(p);
    const where = `L${n} #${k} (${p.tiles.join(' ')} → ${p.target})`;
    if (p.tiles.length !== s.tiles) { fail(where, 'wrong tile count'); continue; }
    if (p.tiles.some((v) => !Number.isInteger(v) || v < 1)) fail(where, 'a tile is not a whole number from 1');
    if (p.tiles.filter((v) => v <= 10).length < s.small) fail(where, 'too few small tiles');
    if (s.big && p.tiles.filter((v) => s.bigSet.includes(v)).length < s.big) fail(where, 'big tiles missing');
    if (p.target < s.targetMin || p.target > s.targetMax) fail(where, `target outside ${s.targetMin} to ${s.targetMax}`);
    if (p.tiles.includes(p.target)) fail(where, 'a tile already equals the target');
    // Solvable in exactly the level's steps, and no fewer.
    if (!p.solution || p.solution.length !== s.steps) { fail(where, `solution has ${p.solution && p.solution.length} steps, level needs ${s.steps}`); continue; }
    const end = replay(p.tiles, p.solution);
    if (!end) { fail(where, 'the solution does not replay with legal moves'); continue; }
    if (s.useAll ? !(end.length === 1 && end[0] === p.target) : !end.includes(p.target)) fail(where, 'the solution does not reach the target');
    for (const st of p.solution) if (!Number.isInteger(st.r) || st.r < 1 || st.r > 9999) fail(where, 'a result outside whole numbers 1 to 9,999');
    for (const st of p.solution) if (st.op === '/' && st.a % st.b) fail(where, 'a division is not exact');
    if (!s.useAll && s.steps > 1 && Engine.solve(p.tiles, p.target, s.ops, false, s.steps - 1)) fail(where, 'a shorter route exists');
    if (!s.ops.split('').every((o) => '+-*/'.includes(o)) || p.solution.some((st) => !s.ops.includes(st.op))) fail(where, 'the solution uses an operation the level does not allow');
    if (p.chains < s.minChains) fail(where, `only ${p.chains} winning routes, level needs ${s.minChains}`);
    if (!(p.total > 0 && p.wins > 0 && p.wins <= p.total)) fail(where, 'chain counts are wrong');
  }
  byLevel[n] = list;
}
// Exact counts on one small case: 2 3 4 with + and × in 2 steps.
{
  const a = Engine.analyse([2, 3, 4], '+*', 2, false);
  // Firsts: 2+3 2×3 2+4 2×4 3+4 3×4 (6), each then 2 ways to forge the last two tiles: 12 sequences.
  if (a.total !== 12) fail('analyse', `2 3 4 (+ ×) should have 12 two-step sequences, got ${a.total}`);
  if (a.wins.get(20) !== 1 || a.chains.get(20) !== 1) fail('analyse', '20 is made once: (2 + 3) × 4');
  if (a.first.get(7) !== 1 || a.first.get(9) !== 2) fail('analyse', 'first depth of 7 is 1 and of 9 is 2');
}

// ---------- Run engine ----------
function fixed(tiles, target, ops = '+-*/', useAll = false) {
  const solution = Engine.solve(tiles, target, ops, useAll);
  return () => ({ level: 1, tiles: tiles.slice(), target, ops, useAll, steps: solution.length, total: 10, wins: 1, chains: 1, solution });
}
{
  const g = Engine.create({ level: 12, supply: fixed([2, 3, 4, 9], 20) });
  g.spec = { ...g.spec, ops: '+-*/' };
  if (!g.timed || g.clock !== 45) fail('engine', 'level 12 puzzles get a 45 s clock');
  if (g.tapTile(0).type !== 'pick') fail('engine', 'first tap picks a tile');
  if (g.tapTile(0).type !== 'unpick') fail('engine', 'tapping a picked tile again unpicks it');
  g.tapTile(0); g.tapOp('+'); g.tapOp('*');
  if (g.op !== '*') fail('engine', 'a second operator replaces the first');
  g.tapOp('+');
  const r1 = g.tapTile(1);
  if (r1.type !== 'forge' || g.slots[0].value !== 5 || g.slots[1] !== null) fail('engine', 'the new tile takes the first tile\'s place and the second slot empties');
  g.undo();
  if (!eq(g.values(), [2, 3, 4, 9]) || !g.undoUsed) fail('engine', 'undo puts the tiles back and is remembered');
  // 9 ÷ 2 is refused with no penalty.
  g.tapTile(3); g.tapOp('/'); const r2 = g.tapTile(0);
  if (r2.type !== 'bad' || r2.reason !== 'remainder' || g.hearts !== 3 || !eq(g.values(), [2, 3, 4, 9])) fail('engine', '9 ÷ 2 must be refused with no penalty');
  g.first = -1; g.op = null;
  // Solve: 2 + 3 = 5, 5 × 4 = 20 (two steps = tidy).
  g.step(10000);
  g.tapTile(0); g.tapOp('+'); g.tapTile(1); g.step(Engine.FORGE_MS);
  g.tapTile(0); g.tapOp('*'); const r3 = g.tapTile(2);
  const ev = r3.events.find((e) => e.type === 'solved');
  if (!ev) fail('engine', 'reaching the target solves the puzzle');
  else {
    // 10 x 12 = 120, tidy +50% = 180, + 12 x 35 s left = 420 -> 600.
    if (ev.points !== 180 + 12 * 35) fail('engine', `points ${ev.points}, expected ${180 + 12 * 35}`);
    if (ev.puzzle.stars !== 1) fail('engine', 'an undo caps the stars at 1');
    if (g.streak !== 1) fail('engine', 'a solve without a hint adds to the streak');
  }
}
{
  // Hints: half points, streak broken, one per puzzle, re-solved from the current tiles.
  const g = Engine.create({ level: 5, supply: fixed([1, 3, 4], 7) });
  g.streak = 3;
  const h = g.hint();
  if (!h || g.streak !== 0 || !g.hintUsed) fail('engine', 'a hint breaks the streak');
  if (g.hint()) fail('engine', 'only one hint per puzzle');
  const m = g.slots[h.i].value + g.slots[h.j].value;
  if (m !== 7 || h.op !== '+') fail('engine', 'the hint is the first step of a shortest solution');
  g.tapTile(h.i); g.tapOp(h.op); const r = g.tapTile(h.j);
  const ev = r.events.find((e) => e.type === 'solved');
  if (!ev || ev.points !== Math.round(10 * 5 / 2 * 1.5)) fail('engine', 'a hinted tidy solve earns half points, then +50%');
  if (ev && ev.puzzle.stars !== 1) fail('engine', 'a hinted solve earns 1 star');
}
{
  // A hint from a dead end puts the tiles back first.
  const g = Engine.create({ level: 8, supply: fixed([2, 3, 4, 9], 19) });
  g.spec = { ...g.spec, ops: '+-' };
  g.tapTile(0); g.tapOp('+'); g.tapTile(1);  // 5, 4, 9
  g.tapTile(0); g.tapOp('+'); g.tapTile(2);  // 9, 9 -> 9 + 9 = 18 is the most: stuck
  const h = g.hint();
  if (!h || !h.reset || g.values().length !== 4) fail('engine', 'a hint from a dead end resets the tiles');
}
{
  // Use every tile: hitting the target early does not count.
  const g = Engine.create({ level: 41, supply: fixed([2, 3, 4], 9, '+', true) });
  g.spec = { ...g.spec, ops: '+' };
  g.tapTile(1); g.tapOp('+'); const r = g.tapTile(2);                 // 7, 2
  if (r.events.length) fail('engine', 'use-every-tile: not solved with tiles left');
  g.tapTile(1); g.tapOp('+'); const r2 = g.tapTile(0);
  if (!r2.events.find((e) => e.type === 'solved')) fail('engine', 'use-every-tile: solved once all tiles are one');
}
{
  const g = Engine.create({ level: 41, supply: fixed([2, 3, 4], 5, '+-', true) });
  g.spec = { ...g.spec, ops: '+-' };
  g.tapTile(0); g.tapOp('+'); const r = g.tapTile(1); // 5 made with 4 left
  if (!r.notAll || r.events.length) fail('engine', 'use-every-tile: target with tiles left only says "use them all"');
}
{
  // Clock, hearts, timeouts and the end of the run.
  const g = Engine.create({ level: 20, supply: fixed([2, 3, 4, 9, 7], 99) });
  if (g.canHint() || !g.canSkip() === true) { /* level 20 has hints, no skip */ }
  if (!g.canHint() || g.canSkip()) fail('engine', 'level 20: hint yes, skip no');
  let ev = g.step(64990);
  if (ev.length) fail('engine', 'no timeout before the clock runs out');
  ev = g.step(20);
  if (!ev.find((e) => e.type === 'timeout') || g.hearts !== 2 || g.phase !== 'reveal') fail('engine', 'the clock running out costs a heart and reveals a solution');
  ev = g.step(Engine.REVEAL_MS);
  if (!ev.find((e) => e.type === 'revealDone')) fail('engine', 'the reveal lasts 3 s');
  g.next();
  g.step(65000); g.step(Engine.REVEAL_MS); g.next();
  g.step(65000);
  if (g.hearts !== 0) fail('engine', 'three time-outs take three hearts');
  g.step(Engine.REVEAL_MS);
  if (g.next() || !g.over) fail('engine', 'the run ends with the last heart');
}
{
  const g = Engine.create({ level: 31, supply: fixed([2, 3, 4, 9, 7], 99) });
  if (g.canHint() || !g.canSkip()) fail('engine', 'level 31: no hint, skip instead');
  const ev = g.skip();
  if (!ev.find((e) => e.type === 'skip') || g.hearts !== 2) fail('engine', 'skip costs a heart');
}
{
  // Animations pause the clock.
  const g = Engine.create({ level: 11, supply: fixed([2, 3, 4, 9], 20) });
  g.tapTile(0); g.tapOp('+'); g.tapTile(1);
  g.step(Engine.FORGE_MS);
  if (g.clock !== 45) fail('engine', 'the clock is paused during the forge animation');
}
{
  // Unlock after 8 solves at a level in one run.
  const g = Engine.create({ level: 3, supply: fixed([1, 3, 9], 4) });
  let ready = 0;
  for (let k = 0; k < 8; k++) {
    g.tapTile(0); g.tapOp('+'); const r = g.tapTile(1);
    if (r.events.find((e) => e.type === 'ready')) ready = k + 1;
    g.next();
  }
  if (ready !== 8 || g.readyFor !== 4) fail('engine', `level 4 should be earned on the 8th solve, got ${ready}`);
  if (g.streak !== 8 || g.stats.bestStreak !== 8) fail('engine', 'the streak counts clean solves');
}
{
  const g = Engine.create({ practice: true });
  if (g.timed || !eq(g.values(), [2, 3, 4]) || g.puzzle.target !== 20) fail('engine', 'the practice puzzle is 2 3 4 → 20, untimed');
  const m = g.guide();
  if (!m || m.left !== 2) fail('engine', 'the practice guide shows a 2-step route');
}

// ---------- Clock simulation on the real generator ----------
const STEP_S = { '+': 2, '-': 2.5, '*': 3, '/': 3.5 };
const READ_S = 3, TAP_S = 1.2, SEARCH_S = 1.5, SPREAD = 0.5, SLOW = 1.5;
function typicalSecs(p) {
  let t = READ_S;
  for (const s of p.solution) {
    const big = Math.max(s.a, s.b);
    t += STEP_S[s.op] + (big >= 100 ? 2 : big >= 10 ? 1 : 0) + TAP_S;
  }
  return t + SEARCH_S * Math.log2(1 + p.total / p.wins);
}
// Standard normal CDF.
function phi(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - q : q;
}
const beat = (median, clock) => (clock ? phi(Math.log(clock / median) / SPREAD) : 1);
const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
// Monte Carlo of unlocking: a run at the level, 8 solves before 3 misses.
function unlockRate(list, clock, scale, runs = 4000) {
  if (!clock) return 1;
  const rand = Levels.rng(99);
  const gauss = () => { const u = 1 - rand(), v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let ok = 0;
  for (let r = 0; r < runs; r++) {
    let solved = 0, miss = 0;
    while (solved < 8 && miss < 3) {
      const p = list[Math.floor(rand() * list.length)];
      if (typicalSecs(p) * scale * Math.exp(SPREAD * gauss()) < clock) solved++; else miss++;
    }
    if (solved === 8) ok++;
  }
  return ok / runs;
}
console.log('\nClock simulation (typical adult; slow player = 1.5x):');
console.log('Lvl  Steps Tiles Ops   Clock  Median  Typical  Slow   Unlock(typ)  Clock for 91%');
const rows = [];
for (let n = 1; n <= 50; n++) {
  const s = S(n), list = byLevel[n];
  if (!list || !list.length) continue;
  const secs = list.map(typicalSecs);
  const typ = secs.reduce((t, x) => t + beat(x, s.clockS), 0) / secs.length;
  const slow = secs.reduce((t, x) => t + beat(x * SLOW, s.clockS), 0) / secs.length;
  const unlock = unlockRate(list, s.clockS, 1);
  // The clock that would give the typical player exactly 91% here (for tuning; clocks only ever go up).
  let lo = 1, hi = 400;
  for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (secs.reduce((t, x) => t + beat(x, mid), 0) / secs.length < 0.91) lo = mid; else hi = mid; }
  const fit = Math.ceil(hi);
  rows.push({ n, typ, slow, med: median(secs), unlock, fit });
  console.log(`${String(n).padStart(3)}  ${String(s.steps).padStart(5)} ${String(s.tiles).padStart(5)} ${s.ops.padEnd(5)} ${(s.clockS ? s.clockS + ' s' : '–').padStart(5)}  ${median(secs).toFixed(1).padStart(5)} s ${(typ * 100).toFixed(1).padStart(6)}% ${(slow * 100).toFixed(1).padStart(5)}%  ${(unlock * 100).toFixed(1).padStart(5)}%  ${String(fit).padStart(8)} s`);
  if (s.clockS && typ < 0.88) fail('L' + n, `typical player beats the clock on only ${(typ * 100).toFixed(1)}% (needs 88%)`);
  if (s.clockS && slow < 0.6) fail('L' + n, `slow player beats the clock on only ${(slow * 100).toFixed(1)}% (needs 60%)`);
}
const timed = rows.filter((r) => S(r.n).clockS);
if (timed.length) {
  const avg = (k) => timed.reduce((t, r) => t + r[k], 0) / timed.length;
  console.log(`Timed levels 11 to 50: typical ${(avg('typ') * 100).toFixed(1)}% (aim about 91%), slow ${(avg('slow') * 100).toFixed(1)}% (aim about 70%), typical unlock ${(avg('unlock') * 100).toFixed(1)}% of runs (aim about 93%)`);
  console.log(`Median typical solve: L1 ${rows[0].med.toFixed(0)} s, L10 ${rows[9].med.toFixed(0)} s, L20 ${rows[19].med.toFixed(0)} s, L31 ${rows[30].med.toFixed(0)} s, L50 ${rows[49].med.toFixed(0)} s (plan: 8, 20, 31, 41, 55)`);
}
console.log(`\n${PUZZLES} puzzles per level generated and checked in ${((Date.now() - t0) / 1000).toFixed(1)} s.`);

if (bad) { console.error(`\n${bad} problem(s).`); process.exit(1); }
console.log('All checks passed.');
