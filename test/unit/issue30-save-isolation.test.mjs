import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOSS_SAVE_KEY,
  CAMPAIGN_SAVE_KEY,
  CODEX_SEEN_KEY,
  DAILY_HISTORY_KEY,
  DAILY_SAVE_KEY,
  LESSONS_KEY,
  MASTERY_KEY,
  META_KEY,
  REPLAY_KEY,
  RUN_RECORD_KEY,
  RUN_SAVE_KEY,
  SEEN_STRIPS_KEY,
  TAB_WRITER_ID,
  UNLOCKED_STRIPS_KEY,
  createStorageController,
} from '../../public/play/storage.js';
import GAME_RULES from '../../public/play/rules.js';
import { getTodayDateStr, makeRng } from '../../public/play/ui-shared.js';
import { loadKernel, startBoss, startDaily, startRun } from './_helpers.mjs';

function createMemoryStorage({ throwOnKeys = new Set() } = {}) {
  const map = new Map();
  return {
    map,
    throwOnKeys,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      if (throwOnKeys.has(k)) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
  };
}

function createHarness({ initialUrl = 'https://example.test/play/?lang=en', throwOnKeys = new Set() } = {}) {
  const store = createMemoryStorage({ throwOnKeys });
  const prevLocalStorage = globalThis.localStorage;
  const prevWindow = globalThis.window;
  const prevLocation = globalThis.location;
  const prevHistory = globalThis.history;
  const prevDocument = globalThis.document;

  let currentUrl = initialUrl;
  const listeners = new Map();
  const openDialogs = [];
  const toasts = [];
  const confirmCalls = [];
  const startCalls = [];

  globalThis.localStorage = store;
  globalThis.window = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
  };
  globalThis.location = {
    get href() {
      return currentUrl;
    },
    get search() {
      return new URL(currentUrl).search;
    },
  };
  globalThis.history = {
    state: null,
    replaceState(_st, _title, nextPath) {
      currentUrl = new URL(nextPath, currentUrl).href;
    },
  };
  globalThis.document = {
    querySelectorAll(sel) {
      if (sel === 'dialog[open]') return openDialogs.filter((d) => d.open);
      return [];
    },
  };

  const { kernel, api: G } = loadKernel();
  const ui = {
    mobileToast: {
      hidden: true,
      dataset: {},
      innerHTML: '',
      querySelector() { return null; },
    },
    comicOverlay: { hidden: true },
    tourOverlay: { hidden: true },
    codexShowAll: { checked: false },
    toggleHideBadges: { checked: false },
    runMapPanel: { hidden: true },
    end: { hidden: true },
    endDebrief: { querySelector() { return null; } },
  };
  const appState = {
    query: new URL(currentUrl).searchParams,
    hasSeedParam: new URL(currentUrl).searchParams.has('seed'),
    initialSeed: 1,
    isBooting: false,
    currentLocale: 'en',
    sessionScope: 'personal',
    isolatedSession: false,
    campaignAutosaveBlocked: false,
    localResetGeneration: 0,
    activeSessionId: null,
    activeSessionRev: 0,
    activeSessionBaselineKey: null,
    activeSessionBaselineRaw: null,
    staleSession: false,
    storageSaveWarning: false,
    outcomePersistenceFailed: false,
    fridayMilestoneRecorded: false,
    overtime8MilestoneRecorded: false,
    levelEntrySnapshot: null,
    victoryRecordedForRun: false,
    lastRunEarnedTrophies: [],
    pendingTurnTrophyIds: [],
    lastRecordedMasteryLogSeq: 0,
    activeDuelChallenge: null,
    bossRematchCount: 0,
    lastBossPattern: null,
    hintsUsed: 0,
    runHintsUsed: 0,
    activeModal: null,
    standaloneCodex: false,
    activeComic: null,
    activeSceneState: null,
    pendingConfirm: null,
    journalMode: null,
    journalOpener: null,
    activeTour: null,
    bookHistory: [],
    bookPage: 'catalog',
    codexActiveCategory: 'all',
    pendingPersonaId: null,
    pendingRetroReplaceChoice: null,
    mobileShelfExpanded: false,
    tourSavedMobileShelfOpen: null,
    mobileFocusedAction: null,
    mobileCommitInFlight: false,
    mobileToastTimer: null,
    stage1FirstFileId: null,
    activeJitCues: [],
    meta: null,
    runRecord: null,
    dailyHistory: null,
    mastery: { generation: 0, skills: {} },
    codexSeen: new Set(),
    clearedStages: new Set(),
    seenCues: new Set(),
    seenStrips: new Set(),
    unlockedStrips: new Set(['strip_act1_open']),
    viewedLessons: new Set(),
  };

  const coord = {
    showNoticeToast(stamp, text, opts) { toasts.push({ stamp, text, opts }); },
    showTrophyToast(id) { toasts.push({ trophy: id }); },
    syncUnseenTrophiesUI() {},
    hideMobileToast() { ui.mobileToast.hidden = true; },
    hideCardInfo() {},
    closeMobileSheet() {},
    restoreTourMobileShelf() {},
    resetRunUIState(h = 0, rh = h) { appState.hintsUsed = h; appState.runHintsUsed = rh; },
    syncDOM() {},
    syncAudioButtonsUI() {},
    setModal(m) { appState.activeModal = m; },
    renderModesModal() {},
    renderRunMap() {},
    renderEndModal() {},
    renderCodexModal() {},
    renderComicsModal() {},
    renderTrophiesModal() {},
    addStageReview() {},
    maybeOpenStripForCurrentState() {},
    startSpotlightTour() {},
    getExplicitUrlLocale() { return null; },
    switchLocale() {},
    openConfirmModal(cfg) { confirmCalls.push(cfg); },
    startFreshCampaign(seed, opts) {
      startCalls.push({ fn: 'campaign', seed, opts });
      appState.staleSession = false;
    },
    startFreeRun(seed, personaId, opts) {
      startCalls.push({ fn: 'run', seed, personaId, opts });
      appState.staleSession = false;
    },
    startDailyGrill(dateStr, opts) {
      startCalls.push({ fn: 'daily', dateStr, opts });
      appState.staleSession = false;
    },
    startBossFight(seed, opts) {
      startCalls.push({ fn: 'boss', seed, opts });
      appState.staleSession = false;
    },
  };

  const t = (key, vars = {}) => {
    const suffix = Object.keys(vars).length ? `:${JSON.stringify(vars)}` : '';
    return `${key}${suffix}`;
  };

  const storage = createStorageController({ ui, appState, kernel, G, t, coord });
  appState.meta = storage.loadMetaFromStorage();
  appState.runRecord = storage.loadRunRecordFromStorage();
  appState.dailyHistory = storage.loadDailyHistoryFromStorage();
  appState.codexSeen = new Set(storage.loadCodexSeenFromStorage());
  appState.viewedLessons = new Set(storage.loadViewedLessons());

  return {
    store,
    kernel,
    G,
    ui,
    appState,
    coord,
    storage,
    toasts,
    confirmCalls,
    startCalls,
    openDialogs,
    getUrl: () => currentUrl,
    dispatchStorage(ev) {
      for (const fn of listeners.get('storage') || []) fn(ev);
    },
    cleanup() {
      globalThis.localStorage = prevLocalStorage;
      globalThis.window = prevWindow;
      globalThis.location = prevLocation;
      globalThis.history = prevHistory;
      globalThis.document = prevDocument;
    },
  };
}

