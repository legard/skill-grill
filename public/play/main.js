// Thin coordinator for Skill Grill (/play/):
// - Explicit appState object (zero scattered module-level mutable lets)
// - Dynamic on-demand loaders for workshop-ui.js, modes-modal-ui.js, end-modal-ui.js, desk.js (Task 0010)
// - Narrow { container/elements, data, commands } adapters for modes-modal-ui, end-modal-ui, run-map-ui
// - Unified UI & window.__GA__.step game-fact processing path (no direct UI mutations of S)

import GAME_RULES, {
  PERSONAS,
  MODE_POLICIES,
  getViewModel,
  getModePolicy,
  requestHint,
  preserveMonotonicRunFlags,
  buildDailyShareText,
  buildDuelUrl as buildDuelChallengeUrl,
  buildDuelVerdictData,
  parseDuelFromSearch,
} from './rules.js';
import { STAGE_SLOTS, TROPHIES } from './scenarios.js';
import { buildDailyArchiveEntries, buildSavedDailyShareState, getDailyInfo, normalizeDailyDate, parseStrictDailyDate } from './daily.js';
import { buildTomorrowPlan } from './codex.js';
import { hasPreciseGlossaryWin, recordWitnessedProjectScenes } from './project.js';
import { clearForecastCache } from './forecast.js';
import {
  renderRunMap as renderRunMapUi,
  renderOvertimeModal as renderOvertimeModalUi,
} from './run-map-ui.js';
import { mergeMastery } from './guide.js';
import {
  SUPPORTED_LOCALES,
  nextLocaleInCycle,
  normalizeLocale,
  resolveLocale,
  saveLocalePreference,
  loadLocale,
  getLocalePack,
  t as i18nT,
} from './i18n/index.js';
import {
  soundEngine,
  VICTORY_FANFARE_CUES,
  isRetroChipSelectionId,
  cueKindForOutcome,
  planBossTurnCues,
} from './sound.js';
import { sampleStack } from './game-feel.js';
import {
  collectUiElements,
  getGoalStatusMeta as getGoalStatusMetaShared,
  getRetroClearLabel as getRetroClearLabelShared,
  getTodayDateStr,
  hideBootLocaleError,
  isMainCampaignState,
  makeRng,
  renderPortraitInto as renderPortraitIntoShared,
  showBootLocaleError,
  stripTouchHotkeyHints,
  supportsCodexProgression,
} from './ui-shared.js';
import {
  BOSS_SAVE_KEY,
  CAMPAIGN_SAVE_KEY,
  DAILY_SAVE_KEY,
  MASTERY_KEY,
  REPLAY_KEY,
  RUN_SAVE_KEY,
  SEEN_STRIPS_KEY,
  TOUR_SEEN_KEY,
  UNLOCKED_STRIPS_KEY,
  createStorageController,
  enforceMonotonicCleanRunForfeit,
  isValidLevelEntrySnapshotFor,
  readResetGeneration,
} from './storage.js';
import { createFxBridge } from './fx-bridge.js';
import { createDisclosuresController } from './disclosures.js';
import { createBoardUi } from './board-ui.js';
import { TEAM_STICKERS, createModalsUi } from './modals-ui.js';

const $ = (sel) => document.querySelector(sel);
const ui = collectUiElements(document);

const query = new URLSearchParams(location.search);
const hasSeedParam = query.has('seed');
const initialSeed = (Number(query.get('seed')) >>> 0) || 1;
const fastMode = query.has('fast');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const initialResetGen = readResetGeneration();

// Single explicit mutable application state (replaces 118 scattered module-level lets)
const appState = {
  // Environment / query flags
  query,
  hasSeedParam,
  initialSeed,
  fastMode,
  reducedMotion,

  // On-demand dynamic module loader cache (Task 0010)
  workshopUiMod: null,
  workshopUiPromise: null,
  modesUiMod: null,
  modesUiPromise: null,
  endUiMod: null,
  endUiPromise: null,
  deskMod: null,
  deskModPromise: null,
  deskPrefetchFailed: false,
  openWeekDeskFn: null,
  lazyInFlight: new Set(),

  // Boot, locale & runtime perf counters
  isBooting: false,
  renderDeckCount: 0,
  syncDomCount: 0,
  currentLocale: resolveLocale(),
  dict: {},
  localeSwitchSeq: 0,

  // Cached pointer geometry (0 getBoundingClientRect on pointermove)
  activeTiltCard: null,
  activeTiltBox: null,
  cachedBotPortraitCenter: null,
  pointerDownResetTimer: 0,

  // Persistence, session fencing & milestones
  sessionScope: hasSeedParam ? 'seeded' : 'personal',
  campaignAutosaveBlocked: hasSeedParam,
  localResetGeneration: initialResetGen,
  isolatedSession: false,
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
  lastKnownStage: null,
  lastStepSnapshot: null,
  pendingUiStepPresentation: null,
  victoryRecordedForRun: false,
  currentRunToken: 0,
  lastRunEarnedTrophies: [],
  pendingTurnTrophyIds: [],
  lastRecordedMasteryLogSeq: 0,
  activeDuelChallenge: null,
  bossRematchCount: 0,
  lastBossPattern: null,
  modesDetailTab: null,
  trophyBossCertOpen: false,
  resetAllArmed: false,
  resetAllArmTimer: null,

  // Profile collections (hydrated by storage controller immediately below)
  meta: null,
  runRecord: null,
  dailyHistory: null,
  mastery: null,
  codexSeen: null,
  clearedStages: new Set(),
  seenCues: new Set(),
  seenStrips: new Set(),
  unlockedStrips: new Set(['strip_act1_open']),
  viewedLessons: new Set(),

  // Turn, hint & boss presentation state
  hintData: null,
  hintsUsed: 0,
  runHintsUsed: 0,
  hintCountedThisTurn: false,
  directHintCountedThisTurn: false,
  mattPokeCount: 0,
  activeMattPokeIndex: null,
  pendingRetroReplaceChoice: null,
  pendingHandDeal: false,
  endWasVisible: false,
  pendingEndVictory: false,
  lastBossExchangeSeq: -1,
  lastBossPhase: 0,
  bossPhaseBannerTimer: null,

  // Mobile layout, sheets & More drawer
  mobileShelfExpanded: false,
  lastWasMobileViewport: window.innerWidth <= 780,
  mobileFocusedAction: null,
  mobileCommitInFlight: false,
  moreDrawerOpen: false,
  deskScrollBeforeDrawer: null,
  lastMoreDrawerStageKey: '',
  activeMobileSheet: null,
  mobileSheetReturnFocus: null,
  mobileSheetReturnSelector: null,
  mobileSheetInertEls: new Map(),
  stackClearPreviewExpanded: false,
  lastStackClearStageKey: '',
  mobileToastTimer: null,

  // Modals, guide, codex, comics, scenes, tour & focus restoration
  activeModal: null,
  journalMode: null,
  journalActiveTab: 'dossier',
  journalOpener: null,
  debriefModalSource: 'stage',
  debriefFullWeekMode: 'issues',
  pendingConfirm: null,
  stage1FirstFileId: null,
  lastGuidePolicyId: null,
  previewPersonaId: null,
  pendingPersonaId: null,
  codexActiveCategory: 'all',
  codexPromptFormat: 'plain',
  tomorrowTaskDraft: '',
  activeComic: null,
  activeSceneState: null,
  activeTour: null,
  tourSavedMobileShelfOpen: null,
  standaloneCodex: false,
  bookPage: 'catalog',
  bookAxis: 0,
  onlyViewed: false,
  activeGuideTab: 'quick',
  bookHistory: [],
  lastFocusedEl: null,
  lastFocusedMeta: null,
  lastActiveDialogEl: null,

  // Disclosures & JIT cues
  activeJitCues: [],
  lastObservedShift: null,
  lastObservedRetro: false,
  infoOwner: null,
  infoPinned: false,
  infoActId: null,
  infoAnchorMeta: null,
  suppressHoverUntilMove: false,
  suppressHoverOriginX: null,
  suppressHoverOriginY: null,
  lastPointerX: null,
  lastPointerY: null,
  pointerDownInCardInfo: false,

  // VFX, audio & SR announcements
  lastVfxEvent: null,
  activeVfxTimers: [],
  idleTimer: null,
  lastInput: 0,
  lastAmbience: -Infinity,
  lastArtStageSnapshot: { version: 1, actors: [] },
  audioToastTimer: null,
  lastSrAnnouncement: '',
};

// On-demand dynamic loaders for heavy deferred screens (Task 0010, zero-build native ESM)
function createLazyLoader(modKey, promiseKey, loadFn) {
  return () => {
    if (appState[modKey]) return Promise.resolve(appState[modKey]);
    if (!appState[promiseKey]) {
      appState[promiseKey] = loadFn().then((mod) => {
        appState[modKey] = mod;
        return mod;
      }).catch((err) => {
        appState[promiseKey] = null;
        throw err;
      });
    }
    return appState[promiseKey];
  };
}
const loadWorkshopUi = createLazyLoader('workshopUiMod', 'workshopUiPromise', () => import('./workshop-ui.js'));
const loadModesUi = createLazyLoader('modesUiMod', 'modesUiPromise', () => import('./modes-modal-ui.js'));
const loadEndUi = createLazyLoader('endUiMod', 'endUiPromise', () => import('./end-modal-ui.js'));
const loadDeskMod = createLazyLoader('deskMod', 'deskModPromise', () => import('./desk.js'));

function captureRunGuard() {
  const token = appState.currentRunToken;
  const resetGen = appState.localResetGeneration;
  return () => appState.currentRunToken === token && appState.localResetGeneration === resetGen;
}

function invalidatePointerRectCaches() {
  appState.activeTiltCard = null;
  appState.activeTiltBox = null;
  appState.cachedBotPortraitCenter = null;
}

// Kernel setup (preserves window.GAKernel & window.__GA__ compatibility)
const kernel = window.GAKernel(GAME_RULES);
const G = kernel.api;
window.__GA__ = G;
window.__GA_READY__ = false;

function t(key, vars = {}) {
  return i18nT(appState.currentLocale, key, vars);
}

// Coordinator dispatch facade shared across extracted UI/storage modules (0 ESM cycles)
const coord = {
  REPLAY_KEY,
  TOUR_SEEN_KEY,
  enforceMonotonicCleanRunForfeit,
  isMainCampaignState,
  supportsCodexProgression,
  loadWorkshopUi,
  loadModesUi,
  loadEndUi,
  loadDeskMod,
  renderPortraitInto(container, speaker, emotion = 'calm') {
    renderPortraitIntoShared(container, speaker, emotion, {
      t,
      onPlayTeamPose: (el) => fx.playTeamPose(el),
    });
  },
  getRetroClearLabel(mission) {
    return getRetroClearLabelShared(mission, t);
  },
  getGoalStatusMeta(item, opts) {
    return getGoalStatusMetaShared(item, t, opts);
  },
};

const storage = createStorageController({ ui, appState, kernel, G, t, coord });
const fx = createFxBridge({ ui, appState, kernel, G, t, coord });
const disclosures = createDisclosuresController({ ui, appState, kernel, G, t, coord });
const board = createBoardUi({ ui, appState, kernel, G, t, coord });
const modals = createModalsUi({ ui, appState, kernel, G, t, coord });

Object.assign(coord, storage, fx, disclosures, board, modals, {
  buildDuelUrl,
  generateAndShareResultPng,
  getExplicitUrlLocale,
  updateLocaleButtons,
  handleLocaleButtonClick,
  switchLocale,
  resetRunUIState,
  startDailyGrill,
  startBossFight,
  startFreeRun,
  startFreshCampaign,
  chooseCampaignStage,
  requestFreshCampaign,
  retryCurrentStage,
  selectRetroCard,
  showWayfinderMap,
  stepAction,
  getStageBadgeModalTarget,
  renderModesModal,
  openDailyArchiveInModes,
  openFreeRunEntry,
  renderRunMap,
  renderOvertimeModal,
  updateEndScrollHint,
  renderEndModal,
});

// Hydrate initial profile state from localStorage via storage controller
appState.meta = storage.loadMetaFromStorage();
appState.bossRematchCount = appState.meta.bossRematchCount || 0;
appState.lastBossPattern = appState.meta.lastBossPattern || null;
appState.runRecord = storage.loadRunRecordFromStorage();
appState.dailyHistory = storage.loadDailyHistoryFromStorage();
appState.codexSeen = new Set(storage.loadCodexSeenFromStorage());
appState.viewedLessons = new Set(storage.loadViewedLessons());
appState.mastery = mergeMastery(appState.localResetGeneration, storage.loadJson(MASTERY_KEY, null));
appState.clearedStages = new Set(appState.meta.clearedStages);
appState.seenCues = new Set(appState.meta.seenCues);
appState.seenStrips = new Set(storage.loadStringArray(SEEN_STRIPS_KEY, []));
appState.unlockedStrips = new Set(['strip_act1_open', ...storage.loadStringArray(UNLOCKED_STRIPS_KEY, ['strip_act1_open'])]);

function buildDuelUrl(view) {
  const base = `${location.origin}${location.pathname}`;
  return buildDuelChallengeUrl(view, base, {
    moves: (view && view.daily && view.daily.moves) || (kernel.S && kernel.S.turn) || 0,
    nickname: appState.meta.duelNickname || '',
  });
}

function getReleasePassOpts() {
  return {
    equippedBadge: appState.meta.equippedBadge || null,
    goldenBot: Boolean(appState.meta.goldenBot && storage.hasTrophy('survived_vibecode')),
  };
}

