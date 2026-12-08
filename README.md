# Number Forge

A number puzzle game: you get a handful of number tiles and a 🎯 target. Pick a tile, an operation, then another tile, and the two forge into one new tile. Keep forging until a tile equals the target. Later levels bring more tiles, more steps, all four operations, a puzzle clock, big tiles, and finally "use every tile". It works offline once opened and installs on a phone like an app.

**Live app:** https://vinayakj009.github.io/number-forge/ · **All games:** https://vinayakj009.github.io/

## How to play

- **Phone:** tap a tile, an operation, then a second tile. Or drag one tile onto another and pick the operation from the small wheel.
- **Laptop:** keys 1 to 6 pick tiles by position, + − * / (and x) pick the operation, Backspace or Ctrl+Z undoes, Esc resets, H for a hint. Mouse clicks work too.
- **Rules:** every tile is a whole number from 1 to 9,999. Take away and share always use the bigger tile first; share must come out even (otherwise nothing happens, with no penalty).
- **↶ Undo and Reset** are free. **💡 Hint** (levels 1 to 30, one per puzzle) shows the first step of a shortest route from where you are, for half points and your streak. From level 31 the button is **⏭ Skip**, which costs a heart.
- **Run:** a series of puzzles at your level with ❤️❤️❤️. A time-out or a skip costs a heart and shows one solution for 3 s; the run ends with the last heart, or when you stop.
- **🔥 Streak:** puzzles solved in a row without a hint, skip or time-out. Streaks of 2, 4, 8, 16, 32 play the horns, as in Spelling Bee.
- **Score:** 10 × level per solve, halved with a hint, +50% for a **tidy solve** (fewest possible steps), plus level × whole seconds left on timed levels. Stars: ★ solved, ★★ no hint and no undo, ★★★ tidy as well.

## Levels

50 levels, all from one formula in `docs/levels.js` (`levelSpec`). The plan's ladder is a list of bands; the first level of each band brings its big change, and every other level takes one small seeded step (target range creeps up, less friendly targets, small tiles up to 10).

| Levels | What's new | Clock |
|---|---|---|
| 1 to 2 | 2 tiles, 1 step, +, targets to 10 | none |
| 3 to 5 | 3 tiles (one spare), − at 4, targets to 20 | none |
| 6 to 8 | 2 steps; 4 tiles from 8 | none |
| 9 to 10 | × arrives, targets to 30 | none |
| 11 to 14 | puzzle clock, targets to 60 | 45 s |
| 15 to 16 | 3 steps, 5 tiles | 60 s |
| 17 to 20 | ÷ arrives | 65 s |
| 21 to 27 | one big tile (10, 15, 20 or 25), targets to 200 | 70 s |
| 28 to 30 | 6 tiles | 75 s |
| 31 to 35 | 4 steps, 5 tiles, no hints (Skip instead), targets to 500 | 85 s |
| 36 to 40 | 6 tiles with two big ones (25, 50, 75, 100) | 90 s |
| 41 to 50 | use every tile (5 steps, 6 tiles), targets 101 to 999 | 110 s |

Every puzzle is generated: deal tiles, search every chain, and pick a target whose shortest route is exactly the level's number of steps (or, from 41, one that uses every tile). Below level 31 a target needs at least 3 different winning routes. Any valid chain counts; the game checks the tile, not a stored answer.

**Unlocking:** solve 8 puzzles at level N in one run to unlock level N+1. A popup offers **Go to level N+1** (Enter) or **Stay** (Esc); it ignores input for 0.5 s. Levels 11, 17, 31 and 41 explain the clock, share, no hints and "use every tile"; levels 10, 20, 30, 40 and 50 get a bigger celebration.

## Settings and stats

Settings: start level (unlocked only, with everything each level sets), sounds, reduce motion (instant forges), show the work list, install, reset stats, run setup again, version and offline status.

Stats: best score, highest level, best streak, puzzles solved, stars, tidy rate, hint rate, time-outs, average solve time by steps needed (1 to 5), how often each operation appears in your solutions, recent puzzles and a 30-day practice chart with daily streak.

## Files

- `docs/` is the whole app, served by GitHub Pages from `main` `/docs`. Plain HTML, CSS and JavaScript, no dependencies.
  - `levels.js`: the level formula. `engine.js`: forging rules, solver, puzzle generator, and a run (picks, undo, hints, skips, clock, hearts, score, unlocks), no DOM. `app.js`: screens, tiles, input, saving.
  - `sw.js`: service worker, scoped to `/number-forge/`, cache named `number-forge-<version>`.
  - Everything saved uses keys starting with `numberforge.`.
- `scripts/test.mjs`: checks the level ladder against the plan, the forging rules, the solver and the run engine; generates 200 puzzles per level and checks each one (solvable in exactly the level's steps and no fewer, whole-number results 1 to 9,999, exact division, target in range, no tile equal to the target, enough winning routes); then re-runs the plan's clock simulation on those puzzles. Typical must beat the clock on ≥ 88% and slow on ≥ 60% at every timed level. `node scripts/test.mjs 50` runs a quicker version.
- `scripts/build.mjs`: refreshes the offline file list and version in `docs/sw.js`.
- `scripts/icons.mjs`: draws the app icons.
- `server.js`: tiny local server (`node server.js`, then http://localhost:8088/).
- `PLAN.md`: the game plan.

**After changing anything in `docs/`, run `node scripts/build.mjs`**, otherwise installed apps keep the old cached version.
