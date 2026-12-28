// Shared zero-DOM domain primitives for Skill Grill:
// - Single canonical Mulberry32 PRNG and FNV-1a 32-bit hashing utilities
// - Single canonical MODE_POLICIES / resolveMode / getModePolicy source of truth
// - Shared context zone thresholds & descriptors
// - Unified base-state factory used by campaign, run, and daily grill initializers

import { DEFAULT_LOCALE, ensureLocale, t as i18nT } from './i18n/index.js';

export const ZONE_THRESHOLDS = {
  SMART_MAX: 100,
  RISK_MAX: 145,
  DUMB_START: 146,
  HARD_CAP: 172,
};

export const SMART_ZONE_LIMIT = ZONE_THRESHOLDS.RISK_MAX;
export const DIAGNOSE_FIX_HOURS = 2;
export const GLOSSARY_FIX_HOURS = 1;

export const TIER_CONFIG = [
  { totalStages: 3, startHealth: 100, extraHours: 2, tokenJitter: 4 },
  { totalStages: 6, startHealth: 100, extraHours: 1, tokenJitter: 6 },
  { totalStages: 10, startHealth: 100, extraHours: 0, tokenJitter: 8 },
];

const shipWeekPolicyBase = {
  hasRepoHealth: false,
  hasRankAndScore: false,
  hasLenaCaprices: false,
  hasDenisShortcuts: false,
  hasStageIncidents: false,
  allowReviewPush: false,
  independentGlossaryCheck: true,
  focusedTable: true,
  declarativeForecast: true,
  retroMode: 'campaign_interceptors',
  projectHistory: true,
  directWayfinderBranchCards: true,
  epilogueMode: 'two_resource_3_archetypes',
  steppedAct2Badges: true,
};

export const MODE_POLICIES = Object.freeze({
  ship_week_v3: Object.freeze({ ...shipWeekPolicyBase, id: 'ship_week_v3' }),
  roguelite_v1: Object.freeze({
    id: 'roguelite_v1',
    hasRepoHealth: true,
    hasRankAndScore: true,
    hasLenaCaprices: true,
    hasDenisShortcuts: true,
    hasStageIncidents: true,
    allowReviewPush: true,
    independentGlossaryCheck: false,
    focusedTable: false,
    declarativeForecast: false,
    retroMode: 'roguelite_slots',
    projectHistory: false,
    directWayfinderBranchCards: true,
    epilogueMode: 'roguelite_4_archetypes',
    steppedAct2Badges: false,
  }),
});

export const CAMPAIGN_RETRO_GUARDRAIL_IDS = Object.freeze([
  'tdd_seams',
  'double_review',
  'spec_fanout',
  'smart_compact',
  'fresh_glossary',
]);

export const CAMPAIGN_RETRO_FILE_BY_ID = Object.freeze({
  tdd_seams: 'pre-commit / CI',
  double_review: 'CODING_STANDARDS.md',
  spec_fanout: 'tests/contract.spec.ts',
  smart_compact: 'AGENTS.md',
  fresh_glossary: 'lint:glossary',
});

export function resolveMode(S) {
  if (typeof S === 'string') {
    if (S === 'campaign' || S === 'run' || S === 'daily' || S === 'boss') return S;
    return 'campaign';
  }
  if (!S || typeof S !== 'object') return 'campaign';
  if (S.boss && S.boss.active) return 'boss';
  if (S.run && S.run.active) return 'run';
  if (S.daily && S.daily.active) return 'daily';
  if (S.mode === 'campaign' || S.mode === 'run' || S.mode === 'daily' || S.mode === 'boss') {
    return S.mode;
  }
  return 'campaign';
}

export function getModePolicy(S) {
  const mode = resolveMode(S);
  if (mode === 'run' || mode === 'daily' || mode === 'boss') {
    return MODE_POLICIES.roguelite_v1;
  }
  return MODE_POLICIES.ship_week_v3;
}