async function generateAndShareResultPng(view, { onRetry = null } = {}) {
  const isSameRun = captureRunGuard();
  let mod;
  try {
    mod = await loadEndUi();
  } catch {
    if (isSameRun()) disclosures.showLazyLoadErrorToast(onRetry);
    return 'failed';
  }
  if (!isSameRun()) return 'cancelled';
  return mod.generateAndShareResultPng(view, appState.currentLocale, getReleasePassOpts());
}

// =========================================================
// LOCALE & STATIC I18N
// =========================================================
function getExplicitUrlLocale() {
  try {
    return normalizeLocale(new URLSearchParams(location.search).get('lang'));
  } catch {
    return null;
  }
}

function getLocaleSwitchButtons() {
  return [
    ui.localeBtn,
    ui.menuLocaleBtn,
    ui.codexLocaleBtn,
    ui.comicLocaleBtn,
    ui.reviewLocaleBtn,
    ui.glossaryLocaleBtn,
    ui.wayfinderLocaleBtn,
    ui.tourLocaleBtn,
    ui.endLocaleBtn,
    ui.modesLocaleBtn,
    ui.trophiesLocaleBtn,
    ui.overtimeLocaleBtn,
    ui.guideLocaleBtn,
  ].filter(Boolean);
}

function updateLocaleButtons() {
  const nextLocale = nextLocaleInCycle(appState.currentLocale);
  const allBtns = [...getLocaleSwitchButtons(), ui.sceneLocaleBtn, $('#project-locale-btn'), $('#desk-locale-btn'), $('#workshop-locale-btn')].filter(Boolean);
  for (const btn of allBtns) {
    if (btn === ui.localeBtn || btn === ui.sceneLocaleBtn) {
      btn.setAttribute('data-ga-locale-switch', nextLocale);
    }
    btn.title = t('langSwitchTitle');
    if (btn !== ui.menuLocaleBtn) {
      btn.setAttribute('aria-label', t('langSwitchAria'));
    }
    btn.querySelectorAll('[data-lang-opt]').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-lang-opt') === appState.currentLocale);
    });
  }
}

function applyStaticI18n() {
  document.documentElement.lang = appState.currentLocale;
  document.title = t('docTitle');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = key === 'menuMuteActiveBanner' ? stripTouchHotkeyHints(t(key)) : t(key);
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const key = el.getAttribute('data-i18n-html');
    if (key) el.innerHTML = t(key);
  });
  coord.syncGuideForPolicy(kernel.S ? getModePolicy(kernel.S) : MODE_POLICIES.ship_week_v3);
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (!key) return;
    if (key === 'tickSmartTitle') {
      const smartMax = Number(kernel.S && kernel.S.mission && kernel.S.mission.smartZoneOverride) || 100;
      el.title = t(key, { k: smartMax });
    } else {
      el.title = stripTouchHotkeyHints(t(key));
    }
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria');
    if (key) el.setAttribute('aria-label', stripTouchHotkeyHints(t(key)));
  });

  updateLocaleButtons();
}