test('Issue #30: sessionScope blocks seeded/duel writes while allowing explicit guest duelNickname and compatible duel_challenger without leaking seenCues', () => {
  const h = createHarness();
  try {
    // Seed existing personal meta with clean baseline
    h.store.setItem(META_KEY, JSON.stringify({
      trophies: ['zen_master'],
      unseenTrophies: ['zen_master'],
      clearedStages: [1, 2],
      seenCues: ['first_night_shift'],
      deskNewItems: 2,
      hideBadgesFromAct1: false,
      duelNickname: 'Host',
    }));
    h.appState.meta = h.storage.loadMetaFromStorage();
    h.appState.clearedStages = new Set(h.appState.meta.clearedStages);
    h.appState.seenCues = new Set(h.appState.meta.seenCues);

    for (const scope of ['seeded', 'duel']) {
      h.storage.setSessionScope(scope);
      // Simulate isolated in-memory cue & stage activity
      h.appState.seenCues.add(`isolated_cue_${scope}`);

      // Blocked personal writes
      assert.equal(h.storage.saveMeta({ deskNewItems: 0 }), false, `${scope}: deskNewItems write must be blocked`);
      assert.equal(h.storage.saveMeta({ unseenTrophies: [] }), false, `${scope}: unseenTrophies write must be blocked`);
      assert.equal(h.storage.saveMeta({ hideBadgesFromAct1: true }), false, `${scope}: hideBadgesFromAct1 write must be blocked`);
      assert.equal(h.storage.saveMeta({ bossDefeated: true, bossUnlocked: true }), false, `${scope}: boss unlocks must be blocked`);
      assert.equal(h.storage.unlockTrophy('boss_ko'), false, `${scope}: boss_ko unlock must be blocked`);
      h.storage.markStageCleared(9);
      h.storage.markLessonViewed('clear');
      h.storage.rememberReplay('s1/grill', 'choiceA');
      h.storage.markStripSeen('strip_act2_open');
      h.storage.unlockStrip('strip_act3_open');
      h.storage.recordPlayedScenarios(['sc_extra']);
      h.storage.recordCodexFromStep({
        turn: 1,
        mission: { num: 1, scenarioId: 'pay-checkout-setup' },
        runLog: [{ logSeq: 1, action: 'clear', ok: true, masteryStage: 's1' }],
      }, 'clear');

      assert.equal(h.store.getItem(MASTERY_KEY), null, `${scope}: MASTERY_KEY must not be written`);
      assert.equal(h.store.getItem(LESSONS_KEY), null, `${scope}: LESSONS_KEY must not be written`);
      assert.equal(h.store.getItem(REPLAY_KEY), null, `${scope}: REPLAY_KEY must not be written`);
      assert.equal(h.store.getItem(CODEX_SEEN_KEY), null, `${scope}: CODEX_SEEN_KEY must not be written`);
      assert.equal(h.store.getItem(SEEN_STRIPS_KEY), null, `${scope}: SEEN_STRIPS_KEY must not be written`);
      assert.equal(h.store.getItem(UNLOCKED_STRIPS_KEY), null, `${scope}: UNLOCKED_STRIPS_KEY must not be written`);

      // Explicit guest duelNickname edit IS allowed and must NOT leak isolated seenCues or mutate other personal fields
      assert.equal(
        h.storage.saveMeta({ duelNickname: `Guest_${scope}` }, { allowIsolated: true }),
        true,
        `${scope}: explicit duelNickname edit must succeed`,
      );
      const savedMeta = JSON.parse(h.store.getItem(META_KEY));
      assert.equal(savedMeta.duelNickname, `Guest_${scope}`);
      assert.deepEqual(savedMeta.seenCues, ['first_night_shift'], `${scope}: isolated seenCues must NOT leak via duelNickname save`);
      assert.deepEqual(savedMeta.clearedStages, [1, 2], `${scope}: clearedStages must remain intact`);
      assert.equal(savedMeta.deskNewItems, 2, `${scope}: deskNewItems must remain intact`);
      assert.deepEqual(savedMeta.unseenTrophies, ['zen_master'], `${scope}: unseenTrophies must remain intact`);
      assert.equal(savedMeta.hideBadgesFromAct1, false, `${scope}: hideBadgesFromAct1 must remain intact`);
    }

    // Compatible duel may unlock duel_challenger without leaking isolated seenCues
    h.storage.setSessionScope('duel');
    h.appState.activeDuelChallenge = { mode: 'run', seed: 1 };
    assert.equal(h.storage.unlockTrophy('duel_challenger'), true);
    h.appState.activeDuelChallenge = null;
    const afterDuelTrophy = JSON.parse(h.store.getItem(META_KEY));
    assert.ok(afterDuelTrophy.trophies.includes('duel_challenger'));
    assert.deepEqual(afterDuelTrophy.seenCues, ['first_night_shift'], 'duel_challenger save must NOT leak isolated seenCues');

    // Fresh profile boss unlock check
    h.store.clear();
    h.appState.meta = h.storage.loadMetaFromStorage();
    assert.equal(h.storage.isPersonalBossUnlocked(), false, 'Fresh profile must NOT have personal boss unlocked');
    h.appState.meta.campaignRunCount = 1;
    assert.equal(h.storage.isPersonalBossUnlocked(), true, 'Completed Ship Week unlocks personal boss');
  } finally {
    h.cleanup();
  }
});

