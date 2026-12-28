// Persistence layer: localStorage keys, validation/migration, revisions, reset-generation fencing,
// cross-tab storage sync, sessionScope isolation, profile/trophy/codex/mastery records.

import {
  applyDailyOutcome,
  normalizeDailyDate,
  parseStrictDailyDate,
  recomputeDailyStats,
} from './daily.js';
import {
  BOSS_ATTACKS,
  BOSS_MOVES,
  BOSS_REMATCH_PATTERNS,
} from './boss.js';
import { PERSONAS, TROPHIES } from './scenarios.js';
import { sanitizeDuelNickname } from './duels.js';
import GAME_RULES, {
  buildDuelVerdictData,
  evaluateOutcomeTrophies,
  getViewModel,
  migrateTrophyIds,
  preserveMonotonicRunFlags,
} from './rules.js';
import {
  DEFAULT_CODEX_SEEN,
  collectCodexUnlocks,
  sanitizeCodexSeen,
} from './codex.js';
import {
  confirmations,
  lessons,
  masteryStageIdForState,
  mergeMastery,
} from './guide.js';
import {
  AUDIO_MIX_STORAGE_KEY,
  AUDIO_STORAGE_KEY,
  syncAudioFromStorage,
} from './sound.js';
import {
  LANG_STORAGE_KEY,
  SUPPORTED_LOCALES,
} from './i18n/index.js';
import {
  escapeHtml,
  getTodayDateStr,
  isMainCampaignState,
  isPlainObject,
  makeRng,
  normalizeLegacySavedStatePortraits,
  safeNonNegNumber,
  sanitizeNumberArray,
  sanitizeStringArray,
  supportsCodexProgression,
  toSafeNonNegInt,
} from './ui-shared.js';

export const META_KEY = 'skill-grill-meta-v1';

export const CAMPAIGN_SAVE_KEY = 'skill-grill-campaign-v3';

export const RUN_SAVE_KEY = 'skill-grill-run-v1';

export const DAILY_SAVE_KEY = 'skill-grill-daily-v1';

export const BOSS_SAVE_KEY = 'skill-grill-boss-v1';

export const ACTIVE_MODE_KEY = 'skill-grill-active-mode-v1';

export const SEEN_STRIPS_KEY = 'skill-grill-seen-strips-v1';

export const UNLOCKED_STRIPS_KEY = 'skill-grill-unlocked-strips-v1';

export const TOUR_SEEN_KEY = 'skill_grill_tour_seen_v1';

export const RUN_RECORD_KEY = 'skill-grill-run-record-v1';

export const DAILY_HISTORY_KEY = 'skill-grill-daily-history-v1';

export const LESSONS_KEY = 'skill-grill-viewed-lessons-v1';

export const MASTERY_KEY = 'skill-grill-mastery-v1';

export const REPLAY_KEY = 'skill-grill-replay-v1';

export const CODEX_SEEN_KEY = 'skill-grill-codex-seen-v1';

export const RESET_GEN_KEY = 'skill-grill-reset-gen-v1';

