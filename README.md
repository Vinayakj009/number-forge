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

50 levels, all from one formula in `docs/levels.js` (`levelSpec`). Each level is harder than the one below in exactly one way: **one more tile** (3 tiles at level 1, 4 at 8, 5 at 20, 6 at 32), **one tile's numbers go up a notch** (1–9 → 10–12 → 13–15 → 16–20 → 21–25 → 26–30 → 35–40 → 45–50 → 55–60 → 65–75 → 80–100; above 30 only multiples of 5), or, at level 41 only, **use every tile**. A seeded pseudo-random choice picks which tile grows, so the mix is a surprise but the same on every play.

- Steps: one tile is always spare below 41 (steps = tiles − 2); from 41 every tile is used (steps = tiles − 1).
- All four operations (+ − × ÷) are on every level, and all four buttons always show. The intended solution uses + and − equally often, × and ÷ less (weight 0.3 rising to 0.6 each, vs 1 for + and −): about + 44%, − 40%, × 9%, ÷ 7% over all levels.
- Targets grow geometrically from 3–20 at level 1 to 100–999 at level 50.
- Clock from level 11, sized by the simulation in `scripts/test.mjs` for about 91% of puzzles beaten by a typical player. Hints to level 30, then Skip (costs a heart).

| Level | Change | Tiles | Tile numbers | Steps | Targets | Clock |
|---|---|---|---|---|---|---|
| 1 | start | 3 | 1–9, 1–9, 1–9 | 1 | 3–20 | – |
| 2 | a tile → 10–12 | 3 | 1–9, 1–9, 10–12 | 1 | 3–22 | – |
| 3 | a tile → 10–12 | 3 | 1–9, 10–12, 10–12 | 1 | 3–23 | – |
| 4 | a tile → 13–15 | 3 | 1–9, 10–12, 13–15 | 1 | 3–25 | – |
| 5 | a tile → 16–20 | 3 | 1–9, 10–12, 16–20 | 1 | 3–28 | – |
| 6 | a tile → 13–15 | 3 | 1–9, 13–15, 16–20 | 1 | 3–30 | – |
| 7 | a tile → 16–20 | 3 | 1–9, 16–20, 16–20 | 1 | 3–32 | – |
| 8 | +1 tile | 4 | 1–9, 1–9, 16–20, 16–20 | 2 | 4–35 | – |
| 9 | a tile → 21–25 | 4 | 1–9, 1–9, 16–20, 21–25 | 2 | 4–38 | – |
| 10 | a tile → 21–25 | 4 | 1–9, 1–9, 21–25, 21–25 | 2 | 4–41 | – |
| 11 | a tile → 26–30 | 4 | 1–9, 1–9, 21–25, 26–30 | 2 | 4–44 | 45 s |
| 12 | a tile → 35–40 | 4 | 1–9, 1–9, 21–25, 35–40 | 2 | 5–48 | 45 s |
| 13 | a tile → 45–50 | 4 | 1–9, 1–9, 21–25, 45–50 | 2 | 5–52 | 45 s |
| 14 | a tile → 55–60 | 4 | 1–9, 1–9, 21–25, 55–60 | 2 | 6–56 | 45 s |
| 15 | a tile → 10–12 | 4 | 1–9, 10–12, 21–25, 55–60 | 2 | 6–61 | 45 s |
| 16 | a tile → 65–75 | 4 | 1–9, 10–12, 21–25, 65–75 | 2 | 7–66 | 45 s |
| 17 | a tile → 80–100 | 4 | 1–9, 10–12, 21–25, 80–100 | 2 | 7–72 | 45 s |
| 18 | a tile → 26–30 | 4 | 1–9, 10–12, 26–30, 80–100 | 2 | 8–78 | 45 s |
| 19 | a tile → 13–15 | 4 | 1–9, 13–15, 26–30, 80–100 | 2 | 8–84 | 45 s |
| 20 | +1 tile | 5 | 1–9, 1–9, 13–15, 26–30, 80–100 | 3 | 9–91 | 60 s |
| 21 | a tile → 16–20 | 5 | 1–9, 1–9, 16–20, 26–30, 80–100 | 3 | 10–99 | 60 s |
| 22 | a tile → 21–25 | 5 | 1–9, 1–9, 21–25, 26–30, 80–100 | 3 | 11–107 | 60 s |
| 23 | a tile → 35–40 | 5 | 1–9, 1–9, 21–25, 35–40, 80–100 | 3 | 12–116 | 60 s |
| 24 | a tile → 45–50 | 5 | 1–9, 1–9, 21–25, 45–50, 80–100 | 3 | 13–125 | 60 s |
| 25 | a tile → 55–60 | 5 | 1–9, 1–9, 21–25, 55–60, 80–100 | 3 | 14–136 | 60 s |
| 26 | a tile → 65–75 | 5 | 1–9, 1–9, 21–25, 65–75, 80–100 | 3 | 15–147 | 60 s |
| 27 | a tile → 80–100 | 5 | 1–9, 1–9, 21–25, 80–100, 80–100 | 3 | 16–159 | 60 s |
| 28 | a tile → 26–30 | 5 | 1–9, 1–9, 26–30, 80–100, 80–100 | 3 | 17–173 | 60 s |
| 29 | a tile → 35–40 | 5 | 1–9, 1–9, 35–40, 80–100, 80–100 | 3 | 19–187 | 60 s |
| 30 | a tile → 10–12 | 5 | 1–9, 10–12, 35–40, 80–100, 80–100 | 3 | 20–202 | 60 s |
| 31 | a tile → 45–50 | 5 | 1–9, 10–12, 45–50, 80–100, 80–100 | 3 | 22–219 | 65 s |
| 32 | +1 tile | 6 | 1–9, 1–9, 10–12, 45–50, 80–100, 80–100 | 4 | 24–237 | 80 s |
| 33 | a tile → 55–60 | 6 | 1–9, 1–9, 10–12, 55–60, 80–100, 80–100 | 4 | 26–257 | 80 s |
| 34 | a tile → 65–75 | 6 | 1–9, 1–9, 10–12, 65–75, 80–100, 80–100 | 4 | 28–279 | 80 s |
| 35 | a tile → 80–100 | 6 | 1–9, 1–9, 10–12, 80–100, 80–100, 80–100 | 4 | 30–302 | 80 s |
| 36 | a tile → 13–15 | 6 | 1–9, 1–9, 13–15, 80–100, 80–100, 80–100 | 4 | 33–327 | 80 s |
| 37 | a tile → 16–20 | 6 | 1–9, 1–9, 16–20, 80–100, 80–100, 80–100 | 4 | 35–354 | 80 s |
| 38 | a tile → 21–25 | 6 | 1–9, 1–9, 21–25, 80–100, 80–100, 80–100 | 4 | 38–383 | 80 s |
| 39 | a tile → 10–12 | 6 | 1–9, 10–12, 21–25, 80–100, 80–100, 80–100 | 4 | 42–415 | 80 s |
| 40 | a tile → 26–30 | 6 | 1–9, 10–12, 26–30, 80–100, 80–100, 80–100 | 4 | 45–450 | 80 s |
| 41 | use every tile | 6 | 1–9, 10–12, 26–30, 80–100, 80–100, 80–100 | 5 | 49–487 | 85 s |
| 42 | a tile → 35–40 | 6 | 1–9, 10–12, 35–40, 80–100, 80–100, 80–100 | 5 | 53–528 | 85 s |
| 43 | a tile → 45–50 | 6 | 1–9, 10–12, 45–50, 80–100, 80–100, 80–100 | 5 | 57–571 | 85 s |
| 44 | a tile → 13–15 | 6 | 1–9, 13–15, 45–50, 80–100, 80–100, 80–100 | 5 | 62–619 | 85 s |
| 45 | a tile → 16–20 | 6 | 1–9, 16–20, 45–50, 80–100, 80–100, 80–100 | 5 | 67–670 | 85 s |
| 46 | a tile → 55–60 | 6 | 1–9, 16–20, 55–60, 80–100, 80–100, 80–100 | 5 | 73–726 | 85 s |
| 47 | a tile → 21–25 | 6 | 1–9, 21–25, 55–60, 80–100, 80–100, 80–100 | 5 | 79–786 | 85 s |
| 48 | a tile → 10–12 | 6 | 10–12, 21–25, 55–60, 80–100, 80–100, 80–100 | 5 | 85–852 | 85 s |
| 49 | a tile → 26–30 | 6 | 10–12, 26–30, 55–60, 80–100, 80–100, 80–100 | 5 | 92–922 | 85 s |
| 50 | a tile → 13–15 | 6 | 13–15, 26–30, 55–60, 80–100, 80–100, 80–100 | 5 | 100–999 | 85 s |

Every puzzle is generated: deal tiles, search every chain, and pick a target whose shortest route is exactly the level's number of steps (or, from 41, one that uses every tile). Below level 31 a target needs at least 3 different winning routes. Any valid chain counts; the game checks the tile, not a stored answer.

**Unlocking:** solve 8 puzzles at level N in one run to unlock level N+1. A popup offers **Go to level N+1** (Enter) or **Stay** (Esc); it ignores input for 0.5 s. Levels 11, 31 and 41 explain the clock, no hints and "use every tile"; levels 8, 20 and 32 announce the new tile; levels 10, 20, 30, 40 and 50 get a bigger celebration.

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