test('Issue #30: partial QuotaExceededError on META_KEY/DAILY_HISTORY_KEY/RUN_RECORD_KEY prevents falsely persisted trophies/stats and reports storage warning', () => {
  const h = createHarness({ throwOnKeys: new Set([META_KEY, DAILY_HISTORY_KEY, RUN_RECORD_KEY]) });
  try {
    h.storage.setSessionScope('personal');
    const unlocked = h.storage.unlockTrophy('run_winner');
    assert.equal(unlocked, false, 'unlockTrophy must return false when META_KEY throws QuotaExceededError');
    assert.equal(h.storage.hasTrophy('run_winner'), false, 'Failed META_KEY write must NOT mutate in-memory trophies');
    assert.equal(h.appState.outcomePersistenceFailed, true, 'Failed trophy write must mark outcomePersistenceFailed');
    assert.equal(h.appState.storageSaveWarning, true, 'Failed trophy write must arm storageSaveWarning');
    assert.ok(
      h.toasts.some((item) => item.stamp === 'noticeStorageQuotaStamp'),
      'Failed META_KEY write must surface storage quota warning toast',
    );
    assert.equal(h.store.getItem(DAILY_HISTORY_KEY), null);
    assert.equal(h.store.getItem(RUN_RECORD_KEY), null);
  } finally {
    h.cleanup();
  }
});