async function switchLocale(targetLocale, { persist = true } = {}) {
  if (SUPPORTED_LOCALES.includes(targetLocale) && targetLocale === appState.currentLocale) return;
  coord.disarmResetAll();
  const prevPinnedInfo = (appState.infoPinned && !ui.cardInfo.hidden && appState.infoAnchorMeta)
    ? { actId: appState.infoActId, anchorMeta: appState.infoAnchorMeta }
    : null;
  const next = SUPPORTED_LOCALES.includes(targetLocale)
    ? targetLocale
    : nextLocaleInCycle(appState.currentLocale);
  const seq = ++appState.localeSwitchSeq;
  try {
    await loadLocale(next);
  } catch {
    if (seq !== appState.localeSwitchSeq) return;
    coord.showNoticeToast(t('noticeLocaleLoadStamp'), t('noticeLocaleLoadText'), { tone: 'danger', durationMs: 4200 });
    return;
  }
  if (seq !== appState.localeSwitchSeq) return;
  appState.currentLocale = next;
  appState.dict = getLocalePack(appState.currentLocale);
  if (persist) {
    saveLocalePreference(appState.currentLocale);
    try {
      const nextUrl = new URL(location.href);
      if (nextUrl.searchParams.has('lang')) {
        nextUrl.searchParams.set('lang', appState.currentLocale);
        history.replaceState(null, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      }
    } catch { /* ignore history restrictions */ }
  }
  applyStaticI18n();
  coord.disarmResetAll();
  coord.hideCardInfo();
  if (appState.activeModal === 'confirm' && appState.pendingConfirm) {
    coord.applyConfirmModalCopy(appState.pendingConfirm);
  }
  if (appState.activeTour) {
    const view = kernel.S ? getViewModel(kernel.S, appState.currentLocale) : null;
    if (!coord.canRunBoardTour(view)) {
      coord.closeSpotlightTour();
    } else {
      appState.activeTour.steps = coord.getTourSteps(view);
      if (appState.activeTour.currentIdx >= appState.activeTour.steps.length) {
        appState.activeTour.currentIdx = Math.max(0, appState.activeTour.steps.length - 1);
      }
      coord.renderTourStep();
    }
  }
  if (appState.activeComic) {
    const rebuilt = coord.buildComicPanels(appState.activeComic.stripId, appState.activeComic.archetypeId);
    if (rebuilt && rebuilt.panels.length) {
      appState.activeComic.title = rebuilt.title;
      appState.activeComic.day = rebuilt.day;
      appState.activeComic.panels = rebuilt.panels;
      coord.renderComicOverlay();
    }
  }
  if (appState.hintData && kernel.S) {
    if (appState.hintData.isMapHint && disclosures.isInFreeRunMap()) {
      appState.hintData = { isMapHint: true };
    } else if (kernel.S.boss && kernel.S.boss.active && appState.hintData.isHijack) {
      appState.hintData = {
        level: 2,
        actionId: 'boss_guard',
        speaker: 'matt',
        emotion: 'boss',
        isHijack: true,
        bark: t('boss_whisper_hijack_bark'),
        text: t('boss_whisper_hijack_text'),
      };
    } else {
      const targetLevel = appState.hintData.checkShiftBlocked ? 2 : (appState.hintData.level || 1);
      appState.hintData = requestHint(kernel.S, appState.currentLocale, { level: targetLevel, record: false });
    }
  }
  if (kernel.S) coord.syncDOM();
  if (coord.journal && coord.journal.open && appState.journalMode === 'dossier' && kernel.S) {
    coord.openProjectDetails({ preserveTab: true, preserveViewState: true });
  }
  const openWorkshopEl = document.querySelector('dialog#workshop[open]');
  if (openWorkshopEl && typeof openWorkshopEl._refreshLocale === 'function') openWorkshopEl._refreshLocale();
  const openDeskEl = $('#week-desk');
  if (openDeskEl && openDeskEl.open && kernel.S && typeof openDeskEl._refreshLocale === 'function') {
    openDeskEl._refreshLocale(getViewModel(kernel.S, appState.currentLocale).resources.hoursLabel);
  }
  updateLocaleButtons();
  if (appState.activeModal === 'guide') coord.updateGuideScrollHint();
  if (appState.activeTour) coord.positionTourElements();
  disclosures.restorePinnedInfoAfterLocaleSwitch(prevPinnedInfo);
}

// =========================================================
// NARROW MODAL & RUN-MAP UI ADAPTERS
// =========================================================
function stateHasRunProgress(st) {
  if (!st || typeof st !== 'object') return false;
  const dayNum = st.run ? (st.run.day || 1) : 1;
  return Boolean(
    st.turn > 0
    || st.stagesCleared > 0
    || dayNum > 1
    || (st.run && (st.run.phase !== 'map' || (Array.isArray(st.run.completedNodes) && st.run.completedNodes.length > 0))),
  );
}

function stateHasDailyProgress(st) {
  return Boolean(st && typeof st === 'object' && (st.turn > 0 || st.stagesCleared > 0));
}

function buildModesRenderArgs(view, { focusPersonaId = null } = {}) {
  storage.refreshDailyStreakForToday();
  const today = getTodayDateStr();
  const dailyInfo = getDailyInfo(today, appState.currentLocale);
  const archiveEntries = buildDailyArchiveEntries(today, appState.dailyHistory.playedDates, appState.currentLocale, 7);
  const inDaily = Boolean(view.daily && view.daily.active);
  const inRun = Boolean(view.run && view.run.active);
  const inBoss = Boolean(view.boss && view.boss.active);
  const inCampaign = !inDaily && !inRun && !inBoss;
  const saved = storage.loadSavedCampaign();
  const savedRun = storage.loadSavedFreeRun();
  const savedDaily = storage.loadSavedDaily(today);
  const isPlaying = G.status() === 'playing';
  const S = kernel.S;
  const inPersonalRun = Boolean(inRun && !appState.isolatedSession && isPlaying);
  const inPersonalDaily = Boolean(
    inDaily
    && !appState.isolatedSession
    && isPlaying
    && S
    && S.daily
    && (normalizeDailyDate(S.daily.dateStr) === today || Boolean(S.daily.startedAsLiveToday)),
  );
  const isOvernightPersonalDaily = Boolean(
    inPersonalDaily
    && S
    && S.daily
    && normalizeDailyDate(S.daily.dateStr) !== today,
  );
  const hasActiveOrSavedRun = Boolean(inPersonalRun || savedRun);
  const runDayNum = Math.max(
    inPersonalRun && S && S.run ? (S.run.day || 1) : 1,
    savedRun && savedRun.state && savedRun.state.run ? (savedRun.state.run.day || 1) : 1,
  );
  const hasActiveOrSavedDaily = Boolean(inPersonalDaily || savedDaily);
  const dailyStageNum = Math.max(
    inPersonalDaily && S ? Math.min((S.stage || 0) + 1, S.totalStages || 2) : 1,
    savedDaily && savedDaily.state ? Math.min((savedDaily.state.stage || 0) + 1, savedDaily.state.totalStages || 2) : 1,
  );
  const activeMode = inBoss ? 'boss' : (inDaily ? 'daily' : (inRun ? 'run' : 'campaign'));

  const todayRec = appState.dailyHistory.playedDates && appState.dailyHistory.playedDates[today];
  const todaySavedState = todayRec && todayRec.won
    ? buildSavedDailyShareState(today, todayRec, appState.currentLocale)
    : null;
  const formatTodayShareText = () => (todaySavedState
    ? buildDailyShareText(todaySavedState, buildDuelUrl(todaySavedState), appState.currentLocale)
    : '');
  const todayShare = todaySavedState ? {
    rank: todaySavedState.rank.rank,
    score: todaySavedState.rank.score,
    repoHealth: todaySavedState.repoHealth,
    nickname: appState.meta.duelNickname || '',
    shareText: formatTodayShareText(),
  } : null;

  return {
    container: ui.modesGrid,
    data: {
      t,
      locale: appState.currentLocale,
      today,
      dailyInfo,
      archiveEntries,
      activeMode,
      detailTab: appState.modesDetailTab,
      focusPersonaId,
      collection: {
        trophiesDone: TROPHIES.filter((tr) => storage.hasTrophy(tr.id)).length,
        trophiesTotal: TROPHIES.length,
        stickersDone: TEAM_STICKERS.filter(([id]) => storage.hasTrophy(id)).length,
        stickersTotal: TEAM_STICKERS.length,
        deskDone: Math.min(10, Math.max(appState.clearedStages.size, S && isMainCampaignState(S) ? (S.stagesCleared || 0) : 0)),
        equippedLabel: modals.getEquippedBadgeLabel(),
      },
      campaign: {
        savedStageNum: saved && saved.state && saved.state.mission ? saved.state.mission.num : null,
        clearedCount: appState.clearedStages.size,
        canReplaySameProject: Boolean(appState.meta.campaignRunCount > 0 || saved),
        canRotateFinale: Boolean(appState.meta.campaignRunCount > 0),
        rotateFinale: Boolean(appState.meta.rotateFinale),
      },
      run: {
        bestDays: appState.runRecord.bestDays,
        bestSeed: appState.runRecord.bestSeed,
        hasActiveOrSaved: hasActiveOrSavedRun,
        dayNum: runDayNum,
        personas: PERSONAS.map((p) => ({ id: p.id, unlocked: storage.isPersonaUnlocked(p) })),
        activePersonaId: appState.pendingPersonaId || appState.meta.selectedPersona,
        previewPersonaId: appState.previewPersonaId,
      },
      daily: {
        streak: appState.dailyHistory.streak,
        wins: appState.dailyHistory.wins,
        hasActiveOrSaved: hasActiveOrSavedDaily,
        stageNum: dailyStageNum,
        isOvernightPersonal: isOvernightPersonalDaily,
        todayShare,
      },
      boss: {
        unlocked: Boolean(appState.meta.campaignRunCount > 0 || appState.meta.bossDefeated),
        defeated: Boolean(appState.meta.bossDefeated),
      },
    },
    commands: {
      playClick: () => soundEngine.playClick(),
      onPlayCampaign: () => {
        if (inCampaign && !appState.isolatedSession) {
          modals.setModal(null);
          return;
        }
        storage.guardIsolatedLeave(() => {
          modals.setModal(null);
          if (!storage.resumeSavedCampaign()) startFreshCampaign(appState.initialSeed);
        });
      },
      onReplaySameProject: () => {
        storage.guardIsolatedLeave(() => {
          modals.setModal(null);
          startFreshCampaign((kernel.S ? kernel.S.seed : appState.initialSeed) + 1, { replaySameProject: true });
        });
      },
      onToggleRotateFinale: (enabled) => {
        storage.saveMeta({ rotateFinale: Boolean(enabled) });
      },
      onStartRotatedFinale: () => {
        storage.guardIsolatedLeave(() => {
          modals.setModal(null);
          storage.saveMeta({ rotateFinale: true });
          startFreshCampaign((kernel.S ? kernel.S.seed : appState.initialSeed) + 1, { rotateFinale: true });
        });
      },
      onPlayRun: () => {
        if (hasActiveOrSavedRun) {
          if (inPersonalRun && !appState.staleSession && !storage.isRemoteSaveFresher('run')) {
            modals.setModal(null);
            return;
          }
          storage.guardIsolatedLeave(() => {
            modals.setModal(null);
            if (!storage.resumeSavedFreeRun()) startFreeRun();
          });
          return;
        }
        storage.guardIsolatedLeave(() => startFreeRun());
      },
      onStartNewRun: () => {
        const liveSavedRun = storage.loadSavedFreeRun();
        const remoteFresher = Boolean((appState.staleSession && inPersonalRun) || storage.isRemoteSaveFresher('run'));
        const liveProgress = Boolean(
          (inPersonalRun && stateHasRunProgress(kernel.S))
          || (liveSavedRun && stateHasRunProgress(liveSavedRun.state)),
        );
        const liveDayNum = Math.max(
          inPersonalRun && kernel.S && kernel.S.run ? (kernel.S.run.day || 1) : 1,
          liveSavedRun && liveSavedRun.state && liveSavedRun.state.run ? (liveSavedRun.state.run.day || 1) : 1,
        );
        if (remoteFresher || liveProgress) {
          modals.openConfirmModal({
            titleKey: 'confirmRunTitle',
            textKey: remoteFresher ? 'confirmOverwriteOtherTabRun' : 'confirmNewRun',
            textParams: { n: liveDayNum },
            yesKey: 'confirmYes',
            noKey: 'confirmStay',
            run: () => storage.guardIsolatedLeave(() => startFreeRun()),
          });
          return;
        }
        storage.guardIsolatedLeave(() => startFreeRun());
      },
      onPlayDaily: () => {
        const liveToday = getTodayDateStr();
        if (liveToday !== today) {
          renderModesModal(getViewModel(kernel.S, appState.currentLocale));
          return;
        }
        if (isOvernightPersonalDaily) {
          const overnightStage = kernel.S ? Math.min((kernel.S.stage || 0) + 1, kernel.S.totalStages || 2) : 1;
          modals.openConfirmModal({
            titleKey: 'confirmDailyTitle',
            textKey: 'confirmNewDaily',
            textParams: { n: overnightStage },
            yesKey: 'confirmYes',
            noKey: 'confirmStay',
            run: () => storage.guardIsolatedLeave(() => {
              const confirmToday = getTodayDateStr();
              if (confirmToday !== today) {
                modals.setModal('modes');
                return;
              }
              startDailyGrill(confirmToday);
            }),
          });
          return;
        }
        if (hasActiveOrSavedDaily) {
          if (inPersonalDaily && !appState.staleSession && !storage.isRemoteSaveFresher('daily')) {
            modals.setModal(null);
            return;
          }
          storage.guardIsolatedLeave(() => {
            const confirmToday = getTodayDateStr();
            if (confirmToday !== today) {
              modals.setModal('modes');
              return;
            }
            modals.setModal(null);
            if (!storage.resumeSavedDaily(confirmToday)) startDailyGrill(confirmToday);
          });
          return;
        }
        storage.guardIsolatedLeave(() => {
          const confirmToday = getTodayDateStr();
          if (confirmToday !== today) {
            modals.setModal('modes');
            return;
          }
          startDailyGrill(confirmToday);
        });
      },
      onStartNewDaily: () => {
        const liveToday = getTodayDateStr();
        if (liveToday !== today) {
          renderModesModal(getViewModel(kernel.S, appState.currentLocale));
          return;
        }
        const liveSavedDaily = storage.loadSavedDaily(liveToday);
        const remoteFresher = Boolean((appState.staleSession && inPersonalDaily) || storage.isRemoteSaveFresher('daily'));
        const liveProgress = Boolean(
          (inPersonalDaily && stateHasDailyProgress(kernel.S))
          || (liveSavedDaily && stateHasDailyProgress(liveSavedDaily.state)),
        );
        const liveStageNum = Math.max(
          inPersonalDaily && kernel.S ? Math.min((kernel.S.stage || 0) + 1, kernel.S.totalStages || 2) : 1,
          liveSavedDaily && liveSavedDaily.state ? Math.min((liveSavedDaily.state.stage || 0) + 1, liveSavedDaily.state.totalStages || 2) : 1,
        );
        if (remoteFresher || liveProgress) {
          modals.openConfirmModal({
            titleKey: 'confirmDailyTitle',
            textKey: remoteFresher ? 'confirmOverwriteOtherTabDaily' : 'confirmNewDaily',
            textParams: { n: liveStageNum },
            yesKey: 'confirmYes',
            noKey: 'confirmStay',
            run: () => storage.guardIsolatedLeave(() => {
              const confirmToday = getTodayDateStr();
              if (confirmToday !== today) {
                modals.setModal('modes');
                return;
              }
              startDailyGrill(confirmToday);
            }),
          });
          return;
        }
        storage.guardIsolatedLeave(() => {
          const confirmToday = getTodayDateStr();
          if (confirmToday !== today) {
            modals.setModal('modes');
            return;
          }
          startDailyGrill(confirmToday);
        });
      },
      onPlayArchiveDaily: (dateStr) => {
        storage.guardIsolatedLeave(() => startDailyGrill(dateStr));
      },
      onPlayBoss: () => {
        if (inBoss && !appState.isolatedSession && isPlaying && !appState.staleSession && !storage.isRemoteSaveFresher('boss')) {
          modals.setModal(null);
          return;
        }
        storage.guardIsolatedLeave(() => {
          modals.setModal(null);
          if (!storage.resumeSavedBoss()) startBossFight();
        });
      },
      onSelectPersona: (personaId, unlocked) => {
        appState.modesDetailTab = 'run';
        if (!unlocked) {
          appState.previewPersonaId = personaId;
          renderModesModal(view, { focusPersonaId: personaId });
          return;
        }
        appState.previewPersonaId = null;
        if (appState.sessionScope === 'duel' || appState.sessionScope === 'seeded') {
          appState.pendingPersonaId = personaId;
        } else {
          appState.pendingPersonaId = null;
          storage.saveMeta({ selectedPersona: personaId });
        }
        renderModesModal(view, { focusPersonaId: personaId });
      },
      onSelectDetailTab: (tabId) => {
        appState.modesDetailTab = tabId;
      },
      onOpenTrophies: () => {
        modals.setModal('trophies');
      },
      onUpdateDuelNickname: (val) => {
        storage.saveMeta({ duelNickname: val });
        return formatTodayShareText();
      },
      onCopyTodayDailyShare: () => import('./ui-shared.js').then((m) => m.copyToClipboard(formatTodayShareText())),
      onExportTodayDailyPng: async () => {
        if (!todaySavedState) return '';
        const isSameRun = captureRunGuard();
        const pass = GAME_RULES.buildReleasePassData(todaySavedState, appState.currentLocale, getReleasePassOpts());
        const retryExport = () => {
          if (isSameRun() && appState.activeModal === 'modes') document.getElementById('modes-daily-png-btn')?.click();
        };
        try {
          const res = await generateAndShareResultPng(todaySavedState, { onRetry: retryExport });
          if (!isSameRun()) return '';
          return (res === 'shared' || res === 'downloaded') ? pass.readyStatus : (res === 'failed' ? pass.failedStatus : '');
        } catch {
          return pass.failedStatus;
        }
      },
      onCopyTodayDailyDuel: () => (todaySavedState
        ? import('./ui-shared.js').then((m) => m.copyToClipboard(GAME_RULES.buildDuelShareText(todaySavedState, buildDuelUrl(todaySavedState), appState.currentLocale)))
        : Promise.resolve(false)),
    },
  };
}

function openDailyArchiveInModes() {
  const openModesModal = () => modals.setModal('modes');
  const selectDetailTab = (tabId) => { appState.modesDetailTab = tabId; };
  if (appState.modesUiMod) {
    appState.modesUiMod.openDailyArchiveInModes({ openModesModal, selectDetailTab });
    return;
  }
  if (appState.lazyInFlight.has('modes-archive')) return;
  const isSameRun = captureRunGuard();
  appState.lazyInFlight.add('modes-archive');
  selectDetailTab('daily');
  openModesModal();
  loadModesUi().then((mod) => {
    appState.lazyInFlight.delete('modes-archive');
    if (isSameRun() && appState.activeModal === 'modes') mod.openDailyArchiveInModes({ openModesModal, selectDetailTab });
  }).catch(() => {
    appState.lazyInFlight.delete('modes-archive');
    if (!isSameRun()) return;
    if (appState.activeModal === 'modes') modals.setModal(null);
    disclosures.showLazyLoadErrorToast(openDailyArchiveInModes);
  });
}

function openFreeRunEntry() {
  const buildArgs = () => ({
    container: ui.modesGrid,
    unlockedPersonaCount: PERSONAS.filter((p) => storage.isPersonaUnlocked(p)).length,
    openModesModal: () => { appState.previewPersonaId = null; modals.setModal('modes'); },
    selectDetailTab: (tabId) => { appState.modesDetailTab = tabId; },
    onStartFreeRun: () => startFreeRun(),
  });
  if (appState.modesUiMod) {
    appState.modesUiMod.openFreeRunEntry(buildArgs());
    return;
  }
  if (appState.lazyInFlight.has('modes-entry')) return;
  const isSameRun = captureRunGuard();
  const { activeModal: startModal, activeComic: startComic, activeTour: startTour } = appState;
  const valid = () => isSameRun() && appState.activeModal === startModal && appState.activeComic === startComic
    && appState.activeTour === startTour && !document.querySelector('dialog[open]');
  appState.lazyInFlight.add('modes-entry');
  loadModesUi().then((mod) => {
    appState.lazyInFlight.delete('modes-entry');
    if (valid()) mod.openFreeRunEntry(buildArgs());
  }).catch(() => {
    appState.lazyInFlight.delete('modes-entry');
    if (valid()) startFreeRun();
  });
}

if (ui.stats && typeof MutationObserver !== 'undefined') {
  new MutationObserver(() => modals.syncDeskShortcutBadge()).observe(ui.stats, { childList: true });
}

function renderModesModal(view, opts = {}) {
  if (appState.modesUiMod) {
    appState.modesUiMod.renderModesModal(buildModesRenderArgs(view, opts));
    ui.modesModal.hidden = appState.activeModal !== 'modes';
    return;
  }
  if (appState.lazyInFlight.has('modes')) return;
  const isSameRun = captureRunGuard();
  appState.lazyInFlight.add('modes');
  loadModesUi().then((mod) => {
    appState.lazyInFlight.delete('modes');
    if (!isSameRun() || appState.activeModal !== 'modes' || !kernel.S) return;
    mod.renderModesModal(buildModesRenderArgs(getViewModel(kernel.S, appState.currentLocale), opts));
    ui.modesModal.hidden = false;
    ui.modalBackdrop.hidden = false;
    modals.syncDialogFocusAndInert();
  }).catch(() => {
    appState.lazyInFlight.delete('modes');
    if (!isSameRun()) return;
    if (appState.activeModal === 'modes') modals.setModal(null);
    disclosures.showLazyLoadErrorToast(() => modals.setModal('modes'));
  });
}

const runMapElements = {
  panel: ui.runMapPanel,
  title: ui.runMapTitle,
  seedPill: ui.runSeedPill,
  recordPill: ui.runRecordPill,
  personaPill: ui.runPersonaPill,
  daysTrack: ui.runDaysTrack,
  overtimeStrip: ui.runMapOvertimeStrip,
  hintBanner: ui.runMapHintBanner,
  forkGrid: ui.runForkGrid,
  buildBar: ui.runMapBuildBar,
  buildSummary: ui.runBuildSummary,
};

function renderRunMap(view) {
  renderRunMapUi({
    elements: runMapElements,
    data: {
      view,
      locale: appState.currentLocale,
      t,
      runBestDays: appState.runRecord.bestDays,
      mapHintOpen: Boolean(appState.hintData && appState.hintData.isMapHint),
    },
    commands: {
      renderPortraitInto: coord.renderPortraitInto,
      bindDisclosureTrigger: disclosures.bindDisclosureTrigger,
      onChooseNode: (actId) => stepAction(actId),
      onDismissMapHint: () => { appState.hintData = null; soundEngine.playClick(); board.syncDOM(); },
      getPersonaDisclosure: () => disclosures.buildPersonaDisclosurePayload(getViewModel(kernel.S, appState.currentLocale)),
      getHealthDisclosure: () => disclosures.buildStatDisclosurePayload('health', getViewModel(kernel.S, appState.currentLocale)),
      getFilesDisclosure: () => disclosures.buildRunMapFilesDisclosurePayload(getViewModel(kernel.S, appState.currentLocale)),
      getGuardrailsDisclosure: () => disclosures.buildRunMapGuardrailsDisclosurePayload(getViewModel(kernel.S, appState.currentLocale)),
    },
  });
}

const overtimeElements = {
  modal: ui.overtimeModal,
  portrait: ui.overtimePortrait,
  seal: ui.overtimeSeal,
  title: ui.overtimeTitle,
  desc: ui.overtimeDesc,
  lockedNote: ui.overtimeLockedNote,
  preview: ui.overtimePreview,
  tally: ui.overtimeTally,
  finishBtn: ui.overtimeFinishBtn,
  enterBtn: ui.overtimeEnterBtn,
};

function renderOvertimeModal(view) {
  const visible = Boolean(
    view.status === 'playing'
    && view.run.active
    && view.run.phase === 'overtime_choice'
    && appState.activeModal === null
    && !appState.activeComic
    && !appState.activeTour,
  );
  if (visible) loadEndUi().catch(() => {});
  renderOvertimeModalUi({
    elements: overtimeElements,
    data: { view, locale: appState.currentLocale, t, visible },
    commands: { renderPortraitInto: coord.renderPortraitInto },
  });
}

const endModalElements = {
  end: ui.end,
  bodyScroll: ui.endBodyScroll,
  scrollHint: ui.endScrollHint,
  portrait: ui.endPortrait,
  seal: ui.endSeal,
  title: ui.endTitle,
  archetype: ui.endArchetype,
  rankStamp: ui.endRankStamp,
  headMetrics: ui.endHeadMetrics,
  cause: ui.endCause,
  duelVerdict: ui.endDuelVerdict,
  rankBreakdown: ui.endRankBreakdown,
  trophiesBox: ui.endTrophiesBox,
  facts: ui.endFacts,
  teamFates: ui.endTeamFates,
  bossCertBox: ui.bossCertBox,
  tally: ui.tally,
  viralBar: ui.endViralBar,
  duelNickRow: ui.endDuelNickRow,
  duelNickInput: ui.endDuelNickInput,
  sharePngBtn: ui.endSharePngBtn,
  duelBtn: ui.endDuelBtn,
  dailyShareBox: ui.dailyShareBox,
  dailyEndStreak: ui.dailyEndStreak,
  dailySharePreview: ui.dailySharePreview,
  dailyShareCopyBtn: ui.dailyShareCopyBtn,
  tomorrowPlanBox: ui.tomorrowPlanBox,
  workflowBox: ui.endWorkflowBox,
  debrief: ui.endDebrief,
  bossBtn: ui.endBossBtn,
  bossHardcoreBtn: ui.endBossHardcoreBtn,
  dailyBtn: ui.endDailyBtn,
  archiveBtn: ui.endArchiveBtn,
  freeRunBtn: ui.endFreeRunBtn,
  codexBtn: ui.endCodexBtn,
  sameSeedBtn: ui.endSameSeedBtn,
  watchEpilogueBtn: ui.watchEpilogueBtn,
  retryLevelBtn: ui.retryLevelBtn,
  resumeCampaignBtn: ui.endResumeCampaignBtn,
  restartBtn: ui.restartBtn,
};

function updateEndScrollHint() {
  if (appState.endUiMod) appState.endUiMod.updateEndScrollHint(endModalElements);
}

function buildEndRenderArgs(view) {
  const S = kernel.S;
  const visible = Boolean(view.status !== 'playing' && !appState.activeComic && appState.activeModal === null);
  const isDaily = Boolean(view.daily && view.daily.active);
  const isBoss = Boolean(view.boss && view.boss.active);
  const won = view.status === 'won';

  let dailyShareText = '';
  if (visible && isDaily && S) {
    storage.refreshDailyStreakForToday();
    const baseUrl = `${location.origin}${location.pathname}`;
    const shareUrl = won
      ? buildDuelChallengeUrl(view, baseUrl, { moves: S.turn || 0, nickname: appState.meta.duelNickname || '' })
      : `${baseUrl}?mode=daily&date=${view.daily.dateStr}`;
    dailyShareText = buildDailyShareText(S, shareUrl, appState.currentLocale);
  }

  const duelVerdict = (visible && appState.activeDuelChallenge)
    ? buildDuelVerdictData(appState.activeDuelChallenge, view, appState.currentLocale)
    : null;
  const activePlanPolicy = S ? getModePolicy(S) : MODE_POLICIES.ship_week_v3;
  const tomorrowPlan = (visible && !isBoss && S)
    ? buildTomorrowPlan(S, appState.currentLocale, activePlanPolicy)
    : null;
  const todayModifier = (visible && !isBoss && !isDaily && !(view.run && view.run.active) && won)
    ? getDailyInfo(getTodayDateStr(), appState.currentLocale).modifier
    : null;

  return {
    elements: endModalElements,
    data: {
      view,
      locale: appState.currentLocale,
      t,
      visible,
      wasVisible: appState.endWasVisible,
      duelVerdict,
      duelNickname: appState.meta.duelNickname || '',
      earnedTrophies: appState.lastRunEarnedTrophies,
      runRecord: appState.runRecord,
      dailyStreak: appState.dailyHistory.streak,
      dailyWins: appState.dailyHistory.wins,
      dailyShareText,
      todayModifier,
      peakContextK: S ? S.peakTokens : undefined,
      hygieneFactKey: S ? GAME_RULES.getEndHygieneFactKey(S) : 'endFactHygieneClean',
      hasPreciseGlossaryWin: S ? hasPreciseGlossaryWin(S) : false,
      tomorrowPlan,
    },
    commands: {
      setEndWasVisible: (v) => { appState.endWasVisible = Boolean(v); },
      playClick: () => soundEngine.playClick(),
      copyToClipboard: (text) => import('./ui-shared.js').then((m) => m.copyToClipboard(text)),
      openTrophiesModal: () => modals.setModal('trophies'),
      playOwnDailyForStreak: () => startDailyGrill(getTodayDateStr(), { keepDuel: false, isolated: false, scope: 'personal' }),
      openEpilogueComic: (archId) => modals.openComicStrip('strip_victory_epilogue', { archetypeId: archId, isRewatch: true }),
      renderPortraitInto: coord.renderPortraitInto,
      renderTomorrowPlanInto: modals.renderTomorrowPlanInto,
      renderDebrief: (container, mode) => {
        if (!S) return;
        if (mode === 'full-run') modals.renderDebriefInto(container, S, { useFullRunLog: true });
        else modals.renderDebriefInto(container, S, { source: mode });
      },
    },
  };
}

function renderEndModal(view, { forceRetry = false } = {}) {
  const shouldShow = Boolean(view && view.status !== 'playing' && !appState.activeComic && appState.activeModal === null);
  if (!shouldShow) {
    modals.clearEndFallbackState();
    ui.end.hidden = true;
    appState.endWasVisible = false;
    appState.pendingEndVictory = false;
    return;
  }
  if (appState.endUiMod) {
    modals.clearEndFallbackState();
    appState.endUiMod.renderEndModal(buildEndRenderArgs(view));
    return;
  }
  const retryEndLoad = () => {
    if (kernel.S) renderEndModal(getViewModel(kernel.S, appState.currentLocale), { forceRetry: true });
  };
  if (ui.end.dataset.fallback === '1' && !forceRetry) {
    modals.renderEndFallbackModal(view, retryEndLoad);
    return;
  }
  if (appState.lazyInFlight.has('end')) return;
  const isSameRun = captureRunGuard();
  appState.lazyInFlight.add('end');
  if (!forceRetry) ui.end.hidden = true;
  loadEndUi().then((mod) => {
    appState.lazyInFlight.delete('end');
    if (!kernel.S || !isSameRun()) return;
    const liveView = getViewModel(kernel.S, appState.currentLocale);
    if (!liveView || liveView.status === 'playing' || appState.activeComic || appState.activeModal !== null) return;
    modals.clearEndFallbackState();
    mod.renderEndModal(buildEndRenderArgs(liveView));
    if (!ui.end.hidden && supportsCodexProgression(kernel.S)) {
      ui.endDebrief.querySelector('.book-review')?.remove();
      modals.addStageReview(ui.endDebrief);
    }
    if (!ui.end.hidden) {
      ui.modalBackdrop.hidden = false;
      disclosures.hideCardInfo();
      if (appState.pendingEndVictory) {
        appState.pendingEndVictory = false;
        fx.playVictory(liveView, false);
      }
    }
    modals.syncDialogFocusAndInert();
  }).catch(() => {
    appState.lazyInFlight.delete('end');
    if (!kernel.S || !isSameRun()) return;
    const liveView = getViewModel(kernel.S, appState.currentLocale);
    if (liveView && liveView.status !== 'playing' && !appState.activeComic && appState.activeModal === null) {
      modals.renderEndFallbackModal(liveView, retryEndLoad);
    }
    disclosures.showLazyLoadErrorToast(retryEndLoad);
  });
}

// =========================================================
// SESSION LIFECYCLE & MODE TRANSITIONS
// =========================================================
function resetRunUIState(nextHintsUsed = 0, nextRunHintsUsed = nextHintsUsed) {
  appState.currentRunToken += 1;
  document.querySelector('dialog#workshop[open]')?.close();
  appState.hintData = null;
  appState.activeMattPokeIndex = null;
  appState.hintsUsed = nextHintsUsed;
  appState.runHintsUsed = nextRunHintsUsed;
  appState.victoryRecordedForRun = false;
  appState.outcomePersistenceFailed = false;
  appState.lastRunEarnedTrophies = [];
  appState.mobileFocusedAction = null;
  appState.mobileCommitInFlight = false;
  appState.stage1FirstFileId = null;
  coord.closeMobileSheet();
}

function startDailyGrill(dateStr = null, { keepDuel = false, isolated = false, scope = null } = {}) {
  const targetDate = parseStrictDailyDate(dateStr) || getTodayDateStr();
  const today = getTodayDateStr();
  if (!keepDuel) {
    appState.activeDuelChallenge = null;
  }
  const isArchive = targetDate !== today;
  const resolvedScope = scope || (appState.activeDuelChallenge ? 'duel' : (isolated ? 'seeded' : (isArchive ? 'archive' : 'personal')));
  coord.setSessionScope(resolvedScope);
  appState.activeSessionId = !appState.isolatedSession ? coord.generateSessionId() : null;
  appState.activeSessionRev = 0;
  if (!appState.isolatedSession) coord.captureSessionBaseline(DAILY_SAVE_KEY);
  else coord.clearSessionBaseline();
  appState.staleSession = false;
  appState.storageSaveWarning = false;
  appState.outcomePersistenceFailed = false;
  appState.fridayMilestoneRecorded = false;
  appState.overtime8MilestoneRecorded = false;
  const info = getDailyInfo(targetDate);
  const rng = makeRng(info.seed);
  const next = {
    _rng: rng.state,
    seed: info.seed,
    turn: 0,
    log: [],
    ...GAME_RULES.makeDailyState(info.dateStr, { rand: () => rng.rand() }, {
      hideBadgesFromAct1: true,
      startedAsLiveToday: Boolean(resolvedScope === 'personal' && targetDate === today),
    }),
  };
  next._rng = rng.state;
  appState.activeModal = null;
  appState.activeComic = null;
  appState.activeTour = null;
  coord.restoreTourMobileShelf();
  ui.comicOverlay.hidden = true;
  ui.tourOverlay.hidden = true;
  resetRunUIState();
  G.restore(next);
  appState.levelEntrySnapshot = G.snapshot();
  if (!appState.isBooting) storage.clearOneShotUrlParams({ keepChallenge: Boolean(appState.activeDuelChallenge), keepSeed: resolvedScope === 'seeded' });
  coord.persistActiveState();
  coord.syncDOM();
}

function startBossFight(customSeed = null, { scope = 'personal', rematchCount = null, prevPattern = null } = {}) {
  appState.activeDuelChallenge = null;
  coord.setSessionScope(scope);
  appState.activeSessionId = !appState.isolatedSession ? coord.generateSessionId() : null;
  appState.activeSessionRev = 0;
  if (!appState.isolatedSession) coord.captureSessionBaseline(BOSS_SAVE_KEY);
  else coord.clearSessionBaseline();
  appState.staleSession = false;
  appState.storageSaveWarning = false;
  appState.outcomePersistenceFailed = false;
  appState.fridayMilestoneRecorded = false;
  appState.overtime8MilestoneRecorded = false;
  const resolvedRematch = rematchCount != null ? Math.max(0, Number(rematchCount) || 0) : appState.bossRematchCount;
  const resolvedPrevPattern = prevPattern ?? appState.lastBossPattern;
  const s = ((customSeed ?? generateFreshRunSeed()) >>> 0) || 42;
  const rng = makeRng(s);
  const next = {
    _rng: rng.state,
    seed: s,
    turn: 0,
    log: [],
    ...GAME_RULES.makeBossState(s, { rand: () => rng.rand() }, {
      hideBadgesFromAct1: appState.meta.hideBadgesFromAct1,
      campaignSummary: appState.meta.lastCampaignSummary,
      rematchCount: resolvedRematch,
      prevPattern: resolvedPrevPattern,
    }),
  };
  next._rng = rng.state;
  appState.lastBossPattern = next.boss && next.boss.pattern ? next.boss.pattern : 'standard';
  if (resolvedRematch > 0 && storage.canRecordPersonalProfile()) {
    storage.saveMeta({
      bossRematchCount: resolvedRematch,
      lastBossPattern: appState.lastBossPattern,
    });
  }
  coord.unlockStrip('strip_boss_matt_intro');
  for (const id of coord.loadStringArray(SEEN_STRIPS_KEY, [])) appState.seenStrips.add(id);
  appState.activeMattPokeIndex = null;
  appState.lastBossExchangeSeq = -1;
  appState.lastBossPhase = 0;
  if (appState.bossPhaseBannerTimer) {
    clearTimeout(appState.bossPhaseBannerTimer);
    appState.bossPhaseBannerTimer = null;
  }
  appState.activeModal = null;
  appState.activeComic = null;
  appState.activeTour = null;
  coord.restoreTourMobileShelf();
  ui.comicOverlay.hidden = true;
  ui.tourOverlay.hidden = true;
  resetRunUIState();
  const alreadySeenBossIntro = appState.seenStrips.has('strip_boss_matt_intro');
  const shouldShowBossIntro = Boolean(!appState.fastMode && !alreadySeenBossIntro);
  if (appState.fastMode && !alreadySeenBossIntro) {
    coord.markStripSeen('strip_boss_matt_intro');
  }
  if (!shouldShowBossIntro) {
    soundEngine.playCue('boss_round');
  }
  G.restore(next);
  appState.levelEntrySnapshot = G.snapshot();
  if (!appState.isBooting) storage.clearOneShotUrlParams({ keepSeed: scope === 'seeded' });
  coord.persistActiveState();
  coord.syncDOM();
  if (shouldShowBossIntro) {
    coord.openComicStrip('strip_boss_matt_intro', { isRewatch: false });
  }
}

function generateFreshRunSeed() {
  return (((Date.now() & 0xfffff) ^ Math.floor(Math.random() * 0xfffff)) >>> 0) || 101;
}

function startFreeRun(customSeed = null, personaId = null, { allowDuelPersona = false, keepDuel = false, isolated = false, scope = null } = {}) {
  const s = ((customSeed ?? generateFreshRunSeed()) >>> 0) || 1;
  const preliminaryScope = scope || (keepDuel && appState.activeDuelChallenge ? 'duel' : (isolated ? 'seeded' : 'personal'));
  const chosenPersona = personaId || (preliminaryScope === 'personal' ? appState.pendingPersonaId : null) || appState.meta.selectedPersona || 'default';
  const personaObj = PERSONAS.find((p) => p.id === chosenPersona);
  const unlocked = Boolean(personaObj && coord.isPersonaUnlocked(personaObj));
  const finalPersonaId = personaObj && (unlocked || allowDuelPersona) ? personaObj.id : 'default';
  if (!keepDuel && !(appState.activeDuelChallenge && appState.activeDuelChallenge.mode === 'run' && Number(s) === Number(appState.activeDuelChallenge.seed) && finalPersonaId === (appState.activeDuelChallenge.personaId || 'default'))) {
    appState.activeDuelChallenge = null;
  }
  const resolvedScope = scope || (appState.activeDuelChallenge ? 'duel' : (isolated ? 'seeded' : 'personal'));
  coord.setSessionScope(resolvedScope);
  if (resolvedScope === 'personal') {
    appState.pendingPersonaId = null;
    if (unlocked) {
      coord.saveMeta({ selectedPersona: finalPersonaId });
    }
  }
  appState.activeSessionId = !appState.isolatedSession ? coord.generateSessionId() : null;
  appState.activeSessionRev = 0;
  if (!appState.isolatedSession) coord.captureSessionBaseline(RUN_SAVE_KEY);
  else coord.clearSessionBaseline();
  appState.staleSession = false;
  appState.storageSaveWarning = false;
  appState.outcomePersistenceFailed = false;
  appState.fridayMilestoneRecorded = false;
  appState.overtime8MilestoneRecorded = false;
  const rng = makeRng(s);
  const next = {
    _rng: rng.state,
    seed: s,
    turn: 0,
    log: [],
    ...GAME_RULES.makeRunState(s, { rand: () => rng.rand() }, {
      hideBadgesFromAct1: appState.meta.hideBadgesFromAct1,
      personaId: finalPersonaId,
    }),
  };
  next._rng = rng.state;
  appState.activeModal = null;
  appState.activeComic = null;
  appState.activeTour = null;
  coord.restoreTourMobileShelf();
  ui.comicOverlay.hidden = true;
  ui.tourOverlay.hidden = true;
  resetRunUIState();
  G.restore(next);
  appState.levelEntrySnapshot = G.snapshot();
  if (!appState.isBooting) storage.clearOneShotUrlParams({ keepChallenge: Boolean(appState.activeDuelChallenge), keepSeed: resolvedScope === 'seeded' });
  coord.persistActiveState();
  coord.syncDOM();
}

function startFreshCampaign(seed, {
  incrementRun = false,
  skipRecordPlayed = false,
  allowAutosave = true,
  stageIndex = null,
  fromLevelsMenu = false,
  scope = null,
  replaySameProject = false,
  rotateFinale = null,
} = {}) {
  const resolvedScope = scope || (allowAutosave === false ? 'seeded' : 'personal');
  appState.activeDuelChallenge = null;
  coord.setSessionScope(resolvedScope, { forceIsolated: !allowAutosave });
  appState.campaignAutosaveBlocked = !allowAutosave || resolvedScope !== 'personal';
  appState.activeSessionId = !appState.campaignAutosaveBlocked ? coord.generateSessionId() : null;
  appState.activeSessionRev = 0;
  appState.staleSession = false;
  appState.storageSaveWarning = false;
  appState.outcomePersistenceFailed = false;
  appState.fridayMilestoneRecorded = false;
  appState.overtime8MilestoneRecorded = false;
  if (!skipRecordPlayed && coord.canRecordPersonalProfile() && kernel.S && Array.isArray(kernel.S.playedScenarios)) {
    coord.recordPlayedScenarios(kernel.S.playedScenarios);
  }
  if (incrementRun && coord.canRecordPersonalProfile()) {
    coord.saveMeta({ campaignRunCount: (Number(appState.meta.campaignRunCount) || 0) + 1 });
  }
  if (!appState.campaignAutosaveBlocked) {
    coord.clearSavedCampaign();
    coord.captureSessionBaseline(CAMPAIGN_SAVE_KEY, null);
  } else coord.clearSessionBaseline();
  appState.activeModal = null;
  appState.activeComic = null;
  appState.activeSceneState = null;
  resetRunUIState();

  const s = (seed >>> 0) || 1;
  const rng = makeRng(s);
  const resolvedRotateFinale = rotateFinale !== null
    ? Boolean(rotateFinale)
    : Boolean(resolvedScope === 'personal' && stageIndex === null && appState.meta.campaignRunCount > 0 && appState.meta.rotateFinale);
  const next = {
    _rng: rng.state,
    seed: s,
    turn: 0,
    log: [],
    ...GAME_RULES.makeCampaignState(s, { rand: () => rng.rand() }, {
      stageIndex: stageIndex ?? 0,
      campaignRunCount: resolvedScope === 'personal' && stageIndex === null ? appState.meta.campaignRunCount : 0,
      recentScenarios: resolvedScope === 'personal' ? appState.meta.recentScenarios : [],
      replaySameProject: Boolean(replaySameProject),
      rotateFinale: resolvedRotateFinale,
      hideBadgesFromAct1: appState.meta.hideBadgesFromAct1,
    }),
  };
  next._rng = rng.state;
  if (stageIndex === null && resolvedScope === 'personal' && (appState.meta.deskNewItems || 0) > 0) {
    storage.saveMeta({ deskNewItems: 0 });
  }
  G.restore(next);
  appState.levelEntrySnapshot = G.snapshot();
  if (!appState.isBooting) storage.clearOneShotUrlParams({ keepSeed: resolvedScope === 'seeded' });
  coord.persistActiveState();
  if (stageIndex === null) coord.maybeOpenStripForCurrentState();
  if (fromLevelsMenu && !appState.activeComic) coord.maybeOpenSceneForCurrentState({ allowLevelQuery: true });
}

function chooseCampaignStage(stageIndex, seed, { fromLevelsMenu = false } = {}) {
  const saved = coord.loadSavedCampaign();
  if (saved?.state.mission.num === stageIndex + 1 && saved.state.campaignVersion === 3) {
    if (isMainCampaignState(kernel.S) && !appState.campaignAutosaveBlocked && !appState.isolatedSession && kernel.S.mission.num === stageIndex + 1 && G.status() === 'playing') {
      coord.setModal(null);
    } else storage.resumeSavedCampaign();
    if (fromLevelsMenu && kernel.S && kernel.S.turn === 0 && !appState.activeComic) {
      coord.maybeOpenSceneForCurrentState({ allowLevelQuery: true });
    }
    return;
  }
  requestFreshCampaign(seed, {stageIndex, skipRecordPlayed: true, fromLevelsMenu});
}

function requestFreshCampaign(seed, opts = {}) {
  if (opts.allowAutosave === false || opts.scope === 'seeded') {
    startFreshCampaign(seed, { ...opts, allowAutosave: false, scope: 'seeded' });
    return;
  }
  const saved = coord.loadSavedCampaign();
  const savedHasProgress = Boolean(saved && coord.hasCampaignProgressState(saved.state));
  const { hasProgress, stageNum } = coord.getCampaignProtectionInfo();
  const remoteFresher = Boolean((appState.staleSession && isMainCampaignState(kernel.S)) || coord.isRemoteSaveFresher('campaign'));
  const isPersonalCampaign = Boolean(appState.sessionScope === 'personal' && !appState.campaignAutosaveBlocked && isMainCampaignState(kernel.S));
  const isCampaignWon = Boolean(isPersonalCampaign && G.status() === 'won' && !savedHasProgress);
  const isStage1Defeat = Boolean(
    isPersonalCampaign
    && !remoteFresher
    && G.status() === 'lost'
    && Number((kernel.S && kernel.S.mission && kernel.S.mission.num) || 1) === 1
    && !(savedHasProgress && saved.state.mission.num > 1),
  );
  if ((!hasProgress && !remoteFresher) || isCampaignWon || isStage1Defeat) {
    startFreshCampaign(seed, opts);
    return;
  }
  coord.openConfirmModal({
    titleKey: 'confirmTitle',
    textKey: opts.stageIndex == null ? 'confirmNewCampaign' : 'confirmStageStart',
    textParams: { n: Math.max(1, stageNum), target: (opts.stageIndex ?? 0) + 1 },
    yesKey: opts.stageIndex == null ? 'confirmYes' : 'confirmStageBtn',
    noKey: 'confirmNo',
    run: () => startFreshCampaign(seed, opts),
  });
}

function retryCurrentStage() {
  soundEngine.playClick();
  const prevState = kernel.S;
  if (!prevState) return;
  const preservedRunHints = appState.runHintsUsed;
  resetRunUIState(0, preservedRunHints);
  if (isValidLevelEntrySnapshotFor(appState.levelEntrySnapshot, prevState)) {
    const restoredEntry = JSON.parse(JSON.stringify(appState.levelEntrySnapshot));
    preserveMonotonicRunFlags(restoredEntry, prevState, {
      recordRetry: true,
      retryStageNum: prevState.mission ? prevState.mission.num : 1,
    });
    appState.levelEntrySnapshot = JSON.parse(JSON.stringify(restoredEntry));
    G.restore(restoredEntry);
    coord.persistActiveState();
  } else if (isMainCampaignState(prevState)) {
    const preserveSeeded = appState.sessionScope === 'seeded' || appState.campaignAutosaveBlocked;
    startFreshCampaign(prevState.seed || appState.initialSeed, {
      stageIndex: Math.max(0, Math.min(STAGE_SLOTS.length - 1, Number(prevState.stage) || 0)),
      skipRecordPlayed: true,
      allowAutosave: !preserveSeeded,
      scope: preserveSeeded ? 'seeded' : 'personal',
    });
    appState.runHintsUsed = preservedRunHints;
    if (kernel.S) {
      preserveMonotonicRunFlags(kernel.S, prevState, {
        recordRetry: true,
        retryStageNum: prevState.mission ? prevState.mission.num : 1,
      });
      appState.levelEntrySnapshot = G.snapshot();
      coord.persistActiveState();
      coord.syncDOM();
    }
  }
}

// =========================================================
// UNIFIED STEP & HINT PIPELINE (UI CLICKS + window.__GA__.step)
// =========================================================
function captureStepSnapshot(S, view) {
  if (!S) return null;
  const v = view || getViewModel(S, appState.currentLocale);
  const stack = (S.stack || []).map((b) => ({
    id: b.id,
    tokensK: Number(b.tokensK) || 0,
    noise: Boolean(b.noise),
    jargon: Boolean(b.jargon),
  }));
  return {
    stage: S.stage,
    retro: Boolean(S.mission && S.mission.retroWindow),
    shift: S.shift,
    health: S.repoHealth,
    contextK: S.contextK,
    stack,
    stackIds: new Set(stack.map((b) => b.id)),
    subagentReviewed: Boolean(S.mission && S.mission.subagentReviewed),
    shelfMap: new Map((v.shelf || []).filter((it) => !it.id.startsWith('chip-')).map((it) => [it.id, it.status])),
    ticketsDone: S.shelf ? S.shelf.ticketsDoneCount : 0,
    zone: S.zone ? S.zone.id : 'smart',
    retroIds: new Set((S.shelf && S.shelf.retroChips) || []),
    sceneIds: new Set((S.project && Array.isArray(S.project.scenes) ? S.project.scenes : []).map((sc) => sc.id)),
    bossPhase: S.boss && S.boss.active ? S.boss.phase : 0,
    bossSuper: S.boss && S.boss.active ? S.boss.superCharge : 0,
    capriceDone: Boolean(S.mission && S.mission.capriceDone),
    capriceTitle: (v.mission && v.mission.caprice && v.mission.caprice.title) || '',
    midEventId: (S.mission && S.mission.activeMidEvent && S.mission.activeMidEvent.id) || null,
  };
}

function deriveStepFacts(prevSnap, payload, S, view) {
  const actId = (typeof payload === 'string' ? payload : (payload && payload.id)) || '';
  const prevStage = prevSnap ? prevSnap.stage : appState.lastKnownStage;
  const stageChanged = prevStage !== null && S.stage !== prevStage;
  const turnEvents = Array.isArray(S.events) ? S.events : [];

  const capriceEvent = turnEvents.find((ev) => ev && ev.capriceCompleted) || null;
  const capriceCompletedNow = Boolean(
    capriceEvent || (prevSnap && !stageChanged && !prevSnap.capriceDone && S.mission && S.mission.capriceDone),
  );
  const capriceIdNow = (capriceEvent && capriceEvent.capriceId)
    || (!stageChanged && S.mission && S.mission.caprice && S.mission.caprice.id)
    || '';
  const capriceTitleNow = (capriceIdNow ? t(`caprice_${capriceIdNow}_title`) : '')
    || (prevSnap && prevSnap.capriceTitle)
    || (view.mission && view.mission.caprice && view.mission.caprice.title)
    || '';

  const midStageEventEntry = turnEvents.find((ev) => ev && (ev.kind === 'midStageEvent' || ev.midEventId || ev.eventId)) || null;
  const activeMidEvent = view.mission && view.mission.activeMidEvent ? view.mission.activeMidEvent : null;
  const midStageEventId = (midStageEventEntry && (midStageEventEntry.eventId || midStageEventEntry.midEventId))
    || (activeMidEvent && prevSnap && (stageChanged || activeMidEvent.id !== prevSnap.midEventId) ? activeMidEvent.id : null);
  const midStageEventLabel = (activeMidEvent && activeMidEvent.title)
    || (midStageEventEntry && midStageEventEntry.key ? t(`midEvent_${midStageEventEntry.key}_title`) : '');

  const denisBombEvent = turnEvents.find((ev) => ev && ev.denisBombArmed) || null;
  const hasNewCopyBombBlock = Boolean(
    prevSnap
    && stageChanged
    && Array.isArray(S.stack)
    && S.stack.some((b) => b && typeof b.id === 'string' && b.id.startsWith('denis-bomb-copy-')),
  );
  const denisBombDetonated = Boolean(
    denisBombEvent
    || (actId === 'denis_hack' && !(view.feedback && view.feedback.rolledBack))
    || hasNewCopyBombBlock,
  );

  const postStackIds = new Set((S.stack || []).map((b) => b.id));
  const removedNoiseK = (prevSnap && !stageChanged)
    ? prevSnap.stack
      .filter((b) => b.noise && !b.jargon && !postStackIds.has(b.id))
      .reduce((sum, b) => sum + b.tokensK, 0)
    : 0;
  const subagentReviewApplied = Boolean(
    prevSnap && !stageChanged && !prevSnap.subagentReviewed && S.mission && S.mission.subagentReviewed,
  );
  const enteredRiskZone = Boolean(
    prevSnap
    && !stageChanged
    && prevSnap.zone === 'smart'
    && S.zone
    && S.zone.id === 'risk'
    && view.status === 'playing'
    && !(view.boss && view.boss.active)
    && !(view.feedback && view.feedback.rolledBack),
  );

  return {
    actId,
    prevStage,
    stageChanged,
    prevSnap,
    capriceCompletedNow,
    capriceTitleNow,
    midStageEventId,
    midStageEventLabel,
    denisBombDetonated,
    removedNoiseK,
    subagentReviewApplied,
    enteredRiskZone,
  };
}

function selectRetroCard(actId, shelfFull) {
  disclosures.armSuppressHover();
  disclosures.hideCardInfo();
  disclosures.hideTourChoiceBar();
  if (shelfFull && isRetroChipSelectionId(actId)) {
    appState.pendingRetroReplaceChoice = actId;
    soundEngine.playClick();
    if (board.isMobileM2Viewport()) board.openMobileSheet('retro');
    board.syncDOM();
    return;
  }
  stepAction(actId);
}

function runWithWorkshopUi(runFn, retryFn) {
  if (document.querySelector('dialog#workshop[open]')) return;
  const isSameRun = captureRunGuard();
  const guardedStep = (choice) => {
    if (!isSameRun()) return;
    const choiceId = typeof choice === 'string' ? choice : (choice && choice.id);
    if (!choiceId || !G.legalActions().some((a) => a.id === choiceId)) return;
    stepAction(choice);
  };
  if (appState.workshopUiMod) {
    runFn(appState.workshopUiMod, guardedStep);
    return;
  }
  if (appState.lazyInFlight.has('workshop')) return;
  const expectedTurn = kernel.S ? kernel.S.turn : -1;
  const expectedStage = kernel.S ? kernel.S.stage : -1;
  const expectedMode = kernel.S ? GAME_RULES.resolveMode(kernel.S) : '';
  appState.lazyInFlight.add('workshop');
  loadWorkshopUi().then((mod) => {
    appState.lazyInFlight.delete('workshop');
    if (!isSameRun() || !kernel.S || kernel.S.turn !== expectedTurn || kernel.S.stage !== expectedStage || GAME_RULES.resolveMode(kernel.S) !== expectedMode) return;
    if (appState.activeModal !== null || appState.activeComic !== null || appState.activeTour !== null || G.status() !== 'playing' || document.querySelector('dialog[open]')) return;
    runFn(mod, guardedStep);
  }).catch(() => {
    appState.lazyInFlight.delete('workshop');
    if (isSameRun()) disclosures.showLazyLoadErrorToast(retryFn);
  });
}

function showWayfinderMap() {
  if (!kernel.S) return;
  runWithWorkshopUi((mod, guardedStep) => {
    if (!kernel.S || (!kernel.S.mission?.billing && !kernel.S.mission?.release?.map)) return;
    mod.openWayfinderMap(kernel.S, t, guardedStep, disclosures.buildActionForecast, G.legalActions, (chosen) => switchLocale(chosen));
    fx.syncAudioMood();
  }, showWayfinderMap);
}

function handleAcceptedStep(payload, uiPresentation = null) {
  appState.hintData = null;
  appState.activeMattPokeIndex = null;
  appState.hintCountedThisTurn = false;
  appState.directHintCountedThisTurn = false;

  const S = kernel.S;
  if (!S) return;
  const view = getViewModel(S, appState.currentLocale);
  const facts = deriveStepFacts(appState.lastStepSnapshot, payload, S, view);
  const { actId, prevStage, stageChanged, prevSnap } = facts;

  // Unified gameplay fact processing (identical for UI clicks and window.__GA__.step)
  if (!view.run.active && !(view.daily && view.daily.active) && stageChanged) {
    storage.markStageCleared(prevStage + 1);
    if (isMainCampaignState(S) && !(S.campaignStart > 1) && !appState.activeDuelChallenge) {
      storage.saveMeta({ deskNewItems: (Number(appState.meta.deskNewItems) || 0) + 1 });
    }
    appState.levelEntrySnapshot = G.snapshot();
    appState.hintsUsed = 0;
  }
  appState.lastKnownStage = S.stage;

  recordWitnessedProjectScenes(S, {
    actId,
    stageChanged,
    lastStageNum: view.lastStageDebrief ? view.lastStageDebrief.stageNum : null,
    activeComic: Boolean(appState.activeComic),
  });

  storage.recordCodexFromStep(S, actId);
  storage.syncMilestoneRecords(view);
  storage.syncOutcomeRecords(view);
  const earnedTrophiesThisTurn = appState.pendingTurnTrophyIds.slice();
  appState.pendingTurnTrophyIds = [];

  appState.lastStepSnapshot = captureStepSnapshot(S, view);
  storage.persistActiveState();
  disclosures.syncJitCuesOnView(view, { reset: false });

  // Interactive presentation path (audio, modals, VFX, toasts, comics) only for UI-initiated steps
  const isInteractive = Boolean(uiPresentation && prevSnap);
  if (isInteractive) {
    soundEngine.cancelScheduledCues('turn');
    const primaryCue = cueKindForOutcome(view, actId);
    const preservePrimaryLastCue = VICTORY_FANFARE_CUES.has(primaryCue) || primaryCue === 'lost';
    if (preservePrimaryLastCue) {
      if (facts.denisBombDetonated) soundEngine.playDenisBomb();
      if (facts.capriceCompletedNow) soundEngine.playCapriceComplete();
      if (facts.midStageEventId) soundEngine.playMidStageEvent(facts.midStageEventId);
    }
    soundEngine.playCue(primaryCue);
    if (!preservePrimaryLastCue) {
      if (facts.denisBombDetonated) soundEngine.playDenisBomb();
      if (facts.capriceCompletedNow) soundEngine.playCapriceComplete();
      if (facts.midStageEventId) soundEngine.playMidStageEvent(facts.midStageEventId);
      if (facts.enteredRiskZone) soundEngine.playCue('risk_zone');
    }
    if (view.boss && view.boss.active && view.status === 'playing') {
      const bossPlan = planBossTurnCues({
        primaryCue,
        enteredPhase2: prevSnap.bossPhase === 1 && view.boss.phase >= 2,
        gainedSuperReady: prevSnap.bossSuper < 100 && view.boss.superCharge >= 100,
        status: view.status,
      });
      for (const item of bossPlan) {
        if (item.delayMs <= 0) continue;
        const guard = item.kind === 'boss_super_ready'
          ? () => Boolean(kernel.S && kernel.S.boss && kernel.S.boss.active && G.status() === 'playing' && kernel.S.boss.superCharge >= 100)
          : item.kind === 'boss_phase2'
            ? () => Boolean(kernel.S && kernel.S.boss && kernel.S.boss.active && G.status() === 'playing' && kernel.S.boss.phase >= 2)
            : null;
        soundEngine.scheduleCue(item.kind, item.delayMs, { tag: 'turn', guard });
      }
    } else if (view.status === 'playing' && prevSnap.shift === 'day' && S.shift !== 'day') {
      soundEngine.scheduleCue('shift_night', 140, {
        tag: 'turn',
        guard: () => Boolean(kernel.S && G.status() === 'playing' && kernel.S.shift !== 'day'),
      });
    }
    if (earnedTrophiesThisTurn.length > 0 && !VICTORY_FANFARE_CUES.has(primaryCue)) {
      soundEngine.playCue('trophy');
    }

    const nowRetro = Boolean(S.mission && S.mission.retroWindow);
    if (!fx.isMotionReduced() && (stageChanged || S.shift !== prevSnap.shift || nowRetro !== prevSnap.retro || actId === 'clear' || actId === 'handoff')) {
      appState.pendingHandDeal = true;
    }
    if (!appState.fastMode && !view.boss?.active && view.status === 'playing') {
      const filed = view.feedback.ok && !view.feedback.rolledBack && view.feedback.notice !== 'tacticalTornado'
        && view.shelf.some((item) => !item.id.startsWith('chip-') && !prevSnap.shelfMap.has(item.id)
          && (item.status === 'done' || item.id === 'tickets'));
      if (stageChanged || filed) soundEngine.scheduleCue('seal', 270, { tag: 'turn' });
      if (appState.pendingHandDeal && !stageChanged) soundEngine.scheduleCue('deal', 120, { tag: 'turn' });
    }
  }

  const isCampaignRetroNow = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
  const shouldOpenAutoDebrief = Boolean(
    !isCampaignRetroNow
    && isInteractive
    && !prevSnap.retro
    && S.mission
    && S.mission.retroWindow
    && !appState.fastMode
    && !appState.activeComic
    && (S.levelLog || []).some((e) => !e.ok),
  );
  const showStageResult = Boolean(
    isInteractive && isMainCampaignState(S) && stageChanged && view.status === 'playing'
    && view.lastStageDebrief && !appState.activeComic,
  );
  if (showStageResult) {
    appState.debriefModalSource = 'transition';
    modals.setModal('debrief', { skipSync: true });
  } else if (shouldOpenAutoDebrief) {
    appState.debriefModalSource = 'stage';
    modals.renderDebriefInto(ui.debriefBody, S);
    ui.debriefTitle.textContent = (view.debrief && view.debrief.title) || t('debriefTitle', { n: S.mission.num });
    if (ui.debriefClose) ui.debriefClose.textContent = t('debriefCloseBtn');
    modals.setModal('debrief', { skipSync: true });
  }

  board.syncDOM(view);

  if (isInteractive) {
    const nowRetroAfterSync = Boolean(S.mission && S.mission.retroWindow);
    if (!prevSnap.retro && nowRetroAfterSync && (actId === 'implement' || actId === 'implement-spec' || actId === 'review_fix') && !fx.isMotionReduced() && ui.objects) {
      fx.triggerOverlayAnim(ui.objects, 'is-retro-defer', 340);
    }
    if (!showStageResult && !(view.run.active && view.run.phase === 'map')) {
      fx.orchestrateMoveVfx({
        actId,
        sourcePt: uiPresentation.sourcePt,
        noisePt: uiPresentation.noisePt,
        removedNoiseK: facts.removedNoiseK,
        subagentReviewApplied: facts.subagentReviewApplied,
        jargonPt: uiPresentation.jargonPt,
        prevShift: prevSnap.shift,
        prevHealth: prevSnap.health,
        prevContextK: prevSnap.contextK,
        prevStackIds: prevSnap.stackIds,
        stackLayers: uiPresentation.stackLayers,
        prevShelfMap: prevSnap.shelfMap,
        prevTicketsDone: stageChanged ? null : prevSnap.ticketsDone,
        prevZone: prevSnap.zone,
        prevRetroIds: prevSnap.retroIds,
        prevBossPhase: prevSnap.bossPhase,
        prevBossSuper: prevSnap.bossSuper,
        enteredRiskZone: facts.enteredRiskZone,
        capriceCompletedNow: facts.capriceCompletedNow,
        capriceTitleNow: facts.capriceTitleNow,
        midStageEventId: facts.midStageEventId,
        midStageEventLabel: facts.midStageEventLabel,
        denisBombDetonated: facts.denisBombDetonated,
        view,
        S,
      });
    }
    if (!showStageResult && (!view.run.active || view.run.phase === 'stage')) {
      disclosures.maybeShowMobileToast(view);
    }
    if (view.boss && view.boss.active && view.status === 'won' && !appState.fastMode) {
      modals.openComicStrip('strip_boss_matt_twist', { isRewatch: false, suppressCue: true });
    } else if (!showStageResult && !view.run.active && !(view.daily && view.daily.active) && !(view.boss && view.boss.active) && (stageChanged || view.status === 'won')) {
      modals.maybeOpenStripForCurrentState();
    }
    const isEffectiveWin = fx.isEffectiveVictoryView(view);
    if (showStageResult || (isEffectiveWin && !view.boss?.active && !appState.activeComic)) {
      fx.playVictory(view, showStageResult);
    }
    if (!showStageResult && S.ok && !S.rolledBack && S.project && !appState.activeComic && appState.activeModal === null) {
      if (actId === 'wizard' && S.mission?.num === 8 && S.project.scenes.some((x) => x.id === 'bot-back')) {
        modals.maybeOpenPayoffScene('bot-back');
      } else if (actId === 'arch' && S.mission?.num === 6 && S.project.scenes.some((x) => x.id === 'six-copies')) {
        modals.maybeOpenPayoffScene('six-copies');
      } else if (actId === 'implement-spec' && S.mission?.num === 9 && !prevSnap.sceneIds.has('receipt-mismatch') && S.project.scenes.some((x) => x.id === 'receipt-mismatch')) {
        modals.maybeOpenPayoffScene('receipt-mismatch');
      }
    }
  }
}

function stepAction(actIdOrObj, extra = null) {
  if (appState.activeModal !== null || appState.activeComic !== null || appState.activeTour !== null || G.status() !== 'playing') return;
  if (storage.isResetGenerationStale()) return;
  const actId = typeof actIdOrObj === 'string' ? actIdOrObj : (actIdOrObj && actIdOrObj.id);
  if (!actId) return;
  const projectHistoryMode = getModePolicy(kernel.S).projectHistory;
  if (!actIdOrObj.target && projectHistoryMode) {
    const legalAct = G.legalActions().find((a) => a.id === actId);
    if (legalAct && legalAct.workshop && legalAct.targets) {
      if (actId === 'begin-demo') loadEndUi().catch(() => {});
      disclosures.hideCardInfo();
      board.clearStackHoverPreview();
      let openedSync = false;
      runWithWorkshopUi((mod, guardedStep) => {
        const liveAct = kernel.S && getModePolicy(kernel.S).projectHistory
          ? G.legalActions().find((a) => a.id === actId)
          : null;
        if (!liveAct || !liveAct.workshop || !liveAct.targets) return;
        if (mod.openWorkshop(kernel.S, actId, t, guardedStep, disclosures.buildActionForecast, G.legalActions, (chosen) => switchLocale(chosen))) {
          openedSync = true;
          fx.syncAudioMood();
        }
      }, () => stepAction(actIdOrObj, extra));
      if (openedSync || !appState.workshopUiMod || document.querySelector('dialog#workshop[open]')) return;
    }
  }
  if (kernel.S.project && kernel.S.mission.num <= 3 && !actIdOrObj.target && ['grill', 'triage', 'diagnose'].includes(actId)) {
    const action = G.legalActions().find((a) => a.id === actId);
    if (action?.targets?.length) {
      disclosures.hideCardInfo();
      board.renderMobileConfirmDock(getViewModel(kernel.S, appState.currentLocale));
      const key = `${kernel.S.mission.scenarioId}/${actId}`;
      runWithWorkshopUi((mod, guardedStep) => {
        const liveAction = kernel.S?.project && kernel.S.mission.num <= 3
          ? G.legalActions().find((a) => a.id === actId)
          : null;
        if (!liveAction?.targets?.length) return;
        mod.askActOne(liveAction, t, (choice) => {
          const turn = kernel.S.turn;
          guardedStep(choice);
          if (kernel.S.turn > turn && kernel.S.ok) storage.rememberReplay(key, choice.target);
        }, kernel.S, disclosures.buildActionForecast, storage.loadPlainObject(REPLAY_KEY)[key], (chosen) => switchLocale(chosen));
        fx.syncAudioMood();
      }, () => stepAction(actIdOrObj, extra));
      return;
    }
  }
  if (actId === 'subagent' && getModePolicy(kernel.S).projectHistory && !actIdOrObj.target) {
    const options = GAME_RULES.assignmentOptions(kernel.S);
    if (options.length > 1) {
      const dialog = $('#project-journal');
      const body = $('#project-body');
      modals.setJournalChrome('picker', document.activeElement);
      $('#project-title').textContent = t('projectSelect');
      body.replaceChildren();
      for (const job of options) {
        const button = document.createElement('button');
        button.className = 'ga-button';
        button.textContent = `${t(job.labelKey)} · ${job.tokensK}k v${job.sourceVersion} · ${disclosures.buildActionForecast('subagent', job.target).text}`;
        button.onclick = () => { appState.journalOpener = null; dialog.close(); stepAction({ id: actId, target: job.target }); };
        body.append(button);
      }
      dialog.showModal();
      fx.syncAudioMood();
      return;
    }
  }

  // Capture presentation anchor points before drawers/docks close
  const sourceActionEl = [...document.querySelectorAll(`[data-ga-action="${CSS.escape(actId)}"]`)].find(fx.isElementRendered);
  const sourcePt = sourceActionEl ? fx.getElCenter(sourceActionEl) : null;
  disclosures.armSuppressHover();
  disclosures.hideCardInfo();
  disclosures.hideTourChoiceBar();
  board.clearStackHoverPreview();
  appState.pendingRetroReplaceChoice = null;
  appState.moreDrawerOpen = false;
  appState.mobileFocusedAction = null;
  if (ui.news) ui.news.classList.remove('is-expanded');
  board.closeMobileSheet({ clearRetro: false });
  fx.clearVfxTimers();
  fx.clearVfxCanvas();

  const prevS = kernel.S;
  const heaviestNoise = (prevS.stack || [])
    .filter((b) => b.noise && !b.jargon && b.kind !== 'tornado' && !b.compacted)
    .sort((a, b) => (b.tokensK || 0) - (a.tokensK || 0))[0] || null;
  const noiseEl = heaviestNoise && ui.stackBlocks
    ? ui.stackBlocks.querySelector(`.stack-block[data-block-id="${CSS.escape(heaviestNoise.id)}"]`)
    : null;
  const noisePt = noiseEl ? fx.getElCenter(noiseEl) : null;
  const jargonBlk = (prevS.stack || []).find((b) => b.jargon && !b.clarified) || null;
  const jargonEl = jargonBlk && ui.stackBlocks
    ? ui.stackBlocks.querySelector(`.stack-block[data-block-id="${CSS.escape(jargonBlk.id)}"]`)
    : null;
  const jargonPt = jargonEl ? fx.getElCenter(jargonEl) : null;

  let payload = actIdOrObj;
  if (extra && typeof extra === 'object' && Number.isInteger(extra.replaceSlot)) {
    payload = { id: actId, replaceSlot: extra.replaceSlot };
  }

  appState.pendingUiStepPresentation = {
    sourcePt,
    noisePt,
    jargonPt,
    stackLayers: fx.isMotionReduced() ? [] : sampleStack(ui.flaskTube),
  };
  appState.pendingTurnTrophyIds = [];
  try {
    G.step(payload);
  } finally {
    appState.pendingUiStepPresentation = null;
    appState.mobileCommitInFlight = false;
    appState.pendingTurnTrophyIds = [];
  }
}

// =========================================================
// COORDINATOR EVENTS, KEYBOARD & KERNEL HOOKS
// =========================================================
function getStageBadgeModalTarget(S = kernel.S) {
  if (S && ((S.run && S.run.active) || (S.daily && S.daily.active) || (S.boss && S.boss.active))) {
    return 'modes';
  }
  return 'levels';
}

ui.stageBadge.addEventListener('click', () => {
  soundEngine.playClick();
  const targetModal = getStageBadgeModalTarget();
  coord.setModal(appState.activeModal === targetModal ? null : targetModal);
});

ui.modesBtn.addEventListener('click', () => { soundEngine.playClick(); coord.setModal(appState.activeModal === 'modes' ? null : 'modes'); });

ui.codexBtn.addEventListener('click', () => { soundEngine.playClick(); coord.setModal(appState.activeModal === 'codex' ? null : 'codex'); });

ui.hintBtn.addEventListener('click', () => disclosures.toggleAskMatt());

ui.guideBtn.addEventListener('click', () => { soundEngine.playClick(); coord.setModal(appState.activeModal === 'guide' ? null : 'guide'); });

function handleLocaleButtonClick(ev) {
  const opt = ev && ev.target && ev.target.closest ? ev.target.closest('[data-lang-opt]') : null;
  const chosen = opt ? opt.getAttribute('data-lang-opt') : null;
  if (chosen) {
    if (chosen === appState.currentLocale) return;
    soundEngine.playClick();
    switchLocale(chosen);
    return;
  }
  soundEngine.playClick();
  switchLocale(undefined);
}

for (const btn of getLocaleSwitchButtons()) {
  btn.addEventListener('click', handleLocaleButtonClick);
}

ui.pauseBtn.addEventListener('click', () => { soundEngine.playClick(); coord.setModal(appState.activeModal === 'pause' ? null : 'pause'); });

ui.overtimeFinishBtn.addEventListener('click', () => stepAction('finish_run'));

ui.overtimeEnterBtn.addEventListener('click', () => stepAction('enter_overtime'));

ui.endBossBtn.addEventListener('click', () => { soundEngine.playClick(); startBossFight(); });

if (ui.endBossHardcoreBtn) {
  ui.endBossHardcoreBtn.addEventListener('click', () => {
    soundEngine.playClick();
    appState.meta.hideBadgesFromAct1 = true;
    if (ui.toggleHideBadges) ui.toggleHideBadges.checked = true;
    appState.bossRematchCount = Math.max(appState.bossRematchCount, appState.meta.bossRematchCount || 0) + 1;
    if (storage.canRecordPersonalProfile()) {
      storage.saveMeta({
        hideBadgesFromAct1: true,
        bossRematchCount: appState.bossRematchCount,
      });
    }
    startBossFight(null, {
      scope: appState.sessionScope === 'seeded' ? 'seeded' : 'personal',
      rematchCount: appState.bossRematchCount,
      prevPattern: (kernel.S && kernel.S.boss && kernel.S.boss.pattern) || appState.lastBossPattern,
    });
  });
}

ui.endDailyBtn.addEventListener('click', () => {
  soundEngine.playClick();
  if (!storage.resumeSavedDaily()) startDailyGrill();
});

ui.endArchiveBtn.addEventListener('click', () => { soundEngine.playClick(); openDailyArchiveInModes(); });

ui.endFreeRunBtn.addEventListener('click', () => {
  soundEngine.playClick();
  if (!storage.resumeSavedFreeRun()) openFreeRunEntry();
});

ui.endCodexBtn.addEventListener('click', () => { soundEngine.playClick(); coord.setModal('codex'); });

ui.endSameSeedBtn.addEventListener('click', () => {
  soundEngine.playClick();
  const isShipWeek = Boolean(
    kernel.S
    && !(kernel.S.run && kernel.S.run.active)
    && !(kernel.S.daily && kernel.S.daily.active)
    && !(kernel.S.boss && kernel.S.boss.active)
  );
  if (isShipWeek) {
    const nextSeed = (kernel.S ? kernel.S.seed : appState.initialSeed) + 1;
    if (appState.sessionScope === 'seeded' || appState.campaignAutosaveBlocked) {
      startFreshCampaign(nextSeed, { allowAutosave: false, scope: 'seeded', skipRecordPlayed: true, replaySameProject: true });
    } else {
      requestFreshCampaign(nextSeed, { replaySameProject: true });
    }
    return;
  }
  const sameSeed = kernel.S ? kernel.S.seed : appState.initialSeed;
  const samePersona = kernel.S && kernel.S.persona ? kernel.S.persona.id : null;
  const isMatchingDuel = Boolean(
    appState.activeDuelChallenge
    && appState.activeDuelChallenge.mode === 'run'
    && Number(sameSeed) === Number(appState.activeDuelChallenge.seed)
    && (samePersona || 'default') === (appState.activeDuelChallenge.personaId || 'default')
  );
  startFreeRun(sameSeed, samePersona, {
    allowDuelPersona: isMatchingDuel,
    keepDuel: isMatchingDuel,
    isolated: Boolean(appState.isolatedSession || isMatchingDuel),
    scope: isMatchingDuel ? 'duel' : (appState.sessionScope === 'seeded' ? 'seeded' : undefined),
  });
});

ui.retryLevelBtn.addEventListener('click', retryCurrentStage);

ui.endResumeCampaignBtn.addEventListener('click', () => {
  soundEngine.playClick();
  if (!storage.resumeSavedCampaign()) startFreshCampaign(appState.initialSeed);
});

ui.restartBtn.addEventListener('click', () => {
  soundEngine.playClick();
  if (kernel.S && kernel.S.boss && kernel.S.boss.active) {
    appState.bossRematchCount += 1;
    startBossFight(null, {
      scope: appState.sessionScope === 'seeded' ? 'seeded' : 'personal',
      rematchCount: appState.bossRematchCount,
      prevPattern: kernel.S.boss.pattern || appState.lastBossPattern,
    });
  } else if (kernel.S && kernel.S.daily && kernel.S.daily.active) {
    const isMatchingDuel = Boolean(
      appState.activeDuelChallenge
      && appState.activeDuelChallenge.mode === 'daily'
      && normalizeDailyDate(kernel.S.daily.dateStr) === normalizeDailyDate(appState.activeDuelChallenge.date)
    );
    startDailyGrill(kernel.S.daily.dateStr, {
      keepDuel: isMatchingDuel,
      isolated: Boolean(appState.isolatedSession || isMatchingDuel),
      scope: appState.sessionScope === 'duel' ? 'duel' : (appState.sessionScope === 'seeded' ? 'seeded' : undefined),
    });
  } else if (kernel.S && kernel.S.run && kernel.S.run.active) {
    const savedRun = (appState.isolatedSession || appState.activeDuelChallenge) ? coord.loadSavedFreeRun() : null;
    if (savedRun) {
      const runDayNum = savedRun.state && savedRun.state.run ? (savedRun.state.run.day || 1) : 1;
      coord.openConfirmModal({
        titleKey: 'confirmRunTitle',
        textKey: 'confirmNewRun',
        textParams: { n: runDayNum },
        yesKey: 'confirmYes',
        noKey: 'confirmStay',
        run: () => startFreeRun(),
      });
    } else {
      startFreeRun();
    }
  } else {
    const nextSeed = (kernel.S ? kernel.S.seed : appState.initialSeed) + 1;
    if (appState.sessionScope === 'seeded' || appState.campaignAutosaveBlocked) {
      startFreshCampaign(nextSeed, { allowAutosave: false, scope: 'seeded', skipRecordPlayed: true });
    } else {
      requestFreshCampaign(nextSeed);
    }
  }
});

window.addEventListener('resize', () => {
  invalidatePointerRectCaches();
  coord.syncFlaskProportions();
  coord.vfxEngine.resize();
  coord.syncArtStageSnapshot();
  updateEndScrollHint();
  coord.updateGuideScrollHint();
  if (ui.cardInfo && !ui.cardInfo.hidden && appState.infoOwner) {
    coord.positionCardInfo(appState.infoOwner, appState.infoAnchorMeta);
  }
});

window.addEventListener('online', () => { appState.deskPrefetchFailed = false; });
window.addEventListener('scroll', invalidatePointerRectCaches, { passive: true, capture: true });

document.addEventListener('pointermove', (e) => {
  const wasSuppressed = appState.suppressHoverUntilMove;
  coord.maybeReleaseSuppressHover(e);
  appState.lastPointerX = e.clientX;
  appState.lastPointerY = e.clientY;
  if (wasSuppressed && !appState.suppressHoverUntilMove && coord.canUseHoverTooltip(e)) {
    const hoveredCard = e.target?.closest?.('.playing-card[data-ga-action]');
    if (hoveredCard && !hoveredCard.disabled) {
      const actId = hoveredCard.dataset.gaAction;
      coord.showStackHoverPreview(actId);
      coord.showCardInfo(actId, hoveredCard, { pin: false });
    }
  }
}, { capture: true });


document.addEventListener('pointerdown', (e) => {
  if (ui.objects && ui.objects.classList.contains('is-retro-defer')) {
    ui.objects.classList.remove('is-retro-defer');
  }
  if (appState.pointerDownResetTimer) {
    clearTimeout(appState.pointerDownResetTimer);
    appState.pointerDownResetTimer = 0;
  }
  appState.pointerDownInCardInfo = Boolean(
    (ui.cardInfo && ui.cardInfo.contains(e.target))
    || (appState.infoOwner && appState.infoOwner.contains(e.target))
  );
}, true);

document.addEventListener('pointerdown', (e) => {
  appState.lastPointerX = e.clientX;
  appState.lastPointerY = e.clientY;
  const isLocaleToggle = Boolean(e.target && e.target.closest && e.target.closest('[data-ga-locale-switch]'));
  if (appState.infoOwner && !appState.infoOwner.contains(e.target) && !ui.cardInfo.contains(e.target) && !isLocaleToggle) {
    coord.hideCardInfo({ restoreFocus: false });
  }
});

const schedulePointerDownReset = () => {
  if (appState.pointerDownResetTimer) clearTimeout(appState.pointerDownResetTimer);
  appState.pointerDownResetTimer = setTimeout(() => {
    appState.pointerDownResetTimer = 0;
    appState.pointerDownInCardInfo = false;
  }, 0);
};

document.addEventListener('pointerup', schedulePointerDownReset, true);

document.addEventListener('pointercancel', schedulePointerDownReset, true);

// Bind subsystem event listeners
storage.bindListeners();
fx.bindListeners();
disclosures.bindListeners();
board.bindListeners();
modals.bindListeners();

kernel.on((ev, payload) => {
  if (ev === 'reset' || ev === 'restore') {
    clearForecastCache(GAME_RULES);
    appState.bookHistory.length = 0;
    appState.bookPage = 'catalog';
    fx.clearPendingAudioCues();
    fx.clearVfxTimers();
    fx.clearVfxCanvas();
    appState.pendingTurnTrophyIds = [];
    appState.hintData = null;
    appState.activeMattPokeIndex = null;
    appState.hintCountedThisTurn = false;
    appState.directHintCountedThisTurn = false;
    appState.pendingRetroReplaceChoice = null;
    appState.moreDrawerOpen = false;
    appState.mobileFocusedAction = null;
    appState.mobileCommitInFlight = false;
    board.closeMobileSheet({ clearRetro: true, restoreFocus: false });
    if (G.status() === 'playing') {
      appState.victoryRecordedForRun = false;
      appState.lastRunEarnedTrophies = [];
    }
    if (ev === 'reset') {
      appState.hintsUsed = 0;
      appState.runHintsUsed = 0;
      appState.levelEntrySnapshot = G.snapshot();
    }
    appState.lastKnownStage = kernel.S ? kernel.S.stage : null;
    appState.lastRecordedMasteryLogSeq = Number(kernel.S?.runLogSeq) || 0;
    const view = kernel.S ? getViewModel(kernel.S, appState.currentLocale) : null;
    appState.lastStepSnapshot = kernel.S ? captureStepSnapshot(kernel.S, view) : null;
    if (view) {
      const milestoneSync = storage.syncMilestoneRecords(view);
      storage.syncOutcomeRecords(view);
      appState.pendingTurnTrophyIds = [];
      if (milestoneSync && milestoneSync.changed && ev === 'restore' && G.status() === 'playing') {
        storage.persistActiveState();
      }
    }
    disclosures.syncJitCuesOnView(view, { reset: true });
    if (!appState.isBooting) board.syncDOM(view);
  } else if (ev === 'step') {
    handleAcceptedStep(payload, appState.pendingUiStepPresentation);
  }
});

// =========================================================
// BOOTSTRAP
// =========================================================
async function boot() {
  const requestedLocale = resolveLocale();
  const candidates = [requestedLocale, ...SUPPORTED_LOCALES.filter((loc) => loc !== requestedLocale)];
  let loadedLocale = null;
  for (const loc of candidates) {
    try {
      await loadLocale(loc);
      loadedLocale = loc;
      break;
    } catch {
      // Try next supported locale pack.
    }
  }
  if (!loadedLocale) {
    window.__GA_READY__ = false;
    if (ui.bootLoading) ui.bootLoading.hidden = true;
    showBootLocaleError(() => { boot(); });
    return;
  }
  hideBootLocaleError();
  appState.currentLocale = loadedLocale;
  appState.dict = getLocalePack(appState.currentLocale);
  applyStaticI18n();

  const startLvl = Number(appState.query.get('level'));
  const rawDuelParam = appState.query.get('challenge');
  const parsedChallenge = parseDuelFromSearch(location.search);
  const isStandaloneCodexBoot = appState.query.get('codex') === '1';
  let pendingBootNotice = null;
  appState.isBooting = true;
  try {
    if (parsedChallenge) {
      appState.activeDuelChallenge = parsedChallenge;
      if (parsedChallenge.mode === 'daily') {
        startDailyGrill(parsedChallenge.date || getTodayDateStr(), { keepDuel: true, isolated: true, scope: 'duel' });
      } else if (parsedChallenge.mode === 'run') {
        startFreeRun(Number(parsedChallenge.seed) || generateFreshRunSeed(), parsedChallenge.personaId || 'default', {
          allowDuelPersona: true,
          keepDuel: true,
          isolated: true,
          scope: 'duel',
        });
      }
    } else if (rawDuelParam !== null) {
      // Rejected / incompatible ?challenge= links (including ruleset mismatch) stay strictly isolated as guest sessions.
      appState.activeDuelChallenge = null;
      pendingBootNotice = {
        stamp: t('noticeDuelInvalidStamp'),
        text: t('noticeDuelInvalidText'),
      };
      startFreshCampaign(appState.initialSeed, {
        skipRecordPlayed: true,
        allowAutosave: false,
        scope: 'duel',
      });
    } else {
      const bootMode = appState.query.get('mode');
      let clearBootOneShot = false;
      if (bootMode === 'boss') {
        if (!appState.hasSeedParam) {
          if (!storage.resumeSavedBoss()) startBossFight(generateFreshRunSeed(), { scope: 'personal' });
          clearBootOneShot = true;
        } else {
          startBossFight(appState.initialSeed, { scope: 'seeded' });
        }
      } else if (bootMode === 'daily') {
        const rawDateParam = appState.query.get('date');
        const strictDate = rawDateParam ? parseStrictDailyDate(rawDateParam) : null;
        const targetDate = strictDate || getTodayDateStr();
        if (targetDate === getTodayDateStr() && !appState.hasSeedParam) {
          if (!storage.resumeSavedDaily(targetDate)) startDailyGrill(targetDate, { scope: 'personal' });
          clearBootOneShot = true;
        } else {
          startDailyGrill(targetDate, {
            isolated: appState.hasSeedParam,
            scope: appState.hasSeedParam ? 'seeded' : 'archive',
          });
        }
      } else if (bootMode === 'run') {
        if (!appState.hasSeedParam) {
          if (!storage.resumeSavedFreeRun()) startFreeRun(generateFreshRunSeed(), null, { scope: 'personal' });
          clearBootOneShot = true;
        } else {
          startFreeRun(appState.initialSeed, null, { isolated: true, scope: 'seeded' });
        }
      } else if (Number.isInteger(startLvl) && startLvl >= 1 && startLvl <= STAGE_SLOTS.length) {
        // Loading a link must never silently replace another saved week.
        const saved = coord.loadSavedCampaign();
        if (appState.hasSeedParam) {
          startFreshCampaign(appState.initialSeed, { stageIndex: startLvl - 1, skipRecordPlayed: true, allowAutosave: false, scope: 'seeded' });
        } else if (saved && coord.hasCampaignProgressState(saved.state) && storage.resumeSavedCampaign()) {
          chooseCampaignStage(startLvl - 1, appState.initialSeed);
          clearBootOneShot = true;
        } else {
          startFreshCampaign(appState.initialSeed, { stageIndex: startLvl - 1, skipRecordPlayed: true, scope: 'personal' });
          clearBootOneShot = true;
        }
      } else if (!appState.hasSeedParam && (bootMode === 'campaign' ? storage.resumeSavedCampaign() : storage.resumeLastActiveMode())) {
        if (bootMode === 'campaign') clearBootOneShot = true;
      } else {
        if (bootMode === 'campaign' && !appState.hasSeedParam) clearBootOneShot = true;
        coord.setSessionScope(appState.hasSeedParam ? 'seeded' : 'personal');
        appState.activeSessionId = !appState.hasSeedParam ? coord.generateSessionId() : null;
        appState.activeSessionRev = 0;
        if (!appState.hasSeedParam) coord.captureSessionBaseline(CAMPAIGN_SAVE_KEY);
        else coord.clearSessionBaseline();
        appState.staleSession = false;
        appState.storageSaveWarning = false;
        appState.outcomePersistenceFailed = false;
        const rng = makeRng(appState.initialSeed);
        const next = {
          _rng: rng.state,
          seed: appState.initialSeed,
          turn: 0,
          log: [],
          ...GAME_RULES.makeCampaignState(appState.initialSeed, { rand: () => rng.rand() }, {
            campaignRunCount: appState.hasSeedParam ? 0 : appState.meta.campaignRunCount,
            recentScenarios: appState.hasSeedParam ? [] : appState.meta.recentScenarios,
            hideBadgesFromAct1: appState.meta.hideBadgesFromAct1,
          }),
        };
        next._rng = rng.state;
        G.restore(next);
        appState.levelEntrySnapshot = G.snapshot();
        if (!appState.hasSeedParam) coord.persistActiveState();
        if (!isStandaloneCodexBoot) coord.maybeOpenStripForCurrentState();
      }
      if (clearBootOneShot) storage.clearOneShotUrlParams();
    }

    if (isStandaloneCodexBoot) {
      appState.activeComic = null;
      appState.activeTour = null;
      ui.comicOverlay.hidden = true;
      ui.tourOverlay.hidden = true;
      appState.standaloneCodex = true;
      if (ui.codexShowAll) ui.codexShowAll.checked = true;
      appState.activeModal = 'codex';
    }
  } finally {
    appState.isBooting = false;
  }

  coord.syncReducedMotionAttr();
  coord.syncDOM();
  if (ui.stage) {
    ui.stage.removeAttribute('aria-busy');
    delete ui.stage.dataset.bootLoading;
  }
  if (ui.bootLoading) ui.bootLoading.hidden = true;
  if (appState.standaloneCodex && appState.query.get('gallery') === '1') {
    coord.followBookLink('gallery', $('#book-tools [data-book="gallery"]'));
  }
  if (pendingBootNotice) {
    coord.showNoticeToast(pendingBootNotice.stamp, pendingBootNotice.text, { tone: 'tradeoff', durationMs: 6000 });
  }
  window.__GA_READY__ = true;
  if (performance.mark) performance.mark('ga:first-playable-frame');
  if (!appState.standaloneCodex) {
    fx.scheduleIdlePrefetch();
    modals.scheduleLazyModulePrefetch();
  }
}

boot();
