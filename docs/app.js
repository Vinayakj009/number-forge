/* Number Forge app: screens, tiles, operators, input, feedback, saving. The game rules live in
 * engine.js and levels.js. Plain JavaScript, no build step, works offline. */
(() => {
  'use strict';

  const Levels = window.ForgeLevels, Engine = window.ForgeEngine;
  const MAX_LEVEL = Levels.MAX_LEVEL;
  const STORE = 'numberforge.v1';            // every key this app saves starts with "numberforge."
  const RUN_KEY = 'numberforge.run';         // the run in progress, so closing the app doesn't lose it
  const RELOADS_KEY = 'numberforge.update-reloads';
  const HISTORY_DAYS = 60;
  const MAX_RUNS = 20, MAX_PUZZLES = 30;
  const POPUP_GUARD_MS = 500;                // the level-up popup ignores input this long
  const BIG_LEVELS = [10, 20, 30, 40, 50];
  const SOLVED_MS = 1500;                    // the solved card goes on by itself after this long
  const OPS = ['+', '-', '*', '/'];
  const SIGN = Engine.SIGN;

  const $ = (id) => document.getElementById(id);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const dayKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const todayKey = () => dayKey(new Date());
  const shortDate = (d) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const mins = (secs) => Math.round(secs / 60);
  const clockFmt = (s) => { s = Math.max(0, Math.ceil(s)); return s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : String(s); };
  const leftFmt = (s) => clockFmt(s) + (Math.ceil(s) >= 60 ? '' : ' s');
  const durFmt = (s) => (s >= 60 ? Math.floor(s / 60) + ' min ' + Math.round(s % 60) + ' s' : Math.round(s) + ' s');
  const playedFmt = (secs) => (secs <= 0 ? '0 min' : secs < 60 ? 'under 1 min' : mins(secs) + ' min');
  const numFmt = (n) => Number(n).toLocaleString('en-GB');
  const starStr = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
  const stepText = (s) => `${s.a} ${SIGN[s.op]} ${s.b} = ${s.r}`;

  // ---------- Saved state ----------
  function defaults() {
    return { v: 1, unlocked: 1, startLevel: null, best: 0, bestStreak: 0, stars: 0, solved: 0, runs: [], runCount: 0,
      puzzleLog: [], bySteps: {}, tot: { played: 0, solved: 0, tidy: 0, hints: 0, timeouts: 0, skips: 0 }, opsUse: { '+': 0, '-': 0, '*': 0, '/': 0 },
      dailySecs: {}, settings: { sound: true, motion: false, work: true }, onboarded: false };
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE));
      if (s && s.v === 1) {
        const d = defaults();
        return Object.assign(d, s, { settings: Object.assign(d.settings, s.settings), tot: Object.assign(d.tot, s.tot), opsUse: Object.assign(d.opsUse, s.opsUse) });
      }
    } catch (e) { /* fall through */ }
    return defaults();
  }
  let S = load();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ } }
  const startLevel = () => Math.min(S.unlocked, S.startLevel || S.unlocked);
  const calm = () => S.settings.motion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function pruneHistory() {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - HISTORY_DAYS);
    const c = dayKey(cutoff);
    for (const k of Object.keys(S.dailySecs)) if (k < c) delete S.dailySecs[k];
  }

  // ---------- Screens and the phone's back button ----------
  // The app keeps one extra "guard" history entry, so "back" lands on our popstate handler instead
  // of closing the app. We never call history.back() ourselves; only the back button removes it.
  let navPushed = false;
  function pushNav() { if (!navPushed) { history.pushState({ nf: 1 }, ''); navPushed = true; } }
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    if (id !== 'home') pushNav();
  }
  const isScreen = (id) => $(id).classList.contains('active');

  // ---------- Sound (generated, no files) ----------
  let actx = null;
  function audio() {
    if (!S.settings.sound) return null;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  function tone(freq, start, dur, type = 'sine', vol = 0.16) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + start;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // Brass-like note for the streak horns (as in Spelling Bee).
  function horn(freq, start, dur) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + start;
    const f = a.createBiquadFilter(), g = a.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(2600, t + 0.08);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.14, t + 0.05);
    g.gain.setValueAtTime(0.14, t + dur - 0.08); g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g).connect(a.destination);
    [1, 1.005, 0.5].forEach((m) => {
      const o = a.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = freq * m;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  const sfx = {
    pick: () => tone(620, 0, 0.05, 'triangle', 0.07),
    op: () => tone(760, 0, 0.05, 'triangle', 0.06),
    forge: () => { tone(440, 0, 0.06, 'triangle', 0.1); tone(660, 0.05, 0.1, 'triangle', 0.1); },
    bad: () => tone(200, 0, 0.18, 'square', 0.06),
    undo: () => tone(520, 0, 0.06, 'sine', 0.06),
    tick: () => tone(1000, 0, 0.04, 'sine', 0.06),
    solve: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, i * 0.07, 0.18, 'triangle')),
    miss: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.12, 0.2, 'triangle')),
    level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.18, 'triangle')),
    horns: () => { horn(392, 0, 0.22); horn(392, 0.25, 0.22); horn(523, 0.5, 0.6); },
    end: () => [523, 392, 330].forEach((f, i) => tone(f, i * 0.14, 0.25, 'triangle')),
  };

  // ---------- Feedback ----------
  function floatText(text, cls, at) {
    const el = document.createElement('span');
    el.className = cls; el.textContent = text;
    if (at) { el.style.left = at.x + 'px'; el.style.top = at.y + 'px'; }
    $('float').appendChild(el);
    setTimeout(() => el.remove(), 850);
  }
  function restartAnim(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  // Star burst (big one for a doubled streak), as in Spelling Bee.
  function celebrate(big, at) {
    if (calm()) return;
    const b = $('burst');
    const f = $('field').getBoundingClientRect();
    b.style.left = (at ? at.x : f.width / 2) + 'px';
    b.style.top = (at ? at.y : f.height / 2.6) + 'px';
    b.innerHTML = '';
    const bits = big ? ['🎺', '🎉', '🔥', '⭐', '🏆'] : ['⭐', '🌟', '✨'];
    const n = big ? 24 : 9;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      const ang = (Math.PI * 2 * i) / n;
      const dist = (big ? 130 : 60) + Math.random() * (big ? 60 : 25);
      s.textContent = pick(bits);
      s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      s.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      s.style.setProperty('--rot', Math.random() * 360 - 180 + 'deg');
      if (!big) s.style.fontSize = '20px';
      b.appendChild(s);
    }
    clearTimeout(celebrate.t);
    celebrate.t = setTimeout(() => (b.innerHTML = ''), 1200);
  }
  function setMessage(text, cls, ms) {
    const m = $('message');
    m.textContent = text;
    m.className = 'message ' + (cls || '');
    clearTimeout(setMessage.t);
    if (text) setMessage.t = setTimeout(() => { m.textContent = ''; m.className = 'message'; }, ms || (cls === 'big' ? 2200 : 1600));
  }

  // ---------- Puzzles ----------
  // Generating takes a few milliseconds (more on a slow phone at the top levels), so the next puzzle
  // is made while the player is still busy with the current one.
  let pre = null;   // { level, puzzle }
  function prefetch(level) {
    const run = () => { try { pre = { level, puzzle: Engine.generate(Levels.levelSpec(level)) }; } catch (e) { pre = null; } };
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 200);
  }
  function supply(spec) {
    let p;
    if (pre && pre.level === spec.level) { p = pre.puzzle; pre = null; } else p = Engine.generate(spec);
    // Never the same target twice in a row.
    for (let k = 0; k < 5 && RUN && RUN.g && RUN.g.puzzle && p.target === RUN.g.puzzle.target; k++) p = Engine.generate(spec);
    // The next one at this level, made while this one is played.
    setTimeout(() => { if (RUN && !RUN.practice) prefetch(RUN.g.level); }, 50);
    return p;
  }

  // ---------- A run ----------
  // RUN = { g: engine, practice, upTo, popup, popupAt, newUnlocks, pendingReady, bestBefore, streakBefore, solvedTimer, ending }
  let RUN = null;

  function startRun(practice) {
    const lvl = practice ? 1 : startLevel();
    RUN = {
      practice, upTo: 0, popup: 0, popupAt: 0, newUnlocks: [], pendingReady: 0, bestBefore: S.best, streakBefore: S.bestStreak,
      solvedTimer: 0, ending: false, g: null,
    };
    RUN.g = Engine.create({ level: lvl, practice, supply });
    $('upBtn').hidden = true;
    $('practiceNote').hidden = !practice;
    $('play').classList.toggle('practice', practice);
    $('field').classList.remove('paused-hide', 'revealing');
    $('float').innerHTML = ''; $('burst').innerHTML = '';
    $('solvedCard').hidden = true;
    closeWheel();
    setMessage('');
    show('play');
    lastFrame = performance.now();
    renderPuzzle(true);
    renderHud(true);
  }

  const anyOverlay = () => popupOpen() || askOpen();
  const running = () => RUN && RUN.g && !RUN.g.over && isScreen('play') && !document.hidden && !anyOverlay();

  // ---------- Drawing the puzzle ----------
  let lastIds = [];
  function renderPuzzle(fresh) {
    if (!RUN) return;
    const g = RUN.g, p = g.puzzle;
    $('targetNum').textContent = numFmt(p.target);
    $('target').classList.remove('hit');
    $('useAll').hidden = !p.useAll;
    const box = $('tiles');
    const n = g.slots.length;
    box.className = 'tiles n' + n;
    box.style.setProperty('--n', n);
    // One button per slot; rebuilt each time (at most six).
    // A hint lights up both tiles and the operation; the practice guide lights up one thing at a time.
    const hint = g.phase !== 'play' ? null : g.hintMove || (RUN.practice ? RUN.guide : null);
    const guide = !g.hintMove && RUN.practice;
    const lit = (i) => hint && (guide ? (g.first !== hint.i ? i === hint.i : g.op === hint.op && i === hint.j) : i === hint.i || i === hint.j);
    const litOp = (o) => hint && hint.op === o && (guide ? g.first === hint.i && g.op !== o : true);
    box.innerHTML = g.slots.map((t, i) => {
      if (!t) return `<button class="tile empty" tabindex="-1" aria-hidden="true"></button>`;
      const d = String(t.value).length;
      const cls = ['tile', t.made ? 'made' : '', g.first === i ? 'picked' : '', d >= 4 ? 'd4' : d === 3 ? 'd3' : '',
        lit(i) ? 'hinted' : '',
        fresh ? '' : lastIds.includes(t.id) ? '' : 'forged'].filter(Boolean).join(' ');
      return `<button class="${cls}" data-slot="${i}" aria-label="Tile ${numFmt(t.value)}${g.first === i ? ', picked' : ''}"><span class="key">${i + 1}</span>${numFmt(t.value)}</button>`;
    }).join('');
    lastIds = g.slots.filter(Boolean).map((t) => t.id);
    // Operators.
    const ops = g.spec.ops;
    $('opRow').innerHTML = OPS.filter((o) => ops.includes(o)).map((o) =>
      `<button class="opb${g.op === o ? ' on' : ''}${litOp(o) ? ' hinted' : ''}" data-op="${o}" aria-label="${Levels.OP_NAMES[o]}">${SIGN[o]}</button>`).join('');
    renderWork();
    renderButtons();
  }
  function renderWork(solution) {
    const g = RUN.g;
    const w = $('work');
    w.classList.toggle('off', !S.settings.work && !solution);
    const steps = solution || g.work;
    w.innerHTML = steps.map((s, k) => `<li class="${solution ? 'sol' : k === steps.length - 1 ? 'last' : ''}">${stepText(s)}</li>`).join('');
    w.scrollTop = w.scrollHeight;
  }
  function renderButtons() {
    const g = RUN.g;
    $('undoBtn').disabled = !g.canUndo();
    $('resetBtn2').disabled = !g.canUndo();
    const hb = $('hintBtn');
    if (RUN.practice) { hb.textContent = '💡 Hint'; hb.classList.remove('skip'); hb.disabled = g.phase !== 'play'; return; }
    if (g.spec.hint) { hb.textContent = g.hintUsed ? '💡 Used' : '💡 Hint'; hb.classList.remove('skip'); hb.disabled = !g.canHint(); }
    else { hb.textContent = '⏭ Skip'; hb.classList.add('skip'); hb.disabled = !g.canSkip(); }
  }
  function tileEl(slot) { return $('tiles').querySelector(`.tile[data-slot="${slot}"]`); }
  function centreOf(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect(), f = $('field').getBoundingClientRect();
    return { x: r.left - f.left + r.width / 2, y: r.top - f.top + r.height / 2 };
  }

  // ---------- Input ----------
  function tapTile(slot) {
    if (!running()) return;
    closeWheel();
    const g = RUN.g;
    const res = g.tapTile(slot);
    handle(res);
  }
  function tapOp(op) {
    if (!running()) return;
    closeWheel();
    const res = RUN.g.tapOp(op);
    if (res.type === 'needTile') { setMessage('Pick a tile first', ''); sfx.bad(); return; }
    if (res.type === 'op') { sfx.op(); renderPuzzle(); }
  }
  function handle(res) {
    const g = RUN.g;
    if (res.type === 'pick' || res.type === 'unpick') { sfx.pick(); renderPuzzle(); return; }
    if (res.type === 'bad') { onBad(res); return; }
    if (res.type !== 'forge') return;
    // The second tile flies onto the first, then the new tile pops in.
    const from = tileEl(res.step.j), to = tileEl(res.step.i);
    flyTile(from, to);
    sfx.forge();
    if (RUN.practice) RUN.guide = g.phase === 'play' ? g.guide() : null;
    renderPuzzle();
    if (res.notAll) setMessage(`${numFmt(g.puzzle.target)}! Now use the other tiles too`, '', 2200);
    else if (res.stuck) setMessage('No tiles left to forge: ↶ Undo or Reset', 'bad', 2200);
    else if (RUN.practice) practiceNote();
    renderHud();
    onEvents(res.events || []);
  }
  function flyTile(from, to) {
    if (!from || !to || calm()) return;
    const f = $('field').getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'fly';
    el.textContent = from.lastChild ? from.lastChild.textContent : '';
    Object.assign(el.style, { left: a.left - f.left + 'px', top: a.top - f.top + 'px', width: a.width + 'px', height: a.height + 'px' });
    $('field').appendChild(el);
    requestAnimationFrame(() => { el.style.transform = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(.7)`; el.style.opacity = '0.2'; });
    setTimeout(() => el.remove(), 280);
  }
  function onBad(res) {
    sfx.bad();
    const el = tileEl(res.j);
    restartAnim(el, 'shake');
    renderPuzzle();
    if (res.reason === 'remainder') {
      const b = $('opRow').querySelector('[data-op="/"]');
      if (b) { b.classList.add('note'); b.innerHTML = `rest ${res.rem}`; setTimeout(() => { if (RUN) renderPuzzle(); }, 1100); }
      setMessage(`${numFmt(res.a)} ÷ ${numFmt(res.b)} does not share evenly (leaves ${res.rem})`, 'bad');
    } else if (res.reason === 'zero') setMessage(`${numFmt(res.a)} − ${numFmt(res.b)} = 0: tiles stay above 0`, 'bad');
    else if (res.reason === 'big') setMessage('Too big: tiles stop at 9,999', 'bad');
  }
  function undo() {
    if (!running() || !RUN.g.undo()) return;
    sfx.undo(); closeWheel();
    if (RUN.practice) RUN.guide = RUN.g.guide();
    renderPuzzle(true); if (RUN.practice) practiceNote();
  }
  function reset() {
    if (!running() || !RUN.g.reset()) return;
    sfx.undo(); closeWheel();
    if (RUN.practice) RUN.guide = RUN.g.guide();
    renderPuzzle(true); if (RUN.practice) practiceNote();
  }
  function hintOrSkip() {
    if (!running()) return;
    const g = RUN.g;
    closeWheel();
    if (RUN.practice) { RUN.guide = g.guide(); renderPuzzle(); practiceNote(); return; }
    if (g.spec.hint) {
      const mv = g.hint();
      if (!mv) return;
      renderPuzzle(mv.reset);
      const t = `${numFmt(mv.step.a)} ${SIGN[mv.op]} ${numFmt(mv.step.b)}`;
      setMessage(mv.reset ? `That path can't reach ${numFmt(g.puzzle.target)}. From the start, try ${t}` : `Try ${t} (half points)`, '', 3200);
      renderHud();
    } else {
      ask({ emoji: '⏭', title: 'Skip this puzzle?', text: 'A skip costs a heart and your streak. You will see one way to solve it.', yes: 'Keep trying', no: 'Skip (−1 ❤️)' }, (keep) => {
        if (keep || !RUN) return;
        onEvents(RUN.g.skip());
      });
    }
  }

  // Drag one tile onto another: a small operator wheel opens next to the tile it landed on.
  let drag = null;
  function startDrag(e, slot) {
    drag = { slot, x: e.clientX, y: e.clientY, moved: false, ghost: null, id: e.pointerId };
  }
  function moveDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 12) return;
    if (!drag.moved) {
      drag.moved = true;
      const g = RUN.g;
      if (g.first !== drag.slot) { g.first = drag.slot; g.op = null; renderPuzzle(); }
      const el = document.createElement('div');
      el.className = 'drag-ghost';
      el.textContent = numFmt(g.slots[drag.slot].value);
      document.body.appendChild(el);
      drag.ghost = el;
      const src = tileEl(drag.slot); if (src) src.classList.add('dragging');
    }
    drag.ghost.style.left = e.clientX + 'px';
    drag.ghost.style.top = e.clientY + 'px';
  }
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.ghost) d.ghost.remove();
    if (!d.moved || !running()) { if (d.moved && RUN) renderPuzzle(); return; }
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const t = under && under.closest('.tile[data-slot]');
    const j = t ? Number(t.dataset.slot) : -1;
    if (j < 0 || j === d.slot) { renderPuzzle(); return; }
    openWheel(d.slot, j);
  }
  function openWheel(i, j) {
    const g = RUN.g;
    const w = $('opWheel');
    w.innerHTML = OPS.filter((o) => g.spec.ops.includes(o)).map((o) => `<button class="opb" data-op="${o}" aria-label="${Levels.OP_NAMES[o]}">${SIGN[o]}</button>`).join('');
    const c = centreOf(tileEl(j));
    w.style.left = c.x + 'px'; w.style.top = c.y - 20 + 'px';
    w.hidden = false;
    w.dataset.i = i; w.dataset.j = j;
    renderPuzzle();
  }
  function closeWheel() { $('opWheel').hidden = true; }

  // ---------- Practice ----------
  function practiceNote() {
    const g = RUN.g, m = RUN.guide;
    let t = '';
    if (g.phase !== 'play') t = '';
    else if (!m) t = 'Reach the target!';
    else if (g.first !== m.i) t = `Tap ${numFmt(m.step.a)}`;
    else if (g.op !== m.op) t = `Now tap ${SIGN[m.op]}`;
    else t = `Now tap ${numFmt(m.step.b)}`;
    $('practiceNote').textContent = t;
  }

  // ---------- Events from the engine ----------
  function onEvents(events) {
    for (const e of events) {
      if (e.type === 'solved') onSolved(e);
      else if (e.type === 'ready') onReady(e.level);
      else if (e.type === 'timeout' || e.type === 'skip') onFail(e);
      else if (e.type === 'revealDone') afterReveal();
      else if (e.type === 'end' && RUN && RUN.practice) { const run = RUN; setTimeout(() => { if (RUN === run) finishRun('practice'); }, 1400); }
    }
  }

  function onSolved(e) {
    const g = RUN.g;
    renderPuzzle();
    const goal = g.slots.findIndex((t) => t && t.value === g.puzzle.target);
    const el = tileEl(goal);
    if (el) el.classList.add('goal');
    $('target').classList.add('hit');
    if (!RUN.practice) recordPuzzle(e.puzzle);
    renderHud(true);
    if (e.doubled) {
      sfx.horns(); celebrate(true);
      setMessage(`🎺 ${e.streak} in a row! 🎺`, 'big');
      restartAnim($('streak'), 'boom');
    } else {
      sfx.solve(); celebrate(false, centreOf(el));
      setMessage(pick(['Forged it!', 'Great job!', 'Super!', 'Nailed it!', 'Well done!', 'Brilliant!', 'Bullseye!']), 'good');
    }
    if (RUN.practice) { $('practiceNote').textContent = 'You did it! 🎉'; return; }
    const run = RUN;
    setTimeout(() => {
      if (RUN !== run || g.phase !== 'solved') return;
      const p = e.puzzle;
      $('solvedStars').textContent = starStr(p.stars);
      $('solvedTitle').textContent = p.stars === 3 ? 'Perfect forge!' : p.tidy ? 'Tidy solve!' : 'Forged!';
      $('solvedPoints').textContent = `+${numFmt(e.points)} points` + (e.bonus ? ` (${numFmt(e.bonus)} time bonus)` : '') + (p.hint ? ' · hint: half points' : '');
      $('solvedChain').innerHTML = e.chain.map(stepText).join('<br>');
      $('solvedShort').textContent = e.chain.length > e.shortest ? `Shortest: ${e.shortest} step${e.shortest === 1 ? '' : 's'}` : '';
      $('solvedCard').hidden = false;
      RUN.solvedTimer = setTimeout(() => { if (RUN === run) continueAfterSolve(); }, SOLVED_MS);
    }, calm() ? 200 : 650);
  }
  function continueAfterSolve() {
    if (!RUN || RUN.g.phase !== 'solved' || anyOverlay()) return;
    clearTimeout(RUN.solvedTimer);
    $('solvedCard').hidden = true;
    if (RUN.pendingReady) { const l = RUN.pendingReady; RUN.pendingReady = 0; openPopup(l); return; }
    nextPuzzle();
  }
  function nextPuzzle() {
    if (!RUN.g.next()) { if (RUN.g.over) finishRun('hearts'); return; }
    $('field').classList.remove('revealing');
    setMessage('');
    RUN.guide = null;
    lastFrame = performance.now();
    renderPuzzle(true); renderHud(true);
  }
  // Time-out or skip: the tiles go back and one solution shows for 3 s.
  function onFail(e) {
    const g = RUN.g;
    recordPuzzle(e.puzzle);
    sfx.miss();
    restartAnim($('hearts'), 'hit');
    g.slots = g.puzzle.tiles.map((v, i) => ({ id: -1 - i, value: v, made: false }));
    renderPuzzle(true);
    renderWork(e.solution);
    $('field').classList.add('revealing');
    setMessage((e.type === 'timeout' ? "Time's up! " : 'Skipped. ') + 'One way to do it:', 'bad', 3000);
    renderHud(true);
    if (e.hearts <= 0) RUN.ending = true;
  }
  function afterReveal() {
    if (!RUN) return;
    if (RUN.g.hearts <= 0) { finishRun('hearts'); return; }
    nextPuzzle();
  }

  // The run has earned the next level (8 solves).
  function onReady(level) {
    if (level > S.unlocked) {
      S.unlocked = level;
      if (S.startLevel && S.startLevel >= level - 1) S.startLevel = null; // keep starting at the top
      save();
      RUN.newUnlocks.push(level);
      RUN.pendingReady = level; // the popup opens after the solved card
    } else if (level > RUN.g.level) {
      RUN.upTo = level; // already unlocked before: offer it quietly
    }
  }
  function goUp(level) {
    RUN.g.setLevel(level);
    RUN.upTo = 0;
    lastFrame = performance.now();
    $('solvedCard').hidden = true;
    renderPuzzle(true); renderHud(true);
  }

  // ---------- HUD ----------
  let lastShownSec = -1;
  function renderHud(force) {
    if (!RUN) return;
    const g = RUN.g;
    $('timer').hidden = !g.timed;
    $('noClock').hidden = g.timed || RUN.practice;
    if (g.timed) {
      const sec = Math.ceil(g.clock);
      if (sec !== lastShownSec || force) {
        $('timerText').textContent = clockFmt(g.clock);
        if (sec <= 5 && sec > 0 && sec < lastShownSec && g.phase === 'play') sfx.tick();
        lastShownSec = sec;
      }
      const bar = $('timerBar');
      bar.style.width = Math.max(0, Math.min(1, g.clock / g.budget)) * 100 + '%';
      bar.classList.toggle('low', g.clock < g.budget * 0.3 && g.clock >= 8);
      bar.classList.toggle('critical', g.clock < 8);
      bar.classList.toggle('paused', g.phase !== 'play' || g.animLeft > 0);
    }
    $('scoreText').textContent = numFmt(g.score);
    $('hearts').textContent = '❤️'.repeat(Math.max(0, g.hearts)) + '🤍'.repeat(Engine.HEARTS - Math.max(0, g.hearts));
    $('hearts').setAttribute('aria-label', `${g.hearts} heart${g.hearts === 1 ? '' : 's'} left`);
    $('streakNum').textContent = g.streak;
    $('streak').classList.toggle('hot', g.streak >= 2);
    $('levelBadge').textContent = RUN.practice ? 'Try' : 'L' + g.level;
    const up = $('upBtn');
    up.hidden = !RUN.upTo;
    if (RUN.upTo) up.textContent = '↑ Level ' + RUN.upTo;
    const need = Engine.SOLVES_TO_UNLOCK;
    $('puzzleNote').textContent = g.level >= MAX_LEVEL || g.readyFor > g.level ? `Solved ${g.solvedHere}` : `${Math.min(g.solvedHere, need)}/${need} to level ${g.level + 1}`;
    renderButtons();
  }

  // ---------- Saving results ----------
  function recordPuzzle(p) {
    S.tot.played++;
    if (p.hint) S.tot.hints++;
    if (p.timeout) S.tot.timeouts++;
    if (p.skipped) S.tot.skips++;
    if (p.solved) {
      S.solved++; S.tot.solved++; S.stars += p.stars;
      if (p.tidy) S.tot.tidy++;
      const z = S.bySteps[p.steps] || (S.bySteps[p.steps] = { n: 0, secs: 0, best: null });
      z.n++; z.secs += p.secs;
      if (z.best == null || p.secs < z.best) z.best = p.secs;
      for (const o of OPS) S.opsUse[o] += p.ops[o] || 0;
    }
    S.puzzleLog.unshift({ at: Date.now(), level: p.level, target: p.target, steps: p.steps, moves: p.moves, secs: p.secs, stars: p.stars, solved: p.solved, timeout: !!p.timeout, skipped: !!p.skipped });
    S.puzzleLog.length = Math.min(S.puzzleLog.length, MAX_PUZZLES);
    if (RUN && RUN.g.streak > S.bestStreak) S.bestStreak = RUN.g.streak;
    if (RUN && RUN.g.score > S.best) S.best = RUN.g.score;
    save();
  }
  function runResult() {
    const g = RUN.g, st = g.stats;
    return { at: Date.now(), score: g.score, level: st.maxLevel, solved: st.solved, hints: st.hints, timeouts: st.timeouts, skips: st.skips,
      streak: st.bestStreak, stars: st.stars, secs: Math.round(st.playSecs), avg: st.solved ? Math.round((st.solveSecs / st.solved) * 10) / 10 : null };
  }
  function recordRun(r) {
    S.runs.unshift(r);
    S.runs.length = Math.min(S.runs.length, MAX_RUNS);
    S.runCount++;
    if (r.score > S.best) S.best = r.score;
    if (r.streak > S.bestStreak) S.bestStreak = r.streak;
    save();
  }
  // Keep the run in progress on the phone, so a closed app still counts its score.
  function saveRunSnapshot() {
    try {
      if (RUN && !RUN.practice && !RUN.g.over && RUN.g.stats.playSecs >= 1) localStorage.setItem(RUN_KEY, JSON.stringify(runResult()));
      else localStorage.removeItem(RUN_KEY);
    } catch (e) { /* ignore */ }
  }

  function finishRun(reason) {
    if (!RUN) return;
    const g = RUN.g;
    g.stop();
    clearTimeout(RUN.solvedTimer);
    closePopup();
    closeWheel();
    $('solvedCard').hidden = true;
    const r = runResult();
    const { practice, bestBefore, streakBefore } = RUN;
    const newUnlocks = RUN.newUnlocks.slice();
    RUN = null;
    try { localStorage.removeItem(RUN_KEY); } catch (e) { /* ignore */ }
    if (practice) { S.onboarded = true; save(); }
    else recordRun(r);
    if (reason !== 'practice') sfx.end();
    renderSummary(r, { practice, reason, newUnlocks,
      newBest: !practice && r.score > bestBefore && r.score > 0,
      newStreak: !practice && r.streak > streakBefore && r.streak >= 2 });
    show('summary');
  }

  function renderSummary(r, o) {
    $('summary').classList.toggle('practice', o.practice);
    $('sumEmoji').textContent = o.practice ? '👍' : o.newBest ? '🏆' : o.reason === 'stopped' ? '🛑' : '💔';
    $('sumTitle').textContent = o.practice ? 'Practice done!' : o.reason === 'stopped' ? 'Run stopped' : 'Out of hearts';
    $('sumScore').textContent = numFmt(r.score);
    $('sumScore').parentElement.hidden = o.practice;
    const badges = [];
    if (o.newBest) badges.push('New best score!');
    if (o.newStreak) badges.push(`New best streak: ${r.streak}!`);
    for (const l of o.newUnlocks) badges.push(`Level ${l} unlocked`);
    if (o.practice) badges.push('You are ready to play');
    $('sumBadges').innerHTML = badges.map((b) => `<span>${b}</span>`).join('');
    $('sumSolved').textContent = r.solved;
    $('sumLevel').textContent = r.level;
    $('sumAvg').textContent = r.avg == null ? '–' : durFmt(r.avg);
    $('sumMiss').textContent = `${r.hints} · ${r.timeouts}` + (r.skips ? ` · ${r.skips} skip${r.skips === 1 ? '' : 's'}` : '');
    $('sumStreak').textContent = '🔥 ' + r.streak;
    $('sumStars').textContent = r.stars + ' ★';
    $('againBtn').textContent = o.practice ? "Let's play ▶" : 'Play again ▶';
    for (const id of ['sumLevel', 'sumAvg', 'sumMiss', 'sumStreak', 'sumStars']) $(id).parentElement.hidden = o.practice;
  }

  // ---------- Level-up popup ----------
  const popupOpen = () => $('levelOverlay').classList.contains('active');
  function openPopup(level) {
    RUN.popup = level;
    RUN.popupAt = performance.now();
    const big = BIG_LEVELS.includes(level);
    const cur = RUN.g.level;
    const s = Levels.levelSpec(level);
    $('levelOverlay').classList.toggle('big', big);
    $('lvlEmoji').textContent = big ? '🎺🏆🎺' : '🎉';
    $('lvlTitle').textContent = big ? `Level ${level}! Amazing!` : `Level ${level} unlocked!`;
    const news = Levels.levelNews(level);
    let text = news ? `What's new: ${news}.` : '';
    let ex = '';
    if (level === Levels.CLOCK_LEVEL) {
      text = `New: a puzzle clock. Each puzzle gets ${s.clockS} s; the time left is bonus points. If it runs out you see one solution and lose a heart.`;
      ex = '<div class="demo-clock"><div></div></div>';
    } else if (level === Levels.DIVIDE_LEVEL) {
      text = `New: share (÷). It only works when it shares evenly: the bigger tile goes first, whichever you tap first.`;
      ex = '<div class="mini-forge"><span class="mini-t">12</span><span class="mini-o">÷</span><span class="mini-t">3</span><span class="mini-eq">→</span><span class="mini-t made">4</span></div>' +
        '<div class="mini-note">12 ÷ 5 leaves 2, so nothing happens</div>';
    } else if (level === Levels.NO_HINT_LEVEL) {
      text = 'New: four steps and no hints. Stuck? Skip shows one way to do it, but costs a heart.';
      ex = '<div class="mini-forge"><span class="mini-t">💡</span><span class="mini-eq">→</span><span class="mini-t">⏭</span></div>';
    } else if (level === Levels.USE_ALL_LEVEL) {
      text = 'New: use every tile. The target only counts when all the tiles have been forged into one.';
      ex = '<div class="mini-forge demo-all"><span class="mini-t">3</span><span class="mini-t">4</span><span class="mini-t">5</span></div><div class="mini-forge"><span class="mini-t made demo-all-res">🎯 35</span></div>';
    }
    $('lvlText').textContent = text;
    $('lvlExample').innerHTML = ex;
    $('lvlExample').hidden = !ex;
    $('lvlGo').textContent = `Go to level ${level}`;
    $('lvlStay').textContent = `Stay on level ${cur}`;
    const ov = $('levelOverlay');
    ov.classList.add('active', 'wait');
    setTimeout(() => ov.classList.remove('wait'), POPUP_GUARD_MS);
    if (document.activeElement) document.activeElement.blur();
    if (big) sfx.horns(); else setTimeout(sfx.level, 150);
  }
  function closePopup() { $('levelOverlay').classList.remove('active', 'wait', 'big'); }
  function popupReady() { return popupOpen() && performance.now() - RUN.popupAt >= POPUP_GUARD_MS; }
  function popupChoose(go) {
    if (!popupReady()) return;
    const level = RUN.popup;
    closePopup();
    RUN.popup = 0;
    if (go) goUp(level);
    else { RUN.upTo = level; nextPuzzle(); } // stay: a small "↑ Level N" button lets them go later
    renderHud(true);
    lastFrame = performance.now();
  }

  // ---------- Yes / No popup ----------
  let askCb = null;
  const askOpen = () => $('askOverlay').classList.contains('active');
  function ask({ emoji, title, text, yes, no }, cb) {
    $('askEmoji').textContent = emoji || '';
    $('askTitle').textContent = title;
    $('askText').textContent = text || '';
    $('askYes').textContent = yes;
    $('askNo').textContent = no || '';
    $('askNo').hidden = !no;
    askCb = cb || null;
    $('askOverlay').classList.add('active');
    $('field').classList.add('paused-hide');
    if (document.activeElement) document.activeElement.blur();
  }
  function answer(yes) {
    $('askOverlay').classList.remove('active');
    $('field').classList.remove('paused-hide');
    lastFrame = performance.now();
    const cb = askCb; askCb = null;
    if (cb) cb(yes);
    if (updateReady) applyUpdate();
  }
  // Leaving a run always asks first ("Keep playing" is the big default).
  function confirmLeave() {
    if (askOpen()) return;
    if (!isScreen('play') || !RUN) { goHome(); return; }
    if (RUN.ending) return;
    const g = RUN.g;
    ask({
      emoji: '🛑', title: 'Stop playing?',
      text: RUN.practice ? 'The practice is paused.' : g.timed && g.phase === 'play' ? `The game is paused. ${leftFmt(g.clock)} left on the clock.` : 'The game is paused.',
      yes: 'Keep playing', no: 'Stop',
    }, (keep) => {
      if (keep) return;
      if (RUN.practice) { RUN = null; S.onboarded = true; save(); goHome(); }
      else finishRun('stopped');
    });
  }

  // ---------- Main loop ----------
  let lastFrame = performance.now();
  let activeMs = 0, unsavedSecs = 0;
  function tick() {
    requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min(now - lastFrame, 100); // a long stall (e.g. a slow phone) never jumps the game
    lastFrame = now;
    if (!running()) return;
    // Daily play time: counts only while actually playing.
    activeMs += dt;
    if (activeMs >= 1000) {
      const whole = Math.floor(activeMs / 1000);
      activeMs -= whole * 1000;
      const k = todayKey();
      S.dailySecs[k] = (S.dailySecs[k] || 0) + whole;
      if ((unsavedSecs += whole) >= 5) { unsavedSecs = 0; save(); saveRunSnapshot(); }
    }
    onEvents(RUN.g.step(dt));
    if (RUN) renderHud();
  }

  document.addEventListener('visibilitychange', () => {
    lastFrame = performance.now();
    if (document.hidden) {
      save(); saveRunSnapshot();
      if (isScreen('play') && RUN && !RUN.g.over && !askOpen()) $('field').classList.add('paused-hide');
      return;
    }
    if (isScreen('play') && RUN && !RUN.g.over && !askOpen() && !popupOpen()) {
      // Back from the background in the middle of a run: the puzzle stays hidden until the player is ready.
      const g = RUN.g;
      ask({ emoji: '⏸️', title: 'Paused', text: RUN.practice || !g.timed || g.phase !== 'play' ? 'Ready when you are.' : `${leftFmt(g.clock)} left on the clock.`, yes: 'Continue ▶' });
    } else if (!askOpen()) $('field').classList.remove('paused-hide');
  });
  window.addEventListener('pagehide', () => { save(); saveRunSnapshot(); });

  // ---------- Home ----------
  function goHome() {
    closePopup();
    if (RUN) clearTimeout(RUN.solvedTimer);
    RUN = null;
    renderHome();
    show('home');
    if (updateReady) applyUpdate();
  }
  function renderHome() {
    const lvl = startLevel();
    $('homeLevel').textContent = lvl;
    $('homeLevelNote').textContent = lvl < S.unlocked ? `Chosen in settings · highest is ${S.unlocked}` : S.unlocked > 1 ? 'Your highest level' : '';
    $('statBest').textContent = numFmt(S.best);
    $('statHigh').textContent = S.unlocked;
    $('statStreak').textContent = S.bestStreak;
    $('statStars').textContent = numFmt(S.stars);
    $('statToday').textContent = 'Today: ' + playedFmt(S.dailySecs[todayKey()] || 0) + ' played';
  }

  // ---------- Settings ----------
  let pickShown = null;
  const opsText = (ops) => ops.split('').map((o) => SIGN[o]).join(' ');
  const ROWS = [
    ['Tiles', (s) => `${s.tiles}` + (s.big ? ` (${s.big} big)` : '')],
    ['Steps needed', (s) => (s.useAll ? `${s.steps} (every tile)` : `${s.steps}`)],
    ['Operations', (s) => opsText(s.ops)],
    ['Small tiles', (s) => `1 to ${s.smallMax}`],
    ['Big tiles', (s) => (s.big ? s.bigSet.join(', ') : 'none')],
    ['Targets', (s) => `${s.targetMin} to ${s.targetMax}`],
    ['Use every tile', (s) => (s.useAll ? 'yes' : 'no: spares are fine')],
    ['Hint', (s) => (s.hint ? '1 per puzzle' : 'none (Skip, −1 ❤️)')],
    ['Puzzle clock', (s) => (s.clockS ? `${s.clockS} s` : 'none')],
  ];
  function renderSettings() {
    const cur = startLevel();
    if (pickShown === null) pickShown = cur;
    let html = '';
    for (let n = 1; n <= MAX_LEVEL; n++) {
      const locked = n > S.unlocked;
      html += `<button data-level="${n}" class="${n === cur ? 'on' : ''}" ${locked ? 'disabled aria-label="Level ' + n + ', locked"' : 'aria-label="Level ' + n + '"'}>${n}</button>`;
    }
    $('levelGrid').innerHTML = html;
    $('levelPickInfo').textContent = `Play starts at level ${cur}` + (cur === S.unlocked ? ' (your highest).' : `. Your highest is ${S.unlocked}.`) +
      (S.unlocked < MAX_LEVEL ? ` Levels above ${S.unlocked} are locked.` : '');
    renderLevelDetail(pickShown);
    $('optSound').checked = !!S.settings.sound;
    $('optMotion').checked = !!S.settings.motion;
    $('optWork').checked = !!S.settings.work;
    renderInstall();
    offlineStatus();
  }
  function renderLevelDetail(n) {
    const s = Levels.levelSpec(n);
    const news = Levels.levelNews(n);
    const pts = Engine.POINTS_PER_LEVEL * n;
    $('levelDetail').innerHTML = `<b>Level ${n}</b>${news ? ' · new: ' + news : ''}<table>` +
      ROWS.map(([label, f]) => `<tr><td>${label}</td><td>${f(s)}</td></tr>`).join('') +
      `<tr><td>Points for a solve</td><td>${pts} · tidy ${pts * (1 + Engine.TIDY)}${s.clockS ? ` + ${n} per second left` : ''}</td></tr></table>`;
  }

  // ---------- Stats ----------
  function renderStats() {
    const t = S.tot;
    $('stBest').textContent = numFmt(S.best);
    $('stHigh').textContent = S.unlocked;
    $('stStreak').textContent = S.bestStreak;
    $('stSolved').textContent = numFmt(S.solved);
    $('stStars').textContent = numFmt(S.stars) + ' ★';
    $('stTidy').textContent = t.solved ? Math.round((t.tidy / t.solved) * 100) + '%' : '–';
    $('stHint').textContent = t.played ? Math.round((t.hints / t.played) * 100) + '%' : '–';
    $('stTimeouts').textContent = numFmt(t.timeouts);
    let rows = '';
    for (let k = 1; k <= 5; k++) {
      const z = S.bySteps[k];
      rows += `<tr><td>${k} step${k === 1 ? '' : 's'}</td><td>${z ? z.n : 0}</td><td>${z ? durFmt(z.secs / z.n) : '–'}</td><td>${z && z.best != null ? durFmt(z.best) : '–'}</td></tr>`;
    }
    $('stepRows').innerHTML = rows;
    const totalOps = OPS.reduce((s, o) => s + S.opsUse[o], 0);
    $('opBars').innerHTML = OPS.map((o) => {
      const v = S.opsUse[o], pct = totalOps ? Math.round((v / totalOps) * 100) : 0;
      return `<div class="ob-row"><span>${SIGN[o]} ${Levels.OP_NAMES[o]}</span><span class="ob-track"><span class="ob-fill" style="width:${pct}%"></span></span><span class="ob-num">${numFmt(v)} <small>${pct}%</small></span></div>`;
    }).join('');
    renderHistory();
    $('puzzleRows').innerHTML = S.puzzleLog.slice(0, 12).map((r) => {
      const d = new Date(r.at);
      const when = dayKey(d) === todayKey() ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      const res = r.solved ? starStr(r.stars) : r.timeout ? 'time' : 'skip';
      return `<tr><td>${when}</td><td>${r.level}</td><td>${numFmt(r.target)}</td><td>${r.solved ? r.moves : '–'}/${r.steps}</td><td>${durFmt(r.secs)}</td><td>${res}</td></tr>`;
    }).join('');
    $('noRuns').hidden = S.puzzleLog.length > 0;
  }
  // "Last 30 days": a bar per day (oldest on the left, today on the right), plus totals.
  function renderHistory() {
    const today = new Date();
    const days = [];
    for (let i = 29; i >= 0; i--) { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i); const k = dayKey(d); days.push({ d, s: S.dailySecs[k] || 0, i }); }
    const max = Math.max(60, ...days.map((x) => x.s));
    const chart = $('historyChart');
    chart.innerHTML = days.map((x, idx) => {
      const h = x.s ? Math.max(4, Math.round((x.s / max) * 100)) : 0;
      const label = x.i % 7 === 0 ? (x.i === 0 ? 'Today' : x.d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) : '';
      return `<button class="hbar${x.i === 0 ? ' today' : ''}" data-idx="${idx}" aria-label="${shortDate(x.d)}: ${playedFmt(x.s)}">` +
        `<span class="hfill" style="height:${h}%"></span><span class="hlabel">${label}</span></button>`;
    }).join('');
    const showDay = (x) => { $('historyDetail').textContent = `${shortDate(x.d)}: ${playedFmt(x.s)} played`; };
    chart.onclick = (e) => {
      const b = e.target.closest('.hbar'); if (!b) return;
      chart.querySelectorAll('.hbar.sel').forEach((el) => el.classList.remove('sel'));
      b.classList.add('sel'); showDay(days[+b.dataset.idx]);
    };
    showDay(days[29]);
    const played = days.filter((x) => x.s > 0);
    const total = days.reduce((t, x) => t + x.s, 0);
    // Daily streak: days in a row with any play, counting back from today (or yesterday if today has none yet).
    let streak = 0;
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!S.dailySecs[dayKey(d)]) d.setDate(d.getDate() - 1);
    while (S.dailySecs[dayKey(d)]) { streak++; d.setDate(d.getDate() - 1); }
    $('historyTotals').textContent = `Total: ${playedFmt(total)} in 30 days · Average: ${played.length ? playedFmt(total / played.length) : '0 min'} on days played (${played.length}) · Daily streak: ${streak} day${streak === 1 ? '' : 's'}`;
  }

  // ---------- Install as an app ----------
  let installPrompt = null, justInstalled = false;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (isScreen('settings')) renderInstall(); });
  window.addEventListener('appinstalled', () => { installPrompt = null; justInstalled = true; renderInstall(); });
  const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function renderInstall() {
    const b = $('installBtn'), h = $('installHint');
    if (isInstalled()) { b.disabled = true; b.textContent = '✓ Installed'; h.textContent = 'You are using the installed app.'; return; }
    if (justInstalled) { b.disabled = true; b.textContent = '✓ Installed'; h.textContent = 'Open Number Forge from the home screen.'; return; }
    b.textContent = '📲 Install app';
    if (installPrompt) { b.disabled = false; h.textContent = 'Adds Number Forge to the home screen, and it works without internet.'; return; }
    b.disabled = true;
    h.textContent = isIOS()
      ? 'On iPhone or iPad: tap the Share button in Safari, then "Add to Home Screen".'
      : 'Install is not offered here. Open the app in Chrome on Android (or Chrome/Edge on a computer), then try again, or use the browser menu: "Add to Home screen" / "Install app".';
  }
  async function installApp() {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch (e) { /* ignore */ }
    installPrompt = null;
    renderInstall();
  }

  // ---------- Offline status ----------
  function runningVersion() {
    const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!sw) return Promise.resolve(null);
    return new Promise((res) => {
      const ch = new MessageChannel();
      const done = (v) => { clearTimeout(t); res(v); };
      const t = setTimeout(() => done(null), 1500);
      ch.port1.onmessage = (e) => done(e.data && e.data.version);
      sw.postMessage('version', [ch.port2]);
    });
  }
  async function offlineStatus() {
    const el = $('offlineState');
    if (!('serviceWorker' in navigator) || !window.caches) { el.textContent = 'This browser cannot save the app for offline use here.'; return; }
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.active) { el.textContent = 'Not saved for offline use yet. Open the app once with internet (over https).'; return; }
    const v = await runningVersion();
    const keys = await caches.keys();
    const key = keys.find((k) => k.startsWith('number-forge-'));
    const ver = v || (key && key.replace('number-forge-', ''));
    el.textContent = ver ? `Ready to use offline. Version ${ver}.` : 'Saving for offline use…';
    if (updateReady || reg.waiting || reg.installing) el.textContent += ' A new version is downloading and will open on the home screen.';
  }

  // ---------- Keyboard ----------
  // 1 to 6 pick tiles by position, + − * / (and x) pick the operation, Backspace or Ctrl+Z undoes,
  // Esc resets, H asks for a hint. Enter goes on from the solved card.
  const KEY_OPS = { '+': '+', '=': '+', '-': '-', '_': '-', '*': '*', 'x': '*', 'X': '*', '/': '/', '÷': '/' };
  document.addEventListener('keydown', (e) => {
    const k = e.key;
    const undoKey = (e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z');
    if ((e.ctrlKey || e.metaKey || e.altKey) && !undoKey) return;
    if (popupOpen()) {
      // Only Enter (go) and Esc (stay) answer the level popup.
      e.preventDefault();
      if (!e.repeat && k === 'Enter') popupChoose(true);
      else if (!e.repeat && k === 'Escape') popupChoose(false);
      return;
    }
    if (askOpen()) {
      if (k === 'Enter' || k === 'Escape') { e.preventDefault(); if (!e.repeat) answer(true); }
      else if (k === ' ') e.preventDefault();
      return;
    }
    if (isScreen('play') && RUN) {
      const g = RUN.g;
      if (g.phase === 'solved' && !RUN.practice && (k === 'Enter' || k === ' ')) { e.preventDefault(); if (!e.repeat) continueAfterSolve(); return; }
      if (g.phase === 'reveal' && (k === 'Enter' || k === ' ')) { e.preventDefault(); if (!e.repeat) afterReveal(); return; }
      if (e.repeat) return;
      if (/^[1-6]$/.test(k)) { e.preventDefault(); const s = Number(k) - 1; if (s < g.slots.length) tapTile(s); }
      else if (KEY_OPS[k]) { e.preventDefault(); tapOp(KEY_OPS[k]); }
      else if (k === 'Backspace' || undoKey) { e.preventDefault(); undo(); }
      else if (k === 'Escape') { e.preventDefault(); if (!$('opWheel').hidden) closeWheel(); else if (g.first >= 0) { g.first = -1; g.op = null; renderPuzzle(); } else reset(); }
      else if (k === 'h' || k === 'H') {
        e.preventDefault();
        if (RUN.practice || g.spec.hint) hintOrSkip();
        else setMessage('No hints from level 31: Skip costs a heart', '');
      }
      return;
    }
    if (isScreen('summary') && k === 'Enter' && !e.repeat) { e.preventDefault(); startRun(false); }
  });

  // ---------- Updates ----------
  // A new version takes over in the background (sw.js: skipWaiting + clients.claim). Reload straight
  // away if the player is on the home screen, otherwise the next time they get there.
  let updateReady = false;
  function canReloadNow() { return isScreen('home') && !RUN && !anyOverlay(); }
  function applyUpdate() {
    if (!canReloadNow()) { updateReady = true; return; }
    let recent = []; // loop guard: at most 3 update reloads in any minute
    try { recent = JSON.parse(sessionStorage.getItem(RELOADS_KEY) || '[]').filter((t) => Date.now() - t < 60000); } catch (e) { /* ignore */ }
    if (recent.length >= 3) { updateReady = false; return; }
    sessionStorage.setItem(RELOADS_KEY, JSON.stringify([...recent, Date.now()]));
    location.reload();
  }

  // ---------- Wire up ----------
  $('startBtn').onclick = () => startRun(false);
  $('againBtn').onclick = () => startRun(false);
  $('sumHome').onclick = goHome;
  $('homeBtn').onclick = confirmLeave;
  $('upBtn').onclick = () => { if (running() && RUN.upTo && RUN.g.phase === 'play') goUp(RUN.upTo); };
  $('askYes').onclick = () => answer(true);
  $('askNo').onclick = () => answer(false);
  $('lvlGo').onclick = () => popupChoose(true);
  $('lvlStay').onclick = () => popupChoose(false);
  $('undoBtn').onclick = undo;
  $('resetBtn2').onclick = reset;
  $('hintBtn').onclick = hintOrSkip;
  // Tiles and operators answer on pointerdown, not click, so phone taps aren't delayed.
  $('field').addEventListener('pointerdown', (e) => {
    if (!RUN) return;
    const g = RUN.g;
    if (!$('solvedCard').hidden || g.phase === 'solved') { if (!RUN.practice) { e.preventDefault(); continueAfterSolve(); } return; }
    if (g.phase === 'reveal') { e.preventDefault(); afterReveal(); return; }
    const wheelBtn = e.target.closest('#opWheel .opb');
    if (wheelBtn) {
      e.preventDefault();
      const w = $('opWheel');
      const i = Number(w.dataset.i), j = Number(w.dataset.j);
      closeWheel();
      if (running()) handle(g.forgeSlots(i, j, wheelBtn.dataset.op));
      return;
    }
    const tile = e.target.closest('.tile[data-slot]');
    if (tile) {
      e.preventDefault();
      const slot = Number(tile.dataset.slot);
      const wasPicked = g.first === slot;
      tapTile(slot);
      // Pressing on a tile can also start a drag onto another tile (unless that tap just forged).
      if (RUN && g.slots[slot] && (g.first === slot || wasPicked)) { startDrag(e, slot); try { tile.releasePointerCapture(e.pointerId); } catch (x) { /* ignore */ } }
      return;
    }
    const opb = e.target.closest('#opRow .opb');
    if (opb) { e.preventDefault(); tapOp(opb.dataset.op); return; }
    if (!$('opWheel').hidden && !e.target.closest('#opWheel')) { closeWheel(); renderPuzzle(); }
  });
  window.addEventListener('pointermove', moveDrag);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', (e) => { if (drag && drag.ghost) drag.ghost.remove(); drag = null; if (RUN) renderPuzzle(); void e; });

  const openSettings = () => { pickShown = null; renderSettings(); show('settings'); $('settings').querySelector('.settings-body').scrollTop = 0; };
  const openStats = () => { renderStats(); show('stats'); $('stats').querySelector('.settings-body').scrollTop = 0; };
  $('gearBtn').onclick = openSettings;
  $('settingsBack').onclick = goHome;
  let statsFrom = 'home'; // where the Stats back button returns to
  $('homeStats').onclick = () => { statsFrom = 'home'; openStats(); };
  $('openStats').onclick = () => { statsFrom = 'settings'; openStats(); };
  $('statsBack').onclick = () => { if (statsFrom === 'settings') { renderSettings(); show('settings'); } else goHome(); };
  $('levelGrid').onclick = (e) => {
    const b = e.target.closest('button[data-level]'); if (!b || b.disabled) return;
    const n = +b.dataset.level;
    S.startLevel = n >= S.unlocked ? null : n;
    pickShown = n;
    save(); renderSettings();
  };
  $('optSound').onchange = (e) => { S.settings.sound = e.target.checked; save(); };
  $('optMotion').onchange = (e) => { S.settings.motion = e.target.checked; save(); document.body.classList.toggle('calm', calm()); };
  $('optWork').onchange = (e) => { S.settings.work = e.target.checked; save(); };
  $('installBtn').onclick = installApp;
  $('resetBtn').onclick = () => {
    if (!confirm('Reset stats? This clears scores, history, streaks, stars, practice time and unlocked levels.')) return;
    S = Object.assign(defaults(), { settings: S.settings, onboarded: true });
    save(); pickShown = null; renderSettings();
  };
  $('rerunSetup').onclick = () => show('setup');
  $('setupPractice').onclick = () => { startRun(true); RUN.guide = RUN.g.guide(); renderPuzzle(true); practiceNote(); };
  $('setupSkip').onclick = () => { S.onboarded = true; save(); goHome(); };

  window.addEventListener('popstate', () => {
    navPushed = false; // the back button just removed our guard entry
    const screen = document.querySelector('.screen.active').id;
    if (screen === 'play') { pushNav(); if (popupOpen()) popupChoose(false); else confirmLeave(); } // one back press never leaves a run
    else if (screen === 'stats') $('statsBack').onclick();
    else if (screen === 'settings' || screen === 'summary') goHome();
    else if (screen === 'setup') { if (S.onboarded) goHome(); else pushNav(); } // finish the first setup first
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // A run that was in progress when the app was closed still counts.
  try {
    const left = JSON.parse(localStorage.getItem(RUN_KEY) || 'null');
    localStorage.removeItem(RUN_KEY);
    if (left && typeof left.score === 'number') recordRun(left);
  } catch (e) { /* ignore */ }

  document.body.classList.toggle('calm', calm());
  pruneHistory();
  renderHome();
  requestAnimationFrame(tick);
  if (!S.onboarded) show('setup');
  else prefetch(startLevel());

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    const hadController = !!navigator.serviceWorker.controller; // false on the very first install
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) applyUpdate(); });
    let lastCheck = Date.now();
    navigator.serviceWorker.register('sw.js').then((reg) => {
      // An app left open in the background still looks for new versions (at most every 10 minutes).
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - lastCheck > 10 * 60000) {
          lastCheck = Date.now();
          reg.update().catch(() => {});
        }
      });
    }).catch(() => {});
  }

  // For automated tests only.
  // advance(ms) moves the game on like the frame loop does, for checks in a background tab.
  function advance(ms) { for (let t = 0; t < ms && RUN && !RUN.g.over; t += 50) { onEvents(RUN.g.step(50)); if (RUN) renderHud(); } }
  window.__nf = { get state() { return S; }, get run() { return RUN; }, tapTile, tapOp, undo, reset, hintOrSkip, startRun, finishRun,
    openPopup: (l) => openPopup(l), continueAfterSolve, advance, Levels, Engine, setLevel: (n) => { S.unlocked = Math.max(S.unlocked, n); S.startLevel = n; save(); } };
})();