test('Issue #30: syntactically corrupt JSON in all 4 mode slots triggers corrupt-save notice and clears poison', () => {
  const h = createHarness();
  try {
    const cases = [
      ['campaign', CAMPAIGN_SAVE_KEY, () => h.storage.loadSavedCampaign()],
      ['run', RUN_SAVE_KEY, () => h.storage.loadSavedFreeRun()],
      ['daily', DAILY_SAVE_KEY, () => h.storage.loadSavedDaily(getTodayDateStr(), { allowMidnightLive: true })],
      ['boss', BOSS_SAVE_KEY, () => h.storage.loadSavedBoss()],
    ];
    for (const [mode, key, loader] of cases) {
      h.toasts.length = 0;
      h.store.setItem(key, '{broken-json');
      const res = loader();
      assert.equal(res, null, `${mode}: broken JSON must return null`);
      assert.equal(h.store.getItem(key), null, `${mode}: broken JSON must be removed`);
      assert.ok(
        h.toasts.some((item) => item.stamp === 'noticeCorruptSaveStamp' && item.text === `noticeCorruptSaveText_${mode}`),
        `${mode}: syntactically corrupt JSON must surface noticeCorruptSaveText_${mode}, got ${JSON.stringify(h.toasts)}`,
      );
    }

    // Valid expired non-live Daily must NOT emit corrupt notice or be deleted when pruneExpired=false
    h.toasts.length = 0;
    const rng = makeRng(42);
    const oldDailyState = {
      _rng: rng.state,
      seed: 42,
      turn: 0,
      log: [],
      ...GAME_RULES.makeDailyState('2025-01-01', { rand: () => rng.rand() }, { startedAsLiveToday: false }),
    };
    const oldPayload = JSON.stringify({
      version: 1,
      dateStr: '2025-01-01',
      startedAsLiveToday: false,
      state: oldDailyState,
    });
    h.store.setItem(DAILY_SAVE_KEY, oldPayload);
    assert.equal(h.storage.loadSavedDaily(getTodayDateStr(), { allowMidnightLive: false }), null);
    assert.equal(h.toasts.length, 0, 'Valid expired Daily must NOT emit corrupt-save notice');
    assert.equal(h.store.getItem(DAILY_SAVE_KEY), oldPayload, 'Valid expired Daily must NOT be silently deleted');
  } finally {
    h.cleanup();
  }
});

test('Issue #30: clearOneShotUrlParams strips codex/gallery and syncSeededUrlParams preserves reproducible mode+seed(+date)', () => {
  const h = createHarness({ initialUrl: 'https://example.test/play/?codex=1&gallery=1&mode=run&seed=42&lang=ru&fast=1' });
  try {
    h.storage.clearOneShotUrlParams();
    const afterClear = new URL(h.getUrl());
    assert.equal(afterClear.searchParams.has('codex'), false, 'codex must be stripped');
    assert.equal(afterClear.searchParams.has('gallery'), false, 'gallery must be stripped');
    assert.equal(afterClear.searchParams.has('mode'), false, 'mode must be stripped');
    assert.equal(afterClear.searchParams.has('seed'), false, 'seed must be stripped');
    assert.equal(afterClear.searchParams.get('lang'), 'ru', 'lang must be preserved');
    assert.equal(afterClear.searchParams.get('fast'), '1', 'fast must be preserved');

    h.storage.syncSeededUrlParams({ mode: 'run', seed: 777 });
    const afterRun = new URL(h.getUrl());
    assert.equal(afterRun.searchParams.get('mode'), 'run');
    assert.equal(afterRun.searchParams.get('seed'), '777');
    assert.equal(afterRun.searchParams.get('lang'), 'ru');

    h.storage.syncSeededUrlParams({ mode: 'daily', seed: 99, date: '2026-01-05' });
    const afterDaily = new URL(h.getUrl());
    assert.equal(afterDaily.searchParams.get('mode'), 'daily');
    assert.equal(afterDaily.searchParams.get('seed'), '99');
    assert.equal(afterDaily.searchParams.get('date'), '2026-01-05');

    h.storage.syncSeededUrlParams({ mode: 'boss', seed: 55 });
    const afterBoss = new URL(h.getUrl());
    assert.equal(afterBoss.searchParams.get('mode'), 'boss');
    assert.equal(afterBoss.searchParams.get('seed'), '55');
    assert.equal(afterBoss.searchParams.has('date'), false, 'date must be cleared when switching to boss');
  } finally {
    h.cleanup();
  }
});

test('Issue #30: reloadLatestFromStorage recovers out of staleSession when slot is cleared, and cross-tab reset closes native dialogs and strips ?challenge=', () => {
  const h = createHarness({ initialUrl: 'https://example.test/play/?challenge=abc123&codex=1&lang=en' });
  try {
    // Stale boss tab after localStorage.clear() -> boss no longer unlocked -> falls back cleanly to fresh campaign without resurrecting trophies
    h.appState.meta.trophies = ['boss_ko'];
    h.appState.meta.bossUnlocked = true;
    h.appState.staleSession = true;
    h.storage.reloadLatestFromStorage('boss');
    assert.equal(h.appState.staleSession, false, 'reloadLatestFromStorage must clear staleSession');
    assert.deepEqual(h.appState.meta.trophies, [], 'Cleared trophies must not be resurrected');
    assert.equal(h.startCalls.at(-1)?.fn, 'campaign', 'Locked boss after clear must recover to fresh campaign');

    // Stale run tab after localStorage.clear() -> starts fresh run cleanly
    h.appState.staleSession = true;
    h.storage.reloadLatestFromStorage('run');
    assert.equal(h.appState.staleSession, false);
    assert.equal(h.startCalls.at(-1)?.fn, 'run');

    // Global reset in another tab closes open native <dialog> elements & strips ?challenge= / ?codex=
    const fakeDialog = { open: true, closed: false, close() { this.open = false; this.closed = true; } };
    h.openDialogs.push(fakeDialog);
    h.store.setItem('skill-grill-reset-gen-v1', '2');
    assert.equal(h.storage.isResetGenerationStale(), true);
    assert.equal(fakeDialog.closed, true, 'Cross-tab global reset must close open native <dialog> elements');
    const urlAfterReset = new URL(h.getUrl());
    assert.equal(urlAfterReset.searchParams.has('challenge'), false, 'Cross-tab global reset must clear ?challenge=');
    assert.equal(urlAfterReset.searchParams.has('codex'), false, 'Cross-tab global reset must clear ?codex=');
  } finally {
    h.cleanup();
  }
});