export function isCampaignRetroMode(S) {
  if (S && S.policy && typeof S.policy === 'object' && S.policy.retroMode) {
    return S.policy.retroMode === 'campaign_interceptors';
  }
  return getModePolicy(S).retroMode === 'campaign_interceptors';
}

// --- Pure Math, Cloning, Hashing (FNV-1a 32-bit), & Deterministic PRNG (Mulberry32) ---

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function cloneData(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

export function fnv1a32(str) {
  const s = String(str ?? '');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mulberry32Step(state) {
  if (typeof globalThis !== 'undefined' && globalThis.GAKernel && typeof globalThis.GAKernel.mulberry32Step === 'function') {
    return globalThis.GAKernel.mulberry32Step(state);
  }
  const nextState = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), nextState | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return {
    state: nextState,
    value: ((t ^ (t >>> 14)) >>> 0) / 4294967296,
  };
}

export function makeDeterministicRand(seed, salt = 0) {
  let state = ((seed >>> 0) ^ Math.imul((salt + 1) >>> 0, 2654435761)) >>> 0;
  return () => {
    const step = mulberry32Step(state);
    state = step.state;
    return step.value;
  };
}

export function deterministicFloat(seed, a, b, c = 0) {
  let h = ((seed >>> 0) ^ Math.imul((a + 1) >>> 0, 2654435761)) >>> 0;
  h = (h ^ Math.imul((b + 17) >>> 0, 2246822519)) >>> 0;
  h = (h ^ Math.imul((c + 31) >>> 0, 3266489917)) >>> 0;
  return mulberry32Step(h).value;
}

export function nextStateRand(S, tools = null) {
  if (tools && typeof tools.rand === 'function') return tools.rand();
  if (S && typeof S._rng === 'number') {
    const step = mulberry32Step(S._rng >>> 0);
    S._rng = step.state;
    return step.value;
  }
  const fallbackSeed = Math.imul((Number(S?.seed) || 1) >>> 0, 2654435761) >>> 0;
  const step = mulberry32Step(fallbackSeed);
  if (S && typeof S === 'object') S._rng = step.state;
  return step.value;
}

export function shuffleDeterministic(list, seed, salt) {
  const arr = list.slice();
  const next = makeDeterministicRand(seed, salt);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// --- Locale-Agnostic Message Descriptors & Context Zone Core ---

export function msg(key, params) {
  return params && Object.keys(params).length > 0 ? { key, params } : { key };
}

export function barkDesc(speaker, emotion, msgKey, msgParams) {
  return msgParams && Object.keys(msgParams).length > 0
    ? { speaker, emotion, msgKey, msgParams }
    : { speaker, emotion, msgKey };
}

export function getContextZoneCore(contextK, smartMax = ZONE_THRESHOLDS.SMART_MAX) {
  const k = Math.max(0, Math.round(Number(contextK) || 0));
  if (k <= smartMax) {
    return {
      id: 'smart',
      pressure: clamp(k / smartMax, 0, 1),
      tornado: false,
    };
  }
  if (k <= ZONE_THRESHOLDS.RISK_MAX) {
    return {
      id: 'risk',
      pressure: clamp((k - smartMax) / (ZONE_THRESHOLDS.RISK_MAX - smartMax), 0, 1),
      tornado: false,
    };
  }
  return {
    id: 'dumb',
    pressure: 1,
    tornado: true,
  };
}

// --- Unified Base-State Factory (Campaign, Run, Daily Grill) ---

export function createBaseGameState({
  mode = 'campaign',
  campaignVersion,
  seed = 1,
  tier = 2,
  stage = 0,
  campaignStart,
  campaignRunCount = 0,
  campaignLineup = [],
  persona = null,
  totalStages = 10,
  campaignTotal = 10,
  hoursBudget = 10,
  repoHealth = 100,
  hideBadgesFromAct1 = false,
  showSymptomBadges = false,
  stack = [],
  shelf = {},
  repo = {},
  trail = {},
  run = {},
  daily = {},
  mission = null,
  future = [],
  activeStrip = null,
  lastNotice = 'opening',
  lastStamp = '',
  lastConsequence = '',
  lastBark = null,
} = {}) {
  const baseShelf = {
    docsAgents: false,
    glossary: false,
    adrCount: 0,
    archCandidates: [],
    archDebtCleared: false,
    retroChips: [],
    retroChipMeta: {},
    collectedRetroChips: [],
    denisBombs: [],
    spec: false,
    tickets: false,
    ticketsTotal: 0,
    ticketsDoneCount: 0,
    prototypeBranch: false,
    researchDoc: false,
    questionnaireDoc: false,
    wizardScript: false,
    wayfinderMap: null,
    subagentReport: false,
    ...shelf,
  };

  const baseRepo = {
    configured: Boolean(baseShelf.docsAgents),
    glossary: Boolean(baseShelf.glossary),
    adrCount: Number(baseShelf.adrCount) || 0,
    retroChips: Array.isArray(baseShelf.retroChips) ? baseShelf.retroChips.slice() : [],
    ...repo,
  };

  const baseTrail = {
    skippedGlossary: false,
    grillMeUsed: 0,
    unresolvedDebt: 0,
    archRefactors: 0,
    tornadoHits: 0,
    reviewBounces: 0,
    reviewPushes: 0,
    riskBuilds: 0,
    riskZoneEntries: 0,
    guardrailIntercepts: 0,
    guardrailInterceptCounts: {},
    parallelBuilds: 0,
    denisHacksUsed: 0,
    onTheEdgeCount: 0,
    cleanBoundaryStreak: 0,
    maxCleanBoundaryStreak: 0,
    ...trail,
  };

  const baseRun = {
    active: false,
    phase: 'stage',
    day: 0,
    overtimeDay: 0,
    isOvertime: false,
    bossDefeated: false,
    bonusHoursCarry: 0,
    usedScenarioIds: [],
    mapDays: [],
    currentChoices: [],
    completedNodes: [],
    record: null,
    ...run,
  };

  const baseDaily = {
    active: false,
    dateStr: '',
    dayNumber: 0,
    modifier: null,
    ...daily,
  };

  const state = {
    mode,
    ...(campaignVersion !== undefined ? { campaignVersion } : {}),
    seed,
    tier,
    stage,
    ...(campaignStart !== undefined ? { campaignStart } : {}),
    campaignRunCount,
    campaignLineup: Array.isArray(campaignLineup) ? campaignLineup.slice() : [],
    persona,
    handSlots: [],
    playedScenarios: [],
    playedSkills: [],
    handSalt: 0,
    nextStageBonusHours: 0,
    totalStages,
    campaignTotal,
    stagesCleared: 0,
    hoursLeft: hoursBudget,
    hoursLimit: hoursBudget,
    turnsLeft: hoursBudget,
    turnLimit: hoursBudget,
    repoHealth,
    maxRepoHealth: 100,
    stability: repoHealth,
    maxStability: 100,
    contextK: 0,
    tokens: 0,
    peakTokens: 0,
    peakContextStage: null,
    _wasAboveSmart: false,
    smartZoneLimit: SMART_ZONE_LIMIT,
    zone: getContextZoneCore(0),
    shift: 'day',
    shiftMeta: { id: 'day' },
    botEmotion: 'smart',
    settings: {
      hideBadgesFromAct1: Boolean(hideBadgesFromAct1),
    },
    hardcoreQualified: false,
    showSymptomBadges: Boolean(showSymptomBadges),
    score: 0,
    goodMoves: 0,
    badMoves: 0,
    symptomHintsUsed: 0,
    directHintsUsed: 0,
    stageRetries: 0,
    retriedStages: [],
    failedAttemptPatterns: [],
    stepSeq: 0,
    planningContextLost: false,
    compactedCount: 0,
    _blockSeq: 0,
    stack,
    shelf: baseShelf,
    synergyState: {
      usesThisStage: {},
      triggeredThisStep: [],
    },
    repo: baseRepo,
    trail: baseTrail,
    run: baseRun,
    mission,
    future,
    activeStrip,
    epilogue: null,
    ok: true,
    lastAction: '',
    lastNotice,
    lastStamp,
    lastConsequence,
    lastBark,
    lastCause: '',
    lastCascade: [],
    lastHandoffDir: 'out',
    events: [],
    rolledBack: false,
    repeatMiss: false,
    levelLog: [],
    lastStageDebrief: null,
    runLog: [],
    runLogSeq: 0,
    runLogAddedLastStep: false,
    moveHistory: [],
    daily: baseDaily,
  };

  return state;
}

const RANK_WEIGHT = { S: 4, A: 3, B: 2, C: 1 };

function maxRank(a, b) {
  if (!b) return a || 'C';
  if (!a) return b;
  return (RANK_WEIGHT[a] || 0) >= (RANK_WEIGHT[b] || 0) ? a : b;
}

function isUnclosedOvertimeStop(S) {
  if (!S || !S.run || !S.run.active || !S.run.bossDefeated) return false;
  if ((S.run.overtimeDay || 0) <= 0) return false;
  if (S.run.phase === 'overtime_choice' || S.run.phase === 'finished') return false;
  if ((S.repoHealth ?? 100) <= 0) return true;
  const m = S.mission;
  if (
    S.run.phase === 'stage'
    && (S.hoursLeft ?? 0) <= 0
    && !(m && (
      m.retroWindow
      || m.pendingReviewChoice
      || m.pendingGlossaryChoice
      || m.pendingWayfinderChoice
    ))
  ) {
    return true;
  }
  return false;
}

export function computeRank(S, locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  if (!S) {
    return {
      rank: 'B',
      score: 0,
      label: i18nT(loc, 'core_rank_B'),
      cappedByHint: false,
      breakdown: {
        baseScore: 0,
        repoHealth: 100,
        healthBonus: 0,
        hoursLeft: 0,
        hoursBonus: 0,
        tornadoes: 0,
        badMoves: 0,
        stageDirectHints: 0,
      },
      sChecks: {
        noTornado: true,
        healthOk: true,
        badMovesOk: true,
        scoreOk: false,
        noStageDirectHint: true,
      },
    };
  }
  if (S.boss && S.boss.active) {
    const b = S.boss;
    const won = b.bossHp <= 0;
    const bad = S.badMoves || 0;
    const directHints = Number(S.directHintsUsed || 0);
    const hardcore = Boolean(S.hardcoreQualified && S.settings && S.settings.hideBadgesFromAct1);
    const score = won
      ? Math.max(
        50,
        300
        + Math.max(0, (15 - (b.round || 1)) * 35)
        + (b.playerHp || 0) * 3
        + (b.maxCombo || 0) * 15
        + (hardcore ? 100 : 0)
        - bad * 80
        - (b.vibecodeTriggered ? 150 : 0),
      )
      : Math.round(((b.bossMaxHp || 250) - (b.bossHp || 0)) * 1.5);
    const rankCapped = Boolean(b.vibecodeTriggered || directHints > 0);
    const breakdown = {
      baseScore: score,
      repoHealth: b.playerHp || 0,
      healthBonus: (b.playerHp || 0) * 3,
      hoursLeft: 0,
      hoursBonus: 0,
      tornadoes: b.vibecodeTriggered ? 1 : 0,
      badMoves: bad,
      stageDirectHints: directHints,
      round: b.round || 1,
      maxCombo: b.maxCombo || 0,
      hardcoreBonus: hardcore ? 100 : 0,
      vibecodePenalty: b.vibecodeTriggered ? 150 : 0,
    };
    const sChecks = {
      noTornado: !b.vibecodeTriggered,
      healthOk: (b.playerHp || 0) >= 85,
      badMovesOk: bad === 0,
      scoreOk: won && (b.round || 99) <= 11,
      noStageDirectHint: directHints === 0,
    };
    if (won && !rankCapped && bad === 0 && (b.playerHp || 0) >= 85 && (b.round || 99) <= 11) {
      return { rank: 'S', score, label: i18nT(loc, 'core_rank_S'), cappedByHint: false, breakdown, sChecks };
    }
    if (won && (((b.playerHp || 0) >= 55 && bad <= 1) || (rankCapped && bad === 0 && (b.playerHp || 0) >= 85 && (b.round || 99) <= 11))) {
      return { rank: 'A', score, label: i18nT(loc, 'core_rank_A'), cappedByHint: rankCapped, breakdown, sChecks };
    }
    if (won && (b.playerHp || 0) >= 25) {
      return { rank: 'B', score, label: i18nT(loc, 'core_rank_B'), cappedByHint: false, breakdown, sChecks };
    }
    return { rank: 'C', score, label: i18nT(loc, 'core_rank_C'), cappedByHint: false, breakdown, sChecks };
  }

  const isDaily = Boolean(S.daily && S.daily.active);
  const isRun = Boolean(S.run && S.run.active);
  const lockedFiveDay = isRun && S.run.fiveDayRank && S.run.fiveDayRank.rank ? S.run.fiveDayRank.rank : null;

  // SG-AUD-04: In Free Run / Overtime, once a day boundary closes, an unclosed Overtime loss
  // or finished Overtime run uses the locked closed-day snapshot and never downgrades the Day 5 rank.
  if (
    isRun
    && !opts.ignoreClosedSnapshot
    && S.run.lastClosedSnapshot
    && (
      isUnclosedOvertimeStop(S)
      || S.run.phase === 'finished'
      || S.run.phase === 'overtime_choice'
    )
  ) {
    const snap = S.run.lastClosedSnapshot;
    const completedCount = Array.isArray(S.run.completedNodes) ? S.run.completedNodes.length : 0;
    if (snap.days === completedCount) {
      const finalRank = lockedFiveDay ? maxRank(snap.rank, lockedFiveDay) : snap.rank;
      const rankLocked = Boolean(lockedFiveDay);
      return {
        rank: finalRank,
        score: snap.score,
        label: i18nT(loc, `core_rank_${finalRank}`),
        cappedByHint: Boolean(snap.cappedByHint && finalRank !== 'S'),
        breakdown: cloneData(snap.breakdown || {}),
        sChecks: cloneData(snap.sChecks || {}),
        fiveDayRank: lockedFiveDay,
        rankLocked,
        closedDaySnapshot: true,
        lockedRepoHealth: snap.repoHealth,
      };
    }
  }

  const health = S.repoHealth ?? 100;
  const bad = S.badMoves || 0;
  const tornadoes = (S.trail && S.trail.tornadoHits) || 0;
  const denisHacks = (S.trail && S.trail.denisHacksUsed) || 0;
  const denisHacksRehab = (S.trail && S.trail.denisHacksRehabilitated) || 0;
  const activeDenisHacks = Math.max(0, denisHacks - denisHacksRehab);
  const directHints = Number(S.directHintsUsed || 0);
  const rankCapped = directHints > 0 || activeDenisHacks > 0;
  const baseScore = S.score || 0;
  const healthBonus = Math.round(health * 2);
  const score = baseScore + healthBonus;
  const N = isRun
    ? Math.max(5, Array.isArray(S.run.completedNodes) ? S.run.completedNodes.length : 0)
    : Math.max(1, S.totalStages || 10);
  const dailyModId = isDaily && S.daily && S.daily.modifier ? S.daily.modifier.id : null;
  let sThreshold = 180 * N + 160;
  let aThreshold = 130 * N + 130;
  const dailyBudgetTotal = isDaily && S.daily && Number.isFinite(Number(S.daily.budgetTotal)) && Number(S.daily.budgetTotal) > 0
    ? Number(S.daily.budgetTotal)
    : 0;
  if (isDaily && dailyBudgetTotal > 0) {
    // Dynamic calibration from the stage pair's hours budget so flawless 100% HP / 0-mistake runs
    // (minimum 480 pts on 2 clean stages) never fall short of S-rank on tight stage pairs.
    const calibrated = Math.round(clamp(360 + dailyBudgetTotal * 5, 440, 520) / 10) * 10;
    sThreshold = calibrated;
    aThreshold = Math.max(330, calibrated - 120);
    if (dailyModId === 'tight_clock') {
      sThreshold = Math.max(420, sThreshold - 40);
      aThreshold = Math.max(310, aThreshold - 30);
    } else if (dailyModId === 'single_implement') {
      sThreshold = Math.max(440, sThreshold - 20);
      aThreshold = Math.max(320, aThreshold - 20);
    }
  } else if (dailyModId === 'tight_clock') {
    sThreshold -= 80;
    aThreshold -= 50;
  } else if (dailyModId === 'single_implement') {
    sThreshold -= 50;
    aThreshold -= 30;
  }
  const badLimit = isDaily ? 0 : 1;
  const breakdown = {
    baseScore,
    repoHealth: health,
    healthBonus,
    hoursLeft: S.hoursLeft || 0,
    hoursBonus: 0,
    tornadoes,
    badMoves: bad,
    denisHacks: activeDenisHacks,
    ...(denisHacksRehab > 0 ? { denisHacksRehabilitated: denisHacksRehab } : {}),
    stageDirectHints: directHints,
    sThreshold,
    aThreshold,
    badLimit,
    N,
  };
  const sChecks = {
    noTornado: tornadoes === 0,
    healthOk: health >= 85,
    badMovesOk: bad <= badLimit,
    scoreOk: score >= sThreshold,
    noStageDirectHint: directHints === 0,
    noDenisHacks: activeDenisHacks === 0,
  };
  let liveRank = 'C';
  let capped = false;
  if (!rankCapped && tornadoes === 0 && health >= 85 && bad <= badLimit && score >= sThreshold) {
    liveRank = 'S';
  } else if (
    (tornadoes === 0 && health >= 65 && score >= aThreshold)
    || (rankCapped && tornadoes === 0 && health >= 85 && bad <= badLimit && score >= sThreshold)
  ) {
    liveRank = 'A';
    capped = rankCapped;
  } else if (health >= 40) {
    liveRank = 'B';
  }
  const finalRank = (!opts.ignoreClosedSnapshot && lockedFiveDay)
    ? maxRank(liveRank, lockedFiveDay)
    : liveRank;
  const rankExtra = (!opts.ignoreClosedSnapshot && lockedFiveDay)
    ? { fiveDayRank: lockedFiveDay, rankLocked: true }
    : {};
  return {
    rank: finalRank,
    score,
    label: i18nT(loc, `core_rank_${finalRank}`),
    cappedByHint: Boolean(capped && finalRank !== 'S'),
    breakdown,
    sChecks,
    ...rankExtra,
  };
}

export default {
  ZONE_THRESHOLDS,
  SMART_ZONE_LIMIT,
  DIAGNOSE_FIX_HOURS,
  GLOSSARY_FIX_HOURS,
  TIER_CONFIG,
  MODE_POLICIES,
  CAMPAIGN_RETRO_GUARDRAIL_IDS,
  CAMPAIGN_RETRO_FILE_BY_ID,
  resolveMode,
  getModePolicy,
  isCampaignRetroMode,
  clamp,
  cloneData,
  fnv1a32,
  mulberry32Step,
  makeDeterministicRand,
  deterministicFloat,
  nextStateRand,
  shuffleDeterministic,
  msg,
  barkDesc,
  getContextZoneCore,
  createBaseGameState,
  computeRank,
};
