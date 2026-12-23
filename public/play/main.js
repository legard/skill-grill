import { authSession, guestAttempt } from './thursday.js';
import { checkoutSamples } from './project.js';
import { askActOne, diagnosisTrace, releaseResult, openWorkshop, openWayfinderMap, integrationResult, jobLine, guestConsole } from './workshop-ui.js';
import GAME_RULES, {
  SKILLS,
  INTRODUCES,
  PERSONAS,
  TROPHIES,
  CAMPAIGN_RETRO_FILE_BY_ID,
  DIAGNOSE_FIX_HOURS,
  getViewModel,
  getModePolicy,
  getHandoffCapK,
  MODE_POLICIES,
  getCompactMinK,
  resolveLearnCopyKey,
  requestHint,
  buildDeadline,
  preserveMonotonicRunFlags,
  setSettings,
  buildDailyShareText,
  buildDuelBannerData,
  buildDuelShareText,
  buildDuelUrl as buildDuelChallengeUrl,
  buildDuelVerdictData,
  buildReleasePassData,
  buildAgentsMdSnippet,
  DUEL_RULESET_VERSION,
  evaluateOutcomeTrophies,
  migrateTrophyIds,
  parseDuelFromSearch,
} from './rules.js';
import { ACTS, COMIC_STRIPS, SCENARIO_POOL, STAGE_SLOTS, applyDailyOutcome, buildDailyArchiveEntries, getDailyInfo, normalizeDailyDate, parseStrictDailyDate, recomputeDailyStats } from './scenarios.js';
import {
  CASCADE_ONLY_SKILL_IDS,
  DEFAULT_CODEX_SEEN,
  normalizeSkillId,
  hasAutoSkillCascade,
  sanitizeCodexSeen,
  collectCodexUnlocks,
  formatCodexProgress,
  getCodex,
  getCodexCardArtPath,
  codexEntryForAction,
  getPhaseBoundaryTree,
  getSkillFlavor,
  buildTomorrowPlan,
  formatPromptWithTask,
  predictActionContextPreview as predictActionContextPreviewWithRules,
} from './codex.js';
import {
  groups, currentRoute, confirmations, mergeMastery, createGuideCopy,
  lessons, lessonForCard, lessonReview, couponAvailable,
} from './guide.js';
import {
  formatTokens,
  formatUnit,
} from './i18n/plural.js';
import {
  DEFAULT_LOCALE,
  LANG_STORAGE_KEY,
  SUPPORTED_LOCALES,
  nextLocaleInCycle,
  normalizeLocale,
  resolveLocale,
  saveLocalePreference,
  loadLocale,
  getLocalePack,
  getLocaleEntry,
  t as i18nT,
} from './i18n/index.js';
import {
  soundEngine,
  VICTORY_FANFARE_CUES,
  isRetroChipSelectionId,
  cueKindForOutcome,
  planBossTurnCues,
} from './sound.js';
import {
  MotionVfxEngine,
  idlePrefetchAssets,
  IDLE_PREFETCH_NIGHT_BOUNDARIES,
  IDLE_PREFETCH_NEAR_CARDS,
} from './motion-vfx.js';
import { createDesk, deskMiniature } from './desk.js';
import { celebrate, connectCascade, deskProp, sampleStack, stackEffect, stopEffects } from './game-feel.js';
import { createPortraitPainter } from './portrait-motion.js';

const $ = (sel) => document.querySelector(sel);

const ui = {
  stage: $('#stage'),
  appShell: $('.app-shell'),
  migrationNoticeBar: $('#migration-notice-bar'),
  migrationNoticeText: $('#migration-notice-text'),
  migrationNoticeClose: $('#migration-notice-close'),
  botWorld: $('#bot-world'),
  deskWorld: $('#desk-world'),
  phaseTray: $('#phase-tray'),
  phaseTreeTrigger: $('#phase-tree-trigger'),
  canvas: $('#world-canvas'),
  stageBadge: $('#stage-badge'),
  shiftPill: $('#shift-pill'),
  cleanRunPill: $('#clean-run-pill'),
  stats: $('#stats'),
  modesBtn: $('#modes-btn'),
  codexBtn: $('#codex-btn'),
  hintBtn: $('#hint-btn'),
  hintInfoBtn: $('#hint-info-btn'),
  guideBtn: $('#guide-btn'),
  localeBtn: $('#locale-btn'),
  pauseBtn: $('#pause'),

  missionBox: $('#mission-callout'),
  missionPortrait: $('#mission-portrait'),
  missionDay: $('#mission-day'),
  missionDomain: $('#mission-domain'),
  missionSpeaker: $('#mission-speaker'),
  missionScalePill: $('#mission-scale-pill'),
  missionBriefBtn: $('#mission-brief-btn'),
  missionSceneBtn: $('#mission-scene-btn'),
  missionCheckShiftPill: $('#mission-check-shift-pill'),
  missionPersonaPill: $('#mission-persona-pill'),
  missionRankPill: $('#mission-rank-pill'),
  missionCapricePill: $('#mission-caprice-pill'),
  missionNoisySpecPill: $('#mission-noisy-spec-pill'),
  missionTitle: $('#mission-title'),
  missionText: $('#mission-text'),
  missionDetails: $('#mission-details'),
  retroHeaderActions: $('#retro-header-actions'),
  retroDebriefBtn: $('#retro-debrief-btn'),
  transitionDebriefBtn: $('#transition-debrief-btn'),
  dailyModBanner: $('#daily-mod-banner'),
  midEventBanner: $('#mid-event-banner'),
  missionSymptoms: $('#mission-symptoms'),
  missionNotes: $('#mission-notes'),

  runMapPanel: $('#run-map-panel'),
  runMapTitle: $('#run-map-title'),
  runSeedPill: $('#run-seed-pill'),
  runRecordPill: $('#run-record-pill'),
  runPersonaPill: $('#run-persona-pill'),
  runDaysTrack: $('#run-days-track'),
  runMapOvertimeStrip: $('#run-map-overtime-strip'),
  runForkGrid: $('#run-fork-grid'),
  runMapBuildBar: $('#run-map-build-bar'),

  storyRow: $('.story-row'),
  bossArena: $('#boss-arena'),
  bossBgImg: $('#boss-bg-img'),
  bossPhaseBanner: $('#boss-phase-banner'),
  bossPlayerHpNum: $('#boss-player-hp-num'),
  bossPlayerHpFill: $('#boss-player-hp-fill'),
  bossSuperFill: $('#boss-super-fill'),
  bossSuperPct: $('#boss-super-pct'),
  bossComboPill: $('#boss-combo-pill'),
  bossRoundPill: $('#boss-round-pill'),
  bossEnemyHpNum: $('#boss-enemy-hp-num'),
  bossEnemyHpFill: $('#boss-enemy-hp-fill'),
  bossPhasePill: $('#boss-phase-pill'),
  fighterPlayer: $('#fighter-player'),
  fighterBoss: $('#fighter-boss'),
  bossPlayerPortrait: $('#boss-player-portrait'),
  bossEnemyPortrait: $('#boss-enemy-portrait'),
  bossCalloutBurst: $('#boss-callout-burst'),
  bossAttackBadge: $('#boss-attack-badge'),
  bossAttackName: $('#boss-attack-name'),
  bossAttackText: $('#boss-attack-text'),
  bossTauntLine: $('#boss-taunt-line'),
  bossMovesGrid: $('#boss-moves-grid'),

  board: $('#board'),

  news: $('#news'),
  newsPortrait: $('#news-portrait'),
  newsStamp: $('#news-stamp'),
  newsBark: $('#news-bark'),
  newsConsequence: $('#news-consequence'),
  newsCascade: $('#news-cascade'),
  moveHistoryDetails: $('#move-history-details'),
  moveHistorySummary: $('#move-history-summary'),
  moveHistoryList: $('#move-history-list'),
  jitCueBanner: $('#jit-cue-banner'),

  stackSpace: $('#stack-space'),
  clearSweepOverlay: $('#clear-sweep-overlay'),
  botPortrait: $('#bot-portrait'),
  botZonePill: $('#bot-zone-pill'),
  stackTokens: $('#stack-tokens'),
  stackThresh: $('#stack-thresh'),
  flaskTube: $('#flask-tube'),
  compactJawTop: $('#compact-jaw-top'),
  compactJawBot: $('#compact-jaw-bot'),
  flaskMarkSmart: $('#flask-mark-smart'),
  flaskMarkSmartK: $('#flask-mark-smart-k'),
  flaskLaserSmart: $('#flask-laser-smart'),
  flaskWrap: $('#flask-wrap'),
  mobileFlaskOpener: $('#mobile-flask-opener'),
  flaskMiniBars: $('#flask-mini-bars'),
  stackBlocksSheetWrap: $('#stack-blocks-sheet-wrap'),
  mobileStackSheetHead: $('#mobile-stack-sheet-head'),
  mobileStackSheetTitle: $('#mobile-stack-sheet-title'),
  mobileStackClose: $('#mobile-stack-close'),
  mobileClearSelect: $('#mobile-clear-select'),
  flaskGhost: $('#flask-ghost'),
  zoneSegSmart: $('#zone-seg-smart'),
  zoneSegRisk: $('#zone-seg-risk'),
  zoneSegDumb: $('#zone-seg-dumb'),
  stackZoneFill: $('#stack-zone-fill'),
  stackZonePreview: $('#stack-zone-preview'),
  stackBlocks: $('#stack-blocks'),
  stackClearPreview: $('#stack-clear-preview'),
  stackClearTitle: $('#stack-clear-title'),
  stackClearDetail: $('#stack-clear-detail'),

  shelfSpace: $('#shelf-space'),
  shelfSub: $('#shelf-sub'),
  reviewScanner: $('#review-scanner'),
  mobileShelfToggle: $('#mobile-shelf-toggle'),
  shelfCollapsible: $('#shelf-collapsible'),
  shelfPrepBadge: $('#shelf-prep-badge'),
  shelfDebtBadge: $('#shelf-debt-badge'),
  shelfTrack: $('#shelf-track'),
  shelfItems: $('#shelf-items'),
  shelfChipsBar: $('#shelf-chips-bar'),
  shelfChipsTitle: $('#shelf-chips-title'),
  shelfChips: $('#shelf-chips'),

  objects: $('#objects'),
  handHeading: $('#hand-heading'),
  handQueuePill: $('#hand-queue-pill'),
  dilemmaBanner: $('#dilemma-banner'),
  deckHint: $('#deck-hint'),
  handSkillIntro: $('#hand-skill-intro'),
  handCards: $('#hand-cards'),
  moreActionsWrap: $('#more-actions-wrap'),
  moreToggleBtn: $('#more-toggle-btn'),
  moreToggleLabel: $('#more-toggle-label'),
  moreToggleCaret: $('#more-toggle-caret'),
  moreDrawer: $('#more-drawer'),
  retroSkipBar: $('#retro-skip-bar'),
  retroSalvageBar: $('#retro-salvage-bar'),
  denisHackPocket: $('#denis-hack-pocket'),
  phaseTree: $('#phase-tree'),
  boundaryControls: $('#boundary-controls'),
  mobilePhaseClose: $('#mobile-phase-close'),
  mobilePhaseTrigger: $('#mobile-phase-trigger'),
  inspectorAnchor: $('#inspector-anchor'),
  inspectorRest: $('#inspector-rest'),
  inspRestKeys: $('#insp-rest-keys'),
  cardInfo: $('#card-info'),
  mobileConfirmDock: $('#mobile-confirm-dock'),
  mcdIdle: $('#mcd-idle'),
  mcdActive: $('#mcd-active'),
  mcdCmd: $('#mcd-cmd'),
  mcdForecast: $('#mcd-forecast'),
  mcdDesc: $('#mcd-desc'),
  mobileConfirmPlay: $('#mobile-confirm-play'),
  mobileConfirmCancel: $('#mobile-confirm-cancel'),
  mobileConfirmInfo: $('#mobile-confirm-info'),
  mobileSheetBackdrop: $('#mobile-sheet-backdrop'),
  modalBackdrop: $('#modal-backdrop'),
  mobileToast: $('#mobile-toast'),
  mobileStickyBar: $('#mobile-sticky-bar'),
  duelBanner: $('#duel-challenge-banner'),
  bossControlsTitle: $('#boss-controls-title'),
  tickSmart: $('.tick-100'),

  comicOverlay: $('#comic-overlay'),
  comicDay: $('#comic-day'),
  comicTitle: $('#comic-title'),
  comicCounter: $('#comic-counter'),
  comicPanels: $('#comic-panels'),
  comicPrev: $('#comic-prev'),
  comicNext: $('#comic-next'),
  comicSkip: $('#comic-skip'),
  comicLocaleBtn: $('#comic-locale-btn'),

  reviewChoiceModal: $('#review-choice-modal'),
  reviewLocaleBtn: $('#review-locale-btn'),
  reviewChoicePortrait: $('#review-choice-portrait'),
  reviewVectorPill: $('#review-vector-pill'),
  reviewChoiceTitle: $('#review-choice-title'),
  reviewChoiceText: $('#review-choice-text'),
  reviewChoiceActions: $('#review-choice-actions'),
  reviewHelpSummary: $('#review-choice-help summary'),
  reviewHelpBody: $('#review-choice-help-body'),
  glossaryChoiceModal: $('#glossary-choice-modal'),
  glossaryLocaleBtn: $('#glossary-locale-btn'),
  glossaryChoicePortrait: $('#glossary-choice-portrait'),
  glossaryChoiceTitle: $('#glossary-choice-title'),
  glossaryChoiceText: $('#glossary-choice-text'),
  glossaryImpact: $('#glossary-impact'),
  glossaryChoiceActions: $('#glossary-choice-actions'),
  glossaryChoiceHelpBody: $('#glossary-choice-help-body'),
  wayfinderChoiceModal: $('#wayfinder-choice-modal'),
  wayfinderLocaleBtn: $('#wayfinder-locale-btn'),
  wayfinderChoicePortrait: $('#wayfinder-choice-portrait'),
  wayfinderChoiceDest: $('#wayfinder-choice-dest'),
  wayfinderChoiceTitle: $('#wayfinder-choice-title'),
  wayfinderChoiceText: $('#wayfinder-choice-text'),
  wayfinderChoiceActions: $('#wayfinder-choice-actions'),

  overtimeModal: $('#overtime-modal'),
  overtimeLocaleBtn: $('#overtime-locale-btn'),
  overtimePortrait: $('#overtime-portrait'),
  overtimeSeal: $('#overtime-seal'),
  overtimeTitle: $('#overtime-title'),
  overtimeDesc: $('#overtime-desc'),
  overtimeLockedNote: $('#overtime-locked-note'),
  overtimePreview: $('#overtime-preview'),
  overtimeTally: $('#overtime-tally'),
  overtimeFinishBtn: $('#overtime-finish-btn'),
  overtimeEnterBtn: $('#overtime-enter-btn'),

  end: $('#end'),
  endLocaleBtn: $('#end-locale-btn'),
  endBodyScroll: $('#end-body-scroll'),
  endPortrait: $('#end-portrait'),
  endSeal: $('#end-seal'),
  endTitle: $('#end-title'),
  endArchetype: $('#end-archetype'),
  endRankStamp: $('#end-rank-stamp'),
  endHeadMetrics: $('#end-head-metrics'),
  endCause: $('#end-cause'),
  endDuelVerdict: $('#end-duel-verdict'),
  endTrophiesBox: $('#end-trophies-box'),
  endFacts: $('#end-facts'),
  endTeamFates: $('#end-team-fates'),
  bossCertBox: $('#boss-cert-box'),
  tally: $('#tally'),
  endViralBar: $('#end-viral-bar'),
  endSharePngBtn: $('#end-share-png-btn'),
  endDuelBtn: $('#end-duel-btn'),
  endScrollHint: $('#end-scroll-hint'),
  dailyShareBox: $('#daily-share-box'),
  dailyEndStreak: $('#daily-end-streak'),
  dailySharePreview: $('#daily-share-preview'),
  dailyShareCopyBtn: $('#daily-share-copy-btn'),
  tomorrowPlanBox: $('#tomorrow-plan-box'),
  endDebrief: $('#end-debrief'),
  endBossBtn: $('#end-boss-btn'),
  endDailyBtn: $('#end-daily-btn'),
  endArchiveBtn: $('#end-archive-btn'),
  endFreeRunBtn: $('#end-free-run-btn'),
  endCodexBtn: $('#end-codex-btn'),
  endSameSeedBtn: $('#end-same-seed-btn'),
  watchEpilogueBtn: $('#watch-epilogue-btn'),
  retryLevelBtn: $('#retry-level'),
  endResumeCampaignBtn: $('#end-resume-campaign'),
  restartBtn: $('#restart'),

  menu: $('#menu'),
  menuClose: $('#menu-close'),
  toggleHideBadges: $('#toggle-hide-badges'),
  toggleHideBadgesModeNote: $('#toggle-hide-badges-mode-note'),
  soundBtn: $('#sound'),
  musicBtn: $('#music'),
  muteBtn: $('#mute-btn'),
  comicMuteBtn: $('#comic-mute-btn'),
  tourMuteBtn: $('#tour-mute-btn'),
  musicVolSlider: $('#music-vol'),
  musicVolVal: $('#music-vol-val'),
  sfxVolSlider: $('#sfx-vol'),
  sfxVolVal: $('#sfx-vol-val'),
  audioToast: $('#audio-toast'),
  menuLocaleBtn: $('#menu-locale-btn'),
  resumeBtn: $('#resume'),
  menuTrophiesBtn: $('#menu-trophies'),
  menuGuideBtn: $('#menu-guide'),
  trophiesModal: $('#trophies-modal'),
  trophiesLocaleBtn: $('#trophies-locale-btn'),
  trophiesClose: $('#trophies-close'),
  trophiesRewardsBar: $('#trophies-rewards-bar'),
  trophiesGrid: $('#trophies-grid'),
  menuModesBtn: $('#menu-modes'),
  menuLevelsBtn: $('#menu-levels'),
  menuCodexBtn: $('#menu-codex'),
  menuComicsBtn: $('#menu-comics'),
  resetBtn: $('#reset'),
  menuResetAllBtn: $('#menu-reset-all'),

  modesModal: $('#modes-modal'),
  modesTrophiesBtn: $('#modes-trophies-btn'),
  modesLocaleBtn: $('#modes-locale-btn'),
  modesClose: $('#modes-close'),
  modesGrid: $('#modes-grid'),

  codexModal: $('#codex-modal'),
  codexProgress: $('#codex-progress'),
  codexClose: $('#codex-close'),
  codexDoneBtn: $('#codex-done-btn'),
  codexComicsBtn: $('#codex-comics-btn'),
  codexLocaleBtn: $('#codex-locale-btn'),
  codexTabs: $('#codex-tabs'),
  codexSearch: $('#codex-search'),
  codexCount: $('#codex-count'),
  codexScroll: $('#codex-scroll'),
  codexShowAll: $('#codex-show-all'),
  codexModeFootnote: $('#codex-mode-footnote'),
  codexGrid: $('#codex-grid'),

  comicsModal: $('#comics-modal'),
  comicsList: $('#comics-list'),
  comicsClose: $('#comics-close'),

  debriefModal: $('#debrief-modal'),
  debriefTitle: $('#debrief-title'),
  debriefBody: $('#debrief-body'),
  debriefClose: $('#debrief-close'),

  sceneModal: $('#scene-modal'),
  sceneKicker: $('#scene-kicker'),
  sceneTitle: $('#scene-title'),
  sceneBody: $('#scene-body'),
  sceneFootHint: $('#scene-foot-hint'),
  sceneOkBtn: $('#scene-ok-btn'),
  sceneCloseX: $('#scene-close-x'),
  sceneLocaleBtn: $('#scene-locale-btn'),

  confirmModal: $('#confirm-modal'),
  confirmTitle: $('#confirm-title'),
  confirmText: $('#confirm-text'),
  confirmYes: $('#confirm-yes'),
  confirmNo: $('#confirm-no'),

  sideModeBridgeModal: $('#side-mode-bridge-modal'),
  sideModeBridgeBadge: $('#side-mode-bridge-badge'),
  sideModeBridgeTitle: $('#side-mode-bridge-title'),
  sideModeBridgeLead: $('#side-mode-bridge-lead'),
  sideModeBridgeList: $('#side-mode-bridge-list'),
  sideModeBridgeClose: $('#side-mode-bridge-close'),
  sideModeBridgeGo: $('#side-mode-bridge-go'),

  levelsModal: $('#levels-modal'),
  levelsGrid: $('#levels-grid'),
  levelsClose: $('#levels-close'),
  resumeCampaignBtn: $('#resume-campaign-btn'),
  startCampaignBtn: $('#start-campaign-btn'),

  guide: $('#guide'),
  guideLocaleBtn: $('#guide-locale-btn'),
  guideHeaderClose: $('#guide-header-close'),
  guideClose: $('#guide-close'),
  guideCodexBtn: $('#guide-codex-btn'),
  guideTourBtn: $('#guide-tour-btn'),
  guideScrollHint: $('#guide-scroll-hint'),
  panelRules: $('#panel-rules'),
  guideTabQuick: $('#guide-tab-quick'),
  guideTabRef: $('#guide-tab-ref'),
  guidePanelQuick: $('#guide-panel-quick'),
  guidePanelRef: $('#guide-panel-ref'),
  guideRoutesGrid: $('#guide-routes-grid'),
  guideResHealthLi: $('#guide-res-health-li'),
  guideRefScoreSection: $('#guide-ref-score-section'),

  tourOverlay: $('#tour-overlay'),
  tourLocaleBtn: $('#tour-locale-btn'),
  tourSpotlight: $('#tour-spotlight'),
  tourCard: $('#tour-card'),
  tourPortrait: $('#tour-portrait'),
  tourCounter: $('#tour-counter'),
  tourTitle: $('#tour-title'),
  tourText: $('#tour-text'),
  tourSkip: $('#tour-skip'),
  tourPrev: $('#tour-prev'),
  tourNext: $('#tour-next'),
};

const query = new URLSearchParams(location.search);
const hasSeedParam = query.has('seed');
let campaignAutosaveBlocked = hasSeedParam;
const initialSeed = (Number(query.get('seed')) >>> 0) || 1;
const fastMode = query.has('fast');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Storage keys (v3 for Round 05 «Скилл-Гриль»)
const META_KEY = 'skill-grill-meta-v1';
const CAMPAIGN_SAVE_KEY = 'skill-grill-campaign-v3';
const CAMPAIGN_BACKUP_KEY = CAMPAIGN_SAVE_KEY + '-before-upgrade';
const RUN_SAVE_KEY = 'skill-grill-run-v1';
const DAILY_SAVE_KEY = 'skill-grill-daily-v1';
const ACTIVE_MODE_KEY = 'skill-grill-active-mode-v1';
const SEEN_STRIPS_KEY = 'skill-grill-seen-strips-v1';
const UNLOCKED_STRIPS_KEY = 'skill-grill-unlocked-strips-v1';
const TOUR_SEEN_KEY = 'skill_grill_tour_seen_v1';
const RUN_RECORD_KEY = 'skill-grill-run-record-v1';
const DAILY_HISTORY_KEY = 'skill-grill-daily-history-v1';
const LESSONS_KEY = 'skill-grill-viewed-lessons-v1';
const MASTERY_KEY = 'skill-grill-mastery-v1';
const REPLAY_KEY = 'skill-grill-replay-v1';
const CODEX_SEEN_KEY = 'skill-grill-codex-seen-v1';
const RESET_GEN_KEY = 'skill-grill-reset-gen-v1';

const PROGRESS_STORAGE_KEYS = new Set([
  META_KEY,
  CAMPAIGN_SAVE_KEY,
  RUN_SAVE_KEY,
  DAILY_SAVE_KEY,
  ACTIVE_MODE_KEY,
  SEEN_STRIPS_KEY,
  UNLOCKED_STRIPS_KEY,
  TOUR_SEEN_KEY,
  RUN_RECORD_KEY,
  DAILY_HISTORY_KEY,
  LESSONS_KEY,
  MASTERY_KEY,
  CODEX_SEEN_KEY,
  REPLAY_KEY,
]);

function readResetGeneration() {
  try {
    const raw = localStorage.getItem(RESET_GEN_KEY);
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

let localResetGeneration = readResetGeneration();

// Storage helpers with strict shape validation (F8) & cross-tab merge (F10, F18)
function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  if (PROGRESS_STORAGE_KEYS.has(key) && isResetGenerationStale()) return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    /* ignore quota errors */
    return false;
  }
}

function loadPlainObject(key) {
  const val = loadJson(key, null);
  return isPlainObject(val) ? val : {};
}

function loadStringArray(key, fallback = []) {
  const val = loadJson(key, null);
  if (!Array.isArray(val)) return fallback.slice();
  return val.filter((x) => typeof x === 'string' && x.length > 0);
}

function sanitizeNumberArray(val) {
  if (!Array.isArray(val)) return [];
  const out = [];
  for (const x of val) {
    const n = Number(x);
    if (Number.isInteger(n) && n > 0) out.push(n);
  }
  return out;
}

function sanitizeStringArray(val) {
  if (!Array.isArray(val)) return [];
  return val.filter((x) => typeof x === 'string' && x.length > 0);
}

function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadRunRecordFromStorage() {
  const raw = loadPlainObject(RUN_RECORD_KEY);
  const bestDays = Math.max(0, Number(raw.bestDays) || 0);
  const maxPossibleOt = Math.max(0, bestDays - 5);
  const rawBestOt = Math.max(0, Number(raw.bestOvertime) || 0);
  return {
    bestDays,
    bestOvertime: Math.min(rawBestOt, maxPossibleOt),
    bestSeed: Math.max(0, Number(raw.bestSeed) || 0),
    runsFinished: Math.max(0, Number(raw.runsFinished) || 0),
  };
}

function loadDailyHistoryFromStorage() {
  const raw = loadPlainObject(DAILY_HISTORY_KEY);
  return recomputeDailyStats(raw.playedDates, getTodayDateStr());
}

function refreshDailyStreakForToday() {
  const fresh = recomputeDailyStats(dailyHistory.playedDates, getTodayDateStr());
  Object.assign(dailyHistory, fresh);
  return dailyHistory;
}

const VALID_SIDE_BRIDGE_MODES = ['run', 'daily', 'boss'];

function sanitizeSideModeBridge(raw) {
  if (raw === true) return VALID_SIDE_BRIDGE_MODES.slice();
  if (Array.isArray(raw)) {
    const out = [];
    for (const item of raw) {
      if (VALID_SIDE_BRIDGE_MODES.includes(item) && !out.includes(item)) out.push(item);
    }
    return out;
  }
  if (raw && typeof raw === 'object') {
    return VALID_SIDE_BRIDGE_MODES.filter((m) => Boolean(raw[m]));
  }
  return [];
}

function loadMetaFromStorage() {
  const raw = loadPlainObject(META_KEY);
  return {
    campaignRunCount: Math.max(0, Number(raw.campaignRunCount) || 0),
    recentScenarios: sanitizeStringArray(raw.recentScenarios).slice(-18),
    hideBadgesFromAct1: Boolean(raw.hideBadgesFromAct1),
    clearedStages: sanitizeNumberArray(raw.clearedStages),
    seenCues: sanitizeStringArray(raw.seenCues),
    seenSideModeBridge: sanitizeSideModeBridge(raw.seenSideModeBridge),
    bossUnlocked: Boolean(raw.bossUnlocked),
    bossDefeated: Boolean(raw.bossDefeated),
    trophies: migrateTrophyIds(sanitizeStringArray(raw.trophies)),
    unseenTrophies: migrateTrophyIds(sanitizeStringArray(raw.unseenTrophies)),
    goldenBot: Boolean(raw.goldenBot),
    selectedPersona: typeof raw.selectedPersona === 'string' ? raw.selectedPersona : 'default',
    lastCampaignSummary: raw.lastCampaignSummary && typeof raw.lastCampaignSummary === 'object' ? raw.lastCampaignSummary : null,
  };
}

const runRecord = loadRunRecordFromStorage();
const dailyHistory = loadDailyHistoryFromStorage();

function loadCodexSeenFromStorage() {
  const raw = loadStringArray(CODEX_SEEN_KEY, DEFAULT_CODEX_SEEN);
  const clean = sanitizeCodexSeen(raw);
  if (raw.length !== clean.length) {
    saveJson(CODEX_SEEN_KEY, clean);
  }
  return clean;
}

function loadViewedLessons() {
  return loadStringArray(LESSONS_KEY).filter(id => Object.hasOwn(lessons, id));
}

const viewedLessons = new Set(loadViewedLessons());

function markLessonViewed(id) {
  if (viewedLessons.has(id) || staleSession || isResetGenerationStale()) return;
  for (const other of loadViewedLessons()) viewedLessons.add(other);
  viewedLessons.add(id);
  saveJson(LESSONS_KEY, [...viewedLessons]);
}

let mastery = mergeMastery(localResetGeneration, loadJson(MASTERY_KEY, null));
function recordMastery(S) {
  if (!isMainCampaignState(S)) return;
  const credits = confirmations(S.runLog);
  if (!credits.length) return;
  const skills = {};
  for (const { id, stage, solo } of credits) skills[id] = { applied: [stage], solo: solo ? [stage] : [] };
  mastery = mergeMastery(localResetGeneration, mastery, loadJson(MASTERY_KEY, null), { generation: localResetGeneration, skills });
  saveJson(MASTERY_KEY, mastery);
}

const codexSeen = new Set(loadCodexSeenFromStorage());
let codexActiveCategory = 'all';

function recordDailyOutcome(daily, won, repoHealth) {
  if (!daily || !daily.active || !daily.dateStr) return;
  if (isResetGenerationStale()) return;
  const todayIso = getTodayDateStr();
  // Read-merge-write so concurrent tabs never erase each other's wins (F10 + F18)
  const fresh = loadDailyHistoryFromStorage();
  const mergedDates = { ...dailyHistory.playedDates, ...fresh.playedDates };
  const next = applyDailyOutcome(mergedDates, {
    dateStr: daily.dateStr,
    todayIso,
    won,
    moveStrip: daily.moveStrip,
    peakContextK: daily.peakContextK,
    tornadoCount: daily.tornadoCount,
    repoHealth,
  });
  Object.assign(dailyHistory, next);
  saveJson(DAILY_HISTORY_KEY, next);
}

function markCodexSeen(ids) {
  if (isResetGenerationStale()) return;
  const cleanIncoming = sanitizeCodexSeen(ids);
  let changed = false;
  for (const id of cleanIncoming) {
    if (!codexSeen.has(id)) {
      codexSeen.add(id);
      changed = true;
    }
  }
  if (changed) {
    const fresh = sanitizeCodexSeen(loadStringArray(CODEX_SEEN_KEY, DEFAULT_CODEX_SEEN));
    for (const id of fresh) codexSeen.add(id);
    saveJson(CODEX_SEEN_KEY, [...codexSeen]);
  }
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback below */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

function selectElementText(el) {
  if (!el || !window.getSelection) return;
  try {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  } catch { /* ignore */ }
}

function updateRunRecord(run, won, { countRunFinish = won, minDays = 0 } = {}) {
  if (!run || !run.active) return;
  if (isResetGenerationStale()) return;
  const fresh = loadRunRecordFromStorage();
  const completed = Math.max((run.completedNodes || []).length, Number(minDays) || 0);
  const otCleared = typeof run.overtimeCleared === 'number' && Number.isFinite(run.overtimeCleared)
    ? Math.max(0, Math.floor(run.overtimeCleared))
    : Math.max(0, completed - 5);
  const merged = {
    bestDays: Math.max(runRecord.bestDays, fresh.bestDays),
    bestOvertime: Math.max(runRecord.bestOvertime, fresh.bestOvertime),
    bestSeed: fresh.bestDays > runRecord.bestDays ? fresh.bestSeed : runRecord.bestSeed,
    runsFinished: Math.max(runRecord.runsFinished, fresh.runsFinished),
  };
  let changed = false;
  if (completed > merged.bestDays || (completed === merged.bestDays && otCleared > merged.bestOvertime)) {
    merged.bestDays = completed;
    merged.bestOvertime = otCleared;
    merged.bestSeed = run.seed;
    changed = true;
  }
  if (countRunFinish) {
    merged.runsFinished += 1;
    changed = true;
  }
  Object.assign(runRecord, merged);
  if (changed) saveJson(RUN_RECORD_KEY, merged);
}

const meta = loadMetaFromStorage();
const clearedStages = new Set(meta.clearedStages);
const seenCues = new Set(meta.seenCues);
const seenSideModeBridge = new Set(meta.seenSideModeBridge);
let activeSideModeBridgeMode = null;
let stage1FirstFileId = null;
let lastGuidePolicyId = null;
const seenStrips = new Set(loadStringArray(SEEN_STRIPS_KEY, []));
const unlockedStrips = new Set(['strip_act1_open', ...loadStringArray(UNLOCKED_STRIPS_KEY, ['strip_act1_open'])]);

function saveMeta(patch = {}) {
  if (isResetGenerationStale()) return;
  const fresh = loadMetaFromStorage();
  for (const n of fresh.clearedStages) clearedStages.add(n);
  const mergedSeenCues = new Set([
    ...(fresh.seenCues || []),
    ...(meta.seenCues || []),
    ...seenCues,
    ...(Array.isArray(patch.seenCues) ? patch.seenCues : []),
  ]);
  for (const c of mergedSeenCues) seenCues.add(c);
  const mergedBridge = new Set([
    ...sanitizeSideModeBridge(fresh.seenSideModeBridge),
    ...sanitizeSideModeBridge(meta.seenSideModeBridge),
    ...seenSideModeBridge,
    ...sanitizeSideModeBridge(patch.seenSideModeBridge),
  ]);
  for (const b of mergedBridge) seenSideModeBridge.add(b);
  const mergedTrophies = migrateTrophyIds([
    ...(fresh.trophies || []),
    ...(meta.trophies || []),
    ...(Array.isArray(patch.trophies) ? patch.trophies : []),
  ]);
  const nextUnseenTrophies = migrateTrophyIds(
    Array.isArray(patch.unseenTrophies)
      ? patch.unseenTrophies
      : [...(fresh.unseenTrophies || []), ...(meta.unseenTrophies || [])],
  );
  const next = {
    ...fresh,
    ...patch,
    trophies: [...mergedTrophies],
    unseenTrophies: nextUnseenTrophies,
    seenCues: [...mergedSeenCues],
    seenSideModeBridge: [...mergedBridge],
    campaignRunCount: Math.max(fresh.campaignRunCount, Number(patch.campaignRunCount ?? meta.campaignRunCount) || 0),
    bossUnlocked: Boolean(fresh.bossUnlocked || meta.bossUnlocked || patch.bossUnlocked),
    bossDefeated: Boolean(fresh.bossDefeated || meta.bossDefeated || patch.bossDefeated),
    clearedStages: [...clearedStages].sort((a, b) => a - b),
    recentScenarios: Array.isArray(patch.recentScenarios) ? patch.recentScenarios : fresh.recentScenarios,
  };
  Object.assign(meta, next);
  saveJson(META_KEY, meta);
}

let activeDuelChallenge = null;
let previewPersonaId = null;
let mobileShelfExpanded = false;
let pendingRetroReplaceChoice = null;
let lastWasMobileViewport = window.innerWidth <= 780;
let mobileFocusedAction = null; // { type: 'card' | 'boundary' | 'denis' | 'retro', id: string }
let mobileCommitInFlight = false;
let moreDrawerOpen = false;
let deskScrollBeforeDrawer = null;
let lastMoreDrawerStageKey = '';
let activeMobileSheet = null; // null | 'boundaries' | 'stack' | 'retro'
let mobileSheetReturnFocus = null;
let mobileSheetReturnSelector = null;
const mobileSheetInertEls = new Map();

function getReturnFocusSelector(el) {
  if (!(el instanceof HTMLElement)) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const gaAct = el.dataset && el.dataset.gaAction;
  if (gaAct) return `.playing-card[data-ga-action="${CSS.escape(gaAct)}"]`;
  return null;
}

function isMobileM2Viewport() {
  return window.innerWidth <= 780;
}

// Keep the card interaction independent of the portrait-only sheet layout.
function usesCardConfirmation() {
  return isMobileM2Viewport() || (ui.stage.dataset.focusedTable === '1' && isTouchPrimary());
}

function isMobileLandscapeViewport() {
  return window.innerWidth > 780 && window.innerWidth <= 960 && window.innerHeight <= 460;
}

function getActiveMobileSheetEl() {
  if (!activeMobileSheet || !isMobileM2Viewport()) return null;
  if (activeMobileSheet === 'boundaries') return ui.phaseTray;
  if (activeMobileSheet === 'stack') return ui.stackBlocksSheetWrap;
  if (activeMobileSheet === 'retro') return ui.retroSalvageBar;
  return null;
}

function clearMobileSheetInert() {
  for (const [el, prevAriaHidden] of mobileSheetInertEls.entries()) {
    el.inert = false;
    if (prevAriaHidden === null) {
      el.removeAttribute('aria-hidden');
    } else {
      el.setAttribute('aria-hidden', prevAriaHidden);
    }
  }
  mobileSheetInertEls.clear();
  for (const sheet of [ui.phaseTray, ui.stackBlocksSheetWrap, ui.retroSalvageBar]) {
    if (!sheet) continue;
    sheet.removeAttribute('role');
    sheet.removeAttribute('aria-modal');
    sheet.removeAttribute('aria-labelledby');
    sheet.removeAttribute('aria-label');
  }
}

function syncMobileSheetInert({ focusSheet = false } = {}) {
  const activeDialog = getActiveDialogEl();
  const sheetEl = activeDialog ? null : getActiveMobileSheetEl();
  clearMobileSheetInert();
  if (!sheetEl || !ui.stage) return;

  sheetEl.setAttribute('role', 'dialog');
  sheetEl.setAttribute('aria-modal', 'true');
  if (activeMobileSheet === 'boundaries') {
    if ($('#phase-heading')) sheetEl.setAttribute('aria-labelledby', 'phase-heading');
    else sheetEl.setAttribute('aria-label', t('phaseHeading'));
  } else if (activeMobileSheet === 'stack') {
    if (ui.mobileStackSheetTitle) sheetEl.setAttribute('aria-labelledby', 'mobile-stack-sheet-title');
    else sheetEl.setAttribute('aria-label', t('stackTitle'));
  } else if (activeMobileSheet === 'retro') {
    if ($('#rsb-sheet-title')) {
      sheetEl.setAttribute('aria-labelledby', 'rsb-sheet-title');
    } else {
      const view = kernel.S ? getViewModel(kernel.S, currentLocale) : null;
      const cur = (view && view.synergies) ? view.synergies.length : 4;
      const max = (view && view.maxRetroSlots) || 4;
      sheetEl.setAttribute('aria-label', t('mobileRetroSheetTitle', { cur, max }));
    }
  }

  const keepRoots = [sheetEl, ui.cardInfo, ui.localeBtn].filter(Boolean);
  const keepAncestors = new Set();
  for (const root of keepRoots) {
    let cur = root;
    while (cur && cur !== ui.stage) {
      keepAncestors.add(cur);
      cur = cur.parentElement;
    }
  }
  const visitedParents = new Set();
  for (const root of keepRoots) {
    let cur = root;
    while (cur && cur !== ui.stage) {
      const parent = cur.parentElement;
      if (parent && !visitedParents.has(parent)) {
        visitedParents.add(parent);
        for (const child of parent.children) {
          if (keepAncestors.has(child)) continue;
          if (child.hidden || child.inert) continue;
          if (child === ui.mobileSheetBackdrop || child === ui.modalBackdrop) continue;
          if (child.tagName === 'CANVAS' || child.classList.contains('shift-lamp-beam')) continue;
          mobileSheetInertEls.set(child, child.getAttribute('aria-hidden'));
          child.inert = true;
          child.setAttribute('aria-hidden', 'true');
        }
      }
      cur = parent;
    }
  }

  const activeEl = document.activeElement;
  const focusInsideAllowed = Boolean(
    activeEl
    && (sheetEl.contains(activeEl) || (ui.cardInfo && ui.cardInfo.contains(activeEl)) || activeEl === ui.localeBtn),
  );
  if (focusSheet || !focusInsideAllowed) {
    const focusables = getFocusableIn(sheetEl);
    if (focusables.length > 0) {
      focusables[0].focus({ preventScroll: true });
    }
  }
}

function openMobileSheet(mode) {
  if (!isMobileM2Viewport()) return;
  if (!mode) {
    closeMobileSheet();
    return;
  }
  if (!activeMobileSheet && document.activeElement instanceof HTMLElement) {
    mobileSheetReturnFocus = document.activeElement;
    mobileSheetReturnSelector = getReturnFocusSelector(document.activeElement);
  }
  activeMobileSheet = mode;
  ui.stage.dataset.mobileSheet = mode;
  if (ui.mobileSheetBackdrop) ui.mobileSheetBackdrop.hidden = false;
  if (ui.mobilePhaseTrigger) ui.mobilePhaseTrigger.setAttribute('aria-expanded', String(mode === 'boundaries'));
  if (ui.mobileFlaskOpener) ui.mobileFlaskOpener.setAttribute('aria-expanded', String(mode === 'stack'));
  const retroTrig = $('#mobile-retro-sheet-trigger');
  if (retroTrig) retroTrig.setAttribute('aria-expanded', String(mode === 'retro'));
  if (ui.mobilePhaseClose) ui.mobilePhaseClose.hidden = mode !== 'boundaries';
  if (ui.mobileStackSheetHead) ui.mobileStackSheetHead.hidden = mode !== 'stack';
  if (mode === 'stack' && ui.mobileStackSheetTitle && kernel.S) {
    const view = getViewModel(kernel.S, currentLocale);
    ui.mobileStackSheetTitle.textContent = `${t('stackTitle')} (${view.resources.tokensLabel})`;
  }
  syncMobileSheetInert({ focusSheet: true });
}

function closeMobileSheet({ clearRetro = true, restoreFocus = true } = {}) {
  const prev = activeMobileSheet;
  if (!prev) return;
  if (prev === 'retro' && clearRetro && pendingRetroReplaceChoice) {
    pendingRetroReplaceChoice = null;
  }
  activeMobileSheet = null;
  delete ui.stage.dataset.mobileSheet;
  if (ui.mobileSheetBackdrop) ui.mobileSheetBackdrop.hidden = true;
  if (ui.mobilePhaseTrigger) ui.mobilePhaseTrigger.setAttribute('aria-expanded', 'false');
  if (ui.mobileFlaskOpener) ui.mobileFlaskOpener.setAttribute('aria-expanded', 'false');
  const retroTrig = $('#mobile-retro-sheet-trigger');
  if (retroTrig) retroTrig.setAttribute('aria-expanded', 'false');
  if (ui.mobilePhaseClose) ui.mobilePhaseClose.hidden = true;
  if (ui.mobileStackSheetHead) ui.mobileStackSheetHead.hidden = true;
  clearMobileSheetInert();
  const savedEl = mobileSheetReturnFocus;
  const savedSel = mobileSheetReturnSelector;
  mobileSheetReturnFocus = null;
  mobileSheetReturnSelector = null;
  if (restoreFocus && !getActiveDialogEl()) {
    const isFocusableCandidate = (el) => Boolean(
      el
      && el.isConnected
      && !el.disabled
      && !el.closest('[hidden]')
      && !el.closest('[inert]'),
    );
    let returnTarget = isFocusableCandidate(savedEl)
      ? savedEl
      : (savedSel ? document.querySelector(savedSel) : null);
    if (!isFocusableCandidate(returnTarget) && prev === 'retro') {
      returnTarget = document.getElementById('mobile-retro-sheet-trigger');
    }
    if (isFocusableCandidate(returnTarget)) {
      returnTarget.focus({ preventScroll: true });
    }
  }
}

function syncMobileFocusVisuals() {
  const focusId = mobileFocusedAction ? mobileFocusedAction.id : '';
  const focusType = mobileFocusedAction ? mobileFocusedAction.type : '';
  if (ui.handCards) {
    ui.handCards.querySelectorAll('.playing-card').forEach((cardEl) => {
      const active = Boolean((focusType === 'card' || focusType === 'boundary' || focusType === 'retro') && cardEl.dataset.gaAction === focusId);
      cardEl.classList.toggle('is-mobile-focused', active);
    });
  }
  if (ui.moreDrawer) {
    ui.moreDrawer.querySelectorAll('.more-item-btn').forEach((itemEl) => {
      const active = Boolean((focusType === 'card' || focusType === 'boundary') && itemEl.dataset.gaAction === focusId);
      itemEl.classList.toggle('is-mobile-focused', active);
    });
  }
  if (ui.mobileClearSelect) {
    ui.mobileClearSelect.classList.toggle('is-selected', Boolean(focusType === 'boundary' && focusId === 'clear'));
  }
  if (ui.denisHackPocket) {
    const dBtn = ui.denisHackPocket.querySelector('.denis-hack-btn');
    if (dBtn) dBtn.classList.toggle('is-mobile-focused', Boolean(focusType === 'denis' && focusId === 'denis_hack'));
  }
}

const SCENARIO_POOL_BY_ID = new Map(SCENARIO_POOL.map((sc) => [sc.id, sc]));

function normalizeLegacyScenarioIntro(intro, scenarioId) {
  if (!intro || typeof intro !== 'object' || Array.isArray(intro) || !scenarioId) return intro;
  const sc = SCENARIO_POOL_BY_ID.get(scenarioId);
  if (!sc || !sc.speaker) return intro;
  if (intro.speaker === 'matt' || intro.speaker === 'bot') {
    return {
      ...intro,
      speaker: sc.speaker,
      emotion: sc.emotion || intro.emotion || 'pitch',
    };
  }
  return intro;
}

function normalizeLegacyMissionObject(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return m;
  if (m.intro && typeof m.intro === 'object' && m.scenarioId) {
    const normalized = normalizeLegacyScenarioIntro(m.intro, m.scenarioId);
    if (normalized !== m.intro) {
      m.intro = normalized;
    }
  }
  return m;
}

function normalizeLegacySavedStatePortraits(st) {
  if (!st || typeof st !== 'object' || Array.isArray(st)) return st;
  normalizeLegacyMissionObject(st.mission);
  if (Array.isArray(st.future)) {
    for (const fm of st.future) normalizeLegacyMissionObject(fm);
  }
  if (st.run && typeof st.run === 'object' && Array.isArray(st.run.choices)) {
    for (const choice of st.run.choices) {
      if (!choice || typeof choice !== 'object') continue;
      normalizeLegacyMissionObject(choice.mission);
      const sid = choice.scenarioId || (choice.mission && choice.mission.scenarioId);
      if (sid && (choice.speaker === 'matt' || choice.speaker === 'bot')) {
        const sc = SCENARIO_POOL_BY_ID.get(sid);
        if (sc && sc.speaker) {
          choice.speaker = sc.speaker;
          choice.emotion = sc.emotion || choice.emotion || 'pitch';
        }
      }
    }
  }
  return st;
}

function getRetroClearLabel(mission) {
  const retroCount = (mission && Array.isArray(mission.retroChoices)) ? mission.retroChoices.length : 0;
  if (!mission || mission.retroCleared || retroCount === 0) {
    return t('retroClearSkip');
  }
  return retroCount === 1 ? t('retroClearToLogSingle') : t('retroClearToLog', { n: retroCount });
}

function resolveMobileFocusInfo(view) {
  if (!mobileFocusedAction || !view) return null;
  const { type, id } = mobileFocusedAction;
  const { mission, actions } = view;
  if (type === 'boundary') {
    const b = (actions.boundaries || []).find((x) => x.id === id)
      || (actions.focused || []).find((x) => x.id === id)
      || (actions.moreBoundaries || []).find((x) => x.id === id);
    if (!b || b.affordable === false || b.unaffordable) return null;
    if (mission.retroWindow && id === 'clear') {
      const retroLabel = getRetroClearLabel(mission);
      const isSkip = Boolean(mission.retroCleared || !(mission.retroChoices && mission.retroChoices.length));
      return {
        id: 'clear',
        cmd: b.cmd || '/clear',
        desc: isSkip ? t('notice_retro_skip') : t('notice_retro_clear_to_log'),
        forecast: { zone: isSkip ? 'dumb' : 'risk', text: retroLabel },
        hasInfo: Boolean(dict.learn_clear_when),
      };
    }
    return {
      id: b.id,
      cmd: b.cmd || `/${b.id}`,
      desc: (view.policy && view.policy.focusedTable && b.focusLabel) ? b.focusLabel : (b.label || t(`act_${b.id}_ru`)),
      forecast: buildActionForecast(b.id) || (id === 'clear' ? { zone: 'smart', text: t('mobileClearForecast') } : null),
      hasInfo: Boolean(dict[`learn_${normalizeSkillId(b.id)}_when`]),
    };
  }
  if (type === 'denis' && id === 'denis_hack') {
    const hack = !mission.retroWindow ? view.denisHack : null;
    if (!hack) return null;
    return {
      id: 'denis_hack',
      cmd: hack.cmd,
      desc: `${hack.title} · ${hack.costText}`,
      forecast: buildActionForecast('denis_hack'),
      hasInfo: true,
    };
  }
  if (type === 'retro' && mission.retroWindow) {
    const retroList = (actions.retro || []).filter((a) => !a.id.startsWith('retro-salvage-') && a.id !== 'retro_skip');
    const act = retroList.find((a) => a.id === id);
    if (!act || act.unaffordable) return null;
    let cmd = act.cmd;
    let desc = act.label || '';
    const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
    if (act.id === 'retro-a' || act.id === 'retro-b' || act.id === 'retro-c') {
      const cIdx = act.id === 'retro-c' ? 2 : (act.id === 'retro-b' ? 1 : 0);
      const chip = (mission.retroChoices || [])[cIdx];
      if (chip) {
        if (isCampaignRetro) {
          cmd = chip.envFile ? `${chip.envFile} · ${chip.name}` : `/retro · ${chip.name}`;
          desc = view.project && mission.scenarioId === 'wh-flaky-bug' ? chip.principle + ' ' + chip.effect : chip.effect || '';
          return {
            id: act.id,
            cmd,
            desc,
            forecast: null,
            hasInfo: true,
          };
        }
        cmd = `/retro · ${chip.name}`;
        const rawEffect = chip.effect || '';
        const isCursed = chip.rarity === 'cursed' || Boolean(chip.cursed);
        const splitMatch = isCursed
          ? (
            rawEffect.match(/^(.+?),\s+(but|но)\s+(.+)$/i)
            || rawEffect.match(/^(.+?)[，,]\s*(但是?|不过)\s*(.+)$/)
            || rawEffect.match(/^(.+?)(?:,\s+|\s+and\s+)((?:builds|сборка)\s+.+)$/i)
          )
          : null;
        desc = splitMatch ? `⚠ ${splitMatch[splitMatch.length - 1]} · ${splitMatch[1]}` : rawEffect;
        return {
          id: act.id,
          cmd,
          desc,
          forecast: isCursed ? { zone: 'dumb', text: t('synergyCursedBadge') } : null,
          hasInfo: true,
        };
      }
    } else if (act.id === 'retro-log') {
      cmd = t('retroLogCmd');
      desc = t('retroLogEffect');
    }
    return {
      id: act.id,
      cmd,
      desc,
      forecast: null,
      hasInfo: Boolean(dict[`learn_${normalizeSkillId(act.id)}_when`]),
    };
  }
  if (type === 'card' && !mission.retroWindow) {
    const focusedPool = Array.isArray(actions.focused)
      ? [...actions.focused, ...(actions.moreSkills || []), ...(actions.moreBoundaries || [])]
      : ((Array.isArray(actions.skillSlots) && actions.skillSlots.length ? actions.skillSlots : actions.skills) || []);
    const act = focusedPool.find((a) => a && !a.empty && a.id === id);
    if (!act) return null;
    const baseId = act.baseId || (String(act.id).startsWith('wayfinder_pick_') ? 'wayfinder' : act.id);
    return {
      id: act.id,
      cmd: act.cmd,
      desc: (view.policy && view.policy.focusedTable && act.focusLabel) ? act.focusLabel : (act.label || t(`act_${baseId}_ru`)),
      forecast: buildActionForecast(act.id),
      hasInfo: Boolean(dict[`learn_${normalizeSkillId(baseId)}_when`]),
      unaffordable: Boolean(act.unaffordable),
    };
  }
  return null;
}

function renderMobileConfirmDock(view) {
  if (!ui.mobileConfirmDock) return;
  const isBoss = Boolean(view && view.boss && view.boss.active);
  const inRunMap = Boolean(view && view.run && view.run.active && view.run.phase === 'map');
  const showDock = Boolean(view && usesCardConfirmation() && (isMobileM2Viewport() || mobileFocusedAction)
    && !isBoss && !inRunMap && view.status === 'playing');
  ui.mobileConfirmDock.hidden = !showDock;
  ui.stage.classList.toggle('has-mobile-dock', showDock);
  if (!showDock) {
    ui.stage.style.removeProperty('--m2-dock-space');
    ui.mobileConfirmDock.classList.remove('is-active');
    syncMobileFocusVisuals();
    return;
  }
  ui.stage.style.setProperty('--m2-dock-space', '112px');

  const resolved = resolveMobileFocusInfo(view);
  if (!resolved) {
    mobileFocusedAction = null;
    ui.mobileConfirmDock.classList.remove('is-active');
    if (ui.mcdIdle) {
      ui.mcdIdle.hidden = false;
      ui.mcdIdle.textContent = moreDrawerOpen ? t('mobileMoreIdle') : t('mobileConfirmIdle');
      const prep = view.mission?.prepProgress;
      if (view.mission?.tutorial && prep && !view.mission.retroWindow) {
        const progress = document.createElement('strong');
        progress.textContent = t('shelfPrepBadge', prep);
        ui.mcdIdle.prepend(progress);
      }
    }
    if (ui.mcdActive) ui.mcdActive.hidden = true;
    syncMobileFocusVisuals();
    return;
  }

  ui.mobileConfirmDock.classList.add('is-active');
  ui.mobileConfirmDock.classList.toggle('show-clear-preview',Boolean(resolved.forecast?.clearSummary));
  if (ui.mcdIdle) ui.mcdIdle.hidden = true;
  if (ui.mcdActive) ui.mcdActive.hidden = false;
  if (ui.mcdCmd) ui.mcdCmd.textContent = resolved.cmd;
  if (ui.mcdForecast) {
    if (resolved.forecast && resolved.forecast.text) {
      ui.mcdForecast.hidden = false;
      ui.mcdForecast.textContent = resolved.forecast.text;
      ui.mcdForecast.className = `mcd-forecast is-${resolved.forecast.zone || 'smart'}`;
    } else {
      ui.mcdForecast.hidden = true;
      ui.mcdForecast.textContent = '';
    }
  }
  if (ui.mcdDesc) {
    ui.mcdDesc.textContent = resolved.id === 'clear' && resolved.forecast?.lossWarning
      ? resolved.forecast.lossWarning : (resolved.desc || '');
  }
  renderClearSummary(ui.mcdActive, ui.mcdForecast, ui.mcdDesc, resolved.forecast?.clearSummary);
  if (ui.mobileConfirmPlay) {
    ui.mobileConfirmPlay.textContent = resolved.unaffordable
      ? t('mobileConfirmNoHours')
      : t('mobileConfirmPlay', { cmd: resolved.cmd });
    ui.mobileConfirmPlay.disabled = mobileCommitInFlight || Boolean(resolved.unaffordable);
  }
  if (ui.mobileConfirmCancel) {
    const isFocused = Boolean(view.policy && view.policy.focusedTable);
    ui.mobileConfirmCancel.hidden = !isFocused;
    if (isFocused) ui.mobileConfirmCancel.textContent = t('mobileConfirmCancel');
  }
  if (ui.mobileConfirmInfo) {
    ui.mobileConfirmInfo.textContent = t('mobileConfirmInfo');
    ui.mobileConfirmInfo.hidden = !resolved.hasInfo;
    const isExpanded = Boolean(infoPinned && infoOwner === ui.mobileConfirmInfo && !ui.cardInfo.hidden);
    ui.mobileConfirmInfo.setAttribute('aria-expanded', String(isExpanded));
  }
  syncMobileFocusVisuals();
}

function focusMobileAction(type, id) {
  if (!kernel.S || !usesCardConfirmation()) return;
  hideCardInfo();
  mobileFocusedAction = { type, id };
  mobileCommitInFlight = false;
  soundEngine.playClick();
  showStackHoverPreview(id);
  renderMobileConfirmDock(getViewModel(kernel.S, currentLocale));
}

function commitMobileFocusedAction() {
  if (mobileCommitInFlight || !mobileFocusedAction || !kernel.S) return;
  const { type, id } = mobileFocusedAction;
  const view = getViewModel(kernel.S, currentLocale);
  const resolved = resolveMobileFocusInfo(view);
  if (!resolved) {
    mobileFocusedAction = null;
    renderMobileConfirmDock(view);
    return;
  }
  if (resolved.unaffordable) return;
  mobileCommitInFlight = true;
  if (ui.mobileConfirmPlay) ui.mobileConfirmPlay.disabled = true;
  mobileFocusedAction = null;
  hideCardInfo();
  if (type === 'retro') {
    const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
    const shelfFull = Boolean(!isCampaignRetro && view.mission.retroWindow && (view.synergies || []).length >= (view.maxRetroSlots || 4));
    selectRetroCard(id, shelfFull);
    mobileCommitInFlight = false;
    return;
  }
  stepAction(id);
  mobileCommitInFlight = false;
}

function pickLocaleCopy(table) {
  return table[currentLocale] || table[DEFAULT_LOCALE] || table.en;
}

function hasTrophy(id) {
  return Array.isArray(meta.trophies) && meta.trophies.includes(id);
}

function unlockTrophy(id) {
  if (!id || hasTrophy(id)) return false;
  const nextUnseen = [...new Set([...(meta.unseenTrophies || []), id])];
  const patch = { trophies: [id], unseenTrophies: nextUnseen };
  if (id === 'survived_vibecode') patch.goldenBot = true;
  saveMeta(patch);
  return true;
}

function isPersonaUnlocked(p) {
  if (!p || p.unlockedByDefault) return true;
  if (p.id === 'matt') return hasTrophy('zen_master') || meta.campaignRunCount > 0;
  if (p.id === 'lena') return hasTrophy('run_winner') || runRecord.runsFinished > 0;
  return p.unlockTrophy ? hasTrophy(p.unlockTrophy) : true;
}

function buildDuelUrl(view) {
  const base = `${location.origin}${location.pathname}`;
  return buildDuelChallengeUrl(view, base, { moves: (kernel.S && kernel.S.turn) || 0 });
}

function fitCanvasText(ctx, text, maxWidth, { weight = 700, maxSize = 24, minSize = 12, family = 'system-ui, sans-serif' } = {}) {
  const str = String(text || '');
  let size = maxSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(str).width <= maxWidth) break;
    size -= 1;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  if (ctx.measureText(str).width <= maxWidth) return str;
  const ellipsis = '…';
  let trimmed = str;
  while (trimmed.length > 1 && ctx.measureText(trimmed + ellipsis).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}${ellipsis}`;
}

function wrapCanvasText(ctx, text, maxWidth, maxLines = 2) {
  const str = String(text || '').trim();
  if (!str) return [''];
  if (ctx.measureText(str).width <= maxWidth) return [str];

  const words = str.split(/\s+/);
  const lines = [];
  let current = '';

  const pushTruncated = (line) => {
    let out = line;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    lines.push(`${out.trimEnd()}…`);
  };

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      if (lines.length === maxLines - 1) {
        pushTruncated(candidate);
        return lines;
      }
      lines.push(current);
      current = word;
    } else {
      // Single long unbroken token (e.g. emoji move strip)
      if (lines.length === maxLines - 1) {
        pushTruncated(word);
        return lines;
      }
      let chunk = '';
      let rest = word;
      for (const ch of Array.from(word)) {
        if (ctx.measureText(chunk + ch).width <= maxWidth) {
          chunk += ch;
        } else {
          break;
        }
      }
      if (!chunk) chunk = Array.from(word)[0] || '';
      lines.push(chunk);
      rest = word.slice(chunk.length);
      current = rest;
    }
  }
  if (current) {
    if (lines.length >= maxLines) {
      lines[maxLines - 1] = fitCanvasText(ctx, `${lines[maxLines - 1]} ${current}`, maxWidth);
    } else if (ctx.measureText(current).width > maxWidth) {
      pushTruncated(current);
    } else {
      lines.push(current);
    }
  }
  return lines.slice(0, maxLines);
}

async function generateAndShareResultPng(view) {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 440;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'failed';

  const pass = buildReleasePassData(view, currentLocale);
  const displayFont = '"Oswald", system-ui, sans-serif';
  const uiFont = '"Onest", system-ui, -apple-system, sans-serif';
  const monoFont = '"IBM Plex Mono", ui-monospace, monospace';

  // Hybrid F flat Bold Comic Release Pass card (strict 760x440)
  ctx.fillStyle = '#fffdf4';
  ctx.fillRect(0, 0, 760, 440);

  // Subtle flat comic halftone dot pattern
  ctx.fillStyle = 'rgba(36, 31, 58, 0.055)';
  for (let y = 104; y < 422; y += 16) {
    for (let x = 24; x < 738; x += 16) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Crisp outer ink frame
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 6;
  ctx.strokeRect(11, 11, 738, 418);

  // Flat header banner
  ctx.fillStyle = pass.headerColor || '#241f3a';
  ctx.fillRect(14, 14, 732, 70);
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(14, 84, 732, 4);

  ctx.fillStyle = '#ffe174';
  ctx.textAlign = 'left';
  const headerText = fitCanvasText(ctx, pass.header, 688, {
    weight: 700,
    maxSize: 30,
    minSize: 18,
    family: displayFont,
  });
  ctx.fillText(headerText, 36, 61);

  // Rank / KO flat stamp (right side, rank-aware Hybrid F palette)
  const rankKey = String(pass.stampValue || '').toUpperCase();
  const stampBg = pass.stampHighlight || rankKey === 'S' || rankKey === 'KO' || rankKey === 'K.O.'
    ? '#ffe174'
    : (rankKey === 'A' ? '#dff4ec' : (rankKey === 'B' ? '#fff5cc' : '#ffe5e7'));
  const stampAccent = (rankKey === 'C') ? '#a7353a' : (rankKey === 'A' ? '#20584d' : '#842950');

  ctx.save();
  ctx.translate(646, 178);
  ctx.rotate(-0.1);
  // Flat hard ink shadow
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(-58, -48, 124, 106);
  // Stamp body
  ctx.fillStyle = stampBg;
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 4;
  ctx.fillRect(-64, -54, 124, 106);
  ctx.strokeRect(-64, -54, 124, 106);
  ctx.strokeStyle = stampAccent;
  ctx.lineWidth = 2;
  ctx.strokeRect(-58, -48, 112, 94);
  ctx.fillStyle = stampAccent;
  ctx.textAlign = 'center';
  const stampMainText = fitCanvasText(ctx, pass.stampValue, 106, {
    weight: 700,
    maxSize: 48,
    minSize: 26,
    family: displayFont,
  });
  ctx.fillText(stampMainText, -2, 12);
  ctx.fillStyle = '#241f3a';
  const stampSub = fitCanvasText(ctx, pass.stampLabel, 106, {
    weight: 700,
    maxSize: 12,
    minSize: 9,
    family: uiFont,
  });
  ctx.fillText(stampSub, -2, 36);
  ctx.restore();

  // Headline & subtitle (clear of tilted stamp at x≈576)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#241f3a';
  const titleText = fitCanvasText(ctx, pass.title, 520, {
    weight: 700,
    maxSize: 28,
    minSize: 18,
    family: displayFont,
  });
  ctx.fillText(titleText, 36, 136);

  ctx.fillStyle = '#4b3d63';
  const subText = fitCanvasText(ctx, pass.subtitle, 520, {
    weight: 600,
    maxSize: 16,
    minSize: 12,
    family: uiFont,
  });
  ctx.fillText(subText, 36, 172);

  // Framed flat details card with hard comic shadow
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(41, 207, 516, 142);
  ctx.fillStyle = '#fff5cc';
  ctx.strokeStyle = '#241f3a';
  ctx.lineWidth = 3;
  ctx.fillRect(36, 202, 516, 142);
  ctx.strokeRect(36, 202, 516, 142);

  ctx.font = `600 14.5px ${uiFont}`;
  const lines1 = wrapCanvasText(ctx, pass.detailsLine1, 484, 2);
  const lines2 = wrapCanvasText(ctx, pass.detailsLine2, 484, 2);
  const lineH = 22;
  let cursorY = lines1.length + lines2.length <= 2 ? 250 : 234;

  ctx.fillStyle = '#241f3a';
  for (const ln of lines1) {
    ctx.fillText(ln, 52, cursorY);
    cursorY += lineH;
  }
  cursorY += lines1.length + lines2.length <= 2 ? 16 : 12;
  ctx.fillStyle = '#20584d';
  ctx.font = `700 14px ${monoFont}`;
  for (const ln of lines2) {
    ctx.fillText(ln, 52, cursorY);
    cursorY += lineH;
  }

  // Clean bottom footer strip
  ctx.fillStyle = '#fff5cc';
  ctx.fillRect(14, 372, 732, 54);
  ctx.fillStyle = '#241f3a';
  ctx.fillRect(14, 372, 732, 3);
  ctx.fillStyle = '#4b3d63';
  const footerText = fitCanvasText(ctx, pass.footer, 688, {
    weight: 600,
    maxSize: 13.5,
    minSize: 11,
    family: uiFont,
  });
  ctx.fillText(footerText, 36, 405);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return 'failed';
  const file = new File([blob], pass.filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({ title: pass.shareTitle, text: pass.shareText, files: [file] });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      // Technical share error -> fall back to download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pass.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}

function markStageCleared(stageNum) {
  if (!stageNum || clearedStages.has(stageNum)) return;
  clearedStages.add(stageNum);
  saveMeta();
}

function markStripSeen(stripId) {
  if (!stripId) return;
  if (isResetGenerationStale()) return;
  seenStrips.add(stripId);
  unlockedStrips.add(stripId);
  const freshSeen = loadStringArray(SEEN_STRIPS_KEY, []);
  for (const id of freshSeen) seenStrips.add(id);
  const freshUnlocked = loadStringArray(UNLOCKED_STRIPS_KEY, ['strip_act1_open']);
  for (const id of freshUnlocked) unlockedStrips.add(id);
  saveJson(SEEN_STRIPS_KEY, [...seenStrips]);
  saveJson(UNLOCKED_STRIPS_KEY, [...unlockedStrips]);
}

function unlockStrip(stripId) {
  if (!stripId) return;
  if (isResetGenerationStale()) return;
  unlockedStrips.add(stripId);
  const freshUnlocked = loadStringArray(UNLOCKED_STRIPS_KEY, ['strip_act1_open']);
  for (const id of freshUnlocked) unlockedStrips.add(id);
  saveJson(UNLOCKED_STRIPS_KEY, [...unlockedStrips]);
}

function recordPlayedScenarios(list) {
  if (!Array.isArray(list) || !list.length) return;
  const fresh = loadMetaFromStorage();
  const merged = [...fresh.recentScenarios];
  for (const sid of [...meta.recentScenarios, ...list]) {
    if (typeof sid !== 'string' || !sid) continue;
    const idx = merged.indexOf(sid);
    if (idx !== -1) merged.splice(idx, 1);
    merged.push(sid);
  }
  saveMeta({ recentScenarios: merged.slice(-18) });
}

function applyCrossTabResetSync(newGen) {
  localResetGeneration = newGen;
  Object.assign(meta, loadMetaFromStorage());
  Object.assign(runRecord, loadRunRecordFromStorage());
  Object.assign(dailyHistory, loadDailyHistoryFromStorage());
  clearedStages.clear();
  seenCues.clear();
  seenSideModeBridge.clear();
  activeSideModeBridgeMode = null;
  stage1FirstFileId = null;
  activeJitCues = [];
  seenStrips.clear();
  unlockedStrips.clear();
  unlockedStrips.add('strip_act1_open');
  viewedLessons.clear();
  mastery = mergeMastery(localResetGeneration);
  bookHistory.length = 0;
  codexSeen.clear();
  codexActiveCategory = 'all';
  if (typeof ui !== 'undefined') {
    if (ui.codexShowAll) ui.codexShowAll.checked = false;
    if (ui.toggleHideBadges) ui.toggleHideBadges.checked = false;
  }
  activeDuelChallenge = null;
  pendingRetroReplaceChoice = null;
  isolatedSession = false;
  activeSessionId = null;
  activeSessionRev = 0;
  clearSessionBaseline();
  staleSession = false;
  fridayMilestoneRecorded = false;
  overtime8MilestoneRecorded = false;
  activeModal = null;
  activeComic = null;
  activeTour = null;
  restoreTourMobileShelf();
  if (typeof ui !== 'undefined') {
    if (ui.comicOverlay) ui.comicOverlay.hidden = true;
    if (ui.tourOverlay) ui.tourOverlay.hidden = true;
  }
  if (typeof kernel !== 'undefined' && kernel && kernel.S) {
    const saved = loadSavedCampaign();
    if (saved) {
      resetRunUIState(
        Number(saved.hintsUsed) || 0,
        saved.runHintsUsed != null ? (Number(saved.runHintsUsed) || 0) : (Number(saved.hintsUsed) || 0),
      );
      levelEntrySnapshot = saved.levelEntrySnapshot;
      G.restore(saved.state);
    } else {
      resetRunUIState(0);
      const s = initialSeed;
      const rng = makeRng(s);
      const next = {
        _rng: rng.state,
        seed: s,
        turn: 0,
        log: [],
        ...GAME_RULES.makeCampaignState(s, { rand: () => rng.rand() }, {
          campaignRunCount: meta.campaignRunCount,
          recentScenarios: meta.recentScenarios,
          hideBadgesFromAct1: meta.hideBadgesFromAct1,
        }),
      };
      next._rng = rng.state;
      G.restore(next);
      levelEntrySnapshot = G.snapshot();
    }
    syncDOM();
  }
}

function isResetGenerationStale() {
  const storageGen = readResetGeneration();
  if (storageGen > localResetGeneration) {
    applyCrossTabResetSync(storageGen);
    return true;
  }
  return false;
}

// Keep in-memory state synced when another tab updates localStorage (F17 + F18 + F2 cross-tab reset fencing)
window.addEventListener('storage', (e) => {
  if (e.key === RESET_GEN_KEY) {
    const storageGen = readResetGeneration();
    if (storageGen > localResetGeneration) {
      applyCrossTabResetSync(storageGen);
    }
    return;
  }
  if (e.key === CAMPAIGN_SAVE_KEY) {
    if (e.newValue === null) {
      const storageGen = readResetGeneration();
      if (storageGen > localResetGeneration) {
        applyCrossTabResetSync(storageGen);
        return;
      }
      if (
        typeof kernel !== 'undefined' && kernel && kernel.S
        && isMainCampaignState(kernel.S)
        && !isolatedSession
        && activeSessionId
        && (activeSessionRev > 0 || (activeSessionBaselineKey === CAMPAIGN_SAVE_KEY && activeSessionBaselineRaw !== null))
      ) {
        staleSession = true;
        showStaleSessionNotice('campaign');
      }
      return;
    }
    if (typeof kernel !== 'undefined' && kernel && kernel.S && isMainCampaignState(kernel.S)) {
      try {
        const incoming = JSON.parse(e.newValue);
        const incomingForfeited = Boolean(
          isPlainObject(incoming)
          && isSameCampaignIdentity(incoming.state, kernel.S)
          && (
            incoming.state.hardcoreQualified === false
            || (isPlainObject(incoming.levelEntrySnapshot) && incoming.levelEntrySnapshot.hardcoreQualified === false)
          ),
        );
        if (incomingForfeited && kernel.S.hardcoreQualified !== false) {
          enforceMonotonicCleanRunForfeit(kernel.S, { hardcoreQualified: false });
          if (levelEntrySnapshot) enforceMonotonicCleanRunForfeit(levelEntrySnapshot, { hardcoreQualified: false });
          syncDOM();
        }
        if (!isolatedSession && activeSessionId) {
          if (isCrossTabSaveConflict(e.newValue, CAMPAIGN_SAVE_KEY)) {
            staleSession = true;
            showStaleSessionNotice('campaign');
          }
        }
      } catch {
        if (!isolatedSession && activeSessionId) {
          staleSession = true;
          showStaleSessionNotice('campaign');
        }
      }
    }
    return;
  }
  if (e.key === DAILY_HISTORY_KEY) {
    Object.assign(dailyHistory, loadDailyHistoryFromStorage());
  } else if (e.key === RUN_RECORD_KEY) {
    Object.assign(runRecord, loadRunRecordFromStorage());
  } else if (e.key === LESSONS_KEY) {
    if (isResetGenerationStale()) return;
    if (e.newValue === null) viewedLessons.clear();
    else for (const id of loadViewedLessons()) viewedLessons.add(id);
    if (activeModal === 'codex' && bookPage === 'gallery') renderCodexModal();
  } else if (e.key === MASTERY_KEY) {
    if (isResetGenerationStale()) return;
    const stored = loadJson(MASTERY_KEY, null);
    mastery = mergeMastery(localResetGeneration, stored, stored && mastery);
    if (stored?.generation === localResetGeneration && JSON.stringify(mastery) !== JSON.stringify(stored)) {
      saveJson(MASTERY_KEY, mastery);
    }
    if (activeModal === 'codex') renderCodexModal();
  } else if (e.key === CODEX_SEEN_KEY) {
    if (e.newValue === null) {
      codexSeen.clear();
    } else {
      for (const id of sanitizeCodexSeen(loadStringArray(CODEX_SEEN_KEY, DEFAULT_CODEX_SEEN))) codexSeen.add(id);
    }
    if (activeModal === 'codex') renderCodexModal();
  } else if (e.key === SEEN_STRIPS_KEY) {
    if (e.newValue === null) {
      seenStrips.clear();
    } else {
      for (const id of loadStringArray(SEEN_STRIPS_KEY, [])) seenStrips.add(id);
    }
  } else if (e.key === UNLOCKED_STRIPS_KEY) {
    if (e.newValue === null) {
      unlockedStrips.clear();
      unlockedStrips.add('strip_act1_open');
    } else {
      for (const id of loadStringArray(UNLOCKED_STRIPS_KEY, ['strip_act1_open'])) unlockedStrips.add(id);
    }
    if (activeModal === 'comics' && kernel.S) renderComicsModal(getViewModel(kernel.S, currentLocale));
  } else if (e.key === LANG_STORAGE_KEY && SUPPORTED_LOCALES.includes(e.newValue) && e.newValue !== currentLocale) {
    if (!getExplicitUrlLocale()) {
      switchLocale(e.newValue, { persist: false });
    }
  } else if (e.key === RUN_SAVE_KEY || e.key === DAILY_SAVE_KEY) {
    const isMatchingMode = Boolean(
      kernel.S
      && !isolatedSession
      && activeSessionId
      && (
        (e.key === RUN_SAVE_KEY && kernel.S.run && kernel.S.run.active)
        || (e.key === DAILY_SAVE_KEY && kernel.S.daily && kernel.S.daily.active)
      )
    );
    if (isMatchingMode) {
      const modeName = e.key === RUN_SAVE_KEY ? 'run' : 'daily';
      if (e.newValue === null) {
        const storageGen = readResetGeneration();
        if (storageGen > localResetGeneration) {
          applyCrossTabResetSync(storageGen);
          return;
        }
        if (activeSessionRev > 0 || (activeSessionBaselineKey === e.key && activeSessionBaselineRaw !== null)) {
          staleSession = true;
          showStaleSessionNotice(modeName);
        }
      } else if (isCrossTabSaveConflict(e.newValue, e.key)) {
        staleSession = true;
        showStaleSessionNotice(modeName);
      }
    }
  } else if (e.key === null) {
    if (!isolatedSession && activeSessionId && (activeSessionRev > 0 || activeSessionBaselineRaw !== null)) {
      staleSession = true;
      const modeName = kernel.S && kernel.S.run && kernel.S.run.active
        ? 'run'
        : (kernel.S && kernel.S.daily && kernel.S.daily.active ? 'daily' : 'campaign');
      showStaleSessionNotice(modeName);
    }
  } else if (e.key === META_KEY) {
    const fresh = loadMetaFromStorage();
    if (e.newValue === null) {
      clearedStages.clear();
      seenCues.clear();
      activeJitCues = [];
      Object.assign(meta, fresh);
    } else {
      for (const n of fresh.clearedStages) clearedStages.add(n);
      for (const c of (fresh.seenCues || [])) seenCues.add(c);
      Object.assign(meta, {
        ...fresh,
        campaignRunCount: Math.max(meta.campaignRunCount, fresh.campaignRunCount),
        bossUnlocked: Boolean(meta.bossUnlocked || fresh.bossUnlocked),
        bossDefeated: Boolean(meta.bossDefeated || fresh.bossDefeated),
        trophies: migrateTrophyIds([...(meta.trophies || []), ...(fresh.trophies || [])]),
        unseenTrophies: migrateTrophyIds(fresh.unseenTrophies || []),
        seenCues: [...seenCues],
        clearedStages: [...clearedStages].sort((a, b) => a - b),
      });
    }
    if (kernel.S) syncDOM();
  }
});

// Kernel setup (preserves window.GAKernel & window.__GA__ compatibility)
const kernel = window.GAKernel(GAME_RULES);
const G = kernel.api;
window.__GA__ = G;
window.__GA_READY__ = false;

let currentLocale = resolveLocale();
let userExplicitLocaleChoice = false;
let dict = {};
let activeModal = null; // null | 'pause' | 'guide' | 'levels' | 'comics' | 'debrief' | 'confirm'
let journalMode = null; // null | 'dossier' | 'picker' | 'proof'
let journalActiveTab = 'dossier'; // 'dossier' | 'week'
let journalOpener = null;
let debriefModalSource = 'stage'; // 'stage' | 'last-stage' | 'transition' | 'full-week'
let debriefFullWeekMode = 'issues'; // 'issues' | 'all'
let migrationNoticeVisible = false;
let pendingConfirm = null;
let isolatedSession = false;
const TAB_WRITER_ID = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
let activeSessionId = null;
let activeSessionRev = 0;
let activeSessionBaselineKey = null;
let activeSessionBaselineRaw = null;
let staleSession = false;
let storageSaveWarning = false;
let fridayMilestoneRecorded = false;
let overtime8MilestoneRecorded = false;
let lastFocusedEl = null;
let lastFocusedMeta = null;
let lastActiveDialogEl = null;
let pointerDownInCardInfo = false;
let levelEntrySnapshot = null;
let lastKnownStage = null;
let activeUiStepContext = null;
let hintData = null; // R14: strictly null unless explicitly requested via button/P!
let hintsUsed = 0;
let runHintsUsed = 0;
let hintCountedThisTurn = false;
let directHintCountedThisTurn = false;
let endWasVisible = false;
let victoryRecordedForRun = false;
let currentRunToken = 0;
let lastRunEarnedTrophies = [];
let mattPokeCount = 0;
let activeMattPokeIndex = null;
let lastBossExchangeSeq = -1;
let lastBossPhase = 0;
let bossPhaseBannerTimer = null;

const VALID_JIT_CUES = new Set([
  'first_night_shift',
  'first_clear_prompt',
  'first_auto_skill_cascade',
  'first_risk_zone',
  'first_retro',
  'act2_no_badges',
]);
let activeJitCues = [];
let lastObservedShift = null;
let lastObservedRetro = false;

function markCueSeen(cueId) {
  if (!VALID_JIT_CUES.has(cueId) || seenCues.has(cueId)) return false;
  seenCues.add(cueId);
  saveMeta({ seenCues: [...seenCues] });
  return true;
}

function triggerJitCue(cueId) {
  if (!markCueSeen(cueId)) return;
  if (!activeJitCues.includes(cueId)) activeJitCues.push(cueId);
}

function evaluateJitCues(view, { prevShift = null, prevRetro = false } = {}) {
  if (!view || view.status !== 'playing') return;
  if ((view.boss && view.boss.active) || (view.run && view.run.active && view.run.phase !== 'stage')) return;
  const { mission, shift, resources, feedback, campaign, run, daily } = view;
  const isWeeklyCampaign = !(run && run.active) && !(daily && daily.active);

  if (prevShift === 'day' && shift && shift.id === 'night' && !(mission && mission.retroWindow)) {
    const useClearPrompt = Boolean(isWeeklyCampaign && resources && resources.contextK > 0);
    if (useClearPrompt) {
      triggerJitCue('first_clear_prompt');
    } else {
      triggerJitCue('first_night_shift');
    }
  }
  if (hasAutoSkillCascade(feedback)) {
    triggerJitCue('first_auto_skill_cascade');
  }
  if (resources && resources.zone && resources.zone.id === 'risk' && !(mission && mission.retroWindow)) {
    triggerJitCue('first_risk_zone');
  }
  if (mission && mission.retroWindow && !prevRetro) {
    triggerJitCue('first_retro');
  }
  if (
    isWeeklyCampaign
    && campaign
    && campaign.act === 2
    && !campaign.showSymptomBadges
    && !campaign.hideBadgesFromAct1
    && !(mission && mission.retroWindow)
  ) {
    triggerJitCue('act2_no_badges');
  }
}

function syncJitCuesOnView(view, { reset = false } = {}) {
  activeJitCues = [];
  if (reset) {
    lastObservedShift = null;
    lastObservedRetro = false;
  }
  if (!view) return;
  evaluateJitCues(view, {
    prevShift: reset ? null : lastObservedShift,
    prevRetro: reset ? false : lastObservedRetro,
  });
  lastObservedShift = view.shift ? view.shift.id : null;
  lastObservedRetro = Boolean(view.mission && view.mission.retroWindow);
}

// Active comic strip overlay state
let activeComic = null; // { stripId, archetype, panels, currentIdx, isRewatch }
let activeSceneState = null; // { id, stage, isManual, returnToJournal }

// Active 4-step interactive spotlight tour state
let activeTour = null; // { steps, currentIdx }
let tourSavedMobileShelfOpen = null;

function restoreTourMobileShelf({ sync = false } = {}) {
  if (tourSavedMobileShelfOpen === null) return false;
  const prev = tourSavedMobileShelfOpen;
  tourSavedMobileShelfOpen = null;
  if (mobileShelfExpanded !== prev) {
    mobileShelfExpanded = prev;
    if (sync && kernel.S) syncDOM();
    return true;
  }
  return false;
}

function syncTourMobileShelfForStep(step) {
  const isMob = window.innerWidth <= 780;
  if (step && step.target === '#shelf-space' && isMob) {
    if (!mobileShelfExpanded) {
      if (tourSavedMobileShelfOpen === null) {
        tourSavedMobileShelfOpen = false;
      }
      mobileShelfExpanded = true;
      if (kernel.S) syncDOM();
    }
  } else {
    restoreTourMobileShelf({ sync: true });
  }
}

function isTourSeen() {
  try {
    return localStorage.getItem(TOUR_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markTourSeen() {
  if (isResetGenerationStale()) return;
  try {
    localStorage.setItem(TOUR_SEEN_KEY, '1');
  } catch { /* ignore */ }
}

// Temporary cooldown for failed image loads (never permanently ban an asset for the whole session!)
const ASSET_FAIL_COOLDOWN_MS = 15000;
const ASSET_RETRY_DELAYS_MS = [180, 450];
const assetFailUntil = new Map();
const PORTRAIT_FALLBACK_EMOTIONS = {
  matt: ['explain', 'approve', 'calm', 'skeptic', 'boss'],
  bot: ['smart', 'focus', 'strained', 'tornado'],
  lena: ['pitch', 'happy', 'urgent', 'skeptic'],
  denis: ['cocky', 'rush', 'respect', 'panic'],
};
let portraitRenderSeq = 0;

function isAssetCoolingDown(url) {
  const until = assetFailUntil.get(url) || 0;
  if (until > Date.now()) return true;
  if (until) assetFailUntil.delete(url);
  return false;
}

function markAssetCooldown(url) {
  assetFailUntil.set(url, Date.now() + ASSET_FAIL_COOLDOWN_MS);
}

function withRetryQuery(url, attempt) {
  if (attempt <= 0) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}retry=${attempt}`;
}

function t(key, vars = {}) {
  return i18nT(currentLocale, key, vars);
}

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
  const nextLocale = nextLocaleInCycle(currentLocale);
  const allBtns = [...getLocaleSwitchButtons(), ui.sceneLocaleBtn, $('#project-locale-btn')].filter(Boolean);
  for (const btn of allBtns) {
    if (btn === ui.localeBtn || btn === ui.sceneLocaleBtn) {
      btn.setAttribute('data-ga-locale-switch', nextLocale);
    }
    btn.title = t('langSwitchTitle');
    if (btn !== ui.menuLocaleBtn) {
      btn.setAttribute('aria-label', t('langSwitchAria'));
    }
    btn.querySelectorAll('[data-lang-opt]').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-lang-opt') === currentLocale);
    });
  }
}

const GUIDE_V2_TEXT_MAP = Object.freeze({
  guideRulesH2: 'guideRulesH2V2',
});

const GUIDE_V2_HTML_MAP = Object.freeze({
  guideQuickGoal: 'guideQuickGoalV2',
  guideRouteBugPath: 'guideRouteBugPathV2',
  guideQuickHelp4: 'guideQuickHelp4V2',
  guideRulesS2Li1: 'guideRulesS2Li1V2',
  guideRulesS2Li2: 'guideRulesS2Li2V2',
  guideRulesS2Li3: 'guideRulesS2Li3V2',
  guideRulesS5Li3: 'guideRulesS5Li3V2',
  guideRulesS5Li4: 'guideRulesS5Li4V2',
  guideRulesS5Li5: 'guideRulesS5Li5V2',
  guideRef2Review: 'guideRef2ReviewV2',
  guideRef2NoisySpec: 'guideRef2NoisySpecV2',
  guideRef2Glossary: 'guideRef2GlossaryV2',
  guideRulesS4Li4: 'guideRulesS4Li4V2',
  guideRef3Carry: 'guideRef3CarryV2',
  guideRef3Events: 'guideRef3EventsV2',
  guideRef3Retro: 'guideRef3RetroV2',
  guideRef5Modes: 'guideRef5ModesV2',
  guideRef5Clean: 'guideRef5CleanV2',
  guideKeys: 'guideKeysV2',
});

function syncGuideForPolicy(policy) {
  if (!ui.guide) return;
  const isV2 = !policy || policy.focusedTable;
  lastGuidePolicyId = policy?.id || 'ship_week_v2';
  ui.guide.dataset.modePolicy = lastGuidePolicyId;
  ui.guide.querySelectorAll('[data-i18n]').forEach((el) => {
    const baseKey = el.getAttribute('data-i18n');
    if (!baseKey || !GUIDE_V2_TEXT_MAP[baseKey]) return;
    el.textContent = t(isV2 ? GUIDE_V2_TEXT_MAP[baseKey] : baseKey);
  });
  ui.guide.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const baseKey = el.getAttribute('data-i18n-html');
    if (['guideRouteMultiPath','guideRulesS3Li8','guideRulesS4Li4','guideConflict'].includes(baseKey) && policy?.projectHistory) {
      const key = {guideRouteMultiPath:'graphChoose',guideRulesS3Li8:'graphRun',guideRulesS4Li4:'graphTime',guideConflict:'graphRisk'}[baseKey];
      el.textContent = t(key);
      return;
    }
    if (baseKey === 'guideRulesS3Li11' && policy?.projectHistory) {
      el.textContent = t('billCodex');
      return;
    }
    if (baseKey === 'guideRouteBugPath' && policy?.projectHistory) {
      el.innerHTML = '<code>/diagnosing-bugs</code> · ' + escapeHtml(t('projectDiagnostic'));
      return;
    }
    if (baseKey === 'guideRulesS5Li3' && policy?.projectHistory) {
      el.innerHTML = '<code>/handoff</code> · ' + escapeHtml(t('kitWhen')) + ' ' + escapeHtml(t('kitSession'));
      return;
    }
    if (['guideRulesS2Li4','guideCheckCost'].includes(baseKey)) {
      el.innerHTML = policy?.projectHistory ? `<b>${escapeHtml(t('workBudget'))}</b> · ${escapeHtml(t('workPhases'))}` : t(baseKey);
      return;
    }
    if (!baseKey || !GUIDE_V2_HTML_MAP[baseKey]) return;
    el.innerHTML = t(isV2 ? GUIDE_V2_HTML_MAP[baseKey] : baseKey);
  });
  if (ui.guideResHealthLi) ui.guideResHealthLi.hidden = isV2;
  if (ui.guideRefScoreSection) ui.guideRefScoreSection.hidden = isV2;
  $('#guide-conflict').hidden = !isV2;
}

function applyStaticI18n() {
  document.documentElement.lang = currentLocale;
  document.title = t('docTitle');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const key = el.getAttribute('data-i18n-html');
    if (key) el.innerHTML = t(key);
  });
  syncGuideForPolicy(kernel.S ? getModePolicy(kernel.S) : MODE_POLICIES.ship_week_v2);
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (!key) return;
    if (key === 'tickSmartTitle') {
      const smartMax = Number(kernel.S && kernel.S.mission && kernel.S.mission.smartZoneOverride) || 100;
      el.title = t(key, { k: smartMax });
    } else {
      el.title = t(key);
    }
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria');
    if (key) el.setAttribute('aria-label', t(key));
  });

  updateLocaleButtons();
}

let resetAllArmed = false;
let resetAllArmTimer = null;

async function switchLocale(targetLocale, { persist = true } = {}) {
  disarmResetAll();
  const prevPinnedInfo = (infoPinned && !ui.cardInfo.hidden && infoAnchorMeta)
    ? { actId: infoActId, anchorMeta: infoAnchorMeta }
    : null;
  const next = SUPPORTED_LOCALES.includes(targetLocale)
    ? targetLocale
    : nextLocaleInCycle(currentLocale);
  try {
    await loadLocale(next);
  } catch {
    const notice = pickLocaleCopy({
      en: {
        stamp: 'LOCALE',
        text: 'Could not load the selected language pack. Staying on the current language.',
      },
      zh: {
        stamp: '语言',
        text: '无法加载所选语言包，将继续使用当前语言。',
      },
      ru: {
        stamp: 'ЯЗЫК',
        text: 'Не удалось загрузить словарь выбранного языка. Остаёмся на текущем языке.',
      },
    });
    showNoticeToast(notice.stamp, notice.text, { tone: 'danger', durationMs: 4200 });
    return;
  }
  currentLocale = next;
  dict = getLocalePack(currentLocale);
  if (persist) {
    userExplicitLocaleChoice = true;
    saveLocalePreference(currentLocale);
    try {
      const nextUrl = new URL(location.href);
      if (nextUrl.searchParams.has('lang')) {
        nextUrl.searchParams.set('lang', currentLocale);
        history.replaceState(null, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      }
    } catch { /* ignore history restrictions */ }
  }
  applyStaticI18n();
  disarmResetAll();
  hideCardInfo();
  if (activeModal === 'confirm' && pendingConfirm) {
    applyConfirmModalCopy(pendingConfirm);
  }
  if (activeModal === 'side-mode-bridge' && activeSideModeBridgeMode) {
    renderSideModeBridgeModal();
  }
  if (activeTour) {
    const view = kernel.S ? getViewModel(kernel.S, currentLocale) : null;
    if (!canRunBoardTour(view)) {
      closeSpotlightTour();
    } else {
      activeTour.steps = getTourSteps(view);
      if (activeTour.currentIdx >= activeTour.steps.length) {
        activeTour.currentIdx = Math.max(0, activeTour.steps.length - 1);
      }
      renderTourStep();
    }
  }
  if (activeComic) {
    const rebuilt = buildComicPanels(activeComic.stripId, activeComic.archetypeId);
    if (rebuilt && rebuilt.panels.length) {
      activeComic.title = rebuilt.title;
      activeComic.day = rebuilt.day;
      activeComic.panels = rebuilt.panels;
      renderComicOverlay();
    }
  }
  if (hintData && kernel.S) {
    if (kernel.S.boss && kernel.S.boss.active && hintData.isHijack) {
      hintData = buildBossHijackHint();
    } else {
      const targetLevel = hintData.checkShiftBlocked ? 2 : (hintData.level || 1);
      hintData = requestHint(kernel.S, currentLocale, { level: targetLevel, record: false });
    }
  }
  if (kernel.S) syncDOM();
  if (journal && journal.open && journalMode === 'dossier' && kernel.S) {
    openProjectDetails({ preserveTab: true });
  }
  if (activeModal === 'guide') updateGuideScrollHint();
  if (activeTour) positionTourElements();
  if (prevPinnedInfo && !activeModal && !activeComic && !activeTour) {
    if (prevPinnedInfo.actId) {
      let refreshedAnchor = null;
      if (prevPinnedInfo.anchorMeta.type === 'cascade') {
        if (ui.newsCascade && !ui.newsCascade.hidden) {
          refreshedAnchor = [...ui.newsCascade.querySelectorAll('button[data-cascade-id]')]
            .find((b) => b.dataset.cascadeId === prevPinnedInfo.anchorMeta.id) || null;
        }
      } else if (prevPinnedInfo.anchorMeta.type === 'mobile-dock-info' && ui.mobileConfirmInfo && !ui.mobileConfirmDock.hidden) {
        refreshedAnchor = ui.mobileConfirmInfo;
      } else if (prevPinnedInfo.anchorMeta.type === 'card-trigger') {
        const cardBtn = [
          ...ui.handCards.querySelectorAll('[data-ga-action]'),
          ...ui.boundaryControls.querySelectorAll('[data-ga-action]'),
        ].find((b) => b.dataset.gaAction === prevPinnedInfo.anchorMeta.id);
        refreshedAnchor = cardBtn && cardBtn.parentElement
          ? cardBtn.parentElement.querySelector('.c-info-trigger')
          : null;
      }
      if (refreshedAnchor) {
        showCardInfo(prevPinnedInfo.actId, refreshedAnchor, { pin: true });
      }
    } else if (kernel.S) {
      const refreshed = resolveCustomDisclosureFromMeta(prevPinnedInfo.anchorMeta, getViewModel(kernel.S, currentLocale));
      if (refreshed) {
        showCustomInfo(refreshed.payload, refreshed.anchor, { pin: true, anchorMeta: prevPinnedInfo.anchorMeta });
      }
    }
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// =========================================================
// BOLD COMIC SVG FALLBACKS (Zero broken <img> icons ever!)
// =========================================================
const SPEAKER_COLORS = {
  matt: { bg: '#20584d', accent: '#ffe174', skin: '#f5cfa8', shirt: '#241f3a' },
  bot: { bg: '#842950', accent: '#ffe174', skin: '#fff5cc', shirt: '#553061' },
  lena: { bg: '#e3a94b', accent: '#20584d', skin: '#f7d6b5', shirt: '#20584d' },
  denis: { bg: '#553061', accent: '#c7709f', skin: '#f2c9a0', shirt: '#3e2450' },
};

function makePortraitSvg(speaker, emotion = 'calm') {
  const c = SPEAKER_COLORS[speaker] || SPEAKER_COLORS.matt;
  if (speaker === 'bot') {
    const antColor = emotion === 'tornado' ? '#a7353a' : emotion === 'strained' ? '#e3a94b' : '#20584d';
    const eyes = emotion === 'tornado'
      ? '<path d="M36 44 l8 8 M44 44 l-8 8 M56 44 l8 8 M64 44 l-8 8" stroke="#ff5c5c" stroke-width="3.5" stroke-linecap="round"/>'
      : emotion === 'strained'
        ? '<circle cx="40" cy="48" r="5" fill="#ffe174"/><circle cx="60" cy="48" r="5" fill="#ffe174"/><path d="M74 34 q5 8 0 12 q-5-4 0-12z" fill="#7dd3fc" stroke="#241f3a" stroke-width="1.8"/>'
        : emotion === 'focus'
          ? '<rect x="34" y="45" width="13" height="6" rx="2" fill="#6ee7b7"/><rect x="53" y="45" width="13" height="6" rx="2" fill="#6ee7b7"/>'
          : '<circle cx="40" cy="48" r="5.5" fill="#6ee7b7"/><circle cx="60" cy="48" r="5.5" fill="#6ee7b7"/>';
    const mouth = emotion === 'tornado'
      ? '<path d="M38 61 q6-5 12 0 t12 0" fill="none" stroke="#ff5c5c" stroke-width="3"/>'
      : emotion === 'strained'
        ? '<path d="M40 62 q10-5 20 0" fill="none" stroke="#ffe174" stroke-width="3" stroke-linecap="round"/>'
        : '<path d="M40 59 q10 7 20 0" fill="none" stroke="#6ee7b7" stroke-width="3" stroke-linecap="round"/>';
    const swirl = emotion === 'tornado'
      ? '<path d="M12 22 q38-14 76 0 M10 78 q40 12 80-4" fill="none" stroke="#a7353a" stroke-width="4" stroke-linecap="round"/>'
      : '';
    return `<svg class="portrait-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="${emotion === 'tornado' ? '#ffe0dc' : '#ffe174'}"/>
      ${swirl}
      <line x1="50" y1="26" x2="50" y2="12" stroke="#241f3a" stroke-width="4"/>
      <circle cx="50" cy="11" r="6" fill="${antColor}" stroke="#241f3a" stroke-width="2.8"/>
      <rect x="20" y="26" width="60" height="50" rx="12" fill="#842950" stroke="#241f3a" stroke-width="4"/>
      <rect x="27" y="34" width="46" height="34" rx="7" fill="#241f3a"/>
      ${eyes}
      ${mouth}
      <rect x="30" y="78" width="40" height="18" rx="6" fill="#fff5cc" stroke="#241f3a" stroke-width="3.5"/>
    </svg>`;
  }

  if (speaker === 'matt') {
    const brow = emotion === 'skeptic'
      ? '<path d="M34 39 L46 41 M54 38 L67 34" stroke="#241f3a" stroke-width="3" stroke-linecap="round"/>'
      : '<path d="M35 39 Q41 37 46 39 M54 39 Q60 37 65 39" fill="none" stroke="#241f3a" stroke-width="2.6" stroke-linecap="round"/>';
    const smile = emotion === 'approve'
      ? '<path d="M40 60 Q50 69 61 59" fill="none" stroke="#241f3a" stroke-width="3" stroke-linecap="round"/>'
      : emotion === 'skeptic'
        ? '<path d="M42 62 L58 60" stroke="#241f3a" stroke-width="3" stroke-linecap="round"/>'
        : '<path d="M41 60 Q50 66 59 60" fill="none" stroke="#241f3a" stroke-width="2.8" stroke-linecap="round"/>';
    const mic = emotion === 'explain'
      ? '<rect x="74" y="56" width="12" height="20" rx="6" fill="#241f3a"/><path d="M80 76 L80 96" stroke="#241f3a" stroke-width="4"/>'
      : '';
    return `<svg class="portrait-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#20584d"/>
      <circle cx="84" cy="18" r="14" fill="#ffe174" opacity="0.35"/>
      <path d="M18 100 Q24 74 50 74 Q76 74 82 100 Z" fill="#241f3a" stroke="#241f3a" stroke-width="3"/>
      <path d="M42 74 L50 86 L58 74" fill="#fff5cc" stroke="#241f3a" stroke-width="2"/>
      <ellipse cx="50" cy="46" rx="22" ry="26" fill="${c.skin}" stroke="#241f3a" stroke-width="3.5"/>
      ${brow}
      <circle cx="40" cy="48" r="8.5" fill="rgba(255,245,204,0.45)" stroke="#5c3317" stroke-width="3.2"/>
      <circle cx="60" cy="48" r="8.5" fill="rgba(255,245,204,0.45)" stroke="#5c3317" stroke-width="3.2"/>
      <line x1="48.5" y1="48" x2="51.5" y2="48" stroke="#5c3317" stroke-width="3"/>
      <circle cx="40" cy="48" r="2.6" fill="#241f3a"/>
      <circle cx="60" cy="48" r="2.6" fill="#241f3a"/>
      ${smile}
      ${mic}
    </svg>`;
  }

  if (speaker === 'lena') {
    const mouth = emotion === 'happy'
      ? '<path d="M40 58 Q50 68 60 58 Z" fill="#842950" stroke="#241f3a" stroke-width="2.5"/>'
      : emotion === 'urgent'
        ? '<ellipse cx="50" cy="61" rx="6" ry="5" fill="#842950" stroke="#241f3a" stroke-width="2.5"/>'
        : emotion === 'skeptic'
          ? '<path d="M42 61 Q50 58 58 61" fill="none" stroke="#241f3a" stroke-width="2.8" stroke-linecap="round"/>'
          : '<path d="M41 59 Q50 66 59 59" fill="none" stroke="#241f3a" stroke-width="2.8" stroke-linecap="round"/>';
    return `<svg class="portrait-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <rect width="100" height="100" fill="#e3a94b"/>
      <rect x="70" y="12" width="18" height="18" transform="rotate(8 79 21)" fill="#ffe174" stroke="#241f3a" stroke-width="2.5"/>
      <path d="M18 100 Q24 74 50 74 Q76 74 82 100 Z" fill="#20584d" stroke="#241f3a" stroke-width="3.5"/>
      <path d="M25 56 Q22 20 50 18 Q78 20 75 56 Q72 42 50 38 Q28 42 25 56 Z" fill="#241f3a"/>
      <ellipse cx="50" cy="48" rx="20" ry="23" fill="${c.skin}" stroke="#241f3a" stroke-width="3.5"/>
      <path d="M27 38 Q42 20 73 36 Q65 20 50 19 Q34 20 27 38 Z" fill="#241f3a"/>
      <circle cx="42" cy="48" r="2.8" fill="#241f3a"/>
      <circle cx="58" cy="48" r="2.8" fill="#241f3a"/>
      ${mouth}
    </svg>`;
  }

  // Denis (hoodie + coffee mug)
  const mouth = emotion === 'panic'
    ? '<ellipse cx="50" cy="61" rx="7" ry="6" fill="#a7353a" stroke="#241f3a" stroke-width="2.5"/>'
    : emotion === 'respect'
      ? '<path d="M41 60 Q50 65 59 60" fill="none" stroke="#241f3a" stroke-width="2.8" stroke-linecap="round"/>'
      : '<path d="M40 60 Q52 65 61 56" fill="none" stroke="#241f3a" stroke-width="3" stroke-linecap="round"/>';
  return `<svg class="portrait-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <rect width="100" height="100" fill="#553061"/>
    <path d="M14 100 Q20 72 50 72 Q80 72 86 100 Z" fill="#842950" stroke="#241f3a" stroke-width="3.5"/>
    <line x1="42" y1="75" x2="42" y2="96" stroke="#ffe174" stroke-width="3"/>
    <line x1="58" y1="75" x2="58" y2="96" stroke="#ffe174" stroke-width="3"/>
    <ellipse cx="50" cy="47" rx="21" ry="23" fill="${c.skin}" stroke="#241f3a" stroke-width="3.5"/>
    <path d="M28 40 Q32 18 52 20 Q72 20 73 39 Q60 28 42 32 Z" fill="#241f3a"/>
    <circle cx="42" cy="47" r="2.8" fill="#241f3a"/>
    <circle cx="58" cy="47" r="2.8" fill="#241f3a"/>
    ${mouth}
    <rect x="74" y="68" width="16" height="18" rx="3" fill="#fff5cc" stroke="#241f3a" stroke-width="2.5"/>
  </svg>`;
}

function renderPortraitInto(container, speaker, emotion = 'calm') {
  if (!container) return;
  const sp = speaker || 'matt';
  const em = emotion || 'calm';
  container.dataset.speaker = sp;
  const primaryUrl = `assets/characters/${sp}-${em}.webp`;
  const candidates = [em, ...(PORTRAIT_FALLBACK_EMOTIONS[sp] || [])]
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .map((e) => `assets/characters/${sp}-${e}.webp`);
  const firstReadyUrl = candidates.find((u) => !isAssetCoolingDown(u)) || null;
  const key = `${sp}:${em}:${firstReadyUrl || 'svg'}`;
  if (container.dataset.portraitKey === key && container.firstElementChild) return;

  portraitRenderSeq += 1;
  const seq = String(portraitRenderSeq);
  container.dataset.portraitKey = key;
  container.dataset.portraitSeq = seq;

  if (!firstReadyUrl) {
    container.innerHTML = makePortraitSvg(sp, em);
    return;
  }

  const ordered = [firstReadyUrl, ...candidates.filter((u) => u !== firstReadyUrl && !isAssetCoolingDown(u))];

  const tryLoad = (candIdx, retryIdx) => {
    if ((candIdx > 0 || retryIdx > 0) && !container.isConnected) return;
    if (container.dataset.portraitSeq !== seq) return;
    if (candIdx >= ordered.length) {
      container.dataset.portraitKey = `${sp}:${em}:svg`;
      container.innerHTML = makePortraitSvg(sp, em);
      return;
    }
    const baseUrl = ordered[candIdx];
    const img = document.createElement('img');
    img.alt = t(`speaker_${sp}`);
    img.decoding = 'async';
    img.onload = () => {
      if (!container.isConnected || container.dataset.portraitSeq !== seq) return;
      assetFailUntil.delete(baseUrl);
      container.dataset.portraitKey = `${sp}:${em}:${baseUrl}`;
    };
    img.onerror = () => {
      // Ignore false errors from images detached during rapid re-renders
      if (!img.isConnected || !container.isConnected || container.dataset.portraitSeq !== seq) return;
      if (retryIdx < ASSET_RETRY_DELAYS_MS.length) {
        const delay = ASSET_RETRY_DELAYS_MS[retryIdx];
        setTimeout(() => tryLoad(candIdx, retryIdx + 1), delay);
        return;
      }
      markAssetCooldown(baseUrl);
      // Try sibling emotion .webp of the same character before falling back to SVG
      tryLoad(candIdx + 1, 0);
    };
    img.src = withRetryQuery(baseUrl, retryIdx);
    container.innerHTML = '';
    container.appendChild(img);
  };

  // Start immediately with the primary or first non-cooling emotion .webp
  if (firstReadyUrl !== primaryUrl) {
    container.dataset.portraitKey = `${sp}:${em}:${firstReadyUrl}`;
  }
  tryLoad(0, 0);
  // Animate a new pose once, even when the same panel is re-rendered many times.
  if (firstReadyUrl === primaryUrl && container.matches('.portrait-frame, .mid-event-portrait')) {
    playTeamPose(container);
  }
}

function makePanelFallbackSvg(panel) {
  const speakers = (panel.bubbles || []).map((b) => ({ sp: b.speaker, em: b.emotion }));
  const primary = speakers[0] || { sp: 'matt', em: 'calm' };
  const secondary = speakers[1] || null;
  const isNight = /night|boss|tornado|friday/i.test(panel.scene || '');
  const bg = isNight ? '#31264d' : '#e3a94b';
  const stripe = isNight ? '#553061' : '#ffe174';
  const burst = /tornado|boss|overload/i.test(panel.scene || '') ? '#a7353a' : '#fff5cc';
  const rightIcon = secondary
    ? `<g transform="translate(172, 24) scale(0.92)">${makePortraitSvg(secondary.sp, secondary.em).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`
    : `<rect x="180" y="34" width="90" height="72" rx="8" fill="#fff5cc" stroke="#241f3a" stroke-width="4"/>
       <line x1="192" y1="54" x2="256" y2="54" stroke="#20584d" stroke-width="5" stroke-linecap="round"/>
       <line x1="192" y1="70" x2="244" y2="70" stroke="#842950" stroke-width="5" stroke-linecap="round"/>
       <line x1="192" y1="86" x2="250" y2="86" stroke="#241f3a" stroke-width="5" stroke-linecap="round"/>`;

  return `<svg viewBox="0 0 300 170" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="300" height="170" fill="${bg}"/>
    <polygon points="0,118 300,72 300,170 0,170" fill="${stripe}" opacity="0.65"/>
    <polygon points="150,12 166,44 202,40 174,64 188,98 150,80 112,98 126,64 98,40 134,44" fill="${burst}" stroke="#241f3a" stroke-width="3" opacity="0.88"/>
    <g transform="translate(30, 26) scale(1.12)">${makePortraitSvg(primary.sp, primary.em).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
    ${rightIcon}
  </svg>`;
}

// =========================================================
// CARD VISUAL METADATA
// =========================================================
const CARD_META = {
  setup: { suit: 'flow', tagKey: 'cardTag_flow', art: 'setup.webp' },
  grill: { suit: 'flow', tagKey: 'cardTag_flow', art: 'grill.webp' },
  'grill-me': { suit: 'flow', tagKey: 'cardTag_flow', art: 'grill-me.webp' },
  'to-spec': { suit: 'flow', tagKey: 'cardTag_flow', art: 'to-spec.webp' },
  'to-tickets': { suit: 'flow', tagKey: 'cardTag_flow', art: 'to-tickets.webp' },
  triage: { suit: 'rescue', tagKey: 'cardTag_triage', art: 'triage.webp' },
  diagnose: { suit: 'rescue', tagKey: 'cardTag_diagnose', art: 'diagnose.webp' },
  arch: { suit: 'health', tagKey: 'cardTag_arch', art: 'arch.webp' },
  research: { suit: 'rescue', tagKey: 'cardTag_research', art: 'research.webp' },
  'wait-what': { suit: 'rescue', tagKey: 'cardTag_wait_what', art: 'wait-what.webp' },
  prototype: { suit: 'detour', tagKey: 'cardTag_prototype', art: 'prototype.webp' },
  questionnaire: { suit: 'detour', tagKey: 'cardTag_questionnaire', art: 'questionnaire.webp' },
  wizard: { suit: 'detour', tagKey: 'cardTag_wizard', art: 'wizard.webp' },
  wayfinder: { suit: 'detour', tagKey: 'cardTag_wayfinder', art: 'wayfinder.webp' },
  implement: { suit: 'build', tagKey: 'cardTag_implement', art: 'implement.webp' },
  'implement-spec': { suit: 'build', tagKey: 'cardTag_implement_spec', art: 'implement-spec.webp' },
  'retro-a': { suit: 'retro', tagKey: 'cardTag_retro', art: 'retro.webp' },
  'retro-b': { suit: 'retro', tagKey: 'cardTag_retro', art: 'retro.webp' },
  'retro-c': { suit: 'retro', tagKey: 'cardTag_retro', art: 'retro.webp' },
  'retro-log': { suit: 'retro', tagKey: 'cardTag_retro_log', art: 'retro/log.webp' },
  clear: { suit: 'boundary', tagKey: 'focusedBoundaryBadge', art: 'boundaries/clear-day.webp', isBoundary: true },
  handoff: { suit: 'boundary', tagKey: 'focusedBoundaryBadge', art: 'boundaries/handoff-day.webp', isBoundary: true },
  subagent: { suit: 'boundary', tagKey: 'focusedBoundaryBadge', art: 'boundaries/subagent-day.webp', isBoundary: true },
  compact: { suit: 'boundary', tagKey: 'focusedBoundaryBadge', art: 'boundaries/compact-day.webp', isBoundary: true },
};

const RETRO_CHIP_ART = {
  tdd_seams: 'retro/tdd_seams.webp',
  double_review: 'retro/double_review.webp',
  subagent_pool: 'retro/subagent_pool.webp',
  auto_wizard: 'retro/auto_wizard.webp',
  deep_modules: 'retro/deep_modules.webp',
  clean_pr: 'retro/clean_pr.webp',
  quick_clear: 'retro/quick_clear.webp',
  fresh_glossary: 'retro/fresh_glossary.webp',
  smart_compact: 'retro/smart_compact.webp',
  spec_fanout: 'retro/spec_fanout.webp',
  yolo_deploy: 'retro/yolo_deploy.webp',
  monorepo_steroids: 'retro/monorepo_steroids.webp',
  async_senior: 'retro/async_senior.webp',
  iron_lint: 'retro/iron_lint.webp',
  hotfix_gremlin: 'retro/hotfix_gremlin.webp',
};

function getRetroCardArtFile(actionId, chip = null) {
  if (actionId === 'retro-log') return 'retro/log.webp';
  if (chip && chip.id && RETRO_CHIP_ART[chip.id]) return RETRO_CHIP_ART[chip.id];
  return 'retro.webp';
}

const BOUNDARY_HOTKEY = {
  clear: 'C',
  handoff: 'H',
  subagent: 'S',
  compact: 'K',
};

// =========================================================
// CAMPAIGN PERSISTENCE & INITIALIZATION
// =========================================================
function makeRng(seed) {
  let rng = Math.imul(seed >>> 0, 2654435761) >>> 0;
  return {
    get state() { return rng; },
    rand() {
      rng = (rng + 0x6d2b79f5) >>> 0;
      let x = Math.imul(rng ^ (rng >>> 15), rng | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    },
  };
}

function toSafeNonNegInt(val) {
  return (typeof val === 'number' && Number.isFinite(val) && val >= 0) ? Math.floor(val) : 0;
}

function validateAndMigrateSavedState(st) {
  if (
    !isPlainObject(st)
    || !isPlainObject(st.mission)
    || !Array.isArray(st.stack)
    || !isPlainObject(st.shelf)
    || !isPlainObject(st.trail)
    || st.practiceMode
  ) {
    return null;
  }
  if (typeof st.turn !== 'number' || !Number.isInteger(st.turn) || st.turn < 0) return null;
  if (st._rng !== undefined && (typeof st._rng !== 'number' || !Number.isFinite(st._rng))) return null;
  if (st._rng === undefined) st._rng = Math.imul((Number(st.seed) >>> 0) || 1, 2654435761) >>> 0;
  const numFields = [
    st.seed, st.stage, st.totalStages, st.stagesCleared,
    st.hoursLeft, st.hoursLimit, st.repoHealth, st.maxRepoHealth,
    st.contextK, st.score, st.mission.num, st.mission.act, st.mission.difficulty,
  ];
  if (!numFields.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  if (!Array.isArray(st.shelf.retroChips) || !Array.isArray(st.future)) return null;
  for (const blk of st.stack) {
    if (!isPlainObject(blk) || typeof blk.tokensK !== 'number' || !Number.isFinite(blk.tokensK)) return null;
  }
  if (st.run && st.run.active) {
    const validPhases = new Set(['map', 'stage', 'overtime_choice', 'finished']);
    if (!isPlainObject(st.run) || !validPhases.has(st.run.phase)) return null;
    if (!Array.isArray(st.run.usedScenarioIds) || !Array.isArray(st.run.completedNodes) || !Array.isArray(st.run.mapDays)) {
      return null;
    }
    if (st.run.phase === 'map') {
      if (!Array.isArray(st.run.currentChoices) || st.run.currentChoices.length === 0) return null;
      for (const ch of st.run.currentChoices) {
        if (!isPlainObject(ch) || typeof ch.type !== 'string' || typeof ch.scenarioId !== 'string') return null;
      }
    }
  }
  // Normalize numeric counters (guards against malformed localStorage strings/HTML)
  st.peakTokens = toSafeNonNegInt(st.peakTokens);
  st.trail.tornadoHits = toSafeNonNegInt(st.trail.tornadoHits);
  st.trail.unresolvedDebt = toSafeNonNegInt(st.trail.unresolvedDebt);
  st.trail.denisHacksUsed = toSafeNonNegInt(st.trail.denisHacksUsed);
  st.trail.reviewBounces = toSafeNonNegInt(st.trail.reviewBounces);
  st.trail.reviewPushes = toSafeNonNegInt(st.trail.reviewPushes);
  st.trail.riskBuilds = toSafeNonNegInt(st.trail.riskBuilds);
  st.trail.riskZoneEntries = toSafeNonNegInt(st.trail.riskZoneEntries);
  st.trail.guardrailIntercepts = toSafeNonNegInt(st.trail.guardrailIntercepts);
  if (!isPlainObject(st.trail.guardrailInterceptCounts)) st.trail.guardrailInterceptCounts = {};
  st.trail.parallelBuilds = toSafeNonNegInt(st.trail.parallelBuilds);
  st.trail.onTheEdgeCount = toSafeNonNegInt(st.trail.onTheEdgeCount);
  st.trail.grillMeUsed = toSafeNonNegInt(st.trail.grillMeUsed);
  st.trail.archRefactors = toSafeNonNegInt(st.trail.archRefactors);
  st.stageRetries = toSafeNonNegInt(st.stageRetries);
  st.symptomHintsUsed = toSafeNonNegInt(st.symptomHintsUsed);
  st.directHintsUsed = toSafeNonNegInt(st.directHintsUsed);
  if (!Array.isArray(st.retriedStages)) st.retriedStages = [];
  if (!Array.isArray(st.failedAttemptPatterns)) st.failedAttemptPatterns = [];
  if (st.peakContextStage !== null && st.peakContextStage !== undefined) {
    const pcs = toSafeNonNegInt(st.peakContextStage);
    st.peakContextStage = pcs > 0 ? pcs : null;
  } else {
    st.peakContextStage = null;
  }
  // Safe migration defaults for optional/newer fields
  if (!Array.isArray(st.lastCascade)) st.lastCascade = [];
  if (!Array.isArray(st.playedScenarios)) st.playedScenarios = [];
  if (!Array.isArray(st.playedSkills)) st.playedSkills = [];
  if (!Array.isArray(st.levelLog)) st.levelLog = [];
  if (!Array.isArray(st.runLog)) st.runLog = [];
  if (!Array.isArray(st.moveHistory)) st.moveHistory = [];
  if (!Array.isArray(st.handSlots)) st.handSlots = [];
  if (!Array.isArray(st.shelf.denisBombs)) st.shelf.denisBombs = [];
  if (!Array.isArray(st.shelf.archCandidates)) st.shelf.archCandidates = [];
  if (!Array.isArray(st.shelf.collectedRetroChips)) st.shelf.collectedRetroChips = st.shelf.retroChips.slice();
  if (st.mission.pendingWayfinderChoice !== undefined && st.mission.pendingWayfinderChoice !== null) {
    const pwc = st.mission.pendingWayfinderChoice;
    const wfMap = st.shelf.wayfinderMap;
    if (
      !isPlainObject(pwc)
      || !Array.isArray(pwc.options)
      || pwc.options.length === 0
      || !isPlainObject(wfMap)
      || !Array.isArray(wfMap.tickets)
    ) {
      return null;
    }
    const unresolvedBranchIds = new Set(
      wfMap.tickets
        .filter((tk) => isPlainObject(tk) && typeof tk.id === 'string' && tk.id.length > 0 && !tk.resolved)
        .map((tk) => tk.id),
    );
    const allOptionsValid = pwc.options.every(
      (opt) => isPlainObject(opt)
        && typeof opt.id === 'string' && opt.id.length > 0
        && typeof opt.branchId === 'string' && unresolvedBranchIds.has(opt.branchId),
    );
    if (!allOptionsValid) return null;
  }
  const patchLegacyMsgDesc = (desc) => {
    if (!isPlainObject(desc) || typeof desc.key !== 'string') return;
    if (desc.key === 'notice_clear_lost_compact' || desc.key === 'notice_compact_early') {
      const hasAsyncSenior = Array.isArray(st.shelf.retroChips) && st.shelf.retroChips.includes('async_senior');
      const smartMax = Math.min((st.mission && st.mission.smartZoneOverride) || 100, hasAsyncSenior ? 85 : 100);
      const fallbackMinK = Math.min(85, Math.max(60, smartMax - 5));
      if (!isPlainObject(desc.params)) desc.params = {};
      if (desc.params.minK === undefined) desc.params.minK = fallbackMinK;
    }
  };
  patchLegacyMsgDesc(st.lastConsequence);
  if (Array.isArray(st.events)) {
    for (const ev of st.events) {
      if (isPlainObject(ev)) patchLegacyMsgDesc(ev.consequence);
    }
  }
  if (!isPlainObject(st.synergyState)) st.synergyState = { usesThisStage: {}, triggeredThisStep: [] };
  if (!isPlainObject(st.settings)) st.settings = { hideBadgesFromAct1: false };
  if (typeof st.hardcoreQualified !== 'boolean') {
    st.hardcoreQualified = Boolean(st.settings.hideBadgesFromAct1);
  }
  st.repoHealth = Math.max(0, Math.min(100, Math.round(st.repoHealth)));
  st.maxRepoHealth = Math.max(1, Math.min(100, Math.round(st.maxRepoHealth)));
  st.hoursLeft = Math.max(0, Math.round(st.hoursLeft));
  st.hoursLimit = Math.max(1, Math.round(st.hoursLimit));
  st.contextK = Math.max(0, Math.round(st.contextK));
  st.score = Math.round(st.score);

  try {
    if (typeof GAME_RULES.reconcileSavedPersona === 'function') {
      GAME_RULES.reconcileSavedPersona(st);
    }
    normalizeLegacySavedStatePortraits(st);
    if (GAME_RULES.status(st) !== 'playing') return null;
    if (st.handSlots.length === 0 && typeof GAME_RULES.syncHandSlots === 'function') {
      GAME_RULES.syncHandSlots(st);
    }
    // Dry-run view model generation so incomplete/corrupt saves never throw during boot render!
    getViewModel(st);
  } catch {
    return null;
  }
  return st;
}

function buildBossHijackHint() {
  return {
    level: 2,
    actionId: 'boss_guard',
    speaker: 'matt',
    emotion: 'boss',
    isHijack: true,
    bark: t('boss_whisper_hijack_bark'),
    text: t('boss_whisper_hijack_text'),
  };
}

function enforceMonotonicCleanRunForfeit(target, sourceState = null) {
  if (!isPlainObject(target)) return target;
  return preserveMonotonicRunFlags(target, sourceState);
}

function isSameCampaignIdentity(a, b) {
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  return Number(a.seed) === Number(b.seed)
    && (Number(a.campaignRunCount) || 0) === (Number(b.campaignRunCount) || 0);
}

function loadSavedCampaign() {
  const data = loadJson(CAMPAIGN_SAVE_KEY, null);
  if (!isPlainObject(data) || (data.version !== 3 && data.version !== 4 && data.version !== 5)) return null;
  if (isPlainObject(data.state) && data.state.practiceMode) {
    clearSavedCampaign();
    return null;
  }
  let migrated = null;
  try {
    migrated = GAME_RULES.migrateSavedCampaign(data, {forPlay:true});
  } catch {
    clearSavedCampaign();
    return null;
  }
  if (!migrated) return null;
  const validState = validateAndMigrateSavedState(migrated.state);
  if (!validState) return null;
  const validEntry = migrated.levelEntrySnapshot ? validateAndMigrateSavedState(migrated.levelEntrySnapshot) : null;
  const entry = validEntry || validState;
  enforceMonotonicCleanRunForfeit(validState, entry);
  enforceMonotonicCleanRunForfeit(entry, validState);
  return {
    ...migrated,
    version: 5,
    stageRebuilt: Boolean(migrated.stageRebuilt),
    migratedFromLegacy: Boolean(migrated.migratedFromLegacy),
    showMigrationNotice: Boolean(migrated.showMigrationNotice),
    state: validState,
    levelEntrySnapshot: entry,
  };
}

function clearSavedCampaign() {
  if (isResetGenerationStale()) return;
  try {
    localStorage.removeItem(CAMPAIGN_SAVE_KEY);
  } catch { /* ignore */ }
}

function loadActiveMode() {
  const mode = loadJson(ACTIVE_MODE_KEY, null);
  return (mode === 'campaign' || mode === 'run' || mode === 'daily') ? mode : null;
}

function saveActiveMode(mode) {
  if (isolatedSession || (mode === 'campaign' && campaignAutosaveBlocked)) return;
  if (mode !== 'campaign' && mode !== 'run' && mode !== 'daily') return;
  saveJson(ACTIVE_MODE_KEY, mode);
}

function loadSavedFreeRun() {
  const data = loadJson(RUN_SAVE_KEY, null);
  if (data === null) return null;
  if (!isPlainObject(data) || data.version !== 1 || !isPlainObject(data.state) || !data.state.run || !data.state.run.active) {
    clearSavedFreeRun();
    showCorruptSaveNotice('run');
    return null;
  }
  const validState = validateAndMigrateSavedState(data.state);
  if (!validState || !validState.run || !validState.run.active) {
    clearSavedFreeRun();
    showCorruptSaveNotice('run');
    return null;
  }
  return {
    ...data,
    state: validState,
  };
}

function clearSavedFreeRun() {
  try {
    localStorage.removeItem(RUN_SAVE_KEY);
  } catch { /* ignore */ }
}

function generateSessionId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function readRawStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function captureSessionBaseline(key, rawValue = readRawStorage(key)) {
  activeSessionBaselineKey = key;
  activeSessionBaselineRaw = rawValue;
}

function clearSessionBaseline() {
  activeSessionBaselineKey = null;
  activeSessionBaselineRaw = null;
}

function isCrossTabSaveConflict(rawValue, key) {
  if (rawValue === null) {
    return activeSessionRev > 0 || (activeSessionBaselineKey === key && activeSessionBaselineRaw !== null);
  }
  let incoming = null;
  try {
    incoming = JSON.parse(rawValue);
  } catch {
    return true;
  }
  if (!isPlainObject(incoming)) return true;
  if (incoming.writerId === TAB_WRITER_ID) return false;
  if (activeSessionRev === 0) {
    return !(activeSessionBaselineKey === key && rawValue === activeSessionBaselineRaw);
  }
  if (incoming.sessionId && activeSessionId && incoming.sessionId !== activeSessionId) return true;
  if (!incoming.sessionId && activeSessionId) return true;
  return (Number(incoming.rev) || 0) >= activeSessionRev;
}

function canMutateSessionKey(key) {
  if (staleSession) return false;
  const rawNow = readRawStorage(key);
  if (activeSessionBaselineKey === key && rawNow === activeSessionBaselineRaw) {
    return true;
  }
  if (rawNow === null) {
    if (activeSessionRev === 0 && activeSessionBaselineKey !== key) return true;
    staleSession = true;
    return false;
  }
  if (isCrossTabSaveConflict(rawNow, key)) {
    staleSession = true;
    return false;
  }
  return true;
}

function loadSavedDaily(todayIso = getTodayDateStr()) {
  const data = loadJson(DAILY_SAVE_KEY, null);
  if (!isPlainObject(data) || data.version !== 1) return null;
  const actualToday = getTodayDateStr();
  const storedDate = typeof data.dateStr === 'string' ? normalizeDailyDate(data.dateStr) : '';
  if (!storedDate || storedDate !== todayIso) {
    if (storedDate && storedDate < actualToday) clearSavedDaily();
    return null;
  }
  if (!isPlainObject(data.state) || !data.state.daily || !data.state.daily.active) return null;
  const stateDate = normalizeDailyDate(data.state.daily.dateStr);
  if (stateDate !== todayIso) {
    if (stateDate && stateDate < actualToday) clearSavedDaily();
    return null;
  }
  const validState = validateAndMigrateSavedState(data.state);
  if (!validState || !validState.daily || !validState.daily.active) return null;
  return {
    ...data,
    state: validState,
  };
}

function clearSavedDaily() {
  try {
    localStorage.removeItem(DAILY_SAVE_KEY);
  } catch { /* ignore */ }
}

function showStorageQuotaWarning() {
  const notice = pickLocaleCopy({
    en: {
      stamp: 'STORAGE',
      text: 'Could not save progress to browser storage (quota full). Play continues in memory and will retry saving on the next move.',
    },
    zh: {
      stamp: '存档',
      text: '无法将进度写入浏览器存储（空间已满）。当前对局仍在内存中继续，下一步将自动重试保存。',
    },
    ru: {
      stamp: 'СОХРАНЕНИЕ',
      text: 'Не удалось записать сохранение в браузер (нехватка места). Партия продолжается в памяти — мы повторим сохранение на следующем ходе.',
    },
  });
  showNoticeToast(notice.stamp, notice.text, { tone: 'tradeoff', durationMs: 6000 });
}

function showCorruptSaveNotice(mode) {
  const notice = pickLocaleCopy({
    en: {
      stamp: 'SAVE RESET',
      text: `Detected a damaged ${mode === 'run' ? 'Free Run' : (mode === 'daily' ? 'Daily Grill' : 'Ship Week')} save snapshot. Started a clean run.`,
    },
    zh: {
      stamp: '存档已重置',
      text: `检测到损坏的${mode === 'run' ? '自由局' : (mode === 'daily' ? '每日拷问' : '上线周')}存档快照，已为你开启全新对局。`,
    },
    ru: {
      stamp: 'СНИМОК СБРОШЕН',
      text: `Обнаружено повреждённое сохранение ${mode === 'run' ? 'Свободного забега' : (mode === 'daily' ? 'Гриля дня' : 'кампании')}. Запущена чистая партия.`,
    },
  });
  showNoticeToast(notice.stamp, notice.text, { tone: 'tradeoff', durationMs: 5500 });
}

function showStaleSessionNotice(mode) {
  if (!ui.mobileToast) return;
  const notice = pickLocaleCopy({
    en: {
      stamp: 'ANOTHER TAB',
      msg: 'Progress was updated in another tab. Saving from this tab is paused to avoid rolling back progress.',
      btnText: 'Load latest',
    },
    zh: {
      stamp: '其他标签页',
      msg: '进度已在其他标签页更新。为避免覆盖最新进度，当前标签页已暂停自动保存。',
      btnText: '加载最新进度',
    },
    ru: {
      stamp: 'ДРУГАЯ ВКЛАДКА',
      msg: 'Прогресс обновлён в другой вкладке. Запись из этой вкладки остановлена, чтобы не откатить прогресс.',
      btnText: 'Загрузить актуальное',
    },
  });
  const { stamp, msg, btnText } = notice;
  ui.mobileToast.dataset.tone = 'tradeoff';
  ui.mobileToast.dataset.systemNotice = '1';
  ui.mobileToast.innerHTML =
    `<div class="mtoast-head">`
    + `<span class="mtoast-stamp">${escapeHtml(stamp)}</span>`
    + `<button type="button" id="stale-session-reload-btn" class="ga-button tab-btn">${escapeHtml(btnText)}</button>`
    + `</div>`
    + `<p class="mtoast-text">${escapeHtml(msg)}</p>`;
  ui.mobileToast.hidden = false;
  clearTimeout(mobileToastTimer);
  const reloadBtn = ui.mobileToast.querySelector('#stale-session-reload-btn');
  if (reloadBtn) {
    reloadBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      hideMobileToast();
      if (mode === 'campaign') resumeSavedCampaign();
      else if (mode === 'run') resumeSavedFreeRun();
      else if (mode === 'daily') resumeSavedDaily();
    });
  }
}

function persistActiveState() {
  if (isResetGenerationStale()) return;
  if (isolatedSession || !kernel.S || (kernel.S.boss && kernel.S.boss.active)) return;
  const S = kernel.S;
  const st = G.status();
  if (S.run && S.run.active) {
    if (!canMutateSessionKey(RUN_SAVE_KEY)) {
      showStaleSessionNotice('run');
      return;
    }
    if (st !== 'playing') {
      clearSavedFreeRun();
      activeSessionId = null;
      activeSessionRev = 0;
      clearSessionBaseline();
      storageSaveWarning = false;
      return;
    }
    const snapshot = G.snapshot();
    if (!snapshot) return;
    if (!activeSessionId) activeSessionId = generateSessionId();
    const nextRev = activeSessionRev + 1;
    const ok = saveJson(RUN_SAVE_KEY, {
      version: 1,
      sessionId: activeSessionId,
      writerId: TAB_WRITER_ID,
      rev: nextRev,
      state: snapshot,
      hintsUsed,
      runHintsUsed,
      fridayMilestoneRecorded,
      overtime8MilestoneRecorded,
      earnedTrophies: lastRunEarnedTrophies.slice(),
    });
    if (!ok) {
      storageSaveWarning = true;
      showStorageQuotaWarning();
      return;
    }
    storageSaveWarning = false;
    activeSessionRev = nextRev;
    captureSessionBaseline(RUN_SAVE_KEY);
    saveActiveMode('run');
    return;
  }
  if (S.daily && S.daily.active) {
    const today = getTodayDateStr();
    if (normalizeDailyDate(S.daily.dateStr) !== today) return;
    if (!canMutateSessionKey(DAILY_SAVE_KEY)) {
      showStaleSessionNotice('daily');
      return;
    }
    if (st !== 'playing') {
      clearSavedDaily();
      activeSessionId = null;
      activeSessionRev = 0;
      clearSessionBaseline();
      storageSaveWarning = false;
      return;
    }
    const snapshot = G.snapshot();
    if (!snapshot) return;
    if (!activeSessionId) activeSessionId = generateSessionId();
    const nextRev = activeSessionRev + 1;
    const ok = saveJson(DAILY_SAVE_KEY, {
      version: 1,
      sessionId: activeSessionId,
      writerId: TAB_WRITER_ID,
      rev: nextRev,
      dateStr: today,
      state: snapshot,
      hintsUsed,
      runHintsUsed,
    });
    if (!ok) {
      storageSaveWarning = true;
      showStorageQuotaWarning();
      return;
    }
    storageSaveWarning = false;
    activeSessionRev = nextRev;
    captureSessionBaseline(DAILY_SAVE_KEY);
    saveActiveMode('daily');
    return;
  }
  if (campaignAutosaveBlocked) return;
  if (!canMutateSessionKey(CAMPAIGN_SAVE_KEY)) {
    showStaleSessionNotice('campaign');
    return;
  }
  if (st === 'won') {
    clearSavedCampaign();
    activeSessionId = null;
    activeSessionRev = 0;
    clearSessionBaseline();
    storageSaveWarning = false;
    return;
  }
  const storedCampaign = loadJson(CAMPAIGN_SAVE_KEY, null);
  const storedForfeited = Boolean(
    isPlainObject(storedCampaign)
    && isSameCampaignIdentity(storedCampaign.state, kernel.S)
    && (
      storedCampaign.state.hardcoreQualified === false
      || (isPlainObject(storedCampaign.levelEntrySnapshot) && storedCampaign.levelEntrySnapshot.hardcoreQualified === false)
    ),
  );
  if (storedForfeited) {
    enforceMonotonicCleanRunForfeit(kernel.S, { hardcoreQualified: false });
  }
  let state;
  let savedEntry = levelEntrySnapshot;
  if (st === 'lost' && levelEntrySnapshot) {
    const retryState = JSON.parse(JSON.stringify(levelEntrySnapshot));
    preserveMonotonicRunFlags(retryState, kernel.S, {
      recordRetry: true,
      retryStageNum: kernel.S && kernel.S.mission ? kernel.S.mission.num : 1,
    });
    state = retryState;
    savedEntry = retryState;
  } else {
    if (levelEntrySnapshot) {
      enforceMonotonicCleanRunForfeit(levelEntrySnapshot, kernel.S);
    }
    state = st === 'lost' ? levelEntrySnapshot : G.snapshot();
  }
  if (!state) return;
  enforceMonotonicCleanRunForfeit(state, kernel.S);
  if (!activeSessionId) activeSessionId = generateSessionId();
  const nextRev = activeSessionRev + 1;
  const ok = saveJson(CAMPAIGN_SAVE_KEY, {
    version: 5,
    sessionId: activeSessionId,
    writerId: TAB_WRITER_ID,
    rev: nextRev,
    state,
    levelEntrySnapshot: savedEntry || state,
    hintsUsed,
    runHintsUsed,
  });
  if (!ok) {
    storageSaveWarning = true;
    showStorageQuotaWarning();
    return;
  }
  storageSaveWarning = false;
  activeSessionRev = nextRev;
  captureSessionBaseline(CAMPAIGN_SAVE_KEY);
  saveActiveMode('campaign');
}

function persistCampaign() {
  persistActiveState();
}

function resetRunUIState(nextHintsUsed = 0, nextRunHintsUsed = nextHintsUsed) {
  currentRunToken += 1;
  hintData = null;
  activeMattPokeIndex = null;
  hintsUsed = nextHintsUsed;
  runHintsUsed = nextRunHintsUsed;
  victoryRecordedForRun = false;
  lastRunEarnedTrophies = [];
  mobileFocusedAction = null;
  mobileCommitInFlight = false;
  stage1FirstFileId = null;
  closeMobileSheet();
}

function hasSeenSideModeBridge(modeId) {
  if (!VALID_SIDE_BRIDGE_MODES.includes(modeId)) return true;
  if (seenSideModeBridge.has(modeId)) return true;
  const fresh = loadMetaFromStorage();
  for (const m of fresh.seenSideModeBridge) seenSideModeBridge.add(m);
  return seenSideModeBridge.has(modeId);
}

function markSideModeBridgeSeen(modeId) {
  if (!VALID_SIDE_BRIDGE_MODES.includes(modeId)) return;
  if (!seenSideModeBridge.has(modeId)) {
    seenSideModeBridge.add(modeId);
    saveMeta({ seenSideModeBridge: [...seenSideModeBridge] });
  }
}

function renderSideModeBridgeModal() {
  if (!ui.sideModeBridgeModal || !activeSideModeBridgeMode) return;
  const m = activeSideModeBridgeMode;
  const isBossMode = m === 'boss';
  const titleKey = isBossMode
    ? 'sideModeBridgeBossTitle'
    : (m === 'daily' ? 'sideModeBridgeDailyTitle' : 'sideModeBridgeRunTitle');
  const leadKey = isBossMode
    ? 'sideModeBridgeBossLead'
    : (m === 'daily' ? 'sideModeBridgeDailyLead' : 'sideModeBridgeRunLead');
  const bulletsKey = isBossMode ? 'sideModeBridgeBossBullets' : 'sideModeBridgeRogueliteBullets';
  const bullets = getLocaleEntry(currentLocale, bulletsKey);

  ui.sideModeBridgeModal.dataset.bridgeMode = m;
  if (ui.sideModeBridgeBadge) ui.sideModeBridgeBadge.textContent = t('sideModeBridgeBadge');
  if (ui.sideModeBridgeTitle) ui.sideModeBridgeTitle.textContent = t(titleKey);
  if (ui.sideModeBridgeLead) ui.sideModeBridgeLead.textContent = t(leadKey);
  if (ui.sideModeBridgeList) {
    const items = Array.isArray(bullets) ? bullets : [];
    ui.sideModeBridgeList.innerHTML = items.map((line) => `<li>${escapeHtml(line)}</li>`).join('');
  }
  if (ui.sideModeBridgeGo) ui.sideModeBridgeGo.textContent = t('sideModeBridgeGo');
}

function maybeOpenSideModeBridge(modeId) {
  if (!VALID_SIDE_BRIDGE_MODES.includes(modeId)) return false;
  if (fastMode || activeDuelChallenge) return false;
  if (query.has('challenge') || query.has('duel') || query.get('codex') === '1') return false;
  if (hasSeenSideModeBridge(modeId)) return false;
  activeSideModeBridgeMode = modeId;
  renderSideModeBridgeModal();
  setModal('side-mode-bridge');
  return true;
}

function isMainCampaignState(S) {
  return Boolean(
    S
    && !(S.run && S.run.active)
    && !(S.daily && S.daily.active)
    && !(S.boss && S.boss.active)
  );
}

function startDailyGrill(dateStr = null, { keepDuel = false, isolated = false } = {}) {
  const targetDate = parseStrictDailyDate(dateStr) || getTodayDateStr();
  const today = getTodayDateStr();
  if (!keepDuel) {
    activeDuelChallenge = null;
  }
  const isArchive = targetDate !== today;
  isolatedSession = Boolean(isolated || isArchive || activeDuelChallenge);
  activeSessionId = !isolatedSession ? generateSessionId() : null;
  activeSessionRev = 0;
  if (!isolatedSession) captureSessionBaseline(DAILY_SAVE_KEY);
  else clearSessionBaseline();
  staleSession = false;
  fridayMilestoneRecorded = false;
  overtime8MilestoneRecorded = false;
  const info = getDailyInfo(targetDate);
  const rng = makeRng(info.seed);
  const next = {
    _rng: rng.state,
    seed: info.seed,
    turn: 0,
    log: [],
    ...GAME_RULES.makeDailyState(info.dateStr, { rand: () => rng.rand() }, {
      hideBadgesFromAct1: true,
    }),
  };
  next._rng = rng.state;
  activeModal = null;
  activeComic = null;
  activeTour = null;
  restoreTourMobileShelf();
  ui.comicOverlay.hidden = true;
  ui.tourOverlay.hidden = true;
  resetRunUIState();
  G.restore(next);
  levelEntrySnapshot = G.snapshot();
  persistActiveState();
  syncDOM();
  maybeOpenSideModeBridge('daily');
}

function startBossFight(customSeed = null) {
  activeDuelChallenge = null;
  isolatedSession = true;
  activeSessionId = null;
  activeSessionRev = 0;
  clearSessionBaseline();
  staleSession = false;
  fridayMilestoneRecorded = false;
  overtime8MilestoneRecorded = false;
  const s = ((customSeed ?? generateFreshRunSeed()) >>> 0) || 42;
  const rng = makeRng(s);
  const next = {
    _rng: rng.state,
    seed: s,
    turn: 0,
    log: [],
    ...GAME_RULES.makeBossState(s, { rand: () => rng.rand() }, {
      hideBadgesFromAct1: meta.hideBadgesFromAct1,
      campaignSummary: meta.lastCampaignSummary,
    }),
  };
  next._rng = rng.state;
  unlockStrip('strip_boss_matt_intro');
  for (const id of loadStringArray(SEEN_STRIPS_KEY, [])) seenStrips.add(id);
  activeMattPokeIndex = null;
  lastBossExchangeSeq = -1;
  lastBossPhase = 0;
  if (bossPhaseBannerTimer) {
    clearTimeout(bossPhaseBannerTimer);
    bossPhaseBannerTimer = null;
  }
  activeModal = null;
  activeComic = null;
  activeTour = null;
  restoreTourMobileShelf();
  ui.comicOverlay.hidden = true;
  ui.tourOverlay.hidden = true;
  resetRunUIState();
  const alreadySeenBossIntro = seenStrips.has('strip_boss_matt_intro');
  const shouldShowBossIntro = Boolean(!fastMode && !alreadySeenBossIntro);
  if (fastMode && !alreadySeenBossIntro) {
    markStripSeen('strip_boss_matt_intro');
  }
  if (!shouldShowBossIntro) {
    soundEngine.playCue('boss_round');
  }
  G.restore(next);
  levelEntrySnapshot = G.snapshot();
  syncDOM();
  if (shouldShowBossIntro) {
    openComicStrip('strip_boss_matt_intro', { isRewatch: false });
  } else {
    maybeOpenSideModeBridge('boss');
  }
}

const MATT_POKE_STAMP_KEYS = [
  'matt_poke_stamp_1', 'matt_poke_stamp_2', 'matt_poke_stamp_3', 'matt_poke_stamp_4', 'matt_poke_stamp_5',
];
const MATT_POKE_BARK_KEYS = [
  'matt_poke_bark_1', 'matt_poke_bark_2', 'matt_poke_bark_3', 'matt_poke_bark_4', 'matt_poke_bark_5',
];
const MATT_POKE_KEYS = [
  'matt_poke_1', 'matt_poke_2', 'matt_poke_3', 'matt_poke_4', 'matt_poke_5',
  'matt_poke_6', 'matt_poke_7', 'matt_poke_8', 'matt_poke_9', 'matt_poke_10',
  'matt_poke_11', 'matt_poke_12', 'matt_poke_13', 'matt_poke_14', 'matt_poke_15',
  'matt_poke_16', 'matt_poke_17', 'matt_poke_18', 'matt_poke_19', 'matt_poke_20',
  'matt_poke_21', 'matt_poke_22', 'matt_poke_23', 'matt_poke_24', 'matt_poke_25',
  'matt_poke_26', 'matt_poke_27', 'matt_poke_28', 'matt_poke_29', 'matt_poke_30',
];
const MATT_POKE_LOOP_START = 25;

function getMattPokeStage(idx) {
  if (idx < 5) return 0;
  if (idx < 12) return 1;
  if (idx < 20) return 2;
  if (idx < 25) return 3;
  return 4;
}

function renderMattPokeIntoNews(idx) {
  const safeIdx = Math.max(0, Math.min(MATT_POKE_KEYS.length - 1, idx));
  const stageIdx = getMattPokeStage(safeIdx);
  ui.news.classList.remove('is-stage-summary');
  ui.news.removeAttribute('data-ga-confirmed');
  ui.news.dataset.tone = 'tradeoff';
  ui.news.dataset.rolledBack = 'false';
  renderPortraitInto(ui.newsPortrait, 'matt', 'skeptic');
  ui.newsStamp.textContent = t(MATT_POKE_STAMP_KEYS[stageIdx]);
  ui.newsBark.textContent = t(MATT_POKE_BARK_KEYS[stageIdx]);
  ui.newsConsequence.textContent = t(MATT_POKE_KEYS[safeIdx]);
  renderCascadeChips(ui.newsCascade, []);
}

function handleMattPortraitPoke(container) {
  if (!container || activeModal || activeComic || activeTour || G.status() !== 'playing') return;
  if (kernel.S && kernel.S.boss && kernel.S.boss.active) return;
  const key = container.dataset.portraitKey || '';
  if (!key.startsWith('matt:')) return;
  mattPokeCount += 1;
  const total = MATT_POKE_KEYS.length;
  const loopLen = total - MATT_POKE_LOOP_START;
  activeMattPokeIndex = mattPokeCount <= total
    ? mattPokeCount - 1
    : MATT_POKE_LOOP_START + ((mattPokeCount - 1 - MATT_POKE_LOOP_START) % loopLen);
  hintData = null;
  soundEngine.playClick();
  renderMattPokeIntoNews(activeMattPokeIndex);
  if (!fastMode && !reducedMotion.matches) {
    container.classList.remove('is-poked');
    void container.offsetWidth;
    container.classList.add('is-poked');
    container.addEventListener('animationend', () => container.classList.remove('is-poked'), { once: true });
  }
}

function generateFreshRunSeed() {
  return (((Date.now() & 0xfffff) ^ Math.floor(Math.random() * 0xfffff)) >>> 0) || 101;
}

function startFreeRun(customSeed = null, personaId = null, { allowDuelPersona = false, keepDuel = false, isolated = false } = {}) {
  const chosenPersona = personaId || meta.selectedPersona || 'default';
  const personaObj = PERSONAS.find((p) => p.id === chosenPersona);
  const unlocked = Boolean(personaObj && isPersonaUnlocked(personaObj));
  const finalPersonaId = personaObj && (unlocked || allowDuelPersona) ? personaObj.id : 'default';
  if (unlocked) {
    saveMeta({ selectedPersona: finalPersonaId });
  }
  const s = ((customSeed ?? generateFreshRunSeed()) >>> 0) || 1;
  if (!keepDuel && !(activeDuelChallenge && activeDuelChallenge.mode === 'run' && Number(s) === Number(activeDuelChallenge.seed) && finalPersonaId === (activeDuelChallenge.personaId || 'default'))) {
    activeDuelChallenge = null;
  }
  isolatedSession = Boolean(isolated || activeDuelChallenge);
  activeSessionId = !isolatedSession ? generateSessionId() : null;
  activeSessionRev = 0;
  if (!isolatedSession) captureSessionBaseline(RUN_SAVE_KEY);
  else clearSessionBaseline();
  staleSession = false;
  fridayMilestoneRecorded = false;
  overtime8MilestoneRecorded = false;
  const rng = makeRng(s);
  const next = {
    _rng: rng.state,
    seed: s,
    turn: 0,
    log: [],
    ...GAME_RULES.makeRunState(s, { rand: () => rng.rand() }, {
      hideBadgesFromAct1: meta.hideBadgesFromAct1,
      personaId: finalPersonaId,
    }),
  };
  next._rng = rng.state;
  activeModal = null;
  activeComic = null;
  activeTour = null;
  restoreTourMobileShelf();
  ui.comicOverlay.hidden = true;
  ui.tourOverlay.hidden = true;
  resetRunUIState();
  G.restore(next);
  levelEntrySnapshot = G.snapshot();
  persistActiveState();
  syncDOM();
  maybeOpenSideModeBridge('run');
}

function startFreshCampaign(seed, { incrementRun = false, skipRecordPlayed = false, allowAutosave = true, stageIndex = null, fromLevelsMenu = false } = {}) {
  campaignAutosaveBlocked = !allowAutosave;
  activeDuelChallenge = null;
  isolatedSession = false;
  activeSessionId = generateSessionId();
  activeSessionRev = 0;
  staleSession = false;
  storageSaveWarning = false;
  fridayMilestoneRecorded = false;
  overtime8MilestoneRecorded = false;
  if (!skipRecordPlayed && kernel.S && Array.isArray(kernel.S.playedScenarios)) {
    recordPlayedScenarios(kernel.S.playedScenarios);
  }
  if (incrementRun) {
    saveMeta({ campaignRunCount: (Number(meta.campaignRunCount) || 0) + 1 });
  }
  if (allowAutosave) {
    clearSavedCampaign();
    captureSessionBaseline(CAMPAIGN_SAVE_KEY, null);
  } else clearSessionBaseline();
  activeModal = null;
  activeComic = null;
  activeSceneState = null;
  resetRunUIState();

  const s = (seed >>> 0) || 1;
  const rng = makeRng(s);
  const next = {
    _rng: rng.state,
    seed: s,
    turn: 0,
    log: [],
    ...GAME_RULES.makeCampaignState(s, { rand: () => rng.rand() }, {
      stageIndex: stageIndex ?? 0,
      campaignRunCount: stageIndex === null ? meta.campaignRunCount : 0,
      recentScenarios: meta.recentScenarios,
      hideBadgesFromAct1: meta.hideBadgesFromAct1,
    }),
  };
  next._rng = rng.state;
  G.restore(next);
  levelEntrySnapshot = G.snapshot();
  persistCampaign();
  if (stageIndex === null) maybeOpenStripForCurrentState();
  if (fromLevelsMenu && !activeComic) maybeOpenSceneForCurrentState({ allowLevelQuery: true });
}

function resumeSavedCampaign() {
  const rawBeforeLoad = readRawStorage(CAMPAIGN_SAVE_KEY);
  const saved = loadSavedCampaign();
  if (!saved) return false;
  try {
    campaignAutosaveBlocked = false;
    activeDuelChallenge = null;
    isolatedSession = false;
    const hasStoredSessionId = typeof saved.sessionId === 'string' && saved.sessionId.length > 0;
    activeSessionId = hasStoredSessionId ? saved.sessionId : generateSessionId();
    activeSessionRev = hasStoredSessionId ? Math.max(1, Number(saved.rev) || 1) : 0;
    captureSessionBaseline(CAMPAIGN_SAVE_KEY, rawBeforeLoad);
    staleSession = false;
    storageSaveWarning = false;
    fridayMilestoneRecorded = false;
  overtime8MilestoneRecorded = false;
    activeModal = null;
    activeComic = null;
    resetRunUIState(
      Number(saved.hintsUsed) || 0,
      saved.runHintsUsed != null ? (Number(saved.runHintsUsed) || 0) : (Number(saved.hintsUsed) || 0),
    );
    levelEntrySnapshot = isPlainObject(saved.levelEntrySnapshot) ? saved.levelEntrySnapshot : saved.state;
    enforceMonotonicCleanRunForfeit(levelEntrySnapshot, saved.state);
    enforceMonotonicCleanRunForfeit(saved.state, levelEntrySnapshot);
    migrationNoticeVisible = Boolean(saved.migratedFromLegacy && saved.showMigrationNotice);
    G.restore(saved.state);
    if (saved.migratedFromLegacy) {
      // Keep the old snapshot until an explicit progress reset. The normal
      // session revision check still fences stale tabs on the active slot.
      if (rawBeforeLoad) {
        try { localStorage.setItem(CAMPAIGN_BACKUP_KEY,rawBeforeLoad); }
        catch { showStorageQuotaWarning(); }
      }
      persistCampaign();
    }
    saveActiveMode('campaign');
    syncDOM();
    if (
      isMainCampaignState(kernel.S)
      && kernel.S.mission && kernel.S.mission.num === 1
      && kernel.S.turn === 0
    ) {
      maybeOpenStripForCurrentState();
      if (!activeComic && seenStrips.has('strip_act1_open')) {
        const view = getViewModel(kernel.S, currentLocale);
        if (shouldAutoStartSpotlightTour('strip_act1_open', false, false, view)) {
          startSpotlightTour();
        }
      }
    }
    return true;
  } catch {
    clearSavedCampaign();
    return false;
  }
}

function restoreSavedSession(saved, mode, clearFn, rawBeforeLoad = null) {
  if (!saved) return false;
  try {
    activeDuelChallenge = null;
    isolatedSession = false;
    const saveKey = mode === 'run' ? RUN_SAVE_KEY : DAILY_SAVE_KEY;
    const hasStoredSessionId = typeof saved.sessionId === 'string' && saved.sessionId.length > 0;
    activeSessionId = hasStoredSessionId ? saved.sessionId : generateSessionId();
    activeSessionRev = hasStoredSessionId ? Math.max(1, Number(saved.rev) || 1) : 0;
    captureSessionBaseline(saveKey, rawBeforeLoad);
    staleSession = false;
    fridayMilestoneRecorded = mode === 'run' ? Boolean(saved.fridayMilestoneRecorded) : false;
    overtime8MilestoneRecorded = mode === 'run' ? Boolean(saved.overtime8MilestoneRecorded) : false;
    activeModal = null;
    activeComic = null;
    activeTour = null;
    restoreTourMobileShelf();
    ui.comicOverlay.hidden = true;
    ui.tourOverlay.hidden = true;
    resetRunUIState(
      Number(saved.hintsUsed) || 0,
      saved.runHintsUsed != null ? (Number(saved.runHintsUsed) || 0) : (Number(saved.hintsUsed) || 0),
    );
    G.restore(saved.state);
    if (mode === 'run') {
      lastRunEarnedTrophies = migrateTrophyIds(sanitizeStringArray(saved.earnedTrophies));
    }
    levelEntrySnapshot = G.snapshot();
    saveActiveMode(mode);
    syncDOM();
    return true;
  } catch {
    clearFn();
    return false;
  }
}

function resumeSavedFreeRun() {
  const rawBeforeLoad = readRawStorage(RUN_SAVE_KEY);
  return restoreSavedSession(loadSavedFreeRun(), 'run', clearSavedFreeRun, rawBeforeLoad);
}

function resumeSavedDaily(todayIso = getTodayDateStr()) {
  const rawBeforeLoad = readRawStorage(DAILY_SAVE_KEY);
  return restoreSavedSession(loadSavedDaily(todayIso), 'daily', clearSavedDaily, rawBeforeLoad);
}

function resumeLastActiveMode() {
  const lastMode = loadActiveMode();
  if (lastMode === 'run' && resumeSavedFreeRun()) return true;
  if (lastMode === 'daily' && resumeSavedDaily()) return true;
  if (resumeSavedCampaign()) return true;
  return false;
}

function chooseCampaignStage(stageIndex, seed, { fromLevelsMenu = false } = {}) {
  const saved = loadSavedCampaign();
  if (saved?.state.mission.num === stageIndex + 1 && saved.state.campaignVersion === 3) {
    if (isMainCampaignState(kernel.S) && !campaignAutosaveBlocked && !isolatedSession && kernel.S.mission.num === stageIndex + 1 && G.status() === 'playing') {
      setModal(null);
    } else resumeSavedCampaign();
    if (fromLevelsMenu && kernel.S && kernel.S.turn === 0 && !activeComic) {
      maybeOpenSceneForCurrentState({ allowLevelQuery: true });
    }
    return;
  }
  requestFreshCampaign(seed, {stageIndex, skipRecordPlayed: true, fromLevelsMenu});
}

function hasCampaignProgressState(S) {
  if (!isMainCampaignState(S)) return false;
  if (GAME_RULES.status(S) === 'won') return false;
  return Boolean(
    (S.mission && S.mission.num > 1)
    || (Number(S.stagesCleared) || 0) > 0
    || (Number(S.turn) || 0) > 0,
  );
}

function getCampaignProtectionInfo() {
  const saved = loadSavedCampaign();
  const savedHasProgress = Boolean(saved && hasCampaignProgressState(saved.state));
  const savedNum = savedHasProgress ? saved.state.mission.num : 0;
  const S = kernel.S;
  const liveHasProgress = Boolean(S && isMainCampaignState(S) && G.status() !== 'won' && hasCampaignProgressState(S));
  const liveNum = liveHasProgress ? S.mission.num : 0;
  return {
    hasProgress: savedHasProgress || liveHasProgress,
    stageNum: Math.max(savedNum, liveNum),
  };
}

function applyConfirmModalCopy(pending) {
  if (!pending) return;
  if (ui.confirmTitle) ui.confirmTitle.textContent = t(pending.titleKey || 'confirmTitle', pending.titleParams || {});
  if (ui.confirmText) ui.confirmText.textContent = t(pending.textKey || 'confirmNewCampaign', pending.textParams || {});
  if (ui.confirmYes) ui.confirmYes.textContent = t(pending.yesKey || 'confirmYes');
  if (ui.confirmNo) ui.confirmNo.textContent = t(pending.noKey || 'confirmNo');
}

function openConfirmModal({ titleKey, titleParams = {}, textKey, textParams = {}, yesKey = 'confirmYes', noKey = 'confirmNo', run }) {
  pendingConfirm = { titleKey, titleParams, textKey, textParams, yesKey, noKey, run };
  applyConfirmModalCopy(pendingConfirm);
  setModal('confirm');
}

function hasUnsavedIsolatedProgress() {
  const S = kernel.S;
  if (!isolatedSession || !S || G.status() !== 'playing') return false;
  const isDuelOrArchive = Boolean(
    activeDuelChallenge
    || (S.daily && S.daily.active && normalizeDailyDate(S.daily.dateStr) !== getTodayDateStr())
  );
  if (!isDuelOrArchive) return false;
  return Boolean(
    S.turn > 0
    || S.stagesCleared > 0
    || (S.run && S.run.active && (S.run.phase !== 'map' || (Array.isArray(S.run.completedNodes) && S.run.completedNodes.length > 0)))
  );
}

function guardIsolatedLeave(action) {
  if (!hasUnsavedIsolatedProgress()) {
    action();
    return;
  }
  openConfirmModal({
    titleKey: 'confirmLeaveIsolatedTitle',
    textKey: 'confirmLeaveIsolated',
    yesKey: 'confirmLeaveYes',
    noKey: 'confirmStay',
    run: action,
  });
}

function requestFreshCampaign(seed, opts = {}) {
  const { hasProgress, stageNum } = getCampaignProtectionInfo();
  const isCampaignWon = Boolean(G.status() === 'won' && isMainCampaignState(kernel.S));
  const isStage1Defeat = Boolean(
    G.status() === 'lost'
    && isMainCampaignState(kernel.S)
    && Number((kernel.S && kernel.S.mission && kernel.S.mission.num) || 1) === 1,
  );
  if (!hasProgress || isCampaignWon || isStage1Defeat) {
    startFreshCampaign(seed, opts);
    return;
  }
  openConfirmModal({
    titleKey: 'confirmTitle',
    textKey: opts.stageIndex == null ? 'confirmNewCampaign' : 'confirmStageStart',
    textParams: { n: stageNum, target: (opts.stageIndex ?? 0) + 1 },
    yesKey: opts.stageIndex == null ? 'confirmYes' : 'confirmStageBtn',
    noKey: 'confirmNo',
    run: () => startFreshCampaign(seed, opts),
  });
}

// =========================================================
// COMIC STRIPS (5 MILESTONES, ANTI-BOREDOM RULES)
// =========================================================
const EPILOGUE_PANEL3_ART = {
  architect: 'assets/cutscenes/strip_victory_epilogue-p3-architect.webp',
  night_sprinter: 'assets/cutscenes/strip_victory_epilogue-p3-night_sprinter.webp',
  adrenaline_firefighter: 'assets/cutscenes/strip_victory_epilogue-p3-adrenaline_firefighter.webp',
  king_of_duct_tape: 'assets/cutscenes/strip_victory_epilogue-p3-king_of_duct_tape.webp',
};

function buildComicPanels(stripId, archetypeId = 'architect') {
  const stripDict = dict.strips && dict.strips[stripId];
  if (!stripDict) return null;
  const panels = (stripDict.panels || []).map((p) => ({
    ...p,
    imgUrl: `assets/cutscenes/${stripId}-p${p.num}.webp`,
  }));
  if (stripId === 'strip_victory_epilogue' && kernel.S?.mission.release?.decision?.outcome) {
    const end=getViewModel(kernel.S,currentLocale).campaign.ending;
    const art=['lena-pitch','bot-smart','denis-respect','matt-approve'];
    return {stripId,title:end.title,day:stripDict.day,panels:end.comic.map(({speaker,text},i)=>({
      num:i+1,imgUrl:'assets/characters/'+art[i]+'.webp',caption:t('speaker_'+speaker),
      bubbles:[{speaker,text,tail:'center'}],
    }))};
  }
  if (stripId === 'strip_victory_epilogue' && stripDict.endings) {
    const endKey = stripDict.endings[archetypeId] ? archetypeId : 'architect';
    const ep = stripDict.endings[endKey];
    panels.push({
      ...ep,
      imgUrl: EPILOGUE_PANEL3_ART[endKey] || EPILOGUE_PANEL3_ART.architect,
    });
  }
  return {
    stripId,
    title: stripDict.title || stripId,
    day: stripDict.day || '',
    panels,
  };
}

function openComicStrip(stripId, { archetypeId = 'architect', isRewatch = false, fromGallery = false, autoOpened = false, suppressCue = false } = {}) {
  const data = buildComicPanels(stripId, archetypeId);
  if (!data || !data.panels.length) return;
  unlockStrip(stripId);
  activeComic = {
    ...data,
    archetypeId,
    isRewatch,
    fromGallery: Boolean(fromGallery),
    currentIdx: isRewatch ? data.panels.length - 1 : 0,
  };
  if (!autoOpened && !suppressCue) {
    soundEngine.playCue('comic');
  }
  renderComicOverlay();
  syncAudioMood();
  syncDialogFocusAndInert();
  syncArtStageSnapshot();
  resetIdle();
}

function shouldAutoStartSpotlightTour() {
  // ADR 0010: Play-first onboarding — 4-step Spotlight Tour never auto-starts after strip_act1_open;
  // remains available on demand from Rules (#guide-tour-btn) in both ship_week_v2 and roguelite_v1.
  return false;
}

function closeComicStrip() {
  if (!activeComic) return;
  const closedStripId = activeComic.stripId;
  const wasRewatch = Boolean(activeComic.isRewatch);
  const wasFromGallery = Boolean(activeComic.fromGallery);
  markStripSeen(closedStripId);
  activeComic = null;
  ui.comicOverlay.hidden = true;
  syncAudioMood();
  syncDOM();
  if (!wasRewatch && closedStripId === 'strip_victory_epilogue' && G.status() === 'won') {
    playVictory(getViewModel(kernel.S, currentLocale), false);
  } else if (!wasRewatch) playTeamPose(ui.missionPortrait);
  if (closedStripId === 'strip_boss_matt_intro' && !wasRewatch) {
    soundEngine.playCue('boss_round');
    if (!wasFromGallery && kernel.S && kernel.S.boss && kernel.S.boss.active) {
      maybeOpenSideModeBridge('boss');
    }
  }
}

// =========================================================
// INTERACTIVE 4-STEP SPOTLIGHT TOUR (MATT)
// =========================================================
function canRunBoardTour(view) {
  if (!view || view.status !== 'playing') return false;
  if (view.boss && view.boss.active) return false;
  if (view.run && view.run.active && view.run.phase !== 'stage') return false;
  if (!ui.board || !ui.objects || ui.board.hidden || ui.objects.hidden) return false;
  return true;
}

const TOUR_TARGETS = ['#mission-callout', '#bot-world', '#shelf-space', '#objects'];

function getTourSteps(view = null) {
  const policy = (view && view.policy) || (kernel.S ? getModePolicy(kernel.S) : MODE_POLICIES.ship_week_v2);
  if (policy && policy.focusedTable) {
    const v2 = getLocaleEntry(currentLocale, 'tourStepsV2');
    if (Array.isArray(v2) && v2.length > 0) {
      return v2.map((step, idx) => ({ ...step, target: step.target || TOUR_TARGETS[idx] || '#objects' }));
    }
  }
  const fromCatalog = getLocaleEntry(currentLocale, 'tourSteps');
  if (Array.isArray(fromCatalog) && fromCatalog.length > 0) {
    return fromCatalog;
  }
  return Array.isArray(dict.tourSteps) ? dict.tourSteps : [];
}

function resolveTourStepTarget(step) {
  if (!step || !step.target) return null;
  if (step.target === '#bot-world' && window.innerWidth <= 780) {
    return '#stack-space';
  }
  return step.target;
}

function resolveTourStepText(step) {
  if (!step) return '';
  if (window.innerWidth <= 780 && typeof step.mobileText === 'string' && step.mobileText) {
    return step.mobileText;
  }
  return step.text || '';
}

function startSpotlightTour() {
  const view = kernel.S ? getViewModel(kernel.S, currentLocale) : null;
  if (!canRunBoardTour(view)) return;
  const steps = getTourSteps(view).filter((step) => {
    const sel = resolveTourStepTarget(step);
    const el = sel ? document.querySelector(sel) : null;
    if (!el || el.hidden) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
  if (!steps.length) return;
  hideCardInfo();
  activeModal = null;
  activeTour = { steps, currentIdx: 0 };
  syncDOM();
  renderTourStep();
  ui.tourNext.focus();
}

function closeSpotlightTour() {
  if (!activeTour) return;
  markTourSeen();
  activeTour = null;
  restoreTourMobileShelf();
  ui.tourOverlay.hidden = true;
  syncAudioMood();
  syncDOM();
  if (window.innerWidth <= 780 && window.scrollY > 0) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

function advanceTourStep(delta = 1) {
  if (!activeTour) return;
  const next = activeTour.currentIdx + delta;
  if (next < 0) return;
  if (next >= activeTour.steps.length) {
    closeSpotlightTour();
    return;
  }
  activeTour.currentIdx = next;
  soundEngine.playClick();
  renderTourStep();
}

function positionTourElements() {
  if (!activeTour) return;
  const view = kernel.S ? getViewModel(kernel.S, currentLocale) : null;
  if (!canRunBoardTour(view)) {
    closeSpotlightTour();
    return;
  }
  const step = activeTour.steps[activeTour.currentIdx];
  const targetSel = resolveTourStepTarget(step);
  const target = targetSel ? document.querySelector(targetSel) : null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 6;
  const margin = 8;

  let r = null;
  if (target && !target.hidden) {
    const rect = target.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      r = rect;
    }
  }
  if (!r) {
    closeSpotlightTour();
    return;
  }

  const spotTop = Math.max(4, Math.min(vh - 40, r.top - pad));
  const spotLeft = Math.max(4, Math.min(vw - 40, r.left - pad));
  const spotRight = Math.min(vw - 4, r.right + pad);
  const spotBottom = Math.min(vh - 4, r.bottom + pad);
  const spotW = Math.max(36, spotRight - spotLeft);
  const spotH = Math.max(36, spotBottom - spotTop);

  ui.tourSpotlight.style.top = `${Math.round(spotTop)}px`;
  ui.tourSpotlight.style.left = `${Math.round(spotLeft)}px`;
  ui.tourSpotlight.style.width = `${Math.round(spotW)}px`;
  ui.tourSpotlight.style.height = `${Math.round(spotH)}px`;

  // ADR 0005 / ADR 0009: For tall left-column anchors (#bot-world on desktop or 92px #stack-space flask on mobile),
  // place #tour-card to the right (spotRight + 14) with >= 8px margin and zero overlap.
  const isMobileStackTarget = Boolean(targetSel === '#stack-space' && vw <= 780);
  const availRightMob = Math.floor(vw - (spotRight + 14) - margin);
  if (isMobileStackTarget && availRightMob >= 200) {
    ui.tourCard.style.maxWidth = `${availRightMob}px`;
  } else {
    ui.tourCard.style.maxWidth = '';
  }

  // Measure rendered card and clamp strictly inside viewport with 8px margin
  const measuredW = ui.tourCard.offsetWidth || Math.min(410, vw - margin * 2);
  const measuredH = ui.tourCard.offsetHeight || 195;
  const cardW = Math.min(measuredW, vw - margin * 2);
  const cardH = Math.min(measuredH, vh - margin * 2);

  const canPlaceRight = spotRight + 14 + cardW <= vw - margin;
  const isTallLeftTarget = (targetSel === '#bot-world' || targetSel === '#stack-space')
    || (spotLeft < vw * 0.35 && spotH > vh * 0.35);

  let cardLeft;
  let cardTop;
  if (isTallLeftTarget && canPlaceRight) {
    cardLeft = Math.max(margin, Math.min(vw - cardW - margin, spotRight + 14));
    cardTop = Math.max(margin, Math.min(vh - cardH - margin, isMobileStackTarget ? spotTop : (spotTop + spotH / 2 - cardH / 2)));
  } else if (spotBottom + 14 + cardH <= vh - margin) {
    cardLeft = Math.max(margin, Math.min(vw - cardW - margin, spotLeft + spotW / 2 - cardW / 2));
    cardTop = spotBottom + 14;
  } else if (spotTop - 14 - cardH >= margin) {
    cardLeft = Math.max(margin, Math.min(vw - cardW - margin, spotLeft + spotW / 2 - cardW / 2));
    cardTop = spotTop - 14 - cardH;
  } else if (canPlaceRight) {
    cardLeft = Math.max(margin, Math.min(vw - cardW - margin, spotRight + 14));
    cardTop = Math.max(margin, Math.min(vh - cardH - margin, spotTop + spotH / 2 - cardH / 2));
  } else {
    cardLeft = Math.max(margin, Math.min(vw - cardW - margin, spotLeft + spotW / 2 - cardW / 2));
    cardTop = spotTop >= vh - spotBottom ? margin : Math.max(margin, vh - cardH - margin);
  }
  cardTop = Math.max(margin, Math.min(vh - cardH - margin, cardTop));

  ui.tourCard.style.left = `${Math.round(cardLeft)}px`;
  ui.tourCard.style.top = `${Math.round(cardTop)}px`;
}

function renderTourStep() {
  if (!activeTour) {
    ui.tourOverlay.hidden = true;
    return;
  }
  const step = activeTour.steps[activeTour.currentIdx];
  const total = activeTour.steps.length;
  const cur = activeTour.currentIdx;

  syncTourMobileShelfForStep(step);

  ui.tourOverlay.hidden = false;
  renderPortraitInto(ui.tourPortrait, 'matt', 'explain');
  ui.tourCounter.textContent = t('tourStepOf', { n: cur + 1, total });
  ui.tourTitle.textContent = step.title;
  ui.tourText.textContent = resolveTourStepText(step);
  ui.tourPrev.disabled = cur <= 0;
  ui.tourNext.textContent = cur >= total - 1 ? t('tourDone') : t('tourNext');

  const targetSel = resolveTourStepTarget(step);
  const target = targetSel ? document.querySelector(targetSel) : null;
  if (target && typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  positionTourElements();
  syncAudioMood();
  syncDialogFocusAndInert();
  syncArtStageSnapshot();
  resetIdle();
}

function advanceComicPanel(delta = 1) {
  if (!activeComic) return;
  const next = activeComic.currentIdx + delta;
  if (next < 0) return;
  if (next >= activeComic.panels.length) {
    closeComicStrip();
    return;
  }
  activeComic.currentIdx = next;
  if (activeComic.stripId === 'strip_boss_matt_twist' && next === activeComic.panels.length - 1) {
    soundEngine.playCue('twist_crown');
  } else {
    soundEngine.playCue('comic');
  }
  renderComicOverlay();
  syncAudioMood();
}

function maybeOpenStripForCurrentState() {
  const S = kernel.S;
  if (!S || (S.run && S.run.active) || (S.daily && S.daily.active)) return;
  const view = getViewModel(S, currentLocale);
  const strip = view.campaign.activeStrip;
  if (!strip || !strip.id) return;
  unlockStrip(strip.id);

  // Strict anti-boredom auto-show rules: ONLY on first playthrough (checked against run's starting campaignRunCount, F4),
  // never in Free Run, Daily Grill, or fast mode!
  if (fastMode || query.has('level') || query.get('mode') === 'run' || query.get('mode') === 'daily') return;
  const runStartCount = Number(view.campaign.campaignRunCount ?? S.campaignRunCount ?? 0) || 0;
  if (runStartCount > 0) return;
  if (seenStrips.has(strip.id)) return;

  const arch = view.campaign.epilogue ? view.campaign.epilogue.id : 'architect';
  openComicStrip(strip.id, { archetypeId: arch, isRewatch: false, autoOpened: true });
}

// =========================================================
// OFFICE SCENE MODAL (СЦЕНКА · TICKET 06)
// =========================================================
function findSceneInView(view, { stageNum = null, sceneId = null, sceneIds = [] } = {}) {
  const scenes = view && view.project && Array.isArray(view.project.scenes) ? view.project.scenes : [];
  if (!scenes.length) return null;
  if (sceneId) {
    const exact = scenes.find((sc) => sc.id === sceneId);
    if (exact) return exact;
  }
  if (Array.isArray(sceneIds) && sceneIds.length) {
    for (const id of sceneIds) {
      const hit = scenes.find((sc) => sc.id === id);
      if (hit) return hit;
    }
  }
  if (stageNum != null) {
    const opener = scenes.find((sc) => sc.stage === stageNum && sc.isOpener);
    if (opener) return opener;
    const anyForStage = scenes.find((sc) => sc.stage === stageNum);
    if (anyForStage) return anyForStage;
  }
  return view.project.openerScene || null;
}

function renderSceneModal(view) {
  if (!ui.sceneModal || !activeSceneState || !view) return;
  const scene = findSceneInView(view, { stageNum: activeSceneState.stage, sceneId: activeSceneState.id });
  if (!scene) {
    activeSceneState = null;
    if (activeModal === 'scene') setModal(null);
    return;
  }
  ui.sceneModal.dataset.sceneId = scene.id;
  if (ui.sceneKicker) ui.sceneKicker.textContent = scene.kicker || '';
  if (ui.sceneTitle) ui.sceneTitle.textContent = scene.title || '';
  if (ui.sceneLocaleBtn) {
    updateLocaleButtons();
  }
  if (ui.sceneFootHint) ui.sceneFootHint.textContent = t('sceneFootHint');
  if (ui.sceneOkBtn) ui.sceneOkBtn.textContent = scene.cta || t('sceneCtaBoard');
  if (ui.sceneBody) {
    ui.sceneBody.innerHTML = (scene.lines || []).map((line) => {
      let avatarHtml = '';
      if (line.visual === 'bot-back') {
        avatarHtml = `<div class="dl-avatar is-bot-back" data-scene-visual="bot-back" aria-hidden="true"><span class="dl-bot-back-head"></span><span class="dl-bot-back-label">${escapeHtml(t('sceneBotBackLabel'))}</span></div>`;
      } else if (line.avatar) {
        avatarHtml = `<div class="dl-avatar" aria-hidden="true"><img src="${escapeHtml(line.avatar)}" alt="" width="58" height="58"></div>`;
      } else {
        avatarHtml = `<div class="dl-avatar is-initials" aria-hidden="true">${escapeHtml(line.initials || '•')}</div>`;
      }
      return `
        <div class="dialogue-line${line.right ? ' is-right' : ''}" data-speaker="${escapeHtml(line.author || '')}">
          ${avatarHtml}
          <div class="dl-bubble">
            <div class="dl-speaker">${escapeHtml(line.speaker || '')}</div>
            <p class="dl-text">${escapeHtml(line.text || '')}</p>
          </div>
        </div>`;
    }).join('');
  }
}

function openSceneModal(scene, { isManual = false, opener = null, returnToJournal = null } = {}) {
  if (!scene || !scene.id || !ui.sceneModal) return false;
  activeSceneState = {
    id: scene.id,
    stage: scene.stage,
    isManual: Boolean(isManual),
    returnToJournal: returnToJournal || null,
  };
  setModal('scene');
  if (opener instanceof HTMLElement && !returnToJournal) {
    lastFocusedEl = opener;
    lastFocusedMeta = captureControlDescriptor(opener);
  }
  return true;
}

function closeSceneModal() {
  if (activeModal !== 'scene') return;
  setModal(null);
}

function canAutoOpenScene({ allowLevelQuery = false } = {}) {
  const S = kernel.S;
  if (!S || !getModePolicy(S).projectHistory) return false;
  if ((S.run && S.run.active) || (S.daily && S.daily.active) || (S.boss && S.boss.active)) return false;
  if (G.status() !== 'playing') return false;
  if (fastMode || (!allowLevelQuery && query.has('level'))) return false;
  if (activeComic !== null || activeTour !== null || (activeModal !== null && activeModal !== 'scene')) return false;
  return true;
}

function maybeOpenSceneForCurrentState({ allowLevelQuery = false } = {}) {
  if (!canAutoOpenScene({ allowLevelQuery })) return false;
  const view = getViewModel(kernel.S, currentLocale);
  const scene = view.project && view.project.openerScene;
  if (!scene || !scene.id) return false;
  const replay = loadPlainObject(REPLAY_KEY);
  if (replay[`scene/${scene.id}`] === true) return false;
  return openSceneModal(scene, { isManual: false });
}

function maybeOpenPayoffScene(sceneId) {
  if (!sceneId || !canAutoOpenScene({ allowLevelQuery: true })) return false;
  const replay = loadPlainObject(REPLAY_KEY);
  if (replay[`scene/${sceneId}`] === true) return false;
  const view = getViewModel(kernel.S, currentLocale);
  const scene = view.project?.scenes?.find((sc) => sc.id === sceneId);
  if (!scene) return false;
  return openSceneModal(scene, { isManual: false });
}

function openSceneReplay({ stageNum = null, sceneId = null, sceneIds = [], opener = null } = {}) {
  if (!kernel.S || !getModePolicy(kernel.S).projectHistory) return false;
  const view = getViewModel(kernel.S, currentLocale);
  const scene = findSceneInView(view, { stageNum, sceneId, sceneIds });
  if (!scene) return false;
  let returnToJournal = null;
  if (journal && journal.open && journalMode === 'dossier') {
    returnToJournal = { tab: journalActiveTab, opener: journalOpener, stageNum };
    journalOpener = null;
    journal.close();
  }
  return openSceneModal(scene, { isManual: true, opener, returnToJournal });
}

window.__GA_REPLAY_SCENE__ = (detail) => openSceneReplay(detail || {});

function renderComicOverlay() {
  if (!activeComic) {
    ui.comicOverlay.hidden = true;
    return;
  }
  ui.comicOverlay.hidden = false;
  ui.comicDay.textContent = activeComic.day;
  ui.comicTitle.textContent = activeComic.title;
  const total = activeComic.panels.length;
  const cur = activeComic.currentIdx;
  ui.comicCounter.textContent = t('comicPanelOf', { n: cur + 1, total });
  ui.comicPrev.disabled = cur <= 0;
  const startWeek = activeComic.stripId === 'strip_act1_open' && !activeComic.fromGallery && !activeComic.isRewatch;
  const summary = activeComic.stripId === 'strip_victory_epilogue' && !activeComic.fromGallery && kernel.S?.mission.release?.decision;
  ui.comicNext.textContent = cur < total - 1 ? t('comicNext') : t(summary ? 'comicSummary' : startWeek ? 'comicStartWeek' : 'comicFinish');

  ui.comicPanels.innerHTML = '';
  ui.comicPanels.dataset.count = String(total);
  activeComic.panels.forEach((panel, idx) => {
    const card = document.createElement('article');
    card.className = 'comic-panel';
    if (idx === cur) card.classList.add('is-active');
    else if (idx > cur) card.classList.add('is-future');

    const art = document.createElement('div');
    art.className = 'comic-art-box';
    const numBadge = document.createElement('span');
    numBadge.className = 'comic-panel-num';
    numBadge.textContent = String(idx + 1);
    art.appendChild(numBadge);

    if (panel.slug) {
      const slugBox = document.createElement('span');
      slugBox.className = 'comic-slug-box';
      slugBox.textContent = panel.slug;
      art.appendChild(slugBox);
    }

    if (isAssetCoolingDown(panel.imgUrl)) {
      const wrap = document.createElement('div');
      wrap.style.width = '100%';
      wrap.style.height = '100%';
      wrap.innerHTML = makePanelFallbackSvg(panel);
      art.appendChild(wrap);
    } else {
      const mountPanelImg = (retryIdx) => {
        if (retryIdx > 0 && (!art.isConnected || !activeComic)) return;
        const prevImg = art.querySelector('img');
        if (prevImg) prevImg.remove();
        const img = document.createElement('img');
        img.alt = panel.caption || activeComic.title;
        img.decoding = 'async';
        img.onload = () => {
          assetFailUntil.delete(panel.imgUrl);
        };
        img.onerror = () => {
          if (!img.isConnected || !art.isConnected) return;
          if (retryIdx < ASSET_RETRY_DELAYS_MS.length) {
            setTimeout(() => mountPanelImg(retryIdx + 1), ASSET_RETRY_DELAYS_MS[retryIdx]);
            return;
          }
          markAssetCooldown(panel.imgUrl);
          img.remove();
          const wrap = document.createElement('div');
          wrap.style.width = '100%';
          wrap.style.height = '100%';
          wrap.innerHTML = makePanelFallbackSvg(panel);
          art.appendChild(wrap);
        };
        img.src = withRetryQuery(panel.imgUrl, retryIdx);
        art.appendChild(img);
      };
      mountPanelImg(0);
    }

    if (panel.sfx) {
      const sfxEl = document.createElement('span');
      sfxEl.className = 'comic-sfx-burst';
      sfxEl.setAttribute('aria-hidden', 'true');
      sfxEl.textContent = panel.sfx;
      art.appendChild(sfxEl);
    }

    const bubblesWrap = document.createElement('div');
    bubblesWrap.className = 'comic-bubbles';
    (panel.bubbles || []).forEach((b, bIdx) => {
      const bub = document.createElement('div');
      const tailPos = b.tail || 'left';
      bub.className = `speech-bubble speaker-${b.speaker}${bIdx === 0 ? ` has-tail tail-${tailPos}` : ''}`;
      const body = document.createElement('div');
      body.className = 'bubble-content';
      const speakerLabel = b.role
        ? `${t('speaker_' + b.speaker)} · ${b.role}`
        : t('speaker_' + b.speaker);
      body.innerHTML =
        `<span class="bubble-speaker">${escapeHtml(speakerLabel)}</span>`
        + `<p class="bubble-text">${escapeHtml(b.text)}</p>`;
      bub.append(body);
      bubblesWrap.appendChild(bub);
    });

    card.append(art, bubblesWrap);
    ui.comicPanels.appendChild(card);
  });
  const activePanelEl = ui.comicPanels.querySelector('.comic-panel.is-active');
  if (activePanelEl && typeof activePanelEl.scrollIntoView === 'function') {
    activePanelEl.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }
}

// =========================================================
// MOTION & ON-DEMAND 2D CANVAS VFX ENGINE (Ticket 08)
// =========================================================
function isMotionReduced() {
  return Boolean(fastMode || reducedMotion.matches);
}

const vfxEngine = new MotionVfxEngine(ui.canvas, {
  isReduced: () => isMotionReduced(),
  onReduced: () => syncReducedMotionAttr(),
});

const prefetchedAssets = [];
let lastVfxEvent = null;
let pendingHandDeal = false;
let activeVfxTimers = [];

const TEAM_POSES = {
  lena: ['pitch', 'skeptic', 'urgent', 'happy'],
  denis: ['cocky', 'rush', 'panic', 'respect'],
};
const activePortraits = new Map();

function playTeamPose(container) {
  const [actor, emotion] = (container.dataset.portraitKey || '').split(':');
  const pose = TEAM_POSES[actor]?.indexOf(emotion) ?? -1;
  if (pose >= 0) playPortrait(container, actor, pose);
}

// One short, interruptible beat per portrait. Keep the original WebP underneath
// for slow loads, sibling/SVG fallbacks and the static final frame.
function playPortrait(container, actor, pose, options = {}) {
  if (!container || isMotionReduced() || document.hidden) return;
  const img = container.querySelector('img');
  const key = container.dataset.portraitKey;
  if (!img || !key) return;
  const [speaker, emotion] = key.split(':');
  const url = `assets/characters/${speaker}-${emotion}.webp`;
  if (!key.endsWith(':' + url) || !img.src.split('?')[0].endsWith('/' + url)) return;

  activePortraits.get(container)?.();
  const layer = document.createElement('canvas');
  layer.setAttribute('aria-hidden', 'true');
  layer.className = 'portrait-motion';
  layer.dataset.beat = options.beat || emotion;
  const duration = options.duration || 1450;
  let frame, paint, start;
  function stop() {
    cancelAnimationFrame(frame);
    layer.remove();
    activePortraits.delete(container);
  }
  function tick(now) {
    if (container === ui.missionPortrait && (activeComic || activeModal)) return stop();
    if (!img.isConnected || container.dataset.portraitKey !== key || document.hidden || isMotionReduced()) {
      return stop();
    }
    start ??= now;
    const elapsed = now - start;
    if (elapsed >= duration || (options.idle && !boardAwake())) return stop();
    if (img.naturalWidth && !paint) {
      if (!isElementRendered(container) || elapsed > 400) return stop();
      const size = Math.ceil(Math.max(img.clientWidth, img.clientHeight) * Math.min(devicePixelRatio, 1.5));
      layer.width = layer.height = size;
      const ctx = layer.getContext('2d');
      if (!ctx) return stop();
      ctx.scale(size / 512, size / 512);
      paint = createPortraitPainter(ctx);
      container.appendChild(layer);
    }
    if (paint) {
      paint(actor, pose, elapsed, options);
      layer.style.opacity = String(Math.min(1, elapsed / 72, (duration - elapsed) / 180));
    }
    frame = requestAnimationFrame(tick);
  }
  stop.idle = options.idle;
  activePortraits.set(container, stop);
  frame = requestAnimationFrame(tick);
}

// Idle beats run once per pause. They never replace the result of a move.
let idleTimer, lastInput = 0, lastAmbience = -Infinity;
const gaze = { tracking: true, idle: true, focused: true, beat: 'look', duration: 880 };

function boardAwake() {
  return kernel.S && !document.hidden && !activeComic && !activeModal && !activeTour
    && !activeMobileSheet && !ui.stage.classList.contains('in-run-map')
    && !kernel.S.boss?.active && G.status() === 'playing' && ui.modalBackdrop.hidden;
}

function idleBeat(index) {
  if (!boardAwake() || isMotionReduced()) return;
  const S = kernel.S;
  const tired = S.shift === 'night';
  if (index === 0) {
    if (!activePortraits.has(ui.botPortrait) && S.zone.id === 'smart') {
      playPortrait(ui.botPortrait, 'bot', S.botEmotion === 'strained' ? 2 : 0,
        { idle: true, focused: true, tracking: true, beat: 'blink', duration: 650, tired });
    }
    if (performance.now() - lastAmbience > 30000 && !fastMode) {
      lastAmbience = performance.now();
      const cue = S.hoursLeft <= 2 ? 'desk_tick' : tired ? 'desk_night' : 'desk_cup';
      if (cue !== 'desk_cup' || ui.stage.dataset.friday !== '1') soundEngine.playCue(cue);
    }
    idleTimer = setTimeout(() => idleBeat(1), 6500);
  } else if (index === 1) {
    if (ui.missionPortrait.dataset.speaker === 'lena') {
      triggerOverlayAnim(ui.missionPortrait, 'is-checking-time', 1800);
    }
    const denis = isElementRendered(ui.denisHackPocket) ? ui.denisHackPocket : null;
    if (denis) triggerOverlayAnim(denis, 'is-sneaking', 1200);
    idleTimer = setTimeout(() => idleBeat(2), tired ? 3500 : 10500);
  } else if (S.zone.id === 'smart' && S.botEmotion !== 'strained') {
    playPortrait(ui.botPortrait, 'bot', 0, { beat: 'sleep', idle: true, focused: true, duration: 4100 });
  }
}

function resetIdle() {
  clearTimeout(idleTimer);
  const stop = activePortraits.get(ui.botPortrait);
  if (stop?.idle) stop();
  if (!document.hidden && !isMotionReduced()) idleTimer = setTimeout(() => idleBeat(0), 5500);
}

function glance(zone, event) {
  if (isMotionReduced() || !boardAwake() || kernel.S.zone.id === 'dumb') return;
  const current = activePortraits.get(ui.botPortrait);
  if (current && !current.idle) return;
  const danger = zone === 'dumb' || zone === 'risk' || kernel.S.botEmotion === 'strained';
  const beat = danger ? 'warning' : 'look';
  gaze.tired = kernel.S.shift === 'night';
  if (event) {
    const center = getElCenter(ui.botPortrait);
    gaze.look = Math.tanh((event.clientX - center.x) / (innerWidth * .48));
    gaze.gazeY = Math.tanh((event.clientY - center.y) / (innerHeight * .48));
  }
  if (current && gaze.beat === beat && ui.botPortrait.querySelector('[data-beat="' + beat + '"]')) return;
  gaze.beat = beat;
  playPortrait(ui.botPortrait, 'bot', danger ? 2 : 0, gaze);
}

document.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || isMotionReduced()) return;
  const card = event.target.closest?.('.playing-card');
  if (card && !card.disabled) {
    const box = card.parentElement.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    card.style.setProperty('--pitch', ((.5 - y) * 6).toFixed(2) + 'deg');
    card.style.setProperty('--yaw', ((x - .5) * 7).toFixed(2) + 'deg');
    card.style.setProperty('--shine', (x * 100).toFixed(1) + '%');
  }
  const now = performance.now();
  if (now - lastInput < 48) return;
  lastInput = now;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => idleBeat(0), 5500);
  glance(card?.querySelector('[data-forecast-zone]')?.dataset.forecastZone || ui.flaskGhost?.dataset.zone, event);
}, { passive: true });
for (const event of ['pointerdown', 'keydown', 'visibilitychange']) {
  document.addEventListener(event, resetIdle, true);
}

function clearVfxTimers() {
  stopEffects();
  clearTimeout(idleTimer);
  for (const stop of activePortraits.values()) stop();
  const pending = activeVfxTimers;
  activeVfxTimers = [];
  for (const entry of pending) {
    clearTimeout(entry.id);
    if (typeof entry.cleanup === 'function') {
      try { entry.cleanup(); } catch {}
    }
  }
}

function scheduleVfxTimer(fn, ms, cleanup = fn) {
  const entry = { id: 0, cleanup };
  entry.id = setTimeout(() => {
    activeVfxTimers = activeVfxTimers.filter((item) => item !== entry);
    fn();
  }, ms);
  activeVfxTimers.push(entry);
  return entry.id;
}

function syncReducedMotionAttr() {
  const red = isMotionReduced();
  document.documentElement.dataset.reduced = red ? '1' : '0';
  if (red) {
    clearVfxTimers();
    vfxEngine.clearAll();
  }
}

syncReducedMotionAttr();
if (typeof reducedMotion.addEventListener === 'function') {
  reducedMotion.addEventListener('change', syncReducedMotionAttr);
} else if (typeof reducedMotion.addListener === 'function') {
  reducedMotion.addListener(syncReducedMotionAttr);
}

function isElementRendered(el) {
  if (!el || !el.isConnected || el.hidden || el.closest('[hidden]')) return false;
  if (typeof getComputedStyle === 'function') {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
  }
  const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
  return Boolean(rect && rect.width > 0 && rect.height > 0);
}

function computeArtStageSnapshot() {
  const S = kernel.S;
  if (!S) return { version: 1, actors: [] };
  const isBoss = Boolean(S.boss && S.boss.active);
  const portraitEl = isBoss ? ui.bossPlayerPortrait : ui.botPortrait;
  if (!isElementRendered(portraitEl)) {
    return { version: 1, actors: [] };
  }
  const rect = portraitEl.getBoundingClientRect();
  return {
    version: 1,
    actors: [{
      id: 'agent-bot',
      x: Math.round(rect.left + rect.width / 2),
      y: Math.round(rect.top + rect.height / 2),
      w: Math.round(rect.width),
      h: Math.round(rect.height),
      pose: S.botEmotion || (isBoss ? 'focus' : 'smart'),
      visible: true,
    }],
  };
}

let lastArtStageSnapshot = { version: 1, actors: [] };
function syncArtStageSnapshot() {
  lastArtStageSnapshot = computeArtStageSnapshot();
  return lastArtStageSnapshot;
}

Object.defineProperty(window, '__GA_ART_STAGE__', {
  configurable: true,
  enumerable: true,
  get() {
    return computeArtStageSnapshot();
  },
});

window.__GA_VFX__ = {
  get rafId() { return vfxEngine.rafId; },
  get activeParticles() { return vfxEngine.particles.length; },
  get activeEffects() { return vfxEngine.activeEffectCount(); },
  get activeShakes() { return vfxEngine.shakes.map((s) => (s.el && s.el.id) || ''); },
  get isReducedMotion() { return isMotionReduced(); },
  get prefetched() { return [...prefetchedAssets]; },
  get dpr() { return vfxEngine.dpr; },
  get lastEvent() { return lastVfxEvent; },
  clearAll() {
    clearVfxTimers();
    vfxEngine.clearAll();
  },
};

window.__GA_SOUND__ = {
  get unlocked() { return soundEngine.unlocked; },
  get audioUnavailable() { return soundEngine.audioUnavailable; },
  get hasContext() { return Boolean(soundEngine.ctx); },
  get ctx() { return soundEngine.ctx; },
  get ctxState() { return soundEngine.ctx ? soundEngine.ctx.state : null; },
  get timer() { return soundEngine.timer; },
  get schedulerRunning() { return soundEngine.timer !== null; },
  get scheduleTicks() { return soundEngine._scheduleTicks; },
  get stepIndex() { return soundEngine.stepIndex; },
  get mood() { return soundEngine.mood; },
  get lastCueKind() { return soundEngine.lastCueKind; },
  set lastCueKind(val) { soundEngine.lastCueKind = val; },
  get _schedule() {
    const fn = soundEngine._schedule;
    return (...args) => fn.apply(soundEngine, args);
  },
  set _schedule(fn) { soundEngine._schedule = fn; },
  toggleMusic() { return soundEngine.toggleMusic(); },
  toggleSfx() { return soundEngine.toggleSfx(); },
  playCue(kind) { return soundEngine.playCue(kind); },
  get currentScene() { soundEngine._commitElapsedTransition(); return soundEngine.currentScene; },
  get pendingScene() { soundEngine._commitElapsedTransition(); return soundEngine.pendingScene; },
  get tempo() { soundEngine._commitElapsedTransition(); return soundEngine.tempo; },
  get targetTempo() { return soundEngine.targetTempo; },
  get paused() { return soundEngine.mood.paused; },
  get reading() { return soundEngine.mood.reading; },
  get masterMuted() { return soundEngine.masterMuted; },
  get musicEnabled() { return soundEngine.musicEnabled; },
  get sfxEnabled() { return soundEngine.sfxEnabled; },
  get musicVolume() { return soundEngine.musicVolume; },
  get sfxVolume() { return soundEngine.sfxVolume; },
  get musicFilterFreq() { return soundEngine.musicFilter ? soundEngine.musicFilter.frequency.value : null; },
  get musicBusGain() { return soundEngine.musicBus ? soundEngine.musicBus.gain.value : null; },
  get targetCutoff() { return soundEngine._computeBusTargets().targetCutoff; },
  get targetMusicGain() { return soundEngine._computeBusTargets().targetMusic; },
  get previewActive() { return soundEngine._isPreviewActive(); },
  get recentCues() { return soundEngine._recentCues.map((c) => c.kind); },
  clearRecentCues() { soundEngine._recentCues.length = 0; },
  engine: soundEngine,
};

function getElCenter(el, fallback = null) {
  if (el && typeof el.getBoundingClientRect === 'function') {
    const r = el.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) {
      return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
    }
  }
  if (fallback) return fallback;
  return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };
}

function triggerOverlayAnim(el, cls, durationMs) {
  if (!el || isMotionReduced()) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  scheduleVfxTimer(() => el.classList.remove(cls), durationMs);
}

function reactToMove(container, emotion, { clear, tornado, built, forgot, look = 0 }) {
  const beat = tornado || emotion === 'tornado' ? 'tornado'
    : clear ? 'clear' : emotion === 'strained' ? 'risk' : built ? 'built' : 'focus';
  const pose = { tornado: 3, risk: 2, clear: 1, built: 0, focus: 0 }[beat];
  playPortrait(container, 'bot', pose, { beat: forgot ? 'forgot' : beat, look, focused: beat === 'focus' });
}

function flashHealthDeltaBadge(deltaPct) {
  if (isMotionReduced() || !ui.stats || !deltaPct) return;
  const healthBtn = ui.stats.querySelector('.measure[data-stat-id="health"]');
  if (!healthBtn) return;
  healthBtn.querySelectorAll('.stat-delta-badge').forEach((el) => el.remove());
  const badge = document.createElement('span');
  badge.className = `stat-delta-badge ${deltaPct < 0 ? 'is-bad' : 'is-good'}`;
  badge.setAttribute('aria-hidden', 'true');
  badge.textContent = deltaPct < 0 ? `−${Math.abs(deltaPct)}%` : `+${deltaPct}%`;
  healthBtn.appendChild(badge);
  if (deltaPct < 0) triggerOverlayAnim(healthBtn, 'is-hit', 700);
  scheduleVfxTimer(() => badge.remove(), 1100);
}

function spreadHandNeighbors(hoverIdx) {
  if (!ui.handCards) return;
  const cards = ui.handCards.querySelectorAll('.playing-card');
  if (hoverIdx === null || isMotionReduced() || window.innerWidth <= 780) {
    cards.forEach((c) => c.removeAttribute('data-spread'));
    return;
  }
  cards.forEach((c) => {
    const idx = Number(c.dataset.cardIdx);
    if (idx === hoverIdx - 1) c.setAttribute('data-spread', '-1');
    else if (idx === hoverIdx + 1) c.setAttribute('data-spread', '1');
    else c.removeAttribute('data-spread');
  });
}

function animateCascadeStagger() {
  if (isMotionReduced() || !ui.newsCascade || ui.newsCascade.hidden) return;
  const pills = Array.from(ui.newsCascade.querySelectorAll('.cascade-chip-btn'));
  if (ui.newsCascade.querySelector('.chain-count')) connectCascade(ui.newsCascade);
  pills.forEach((pill, i) => {
    scheduleVfxTimer(() => {
      pill.classList.add('is-lit');
      scheduleVfxTimer(() => pill.classList.remove('is-lit'), 340);
    }, 50 + i * 105, () => pill.classList.remove('is-lit'));
  });
}

function orchestrateMoveVfx({
  actId,
  sourcePt,
  noisePt,
  removedNoiseK,
  subagentReviewApplied,
  jargonPt,
  prevShift,
  prevHealth,
  prevContextK,
  prevStackIds,
  stackLayers,
  prevShelfMap,
  prevTicketsDone,
  prevZone,
  prevRetroIds,
  view,
  S,
}) {
  const rolledBack = Boolean(view.feedback && view.feedback.rolledBack);
  const isTornado = Boolean(view.feedback && view.feedback.notice === 'tacticalTornado' && !rolledBack);
  if ((actId === 'implement' || actId === 'implement-spec') && view.feedback && view.feedback.ok && !isTornado && !rolledBack && ui.shelfItems) {
    const ticketsFocusEl = ui.shelfItems.querySelector('.shelf-card[data-shelf-id="tickets"]')
      || ui.shelfItems.querySelector('.shelf-card[data-shelf-id="wayfinder-map"]');
    if (ticketsFocusEl && ui.shelfItems.scrollHeight > ui.shelfItems.clientHeight + 1) {
      const sr = ui.shelfItems.getBoundingClientRect();
      const tr = ticketsFocusEl.getBoundingClientRect();
      if (tr.top < sr.top || tr.bottom > sr.bottom) {
        ui.shelfItems.scrollTop += (tr.top - sr.top) - 4;
      }
    }
  }
  if (document.hidden || isMotionReduced()) {
    lastVfxEvent = { type: 'reduced', actId };
    return;
  }

  const flaskEl = ui.flaskTube || ui.stackSpace;
  const flaskPt = getElCenter(flaskEl);
  const shelfPt = getElCenter(ui.shelfItems, getElCenter(ui.mobileShelfToggle, getElCenter(ui.shelfSpace)));
  const fromPt = sourcePt || getElCenter(ui.handCards || ui.objects);
  const nextHealth = (view.resources && typeof view.resources.repoHealth === 'number') ? view.resources.repoHealth : prevHealth;
  const hpDelta = nextHealth - prevHealth;
  const tokDelta = (view.resources ? view.resources.contextK : prevContextK) - prevContextK;

  const built = prevTicketsDone !== null && S.shelf.ticketsDoneCount > prevTicketsDone
    && view.feedback.ok && !rolledBack && !isTornado;
  const cleared = actId === 'clear' && !rolledBack && view.feedback.ok;
  if (isTornado) stackEffect(ui.flaskTube, 'vortex', stackLayers);
  else if (!rolledBack && view.feedback.ok && (actId === 'clear' || actId === 'compact')) {
    stackEffect(ui.flaskTube, actId, stackLayers);
  }
  if (sourcePt) vfxEngine.spawnRing(fromPt.x, fromPt.y, '#ffe174', 42, 185);
  reactToMove(ui.botPortrait, view.bot.emotion, {
    clear: cleared,
    // A ticket can be built between two clears. Only count this stage's successful clears.
    forgot: cleared && S.levelLog.slice(-3, -1).some(e => e.action === 'clear' && e.ok && !e.rolledBack),
    tornado: isTornado,
    built,
    look: Math.max(-1, Math.min(1, (fromPt.x - getElCenter(ui.botPortrait).x) / 240)),
  });
  if (prevZone !== S.zone.id) triggerOverlayAnim(ui.botZonePill, 'is-pop', 280);
  if (built) {
    const filled = ui.shelfItems.querySelectorAll('.shelf-progress i.is-filled');
    for (const [index, segment] of Array.from(filled).slice(prevTicketsDone).entries()) {
      segment.style.setProperty('--fill-delay', `${220 + 70 * index}ms`);
      triggerOverlayAnim(segment, 'is-new-ticket', 850);
    }
    if (!isElementRendered(ui.shelfItems)) triggerOverlayAnim(ui.mobileShelfToggle, 'is-received', 800);
  }

  // Pulse #news & pop Stage Moves counter on every non-reduced move
  if (ui.news) {
    triggerOverlayAnim(ui.news, 'is-move-pulse', 420);
    triggerOverlayAnim(ui.newsStamp, 'is-reviewed', 660);
  }
  if (ui.moveHistorySummary) {
    triggerOverlayAnim(ui.moveHistorySummary, 'is-bump', 280);
  }
  animateCascadeStagger();

  // Newly added stack blocks get 300ms squash-and-stretch landing
  const newStackEls = [];
  if (ui.stackBlocks) {
    for (const blkEl of ui.stackBlocks.querySelectorAll('.stack-block[data-block-id]')) {
      if (!prevStackIds.has(blkEl.dataset.blockId)) {
        newStackEls.push(blkEl);
        triggerOverlayAnim(blkEl, 'is-landing', 320);
      }
    }
  }
  if (newStackEls.length && !isTornado && actId !== 'compact') {
    triggerOverlayAnim(ui.flaskTube, 'is-settling', 420);
  }
  if (view.resources.zone.id === 'risk' && tokDelta > 0) triggerOverlayAnim(ui.flaskTube, 'is-rattling', 670);
  const landedStackPt = newStackEls.length
    ? getElCenter(newStackEls[newStackEls.length - 1], flaskPt)
    : flaskPt;

  // Detect newly committed or upgraded Repo Files (Manila folders) & Denis Bombs
  const changedFolders = [];
  let newBombEl = null;
  if (ui.shelfItems) {
    for (const item of (view.shelf || [])) {
      if (item.id.startsWith('chip-')) continue;
      const prevStatus = prevShelfMap.get(item.id);
      const isChanged = prevStatus === undefined || prevStatus !== item.status;
      if (!isChanged) continue;
      const folderEl = ui.shelfItems.querySelector(`.shelf-card[data-shelf-id="${CSS.escape(item.id)}"]`);
      if (!folderEl) continue;
      if (item.status === 'bomb') {
        newBombEl = folderEl;
      } else if (item.status === 'done' || (item.id === 'tickets' && prevStatus === undefined)) {
        changedFolders.push({ item, el: folderEl });
      }
    }
  }

  // Trigger isolated /retro slot sheen on newly installed or activated Env Guardrails
  const triggeredChipIds = new Set();
  for (const syn of (view.synergies || [])) {
    if (syn.triggeredThisStep || !prevRetroIds.has(syn.id)) {
      triggeredChipIds.add(syn.id);
    }
  }
  if (ui.shelfChips && triggeredChipIds.size > 0) {
    for (const chipId of triggeredChipIds) {
      const chipEl = ui.shelfChips.querySelector(`.retro-chip-pill[data-chip-id="${CSS.escape(chipId)}"]`);
      if (chipEl) {
        triggerOverlayAnim(chipEl, 'is-guardrail-triggered', 720);
        const cp = getElCenter(chipEl, shelfPt);
        vfxEngine.spawnBurst(cp.x, cp.y, { count: 12, kind: 'gold', speedMin: 40, speedMax: 130, gravity: 170 });
        if (isRetroChipSelectionId(actId)) {
          vfxEngine.spawnComicStamp(cp.x, cp.y - 22, t('vfxStampGuard'), '#ffe174', '#241f3a', 580);
        }
      }
    }
  }

  // Day -> Night transition beat + desk lamp cone + review scanner
  if (prevShift === 'day' && S.shift === 'night') {
    const deskPt = getElCenter(ui.deskWorld || ui.stage);
    vfxEngine.spawnComicStamp(deskPt.x, 76, t('vfxStampNight'), '#272044', '#ffe174', 640);
  }
  const hasCodeReviewCascade = Array.isArray(view.feedback && view.feedback.cascade)
    && view.feedback.cascade.includes('code-review');
  if ((actId === 'implement-spec' || actId === 'implement' || hasCodeReviewCascade) && view.feedback.ok && !isTornado) {
    triggerOverlayAnim(ui.reviewScanner, 'is-scanning', 640);
  }
  if ((actId === 'implement' || actId === 'implement-spec') && view.feedback.ok && !isTornado && !rolledBack && ui.shelfItems) {
    const ticketsFocusEl = ui.shelfItems.querySelector('.shelf-card[data-shelf-id="tickets"]')
      || ui.shelfItems.querySelector('.shelf-card[data-shelf-id="wayfinder-map"]');
    if (ticketsFocusEl) {
      if (ui.shelfItems.scrollHeight > ui.shelfItems.clientHeight + 1) {
        const sr = ui.shelfItems.getBoundingClientRect();
        const tr = ticketsFocusEl.getBoundingClientRect();
        if (tr.top < sr.top || tr.bottom > sr.bottom) {
          ui.shelfItems.scrollTop += (tr.top - sr.top) - 4;
        }
      }
      triggerOverlayAnim(ticketsFocusEl, 'is-tickets-focus', 900);
    }
  }

  // 1) TACTICAL TORNADO (> 145k): shake ONLY #bot-world (8px, <=1°, 280ms, hit-stop 60ms)
  if (isTornado) {
    lastVfxEvent = { type: 'tornado', actId };
    vfxEngine.triggerHitStop(60);
    vfxEngine.shakeElement(ui.botWorld, 8, 280, -1, 1);
    const riskMax = (view.resources && view.resources.riskMax) || 145;
    vfxEngine.spawnRing(flaskPt.x, flaskPt.y - 26, '#ff5c62', 84, 340);
    vfxEngine.spawnBurst(flaskPt.x, flaskPt.y - 20, { count: 24, kind: 'crimson', speedMin: 90, speedMax: 260, gravity: 220 });
    vfxEngine.spawnBurst(flaskPt.x, flaskPt.y - 20, { count: 12, kind: 'gold', speedMin: 80, speedMax: 210, gravity: 190 });
    vfxEngine.spawnComicStamp(flaskPt.x + 18, flaskPt.y - 44, t('vfxStampTornado', { k: riskMax }), '#d93842', '#ffffff', 800);
    if (hpDelta < 0) flashHealthDeltaBadge(hpDelta);
    return;
  }

  // 2) PHASE BOUNDARY: /clear (emerald wave 420ms strictly in .bot-world + 1.4s Repo Files highlight)
  if (actId === 'clear' && !rolledBack) {
    lastVfxEvent = { type: 'clear', actId };
    triggerOverlayAnim(ui.clearSweepOverlay, 'is-sweeping', 440);
    vfxEngine.triggerHitStop(45);
    vfxEngine.spawnBurst(flaskPt.x, flaskPt.y, { count: 20, kind: 'dotMint', speedMin: 60, speedMax: 210, gravity: -90 });
    const clearStamp = ui.flaskTube?.clientWidth < 100 && window.innerWidth <= 780 ? '0k' : t('vfxStampClear');
    vfxEngine.spawnComicStamp(flaskPt.x, flaskPt.y - 22, clearStamp, '#3be0b2', '#102923', 680);
    if (ui.shelfSpace) {
      triggerOverlayAnim(ui.shelfSpace, 'is-persisted-glow', 1400);
    }
    if (ui.shelfItems) {
      ui.shelfItems.querySelectorAll('.shelf-card:is(.status-done, .status-active)').forEach((folderEl, i) => {
        folderEl.style.setProperty('--safe-delay', `${160 + Math.min(i, 7) * 80}ms`);
        triggerOverlayAnim(folderEl, 'is-safe-pulse', 1400);
      });
    }
    return;
  }

  // 3) PHASE BOUNDARY: /compact (280ms press jaws + 5px .bot-world recoil + dust)
  if (actId === 'compact' && !rolledBack) {
    lastVfxEvent = { type: 'compact', actId };
    triggerOverlayAnim(ui.compactJawTop, 'is-crushing', 320);
    triggerOverlayAnim(ui.compactJawBot, 'is-crushing', 320);
    vfxEngine.triggerHitStop(45);
    vfxEngine.shakeElement(ui.botWorld, 5, 220, 1, 0.6);
    vfxEngine.spawnBurst(flaskPt.x, flaskPt.y, { count: 16, kind: 'dotSmoke', speedMin: 45, speedMax: 155, gravity: 40 });
    vfxEngine.spawnComicStamp(flaskPt.x, flaskPt.y - 18, t('vfxStampCompact'), '#e89b2c', '#191224', 700);
    return;
  }

  // 4) PHASE BOUNDARY: Subagent (mini-drone carrying noise block — only on actual offload or review reduction)
  const subagentSucceeded = actId === 'subagent'
    && !rolledBack
    && S.lastNotice !== 'subagentUnneeded'
    && (!view.feedback || view.feedback.ok !== false)
    && (removedNoiseK > 0 || Boolean(subagentReviewApplied));
  if (subagentSucceeded) {
    const stampText = removedNoiseK > 0
      ? t('vfxStampSubagent', { k: removedNoiseK })
      : t('vfxStampSubagentReview');
    lastVfxEvent = { type: 'subagent', actId, stamp: stampText };
    const targetPt = noisePt || flaskPt;
    const outPt = { x: targetPt.x + 140, y: Math.max(44, targetPt.y - 90) };
    vfxEngine.triggerHitStop(45);
    vfxEngine.spawnDroneMission(fromPt, targetPt, outPt, {
      onGrab: () => {
        vfxEngine.spawnBurst(targetPt.x, targetPt.y, { count: 12, kind: 'dotMint', speedMin: 50, speedMax: 150, gravity: 80 });
        vfxEngine.spawnComicStamp(targetPt.x + 26, targetPt.y - 16, stampText, '#56c2d6', '#10242c', 640);
      },
      onReturn: () => {
        vfxEngine.spawnRing(targetPt.x, targetPt.y, '#56c2d6', 44, 240);
      },
    });
    return;
  }

  // 5) PHASE BOUNDARY: /handoff (comic envelope + stamp)
  if (actId === 'handoff' && !rolledBack) {
    lastVfxEvent = { type: 'handoff', actId };
    const targetK = (view.resources && view.resources.contextK) || 18;
    vfxEngine.triggerHitStop(45);
    vfxEngine.spawnArcProjectile(fromPt, flaskPt, {
      color: '#fffdf4',
      style: 'envelope',
      durationMs: 300,
      lift: 64,
      onArrive: () => {
        triggerOverlayAnim(ui.clearSweepOverlay, 'is-sweeping', 420);
        vfxEngine.spawnBurst(flaskPt.x, flaskPt.y, { count: 14, kind: 'purple', speedMin: 55, speedMax: 155, gravity: 110 });
        vfxEngine.spawnComicStamp(flaskPt.x + 16, flaskPt.y - 24, t('vfxStampHandoff', { k: targetK }), '#9b82f3', '#ffffff', 680);
      },
    });
    return;
  }

  // 6) MICRO-SCENE: Denis Hack -> Bomb (crimson-gold lightning + Bomb folder slams in)
  if (actId === 'denis_hack' && !rolledBack) {
    lastVfxEvent = { type: 'denis_hack', actId };
    const targetPt = noisePt || flaskPt;
    vfxEngine.triggerHitStop(45);
    if (hpDelta < 0) flashHealthDeltaBadge(hpDelta);
    vfxEngine.spawnArcProjectile(fromPt, targetPt, {
      style: 'lightning',
      durationMs: 240,
      lift: 45,
      onArrive: () => {
        vfxEngine.spawnBurst(targetPt.x, targetPt.y, { count: 14, kind: 'purple', speedMin: 65, speedMax: 195, gravity: 140 });
      },
    });
    const bombEl = newBombEl || (ui.shelfItems && ui.shelfItems.querySelector('.shelf-card.status-bomb'));
    if (bombEl) {
      triggerOverlayAnim(bombEl, 'is-bomb-slam', 380);
    }
    const bombPt = getElCenter(bombEl, shelfPt);
    vfxEngine.spawnRing(bombPt.x, bombPt.y, '#ff5c62', 52, 280);
    vfxEngine.spawnBurst(bombPt.x, bombPt.y, { count: 14, kind: 'crimson', speedMin: 55, speedMax: 175, gravity: 200 });
    vfxEngine.spawnComicStamp(bombPt.x, bombPt.y - 20, t('vfxStampBomb'), '#b81d26', '#ffffff', 720);
    return;
  }

  // 7) MICRO-SCENE: /wait-what (emerald arc + dissolve jargon + clarity stamp)
  if (actId === 'wait-what' && view.feedback.ok && !rolledBack) {
    lastVfxEvent = { type: 'wait-what', actId };
    const targetPt = jargonPt || flaskPt;
    const stampTxt = tokDelta < 0
      ? t('vfxStampWaitWhatDelta', { k: Math.abs(tokDelta) })
      : t('vfxStampWaitWhat');
    vfxEngine.spawnArcProjectile(fromPt, targetPt, {
      color: '#3be0b2',
      label: '/wait-what',
      durationMs: 250,
      lift: 68,
      onArrive: () => {
        vfxEngine.spawnRing(targetPt.x, targetPt.y, '#3be0b2', 50, 260);
        vfxEngine.spawnBurst(targetPt.x, targetPt.y, { count: 14, kind: 'emerald', speedMin: 55, speedMax: 175, gravity: 120 });
        vfxEngine.spawnComicStamp(targetPt.x + 22, targetPt.y - 16, stampTxt, '#3be0b2', '#102923', 660);
      },
    });
    return;
  }

  // 8) /implement-spec fan-out: 2 mini-bots -> TICKETS + scanner
  if (actId === 'implement-spec' && view.feedback.ok && !rolledBack) {
    lastVfxEvent = { type: 'implement-spec', actId };
    const ticketsEl = ui.shelfItems && (ui.shelfItems.querySelector('[data-shelf-id="tickets"]') || ui.shelfItems);
    let repoPt = shelfPt;
    if (ticketsEl && ui.shelfItems) {
      if (ui.shelfItems.scrollHeight > ui.shelfItems.clientHeight + 1) {
        const sr0 = ui.shelfItems.getBoundingClientRect();
        const tr0 = ticketsEl.getBoundingClientRect();
        if (tr0.top < sr0.top || tr0.bottom > sr0.bottom) {
          ui.shelfItems.scrollTop += (tr0.top - sr0.top) - 4;
        }
      }
      const tr = ticketsEl.getBoundingClientRect();
      const sr = ui.shelfItems.getBoundingClientRect();
      const visibleInShelf = tr.width > 0 && tr.height > 0 && tr.bottom > sr.top + 2 && tr.top < sr.bottom - 2;
      if (visibleInShelf) {
        repoPt = getElCenter(ticketsEl, shelfPt);
      }
    }
    vfxEngine.spawnArcProjectile(fromPt, repoPt, { color: '#3be0b2', style: 'minibot', durationMs: 300, lift: 84 });
    if (!view.project) vfxEngine.spawnArcProjectile(fromPt, { x: repoPt.x + 26, y: repoPt.y - 8 }, { color: '#ffe174', style: 'minibot', durationMs: 340, lift: 52 });
    vfxEngine.spawnArcProjectile(fromPt, landedStackPt, {
      color: '#ffe174',
      label: '/implement',
      durationMs: 260,
      lift: 74,
      onArrive: () => {
        vfxEngine.spawnBurst(repoPt.x, repoPt.y, { count: 16, kind: 'emerald', speedMin: 55, speedMax: 180, gravity: 170 });
        vfxEngine.spawnComicStamp(repoPt.x, repoPt.y - 20, t('vfxStampFanOut'), '#3be0b2', '#102923', 640);
      },
    });
    return;
  }

  // 9) REPO FILE COMMIT: Manila folder snap + golden pulse + local stamp + hit-stop 45ms
  if (changedFolders.length > 0 && !rolledBack) {
    lastVfxEvent = { type: 'repo-commit', actId };
    vfxEngine.triggerHitStop(45);
    if (hpDelta > 0) flashHealthDeltaBadge(hpDelta);
    const lead = changedFolders[0];
    const compact = !isElementRendered(lead.el) && isElementRendered(ui.mobileShelfToggle);
    const folderPt = compact ? getElCenter(ui.mobileShelfToggle.querySelector('.shelf-stack'), shelfPt)
      : getElCenter(lead.el, shelfPt);
    const stamp = compact ? shelfStatusGlyph(lead.item)
      : lead.item.status === 'done' ? `${lead.item.code} ✓` : lead.item.code;
    vfxEngine.spawnArcProjectile(fromPt, folderPt, {
      color: '#ffe174',
      label: lead.item.code,
      durationMs: 250,
      lift: 68,
      onArrive: () => {
        if (compact) triggerOverlayAnim(ui.mobileShelfToggle, 'is-received', 800);
        for (const cf of changedFolders) triggerOverlayAnim(cf.el, 'is-snapping', 380);
        vfxEngine.spawnBurst(folderPt.x, folderPt.y, { count: 12, kind: 'gold', speedMin: 50, speedMax: 160, gravity: 175 });
        vfxEngine.spawnComicStamp(folderPt.x, folderPt.y - (compact ? 0 : 18), stamp, '#ffe174', '#241f3a', 600);
      },
    });
    return;
  }

  // 10) STAGE VICTORY: finite celebratory burst (canvas returns to sleep after burst!)
  if (view.status === 'won') {
    lastVfxEvent = { type: 'won', actId };
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.36;
    vfxEngine.spawnBurst(cx, cy, { count: 24, kind: 'gold', speedMin: 90, speedMax: 250, gravity: 240 });
    return;
  }

  // 11) ROUTINE MOVE: stack squash-and-stretch 300ms + soft arc <= 12 particles, STRICTLY NO stamp!
  if (!isRetroChipSelectionId(actId)) {
    lastVfxEvent = { type: 'routine', actId };
    if (hpDelta !== 0) flashHealthDeltaBadge(hpDelta);
    const target = built
      ? getElCenter(ui.shelfItems.querySelector('[data-shelf-id="tickets"]'),
        getElCenter(ui.mobileShelfToggle.querySelector('.shelf-latest'), shelfPt))
      : landedStackPt;
    vfxEngine.spawnArcProjectile(fromPt, target, {
      color: built ? '#3be0b2' : '#ffe174',
      label: built ? `${S.shelf.ticketsDoneCount}/${S.shelf.ticketsTotal}` : actId,
      durationMs: 255,
      lift: 64,
      onArrive: () => {
        vfxEngine.spawnBurst(target.x, target.y, { count: 10, kind: built ? 'emerald' : 'gold', speedMin: 50, speedMax: 150, gravity: 195 });
      },
    });
  }
}

// =========================================================
// AUDIO MOOD & SFX CUES
// =========================================================
const pendingAudioCueTimers = new Set();

function clearPendingAudioCues() {
  for (const tid of pendingAudioCueTimers) clearTimeout(tid);
  pendingAudioCueTimers.clear();
  soundEngine.cancelScheduledCues();
}

function scheduleAudioCue(kind, delayMs) {
  const tid = setTimeout(() => {
    pendingAudioCueTimers.delete(tid);
    if (document.hidden) return;
    soundEngine.playCue(kind);
  }, delayMs);
  pendingAudioCueTimers.add(tid);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearPendingAudioCues();
    clearVfxTimers();
    vfxEngine.clearAll();
  }
});

function syncAudioMood() {
  const S = kernel.S;
  if (!S) return;
  const st = G.status();
  const isBoss = Boolean(S.boss && S.boss.active);
  const isRun = Boolean(S.run && S.run.active);
  const isDaily = Boolean(S.daily && S.daily.active);
  const smartTension = isBoss ? 0 : Math.max(0, (S.contextK - 90) / 60);
  const healthTension = (isBoss || !getModePolicy(S).hasRepoHealth) ? 0 : Math.max(0, (45 - S.repoHealth) / 45);
  const isTwistComic = Boolean(activeComic && activeComic.stripId === 'strip_boss_matt_twist');
  const isPaused = activeModal === 'pause';
  const reading = Boolean(
    (!isTwistComic && activeComic !== null)
    || activeTour !== null
    || (activeModal !== null && !isPaused)
  );

  soundEngine.setMood({
    mode: isBoss ? 'boss' : isDaily ? 'daily' : isRun ? 'run' : 'campaign',
    act: (S.mission && S.mission.act) || 1,
    stage: S.stage || 0,
    shift: S.shift || 'day',
    zone: (S.zone && S.zone.id) || 'smart',
    tension: Math.min(1, Math.max(smartTension, healthTension)),
    active: Boolean(S.shelf && S.shelf.docsAgents),
    glossary: Boolean(S.shelf && S.shelf.glossary),
    retro: Boolean(S.mission && S.mission.retroWindow),
    runPhase: isRun ? (S.run.phase || 'stage') : 'stage',
    runDay: isRun ? (S.run.day || 1) : 0,
    overtimeDay: isRun ? (S.run.overtimeDay || 0) : 0,
    bossPhase: isBoss ? (S.boss.phase || 1) : 0,
    bossSuperReady: isBoss && S.boss.superCharge >= 100,
    bossHpRatio: isBoss ? (S.boss.bossHp / Math.max(1, S.boss.bossMaxHp)) : 1,
    twistComic: isTwistComic,
    twistPanel: isTwistComic ? (activeComic.currentIdx || 0) : 0,
    reading,
    paused: isPaused,
    ended: st !== 'playing',
    outcome: st,
  });
}

// =========================================================
// CARD TOOLTIP (HOVER + CLICK-PIN SEPARATION) & MOBILE TOAST
// =========================================================
let infoOwner = null;
let infoPinned = false;
let infoActId = null;
let infoAnchorMeta = null;
let suppressHoverUntilMove = false;
let suppressHoverOriginX = null;
let suppressHoverOriginY = null;
let lastPointerX = null;
let lastPointerY = null;

function armSuppressHover() {
  suppressHoverUntilMove = true;
  suppressHoverOriginX = lastPointerX;
  suppressHoverOriginY = lastPointerY;
}

function maybeReleaseSuppressHover(e) {
  if (!suppressHoverUntilMove || !e || typeof e.clientX !== 'number') return;
  if (suppressHoverOriginX === null) {
    suppressHoverOriginX = e.clientX;
    suppressHoverOriginY = e.clientY;
    return;
  }
  if (Math.hypot(e.clientX - suppressHoverOriginX, e.clientY - suppressHoverOriginY) > 5) {
    suppressHoverUntilMove = false;
    suppressHoverOriginX = null;
    suppressHoverOriginY = null;
  }
}
let mobileToastTimer = null;

const CASCADE_MODEL_INVOKED_IDS = CASCADE_ONLY_SKILL_IDS;

function createInfoTriggerButton(actId, cmd, extraClass = '') {
  const infoBtn = document.createElement('button');
  infoBtn.type = 'button';
  infoBtn.className = extraClass
    ? `c-info-trigger info-disclosure-btn ${extraClass}`
    : 'c-info-trigger info-disclosure-btn';
  infoBtn.textContent = 'ⓘ';
  infoBtn.title = t('cardInfoBtnTitle');
  infoBtn.setAttribute('aria-label', t('cardInfoBtnAria', { cmd }));
  infoBtn.setAttribute('aria-expanded', 'false');
  infoBtn.setAttribute('aria-controls', 'card-info');
  infoBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  infoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (infoPinned && infoOwner === infoBtn && !ui.cardInfo.hidden) {
      hideCardInfo();
    } else {
      showCardInfo(actId, infoBtn, { pin: true });
    }
  });
  return infoBtn;
}

function computeFeedbackTone(feedback) {
  if (!feedback) return 'neutral';
  if (feedback.rolledBack) return 'shield';
  if (!feedback.ok) return 'danger';
  if (feedback.notice === 'grillMeStackOnly' || feedback.notice === 'compactSaved') return 'tradeoff';
  return 'success';
}

function renderCascadeChips(container, cascadeIds) {
  if (!container) return;
  const list = Array.isArray(cascadeIds) ? cascadeIds : [];
  if (!list.length) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }
  container.hidden = false;
  container.innerHTML = '';
  if (list.length > 1 && kernel.S?.ok && !kernel.S.rolledBack) {
    const tag = document.createElement('span');
    tag.className = 'chain-count';
    tag.dataset.short = '×' + list.length;
    tag.textContent = t('chainCount', { n: list.length });
    container.appendChild(tag);
  }
  for (const c of list) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cascade-chip cascade-chip-btn';
    btn.dataset.cascadeId = c;
    btn.textContent = `▸ /${c}`;
    btn.title = t('cascadeChipAria', { cmd: `/${c}` });
    btn.setAttribute('aria-label', t('cascadeChipAria', { cmd: `/${c}` }));
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (infoPinned && infoOwner === btn && !ui.cardInfo.hidden) {
        hideCardInfo();
      } else {
        soundEngine.playClick();
        showCardInfo(c, btn, { pin: true });
      }
    });
    container.appendChild(btn);
  }
}

function isInfoToggleTrigger(el) {
  return Boolean(el && el.classList && (
    el.classList.contains('c-info-trigger')
    || el.classList.contains('cascade-chip-btn')
    || el.classList.contains('info-disclosure-btn')
  ));
}

function isDesktopAnchoredInspector() {
  return Boolean(
    window.innerWidth > 780
    && ui.inspectorAnchor
    && ui.board && !ui.board.hidden
    && ui.objects && !ui.objects.hidden
    && !activeModal
  );
}

function predictActionContextPreview(S, actId) {
  return predictActionContextPreviewWithRules(GAME_RULES, S, actId, currentLocale);
}

function formatBudgetForecast(f, {includeBalance=true} = {}) {
  const parts = includeBalance ? [t('workAfter', {left: formatUnit(currentLocale, 'hour', f.hoursAfter)})] : [];
  if (includeBalance && f.conditionalRework) {
    parts.push(t('couponIfMismatch',{left:formatUnit(currentLocale,'hour',f.hoursAfter-f.conditionalRework)}));
  } else if (f.rework) parts.push(t('workRework', {left: formatUnit(currentLocale, 'hour', f.hoursAfterRework)}));
  if (f.requirements.length) parts.push(t('workNeed', {cmd: f.requirements.map(id => SKILLS[id].shortCmd).join(' + ')}));
  return parts.join(' · ');
}

// The desk and the touch confirmation share the same facts. Keep the plain
// text forecast for inspectors, keyboard hints and earlier campaign versions.
function renderClearSummary(container, title, detail, summary) {
  container.classList.toggle('has-clear-summary', Boolean(summary));
  if (!summary) return;
  const { curK, nextK, price, left, unsaved, files, note, next } = summary;
  title.innerHTML = `<span class="clear-metrics">
    <span>${escapeHtml(t('clearStackAfter'))}<b>${curK}k → ${nextK}k</b></span>
    <span><b>${escapeHtml(price)}</b>${escapeHtml(left)}</span>
  </span>`;
  const rows = [];
  if (unsaved.length) {
    rows.push(`<span class="clear-loss"><b>${escapeHtml(t('clearGone'))}</b>
      <span>${unsaved.map(block => escapeHtml(block.label)).join(' · ')}</span></span>`);
  }
  const saved = files.map(file => `<code>${escapeHtml(file)}</code>`).join(' ');
  rows.push(`<span class="clear-kept"><b>${escapeHtml(t(files.length ? 'clearKept' : 'forecastClearRepoEmpty'))}</b>
    ${saved ? `<span>${saved}</span>` : ''}</span>`);
  if (note) rows.push(`<span class="clear-next">${escapeHtml(note)}${next ? ` <code>${escapeHtml(next)}</code>` : ''}</span>`);
  detail.innerHTML = rows.join('');
}

function buildActionForecast(actId,target) {
  if (!kernel.S || !actId || CASCADE_MODEL_INVOKED_IDS.has(actId)) return null;
  const preview = predictActionContextPreview(kernel.S, actId);
  if (!preview) return null;
  let hoursPart = preview.hourCost > 0
    ? `−${formatUnit(currentLocale, 'hour', preview.hourCost)}`
    : t('freeCost');

  const policy = getModePolicy(kernel.S);
  const f = policy.projectHistory ? GAME_RULES.campaignForecast(kernel.S, actId, target) : null;
  let clearSummary;
  if (actId === 'clear' && preview.declarative && !kernel.S.mission.retroWindow) {
    const {mission,project,shelf,stack,hoursLeft} = kernel.S;
    const checkout = project && mission.scenarioId === 'pay-checkout-setup' && mission.grilled && !mission.ticketsDone;
    const next = checkout && shelf.spec ? '/to-tickets' : '';
    const brief = project?.materials.find(item => item.id === mission.briefId);
    // Long Stack labels include the full interview or report after the heading.
    // The player can still open the original block to read its contents.
    const unsaved = preview.unsavedWorkingBlocks.map(({id,label}) => ({
      label: stack.some(block=>block.id===id && block.kind==='summary-triage') ? t('inboxSummary')
        : label.length > 48 ? label.split(' · ',1)[0] : label,
    }));
    const noise = stack.reduce((k,b)=>k + (b.noise ? b.tokensK : 0),0);
    if (noise) unsaved.push({label:t('stackTagNoise')+' '+formatTokens(noise)});
    const left = f ? formatBudgetForecast(f) : t('workAfter',{left:formatUnit(currentLocale,'hour',hoursLeft-preview.hourCost)});
    let note = '';
    if (checkout) note = next ? t('clearNext') : t('payLost');
    else if (project && mission.tutorial && brief?.tokensK) note = t('clearReadBrief',{k:brief.tokensK});
    else if (project) note = sessionChange('clear');
    clearSummary = {curK:preview.curK, nextK:preview.nextK, price:hoursPart, left, unsaved,
      files:preview.preservedFiles, next, note};
  }
  if (f) {
    hoursPart += ' · ' + formatBudgetForecast(f);
    if (f.ticket) hoursPart += ' · ' + f.ticket;
    if (f.inputs.length) hoursPart += ' · ' + t('projectMissing') + ' · ' + f.inputs.map(x => t(x.msgKey) + ' +' + x.tokensK + 'k').join(' · ');
    if (f.followUp?.build) hoursPart += ' · ' + t('contractLater',{
      k:f.followUp.nextK,risk:f.followUp.reviewRisk,
      success:f.hours+f.followUp.hours,
      failure:f.hours+f.followUp.hours+f.followUp.rework,
    });
    else if (f.followUp) hoursPart += ' · ' + t(kernel.S.mission.num===9 ? 'archiveLater':'projectLater',{k:f.followUp.nextK,cost:formatUnit(currentLocale,'hour',f.hours+f.followUp.hours),risk:f.followUp.reviewRisk});
    if (actId === 'subagent') hoursPart += ' · ' + t(GAME_RULES.canNightSubagentPrecheck(kernel.S) ? 'projectChecked' : 'projectChoice');
    if (kernel.S.project && ['clear','compact','handoff'].includes(actId)) hoursPart += ' · ' + sessionChange(actId);
  }
  // Clean R14 declarative forecast (ship_week_v2): pure arithmetic + factual world warnings, ZERO rolledBack/ok/verdict leaks!
  if (preview.declarative) {
    const zoneLabelClean = preview.zone === 'dumb'
      ? `${t('zoneDumb')} ⚡`
      : (preview.zone === 'risk' ? `${t('zoneRisk')} ⚠` : t('zoneSmart'));
    const guardrailNote = Array.isArray(preview.guardrailPreviews)
      ? preview.guardrailPreviews.map((g) => g && g.text).filter(Boolean).join(' · ')
      : '';

    if (actId === 'clear') {
      const unsaved = Array.isArray(preview.unsavedWorkingBlocks) ? preview.unsavedWorkingBlocks : [];
      const files = preview.preservedFiles || [];
      const lossWarning = [
        unsaved.length && t('forecastClearWipesBlocks', { blocks: unsaved.map((b) => b.label).join(', ') }),
        files.length > 5 ? t('forecastClearRepoStays')
          : files.length ? t(files.length === 1 ? 'forecastClearSavedOne' : 'forecastClearSaved', { files: files.join(', ') }) : t('forecastClearRepoEmpty'),
      ].filter(Boolean).join(' ');
      return {
        zone: 'neutral',
        clearSummary,
        text: `${preview.curK}k → 0k · ${hoursPart}`,
        lossWarning,
        guardrailNote,
      };
    }

    if (actId === 'compact') {
      return {
        zone: 'risk',
        text: `${preview.curK}k → ~${preview.nextK}k · ${hoursPart} · ${t('forecastCompactNote')}`,
        lossWarning: '',
        guardrailNote,
      };
    }

    if (actId === 'handoff') {
      const parts = preview.deltaK < 0
        ? [`${preview.curK}k → ${preview.nextK}k`, hoursPart, t('forecastHandoffClean', { cap: preview.handoffCap || 32 })]
        : [`${preview.curK}k → ${preview.nextK}k`, hoursPart, zoneLabelClean];
      return {
        zone: preview.zone,
        text: parts.join(' · '),
        lossWarning: '',
        guardrailNote,
      };
    }

    if (actId === 'subagent') {
      const deltaStr = preview.deltaK > 0 ? ` (+${preview.deltaK}k)` : '';
      const detail = preview.removedBlockLabel
        ? t('forecastSubagentOffload', { block: preview.removedBlockLabel })
        : zoneLabelClean;
      return {
        zone: preview.zone,
        text: `${preview.curK}k → ${preview.nextK}k${deltaStr} · ${hoursPart} · ${detail}`,
        lossWarning: preview.zone === 'dumb' ? t('forecastTornadoWarn') : '',
        guardrailNote,
      };
    }

    const addK = Number.isFinite(preview.nominalAddK) ? preview.nominalAddK : Math.max(0, preview.deltaK);
    const deltaStr = addK > 0 ? ` (+${addK}k)` : '';
    const amount = preview.rawNextK > preview.riskMax
      ? t('overloadCost',{cur:preview.curK,add:addK,raw:preview.rawNextK,limit:preview.riskMax,end:preview.nextK})
      : `${preview.curK}k → ${preview.nextK}k${deltaStr}`;
    const parts = [amount, hoursPart, zoneLabelClean];
    if (preview.reviewRisk > 0) {
      parts.push(actId === 'diagnose'
        ? t('diagnoseRiskForecast', { risk: preview.reviewRisk, hours: formatUnit(currentLocale, 'hour', DIAGNOSE_FIX_HOURS) })
        : t('forecastReviewRisk', { risk: preview.reviewRisk }));
    }
    let lossWarning = '';
    if (preview.zone === 'dumb') {
      lossWarning = t('forecastTornadoWarn');
    } else if (preview.zone === 'risk' && ['grill', 'grill-me', 'to-spec', 'to-tickets'].includes(actId)) {
      lossWarning = t('forecastNoisySpecWarn', { smartMax: preview.smartMax });
    } else if (actId === 'implement-spec' && Array.isArray(preview.d4Factors) && preview.d4Factors.length > 0) {
      const factorList = Array.isArray(preview.d4FactorLabels) && preview.d4FactorLabels.length > 0
        ? preview.d4FactorLabels.join(', ')
        : preview.d4Factors.join(', ');
      lossWarning = kernel.S.mission.graph ? factorList : t('forecastD4ConflictWarn', { n: preview.d4Factors.length, factors: factorList });
    }
    return {
      zone: preview.zone,
      text: parts.join(' · '),
      lossWarning,
      guardrailNote,
    };
  }

  if (actId === 'clear' && preview.clearStatus) {
    if (preview.rolledBack) {
      return { zone: 'risk', text: t('forecastClearShielded', { curK: preview.curK }) };
    }
    const hp = preview.clearHpLoss || preview.guaranteedHpLoss || 0;
    if (preview.clearStatus === 'wipes_grill_me') {
      return { zone: 'dumb', text: t('forecastClearWipesGrillMe', { hours: hoursPart, hp }) };
    }
    if (preview.clearStatus === 'rollback_before_spec') {
      return { zone: 'dumb', text: t('forecastClearRollbackSpec', { hours: hoursPart, hp }) };
    }
    if (preview.clearStatus === 'lost_thread') {
      return { zone: 'risk', text: t('forecastClearLostThread', { hours: hoursPart, hp }) };
    }
    if (preview.clearStatus === 'unneeded') {
      return { zone: 'risk', text: t('forecastClearUnneeded', { hours: hoursPart, hp }) };
    }
    return { zone: 'smart', text: t('forecastClearSafe', { hours: hoursPart }) };
  }

  if (preview.rolledBack) {
    return { zone: 'risk', text: t('forecastActionShielded', { curK: preview.curK }) };
  }

  let effectiveZone = preview.zone;
  if (preview.guaranteedHpLoss > 0 && effectiveZone === 'smart') {
    effectiveZone = preview.guaranteedHpLoss >= 10 ? 'dumb' : 'risk';
  }
  const zoneLabel = preview.zone === 'dumb'
    ? `${t('zoneDumb')} ⚡`
    : (preview.zone === 'risk' ? `${t('zoneRisk')} ⚠` : `${t('zoneSmart')} ✓`);
  const parts = [`${preview.curK}k → ${preview.nextK}k`, hoursPart, zoneLabel];
  if (preview.riskZoneHpLoss > 0) {
    parts.push(t('forecastHpRiskZone', { hp: preview.riskZoneHpLoss }));
  }
  if (preview.compactedCloseHpLoss > 0) {
    parts.push(t('forecastHpCompact', { hp: preview.compactedCloseHpLoss }));
  }
  if (preview.debtHpLoss > 0) {
    parts.push(t('forecastHpDebt', { hp: preview.debtHpLoss }));
  }
  if (preview.riskZoneHpLoss === 0 && preview.compactedCloseHpLoss === 0 && (preview.debtHpLoss || 0) === 0 && preview.guaranteedHpLoss > 0) {
    parts.push(t('forecastHpGeneric', { hp: preview.guaranteedHpLoss }));
  }
  if (preview.glossaryMismatchPending) {
    parts.push(t('forecastReviewGlossaryMismatch'));
  } else if (preview.reviewRisk > 0) {
    parts.push(t('forecastReviewRisk', { risk: preview.reviewRisk }));
  }
  return {
    zone: effectiveZone,
    text: parts.join(' · '),
  };
}

const DESKTOP_FLOAT_RIGHT_OF_STACK_TYPES = new Set(['stack-block', 'stat', 'phase-tree']);
const DESKTOP_FLOAT_NEAR_PILL_TYPES = new Set([
  'scale', 'brief', 'check-shift', 'persona', 'rank', 'caprice',
  'noisy-spec', 'clean-run', 'ask-matt', 'ask-matt-info',
  'prep', 'debt', 'dilemma', 'hand-queue',
]);

function getDesktopStackRightEdge() {
  let right = 0;
  for (const el of [ui.stackSpace, ui.botWorld]) {
    if (!el || el.hidden) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.right > right) right = rect.right;
  }
  return right;
}

function positionCardInfo(anchor, anchorMeta = infoAnchorMeta) {
  ui.cardInfo.classList.remove('is-above-card');
  const metaType = anchorMeta && anchorMeta.type;
  const floatRightOfStack = Boolean(metaType && DESKTOP_FLOAT_RIGHT_OF_STACK_TYPES.has(metaType));
  const floatNearPill = Boolean(metaType && DESKTOP_FLOAT_NEAR_PILL_TYPES.has(metaType));
  const useDesktopFloat = isDesktopAnchoredInspector() && (floatRightOfStack || floatNearPill);
  ui.cardInfo.classList.toggle('is-stack-popover', metaType === 'stack-block');

  if (isDesktopAnchoredInspector() && !useDesktopFloat) {
    ui.cardInfo.classList.add('is-anchored');
    ui.cardInfo.classList.remove('is-floating');
    ui.cardInfo.style.left = '';
    ui.cardInfo.style.top = '';
    ui.cardInfo.style.maxWidth = '';
    if (!infoPinned && ui.objects.contains(anchor) && window.innerHeight > 460) {
      // Keep the hovered card and the More button reachable as the desk shrinks.
      const card = anchor.getBoundingClientRect();
      const panel = ui.cardInfo.getBoundingClientRect();
      const moreBottom = ui.moreToggleBtn.getBoundingClientRect().bottom;
      if (panel.top < Math.max(card.bottom, moreBottom) && card.top > panel.height + 12) {
        ui.cardInfo.classList.add('is-above-card');
        const bottom = ui.inspectorAnchor.getBoundingClientRect().bottom;
        ui.cardInfo.style.setProperty('--preview-offset', (bottom - anchor.getBoundingClientRect().top + 6) + 'px');
      }
    }
    return;
  }
  ui.cardInfo.classList.remove('is-anchored');
  ui.cardInfo.classList.add('is-floating');
  const r = anchor.getBoundingClientRect();
  if (useDesktopFloat) {
    const stackRight = getDesktopStackRightEdge();
    const minLeft = stackRight > 0 ? Math.ceil(stackRight) + 10 : (floatRightOfStack ? Math.ceil(r.right) + 10 : 8);
    const availW = Math.max(220, window.innerWidth - minLeft - 10);
    const maxW = metaType === 'phase-tree' ? Math.min(460, availW) : Math.min(392, availW);
    ui.cardInfo.style.maxWidth = `${Math.round(maxW)}px`;
    ui.cardInfo.style.left = `${minLeft}px`;
    const realW = ui.cardInfo.offsetWidth;
    const realH = ui.cardInfo.offsetHeight || 100;
    let left;
    let top;
    if (floatRightOfStack) {
      left = minLeft;
      top = Math.max(8, Math.min(window.innerHeight - realH - 10, r.top - 8));
    } else {
      const missionEl = ui.missionCallout || document.getElementById('mission-callout');
      const missionRect = missionEl && missionEl.contains(anchor) ? missionEl.getBoundingClientRect() : null;
      const preferMaxRight = missionRect && (missionRect.right - minLeft >= realW)
        ? missionRect.right
        : window.innerWidth - 10;
      left = Math.max(minLeft, Math.min(preferMaxRight - realW, r.left));
      const below = r.bottom + 8;
      const above = r.top - realH - 8;
      top = below + realH <= window.innerHeight - 10
        ? Math.max(8, below)
        : Math.max(8, Math.min(window.innerHeight - realH - 10, above >= 8 ? above : below));
    }
    ui.cardInfo.style.left = `${Math.round(left)}px`;
    ui.cardInfo.style.top = `${Math.round(top)}px`;
    return;
  }
  ui.cardInfo.style.maxWidth = '';
  // Measure at the full available width before centering a wrapped tooltip.
  ui.cardInfo.style.left = '8px';
  const realW = ui.cardInfo.offsetWidth;
  const realH = ui.cardInfo.offsetHeight || 100;
  let left = r.left + r.width / 2 - realW / 2;
  left = Math.max(8, Math.min(window.innerWidth - realW - 8, left));
  const dock = ui.mobileConfirmDock;
  const bottom = dock && !dock.hidden ? dock.getBoundingClientRect().top : window.innerHeight;
  const above = r.top - realH - 10;
  const headerBottom = ui.localeBtn.getBoundingClientRect().bottom;
  const minTop = Math.max(8, Math.min(headerBottom + 6, bottom - realH - 8));
  const top = Math.max(minTop, Math.min(bottom - realH - 8, above >= minTop ? above : r.bottom + 10));
  ui.cardInfo.style.left = `${Math.round(left)}px`;
  ui.cardInfo.style.top = `${Math.round(top)}px`;
}

function openCardInfoPopover(html, anchor, { pin = false, actId = null, anchorMeta = null, filePreview = false } = {}) {
  if (!anchor || !ui.cardInfo) return;
  ui.cardInfo.innerHTML = html;
  ui.cardInfo.classList.toggle('is-file-preview', Boolean(filePreview));

  if (infoOwner && infoOwner !== anchor && infoOwner.getAttribute('aria-describedby') === 'card-info') {
    infoOwner.removeAttribute('aria-describedby');
  }
  if (isInfoToggleTrigger(infoOwner)) {
    infoOwner.setAttribute('aria-expanded', 'false');
  }
  ui.cardInfo.hidden = false;
  infoOwner = anchor;
  infoActId = actId;
  infoAnchorMeta = anchorMeta;
  infoPinned = Boolean(pin);
  ui.cardInfo.classList.toggle('is-pinned', Boolean(infoPinned));
  if (infoPinned) {
    ui.cardInfo.setAttribute('role', 'region');
    const headingText = ui.cardInfo.querySelector('.ci-cmd, .ci-title, .ci-head')?.textContent?.trim() || t('cardInfoDetailsAria') || 'Details';
    ui.cardInfo.setAttribute('aria-label', headingText);
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ci-close-btn';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', t('closeBtn'));
    closeBtn.title = t('closeBtn');
    closeBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      soundEngine.playClick();
      hideCardInfo({ restoreFocus: true });
    });
    const head = ui.cardInfo.querySelector('.ci-head');
    if (head) head.appendChild(closeBtn);
    else ui.cardInfo.prepend(closeBtn);
    closeBtn.focus({ preventScroll: true });
  } else {
    ui.cardInfo.setAttribute('role', 'tooltip');
    ui.cardInfo.removeAttribute('aria-label');
  }
  anchor.setAttribute('aria-describedby', 'card-info');
  if (isInfoToggleTrigger(anchor)) {
    anchor.setAttribute('aria-expanded', String(infoPinned));
  }
  positionCardInfo(anchor);
}

function getRetroChipRarityBadge(rarity) {
  if (rarity === 'cursed') return t('synergyCursedBadge');
  if (rarity === 'rare') return t('synergyRareBadge');
  return '';
}

function buildShelfChipDisclosurePayload(syn) {
  return {
    title: `★ ${syn.name}`,
    badge: getRetroChipRarityBadge(syn.rarity),
    rows: [{ text: syn.effect }],
  };
}

function getGoalStatusMeta(item, { dossier = false } = {}) {
  const status = item && (item.status === 'done' || item.status === 'active' || item.status === 'pending')
    ? item.status
    : (item && item.done ? 'done' : (item && item.active ? 'active' : 'pending'));
  const glyph = status === 'done' ? '✓' : (status === 'active' ? '●' : '○');
  const statusKey = dossier
    ? (status === 'done' ? 'dossierGoalDone' : (status === 'active' ? 'dossierGoalActive' : 'dossierGoalPending'))
    : (status === 'done' ? 'stageGoalStatusDone' : (status === 'active' ? 'stageGoalStatusActive' : 'stageGoalStatusPending'));
  return { status, glyph, statusKey, label: t(statusKey) };
}

function buildShelfTrackDisclosurePayload(stp) {
  if (stp && stp.status && !stp.code) {
    const meta = getGoalStatusMeta(stp);
    return {
      title: `${meta.glyph} ${stp.label}`,
      badge: meta.label,
      rows: [{ text: stp.detail || meta.label }],
    };
  }
  return {
    title: `${stp.done ? '✓' : '○'} ${stp.code}`,
    rows: [{ text: stp.label }],
  };
}

// Use the same artwork for a skill, its output and the file preview.
const FILE_SKILLS = {
  'docs-agents': 'setup', glossary: 'grill', spec: 'to-spec', tickets: 'to-tickets', 'auth-ticket': 'to-tickets',
  'research-doc': 'research', 'questionnaire-doc': 'questionnaire',
  'wayfinder-map': 'wayfinder', 'prototype-branch': 'prototype', 'wizard-sh': 'wizard',
  'arch-clean': 'arch', 'arch-candidate': 'arch',
};

function shelfArtwork(item) {
  if (item.status === 'bomb') return 'assets/cards/denis-hack.webp';
  if (item.isGuardrailFile) return `assets/cards/${getRetroCardArtFile('retro', { id: item.chipId })}`;
  return getCodexCardArtPath(FILE_SKILLS[item.id]);
}

function shelfStatusGlyph(item) {
  if (item.status === 'done') return '✓';
  if (item.status === 'bomb') return '!';
  return item.status === 'pending' ? '…' : '▸';
}

function buildShelfItemDisclosurePayload(item) {
  return {
    title: item.code,
    fileArt: shelfArtwork(item),
    badge: item.label || '',
    rows: item.role ? [{ text: item.role }] : [],
    snippet: item.preview || '',
  };
}

function buildDenisHackDisclosurePayload(hack) {
  if (!hack) return null;
  const rows = [
    { label: t('cardInfoWhen'), text: hack.bombDesc || t('learn_denis_hack_when') },
  ];
  if (hack.isFinalStage) {
    const finalDescKey = hack.finalStageEffect === 'noise'
      ? 'denisHackFinalStageDesc_noise'
      : (hack.finalStageEffect === 'jargon' ? 'denisHackFinalStageDesc_jargon' : 'denisHackFinalStageDesc');
    rows.push({ label: t('denisHackFinalStageLabel'), text: t(finalDescKey) });
  }
  rows.push({ label: t('cardInfoNot'), text: t('learn_denis_hack_not') });
  return {
    title: t('denisHackPrefix', { cmd: hack.cmd }),
    badge: hack.costText || '',
    rows,
  };
}

function buildNoisySpecDisclosurePayload(view) {
  if (!view || !view.mission || !view.mission.noisySpec) return null;
  return {
    title: t('discNoisySpecTitle'),
    rows: [
      { text: t('discNoisySpecRow1') },
      { text: t('discNoisySpecRow2') },
    ],
  };
}

function buildRankDisclosurePayload(view) {
  const r = view && view.rank;
  if (!r || !r.breakdown || !r.sChecks) return null;
  const { breakdown: bd, sChecks: sc } = r;
  const mark = (ok) => (ok ? '✓' : '✗');
  if (view && view.boss && view.boss.active) {
    const rows = [
      { text: t('discRankLead') },
      {
        label: t('discRankFormulaLabel'),
        text: t('discRankBossFormulaText', {
          round: bd.round || view.boss.round || 1,
          hp: bd.repoHealth,
          maxCombo: bd.maxCombo || view.boss.maxCombo || 0,
          total: Math.round(r.score),
        }),
      },
      { label: t('discRankSHeader'), text: `${mark(sc.noTornado)} ${t('discRankBossCheckNoVibecode')}` },
      { text: `${mark(sc.healthOk)} ${t('discRankBossCheckHealth', { hp: bd.repoHealth })}` },
      { text: `${mark(sc.badMovesOk)} ${t('discRankBossCheckBad', { n: bd.badMoves })}` },
      { text: `${mark(sc.scoreOk)} ${t('discRankBossCheckRound', { round: bd.round || view.boss.round || 1 })}` },
      { text: `${mark(sc.noStageDirectHint)} ${t('discRankBossCheckHint')}` },
    ];
    if (r.cappedByHint) {
      rows.push({ label: t('discRankCappedLabel'), text: t('discRankBossCappedText') });
    }
    return {
      title: t('core_rank_pill', { rank: r.rank, score: Math.round(r.score) }),
      badge: r.label || '',
      rows,
    };
  }
  const sThreshold = bd.sThreshold ?? 1960;
  const badLimit = bd.badLimit ?? 1;
  const rows = [
    { text: t('discRankLead') },
    {
      label: t('discRankFormulaLabel'),
      text: t('discRankFormulaText', {
        base: bd.baseScore,
        hp: bd.repoHealth,
        hpPts: bd.healthBonus,
        total: Math.round(r.score),
      }),
    },
    { label: t('discRankSHeader'), text: `${mark(sc.noTornado)} ${t('discRankCheckTornado', { n: bd.tornadoes })}` },
    { text: `${mark(sc.healthOk)} ${t('discRankCheckHealth', { hp: bd.repoHealth })}` },
    { text: `${mark(sc.badMovesOk)} ${t('discRankCheckBad', { n: bd.badMoves, max: badLimit })}` },
    { text: `${mark(sc.scoreOk)} ${t('discRankCheckScore', { score: Math.round(r.score), target: sThreshold })}` },
    { text: `${mark(sc.noDenisHacks !== false)} ${t('discRankCheckDenisHack', { n: bd.denisHacks || 0 })}` },
    { text: `${mark(sc.noStageDirectHint)} ${t('discRankCheckHint')}` },
  ];
  if (r.cappedByHint) {
    rows.push({ label: t('discRankCappedLabel'), text: t('discRankCappedText') });
  }
  return {
    title: t('core_rank_pill', { rank: r.rank, score: Math.round(r.score) }),
    badge: r.label || '',
    rows,
  };
}

function buildPrepDisclosurePayload(view) {
  const goals = view && view.mission && !view.mission.retroWindow ? view.mission.stageGoals : null;
  if (goals && Array.isArray(goals.steps) && goals.steps.length) {
    return {
      title: goals.ariaLabel || t('stageGoalsAria'),
      badge: `${goals.done}/${goals.total}`,
      rows: goals.steps.map((stp) => {
        const meta = getGoalStatusMeta(stp);
        return {
          label: `${meta.glyph} ${stp.label}`,
          text: stp.detail || meta.label,
        };
      }),
    };
  }
  const prep = view && view.mission && view.mission.prepProgress;
  if (!prep || !prep.total) return null;
  const items = Array.isArray(view.mission.prepItems) ? view.mission.prepItems : [];
  const rows = items.map((it) => ({
    text: `${it.done ? '✓' : '○'} ${it.label}`,
  }));
  rows.push({ label: t('discPrepSeparateLabel'), text: t('discPrepSeparateText') });
  return {
    title: t('discPrepTitle'),
    badge: `${prep.done}/${prep.total}`,
    rows,
  };
}

function buildDebtDisclosurePayload(view) {
  const debt = view && view.mission && view.mission.debtInfo;
  if (!debt) return null;
  if (view.mission.reusesIsolation && debt.trailDebt) return {title:t('billDebt'),rows:[{text:t('churnCheck')}]};
  if (view.mission.billing && debt.trailDebt) return {title:t('billDebt'),rows:[{text:t('billAccess')}]};
  if (view.mission.auth) return {title:t('authTitle'),rows:[{text:t('authCodex')}]};
  if (debt.cleared && !debt.activeMud && !debt.trailDebt) {
    return {
      title: `✓ ${t('shelfDebtCleared')}`,
      rows: [{ text: t('discDebtClearedText') }],
    };
  }
  if (!debt.activeMud && !debt.trailDebt) return null;
  const rows = [
    { text: t('discDebtTaxRow', { taxK: debt.taxK }) },
    {
      text: debt.ironLintActive
        ? t('discDebtRiskRowIronLint', { implRisk: debt.implementRiskPct, specRisk: debt.specRiskPct })
        : t('discDebtRiskRow', { implRisk: debt.implementRiskPct, specRisk: debt.specRiskPct }),
    },
    { text: t('discDebtSkipRow', { skipHp: debt.skipHpPenalty }) },
  ];
  if (!debt.deepModulesHalved) {
    rows.push({ text: t('discDebtLockRow') });
  }
  rows.push({ text: t('discDebtCureRow') });
  return {
    title: debt.activeMud ? t('shelfDebtBadge', { k: debt.taxK }) : t('shelfTrailDebtBadge', { k: debt.taxK }),
    badge: debt.deepModulesHalved ? t('discDebtHalvedBadge') : '',
    rows,
  };
}

function buildPersonaDisclosurePayload(view) {
  const p = view && view.persona;
  if (!p || !p.name) return null;
  const rows = [
    { label: t('personaBonusLabel'), text: p.bonus },
    { label: t('personaTradeoffLabel'), text: p.tradeoff },
  ];
  const rawPersona = PERSONAS.find((item) => item.id === p.id);
  const isGuestDuel = Boolean(
    activeDuelChallenge
    && activeDuelChallenge.mode === 'run'
    && rawPersona
    && !isPersonaUnlocked(rawPersona),
  );
  if (isGuestDuel) {
    rows.push({
      label: t('discPersonaGuestLabel'),
      text: t('discPersonaGuestText', { unlock: p.unlockHint || '' }),
    });
  }
  return {
    title: `👤 ${p.name}`,
    badge: p.role || '',
    rows,
  };
}

function buildCheckShiftDisclosurePayload(view = null) {
  const hasRank = Boolean(view && view.policy && view.policy.hasRankAndScore);
  return {
    title: t('checkShiftBadge'),
    rows: [
      { text: t(hasRank ? 'discCheckShiftL1' : 'discCheckShiftL1V2') },
      { text: t('discCheckShiftL2') },
    ],
  };
}

function buildAskMattDisclosurePayload(view) {
  const isCheckShift = Boolean(view && view.mission && view.mission.checkShift);
  const hasRank = Boolean(view && view.policy && view.policy.hasRankAndScore);
  return {
    title: t('askMattBtn'),
    badge: 'P',
    rows: [
      { text: t(hasRank ? 'discAskMattL1' : 'discAskMattL1V2') },
      { text: t(isCheckShift ? 'discCheckShiftL2' : (hasRank ? 'discAskMattL2' : 'discAskMattL2V2')) },
    ],
  };
}

function buildCleanRunDisclosurePayload() {
  return {
    title: t('cleanRunHudBadge'),
    rows: [
      { text: t('discCleanRunReq') },
      { text: t('discCleanRunEffect') },
    ],
  };
}

function buildScaleDisclosurePayload(view) {
  const m = view && view.mission;
  if (!m) return null;
  if (m.billing) return {title:'BILLING-70',rows:[{text:t('billGoal')}]};
  if (m.taskCode==='AUTH-42') return { title:'AUTH-42 · '+t('authTitle'),rows:[{text:t('authCriteria')}] };
  if (view.project && !m.ticketsTotal && m.scenarioId === 'pay-checkout-setup') return {title:t('payIdea'),rows:[{text:t('projectBrief')}]};
  const title = m.offRepo
    ? t('core_scale_off_repo')
    : (m.bugOnly
      ? t('core_scale_bug')
      : (m.multiTicket ? t('core_scale_multi', { n: m.ticketsTotal || 2 }) : t('core_scale_single')));
  const text = m.offRepo
    ? t('discScaleOffRepoText')
    : (m.bugOnly
      ? t('discScaleBugText')
      : (m.multiTicket ? t('discScaleMultiText', { n: m.ticketsTotal || 2 }) : t('discScaleSingleText')));
  return {
    title,
    rows: [{ text }],
  };
}

function buildHandQueueDisclosurePayload(view) {
  const list = (view && view.actions && Array.isArray(view.actions.queuedSkills))
    ? view.actions.queuedSkills
    : [];
  if (!list.length) return null;
  const rows = list.map((q) => ({ label: q.cmd, text: q.label }));
  rows.push({ text: t('discQueueNote') });
  return {
    title: t('discQueueTitle'),
    badge: t('handQueueBadge', { n: list.length }),
    rows,
  };
}

function buildStatDisclosurePayload(statId, view) {
  const res = view && view.resources;
  if (!res) return null;
  const safeHealth = Math.max(0, Math.min(100, Math.round(Number(res.repoHealth) || 0)));
  const safeSmartMax = Math.max(40, Math.round(Number(res.smartMax) || 100));
  const safeRiskMax = Math.max(safeSmartMax + 10, Math.round(Number(res.riskMax) || 145));
  const safeContextK = Math.max(0, Math.round(Number(res.contextK) || 0));
  if (statId === 'zone') {
    const title = res.zone && res.zone.id === 'dumb' ? t('zoneHudDumb') : ((res.zone && res.zone.label) || t('zoneSmart'));
    return {
      title,
      badge: `${safeContextK}k`,
      rows: [
        { text: t('discStatZoneSmart', { smartMax: safeSmartMax }) },
        { text: t('discStatZoneRisk', { smartMax: safeSmartMax, riskMax: safeRiskMax }) },
        { text: t(view.policy?.hasRepoHealth ? 'discStatZoneDumb' : 'overloadCampaign', { riskMax: safeRiskMax }) },
      ],
    };
  }
  if (statId === 'health') {
    return {
      title: t('meterRepoHealth'),
      badge: `${safeHealth}%`,
      rows: [
        { text: t('discStatHealthScope') },
        { text: t('discStatHealthLoss') },
      ],
    };
  }
  if (statId === 'hours') {
    const inRunMapNow = Boolean(view.run && view.run.active && view.run.phase === 'map' && view.status === 'playing');
    const badge = inRunMapNow ? t('hoursMapPlaceholder') : `${res.hoursLeft}/${res.hoursLimit}`;
    return {
      title: t(view.policy.projectHistory ? 'workBudget' : 'meterHours'),
      badge,
      rows: [
        ...(view.policy.projectHistory ? [{ text: t('workPhases') }] : []),
        { text: t('discStatHoursScope') },
        { text: t('discStatHoursLoss') },
      ],
    };
  }
  return null;
}

function buildRunMapFilesDisclosurePayload(view) {
  const repoItems = (view && Array.isArray(view.shelf))
    ? view.shelf.filter((i) => i.scope === 'repo' && !i.id.startsWith('chip-'))
    : [];
  const rows = repoItems.length
    ? repoItems.map((it) => ({ label: it.code, text: it.role || it.label }))
    : [{ label: 'docs/agents', text: t('shelf_docs_agents') }];
  return {
    title: t('discRunFilesTitle'),
    badge: String(repoItems.length || 1),
    rows,
  };
}

function buildRunMapGuardrailsDisclosurePayload(view) {
  const synList = (view && Array.isArray(view.synergies)) ? view.synergies : [];
  const maxSlots = (view && view.maxRetroSlots) || 4;
  const rows = synList.length
    ? synList.map((s) => ({ label: `★ ${s.name}`, text: s.effect }))
    : [{ text: t('discRunGuardrailsEmpty') }];
  return {
    title: t('discRunGuardrailsTitle'),
    badge: `${synList.length}/${maxSlots}`,
    rows,
  };
}

function buildStackBlockDisclosurePayload(blk) {
  if (!blk) return null;
  const policy = kernel.S ? getModePolicy(kernel.S) : null;
  const isProjectCampaign = Boolean(policy && policy.projectHistory);
  let text = t('discBlockCleanText');
  if (blk.compacted) text = t(policy && policy.hasRepoHealth ? 'discBlockCompactedText' : 'compactCampaign');
  else if (blk.kind === 'tornado') text = t(isProjectCampaign ? 'discBlockTornadoCampaignText' : 'discBlockTornadoText');
  else if (blk.jargon && !blk.clarified) text = t(isProjectCampaign ? 'discBlockJargonCampaignText' : 'discBlockJargonText');
  else if (blk.clarified) text = t(isProjectCampaign ? 'discBlockClarifiedCampaignText' : 'discBlockClarifiedText');
  else if (blk.noise) {
    text = isProjectCampaign
      ? t('discBlockNoiseCampaignText')
      : (Number(blk.tokensK) >= 18 ? t('discBlockNoiseHeavyText') : t('discBlockNoiseLightText'));
  }
  const story = typeof blk.story === 'string' ? blk.story.trim() : '';
  return {
    title: blk.label,
    badge: formatTokens(blk.tokensK),
    story,
    rows: [{ text, className: story ? 'ci-mech' : '' }],
  };
}

function buildMoveHistoryDisclosurePayload(view) {
  const stageEntries = (view && view.debrief && Array.isArray(view.debrief.entries)) ? view.debrief.entries : [];
  if (!stageEntries.length) return null;
  const recent = stageEntries.slice(-5);
  return {
    title: t('moveHistorySummary', { n: recent.length }),
    rows: recent.map((entry) => ({
      label: `${entry.ok ? '✓' : '✗'} ${entry.actionCmd || entry.action}`,
      text: entry.consequence || '',
    })),
  };
}

function illustratedNotes(notes) {
  return `<div class="illustrated-notes">${notes.map(({ art, title, text }) =>
    `<div class="illustrated-note"><img src="${escapeHtml(art)}" alt="">`
    + `<strong>${escapeHtml(title)}</strong><span>${escapeHtml(text)}</span></div>`
  ).join('')}</div>`;
}

function buildMemoryGuide(view) {
  const tips = {
    continue: t('memoryKeep'), clear: t('memoryClear'), handoff: t('memoryHandoff'),
    subagent: view.project ? t(view.assignments.length ? 'projectWhen' : 'projectNoJob') : t('memorySubagent'), compact: t('memoryCompact'),
  };
  const notes = getPhaseBoundaryTree(currentLocale, view.policy)
    .filter(step => step.id === 'continue' || (view.project && view.campaign.stageNum >= 3 && step.id === 'subagent')
      || view.actions.boundaries.some(action => action.id === step.id))
    .map(({ id, cmd }) => ({
      art: getCodexCardArtPath(id, view.shift.id),
      title: id === 'continue' ? t('memoryContinue') : cmd,
      text: tips[id],
    }));
  return { title: t('phaseTreeModalTitle', { k: view.resources.tokensLabel }), notes };
}

function showCustomInfo({ title, badge = '', story = '', rows = [], snippet = '', notes, fileArt }, anchor, { pin = false, anchorMeta = null } = {}) {
  if (!anchor || !ui.cardInfo) return;
  const thumb = fileArt && pin ? `<img class="ci-file-art" src="${escapeHtml(fileArt)}" alt="">` : '';
  const headHtml = `<div class="ci-head">${thumb}<span class="ci-cmd">${escapeHtml(title)}</span>${badge ? `<span class="ci-ru">${escapeHtml(badge)}</span>` : ''}</div>`;
  const storyHtml = story ? `<div class="ci-story">${escapeHtml(story)}</div>` : '';
  const rowsHtml = (rows || [])
    .filter((row) => row && row.text)
    .map((row) => `<div class="ci-row${row.className ? ` ${escapeHtml(row.className)}` : ''}">${row.label ? `<b>${escapeHtml(row.label)}</b> ` : ''}${escapeHtml(row.text)}</div>`)
    .join('');
  const showSnippet = Boolean(snippet) && (pin || !isDesktopAnchoredInspector());
  const snippetHtml = showSnippet ? `<pre class="ci-snippet">${escapeHtml(snippet)}</pre>` : '';
  openCardInfoPopover(headHtml + storyHtml + rowsHtml + (notes ? illustratedNotes(notes) : '') + snippetHtml, anchor, { pin, actId: null, anchorMeta, filePreview: showSnippet });
}

function toggleCustomInfo(payload, anchor, anchorMeta) {
  if (infoPinned && infoOwner === anchor && !ui.cardInfo.hidden) {
    hideCardInfo();
  } else {
    soundEngine.playClick();
    showCustomInfo(payload, anchor, { pin: true, anchorMeta });
  }
}

function bindDisclosureTrigger(el, getPayload, anchorMeta) {
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const payload = getPayload();
    if (!payload) return;
    toggleCustomInfo(payload, el, anchorMeta);
  });
  el.addEventListener('pointerenter', (e) => {
    if (!canUseHoverTooltip(e)) return;
    const payload = getPayload();
    if (!payload) return;
    showCustomInfo(payload, el, { pin: false, anchorMeta });
  });
  el.addEventListener('pointerleave', () => {
    if (!infoPinned && infoOwner === el) hideCardInfo();
  });
}

function resolveVisibleElDisclosure(el, buildPayload, view) {
  if (!el || el.hidden) return null;
  const payload = buildPayload(view);
  return payload ? { anchor: el, payload } : null;
}

const DISCLOSURE_RESOLVERS = {
  caprice: (_meta, view) => {
    const cap = view.mission && view.mission.caprice;
    if (!cap || !ui.missionCapricePill || ui.missionCapricePill.hidden) return null;
    return {
      anchor: ui.missionCapricePill,
      payload: {
        title: `${view.mission.capriceDone ? '✓' : '★'} ${t('capricePillPrefix', { title: cap.title })}`,
        rows: [{ text: cap.desc }],
      },
    };
  },
  dilemma: (_meta, view) => {
    const list = (view.mission && view.mission.activeDilemmas) || [];
    if (!list.length || !ui.dilemmaBanner || ui.dilemmaBanner.hidden) return null;
    return {
      anchor: ui.dilemmaBanner,
      payload: {
        title: `⚖ ${t('dilemmaLabel')}`,
        badge: list[0].title,
        rows: list.map((d) => ({ label: list.length > 1 ? `${d.title}:` : '', text: d.summary })),
      },
    };
  },
  'shelf-chip': (meta, view) => {
    const syn = (view.synergies || []).find((s) => s.id === meta.id);
    const anchor = ui.shelfChips && ui.shelfChips.querySelector(`.retro-chip-pill[data-chip-id="${CSS.escape(meta.id)}"]`);
    return syn && anchor ? { anchor, payload: buildShelfChipDisclosurePayload(syn) } : null;
  },
  'shelf-track': (meta, view) => {
    const track = (view.mission && (view.mission.stage10Milestones || view.mission.stageGoals || view.mission.shelfTrack)) || null;
    const steps = (track && track.steps) || [];
    const stp = steps.find((s) => s.id === meta.id);
    const anchor = ui.shelfTrack && ui.shelfTrack.querySelector(`.shelf-track-step[data-track-id="${CSS.escape(meta.id)}"]`);
    return stp && anchor ? { anchor, payload: buildShelfTrackDisclosurePayload(stp) } : null;
  },
  'shelf-item': (meta, view) => {
    const item = (view.shelf || []).find((s) => s.id === meta.id);
    const anchor = ui.shelfItems && ui.shelfItems.querySelector(`.shelf-card[data-shelf-id="${CSS.escape(meta.id)}"]`);
    return item && anchor ? { anchor, payload: buildShelfItemDisclosurePayload(item) } : null;
  },
  'denis-hack': (_meta, view) => {
    const hack = view.denisHack;
    const anchor = ui.denisHackPocket && (
      ui.denisHackPocket.querySelector('.denis-hack-info-trigger')
      || ui.denisHackPocket.querySelector('.denis-hack-btn')
    );
    return hack && anchor && !ui.denisHackPocket.hidden
      ? { anchor, payload: buildDenisHackDisclosurePayload(hack) }
      : null;
  },
  'ask-matt': (_meta, view) => {
    if (!ui.hintBtn || ui.hintBtn.hidden || ui.hintBtn.disabled || (view.boss && view.boss.active)) return null;
    return { anchor: ui.hintBtn, payload: buildAskMattDisclosurePayload(view) };
  },
  'ask-matt-info': (_meta, view) => {
    if (!ui.hintInfoBtn || ui.hintInfoBtn.hidden || ui.hintInfoBtn.disabled || (view.boss && view.boss.active)) return null;
    return { anchor: ui.hintInfoBtn, payload: buildAskMattDisclosurePayload(view) };
  },
  rank: (_meta, view) => resolveVisibleElDisclosure(ui.missionRankPill, buildRankDisclosurePayload, view),
  prep: (_meta, view) => resolveVisibleElDisclosure(ui.shelfPrepBadge, buildPrepDisclosurePayload, view),
  'noisy-spec': (_meta, view) => resolveVisibleElDisclosure(ui.missionNoisySpecPill, buildNoisySpecDisclosurePayload, view),
  debt: (_meta, view) => resolveVisibleElDisclosure(ui.shelfDebtBadge, buildDebtDisclosurePayload, view),
  persona: (_meta, view) => resolveVisibleElDisclosure(ui.missionPersonaPill, buildPersonaDisclosurePayload, view),
  'check-shift': (_meta, view) => resolveVisibleElDisclosure(ui.missionCheckShiftPill, buildCheckShiftDisclosurePayload, view),
  'clean-run': () => resolveVisibleElDisclosure(ui.cleanRunPill, buildCleanRunDisclosurePayload),
  brief: () => resolveVisibleElDisclosure(ui.missionDetails, () => ({
    title: ui.missionTitle.textContent,
    rows: [{ text: ui.missionText.textContent }],
  })),
  scale: (_meta, view) => resolveVisibleElDisclosure(ui.missionScalePill, buildScaleDisclosurePayload, view),
  'hand-queue': (_meta, view) => resolveVisibleElDisclosure(ui.handQueuePill, buildHandQueueDisclosurePayload, view),
  'phase-tree': (_meta, view) => resolveVisibleElDisclosure(ui.phaseTreeTrigger, buildMemoryGuide, view),
  stat: (meta, view) => {
    const escapedId = CSS.escape(meta.id);
    const mobileAnchor = ui.mobileStickyBar && !ui.mobileStickyBar.hidden
      ? ui.mobileStickyBar.querySelector(`.msb-pill[data-stat-id="${escapedId}"]`)
      : null;
    const statsAnchor = ui.stats && !ui.stats.hidden
      ? ui.stats.querySelector(`.measure[data-stat-id="${escapedId}"]`)
      : null;
    const botWorldAnchor = (!statsAnchor || statsAnchor.getBoundingClientRect().width <= 0)
      && ui.botWorld && !ui.botWorld.hidden
      ? ui.botWorld.querySelector(`[data-stat-id="${escapedId}"]`)
      : null;
    const desktopAnchor = (statsAnchor && statsAnchor.getBoundingClientRect().width > 0)
      ? statsAnchor
      : ((botWorldAnchor && botWorldAnchor.getBoundingClientRect().width > 0) ? botWorldAnchor : null);
    const anchor = desktopAnchor || mobileAnchor;
    if (!anchor) return null;
    const payload = buildStatDisclosurePayload(meta.id, view);
    return payload ? { anchor, payload } : null;
  },
  'mobile-rank': (_meta, view) => {
    const anchor = ui.mobileStickyBar && !ui.mobileStickyBar.hidden
      ? ui.mobileStickyBar.querySelector('.msb-rank')
      : null;
    if (!anchor) return null;
    const payload = buildRankDisclosurePayload(view);
    return payload ? { anchor, payload } : null;
  },
  'stack-block': (meta, view) => {
    const blk = (view.stack || []).find((b) => b.id === meta.id);
    const anchor = ui.stackBlocks && ui.stackBlocks.querySelector(`.stack-block[data-block-id="${CSS.escape(meta.id)}"]`);
    return blk && anchor ? { anchor, payload: buildStackBlockDisclosurePayload(blk) } : null;
  },
  'run-map-persona': (_meta, view) => {
    const anchor = ui.runMapBuildBar && ui.runMapBuildBar.querySelector('[data-run-build="persona"]');
    if (!anchor || ui.runMapPanel.hidden) return null;
    const payload = buildPersonaDisclosurePayload(view);
    return payload ? { anchor, payload } : null;
  },
  'run-map-files': (_meta, view) => {
    const anchor = ui.runMapBuildBar && ui.runMapBuildBar.querySelector('[data-run-build="files"]');
    return anchor && !ui.runMapPanel.hidden ? { anchor, payload: buildRunMapFilesDisclosurePayload(view) } : null;
  },
  'run-map-guardrails': (_meta, view) => {
    const anchor = ui.runMapBuildBar && ui.runMapBuildBar.querySelector('[data-run-build="guardrails"]');
    return anchor && !ui.runMapPanel.hidden ? { anchor, payload: buildRunMapGuardrailsDisclosurePayload(view) } : null;
  },
  'move-history': (_meta, view) => {
    if (!ui.moveHistoryDetails || ui.moveHistoryDetails.hidden || !ui.moveHistorySummary) return null;
    const payload = buildMoveHistoryDisclosurePayload(view);
    return payload ? { anchor: ui.moveHistorySummary, payload } : null;
  },
  'retro-offer': (meta, view) => {
    if (!view || !view.mission || !view.mission.retroWindow) return null;
    const anchor = ui.mobileConfirmInfo && !ui.mobileConfirmDock.hidden ? ui.mobileConfirmInfo : null;
    if (!anchor) return null;
    const actId = meta && meta.actId;
    const cIdx = actId === 'retro-c' ? 2 : (actId === 'retro-b' ? 1 : (actId === 'retro-a' ? 0 : -1));
    const chip = cIdx >= 0 ? (view.mission.retroChoices || [])[cIdx] : null;
    if (!chip) return null;
    const retroCount = (view.mission.retroChoices || []).length || 2;
    const whenText = retroCount === 1 ? t('learn_retro_single_when') : t('learn_retro-a_when', { n: retroCount });
    return {
      anchor,
      payload: {
        title: `★ ${chip.name}`,
        badge: getRetroChipRarityBadge(chip.rarity),
        rows: [
          { text: chip.effect || '' },
          ...(chip.cursed || chip.rarity === 'cursed' ? [{ text: t('retroCursedLockWarning') }] : []),
          { text: whenText },
        ],
      },
    };
  },
};

function resolveCustomDisclosureFromMeta(metaObj, view) {
  if (!metaObj || !view) return null;
  const resolver = DISCLOSURE_RESOLVERS[metaObj.type];
  return typeof resolver === 'function' ? resolver(metaObj, view) : null;
}

function isTouchPrimary() {
  return matchMedia('(hover: none), (pointer: coarse)').matches;
}

function canUseHoverTooltip(e) {
  if (window.innerWidth <= 780) return false;
  if (isTouchPrimary() || (e && e.pointerType === 'touch')) return false;
  maybeReleaseSuppressHover(e);
  if (suppressHoverUntilMove || infoPinned || activeModal || activeTour || activeComic || pendingRetroReplaceChoice) return false;
  return true;
}

function showCardInfo(rawActId, anchor, { pin = false } = {}) {
  const isWfPick = String(rawActId || '').startsWith('wayfinder_pick_');
  const actId = normalizeSkillId(isWfPick ? 'wayfinder' : rawActId);
  if (!dict[`learn_${actId}_when`]) return;
  const lookupId = isWfPick ? String(rawActId) : actId;
  const isRetroOption = actId === 'retro-a' || actId === 'retro-b' || actId === 'retro-c';
  const retroOfferCount = isRetroOption && kernel.S
    ? (getViewModel(kernel.S, currentLocale).mission.retroChoices || []).length
    : 0;
  const learnParams = isRetroOption
    ? { n: retroOfferCount || 2 }
    : (actId === 'compact' ? { minK: kernel.S ? getCompactMinK(kernel.S) : 75 } : {});
  const stageKey = kernel.S ? resolveLearnCopyKey(kernel.S, lookupId, 'stage', currentLocale) : null;
  const whenKey = resolveLearnCopyKey(kernel.S, lookupId, 'when', currentLocale);
  const notKey = resolveLearnCopyKey(kernel.S, lookupId, 'not', currentLocale);
  const stageContext = stageKey && dict[stageKey] ? t(stageKey, learnParams) : '';
  const when = isRetroOption && retroOfferCount === 1
    ? t('learn_retro_single_when')
    : t(whenKey, learnParams);
  const notWhen = isRetroOption && retroOfferCount === 1
    ? t('learn_retro_single_not')
    : (dict[notKey] ? t(notKey, learnParams) : '');
  const flavor = getSkillFlavor(actId, currentLocale);
  const metaSkill = SKILLS[actId];
  const cmd = metaSkill ? metaSkill.cmd : t(`act_${actId}_cmd`);
  let ru = t(`act_${actId}_ru`);
  if ((isWfPick || actId === 'handoff' || actId === 'clear' || actId === 'diagnose') && kernel.S) {
    const viewNow = getViewModel(kernel.S, currentLocale);
    const branchAct = (viewNow.actions.focused || []).find((a) => a.id === rawActId)
      || (viewNow.actions.all || []).find((a) => a.id === rawActId);
    if (branchAct && branchAct.focusLabel) ru = branchAct.focusLabel;
  } else if (kernel.S && getModePolicy(kernel.S).focusedTable && dict[`act_${actId}_focus`]) {
    ru = t(`act_${actId}_focus`);
  }
  const isCascadeStep = CASCADE_MODEL_INVOKED_IDS.has(actId);
  const isPlayableModelInvoked = !isCascadeStep && Boolean(metaSkill && metaSkill.modelInvoked);
  const modelNote = isCascadeStep
    ? `<div class="ci-row ci-model ci-cascade-step"><b>${escapeHtml(t('cardInfoCascadeLabel'))}</b> ${escapeHtml(t('cardInfoCascadeDesc'))}</div>`
    : isPlayableModelInvoked
      ? `<div class="ci-row ci-model"><b>${escapeHtml(t('cardInfoModelLabel'))}</b> ${escapeHtml(t('cardInfoModelDesc'))}</div>`
      : '';
  const forecast = buildActionForecast(rawActId);
  const forecastHtml = forecast
    ? `<span class="ci-forecast is-${forecast.zone}">${escapeHtml(forecast.text)}</span>`
    : '';
  const lossWarnHtml = forecast && forecast.lossWarning
    ? `<div class="ci-row ci-loss">⚠ ${escapeHtml(forecast.lossWarning)}</div>`
    : '';
  const guardrailHtml = forecast && forecast.guardrailNote
    ? `<div class="ci-row ci-guardrail">🛡 ${escapeHtml(forecast.guardrailNote)}</div>`
    : '';
  const primaryRowHtml = stageContext
    ? `<div class="ci-row ci-stage"><b>${escapeHtml(t('cardInfoStage'))}</b> ${escapeHtml(stageContext)}</div>`
    : `<div class="ci-row ci-when"><b>${escapeHtml(t('cardInfoWhen'))}</b> ${escapeHtml(when)}</div>`;
  const html =
    `<div class="ci-head">${forecastHtml}<span class="ci-cmd">${escapeHtml(cmd)}</span><span class="ci-ru">${escapeHtml(ru)}</span></div>`
    + primaryRowHtml
    + (notWhen ? `<div class="ci-row ci-not"><b>${escapeHtml(t('cardInfoNot'))}</b> ${escapeHtml(notWhen)}</div>` : '')
    + lossWarnHtml
    + guardrailHtml
    + modelNote
    + (flavor ? `<p class="c-info-flavor">${escapeHtml(flavor)}</p>` : '');
  let anchorMeta = null;
  if (anchor && anchor.dataset && anchor.dataset.cascadeId) {
    anchorMeta = { type: 'cascade', id: anchor.dataset.cascadeId };
  } else if (anchor && ui.mobileConfirmInfo && anchor === ui.mobileConfirmInfo) {
    anchorMeta = { type: 'mobile-dock-info', id: rawActId };
  } else if (anchor && anchor.classList && anchor.classList.contains('c-info-trigger')) {
    anchorMeta = { type: 'card-trigger', id: rawActId };
  }
  openCardInfoPopover(html, anchor, { pin, actId: rawActId, anchorMeta });
}

function resolveLiveInfoAnchor(prevEl, anchorMeta) {
  if (prevEl && prevEl.isConnected && !prevEl.disabled && !prevEl.closest('[hidden]')) return prevEl;
  if (!anchorMeta || typeof anchorMeta !== 'object') return null;
  const id = anchorMeta.id ? CSS.escape(String(anchorMeta.id)) : '';
  if ((anchorMeta.type === 'shelf-item' || anchorMeta.type === 'shelf') && id) {
    return document.querySelector(`.shelf-card[data-shelf-id="${id}"]`);
  }
  if (anchorMeta.type === 'shelf-track' && id) {
    return document.querySelector(`.shelf-track-step[data-track-id="${id}"]`);
  }
  if ((anchorMeta.type === 'shelf-chip' || anchorMeta.type === 'chip') && id) {
    return document.querySelector(`.retro-chip-pill[data-chip-id="${id}"]`);
  }
  if (anchorMeta.type === 'stack-block' && id) {
    return document.querySelector(`.stack-block[data-block-id="${id}"]`);
  }
  if (anchorMeta.type === 'cascade' && id) {
    return document.querySelector(`.cascade-chip-btn[data-cascade-id="${id}"]`);
  }
  if (anchorMeta.type === 'card-trigger' && id) {
    const actEl = document.querySelector(`[data-ga-action="${id}"]`);
    return actEl && actEl.parentElement ? actEl.parentElement.querySelector('.c-info-trigger') : null;
  }
  if (anchorMeta.type === 'stat' && id) {
    return document.querySelector(`[data-stat-id="${id}"]`);
  }
  if (anchorMeta.type === 'mobile-dock-info') {
    return ui.mobileConfirmInfo || null;
  }
  return null;
}

function rebindPinnedInfoAnchor() {
  if (!infoPinned || !ui.cardInfo || ui.cardInfo.hidden) return;
  const live = resolveLiveInfoAnchor(infoOwner, infoAnchorMeta);
  if (live) {
    infoOwner = live;
    live.setAttribute('aria-describedby', 'card-info');
    if (isInfoToggleTrigger(live)) {
      live.setAttribute('aria-expanded', 'true');
    }
  }
}

function hideCardInfo({ restoreFocus = false } = {}) {
  const prevOwner = infoOwner;
  const prevMeta = infoAnchorMeta;
  const wasFocusInside = Boolean(ui.cardInfo && ui.cardInfo.contains(document.activeElement));
  if (infoOwner && infoOwner.getAttribute('aria-describedby') === 'card-info') {
    infoOwner.removeAttribute('aria-describedby');
  }
  if (isInfoToggleTrigger(infoOwner)) {
    infoOwner.setAttribute('aria-expanded', 'false');
  }
  if (infoAnchorMeta && infoAnchorMeta.type === 'move-history' && ui.moveHistoryDetails) {
    ui.moveHistoryDetails.open = false;
  }
  if (infoPinned) {
    armSuppressHover();
  }
  ui.cardInfo.hidden = true;
  ui.cardInfo.setAttribute('role', 'tooltip');
  ui.cardInfo.removeAttribute('aria-label');
  ui.cardInfo.classList.remove('is-pinned', 'is-anchored', 'is-floating', 'is-stack-popover');
  ui.cardInfo.style.left = '';
  ui.cardInfo.style.top = '';
  ui.cardInfo.style.maxWidth = '';
  infoOwner = null;
  infoPinned = false;
  infoActId = null;
  infoAnchorMeta = null;
  if (restoreFocus || wasFocusInside) {
    const target = resolveLiveInfoAnchor(prevOwner, prevMeta);
    if (target && !target.disabled && !target.closest('[hidden]') && !target.closest('[inert]')) {
      target.focus({ preventScroll: true });
    }
  }
}

function computeProportionalFlaskHeights(tokensList, availPx, gapPx = 4, scaleMax = 172, minBlkPx = 22) {
  const n = tokensList.length;
  if (!n || !(availPx > 20)) return [];
  const sumK = tokensList.reduce((acc, k) => acc + Math.max(0, Number(k) || 0), 0);
  if (sumK <= 0) return tokensList.map(() => minBlkPx);
  const totalGaps = Math.max(0, n - 1) * gapPx;
  const targetTopPx = availPx * (sumK / scaleMax);
  const availBlocksPx = Math.max(n * 4, targetTopPx - totalGaps);
  const effMin = Math.min(minBlkPx, availBlocksPx / n);
  const weights = tokensList.map((k) => Math.max(1, Number(k) || 1));
  const heights = new Array(n).fill(0);
  const fixed = new Array(n).fill(false);
  let remPx = availBlocksPx;
  for (let iter = 0; iter < n; iter++) {
    let remWeight = 0;
    for (let i = 0; i < n; i++) if (!fixed[i]) remWeight += weights[i];
    if (remWeight <= 0) break;
    let clampedAny = false;
    for (let i = 0; i < n; i++) {
      if (fixed[i]) continue;
      const h = (remPx * weights[i]) / remWeight;
      if (h < effMin - 0.01) {
        heights[i] = effMin;
        fixed[i] = true;
        remPx -= effMin;
        clampedAny = true;
      }
    }
    if (!clampedAny) {
      for (let i = 0; i < n; i++) {
        if (!fixed[i]) heights[i] = (remPx * weights[i]) / remWeight;
      }
      break;
    }
  }
  const rounded = heights.map((h) => Math.max(4, Math.floor(h * 10) / 10));
  const totalRounded = rounded.reduce((a, b) => a + b, 0);
  if (totalRounded > availBlocksPx + 0.05 && totalRounded > 0) {
    const scale = availBlocksPx / totalRounded;
    return rounded.map((h) => Math.max(4, Math.floor(h * scale * 10) / 10));
  }
  return rounded;
}

function syncFlaskProportions() {
  if (!ui.flaskTube || !ui.stackBlocks) return;
  const blocks = [...ui.stackBlocks.querySelectorAll('.stack-block')];
  if (window.innerWidth <= 780) {
    ui.stackBlocks.classList.remove('is-dense-stack');
    for (const b of blocks) b.style.removeProperty('--blk-px');
    if (ui.flaskGhost) {
      ui.flaskGhost.style.removeProperty('--ghost-px');
      ui.flaskGhost.style.removeProperty('--ghost-bottom-px');
      ui.flaskGhost.classList.remove('is-thin');
    }
    return;
  }
  const cs = getComputedStyle(ui.flaskTube);
  const padTop = parseFloat(cs.paddingTop) || 0;
  const padBottom = parseFloat(cs.paddingBottom) || 0;
  const padY = padTop + padBottom;
  const availPx = ui.flaskTube.clientHeight - padY;
  if (!(availPx > 20)) return;
  if (blocks.length) {
    const tokensList = blocks.map((b) => Number(b.dataset.tokensK) || 8);
    const sumK = tokensList.reduce((acc, k) => acc + Math.max(0, k), 0);
    const baseGapPx = 4;
    const targetTopPx = availPx * (sumK / 172);
    const needsDense = blocks.length > 1
      && (targetTopPx - (blocks.length - 1) * baseGapPx < blocks.length * 18);
    const effGapPx = needsDense ? 2 : baseGapPx;
    const heights = computeProportionalFlaskHeights(tokensList, availPx, effGapPx, 172, needsDense ? 10 : 22);
    const isDense = needsDense || heights.some((h) => h < 18);
    ui.stackBlocks.classList.toggle('is-dense-stack', isDense);
    blocks.forEach((b, i) => {
      if (heights[i] > 0) b.style.setProperty('--blk-px', `${heights[i]}px`);
    });
  } else {
    ui.stackBlocks.classList.remove('is-dense-stack');
  }
  if (ui.flaskGhost && !ui.flaskGhost.hidden) {
    const rawCurK = Math.max(0, Number(ui.flaskGhost.dataset.curK) || 0);
    const rawNextK = Math.max(0, Number(ui.flaskGhost.dataset.nextK) || 0);
    const lowK = Math.min(172, Math.min(rawCurK, rawNextK));
    const highK = Math.min(172, Math.max(rawCurK, rawNextK));
    const bottomPx = Math.round((padBottom + availPx * (lowK / 172)) * 10) / 10;
    const rawSpanPx = availPx * ((highK - lowK) / 172);
    const ghostPx = Math.max(2, Math.floor(rawSpanPx * 10) / 10);
    ui.flaskGhost.style.setProperty('--ghost-bottom-px', `${bottomPx}px`);
    ui.flaskGhost.style.setProperty('--ghost-px', `${ghostPx}px`);
    ui.flaskGhost.classList.toggle('is-thin', ghostPx < 20);
  }
}

function showStackHoverPreview(actId) {
  if (!ui.stackZonePreview || !kernel.S) return;
  const S = kernel.S;
  const resetGhost = () => {
    if (ui.flaskGhost) {
      ui.flaskGhost.hidden = true;
      ui.flaskGhost.textContent = '';
      delete ui.flaskGhost.dataset.dir;
      delete ui.flaskGhost.dataset.zone;
    }
    if (ui.stackBlocks) {
      ui.stackBlocks.querySelectorAll('.stack-block.is-preview-remove').forEach((el) => el.classList.remove('is-preview-remove'));
    }
    if (ui.flaskMiniBars) {
      ui.flaskMiniBars.querySelectorAll('.flask-mini-seg.is-preview-remove').forEach((el) => el.classList.remove('is-preview-remove'));
    }
  };
  resetGhost();
  if (S.mission && S.mission.retroWindow) {
    ui.stackZonePreview.hidden = true;
    return;
  }
  const preview = predictActionContextPreview(S, actId);
  if (!preview) {
    ui.stackZonePreview.hidden = true;
    return;
  }
  glance(preview.zone);
  const curK = preview.curK;
  const paintGhost = (dir, deltaK, nextK, zoneId) => {
    if (!ui.flaskGhost) return;
    const absK = Math.abs(deltaK);
    const baseK = dir === 'remove' ? Math.max(0, nextK) : Math.max(0, curK);
    const bottomPct = Math.max(0, Math.min(88, (baseK / 172) * 100));
    const spanPct = Math.max(8, Math.min(44, (absK / 172) * 100));
    const clampedHeightPct = Math.max(8, Math.min(spanPct, 100 - bottomPct));
    ui.flaskGhost.style.setProperty('--ghost-k', String(Math.max(10, Math.min(44, absK))));
    ui.flaskGhost.style.setProperty('--ghost-bottom', `${bottomPct.toFixed(2)}%`);
    ui.flaskGhost.style.setProperty('--ghost-height', `${clampedHeightPct.toFixed(2)}%`);
    ui.flaskGhost.dataset.deltaK = String(absK);
    ui.flaskGhost.dataset.curK = String(Math.max(0, curK));
    ui.flaskGhost.dataset.nextK = String(Math.max(0, nextK));
    ui.flaskGhost.dataset.dir = dir;
    ui.flaskGhost.dataset.zone = zoneId;
    const sign = dir === 'remove' ? '−' : '+';
    ui.flaskGhost.innerHTML = `<span class="flask-ghost-label"><span class="ghost-delta">${sign}${absK}k</span><span class="ghost-after">→ ${nextK}k</span></span>`;
    ui.flaskGhost.hidden = false;
    syncFlaskProportions();
  };
  const markRemovableBlocks = (removedIds, removedAll) => {
    const removedSet = new Set(removedIds || []);
    if (ui.stackBlocks) {
      const blocks = [...ui.stackBlocks.querySelectorAll('.stack-block')];
      for (const b of blocks) {
        if (removedAll || (b.dataset.blockId && removedSet.has(b.dataset.blockId))) {
          b.classList.add('is-preview-remove');
        }
      }
    }
    if (ui.flaskMiniBars) {
      const segs = [...ui.flaskMiniBars.querySelectorAll('.flask-mini-seg')];
      const stack = Array.isArray(S.stack) ? S.stack : [];
      segs.forEach((seg, idx) => {
        const blk = stack[idx];
        if (removedAll || (blk && removedSet.has(blk.id))) {
          seg.classList.add('is-preview-remove');
        }
      });
    }
  };

  if (preview.stageChanged || preview.unchanged || preview.deltaK === 0) {
    ui.stackZonePreview.hidden = true;
    return;
  }

  if (preview.deltaK < 0) {
    if (actId === 'subagent') {
      const subNextK = preview.simulated ? preview.nextK : GAME_RULES.getSubagentNetAfterK(S);
      const clampedNextK = Math.max(0, Math.min(172, subNextK));
      const loK = Math.min(curK, clampedNextK);
      const hiK = Math.max(curK, clampedNextK);
      ui.stackZonePreview.style.left = `${Math.min(100, (loK / 172) * 100).toFixed(2)}%`;
      ui.stackZonePreview.style.width = `${Math.max(1.5, ((hiK - loK) / 172) * 100).toFixed(2)}%`;
      ui.stackZonePreview.dataset.zone = preview.zone;
      ui.stackZonePreview.hidden = false;
    } else {
      ui.stackZonePreview.hidden = true;
    }
    markRemovableBlocks(preview.removedIds, preview.removedAll);
    paintGhost('remove', curK - preview.nextK, preview.nextK, preview.zone);
    return;
  }

  const clampedNextK = Math.min(172, preview.nextK);
  const leftPct = Math.min(100, (curK / 172) * 100);
  const widthPct = Math.max(1.5, ((clampedNextK - curK) / 172) * 100);
  ui.stackZonePreview.style.left = `${leftPct.toFixed(2)}%`;
  ui.stackZonePreview.style.width = `${widthPct.toFixed(2)}%`;
  ui.stackZonePreview.dataset.zone = preview.zone;
  ui.stackZonePreview.hidden = false;
  paintGhost('add', preview.deltaK, preview.nextK, preview.zone);
}

function clearStackHoverPreview() {
  if (ui.stackZonePreview) ui.stackZonePreview.hidden = true;
  if (ui.flaskGhost) {
    ui.flaskGhost.hidden = true;
    ui.flaskGhost.textContent = '';
    delete ui.flaskGhost.dataset.dir;
    delete ui.flaskGhost.dataset.zone;
  }
  if (ui.stackBlocks) {
    ui.stackBlocks.querySelectorAll('.stack-block.is-preview-remove').forEach((el) => el.classList.remove('is-preview-remove'));
  }
  if (ui.flaskMiniBars) {
    ui.flaskMiniBars.querySelectorAll('.flask-mini-seg.is-preview-remove').forEach((el) => el.classList.remove('is-preview-remove'));
  }
}

function attachHoverTip(el, actId) {
  el.addEventListener('pointerenter', (e) => {
    showStackHoverPreview(actId);
    if (!canUseHoverTooltip(e)) return;
    if (!fastMode && !el.disabled && e.pointerType === 'mouse') soundEngine.playCue('paper');
    showCardInfo(actId, el, { pin: false });
  });
  el.addEventListener('pointerleave', () => {
    clearStackHoverPreview();
    if (!infoPinned && infoOwner === el) hideCardInfo();
  });
  el.addEventListener('focus', () => {
    showStackHoverPreview(actId);
    if (isDesktopAnchoredInspector() && !infoPinned && !activeModal && !activeTour && !activeComic && !pendingRetroReplaceChoice) {
      showCardInfo(actId, el, { pin: false });
    }
  });
  el.addEventListener('blur', () => {
    clearStackHoverPreview();
    if (!infoPinned && infoOwner === el) hideCardInfo();
  });
}

function hideMobileToast() {
  clearTimeout(mobileToastTimer);
  if (ui.mobileToast) {
    delete ui.mobileToast.dataset.systemNotice;
    ui.mobileToast.hidden = true;
  }
}

function maybeShowMobileToast() {
  // ADR 0009: #news updates in-place on desktop without popping a floating top toast.
  // Keep active trophy or system warning/conflict toasts visible until dismissed or expired.
  if (ui.mobileToast && !ui.mobileToast.hidden && (ui.mobileToast.dataset.tone === 'trophy' || ui.mobileToast.dataset.systemNotice === '1')) {
    return;
  }
  hideMobileToast();
}

function showNoticeToast(stamp, text, { tone = 'danger', stats = '', durationMs = 4200 } = {}) {
  if (!ui.mobileToast) return;
  ui.mobileToast.dataset.tone = tone;
  ui.mobileToast.dataset.systemNotice = '1';
  ui.mobileToast.innerHTML =
    `<div class="mtoast-head">`
    + `<span class="mtoast-stamp">${escapeHtml(String(stamp || ''))}</span>`
    + (stats ? `<span class="mtoast-stats">${escapeHtml(String(stats))}</span>` : '')
    + `</div>`
    + `<p class="mtoast-text">${escapeHtml(String(text || ''))}</p>`;
  ui.mobileToast.hidden = false;
  clearTimeout(mobileToastTimer);
  mobileToastTimer = setTimeout(() => { hideMobileToast(); }, durationMs);
}

function showTrophyToast(trophyId) {
  if (!ui.mobileToast || !trophyId) return;
  const tr = TROPHIES.find((item) => item.id === trophyId);
  const icon = tr ? tr.icon : '🏆';
  const title = t(`trophy_${trophyId}_title`);
  const reward = t(`trophy_${trophyId}_reward`);
  ui.mobileToast.dataset.tone = 'trophy';
  ui.mobileToast.innerHTML =
    `<div class="mtoast-head">`
    + `<span class="mtoast-stamp">${escapeHtml(t('trophyToastStamp'))}</span>`
    + `<span class="mtoast-stats">${icon} ${escapeHtml(title)}</span>`
    + `</div>`
    + `<p class="mtoast-text">${escapeHtml(reward)}</p>`;
  ui.mobileToast.hidden = false;
  clearTimeout(mobileToastTimer);
  mobileToastTimer = setTimeout(() => { ui.mobileToast.hidden = true; }, 3800);
}

let pendingTurnTrophyIds = [];

function awardDuelChallengerWithToast() {
  if (staleSession || isResetGenerationStale()) return false;
  if (!unlockTrophy('duel_challenger')) return false;
  if (!lastRunEarnedTrophies.includes('duel_challenger')) {
    lastRunEarnedTrophies.push('duel_challenger');
  }
  showTrophyToast('duel_challenger');
  soundEngine.playCue('trophy');
  syncDOM();
  return true;
}

function syncMilestoneRecords(view) {
  if (staleSession || isResetGenerationStale()) return { changed: false, newlyEarned: [] };
  if (!view || !view.run || !view.run.active) {
    return { changed: false, newlyEarned: [] };
  }
  let changed = false;
  const newlyEarned = [];
  const completedCount = (view.run.completedNodes || []).length;
  if (view.run.victoryLocked && !fridayMilestoneRecorded) {
    fridayMilestoneRecorded = true;
    changed = true;
    if (unlockTrophy('run_winner')) {
      newlyEarned.push('run_winner');
      if (!lastRunEarnedTrophies.includes('run_winner')) {
        lastRunEarnedTrophies.push('run_winner');
      }
      showTrophyToast('run_winner');
      syncUnseenTrophiesUI();
    }
    const clearedDays = Math.max(5, Number(view.run.daysCleared) || 0, completedCount);
    updateRunRecord(view.run, true, { countRunFinish: true, minDays: clearedDays });
  }
  if (completedCount >= 8 && !overtime8MilestoneRecorded) {
    overtime8MilestoneRecorded = true;
    changed = true;
    if (unlockTrophy('overtime_8')) {
      newlyEarned.push('overtime_8');
      if (!lastRunEarnedTrophies.includes('overtime_8')) {
        lastRunEarnedTrophies.push('overtime_8');
      }
      showTrophyToast('overtime_8');
      syncUnseenTrophiesUI();
    }
    const clearedDays = Math.max(8, Number(view.run.daysCleared) || 0, completedCount);
    updateRunRecord(view.run, true, { countRunFinish: false, minDays: clearedDays });
  }
  for (const id of newlyEarned) {
    if (!pendingTurnTrophyIds.includes(id)) pendingTurnTrophyIds.push(id);
  }
  return { changed, newlyEarned };
}

function syncOutcomeRecords(view) {
  if (staleSession || isResetGenerationStale()) return [];
  if (!view || (view.status !== 'won' && view.status !== 'lost')) return [];
  if (victoryRecordedForRun) return [];
  victoryRecordedForRun = true;
  const isBoss = Boolean(view.boss && view.boss.active);
  const isDaily = Boolean(view.daily && view.daily.active);
  const isRun = Boolean(view.run && view.run.active);
  if (isBoss) {
    if (view.status === 'won') {
      saveMeta({ bossUnlocked: true, bossDefeated: true });
      unlockStrip('strip_boss_matt_twist');
    }
  } else if (isDaily) {
    recordDailyOutcome(view.daily, view.status === 'won', view.resources.repoHealth);
  } else if (isRun) {
    const runCleared = view.status === 'won' || Boolean(view.run && view.run.victoryLocked);
    const shouldCountFinish = runCleared && !fridayMilestoneRecorded;
    if (runCleared) fridayMilestoneRecorded = true;
    updateRunRecord(view.run, runCleared, { countRunFinish: shouldCountFinish });
  } else if (view.status === 'won') {
    markStageCleared(view.campaign.stageNum);
    if (view.campaign.startStage === 1) {
      recordPlayedScenarios((kernel.S && kernel.S.playedScenarios) || []);
      const nextSummary = {
        archetypeId: view.campaign.epilogue ? view.campaign.epilogue.id : 'architect',
        archetypeTitle: view.campaign.epilogue ? view.campaign.epilogue.title : t('epilogue_architect_title'),
        tornadoHits: (view.trail && view.trail.tornadoHits) || 0,
        clearedStages: view.campaign.stagesCleared,
      };
      saveMeta({
        campaignRunCount: (Number(meta.campaignRunCount) || 0) + 1,
        bossUnlocked: true,
        lastCampaignSummary: nextSummary,
      });
    }
  }
  refreshDailyStreakForToday();
  const earnedTrophies = evaluateOutcomeTrophies(view, {
    dailyWins: dailyHistory.wins,
    dailyLiveWins: typeof dailyHistory.liveWins === 'number' ? dailyHistory.liveWins : dailyHistory.wins,
    dailyStreak: dailyHistory.streak,
  });
  const newlyEarned = [];
  for (const id of earnedTrophies) {
    if (unlockTrophy(id)) newlyEarned.push(id);
  }
  for (const id of newlyEarned) {
    if (!lastRunEarnedTrophies.includes(id)) lastRunEarnedTrophies.push(id);
    if (!pendingTurnTrophyIds.includes(id)) pendingTurnTrophyIds.push(id);
  }
  return newlyEarned;
}

function recordCodexFromStep(S, actId = '') {
  if (staleSession || isResetGenerationStale()) return;
  if (!S || !actId) return;
  recordMastery(S);
  const unlocked = collectCodexUnlocks(S, actId);
  if (unlocked.length > 0) markCodexSeen(unlocked);
}

// =========================================================
// ACTION EXECUTION
// =========================================================
function selectRetroCard(actId, shelfFull) {
  armSuppressHover();
  hideCardInfo();
  if (shelfFull && isRetroChipSelectionId(actId)) {
    pendingRetroReplaceChoice = actId;
    soundEngine.playClick();
    if (isMobileM2Viewport()) openMobileSheet('retro');
    syncDOM();
    return;
  }
  stepAction(actId);
}

function completeAcceptedStep(payload, uiCtx = null) {
  hintData = null;
  activeMattPokeIndex = null;
  hintCountedThisTurn = false;
  directHintCountedThisTurn = false;

  const S = kernel.S;
  if (!S) return;
  const actId = (uiCtx && uiCtx.actId) || (typeof payload === 'string' ? payload : (payload && payload.id)) || '';
  const prevStage = uiCtx ? uiCtx.prevStage : lastKnownStage;
  const view = getViewModel(S, currentLocale);

  if (!view.run.active && !(view.daily && view.daily.active) && prevStage !== null && S.stage !== prevStage) {
    markStageCleared(prevStage + 1);
    levelEntrySnapshot = G.snapshot();
    hintsUsed = 0;
  }
  lastKnownStage = S.stage;

  recordCodexFromStep(S, actId);
  syncMilestoneRecords(view);
  syncOutcomeRecords(view);
  const earnedTrophiesThisTurn = pendingTurnTrophyIds.slice();
  pendingTurnTrophyIds = [];

  if (uiCtx) {
    // Audio cues (cancel any stale delayed cues from the previous turn first)
    soundEngine.cancelScheduledCues('turn');
    const primaryCue = cueKindForOutcome(view, actId);
    soundEngine.playCue(primaryCue);
    if (view.boss && view.boss.active && view.status === 'playing') {
      const bossPlan = planBossTurnCues({
        primaryCue,
        enteredPhase2: uiCtx.prevBossPhase === 1 && view.boss.phase >= 2,
        gainedSuperReady: uiCtx.prevBossSuper < 100 && view.boss.superCharge >= 100,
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
    } else if (view.status === 'playing' && uiCtx.prevShift === 'day' && S.shift === 'night') {
      soundEngine.scheduleCue('shift_night', 140, {
        tag: 'turn',
        guard: () => Boolean(kernel.S && G.status() === 'playing' && kernel.S.shift === 'night'),
      });
    }
    if (earnedTrophiesThisTurn.length > 0 && !VICTORY_FANFARE_CUES.has(primaryCue)) {
      soundEngine.playCue('trophy');
    }

    // Schedule non-blocking hand fan-in on phase / window transitions
    const nowRetro = Boolean(S.mission && S.mission.retroWindow);
    if (!isMotionReduced() && (S.stage !== prevStage || S.shift !== uiCtx.prevShift || nowRetro !== uiCtx.prevRetro || actId === 'clear' || actId === 'handoff')) {
      pendingHandDeal = true;
    }
    if (!fastMode && !view.boss?.active && view.status === 'playing') {
      const stageDone = S.stage !== prevStage;
      const filed = view.feedback.ok && !view.feedback.rolledBack && view.feedback.notice !== 'tacticalTornado'
        && view.shelf.some(item => !item.id.startsWith('chip-') && !uiCtx.prevShelfMap.has(item.id)
          && (item.status === 'done' || item.id === 'tickets'));
      if (stageDone || filed) soundEngine.scheduleCue('seal', 270, { tag: 'turn' });
      if (pendingHandDeal && !stageDone) soundEngine.scheduleCue('deal', 120, { tag: 'turn' });
    }
  }

  if (uiCtx && S.project && S.ok && !S.rolledBack && ['triage','diagnose'].includes(actId)) {
    const sceneId = actId === 'triage' ? 'hooks-mail' : 'hooks-reproduction';
    if (S.project.scenes.some(x=>x.id===sceneId) && !S.project.seen.includes(sceneId)) S.project.seen.push(sceneId);
  }
  if (uiCtx && S.project && S.stage !== prevStage && !activeComic && view.lastStageDebrief?.stageNum === 1) {
    for (const scene of S.project.scenes) {
      if (['checkout-clicks','checkout-orchestration'].includes(scene.id) && !S.project.seen.includes(scene.id)) S.project.seen.push(scene.id);
    }
  }
  persistActiveState();
  syncJitCuesOnView(view, { reset: false });

  // Prepare optional debrief modal BEFORE the single syncDOM(view) pass so mistake->/retro rebuilds hand only once (F9)
  // Ship Week v2 (campaign_interceptors): NEVER auto-open #debrief-modal over /retro; use on-demand R18 debrief button instead.
  const isCampaignRetroNow = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
  const shouldOpenAutoDebrief = Boolean(
    !isCampaignRetroNow
    && uiCtx
    && !uiCtx.prevRetro
    && S.mission
    && S.mission.retroWindow
    && !fastMode
    && !activeComic
    && (S.levelLog || []).some((e) => !e.ok),
  );
  // Use the completed log after the final move (including a /retro choice).
  // The next board is already saved, but its controls wait for the player.
  const showStageResult = Boolean(
    uiCtx && isMainCampaignState(S) && S.stage !== prevStage && view.status === 'playing'
    && view.lastStageDebrief && !activeComic,
  );
  if (showStageResult) {
    debriefModalSource = 'transition';
    setModal('debrief', { skipSync: true });
  } else if (shouldOpenAutoDebrief) {
    debriefModalSource = 'stage';
    renderDebriefInto(ui.debriefBody, S);
    ui.debriefTitle.textContent = (view.debrief && view.debrief.title) || t('debriefTitle', { n: S.mission.num });
    if (ui.debriefClose) ui.debriefClose.textContent = t('debriefCloseBtn');
    setModal('debrief', { skipSync: true });
  }

  syncDOM(view);

  if (uiCtx) {
    const nowRetroAfterSync = Boolean(S.mission && S.mission.retroWindow);
    if (!uiCtx.prevRetro && nowRetroAfterSync && (actId === 'implement' || actId === 'implement-spec' || actId === 'review_fix') && !isMotionReduced() && ui.objects) {
      triggerOverlayAnim(ui.objects, 'is-retro-defer', 340);
    }
    if (!showStageResult && !(view.boss && view.boss.active) && !(view.run.active && view.run.phase === 'map')) {
      const postStackIds = new Set((S.stack || []).map((b) => b.id));
      const actuallyRemovedNoiseK = S.stage === prevStage
        ? uiCtx.prevStack
          .filter((b) => b.noise && !b.jargon && !postStackIds.has(b.id))
          .reduce((sum, b) => sum + b.tokensK, 0)
        : 0;
      const subagentReviewApplied = Boolean(
        S.stage === prevStage && !uiCtx.prevSubagentReviewed && S.mission && S.mission.subagentReviewed,
      );
      orchestrateMoveVfx({
        actId,
        sourcePt: uiCtx.sourcePt,
        noisePt: uiCtx.noisePt,
        removedNoiseK: actuallyRemovedNoiseK,
        subagentReviewApplied,
        jargonPt: uiCtx.jargonPt,
        prevShift: uiCtx.prevShift,
        prevHealth: uiCtx.prevHealth,
        prevContextK: uiCtx.prevContextK,
        prevStackIds: uiCtx.prevStackIds,
        stackLayers: uiCtx.stackLayers,
        prevShelfMap: uiCtx.prevShelfMap,
        prevTicketsDone: S.stage === prevStage ? uiCtx.prevTicketsDone : null,
        prevZone: uiCtx.prevZone,
        prevRetroIds: uiCtx.prevRetroIds,
        view,
        S,
      });
    }
    if (!showStageResult && (!view.run.active || view.run.phase === 'stage')) {
      maybeShowMobileToast(view);
    }

    // Check if a milestone comic strip or secret boss twist strip should auto-open
    if (view.boss && view.boss.active && view.status === 'won' && !fastMode) {
      openComicStrip('strip_boss_matt_twist', { isRewatch: false, suppressCue: true });
    } else if (!showStageResult && !view.run.active && !(view.daily && view.daily.active) && !(view.boss && view.boss.active) && (S.stage !== prevStage || view.status === 'won')) {
      maybeOpenStripForCurrentState();
    }
    if (showStageResult || (view.status === 'won' && !view.boss?.active && !activeComic)) {
      playVictory(view, showStageResult);
    }
    if (!showStageResult && S.ok && !S.rolledBack && S.project && !activeComic && activeModal === null) {
      if (actId === 'wizard' && S.mission?.num === 8 && S.project.scenes.some((x) => x.id === 'bot-back')) {
        maybeOpenPayoffScene('bot-back');
      } else if (actId === 'arch' && S.mission?.num === 6 && S.project.scenes.some((x) => x.id === 'six-copies')) {
        maybeOpenPayoffScene('six-copies');
      } else if (actId === 'implement-spec' && S.mission?.num === 9 && !uiCtx.prevSceneIds?.has('receipt-mismatch') && S.project.scenes.some((x) => x.id === 'receipt-mismatch')) {
        maybeOpenPayoffScene('receipt-mismatch');
      }
    }
  }
}

// Presentation preferences never participate in the save, clock or RNG.
function rememberReplay(key,value) {
  saveJson(REPLAY_KEY,{...loadPlainObject(REPLAY_KEY),[key]:value});
}

function resultReplayKey() {
  const last=kernel.S.lastStageDebrief;
  const task=kernel.S.project?.materials.find(item=>item.stage===last.stageNum)?.task;
  return 'result/'+last.stageNum+'/'+(task || last.entries[0]?.stageTitle?.key || '');
}

function stepAction(actIdOrObj, extra = null) {
  if (activeModal !== null || activeComic !== null || activeTour !== null || G.status() !== 'playing') return;
  if (isResetGenerationStale()) return;
  const actId = typeof actIdOrObj === 'string' ? actIdOrObj : (actIdOrObj && actIdOrObj.id);
  if (!actId) return;
  if (!actIdOrObj.target && getModePolicy(kernel.S).projectHistory && openWorkshop(kernel.S,actId,t,stepAction,buildActionForecast,G.legalActions)) {
    hideCardInfo();
    clearStackHoverPreview();
    return;
  }
  if (kernel.S.project && kernel.S.mission.num <= 3 && !actIdOrObj.target && ['grill','triage','diagnose'].includes(actId)) {
    const action = G.legalActions().find(a => a.id === actId);
    if (action?.targets?.length) {
      hideCardInfo();
      renderMobileConfirmDock(getViewModel(kernel.S,currentLocale));
      const key=kernel.S.mission.scenarioId+'/'+actId;
      askActOne(action,t,choice=>{
        const turn=kernel.S.turn;
        stepAction(choice);
        if (kernel.S.turn>turn && kernel.S.ok) rememberReplay(key,choice.target);
      },kernel.S,buildActionForecast,loadPlainObject(REPLAY_KEY)[key]);
      return;
    }
  }
  if (actId === 'subagent' && getModePolicy(kernel.S).projectHistory && !actIdOrObj.target) {
    const options = GAME_RULES.assignmentOptions(kernel.S);
    if (options.length > 1) {
      const dialog = $('#project-journal');
      const body = $('#project-body');
      setJournalChrome('picker', document.activeElement);
      $('#project-title').textContent = t('projectSelect');
      body.replaceChildren();
      for (const job of options) {
        const button = document.createElement('button');
        button.className = 'ga-button';
        button.textContent = t(job.labelKey) + ' · ' + job.tokensK + 'k v' + job.sourceVersion + ' · ' + buildActionForecast('subagent',job.target).text;
        button.onclick = () => { journalOpener = null; dialog.close(); stepAction({id:actId,target:job.target}); };
        body.append(button);
      }
      dialog.showModal();
      return;
    }
  }
  // Record the launch point before the drawer or touch confirmation dock closes.
  const sourceActionEl = [...document.querySelectorAll(`[data-ga-action="${CSS.escape(actId)}"]`)].find(isElementRendered);
  const sourcePt = sourceActionEl ? getElCenter(sourceActionEl) : null;
  armSuppressHover();
  hideCardInfo();
  clearStackHoverPreview();
  pendingRetroReplaceChoice = null;
  moreDrawerOpen = false;
  mobileFocusedAction = null;
  if (ui.news) ui.news.classList.remove('is-expanded');
  closeMobileSheet({ clearRetro: false });
  // Clean immediate interruption of any active VFX on next click (never blocks input)
  clearVfxTimers();
  vfxEngine.clearAll();
  const prevS = kernel.S;
  const prevView = getViewModel(prevS, currentLocale);
  const prevStage = prevS.stage;
  const prevRetro = Boolean(prevS.mission && prevS.mission.retroWindow);
  const prevShift = prevS.shift;
  const prevHealth = prevS.repoHealth;
  const prevContextK = prevS.contextK;
  const prevStack = (prevS.stack || []).map((b) => ({
    id: b.id,
    tokensK: Number(b.tokensK) || 0,
    noise: Boolean(b.noise),
    jargon: Boolean(b.jargon),
  }));
  const prevStackIds = new Set(prevStack.map((b) => b.id));
  const prevSubagentReviewed = Boolean(prevS.mission && prevS.mission.subagentReviewed);
  const prevShelfMap = new Map(
    (prevView.shelf || []).filter((it) => !it.id.startsWith('chip-')).map((it) => [it.id, it.status]),
  );
  const prevRetroIds = new Set((prevS.shelf && prevS.shelf.retroChips) || []);
  const prevSceneIds = new Set((prevS.project && Array.isArray(prevS.project.scenes) ? prevS.project.scenes : []).map((sc) => sc.id));
  const prevBossPhase = prevS.boss && prevS.boss.active ? prevS.boss.phase : 0;
  const prevBossSuper = prevS.boss && prevS.boss.active ? prevS.boss.superCharge : 0;

  const heaviestNoise = (prevS.stack || [])
    .filter((b) => b.noise && !b.jargon && b.kind !== 'tornado' && !b.compacted)
    .sort((a, b) => (b.tokensK || 0) - (a.tokensK || 0))[0] || null;
  const noiseEl = heaviestNoise && ui.stackBlocks
    ? ui.stackBlocks.querySelector(`.stack-block[data-block-id="${CSS.escape(heaviestNoise.id)}"]`)
    : null;
  const noisePt = noiseEl ? getElCenter(noiseEl) : null;
  const jargonBlk = (prevS.stack || []).find((b) => b.jargon && !b.clarified) || null;
  const jargonEl = jargonBlk && ui.stackBlocks
    ? ui.stackBlocks.querySelector(`.stack-block[data-block-id="${CSS.escape(jargonBlk.id)}"]`)
    : null;
  const jargonPt = jargonEl ? getElCenter(jargonEl) : null;

  let payload = actIdOrObj;
  if (extra && typeof extra === 'object' && Number.isInteger(extra.replaceSlot)) {
    payload = { id: actId, replaceSlot: extra.replaceSlot };
  }
  activeUiStepContext = {
    actId,
    prevStage,
    prevRetro,
    prevShift,
    prevHealth,
    prevContextK,
    prevStack,
    prevStackIds,
    stackLayers: isMotionReduced() ? [] : sampleStack(ui.flaskTube),
    prevSubagentReviewed,
    prevShelfMap,
    prevTicketsDone: prevS.shelf.ticketsDoneCount,
    prevZone: prevS.zone.id,
    prevRetroIds,
    prevSceneIds,
    prevBossPhase,
    prevBossSuper,
    sourcePt,
    noisePt,
    jargonPt,
  };
  pendingTurnTrophyIds = [];
  if (migrationNoticeVisible) migrationNoticeVisible = false;
  try {
    G.step(payload);
    if (actId === 'wayfinder' && kernel.S.mission.release?.map && kernel.S.ok && G.status() === 'playing') {
      openWayfinderMap(kernel.S,t,stepAction,buildActionForecast,G.legalActions);
    }
  } finally {
    activeUiStepContext = null;
    mobileCommitInFlight = false;
    pendingTurnTrophyIds = [];
  }
}

// =========================================================
// DEBRIEF & MODALS
// =========================================================
function buildDebriefListItemHtml(e, { showStageBadge = false } = {}) {
  const cmd = e.actionCmd || (SKILLS[e.action] ? SKILLS[e.action].cmd : e.action);
  const recCmd = !e.ok ? (e.recCmd || (e.rec && SKILLS[e.rec] ? SKILLS[e.rec].cmd : e.rec)) : '';
  const stageBadgeHtml = showStageBadge
    ? `<span class="db-stage-badge">${escapeHtml(e.stageNum ? t('debriefStageBadge', { n: e.stageNum }) : t('debriefArchiveBadge'))}</span>`
    : '';
  const extra = e.forecast && formatBudgetForecast(e.forecast, {includeBalance:false});
  const hoursLostHtml = (!e.ok && e.hoursLost > 0)
    ? `<span class="db-hours-lost">(−${escapeHtml(formatUnit(currentLocale, 'hour', e.hoursLost))})</span>`
    : '';
  const consequenceHtml = e.consequence
    ? `<div class="db-consequence">${escapeHtml(e.consequence)}</div>`
    : '';
  return (
    `<span class="db-mark">${e.ok ? '✓' : '✗'}</span>`
    + `<div>${stageBadgeHtml}<span class="db-cmd">${escapeHtml(cmd)}</span>`
    + (e.forecast ? `<div class="db-consequence">${escapeHtml(t('workSpent', {
        cost: formatUnit(currentLocale,'hour',e.spentHours),
        left: formatUnit(currentLocale,'hour',e.forecast.hoursAfter + e.forecast.hours - e.spentHours)
      }))} · ${e.forecast.reviewRisk}%${extra ? ' · '+escapeHtml(extra) : ''}</div>` : hoursLostHtml)
    + (recCmd ? ` · <span class="db-better">${escapeHtml(t('debriefBetter'))} ${escapeHtml(recCmd)}</span>` : '')
    + (e.usedDirectHint ? ` <span class="db-hint-tag">(${escapeHtml(t('debriefWithMattHint'))})</span>` : '')
    + (e.rolledBack ? ` <span class="db-undone">(${escapeHtml(t('debriefUndone'))})</span>` : '')
    + consequenceHtml
    + `</div>`
  );
}

function playVictory(view, stageDone) {
  if (isMotionReduced() || document.hidden) return;
  const panel = stageDone ? ui.debriefModal : ui.end;
  if (!isElementRendered(panel)) return;
  const fullWeek = !stageDone && view.campaign.startStage === 1 && GAME_RULES.resolveMode(kernel.S) === 'campaign';
  triggerOverlayAnim(panel, 'is-celebrating', 1700);
  celebrate(panel, fullWeek);
  if (stageDone) {
    const frame = panel.querySelector('.result-task .portrait-frame');
    const perfect = !view.lastStageDebrief.hadEvents;
    playPortrait(frame, 'bot', 0, { beat: perfect ? 'perfect' : 'built' });
  }
}

// Keep real values and the primary button available throughout the reveal.
function finishStrip(last) {
  const resultKey = kernel.S.lastStageDebrief?.result?.key;
  const pr = resultKey === 'stageResultPr';
  const build = pr || resultKey === 'stageResultBranch';
  const clean = !last.hadEvents && last.entries.every(e => e.ok && !e.rolledBack);
  const firstPass = pr && !last.entries.some(e => e.notice === 'reviewDefectChoice' || e.action === 'review_fix' || e.action === 'review_push');
  const badges = [pr ? 'finishPr' : 'finishDone'];
  if (clean) badges.push(build ? 'finishCleanBuild' : 'finishClean');
  else if (firstPass) badges.push('finishReview');
  if (last.hoursLeft <= 1) badges.push('finishClose');
  return `<div class="finish-strip${clean ? ' clean' : ''}">
    <span class="finish-team" aria-hidden="true">
      <img src="assets/characters/lena-happy.webp" alt=""><img src="assets/characters/denis-respect.webp" alt="">
    </span>${badges.map(key => `<b>${escapeHtml(t(key))}</b>`).join('')}
  </div>`;
}

function renderGuest(parent,access,onScene) {
  return guestConsole(parent,access,t,() => {
    if (!guestAttempt(kernel.S)) return false;
    persistCampaign();
    onScene?.();
    return true;
  },kernel.S.project.churn);
}

function renderStageResult(view) {
  const { lastStageDebrief: last, campaign, mission, resources } = view;
  const { entries, stageNum, hoursLeft, hoursLimit } = last;
  const mistakes = entries.filter((entry) => !entry.ok).length;
  const stat = (key, value) => `<div><dt>${escapeHtml(t(key))}</dt><dd>${escapeHtml(String(value))}</dd></div>`;
  const wheel = [3, 2, 1, 0].map(i =>
    `<span data-value="${Math.max(0, hoursLeft - i)}"></span>`).join('');
  const logOpen = ui.debriefBody.querySelector('.result-history')?.open;
  const replay = loadPlainObject(REPLAY_KEY)[resultReplayKey()] === true;
  const storyOpen = ui.debriefBody.querySelector('.result-story')?.open;
  const retroRecord = stageNum === 3 && view.project?.materials.findLast(item => item.stage === 3 && item.action === 'retro');
  const diagnosis = retroRecord && view.project.materials.findLast(item=>item.name === 'diagnosis');
  ui.debriefTitle.textContent = `✓ ${t('stamp_stage_transition', { n: stageNum })}`;
  ui.debriefBody.innerHTML = `
    <div class="result-progress" aria-hidden="true">
      ${Array.from({ length: campaign.totalStages }, (_, i) => `<span class="${i >= campaign.startStage - 1 && i < stageNum ? 'done' : ''}"></span>`).join('')}
    </div>
    <div class="result-task">
      <div class="portrait-frame" aria-hidden="true"></div>
      <div><h3>${escapeHtml(entries[0].stageTitle)}</h3><p>${escapeHtml(last.result)}</p></div>
    </div>
    ${finishStrip(last)}
    ${stageNum === 1 && view.project?.materials.some(item => item.task === 'pay-checkout-setup' && item.name === 'PR') ? `
      <div class="result-dialogue">
        <p><strong>${escapeHtml(t('speaker_lena'))}</strong> — ${escapeHtml(t('payThree'))}</p>
        <p><strong>${escapeHtml(t('speaker_bot'))}</strong> — ${escapeHtml(t('payOne'))} <b>×3 → 🧾 ×1</b></p>
        <p><strong>${escapeHtml(t('speaker_matt'))}</strong> — ${escapeHtml(t('payTwenty'))}</p>
        <p><strong>${escapeHtml(t('speaker_denis'))}</strong> — ${escapeHtml(t('payTired'))}</p>
        <button type="button" disabled class="ga-button">🔒 /implement-spec</button>
        <p><strong>${escapeHtml(t('speaker_matt'))}</strong> — ${escapeHtml(t('payLater'))}</p>
      </div>` : ''}
    ${stageNum === 2 && view.project?.materials.some(item => item.name === 'HOOKS-202' && item.status === 'verified') ? `
      <div class="result-dialogue">
        <p>${escapeHtml(t('inboxResult'))}</p>
        <p>✓ HOOKS-201 · ${escapeHtml(t('inboxQueue'))}</p>
        <p>✓ HOOKS-202 · ${escapeHtml(t('inboxRetry'))}</p>
        <p>${escapeHtml(t('inboxConcurrent'))}</p>
      </div>` : ''}
    ${diagnosis ? `
      <div class="result-dialogue">
        <p><strong>/diagnosing-bugs · ${escapeHtml(t(diagnosis.reader === 'helper' ? 'projectHelper' : 'speaker_bot'))}</strong></p>
        <p>${escapeHtml(diagnosis.detail)}</p>
        <p>✓ regression.test · ${escapeHtml(t(diagnosis.task==='wh-flaky-bug' ? 'raceGreen' : 'raceRecheck'))}</p>
        <p><strong>${escapeHtml(retroRecord.name)}</strong> · ${escapeHtml(retroRecord.detail)}</p>
      </div>` : ''}
    ${integrationResult(view,stageNum,t,escapeHtml)}
    ${last.couponVerified ? `
      <div class="result-dialogue">
        <p><strong>${escapeHtml(t('speaker_lena'))}</strong> — ${escapeHtml(t('couponCheckQuestion'))}</p>
        <p><strong>${escapeHtml(t('speaker_denis'))}</strong> — ${escapeHtml(t('bark_coupon_coffee'))}</p>
      </div>` : ''}
    ${last.closeBark && last.closeBark.text ? `
      <div class="result-close-bark" data-speaker="${escapeHtml(last.closeBark.speaker)}">
        <div class="rcb-portrait" aria-hidden="true"></div>
        <p><strong>${escapeHtml(last.closeBark.speakerName || t('speaker_' + last.closeBark.speaker))}</strong> — ${escapeHtml(last.closeBark.text)}</p>
      </div>` : ''}
    <dl class="result-stats">
      ${stat('stageResultMoves', last.count)}
      ${stat('stageResultMistakes', mistakes)}
      <div><dt>${escapeHtml(t('stageResultHours'))}</dt><dd><span class="hours-wheel"><span class="wheel-track" aria-hidden="true">${wheel}</span><span class="wheel-value">${hoursLeft}</span></span> / ${hoursLimit}</dd></div>
    </dl>
    <details class="result-history"${logOpen ? ' open' : ''}>
      <summary>${escapeHtml(t('debriefStageAllToggle', { n: last.count }))}</summary>
      <ul class="debrief-list">${entries.map((e) => `<li class="${e.ok ? 'db-ok' : 'db-bad'}">${buildDebriefListItemHtml(e)}</li>`).join('')}</ul>
    </details>
    <div class="result-next">
      <strong>${escapeHtml(t('debriefStageBadge', { n: campaign.stageNum }))} · ${escapeHtml(resources.hoursLabel)}</strong>
      <h3>${escapeHtml(mission.title)}</h3>
    </div>`;
  if (stageNum===1 && campaign.stageNum===2 && kernel.S.project) {
    const samples=document.createElement('fieldset');
    samples.className='checkout-samples';
    const heading=document.createElement('legend');
    heading.textContent=t('checkoutKeep');
    samples.append(heading);
    const project=kernel.S.project;
    for (const [id,n] of Object.entries(checkoutSamples)) {
      const option=document.createElement('button');
      option.type='button';
      option.dataset.sample=id;
      option.textContent=t(id==='triage'?'checkout_triage':'checkout_diagnose',{n});
      option.setAttribute('aria-pressed',String(project.checkoutSample===id));
      option.onclick=()=>{
        if (project!==kernel.S.project || kernel.S.mission.num!==2) return;
        if (project.checkoutSample===id) delete project.checkoutSample;
        else project.checkoutSample=id;
        for (const button of samples.querySelectorAll('button')) {
          button.setAttribute('aria-pressed',String(button.dataset.sample===project.checkoutSample));
        }
        levelEntrySnapshot=G.snapshot();
        persistCampaign();
      };
      samples.append(option);
    }
    ui.debriefBody.querySelector('.result-stats').before(samples);
  }
  if ([6,8].includes(stageNum) && (view.project?.access || view.project?.churn)) {
    const guest = renderGuest(ui.debriefBody,view.project.access || kernel.S.project.reportAccess);
    ui.debriefBody.querySelector('.result-next').before(guest);
  }
  if (replay) {
    const parts = ui.debriefBody.querySelectorAll(':scope > :is(.result-dialogue,.result-close-bark,.graph-result,p)');
    if (parts.length) {
      const story=document.createElement('details');
      story.className='result-story';
      story.open=Boolean(storyOpen);
      const summary=document.createElement('summary');
      summary.textContent=t('againResult');
      parts[0].before(story);
      story.append(summary,...parts);
    }
  }
  const rcbPortrait = ui.debriefBody.querySelector('.result-close-bark .rcb-portrait');
  if (rcbPortrait && last.closeBark) {
    renderPortraitInto(rcbPortrait, last.closeBark.speaker, last.closeBark.emotion || 'calm');
  }
  renderPortraitInto(ui.debriefBody.querySelector('.portrait-frame'), 'bot', 'smart');
  ui.debriefClose.textContent = t('stageResultNext', { n: campaign.stageNum });
}

function renderDebriefInto(container, S, { useFullRunLog = false, source = 'stage', showAllMoves = false } = {}) {
  container.innerHTML = '';
  const vm = S ? getViewModel(S, currentLocale) : null;

  // Ship Week v2 Full 1–10 Debrief Modal (grouped by stage + filter toggle)
  if (source === 'full-week') {
    const deb = vm && vm.debrief ? vm.debrief : null;
    const entries = deb && Array.isArray(deb.runEntries) && deb.runEntries.length > 0
      ? deb.runEntries
      : ((deb && deb.entries) || []);
    if (!entries.length) return;
    const bad = entries.filter((e) => !e.ok);
    const l2Count = entries.filter((e) => e.usedDirectHint).length;

    const sum = document.createElement('p');
    sum.className = 'debrief-summary';
    sum.textContent = t('endDebriefSummaryV2', {
      moves: formatUnit(currentLocale, 'move', entries.length),
      mistakes: formatUnit(currentLocale, 'mistake', bad.length),
      hints: Math.max(l2Count, Number((vm && vm.campaign && vm.campaign.directHintsUsed) || 0)),
    });
    container.appendChild(sum);

    const tabs = document.createElement('div');
    tabs.className = 'debrief-filter-tabs';
    tabs.setAttribute('role', 'tablist');
    const mkTab = (modeId, labelKey) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'debrief-filter-btn';
      btn.setAttribute('role', 'tab');
      btn.dataset.debriefFilter = modeId;
      btn.setAttribute('aria-selected', debriefFullWeekMode === modeId ? 'true' : 'false');
      btn.textContent = t(labelKey);
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        debriefFullWeekMode = modeId;
        renderDebriefInto(container, S, { source: 'full-week' });
      });
      return btn;
    };
    tabs.append(mkTab('issues', 'debriefFilterIssues'), mkTab('all', 'debriefFilterAll'));
    container.appendChild(tabs);

    const filtered = debriefFullWeekMode === 'all'
      ? entries
      : entries.filter((e) => !e.ok || e.usedDirectHint);

    if (filtered.length === 0) {
      const clean = document.createElement('p');
      clean.className = 'debrief-clean';
      clean.textContent = t('endDebriefCleanV2');
      container.appendChild(clean);
      return;
    }

    const groups = new Map();
    for (const e of filtered) {
      const key = e.stageNum === null ? 'archive' : String(e.stageNum);
      if (!groups.has(key)) {
        groups.set(key, {
          stageNum: e.stageNum,
          stageTitle: e.stageTitle || '',
          items: [],
        });
      }
      groups.get(key).items.push(e);
    }

    const orderedKeys = [...groups.keys()].sort((a, b) => {
      if (a === 'archive') return -1;
      if (b === 'archive') return 1;
      return Number(a) - Number(b);
    });

    for (const key of orderedKeys) {
      const grp = groups.get(key);
      const sec = document.createElement('div');
      sec.className = 'debrief-stage-group';
      sec.dataset.stageGroup = key;
      const head = document.createElement('div');
      head.className = 'debrief-stage-head';
      const badgeText = grp.stageNum === null ? t('debriefArchiveBadge') : t('debriefStageBadge', { n: grp.stageNum });
      const titleText = grp.stageTitle || (grp.stageNum === null ? t('debriefArchiveGroupTitle') : '');
      head.innerHTML = `<span class="db-stage-badge">${escapeHtml(badgeText)}</span><span>${escapeHtml(titleText)}</span>`;
      sec.appendChild(head);

      const ul = document.createElement('ul');
      ul.className = 'debrief-list';
      for (const e of grp.items) {
        const li = document.createElement('li');
        li.className = e.ok ? 'db-ok' : 'db-bad';
        li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
        ul.appendChild(li);
      }
      sec.appendChild(ul);
      container.appendChild(sec);
    }
    return;
  }

  // Ship Week v2 Campaign Victory End Screen Preview (up to 3 key moments + Full 1–10 Debrief button)
  if (source === 'end-campaign-win') {
    const deb = vm && vm.debrief ? vm.debrief : null;
    const entries = deb && Array.isArray(deb.runEntries) && deb.runEntries.length > 0
      ? deb.runEntries
      : ((deb && deb.entries) || []);
    if (!entries.length) return;
    const bad = entries.filter((e) => !e.ok);
    const keyMoments = entries.filter((e) => !e.ok || e.usedDirectHint);
    const l2Total = Math.max(
      entries.filter((e) => e.usedDirectHint).length,
      Number((vm && vm.campaign && vm.campaign.directHintsUsed) || 0),
    );

    const sum = document.createElement('p');
    sum.className = 'debrief-summary';
    sum.textContent = t('endDebriefSummaryV2', {
      moves: formatUnit(currentLocale, 'move', entries.length),
      mistakes: formatUnit(currentLocale, 'mistake', bad.length),
      hints: l2Total,
    });
    container.appendChild(sum);

    if (keyMoments.length === 0) {
      const clean = document.createElement('p');
      clean.className = 'debrief-clean';
      clean.textContent = t('endDebriefCleanV2');
      container.appendChild(clean);
    } else {
      const ul = document.createElement('ul');
      ul.className = 'debrief-list';
      for (const e of keyMoments.slice(-3)) {
        const li = document.createElement('li');
        li.className = e.ok ? 'db-ok' : 'db-bad';
        li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: true });
        ul.appendChild(li);
      }
      container.appendChild(ul);
    }

    const fullBtn = document.createElement('button');
    fullBtn.type = 'button';
    fullBtn.id = 'end-full-debrief-btn';
    fullBtn.className = 'ga-button tab-btn end-debrief-full-btn';
    fullBtn.textContent = t('endDebriefFullBtn');
    fullBtn.addEventListener('click', () => {
      soundEngine.playClick();
      debriefModalSource = 'full-week';
      debriefFullWeekMode = 'issues';
      setModal('debrief');
    });
    container.appendChild(fullBtn);
    return;
  }

  // Ship Week v2 Stage Defeat / Campaign End Screen Debrief (immediate stage breakdown + collapsible all moves)
  if (source === 'end-stage-defeat') {
    const deb = vm && vm.debrief ? vm.debrief : null;
    const entries = (deb && Array.isArray(deb.entries) && deb.entries.length > 0)
      ? deb.entries
      : ((deb && deb.runEntries) || []);
    if (!entries.length) return;
    const bad = entries.filter((e) => !e.ok);
    const l2Stage = Math.max(
      entries.filter((e) => e.usedDirectHint).length,
      Number((vm && vm.mission && vm.mission.directHintsUsed) || 0),
    );
    const sum = document.createElement('p');
    sum.className = 'debrief-summary';
    sum.textContent = t('endDebriefSummaryV2', {
      moves: formatUnit(currentLocale, 'move', entries.length),
      mistakes: formatUnit(currentLocale, 'mistake', bad.length),
      hints: l2Stage,
    });
    container.appendChild(sum);

    if (bad.length > 0) {
      const ul = document.createElement('ul');
      ul.className = 'debrief-list';
      for (const e of bad.slice(-4)) {
        const li = document.createElement('li');
        li.className = 'db-bad';
        li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
        ul.appendChild(li);
      }
      container.appendChild(ul);
    } else {
      const clean = document.createElement('p');
      clean.className = 'debrief-clean';
      clean.textContent = t('debriefClean');
      container.appendChild(clean);
    }

    const allDet = document.createElement('details');
    allDet.className = 'debrief-all-details';
    const allSum = document.createElement('summary');
    allSum.textContent = t('debriefStageAllToggle', { n: entries.length });
    allDet.appendChild(allSum);
    const allUl = document.createElement('ul');
    allUl.className = 'debrief-list';
    for (const e of entries) {
      const li = document.createElement('li');
      li.className = e.ok ? 'db-ok' : 'db-bad';
      li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
      allUl.appendChild(li);
    }
    allDet.appendChild(allUl);
    container.appendChild(allDet);
    return;
  }

  const deb = source === 'last-stage'
    ? (vm && vm.lastStageDebrief ? vm.lastStageDebrief : null)
    : (vm && vm.debrief ? vm.debrief : null);
  const entries = deb
    ? (useFullRunLog && Array.isArray(deb.runEntries) && deb.runEntries.length > 0 ? deb.runEntries : (deb.entries || []))
    : [];
  if (!entries.length) return;
  const bad = entries.filter((e) => !e.ok);
  const sum = document.createElement('p');
  sum.className = 'debrief-summary';
  sum.textContent = t('debriefSummary', {
    moves: formatUnit(currentLocale, 'move', entries.length),
    mistakes: formatUnit(currentLocale, 'mistake', bad.length),
    hints: source === 'last-stage'
      ? Number((deb && deb.directHintsUsed) || 0)
      : (useFullRunLog ? runHintsUsed : hintsUsed),
  });
  container.appendChild(sum);

  if (showAllMoves) {
    const ul = document.createElement('ul');
    ul.className = 'debrief-list';
    for (const e of entries) {
      const li = document.createElement('li');
      li.className = e.ok ? 'db-ok' : 'db-bad';
      li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
      ul.appendChild(li);
    }
    container.appendChild(ul);
    return;
  }

  if (bad.length === 0) {
    const clean = document.createElement('p');
    clean.className = 'debrief-clean';
    clean.textContent = t('debriefClean');
    container.appendChild(clean);
    return;
  }

  const ul = document.createElement('ul');
  ul.className = 'debrief-list';
  for (const e of bad.slice(-4)) {
    const li = document.createElement('li');
    li.className = 'db-bad';
    li.innerHTML = buildDebriefListItemHtml(e, { showStageBadge: false });
    ul.appendChild(li);
  }
  container.appendChild(ul);
  if (bad.length > 4) {
    const truncated = document.createElement('p');
    truncated.className = 'debrief-truncated';
    truncated.textContent = t('debriefTruncated', { shown: 4, total: bad.length });
    container.appendChild(truncated);
  }
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([hidden])',
  'a[href]:not([hidden])',
  'input:not([disabled]):not([hidden])',
  'select:not([disabled]):not([hidden])',
  'textarea:not([disabled]):not([hidden])',
  'summary:not([hidden])',
  '[tabindex]:not([tabindex="-1"]):not([disabled]):not([hidden])',
].join(', ');

function getActiveDialogEl() {
  if (activeTour && !ui.tourOverlay.hidden) return ui.tourOverlay;
  if (activeComic && !ui.comicOverlay.hidden) return ui.comicOverlay;
  if (activeModal) {
    const hosts = {
      pause: ui.menu,
      guide: ui.guide,
      levels: ui.levelsModal,
      comics: ui.comicsModal,
      modes: ui.modesModal,
      codex: ui.codexModal,
      trophies: ui.trophiesModal,
      debrief: ui.debriefModal,
      scene: ui.sceneModal,
      confirm: ui.confirmModal,
      'side-mode-bridge': ui.sideModeBridgeModal,
    };
    const host = hosts[activeModal];
    if (host && !host.hidden) return host;
  }
  if (!ui.end.hidden) return ui.end;
  if (!ui.reviewChoiceModal.hidden) return ui.reviewChoiceModal;
  if (ui.glossaryChoiceModal && !ui.glossaryChoiceModal.hidden) return ui.glossaryChoiceModal;
  if (ui.wayfinderChoiceModal && !ui.wayfinderChoiceModal.hidden) return ui.wayfinderChoiceModal;
  if (!ui.overtimeModal.hidden) return ui.overtimeModal;
  return null;
}

function getFocusableIn(container) {
  if (!container) return [];
  return [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter((el) => {
    if (el.closest('[hidden]') || el.closest('[inert]')) return false;
    return el.offsetParent !== null || el === document.activeElement;
  });
}

function captureControlDescriptor(el) {
  if (!(el instanceof HTMLElement)) return null;
  return {
    id: el.id || '',
    action: (el.dataset && el.dataset.gaAction) || '',
    shelfId: (el.dataset && el.dataset.shelfId) || '',
    trackId: (el.dataset && el.dataset.trackId) || '',
    cascadeId: (el.dataset && el.dataset.cascadeId) || '',
  };
}

function resolveControlDescriptor(el, desc) {
  const isUsable = (node) => Boolean(
    node && node.isConnected && !node.disabled && !node.closest('[hidden]') && !node.closest('[inert]'),
  );
  if (isUsable(el)) return el;
  if (!desc) return null;
  const candidates = [];
  if (desc.action) candidates.push(document.querySelector(`[data-ga-action="${CSS.escape(desc.action)}"]`));
  if (desc.shelfId) candidates.push(document.querySelector(`.shelf-card[data-shelf-id="${CSS.escape(desc.shelfId)}"]`));
  if (desc.trackId) candidates.push(document.querySelector(`.shelf-track-step[data-track-id="${CSS.escape(desc.trackId)}"]`));
  if (desc.cascadeId) candidates.push(document.querySelector(`.cascade-chip-btn[data-cascade-id="${CSS.escape(desc.cascadeId)}"]`));
  if (desc.id) candidates.push(document.getElementById(desc.id));
  for (const c of candidates) {
    if (isUsable(c)) return c;
  }
  return null;
}

function syncDialogFocusAndInert() {
  const activeDialog = getActiveDialogEl();
  const allDialogs = [
    ui.tourOverlay,
    ui.comicOverlay,
    ui.reviewChoiceModal,
    ui.glossaryChoiceModal,
    ui.wayfinderChoiceModal,
    ui.overtimeModal,
    ui.end,
    ui.menu,
    ui.guide,
    ui.levelsModal,
    ui.comicsModal,
    ui.modesModal,
    ui.codexModal,
    ui.trophiesModal,
    ui.debriefModal,
    ui.sceneModal,
    ui.confirmModal,
    ui.sideModeBridgeModal,
  ];

  clearMobileSheetInert();
  if (ui.appShell) {
    ui.appShell.inert = Boolean(activeDialog);
    if (activeDialog) ui.appShell.setAttribute('aria-hidden', 'true');
    else ui.appShell.removeAttribute('aria-hidden');
  }
  if (ui.mobileConfirmDock) {
    ui.mobileConfirmDock.inert = Boolean(activeDialog);
    if (activeDialog) ui.mobileConfirmDock.setAttribute('aria-hidden', 'true');
    else ui.mobileConfirmDock.removeAttribute('aria-hidden');
  }
  for (const dlg of allDialogs) {
    if (!dlg) continue;
    dlg.inert = Boolean(activeDialog && dlg !== activeDialog);
  }

  if (activeDialog !== lastActiveDialogEl) {
    const prevDialog = lastActiveDialogEl;
    lastActiveDialogEl = activeDialog;
    if (activeDialog) {
      const inShellOrDock = !ui.appShell
        || ui.appShell.contains(document.activeElement)
        || (ui.mobileConfirmDock && ui.mobileConfirmDock.contains(document.activeElement));
      if (!prevDialog && document.activeElement instanceof HTMLElement && inShellOrDock) {
        lastFocusedEl = document.activeElement;
        lastFocusedMeta = captureControlDescriptor(document.activeElement);
      }
      const focusables = getFocusableIn(activeDialog);
      const preferred = activeDialog.querySelector('button[data-primary]:not([disabled]):not([hidden])');
      const target = (preferred && focusables.includes(preferred)) ? preferred : focusables[0];
      if (target) target.focus({ preventScroll: true });
    } else if (prevDialog) {
      const restored = resolveControlDescriptor(lastFocusedEl, lastFocusedMeta);
      if (restored) {
        restored.focus({ preventScroll: true });
      } else {
        const fallback = ui.appShell && getFocusableIn(ui.appShell)[0];
        if (fallback) fallback.focus({ preventScroll: true });
      }
      lastFocusedEl = null;
      lastFocusedMeta = null;
    }
  }
  syncMobileSheetInert();
}

// Book pages share the existing modal focus trap. Only navigation state lives here.
const book = createGuideCopy(t, escapeHtml);
let standaloneCodex = false;
let bookPage = 'catalog';
let bookAxis = 0;
let onlyViewed = false;
const bookHistory = [];

function bookPosition(trigger) {
  const root = getActiveDialogEl();
  const pane = {
    guide: ui.panelRules, codex: ui.codexScroll, comics: ui.comicsList, debrief: ui.debriefBody,
  }[activeModal] || ui.end;
  const selector = trigger.dataset.book ? `[data-book="${CSS.escape(trigger.dataset.book)}"]` : null;
  const links = selector ? [...root.querySelectorAll(selector)] : [];
  return {
    page: activeModal === 'codex' ? bookPage : activeModal || 'end',
    pane, top: pane.scrollTop, axis: bookAxis, tab: activeGuideTab, onlyViewed,
    query: ui.codexSearch.value, category: codexActiveCategory, showAll: ui.codexShowAll.checked,
    trigger, selector, link: links.indexOf(trigger),
    expanded: [...root.querySelectorAll('details')].map(el => el.open),
  };
}

function showBookPage(page, state) {
  bookPage = page;
  bookAxis = state?.axis ?? 0;
  onlyViewed = state?.onlyViewed ?? false;
  if (state) {
    ui.codexSearch.value = state.query;
    codexActiveCategory = state.category;
    ui.codexShowAll.checked = state.showAll;
  } else if (page === 'catalog') ui.codexSearch.value = '';
  const modal = ['guide', 'debrief', 'comics', 'end'].includes(page) ? page === 'end' ? null : page : 'codex';
  if (activeModal !== modal) setModal(modal, { navigating: true });
  else renderCodexModal();
  if (modal === 'guide') setGuideTab(state?.tab);
  const root = getActiveDialogEl();
  if (!state) {
    ui.codexScroll.scrollTop = 0;
    (modal === 'guide' ? ui.guideTabQuick : ui.codexClose).focus({ preventScroll: true });
    return;
  }
  root.querySelectorAll('details').forEach((el,i) => { el.open = Boolean(state.expanded[i]); });
  state.pane.scrollTop = state.top;
  const fallback = state.selector && root.querySelectorAll(state.selector)[state.link];
  const target = state.trigger?.isConnected ? state.trigger : fallback;
  if (target && target.offsetParent) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  } else getFocusableIn(root)[0]?.focus();
  if (modal === 'guide') updateGuideScrollHint();
}

function followBookLink(page, trigger) {
  const previous = bookHistory.findIndex(state => state.page === page);
  if (previous >= 0) {
    showBookPage(page, bookHistory.splice(previous)[0]);
    return;
  }
  bookHistory.push(bookPosition(trigger));
  showBookPage(page);
}

function backInBook() {
  const state = bookHistory.pop();
  if (state) showBookPage(state.page, state);
  else setModal(null);
}

function bookLinks(root) {
  const cards = getCodex(currentLocale, getModePolicy(kernel.S)).cards;
  const byCommand = new Map(cards.map(card => [card.cmd, card]));
  for (const code of root.querySelectorAll('code')) {
    if (code.querySelector('button')) continue;
    const card = byCommand.get(code.textContent.trim());
    if (card) code.innerHTML = book.cardLink(card);
  }
}

function addStageReview(container, stage) {
  const S = kernel.S;
  if (!isMainCampaignState(S) || S.mission.pendingReviewChoice) return;
  const record = lessonReview(S.runLog, stage);
  if (record) {
    const entry = getViewModel(S, currentLocale).debrief.runEntries[record.index];
    const html = book.review(record, getCodex(currentLocale, getModePolicy(S)).cards, entry);
    const next = container.querySelector('.result-next');
    if (next) next.insertAdjacentHTML('beforebegin', html);
    else container.insertAdjacentHTML('beforeend', html);
  }
}

function renderBookPages(codex, standalone, policy) {
  const catalog = bookPage === 'catalog';
  const single = bookPage.startsWith('card/');
  const shift = ui.stage.dataset.shift;
  const S = kernel.S;
  const page = $('#book-page');
  const tools = $('#book-tools');
  const reviewOpen = page.querySelector('.book-review')?.open;
  ui.codexModal.classList.toggle('book-reading', !catalog);
  ui.codexModal.classList.toggle('book-single', single);
  ui.codexModal.querySelectorAll('.codex-toolbar,.codex-filters,.codex-legend').forEach(el => { el.hidden = !catalog; });
  ui.codexGrid.hidden = !catalog && !single;
  ui.codexClose.textContent = t(bookHistory.length ? 'bookBack' : 'closeBtn');
  tools.hidden = !catalog;
  tools.innerHTML = book.link('memory', t('bookCompare')) + book.link('collection', t('bookCollection'));
  page.replaceChildren();
  if (catalog) {
    tools.insertAdjacentHTML('beforeend', book.galleryLink());
    if (!standalone && !S.mission.pendingGlossaryChoice) {
      addStageReview(page);
      if (reviewOpen && page.firstChild) page.firstChild.open = true;
    }
  } else if (bookPage === 'gallery' || bookPage.startsWith('lesson/')) {
    const ids = Object.keys(lessons).filter(id => id !== 'coupon' || standalone || couponAvailable(S));
    const id = bookPage.split('/')[1];
    if (!ids.includes(id)) {
      page.innerHTML = book.gallery(codex.cards, shift, ids, viewedLessons, onlyViewed);
    } else {
      page.innerHTML = book.comic(id, codex.cards);
      for (const prompt of page.querySelectorAll('.lesson-prompt')) {
        appendPromptCopy(prompt, prompt.querySelector('p'), prompt.dataset.prompt === 'template');
      }
      markLessonViewed(id);
    }
  } else if (bookPage === 'collection') {
    page.innerHTML = book.collection(codex.cards, shift, codexSeen, mastery);
  } else if (groups[bookPage]) {
    page.innerHTML = book.comparison(bookPage, codex.cards, shift, getHandoffCapK(standalone ? 'campaign' : S), bookAxis);
  }
  if (single) {
    const id = bookPage.slice(5);
    const group = Object.keys(groups).find(key => groups[key].includes(id));
    const lesson = cardLesson(id);
    const cmd = codex.cards.find(card => card.id === id).cmd;
    page.innerHTML = `<div class="book-actions">${lesson ? book.lessonLink(lesson, cmd) : ''}
      ${group ? book.link(group, t('bookCompare')) : ''}</div>`;
    const view = !standalone && policy.declarativeForecast ? getViewModel(S, currentLocale) : null;
    if (view && currentRoute(view, S) && view.actions.all.some(action => action.id === id)) {
      const forecast = buildActionForecast(id);
      if (forecast) {
        page.insertAdjacentHTML('beforeend', `<p class="book-forecast"><b>${escapeHtml(t('bookNow'))}</b>
          ${escapeHtml(forecast.text)}</p>`);
      }
    }
  }
}

let activeGuideTab = 'quick';

function setGuideTab(tabId, { focus = false } = {}) {
  activeGuideTab = tabId === 'ref' ? 'ref' : 'quick';
  const isQuick = activeGuideTab === 'quick';
  if (ui.guideTabQuick) {
    ui.guideTabQuick.classList.toggle('is-active', isQuick);
    ui.guideTabQuick.setAttribute('aria-selected', String(isQuick));
    ui.guideTabQuick.tabIndex = isQuick ? 0 : -1;
    if (focus && isQuick) ui.guideTabQuick.focus();
  }
  if (ui.guideTabRef) {
    ui.guideTabRef.classList.toggle('is-active', !isQuick);
    ui.guideTabRef.setAttribute('aria-selected', String(!isQuick));
    ui.guideTabRef.tabIndex = !isQuick ? 0 : -1;
    if (focus && !isQuick) ui.guideTabRef.focus();
  }
  if (ui.guidePanelQuick) ui.guidePanelQuick.hidden = !isQuick;
  if (ui.guidePanelRef) ui.guidePanelRef.hidden = isQuick;
  if (ui.panelRules) ui.panelRules.scrollTop = 0;
  requestAnimationFrame(updateGuideScrollHint);
}

function syncGuideCurrentRoute(view) {
  if (!ui.guideRoutesGrid) return;
  const { contextK, smartMax, riskMax } = view.resources;
  $('#guide-context').textContent = formatTokens(contextK);
  $('#guide-smart').textContent = `0–${smartMax}k`;
  $('#guide-risk').textContent = `${smartMax + 1}–${riskMax}k`;
  $('#guide-danger').textContent = `> ${riskMax}k`;
  const currentZone = contextK > riskMax ? 2 : contextK > smartMax ? 1 : 0;
  ui.guide.querySelectorAll('.guide-zones > div').forEach((zone, i) => {
    zone.setAttribute('aria-current', String(i === currentZone));
  });
  const m = view && view.mission;
  const needsSetup = m?.prepItems?.some((item) => item.id === 'setup' && !item.done);
  $('#guide-setup').hidden = !needsSetup;
  $('#guide-read-brief').hidden = Boolean(needsSetup);
  const model = standaloneCodex ? null : currentRoute(view, kernel.S);
  const routeId = model?.id;
  const route = $('#book-route');
  route.hidden = !model;
  setHtmlIfChanged(route, model ? book.route(model, view) : '');
  if (!model) $('#book-routes').open = true;
  $('#book-routes summary').textContent = t(model ? 'guideOtherRoutes' : 'guideRoutesTitle');
  bookLinks(ui.panelRules);
  ui.guideHeaderClose.textContent = t(bookHistory.length ? 'bookBack' : 'closeBtn');
  ui.guideRoutesGrid.querySelectorAll('.guide-route-card').forEach((card) => {
    const match = Boolean(routeId && card.dataset.route === routeId);
    card.classList.toggle('is-current', match);
    const badge = card.querySelector('.guide-route-now');
    if (badge) badge.hidden = !match;
  });
}

function setDisclosurePillText(el, text) {
  if (!el) return;
  setHtmlIfChanged(el, `${escapeHtml(text)} <span class="disc-cue" aria-hidden="true">ⓘ</span>`);
}

function setModal(next, { skipSync = false, navigating = false } = {}) {
  const prev = activeModal;
  if (prev === next) return;
  const leavingDebrief = bookHistory.some(state => state.page === 'debrief');
  if (!navigating) {
    standaloneCodex = false;
    bookHistory.length = 0;
    bookPage = 'catalog';
    bookAxis = 0;
  }
  const startNextStage = (prev === 'debrief' || leavingDebrief) && debriefModalSource === 'transition' && next === null;
  if (startNextStage) {
    if (kernel.S.lastStageDebrief) rememberReplay(resultReplayKey(),true);
    clearVfxTimers();
    soundEngine.cancelScheduledCues('turn');
    debriefModalSource = 'stage';
    ui.debriefBody.replaceChildren();
    ui.deskWorld.querySelector('.desk-content').scrollTop = 0;
    if (isMobileM2Viewport() || isMobileLandscapeViewport()) ui.stage.scrollTop = 0;
  }
  if (prev === 'pause') disarmResetAll();
  if (prev === 'modes' || next === 'modes') previewPersonaId = null;
  if (prev === 'confirm') pendingConfirm = null;
  if (prev === 'side-mode-bridge' && activeSideModeBridgeMode) {
    markSideModeBridgeSeen(activeSideModeBridgeMode);
    activeSideModeBridgeMode = null;
  }
  let sceneReturnJournal = null;
  if (prev === 'scene' && next !== 'scene') {
    if (activeSceneState && activeSceneState.id) {
      rememberReplay(`scene/${activeSceneState.id}`, true);
    }
    sceneReturnJournal = activeSceneState ? activeSceneState.returnToJournal : null;
    activeSceneState = null;
  }
  hideCardInfo();
  hideMobileToast();
  if (next !== null) closeMobileSheet({ clearRetro: false, restoreFocus: false });
  if (!prev && next && document.activeElement instanceof HTMLElement) {
    lastFocusedEl = document.activeElement;
    lastFocusedMeta = captureControlDescriptor(document.activeElement);
  }
  activeModal = next;
  if (next === 'codex' && !navigating) {
    ui.codexSearch.value = '';
    ui.codexScroll.scrollTop = 0;
  }
  if (next === 'trophies' && Array.isArray(meta.unseenTrophies) && meta.unseenTrophies.length > 0) {
    saveMeta({ unseenTrophies: [] });
  }
  if (!skipSync) syncDOM();
  if (sceneReturnJournal && next === null) {
    const ret = sceneReturnJournal;
    setTimeout(() => {
      if (activeModal === null && !activeComic && kernel.S) {
        openProjectDetails({ tab: ret.tab, opener: ret.opener });
      }
    }, 0);
  }
  if (startNextStage) {
    maybeOpenStripForCurrentState();
    if (!activeComic) maybeOpenSceneForCurrentState({ allowLevelQuery: true });
    if (!activeComic && activeModal !== 'scene') playTeamPose(ui.missionPortrait);
  }
  if (activeModal === 'guide') {
    if (kernel.S) syncGuideForPolicy(getModePolicy(kernel.S));
    if (!navigating) $('#book-routes').open = false;
    setGuideTab('quick');
    if (kernel.S) syncGuideCurrentRoute(getViewModel(kernel.S, currentLocale));
    updateGuideScrollHint();
  }
}

function renderLevelsModal(view) {
  const saved = loadSavedCampaign();
  const inOtherMode = Boolean(
    (view.run && view.run.active)
    || (view.daily && view.daily.active)
    || (view.boss && view.boss.active)
  );
  const canResume = Boolean(saved && (campaignAutosaveBlocked || inOtherMode || view.status !== 'playing'));
  ui.resumeCampaignBtn.hidden = !canResume;
  if (canResume) {
    ui.resumeCampaignBtn.textContent = t('resumeCampaignBtn', { n: saved.state.mission.num });
  }
  ui.startCampaignBtn.textContent = meta.campaignRunCount > 0 ? t('startReplayBtn') : t('startCampaignBtn');

  ui.levelsGrid.innerHTML = '';
  for (const act of ACTS) {
    const h = document.createElement('div');
    h.className = 'act-group-heading';
    h.textContent = `${t(`act_${act.id}_title`)} — ${t(`act_${act.id}_subtitle`)}`;
    ui.levelsGrid.appendChild(h);

    const slots = GAME_RULES.config.campaignStageSlots.filter((s) => s.act === act.act);
    for (const slot of slots) {
      const isCurrent = !inOtherMode && slot.num === view.campaign.stageNum;
      const isCleared = clearedStages.has(slot.num);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ga-button lvl-card';
      if (isCurrent) btn.classList.add('current');
      if (isCleared) btn.classList.add('cleared');

      const badgeText = isCurrent
        ? t('levelsBadgeCurrent')
        : (isCleared ? t('levelsBadgeCleared') : t('levelsBadgeOpen'));

      const scenario = (GAME_RULES.config.scenarios || []).find((sc) => sc.id === slot.curatedScenarioId);
      const name = scenario?.id === 'auth-middleware-debt' ? t('authTitle') : scenario ? t(`sc_${scenario.id}_title`) : slot.id;
      const dayLabel = t(`slot_${slot.id}_day`);
      const previewTokens = (scenario && scenario.offRepo && Array.isArray(scenario.stackBlocks))
        ? scenario.stackBlocks.reduce((sum, b) => sum + (Number(b.tokensK) || 0), 0)
        : slot.startTokens;
      const previewHours = (scenario && scenario.offRepo && Number.isFinite(scenario.hoursBudget))
        ? scenario.hoursBudget
        : slot.hoursBudget;
      const tags = `${dayLabel} · ${formatTokens(previewTokens)} · ${formatUnit(currentLocale, 'hour', previewHours)}`;

      btn.innerHTML =
        `<div class="lvl-left">`
        + `<span class="lvl-num">${slot.num}</span>`
        + `<div class="lvl-info"><div class="lvl-name">${escapeHtml(name)}</div><div class="lvl-tags">${escapeHtml(tags)}</div></div>`
        + `</div>`
        + `<span class="lvl-badge">${escapeHtml(badgeText)}</span>`;
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        guardIsolatedLeave(() => {
          chooseCampaignStage(slot.num - 1, (kernel.S ? kernel.S.seed : initialSeed) + slot.num, { fromLevelsMenu: true });
        });
      });
      ui.levelsGrid.appendChild(btn);
    }
  }
}

function renderComicsModal(view) {
  ui.comicsList.innerHTML = '';
  const ordered = [
    'strip_act1_open',
    'strip_act2_shift',
    'strip_act3_wayfinder',
    'strip_friday_boss',
    'strip_victory_epilogue',
  ];
  if (unlockedStrips.has('strip_boss_matt_intro') || meta.bossDefeated) {
    ordered.push('strip_boss_matt_intro');
  }
  if (unlockedStrips.has('strip_boss_matt_twist') || meta.bossDefeated) {
    ordered.push('strip_boss_matt_twist');
  }
  const epilogueArch = view.campaign.epilogue ? view.campaign.epilogue.id : 'architect';

  for (const id of ordered) {
    const metaStrip = COMIC_STRIPS[id];
    const dictStrip = dict.strips && dict.strips[id];
    if (!metaStrip || !dictStrip) continue;

    // Unlock strips up to current stage or already unlocked in storage
    const unlocked = unlockedStrips.has(id)
      || (metaStrip.trigger === 'stage_start' && view.campaign.stageNum >= metaStrip.stageNum)
      || (metaStrip.trigger === 'campaign_won' && (view.status === 'won' || meta.campaignRunCount > 0))
      || (metaStrip.trigger === 'boss_start' && Boolean(meta.bossDefeated))
      || (metaStrip.trigger === 'boss_won' && Boolean(meta.bossDefeated));

    const row = document.createElement('div');
    row.className = 'comic-row-item' + (unlocked ? '' : ' locked');

    const thumb = document.createElement('div');
    thumb.className = 'comic-row-thumb';
    const thumbImg = document.createElement('img');
    thumbImg.src = `assets/cutscenes/${id}-p1.webp`;
    thumbImg.alt = dictStrip.title;
    thumbImg.decoding = 'async';
    thumbImg.onerror = () => { thumbImg.remove(); };
    thumb.appendChild(thumbImg);

    const info = document.createElement('div');
    info.className = 'comic-row-meta';
    const subMeta = (id === 'strip_boss_matt_intro' || id === 'strip_boss_matt_twist')
      ? dictStrip.day
      : t('comicsRowMetaStage', { day: dictStrip.day, n: metaStrip.stageNum });
    info.innerHTML = `<strong>${escapeHtml(dictStrip.title)}</strong><span>${escapeHtml(subMeta)}</span>`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ga-button tab-btn comic-watch-btn';
    if (unlocked) {
      btn.dataset.primary = '';
      btn.textContent = t('comicsWatch');
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        setModal(null);
        openComicStrip(id, { archetypeId: epilogueArch, isRewatch: seenStrips.has(id), fromGallery: true });
      });
    } else {
      btn.disabled = true;
      btn.textContent = t('comicsLocked', { n: metaStrip.stageNum });
    }

    row.append(thumb, info, btn);
    ui.comicsList.appendChild(row);
  }
}

function openDailyArchiveInModes() {
  setModal('modes');
  requestAnimationFrame(() => {
    const archiveEl = document.getElementById('modes-daily-archive');
    if (archiveEl) {
      archiveEl.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const firstChip = archiveEl.querySelector('.archive-day-btn');
      if (firstChip && typeof firstChip.focus === 'function') firstChip.focus();
    }
  });
}

function renderModesModal(view, { focusPersonaId = null } = {}) {
  refreshDailyStreakForToday();
  const today = getTodayDateStr();
  const dailyInfo = getDailyInfo(today, currentLocale);
  const inDaily = Boolean(view.daily && view.daily.active);
  const inRun = Boolean(view.run && view.run.active);
  const inBoss = Boolean(view.boss && view.boss.active);
  const inCampaign = !inDaily && !inRun && !inBoss;
  const saved = loadSavedCampaign();
  const savedRun = loadSavedFreeRun();
  const savedDaily = loadSavedDaily(today);
  const isPlaying = G.status() === 'playing';
  const inPersonalRun = Boolean(inRun && !isolatedSession && isPlaying);
  const inPersonalDaily = Boolean(
    inDaily
    && !isolatedSession
    && isPlaying
    && kernel.S
    && kernel.S.daily
    && normalizeDailyDate(kernel.S.daily.dateStr) === today
  );

  const runStateRef = inPersonalRun ? kernel.S : (savedRun ? savedRun.state : null);
  const hasActiveOrSavedRun = Boolean(runStateRef);
  const runDayNum = runStateRef && runStateRef.run ? (runStateRef.run.day || 1) : 1;
  const runHasProgress = Boolean(
    runStateRef
    && (
      runStateRef.turn > 0
      || runStateRef.stagesCleared > 0
      || runDayNum > 1
      || (runStateRef.run && (runStateRef.run.phase !== 'map' || (Array.isArray(runStateRef.run.completedNodes) && runStateRef.run.completedNodes.length > 0)))
    )
  );

  const dailyStateRef = inPersonalDaily ? kernel.S : (savedDaily ? savedDaily.state : null);
  const hasActiveOrSavedDaily = Boolean(dailyStateRef);
  const dailyStageNum = dailyStateRef ? Math.min((dailyStateRef.stage || 0) + 1, dailyStateRef.totalStages || 2) : 1;
  const dailyHasProgress = Boolean(dailyStateRef && (dailyStateRef.turn > 0 || dailyStateRef.stagesCleared > 0));

  ui.modesGrid.innerHTML = '';

  const cards = [
    {
      cls: 'mode-campaign',
      headerArt: 'assets/cutscenes/strip_act1_open-p1.webp',
      active: inCampaign,
      badge: t('modesCampaignBadge'),
      title: t('modesCampaignTitle'),
      desc: t('modesCampaignDesc'),
      meta: saved
        ? t('modesCampaignMetaSaved', { n: saved.state.mission.num })
        : t('modesCampaignMetaCleared', { n: clearedStages.size }),
      btnText: saved && !inCampaign ? t('resumeCampaignBtn', { n: saved.state.mission.num }) : t('modesPlayCampaign'),
      onClick: () => {
        if (inCampaign && !isolatedSession) {
          setModal(null);
          return;
        }
        guardIsolatedLeave(() => {
          setModal(null);
          if (!resumeSavedCampaign()) startFreshCampaign(initialSeed);
        });
      },
    },
    {
      cls: 'mode-run',
      headerArt: 'assets/cutscenes/strip_act3_wayfinder-p1.webp',
      active: inRun,
      badge: t('modesRunBadge'),
      title: t('modesRunTitle'),
      desc: t('modesRunDesc'),
      meta: runRecord.bestDays > 0
        ? t('modesRunMetaRecord', { days: formatUnit(currentLocale, 'day', runRecord.bestDays), seed: runRecord.bestSeed })
        : t('modesRunMetaDefault'),
      btnText: hasActiveOrSavedRun ? t('modesContinueRun', { n: runDayNum }) : t('modesPlayRun'),
      btnAction: hasActiveOrSavedRun ? 'continue-run' : 'start-run',
      onClick: () => {
        if (hasActiveOrSavedRun) {
          if (inPersonalRun) {
            setModal(null);
            return;
          }
          guardIsolatedLeave(() => {
            setModal(null);
            if (!resumeSavedFreeRun()) startFreeRun();
          });
          return;
        }
        guardIsolatedLeave(() => startFreeRun());
      },
      secondaryBtn: hasActiveOrSavedRun ? {
        text: t('modesStartNewBtn'),
        action: 'new-run',
        onClick: () => {
          if (runHasProgress) {
            openConfirmModal({
              titleKey: 'confirmRunTitle',
              textKey: 'confirmNewRun',
              textParams: { n: runDayNum },
              yesKey: 'confirmYes',
              noKey: 'confirmStay',
              run: () => startFreeRun(),
            });
            return;
          }
          guardIsolatedLeave(() => startFreeRun());
        },
      } : null,
    },
    {
      cls: 'mode-daily',
      headerArt: 'assets/cutscenes/strip_friday_boss-p1.webp',
      active: inDaily,
      badge: t('modesDailyBadge', { n: dailyInfo.dayNumber, date: today }),
      title: t('modesDailyTitle'),
      desc: t('modesDailyDesc', { date: today }),
      meta: dailyHistory.streak > 0
        ? `${t('modesDailyMetaMod', { mod: dailyInfo.modifier.title })} · ${t('modesDailyMetaStreak', { days: formatUnit(currentLocale, 'day', dailyHistory.streak), wins: dailyHistory.wins })}`
        : `${t('modesDailyMetaMod', { mod: dailyInfo.modifier.title })} · ${t('modesDailyMetaWins', { wins: dailyHistory.wins })}`,
      modDesc: dailyInfo.modifier.desc || '',
      streakLegend: t('modesDailyStreakLegend'),
      btnText: hasActiveOrSavedDaily ? t('modesContinueDaily', { n: dailyStageNum }) : t('modesPlayDaily'),
      btnAction: hasActiveOrSavedDaily ? 'continue-daily' : 'start-daily',
      onClick: () => {
        const liveToday = getTodayDateStr();
        if (liveToday !== today) {
          renderModesModal(getViewModel(kernel.S, currentLocale));
          return;
        }
        if (hasActiveOrSavedDaily) {
          if (inPersonalDaily) {
            setModal(null);
            return;
          }
          guardIsolatedLeave(() => {
            const confirmToday = getTodayDateStr();
            if (confirmToday !== today) {
              setModal('modes');
              return;
            }
            setModal(null);
            if (!resumeSavedDaily(confirmToday)) startDailyGrill(confirmToday);
          });
          return;
        }
        guardIsolatedLeave(() => {
          const confirmToday = getTodayDateStr();
          if (confirmToday !== today) {
            setModal('modes');
            return;
          }
          startDailyGrill(confirmToday);
        });
      },
      secondaryBtn: hasActiveOrSavedDaily ? {
        text: t('modesStartNewBtn'),
        action: 'new-daily',
        onClick: () => {
          const liveToday = getTodayDateStr();
          if (liveToday !== today) {
            renderModesModal(getViewModel(kernel.S, currentLocale));
            return;
          }
          if (dailyHasProgress) {
            openConfirmModal({
              titleKey: 'confirmDailyTitle',
              textKey: 'confirmNewDaily',
              textParams: { n: dailyStageNum },
              yesKey: 'confirmYes',
              noKey: 'confirmStay',
              run: () => {
                const confirmToday = getTodayDateStr();
                if (confirmToday !== today) {
                  setModal('modes');
                  return;
                }
                startDailyGrill(confirmToday);
              },
            });
            return;
          }
          guardIsolatedLeave(() => {
            const confirmToday = getTodayDateStr();
            if (confirmToday !== today) {
              setModal('modes');
              return;
            }
            startDailyGrill(confirmToday);
          });
        },
      } : null,
    },
  ];

  if (meta.campaignRunCount > 0 || meta.bossDefeated || inBoss) {
    cards.push({
      cls: 'mode-boss',
      headerArt: 'assets/cutscenes/strip_boss_matt_intro-p1.webp',
      active: inBoss,
      badge: t('boss_modes_badge'),
      title: t('boss_modes_title'),
      desc: t('modesBossDesc'),
      meta: t(meta.bossDefeated ? 'boss_modes_meta_defeated' : 'boss_modes_meta_default'),
      btnText: t('modesPlayBoss'),
      onClick: () => guardIsolatedLeave(() => startBossFight()),
    });
  }

  const PERSONA_AVATARS = {
    default: 'assets/characters/bot-smart.webp',
    denis: 'assets/characters/denis-cocky.webp',
    matt: 'assets/characters/matt-calm.webp',
    lena: 'assets/characters/lena-pitch.webp',
  };

  for (const c of cards) {
    const el = document.createElement('article');
    el.className = `mode-card ${c.cls}${c.active ? ' is-active' : ''}`;
    el.innerHTML =
      `<div class="mode-card-cover">`
      + `<img class="mode-card-cover-img" src="${escapeHtml(c.headerArt)}" alt="" loading="lazy" decoding="async" width="768" height="432">`
      + `<span class="mode-card-badge">${escapeHtml(c.badge)}</span>`
      + `</div>`
      + `<h3>${escapeHtml(c.title)}</h3>`
      + `<p>${escapeHtml(c.desc)}</p>`
      + `<div class="mode-card-meta">${escapeHtml(c.meta)}</div>`
      + (c.modDesc ? `<div class="mode-card-mod-desc">${escapeHtml(c.modDesc)}</div>` : '')
      + (c.streakLegend ? `<div class="mode-card-legend">${escapeHtml(c.streakLegend)}</div>` : '');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = c.cls === 'mode-run' ? 'ga-button mode-run-play-btn' : 'ga-button';
    if (c.cls === 'mode-daily') btn.dataset.primary = '';
    if (c.btnAction) btn.dataset.modeAction = c.btnAction;
    btn.textContent = c.btnText;
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      c.onClick();
    });

    // Round 11 (Q2-A / Q9-A): Persona selector + persistent 2-line Plus/Risk strip inside Free Run mode card!
    if (c.cls === 'mode-run') {
      const pWrap = document.createElement('div');
      pWrap.className = 'persona-picker';
      const activePersona = PERSONAS.find((p) => p.id === meta.selectedPersona && isPersonaUnlocked(p)) || PERSONAS[0];
      const previewPersona = (previewPersonaId && PERSONAS.find((p) => p.id === previewPersonaId)) || activePersona;
      const previewIsLocked = !isPersonaUnlocked(previewPersona);
      for (const p of PERSONAS) {
        const unlocked = isPersonaUnlocked(p);
        const pName = t(`persona_${p.id}_name`);
        const pRole = t(`persona_${p.id}_role`);
        const pUnlockHint = t(`persona_${p.id}_unlockHint`);
        const isSelected = activePersona.id === p.id;
        const isPreviewing = previewPersona.id === p.id && !isSelected;
        const avatarSrc = PERSONA_AVATARS[p.id] || `assets/characters/${p.speaker}-${p.emotion}.webp`;
        const stampText = isSelected ? '✓' : (!unlocked ? '🔒' : '');
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.dataset.personaId = p.id;
        pb.className = `ga-button persona-btn${isSelected ? ' is-selected' : ''}${unlocked ? '' : ' is-locked'}${isPreviewing ? ' is-previewing' : ''}`;
        if (!unlocked) pb.dataset.locked = 'true';
        pb.setAttribute('aria-pressed', String(isSelected));
        pb.innerHTML =
          `<img class="pb-avatar" src="${escapeHtml(avatarSrc)}" alt="" loading="lazy" decoding="async" width="32" height="32">`
          + `<span class="pb-copy"><span class="pb-name">${escapeHtml(pName)}</span><span class="pb-sub">${escapeHtml(unlocked ? pRole : pUnlockHint)}</span></span>`
          + (stampText ? `<span class="pb-stamp" aria-hidden="true">${stampText}</span>` : '');
        pb.addEventListener('click', (e) => {
          e.stopPropagation();
          soundEngine.playClick();
          if (!unlocked) {
            previewPersonaId = p.id;
            renderModesModal(view, { focusPersonaId: p.id });
            return;
          }
          previewPersonaId = null;
          saveMeta({ selectedPersona: p.id });
          renderModesModal(view, { focusPersonaId: p.id });
        });
        pWrap.appendChild(pb);
      }
      el.appendChild(pWrap);

      const pDetails = document.createElement('div');
      pDetails.id = 'persona-details';
      pDetails.className = 'persona-details';
      pDetails.setAttribute('role', 'region');
      pDetails.setAttribute('aria-label', t('personaCardAria'));
      pDetails.innerHTML =
        `<div class="persona-detail-row is-bonus"><strong>${escapeHtml(t('personaBonusLabel'))}</strong> ${escapeHtml(t(`persona_${previewPersona.id}_bonus`))}</div>`
        + `<div class="persona-detail-row is-tradeoff"><strong>${escapeHtml(t('personaTradeoffLabel'))}</strong> ${escapeHtml(t(`persona_${previewPersona.id}_tradeoff`))}</div>`
        + (previewIsLocked
          ? `<div class="persona-detail-row is-unlock"><strong>${escapeHtml(t('personaUnlockLabel'))}</strong> ${escapeHtml(t(`persona_${previewPersona.id}_unlockHint`))}</div>`
          : '');
      el.appendChild(pDetails);
    }

    if (c.cls === 'mode-daily') {
      const hasArchive = hasTrophy('daily_streak_3');
      if (hasArchive) {
        const archiveEntries = buildDailyArchiveEntries(today, dailyHistory.playedDates, currentLocale, 7);
        const strip = document.createElement('div');
        strip.id = 'modes-daily-archive';
        strip.className = 'daily-archive-strip';
        strip.innerHTML =
          `<div class="daily-archive-head">${escapeHtml(t('trophyRewardArchiveLabel'))}</div>`
          + `<div class="daily-archive-chips">`
          + archiveEntries.map((entry) => {
            const statusText = t(entry.cleared ? 'trophyArchiveStatusCleared' : 'trophyArchiveStatusOpen');
            const tip = `${entry.dateStr} · ${entry.modifierTitle} (${statusText})`;
            return `<button type="button" class="ga-button tab-btn archive-day-btn${entry.cleared ? ' is-cleared' : ''}" data-daily-date="${entry.dateStr}" data-cleared="${entry.cleared ? '1' : '0'}" title="${escapeHtml(tip)}">`
              + `<span class="archive-day-date">${entry.cleared ? '✓ ' : '○ '}${escapeHtml(entry.shortDate)}</span>`
              + `<span class="archive-day-mod">${escapeHtml(entry.modifierTitle)}</span>`
              + `<span class="archive-day-status">${escapeHtml(statusText)}</span>`
              + `</button>`;
          }).join('')
          + `</div>`;
        strip.querySelectorAll('.archive-day-btn').forEach((ab) => {
          ab.addEventListener('click', () => {
            soundEngine.playClick();
            guardIsolatedLeave(() => startDailyGrill(ab.dataset.dailyDate));
          });
        });
        el.appendChild(strip);
      } else {
        const done = Math.min(3, Math.max(0, typeof dailyHistory.liveWins === 'number' ? dailyHistory.liveWins : dailyHistory.wins));
        const remaining = Math.max(1, 3 - done);
        const prog = document.createElement('div');
        prog.className = 'daily-archive-progress';
        prog.textContent = t('modesDailyArchiveProgress', {
          done,
          left: formatUnit(currentLocale, 'win', remaining),
        });
        el.appendChild(prog);
      }
    }

    if (c.secondaryBtn) {
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'mode-card-actions';
      actionsWrap.appendChild(btn);
      const secBtn = document.createElement('button');
      secBtn.type = 'button';
      secBtn.className = 'ga-button tab-btn mode-secondary-btn';
      secBtn.dataset.modeAction = c.secondaryBtn.action;
      secBtn.textContent = c.secondaryBtn.text;
      secBtn.addEventListener('click', () => {
        soundEngine.playClick();
        c.secondaryBtn.onClick();
      });
      actionsWrap.appendChild(secBtn);
      el.appendChild(actionsWrap);
    } else {
      el.appendChild(btn);
    }
    ui.modesGrid.appendChild(el);
  }
  if (focusPersonaId) {
    const nextBtn = ui.modesGrid.querySelector(`.persona-btn[data-persona-id="${CSS.escape(focusPersonaId)}"]`);
    if (nextBtn) nextBtn.focus({ preventScroll: true });
  }
}

// Stickers are alternate art for four existing accomplishments. The same
// trophy IDs handle migration, cross-tab changes and reset.
const TEAM_STICKERS = [
  ['zen_master', 'bot-smart', 'stickerZen'],
  ['run_winner', 'lena-happy', 'stickerLena'],
  ['king_duct_tape', 'denis-respect', 'stickerDenis'],
  ['survived_vibecode', 'bot-tornado', 'stickerBot'],
];

function renderStickerBook() {
  const book = document.createElement('details');
  book.className = 'sticker-book';
  const n = TEAM_STICKERS.filter(([id]) => hasTrophy(id)).length;
  const title = t('teamStickers', { n });
  const items = TEAM_STICKERS.map(([id, face, key]) => {
    const earned = hasTrophy(id);
    const caption = t(earned ? 'teamStickerEarned' : 'teamStickerLocked', { name: t(`trophy_${id}_title`) });
    return `<figure class="team-sticker${earned ? ' earned' : ''}">
      <div><img src="assets/characters/${face}.webp" alt="" loading="lazy">
      <b aria-hidden="true">${earned ? '★' : '?'}</b></div>
      <strong>${escapeHtml(t(key))}</strong><figcaption>${escapeHtml(caption)}</figcaption></figure>`;
  });
  book.innerHTML = `<summary>${escapeHtml(title)}</summary><div class="sticker-row">${items.join('')}</div>`;
  return book;
}

function renderTrophiesModal() {
  if (!ui.trophiesGrid) return;
  const unlockedCount = TROPHIES.filter((tr) => hasTrophy(tr.id)).length;
  if (ui.menuTrophiesBtn) {
    ui.menuTrophiesBtn.textContent = t('menuTrophiesBtn', { done: unlockedCount, total: TROPHIES.length });
  }

  // Rewards bar: Golden Bot skin + 7-Day Daily Archive status & quick jump
  if (ui.trophiesRewardsBar) {
    const hasGolden = hasTrophy('survived_vibecode');
    const hasArchive = hasTrophy('daily_streak_3');
    const goldenText = hasGolden
      ? t(meta.goldenBot ? 'trophyRewardGoldenOn' : 'trophyRewardGoldenOff')
      : t('trophyRewardGoldenLocked');
    ui.trophiesRewardsBar.innerHTML =
      `<div class="reward-row">`
      + `<button type="button" class="ga-button tab-btn" id="toggle-golden-bot" ${hasGolden ? '' : 'disabled'}>`
      + `${escapeHtml(goldenText)}`
      + `</button>`
      + `</div>`
      + (hasArchive
        ? `<div class="archive-row is-unlocked">`
          + `<span class="archive-status">${escapeHtml(t('trophyRewardArchiveUnlocked'))}</span>`
          + `<button type="button" class="ga-button tab-btn" id="trophies-open-archive-btn">${escapeHtml(t('openDailyArchiveBtn'))}</button>`
          + `</div>`
        : `<div class="archive-row is-locked">${escapeHtml(t('trophyRewardArchiveLocked'))}</div>`);

    const gBtn = ui.trophiesRewardsBar.querySelector('#toggle-golden-bot');
    if (gBtn && hasGolden) {
      gBtn.addEventListener('click', () => {
        soundEngine.playClick();
        saveMeta({ goldenBot: !meta.goldenBot });
        renderTrophiesModal();
        syncDOM();
      });
    }
    const openArchBtn = ui.trophiesRewardsBar.querySelector('#trophies-open-archive-btn');
    if (openArchBtn) {
      openArchBtn.addEventListener('click', () => {
        soundEngine.playClick();
        openDailyArchiveInModes();
      });
    }
  }

  const book = renderStickerBook();
  book.open = Boolean(ui.trophiesGrid.querySelector('.sticker-book[open]'));
  ui.trophiesGrid.replaceChildren(book);
  for (const tr of TROPHIES) {
    const done = hasTrophy(tr.id);
    const card = document.createElement('article');
    card.className = `trophy-card${done ? ' is-unlocked' : ' is-locked'}`;
    card.dataset.trophyId = tr.id;
    const artSrc = `assets/trophies/${tr.id}.webp`;
    card.innerHTML =
      `<div class="trophy-head">`
      + `<div class="trophy-art-frame${done ? ' is-unlocked' : ' is-locked'}">`
      + `<img class="trophy-art" src="${escapeHtml(artSrc)}" alt="" loading="lazy" decoding="async" width="56" height="56">`
      + `</div>`
      + `<div class="trophy-title-wrap">`
      + `<strong>${escapeHtml(t(`trophy_${tr.id}_title`))}</strong>`
      + `<span class="trophy-status-tag">${done ? '✓' : '—'}</span>`
      + `</div>`
      + `</div>`
      + `<p class="trophy-desc">${escapeHtml(t(`trophy_${tr.id}_desc`))}</p>`
      + `<div class="trophy-reward">${done ? '✓ ' : ''}${escapeHtml(t(`trophy_${tr.id}_reward`))}</div>`;
    ui.trophiesGrid.appendChild(card);
  }
}

let tomorrowTaskDraft = '';

function buildCopySkillButton({ cmd, promptExample, getPayload, copiesExample = true, fallbackElFn, copyCmdLabel, copyExampleLabel }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ga-button codex-copy-btn';
  const useExample = Boolean(copiesExample);
  const formatLabel = (exampleLbl, cmdLbl) => (useExample ? exampleLbl : `${cmdLbl}: ${cmd}`);
  btn.textContent = formatLabel(copyExampleLabel || t('copyExampleBtn'), copyCmdLabel || t('copyCmdBtn'));
  btn.addEventListener('click', async () => {
    soundEngine.playClick();
    const payload = typeof getPayload === 'function'
      ? getPayload()
      : (useExample ? promptExample : cmd);
    const ok = await copyToClipboard(payload);
    if (ok) {
      btn.textContent = t('copiedCmdBtn');
    } else {
      if (typeof fallbackElFn === 'function') selectElementText(fallbackElFn());
      btn.textContent = t('copyFailedBtn');
    }
    setTimeout(() => {
      btn.textContent = formatLabel(copyExampleLabel || t('copyExampleBtn'), copyCmdLabel || t('copyCmdBtn'));
    }, 2200);
  });
  return btn;
}

function appendPromptCopy(container, source, template) {
  container.append(buildCopySkillButton({
    promptExample: source.textContent,
    copyExampleLabel: t(template ? 'lessonCopyTemplate' : 'copyExampleBtn'),
    fallbackElFn: () => source,
  }));
}

function cardLesson(id) {
  // The bonus example only follows a direct visit from the unlocked comic.
  if (id === 'grill' && bookPage === 'card/grill' && bookHistory.at(-1)?.page === 'lesson/coupon') return 'coupon';
  return lessonForCard(id);
}

function renderCodexModal() {
  const isStandaloneCodex = standaloneCodex;
  const codexPolicy = isStandaloneCodex
    ? MODE_POLICIES.ship_week_v2
    : (kernel.S ? getModePolicy(kernel.S) : MODE_POLICIES.ship_week_v2);
  const codex = getCodex(currentLocale, codexPolicy);
  const showAll = ui.codexShowAll.checked;
  ui.codexSearch.placeholder = t('codexSearch');
  const search = ui.codexSearch.value.trim().toLowerCase();
  if (ui.codexModeFootnote) {
    const showFootnote = isStandaloneCodex || codexPolicy.focusedTable;
    ui.codexModeFootnote.hidden = !showFootnote;
    if (showFootnote) ui.codexModeFootnote.textContent = codex.labels.sideModeFootnote;
  }
  if (ui.codexProgress) {
    ui.codexProgress.textContent = formatCodexProgress(codexSeen, currentLocale);
  }

  renderBookPages(codex, isStandaloneCodex, codexPolicy);
  const single = bookPage.startsWith('card/');
  if (ui.codexGrid.hidden) {
    ui.codexGrid.replaceChildren();
    return;
  }
  const tabs = [
    { id: 'all', label: codex.labels.tabAll },
    ...codex.categories,
  ];
  const existingBtns = [...ui.codexTabs.querySelectorAll('.codex-tab-btn')];
  const needsTabBuild = existingBtns.length !== tabs.length
    || tabs.some((tab, idx) => existingBtns[idx]?.dataset?.codexCat !== tab.id);

  const activateCodexTab = (tabId, { focus = false } = {}) => {
    codexActiveCategory = tabId;
    ui.codexScroll.scrollTop = 0;
    renderCodexModal();
    if (focus) {
      const targetBtn = ui.codexTabs.querySelector(`.codex-tab-btn[data-codex-cat="${CSS.escape(tabId)}"]`);
      if (targetBtn) targetBtn.focus({ preventScroll: true });
    }
  };

  if (needsTabBuild) {
    ui.codexTabs.innerHTML = '';
    for (const tab of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ga-button codex-tab-btn';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-controls', 'codex-grid');
      btn.dataset.codexCat = tab.id;
      btn.id = `codex-tab-${tab.id}`;
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        activateCodexTab(tab.id, { focus: true });
      });
      btn.addEventListener('keydown', (ev) => {
        if (ev.defaultPrevented || ev.isComposing || ev.keyCode === 229) return;
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const allBtns = [...ui.codexTabs.querySelectorAll('.codex-tab-btn')];
        const curIdx = allBtns.indexOf(btn);
        if (curIdx < 0) return;
        let nextIdx = -1;
        if (ev.key === 'ArrowRight') nextIdx = (curIdx + 1) % allBtns.length;
        else if (ev.key === 'ArrowLeft') nextIdx = (curIdx - 1 + allBtns.length) % allBtns.length;
        else if (ev.key === 'Home') nextIdx = 0;
        else if (ev.key === 'End') nextIdx = allBtns.length - 1;
        if (nextIdx >= 0) {
          ev.preventDefault();
          const nextTab = allBtns[nextIdx];
          if (nextTab && nextTab.dataset.codexCat) {
            soundEngine.playClick();
            activateCodexTab(nextTab.dataset.codexCat, { focus: true });
          }
        }
      });
      ui.codexTabs.appendChild(btn);
    }
  }

  const tabBtns = [...ui.codexTabs.querySelectorAll('.codex-tab-btn')];
  tabs.forEach((tab, idx) => {
    const btn = tabBtns[idx];
    if (!btn) return;
    const selected = codexActiveCategory === tab.id;
    if (selected) ui.codexGrid.setAttribute('aria-labelledby', btn.id);
    btn.setAttribute('aria-selected', String(selected));
    btn.tabIndex = selected ? 0 : -1;
    if (selected) btn.dataset.primary = '';
    else delete btn.dataset.primary;
    if (btn.textContent !== tab.label) btn.textContent = tab.label;
  });

  const matches = codex.cards.filter((item) => {
    if (codexActiveCategory !== 'all' && item.category !== codexActiveCategory) return false;
    if (!search) return true;
    // A leading slash looks up the command, excluding mentions on unrelated cards.
    if (search.startsWith('/')) return item.cmd.startsWith(search);
    return [item.cmd, item.title, item.symptom, item.shelfEffect, item.avoidWhen]
      .some((value) => value.toLowerCase().includes(search));
  });
  const list = single ? codex.cards.filter(item => item.id === bookPage.slice(5))
    : matches.filter((item) => showAll || codexSeen.has(item.id));
  ui.codexCount.textContent = t('codexCount', { n: list.length });

  const expanded = new Set([...ui.codexGrid.querySelectorAll('details[open]')]
    .map((el) => el.closest('.codex-card').dataset.codexId));
  ui.codexGrid.innerHTML = '';
  if (!list.length) {
    const noMatch = matches.length === 0;
    const emptyMsg = noMatch ? t('codexTryAgain')
      : (codexSeen.size === 0 ? codex.labels.emptyInitial : codex.labels.emptyCategory);
    ui.codexGrid.innerHTML = `<div class="codex-empty">
      <img src="assets/characters/${noMatch ? 'bot-strained' : 'bot-focus'}.webp" alt="">
      <div><h3>${escapeHtml(t(noMatch ? 'codexNoMatch' : 'codexBrowse'))}</h3>
      <p>${escapeHtml(emptyMsg)}</p>
      <button class="ga-button" type="button" data-primary>${escapeHtml(noMatch ? t('codexReset') : codex.labels.showAll)}</button></div>
    </div>`;
    ui.codexGrid.querySelector('button').addEventListener('click', () => {
      soundEngine.playClick();
      ui.codexShowAll.checked = true;
      if (noMatch) ui.codexSearch.value = '';
      activateCodexTab('all', { focus: true });
    });
    return;
  }

  const activeShift = (ui.stage && ui.stage.dataset.shift === 'night') ? 'night' : 'day';
  for (const item of list) {
    const seen = codexSeen.has(item.id);
    const card = document.createElement('article');
    card.className = `codex-card${seen ? '' : ' is-unseen'}`;
    card.dataset.codexId = item.id;
    card.dataset.category = item.category;
    const mark = book.status(item.id, seen, mastery);
    const badges = [
      `<span class="codex-badge ${seen ? 'seen' : ''}">${escapeHtml(mark.label)}</span>`,
    ];
    if (item.cascadeOnly) badges.push(`<span class="codex-badge cascade">${escapeHtml(codex.labels.cascadeBadge)}</span>`);
    else if (item.modelInvoked) badges.push(`<span class="codex-badge model">${escapeHtml(codex.labels.modelInvokedBadge)}</span>`);
    if (item.requiresSetup) badges.push(`<span class="codex-badge setup">${escapeHtml(codex.labels.setupBadge)}</span>`);

    const artSrc = getCodexCardArtPath(item.id, activeShift);
    const lesson = cardLesson(item.id);
    const { example: barePrompt, template } = book.prompts(lesson, item);
    const exampleTitle = lesson ? t('lessons.' + lesson + '.title') : item.flavor;
    const effectLabel = item.writesToShelf === false ? codex.labels.fieldResult : codex.labels.fieldShelf;
    card.innerHTML =
      `<div class="codex-card-head">`
      + (artSrc
        ? `<div class="codex-art-thumb"><img src="${escapeHtml(artSrc)}" alt="" loading="lazy" decoding="async" width="84" height="63"></div>`
        : '')
      + `<div class="codex-head-copy"><div class="codex-cmd">${escapeHtml(item.cmd)}</div><div class="codex-title">${escapeHtml(item.title)}</div><div class="codex-badges">${badges.join('')}</div></div>`
      + `</div>`
      + `<div class="codex-advice">`
      + (single ? `<p class="book-why">${escapeHtml(mark.why)}</p>` : '')
      + `<p class="codex-field"><strong>${escapeHtml(codex.labels.fieldSymptom)}</strong> ${escapeHtml(item.symptom)}</p>`
      + `<p class="codex-field"><strong>${escapeHtml(effectLabel)}</strong> ${escapeHtml(item.shelfEffect)}</p>`
      + `<p class="codex-field"><strong>${escapeHtml(codex.labels.fieldAvoid)}</strong> ${escapeHtml(item.avoidWhen)}</p>`
      + `</div>`
      + `<details class="codex-example"${expanded.has(item.id) ? ' open' : ''}>`
      + `<summary class="codex-field codex-prompt-label"><strong>${escapeHtml(codex.labels.fieldPrompt)}</strong></summary>`
      + (exampleTitle ? `<p class="codex-flavor">${escapeHtml(exampleTitle)}</p>` : '')
      + `<pre class="codex-prompt">${escapeHtml(barePrompt)}</pre></details>`;

    const copyBtn = buildCopySkillButton({
      cmd: item.cmd,
      promptExample: barePrompt,
      copiesExample: item.copiesExample,
      fallbackElFn: () => card.querySelector('.codex-prompt') || card.querySelector('.codex-cmd'),
      copyCmdLabel: codex.labels.copyCmdBtn,
      copyExampleLabel: codex.labels.copyExampleBtn,
    });
    const examples = card.querySelector('.codex-example');
    examples.appendChild(copyBtn);
    if (template) {
      examples.insertAdjacentHTML('beforeend', `<p class="codex-flavor"><b>${escapeHtml(t('lessonTemplate'))}</b></p>
        <pre class="codex-prompt codex-template">${escapeHtml(template)}</pre>`);
      appendPromptCopy(examples, examples.querySelector('.codex-template'), true);
    }
    if (!single) {
      const group = Object.keys(groups).find(key => groups[key].includes(item.id));
      if (lesson || group) {
        card.insertAdjacentHTML('beforeend', `<div class="book-actions">
          ${lesson ? book.lessonLink(lesson, item.cmd) : ''}
          ${group ? book.link(group, t('bookCompare')) : ''}</div>`);
      }
      const command = card.querySelector('.codex-cmd');
      const open = document.createElement('button');
      open.type = 'button';
      open.dataset.book = 'card/' + item.id;
      open.className = 'book-command';
      open.textContent = item.cmd;
      open.setAttribute('aria-label', t('bookOpen', { cmd: item.cmd }));
      command.replaceChildren(open);
    }
    ui.codexGrid.appendChild(card);
  }
}

function renderTomorrowPlanInto(container, plan) {
  if (!plan) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }
  const wasSecondOpen = Boolean(container.querySelector('.tp-second-step-details')?.open);
  const wasBoundaryOpen = Boolean(container.querySelector('.boundary-cheat')?.open);
  const wasAgentsOpen = Boolean(container.querySelector('.tp-agents-details')?.open);
  container.hidden = false;
  container.innerHTML = '';

  const head = document.createElement('div');
  head.className = 'tp-head';
  const hCopy = document.createElement('div');
  hCopy.className = 'tp-head-copy';
  hCopy.innerHTML = `<h3>${escapeHtml(t('tomorrowPlanTitle'))}</h3><p class="tp-summary">${escapeHtml(plan.summary)}</p>`;
  head.append(hCopy);
  container.appendChild(head);

  // Optional 1-line local task input: substitutes into displayed & copied prompts without sending data anywhere
  const taskField = document.createElement('div');
  taskField.className = 'tp-task-field';
  const taskLabel = document.createElement('label');
  taskLabel.className = 'tp-task-label';
  taskLabel.setAttribute('for', 'tp-task-input');
  taskLabel.textContent = t('tpTaskLabel');
  const taskInput = document.createElement('input');
  taskInput.id = 'tp-task-input';
  taskInput.className = 'tp-task-input';
  taskInput.type = 'text';
  taskInput.autocomplete = 'off';
  taskInput.spellcheck = false;
  taskInput.maxLength = 120;
  taskInput.placeholder = t('tpTaskInputPlaceholder');
  taskInput.value = tomorrowTaskDraft;
  const taskHint = document.createElement('small');
  taskHint.className = 'tp-task-hint';
  taskHint.textContent = t('tpTaskHint');
  taskField.append(taskLabel, taskInput, taskHint);
  container.appendChild(taskField);

  const promptNodes = [];
  const buildRecCardEl = (rec) => {
    const rc = document.createElement('div');
    rc.className = 'tp-rec-card';
    const basePrompt = rec.transferPrompt || rec.promptExample;
    const initialPrompt = formatPromptWithTask(basePrompt, tomorrowTaskDraft, currentLocale);
    const art = getCodexCardArtPath(rec.id);
    rc.innerHTML =
      `<div class="tp-rec-cmd">${art ? `<img src="${escapeHtml(art)}" alt="">` : ''}${escapeHtml(rec.cmd)} — ${escapeHtml(rec.title)}</div>`
      + `<p class="tp-rec-reason">${escapeHtml(rec.reason)}</p>`
      + `<p class="codex-field codex-prompt-label"><strong>${escapeHtml(t('codexFieldPrompt'))}</strong></p>`
      + `<pre class="codex-prompt">${escapeHtml(initialPrompt)}</pre>`;
    const preEl = rc.querySelector('.codex-prompt');
    if (preEl) promptNodes.push({ el: preEl, basePrompt });
    const cBtn = buildCopySkillButton({
      cmd: rec.cmd,
      promptExample: initialPrompt,
      getPayload: () => formatPromptWithTask(basePrompt, tomorrowTaskDraft, currentLocale),
      copiesExample: true,
      fallbackElFn: () => rc.querySelector('.codex-prompt') || rc.querySelector('.tp-rec-cmd'),
    });
    rc.appendChild(cBtn);
    return rc;
  };

  const recs = Array.isArray(plan.recommendations) ? plan.recommendations : [];
  const primaryRec = recs[0] || null;
  const secondaryRec = recs[1] || null;

  // 1. Exactly ONE open primary prompt card
  const recsWrap = document.createElement('div');
  recsWrap.className = 'tp-recs';
  if (primaryRec) {
    recsWrap.appendChild(buildRecCardEl(primaryRec));
  }
  container.appendChild(recsWrap);
  if (plan.workflow) {
    const details=document.createElement('details');
    details.id='demo-workflow';
    const summary=document.createElement('summary');
    summary.textContent=t('demoWorkflow');
    details.append(summary);
    for (const used of [true,false]) {
      if (!used) {
        const label=document.createElement('h4');
        label.textContent=t('demoAlternatives');
        details.append(label);
      }
      for (const row of plan.workflow.filter(x=>x.used===used)) {
        const item=document.createElement('p');
        item.textContent=[row.stage,row.source,row.cmd,row.situation,row.result].filter(Boolean).join(' · ');
        details.append(item);
      }
    }
    container.append(details);
  }

  taskInput.addEventListener('input', () => {
    tomorrowTaskDraft = taskInput.value;
    for (const node of promptNodes) {
      node.el.textContent = formatPromptWithTask(node.basePrompt, tomorrowTaskDraft, currentLocale);
    }
  });

  // 2. Compact 2-minute install block for mattpocock/skills
  const installBox = document.createElement('div');
  installBox.className = 'tp-install-box';
  installBox.innerHTML =
    `<div class="tp-install-head"><strong>${escapeHtml(t('tpInstallTitle'))}</strong>`
    + `<a class="tp-install-link" href="https://github.com/mattpocock/skills" target="_blank" rel="noopener noreferrer">${escapeHtml(t('tpInstallLinkLabel'))}</a></div>`
    + `<p class="tp-install-body">${escapeHtml(t('tpInstallBody'))}</p>`;
  container.appendChild(installBox);

  // 3a. Collapsible <details #1>: Second step for later (same live task substitution & copy)
  if (secondaryRec) {
    const secondDet = document.createElement('details');
    secondDet.className = 'tp-second-step-details';
    if (wasSecondOpen) secondDet.open = true;
    const secondSum = document.createElement('summary');
    secondSum.textContent = t('tpSecondStepSummary', { cmd: secondaryRec.cmd, title: secondaryRec.title });
    secondDet.append(secondSum, buildRecCardEl(secondaryRec));
    container.appendChild(secondDet);
  }

  // 3b. Collapsible <details #2>: AGENTS.md template (clean of ~100k game threshold)
  const agentsDet = document.createElement('details');
  agentsDet.className = 'tp-agents-details';
  if (wasAgentsOpen) agentsDet.open = true;
  const agentsSummary = document.createElement('summary');
  agentsSummary.textContent = t('tpAgentsSummary');
  const agentsPre = document.createElement('pre');
  agentsPre.className = 'codex-prompt tp-agents-pre';
  agentsPre.textContent = buildAgentsMdSnippet(plan, kernel.S, currentLocale);
  const agentsBtn = document.createElement('button');
  agentsBtn.type = 'button';
  agentsBtn.className = 'ga-button codex-copy-btn tp-agents-btn';
  agentsBtn.textContent = t('copyAgentsMdBtn');
  agentsBtn.addEventListener('click', async () => {
    soundEngine.playClick();
    const md = buildAgentsMdSnippet(plan, kernel.S, currentLocale);
    const ok = await copyToClipboard(md);
    agentsBtn.textContent = ok ? t('copyAgentsMdDone') : t('copyFailedBtn');
    setTimeout(() => { agentsBtn.textContent = t('copyAgentsMdBtn'); }, 2400);
  });
  agentsDet.append(agentsSummary, agentsPre, agentsBtn);
  container.appendChild(agentsDet);

  // 3c. Collapsible <details #3>: 5-transition Phase Boundary tree
  const det = document.createElement('details');
  det.className = 'boundary-cheat';
  if (wasBoundaryOpen) det.open = true;
  const activeTreePolicy = kernel.S ? getModePolicy(kernel.S) : MODE_POLICIES.ship_week_v2;
  const treeSteps = (plan.boundaryTree && plan.boundaryTree.length) ? plan.boundaryTree : getPhaseBoundaryTree(currentLocale, activeTreePolicy);
  det.innerHTML =
    `<summary>${escapeHtml(t('boundaryTreeSummary'))}</summary>`
    + `<ol class="boundary-tree-list">`
    + treeSteps.map((st) => `<li><img src="${getCodexCardArtPath(st.id)}" alt="">`
      + `<div><b>${escapeHtml(st.cmd)}</b> (${escapeHtml(st.title)})<br>${escapeHtml(st.whenYes)}</div></li>`).join('')
    + `</ol>`;
  container.appendChild(det);

  // 4. Compact Skill Codex link in the Tomorrow's Plan footer
  const tpFooter = document.createElement('div');
  tpFooter.className = 'tp-footer-links';
  const codexLink = document.createElement('button');
  codexLink.type = 'button';
  codexLink.id = 'tp-codex-btn';
  codexLink.className = 'tp-codex-link';
  codexLink.textContent = t('openCodexCta');
  codexLink.addEventListener('click', () => {
    soundEngine.playClick();
    setModal('codex');
  });
  tpFooter.appendChild(codexLink);
  container.appendChild(tpFooter);
}

function renderBossArena(view) {
  const b = view.boss;
  if (!b || !b.active) {
    ui.bossArena.hidden = true;
    lastBossPhase = 0;
    if (bossPhaseBannerTimer) {
      clearTimeout(bossPhaseBannerTimer);
      bossPhaseBannerTimer = null;
    }
    if (ui.bossPhaseBanner) ui.bossPhaseBanner.hidden = true;
    ui.bossArena.classList.remove('is-phase-transition');
    return;
  }
  const curPhase = Number(b.phase || 1);
  ui.bossArena.hidden = false;
  ui.bossArena.dataset.bossPhase = String(curPhase);
  ui.bossArena.classList.toggle('is-emerald-grid', Boolean(b.emeraldGridFlash || curPhase >= 2));
  ui.bossArena.classList.toggle('is-hardcore', Boolean(b.hideSpoilerBadges));

  if (ui.bossBgImg) {
    const desiredBg = curPhase >= 2 ? 'assets/arena/boss-phase-2.webp' : 'assets/arena/boss-phase-1.webp';
    if (ui.bossBgImg.getAttribute('src') !== desiredBg) {
      ui.bossBgImg.setAttribute('src', desiredBg);
    }
  }

  ui.bossPlayerHpNum.textContent = `${b.playerHp}/${b.playerMaxHp}`;
  ui.bossPlayerHpFill.style.width = `${Math.max(0, Math.round((b.playerHp / b.playerMaxHp) * 100))}%`;
  ui.bossEnemyHpNum.textContent = `${b.bossHp}/${b.bossMaxHp}`;
  ui.bossEnemyHpFill.style.width = `${Math.max(0, Math.round((b.bossHp / b.bossMaxHp) * 100))}%`;

  const superPct = Math.min(100, Math.max(0, Math.round(Number(b.superCharge) || 0)));
  ui.bossSuperFill.style.width = `${superPct}%`;
  ui.bossSuperFill.classList.toggle('is-full', superPct >= 100);
  if (ui.bossSuperPct) {
    ui.bossSuperPct.textContent = `${superPct}%`;
  }
  if (b.combo >= 2) {
    ui.bossComboPill.hidden = false;
    ui.bossComboPill.textContent = t('boss_hud_combo', { n: b.combo, bonus: b.comboBonus ?? 0 });
  } else {
    ui.bossComboPill.hidden = true;
  }

  // Phase 1 -> Phase 2 transition beat (~480 ms, disabled under prefers-reduced-motion or fastMode)
  const enteredPhase2Now = lastBossPhase === 1 && curPhase >= 2;
  lastBossPhase = curPhase;
  if (enteredPhase2Now && ui.bossPhaseBanner) {
    if (!reducedMotion.matches && !fastMode) {
      ui.bossPhaseBanner.textContent = t('boss_phase2_banner');
      ui.bossPhaseBanner.hidden = false;
      ui.bossArena.classList.remove('is-phase-transition');
      void ui.bossArena.offsetWidth;
      ui.bossArena.classList.add('is-phase-transition');
      if (bossPhaseBannerTimer) clearTimeout(bossPhaseBannerTimer);
      bossPhaseBannerTimer = setTimeout(() => {
        bossPhaseBannerTimer = null;
        ui.bossArena.classList.remove('is-phase-transition');
        if (ui.bossPhaseBanner) ui.bossPhaseBanner.hidden = true;
      }, 480);
    } else {
      ui.bossArena.classList.remove('is-phase-transition');
      ui.bossPhaseBanner.hidden = true;
    }
  } else if (curPhase < 2 && ui.bossPhaseBanner) {
    ui.bossPhaseBanner.hidden = true;
  }

  ui.bossRoundPill.textContent = t('boss_hud_round', { n: b.round });
  ui.bossPhasePill.textContent = t(curPhase >= 2 ? 'boss_phase_2_pill' : 'boss_phase_1_pill');
  const touchBoss = isTouchPrimary() || window.innerWidth <= 780;
  if (ui.bossControlsTitle) {
    ui.bossControlsTitle.textContent = t(touchBoss ? 'boss_controls_title_touch' : 'boss_controls_title_desktop');
  }

  renderPortraitInto(ui.bossPlayerPortrait, 'bot', view.bot.emotion || 'focus');
  renderPortraitInto(ui.bossEnemyPortrait, 'matt', b.bossHp <= 0 ? 'approve' : 'boss');

  const ex = b.lastExchange || { kind: 'intro', callout: t('boss_callout_intro'), seq: 0 };
  ui.bossCalloutBurst.dataset.kind = ex.kind || 'intro';
  ui.bossCalloutBurst.textContent = ex.callout || t('boss_callout_intro');

  if (ex.seq !== lastBossExchangeSeq) {
    lastBossExchangeSeq = ex.seq;
    ui.bossArena.classList.remove('fx-shake');
    ui.fighterPlayer.classList.remove('fx-lunge-right', 'fx-hurt');
    ui.fighterBoss.classList.remove('fx-lunge-left', 'fx-hurt');
    if (!reducedMotion.matches && !fastMode) {
      if (ex.seq && b.bossHp > 0) {
        const hit = ex.kind === 'hit' || ex.kind === 'trap';
        reactToMove(ui.bossPlayerPortrait, hit ? 'strained' : view.bot.emotion, {
          built: ex.kind === 'counter' || ex.kind === 'super',
        });
        playPortrait(ui.bossEnemyPortrait, 'dark', curPhase >= 2 ? 3 : 0, {
          color: hit ? '#ff9189' : '#74e6ef',
        });
      }
      void ui.bossArena.offsetWidth;
      if (ex.kind === 'counter' || ex.kind === 'super' || ex.kind === 'ko') {
        ui.fighterPlayer.classList.add('fx-lunge-right');
        ui.fighterBoss.classList.add('fx-hurt');
        ui.bossArena.classList.add('fx-shake');
      } else if (ex.kind === 'hit' || ex.kind === 'trap') {
        if (ex.kind === 'hit') ui.fighterBoss.classList.add('fx-lunge-left');
        ui.fighterPlayer.classList.add('fx-hurt');
        ui.bossArena.classList.add('fx-shake');
      } else if (ex.kind === 'guard') {
        ui.fighterBoss.classList.add('fx-lunge-left');
      }
    }
  }

  const atk = b.currentAttack || { name: '', badge: '', telegraph: '' };
  const telegraphCard = document.getElementById('boss-telegraph-card');
  if (telegraphCard) telegraphCard.classList.toggle('is-feint', Boolean(atk.isFeint && !b.hideSpoilerBadges));
  ui.bossAttackBadge.hidden = Boolean(b.hideSpoilerBadges);
  ui.bossAttackBadge.textContent = b.hideSpoilerBadges ? '' : (atk.badge || '');
  ui.bossAttackName.textContent = atk.name || '';
  ui.bossAttackText.textContent = atk.telegraph || '';
  if (b.taunt) {
    ui.bossTauntLine.hidden = false;
    ui.bossTauntLine.innerHTML = `<span class="boss-taunt-speaker">${escapeHtml(t('boss_taunt_speaker'))}</span>${escapeHtml(t('boss_taunt_quote', { text: b.taunt }))}`;
  } else {
    ui.bossTauntLine.hidden = true;
    ui.bossTauntLine.innerHTML = '';
  }

  const recHintId = (hintData && hintData.actionId && hintData.level === 2) ? hintData.actionId : '';
  const isPlaying = view.status === 'playing';
  ui.bossMovesGrid.innerHTML = '';
  const moves = Array.isArray(b.moves) ? b.moves : [];
  let hasActiveSuper = false;

  for (const mv of moves) {
    const isSuperMove = mv.id === 'boss_super';
    const isTactical = isSuperMove || Boolean(mv.guard) || Boolean(mv.trap);
    if (isSuperMove) hasActiveSuper = true;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ga-button boss-move-btn ${isTactical ? 'is-tactical-slot' : 'is-counter-slot'}`;
    if (isSuperMove) btn.classList.add('is-super', 'is-super-ready');
    if (mv.guard) btn.classList.add('is-guard');
    if (mv.trap && !mv.disguised) btn.classList.add('is-trap');
    if (mv.disguised) btn.classList.add('is-disguised-mimic');
    if (mv.phaseLocked) btn.classList.add('is-phase-locked');
    if (mv.locked) btn.classList.add('is-locked');
    if (enteredPhase2Now && mv.id === 'boss_wizard' && !reducedMotion.matches && !fastMode) {
      btn.classList.add('fx-unlock');
    }
    if (recHintId && recHintId === mv.id && !mv.locked) btn.classList.add('is-hint');
    btn.dataset.gaAction = mv.id;
    btn.disabled = !isPlaying || Boolean(mv.locked);

    // Permanent visible hotkey pill (never overwritten by lock/cooldown status!)
    const hkClasses = `hk-pill${(mv.phaseLocked || mv.locked) ? ' is-muted' : ''}`;
    const hkHtml = `<span class="${hkClasses}">${escapeHtml(mv.key)}</span>`;
    const statusBadgeHtml = mv.phaseLocked
      ? `<span class="boss-status-badge is-phase-lock">${escapeHtml(t('boss_pill_phase2_lock'))}</span>`
      : mv.locked
        ? `<span class="boss-status-badge is-cd-lock">${escapeHtml(t('boss_pill_cd_lock'))}</span>`
        : isSuperMove
          ? `<span class="boss-status-badge is-super-ready-badge">${escapeHtml(t('boss_super_ready_badge'))}</span>`
          : '';
    const subText = mv.phaseLocked
      ? t('boss_move_phase2_lock_sub', { hp: b.phase2Threshold || (b.hideSpoilerBadges ? 180 : 160) })
      : mv.locked
        ? t('boss_move_cd_lock_sub')
        : mv.sub;
    const showFlavor = Boolean(mv.flavor && !mv.locked && !mv.disguised);
    btn.innerHTML =
      `<div class="boss-move-top">`
      + `<span class="boss-move-label">${escapeHtml(mv.label)}</span>`
      + `<span class="boss-move-badges">${statusBadgeHtml}${hkHtml}</span>`
      + `</div>`
      + `<span class="boss-move-sub">${escapeHtml(subText)}</span>`
      + (showFlavor ? `<span class="boss-move-flavor">${escapeHtml(mv.flavor)}</span>` : '');
    btn.addEventListener('click', () => stepAction(mv.id));
    ui.bossMovesGrid.appendChild(btn);
  }

  // 8th slot: Space Super charger while superCharge < 100% (STRICTLY NO data-ga-action="boss_super")
  if (!hasActiveSuper) {
    const charger = document.createElement('button');
    charger.type = 'button';
    charger.className = 'ga-button boss-move-btn is-tactical-slot is-super-charger';
    charger.disabled = true;
    charger.setAttribute('aria-disabled', 'true');
    charger.innerHTML =
      `<div class="boss-move-top">`
      + `<span class="boss-move-label">${escapeHtml(t('boss_super_charger_label'))}</span>`
      + `<span class="boss-move-badges"><span class="boss-status-badge is-charger-pct">${superPct}%</span><span class="hk-pill is-muted">Space</span></span>`
      + `</div>`
      + `<div class="boss-charger-meter" aria-hidden="true"><div class="boss-charger-fill" style="width:${superPct}%"></div><div class="boss-charger-segs"><span></span><span></span><span></span><span></span></div></div>`
      + `<span class="boss-move-sub">${escapeHtml(t('boss_super_charger_sub', { pct: superPct }))}</span>`;
    ui.bossMovesGrid.appendChild(charger);
  }
}

// =========================================================
// MAIN VIEW RENDERER (DRIVEN BY getViewModel(S))
// =========================================================
function syncUnseenTrophiesUI() {
  const unlockedTrophyCount = TROPHIES.filter((tr) => hasTrophy(tr.id)).length;
  const unseenTrophyCount = Array.isArray(meta.unseenTrophies) ? meta.unseenTrophies.length : 0;
  if (ui.pauseBtn) {
    ui.pauseBtn.classList.toggle('has-unseen-trophies', unseenTrophyCount > 0);
    if (unseenTrophyCount > 0) {
      ui.pauseBtn.dataset.unseenCount = String(unseenTrophyCount);
      ui.pauseBtn.setAttribute('aria-label', t('pauseUnseenAria', { n: unseenTrophyCount }));
    } else {
      delete ui.pauseBtn.dataset.unseenCount;
      ui.pauseBtn.removeAttribute('aria-label');
    }
  }
  if (ui.menuTrophiesBtn) {
    ui.menuTrophiesBtn.classList.toggle('has-unseen-trophies', unseenTrophyCount > 0);
    ui.menuTrophiesBtn.textContent = t('menuTrophiesBtn', { done: unlockedTrophyCount, total: TROPHIES.length });
  }
  if (ui.modesTrophiesBtn) {
    ui.modesTrophiesBtn.classList.toggle('has-unseen-trophies', unseenTrophyCount > 0);
    ui.modesTrophiesBtn.textContent = t('modesTrophiesBtn', { done: unlockedTrophyCount, total: TROPHIES.length });
    ui.modesTrophiesBtn.title = t('modesTrophiesTitle');
  }
}

function syncAudioButtonsUI() {
  if (ui.soundBtn) ui.soundBtn.textContent = soundEngine.sfxEnabled ? t('soundOn') : t('soundOff');
  if (ui.musicBtn) ui.musicBtn.textContent = soundEngine.musicEnabled ? t('musicOn') : t('musicOff');
  syncAudioControlsUI();
}

function setTextIfChanged(el, text) {
  if (!el) return;
  const next = String(text ?? '');
  if (el.textContent !== next) el.textContent = next;
}

function setHtmlIfChanged(el, html) {
  if (!el) return;
  const next = String(html ?? '');
  if (el.innerHTML !== next) el.innerHTML = next;
}

function syncDOM(precomputedView = null) {
  const S = kernel.S;
  if (!S) return;
  const view = precomputedView || getViewModel(S, currentLocale);
  const { resources, shift, campaign, run, daily, boss, mission, bot, feedback, actions, stack, shelf, synergies } = view;
  const isDaily = Boolean(daily && daily.active);
  const isBoss = Boolean(boss && boss.active);
  const dailyStageNum = isDaily ? Math.min(daily.stagesCleared + 1, daily.totalStages) : 1;

  // Stage theme attributes: Day/Night shift + Context Zone + Run Map mode
  ui.stage.dataset.shift = shift.id;
  const friday = run.active ? run.day === 5 : !isDaily && campaign.stageNum >= 9;
  ui.stage.dataset.friday = friday ? '1' : '0';
  ui.stage.dataset.soot = (view.trail?.tornadoHits || 0) >= 2 ? '1' : '0';
  ui.stage.style.setProperty('--sunset', String(1 - resources.hoursLeft / Math.max(1, resources.hoursLimit)));
  ui.flaskTube.classList.toggle('is-warming', resources.contextK >= resources.smartMax * .8 && resources.zone.id !== 'dumb');
  ui.stage.dataset.zone = resources.zone.id;
  const isRunMapActive = Boolean(run.active && run.phase === 'map' && view.status === 'playing');
  ui.stage.classList.toggle('in-run-map', isRunMapActive);
  ui.stage.classList.toggle('in-boss-fight', isBoss);
  if (ui.inspectorRest) {
    ui.inspectorRest.hidden = isBoss || isRunMapActive;
  }
  document.documentElement.classList.toggle('in-boss-fight', isBoss);
  document.body.classList.toggle('in-boss-fight', isBoss);
  if (isBoss) {
    const bossPhaseStr = String(boss.phase || 1);
    ui.stage.dataset.bossPhase = bossPhaseStr;
    document.documentElement.dataset.bossPhase = bossPhaseStr;
  } else {
    delete ui.stage.dataset.bossPhase;
    delete document.documentElement.dataset.bossPhase;
  }
  ui.stage.classList.toggle('is-golden-bot', Boolean(meta.goldenBot && hasTrophy('survived_vibecode')));

  // Sync unseen trophies badge on #pause (Menu), #menu-trophies, and #modes-trophies-btn
  syncUnseenTrophiesUI();

  // Duel banner when opened via ?challenge=<base64> or ?duel=<base64> (bound strictly to matching seed+persona or date!)
  if (ui.duelBanner) {
    const pObj = activeDuelChallenge
      ? PERSONAS.find((p) => p.id === (activeDuelChallenge.personaId || 'default'))
      : null;
    const banner = buildDuelBannerData(activeDuelChallenge, view, currentLocale, {
      personaUnlocked: isPersonaUnlocked(pObj),
    });
    ui.duelBanner.hidden = !banner.visible;
    if (banner.visible) {
      ui.duelBanner.innerHTML = `<span>⚔️ <strong>${escapeHtml(banner.title)}</strong> ${escapeHtml(banner.targetText)}</span>`;
    }
  }

  // 1. Top HUD (#mast)
  ui.modesBtn.classList.toggle('in-run', Boolean(run.active));
  ui.modesBtn.classList.toggle('in-daily', isDaily);
  if (isBoss) {
    ui.stageBadge.textContent = t('boss_stage_badge');
    ui.stageBadge.title = t('stageBadgeModesTitle');
    ui.stageBadge.classList.add('side-mode-badge');
    ui.shiftPill.textContent = t(boss.phase >= 2 ? 'boss_shift_pill_p2' : 'boss_shift_pill_p1');
  } else if (isDaily) {
    ui.stageBadge.textContent = t('dailyBadge', { n: daily.dayNumber });
    ui.stageBadge.title = t('stageBadgeModesTitle');
    ui.stageBadge.classList.add('side-mode-badge');
    ui.shiftPill.textContent = `🔥 ${daily.dateStr} · ${dailyStageNum}/${daily.totalStages} · ${shift.label}`;
  } else if (run.active) {
    ui.stageBadge.textContent = run.isOvertime
      ? t('runBadgeOvertime', { n: run.day })
      : t('runBadgeDay', { n: run.day });
    ui.stageBadge.title = t('stageBadgeModesTitle');
    ui.stageBadge.classList.add('side-mode-badge');
    ui.shiftPill.textContent = run.phase === 'map'
      ? `🗺 ${t('runMapSeed', { seed: run.seed })} · ${t('shiftMapSub')}`
      : shift.id === 'night'
        ? `☾ ${shift.label} · ${shift.subtitle}`
        : `☀ ${shift.label} · ${shift.subtitle}`;
  } else {
    ui.stageBadge.textContent = `${t('stageBadgeCampaign', { n: campaign.stageNum, total: campaign.totalStages })} ▾`;
    ui.stageBadge.title = t('stageBadgeTitle');
    ui.stageBadge.classList.remove('side-mode-badge');
    ui.shiftPill.textContent = shift.id === 'night'
      ? `☾ ${shift.label} · ${shift.subtitle}`
      : `☀ ${shift.label} · ${shift.subtitle}`;
  }
  ui.stageBadge.setAttribute('aria-description', ui.stageBadge.title);

  if (ui.cleanRunPill) {
    const showCleanRun = Boolean(isBoss && boss && boss.hardcoreQualified);
    ui.cleanRunPill.hidden = !showCleanRun;
    if (showCleanRun) {
      setDisclosurePillText(ui.cleanRunPill, t('cleanRunHudBadge'));
    }
  }

  const modePolicy = view.policy || getModePolicy(kernel.S);
  const showRepoHealth = Boolean(modePolicy && modePolicy.hasRepoHealth);
  const hasRankAndScore = Boolean(modePolicy && modePolicy.hasRankAndScore);
  const isFocusedTablePolicy = Boolean(modePolicy && modePolicy.focusedTable);
  const hasDesk = isMainCampaignState(S) && !(S.campaignStart > 1) && !activeDuelChallenge;
  $('#menu-desk').hidden = !hasDesk;
  $('#end-desk').hidden = !hasDesk || view.status !== 'won';
  if (!hasDesk && weekDesk.open) weekDesk.close();
  ui.stage.dataset.focusedTable = isFocusedTablePolicy ? '1' : '0';
  ui.stage.dataset.modePolicy = modePolicy.id || 'ship_week_v2';
  if (lastGuidePolicyId !== modePolicy.id) {
    syncGuideForPolicy(modePolicy);
  }

  const isTouchUi = isTouchPrimary() || window.innerWidth <= 780;
  ui.hintBtn.setAttribute('aria-pressed', String(Boolean(hintData)));
  ui.hintBtn.textContent = isBoss
    ? (!hintData
      ? t(isTouchUi ? 'bossAskBotBtnTouch' : 'bossAskBotBtn')
      : hintData.level === 1
        ? t('bossAskBotRevealBtn')
        : t('bossAskBotActive'))
    : !hintData
      ? t('askMattBtn')
      : hintData.deadline ? t('askMattActive') : hintData.checkShiftBlocked
        ? t('askMattCheckShiftLocked')
        : hintData.level === 1
          ? (mission.checkShift ? t('askMattCheckShiftActive') : t(hasRankAndScore ? 'askMattRevealBtn' : 'askMattRevealBtnV2'))
          : t('askMattActive');
  const hintBtnDisabled = run.active && run.phase !== 'stage';
  ui.hintBtn.disabled = hintBtnDisabled;
  if (!isBoss) {
    const hintTitleText = mission.checkShift
      ? (hasRankAndScore ? t('hintBtnTitleCheckShift') : t('hintBtnTitleCheckShiftV2'))
      : (hasRankAndScore ? t('hintBtnTitle') : t('hintBtnTitleV2'));
    ui.hintBtn.title = hintTitleText;
    ui.hintBtn.setAttribute('aria-label', hintTitleText);
  } else {
    ui.hintBtn.removeAttribute('aria-label');
  }
  if (ui.hintInfoBtn) {
    ui.hintInfoBtn.hidden = isBoss;
    ui.hintInfoBtn.disabled = hintBtnDisabled;
  }

  // 3 Honest Resource Meters (2 in ship_week_v2 without Repo Health; 3 in roguelite_v1)
  const stageDrawerKey = `${modePolicy.id}:${campaign.stageNum}:${mission.scenarioId || ''}:${mission.retroWindow ? 1 : 0}`;
  if (stageDrawerKey !== lastMoreDrawerStageKey) {
    moreDrawerOpen = false;
    lastMoreDrawerStageKey = stageDrawerKey;
  }
  const safeHealth = Math.max(0, Math.min(100, Math.round(Number(resources.repoHealth ?? 100) || 0)));
  const safeSmartMax = Math.max(40, Math.round(Number(resources.smartMax) || 100));
  const safeRiskMax = Math.max(safeSmartMax + 10, Math.round(Number(resources.riskMax) || 145));
  const safeContextK = Math.max(0, Math.round(Number(resources.contextK) || 0));
  const inRunMapNow = Boolean(!isBoss && run.active && run.phase === 'map' && view.status === 'playing');
  if (ui.phaseTray) {
    ui.phaseTray.hidden = Boolean(isFocusedTablePolicy && !isBoss && !inRunMapNow);
  }
  if (ui.phaseTreeTrigger) {
    ui.phaseTreeTrigger.hidden = Boolean(!isFocusedTablePolicy || isBoss || inRunMapNow);
  }
  const zoneLevel = resources.zone.id === 'dumb' ? 'danger' : resources.zone.id === 'risk' ? 'warn' : 'ok';
  const healthLevel = safeHealth <= 35 ? 'danger' : safeHealth <= 60 ? 'warn' : 'ok';
  const hoursLevel = inRunMapNow ? 'ok' : (resources.hoursLeft <= 2 ? 'danger' : resources.hoursLeft <= 4 ? 'warn' : 'ok');
  const contextPct = Math.min(100, Math.round((safeContextK / 172) * 100));
  const zoneHudLabel = resources.zone.id === 'dumb' ? t('zoneHudDumb') : resources.zone.label;
  const zoneHudValue = resources.zone.id === 'smart'
    ? `${resources.tokensLabel} / ${safeSmartMax}k`
    : resources.zone.id === 'risk'
      ? `${resources.tokensLabel} / ${safeRiskMax}k`
      : `${resources.tokensLabel} > ${safeRiskMax}k`;
  const hoursDisplayVal = inRunMapNow ? t('hoursMapPlaceholder') : resources.hoursLabel;

  const urgent = hoursLevel === 'danger';
  const prop = hasDesk && isFocusedTablePolicy ? deskMiniature(S, friday, urgent) : null;
  const deskLabel = escapeHtml(t('deskOpen'));
  ui.stats.hidden = isBoss;
  ui.stats.innerHTML =
    (prop
      ? `<button type="button" class="desk-shortcut" aria-label="${deskLabel}" title="${deskLabel}" aria-haspopup="dialog" aria-controls="week-desk">${prop.svg}</button>`
      : '')
    + `<button type="button" class="measure measure-hours info-disclosure-btn" data-stat-id="hours" data-ga-level="${hoursLevel}" aria-expanded="false" aria-controls="card-info">`
    + (!hasDesk && isFocusedTablePolicy ? deskProp(friday, urgent) : '')
    + `<div class="measure-head"><span class="measure-name">${escapeHtml(t(modePolicy.projectHistory ? 'workBudget' : isFocusedTablePolicy ? 'meterHoursStage' : 'meterHours'))}</span><span class="measure-val">${escapeHtml(hoursDisplayVal)}</span></div>`
    + `</button>`
    + (showRepoHealth
      ? `<button type="button" class="measure info-disclosure-btn" data-stat-id="health" data-ga-level="${healthLevel}" aria-expanded="false" aria-controls="card-info">`
        + `<div class="measure-head"><span class="measure-name">${escapeHtml(t('meterRepoHealth'))}</span><span class="measure-val">${safeHealth}%</span></div>`
        + `<div class="measure-bar"><div class="measure-fill ${healthLevel === 'danger' ? 'danger' : healthLevel === 'warn' ? 'risk' : ''}" style="width:${safeHealth}%"></div></div>`
        + `</button>`
      : '');
  if (prop) {
    const shortcut = ui.stats.querySelector('.desk-shortcut');
    shortcut.onclick = () => showWeekDesk(shortcut, prop.item);
  }
  for (const statBtn of ui.stats.querySelectorAll('.measure[data-stat-id]')) {
    const statId = statBtn.dataset.statId;
    bindDisclosureTrigger(
      statBtn,
      () => (kernel.S ? buildStatDisclosurePayload(statId, getViewModel(kernel.S, currentLocale)) : null),
      { type: 'stat', id: statId },
    );
  }
  if (ui.botZonePill) {
    ui.botZonePill.dataset.gaLevel = zoneLevel;
  }

  // Round 11 P1 fix: Update BOTH smart zone tick label AND background segment widths for 85k/75k/65k!
  const smartPct = Math.round((safeSmartMax / 172) * 10000) / 100;
  const riskPct = Math.round(((safeRiskMax - safeSmartMax) / 172) * 10000) / 100;
  const dumbPct = Math.max(5, Math.round((100 - smartPct - riskPct) * 100) / 100);
  if (ui.zoneSegSmart) ui.zoneSegSmart.style.width = `${smartPct}%`;
  if (ui.zoneSegRisk) ui.zoneSegRisk.style.width = `${riskPct}%`;
  if (ui.zoneSegDumb) ui.zoneSegDumb.style.width = `${dumbPct}%`;
  if (ui.tickSmart) {
    ui.tickSmart.textContent = `${safeSmartMax}k`;
    ui.tickSmart.title = t('tickSmartTitle', { k: safeSmartMax });
    ui.tickSmart.style.left = `${smartPct}%`;
  }
  if (ui.stackThresh) {
    ui.stackThresh.textContent = !isFocusedTablePolicy
      ? `· ${t('stackThreshLabel', { k: safeSmartMax })}`
      : resources.zone.id === 'smart'
        ? t('stackRoom', { k: safeSmartMax - safeContextK })
        : resources.zone.id === 'risk'
          ? t('stackRiskRoom', { k: safeRiskMax - safeContextK })
          : t('stackOverflow');
  }
  const smartRatio = (safeSmartMax / 172).toFixed(4);
  if (ui.flaskWrap) {
    ui.flaskWrap.style.setProperty('--smart-ratio', smartRatio);
  }
  if (ui.flaskMarkSmartK) {
    ui.flaskMarkSmartK.textContent = `${safeSmartMax}k`;
  }

  // Mobile sticky compact stats bar (Round 11 P1 fix: position: fixed!)
  if (ui.mobileStickyBar) {
    const showSticky = !isBoss && !inRunMapNow && window.innerWidth <= 780;
    ui.mobileStickyBar.hidden = !showSticky;
    ui.stage.classList.toggle('has-mobile-sticky', showSticky);
    if (showSticky) {
      ui.mobileStickyBar.dataset.zone = resources.zone.id;
      const rankChip = view.rank
        ? `<button type="button" class="msb-pill msb-rank info-disclosure-btn" aria-expanded="false" aria-controls="card-info">★ ${escapeHtml(view.rank.rank)}</button>`
        : '';
      ui.mobileStickyBar.innerHTML =
        `<button type="button" class="msb-pill msb-zone info-disclosure-btn" data-stat-id="zone" aria-expanded="false" aria-controls="card-info">${escapeHtml(resources.tokensLabel)}/${safeSmartMax}k</button>`
        + (showRepoHealth
          ? `<button type="button" class="msb-pill msb-hp info-disclosure-btn" data-stat-id="health" data-level="${healthLevel}" aria-expanded="false" aria-controls="card-info">♥ ${safeHealth}%</button>`
          : '')
        + `<button type="button" class="msb-pill msb-hrs info-disclosure-btn" data-stat-id="hours" data-level="${hoursLevel}" aria-expanded="false" aria-controls="card-info">⏱ ${escapeHtml(resources.hoursLabel)}</button>`
        + rankChip;
      for (const msbStat of ui.mobileStickyBar.querySelectorAll('.msb-pill[data-stat-id]')) {
        const statId = msbStat.dataset.statId;
        bindDisclosureTrigger(
          msbStat,
          () => (kernel.S ? buildStatDisclosurePayload(statId, getViewModel(kernel.S, currentLocale)) : null),
          { type: 'stat', id: statId },
        );
      }
      const msbRank = ui.mobileStickyBar.querySelector('.msb-rank');
      if (msbRank) {
        bindDisclosureTrigger(
          msbRank,
          () => (kernel.S ? buildRankDisclosurePayload(getViewModel(kernel.S, currentLocale)) : null),
          { type: 'mobile-rank' },
        );
      }
    }
  }

  // 2. Portrait Mission Callout (#mission-callout)
  ui.missionBox.classList.toggle('retro-mode', mission.retroWindow);
  // F12 fix: Keep Rank & Caprice pills synced in BOTH normal stage and /retro window!
  if (ui.missionScalePill) {
    const showScale = !inRunMapNow && !mission.retroWindow;
    ui.missionScalePill.hidden = !showScale;
    if (showScale) {
      setDisclosurePillText(ui.missionScalePill, mission.taskCode || (view.project && mission.scenarioId === 'pay-checkout-setup' && !mission.ticketsTotal ? t('payIdea') : mission.offRepo
        ? t('core_scale_off_repo')
        : (mission.bugOnly
          ? t('core_scale_bug')
          : (mission.multiTicket ? t('core_scale_multi', { n: mission.ticketsTotal || 2 }) : t('core_scale_single')))));
    }
  }
  if (ui.missionBriefBtn) {
    const showBriefBtn = Boolean(modePolicy.projectHistory && !inRunMapNow && !isBoss);
    ui.missionBriefBtn.hidden = !showBriefBtn;
    if (showBriefBtn) {
      setDisclosurePillText(ui.missionBriefBtn, t('missionBriefBtn'));
      ui.missionBriefBtn.setAttribute('aria-label', t('missionBriefBtnAria'));
    }
  }
  if (ui.missionSceneBtn) {
    const showSceneBtn = Boolean(modePolicy.projectHistory && !inRunMapNow && !isBoss && view.project?.openerScene);
    ui.missionSceneBtn.hidden = !showSceneBtn;
    if (showSceneBtn) {
      setDisclosurePillText(ui.missionSceneBtn, t('missionSceneBtn'));
      ui.missionSceneBtn.setAttribute('aria-label', t('missionSceneBtnAria'));
      ui.missionSceneBtn.title = t('missionSceneBtnAria');
    }
  }
  if (ui.missionCheckShiftPill) {
    const showCheckShift = Boolean(mission.checkShift && !inRunMapNow && !mission.retroWindow);
    ui.missionCheckShiftPill.hidden = !showCheckShift;
    if (showCheckShift) {
      setDisclosurePillText(ui.missionCheckShiftPill, t('checkShiftBadge'));
    }
  }
  if (ui.missionPersonaPill) {
    const showPersona = Boolean(run.active && !inRunMapNow && view.persona && view.persona.name);
    ui.missionPersonaPill.hidden = !showPersona;
    if (showPersona) {
      setDisclosurePillText(ui.missionPersonaPill, `👤 ${view.persona.name}`);
    }
  }
  if (ui.missionRankPill) {
    ui.missionRankPill.hidden = !view.rank || inRunMapNow;
    if (view.rank) {
      ui.missionRankPill.dataset.rank = view.rank.rank;
      setDisclosurePillText(ui.missionRankPill, t('core_rank_pill', { rank: view.rank.rank, score: Math.round(Number(view.rank.score) || 0) }));
    }
  }
  if (ui.missionCapricePill) {
    const cap = mission.caprice;
    ui.missionCapricePill.hidden = !cap || inRunMapNow;
    if (cap) {
      ui.missionCapricePill.classList.toggle('is-done', Boolean(mission.capriceDone));
      setDisclosurePillText(ui.missionCapricePill, `${mission.capriceDone ? '✓' : '★'} ${t('capricePillPrefix', { title: cap.title })}`);
      ui.missionCapricePill.removeAttribute('title');
    }
  }
  if (ui.missionNoisySpecPill) {
    const showNoisy = Boolean(mission.noisySpec && !inRunMapNow && !mission.retroWindow);
    ui.missionNoisySpecPill.hidden = !showNoisy;
    if (showNoisy) {
      setDisclosurePillText(ui.missionNoisySpecPill, `⚠ ${t('noisySpecPill')}`);
    }
  }
  const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
  if (mission.retroWindow) {
    renderPortraitInto(ui.missionPortrait, 'lena', 'happy');
    ui.missionDay.textContent = isDaily
      ? t('core_mission_day_daily', { n: daily.dayNumber, cur: dailyStageNum, total: daily.totalStages })
      : run.active
        ? (run.isOvertime ? t('core_mission_day_overtime', { n: run.day }) : t('core_mission_day_run', { n: run.day }))
        : t('core_mission_day_campaign', { act: campaign.act, day: campaign.day });
    ui.missionDomain.textContent = mission.domainLabel;
    ui.missionSpeaker.textContent = t('speaker_lena');
    ui.missionTitle.textContent = mission.retroCleared
      ? t('retroLogHandHeading')
      : t('retroHandHeading');
    const retroOfferCount = (mission.retroChoices || []).length;
    if (isCampaignRetro) {
      const reasonLine = mission.retroReason || '';
      const modeLine = mission.retroCleared
        ? t('retroWindowTextCleared')
        : '';
      ui.missionText.textContent = [reasonLine, modeLine].filter(Boolean).join(' ');
    } else {
      ui.missionText.textContent = mission.retroCleared
        ? t('retroWindowTextCleared')
        : (retroOfferCount === 1 ? t('retroWindowTextLiveSingle') : t('retroWindowTextLive', { n: retroOfferCount || 2 }));
    }
    if (ui.retroHeaderActions && ui.retroDebriefBtn) {
      const debCount = Number((view.debrief && view.debrief.count) || (view.debrief && view.debrief.entries ? view.debrief.entries.length : 0));
      const showRetroDebrief = Boolean(isCampaignRetro && debCount > 0);
      ui.retroHeaderActions.hidden = !showRetroDebrief;
      if (showRetroDebrief) {
        ui.retroDebriefBtn.textContent = t('retroDebriefBtn', { n: debCount });
      }
    }
    ui.dailyModBanner.hidden = true;
    ui.dailyModBanner.innerHTML = '';
    ui.midEventBanner.hidden = true;
    ui.midEventBanner.innerHTML = '';
    ui.missionSymptoms.hidden = true;
    ui.missionSymptoms.innerHTML = '';
  } else {
    if (ui.retroHeaderActions) ui.retroHeaderActions.hidden = true;
    const rawIntro = mission.intro || { speaker: 'lena', emotion: 'pitch', text: '' };
    const intro = normalizeLegacyScenarioIntro(rawIntro, mission.scenarioId || (S.mission && S.mission.scenarioId));
    const overload = feedback.notice === 'tacticalTornado' && !feedback.rolledBack;
    const urgent = resources.hoursLeft <= 2;
    let expression = intro.emotion;
    if (intro.speaker === 'denis') {
      if (overload) expression = 'panic';
      else if (urgent && expression !== 'panic') expression = 'rush';
    }
    if (intro.speaker === 'lena' && (overload || urgent)) expression = 'urgent';
    renderPortraitInto(ui.missionPortrait, intro.speaker, expression);
    ui.missionDay.textContent = isDaily
      ? t('core_mission_day_daily', { n: daily.dayNumber, cur: dailyStageNum, total: daily.totalStages })
      : run.active
        ? (run.isOvertime ? t('core_mission_day_overtime', { n: run.day }) : t('core_mission_day_run', { n: run.day }))
        : t('core_mission_day_campaign', { act: campaign.act, day: campaign.day });
    setTextIfChanged(ui.missionDomain, mission.domainLabel);
    setTextIfChanged(ui.missionSpeaker, t(`speaker_${intro.speaker}`));
    setTextIfChanged(ui.missionTitle, mission.title);
    const external = view.assignments?.find(job => job.sourceId);
    const read = external ? t('projectRead',{source:external.label,k:external.tokensK}) + ' · ' : '';
    const opening = view.project && mission.scenarioId === 'pay-checkout-setup' && !S.mission.grilled && !S.shelf.docsAgents;
    $('#bot-opening').hidden=!opening;
    const inbox = view.project && mission.scenarioId === 'wh-storm-triage';
    setTextIfChanged(ui.missionText, inbox ? t(S.mission.triaged ? 'inboxResult' : 'inboxBrief') : read + (view.project && mission.scenarioId === 'wh-flaky-bug' ? t('raceBrief') : intro.text));

    if (isDaily && daily.modifier) {
      refreshDailyStreakForToday();
      ui.dailyModBanner.hidden = false;
      const stripHtml = daily.moveStrip
        ? `<span class="daily-strip-pill" title="${escapeHtml(t('dailyStripTitle'))}">${escapeHtml(t('dailyStripLabel', { strip: daily.moveStrip }))}</span>`
        : '';
      const streakHtml = dailyHistory.streak > 0
        ? `<span class="daily-streak-pill">${escapeHtml(t('dailyStreakLabel', { days: formatUnit(currentLocale, 'day', dailyHistory.streak) }))}</span>`
        : '';
      const culpritHtml = daily.modifier.culprit
        ? `<span class="daily-culprit">${escapeHtml(daily.modifier.culprit)}</span>`
        : '';
      setHtmlIfChanged(
        ui.dailyModBanner,
        `<span class="daily-mod-tag">🔥 ${escapeHtml(daily.modifier.title)}</span>`
        + `<span>${escapeHtml(daily.modifier.desc)}</span>`
        + culpritHtml + stripHtml + streakHtml,
      );
    } else {
      ui.dailyModBanner.hidden = true;
      setHtmlIfChanged(ui.dailyModBanner, '');
    }

    // Mid-stage event banner (oauth_wall / jargon_burst)
    if (mission.activeMidEvent && !mission.pendingReviewChoice && !(run.active && run.phase === 'map')) {
      const ev = mission.activeMidEvent;
      const midSig = `${currentLocale}|${ev.id || ''}|${ev.title}|${ev.text}|${ev.speaker}|${ev.emotion}`;
      ui.midEventBanner.hidden = false;
      if (ui.midEventBanner.dataset.sig !== midSig) {
        ui.midEventBanner.dataset.sig = midSig;
        ui.midEventBanner.innerHTML =
          `<div class="mid-event-portrait"></div>`
          + `<div class="mid-event-body"><span class="mid-event-title">⚡ ${escapeHtml(ev.title)}</span> <span>${escapeHtml(ev.text)}</span></div>`;
        renderPortraitInto(ui.midEventBanner.querySelector('.mid-event-portrait'), ev.speaker, ev.emotion);
      }
    } else {
      ui.midEventBanner.hidden = true;
      delete ui.midEventBanner.dataset.sig;
      setHtmlIfChanged(ui.midEventBanner, '');
    }

    // Symptom badges are filtered by rules.js getVisibleSymptoms (Act 1 active, Act 2 calm new-stage symptom only in ship_week_v2, none on replays/Act 3)
    if (mission.activeSymptoms.length > 0) {
      ui.missionSymptoms.hidden = false;
      setHtmlIfChanged(
        ui.missionSymptoms,
        mission.activeSymptoms
          .map((sym) => (sym.calm
            ? `<span class="symptom-tag is-calm" data-symptom-id="${escapeHtml(sym.id)}">ⓘ ${escapeHtml(sym.label)}</span>`
            : `<span class="symptom-tag" data-symptom-id="${escapeHtml(sym.id)}">⚠ ${escapeHtml(sym.label)}</span>`))
          .join(''),
      );
    } else {
      ui.missionSymptoms.hidden = true;
      setHtmlIfChanged(ui.missionSymptoms, '');
    }
  }

  // Tutorial & Weekly Trail notes
  const notes = [];
  if (mission.tutorial && !mission.retroWindow && mission.tutorialShieldUsed && !feedback.rolledBack) {
    notes.push(`<span class="note-pill trail-warn">${escapeHtml(t(showRepoHealth ? 'tutorialShieldUsedNote' : 'tutorialShieldUsedNoteV2'))}</span>`);
  }
  const hasAct2NoBadgesJit = !isBoss && !inRunMapNow && view.status === 'playing' && activeJitCues.includes('act2_no_badges');
  if (!campaign.showSymptomBadges && !mission.retroWindow && !inRunMapNow && !hasAct2NoBadgesJit) {
    notes.push(`<span class="note-pill">${escapeHtml(t('noBadgesHint'))}</span>`);
  }
  for (const tr of (mission.trailEffects || [])) {
    notes.push(`<span class="note-pill trail-warn">⚡ ${escapeHtml(tr.label)}</span>`);
  }
  if (!mission.retroWindow) {
    for (const comp of (mission.complications || [])) {
      if (comp && comp.label) {
        notes.push(`<span class="note-pill comp-warn" data-complication-id="${escapeHtml(comp.id || '')}">⚡ ${escapeHtml(comp.label)}</span>`);
      }
    }
  }
  if (notes.length > 0) {
    ui.missionNotes.hidden = false;
    setHtmlIfChanged(ui.missionNotes, notes.join(''));
  } else {
    ui.missionNotes.hidden = true;
    setHtmlIfChanged(ui.missionNotes, '');
  }

  // One-time non-blocking JIT event cues (strictly R14-safe, re-resolved on live RU <-> EN switch)
  if (ui.jitCueBanner) {
    const showJit = !isBoss && !inRunMapNow && view.status === 'playing' && activeJitCues.length > 0;
    const smartMax = view.resources.smartMax || 100;
    const jitSig = showJit ? `${hasRankAndScore}|${currentLocale}|${smartMax}|${activeJitCues.join(',')}` : '';
    ui.jitCueBanner.hidden = !showJit;
    if (ui.jitCueBanner.dataset.sig !== jitSig) {
      ui.jitCueBanner.dataset.sig = jitSig;
      ui.jitCueBanner.innerHTML = '';
      if (showJit) {
        const jitParams = { smartMax };
        for (const cueId of activeJitCues) {
          const item = document.createElement('div');
          item.className = `jit-cue-item${cueId === 'first_retro' ? ' is-retro-intro' : ''}`;
          item.dataset.jitCue = cueId;
          item.innerHTML =
            `<span class="jit-cue-tag">💡 ${escapeHtml(t(`jit_${cueId}_tag`, jitParams))}</span>`
            + `<span class="jit-cue-text">${escapeHtml(t(modePolicy.projectHistory && cueId === 'first_clear_prompt' ? 'workNight' : !hasRankAndScore && cueId === 'first_risk_zone' ? 'riskCampaign' : `jit_${cueId}`, jitParams))}</span>`;
          const closeBtn = document.createElement('button');
          closeBtn.type = 'button';
          closeBtn.className = 'jit-cue-close';
          closeBtn.textContent = '×';
          closeBtn.setAttribute('aria-label', t('jitCueDismissAria'));
          closeBtn.addEventListener('click', () => {
            activeJitCues = activeJitCues.filter((id) => id !== cueId);
            syncDOM();
          });
          item.appendChild(closeBtn);
          ui.jitCueBanner.appendChild(item);
        }
      }
    }
  }

  // 3. Feedback / Consequences Strip (#news) — single feedback source across desktop & mobile
  ui.news.toggleAttribute('data-story-line', !hintData && isFocusedTablePolicy && (
    feedback.notice === 'stageTransitionClean' || feedback.notice === 'bugFixedRetro'
    || (mission.tutorial && feedback.notice === 'grillDocsDone')
  ));
  if (hintData) {
    ui.news.classList.remove('is-stage-summary');
    ui.news.removeAttribute('data-ga-confirmed');
    ui.news.dataset.tone = 'hint';
    ui.news.dataset.rolledBack = 'false';
    renderPortraitInto(ui.newsPortrait, hintData.speaker, hintData.emotion);
    const hintStamp = hintData.deadline ? t('deadlineBark') : isBoss
      ? t('bossHintStamp')
      : hintData.checkShiftBlocked
        ? t('mattHintCheckShiftStamp')
        : hintData.level === 1
          ? t('mattHintL1Stamp')
          : t(hasRankAndScore ? 'mattHintL2Stamp' : 'mattHintL2Campaign');
    ui.newsStamp.textContent = hintStamp;
    ui.newsBark.textContent = hintData.deadline ? '' : hintData.bark;
    ui.newsConsequence.textContent = hintData.text;
    renderCascadeChips(ui.newsCascade, []);
  } else if (activeMattPokeIndex !== null && !isBoss) {
    renderMattPokeIntoNews(activeMattPokeIndex);
  } else {
    const transitioned = S.project && feedback.notice === 'stageTransitionClean';
    const isIntroDuplicate = !mission.retroWindow && (
      transitioned ||
      feedback.notice === 'opening'
      || feedback.notice === 'levelJumped'
      || (mission.intro && feedback.consequence && feedback.consequence === mission.intro.text)
    );
    if (isIntroDuplicate) {
      ui.news.removeAttribute('data-ga-confirmed');
      ui.news.dataset.tone = 'neutral';
      ui.news.dataset.rolledBack = 'false';
      renderPortraitInto(ui.newsPortrait, 'matt', 'calm');
      if (modePolicy.projectHistory && mission.stageSummary && !isDaily && !run.active) {
        ui.news.classList.add('is-stage-summary');
        ui.newsStamp.textContent = transitioned
          ? t('stageStampShort', { n: campaign.stageNum })
          : (mission.tutorial && isFocusedTablePolicy)
            ? t('firstMoveStamp')
            : ((shift && shift.id === 'night') ? t('shiftGuideNight') : t('shiftGuideDay'));
        ui.newsBark.textContent = t('stageSummaryKicker');
        setHtmlIfChanged(
          ui.newsConsequence,
          `<span class="news-summary-row is-situation"><strong class="news-summary-label">${escapeHtml(t('stageSummarySituationLabel'))}</strong> ${escapeHtml(mission.stageSummary.situation)}</span>`
          + `<br class="news-summary-break">`
          + `<span class="news-summary-row is-goal"><strong class="news-summary-label">${escapeHtml(t('stageSummaryGoalLabel'))}</strong> ${escapeHtml(mission.stageSummary.goal)}</span>`,
        );
      } else {
        ui.news.classList.remove('is-stage-summary');
        if (transitioned) {
          const inbox=mission.scenarioId==='wh-storm-triage';
          ui.newsStamp.textContent = t('stageStampShort',{n:campaign.stageNum});
          ui.newsBark.textContent = t(inbox?'inboxMail':'stageStartBark');
          ui.newsConsequence.textContent = inbox?t('inboxOpener'):'';
        } else if (isDaily) {
          ui.newsStamp.textContent = t('dailyBadge', { n: daily.dayNumber });
          ui.newsBark.textContent = t('notice_daily_start_bark');
          ui.newsConsequence.textContent = t('notice_daily_start_consequence', {
            cur: dailyStageNum,
            total: daily.totalStages,
            mod: daily.modifier ? daily.modifier.title : '',
          });
        } else if (run.active) {
          ui.newsStamp.textContent = run.isOvertime
            ? t('runBadgeOvertime', { n: run.day })
            : t('runBadgeDay', { n: run.day });
          if (run.phase === 'map') {
            ui.newsBark.textContent = t('notice_run_map_bark');
            ui.newsConsequence.textContent = t('notice_run_map_consequence');
          } else {
            ui.newsBark.textContent = t('stageStartBark');
            ui.newsConsequence.textContent = run.isOvertime
              ? t('notice_run_overtime_start', { day: run.day })
              : t('notice_run_day_start', { day: run.day });
          }
        } else if (mission.tutorial && isFocusedTablePolicy) {
          ui.newsStamp.textContent = t('firstMoveStamp');
          ui.newsBark.textContent = t('firstMoveBark');
          ui.newsConsequence.textContent = t('firstMoveGoal');
        } else {
          ui.newsStamp.textContent = (shift && shift.id === 'night') ? t('shiftGuideNight') : t('shiftGuideDay');
          ui.newsBark.textContent = t('stageStartBark');
          ui.newsConsequence.textContent = t('stageStartConsequence', { n: campaign.stageNum });
        }
      }
      renderCascadeChips(ui.newsCascade, []);
    } else {
      ui.news.classList.remove('is-stage-summary');
      const bark = feedback.bark || { speaker: 'matt', emotion: feedback.notice === 'retroUpgraded' ? 'approve' : 'calm', text: '' };
      const isShield = Boolean(feedback.rolledBack);
      const tone = computeFeedbackTone(feedback);
      const mattEmotion = bark.speaker === 'matt'
        ? bark.emotion
        : (tone === 'danger' ? 'skeptic' : tone === 'success' ? 'approve' : 'explain');
      ui.news.dataset.tone = tone;
      ui.news.dataset.rolledBack = isShield ? 'true' : 'false';
      if (S.lastAction) ui.news.setAttribute('data-ga-confirmed', `${S.stepSeq ?? S.turn}:${S.lastAction}`);
      else ui.news.removeAttribute('data-ga-confirmed');
      renderPortraitInto(ui.newsPortrait, 'matt', mattEmotion);
      const resolvedStamp = feedback.stamp || (isDaily ? t('dailyBadge', { n: daily.dayNumber }) : run.active ? t('runBadgeDay', { n: run.day }) : t('stageStampShort', { n: campaign.stageNum }));
      const resolvedConseq = feedback.consequence || '';
      const speakerKey = bark.speaker ? `speaker_${bark.speaker}` : '';
      const speakerLabel = speakerKey && dict[speakerKey] ? t(speakerKey) : '';
      const resolvedBarkText = (bark.text && bark.speaker && bark.speaker !== 'matt' && speakerLabel)
        ? t('newsAttributedQuote', { speaker: speakerLabel, text: bark.text })
        : (bark.text || '');
      ui.newsStamp.textContent = resolvedStamp;
      ui.newsBark.textContent = resolvedBarkText;
      ui.newsConsequence.textContent = resolvedConseq;
      renderCascadeChips(ui.newsCascade, feedback.cascade);
    }
  }

  const proof = $('#diagnosis-proof');
  const diagnosis = mission.retroWindow && view.project?.materials.findLast(item=>item.name==='diagnosis' && item.task===mission.scenarioId);
  proof.hidden = !diagnosis;
  if (diagnosis) {
    proof.replaceChildren();
    const race = diagnosis.task === 'wh-flaky-bug';
    if (race) {
      proof.append('E42 ∥ E42');
      for (const [cls,mark,key] of [['failed','× ','traceTwo'],['passed','→ ✓ ','traceOne']]) {
        const badge = document.createElement('span');
        badge.className = cls;
        badge.textContent = mark+t(key);
        proof.append(badge);
      }
      if (S.lastAction==='diagnose' && !hintData) {
        ui.newsBark.textContent = t('speaker_denis')+' — '+t('raceDenis')+' '+t('speaker_bot')+' — '+t('raceTwice');
        ui.newsConsequence.textContent = t('traceCause');
      }
    } else proof.append('✓ regression.test');
    proof.append(' ⓘ');
    proof.title = t('raceTrace');
    proof.setAttribute('aria-label',t('raceTrace')+' · '+proof.innerText);
    proof.onclick = () => {
      setJournalChrome('proof', proof);
      $('#project-title').textContent = t('raceTrace');
      const box = $('#project-body');
      box.replaceChildren();
      diagnosisTrace(box,view.project,diagnosis,t);
      journal.showModal();
      journal.scrollTop=0;
    };
  }

  // 3a. Compact on-demand R18 debrief button inside transition strip after a non-/retro stage with mistakes/bounces/Tornado/L2
  if (ui.transitionDebriefBtn) {
    const lastDeb = view.lastStageDebrief;
    const curStageMoves = (view.debrief && Array.isArray(view.debrief.entries)) ? view.debrief.entries.length : 0;
    const showTransitionDebrief = Boolean(
      isCampaignRetro
      && !mission.retroWindow
      && !isBoss
      && !inRunMapNow
      && view.status === 'playing'
      && curStageMoves === 0
      && lastDeb
      && lastDeb.withoutRetro
      && lastDeb.hadEvents
      && lastDeb.count > 0,
    );
    ui.transitionDebriefBtn.hidden = !showTransitionDebrief;
    if (showTransitionDebrief) {
      ui.transitionDebriefBtn.textContent = t('retroDebriefBtn', { n: lastDeb.count });
    }
  }

  // 3b. Compact collapsible history of the last 3–5 moves of the current stage
  if (ui.moveHistoryDetails && ui.moveHistorySummary && ui.moveHistoryList) {
    const stageEntries = (view.debrief && Array.isArray(view.debrief.entries)) ? view.debrief.entries : [];
    const isRunMapNow = Boolean(run && run.active && run.phase === 'map');
    const isBossNow = Boolean(boss && boss.active);
    const showHistory = !isRunMapNow && !isBossNow && stageEntries.length > 0;
    ui.moveHistoryDetails.hidden = !showHistory;
    if (!showHistory) {
      ui.moveHistoryDetails.open = false;
      ui.moveHistoryList.innerHTML = '';
    } else {
      const recent = stageEntries.slice(-5);
      ui.moveHistorySummary.textContent = t('moveHistorySummary', { n: recent.length });
      ui.moveHistoryList.innerHTML = recent.map((entry) => {
        const mark = entry.ok ? '✓' : '✗';
        const cls = entry.ok ? 'mh-ok' : 'mh-bad';
        const conseq = entry.consequence ? ` — <span class="mh-conseq">${escapeHtml(entry.consequence)}</span>` : '';
        return `<li class="${cls}"><span class="mh-mark">${mark}</span><span class="mh-body"><span class="mh-cmd">${escapeHtml(entry.actionCmd || entry.action)}</span>${conseq}</span></li>`;
      }).join('');
    }
  }

  // 4. Context Stack (#stack-space)
  renderPortraitInto(ui.botPortrait, 'bot', bot.emotion);
  ui.botZonePill.textContent = resources.zone.label;
  ui.stackTokens.textContent = isFocusedTablePolicy && !isMobileM2Viewport()
    ? zoneHudValue : resources.tokensLabel;
  ui.stackZoneFill.style.width = `${contextPct}%`;

  ui.stackBlocks.innerHTML = '';
  if (ui.flaskMiniBars) ui.flaskMiniBars.innerHTML = '';
  if (ui.flaskWrap) {
    ui.flaskWrap.removeAttribute('role');
    ui.flaskWrap.removeAttribute('tabindex');
    ui.flaskWrap.removeAttribute('aria-label');
  }
  if (ui.mobileFlaskOpener) {
    const mobileFlaskActive = isMobileM2Viewport();
    ui.mobileFlaskOpener.hidden = !mobileFlaskActive;
    ui.mobileFlaskOpener.setAttribute('aria-label', t('mobileFlaskOpenAria'));
    ui.mobileFlaskOpener.setAttribute('aria-expanded', String(activeMobileSheet === 'stack'));
  }
  if (ui.mobileStackSheetTitle && activeMobileSheet === 'stack') {
    ui.mobileStackSheetTitle.textContent = `${t('stackTitle')} (${resources.tokensLabel})`;
  }
  const isStackEmpty = !stack.length;
  ui.stackBlocks.classList.toggle('is-empty', isStackEmpty);
  if (ui.stackBlocksSheetWrap) ui.stackBlocksSheetWrap.classList.toggle('is-empty', isStackEmpty);
  if (isStackEmpty) {
    ui.stackBlocks.innerHTML = `<div class="stack-empty">${escapeHtml(t('stackEmpty'))}</div>`;
  } else {
    for (const blk of stack) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stack-block info-disclosure-btn';
      btn.dataset.blockId = blk.id;
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', 'card-info');
      const isDebtBlock = blk.kind === 'debt' || /debt|bomb/i.test(blk.msgKey || '');
      let segKindCls = '';
      if (blk.compacted) { btn.classList.add('is-compacted'); segKindCls = 'is-compacted'; }
      else if (blk.kind === 'tornado') { btn.classList.add('is-tornado'); segKindCls = 'is-tornado'; }
      else if (isDebtBlock) { btn.classList.add('is-debt'); segKindCls = 'is-debt'; }
      else if (blk.clarified) {
        btn.classList.add('is-clarified');
        if (S.lastAction === 'wait-what') btn.classList.add('is-clarify-flash');
        segKindCls = 'is-clarified';
      }
      else if (blk.jargon) { btn.classList.add('is-jargon'); segKindCls = 'is-jargon'; }
      else if (blk.noise) { btn.classList.add('is-noise'); segKindCls = 'is-noise'; }

      const blkTokens = Number(blk.tokensK) || 8;
      const blkPct = Math.max(10, Math.min(78, (blkTokens / 172) * 100));
      btn.dataset.tokensK = String(blkTokens);
      btn.style.setProperty('--blk-pct', `${blkPct.toFixed(2)}%`);
      btn.style.setProperty('--blk-k', String(blkTokens));

      if (ui.flaskMiniBars) {
        const seg = document.createElement('div');
        seg.className = `flask-mini-seg${segKindCls ? ` ${segKindCls}` : ''}`;
        seg.style.setProperty('--blk-pct', `${Math.max(5, Math.min(78, ((Number(blk.tokensK) || 8) / 172) * 100)).toFixed(2)}%`);
        ui.flaskMiniBars.appendChild(seg);
      }

      const tags = [];
      if (blk.compacted) tags.push(`<span class="block-tag tag-compacted">${escapeHtml(t('stackTagCompacted'))}</span>`);
      if (blk.kind === 'tornado') tags.push(`<span class="block-tag tag-tornado">${escapeHtml(t('stackTagTornado'))}</span>`);
      if (blk.jargon && !blk.clarified) tags.push(`<span class="block-tag tag-jargon">${escapeHtml(t('stackTagJargon'))}</span>`);
      if (blk.clarified) tags.push(`<span class="block-tag tag-clarified">${escapeHtml(t('stackTagClarified'))}</span>`);
      if (blk.noise && !blk.jargon && blk.kind !== 'tornado' && !blk.compacted) {
        tags.push(`<span class="block-tag tag-noise">${escapeHtml(t('stackTagNoise'))}</span>`);
      }

      btn.innerHTML =
        `<div class="block-left"><span class="block-label">${escapeHtml(blk.label)}</span>${tags.join('')}</div>`
        + `<span class="block-right"><span class="block-k">${escapeHtml(formatTokens(blk.tokensK))}</span><span class="block-cue" aria-hidden="true">ⓘ</span></span>`;
      bindDisclosureTrigger(
        btn,
        () => {
          if (!kernel.S) return null;
          const liveBlk = (getViewModel(kernel.S, currentLocale).stack || []).find((b) => b.id === blk.id);
          return liveBlk ? buildStackBlockDisclosurePayload(liveBlk) : null;
        },
        { type: 'stack-block', id: blk.id },
      );
      ui.stackBlocks.appendChild(btn);
    }
  }
  const clearForecast = isFocusedTablePolicy && !mission.retroWindow && S.contextK > 0 && view.actions.all.some(a=>a.id === 'clear')
    ? buildActionForecast('clear') : null;
  ui.stackClearPreview.hidden = !clearForecast?.lossWarning;
  if (!ui.stackClearPreview.hidden) {
    ui.stackClearTitle.textContent = `/clear · ${clearForecast.text}`;
    ui.stackClearDetail.textContent = clearForecast.lossWarning;
    renderClearSummary(ui.stackClearPreview, ui.stackClearTitle, ui.stackClearDetail, clearForecast.clearSummary);
  }
  syncFlaskProportions();

  // 5. Repo Shelf (#shelf-space) — stage prep progress + dynamic debtTaxK (+6k or +3k with deep_modules!)
  const trackerTicket = shelf.find(item=>item.scope==='tracker');
  $('#shelf-heading').textContent = t(trackerTicket ? 'shelfWithTracker' : 'shelfTitle');
  const prep = mission.prepProgress || { done: 0, total: 0 };
  if (ui.shelfPrepBadge) {
    if (!mission.retroWindow && mission.stage10Milestones && mission.stage10Milestones.badgeLabel) {
      const allDone = mission.stage10Milestones.steps.every((st) => st.done);
      ui.shelfPrepBadge.hidden = false;
      ui.shelfPrepBadge.classList.toggle('is-done', allDone);
      setDisclosurePillText(ui.shelfPrepBadge, mission.stage10Milestones.badgeLabel);
    } else if (!mission.retroWindow && mission.stageGoals && mission.stageGoals.badgeLabel) {
      const goalsDone = mission.stageGoals.done >= mission.stageGoals.total;
      ui.shelfPrepBadge.hidden = false;
      ui.shelfPrepBadge.classList.toggle('is-done', goalsDone);
      setDisclosurePillText(ui.shelfPrepBadge, goalsDone
        ? `✓ ${mission.stageGoals.badgeLabel}`
        : mission.stageGoals.badgeLabel);
    } else if (!mission.retroWindow && prep.total > 0) {
      const prepDone = prep.done >= prep.total;
      ui.shelfPrepBadge.hidden = false;
      ui.shelfPrepBadge.classList.toggle('is-done', prepDone);
      setDisclosurePillText(ui.shelfPrepBadge, prepDone
        ? `✓ ${t('shelfPrepDone', { total: prep.total })}`
        : t('shelfPrepBadge', { done: prep.done, total: prep.total }));
    } else {
      ui.shelfPrepBadge.hidden = true;
    }
  }

  const debtCleared = Boolean(S.shelf && S.shelf.archDebtCleared);
  const activeMud = Boolean(S.mission && S.mission.mudDebt && !S.mission.archRefactored);
  const trailDebt = Boolean(view.trail && view.trail.unresolvedDebt > 0 && !debtCleared);
  const taxK = resources.debtTaxK || 6;

  if ((mission.billing || mission.reusesIsolation) && trailDebt) {
    ui.shelfDebtBadge.hidden = false;
    setDisclosurePillText(ui.shelfDebtBadge,t('billDebt'));
  } else if (activeMud) {
    ui.shelfDebtBadge.hidden = false;
    ui.shelfDebtBadge.classList.toggle('clean', false);
    setDisclosurePillText(ui.shelfDebtBadge, t('shelfDebtBadge', { k: taxK }));
  } else if (trailDebt) {
    ui.shelfDebtBadge.hidden = false;
    ui.shelfDebtBadge.classList.toggle('clean', false);
    setDisclosurePillText(ui.shelfDebtBadge, t('shelfTrailDebtBadge', { k: taxK }));
  } else if (debtCleared) {
    ui.shelfDebtBadge.hidden = false;
    ui.shelfDebtBadge.classList.toggle('clean', true);
    setDisclosurePillText(ui.shelfDebtBadge, `✓ ${t('shelfDebtCleared')}`);
  } else {
    ui.shelfDebtBadge.hidden = true;
  }

  if (ui.shelfTrack) {
    const isMilestonesTrack = Boolean(mission.stage10Milestones && Array.isArray(mission.stage10Milestones.steps));
    const isStageGoalsTrack = Boolean(!isMilestonesTrack && mission.stageGoals && Array.isArray(mission.stageGoals.steps));
    const track = isMilestonesTrack
      ? mission.stage10Milestones
      : (isStageGoalsTrack ? mission.stageGoals : mission.shelfTrack);
    const prepTrack = Boolean(track && !isMilestonesTrack && !isStageGoalsTrack && isFocusedTablePolicy);
    ui.shelfTrack.classList.toggle('is-prep-track', prepTrack);
    ui.shelfTrack.classList.toggle('is-stage-goals', isStageGoalsTrack);
    ui.shelfTrack.classList.toggle('goals-rail', isStageGoalsTrack);
    ui.shelfTrack.classList.toggle('is-stage10-milestones', isMilestonesTrack);
    if (track && Array.isArray(track.steps) && track.steps.length) {
      ui.shelfTrack.hidden = false;
      ui.shelfTrack.setAttribute('aria-label', track.ariaLabel || '');
      ui.shelfTrack.innerHTML = '';
      const leadEl = document.createElement('span');
      leadEl.className = 'shelf-track-lead';
      leadEl.textContent = prepTrack ? t('prepTogether') : (track.lead || '');
      const stepsWrap = document.createElement('div');
      stepsWrap.className = 'shelf-track-steps';
      const prepGroup = prepTrack ? document.createElement('div') : null;
      if (prepGroup) {
        prepGroup.className = 'prep-pair';
        prepGroup.appendChild(leadEl);
        stepsWrap.appendChild(prepGroup);
      } else {
        ui.shelfTrack.appendChild(leadEl);
      }
      track.steps.forEach((stp, idx) => {
        const row = prepGroup && idx < 2 ? prepGroup : stepsWrap;
        if (idx > 0) {
          const sep = document.createElement('span');
          sep.className = 'shelf-track-sep';
          sep.setAttribute('aria-hidden', 'true');
          sep.textContent = prepTrack && idx === 1 ? '+' : '→';
          row.appendChild(sep);
        }
        const goalMeta = getGoalStatusMeta(stp);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `shelf-track-step info-disclosure-btn is-${goalMeta.status}`;
        btn.dataset.trackId = stp.id;
        const prepLabel = prepTrack && idx < 2 ? t(idx === 0 ? 'prepTracker' : 'prepRules') : '';
        const statusWord = isStageGoalsTrack ? goalMeta.label : '';
        btn.setAttribute('aria-label', [prepLabel, stp.code, stp.label, statusWord].filter(Boolean).join(' — '));
        btn.setAttribute('aria-expanded', 'false');
        const displayLabel = isMilestonesTrack
          ? `${stp.code}. ${stp.label}`
          : (isStageGoalsTrack ? stp.label : stp.code);
        btn.innerHTML = `<span class="shelf-track-dot" aria-hidden="true">${goalMeta.glyph}</span>`
          + (prepLabel ? `<span class="prep-name">${escapeHtml(prepLabel)}</span>` : '')
          + `<span class="shelf-track-code">${escapeHtml(displayLabel)}</span>`;
        bindDisclosureTrigger(
          btn,
          () => buildShelfTrackDisclosurePayload(stp),
          { type: 'shelf-track', id: stp.id },
        );
        row.appendChild(btn);
      });
      ui.shelfTrack.appendChild(stepsWrap);
    } else {
      ui.shelfTrack.hidden = true;
      ui.shelfTrack.innerHTML = '';
    }
  }

  const fileArtifacts = isCampaignRetro
    ? shelf.slice()
    : shelf.filter((item) => !item.id.startsWith('chip-'));

  const isStage1Campaign = Boolean(!run.active && !isDaily && !isBoss && campaign && campaign.stageNum === 1);
  if (!isStage1Campaign || fileArtifacts.length === 0) {
    stage1FirstFileId = null;
  } else if (
    stage1FirstFileId === null
    && fileArtifacts.length === 1
    && (fileArtifacts[0].id === 'glossary' || fileArtifacts[0].id === 'docs-agents')
  ) {
    stage1FirstFileId = fileArtifacts[0].id;
  }

  ui.shelfSub.hidden = !fileArtifacts.length;
  ui.shelfSpace.classList.toggle('has-files', fileArtifacts.length > 0);
  ui.shelfItems.innerHTML = '';
  if (!fileArtifacts.length) {
    const emptyKey = mission.offRepo ? 'shelfEmptyOffRepo' : mission.tutorial ? 'shelfStart' : 'shelfEmpty';
    ui.shelfItems.innerHTML = `<div class="shelf-empty">${escapeHtml(t(emptyKey))}</div>`;
  } else {
    const hasExplicitDebtCard = fileArtifacts.some((f) => f.id === 'arch-candidate' || (f.id === 'arch-clean' && f.status === 'pending'));
    fileArtifacts.forEach((item, itemIdx) => {
      const card = document.createElement('button');
      card.type = 'button';
      const isBomb = item.status === 'bomb';
      const isGuardrail = Boolean(item.isGuardrailFile);
      const isDebtItem = item.id === 'arch-candidate' || (item.id === 'arch-clean' && item.status === 'pending');
      const isMudFolder = isDebtItem || (activeMud && !hasExplicitDebtCard && itemIdx === 0);
      const isFirstFileHighlight = Boolean(
        isStage1Campaign
        && stage1FirstFileId
        && item.id === stage1FirstFileId
        && (S.turn || 0) <= 2
        && typeof item.preview === 'string'
        && item.preview.trim().length > 0,
      );
      card.className = `shelf-card info-disclosure-btn scope-${item.scope} status-${item.status}`;
      if (isMudFolder) card.classList.add('is-mud');
      if (isBomb) card.classList.add('is-bomb');
      if (isGuardrail) card.classList.add('is-guardrail-file');
      if (isGuardrail && item.triggeredThisStage) card.classList.add('is-guardrail-triggered');
      if (isFirstFileHighlight) card.classList.add('is-first-file-highlight');
      if ((S.lastAction === 'implement' || S.lastAction === 'implement-spec') && (item.id === 'tickets' || item.id === 'wayfinder-map')) {
        card.classList.add('is-tickets-active');
      }
      card.dataset.shelfId = item.id;
      card.setAttribute('aria-expanded', 'false');
      card.setAttribute('aria-controls', 'card-info');
      if (item.id === 'wayfinder-map') card.classList.add('is-wayfinder');
      const interactiveMap = item.id === 'wayfinder-map' && (S.mission.billing?.map || S.mission.release?.map);

      const tabLabel = item.scope === 'tracker' ? t('projectTracker') : isBomb
        ? t('shelfTabBomb')
        : (isGuardrail
          ? t('shelfTabGuardrail')
          : (isDebtItem
            ? t('shelfTabDebt')
            : (item.scope === 'stage' ? t('shelfTabStage') : t('shelfTabRepo'))));
      const art = shelfArtwork(item);
      const progress = item.id === 'tickets'
        ? `<span class="shelf-progress" aria-hidden="true">${Array.from({ length: S.shelf.ticketsTotal }, (_, i) =>
          `<i class="${i < S.shelf.ticketsDoneCount ? 'is-filled' : ''}"></i>`).join('')}</span>`
        : '';
      let extraHtml = '';
      if (item.id === 'wayfinder-map' && Array.isArray(item.tickets)) {
        const destLabel = item.destination === 'inplace' ? t('wayfinderDestInplace') : t('wayfinderDestSpec');
        const activeFogCount = Array.isArray(item.fogOfWar) ? item.fogOfWar.filter((f) => f.status === 'fog').length : 0;
        const oosCount = Array.isArray(item.outOfScope) ? item.outOfScope.length : 0;
        const fogBadgeText = activeFogCount > 0
          ? t('wf_badge_fog', { n: activeFogCount })
          : (item.hoursSavedTotal > 0
            ? t('wf_badge_oos_saved', { n: oosCount, saved: formatUnit(currentLocale, 'hour', item.hoursSavedTotal) })
            : t('wf_badge_oos', { n: oosCount }));
        const fogMeta = `<span class="wf-fog-badge${activeFogCount > 0 ? '' : ' is-cleared'}">${escapeHtml(fogBadgeText)}</span>`;
        extraHtml = `<div class="shelf-label">${escapeHtml(destLabel)}</div>`
          + `<div class="wf-tickets">`
          + item.tickets.map((tk) => {
            const cls = tk.status === 'auto_resolved' ? 'wf-ticket done is-auto' : (tk.resolved ? 'wf-ticket done' : 'wf-ticket');
            const glyph = tk.resolved ? '✓ ' : '○ ';
            const typeLabel = tk.typeLabel || tk.type || '';
            const typePill = typeLabel ? `<span class="wf-branch-type">${escapeHtml(typeLabel)}</span>` : '';
            return `<span class="${cls}">${glyph}${typePill}${escapeHtml(tk.title)}</span>`;
          }).join('')
          + `</div>`
          + `<div class="wf-meta-row">${fogMeta}</div>`;
      }

      if (isFirstFileHighlight) {
        const previewLines = item.preview.split('\n').map((l) => l.trim()).filter(Boolean);
        const contentLine = previewLines.find((l) => !l.startsWith('#')) || previewLines[0] || '';
        if (contentLine) {
          extraHtml += `<div class="shelf-first-line" data-shelf-highlight="1">${escapeHtml(contentLine)}</div>`;
        }
      }

      card.innerHTML =
        `<span class="shelf-folder-tab">${escapeHtml(tabLabel)}</span>`
        + `<div class="shelf-file">`
        + `<span class="shelf-sticker" aria-hidden="true"><img src="${escapeHtml(art)}" alt="">`
        + `<span class="shelf-status-dot">${shelfStatusGlyph(item)}</span></span>`
        + `<div class="shelf-copy"><span class="shelf-code">${escapeHtml(item.code)}</span>`
        + `<div class="shelf-label">${escapeHtml(item.label)}${progress}${interactiveMap ? ' · '+escapeHtml(t('openWayfinderMap')) : ''}</div></div>`
        + `<span class="shelf-preview-cue" aria-label="${escapeHtml(t('shelfPreviewCue'))}" role="img">`
        + `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">`
        + `<path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></span></div>`
        + extraHtml;
      if (interactiveMap) {
        card.removeAttribute('aria-expanded');
        card.removeAttribute('aria-controls');
        card.setAttribute('aria-haspopup','dialog');
        card.setAttribute('aria-label','wayfinder:map · '+item.label+' · '+t('openWayfinderMap'));
        card.addEventListener('click', () => {
          hideCardInfo();
          soundEngine.playClick();
          openWayfinderMap(kernel.S,t,stepAction,buildActionForecast,G.legalActions);
        });
      } else {
        bindDisclosureTrigger(
          card,
          () => buildShelfItemDisclosurePayload(item),
          { type: 'shelf-item', id: item.id },
        );
      }
      ui.shelfItems.appendChild(card);
    });
  }

  // Round 11: 4-slot Shelf chips counter + Mobile 1-row collapsible Shelf spoiler (< 780px)!
  // Ship Week v2 (campaign_interceptors): hide 0/4 slot counter & roguelite chip bar; guardrails live in #shelf-items.
  ui.shelfChips.innerHTML = '';
  const synList = Array.isArray(synergies) ? synergies : [];
  const maxSlots = view.maxRetroSlots || 4;
  const shelfFullInRetro = Boolean(!isCampaignRetro && mission.retroWindow && synList.length >= maxSlots && view.status === 'playing');
  const hideEmptyChipsBar = isCampaignRetro || (synList.length === 0 && !mission.retroWindow && !run.active && !daily.active && campaign.stageNum === 1);
  if (ui.shelfChipsBar) {
    ui.shelfChipsBar.hidden = hideEmptyChipsBar;
    ui.shelfChipsBar.classList.toggle('is-retro-mode', shelfFullInRetro);
  }
  if (ui.shelfSpace) {
    ui.shelfSpace.classList.toggle('is-retro-mode', shelfFullInRetro);
  }
  if (ui.shelfChipsTitle && !isCampaignRetro) {
    ui.shelfChipsTitle.textContent = t('shelfChipsHeader', { cur: synList.length, max: maxSlots });
  }
  if (ui.mobileShelfToggle && ui.shelfCollapsible) {
    const compactFiles = isCampaignRetro && window.innerWidth > 780 && fileArtifacts.length >= 5;
    ui.shelfSpace.classList.toggle('compact-files', compactFiles);
    const isMob = window.innerWidth <= 780 || compactFiles;
    ui.mobileShelfToggle.hidden = !isMob;
    if (isMob) {
      const shortFiles = fileArtifacts.slice(0, 3).map(it =>
        it.id === 'tickets' ? it.label : `${it.code} ${shelfStatusGlyph(it)}`
      ).join(' · ');
      const extraFiles = fileArtifacts.length > 3 ? ` +${fileArtifacts.length - 3}` : '';
      const fileCount = t('fileCount', { n: fileArtifacts.length - (trackerTicket ? 1 : 0) });
      const summary = compactFiles ? fileCount : isCampaignRetro
        ? `${shortFiles || t('mobileShelfEmpty')}${extraFiles}`
        : `${shortFiles || t('mobileShelfEmpty')}${extraFiles} · ${t('mobileShelfChips', { cur: synList.length, max: maxSlots })}`;
      const effectiveExpanded = mobileShelfExpanded;
      const arrow = effectiveExpanded ? '▴' : '▾';
      const toggleLabel = t('mobileShelfToggleLabel', { summary, arrow });
      ui.mobileShelfToggle.setAttribute('aria-label', toggleLabel);
      if (fileArtifacts.length && isCampaignRetro) {
        const featured = trackerTicket || fileArtifacts.find(it => it.id === 'tickets') || fileArtifacts.at(-1);
        const detail = featured.id === 'tickets' ? featured.label : featured.code;
        const thumbs = fileArtifacts.slice(-3).map(it =>
          `<img src="${escapeHtml(shelfArtwork(it))}" alt="">`
        ).join('');
        ui.mobileShelfToggle.innerHTML =
          `<span class="shelf-stack">${thumbs}</span>`
          + `<span>${escapeHtml(fileCount)}</span>`
          + (compactFiles ? '' : `<span class="shelf-latest">${escapeHtml(detail)}</span>`)
          + `<span aria-hidden="true">${arrow}</span>`;
      } else {
        ui.mobileShelfToggle.textContent = toggleLabel;
      }
      ui.mobileShelfToggle.setAttribute('aria-expanded', String(effectiveExpanded));
      ui.shelfCollapsible.classList.toggle('is-collapsed', !effectiveExpanded && !compactFiles);
      ui.shelfSpace?.classList.toggle('is-mobile-collapsed', !effectiveExpanded);
    } else {
      ui.shelfCollapsible.classList.remove('is-collapsed');
      ui.shelfSpace?.classList.remove('is-mobile-collapsed');
    }
  }
  if (!synList.length) {
    if (ui.shelfChipsBar) ui.shelfChipsBar.classList.remove('is-replace-picking');
    if (ui.shelfSpace) ui.shelfSpace.classList.remove('is-replace-picking');
    ui.shelfChips.innerHTML = `<span class="retro-chips-empty">${escapeHtml(t('shelfChipsEmpty'))}</span>`;
  } else {
    const validPendingReplace = Boolean(
      shelfFullInRetro
      && !isMobileM2Viewport()
      && pendingRetroReplaceChoice
      && (actions.retro || []).some((a) => a.id === pendingRetroReplaceChoice && !a.id.startsWith('retro-salvage-')),
    );
    if (ui.shelfChipsBar) {
      ui.shelfChipsBar.classList.toggle('is-replace-picking', validPendingReplace);
    }
    if (ui.shelfSpace) {
      ui.shelfSpace.classList.toggle('is-replace-picking', validPendingReplace);
    }
    synList.forEach((syn, si) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'retro-chip-pill info-disclosure-btn';
      pill.dataset.chipId = syn.id;
      pill.setAttribute('aria-expanded', 'false');
      if (syn.rarity === 'rare') pill.classList.add('is-rare');
      if (syn.rarity === 'cursed') pill.classList.add('is-cursed');
      if (syn.triggeredThisStep) pill.classList.add('is-triggered');
      else if (syn.perStageUses > 0 && syn.usesLeft <= 0) pill.classList.add('is-spent');
      const rareBadge = getRetroChipRarityBadge(syn.rarity);
      const rareHtml = rareBadge
        ? `<span class="${syn.rarity === 'cursed' ? 'syn-cursed-tag' : 'syn-rare-tag'}">${escapeHtml(rareBadge)}</span>`
        : '';
      const usesHtml = syn.perStageUses > 0 ? `<span class="syn-uses-tag">${syn.usesLeft}/${syn.perStageUses}</span>` : '';
      if (validPendingReplace) {
        pill.classList.add('is-replace-target');
        pill.dataset.replaceSlot = String(si);
        pill.dataset.slot = String(si);
        pill.setAttribute('aria-label', t('retroReplaceSlotBtn', { slot: si + 1, name: syn.name }));
        pill.innerHTML = `<span class="retro-slot-key">[${si + 1}]</span> ★ ${escapeHtml(syn.name)}${rareHtml}${usesHtml}`;
        pill.addEventListener('click', () => {
          stepAction(pendingRetroReplaceChoice, { replaceSlot: si });
        });
      } else {
        pill.innerHTML = `★ ${escapeHtml(syn.name)}${rareHtml}${usesHtml}`;
        bindDisclosureTrigger(
          pill,
          () => buildShelfChipDisclosurePayload(syn),
          { type: 'shelf-chip', id: syn.id },
        );
      }
      ui.shelfChips.appendChild(pill);
    });
  }

  // 6. Boss Fighting Arena vs Free Run Map vs Active Stage Board & Deck
  const inRunMap = Boolean(!isBoss && run.active && run.phase === 'map' && view.status === 'playing');
  if (ui.storyRow) ui.storyRow.hidden = isBoss && !hintData;
  if (ui.missionBox) ui.missionBox.hidden = isBoss;
  ui.bossArena.hidden = !isBoss;
  ui.runMapPanel.hidden = isBoss || !inRunMap;
  if (ui.botWorld) ui.botWorld.hidden = isBoss || inRunMap;
  ui.board.hidden = isBoss || inRunMap;
  ui.objects.hidden = isBoss || inRunMap;

  const tourAvailable = canRunBoardTour(view);
  if (ui.guideTourBtn) {
    ui.guideTourBtn.hidden = !tourAvailable;
    ui.guideTourBtn.disabled = !tourAvailable;
  }
  if (activeTour && !tourAvailable) {
    activeTour = null;
    restoreTourMobileShelf();
    ui.tourOverlay.hidden = true;
  }

  if (isBoss) {
    closeMobileSheet({ clearRetro: false });
    renderBossArena(view);
  } else if (inRunMap) {
    closeMobileSheet({ clearRetro: false });
    renderRunMap(view);
  } else {
    renderDeck(view);
  }
  renderMobileConfirmDock(view);

  // 7. Settings, Review Choice, Overtime & Modals
  const forcedHiddenMode = Boolean(run.active || isDaily);
  ui.toggleHideBadges.checked = forcedHiddenMode
    ? Boolean(meta.hideBadgesFromAct1)
    : Boolean(S.settings && S.settings.hideBadgesFromAct1);
  if (ui.toggleHideBadgesModeNote) {
    ui.toggleHideBadgesModeNote.hidden = false;
    ui.toggleHideBadgesModeNote.textContent = t('hideBadgesAlwaysOnModeNote');
  }
  syncAudioButtonsUI();
  rebindPinnedInfoAnchor();

  ui.menu.hidden = activeModal !== 'pause';
  ui.guide.hidden = activeModal !== 'guide';
  ui.levelsModal.hidden = activeModal !== 'levels';
  ui.comicsModal.hidden = activeModal !== 'comics';
  ui.modesModal.hidden = activeModal !== 'modes';
  ui.codexModal.hidden = activeModal !== 'codex';
  if (ui.trophiesModal) ui.trophiesModal.hidden = activeModal !== 'trophies';
  if (activeModal === 'pause') {
    const retry = $('#retry-deadline');
    retry.hidden = !isCampaignRetro || !buildDeadline(S)?.fatal;
    retry.textContent = t('retryStageBtn', { n: S.mission.num });
  } else {
    $('#diagnostic-result').textContent = '';
  }
  ui.debriefModal.hidden = activeModal !== 'debrief';
  if (ui.sceneModal) ui.sceneModal.hidden = activeModal !== 'scene';
  ui.confirmModal.hidden = activeModal !== 'confirm';
  if (ui.sideModeBridgeModal) ui.sideModeBridgeModal.hidden = activeModal !== 'side-mode-bridge';

  if (activeModal === 'levels') renderLevelsModal(view);
  if (activeModal === 'comics') renderComicsModal(view);
  if (activeModal === 'modes') renderModesModal(view);
  if (activeModal === 'codex') renderCodexModal();
  if (activeModal === 'trophies') renderTrophiesModal();
  if (activeModal === 'side-mode-bridge') renderSideModeBridgeModal();
  if (activeModal === 'scene') renderSceneModal(view);
  if (ui.migrationNoticeBar) {
    const showMigBar = Boolean(migrationNoticeVisible && isMainCampaignState(S) && view.status === 'playing');
    ui.migrationNoticeBar.hidden = !showMigBar;
    if (showMigBar && ui.migrationNoticeText) {
      ui.migrationNoticeText.textContent = t(S.mission.billing?.map ? 'migrationMapNotice' : 'migrationNoticeText');
    }
  }
  const isStageResult = activeModal === 'debrief' && debriefModalSource === 'transition' && Boolean(view.lastStageDebrief);
  ui.debriefModal.classList.toggle('is-stage-result', isStageResult);
  $('#result-desk').hidden = !hasDesk || activeModal !== 'debrief';
  if (activeModal === 'debrief') {
    if (isStageResult) {
      renderStageResult(view);
    } else if (debriefModalSource === 'full-week') {
      ui.debriefTitle.textContent = t('debriefFullTitle');
      if (ui.debriefClose) ui.debriefClose.textContent = t('closeBtn');
      renderDebriefInto(ui.debriefBody, S, { source: 'full-week' });
    } else {
      const isLastStage = debriefModalSource === 'last-stage' && Boolean(view.lastStageDebrief);
      const debSource = isLastStage ? view.lastStageDebrief : view.debrief;
      ui.debriefTitle.textContent = (debSource && debSource.title) || t('debriefTitle', { n: S.mission.num });
      if (ui.debriefClose) {
        ui.debriefClose.textContent = isCampaignRetro
          ? t(isLastStage ? 'closeBtn' : 'debriefCloseOnDemandBtn')
          : t('debriefCloseBtn');
      }
      renderDebriefInto(ui.debriefBody, S, {
        source: isLastStage ? 'last-stage' : 'stage',
        showAllMoves: isCampaignRetro,
      });
    }
    const stage = debriefModalSource === 'full-week' ? undefined
      : isStageResult || debriefModalSource === 'last-stage' ? view.lastStageDebrief?.stageNum : S.mission.num;
    addStageReview(ui.debriefBody, stage);
  }
  syncResetAllBtn();

  renderReviewChoiceModal(view);
  renderGlossaryChoiceModal(view);
  renderWayfinderChoiceModal(view);
  renderOvertimeModal(view);

  // 8. End Modal, Backdrop & Dialog Focus/Inert (F7)
  renderEndModal(view);
  if (!ui.end.hidden && isMainCampaignState(S)) {
    ui.endDebrief.querySelector('.book-review')?.remove();
    addStageReview(ui.endDebrief);
  }
  const anyModalVisible = activeModal !== null
    || !ui.end.hidden
    || !ui.reviewChoiceModal.hidden
    || Boolean(ui.glossaryChoiceModal && !ui.glossaryChoiceModal.hidden)
    || Boolean(ui.wayfinderChoiceModal && !ui.wayfinderChoiceModal.hidden)
    || !ui.overtimeModal.hidden;
  ui.modalBackdrop.hidden = !anyModalVisible;
  if (anyModalVisible) hideCardInfo();
  syncAudioMood();
  syncDialogFocusAndInert();
  syncArtStageSnapshot();
  resetIdle();
}

const RUN_MAP_ART_TYPES = new Set(['prod_bug', 'debt_audit', 'wayfinder_epic', 'product_feature', 'friday_boss']);
const PERSONA_PORTRAIT_MAP = {
  default: { speaker: 'bot', emotion: 'smart' },
  denis: { speaker: 'denis', emotion: 'cocky' },
  matt: { speaker: 'matt', emotion: 'calm' },
  lena: { speaker: 'lena', emotion: 'pitch' },
};

function renderRunMap(view) {
  const { run, shelf, synergies } = view;
  const isOvertime = Boolean(run.isOvertime || (run.overtimeDay || 0) > 0 || (run.day || 1) > 5);
  ui.runMapPanel.classList.toggle('is-overtime', isOvertime);
  ui.runMapTitle.textContent = isOvertime
    ? t('runMapOvertimeTitle', { n: run.day })
    : t('runMapTitle');
  ui.runSeedPill.textContent = t('runMapSeed', { seed: run.seed });
  if (runRecord.bestDays > 0) {
    ui.runRecordPill.hidden = false;
    ui.runRecordPill.textContent = t('runMapRecord', { days: formatUnit(currentLocale, 'day', runRecord.bestDays) });
  } else {
    ui.runRecordPill.hidden = true;
  }
  if (ui.runPersonaPill) {
    const pName = view.persona && view.persona.name ? view.persona.name : '';
    ui.runPersonaPill.hidden = !pName;
    if (pName) ui.runPersonaPill.textContent = `👤 ${pName}`;
  }

  // Tier 1: Visual 5-day route graph (collapses to golden stamp + fiery Overtime track on Day 6+)
  const completedTypeByDay = new Map();
  for (const cn of (run.completedNodes || [])) {
    if (cn && typeof cn.day === 'number' && cn.type) {
      completedTypeByDay.set(cn.day, cn.type);
    }
  }
  ui.runDaysTrack.innerHTML = '';
  ui.runDaysTrack.classList.toggle('is-overtime-track', isOvertime);

  const makeRouteNode = ({ label, state, nodeType = '', isBossDay = false, isOtDay = false, isWeekStamp = false }) => {
    const step = document.createElement('div');
    step.className = 'run-day-step';
    if (isWeekStamp) step.classList.add('is-week-done');
    if (state === 'done') step.classList.add('done');
    else if (state === 'current') step.classList.add('current');
    else step.classList.add('upcoming');
    if (isBossDay) step.classList.add('is-boss-day');
    if (isOtDay) step.classList.add('overtime');
    if (nodeType && RUN_MAP_ART_TYPES.has(nodeType)) step.classList.add(`type-${nodeType}`);
    const badgeHtml = isWeekStamp
      ? ''
      : state === 'done'
        ? '<span class="run-day-dot is-done" aria-hidden="true">✓</span>'
        : state === 'current'
          ? '<span class="run-day-dot is-current" aria-hidden="true"></span>'
          : `<span class="run-day-dot" aria-hidden="true">${isBossDay ? '★' : '·'}</span>`;
    step.innerHTML = `${badgeHtml}<span class="run-day-label">${escapeHtml(label)}</span>`;
    return step;
  };

  if (isOvertime) {
    ui.runDaysTrack.appendChild(makeRouteNode({
      label: t('runMapWeekDoneStamp'),
      state: 'done',
      isWeekStamp: true,
    }));
    const otDays = (run.mapDays || []).filter((d) => d && (d.day > 5 || (d.overtimeDay || 0) > 0));
    const hasCurrentOt = otDays.some((d) => d.day === run.day);
    const trackDays = hasCurrentOt
      ? otDays
      : [...otDays, { day: run.day, completed: false, label: t('runMapDay_overtime', { day: run.day }) }];
    trackDays.forEach((d) => {
      const state = d.completed ? 'done' : d.day === run.day ? 'current' : 'upcoming';
      ui.runDaysTrack.appendChild(makeRouteNode({
        label: d.label || t('runMapDay_overtime', { day: d.day }),
        state,
        nodeType: completedTypeByDay.get(d.day) || '',
        isOtDay: true,
      }));
    });
  } else {
    for (const d of (run.mapDays || [])) {
      const state = d.completed ? 'done' : d.day === run.day ? 'current' : 'upcoming';
      ui.runDaysTrack.appendChild(makeRouteNode({
        label: d.label,
        state,
        nodeType: completedTypeByDay.get(d.day) || '',
        isBossDay: Boolean(d.isBoss || d.day === 5),
        isOtDay: d.day > 5,
      }));
    }
  }

  // Overtime current-day active modifiers strip (strictly above #run-fork-grid)
  if (ui.runMapOvertimeStrip) {
    const otMods = Array.isArray(run.overtimeModifiers) ? run.overtimeModifiers : [];
    if (run.overtimeDay > 0 && otMods.length > 0) {
      ui.runMapOvertimeStrip.hidden = false;
      ui.runMapOvertimeStrip.innerHTML =
        `<span class="run-map-overtime-head">🔥 ${escapeHtml(t('overtimePreviewHead', { n: run.day }))}</span>`
        + `<div class="run-map-overtime-pills">`
        + otMods.map((mod) => `<span class="run-map-overtime-pill">${escapeHtml(mod.text)}</span>`).join('')
        + `</div>`;
    } else {
      ui.runMapOvertimeStrip.hidden = true;
      ui.runMapOvertimeStrip.innerHTML = '';
    }
  }

  // Tier 2: Two equal-weight fork cards with WebP banners and Class A buttons (NO data-primary on choose_node_0)
  ui.runForkGrid.innerHTML = '';
  const choices = run.currentChoices || [];
  choices.forEach((node, idx) => {
    const actId = idx === 1 ? 'choose_node_1' : 'choose_node_0';
    const artType = RUN_MAP_ART_TYPES.has(node.type) ? node.type : 'product_feature';
    const card = document.createElement('article');
    card.className = `run-node-card type-${artType}`;

    const banner = document.createElement('div');
    banner.className = 'run-node-banner';
    banner.innerHTML =
      `<img class="run-node-art" src="assets/run-map/${artType}.webp" alt="" loading="lazy" decoding="async">`
      + `<div class="run-node-banner-pills">`
      + `<span class="run-type-pill">${escapeHtml(t('runNode_' + node.type))}</span>`
      + (typeof node.hoursBudget === 'number'
        ? `<span class="run-hours-pill">⏱ ${escapeHtml(formatUnit(currentLocale, 'hour', node.hoursBudget))}</span>`
        : '')
      + `<span class="run-retro-pill ${node.hasRetro ? 'is-yes' : 'is-no'}">${escapeHtml(t(node.hasRetro ? 'runNodeRetroYes' : 'runNodeRetroNo'))}</span>`
      + `</div>`;

    const body = document.createElement('div');
    body.className = 'run-node-body';

    const head = document.createElement('div');
    head.className = 'run-node-head';
    const port = document.createElement('div');
    port.className = 'portrait-frame portrait-sm';
    const nodePortrait = normalizeLegacyScenarioIntro(
      { speaker: node.speaker || 'lena', emotion: node.emotion || 'pitch' },
      node.scenarioId,
    );
    renderPortraitInto(port, nodePortrait.speaker || 'lena', nodePortrait.emotion || 'pitch');

    const titleWrap = document.createElement('div');
    titleWrap.className = 'run-node-title-wrap';
    titleWrap.innerHTML =
      `<div class="run-node-meta">`
      + `<span class="mission-domain">${escapeHtml(node.domainLabel || '')}</span>`
      + `</div>`
      + `<h3 class="run-node-title">${escapeHtml(node.scenarioTitle || node.title)}</h3>`;
    head.append(port, titleWrap);

    const sub = document.createElement('p');
    sub.className = 'run-node-sub';
    sub.textContent = node.subtitle || '';

    const trade = document.createElement('div');
    trade.className = 'run-trade-rows';
    trade.innerHTML =
      `<div class="run-trade-pill risk"><strong>${escapeHtml(t('runRiskLabel'))}</strong> <span>${escapeHtml(node.riskLabel)}</span></div>`
      + `<div class="run-trade-pill reward"><strong>${escapeHtml(t('runRewardLabel'))}</strong> <span>${escapeHtml(node.rewardLabel)}</span></div>`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ga-button run-node-btn type-${artType}`;
    btn.dataset.gaAction = actId;
    btn.textContent = `${t('runChooseNode')} (${idx + 1})`;
    btn.addEventListener('click', () => stepAction(actId));

    body.append(head, sub, trade, btn);
    card.append(banner, body);
    ui.runForkGrid.appendChild(card);
  });

  // Tier 3: Bottom build card tray (#run-map-build-bar) with Class B inspectors (NO .ga-button)
  const repoFiles = shelf.filter((i) => i.scope === 'repo' && !i.id.startsWith('chip-')).map((i) => i.code);
  const synList = synergies || [];
  const synNames = synList.map((s) => s.name);
  const maxSlots = view.maxRetroSlots || 4;
  ui.runMapBuildBar.innerHTML = '';

  const makeBuildBtn = (kind, labelText, valueText, getPayload, metaType, { portrait = null, countBadge = '' } = {}) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'run-build-chip info-disclosure-btn';
    b.dataset.runBuild = kind;
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', 'card-info');
    if (portrait) {
      const pWrap = document.createElement('span');
      pWrap.className = 'run-build-avatar';
      pWrap.setAttribute('aria-hidden', 'true');
      renderPortraitInto(pWrap, portrait.speaker, portrait.emotion);
      b.appendChild(pWrap);
    }
    const copy = document.createElement('span');
    copy.className = 'run-build-copy';
    copy.innerHTML =
      `<span class="run-build-label">${escapeHtml(labelText.replace(/^·\s*/, ''))}`
      + (countBadge ? ` <span class="run-build-count">${escapeHtml(countBadge)}</span>` : '')
      + `</span>`
      + `<b class="run-build-value">${escapeHtml(valueText)}</b>`;
    b.appendChild(copy);
    bindDisclosureTrigger(b, getPayload, { type: metaType });
    return b;
  };

  if (view.persona) {
    const pArt = PERSONA_PORTRAIT_MAP[view.persona.id] || PERSONA_PORTRAIT_MAP.default;
    ui.runMapBuildBar.appendChild(makeBuildBtn(
      'persona',
      t('runMapBuildPersona'),
      view.persona.name,
      () => buildPersonaDisclosurePayload(getViewModel(kernel.S, currentLocale)),
      'run-map-persona',
      { portrait: pArt },
    ));
  }
  ui.runMapBuildBar.appendChild(makeBuildBtn(
    'files',
    t('runMapBuildShelf'),
    repoFiles.join(', ') || 'docs/agents',
    () => buildRunMapFilesDisclosurePayload(getViewModel(kernel.S, currentLocale)),
    'run-map-files',
    { countBadge: String(repoFiles.length || 1) },
  ));
  ui.runMapBuildBar.appendChild(makeBuildBtn(
    'guardrails',
    t('runMapBuildSynergies'),
    synNames.length ? synNames.join(', ') : t('runMapBuildNone'),
    () => buildRunMapGuardrailsDisclosurePayload(getViewModel(kernel.S, currentLocale)),
    'run-map-guardrails',
    { countBadge: `${synList.length}/${maxSlots}` },
  ));
  if ((run.bonusHoursCarry || 0) > 0) {
    const bonusEl = document.createElement('span');
    bonusEl.className = 'run-map-bonus-pill';
    bonusEl.textContent = `⏱ ${t('runMapBuildBonusHours', { n: run.bonusHoursCarry })}`;
    ui.runMapBuildBar.appendChild(bonusEl);
  }
}

function formatReviewHpReasons(pc) {
  const hpReasons = [];
  if (pc.fixRiskZoneHpLoss > 0) hpReasons.push(t('forecastReasonRiskZone'));
  if (pc.fixCompactedCloseHpLoss > 0) hpReasons.push(t('forecastReasonCompact'));
  if (pc.fixDebtHpLoss > 0) hpReasons.push(t('forecastReasonDebt'));
  return hpReasons.join(' + ');
}

function renderReviewChoiceModal(view) {
  const pc = view.mission.pendingReviewChoice;
  const shouldShow = Boolean(
    view.status === 'playing'
    && pc
    && activeModal === null
    && !activeComic
    && !activeTour
  );
  ui.reviewChoiceModal.hidden = !shouldShow;
  if (!shouldShow) return;

  renderPortraitInto(ui.reviewChoicePortrait, pc.speaker || 'matt', pc.emotion || 'skeptic');
  const isV2Review = view.policy?.focusedTable;
  const isDiagnosis = isV2Review && pc.sourceAction === 'diagnose';
  const isCoupon = pc.id === 'glossary_mismatch' || pc.glossaryMismatch;
  ui.reviewVectorPill.textContent = isDiagnosis
    ? t('diagnoseReviewLabel')
    : `/code-review [${pc.vectorLabel || pc.vector}]`;
  ui.reviewChoiceTitle.textContent = pc.title || t('review_choice_default_title');
  ui.reviewChoiceText.textContent = pc.text || '';
  if (isDiagnosis) {
    ui.reviewHelpSummary.textContent = `ⓘ ${t('diagnoseReviewHelp')}`;
    ui.reviewHelpBody.textContent = view.project ? t('projectDiagnosisReview') : t('diagnoseReviewTip', { stack: view.resources.tokensLabel, limit: formatTokens(view.resources.smartMax) });
  } else if (isCoupon) {
    ui.reviewHelpSummary.textContent = t('reviewCouponHelp');
    ui.reviewHelpBody.textContent = t('reviewCouponTip');
  } else {
    ui.reviewHelpSummary.textContent = t(isV2Review ? 'reviewHelpTitleV2' : 'choiceModalHelpSummary');
    ui.reviewHelpBody.textContent = t(isV2Review ? 'reviewChoiceHelpBodyV2' : 'reviewChoiceHelpBody');
  }

  const tddShieldReady = (view.synergies || []).some((s) => s.id === 'tdd_seams' && s.usesLeft > 0);
  const fixHours = pc.fixHours ?? 1;
  const canAffordFix = view.resources.hoursLeft >= fixHours;
  const isFatalFix = Boolean(canAffordFix && pc.fixCausesDeadlineLoss);
  const isFanoutOnlyFix = Boolean(canAffordFix && !isFatalFix && pc.fixLeavesFanoutOnly);
  const fixHoursAfterLabel = formatUnit(currentLocale, 'hour', pc.fixHoursAfter ?? Math.max(0, view.resources.hoursLeft - fixHours));
  const fixHpLoss = Number(pc.fixGuaranteedHpLoss || 0);
  const fixHpReason = formatReviewHpReasons(pc);
  const pushReviewHit = tddShieldReady ? 0 : (pc.pushDamage || 12);
  const pushTotalHpLoss = pushReviewHit + fixHpLoss;
  const pushSurvivable = view.resources.repoHealth > pushTotalHpLoss;
  ui.reviewChoiceActions.innerHTML = '';

  const fixBtn = document.createElement('button');
  fixBtn.type = 'button';
  fixBtn.className = 'ga-button review-opt-btn' + (isFatalFix ? ' is-fatal-fix' : '');
  if (canAffordFix && !isFatalFix) fixBtn.dataset.primary = '';
  fixBtn.disabled = !canAffordFix;
  fixBtn.dataset.gaAction = 'review_fix';
  const fixHoursAfterNum = pc.fixHoursAfter ?? Math.max(0, view.resources.hoursLeft - fixHours);
  const fixTitle = pc.glossaryMismatch ? 'reviewFixBoth'
    : isCoupon ? 'reviewFixCoupon' : isV2Review ? 'reviewConfirmFix' : 'reviewChoiceFix';
  const nextStep = pc.opensRetro ? 'reviewNextRetro'
    : pc.sourceMeta?.multiTicketTicketOnly ? 'reviewFixTicket' : 'reviewChoiceFixSubV2';
  const fixSummary = isV2Review ? t(nextStep, { hours: fixHoursAfterLabel }) : t('reviewChoiceFixSub');
  const fixSubText = !canAffordFix
    ? t('reviewChoiceFixNoHours')
    : (isFatalFix
      ? (fixHoursAfterNum > 0
        ? t('reviewChoiceFixFatalShort', { hours: fixHoursAfterLabel })
        : t('reviewChoiceFixFatal'))
      : (isFanoutOnlyFix
        ? (fixHpLoss > 0
          ? t('reviewChoiceFixFanoutOnlyWithHp', { hours: fixHoursAfterLabel, hp: fixHpLoss, reason: fixHpReason })
          : t('reviewChoiceFixFanoutOnly', { hours: fixHoursAfterLabel }))
        : (fixHpLoss > 0
          ? t('reviewChoiceFixSubWithHp', { hp: fixHpLoss, reason: fixHpReason })
          : fixSummary)));
  const fixCostLabel = fixHours === 0 ? t('freeCost') : `−${formatUnit(currentLocale, 'hour', fixHours)}`;
  fixBtn.innerHTML =
    `<div class="review-opt-top"><span class="review-opt-cost">${escapeHtml(fixCostLabel)}</span><span class="hk-pill">1</span></div>`
    + `<span class="review-opt-title">${escapeHtml(t(fixTitle))}</span>`
    + `<span class="review-opt-sub">${escapeHtml(fixSubText)}</span>`;
  fixBtn.addEventListener('click', () => {
    if (canAffordFix) stepAction('review_fix');
  });

  const allowReviewPush = view.policy ? Boolean(view.policy.allowReviewPush) : true;
  if (allowReviewPush) {
    const pushBtn = document.createElement('button');
    pushBtn.type = 'button';
    pushBtn.className = 'ga-button review-opt-btn';
    if (!canAffordFix || (isFatalFix && pushSurvivable)) pushBtn.dataset.primary = '';
    pushBtn.dataset.gaAction = 'review_push';
    const pushSubText = tddShieldReady
      ? (fixHpLoss > 0
        ? t('reviewChoicePushShieldedWithHp', { hp: fixHpLoss, reason: fixHpReason })
        : t('reviewChoicePushShielded'))
      : (fixHpLoss > 0
        ? t('reviewChoicePushSubWithHp', { dmg: pushReviewHit, hp: fixHpLoss, reason: fixHpReason, total: pushTotalHpLoss })
        : t('reviewChoicePushSub', { dmg: pushReviewHit }));
    pushBtn.innerHTML =
      `<div class="review-opt-top"><span class="review-opt-cost">${escapeHtml(t('freeCost'))}</span><span class="hk-pill">2</span></div>`
      + `<span class="review-opt-title">${escapeHtml(t('reviewChoicePush'))}</span>`
      + `<span class="review-opt-sub">${escapeHtml(pushSubText)}</span>`;
    pushBtn.addEventListener('click', () => stepAction('review_push'));

    ui.reviewChoiceActions.append(fixBtn, pushBtn);
  } else {
    ui.reviewChoiceActions.append(fixBtn);
    if (view.mission.release) for (const id of ['limit-demo','record-blocker']) {
      const button=document.createElement('button');
      button.type='button';
      button.className='ga-button review-opt-btn';
      button.dataset.gaAction=id;
      button.textContent=t('act_'+id+'_ru');
      button.onclick=()=>stepAction(id);
      ui.reviewChoiceActions.append(button);
    }
  }
}

function renderGlossaryChoiceModal(view) {
  if (!ui.glossaryChoiceModal) return;
  const gc = view.mission.pendingGlossaryChoice;
  const shouldShow = Boolean(
    view.status === 'playing'
    && gc
    && activeModal === null
    && !activeComic
    && !activeTour
  );
  ui.glossaryChoiceModal.hidden = !shouldShow;
  if (!shouldShow) return;

  const isNeutralV2 = Boolean(view.policy && view.policy.declarativeForecast);
  renderPortraitInto(ui.glossaryChoicePortrait, gc.speaker || 'matt', gc.emotion || 'explain');
  ui.glossaryChoiceTitle.textContent = gc.title || '';
  ui.glossaryChoiceText.textContent = gc.prompt || '';
  ui.glossaryImpact.hidden = !gc.impact;
  ui.glossaryImpact.textContent = gc.impact || '';
  if (ui.glossaryChoiceHelpBody) {
    ui.glossaryChoiceHelpBody.textContent = t(view.policy.projectHistory ? 'couponRead' : isNeutralV2 ? 'glossaryChoiceHelpBodyV2' : 'glossaryChoiceHelpBody');
  }
  ui.glossaryChoiceActions.innerHTML = '';

  (gc.options || []).forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ga-button review-opt-btn';
    if (!isNeutralV2 && idx === 0) btn.dataset.primary = '';
    btn.dataset.gaAction = opt.id;
    btn.innerHTML =
      `<div class="review-opt-top"><span class="review-opt-cost">${escapeHtml(t('freeCost'))}</span><span class="hk-pill">${idx + 1}</span></div>`
      + `<span class="review-opt-title">${escapeHtml(opt.title)}</span>`
      + `<span class="review-opt-sub glossary-opt-line">${escapeHtml(opt.line)}</span>`;
    btn.addEventListener('click', () => stepAction(opt.id));
    ui.glossaryChoiceActions.appendChild(btn);
  });
}

function renderWayfinderChoiceModal(view) {
  if (!ui.wayfinderChoiceModal) return;
  if (view.policy && view.policy.directWayfinderBranchCards) {
    ui.wayfinderChoiceModal.hidden = true;
    return;
  }
  const wc = view.mission.pendingWayfinderChoice;
  const shouldShow = Boolean(
    view.status === 'playing'
    && wc
    && activeModal === null
    && !activeComic
    && !activeTour
  );
  ui.wayfinderChoiceModal.hidden = !shouldShow;
  if (!shouldShow) return;

  renderPortraitInto(ui.wayfinderChoicePortrait, wc.speaker || 'matt', wc.emotion || 'explain');
  if (ui.wayfinderChoiceDest) {
    ui.wayfinderChoiceDest.textContent = `/wayfinder · ${wc.destinationLabel || ''}`;
  }
  ui.wayfinderChoiceTitle.textContent = wc.title || '';
  ui.wayfinderChoiceText.textContent = wc.prompt || '';
  ui.wayfinderChoiceActions.innerHTML = '';

  (wc.options || []).forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ga-button review-opt-btn';
    if (idx === 0) btn.dataset.primary = '';
    btn.dataset.gaAction = opt.id;
    const typeLabel = opt.typeLabel || opt.type || 'task';
    btn.innerHTML =
      `<div class="review-opt-top"><span class="review-opt-cost wf-opt-type">[${escapeHtml(typeLabel)}]</span><span class="hk-pill">${idx + 1}</span></div>`
      + `<span class="review-opt-title">${escapeHtml(opt.title)}</span>`
      + `<span class="review-opt-sub">${escapeHtml(opt.fogHint || t('wfNoBonus'))}</span>`;
    btn.addEventListener('click', () => stepAction(opt.id));
    ui.wayfinderChoiceActions.appendChild(btn);
  });
}

function renderOvertimeModal(view) {
  const { run, resources, synergies, status } = view;
  const shouldShow = Boolean(
    status === 'playing'
    && run.active
    && run.phase === 'overtime_choice'
    && activeModal === null
    && !activeComic
    && !activeTour
  );
  ui.overtimeModal.hidden = !shouldShow;
  if (!shouldShow) return;

  renderPortraitInto(ui.overtimePortrait, 'lena', 'happy');
  ui.overtimeSeal.textContent = run.isOvertime
    ? t('overtimeSealContinue', { n: run.day })
    : t('overtimeSealBoss');
  ui.overtimeTitle.textContent = run.isOvertime
    ? t('overtimeContinueTitle', { n: run.day })
    : t('overtimeTitle');
  ui.overtimeDesc.textContent = t('overtimeDesc');
  if (ui.overtimeLockedNote) {
    ui.overtimeLockedNote.textContent = t('overtimeVictoryLockedNote');
  }
  if (ui.overtimePreview) {
    const preview = run.nextOvertimePreview;
    if (preview && Array.isArray(preview.modifiers) && preview.modifiers.length > 0) {
      ui.overtimePreview.hidden = false;
      ui.overtimePreview.innerHTML =
        `<div class="overtime-preview-head">${escapeHtml(t('overtimePreviewHead', { n: preview.day }))}</div>`
        + `<ul class="overtime-preview-list">${preview.modifiers.map((m) => `<li>${escapeHtml(m.text)}</li>`).join('')}</ul>`;
    } else {
      ui.overtimePreview.hidden = true;
      ui.overtimePreview.innerHTML = '';
    }
  }
  ui.overtimeTally.innerHTML =
    `<div class="tally-item">${escapeHtml(t('tallyDaysCleared'))}<strong>${escapeHtml(formatUnit(currentLocale, 'day', (run.completedNodes || []).length))}</strong></div>`
    + `<div class="tally-item">${escapeHtml(t('meterRepoHealth'))}<strong>${resources.repoHealth}%</strong></div>`
    + `<div class="tally-item">${escapeHtml(t('tallyRetroSynergies'))}<strong>${(synergies || []).length}</strong></div>`
    + `<div class="tally-item">${escapeHtml(t('tallyRunSeed'))}<strong>#${run.seed}</strong></div>`;
  ui.overtimeFinishBtn.textContent = t('overtimeFinishBtn');
  ui.overtimeEnterBtn.textContent = t('overtimeEnterBtn', { n: run.day + 1 });
}

const INTRO_EFFECTS = { grill: 'cardIntro_grill', setup: 'cardIntro_setup', 'to-spec': 'cardIntro_to-spec' };

// A sibling button keeps the help target usable even on unaffordable cards.
// Its stable id lets the modal restore focus after the hand has been redrawn.
function addCardCodexLink(slot, action) {
  const entry = codexEntryForAction(action.baseId || action.id);
  if (!entry) return;
  const link = document.createElement('button');
  link.type = 'button';
  link.id = 'codex-for-' + action.id;
  link.className = 'card-codex-link';
  link.dataset.book = 'card/' + entry.id;
  link.title = t('bookOpen', {cmd:entry.cmd});
  link.setAttribute('aria-label', link.title);
  link.setAttribute('aria-haspopup','dialog');
  link.setAttribute('aria-controls','codex-modal');
  link.innerHTML = `<svg aria-hidden="true" viewBox="0 0 32 38" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
    <path fill="var(--bookmark-paper)" d="M2 2H30V36L16 30L2 36Z"/>
    <path fill="#fff" opacity=".45" stroke="none" d="M3 3H29V6H3Z"/>
    <path fill="#fff9e3" d="M16 12Q11 9 6 10V23Q11 22 16 25Q21 22 26 23V10Q21 9 16 12V25"/>
    <path fill="#a1254f" stroke="none" d="M9 11v8l2-1.7 2 1.7v-7.3Z"/>
  </svg>`;
  link.addEventListener('click', () => {
    soundEngine.playClick();
    link.focus({preventScroll:true});
    showBookPage(link.dataset.book);
  });
  slot.appendChild(link);
}

function renderDeck(view) {
  const { resources, campaign, mission, actions, status } = view;
  const isPlaying = status === 'playing';
  const recHintId = (hintData && hintData.actionId && hintData.level === 2) ? hintData.actionId : '';
  const activeDilemmas = mission.activeDilemmas || [];
  const dilemmaActionIds = new Set();
  for (const d of activeDilemmas) {
    dilemmaActionIds.add(d.left);
    dilemmaActionIds.add(d.right);
  }
  const newlyIntroduced = new Set(INTRODUCES[campaign.stageNum] || []);
  if (view.project) {
    newlyIntroduced.delete('implement-spec');
    if (campaign.stageNum === 4) newlyIntroduced.add('implement-spec');
  }
  const isCompactOrTouch = isTouchPrimary() || window.innerWidth <= 780;
  const playedSet = new Set(Array.isArray(kernel.S && kernel.S.playedSkills) ? kernel.S.playedSkills : []);

  ui.deckHint.textContent = isCompactOrTouch ? t('deckHintTouch') : t('deckHintMouse');

  const isFocusedTable = Boolean(view.policy && view.policy.focusedTable && !mission.retroWindow && Array.isArray(actions.focused));
  const isRogueliteSlots = Boolean(!view.policy || view.policy.retroMode === 'roguelite_slots');

  if (mission.retroWindow) {
    ui.handHeading.textContent = mission.retroCleared ? t('retroLogHandHeading') : t('retroHandHeading');
    if (ui.handQueuePill) ui.handQueuePill.hidden = true;
    ui.dilemmaBanner.hidden = true;
  } else {
    ui.handHeading.textContent = isFocusedTable ? t('focusedHandHeading') : t('handHeading');
    const qCount = isFocusedTable ? 0 : Number(actions.queuedCount || 0);
    if (ui.handQueuePill) {
      ui.handQueuePill.hidden = qCount <= 0;
      if (qCount > 0) {
        setDisclosurePillText(ui.handQueuePill, t('handQueueBadge', { n: qCount }));
      }
    }
    if (activeDilemmas.length > 0) {
      ui.dilemmaBanner.hidden = false;
      setDisclosurePillText(ui.dilemmaBanner, `⚖ ${t('dilemmaLabel')}: ${activeDilemmas[0].title}`);
      ui.dilemmaBanner.removeAttribute('title');
    } else {
      ui.dilemmaBanner.hidden = true;
    }
  }

  if (ui.handSkillIntro) {
    const goodMoves = kernel.S ? (Number(kernel.S.goodMoves) || 0) : 0;
    const showSkillIntro = Boolean(mission.tutorial && !mission.retroWindow && isPlaying && goodMoves < (view.policy.focusedTable ? 1 : 2));
    ui.handSkillIntro.hidden = !showSkillIntro;
    if (showSkillIntro) {
      ui.handSkillIntro.textContent = t('handSkillIntro');
    }
  }

  // Hand cards (F6: pinned 1..5 slots in normal play so surviving cards never jump!)
  const focusedHandAction = (
    !activeMobileSheet
    && !getActiveDialogEl()
    && document.activeElement instanceof HTMLElement
    && ui.handCards.contains(document.activeElement)
    && document.activeElement.classList.contains('playing-card')
  ) ? (document.activeElement.dataset.gaAction || null) : null;
  ui.handCards.innerHTML = '';
  const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
  const handList = mission.retroWindow
    ? actions.retro.filter((a) => !a.id.startsWith('retro-salvage-') && a.id !== 'retro_skip')
    : (isFocusedTable
      ? actions.focused
      : (Array.isArray(actions.skillSlots) && actions.skillSlots.length ? actions.skillSlots : actions.skills));
  const shelfFull = Boolean(!isCampaignRetro && isRogueliteSlots && mission.retroWindow && (view.synergies || []).length >= (view.maxRetroSlots || 4));
  ui.handCards.style.setProperty('--card-count', String(Math.max(1, handList.length)));
  ui.handCards.classList.toggle('is-focused-row', isFocusedTable);

  const shouldDealAnimate = Boolean(pendingHandDeal && !isMotionReduced());
  pendingHandDeal = false;

  handList.forEach((act, idx) => {
    const slotNum = Number.isInteger(act.slotIndex) ? act.slotIndex + 1 : idx + 1;
    const isFifthSlot = idx === 4 || slotNum === 5;
    if (act.empty) {
      const emptySlot = document.createElement('div');
      emptySlot.className = `card-slot is-empty-slot${isFifthSlot ? ' is-slot-5' : ''}`;
      emptySlot.dataset.slotIndex = String(slotNum - 1);
      emptySlot.setAttribute('aria-hidden', 'true');
      emptySlot.innerHTML = `<div class="empty-slot-box"><span class="empty-slot-label">${escapeHtml(t('emptySlotLabel'))}</span><span class="hk-pill">${slotNum}</span></div>`;
      ui.handCards.appendChild(emptySlot);
      return;
    }

    const baseActId = act.baseId || (String(act.id).startsWith('wayfinder_pick_') ? 'wayfinder' : act.id);
    const cm = CARD_META[baseActId] || CARD_META[act.id] || { suit: act.suit || 'flow', tagKey: 'cardTag_default', icon: 'spark', art: 'retro.webp' };
    const isBoundaryCard = Boolean(isFocusedTable && (act.isBoundary || cm.isBoundary));
    const isWfBranchCard = Boolean(isFocusedTable && String(act.id).startsWith('wayfinder_pick_'));
    const cardTagLabel = t(cm.tagKey || 'cardTag_default');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ga-button playing-card suit-${cm.suit}${isBoundaryCard ? ' is-boundary-card' : ''}${isWfBranchCard ? ' is-wayfinder-branch-card' : ''}${shouldDealAnimate ? ' is-dealing' : ''}`;
    btn.dataset.gaAction = act.id;
    btn.dataset.suit = cm.suit;
    if (isBoundaryCard) btn.dataset.boundary = act.id;
    btn.dataset.cardTag = cardTagLabel;
    btn.dataset.cardIdx = String(idx);
    if (['implement-spec', 'wayfinder', 'wizard', 'handoff'].includes(baseActId) || mission.retroWindow) btn.classList.add('is-foil');

    // Subtle fan arc across non-overlapping desktop row
    const midIdx = (handList.length - 1) / 2;
    const distFromCenter = idx - midIdx;
    const arcDeg = handList.length > 1 ? Math.max(-1.2, Math.min(1.2, distFromCenter * 0.55)) : 0;
    const arcY = handList.length > 1 ? Math.round(Math.abs(distFromCenter) * 1.4) : 0;
    btn.style.setProperty('--arc-r', `${arcDeg.toFixed(2)}deg`);
    btn.style.setProperty('--arc-y', `${arcY}px`);
    if (shouldDealAnimate) {
      btn.style.setProperty('--deal-idx', String(idx));
      btn.style.setProperty('--fan', String(distFromCenter));
    }

    const isUnaffordable = Boolean(act.unaffordable);
    const mobileInspectable = isUnaffordable && usesCardConfirmation();
    btn.disabled = !isPlaying || (isUnaffordable && !mobileInspectable);
    if (isUnaffordable) {
      btn.classList.add('is-unaffordable');
      if (mobileInspectable) {
        btn.setAttribute('aria-label', t('mobileUnaffordableCardAria', {
          cmd: act.cmd,
          hours: formatUnit(currentLocale, 'hour', act.hourCost),
        }));
      } else {
        btn.setAttribute('aria-disabled', 'true');
      }
    }

    const preview = (!mission.retroWindow && !isUnaffordable && kernel.S)
      ? predictActionContextPreview(kernel.S, act.id)
      : null;
    const rawAfterK = Math.max(0, resources.contextK + act.tokenCost);
    const hasExactPreview = Boolean(
      preview
      && typeof preview.nextK === 'number'
      && (!preview.stageChanged || preview.sameBoard),
    );
    const afterK = hasExactPreview ? preview.nextK : rawAfterK;
    const afterZoneId = (hasExactPreview && preview.zone)
      ? preview.zone
      : (afterK > resources.riskMax ? 'dumb' : afterK > resources.smartMax ? 'risk' : 'smart');
    const willTornado = !mission.retroWindow && !isUnaffordable && afterK > resources.riskMax;
    const isReliefToken = !mission.retroWindow && !isUnaffordable && (
      act.tokenCost < 0
      || (hasExactPreview && preview.deltaK < 0)
      || (resources.zone.id !== 'smart' && afterZoneId === 'smart')
    );
    const isDilemma = !mission.retroWindow && dilemmaActionIds.has(act.id);
    const isHinted = !isUnaffordable && recHintId === act.id;
    const isNew = typeof act.isNew === 'boolean'
      ? act.isNew
      : (!mission.retroWindow && campaign.stageNum > 1 && newlyIntroduced.has(act.id) && !playedSet.has(act.id));

    if (isDilemma) btn.classList.add('is-dilemma');
    if (willTornado) btn.classList.add('risk-hot');
    if (isReliefToken) btn.classList.add('forecast-relief');
    if (isHinted) btn.classList.add('hinted');

    const hoursLabel = mission.retroWindow
      ? formatUnit(currentLocale, 'hour', 0)
      : formatUnit(currentLocale, 'hour', act.hourCost);
    const tokLabel = mission.retroWindow
      ? '0k'
      : (isBoundaryCard && hasExactPreview
        ? (act.id === 'clear' ? '→ 0k' : `→ ${afterK}k`)
        : (act.tokenCost < 0 ? `−${Math.abs(act.tokenCost)}k` : `+${act.tokenCost}k`));
    const tokCls = willTornado ? 'cost-hot' : (isReliefToken ? 'cost-relief' : '');
    const medalHtml =
      `<span class="c-medal">`
      + `<span class="c-cost cost-hr">${escapeHtml(hoursLabel)}</span>`
      + `<span class="c-cost cost-tok ${tokCls}">${escapeHtml(tokLabel)}</span>`
      + `</span>`;

    // Card title & subtitle (in ship_week_v2 focusedTable: Verb -> Artifact on top, canonical /cmd below)
    let cmdText = act.cmd;
    let ruText = isFocusedTable ? (act.focusLabel || act.label || t(`act_${baseActId}_ru`)) : (act.label || t(`act_${baseActId}_ru`));
    let retroEffectHtml = '';
    const shiftSuffix = (view.shift && view.shift.id === 'night') ? 'night' : 'day';
    let artSrc = cm.isBoundary || isBoundaryCard
      ? `assets/boundaries/${act.id}-${shiftSuffix}.webp`
      : `assets/cards/${cm.art || 'retro.webp'}`;

    if (act.id === 'retro-a' || act.id === 'retro-b' || act.id === 'retro-c') {
      const cIdx = act.id === 'retro-c' ? 2 : (act.id === 'retro-b' ? 1 : 0);
      const chip = mission.retroChoices[cIdx];
      if (chip) {
        if (isCampaignRetro) {
          cmdText = chip.envFile || `/retro · ${chip.name}`;
          ruText = chip.name;
          const principleHtml = chip.principle
            ? `<div class="c-retro-principle">${escapeHtml(chip.principle)}</div>`
            : '';

          retroEffectHtml = `<div class="c-retro-effect">${escapeHtml(chip.effect)}${principleHtml}</div>`;
          artSrc = `assets/cards/${getRetroCardArtFile(act.id, chip)}`;
          btn.dataset.retroChipId = chip.id;
        } else {
          cmdText = `/retro · ${chip.name}`;
          ruText = chip.cursed
            ? t('retroCardCursed')
            : (chip.rarity === 'rare' ? t('retroCardRare') : t('retroCardActive'));
          if (chip.cursed) btn.classList.add('is-cursed-card');
          const cursedWarnHtml = chip.cursed ? `<div class="c-retro-warn">${escapeHtml(t('retroCursedLockWarning'))}</div>` : '';
          retroEffectHtml = `<div class="c-retro-effect">${escapeHtml(chip.effect)}${cursedWarnHtml}</div>`;
          artSrc = `assets/cards/${getRetroCardArtFile(act.id, chip)}`;
          btn.dataset.retroChipId = chip.id;
        }
      }
    } else if (act.id === 'retro-log') {
      cmdText = t('retroLogCmd');
      ruText = t('retroLogSub');

      retroEffectHtml = `<div class="c-retro-effect">${escapeHtml(t('retroLogEffect'))}</div>`;
      artSrc = `assets/cards/${getRetroCardArtFile(act.id)}`;
    }

    const badges = [];
    if (isBoundaryCard) {
      badges.push(`<span class="c-pill pill-boundary">${escapeHtml(t('focusedBoundaryBadge'))}</span>`);
    }
    if (isWfBranchCard && act.branchTypeLabel) {
      badges.push(`<span class="c-pill pill-wf-branch">${escapeHtml(act.branchTypeLabel)}</span>`);
      if (act.hasFogLink) badges.push(`<span class="c-pill pill-wf-branch">${escapeHtml(t('wfBonus'))}</span>`);
    }
    if (isUnaffordable) {
      badges.push(`<span class="c-pill pill-tornado">${escapeHtml(t('cardUnaffordable'))}</span>`);
    }
    if (act.modelInvoked) {
      badges.push(`<span class="c-pill pill-model" title="${escapeHtml(t('modelInvokedTip'))}">${escapeHtml(t('modelInvokedBadge'))}</span>`);
    }
    if (isNew) {
      badges.push(`<span class="c-pill pill-new">${escapeHtml(t('newBadge'))}</span>`);
    }
    if (isDilemma) {
      badges.push(`<span class="c-pill pill-dilemma">⚖ ${escapeHtml(t('dilemmaLabel'))}</span>`);
    }
    if (!mission.retroWindow && !isUnaffordable && !(isFocusedTable && isBoundaryCard && act.id === 'clear')) {
      const forecastKey = afterZoneId === 'dumb'
        ? 'cardForecastDumb'
        : afterZoneId === 'risk'
          ? 'cardForecastRisk'
          : 'cardForecastSmart';
      const forecastCls = afterZoneId === 'dumb'
        ? 'c-pill c-forecast pill-tornado is-dumb'
        : afterZoneId === 'risk'
          ? 'c-pill c-forecast is-risk'
          : 'c-pill c-forecast is-smart';
      badges.push(
        `<span class="${forecastCls}" data-forecast-k="${afterK}" data-forecast-zone="${afterZoneId}">${escapeHtml(t(isFocusedTable && afterZoneId === 'smart' ? 'stackAfter' : forecastKey, { k: afterK }))}</span>`,
      );
    }
    if (!willTornado && act.reviewRisk > 0) {
      const warning = act.id === 'diagnose' && isFocusedTable
        ? t('diagnoseRiskBadge', { risk: act.reviewRisk, n: DIAGNOSE_FIX_HOURS })
        : t('riskReviewBadge', { n: act.reviewRisk });
      badges.push(`<span class="c-pill pill-risk">⚠ ${escapeHtml(warning)}</span>`);
    } else if (
      !willTornado
      && !mission.retroWindow
      && (act.id === 'grill' || act.id === 'grill-me' || act.id === 'to-spec' || act.id === 'to-tickets')
      && afterK > resources.smartMax
      && afterK <= resources.riskMax
    ) {
      badges.push(`<span class="c-pill pill-risk">⚠ ${escapeHtml(t('noisySpecBadge'))}</span>`);
    }

    const artLoading = (act.id === 'setup' || act.id === 'grill' || act.id === 'implement') ? 'eager' : 'lazy';
    const bKeyPill = isBoundaryCard && BOUNDARY_HOTKEY[act.id]
      ? `<span class="hk-pill is-boundary-hk">${BOUNDARY_HOTKEY[act.id]}</span>`
      : '';
    const effectKey = INTRO_EFFECTS[baseActId];
    const introEffect = mission.tutorial && effectKey && mission.prepProgress?.done === 0
      ? `<div class="c-intro-effect">${escapeHtml(t(effectKey))}</div>`
      : (act.cardEffect ? `<div class="c-stage-effect">${escapeHtml(act.cardEffect)}</div>` : '');
    const cardBodyHtml = isFocusedTable
      ? (badges.length ? `<div class="c-badges">${badges.join('')}</div>` : '')
        + `<div class="c-ru is-focus-verb">${escapeHtml(ruText)}</div>`
        + introEffect
        + `<div class="c-cmd-row"><div class="c-cmd">${escapeHtml(cmdText)}</div><span class="c-suit-dot" aria-hidden="true"></span></div>`
        + retroEffectHtml
      : (badges.length ? `<div class="c-badges">${badges.join('')}</div>` : '')
        + `<div class="c-cmd-row"><div class="c-cmd">${escapeHtml(cmdText)}</div><span class="c-suit-dot" aria-hidden="true"></span></div>`
        + `<div class="c-ru">${escapeHtml(ruText)}</div>`
        + retroEffectHtml;
    btn.innerHTML =
      medalHtml
      + `<div class="c-fullart">`
      + `<img class="c-art-img" src="${escapeHtml(artSrc)}" alt="" loading="${artLoading}" decoding="async">`
      + `<span class="c-vignette" aria-hidden="true"></span>`
      + `<div class="c-top-right">`
      + (isHinted ? `<span class="foot-hint-tag">${escapeHtml(t('cardHintTag'))}</span>` : '')
      + bKeyPill
      + `<span class="hk-pill">${slotNum}</span>`
      + `</div>`
      + `<div class="c-body">`
      + cardBodyHtml
      + `</div>`
      + `</div>`;

    btn.addEventListener('click', () => {
      if (usesCardConfirmation()) {
        focusMobileAction(mission.retroWindow ? 'retro' : (isBoundaryCard ? 'boundary' : 'card'), act.id);
        return;
      }
      if (isUnaffordable) return;
      if (mission.retroWindow) {
        selectRetroCard(act.id, shelfFull);
        return;
      }
      hideCardInfo();
      stepAction(act.id);
    });
    btn.addEventListener('pointerenter', () => spreadHandNeighbors(idx));
    btn.addEventListener('pointerleave', () => spreadHandNeighbors(null));
    btn.addEventListener('focus', () => spreadHandNeighbors(idx));
    btn.addEventListener('blur', () => spreadHandNeighbors(null));
    attachHoverTip(btn, act.id);

    const slot = document.createElement('div');
    slot.className = `card-slot${isFifthSlot ? ' is-slot-5' : ''}`;
    slot.dataset.slotIndex = String(slotNum - 1);
    slot.appendChild(btn);

    if (dict[`learn_${baseActId}_when`]) {
      slot.appendChild(createInfoTriggerButton(act.id, act.cmd));
    }

    addCardCodexLink(slot, act);
    ui.handCards.appendChild(slot);
  });

  // Inline 2nd row "More actions (N)" (Hybrid B+C, ship_week_v2 only)
  if (ui.moreActionsWrap && ui.moreToggleBtn && ui.moreDrawer) {
    const moreSkills = isFocusedTable ? (actions.moreSkills || []) : [];
    const moreBoundaries = isFocusedTable ? (actions.moreBoundaries || []) : [];
    const totalMore = moreSkills.length + moreBoundaries.length;
    const showMoreWrap = Boolean(isFocusedTable && isPlaying && totalMore > 0);
    ui.moreActionsWrap.hidden = !showMoreWrap;
    if (!showMoreWrap) {
      moreDrawerOpen = false;
      ui.moreDrawer.hidden = true;
      ui.moreDrawer.innerHTML = '';
      ui.moreToggleBtn.setAttribute('aria-expanded', 'false');
    } else {
      ui.moreToggleBtn.setAttribute('aria-expanded', String(moreDrawerOpen));
      if (ui.moreToggleLabel) {
        ui.moreToggleLabel.textContent = moreDrawerOpen
          ? t('moreActionsBtnOpen', { n: totalMore })
          : t('moreActionsBtn', { n: totalMore });
      }
      if (ui.moreToggleCaret) {
        ui.moreToggleCaret.textContent = moreDrawerOpen ? '▴' : '▾';
      }
      ui.moreDrawer.hidden = !moreDrawerOpen;
      if (moreDrawerOpen) {
        ui.moreDrawer.innerHTML = '';
        const renderMoreGroup = (titleText, items, isBoundaryGroup) => {
          if (!items.length) return;
          const groupEl = document.createElement('div');
          groupEl.className = `more-group${isBoundaryGroup ? ' is-boundary-group' : ' is-skill-group'}`;
          groupEl.style.setProperty('--columns', Math.min(items.length, isBoundaryGroup ? 1 : 3));
          groupEl.dataset.moreGroup = isBoundaryGroup ? 'boundaries' : 'skills';
          const headEl = document.createElement('div');
          headEl.className = 'more-group-head';
          headEl.textContent = titleText;
          groupEl.appendChild(headEl);
          const gridEl = document.createElement('div');
          gridEl.className = 'more-grid';
          for (const item of items) {
            const itemBtn = document.createElement('button');
            itemBtn.type = 'button';
            itemBtn.className = `more-item-btn${isBoundaryGroup ? ' is-boundary-item' : ''}${item.unaffordable ? ' is-unaffordable' : ''}`;
            itemBtn.dataset.gaAction = item.id;
            if (isBoundaryGroup) itemBtn.dataset.boundary = item.id;
            const mobileInspectable = Boolean(item.unaffordable && usesCardConfirmation());
            itemBtn.disabled = !isPlaying || (Boolean(item.unaffordable) && !mobileInspectable);
            const itemPreview = (!item.unaffordable && kernel.S) ? predictActionContextPreview(kernel.S, item.id) : null;
            const hrText = formatUnit(currentLocale, 'hour', item.hourCost);
            const tokText = isBoundaryGroup && itemPreview
              ? (item.id === 'clear' ? '→ 0k' : `→ ${itemPreview.nextK}k`)
              : `+${item.tokenCost}k`;
            const hkBadge = isBoundaryGroup && BOUNDARY_HOTKEY[item.id]
              ? `<span class="hk-pill is-boundary-hk">${BOUNDARY_HOTKEY[item.id]}</span>`
              : '';
            const verbLabel = item.focusLabel || item.label || item.cmd;
            const art = getCodexCardArtPath(item.baseId || item.id, view.shift.id);
            itemBtn.innerHTML =
              `<img class="more-item-art" src="${escapeHtml(art)}" alt="">`
              + `<span class="more-item-top"><span class="more-item-cost">${escapeHtml(hrText)} <b>${escapeHtml(tokText)}</b></span>${hkBadge}</span>`
              + `<span class="more-item-verb">${escapeHtml(verbLabel)}</span>`
              + `<span class="more-item-cmd">${escapeHtml(item.cmd)}</span>`;
            itemBtn.addEventListener('click', () => {
              if (usesCardConfirmation()) {
                focusMobileAction(isBoundaryGroup ? 'boundary' : 'card', item.id);
                return;
              }
              if (item.unaffordable) return;
              moreDrawerOpen = false;
              hideCardInfo();
              stepAction(item.id);
            });
            attachHoverTip(itemBtn, item.id);
            const slot = document.createElement('div');
            slot.className = 'more-card-slot';
            slot.appendChild(itemBtn);
            addCardCodexLink(slot, item);
            gridEl.appendChild(slot);
          }
          groupEl.appendChild(gridEl);
          ui.moreDrawer.appendChild(groupEl);
        };
        renderMoreGroup(t('moreSkillsGroupTitle', { n: moreSkills.length }), moreSkills, false);
        renderMoreGroup(t('moreBoundariesGroupTitle', { n: moreBoundaries.length }), moreBoundaries, true);
      } else {
        ui.moreDrawer.innerHTML = '';
      }
    }
  }

  if (!moreDrawerOpen && deskScrollBeforeDrawer !== null) {
    ui.deskWorld.querySelector('.desk-content').scrollTop = deskScrollBeforeDrawer;
    deskScrollBeforeDrawer = null;
  }

  if (focusedHandAction && !activeMobileSheet && !getActiveDialogEl()) {
    const restoredCard = ui.handCards.querySelector(`.playing-card[data-ga-action="${CSS.escape(focusedHandAction)}"]`);
    if (restoredCard && !restoredCard.disabled && !restoredCard.closest('[hidden]') && !restoredCard.closest('[inert]')) {
      restoredCard.focus({ preventScroll: true });
    }
  }

  // Ship Week v2 (campaign_interceptors): explicit 1-click skip button (`retro_skip`)
  if (ui.retroSkipBar) {
    const skipAct = mission.retroWindow && isCampaignRetro && isPlaying
      ? (actions.retro || []).find((a) => a.id === 'retro_skip')
      : null;
    if (skipAct) {
      ui.retroSkipBar.hidden = false;

      ui.retroSkipBar.innerHTML =
        `<button type="button" class="ga-button tab-btn retro-skip-btn" data-ga-action="retro_skip">${escapeHtml(skipAct.label || t('retroSkipCampaignBtn'))}</button>`;
      const skipBtn = ui.retroSkipBar.querySelector('[data-ga-action="retro_skip"]');
      if (skipBtn) {
        skipBtn.addEventListener('click', () => {
          hideCardInfo();
          stepAction('retro_skip');
        });
      }
    } else {
      ui.retroSkipBar.hidden = true;
      ui.retroSkipBar.innerHTML = '';
    }
  }

  // Mobile M2: optional quick trigger for /retro Replace/Salvage Sheet when Guardrail shelf is full
  let openRetroBtn = ui.objects ? ui.objects.querySelector('#mobile-retro-sheet-trigger') : null;
  if (isMobileM2Viewport() && shelfFull && isPlaying && ui.objects) {
    const ownedCount = (view.synergies || []).length;
    const maxSlotsCount = view.maxRetroSlots || 4;
    if (!openRetroBtn) {
      openRetroBtn = document.createElement('button');
      openRetroBtn.type = 'button';
      openRetroBtn.className = 'rsb-mobile-open-btn';
      openRetroBtn.id = 'mobile-retro-sheet-trigger';
      openRetroBtn.setAttribute('aria-controls', 'retro-salvage-bar');
      openRetroBtn.addEventListener('click', () => {
        soundEngine.playClick();
        openMobileSheet('retro');
        syncDOM();
      });
      ui.objects.appendChild(openRetroBtn);
    }
    openRetroBtn.textContent = t('mobileRetroOpenBtn', { cur: ownedCount, max: maxSlotsCount });
    openRetroBtn.setAttribute('aria-expanded', String(activeMobileSheet === 'retro'));
  } else if (openRetroBtn) {
    openRetroBtn.remove();
  }

  // Round 11 (Q1-A / Q9-A): 4-Slot (or 5-Slot Lena) Shelf Replace / Salvage bar (inline on desktop, unified Bottom Sheet on mobile M2!)
  if (ui.retroSalvageBar) {
    if (shelfFull && isPlaying) {
      ui.retroSalvageBar.hidden = false;
      const owned = view.synergies || [];
      const maxSlotsCount = view.maxRetroSlots || 4;
      const resolvePendingRetroCard = () => {
        if (!pendingRetroReplaceChoice) return null;
        const act = handList.find((a) => a.id === pendingRetroReplaceChoice);
        if (!act) return null;
        if (act.id === 'retro-a' || act.id === 'retro-b' || act.id === 'retro-c') {
          const cIdx = act.id === 'retro-c' ? 2 : (act.id === 'retro-b' ? 1 : 0);
          const chip = (mission.retroChoices || [])[cIdx];
          return { id: act.id, name: (chip && chip.name) || act.cmd || act.id };
        }
        if (act.id === 'retro-log') {
          return { id: act.id, name: t('retroLogCmd') };
        }
        return { id: act.id, name: act.cmd || act.id };
      };
      const pendingCard = resolvePendingRetroCard();
      if (pendingRetroReplaceChoice && !pendingCard) {
        pendingRetroReplaceChoice = null;
      }
      if (isMobileM2Viewport()) {
        const slotsHtml = owned.map((syn, si) =>
          `<button type="button" class="ga-button tab-btn rsb-slot-btn${syn.rarity === 'cursed' ? ' is-cursed' : ''}" data-slot="${si}"${pendingCard ? '' : ' disabled aria-disabled="true"'}>${escapeHtml(t('retroReplaceSlotBtn', { slot: si + 1, name: syn.name }))}</button>`,
        ).join('');
        const titleText = pendingCard
          ? t('retroShelfFullPick', { cur: owned.length, max: maxSlotsCount, name: pendingCard.name })
          : t('mobileRetroPickCardFirst', { cur: owned.length, max: maxSlotsCount });
        ui.retroSalvageBar.innerHTML =
          `<div class="mobile-sheet-grabber" aria-hidden="true"></div>`
          + `<div class="mobile-sheet-head-row">`
          + `<span class="mobile-sheet-title" id="rsb-sheet-title">${escapeHtml(t('mobileRetroSheetTitle', { cur: owned.length, max: maxSlotsCount }))}</span>`
          + `<button type="button" class="mobile-sheet-close" id="rsb-sheet-close" aria-label="${escapeHtml(t('closeBtn'))}">×</button>`
          + `</div>`
          + `<div class="rsb-title">${escapeHtml(titleText)}</div>`
          + `<div class="rsb-slots-scroll">${slotsHtml}</div>`
          + `<div class="rsb-sticky-foot">`
          + `<div class="rsb-salvage-row">`
          + `<button type="button" class="ga-button tab-btn" id="rsb-hours">${escapeHtml(t('retroSalvageHoursBtn'))}</button>`
          + `<button type="button" class="ga-button tab-btn" id="rsb-heal">${escapeHtml(t('retroSalvageHealBtn', { pct: mission.retroSalvageHealPct ?? 15 }))}</button>`
          + `</div>`
          + `<button type="button" class="ga-button tab-btn" id="rsb-cancel">${escapeHtml(t('mobileBackBtn'))}</button>`
          + `</div>`;
        if (pendingCard) {
          ui.retroSalvageBar.querySelectorAll('.rsb-slot-btn').forEach((sb) => {
            sb.addEventListener('click', () => stepAction(pendingCard.id, { replaceSlot: Number(sb.dataset.slot) }));
          });
        }
        const hBtn = ui.retroSalvageBar.querySelector('#rsb-hours');
        const hpBtn = ui.retroSalvageBar.querySelector('#rsb-heal');
        const cancelBtn = ui.retroSalvageBar.querySelector('#rsb-cancel');
        const closeBtn = ui.retroSalvageBar.querySelector('#rsb-sheet-close');
        if (hBtn) hBtn.addEventListener('click', () => stepAction('retro-salvage-hours'));
        if (hpBtn) hpBtn.addEventListener('click', () => stepAction('retro-salvage-heal'));
        const dismissRetroSheet = () => {
          pendingRetroReplaceChoice = null;
          closeMobileSheet({ clearRetro: true });
          syncDOM();
        };
        if (cancelBtn) cancelBtn.addEventListener('click', dismissRetroSheet);
        if (closeBtn) closeBtn.addEventListener('click', dismissRetroSheet);
      } else if (pendingCard) {
        ui.retroSalvageBar.innerHTML =
          `<div class="rsb-title">${escapeHtml(t('retroShelfFullPick', { cur: owned.length, max: maxSlotsCount, name: pendingCard.name }))}</div>`
          + `<div class="rsb-btns">`
          + `<button type="button" class="ga-button tab-btn" id="rsb-cancel">${escapeHtml(t('retroCancelBtn'))}</button>`
          + `<button type="button" class="ga-button tab-btn" id="rsb-hours">${escapeHtml(t('retroSalvageHoursBtn'))}</button>`
          + `<button type="button" class="ga-button tab-btn" id="rsb-heal">${escapeHtml(t('retroSalvageHealBtn', { pct: mission.retroSalvageHealPct ?? 15 }))}</button>`
          + `</div>`;
        const cancelBtn = ui.retroSalvageBar.querySelector('#rsb-cancel');
        const hBtn = ui.retroSalvageBar.querySelector('#rsb-hours');
        const hpBtn = ui.retroSalvageBar.querySelector('#rsb-heal');
        if (cancelBtn) cancelBtn.addEventListener('click', () => { pendingRetroReplaceChoice = null; syncDOM(); });
        if (hBtn) hBtn.addEventListener('click', () => stepAction('retro-salvage-hours'));
        if (hpBtn) hpBtn.addEventListener('click', () => stepAction('retro-salvage-heal'));
      } else {
        ui.retroSalvageBar.innerHTML =
          `<div class="rsb-title">${escapeHtml(t('retroShelfFullHint', { cur: owned.length, max: maxSlotsCount }))}</div>`
          + `<div class="rsb-btns">`
          + `<button type="button" class="ga-button tab-btn" id="rsb-hours">${escapeHtml(t('retroSalvageHoursBtn'))}</button>`
          + `<button type="button" class="ga-button tab-btn" id="rsb-heal">${escapeHtml(t('retroSalvageHealBtn', { pct: mission.retroSalvageHealPct ?? 15 }))}</button>`
          + `</div>`;
        const hBtn = ui.retroSalvageBar.querySelector('#rsb-hours');
        const hpBtn = ui.retroSalvageBar.querySelector('#rsb-heal');
        if (hBtn) hBtn.addEventListener('click', () => stepAction('retro-salvage-hours'));
        if (hpBtn) hpBtn.addEventListener('click', () => stepAction('retro-salvage-heal'));
      }
    } else {
      ui.retroSalvageBar.hidden = true;
      ui.retroSalvageBar.innerHTML = '';
      if (activeMobileSheet === 'retro') closeMobileSheet({ clearRetro: true });
    }
  }

  // Round 11 (Q2-A / Q10-A): Denis's Temptation Hack Card in separate purple pocket!
  if (ui.denisHackPocket) {
    const hack = !mission.retroWindow && isPlaying ? view.denisHack : null;
    ui.denisHackPocket.hidden = !hack;
    if (hack) {
      const S = kernel.S;
      const hackCost = S ? GAME_RULES.tokenCost(S, 'denis_hack') : 0;
      const willTornado = hackCost > 0 && (((S && S.contextK) || 0) + hackCost > resources.riskMax);
      const hpBadge = `<span class="c-pill pill-risk">${escapeHtml(t('denisHackHpBadge', { hp: hack.immediateHpLoss || 10 }))}</span>`;
      const noSBadge = `<span class="c-pill pill-risk">${escapeHtml(t('denisHackNoSBadge'))}</span>`;
      const tornadoBadge = willTornado
        ? `<span class="c-pill pill-tornado">⚡ ${escapeHtml(t('riskTornadoBadge'))}</span>`
        : '';
      const finalWarnKey = hack.finalStageEffect === 'noise'
        ? 'denisHackFinalStageWarn_noise'
        : (hack.finalStageEffect === 'jargon' ? 'denisHackFinalStageWarn_jargon' : 'denisHackFinalStageWarn');
      const finalStageBadge = hack.isFinalStage
        ? `<span class="c-pill pill-tornado dh-final-warn">⚠ ${escapeHtml(t(finalWarnKey))}</span>`
        : '';
      const badgesHtml = `<span class="dh-badges">${hpBadge}${noSBadge}${finalStageBadge}${tornadoBadge}</span>`;
      ui.denisHackPocket.innerHTML =
        `<div class="denis-hack-slot">`
        + `<div class="dh-head">`
        + `<span class="dh-head-title"><span aria-hidden="true">😈 </span>${escapeHtml(t('denisHackStickerHead'))}</span>`
        + `<button type="button" class="c-info-trigger boundary-info-trigger info-disclosure-btn denis-hack-info-trigger" title="${escapeHtml(t('cardInfoBtnTitle'))}" aria-label="${escapeHtml(t('cardInfoBtnAria', { cmd: hack.cmd }))}" aria-expanded="false" aria-controls="card-info">ⓘ</button>`
        + `</div>`
        + `<button type="button" class="ga-button denis-hack-btn" data-ga-action="denis_hack">`
        + `<span class="dh-art" aria-hidden="true"><img src="assets/cards/denis-hack.webp" alt="" loading="lazy" decoding="async"></span>`
        + `<span class="dh-body">`
        + `<span class="dh-left">`
        + `<strong class="dh-cmd">${escapeHtml(hack.cmd)}</strong>`
        + `<span class="dh-gain"><span aria-hidden="true">⚡ </span>${escapeHtml(hack.title)}</span>`
        + `<span class="dh-cost">${escapeHtml(hack.costText)}</span>`
        + `${badgesHtml}`
        + `</span>`
        + `</span>`
        + `</button>`
        + `</div>`;
      const dBtn = ui.denisHackPocket.querySelector('.denis-hack-btn');
      const infoBtn = ui.denisHackPocket.querySelector('.denis-hack-info-trigger');
      if (dBtn) {
        dBtn.addEventListener('click', () => {
          if (isMobileM2Viewport()) {
            focusMobileAction('denis', 'denis_hack');
            return;
          }
          hideCardInfo();
          stepAction('denis_hack');
        });
        dBtn.addEventListener('pointerenter', (e) => {
          showStackHoverPreview('denis_hack');
          if (!canUseHoverTooltip(e)) return;
          const payload = buildDenisHackDisclosurePayload(hack);
          if (payload) showCustomInfo(payload, dBtn, { pin: false, anchorMeta: { type: 'denis-hack' } });
        });
        dBtn.addEventListener('pointerleave', () => {
          clearStackHoverPreview();
          if (!infoPinned && infoOwner === dBtn) hideCardInfo();
        });
        dBtn.addEventListener('blur', () => {
          clearStackHoverPreview();
          if (!infoPinned && infoOwner === dBtn) hideCardInfo();
        });
      }
      if (infoBtn) {
        bindDisclosureTrigger(infoBtn, () => buildDenisHackDisclosurePayload(hack), { type: 'denis-hack' });
      }
    } else {
      ui.denisHackPocket.innerHTML = '';
    }
  }

  // Phase Boundary Panel (/clear, /handoff, Subagent, /compact) + Mobile M2 triggers
  const hasClearBoundary = (actions.boundaries || []).some((b) => b.id === 'clear' && b.affordable !== false && !b.unaffordable);
  if (ui.mobileClearSelect) {
    const showClearBtn = Boolean(!isFocusedTable && isMobileM2Viewport() && isPlaying && hasClearBoundary);
    ui.mobileClearSelect.hidden = !showClearBtn;
    ui.mobileClearSelect.setAttribute('aria-label', t('mobileClearSelectAria'));
  }
  if (ui.mobilePhaseTrigger) {
    const showPhaseBtn = Boolean(!isFocusedTable && isMobileM2Viewport() && isPlaying && actions.boundaries.length > 0);
    ui.mobilePhaseTrigger.hidden = !showPhaseBtn;
    if (showPhaseBtn) {
      ui.mobilePhaseTrigger.textContent = t('mobilePhaseTrigger', { n: actions.boundaries.length });
      ui.mobilePhaseTrigger.classList.toggle('is-urgent', resources.zone.id !== 'smart');
      ui.mobilePhaseTrigger.setAttribute('aria-expanded', String(activeMobileSheet === 'boundaries'));
    }
  }
  ui.boundaryControls.innerHTML = '';
  if (ui.inspRestKeys) {
    if (isFocusedTable) {
      const boundaryKeys = (actions.boundaries || []).filter(({ id }) => BOUNDARY_HOTKEY[id])
        .map(({ id, cmd }) => id === 'clear' ? t('deckClear') : `${BOUNDARY_HOTKEY[id]} ${cmd}`);
      ui.inspRestKeys.innerHTML = [
        t('deckPlay', { n: handList.length }),
        !ui.moreActionsWrap.hidden && t('deckMore'),
        ...boundaryKeys,
        t(moreDrawerOpen ? 'deckClose' : 'deckMenu'),
      ].filter(Boolean).map(label => {
        const [key, ...action] = label.split(' ');
        return `<span><kbd>${escapeHtml(key)}</kbd> ${escapeHtml(action.join(' '))}</span>`;
      }).join(' · ');
    } else {
      const bKeys = (actions.boundaries || []).map((b) => BOUNDARY_HOTKEY[b.id]).filter(Boolean);
      ui.inspRestKeys.textContent = bKeys.length
        ? `1–5 · ${bKeys.join('/')} · Esc`
        : '1–5 · Esc';
    }
  }
  if (activeModal === 'guide') {
    syncGuideCurrentRoute(view);
  }
  if (isFocusedTable) {
    if (ui.phaseTree) ui.phaseTree.hidden = true;
    return;
  }
  if (actions.boundaries.length < 2) {
    ui.phaseTree.hidden = true;
  } else {
    ui.phaseTree.hidden = false;
    const unlockedNames = actions.boundaries.map((b) => b.cmd).join(' → ');
    ui.phaseTree.textContent = t('phaseTreeContinue', { list: unlockedNames });
  }
  if (!actions.boundaries.length) {
    ui.boundaryControls.innerHTML = `<div class="phase-empty">${escapeHtml(t('phaseEmpty'))}</div>`;
  } else {
    for (const b of actions.boundaries) {
      const slot = document.createElement('div');
      slot.className = 'boundary-slot';
      slot.dataset.boundaryId = b.id;

      const isUnaffordable = b.affordable === false || Boolean(b.unaffordable);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ga-button phase-switch is-${b.id}`;
      btn.dataset.gaAction = b.id;
      btn.dataset.boundary = b.id;
      btn.disabled = !isPlaying || isUnaffordable;

      const isHinted = !isUnaffordable && recHintId === b.id;
      const isDilemma = !mission.retroWindow && !isUnaffordable && dilemmaActionIds.has(b.id);
      const isNew = !mission.retroWindow && Boolean(b.isNew);
      const willTornado = Boolean(!mission.retroWindow && !isUnaffordable && b.willTornado);
      const bPreview = (!mission.retroWindow && !isUnaffordable && kernel.S)
        ? predictActionContextPreview(kernel.S, b.id)
        : null;
      const bHasExact = Boolean(
        bPreview
        && typeof bPreview.nextK === 'number'
        && (!bPreview.stageChanged || bPreview.sameBoard),
      );
      const bAfterK = bHasExact ? bPreview.nextK : Math.max(0, resources.contextK + (b.tokenCost || 0));
      const bAfterZone = (bHasExact && bPreview.zone)
        ? bPreview.zone
        : (bAfterK > resources.riskMax ? 'dumb' : bAfterK > resources.smartMax ? 'risk' : 'smart');
      const isBoundaryRelief = !mission.retroWindow && !isUnaffordable && !willTornado && (
        (bHasExact && bPreview.deltaK < 0)
        || (resources.zone.id !== 'smart' && bAfterZone === 'smart')
      );
      if (isUnaffordable) btn.classList.add('is-unaffordable');
      if (isHinted) btn.classList.add('hinted');
      if (isDilemma) btn.classList.add('is-dilemma');
      if (isNew) btn.classList.add('is-new');
      if (willTornado) btn.classList.add('risk-hot');
      if (isBoundaryRelief) {
        btn.classList.add('forecast-relief');
        btn.dataset.relief = '1';
        btn.dataset.forecastK = String(bAfterK);
      }

      const BOUNDARY_SHORT_KEY = {
        clear: 'pb_short_clear',
        handoff: 'pb_short_handoff',
        subagent: 'pb_short_subagent',
        compact: 'pb_short_compact',
      };
      const shortKey = BOUNDARY_SHORT_KEY[b.id];
      const isDefaultLabel = !b.label || b.label === t(`act_${b.id}_ru`);
      let subLabel = (isDefaultLabel && shortKey && dict[shortKey]) ? t(shortKey) : (b.label || t(`act_${b.id}_ru`));
      if (mission.retroWindow && b.id === 'clear') {
        subLabel = getRetroClearLabel(mission);
      } else if (b.tokenCost > 0) {
        subLabel = `${subLabel} +${b.tokenCost}k`;
      }

      const costText = b.hourCost === 0 ? t('freeCost') : formatUnit(currentLocale, 'hour', b.hourCost);
      const costClass = `${b.hourCost === 0 ? 'p-cost is-free' : 'p-cost'}${isBoundaryRelief ? ' cost-relief' : ''}`;
      const newBadgeHtml = isNew ? `<span class="c-pill pill-new">${escapeHtml(t('newBadge'))}</span>` : '';
      const unaffordableBadgeHtml = isUnaffordable
        ? `<span class="c-pill pill-tornado">${escapeHtml(t('cardUnaffordable'))}</span>`
        : '';
      const tornadoBadgeHtml = willTornado
        ? `<span class="c-pill pill-tornado">⚡ ${escapeHtml(t('riskTornadoBadge'))}</span>`
        : '';

      const boundaryForecast = !mission.retroWindow
        ? buildActionForecast(b.id)
        : (b.id === 'clear'
          ? {
            zone: (mission.retroCleared || !(mission.retroChoices && mission.retroChoices.length)) ? 'dumb' : 'risk',
            text: getRetroClearLabel(mission),
          }
          : null);
      const boundaryForecastHtml = boundaryForecast && boundaryForecast.text
        ? `<span class="p-forecast is-${escapeHtml(boundaryForecast.zone || 'smart')}">${escapeHtml(boundaryForecast.text)}</span>`
        : '';

      btn.innerHTML =
        `<span class="pb-led-strip" aria-hidden="true"></span>`
        + `<span class="pb-body">`
        + `<span class="p-head">`
        + `<span class="p-left"><span class="c-cmd">${escapeHtml(b.cmd)}</span><span class="hk-pill">${BOUNDARY_HOTKEY[b.id] || ''}</span></span>`
        + `<span class="p-right"><span class="${costClass}">${escapeHtml(costText)}</span></span>`
        + `</span>`
        + `<span class="p-meta">${unaffordableBadgeHtml}${newBadgeHtml}${tornadoBadgeHtml}<span class="c-ru">${escapeHtml(subLabel)}</span></span>`
        + boundaryForecastHtml
        + `</span>`;

      btn.addEventListener('click', () => {
        if (isUnaffordable) return;
        hideCardInfo();
        stepAction(b.id);
      });
      attachHoverTip(btn, b.id);
      slot.appendChild(btn);

      if (dict[`learn_${b.id}_when`]) {
        slot.appendChild(createInfoTriggerButton(b.id, b.cmd, 'boundary-info-trigger'));
      }

      ui.boundaryControls.appendChild(slot);
    }
  }
}

function updateEndScrollHint() {
  if (!ui.endScrollHint || !ui.endBodyScroll || ui.end.hidden) return;
  const hasMore = ui.endBodyScroll.scrollHeight - ui.endBodyScroll.clientHeight - ui.endBodyScroll.scrollTop > 18;
  ui.endScrollHint.hidden = !hasMore;
}

function renderEndModal(view) {
  const S = kernel.S;
  const { status, resources, campaign, run, daily, boss, synergies, tomorrowPlan, feedback, trail, rank, epilogueTeamFates } = view;
  const shouldShow = status !== 'playing' && !activeComic && activeModal === null;
  ui.end.hidden = !shouldShow;

  if (!shouldShow) {
    endWasVisible = false;
    return;
  }

  const won = status === 'won';
  const isDaily = Boolean(daily && daily.active);
  const isBoss = Boolean(boss && boss.active);
  const isRun = Boolean(run && run.active);
  const overtimeStopped = Boolean(isRun && !won && (run.overtimeStopped || run.victoryLocked));
  const effectiveWin = won || overtimeStopped;
  const isShipWeekEnd = !isBoss && !isDaily && !isRun;
  const fold = $('#plan-fold');
  fold.hidden = isBoss;
  fold.classList.toggle('can-fold', isShipWeekEnd && !won);
  if (!endWasVisible || effectiveWin) fold.open = !(isShipWeekEnd && !won);
  $('#next-modes').hidden = true;
  ui.endDailyBtn.removeAttribute('data-primary');
  ui.end.classList.toggle('lost', !effectiveWin);
  ui.end.classList.toggle('is-boss-win', Boolean(isBoss && won));
  ui.end.classList.toggle('is-boss-defeat', Boolean(isBoss && !won));
  ui.end.classList.toggle('is-ship-week-v2', isShipWeekEnd);

  const setEndHeadSummary = (rankGlyph, metrics, { factual = false, stampSub = '', stampCode = '' } = {}) => {
    if (ui.endRankStamp) {
      ui.endRankStamp.classList.toggle('is-factual', Boolean(factual));
      if (factual) {
        ui.endRankStamp.dataset.rank = String(stampCode || 'SHIPPED').toUpperCase();
        ui.endRankStamp.innerHTML =
          `<span class="end-stamp-main">${escapeHtml(String(rankGlyph || ''))}</span>`
          + (stampSub ? `<span class="end-stamp-sub">${escapeHtml(String(stampSub))}</span>` : '');
      } else {
        const normalized = String(rankGlyph || 'C').toUpperCase();
        ui.endRankStamp.textContent = normalized;
        ui.endRankStamp.dataset.rank = normalized;
      }
    }
    if (ui.endHeadMetrics) {
      ui.endHeadMetrics.innerHTML = (metrics || [])
        .map((m) => `<span class="end-head-metric"><span>${escapeHtml(m.label)}</span><strong>${escapeHtml(m.value)}</strong></span>`)
        .join('');
    }
  };

  // Reset Round 11 optional end blocks before filling per mode
  if (ui.restartBtn) ui.restartBtn.hidden = false;
  if (ui.endTeamFates) { ui.endTeamFates.hidden = true; ui.endTeamFates.innerHTML = ''; }
  if (ui.bossCertBox) { ui.bossCertBox.hidden = true; ui.bossCertBox.innerHTML = ''; }
  if (ui.endDuelVerdict) { ui.endDuelVerdict.hidden = true; ui.endDuelVerdict.innerHTML = ''; }
  if (ui.endViralBar) {
    const showViral = effectiveWin && !(isShipWeekEnd && campaign && campaign.startStage > 1);
    ui.endViralBar.hidden = !showViral;
    if (ui.endSharePngBtn) ui.endSharePngBtn.hidden = !showViral;
    if (ui.endDuelBtn) ui.endDuelBtn.hidden = !(effectiveWin && (isDaily || isRun));
  }

  // Duel verdict comparison when playing a colleague's ?challenge=<base64> or ?duel=<base64>
  if (ui.endDuelVerdict && activeDuelChallenge) {
    const verdict = buildDuelVerdictData(activeDuelChallenge, view, currentLocale);
    if (verdict.visible) {
      ui.endDuelVerdict.hidden = false;
      const verdictClass = verdict.outcome === 'beat'
        ? 'is-beat'
        : verdict.outcome === 'draw'
          ? 'is-draw'
          : 'is-behind';
      ui.endDuelVerdict.className = `end-duel-verdict ${verdictClass}`;
      ui.endDuelVerdict.dataset.outcome = verdict.outcome || 'behind';
      ui.endDuelVerdict.textContent = verdict.text;
      if (verdict.validFinish && unlockTrophy('duel_challenger')) {
        if (!lastRunEarnedTrophies.includes('duel_challenger')) {
          lastRunEarnedTrophies.push('duel_challenger');
        }
        syncUnseenTrophiesUI();
      }
    }
  }

  // Newly unlocked trophies banner on end screen (visible across all modes)
  if (ui.endTrophiesBox) {
    if (lastRunEarnedTrophies.length > 0) {
      ui.endTrophiesBox.hidden = false;
      const itemsHtml = lastRunEarnedTrophies.map((id) => {
        return `<li class="end-trophy-item"><span class="end-trophy-lead"><img class="end-trophy-art" src="assets/trophies/${escapeHtml(id)}.webp" alt="" loading="lazy" decoding="async" width="24" height="24"><strong>${escapeHtml(t(`trophy_${id}_title`))}</strong></span><span class="end-trophy-reward">— ${escapeHtml(t(`trophy_${id}_reward`))}</span></li>`;
      }).join('');
      ui.endTrophiesBox.innerHTML =
        `<div class="end-trophies-head">`
        + `<span class="end-trophies-title">🏆 ${escapeHtml(t('endTrophiesTitle'))}</span>`
        + `</div>`
        + `<ul class="end-trophies-list">${itemsHtml}</ul>`
        + `<button type="button" class="ga-button tab-btn" id="end-trophies-btn">${escapeHtml(t('endTrophiesBtn'))}</button>`;
      const openBtn = ui.endTrophiesBox.querySelector('#end-trophies-btn');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          soundEngine.playClick();
          setModal('trophies');
        });
      }
    } else {
      ui.endTrophiesBox.hidden = true;
      ui.endTrophiesBox.innerHTML = '';
    }
  }

  // Secret Boss Fighting Arena End Screen (Round 08 + Round 11 JSON Certificate)
  if (isBoss) {
    renderTomorrowPlanInto(ui.tomorrowPlanBox, null);
    ui.dailyShareBox.hidden = true;
    renderPortraitInto(ui.endPortrait, 'matt', won ? 'approve' : 'boss');
    ui.endSeal.textContent = t(won ? 'boss_end_seal_win' : 'boss_end_seal_lose');
    ui.endTitle.textContent = won ? t('bossEndWinTitle') : t('bossEndLoseTitle');
    ui.endArchetype.hidden = false;
    ui.endArchetype.textContent = won
      ? t('boss_end_sub_win')
      : t('boss_end_sub_lose', { round: boss.round, hp: boss.bossHp });
    ui.endCause.textContent = won ? t('bossEndWinCause') : t('bossEndLoseCause');
    ui.endFacts.hidden = false;
    ui.endFacts.innerHTML = [
      t('boss_end_fact_rounds', { rounds: boss.round, maxCombo: boss.maxCombo }),
      t(won ? 'boss_end_fact_win' : 'boss_end_fact_lose'),
    ].map((f) => `<li>${escapeHtml(f)}</li>`).join('');
    if (won && boss.certificateJson && ui.bossCertBox) {
      ui.bossCertBox.hidden = false;
      ui.bossCertBox.innerHTML =
        `<div class="boss-cert-head"><span>${escapeHtml(t('boss_cert_box_head'))}</span></div>`
        + `<pre class="boss-cert-pre">${escapeHtml(boss.certificateJson)}</pre>`
        + `<button type="button" class="ga-button codex-copy-btn" id="boss-cert-copy-btn">${escapeHtml(t('bossCertCopyBtn'))}</button>`;
      const cb = ui.bossCertBox.querySelector('#boss-cert-copy-btn');
      if (cb) {
        cb.addEventListener('click', async () => {
          soundEngine.playClick();
          const ok = await copyToClipboard(boss.certificateJson);
          cb.textContent = ok ? t('bossCertCopied') : t('copyFailedBtn');
          setTimeout(() => { cb.textContent = t('bossCertCopyBtn'); }, 2200);
        });
      }
    }
    const bossRank = (view.rank && view.rank.rank) || (won ? 'S' : 'C');
    const bossScore = Math.round((view.rank && view.rank.score) ?? campaign.score ?? 0);
    setEndHeadSummary(bossRank, [
      { label: t('boss_tally_score'), value: String(bossScore) },
      { label: t('boss_tally_max_combo'), value: `×${boss.maxCombo}` },
    ]);
    ui.tally.innerHTML =
      `<div class="tally-item">${escapeHtml(t('boss_tally_rank'))}<strong>${escapeHtml(bossRank)}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('boss_tally_score'))}<strong>${escapeHtml(String(bossScore))}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('boss_tally_bot_hp'))}<strong>${escapeHtml(String(boss.playerHp))}/${escapeHtml(String(boss.playerMaxHp))}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('boss_tally_matt_hp'))}<strong>${escapeHtml(String(boss.bossHp))}/${escapeHtml(String(boss.bossMaxHp))}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('boss_tally_max_combo'))}<strong>×${escapeHtml(String(boss.maxCombo))}</strong></div>`;
    ui.endDebrief.innerHTML = '';

    ui.endBossBtn.hidden = true;
    ui.endDailyBtn.hidden = false;
    ui.endArchiveBtn.hidden = true;
    ui.endFreeRunBtn.hidden = false;
    ui.endFreeRunBtn.textContent = t('toFreeRunCta');
    ui.endCodexBtn.hidden = false;
    ui.endSameSeedBtn.hidden = true;
    ui.watchEpilogueBtn.hidden = !won;
    ui.watchEpilogueBtn.textContent = t('bossWatchTwistBtn');
    ui.retryLevelBtn.hidden = true;
    ui.endResumeCampaignBtn.hidden = false;
    ui.endResumeCampaignBtn.textContent = t('runToCampaignBtn');
    ui.restartBtn.textContent = t('bossEndReplayBtn');

    if (!endWasVisible) {
      endWasVisible = true;
      if (ui.endBodyScroll) ui.endBodyScroll.scrollTop = 0;
      ui.end.scrollTop = 0;
      const primary = ui.end.querySelector('button[data-primary]:not([hidden])') || ui.end.querySelector('button:not([hidden])');
      if (primary) primary.focus({ preventScroll: true });
    }
    requestAnimationFrame(updateEndScrollHint);
    return;
  }

  // Personal «План на завтра» / Tomorrow's Plan on BOTH victory (incl. locked Overtime stop) and defeat in ALL 3 modes!
  const activePlanPolicy = kernel.S ? getModePolicy(kernel.S) : MODE_POLICIES.ship_week_v2;
  const localizedPlan = buildTomorrowPlan(kernel.S, currentLocale, activePlanPolicy);
  renderTomorrowPlanInto(ui.tomorrowPlanBox, localizedPlan);
  ui.endBossBtn.hidden = true;
  ui.endBossBtn.removeAttribute('data-primary');
  ui.restartBtn.setAttribute('data-primary', '');
  ui.watchEpilogueBtn.textContent = t('watchEpilogueBtn');

  // Daily Grill End Screen (with 3-line spoiler-free Share Card!)
  if (isDaily) {
    renderPortraitInto(ui.endPortrait, won ? 'matt' : (feedback.cause === 'tornado' ? 'bot' : 'matt'), won ? 'approve' : (feedback.cause === 'tornado' ? 'tornado' : 'skeptic'));
    ui.endSeal.textContent = won ? t('dailyEndSealWon', { n: daily.dayNumber }) : t('dailyEndSealLost', { n: daily.dayNumber });
    ui.endTitle.textContent = won ? t('dailyWonTitle', { n: daily.dayNumber }) : t('dailyLostTitle', { n: daily.dayNumber });
    ui.endArchetype.hidden = false;
    ui.endArchetype.textContent = t('dailyEndArchetype', { date: daily.dateStr, mod: daily.modifier.title });
    ui.endCause.textContent = won
      ? t('dailyEndCauseWon')
      : (feedback.cause === 'tornado' ? t('causeTornado') : feedback.cause === 'deadline' ? t('dailyEndCauseDeadline', { cur: daily.stagesCleared + 1, total: daily.totalStages }) : t('causeRepoHealth'));
    ui.endFacts.hidden = true;
    ui.endFacts.innerHTML = '';

    const dailyRank = (rank && rank.rank) || (won ? 'A' : 'C');
    setEndHeadSummary(dailyRank, [
      { label: t('tallyStages'), value: `${daily.stagesCleared}/${daily.totalStages}` },
      { label: t('meterRepoHealth'), value: `${resources.repoHealth}%` },
    ]);
    const safeDailyStages = toSafeNonNegInt(daily.stagesCleared);
    const safeDailyTotal = toSafeNonNegInt(daily.totalStages);
    const safeDailyPeak = toSafeNonNegInt(daily.peakContextK);
    const safeDailyTornado = toSafeNonNegInt(daily.tornadoCount);
    const safeDailyHealth = toSafeNonNegInt(resources.repoHealth);
    ui.tally.innerHTML =
      `<div class="tally-item">${escapeHtml(t('tallyStages'))}<strong>${escapeHtml(`${safeDailyStages}/${safeDailyTotal}`)}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyPeakContext'))}<strong>${escapeHtml(`${safeDailyPeak}k`)}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyTornado'))}<strong>${escapeHtml(String(safeDailyTornado))}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('meterRepoHealth'))}<strong>${escapeHtml(`${safeDailyHealth}%`)}</strong></div>`;

    const shareUrl = `${location.origin}${location.pathname}?mode=daily&date=${daily.dateStr}`;
    const shareText = buildDailyShareText(S, shareUrl, currentLocale);
    refreshDailyStreakForToday();
    ui.dailyShareBox.hidden = false;
    ui.dailyEndStreak.textContent = t('dailyEndStreak', {
      days: formatUnit(currentLocale, 'day', dailyHistory.streak),
      wins: dailyHistory.wins,
    });
    ui.dailySharePreview.textContent = shareText;
    ui.dailyShareCopyBtn.dataset.shareText = shareText;
    ui.dailyShareCopyBtn.textContent = t('dailyShareCopyBtn');

    renderDebriefInto(ui.endDebrief, S, { useFullRunLog: true });

    ui.endDailyBtn.hidden = true;
    ui.endArchiveBtn.hidden = !hasTrophy('daily_streak_3');
    ui.endArchiveBtn.textContent = t('openDailyArchiveBtn');
    ui.endFreeRunBtn.hidden = false;
    ui.endFreeRunBtn.textContent = t('toFreeRunCta');
    ui.endCodexBtn.hidden = false;
    ui.endSameSeedBtn.hidden = true;
    ui.watchEpilogueBtn.hidden = true;
    ui.retryLevelBtn.hidden = true;
    ui.endResumeCampaignBtn.hidden = false;
    ui.endResumeCampaignBtn.textContent = t('runToCampaignBtn');
    ui.restartBtn.textContent = t('dailyReplayBtn');

    if (!endWasVisible) {
      endWasVisible = true;
      if (ui.endBodyScroll) ui.endBodyScroll.scrollTop = 0;
      ui.end.scrollTop = 0;
      const primary = ui.end.querySelector('button[data-primary]:not([hidden])') || ui.end.querySelector('button:not([hidden])');
      if (primary) primary.focus({ preventScroll: true });
    }
    requestAnimationFrame(updateEndScrollHint);
    return;
  }

  ui.dailyShareBox.hidden = true;

  if (run.active) {
    const daysDone = (run.completedNodes || []).length;
    const otCleared = typeof run.overtimeCleared === 'number'
      ? run.overtimeCleared
      : ((run.mapDays || []).some((d) => d && (d.overtimeDay || 0) > 0)
        ? (run.mapDays || []).filter((d) => d && d.completed && (d.overtimeDay || 0) > 0).length
        : Math.max(0, daysDone - 5));
    const daysDoneFmt = formatUnit(currentLocale, 'day', daysDone);
    const bestDaysFmt = formatUnit(currentLocale, 'day', Math.max(daysDone, runRecord.bestDays));
    renderPortraitInto(
      ui.endPortrait,
      effectiveWin ? 'matt' : (feedback.cause === 'tornado' ? 'bot' : 'matt'),
      effectiveWin ? 'approve' : (feedback.cause === 'tornado' ? 'tornado' : 'skeptic'),
    );
    ui.endSeal.textContent = won
      ? (otCleared > 0 ? t('runEndSealOvertime', { days: daysDoneFmt.toUpperCase() }) : t('runEndSealWon'))
      : (overtimeStopped ? t('runEndSealOvertimeStop', { n: run.day }) : t('runEndSealLost', { n: run.day }));
    ui.endTitle.textContent = won
      ? t('runWonTitle')
      : (overtimeStopped ? t('runOvertimeStopTitle', { n: run.day }) : t('runLostTitle'));
    ui.endArchetype.hidden = false;
    ui.endArchetype.textContent = t('runEndArchetype', { seed: run.seed, days: bestDaysFmt });

    if (won) {
      ui.endCause.textContent = otCleared > 0
        ? t('runEndCauseOvertime', { days: formatUnit(currentLocale, 'day', otCleared) })
        : t('runEndCauseWon');
    } else {
      const causeMap = {
        tornado: t('causeTornado'),
        misalignment: t('causeMisalignment'),
        deadline: t('runEndCauseDeadline', { n: run.day }),
        repoHealth: t('causeRepoHealth'),
      };
      const rawCause = causeMap[feedback.cause] || t('causeRepoHealth');
      ui.endCause.textContent = overtimeStopped
        ? t('runEndCauseOvertimeStop', { reason: rawCause })
        : rawCause;
    }

    const synNames = (synergies || []).map((s) => s.name);
    ui.endFacts.hidden = false;
    ui.endFacts.innerHTML = [
      otCleared > 0
        ? t('runEndFactNodesOt', { days: daysDoneFmt, ot: formatUnit(currentLocale, 'day', otCleared) })
        : t('runEndFactNodes', { days: daysDoneFmt }),
      synNames.length ? t('runEndFactSynergies', { list: synNames.join(', ') }) : t('runEndFactNoSynergies'),
      t('runEndFactRecord', { days: bestDaysFmt, seed: runRecord.bestSeed || run.seed }),
    ].map((f) => `<li>${escapeHtml(f)}</li>`).join('');

    const runRank = (rank && rank.rank) || (effectiveWin ? 'A' : 'C');
    setEndHeadSummary(runRank, [
      { label: t('tallyDaysCleared'), value: daysDoneFmt },
      { label: t('meterRepoHealth'), value: `${resources.repoHealth}%` },
    ]);
    ui.tally.innerHTML =
      `<div class="tally-item">${escapeHtml(t('tallyDaysCleared'))}<strong>${escapeHtml(daysDoneFmt)}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('meterRepoHealth'))}<strong>${escapeHtml(`${toSafeNonNegInt(resources.repoHealth)}%`)}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyRetroSynergies'))}<strong>${escapeHtml(String((synergies || []).length))}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyRunSeed'))}<strong>#${escapeHtml(String(run.seed))}</strong></div>`;

    renderDebriefInto(ui.endDebrief, S, { useFullRunLog: true });

    ui.endDailyBtn.hidden = false;
    ui.endArchiveBtn.hidden = true;
    ui.endFreeRunBtn.hidden = true;
    ui.endCodexBtn.hidden = false;
    ui.endSameSeedBtn.hidden = false;
    ui.endSameSeedBtn.textContent = t('runSameSeedBtn', { seed: run.seed });
    ui.watchEpilogueBtn.hidden = true;
    ui.retryLevelBtn.hidden = true;
    ui.endResumeCampaignBtn.hidden = false;
    ui.endResumeCampaignBtn.textContent = t('runToCampaignBtn');
    ui.restartBtn.textContent = t('runNewSeedBtn');

    if (!endWasVisible) {
      endWasVisible = true;
      if (ui.endBodyScroll) ui.endBodyScroll.scrollTop = 0;
      ui.end.scrollTop = 0;
      const primary = ui.end.querySelector('button[data-primary]:not([hidden])') || ui.end.querySelector('button:not([hidden])');
      if (primary) primary.focus({ preventScroll: true });
    }
    requestAnimationFrame(updateEndScrollHint);
    return;
  }

  ui.endSameSeedBtn.hidden = true;
  ui.restartBtn.hidden = false;
  const partialWeek = campaign.startStage > 1;
  const stageRetries = toSafeNonNegInt(campaign.stageRetries);
  const weekL1 = toSafeNonNegInt(campaign.symptomHintsUsed);
  const weekL2 = toSafeNonNegInt(campaign.directHintsUsed);
  const stageL1 = toSafeNonNegInt(view.mission && view.mission.symptomHintsUsed);
  const stageL2 = toSafeNonNegInt(view.mission && view.mission.directHintsUsed);
  const autonomyFor = (l1, l2) => (l2 > 0
    ? t('autonomy_l2_used', { n: l2 })
    : (l1 > 0 ? t('autonomy_l1_only', { k: l1 }) : t('autonomy_no_hints')));

  const peakK = toSafeNonNegInt(campaign.peakContextK ?? S.peakTokens ?? resources.contextK);
  const peakStage = campaign.peakContextStage;
  const stagePeakK = toSafeNonNegInt((view.mission && view.mission.stagePeakTokens) ?? resources.contextK);
  const stageHoursLost = toSafeNonNegInt(view.mission && view.mission.stageHoursLostOnMistakes);
  const stageBounces = toSafeNonNegInt(view.mission && view.mission.stageReviewBounces);
  const riskEntries = toSafeNonNegInt(trail && trail.riskZoneEntries);
  const riskBuilds = toSafeNonNegInt(trail && trail.riskBuilds);
  const tornadoHits = toSafeNonNegInt(trail && trail.tornadoHits);
  const reviewBounces = toSafeNonNegInt(trail && trail.reviewBounces);
  const intercepts = toSafeNonNegInt(trail && trail.guardrailIntercepts);
  const installedCount = (synergies || []).length;

  if (won) {
    const ep = campaign.epilogue;
    renderPortraitInto(ui.endPortrait, ep ? ep.speaker : 'lena', ep ? ep.emotion : 'happy');
    ui.endSeal.textContent = t('endSealCampaignWon');
    ui.endTitle.textContent = t('wonTitle');

    if (ep && !partialWeek) {
      ui.endArchetype.hidden = false;
      ui.endArchetype.textContent = t('endArchetypeLine', { title: ep.title, badge: ep.badge });
      ui.endCause.textContent = ep.summary;
    } else {
      ui.endArchetype.hidden = true;
      ui.endCause.textContent = partialWeek ? t('lateStartFinish', {n:campaign.startStage}) : t('causeWin');
    }

    if (!partialWeek) {
      // 3 concrete factual takeaways (#end-facts) without duplicating raw #tally numbers
      const contextFact = riskEntries === 0
        ? t('endFactContextClean')
        : (riskBuilds === 0
          ? t('endFactContextClearedBeforeCode', { e: riskEntries })
          : t('endFactContextRiskBuilds', { b: riskBuilds, r: reviewBounces }));

      const interceptCounts = (trail && trail.guardrailInterceptCounts && typeof trail.guardrailInterceptCounts === 'object')
        ? trail.guardrailInterceptCounts
        : {};
      const interceptedFiles = Object.entries(interceptCounts)
        .filter(([, cnt]) => Number(cnt) > 0)
        .map(([id]) => CAMPAIGN_RETRO_FILE_BY_ID[id] || id);
      const installedFiles = (synergies || [])
        .map((s) => s.envFile || CAMPAIGN_RETRO_FILE_BY_ID[s.id] || s.name)
        .filter(Boolean);
      const guardrailFact = interceptedFiles.length > 0
        ? t('endFactGuardrailsIntercepted', { files: interceptedFiles.join(', ') })
        : (installedFiles.length > 0
          ? t('endFactGuardrailsInstalled', { files: installedFiles.join(', ') })
          : t('endFactGuardrailsNone'));

      const hygieneFact = t(GAME_RULES.getEndHygieneFactKey(S));

      ui.endFacts.hidden = false;
      const saving = trail?.bestSaving;
      const highlight = saving?.origin
        ? t('bestSaving', { ...saving, file: CAMPAIGN_RETRO_FILE_BY_ID[saving.chipId] })
        : S.runLog?.some(e => e.action === 'glossary_precise' && e.ok) && S.runLog.some(e => e.consequence?.key === 'notice_glossary_proof_clean_v2')
          ? t('bestGlossary') : guardrailFact;
      const { title, desc } = getDailyInfo(getTodayDateStr(), currentLocale).modifier;
      $('#next-modes').hidden = false;
      $('#next-modes').innerHTML = illustratedNotes([
        { art: getCodexCardArtPath('grill'), title: t('nextDaily', { title }), text: desc },
        { art: 'assets/run-map/wayfinder_epic.webp', title: t('nextFree'), text: t('nextFreeDesc') },
        { art: 'assets/run-map/product_feature.webp', title: t('nextReplay'), text: t('nextReplayDesc') },
      ]);
      ui.endFacts.innerHTML = [highlight, contextFact, hygieneFact]
        .map((f) => `<li>${escapeHtml(f)}</li>`)
        .join('');

      // 4-line Fallout team fates + diegetic [eval] Dark Matt teaser + inline epilogue comic link
      if (ui.endTeamFates && Array.isArray(epilogueTeamFates)) {
        ui.endTeamFates.hidden = false;
        ui.endTeamFates.innerHTML =
          `<div class="fates-title">${escapeHtml(t('epilogueTeamFatesTitle'))}</div>`
          + `<div class="fates-grid">`
          + epilogueTeamFates.map((f) => `<div class="fate-item">`
            + `<img src="assets/characters/${f.speaker}-${PORTRAIT_FALLBACK_EMOTIONS[f.speaker][0]}.webp" alt="">`
            + `<div><strong>${escapeHtml(t(`speaker_${f.speaker}`))}:</strong> ${escapeHtml(f.text)}</div></div>`).join('')
          + `</div>`
          + `<div class="eval-glitch-line">${escapeHtml(t('epilogueEvalGlitchLine'))}</div>`
          + `<button type="button" class="end-inline-link" id="end-epilogue-comic-btn">${escapeHtml(t('watchEpilogueBtn'))}</button>`;
        const comicLink = ui.endTeamFates.querySelector('#end-epilogue-comic-btn');
        if (comicLink) {
          comicLink.addEventListener('click', () => {
            soundEngine.playClick();
            const arch = ep ? ep.id : 'architect';
            openComicStrip('strip_victory_epilogue', { archetypeId: arch, isRewatch: true });
          });
        }
      }
    } else {
      ui.endFacts.hidden = false;
      ui.endFacts.textContent = t('fullWeekRewards');
    }
  } else {
    renderPortraitInto(ui.endPortrait, feedback.cause === 'tornado' ? 'bot' : 'matt', feedback.cause === 'tornado' ? 'tornado' : 'skeptic');
    ui.endSeal.textContent = t('endSealStageLost', { n: campaign.stageNum });
    ui.endTitle.textContent = t('lostTitle');
    ui.endArchetype.hidden = true;
    ui.endFacts.hidden = true;
    ui.endFacts.innerHTML = '';
    const causeMap = {
      tornado: t('causeTornado'),
      misalignment: t('causeMisalignment'),
      deadline: t('causeDeadline', { n: campaign.stageNum }),
      repoHealth: t('causeRepoHealth'),
    };
    ui.endCause.textContent = causeMap[feedback.cause] || t('causeDeadline', { n: campaign.stageNum });
    const errors = (view.debrief?.entries || []).filter(e => e.hoursLost && !e.rolledBack);
    const decision = errors.find(e => ['specUnneeded', 'ticketsRepeated', 'needSpecFirst'].includes(e.notice)) || errors[0];
    if (decision) {
      const reason = decision.notice === 'needSpecFirst' ? t('earlySlices') : decision.consequence;
      ui.endCause.textContent += ' ' + t('retryDecision', { cmd: decision.actionCmd, hours: decision.hoursLost, reason });
    }
  }

  // Factual header stamp + 2 non-duplicating head metrics + 4 compact #tally tiles (no Rank/Score/Repo Health)
  if (won) {
    setEndHeadSummary(
      `${campaign.stagesCleared}/${campaign.totalStages}`,
      [
        {
          label: t('endHeadAttemptsLabel'),
          value: stageRetries === 0 ? t('endHeadFirstTry') : t('endHeadRetries', { n: stageRetries }),
        },
        { label: t('endHeadAutonomyLabel'), value: autonomyFor(weekL1, weekL2) },
      ],
      {
        factual: true,
        stampSub: t(campaign.ending?.stampKey || 'endStampShippedSub'),
        stampCode: campaign.ending?.outcome==='stopped'?'HOLD':'SHIPPED',
      },
    );
    const peakTileVal = peakStage ? t('tallyPeakStageVal', { peak: peakK, s: peakStage }) : `${peakK}k`;
    ui.tally.innerHTML =
      `<div class="tally-item">${escapeHtml(t('tallyPeakStack'))}<strong>${escapeHtml(peakTileVal)}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyRiskAndTornado'))}<strong>${escapeHtml(`${riskBuilds} · ${tornadoHits}`)}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyGuardrails'))}<strong>${escapeHtml(t('tallyGuardrailsVal', { installed: installedCount, n: intercepts }))}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyMattHints'))}<strong>${escapeHtml(t('tallyMattUsage', { hints: weekL1, direct: weekL2 }))}</strong></div>`;
    renderDebriefInto(ui.endDebrief, S, { source: 'end-campaign-win' });
  } else {
    setEndHeadSummary(
      t('endStampStageMain', { n: campaign.stageNum }),
      [
        { label: t('endHeadDeadlineLabel'), value: t('endHeadDeadlineMissed') },
        { label: t('endHeadAutonomyLabel'), value: autonomyFor(weekL1, weekL2) },
      ],
      {
        factual: true,
        stampSub: t('endStampDeadlineSub'),
        stampCode: 'DEADLINE',
      },
    );
    ui.tally.innerHTML =
      `<div class="tally-item">${escapeHtml(t('tallyPeakStackStage'))}<strong>${escapeHtml(`${stagePeakK}k`)}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyMistakeHours'))}<strong>${escapeHtml(formatUnit(currentLocale, 'hour', stageHoursLost))}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyReviewBounces'))}<strong>${escapeHtml(String(stageBounces))}</strong></div>`
      + `<div class="tally-item">${escapeHtml(t('tallyGuardrails'))}<strong>${escapeHtml(`${installedCount}/5`)}</strong></div>`;
    renderDebriefInto(ui.endDebrief, S, { source: 'end-stage-defeat' });
  }

  if (campaign.ending) {
    const end=campaign.ending;
    ui.endTitle.textContent=end.title;
    ui.endSeal.textContent=t(end.stampKey);
    ui.endCause.textContent=end.next+(won?'':' '+ui.endCause.textContent);
  }

  // Footer .end-actions (zero inner scroll):
  // - Campaign Victory: 4 buttons (Dark Matt, Free Run, Daily Grill [data-primary], New week)
  // - Campaign Defeat: 2 buttons (Retry stage N [data-primary], Restart week (Stage 1) with confirm at stageNum > 1)
  const showSecretBoss = won && !partialWeek;
  ui.endBossBtn.hidden = !showSecretBoss;
  ui.endBossBtn.textContent = t('bossModeBtn');
  ui.endFreeRunBtn.hidden = !showSecretBoss;
  ui.endFreeRunBtn.textContent = t('toFreeRunCta');
  ui.endDailyBtn.hidden = !showSecretBoss;
  ui.endArchiveBtn.hidden = true;
  ui.endCodexBtn.hidden = true;
  ui.watchEpilogueBtn.hidden = true;

  ui.retryLevelBtn.hidden = won;
  if (!won) ui.retryLevelBtn.textContent = t('retryStageBtn', { n: campaign.stageNum });
  ui.endResumeCampaignBtn.hidden = true;
  ui.restartBtn.hidden = false;
  ui.restartBtn.textContent = won ? t('endNewWeekShortBtn') : t('endRestartStage1Btn');

  ui.endBossBtn.removeAttribute('data-primary');
  ui.retryLevelBtn.removeAttribute('data-primary');
  ui.endResumeCampaignBtn.removeAttribute('data-primary');
  ui.restartBtn.removeAttribute('data-primary');
  if (showSecretBoss) {
    ui.endDailyBtn.setAttribute('data-primary', '');
  } else {
    (won ? ui.restartBtn : ui.retryLevelBtn).setAttribute('data-primary', '');
  }

  if (!endWasVisible) {
    endWasVisible = true;
    if (ui.endBodyScroll) ui.endBodyScroll.scrollTop = 0;
    ui.end.scrollTop = 0;
    const primary = ui.end.querySelector('button[data-primary]:not([hidden])') || ui.end.querySelector('button:not([hidden])');
    if (primary) primary.focus({ preventScroll: true });
  }
  requestAnimationFrame(updateEndScrollHint);
}

// =========================================================
// EVENTS & KEYBOARD CONTROLS
// =========================================================
function hasBlockingModalOpen() {
  if (activeModal === 'debrief' || activeModal === 'confirm') return true;
  if (kernel.S && kernel.S.mission && (kernel.S.mission.pendingReviewChoice || kernel.S.mission.pendingGlossaryChoice || kernel.S.mission.pendingWayfinderChoice)) return true;
  if (kernel.S && kernel.S.run && kernel.S.run.active && kernel.S.run.phase === 'overtime_choice') return true;
  if (G.status() !== 'playing' && ui.end && !ui.end.hidden && activeModal === null) return true;
  return false;
}

function isInFreeRunMap() {
  return Boolean(kernel.S && kernel.S.run && kernel.S.run.active && kernel.S.run.phase === 'map');
}

function toggleAskMatt() {
  if (activeModal !== null || activeComic !== null || activeTour !== null || G.status() !== 'playing' || hasBlockingModalOpen() || isInFreeRunMap()) return;
  activeMattPokeIndex = null;
  const b = kernel.S && kernel.S.boss;
  const isBossActive = Boolean(b && b.active);

  if (isBossActive) {
    if (!hintData) {
      if (b.whisperHijackPending && !b.whisperHijackUsed && b.currentAttack && b.currentAttack.isFeint) {
        // One-time Boss Phase 2 Bot Whisper hijack on Feint ONLY while Feint is active (never increments directHintsUsed)
        b.whisperHijackUsed = true;
        b.whisperHijackPending = false;
        hintData = buildBossHijackHint();
        soundEngine.playCue('bad');
      } else {
        hintData = requestHint(kernel.S, currentLocale, { level: 1, record: !hintCountedThisTurn });
        if (!hintCountedThisTurn) {
          hintsUsed += 1;
          runHintsUsed += 1;
          hintCountedThisTurn = true;
        }
        soundEngine.playCue('good');
      }
    } else if (hintData.level === 1 && !hintData.isHijack) {
      hintData = requestHint(kernel.S, currentLocale, { level: 2, record: !directHintCountedThisTurn });
      directHintCountedThisTurn = true;
      soundEngine.playCue('good');
    } else {
      hintData = null;
      soundEngine.playClick();
    }
    syncDOM();
    return;
  }

  // Strictly R14 two-step Ask Matt:
  // 1st press on turn -> Level 1 symptom cue (where to look; no card highlight; S rank intact)
  // 2nd press on same turn -> Level 2 direct optimal card (caps rank at A; disabled on Stage 9 Check Shift)
  // 3rd press -> dismiss
  if (!hintData) {
    hintData = requestHint(kernel.S, currentLocale, { level: 1, record: !hintCountedThisTurn });
    if (!hintCountedThisTurn) {
      hintsUsed += 1;
      runHintsUsed += 1;
      hintCountedThisTurn = true;
      persistCampaign();
    }
    soundEngine.playCue('good');
  } else if (hintData.level === 1 && !hintData.checkShiftBlocked) {
    const nextHint = requestHint(kernel.S, currentLocale, { level: 2, record: !directHintCountedThisTurn });
    hintData = nextHint;
    if (nextHint.actionId && nextHint.level === 2 && !nextHint.checkShiftBlocked) {
      directHintCountedThisTurn = true;
      persistCampaign();
      soundEngine.playCue('good');
    } else {
      soundEngine.playClick();
    }
  } else {
    hintData = null;
    soundEngine.playClick();
  }
  syncDOM();
  if (hintData) triggerOverlayAnim(ui.newsStamp, 'is-reviewed', 660);
}

function updateGuideScrollHint() {
  const activePanel = ui.panelRules;
  if (!activePanel || ui.guide.hidden) {
    ui.guideScrollHint.hidden = true;
    return;
  }
  const hasMore = activePanel.scrollHeight - activePanel.clientHeight - activePanel.scrollTop > 12;
  ui.guideScrollHint.hidden = !hasMore;
}

soundEngine.bindUnlock(document);

ui.stageBadge.addEventListener('click', () => {
  soundEngine.playClick();
  if (kernel.S && ((kernel.S.run && kernel.S.run.active) || (kernel.S.daily && kernel.S.daily.active) || (kernel.S.boss && kernel.S.boss.active))) {
    setModal(activeModal === 'modes' ? null : 'modes');
  } else {
    setModal(activeModal === 'levels' ? null : 'levels');
  }
});
ui.modesBtn.addEventListener('click', () => { soundEngine.playClick(); setModal(activeModal === 'modes' ? null : 'modes'); });
ui.codexBtn.addEventListener('click', () => { soundEngine.playClick(); setModal(activeModal === 'codex' ? null : 'codex'); });
ui.hintBtn.addEventListener('click', toggleAskMatt);
ui.guideBtn.addEventListener('click', () => { soundEngine.playClick(); setModal(activeModal === 'guide' ? null : 'guide'); });
function handleLocaleButtonClick(ev) {
  soundEngine.playClick();
  const opt = ev && ev.target && ev.target.closest ? ev.target.closest('[data-lang-opt]') : null;
  const chosen = opt ? opt.getAttribute('data-lang-opt') : null;
  switchLocale(chosen && chosen !== currentLocale ? chosen : undefined);
}

for (const btn of getLocaleSwitchButtons()) {
  btn.addEventListener('click', handleLocaleButtonClick);
}
ui.pauseBtn.addEventListener('click', () => { soundEngine.playClick(); setModal(activeModal === 'pause' ? null : 'pause'); });

if (ui.hintBtn) {
  ui.hintBtn.addEventListener('pointerenter', (e) => {
    if (!canUseHoverTooltip(e) || hintData || !kernel.S || (kernel.S.boss && kernel.S.boss.active)) return;
    const payload = buildAskMattDisclosurePayload(getViewModel(kernel.S, currentLocale));
    if (!payload) return;
    showCustomInfo(payload, ui.hintBtn, { pin: false, anchorMeta: { type: 'ask-matt' } });
  });
  ui.hintBtn.addEventListener('pointerleave', () => {
    if (!infoPinned && infoOwner === ui.hintBtn) hideCardInfo();
  });
  ui.hintBtn.addEventListener('focus', () => {
    if (infoPinned || activeModal || activeTour || activeComic || hintData || !kernel.S || (kernel.S.boss && kernel.S.boss.active)) return;
    const payload = buildAskMattDisclosurePayload(getViewModel(kernel.S, currentLocale));
    if (!payload) return;
    showCustomInfo(payload, ui.hintBtn, { pin: false, anchorMeta: { type: 'ask-matt' } });
  });
  ui.hintBtn.addEventListener('blur', () => {
    if (!infoPinned && infoOwner === ui.hintBtn) hideCardInfo();
  });
}
if (ui.hintInfoBtn) {
  bindDisclosureTrigger(
    ui.hintInfoBtn,
    () => {
      if (!kernel.S || (kernel.S.boss && kernel.S.boss.active)) return null;
      return buildAskMattDisclosurePayload(getViewModel(kernel.S, currentLocale));
    },
    { type: 'ask-matt-info' },
  );
}
if (ui.moveHistorySummary && ui.moveHistoryDetails) {
  ui.moveHistorySummary.addEventListener('click', () => {
    if (!isDesktopAnchoredInspector() || !kernel.S) return;
    const willOpen = !ui.moveHistoryDetails.open;
    if (willOpen) {
      const payload = buildMoveHistoryDisclosurePayload(getViewModel(kernel.S, currentLocale));
      if (payload) {
        soundEngine.playClick();
        showCustomInfo(payload, ui.moveHistorySummary, { pin: true, anchorMeta: { type: 'move-history' } });
      }
    } else if (infoAnchorMeta && infoAnchorMeta.type === 'move-history') {
      hideCardInfo();
    }
  });
}

for (const [el, type] of [
  [ui.missionCapricePill, 'caprice'],
  [ui.missionNoisySpecPill, 'noisy-spec'],
  [ui.dilemmaBanner, 'dilemma'],
  [ui.missionRankPill, 'rank'],
  [ui.shelfPrepBadge, 'prep'],
  [ui.shelfDebtBadge, 'debt'],
  [ui.missionPersonaPill, 'persona'],
  [ui.missionCheckShiftPill, 'check-shift'],
  [ui.cleanRunPill, 'clean-run'],
  [ui.missionScalePill, 'scale'],
  [ui.missionDetails, 'brief'],
  [ui.handQueuePill, 'hand-queue'],
  [ui.phaseTreeTrigger, 'phase-tree'],
]) {
  if (!el) continue;
  bindDisclosureTrigger(
    el,
    () => {
      if (!kernel.S) return null;
      const res = resolveCustomDisclosureFromMeta({ type }, getViewModel(kernel.S, currentLocale));
      return res ? res.payload : null;
    },
    { type },
  );
}

ui.modesClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
for (const root of [ui.guide, ui.codexModal, ui.comicsModal, ui.debriefBody, ui.endDebrief]) {
  root.addEventListener('click', ev => {
    const button = ev.target.closest('button[data-book], button[data-compare], button[data-axis], button[data-viewed]');
    if (!button) return;
    soundEngine.playClick();
    const { book: destination, compare, axis } = button.dataset;
    if (destination) followBookLink(destination, button);
    else if (button.dataset.viewed) {
      onlyViewed = button.dataset.viewed === 'read';
      renderCodexModal();
      $('#book-page [data-viewed][aria-pressed=true]').focus();
    } else if (compare) {
      bookPage = compare;
      renderCodexModal();
      $('#book-page').querySelector('[data-compare][aria-pressed="true"]').focus();
    } else {
      bookAxis = Number(axis);
      $('#book-page .book-matrix').dataset.criterion = axis;
      $('#book-page').querySelectorAll('[data-axis]').forEach(el => el.setAttribute('aria-pressed', String(el === button)));
    }
  });
}
ui.codexClose.addEventListener('click', () => { soundEngine.playClick(); backInBook(); });
ui.codexDoneBtn.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
if (ui.sideModeBridgeClose) ui.sideModeBridgeClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
if (ui.sideModeBridgeGo) ui.sideModeBridgeGo.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
ui.codexComicsBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('comics'); });
$('#codex-guide-btn').addEventListener('click', ev => { soundEngine.playClick(); followBookLink('guide', ev.currentTarget); });
ui.codexShowAll.addEventListener('change', () => {
  soundEngine.playClick();
  ui.codexScroll.scrollTop = 0;
  renderCodexModal();
});
ui.codexSearch.addEventListener('input', () => {
  if (ui.codexSearch.value.trim() && codexSeen.size === 0) ui.codexShowAll.checked = true;
  ui.codexScroll.scrollTop = 0;
  renderCodexModal();
});
ui.codexSearch.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && ui.codexSearch.value) {
    ev.preventDefault();
    ev.stopPropagation();
    ui.codexSearch.value = '';
    ui.codexSearch.dispatchEvent(new Event('input'));
  }
});
ui.codexGrid.addEventListener('toggle', (ev) => {
  const example = ev.target;
  if (example.open && example.classList.contains('codex-example') && !ui.codexModal.hidden) {
    example.scrollIntoView({ block: example.offsetHeight > ui.codexScroll.clientHeight ? 'start' : 'nearest' });
  }
}, true);

ui.dailyShareCopyBtn.addEventListener('click', async () => {
  soundEngine.playClick();
  const startResetGen = localResetGeneration;
  const startRunToken = currentRunToken;
  const view = getViewModel(kernel.S, currentLocale);
  const canAwardShare = view.status === 'won' && !(view.campaign && view.campaign.startStage > 1);
  const txt = ui.dailyShareCopyBtn.dataset.shareText || ui.dailySharePreview.textContent || '';
  const ok = await copyToClipboard(txt);
  if (startResetGen !== localResetGeneration || startRunToken !== currentRunToken || isResetGenerationStale()) return;
  if (ok) {
    if (canAwardShare) awardDuelChallengerWithToast();
    ui.dailyShareCopyBtn.textContent = t('dailyShareCopied');
  } else {
    selectElementText(ui.dailySharePreview);
    ui.dailyShareCopyBtn.textContent = t('copyFailedBtn');
  }
  setTimeout(() => {
    if (startResetGen === localResetGeneration && startRunToken === currentRunToken) {
      ui.dailyShareCopyBtn.textContent = t('dailyShareCopyBtn');
    }
  }, 2400);
});

ui.comicPanels.addEventListener('click', () => advanceComicPanel(1));
ui.comicPrev.addEventListener('click', () => advanceComicPanel(-1));
ui.comicNext.addEventListener('click', () => advanceComicPanel(1));
ui.comicSkip.addEventListener('click', () => { soundEngine.playClick(); closeComicStrip(); });

ui.menuClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
ui.resumeBtn.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
function openFreeRunEntry() {
  const unlockedCount = PERSONAS.filter((p) => isPersonaUnlocked(p)).length;
  if (unlockedCount >= 2) {
    previewPersonaId = null;
    setModal('modes');
    const runCard = ui.modesGrid && ui.modesGrid.querySelector('.mode-run');
    if (runCard) {
      runCard.classList.add('is-focused');
      runCard.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const playBtn = runCard.querySelector('.mode-run-play-btn');
      if (playBtn) playBtn.focus({ preventScroll: true });
    }
    return;
  }
  startFreeRun();
}

if (ui.menuModesBtn) ui.menuModesBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('modes'); });
ui.menuLevelsBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('levels'); });
ui.menuCodexBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('codex'); });
if (ui.menuTrophiesBtn) ui.menuTrophiesBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('trophies'); });
if (ui.modesTrophiesBtn) ui.modesTrophiesBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('trophies'); });
if (ui.menuGuideBtn) ui.menuGuideBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('guide'); });
if (ui.trophiesClose) ui.trophiesClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
if (ui.mobileShelfToggle) {
  ui.mobileShelfToggle.addEventListener('click', () => {
    soundEngine.playClick();
    mobileShelfExpanded = !mobileShelfExpanded;
    syncDOM();
  });
}
const openStackSheetFromFlask = (e) => {
  if (!isMobileM2Viewport() || activeModal || activeComic || activeTour || activeMobileSheet) return;
  if (e && e.target && e.target.closest && e.target.closest('#stack-blocks-sheet-wrap')) return;
  soundEngine.playClick();
  openMobileSheet('stack');
};
if (ui.mobileFlaskOpener) {
  ui.mobileFlaskOpener.addEventListener('click', openStackSheetFromFlask);
}
if (ui.flaskWrap) {
  ui.flaskWrap.addEventListener('click', (e) => {
    if (e.target === ui.mobileFlaskOpener) return;
    openStackSheetFromFlask(e);
  });
}
if (ui.mobileClearSelect) {
  ui.mobileClearSelect.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!isMobileM2Viewport()) return;
    focusMobileAction('boundary', 'clear');
  });
}
if (ui.mobilePhaseTrigger) {
  ui.mobilePhaseTrigger.addEventListener('click', () => {
    if (!isMobileM2Viewport()) return;
    soundEngine.playClick();
    if (activeMobileSheet === 'boundaries') {
      hideCardInfo();
      closeMobileSheet();
    } else {
      openMobileSheet('boundaries');
    }
  });
}
const dismissMobileSheetHandler = () => {
  soundEngine.playClick();
  hideCardInfo();
  closeMobileSheet({ clearRetro: true });
  if (kernel.S) syncDOM();
};
if (ui.mobilePhaseClose) ui.mobilePhaseClose.addEventListener('click', dismissMobileSheetHandler);
if (ui.mobileStackClose) ui.mobileStackClose.addEventListener('click', dismissMobileSheetHandler);
if (ui.mobileSheetBackdrop) ui.mobileSheetBackdrop.addEventListener('click', dismissMobileSheetHandler);
if (ui.mobileConfirmPlay) {
  ui.mobileConfirmPlay.addEventListener('click', () => {
    commitMobileFocusedAction();
  });
}
if (ui.mobileConfirmCancel) {
  ui.mobileConfirmCancel.addEventListener('click', () => {
    soundEngine.playClick();
    mobileFocusedAction = null;
    clearStackHoverPreview();
    hideCardInfo();
    if (kernel.S) renderMobileConfirmDock(getViewModel(kernel.S, currentLocale));
  });
}
function toggleMoreDrawer() {
  moreDrawerOpen = !moreDrawerOpen;
  syncDOM();
  if (!moreDrawerOpen) return;
  const desk = ui.deskWorld.querySelector('.desk-content');
  const first = ui.moreDrawer.querySelector('.more-item-btn');
  if (!first || !desk.clientHeight) return;
  // On short desktops the inspector can leave only the drawer heading visible.
  const overflow = first.getBoundingClientRect().bottom + 10 - desk.getBoundingClientRect().bottom;
  if (overflow > first.offsetHeight / 2 + 10) {
    deskScrollBeforeDrawer = desk.scrollTop;
    desk.scrollTop += overflow;
  }
}

if (ui.moreToggleBtn) {
  ui.moreToggleBtn.addEventListener('click', () => {
    if (!kernel.S) return;
    soundEngine.playClick();
    toggleMoreDrawer();
  });
}
if (ui.news) {
  ui.news.addEventListener('click', (e) => {
    if (!(isMobileM2Viewport() || isMobileLandscapeViewport())) return;
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('button, details, summary, a')) return;
    ui.news.classList.toggle('is-expanded');
  });
}
if (ui.mobileConfirmInfo) {
  ui.mobileConfirmInfo.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });
  ui.mobileConfirmInfo.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!mobileFocusedAction || !kernel.S) return;
    if (infoPinned && infoOwner === ui.mobileConfirmInfo && !ui.cardInfo.hidden) {
      hideCardInfo();
      return;
    }
    soundEngine.playClick();
    if (mobileFocusedAction.id === 'denis_hack') {
      const view = getViewModel(kernel.S, currentLocale);
      const payload = view.denisHack ? buildDenisHackDisclosurePayload(view.denisHack) : null;
      if (payload) showCustomInfo(payload, ui.mobileConfirmInfo, { pin: true, anchorMeta: { type: 'denis-hack' } });
      return;
    }
    if (mobileFocusedAction.type === 'retro') {
      const view = getViewModel(kernel.S, currentLocale);
      const resolved = resolveCustomDisclosureFromMeta({ type: 'retro-offer', actId: mobileFocusedAction.id }, view);
      if (resolved && resolved.payload) {
        showCustomInfo(resolved.payload, ui.mobileConfirmInfo, { pin: true, anchorMeta: { type: 'retro-offer', actId: mobileFocusedAction.id } });
        return;
      }
    }
    showCardInfo(mobileFocusedAction.id, ui.mobileConfirmInfo, { pin: true });
  });
}
if (ui.endBodyScroll) {
  ui.endBodyScroll.addEventListener('scroll', updateEndScrollHint);
  ui.endBodyScroll.addEventListener('toggle', () => {
    requestAnimationFrame(updateEndScrollHint);
  }, true);
}
function scrollContainerByStep(container, onAfterScroll) {
  if (!container) return;
  soundEngine.playClick();
  const step = Math.max(180, Math.round(container.clientHeight * 0.75));
  container.scrollTop = Math.min(
    Math.max(0, container.scrollHeight - container.clientHeight),
    container.scrollTop + step,
  );
  if (typeof onAfterScroll === 'function') onAfterScroll();
}

if (ui.endScrollHint) {
  ui.endScrollHint.addEventListener('click', () => {
    scrollContainerByStep(ui.endBodyScroll, updateEndScrollHint);
  });
}
if (ui.endSharePngBtn) {
  ui.endSharePngBtn.addEventListener('click', async () => {
    soundEngine.playClick();
    const startResetGen = localResetGeneration;
    const startRunToken = currentRunToken;
    const view = getViewModel(kernel.S, currentLocale);
    const partialWeek = Boolean(view.campaign && view.campaign.startStage > 1);
    const pass = buildReleasePassData(view, currentLocale);
    const res = await generateAndShareResultPng(view);
    if (startResetGen !== localResetGeneration || startRunToken !== currentRunToken || isResetGenerationStale()) return;
    if (res === 'shared' || res === 'downloaded') {
      const isWin = view.status === 'won' || Boolean(view.run && view.run.victoryLocked);
      if (isWin && !partialWeek) awardDuelChallengerWithToast();
      ui.endSharePngBtn.textContent = pass.readyStatus;
      setTimeout(() => {
        if (startResetGen === localResetGeneration && startRunToken === currentRunToken) {
          ui.endSharePngBtn.textContent = t('sharePngBtn');
        }
      }, 2200);
    } else if (res === 'failed') {
      ui.endSharePngBtn.textContent = pass.failedStatus;
      setTimeout(() => {
        if (startResetGen === localResetGeneration && startRunToken === currentRunToken) {
          ui.endSharePngBtn.textContent = t('sharePngBtn');
        }
      }, 2200);
    }
  });
}
if (ui.endDuelBtn) {
  ui.endDuelBtn.addEventListener('click', async () => {
    soundEngine.playClick();
    const startResetGen = localResetGeneration;
    const startRunToken = currentRunToken;
    const view = getViewModel(kernel.S, currentLocale);
    const partialWeek = Boolean(view.campaign && view.campaign.startStage > 1);
    const url = buildDuelUrl(view);
    const shareText = buildDuelShareText(view, url, currentLocale);
    const ok = await copyToClipboard(shareText);
    if (startResetGen !== localResetGeneration || startRunToken !== currentRunToken || isResetGenerationStale()) return;
    const isWin = view.status === 'won' || Boolean(view.run && view.run.victoryLocked);
    if (ok && isWin && !partialWeek) awardDuelChallengerWithToast();
    ui.endDuelBtn.textContent = ok ? t('duelChallengeCopied') : t('copyFailedBtn');
    setTimeout(() => {
      if (startResetGen === localResetGeneration && startRunToken === currentRunToken) {
        ui.endDuelBtn.textContent = t('duelChallengeBtn');
      }
    }, 2400);
  });
}
ui.menuComicsBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('comics'); });
ui.resetBtn.addEventListener('click', () => {
  soundEngine.playClick();
  guardIsolatedLeave(() => requestFreshCampaign((kernel.S ? kernel.S.seed : initialSeed) + 1));
});

function syncResetAllBtn() {
  if (!ui.menuResetAllBtn) return;
  ui.menuResetAllBtn.dataset.armed = resetAllArmed ? 'true' : 'false';
  ui.menuResetAllBtn.textContent = resetAllArmed ? t('menuResetAllConfirm') : t('menuResetAllBtn');
}

function disarmResetAll() {
  if (resetAllArmTimer) {
    clearTimeout(resetAllArmTimer);
    resetAllArmTimer = null;
  }
  resetAllArmed = false;
  syncResetAllBtn();
}

function resetAllProgress() {
  disarmResetAll();
  const progressKeys = [
    META_KEY,
    CAMPAIGN_SAVE_KEY,
    CAMPAIGN_BACKUP_KEY,
    RUN_SAVE_KEY,
    DAILY_SAVE_KEY,
    ACTIVE_MODE_KEY,
    SEEN_STRIPS_KEY,
    UNLOCKED_STRIPS_KEY,
    TOUR_SEEN_KEY,
    RUN_RECORD_KEY,
    DAILY_HISTORY_KEY,
    LESSONS_KEY,
    MASTERY_KEY,
    CODEX_SEEN_KEY,
    REPLAY_KEY,
  ];
  const nextGen = Math.max(localResetGeneration, readResetGeneration()) + 1;
  localResetGeneration = nextGen;
  try {
    for (const k of progressKeys) localStorage.removeItem(k);
    localStorage.setItem(RESET_GEN_KEY, String(nextGen));
  } catch { /* ignore storage errors */ }

  isolatedSession = false;
  activeSessionId = null;
  activeSessionRev = 0;
  clearSessionBaseline();
  staleSession = false;
  fridayMilestoneRecorded = false;
  overtime8MilestoneRecorded = false;

  Object.assign(meta, loadMetaFromStorage());
  Object.assign(runRecord, loadRunRecordFromStorage());
  Object.assign(dailyHistory, loadDailyHistoryFromStorage());
  clearedStages.clear();
  seenCues.clear();
  seenSideModeBridge.clear();
  activeSideModeBridgeMode = null;
  stage1FirstFileId = null;
  activeJitCues = [];
  seenStrips.clear();
  unlockedStrips.clear();
  unlockedStrips.add('strip_act1_open');
  viewedLessons.clear();
  mastery = mergeMastery(localResetGeneration);
  bookHistory.length = 0;
  codexSeen.clear();
  codexActiveCategory = 'all';
  if (ui.codexShowAll) ui.codexShowAll.checked = false;
  if (ui.toggleHideBadges) ui.toggleHideBadges.checked = false;
  activeDuelChallenge = null;
  pendingRetroReplaceChoice = null;
  mobileShelfExpanded = false;
  tourSavedMobileShelfOpen = null;
  activeTour = null;
  activeComic = null;
  activeModal = null;
  if (ui.tourOverlay) ui.tourOverlay.hidden = true;
  if (ui.comicOverlay) ui.comicOverlay.hidden = true;
  hideCardInfo();
  hideMobileToast();
  mobileFocusedAction = null;
  mobileCommitInFlight = false;
  closeMobileSheet();
  startFreshCampaign(initialSeed, { skipRecordPlayed: true });
}

if (ui.menuResetAllBtn) {
  ui.menuResetAllBtn.addEventListener('click', () => {
    soundEngine.playClick();
    if (!resetAllArmed) {
      resetAllArmed = true;
      syncResetAllBtn();
      resetAllArmTimer = setTimeout(() => { disarmResetAll(); }, 5000);
      return;
    }
    resetAllProgress();
  });
}

function applyHideBadgesToggle(checked) {
  saveMeta({ hideBadgesFromAct1: checked });
  if (kernel.S && !(kernel.S.run && kernel.S.run.active) && !(kernel.S.daily && kernel.S.daily.active)) {
    setSettings(kernel.S, { hideBadgesFromAct1: checked });
    if (!checked && levelEntrySnapshot) {
      enforceMonotonicCleanRunForfeit(levelEntrySnapshot, kernel.S);
    }
    persistCampaign();
  }
  soundEngine.playClick();
  syncDOM();
}

ui.toggleHideBadges.addEventListener('change', () => {
  const checked = ui.toggleHideBadges.checked;
  const S = kernel.S;
  const isQualifiedActiveRun = Boolean(
    !checked
    && S
    && G.status() === 'playing'
    && S.hardcoreQualified === true
    && !(S.run && S.run.active)
    && !(S.daily && S.daily.active)
  );
  if (isQualifiedActiveRun) {
    ui.toggleHideBadges.checked = true;
    soundEngine.playClick();
    pendingConfirm = {
      run: () => applyHideBadgesToggle(false),
      titleKey: 'confirmForfeitCleanRunTitle',
      textKey: 'confirmForfeitCleanRunText',
      yesKey: 'confirmForfeitCleanRunYes',
      noKey: 'confirmForfeitCleanRunNo',
    };
    applyConfirmModalCopy(pendingConfirm);
    setModal('confirm');
    return;
  }
  applyHideBadgesToggle(checked);
});

let audioToastTimer = null;

function showAudioStatusToast(isMuted) {
  if (!ui.audioToast) return;
  ui.audioToast.textContent = isMuted ? t('audioToastMuted') : t('audioToastUnmuted');
  ui.audioToast.dataset.muted = isMuted ? 'true' : 'false';
  ui.audioToast.hidden = false;
  clearTimeout(audioToastTimer);
  audioToastTimer = setTimeout(() => {
    if (ui.audioToast) ui.audioToast.hidden = true;
  }, 1500);
}

function syncAudioControlsUI() {
  const muted = soundEngine.isEffectivelyMuted();
  const muteButtons = [ui.muteBtn, ui.comicMuteBtn, ui.tourMuteBtn];
  for (const btn of muteButtons) {
    if (!btn) continue;
    btn.textContent = muted ? '🔇' : '🔊';
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btn.setAttribute('aria-label', muted ? t('muteBtnAriaOff') : t('muteBtnAriaOn'));
    btn.title = t('muteBtnTitle');
  }
  const mPct = Math.round(soundEngine.musicVolume * 100);
  const sPct = Math.round(soundEngine.sfxVolume * 100);
  if (ui.musicVolSlider && ui.musicVolSlider.value !== String(mPct)) {
    ui.musicVolSlider.value = String(mPct);
  }
  if (ui.musicVolVal) ui.musicVolVal.textContent = `${mPct}%`;
  if (ui.sfxVolSlider && ui.sfxVolSlider.value !== String(sPct)) {
    ui.sfxVolSlider.value = String(sPct);
  }
  if (ui.sfxVolVal) ui.sfxVolVal.textContent = `${sPct}%`;
}

function handleQuickMuteToggle({ showToast = false } = {}) {
  const muted = soundEngine.toggleMasterMute();
  syncAudioButtonsUI();
  if (showToast) showAudioStatusToast(muted);
  return muted;
}

for (const btn of [ui.muteBtn, ui.comicMuteBtn, ui.tourMuteBtn]) {
  if (!btn) continue;
  btn.addEventListener('click', () => {
    handleQuickMuteToggle({ showToast: false });
  });
}
if (ui.musicVolSlider) {
  ui.musicVolSlider.addEventListener('input', () => {
    const pct = Number(ui.musicVolSlider.value) || 0;
    soundEngine.setMusicVolume(pct / 100, { preview: true });
    if (ui.musicVolVal) ui.musicVolVal.textContent = `${Math.round(soundEngine.musicVolume * 100)}%`;
  });
}
if (ui.sfxVolSlider) {
  ui.sfxVolSlider.addEventListener('input', () => {
    const pct = Number(ui.sfxVolSlider.value) || 0;
    soundEngine.setSfxVolume(pct / 100, { preview: true });
    if (ui.sfxVolVal) ui.sfxVolVal.textContent = `${Math.round(soundEngine.sfxVolume * 100)}%`;
  });
}

ui.soundBtn.addEventListener('click', () => { soundEngine.toggleSfx(); syncAudioButtonsUI(); });
ui.musicBtn.addEventListener('click', () => { soundEngine.toggleMusic(); syncAudioButtonsUI(); });

ui.comicsClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
ui.levelsClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
ui.resumeCampaignBtn.addEventListener('click', () => {
  soundEngine.playClick();
  guardIsolatedLeave(() => { resumeSavedCampaign(); });
});
ui.startCampaignBtn.addEventListener('click', () => {
  soundEngine.playClick();
  guardIsolatedLeave(() => { requestFreshCampaign((kernel.S ? kernel.S.seed : initialSeed) + 1); });
});

ui.guideCodexBtn.addEventListener('click', () => { soundEngine.playClick(); followBookLink('catalog', ui.guideCodexBtn); });
ui.guideClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
if (ui.guideHeaderClose) {
  ui.guideHeaderClose.addEventListener('click', () => { soundEngine.playClick(); backInBook(); });
}
ui.guideTourBtn.addEventListener('click', () => { soundEngine.playClick(); startSpotlightTour(); });
if (ui.guideTabQuick && ui.guideTabRef) {
  ui.guideTabQuick.addEventListener('click', () => { soundEngine.playClick(); setGuideTab('quick'); });
  ui.guideTabRef.addEventListener('click', () => { soundEngine.playClick(); setGuideTab('ref'); });
  const handleGuideTabKey = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      soundEngine.playClick();
      setGuideTab(activeGuideTab === 'quick' ? 'ref' : 'quick', { focus: true });
    } else if (e.key === 'Home') {
      e.preventDefault();
      soundEngine.playClick();
      setGuideTab('quick', { focus: true });
    } else if (e.key === 'End') {
      e.preventDefault();
      soundEngine.playClick();
      setGuideTab('ref', { focus: true });
    }
  };
  ui.guideTabQuick.addEventListener('keydown', handleGuideTabKey);
  ui.guideTabRef.addEventListener('keydown', handleGuideTabKey);
}

ui.tourPrev.addEventListener('click', () => advanceTourStep(-1));
ui.tourNext.addEventListener('click', () => advanceTourStep(1));
ui.tourSkip.addEventListener('click', () => { soundEngine.playClick(); closeSpotlightTour(); });

window.addEventListener('scroll', () => {
  if (activeTour) positionTourElements();
  syncArtStageSnapshot();
}, { passive: true });

window.addEventListener('resize', () => {
  if (activeTour) {
    syncTourMobileShelfForStep(activeTour.steps[activeTour.currentIdx]);
    const step = activeTour.steps[activeTour.currentIdx];
    if (step) ui.tourText.textContent = resolveTourStepText(step);
    positionTourElements();
  }
  if (activeModal === 'guide') updateGuideScrollHint();
  const nowMobile = window.innerWidth <= 780;
  if (nowMobile !== lastWasMobileViewport) {
    lastWasMobileViewport = nowMobile;
    if (!usesCardConfirmation()) mobileFocusedAction = null;
    mobileCommitInFlight = false;
    pendingRetroReplaceChoice = null;
    closeMobileSheet({ clearRetro: true, restoreFocus: false });
    clearStackHoverPreview();
    hideCardInfo();
    const prevActive = document.activeElement;
    if (kernel.S) syncDOM();
    if (activeTour) positionTourElements();
    if (
      prevActive instanceof HTMLElement
      && prevActive.isConnected
      && !prevActive.disabled
      && !prevActive.closest('[hidden]')
      && !prevActive.closest('[inert]')
    ) {
      prevActive.focus({ preventScroll: true });
    }
  }
});
window.addEventListener('scroll', () => {
  if (activeTour) positionTourElements();
}, true);

const journal = $('#project-journal');
const journalKicker = $('#project-kicker');
const journalLocaleBtn = $('#project-locale-btn');
const journalTabsBar = $('#project-tabs');
const journalTabDossier = $('#project-tab-dossier');
const journalTabWeek = $('#project-tab-week');
const journalStamp = $('#project-stamp');
const journalFooter = $('#project-footer');
const journalFootHint = $('#project-foot-hint');
const journalOkBtn = $('#project-ok-btn');

function setJournalChrome(mode, opener) {
  const isDossier = mode === 'dossier';
  if (!journal.open || journalMode !== mode) {
    if (opener instanceof HTMLElement) journalOpener = opener;
  }
  journalMode = mode;
  journal.dataset.mode = mode || '';
  if (journalKicker) journalKicker.hidden = !isDossier;
  if (journalLocaleBtn) journalLocaleBtn.hidden = !isDossier;
  if (journalTabsBar) journalTabsBar.hidden = !isDossier;
  if (journalFooter) journalFooter.hidden = !isDossier;
  const body = $('#project-body');
  if (body) {
    if (isDossier) body.setAttribute('role', 'tabpanel');
    else {
      body.removeAttribute('role');
      body.removeAttribute('aria-labelledby');
    }
  }
}

function restoreJournalOpener(target) {
  if (!target || !target.isConnected || target.hidden || target.offsetWidth <= 0) return;
  const cur = document.activeElement;
  if (!cur || cur === document.body || cur === document.documentElement || journal.contains(cur)) {
    target.focus();
  }
}

function closeProjectJournal() {
  const target = journalOpener;
  journalMode = null;
  journalOpener = null;
  journal.dataset.mode = '';
  if (journal.open) journal.close();
  restoreJournalOpener(target);
}

journal.addEventListener('close', () => {
  const restoreEl = journalOpener;
  journalMode = null;
  journalOpener = null;
  journal.dataset.mode = '';
  restoreJournalOpener(restoreEl);
});

for (const el of [ui.missionScalePill, ui.missionDetails]) el.addEventListener('click', event => {
  if (!kernel.S || !getModePolicy(kernel.S).projectHistory) return;
  if (el === ui.missionDetails && ui.missionScalePill && ui.missionScalePill.offsetWidth > 0) return;
  event.stopImmediatePropagation();
  openProjectDetails({ opener: el });
}, true);
if (ui.missionBriefBtn) {
  ui.missionBriefBtn.addEventListener('click', () => {
    soundEngine.playClick();
    openProjectDetails({ opener: ui.missionBriefBtn });
  });
}
if (ui.missionSceneBtn) {
  ui.missionSceneBtn.addEventListener('click', () => {
    if (!kernel.S || !getModePolicy(kernel.S).projectHistory) return;
    soundEngine.playClick();
    const view = getViewModel(kernel.S, currentLocale);
    const stageNum = view.campaign?.stageNum || kernel.S.mission?.num || 1;
    const sceneIds = view.project?.dossier?.sceneIds || [];
    openSceneReplay({ stageNum, sceneId: view.project?.openerScene?.id || sceneIds[0] || null, sceneIds, opener: ui.missionSceneBtn });
  });
}
if (ui.sceneOkBtn) {
  ui.sceneOkBtn.addEventListener('click', () => { soundEngine.playClick(); closeSceneModal(); });
}
if (ui.sceneCloseX) {
  ui.sceneCloseX.addEventListener('click', () => { soundEngine.playClick(); closeSceneModal(); });
}
if (ui.sceneLocaleBtn) {
  ui.sceneLocaleBtn.addEventListener('click', handleLocaleButtonClick);
}
$('#project-close').onclick = () => closeProjectJournal();
if (journalOkBtn) journalOkBtn.onclick = () => closeProjectJournal();
if (journalLocaleBtn) {
  journalLocaleBtn.onclick = handleLocaleButtonClick;
}
function activateDossierTab(tab, { focusTab = false } = {}) {
  const nextTab = tab === 'week' ? 'week' : 'dossier';
  journalActiveTab = nextTab;
  openProjectDetails({ tab: nextTab, preserveTab: true });
  if (focusTab) {
    const targetBtn = nextTab === 'week' ? journalTabWeek : journalTabDossier;
    if (targetBtn) targetBtn.focus();
  }
}
for (const tabBtn of [journalTabDossier, journalTabWeek].filter(Boolean)) {
  tabBtn.addEventListener('click', () => activateDossierTab(tabBtn.dataset.dossierTab));
}
if (journalTabsBar) {
  journalTabsBar.addEventListener('keydown', (e) => {
    const tabs = [journalTabDossier, journalTabWeek].filter(Boolean);
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      let nextIdx = idx;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabs.length - 1;
      activateDossierTab(tabs[nextIdx].dataset.dossierTab, { focusTab: true });
    }
  });
}

function resolveDossierGoals(view) {
  const m = view && view.mission;
  if (!m) return [];
  if (m.stageGoals && Array.isArray(m.stageGoals.steps) && m.stageGoals.steps.length) {
    return m.stageGoals.steps.map((s) => ({
      id: s.id,
      label: s.label,
      status: s.status || (s.done ? 'done' : (s.active ? 'active' : 'pending')),
    }));
  }
  if (m.shelfTrack && Array.isArray(m.shelfTrack.steps) && m.shelfTrack.steps.length) {
    let activeAssigned = false;
    return m.shelfTrack.steps.map((s) => {
      const done = Boolean(s.done);
      let status = 'pending';
      if (done) status = 'done';
      else if (!activeAssigned) {
        status = 'active';
        activeAssigned = true;
      }
      return { id: s.id, label: s.label || s.code, status };
    });
  }
  if (m.stage10Milestones && Array.isArray(m.stage10Milestones.steps) && m.stage10Milestones.steps.length) {
    return m.stage10Milestones.steps.map((item) => ({
      id: item.id,
      label: item.code ? `${item.code}. ${item.label}` : item.label,
      status: item.done ? 'done' : (item.active ? 'active' : 'pending'),
    }));
  }
  if (Array.isArray(m.prepItems) && m.prepItems.length) {
    let activeAssigned = false;
    return m.prepItems.map((item) => {
      const done = Boolean(item.done);
      let status = 'pending';
      if (done) status = 'done';
      else if (!activeAssigned) {
        status = 'active';
        activeAssigned = true;
      }
      return { id: item.id, label: item.label, status };
    });
  }
  return [];
}

function triggerDossierSceneReplay({ stageNum, sceneIds = [], fallbackStatusEl = null } = {}) {
  const sceneId = sceneIds[0] || null;
  const ev = new CustomEvent('ga:replay-scene', {
    detail: { stageNum, sceneId, sceneIds },
    cancelable: true,
  });
  window.dispatchEvent(ev);
  if (ev.defaultPrevented) return;
  if (typeof window.__GA_REPLAY_SCENE__ === 'function') {
    const handled = window.__GA_REPLAY_SCENE__({ stageNum, sceneId, sceneIds });
    if (handled !== false) return;
  }
  if (journalActiveTab !== 'dossier') {
    activateDossierTab('dossier');
  }
  const targetDetails = journal.querySelector(`details[data-scene-stage="${stageNum}"]`);
  if (targetDetails) {
    targetDetails.open = true;
    targetDetails.scrollIntoView?.({ block: 'nearest' });
  } else if (fallbackStatusEl) {
    fallbackStatusEl.textContent = t('dossierReplayFallback');
    fallbackStatusEl.hidden = false;
  }
}

function openProjectDetails({ tab, opener, preserveTab = false } = {}) {
  hideCardInfo();
  const view = getViewModel(kernel.S, currentLocale);
  const resolvedOpener = opener || (!journal.open ? document.activeElement : null);
  const activeTab = tab ? (tab === 'week' ? 'week' : 'dossier') : (preserveTab ? journalActiveTab : 'dossier');
  journalActiveTab = activeTab;

  const dossier = view.project?.dossier || null;
  setJournalChrome(dossier ? 'dossier' : 'picker', resolvedOpener);

  const box = $('#project-body');
  const add = (tag, text, parent = box) => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  box.replaceChildren();

  if (!view.project || !dossier) {
    $('#project-title').textContent = view.mission.taskCode || view.mission.title;
    add('strong', view.campaign.day + ' · ' + t('workBudget') + ' · ' + view.resources.hoursLabel);
    add('p', t('projectOld'));
    if (!journal.open) journal.showModal();
    journal.scrollTop = 0;
    return;
  }

  // Header, tabs, stamp & footer copy
  if (journalKicker) journalKicker.textContent = dossier.kicker;
  $('#project-title').textContent = dossier.title;
  if (journalLocaleBtn) {
    updateLocaleButtons();
  }
  if (journalStamp) journalStamp.textContent = dossier.stamp;
  if (journalTabDossier) {
    journalTabDossier.textContent = t('dossierTabStage');
    journalTabDossier.classList.toggle('is-active', activeTab === 'dossier');
    journalTabDossier.setAttribute('aria-selected', String(activeTab === 'dossier'));
    journalTabDossier.tabIndex = activeTab === 'dossier' ? 0 : -1;
  }
  if (journalTabWeek) {
    journalTabWeek.textContent = t('dossierTabWeek', { n: dossier.stageNum });
    journalTabWeek.classList.toggle('is-active', activeTab === 'week');
    journalTabWeek.setAttribute('aria-selected', String(activeTab === 'week'));
    journalTabWeek.tabIndex = activeTab === 'week' ? 0 : -1;
  }
  box.setAttribute('aria-labelledby', activeTab === 'week' ? 'project-tab-week' : 'project-tab-dossier');
  if (journalFootHint) journalFootHint.textContent = t('dossierFootHint');
  if (journalOkBtn) journalOkBtn.textContent = t('dossierBackBtn');

  if (activeTab === 'week') {
    const grid = add('div', '', box);
    grid.className = 'week-grid';
    for (const node of dossier.weekMap) {
      const card = add('article', '', grid);
      card.className = `week-node is-${node.status}`;
      card.dataset.stage = String(node.num);

      const head = add('div', '', card);
      head.className = 'wn-head';
      const dayEl = add('span', t('dossierWeekStage', { n: node.num, day: node.day }), head);
      dayEl.className = 'wn-day';
      const stampKey = node.status === 'done'
        ? 'dossierWeekDone'
        : (node.status === 'current' ? 'dossierWeekCurrent' : 'dossierWeekLocked');
      const stampEl = add('span', t(stampKey), head);
      stampEl.className = 'wn-stamp';

      const titleEl = add('h3', node.title, card);
      titleEl.className = 'wn-title';
      const outEl = add('p', node.summary, card);
      outEl.className = 'wn-outcome';

      const foot = add('div', '', card);
      foot.className = 'wn-foot';
      const artEl = add('span', node.artifact, foot);
      artEl.className = 'wn-artifact';

      if (node.status !== 'future' && node.hasScene) {
        const sceneBtn = add('button', t('dossierReplaySceneShort'), foot);
        sceneBtn.type = 'button';
        sceneBtn.className = 'wn-scene-btn';
        sceneBtn.dataset.dossierReplayScene = String(node.num);
        if (node.sceneIds[0]) sceneBtn.dataset.sceneId = node.sceneIds[0];
        sceneBtn.onclick = () => triggerDossierSceneReplay({ stageNum: node.num, sceneIds: node.sceneIds });
      }
    }
    if (!journal.open) journal.showModal();
    journal.scrollTop = 0;
    return;
  }

  // --- TAB 1: Stage Dossier ("Дело этапа") ---
  const board = add('div', '', box);
  board.className = 'dossier-board';

  // 1. Cast strip ("Кто в деле") + Replay stage scene button
  const castSection = add('section', '', board);
  castSection.className = 'dossier-section dossier-cast';
  const castHead = add('div', '', castSection);
  castHead.className = 'dossier-block-label';
  add('span', t('dossierCastTitle'), castHead);
  const replayFallbackNote = add('p', '', castSection);
  replayFallbackNote.className = 'dossier-replay-note';
  replayFallbackNote.setAttribute('role', 'status');
  replayFallbackNote.hidden = true;
  const replayBtn = add('button', t('dossierReplayScene'), castHead);
  replayBtn.type = 'button';
  replayBtn.className = 'wn-scene-btn';
  replayBtn.dataset.dossierReplayScene = String(dossier.stageNum);
  if (dossier.sceneIds[0]) replayBtn.dataset.sceneId = dossier.sceneIds[0];
  replayBtn.onclick = () => triggerDossierSceneReplay({
    stageNum: dossier.stageNum,
    sceneIds: dossier.sceneIds,
    fallbackStatusEl: replayFallbackNote,
  });
  const stagePayoffs = (view.project.scenes || []).filter((sc) => sc.stage === dossier.stageNum && !sc.isOpener && sc.id !== dossier.sceneIds[0]);
  if (stagePayoffs.length) {
    const payoffBar = add('div', '', castSection);
    payoffBar.className = 'dossier-payoff-bar';
    for (const sc of stagePayoffs) {
      const pBtn = add('button', `💬 ${sc.title}`, payoffBar);
      pBtn.type = 'button';
      pBtn.className = 'wn-scene-btn is-payoff';
      pBtn.dataset.dossierReplayScene = String(dossier.stageNum);
      pBtn.dataset.sceneId = sc.id;
      pBtn.onclick = () => triggerDossierSceneReplay({
        stageNum: dossier.stageNum,
        sceneIds: [sc.id],
        fallbackStatusEl: replayFallbackNote,
      });
    }
  }

  const castGrid = add('div', '', castSection);
  castGrid.className = 'cast-grid';
  for (const person of dossier.cast) {
    const card = add('div', '', castGrid);
    card.className = 'cast-card';
    const ava = add('div', '', card);
    ava.className = person.avatar ? 'cast-ava' : 'cast-ava cast-ava-initials';
    if (person.avatar) {
      const img = document.createElement('img');
      img.src = person.avatar;
      img.alt = person.name;
      img.width = 46;
      img.height = 46;
      ava.append(img);
    } else {
      ava.textContent = person.initials || '•';
    }
    const info = add('div', '', card);
    info.className = 'cast-info';
    const nameEl = add('div', person.name, info);
    nameEl.className = 'cast-name';
    const roleEl = add('div', person.role, info);
    roleEl.className = 'cast-role';
    const stanceEl = add('div', person.stance, info);
    stanceEl.className = 'cast-stance';
  }

  // 2. Two-column Evidence & Goals Board
  const split = add('div', '', board);
  split.className = 'board-split';

  const cluesPanel = add('section', '', split);
  cluesPanel.className = 'pin-board is-alert dossier-clues';
  const cluesLabel = add('div', '', cluesPanel);
  cluesLabel.className = 'dossier-block-label';
  add('span', t('dossierCluesTitle'), cluesLabel);
  for (const clue of dossier.clues) {
    const cCard = add('div', '', cluesPanel);
    cCard.className = `clue-card is-${clue.tone}`;
    const ico = add('div', clue.icon, cCard);
    ico.className = 'clue-ico';
    ico.setAttribute('aria-hidden', 'true');
    const cBody = add('div', '', cCard);
    cBody.className = 'clue-body';
    const cHead = add('div', '', cBody);
    cHead.className = 'clue-head';
    add('span', clue.title, cHead);
    const metricEl = add('span', clue.metric, cHead);
    metricEl.className = 'clue-metric';
    const descEl = add('div', clue.desc, cBody);
    descEl.className = 'clue-desc';
  }

  const goalsList = resolveDossierGoals(view);
  const doneGoals = goalsList.filter((g) => g.status === 'done').length;
  const goalsPanel = add('section', '', split);
  goalsPanel.className = 'pin-board is-goals dossier-goals';
  const goalsLabel = add('div', '', goalsPanel);
  goalsLabel.className = 'dossier-block-label';
  add('span', t('dossierGoalsTitle', { done: doneGoals, total: goalsList.length }), goalsLabel);
  for (const g of goalsList) {
    const goalMeta = getGoalStatusMeta(g, { dossier: true });
    const tile = add('div', '', goalsPanel);
    tile.className = `goal-tile${goalMeta.status === 'done' ? ' is-done' : (goalMeta.status === 'active' ? ' is-active' : '')}`;
    add('span', `${goalMeta.glyph} ${g.label}`, tile);
    const tag = add('span', goalMeta.label, tile);
    tag.className = 'goal-status-tag';
  }

  // 3. Stack X-Ray ("Рентген Стека Бота")
  const tokensK = Math.max(0, Number(view.resources.contextK) || 0);
  const smartMax = Math.max(1, Number(view.resources.smartMax) || 100);
  const barScale = Math.max(smartMax, tokensK);
  const freeK = Math.max(0, smartMax - tokensK);

  const xray = add('section', '', board);
  xray.className = 'stack-xray';
  const xrayHead = add('div', '', xray);
  xrayHead.className = 'dossier-block-label';
  add('span', t('dossierXrayTitle', { tokens: tokensK, max: smartMax }), xrayHead);
  add('span', t('dossierXraySub'), xrayHead);

  const xrayBar = add('div', '', xray);
  xrayBar.className = 'xray-bar';
  if (!view.stack.length) {
    const emptySeg = add('div', t('dossierXrayEmpty', { max: smartMax }), xrayBar);
    emptySeg.className = 'xray-seg kind-free';
    emptySeg.style.flex = '1';
  } else {
    for (const blk of view.stack) {
      const kNum = Math.max(1, Number(blk.tokensK) || 0);
      const isJargon = Boolean(blk.jargon && !blk.clarified);
      const kind = isJargon ? 'jargon' : (blk.noise ? 'noise' : 'brief');
      const tagText = isJargon ? t('dossierXrayTagJargon') : (blk.noise ? t('dossierXrayTagNoise') : '');
      const seg = add('div', `${kNum}k${tagText ? ' · ' + tagText : ''}`, xrayBar);
      seg.className = `xray-seg kind-${kind}`;
      seg.style.width = `${Math.max(10, Math.round((kNum / barScale) * 100))}%`;
      seg.title = `${blk.label} (${kNum}k)`;
    }
    if (freeK > 0) {
      const freeSeg = add('div', t('dossierXrayFree', { k: freeK }), xrayBar);
      freeSeg.className = 'xray-seg kind-free';
      freeSeg.style.flex = '1';
    }
  }

  const xrayLegend = add('div', '', xray);
  xrayLegend.className = 'xray-legend';
  if (!view.stack.length) {
    add('span', t('dossierXrayEmpty', { max: smartMax }), xrayLegend);
  } else {
    for (const blk of view.stack) {
      const item = add('div', '', xrayLegend);
      item.className = 'xray-legend-item';
      const isJargon = Boolean(blk.jargon && !blk.clarified);
      const tagText = isJargon ? t('dossierXrayTagJargon') : (blk.noise ? t('dossierXrayTagNoise') : '');
      add('strong', `${blk.label} (${blk.tokensK}k)${tagText ? ' · ' + tagText : ''}`, item);
      if (blk.story) add('span', blk.story, item);
    }
  }

  // --- Preserved special-stage interactive panels & searchable archive ---
  const { materials, scenes } = view.project;
  const byId = new Map(materials.map(item => [item.id, item]));
  const name = item => item.label + ' v' + item.version;
  const reference = id => {
    const item = byId.get(id);
    return item ? item.title + ' · ' + name(item) + ' · ' + item.authorName : t('relMissing');
  };
  if (view.mission.release?.candidate) releaseResult(box, view.mission.release, view.project.materials, t);
  if (view.mission.release?.mapView || view.mission.billing?.id) {
    const link = add('button', 'wayfinder:map · ' + t('openWayfinderMap'));
    link.setAttribute('aria-haspopup', 'dialog');
    link.onclick = () => {
      journalOpener = null;
      journal.close();
      if (activeModal === 'pause') setModal(null);
      openWayfinderMap(kernel.S, t, stepAction, buildActionForecast, G.legalActions);
    };
  }
  if (view.project.readiness) {
    const rBoard = add('section', '');
    rBoard.id = 'readiness';
    add('h3', t('relReady'), rBoard);
    if (view.mission.release) {
      const r = view.mission.release;
      add('p', t('relEpic'), rBoard);
      add('p', t(r.api ? 'relFacts' : 'relBrief'), rBoard);
      for (const item of view.project.materials.filter(x => x.answers && x.stage === 10)) add('p', item.detail, rBoard);
      if (r.pending || !r.permissions.audience) add('b', t(r.pending ? 'relWaiting' : 'relUnknown'), rBoard);
    }
    for (const result of view.project.readiness) {
      const row = add('details', '', rBoard);
      add('summary', result.stage + ' · ' + result.title, row);
      if (result.limit) add('b', result.limit, row);
      if (!result.records.length) add('p', t('relMissing'), row);
      for (const item of result.records) {
        add('strong', [item.label + ' v' + item.version, item.authorName, item.stateLabel || item.statusLabel].join(' · '), row);
        add('p', item.detail, row);
        if (item.source) add('small', t('projectSource') + ' · ' + reference(item.source), row);
        if (item.checks.length) add('p', item.checks.join(' · '), row);
        if (item.limits.length) add('p', item.limits.join(' · '), row);
      }
      add('p', result.checkedOn || t('relCheck'), row);
    }
  }
  if (view.mission.taskCode === 'ANALYTICS-108') add('p', t('churnNeed'));
  if (view.project.access || view.project.churn) renderGuest(box, view.project.access || kernel.S.project.reportAccess, () => {
    addScenes(getViewModel(kernel.S, currentLocale).project.scenes);
    search.oninput();
  });
  if (view.mission.auth) {
    const auth = view.mission.auth;
    const authBox = add('section', '', box);
    authBox.className = 'dossier-special-panel';
    add('h3', 'AUTH-42 · ' + t('authTitle'), authBox);
    add('strong', t('speaker_denis') + ' · ' + t('authReady'), authBox);
    add('p', t('authCriteria'), authBox);
    add('p', t(auth.research ? 'authFacts' : 'authQuestion'), authBox);
    if (auth.report) {
      add('strong', 'arch-report.html · ' + t('authAlternatives'), authBox);
      for (const site of view.project.materials.find(x => x.id === auth.report).sites) {
        const row = add('details', '', authBox);
        add('summary', site + '.js', row);
        add('p', t('auth_' + site), row);
      }
      add('p', t('authCompare'), authBox);
      if (auth.adr) add('p', t('authADR'), authBox);
    }
  }

  const archiveWrap = add('section', '', box);
  archiveWrap.className = 'dossier-archive-wrap';
  add('h3', t('dossierArchiveHeading'), archiveWrap);
  add('p', t('projectInspect'), archiveWrap);
  const search = add('input', '', archiveWrap);
  search.type = 'search';
  search.id = 'project-search';
  search.placeholder = t('projectSearch');
  search.setAttribute('aria-label', search.placeholder);
  const empty = add('p', t('projectNoMatch'), archiveWrap);
  empty.setAttribute('role', 'status');
  empty.hidden = true;
  const archive = add('div', '', archiveWrap);
  archive.className = 'project-archive';
  const stack = add('details', '', archive);
  add('summary', t('projectStack') + ' · ' + view.resources.tokensLabel, stack);
  for (const b of view.stack) add('p', b.label + ' · ' + b.tokensK + 'k', stack);
  for (const [loc, key] of Object.entries({ link: 'projectLinks', repo: 'shelfTitle', tracker: 'projectTracker', history: 'projectTitle' })) {
    const group = add('section', '', archive);
    add('h3', t(key), group);
    const records = materials.filter(item => item.location === loc).reverse();
    if (!records.length) add('p', t('projectEmpty'), group);
    for (const item of records) {
      const row = add('details', '', group);
      const source = byId.get(item.source);
      const summary = add('summary', '', row);
      add('code', name(item), summary);
      add('small', t('debriefStageBadge', { n: item.stage }) + ' · ' + item.authorName + ' · ' + item.statusLabel + (item.tokensK ? ' · ' + item.tokensK + 'k' : ''), summary);
      add('b', item.title, row);
      if (item.order) {
        diagnosisTrace(row, view.project, item, t);
      }
      if (item.job) add('p', jobLine(item.job, t), row);
      if (item.jobs) for (const job of item.jobs) add('p', jobLine(job, t), row);
      if (item.needs?.length) add('p', t('graphWait') + ' ' + item.needs.join(' + '), row);
      for (const ref of item.references || []) add('p', reference(ref), row);
      if (item.reports) add('p', item.reports.join(' · '), row);
      if (item.stateLabel) add('b', ' · ' + item.stateLabel, row);
      if (!item.order) add('p', item.detail, row);
      if (source) add('p', t('projectSource') + ' · ' + name(source) + ' · ' + source.authorName, row);
      if (item.checks.length) add('p', item.checks.join(' → '), row);
      if (item.limits.length) add('p', '⚠ ' + item.limits.join(' · '), row);
    }
  }
  const sceneGroup = add('section', '', archive);
  add('h3', t('projectDialogs'), sceneGroup);
  const displayed = new Set();
  function addScenes(list) {
    for (const scene of list) {
      if (displayed.has(scene.id)) continue;
      displayed.add(scene.id);
      const row = add('details', '', sceneGroup);
      row.dataset.sceneId = scene.id;
      row.dataset.sceneStage = String(scene.stage);
      const summaryText = scene.title
        ? `${t('debriefStageBadge', { n: scene.stage })} · ${scene.title}`
        : t('debriefStageBadge', { n: scene.stage });
      add('summary', summaryText, row);
      for (const line of scene.lines) add('p', line.speaker + ' · ' + line.text, row);
      const openBtn = add('button', t('dossierReplaySceneShort'), row);
      openBtn.type = 'button';
      openBtn.className = 'wn-scene-btn archive-scene-replay';
      openBtn.dataset.dossierReplayScene = String(scene.stage);
      openBtn.dataset.sceneId = scene.id;
      openBtn.onclick = () => triggerDossierSceneReplay({ stageNum: scene.stage, sceneIds: [scene.id] });
    }
  }
  addScenes(scenes);
  sceneGroup.hidden = !scenes.length;
  const compare = add('details', '', archive);
  add('summary', t('projectCompare'), compare);
  add('p', t('projectContinue') + ' · ' + view.resources.tokensLabel, compare);
  for (const id of ['clear', 'compact', 'handoff']) {
    const forecast = view.actions.all.some(a => a.id === id) && buildActionForecast(id);
    add('b', '/' + id, compare);
    add('p', forecast ? forecast.text : t('projectUnavailable'), compare);
    if (forecast?.lossWarning) add('p', forecast.lossWarning, compare);
  }
  if (!view.assignments.length) add('p', t('projectNoJob'), compare);
  // Filter only the reading archive, leaving any current task controls intact.
  const normalize = value => value.toLowerCase().replace(/\s+/g, ' ').trim();
  search.oninput = () => {
    const query = normalize(search.value);
    const entries = [...archive.querySelectorAll(':scope > details, :scope > section > details')];
    for (const row of entries) row.hidden = !normalize(row.textContent).includes(query);
    for (const group of archive.querySelectorAll('section')) {
      group.hidden = (group === sceneGroup || !!query) && !group.querySelector(':scope > details:not([hidden])');
    }
    empty.hidden = entries.some(row => !row.hidden);
  };
  if (!journal.open) journal.showModal();
  journal.scrollTop = 0;
}

function sessionChange(id) {
  const S = kernel.S;
  if (S.mission.auth && id === 'clear' && !authSession(S,id)) return t(S.mission.auth.adr ? 'authReadPolicy' : 'authReadTask');
  if (S.mission.questionnaire?.answer && id === 'handoff') return t('churnExclude');
  if (id === 'clear' && S.mission.questionnaire?.answer && S.mission.wizardDone && !S.mission.grilled) return t('surveyRestore');
  if (S.mission.billing?.map && id === 'clear') return t('billRestore');
  if (authSession(S,id)) return t(authSession(S,id));
  if (id === 'clear' && S.mission.num === 2 && S.mission.triaged && S.stack.some(x=>x.kind==='summary-triage')) return t('inboxDone');
  if (id === 'clear' && S.mission.scenarioId === 'pay-checkout-setup' && S.mission.grilled && !S.mission.ticketsDone) return t(S.shelf.spec ? 'paySaved' : 'payLost');
  if (['clear','compact'].includes(id)) {
    const {restoreInputs}=GAME_RULES.campaignForecast(S,id);
    if (restoreInputs) {
      const missing=restoreInputs.map(x=>t(x.msgKey)+' +'+x.tokensK+'k');
      return [t(id==='compact'?'projectCompact':'projectReset'),t('projectMissing'),...missing].join(' · ');
    }
  }
  if (id === 'clear') return t('projectClear',{k:S.project.materials.find(x => x.id === S.mission.briefId)?.tokensK || 0});
  if (id === 'compact') return t('projectCompact');
  if (id !== 'handoff') return '';
  const dir = GAME_RULES.getHandoffPreview(S).dir;
  return t({out:'projectOut',back:'projectBack',external:'projectExternal',none:'projectNone'}[dir]);
}

const weekDesk = $('#week-desk');
const openWeekDesk = createDesk(weekDesk, t, escapeHtml, () => soundEngine.playClick());
function showWeekDesk(button, item) {
  const S = kernel.S;
  if (!isMainCampaignState(S) || S.campaignStart > 1 || activeDuelChallenge) return;
  hideCardInfo();
  openWeekDesk(S, formatUnit(currentLocale, 'hour', S.hoursLeft), button, item);
}
for (const button of document.querySelectorAll('.desk-open')) {
  button.addEventListener('click', () => showWeekDesk(button));
}

ui.debriefClose.addEventListener('click', () => { soundEngine.playClick(); setModal(null); });
if (ui.retroDebriefBtn) {
  ui.retroDebriefBtn.addEventListener('click', () => {
    soundEngine.playClick();
    debriefModalSource = 'stage';
    setModal('debrief');
  });
}
if (ui.transitionDebriefBtn) {
  ui.transitionDebriefBtn.addEventListener('click', () => {
    soundEngine.playClick();
    debriefModalSource = 'last-stage';
    setModal('debrief');
  });
}
ui.confirmNo.addEventListener('click', () => { soundEngine.playClick(); pendingConfirm = null; setModal(null); });
ui.confirmYes.addEventListener('click', () => {
  soundEngine.playClick();
  const pending = pendingConfirm;
  pendingConfirm = null;
  setModal(null);
  if (typeof pending === 'function') pending();
  else if (pending && typeof pending.run === 'function') pending.run();
});

ui.overtimeFinishBtn.addEventListener('click', () => stepAction('finish_run'));
ui.overtimeEnterBtn.addEventListener('click', () => stepAction('enter_overtime'));
ui.endBossBtn.addEventListener('click', () => { soundEngine.playClick(); startBossFight(); });
ui.endDailyBtn.addEventListener('click', () => {
  soundEngine.playClick();
  if (!resumeSavedDaily()) startDailyGrill();
});
ui.endArchiveBtn.addEventListener('click', () => { soundEngine.playClick(); openDailyArchiveInModes(); });
ui.missionPortrait.addEventListener('click', () => handleMattPortraitPoke(ui.missionPortrait));
ui.newsPortrait.addEventListener('click', () => handleMattPortraitPoke(ui.newsPortrait));
ui.endFreeRunBtn.addEventListener('click', () => {
  soundEngine.playClick();
  if (!resumeSavedFreeRun()) openFreeRunEntry();
});
ui.endCodexBtn.addEventListener('click', () => { soundEngine.playClick(); setModal('codex'); });
ui.endSameSeedBtn.addEventListener('click', () => {
  soundEngine.playClick();
  const sameSeed = kernel.S ? kernel.S.seed : initialSeed;
  const samePersona = kernel.S && kernel.S.persona ? kernel.S.persona.id : null;
  const isMatchingDuel = Boolean(
    activeDuelChallenge
    && activeDuelChallenge.mode === 'run'
    && Number(sameSeed) === Number(activeDuelChallenge.seed)
    && (samePersona || 'default') === (activeDuelChallenge.personaId || 'default')
  );
  startFreeRun(sameSeed, samePersona, {
    allowDuelPersona: isMatchingDuel,
    keepDuel: isMatchingDuel,
    isolated: Boolean(isolatedSession || isMatchingDuel),
  });
});
ui.watchEpilogueBtn.addEventListener('click', () => {
  soundEngine.playClick();
  const view = getViewModel(kernel.S, currentLocale);
  if (view.boss && view.boss.active) {
    openComicStrip('strip_boss_matt_twist', { isRewatch: true });
    return;
  }
  const arch = view.campaign.epilogue ? view.campaign.epilogue.id : 'architect';
  openComicStrip('strip_victory_epilogue', { archetypeId: arch, isRewatch: true });
});
if (ui.migrationNoticeClose) {
  ui.migrationNoticeClose.addEventListener('click', () => {
    soundEngine.playClick();
    migrationNoticeVisible = false;
    if (ui.migrationNoticeBar) ui.migrationNoticeBar.hidden = true;
  });
}
$('#skip-cards').addEventListener('click', () => {
  $('#hand-cards .playing-card:not(:disabled)')?.focus();
});

const BUILD_ID = '0.3.0-rc.20261216.2';
$('#copy-diagnostics').addEventListener('click', async () => {
  const S = kernel.S;
  const report = JSON.stringify({
    version: BUILD_ID, mode: GAME_RULES.resolveMode(S), stage: S.mission.num,
    seed: Number(S.seed), language: currentLocale, viewport: [innerWidth, innerHeight],
  });
  $('#diagnostic-result').textContent = await copyToClipboard(report) ? t('diagnosticDone') : report;
});

$('#retry-deadline').addEventListener('click', () => {
  setModal(null);
  retryCurrentStage();
});
ui.retryLevelBtn.addEventListener('click', retryCurrentStage);
function retryCurrentStage() {
  soundEngine.playClick();
  const prevState = kernel.S;
  resetRunUIState();
  if (levelEntrySnapshot) {
    preserveMonotonicRunFlags(levelEntrySnapshot, prevState, {
      recordRetry: true,
      retryStageNum: prevState && prevState.mission ? prevState.mission.num : 1,
    });
    G.restore(levelEntrySnapshot);
    persistCampaign();
  } else {
    startFreshCampaign(prevState.seed, {stageIndex:prevState.stage, skipRecordPlayed:true});
  }
}
ui.endResumeCampaignBtn.addEventListener('click', () => {
  soundEngine.playClick();
  if (!resumeSavedCampaign()) startFreshCampaign(initialSeed);
});
ui.restartBtn.addEventListener('click', () => {
  soundEngine.playClick();
  if (kernel.S && kernel.S.boss && kernel.S.boss.active) {
    startBossFight();
  } else if (kernel.S && kernel.S.daily && kernel.S.daily.active) {
    const isMatchingDuel = Boolean(
      activeDuelChallenge
      && activeDuelChallenge.mode === 'daily'
      && normalizeDailyDate(kernel.S.daily.dateStr) === normalizeDailyDate(activeDuelChallenge.date)
    );
    startDailyGrill(kernel.S.daily.dateStr, {
      keepDuel: isMatchingDuel,
      isolated: Boolean(isolatedSession || isMatchingDuel),
    });
  } else if (kernel.S && kernel.S.run && kernel.S.run.active) {
    const savedRun = (isolatedSession || activeDuelChallenge) ? loadSavedFreeRun() : null;
    if (savedRun) {
      const runDayNum = savedRun.state && savedRun.state.run ? (savedRun.state.run.day || 1) : 1;
      openConfirmModal({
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
    requestFreshCampaign((kernel.S ? kernel.S.seed : initialSeed) + 1);
  }
});

ui.panelRules.addEventListener('scroll', updateGuideScrollHint);
if (ui.guide) {
  ui.guide.addEventListener('toggle', () => {
    requestAnimationFrame(updateGuideScrollHint);
  }, true);
}
if (ui.guideScrollHint) {
  ui.guideScrollHint.addEventListener('click', () => {
    scrollContainerByStep(ui.panelRules, updateGuideScrollHint);
  });
}
window.addEventListener('resize', () => {
  syncFlaskProportions();
  vfxEngine.resize();
  syncArtStageSnapshot();
  updateEndScrollHint();
  updateGuideScrollHint();
  if (ui.cardInfo && !ui.cardInfo.hidden && infoOwner) {
    positionCardInfo(infoOwner, infoAnchorMeta);
  }
});
if (typeof ResizeObserver !== 'undefined' && ui.flaskTube) {
  const flaskRO = new ResizeObserver(() => {
    syncFlaskProportions();
  });
  flaskRO.observe(ui.flaskTube);
}
if (ui.botZonePill) {
  bindDisclosureTrigger(
    ui.botZonePill,
    () => (kernel.S ? buildStatDisclosurePayload('zone', getViewModel(kernel.S, currentLocale)) : null),
    { type: 'stat', id: 'zone' },
  );
}
ui.mobileToast.addEventListener('click', hideMobileToast);
ui.modalBackdrop.addEventListener('click', () => {
  if (activeModal === 'debrief' && debriefModalSource === 'transition') return;
  if (activeModal) {
    if (activeModal === 'confirm') pendingConfirm = null;
    soundEngine.playClick();
    setModal(null);
  }
});

document.addEventListener('pointermove', (e) => {
  const wasSuppressed = suppressHoverUntilMove;
  maybeReleaseSuppressHover(e);
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  if (wasSuppressed && !suppressHoverUntilMove && canUseHoverTooltip(e)) {
    const hoveredCard = e.target?.closest?.('.playing-card[data-ga-action]');
    if (hoveredCard && !hoveredCard.disabled) {
      const actId = hoveredCard.dataset.gaAction;
      showStackHoverPreview(actId);
      showCardInfo(actId, hoveredCard, { pin: false });
    }
  }
}, { capture: true });

let pointerDownResetTimer = 0;
document.addEventListener('pointerdown', (e) => {
  if (ui.objects && ui.objects.classList.contains('is-retro-defer')) {
    ui.objects.classList.remove('is-retro-defer');
  }
  if (pointerDownResetTimer) {
    clearTimeout(pointerDownResetTimer);
    pointerDownResetTimer = 0;
  }
  pointerDownInCardInfo = Boolean(
    (ui.cardInfo && ui.cardInfo.contains(e.target))
    || (infoOwner && infoOwner.contains(e.target))
  );
}, true);

document.addEventListener('pointerdown', (e) => {
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  const isLocaleToggle = Boolean(e.target && e.target.closest && e.target.closest('[data-ga-locale-switch]'));
  if (infoOwner && !infoOwner.contains(e.target) && !ui.cardInfo.contains(e.target) && !isLocaleToggle) {
    hideCardInfo({ restoreFocus: false });
  }
});

const schedulePointerDownReset = () => {
  if (pointerDownResetTimer) clearTimeout(pointerDownResetTimer);
  pointerDownResetTimer = setTimeout(() => {
    pointerDownResetTimer = 0;
    pointerDownInCardInfo = false;
  }, 0);
};
document.addEventListener('pointerup', schedulePointerDownReset, true);
document.addEventListener('pointercancel', schedulePointerDownReset, true);

if (ui.cardInfo) {
  ui.cardInfo.addEventListener('focusout', (e) => {
    if (!infoPinned || ui.cardInfo.hidden || pointerDownInCardInfo) return;
    const nextTarget = e.relatedTarget;
    if (!nextTarget) return;
    if (ui.cardInfo.contains(nextTarget)) return;
    if (nextTarget.closest && nextTarget.closest('[data-ga-locale-switch]')) return;
    const activeSheet = getActiveMobileSheetEl();
    if (activeSheet && activeSheet.contains(nextTarget)) return;
    hideCardInfo({ restoreFocus: false });
  });
}

window.addEventListener('keydown', (e) => {
  // The native desk dialog owns Tab and Escape. Keep the global mute shortcut.
  if ($('#project-journal').open || $('#workshop')?.open) return;
  if (weekDesk.open && !['m', 'M', 'ь', 'Ь'].includes(e.key)) return;
  if (ui.objects && ui.objects.classList.contains('is-retro-defer')) {
    ui.objects.classList.remove('is-retro-defer');
  }
  if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!kernel || !kernel.S) return;
  // Contain Tab / Shift+Tab inside any open modal dialog or mobile bottom sheet (F7 / F1)
  if (e.key === 'Tab') {
    const activeDialog = getActiveDialogEl();
    const activeSheet = activeDialog ? null : getActiveMobileSheetEl();
    const activeTrap = activeDialog || activeSheet;
    if (activeTrap) {
      const focusables = activeSheet && infoPinned && ui.cardInfo && !ui.cardInfo.hidden
        ? [...getFocusableIn(activeTrap), ...getFocusableIn(ui.cardInfo)]
        : getFocusableIn(activeTrap);
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const cur = document.activeElement;
      const inTrap = activeTrap.contains(cur) || Boolean(activeSheet && infoPinned && ui.cardInfo && !ui.cardInfo.hidden && ui.cardInfo.contains(cur));
      if (!inTrap) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && cur === first) {
        e.preventDefault();
        last.focus();
        return;
      }
      if (!e.shiftKey && cur === last) {
        e.preventDefault();
        first.focus();
        return;
      }
      if (activeSheet && infoPinned && ui.cardInfo && !ui.cardInfo.hidden) {
        const curIdx = focusables.indexOf(cur);
        if (curIdx >= 0) {
          const nextIdx = e.shiftKey
            ? (curIdx - 1 + focusables.length) % focusables.length
            : (curIdx + 1) % focusables.length;
          e.preventDefault();
          focusables[nextIdx].focus();
          return;
        }
      }
      return;
    }
  }

  const isInteractiveKeyTarget = (target) => Boolean(
    target && typeof target.closest === 'function' && target.closest('button, a, [role="button"]'),
  );
  const isEditableTarget = Boolean(
    e.target && typeof e.target.closest === 'function' && e.target.closest('input, textarea, select, [contenteditable="true"]'),
  );

  // Universal M / Ь master mute hotkey: works across comic & tour overlays, ignores editable inputs & OS modifiers
  if (
    !isEditableTarget
    && !e.repeat
    && !e.ctrlKey
    && !e.metaKey
    && !e.altKey
    && (e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь')
  ) {
    e.preventDefault();
    handleQuickMuteToggle({ showToast: true });
    return;
  }

  if (activeTour) {
    if (e.key === 'Escape') { e.preventDefault(); closeSpotlightTour(); return; }
    if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
      if (isInteractiveKeyTarget(e.target)) return;
      e.preventDefault();
      advanceTourStep(1);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      advanceTourStep(1);
      return;
    }
    if (e.key === 'ArrowLeft') { e.preventDefault(); advanceTourStep(-1); return; }
    return;
  }

  if (activeComic) {
    if (e.key === 'Escape') { e.preventDefault(); closeComicStrip(); return; }
    if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
      if (isInteractiveKeyTarget(e.target)) return;
      e.preventDefault();
      advanceComicPanel(1);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      advanceComicPanel(1);
      return;
    }
    if (e.key === 'ArrowLeft') { e.preventDefault(); advanceComicPanel(-1); return; }
    return;
  }

  if (activeModal === 'scene') {
    if (e.repeat) {
      if (e.key === ' ' || e.code === 'Space' || e.key === 'Escape') e.preventDefault();
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); closeSceneModal(); return; }
    if (e.key === ' ' || e.code === 'Space') {
      if (e.target && e.target.closest && e.target.closest('[data-ga-locale-switch]')) return;
      e.preventDefault();
      closeSceneModal();
      return;
    }
    return;
  }

  const blockingModal = hasBlockingModalOpen();

  if (e.key === 'Escape') {
    if ((activeModal === 'codex' || activeModal === 'guide') && bookHistory.length) {
      e.preventDefault();
      backInBook();
      return;
    }
    if (activeModal === 'debrief' && debriefModalSource === 'transition') {
      e.preventDefault();
      setModal(null);
      return;
    }
    if (blockingModal) return;
    if (infoPinned && !ui.cardInfo.hidden) { e.preventDefault(); hideCardInfo({ restoreFocus: true }); return; }
    if (moreDrawerOpen && !activeModal) {
      e.preventDefault();
      moreDrawerOpen = false;
      syncDOM();
      if (ui.moreToggleBtn && !ui.moreToggleBtn.hidden) ui.moreToggleBtn.focus({ preventScroll: true });
      return;
    }
    if (activeMobileSheet) { closeMobileSheet({ clearRetro: true }); syncDOM(); return; }
    if (pendingRetroReplaceChoice) { pendingRetroReplaceChoice = null; syncDOM(); return; }
    if (activeModal === 'confirm') pendingConfirm = null;
    if (activeModal !== null) { setModal(null); return; }
    if (G.status() === 'playing') { setModal('pause'); return; }
    return;
  }
  if (isEditableTarget) return;
  if (e.repeat) {
    if ((e.key >= '1' && e.key <= '9') || e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
    } else if (
      (e.key === 'Enter' || e.code === 'NumpadEnter')
      && e.target
      && typeof e.target.closest === 'function'
      && e.target.closest('#stage button, #stage [role="button"]')
    ) {
      e.preventDefault();
    }
    return;
  }
  if (activeMobileSheet) {
    if (
      activeMobileSheet === 'retro'
      && pendingRetroReplaceChoice
      && !blockingModal
      && activeModal === null
      && G.status() === 'playing'
    ) {
      const view = getViewModel(kernel.S, currentLocale);
      const maxSlots = view.maxRetroSlots || 4;
      const shelfFull = (view.synergies || []).length >= maxSlots;
      if (view.mission.retroWindow && shelfFull && e.key >= '1' && e.key <= String(maxSlots)) {
        const slotIdx = Number(e.key) - 1;
        if (slotIdx < (view.synergies || []).length) {
          e.preventDefault();
          stepAction({ id: pendingRetroReplaceChoice, replaceSlot: slotIdx });
        }
      }
    }
    return;
  }
  if (e.key === '?' || (e.shiftKey && e.key === '/')) {
    if (blockingModal || G.status() !== 'playing') return;
    setModal(activeModal === 'guide' ? null : 'guide');
    return;
  }
  if (e.key === 'l' || e.key === 'L' || e.key === 'д' || e.key === 'Д') {
    if (blockingModal || G.status() !== 'playing') return;
    setModal(activeModal === 'levels' ? null : 'levels');
    return;
  }
  if (e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'З') {
    if (blockingModal || isInFreeRunMap()) return;
    toggleAskMatt();
    return;
  }
  if (activeModal !== null || G.status() !== 'playing') return;

  const view = getViewModel(kernel.S, currentLocale);
  if (view.boss && view.boss.active) {
    if (e.key === ' ' || e.code === 'Space') {
      if (isInteractiveKeyTarget(e.target)) return;
      if (view.boss.superCharge >= 100) {
        e.preventDefault();
        stepAction('boss_super');
      }
      return;
    }
    const moveByKey = (view.boss.moves || []).find((mv) => mv.key === e.key && !mv.locked);
    if (moveByKey) {
      e.preventDefault();
      stepAction(moveByKey.id);
    }
    return;
  }
  if (view.mission.pendingReviewChoice) {
    const fixHours = view.mission.pendingReviewChoice.fixHours ?? 1;
    const allowReviewPush = view.policy ? Boolean(view.policy.allowReviewPush) : true;
    if (e.key === '1' && view.resources.hoursLeft >= fixHours) { e.preventDefault(); stepAction('review_fix'); }
    else if (e.key === '2' && allowReviewPush) { e.preventDefault(); stepAction('review_push'); }
    return;
  }
  if (view.mission.pendingGlossaryChoice) {
    const opts = view.mission.pendingGlossaryChoice.options || [];
    if (e.key === '1' && opts[0]) { e.preventDefault(); stepAction(opts[0].id); }
    else if (e.key === '2' && opts[1]) { e.preventDefault(); stepAction(opts[1].id); }
    return;
  }
  if (view.mission.pendingWayfinderChoice) {
    const opts = view.mission.pendingWayfinderChoice.options || [];
    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < opts.length) {
      e.preventDefault();
      stepAction(opts[idx].id);
    }
    return;
  }
  if (view.run.active && view.run.phase === 'map') {
    if (e.key === '1') { e.preventDefault(); stepAction('choose_node_0'); }
    else if (e.key === '2') { e.preventDefault(); stepAction('choose_node_1'); }
    return;
  }
  if (view.run.active && view.run.phase === 'overtime_choice') {
    if (e.key === '1') { e.preventDefault(); stepAction('finish_run'); }
    else if (e.key === '2') { e.preventDefault(); stepAction('enter_overtime'); }
    return;
  }

  if (view.mission.retroWindow) {
    const isCampaignRetro = Boolean(view.policy && view.policy.retroMode === 'campaign_interceptors');
    const maxSlots = view.maxRetroSlots || 4;
    const shelfFull = !isCampaignRetro && (view.synergies || []).length >= maxSlots;
    if (pendingRetroReplaceChoice && shelfFull && e.key >= '1' && e.key <= String(maxSlots)) {
      const slotIdx = Number(e.key) - 1;
      if (slotIdx < (view.synergies || []).length) {
        e.preventDefault();
        stepAction({ id: pendingRetroReplaceChoice, replaceSlot: slotIdx });
      }
      return;
    }
    const retroCards = view.actions.retro.filter((a) => !a.id.startsWith('retro-salvage-') && a.id !== 'retro_skip');
    if (e.key >= '1' && e.key <= '5') {
      const target = retroCards[Number(e.key) - 1];
      if (target) {
        e.preventDefault();
        selectRetroCard(target.id, shelfFull);
      }
      return;
    }
  } else if (
    (e.key === 'e' || e.key === 'E' || e.key === 'у' || e.key === 'У')
    && view.policy
    && view.policy.focusedTable
    && !view.mission.retroWindow
    && ((view.actions.moreSkills || []).length + (view.actions.moreBoundaries || []).length) > 0
  ) {
    e.preventDefault();
    toggleMoreDrawer();
    return;
  } else if (e.key >= '1' && e.key <= '5') {
    const isFocused = Boolean(view.policy && view.policy.focusedTable && Array.isArray(view.actions.focused));
    const slots = isFocused
      ? view.actions.focused
      : ((Array.isArray(view.actions.skillSlots) && view.actions.skillSlots.length)
        ? view.actions.skillSlots
        : view.actions.skills);
    const target = slots[Number(e.key) - 1];
    if (target && !target.empty && !target.unaffordable) {
      e.preventDefault();
      stepAction(target.id);
    }
    return;
  }
  const tryBoundaryHotkey = (id) => {
    const target = (view.actions.boundaries || []).find((b) => b.id === id);
    if (target && target.affordable !== false && !target.unaffordable) {
      stepAction(id);
    }
  };
  if (e.key === 'c' || e.key === 'C' || e.key === 'с' || e.key === 'С') {
    tryBoundaryHotkey('clear');
  } else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
    tryBoundaryHotkey('handoff');
  } else if (e.key === 's' || e.key === 'S' || e.key === 'ы' || e.key === 'Ы') {
    tryBoundaryHotkey('subagent');
  } else if (e.key === 'k' || e.key === 'K' || e.key === 'л' || e.key === 'Л') {
    tryBoundaryHotkey('compact');
  }
});

kernel.on((ev, payload) => {
  if (ev === 'reset' || ev === 'restore') {
    bookHistory.length = 0;
    bookPage = 'catalog';
    clearPendingAudioCues();
    clearVfxTimers();
    vfxEngine.clearAll();
    pendingTurnTrophyIds = [];
    hintData = null;
    activeMattPokeIndex = null;
    hintCountedThisTurn = false;
    directHintCountedThisTurn = false;
    pendingRetroReplaceChoice = null;
    moreDrawerOpen = false;
    mobileFocusedAction = null;
    mobileCommitInFlight = false;
    closeMobileSheet({ clearRetro: true, restoreFocus: false });
    if (G.status() === 'playing') {
      victoryRecordedForRun = false;
      lastRunEarnedTrophies = [];
    }
    if (ev === 'reset') {
      hintsUsed = 0;
      runHintsUsed = 0;
      levelEntrySnapshot = G.snapshot();
    }
    lastKnownStage = kernel.S ? kernel.S.stage : null;
    const view = kernel.S ? getViewModel(kernel.S, currentLocale) : null;
    if (view) {
      const milestoneSync = syncMilestoneRecords(view);
      syncOutcomeRecords(view);
      pendingTurnTrophyIds = [];
      if (milestoneSync && milestoneSync.changed && ev === 'restore' && G.status() === 'playing') {
        persistActiveState();
      }
    }
    syncJitCuesOnView(view, { reset: true });
    syncDOM(view);
  } else if (ev === 'step') {
    completeAcceptedStep(payload, activeUiStepContext);
  }
});

// =========================================================
// BOOTSTRAP
// =========================================================
function hideBootLocaleError() {
  const el = document.getElementById('boot-locale-error');
  if (el) el.hidden = true;
}

function showBootLocaleError(onRetry) {
  let el = document.getElementById('boot-locale-error');
  if (!el) {
    el = document.createElement('div');
    el.id = 'boot-locale-error';
    el.setAttribute('role', 'alert');
    el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(16,19,26,0.92);color:#fff8e8;font-family:system-ui,-apple-system,sans-serif;';
    el.innerHTML =
      '<div style="max-width:460px;width:100%;padding:24px;background:#1c2333;border:3px solid #f7c948;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,0.45);text-align:center;">'
      + '<h2 style="margin:0 0 10px;font-size:20px;line-height:1.25;">Skill Grill</h2>'
      + '<p style="margin:0 0 8px;font-size:15px;line-height:1.45;">Could not load language files. Check your connection and try again.</p>'
      + '<p style="margin:0 0 8px;font-size:14px;line-height:1.45;opacity:0.88;">无法加载语言文件，请检查网络连接后重试。</p>'
      + '<p style="margin:0 0 18px;font-size:14px;line-height:1.45;opacity:0.86;">Не удалось загрузить языковые файлы. Проверьте сеть и попробуйте снова.</p>'
      + '<button id="boot-locale-retry-btn" type="button" style="cursor:pointer;padding:10px 20px;font-size:15px;font-weight:700;background:#f7c948;color:#141821;border:2px solid #141821;border-radius:8px;">Retry · 重试 · Повторить</button>'
      + '</div>';
    document.body.appendChild(el);
  }
  el.hidden = false;
  const retryBtn = el.querySelector('#boot-locale-retry-btn');
  if (retryBtn) {
    retryBtn.disabled = false;
    retryBtn.onclick = () => {
      retryBtn.disabled = true;
      onRetry();
    };
  }
}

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
    showBootLocaleError(() => { boot(); });
    return;
  }
  hideBootLocaleError();
  currentLocale = loadedLocale;
  dict = getLocalePack(currentLocale);
  applyStaticI18n();

  const startLvl = Number(query.get('level'));
  const rawDuelParam = query.get('challenge') || query.get('duel');
  const parsedChallenge = parseDuelFromSearch(location.search);
  let pendingBootNotice = null;
  if (parsedChallenge) {
    const hasRulesetMismatch = parsedChallenge.ruleset !== undefined
      && Number(parsedChallenge.ruleset) !== DUEL_RULESET_VERSION;
    activeDuelChallenge = hasRulesetMismatch ? null : parsedChallenge;
    if (hasRulesetMismatch) {
      pendingBootNotice = pickLocaleCopy({
        en: {
          stamp: 'DUEL · RULESET MISMATCH',
          text: `This duel link was created for another ruleset version (ruleset v${parsedChallenge.ruleset}, current v${DUEL_RULESET_VERSION}). Target comparison is disabled — you can still play without comparison.`,
        },
        zh: {
          stamp: '对决 · 规则版本不匹配',
          text: `此对决链接来自其他规则版本（ruleset v${parsedChallenge.ruleset}，当前为 v${DUEL_RULESET_VERSION}）。目标对比已关闭，但你仍可正常游玩。`,
        },
        ru: {
          stamp: 'ДУЭЛЬ · ВЕРСИЯ ПРАВИЛ',
          text: `Ссылка дуэли создана для другой версии правил (ruleset v${parsedChallenge.ruleset}, сейчас v${DUEL_RULESET_VERSION}). Сравнение цели отключено — можно сыграть партию без сравнения.`,
        },
      });
    }
    if (parsedChallenge.mode === 'daily') {
      startDailyGrill(parsedChallenge.date || getTodayDateStr(), { keepDuel: !hasRulesetMismatch, isolated: true });
    } else if (parsedChallenge.mode === 'run') {
      startFreeRun(Number(parsedChallenge.seed) || generateFreshRunSeed(), parsedChallenge.personaId || 'default', {
        allowDuelPersona: true,
        keepDuel: !hasRulesetMismatch,
        isolated: true,
      });
    }
  } else {
    if (rawDuelParam) {
      pendingBootNotice = pickLocaleCopy({
        en: {
          stamp: 'DUEL LINK',
          text: 'The duel link is malformed or has an invalid date. Opened standard mode instead.',
        },
        zh: {
          stamp: '对决链接',
          text: '对决链接格式有误或日期无效，已改为打开标准模式。',
        },
        ru: {
          stamp: 'ДУЭЛЬ',
          text: 'Код дуэли повреждён или содержит неверную дату. Запущен обычный режим.',
        },
      });
    }
    if (query.get('mode') === 'boss') {
      startBossFight(hasSeedParam ? initialSeed : generateFreshRunSeed());
    } else if (query.get('mode') === 'daily') {
      const rawDateParam = query.get('date');
      const strictDate = rawDateParam ? parseStrictDailyDate(rawDateParam) : null;
      const targetDate = strictDate || getTodayDateStr();
      if (targetDate === getTodayDateStr() && !hasSeedParam) {
        if (!resumeSavedDaily(targetDate)) startDailyGrill(targetDate);
      } else {
        startDailyGrill(targetDate, { isolated: hasSeedParam });
      }
    } else if (query.get('mode') === 'run') {
      if (!hasSeedParam) {
        if (!resumeSavedFreeRun()) startFreeRun(generateFreshRunSeed());
      } else {
        startFreeRun(initialSeed, null, { isolated: true });
      }
    } else if (Number.isInteger(startLvl) && startLvl >= 1 && startLvl <= STAGE_SLOTS.length) {
      // Loading a link must never silently replace another saved week.
      const saved = loadSavedCampaign();
      if (hasSeedParam) {
        startFreshCampaign(initialSeed, {stageIndex:startLvl - 1, skipRecordPlayed:true, allowAutosave:false});
      } else if (saved && hasCampaignProgressState(saved.state) && resumeSavedCampaign()) {
        chooseCampaignStage(startLvl - 1, initialSeed);
      } else {
        startFreshCampaign(initialSeed, {stageIndex:startLvl - 1, skipRecordPlayed:true});
      }
      if (!hasSeedParam) {
        const url = new URL(location.href);
        url.searchParams.delete('level');
        history.replaceState(history.state, '', url);
      }
    } else if (!hasSeedParam && (query.get('mode') === 'campaign' ? resumeSavedCampaign() : resumeLastActiveMode())) {
      // An explicit campaign link must never resume a side mode.
    } else {
      isolatedSession = false;
      activeSessionId = !hasSeedParam ? generateSessionId() : null;
      activeSessionRev = 0;
      if (!hasSeedParam) captureSessionBaseline(CAMPAIGN_SAVE_KEY);
      else clearSessionBaseline();
      staleSession = false;
      storageSaveWarning = false;
      const rng = makeRng(initialSeed);
      const next = {
        _rng: rng.state,
        seed: initialSeed,
        turn: 0,
        log: [],
        ...GAME_RULES.makeCampaignState(initialSeed, { rand: () => rng.rand() }, {
          campaignRunCount: hasSeedParam ? 0 : meta.campaignRunCount,
          recentScenarios: hasSeedParam ? [] : meta.recentScenarios,
          hideBadgesFromAct1: meta.hideBadgesFromAct1,
        }),
      };
      next._rng = rng.state;
      G.restore(next);
      levelEntrySnapshot = G.snapshot();
      if (!hasSeedParam) persistActiveState();
      maybeOpenStripForCurrentState();
    }
  }

  if (query.get('codex') === '1') {
    activeComic = null;
    activeTour = null;
    ui.comicOverlay.hidden = true;
    ui.tourOverlay.hidden = true;
    standaloneCodex = true;
    activeModal = 'codex';
  }

  syncReducedMotionAttr();
  syncDOM();
  if (standaloneCodex && query.get('gallery') === '1') {
    followBookLink('gallery', $('#book-tools [data-book="gallery"]'));
  }
  if (pendingBootNotice) {
    showNoticeToast(pendingBootNotice.stamp, pendingBootNotice.text, { tone: 'tradeoff', durationMs: 6000 });
  }
  window.__GA_READY__ = true;
  if (performance.mark) performance.mark('ga:first-playable-frame');
  idlePrefetchAssets([...IDLE_PREFETCH_NIGHT_BOUNDARIES, ...IDLE_PREFETCH_NEAR_CARDS], {
    prefetchedStore: prefetchedAssets,
  });
}

boot();