test('Issue #30: live overwrite guards detect foreign-tab saves on #end and midnight-resumable Daily saves across modes', () => {
  const h = createHarness();
  try {
    // 1. Foreign-tab Boss save detected by requestStartNewBoss even when current tab is not playing Boss
    startBoss(h.G, 55);
    const bossSnap = h.G.snapshot();
    bossSnap.turn = 1;
    h.store.setItem(BOSS_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-boss',
      writerId: 'other-tab-writer',
      rev: 2,
      state: bossSnap,
    }));
    // Put current tab in finished state (simulating #end)
    const endedBoss = h.G.snapshot();
    endedBoss.boss.bossHp = 0;
    h.G.restore(endedBoss);
    assert.equal(h.storage.isRemoteSaveFresher('boss'), true);
    h.storage.requestStartNewBoss();
    assert.equal(h.confirmCalls.length, 1, 'requestStartNewBoss must prompt when another tab has active BOSS_SAVE_KEY');
    assert.equal(h.confirmCalls[0].textKey, 'confirmOverwriteOtherTabBoss');

    // 2. Foreign-tab Run save detected by requestStartNewFreeRun when current tab is on Run #end
    h.confirmCalls.length = 0;
    startRun(h.G, 77);
    const runSnap = h.G.snapshot();
    h.store.setItem(RUN_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-run',
      writerId: 'other-tab-writer',
      rev: 1,
      state: runSnap,
    }));
    const endedRun = h.G.snapshot();
    endedRun.run.phase = 'finished';
    endedRun.run.bossDefeated = true;
    h.G.restore(endedRun);
    assert.equal(h.storage.isRemoteSaveFresher('run'), true);
    h.storage.requestStartNewFreeRun();
    assert.equal(h.confirmCalls.length, 1, 'requestStartNewFreeRun must prompt when another tab saved RUN_SAVE_KEY');
    assert.equal(h.confirmCalls[0].textKey, 'confirmOverwriteOtherTabRun');

    // 3. Midnight-resumable yesterday Daily detected in Modes & guest-to-own-Daily while currently in Campaign
    h.confirmCalls.length = 0;
    const today = getTodayDateStr();
    const yesterdayDate = new Date(`${today}T12:00:00Z`);
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterday = yesterdayDate.toISOString().slice(0, 10);
    startDaily(h.G, yesterday, { startedAsLiveToday: true });
    const overnightSnap = h.G.snapshot();
    overnightSnap.turn = 1;
    h.store.setItem(DAILY_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'self-daily',
      writerId: TAB_WRITER_ID,
      rev: 2,
      dateStr: yesterday,
      startedAsLiveToday: true,
      state: overnightSnap,
    }));
    // Switch kernel back to Campaign
    h.G.reset(1);
    h.storage.requestPlayDailyFromModes(today);
    assert.equal(h.confirmCalls.length, 1, 'Modes Play Daily after midnight must prompt before overwriting yesterday resumable Daily');
    assert.equal(h.confirmCalls[0].textKey, 'confirmOvernightDaily');

    h.confirmCalls.length = 0;
    h.storage.requestPlayOwnDailyForStreak();
    assert.equal(h.confirmCalls.length, 1, 'Guest-to-own-Daily after midnight must prompt before overwriting yesterday resumable Daily');
    assert.equal(h.confirmCalls[0].textKey, 'confirmOvernightDaily');
  } finally {
    h.cleanup();
  }
});

