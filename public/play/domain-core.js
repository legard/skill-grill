// Shared zero-DOM domain primitives for Skill Grill:
// - Single canonical Mulberry32 PRNG and FNV-1a 32-bit hashing utilities
// - Single canonical MODE_POLICIES / resolveMode / getModePolicy source of truth
// - Shared context zone thresholds & descriptors
// - Unified base-state factory used by campaign, run, and daily grill initializers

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
  twoStepDiagnose: true,
  directWayfinderBranchCards: true,
  epilogueMode: 'two_resource_3_archetypes',
  steppedAct2Badges: true,
};

export const MODE_POLICIES = Object.freeze({
  ship_week_v2: Object.freeze({ ...shipWeekPolicyBase, id: 'ship_week_v2' }),
  ship_week_v3: Object.freeze({ ...shipWeekPolicyBase, id: 'ship_week_v3', projectHistory: true, twoStepDiagnose: false }),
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
    twoStepDiagnose: false,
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
  // Absence of a version is a v2 save or replay, never an invitation to upgrade it.
  if (mode === 'campaign' && S?.campaignVersion === 3) return MODE_POLICIES.ship_week_v3;
  return MODE_POLICIES.ship_week_v2;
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
};
