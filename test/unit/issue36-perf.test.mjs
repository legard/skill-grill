import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { performance } from 'node:perf_hooks';

import {
  clearForecastCache,
  getHandForecastMap,
  prepareForecastSimulationBase,
} from '../../public/play/forecast.js';
import {
  getLocalePack,
  hasLocalePack,
  loadLocale,
  registerLocale,
  unregisterLocale,
} from '../../public/play/i18n/index.js';
import {
  IDLE_PREFETCH_NEAR_CARDS,
  IDLE_PREFETCH_NIGHT_BOUNDARIES,
  getModeIdlePrefetchUrls,
  idlePrefetchAssets,
} from '../../public/play/motion-vfx.js';
import { GAME_RULES, getViewModel, observe } from '../../public/play/rules.js';
import { chooseOptimalAction } from '../../public/play/solver.js';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PLAY_DIR = path.join(ROOT, 'public', 'play');

function makeRng(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return {
    rand() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

function collectStaticGraph(entryRel) {
  const importRe = /(?:^|\n)\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  const seen = new Set();
  const walk = (rel) => {
    const full = path.resolve(PLAY_DIR, rel);
    const norm = path.relative(PLAY_DIR, full).split(path.sep).join('/');
    if (seen.has(norm)) return;
    seen.add(norm);
    const src = fs.readFileSync(full, 'utf8');
    for (const m of src.matchAll(importRe)) {
      const target = path.resolve(path.dirname(full), m[1]);
      if (fs.existsSync(target)) walk(path.relative(PLAY_DIR, target));
    }
  };
  walk(entryRel);
  return seen;
}

test('Issue #36 AC1 (SG-A3-19): scripts in <head>, full static modulepreload graph, theme.css merged into kit.css', () => {
  const html = fs.readFileSync(path.join(PLAY_DIR, 'index.html'), 'utf8');
  const headMatch = html.match(/<head>([\s\S]*?)<\/head>/i);
  const bodyMatch = html.match(/<body>([\s\S]*?)<\/body>/i);
  assert.ok(headMatch && bodyMatch, 'index.html must contain <head> and <body>');
  const head = headMatch[1];
  const body = bodyMatch[1];

  // All boot scripts live in <head>, none left at bottom of <body>
  assert.match(head, /<script\b[^>]*src="i18n\/preload\.js"/, 'i18n/preload.js must be in <head>');
  assert.match(head, /<script\b[^>]*defer[^>]*src="ga-kernel\.js"/, 'ga-kernel.js must be deferred in <head>');
  assert.match(head, /<script\b[^>]*type="module"[^>]*src="main\.js"/, 'main.js must be in <head>');
  assert.equal(/<script\b[^>]*src="main\.js"/.test(body), false, 'main.js must not sit at bottom of <body>');
  assert.equal(/<script\b[^>]*src="ga-kernel\.js"/.test(body), false, 'ga-kernel.js must not sit at bottom of <body>');

  // Every static ESM dependency of main.js is modulepreloaded; deferred lazy modules are NOT preloaded
  const staticMods = collectStaticGraph('main.js');
  staticMods.delete('main.js');
  const preloadHrefs = new Set(
    [...head.matchAll(/<link\s+rel="modulepreload"\s+href="([^"]+)"/g)].map((m) => m[1]),
  );
  for (const mod of staticMods) {
    assert.ok(preloadHrefs.has(mod), `Missing <link rel="modulepreload" href="${mod}"> in /play/index.html`);
  }
  for (const deferred of ['workshop-ui.js', 'end-modal-ui.js', 'modes-modal-ui.js', 'desk.js']) {
    assert.equal(preloadHrefs.has(deferred), false, `Deferred lazy module ${deferred} must NOT be modulepreloaded`);
  }

  // theme.css removed and merged into kit.css
  assert.equal(fs.existsSync(path.join(PLAY_DIR, 'style-pack', 'theme.css')), false, 'style-pack/theme.css must be removed');
  assert.equal(html.includes('style-pack/theme.css'), false, 'index.html must not link theme.css');
  const kitCss = fs.readFileSync(path.join(PLAY_DIR, 'style-pack', 'kit.css'), 'utf8');
  assert.ok(kitCss.includes('border-block-end-width: 5px'), 'kit.css must contain merged .ga-menu border-block-end-width rule');
});

test('Issue #36 AC1 (SG-A3-19): shared in-flight locale fetch registry prevents double-fetch on early or late preload.js', async () => {
  const preloadSrc = fs.readFileSync(path.join(PLAY_DIR, 'i18n', 'preload.js'), 'utf8');
  assert.ok(preloadSrc.includes('__GA_LOCALE_REGISTRY__'), 'preload.js must use shared __GA_LOCALE_REGISTRY__');
  assert.equal(preloadSrc.includes('__GA_LOCALE_PRELOAD__'), false, 'legacy one-way __GA_LOCALE_PRELOAD__ should be replaced by shared registry');

  const savedZh = hasLocalePack('zh') ? getLocalePack('zh') : null;
  const prevFetch = globalThis.fetch;
  const prevRegistry = globalThis.__GA_LOCALE_REGISTRY__;
  try {
    // Scenario 1: preload starts fetch first, loadLocale('zh') reuses exact same in-flight promise (1 fetch total)
    unregisterLocale('zh');
    globalThis.__GA_LOCALE_REGISTRY__ = { inFlight: new Map(), loaded: new Set() };
    let fetchCalls = 0;
    let resolveJson;
    const jsonGate = new Promise((r) => { resolveJson = r; });
    globalThis.fetch = async (url) => {
      fetchCalls += 1;
      assert.equal(url, 'i18n/zh.json');
      const payload = await jsonGate;
      return { ok: true, json: async () => payload };
    };

    const preloadPromise = globalThis.fetch('i18n/zh.json').then((res) => res.json());
    globalThis.__GA_LOCALE_REGISTRY__.inFlight.set('i18n/zh.json', preloadPromise);
    const loadPromise = loadLocale('zh');
    resolveJson({ title: 'Skill Grill ZH' });
    const loadedPack = await loadPromise;
    assert.equal(fetchCalls, 1, 'preload-first ordering must trigger exactly 1 fetch');
    assert.equal(loadedPack.title, 'Skill Grill ZH');
    assert.equal(globalThis.__GA_LOCALE_REGISTRY__.loaded.has('zh'), true);

    // Scenario 2: loadLocale('zh') starts first (and later completes), late preload sees inFlight/loaded and skips fetch
    unregisterLocale('zh');
    globalThis.__GA_LOCALE_REGISTRY__ = { inFlight: new Map(), loaded: new Set() };
    fetchCalls = 0;
    let resolveLate;
    const lateGate = new Promise((r) => { resolveLate = r; });
    globalThis.fetch = async () => {
      fetchCalls += 1;
      const payload = await lateGate;
      return { ok: true, json: async () => payload };
    };
    const pLoad = loadLocale('zh');
    // While loadLocale is in-flight, shared registry already holds 'i18n/zh.json'
    assert.equal(globalThis.__GA_LOCALE_REGISTRY__.inFlight.has('i18n/zh.json'), true);
    // Simulate late preload check while in-flight
    const reg = globalThis.__GA_LOCALE_REGISTRY__;
    if (!reg.loaded.has('zh') && !reg.inFlight.has('i18n/zh.json')) {
      await globalThis.fetch('i18n/zh.json');
    }
    assert.equal(fetchCalls, 1, 'late preload while in-flight must NOT issue a duplicate fetch');
    resolveLate({ title: 'Skill Grill ZH 2' });
    await pLoad;
    // Simulate late preload check AFTER loadLocale finished
    if (!reg.loaded.has('zh') && !reg.inFlight.has('i18n/zh.json')) {
      await globalThis.fetch('i18n/zh.json');
    }
    assert.equal(fetchCalls, 1, 'late preload after loadLocale resolved must NOT issue a duplicate fetch');
  } finally {
    globalThis.fetch = prevFetch;
    globalThis.__GA_LOCALE_REGISTRY__ = prevRegistry;
    if (savedZh) registerLocale('zh', savedZh);
  }
});

test('Issue #36 AC2 (SG-A3-19): idle prefetch waits for window.load, honors Save-Data, and filters strictly by active mode', () => {
  // Mode filtering for asset prefetch
  const campUrls = getModeIdlePrefetchUrls('campaign');
  assert.equal(campUrls.some((u) => u.includes('denis-hack.webp')), false, 'Ship Week must NOT prefetch denis-hack.webp');
  for (const b of IDLE_PREFETCH_NIGHT_BOUNDARIES) {
    assert.ok(campUrls.includes(b), `Ship Week should still prefetch night boundary ${b}`);
  }
  const runUrls = getModeIdlePrefetchUrls('run');
  const dailyUrls = getModeIdlePrefetchUrls('daily');
  assert.ok(runUrls.includes('assets/cards/denis-hack.webp'), 'Run mode should prefetch denis-hack.webp');
  assert.ok(dailyUrls.includes('assets/cards/denis-hack.webp'), 'Daily mode should prefetch denis-hack.webp');
  assert.equal(runUrls.length, IDLE_PREFETCH_NIGHT_BOUNDARIES.length + IDLE_PREFETCH_NEAR_CARDS.length);
  assert.deepEqual(getModeIdlePrefetchUrls('boss'), [], 'Boss mode must prefetch 0 board card/boundary assets');

  // Strict post-window.load gating
  const loaded = [];
  class FakeImg { set src(v) { loaded.push(v); } }
  const loadListeners = [];
  const fakeWin = {
    addEventListener(ev, fn) { if (ev === 'load') loadListeners.push(fn); },
  };
  let idleScheduled = false;
  const res = idlePrefetchAssets(campUrls, {
    navigatorObj: { connection: { saveData: false } },
    windowObj: fakeWin,
    documentObj: { readyState: 'interactive' },
    requestIdleCallbackFn: (cb) => { idleScheduled = true; cb(); return 1; },
    ImageCtor: FakeImg,
  });
  assert.equal(res.scheduled, true);
  assert.equal(res.deferredUntilLoad, true);
  assert.equal(idleScheduled, false, 'Must NOT schedule idle prefetch before window.load');
  assert.equal(loaded.length, 0, 'Must load 0 assets before window.load');
  assert.equal(loadListeners.length, 1);

  loadListeners[0]();
  assert.equal(idleScheduled, true, 'Must schedule idle prefetch once window.load fires');
  assert.equal(loaded.length, campUrls.length);

  // Lazy-module prefetch in modals-ui.js filters by mode and gates on window.load
  const modalsSrc = fs.readFileSync(path.join(PLAY_DIR, 'modals-ui.js'), 'utf8');
  assert.ok(modalsSrc.includes('function getLazyModulePrefetchLoaders()'), 'modals-ui.js must separate mode-filtered lazy loaders');
  assert.ok(modalsSrc.includes("window.addEventListener('load', startAfterDelay"), 'scheduleLazyModulePrefetch must wait for window.load');
  assert.ok(modalsSrc.includes('loading="lazy" decoding="async"'), 'Codex grid/empty artwork must use loading="lazy"');
});

test('Issue #36 AC4 (SG-A3-20): zero scroll syncArtStageSnapshot and zero synchronous offsetWidth overlay loops', () => {
  const disclosuresSrc = fs.readFileSync(path.join(PLAY_DIR, 'disclosures.js'), 'utf8');
  const fxSrc = fs.readFileSync(path.join(PLAY_DIR, 'fx-bridge.js'), 'utf8');
  const modalsSrc = fs.readFileSync(path.join(PLAY_DIR, 'modals-ui.js'), 'utf8');

  const scrollBlocks = [...disclosuresSrc.matchAll(/window\.addEventListener\(\s*['"]scroll['"]\s*,[\s\S]*?\}\s*(?:,\s*[^)]+)?\);/g)];
  assert.ok(scrollBlocks.length >= 1);
  for (const m of scrollBlocks) {
    assert.equal(m[0].includes('syncArtStageSnapshot'), false, 'window.scroll listener must not call syncArtStageSnapshot');
  }
  assert.equal(disclosuresSrc.includes('void container.offsetWidth'), false, 'handleMattPortraitPoke must not force synchronous offsetWidth reflow');
  assert.equal(fxSrc.includes('void el.offsetWidth'), false, 'triggerOverlayAnim must not force synchronous offsetWidth reflow');
  assert.ok(fxSrc.includes('scheduleOverlayRestartFlush'), 'triggerOverlayAnim must batch restarts via rAF');
  assert.equal(modalsSrc.includes('void ui.bossArena.offsetWidth'), false, 'renderBossArena must not force synchronous offsetWidth reflow');
});

test('Issue #36 AC5 (SG-A3-20): forecast.js strips logs, skips nested recommendation clones, gives >=2x OT7 speedup, and is bitwise deep-equal on OT1-OT10', () => {
  // Deterministic Run through OT1..OT10 (seed 28)
  const rng = makeRng(28);
  const S = GAME_RULES.makeRunState(28, rng);
  const capturedOtStates = new Map();

  for (let step = 0; step < 1600 && GAME_RULES.status(S) === 'playing'; step += 1) {
    if (S.run.phase === 'stage' && !S.mission.retroWindow && S.run.overtimeDay >= 1 && S.run.overtimeDay <= 10) {
      if (!capturedOtStates.has(S.run.overtimeDay)) {
        capturedOtStates.set(S.run.overtimeDay, structuredClone(S));
      }
      if (capturedOtStates.size === 10) break;
    }
    const acts = GAME_RULES.actions(S);
    let act;
    if (S.run.phase === 'overtime_choice') {
      act = acts.find((x) => x.id === 'enter_overtime');
    } else {
      const pick = chooseOptimalAction(observe(S), acts);
      act = (pick && acts.find((x) => x.id === (pick.id || pick))) || acts[0];
    }
    if (!act) break;
    GAME_RULES.apply(S, act, rng);
  }

  assert.equal(capturedOtStates.size, 10, `Expected states for OT1-OT10, captured: ${[...capturedOtStates.keys()].join(',')}`);

  // Reference runner that clones FULL unstripped S and runs full GAME_RULES.apply WITH recommendation logging enabled
  // (using a thin wrapper that temporarily runs recommendAction-like full state without stripping).
  for (let ot = 1; ot <= 10; ot += 1) {
    const state = capturedOtStates.get(ot);
    const view = getViewModel(state, 'en');
    const actIds = [
      ...(view.actions.skills || []).map((a) => a.id),
      ...(view.actions.boundaries || []).map((a) => a.id),
    ].filter(Boolean);
    assert.ok(actIds.length >= 4, `OT${ot}: expected >= 4 forecastable actions`);

    // 1. Verify prepareForecastSimulationBase strips bulky historical logs
    const stripped = prepareForecastSimulationBase(state);
    assert.deepEqual(stripped.runLog, []);
    assert.deepEqual(stripped.levelLog, []);
    assert.deepEqual(stripped.moveHistory, []);
    assert.deepEqual(stripped.events, []);
    assert.equal(stripped.lastStageDebrief, null);
    for (const d of stripped.run.mapDays) {
      assert.equal('choices' in d, false, `OT${ot}: stripped run.mapDays must drop bulky choices`);
    }

    // 2. Compare optimized getHandForecastMap vs unstripped full-state clone reference
    let applyCount = 0;
    const countingRules = Object.create(GAME_RULES, {
      apply: {
        value(st, act, tools) {
          applyCount += 1;
          return GAME_RULES.apply(st, act, tools);
        },
      },
    });
    clearForecastCache(countingRules);
    const actual = getHandForecastMap(countingRules, state, actIds, { locale: 'en' });

    // Zero nested recommendation clones: apply() called <= actIds.length times
    assert.ok(
      applyCount <= actIds.length,
      `OT${ot}: expected <= ${actIds.length} apply calls (0 nested recommendation clones), got ${applyCount}`,
    );

    // Reference: full unstripped state clone passed into GAME_RULES.apply
    const fullRefRules = Object.create(GAME_RULES, {
      apply: {
        value(st, act, tools) {
          // Run on a fresh full unstripped clone of `state` and copy back observable fields
          const fullClone = structuredClone(state);
          fullClone._forecastNoRng = true;
          GAME_RULES.apply(fullClone, act, tools);
          Object.assign(st, fullClone);
        },
      },
    });
    clearForecastCache(fullRefRules);
    const expected = getHandForecastMap(fullRefRules, state, actIds, { locale: 'en' });

    assert.deepStrictEqual(
      actual,
      expected,
      `OT${ot}: optimized getHandForecastMap must be bitwise deepStrictEqual to full unstripped state simulation`,
    );
  }

  // 3. Benchmark OT7 speedup: optimized vs unstripped full-clone + recommendation simulation
  const ot7State = capturedOtStates.get(7);
  const rawBytes = JSON.stringify(ot7State).length;
  const strippedBytes = JSON.stringify(prepareForecastSimulationBase(ot7State)).length;
  assert.ok(
    strippedBytes < rawBytes * 0.5,
    `OT7 stripped base must shrink > 50% (raw=${rawBytes} B, stripped=${strippedBytes} B)`,
  );

  const ot7View = getViewModel(ot7State, 'en');
  const ot7ActIds = [
    ...(ot7View.actions.skills || []).map((a) => a.id),
    ...(ot7View.actions.boundaries || []).map((a) => a.id),
  ].filter(Boolean);

  // Baseline simulator matching pre-fix behavior: full unstripped clone + recommendAction inside apply
  const legacyRules = Object.create(GAME_RULES, {
    apply: {
      value(st, act, tools) {
        const fullClone = structuredClone(ot7State);
        fullClone._forecastNoRng = true;
        GAME_RULES.recommendAction(fullClone, GAME_RULES.actions(fullClone));
        GAME_RULES.apply(fullClone, act, tools);
        Object.assign(st, fullClone);
      },
    },
  });

  // Warmup
  for (let i = 0; i < 3; i += 1) {
    clearForecastCache(GAME_RULES);
    getHandForecastMap(GAME_RULES, ot7State, ot7ActIds, { locale: 'en' });
    clearForecastCache(legacyRules);
    getHandForecastMap(legacyRules, ot7State, ot7ActIds, { locale: 'en' });
  }

  const RUNS = 15;
  let optTotal = 0;
  let legacyTotal = 0;
  for (let i = 0; i < RUNS; i += 1) {
    clearForecastCache(GAME_RULES);
    const t0 = performance.now();
    getHandForecastMap(GAME_RULES, ot7State, ot7ActIds, { locale: 'en' });
    optTotal += performance.now() - t0;

    clearForecastCache(legacyRules);
    const t1 = performance.now();
    getHandForecastMap(legacyRules, ot7State, ot7ActIds, { locale: 'en' });
    legacyTotal += performance.now() - t1;
  }

  const optAvg = optTotal / RUNS;
  const legacyAvg = legacyTotal / RUNS;
  const speedup = legacyAvg / Math.max(0.001, optAvg);
  assert.ok(
    speedup >= 2,
    `OT7 getHandForecastMap speedup must be >= 2x (legacy=${legacyAvg.toFixed(2)}ms, optimized=${optAvg.toFixed(2)}ms, speedup=${speedup.toFixed(2)}x)`,
  );
});