test('Issue #30 (R1-F8): TOCTOU confirm-modal races resume newly created saves and re-prompt on concurrent Tab B updates', () => {
  const h = createHarness();
  try {
    const today = getTodayDateStr();
    const yesterdayDate = new Date(`${today}T12:00:00Z`);
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterday = yesterdayDate.toISOString().slice(0, 10);

    // 1. Archive Daily (isolated, turn 1) opens confirmLeaveIsolated while today DAILY_SAVE_KEY is empty;
    //    Tab B writes today turn-1 rev-2 save before confirm -> accepting resumes Tab B instead of starting turn 0
    startDaily(h.G, yesterday);
    const archSnap = h.G.snapshot();
    archSnap.turn = 1;
    h.G.restore(archSnap);
    h.storage.setSessionScope('archive');
    assert.equal(h.storage.hasUnsavedIsolatedProgress(), true);

    h.storage.requestPlayDailyFromModes(today);
    assert.equal(h.confirmCalls.length, 1);
    assert.equal(h.confirmCalls[0].textKey, 'confirmLeaveIsolated');

    // Simulate Tab B writing a live today Daily save while confirmLeaveIsolated is open
    const tabBKernel = loadKernel();
    startDaily(tabBKernel.api, today, { startedAsLiveToday: true });
    const tabBSnap = tabBKernel.api.snapshot();
    tabBSnap.turn = 1;
    h.store.setItem(DAILY_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-daily-live',
      writerId: 'other-tab-writer',
      rev: 2,
      dateStr: today,
      startedAsLiveToday: true,
      state: tabBSnap,
    }));

    h.confirmCalls[0].run();
    assert.equal(h.startCalls.length, 0, 'Must resume Tab B daily save instead of calling startDailyGrill');
    assert.equal(h.G.state().turn, 1, 'Resumed daily state must preserve Tab B turn 1');
    assert.equal(JSON.parse(h.store.getItem(DAILY_SAVE_KEY)).sessionId, 'tabB-daily-live');

    // 2. Archive Daily opens confirmLeaveIsolated while DAILY_SAVE_KEY is empty -> Tab B writes overnight save -> re-prompts confirmOvernightDaily
    h.confirmCalls.length = 0;
    h.startCalls.length = 0;
    h.store.removeItem(DAILY_SAVE_KEY);
    h.G.restore(archSnap);
    h.storage.setSessionScope('archive');
    h.storage.requestPlayDailyFromModes(today);
    assert.equal(h.confirmCalls.length, 1);
    assert.equal(h.confirmCalls[0].textKey, 'confirmLeaveIsolated');

    const ovKernel = loadKernel();
    startDaily(ovKernel.api, yesterday, { startedAsLiveToday: true });
    const ovSnap = ovKernel.api.snapshot();
    ovSnap.turn = 1;
    h.store.setItem(DAILY_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-overnight',
      writerId: 'other-tab-writer',
      rev: 2,
      dateStr: yesterday,
      startedAsLiveToday: true,
      state: ovSnap,
    }));

    h.confirmCalls[0].run();
    assert.equal(h.startCalls.length, 0, 'Must not overwrite newly appeared overnight Daily save');
    assert.equal(h.confirmCalls.length, 2, 'Must open confirmOvernightDaily instead of starting today');
    assert.equal(h.confirmCalls[1].textKey, 'confirmOvernightDaily');

    // 3. Explicit replacement flows (Daily, Run, Boss): Tab B advances rev while confirm modal is open -> re-prompts instead of overwriting
    // 3a. requestStartNewDaily
    h.confirmCalls.length = 0;
    h.startCalls.length = 0;
    h.G.reset(1);
    h.storage.setSessionScope('personal');
    h.store.setItem(DAILY_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-daily-r1',
      writerId: 'other-tab-writer',
      rev: 2,
      dateStr: today,
      startedAsLiveToday: true,
      state: tabBSnap,
    }));
    h.storage.requestStartNewDaily(null, { expectedToday: today });
    assert.equal(h.confirmCalls.length, 1);
    assert.equal(h.confirmCalls[0].textKey, 'confirmOverwriteOtherTabDaily');
    // Tab B advances rev 2 -> 3 while confirm modal is open
    h.store.setItem(DAILY_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-daily-r1',
      writerId: 'other-tab-writer',
      rev: 3,
      dateStr: today,
      startedAsLiveToday: true,
      state: { ...tabBSnap, turn: 2 },
    }));
    h.confirmCalls[0].run();
    assert.equal(h.startCalls.length, 0, 'requestStartNewDaily must not overwrite after Tab B rev bump');
    assert.equal(h.confirmCalls.length, 2, 'requestStartNewDaily must re-prompt with fresh overwrite modal');
    assert.equal(h.confirmCalls[1].textKey, 'confirmOverwriteOtherTabDaily');

    // 3b. requestStartNewFreeRun
    h.confirmCalls.length = 0;
    h.startCalls.length = 0;
    const runK = loadKernel();
    startRun(runK.api, 77);
    const runSnap1 = runK.api.snapshot();
    runSnap1.turn = 1;
    h.store.setItem(RUN_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-run-1',
      writerId: 'other-tab-writer',
      rev: 1,
      state: runSnap1,
    }));
    h.storage.requestStartNewFreeRun();
    assert.equal(h.confirmCalls.length, 1);
    assert.equal(h.confirmCalls[0].textKey, 'confirmOverwriteOtherTabRun');
    h.store.setItem(RUN_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-run-2',
      writerId: 'other-tab-writer',
      rev: 2,
      state: { ...runSnap1, turn: 2 },
    }));
    h.confirmCalls[0].run();
    assert.equal(h.startCalls.length, 0, 'requestStartNewFreeRun must not overwrite after Tab B sessionId/rev change');
    assert.equal(h.confirmCalls.length, 2, 'requestStartNewFreeRun must re-prompt');
    assert.equal(h.confirmCalls[1].textKey, 'confirmOverwriteOtherTabRun');

    // 3c. requestStartNewBoss
    h.confirmCalls.length = 0;
    h.startCalls.length = 0;
    const bossK = loadKernel();
    startBoss(bossK.api, 55);
    const bossSnap1 = bossK.api.snapshot();
    bossSnap1.turn = 1;
    h.store.setItem(BOSS_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-boss-1',
      writerId: 'other-tab-writer',
      rev: 1,
      state: bossSnap1,
    }));
    h.storage.requestStartNewBoss();
    assert.equal(h.confirmCalls.length, 1);
    assert.equal(h.confirmCalls[0].textKey, 'confirmOverwriteOtherTabBoss');
    h.store.setItem(BOSS_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-boss-1',
      writerId: 'other-tab-writer',
      rev: 2,
      state: { ...bossSnap1, turn: 2 },
    }));
    h.confirmCalls[0].run();
    assert.equal(h.startCalls.length, 0, 'requestStartNewBoss must not overwrite after Tab B rev bump');
    assert.equal(h.confirmCalls.length, 2, 'requestStartNewBoss must re-prompt');
    assert.equal(h.confirmCalls[1].textKey, 'confirmOverwriteOtherTabBoss');

    // 3d. requestPlayOwnDailyForStreak overnight confirm -> Tab B creates today save -> resumes today save
    h.confirmCalls.length = 0;
    h.startCalls.length = 0;
    h.store.setItem(DAILY_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-overnight-own',
      writerId: 'other-tab-writer',
      rev: 1,
      dateStr: yesterday,
      startedAsLiveToday: true,
      state: ovSnap,
    }));
    h.storage.requestPlayOwnDailyForStreak();
    assert.equal(h.confirmCalls.length, 1);
    assert.equal(h.confirmCalls[0].textKey, 'confirmOvernightDaily');
    h.store.setItem(DAILY_SAVE_KEY, JSON.stringify({
      version: 1,
      sessionId: 'tabB-today-own',
      writerId: 'other-tab-writer',
      rev: 2,
      dateStr: today,
      startedAsLiveToday: true,
      state: tabBSnap,
    }));
    h.confirmCalls[0].run();
    assert.equal(h.startCalls.length, 0, 'requestPlayOwnDailyForStreak must resume newly created today save');
    assert.equal(h.G.state().daily?.dateStr, today);
    assert.equal(h.G.state().turn, 1);
  } finally {
    h.cleanup();
  }
});