export const PROGRESS_STORAGE_KEYS = new Set([
  META_KEY,
  CAMPAIGN_SAVE_KEY,
  RUN_SAVE_KEY,
  DAILY_SAVE_KEY,
  BOSS_SAVE_KEY,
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

export function readResetGeneration() {
  try {
    const raw = localStorage.getItem(RESET_GEN_KEY);
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

const VALID_TROPHY_IDS = new Set(TROPHIES.map((tr) => tr.id));
const VALID_STICKER_IDS = new Set(['zen_master', 'run_winner', 'king_duct_tape', 'survived_vibecode']);
const VALID_PERSONA_IDS = new Set(PERSONAS.map((p) => p.id));
const BOSS_ATTACK_BY_ID = new Map(BOSS_ATTACKS.map((a) => [a.id, a]));
const VALID_BOSS_PATTERN_IDS = new Set(BOSS_REMATCH_PATTERNS);
const VALID_MOVE_COLORS = new Set(['green', 'yellow', 'red']);

export function sanitizeEquippedBadge(raw, unlockedTrophies = []) {
  if (!isPlainObject(raw)) return null;
  const kind = raw.kind === 'sticker' ? 'sticker' : (raw.kind === 'trophy' ? 'trophy' : '');
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!kind || !id) return null;
  if (kind === 'trophy' && !VALID_TROPHY_IDS.has(id)) return null;
  if (kind === 'sticker' && !VALID_STICKER_IDS.has(id)) return null;
  if (Array.isArray(unlockedTrophies) && !unlockedTrophies.includes(id)) return null;
  return { kind, id };
}
export const TAB_WRITER_ID = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function validateAndMigrateSavedState(st) {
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
  if (typeof st.turn !== 'number' || !Number.isInteger(st.turn) || st.turn < 0 || st.turn > 5000) return null;
  if (st._rng !== undefined && (typeof st._rng !== 'number' || !Number.isFinite(st._rng))) return null;
  if (st._rng === undefined) st._rng = Math.imul((Number(st.seed) >>> 0) || 1, 2654435761) >>> 0;
  const numFields = [
    st.seed, st.stage, st.totalStages, st.stagesCleared,
    st.hoursLeft, st.hoursLimit, st.repoHealth, st.maxRepoHealth,
    st.contextK, st.score, st.mission.num, st.mission.act, st.mission.difficulty,
  ];
  if (!numFields.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  if (!Number.isInteger(st.stage) || st.stage < 0 || st.stage > 50) return null;
  if (!Number.isInteger(st.stagesCleared) || st.stagesCleared < 0 || st.stagesCleared > 50) return null;
  if (st.hoursLeft < 0 || st.hoursLeft > 200 || st.hoursLimit < 0 || st.hoursLimit > 200) return null;
  if (st.contextK < 0 || st.contextK > 2000 || st.score < -100000 || st.score > 1000000) return null;
  if (!Array.isArray(st.shelf.retroChips) || !Array.isArray(st.future)) return null;
  if (st.stack.length > 200 || st.future.length > 20 || st.shelf.retroChips.length > 12) return null;
  if (!st.shelf.retroChips.every((cid) => typeof cid === 'string' && cid.length > 0)) return null;
  if (st.mission.midEventsFired !== undefined && !Array.isArray(st.mission.midEventsFired)) return null;
  st.mission.midEventsFired = Array.isArray(st.mission.midEventsFired)
    ? st.mission.midEventsFired.filter((id) => typeof id === 'string' && id.length > 0)
    : [];
  for (const fm of st.future) {
    if (
      !isPlainObject(fm)
      || typeof fm.num !== 'number' || !Number.isFinite(fm.num)
      || typeof fm.hoursBudget !== 'number' || !Number.isFinite(fm.hoursBudget) || fm.hoursBudget < 0 || fm.hoursBudget > 200
      || !Array.isArray(fm.startStack) || fm.startStack.length > 200
    ) {
      return null;
    }
    for (const blk of fm.startStack) {
      if (!isPlainObject(blk) || typeof blk.tokensK !== 'number' || !Number.isFinite(blk.tokensK) || blk.tokensK < 0 || blk.tokensK > 500) return null;
    }
    if (fm.midEventsFired !== undefined && !Array.isArray(fm.midEventsFired)) return null;
    fm.midEventsFired = Array.isArray(fm.midEventsFired)
      ? fm.midEventsFired.filter((id) => typeof id === 'string' && id.length > 0)
      : [];
  }
  for (const blk of st.stack) {
    if (!isPlainObject(blk) || typeof blk.tokensK !== 'number' || !Number.isFinite(blk.tokensK) || blk.tokensK < 0 || blk.tokensK > 500) return null;
  }
  if (st.daily && st.daily.active) {
    if (!isPlainObject(st.daily) || !parseStrictDailyDate(st.daily.dateStr)) return null;
    if (st.daily.stageMoves !== undefined) {
      if (
        !Array.isArray(st.daily.stageMoves)
        || st.daily.stageMoves.length > 2
        || st.daily.stageMoves.some((row) => !Array.isArray(row))
      ) {
        return null;
      }
      st.daily.stageMoves = st.daily.stageMoves.map((row) => (
        row.filter((c) => typeof c === 'string' && VALID_MOVE_COLORS.has(c)).slice(-80)
      ));
      while (st.daily.stageMoves.length < 2) st.daily.stageMoves.push([]);
    }
  }
  if (st.run && st.run.active) {
    const validPhases = new Set(['map', 'stage', 'overtime_choice', 'finished']);
    if (!isPlainObject(st.run) || !validPhases.has(st.run.phase)) return null;
    if (!Array.isArray(st.run.usedScenarioIds) || !Array.isArray(st.run.completedNodes) || !Array.isArray(st.run.mapDays)) {
      return null;
    }
    if (st.run.usedScenarioIds.length > 400 || st.run.completedNodes.length > 400 || st.run.mapDays.length > 400) return null;
    if (!st.run.usedScenarioIds.every((id) => typeof id === 'string')) return null;
    if (!st.run.completedNodes.every(isPlainObject) || !st.run.mapDays.every(isPlainObject)) return null;
    if (st.run.phase === 'map') {
      if (!Array.isArray(st.run.currentChoices) || st.run.currentChoices.length === 0) return null;
      for (const ch of st.run.currentChoices) {
        if (!isPlainObject(ch) || typeof ch.type !== 'string' || typeof ch.scenarioId !== 'string') return null;
      }
    }
  }
  if (st.boss && st.boss.active) {
    if (!isPlainObject(st.boss) || !isPlainObject(st.boss.currentAttack)) return null;
    const bossNums = [st.boss.bossHp, st.boss.bossMaxHp, st.boss.playerHp, st.boss.playerMaxHp, st.boss.round, st.boss.phase];
    if (!bossNums.every((n) => typeof n === 'number' && Number.isInteger(n))) return null;
    if (st.boss.bossMaxHp < 1 || st.boss.bossMaxHp > 1000) return null;
    if (st.boss.bossHp < 1 || st.boss.bossHp > st.boss.bossMaxHp) return null;
    if (st.boss.playerMaxHp < 1 || st.boss.playerMaxHp > 500) return null;
    if (st.boss.playerHp < 1 || st.boss.playerHp > st.boss.playerMaxHp) return null;
    if (st.boss.round < 1 || st.boss.round > 500) return null;
    if (st.boss.phase !== 1 && st.boss.phase !== 2) return null;
    const catAtk = typeof st.boss.currentAttack.id === 'string' ? BOSS_ATTACK_BY_ID.get(st.boss.currentAttack.id) : null;
    if (!catAtk || st.boss.currentAttack.counterId !== catAtk.counterId || st.boss.currentAttack.dmg !== catAtk.dmg) return null;
    st.boss.currentAttack = {
      ...catAtk,
      ...(st.boss.currentAttack.isCdTrap ? { isCdTrap: true } : {}),
    };
    if (st.boss.lockedMoveId != null && (typeof st.boss.lockedMoveId !== 'string' || !Object.hasOwn(BOSS_MOVES, st.boss.lockedMoveId))) {
      return null;
    }
    if (st.boss.pattern !== undefined && (typeof st.boss.pattern !== 'string' || !VALID_BOSS_PATTERN_IDS.has(st.boss.pattern))) {
      return null;
    }
    st.boss.attackBag = Array.isArray(st.boss.attackBag)
      ? st.boss.attackBag.filter((id) => typeof id === 'string' && BOSS_ATTACK_BY_ID.has(id)).slice(0, 50)
      : [];
    st.boss.superCharge = Math.min(100, toSafeNonNegInt(st.boss.superCharge));
    st.boss.combo = Math.min(500, toSafeNonNegInt(st.boss.combo));
    st.boss.maxCombo = Math.min(500, Math.max(st.boss.combo, toSafeNonNegInt(st.boss.maxCombo)));
  }
  // Normalize numeric counters (guards against malformed localStorage strings/HTML)
  st.peakTokens = Math.min(2000, toSafeNonNegInt(st.peakTokens));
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
  // Safe migration defaults & size bounds for optional/newer fields
  if (!Array.isArray(st.lastCascade)) st.lastCascade = [];
  if (!Array.isArray(st.playedScenarios)) st.playedScenarios = [];
  if (!Array.isArray(st.playedSkills)) st.playedSkills = [];
  if (!Array.isArray(st.levelLog)) st.levelLog = [];
  if (!Array.isArray(st.runLog)) st.runLog = [];
  if (!Array.isArray(st.moveHistory)) st.moveHistory = [];
  if (!Array.isArray(st.handSlots)) st.handSlots = [];
  if (st.levelLog.length > 2000 || st.runLog.length > 5000 || st.handSlots.length > 30) return null;
  st.levelLog = st.levelLog.slice(-500);
  st.runLog = st.runLog.slice(-2000);
  st.moveHistory = st.moveHistory.slice(-80);
  st.playedScenarios = st.playedScenarios.slice(-200);
  st.playedSkills = st.playedSkills.slice(-100);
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
  st.settings.hideBadgesFromAct1 = st.settings.hideBadgesFromAct1 === true;
  if (typeof st.hardcoreQualified !== 'boolean') {
    st.hardcoreQualified = st.settings.hideBadgesFromAct1;
  }
  st.totalStages = Math.max(1, Math.min(20, Math.round(st.totalStages)));
  st.shelf.ticketsTotal = Math.min(20, toSafeNonNegInt(st.shelf.ticketsTotal));
  st.shelf.ticketsDoneCount = Math.min(20, toSafeNonNegInt(st.shelf.ticketsDoneCount));
  if (st.mission.ticketsTotal !== undefined) {
    st.mission.ticketsTotal = Math.min(20, toSafeNonNegInt(st.mission.ticketsTotal));
  }
  if (isPlainObject(st.shelf.wayfinderMap)) {
    st.shelf.wayfinderMap.resolved = Math.min(20, toSafeNonNegInt(st.shelf.wayfinderMap.resolved));
    st.shelf.wayfinderMap.total = Math.min(20, toSafeNonNegInt(st.shelf.wayfinderMap.total));
  }
  const sanitizeForecastEntry = (entry) => {
    if (!isPlainObject(entry) || !isPlainObject(entry.forecast)) return;
    entry.forecast.reviewRisk = Math.min(100, toSafeNonNegInt(entry.forecast.reviewRisk));
    if (entry.forecast.hours !== undefined) entry.forecast.hours = toSafeNonNegInt(entry.forecast.hours);
    if (entry.forecast.hoursAfter !== undefined) entry.forecast.hoursAfter = toSafeNonNegInt(entry.forecast.hoursAfter);
    if (entry.spentHours !== undefined) entry.spentHours = toSafeNonNegInt(entry.spentHours);
  };
  for (const entry of st.levelLog) sanitizeForecastEntry(entry);
  for (const entry of st.runLog) sanitizeForecastEntry(entry);
  if (isPlainObject(st.lastStageDebrief)) {
    st.lastStageDebrief.hoursLeft = toSafeNonNegInt(st.lastStageDebrief.hoursLeft);
    st.lastStageDebrief.hoursLimit = toSafeNonNegInt(st.lastStageDebrief.hoursLimit);
    if (Array.isArray(st.lastStageDebrief.entries)) {
      for (const entry of st.lastStageDebrief.entries) sanitizeForecastEntry(entry);
    }
  }
  st.repoHealth = Math.max(0, Math.min(100, Math.round(st.repoHealth)));
  st.maxRepoHealth = Math.max(1, Math.min(100, Math.round(st.maxRepoHealth)));
  st.hoursLeft = Math.max(0, Math.round(st.hoursLeft));
  const isRunZeroHourPhase = Boolean(st.run && st.run.active && (st.run.phase === 'map' || st.run.phase === 'overtime_choice'));
  st.hoursLimit = Math.max(isRunZeroHourPhase ? 0 : 1, Math.round(st.hoursLimit));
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

export function enforceMonotonicCleanRunForfeit(target, sourceState = null) {
  if (!isPlainObject(target)) return target;
  return preserveMonotonicRunFlags(target, sourceState);
}

export function isSameCampaignIdentity(a, b) {
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  return Number(a.seed) === Number(b.seed)
    && (Number(a.campaignRunCount) || 0) === (Number(b.campaignRunCount) || 0);
}

export function isValidLevelEntrySnapshotFor(entry, state) {
  if (!isPlainObject(entry) || !isPlainObject(state)) return false;
  if (!isPlainObject(entry.mission) || !isPlainObject(state.mission)) return false;
  if (Boolean(entry.run && entry.run.active) !== Boolean(state.run && state.run.active)) return false;
  if (Boolean(entry.daily && entry.daily.active) !== Boolean(state.daily && state.daily.active)) return false;
  if (Boolean(entry.boss && entry.boss.active) !== Boolean(state.boss && state.boss.active)) return false;
  if (Number(entry.stage) !== Number(state.stage)) return false;
  if (Number(entry.mission.num) !== Number(state.mission.num)) return false;
  if (isMainCampaignState(state) && !isSameCampaignIdentity(entry, state)) return false;
  try {
    return GAME_RULES.status(entry) === 'playing';
  } catch {
    return false;
  }
}

export function createStorageController({ ui, appState, kernel, G, t, coord }) {

  function loadJson(key, fallback) {
    let raw;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return fallback;
    }
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      try {
        localStorage.removeItem(key);
      } catch { /* ignore */ }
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

  function loadRunRecordFromStorage() {
    const raw = loadPlainObject(RUN_RECORD_KEY);
    const bestDays = safeNonNegNumber(raw.bestDays, 0);
    const maxPossibleOt = Math.max(0, bestDays - 5);
    const rawBestOt = safeNonNegNumber(raw.bestOvertime, 0);
    return {
      bestDays,
      bestOvertime: Math.min(rawBestOt, maxPossibleOt),
      bestSeed: safeNonNegNumber(raw.bestSeed, 0),
      runsFinished: safeNonNegNumber(raw.runsFinished, 0),
    };
  }

  function loadDailyHistoryFromStorage() {
    const raw = loadPlainObject(DAILY_HISTORY_KEY);
    return recomputeDailyStats(raw.playedDates, getTodayDateStr());
  }

  function refreshDailyStreakForToday() {
    const fresh = recomputeDailyStats(appState.dailyHistory.playedDates, getTodayDateStr());
    Object.assign(appState.dailyHistory, fresh);
    return appState.dailyHistory;
  }

  function loadMetaFromStorage() {
    const raw = loadPlainObject(META_KEY);
    const trophies = migrateTrophyIds(sanitizeStringArray(raw.trophies)).filter((id) => VALID_TROPHY_IDS.has(id));
    const unseenTrophies = migrateTrophyIds(sanitizeStringArray(raw.unseenTrophies)).filter((id) => VALID_TROPHY_IDS.has(id));
    const clearedStages = [...new Set(sanitizeNumberArray(raw.clearedStages).filter((n) => n >= 1 && n <= 10))].sort((a, b) => a - b);
    const selectedPersona = typeof raw.selectedPersona === 'string' && VALID_PERSONA_IDS.has(raw.selectedPersona)
      ? raw.selectedPersona
      : 'default';
    return {
      campaignRunCount: Math.min(100000, safeNonNegNumber(raw.campaignRunCount, 0)),
      rotateFinale: raw.rotateFinale === true,
      recentScenarios: sanitizeStringArray(raw.recentScenarios).slice(-18),
      hideBadgesFromAct1: raw.hideBadgesFromAct1 === true,
      clearedStages,
      seenCues: sanitizeStringArray(raw.seenCues).slice(-100),
      bossUnlocked: raw.bossUnlocked === true,
      bossDefeated: raw.bossDefeated === true,
      bossCertificateJson: typeof raw.bossCertificateJson === 'string' ? raw.bossCertificateJson : '',
      bossRematchCount: Math.min(100000, safeNonNegNumber(raw.bossRematchCount, 0)),
      lastBossPattern: typeof raw.lastBossPattern === 'string' && VALID_BOSS_PATTERN_IDS.has(raw.lastBossPattern) ? raw.lastBossPattern : null,
      trophies,
      unseenTrophies,
      equippedBadge: sanitizeEquippedBadge(raw.equippedBadge, trophies),
      duelNickname: sanitizeDuelNickname(raw.duelNickname),
      goldenBot: raw.goldenBot === true,
      deskNewItems: Math.min(100, safeNonNegNumber(raw.deskNewItems, 0)),
      bestCleanBoundaryStreak: Math.min(1000, safeNonNegNumber(raw.bestCleanBoundaryStreak, 0)),
      bestRunDenisHacks: Math.min(1000, safeNonNegNumber(raw.bestRunDenisHacks, 0)),
      selectedPersona,
      lastCampaignSummary: isPlainObject(raw.lastCampaignSummary) ? raw.lastCampaignSummary : null,
    };
  }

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

  function markLessonViewed(id) {
    if (appState.viewedLessons.has(id) || appState.staleSession || isResetGenerationStale()) return;
    for (const other of loadViewedLessons()) appState.viewedLessons.add(other);
    appState.viewedLessons.add(id);
    saveJson(LESSONS_KEY, [...appState.viewedLessons]);
  }

  function canAutosaveSlot() {
    return appState.sessionScope === 'personal';
  }

  function canRecordPersonalProfile() {
    return appState.sessionScope === 'personal' || appState.sessionScope === 'archive';
  }

  function canRecordMastery() {
    return appState.sessionScope !== 'duel';
  }

  function canRecordCodexSeen() {
    return appState.sessionScope === 'personal' || appState.sessionScope === 'archive';
  }

  function setSessionScope(scope, { forceIsolated = false } = {}) {
    appState.sessionScope = (scope === 'archive' || scope === 'duel' || scope === 'seeded') ? scope : 'personal';
    appState.isolatedSession = Boolean(forceIsolated || appState.sessionScope !== 'personal');
    appState.campaignAutosaveBlocked = appState.sessionScope !== 'personal';
  }

  function recordMastery(S) {
    if (!supportsCodexProgression(S) || appState.staleSession || isResetGenerationStale() || !canRecordMastery()) return;
    if (S.runLogAddedLastStep === false) return;
    const last = Array.isArray(S.runLog) ? S.runLog.at(-1) : null;
    if (!last) return;
    const seq = Number(last.logSeq);
    if (Number.isInteger(seq) && seq > 0 && seq <= appState.lastRecordedMasteryLogSeq) return;
    const stageId = last.masteryStage !== undefined ? last.masteryStage : masteryStageIdForState(S);
    if (!stageId) return;
    const credits = confirmations(S.runLog, { stageId });
    if (Number.isInteger(seq) && seq > 0) appState.lastRecordedMasteryLogSeq = seq;
    if (!credits.length) return;
    const skills = {};
    for (const { id, stage, solo } of credits) skills[id] = { applied: [stage], solo: solo ? [stage] : [] };
    appState.mastery = mergeMastery(appState.localResetGeneration, appState.mastery, loadJson(MASTERY_KEY, null), { generation: appState.localResetGeneration, skills });
    saveJson(MASTERY_KEY, appState.mastery);
  }

  function recordDailyOutcome(daily, won, repoHealth, rankObj = null) {
    if (!daily || !daily.active || !daily.dateStr) return true;
    if (isResetGenerationStale() || !canRecordPersonalProfile()) return true;
    const todayIso = getTodayDateStr();
    // Read-merge-write so concurrent tabs never erase each other's wins (F10 + F18)
    const fresh = loadDailyHistoryFromStorage();
    const mergedDates = { ...appState.dailyHistory.playedDates, ...fresh.playedDates };
    const next = applyDailyOutcome(mergedDates, {
      dateStr: daily.dateStr,
      todayIso,
      won,
      startedAsLiveToday: Boolean(daily.startedAsLiveToday),
      moveStrip: daily.moveStrip,
      stageMoves: daily.stageMoves,
      moves: daily.moves,
      peakContextK: daily.peakContextK,
      tornadoCount: daily.tornadoCount,
      repoHealth,
      score: rankObj ? rankObj.score : 0,
      rank: rankObj ? rankObj.rank : '',
    });
    Object.assign(appState.dailyHistory, next);
    return saveJson(DAILY_HISTORY_KEY, next);
  }

  function markCodexSeen(ids) {
    if (isResetGenerationStale() || !canRecordCodexSeen()) return;
    const cleanIncoming = sanitizeCodexSeen(ids);
    let changed = false;
    for (const id of cleanIncoming) {
      if (!appState.codexSeen.has(id)) {
        appState.codexSeen.add(id);
        changed = true;
      }
    }
    if (changed) {
      const fresh = sanitizeCodexSeen(loadStringArray(CODEX_SEEN_KEY, DEFAULT_CODEX_SEEN));
      for (const id of fresh) appState.codexSeen.add(id);
      saveJson(CODEX_SEEN_KEY, [...appState.codexSeen]);
    }
  }

  function updateRunRecord(run, won, { countRunFinish = won, minDays = 0 } = {}) {
    if (!run || !run.active) return true;
    if (isResetGenerationStale() || !canRecordPersonalProfile()) return true;
    const fresh = loadRunRecordFromStorage();
    const completed = Math.max((run.completedNodes || []).length, Number(minDays) || 0);
    const otCleared = typeof run.overtimeCleared === 'number' && Number.isFinite(run.overtimeCleared)
      ? Math.max(0, Math.floor(run.overtimeCleared))
      : Math.max(0, completed - 5);
    const merged = {
      bestDays: Math.max(appState.runRecord.bestDays, fresh.bestDays),
      bestOvertime: Math.max(appState.runRecord.bestOvertime, fresh.bestOvertime),
      bestSeed: fresh.bestDays > appState.runRecord.bestDays ? fresh.bestSeed : appState.runRecord.bestSeed,
      runsFinished: Math.max(appState.runRecord.runsFinished, fresh.runsFinished),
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
    Object.assign(appState.runRecord, merged);
    if (changed) return saveJson(RUN_RECORD_KEY, merged);
    return true;
  }

  function saveMeta(patch = {}) {
    if (isResetGenerationStale()) return false;
    const fresh = loadMetaFromStorage();
    for (const n of fresh.clearedStages) appState.clearedStages.add(n);
    const mergedSeenCues = new Set([
      ...(fresh.seenCues || []),
      ...(appState.meta.seenCues || []),
      ...appState.seenCues,
      ...(Array.isArray(patch.seenCues) ? patch.seenCues : []),
    ]);
    for (const c of mergedSeenCues) appState.seenCues.add(c);
    const mergedTrophies = migrateTrophyIds([
      ...(fresh.trophies || []),
      ...(appState.meta.trophies || []),
      ...(Array.isArray(patch.trophies) ? patch.trophies : []),
    ]).filter((id) => VALID_TROPHY_IDS.has(id));
    const nextUnseenTrophies = migrateTrophyIds(
      Array.isArray(patch.unseenTrophies)
        ? patch.unseenTrophies
        : [...(fresh.unseenTrophies || []), ...(appState.meta.unseenTrophies || [])],
    ).filter((id) => VALID_TROPHY_IDS.has(id));
    const nextEquippedRaw = Object.hasOwn(patch, 'equippedBadge')
      ? patch.equippedBadge
      : (fresh.equippedBadge ?? appState.meta.equippedBadge);
    const nextDuelNick = Object.hasOwn(patch, 'duelNickname')
      ? sanitizeDuelNickname(patch.duelNickname)
      : sanitizeDuelNickname(fresh.duelNickname || appState.meta.duelNickname);
    const next = {
      ...fresh,
      ...patch,
      trophies: [...mergedTrophies],
      unseenTrophies: nextUnseenTrophies,
      equippedBadge: sanitizeEquippedBadge(nextEquippedRaw, mergedTrophies),
      duelNickname: nextDuelNick,
      bossCertificateJson: (typeof patch.bossCertificateJson === 'string' && patch.bossCertificateJson)
        ? patch.bossCertificateJson
        : (fresh.bossCertificateJson || appState.meta.bossCertificateJson || ''),
      deskNewItems: Object.hasOwn(patch, 'deskNewItems')
        ? safeNonNegNumber(patch.deskNewItems, 0)
        : safeNonNegNumber(fresh.deskNewItems, 0),
      bestCleanBoundaryStreak: Math.max(
        safeNonNegNumber(fresh.bestCleanBoundaryStreak, 0),
        safeNonNegNumber(appState.meta.bestCleanBoundaryStreak, 0),
        safeNonNegNumber(patch.bestCleanBoundaryStreak, 0),
      ),
      bestRunDenisHacks: Math.max(
        safeNonNegNumber(fresh.bestRunDenisHacks, 0),
        safeNonNegNumber(appState.meta.bestRunDenisHacks, 0),
        safeNonNegNumber(patch.bestRunDenisHacks, 0),
      ),
      seenCues: [...mergedSeenCues],
      campaignRunCount: Math.max(fresh.campaignRunCount, safeNonNegNumber(patch.campaignRunCount ?? appState.meta.campaignRunCount, 0)),
      rotateFinale: Object.hasOwn(patch, 'rotateFinale')
        ? Boolean(patch.rotateFinale)
        : Boolean(fresh.rotateFinale),
      bossUnlocked: Boolean(fresh.bossUnlocked || appState.meta.bossUnlocked || patch.bossUnlocked),
      bossDefeated: Boolean(fresh.bossDefeated || appState.meta.bossDefeated || patch.bossDefeated),
      bossRematchCount: Math.max(
        fresh.bossRematchCount,
        safeNonNegNumber(patch.bossRematchCount ?? appState.meta.bossRematchCount, 0),
      ),
      lastBossPattern: (typeof patch.lastBossPattern === 'string' && patch.lastBossPattern)
        ? patch.lastBossPattern
        : (appState.meta.lastBossPattern || fresh.lastBossPattern || null),
      clearedStages: [...appState.clearedStages].sort((a, b) => a - b),
      recentScenarios: Array.isArray(patch.recentScenarios) ? patch.recentScenarios : fresh.recentScenarios,
    };
    Object.assign(appState.meta, next);
    return saveJson(META_KEY, appState.meta);
  }

  function hasTrophy(id) {
    return Array.isArray(appState.meta.trophies) && appState.meta.trophies.includes(id);
  }

  function unlockTrophy(id) {
    if (!id || hasTrophy(id)) return false;
    const nextUnseen = [...new Set([...(appState.meta.unseenTrophies || []), id])];
    const patch = { trophies: [id], unseenTrophies: nextUnseen };
    if (id === 'survived_vibecode') patch.goldenBot = true;
    saveMeta(patch);
    return true;
  }

  function isPersonaUnlocked(p) {
    if (!p || p.unlockedByDefault) return true;
    if (p.id === 'matt') return hasTrophy('zen_master') || appState.meta.campaignRunCount > 0;
    if (p.id === 'lena') return hasTrophy('run_winner') || appState.runRecord.runsFinished > 0;
    return p.unlockTrophy ? hasTrophy(p.unlockTrophy) : true;
  }

  function markStageCleared(stageNum) {
    if (!stageNum || appState.clearedStages.has(stageNum) || !canRecordPersonalProfile()) return;
    appState.clearedStages.add(stageNum);
    saveMeta();
  }

  function markStripSeen(stripId) {
    if (!stripId) return;
    if (isResetGenerationStale()) return;
    appState.seenStrips.add(stripId);
    appState.unlockedStrips.add(stripId);
    if (!canRecordPersonalProfile()) return;
    const freshSeen = loadStringArray(SEEN_STRIPS_KEY, []);
    for (const id of freshSeen) appState.seenStrips.add(id);
    const freshUnlocked = loadStringArray(UNLOCKED_STRIPS_KEY, ['strip_act1_open']);
    for (const id of freshUnlocked) appState.unlockedStrips.add(id);
    saveJson(SEEN_STRIPS_KEY, [...appState.seenStrips]);
    saveJson(UNLOCKED_STRIPS_KEY, [...appState.unlockedStrips]);
  }

  function unlockStrip(stripId) {
    if (!stripId) return;
    if (isResetGenerationStale()) return;
    appState.unlockedStrips.add(stripId);
    if (!canRecordPersonalProfile()) return;
    const freshUnlocked = loadStringArray(UNLOCKED_STRIPS_KEY, ['strip_act1_open']);
    for (const id of freshUnlocked) appState.unlockedStrips.add(id);
    saveJson(UNLOCKED_STRIPS_KEY, [...appState.unlockedStrips]);
  }

  function recordPlayedScenarios(list) {
    if (!Array.isArray(list) || !list.length || !canRecordPersonalProfile()) return;
    const fresh = loadMetaFromStorage();
    const merged = [...fresh.recentScenarios];
    for (const sid of [...appState.meta.recentScenarios, ...list]) {
      if (typeof sid !== 'string' || !sid) continue;
      const idx = merged.indexOf(sid);
      if (idx !== -1) merged.splice(idx, 1);
      merged.push(sid);
    }
    saveMeta({ recentScenarios: merged.slice(-18) });
  }

  function applyCrossTabResetSync(newGen) {
    appState.localResetGeneration = newGen;
    Object.assign(appState.meta, loadMetaFromStorage());
    appState.bossRematchCount = appState.meta.bossRematchCount || 0;
    appState.lastBossPattern = appState.meta.lastBossPattern || null;
    Object.assign(appState.runRecord, loadRunRecordFromStorage());
    Object.assign(appState.dailyHistory, loadDailyHistoryFromStorage());
    appState.clearedStages.clear();
    appState.seenCues.clear();
    appState.stage1FirstFileId = null;
    appState.activeJitCues = [];
    appState.seenStrips.clear();
    appState.unlockedStrips.clear();
    appState.unlockedStrips.add('strip_act1_open');
    appState.viewedLessons.clear();
    appState.mastery = mergeMastery(appState.localResetGeneration);
    appState.bookHistory.length = 0;
    appState.codexSeen.clear();
    appState.codexActiveCategory = 'all';
    if (typeof ui !== 'undefined') {
      if (ui.codexShowAll) ui.codexShowAll.checked = false;
      if (ui.toggleHideBadges) ui.toggleHideBadges.checked = false;
    }
    appState.activeDuelChallenge = null;
    appState.pendingPersonaId = null;
    appState.pendingRetroReplaceChoice = null;
    setSessionScope('personal');
    appState.activeSessionId = null;
    appState.activeSessionRev = 0;
    clearSessionBaseline();
    appState.staleSession = false;
    appState.storageSaveWarning = false;
    appState.outcomePersistenceFailed = false;
    appState.fridayMilestoneRecorded = false;
    appState.overtime8MilestoneRecorded = false;
    appState.activeModal = null;
    appState.activeComic = null;
    appState.activeTour = null;
    coord.restoreTourMobileShelf();
    if (typeof ui !== 'undefined') {
      if (ui.comicOverlay) ui.comicOverlay.hidden = true;
      if (ui.tourOverlay) ui.tourOverlay.hidden = true;
      coord.hideMobileToast();
    }
    if (typeof kernel !== 'undefined' && kernel && kernel.S) {
      const rawBeforeLoad = readRawStorage(CAMPAIGN_SAVE_KEY);
      const saved = loadSavedCampaign();
      if (saved) {
        const hasStoredSessionId = typeof saved.sessionId === 'string' && saved.sessionId.length > 0;
        appState.activeSessionId = hasStoredSessionId ? saved.sessionId : generateSessionId();
        appState.activeSessionRev = hasStoredSessionId ? Math.max(1, Number(saved.rev) || 1) : 0;
        captureSessionBaseline(CAMPAIGN_SAVE_KEY, rawBeforeLoad);
        coord.resetRunUIState(
          Number(saved.hintsUsed) || 0,
          saved.runHintsUsed != null ? (Number(saved.runHintsUsed) || 0) : (Number(saved.hintsUsed) || 0),
        );
        appState.levelEntrySnapshot = saved.levelEntrySnapshot;
        G.restore(saved.state);
      } else {
        appState.activeSessionId = generateSessionId();
        appState.activeSessionRev = 0;
        captureSessionBaseline(CAMPAIGN_SAVE_KEY, null);
        coord.resetRunUIState(0);
        const s = appState.initialSeed;
        const rng = makeRng(s);
        const next = {
          _rng: rng.state,
          seed: s,
          turn: 0,
          log: [],
          ...GAME_RULES.makeCampaignState(s, { rand: () => rng.rand() }, {
            campaignRunCount: appState.meta.campaignRunCount,
            recentScenarios: appState.meta.recentScenarios,
            hideBadgesFromAct1: appState.meta.hideBadgesFromAct1,
          }),
        };
        next._rng = rng.state;
        G.restore(next);
        appState.levelEntrySnapshot = G.snapshot();
      }
      coord.syncDOM();
    }
  }

  function isResetGenerationStale() {
    const storageGen = readResetGeneration();
    if (storageGen > appState.localResetGeneration) {
      applyCrossTabResetSync(storageGen);
      return true;
    }
    return false;
  }

  function refreshCrossTabProgressViews() {
    if (typeof kernel === 'undefined' || !kernel || !kernel.S) return;
    const view = getViewModel(kernel.S, appState.currentLocale);
    if (appState.activeModal === 'modes') coord.renderModesModal(view);
    if (ui.runMapPanel && !ui.runMapPanel.hidden && view.run && view.run.active && view.run.phase === 'map') {
      coord.renderRunMap(view);
    }
    if (ui.end && !ui.end.hidden) {
      coord.renderEndModal(view);
      if (!ui.end.hidden && supportsCodexProgression(kernel.S)) {
        ui.endDebrief.querySelector('.book-review')?.remove();
        coord.addStageReview(ui.endDebrief);
      }
    }
  }

  function loadSavedCampaign() {
    const data = loadJson(CAMPAIGN_SAVE_KEY, null);
    if (!isPlainObject(data) || data.version !== 5) return null;
    if (isPlainObject(data.state) && data.state.practiceMode) {
      clearSavedCampaign();
      return null;
    }
    let migrated;
    try {
      migrated = GAME_RULES.migrateSavedCampaign(data);
    } catch {
      clearSavedCampaign();
      return null;
    }
    if (!migrated) return null;
    const validState = validateAndMigrateSavedState(migrated.state);
    if (!validState) return null;
    const candidateEntry = migrated.levelEntrySnapshot ? validateAndMigrateSavedState(migrated.levelEntrySnapshot) : null;
    const validEntry = candidateEntry && isValidLevelEntrySnapshotFor(candidateEntry, validState) ? candidateEntry : null;
    const entry = validEntry || JSON.parse(JSON.stringify(validState));
    enforceMonotonicCleanRunForfeit(validState, entry);
    enforceMonotonicCleanRunForfeit(entry, validState);
    return {
      ...migrated,
      version: 5,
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
    return (mode === 'campaign' || mode === 'run' || mode === 'daily' || mode === 'boss') ? mode : null;
  }

  function saveActiveMode(mode) {
    if (!canAutosaveSlot() || appState.isolatedSession || (mode === 'campaign' && appState.campaignAutosaveBlocked)) return;
    if (mode !== 'campaign' && mode !== 'run' && mode !== 'daily' && mode !== 'boss') return;
    saveJson(ACTIVE_MODE_KEY, mode);
  }

  function clearOneShotUrlParams({ keepChallenge = false, keepSeed = false } = {}) {
    const dropKeys = ['mode', 'date', 'level'];
    if (!keepChallenge) dropKeys.push('challenge');
    if (!keepSeed) dropKeys.push('seed');
    for (const k of dropKeys) appState.query.delete(k);
    if (!keepSeed) appState.hasSeedParam = false;
    try {
      const url = new URL(location.href);
      let changed = false;
      for (const k of dropKeys) {
        if (url.searchParams.has(k)) {
          url.searchParams.delete(k);
          changed = true;
        }
      }
      if (changed) {
        history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch { /* ignore history restrictions */ }
  }

  function loadSavedBoss() {
    const data = loadJson(BOSS_SAVE_KEY, null);
    if (data === null) return null;
    if (!isPlainObject(data) || data.version !== 1 || !isPlainObject(data.state) || !data.state.boss || !data.state.boss.active) {
      clearSavedBoss();
      showCorruptSaveNotice('boss');
      return null;
    }
    const validState = validateAndMigrateSavedState(data.state);
    if (!validState || !validState.boss || !validState.boss.active) {
      clearSavedBoss();
      showCorruptSaveNotice('boss');
      return null;
    }
    return {
      ...data,
      state: validState,
    };
  }

  function clearSavedBoss() {
    try {
      localStorage.removeItem(BOSS_SAVE_KEY);
    } catch { /* ignore */ }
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
    appState.activeSessionBaselineKey = key;
    appState.activeSessionBaselineRaw = rawValue;
  }

  function clearSessionBaseline() {
    appState.activeSessionBaselineKey = null;
    appState.activeSessionBaselineRaw = null;
  }

  function isCrossTabSaveConflict(rawValue, key) {
    if (rawValue === null) {
      return appState.activeSessionRev > 0 || (appState.activeSessionBaselineKey === key && appState.activeSessionBaselineRaw !== null);
    }
    if (appState.activeSessionBaselineKey === key && rawValue === appState.activeSessionBaselineRaw) {
      return false;
    }
    let incoming;
    try {
      incoming = JSON.parse(rawValue);
    } catch {
      return true;
    }
    if (!isPlainObject(incoming)) return true;
    if (incoming.writerId === TAB_WRITER_ID) return false;
    if (appState.activeSessionRev === 0) {
      return !(appState.activeSessionBaselineKey === key && rawValue === appState.activeSessionBaselineRaw);
    }
    if (incoming.sessionId && appState.activeSessionId && incoming.sessionId !== appState.activeSessionId) return true;
    if (!incoming.sessionId && appState.activeSessionId) return true;
    return (Number(incoming.rev) || 0) >= appState.activeSessionRev;
  }

  function canMutateSessionKey(key) {
    if (appState.staleSession) return false;
    const rawNow = readRawStorage(key);
    if (appState.activeSessionBaselineKey === key && rawNow === appState.activeSessionBaselineRaw) {
      return true;
    }
    if (rawNow === null) {
      if (appState.activeSessionRev === 0 && appState.activeSessionBaselineKey !== key) return true;
      appState.staleSession = true;
      return false;
    }
    if (isCrossTabSaveConflict(rawNow, key)) {
      appState.staleSession = true;
      return false;
    }
    return true;
  }

  function isRemoteSaveFresher(mode) {
    const key = mode === 'run'
      ? RUN_SAVE_KEY
      : (mode === 'daily' ? DAILY_SAVE_KEY : (mode === 'boss' ? BOSS_SAVE_KEY : CAMPAIGN_SAVE_KEY));
    const raw = readRawStorage(key);
    if (!raw) return false;
    const inMatchingPersonalMode = Boolean(
      canAutosaveSlot()
      && !appState.isolatedSession
      && kernel.S
      && (
        (mode === 'run' && kernel.S.run && kernel.S.run.active)
        || (mode === 'daily' && kernel.S.daily && kernel.S.daily.active)
        || (mode === 'boss' && kernel.S.boss && kernel.S.boss.active)
        || (mode === 'campaign' && isMainCampaignState(kernel.S))
      ),
    );
    if (!inMatchingPersonalMode) return false;
    return isCrossTabSaveConflict(raw, key);
  }

  function loadSavedDaily(todayIso = getTodayDateStr(), { pruneExpired = false, allowMidnightLive = false } = {}) {
    const data = loadJson(DAILY_SAVE_KEY, null);
    if (!isPlainObject(data) || data.version !== 1) return null;
    const actualToday = getTodayDateStr();
    const storedDate = typeof data.dateStr === 'string' ? normalizeDailyDate(data.dateStr) : '';
    const startedLive = Boolean(data.startedAsLiveToday || (isPlainObject(data.state?.daily) && data.state.daily.startedAsLiveToday));
    const matchesTargetOrMidnight = Boolean(
      storedDate
      && (storedDate === todayIso || (allowMidnightLive && startedLive && storedDate <= actualToday)),
    );
    if (!matchesTargetOrMidnight) {
      // SG-AUD-16: Never silently delete DAILY_SAVE_KEY during menu/read checks; only prune when explicitly requested.
      if (pruneExpired && storedDate && storedDate < actualToday && !startedLive) clearSavedDaily();
      return null;
    }
    if (!isPlainObject(data.state) || !data.state.daily || !data.state.daily.active) return null;
    const stateDate = normalizeDailyDate(data.state.daily.dateStr);
    const stateMatches = Boolean(
      stateDate
      && (stateDate === todayIso || (allowMidnightLive && startedLive && stateDate <= actualToday)),
    );
    if (!stateMatches) {
      if (pruneExpired && stateDate && stateDate < actualToday && !startedLive) clearSavedDaily();
      return null;
    }
    const validState = validateAndMigrateSavedState(data.state);
    if (!validState || !validState.daily || !validState.daily.active) return null;
    if (startedLive) validState.daily.startedAsLiveToday = true;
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
    coord.showNoticeToast(t('noticeStorageQuotaStamp'), t('noticeStorageQuotaText'), { tone: 'tradeoff', durationMs: 6000 });
  }

  function notifyStorageSaveFailureOnce() {
    if (!appState.storageSaveWarning) {
      appState.storageSaveWarning = true;
      showStorageQuotaWarning();
    }
  }

  function showCorruptSaveNotice(mode) {
    const textKey = mode === 'run'
      ? 'noticeCorruptSaveText_run'
      : (mode === 'daily'
        ? 'noticeCorruptSaveText_daily'
        : (mode === 'boss' ? 'noticeCorruptSaveText_boss' : 'noticeCorruptSaveText_campaign'));
    coord.showNoticeToast(t('noticeCorruptSaveStamp'), t(textKey), { tone: 'tradeoff', durationMs: 5500 });
  }

  function showStaleSessionNotice(mode) {
    if (!ui.mobileToast) return;
    const stamp = t('noticeStaleSessionStamp');
    const msg = t('noticeStaleSessionText');
    const btnText = t('noticeStaleSessionBtn');
    const dismissAria = t('toastDismissAria');
    ui.mobileToast.dataset.tone = 'tradeoff';
    ui.mobileToast.dataset.systemNotice = '1';
    ui.mobileToast.dataset.edge = 'bottom';
    ui.mobileToast.dataset.persistent = '1';
    ui.mobileToast.innerHTML =
      `<div class="mtoast-head">`
      + `<span class="mtoast-stamp">${escapeHtml(stamp)}</span>`
      + `<div class="mtoast-actions">`
      + `<button type="button" id="stale-session-reload-btn" class="ga-button tab-btn">${escapeHtml(btnText)}</button>`
      + `<button type="button" id="stale-session-dismiss-btn" class="ga-button tab-btn mtoast-dismiss-btn" aria-label="${escapeHtml(dismissAria)}">×</button>`
      + `</div>`
      + `</div>`
      + `<p class="mtoast-text">${escapeHtml(msg)}</p>`;
    ui.mobileToast.hidden = false;
    clearTimeout(appState.mobileToastTimer);
    const reloadBtn = ui.mobileToast.querySelector('#stale-session-reload-btn');
    if (reloadBtn) {
      reloadBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        coord.hideMobileToast();
        if (mode === 'campaign') resumeSavedCampaign();
        else if (mode === 'run') resumeSavedFreeRun();
        else if (mode === 'daily') resumeSavedDaily();
        else if (mode === 'boss') resumeSavedBoss();
      });
    }
    const dismissBtn = ui.mobileToast.querySelector('#stale-session-dismiss-btn');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        coord.hideMobileToast();
      });
    }
  }

  function persistActiveState() {
    if (isResetGenerationStale()) return;
    if (!canAutosaveSlot() || appState.isolatedSession || !kernel.S) return;
    const S = kernel.S;
    const st = G.status();
    if (S.boss && S.boss.active) {
      if (!canMutateSessionKey(BOSS_SAVE_KEY)) {
        showStaleSessionNotice('boss');
        return;
      }
      if (st !== 'playing') {
        if (appState.outcomePersistenceFailed) return;
        clearSavedBoss();
        appState.activeSessionId = null;
        appState.activeSessionRev = 0;
        clearSessionBaseline();
        appState.storageSaveWarning = false;
        return;
      }
      const snapshot = G.snapshot();
      if (!snapshot) return;
      if (!appState.activeSessionId) appState.activeSessionId = generateSessionId();
      const nextRev = appState.activeSessionRev + 1;
      const ok = saveJson(BOSS_SAVE_KEY, {
        version: 1,
        sessionId: appState.activeSessionId,
        writerId: TAB_WRITER_ID,
        rev: nextRev,
        state: snapshot,
        hintsUsed: appState.hintsUsed,
        runHintsUsed: appState.runHintsUsed,
      });
      if (!ok) {
        notifyStorageSaveFailureOnce();
        return;
      }
      appState.storageSaveWarning = false;
      appState.activeSessionRev = nextRev;
      captureSessionBaseline(BOSS_SAVE_KEY);
      saveActiveMode('boss');
      return;
    }
    if (S.run && S.run.active) {
      if (!canMutateSessionKey(RUN_SAVE_KEY)) {
        showStaleSessionNotice('run');
        return;
      }
      if (st !== 'playing') {
        if (appState.outcomePersistenceFailed) return;
        clearSavedFreeRun();
        appState.activeSessionId = null;
        appState.activeSessionRev = 0;
        clearSessionBaseline();
        appState.storageSaveWarning = false;
        return;
      }
      const snapshot = G.snapshot();
      if (!snapshot) return;
      if (!appState.activeSessionId) appState.activeSessionId = generateSessionId();
      const nextRev = appState.activeSessionRev + 1;
      const ok = saveJson(RUN_SAVE_KEY, {
        version: 1,
        sessionId: appState.activeSessionId,
        writerId: TAB_WRITER_ID,
        rev: nextRev,
        state: snapshot,
        hintsUsed: appState.hintsUsed,
        runHintsUsed: appState.runHintsUsed,
        fridayMilestoneRecorded: appState.fridayMilestoneRecorded,
        overtime8MilestoneRecorded: appState.overtime8MilestoneRecorded,
        earnedTrophies: appState.lastRunEarnedTrophies.slice(),
      });
      if (!ok) {
        notifyStorageSaveFailureOnce();
        return;
      }
      appState.storageSaveWarning = false;
      appState.activeSessionRev = nextRev;
      captureSessionBaseline(RUN_SAVE_KEY);
      saveActiveMode('run');
      return;
    }
    if (S.daily && S.daily.active) {
      const today = getTodayDateStr();
      const runDate = normalizeDailyDate(S.daily.dateStr);
      const startedLive = Boolean(S.daily.startedAsLiveToday);
      if (runDate !== today && !startedLive) return;
      if (!canMutateSessionKey(DAILY_SAVE_KEY)) {
        showStaleSessionNotice('daily');
        return;
      }
      if (st !== 'playing') {
        if (appState.outcomePersistenceFailed) return;
        clearSavedDaily();
        appState.activeSessionId = null;
        appState.activeSessionRev = 0;
        clearSessionBaseline();
        appState.storageSaveWarning = false;
        return;
      }
      const snapshot = G.snapshot();
      if (!snapshot) return;
      if (!appState.activeSessionId) appState.activeSessionId = generateSessionId();
      const nextRev = appState.activeSessionRev + 1;
      const ok = saveJson(DAILY_SAVE_KEY, {
        version: 1,
        sessionId: appState.activeSessionId,
        writerId: TAB_WRITER_ID,
        rev: nextRev,
        dateStr: runDate,
        startedAsLiveToday: startedLive,
        state: snapshot,
        hintsUsed: appState.hintsUsed,
        runHintsUsed: appState.runHintsUsed,
      });
      if (!ok) {
        notifyStorageSaveFailureOnce();
        return;
      }
      appState.storageSaveWarning = false;
      appState.activeSessionRev = nextRev;
      captureSessionBaseline(DAILY_SAVE_KEY);
      saveActiveMode('daily');
      return;
    }
    if (appState.campaignAutosaveBlocked) return;
    if (!canMutateSessionKey(CAMPAIGN_SAVE_KEY)) {
      showStaleSessionNotice('campaign');
      return;
    }
    if (st === 'won') {
      if (appState.outcomePersistenceFailed) return;
      clearSavedCampaign();
      appState.activeSessionId = null;
      appState.activeSessionRev = 0;
      clearSessionBaseline();
      appState.storageSaveWarning = false;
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
    let savedEntry = appState.levelEntrySnapshot;
    if (st === 'lost' && appState.levelEntrySnapshot) {
      const retryState = JSON.parse(JSON.stringify(appState.levelEntrySnapshot));
      preserveMonotonicRunFlags(retryState, kernel.S, {
        recordRetry: true,
        retryStageNum: kernel.S && kernel.S.mission ? kernel.S.mission.num : 1,
      });
      state = retryState;
      savedEntry = retryState;
    } else {
      if (appState.levelEntrySnapshot) {
        enforceMonotonicCleanRunForfeit(appState.levelEntrySnapshot, kernel.S);
      }
      state = st === 'lost' ? appState.levelEntrySnapshot : G.snapshot();
    }
    if (!state) return;
    enforceMonotonicCleanRunForfeit(state, kernel.S);
    if (!appState.activeSessionId) appState.activeSessionId = generateSessionId();
    const nextRev = appState.activeSessionRev + 1;
    const ok = saveJson(CAMPAIGN_SAVE_KEY, {
      version: 5,
      sessionId: appState.activeSessionId,
      writerId: TAB_WRITER_ID,
      rev: nextRev,
      state,
      levelEntrySnapshot: savedEntry || state,
      hintsUsed: appState.hintsUsed,
      runHintsUsed: appState.runHintsUsed,
    });
    if (!ok) {
      notifyStorageSaveFailureOnce();
      return;
    }
    appState.storageSaveWarning = false;
    appState.activeSessionRev = nextRev;
    captureSessionBaseline(CAMPAIGN_SAVE_KEY);
    saveActiveMode('campaign');
  }

  function resumeSavedCampaign() {
    const rawBeforeLoad = readRawStorage(CAMPAIGN_SAVE_KEY);
    const saved = loadSavedCampaign();
    if (!saved) return false;
    try {
      appState.activeDuelChallenge = null;
      setSessionScope('personal');
      const hasStoredSessionId = typeof saved.sessionId === 'string' && saved.sessionId.length > 0;
      appState.activeSessionId = hasStoredSessionId ? saved.sessionId : generateSessionId();
      appState.activeSessionRev = hasStoredSessionId ? Math.max(1, Number(saved.rev) || 1) : 0;
      captureSessionBaseline(CAMPAIGN_SAVE_KEY, rawBeforeLoad);
      appState.staleSession = false;
      appState.storageSaveWarning = false;
      appState.outcomePersistenceFailed = false;
      appState.fridayMilestoneRecorded = false;
    appState.overtime8MilestoneRecorded = false;
      appState.activeModal = null;
      appState.activeComic = null;
      coord.resetRunUIState(
        Number(saved.hintsUsed) || 0,
        saved.runHintsUsed != null ? (Number(saved.runHintsUsed) || 0) : (Number(saved.hintsUsed) || 0),
      );
      appState.levelEntrySnapshot = isPlainObject(saved.levelEntrySnapshot) ? saved.levelEntrySnapshot : saved.state;
      enforceMonotonicCleanRunForfeit(appState.levelEntrySnapshot, saved.state);
      enforceMonotonicCleanRunForfeit(saved.state, appState.levelEntrySnapshot);
      G.restore(saved.state);
      if (!appState.isBooting) clearOneShotUrlParams();
      saveActiveMode('campaign');
      coord.syncDOM();
      if (
        isMainCampaignState(kernel.S)
        && kernel.S.mission && kernel.S.mission.num === 1
        && kernel.S.turn === 0
      ) {
        coord.maybeOpenStripForCurrentState();
        if (!appState.activeComic && appState.seenStrips.has('strip_act1_open')) {
          const view = getViewModel(kernel.S, appState.currentLocale);
          if (coord.shouldAutoStartSpotlightTour('strip_act1_open', false, false, view)) {
            coord.startSpotlightTour();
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
      appState.activeDuelChallenge = null;
      setSessionScope('personal');
      const saveKey = mode === 'run' ? RUN_SAVE_KEY : (mode === 'boss' ? BOSS_SAVE_KEY : DAILY_SAVE_KEY);
      const hasStoredSessionId = typeof saved.sessionId === 'string' && saved.sessionId.length > 0;
      appState.activeSessionId = hasStoredSessionId ? saved.sessionId : generateSessionId();
      appState.activeSessionRev = hasStoredSessionId ? Math.max(1, Number(saved.rev) || 1) : 0;
      captureSessionBaseline(saveKey, rawBeforeLoad);
      appState.staleSession = false;
      appState.storageSaveWarning = false;
      appState.outcomePersistenceFailed = false;
      appState.fridayMilestoneRecorded = mode === 'run' ? Boolean(saved.fridayMilestoneRecorded) : false;
      appState.overtime8MilestoneRecorded = mode === 'run' ? Boolean(saved.overtime8MilestoneRecorded) : false;
      appState.activeModal = null;
      appState.activeComic = null;
      appState.activeTour = null;
      coord.restoreTourMobileShelf();
      ui.comicOverlay.hidden = true;
      ui.tourOverlay.hidden = true;
      coord.resetRunUIState(
        Number(saved.hintsUsed) || 0,
        saved.runHintsUsed != null ? (Number(saved.runHintsUsed) || 0) : (Number(saved.hintsUsed) || 0),
      );
      G.restore(saved.state);
      if (mode === 'run') {
        appState.lastRunEarnedTrophies = migrateTrophyIds(sanitizeStringArray(saved.earnedTrophies));
      } else if (mode === 'boss' && saved.state && saved.state.boss) {
        appState.lastBossExchangeSeq = -1;
        appState.lastBossPhase = saved.state.boss.phase || 1;
        appState.lastBossPattern = saved.state.boss.pattern || appState.lastBossPattern;
      }
      appState.levelEntrySnapshot = G.snapshot();
      if (!appState.isBooting) clearOneShotUrlParams();
      saveActiveMode(mode);
      coord.syncDOM();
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
    return restoreSavedSession(loadSavedDaily(todayIso, { allowMidnightLive: true }), 'daily', clearSavedDaily, rawBeforeLoad);
  }

  function resumeSavedBoss() {
    const rawBeforeLoad = readRawStorage(BOSS_SAVE_KEY);
    return restoreSavedSession(loadSavedBoss(), 'boss', clearSavedBoss, rawBeforeLoad);
  }

  function resumeLastActiveMode() {
    const lastMode = loadActiveMode();
    if (lastMode === 'boss' && resumeSavedBoss()) return true;
    if (lastMode === 'run' && resumeSavedFreeRun()) return true;
    if (lastMode === 'daily' && resumeSavedDaily()) return true;
    if (resumeSavedCampaign()) return true;
    return false;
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

  function hasUnsavedStorageMoves() {
    const S = kernel.S;
    if (!appState.storageSaveWarning || !S || G.status() !== 'playing') return false;
    return Boolean(
      S.turn > 0
      || S.stagesCleared > 0
      || (S.run && S.run.active && (S.run.phase !== 'map' || (Array.isArray(S.run.completedNodes) && S.run.completedNodes.length > 0))),
    );
  }

  function hasUnsavedIsolatedProgress() {
    const S = kernel.S;
    if (!appState.isolatedSession || !S || G.status() !== 'playing') return false;
    const isDuelOrArchive = Boolean(
      appState.sessionScope === 'duel'
      || appState.sessionScope === 'archive'
      || appState.activeDuelChallenge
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
    if (hasUnsavedStorageMoves()) {
      coord.openConfirmModal({
        titleKey: 'confirmLeaveUnsavedTitle',
        textKey: 'confirmLeaveUnsaved',
        yesKey: 'confirmLeaveYes',
        noKey: 'confirmStay',
        run: action,
      });
      return;
    }
    if (!hasUnsavedIsolatedProgress()) {
      action();
      return;
    }
    coord.openConfirmModal({
      titleKey: 'confirmLeaveIsolatedTitle',
      textKey: 'confirmLeaveIsolated',
      yesKey: 'confirmLeaveYes',
      noKey: 'confirmStay',
      run: action,
    });
  }

  function syncMilestoneRecords(view) {
    if (appState.staleSession || isResetGenerationStale() || !canRecordPersonalProfile()) return { changed: false, newlyEarned: [] };
    if (!view || !view.run || !view.run.active) {
      return { changed: false, newlyEarned: [] };
    }
    let changed = false;
    const newlyEarned = [];
    const completedCount = (view.run.completedNodes || []).length;
    if (view.run.victoryLocked && !appState.fridayMilestoneRecorded) {
      appState.fridayMilestoneRecorded = true;
      changed = true;
      if (unlockTrophy('run_winner')) {
        newlyEarned.push('run_winner');
        if (!appState.lastRunEarnedTrophies.includes('run_winner')) {
          appState.lastRunEarnedTrophies.push('run_winner');
        }
        coord.showTrophyToast('run_winner');
        coord.syncUnseenTrophiesUI();
      }
      const lockedFiveDayS = Boolean(
        (view.run.fiveDayRank && view.run.fiveDayRank.rank === 'S')
        || (view.rank && view.rank.rank === 'S'),
      );
      if (lockedFiveDayS && unlockTrophy('s_rank')) {
        newlyEarned.push('s_rank');
        if (!appState.lastRunEarnedTrophies.includes('s_rank')) {
          appState.lastRunEarnedTrophies.push('s_rank');
        }
        coord.showTrophyToast('s_rank');
        coord.syncUnseenTrophiesUI();
      }
      const clearedDays = Math.max(5, Number(view.run.daysCleared) || 0, completedCount);
      if (!updateRunRecord(view.run, true, { countRunFinish: true, minDays: clearedDays })) {
        appState.outcomePersistenceFailed = true;
        notifyStorageSaveFailureOnce();
      }
    }
    if (completedCount >= 8 && !appState.overtime8MilestoneRecorded) {
      appState.overtime8MilestoneRecorded = true;
      changed = true;
      if (unlockTrophy('overtime_8')) {
        newlyEarned.push('overtime_8');
        if (!appState.lastRunEarnedTrophies.includes('overtime_8')) {
          appState.lastRunEarnedTrophies.push('overtime_8');
        }
        coord.showTrophyToast('overtime_8');
        coord.syncUnseenTrophiesUI();
      }
      const clearedDays = Math.max(8, Number(view.run.daysCleared) || 0, completedCount);
      if (!updateRunRecord(view.run, true, { countRunFinish: false, minDays: clearedDays })) {
        appState.outcomePersistenceFailed = true;
        notifyStorageSaveFailureOnce();
      }
    }
    for (const id of newlyEarned) {
      if (!appState.pendingTurnTrophyIds.includes(id)) appState.pendingTurnTrophyIds.push(id);
    }
    return { changed, newlyEarned };
  }

  function syncOutcomeRecords(view) {
    if (appState.staleSession || isResetGenerationStale()) return [];
    if (!view || (view.status !== 'won' && view.status !== 'lost')) return [];
    if (appState.victoryRecordedForRun) return [];
    appState.victoryRecordedForRun = true;
    if (appState.sessionScope === 'seeded') return [];
    if (appState.sessionScope === 'duel') {
      if (appState.activeDuelChallenge) {
        const verdict = buildDuelVerdictData(appState.activeDuelChallenge, view, appState.currentLocale);
        if (verdict.visible && verdict.validFinish && unlockTrophy('duel_challenger')) {
          if (!appState.lastRunEarnedTrophies.includes('duel_challenger')) {
            appState.lastRunEarnedTrophies.push('duel_challenger');
          }
          if (!appState.pendingTurnTrophyIds.includes('duel_challenger')) {
            appState.pendingTurnTrophyIds.push('duel_challenger');
          }
          coord.syncUnseenTrophiesUI();
          return ['duel_challenger'];
        }
      }
      return [];
    }
    const isBoss = Boolean(view.boss && view.boss.active);
    const isDaily = Boolean(view.daily && view.daily.active);
    const isRun = Boolean(view.run && view.run.active);
    let savedOutcomeOk = true;
    if (isBoss) {
      if (view.status === 'won') {
        const bossPatch = { bossUnlocked: true, bossDefeated: true };
        if (view.boss.certificateJson) bossPatch.bossCertificateJson = view.boss.certificateJson;
        if (!saveMeta(bossPatch)) savedOutcomeOk = false;
        unlockStrip('strip_boss_matt_twist');
      }
    } else if (isDaily) {
      if (!recordDailyOutcome(view.daily, view.status === 'won', view.resources.repoHealth, view.rank)) savedOutcomeOk = false;
    } else if (isRun) {
      const runCleared = view.status === 'won' || Boolean(view.run && view.run.victoryLocked);
      const shouldCountFinish = runCleared && !appState.fridayMilestoneRecorded;
      if (runCleared) appState.fridayMilestoneRecorded = true;
      if (!updateRunRecord(view.run, runCleared, { countRunFinish: shouldCountFinish })) savedOutcomeOk = false;
      const runClean = safeNonNegNumber(view.trail?.maxCleanBoundaryStreak, 0);
      const runHacks = safeNonNegNumber(view.trail?.denisHacksUsed, 0);
      if (runClean > (appState.meta.bestCleanBoundaryStreak || 0) || runHacks > (appState.meta.bestRunDenisHacks || 0)) {
        saveMeta({ bestCleanBoundaryStreak: runClean, bestRunDenisHacks: runHacks });
      }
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
        if (!saveMeta({
          campaignRunCount: (Number(appState.meta.campaignRunCount) || 0) + 1,
          bossUnlocked: true,
          bestCleanBoundaryStreak: safeNonNegNumber(view.trail?.maxCleanBoundaryStreak, 0),
          lastCampaignSummary: nextSummary,
        })) {
          savedOutcomeOk = false;
        }
      }
    } else {
      const campClean = safeNonNegNumber(view.trail?.maxCleanBoundaryStreak, 0);
      if (campClean > (appState.meta.bestCleanBoundaryStreak || 0)) {
        saveMeta({ bestCleanBoundaryStreak: campClean });
      }
    }
    if (!savedOutcomeOk) {
      appState.outcomePersistenceFailed = true;
      notifyStorageSaveFailureOnce();
    }
    refreshDailyStreakForToday();
    const earnedTrophies = evaluateOutcomeTrophies(view, {
      dailyWins: appState.dailyHistory.wins,
      dailyLiveWins: typeof appState.dailyHistory.liveWins === 'number' ? appState.dailyHistory.liveWins : appState.dailyHistory.wins,
      dailyStreak: appState.dailyHistory.streak,
    });
    const newlyEarned = [];
    for (const id of earnedTrophies) {
      if (unlockTrophy(id)) newlyEarned.push(id);
    }
    for (const id of newlyEarned) {
      if (!appState.lastRunEarnedTrophies.includes(id)) appState.lastRunEarnedTrophies.push(id);
      if (!appState.pendingTurnTrophyIds.includes(id)) appState.pendingTurnTrophyIds.push(id);
    }
    return newlyEarned;
  }

  function recordCodexFromStep(S, actId = '') {
    if (appState.staleSession || isResetGenerationStale()) return;
    if (!S || !actId) return;
    recordMastery(S);
    const unlocked = collectCodexUnlocks(S, actId);
    if (unlocked.length > 0) markCodexSeen(unlocked);
  }

  function rememberReplay(key,value) {
    saveJson(REPLAY_KEY,{...loadPlainObject(REPLAY_KEY),[key]:value});
  }

  function syncResetAllBtn() {
    if (!ui.menuResetAllBtn) return;
    ui.menuResetAllBtn.dataset.armed = appState.resetAllArmed ? 'true' : 'false';
    ui.menuResetAllBtn.textContent = appState.resetAllArmed ? t('menuResetAllConfirm') : t('menuResetAllBtn');
  }

  function disarmResetAll() {
    if (appState.resetAllArmTimer) {
      clearTimeout(appState.resetAllArmTimer);
      appState.resetAllArmTimer = null;
    }
    appState.resetAllArmed = false;
    syncResetAllBtn();
  }

  function resetAllProgress() {
    disarmResetAll();
    const progressKeys = [
      META_KEY,
      CAMPAIGN_SAVE_KEY,
      RUN_SAVE_KEY,
      DAILY_SAVE_KEY,
      BOSS_SAVE_KEY,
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
    const nextGen = Math.max(appState.localResetGeneration, readResetGeneration()) + 1;
    appState.localResetGeneration = nextGen;
    try {
      for (const k of progressKeys) localStorage.removeItem(k);
    } catch { /* ignore storage errors */ }

    setSessionScope('personal');
    appState.pendingPersonaId = null;
    appState.activeSessionId = null;
    appState.activeSessionRev = 0;
    clearSessionBaseline();
    appState.staleSession = false;
    appState.storageSaveWarning = false;
    appState.outcomePersistenceFailed = false;
    appState.fridayMilestoneRecorded = false;
    appState.overtime8MilestoneRecorded = false;

    Object.assign(appState.meta, loadMetaFromStorage());
    appState.bossRematchCount = appState.meta.bossRematchCount || 0;
    appState.lastBossPattern = appState.meta.lastBossPattern || null;
    Object.assign(appState.runRecord, loadRunRecordFromStorage());
    Object.assign(appState.dailyHistory, loadDailyHistoryFromStorage());
    appState.clearedStages.clear();
    appState.seenCues.clear();
    appState.stage1FirstFileId = null;
    appState.activeJitCues = [];
    appState.seenStrips.clear();
    appState.unlockedStrips.clear();
    appState.unlockedStrips.add('strip_act1_open');
    appState.viewedLessons.clear();
    appState.mastery = mergeMastery(appState.localResetGeneration);
    appState.bookHistory.length = 0;
    appState.codexSeen.clear();
    appState.codexActiveCategory = 'all';
    if (ui.codexShowAll) ui.codexShowAll.checked = false;
    if (ui.toggleHideBadges) ui.toggleHideBadges.checked = false;
    appState.activeDuelChallenge = null;
    appState.pendingRetroReplaceChoice = null;
    appState.mobileShelfExpanded = false;
    appState.tourSavedMobileShelfOpen = null;
    appState.activeTour = null;
    appState.activeComic = null;
    appState.activeModal = null;
    if (ui.tourOverlay) ui.tourOverlay.hidden = true;
    if (ui.comicOverlay) ui.comicOverlay.hidden = true;
    coord.hideCardInfo();
    coord.hideMobileToast();
    appState.mobileFocusedAction = null;
    appState.mobileCommitInFlight = false;
    coord.closeMobileSheet();
    coord.startFreshCampaign(appState.initialSeed, { skipRecordPlayed: true });
    // Commit reset generation LAST as a cross-tab barrier so other tabs read the new post-reset save cleanly.
    try {
      localStorage.setItem(RESET_GEN_KEY, String(nextGen));
    } catch { /* ignore storage errors */ }
  }

  function bindListeners() {
    window.addEventListener('storage', (e) => {
      if (e.key === RESET_GEN_KEY) {
        const storageGen = readResetGeneration();
        if (storageGen > appState.localResetGeneration) {
          applyCrossTabResetSync(storageGen);
        }
        return;
      }
      if (e.key === CAMPAIGN_SAVE_KEY) {
        if (e.newValue === null) {
          const storageGen = readResetGeneration();
          if (storageGen > appState.localResetGeneration) {
            applyCrossTabResetSync(storageGen);
            return;
          }
          if (appState.activeSessionBaselineKey === CAMPAIGN_SAVE_KEY && readRawStorage(CAMPAIGN_SAVE_KEY) === appState.activeSessionBaselineRaw) {
            return;
          }
          if (
            typeof kernel !== 'undefined' && kernel && kernel.S
            && isMainCampaignState(kernel.S)
            && !appState.isolatedSession
            && appState.activeSessionId
            && (appState.activeSessionRev > 0 || (appState.activeSessionBaselineKey === CAMPAIGN_SAVE_KEY && appState.activeSessionBaselineRaw !== null))
          ) {
            appState.staleSession = true;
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
              if (appState.levelEntrySnapshot) enforceMonotonicCleanRunForfeit(appState.levelEntrySnapshot, { hardcoreQualified: false });
              coord.syncDOM();
            }
            if (!appState.isolatedSession && appState.activeSessionId) {
              const bothFreshZeroTurn = Boolean(
                appState.activeSessionRev === 0
                && (Number(kernel.S.turn) || 0) === 0
                && (Number(kernel.S.stagesCleared) || 0) === 0
                && isPlainObject(incoming)
                && Number(incoming.rev) === 1
                && isPlainObject(incoming.state)
                && (Number(incoming.state.turn) || 0) === 0
                && (Number(incoming.state.stagesCleared) || 0) === 0
              );
              if (bothFreshZeroTurn) {
                if (typeof incoming.sessionId === 'string' && incoming.sessionId.length > 0) {
                  appState.activeSessionId = incoming.sessionId;
                }
                appState.activeSessionRev = 1;
                captureSessionBaseline(CAMPAIGN_SAVE_KEY, e.newValue);
              } else if (isCrossTabSaveConflict(e.newValue, CAMPAIGN_SAVE_KEY)) {
                appState.staleSession = true;
                showStaleSessionNotice('campaign');
              }
            }
          } catch {
            if (!appState.isolatedSession && appState.activeSessionId) {
              appState.staleSession = true;
              showStaleSessionNotice('campaign');
            }
          }
        }
        return;
      }
      if (e.key === DAILY_HISTORY_KEY) {
        Object.assign(appState.dailyHistory, loadDailyHistoryFromStorage());
        refreshCrossTabProgressViews();
      } else if (e.key === RUN_RECORD_KEY) {
        Object.assign(appState.runRecord, loadRunRecordFromStorage());
        refreshCrossTabProgressViews();
      } else if (e.key === AUDIO_STORAGE_KEY || e.key === AUDIO_MIX_STORAGE_KEY) {
        syncAudioFromStorage(e.key);
        coord.syncAudioButtonsUI();
      } else if (e.key === LESSONS_KEY) {
        if (isResetGenerationStale()) return;
        if (e.newValue === null) appState.viewedLessons.clear();
        else for (const id of loadViewedLessons()) appState.viewedLessons.add(id);
        if (appState.activeModal === 'codex' && appState.bookPage === 'gallery') coord.renderCodexModal();
      } else if (e.key === MASTERY_KEY) {
        if (isResetGenerationStale()) return;
        const stored = loadJson(MASTERY_KEY, null);
        appState.mastery = mergeMastery(appState.localResetGeneration, stored, stored && appState.mastery);
        if (stored?.generation === appState.localResetGeneration && JSON.stringify(appState.mastery) !== JSON.stringify(stored)) {
          saveJson(MASTERY_KEY, appState.mastery);
        }
        if (appState.activeModal === 'codex') coord.renderCodexModal();
      } else if (e.key === CODEX_SEEN_KEY) {
        if (e.newValue === null) {
          appState.codexSeen.clear();
        } else {
          for (const id of sanitizeCodexSeen(loadStringArray(CODEX_SEEN_KEY, DEFAULT_CODEX_SEEN))) appState.codexSeen.add(id);
        }
        if (appState.activeModal === 'codex') coord.renderCodexModal();
      } else if (e.key === SEEN_STRIPS_KEY) {
        if (e.newValue === null) {
          appState.seenStrips.clear();
        } else {
          for (const id of loadStringArray(SEEN_STRIPS_KEY, [])) appState.seenStrips.add(id);
        }
      } else if (e.key === UNLOCKED_STRIPS_KEY) {
        if (e.newValue === null) {
          appState.unlockedStrips.clear();
          appState.unlockedStrips.add('strip_act1_open');
        } else {
          for (const id of loadStringArray(UNLOCKED_STRIPS_KEY, ['strip_act1_open'])) appState.unlockedStrips.add(id);
        }
        if (appState.activeModal === 'comics' && kernel.S) coord.renderComicsModal(getViewModel(kernel.S, appState.currentLocale));
      } else if (e.key === LANG_STORAGE_KEY && SUPPORTED_LOCALES.includes(e.newValue) && e.newValue !== appState.currentLocale) {
        if (!coord.getExplicitUrlLocale()) {
          coord.switchLocale(e.newValue, { persist: false });
        }
      } else if (e.key === RUN_SAVE_KEY || e.key === DAILY_SAVE_KEY || e.key === BOSS_SAVE_KEY) {
        const isMatchingMode = Boolean(
          kernel.S
          && !appState.isolatedSession
          && appState.activeSessionId
          && (
            (e.key === RUN_SAVE_KEY && kernel.S.run && kernel.S.run.active)
            || (e.key === DAILY_SAVE_KEY && kernel.S.daily && kernel.S.daily.active)
            || (e.key === BOSS_SAVE_KEY && kernel.S.boss && kernel.S.boss.active)
          )
        );
        if (isMatchingMode) {
          const modeName = e.key === RUN_SAVE_KEY ? 'run' : (e.key === BOSS_SAVE_KEY ? 'boss' : 'daily');
          if (e.newValue === null) {
            const storageGen = readResetGeneration();
            if (storageGen > appState.localResetGeneration) {
              applyCrossTabResetSync(storageGen);
              return;
            }
            if (appState.activeSessionBaselineKey === e.key && readRawStorage(e.key) === appState.activeSessionBaselineRaw) {
              return;
            }
            if (appState.activeSessionRev > 0 || (appState.activeSessionBaselineKey === e.key && appState.activeSessionBaselineRaw !== null)) {
              appState.staleSession = true;
              showStaleSessionNotice(modeName);
            }
          } else if (isCrossTabSaveConflict(e.newValue, e.key)) {
            appState.staleSession = true;
            showStaleSessionNotice(modeName);
          }
        }
      } else if (e.key === null) {
        appState.localResetGeneration = readResetGeneration();
        Object.assign(appState.meta, loadMetaFromStorage());
    appState.bossRematchCount = appState.meta.bossRematchCount || 0;
    appState.lastBossPattern = appState.meta.lastBossPattern || null;
        Object.assign(appState.dailyHistory, loadDailyHistoryFromStorage());
        Object.assign(appState.runRecord, loadRunRecordFromStorage());
        appState.clearedStages.clear();
        appState.seenCues.clear();
        appState.activeJitCues = [];
        appState.codexSeen.clear();
        appState.viewedLessons.clear();
        appState.mastery = mergeMastery(appState.localResetGeneration);
        appState.seenStrips.clear();
        appState.unlockedStrips.clear();
        appState.unlockedStrips.add('strip_act1_open');
        if (ui.toggleHideBadges) ui.toggleHideBadges.checked = Boolean(appState.meta.hideBadgesFromAct1);
        syncAudioFromStorage(null);
        coord.syncAudioButtonsUI();
        refreshCrossTabProgressViews();
        if (appState.activeModal === 'codex') coord.renderCodexModal();
        if (appState.activeModal === 'comics' && kernel.S) coord.renderComicsModal(getViewModel(kernel.S, appState.currentLocale));
        if (kernel.S) coord.syncDOM();
        if (!appState.isolatedSession && appState.activeSessionId && (appState.activeSessionRev > 0 || appState.activeSessionBaselineRaw !== null)) {
          appState.staleSession = true;
          const modeName = kernel.S && kernel.S.run && kernel.S.run.active
            ? 'run'
            : (kernel.S && kernel.S.daily && kernel.S.daily.active
              ? 'daily'
              : (kernel.S && kernel.S.boss && kernel.S.boss.active ? 'boss' : 'campaign'));
          showStaleSessionNotice(modeName);
        }
      } else if (e.key === META_KEY) {
        const fresh = loadMetaFromStorage();
        if (e.newValue === null) {
          appState.clearedStages.clear();
          appState.seenCues.clear();
          appState.activeJitCues = [];
          Object.assign(appState.meta, fresh);
          appState.bossRematchCount = fresh.bossRematchCount || 0;
          appState.lastBossPattern = fresh.lastBossPattern || null;
        } else {
          for (const n of fresh.clearedStages) appState.clearedStages.add(n);
          for (const c of (fresh.seenCues || [])) appState.seenCues.add(c);
          const mergedCrossTrophies = migrateTrophyIds([...(appState.meta.trophies || []), ...(fresh.trophies || [])]);
          Object.assign(appState.meta, {
            ...fresh,
            campaignRunCount: Math.max(appState.meta.campaignRunCount, fresh.campaignRunCount),
            bossUnlocked: Boolean(appState.meta.bossUnlocked || fresh.bossUnlocked),
            bossDefeated: Boolean(appState.meta.bossDefeated || fresh.bossDefeated),
            bossCertificateJson: fresh.bossCertificateJson || appState.meta.bossCertificateJson || '',
            bossRematchCount: Math.max(appState.meta.bossRematchCount || 0, fresh.bossRematchCount || 0),
            lastBossPattern: fresh.lastBossPattern || appState.meta.lastBossPattern || null,
            trophies: mergedCrossTrophies,
            unseenTrophies: migrateTrophyIds(fresh.unseenTrophies || []),
            equippedBadge: sanitizeEquippedBadge(fresh.equippedBadge, mergedCrossTrophies),
            duelNickname: sanitizeDuelNickname(fresh.duelNickname),
            deskNewItems: safeNonNegNumber(fresh.deskNewItems, 0),
            bestCleanBoundaryStreak: Math.max(
              safeNonNegNumber(appState.meta.bestCleanBoundaryStreak, 0),
              safeNonNegNumber(fresh.bestCleanBoundaryStreak, 0),
            ),
            bestRunDenisHacks: Math.max(
              safeNonNegNumber(appState.meta.bestRunDenisHacks, 0),
              safeNonNegNumber(fresh.bestRunDenisHacks, 0),
            ),
            seenCues: [...appState.seenCues],
            clearedStages: [...appState.clearedStages].sort((a, b) => a - b),
          });
          appState.bossRematchCount = appState.meta.bossRematchCount || 0;
          appState.lastBossPattern = appState.meta.lastBossPattern || null;
        }
        if (appState.activeModal === 'trophies') coord.renderTrophiesModal();
        if (kernel.S) coord.syncDOM();
      }
    });
  }

  return {
    canMutateSessionKey,
    canRecordPersonalProfile,
    captureSessionBaseline,
    clearOneShotUrlParams,
    clearSavedBoss,
    clearSavedCampaign,
    clearSavedDaily,
    clearSavedFreeRun,
    clearSessionBaseline,
    disarmResetAll,
    generateSessionId,
    getCampaignProtectionInfo,
    guardIsolatedLeave,
    hasCampaignProgressState,
    hasTrophy,
    hasUnsavedIsolatedProgress,
    hasUnsavedStorageMoves,
    isCrossTabSaveConflict,
    isPersonaUnlocked,
    isRemoteSaveFresher,
    isResetGenerationStale,
    loadActiveMode,
    loadCodexSeenFromStorage,
    loadDailyHistoryFromStorage,
    loadJson,
    loadMetaFromStorage,
    loadPlainObject,
    loadRunRecordFromStorage,
    loadSavedBoss,
    loadSavedCampaign,
    loadSavedDaily,
    loadSavedFreeRun,
    loadStringArray,
    loadViewedLessons,
    markLessonViewed,
    markStageCleared,
    markStripSeen,
    persistActiveState,
    readRawStorage,
    recordCodexFromStep,
    recordPlayedScenarios,
    refreshDailyStreakForToday,
    rememberReplay,
    resetAllProgress,
    restoreSavedSession,
    resumeLastActiveMode,
    resumeSavedBoss,
    resumeSavedCampaign,
    resumeSavedDaily,
    resumeSavedFreeRun,
    saveActiveMode,
    saveMeta,
    setSessionScope,
    showCorruptSaveNotice,
    showStaleSessionNotice,
    syncMilestoneRecords,
    syncOutcomeRecords,
    syncResetAllBtn,
    unlockStrip,
    unlockTrophy,
    bindListeners,
  };
}