test('Issue #30 (R2 / R1-F8): active yesterday Daily in Tab A prioritizes resuming Tab B live today save without loop or overwrite', () => {
  const h = createHarness();
  try {
    h.storage.bindListeners();
    const origStartDailyGrill = h.coord.startDailyGrill;
    h.coord.startDailyGrill = (dateStr, opts = {}) => {
      origStartDailyGrill(dateStr, opts);
      startDaily(h.G, dateStr, { startedAsLiveToday: true });
      h.storage.beginPersonalSession('daily');
      h.storage.saveDailyProgress();
    };

    const today = getTodayDateStr();
    const yesterdayDate = new Date(`${today}T12:00:00Z`);
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterday = yesterdayDate.toISOString().slice(0, 10);

    const stepOneRealMove = (api) => {
      const legal = api.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
      const pick = legal.find((id) => id !== 'clear' && id !== 'compact' && id !== 'handoff' && id !== 'wait') || legal[0];
      assert.equal(api.step(pick), true, `Expected real move ${pick} to succeed`);
    };

    // Case 1: Active personal yesterday Daily in Tab A -> click Play Daily in Modes -> confirmOvernightDaily opens ->
    // Tab B starts today Daily and makes a real move (rev 2, turn 1) + storage event -> accepting ONCE resumes Tab B save!
    startDaily(h.G, yesterday, { startedAsLiveToday: true });
    stepOneRealMove(h.G);
    h.storage.setSessionScope('personal');
    h.appState.activeModal = 'modes';
    h.appState.activeSessionId = 'tabA-yesterday-1';
    h.appState.activeSessionRev = 2;
    const yestPayload = JSON.stringify({
      version: 1,
      sessionId: 'tabA-yesterday-1',
      writerId: TAB_WRITER_ID,
      rev: 2,
      dateStr: yesterday,
      startedAsLiveToday: true,
      state: h.G.snapshot(),
    });
    h.store.setItem(DAILY_SAVE_KEY, yestPayload);
    h.storage.captureSessionBaseline(DAILY_SAVE_KEY, yestPayload);

    h.storage.requestPlayDailyFromModes(today);
    assert.equal(h.confirmCalls.length, 1, 'Case 1: must open confirmOvernightDaily');
    assert.equal(h.confirmCalls[0].textKey, 'confirmOvernightDaily');

    // Tab B starts today Daily, executes a real kernel move, writes rev 2, and dispatches cross-tab storage event
    const tabB = loadKernel();
    startDaily(tabB.api, today, { startedAsLiveToday: true });
    stepOneRealMove(tabB.api);
    assert.equal(tabB.api.state().turn, 1);
    const todayPayload = JSON.stringify({
      version: 1,
      sessionId: 'tabB-today-live-1',
      writerId: 'other-tab-writer',
      rev: 2,
      dateStr: today,
      startedAsLiveToday: true,
      state: tabB.api.snapshot(),
    });
    h.store.setItem(DAILY_SAVE_KEY, todayPayload);
    h.dispatchStorage({ key: DAILY_SAVE_KEY, newValue: todayPayload });
    assert.equal(h.appState.staleSession, true, 'Case 1: storage event marks Tab A stale');

    // Accepting ONCE must resume Tab B today save directly (no second overnight prompt, no startDailyGrill overwrite)
    h.confirmCalls[0].run();
    assert.equal(h.confirmCalls.length, 1, 'Case 1: single acceptance must NOT re-open a second overnight prompt');
    assert.equal(h.startCalls.length, 0, 'Case 1: must NOT call startDailyGrill and overwrite Tab B save');
    assert.equal(h.appState.activeModal, null, 'Case 1: modes modal closes after resume');
    assert.equal(h.appState.staleSession, false, 'Case 1: staleSession cleared after resume');
    assert.equal(h.appState.activeSessionId, 'tabB-today-live-1', 'Case 1: adopts Tab B sessionId');
    assert.equal(h.G.state().daily?.dateStr, today, 'Case 1: Tab A must now be on today Daily');
    assert.equal(h.G.state().turn, 1, 'Case 1: Tab A must preserve Tab B turn 1');
    const storedAfter1 = JSON.parse(h.store.getItem(DAILY_SAVE_KEY));
    assert.equal(storedAfter1.sessionId, 'tabB-today-live-1');
    assert.equal(storedAfter1.state.turn, 1);

    // Case 2: Active personal yesterday Daily in Tab A -> Tab B starts today Daily and makes a real move BEFORE Tab A clicks Play Daily ->
    // clicking Play Daily in Tab A resumes Tab B today save immediately without an overnight prompt!
    h.confirmCalls.length = 0;
    h.startCalls.length = 0;
    h.appState.staleSession = false;
    h.appState.activeModal = 'modes';
    startDaily(h.G, yesterday, { startedAsLiveToday: true });
    stepOneRealMove(h.G);
    h.storage.setSessionScope('personal');
    h.appState.activeSessionId = 'tabA-yesterday-2';
    h.appState.activeSessionRev = 2;
    const yestPayload2 = JSON.stringify({
      version: 1,
      sessionId: 'tabA-yesterday-2',
      writerId: TAB_WRITER_ID,
      rev: 2,
      dateStr: yesterday,
      startedAsLiveToday: true,
      state: h.G.snapshot(),
    });
    h.store.setItem(DAILY_SAVE_KEY, yestPayload2);
    h.storage.captureSessionBaseline(DAILY_SAVE_KEY, yestPayload2);

    const tabB2 = loadKernel();
    startDaily(tabB2.api, today, { startedAsLiveToday: true });
    stepOneRealMove(tabB2.api);
    assert.equal(tabB2.api.state().turn, 1);
    const todayPayload2 = JSON.stringify({
      version: 1,
      sessionId: 'tabB-today-live-2',
      writerId: 'other-tab-writer',
      rev: 2,
      dateStr: today,
      startedAsLiveToday: true,
      state: tabB2.api.snapshot(),
    });
    h.store.setItem(DAILY_SAVE_KEY, todayPayload2);
    h.dispatchStorage({ key: DAILY_SAVE_KEY, newValue: todayPayload2 });
    assert.equal(h.appState.staleSession, true, 'Case 2: storage event marks Tab A stale');

    h.storage.requestPlayDailyFromModes(today);
    assert.equal(h.confirmCalls.length, 0, 'Case 2: must resume live today save immediately without an overnight overwrite prompt');
    assert.equal(h.startCalls.length, 0, 'Case 2: must NOT call startDailyGrill');
    assert.equal(h.appState.activeModal, null, 'Case 2: modes modal closes after resume');
    assert.equal(h.appState.staleSession, false, 'Case 2: staleSession cleared after resume');
    assert.equal(h.appState.activeSessionId, 'tabB-today-live-2', 'Case 2: adopts Tab B sessionId');
    assert.equal(h.G.state().daily?.dateStr, today);
    assert.equal(h.G.state().turn, 1);
    const storedAfter2 = JSON.parse(h.store.getItem(DAILY_SAVE_KEY));
    assert.equal(storedAfter2.sessionId, 'tabB-today-live-2');
    assert.equal(storedAfter2.state.turn, 1);
  } finally {
    h.cleanup();
  }
});
