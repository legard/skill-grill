import {demoMove,releaseView,ending} from './demo.js';
import {limitRelease,recordRelease,releaseMapView,enterRelease,releaseHand,releaseTargets,releaseMove,receiveReleaseAnswers,releaseLesson} from './release.js';
import { receiptTargets, isReceipt } from './receipts.js';
import { graphTargets, graphFor, pendingContract, contractTarget, schedule } from './build-graph.js';
import { analyticsHand, defineChurn, reportInputs, transferReport, verifyReport, answerBilling, writeBillingPlan, billingView, billingHand, billingInputs, chartBilling, enterThursday, authInputs, recordAudit, authSession, agreePolicy, verifyGuest } from './thursday.js';
import { actOneTargets, checkoutRetest, currentTickets, manualBuild, nextTicket } from './act-one.js';
import { isAnalytics, askIrina, deliverAnswer, connectDemo, explainPitch, isPitch, pitchDraft, sharePitch, ambiguousCoupon, couponRule, writeCouponSpec, cartPacket, transferCart, isCart, recordCouponTrial, workshopTargets } from './workshops.js';
import { projectSavings, enterProject, projectView, recordProjectMove } from './project.js';
import {prepareSources,sourceJobs,sourceReady,requiredInputs as projectInputs} from './sources.js';
// Pure deterministic rules engine for «Скилл-Гриль» (Skill Grill) — Round 06.
// Zero DOM dependencies — runs identically in browser (ES module + window.GAME_RULES) and Node.

import {
  ACTS,
  CAST_EMOTIONS,
  COMIC_STRIPS,
  COMPLICATIONS,
  DAILY_MODIFIERS,
  DENIS_HACKS,
  DOMAINS,
  EPILOGUE_ARCHETYPES,
  EPILOGUE_TEAM_FATES,
  LENA_CAPRICES,
  MID_STAGE_EVENTS,
  PERSONAS,
  RUN_NODE_TYPES,
  SCENARIO_POOL,
  STAGE_SLOTS,
  CAMPAIGN_STAGE_SLOTS,
  CAMPAIGN_SCENARIO_TEXT_OVERRIDES,
  TROPHIES,
  applyDailyOutcome,
  buildCampaignQueue,
  buildCampaignStage,
  buildDailyQueue,
  buildRunBossNode,
  buildRunDayFork,
  buildRunNodeMission,
  buildScenarioStage,
  buildVariedEnvQueue,
  computeEpilogueArchetype,
  dateToDailySeed,
  getDailyDayNumber,
  getDailyInfo,
  getOvertimeDayLabel,
  getOvertimeEscalation,
  getOvertimeModifiers,
  getOvertimeSmartMax,
  getRunDayDescriptor,
  normalizeDailyDate,
  parseStrictDailyDate,
  recomputeDailyStats,
} from './scenarios.js';
import {
  CODEX_CATEGORIES,
  PHASE_BOUNDARY_TREE,
  SKILL_CODEX,
  buildAgentsMdSnippet,
  buildTomorrowPlan,
} from './codex.js';
import {
  formatTokens,
  formatUnit,
} from './i18n/plural.js';
import {
  DEFAULT_LOCALE,
  ensureLocale,
  getLocaleEntry,
  t as i18nT,
} from './i18n/index.js';
import { chooseOptimalAction } from './solver.js';

export {
  chooseOptimalAction,
  CODEX_CATEGORIES,
  DAILY_MODIFIERS,
  DENIS_HACKS,
  EPILOGUE_TEAM_FATES,
  LENA_CAPRICES,
  PERSONAS,
  PHASE_BOUNDARY_TREE,
  SKILL_CODEX,
  TROPHIES,
  applyDailyOutcome,
  buildAgentsMdSnippet,
  buildTomorrowPlan,
  dateToDailySeed,
  getDailyDayNumber,
  getDailyInfo,
  getOvertimeDayLabel,
  getOvertimeSmartMax,
  recomputeDailyStats,
};

export const ZONE_THRESHOLDS = {
  SMART_MAX: 100,
  RISK_MAX: 145,
  DUMB_START: 146,
  HARD_CAP: 172,
};

export const SMART_ZONE_LIMIT = ZONE_THRESHOLDS.RISK_MAX;
export const DIAGNOSE_FIX_HOURS = 2;
const GLOSSARY_FIX_HOURS = 1;

const shipWeek = {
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
  ship_week_v2: Object.freeze({ ...shipWeek, id: 'ship_week_v2' }),
  ship_week_v3: Object.freeze({ ...shipWeek, id: 'ship_week_v3', projectHistory: true, twoStepDiagnose: false }),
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
    directWayfinderBranchCards: false,
    epilogueMode: 'roguelite_4_archetypes',
    steppedAct2Badges: false,
  }),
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

export function isCampaignRetroMode(S) {
  if (S && S.policy && typeof S.policy === 'object' && S.policy.retroMode) {
    return S.policy.retroMode === 'campaign_interceptors';
  }
  return getModePolicy(S).retroMode === 'campaign_interceptors';
}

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

export function getModePolicy(S) {
  const mode = resolveMode(S);
  if (mode === 'run' || mode === 'daily' || mode === 'boss') {
    return MODE_POLICIES.roguelite_v1;
  }
  // Absence of a version is a v2 save or replay, never an invitation to upgrade it.
  if (mode === 'campaign' && S?.campaignVersion === 3) return MODE_POLICIES.ship_week_v3;
  return MODE_POLICIES.ship_week_v2;
}

// Tracker skills requiring /setup-matt-pocock-skills (docs/agents + tracker config).
export const TRACKER_SKILLS = new Set([
  'to-spec',
  'to-tickets',
  'triage',
  'wayfinder',
  'implement-spec',
]);

// Complete metadata for every skill card, phase-boundary control, and Round 06 run/event action.
export const SKILLS = {
  setup: {
    id: 'setup',
    cmd: '/setup-matt-pocock-skills',
    shortCmd: '/setup',
    label: 'Настройка репо',
    group: 'skill',
    suit: 'flow',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 12,
    hours: 1,
    dilemma: null,
  },
  grill: {
    id: 'grill',
    cmd: '/grill-with-docs',
    shortCmd: '/grill-with-docs',
    label: 'Прожарка + доки в репо',
    group: 'skill',
    suit: 'flow',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 22,
    hours: 2,
    dilemma: 'grill-vs-docs',
  },
  'grill-me': {
    id: 'grill-me',
    cmd: '/grill-me',
    shortCmd: '/grill-me',
    label: 'Прожарка вне репо',
    group: 'skill',
    suit: 'flow',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 14,
    hours: 1,
    dilemma: 'grill-vs-docs',
  },
  'to-spec': {
    id: 'to-spec',
    cmd: '/to-spec',
    shortCmd: '/to-spec',
    label: 'Спека и границы',
    group: 'skill',
    suit: 'flow',
    modelInvoked: false,
    requiresSetup: true,
    baseTokens: 24,
    hours: 1,
    dilemma: null,
  },
  'to-tickets': {
    id: 'to-tickets',
    cmd: '/to-tickets',
    shortCmd: '/to-tickets',
    label: 'Граф тикетов',
    group: 'skill',
    suit: 'flow',
    modelInvoked: false,
    requiresSetup: true,
    baseTokens: 22,
    hours: 1,
    dilemma: null,
  },
  implement: {
    id: 'implement',
    cmd: '/implement',
    shortCmd: '/implement',
    label: 'Сборка по тикету',
    group: 'skill',
    suit: 'build',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 20,
    hours: 1,
    dilemma: 'serial-vs-parallel',
  },
  'implement-spec': {
    id: 'implement-spec',
    cmd: '/implement-spec',
    shortCmd: '/implement-spec',
    label: 'Собрать тикеты веером',
    group: 'skill',
    suit: 'build',
    modelInvoked: false,
    requiresSetup: true,
    baseTokens: 28,
    hours: 1,
    dilemma: 'serial-vs-parallel',
  },
  triage: {
    id: 'triage',
    cmd: '/triage',
    shortCmd: '/triage',
    label: 'Разбор завала',
    group: 'skill',
    suit: 'rescue',
    modelInvoked: false,
    requiresSetup: true,
    baseTokens: 16,
    hours: 1,
    dilemma: null,
  },
  diagnose: {
    id: 'diagnose',
    cmd: '/diagnosing-bugs',
    shortCmd: '/diagnosing-bugs',
    label: 'Цикл фикса бага',
    group: 'skill',
    suit: 'rescue',
    modelInvoked: true,
    requiresSetup: false,
    baseTokens: 24,
    hours: 2,
    dilemma: null,
  },
  arch: {
    id: 'arch',
    cmd: '/improve-codebase-architecture',
    shortCmd: '/improve-codebase-architecture',
    label: 'Обзор архитектуры',
    group: 'skill',
    suit: 'health',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 20,
    hours: 1,
    dilemma: 'debt-vs-speed',
  },
  research: {
    id: 'research',
    cmd: '/research',
    shortCmd: '/research',
    label: 'Фоновая разведка',
    group: 'skill',
    suit: 'rescue',
    modelInvoked: true,
    requiresSetup: false,
    baseTokens: 8,
    hours: 1,
    dilemma: null,
  },
  prototype: {
    id: 'prototype',
    cmd: '/prototype',
    shortCmd: '/prototype',
    label: 'Макет на ветке',
    group: 'skill',
    suit: 'detour',
    modelInvoked: true,
    requiresSetup: false,
    baseTokens: 20,
    hours: 1,
    dilemma: null,
  },
  questionnaire: {
    id: 'questionnaire',
    cmd: '/to-questionnaire',
    shortCmd: '/to-questionnaire',
    label: 'Анкета коллеге',
    group: 'skill',
    suit: 'detour',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 14,
    hours: 1,
    dilemma: null,
  },
  wizard: {
    id: 'wizard',
    cmd: '/wizard',
    shortCmd: '/wizard',
    label: 'Мастер ручных шагов',
    group: 'skill',
    suit: 'detour',
    modelInvoked: true,
    requiresSetup: false,
    baseTokens: 14,
    hours: 1,
    dilemma: null,
  },
  'wait-what': {
    id: 'wait-what',
    cmd: '/wait-what',
    shortCmd: '/wait-what',
    label: 'Простой пересказ',
    group: 'skill',
    suit: 'rescue',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 6,
    hours: 1,
    dilemma: null,
  },
  wayfinder: {
    id: 'wayfinder',
    cmd: '/wayfinder',
    shortCmd: '/wayfinder',
    label: 'Карта развилок',
    group: 'skill',
    suit: 'detour',
    modelInvoked: false,
    requiresSetup: true,
    baseTokens: 18,
    hours: 1,
    dilemma: null,
  },
  clear: {
    id: 'clear',
    cmd: '/clear',
    shortCmd: '/clear',
    label: 'Очистить стек',
    group: 'boundary',
    suit: 'boundary',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 1,
    dilemma: 'risk-vs-clear',
  },
  handoff: {
    id: 'handoff',
    cmd: '/handoff',
    shortCmd: '/handoff',
    label: 'Передать контекст',
    group: 'boundary',
    suit: 'boundary',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 1,
    dilemma: null,
  },
  subagent: {
    id: 'subagent',
    cmd: 'Subagent',
    shortCmd: 'Subagent',
    label: 'Вынести логи и шум',
    group: 'boundary',
    suit: 'boundary',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 4, // Unified +4k across button, tooltip, and rules!
    hours: 1,
    dilemma: 'risk-vs-clear',
  },
  compact: {
    id: 'compact',
    cmd: '/compact',
    shortCmd: '/compact',
    label: 'Сжать в пересказ',
    group: 'boundary',
    suit: 'boundary',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 1,
    dilemma: 'risk-vs-clear',
  },
  'retro-a': {
    id: 'retro-a',
    cmd: '/retro',
    shortCmd: '/retro (А)',
    label: 'Улучшить среду (А)',
    group: 'retro',
    suit: 'retro',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  'retro-b': {
    id: 'retro-b',
    cmd: '/retro',
    shortCmd: '/retro (Б)',
    label: 'Улучшить среду (Б)',
    group: 'retro',
    suit: 'retro',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  'retro-c': {
    id: 'retro-c',
    cmd: '/retro',
    shortCmd: '/retro (В)',
    label: 'Улучшить среду (В)',
    group: 'retro',
    suit: 'retro',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  'retro-salvage-hours': {
    id: 'retro-salvage-hours',
    cmd: '/retro (утиль +1 ч)',
    shortCmd: 'Утилизировать (+1 ч)',
    label: 'Обменять защиту на +1 ч',
    group: 'retro',
    suit: 'retro',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  'retro-salvage-heal': {
    id: 'retro-salvage-heal',
    cmd: '/retro (утиль +15% HP)',
    shortCmd: 'Утилизировать (+15% HP)',
    label: 'Обменять защиту на +15% HP',
    group: 'retro',
    suit: 'retro',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  denis_hack: {
    id: 'denis_hack',
    cmd: 'Хак Дениса',
    shortCmd: 'Хак Дениса',
    label: 'Рискованный шорткат',
    group: 'hack',
    suit: 'build',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  'retro-log': {
    id: 'retro-log',
    cmd: '/retro (лог)',
    shortCmd: '/retro лог',
    label: 'Ретро по логу сессии',
    group: 'retro',
    suit: 'retro',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  retro_skip: {
    id: 'retro_skip',
    cmd: 'Пропустить /retro',
    shortCmd: 'Пропустить /retro',
    label: 'Пропустить /retro → Следующий этап',
    group: 'retro',
    suit: 'boundary',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  review_fix: {
    id: 'review_fix',
    cmd: 'review_fix',
    shortCmd: 'Починить дефект',
    label: 'Починить за время',
    group: 'event',
    suit: 'rescue',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 1,
    dilemma: null,
  },
  review_push: {
    id: 'review_push',
    cmd: 'review_push',
    shortCmd: 'Пропихнуть PR',
    label: 'Пропихнуть с уроном репо',
    group: 'event',
    suit: 'build',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  choose_node_0: {
    id: 'choose_node_0',
    cmd: 'choose_node_0',
    shortCmd: 'Выбрать узел 1',
    label: 'Левая ветка карты',
    group: 'run_map',
    suit: 'flow',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  choose_node_1: {
    id: 'choose_node_1',
    cmd: 'choose_node_1',
    shortCmd: 'Выбрать узел 2',
    label: 'Правая ветка карты',
    group: 'run_map',
    suit: 'flow',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  finish_run: {
    id: 'finish_run',
    cmd: 'finish_run',
    shortCmd: 'Завершить забег',
    label: 'Зафиксировать рекорд',
    group: 'run_overtime',
    suit: 'flow',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  enter_overtime: {
    id: 'enter_overtime',
    cmd: 'enter_overtime',
    shortCmd: 'Пойти в Овертайм',
    label: 'Бесконечный Овертайм',
    group: 'run_overtime',
    suit: 'build',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 0,
    dilemma: null,
  },
  wait: {
    id: 'wait',
    cmd: 'wait',
    shortCmd: 'Пауза',
    label: 'Пропустить час',
    group: 'idle',
    suit: 'idle',
    modelInvoked: false,
    requiresSetup: false,
    baseTokens: 0,
    hours: 1,
    dilemma: null,
  },
};

export const DILEMMAS = {
  'grill-vs-docs': {
    id: 'grill-vs-docs',
    title: 'В репо (/grill-with-docs) vs вне репо (/grill-me)',
    left: 'grill-me',
    right: 'grill',
    summary: 'В репо /grill-with-docs кладёт GLOSSARY.md в Файлы репо (−25% токенов); /grill-me держится в Стеке и сгорит при /clear.',
  },
  'risk-vs-clear': {
    id: 'risk-vs-clear',
    title: 'Риск в Зоне риска vs разгрузка Стека',
    left: 'compact',
    right: 'clear',
    summary: 'В Зоне риска можно дожать ход, вынести шум в Subagent, сжать /compact в Дневной или /clear в Ночной смене.',
  },
  'debt-vs-speed': {
    id: 'debt-vs-speed',
    title: 'Снять техдолг или пробить фичу',
    left: 'arch',
    right: 'implement',
    summary: '/improve-codebase-architecture → /grill-with-docs → /implement снимет налог навсегда; проскок ударит по репо.',
  },
  'serial-vs-parallel': {
    id: 'serial-vs-parallel',
    title: 'Поштучный /implement vs веер /implement-spec',
    left: 'implement',
    right: 'implement-spec',
    summary: '/implement с /clear между тикетами надёжнее без словаря; /implement-spec быстрее, но нужен GLOSSARY.md и свежая SPEC.',
  },
};

// Round 06: 10 Active /retro Synergies (rule-changing modules, zero invisible score bonuses).
export const RETRO_UPGRADES = [
  {
    id: 'tdd_seams',
    name: 'Границы /tdd',
    effect: '−6k на /implement и 1 раз за этап страхует срыв сборки/пуша или Торнадо при сборке (0% потерь репо)',
    rarity: 'common',
    perStageUses: 1,
    bark: { speaker: 'matt', emotion: 'approve', text: 'Тесты не дали Боту гнать вслепую!' },
  },
  {
    id: 'double_review',
    name: 'Двойной /code-review',
    effect: 'С GLOSSARY.md режет риск ревью на −15% (−20% против Шумной спеки) и 1 раз за этап −1 ч на фикс',
    rarity: 'rare',
    perStageUses: 1,
    bark: { speaker: 'matt', emotion: 'approve', text: 'Двойное ревью: −15% риска и быстрый фикс!' },
  },
  {
    id: 'subagent_pool',
    name: 'Пул субагентов',
    effect: 'Первый Subagent на этапе стоит 0 ч и 0k (0k работает даже без слотов 0 ч)',
    rarity: 'common',
    perStageUses: 1,
    bark: { speaker: 'bot', emotion: 'smart', text: 'Первый Subagent теперь за 0 ч!' },
  },
  {
    id: 'auto_wizard',
    name: 'Авто-/wizard',
    effect: '1-я ручная стена (/wizard) на этапе стоит 0 ч (токены 14k сохраняются)',
    rarity: 'common',
    perStageUses: 1,
    bark: { speaker: 'bot', emotion: 'focus', text: 'Первый /wizard теперь за 0 ч!' },
  },
  {
    id: 'deep_modules',
    name: 'Глубокие модули /codebase-design',
    effect: 'Режет налог, риск и урон Кома грязи вдвое, 1-й /improve-codebase-architecture за 0 ч и +4% репо на старте',
    rarity: 'rare',
    perStageUses: 1,
    bark: { speaker: 'matt', emotion: 'approve', text: 'Глубокие модули держат репо крепко.' },
  },
  {
    id: 'clean_pr',
    name: 'Чёткий /pr',
    effect: 'Чистый PR без Хаков даёт +1 ч на следующий этап и +4% Здоровья репо',
    rarity: 'common',
    perStageUses: null,
    bark: { speaker: 'lena', emotion: 'happy', text: 'Чистый PR — плюс час и +4% репо!' },
  },
  {
    id: 'quick_clear',
    name: 'Быстрый /clear',
    effect: 'Первый /clear на этапе стоит 0 ч (с Железным линтом — 1 ч вместо 2 ч)',
    rarity: 'common',
    perStageUses: 1,
    bark: { speaker: 'bot', emotion: 'smart', text: 'Мгновенный /clear за 0 часов!' },
  },
  {
    id: 'fresh_glossary',
    name: 'Свежий словарь',
    effect: 'GLOSSARY.md гасит 1-й жаргонный всплеск на этапе',
    rarity: 'rare',
    perStageUses: 1,
    bark: { speaker: 'matt', emotion: 'calm', text: 'Свежий словарь погасил жаргон!' },
  },
  {
    id: 'smart_compact',
    name: 'Умный /compact',
    effect: '1-й /compact за 0 ч, сжатие до 34%, риск ревью +6% и 0% штрафа Здоровья репо',
    rarity: 'common',
    perStageUses: 1,
    bark: { speaker: 'bot', emotion: 'focus', text: 'Умный /compact удержал детали!' },
  },
  {
    id: 'spec_fanout',
    name: 'Веер /implement-spec',
    effect: '−8k и −10% риска [Спека] на /implement-spec, плюс +4% Здоровья репо за чистый веер',
    rarity: 'rare',
    perStageUses: null,
    bark: { speaker: 'bot', emotion: 'smart', text: 'Веер субагентов теперь ещё чище!' },
  },
  // Round 11 (Q1-A): 5 Cursed Trade-Off Chips (high upside + real cost!)
  {
    id: 'yolo_deploy',
    name: 'YOLO-деплой Дениса',
    effect: 'В Зоне риска скиллы −6k и риск зоны ×0.5, но сборка в Зоне риска −10% репо, а все масштабируемые ошибки (срывы сборки, Торнадо и промахи) ×1.5',
    rarity: 'cursed',
    cursed: true,
    perStageUses: null,
    bark: { speaker: 'denis', emotion: 'cocky', text: 'Риск — дело благородное! Погнали!' },
  },
  {
    id: 'monorepo_steroids',
    name: 'Монорепо на стероидах',
    effect: '/implement-spec стоит 0 ч, но всегда +8k токенов и +12% риска [Спека]',
    rarity: 'cursed',
    cursed: true,
    perStageUses: null,
    bark: { speaker: 'bot', emotion: 'focus', text: 'Веер за 0 ч, но спека тяжелее!' },
  },
  {
    id: 'async_senior',
    name: 'Асинхронный Сеньор',
    effect: 'Subagent и /research за 0 ч, но Умная зона уже на −15k (пол 45k)',
    rarity: 'cursed',
    cursed: true,
    perStageUses: null,
    bark: { speaker: 'matt', emotion: 'explain', text: 'Разведка за 0 ч, но Умная зона на 15k уже.' },
  },
  {
    id: 'iron_lint',
    name: 'Железный линт',
    effect: '0% риска /code-review по обеим осям и 0% штрафа репо за /compact, но /clear стоит 2 ч (кроме /wayfinder)',
    rarity: 'cursed',
    cursed: true,
    perStageUses: null,
    bark: { speaker: 'matt', emotion: 'approve', text: 'Линтер держит 0% риска — чисть с умом.' },
  },
  {
    id: 'hotfix_gremlin',
    name: 'Ночной хотфиксер',
    effect: '+1 ч на старте этапа, но +14k рабочего блока поверх стартового Стека',
    rarity: 'cursed',
    cursed: true,
    perStageUses: null,
    bark: { speaker: 'lena', emotion: 'urgent', text: 'Плюс час, но в Стеке лишние 14k!' },
  },
];

export const SYNERGIES = RETRO_UPGRADES;

// Progressive skill introduction by stage number (1..10), synced with design/levels.json.
export const INTRODUCES = {
  1: ['setup', 'grill', 'to-spec', 'to-tickets', 'implement', 'clear'],
  2: ['triage'],
  3: ['diagnose', 'subagent', 'retro'],
  4: ['handoff', 'prototype'],
  5: ['grill-me', 'wait-what'],
  6: ['research', 'arch', 'compact'],
  7: ['wayfinder'],
  8: ['questionnaire', 'wizard'],
  9: ['implement-spec'],
  10: [],
};

const SKILL_INTRO_STAGE = (() => {
  const map = {};
  for (const [lvl, ids] of Object.entries(INTRODUCES)) {
    for (const id of ids) map[id] = Number(lvl);
  }
  return map;
})();

const ONRAMP_IDS = ['triage', 'diagnose', 'arch', 'research', 'questionnaire', 'wizard', 'wait-what', 'wayfinder'];
const FLOW_IDS = ['grill', 'grill-me', 'to-spec', 'to-tickets', 'implement', 'implement-spec', 'prototype'];
const ALL_HAND_IDS = ['setup', ...ONRAMP_IDS, ...FLOW_IDS];

// Fix #41: Repo Health always starts at 100%!
const TIER_CONFIG = [
  { totalStages: 3, startHealth: 100, extraHours: 2, tokenJitter: 4 },
  { totalStages: 6, startHealth: 100, extraHours: 1, tokenJitter: 6 },
  { totalStages: 10, startHealth: 100, extraHours: 0, tokenJitter: 8 },
];

export const LEVELS = STAGE_SLOTS;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// --- Locale-Agnostic Message Descriptors (ADR-0001) ---

function msg(key, params) {
  return params && Object.keys(params).length > 0 ? { key, params } : { key };
}

function barkDesc(speaker, emotion, msgKey, msgParams) {
  return msgParams && Object.keys(msgParams).length > 0
    ? { speaker, emotion, msgKey, msgParams }
    : { speaker, emotion, msgKey };
}

function resolveParamValue(loc, val) {
  if (val == null) return '';
  if (typeof val !== 'object') return val;
  if (typeof val.raw === 'string') return val.raw;
  if (typeof val.unit === 'string') {
    const formatted = formatUnit(loc, val.unit, val.n);
    return val.upper ? formatted.toUpperCase() : (val.lower ? formatted.toLowerCase() : formatted);
  }
  if (typeof val.chipId === 'string') {
    const key = val.campaign && CAMPAIGN_RETRO_FILE_BY_ID[val.chipId]
      ? `campaign_guardrail_${val.chipId}_name`
      : `synergy_${val.chipId}_name`;
    const name = i18nT(loc, key);
    return val.upper ? name.toUpperCase() : (val.lower ? name.toLowerCase() : name);
  }
  if (Array.isArray(val.items)) {
    const joined = val.items
      .map((item) => resolveMsg(loc, item, typeof item === 'string' ? item : ''))
      .filter(Boolean)
      .join(typeof val.join === 'string' ? val.join : ' · ');
    return val.upper ? joined.toUpperCase() : (val.lower ? joined.toLowerCase() : joined);
  }
  if (typeof val.key === 'string') {
    const nested = resolveMsg(loc, val, val.fallback || '');
    return val.upper ? nested.toUpperCase() : (val.lower ? nested.toLowerCase() : nested);
  }
  return String(val);
}

function resolveMsg(loc, value, fallback = '', state = null) {
  if (value == null) return fallback;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && typeof value.key === 'string') {
    const rawParams = value.params;
    const resolvedParams = {};
    if (rawParams && typeof rawParams === 'object') {
      for (const [k, v] of Object.entries(rawParams)) {
        resolvedParams[k] = resolveParamValue(loc, v);
      }
    }
    if ((value.key === 'notice_clear_lost_compact' || value.key === 'notice_compact_early') && resolvedParams.minK === undefined) {
      resolvedParams.minK = state ? getCompactMinK(state) : 75;
    }
    if ((value.key === 'stamp_retro_salvage_heal' || value.key === 'notice_retro_salvage_heal' || value.key === 'bark_retro_salvage_heal') && resolvedParams.pct === undefined) {
      resolvedParams.pct = state ? getRetroSalvageHealPct(state) : 15;
    }
    if ((value.key === 'notice_clear_unneeded' || value.key === 'notice_clear_unneeded_v2' || value.key === 'notice_research_unneeded') && resolvedParams.hours === undefined) {
      resolvedParams.hours = formatUnit(loc, 'hour', 1);
    }
    const entry = getLocaleEntry(loc, value.key);
    if (typeof entry !== 'string') {
      return typeof value.fallback === 'string' ? value.fallback : fallback;
    }
    const rendered = i18nT(loc, value.key, resolvedParams);
    if (value.shortFallback && value.maxLen != null) {
      const limit = typeof value.maxLen === 'number' ? value.maxLen : value.maxLen[loc];
      if (typeof limit === 'number' && rendered.length > limit) {
        return resolveMsg(loc, value.shortFallback, rendered, state);
      }
    }
    return rendered;
  }
  return fallback;
}

function resolveBark(loc, value) {
  if (!value) return null;
  if (typeof value === 'string') return { speaker: 'matt', emotion: 'calm', text: value };
  if (typeof value === 'object') {
    const text = value.msgKey
      ? resolveMsg(loc, { key: value.msgKey, params: value.msgParams }, value.text || '')
      : (typeof value.text === 'string' ? value.text : '');
    return {
      speaker: value.speaker || 'matt',
      emotion: value.emotion || 'calm',
      text,
    };
  }
  return null;
}

const SCENARIO_BY_ID = new Map(SCENARIO_POOL.map((sc) => [sc.id, sc]));
const STAGE_SLOT_BY_ID = new Map(STAGE_SLOTS.map((sl) => [sl.id, sl]));
const COMPLICATION_IDS = new Set(COMPLICATIONS.map((c) => c.id));

function resolveLegacyStackBlockMsgKey(blk, scenarioId) {
  if (!blk || blk.msgKey) return blk ? blk.msgKey || null : null;
  if (typeof blk.id !== 'string') return null;
  const scMatch = blk.id.match(/^s\d+-b(\d+)$/);
  if (scMatch && scenarioId && SCENARIO_BY_ID.has(scenarioId)) {
    return `sc_${scenarioId}_b${scMatch[1]}`;
  }
  if (blk.id.startsWith('cmp-logs-')) return 'comp_stale-logs_block';
  if (blk.id.startsWith('cmp-risk-')) return 'comp_extra-risk-tokens_block';
  if (blk.id.startsWith('cmp-jargon-')) return 'comp_jargon-spike_block';
  if (blk.id.startsWith('gremlin-noise-')) return 'stack_gremlin_noise';
  if (blk.id.startsWith('denis-bomb-copy-')) return 'stack_denis_bomb_copy';
  if (blk.id.startsWith('ot-jargon-')) return 'stack_ot_jargon';
  return null;
}

function hydrateLegacyMissionInPlace(m, { isCampaign = false } = {}) {
  if (!m || typeof m !== 'object') return m;
  const sc = m.scenarioId ? SCENARIO_BY_ID.get(m.scenarioId) : null;
  if (sc) {
    if (!m.titleKey) m.titleKey = `sc_${sc.id}_title`;
    if (!m.release && !m.billing && !m.auth && !m.questionnaire && m.intro && typeof m.intro === 'object') {
      const override = isCampaign ? CAMPAIGN_SCENARIO_TEXT_OVERRIDES[sc.id] : null;
      if (override && override.missionKey) m.intro.textKey = override.missionKey;
      else if (!m.intro.textKey) m.intro.textKey = `sc_${sc.id}_mission`;
      if (override && override.barkKey) m.intro.barkKey = override.barkKey;
      else if (!m.intro.barkKey) m.intro.barkKey = `sc_${sc.id}_bark`;
    }
    if (!m.archCandidateTitleKey) {
      m.archCandidateTitleKey = sc.archCandidateTitle ? `sc_${sc.id}_arch` : 'shelf_arch_candidate_default';
    }
    if (m.wayfinderConfig && Array.isArray(m.wayfinderConfig.tickets)) {
      m.wayfinderConfig.tickets = m.wayfinderConfig.tickets.map((tk, i) => (
        tk && !tk.titleKey
          ? { ...tk, titleKey: sc.wayfinder ? `sc_${sc.id}_wf_${i + 1}` : `shelf_wf_default_${i + 1}` }
          : tk
      ));
    }
  }
  if (!m.domainLabelKey && m.domain && DOMAINS[m.domain]) {
    m.domainLabelKey = `domain_${m.domain}`;
  }
  if (!m.dayKey && m.kind && STAGE_SLOT_BY_ID.has(m.kind)) {
    m.dayKey = `slot_${m.kind}_day`;
  }
  if (Array.isArray(m.complications)) {
    m.complications = m.complications.map((c) => (
      c && !c.labelKey && c.id && COMPLICATION_IDS.has(c.id)
        ? { ...c, labelKey: `comp_${c.id}_label` }
        : c
    ));
  }
  if (Array.isArray(m.startStack)) {
    m.startStack = m.startStack.map((blk) => {
      if (!blk || blk.msgKey) return blk;
      const inferred = resolveLegacyStackBlockMsgKey(blk, m.scenarioId);
      return inferred ? { ...blk, msgKey: inferred } : blk;
    });
  }
  return m;
}

function resolveMissionTitle(m, loc) {
  if (!m) return '';
  if (m.titleKey) return resolveMsg(loc, { key: m.titleKey, params: m.titleParams }, m.title || '');
  if (m.scenarioId && SCENARIO_BY_ID.has(m.scenarioId)) return i18nT(loc, `sc_${m.scenarioId}_title`);
  return m.title || '';
}

function resolveMissionDomainLabel(m, loc) {
  if (!m) return '';
  if (m.domainLabelKey) return i18nT(loc, m.domainLabelKey);
  if (m.domain && DOMAINS[m.domain]) return i18nT(loc, `domain_${m.domain}`);
  return m.domainLabel || '';
}

function resolveMissionDay(m, loc) {
  if (!m) return '';
  if (m.dayKey) return resolveMsg(loc, { key: m.dayKey, params: m.dayParams }, m.day || '');
  if (m.kind && STAGE_SLOT_BY_ID.has(m.kind)) return i18nT(loc, `slot_${m.kind}_day`);
  return m.day || '';
}

function resolveMissionIntro(m, loc) {
  if (!m || !m.intro) return m ? m.intro : null;
  if (m.num === 9 && m.jargonCleared && m.trailEffects?.some(e => e.id === 'fresh-glossary-start')) {
    return { ...m.intro, text: i18nT(loc, 'jargonHandled'), bark: i18nT(loc, 'jargonReady') };
  }
  const knownSc = Boolean(m.scenarioId && SCENARIO_BY_ID.has(m.scenarioId));
  const text = m.intro.textKey
    ? resolveMsg(loc, { key: m.intro.textKey, params: m.intro.textParams }, m.intro.text || '')
    : (knownSc ? i18nT(loc, `sc_${m.scenarioId}_mission`) : (m.intro.text || ''));
  const bark = m.intro.barkKey
    ? resolveMsg(loc, { key: m.intro.barkKey, params: m.intro.barkParams }, m.intro.bark || '')
    : (knownSc ? i18nT(loc, `sc_${m.scenarioId}_bark`) : (m.intro.bark || ''));
  return {
    speaker: m.intro.speaker,
    emotion: m.intro.emotion,
    text,
    bark,
  };
}

function resolveMidEventForView(ev, loc) {
  if (!ev) return null;
  const inferredKey = ev.key || (
    ev.id === 'review_defect'
      ? (ev.vector === 'Spec' ? 'review_defect_spec' : 'review_defect_standards')
      : (ev.id && MID_STAGE_EVENTS[ev.id] ? ev.id : null)
  );
  const vectorLabel = ev.vector
    ? i18nT(loc, ev.vector === 'Spec' ? 'review_vector_spec' : 'review_vector_standards')
    : undefined;
  const baseText = ev.textKey
    ? resolveMsg(loc, { key: ev.textKey, params: ev.textParams }, ev.text || '')
    : (inferredKey ? i18nT(loc, `midEvent_${inferredKey}_text`) : (ev.text || ''));
  const text = ev.glossaryProofClean
    ? `${i18nT(loc, 'review_defect_glossary_pass_prefix')}\n${baseText}`
    : baseText;
  return {
    ...clone(ev),
    ...(vectorLabel ? { vectorLabel } : {}),
    title: ev.titleKey
      ? resolveMsg(loc, { key: ev.titleKey, params: ev.titleParams }, ev.title || '')
      : (inferredKey ? i18nT(loc, `midEvent_${inferredKey}_title`) : (ev.title || '')),
    text,
    bark: ev.barkKey
      ? resolveMsg(loc, { key: ev.barkKey, params: ev.barkParams }, ev.bark || '')
      : (inferredKey ? i18nT(loc, `midEvent_${inferredKey}_bark`) : (ev.bark || '')),
  };
}

const SHIP_WEEK_STACK_BLOCK_STORY_KEYS = {
  'sc_pay-checkout-setup_b1': 'stackStory_pay-checkout-setup_b1',
  'sc_wh-storm-triage_b2': 'stackStory_wh-storm-triage_b2',
  'sc_wh-flaky-bug_b2': 'stackStory_wh-flaky-bug_b2',
  projectLog: 'stackStory_projectLog',
  'sc_cart-oneclick-ui_b1': 'stackStory_cart-oneclick-ui_b1',
  'sc_cart-oneclick-ui_b2': 'stackStory_cart-oneclick-ui_b2',
  'sc_cart-oneclick-ui_b3': 'stackStory_cart-oneclick-ui_b3',
  'sc_lena-pitch-offrepo_b1': 'stackStory_lena-pitch-offrepo_b1',
  'sc_lena-pitch-offrepo_b2': 'stackStory_lena-pitch-offrepo_b2',
  'sc_lena-pitch-offrepo_b3': 'stackStory_lena-pitch-offrepo_b3',
  'sc_auth-middleware-debt_b1': 'stackStory_auth-middleware-debt_b1',
  'sc_auth-middleware-debt_b2': 'stackStory_auth-middleware-debt_b2',
  'sc_db-zero-downtime-map_b1': 'stackStory_db-zero-downtime-map_b1',
  'sc_db-zero-downtime-map_b2': 'stackStory_db-zero-downtime-map_b2',
  'sc_ana-oauth-wall_b1': 'stackStory_ana-oauth-wall_b1',
  'sc_ana-oauth-wall_b2': 'stackStory_ana-oauth-wall_b2',
  'sc_pay-nightshift-pack_b2': 'stackStory_pay-nightshift-pack_b2',
  'sc_pay-nightshift-pack_b3': 'stackStory_pay-nightshift-pack_b3',
  projectArchive: 'stackStory_projectArchive',
  'sc_pay-friday-boss_b1': 'stackStory_pay-friday-boss_b1',
  'sc_pay-friday-boss_b2': 'stackStory_pay-friday-boss_b2',
  'sc_pay-friday-boss_b3': 'stackStory_pay-friday-boss_b3',
};

const SHIP_WEEK_BRIEF_STORY_BY_SCENARIO = {
  'pay-checkout-setup': 'stackStory_pay-checkout-setup_b1',
  'wh-storm-triage': 'stackStory_wh-storm-triage_b2',
  'wh-flaky-bug': 'stackStory_wh-flaky-bug_b2',
  'cart-oneclick-ui': 'stackStory_cart-oneclick-ui_b3',
  'lena-pitch-offrepo': 'stackStory_lena-pitch-offrepo_b3',
  'auth-middleware-debt': 'stackStory_auth-middleware-debt_b2',
  'db-zero-downtime-map': 'stackStory_db-zero-downtime-map_b2',
  'ana-oauth-wall': 'stackStory_ana-oauth-wall_b2',
  'pay-nightshift-pack': 'stackStory_pay-nightshift-pack_b3',
  'pay-friday-boss': 'stackStory_pay-friday-boss_b3',
};

export function resolveStackBlockStory(blk, loc, scenarioId = null, policy = null) {
  if (!blk || !policy || !policy.projectHistory) return '';
  if (blk.compacted || blk.kind === 'tornado') return '';
  const msgKey = blk.msgKey || resolveLegacyStackBlockMsgKey(blk, scenarioId);
  let storyKey = msgKey ? SHIP_WEEK_STACK_BLOCK_STORY_KEYS[msgKey] : null;
  if (!storyKey && (msgKey === 'projectBriefLabel' || msgKey === 'pitchRestore') && scenarioId) {
    storyKey = SHIP_WEEK_BRIEF_STORY_BY_SCENARIO[scenarioId] || null;
  }
  if (!storyKey || typeof getLocaleEntry(loc, storyKey) !== 'string') return '';
  return i18nT(loc, storyKey);
}

function resolveStackBlockLabel(blk, loc, scenarioId = null) {
  if (!blk) return '';
  if (blk.msgKey) {
    return resolveMsg(loc, { key: blk.msgKey, params: blk.msgParams }, blk.label || '');
  }
  const inferred = resolveLegacyStackBlockMsgKey(blk, scenarioId);
  if (inferred && typeof getLocaleEntry(loc, inferred) === 'string') {
    return i18nT(loc, inferred);
  }
  return typeof blk.label === 'string' ? blk.label : '';
}

function resolveTrailEffect(tr, loc) {
  if (!tr) return null;
  if (tr.msgKey) {
    return {
      ...tr,
      label: resolveMsg(loc, { key: tr.msgKey, params: tr.msgParams }, tr.label || ''),
    };
  }
  return { ...tr, label: typeof tr.label === 'string' ? tr.label : '' };
}

function hasChip(S, id) {
  return Boolean(S.shelf && Array.isArray(S.shelf.retroChips) && S.shelf.retroChips.includes(id));
}

function getCollectedRetroChipSet(S) {
  const sh = S && S.shelf;
  const set = new Set();
  if (sh && Array.isArray(sh.retroChips)) {
    for (const id of sh.retroChips) set.add(id);
  }
  if (sh && Array.isArray(sh.collectedRetroChips)) {
    for (const id of sh.collectedRetroChips) set.add(id);
  }
  return set;
}

function getSynergyPerStageUses(S, def) {
  if (!def) return null;
  if (isCampaignRetroMode(S)) {
    if (def.id === 'double_review') return null;
    if (def.id === 'spec_fanout' || def.id === 'tdd_seams' || def.id === 'smart_compact' || def.id === 'fresh_glossary') return 1;
  }
  return def.perStageUses ?? null;
}

function getSynergyUsesLeft(S, id) {
  const def = RETRO_UPGRADES.find((u) => u.id === id);
  if (!def || !hasChip(S, id)) return 0;
  const maxUses = getSynergyPerStageUses(S, def);
  if (maxUses == null) return null; // unlimited passive
  const used = (S.synergyState && S.synergyState.usesThisStage && S.synergyState.usesThisStage[id]) || 0;
  return Math.max(0, maxUses - used);
}

function consumeSynergyUse(S, id) {
  if (!hasChip(S, id)) return false;
  const def = RETRO_UPGRADES.find((u) => u.id === id);
  if (!def) return false;
  if (!S.synergyState) S.synergyState = { usesThisStage: {}, triggeredThisStep: [], triggeredThisStage: [] };
  if (!Array.isArray(S.synergyState.triggeredThisStage)) S.synergyState.triggeredThisStage = [];
  const maxUses = getSynergyPerStageUses(S, def);
  if (maxUses != null) {
    const left = getSynergyUsesLeft(S, id);
    if (left <= 0) return false;
    S.synergyState.usesThisStage[id] = (S.synergyState.usesThisStage[id] || 0) + 1;
  }
  if (!S.synergyState.triggeredThisStep.includes(id)) {
    S.synergyState.triggeredThisStep.push(id);
  }
  if (!S.synergyState.triggeredThisStage.includes(id)) {
    S.synergyState.triggeredThisStage.push(id);
  }
  return true;
}

function markSynergyTriggered(S, id) {
  if (!hasChip(S, id)) return false;
  if (!S.synergyState) S.synergyState = { usesThisStage: {}, triggeredThisStep: [], triggeredThisStage: [] };
  if (!Array.isArray(S.synergyState.triggeredThisStage)) S.synergyState.triggeredThisStage = [];
  if (!S.synergyState.triggeredThisStep.includes(id)) {
    S.synergyState.triggeredThisStep.push(id);
  }
  if (!S.synergyState.triggeredThisStage.includes(id)) {
    S.synergyState.triggeredThisStage.push(id);
  }
  return true;
}

export function knownSkills(levelNum, S) {
  const known = new Set();
  for (let n = 1; n <= levelNum; n++) {
    (INTRODUCES[n] || []).forEach((id) => known.add(id));
  }
  if (levelNum >= 4 && S?.project) known.add('implement-spec');
  return known;
}

function deterministicFloat(seed, a, b, c = 0) {
  let h = ((seed >>> 0) ^ Math.imul((a + 1) >>> 0, 2654435761)) >>> 0;
  h = (h ^ Math.imul((b + 17) >>> 0, 2246822519)) >>> 0;
  h = (h ^ Math.imul((c + 31) >>> 0, 3266489917)) >>> 0;
  h = (h + 0x6d2b79f5) >>> 0;
  let t = Math.imul(h ^ (h >>> 15), h | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffleDeterministic(list, seed, salt) {
  const arr = list.slice();
  let h = ((seed >>> 0) ^ Math.imul((salt + 1) >>> 0, 2654435761)) >>> 0;
  const next = () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), h | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// --- Context Zone, Stack & Shelf helpers ---

export function getMaxRetroSlots(S) {
  if (isCampaignRetroMode(S)) return CAMPAIGN_RETRO_GUARDRAIL_IDS.length;
  return (S && S.persona && S.persona.retroSlots) || 4;
}

export function getEffectiveSmartMax(S) {
  let maxK = (S && S.mission && S.mission.smartZoneOverride) || ZONE_THRESHOLDS.SMART_MAX;
  if (S && hasChip(S, 'async_senior')) maxK = Math.max(45, maxK - 15);
  return maxK;
}

export function getHandoffCapK(S) {
  return getModePolicy(S).focusedTable ? 32 : 42;
}

export function isTwoStepDiagnoseActive(S) {
  return Boolean(getModePolicy(S).twoStepDiagnose && S && S.mission && S.mission.twoStepDiagnose);
}

function coveredReport(S) {
  return Boolean(isAnalytics(S) && S.project?.billing?.accessId
    && S.project.billing.accessId === S.project.access?.id);
}

export function getActiveDebtCount(S) {
  if (coveredReport(S) || (S?.mission?.release && S.project.access)) return 0;
  const m = S && S.mission;
  const isV2 = getModePolicy(S).focusedTable;
  const stageMud = (m && m.mudDebt && !m.archRefactored && !(isV2 && m.archPlanned)) ? 1 : 0;
  const trailDebt = (S && S.trail && S.trail.unresolvedDebt > 0 && !(S.shelf && S.shelf.archDebtCleared))
    ? Number(S.trail.unresolvedDebt)
    : 0;
  return stageMud + trailDebt;
}

export function getDebtTaxK(S) {
  if (S?.mission?.billing || (S?.mission?.release && S.project.access)) return 0;
  if (S?.mission?.auth && !S.mission.archRefactored) return 8;
  const count = getActiveDebtCount(S);
  if (count <= 0) return 0;
  if (getModePolicy(S).focusedTable) return 8;
  const base = count >= 2 ? 10 : 6;
  return hasChip(S, 'deep_modules') ? Math.round(base * 0.5) : base;
}

export function getRetroSalvageHealPct(S) {
  const mult = (S && S.mission && Number.isFinite(S.mission.healMult)) ? S.mission.healMult : 1;
  return Math.round(15 * mult);
}

export function applyHeal(S, rawAmount) {
  if (!S || rawAmount <= 0 || !getModePolicy(S).hasRepoHealth) return 0;
  const mult = (S.mission && Number.isFinite(S.mission.healMult)) ? S.mission.healMult : 1;
  const delta = Math.round(rawAmount * mult);
  if (delta <= 0) return 0;
  const before = S.repoHealth;
  S.repoHealth = clamp(S.repoHealth + delta, 0, S.maxRepoHealth);
  return S.repoHealth - before;
}

function applyRepoDamage(S, rawAmount) {
  if (!S || !getModePolicy(S).hasRepoHealth) return 0;
  const dmg = Math.max(0, Math.round(Number(rawAmount) || 0));
  if (dmg <= 0) return 0;
  const before = S.repoHealth;
  S.repoHealth = clamp(S.repoHealth - dmg, 0, S.maxRepoHealth);
  return before - S.repoHealth;
}

function canUseFreeAction(S) {
  const m = S && S.mission;
  if (!m) return true;
  const cap = Number.isFinite(m.freeActionsCap) ? m.freeActionsCap : Infinity;
  return (m.freeActionsUsed || 0) < cap;
}

function getContextZoneCore(contextK, smartMax = ZONE_THRESHOLDS.SMART_MAX) {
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

export function getContextZone(contextK, smartMax = ZONE_THRESHOLDS.SMART_MAX, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const base = getContextZoneCore(contextK, smartMax);
  return {
    ...base,
    label: i18nT(loc, base.id === 'smart' ? 'zoneSmart' : base.id === 'risk' ? 'zoneRisk' : 'zoneDumb'),
    shortLabel: i18nT(loc, base.id === 'smart' ? 'zoneShortSmart' : base.id === 'risk' ? 'zoneShortRisk' : 'zoneShortDumb'),
  };
}

function syncMirrors(S, { trackSmartExceed = true, trackContextStats = true } = {}) {
  S.contextK = (S.stack || []).reduce((sum, b) => sum + b.tokensK, 0);
  S.tokens = S.contextK;
  S.smartZoneLimit = getEffectiveSmartMax(S);
  S.zone = getContextZoneCore(S.contextK, S.smartZoneLimit);
  const nowAboveSmart = S.contextK > S.smartZoneLimit;
  if (trackContextStats && !S.rolledBack) {
    if (S.contextK > (S.peakTokens || 0)) {
      S.peakTokens = S.contextK;
      S.peakContextStage = S.mission ? Number(S.mission.num || 1) : null;
    }
    if (S.mission && S.contextK > (S.mission.stagePeakTokens || 0)) {
      S.mission.stagePeakTokens = S.contextK;
    }
    if (S.trail && nowAboveSmart && !S._wasAboveSmart) {
      S.trail.riskZoneEntries = (Number(S.trail.riskZoneEntries) || 0) + 1;
    }
  }
  S._wasAboveSmart = nowAboveSmart;

  if (!getModePolicy(S).hasRepoHealth) {
    S.repoHealth = 100;
    S.maxRepoHealth = 100;
    S.stability = 100;
    S.maxStability = 100;
  } else {
    S.repoHealth = clamp(Math.round(S.repoHealth), 0, S.maxRepoHealth);
    S.stability = S.repoHealth;
    S.maxStability = S.maxRepoHealth;
  }

  S.hoursLeft = Math.max(0, Math.round(S.hoursLeft));
  S.turnsLeft = S.hoursLeft;
  S.turnLimit = S.hoursLimit;

  S.repo = {
    configured: Boolean(S.shelf.docsAgents),
    glossary: Boolean(S.shelf.glossary),
    adrCount: S.shelf.adrCount || 0,
    retroChips: (S.shelf.retroChips || []).slice(),
  };

  if (S.mission) {
    S.mission.archCleaned = Boolean(S.mission.archRefactored);
    S.mission.redLoopBuilt = Boolean(S.mission.bugFixed);
    if (trackSmartExceed && S.contextK > S.smartZoneLimit) S.mission.stageExceededSmart = true;
    const policy = getModePolicy(S);
    const isReplay = (Number(S.campaignRunCount) || 0) > 0;
    S.showSymptomBadges = !(S.run && S.run.active)
      && !(S.daily && S.daily.active)
      && S.mission.act === 1
      && !(policy.steppedAct2Badges && isReplay)
      && !(S.settings && S.settings.hideBadgesFromAct1);
  }

  const shiftId = computeShiftId(S);
  S.shiftMeta = { id: shiftId };
  S.shift = shiftId;

  if (S.zone.id === 'dumb') S.botEmotion = 'tornado';
  else if (
    S.zone.id === 'risk'
    || (S.mission && (
      (S.mission.jargonFog && !S.mission.jargonCleared)
      || (S.mission.bugActive && !S.mission.bugFixed)
      || Boolean(S.mission.pendingReviewChoice)
      || Boolean(S.mission.pendingGlossaryChoice)
      || Boolean(S.mission.pendingWayfinderChoice)
    ))
  ) {
    S.botEmotion = 'strained';
  } else if (S.shift === 'night') {
    S.botEmotion = 'focus';
  } else {
    S.botEmotion = 'smart';
  }
}

function pushStackBlock(S, { kind, label, msgKey, msgParams, tokensK, noise = false, jargon = false, ephemeral = true, compacted = false }) {
  const k = Math.max(0, Math.round(tokensK));
  if (k <= 0) return;
  S._blockSeq = (S._blockSeq || 0) + 1;
  const blk = {
    id: `blk-${S.stage + 1}-${S._blockSeq}`,
    kind,
    tokensK: k,
    noise: Boolean(noise),
    jargon: Boolean(jargon),
    ephemeral: Boolean(ephemeral),
    compacted: Boolean(compacted),
    clarified: false,
  };
  if (msgKey) {
    blk.msgKey = msgKey;
    if (msgParams && Object.keys(msgParams).length > 0) blk.msgParams = msgParams;
  } else if (typeof label === 'string') {
    blk.label = label;
  }
  S.stack.push(blk);
  syncMirrors(S);
}

function trimStackToCap(S, cap) {
  let total = S.stack.reduce((sum, b) => sum + b.tokensK, 0);
  if (total <= cap) return;
  let excess = total - cap;
  for (let i = 0; i < S.stack.length && excess > 0; i++) {
    const b = S.stack[i];
    if (b.tokensK > 4) {
      const cut = Math.min(b.tokensK - 4, excess);
      b.tokensK -= cut;
      excess -= cut;
    }
  }
  syncMirrors(S);
}

function computeShiftId(S) {
  const m = S && S.mission;
  if (!m || (S.run && S.run.active && S.run.phase !== 'stage')) {
    return 'day';
  }
  if (m.pendingGlossaryChoice || m.pendingWayfinderChoice) {
    return 'day';
  }
  const nightReady = m.retroWindow
    || Boolean(m.pendingReviewChoice)
    || (m.multiTicket && m.ticketsDone && (!m.humanWall || m.wizardDone))
    || (!m.multiTicket && !hasBlockingOpenWork(S) && !m.bugOnly);
  return nightReady ? 'night' : 'day';
}

export function computeShift(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const id = computeShiftId(S);
  return {
    id,
    label: i18nT(loc, id === 'night' ? 'shiftNight' : 'shiftDay'),
    subtitle: i18nT(loc, id === 'night' ? 'shiftNightSub' : 'shiftDaySub'),
  };
}

export const SHELF_PREVIEW_ARTIFACTS = [
  'docs_agents',
  'glossary',
  'spec',
  'tickets',
  'prototype_branch',
  'research_doc',
  'arch_candidate',
  'arch_clean',
  'wayfinder_map',
  'wizard_sh',
  'questionnaire_doc',
];

export const CURATED_SHELF_PREVIEW_OVERRIDES = {
  'pay-checkout-setup': ['docs_agents', 'glossary', 'spec', 'tickets'],
  'wh-storm-triage': ['docs_agents', 'glossary', 'tickets'],
  'wh-flaky-bug': ['glossary', 'spec'],
  'cart-oneclick-ui': ['glossary', 'prototype_branch', 'spec', 'tickets'],
  'lena-pitch-offrepo': ['research_doc'],
  'auth-middleware-debt': ['arch_candidate', 'arch_clean', 'glossary'],
  'db-zero-downtime-map': ['wayfinder_map', 'glossary', 'spec', 'tickets'],
  'ana-oauth-wall': ['questionnaire_doc', 'wizard_sh', 'glossary'],
  'pay-nightshift-pack': ['glossary', 'spec', 'tickets'],
  'pay-friday-boss': ['wayfinder_map', 'research_doc', 'prototype_branch', 'questionnaire_doc', 'wizard_sh', 'spec', 'tickets'],
};

export const DOMAIN_CONFLICT_KINDS = [
  'missing_glossary',
  'no_spec',
  'dirty_tickets',
  'review_standards',
  'review_spec',
];

function domainConflictParam(S, kind) {
  return { key: `conflict_dom_${resolveShelfDomain(S)}_${kind}` };
}

function resolveShelfDomain(S) {
  const m = S.mission || {};
  if (m.domain && DOMAINS[m.domain]) return m.domain;
  const sc = m.scenarioId ? SCENARIO_BY_ID.get(m.scenarioId) : null;
  if (sc && sc.domain && DOMAINS[sc.domain]) return sc.domain;
  return 'payments';
}

function buildShelfItemMeta(S, loc, itemId, extra = {}) {
  const sh = S.shelf || {};
  const m = S.mission || {};
  const scId = m.scenarioId || '';
  const domId = resolveShelfDomain(S);

  if (itemId.startsWith('chip-')) {
    const chipId = itemId.slice(5);
    const stageNum = Number((m && m.num) || (S.stage + 1) || 1);
    const originStage = extra.originStage || getChipOriginStage(S, chipId);
    const triggeredThisStage = Boolean(extra.triggeredThisStage);
    const roleKey = `shelf_role_guardrail_${chipId}`;
    const roleBase = typeof getLocaleEntry(loc, roleKey) === 'string' ? i18nT(loc, roleKey) : '';
    const originText = originStage
      ? i18nT(loc, 'shelf_guardrail_origin_stage', { stage: originStage })
      : i18nT(loc, 'shelf_guardrail_origin_repo');
    const trigNote = triggeredThisStage ? ` · ${i18nT(loc, 'shelf_guardrail_triggered_stage')}` : '';
    const role = `${originText} · ${roleBase}${trigNote}`;
    let prevKey = `shelf_prev_guardrail_${chipId}`;
    if (chipId==='spec_fanout' && S.project && stageNum>=9) prevKey='contractGuard';
    else if (chipId === 'spec_fanout' && stageNum < 9) {
      prevKey = 'shelf_prev_guardrail_spec_fanout_pre9';
    } else if (chipId === 'fresh_glossary' && stageNum < 5) {
      prevKey = 'shelf_prev_guardrail_fresh_glossary_pre5';
    }
    const preview = typeof getLocaleEntry(loc, prevKey) === 'string' ? i18nT(loc, prevKey) : '';
    return { role, preview };
  }

  if (itemId.startsWith('bomb-')) {
    const bombId = itemId.slice(5);
    const cmdKey = `denisHack_${bombId}_cmd`;
    const descKey = `denisHack_${bombId}_bombDesc`;
    const cmd = typeof getLocaleEntry(loc, cmdKey) === 'string' ? i18nT(loc, cmdKey) : bombId;
    const desc = typeof getLocaleEntry(loc, descKey) === 'string' ? i18nT(loc, descKey) : '';
    return {
      role: i18nT(loc, 'shelf_role_bomb'),
      preview: i18nT(loc, 'shelf_prev_bomb_template', { cmd, desc }),
    };
  }

  const artKey = itemId.replace(/-/g, '_');
  const roleKey = `shelf_role_${artKey}`;
  const role = typeof getLocaleEntry(loc, roleKey) === 'string' ? i18nT(loc, roleKey) : '';
  if (S.project && scId === 'wh-flaky-bug' && artKey === 'glossary') {
    const glossary = S.project.materials.findLast(x=>x.name==='GLOSSARY.md');
    if (glossary) return {role,preview:'# GLOSSARY.md\n'+i18nT(loc,glossary.detailKey).split(/(?<=\.) /).join('\n')};
  }
  if (S.project && scId === 'wh-storm-triage' && artKey === 'tickets') {
    const lines = ['HOOKS-201 · '+i18nT(loc,'inboxQueue')];
    lines.push(m.triaged ? 'HOOKS-202 · '+i18nT(loc,'inboxRetry') : i18nT(loc,'inboxExamples'));
    return {role,preview:lines.flatMap(line=>line.split(/(?<=\.) /)).join('\n')};
  }
  if (S.project && scId === 'pay-checkout-setup') {
    const keys = {docs_agents:['projectSetup'], glossary:['projectTerms','projectCheckout'], spec:['projectSpec']}[artKey];
    if (artKey === 'tickets') return {role,preview:'# TICKETS · SPEC.md\nPAY-101 · '+i18nT(loc,'paySuccess')+'\nPAY-102 · '+i18nT(loc,'payDecline')+'\nPAY-101 → PAY-102'};
    if (keys) return {role, preview:'# '+itemId+'\n'+keys.flatMap(key => i18nT(loc,key).split(/(?<=\.) /)).join('\n')};
  }

  const params = {
    adr: sh.adrCount || 0,
    done: sh.ticketsDoneCount || 0,
    total: sh.ticketsTotal || 0,
  };

  if (itemId === 'wayfinder-map' && extra.wayfinder) {
    const wf = extra.wayfinder;
    const destLabel = wf.destination === 'inplace' ? i18nT(loc, 'wayfinderDestInplace') : i18nT(loc, 'wayfinderDestSpec');
    const scKey = scId ? `shelf_prev_sc_${scId}_wayfinder_map` : null;
    const domKey = `shelf_prev_dom_${domId}_wayfinder_map`;
    const baseText = (scKey && typeof getLocaleEntry(loc, scKey) === 'string')
      ? i18nT(loc, scKey, params)
      : i18nT(loc, domKey, params);
    const baseLines = baseText.split('\n').filter((l) => l.trim().length > 0);
    const header = baseLines[0] || '# wayfinder:map';
    const autoTag = i18nT(loc, 'wf_auto_tag');
    const decisions = extra.localizedDecisions || [];
    const decList = decisions.length > 0
      ? decisions.map((d) => `${d.outcome || d.title}${d.autoResolved ? ` (${autoTag})` : ''}`).join('; ')
      : '—';
    const decLine = i18nT(loc, 'wf_preview_decisions', { list: decList });
    const ticketLines = (extra.localizedTickets || []).slice(0, 4).map((tk) => {
      const typeLabel = tk.typeLabel || (tk.type ? localizeWayfinderBranchType(tk.type, loc) : '');
      const typeTag = typeLabel ? `[${typeLabel}] ` : '';
      const mark = tk.resolved ? 'x' : ' ';
      const autoNote = tk.status === 'auto_resolved' ? ` (${autoTag})` : '';
      return `- [${mark}] ${typeTag}${tk.title}${autoNote}`;
    });
    const activeFog = (extra.localizedFog || []).filter((f) => f.status === 'fog');
    const fogList = activeFog.length > 0
      ? activeFog.map((f) => f.title).join('; ')
      : i18nT(loc, 'wf_fog_cleared_short');
    const fogLine = i18nT(loc, 'wf_preview_fog', { list: fogList });
    const oosList = extra.localizedOutOfScope || [];
    const oosText = oosList.length > 0
      ? oosList.map((o) => (o.hoursSaved > 0 ? `${o.title} (+${formatUnit(loc, 'hour', o.hoursSaved)})` : o.title)).join('; ')
      : '—';
    const oosLine = i18nT(loc, 'wf_preview_oos', { list: oosText });
    const destLine = i18nT(loc, 'wf_preview_destination', { dest: destLabel });
    const merged = [header, destLine, decLine, ...ticketLines, fogLine, oosLine];
    return { role, preview: merged.slice(0, 8).join('\n') };
  }

  const scKey = scId ? `shelf_prev_sc_${scId}_${artKey}` : null;
  const domKey = `shelf_prev_dom_${domId}_${artKey}`;
  let preview = (scKey && typeof getLocaleEntry(loc, scKey) === 'string')
    ? i18nT(loc, scKey, params)
    : (typeof getLocaleEntry(loc, domKey) === 'string' ? i18nT(loc, domKey, params) : '');

  if (S.mission.graph && itemId==='tickets') {
    const graph = S.mission.graph;
    return {role,preview:graph.nodes.map(node=>{
      const done = graph.jobs.some(job=>job.ticket===node.id);
      return (done?'✓ ':'○ ')+node.id+' · '+i18nT(loc,node.label)+(node.needs.length?' ← '+node.needs.join(' + '):'');
    }).join('\n')};
  }
  if (isReceipt(S) && S.mission.receipt && ['glossary','spec'].includes(itemId)) {
    return {role,preview:i18nT(loc,S.mission.receipt.key)};
  }
  if (m.release) {
    const r=m.release;
    const key={'research-doc':'relFacts','questionnaire-doc':r.pending?'relWaiting':r.latest,
      'prototype-branch':'relConfirm','wizard-sh':'relGrant',spec:'relSpec'}[itemId];
    if (key) return {role,preview:i18nT(loc,key)};
  }
  if (S.mission.auth && itemId === 'research-doc') return {role,preview:i18nT(loc,'authFacts')};
  if (S.mission.auth && itemId === 'glossary') {
    return {role,preview:S.mission.auth.adr ? ['authTerms','authADR'].map(k => i18nT(loc,k)).join('\n') :
      i18nT(loc,S.project.materials.findLast(x => x.name === 'GLOSSARY.md')?.detailKey || 'projectTerms')};
  }
  if (isAnalytics(S) && itemId === 'glossary') {
    return {role,preview:i18nT(loc,S.mission.definition ? 'churnFormula' : 'churnNeed')};
  }
  if (isAnalytics(S) && itemId === 'questionnaire-doc') {
    return {role,preview:[i18nT(loc,'surveyDraft'),i18nT(loc,S.mission.questionnaireDone ? 'surveyAnswer' : 'surveyWaiting')].join('\n')};
  }
  if (isCart(S) && S.mission.cart?.rule && ['glossary','spec'].includes(itemId)) {
    const cart = S.mission.cart;
    const spec = S.project.materials.find(item => item.id === cart.spec);
    const lines = [cart.rule,'couponInvalidRule'];
    if (itemId === 'spec' && spec) lines.push(spec.detailKey);
    return {role,preview:[...new Set(lines)].map(key => i18nT(loc,key)).join('\n')};
  }
  if (isCart(S) && itemId === 'prototype-branch' && S.mission.cart) {
    preview = ['couponSandbox', S.project.materials.find(x => x.id === S.mission.cart.trial)?.detailKey || 'couponObserved', 'couponDecision']
      .map(key => i18nT(loc,key)).join('\n');
  }
  if (itemId === 'tickets' && preview && params.total) {
    const [header, ...rows] = preview.split('\n');
    const tasks = rows.filter(row => row.startsWith('- [ ]')).slice(0, params.total)
      .map((row, i) => i < params.done ? row.replace('[ ]', '[x]') : row);
    preview = [header, ...tasks, i18nT(loc, manualBuild(S) ? 'manualSerialRule' : 'ticketsSerialRule')].join('\n');
  }

  if (
    itemId === 'glossary'
    && S.mission
    && S.mission.glossaryChoiceId === 'cart_coupon_replace'
    && (sh.glossaryWording === 'precise' || sh.glossaryWording === 'vague')
  ) {
    const chosenLine = i18nT(loc, sh.glossaryWording === 'precise' ? 'glossary_choice_cart_precise_line' : 'glossary_choice_cart_vague_line');
    const lines = preview.split('\n').filter((l) => l.trim().length > 0);
    const trimmed = lines.slice(0, 7);
    trimmed.push(i18nT(loc, 'glossaryEntry', { rule: chosenLine }));
    preview = trimmed.join('\n');
  }

  return { role, preview };
}

const WF_BRANCH_TYPE_KEYS = {
  research: 'wf_type_research',
  grilling: 'wf_type_grilling',
  prototype: 'wf_type_prototype',
  task: 'wf_type_task',
};

function localizeWayfinderBranchType(type, loc) {
  const key = WF_BRANCH_TYPE_KEYS[type] || WF_BRANCH_TYPE_KEYS.task;
  return i18nT(loc, key);
}

// The incoming ticket is separate from any generated implementation graph.
function hasAccessTicket(S) {
  return Boolean(S.mission?.auth?.task);
}

export function getShelfItems(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const sh = S.shelf || {};
  const items = [];
  if (sh.docsAgents) items.push({ id: 'docs-agents', code: 'docs/agents', label: i18nT(loc, 'shelf_docs_agents'), scope: 'repo', status: 'done', ...buildShelfItemMeta(S, loc, 'docs-agents') });
  if (sh.glossary) items.push({ id: 'glossary', code: 'GLOSSARY.md', label: i18nT(loc, 'shelf_glossary', { n: sh.adrCount }), scope: 'repo', status: 'done', ...buildShelfItemMeta(S, loc, 'glossary') });
  if (hasAccessTicket(S)) {
    const m = S.mission;
    const delivered = m.retroWindow || m.prMerged;
    const ticket = S.project?.materials.find(item => item.id === m.auth?.task);
    items.push({
      id:'auth-ticket', code:ticket?.name || 'AUTH-42', scope:'tracker', status:delivered?'done':'active',
      label:i18nT(loc, delivered ? 'authDelivered' : m.archPlanned ? 'authAgreed' : 'authTicketLabel'),
      role:i18nT(loc,'authTicketOwner'),
      preview:i18nT(loc,ticket?.detailKey || 'authCriteria'),
    });
  }
  if (sh.archDebtCleared) {
    const localMud = Boolean(S.mission && S.mission.mudDebt && !S.mission.archRefactored);
    items.push({
      id: 'arch-clean',
      code: 'Deep Module',
      label: i18nT(loc, localMud ? 'shelf_arch_clean_local' : 'shelf_arch_clean'),
      scope: 'repo',
      status: localMud ? 'pending' : 'done',
      ...buildShelfItemMeta(S, loc, 'arch-clean'),
    });
  } else if (sh.archCandidates && sh.archCandidates.length > 0) {
    const lastCand = sh.archCandidates[sh.archCandidates.length - 1];
    items.push({
      id: 'arch-candidate',
      code: 'arch-report.html',
      label: resolveMsg(loc, lastCand, i18nT(loc, 'shelf_arch_candidate_default')),
      scope: 'repo',
      status: 'pending',
      ...buildShelfItemMeta(S, loc, 'arch-candidate'),
    });
  }
  if (sh.researchDoc) items.push({ id: 'research-doc', code: 'research.md', label: i18nT(loc, 'shelf_research_doc'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'research-doc') });
  if (sh.questionnaireDoc) items.push({ id: 'questionnaire-doc', code: 'to-questionnaire.md', label: i18nT(loc, isAnalytics(S) && !S.mission.questionnaireDone ? 'surveySent' : 'shelf_questionnaire_doc'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'questionnaire-doc') });
  if (sh.wayfinderMap) {
    const wf = sh.wayfinderMap;
    const scId = S.mission && S.mission.scenarioId;
    const knownSc = scId ? SCENARIO_BY_ID.get(scId) : null;
    const resolveWfText = (entry, fallbackIdx = -1) => {
      if (entry.titleKey) {
        return resolveMsg(loc, { key: entry.titleKey, params: entry.titleParams }, entry.title || '');
      }
      if (knownSc && fallbackIdx >= 0) {
        const inferredKey = knownSc.wayfinder ? `sc_${knownSc.id}_wf_${fallbackIdx + 1}` : `shelf_wf_default_${fallbackIdx + 1}`;
        if (typeof getLocaleEntry(loc, inferredKey) === 'string') {
          return i18nT(loc, inferredKey);
        }
      }
      return entry.title || '';
    };
    const localizedTickets = Array.isArray(wf.tickets)
      ? wf.tickets.map((tk, idx) => {
        const type = tk.type || 'task';
        return {
          ...tk,
          type,
          typeLabel: localizeWayfinderBranchType(type, loc),
          status: tk.status || (tk.resolved ? 'resolved' : 'open'),
          resolved: Boolean(tk.resolved || tk.status === 'resolved' || tk.status === 'auto_resolved'),
          title: resolveWfText(tk, idx),
        };
      })
      : [];
    const resolveWfOutcome = (entry) => {
      if (entry.outcomeKey && typeof getLocaleEntry(loc, entry.outcomeKey) === 'string') {
        return i18nT(loc, entry.outcomeKey, entry.outcomeParams || {});
      }
      if (entry.titleKey && typeof getLocaleEntry(loc, `${entry.titleKey}_out`) === 'string') {
        return i18nT(loc, `${entry.titleKey}_out`);
      }
      return entry.outcome || resolveWfText(entry);
    };
    const localizedDecisions = Array.isArray(wf.decisionsSoFar)
      ? wf.decisionsSoFar.map((d) => ({
        ...d,
        title: resolveWfText(d),
        outcome: resolveWfOutcome(d),
      }))
      : [];
    const localizedFog = Array.isArray(wf.fogOfWar)
      ? wf.fogOfWar.map((f) => ({
        ...f,
        title: resolveWfText(f),
      }))
      : [];
    const localizedOutOfScope = Array.isArray(wf.outOfScope)
      ? wf.outOfScope.map((o) => ({
        ...o,
        title: resolveWfText(o),
      }))
      : [];
    items.push({
      id: 'wayfinder-map',
      code: 'wayfinder:map',
      label: i18nT(loc, 'shelf_wayfinder_map', { resolved: wf.resolved, total: wf.total }),
      scope: 'stage',
      status: wf.resolved >= wf.total ? 'done' : 'pending',
      tickets: localizedTickets,
      decisionsSoFar: localizedDecisions,
      fogOfWar: localizedFog,
      outOfScope: localizedOutOfScope,
      hoursSavedTotal: Number(wf.hoursSavedTotal || 0),
      destination: wf.destination,
      ...buildShelfItemMeta(S, loc, 'wayfinder-map', {
        wayfinder: wf,
        localizedTickets,
        localizedDecisions,
        localizedFog,
        localizedOutOfScope,
      }),
    });
  }
  if (sh.prototypeBranch) items.push({ id: 'prototype-branch', code: 'prototype/', label: i18nT(loc, 'shelf_prototype_branch'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'prototype-branch') });
  if (sh.spec) items.push({ id: 'spec', code: 'SPEC.md', label: i18nT(loc, 'shelf_spec'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'spec') });
  if (sh.tickets) {
    items.push({
      id: 'tickets',
      code: 'TICKETS',
      label: i18nT(loc, 'shelf_tickets', { done: sh.ticketsDoneCount, total: sh.ticketsTotal }),
      scope: 'stage',
      status: sh.ticketsDoneCount >= sh.ticketsTotal ? 'done' : 'active',
      ...buildShelfItemMeta(S, loc, 'tickets'),
    });
  }
  if (sh.wizardScript) items.push({ id: 'wizard-sh', code: 'wizard.sh', label: i18nT(loc, 'shelf_wizard_sh'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'wizard-sh') });
  for (const bombId of (sh.denisBombs || [])) {
    const h = DENIS_HACKS.find((x) => x.id === bombId);
    if (h) {
      const bombEntry = getLocaleEntry(loc, `denisHack_${bombId}_bombLabel`);
      const cmdEntry = getLocaleEntry(loc, `denisHack_${bombId}_cmd`);
      items.push({
        id: `bomb-${bombId}`,
        code: typeof cmdEntry === 'string' ? cmdEntry : h.cmd,
        label: typeof bombEntry === 'string' ? bombEntry : h.bombLabel,
        scope: 'repo',
        status: 'bomb',
        ...buildShelfItemMeta(S, loc, `bomb-${bombId}`),
      });
    }
  }
  const campaignRetro = isCampaignRetroMode(S);
  const triggeredStepSet = new Set((S.synergyState && S.synergyState.triggeredThisStep) || []);
  const triggeredStageSet = new Set((S.synergyState && S.synergyState.triggeredThisStage) || []);
  for (const chipId of (sh.retroChips || [])) {
    const chip = RETRO_UPGRADES.find((u) => u.id === chipId);
    if (chip) {
      if (campaignRetro && CAMPAIGN_RETRO_FILE_BY_ID[chip.id]) {
        const locChip = localizeRetroChip(chip, loc, S);
        const originStage = getChipOriginStage(S, chip.id);
        const triggeredThisStage = triggeredStageSet.has(chip.id) || triggeredStepSet.has(chip.id);
        items.push({
          id: `chip-${chip.id}`,
          chipId: chip.id,
          code: CAMPAIGN_RETRO_FILE_BY_ID[chip.id],
          label: locChip ? locChip.name : i18nT(loc, `synergy_${chip.id}_name`),
          scope: 'repo',
          status: 'done',
          isGuardrailFile: true,
          originStage,
          triggeredThisStep: triggeredStepSet.has(chip.id),
          triggeredThisStage,
          ...buildShelfItemMeta(S, loc, `chip-${chip.id}`, { chip, originStage, triggeredThisStage }),
        });
      } else {
        items.push({
          id: `chip-${chip.id}`,
          code: '/retro',
          label: i18nT(loc, `synergy_${chip.id}_name`),
          scope: 'repo',
          status: chip.cursed ? 'cursed' : 'done',
        });
      }
    }
  }
  return items;
}

function getCampaignGuardrailEffectKey(chipId, stageNum) {
  if (chipId === 'spec_fanout' && stageNum < 9) return 'campaign_guardrail_spec_fanout_effect_pre9';
  if (chipId === 'fresh_glossary' && stageNum < 5) return 'campaign_guardrail_fresh_glossary_effect_pre5';
  return `campaign_guardrail_${chipId}_effect`;
}

function getCampaignGuardrailToastKey(chipId, stageNum) {
  if (chipId === 'spec_fanout' && stageNum < 9) return 'campaign_guardrail_spec_fanout_toast_pre9';
  return `campaign_guardrail_${chipId}_toast`;
}

// The feedback strip already names the guardrail in its heading. Keep the
// standalone event descriptions intact, including those in saved games.
function retroStripFeedback(S, loc) {
  const { key, params } = S.lastConsequence || {};
  if (key === 'notice_retro_campaign_installed' || key === 'notice_retro_log_campaign_installed') {
    const consequence = resolveMsg(loc, params?.effect);
    return consequence ? { consequence, bark: null } : null;
  }
  if (key === 'notice_retro_installed' || key === 'notice_retro_replaced'
    || key === 'notice_retro_log_installed' || key === 'notice_retro_log_replaced') {
    const id = params?.name?.chipId;
    if (!id) return null;
    return {
      consequence: `${i18nT(loc, `synergy_${id}_effect`)}.`,
      bark: params.replaced
        ? resolveBark(loc, barkDesc('matt', 'approve', 'retroReplacement', { replaced: params.replaced }))
        : null,
    };
  }
  return null;
}

function localizeRetroChip(def, loc, S = null) {
  if (!def) return null;
  if (S && isCampaignRetroMode(S) && CAMPAIGN_RETRO_FILE_BY_ID[def.id]) {
    const stageNum = Number((S.mission && S.mission.num) || (S.stage + 1) || 1);
    const effectKey = S.project && def.id==='spec_fanout' && stageNum>=9
      ? 'contractGuard' : getCampaignGuardrailEffectKey(def.id, stageNum);
    return {
      ...def,
      envFile: CAMPAIGN_RETRO_FILE_BY_ID[def.id],
      rarity: null,
      cursed: false,
      perStageUses: getSynergyPerStageUses(S, def),
      name: i18nT(loc, `campaign_guardrail_${def.id}_name`),
      effect: i18nT(loc, effectKey),
      principle: S.project && S.mission.scenarioId === 'wh-flaky-bug'
        ? i18nT(loc,def.id === 'tdd_seams' ? 'raceCi' : 'raceReview')
        : i18nT(loc, `campaign_guardrail_${def.id}_principle`),
      bark: def.bark
        ? {
          speaker: def.bark.speaker,
          emotion: def.bark.emotion,
          text: i18nT(loc, `campaign_guardrail_${def.id}_bark`),
        }
        : null,
    };
  }
  return {
    ...def,
    name: i18nT(loc, `synergy_${def.id}_name`),
    effect: i18nT(loc, `synergy_${def.id}_effect`),
    bark: def.bark
      ? {
        speaker: def.bark.speaker,
        emotion: def.bark.emotion,
        text: i18nT(loc, `synergy_${def.id}_bark`),
      }
      : null,
  };
}

function localizeDilemma(def, loc) {
  if (!def) return null;
  return {
    ...def,
    title: i18nT(loc, `dilemma_${def.id}_title`),
    summary: i18nT(loc, `dilemma_${def.id}_summary`),
  };
}

function stripPersonaForState(p) {
  if (!p) return null;
  return {
    id: p.id,
    speaker: p.speaker,
    emotion: p.emotion,
    unlockedByDefault: Boolean(p.unlockedByDefault),
    ...(p.unlockTrophy ? { unlockTrophy: p.unlockTrophy } : {}),
    retroSlots: p.retroSlots,
    retroOptions: p.retroOptions,
    hoursDelta: p.hoursDelta,
    startHealth: p.startHealth,
    startGlossary: Boolean(p.startGlossary),
    startDebt: Boolean(p.startDebt),
    startChips: Array.isArray(p.startChips) ? p.startChips.slice() : [],
    curseMult: p.curseMult,
    ...(p.standardsRiskPenalty ? { standardsRiskPenalty: p.standardsRiskPenalty } : {}),
    ...(p.fastGrill ? { fastGrill: true } : {}),
    ...(p.noDenisHacks ? { noDenisHacks: true } : {}),
    ...(p.startScopeBloatedK ? { startScopeBloatedK: p.startScopeBloatedK } : {}),
  };
}

function localizePersona(p, loc) {
  const base = p || PERSONAS[0];
  const id = base.id || 'default';
  const entry = (field, fallback) => {
    const val = getLocaleEntry(loc, `persona_${id}_${field}`);
    return typeof val === 'string' ? val : (fallback || '');
  };
  return {
    ...base,
    name: entry('name', base.name),
    role: entry('role', base.role),
    unlockHint: entry('unlockHint', base.unlockHint),
    bonus: entry('bonus', base.bonus),
    tradeoff: entry('tradeoff', base.tradeoff),
  };
}

function stripCapriceForState(cap) {
  if (!cap) return null;
  return {
    id: cap.id,
    bonusScore: cap.bonusScore,
  };
}

function pickLenaCaprice(seed, stageSalt, missionNum, { excludeIds = [] } = {}) {
  const pool = excludeIds.length
    ? LENA_CAPRICES.filter((c) => !excludeIds.includes(c.id))
    : LENA_CAPRICES;
  const list = pool.length ? pool : LENA_CAPRICES;
  const capIdx = Math.floor(deterministicFloat(seed, stageSalt, missionNum || 1, 59) * list.length);
  return stripCapriceForState(list[capIdx] || list[0]);
}

function getEligibleCampaignRetroUpgrades(S) {
  const collected = getCollectedRetroChipSet(S);
  const m = S && S.mission;
  const stageNum = (m && Number(m.num)) || (S && S.stage ? S.stage + 1 : 1);
  return CAMPAIGN_RETRO_GUARDRAIL_IDS
    .filter((id) => {
      if (collected.has(id)) return false;
      // R16: do not offer smart_compact before /compact is introduced at Stage 6 (unless already compacted)
      if (id === 'smart_compact' && stageNum < 6 && !(m && m.stageCompacted)) return false;
      return true;
    })
    .map((id) => RETRO_UPGRADES.find((u) => u.id === id))
    .filter(Boolean);
}

export function shouldOpenCampaignRetro(S) {
  if (!S || !S.mission || !isCampaignRetroMode(S)) return false;
  const m = S.mission;
  const stageNum = Number(m.num || (S.stage + 1) || 1);
  if (stageNum === 1) return false;
  if (m.offRepo || stageNum === 5) return false;
  if (stageNum >= 10 || S.stagesCleared + 1 >= S.totalStages) return false;
  const eligible = getEligibleCampaignRetroUpgrades(S);
  if (eligible.length === 0) return false;
  if (stageNum === 3) return true;
  const hadFriction = Boolean(
    m.stageReviewBounced
    || (m.stageMistakes || 0) > 0
    || m.riskyBuild
    || m.noisySpec
    || m.stageCompacted
    || (m.stageTornadoHits || 0) > 0
    || (m.mudDebt && !m.archRefactored),
  );
  return hadFriction;
}

const CAMPAIGN_RETRO_TRIGGER_DEFS = [
  {
    id: 'compact',
    reasonKey: 'retro_reason_compact',
    match: (S, m) => Boolean(m.stageCompacted),
    candidates: () => ['smart_compact'],
  },
  {
    id: 'glossary',
    reasonKey: 'retro_reason_glossary',
    match: (S, m) => Boolean(m.glossaryProofResult === 'mismatch' || m.stageGlossaryMismatch),
    candidates: () => ['fresh_glossary'],
  },
  {
    id: 'tornado',
    reasonKey: 'retro_reason_tornado',
    match: (S, m) => (m.stageTornadoHits || 0) > 0,
    candidates: () => ['tdd_seams'],
  },
  {
    id: 'd4_conflict',
    reasonKey: 'retro_reason_d4_conflict',
    match: (S, m) => Boolean(m.stageReviewBounced && m.stageReviewSource === 'implement-spec'),
    candidates: () => ['spec_fanout', 'double_review'],
  },
  {
    id: 'review_bounce',
    reasonKey: 'retro_reason_review_bounce',
    match: (S, m) => Boolean(m.stageReviewBounced && m.stageReviewSource !== 'implement-spec'),
    candidates: (S, m) => {
      if (m.noisySpec) return ['spec_fanout', 'double_review'];
      if (m.stageReviewVector === 'standards' && (!(S.shelf && S.shelf.glossary) || m.glossaryProofResult === 'mismatch')) {
        return ['fresh_glossary', 'double_review'];
      }
      return ['double_review', 'tdd_seams'];
    },
  },
  {
    id: 'noisy_spec',
    reasonKey: 'retro_reason_noisy_spec',
    match: (S, m) => Boolean(m.noisySpec),
    candidates: () => ['spec_fanout', 'double_review'],
  },
  {
    id: 'mud_debt',
    reasonKey: 'retro_reason_mud_debt',
    match: (S, m) => Boolean(m.mudDebt && !m.archRefactored),
    candidates: () => ['double_review', 'spec_fanout'],
  },
  {
    id: 'risky_build',
    reasonKey: 'retro_reason_risky_build',
    match: (S, m) => Boolean(m.riskyBuild),
    candidates: () => ['double_review', 'tdd_seams'],
  },
  {
    id: 'mistakes',
    reasonKey: 'retro_reason_mistakes',
    match: (S, m) => (m.stageMistakes || 0) > 0,
    candidates: () => ['tdd_seams', 'double_review'],
  },
  {
    id: 'stage3_anchor',
    reasonKey: 'retro_reason_stage3_anchor',
    match: (S, m) => Number(m.num || (S.stage + 1) || 1) === 3,
    candidates: () => ['tdd_seams', 'double_review'],
  },
];

export function classifyCampaignRetroTrigger(S) {
  const m = S && S.mission;
  if (!m) return { primary: null, matched: [] };
  const matched = CAMPAIGN_RETRO_TRIGGER_DEFS.filter((def) => def.match(S, m));
  return { primary: matched[0] || null, matched };
}

function getCampaignRetroCandidates(S) {
  const m = S && S.mission;
  if (!m) return [];
  const out = [];
  const add = (...ids) => {
    for (const id of ids) {
      if (id && CAMPAIGN_RETRO_GUARDRAIL_IDS.includes(id) && !out.includes(id)) out.push(id);
    }
  };
  const { matched } = classifyCampaignRetroTrigger(S);
  for (const def of matched) {
    add(...def.candidates(S, m));
  }
  if ((m.jargonFog || m.hadJargon) && !m.offRepo) add('fresh_glossary');
  if (m.multiTicket) add('spec_fanout', 'double_review');
  add('tdd_seams', 'double_review', 'spec_fanout', 'fresh_glossary', 'smart_compact');
  return out;
}

function getEligibleRetroUpgrades(S) {
  if (isCampaignRetroMode(S)) {
    return getEligibleCampaignRetroUpgrades(S);
  }
  const collected = getCollectedRetroChipSet(S);
  const skippedDebtActive = Boolean(
    S.trail && S.trail.unresolvedDebt > 0 && !(S.shelf && S.shelf.archDebtCleared)
  );
  const inDaily = Boolean(S.daily && S.daily.active);
  const allowCursed = Boolean((S.run && S.run.active) || inDaily || S.stage >= 3);
  const nextM = inDaily && Array.isArray(S.future) ? S.future[0] : null;
  const dailyMod = inDaily && S.daily.modifier ? S.daily.modifier.id : null;
  return RETRO_UPGRADES.filter((u) => {
    if (collected.has(u.id)) return false;
    if (u.cursed && !allowCursed) return false;
    // Q7: Do NOT offer deep_modules right after player skipped tech debt!
    if (u.id === 'deep_modules' && skippedDebtActive) return false;
    if (inDaily) {
      if (u.id === 'clean_pr') return false;
      if (dailyMod === 'no_compact' && u.id === 'smart_compact') return false;
      if (dailyMod === 'single_implement' && (u.id === 'spec_fanout' || u.id === 'monorepo_steroids')) return false;
      if (nextM) {
        if (u.id === 'auto_wizard' && !nextM.humanWall) return false;
        if (u.id === 'deep_modules' && !nextM.mudDebt && dailyMod !== 'denis_mud' && !(S.trail && S.trail.unresolvedDebt > 0)) return false;
        if (u.id === 'fresh_glossary' && !nextM.jargonFog && dailyMod !== 'jargon_storm') return false;
        if ((u.id === 'spec_fanout' || u.id === 'monorepo_steroids') && !nextM.multiTicket) return false;
      }
    }
    return true;
  });
}

function getCapriceExcludeIds(mission, { dailyModId = null, startStack = null, effectiveSmartMax = null, hoursLimit = null } = {}) {
  const excludeIds = [];
  const stack = Array.isArray(startStack) ? startStack : (mission && mission.startStack) || [];
  const startK = stack.reduce((sum, b) => sum + b.tokensK, 0);
  const smartMax = effectiveSmartMax ?? ((mission && mission.smartZoneOverride) || ZONE_THRESHOLDS.SMART_MAX);
  const hasHeavyNoise = stack.some((b) => b.noise && !b.jargon && b.tokensK >= 18);
  const hLimit = hoursLimit ?? (mission && mission.hoursBudget) ?? 10;

  if (startK > smartMax - 12) excludeIds.push('clean_smart');
  if (
    dailyModId === 'no_compact'
    || startK < 50
    || (startK > smartMax - 12 && !hasHeavyNoise)
  ) {
    excludeIds.push('no_compact');
  }
  if (dailyModId === 'tight_clock' && hLimit <= 6) {
    excludeIds.push('spare_4h');
  }
  return excludeIds;
}

function capriceGrantsRetroBonus(S) {
  if (!S || !S.mission) return true;
  const m = S.mission;
  if (m.grantsChip === false) return false;
  const personaChoices = (S.persona && Number(S.persona.retroOptions)) || 2;
  if (personaChoices >= 3) return false;
  if (S.run && S.run.active && (S.run.day === 5 || m.runNodeType === 'friday_boss')) return false;
  if (S.run && S.run.active && S.run.day > 5 && getCollectedRetroChipSet(S).size >= RETRO_UPGRADES.length) return false;
  const isFinalNonRun = !(S.run && S.run.active) && (S.stagesCleared + 1 >= S.totalStages);
  if (isFinalNonRun) return false;
  if (getEligibleRetroUpgrades(S).length <= personaChoices) return false;
  return true;
}

function localizeCaprice(cap, loc, { grantsRetroBonus = true, hoursLimit = 8 } = {}) {
  if (!cap) return null;
  const spareThreshold = Math.max(2, Math.round((hoursLimit || 8) * 0.25));
  const params = cap.id === 'spare_4h' ? { h: spareThreshold } : undefined;
  const titleKey = cap.id ? `caprice_${cap.id}_title` : null;
  const titleEntry = titleKey ? getLocaleEntry(loc, titleKey) : undefined;
  const descKey = cap.id
    ? (grantsRetroBonus ? `caprice_${cap.id}_desc` : `caprice_${cap.id}_desc_score_only`)
    : null;
  const descEntry = descKey ? getLocaleEntry(loc, descKey) : undefined;
  const fallbackDescKey = (!descEntry && cap.id) ? `caprice_${cap.id}_desc` : null;
  const fallbackDescEntry = fallbackDescKey ? getLocaleEntry(loc, fallbackDescKey) : undefined;
  return {
    ...cap,
    grantsRetroBonus: Boolean(grantsRetroBonus),
    spareThreshold: cap.id === 'spare_4h' ? spareThreshold : undefined,
    title: typeof titleEntry === 'string' ? i18nT(loc, titleKey, params) : (cap.title || ''),
    desc: typeof descEntry === 'string'
      ? i18nT(loc, descKey, params)
      : (typeof fallbackDescEntry === 'string' ? i18nT(loc, fallbackDescKey, params) : (cap.desc || '')),
  };
}

function localizeDenisHack(hack, loc) {
  if (!hack) return null;
  const id = hack.id;
  const entry = (field, fallback) => {
    const val = getLocaleEntry(loc, `denisHack_${id}_${field}`);
    return typeof val === 'string' ? val : (fallback || '');
  };
  return {
    ...hack,
    cmd: entry('cmd', hack.cmd),
    title: entry('title', hack.title),
    costText: entry('costText', hack.costText),
    bombLabel: entry('bombLabel', hack.bombLabel),
    bombDesc: entry('bombDesc', hack.bombDesc),
    bark: entry('bark', hack.bark),
  };
}

function stripMidEventForState(evKey, ev) {
  if (!ev) return null;
  return {
    id: ev.id,
    key: evKey,
    ...(ev.vector ? { vector: ev.vector } : {}),
    speaker: ev.speaker,
    emotion: ev.emotion,
    titleKey: `midEvent_${evKey}_title`,
    textKey: `midEvent_${evKey}_text`,
    barkKey: `midEvent_${evKey}_bark`,
  };
}

function stripComicForState(strip) {
  if (!strip) return null;
  return {
    id: strip.id,
    trigger: strip.trigger,
    stageNum: strip.stageNum,
    act: strip.act,
    panels: strip.panels,
    cast: Array.isArray(strip.cast) ? strip.cast.slice() : [],
    ...(strip.reactive ? { reactive: true } : {}),
    ...(strip.secret ? { secret: true } : {}),
  };
}

function stripRunNodeForState(node) {
  if (!node) return null;
  return {
    nodeId: node.nodeId,
    choiceIndex: node.choiceIndex ?? 0,
    day: node.day,
    overtimeDay: node.overtimeDay || 0,
    type: node.type,
    ...(node.allChipsOwned ? { allChipsOwned: true } : {}),
    ...(node.debtLockedPool ? { debtLockedPool: true } : {}),
    bonusHoursNext: node.bonusHoursNext || 0,
    rareRetro: Boolean(node.rareRetro),
    scenarioId: node.scenarioId,
    domain: node.domain,
    speaker: node.speaker,
    emotion: node.emotion,
  };
}

function projectNodeEntryHoursBudget(S, previewMission, { includeEntryEvent = true } = {}) {
  const personaHours = (S && S.persona && S.run && S.run.active) ? (S.persona.hoursDelta || 0) : 0;
  const gremlinHours = (S && hasChip(S, 'hotfix_gremlin')) ? 1 : 0;
  const minH = previewMission.overtimeMinHours || 5;
  const baseBudgetWithoutCarry = previewMission.hoursBudget - (previewMission.bonusHoursCarry || 0);
  const effectivePersonaHours = (
    previewMission.overtimeDay >= 6
    && personaHours > 0
    && (previewMission.overtimeFloored || baseBudgetWithoutCarry <= minH)
  )
    ? 0
    : personaHours;
  let hoursBudget = Math.max(minH, previewMission.hoursBudget + effectivePersonaHours + gremlinHours);
  if (
    includeEntryEvent
    && previewMission.overtimeGuaranteedEvent
    && previewMission.bugOnly
    && (!Array.isArray(previewMission.midEventsFired) || previewMission.midEventsFired.length === 0)
  ) {
    const lastOtEvent = (S && S.run && S.run.lastOvertimeEvent) || '';
    if (lastOtEvent === 'jargon_burst' && !previewMission.humanWall) {
      if (hoursBudget <= 2) hoursBudget += 1;
    }
  }
  return hoursBudget;
}

function localizeRunNode(node, loc, S = null, { isCurrentChoice = false } = {}) {
  if (!node) return null;
  const typeId = node.type || 'product_feature';
  const def = RUN_NODE_TYPES[typeId] || RUN_NODE_TYPES.product_feature;
  const dayDesc = getRunDayDescriptor(node.day, node.overtimeDay || 0, { isBoss: typeId === 'friday_boss' });
  const dayLabel = resolveMsg(loc, dayDesc, node.dayLabel || '');
  const grantsChip = Boolean(def.grantsChip || def.rareRetro);
  const isFinalDayBoss = Boolean(node.day === 5 || typeId === 'friday_boss');
  const allChipsNow = Boolean(
    node.allChipsOwned
    || (S && getCollectedRetroChipSet(S).size >= RETRO_UPGRADES.length),
  );
  const debtLockedNow = Boolean(
    !allChipsNow && (
      node.debtLockedPool
      || (S && getEligibleRetroUpgrades(S).length === 0)
    ),
  );
  const useAllChips = Boolean(allChipsNow && grantsChip && !isFinalDayBoss);
  const useDebtLocked = Boolean(!useAllChips && debtLockedNow && grantsChip && !isFinalDayBoss);
  const hasRetro = Boolean(grantsChip && !isFinalDayBoss && !allChipsNow && !debtLockedNow);
  const rewardLabel = useAllChips
    ? i18nT(loc, 'runNode_allChipsReward')
    : (useDebtLocked
      ? i18nT(loc, 'runNode_reward_debt_locked')
      : (typeId === 'prod_bug' && ((isCurrentChoice && S && S.run && S.run.active) ? (S.run.overtimeDay || 0) : (node.overtimeDay || 0)) > 0
        ? i18nT(loc, 'runNode_prod_bug_rewardLabel_ot')
        : i18nT(loc, `runNode_${typeId}_rewardLabel`)));
  const scTitleEntry = node.scenarioId ? getLocaleEntry(loc, `sc_${node.scenarioId}_title`) : undefined;
  const domainEntry = node.domain ? getLocaleEntry(loc, `domain_${node.domain}`) : undefined;
  const otDay = (isCurrentChoice && S && S.run && S.run.active) ? (S.run.overtimeDay || 0) : (node.overtimeDay || 0);
  const carryBonus = (isCurrentChoice && S && S.run && S.run.active)
    ? Math.max(0, (S.run.bonusHoursCarry || 0) + (S.nextStageBonusHours || 0))
    : 0;
  const personaHours = (S && S.persona && S.run && S.run.active) ? (S.persona.hoursDelta || 0) : 0;
  const gremlinHours = (S && hasChip(S, 'hotfix_gremlin')) ? 1 : 0;
  let hoursBudget;
  if (S && S.run && S.run.active) {
    const previewMission = buildRunNodeMission(node, S.seed, TIER_CONFIG[S.tier] || TIER_CONFIG[2], {
      bonusHoursCarry: carryBonus,
      overtimeDay: otDay,
      personaHoursDelta: personaHours,
    });
    hoursBudget = projectNodeEntryHoursBudget(S, previewMission, { includeEntryEvent: isCurrentChoice });
  } else {
    const escalation = getOvertimeEscalation(otDay);
    const minH = escalation.minHours || 5;
    const baseMissionHours = Math.max(minH, def.slotTemplate.hoursBudget - escalation.penalty);
    const effectivePersonaHours = (otDay >= 6 && personaHours > 0 && baseMissionHours <= minH) ? 0 : personaHours;
    hoursBudget = Math.max(minH, baseMissionHours + carryBonus + effectivePersonaHours + gremlinHours);
  }
  return {
    ...clone(node),
    dayLabel,
    title: i18nT(loc, `runNode_${typeId}_title`),
    subtitle: i18nT(loc, `runNode_${typeId}_subtitle`),
    riskLabel: i18nT(loc, `runNode_${typeId}_riskLabel`),
    rewardLabel,
    hoursBudget,
    hasRetro,
    scenarioTitle: typeof scTitleEntry === 'string' ? scTitleEntry : (node.scenarioTitle || i18nT(loc, `runNode_${typeId}_title`)),
    domainLabel: typeof domainEntry === 'string' ? domainEntry : (node.domainLabel || node.domain || ''),
  };
}

function localizeRunMapDay(dayEntry, loc, S = null) {
  if (!dayEntry) return null;
  const isOvertimeDay = dayEntry.day > 5 || Boolean(dayEntry.overtimeDay > 0);
  const isCurrentChoiceDay = Boolean(S && S.run && S.run.active && S.run.phase === 'map' && dayEntry.day === S.run.day);
  const label = isOvertimeDay
    ? i18nT(loc, 'runMapDay_overtime', { day: dayEntry.day })
    : resolveMsg(loc, getRunDayDescriptor(dayEntry.day, 0, { isBoss: dayEntry.day === 5 || Boolean(dayEntry.isBoss) }), dayEntry.label || '');
  return {
    ...clone(dayEntry),
    label,
    choices: Array.isArray(dayEntry.choices) ? dayEntry.choices.map((n) => localizeRunNode(n, loc, S, { isCurrentChoice: isCurrentChoiceDay })) : dayEntry.choices,
  };
}

function localizeCompletedNode(entry, loc) {
  if (!entry) return null;
  const scTitleEntry = entry.scenarioId ? getLocaleEntry(loc, `sc_${entry.scenarioId}_title`) : undefined;
  const typeTitle = entry.type ? i18nT(loc, `runNode_${entry.type}_title`) : '';
  return {
    ...clone(entry),
    title: typeof scTitleEntry === 'string' ? scTitleEntry : (entry.title || typeTitle),
  };
}

function stripDailyModifierForState(mod) {
  if (!mod || !mod.id) return null;
  return { id: mod.id };
}

function localizeOvertimeModifiers(otDay, loc, opts = {}) {
  return getOvertimeModifiers(otDay, opts).map((mod) => ({
    key: mod.key,
    params: mod.params || null,
    text: i18nT(loc, mod.key, mod.params),
  }));
}

function localizeDailyModifier(mod, loc) {
  if (!mod) return null;
  const id = mod.id;
  if (!id) return clone(mod);
  const titleEntry = getLocaleEntry(loc, `dailyMod_${id}_title`);
  const descEntry = getLocaleEntry(loc, `dailyMod_${id}_desc`);
  const culpritEntry = getLocaleEntry(loc, `dailyMod_${id}_culprit`);
  return {
    id,
    title: typeof titleEntry === 'string' ? titleEntry : (mod.title || ''),
    desc: typeof descEntry === 'string' ? descEntry : (mod.desc || ''),
    culprit: typeof culpritEntry === 'string' ? culpritEntry : (mod.culprit || ''),
  };
}

function localizeComicStrip(strip, loc) {
  if (!strip || !strip.id) return null;
  const entry = getLocaleEntry(loc, `strips.${strip.id}`);
  const day = entry && typeof entry.day === 'string' ? entry.day : (strip.day || '');
  const title = entry && typeof entry.title === 'string' ? entry.title : (strip.title || '');
  return {
    ...strip,
    day,
    title,
  };
}

function localizeEpilogue(ep, loc) {
  if (!ep) return null;
  const archId = ep.id || 'architect';
  const lookup = (key, fallbackKey, rawFallback) => {
    if (key) {
      const val = getLocaleEntry(loc, key);
      if (typeof val === 'string') return val;
    }
    if (fallbackKey) {
      const val = getLocaleEntry(loc, fallbackKey);
      if (typeof val === 'string') return val;
    }
    return rawFallback || '';
  };
  return {
    ...ep,
    title: lookup(ep.titleKey, `epilogue_${archId}_title`, ep.title),
    badge: lookup(ep.badgeKey, `epilogue_${archId}_badge`, ep.badge),
    summary: lookup(ep.summaryKey, `epilogue_${archId}_summary`, ep.summary),
    bark: lookup(ep.barkKey, `epilogue_${archId}_bark`, ep.bark),
  };
}

function localizeEpilogueTeamFates(ep, loc) {
  if (!ep) return null;
  const archId = EPILOGUE_TEAM_FATES[ep.id] ? ep.id : 'architect';
  const baseList = EPILOGUE_TEAM_FATES[archId] || EPILOGUE_TEAM_FATES.architect;
  return baseList.map((f) => {
    const entry = getLocaleEntry(loc, `epilogue_fate_${archId}_${f.speaker}`);
    return {
      speaker: f.speaker,
      text: typeof entry === 'string' ? entry : f.text,
    };
  });
}

export function getActiveSynergies(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const owned = (S.shelf && S.shelf.retroChips) || [];
  const triggered = (S.synergyState && S.synergyState.triggeredThisStep) || [];
  const triggeredStage = (S.synergyState && S.synergyState.triggeredThisStage) || [];
  return owned.map((id) => {
    const def = RETRO_UPGRADES.find((u) => u.id === id);
    if (!def) return null;
    const locDef = localizeRetroChip(def, loc, S);
    return {
      id: locDef.id,
      name: locDef.name,
      effect: locDef.effect,
      ...(locDef.envFile ? { envFile: locDef.envFile } : {}),
      ...(locDef.principle ? { principle: locDef.principle } : {}),
      rarity: locDef.rarity,
      cursed: Boolean(locDef.cursed),
      perStageUses: getSynergyPerStageUses(S, def),
      usesLeft: getSynergyUsesLeft(S, id),
      triggeredThisStep: triggered.includes(id),
      triggeredThisStage: triggeredStage.includes(id),
      bark: locDef.bark,
    };
  }).filter(Boolean);
}

// --- Cost & Risk Calculations (Exact Hour & Token Costs with Synergies!) ---

export function getCompactMinK(S) {
  const smartMax = getEffectiveSmartMax(S);
  return Math.max(55, smartMax - 25);
}

export function isRetroTakeAction(actionId) {
  return actionId === 'retro-a'
    || actionId === 'retro-b'
    || actionId === 'retro-c'
    || actionId === 'retro-log'
    || actionId === 'retro-salvage-hours'
    || actionId === 'retro-salvage-heal';
}

export function getD4CompromiseFactors(S) {
  const m = S && S.mission;
  if (!m) return [];
  if (m.graph && !pendingContract(m.graph)) return [];
  const factors = [];
  if (m.receipt?.disputed) factors.push('amount_units');
  if (m.noisySpec) factors.push('noisy_spec');
  if (m.specCompacted) factors.push('spec_compacted');
  if (!(S.shelf && S.shelf.glossary) || m.grillSource === 'stack') factors.push('no_glossary_or_oral');
  if (getActiveDebtCount(S) > 0) factors.push('debt_tax');
  return factors;
}

export function classifyReviewDefect(S, actionId = null, sourceMeta = null) {
  const m = S && S.mission;
  if (!m) return 'spec';
  const policy = getModePolicy(S);
  if (policy.focusedTable && (actionId || sourceMeta)) {
    if (actionId === 'implement-spec' || actionId === 'diagnose') return 'spec';
    const hasSpecCause = Boolean(
      (sourceMeta && sourceMeta.riskyBuild)
      || m.windowCompacted
      || m.noisySpec
      || (m.multiTicket && !m.offRepo && m.grillSource === 'stack'),
    );
    if (hasSpecCause) return 'spec';
    return (!S.shelf.glossary || getActiveDebtCount(S) > 0) ? 'standards' : 'spec';
  }
  if (hasChip(S, 'iron_lint')) return 'spec';
  return (!S.shelf.glossary || getDebtTaxK(S) > 0) ? 'standards' : 'spec';
}

export function hourCost(S, actionId) {
  if (!S) return (SKILLS[actionId] && SKILLS[actionId].hours) ?? 1;
  // Owner selects the history window. Engineering time is charged when
  // defining its boundary or designing the backfill and reconciliation.
  if (S.mission?.billing && actionId === 'wayfinder_pick_scope') return 0;
  if (S.mission?.release && ['begin-demo','limit-demo','record-blocker'].includes(actionId)) return 0;
  if (actionId === 'deliver-plan' && isPitch(S)) return 0;
  if (S.boss && S.boss.active) return 0;
  if (S.run && S.run.active && S.run.phase !== 'stage') return 0;
  if (S.mission && S.mission.retroWindow) return 0;
  if (S.mission && S.mission.pendingReviewChoice) {
    if (actionId === 'review_fix') return S.mission.pendingReviewChoice.fixHours;
    if (actionId === 'review_push') return 0;
  }
  if (S.mission && S.mission.pendingGlossaryChoice) {
    if (actionId === 'glossary_precise' || actionId === 'glossary_vague') return 0;
  }
  if (S.mission && S.mission.pendingWayfinderChoice) {
    if (String(actionId).startsWith('wayfinder_pick_')) return 0;
  }
  if (String(actionId).startsWith('wayfinder_pick_')) {
    return hourCost(S, 'wayfinder');
  }
  if (actionId === 'denis_hack') {
    const hack = getAvailableDenisHack(S);
    return hack && hack.id === 'hack_make_pretty' ? 1 : 0;
  }
  const freeOk = canUseFreeAction(S);
  if (actionId === 'wizard' && hasChip(S, 'auto_wizard') && getSynergyUsesLeft(S, 'auto_wizard') > 0 && freeOk) return 0;
  if (actionId === 'arch' && hasChip(S, 'deep_modules') && getSynergyUsesLeft(S, 'deep_modules') > 0 && freeOk) return 0;
  if (!isCampaignRetroMode(S) && actionId === 'compact' && hasChip(S, 'smart_compact') && getSynergyUsesLeft(S, 'smart_compact') > 0 && freeOk) return 0;
  if (actionId === 'implement-spec' && hasChip(S, 'monorepo_steroids') && freeOk) return 0;
  if ((actionId === 'subagent' || actionId === 'research') && hasChip(S, 'async_senior') && freeOk) return 0;
  if (actionId === 'clear') {
    const hasQuick = hasChip(S, 'quick_clear') && getSynergyUsesLeft(S, 'quick_clear') > 0;
    const hasIron = hasChip(S, 'iron_lint') && !needsWayfinderClear(S);
    if (hasIron) {
      return hasQuick ? 1 : 2;
    }
    if (hasQuick && freeOk) return 0;
  }
  if (actionId === 'subagent' && hasChip(S, 'subagent_pool') && getSynergyUsesLeft(S, 'subagent_pool') > 0 && freeOk) return 0;
  if (actionId === 'grill' && S.persona && S.persona.fastGrill && S.run && S.run.active) return 1;
  if (actionId === 'diagnose' && isTwoStepDiagnoseActive(S)) return 1;

  if (S.mission?.graph && ['implement','implement-spec'].includes(actionId)) {
    return schedule(S.mission.graph,actionId==='implement-spec').hours;
  }
  const meta = SKILLS[actionId];
  return meta ? meta.hours : 1;
}

function requiredInputs(S,id) {
  if (isAnalytics(S)) return reportInputs(S,id);
  if (S.mission.release?.map && (id==='prototype' || id.startsWith('wayfinder_pick_') || id==='to-spec')) {
    const materialId=S.mission.release.map;
    return S.stack.some(b=>b.materialId===materialId)?[]:[{materialId,msgKey:'relMap',tokensK:4}];
  }
  if (S.mission.billing) return billingInputs(S,id);
  if (S.mission.auth) return authInputs(S,id);
  return projectInputs(S,id);
}

export function tokenCost(S, actionId) {
  if (isPitch(S) && actionId === 'grill') return 8;
  const base = workTokens(S,actionId);
  if (!getModePolicy(S).projectHistory) return base;
  return requiredInputs(S, actionId).reduce((sum, input) => sum + input.tokensK, base);
}

function workTokens(S, actionId) {
  if (S.mission.release) {
    if (actionId==='wayfinder') return 14;
    if (actionId.startsWith('wayfinder_pick_')) return 5;
    if (actionId==='prototype') return 14;
    if (actionId==='research') return 6;
    if (actionId==='questionnaire') return 11;
  }
  if (S.mission?.graph && actionId==='implement' && (isReceipt(S) || S.mission.release)) {
    // Four small tickets. Each returns the working diff and its test.
    return (S.shelf.glossary ? 10 : 14) + getDebtTaxK(S);
  }
  if (S.mission?.graph && actionId==='implement-spec') {
    return 5 + 4*S.mission.ticketsRemaining + getDebtTaxK(S);
  }
  if (S.mission.billing) {
    if (actionId === 'wayfinder') return 12;
    if (actionId === 'wayfinder_pick_scope') return 0;
    if (actionId.startsWith('wayfinder_pick_')) return 6;
    if (actionId === 'to-spec') return 12;
  }
  if (actionId === 'diagnose' && getModePolicy(S).projectHistory && S.mission.bugOnly) return 28 - projectSavings(S,actionId) + getDebtTaxK(S);

  if (actionId === 'denis_hack') {
    const hack = getAvailableDenisHack(S);
    return hack && hack.id === 'hack_make_pretty' ? 8 : 0;
  }
  if (String(actionId).startsWith('wayfinder_pick_')) {
    if (S && S.mission && S.mission.pendingWayfinderChoice) return 0;
    return tokenCost(S, 'wayfinder');
  }
  const meta = SKILLS[actionId];
  const base = (actionId === 'diagnose' && isTwoStepDiagnoseActive(S))
    ? ((S && S.mission && Number.isFinite(S.mission.diagnoseStepTokens)) ? S.mission.diagnoseStepTokens : 18)
    : (meta ? meta.baseTokens : 0);
  if (base === 0) return 0;
  if (actionId === 'wait-what') return base; // Honest fixed +6k plain-language re-pitch
  if (actionId === 'subagent') {
    if (hasChip(S, 'subagent_pool') && getSynergyUsesLeft(S, 'subagent_pool') > 0) return 0;
    return base; // Unified +4k everywhere!
  }

  let mult = 1;
  if (S.shelf && S.shelf.glossary) mult *= 0.75; // GLOSSARY.md cuts thinking tokens by 25%

  let flat = -projectSavings(S,actionId);
  if (!isCampaignRetroMode(S) && actionId === 'implement' && hasChip(S, 'tdd_seams')) flat -= 6;
  if (!isCampaignRetroMode(S) && actionId === 'implement-spec' && hasChip(S, 'spec_fanout')) flat -= 8;
  if (actionId === 'implement-spec' && hasChip(S, 'monorepo_steroids')) flat += 8;
  if (hasChip(S, 'yolo_deploy') && S.contextK > getEffectiveSmartMax(S)) flat -= 6;

  // Tech debt tax (halved by deep_modules synergy, zeroed permanently by archDebtCleared!)
  if (actionId !== 'arch' && !(S.mission && S.mission.offRepo)) {
    flat += getDebtTaxK(S);
  }

  return Math.max(4, Math.round(base * mult) + flat);
}

/**
 * Underlying /code-review defect risk (0..85%) ignoring build precondition blockers.
 * Used by proactive helpers like canSubagentHelp() so isolated review stays available
 * before all build preconditions are cleared.
 */
function getUnderlyingReviewRisk(S, actionId, opts = {}) {
  const policy = getModePolicy(S);
  const isV2 = policy.focusedTable;
  const m = S.mission;
  if (!m || m.reviewBouncedOnce) return 0;

  if (isV2) {
    const isDiagCheck = actionId === 'diagnose'
      && m.bugActive
      && !m.bugFixed
      && (!isTwoStepDiagnoseActive(S) || Boolean(m.diagnoseRedTestReady));
    if (actionId !== 'implement' && actionId !== 'implement-spec' && !isDiagCheck) return 0;

    const excludeChipId = opts && opts.excludeChipId ? opts.excludeChipId : null;
    const hasActiveChip = (cid) => cid !== excludeChipId && hasChip(S, cid);
    const smartMax = getEffectiveSmartMax(S);
    const afterK = S.contextK + tokenCost(S, actionId);
    if (afterK > ZONE_THRESHOLDS.RISK_MAX) return 0;
    const riskSpan = Math.max(1, ZONE_THRESHOLDS.RISK_MAX - smartMax);

    if (actionId === 'implement-spec') {
      // Honest D4 (K7): parent Risk Zone (100-145k) never penalizes parallel subagents;
      // only the 4 observable compromise factors trigger deterministic 100% conflict (45% after Night Shift Subagent pre-check).
      const factors = getD4CompromiseFactors(S);
      if (factors.length === 0) return 0;
      return hasContractReview(S) ? 45 : 100;
    }

    if (isDiagCheck) {
      let specRisk = 0;
      if (afterK > smartMax) {
        const ratio = clamp((afterK - smartMax) / riskSpan, 0, 1);
        specRisk += Math.round(30 + ratio * 50);
      }
      const smartCompactReady = hasActiveChip('smart_compact') && getSynergyUsesLeft(S, 'smart_compact') > 0;
      if (m.windowCompacted && !smartCompactReady) specRisk += 30;
      if (hasActiveChip('double_review') && specRisk > 0) {
        specRisk = afterK > smartMax ? Math.max(20, specRisk - 20) : Math.max(0, specRisk - 20);
      }
      return clamp(specRisk, 0, 85);
    }

    // actionId === 'implement' in ship_week_v2 (no hidden tutorial zeroing!)
    let standardsRisk = 0;
    let specRisk = 0;
    if (afterK > smartMax) {
      const ratio = clamp((afterK - smartMax) / riskSpan, 0, 1);
      specRisk += Math.round(30 + ratio * 50);
    }
    const smartCompactReady = hasActiveChip('smart_compact') && getSynergyUsesLeft(S, 'smart_compact') > 0;
    if (m.windowCompacted && !smartCompactReady) specRisk += 30;
    if (m.noisySpec) specRisk += 25;
    if (m.multiTicket && !m.offRepo && m.grillSource === 'stack') specRisk += 15;
    if (!S.shelf.glossary) standardsRisk += 15;
    if (getActiveDebtCount(S) > 0) standardsRisk += 30;

    let risk = standardsRisk + specRisk;
    if (hasActiveChip('double_review') && risk > 0) {
      risk = afterK > smartMax ? Math.max(20, risk - 20) : Math.max(0, risk - 20);
    }
    return clamp(risk, 0, 85);
  }

  if (actionId !== 'implement' && actionId !== 'implement-spec') return 0;

  const excludeChipId = opts && opts.excludeChipId ? opts.excludeChipId : null;
  const hasActiveChip = (cid) => cid !== excludeChipId && hasChip(S, cid);

  const smartMax = getEffectiveSmartMax(S);
  const afterK = S.contextK + tokenCost(S, actionId);
  if (afterK > ZONE_THRESHOLDS.RISK_MAX) return 0;

  const ironLint = hasActiveChip('iron_lint');
  if (ironLint) return 0;

  let standardsRisk = 0;
  let specRisk = 0;
  const debtCount = getActiveDebtCount(S);
  const deepMod = hasActiveChip('deep_modules');
  const yoloMod = hasActiveChip('yolo_deploy');
  const smartComp = hasActiveChip('smart_compact');
  const riskSpan = Math.max(1, ZONE_THRESHOLDS.RISK_MAX - smartMax);

  if (actionId === 'implement') {
    if (afterK > smartMax) {
      const ratio = clamp((afterK - smartMax) / riskSpan, 0, 1);
      let zoneRisk = Math.round(20 + ratio * 30);
      if (yoloMod) zoneRisk = Math.round(zoneRisk * 0.5);
      specRisk += zoneRisk;
    }
    if (m.windowCompacted) specRisk += smartComp ? 6 : 16;
    if (m.noisySpec) specRisk += 15;
    if (!S.shelf.glossary) standardsRisk += 12;
    if (debtCount > 0) {
      const baseDebtRisk = debtCount >= 2 ? 28 : 18;
      standardsRisk += deepMod ? Math.round(baseDebtRisk * 0.5) : baseDebtRisk;
    }
  } else if (actionId === 'implement-spec') {
    if (afterK > smartMax) {
      const ratio = clamp((afterK - smartMax) / riskSpan, 0, 1);
      let zoneRisk = Math.round(18 + ratio * 24);
      if (yoloMod) zoneRisk = Math.round(zoneRisk * 0.5);
      specRisk += zoneRisk;
    }
    if (!S.shelf.glossary) standardsRisk += 28;
    if (m.noisySpec) {
      specRisk += 25;
    } else if (m.specCompacted) {
      specRisk += smartComp ? 6 : 25;
    }
    if (S.repoHealth < 60) specRisk += 18;
    if (debtCount > 0) {
      const baseDebtRisk = debtCount >= 2 ? 34 : 22;
      standardsRisk += deepMod ? Math.round(baseDebtRisk * 0.5) : baseDebtRisk;
    }
    if (hasActiveChip('monorepo_steroids')) specRisk += 12;
    if (hasActiveChip('spec_fanout')) specRisk = Math.max(0, specRisk - 10);
  }

  if (m.multiTicket && !m.offRepo && m.grillSource === 'stack') {
    specRisk += 10;
  }
  if (S.persona && S.persona.standardsRiskPenalty && S.run && S.run.active) {
    standardsRisk += Number(S.persona.standardsRiskPenalty);
  }

  let risk = standardsRisk + specRisk;

  if (m.subagentReviewed) {
    risk = Math.round(risk * 0.55);
  }
  if (S.shelf && S.shelf.glossary && hasActiveChip('double_review')) {
    const cut = m.noisySpec ? 20 : 15;
    risk = Math.max(0, risk - cut);
  }
  if (S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_ts_ignore')) {
    risk += 15;
  }
  if (m.finalStageDenisHackRisk) {
    risk += m.finalStageDenisHackRisk;
  }
  if (m.overtimeRiskMult && m.overtimeRiskMult > 1) {
    risk = Math.round(risk * m.overtimeRiskMult);
  }
  if (m.strictReview && risk > 0) {
    risk = Math.round(risk * 1.5);
  }
  if (m.tutorial) risk = 0;

  return clamp(risk, 0, m.strictReview ? 90 : 85);
}

/**
 * Deterministic /code-review defect risk (0..85%) when building.
 */
export function isGlossaryMismatchBouncePending(S, actionId) {
  if (actionId !== 'implement' && actionId !== 'implement-spec') return false;
  const m = S && S.mission;
  const independent = getModePolicy(S).independentGlossaryCheck;
  if (!m || (!independent && m.reviewBouncedOnce)) return false;
  if (m.jargonFog && !m.jargonCleared) return false;
  if (firstBlocker(m, actionId)) return false;
  if (m.humanWall && !m.wizardDone) return false;
  if (actionId === 'implement-spec' && (!m.multiTicket || !m.ticketsDone)) return false;
  if (actionId === 'implement' && ((m.multiTicket && !m.ticketsDone) || (m.multiTicket && m.implementDirtyInWindow && !manualBuild(S)))) return false;
  return Boolean(m.glossaryWordingReadyForProof && S.shelf && ambiguousCoupon(S));
}

export function getReviewRisk(S, actionId, opts = {}) {
  const m = S && S.mission;
  const isV2Diag = getModePolicy(S).focusedTable
    && actionId === 'diagnose'
    && m
    && m.bugActive
    && !m.bugFixed
    && (!isTwoStepDiagnoseActive(S) || Boolean(m.diagnoseRedTestReady));
  if (actionId !== 'implement' && actionId !== 'implement-spec' && !isV2Diag) return 0;
  if (!m) return 0;

  if (isV2Diag) {
    if (m.reviewBouncedOnce) return 0;
    if (m.jargonFog && !m.jargonCleared) return 0;
    if (m.humanWall && !m.wizardDone) return 0;
    return getUnderlyingReviewRisk(S, actionId, opts);
  }

  const independent = getModePolicy(S).independentGlossaryCheck;
  if (!independent && m.reviewBouncedOnce) return 0;

  // Build cannot reach /code-review if blocked by an unmet precondition
  if (m.jargonFog && !m.jargonCleared) return 0;
  if (firstBlocker(m, actionId)) return 0;
  if (m.humanWall && !m.wizardDone) return 0;
  if (actionId === 'implement-spec' && (!m.multiTicket || !m.ticketsDone)) return 0;
  if (actionId === 'implement' && ((m.multiTicket && !m.ticketsDone) || (m.multiTicket && m.implementDirtyInWindow && !manualBuild(S)))) return 0;

  if (!opts.ignoreGlossaryMismatch && isGlossaryMismatchBouncePending(S, actionId)) {
    return 100;
  }

  if (m.reviewBouncedOnce) return 0;
  return getUnderlyingReviewRisk(S, actionId, opts);
}

function damageAmount(S, raw) {
  if (!getModePolicy(S).hasRepoHealth) return 0;
  const inSideMode = Boolean((S.run && S.run.active) || (S.daily && S.daily.active));
  if (S.stage === 0 && !inSideMode) return Math.max(4, Math.round(raw * 0.5));
  let mult = (inSideMode || S.stage >= 3) ? 1.25 : 1;
  if (S.mission && S.mission.overtimeDmgMult) mult *= S.mission.overtimeDmgMult;
  if (hasChip(S, 'yolo_deploy')) mult *= 1.5;
  return Math.max(4, Math.round(raw * mult));
}

function resolveBuildFailureDamage(S, raw, actionId, { useRaw = false } = {}) {
  if (!getModePolicy(S).hasRepoHealth) return { dmg: 0, shielded: false };
  const isBuild = actionId === 'implement' || actionId === 'implement-spec' || actionId === 'review_push';
  if (isBuild && hasChip(S, 'tdd_seams') && consumeSynergyUse(S, 'tdd_seams')) {
    return { dmg: 0, shielded: true };
  }
  return { dmg: useRaw ? raw : damageAmount(S, raw), shielded: false };
}

function getChipOriginStage(S, chipId) {
  const meta = S && S.shelf && S.shelf.retroChipMeta && S.shelf.retroChipMeta[chipId];
  return meta && Number.isInteger(meta.stageNum) && meta.stageNum > 0 ? meta.stageNum : null;
}

function guardrailInterceptMsg(S, chipId, interceptKey, fallbackMsg) {
  const stage = getChipOriginStage(S, chipId);
  if (!stage) return fallbackMsg;
  return msg(interceptKey, { name: { chipId }, stage });
}

function getReviewInterceptChip(S, actionId, risk, roll) {
  const m = S && S.mission;
  if (!m || m.reviewBouncedOnce) return null;
  if (!isCampaignRetroMode(S) && m.tutorial) return null;
  const afterK = S.contextK + tokenCost(S, actionId);
  if (afterK > ZONE_THRESHOLDS.RISK_MAX) return null;
  const campaignRetro = isCampaignRetroMode(S);
  const candidates = [];
  if (campaignRetro) {
    if (m.windowCompacted && hasChip(S, 'smart_compact') && getSynergyUsesLeft(S, 'smart_compact') > 0) {
      candidates.push('smart_compact');
    }
    if (hasChip(S, 'double_review')) {
      candidates.push('double_review');
    }
  } else {
    if (hasChip(S, 'iron_lint')) candidates.push('iron_lint');
    if (S.shelf && S.shelf.glossary && hasChip(S, 'double_review')) candidates.push('double_review');
    if (hasChip(S, 'smart_compact') && (m.windowCompacted || m.specCompacted)) candidates.push('smart_compact');
  }
  for (const cid of candidates) {
    if (!campaignRetro && !getChipOriginStage(S, cid)) continue;
    const riskWithout = getReviewRisk(S, actionId, { excludeChipId: cid, ignoreGlossaryMismatch: campaignRetro });
    if (riskWithout > risk && roll < riskWithout / 100) {
      return cid;
    }
  }
  return null;
}

function recordGuardrailIntercept(S, chipId, hours = 0, tokens = 0) {
  if (!S || !S.trail || !chipId) return;
  if (isCampaignRetroMode(S)) {
    const saved = { chipId, origin: getChipOriginStage(S, chipId), stage: S.mission.num, hours, tokens };
    S.trail.lastSaving = saved;
    const best = S.trail.bestSaving;
    if (!best || hours > best.hours || (hours === best.hours && tokens > best.tokens)) S.trail.bestSaving = saved;
  }
  S.trail.guardrailIntercepts = (Number(S.trail.guardrailIntercepts) || 0) + 1;
  if (!S.trail.guardrailInterceptCounts || typeof S.trail.guardrailInterceptCounts !== 'object') {
    S.trail.guardrailInterceptCounts = {};
  }
  S.trail.guardrailInterceptCounts[chipId] = (Number(S.trail.guardrailInterceptCounts[chipId]) || 0) + 1;
}

function buildCampaignReviewInterceptMsg(S, chipId, actionId, buildMeta) {
  if (!chipId || !isCampaignRetroMode(S)) return null;
  const stage = getChipOriginStage(S, chipId);
  if (chipId === 'smart_compact') {
    consumeSynergyUse(S, 'smart_compact');
    recordGuardrailIntercept(S, 'smart_compact', 2);
    return stage
      ? msg('notice_guardrail_intercept_compact_stage', { stage, hours: { unit: 'hour', n: 2 } })
      : msg('notice_guardrail_intercept_compact', { hours: { unit: 'hour', n: 2 } });
  }
  if (chipId === 'double_review') {
    markSynergyTriggered(S, 'double_review');
    const savedH = actionId === 'diagnose'
      ? DIAGNOSE_FIX_HOURS
      : (classifyReviewDefect(S, actionId, buildMeta) === 'standards' ? 1 : 2);
    recordGuardrailIntercept(S, 'double_review', savedH);
    return stage
      ? msg('notice_guardrail_intercept_double_review_stage', { stage, hours: { unit: 'hour', n: savedH } })
      : msg('notice_guardrail_intercept_double_review', { hours: { unit: 'hour', n: savedH } });
  }
  return null;
}

function tryCampaignTddSeamsIntercept(S, actionId, hCost, kind = 'build') {
  if (!isCampaignRetroMode(S)) return false;
  if (!hasChip(S, 'tdd_seams') || !consumeSynergyUse(S, 'tdd_seams')) return false;
  recordGuardrailIntercept(S, 'tdd_seams', hCost, tokenCost(S, actionId));
  S.hoursLeft += hCost;
  const stage = getChipOriginStage(S, 'tdd_seams');
  const msgKey = kind === 'dumb'
    ? (stage ? 'notice_guardrail_intercept_tdd_dumb_stage' : 'notice_guardrail_intercept_tdd_dumb')
    : (stage ? 'notice_guardrail_intercept_tdd_build_stage' : 'notice_guardrail_intercept_tdd_build');
  const params = stage ? { stage } : undefined;
  recordOutcome(S, actionId, true, 'tddSeamsIntercepted', msg('stamp_tdd_seams_saved'), {
    consequence: msg(msgKey, params),
    speaker: 'matt',
    emotion: 'approve',
    bark: msg('synergy_tdd_seams_bark'),
  });
  return true;
}

function getContextualRetroCandidates(S) {
  const m = S && S.mission;
  if (!m) return [];
  const out = [];
  const add = (...ids) => {
    for (const id of ids) {
      if (id && !out.includes(id)) out.push(id);
    }
  };
  const midEvents = Array.isArray(m.midEventsFired) ? m.midEventsFired : [];
  // 1. Actual stage failures & mid-stage events take top priority
  if (m.stageReviewBounced) add('double_review', 'tdd_seams', 'iron_lint');
  if (midEvents.includes('oauth_wall')) add('auto_wizard', 'quick_clear');
  if (midEvents.includes('jargon_burst')) add('fresh_glossary', 'subagent_pool');
  if (m.stageCompacted) add('smart_compact', 'double_review');
  if ((m.stageTornadoHits || 0) > 0) add('tdd_seams', 'quick_clear', 'smart_compact');
  // 2. Primary stage threat / archetype
  if (m.mudDebt) add('deep_modules', 'tdd_seams');
  if (m.humanWall) add('auto_wizard', 'clean_pr');
  if (m.jargonFog || m.hadJargon) add('fresh_glossary', 'subagent_pool');
  if (m.bugActive || m.bugOnly) add('tdd_seams', 'subagent_pool');
  if (m.epicScale) add('quick_clear', 'spec_fanout');
  if (m.uiFog) add('smart_compact', 'quick_clear', 'double_review');
  if (m.backlogChaos) add('subagent_pool', 'quick_clear');
  if (m.externalUnknown) add('subagent_pool', 'fresh_glossary');
  if (m.multiTicket) add('spec_fanout', 'clean_pr', 'double_review');
  if (m.publishPr) add('clean_pr', 'double_review');
  add('tdd_seams', 'quick_clear', 'clean_pr');
  return out;
}

function pickRetroChoices(S) {
  if (S.project && S.mission.num === 3) return ['tdd_seams','double_review'];
  if (isCampaignRetroMode(S)) {
    const eligible = getEligibleCampaignRetroUpgrades(S);
    if (eligible.length === 0) return [];
    const eligibleIds = new Set(eligible.map((u) => u.id));
    const ordered = getCampaignRetroCandidates(S).filter((id) => eligibleIds.has(id));
    for (const u of eligible) {
      if (!ordered.includes(u.id)) ordered.push(u.id);
    }
    return ordered.slice(0, 2);
  }
  const personaChoices = (S.persona && Number(S.persona.retroOptions)) || 2;
  const capriceChoices = (S.mission && S.mission.capriceDone) ? 3 : 2;
  const wantCount = Math.min(3, Math.max(2, personaChoices, capriceChoices));
  const available = getEligibleRetroUpgrades(S);
  const salt = (S.stage + 1) * 43 + ((S.run && S.run.day) || 0) * 19 + (S.stagesCleared || 0) * 11;

  // Daily Grill: guarantee 1 compatible Risky Guardrail + 1..2 normal guardrails (context-prioritized for Stage 2)
  if (S.daily && S.daily.active) {
    const cursed = shuffleDeterministic(available.filter((u) => u.cursed), S.seed, salt + 13);
    const normal = available.filter((u) => !u.cursed);
    const nextM = Array.isArray(S.future) ? S.future[0] : null;
    const dailyMod = S.daily.modifier ? S.daily.modifier.id : null;
    const stage2Ctx = [];
    const addCtx = (...ids) => {
      for (const id of ids) {
        if (id && !stage2Ctx.includes(id)) stage2Ctx.push(id);
      }
    };
    if (nextM) {
      if (nextM.mudDebt || dailyMod === 'denis_mud') addCtx('deep_modules');
      if (nextM.humanWall) addCtx('auto_wizard');
      if (nextM.jargonFog || dailyMod === 'jargon_storm') addCtx('fresh_glossary');
      if (dailyMod === 'strict_review') addCtx('double_review');
      if (nextM.multiTicket) addCtx('spec_fanout', 'tdd_seams', 'double_review');
      if (nextM.epicScale || dailyMod === 'narrow_smart' || dailyMod === 'friday_95k') addCtx('quick_clear', 'subagent_pool');
    }
    for (const id of getContextualRetroCandidates(S)) addCtx(id);
    const normalCtx = stage2Ctx.find((id) => normal.some((u) => u.id === id));
    const orderedNormal = normalCtx
      ? [normal.find((u) => u.id === normalCtx), ...shuffleDeterministic(normal.filter((u) => u.id !== normalCtx), S.seed, salt + 7)]
      : shuffleDeterministic(normal, S.seed, salt + 7);
    const picked = [];
    if (cursed.length > 0) picked.push(cursed[0].id);
    for (const u of orderedNormal) {
      if (picked.length >= wantCount) break;
      picked.push(u.id);
    }
    for (const u of cursed.slice(1)) {
      if (picked.length >= wantCount) break;
      picked.push(u.id);
    }
    return picked;
  }

  // Decked distribution in Free Run: prefer unoffered upgrades until full pool cycled (pure read)
  let pool = available;
  if (S.run && S.run.active && S.shelf) {
    const offeredList = Array.isArray(S.shelf.offeredRetroIds) ? S.shelf.offeredRetroIds : [];
    const offeredSet = new Set(offeredList);
    const fresh = available.filter((u) => !offeredSet.has(u.id));
    if (fresh.length >= wantCount) {
      pool = fresh;
    } else if (fresh.length > 0) {
      const rest = shuffleDeterministic(available.filter((u) => offeredSet.has(u.id)), S.seed, salt + 29);
      pool = [...fresh, ...rest.slice(0, wantCount - fresh.length)];
    } else {
      pool = available;
    }
  }

  if (pool.length <= wantCount) {
    const ctxOrder = getContextualRetroCandidates(S);
    const firstCtx = ctxOrder.find((id) => pool.some((u) => u.id === id));
    if (firstCtx) {
      return [firstCtx, ...pool.filter((u) => u.id !== firstCtx).map((u) => u.id)];
    }
    return pool.map((u) => u.id);
  }

  const availById = new Map(pool.map((u) => [u.id, u]));
  const ctxCandidates = getContextualRetroCandidates(S).filter((id) => availById.has(id));
  const firstId = ctxCandidates.length > 0 ? ctxCandidates[0] : null;
  const firstObj = firstId ? availById.get(firstId) : null;

  // Rare synergy reward node (e.g., wayfinder_epic in Free Run) guarantees >=1 rare/cursed synergy if unowned!
  if (S.mission && S.mission.rareRetroReward) {
    if (firstObj && (firstObj.rarity === 'rare' || firstObj.rarity === 'cursed')) {
      const rest = shuffleDeterministic(pool.filter((u) => u.id !== firstObj.id), S.seed, salt + 7);
      return [firstObj.id, ...rest.slice(0, wantCount - 1).map((u) => u.id)];
    }
    const rares = shuffleDeterministic(
      pool.filter((u) => u.id !== firstId && (u.rarity === 'rare' || u.rarity === 'cursed')),
      S.seed,
      salt + 3,
    );
    if (firstObj && rares.length > 0) {
      const second = rares[0];
      const rest = shuffleDeterministic(pool.filter((u) => u.id !== firstObj.id && u.id !== second.id), S.seed, salt + 7);
      return [firstObj.id, second.id, ...rest.slice(0, wantCount - 2).map((u) => u.id)];
    }
    if (rares.length > 0) {
      const first = rares[0];
      const rest = shuffleDeterministic(pool.filter((u) => u.id !== first.id), S.seed, salt + 7);
      return [first.id, ...rest.slice(0, wantCount - 1).map((u) => u.id)];
    }
  }

  if (firstObj) {
    const rest = shuffleDeterministic(pool.filter((u) => u.id !== firstObj.id), S.seed, salt + 7);
    return [firstObj.id, ...rest.slice(0, wantCount - 1).map((u) => u.id)];
  }

  const shuffled = shuffleDeterministic(pool, S.seed, salt);
  return shuffled.slice(0, wantCount).map((u) => u.id);
}

// --- Stage State Helpers ---

function hasBlockingOpenWork(S) {
  const m = S.mission;
  if (!m) return false;
  if (m.jargonFog && !m.jargonCleared) return true;
  if (m.backlogChaos && !m.triaged) return true;
  if (m.bugActive && !m.bugFixed) return true;
  if (m.externalUnknown && !m.researched) return true;
  if (m.stakeholderBlocked && !m.questionnaireDone) return true;
  if (m.epicScale && !m.wayfound) return true;
  if (!m.grilled) return true;
  if (m.uiFog && !m.prototypeReturned) return true;
  if (m.handoffExternal && !m.handoffExternalDone) return true;
  if (m.multiTicket && !m.ticketsDone) return true;
  if (m.humanWall && !m.wizardDone) return true;
  return false;
}

export function hasOpenWork(S) {
  if (hasBlockingOpenWork(S)) return true;
  const m = S.mission;
  if (m && m.mudDebt && !m.archPlanned && !m.archRefactored) return true;
  return false;
}

// Round 10 (Q3-A): Allow /handoff -> /prototype freely regardless of /wayfinder order!
function isReadyForHandoffOut(m) {
  return m.uiFog && !m.prototyped && !m.handoffReady && m.jargonCleared;
}

function isReadyForHandoffBack(m) {
  return m.uiFog && m.prototyped && !m.prototypeReturned;
}

function isReadyForHandoffExternal(m) {
  return Boolean(m.handoffExternal && !m.handoffExternalDone && m.jargonCleared);
}

function needsWayfinderClear(S) {
  const m = S.mission;
  return Boolean(m.epicScale && S.shelf.wayfinderMap && !m.wayfound && m.wayfinderJustWorkedInWindow);
}

function isReadyForClear(S) {
  const m = S.mission;
  if (getModePolicy(S).projectHistory && (m.num === 1 || isReceipt(S)) && m.specDone && !m.ticketsDone) return true;
  if (isAnalytics(S)) return S.contextK > 0 && !!(m.questionnaire || m.wizardDone) && m.grillSource !== 'stack';
  if (needsWayfinderClear(S)) return true;
  if (S.zone && S.zone.id === 'dumb') return true;
  // Stack-only /grill-me without a saved SPEC on Shelf is NEVER ready to clear cleanly (K2)
  if (m.grilled && m.grillSource === 'stack' && !S.shelf.spec) return false;
  if (m.multiTicket && m.ticketsDone && (m.implementDirtyInWindow || S.contextK > 45 || m.windowCompacted)) return true;
  // Round 11 P1 fix: In active Night Shift (all required day work on Shelf!), /clear at >=30k is ALWAYS valid!
  if (!m.multiTicket && !hasBlockingOpenWork(S) && (
    S.contextK + tokenCost(S, 'implement') > getEffectiveSmartMax(S)
    || S.contextK >= 30
    || m.windowCompacted
  )) {
    return true;
  }
  return false;
}

const V2_LEARN_COPY_KEYS = {
  compact: { when: 'learn_compact_when_v2', not: 'learn_compact_not_v2' },
  handoff: { when: 'learn_handoff_when_v2' },
  subagent: { when: 'learn_subagent_when_v2', not: 'learn_subagent_not_v2' },
  prototype: { not: 'learn_prototype_not_v2' },
  'grill-me': { not: 'learn_grill-me_not_v2' },
  implement: { when: 'learn_implement_when_v2' },
  'code-review': { not: 'learn_code-review_not_v2' },
  review_fix: { when: 'learn_review_fix_when_v2', not: 'learn_review_fix_not_v2' },
};

export function resolveLearnCopyKey(S, actId, field, loc = 'en') {
  const rawId = String(actId || '');
  const isWfPick = rawId.startsWith('wayfinder_pick_');
  const fallbackId = isWfPick ? 'wayfinder' : rawId;

  if (field === 'stage') {
    if (!S || !getModePolicy(S).projectHistory) return null;
    if (S.mission?.release) {
      const relKey = releaseLesson(rawId, 'stage');
      if (relKey) return relKey;
    }
    if (isAnalytics(S) && rawId === 'wizard') return 'stageCtx_ana_wizard';
    if (isAnalytics(S) && rawId === 'questionnaire') return 'stageCtx_ana_questionnaire';
    if (rawId === 'grill-me' && isPitch(S)) return 'pitchBrief';
    if (isAnalytics(S) && rawId === 'handoff') return 'churnNeed';
    if (S.mission?.billing && isWfPick) return 'billBranchCtx';
    if (S.mission?.billing && rawId === 'wayfinder') return 'billIntro';
    if (rawId === 'handoff' && isCart(S)) return 'kitWhen';
    if (rawId === 'prototype' && isCart(S)) return 'couponTry';
    if (rawId === 'implement' && manualBuild(S)) return 'manualAdvice';
    if (rawId === 'subagent') return 'projectWhen';
    if (rawId === 'review_fix' && S.mission?.graph) return 'reviewChoiceHelpBodyV2';
    if (rawId === 'implement-spec') return 'graphRun';
    if (rawId === 'diagnose') return 'projectDiagnostic';
    if (rawId === 'triage' && S.mission?.scenarioId === 'wh-storm-triage') return 'inboxWhen';
    return null;
  }

  if (field === 'not' && S && getModePolicy(S).projectHistory) {
    if (S.mission?.release) {
      const relNot = releaseLesson(rawId, 'not');
      if (relNot) return relNot;
    }
    if (rawId === 'implement' && manualBuild(S)) return 'manualAvoid';
    if (rawId === 'subagent') return 'projectSubagentNot';
    if (rawId === 'triage') return 'inboxAvoid';
  }

  const baseKey = `learn_${fallbackId}_${field}`;
  if (S && getModePolicy(S).focusedTable) {
    const v2Key = V2_LEARN_COPY_KEYS[fallbackId] && V2_LEARN_COPY_KEYS[fallbackId][field];
    if (v2Key && typeof getLocaleEntry(loc, v2Key) === 'string') return v2Key;
  }
  return baseKey;
}

const STAGE_CARD_EFFECT_KEYS = {
  'wh-storm-triage': {
    triage: 'cardStageFx_s2_triage',
    implement: 'cardStageFx_s2_implement',
  },
  'wh-flaky-bug': {
    diagnose: 'cardStageFx_s3_diagnose',
    subagent: 'cardStageFx_s3_subagent',
  },
  'cart-oneclick-ui': {
    prototype: 'cardStageFx_s4_prototype',
    grill: 'cardStageFx_s4_grill',
  },
  'lena-pitch-offrepo': {
    'grill-me': 'cardStageFx_s5_grill-me',
    grill: 'cardStageFx_s5_grill',
    'deliver-plan': 'cardStageFx_s5_deliver-plan',
  },
  'auth-middleware-debt': {
    research: 'cardStageFx_s6_research',
    arch: 'cardStageFx_s6_arch',
    implement: 'cardStageFx_s6_implement',
  },
  'db-zero-downtime-map': {
    wayfinder: 'cardStageFx_s7_wayfinder',
    'to-spec': 'cardStageFx_s7_to-spec',
  },
  'ana-oauth-wall': {
    questionnaire: 'cardStageFx_s8_questionnaire',
    wizard: 'cardStageFx_s8_wizard',
    'await-reply': 'cardStageFx_s8_await',
    handoff: 'cardStageFx_s8_handoff',
  },
  'pay-nightshift-pack': {
    subagent: 'cardStageFx_s9_subagent',
    'implement-spec': 'cardStageFx_s9_implement-spec',
  },
  'pay-friday-boss': {
    research: 'cardStageFx_s10_research',
    questionnaire: 'cardStageFx_s10_questionnaire',
    'await-reply': 'cardStageFx_s10_await',
    wayfinder: 'cardStageFx_s10_wayfinder',
    wayfinder_pick_visibility: 'cardStageFx_s10_wf_visibility',
    wayfinder_pick_confirmation: 'cardStageFx_s10_wf_confirmation',
    wayfinder_pick_audience: 'cardStageFx_s10_wf_audience',
    prototype: 'cardStageFx_s10_prototype',
    wizard: 'cardStageFx_s10_wizard',
    'begin-demo': 'cardStageFx_s10_begin-demo',
  },
};

const DEFAULT_CARD_EFFECT_KEYS = {
  setup: 'cardStageFx_setup',
  grill: 'cardStageFx_grill',
  'grill-me': 'cardStageFx_grill-me',
  'to-spec': 'cardStageFx_to-spec',
  'to-tickets': 'cardStageFx_to-tickets',
  implement: 'cardStageFx_implement',
  'implement-spec': 'cardStageFx_implement-spec',
  triage: 'cardStageFx_triage',
  diagnose: 'cardStageFx_diagnose',
  arch: 'cardStageFx_arch',
  research: 'cardStageFx_research',
  prototype: 'cardStageFx_prototype',
  wayfinder: 'cardStageFx_wayfinder',
  questionnaire: 'cardStageFx_questionnaire',
  wizard: 'cardStageFx_wizard',
  'wait-what': 'cardStageFx_wait-what',
  handoff: 'cardStageFx_handoff',
  clear: 'cardStageFx_clear',
  compact: 'cardStageFx_compact',
  subagent: 'cardStageFx_subagent',
  'await-reply': 'cardStageFx_await-reply',
  'deliver-plan': 'cardStageFx_deliver-plan',
  'begin-demo': 'cardStageFx_begin-demo',
  review_fix: 'cardStageFx_review_fix',
  wait: 'cardStageFx_wait',
};

export function resolveCardStageEffectKey(S, actId) {
  if (!S || !getModePolicy(S).projectHistory) return null;
  const m = S.mission;
  if (!m || m.tutorial || m.retroWindow || Number(m.num || 1) < 2) return null;
  const rawId = String(actId || '');
  if (!rawId || rawId.startsWith('retro-') || rawId === 'retro_skip') return null;
  const isWfPick = rawId.startsWith('wayfinder_pick_');
  const fallbackId = isWfPick ? 'wayfinder' : rawId;

  if (m.scenarioId === 'cart-oneclick-ui' && rawId === 'handoff') {
    return isReadyForHandoffBack(m) ? 'cardStageFx_s4_handoff_back' : 'cardStageFx_s4_handoff_out';
  }
  if (m.scenarioId === 'db-zero-downtime-map' && isWfPick) {
    return 'cardStageFx_s7_branch';
  }
  const stageMap = STAGE_CARD_EFFECT_KEYS[m.scenarioId];
  if (stageMap && stageMap[rawId]) return stageMap[rawId];
  return DEFAULT_CARD_EFFECT_KEYS[fallbackId] || null;
}

function isSingleTicketFanoutBlockedV2(S, actId) {
  const m = S && S.mission;
  return Boolean(
    actId === 'implement-spec'
    && m
    && getModePolicy(S).focusedTable
    && m.multiTicket
    && m.ticketsDone
    && m.ticketsRemaining <= 1,
  );
}

// With a recorded graph only the incompatible pair needs another pass.
// Legacy runs price the entire batch. The contract guardrail saves one hour.
function integrationFix(m,discount) {
  return (m.graph ? 2 : 4) - Number(discount);
}

function hasContractReview(S) {
  const m = S.mission;
  if (m.graph) return m.reviewedGraphVersion === m.graphVersion && m.contractCheck === contractTarget(m);
  return m.nightSubagentChecked && (!getModePolicy(S).projectHistory || m.reviewedGraphVersion === (m.graphVersion || 1));
}

export function canNightSubagentPrecheck(S) {
  const m = S && S.mission;
  if (!m || !getModePolicy(S).focusedTable) return false;
  if (!m.multiTicket || !m.ticketsDone) return false;
  if (m.ticketsRemaining <= 1) return false;
  if (!knownSkills(m.num || 1, S).has('implement-spec')) return false;
  if (hasContractReview(S) || m.reviewBouncedOnce || m.pendingReviewChoice) return false;
  return getD4CompromiseFactors(S).length > 0;
}

export function assignmentOptions(S) {
  if (!getModePolicy(S).projectHistory) return [];
  const jobs = sourceJobs(S);
  if (canNightSubagentPrecheck(S)) jobs.push({
    target:contractTarget(S.mission),
    ...(S.mission.graph && {tickets:pendingContract(S.mission.graph).tickets, factors:getD4CompromiseFactors(S)}),
    labelKey:'projectContracts',resultKey:'projectChecked',next:'implement-spec',
  });
  return jobs;
}

function canSubagentHelp(S) {
  if (getModePolicy(S).projectHistory) return assignmentOptions(S).length > 0;
  const m = S.mission;
  if (S.stack.some((b) => b.noise && !b.jargon && b.tokensK >= 18)) return true;
  if (getModePolicy(S).focusedTable) {
    return canNightSubagentPrecheck(S);
  }
  if (!m.subagentReviewed && (
    getUnderlyingReviewRisk(S, 'implement') > 0
    || getUnderlyingReviewRisk(S, 'implement-spec') > 0
    || S.contextK > getEffectiveSmartMax(S)
    || m.windowCompacted
    || m.noisySpec
  )) {
    return true;
  }
  return false;
}

export function getSubagentNetAfterK(S) {
  if (getModePolicy(S).projectHistory) return S.contextK + tokenCost(S,'subagent');
  const noisyBlocks = (S.stack || []).filter((b) => b.noise && !b.jargon);
  const heaviestNoise = noisyBlocks.reduce((best, b) => (!best || b.tokensK > best.tokensK ? b : best), null);
  const removedK = !getModePolicy(S).projectHistory && heaviestNoise && heaviestNoise.tokensK >= 18 && canSubagentHelp(S) ? heaviestNoise.tokensK : 0;
  const summaryCost = tokenCost(S, 'subagent');
  return Math.max(0, (S.contextK || 0) - removedK + summaryCost);
}

export function getCompactAfterK(S) {
  const prevK = S ? (S.contextK || 0) : 0;
  const ratio = !isCampaignRetroMode(S) && hasChip(S, 'smart_compact') ? 0.34 : 0.45;
  return Math.max(8, Math.round(prevK * ratio));
}

export function getDeclarativeGuardrailPreviews(S, actId) {
  if (!S || !S.mission || S.mission.retroWindow || !isCampaignRetroMode(S) || !actId) return [];
  const m = S.mission;
  const out = [];
  let rawNextK = S.contextK || 0;
  let willTornado = false;
  if (actId === 'subagent') {
    const sp = getSubagentPreview(S);
    rawNextK = sp.nextK;
    willTornado = Boolean(sp.willTornado);
  } else if (actId !== 'clear' && actId !== 'compact' && actId !== 'handoff') {
    const addK = tokenCost(S, actId);
    if (Number.isFinite(addK)) {
      rawNextK = Math.max(0, (S.contextK || 0) + addK);
      willTornado = rawNextK > ZONE_THRESHOLDS.RISK_MAX;
    }
  }
  const isDiagCheck = actId === 'diagnose'
    && m.bugActive
    && !m.bugFixed
    && (!isTwoStepDiagnoseActive(S) || Boolean(m.diagnoseRedTestReady));

  if (hasChip(S, 'tdd_seams') && getSynergyUsesLeft(S, 'tdd_seams') > 0) {
    if (willTornado) {
      out.push({ id: 'tdd_seams', file: CAMPAIGN_RETRO_FILE_BY_ID.tdd_seams, kind: 'dumb' });
    } else if (actId === 'implement' || actId === 'implement-spec') {
      out.push({ id: 'tdd_seams', file: CAMPAIGN_RETRO_FILE_BY_ID.tdd_seams, kind: 'build' });
    }
  }

  if (hasChip(S, 'smart_compact') && getSynergyUsesLeft(S, 'smart_compact') > 0) {
    if (actId === 'compact') {
      out.push({ id: 'smart_compact', file: CAMPAIGN_RETRO_FILE_BY_ID.smart_compact, kind: 'compact_action' });
    } else if (!willTornado && m.windowCompacted && !m.reviewBouncedOnce && (actId === 'implement' || isDiagCheck)) {
      out.push({ id: 'smart_compact', file: CAMPAIGN_RETRO_FILE_BY_ID.smart_compact, kind: 'compacted_window' });
    }
  }

  if (hasChip(S, 'double_review') && !willTornado && !m.reviewBouncedOnce && (actId === 'implement' || isDiagCheck)) {
    const afterRisk = getUnderlyingReviewRisk(S, actId, { ignoreGlossaryMismatch: true });
    const beforeRisk = getUnderlyingReviewRisk(S, actId, { excludeChipId: 'double_review', ignoreGlossaryMismatch: true });
    if (beforeRisk > afterRisk) {
      out.push({
        id: 'double_review',
        file: CAMPAIGN_RETRO_FILE_BY_ID.double_review,
        kind: 'review_cut',
        beforeRisk,
        afterRisk,
      });
    }
  }

  if (hasChip(S, 'spec_fanout') && getSynergyUsesLeft(S, 'spec_fanout') > 0 && !willTornado && !m.reviewBouncedOnce) {
    if (actId === 'implement-spec' && getD4CompromiseFactors(S).length > 0) {
      out.push({ id: 'spec_fanout', file: CAMPAIGN_RETRO_FILE_BY_ID.spec_fanout, kind: 'd4_cut', graph:Boolean(m.graph) });
    } else if (actId === 'implement' && m.noisySpec && rawNextK <= getEffectiveSmartMax(S)) {
      out.push({ id: 'spec_fanout', file: CAMPAIGN_RETRO_FILE_BY_ID.spec_fanout, kind: 'noisy_spec_cut' });
    }
  }

  return out;
}

export function getEndHygieneFactKey(S) {
  const shelf = (S && S.shelf) || {};
  const trail = (S && S.trail) || {};
  const m = (S && S.mission) || {};
  const hasGlossary = Boolean(shelf.glossary);
  const glossaryVague = Boolean(
    hasGlossary && (
      shelf.glossaryWording === 'vague'
      || trail.glossaryBounced
      || m.glossaryProofResult === 'mismatch'
    ),
  );
  const debtClean = Boolean(shelf.archDebtCleared || Number(trail.unresolvedDebt || 0) === 0);
  if (!hasGlossary) {
    return debtClean ? 'endFactHygieneNoGlossaryDebtClean' : 'endFactHygieneNoGlossaryDebtOpen';
  }
  if (glossaryVague) {
    return debtClean ? 'endFactHygieneGlossaryVagueDebtClean' : 'endFactHygieneGlossaryVagueDebtOpen';
  }
  return debtClean ? 'endFactHygieneGlossaryCleanDebtClean' : 'endFactHygieneGlossaryCleanDebtOpen';
}

export function getHandoffPreview(S, target) {
  if (isAnalytics(S) && S.mission.definition && S.mission.wizardDone && !S.mission.handoffExternalDone) {
    return {nextK:32,cap:32,removedAll:true,removedIds:S.stack.map(b => b.id),dir:'external'};
  }
  const packet = cartPacket(S, target);
  if (packet) return {
    nextK:packet.nextK,cap:packet.nextK,removedAll:true,removedIds:S.stack.map(b => b.id),
    dir:S.mission.prototyped ? 'back' : 'out',
  };
  const curK = S ? (S.contextK || 0) : 0;
  const m = S && S.mission;
  const cap = getHandoffCapK(S);
  const isOut = Boolean(m && isReadyForHandoffOut(m));
  const isBack = Boolean(m && isReadyForHandoffBack(m));
  const isExt = Boolean(m && isReadyForHandoffExternal(m));
  if ((isOut || isExt) && curK > cap) {
    return {
      nextK: cap,
      cap,
      removedAll: true,
      removedIds: (Array.isArray(S.stack) ? S.stack : []).map((b) => b.id),
      dir: isOut ? 'out' : 'external',
    };
  }
  return {
    nextK: curK,
    cap,
    removedAll: false,
    removedIds: [],
    dir: isBack ? 'back' : (isOut ? 'out' : (isExt ? 'external' : 'none')),
  };
}

export function getSubagentPreview(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const curK = S ? (S.contextK || 0) : 0;
  const m = S && S.mission;
  const stack = Array.isArray(S && S.stack) ? S.stack : [];
  const noisyBlocks = stack.filter((b) => b && b.noise && !b.jargon);
  const heaviestNoise = noisyBlocks.reduce((best, b) => (!best || b.tokensK > best.tokensK ? b : best), null);
  const removedK = !getModePolicy(S).projectHistory && heaviestNoise && heaviestNoise.tokensK >= 18 && canSubagentHelp(S) ? heaviestNoise.tokensK : 0;
  const summaryCost = tokenCost(S, 'subagent');
  const rawNextK = Math.max(0, curK - removedK + summaryCost);
  const willTornado = rawNextK > ZONE_THRESHOLDS.RISK_MAX;
  const nextK = willTornado ? 172 : rawNextK;
  return {
    nextK,
    rawNextK,
    willTornado,
    summaryCost,
    removedK,
    removedIds: (removedK > 0 && !willTornado && heaviestNoise) ? [heaviestNoise.id] : [],
    removedBlockLabel: (removedK > 0 && heaviestNoise)
      ? resolveStackBlockLabel(heaviestNoise, loc, m ? m.scenarioId : null)
      : '',
  };
}

// The Stack contains both working notes and records of writes to Repo Files.
// A /clear removes both kinds of block, but the files themselves survive.
const STACK_FILE_IDS = {
  stack_setup_docs: 'docs-agents',
  stack_spec_done: 'spec',
  stack_tickets_graph: 'tickets',
  stack_research_done: 'research-doc',
  stack_questionnaire_done: 'questionnaire-doc',
  stack_wayfinder_map: 'wayfinder-map',
  stack_proto_done: 'prototype-branch',
  stack_wizard_done: 'wizard-sh',
  stack_arch_survey: 'arch-candidate',
};

export function getClearPreview(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const m = S && S.mission;
  const stack = Array.isArray(S && S.stack) ? S.stack : [];
  const files = S && S.shelf ? getShelfItems(S, loc).filter((item) => item.scope !== 'tracker' && !item.id.startsWith('chip-')) : [];
  const saved = new Set(files.map((item) => item.id));
  const unsavedWorkingBlocks = [];
  for (const b of stack) {
    if (!b || b.noise || saved.has(STACK_FILE_IDS[b.msgKey])) continue;
    // The tracker and saved documents keep their own copies of these inputs.
    if (m?.auth && b.materialId && [m.auth.task, m.auth.research, m.auth.adr].includes(b.materialId)) continue;
    let label = resolveStackBlockLabel(b, loc, m?.scenarioId);
    if (b.msgKey === 'stack_grill_docs' && saved.has('glossary')) {
      if (!m?.multiTicket || !m.needsGrill || saved.has('spec')) continue;
      label = i18nT(loc, 'clearInterviewNotes');
    }
    unsavedWorkingBlocks.push({ id: b.id, tokensK: b.tokensK || 0, label });
  }
  return {
    nextK: 0,
    removedIds: stack.map((b) => b.id),
    removedAll: stack.length > 0,
    preservedFiles: files.map((item) => item.code),
    unsavedWorkingBlocks,
  };
}

export function getActiveDilemmas(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const m = S.mission;
  if (!m || m.retroWindow || m.pendingReviewChoice || m.pendingGlossaryChoice || m.pendingWayfinderChoice || (S.run && S.run.active && S.run.phase !== 'stage')) {
    return [];
  }
  const known = knownSkills(m.num || 1, S);
  const dailyMod = S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;
  const out = [];
  if (!m.grilled && known.has('grill') && known.has('grill-me') && S.hoursLeft >= hourCost(S, 'grill')) {
    out.push(localizeDilemma(DILEMMAS['grill-vs-docs'], loc));
  }
  if (dailyMod !== 'no_compact' && known.has('compact') && S.contextK > getEffectiveSmartMax(S) && S.contextK <= ZONE_THRESHOLDS.RISK_MAX) {
    out.push(localizeDilemma(DILEMMAS['risk-vs-clear'], loc));
  }
  if (m.mudDebt && !m.archSurveyed && !m.archRefactored && known.has('arch')) {
    out.push(localizeDilemma(DILEMMAS['debt-vs-speed'], loc));
  }
  if (dailyMod !== 'single_implement' && known.has('implement-spec') && m.multiTicket && m.ticketsDone && (!m.humanWall || m.wizardDone)) {
    const dilemma = localizeDilemma(DILEMMAS['serial-vs-parallel'], loc);
    out.push(S.project ? {...dilemma,title:i18nT(loc,'graphChoose'),summary:i18nT(loc,'graphTime')} : dilemma);
  }
  if (m.auth || m.billing || m.release || isAnalytics(S)) {
    const legal = legalActionIds(S);
    return out.filter(item => legal.includes(item.left) && legal.includes(item.right));
  }
  return out;
}

const PREP_ITEM_KEY_BY_ID = {
  setup: 'prepItem_setup',
  'wait-what': 'prepItem_wait_what',
  triage: 'prepItem_triage',
  diagnose: 'prepItem_diagnose',
  research: 'prepItem_research',
  questionnaire: 'prepItem_questionnaire',
  wayfinder: 'prepItem_wayfinder',
  prototype: 'prepItem_prototype',
  handoff: 'prepItem_handoff',
  grill: 'prepItem_grill',
  wizard: 'prepItem_wizard',
};

export function getStagePrepItems(S, locale = DEFAULT_LOCALE) {
  const m = S && S.mission;
  if (!m || m.retroWindow || (S.boss && S.boss.active) || (S.run && S.run.active && S.run.phase !== 'stage')) {
    return [];
  }
  const loc = ensureLocale(locale);
  const items = [];
  const pushCheck = (id, done) => {
    const key = id === 'prototype' && isCart(S) ? 'couponTry' : id === 'grill' && m.num === 1 ? 'prepItem_grill_first' : PREP_ITEM_KEY_BY_ID[id];
    items.push({ id, done: Boolean(done), label: key ? i18nT(loc, key) : id });
  };
  const needsTrackerSetup = Boolean(
    !m.offRepo
    && (m.multiTicket || m.backlogChaos || m.epicScale)
    && (m.needsSetup || (m.num === 1 && !(S.run && S.run.active)) || !S.shelf.docsAgents)
  );
  if (needsTrackerSetup) pushCheck('setup', S.shelf.docsAgents);
  if (!m.release && (m.jargonFog || m.hadJargon)) pushCheck('wait-what', m.jargonCleared);
  if (m.backlogChaos) pushCheck('triage', m.triaged);
  if (m.bugActive) pushCheck('diagnose', m.bugFixed);
  if (m.externalUnknown) pushCheck('research', m.researched);
  if (m.stakeholderBlocked) pushCheck('questionnaire', m.questionnaireDone);
  if (m.epicScale) pushCheck('wayfinder', m.wayfound);
  if (m.uiFog) pushCheck('prototype', m.prototypeReturned);
  if (m.handoffExternal) pushCheck('handoff', m.handoffExternalDone);
  if (m.needsGrill) pushCheck('grill', m.grilled);
  if (m.humanWall) pushCheck('wizard', m.wizardDone);
  return items;
}

export function getStagePrepProgress(S) {
  const items = getStagePrepItems(S);
  return {
    done: items.filter((it) => it.done).length,
    total: items.length,
  };
}

function getHiddenQueuedSkills(S, visibleIds, locale = DEFAULT_LOCALE) {
  const m = S && S.mission;
  if (!m || m.retroWindow || (S.boss && S.boss.active) || (S.run && S.run.active && S.run.phase !== 'stage')) {
    return [];
  }
  const loc = ensureLocale(locale);
  const known = knownSkills(m.num || 1, S);
  const visible = new Set(visibleIds || []);
  const pending = [];
  if (!S.shelf.docsAgents && (m.multiTicket || m.backlogChaos || m.epicScale)) pending.push('setup');
  if (!m.release && m.jargonFog && !m.jargonCleared) pending.push('wait-what');
  if (m.backlogChaos && !m.triaged) pending.push('triage');
  if (m.bugActive && !m.bugFixed) pending.push('diagnose');
  if (m.externalUnknown && !m.researched) pending.push('research');
  if (!m.release?.pending && m.stakeholderBlocked && !m.questionnaireDone) pending.push('questionnaire');
  if (m.epicScale && !m.wayfound) pending.push('wayfinder');
  if (m.humanWall && !m.wizardDone) pending.push('wizard');
  if (m.uiFog && !m.prototyped) pending.push('prototype');
  return pending
    .filter((id) => known.has(id) && !visible.has(id))
    .map((id) => {
      const meta = SKILLS[id];
      const cmdEntry = getLocaleEntry(loc, `act_${id}_cmd`);
      const labelEntry = getLocaleEntry(loc, `act_${id}_ru`);
      return {
        id,
        cmd: typeof cmdEntry === 'string' ? cmdEntry : ((meta && meta.cmd) || `/${id}`),
        label: typeof labelEntry === 'string' ? labelEntry : ((meta && meta.ru) || id),
      };
    });
}

function getCardReadinessBadge(_S, _id, _loc = DEFAULT_LOCALE) {
  // Strict R14 (ADR 0003 / 0005 / 0006): never display global ⏳ wait badges or soft-dim hand cards.
  // Players read symptoms from dialogue, Context Stack, and Repo Files (only unaffordable hours disable cards).
  return null;
}

export function getActiveSymptoms(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const m = S.mission;
  if (!m || m.retroWindow || (S.run && S.run.active && S.run.phase !== 'stage')) return [];
  const list = [];
  if (!S.shelf.docsAgents && (m.multiTicket || m.backlogChaos || m.epicScale)) {
    list.push({ id: 'no-setup', label: i18nT(loc, 'core_symptom_no-setup') });
  }
  if (m.offRepo && !m.grilled) list.push({ id: 'off-repo', label: i18nT(loc, 'core_symptom_off-repo') });
  if (!m.release && m.jargonFog && !m.jargonCleared) list.push({ id: 'jargon', label: i18nT(loc, 'core_symptom_jargon') });
  if (m.backlogChaos && !m.triaged) list.push({ id: 'backlog', label: i18nT(loc, 'core_symptom_backlog') });
  if (m.bugActive && !m.bugFixed) list.push({ id: 'bug', label: i18nT(loc, 'core_symptom_bug') });
  if (m.externalUnknown && !m.researched) {
    list.push({ id: 'api', label: i18nT(loc, m.offRepo ? 'core_symptom_external_facts' : 'core_symptom_api') });
  }
  if (m.stakeholderBlocked && !m.questionnaireDone) list.push({ id: 'stakeholder', label: i18nT(loc, 'core_symptom_stakeholder') });
  if (m.epicScale && !m.wayfound) list.push({ id: 'epic', label: i18nT(loc, 'core_symptom_epic') });
  if (m.mudDebt && !m.archRefactored) list.push({ id: 'mud', label: i18nT(loc, 'core_symptom_mud', { k: getDebtTaxK(S) || 6 }) });
  if (m.uiFog && !m.prototypeReturned) list.push({ id: 'ui-fog', label: i18nT(loc, 'core_symptom_ui-fog') });
  if (m.handoffExternal && !m.handoffExternalDone) list.push({ id: 'handoff-external', label: i18nT(loc, 'core_symptom_handoff_external') });
  if (m.humanWall && !m.wizardDone) list.push({ id: 'human-wall', label: i18nT(loc, 'core_symptom_human-wall') });
  if (S.zone && S.zone.id === 'risk') {
    list.push({ id: 'risk-zone', label: i18nT(loc, 'core_symptom_risk-zone', { smartMax: getEffectiveSmartMax(S) }) });
  }
  if (S.zone && S.zone.id === 'dumb') list.push({ id: 'dumb-zone', label: i18nT(loc, 'core_symptom_dumb-zone') });
  return list;
}

const ACT2_NEW_SYMPTOM_BY_STAGE = Object.freeze({
  4: 'ui-fog',
  5: 'jargon',
  6: 'api',
});

function getVisibleSymptoms(S, locale = DEFAULT_LOCALE) {
  const policy = getModePolicy(S);
  const m = S && S.mission;
  if (!m || m.retroWindow || (S.run && S.run.active && S.run.phase !== 'stage')) return [];
  if (!policy.steppedAct2Badges) {
    return S.showSymptomBadges ? getActiveSymptoms(S, locale) : [];
  }
  if ((Number(S.campaignRunCount) || 0) > 0) return [];
  if (m.act === 1) {
    if (!S.showSymptomBadges) return [];
    const all = getActiveSymptoms(S, locale);
    return m.num === 1 ? all.filter((sym) => sym.id !== 'no-setup') : all;
  }
  if (m.act === 2) {
    const newSymId = ACT2_NEW_SYMPTOM_BY_STAGE[m.num];
    if (!newSymId) return [];
    return getActiveSymptoms(S, locale)
      .filter((sym) => sym.id === newSymId)
      .map((sym) => ({ ...sym, calm: true }));
  }
  return [];
}

// --- Smart Hand & Boundary Controls ---

function boundaryIds(known, S = null) {
  const modId = S && S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;
  return ['clear', 'handoff', 'subagent', 'compact'].filter((id) => {
    if (!known.has(id)) return false;
    if (id === 'subagent' && getModePolicy(S).projectHistory && !canSubagentHelp(S)) return false;
    if (modId === 'no_compact' && id === 'compact') return false;
    return true;
  });
}

function getUnlockedBoundaryIds(S) {
  if (S.boss && S.boss.active) return [];
  if (S.run && S.run.active && S.run.phase !== 'stage') return [];
  const m = S.mission;
  if (!m || m.pendingReviewChoice || m.pendingGlossaryChoice || m.pendingWayfinderChoice) return [];
  if (m.retroWindow) {
    if (isCampaignRetroMode(S)) {
      return m.retroCleared ? [] : ['clear'];
    }
    return ['clear'];
  }
  const known = knownSkills(m.num || 1, S);
  const boundaries = boundaryIds(known, S);
  if (!S.shelf.docsAgents && m.num === 1 && !(S.run && S.run.active)) {
    return S.contextK > 95 ? boundaries : ['clear'];
  }
  return boundaries;
}

function hashPhaseKey(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function selectFocusedTable(S) {
  const m = S && S.mission;
  if (!m) {
    return {
      phaseKey: 'empty',
      basePhaseKey: 'empty',
      cap: 3,
      focusIds: [],
      moreSkills: [],
      moreBoundaries: [],
      directWayfinderBranches: false,
    };
  }
  const policy = getModePolicy(S);
  const known = knownSkills(m.num || 1, S);
  if (m.release) return releaseHand(S,canSubagentHelp(S));
  if (m.billing) return billingHand(m,S.handSlots);
  if (m.auth) {
    if (m.researched) known.delete('research');
    else known.delete('implement');
    if (m.archSurveyed) known.delete('arch');
    if (!m.archSurveyed || m.archPlanned || !m.researched) known.delete('grill');
  }
  if (isAnalytics(S)) return analyticsHand(m,S.handSlots);
  if (isPitch(S) && m.pitch) {
    return {phaseKey:'delivery',basePhaseKey:'delivery',cap:2,focusIds:['deliver-plan','clear'],
      moreSkills:[],moreBoundaries:[],directWayfinderBranches:false};
  }
  if (policy.projectHistory && !canSubagentHelp(S)) known.delete('subagent');
  if (policy.projectHistory && m.num === 2 && m.triaged) known.delete('triage');
  if (isReceipt(S) && m.grilled && (m.grillSource === 'shelf' || m.specDone)) {
    known.delete('grill');
    known.delete('grill-me');
  }
  const knownBoundaries = boundaryIds(known, S);
  const knownSkillIds = ALL_HAND_IDS.filter((id) => known.has(id) && !isSingleTicketFanoutBlockedV2(S, id));
  const wf = S.shelf && S.shelf.wayfinderMap;
  const openWfBranches = (wf && !m.wayfound && Array.isArray(wf.tickets))
    ? wf.tickets.filter((t) => t && !t.resolved)
    : [];
  const directWfBranches = Boolean(
    policy.directWayfinderBranchCards
    && wf
    && !m.wayfound
    && !m.wayfinderJustWorkedInWindow
    && openWfBranches.length > 0,
  );
  const wfNeedsClear = Boolean(wf && !m.wayfound && m.wayfinderJustWorkedInWindow);
  const isNightMulti = Boolean(m.multiTicket && m.ticketsDone);
  const needsWizardAfterTickets = Boolean(isNightMulti && m.humanWall && !m.wizardDone);
  const isCompromisedD4 = Boolean(canNightSubagentPrecheck(S) && known.has('subagent'));

  // Layer B: observable stage phase (strictly from observable world state)
  let basePhaseKey = 'opening';
  if (Array.isArray(m.milestones) && m.milestones.length >= 3) {
    const m1Open = (m.jargonFog && !m.jargonCleared)
      || (m.externalUnknown && !m.researched)
      || (m.stakeholderBlocked && !m.questionnaireDone);
    const m2Open = (m.epicScale && !m.wayfound)
      || (m.uiFog && !m.prototypeReturned);
    if (m.ticketsDone && (!m.humanWall || m.wizardDone)) basePhaseKey = 'night';
    else if (m1Open) basePhaseKey = 'milestone_1';
    else if (m2Open) basePhaseKey = 'milestone_2';
    else basePhaseKey = 'milestone_3';
  } else if ((m.twoStepDiagnose || policy.projectHistory) && m.bugActive && !m.bugFixed) {
    basePhaseKey = m.diagnoseRedTestReady ? 'step2' : 'opening';
  } else if (m.offRepo) {
    basePhaseKey = 'opening';
  } else if (isNightMulti && (!m.humanWall || m.wizardDone)) {
    basePhaseKey = 'night';
  } else if (m.num === 1) {
    basePhaseKey = (!m.grilled || !(S.shelf && S.shelf.docsAgents)) ? 'opening' : 'planning';
  } else if (m.backlogChaos) {
    basePhaseKey = !m.triaged ? 'opening' : 'night';
  } else if (m.uiFog) {
    basePhaseKey = !m.prototypeReturned ? 'opening' : 'planning';
  } else if (m.mudDebt) {
    basePhaseKey = !m.archSurveyed ? 'opening' : (!m.archPlanned ? 'planning' : 'night');
  } else if (m.epicScale) {
    basePhaseKey = !m.wayfound ? 'opening' : 'night';
  } else if (m.stakeholderBlocked || m.humanWall) {
    const openingBlockers = (m.stakeholderBlocked && !m.questionnaireDone) || (m.humanWall && !m.wizardDone);
    basePhaseKey = (openingBlockers && !m.grilled) ? 'opening' : (!m.grilled ? 'planning' : 'night');
  } else if (m.jargonFog) {
    basePhaseKey = !m.jargonCleared ? 'opening' : 'planning';
  } else {
    basePhaseKey = m.grilled ? (m.multiTicket ? 'planning' : 'night') : 'opening';
  }

  // Layer A: reactive world-state triggers (highest priority, max 2 slots except direct wayfinder branches)
  const smartMax = getEffectiveSmartMax(S);
  const riskMax = ZONE_THRESHOLDS.RISK_MAX;
  const noiseK = (S.stack || []).reduce((sum, b) => (b && b.noise && !b.jargon ? sum + (b.tokensK || 0) : sum), 0);
  const layerA = [];
  let layerTag = '';

  const pushLayerA = (id) => {
    if (id && (known.has(id) || String(id).startsWith('wayfinder_pick_')) && !layerA.includes(id)) {
      layerA.push(id);
    }
  };

  if (S.contextK > riskMax) {
    layerTag = 'tornado';
    pushLayerA('clear');
    pushLayerA('compact');
  } else if (wfNeedsClear) {
    layerTag = 'wf_clear';
    pushLayerA('clear');
    pushLayerA('wayfinder');
  } else if (directWfBranches) {
    const branchIds = openWfBranches.map((t) => `wayfinder_pick_${t.id}`);
    layerTag = `wf_branches_${openWfBranches.map((t) => t.id).join('_')}`;
    branchIds.forEach(pushLayerA);
    const jumpContrast = (wf && wf.destination === 'inplace') ? 'implement' : 'to-spec';
    pushLayerA(jumpContrast);
  } else if (S.contextK > smartMax) {
    layerTag = 'risk';
    const handoffRelevant = (m.uiFog && !m.prototypeReturned) || (m.handoffExternal && !m.handoffExternalDone);
    const planningOpen = Boolean(
      (m.jargonFog && !m.jargonCleared)
      || (m.externalUnknown && !m.researched)
      || (m.stakeholderBlocked && !m.questionnaireDone)
      || (m.backlogChaos && !m.triaged)
      || (m.bugActive && !m.bugFixed)
      || (m.epicScale && !m.wayfound)
      || (m.mudDebt && !m.archPlanned)
      || !m.grilled
      || (m.multiTicket && !m.ticketsDone),
    );
    if (handoffRelevant && known.has('handoff')) {
      pushLayerA('handoff');
    } else if (known.has('compact') && S.contextK >= getCompactMinK(S) && planningOpen) {
      pushLayerA('compact');
      pushLayerA('clear');
    } else if (noiseK >= 18 && known.has('subagent')) {
      pushLayerA('subagent');
      pushLayerA('clear');
    } else {
      pushLayerA('clear');
    }
  } else if (isCompromisedD4) {
    layerTag = 'd4_compromised';
    pushLayerA('subagent');
  }

  let cap = 3;
  let picked = [];
  if (directWfBranches) {
    cap = Math.max(3, Math.min(4, layerA.length));
    picked = layerA.slice(0, cap);
  } else {
    const slotDef = CAMPAIGN_STAGE_SLOTS.find((sl) => sl.num === m.num) || null;
    const phases = (m.focusPhases && typeof m.focusPhases === 'object')
      ? m.focusPhases
      : ((slotDef && slotDef.focusPhases) || {});
    let layerB = Array.isArray(phases[basePhaseKey]) ? phases[basePhaseKey].slice() : [];
    if (isReceipt(S) && m.jargonCleared && !m.grilled) layerB = ['grill','subagent','grill-me'];
    if (m.graph && isNightMulti) layerB = ['implement','implement-spec','clear'];
    if (needsWizardAfterTickets) {
      layerB = ['wizard', 'implement-spec', 'implement', 'clear'];
    }
    if (wfNeedsClear) {
      const jumpContrast = (wf && wf.destination === 'inplace') ? 'implement' : 'to-spec';
      layerB = [jumpContrast, ...layerB];
    }
    const isMultiPathPhase = Boolean(
      (m.focusCap === 4 && (basePhaseKey === 'opening' || basePhaseKey.startsWith('milestone_')))
      || isCompromisedD4,
    );
    cap = isMultiPathPhase ? 4 : 3;

    // Priority truncation when > cap: (1) Layer A reactive boundary (max 2), (2) Layer B phase set
    const addPicked = (id) => {
      if (!id || picked.length >= cap || picked.includes(id)) return;
      if (isSingleTicketFanoutBlockedV2(S, id)) return;
      if (known.has(id) || String(id).startsWith('wayfinder_pick_')) {
        picked.push(id);
      }
    };
    layerA.slice(0, 2).forEach(addPicked);
    layerB.forEach(addPicked);
    if (picked.length < 2) {
      addPicked('clear');
      knownSkillIds.forEach(addPicked);
    }
  }

  // R13: deterministic shuffle from (seed, stage, phaseKey) so order stays fixed inside the phase
  const phaseKey = layerTag ? `${basePhaseKey}:${layerTag}` : basePhaseKey;
  const phaseSalt = ((S.stage + 1) * 97 + (hashPhaseKey(phaseKey) % 997)) >>> 0;
  const shuffled = shuffleDeterministic(picked, S.seed, phaseSalt);
  // Keep surviving shortcuts, filling holes in seeded order (including a 4 → 3 shrink).
  const previous = S.handSlots || [];
  const pinned = shuffled.map((_, i) => picked.includes(previous[i]) && previous.indexOf(previous[i]) === i ? previous[i] : null);
  const incoming = shuffled.filter(id => !pinned.includes(id));
  const focusIds = pinned.map(id => id || incoming.shift());
  const focusSet = new Set(focusIds);
  const moreSkills = knownSkillIds.filter((id) => !focusSet.has(id) && !(directWfBranches && id === 'wayfinder'));
  const moreBoundaries = knownBoundaries.filter((id) => !focusSet.has(id));

  return {
    phaseKey,
    basePhaseKey,
    cap,
    focusIds,
    moreSkills,
    moreBoundaries,
    directWayfinderBranches: directWfBranches,
  };
}
// --- END selectFocusedTable ---

function computeHandLayout(S) {
  // Secret Boss Fighting Mode (Round 08 + 1B shuffle-bag & Phase 2 lock)
  if (S.boss && S.boss.active) {
    if (S.boss.bossHp <= 0 || S.boss.playerHp <= 0) return { legalIds: [], handSlots: null };
    const list = ['boss_clear', 'boss_wait_what', 'boss_grill', 'boss_subagent'];
    if (S.boss.phase >= 2) list.push('boss_wizard');
    list.push('boss_guard', 'boss_vibecode');
    if (S.boss.superCharge >= 100) list.push('boss_super');
    return { legalIds: list.filter((id) => id !== S.boss.lockedMoveId), handSlots: null };
  }

  // Free Run non-stage phases
  if (S.run && S.run.active) {
    if (S.run.phase === 'map') {
      const count = Array.isArray(S.run.currentChoices) ? S.run.currentChoices.length : 0;
      if (count <= 0) return { legalIds: [], handSlots: null };
      return { legalIds: count >= 2 ? ['choose_node_0', 'choose_node_1'] : ['choose_node_0'], handSlots: null };
    }
    if (S.run.phase === 'overtime_choice') {
      return { legalIds: ['finish_run', 'enter_overtime'], handSlots: null };
    }
    if (S.run.phase === 'finished') {
      return { legalIds: [], handSlots: null };
    }
  }

  const m = S.mission;
  // Mid-stage /code-review tactical choice — enforce hour affordability for review_fix (F3)
  if (m.pendingReviewChoice) {
    const fixHours = m.pendingReviewChoice.fixHours ?? 1;
    if (!getModePolicy(S).allowReviewPush) {
      const legalIds=S.hoursLeft>=fixHours?['review_fix']:[];
      if (m.release) legalIds.push('limit-demo','record-blocker');
      return {legalIds,handSlots:null};
    }
    return { legalIds: S.hoursLeft >= fixHours ? ['review_fix', 'review_push'] : ['review_push'], handSlots: null };
  }
  if (m.pendingGlossaryChoice) {
    return { legalIds: ['glossary_precise', 'glossary_vague'], handSlots: null };
  }
  if (m.pendingWayfinderChoice) {
    const wfOpts = Array.isArray(m.pendingWayfinderChoice.options)
      ? m.pendingWayfinderChoice.options.map((o) => (o && typeof o.id === 'string' ? o.id : '')).filter(Boolean)
      : [];
    return { legalIds: wfOpts, handSlots: null };
  }

  const filterAffordable = (ids) => ids.filter((id) => hourCost(S, id) <= S.hoursLeft);

  // Round 11 (Q7-A): Ironclad in-place slot stability — cards stay at their exact slot index 0..4!
  const stageSalt = S.stage * 97 + ((S.run && S.run.day) || 0) * 31 + (m.retroWindow ? 7 : 0);
  const slotOrder = shuffleDeterministic(ALL_HAND_IDS, S.seed, stageSalt);
  const sortStable = (arr) => arr.slice().sort((a, b) => slotOrder.indexOf(a) - slotOrder.indexOf(b));
  const computePinnedSlots = (arr) => {
    const desired = sortStable(arr).slice(0, 5);
    const prev = Array.isArray(S.handSlots) ? S.handSlots.slice(0, 5) : [];
    if (prev.length === 0) {
      return { slots: desired.slice(), ordered: desired };
    }
    const desiredSet = new Set(desired);
    const slotLen = Math.max(prev.length, desired.length);
    const result = new Array(slotLen).fill(null);
    const placed = new Set();
    // Keep EVERY surviving card at its EXACT prior slot index 0..4 (including 5->4 transitions!)
    for (let i = 0; i < prev.length; i++) {
      if (prev[i] && desiredSet.has(prev[i]) && !placed.has(prev[i])) {
        result[i] = prev[i];
        placed.add(prev[i]);
      }
    }
    // Fill only vacated slots with newly entering cards
    const incoming = desired.filter((id) => !placed.has(id));
    let ptr = 0;
    for (let i = 0; i < result.length && ptr < incoming.length; i++) {
      if (!result[i]) {
        result[i] = incoming[ptr++];
      }
    }
    while (ptr < incoming.length && result.length < 5) {
      result.push(incoming[ptr++]);
    }
    while (result.length > 0 && result[result.length - 1] === null) {
      result.pop();
    }
    return { slots: result, ordered: result.filter(Boolean) };
  };
  const known = knownSkills(m.num || 1, S);
  const boundaries = boundaryIds(known, S);
  const dailyMod = S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;

  // Fix #41: NO 'wait' (Пропустить час) inside /retro window!
  if (m.retroWindow) {
    const choices = m.retroChoices && m.retroChoices.length ? m.retroChoices : pickRetroChoices(S);
    if (isCampaignRetroMode(S)) {
      if (m.retroCleared) {
        return { legalIds: [...(choices.length > 0 ? ['retro-log'] : []), 'retro_skip'], handSlots: null };
      }
      const retroActs = [];
      if (choices.length >= 1) retroActs.push('retro-a');
      if (choices.length >= 2) retroActs.push('retro-b');
      return { legalIds: [...retroActs, 'clear', 'retro_skip'], handSlots: null };
    }
    const salvageActs = S.shelf.retroChips.length >= getMaxRetroSlots(S)
      ? ['retro-salvage-hours', 'retro-salvage-heal']
      : [];
    if (m.retroCleared) {
      return { legalIds: [...(choices.length > 0 ? ['retro-log'] : []), ...salvageActs, 'clear'], handSlots: null };
    }
    const retroActs = [];
    if (choices.length >= 1) retroActs.push('retro-a');
    if (choices.length >= 2) retroActs.push('retro-b');
    if (choices.length >= 3) retroActs.push('retro-c');
    return { legalIds: [...retroActs, ...salvageActs, 'clear'], handSlots: null };
  }

  // ship_week_v2 Focused Table (Hybrid B+C): pure pre-verdict focus row + full unlocked More catalog
  if (getModePolicy(S).focusedTable) {
    const ft = selectFocusedTable(S);
    const allIds = m.release?.candidate ? ft.focusIds : [...ft.focusIds, ...ft.moreSkills, ...ft.moreBoundaries, 'wait'];
    return {
      legalIds: filterAffordable(allIds),
      handSlots: ft.focusIds.slice(),
      focusedTable: ft,
    };
  }

  if (!S.shelf.docsAgents && m.num === 1 && !(S.run && S.run.active)) {
    const openingPool = ['setup', ...(m.grilled ? [] : ['grill']), 'to-spec'].filter((id) => known.has(id));
    const { slots, ordered } = computePinnedSlots(openingPool);
    const openingBoundaries = S.contextK > 95 ? boundaries : ['clear'];
    return { legalIds: filterAffordable([...ordered, ...openingBoundaries, 'wait']), handSlots: slots };
  }

  const activeObstacles = [];
  if (!S.shelf.docsAgents && (m.multiTicket || m.backlogChaos || m.epicScale)) activeObstacles.push('setup');
  if (m.jargonFog && !m.jargonCleared) activeObstacles.push('wait-what');
  if (m.backlogChaos && !m.triaged) activeObstacles.push('triage');
  if (m.bugActive && !m.bugFixed) activeObstacles.push('diagnose');
  if (m.externalUnknown && !m.researched) activeObstacles.push('research');
  if (m.stakeholderBlocked && !m.questionnaireDone) activeObstacles.push('questionnaire');
  if (m.epicScale && !m.wayfound) activeObstacles.push('wayfinder');
  if (m.humanWall && !m.wizardDone) activeObstacles.push('wizard');

  const required = [];
  const pushReq = (id) => {
    if (dailyMod === 'single_implement' && id === 'implement-spec') return;
    if (id && known.has(id) && !required.includes(id)) required.push(id);
  };

  activeObstacles.slice(0, 2).forEach(pushReq);

  // Always keep /prototype visible while uiFog is unsolved (Fix #41: even before grilling!)
  if (m.uiFog && !m.prototyped) pushReq('prototype');

  // Dilemma 3: arch vs feature
  if (m.mudDebt && !m.archSurveyed && known.has('arch')) pushReq('arch');
  if (m.archSurveyed && !m.archPlanned && known.has('grill')) pushReq('grill');

  // Dilemma 1: /grill-with-docs vs /grill-me
  if (!m.grilled) {
    pushReq('grill');
    pushReq('grill-me');
  } else {
    if (m.multiTicket && !m.specDone) pushReq('to-spec');
    if (m.multiTicket && m.specDone && !m.ticketsDone) pushReq('to-tickets');
    if (m.multiTicket && m.ticketsDone) {
      pushReq('implement');
      pushReq('implement-spec');
      if (m.denisDecoy === 'triage-own-tickets' && known.has('triage')) pushReq('triage');
    } else if (!m.multiTicket && !m.bugOnly && !m.offRepo) {
      pushReq('implement');
    }
  }

  const targetSize = required.length >= 5 ? 5 : (required.length === 4 ? 4 : Math.min(5, Math.max(4, required.length + 1)));
  const cards = required.slice(0, 5);

  const pushFill = (id) => {
    if (dailyMod === 'single_implement' && id === 'implement-spec') return;
    if ((id === 'grill' || id === 'grill-me') && m.grilled && !(m.archSurveyed && !m.archPlanned)) return;
    if (id && known.has(id) && !cards.includes(id) && cards.length < targetSize) cards.push(id);
  };

  activeObstacles.slice(2).forEach(pushFill);

  const hasDebtTrailWithoutMud = Boolean(!m.mudDebt && S.trail && S.trail.unresolvedDebt > 0 && !(S.shelf && S.shelf.archDebtCleared));
  const foreignOnramps = shuffleDeterministic(
    ONRAMP_IDS.filter((id) => {
      if (!known.has(id) || activeObstacles.includes(id) || cards.includes(id)) return false;
      // Round 10: Don't deal /arch as a fake trap on Stage 7+ when debt trail badge is visible
      if (id === 'arch' && hasDebtTrailWithoutMud) return false;
      return true;
    }),
    S.seed,
    stageSalt + 3,
  );
  if (!m.multiTicket && !m.bugOnly && !m.offRepo && known.has('implement')) pushFill('implement');
  pushFill(foreignOnramps[0]);
  shuffleDeterministic(FLOW_IDS, S.seed, stageSalt + 5).forEach(pushFill);
  foreignOnramps.slice(1).forEach(pushFill);

  const { slots, ordered } = computePinnedSlots(cards);
  const hackExtra = getAvailableDenisHack(S) ? ['denis_hack'] : [];
  return { legalIds: filterAffordable([...ordered, ...boundaries, ...hackExtra, 'wait']), handSlots: slots };
}

export function syncHandSlots(S) {
  if (!S || !S.mission) return Array.isArray(S && S.handSlots) ? S.handSlots : [];
  const layout = computeHandLayout(S);
  if (layout.handSlots !== null) {
    S.handSlots = layout.handSlots.slice();
  }
  return Array.isArray(S.handSlots) ? S.handSlots : [];
}

// Pure, before any verdict or RNG. Consumers can inspect this repeatedly.
export function campaignForecast(S, id, target) {
  const m = S.mission;
  const hours = hourCost(S, id);
  const cost = tokenCost(S, id);
  const nextK = id === 'clear' ? 0 : id === 'compact' ? getCompactAfterK(S)
    : id === 'handoff' ? getHandoffPreview(S,target).nextK : id === 'subagent' ? getSubagentNetAfterK(S)
    : S.contextK + cost;
  const reviewRisk = getReviewRisk(S, id, { ignoreGlossaryMismatch: true });
  const requirements = [];
  if (TRACKER_SKILLS.has(id) && !S.shelf.docsAgents) requirements.push('setup');
  if (['to-spec','to-tickets','implement','implement-spec'].includes(id)) {
    const blocker=firstBlocker(m,id);
    if (blocker) requirements.push(blocker.required);
  }
  if (id === 'to-tickets' && !m.specDone) requirements.push('to-spec');
  if ((id === 'implement' || id === 'implement-spec') && m.multiTicket && !m.ticketsDone) requirements.push('to-tickets');
  const riskyBuild = nextK > getEffectiveSmartMax(S);
  const standards = classifyReviewDefect(S, id, { riskyBuild }) === 'standards';
  const fan = getSynergyUsesLeft(S, 'spec_fanout') > 0;
  const couponFix = isCart(S) && isGlossaryMismatchBouncePending(S,id) ? GLOSSARY_FIX_HOURS : 0;
  const rework = couponFix + (!reviewRisk ? 0 : id === 'implement-spec' ? integrationFix(m,fan)
    : standards || (id === 'implement' && m.noisySpec && !riskyBuild && fan) ? 1 : 2);
  const linkedSource=m.sources?.find(source=>!source.embedded);
  const restoreInputs=linkedSource && ['clear','compact'].includes(id)
    ? requiredInputs({...S,stack:[]},linkedSource.requiredBy[0]) : [];
  const glossaryCheck = isCart(S) && m.glossaryWordingReadyForProof && ['implement','implement-spec'].includes(id);
  const job = id === 'subagent' ? assignmentOptions(S).find(x=>!target || x.target===target) : null;
  let followUp;
  if (job?.sourceId && ['diagnose','grill'].includes(job.next)) {
    const after = {...S, contextK:nextK, stack:[...S.stack, job], hoursLeft:S.hoursLeft-hours};
    followUp = campaignForecast(after, job.next);
  }
  const build = m.graph && ['implement','implement-spec'].includes(id) ? schedule(m.graph,id==='implement-spec',target) : null;
  if (job?.tickets) {
    const after = {...S,contextK:nextK,hoursLeft:S.hoursLeft-hours,
      mission:{...m,reviewedGraphVersion:m.graphVersion,contractCheck:job.target}};
    followUp = campaignForecast(after,'implement-spec');
  }
  const ticket = id === 'implement' && (build?.jobs[0]?.ticket || nextTicket(m));
  return { ...(build && {build}), ...(ticket && {ticket}), hours, cost, nextK, requirements, reviewRisk, rework, inputs:requiredInputs(S,id),
    ...(followUp && {followUp}),
    ...(restoreInputs.length && {restoreInputs}),
    ...(glossaryCheck && {conditionalRework:rework-couponFix+GLOSSARY_FIX_HOURS}),
    hoursAfter: S.hoursLeft - hours, hoursAfterRework: S.hoursLeft - hours - rework };
}

export function legalActionIds(S) {
  return computeHandLayout(S).legalIds;
}

// --- Canonical Recommendation (used by explicit P hint & solver verification) ---

function getDebtSettlementHpLoss(S) {
  const m = S && S.mission;
  if (!m || !m.mudDebt || m.archRefactored || m.archPlanned) return 0;
  const baseDebt = hasChip(S, 'deep_modules') ? 9 : 18;
  return damageAmount(S, baseDebt);
}

export function getGuaranteedActionHpLoss(S, actionId) {
  const empty = { riskZoneHpLoss: 0, compactedCloseHpLoss: 0, debtHpLoss: 0, immediateHpLoss: 0, total: 0 };
  if (!getModePolicy(S).hasRepoHealth) return empty;
  const m = S && S.mission;
  if (!m || m.retroWindow || m.pendingReviewChoice || m.pendingGlossaryChoice || m.pendingWayfinderChoice) {
    return empty;
  }
  const hasCompactedPenalty = Boolean(
    m.windowCompacted
    && !m.offRepo
    && !hasChip(S, 'smart_compact')
    && !hasChip(S, 'iron_lint')
  );
  if (actionId === 'denis_hack') {
    const hack = getAvailableDenisHack(S);
    if (!hack) return empty;
    const addK = tokenCost(S, 'denis_hack');
    if (addK > 0 && (S.contextK || 0) + addK > ZONE_THRESHOLDS.RISK_MAX) return empty;
    const immediateHpLoss = (hack.id === 'hack_ts_ignore' && m.bugOnly) ? 16 : 10;
    const closesBugOnly = Boolean(
      m.bugOnly
      && ((hack.id === 'hack_ts_ignore' && (!m.humanWall || m.wizardDone))
        || (hack.id === 'hack_copypaste' && m.bugFixed && m.humanWall && !m.wizardDone))
    );
    const compactedCloseHpLoss = (closesBugOnly && hasCompactedPenalty) ? 4 : 0;
    const debtHpLoss = closesBugOnly ? getDebtSettlementHpLoss(S) : 0;
    return {
      riskZoneHpLoss: 0,
      compactedCloseHpLoss,
      debtHpLoss,
      immediateHpLoss,
      total: immediateHpLoss + compactedCloseHpLoss + debtHpLoss,
    };
  }
  if (actionId === 'implement' || actionId === 'implement-spec') {
    const addK = tokenCost(S, actionId);
    if ((S.contextK || 0) + addK > ZONE_THRESHOLDS.RISK_MAX) return empty;
    if (m.jargonFog && !m.jargonCleared) return empty;
    if (firstBlocker(m)) return empty;
    if (m.humanWall && !m.wizardDone) return empty;
    if (actionId === 'implement-spec' && (!m.multiTicket || !m.ticketsDone)) return empty;
    if (actionId === 'implement' && (
      m.offRepo
      || m.bugOnly
      || !m.grilled
      || (m.multiTicket && (!m.ticketsDone || m.implementDirtyInWindow))
    )) {
      return empty;
    }
    const smartMax = getEffectiveSmartMax(S);
    const riskyBuild = ((S.contextK || 0) + addK) > smartMax;
    const riskZoneHpLoss = riskyBuild ? (hasChip(S, 'yolo_deploy') ? 10 : 5) : 0;
    const closesStage = actionId === 'implement-spec' || !m.multiTicket || (m.ticketsRemaining || 1) <= 1;
    const compactedCloseHpLoss = (closesStage && hasCompactedPenalty) ? 4 : 0;
    const debtHpLoss = closesStage ? getDebtSettlementHpLoss(S) : 0;
    return {
      riskZoneHpLoss,
      compactedCloseHpLoss,
      debtHpLoss,
      immediateHpLoss: 0,
      total: riskZoneHpLoss + compactedCloseHpLoss + debtHpLoss,
    };
  }
  if (actionId === 'diagnose' || actionId === 'wizard') {
    const addK = tokenCost(S, actionId);
    if ((S.contextK || 0) + addK > ZONE_THRESHOLDS.RISK_MAX) return empty;
    if (m.jargonFog && !m.jargonCleared) return empty;
    const diagBugOnlyActive = Boolean(actionId === 'diagnose' && m.bugOnly && m.bugActive && !m.bugFixed);
    const closesBugOnly = Boolean(
      m.bugOnly
      && ((actionId === 'diagnose' && m.bugActive && !m.bugFixed && (!m.humanWall || m.wizardDone))
        || (actionId === 'wizard' && m.bugFixed && m.humanWall && !m.wizardDone))
    );
    const diagRisky = diagBugOnlyActive && ((S.contextK || 0) + addK > getEffectiveSmartMax(S));
    const riskZoneHpLoss = diagRisky ? (hasChip(S, 'yolo_deploy') ? 10 : 5) : 0;
    const compactedCloseHpLoss = (closesBugOnly && hasCompactedPenalty) ? 4 : 0;
    const debtHpLoss = closesBugOnly ? getDebtSettlementHpLoss(S) : 0;
    return {
      riskZoneHpLoss,
      compactedCloseHpLoss,
      debtHpLoss,
      immediateHpLoss: 0,
      total: riskZoneHpLoss + compactedCloseHpLoss + debtHpLoss,
    };
  }
  return empty;
}

function getPendingBuildGuaranteedHpLoss(S, choice = null) {
  if (!getModePolicy(S).hasRepoHealth) {
    return { riskZoneHpLoss: 0, compactedCloseHpLoss: 0, debtHpLoss: 0, total: 0 };
  }
  const m = S && S.mission;
  const c = choice || (m && m.pendingReviewChoice);
  if (!m || !c) return { riskZoneHpLoss: 0, compactedCloseHpLoss: 0, debtHpLoss: 0, total: 0 };
  const meta = c.sourceMeta || {};
  const riskZoneHpLoss = meta.riskyBuild ? (hasChip(S, 'yolo_deploy') ? 10 : 5) : 0;
  const closesStage = !meta.multiTicketTicketOnly;
  const compactedCloseHpLoss = (
    closesStage
    && m.windowCompacted
    && !m.offRepo
    && !hasChip(S, 'smart_compact')
    && !hasChip(S, 'iron_lint')
  ) ? 4 : 0;
  const debtHpLoss = closesStage ? getDebtSettlementHpLoss(S) : 0;
  return {
    riskZoneHpLoss,
    compactedCloseHpLoss,
    debtHpLoss,
    total: riskZoneHpLoss + compactedCloseHpLoss + debtHpLoss,
  };
}

// Minimum remaining build time. Count mandatory rework, never assume a random bounce.
// Pending review still owns its ticket until finishPendingBuild runs.
export function buildDeadline(S, choice = S.mission?.pendingReviewChoice) {
  const m = S.mission;
  if (!m || m.release?.candidate || m.retroWindow || S.boss?.active || (S.run?.active && S.run.phase !== 'stage')) return null;
  if (!choice && (!m.multiTicket || !m.ticketsDone || hasBlockingOpenWork(S))) return null;
  const policy = getModePolicy(S);
  const fix = choice ? (choice.fixHours ?? 1) : 0;
  const intermediate = choice && (choice.sourceMeta?.multiTicketTicketOnly
    || (m.multiTicket && m.ticketsRemaining > 1 && choice.sourceAction !== 'implement-spec'));
  const remaining = choice ? (intermediate ? Math.max(1, m.ticketsRemaining - 1) : 0) : m.ticketsRemaining;
  const left = S.hoursLeft - fix;
  const dirty = !manualBuild(S) && Boolean(intermediate || m.implementDirtyInWindow);
  const clearH = hourCost(S, 'clear');
  const needsClear = remaining > 0 && (dirty || S.contextK + tokenCost(S, 'implement') > ZONE_THRESHOLDS.RISK_MAX);
  const clears = m.graph
    ? Number(S.contextK + remaining*tokenCost(S,'implement') > ZONE_THRESHOLDS.RISK_MAX)
    : (manualBuild(S) ? 0 : Math.max(0, remaining - 1)) + Number(needsClear);
  const mismatch = !choice && policy.independentGlossaryCheck && m.glossaryWordingReadyForProof
    && ambiguousCoupon(S) ? GLOSSARY_FIX_HOURS : 0;
  const repeatClear = hasChip(S, 'iron_lint') ? 2 : 1;
  const serial = (m.graph ? remaining
    : remaining * hourCost(S, 'implement')) + mismatch
    + (clears ? clearH + (clears - 1) * repeatClear : 0);
  const known = knownSkills(m.num || 1, S);
  const canFan = remaining > 0 && m.ticketsDone && known.has('implement-spec')
    && !(policy.focusedTable && remaining === 1)
    && !(S.daily?.active && S.daily.modifier?.id === 'single_implement');
  let fan = Infinity;
  let fanFirst = 'implement-spec';
  if (canFan) {
    const cost = hourCost(S, 'implement-spec');
    const conflict = policy.focusedTable && !choice && !m.reviewBouncedOnce
      && getD4CompromiseFactors(S).length && !hasContractReview(S);
    const rework = conflict ? integrationFix(m,getSynergyUsesLeft(S,'spec_fanout')>0) : 0;
    const fits = k => k + tokenCost({ ...S, contextK: k }, 'implement-spec') <= ZONE_THRESHOLDS.RISK_MAX;
    fan = cost + mismatch + rework;
    if (!fits(S.contextK)) {
      fanFirst = 'clear';
      fan += clearH;
    }
    // A pre-check can make a merge conflict uncertain, or offload enough noise to fit.
    if (known.has('subagent')) {
      const noise = policy.projectHistory ? 0 : Math.max(0, ...S.stack.filter(b => b.noise && !b.jargon && b.tokensK >= 18).map(b => b.tokensK));
      const subH = hourCost(S, 'subagent');
      const after = S.contextK - noise + tokenCost(S, 'subagent');
      const checked = subH + cost + mismatch;
      if ((noise || (conflict && canNightSubagentPrecheck(S))) && fits(after) && checked < fan) {
        fanFirst = 'subagent';
        fan = checked;
      }
    }
  }
  const requiredHours = fix + (remaining ? Math.max(1, Math.min(serial, fan)) : 0);
  const fatal = requiredHours > S.hoursLeft;
  return { requiredHours, remainingHours: S.hoursLeft, fatal, needsClear,
    hoursAfterFix: Math.max(0, left), serial, fanoutOnly: !fatal && left < serial, fanFirst };
}

function analyzeReviewFixDeadline(S, choice) {
  return buildDeadline(S, choice) || { fatal: false, fanoutOnly: false, hoursAfterFix: S.hoursLeft };
}

function isReviewFixFatal(S, choice = null) {
  return Boolean((choice || S.mission?.pendingReviewChoice) && analyzeReviewFixDeadline(S, choice || S.mission.pendingReviewChoice).fatal);
}

export function recommendAction(S, legal) {
  const legalList = Array.isArray(legal) ? legal : legalActionIds(S);
  const observation = observe(S);
  if (observation.buildDeadline?.fatal && (!S.mission.pendingReviewChoice || !observation.policy.allowReviewPush)) return null;
  return chooseOptimalAction(observation, legalList, { mode: 'optimal' });
}

// --- R14: Explicit Hint Request (NEVER automatic!) ---

function isCheckShiftStage(S) {
  const m = S && S.mission;
  if (!m || (S.boss && S.boss.active)) return false;
  if ((S.run && S.run.active) || (S.daily && S.daily.active)) return false;
  return Boolean(m.checkShift || m.num === 9);
}

export function requestHint(S, locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  const legal = legalActionIds(S);
  const actionId = (opts && typeof opts.actionId === 'string' && legal.includes(opts.actionId))
    ? opts.actionId
    : recommendAction(S, legal);
  if (S.boss && S.boss.active) {
    const rawAtk = S.boss.currentAttack || BOSS_ATTACKS.find((a) => a.id === S.boss.currentAttackId) || BOSS_ATTACKS[0];
    const atk = localizeBossAttack(rawAtk, loc, { hideSpoilerBadges: false });
    const isSuper = actionId === 'boss_super';
    const isGuard = actionId === 'boss_guard';
    const isFeint = Boolean(atk && atk.isFeint);
    const requestedLevel = opts && opts.level === 1 ? 1 : 2;
    const isHardMode = Boolean(S.settings && S.settings.hideBadgesFromAct1);

    if (requestedLevel === 1) {
      if (opts && opts.record && S) {
        S.symptomHintsUsed = (Number(S.symptomHintsUsed) || 0) + 1;
        if (S.mission) {
          S.mission.symptomHintsUsed = (Number(S.mission.symptomHintsUsed) || 0) + 1;
        }
      }
      const l1Key = isSuper
        ? 'boss_hint_l1_super'
        : isGuard
          ? (isFeint ? 'boss_hint_l1_feint' : 'boss_hint_l1_cd_trap')
          : 'boss_hint_l1_counter';
      return {
        level: 1,
        actionId: null,
        canRevealDirect: true,
        checkShiftBlocked: false,
        blocked: false,
        speaker: 'bot',
        emotion: 'focus',
        bark: i18nT(loc, 'boss_hint_bark'),
        text: i18nT(loc, l1Key),
      };
    }

    if (opts && opts.record && S) {
      S.directHintsUsed = (Number(S.directHintsUsed) || 0) + 1;
      if (S.mission) {
        S.mission.directHintsUsed = (Number(S.mission.directHintsUsed) || 0) + 1;
      }
    }

    const guardDmg = isHardMode
      ? (BOSS_MOVES.boss_guard.guardDmgHardcore || 10)
      : (BOSS_MOVES.boss_guard.guardDmg || 8);
    return {
      level: 2,
      actionId,
      canRevealDirect: false,
      checkShiftBlocked: false,
      blocked: false,
      speaker: 'bot',
      emotion: 'focus',
      bark: i18nT(loc, 'boss_hint_bark'),
      text: isSuper
        ? i18nT(loc, 'boss_hint_super', {
            dmg: BOSS_MOVES.boss_super.superDmg,
            heal: BOSS_MOVES.boss_super.superHeal || 10,
          })
        : isGuard
          ? (isFeint
            ? i18nT(loc, 'boss_hint_feint', { attackName: atk.name })
            : i18nT(loc, 'boss_hint_cd_trap', {
                dmg: guardDmg,
                superGain: BOSS_MOVES.boss_guard.guardSuperGain,
              }))
          : i18nT(loc, 'boss_hint_counter', { attackName: atk.name, counterLabel: atk.counterLabel }),
    };
  }

  const requestedLevel = opts && opts.level === 1 ? 1 : 2;
  const checkShift = isCheckShiftStage(S);

  const deadline = buildDeadline(S);
  if (deadline?.fatal && (!S.mission.pendingReviewChoice || !getModePolicy(S).allowReviewPush)
    && !(checkShift && requestedLevel === 2)) {
    const { requiredHours, remainingHours } = deadline;
    return {
      level: requestedLevel, actionId: null, requiredHours, remainingHours, deadline: true,
      canRevealDirect: false, checkShiftBlocked: false, blocked: true,
      speaker: 'matt', emotion: 'skeptic', bark: i18nT(loc, 'deadlineBark'),
      text: i18nT(loc, isCampaignRetroMode(S) ? 'deadlineHint' : 'deadlineRunHint', { need: requiredHours, left: remainingHours, n: S.mission.num }),
    };
  }

  // Level 1: symptom cue ("where to look" in Stack / Repo Files / dialogue), never highlights a card, neutral counter.
  if (requestedLevel === 1) {
    if (opts && opts.record && S) {
      S.symptomHintsUsed = (Number(S.symptomHintsUsed) || 0) + 1;
      if (S.mission) {
        S.mission.symptomHintsUsed = (Number(S.mission.symptomHintsUsed) || 0) + 1;
      }
    }
    const l1Key = S.project && actionId === 'diagnose' ? 'raceWarning' : isAnalytics(S) && actionId === 'wizard' ? 'wizardPrivate' : actionId === 'clear' && S.mission.implementDirtyInWindow ? 'dirtyCue' : (actionId === 'grill-me' && S.mission && S.mission.offRepo)
      ? 'hint_l1_grill-me_off_repo'
      : (actionId === 'grill-me' && S.mission && !S.mission.offRepo)
        ? 'hint_l1_grill-me_tight'
        : (actionId === 'handoff' && S.mission && isReadyForHandoffExternal(S.mission))
          ? 'hint_l1_handoff_external'
          : (actionId === 'glossary_precise')
            ? 'hint_l1_glossary_precise'
            : (actionId === 'retro-b' || actionId === 'retro-c')
              ? 'hint_l1_retro-a'
              : (actionId && actionId.startsWith('choose_node_'))
                ? 'hint_l1_choose_node_0'
                : (actionId && actionId.startsWith('wayfinder_pick_'))
                  ? 'hint_l1_wayfinder_pick'
                  : `hint_l1_${actionId}`;
    const l1Entry = getLocaleEntry(loc, isReceipt(S) ? (S.mission.ticketsDone ? 'amountSymptom' : 'archiveSymptom') : getModePolicy(S).projectHistory && actionId === 'subagent' ? 'projectQuestion' : l1Key);
    const text = typeof l1Entry === 'string' ? l1Entry : i18nT(loc, 'hint_l1_default');
    return {
      level: 1,
      actionId: null,
      canRevealDirect: !checkShift,
      checkShiftBlocked: false,
      blocked: false,
      speaker: 'matt',
      emotion: 'explain',
      bark: i18nT(loc, 'hint_l1_bark'),
      text,
    };
  }

  // Stage 9 Check Shift: Level 2 direct card spoiler is disabled with a clear explanation.
  if (checkShift) {
    return {
      level: 1,
      actionId: null,
      canRevealDirect: false,
      checkShiftBlocked: true,
      blocked: true,
      speaker: 'matt',
      emotion: 'focus',
      bark: i18nT(loc, 'hint_check_shift_bark'),
      text: i18nT(loc, 'hint_check_shift_blocked'),
    };
  }

  // Level 2: direct optimal card highlight; recording increments directHintsUsed (and marks move for R18 debrief).
  if (opts && opts.record && S) {
    S.directHintsUsed = (Number(S.directHintsUsed) || 0) + 1;
    S.directHintActiveThisTurn = true;
    if (S.mission) {
      S.mission.directHintsUsed = (Number(S.mission.directHintsUsed) || 0) + 1;
    }
  }

  const hintKey = S.project && actionId === 'implement-spec' ? 'graphRun' : S.project && actionId === 'diagnose' ? 'raceHint' : S.mission.billing ? (S.mission.wayfound ? 'billHint' : 'billCodex') : isAnalytics(S) && actionId === 'wizard' ? 'wizardHint' : isCart(S) && actionId === 'handoff' ? 'kitWhen' : actionId === 'clear' && S.mission.implementDirtyInWindow ? (manualBuild(S)?'manualClearHint':'dirtyDirect') : (actionId === 'grill-me' && S.mission && S.mission.offRepo)
    ? 'hint_grill-me_off_repo'
    : (actionId === 'grill-me' && S.mission && !S.mission.offRepo)
      ? 'hint_grill-me_tight'
      : (actionId === 'handoff' && S.mission && isReadyForHandoffExternal(S.mission))
        ? 'hint_handoff_external'
        : (actionId === 'handoff' && getHandoffCapK(S) <= 32)
          ? 'hint_handoff_32'
        : (actionId === 'glossary_precise')
          ? 'hint_glossary_precise'
          : (actionId === 'retro-b' || actionId === 'retro-c')
            ? 'hint_retro-a'
            : (actionId && actionId.startsWith('choose_node_'))
              ? 'hint_choose_node_0'
              : (actionId && actionId.startsWith('wayfinder_pick_'))
                ? 'hint_wayfinder_pick'
                : `hint_${actionId}`;
  const releaseHint=S.mission.release && releaseLesson(actionId,'stage');
  const reasonEntry = getLocaleEntry(loc, releaseHint || (getModePolicy(S).projectHistory && actionId === 'subagent'
    ? (canNightSubagentPrecheck(S) ? 'projectContracts' : 'projectWhen') : hintKey));
  const text = typeof reasonEntry === 'string' ? reasonEntry : i18nT(loc, 'hint_default');
  return {
    level: 2,
    actionId,
    ...(actionId && getModePolicy(S).projectHistory && { forecast: campaignForecast(S,actionId) }),
    canRevealDirect: false,
    checkShiftBlocked: false,
    blocked: false,
    speaker: 'matt',
    emotion: 'explain',
    bark: i18nT(loc, 'hint_matt_bark'),
    text,
  };
}

// --- Knowledge Tag Evaluation (K1-K16 synced with design/knowledge.json) ---

export function evaluateTags(S, actionId) {
  const m = S.mission;
  const out = [`content:${m ? m.kind : 'run'}`];
  if (actionId === 'wait' || actionId.startsWith('choose_node_') || actionId === 'finish_run' || actionId === 'enter_overtime') {
    return out;
  }
  if (actionId === 'review_fix' || actionId === 'review_push') {
    out.push(actionId === 'review_fix' ? 'K8:follow' : 'K8:tradeoff');
    return out;
  }
  if (actionId === 'glossary_precise' || actionId === 'glossary_vague') {
    out.push(actionId === 'glossary_precise' ? 'K2:follow' : 'K2:tradeoff');
    return out;
  }
  if (String(actionId).startsWith('wayfinder_pick_')) {
    out.push('K14:follow');
    return out;
  }

  if (m.retroWindow) {
    if (actionId === 'retro_skip') out.push('K10:skip');
    else if (isRetroTakeAction(actionId)) out.push('K10:follow');
    else if (actionId === 'clear' && !m.retroCleared) out.push('K10:soft-clear');
    else out.push('K10:skip');
    return out;
  }

  const cost = tokenCost(S, actionId);
  if (cost > 0 && S.contextK + cost > ZONE_THRESHOLDS.RISK_MAX) {
    out.push('K3:violate');
    return out;
  }

  if (TRACKER_SKILLS.has(actionId) && !S.shelf.docsAgents) {
    out.push('K1:violate');
    return out;
  }
  if (actionId === 'setup') {
    out.push(!S.shelf.docsAgents ? 'K1:follow' : 'K1:violate');
    return out;
  }

  if (actionId === 'clear') {
    if (isReadyForClear(S)) out.push('K4:follow');
    else if (!S.shelf.spec && m.grilled && (m.grillSource === 'stack' || m.multiTicket)) out.push('K3:violate', 'K4:violate');
    else out.push('K4:violate');
    return out;
  }
  if (actionId === 'compact') {
    out.push(hasOpenWork(S) && S.contextK >= getCompactMinK(S) ? 'K3:follow' : 'K4:violate');
    return out;
  }
  if (actionId === 'handoff') {
    out.push(isReadyForHandoffOut(m) || isReadyForHandoffBack(m) || isReadyForHandoffExternal(m) ? 'K5:follow' : 'K4:violate');
    return out;
  }
  if (actionId === 'subagent') {
    out.push(canSubagentHelp(S) ? 'K4:follow' : 'K4:violate');
    return out;
  }
  if (actionId === 'wait-what') {
    out.push(m.jargonFog && !m.jargonCleared ? 'K13:follow' : 'K13:violate');
    return out;
  }
  if (m.jargonFog && !m.jargonCleared) {
    out.push('K13:violate');
    return out;
  }

  if (actionId === 'triage') {
    out.push(m.backlogChaos && !m.triaged ? 'K9:follow' : 'K9:violate');
    return out;
  }
  if (actionId === 'diagnose') {
    out.push(m.bugActive && !m.bugFixed ? 'K15:follow' : 'K15:violate');
    return out;
  }
  if (actionId === 'arch') {
    out.push(m.mudDebt && !m.archSurveyed ? 'K16:follow' : 'K16:violate');
    return out;
  }
  if (actionId === 'research') {
    out.push(m.externalUnknown && !m.researched ? 'K11:follow' : 'K11:violate');
    return out;
  }
  if (actionId === 'questionnaire') {
    out.push(m.stakeholderBlocked && !m.questionnaireDone ? 'K12:follow' : 'K12:violate');
    return out;
  }
  if (actionId === 'wizard') {
    out.push(m.humanWall && !m.wizardDone ? 'K12:follow' : 'K12:violate');
    return out;
  }
  if (actionId === 'wayfinder') {
    out.push(m.epicScale && !m.wayfound && !m.wayfinderJustWorkedInWindow ? 'K14:follow' : 'K14:violate');
    return out;
  }
  if (actionId === 'grill') {
    if (m.offRepo) out.push('K2:violate');
    else if (m.externalUnknown && !m.researched) out.push('K11:violate');
    else if (!m.grilled || (m.archSurveyed && !m.archPlanned)) out.push('K2:follow');
    else out.push('K2:violate');
    return out;
  }
  if (actionId === 'grill-me') {
    if (m.externalUnknown && !m.researched) out.push('K11:violate');
    else if (!m.grilled) out.push(m.offRepo ? 'K2:follow' : 'K2:tradeoff');
    else out.push('K2:violate');
    return out;
  }
  if (actionId === 'prototype') {
    const okProto = m.uiFog && !m.prototyped && (m.handoffReady || isCart(S));
    out.push(okProto ? 'K5:follow' : 'K5:violate');
    return out;
  }
  if (actionId === 'to-spec') {
    const ready = (m.multiTicket || m.billing) && !m.specDone && m.triaged && m.bugFixed
      && m.researched && m.questionnaireDone && m.wayfound && m.grilled
      && (!m.uiFog || m.prototypeReturned);
    out.push(ready ? 'K6:follow' : 'K6:violate');
    return out;
  }
  if (actionId === 'to-tickets') {
    out.push(m.multiTicket && m.specDone && !m.ticketsDone ? 'K6:follow' : 'K6:violate');
    return out;
  }
  if (actionId === 'implement' || actionId === 'implement-spec') {
    if (hasBlockingOpenWork(S) && !(S.project && actionId === 'implement' && m.preloadedOwnTicket && m.ticketsRemaining > 1)) {
      out.push('K7:violate');
      return out;
    }
    if (actionId === 'implement-spec' && !m.multiTicket) {
      out.push('K7:violate');
      return out;
    }
    if (actionId === 'implement' && m.multiTicket && m.implementDirtyInWindow && !manualBuild(S)) {
      out.push('K7:violate');
      return out;
    }
    out.push('K7:follow', 'K8:follow');
    return out;
  }
  return out;
}

// --- Stage Progression, Free Run Map Transitions & Weekly Trail ---

function resetStageShelf(S) {
  S.shelf.spec = false;
  S.shelf.tickets = false;
  S.shelf.ticketsTotal = 0;
  S.shelf.ticketsDoneCount = 0;
  S.shelf.prototypeBranch = false;
  S.shelf.researchDoc = false;
  S.shelf.questionnaireDoc = false;
  S.shelf.wizardScript = false;
  S.shelf.wayfinderMap = null;
  S.shelf.subagentReport = false;
  S.synergyState = { usesThisStage: {}, triggeredThisStep: [], triggeredThisStage: [] };
}

function applyWeeklyTrailToStage(S, nextMission) {
  const trail = S.trail || {};
  nextMission.trailEffects = [];

  if (!S.shelf.glossary && trail.skippedGlossary && nextMission.num >= 5 && !nextMission.jargonFog && !nextMission.offRepo) {
    nextMission.jargonFog = true;
    nextMission.jargonCleared = false;
    nextMission.startStack.push({
      id: `trail-jargon-${nextMission.num}`,
      kind: 'jargon',
      msgKey: 'stack_trail_jargon',
      tokensK: 14,
      noise: true,
      jargon: true,
      ephemeral: true,
      compacted: false,
      clarified: false,
    });
    nextMission.trailEffects.push({
      id: 'missing-glossary-jargon',
      msgKey: 'core_trail_missing_glossary',
    });
  }

  if (trail.unresolvedDebt > 0 && !S.shelf.archDebtCleared) {
    const isV2 = getModePolicy(S).focusedTable;
    const halved = !isV2 && hasChip(S, 'deep_modules');
    const debtCount = (nextMission.mudDebt && !nextMission.archRefactored ? 1 : 0) + Number(trail.unresolvedDebt || 0);
    const baseTax = isV2 ? 8 : (debtCount >= 2 ? 10 : 6);
    const baseRisk = isV2 ? 30 : (debtCount >= 2 ? 28 : 18);
    const taxK = halved ? Math.round(baseTax * 0.5) : baseTax;
    const riskAdd = halved ? Math.round(baseRisk * 0.5) : baseRisk;
    nextMission.trailEffects.push({
      id: 'unresolved-debt-tax',
      msgKey: halved ? 'core_trail_debt_tax_halved' : 'core_trail_debt_tax',
      msgParams: { taxK, riskAdd },
    });
    if (!isV2 && nextMission.num === 10 && !nextMission.bugActive && !nextMission.offRepo && !(S.run && S.run.active) && !(S.daily && S.daily.active)) {
      nextMission.bugActive = true;
      nextMission.bugFixed = false;
      nextMission.redLoopBuilt = false;
      nextMission.trailEffects.push({
        id: 'debt-echo-bug',
        msgKey: 'core_trail_debt_echo_bug',
      });
    }
  }
  if (Array.isArray(nextMission.overtimeModifiers) && nextMission.overtimeModifiers.length > 0) {
    nextMission.trailEffects.push({
      id: 'overtime-escalation',
      msgKey: 'core_trail_overtime_escalation',
      msgParams: { day: nextMission.runDay, mods: { join: ' · ', items: nextMission.overtimeModifiers } },
    });
  }
  nextMission.turnBudget = nextMission.hoursBudget;
}

export function computeRank(S, locale = DEFAULT_LOCALE) {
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

  const health = S.repoHealth ?? 100;
  const bad = S.badMoves || 0;
  const tornadoes = (S.trail && S.trail.tornadoHits) || 0;
  const denisHacks = (S.trail && S.trail.denisHacksUsed) || 0;
  const directHints = Number(S.directHintsUsed || 0);
  const rankCapped = directHints > 0 || denisHacks > 0;
  const baseScore = S.score || 0;
  const healthBonus = Math.round(health * 2);
  const score = baseScore + healthBonus;
  const isDaily = Boolean(S.daily && S.daily.active);
  const isRun = Boolean(S.run && S.run.active);
  const N = isRun
    ? Math.max(5, Array.isArray(S.run.completedNodes) ? S.run.completedNodes.length : 0)
    : Math.max(1, S.totalStages || 10);
  const sThreshold = 180 * N + 160;
  const aThreshold = 130 * N + 130;
  const badLimit = isDaily ? 0 : 1;
  const breakdown = {
    baseScore,
    repoHealth: health,
    healthBonus,
    hoursLeft: S.hoursLeft || 0,
    hoursBonus: 0,
    tornadoes,
    badMoves: bad,
    denisHacks,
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
    noDenisHacks: denisHacks === 0,
  };
  if (!rankCapped && tornadoes === 0 && health >= 85 && bad <= badLimit && score >= sThreshold) {
    return { rank: 'S', score, label: i18nT(loc, 'core_rank_S'), cappedByHint: false, breakdown, sChecks };
  }
  if (
    (tornadoes === 0 && health >= 65 && score >= aThreshold)
    || (rankCapped && tornadoes === 0 && health >= 85 && bad <= badLimit && score >= sThreshold)
  ) {
    return { rank: 'A', score, label: i18nT(loc, 'core_rank_A'), cappedByHint: rankCapped, breakdown, sChecks };
  }
  if (health >= 40) {
    return { rank: 'B', score, label: i18nT(loc, 'core_rank_B'), cappedByHint: false, breakdown, sChecks };
  }
  return { rank: 'C', score, label: i18nT(loc, 'core_rank_C'), cappedByHint: false, breakdown, sChecks };
}

export function getAvailableDenisHack(S) {
  if (!getModePolicy(S).hasDenisShortcuts) return null;
  const m = S && S.mission;
  if (!m || m.tutorial || m.retroWindow || m.pendingReviewChoice || m.pendingGlossaryChoice || m.pendingWayfinderChoice || m.denisHackUsedThisStage) return null;
  if (S.boss && S.boss.active) return null;
  if (S.run && S.run.active && S.run.phase !== 'stage') return null;
  if (S.run && S.run.active && S.persona && S.persona.noDenisHacks) return null;
  const inRun = Boolean(S.run && S.run.active);
  const inDaily = Boolean(S.daily && S.daily.active);
  if (!inRun && !inDaily && (m.act < 2 || S.stage < 3)) return null;
  const smartMax = getEffectiveSmartMax(S);
  const pressured = S.hoursLeft <= 7 || S.contextK > smartMax * 0.85 || S.stage >= 5 || inRun || inDaily;
  if (!pressured) return null;

  if (m.bugActive && !m.bugFixed) {
    return DENIS_HACKS.find((h) => h.id === 'hack_ts_ignore');
  }
  if ((m.externalUnknown && !m.researched) || (m.stakeholderBlocked && !m.questionnaireDone) || (m.humanWall && !m.wizardDone)) {
    return DENIS_HACKS.find((h) => h.id === 'hack_copypaste');
  }
  if (!m.grilled || (m.multiTicket && !m.specDone)) {
    return DENIS_HACKS.find((h) => h.id === 'hack_make_pretty');
  }
  const hasHeavyNoise = (S.stack || []).some((b) => b.noise && !b.jargon && b.tokensK >= 18);
  if (S.contextK >= smartMax - 15 && hasHeavyNoise) {
    return DENIS_HACKS.find((h) => h.id === 'hack_ts_ignore');
  }
  return null;
}

function buildCampaignRetroReason(S, loc) {
  const m = S && S.mission;
  if (!m || !m.retroWindow || !isCampaignRetroMode(S)) return '';
  const n = Number(m.num || (S.stage + 1) || 1);
  if (S.project && m.scenarioId === 'wh-flaky-bug' && m.bugFixed) return i18nT(loc,'raceWhy');
  const { primary } = classifyCampaignRetroTrigger(S);
  let reasonKey = primary ? primary.reasonKey : 'retro_reason_default';
  if (reasonKey === 'retro_reason_stage3_anchor' && Array.isArray(S.shelf && S.shelf.retroChips) && S.shelf.retroChips.length >= 1) {
    reasonKey = 'retro_reason_stage3_anchor_next';
  }
  return i18nT(loc, reasonKey, { n });
}

function enterMissionStage(S, nextMission, tookRetro) {
  const prevMission = S.mission || null;
  // The finishing move is appended to the previous stage's log after this transition.
  if (prevMission && Array.isArray(S.levelLog) && (S.levelLog.length > 0 || (S.stage > 0 && isCampaignRetroMode(S)))) {
    const hadDebriefEvents = Boolean(
      (prevMission.stageMistakes || 0) > 0
      || prevMission.stageReviewBounced
      || (prevMission.stageTornadoHits || 0) > 0
      || (prevMission.directHintsUsed || 0) > 0
      || S.levelLog.some((e) => !e.ok),
    );
    const captureCloseBark = Boolean(
      getModePolicy(S).projectHistory
      && !tookRetro
      && S.lastBark
      && ['stageTransitionClean', 'grillMeOffRepo', 'bugFixedRetro'].includes(S.lastNotice),
    );
    S.lastStageDebrief = {
      stageNum: Number(prevMission.num || S.stage || 1),
      couponVerified: prevMission.glossaryChoiceId === 'cart_coupon_replace' && prevMission.glossaryProofResult === 'clean',
      hoursLeft: Math.max(0, S.hoursLeft),
      hoursLimit: S.hoursLimit,
      result: prevMission.packet ? msg('churnResult')
        : prevMission.billing ? msg('billResult')
        : prevMission.auth ? msg(prevMission.archRefactored ? 'authResultShared' : 'authResultLocal')
        : prevMission.offRepo ? msg('stageResultPlan')
        : prevMission.bugOnly ? msg('stageResultBug')
          : msg(prevMission.publishPr ? 'stageResultPr' : 'stageResultBranch', {
            count: { unit: 'ticket', n: prevMission.ticketsTotal },
          }),
      closeBark: captureCloseBark ? clone(S.lastBark) : null,
      entries: clone(S.levelLog),
      hadEvents: hadDebriefEvents,
      withoutRetro: !tookRetro,
      symptomHintsUsed: Number(prevMission.symptomHintsUsed || 0),
      directHintsUsed: Number(prevMission.directHintsUsed || 0),
    };
  } else {
    S.lastStageDebrief = null;
  }
  hydrateLegacyMissionInPlace(nextMission);
  if (S.persona && typeof S.persona === 'object' && S.persona.name) {
    S.persona = stripPersonaForState(S.persona);
  }
  resetStageShelf(S);
  if (nextMission && nextMission.preloadedOwnTicket) {
    S.shelf.tickets = true;
    S.shelf.ticketsTotal = nextMission.ticketsTotal || 2;
    S.shelf.ticketsDoneCount = 0;
  }
  applyWeeklyTrailToStage(S, nextMission);
  S.mission = nextMission;
  S.handSlots = [];

  const personaHours = (S.persona && S.run && S.run.active) ? (S.persona.hoursDelta || 0) : 0;
  const gremlinHours = hasChip(S, 'hotfix_gremlin') ? 1 : 0;
  const carryBonus = S.nextStageBonusHours || 0;
  S.nextStageBonusHours = 0;
  const minH = nextMission.overtimeMinHours || 5;
  const baseBudgetWithoutCarry = nextMission.hoursBudget - (nextMission.bonusHoursCarry || 0);
  // In OT6+, when a node is already clamped to the Overtime floor (4h), positive personaHours (+1h Denis) does not lift above floor
  const effectivePersonaHours = (
    nextMission.overtimeDay >= 6
    && personaHours > 0
    && (nextMission.overtimeFloored || baseBudgetWithoutCarry <= minH)
  )
    ? 0
    : personaHours;
  S.hoursLimit = Math.max(minH, nextMission.hoursBudget + carryBonus + effectivePersonaHours + gremlinHours);
  S.hoursLeft = S.hoursLimit;

  if (hasChip(S, 'hotfix_gremlin')) {
    markSynergyTriggered(S, 'hotfix_gremlin');
  }
  if (hasChip(S, 'async_senior')) {
    markSynergyTriggered(S, 'async_senior');
  }
  if (hasChip(S, 'deep_modules')) {
    applyHeal(S, 4);
    markSynergyTriggered(S, 'deep_modules');
  }

  S.stack = clone(nextMission.startStack || []);
  if (getModePolicy(S).projectHistory) { enterProject(S); enterThursday(S); enterRelease(S); }
  nextMission.debtAuditCleanEntry = Boolean(
    nextMission.runNodeType === 'debt_audit' && ((S.trail && S.trail.unresolvedDebt) || 0) === 0,
  );
  nextMission.freeActionsUsed = 0;
  nextMission.noisySpec = false;
  if (!isCampaignRetroMode(S) && tookRetro && S.stack.length > 0) {
    const noisy = S.stack.find((b) => b.noise);
    if (noisy && noisy.tokensK > 8) noisy.tokensK -= 4;
  }

  // Ticket 06: roguelite_v1 fresh_glossary intercepts repeat Risk Zone / Overtime jargon bursts only.
  // Ship Week v2 (campaign_interceptors): on repo stages (!offRepo, with GLOSSARY.md, e.g. Stages 9-10),
  // fresh_glossary (lint:glossary) auto-clarifies starting domain jargon without /wait-what.
  if (
    isCampaignRetroMode(S)
    && !nextMission.offRepo
    && S.shelf && S.shelf.glossary
    && nextMission.jargonFog && !nextMission.jargonCleared
    && hasChip(S, 'fresh_glossary')
    && consumeSynergyUse(S, 'fresh_glossary')
  ) {
    recordGuardrailIntercept(S, 'fresh_glossary', hourCost(S, 'wait-what'), tokenCost(S, 'wait-what'));
    nextMission.jargonFog = false;
    nextMission.jargonCleared = true;
    nextMission.hadJargon = true;
    for (const b of S.stack) {
      if (b.jargon) {
        b.jargon = false;
        b.noise = false;
        b.clarified = true;
        b.msgKey = 'stack_clarified_term';
        delete b.msgParams;
        delete b.label;
      }
    }
    const fgStage = getChipOriginStage(S, 'fresh_glossary');
    nextMission.trailEffects = [
      ...(nextMission.trailEffects || []),
      {
        id: 'fresh-glossary-start',
        msgKey: fgStage ? 'core_trail_fresh_glossary_start_stage' : 'core_trail_fresh_glossary_start',
        ...(fgStage ? { msgParams: { stage: fgStage } } : {}),
      },
    ];
  }

  // Overtime 3-way event rotation on entry: debt_spike (non-debt_audit, non-bugOnly) or bugOnly guaranteed event
  nextMission.midEventsFired = Array.isArray(nextMission.midEventsFired) ? nextMission.midEventsFired : [];
  if (getModePolicy(S).hasStageIncidents && nextMission.overtimeGuaranteedEvent && nextMission.midEventsFired.length === 0) {
    const lastOtEvent = (S.run && S.run.lastOvertimeEvent) || '';
    const applyOvertimeJargonEntry = () => {
      nextMission.midEventsFired.push('jargon_burst');
      if (S.run) S.run.lastOvertimeEvent = 'jargon_burst';
      if (S.shelf.glossary && hasChip(S, 'fresh_glossary') && consumeSynergyUse(S, 'fresh_glossary')) {
        nextMission.trailEffects = [
          ...(nextMission.trailEffects || []),
          { id: 'fresh-glossary-overtime', msgKey: 'core_trail_fresh_glossary_overtime' },
        ];
      } else {
        S.stack.push({
          id: `ot-jargon-${S.stage + 1}`,
          kind: 'jargon',
          msgKey: 'stack_ot_jargon',
          tokensK: 10,
          noise: true,
          jargon: true,
          ephemeral: true,
          compacted: false,
          clarified: false,
        });
        nextMission.jargonFog = true;
        nextMission.jargonCleared = false;
        nextMission.activeMidEvent = stripMidEventForState('jargon_burst', MID_STAGE_EVENTS.jargon_burst);
      }
    };
    const applyOvertimeOauthEntry = () => {
      nextMission.midEventsFired.push('oauth_wall');
      if (S.run) S.run.lastOvertimeEvent = 'oauth_wall';
      nextMission.humanWall = true;
      nextMission.wizardDone = false;
      if (S.hoursLeft <= 2) {
        S.hoursLeft += 1;
        S.hoursLimit = Math.max(S.hoursLimit, S.hoursLeft);
      }
      nextMission.activeMidEvent = stripMidEventForState('oauth_wall', MID_STAGE_EVENTS.oauth_wall);
    };
    if (nextMission.bugOnly) {
      if (lastOtEvent === 'jargon_burst' && !nextMission.humanWall) {
        applyOvertimeOauthEntry();
      } else {
        applyOvertimeJargonEntry();
      }
    } else if (lastOtEvent === 'oauth_wall') {
      if (nextMission.runNodeType !== 'debt_audit' && !nextMission.mudDebt && !nextMission.offRepo) {
        nextMission.midEventsFired.push('debt_spike');
        if (S.run) S.run.lastOvertimeEvent = 'debt_spike';
        nextMission.mudDebt = true;
        nextMission.archRefactored = false;
        nextMission.archCleaned = false;
        nextMission.activeMidEvent = stripMidEventForState('debt_spike', MID_STAGE_EVENTS.debt_spike);
      } else if (!nextMission.jargonFog || nextMission.jargonCleared) {
        applyOvertimeJargonEntry();
      } else if (!nextMission.humanWall && !nextMission.offRepo) {
        applyOvertimeOauthEntry();
      }
    }
  }

  trimStackToCap(S, nextMission.overtimeDay > 0 ? 138 : 124);
  const hasLenaScope = Boolean(S.persona && S.persona.startScopeBloatedK && S.run && S.run.active);
  const hasGremlin = hasChip(S, 'hotfix_gremlin');
  const hasCopyBomb = Boolean(getModePolicy(S).hasDenisShortcuts && S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_copypaste'));
  if (hasLenaScope) {
    S.stack.push({
      id: `lena-scope-${S.stage + 1}`,
      kind: 'task',
      msgKey: 'stack_lena_scope',
      tokensK: S.persona.startScopeBloatedK,
      noise: false,
      jargon: false,
      ephemeral: true,
      compacted: false,
      clarified: false,
    });
  }
  if (hasGremlin) {
    S.stack.push({
      id: `gremlin-noise-${S.stage + 1}`,
      kind: 'task',
      msgKey: 'stack_gremlin_noise',
      tokensK: 14,
      noise: false,
      jargon: false,
      ephemeral: true,
      compacted: false,
      clarified: false,
    });
  }
  if (hasCopyBomb) {
    S.stack.push({
      id: `denis-bomb-copy-${S.stage + 1}`,
      kind: 'logs',
      msgKey: 'stack_denis_bomb_copy',
      tokensK: 18,
      noise: true,
      jargon: false,
      ephemeral: true,
      compacted: false,
      clarified: false,
    });
  }
  if (hasLenaScope || hasGremlin || hasCopyBomb) {
    const postCap = (nextMission.overtimeDay > 0 || hasGremlin || hasCopyBomb) ? 138 : 134;
    trimStackToCap(S, postCap);
  }

  // Round 11 (Q5-A / Q12-A): Optional 1-line Lena Caprice on Act 2-3 / Free Run / Daily
  nextMission.stageMistakes = 0;
  nextMission.stageBoundaryMistakes = 0;
  nextMission.stageTornadoHits = 0;
  nextMission.stageCompacted = false;
  nextMission.stageExceededSmart = false;
  nextMission.stageReviewBounced = false;
  nextMission.stageReviewBounces = 0;
  nextMission.stagePeakTokens = 0;
  nextMission.stageHoursLostOnMistakes = 0;
  nextMission.denisHackUsedThisStage = false;
  nextMission.capriceDone = false;
  if (getModePolicy(S).hasLenaCaprices && !nextMission.tutorial && (nextMission.act >= 2 || (S.run && S.run.active) || (S.daily && S.daily.active))) {
    const dailyModId = nextMission.dailyModifierId || (S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null);
    const excludeIds = getCapriceExcludeIds(nextMission, {
      dailyModId,
      startStack: S.stack,
      effectiveSmartMax: getEffectiveSmartMax(S),
      hoursLimit: S.hoursLimit,
    });
    nextMission.caprice = pickLenaCaprice(S.seed, S.stage + 3, nextMission.num || 1, { excludeIds });
  } else {
    nextMission.caprice = null;
  }

  S.planningContextLost = false;
  S.levelLog = [];
  S.handSalt = (S.handSalt || 0) + 1;
  S.activeStrip = (!(S.run && S.run.active) && !(S.daily && S.daily.active) && nextMission.stripBefore && COMIC_STRIPS[nextMission.stripBefore])
    ? stripComicForState(COMIC_STRIPS[nextMission.stripBefore])
    : null;
  S._wasAboveSmart = false;
  syncMirrors(S, { trackSmartExceed: false, trackContextStats: true });
  syncHandSlots(S);
}

function makeRunMapMission(day, overtimeDay = 0) {
  const isOt = overtimeDay > 0;
  const dayDesc = getRunDayDescriptor(day, overtimeDay, { isBoss: day === 5 && !isOt });
  const titleKey = isOt ? dayDesc.key : 'run_map_title_day';
  const titleParams = isOt ? dayDesc.params : { day: dayDesc };
  const textKey = overtimeDay >= 3
    ? 'run_map_intro_loop'
    : (isOt ? 'run_map_intro_overtime' : (day === 1 ? 'run_map_intro_day1' : 'run_map_intro_day'));
  const textParams = (!isOt && day > 1) ? { day: dayDesc } : undefined;
  const barkKey = overtimeDay >= 3
    ? 'run_map_bark_loop'
    : (day === 1 ? 'run_map_bark_day1' : 'run_map_bark_day');

  return {
    num: 10,
    kind: `run_map_day_${day}`,
    archetype: 'run_map',
    scenarioId: 'run-map',
    domain: 'payments',
    domainLabelKey: isOt ? 'run_domain_overtime' : 'run_domain_free_run',
    titleKey,
    ...(titleParams && Object.keys(titleParams).length ? { titleParams } : {}),
    act: day <= 2 ? 2 : 3,
    dayKey: dayDesc.key,
    ...(dayDesc.params && Object.keys(dayDesc.params).length ? { dayParams: dayDesc.params } : {}),
    beat: 'map',
    difficulty: Math.min(5, 2 + day),
    smartZoneOverride: isOt ? getOvertimeSmartMax(overtimeDay) : null,
    tutorial: false,
    tutorialShieldUsed: false,
    tutorialShieldedNotices: [],
    offRepo: false,
    multiTicket: false,
    needsGrill: false,
    bugOnly: false,
    publishPr: false,
    stripBefore: null,
    intro: {
      speaker: overtimeDay >= 3 ? 'bot' : 'matt',
      emotion: overtimeDay >= 3 ? 'focus' : (day === 1 ? 'explain' : 'calm'),
      textKey,
      ...(textParams ? { textParams } : {}),
      barkKey,
    },
    hoursBudget: 0,
    turnBudget: 0,
    startTokens: 0,
    startStack: [],
    complications: [],
    denisDecoy: null,
    archCandidateTitle: '',
    wayfinderConfig: null,
    jargonFog: false,
    backlogChaos: false,
    mudDebt: false,
    bugActive: false,
    externalUnknown: false,
    stakeholderBlocked: false,
    epicScale: false,
    uiFog: false,
    humanWall: false,
    jargonCleared: true,
    triaged: true,
    archSurveyed: false,
    archPlanned: false,
    archRefactored: true,
    archCleaned: true,
    bugFixed: true,
    redLoopBuilt: true,
    researched: true,
    questionnaireDone: true,
    wayfound: true,
    wayfinderJustWorkedInWindow: false,
    grilled: true,
    grillSource: 'none',
    handoffReady: false,
    prototyped: true,
    prototypeReturned: true,
    specDone: true,
    specCompacted: false,
    ticketsDone: true,
    ticketsTotal: 1,
    ticketsRemaining: 1,
    planningInWindow: false,
    implementDirtyInWindow: false,
    windowCompacted: false,
    subagentReviewed: false,
    reviewBouncedOnce: false,
    wizardDone: true,
    prMerged: false,
    retroWindow: false,
    retroCleared: false,
    retroChoices: [],
    trailEffects: [],
    midEventsFired: [],
    pendingReviewChoice: null,
    pendingGlossaryChoice: null,
    pendingWayfinderChoice: null,
    glossaryWordingAwaitingClear: false,
    glossaryWordingReadyForProof: false,
    glossaryProofResult: null,
    activeMidEvent: null,
    cascade: [],
  };
}

function withOnTheEdgeStamp(_S, baseStamp, _onTheEdge) {
  // ADR 0006 replaced on_the_edge with clean_boundary; keep base stage clear stamp.
  return baseStamp;
}

function advanceStage(S, tookRetro, { onTheEdge = false } = {}) {
  S.stagesCleared = (S.run && S.run.active)
    ? S.stagesCleared + 1
    : Math.min(S.totalStages, S.stagesCleared + 1);
  if (S.mission && S.mission.scenarioId && !S.playedScenarios.includes(S.mission.scenarioId)) {
    S.playedScenarios.push(S.mission.scenarioId);
  }

  // --- Free Run branching progression ---
  if (S.run && S.run.active) {
    const r = S.run;
    const m = S.mission;
    if (m.bonusHoursOnClear > 0) {
      r.bonusHoursCarry = (r.bonusHoursCarry || 0) + m.bonusHoursOnClear;
    }
    const dayEntry = r.mapDays.find((d) => d.day === r.day);
    if (dayEntry) dayEntry.completed = true;
    r.completedNodes.push({
      day: r.day,
      overtimeDay: r.overtimeDay,
      nodeId: m.runNodeId,
      type: m.runNodeType,
      scenarioId: m.scenarioId,
    });

    S.mission.retroWindow = false;
    S.mission.retroCleared = false;

    // Beat Friday Boss (Day 5) or an Overtime day -> enter overtime_choice!
    if (r.day >= 5) {
      r.bossDefeated = true;
      r.phase = 'overtime_choice';
      S.lastStamp = withOnTheEdgeStamp(
        S,
        r.isOvertime
          ? msg('stamp_overtime_day_cleared', { n: r.day })
          : msg('stamp_friday_boss_cleared'),
        onTheEdge,
      );
      if (S.lastNotice !== 'retroDebtLocked' && S.lastNotice !== 'runOvertimeCleared') {
        S.lastConsequence = msg('notice_overtime_choice');
        S.lastBark = barkDesc('lena', 'happy', 'bark_overtime_choice');
      }
      syncMirrors(S);
      return;
    }

    // Advance from Day 1..3 -> next day's 2-node fork; Day 4 -> Day 5 Friday Boss
    r.day += 1;
    S.stage += 1;
    if (r.day < 5) {
      const allChipsOwned = getCollectedRetroChipSet(S).size >= RETRO_UPGRADES.length;
      const debtLockedPool = !allChipsOwned && pickRetroChoices(S).length === 0;
      const fork = buildRunDayFork(S.seed, r.day, r.usedScenarioIds, 0, { allChipsOwned, debtLockedPool }).map(stripRunNodeForState);
      r.currentChoices = fork;
      const nextEntry = r.mapDays.find((d) => d.day === r.day);
      if (nextEntry) nextEntry.choices = fork;
      resetStageShelf(S);
      S.stack = [];
      S.hoursLeft = 0;
      S.hoursLimit = 0;
      S.mission = makeRunMapMission(r.day, 0);
      r.phase = 'map';
      S.lastStamp = msg('stamp_run_choose_branch', { n: r.day });
      S.lastConsequence = S.mission.intro.textKey ? msg(S.mission.intro.textKey, S.mission.intro.textParams) : S.mission.intro.text;
      S.lastBark = S.mission.intro.barkKey
        ? barkDesc('matt', 'calm', S.mission.intro.barkKey, S.mission.intro.barkParams)
        : { speaker: 'matt', emotion: 'calm', text: S.mission.intro.bark };
      syncMirrors(S);
      return;
    }

    // Day 5: Friday Boss!
    const bossNode = stripRunNodeForState(buildRunBossNode(S.seed, r.usedScenarioIds));
    r.usedScenarioIds.push(bossNode.scenarioId);
    const bossEntry = r.mapDays.find((d) => d.day === 5);
    if (bossEntry) {
      bossEntry.choices = [bossNode];
      bossEntry.chosenNodeId = bossNode.nodeId;
    }
    r.currentChoices = [];
    r.phase = 'stage';
    const carry = (r.bonusHoursCarry || 0) + (S.nextStageBonusHours || 0);
    r.bonusHoursCarry = 0;
    S.nextStageBonusHours = 0;
    const bossMission = buildRunNodeMission(bossNode, S.seed, TIER_CONFIG[S.tier] || TIER_CONFIG[2], {
      bonusHoursCarry: carry,
      overtimeDay: 0,
    });
    enterMissionStage(S, bossMission, tookRetro);
    S.lastStamp = msg('stamp_friday_boss');
    S.lastConsequence = bossMission.intro.textKey ? msg(bossMission.intro.textKey, bossMission.intro.textParams) : bossMission.intro.text;
    S.lastBark = bossMission.intro.barkKey
      ? barkDesc(bossMission.intro.speaker, bossMission.intro.emotion, bossMission.intro.barkKey, bossMission.intro.barkParams)
      : { speaker: bossMission.intro.speaker, emotion: bossMission.intro.emotion, text: bossMission.intro.bark };
    syncMirrors(S);
    return;
  }

  // --- Standard Campaign progression ---
  // Also ensure activeStrip stays null when daily mode finishes (no campaign epilogue strip)
  if (S.stagesCleared >= S.totalStages) {
    S.mission.retroWindow = false;
    S.epilogue = computeEpilogueArchetype(S);
    S.activeStrip = (S.daily?.active || S.campaignStart > 1) ? null : stripComicForState(COMIC_STRIPS.strip_victory_epilogue);
    S.lastStamp = withOnTheEdgeStamp(
      S,
      S.daily && S.daily.active
        ? msg('stamp_daily_won', { n: S.daily.dayNumber })
        : msg('stamp_campaign_won'),
      onTheEdge,
    );
    S.ok = true;
    syncMirrors(S);
    return;
  }

  const nextMission = S.future.shift();
  S.stage += 1;
  enterMissionStage(S, nextMission, tookRetro);
}

export function status(S) {
  if (S.boss && S.boss.active) {
    if (S.boss.bossHp <= 0) return 'won';
    if (S.boss.playerHp <= 0) return 'lost';
    return 'playing';
  }
  if (S.run && S.run.active) {
    if (S.run.phase === 'finished') return 'won';
    if (S.repoHealth <= 0) return 'lost';
    if (S.run.phase === 'stage' && S.hoursLeft <= 0 && !S.mission.retroWindow && !S.mission.pendingReviewChoice && !S.mission.pendingGlossaryChoice && !S.mission.pendingWayfinderChoice) {
      return 'lost';
    }
    return 'playing';
  }
  if (S.stagesCleared >= S.totalStages) return 'won';
  if (getModePolicy(S).hasRepoHealth && S.repoHealth <= 0) return 'lost';
  if (S.mission?.release && S.mission.pendingReviewChoice) return 'playing';
  if (S.mission && S.mission.pendingReviewChoice && !getModePolicy(S).allowReviewPush) {
    const fixHours = S.mission.pendingReviewChoice.fixHours ?? 1;
    if (S.hoursLeft < fixHours) return 'lost';
  }
  if (S.mission.release?.candidate || S.mission.release?.savedDemo) return 'playing';
  if (isPitch(S) && S.mission.pitch) return 'playing';
  if (S.hoursLeft <= 0 && !(S.mission && (S.mission.retroWindow || S.mission.pendingReviewChoice || S.mission.pendingGlossaryChoice || S.mission.pendingWayfinderChoice))) return 'lost';
  return 'playing';
}

// --- Outcome Recording ---

function recordOutcome(S, actionId, ok, notice, stamp, {
  consequence = '',
  speaker = 'matt',
  emotion = 'calm',
  bark = '',
  cascade = [],
  ...extra
} = {}) {
  S.lastAction = actionId;
  S.ok = ok;
  S.lastNotice = notice;
  S.lastStamp = stamp;
  S.lastConsequence = consequence;
  if (bark && typeof bark === 'object') {
    if (bark.msgKey) {
      S.lastBark = barkDesc(bark.speaker || speaker, bark.emotion || emotion, bark.msgKey, bark.msgParams);
    } else if (bark.key) {
      S.lastBark = barkDesc(speaker, emotion, bark.key, bark.params);
    } else {
      S.lastBark = { speaker: bark.speaker || speaker, emotion: bark.emotion || emotion, text: bark.text || '' };
    }
  } else {
    S.lastBark = bark ? { speaker, emotion, text: bark } : null;
  }
  S.lastCascade = cascade;
  if (ok) {
    if (actionId !== 'wait') S.goodMoves += 1;
    S.handSalt = (S.handSalt || 0) + 1;
    if (!S.playedSkills.includes(actionId)) S.playedSkills.push(actionId);
  } else {
    S.badMoves += 1;
    if (S.mission) {
      S.mission.stageMistakes = (S.mission.stageMistakes || 0) + 1;
      if (['clear', 'compact', 'handoff', 'subagent'].includes(actionId) || notice === 'tacticalTornado') {
        S.mission.stageBoundaryMistakes = (S.mission.stageBoundaryMistakes || 0) + 1;
      }
    }
  }
  S.events = [{
    kind: notice,
    action: actionId,
    ok,
    stamp: S.lastStamp,
    consequence: S.lastConsequence,
    speaker: S.lastBark ? S.lastBark.speaker : speaker,
    emotion: S.lastBark ? S.lastBark.emotion : emotion,
    bark: S.lastBark,
    cascade,
    ...extra,
  }];
  syncMirrors(S);
}

function checkLossCause(S, fallback = 'repoHealth') {
  if (getModePolicy(S).hasRepoHealth && S.repoHealth <= 0) S.lastCause = fallback;
  else if (
    S.hoursLeft <= 0
    && !S.mission.retroWindow
    && !S.mission.release?.candidate && !S.mission.release?.savedDemo
    && !S.mission.pendingReviewChoice
    && !S.mission.pendingGlossaryChoice
    && !S.mission.pendingWayfinderChoice
    && (!(S.run && S.run.active) || S.run.phase === 'stage')
    && S.stagesCleared < S.totalStages
  ) {
    S.lastCause = 'deadline';
  }
}

// --- Deterministic Mid-Stage Events (oauth_wall, jargon_burst) ---

function maybeTriggerMidStageEvent(S, lastActionId) {
  if (!getModePolicy(S).hasStageIncidents) return;
  const m = S.mission;
  if (!m || m.tutorial || m.retroWindow || m.pendingReviewChoice || m.pendingGlossaryChoice || m.pendingWayfinderChoice) return;
  if (!S.ok) return;
  if (['clear', 'compact', 'handoff', 'subagent', 'wait', 'wait-what', 'wizard', 'setup'].includes(lastActionId)) return;

  const known = knownSkills(m.num || 1, S);
  const inRun = Boolean(S.run && S.run.active);
  const dailyMod = S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;
  const smartMax = getEffectiveSmartMax(S);
  const curseMult = (S.persona && inRun) ? (S.persona.curseMult || 1) : 1;
  const hasPrettyBomb = Boolean(S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_make_pretty'));
  const finalPrettyJargon = Boolean(m.finalStagePrettyJargon);
  const lastOtEvent = (S.run && S.run.lastOvertimeEvent) || '';
  const maxEvents = m.overtimeMaxEvents || 1;
  if (m.midEventsFired.length >= maxEvents && !hasPrettyBomb && !finalPrettyJargon) return;
  const roll = deterministicFloat(S.seed, S.stage * 17 + (m.runDay || m.num), S.turn, S.contextK);

  // Event 1: jargon_burst in Risk Zone (>smartMax), Daily jargon_storm (>85k Day Shift), Overtime 3-slot rotation, or Denis's make-pretty bomb
  const jargonReady = !m.jargonFog || m.jargonCleared;
  const overtimeNeedsEvent = Boolean(m.overtimeGuaranteedEvent && m.midEventsFired.length < maxEvents);
  const overtimeForceJargon = Boolean(
    overtimeNeedsEvent
    && (
      (m.midEventsFired.length === 0 && (m.humanWall || m.bugOnly || m.offRepo || lastOtEvent === '' || lastOtEvent === 'debt_spike' || lastOtEvent === 'oauth_wall'))
      || (m.midEventsFired.length === 1 && !m.midEventsFired.includes('jargon_burst'))
    ),
  );
  const dailyStormTrigger = Boolean(
    dailyMod === 'jargon_storm'
    && ((S.contextK > smartMax && S.contextK <= ZONE_THRESHOLDS.RISK_MAX)
      || (S.shift === 'day' && S.contextK > 85 && S.contextK <= ZONE_THRESHOLDS.RISK_MAX))
  );
  const jargonChance = (hasPrettyBomb || finalPrettyJargon)
    ? 0.95
    : (dailyMod === 'jargon_storm' ? 0.9 : Math.min(0.85, (inRun ? 0.40 : 0.30) * curseMult));
  if (
    ((S.contextK > smartMax && S.contextK <= ZONE_THRESHOLDS.RISK_MAX) || dailyStormTrigger || overtimeForceJargon || hasPrettyBomb || finalPrettyJargon)
    && known.has('wait-what')
    && jargonReady
    && !m.midEventsFired.includes('jargon_burst')
    && (overtimeForceJargon || finalPrettyJargon || roll < jargonChance)
  ) {
    m.finalStagePrettyJargon = false;
    m.midEventsFired.push('jargon_burst');
    if (S.run && m.overtimeGuaranteedEvent) S.run.lastOvertimeEvent = 'jargon_burst';
    // Synergy: fresh_glossary cancels first jargon burst on stage when GLOSSARY.md is on Shelf!
    if (S.shelf.glossary && hasChip(S, 'fresh_glossary') && consumeSynergyUse(S, 'fresh_glossary')) {
      recordGuardrailIntercept(S, 'fresh_glossary');
      S.lastBark = barkDesc('matt', 'calm', 'synergy_fresh_glossary_bark');
      S.lastConsequence = guardrailInterceptMsg(S, 'fresh_glossary', 'notice_guardrail_intercept_jargon', msg('notice_fresh_glossary_burst'));
      syncMirrors(S);
      return;
    }

    const room = Math.max(0, ZONE_THRESHOLDS.RISK_MAX - S.contextK);
    const addK = Math.min(12, Math.min(room, Math.max(6, 138 - S.contextK)));
    if (addK > 0) {
      pushStackBlock(S, {
        kind: 'jargon',
        msgKey: 'stack_sudden_jargon',
        tokensK: addK,
        noise: true,
        jargon: true,
      });
    }
    m.jargonFog = true;
    m.jargonCleared = false;
    // Zero free +1h compensation for jargon_burst
    m.activeMidEvent = stripMidEventForState('jargon_burst', MID_STAGE_EVENTS.jargon_burst);
    S.lastBark = m.activeMidEvent.barkKey
      ? barkDesc(m.activeMidEvent.speaker, m.activeMidEvent.emotion, m.activeMidEvent.barkKey)
      : { speaker: m.activeMidEvent.speaker, emotion: m.activeMidEvent.emotion, text: m.activeMidEvent.bark };
    syncMirrors(S);
    return;
  }

  // Event 2: sudden oauth_wall during mid-stage work (rotated in Overtime: jargon_burst -> oauth_wall -> debt_spike)
  const roll2 = deterministicFloat(S.seed, S.stage * 29 + (m.runDay || m.num), S.turn + 5, 41);
  const overtimeForceOauth = Boolean(
    overtimeNeedsEvent
    && !m.midEventsFired.includes('oauth_wall')
    && (
      (m.midEventsFired.length === 0 && lastOtEvent === 'jargon_burst')
      || (m.midEventsFired.length === 1 && m.midEventsFired[0] !== 'oauth_wall')
    ),
  );
  const oauthChance = Math.min(0.7, (inRun ? 0.22 : 0.14) * curseMult);
  if (
    known.has('wizard')
    && !m.humanWall
    && !m.bugOnly
    && !m.offRepo
    && (m.grilled || m.specDone || (overtimeForceOauth && S.turn >= 1))
    && !m.midEventsFired.includes('oauth_wall')
    && (overtimeForceOauth || roll2 < oauthChance)
  ) {
    m.midEventsFired.push('oauth_wall');
    if (S.run && m.overtimeGuaranteedEvent) S.run.lastOvertimeEvent = 'oauth_wall';
    m.humanWall = true;
    m.wizardDone = false;
    // +1h fairness guard ONLY when hoursLeft <= 2
    if (S.hoursLeft <= 2) S.hoursLeft += 1;
    m.activeMidEvent = stripMidEventForState('oauth_wall', MID_STAGE_EVENTS.oauth_wall);
    S.lastBark = m.activeMidEvent.barkKey
      ? barkDesc(m.activeMidEvent.speaker, m.activeMidEvent.emotion, m.activeMidEvent.barkKey)
      : { speaker: m.activeMidEvent.speaker, emotion: m.activeMidEvent.emotion, text: m.activeMidEvent.bark };
    syncMirrors(S);
  }
}

function maybeCompleteOffRepo(S, actionId, {
  baseScore = 46,
  diffBonus = 6,
  reviewClean = true,
  denisHackFinish = false,
} = {}) {
  const m = S.mission;
  if (!m || !m.offRepo || !m.grilled || hasOpenWork(S)) return false;
  completeMissionRelease(S, actionId, {
    subagents: 1,
    baseScore,
    diffBonus,
    offRepoFinish: true,
    denisHackFinish,
    reviewClean,
  });
  return true;
}

// --- Stage Completion (Synergies, Honest /pr, Dilemma 3, Free Run / Campaign) ---

// Resolve the line before advancing, while the finished task and its decisions are still available.
function campaignCloseBark(S) {
  switch (S.mission.scenarioId) {
    case 'pay-checkout-setup': return barkDesc('bot', 'smart', 'bark_checkout_done');
    case 'wh-storm-triage': return barkDesc('denis', 'respect', 'bark_webhooks_done');
    case 'wh-flaky-bug': return barkDesc('bot', 'smart', 'bark_webhook_fixed');
    case 'cart-oneclick-ui': return barkDesc('lena', 'happy', 'bark_coupon_done');
    case 'db-zero-downtime-map': return barkDesc('lena', 'happy', 'bark_migration_done');
    case 'ana-oauth-wall': return barkDesc('lena', 'happy', 'bark_churn_done');
    case 'pay-nightshift-pack': return barkDesc('bot', 'smart', 'bark_receipts_done');
    default: return null;
  }
}

function completeMissionRelease(S, actionId, {
  subagents = 1,
  baseScore = 44,
  diffBonus = 6,
  bugOnlyFinish = false,
  offRepoFinish = false,
  denisHackFinish = false,
  riskyBuild = false,
  reviewClean = true,
  fixedReview = false,
} = {}) {
  const m = S.mission;
  if (!offRepoFinish) m.prMerged = true;
  if (riskyBuild) m.riskyBuild = true;
  m.ticketsRemaining = 0;
  m.activeMidEvent = null;
  if (S.shelf.tickets) S.shelf.ticketsDoneCount = S.shelf.ticketsTotal;

  // Dilemma 3 settlement
  let debtOutcome = null;
  if (m.mudDebt && !m.archRefactored) {
    if (m.archPlanned) {
      m.archRefactored = true;
      m.archCleaned = true;
      S.shelf.archDebtCleared = true;
      S.trail.archRefactors += 1;
      S.trail.unresolvedDebt = 0;
      applyHeal(S, m.runNodeType === 'debt_audit' ? 15 : 10);
      if (getModePolicy(S).hasRankAndScore) S.score += 30;
      debtOutcome = 'cleared';
      // Ticket 05: Clean debt_audit entry with 0 prior debt grants 1 repo guardrail (or +1h if all 4 owned or slots full)
      if (m.debtAuditCleanEntry && S.run && S.run.active) {
        const repoPool = ['deep_modules', 'tdd_seams', 'double_review', 'clean_pr'];
        const owned = new Set(S.shelf.retroChips || []);
        const grantId = repoPool.find((cid) => !owned.has(cid));
        if (grantId && S.shelf.retroChips.length < getMaxRetroSlots(S)) {
          S.shelf.retroChips.push(grantId);
          if (!Array.isArray(S.shelf.collectedRetroChips)) S.shelf.collectedRetroChips = [];
          if (!S.shelf.collectedRetroChips.includes(grantId)) S.shelf.collectedRetroChips.push(grantId);
        } else {
          S.nextStageBonusHours = (S.nextStageBonusHours || 0) + 1;
        }
      }
    } else {
      if (hasChip(S, 'deep_modules')) markSynergyTriggered(S, 'deep_modules');
      const debtDmg = getDebtSettlementHpLoss(S);
      applyRepoDamage(S, debtDmg);
      S.trail.unresolvedDebt += 1;
      debtOutcome = m.archSurveyed ? 'unplanned' : 'skipped';
    }
  }
  if (m.auth) verifyGuest(S);
  if (isAnalytics(S)) verifyReport(S);
  const hasHp = getModePolicy(S).hasRepoHealth;
  let stageCloseFatalCause = hasHp && (debtOutcome === 'unplanned' || debtOutcome === 'skipped') && S.repoHealth <= 0 ? 'debt' : null;

  // Risk Zone build HP cost (-5% HP, or -10% with yolo_deploy) & compacted-window close penalty (-4% HP, 0% with smart_compact/iron_lint)
  const onTheEdge = Boolean(riskyBuild && reviewClean && !fixedReview);
  if (riskyBuild) {
    S.trail.riskBuilds += 1;
    if (onTheEdge) S.trail.onTheEdgeCount = (S.trail.onTheEdgeCount || 0) + 1;
    const riskHpLoss = hasChip(S, 'yolo_deploy') ? 10 : 5;
    if (hasChip(S, 'yolo_deploy')) markSynergyTriggered(S, 'yolo_deploy');
    applyRepoDamage(S, riskHpLoss);
    if (hasHp && S.repoHealth <= 0 && !stageCloseFatalCause) stageCloseFatalCause = 'risk_zone';
  }
  if (m.windowCompacted && !offRepoFinish) {
    if (hasChip(S, 'smart_compact')) {
      markSynergyTriggered(S, 'smart_compact');
    } else if (hasChip(S, 'iron_lint')) {
      markSynergyTriggered(S, 'iron_lint');
    } else {
      applyRepoDamage(S, 4);
      if (hasHp && S.repoHealth <= 0 && !stageCloseFatalCause) stageCloseFatalCause = 'compact';
    }
  }
  if (hasHp && S.repoHealth <= 0) {
    if (stageCloseFatalCause === 'debt') {
      recordOutcome(S, actionId, false, 'debtCollapseFatal', msg('stamp_debt_collapse_fatal'), {
        consequence: msg('notice_debt_collapse_fatal'),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_debt_collapse_fatal'),
      });
    } else if (stageCloseFatalCause === 'risk_zone') {
      recordOutcome(S, actionId, false, 'riskZoneCollapseFatal', msg('stamp_risk_zone_collapse_fatal'), {
        consequence: msg('notice_risk_zone_collapse_fatal', { hp: hasChip(S, 'yolo_deploy') ? 10 : 5 }),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_risk_zone_collapse_fatal'),
      });
    } else {
      recordOutcome(S, actionId, false, 'compactCollapseFatal', msg('stamp_compact_collapse_fatal'), {
        consequence: msg('notice_compact_collapse_fatal'),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_compact_collapse_fatal'),
      });
    }
    checkLossCause(S, 'repoHealth');
    return;
  }
  const cleanBoundaryStage = !m.stageExceededSmart
    && (m.stageBoundaryMistakes || 0) === 0
    && (m.stageTornadoHits || 0) === 0
    && !m.denisHackUsedThisStage
    && !m.noisySpec;
  if (cleanBoundaryStage) {
    S.trail.cleanBoundaryStreak = (S.trail.cleanBoundaryStreak || 0) + 1;
    S.trail.maxCleanBoundaryStreak = Math.max(S.trail.maxCleanBoundaryStreak || 0, S.trail.cleanBoundaryStreak);
  } else {
    S.trail.cleanBoundaryStreak = 0;
  }
  if (actionId === 'implement-spec') S.trail.parallelBuilds += 1;

  // Check optional Lena Caprice completion (blocked if Denis Hack used on stage!)
  if (getModePolicy(S).hasLenaCaprices && m.caprice && !m.denisHackUsedThisStage) {
    const cid = m.caprice.id;
    const spareThreshold = Math.max(2, Math.round((S.hoursLimit || 8) * 0.25));
    const met = (cid === 'no_compact' && !m.stageCompacted && !m.noisySpec)
      || (cid === 'spare_4h' && S.hoursLeft >= spareThreshold)
      || (cid === 'clean_smart' && !m.stageExceededSmart)
      || (cid === 'zero_mistakes' && (m.stageMistakes || 0) === 0 && (m.stageTornadoHits || 0) === 0 && !m.stageReviewBounced);
    if (met) {
      m.capriceDone = true;
      if (getModePolicy(S).hasRankAndScore) S.score += m.caprice.bonusScore || 60;
    }
  }

  // Active Synergies on clean build/review/PR! (Round 11: do NOT let spec_fanout mute reactive cast barks!)
  // Off-repo pitches never run build/code-review/PR pipelines, so skip those synergies.
  let synBark = null;
  if (!offRepoFinish && !isCampaignRetroMode(S)) {
    if (hasChip(S, 'iron_lint')) {
      markSynergyTriggered(S, 'iron_lint');
    }
    if (reviewClean && S.shelf.glossary && hasChip(S, 'double_review')) {
      markSynergyTriggered(S, 'double_review');
      synBark = barkDesc('matt', 'approve', 'synergy_double_review_bark');
    }
    if (reviewClean && m.publishPr && !m.denisHackUsedThisStage && hasChip(S, 'clean_pr')) {
      markSynergyTriggered(S, 'clean_pr');
      S.nextStageBonusHours = (S.nextStageBonusHours || 0) + 1;
      applyHeal(S, 4);
      synBark = barkDesc('lena', 'happy', 'synergy_clean_pr_bark');
    }
    if (reviewClean && actionId === 'implement-spec' && hasChip(S, 'spec_fanout')) {
      markSynergyTriggered(S, 'spec_fanout');
      applyHeal(S, 4);
    }
  }

  // Track cumulative spare hours for deterministic two-resource RL verification & summary
  S.trail.spareHoursTotal = (S.trail.spareHoursTotal || 0) + Math.max(0, S.hoursLeft);

  if (m.release) {
    recordOutcome(S,actionId,true,'releaseBuilt',msg('relVersion'),{
      consequence:msg('relBuilt'),speaker:'bot',emotion:'smart',bark:msg('relVersion'),
      cascade:['tdd','code-review','pr'],subagents,
    });
    return;
  }

  // Zero passive auto-heal; honest stage-result scoring (+100 base + 15*hoursLeft + 40 clean) in roguelite_v1 only
  const cleanStage = (m.stageMistakes || 0) === 0
    && !m.stageReviewBounced
    && (m.stageTornadoHits || 0) === 0
    && !m.denisHackUsedThisStage;
  const stagePts = 100 + 15 * Math.max(0, S.hoursLeft) + (cleanStage ? 40 : 0);
  if (getModePolicy(S).hasRankAndScore) S.score += stagePts;

  let cascade;
  if (denisHackFinish) {
    cascade = [];
  } else if (offRepoFinish) {
    cascade = ['grilling'];
  } else if (bugOnlyFinish) {
    cascade = ['diagnosing-bugs', 'regression-test'];
  } else {
    cascade = m.publishPr ? ['tdd', 'code-review', 'pr'] : ['tdd', 'code-review'];
  }

  // In Free Run, Friday Boss (Day 5) goes to overtime_choice directly.
  // On Overtime days (Day 6+), honor the node's /retro synergy reward when chips remain! (F9)
  if (S.run && S.run.active && S.run.day === 5) {
    recordOutcome(S, actionId, true, 'runBossCleared', withOnTheEdgeStamp(S, msg('stamp_run_boss_cleared'), onTheEdge), {
      consequence: msg('notice_run_boss_cleared'),
      speaker: 'lena',
      emotion: 'happy',
      bark: msg('bark_prod_green'),
      cascade,
      subagents,
    });
    advanceStage(S, false, { onTheEdge });
    return;
  }

  const allChipsCollected = getCollectedRetroChipSet(S).size >= RETRO_UPGRADES.length;
  if (S.run && S.run.active && S.run.day > 5 && allChipsCollected) {
    recordOutcome(S, actionId, true, 'runOvertimeCleared', withOnTheEdgeStamp(S, msg('stamp_overtime_day_cleared', { n: S.run.day }), onTheEdge), {
      consequence: msg('notice_overtime_all_chips'),
      speaker: 'lena',
      emotion: 'happy',
      bark: msg('bark_all_chips_collected'),
      cascade,
      subagents,
    });
    advanceStage(S, false, { onTheEdge });
    return;
  }

  const isFinalCampaign = !(S.run && S.run.active) && (S.stagesCleared + 1 >= S.totalStages);

  if (isFinalCampaign) {
    const isDaily = Boolean(S.daily && S.daily.active);
    const winNotice = isDaily ? 'dailyWon' : 'sprintWon';
    const winStamp = withOnTheEdgeStamp(
      S,
      isDaily
        ? msg('stamp_daily_won', { n: S.daily.dayNumber })
        : msg('stamp_prod_shipped'),
      onTheEdge,
    );
    const winConseq = isDaily
      ? msg('notice_daily_won')
      : msg('notice_sprint_won');
    recordOutcome(S, actionId, true, winNotice, winStamp, {
      consequence: winConseq,
      speaker: 'lena',
      emotion: 'happy',
      bark: isDaily ? msg('bark_daily_won') : msg('bark_prod_green'),
      cascade,
      subagents,
    });
    advanceStage(S, false, { onTheEdge });
    return;
  }

  if (isCampaignRetroMode(S) && !shouldOpenCampaignRetro(S)) {
    const transNotice = offRepoFinish ? 'grillMeOffRepo' : (bugOnlyFinish ? 'bugFixedRetro' : 'stageTransitionClean');
    const transStamp = offRepoFinish
      ? msg('stamp_stage_transition_off_repo', { n: m.num })
      : msg('stamp_stage_transition', { n: m.num });
    let transConseq;
    if (offRepoFinish) {
      transConseq = msg('notice_stage_transition_off_repo', { n: m.num });
    } else if (m.num === 1 && S.shelf && S.shelf.spec && S.shelf.glossary) {
      transConseq = msg('notice_stage_transition_stage1_repo', { n: m.num });
    } else if (getCollectedRetroChipSet(S).size >= CAMPAIGN_RETRO_GUARDRAIL_IDS.length) {
      transConseq = msg('notice_stage_transition_all_guardrails', { n: m.num });
    } else {
      transConseq = msg('notice_stage_transition_clean', { n: m.num, next: Math.min(S.campaignTotal || S.totalStages, m.num + 1) });
    }
    recordOutcome(S, actionId, true, transNotice, transStamp, {
      consequence: transConseq,
      bark: offRepoFinish ? barkDesc('matt', 'approve', 'bark_grill_me_off_repo') : campaignCloseBark(S),
      cascade,
      subagents,
      riskyBuild,
      onTheEdge,
    });
    advanceStage(S, false, { onTheEdge });
    return;
  }

  if (m.grantsChip === false && !isCampaignRetroMode(S)) {
    recordOutcome(S, actionId, true, bugOnlyFinish ? 'bugFixedRetro' : 'prMergedSingle', msg(bugOnlyFinish ? 'stamp_bug_closed_retro' : 'stamp_tdd_branch_ready'), {
      consequence: msg(bugOnlyFinish ? 'notice_close_bug_only' : 'notice_close_single'),
      speaker: 'lena',
      emotion: 'happy',
      bark: msg('bark_close_fallback_0'),
      cascade,
      subagents,
      riskyBuild,
      onTheEdge,
    });
    advanceStage(S, false);
    return;
  }

  const nextRetroChoices = pickRetroChoices(S);
  if (S.run && S.run.active && S.shelf && nextRetroChoices.length > 0) {
    if (!Array.isArray(S.shelf.offeredRetroIds)) S.shelf.offeredRetroIds = [];
    const offeredSet = new Set(S.shelf.offeredRetroIds);
    if (!nextRetroChoices.some((cid) => !offeredSet.has(cid))) {
      S.shelf.offeredRetroIds = [];
    }
    for (const cid of nextRetroChoices) {
      if (!S.shelf.offeredRetroIds.includes(cid)) S.shelf.offeredRetroIds.push(cid);
    }
  }
  if (nextRetroChoices.length === 0) {
    if (allChipsCollected) {
      recordOutcome(S, actionId, true, 'runOvertimeCleared', withOnTheEdgeStamp(S, msg('stamp_overtime_day_cleared', { n: (S.run && S.run.day) || m.num }), onTheEdge), {
        consequence: msg('notice_overtime_all_chips'),
        speaker: 'lena',
        emotion: 'happy',
        bark: msg('bark_all_chips_collected'),
        cascade,
        subagents,
      });
    } else {
      if (getModePolicy(S).hasRankAndScore) S.score += 25;
      const debtStamp = withOnTheEdgeStamp(
        S,
        (S.run && S.run.active && S.run.day > 5)
          ? msg('stamp_overtime_day_cleared', { n: S.run.day })
          : msg('stamp_retro_debt_locked'),
        onTheEdge,
      );
      recordOutcome(S, actionId, true, 'retroDebtLocked', debtStamp, {
        consequence: msg('notice_retro_debt_locked'),
        speaker: 'matt',
        emotion: 'explain',
        bark: msg('bark_retro_debt_locked'),
        cascade,
        subagents,
      });
    }
    advanceStage(S, false, { onTheEdge });
    return;
  }

  m.retroWindow = true;
  m.retroCleared = false;
  m.retroChoices = nextRetroChoices;
  if (isCampaignRetroMode(S) && S.trail && !S.trail.retroFirstStage) {
    S.trail.retroFirstStage = Number(m.num || (S.stage + 1) || 1);
  }

  const notice = denisHackFinish
    ? 'denisHackOffRepo'
    : (offRepoFinish
      ? 'grillMeOffRepo'
      : (bugOnlyFinish
        ? 'bugFixedRetro'
        : (subagents >= 3 ? 'prMergedParallel' : 'prMergedSingle')));
  const stamp = denisHackFinish
    ? msg('stamp_hack_make_pretty_off_repo')
    : (offRepoFinish
      ? msg('stamp_grill_me_off_repo')
      : (onTheEdge
        ? msg('stamp_on_the_edge')
        : (bugOnlyFinish
          ? msg('stamp_bug_closed_retro')
          : (m.publishPr ? msg('stamp_tdd_review_pr') : msg('stamp_tdd_branch_ready')))));

  // Round 11 (Q3-A): Reactive table-memory team barks driven by S.trail & S.repoHealth!
  const pickReactiveCloseBark = () => {
    if (onTheEdge) return barkDesc('denis', 'cocky', 'bark_close_on_the_edge');
    if (debtOutcome === 'cleared') return barkDesc('denis', 'respect', 'bark_close_debt_cleared');
    if (debtOutcome === 'skipped' || debtOutcome === 'unplanned') return barkDesc('denis', 'cocky', 'bark_close_debt_skipped');
    if ((S.trail.unresolvedDebt || 0) > 0 && m.num >= 8) {
      return barkDesc('denis', 'panic', 'bark_close_debt_regret');
    }
    if ((S.trail.denisHacksUsed || 0) >= 1 && m.denisHackUsedThisStage) {
      return barkDesc('matt', 'skeptic', 'bark_close_duct_tape');
    }
    if ((S.trail.tornadoHits || 0) === 0 && S.repoHealth >= 85 && m.num >= 7 && !(S.project && (m.stageMistakes || m.stageReviewBounced))) {
      return barkDesc('lena', 'happy', 'bark_close_no_fire');
    }
    if ((S.trail.reviewBounces || 0) > 0 && fixedReview) {
      return barkDesc('matt', 'approve', 'bark_close_fixed_review');
    }
    if (m.num === 6) {
      return barkDesc('denis', 'respect', 'bark_close_stage6_denis');
    }
    if (isCampaignRetroMode(S)) {
      const line = campaignCloseBark(S);
      if (line) return line;
    }
    const fallback = [
      barkDesc('lena', 'happy', 'bark_close_fallback_0'),
      barkDesc('lena', 'happy', 'bark_close_fallback_1'),
      barkDesc('bot', 'smart', 'bark_close_fallback_2'),
      barkDesc('matt', 'approve', 'bark_close_fallback_3'),
    ];
    return fallback[(S.stage + (S.turn || 0)) % fallback.length];
  };

  let consequence;
  if (denisHackFinish) {
    consequence = msg('notice_hack_make_pretty_off_repo');
  } else if (offRepoFinish) {
    consequence = msg('notice_grill_me_off_repo');
  } else if (debtOutcome === 'unplanned') {
    consequence = msg('notice_close_debt_unplanned');
  } else if (debtOutcome === 'skipped') {
    consequence = msg('notice_close_debt_skipped');
  } else if (onTheEdge) {
    consequence = msg('notice_close_on_the_edge');
  } else if (fixedReview) {
    consequence = msg('notice_close_fixed_review');
  } else if (debtOutcome === 'cleared') {
    consequence = msg('notice_close_debt_cleared');
  } else if (bugOnlyFinish) {
    consequence = msg('notice_close_bug_only');
  } else if (riskyBuild) {
    consequence = msg('notice_close_risky_build');
  } else if (subagents >= 3) {
    consequence = msg('notice_close_parallel');
  } else {
    consequence = msg('notice_close_single');
  }

  const barkObj = denisHackFinish
    ? barkDesc('denis', 'cocky', 'bark_hack_make_pretty_off_repo')
    : (offRepoFinish
      ? barkDesc('matt', 'approve', 'bark_grill_me_off_repo')
      : (pickReactiveCloseBark() || synBark));

  recordOutcome(S, actionId, true, notice, stamp, {
    consequence,
    speaker: barkObj.speaker,
    emotion: barkObj.emotion,
    bark: barkObj,
    cascade,
    subagents,
    riskyBuild,
    onTheEdge,
  });
}

const TORNADO_JUNK_LABELS = [
  'Переписал utils на Rust',
  'Удалил тесты ради зелёного CI',
  'Нашёл файл fixtures/denis.json',
  'Изобрёл фреймворк в хелпере',
  'Попытался выйти из песочницы eval',
  'Стектрейс длиной в ипотеку',
  'Починил баг, удалив фичу',
];

// Secret Fighting-Game Boss — Dark Matt · The Rulemaker (250 HP, Phase 2 <= 160 / 180 Clean Run, 11 attacks, Feint & Controlled CD-Conflicts)
export const BOSS_ATTACKS = [
  { id: 'vibe_flood', phase: 1, counterId: 'boss_clear', dmg: 28 },
  { id: 'jargon_storm', phase: 1, counterId: 'boss_wait_what', dmg: 28 },
  { id: 'denis_ambush', phase: 1, counterId: 'boss_grill', dmg: 28 },
  { id: 'log_avalanche', phase: 1, counterId: 'boss_subagent', dmg: 28 },
  { id: 'oauth_curse', phase: 2, counterId: 'boss_wizard', dmg: 32 },
  { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 },
  { id: 'scope_creep', phase: 2, counterId: 'boss_grill', dmg: 32 },
  { id: 'zombie_thread', phase: 2, counterId: 'boss_clear', dmg: 32 },
  { id: 'trace_deluge', phase: 2, counterId: 'boss_subagent', dmg: 32 },
  { id: 'acronym_blizzard', phase: 2, counterId: 'boss_wait_what', dmg: 32 },
  { id: 'ci_secrets_wall', phase: 2, counterId: 'boss_wizard', dmg: 32 },
];

const BOSS_COUNTER_TAUNT_KEYS = {
  boss_clear: ['boss_taunt_counter_boss_clear_0', 'boss_taunt_counter_boss_clear_1'],
  boss_wait_what: ['boss_taunt_counter_boss_wait_what_0', 'boss_taunt_counter_boss_wait_what_1'],
  boss_grill: ['boss_taunt_counter_boss_grill_0', 'boss_taunt_counter_boss_grill_1'],
  boss_subagent: ['boss_taunt_counter_boss_subagent_0', 'boss_taunt_counter_boss_subagent_1'],
  boss_wizard: ['boss_taunt_counter_boss_wizard_0', 'boss_taunt_counter_boss_wizard_1'],
};

const BOSS_ARCHETYPE_IDS = new Set([
  'architect',
  'night_sprinter',
  'adrenaline_firefighter',
  'king_of_duct_tape',
]);

const BOSS_ARCHETYPE_TITLE_TO_ID = {
  'Архитектор чистого репо': 'architect',
  'Clean-Repo Architect': 'architect',
  'Ночной спринтер': 'night_sprinter',
  'Night Sprinter': 'night_sprinter',
  'Пожарный на адреналине': 'adrenaline_firefighter',
  'Adrenaline Firefighter': 'adrenaline_firefighter',
  'Король костылей': 'king_of_duct_tape',
  'King of Duct Tape': 'king_of_duct_tape',
};

export const BOSS_MOVES = {
  boss_clear: {
    id: 'boss_clear',
    key: '1',
    cmd: '/clear',
    label: '⚡ /clear',
    counterDmg: 18,
    superGain: 20,
  },
  boss_wait_what: {
    id: 'boss_wait_what',
    key: '2',
    cmd: '/wait-what',
    label: '🗣 /wait-what',
    counterDmg: 18,
    superGain: 20,
  },
  boss_grill: {
    id: 'boss_grill',
    key: '3',
    cmd: '/grill-with-docs',
    label: '🔍 /grill-with-docs',
    counterDmg: 20,
    superGain: 20,
  },
  boss_subagent: {
    id: 'boss_subagent',
    key: '4',
    cmd: 'Subagent',
    label: '🤖 Subagent',
    counterDmg: 20,
    superGain: 20,
  },
  boss_wizard: {
    id: 'boss_wizard',
    key: '5',
    cmd: '/wizard',
    label: '🧙 /wizard',
    counterDmg: 22,
    superGain: 25,
  },
  boss_guard: {
    id: 'boss_guard',
    key: '6',
    guard: true,
    counterDmg: 20,
    superGain: 25,
    guardDmg: 8,
    guardDmgHardcore: 10,
    guardSuperGain: 10,
  },
  boss_vibecode: {
    id: 'boss_vibecode',
    key: '7',
    trap: true,
  },
  boss_super: {
    id: 'boss_super',
    key: 'Space',
    cmd: '/retro + /implement-spec',
    superDmg: 50,
    superHeal: 10,
  },
};

function localizeBossMove(id, locale = DEFAULT_LOCALE, { disguised = false } = {}) {
  const loc = ensureLocale(locale);
  const base = BOSS_MOVES[id];
  if (!base) return null;
  const cmdEntry = getLocaleEntry(loc, `boss_move_${id}_cmd`);
  const labelEntry = getLocaleEntry(loc, `boss_move_${id}_label`);
  const label = disguised
    ? i18nT(loc, 'boss_move_vibecode_disguised_label')
    : (typeof labelEntry === 'string' ? labelEntry : (base.label || id));
  const sub = disguised
    ? i18nT(loc, 'boss_move_vibecode_disguised_sub')
    : i18nT(loc, `boss_move_${id}_sub`);
  return {
    ...base,
    cmd: typeof cmdEntry === 'string' ? cmdEntry : (base.cmd || id),
    label,
    sub,
    flavor: i18nT(loc, `boss_move_${id}_flavor`),
    callout: i18nT(loc, `boss_move_${id}_callout`),
  };
}

function localizeBossAttack(atk, locale = DEFAULT_LOCALE, { hideSpoilerBadges = false } = {}) {
  const loc = ensureLocale(locale);
  if (!atk) return null;
  const base = BOSS_ATTACKS.find((a) => a.id === atk.id) || atk;
  const isHardcoreFeint = Boolean(hideSpoilerBadges && base.isFeint);
  return {
    ...clone(base),
    ...(atk.isCdTrap ? { isCdTrap: true } : {}),
    name: i18nT(loc, isHardcoreFeint ? 'boss_atk_feint_bait_hardcore_name' : `boss_atk_${base.id}_name`),
    badge: i18nT(loc, `boss_atk_${base.id}_badge`),
    telegraph: i18nT(loc, isHardcoreFeint ? 'boss_atk_feint_bait_hardcore_telegraph' : `boss_atk_${base.id}_telegraph`),
    counterLabel: i18nT(loc, `boss_move_${base.counterId}_counter_label`),
  };
}

function resolveBossMessage(key, params = {}, locale = DEFAULT_LOCALE, fallback = '') {
  if (!key) return fallback || '';
  const loc = ensureLocale(locale);
  const resolved = { ...(params || {}) };
  if (resolved.attackId) {
    const atk = localizeBossAttack({ id: resolved.attackId }, loc, { hideSpoilerBadges: false });
    if (atk) {
      resolved.attackName = atk.name;
      resolved.counterLabel = atk.counterLabel;
    }
  }
  if (resolved.moveId) {
    const mv = localizeBossMove(resolved.moveId, loc);
    if (mv) {
      resolved.moveCmd = mv.cmd;
      resolved.moveCallout = mv.callout;
    }
  }
  if (resolved.archetypeId && BOSS_ARCHETYPE_IDS.has(resolved.archetypeId)) {
    resolved.archetype = i18nT(loc, `boss_archetype_${resolved.archetypeId}`);
  } else if (resolved.archetypeTitle) {
    const mapped = BOSS_ARCHETYPE_TITLE_TO_ID[resolved.archetypeTitle];
    resolved.archetype = mapped ? i18nT(loc, `boss_archetype_${mapped}`) : resolved.archetypeTitle;
  }
  if (key === 'boss_callout_counter') {
    return `${resolved.moveCallout || ''} −${resolved.dmg ?? 0}`.trim();
  }
  if (key === 'boss_stamp_counter') {
    return `${resolved.moveCallout || ''} (×${resolved.combo ?? 1})`.trim();
  }
  return i18nT(loc, key, resolved);
}

function buildBossAttackBag(seed, salt, phase, prevId = null) {
  const pool = phase >= 2 ? BOSS_ATTACKS : BOSS_ATTACKS.filter((a) => a.phase === 1);
  const ids = shuffleDeterministic(pool.map((a) => a.id), seed, salt);
  if (prevId && ids.length > 1 && ids[0] === prevId) {
    const swapIdx = ids.findIndex((id) => id !== prevId);
    if (swapIdx > 0) [ids[0], ids[swapIdx]] = [ids[swapIdx], ids[0]];
  }
  return ids;
}

function drawNextBossAttack(seed, b, prevId = null, { enteredPhase2 = false } = {}) {
  const pool = b.phase >= 2 ? BOSS_ATTACKS : BOSS_ATTACKS.filter((a) => a.phase === 1);
  const byId = (id) => pool.find((a) => a.id === id);

  // On exact entry into Phase 2, showcase OAuth Curse once and prime Feint for the very next turn!
  if (enteredPhase2 && !b.oauthShown) {
    b.oauthShown = true;
    b.feintPending = true;
    const rest = shuffleDeterministic(
      pool.filter((a) => a.id !== 'oauth_curse' && a.id !== 'feint_bait').map((a) => a.id),
      seed,
      b.round * 31 + 17,
    );
    b.attackBag = rest;
    const oauth = byId('oauth_curse');
    if (oauth && oauth.counterId !== b.lockedMoveId) return clone(oauth);
  }

  // Guarantee Feint on turn 2 of Phase 2, plus 2nd Feint by turn 5 if only 1 shown
  if (b.phase >= 2 && b.feintPending && prevId !== 'feint_bait') {
    b.feintPending = false;
    b.feintsShown = (b.feintsShown || 0) + 1;
    const feint = byId('feint_bait');
    if (feint) {
      b.whisperHijackPending = true;
      return clone(feint);
    }
  }
  if (b.phase >= 2 && (b.phase2Turns || 0) === 5 && (b.feintsShown || 0) < 2 && prevId !== 'feint_bait') {
    b.feintsShown = (b.feintsShown || 0) + 1;
    const feint = byId('feint_bait');
    if (feint) return clone(feint);
  }

  // Controlled CD-conflicts (up to 2 Normal / 3 Clean Run, gap >= 1 turn, never consecutive)
  const cdMax = b.cdMax || 2;
  const lastCdTurn = b.lastCdConflictTurn ?? -99;
  if (
    b.phase >= 2
    && b.lockedMoveId
    && b.lockedMoveId !== 'boss_guard'
    && (b.cdConflictsDone || 0) < cdMax
    && (b.phase2Turns || 0) >= 2
    && ((b.phase2Turns || 0) - lastCdTurn) >= 2
  ) {
    // Pick a DISTINCT attack (never repeating prevId!) whose counterId matches lockedMoveId!
    const conflictAtk = pool.find((a) => a.counterId === b.lockedMoveId && a.id !== prevId);
    if (conflictAtk) {
      b.cdConflictsDone = (b.cdConflictsDone || 0) + 1;
      b.lastCdConflictTurn = b.phase2Turns || 0;
      const cloned = clone(conflictAtk);
      cloned.isCdTrap = true;
      return cloned;
    }
  }

  if (!Array.isArray(b.attackBag) || b.attackBag.length === 0) {
    b.bagCycles = (b.bagCycles || 0) + 1;
    b.attackBag = buildBossAttackBag(seed, b.round * 29 + b.bagCycles * 97 + b.phase * 13, b.phase, prevId);
  }

  // Pick first valid card in bag that does not repeat prevId and whose counter isn't locked
  const isPlayable = (id) => {
    const a = byId(id);
    if (!a) return false;
    if (a.id === prevId) return false;
    if (b.lockedMoveId && a.counterId === b.lockedMoveId) return false;
    return true;
  };

  let pickIdx = b.attackBag.findIndex(isPlayable);
  if (pickIdx < 0) {
    b.bagCycles = (b.bagCycles || 0) + 1;
    const fresh = buildBossAttackBag(seed, b.round * 37 + b.bagCycles * 101 + b.phase * 19, b.phase, prevId);
    b.attackBag = fresh;
    pickIdx = b.attackBag.findIndex(isPlayable);
  }
  if (pickIdx < 0) pickIdx = 0;

  const [chosenId] = b.attackBag.splice(pickIdx, 1);
  return clone(byId(chosenId) || pool[0]);
}

export function buildBossCertificateJson(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const b = (S && S.boss) || {};
  const hardcore = Boolean(S && S.hardcoreQualified && S.settings && S.settings.hideBadgesFromAct1);
  const rankObj = computeRank(S, loc);
  return JSON.stringify({
    verdict: 'PROMOTED_TO_PROD',
    title: i18nT(loc, 'boss_cert_title'),
    opponent: i18nT(loc, 'boss_cert_opponent'),
    rank: rankObj.rank,
    score: Math.round(rankObj.score || 0),
    rounds: b.round || 0,
    max_combo: b.maxCombo || 0,
    player_hp: b.playerHp ?? 100,
    vibecode_traps_dodged: !b.vibecodeTriggered,
    red_team_hardcore: hardcore,
  }, null, 2);
}

function startBossState(seed, _tools, options = {}) {
  const s = (seed >>> 0) || 42;
  const initBag = buildBossAttackBag(s, 11, 1, null);
  const firstId = initBag.shift();
  const firstAttack = clone(BOSS_ATTACKS.find((a) => a.id === firstId) || BOSS_ATTACKS[0]);
  const summary = options.campaignSummary || null;
  let tauntKey = 'boss_taunt_open_default';
  let tauntParams = {};
  if (summary && summary.tornadoHits > 0) {
    tauntKey = 'boss_taunt_open_tornado';
    tauntParams = { count: summary.tornadoHits };
  } else if (summary && summary.archetypeId && BOSS_ARCHETYPE_IDS.has(summary.archetypeId)) {
    tauntKey = 'boss_taunt_open_archetype';
    tauntParams = { archetypeId: summary.archetypeId };
  } else if (summary && summary.archetypeTitle) {
    const mappedId = BOSS_ARCHETYPE_TITLE_TO_ID[summary.archetypeTitle];
    tauntKey = 'boss_taunt_open_archetype';
    tauntParams = mappedId ? { archetypeId: mappedId } : { archetypeTitle: summary.archetypeTitle };
  }
  const S = {
    mode: 'boss',
    seed: s,
    tier: 2,
    stage: 10,
    campaignRunCount: 1,
    persona: stripPersonaForState(PERSONAS[0]),
    handSlots: [],
    playedScenarios: [],
    playedSkills: [],
    handSalt: 0,
    nextStageBonusHours: 0,
    totalStages: 1,
    campaignTotal: 1,
    stagesCleared: 0,
    hoursLeft: 99,
    hoursLimit: 99,
    turnsLeft: 99,
    turnLimit: 99,
    repoHealth: 100,
    maxRepoHealth: 100,
    stability: 100,
    maxStability: 100,
    contextK: 0,
    tokens: 0,
    peakTokens: 0,
    peakContextStage: null,
    _wasAboveSmart: false,
    smartZoneLimit: SMART_ZONE_LIMIT,
    zone: getContextZone(0),
    shift: 'night',
    shiftMeta: { id: 'night' },
    botEmotion: 'focus',
    settings: {
      hideBadgesFromAct1: Boolean(options.hideBadgesFromAct1),
    },
    hardcoreQualified: Boolean(options.hideBadgesFromAct1),
    showSymptomBadges: false,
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
    stack: [],
    shelf: {
      docsAgents: true,
      glossary: true,
      adrCount: 1,
      archCandidates: [],
      archDebtCleared: true,
      retroChips: [],
      retroChipMeta: {},
      collectedRetroChips: [],
      spec: true,
      tickets: true,
      ticketsTotal: 1,
      ticketsDoneCount: 0,
      prototypeBranch: false,
      researchDoc: false,
      questionnaireDoc: false,
      wizardScript: false,
      wayfinderMap: null,
      subagentReport: false,
    },
    synergyState: { usesThisStage: {}, triggeredThisStep: [] },
    repo: { configured: true, glossary: true, archCleaned: true, retroChips: [] },
    trail: {
      skippedGlossary: false,
      unresolvedDebt: 0,
      debtCleared: true,
      tornadoHits: 0,
      riskyBuilds: 0,
      cleanBuilds: 0,
      archRefactors: 0,
      retroCount: 0,
    },
    mission: {
      num: 11,
      id: 'secret_boss_matt',
      kind: 'secret_boss_matt',
      act: 3,
      dayKey: 'boss_mission_day',
      beat: 'boss_fight',
      difficulty: 5,
      titleKey: 'boss_mission_title',
      domain: 'auth',
      domainLabelKey: 'boss_mission_domain',
      scenarioId: 'secret_boss_matt',
      intro: {
        speaker: 'matt',
        emotion: 'boss',
        textKey: 'boss_mission_intro_text',
        barkKey: 'boss_mission_intro_bark',
      },
      retroWindow: false,
      retroCleared: false,
      retroChoices: [],
      pendingReviewChoice: null,
      trailEffects: [],
      complications: [],
    },
    future: [],
    run: null,
    daily: null,
    boss: {
      active: true,
      playerHp: 100,
      playerMaxHp: 100,
      bossHp: 250,
      bossMaxHp: 250,
      phase2Threshold: options.hideBadgesFromAct1 ? 180 : 160,
      cdMax: options.hideBadgesFromAct1 ? 3 : 2,
      lastCdConflictTurn: -99,
      feintsShown: 0,
      superCharge: 0,
      combo: 0,
      maxCombo: 0,
      phase: 1,
      round: 1,
      phase2Turns: 0,
      attackBag: initBag,
      bagCycles: 0,
      oauthShown: false,
      feintPending: false,
      cdConflictsDone: 0,
      lockedMoveId: null,
      emeraldGridFlash: false,
      vibecodeDisguised: false,
      vibecodeTriggered: false,
      whisperHijackPending: false,
      whisperHijackUsed: false,
      attackHistory: [firstAttack.id],
      currentAttackId: firstAttack.id,
      currentAttack: firstAttack,
      tauntKey,
      tauntParams,
      lastExchange: {
        kind: 'intro',
        playerDmg: 0,
        bossDmg: 0,
        calloutKey: 'boss_callout_intro',
        calloutParams: {},
        attacker: 'boss',
        seq: 0,
      },
      feedback: {
        stampKey: 'boss_callout_intro',
        stampParams: {},
        consequenceKey: 'boss_intro_consequence',
        consequenceParams: {},
        barkKey: 'boss_intro_bark',
        barkParams: {},
        speaker: 'matt',
        emotion: 'boss',
      },
    },
    activeStrip: stripComicForState(COMIC_STRIPS.strip_boss_matt_intro),
    epilogue: null,
    levelLog: [],
    lastStageDebrief: null,
    runLog: [],
    moveHistory: [],
    lastAction: null,
    ok: true,
    lastNotice: 'bossIntro',
    lastStamp: '',
    lastConsequence: '',
    lastBark: null,
    lastCascade: [],
    lastCause: '',
    rolledBack: false,
    repeatMiss: false,
    events: [],
  };
  syncMirrors(S);
  syncHandSlots(S);
  return S;
}

function getBossComboBonus(combo) {
  return combo >= 2 ? Math.min(6, (combo - 1) * 2) : 0;
}

function applyBossAction(S, id) {
  const b = S.boss;
  if (!b || !b.active || b.bossHp <= 0 || b.playerHp <= 0) return;

  const atk = b.currentAttack || BOSS_ATTACKS.find((a) => a.id === b.currentAttackId);
  const move = BOSS_MOVES[id];
  if (!move || !atk) return;
  if (b.lockedMoveId && id === b.lockedMoveId) return;

  const isHardMode = Boolean(S.settings && S.settings.hideBadgesFromAct1);
  const p2Threshold = b.phase2Threshold || (isHardMode ? 180 : 160);
  const seq = (b.lastExchange ? b.lastExchange.seq : 0) + 1;
  const advanceTurn = (enteredPhase2 = false) => {
    b.round += 1;
    if (b.phase >= 2) b.phase2Turns = (b.phase2Turns || 0) + 1;
    b.emeraldGridFlash = Boolean(enteredPhase2);
    const disguiseTurns = isHardMode ? 3 : 2;
    b.vibecodeDisguised = Boolean(b.phase >= 2 && b.phase2Turns >= 1 && b.phase2Turns <= disguiseTurns);
    // F9 fix: Expire Feint whisper hijack whenever moving off the Feint round!
    b.whisperHijackPending = false;
    const next = drawNextBossAttack(S.seed, b, atk.id, { enteredPhase2 });
    b.currentAttackId = next.id;
    b.currentAttack = next;
    if (!Array.isArray(b.attackHistory)) b.attackHistory = [];
    b.attackHistory.push(next.id);
    return next;
  };

  // 1. SUPER MOVE: /retro + /implement-spec (-50 HP, +10 HP heal, breaks any attack & Feint!)
  if (id === 'boss_super' && b.superCharge >= 100) {
    const dmg = move.superDmg;
    const heal = move.superHeal || 10;
    b.superCharge = 0;
    b.combo += 1;
    b.maxCombo = Math.max(b.maxCombo, b.combo);
    b.lockedMoveId = null;
    b.bossHp = clamp(b.bossHp - dmg, 0, b.bossMaxHp);
    b.playerHp = clamp(b.playerHp + heal, 0, b.playerMaxHp);
    S.repoHealth = b.playerHp;
    S.botEmotion = 'smart';
    b.lastExchange = {
      kind: b.bossHp <= 0 ? 'ko' : 'super',
      playerDmg: 0,
      bossDmg: dmg,
      calloutKey: b.bossHp <= 0 ? 'boss_callout_ko' : 'boss_move_boss_super_callout',
      calloutParams: {},
      attacker: 'player',
      seq,
    };

    if (b.bossHp <= 0) {
      S.stagesCleared = 1;
      b.whisperHijackPending = false;
      S.activeStrip = stripComicForState(COMIC_STRIPS.strip_boss_matt_twist);
      b.tauntKey = 'boss_taunt_ko';
      b.tauntParams = {};
      b.feedback = {
        stampKey: 'boss_stamp_ko',
        stampParams: {},
        consequenceKey: 'boss_conseq_super_ko',
        consequenceParams: {},
        barkKey: 'boss_bark_super_ko',
        barkParams: {},
        speaker: 'bot',
        emotion: 'smart',
      };
      recordOutcome(S, id, true, 'bossKO', '', {
        speaker: 'bot',
        emotion: 'smart',
        cascade: ['retro', 'implement-spec'],
      });
      return;
    }

    const enteredPhase2 = b.phase === 1 && b.bossHp <= p2Threshold;
    if (enteredPhase2) b.phase = 2;
    const nextAtk = advanceTurn(enteredPhase2);
    b.tauntKey = enteredPhase2
      ? 'boss_taunt_super_p2'
      : (nextAtk && nextAtk.isCdTrap ? 'boss_taunt_super_cd_trap' : 'boss_taunt_super_hit');
    b.tauntParams = {};
    b.feedback = {
      stampKey: enteredPhase2 ? 'boss_stamp_phase2' : 'boss_move_boss_super_callout',
      stampParams: {},
      consequenceKey: enteredPhase2 ? 'boss_conseq_super_p2' : 'boss_conseq_super_hit',
      consequenceParams: { dmg, heal },
      barkKey: 'boss_bark_super_hit',
      barkParams: {},
      speaker: 'bot',
      emotion: 'smart',
    };
    recordOutcome(S, id, true, 'bossSuperHit', '', {
      speaker: 'bot',
      emotion: 'smart',
      cascade: ['retro', 'implement-spec'],
    });
    return;
  }

  // 2. MUNCHKIN TRAP: Lucky Vibecode* (-30 / -34 HP, -50% Super)
  if (id === 'boss_vibecode') {
    const selfDmg = isHardMode ? 34 : 30;
    b.vibecodeTriggered = true;
    b.combo = 0;
    b.lockedMoveId = null;
    b.superCharge = Math.max(0, b.superCharge - 50);
    b.playerHp = clamp(b.playerHp - selfDmg, 0, b.playerMaxHp);
    S.repoHealth = b.playerHp;
    S.trail.tornadoHits += 1;
    S.botEmotion = 'tornado';
    b.lastExchange = {
      kind: 'trap',
      playerDmg: selfDmg,
      bossDmg: 0,
      calloutKey: 'boss_callout_vibecode',
      calloutParams: { dmg: selfDmg },
      attacker: 'self',
      seq,
    };
    b.tauntKey = 'boss_taunt_vibecode';
    b.tauntParams = {};
    if (b.playerHp > 0) advanceTurn(false);
    b.feedback = {
      stampKey: 'boss_stamp_vibecode',
      stampParams: {},
      consequenceKey: 'boss_conseq_vibecode',
      consequenceParams: { dmg: selfDmg },
      barkKey: 'boss_bark_vibecode',
      barkParams: {},
      speaker: 'matt',
      emotion: 'boss',
    };
    recordOutcome(S, id, false, 'bossVibecodeTrap', '', {
      speaker: 'matt',
      emotion: 'boss',
    });
    if (b.playerHp <= 0) S.lastCause = 'bossKO';
    return;
  }

  // 3. TACTICAL GUARD against a normal attack (-8 / -10 HP, +10% super, clears lock!)
  if (id === 'boss_guard' && !atk.isFeint) {
    const chipSelf = isHardMode ? (move.guardDmgHardcore || 10) : (move.guardDmg || 8);
    const superGain = move.guardSuperGain || 10;
    b.combo = 0;
    b.lockedMoveId = null;
    b.playerHp = clamp(b.playerHp - chipSelf, 0, b.playerMaxHp);
    b.superCharge = clamp(b.superCharge + superGain, 0, 100);
    S.repoHealth = b.playerHp;
    S.botEmotion = 'focus';
    b.lastExchange = {
      kind: 'guard',
      playerDmg: chipSelf,
      bossDmg: 0,
      calloutKey: 'boss_callout_guard',
      calloutParams: { dmg: chipSelf },
      attacker: 'boss',
      seq,
    };
    if (b.playerHp > 0) advanceTurn(false);
    b.tauntKey = atk.isCdTrap ? 'boss_taunt_guard_cd_trap' : 'boss_taunt_guard_normal';
    b.tauntParams = {};
    b.feedback = {
      stampKey: 'boss_stamp_guard',
      stampParams: { dmg: chipSelf },
      consequenceKey: 'boss_conseq_guard',
      consequenceParams: { attackId: atk.id, dmg: chipSelf, superGain },
      barkKey: 'boss_bark_guard',
      barkParams: { dmg: chipSelf },
      speaker: 'bot',
      emotion: 'focus',
    };
    recordOutcome(S, id, true, 'bossGuard', '', {
      speaker: 'bot',
      emotion: 'focus',
    });
    if (b.playerHp <= 0) S.lastCause = 'bossKO';
    return;
  }

  // 4. EXACT SKILL COUNTER (including catching a Feint with boss_guard!)
  if (id === atk.counterId) {
    b.combo += 1;
    b.maxCombo = Math.max(b.maxCombo, b.combo);
    const comboBonus = getBossComboBonus(b.combo);
    const dmg = move.counterDmg + comboBonus;
    b.bossHp = clamp(b.bossHp - dmg, 0, b.bossMaxHp);
    b.superCharge = clamp(b.superCharge + move.superGain, 0, 100);
    S.botEmotion = 'smart';
    const isKO = b.bossHp <= 0;
    const isFeintCatch = Boolean(atk.isFeint && id === 'boss_guard');
    b.lastExchange = {
      kind: isKO ? 'ko' : 'counter',
      playerDmg: 0,
      bossDmg: dmg,
      calloutKey: isKO ? 'boss_callout_ko' : 'boss_callout_counter',
      calloutParams: isKO ? {} : { moveId: id, dmg },
      attacker: 'player',
      seq,
    };

    if (isKO) {
      S.stagesCleared = 1;
      b.lockedMoveId = null;
      b.whisperHijackPending = false;
      S.activeStrip = stripComicForState(COMIC_STRIPS.strip_boss_matt_twist);
      b.tauntKey = 'boss_taunt_ko';
      b.tauntParams = {};
      b.feedback = {
        stampKey: 'boss_stamp_ko',
        stampParams: {},
        consequenceKey: 'boss_conseq_counter_ko',
        consequenceParams: { moveId: id },
        barkKey: 'boss_bark_counter_ko',
        barkParams: {},
        speaker: 'bot',
        emotion: 'smart',
      };
      recordOutcome(S, id, true, 'bossKO', '', {
        speaker: 'bot',
        emotion: 'smart',
      });
      return;
    }

    const enteredPhase2 = b.phase === 1 && b.bossHp <= p2Threshold;
    if (enteredPhase2) b.phase = 2;
    // In Phase 2 (never stance), a skill counter goes on 1-turn cooldown (guard never locks!)
    b.lockedMoveId = (b.phase >= 2 && id !== 'boss_guard') ? id : null;
    const nextAtk = advanceTurn(enteredPhase2);
    const tauntKeyPool = BOSS_COUNTER_TAUNT_KEYS[id];
    if (enteredPhase2) {
      b.tauntKey = 'boss_taunt_counter_p2';
      b.tauntParams = {};
    } else if (nextAtk && nextAtk.isCdTrap) {
      b.tauntKey = 'boss_taunt_counter_cd_trap';
      b.tauntParams = { moveId: id };
    } else if (isFeintCatch) {
      b.tauntKey = 'boss_taunt_counter_feint';
      b.tauntParams = {};
    } else if (tauntKeyPool) {
      b.tauntKey = tauntKeyPool[(b.round + b.combo) % tauntKeyPool.length];
      b.tauntParams = {};
    } else {
      b.tauntKey = 'boss_taunt_counter_fallback';
      b.tauntParams = { attackId: atk.id, moveId: id };
    }

    const superReady = b.superCharge >= 100;
    const consequenceKey = isFeintCatch
      ? 'boss_conseq_counter_feint'
      : b.lockedMoveId
        ? (superReady ? 'boss_conseq_counter_cd_super' : 'boss_conseq_counter_cd')
        : (superReady ? 'boss_conseq_counter_super' : 'boss_conseq_counter');
    const barkKey = isFeintCatch
      ? 'boss_bark_counter_feint'
      : (superReady ? 'boss_bark_counter_super_ready' : 'boss_bark_counter_combo');
    b.feedback = {
      stampKey: enteredPhase2 ? 'boss_stamp_phase2' : 'boss_stamp_counter',
      stampParams: enteredPhase2 ? {} : { moveId: id, combo: b.combo },
      consequenceKey,
      consequenceParams: { dmg, superCharge: b.superCharge, moveId: id },
      barkKey,
      barkParams: { combo: b.combo },
      speaker: 'bot',
      emotion: 'smart',
    };
    recordOutcome(S, id, true, 'bossCounter', '', {
      speaker: 'bot',
      emotion: 'smart',
    });
    return;
  }

  // 5. WRONG COUNTER (or greedy attack into a Feint!) — 0 chip damage to Boss, -25% Super!
  const baseDmg = atk.isFeint
    ? 40
    : (atk.isCdTrap ? 36 : (b.phase >= 2 ? 32 : 28));
  const bossHit = baseDmg + (isHardMode ? 6 : 0);
  b.combo = 0;
  b.lockedMoveId = null;
  b.superCharge = Math.max(0, b.superCharge - 25);
  b.playerHp = clamp(b.playerHp - bossHit, 0, b.playerMaxHp);
  S.repoHealth = b.playerHp;
  S.botEmotion = 'strained';
  b.lastExchange = {
    kind: 'hit',
    playerDmg: bossHit,
    bossDmg: 0,
    calloutKey: atk.isFeint ? 'boss_callout_feint_hit' : 'boss_callout_guard_broken',
    calloutParams: { dmg: bossHit },
    attacker: 'boss',
    seq,
  };

  if (b.playerHp > 0) advanceTurn(false);
  b.tauntKey = atk.isFeint ? 'boss_taunt_wrong_feint' : 'boss_taunt_wrong_normal';
  b.tauntParams = atk.isFeint ? {} : { attackId: atk.id };
  b.feedback = {
    stampKey: atk.isFeint ? 'boss_stamp_wrong_feint' : 'boss_stamp_wrong_normal',
    stampParams: {},
    consequenceKey: atk.isFeint ? 'boss_conseq_wrong_feint' : 'boss_conseq_wrong_normal',
    consequenceParams: { attackId: atk.id, dmg: bossHit },
    barkKey: atk.isFeint ? 'boss_bark_wrong_feint' : 'boss_bark_wrong_normal',
    barkParams: { attackId: atk.id },
    speaker: 'bot',
    emotion: 'strained',
  };
  recordOutcome(S, id, false, 'bossGuardBroken', '', {
    speaker: 'bot',
    emotion: 'strained',
  });
  if (b.playerHp <= 0) S.lastCause = 'bossKO';
}

// --- Core State Initialization ---

function campaignBase(seed, tier, random, startStageIndex = 0, options = {}) {
  const tierCfg = TIER_CONFIG[tier] || TIER_CONFIG[2];
  const campaignRunCount = Math.max(0, Number(options.campaignRunCount) || 0);
  const recentScenarios = Array.isArray(options.recentScenarios) ? options.recentScenarios.slice() : [];
  const queue = options.variedEnv
    ? buildVariedEnvQueue(tierCfg, random, { recentScenarios })
    : buildCampaignQueue(tierCfg, random, {
        campaignRunCount,
        recentScenarios,
      });

  const idx = clamp(startStageIndex, 0, queue.length - 1);
  if (options.campaignVersion !== 2) queue.forEach(prepareSources);
  const current = queue[idx];
  // Campaign stages do not use Lena Caprices.
  current.caprice = null;
  const remaining = queue.slice(idx + 1);
  const carriedChips = [];
  const replayIntroText = (idx === 0 && campaignRunCount >= 1)
    ? msg('notice_replay_intro', { n: campaignRunCount + 1 })
    : (current.intro ? (current.intro.textKey ? msg(current.intro.textKey, current.intro.textParams) : current.intro.text) : '');
  const replayIntroBark = (idx === 0 && campaignRunCount >= 1)
    ? barkDesc('matt', 'explain', 'bark_replay_intro', { n: campaignRunCount + 1 })
    : (current.intro
      ? (current.intro.barkKey
        ? barkDesc(current.intro.speaker, current.intro.emotion, current.intro.barkKey, current.intro.barkParams)
        : { speaker: current.intro.speaker, emotion: current.intro.emotion, text: current.intro.bark })
      : null);

  const S = {
    mode: 'campaign',
    campaignVersion: options.campaignVersion === 2 ? 2 : 3,
    seed,
    tier,
    stage: idx,
    campaignStart: idx + 1,
    campaignRunCount,
    persona: stripPersonaForState(PERSONAS[0]),
    handSlots: [],
    playedScenarios: [],
    playedSkills: [],
    handSalt: 0,
    nextStageBonusHours: 0,
    totalStages: queue.length - idx,
    campaignTotal: queue.length,
    stagesCleared: 0,
    hoursLeft: current.hoursBudget,
    hoursLimit: current.hoursBudget,
    turnsLeft: current.hoursBudget,
    turnLimit: current.hoursBudget,
    repoHealth: tierCfg.startHealth, // 100!
    maxRepoHealth: 100,
    stability: tierCfg.startHealth,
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
      hideBadgesFromAct1: false,
    },
    hardcoreQualified: false,
    showSymptomBadges: current.act === 1 && campaignRunCount === 0,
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
    stack: clone(current.startStack || []),
    shelf: {
      docsAgents: idx > 0,
      glossary: idx > 0,
      adrCount: idx > 0 ? 1 : 0,
      archCandidates: [],
      archDebtCleared: false,
      retroChips: carriedChips,
      retroChipMeta: {},
      collectedRetroChips: carriedChips.slice(),
      denisBombs: [],
      spec: false,
      tickets: Boolean(current && current.preloadedOwnTicket),
      ticketsTotal: current && current.preloadedOwnTicket ? (current.ticketsTotal || 2) : 0,
      ticketsDoneCount: 0,
      prototypeBranch: false,
      researchDoc: false,
      questionnaireDoc: false,
      wizardScript: false,
      wayfinderMap: null,
      subagentReport: false,
    },
    synergyState: {
      usesThisStage: {},
      triggeredThisStep: [],
    },
    repo: {
      configured: idx > 0,
      glossary: idx > 0,
      adrCount: idx > 0 ? 1 : 0,
      retroChips: carriedChips,
    },
    trail: {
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
    },
    run: {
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
    },
    mission: current,
    future: remaining,
    activeStrip: (idx === 0 && current.stripBefore && COMIC_STRIPS[current.stripBefore])
      ? stripComicForState(COMIC_STRIPS[current.stripBefore])
      : null,
    epilogue: null,
    ok: true,
    lastAction: '',
    lastNotice: idx === 0 ? 'opening' : 'levelJumped',
    lastStamp: msg('stamp_stage_num', { n: current.num }),
    lastConsequence: replayIntroText,
    lastBark: replayIntroBark,
    lastCause: '',
    lastCascade: [],
    lastHandoffDir: 'out',
    events: [],
    rolledBack: false,
    repeatMiss: false,
    levelLog: [],
    lastStageDebrief: null,
    runLog: [],
    moveHistory: [],
    daily: {
      active: false,
      dateStr: '',
      dayNumber: 0,
      modifier: null,
    },
  };

  return S;
}

function startState(seed, tier, random, startStageIndex = 0, options = {}) {
  const S = campaignBase(seed,tier,random,startStageIndex,options);
  if (getModePolicy(S).projectHistory) { enterProject(S); enterThursday(S); enterRelease(S); }
  syncMirrors(S);
  syncHandSlots(S);
  return S;
}

/**
 * Round 06: Create a deterministic 5-day branching «Свободный забег» (Free Run) state.
 */
function startRunState(seed, _tools, options = {}) {
  const s = (seed >>> 0) || 1;
  const tier = clamp(Number(options.tier ?? 2), 0, 2);
  const persona = PERSONAS.find((p) => p.id === options.personaId) || PERSONAS[0];
  const fork1 = buildRunDayFork(s, 1, [], 0).map(stripRunNodeForState);
  const placeholderMission = makeRunMapMission(1, 0);
  const startChips = (persona.startChips || []).map((cid) => (cid === 'fan_out_implement' ? 'spec_fanout' : cid));

  const S = {
    mode: 'run',
    seed: s,
    tier,
    stage: 0,
    campaignRunCount: 1,
    persona: stripPersonaForState(persona),
    handSlots: [],
    playedScenarios: [],
    playedSkills: [],
    handSalt: 0,
    nextStageBonusHours: 0,
    totalStages: 5,
    campaignTotal: 5,
    stagesCleared: 0,
    hoursLeft: 12,
    hoursLimit: 12,
    turnsLeft: 12,
    turnLimit: 12,
    repoHealth: persona.startHealth || 100,
    maxRepoHealth: 100,
    stability: persona.startHealth || 100,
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
      hideBadgesFromAct1: true,
    },
    hardcoreQualified: false,
    showSymptomBadges: false,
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
    stack: [],
    shelf: {
      docsAgents: true, // Free Run starts on an initialized repo
      glossary: Boolean(persona.startGlossary),
      adrCount: persona.startGlossary ? 1 : 0,
      archCandidates: [],
      archDebtCleared: false,
      retroChips: startChips.slice(),
      retroChipMeta: {},
      collectedRetroChips: startChips.slice(),
      offeredRetroIds: [],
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
    },
    synergyState: {
      usesThisStage: {},
      triggeredThisStep: [],
    },
    repo: {
      configured: true,
      glossary: Boolean(persona.startGlossary),
      adrCount: persona.startGlossary ? 1 : 0,
      retroChips: startChips.slice(),
    },
    trail: {
      skippedGlossary: false,
      grillMeUsed: 0,
      unresolvedDebt: persona.startDebt ? 1 : 0,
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
    },
    run: {
      active: true,
      seed: s,
      personaId: persona.id,
      phase: 'map',
      day: 1,
      totalDays: 5,
      overtimeDay: 0,
      isOvertime: false,
      bossDefeated: false,
      bonusHoursCarry: 0,
      lastOvertimeEvent: '',
      usedScenarioIds: [],
      mapDays: [
        { day: 1, overtimeDay: 0, choices: fork1, chosenNodeId: null, completed: false },
        { day: 2, overtimeDay: 0, choices: null, chosenNodeId: null, completed: false },
        { day: 3, overtimeDay: 0, choices: null, chosenNodeId: null, completed: false },
        { day: 4, overtimeDay: 0, choices: null, chosenNodeId: null, completed: false },
        { day: 5, overtimeDay: 0, isBoss: true, choices: null, chosenNodeId: null, completed: false },
      ],
      currentChoices: fork1,
      completedNodes: [],
      record: null,
    },
    mission: placeholderMission,
    future: [],
    activeStrip: null,
    epilogue: null,
    ok: true,
    lastAction: '',
    lastNotice: 'runOpened',
    lastStamp: msg('stamp_run_day_1'),
    lastConsequence: placeholderMission.intro.textKey ? msg(placeholderMission.intro.textKey, placeholderMission.intro.textParams) : placeholderMission.intro.text,
    lastBark: placeholderMission.intro.barkKey
      ? barkDesc('matt', 'explain', placeholderMission.intro.barkKey, placeholderMission.intro.barkParams)
      : { speaker: 'matt', emotion: 'explain', text: placeholderMission.intro.bark },
    lastCause: '',
    lastCascade: [],
    lastHandoffDir: 'out',
    events: [],
    rolledBack: false,
    repeatMiss: false,
    levelLog: [],
    lastStageDebrief: null,
    runLog: [],
    moveHistory: [],
    daily: {
      active: false,
      dateStr: '',
      dayNumber: 0,
      modifier: null,
    },
  };

  syncMirrors(S);
  syncHandSlots(S);
  return S;
}

/**
 * Round 07: Create a deterministic 2-stage «Гриль дня» (Daily Grill) state for dateStr (YYYY-MM-DD).
 */
function startDailyState(dateStr, _tools, options = {}) {
  const tier = clamp(Number(options.tier ?? 2), 0, 2);
  const tierCfg = TIER_CONFIG[tier] || TIER_CONFIG[2];
  const { info, queue } = buildDailyQueue(dateStr, tierCfg);
  const current = queue[0];
  if (!current.caprice) {
    const dailyModId = current.dailyModifierId || (info.modifier ? info.modifier.id : null);
    const excludeIds = getCapriceExcludeIds(current, { dailyModId, hoursLimit: current.hoursBudget });
    current.caprice = pickLenaCaprice(info.seed, 3, current.num || 1, { excludeIds });
  }
  const remaining = queue.slice(1);

  const S = {
    mode: 'daily',
    seed: info.seed,
    tier,
    stage: 0,
    campaignRunCount: 1,
    persona: stripPersonaForState(PERSONAS[0]),
    handSlots: [],
    playedScenarios: [],
    playedSkills: [],
    handSalt: 0,
    nextStageBonusHours: 0,
    totalStages: queue.length,
    campaignTotal: queue.length,
    stagesCleared: 0,
    hoursLeft: current.hoursBudget,
    hoursLimit: current.hoursBudget,
    turnsLeft: current.hoursBudget,
    turnLimit: current.hoursBudget,
    repoHealth: 100,
    maxRepoHealth: 100,
    stability: 100,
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
      hideBadgesFromAct1: true,
    },
    hardcoreQualified: false,
    showSymptomBadges: false,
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
    stack: clone(current.startStack || []),
    shelf: {
      docsAgents: true,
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
    },
    synergyState: {
      usesThisStage: {},
      triggeredThisStep: [],
    },
    repo: {
      configured: true,
      glossary: false,
      adrCount: 0,
      retroChips: [],
    },
    trail: {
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
    },
    run: {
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
    },
    daily: {
      active: true,
      dateStr: info.dateStr,
      dayNumber: info.dayNumber,
      modifier: stripDailyModifierForState(info.modifier),
    },
    mission: current,
    future: remaining,
    activeStrip: null,
    epilogue: null,
    ok: true,
    lastAction: '',
    lastNotice: 'dailyOpened',
    lastStamp: msg('stamp_daily_day', { n: info.dayNumber }),
    lastConsequence: info.modifier && info.modifier.id ? msg(`dailyMod_${info.modifier.id}_desc`) : '',
    lastBark: current.intro
      ? (current.intro.barkKey
        ? barkDesc(current.intro.speaker, current.intro.emotion, current.intro.barkKey, current.intro.barkParams)
        : { speaker: current.intro.speaker, emotion: current.intro.emotion, text: current.intro.bark })
      : null,
    lastCause: '',
    lastCascade: [],
    lastHandoffDir: 'out',
    events: [],
    rolledBack: false,
    repeatMiss: false,
    levelLog: [],
    lastStageDebrief: null,
    runLog: [],
    moveHistory: [],
  };

  S._wasAboveSmart = false;
  syncMirrors(S, { trackSmartExceed: false, trackContextStats: true });
  syncHandSlots(S);
  return S;
}

export function formatDailyMoveStrip(S) {
  const hist = Array.isArray(S && S.moveHistory) ? S.moveHistory : [];
  const toEmoji = (c) => (c === 'red' ? '🔴' : (c === 'yellow' ? '🟡' : '🟢'));
  let items = hist;
  if (hist.length > 16) {
    items = [...hist.slice(0, 4), ...hist.slice(hist.length - 12)];
  }
  const body = items.map(toEmoji).join('');
  const st = status(S);
  const endEmoji = st === 'won' ? '✅' : (st === 'lost' ? '❌' : '⏳');
  return `${body}${endEmoji}`;
}

/**
 * Spoiler-free 3-line share card for «Гриль дня» / Daily Grill.
 */
export function buildDailyShareText(S, shareUrl = '', locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const d = (S && S.daily) || { dayNumber: 1, dateStr: '2026-12-08', modifier: null };
  const localizedMod = d.modifier ? localizeDailyModifier(d.modifier, loc) : null;
  const modTitle = (localizedMod && localizedMod.title) || i18nT(loc, 'daily_share_fallback_mod');
  const strip = formatDailyMoveStrip(S);
  const peak = Math.round((S && (S.peakTokens || S.contextK)) || 0);
  const tornados = (S && S.trail && S.trail.tornadoHits) || 0;
  const health = Math.round((S && S.repoHealth) ?? 100);
  const line1 = i18nT(loc, 'daily_share_line1', { dayNumber: d.dayNumber, dateStr: d.dateStr, modTitle });
  const line2 = i18nT(loc, 'daily_share_line2', { strip, peak, tornados, health });
  const line3 = shareUrl
    ? i18nT(loc, 'daily_share_line3_url', { shareUrl })
    : i18nT(loc, 'daily_share_line3_plain');
  return `${line1}\n${line2}\n${line3}`;
}

function resolveViewForHelper(stateOrView, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  if (!stateOrView || typeof stateOrView !== 'object') return null;
  if (stateOrView.resources && stateOrView.campaign && stateOrView.locale === loc) {
    return stateOrView;
  }
  if (stateOrView.mission && !stateOrView.resources) {
    return getViewModel(stateOrView, loc);
  }
  const relocalizedSynergies = Array.isArray(stateOrView.synergies)
    ? stateOrView.synergies.map((s) => {
      if (!s || !s.id) return s;
      const def = RETRO_UPGRADES.find((u) => u.id === s.id);
      return def ? { ...s, ...localizeRetroChip(def, loc, stateOrView) } : s;
    })
    : stateOrView.synergies;
  return {
    ...stateOrView,
    locale: loc,
    persona: stateOrView.persona ? localizePersona(stateOrView.persona, loc) : stateOrView.persona,
    synergies: relocalizedSynergies,
    daily: stateOrView.daily
      ? {
          ...stateOrView.daily,
          modifier: stateOrView.daily.modifier ? localizeDailyModifier(stateOrView.daily.modifier, loc) : null,
        }
      : stateOrView.daily,
    campaign: stateOrView.campaign
      ? {
          ...stateOrView.campaign,
          epilogue: stateOrView.campaign.epilogue ? localizeEpilogue(stateOrView.campaign.epilogue, loc) : null,
        }
      : stateOrView.campaign,
  };
}

/**
 * Pure zero-DOM data builder for all 4 Release Pass PNG card variants
 * (Ship Week, Free Run, Daily Grill, Dark Matt KO) in 'ru' or 'en'.
 */
export function buildReleasePassData(stateOrView, locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  const view = resolveViewForHelper(stateOrView, loc) || {};
  const isBoss = Boolean(view.boss && view.boss.active);
  const isDaily = Boolean(!isBoss && view.daily && view.daily.active);
  const isRun = Boolean(!isBoss && !isDaily && view.run && view.run.active);
  const mode = isBoss ? 'boss' : (isDaily ? 'daily' : (isRun ? 'run' : 'campaign'));

  const headerColor = isBoss ? '#842950' : (isDaily ? '#d96b1f' : (isRun ? '#20584d' : '#1b1713'));
  let stampValue = isBoss ? 'KO' : ((view.rank && view.rank.rank) || 'A');
  let stampLabel = isBoss ? i18nT(loc, 'boss_png_stamp') : i18nT(loc, 'pass_stamp_rank');
  let stampHighlight = stampValue === 'S' || stampValue === 'KO';

  const repoHealth = Math.round((view.resources && view.resources.repoHealth) ?? 100);
  const score = Math.round((view.rank && view.rank.score) ?? (view.campaign && view.campaign.score) ?? 0);
  const tornados = isDaily
    ? Math.round((view.daily && view.daily.tornadoCount) || 0)
    : Math.round((view.trail && view.trail.tornadoHits) || 0);

  let title = '';
  let subtitle = '';
  let detailsLine1 = '';
  let detailsLine2 = '';

  if (isBoss) {
    const bossRank = (view.rank && view.rank.rank) || 'C';
    title = i18nT(loc, 'boss_png_title');
    subtitle = i18nT(loc, 'boss_png_sub', {
      round: view.boss.round || 1,
      hp: view.boss.playerHp ?? 0,
      maxCombo: view.boss.maxCombo || 0,
    });
    detailsLine1 = i18nT(loc, view.boss.vibecodeTriggered ? 'boss_png_line1_vibecode' : 'boss_png_line1_clean');
    detailsLine2 = i18nT(loc, 'boss_png_line2', { rank: bossRank, score });
  } else if (isDaily) {
    title = i18nT(loc, 'pass_daily_title', {
      dayNumber: view.daily.dayNumber || 1,
      dateStr: view.daily.dateStr || '',
    });
    subtitle = i18nT(loc, 'pass_metrics_daily', {
      peak: Math.round(view.daily.peakContextK || 0),
      tornados,
      hp: repoHealth,
    });
    detailsLine1 = i18nT(loc, 'pass_line1_daily_moves', {
      strip: view.daily.moveStrip || '🟢✅',
    });
    const modTitle = view.daily.modifier && view.daily.modifier.title;
    detailsLine2 = modTitle
      ? i18nT(loc, 'pass_line2_daily_mod', { mod: modTitle })
      : i18nT(loc, 'pass_line2_style', { style: (view.persona && view.persona.name) || i18nT(loc, 'pass_default_style') });
  } else if (isRun) {
    const daysDone = Array.isArray(view.run.completedNodes) ? view.run.completedNodes.length : 0;
    title = i18nT(loc, 'pass_run_title', {
      days: formatUnit(loc, 'day', daysDone),
      seed: view.run.seed || 1,
    });
    subtitle = i18nT(loc, 'pass_metrics_default', { hp: repoHealth, score, tornados });
    const chipNames = (view.synergies || []).map((s) => s.name).filter(Boolean).slice(0, 3);
    detailsLine1 = i18nT(loc, 'pass_line1_chips', {
      chips: chipNames.length ? chipNames.join(', ') : i18nT(loc, 'pass_clean_stack'),
    });
    detailsLine2 = i18nT(loc, 'pass_line2_style', {
      style: (view.persona && view.persona.name) || i18nT(loc, 'pass_default_style'),
    });
  } else {
    const ep = view.campaign && view.campaign.epilogue;
    const finale=view.campaign?.ending;
    stampValue = finale?.outcome==='lost'?'9/10':'10/10';
    stampLabel = i18nT(loc, finale?.stampKey || 'pass_stamp_shipped');
    stampHighlight = true;
    title = finale?i18nT(loc,finale.titleKey):(ep && ep.title) || i18nT(loc, 'pass_campaign_fallback_title');
    const peak = Math.round(
      (view.campaign && view.campaign.peakContextK)
      ?? (stateOrView && stateOrView.peakTokens)
      ?? (view.resources && view.resources.contextK)
      ?? 0,
    );
    const rb = Math.round((view.trail && view.trail.riskBuilds) || 0);
    subtitle = i18nT(loc, 'pass_metrics_campaign_v2', { peak, rb, t: tornados });

    const guardrailFiles = (view.synergies || [])
      .map((s) => s.envFile || CAMPAIGN_RETRO_FILE_BY_ID[s.id] || s.name)
      .filter(Boolean);
    const intercepts = Math.round((view.trail && view.trail.guardrailIntercepts) || 0);
    if (guardrailFiles.length === 0) {
      detailsLine1 = i18nT(loc, 'pass_line1_no_guardrails');
    } else if (intercepts > 0) {
      detailsLine1 = i18nT(loc, 'pass_line1_guardrails_intercepts', {
        files: guardrailFiles.join(', '),
        n: intercepts,
      });
    } else {
      detailsLine1 = i18nT(loc, 'pass_line1_guardrails', {
        files: guardrailFiles.join(', '),
      });
    }

    const l1 = Math.round((view.campaign && view.campaign.symptomHintsUsed) || 0);
    const l2 = Math.round((view.campaign && view.campaign.directHintsUsed) || 0);
    const autonomy = l2 > 0
      ? i18nT(loc, 'autonomy_l2_used', { n: l2 })
      : (l1 > 0 ? i18nT(loc, 'autonomy_l1_only', { k: l1 }) : i18nT(loc, 'autonomy_no_hints'));
    const retries = Math.round((view.campaign && view.campaign.stageRetries) || 0);
    const attempts = retries === 0
      ? i18nT(loc, 'pass_attempts_first_try')
      : i18nT(loc, 'pass_attempts_retries', { n: retries });
    detailsLine2 = i18nT(loc, 'pass_line2_campaign_v2', { autonomy, attempts });
  }

  return {
    locale: loc,
    mode,
    headerColor,
    header: i18nT(loc, 'pass_header'),
    stampValue,
    stampLabel,
    stampHighlight,
    title,
    subtitle,
    detailsLine1,
    detailsLine2,
    footer: i18nT(loc, 'pass_footer'),
    filename: opts.filename || 'skill-grill-pass.png',
    shareTitle: i18nT(loc, 'pass_share_title'),
    shareText: title,
    readyStatus: i18nT(loc, 'sharePngReady'),
    failedStatus: i18nT(loc, 'sharePngFailed'),
  };
}

const LEGACY_TROPHY_MIGRATION = {
  on_the_edge: 'clean_boundary',
};

export function migrateTrophyIds(ids) {
  if (!Array.isArray(ids)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of ids) {
    if (typeof raw !== 'string' || !raw) continue;
    const mapped = LEGACY_TROPHY_MIGRATION[raw] || raw;
    if (!seen.has(mapped)) {
      seen.add(mapped);
      out.push(mapped);
    }
  }
  return out;
}

export function isFreeRunVictoryLocked(stateOrView) {
  const run = stateOrView && stateOrView.run;
  if (!run || !run.active) return false;
  return Boolean(run.bossDefeated || (Array.isArray(run.completedNodes) && run.completedNodes.length >= 5));
}

export function evaluateOutcomeTrophies(view, { dailyWins = 0, dailyLiveWins, dailyStreak = 0 } = {}) {
  if (!view || (view.status !== 'won' && view.status !== 'lost')) return [];
  const earned = [];
  const isBoss = Boolean(view.boss && view.boss.active);
  const isDaily = Boolean(view.daily && view.daily.active);
  const isRun = Boolean(view.run && view.run.active);
  const fullWeek = !(view.campaign?.startStage > 1);
  const runVictoryLocked = isRun && (view.status === 'won' || isFreeRunVictoryLocked(view));
  const isWonOrLocked = view.status === 'won' || runVictoryLocked;
  const eligibleForSRank = (view.status === 'won' && isDaily) || runVictoryLocked;
  if (eligibleForSRank && view.rank && view.rank.rank === 'S') earned.push('s_rank');
  if (isWonOrLocked && fullWeek && !isBoss && !isDaily && view.trail && (view.trail.maxCleanBoundaryStreak || 0) >= 3) {
    earned.push('clean_boundary');
  }
  if (isBoss) {
    if (view.status === 'won') {
      earned.push('boss_ko');
      if (view.boss.vibecodeTriggered) earned.push('survived_vibecode');
      if (view.boss.hardcoreQualified) earned.push('no_badges_clear');
    }
  } else if (isDaily) {
    const effectiveLiveWins = typeof dailyLiveWins === 'number' ? dailyLiveWins : dailyWins;
    if (view.status === 'won' && (effectiveLiveWins >= 3 || dailyStreak >= 3)) earned.push('daily_streak_3');
  } else if (isRun) {
    if (runVictoryLocked) earned.push('run_winner');
    if (runVictoryLocked && ((view.trail && view.trail.denisHacksUsed) || 0) >= 2) earned.push('king_duct_tape');
    if ((view.run.completedNodes || []).length >= 8) earned.push('overtime_8');
  } else if (view.status === 'won' && fullWeek) {
    const trail = view.trail || {};
    const tornadoHits = trail.tornadoHits || 0;
    if (tornadoHits === 0) earned.push('zen_master');
    const hasGlossary = Array.isArray(view.shelf)
      ? view.shelf.some((item) => item && item.id === 'glossary')
      : true;
    const stageRetries = Number((view.campaign && view.campaign.stageRetries) || 0);
    const isArchitectPure = Boolean(view.campaign && view.campaign.epilogue && view.campaign.epilogue.id === 'architect')
      && hasGlossary
      && (trail.unresolvedDebt || 0) === 0
      && (trail.riskBuilds || 0) === 0
      && tornadoHits === 0
      && (trail.reviewBounces || 0) === 0
      && stageRetries === 0;
    if (isArchitectPure) earned.push('architect_pure');
  }
  return earned;
}

// --- Cross-Language Duels (?challenge=<b64> & ?duel=<b64> alias) ---

export const DUEL_PAYLOAD_VERSION = 2;
export const DUEL_RULESET_VERSION = 2;

function toBase64Url(str) {
  try {
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      return Buffer.from(str, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

function fromBase64Url(raw) {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const cleaned = raw.trim().replace(/-/g, '+').replace(/_/g, '/');
    if (!cleaned || /[^A-Za-z0-9+/=]/.test(cleaned)) return '';
    const padLen = (4 - (cleaned.length % 4)) % 4;
    const padded = cleaned + '='.repeat(padLen);
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      return Buffer.from(padded, 'base64').toString('utf8');
    }
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

function sanitizeDuelNickname(val) {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t<>]/g, ' ').trim().slice(0, 24);
}

function sanitizeDuelRank(val) {
  if (typeof val !== 'string') return 'A';
  const norm = val.trim().toUpperCase();
  return /^[A-Z][+-]?$/.test(norm) && norm.length <= 2 ? norm : 'A';
}

function sanitizeDuelArchetypeId(val) {
  if (typeof val !== 'string' || !val) return '';
  if (Array.isArray(EPILOGUE_ARCHETYPES)) {
    return EPILOGUE_ARCHETYPES.some((a) => a.id === val) ? val : '';
  }
  return Object.prototype.hasOwnProperty.call(EPILOGUE_ARCHETYPES, val) ? val : '';
}

function sanitizeDuelModifierId(val, normDate) {
  if (typeof val === 'string' && val.trim()) {
    const trimmed = val.trim();
    if (DAILY_MODIFIERS.some((m) => m.id === trimmed)) {
      return trimmed;
    }
    return trimmed;
  }
  const info = normDate ? getDailyInfo(normDate) : null;
  return (info && info.modifier && info.modifier.id) || DAILY_MODIFIERS[0].id;
}

function normalizeDuelObject(obj, { defaultVersion = 1 } = {}) {
  if (!obj || typeof obj !== 'object') return null;
  const verNum = Number(obj.v);
  const v = Number.isInteger(verNum) && verNum >= 1 ? verNum : defaultVersion;
  let ruleset;
  if (Object.prototype.hasOwnProperty.call(obj, 'ruleset') && obj.ruleset !== undefined) {
    if (typeof obj.ruleset !== 'number' || !Number.isInteger(obj.ruleset) || obj.ruleset < 1) {
      return null;
    }
    ruleset = obj.ruleset;
  }
  const nickname = sanitizeDuelNickname(obj.nickname);
  const archetypeId = sanitizeDuelArchetypeId(obj.archetypeId);

  if (obj.mode === 'daily') {
    const normDate = parseStrictDailyDate(obj.date);
    if (!normDate) return null;
    const info = getDailyInfo(normDate);
    const rawMod = obj.modifierId ?? obj.modId ?? obj.mod;
    const out = {
      v,
      mode: 'daily',
      date: normDate,
      dayNumber: Math.max(1, Math.round(Number(obj.dayNumber) || info.dayNumber)),
      modifierId: sanitizeDuelModifierId(rawMod, normDate),
      score: Math.max(0, Math.round(Number(obj.score) || 0)),
      rank: sanitizeDuelRank(obj.rank),
      hp: Math.max(0, Math.min(100, Math.round(Number(obj.hp) || 0))),
      moves: Math.max(0, Math.round(Number(obj.moves) || 0)),
    };
    if (ruleset !== undefined) out.ruleset = ruleset;
    if (nickname) out.nickname = nickname;
    if (archetypeId) out.archetypeId = archetypeId;
    return out;
  }

  if (obj.mode === 'run') {
    const seedNum = (Number(obj.seed) >>> 0);
    if (!Number.isFinite(Number(obj.seed)) || seedNum <= 0) return null;
    const pid = typeof obj.personaId === 'string' ? obj.personaId : 'default';
    if (!PERSONAS.some((p) => p.id === pid)) return null;
    const out = {
      v,
      mode: 'run',
      seed: seedNum,
      personaId: pid,
      days: Math.max(0, Math.round(Number(obj.days) || 0)),
      score: Math.max(0, Math.round(Number(obj.score) || 0)),
      rank: sanitizeDuelRank(obj.rank),
      hp: Math.max(0, Math.min(100, Math.round(Number(obj.hp) || 0))),
    };
    if (ruleset !== undefined) out.ruleset = ruleset;
    if (nickname) out.nickname = nickname;
    if (archetypeId) out.archetypeId = archetypeId;
    return out;
  }

  return null;
}

/**
 * Create a language-agnostic v2 duel payload from game state S or ViewModel.
 */
export function createDuelPayload(stateOrView, opts = {}) {
  if (!stateOrView || typeof stateOrView !== 'object') return null;
  const isDaily = Boolean(stateOrView.daily && stateOrView.daily.active);
  const isRun = Boolean(!isDaily && stateOrView.run && stateOrView.run.active);
  if (!isDaily && !isRun) return null;

  const isRawState = Boolean(stateOrView.mission && !stateOrView.resources);
  const rankObj = isRawState ? computeRank(stateOrView, 'en') : stateOrView.rank;
  const score = Math.round(
    (rankObj && rankObj.score)
    ?? (stateOrView.campaign && stateOrView.campaign.score)
    ?? stateOrView.score
    ?? 0,
  );
  const rank = sanitizeDuelRank((rankObj && rankObj.rank) || 'A');
  const hp = Math.round(
    (stateOrView.resources && stateOrView.resources.repoHealth)
    ?? stateOrView.repoHealth
    ?? 100,
  );
  const epilogueId = (stateOrView.campaign && stateOrView.campaign.epilogue && stateOrView.campaign.epilogue.id)
    || (stateOrView.epilogue && stateOrView.epilogue.id)
    || '';
  const archetypeId = sanitizeDuelArchetypeId(opts.archetypeId !== undefined ? opts.archetypeId : epilogueId);
  const nickname = sanitizeDuelNickname(opts.nickname);

  if (isDaily) {
    const rawModId = stateOrView.daily.modifier && stateOrView.daily.modifier.id;
    const moves = opts.moves !== undefined
      ? opts.moves
      : (stateOrView.turn ?? (stateOrView.daily && stateOrView.daily.moves) ?? 0);
    return normalizeDuelObject({
      v: DUEL_PAYLOAD_VERSION,
      ruleset: DUEL_RULESET_VERSION,
      mode: 'daily',
      date: stateOrView.daily.dateStr,
      dayNumber: stateOrView.daily.dayNumber,
      modifierId: rawModId,
      score,
      rank,
      hp,
      moves,
      nickname,
      archetypeId,
    }, { defaultVersion: DUEL_PAYLOAD_VERSION });
  }

  return normalizeDuelObject({
    v: DUEL_PAYLOAD_VERSION,
    ruleset: DUEL_RULESET_VERSION,
    mode: 'run',
    seed: stateOrView.run.seed ?? stateOrView.seed,
    personaId: (stateOrView.persona && stateOrView.persona.id) || 'default',
    days: Array.isArray(stateOrView.run.completedNodes) ? stateOrView.run.completedNodes.length : 0,
    score,
    rank,
    hp,
    nickname,
    archetypeId,
  }, { defaultVersion: DUEL_PAYLOAD_VERSION });
}

export function encodeDuelPayload(payloadOrState, opts = {}) {
  if (!payloadOrState || typeof payloadOrState !== 'object') return '';
  const isStateOrView = Boolean(
    payloadOrState.mission
    || payloadOrState.resources
    || (payloadOrState.run && typeof payloadOrState.run === 'object')
    || (payloadOrState.daily && typeof payloadOrState.daily === 'object'),
  );
  const isPayloadShape = !isStateOrView && (payloadOrState.mode === 'daily' || payloadOrState.mode === 'run');
  const normalized = isPayloadShape
    ? normalizeDuelObject(payloadOrState, { defaultVersion: DUEL_PAYLOAD_VERSION })
    : createDuelPayload(payloadOrState, opts);
  if (!normalized) return '';
  return toBase64Url(JSON.stringify(normalized));
}

export function decodeDuelPayload(raw) {
  const json = fromBase64Url(raw);
  if (!json) return null;
  try {
    const obj = JSON.parse(json);
    return normalizeDuelObject(obj, { defaultVersion: 1 });
  } catch {
    return null;
  }
}

/**
 * Parse duel payload from a URL or query string.
 * Supports canonical ?challenge=<b64> and ?duel=<b64> alias.
 */
export function parseDuelFromSearch(searchOrUrl) {
  if (!searchOrUrl || typeof searchOrUrl !== 'string') return null;
  try {
    let queryStr = searchOrUrl;
    if (/^https?:\/\//i.test(searchOrUrl)) {
      queryStr = new URL(searchOrUrl).search;
    } else {
      const hashIdx = queryStr.indexOf('#');
      if (hashIdx >= 0) queryStr = queryStr.slice(0, hashIdx);
      const qIdx = queryStr.indexOf('?');
      if (qIdx >= 0) queryStr = queryStr.slice(qIdx + 1);
    }
    const params = new URLSearchParams(queryStr);
    const raw = params.get('challenge') || params.get('duel');
    return decodeDuelPayload(raw);
  } catch {
    return null;
  }
}

export function buildDuelUrl(stateOrView, baseUrl = '', opts = {}) {
  const base = String(baseUrl || '');
  const payload = createDuelPayload(stateOrView, opts);
  if (!payload) return `${base}?mode=boss`;
  const b64 = encodeDuelPayload(payload);
  const paramName = opts.paramName === 'duel' ? 'duel' : 'challenge';
  return b64 ? `${base}?${paramName}=${b64}` : base;
}

export function isDuelMatchingView(duel, stateOrView) {
  if (!duel || !stateOrView) return false;
  if (duel.ruleset !== undefined && Number(duel.ruleset) !== DUEL_RULESET_VERSION) return false;
  if (duel.mode === 'daily') {
    if (!stateOrView.daily || !stateOrView.daily.active) return false;
    const normDate = parseStrictDailyDate(duel.date);
    if (!normDate || stateOrView.daily.dateStr !== normDate) return false;
    const viewModId = stateOrView.daily.modifier && stateOrView.daily.modifier.id;
    const duelModId = duel.modifierId || duel.modId || duel.mod || '';
    if (duelModId && viewModId && duelModId !== viewModId) return false;
    return true;
  }
  if (duel.mode === 'run') {
    const viewPersonaId = (stateOrView.persona && stateOrView.persona.id) || 'default';
    const seedVal = stateOrView.run ? (stateOrView.run.seed ?? stateOrView.seed) : stateOrView.seed;
    return Boolean(
      stateOrView.run
      && stateOrView.run.active
      && Number(seedVal) === Number(duel.seed)
      && viewPersonaId === (duel.personaId || 'default'),
    );
  }
  return false;
}

export function buildDuelBannerData(duel, stateOrView, locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  const view = resolveViewForHelper(stateOrView, loc);
  if (!duel || !view || !isDuelMatchingView(duel, view)) {
    return {
      visible: false,
      validFinish: false,
      locale: loc,
      mode: duel ? duel.mode : null,
      title: '',
      targetText: '',
      fullText: '',
      personaName: '',
      modifierTitle: '',
      archetypeTitle: '',
      nickname: '',
    };
  }

  const nickname = duel.nickname || '';
  const title = nickname
    ? i18nT(loc, 'duelBannerTitleFrom', { name: nickname })
    : i18nT(loc, 'duelBannerTitle');
  const archetypeTitle = duel.archetypeId
    ? i18nT(loc, `epilogue_${duel.archetypeId}_title`)
    : '';

  if (duel.mode === 'daily') {
    const modId = sanitizeDuelModifierId(duel.modifierId, duel.date);
    const modObj = DAILY_MODIFIERS.find((m) => m.id === modId) || DAILY_MODIFIERS[0];
    const localizedMod = localizeDailyModifier(modObj, loc);
    const modifierTitle = (localizedMod && localizedMod.title) || i18nT(loc, 'daily_share_fallback_mod');
    const targetText = i18nT(loc, 'duelBannerDaily', {
      n: duel.dayNumber || (view.daily && view.daily.dayNumber) || 1,
      mod: modifierTitle,
      score: duel.score,
      rank: duel.rank || 'A',
      hp: duel.hp,
    });
    return {
      visible: true,
      locale: loc,
      mode: 'daily',
      title,
      targetText,
      fullText: `${title} ${targetText}`,
      personaName: '',
      modifierTitle,
      archetypeTitle,
      nickname,
    };
  }

  const pObj = PERSONAS.find((p) => p.id === (duel.personaId || 'default')) || PERSONAS[0];
  const personaName = i18nT(loc, `persona_${pObj.id}_name`);
  const personaUnlocked = opts.personaUnlocked !== undefined ? Boolean(opts.personaUnlocked) : true;
  const guestNote = !personaUnlocked && pObj.id !== 'default'
    ? i18nT(loc, 'duelGuestAccess', { name: personaName })
    : (pObj.id !== 'default' ? ` · ${personaName}` : '');
  const targetText = i18nT(loc, 'duelBannerRun', {
    seed: duel.seed,
    guest: guestNote,
    days: formatUnit(loc, 'day', duel.days),
    score: duel.score,
  });

  return {
    visible: true,
    locale: loc,
    mode: 'run',
    title,
    targetText,
    fullText: `${title} ${targetText}`,
    personaName,
    modifierTitle: '',
    archetypeTitle,
    nickname,
  };
}

export function buildDuelShareText(stateOrView, shareUrl = '', locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  const view = resolveViewForHelper(stateOrView, loc) || {};
  const isRun = Boolean(view.run && view.run.active);
  const myScore = Math.round((view.rank && view.rank.score) ?? (view.campaign && view.campaign.score) ?? 0);
  if (isRun) {
    const myDays = Array.isArray(view.run.completedNodes) ? view.run.completedNodes.length : 0;
    return i18nT(loc, 'duelShareRun', {
      seed: view.run.seed,
      days: formatUnit(loc, 'day', myDays),
      score: myScore,
      url: shareUrl || '',
    }).trim();
  }
  const modTitle = (view.daily && view.daily.modifier && view.daily.modifier.title)
    || i18nT(loc, 'daily_share_fallback_mod');
  return i18nT(loc, 'duelShareDaily', {
    n: (view.daily && view.daily.dayNumber) || (opts && opts.dayNumber) || 1,
    mod: modTitle,
    score: myScore,
    rank: (view.rank && view.rank.rank) || 'A',
    hp: Math.round((view.resources && view.resources.repoHealth) ?? 100),
    url: shareUrl || '',
  }).trim();
}

export function buildDuelVerdictData(duel, stateOrView, locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  const view = resolveViewForHelper(stateOrView, loc);
  if (!duel || !view || !isDuelMatchingView(duel, view)) {
    return {
      visible: false,
      validFinish: false,
      locale: loc,
      outcome: null,
      beat: false,
      tieBreaker: null,
      myScore: 0,
      targetScore: 0,
      myDays: 0,
      targetDays: 0,
      myRank: 'C',
      targetRank: 'C',
      myHp: 0,
      targetHp: 0,
      myMoves: 0,
      targetMoves: 0,
      text: '',
      shareMessage: '',
    };
  }

  const DUEL_RANK_WEIGHT = { S: 4, A: 3, B: 2, C: 1 };
  const won = view.status === 'won';
  const isRun = Boolean(view.run && view.run.active);
  const validFinish = won || Boolean(
    isRun && (view.run.victoryLocked || view.run.overtimeStopped || view.run.bossDefeated),
  );
  const myScore = Math.round((view.rank && view.rank.score) ?? (view.campaign && view.campaign.score) ?? 0);
  const myDays = isRun
    ? (Array.isArray(view.run.completedNodes) ? view.run.completedNodes.length : 0)
    : ((view.daily && view.daily.stagesCleared) || 0);
  const myRank = sanitizeDuelRank((view.rank && view.rank.rank) || 'C');
  const myHp = Math.round((view.resources && view.resources.repoHealth) ?? 0);
  const myMoves = Math.max(0, Math.round(Number(
    (stateOrView && typeof stateOrView.turn === 'number' ? stateOrView.turn : undefined)
    ?? (view.daily && view.daily.moves)
    ?? 0,
  ) || 0));

  const targetScore = Number(duel.score) || 0;
  const targetDays = Number(duel.days) || 0;
  const targetRank = sanitizeDuelRank(duel.rank || 'A');
  const targetHp = Math.max(0, Math.min(100, Math.round(Number(duel.hp) || 0)));
  const targetMoves = Math.max(0, Math.round(Number(duel.moves) || 0));

  let outcome = 'behind';
  let tieBreaker = null;
  if (!validFinish) {
    outcome = 'behind';
    tieBreaker = 'validFinish';
  } else if (isRun) {
    // Free Run ladder: validFinish -> days (higher) -> score (higher) -> rank (S>A>B>C) -> hp (higher)
    if (myDays !== targetDays) {
      outcome = myDays > targetDays ? 'beat' : 'behind';
      tieBreaker = 'days';
    } else if (myScore !== targetScore) {
      outcome = myScore > targetScore ? 'beat' : 'behind';
      tieBreaker = 'score';
    } else if ((DUEL_RANK_WEIGHT[myRank] || 0) !== (DUEL_RANK_WEIGHT[targetRank] || 0)) {
      outcome = (DUEL_RANK_WEIGHT[myRank] || 0) > (DUEL_RANK_WEIGHT[targetRank] || 0) ? 'beat' : 'behind';
      tieBreaker = 'rank';
    } else if (myHp !== targetHp) {
      outcome = myHp > targetHp ? 'beat' : 'behind';
      tieBreaker = 'hp';
    } else {
      outcome = 'draw';
      tieBreaker = null;
    }
  } else {
    // Daily Grill ladder: validFinish -> score (higher) -> rank (S>A>B>C) -> hp (higher) -> moves (fewer)
    if (myScore !== targetScore) {
      outcome = myScore > targetScore ? 'beat' : 'behind';
      tieBreaker = 'score';
    } else if ((DUEL_RANK_WEIGHT[myRank] || 0) !== (DUEL_RANK_WEIGHT[targetRank] || 0)) {
      outcome = (DUEL_RANK_WEIGHT[myRank] || 0) > (DUEL_RANK_WEIGHT[targetRank] || 0) ? 'beat' : 'behind';
      tieBreaker = 'rank';
    } else if (myHp !== targetHp) {
      outcome = myHp > targetHp ? 'beat' : 'behind';
      tieBreaker = 'hp';
    } else if (myMoves > 0 && targetMoves > 0 && myMoves !== targetMoves) {
      outcome = myMoves < targetMoves ? 'beat' : 'behind';
      tieBreaker = 'moves';
    } else {
      outcome = 'draw';
      tieBreaker = null;
    }
  }
  const beat = outcome === 'beat';

  const tieReason = tieBreaker === 'rank'
    ? i18nT(loc, 'duelVerdictTieRank', { myRank, targetRank })
    : tieBreaker === 'hp'
      ? i18nT(loc, 'duelVerdictTieHp', { myHp, targetHp })
      : tieBreaker === 'moves'
        ? i18nT(loc, 'duelVerdictTieMoves', { myMoves, targetMoves })
        : '';

  const text = isRun
    ? i18nT(
      loc,
      tieReason
        ? (outcome === 'beat' ? 'duelVerdictRunBeatTie' : 'duelVerdictRunBehindTie')
        : (outcome === 'beat'
          ? 'duelVerdictRunBeat'
          : outcome === 'draw'
            ? 'duelVerdictRunDraw'
            : 'duelVerdictRunBehind'),
      {
        myDays: formatUnit(loc, 'day', myDays),
        my: myScore,
        targetDays: formatUnit(loc, 'day', targetDays),
        target: targetScore,
        reason: tieReason,
      },
    )
    : i18nT(
      loc,
      !validFinish
        ? 'duelVerdictDailyLost'
        : tieReason
          ? (outcome === 'beat' ? 'duelVerdictBeatTie' : 'duelVerdictBehindTie')
          : (outcome === 'beat'
            ? 'duelVerdictBeat'
            : outcome === 'draw'
              ? 'duelVerdictDraw'
              : 'duelVerdictBehind'),
      { my: myScore, target: targetScore, reason: tieReason },
    );

  const shareUrl = opts.url || '';
  const shareMessage = buildDuelShareText(view, shareUrl, loc, { dayNumber: duel.dayNumber });

  return {
    visible: true,
    validFinish,
    locale: loc,
    outcome,
    beat,
    tieBreaker,
    myScore,
    targetScore,
    myDays,
    targetDays,
    myRank,
    targetRank,
    myHp,
    targetHp,
    myMoves,
    targetMoves,
    text,
    shareMessage,
  };
}

// --- Tutorial Wrapper (R19: 1st mistake of each unique type rolled back; repeats penalized) ---

const SHIELD_REASON_KEY_BY_NOTICE = {
  needSetup: 'shield_reason_need_setup',
  setupAlready: 'shield_reason_setup_already',
  misalignment: 'shield_reason_misalignment',
  alreadyGrilled: 'shield_reason_already_grilled',
  specUnneeded: 'shield_reason_spec_unneeded',
  needSpecFirst: 'shield_reason_need_spec_first',
  needTicketsFirst: 'shield_reason_need_tickets_first',
  needSpecAndTickets: 'shield_reason_need_spec_and_tickets',
  needClearBetweenTickets: 'shield_reason_need_clear_between_tickets',
  clearUnneeded: 'shield_reason_clear_unneeded',
  clearTooEarly: 'shield_reason_clear_too_early',
  clearLostThread: 'shield_reason_clear_lost_thread',
  clearLostThreadCompact: 'shield_reason_clear_lost_thread',
  clearWipedGrillMe: 'shield_reason_clear_wiped_grill_me',
  tacticalTornado: 'shield_reason_tactical_tornado',
  useImplementForSingle: 'shield_reason_use_implement_single',
};

function checkoutSpecPrerequisite(S, id, notice) {
  const m = S.mission;
  if (id !== 'to-spec' || !m.tutorial || m.scenarioId !== 'pay-checkout-setup') return null;
  if (notice === 'needSetup') return m.grilled ? 'specPrepTracker' : 'specPrepBoth';
  return notice === 'misalignment' ? 'specPrepRules' : null;
}

function buildTutorialShieldConsequence(noticeType, actionId, stateBefore = null) {
  let reasonKey = SHIELD_REASON_KEY_BY_NOTICE[noticeType] || 'shield_reason_generic';
  if (stateBefore) reasonKey = checkoutSpecPrerequisite(stateBefore, actionId, noticeType) || reasonKey;
  if (noticeType === 'tacticalTornado' && stateBefore && !isReadyForClear(stateBefore)) {
    reasonKey = 'shield_reason_tactical_tornado_day';
  }
  const reasonParams = noticeType === 'needSetup'
    ? { cmd: (SKILLS[actionId] && SKILLS[actionId].shortCmd) || actionId }
    : undefined;
  const hasRepoHealth = Boolean(stateBefore && getModePolicy(stateBefore).hasRepoHealth);
  return msg(hasRepoHealth ? 'notice_tutorial_shield_wrap' : 'notice_tutorial_shield_wrap_v2', {
    reason: msg(reasonKey, reasonParams),
  });
}

function applyWithTeaching(S, act) {
  const rawActId = typeof act === 'string' ? act : (act && act.id);
  if (S.mission.release && rawActId==='begin-demo') {
    demoMove(S,act.target || releaseTargets(S,rawActId)[0].target);
    Object.assign(S,{ok:true,rolledBack:false,lastNotice:'meeting',lastAction:rawActId,
      lastStamp:msg('act_begin-demo_ru'),lastConsequence:msg('relSaved'),lastBark:null,lastCascade:[]});
    const release=S.mission.release;
    if (release.decision?.outcome) {
      advanceStage(S,false);
      S.lastStamp=msg(release.decision.outcome==='stopped'?'demoStampHold':
        release.launched==='expand'?'demoStampExpand':'demoStampPilot');
    } else if (!release.candidate) syncHandSlots(S);
    return;
  }
  if (isSingleTicketFanoutBlockedV2(S, rawActId)) return;
  const m = S.mission;
  const inRetro = Boolean(m && m.retroWindow);
  const inMapOrOvertime = Boolean(S.run && S.run.active && S.run.phase !== 'stage');
  const levelNum = m ? m.num : 1;
  const stageTitleDesc = m
    ? (m.titleKey
      ? msg(m.titleKey, m.titleParams)
      : (m.scenarioId && SCENARIO_BY_ID.has(m.scenarioId)
        ? msg(`sc_${m.scenarioId}_title`)
        : (m.title || '')))
    : '';
  const beforeHours = Number(S.hoursLeft || 0);
  if (S.project && rawActId==='subagent' && !act.target) {
    act = {...act,target:assignmentOptions(S)[0]?.target};
  }
  const forecast = getModePolicy(S).projectHistory ? campaignForecast(S, rawActId, act.target) : null;
  const legal = legalActionIds(S);
  const rec = recommendAction(S, legal);
  const shieldedNotices = Array.isArray(m && m.tutorialShieldedNotices)
    ? m.tutorialShieldedNotices
    : [];
  const canShield = Boolean(m && m.tutorial && act.id !== 'wait');
  const usedDirectHint = Boolean(S.directHintActiveThisTurn);
  S.directHintActiveThisTurn = false;
  const before = canShield ? clone(S) : null;
  S.rolledBack = false;
  if (!S.synergyState) S.synergyState = { usesThisStage: {}, triggeredThisStep: [] };
  S.synergyState.triggeredThisStep = [];

  const previousRequest=m.release?.pending;
  const previousReview=m.pendingReviewChoice;
  const previousSaving = S.trail?.lastSaving;
  applyAction(S, act);
  const saving = S.trail?.lastSaving;
  if (saving && saving !== previousSaving && saving.origin && !['double_review', 'smart_compact'].includes(saving.chipId)) {
    S.lastConsequence = msg('savingDetail', { ...saving, result: S.lastConsequence || '' });
  }

  if (S.project && saving && saving !== previousSaving && saving.origin === 3
      && S.project.materials.some(x=>x.action==='retro' && x.choice===saving.chipId)) {
    S.lastConsequence = msg(saving.chipId === 'double_review' ? 'retroReviewSaved' : 'retroCiSaved',saving);
  }

  const noticeType = S.lastNotice || act.id || 'unknown';
  const alreadyShielded = shieldedNotices.includes(noticeType);
  if (before && !S.ok && !alreadyShielded) {
    const nextShielded = shieldedNotices.concat(noticeType);
    const keep = {
      lastAction: S.lastAction,
      ok: S.ok,
      lastNotice: S.lastNotice,
      lastStamp: msg('stamp_tutorial_shield'),
      lastConsequence: buildTutorialShieldConsequence(noticeType, act.id, before),
      lastBark: barkDesc('matt', 'explain', 'bark_tutorial_shield'),
      lastCascade: S.lastCascade,
      events: S.events,
    };
    for (const key of Object.keys(S)) delete S[key];
    Object.assign(S, before, keep, { lastCause: '', rolledBack: true, repeatMiss: false });
    S.mission.tutorialShieldedNotices = nextShielded;
    S.mission.tutorialShieldUsed = true;
    syncMirrors(S, { trackSmartExceed: false, trackContextStats: false });
  } else {
    S.rolledBack = false;
    S.repeatMiss = Boolean(before && !S.ok && alreadyShielded);
  }
  if (m === S.mission && isAnalytics(S) && act.id !== 'questionnaire') {
    deliverAnswer(S,beforeHours-S.hoursLeft);
  }
  if (m===S.mission && m.release) receiveReleaseAnswers(S,previousRequest,beforeHours-S.hoursLeft);
  if (m.release && S.ok) recordRelease(S,act);
  if (forecast && S.project && !m.billing && !recordAudit(S,m,act.id)) recordProjectMove(S, m, act.id, act.target, previousReview);
  if (isReceipt(S) && S.ok && m.receipt && ['grill','grill-me','to-spec'].includes(act.id)) S.lastConsequence = msg(m.receipt.key);
  if (status(S) === 'playing') {
    syncHandSlots(S);
  }

  if (
    inMapOrOvertime
    || inRetro
    || isRetroTakeAction(act.id)
    || act.id === 'retro_skip'
    || (S.boss && S.boss.active)
    || act.id === 'wait'
    || act.id.startsWith('choose_node_')
    || act.id === 'finish_run'
    || act.id === 'enter_overtime'
  ) {
    return;
  }
  if (!Array.isArray(S.levelLog)) S.levelLog = [];
  if (!Array.isArray(S.runLog)) S.runLog = [];
  if (!Array.isArray(S.moveHistory)) S.moveHistory = [];

  const moveColor = (!S.ok || (S.zone && S.zone.id === 'dumb'))
    ? 'red'
    : (S.zone && S.zone.id === 'risk' ? 'yellow' : 'green');
  S.moveHistory.push(moveColor);
  if (S.moveHistory.length > 80) S.moveHistory.shift();

  if (inRetro && S.mission.num !== levelNum) return;
  const hoursLost = (!S.ok && !S.rolledBack)
    ? Math.max(0, beforeHours - Number(S.hoursLeft || 0))
    : 0;
  if (hoursLost > 0 && S.mission && S.mission.num === levelNum) {
    S.mission.stageHoursLostOnMistakes = (Number(S.mission.stageHoursLostOnMistakes) || 0) + hoursLost;
  }
  // Don't pair a strategic suggestion with a different unmet prerequisite.
  // The consequence already explains how to unblock the action.
  const immediate = {
    needWayfinder: 'wayfinder', needHandoffFirst: 'handoff', needHandoffBack: 'handoff',
    needHandoffExternal: 'handoff', needTriage: 'triage', needDiagnose: 'diagnose',
    needSetup: 'setup', needResearch: 'research', needQuestionnaire: 'questionnaire',
    needSpecFirst: 'to-spec', needTicketsFirst: 'to-tickets', needClearBetweenTickets: 'clear',
    needWizard: 'wizard', wayfinderNeedClear: 'clear', needWaitWhat: 'wait-what',
  }[noticeType];
  const consistent = !immediate || immediate === rec || (immediate === 'wayfinder' && rec?.startsWith('wayfinder_pick_'));
  const logEntry = {
    action: act.id,
    ...(act.target && {target:act.target}),
    ...(forecast ? {
      forecast,
      spentHours: S.rolledBack ? 0 : m === S.mission ? beforeHours - S.hoursLeft : forecast.hours,
    } : {}),
    ok: Boolean(S.ok),
    notice: S.lastNotice,
    rec: S.ok || !consistent || rec === act.id ? '' : (rec || ''),
    rolledBack: Boolean(S.rolledBack),
    usedDirectHint,
    stageNum: levelNum,
    stageTitle: stageTitleDesc ? clone(stageTitleDesc) : '',
    hoursLost,
    consequence: S.lastConsequence ? clone(S.lastConsequence) : '',
  };
  if (S.mission && S.mission.num !== levelNum) {
    if (S.lastStageDebrief && S.lastStageDebrief.stageNum === levelNum) {
      S.lastStageDebrief.entries.push(logEntry);
      if (!logEntry.ok) S.lastStageDebrief.hadEvents = true;
    }
    S.runLog.push(logEntry);
    if (S.runLog.length > 300) S.runLog.shift();
    return;
  }
  S.levelLog.push(logEntry);
  if (S.levelLog.length > 40) S.levelLog.shift();
  S.runLog.push(logEntry);
  if (S.runLog.length > 300) S.runLog.shift();
}

// --- Main Action Execution ---

function isFinalStage(S) {
  if (!S || !S.mission) return false;
  if (S.run && S.run.active) return S.run.day === 5;
  if (S.daily && S.daily.active) return S.stagesCleared >= S.totalStages - 1;
  return (S.stagesCleared + 1 >= S.totalStages) || S.mission.num >= STAGE_SLOTS.length;
}

function applyRetroAction(S, act) {
  const id = act.id;
  const m = S.mission;
  const campaignRetro = isCampaignRetroMode(S);

  if (id === 'retro_skip' && campaignRetro) {
    recordOutcome(S, id, true, 'retroSkippedClean', msg('stamp_retro_skip'), {
      consequence: msg('notice_retro_skip'),
      speaker: 'bot',
      emotion: 'smart',
      bark: msg('bark_retro_skip'),
    });
    advanceStage(S, false);
    return;
  }

  if (id === 'retro-salvage-hours') {
    if (campaignRetro) return;
    S.nextStageBonusHours = (S.nextStageBonusHours || 0) + 1;
    recordOutcome(S, id, true, 'retroSalvaged', msg('stamp_retro_salvage_hours'), {
      consequence: msg('notice_retro_salvage_hours'),
      speaker: 'bot',
      emotion: 'smart',
      bark: msg('bark_retro_salvage_hours'),
    });
    advanceStage(S, true);
    return;
  }

  if (id === 'retro-salvage-heal') {
    if (campaignRetro) return;
    const healPct = getRetroSalvageHealPct(S);
    applyHeal(S, 15);
    recordOutcome(S, id, true, 'retroSalvaged', msg('stamp_retro_salvage_heal', { pct: healPct }), {
      consequence: msg('notice_retro_salvage_heal', { pct: healPct }),
      speaker: 'matt',
      emotion: 'approve',
      bark: msg('bark_retro_salvage_heal', { pct: healPct }),
    });
    advanceStage(S, true);
    return;
  }

  const installRetroChip = (chipObj) => {
    if (!chipObj) return null;
    if (S.shelf.retroChips.includes(chipObj.id)) {
      // Tuesday can extend a guardrail earned on Monday without stacking its bonus.
      if (S.project && m.num === 3) S.shelf.retroChipMeta[chipObj.id] = {stageNum:3,isRunDay:false};
      return null;
    }
    if (!Array.isArray(S.shelf.collectedRetroChips)) {
      S.shelf.collectedRetroChips = (S.shelf.retroChips || []).slice();
    }
    if (!S.shelf.collectedRetroChips.includes(chipObj.id)) {
      S.shelf.collectedRetroChips.push(chipObj.id);
    }
    if (!S.shelf.retroChipMeta || typeof S.shelf.retroChipMeta !== 'object') {
      S.shelf.retroChipMeta = {};
    }
    const originStage = (S.run && S.run.active)
      ? (S.run.day || S.stage + 1)
      : ((S.mission && S.mission.num) || S.stage + 1);
    S.shelf.retroChipMeta[chipObj.id] = {
      stageNum: originStage,
      isRunDay: Boolean(S.run && S.run.active),
    };
    const maxSlots = getMaxRetroSlots(S);
    if (campaignRetro || S.shelf.retroChips.length < maxSlots) {
      S.shelf.retroChips.push(chipObj.id);
      return null;
    }
    const explicitSlot = Number.isInteger(act.replaceSlot) ? act.replaceSlot : 0;
    const slotIdx = clamp(explicitSlot, 0, S.shelf.retroChips.length - 1);
    const replacedId = S.shelf.retroChips[slotIdx];
    S.shelf.retroChips[slotIdx] = chipObj.id;
    return RETRO_UPGRADES.find((u) => u.id === replacedId) || null;
  };

  if ((id === 'retro-a' || id === 'retro-b' || id === 'retro-c') && !m.retroCleared) {
    const choiceIdx = id === 'retro-c' ? 2 : (id === 'retro-b' ? 1 : 0);
    const choices = m.retroChoices && m.retroChoices.length ? m.retroChoices : pickRetroChoices(S);
    const chosenId = choices[choiceIdx] || choices[0];
    const chipObj = RETRO_UPGRADES.find((u) => u.id === chosenId);
    const replaced = installRetroChip(chipObj);
    const isCampaignChip = Boolean(campaignRetro && chipObj && CAMPAIGN_RETRO_FILE_BY_ID[chipObj.id]);
    const stageNum = Number((m && m.num) || (S.stage + 1) || 1);
    const stamp = chipObj
      ? (isCampaignChip
        ? msg('stamp_retro_campaign', { file: { raw: CAMPAIGN_RETRO_FILE_BY_ID[chipObj.id] } })
        : msg('stamp_retro_synergy', { name: { chipId: chipObj.id, upper: true } }))
      : msg('stamp_retro_default');
    let conseqDesc = msg('notice_retro_default');
    if (chipObj) {
      if (isCampaignChip) {
        conseqDesc = msg('notice_retro_campaign_installed', {
          file: { raw: CAMPAIGN_RETRO_FILE_BY_ID[chipObj.id] },
          effect: { key: S.project && chipObj.id==='spec_fanout' && stageNum>=9 ? 'contractGuard' : getCampaignGuardrailToastKey(chipObj.id, stageNum) },
        });
      } else {
        const candDesc = replaced
          ? msg('notice_retro_replaced', {
            name: { chipId: chipObj.id },
            replaced: { chipId: replaced.id },
            effect: { key: `synergy_${chipObj.id}_effect` },
          })
          : msg('notice_retro_installed', {
            name: { chipId: chipObj.id },
            effect: { key: `synergy_${chipObj.id}_effect` },
          });
        conseqDesc = {
          ...candDesc,
          maxLen: { ru: 120, en: 125 },
          shortFallback: msg('notice_retro_installed_short', { name: { chipId: chipObj.id } }),
        };
      }
    }
    recordOutcome(S, id, true, 'retroUpgraded', stamp, {
      consequence: conseqDesc,
      speaker: chipObj ? chipObj.bark.speaker : 'matt',
      emotion: chipObj ? chipObj.bark.emotion : 'approve',
      bark: chipObj
        ? msg(isCampaignChip ? `campaign_guardrail_${chipObj.id}_bark` : `synergy_${chipObj.id}_bark`)
        : msg('bark_retro_default'),
      chip: chipObj ? chipObj.id : 'mastery',
    });
    advanceStage(S, true);
    return;
  }

  if (id === 'retro-log' && m.retroCleared) {
    const choices = m.retroChoices && m.retroChoices.length ? m.retroChoices : pickRetroChoices(S);
    const pickIdx = Math.floor(deterministicFloat(S.seed, S.stage, S.turn, 77) * Math.max(1, choices.length));
    const chosenId = choices[pickIdx] || choices[0];
    if (S.project && m.num===3) m.logGuardrail=chosenId;
    const chipObj = RETRO_UPGRADES.find((u) => u.id === chosenId);
    const replaced = installRetroChip(chipObj);
    const isCampaignChip = Boolean(campaignRetro && chipObj && CAMPAIGN_RETRO_FILE_BY_ID[chipObj.id]);
    const stageNum = Number((m && m.num) || (S.stage + 1) || 1);
    const stamp = chipObj
      ? (isCampaignChip
        ? msg('stamp_retro_log_campaign', { file: { raw: CAMPAIGN_RETRO_FILE_BY_ID[chipObj.id] } })
        : msg('stamp_retro_log_synergy', { name: { chipId: chipObj.id, upper: true } }))
      : msg('stamp_retro_log_default');
    recordOutcome(S, id, true, 'retroFromLog', stamp, {
      consequence: chipObj
        ? (isCampaignChip
          ? msg('notice_retro_log_campaign_installed', {
            file: { raw: CAMPAIGN_RETRO_FILE_BY_ID[chipObj.id] },
            effect: { key: S.project && chipObj.id==='spec_fanout' && stageNum>=9 ? 'contractGuard' : getCampaignGuardrailToastKey(chipObj.id, stageNum) },
          })
          : (replaced
            ? msg('notice_retro_log_replaced', { name: { chipId: chipObj.id }, replaced: { chipId: replaced.id } })
            : msg('notice_retro_log_installed', { name: { chipId: chipObj.id } })))
        : msg('notice_retro_log_default'),
      speaker: 'matt',
      emotion: 'calm',
      bark: msg('bark_retro_log'),
      chip: chipObj ? chipObj.id : 'mastery',
    });
    advanceStage(S, true);
    return;
  }

  if (id === 'clear') {
    const choices = m.retroChoices && m.retroChoices.length ? m.retroChoices : pickRetroChoices(S);
    if (!m.retroCleared && choices.length > 0) {
      S.stack = [];
      m.retroCleared = true;
      recordOutcome(S, id, true, 'retroClearToLog', msg('stamp_retro_clear_to_log'), {
        consequence: msg('notice_retro_clear_to_log'),
        speaker: 'matt',
        emotion: 'explain',
        bark: msg('bark_retro_clear_to_log'),
      });
      return;
    }
    recordOutcome(S, id, true, 'retroSkippedClean', msg('stamp_retro_skip'), {
      consequence: msg('notice_retro_skip'),
      speaker: 'bot',
      emotion: 'smart',
      bark: msg('bark_retro_skip'),
    });
    advanceStage(S, false);
    return;
  }
}

function applyAction(S, act) {
  syncMirrors(S, { trackSmartExceed: false });
  const id = act.id;
  S.activeStrip = null;

  // --- Secret Fighting-Game Boss Mode (Round 08) ---
  if (S.boss && S.boss.active) {
    applyBossAction(S, id);
    syncMirrors(S);
    return;
  }

  // --- Free Run Map Choice (`choose_node_0` / `choose_node_1`) ---
  if (S.run && S.run.active && S.run.phase === 'map') {
    const idx = id === 'choose_node_1' ? 1 : 0;
    const node = (S.run.currentChoices || [])[idx] || (S.run.currentChoices || [])[0];
    if (!node) return;

    S.run.usedScenarioIds.push(node.scenarioId);
    const dayEntry = S.run.mapDays.find((d) => d.day === S.run.day);
    if (dayEntry) dayEntry.chosenNodeId = node.nodeId;
    S.run.currentChoices = [];
    S.run.phase = 'stage';

    const carry = (S.run.bonusHoursCarry || 0) + (S.nextStageBonusHours || 0);
    S.run.bonusHoursCarry = 0;
    S.nextStageBonusHours = 0;

    const mission = buildRunNodeMission(node, S.seed, TIER_CONFIG[S.tier] || TIER_CONFIG[2], {
      bonusHoursCarry: carry,
      overtimeDay: S.run.overtimeDay,
      personaHoursDelta: (S.persona && S.persona.hoursDelta) || 0,
    });
    enterMissionStage(S, mission, false);
    const nodeDayDesc = getRunDayDescriptor(node.day, S.run.overtimeDay, { isBoss: node.type === 'friday_boss' });
    recordOutcome(S, id, true, 'runNodeChosen', msg('stamp_run_node_day', { day: { ...nodeDayDesc, upper: true } }), {
      consequence: mission.intro.textKey ? msg(mission.intro.textKey, mission.intro.textParams) : mission.intro.text,
      speaker: mission.intro.speaker,
      emotion: mission.intro.emotion,
      bark: mission.intro.barkKey ? msg(mission.intro.barkKey, mission.intro.barkParams) : mission.intro.bark,
    });
    return;
  }

  // --- Free Run Overtime Decision (`finish_run` / `enter_overtime`) ---
  if (S.run && S.run.active && S.run.phase === 'overtime_choice') {
    if (id === 'finish_run') {
      S.run.phase = 'finished';
      S.epilogue = computeEpilogueArchetype(S);
      S.run.record = {
        seed: S.seed,
        daysCleared: S.run.completedNodes.length,
        overtimeDays: S.run.overtimeDay,
        repoHealth: S.repoHealth,
        synergies: S.shelf.retroChips.slice(),
        archetype: S.epilogue.id,
        score: computeRank(S).score,
      };
      recordOutcome(S, id, true, 'runFinished', msg('stamp_run_finished'), {
        consequence: msg('notice_run_finished', { days: { unit: 'day', n: S.run.record.daysCleared }, hp: S.repoHealth }),
        speaker: S.epilogue.speaker,
        emotion: S.epilogue.emotion,
        bark: S.epilogue.barkKey ? msg(S.epilogue.barkKey) : S.epilogue.bark,
      });
      return;
    }

    if (id === 'enter_overtime') {
      S.run.overtimeDay += 1;
      S.run.day += 1;
      S.run.isOvertime = true;
      S.stage += 1;
      S.totalStages = S.run.day;
      const allChipsOwned = getCollectedRetroChipSet(S).size >= RETRO_UPGRADES.length;
      const debtLockedPool = !allChipsOwned && pickRetroChoices(S).length === 0;
      const fork = buildRunDayFork(S.seed, S.run.day, S.run.usedScenarioIds, S.run.overtimeDay, { allChipsOwned, debtLockedPool }).map(stripRunNodeForState);
      S.run.currentChoices = fork;
      S.run.mapDays.push({
        day: S.run.day,
        overtimeDay: S.run.overtimeDay,
        choices: fork,
        chosenNodeId: null,
        completed: false,
      });
      resetStageShelf(S);
      S.stack = [];
      S.hoursLeft = 0;
      S.hoursLimit = 0;
      S.mission = makeRunMapMission(S.run.day, S.run.overtimeDay);
      S.run.phase = 'map';
      recordOutcome(S, id, true, 'overtimeEntered', msg('stamp_overtime_entered', { n: S.run.day }), {
        consequence: S.mission.intro.textKey ? msg(S.mission.intro.textKey, S.mission.intro.textParams) : S.mission.intro.text,
        speaker: 'denis',
        emotion: 'rush',
        bark: msg('bark_overtime_entered'),
      });
      return;
    }
    return;
  }

  const m = S.mission;
  let cost = tokenCost(S, id);
  const hCost = hourCost(S, id);

  // --- Mid-Stage Two-Vector /code-review Tactical Choice (`review_fix` / `review_push`) ---
  if (m.pendingReviewChoice) {
    const choice = m.pendingReviewChoice;

    if (m.release && ['limit-demo','record-blocker'].includes(id)) {
      limitRelease(S,id);
      recordOutcome(S,id,true,'releaseBlocked',msg('relFailed'),{
        consequence:msg('relBlock_integration'),speaker:'bot',emotion:'smart',bark:msg('relFailed'),
      });
      return;
    }
    if (id === 'review_fix') {
      const fixHours = choice.fixHours ?? 1;
      if (S.hoursLeft < fixHours) return;
      if (choice.doubleReviewDiscounted) consumeSynergyUse(S, 'double_review');
      m.pendingReviewChoice = null;
      m.activeMidEvent = null;
      if (choice.setsReviewBouncedOnce !== false) {
        m.reviewBouncedOnce = true;
      } else {
        // Glossary-only bounce in ship_week_v2 keeps independent /code-review armed and preserves turn parity for Ticket 2 RNG
        m.glossaryFixTurnShift = (m.glossaryFixTurnShift || 0) + 1;
      }
      S.hoursLeft -= fixHours;
      finishPendingBuild(S, choice.sourceAction, choice.sourceMeta, {
        reviewClean: true,
        fixedReview: true,
        overrideStamp: msg('stamp_review_fixed'),
        overrideConsequence: S.project && m.scenarioId==='pay-checkout-setup' && choice.sourceMeta.multiTicketTicketOnly
          ? msg(checkoutRetest(choice)) : null,
      });
      checkLossCause(S);
      return;
    }

    if (id === 'review_push') {
      if (!getModePolicy(S).allowReviewPush) return;
      m.pendingReviewChoice = null;
      m.activeMidEvent = null;
      m.reviewBouncedOnce = true;
      S.trail.reviewPushes = (S.trail.reviewPushes || 0) + 1;
      const { dmg, shielded } = resolveBuildFailureDamage(S, choice.pushDamage, 'review_push', { useRaw: true });
      applyRepoDamage(S, dmg);
      if (getModePolicy(S).hasRepoHealth && S.repoHealth <= 0) {
        recordOutcome(S, id, false, 'reviewPushFatal', msg('stamp_review_push_fatal'), {
          consequence: msg('notice_review_push_fatal'),
          speaker: 'matt',
          emotion: 'skeptic',
          bark: msg('bark_review_push_fatal'),
        });
        checkLossCause(S, 'repoHealth');
        return;
      }
      finishPendingBuild(S, choice.sourceAction, choice.sourceMeta, {
        reviewClean: false,
        overrideStamp: shielded ? msg('stamp_tdd_seams_saved') : msg('stamp_review_pushed', { dmg }),
        overrideConsequence: shielded
          ? guardrailInterceptMsg(S, 'tdd_seams', 'notice_guardrail_intercept_build', null)
          : null,
      });
      checkLossCause(S);
      return;
    }
    return;
  }

  // --- Interactive GLOSSARY.md wording choice (`glossary_precise` / `glossary_vague`) ---
  if (m.pendingGlossaryChoice) {
    if (id === 'glossary_precise' || id === 'glossary_vague') {
      const precise = id === 'glossary_precise';
      if (isCart(S) && m.pendingGlossaryChoice.id === 'coupon-clarification') {
        m.pendingGlossaryChoice = null;
        const key = writeCouponSpec(S,precise ? 'evidence' : 'rule');
        recordOutcome(S,id,true,'specDone',msg('stamp_spec_done'),{consequence:msg(key),speaker:'lena',emotion:'happy',bark:msg('couponLenaRule')});
        checkLossCause(S);
        return;
      }
      if (isCart(S)) couponRule(S,precise);
      S.shelf.glossaryWording = precise ? 'precise' : 'vague';
      m.glossaryWordingAwaitingClear = !isCart(S);
      m.glossaryWordingReadyForProof = isCart(S);
      m.glossaryProofResult = null;
      m.pendingGlossaryChoice = null;
      recordOutcome(S, id, true, 'glossaryWordingChosen', msg(precise ? 'stamp_glossary_precise' : 'stamp_glossary_vague'), {
        consequence: msg(precise ? 'notice_glossary_precise_saved' : 'notice_glossary_vague_saved'),
        speaker: 'matt',
        emotion: precise ? 'approve' : 'calm',
        bark: msg(precise ? 'bark_glossary_precise' : 'bark_glossary_vague'),
      });
      checkLossCause(S);
    }
    return;
  }

  // --- Interactive /wayfinder frontier branch choice (`wayfinder_pick_<branchId>`) ---
  if (m.pendingWayfinderChoice) {
    const choice = m.pendingWayfinderChoice;
    const opts = Array.isArray(choice.options) ? choice.options : [];
    const chosenOpt = opts.find((o) => o && o.id === id);
    if (chosenOpt && S.shelf && S.shelf.wayfinderMap && Array.isArray(S.shelf.wayfinderMap.tickets)) {
      const wf = S.shelf.wayfinderMap;
      const branch = wf.tickets.find((t) => t && t.id === chosenOpt.branchId && !t.resolved);
      if (branch) {
        m.pendingWayfinderChoice = null;
        resolveWayfinderBranch(S, wf, branch, choice.pendingCost || 0, id);
        checkLossCause(S);
      }
    }
    return;
  }

  // Clear previous mid-event banner on next move
  m.activeMidEvent = null;

  // --- Round 11 (Q2-A / Q10-A): Denis's Temptation Hack Card (separate pocket, never shifts 4 hand slots!) ---
  if (id === 'denis_hack') {
    if (!getModePolicy(S).hasDenisShortcuts) return;
    const hack = getAvailableDenisHack(S);
    if (!hack) return;
    if (hCost > S.hoursLeft) return;
    if (cost > 0 && S.contextK + cost > ZONE_THRESHOLDS.RISK_MAX) {
      S.hoursLeft = Math.max(0, S.hoursLeft - hCost);
      triggerTacticalTornado(S, id, cost);
      return;
    }
    S.hoursLeft = Math.max(0, S.hoursLeft - hCost);
    m.denisHackUsedThisStage = true;
    const onFinalStage = isFinalStage(S);
    S.shelf.denisBombs = S.shelf.denisBombs || [];
    const alreadyHadBomb = S.shelf.denisBombs.includes(hack.id);
    if (!alreadyHadBomb) S.shelf.denisBombs.push(hack.id);
    S.trail.denisHacksUsed = (S.trail.denisHacksUsed || 0) + 1;

    // Immediate Repo Health cost (-10% HP; -16% on bugOnly hack_ts_ignore)
    const hackHpLoss = (hack.id === 'hack_ts_ignore' && m.bugOnly) ? 16 : 10;
    const hackStampKey = hack.id === 'hack_ts_ignore'
      ? 'stamp_hack_ts_ignore'
      : (hack.id === 'hack_copypaste' ? 'stamp_hack_copypaste' : 'stamp_hack_make_pretty');
    const hackBaseNoticeKey = hack.id === 'hack_ts_ignore'
      ? (m.bugOnly ? 'notice_hack_ts_ignore_bug' : 'notice_hack_ts_ignore')
      : (hack.id === 'hack_copypaste' ? 'notice_hack_copypaste' : 'notice_hack_make_pretty');
    applyRepoDamage(S, hackHpLoss);
    if (getModePolicy(S).hasRepoHealth && S.repoHealth <= 0) {
      recordOutcome(S, id, false, 'denisHackFatal', msg(hackStampKey), {
        consequence: msg(hackBaseNoticeKey),
        speaker: 'denis',
        emotion: 'cocky',
      });
      checkLossCause(S, 'repoHealth');
      return;
    }

    if (hack.id === 'hack_ts_ignore') {
      if (onFinalStage) {
        // Adding hack_ts_ignore to denisBombs already contributes +15% in getUnderlyingReviewRisk;
        // add +10% (or +25% if the bomb was already present from an earlier stage) so this final hack adds exactly +25%.
        m.finalStageDenisHackRisk = (m.finalStageDenisHackRisk || 0) + (alreadyHadBomb ? 25 : 10);
      }
      if (m.bugActive && !m.bugFixed) {
        m.bugFixed = true;
        m.redLoopBuilt = true;
      } else {
        const idxNoise = S.stack.findIndex((b) => b.noise && !b.jargon);
        if (idxNoise >= 0) S.stack.splice(idxNoise, 1);
      }
      recordOutcome(S, id, true, 'denisHackApplied', msg('stamp_hack_ts_ignore'), {
        consequence: msg(onFinalStage ? (m.bugOnly ? 'notice_hack_ts_ignore_bug' : 'notice_hack_final_stage') : hackBaseNoticeKey),
        speaker: 'denis',
        emotion: 'cocky',
        bark: msg(`denisHack_${hack.id}_bark`),
      });
      if (m.bugOnly && m.bugFixed && (!m.humanWall || m.wizardDone)) {
        completeMissionRelease(S, 'diagnose', { bugOnlyFinish: true, baseScore: 30, diffBonus: 4, reviewClean: false, denisHackFinish: true });
      }
      checkLossCause(S);
      return;
    }

    if (hack.id === 'hack_copypaste') {
      let copypasteAddedNoise = false;
      if (onFinalStage) {
        if (S.contextK + 18 <= 138) {
          pushStackBlock(S, { kind: 'logs', msgKey: 'stack_denis_bomb_copy', tokensK: 18, noise: true });
          copypasteAddedNoise = true;
        } else {
          m.finalStageDenisHackRisk = (m.finalStageDenisHackRisk || 0) + 25;
        }
      }
      if (m.externalUnknown && !m.researched) {
        m.researched = true;
        if (!m.offRepo) S.shelf.researchDoc = true;
      } else if (m.stakeholderBlocked && !m.questionnaireDone) {
        m.questionnaireDone = true;
        if (!m.offRepo) S.shelf.questionnaireDoc = true;
      } else if (m.humanWall && !m.wizardDone) {
        m.wizardDone = true;
        S.shelf.wizardScript = true;
      }
      const copyNoticeKey = onFinalStage
        ? (copypasteAddedNoise ? 'notice_hack_final_stage_copypaste' : 'notice_hack_final_stage')
        : 'notice_hack_copypaste';
      if (m.bugOnly && m.bugFixed && (!m.humanWall || m.wizardDone)) {
        recordOutcome(S, id, true, 'denisHackApplied', msg('stamp_hack_copypaste'), {
          consequence: msg(copyNoticeKey),
          speaker: 'denis',
          emotion: 'cocky',
          bark: msg(`denisHack_${hack.id}_bark`),
        });
        completeMissionRelease(S, 'wizard', { bugOnlyFinish: true, baseScore: 30, diffBonus: 4, reviewClean: false, denisHackFinish: true });
      } else if (!maybeCompleteOffRepo(S, id, { baseScore: 30, diffBonus: 4, reviewClean: false, denisHackFinish: true })) {
        recordOutcome(S, id, true, 'denisHackApplied', msg('stamp_hack_copypaste'), {
          consequence: msg(copyNoticeKey),
          speaker: 'denis',
          emotion: 'cocky',
          bark: msg(`denisHack_${hack.id}_bark`),
        });
      }
      checkLossCause(S);
      return;
    }

    if (hack.id === 'hack_make_pretty') {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_hack_make_pretty', tokensK: cost, noise: true });
      m.noisySpec = true;
      let prettyArmedJargon = false;
      if (onFinalStage) {
        const jargonAlreadyFired = Array.isArray(m.midEventsFired) && m.midEventsFired.includes('jargon_burst');
        if ((!m.jargonFog || m.jargonCleared) && !jargonAlreadyFired) {
          m.finalStagePrettyJargon = true;
          prettyArmedJargon = true;
        } else {
          m.finalStageDenisHackRisk = (m.finalStageDenisHackRisk || 0) + 25;
        }
      }
      if (!m.grilled) {
        m.grilled = true;
        m.grillSource = 'stack';
      }
      if (m.multiTicket && !m.specDone) {
        m.specDone = true;
        S.shelf.spec = true;
      }
      const prettyNoticeKey = onFinalStage
        ? (prettyArmedJargon ? 'notice_hack_final_stage_make_pretty' : 'notice_hack_final_stage')
        : 'notice_hack_make_pretty';
      if (!maybeCompleteOffRepo(S, id, { baseScore: 30, diffBonus: 4, reviewClean: false, denisHackFinish: true })) {
        recordOutcome(S, id, true, 'denisHackApplied', msg('stamp_hack_make_pretty'), {
          consequence: msg(prettyNoticeKey),
          speaker: 'denis',
          emotion: 'cocky',
          bark: msg(`denisHack_${hack.id}_bark`),
        });
        if (m.overtimeGuaranteedEvent && (!Array.isArray(m.midEventsFired) || m.midEventsFired.length === 0)) {
          maybeTriggerMidStageEvent(S, 'grill');
        }
      }
      checkLossCause(S);
      return;
    }
    return;
  }

  // --- Retro Window (0 hours, 4-slot Shelf limit with Replace OR Salvage!) ---
  if (m.retroWindow) {
    applyRetroAction(S, act);
    return;
  }

  // Enforce hour affordability for stage actions (F3); 0-hour synergies remain free
  if (hCost > S.hoursLeft) return;

  // Consume synergy uses for 0-hour boundary / wizard effects
  // Consume synergy uses & track freeActionsUsed (OT3+ freeActionsCap) and all 5 Risky Guardrails
  const baseHoursMeta = (SKILLS[id] && SKILLS[id].hours) ?? 1;
  if (id === 'clear' && hasChip(S, 'quick_clear') && getSynergyUsesLeft(S, 'quick_clear') > 0 && (hCost === 0 || (hasChip(S, 'iron_lint') && !needsWayfinderClear(S) && hCost === 1))) {
    consumeSynergyUse(S, 'quick_clear');
  }
  if (id === 'clear' && hasChip(S, 'iron_lint') && !needsWayfinderClear(S)) {
    markSynergyTriggered(S, 'iron_lint');
  }
  if (id === 'subagent' && hasChip(S, 'subagent_pool') && getSynergyUsesLeft(S, 'subagent_pool') > 0 && (hCost === 0 || !canUseFreeAction(S))) {
    consumeSynergyUse(S, 'subagent_pool');
  }
  if ((id === 'subagent' || id === 'research') && hCost === 0 && hasChip(S, 'async_senior')) {
    markSynergyTriggered(S, 'async_senior');
  }
  if (id === 'wizard' && hCost === 0 && hasChip(S, 'auto_wizard')) {
    consumeSynergyUse(S, 'auto_wizard');
  }
  if (id === 'arch' && hCost === 0 && hasChip(S, 'deep_modules')) {
    consumeSynergyUse(S, 'deep_modules');
  }
  if (!isCampaignRetroMode(S) && id === 'compact' && hCost === 0 && hasChip(S, 'smart_compact')) {
    consumeSynergyUse(S, 'smart_compact');
  }
  if (!isCampaignRetroMode(S) && id === 'implement' && hasChip(S, 'tdd_seams')) {
    markSynergyTriggered(S, 'tdd_seams');
  }
  if (id === 'implement-spec' && hasChip(S, 'monorepo_steroids')) {
    markSynergyTriggered(S, 'monorepo_steroids');
  }
  if (hasChip(S, 'yolo_deploy') && S.contextK > getEffectiveSmartMax(S) && SKILLS[id] && SKILLS[id].baseTokens > 0 && id !== 'wait-what' && id !== 'subagent') {
    markSynergyTriggered(S, 'yolo_deploy');
  }
  if (hCost === 0 && baseHoursMeta > 0 && id !== 'wait') {
    m.freeActionsUsed = (m.freeActionsUsed || 0) + 1;
  }

  // Spend stage hours
  S.hoursLeft -= hCost;

  if (isAnalytics(S) && id === 'await-reply') {
    recordOutcome(S,id,true,'reply',msg('surveyIrina'),{
      consequence:msg('surveyDelivered'),speaker:'bot',emotion:'focus',bark:msg('surveyReceived'),
    });
    checkLossCause(S);
    return;
  }
  if (isPitch(S) && id === 'deliver-plan' && m.pitch) {
    sharePitch(S);
    maybeCompleteOffRepo(S,id);
    return;
  }

  if (id === 'wait') {
    recordOutcome(S, id, true, 'wait', msg('stamp_wait'), {
      consequence: msg('notice_wait', { hours: { unit: 'hour', n: S.hoursLeft } }),
      speaker: 'bot',
      emotion: 'smart',
      bark: msg('bark_wait'),
    });
    checkLossCause(S, 'deadline');
    return;
  }

  // --- Phase Boundary Controls ---

  if (id === 'clear') {
    if (isPitch(S)) {
      m.pitch = null;
      m.grilled = false;
      m.grillSource = null;
      m.pitchCleared = true;
      m.pitchExplained = false;
    }
    if (isCart(S) && m.cart && !m.specDone && m.prototypeReturned) m.cart.examples = {};
    const hadHeavyNoise = (S.stack || []).some((b) => b.noise && !b.jargon && b.tokensK >= 18);
    const prevK = S.contextK;
    const wasReady = isReadyForClear(S);
    const wasWayfinder = needsWayfinderClear(S);
    const lostStackGrill = m.grilled && m.grillSource === 'stack' && !S.shelf.spec;
    const lostMultiGrill = m.multiTicket && m.needsGrill && m.grilled && !S.shelf.spec;
    const lostRedTest = Boolean(isTwoStepDiagnoseActive(S) && m.bugActive && !m.bugFixed && m.diagnoseRedTestReady);

    S.stack = [];
    // Fix #66: Honest board — flushing Stack to 0k removes any visible [Жаргон] block,
    // so clear jargon flags too (no invisible jargon trap after /clear!).
    if (m.jargonFog) m.hadJargon = true;
    m.jargonFog = false;
    m.jargonCleared = true;
    m.planningInWindow = false;
    m.implementDirtyInWindow = false;
    m.windowCompacted = false;
    m.wayfinderJustWorkedInWindow = false;
    if (lostRedTest) {
      m.diagnoseRedTestReady = false;
      m.redLoopBuilt = false;
    }
    if (m.glossaryWordingAwaitingClear) {
      m.glossaryWordingAwaitingClear = false;
      m.glossaryWordingReadyForProof = true;
    }

    // F2: Any Stack-only /grill-me ALWAYS disappears when Stack is flushed (K2)
    if (lostStackGrill) {
      S.planningContextLost = true;
      m.grilled = false;
      m.grillSource = null;
    }

    const freeBark = S.synergyState.triggeredThisStep.includes('quick_clear')
      ? msg('synergy_quick_clear_bark')
      : null;

    if (m.release && prevK) {
      recordOutcome(S,id,true,'clearReady',msg('stamp_clear_wayfinder'),{
        consequence:msg('relLinks'),speaker:'bot',emotion:'smart',bark:msg('relSaved'),
      });
    } else if (m.billing?.map) {
      recordOutcome(S,id,true,'clearWayfinder',msg('stamp_clear_wayfinder'),{
        consequence:msg('billRestore'),speaker:'bot',emotion:'smart',bark:msg('bill_open'),
      });
    } else if (wasWayfinder) {
      const wf = S.shelf.wayfinderMap;
      const rem = wf ? Math.max(0, wf.total - wf.resolved) : 1;
      recordOutcome(S, id, true, 'clearWayfinder', msg('stamp_clear_wayfinder'), {
        consequence: msg(lostStackGrill ? 'notice_clear_wayfinder_lost_grill' : 'notice_clear_wayfinder', { rem: { unit: 'branch', n: rem } }),
        speaker: 'matt',
        emotion: 'calm',
        bark: freeBark || msg('bark_clear_wayfinder'),
      });
    } else if (lostRedTest) {
      recordOutcome(S, id, false, 'clearWipedRedTest', msg('stamp_clear_wiped_red_test'), {
        consequence: msg('notice_clear_wiped_red_test'),
        speaker: 'bot',
        emotion: 'strained',
        bark: msg('bark_clear_wiped_red_test'),
      });
    } else if (lostStackGrill) {
      S.repoHealth = clamp(S.repoHealth - damageAmount(S, 10), 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'clearWipedGrillMe', msg('stamp_clear_wiped_grill_me'), {
        consequence: msg('notice_clear_wiped_grill_me'),
        speaker: 'bot',
        emotion: 'strained',
        bark: msg('bark_clear_wiped_grill_me'),
      });
    } else if (wasReady && isAnalytics(S) && m.questionnaireDone && m.wizardDone && !m.definition) {
      recordOutcome(S,id,true,'clearClean',msg('stamp_clear_clean'),{
        consequence:msg('surveyRestore'),speaker:'bot',emotion:'smart',bark:msg('surveyReceived'),
      });
    } else if (wasReady) {
      const clearBarkKeys = m.act >= 2
        ? ['bark_clear_clean_act2_0', 'bark_clear_clean_act2_1', 'bark_clear_clean_act2_2', 'bark_clear_clean_act2_3']
        : ['bark_clear_clean_act1_0', 'bark_clear_clean_act1_1', 'bark_clear_clean_act1_2'];
      recordOutcome(S, id, true, 'clearClean', msg('stamp_clear_clean'), {
        consequence: msg(m.tutorial && m.ticketsDone && S.shelf.glossary ? 'firstClear' : 'notice_clear_clean'),
        speaker: 'bot',
        emotion: 'smart',
        bark: freeBark || msg(clearBarkKeys[(S.stage + S.turn) % clearBarkKeys.length]),
      });
    } else if (lostMultiGrill) {
      S.planningContextLost = true;
      m.grilled = false;
      m.grillSource = null;
      S.repoHealth = clamp(S.repoHealth - damageAmount(S, 12), 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'clearTooEarly', msg('stamp_clear_too_early'), {
        consequence: msg(S.project && m.scenarioId === 'pay-checkout-setup' ? 'payLost' : 'notice_clear_too_early'),
        speaker: 'bot',
        emotion: 'strained',
        bark: msg('bark_clear_too_early'),
      });
    } else if (prevK >= 50) {
      const subagentFits = !getModePolicy(S).projectHistory && hadHeavyNoise && knownSkills(m.num || 1, S).has('subagent');
      const minK = getCompactMinK(S);
      const noCompactMod = Boolean(S.daily && S.daily.active && S.daily.modifier && S.daily.modifier.id === 'no_compact');
      const compactFits = !subagentFits && !noCompactMod && hasOpenWork(S) && prevK >= minK && knownSkills(m.num || 1, S).has('compact');
      const hasRepoHealth = getModePolicy(S).hasRepoHealth;
      S.repoHealth = clamp(S.repoHealth - damageAmount(S, 8), 0, S.maxRepoHealth);
      recordOutcome(S, id, false, compactFits ? 'clearLostThreadCompact' : 'clearLostThread', msg('stamp_clear_lost_thread'), {
        consequence: msg(
          subagentFits
            ? 'notice_clear_lost_subagent'
            : (compactFits ? 'notice_clear_lost_compact' : (hasRepoHealth ? 'notice_clear_lost_continue' : 'notice_clear_lost_continue_v2')),
          compactFits ? { minK } : undefined,
        ),
        speaker: subagentFits ? 'bot' : 'matt',
        emotion: subagentFits ? 'strained' : 'explain',
        bark: msg(subagentFits ? 'bark_clear_lost_subagent' : (compactFits ? 'bark_clear_lost_compact' : 'bark_clear_lost_continue')),
      });
    } else {
      const hasRepoHealth = getModePolicy(S).hasRepoHealth;
      S.repoHealth = clamp(S.repoHealth - 5, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'clearUnneeded', msg('stamp_clear_unneeded'), {
        consequence: hCost === 0
          ? msg(hasRepoHealth ? 'notice_clear_unneeded_free' : 'notice_clear_unneeded_free_v2')
          : msg(hasRepoHealth ? 'notice_clear_unneeded' : 'notice_clear_unneeded_v2', { hours: { unit: 'hour', n: hCost } }),
        speaker: 'bot',
        emotion: 'smart',
        bark: prevK > 0
          ? msg('bark_clear_unneeded_low', { prevK })
          : msg('bark_clear_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  if (id === 'compact') {
    const prevK = S.contextK;
    const hasSmart = !isCampaignRetroMode(S) && hasChip(S, 'smart_compact');
    if (hasSmart) markSynergyTriggered(S, 'smart_compact');
    const ratio = hasSmart ? 0.34 : 0.45;
    const nextK = Math.max(8, Math.round(prevK * ratio));
    const hadJargon = m.jargonFog && !m.jargonCleared;

    S.stack = [{
      id: `blk-compact-${S.stage + 1}-${S.turn + 1}`,
      kind: 'compact',
      msgKey: authSession(S,'compact') || 'stack_compact_summary',
      tokensK: nextK,
      noise: true,
      jargon: hadJargon,
      ephemeral: true,
      compacted: true,
      clarified: false,
    }];
    S.compactedCount += 1;
    m.windowCompacted = true;
    m.stageCompacted = true;

    const compactMinK = getCompactMinK(S);
    if (hasOpenWork(S) && prevK >= compactMinK) {
      recordOutcome(S, id, true, 'compactSaved', msg('stamp_compact_saved', { prevK, nextK }), {
        consequence: msg(hasSmart ? 'notice_compact_smart' : 'notice_compact_normal'),
        speaker: 'bot',
        emotion: hasSmart ? 'focus' : 'strained',
        bark: msg(hasSmart ? 'synergy_smart_compact_bark' : 'bark_compact_normal'),
      });
    } else if (!hasOpenWork(S)) {
      S.repoHealth = clamp(S.repoHealth - 8, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'compactEarly', msg('stamp_compact_night'), {
        consequence: msg('notice_compact_night'),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_compact_night'),
      });
    } else {
      S.repoHealth = clamp(S.repoHealth - 8, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'compactEarly', msg('stamp_compact_early'), {
        consequence: msg('notice_compact_early', { minK: compactMinK }),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_compact_early'),
      });
    }
    checkLossCause(S);
    return;
  }

  if (id === 'handoff') {
    if (isAnalytics(S)) {
      transferReport(S);
      recordOutcome(S,id,true,'handoffExternalDone',msg('churnDenis'),{
        consequence:msg('churnReply'),speaker:'denis',emotion:'respect',bark:msg('churnGot'),
      });
      checkLossCause(S);
      return;
    }
    const packet = cartPacket(S,act.target);
    if (packet) {
      const item = transferCart(S,packet);
      const back = S.lastHandoffDir === 'back';
      recordOutcome(S,id,true,back ? 'handoffBack' : 'handoffReady',msg('kitDelivered'),{
        consequence:msg(item.detailKey),speaker:'bot',emotion:'focus',bark:msg('kitSession'),
      });
      checkLossCause(S);
      return;
    }
    const cap = getHandoffCapK(S);
    if (isReadyForHandoffOut(m)) {
      m.handoffReady = true;
      S.lastHandoffDir = 'out';
      if (S.contextK > cap) {
        S.stack = [{
          id: `blk-handoff-${S.stage + 1}-${S.turn + 1}`,
          kind: 'handoff',
          msgKey: 'stack_handoff_tmpdir',
          tokensK: cap,
          noise: false,
          jargon: false,
          ephemeral: true,
          compacted: false,
          clarified: false,
        }];
      }
      const isV2Cap = cap === 32;
      recordOutcome(S, id, true, 'handoffReady', msg(isV2Cap ? 'stamp_handoff_ready_32' : 'stamp_handoff_ready'), {
        consequence: msg(isV2Cap ? 'notice_handoff_ready_32' : 'notice_handoff_ready'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg(isV2Cap ? 'bark_handoff_ready_32' : 'bark_handoff_ready'),
      });
    } else if (isReadyForHandoffBack(m)) {
      m.prototypeReturned = true;
      m.planningInWindow = true;
      S.lastHandoffDir = 'back';
      recordOutcome(S, id, true, 'handoffBack', msg('stamp_handoff_back'), {
        consequence: msg(m.scenarioId === 'cart-oneclick-ui' ? 'cartReturned' : 'notice_handoff_back'),
        speaker: 'lena',
        emotion: 'happy',
        bark: msg('bark_handoff_back'),
      });
    } else if (isReadyForHandoffExternal(m)) {
      m.handoffExternalDone = true;
      S.lastHandoffDir = 'external';
      if (S.contextK > cap) {
        S.stack = [{
          id: `blk-handoff-ext-${S.stage + 1}-${S.turn + 1}`,
          kind: 'handoff',
          msgKey: 'stack_handoff_external',
          tokensK: cap,
          noise: false,
          jargon: false,
          ephemeral: true,
          compacted: false,
          clarified: false,
        }];
      }
      recordOutcome(S, id, true, 'handoffExternalDone', msg('stamp_handoff_external'), {
        consequence: msg('notice_handoff_external'),
        speaker: 'matt',
        emotion: 'approve',
        bark: msg('bark_handoff_external'),
      });
    } else {
      const blockedByJargon = Boolean(
        ((m.uiFog && !m.prototyped) || (m.handoffExternal && !m.handoffExternalDone))
        && m.jargonFog && !m.jargonCleared
      );
      S.repoHealth = clamp(S.repoHealth - 8, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'handoffUnneeded', msg(blockedByJargon ? 'stamp_handoff_jargon' : 'stamp_handoff_unneeded'), {
        consequence: msg(blockedByJargon ? 'notice_handoff_jargon' : 'notice_handoff_unneeded'),
        speaker: blockedByJargon ? 'bot' : 'matt',
        emotion: blockedByJargon ? 'strained' : 'explain',
        bark: msg(blockedByJargon ? 'bark_handoff_jargon' : 'bark_handoff_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  if (id === 'subagent' && getModePolicy(S).projectHistory) {
    const job = assignmentOptions(S).find(x => x.target === act.target) || assignmentOptions(S)[0];
    if (S.contextK + cost > ZONE_THRESHOLDS.RISK_MAX) {
      triggerTacticalTornado(S,id,cost);
      checkLossCause(S);
      return;
    }
    if (!job.sourceId) {
      m.nightSubagentChecked = true;
      m.reviewedGraphVersion = m.graphVersion || 1;
      if (m.graph) m.contractCheck = job.target;
    }
    if (cost) {
      pushStackBlock(S,{kind:'subagent', tokensK:cost, msgKey:job.resultKey});
      Object.assign(S.stack.at(-1), {sourceId:job.sourceId, sourceVersion:job.sourceVersion, target:job.target});
    }
    recordOutcome(S,id,true,job.sourceId ? 'subagentDone' : 'subagentNightCheck',msg('projectHelper'), {
      consequence:msg(job.resultKey), speaker:'bot', emotion:'smart', bark:msg('projectReportReady'), cascade:['subagent'],
    });
    checkLossCause(S);
    return;
  }

  if (id === 'subagent') {
    const isV2 = getModePolicy(S).focusedTable;
    const noisyBlocks = S.stack.filter((b) => b.noise && !b.jargon);
    const heaviestNoise = noisyBlocks.reduce((best, b) => (!best || b.tokensK > best.tokensK ? b : best), null);
    const removedK = heaviestNoise ? heaviestNoise.tokensK : 0;
    const isNoiseOffload = Boolean(heaviestNoise && removedK >= 18);
    const isNightD4Precheck = Boolean(isV2 && !isNoiseOffload && canNightSubagentPrecheck(S));
    const useful = canSubagentHelp(S);
    const wasFree = S.synergyState.triggeredThisStep.includes('subagent_pool');
    const summaryCost = wasFree ? 0 : SKILLS.subagent.baseTokens;
    const netAfterK = S.contextK - (useful && isNoiseOffload ? removedK : 0) + summaryCost;
    if (netAfterK > ZONE_THRESHOLDS.RISK_MAX) {
      if (tryCampaignTddSeamsIntercept(S, id, hCost, 'dumb')) return;
      triggerTacticalTornado(S, id, summaryCost);
      return;
    }

    if (useful) {
      // Q7: Remove the single heaviest noise block (not every noise block at once!)
      if (isNoiseOffload) {
        const idxToRemove = S.stack.findIndex((b) => b.id === heaviestNoise.id);
        if (idxToRemove >= 0) S.stack.splice(idxToRemove, 1);
      }
      if (summaryCost > 0) {
        pushStackBlock(S, {
          kind: 'subagent',
          msgKey: isNightD4Precheck ? 'stack_subagent_night_d4' : 'stack_subagent_summary',
          tokensK: summaryCost,
          noise: false,
          jargon: false,
        });
      }
      if (isV2) {
        if (isNightD4Precheck) {
          m.nightSubagentChecked = true;
          recordOutcome(S, id, true, 'subagentNightCheck', msg('stamp_subagent_night_d4'), {
            consequence: msg('notice_subagent_night_d4', { summaryCost }),
            speaker: 'bot',
            emotion: 'smart',
            bark: msg('bark_subagent_night_d4'),
            cascade: ['subagent'],
          });
        } else {
          // Daytime noise offload in ship_week_v2: clears noise only, never sets nightSubagentChecked!
          const savedDesc = msg('notice_subagent_offload', {
            block: heaviestNoise.msgKey ? msg(heaviestNoise.msgKey, heaviestNoise.msgParams) : { raw: heaviestNoise.label || '' },
            removedK,
            summaryCost,
          });
          recordOutcome(S, id, true, 'subagentDone', msg('stamp_subagent_done'), {
            consequence: savedDesc,
            speaker: 'bot',
            emotion: 'smart',
            bark: msg(wasFree ? 'bark_subagent_free' : 'bark_subagent_done'),
            cascade: ['subagent'],
          });
        }
      } else {
        m.subagentReviewed = true;
        const savedDesc = isNoiseOffload
          ? msg('notice_subagent_offload', {
            block: heaviestNoise.msgKey ? msg(heaviestNoise.msgKey, heaviestNoise.msgParams) : { raw: heaviestNoise.label || '' },
            removedK,
            summaryCost,
          })
          : msg('notice_subagent_review', { summaryCost });
        recordOutcome(S, id, true, 'subagentDone', msg('stamp_subagent_done'), {
          consequence: savedDesc,
          speaker: 'bot',
          emotion: 'smart',
          bark: msg(wasFree ? 'bark_subagent_free' : 'bark_subagent_done'),
          cascade: ['subagent'],
        });
      }
    } else {
      if (summaryCost > 0) {
        pushStackBlock(S, {
          kind: 'subagent',
          msgKey: 'stack_subagent_empty',
          tokensK: summaryCost,
          noise: true,
        });
      }
      applyRepoDamage(S, 6);
      recordOutcome(S, id, false, 'subagentUnneeded', msg('stamp_subagent_unneeded'), {
        consequence: msg('notice_subagent_unneeded'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_subagent_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  // --- /wait-what: honest +6k clarification (NO fake -18k, NO /setup required!) ---
  if (id === 'wait-what') {
    if (S.contextK + cost > ZONE_THRESHOLDS.RISK_MAX) {
      if (tryCampaignTddSeamsIntercept(S, id, hCost, 'dumb')) return;
      triggerTacticalTornado(S, id, cost);
      return;
    }
    if (m.jargonFog && !m.jargonCleared) {
      m.jargonCleared = true;
      for (const b of S.stack) {
        if (b.jargon) {
          b.jargon = false;
          b.noise = false;
          b.clarified = true;
          b.msgKey = 'stack_clarified_term';
          delete b.msgParams;
          delete b.label;
        }
      }
      pushStackBlock(S, { kind: 'task', msgKey: 'stack_wait_what_recap', tokensK: cost, noise: false });
      if (!maybeCompleteOffRepo(S, id)) {
        recordOutcome(S, id, true, 'waitWhatDone', msg('stamp_wait_what_done', { cost }), {
          consequence: isPitch(S) ? msg('pitchPlain') : msg('notice_wait_what_done', { cost }),
          speaker: 'bot',
          emotion: 'smart',
          bark: msg(isPitch(S) && explainPitch(S) ? 'pitchJoke' : 'bark_wait_what_done'),
        });
      }
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_wait_what_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'waitWhatUnneeded', msg('stamp_wait_what_unneeded'), {
        consequence: msg(getModePolicy(S).hasRepoHealth ? 'notice_wait_what_unneeded' : 'noJargon'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_wait_what_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  // --- Check Dumb Zone / Tactical Tornado BEFORE landing skill ---
  if (S.contextK + cost > ZONE_THRESHOLDS.RISK_MAX) {
    if (tryCampaignTddSeamsIntercept(S, id, hCost, 'dumb')) return;
    triggerTacticalTornado(S, id, cost);
    return;
  }

  // --- /setup-matt-pocock-skills ---
  if (id === 'setup') {
    pushStackBlock(S, { kind: 'task', msgKey: 'stack_setup_docs', tokensK: cost, noise: false });
    if (!S.shelf.docsAgents) {
      S.shelf.docsAgents = true;
      let setupResult = 'notice_setup_done';
      if (m.num === 1 && m.needsGrill && !m.grilled) setupResult = 'notice_setup_needs_interview';
      if (m.tutorial && m.scenarioId === 'pay-checkout-setup' && m.grilled) setupResult = 'checkoutReady';
      recordOutcome(S, id, true, 'setupDone', msg('stamp_setup_done'), {
        consequence: msg(setupResult),
        speaker: 'matt',
        emotion: 'approve',
        bark: msg('bark_setup_done'),
      });
    } else {
      S.repoHealth = clamp(S.repoHealth - 4, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'setupAlready', msg('stamp_setup_already'), {
        consequence: msg('notice_setup_already'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_setup_already'),
      });
    }
    checkLossCause(S);
    return;
  }

  // Honest precondition: /setup-matt-pocock-skills required ONLY for tracker skills!
  if (TRACKER_SKILLS.has(id) && !S.shelf.docsAgents) {
    pushStackBlock(S, { kind: 'noise', msgKey: 'stack_err_no_docs', tokensK: cost, noise: true });
    S.repoHealth = clamp(S.repoHealth - damageAmount(S, 14), 0, S.maxRepoHealth);
    recordOutcome(S, id, false, 'needSetup', msg('stamp_need_setup'), {
      consequence: msg(checkoutSpecPrerequisite(S, id, 'needSetup') || 'notice_need_setup', { cmd: SKILLS[id].shortCmd }),
      speaker: 'matt',
      emotion: 'skeptic',
      bark: msg('bark_need_setup'),
    });
    checkLossCause(S);
    return;
  }

  // Off-repo tasks have no repository docs — explain /grill-me before generic planning gates.
  if (id === 'grill' && m.offRepo) {
    pushStackBlock(S, { kind: 'noise', msgKey: 'stack_off_repo_no_docs', tokensK: Math.min(cost, 8), noise: true });
    recordOutcome(S, id, false, 'offRepoUseGrillMe', msg('stamp_off_repo_use_grill_me'), {
      consequence: msg('notice_off_repo_use_grill_me'),
      speaker: 'matt',
      emotion: 'explain',
      bark: msg('bark_off_repo_use_grill_me'),
    });
    checkLossCause(S);
    return;
  }

  if (isPitch(S) && id === 'grill-me') {
    m.jargonCleared = true;
    const choices=act.targets ?? workshopTargets(S,id);
    m.pitch=pitchDraft(choices.find(choice=>choice.target===act.target) || choices[0]);
  }
  // The provider documents and responsible people can be consulted independently.
  if (!m.release && m.jargonFog && !m.jargonCleared) {
    if ((id === 'implement' || id === 'implement-spec') && tryCampaignTddSeamsIntercept(S, id, hCost, 'build')) {
      return;
    }
    pushStackBlock(S, { kind: 'noise', msgKey: 'stack_err_jargon', tokensK: cost, noise: true });
    S.repoHealth = clamp(S.repoHealth - damageAmount(S, 16), 0, S.maxRepoHealth);
    recordOutcome(S, id, false, 'needWaitWhat', msg('stamp_need_wait_what'), {
      consequence: msg('notice_need_wait_what'),
      speaker: 'bot',
      emotion: 'strained',
      bark: msg('bark_need_wait_what'),
    });
    checkLossCause(S);
    return;
  }

  if (getModePolicy(S).projectHistory) {
    for (const input of requiredInputs(S,id)) {
      pushStackBlock(S,{kind:'source', ...input});
      Object.assign(S.stack.at(-1),input);
      cost -= input.tokensK;
    }
  }

  if (m.release) {
    const result=releaseMove(S,id,act.target);
    if (result) {
      if (cost) {
        pushStackBlock(S,{kind:'task',msgKey:result.key,tokensK:cost,noise:false});
        S.stack.at(-1).materialId=result.materialId;
      }
      recordOutcome(S,id,true,id,msg('relReady'),{
        consequence:msg(({relConfirm:'relTwo',relFacts:'relDocuments',relScope_demo:'relIsolated'})[result.key] || result.key),speaker:'bot',emotion:'smart',bark:msg('relSaved'),
      });
      checkLossCause(S);
      return;
    }
  }

  // --- /triage (including Denis decoy trap on own /to-tickets!) ---
  if (id === 'triage') {
    if (m.backlogChaos && !m.triaged) {
      m.triaged = true;
      if (S.project && m.num === 2) S.shelf.ticketsTotal = m.ticketsTotal;
      const inbox = S.project && m.scenarioId === 'wh-storm-triage';
      pushStackBlock(S, { kind: inbox ? 'summary-triage' : 'task', msgKey: inbox ? 'inboxResult' : 'stack_triage_done', tokensK: cost, noise: false });
      recordOutcome(S, id, true, 'triageDone', msg('stamp_triage_done'), {
        consequence: msg(inbox ? 'inboxResult' : 'notice_triage_done'),
        speaker: 'matt',
        emotion: 'approve',
        bark: msg('bark_triage_done'),
      });
      maybeTriggerMidStageEvent(S, id);
    } else if (S.shelf.tickets && m.multiTicket && m.ticketsDone) {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_triage_own', tokensK: cost, noise: true });
      applyRepoDamage(S, damageAmount(S, 12));
      recordOutcome(S, id, false, 'triageOwnTickets', msg('stamp_triage_own'), {
        consequence: msg('notice_triage_own'),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_triage_own'),
      });
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_triage_empty', tokensK: cost, noise: true });
      applyRepoDamage(S, 6);
      recordOutcome(S, id, false, 'triageUnneeded', msg('stamp_triage_unneeded'), {
        consequence: msg('notice_triage_unneeded'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_triage_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  // --- /diagnosing-bugs: FULL bug cycle in ONE window (2 steps in ship_week_v2 Stage 3) ---
  if (id === 'diagnose') {
    if (m.bugActive && !m.bugFixed) {
      if (isTwoStepDiagnoseActive(S) && !m.diagnoseRedTestReady) {
        m.diagnoseRedTestReady = true;
        m.redLoopBuilt = true;
        m.planningInWindow = true;
        pushStackBlock(S, { kind: 'diag', msgKey: 'stack_diagnose_red_test', tokensK: cost, noise: false });
        recordOutcome(S, id, true, 'diagnoseRedTestReady', msg('stamp_diagnose_red_test'), {
          consequence: msg('notice_diagnose_red_test'),
          speaker: 'bot',
          emotion: 'smart',
          bark: msg('bark_diagnose_red_test'),
          cascade: ['diagnosing-bugs'],
        });
        checkLossCause(S);
        return;
      }
      const preDiagK = S.contextK;
      const diagRisky = preDiagK + cost > getEffectiveSmartMax(S);
      if (isTwoStepDiagnoseActive(S) || getModePolicy(S).projectHistory) {
        const diagRisk = getReviewRisk(S, 'diagnose');
        const diagAfterK = preDiagK + Math.max(0, Math.round(cost));
        const diagRoll = deterministicFloat(S.seed, S.stage, S.turn, diagAfterK);
        const diagInterceptChip = (diagRisk === 0 || diagRoll >= diagRisk / 100)
          ? getReviewInterceptChip(S, 'diagnose', diagRisk, diagRoll)
          : null;
        const diagInterceptMsg = diagInterceptChip
          ? buildCampaignReviewInterceptMsg(S, diagInterceptChip, 'diagnose', { riskyBuild: diagRisky })
          : null;
        pushStackBlock(S, { kind: 'diag', msgKey: 'stack_diagnose_done', tokensK: cost, noise: false });
        if (diagRisk > 0 && diagRoll < diagRisk / 100) {
          openReviewDefectChoice(S, id, {
            subagents: 1,
            baseScore: 36,
            diffBonus: 6,
            bugOnlyFinish: Boolean(m.bugOnly && (!m.humanWall || m.wizardDone)),
            riskyBuild: diagRisky,
            multiTicketTicketOnly: false,
          });
          checkLossCause(S);
          return;
        }
        m.bugFixed = true;
        m.redLoopBuilt = true;
        if (diagInterceptMsg) {
          m._pendingDiagInterceptMsg = diagInterceptMsg;
        }
      } else {
        m.bugFixed = true;
        m.redLoopBuilt = true;
        pushStackBlock(S, { kind: 'diag', msgKey: 'stack_diagnose_done', tokensK: cost, noise: false });
      }

      if (m.bugOnly && (!m.humanWall || m.wizardDone)) {
        completeMissionRelease(S, id, {
          subagents: 1,
          baseScore: 36,
          diffBonus: 6,
          bugOnlyFinish: true,
          riskyBuild: diagRisky,
        });
        if (m._pendingDiagInterceptMsg) {
          S.lastConsequence = m._pendingDiagInterceptMsg;
          delete m._pendingDiagInterceptMsg;
        }
      } else if (!maybeCompleteOffRepo(S, id)) {
        const wallLeft = Boolean(m.bugOnly && m.humanWall && !m.wizardDone);
        if (wallLeft && diagRisky) {
          S.trail.riskBuilds += 1;
          S.trail.onTheEdgeCount = (S.trail.onTheEdgeCount || 0) + 1;
          const riskHpLoss = hasChip(S, 'yolo_deploy') ? 10 : 5;
          if (hasChip(S, 'yolo_deploy')) markSynergyTriggered(S, 'yolo_deploy');
          S.repoHealth = clamp(S.repoHealth - riskHpLoss, 0, S.maxRepoHealth);
        }
        recordOutcome(S, id, true, 'bugFixedInWindow', msg('stamp_bug_fixed'), {
          consequence: m._pendingDiagInterceptMsg || msg(wallLeft ? 'notice_bug_fixed_wall' : 'notice_bug_fixed'),
          speaker: 'bot',
          emotion: 'smart',
          bark: msg(wallLeft ? 'bark_bug_fixed_wall' : 'bark_bug_fixed'),
          cascade: ['diagnosing-bugs', 'regression-test'],
        });
        delete m._pendingDiagInterceptMsg;
        maybeTriggerMidStageEvent(S, id);
      }
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_diagnose_empty', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'diagnoseUnneeded', msg('stamp_diagnose_unneeded'), {
        consequence: msg('notice_diagnose_unneeded'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_diagnose_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  // --- /improve-codebase-architecture: SURVEY putting candidate on Shelf (Dilemma 3!) ---
  if (id === 'arch') {
    if (m.mudDebt && !m.archSurveyed) {
      m.archSurveyed = true;
      const candDesc = m.archCandidateTitleKey
        ? msg(m.archCandidateTitleKey)
        : (m.archCandidateTitle ? { raw: m.archCandidateTitle } : msg('shelf_arch_candidate_default'));
      S.shelf.archCandidates.push(candDesc);
      pushStackBlock(S, { kind: 'research', msgKey: 'stack_arch_survey', tokensK: cost, noise: false });
      recordOutcome(S, id, true, 'archSurveyed', msg('stamp_arch_surveyed'), {
        consequence: msg('notice_arch_surveyed', { cand: candDesc }),
        speaker: 'matt',
        emotion: 'explain',
        bark: msg('bark_arch_surveyed'),
        cascade: ['codebase-design'],
      });
      maybeTriggerMidStageEvent(S, id);
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_arch_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'archUnneeded', msg('stamp_arch_unneeded'), {
        consequence: msg(m.archSurveyed ? 'notice_arch_unneeded_surveyed' : 'notice_arch_unneeded_clean'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg(m.archSurveyed ? 'bark_arch_unneeded_surveyed' : 'bark_arch_unneeded_clean'),
      });
    }
    checkLossCause(S);
    return;
  }

  // --- /research (model-invoked background subagent, 8k) ---
  if (id === 'research') {
    if (m.externalUnknown && !m.researched) {
      m.researched = true;
      m.planningInWindow = true;
      if (!m.offRepo) S.shelf.researchDoc = true;
      pushStackBlock(S, {
        kind: 'research',
        msgKey: m.offRepo ? 'stack_research_done_off_repo' : 'stack_research_done',
        tokensK: cost,
        noise: false,
      });
      if (!maybeCompleteOffRepo(S, id)) {
        recordOutcome(S, id, true, 'researchDone', msg(m.offRepo ? 'stamp_research_done_off_repo' : 'stamp_research_done'), {
          consequence: msg(m.offRepo ? 'notice_research_done_off_repo' : 'notice_research_done', { cost }),
          speaker: 'bot',
          emotion: 'smart',
          bark: msg('bark_research_done'),
          cascade: ['research'],
        });
        maybeTriggerMidStageEvent(S, id);
      }
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_research_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'researchUnneeded', msg('stamp_research_unneeded'), {
        consequence: hCost === 0
          ? msg('notice_research_unneeded_free')
          : msg(getModePolicy(S).hasRepoHealth ? 'notice_research_unneeded' : 'noResearch', { hours: { unit: 'hour', n: hCost } }),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_research_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  if (isAnalytics(S) && ['grill','grill-me'].includes(id)) {
    const writing = id === 'grill';
    if (writing) defineChurn(S);
    else {
      m.grilled = true;
      m.grillSource = 'stack';
    }
    const result = writing ? 'churnFormula' : 'churnOral';
    pushStackBlock(S,{kind:'grill',msgKey:result,tokensK:cost});
    recordOutcome(S,id,true,writing ? 'grillDone' : 'grillMeStackOnly',msg(writing ? 'churnSaved' : 'stamp_grill_me_done'),{
      consequence:msg(writing ? 'churnNeed' : result),speaker:'bot',emotion:'smart',bark:msg(writing ? 'churnBotSaved' : 'churnBotOral'),
      cascade:writing ? ['grilling','domain-modeling'] : ['grilling'],
    });
    checkLossCause(S);
    return;
  }

  if (isAnalytics(S) && (id === 'questionnaire' || id === 'wizard')) {
    const setup = id === 'wizard';
    if (setup) connectDemo(S);
    else askIrina(S);
    pushStackBlock(S,{kind:'task',tokensK:cost,msgKey:setup ? 'wizardConnected' : 'surveyDraft'});
    recordOutcome(S,id,true,setup ? 'wizardDone' : 'questionnaireSent',msg(setup ? 'wizardTitle' : 'surveySent'),{
      consequence:msg(setup ? 'wizardConnected' : 'surveyWaiting'),
      speaker:'bot',emotion:'focus',bark:msg(setup ? 'wizardConfirmed' : 'surveySentBark'),
      cascade:setup ? ['wizard'] : [],
    });
    checkLossCause(S);
    return;
  }

  // --- /to-questionnaire ---
  if (id === 'questionnaire') {
    if (m.stakeholderBlocked && !m.questionnaireDone) {
      m.questionnaireDone = true;
      m.planningInWindow = true;
      if (!m.offRepo) S.shelf.questionnaireDoc = true;
      pushStackBlock(S, { kind: 'task', msgKey: 'stack_questionnaire_done', tokensK: cost, noise: false });
      if (!maybeCompleteOffRepo(S, id)) {
        recordOutcome(S, id, true, 'questionnaireDone', msg('stamp_questionnaire_done'), {
          consequence: msg('notice_questionnaire_done'),
          speaker: 'lena',
          emotion: 'happy',
          bark: msg('bark_questionnaire_done'),
        });
        maybeTriggerMidStageEvent(S, id);
      }
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_questionnaire_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'questionnaireUnneeded', msg('stamp_questionnaire_unneeded'), {
        consequence: msg('notice_questionnaire_unneeded'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_questionnaire_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  // --- /wizard (model-invoked; 0 hours with auto_wizard!) ---
  if (id === 'wizard') {
    if (m.humanWall && !m.wizardDone) {
      m.wizardDone = true;
      S.shelf.wizardScript = true;
      pushStackBlock(S, { kind: 'task', msgKey: 'stack_wizard_done', tokensK: cost, noise: false });
      const freeWiz = S.synergyState.triggeredThisStep.includes('auto_wizard');
      if (m.bugOnly && m.bugFixed) {
        completeMissionRelease(S, id, {
          subagents: 1,
          baseScore: 36,
          diffBonus: 6,
          bugOnlyFinish: true,
        });
      } else {
        recordOutcome(S, id, true, 'wizardDone', msg('stamp_wizard_done'), {
          consequence: freeWiz
            ? guardrailInterceptMsg(S, 'auto_wizard', 'notice_guardrail_intercept_wizard', msg('notice_wizard_done_free'))
            : msg('notice_wizard_done'),
          speaker: 'bot',
          emotion: freeWiz ? 'focus' : 'smart',
          bark: msg(freeWiz ? 'bark_wizard_done_free' : 'bark_wizard_done'),
          cascade: ['wizard'],
        });
      }
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_wizard_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'wizardUnneeded', msg('stamp_wizard_unneeded'), {
        consequence: msg('notice_wizard_unneeded'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_wizard_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  if (m.billing && id === 'to-spec') {
    writeBillingPlan(S);
    S.trail.spareHoursTotal = (S.trail.spareHoursTotal || 0) + Math.max(0,S.hoursLeft);
    pushStackBlock(S,{kind:'spec',msgKey:'billResult',tokensK:cost});
    recordOutcome(S,id,true,'stageTransitionClean',msg('billStamp'),{
      speaker:'denis',emotion:'respect',bark:msg('billNoMove'),consequence:msg('billDeferred'),
    });
    advanceStage(S,false);
    return;
  }
  if (m.billing && id.startsWith('wayfinder_pick_')) {
    const answerKey = answerBilling(S,id,act.target || workshopTargets(S,id)[0].target);
    pushStackBlock(S,{kind:'research',msgKey:answerKey,tokensK:cost});
    recordOutcome(S,id,true,m.wayfound ? 'wayfinderCleared' : 'wayfinderTicketDone',msg('bill_answered'),{
      consequence:msg(answerKey),speaker:'bot',emotion:'smart',
      bark:msg(answerKey === 'billA_recent' ? 'billBack' : m.wayfound ? 'billStamp' : 'bill_open'),
    });
    checkLossCause(S);
    return;
  }
  if (m.billing && id === 'wayfinder') {
    chartBilling(S);
    pushStackBlock(S,{kind:'research',msgKey:'billAudit',tokensK:cost});
    S.stack.at(-1).materialId = m.billing.map;
    recordOutcome(S,id,true,'wayfinderCharted',msg('billQ_audit'),{
      speaker:'bot',emotion:'smart',bark:msg('bill_open'),consequence:msg('billAudit'),
    });
    checkLossCause(S);
    return;
  }

  // --- /wayfinder: MULTI-SESSION mini-arc on Shelf! ---
  if (id === 'wayfinder' || String(id).startsWith('wayfinder_pick_')) {
    const isDirectPick = String(id).startsWith('wayfinder_pick_');
    const directBranchId = isDirectPick ? String(id).slice('wayfinder_pick_'.length) : null;
    if (!m.epicScale || m.wayfound) {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_wayfinder_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'wayfinderUnneeded', msg('stamp_wayfinder_unneeded'), {
        consequence: msg('notice_wayfinder_unneeded'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_wayfinder_unneeded'),
      });
      checkLossCause(S);
      return;
    }

    if (m.wayfinderJustWorkedInWindow) {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_wayfinder_no_clear', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - damageAmount(S, 14), 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'wayfinderNeedClear', msg('stamp_wayfinder_need_clear'), {
        consequence: msg('notice_wayfinder_need_clear'),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_wayfinder_need_clear'),
      });
      checkLossCause(S);
      return;
    }

    if (isDirectPick && S.shelf.wayfinderMap) {
      const wf = S.shelf.wayfinderMap;
      const openBranches = (wf.tickets || []).filter((t) => t && !t.resolved);
      const chosenBranch = openBranches.find((t) => t.id === directBranchId) || openBranches[0] || null;
      resolveWayfinderBranch(S, wf, chosenBranch, cost, id);
      checkLossCause(S);
      return;
    }

    if (!S.shelf.wayfinderMap) {
      const cfg = m.wayfinderConfig || {
        destination: 'spec',
        tickets: [
          { id: 'wf-res', type: 'research', titleKey: 'shelf_wf_default_res', outcomeKey: 'shelf_wf_default_res_out' },
          { id: 'wf-1', type: 'grilling', fogId: 'fog-1', titleKey: 'shelf_wf_default_1', outcomeKey: 'shelf_wf_default_1_out' },
          { id: 'wf-2', type: 'task', titleKey: 'shelf_wf_default_2', outcomeKey: 'shelf_wf_default_2_out' },
        ],
        fogOfWar: [
          { id: 'fog-1', titleKey: 'shelf_wf_default_fog', hoursSaved: 1 },
        ],
        outOfScope: [
          { id: 'oos-0', titleKey: 'shelf_wf_default_oos' },
        ],
      };
      const builtTickets = (cfg.tickets || []).map((t) => ({
        id: t.id,
        type: t.type || 'task',
        ...(t.titleKey
          ? { titleKey: t.titleKey, ...(t.titleParams ? { titleParams: t.titleParams } : {}) }
          : { title: t.title }),
        ...(t.outcomeKey
          ? { outcomeKey: t.outcomeKey }
          : (t.titleKey ? { outcomeKey: `${t.titleKey}_out` } : {})),
        ...(t.fogId ? { fogId: t.fogId } : {}),
        status: 'open',
        resolved: false,
      }));
      const decisionsSoFar = [];
      let autoResolvedCount = 0;
      for (const tk of builtTickets) {
        if (tk.type === 'research' && tk.status === 'open') {
          tk.status = 'auto_resolved';
          tk.resolved = true;
          autoResolvedCount += 1;
          decisionsSoFar.push({
            id: tk.id,
            type: tk.type,
            ...(tk.titleKey ? { titleKey: tk.titleKey, ...(tk.titleParams ? { titleParams: tk.titleParams } : {}) } : { title: tk.title }),
            ...(tk.outcomeKey ? { outcomeKey: tk.outcomeKey } : {}),
            autoResolved: true,
          });
        }
      }
      S.shelf.wayfinderMap = {
        destination: cfg.destination || 'spec',
        total: builtTickets.length,
        resolved: autoResolvedCount,
        hoursSavedTotal: 0,
        tickets: builtTickets,
        decisionsSoFar,
        fogOfWar: (cfg.fogOfWar || []).map((fg) => ({
          id: fg.id,
          ...(fg.titleKey ? { titleKey: fg.titleKey } : { title: fg.title || '' }),
          status: 'fog',
          hoursSaved: fg.hoursSaved ?? 1,
        })),
        outOfScope: (cfg.outOfScope || []).map((oo) => ({
          id: oo.id,
          ...(oo.titleKey ? { titleKey: oo.titleKey } : { title: oo.title || '' }),
          fromFog: false,
          hoursSaved: 0,
        })),
      };
      m.wayfinderJustWorkedInWindow = true;
      pushStackBlock(S, { kind: 'research', msgKey: 'stack_wayfinder_map', tokensK: cost, noise: false });
      const openCount = builtTickets.length - autoResolvedCount;
      recordOutcome(S, id, true, 'wayfinderCharted', msg('stamp_wayfinder_charted', { branches: { unit: 'branch', n: builtTickets.length, upper: true } }), {
        consequence: autoResolvedCount > 0
          ? msg('notice_wayfinder_charted_auto', { rem: { unit: 'branch', n: openCount } })
          : msg('notice_wayfinder_charted', { branches: { unit: 'branch', n: builtTickets.length } }),
        speaker: 'matt',
        emotion: 'explain',
        bark: msg('bark_wayfinder_charted'),
      });
      checkLossCause(S);
      return;
    }

    const wf = S.shelf.wayfinderMap;
    const openBranches = (wf.tickets || []).filter((t) => !t.resolved);
    if (openBranches.length >= 2) {
      m.pendingWayfinderChoice = {
        id: 'wayfinder_branch_pick',
        speaker: 'matt',
        emotion: 'explain',
        titleKey: 'wf_choice_title',
        promptKey: 'wf_choice_prompt',
        destination: wf.destination || 'spec',
        pendingCost: cost,
        options: openBranches.map((t) => ({
          id: `wayfinder_pick_${t.id}`,
          branchId: t.id,
          type: t.type || 'task',
          ...(t.titleKey ? { titleKey: t.titleKey, ...(t.titleParams ? { titleParams: t.titleParams } : {}) } : { title: t.title || '' }),
          hasFogLink: Boolean(t.fogId && Array.isArray(wf.fogOfWar) && wf.fogOfWar.some((f) => f.id === t.fogId && f.status === 'fog')),
        })),
      };
      recordOutcome(S, id, true, 'wayfinderPickBranch', msg('stamp_wayfinder_pick'), {
        consequence: msg('notice_wayfinder_pick'),
        speaker: 'matt',
        emotion: 'explain',
        bark: msg('bark_wayfinder_pick'),
      });
      checkLossCause(S);
      return;
    }

    resolveWayfinderBranch(S, wf, openBranches[0] || null, cost, id);
    checkLossCause(S);
    return;
  }

  // --- Dilemma 1: /grill-with-docs (in-repo, Shelf) vs /grill-me (off-repo / stateless Stack) ---
  if (id === 'grill') {
    if (m.externalUnknown && !m.researched) {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_grill_no_api', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - damageAmount(S, 14), 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'needResearch', msg('stamp_need_research'), {
        consequence: msg('notice_need_research_grill'),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_need_research'),
      });
    } else if (m.archSurveyed && !m.archPlanned) {
      m.archPlanned = true;
      if (!m.grilled) {
        m.grilled = true;
        m.grillSource = 'shelf';
      }
      S.shelf.glossary = true;
      S.shelf.adrCount += 1;
      S.trail.skippedGlossary = false;
      pushStackBlock(S, { kind: 'grill', msgKey: 'stack_arch_plan', tokensK: cost, noise: false });
      if (S.contextK > getEffectiveSmartMax(S)) m.noisySpec = true;
      if (m.auth) agreePolicy(S);
      recordOutcome(S, id, true, 'archGrilledIntoFlow', msg('stamp_arch_grilled'), {
        consequence: msg(hasAccessTicket(S) ? 'authMattReady' : 'notice_arch_grilled'),
        speaker: 'matt',
        emotion: 'approve',
        bark: msg(hasAccessTicket(S) ? 'authRule' : 'bark_arch_grilled'),
        cascade: ['grilling', 'domain-modeling'],
      });
      maybeTriggerMidStageEvent(S, id);
    } else if (!m.grilled) {
      m.grilled = true;
      m.grillSource = 'shelf';
      m.planningInWindow = true;
      S.shelf.glossary = true;
      S.shelf.adrCount += 1;
      S.trail.skippedGlossary = false;
      pushStackBlock(S, { kind: 'grill', msgKey: 'stack_grill_docs', tokensK: cost, noise: false });
      if (S.contextK > getEffectiveSmartMax(S)) m.noisySpec = true;
      const grillBarkKeys = ['bark_grill_docs_0', 'bark_grill_docs_1', 'bark_grill_docs_2'];
      const checkout = m.tutorial && m.scenarioId === 'pay-checkout-setup';
      const resultKey = checkout
        ? (S.shelf.docsAgents ? 'checkoutPlan' : 'checkoutTracker')
        : (m.num === 1 && !S.shelf.docsAgents ? 'notice_grill_docs_needs_setup' : 'notice_grill_docs_done');
      recordOutcome(S, id, true, 'grillDocsDone', msg('stamp_grill_docs_done'), {
        consequence: msg(resultKey),
        bark: checkout ? barkDesc('lena', 'happy', S.project ? 'payAnswer' : 'bark_checkout_rule')
          : barkDesc('matt', 'approve', grillBarkKeys[(S.stage + S.turn) % grillBarkKeys.length]),
        cascade: ['grilling', 'domain-modeling'],
      });
      if (m.glossaryChoiceId && !(S.run && S.run.active) && !(S.daily && S.daily.active)) {
        const rawOpts = [
          {
            id: 'glossary_precise',
            titleKey: 'glossary_choice_cart_precise_title',
            lineKey: isCart(S) ? 'couponPrecise' : 'glossary_choice_cart_precise_line',
          },
          {
            id: 'glossary_vague',
            titleKey: 'glossary_choice_cart_vague_title',
            lineKey: isCart(S) ? 'couponVague' : 'glossary_choice_cart_vague_line',
          },
        ];
        const orderedOpts = getModePolicy(S).declarativeForecast
          ? shuffleDeterministic(rawOpts, S.seed, (S.stage + 1) * 131 + 17)
          : rawOpts;
        m.pendingGlossaryChoice = {
          id: m.glossaryChoiceId,
          speaker: 'matt',
          emotion: 'explain',
          titleKey: 'glossary_choice_cart_title',
          promptKey: isCart(S) ? 'couponInvalidRule' : 'glossary_choice_cart_prompt',
          options: orderedOpts,
        };
      } else {
        maybeTriggerMidStageEvent(S, id);
      }
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_grill_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'alreadyGrilled', msg('stamp_already_grilled'), {
        consequence: msg('notice_already_grilled_docs'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_already_grilled_docs'),
      });
    }
    checkLossCause(S);
    return;
  }

  if (id === 'grill-me') {
    if (m.externalUnknown && !m.researched) {
      pushStackBlock(S, { kind: 'noise', msgKey: m.offRepo ? 'stack_grill_no_facts' : 'stack_grill_no_api', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - damageAmount(S, 14), 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'needResearch', msg('stamp_need_research'), {
        consequence: msg('notice_need_research_grill_me'),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_need_research'),
      });
    } else if (!m.grilled && m.offRepo) {
      m.grilled = true;
      m.grillSource = 'stack';
      m.planningInWindow = true;
      S.trail.grillMeUsed += 1;
      pushStackBlock(S, { kind: 'grill', msgKey: 'stack_grill_me_off_repo', tokensK: cost, noise: false, ephemeral: true });
      if (isPitch(S)) {
        recordOutcome(S,id,true,'grillMeOffRepo',msg('stamp_grill_me_off_repo'),{
          consequence:msg('pitchPlan',{buyers:m.pitch.buyers,revenue:m.pitch.revenue}),
          speaker:'lena',emotion:'happy',bark:msg('pitchTable'),cascade:['grilling'],
        });
        return;
      }
      if (S.contextK > getEffectiveSmartMax(S)) m.noisySpec = true;
      if (!maybeCompleteOffRepo(S, id)) {
        recordOutcome(S, id, true, 'grillMeOffRepo', msg('stamp_grill_me_off_repo'), {
          consequence: msg('notice_grill_me_off_repo_next'),
          speaker: 'matt',
          emotion: 'approve',
          bark: msg('bark_grill_me_off_repo'),
          cascade: ['grilling'],
        });
      }
    } else if (!m.grilled) {
      m.grilled = true;
      m.grillSource = 'stack';
      m.planningInWindow = true;
      S.trail.grillMeUsed += 1;
      if (!S.shelf.glossary) S.trail.skippedGlossary = true;
      pushStackBlock(S, { kind: 'grill', msgKey: 'stack_grill_me', tokensK: cost, noise: false, ephemeral: true });
      if (S.contextK > getEffectiveSmartMax(S)) m.noisySpec = true;
      const hasGlossAlready = Boolean(S.shelf && S.shelf.glossary);
      recordOutcome(S, id, true, 'grillMeStackOnly', msg('stamp_grill_me_done'), {
        consequence: msg(hasGlossAlready ? 'notice_grill_me_has_gloss' : 'notice_grill_me_no_gloss'),
        speaker: 'matt',
        emotion: 'explain',
        bark: msg('bark_grill_me_done'),
        cascade: ['grilling'],
      });
      maybeTriggerMidStageEvent(S, id);
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_grill_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'alreadyGrilled', msg('stamp_already_grilled'), {
        consequence: msg('notice_already_grilled_me'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_already_grilled_me'),
      });
    }
    checkLossCause(S);
    return;
  }

  // --- /prototype (UI or state logic, model-invoked; Q3-A: works right after /handoff freely before OR after /wayfinder!) ---
  if (id === 'prototype') {
    if (!m.uiFog || m.prototyped) {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_proto_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'prototypeUnneeded', msg('stamp_proto_unneeded'), {
        consequence: msg('notice_proto_unneeded'),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg('bark_proto_unneeded'),
      });
    } else if (!m.handoffReady && !isCart(S)) {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_proto_no_handoff', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - damageAmount(S, 12), 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'needHandoffFirst', msg('stamp_need_handoff_first'), {
        consequence: msg('notice_need_handoff_first'),
        speaker: 'matt',
        emotion: 'explain',
        bark: msg('bark_need_handoff_first'),
      });
    } else {
      if (isCart(S)) recordCouponTrial(S, act.target);
      m.prototyped = true;
      m.handoffReady = false;
      m.planningInWindow = true;
      S.shelf.prototypeBranch = true;
      pushStackBlock(S, { kind: 'task', msgKey: 'stack_proto_done', tokensK: cost, noise: false });
      recordOutcome(S, id, true, 'prototypeDone', msg('stamp_proto_done'), {
        consequence: msg(isCart(S) ? 'couponDecision' : m.scenarioId === 'cart-oneclick-ui' ? 'cartPrototype' : 'notice_proto_done'),
        speaker: 'lena',
        emotion: 'happy',
        bark: msg(isCart(S) ? 'couponLenaRule' : 'bark_proto_done'),
        cascade: ['prototype'],
      });
    }
    checkLossCause(S);
    return;
  }

  // --- Gate Checks Before Planning & Build ---
  const blocker = firstBlocker(m, id);
  if (blocker) {
    if ((id === 'implement' || id === 'implement-spec') && tryCampaignTddSeamsIntercept(S, id, hCost, 'build')) {
      return;
    }
    pushStackBlock(S, { kind: 'noise', msgKey: 'stack_premature_step', tokensK: cost, noise: true });
    const { dmg } = resolveBuildFailureDamage(S, blocker.dmg, id);
    S.repoHealth = clamp(S.repoHealth - dmg, 0, S.maxRepoHealth);
    const blockerParams = blocker.notice === 'misalignment'
      ? { conflict: domainConflictParam(S, 'missing_glossary') }
      : undefined;
    recordOutcome(S, id, false, blocker.notice, msg(blocker.stampKey), {
      consequence: msg(checkoutSpecPrerequisite(S, id, blocker.notice) || blocker.consequenceKey, blockerParams),
      speaker: blocker.speaker || 'matt',
      emotion: blocker.emotion || 'skeptic',
      bark: msg(blocker.barkKey),
    });
    checkLossCause(S, blocker.cause || 'repoHealth');
    return;
  }

  // --- /to-spec & /to-tickets ---
  if (id === 'to-spec') {
    if (isCart(S) && m.cart?.rule && !m.specDone) {
      m.specCompacted = Boolean(m.windowCompacted);
      m.planningInWindow = true;
      pushStackBlock(S,{kind:'spec',msgKey:'stack_spec_done',tokensK:cost});
      if (S.contextK > getEffectiveSmartMax(S)) m.noisySpec = true;
      const key = writeCouponSpec(S,act.target);
      recordOutcome(S,id,true,m.specDone ? 'specDone' : 'couponConflict',msg(m.specDone ? 'stamp_spec_done' : 'couponClarify'),{
        consequence:msg(key),speaker:'bot',emotion:'focus',bark:msg('couponLenaRule'),
      });
    } else if (m.multiTicket && !m.specDone) {
      m.specDone = true;
      m.specCompacted = Boolean(m.windowCompacted);
      m.planningInWindow = true;
      S.shelf.spec = true;
      pushStackBlock(S, { kind: 'spec', msgKey: 'stack_spec_done', tokensK: cost, noise: false });
      if (S.contextK > getEffectiveSmartMax(S)) m.noisySpec = true;
      const specBarkKeys = ['bark_spec_0', 'bark_spec_1', 'bark_spec_2'];
      recordOutcome(S, id, true, 'specDone', msg('stamp_spec_done'), {
        consequence: msg(S.project && m.noisySpec ? 'specNoiseSaved' : 'notice_spec_done'),
        speaker: 'matt',
        emotion: 'approve',
        bark: msg(specBarkKeys[(S.stage + S.turn) % specBarkKeys.length]),
      });
      maybeTriggerMidStageEvent(S, id);
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_spec_extra', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - 6, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'specUnneeded', msg('stamp_spec_unneeded'), {
        consequence: msg(m.offRepo ? 'notice_spec_unneeded_off_repo' : (m.ticketsDone ? 'specAlreadySliced' : m.specDone ? 'notice_spec_unneeded_done' : 'notice_spec_unneeded_single')),
        speaker: 'matt',
        emotion: 'calm',
        bark: msg(m.ticketsDone ? 'specAlreadyBark' : 'bark_spec_unneeded'),
      });
    }
    checkLossCause(S);
    return;
  }

  if (id === 'to-tickets') {
    if (m.multiTicket && m.specDone && !m.ticketsDone) {
      m.ticketsDone = true;
      if (S.project) {
        const planned = graphFor(m);
        if (planned) {
          m.graph = planned;
          m.graphVersion = m.release?(m.graphVersion || 0)+1:1;
          m.ticketsTotal = planned.nodes.length;
          m.ticketsRemaining = m.ticketsTotal - planned.jobs.length;
        }
      }
      m.planningInWindow = true;
      S.shelf.tickets = true;
      S.shelf.ticketsTotal = m.ticketsTotal;
      S.shelf.ticketsDoneCount = m.graph?.jobs.length || 0;
      pushStackBlock(S, { kind: 'tickets', msgKey: 'stack_tickets_graph', msgParams: { count: { unit: 'ticket', n: m.ticketsTotal } }, tokensK: cost, noise: false });
      if (S.contextK > getEffectiveSmartMax(S)) m.noisySpec = true;
      const isDecoy = m.denisDecoy === 'triage-own-tickets';
      const decoyBarkKeys = ['bark_tickets_decoy_0', 'bark_tickets_decoy_1', 'bark_tickets_decoy_2'];
      const cleanBarkKeys = ['bark_tickets_clean_0', 'bark_tickets_clean_1', 'bark_tickets_clean_2'];
      const barkKey = isDecoy
        ? decoyBarkKeys[(S.stage + S.turn) % decoyBarkKeys.length]
        : cleanBarkKeys[(S.stage + S.turn) % cleanBarkKeys.length];
      recordOutcome(S, id, true, 'ticketsDone', msg('stamp_tickets_done'), {
        consequence: msg(S.project && m.num>=4 ? 'graphChoose' : !legalActionIds(S).includes('implement-spec') ? (manualBuild(S) ? 'ticketsSerial' : 'ticketsSerialRule') : isDecoy ? 'notice_tickets_done_decoy' : 'notice_tickets_done'),
        speaker: isDecoy ? 'denis' : 'bot',
        emotion: isDecoy ? 'cocky' : 'smart',
        bark: msg(barkKey),
      });
      maybeTriggerMidStageEvent(S, id);
    } else {
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_tickets_no_spec', tokensK: cost, noise: true });
      S.repoHealth = clamp(S.repoHealth - damageAmount(S, 14), 0, S.maxRepoHealth);
      recordOutcome(S, id, false, m.ticketsDone ? 'ticketsRepeated' : 'needSpecFirst', msg(m.ticketsDone ? 'specAlreadyBark' : 'stamp_need_spec_first'), {
        consequence: msg(m.ticketsDone ? 'specAlreadySliced' : 'notice_need_spec_first', { conflict: domainConflictParam(S, 'no_spec') }),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg(m.ticketsDone ? 'specAlreadyBark' : 'bark_need_spec_first'),
      });
    }
    checkLossCause(S);
    return;
  }

  // Human wall blocks final build until /wizard
  if (m.humanWall && !m.wizardDone) {
    if ((id === 'implement' || id === 'implement-spec') && tryCampaignTddSeamsIntercept(S, id, hCost, 'build')) {
      return;
    }
    pushStackBlock(S, { kind: 'noise', msgKey: 'stack_wall_no_wizard', tokensK: cost, noise: true });
    const { dmg } = resolveBuildFailureDamage(S, 16, id);
    S.repoHealth = clamp(S.repoHealth - dmg, 0, S.maxRepoHealth);
    recordOutcome(S, id, false, 'needWizard', msg('stamp_need_wizard'), {
      consequence: msg('notice_need_wizard'),
      speaker: 'bot',
      emotion: 'strained',
      bark: msg('bark_need_wizard'),
    });
    checkLossCause(S);
    return;
  }

  // --- Dilemma 4 & Dilemma 2: /implement-spec vs /implement ---
  if (id === 'implement-spec') {
    if (isSingleTicketFanoutBlockedV2(S, id)) {
      return;
    }
    if (!m.multiTicket) {
      if (tryCampaignTddSeamsIntercept(S, id, hCost, 'build')) return;
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_fanout_single', tokensK: cost, noise: true });
      const { dmg, shielded } = resolveBuildFailureDamage(S, 12, id);
      S.repoHealth = clamp(S.repoHealth - dmg, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'useImplementForSingle', msg(shielded ? 'stamp_use_implement_single_shield' : 'stamp_use_implement_single'), {
        consequence: shielded
          ? guardrailInterceptMsg(S, 'tdd_seams', 'notice_guardrail_intercept_build', msg('notice_use_implement_single_shield'))
          : msg('notice_use_implement_single'),
        speaker: 'matt',
        emotion: 'explain',
        bark: msg(shielded ? 'bark_use_implement_single_shield' : 'bark_use_implement_single'),
      });
      checkLossCause(S);
      return;
    }
    if (!m.ticketsDone) {
      if (tryCampaignTddSeamsIntercept(S, id, hCost, 'build')) return;
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_build_no_tickets', tokensK: cost, noise: true });
      const { dmg, shielded } = resolveBuildFailureDamage(S, 16, id);
      S.repoHealth = clamp(S.repoHealth - dmg, 0, S.maxRepoHealth);
      recordOutcome(S, id, false, 'needTicketsFirst', msg(shielded ? 'stamp_need_tickets_first_shield' : 'stamp_need_tickets_first'), {
        consequence: shielded
          ? guardrailInterceptMsg(S, 'tdd_seams', 'notice_guardrail_intercept_build', msg('notice_need_tickets_first_shield', { conflict: domainConflictParam(S, 'no_spec') }))
          : msg('notice_need_tickets_first', { conflict: domainConflictParam(S, 'no_spec') }),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg(shielded ? 'bark_need_tickets_first_shield' : 'bark_need_tickets_first'),
      });
      checkLossCause(S);
      return;
    }

    const preBuildContextK = S.contextK;
    const isIndependentGlossary = getModePolicy(S).independentGlossaryCheck;
    const risk = isIndependentGlossary
      ? getReviewRisk(S, id, { ignoreGlossaryMismatch: true })
      : getReviewRisk(S, id);
    const afterBuildK = preBuildContextK + Math.max(0, Math.round(cost));
    const rollTurn = isIndependentGlossary ? (S.turn - (m.glossaryFixTurnShift || 0)) : S.turn;
    const reviewRoll = deterministicFloat(S.seed, S.stage, rollTurn, afterBuildK);
    const interceptedReviewChip = (risk === 0 || reviewRoll >= risk / 100)
      ? getReviewInterceptChip(S, id, risk, reviewRoll)
      : null;
    // In ship_week_v2 (K7), /implement-spec runs subagents in clean 0k windows so parent Risk Zone (100-145k) is NOT a riskyBuild (>145k already triggers Tornado).
    const risky = getModePolicy(S).focusedTable
      ? false
      : (preBuildContextK + cost > getEffectiveSmartMax(S));
    pushStackBlock(S, { kind: 'subagent', msgKey: 'stack_implement_spec', tokensK: cost, noise: false });

    const buildMeta = {
      subagents: 3,
      baseScore: 52,
      diffBonus: 8,
      riskyBuild: risky,
      multiTicketTicketOnly: false,
    };

    if (isIndependentGlossary) {
      const glossaryReady = Boolean(m.glossaryWordingReadyForProof);
      const glossaryMismatch = Boolean(glossaryReady && ambiguousCoupon(S));
      const glossaryProofClean = Boolean(glossaryReady && !glossaryMismatch && (isCart(S) || S.shelf.glossaryWording === 'precise'));
      if (glossaryReady) {
        m.glossaryWordingReadyForProof = false;
        if (glossaryMismatch) m.glossaryProofResult = 'mismatch';
        else if (glossaryProofClean) m.glossaryProofResult = 'clean';
      }
      const independentTriggered = risk > 0 && reviewRoll < risk / 100;
      const campaignInterceptMsg = !independentTriggered && interceptedReviewChip
        ? buildCampaignReviewInterceptMsg(S, interceptedReviewChip, id, buildMeta)
        : null;
      if (glossaryMismatch && independentTriggered) {
        openReviewDefectChoice(S, id, buildMeta, { glossaryMismatch: true });
        return;
      }
      if (glossaryMismatch) {
        openGlossaryMismatchChoice(S, id, buildMeta, { interceptMsg: campaignInterceptMsg });
        return;
      }
      if (independentTriggered) {
        openReviewDefectChoice(S, id, buildMeta, { glossaryProofClean });
        return;
      }
      completeMissionRelease(S, id, {
        ...buildMeta,
        reviewClean: true,
      });
      if (glossaryProofClean && campaignInterceptMsg) {
        S.lastConsequence = msg('notice_glossary_and_guardrail_v2', {
          glossary: msg(getModePolicy(S).hasRankAndScore ? 'notice_glossary_proof_clean' : 'notice_glossary_proof_clean_v2'),
          guardrail: campaignInterceptMsg,
        });
      } else if (glossaryProofClean) {
        S.lastConsequence = msg(getModePolicy(S).hasRankAndScore ? 'notice_glossary_proof_clean' : 'notice_glossary_proof_clean_v2');
      } else if (interceptedReviewChip) {
        S.lastConsequence = campaignInterceptMsg || guardrailInterceptMsg(S, interceptedReviewChip, 'notice_guardrail_intercept_review', S.lastConsequence);
      }
      checkLossCause(S);
      return;
    }

    let glossaryProofClean = false;
    if (m.glossaryWordingReadyForProof) {
      m.glossaryWordingReadyForProof = false;
      if (S.shelf.glossaryWording === 'vague' && !m.reviewBouncedOnce) {
        m.glossaryProofResult = 'mismatch';
        openGlossaryMismatchChoice(S, id, buildMeta);
        return;
      }
      if (S.shelf.glossaryWording === 'precise') {
        m.glossaryProofResult = 'clean';
        glossaryProofClean = true;
        if (getModePolicy(S).hasRankAndScore) S.score += 10;
      }
    }

    if (risk > 0 && reviewRoll < risk / 100) {
      openReviewDefectChoice(S, id, buildMeta);
      return;
    }

    completeMissionRelease(S, id, {
      ...buildMeta,
      reviewClean: true,
    });
    if (glossaryProofClean) {
      S.lastConsequence = msg(getModePolicy(S).hasRankAndScore ? 'notice_glossary_proof_clean' : 'notice_glossary_proof_clean_v2');
    } else if (interceptedReviewChip) {
      S.lastConsequence = guardrailInterceptMsg(S, interceptedReviewChip, 'notice_guardrail_intercept_review', S.lastConsequence);
    }
    checkLossCause(S);
    return;
  }

  if (id === 'implement') {
    if (m.multiTicket && !m.ticketsDone) {
      if (tryCampaignTddSeamsIntercept(S, id, hCost, 'build')) return;
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_code_no_tickets', tokensK: cost, noise: true });
      const { dmg, shielded } = resolveBuildFailureDamage(S, 16, id);
      applyRepoDamage(S, dmg);
      recordOutcome(S, id, false, 'needSpecAndTickets', msg(shielded ? 'stamp_need_spec_and_tickets_shield' : 'stamp_need_spec_and_tickets'), {
        consequence: shielded
          ? guardrailInterceptMsg(S, 'tdd_seams', 'notice_guardrail_intercept_build', msg('notice_need_spec_and_tickets_shield', { conflict: domainConflictParam(S, 'no_spec') }))
          : msg('notice_need_spec_and_tickets', { conflict: domainConflictParam(S, 'no_spec') }),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg(shielded ? 'bark_need_spec_and_tickets_shield' : 'bark_need_spec_and_tickets'),
      });
      checkLossCause(S);
      return;
    }

    if (m.multiTicket && m.implementDirtyInWindow && !manualBuild(S)) {
      if (tryCampaignTddSeamsIntercept(S, id, hCost, 'build')) return;
      pushStackBlock(S, { kind: 'noise', msgKey: 'stack_dirty_ticket', tokensK: cost, noise: true });
      const { dmg, shielded } = resolveBuildFailureDamage(S, 14, id);
      applyRepoDamage(S, dmg);
      recordOutcome(S, id, false, 'needClearBetweenTickets', msg(shielded ? 'stamp_need_clear_between_tickets_shield' : 'stamp_need_clear_between_tickets'), {
        consequence: shielded
          ? guardrailInterceptMsg(S, 'tdd_seams', 'notice_guardrail_intercept_build', msg('notice_need_clear_between_tickets_shield', { conflict: domainConflictParam(S, 'dirty_tickets') }))
          : msg('notice_need_clear_between_tickets', { conflict: domainConflictParam(S, 'dirty_tickets') }),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg(shielded ? 'bark_need_clear_between_tickets_shield' : 'bark_need_clear_between_tickets'),
      });
      checkLossCause(S);
      return;
    }

    const preBuildContextK = S.contextK;
    const isIndependentGlossary = getModePolicy(S).independentGlossaryCheck;
    const risk = isIndependentGlossary
      ? getReviewRisk(S, id, { ignoreGlossaryMismatch: true })
      : getReviewRisk(S, id);
    const afterBuildK = preBuildContextK + Math.max(0, Math.round(cost));
    const rollTurn = isIndependentGlossary ? (S.turn - (m.glossaryFixTurnShift || 0)) : S.turn;
    const reviewRoll = deterministicFloat(S.seed, S.stage, rollTurn, afterBuildK);
    const interceptedReviewChip = (risk === 0 || reviewRoll >= risk / 100)
      ? getReviewInterceptChip(S, id, risk, reviewRoll)
      : null;
    const risky = preBuildContextK + cost > getEffectiveSmartMax(S);
    pushStackBlock(S, { kind: 'task', msgKey: 'stack_implement', tokensK: cost, noise: false });

    const ticketOnly = Boolean(m.multiTicket && m.ticketsRemaining > 1);
    const buildMeta = {
      subagents: 1,
      baseScore: m.multiTicket ? 42 : 46,
      diffBonus: 6,
      riskyBuild: risky,
      multiTicketTicketOnly: ticketOnly,
    };

    if (isIndependentGlossary) {
      const glossaryReady = Boolean(m.glossaryWordingReadyForProof);
      const glossaryMismatch = Boolean(glossaryReady && ambiguousCoupon(S));
      const glossaryProofClean = Boolean(glossaryReady && !glossaryMismatch && (isCart(S) || S.shelf.glossaryWording === 'precise'));
      if (glossaryReady) {
        m.glossaryWordingReadyForProof = false;
        if (glossaryMismatch) m.glossaryProofResult = 'mismatch';
        else if (glossaryProofClean) m.glossaryProofResult = 'clean';
      }
      const independentTriggered = risk > 0 && reviewRoll < risk / 100;
      const campaignInterceptMsg = !independentTriggered && interceptedReviewChip
        ? buildCampaignReviewInterceptMsg(S, interceptedReviewChip, id, buildMeta)
        : null;
      if (glossaryMismatch && independentTriggered) {
        openReviewDefectChoice(S, id, buildMeta, { glossaryMismatch: true });
        return;
      }
      if (glossaryMismatch) {
        openGlossaryMismatchChoice(S, id, buildMeta, { interceptMsg: campaignInterceptMsg });
        return;
      }
      if (independentTriggered) {
        openReviewDefectChoice(S, id, buildMeta, { glossaryProofClean });
        return;
      }
      const resolvedIntercept = interceptedReviewChip
        ? (campaignInterceptMsg || guardrailInterceptMsg(S, interceptedReviewChip, 'notice_guardrail_intercept_review', null))
        : null;
      const glossaryCleanMsg = glossaryProofClean
        ? msg(getModePolicy(S).hasRankAndScore ? 'notice_glossary_proof_clean' : 'notice_glossary_proof_clean_v2')
        : null;
      finishPendingBuild(S, id, buildMeta, {
        reviewClean: true,
        overrideConsequence: glossaryCleanMsg && resolvedIntercept
          ? msg('notice_glossary_and_guardrail_v2', { glossary: glossaryCleanMsg, guardrail: resolvedIntercept })
          : (glossaryCleanMsg || resolvedIntercept),
      });
      checkLossCause(S);
      return;
    }

    let glossaryProofClean = false;
    if (m.glossaryWordingReadyForProof) {
      m.glossaryWordingReadyForProof = false;
      if (S.shelf.glossaryWording === 'vague' && !m.reviewBouncedOnce) {
        m.glossaryProofResult = 'mismatch';
        openGlossaryMismatchChoice(S, id, buildMeta);
        return;
      }
      if (S.shelf.glossaryWording === 'precise') {
        m.glossaryProofResult = 'clean';
        glossaryProofClean = true;
        if (getModePolicy(S).hasRankAndScore) S.score += 10;
      }
    }

    if (risk > 0 && reviewRoll < risk / 100) {
      openReviewDefectChoice(S, id, buildMeta);
      return;
    }

    finishPendingBuild(S, id, buildMeta, {
      reviewClean: true,
      overrideConsequence: !glossaryProofClean && interceptedReviewChip
        ? guardrailInterceptMsg(S, interceptedReviewChip, 'notice_guardrail_intercept_review', null)
        : null,
    });
    if (glossaryProofClean) {
      S.lastConsequence = msg(getModePolicy(S).hasRankAndScore ? 'notice_glossary_proof_clean' : 'notice_glossary_proof_clean_v2');
    }
    checkLossCause(S);
  }
}

function handleUnfixableReviewDeadline(S, actionId, fixHours) {
  const m = S.mission;
  const hadHours = Math.max(0, S.hoursLeft || 0);
  m.pendingReviewChoice = null;
  m.activeMidEvent = null;
  S.hoursLeft = 0;
  recordOutcome(S, actionId, false, 'reviewFixDeadline', msg('stamp_review_fix_deadline'), {
    consequence: msg(isReceipt(S) && actionId==='implement-spec' ? 'refundDeadline' : 'notice_review_fix_deadline', {
      need: { unit: 'hour', n: fixHours },
      left: { unit: 'hour', n: hadHours },
    }),
    speaker: 'matt',
    emotion: 'skeptic',
    bark: msg('bark_review_fix_deadline'),
    cascade: ['code-review'],
  });
  S.lastCause = 'deadline';
  syncMirrors(S);
}

function openGlossaryMismatchChoice(S, actionId, sourceMeta, opts = {}) {
  const m = S.mission;
  const policy = getModePolicy(S);
  m.stageReviewBounced = true;
  m.stageGlossaryMismatch = true;
  S.trail.reviewBounces += 1;
  S.trail.glossaryBounced = true;
  const fixHours = GLOSSARY_FIX_HOURS;
  if (!policy.allowReviewPush && S.hoursLeft < fixHours) {
    handleUnfixableReviewDeadline(S, actionId, fixHours);
    return;
  }
  const hasGuardrailNote = Boolean(opts && opts.interceptMsg);
  const textKey = hasGuardrailNote ? 'glossary_proof_mismatch_with_guardrail_text' : 'glossary_proof_mismatch_text';
  const textParams = hasGuardrailNote
    ? { hours: { unit: 'hour', n: fixHours }, guardrail: opts.interceptMsg }
    : { hours: { unit: 'hour', n: fixHours } };
  m.pendingReviewChoice = {
    id: 'glossary_mismatch',
    vector: 'Standards',
    titleKey: 'glossary_proof_mismatch_title',
    speaker: 'matt',
    emotion: 'skeptic',
    textKey,
    textParams,
    barkKey: 'glossary_proof_mismatch_bark',
    fixHours,
    setsReviewBouncedOnce: !policy.independentGlossaryCheck,
    pushDamage: 12,
    sourceAction: actionId,
    sourceMeta,
  };
  m.activeMidEvent = {
    id: 'glossary_mismatch',
    vector: 'Standards',
    speaker: 'matt',
    emotion: 'skeptic',
    titleKey: 'glossary_proof_mismatch_title',
    textKey,
    textParams,
    barkKey: 'glossary_proof_mismatch_bark',
  };
  recordOutcome(S, actionId, true, 'reviewDefectChoice', msg('stamp_glossary_mismatch'), {
    consequence: msg(textKey, textParams),
    speaker: 'matt',
    emotion: 'skeptic',
    bark: msg('glossary_proof_mismatch_bark'),
    cascade: ['code-review'],
  });
}

function openReviewDefectChoice(S, actionId, sourceMeta, opts = {}) {
  const m = S.mission;
  const policy = getModePolicy(S);
  const isV2 = policy.focusedTable;
  m.stageReviewBounced = true;
  S.trail.reviewBounces += 1;
  const isStandards = classifyReviewDefect(S, actionId, sourceMeta) === 'standards';
  m.stageReviewSource = actionId;
  m.stageReviewVector = isStandards ? 'standards' : 'spec';
  m.stageReviewBounces = (Number(m.stageReviewBounces) || 0) + 1;
  if (opts.glossaryMismatch) {
    m.stageGlossaryMismatch = true;
    if (S.trail) S.trail.glossaryBounced = true;
  }
  const template = isStandards ? MID_STAGE_EVENTS.review_defect_standards : MID_STAGE_EVENTS.review_defect_spec;

  let fixHours;
  let independentFixHours = null;
  let doubleReviewDiscounted = false;
  let specFanoutIntercepted = false;
  if (isV2) {
    if (actionId === 'implement-spec') {
      if (hasChip(S, 'spec_fanout') && consumeSynergyUse(S, 'spec_fanout')) {
        recordGuardrailIntercept(S, 'spec_fanout', 1);
        independentFixHours = integrationFix(m,true);
        specFanoutIntercepted = true;
      } else {
        independentFixHours = integrationFix(m,false);
      }
    } else if (actionId === 'diagnose') {
      independentFixHours = DIAGNOSE_FIX_HOURS;
    } else if (isStandards) {
      independentFixHours = 1;
    } else if (
      actionId === 'implement'
      && m.noisySpec
      && !(sourceMeta && sourceMeta.riskyBuild)
      && hasChip(S, 'spec_fanout')
      && consumeSynergyUse(S, 'spec_fanout')
    ) {
      recordGuardrailIntercept(S, 'spec_fanout', 1);
      independentFixHours = 1;
      specFanoutIntercepted = true;
    } else {
      independentFixHours = 2;
    }
    fixHours = (opts.glossaryMismatch ? GLOSSARY_FIX_HOURS : 0) + independentFixHours;
  } else {
    fixHours = actionId === 'implement-spec' ? 2 : (m.windowCompacted ? 2 : 1);
    if (m.strictReview) fixHours += 1;
    if (hasChip(S, 'double_review') && getSynergyUsesLeft(S, 'double_review') > 0 && fixHours > 0) {
      fixHours = Math.max(0, fixHours - 1);
      doubleReviewDiscounted = true;
    }
  }

  if (!m.release && !policy.allowReviewPush && S.hoursLeft < fixHours) {
    handleUnfixableReviewDeadline(S, actionId, fixHours);
    return;
  }

  const basePush = actionId === 'implement-spec' ? 20 : 14;
  let pushDamage = damageAmount(S, basePush);
  if (m.strictReview) pushDamage = Math.round(pushDamage * 1.5);
  const vectorKey = isStandards ? 'review_vector_standards' : 'review_vector_spec';
  let titleKey = isStandards ? 'review_defect_standards_title' : 'review_defect_spec_title';
  const textParams = {
    hours: { unit: 'hour', n: fixHours },
    conflict: domainConflictParam(S, isStandards ? 'review_standards' : 'review_spec'),
  };
  let textKey;
  let barkKey;
  if (isV2 && opts.glossaryMismatch) {
    titleKey = 'review_defect_combined_title';
    textKey = isStandards
      ? 'review_defect_combined_standards_text'
      : (specFanoutIntercepted ? 'review_defect_combined_cut_text' : 'review_defect_combined_text');
    barkKey = 'review_defect_combined_bark';
  } else if (m.release) {
    titleKey='relFailed';
    textKey='relBlock_integration';
    barkKey='relFailed';
  } else if (isReceipt(S) && actionId === 'implement-spec') {
    titleKey = 'refundLocal';
    textKey = 'refundFix';
    barkKey = 'refundCount';
  } else if (isV2 && actionId === 'implement-spec') {
    titleKey = 'review_defect_d4_conflict_title';
    textKey = specFanoutIntercepted ? 'review_defect_d4_conflict_cut_text' : 'review_defect_d4_conflict_text';
    barkKey = 'review_defect_d4_conflict_bark';
  } else if (isV2 && actionId === 'diagnose') {
    titleKey = S.project ? 'raceAgain' : 'review_defect_diagnose_title';
    textKey = S.project ? 'projectDiagnosisReview' : 'review_defect_diagnose_text';
    barkKey = 'review_defect_diagnose_bark';
  } else if (isV2 && specFanoutIntercepted) {
    textKey = 'review_defect_spec_contract_cut_text';
    barkKey = 'review_defect_spec_bark';
  } else if (isStandards) {
    const debtCause = Boolean(S.shelf && S.shelf.glossary && getDebtTaxK(S) > 0);
    textKey = debtCause ? 'review_defect_standards_debt_text' : 'review_defect_standards_text';
    barkKey = debtCause ? 'review_defect_standards_debt_bark' : 'review_defect_standards_bark';
  } else {
    const windowNoisy = Boolean(
      (sourceMeta && sourceMeta.riskyBuild)
      || m.windowCompacted
      || m.noisySpec
      || (actionId === 'implement-spec' && m.specCompacted),
    );
    const hasTsIgnore = Boolean(S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_ts_ignore'));
    if (windowNoisy) {
      textKey = 'review_defect_spec_text';
      barkKey = 'review_defect_spec_bark';
    } else if (hasTsIgnore) {
      textKey = 'review_defect_spec_ts_ignore_text';
      barkKey = 'review_defect_spec_ts_ignore_bark';
    } else {
      textKey = 'review_defect_spec_fragile_text';
      barkKey = 'review_defect_spec_fragile_bark';
    }
  }

  m.pendingReviewChoice = {
    id: opts.glossaryMismatch ? 'review_defect_combined' : 'review_defect',
    vector: template.vector,
    titleKey,
    speaker: template.speaker,
    emotion: template.emotion,
    textKey,
    textParams,
    barkKey,
    fixHours,
    setsReviewBouncedOnce: true,
    glossaryProofClean: Boolean(opts.glossaryProofClean),
    glossaryMismatch: Boolean(opts.glossaryMismatch),
    doubleReviewDiscounted,
    pushDamage,
    sourceAction: actionId,
    sourceMeta,
  };
  m.activeMidEvent = {
    id: template.id,
    vector: template.vector,
    speaker: template.speaker,
    emotion: template.emotion,
    titleKey,
    textKey,
    textParams,
    barkKey,
    glossaryProofClean: Boolean(opts.glossaryProofClean),
  };

  recordOutcome(S, actionId, true, 'reviewDefectChoice', msg('stamp_review_defect', { vector: { key: vectorKey, upper: true } }), {
    consequence: msg(textKey, textParams),
    speaker: template.speaker,
    emotion: template.emotion,
    bark: msg(barkKey),
    cascade: ['code-review'],
  });
}

function resolveWayfinderBranch(S, wf, branch, cost, actionId = 'wayfinder') {
  const m = S.mission;
  if (!Array.isArray(wf.decisionsSoFar)) wf.decisionsSoFar = [];
  if (!Array.isArray(wf.fogOfWar)) wf.fogOfWar = [];
  if (!Array.isArray(wf.outOfScope)) wf.outOfScope = [];

  let fogSavedHours = 0;
  let graduatedFogDesc = null;

  if (branch) {
    branch.resolved = true;
    branch.status = 'resolved';
    wf.resolved += 1;
    wf.decisionsSoFar.push({
      id: branch.id,
      type: branch.type || 'task',
      ...(branch.titleKey ? { titleKey: branch.titleKey, ...(branch.titleParams ? { titleParams: branch.titleParams } : {}) } : { title: branch.title || '' }),
      ...(branch.outcomeKey ? { outcomeKey: branch.outcomeKey } : (branch.titleKey ? { outcomeKey: `${branch.titleKey}_out` } : {})),
      autoResolved: false,
    });
    if (branch.fogId) {
      const fogItem = wf.fogOfWar.find((f) => f.id === branch.fogId && f.status === 'fog');
      if (fogItem) {
        fogItem.status = 'out_of_scope';
        const saved = S.project ? 0 : Math.max(1, Number(fogItem.hoursSaved || 1));
        fogSavedHours = saved;
        S.hoursLeft += saved;
        wf.hoursSavedTotal = (wf.hoursSavedTotal || 0) + saved;
        wf.outOfScope.push({
          id: fogItem.id,
          ...(fogItem.titleKey ? { titleKey: fogItem.titleKey } : { title: fogItem.title || '' }),
          fromFog: true,
          hoursSaved: saved,
        });
        graduatedFogDesc = fogItem.titleKey ? msg(fogItem.titleKey) : { raw: fogItem.title || '' };
      }
    }
  }

  const nextTitleDesc = branch
    ? (branch.titleKey ? msg(branch.titleKey, branch.titleParams) : { raw: branch.title || '' })
    : msg('stack_wayfinder_branch_fallback');
  m.wayfinderJustWorkedInWindow = true;
  pushStackBlock(S, {
    kind: 'grill',
    msgKey: 'stack_wayfinder_decision',
    msgParams: { title: nextTitleDesc },
    tokensK: cost,
    noise: false,
  });

  if (wf.resolved >= wf.total) {
    m.wayfound = true;
    m.grilled = true;
    m.grillSource = 'shelf';
    m.wayfinderJustWorkedInWindow = false;
    m.planningInWindow = true;
    const otherBlocker = firstBlocker(m);
    const destMsg = otherBlocker
      ? msg('notice_wayfinder_cleared_blocker', { blocker: { key: otherBlocker.blockerNameKey } })
      : (fogSavedHours > 0
        ? msg(wf.destination === 'inplace' ? 'notice_wayfinder_cleared_inplace_fog' : 'notice_wayfinder_cleared_spec_fog', {
            saved: { unit: 'hour', n: fogSavedHours },
          })
        : msg(wf.destination === 'inplace' ? 'notice_wayfinder_cleared_inplace' : 'notice_wayfinder_cleared_spec'));
    recordOutcome(S, actionId, true, 'wayfinderCleared', msg('stamp_wayfinder_cleared'), {
      consequence: destMsg,
      speaker: 'matt',
      emotion: 'approve',
      bark: msg(otherBlocker ? 'bark_wayfinder_cleared_blocker' : 'bark_wayfinder_cleared'),
    });
  } else {
    const rem = wf.total - wf.resolved;
    const conseq = fogSavedHours > 0 && graduatedFogDesc
      ? msg('notice_wayfinder_ticket_done_fog', {
          title: nextTitleDesc,
          saved: { unit: 'hour', n: fogSavedHours },
          rem: { unit: 'branch', n: rem },
        })
      : msg('notice_wayfinder_ticket_done', { title: nextTitleDesc, rem: { unit: 'branch', n: rem } });
    recordOutcome(S, actionId, true, 'wayfinderTicketDone', msg('stamp_wayfinder_ticket_done', { resolved: wf.resolved, total: wf.total }), {
      consequence: conseq,
      speaker: 'bot',
      emotion: 'smart',
      bark: msg(fogSavedHours > 0 ? 'bark_wayfinder_fog_cleared' : 'bark_wayfinder_ticket_done'),
    });
  }
}

function finishPendingBuild(S, actionId, meta, { reviewClean = true, fixedReview = false, overrideStamp = '', overrideConsequence = null } = {}) {
  const m = S.mission;
  if (meta.multiTicketTicketOnly) {
    m.ticketsRemaining -= 1;
    m.implementDirtyInWindow = true;
    if (S.shelf.tickets) S.shelf.ticketsDoneCount += 1;
    if (meta.riskyBuild) {
      m.riskyBuild = true;
      S.trail.riskBuilds += 1;
      const riskHpLoss = hasChip(S, 'yolo_deploy') ? 10 : 5;
      if (hasChip(S, 'yolo_deploy')) markSynergyTriggered(S, 'yolo_deploy');
      applyRepoDamage(S, riskHpLoss);
    }
    if (getModePolicy(S).hasRepoHealth && S.repoHealth <= 0) {
      recordOutcome(S, actionId, false, 'riskZoneCollapseFatal', msg('stamp_risk_zone_collapse_fatal'), {
        consequence: msg('notice_risk_zone_collapse_fatal', { hp: hasChip(S, 'yolo_deploy') ? 10 : 5 }),
        speaker: 'matt',
        emotion: 'skeptic',
        bark: msg('bark_risk_zone_collapse_fatal'),
        cascade: ['tdd', 'code-review'],
        subagents: 1,
      });
      checkLossCause(S, 'repoHealth');
      return;
    }
    const doneNum = m.ticketsTotal - m.ticketsRemaining;
    const progress={done:doneNum,total:currentTickets(S)};
    let message=manualBuild(S)?'manualAdvice':'notice_ticket_done';
    if (S.project && m.scenarioId==='wh-storm-triage' && !m.triaged) message='queueReady';
    if (S.project && m.scenarioId==='pay-checkout-setup') message='paySuccessTest';
    recordOutcome(S, actionId, true, 'ticketDoneMoreLeft', overrideStamp || msg('stamp_ticket_done', progress), {
      consequence: overrideConsequence || msg(message, progress),
      speaker: 'bot',
      emotion: 'smart',
      bark: msg('bark_ticket_done', progress),
      cascade: ['tdd', 'code-review'],
      subagents: 1,
    });
    return;
  }

  if (actionId === 'diagnose') {
    m.bugFixed = true;
    m.redLoopBuilt = true;
  }

  completeMissionRelease(S, actionId, {
    subagents: meta.subagents,
    baseScore: meta.baseScore,
    diffBonus: meta.diffBonus,
    bugOnlyFinish: Boolean(meta.bugOnlyFinish),
    riskyBuild: meta.riskyBuild,
    reviewClean,
    fixedReview,
  });
  if (S.repoHealth > 0) {
    if (overrideStamp) {
      S.lastStamp = overrideStamp;
    }
    if (overrideConsequence) {
      S.lastConsequence = overrideConsequence;
    }
  }
}

function triggerTacticalTornado(S, actionId, attemptedCost) {
  S.trail.tornadoHits += 1;
  if (S.mission) S.mission.stageTornadoHits = (S.mission.stageTornadoHits || 0) + 1;
  const { dmg, shielded } = resolveBuildFailureDamage(S, 20, actionId);

  applyRepoDamage(S, dmg);
  const junkIdx = (S.turn + S.trail.tornadoHits) % TORNADO_JUNK_LABELS.length;
  const fillToCap = Math.max(10, ZONE_THRESHOLDS.HARD_CAP - S.contextK);
  pushStackBlock(S, {
    kind: 'tornado',
    msgKey: `stack_tornado_${junkIdx}`,
    tokensK: getModePolicy(S).focusedTable ? fillToCap : Math.min(attemptedCost, fillToCap),
    noise: true,
  });
  trimStackToCap(S, ZONE_THRESHOLDS.HARD_CAP);
  const legal = new Set(legalActionIds(S));
  const clearWipesPlan = Boolean(
    S.mission && S.mission.grilled && S.mission.grillSource === 'stack' && !(S.shelf && S.shelf.spec)
  );
  const compactSafe = legal.has('compact') && hasOpenWork(S) && hourCost(S, 'compact') < S.hoursLeft;
  const clearSafe = legal.has('clear') && !clearWipesPlan && hourCost(S, 'clear') < S.hoursLeft;
  const clearWipePlayable = legal.has('clear') && clearWipesPlan && hourCost(S, 'clear') < S.hoursLeft;
  const tornadoNoticeKey = shielded
    ? (compactSafe
      ? 'notice_tactical_tornado_shield'
      : (clearSafe
        ? 'notice_tactical_tornado_shield_early'
        : (clearWipePlayable ? 'notice_tactical_tornado_shield_wipe' : 'notice_tactical_tornado_shield_tight')))
    : (compactSafe
      ? 'notice_tactical_tornado'
      : (clearSafe
        ? 'notice_tactical_tornado_early'
        : (clearWipePlayable ? 'notice_tactical_tornado_wipe' : 'notice_tactical_tornado_tight')));
  recordOutcome(S, actionId, false, 'tacticalTornado', msg(shielded ? 'stamp_tactical_tornado_shield' : 'stamp_tactical_tornado'), {
    consequence: shielded
      ? guardrailInterceptMsg(S, 'tdd_seams', 'notice_guardrail_intercept_build', msg(tornadoNoticeKey))
      : msg(getModePolicy(S).hasRepoHealth ? tornadoNoticeKey : 'overloadCampaign'),
    speaker: shielded ? 'matt' : 'bot',
    emotion: shielded ? 'approve' : 'tornado',
    bark: msg(shielded ? 'synergy_tdd_seams_bark' : 'bark_tactical_tornado'),
    overflow: true,
    tornado: true,
  });
  checkLossCause(S, 'tornado');
}

function firstBlocker(m, actionId = null) {
  const allowPreloadedOwnTicket = Boolean(
    actionId === 'implement' && m.preloadedOwnTicket && (m.ticketsRemaining || 0) > 1,
  );
  if (m.backlogChaos && !m.triaged && !allowPreloadedOwnTicket) {
    return {
      notice: 'needTriage', required:'triage',
      stampKey: 'stamp_need_triage',
      blockerNameKey: 'blocker_name_need_triage',
      dmg: 14,
      speaker: 'matt',
      emotion: 'skeptic',
      barkKey: 'bark_need_triage',
      consequenceKey: 'notice_need_triage',
    };
  }
  if (m.bugActive && !m.bugFixed) {
    return {
      notice: 'needDiagnose', required:'diagnose',
      stampKey: 'stamp_need_diagnose',
      blockerNameKey: 'blocker_name_need_diagnose',
      dmg: 16,
      speaker: 'bot',
      emotion: 'strained',
      barkKey: 'bark_need_diagnose',
      consequenceKey: 'notice_need_diagnose',
    };
  }
  if (m.externalUnknown && !m.researched) {
    return {
      notice: 'needResearch', required:'research',
      stampKey: 'stamp_need_research',
      blockerNameKey: 'blocker_name_need_research',
      dmg: 16,
      speaker: 'bot',
      emotion: 'strained',
      barkKey: 'bark_need_research_bot',
      consequenceKey: 'notice_need_research',
    };
  }
  if (m.stakeholderBlocked && !m.questionnaireDone) {
    return {
      notice: 'needQuestionnaire', required:'questionnaire',
      stampKey: 'stamp_need_questionnaire',
      blockerNameKey: 'blocker_name_need_questionnaire',
      dmg: 16,
      speaker: 'lena',
      emotion: 'skeptic',
      barkKey: 'bark_need_questionnaire',
      consequenceKey: 'notice_need_questionnaire',
    };
  }
  if (m.epicScale && !m.wayfound) {
    return {
      notice: 'needWayfinder', required:'wayfinder',
      stampKey: 'stamp_need_wayfinder',
      blockerNameKey: 'blocker_name_need_wayfinder',
      dmg: 16,
      speaker: 'matt',
      emotion: 'skeptic',
      barkKey: 'bark_need_wayfinder',
      consequenceKey: 'notice_need_wayfinder',
    };
  }
  if (!m.grilled) {
    return {
      notice: 'misalignment', required:'grill',
      stampKey: 'stamp_misalignment',
      blockerNameKey: 'blocker_name_misalignment',
      dmg: 18,
      cause: 'misalignment',
      speaker: 'lena',
      emotion: 'skeptic',
      barkKey: 'bark_misalignment',
      consequenceKey: 'notice_misalignment',
    };
  }
  if (m.uiFog && !m.prototyped) {
    return {
      notice: 'uiFogBlocked', required:'prototype',
      stampKey: 'stamp_ui_fog_blocked',
      blockerNameKey: 'blocker_name_ui_fog_blocked',
      dmg: 14,
      speaker: 'lena',
      emotion: 'skeptic',
      barkKey: 'bark_ui_fog_blocked',
      consequenceKey: 'notice_ui_fog_blocked',
    };
  }
  if (m.uiFog && !m.prototypeReturned) {
    return {
      notice: 'needHandoffBack', required:'handoff',
      stampKey: 'stamp_need_handoff_back',
      blockerNameKey: 'blocker_name_need_handoff_back',
      dmg: 12,
      speaker: 'matt',
      emotion: 'explain',
      barkKey: 'bark_need_handoff_back',
      consequenceKey: 'notice_need_handoff_back',
    };
  }
  if (m.handoffExternal && !m.handoffExternalDone) {
    return {
      notice: 'needHandoffExternal', required:'handoff',
      stampKey: 'stamp_need_handoff_external',
      blockerNameKey: 'blocker_name_need_handoff_external',
      dmg: 12,
      speaker: 'matt',
      emotion: 'explain',
      barkKey: 'bark_need_handoff_external',
      consequenceKey: 'notice_need_handoff_external',
    };
  }
  return null;
}

// --- Public Observation & View Model ---

export function observe(S) {
  const m = S.mission;
  const wf = S.shelf.wayfinderMap;
  const noisyBlocks = (S.stack || []).filter((b) => b.noise && !b.jargon);
  const noisyK = noisyBlocks.reduce((sum, b) => sum + b.tokensK, 0);
  const heaviestNoiseK = noisyBlocks.reduce((mx, b) => Math.max(mx, b.tokensK), 0);
  const legal = legalActionIds(S);
  const legalMeta = {};
  for (const actId of legal) {
    legalMeta[actId] = {
      ...(getModePolicy(S).projectHistory && { forecast: campaignForecast(S, actId) }),
      hourCost: hourCost(S, actId),
      tokenCost: tokenCost(S, actId),
      reviewRisk: (actId === 'implement' || actId === 'implement-spec' || getModePolicy(S).projectHistory) ? getReviewRisk(S, actId) : 0,
      fixHours: (actId === 'review_fix' && m && m.pendingReviewChoice) ? m.pendingReviewChoice.fixHours : 0,
      pushDamage: (actId === 'review_push' && m && m.pendingReviewChoice) ? m.pendingReviewChoice.pushDamage : 0,
    };
  }
  const boss = (S.boss && S.boss.active)
    ? (() => {
      const isBossHardcore = Boolean(S.hardcoreQualified && S.settings && S.settings.hideBadgesFromAct1);
      const rawAtk = S.boss.currentAttack || BOSS_ATTACKS.find((a) => a.id === S.boss.currentAttackId) || null;
      const locAtk = rawAtk ? localizeBossAttack(rawAtk, 'en', { hideSpoilerBadges: isBossHardcore }) : null;
      const isDisguisedFeint = Boolean(isBossHardcore && rawAtk && rawAtk.isFeint);
      const publicAttackId = rawAtk ? (isDisguisedFeint ? 'disguised_attack' : rawAtk.id) : null;
      return {
        bossHp: S.boss.bossHp,
        bossMaxHp: S.boss.bossMaxHp,
        playerHp: S.boss.playerHp,
        playerMaxHp: S.boss.playerMaxHp,
        phase: S.boss.phase,
        round: S.boss.round,
        phase2Turns: S.boss.phase2Turns || 0,
        superCharge: S.boss.superCharge,
        lockedMoveId: S.boss.lockedMoveId,
        cdConflictsDone: S.boss.cdConflictsDone || 0,
        cdMax: S.boss.cdMax || 2,
        hideSpoilerBadges: isBossHardcore,
        currentAttackId: publicAttackId,
        currentAttack: rawAtk ? {
          id: publicAttackId,
          disguised: isDisguisedFeint,
          name: locAtk ? locAtk.name : '',
          badge: (locAtk && !isBossHardcore) ? locAtk.badge : '',
          telegraph: locAtk ? locAtk.telegraph : '',
          isCdTrap: Boolean(rawAtk.isCdTrap),
          dmg: rawAtk.dmg,
        } : null,
      };
    })()
    : null;
  return {
    mode: resolveMode(S),
    policy: getModePolicy(S),
    stage: S.stage,
    ...(isAnalytics(S) && {analytics:true}),
    ...(m.release && {release:true}),
    ...(m.billing && {billing:true}),
    levelNum: m.num,
    act: m.act,
    runActive: Boolean(S.run && S.run.active),
    runPhase: S.run ? S.run.phase : 'stage',
    runDay: S.run ? S.run.day : 0,
    overtimeDay: S.run ? S.run.overtimeDay : 0,
    runChoices: (S.run && Array.isArray(S.run.currentChoices)) ? S.run.currentChoices.map((c) => ({ type: c.type, scenarioId: c.scenarioId })) : [],
    dailyActive: Boolean(S.daily && S.daily.active),
    dailyModifierId: S.daily && S.daily.modifier ? S.daily.modifier.id : null,
    personaId: (S.persona && S.persona.id) || 'default',
    boss,
    totalStages: S.totalStages,
    stagesCleared: S.stagesCleared,
    hoursLeft: S.hoursLeft,
    hoursLimit: S.hoursLimit,
    turnsLeft: S.hoursLeft,
    repoHealth: S.repoHealth,
    stability: S.repoHealth,
    contextK: S.contextK,
    tokens: S.contextK,
    zone: S.zone.id,
    smartZoneLimit: getEffectiveSmartMax(S),
    compactMinK: getCompactMinK(S),
    noisyK,
    heaviestNoiseK,
    noisySpec: Boolean(m.noisySpec),
    caprice: (getModePolicy(S).hasLenaCaprices && m.caprice) ? { id: m.caprice.id, bonusScore: m.caprice.bonusScore } : null,
    freeActionsUsed: m.freeActionsUsed || 0,
    freeActionsCap: Number.isFinite(m.freeActionsCap) ? m.freeActionsCap : null,
    strictReview: Boolean(m.strictReview),
    overtimeRiskMult: m.overtimeRiskMult || 1,
    legalMeta,
    ...(getModePolicy(S).projectHistory && { assignments:assignmentOptions(S) }),
    shift: S.shift,
    configured: S.shelf.docsAgents,
    glossary: S.shelf.glossary,
    archDebtCleared: S.shelf.archDebtCleared,
    retroCount: S.shelf.retroChips.length,
    retroChips: S.shelf.retroChips.slice(),
    missionKind: m.kind,
    scenarioId: m.scenarioId,
    offRepo: Boolean(m.offRepo),
    multiTicket: m.multiTicket,
    bugOnly: m.bugOnly,
    publishPr: m.publishPr,
    jargonFog: m.jargonFog,
    jargonCleared: m.jargonCleared,
    backlogChaos: m.backlogChaos,
    triaged: m.triaged,
    mudDebt: m.mudDebt,
    archSurveyed: m.archSurveyed,
    archPlanned: m.archPlanned,
    archRefactored: m.archRefactored,
    archCleaned: m.archRefactored,
    bugActive: m.bugActive,
    bugFixed: m.bugFixed,
    twoStepDiagnose: isTwoStepDiagnoseActive(S),
    diagnoseRedTestReady: Boolean(m.diagnoseRedTestReady),
    redLoopBuilt: m.bugFixed,
    externalUnknown: m.externalUnknown,
    researched: m.researched,
    stakeholderBlocked: m.stakeholderBlocked,
    questionnaireDone: m.questionnaireDone,
    epicScale: m.epicScale,
    wayfound: m.wayfound,
    wayfinderCharted: Boolean(wf),
    wayfinderResolved: wf ? wf.resolved : 0,
    wayfinderTotal: wf ? wf.total : 0,
    wayfinderDestination: wf ? wf.destination : null,
    wayfinderJustWorkedInWindow: m.wayfinderJustWorkedInWindow,
    grilled: m.grilled,
    grillSource: m.grillSource,
    uiFog: m.uiFog,
    handoffReady: m.handoffReady,
    prototyped: m.prototyped,
    prototypeReturned: m.prototypeReturned,
    handoffExternal: Boolean(m.handoffExternal),
    handoffExternalDone: Boolean(m.handoffExternalDone),
    specDone: m.specDone,
    specCompacted: m.specCompacted,
    ticketsDone: m.ticketsDone,
    ticketsRemaining: m.ticketsRemaining,
    planningInWindow: m.planningInWindow,
    implementDirtyInWindow: m.implementDirtyInWindow,
    ...(manualBuild(S) && {canContinueBuild:true}),
    windowCompacted: m.windowCompacted,
    subagentReviewed: m.subagentReviewed,
    nightSubagentChecked: Boolean(hasContractReview(S)),
    d4CompromiseFactors: getD4CompromiseFactors(S),
    canNightSubagentPrecheck: canNightSubagentPrecheck(S),
    humanWall: m.humanWall,
    wizardDone: m.wizardDone,
    pendingReviewChoice: Boolean(m.pendingReviewChoice),
    pendingGlossaryChoice: Boolean(m.pendingGlossaryChoice),
    pendingWayfinderChoice: Boolean(m.pendingWayfinderChoice),
    wayfinderOpenBranches: wf ? (wf.tickets || []).filter((t) => !t.resolved && (!m.billing || t.status === 'open')).length : 0,
    wayfinderHoursSaved: wf ? Number(wf.hoursSavedTotal || 0) : 0,
    glossaryWording: (S.shelf && S.shelf.glossaryWording) || null,
    glossaryProofResult: m.glossaryProofResult || null,
    reviewFixHours: m.pendingReviewChoice ? m.pendingReviewChoice.fixHours : 0,
    buildDeadline: buildDeadline(S),
    reviewFixFatal: isReviewFixFatal(S),
    reviewPushBaseDamage: m.pendingReviewChoice ? (m.pendingReviewChoice.pushDamage || 0) : 0,
    reviewPushDamage: (() => {
      if (!m.pendingReviewChoice) return 0;
      const tddReady = hasChip(S, 'tdd_seams') && getSynergyUsesLeft(S, 'tdd_seams') > 0;
      const pushHit = tddReady ? 0 : (m.pendingReviewChoice.pushDamage || 0);
      return pushHit + getPendingBuildGuaranteedHpLoss(S, m.pendingReviewChoice).total;
    })(),
    retroWindow: m.retroWindow,
    retroCleared: m.retroCleared,
    retroChoices: (m.retroChoices || []).slice(),
    unresolvedDebt: S.trail.unresolvedDebt,
    tornadoHits: Number((S.trail && S.trail.tornadoHits) || 0),
    stageRetries: Number(S.stageRetries || 0),
    score: getModePolicy(S).hasRankAndScore ? S.score : 0,
  };
}

function resolveDebriefCmd(actionId, loc, legacyFallback = '') {
  if (!actionId) return legacyFallback;
  if (String(actionId).startsWith('wayfinder_pick_')) return '/wayfinder';
  if (actionId === 'glossary_precise') return i18nT(loc, 'debrief_cmd_glossary_precise');
  if (actionId === 'glossary_vague') return i18nT(loc, 'debrief_cmd_glossary_vague');
  if (String(actionId).startsWith('denis_hack')) {
    return i18nT(loc, 'debrief_cmd_denis_hack');
  }
  const debriefKey = getLocaleEntry(loc, `debrief_cmd_${actionId}`);
  if (typeof debriefKey === 'string') return debriefKey;
  const actCmd = getLocaleEntry(loc, `act_${actionId}_cmd`);
  if (typeof actCmd === 'string') return actCmd;
  if (SKILLS[actionId] && SKILLS[actionId].cmd) return SKILLS[actionId].cmd;
  return legacyFallback || String(actionId);
}

function formatDebriefEntries(rawLog, loc, state = null) {
  if (!Array.isArray(rawLog)) return [];
  const archiveFallback = i18nT(loc, 'debriefArchiveGroupTitle');
  return rawLog.map((e) => {
    if (!e || typeof e !== 'object') {
      return {
        action: '',
        actionCmd: typeof e === 'string' ? e : '',
        ok: false,
        notice: '',
        rec: '',
        recCmd: '',
        rolledBack: false,
        usedDirectHint: false,
        stageNum: null,
        stageTitle: archiveFallback,
        hoursLost: 0,
      };
    }
    const legacyLabel = typeof e.label === 'string' ? e.label : '';
    const stageNum = (typeof e.stageNum === 'number' && Number.isFinite(e.stageNum) && e.stageNum > 0)
      ? Math.floor(e.stageNum)
      : null;
    const rawStageTitle = e.stageTitle !== undefined
      ? resolveMsg(loc, e.stageTitle, typeof e.stageTitle === 'string' ? e.stageTitle : '', state)
      : '';
    const out = {
      action: e.action || '',
      actionCmd: resolveDebriefCmd(e.action, loc, legacyLabel),
      ...(e.forecast && { forecast: clone(e.forecast), spentHours: e.spentHours }),
      ok: Boolean(e.ok),
      notice: e.notice || '',
      rec: e.rec !== e.action ? (e.rec || '') : '',
      recCmd: e.rec && e.rec !== e.action ? resolveDebriefCmd(e.rec, loc, '') : '',
      rolledBack: Boolean(e.rolledBack),
      usedDirectHint: Boolean(e.usedDirectHint),
      stageNum,
      stageTitle: rawStageTitle || (stageNum === null ? archiveFallback : ''),
      hoursLost: Number.isFinite(Number(e.hoursLost)) ? Math.max(0, Math.round(Number(e.hoursLost))) : 0,
    };
    if (e.consequence !== undefined) {
      out.consequence = resolveMsg(loc, e.consequence, '', state);
    }
    return out;
  });
}

function buildStageGoals(S, loc) {
  const m = S && S.mission;
  const policy = getModePolicy(S);
  if (
    !m
    || !policy.projectHistory
    || m.retroWindow
    || m.tutorial
    || (Array.isArray(m.milestones) && m.milestones.length >= 3)
    || (S.run && S.run.active)
    || (S.daily && S.daily.active)
    || (S.boss && S.boss.active)
  ) {
    return null;
  }
  const num = Number(m.num || 0);
  if (num < 2 || num > 9) return null;

  const mkStep = (id, label, done, active, detail) => {
    const isDone = Boolean(done);
    const isActive = !isDone && Boolean(active);
    const status = isDone ? 'done' : (isActive ? 'active' : 'pending');
    return {
      id,
      label,
      status,
      done: isDone,
      active: isActive,
      detail: detail || '',
    };
  };

  let steps = null;
  const scId = m.scenarioId;

  if (num === 2) {
    const isCurated = scId === 'wh-storm-triage';
    const triaged = Boolean(m.triaged);
    const totalTickets = Math.max(2, Number(m.ticketsTotal) || 2);
    const rem = Number.isFinite(Number(m.ticketsRemaining)) ? Number(m.ticketsRemaining) : totalTickets;
    const t1Done = Boolean(m.prMerged || rem < totalTickets);
    const t2Done = Boolean(m.prMerged || rem === 0);
    steps = [
      mkStep(
        'triage_inbox',
        i18nT(loc, isCurated ? 'stageGoal_s2_triage' : 'stageGoal_s2_triage_generic'),
        triaged,
        !triaged,
        i18nT(loc, 'stageGoal_s2_triage_detail'),
      ),
      mkStep(
        'build_ticket_1',
        i18nT(loc, isCurated ? 'stageGoal_s2_t1' : 'stageGoal_s2_t1_generic'),
        t1Done,
        triaged && !t1Done,
        i18nT(loc, 'stageGoal_s2_t1_detail'),
      ),
      mkStep(
        'build_ticket_2',
        i18nT(loc, isCurated ? 'stageGoal_s2_t2' : 'stageGoal_s2_t2_generic'),
        t2Done,
        triaged && t1Done && !t2Done,
        i18nT(loc, 'stageGoal_s2_t2_detail'),
      ),
    ];
  } else if (num === 3) {
    const isCurated = scId === 'wh-flaky-bug';
    const src = Array.isArray(m.sources) ? m.sources[0] : null;
    const logsDone = Boolean(m.bugFixed || (src && sourceReady(S, src)) || m.pendingReviewChoice);
    const fixDone = Boolean(m.bugFixed);
    steps = [
      mkStep(
        'study_logs',
        i18nT(loc, isCurated ? 'stageGoal_s3_logs' : 'stageGoal_s3_logs_generic'),
        logsDone,
        !logsDone,
        i18nT(loc, 'stageGoal_s3_logs_detail'),
      ),
      mkStep(
        'fix_bug',
        i18nT(loc, isCurated ? 'stageGoal_s3_fix' : 'stageGoal_s3_fix_generic'),
        fixDone,
        logsDone && !fixDone,
        i18nT(loc, 'stageGoal_s3_fix_detail'),
      ),
    ];
  } else if (num === 4) {
    const isCurated = scId === 'cart-oneclick-ui';
    const protoReturned = Boolean(m.prototypeReturned);
    const protoWaitingReturn = Boolean(m.prototyped && !m.prototypeReturned);
    const ruleDone = Boolean(m.grilled);
    const planDone = Boolean(m.specDone && m.ticketsDone);
    const shipDone = Boolean(m.prMerged || (m.ticketsDone && Number(m.ticketsRemaining) === 0));
    const protoLabel = protoWaitingReturn
      ? i18nT(loc, 'stageGoal_s4_proto_return')
      : i18nT(loc, isCurated ? 'stageGoal_s4_proto' : 'stageGoal_s4_proto_generic');
    const planLabel = (m.specDone && !m.ticketsDone && isCurated)
      ? i18nT(loc, 'stageGoal_s4_plan_tickets')
      : i18nT(loc, isCurated ? 'stageGoal_s4_plan' : 'stageGoal_s4_plan_generic');
    steps = [
      mkStep('proto_coupon', protoLabel, protoReturned, !protoReturned, i18nT(loc, 'stageGoal_s4_proto_detail')),
      mkStep(
        'rule_coupon',
        i18nT(loc, isCurated ? 'stageGoal_s4_rule' : 'stageGoal_s4_rule_generic'),
        ruleDone,
        protoReturned && !ruleDone,
        i18nT(loc, 'stageGoal_s4_rule_detail'),
      ),
      mkStep('plan_cart', planLabel, planDone, protoReturned && ruleDone && !planDone, i18nT(loc, 'stageGoal_s4_plan_detail')),
      mkStep(
        'ship_cart',
        i18nT(loc, isCurated ? 'stageGoal_s4_ship' : 'stageGoal_s4_ship_generic'),
        shipDone,
        planDone && !shipDone,
        i18nT(loc, 'stageGoal_s4_ship_detail'),
      ),
    ];
  } else if (num === 5) {
    const jargonDone = Boolean(m.jargonCleared);
    const pitchDone = Boolean(m.pitch || m.grilled);
    const deliverDone = Boolean(m.prMerged || (S.project && S.project.pilot && S.project.pilot.id && m.pitch));
    steps = [
      mkStep('clear_jargon', i18nT(loc, 'stageGoal_s5_jargon'), jargonDone, !jargonDone, i18nT(loc, 'stageGoal_s5_jargon_detail')),
      mkStep('draft_pitch', i18nT(loc, 'stageGoal_s5_pitch'), pitchDone, jargonDone && !pitchDone, i18nT(loc, 'stageGoal_s5_pitch_detail')),
      mkStep('deliver_pitch', i18nT(loc, 'stageGoal_s5_deliver'), deliverDone, pitchDone && !deliverDone, i18nT(loc, 'stageGoal_s5_deliver_detail')),
    ];
  } else if (num === 6) {
    const isCurated = scId === 'auth-middleware-debt';
    const researchDone = Boolean(m.researched);
    const archDone = Boolean(m.archPlanned || m.archRefactored);
    const archWaitingAgree = Boolean(m.archSurveyed && !archDone);
    const shipDone = Boolean(m.prMerged || (m.auth && S.project && S.project.access));
    const archLabel = archWaitingAgree
      ? i18nT(loc, 'stageGoal_s6_arch_agree')
      : i18nT(loc, 'stageGoal_s6_arch');
    steps = [
      mkStep('check_api', i18nT(loc, 'stageGoal_s6_research'), researchDone, !researchDone, i18nT(loc, 'stageGoal_s6_research_detail')),
      mkStep('shared_access', archLabel, archDone, (researchDone || archWaitingAgree) && !archDone, i18nT(loc, 'stageGoal_s6_arch_detail')),
      mkStep(
        'ship_auth',
        i18nT(loc, isCurated ? 'stageGoal_s6_ship' : 'stageGoal_s6_ship_generic'),
        shipDone,
        researchDone && archDone && !shipDone,
        i18nT(loc, 'stageGoal_s6_ship_detail'),
      ),
    ];
  } else if (num === 7) {
    const isCurated = scId === 'db-zero-downtime-map';
    const wfMap = S.shelf && S.shelf.wayfinderMap;
    const mapDone = Boolean(m.billing ? m.billing.map : (wfMap || m.wayfound));
    const branchesDone = Boolean(m.wayfound);
    const planDone = Boolean(m.specDone || m.prMerged);
    const branchLabel = (mapDone && !branchesDone && wfMap && Number(wfMap.total) > 0)
      ? i18nT(loc, 'stageGoal_s7_branches_count', { done: Number(wfMap.resolved || 0), total: Number(wfMap.total) })
      : i18nT(loc, 'stageGoal_s7_branches');
    steps = [
      mkStep(
        'map_billing',
        i18nT(loc, isCurated ? 'stageGoal_s7_map' : 'stageGoal_s7_map_generic'),
        mapDone,
        !mapDone,
        i18nT(loc, 'stageGoal_s7_map_detail'),
      ),
      mkStep('resolve_branches', branchLabel, branchesDone, mapDone && !branchesDone, i18nT(loc, 'stageGoal_s7_branches_detail')),
      mkStep(
        'lock_plan',
        i18nT(loc, isCurated ? 'stageGoal_s7_plan' : 'stageGoal_s7_plan_generic'),
        planDone,
        branchesDone && !planDone,
        i18nT(loc, 'stageGoal_s7_plan_detail'),
      ),
    ];
  } else if (num === 8) {
    const isCurated = scId === 'ana-oauth-wall';
    const ownerDone = Boolean(m.questionnaireDone);
    const ownerWaiting = Boolean(!ownerDone && m.questionnaire && m.questionnaire.status === 'waiting');
    const waitHours = ownerWaiting ? Math.max(1, Number(m.questionnaire.remaining) || 1) : 1;
    const accessDone = Boolean(m.wizardDone);
    const formulaDone = isAnalytics(S) ? Boolean(m.definition) : Boolean(m.definition || m.grilled);
    const packetSent = Boolean(m.handoffExternalDone);
    const shipDone = Boolean(m.prMerged);
    const ownerLabel = ownerWaiting
      ? i18nT(loc, isCurated ? 'stageGoal_s8_owner_wait' : 'stageGoal_s8_owner_wait_generic', { h: waitHours })
      : i18nT(loc, isCurated ? 'stageGoal_s8_owner' : 'stageGoal_s8_owner_generic');
    const packetLabel = (packetSent && !shipDone)
      ? i18nT(loc, 'stageGoal_s8_packet_build')
      : i18nT(loc, isCurated ? 'stageGoal_s8_packet' : 'stageGoal_s8_packet_generic');
    steps = [
      mkStep('churn_owner', ownerLabel, ownerDone, !ownerDone, i18nT(loc, 'stageGoal_s8_owner_detail')),
      mkStep(
        'demo_access',
        i18nT(loc, isCurated ? 'stageGoal_s8_access' : 'stageGoal_s8_access_generic'),
        accessDone,
        !accessDone && (ownerWaiting || ownerDone),
        i18nT(loc, 'stageGoal_s8_access_detail'),
      ),
      mkStep(
        'churn_formula',
        i18nT(loc, isCurated ? 'stageGoal_s8_formula' : 'stageGoal_s8_formula_generic'),
        formulaDone,
        !formulaDone && ownerDone,
        i18nT(loc, 'stageGoal_s8_formula_detail'),
      ),
      mkStep(
        'denis_packet',
        packetLabel,
        shipDone,
        !shipDone && ((accessDone && formulaDone) || packetSent),
        i18nT(loc, 'stageGoal_s8_packet_detail'),
      ),
    ];
  } else if (num === 9) {
    const isCurated = scId === 'pay-nightshift-pack';
    const jargonDone = Boolean(m.jargonCleared);
    const ruleDone = Boolean(m.grilled);
    const planDone = Boolean(m.specDone && m.ticketsDone);
    const shipDone = Boolean(m.prMerged || (m.ticketsDone && Number(m.ticketsRemaining) === 0));
    const planLabel = (m.specDone && !m.ticketsDone && isCurated)
      ? i18nT(loc, 'stageGoal_s9_plan_tickets')
      : i18nT(loc, isCurated ? 'stageGoal_s9_plan' : 'stageGoal_s9_plan_generic');
    const graphDone = Array.isArray(m.graph?.jobs) ? m.graph.jobs.length : 0;
    const graphTotal = Array.isArray(m.graph?.nodes) ? m.graph.nodes.length : 0;
    const shipLabel = (m.ticketsDone && !shipDone && graphDone > 0 && graphTotal > 0 && isCurated)
      ? i18nT(loc, 'stageGoal_s9_ship_count', { done: graphDone, total: graphTotal })
      : i18nT(loc, isCurated ? 'stageGoal_s9_ship' : 'stageGoal_s9_ship_generic');
    steps = [
      mkStep(
        'clear_jargon',
        i18nT(loc, isCurated ? 'stageGoal_s9_jargon' : 'stageGoal_s9_jargon_generic'),
        jargonDone,
        !jargonDone,
        i18nT(loc, 'stageGoal_s9_jargon_detail'),
      ),
      mkStep(
        'refund_rule',
        i18nT(loc, isCurated ? 'stageGoal_s9_rule' : 'stageGoal_s9_rule_generic'),
        ruleDone,
        jargonDone && !ruleDone,
        i18nT(loc, 'stageGoal_s9_rule_detail'),
      ),
      mkStep('plan_receipts', planLabel, planDone, jargonDone && ruleDone && !planDone, i18nT(loc, 'stageGoal_s9_plan_detail')),
      mkStep('ship_receipts', shipLabel, shipDone, planDone && !shipDone, i18nT(loc, 'stageGoal_s9_ship_detail')),
    ];
  }

  if (!steps || !steps.length) return null;
  const done = steps.filter((stp) => stp.done).length;
  const total = steps.length;
  return {
    lead: i18nT(loc, 'stageGoalsLead'),
    ariaLabel: i18nT(loc, 'stageGoalsAria'),
    badgeLabel: i18nT(loc, done >= total ? 'stageGoalsBadgeDone' : 'stageGoalsBadge', { done, total }),
    done,
    total,
    steps,
  };
}

function buildStage10Milestones(S, loc) {
  const m = S && S.mission;
  const policy = getModePolicy(S);
  if (!m || !policy.focusedTable || !Array.isArray(m.milestones) || m.milestones.length < 3 || m.retroWindow) {
    return null;
  }
  const m1Done = (!m.jargonFog || m.jargonCleared)
    && (!m.externalUnknown || m.researched)
    && (!m.stakeholderBlocked || m.questionnaireDone);
  const m2Done = (!m.epicScale || m.wayfound)
    && (!m.uiFog || m.prototypeReturned);
  const m3Done = Boolean(m.prMerged || m.retroWindow);
  const activeIndex = !m1Done ? 0 : (!m2Done ? 1 : 2);
  return {
    lead: i18nT(loc, 'stage10MilestonesLead'),
    ariaLabel: i18nT(loc, 'stage10MilestonesAria'),
    activeIndex,
    badgeLabel: i18nT(loc, 'stage10MilestoneBadge', { cur: activeIndex + 1 }),
    steps: [
      { id: 'gather_inputs', code: '1', label: i18nT(loc, 'stage10Milestone_1'), done: m1Done, active: activeIndex === 0 },
      { id: 'resolve_branches_and_prototype', code: '2', label: i18nT(loc, m.release?'relPlanning':'stage10Milestone_2'), done: m2Done, active: activeIndex === 1 },
      { id: 'ship_pr_to_prod', code: '3', label: i18nT(loc, m.release?'relVersion':'stage10Milestone_3'), done: m3Done, active: activeIndex === 2 },
    ],
  };
}

const STAGE_SUMMARY_KEYS = {
  'pay-checkout-setup': ['stage_summary_pay-checkout-setup_situation', 'stage_summary_pay-checkout-setup_goal'],
  'wh-storm-triage': ['stage_summary_wh-storm-triage_situation', 'stage_summary_wh-storm-triage_goal'],
  'wh-flaky-bug': ['stage_summary_wh-flaky-bug_situation', 'stage_summary_wh-flaky-bug_goal'],
  'cart-oneclick-ui': ['stage_summary_cart-oneclick-ui_situation', 'stage_summary_cart-oneclick-ui_goal'],
  'lena-pitch-offrepo': ['stage_summary_lena-pitch-offrepo_situation', 'stage_summary_lena-pitch-offrepo_goal'],
  'auth-middleware-debt': ['stage_summary_auth-middleware-debt_situation', 'stage_summary_auth-middleware-debt_goal'],
  'db-zero-downtime-map': ['stage_summary_db-zero-downtime-map_situation', 'stage_summary_db-zero-downtime-map_goal'],
  'ana-oauth-wall': ['stage_summary_ana-oauth-wall_situation', 'stage_summary_ana-oauth-wall_goal'],
  'pay-nightshift-pack': ['stage_summary_pay-nightshift-pack_situation', 'stage_summary_pay-nightshift-pack_goal'],
  'pay-friday-boss': ['stage_summary_pay-friday-boss_situation', 'stage_summary_pay-friday-boss_goal'],
};

function buildStageSummary(S, loc) {
  const m = S && S.mission;
  const policy = getModePolicy(S);
  if (!m || !policy.projectHistory || m.retroWindow || (S.run && S.run.active) || (S.daily && S.daily.active) || (S.boss && S.boss.active)) {
    return null;
  }
  const keys = m.scenarioId && STAGE_SUMMARY_KEYS[m.scenarioId];
  if (!keys) return null;
  const [sitKey, goalKey] = keys;
  const situation = i18nT(loc, sitKey);
  const goal = i18nT(loc, goalKey);
  if (!situation || situation === sitKey || !goal || goal === goalKey) return null;
  return { situation, goal };
}

function buildTutorialShelfTrack(S, loc) {
  const m = S.mission;
  if (!m || !m.tutorial || (S.run && S.run.active) || (S.daily && S.daily.active) || (S.boss && S.boss.active)) {
    return null;
  }
  const sh = S.shelf || {};
  return {
    lead: i18nT(loc, 'shelfTrackLead'),
    ariaLabel: i18nT(loc, 'shelfTrackAria'),
    steps: [
      { id: 'docs-agents', code: 'docs/agents', label: i18nT(loc, 'shelfTrack_docs_agents'), done: Boolean(sh.docsAgents) },
      // This step tracks requirements. An early /clear can leave just the glossary file.
      { id: 'glossary', code: 'GLOSSARY', label: i18nT(loc, 'shelfTrack_glossary'), done: Boolean(m.grilled) },
      { id: 'spec', code: 'SPEC', label: i18nT(loc, 'shelfTrack_spec'), done: Boolean(sh.spec) },
      { id: 'tickets', code: 'TICKETS', label: i18nT(loc, 'shelfTrack_tickets'), done: Boolean(sh.tickets) },
      { id: 'pr', code: 'PR', label: i18nT(loc, 'shelfTrack_pr'), done: Boolean(m.prMerged || m.retroWindow) },
    ],
  };
}

export function countClearedOvertimeDays(run) {
  if (!run || typeof run !== 'object') return 0;
  const mapDays = Array.isArray(run.mapDays) ? run.mapDays : [];
  if (mapDays.some((d) => d && (Number(d.overtimeDay) || 0) > 0)) {
    return mapDays.filter((d) => d && d.completed && (Number(d.overtimeDay) || 0) > 0).length;
  }
  const completedNodes = Array.isArray(run.completedNodes) ? run.completedNodes : [];
  const fromNodes = completedNodes.filter((n) => n && ((Number(n.overtimeDay) || 0) > 0 || (Number(n.day) || 0) > 5)).length;
  return Math.max(fromNodes, Math.max(0, completedNodes.length - 5));
}

export function getViewModel(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const m = S.mission;
  const actMeta = ACTS.find((a) => a.act === m.act) || ACTS[0];
  const playedSet = new Set(Array.isArray(S.playedSkills) ? S.playedSkills : []);
  const hideBadges = Boolean(S.settings && S.settings.hideBadgesFromAct1);
  const shelfChipsCount = (S.shelf && Array.isArray(S.shelf.retroChips)) ? S.shelf.retroChips.length : 0;
  const campaignRetro = isCampaignRetroMode(S);
  const retroSlotCount = (!campaignRetro && m && m.retroWindow && shelfChipsCount >= getMaxRetroSlots(S)) ? shelfChipsCount : 0;
  const activeRetroChoices = m && m.retroWindow
    ? (Array.isArray(m.retroChoices) && m.retroChoices.length ? m.retroChoices : pickRetroChoices(S))
    : (Array.isArray(m && m.retroChoices) ? m.retroChoices : []);
  const retroOfferCount = activeRetroChoices.length;
  const describeAction = (id, extra = {}) => {
    const policy = getModePolicy(S);
    const isWfPick = String(id).startsWith('wayfinder_pick_');
    const baseId = isWfPick ? 'wayfinder' : id;
    const meta = SKILLS[baseId] || { id, cmd: id, shortCmd: id, label: id, group: 'skill', suit: 'flow', modelInvoked: false };
    const introLvl = SKILL_INTRO_STAGE[baseId];
    const isFirstCampaignRetro = Boolean(
      campaignRetro
      && m && m.retroWindow
      && (id === 'retro-a' || id === 'retro-b' || id === 'retro-log')
      && S.trail && S.trail.retroFirstStage === Number(m.num || 1),
    );
    const isNew = Boolean(
      !hideBadges
      && !(S.run && S.run.active)
      && !(S.daily && S.daily.active)
      && (
        isFirstCampaignRetro
        || (introLvl >= 2 && introLvl === m.num && !playedSet.has(baseId))
      ),
    );
    const cmdEntry = getLocaleEntry(loc, `act_${baseId}_cmd`);
    const shortEntry = getLocaleEntry(loc, `act_${baseId}_short`);
    const labelEntry = getLocaleEntry(loc, `act_${baseId}_ru`);
    const focusEntry = getLocaleEntry(loc, `act_${baseId}_focus`);
    const stageKey = resolveLearnCopyKey(S, id, 'stage', loc);
    const whenKey = resolveLearnCopyKey(S, id, 'when', loc);
    const notKey = resolveLearnCopyKey(S, id, 'not', loc);
    const cardEffectKey = resolveCardStageEffectKey(S, id);
    const stageEntry = stageKey ? getLocaleEntry(loc, stageKey) : null;
    const whenEntry = getLocaleEntry(loc, whenKey);
    const notEntry = getLocaleEntry(loc, notKey);
    const cardEffectEntry = cardEffectKey ? getLocaleEntry(loc, cardEffectKey) : null;
    let dynamicLabel = typeof labelEntry === 'string' ? labelEntry : meta.label;
    let dynamicFocusLabel = typeof focusEntry === 'string' ? focusEntry : dynamicLabel;
    let wfBranchMeta = null;
    if (isWfPick && S.shelf && S.shelf.wayfinderMap && Array.isArray(S.shelf.wayfinderMap.tickets)) {
      const wf = S.shelf.wayfinderMap;
      const branchId = String(id).slice('wayfinder_pick_'.length);
      const branch = wf.tickets.find((t) => t && t.id === branchId) || null;
      const branchType = (branch && branch.type) || 'task';
      const branchTypeLabel = localizeWayfinderBranchType(branchType, loc);
      const branchTitle = branch
        ? (branch.titleKey ? resolveMsg(loc, { key: branch.titleKey, params: branch.titleParams }, branch.title || '') : (branch.title || ''))
        : branchId;
      const hasFogLink = Boolean(
        branch && branch.fogId && Array.isArray(wf.fogOfWar)
        && wf.fogOfWar.some((f) => f && f.id === branch.fogId && f.status === 'fog'),
      );
      dynamicFocusLabel = i18nT(loc, 'act_wayfinder_branch_focus', { type: branchTypeLabel, title: branchTitle });
      dynamicLabel = dynamicFocusLabel;
      wfBranchMeta = {
        branchId,
        branchType,
        branchTypeLabel,
        branchTitle,
        hasFogLink,
        fogHint: hasFogLink ? i18nT(loc, 'wf_choice_fog_hint') : '',
      };
    } else if (id === 'wayfinder' && S.shelf && S.shelf.wayfinderMap && !m.wayfound) {
      const wf = S.shelf.wayfinderMap;
      dynamicLabel = i18nT(loc, 'wayfinderCloseBranch', {
        cur: Math.min(wf.total, wf.resolved + 1),
        total: wf.total,
      });
      dynamicFocusLabel = i18nT(loc, 'act_wayfinder_close_focus');
    }
    if (id === 'handoff' && m && isReadyForHandoffBack(m)) {
      dynamicLabel = i18nT(loc, 'handoffReturnLabel');
      dynamicFocusLabel = i18nT(loc, 'act_handoff_return_focus');
    } else if (id === 'handoff' && getModePolicy(S).focusedTable) {
      dynamicFocusLabel = i18nT(loc, 'act_handoff_focus', { k: getHandoffPreview(S).nextK });
    }
    if (id === 'clear' && m.num === 2 && m.triaged && !m.implementDirtyInWindow
      && getModePolicy(S).focusedTable && S.contextK < 50) {
      dynamicFocusLabel = i18nT(loc, 'clearLowStack');
    }
    if (m.release && isWfPick) dynamicFocusLabel=i18nT(loc,'relQ_'+id.slice('wayfinder_pick_'.length));
    if (m.release && id==='await-reply') dynamicFocusLabel=dynamicLabel=i18nT(loc,'relReply');
    if (m.billing && isWfPick) dynamicFocusLabel = i18nT(loc,'billQ_'+id.slice('wayfinder_pick_'.length));
    if (id === 'implement' && hasAccessTicket(S)) {
      dynamicFocusLabel = i18nT(loc, !m.researched ? 'authNeedsApi' : m.archPlanned ? 'authShared' : 'authQuick');
    }
    if (policy.projectHistory && id === 'triage' && m.scenarioId === 'wh-storm-triage') dynamicFocusLabel = i18nT(loc,'inboxLabel');
    if (m.graph && id === 'implement') dynamicFocusLabel = graphTargets(m,id)?.[0].target;
    if (policy.projectHistory && id === 'implement' && nextTicket(m)) {
      dynamicFocusLabel = nextTicket(m) + (m.num === 1 ? ' · SPEC.md' : ' · '+i18nT(loc,'projectTracker'));
      dynamicLabel = dynamicFocusLabel;
    }
    if (isCart(S) && id === 'handoff' && isReadyForHandoffBack(m)) dynamicFocusLabel = i18nT(loc,'kitReturn');
    if (isAnalytics(S) && id === 'handoff') dynamicFocusLabel = i18nT(loc,'churnDenis');
    if (isAnalytics(S) && id === 'wizard') dynamicFocusLabel = i18nT(loc,'wizardTitle');
    if (isAnalytics(S) && id === 'questionnaire') dynamicFocusLabel = i18nT(loc,'surveySend');
    if (policy.projectHistory && id === 'implement-spec') dynamicFocusLabel = i18nT(loc,'graphTitle');
    if (policy.projectHistory && id === 'subagent') dynamicFocusLabel = i18nT(loc,'projectDelegate');
    if (policy.projectHistory && id === 'diagnose') {
      dynamicFocusLabel = i18nT(loc,requiredInputs(S,id).some(x => x.sourceId) ? 'projectDirect' : 'projectDiagnose');
    }
    if (id === 'subagent' && canNightSubagentPrecheck(S)) {
      dynamicFocusLabel = i18nT(loc, 'act_subagent_night_focus');
    }
    if (id === 'diagnose' && isTwoStepDiagnoseActive(S) && m && m.bugActive && !m.bugFixed) {
      dynamicLabel = i18nT(loc, m.diagnoseRedTestReady ? 'act_diagnose_step2_ru' : 'act_diagnose_step1_ru');
      dynamicFocusLabel = dynamicLabel;
    }
    const resolvedCmd = id === 'retro-salvage-heal' && typeof cmdEntry === 'string'
      ? i18nT(loc, 'act_retro-salvage-heal_cmd', { pct: getRetroSalvageHealPct(S) })
      : (typeof cmdEntry === 'string' ? cmdEntry : meta.cmd);
    if (id === 'retro-salvage-heal' && typeof labelEntry === 'string') {
      dynamicLabel = i18nT(loc, 'act_retro-salvage-heal_ru', { pct: getRetroSalvageHealPct(S) });
      dynamicFocusLabel = dynamicLabel;
    }
    if (id === 'retro_skip') {
      dynamicLabel = i18nT(loc, 'retroSkipCampaignBtn');
    }
    const resolvedShortCmd = typeof shortEntry === 'string'
      ? shortEntry
      : (meta.shortCmd && meta.shortCmd.startsWith('/') ? meta.shortCmd : resolvedCmd);
    const isRetroOption = id === 'retro-a' || id === 'retro-b' || id === 'retro-c';
    const isRetroPick = isRetroOption || id === 'retro-log';
    const effectiveRetroCount = retroOfferCount > 0 ? retroOfferCount : 2;
    let resolvedStageContext = typeof stageEntry === 'string' ? stageEntry : '';
    let resolvedWhen = typeof whenEntry === 'string' ? whenEntry : (meta.when || '');
    let resolvedNotWhen = typeof notEntry === 'string' ? notEntry : (meta.notWhen || '');
    const compactMinK = getCompactMinK(S);
    if (isRetroOption) {
      if (retroOfferCount === 1) {
        resolvedWhen = i18nT(loc, 'learn_retro_single_when');
        resolvedNotWhen = i18nT(loc, 'learn_retro_single_not');
      } else {
        resolvedWhen = typeof whenEntry === 'string' ? i18nT(loc, `learn_${id}_when`, { n: effectiveRetroCount }) : resolvedWhen;
        resolvedNotWhen = typeof notEntry === 'string' ? i18nT(loc, `learn_${id}_not`, { n: effectiveRetroCount }) : resolvedNotWhen;
      }
    } else if (id === 'compact') {
      resolvedWhen = typeof whenEntry === 'string' ? i18nT(loc, whenKey, { minK: compactMinK }) : resolvedWhen;
      resolvedNotWhen = typeof notEntry === 'string' ? i18nT(loc, notKey, { minK: compactMinK }) : resolvedNotWhen;
    } else if (id === 'retro-salvage-heal') {
      const healPct = getRetroSalvageHealPct(S);
      resolvedWhen = typeof whenEntry === 'string' ? i18nT(loc, 'learn_retro-salvage-heal_when', { pct: healPct }) : resolvedWhen;
    }
    const subagentPreview = id === 'subagent'
      ? (() => {
        const netAfterK = getSubagentNetAfterK(S);
        return { netAfterK, willTornado: netAfterK > ZONE_THRESHOLDS.RISK_MAX };
      })()
      : null;
    return {
      ...meta,
      id,
      baseId,
      isBoundary: meta.group === 'boundary',
      cmd: resolvedCmd,
      shortCmd: resolvedShortCmd,
      label: dynamicLabel,
      focusLabel: dynamicFocusLabel,
      cardEffect: typeof cardEffectEntry === 'string' ? cardEffectEntry : '',
      stageContext: resolvedStageContext,
      when: resolvedWhen,
      notWhen: resolvedNotWhen,
      tokenCost: tokenCost(S, id),
      hourCost: hourCost(S, id),
      reviewRisk: getReviewRisk(S, id, policy.declarativeForecast ? { ignoreGlossaryMismatch: true } : {}),
      ...(policy.projectHistory && { forecast: campaignForecast(S, id) }),
      ...(subagentPreview || {}),
      ...(wfBranchMeta || {}),
      isNew,
      readinessBadge: getCardReadinessBadge(S, baseId, loc),
      idle: id === 'wait',
      replaceSlotCount: isRetroPick ? retroSlotCount : 0,
      ...extra,
    };
  };
  const layout = computeHandLayout(S);
  const legalIds = layout.legalIds;
  const legalSet = new Set(legalIds);
  const pinnedSlots = m.retroWindow
    ? []
    : (layout.handSlots !== null ? layout.handSlots : (Array.isArray(S.handSlots) ? S.handSlots : []));
  const slotIndexById = new Map();
  pinnedSlots.forEach((sid, idx) => {
    if (sid) slotIndexById.set(sid, idx);
  });
  const rawActions = legalIds.map((id) => describeAction(id, slotIndexById.has(id) ? { slotIndex: slotIndexById.get(id) } : {}));
  const skillSlots = m.retroWindow
    ? []
    : pinnedSlots.map((sid, idx) => {
      if (!sid) return { slotIndex: idx, empty: true };
      const legalAct = rawActions.find((a) => a.id === sid);
      if (legalAct) return { ...legalAct, slotIndex: idx, unaffordable: false };
      return describeAction(sid, { slotIndex: idx, unaffordable: !legalSet.has(sid) });
    });
  const boundaries = getUnlockedBoundaryIds(S).map((id) => {
    const legalAct = rawActions.find((a) => a.id === id);
    if (legalAct) return { ...legalAct, affordable: true, unaffordable: false };
    return describeAction(id, { affordable: false, unaffordable: true });
  });

  const baseZone = S.zone || getContextZoneCore(S.contextK, S.smartZoneLimit || ZONE_THRESHOLDS.SMART_MAX);
  const localizedZone = {
    ...baseZone,
    label: i18nT(loc, baseZone.id === 'smart' ? 'zoneSmart' : baseZone.id === 'risk' ? 'zoneRisk' : 'zoneDumb'),
    shortLabel: i18nT(loc, baseZone.id === 'smart' ? 'zoneShortSmart' : baseZone.id === 'risk' ? 'zoneShortRisk' : 'zoneShortDumb'),
  };
  const isBossActive = Boolean(S.boss && S.boss.active);
  const baseShift = S.shiftMeta || { id: computeShiftId(S) };
  const localizedShift = isBossActive
    ? {
        ...baseShift,
        label: i18nT(loc, 'boss_shift_label'),
        subtitle: i18nT(loc, 'boss_shift_sub'),
      }
    : {
        ...baseShift,
        label: i18nT(loc, baseShift.id === 'night' ? 'shiftNight' : 'shiftDay'),
        subtitle: i18nT(loc, baseShift.id === 'night' ? 'shiftNightSub' : 'shiftDaySub'),
      };

  const mode = resolveMode(S);
  const policy = getModePolicy(S);
  const rankObj = policy.hasRankAndScore ? computeRank(S, loc) : null;
  const denisHack = policy.hasDenisShortcuts ? getAvailableDenisHack(S) : null;
  const onFinalStage = isFinalStage(S);
  const maxRetroSlots = getMaxRetroSlots(S);
  const isBossHardcore = Boolean(mode === 'boss' && S.settings && S.settings.hideBadgesFromAct1);
  const hardcoreQualified = Boolean(mode === 'boss' && S.hardcoreQualified && isBossHardcore);
  const bossFeedback = isBossActive && S.boss.feedback ? {
    stamp: resolveBossMessage(S.boss.feedback.stampKey, S.boss.feedback.stampParams, loc, S.lastStamp),
    consequence: resolveBossMessage(S.boss.feedback.consequenceKey, S.boss.feedback.consequenceParams, loc, S.lastConsequence),
    bark: S.boss.feedback.barkKey
      ? {
          speaker: S.boss.feedback.speaker || 'matt',
          emotion: S.boss.feedback.emotion || 'boss',
          text: resolveBossMessage(S.boss.feedback.barkKey, S.boss.feedback.barkParams, loc),
        }
      : S.lastBark,
  } : null;

  const currentStatus = status(S);
  const finale=ending(S,currentStatus,(key,params)=>i18nT(loc,key,params));
  const runVictoryLocked = isFreeRunVictoryLocked(S);
  const runOvertimeStopped = Boolean(S.run && S.run.active && currentStatus === 'lost' && runVictoryLocked);

  return {
    locale: loc,
    mode,
    policy,
    status: currentStatus,
    hud: {
      moves: Number(S.turn || 0),
      stepSeq: Number(S.stepSeq ?? S.turn ?? 0),
    },
    rank: rankObj,
    persona: localizePersona(S.persona || PERSONAS[0], loc),
    maxRetroSlots,
    denisHack: denisHack
      ? (() => {
        const immediateHpLoss = (denisHack.id === 'hack_ts_ignore' && m.bugOnly) ? 16 : 10;
        let finalStageEffect = 'risk';
        if (onFinalStage) {
          const jargonAlreadyFired = Array.isArray(m.midEventsFired) && m.midEventsFired.includes('jargon_burst');
          if (denisHack.id === 'hack_copypaste' && S.contextK + 18 <= 138) {
            finalStageEffect = 'noise';
          } else if (denisHack.id === 'hack_make_pretty' && (!m.jargonFog || m.jargonCleared) && !jargonAlreadyFired) {
            finalStageEffect = 'jargon';
          }
        }
        return {
          ...localizeDenisHack(denisHack, loc),
          immediateHpLoss,
          capsRankBelowS: true,
          isFinalStage: onFinalStage,
          finalStageEffect,
          finalStageRiskPct: onFinalStage && finalStageEffect === 'risk' ? 25 : 0,
        };
      })()
      : null,
    epilogueTeamFates: finale?.comic || localizeEpilogueTeamFates(S.epilogue, loc),
    resources: {
      contextK: S.contextK,
      smartMax: S.smartZoneLimit || ZONE_THRESHOLDS.SMART_MAX,
      compactMinK: getCompactMinK(S),
      riskMax: ZONE_THRESHOLDS.RISK_MAX,
      debtTaxK: getDebtTaxK(S),
      zone: localizedZone,
      ...(policy.hasRepoHealth ? {
        repoHealth: S.repoHealth,
        maxRepoHealth: S.maxRepoHealth,
      } : {}),
      hoursLeft: S.hoursLeft,
      hoursLimit: S.hoursLimit,
      hoursLabel: formatUnit(loc, 'hour', S.hoursLeft),
      tokensLabel: formatTokens(S.contextK),
    },
    shift: localizedShift,
    ...(policy.projectHistory && S.project && { project:projectView(S,loc),
      assignments:assignmentOptions(S).map(job => ({...job,label:i18nT(loc,job.labelKey)})),
    }),
    campaign: {
      act: m.act,
      actTitle: i18nT(loc, `act_${actMeta.id}_title`),
      actSubtitle: i18nT(loc, `act_${actMeta.id}_subtitle`),
      day: policy.projectHistory && [3,7,9,10].includes(m.num)
        ? i18nT(loc, {3:"workScene3",7:"workScene7",9:"workScene9",10:"workScene10"}[m.num]) : resolveMissionDay(m, loc),
      stageNum: (S.daily && S.daily.active) ? Math.min(S.stagesCleared + 1, S.totalStages) : Math.min(m.num, S.campaignTotal || m.num),
      totalStages: S.campaignStart ? S.campaignTotal : S.totalStages,
      stagesCleared: S.stagesCleared,
      startStage: S.campaignStart || 1,
      campaignRunCount: S.campaignRunCount,
      showSymptomBadges: S.showSymptomBadges,
      hideBadgesFromAct1: Boolean(mode === 'boss' && S.settings && S.settings.hideBadgesFromAct1),
      hardcoreQualified: false,
      playedSkills: Array.isArray(S.playedSkills) ? S.playedSkills.slice() : [],
      ...(finale && {ending:finale}),
      activeStrip: localizeComicStrip(S.activeStrip, loc),
      epilogue: localizeEpilogue(S.epilogue, loc),
      score: policy.hasRankAndScore ? S.score : 0,
      symptomHintsUsed: Number(S.symptomHintsUsed || 0),
      directHintsUsed: Number(S.directHintsUsed || 0),
      stageRetries: Number(S.stageRetries || 0),
      retriedStages: Array.isArray(S.retriedStages) ? S.retriedStages.slice() : [],
      failedAttemptPatterns: Array.isArray(S.failedAttemptPatterns) ? S.failedAttemptPatterns.slice() : [],
      peakContextK: Number.isFinite(Number(S.peakTokens)) ? Math.max(0, Math.round(Number(S.peakTokens))) : 0,
      peakContextStage: (typeof S.peakContextStage === 'number' && Number.isFinite(S.peakContextStage) && S.peakContextStage > 0)
        ? Math.floor(S.peakContextStage)
        : null,
    },
    run: {
      active: Boolean(S.run && S.run.active),
      seed: S.seed,
      phase: S.run ? S.run.phase : 'stage',
      day: S.run ? S.run.day : 0,
      overtimeDay: S.run ? S.run.overtimeDay : 0,
      overtimeCleared: S.run ? countClearedOvertimeDays(S.run) : 0,
      isOvertime: Boolean(S.run && S.run.isOvertime),
      bossDefeated: runVictoryLocked,
      victoryLocked: runVictoryLocked,
      overtimeStopped: runOvertimeStopped,
      bonusHoursCarry: S.run && S.run.active
        ? Math.max(0, (S.run.bonusHoursCarry || 0) + (S.nextStageBonusHours || 0))
        : 0,
      overtimeModifiers: (S.run && S.run.active && (S.run.overtimeDay || 0) > 0)
        ? localizeOvertimeModifiers(S.run.overtimeDay, loc, { personaHoursDelta: (S.persona && S.persona.hoursDelta) || 0 })
        : [],
      nextOvertimePreview: (S.run && S.run.active && S.run.phase === 'overtime_choice')
        ? (() => {
            const nextDay = (S.run.day || 5) + 1;
            const nextOtDay = (S.run.overtimeDay || 0) + 1;
            return {
              day: nextDay,
              overtimeDay: nextOtDay,
              dayLabel: getOvertimeDayLabel(nextDay, nextOtDay, loc),
              modifiers: localizeOvertimeModifiers(nextOtDay, loc, { personaHoursDelta: (S.persona && S.persona.hoursDelta) || 0 }),
            };
          })()
        : null,
      mapDays: S.run ? (S.run.mapDays || []).map((d) => localizeRunMapDay(d, loc, S)) : [],
      currentChoices: S.run && S.run.phase === 'map' ? (S.run.currentChoices || []).map((n) => localizeRunNode(n, loc, S, { isCurrentChoice: true })) : [],
      completedNodes: S.run ? (S.run.completedNodes || []).map((c) => localizeCompletedNode(c, loc)) : [],
      record: S.run && S.run.record ? clone(S.run.record) : null,
    },
    daily: {
      active: Boolean(S.daily && S.daily.active),
      dateStr: S.daily ? S.daily.dateStr : '',
      dayNumber: S.daily ? S.daily.dayNumber : 0,
      modifier: S.daily && S.daily.modifier ? localizeDailyModifier(S.daily.modifier, loc) : null,
      stageNum: S.daily && S.daily.active ? Math.min(S.stagesCleared + 1, S.totalStages) : 0,
      stagesCleared: S.stagesCleared,
      totalStages: S.totalStages,
      peakContextK: Number.isFinite(Number(S.peakTokens)) ? Math.max(0, Math.round(Number(S.peakTokens))) : 0,
      tornadoCount: Number.isFinite(Number(S.trail && S.trail.tornadoHits)) ? Math.max(0, Math.floor(Number(S.trail.tornadoHits))) : 0,
      moves: Number(S.turn || (Array.isArray(S.moveHistory) ? S.moveHistory.length : 0)),
      moveStrip: formatDailyMoveStrip(S),
      shareText: S.daily && S.daily.active ? buildDailyShareText(S, '', loc) : '',
    },
    boss: isBossActive ? {
      ...clone(S.boss),
      comboBonus: getBossComboBonus(S.boss.combo || 0),
      hideSpoilerBadges: isBossHardcore,
      hardcoreQualified,
      certificateJson: S.boss.bossHp <= 0 ? buildBossCertificateJson(S, loc) : '',
      taunt: S.boss.tauntKey
        ? resolveBossMessage(S.boss.tauntKey, S.boss.tauntParams, loc)
        : (S.boss.taunt || ''),
      lastExchange: S.boss.lastExchange
        ? {
            ...clone(S.boss.lastExchange),
            callout: S.boss.lastExchange.calloutKey
              ? resolveBossMessage(S.boss.lastExchange.calloutKey, S.boss.lastExchange.calloutParams, loc)
              : (S.boss.lastExchange.callout || ''),
          }
        : null,
      currentAttack: localizeBossAttack(
        S.boss.currentAttack || BOSS_ATTACKS.find((a) => a.id === S.boss.currentAttackId),
        loc,
        { hideSpoilerBadges: isBossHardcore },
      ),
      moves: (() => {
        const list = ['boss_clear', 'boss_wait_what', 'boss_grill', 'boss_subagent', 'boss_wizard', 'boss_guard', 'boss_vibecode'];
        if (S.boss.superCharge >= 100) list.push('boss_super');
        return list.map((id) => {
          const disguised = Boolean(id === 'boss_vibecode' && S.boss.vibecodeDisguised);
          const localized = localizeBossMove(id, loc, { disguised });
          if (!localized) return null;
          return {
            ...localized,
            disguised,
            phaseLocked: Boolean(id === 'boss_wizard' && S.boss.phase < 2),
            locked: Boolean((S.boss.lockedMoveId && S.boss.lockedMoveId === id) || (id === 'boss_wizard' && S.boss.phase < 2)),
          };
        }).filter(Boolean);
      })(),
    } : { active: false },
    tomorrowPlan: (currentStatus !== 'playing' && !(S.boss && S.boss.active)) ? buildTomorrowPlan(S, loc, getModePolicy(S)) : null,
    stack: (Array.isArray(S.stack) ? S.stack : []).map((b) => ({
      ...b,
      label: resolveStackBlockLabel(b, loc, m ? m.scenarioId : null),
      story: resolveStackBlockStory(b, loc, m ? m.scenarioId : null, getModePolicy(S)),
    })),
    shelf: getShelfItems(S, loc),
    synergies: getActiveSynergies(S, loc),
    trail: { ...(S.trail || {}) },
    mission: {
      id: m.kind,
      scenarioId: m.scenarioId,
      title: resolveMissionTitle(m, loc),
      domain: m.domain,
      domainLabel: resolveMissionDomainLabel(m, loc),
      intro: resolveMissionIntro(m, loc),
      tutorial: m.tutorial,
      checkShift: isCheckShiftStage(S),
      symptomHintsUsed: Number(m.symptomHintsUsed || 0),
      directHintsUsed: Number(m.directHintsUsed || 0),
      stagePeakTokens: Number.isFinite(Number(m.stagePeakTokens)) ? Math.max(0, Math.round(Number(m.stagePeakTokens))) : Math.max(0, Math.round(Number(S.contextK || 0))),
      stageHoursLostOnMistakes: Number.isFinite(Number(m.stageHoursLostOnMistakes)) ? Math.max(0, Math.round(Number(m.stageHoursLostOnMistakes))) : 0,
      stageReviewBounces: Number.isFinite(Number(m.stageReviewBounces)) ? Math.max(0, Math.floor(Number(m.stageReviewBounces))) : (m.stageReviewBounced ? 1 : 0),
      tutorialShieldUsed: Boolean(m.tutorialShieldUsed || (Array.isArray(m.tutorialShieldedNotices) && m.tutorialShieldedNotices.length > 0)),
      tutorialShieldedNotices: Array.isArray(m.tutorialShieldedNotices) ? Array.from(m.tutorialShieldedNotices) : [],
      shelfTrack: buildTutorialShelfTrack(S, loc),
      stageGoals: buildStageGoals(S, loc),
      stage10Milestones: buildStage10Milestones(S, loc),
      stageSummary: buildStageSummary(S, loc),
      offRepo: Boolean(m.offRepo),
      multiTicket: m.multiTicket,
      epicScale: Boolean(m.epicScale),
      bugOnly: Boolean(m.bugOnly),
      publishPr: m.publishPr,
      noisySpec: Boolean(m.noisySpec),
      caprice: (policy.hasLenaCaprices && m.caprice) ? localizeCaprice(m.caprice, loc, { grantsRetroBonus: capriceGrantsRetroBonus(S), hoursLimit: S.hoursLimit }) : null,
      capriceDone: Boolean(policy.hasLenaCaprices && m.capriceDone),
      complications: (m.complications || []).map((c) => ({
        ...c,
        label: c.labelKey
          ? i18nT(loc, c.labelKey)
          : (c.id && COMPLICATION_IDS.has(c.id) ? i18nT(loc, `comp_${c.id}_label`) : (c.label || '')),
      })),
      trailEffects: (m.trailEffects || []).map((tr) => resolveTrailEffect(tr, loc)).filter(Boolean),
      activeMidEvent: resolveMidEventForView(m.activeMidEvent, loc),
      pendingReviewChoice: (() => {
        const resolved = resolveMidEventForView(m.pendingReviewChoice, loc);
        if (!resolved) return null;
        const fixCheck = analyzeReviewFixDeadline(S, resolved);
        const fixHp = getPendingBuildGuaranteedHpLoss(S, resolved);
        resolved.fixCausesDeadlineLoss = fixCheck.fatal;
        resolved.fixLeavesFanoutOnly = fixCheck.fanoutOnly;
        resolved.fixHoursAfter = fixCheck.hoursAfterFix;
        resolved.opensRetro = !resolved.sourceMeta?.multiTicketTicketOnly && shouldOpenCampaignRetro(S);
        resolved.fixGuaranteedHpLoss = fixHp.total;
        resolved.fixRiskZoneHpLoss = fixHp.riskZoneHpLoss;
        resolved.fixCompactedCloseHpLoss = fixHp.compactedCloseHpLoss;
        resolved.fixDebtHpLoss = fixHp.debtHpLoss;
        return resolved;
      })(),
      retroSalvageHealPct: getRetroSalvageHealPct(S),
      ...(m.release && {taskCode:'RELEASE-100',release:{...releaseView(m.release),mapView:releaseMapView(S,key=>i18nT(loc,key))}}),
      ...(m.billing && {taskCode:'BILLING-70',billing:billingView(m,key => i18nT(loc,key))}),
      ...(hasAccessTicket(S) && {taskCode:'AUTH-42'}),
      ...(m.auth && {auth:{...m.auth}}),
      ...(isAnalytics(S) && {taskCode:'ANALYTICS-108',definition:m.definition,reusesIsolation:coveredReport(S)}),
      ...(isAnalytics(S) && m.questionnaire && {
        questionnaire:{...m.questionnaire, draftText:i18nT(loc,'surveyDraft'),
          answerText:m.questionnaireDone ? i18nT(loc,'surveyAnswer') : ''},
      }),
      ...(isPitch(S) && m.pitch && {pitch:{...m.pitch}}),
      pendingGlossaryChoice: m.pendingGlossaryChoice
        ? {
          id: m.pendingGlossaryChoice.id,
          speaker: m.pendingGlossaryChoice.speaker || 'matt',
          emotion: m.pendingGlossaryChoice.emotion || 'explain',
          title: i18nT(loc, m.pendingGlossaryChoice.titleKey),
          prompt: i18nT(loc, m.pendingGlossaryChoice.promptKey),
          impact: isCart(S) ? i18nT(loc,'couponRead') : policy.declarativeForecast
            ? i18nT(loc, 'glossaryImpact', { hours: formatUnit(loc, 'hour', GLOSSARY_FIX_HOURS) })
            : '',
          options: (m.pendingGlossaryChoice.options || []).map((opt, idx) => ({
            id: opt.id,
            title: policy.declarativeForecast
              ? i18nT(loc, idx === 0 ? 'glossary_choice_opt_a' : 'glossary_choice_opt_b')
              : i18nT(loc, opt.titleKey),
            line: i18nT(loc, opt.lineKey),
          })),
        }
        : null,
      pendingWayfinderChoice: m.pendingWayfinderChoice
        ? {
          id: m.pendingWayfinderChoice.id,
          speaker: m.pendingWayfinderChoice.speaker || 'matt',
          emotion: m.pendingWayfinderChoice.emotion || 'explain',
          destination: m.pendingWayfinderChoice.destination || 'spec',
          destinationLabel: m.pendingWayfinderChoice.destination === 'inplace'
            ? i18nT(loc, 'wayfinderDestInplace')
            : i18nT(loc, 'wayfinderDestSpec'),
          title: i18nT(loc, m.pendingWayfinderChoice.titleKey),
          prompt: i18nT(loc, m.pendingWayfinderChoice.promptKey),
          options: (m.pendingWayfinderChoice.options || []).map((opt) => {
            const type = opt.type || 'task';
            return {
              id: opt.id,
              branchId: opt.branchId,
              type,
              typeLabel: localizeWayfinderBranchType(type, loc),
              title: opt.titleKey ? resolveMsg(loc, { key: opt.titleKey, params: opt.titleParams }, opt.title || '') : (opt.title || ''),
              hasFogLink: Boolean(opt.hasFogLink),
              fogHint: opt.hasFogLink ? i18nT(loc, 'wf_choice_fog_hint') : '',
            };
          }),
        }
        : null,
      glossaryWording: (S.shelf && S.shelf.glossaryWording) || null,
      glossaryProofResult: m.glossaryProofResult || null,
      activeSymptoms: getVisibleSymptoms(S, loc),
      allSymptoms: getActiveSymptoms(S, loc),
      prepProgress: getStagePrepProgress(S),
      prepItems: getStagePrepItems(S, loc),
      debtInfo: (() => {
        const debtCleared = Boolean(S.shelf && S.shelf.archDebtCleared);
        const activeMud = Boolean(m.mudDebt && !m.archRefactored);
        const trailDebt = Boolean(S.trail && S.trail.unresolvedDebt > 0 && !debtCleared);
        const debtCount = getActiveDebtCount(S);
        const deepModulesHalved = hasChip(S, 'deep_modules');
        const ironLintActive = hasChip(S, 'iron_lint');
        const taxK = getDebtTaxK(S) || (deepModulesHalved ? 3 : 6);
        const baseImpl = debtCount >= 2 ? 28 : 18;
        const baseSpec = debtCount >= 2 ? 34 : 22;
        const baseSkip = deepModulesHalved ? 9 : 18;
        return {
          activeMud,
          trailDebt,
          debtCount,
          cleared: debtCleared,
          taxK,
          implementRiskPct: deepModulesHalved ? Math.round(baseImpl * 0.5) : baseImpl,
          specRiskPct: deepModulesHalved ? Math.round(baseSpec * 0.5) : baseSpec,
          skipHpPenalty: damageAmount(S, baseSkip),
          deepModulesHalved,
          ironLintActive,
        };
      })(),
      activeDilemmas: getActiveDilemmas(S, loc),
      retroWindow: m.retroWindow,
      retroCleared: m.retroCleared,
      retroReason: m.retroWindow && campaignRetro ? buildCampaignRetroReason(S, loc) : '',
      retroChoices: activeRetroChoices.map((cid) => localizeRetroChip(RETRO_UPGRADES.find((u) => u.id === cid), loc, S)).filter(Boolean),
      ticketsTotal: currentTickets(S),
      ticketsRemaining: currentTickets(S) - (m.ticketsTotal - m.ticketsRemaining),
    },
    bot: {
      emotion: S.botEmotion,
      tornadoActive: localizedZone.id === 'dumb',
      zone: localizedZone,
    },
    feedback: (() => {
      const isLegacyOpening = (S.lastNotice === 'opening' || S.lastNotice === 'levelJumped')
        && Boolean(m && m.scenarioId && SCENARIO_BY_ID.has(m.scenarioId));
      const resolvedIntro = isLegacyOpening ? resolveMissionIntro(m, loc) : null;
      const stamp = bossFeedback
        ? bossFeedback.stamp
        : (typeof S.lastStamp === 'string' && isLegacyOpening && /^ЭТАП\s+\d+$/i.test(S.lastStamp.trim())
          ? i18nT(loc, 'stageStampShort', { n: m.num })
          : resolveMsg(loc, S.lastStamp, ''));
      const strip = bossFeedback || retroStripFeedback(S, loc);
      const consequence = strip
        ? strip.consequence
        : (typeof S.lastConsequence === 'string' && isLegacyOpening && resolvedIntro
          ? resolvedIntro.text
          : resolveMsg(loc, S.lastConsequence, '', S));
      const bark = strip
        ? strip.bark
        : (S.lastBark && !S.lastBark.msgKey && typeof S.lastBark.text === 'string' && isLegacyOpening && resolvedIntro
          ? { speaker: S.lastBark.speaker || resolvedIntro.speaker, emotion: S.lastBark.emotion || resolvedIntro.emotion, text: resolvedIntro.bark }
          : resolveBark(loc, S.lastBark));
      return {
        action: S.lastAction || '',
        ok: S.ok,
        notice: S.lastNotice,
        stamp,
        consequence,
        bark,
        cascade: Array.isArray(S.lastCascade) ? S.lastCascade.slice() : [],
        rolledBack: S.rolledBack,
        repeatMiss: S.repeatMiss,
        cause: S.lastCause,
      };
    })(),
    debrief: (() => {
      const isDailyMode = Boolean(S.daily && S.daily.active);
      const isRunMode = Boolean(S.run && S.run.active);
      const title = isDailyMode
        ? i18nT(loc, 'debrief_title_daily', { cur: Math.min(S.stagesCleared + 1, S.totalStages), total: S.totalStages })
        : isRunMode
          ? i18nT(loc, 'debrief_title_run', { day: S.run.day })
          : i18nT(loc, 'debriefTitle', { n: m ? m.num : 1 });
      const entries = formatDebriefEntries(S.levelLog, loc, S);
      return {
        title,
        count: entries.length,
        entries,
        runEntries: formatDebriefEntries(S.runLog, loc, S),
      };
    })(),
    lastStageDebrief: (() => {
      const last = S.lastStageDebrief;
      if (!last || !Array.isArray(last.entries) || last.entries.length === 0) return null;
      const entries = formatDebriefEntries(last.entries, loc, S);
      const resolvedCloseBark = last.closeBark ? resolveBark(loc, last.closeBark) : null;
      const closeBark = resolvedCloseBark && resolvedCloseBark.text
        ? { ...resolvedCloseBark, speakerName: i18nT(loc, `speaker_${resolvedCloseBark.speaker}`) }
        : null;
      return {
        stageNum: last.stageNum,
        couponVerified: Boolean(last.couponVerified),
        title: i18nT(loc, 'debriefTitle', { n: last.stageNum }),
        result: resolveMsg(loc, last.result),
        closeBark,
        hoursLeft: last.hoursLeft,
        hoursLimit: last.hoursLimit,
        count: entries.length,
        hadEvents: Boolean(last.hadEvents),
        withoutRetro: Boolean(last.withoutRetro),
        symptomHintsUsed: Number(last.symptomHintsUsed || 0),
        directHintsUsed: Number(last.directHintsUsed || 0),
        entries,
      };
    })(),
    actions: (() => {
      const queuedSkills = getHiddenQueuedSkills(S, pinnedSlots.filter(Boolean), loc);
      const ft = (policy.focusedTable && !m.retroWindow && layout.focusedTable) ? layout.focusedTable : null;
      const focused = ft
        ? ft.focusIds.map((id, idx) => describeAction(id, { slotIndex: idx, unaffordable: !legalSet.has(id) }))
        : null;
      const moreSkills = ft
        ? ft.moreSkills.map((id) => describeAction(id, { unaffordable: !legalSet.has(id) }))
        : [];
      const moreBoundaries = ft
        ? ft.moreBoundaries.map((id) => describeAction(id, { affordable: legalSet.has(id), unaffordable: !legalSet.has(id) }))
        : [];
      return {
        skills: rawActions.filter((a) => a.group === 'skill'),
        skillSlots,
        focused,
        moreSkills,
        moreBoundaries,
        focusPhaseKey: ft ? ft.phaseKey : null,
        focusCap: ft ? ft.cap : null,
        queuedCount: queuedSkills.length,
        queuedSkills,
        boundaries,
        retro: rawActions.filter((a) => a.group === 'retro'),
        events: rawActions.filter((a) => a.group === 'event'),
        runMap: rawActions.filter((a) => a.group === 'run_map'),
        runOvertime: rawActions.filter((a) => a.group === 'run_overtime'),
        all: rawActions,
      };
    })(),
  };
}

export function preserveMonotonicRunFlags(target, sourceState = null, opts = {}) {
  if (!target || typeof target !== 'object') return target;
  if (sourceState && typeof sourceState === 'object') {
    const srcSymHints = Number(sourceState.symptomHintsUsed || 0);
    const dstSymHints = Number(target.symptomHintsUsed || 0);
    if (srcSymHints > dstSymHints) {
      target.symptomHintsUsed = srcSymHints;
    }
    const srcHints = Number(sourceState.directHintsUsed || 0);
    const dstHints = Number(target.directHintsUsed || 0);
    if (srcHints > dstHints) {
      target.directHintsUsed = srcHints;
    }
    const srcRetries = Number(sourceState.stageRetries || 0);
    const dstRetries = Number(target.stageRetries || 0);
    target.stageRetries = Math.max(srcRetries, dstRetries);

    const retriedSet = new Set();
    if (Array.isArray(target.retriedStages)) {
      for (const n of target.retriedStages) if (Number.isInteger(n) && n > 0) retriedSet.add(n);
    }
    if (Array.isArray(sourceState.retriedStages)) {
      for (const n of sourceState.retriedStages) if (Number.isInteger(n) && n > 0) retriedSet.add(n);
    }
    target.retriedStages = [...retriedSet].sort((a, b) => a - b);

    const patterns = [];
    const seenPat = new Set();
    const addPattern = (p) => {
      if (typeof p === 'string' && p && !seenPat.has(p)) {
        seenPat.add(p);
        patterns.push(p);
      }
    };
    if (Array.isArray(target.failedAttemptPatterns)) target.failedAttemptPatterns.forEach(addPattern);
    if (Array.isArray(sourceState.failedAttemptPatterns)) sourceState.failedAttemptPatterns.forEach(addPattern);
    if (opts && opts.recordRetry) {
      target.stageRetries = (Number(target.stageRetries) || 0) + 1;
      const stageNum = Number(
        opts.retryStageNum
        || (sourceState.mission && sourceState.mission.num)
        || (target.mission && target.mission.num)
        || 1,
      );
      if (Number.isInteger(stageNum) && stageNum > 0 && !retriedSet.has(stageNum)) {
        retriedSet.add(stageNum);
        target.retriedStages = [...retriedSet].sort((a, b) => a - b);
      }
      if (Array.isArray(sourceState.levelLog)) {
        for (const entry of sourceState.levelLog) {
          if (entry && entry.ok === false && typeof entry.notice === 'string' && entry.notice) {
            addPattern(entry.notice);
          }
        }
      }
    }
    target.failedAttemptPatterns = patterns.slice(-60);
  }
  const forfeited = Boolean(
    (sourceState && sourceState.hardcoreQualified === false)
    || target.hardcoreQualified === false,
  );
  if (forfeited) {
    target.hardcoreQualified = false;
    const prevSettings = (target.settings && typeof target.settings === 'object') ? target.settings : {};
    target.settings = { ...prevSettings, hideBadgesFromAct1: false };
  }
  return target;
}

export function setSettings(S, patch = {}) {
  const mode = resolveMode(S);
  const sanitized = { ...(patch || {}) };
  if (mode !== 'boss' && Object.prototype.hasOwnProperty.call(sanitized, 'hideBadgesFromAct1')) {
    sanitized.hideBadgesFromAct1 = false;
  }
  S.settings = { ...(S.settings || {}), ...sanitized };
  // F10 fix: Once assistance is turned ON at any point, hard-mode qualification is permanently invalidated for this run/fight.
  if (mode !== 'boss' || (sanitized && sanitized.hideBadgesFromAct1 === false)) {
    S.hardcoreQualified = false;
  }
  syncMirrors(S);
  return S.settings;
}

function progress(S) {
  if (S.boss && S.boss.active) {
    return clamp(1 - S.boss.bossHp / Math.max(1, S.boss.bossMaxHp), 0, 1);
  }
  if (S.run && S.run.active) {
    if (S.run.phase === 'finished') return 1;
    return clamp((S.run.completedNodes.length + (S.run.phase === 'stage' ? 0.35 : 0)) / Math.max(5, S.run.day), 0, 0.99);
  }
  const m = S.mission;
  let sub = 0;
  if (S.shelf.docsAgents) sub += 0.05;
  if (m.jargonCleared) sub += 0.07;
  if (m.triaged) sub += 0.07;
  if (m.bugFixed) sub += 0.08;
  if (m.researched) sub += 0.07;
  if (m.questionnaireDone) sub += 0.07;
  if (m.wayfound) sub += 0.09;
  else if (S.shelf.wayfinderMap) sub += 0.03 + 0.03 * S.shelf.wayfinderMap.resolved;
  if (m.grilled) sub += 0.09 + (S.shelf.glossary ? 0.02 : 0);
  if (m.prototyped && m.prototypeReturned) sub += 0.09;
  else if (m.prototyped) sub += 0.06;
  else if (m.handoffReady) sub += 0.03;
  if (m.specDone) sub += 0.07;
  if (m.ticketsDone) sub += 0.07;
  if (m.wizardDone) sub += 0.07;
  if (m.retroWindow) sub = 0.96;
  const healthBonus = (S.repoHealth / S.maxRepoHealth) * 0.012;
  const hourBonus = (S.hoursLeft / Math.max(1, S.hoursLimit)) * 0.008;
  return clamp((S.stagesCleared + Math.min(0.96, sub) + healthBonus + hourBonus) / S.totalStages, 0, 0.999);
}

function rebuildCampaignMissionFromCurrentDefs(m, S) {
  if (!m || typeof m !== 'object') return null;
  const slot = (m.kind && STAGE_SLOT_BY_ID.get(m.kind))
    || STAGE_SLOTS.find((s) => s.num === m.num);
  if (!slot) return null;
  const scenario = (m.scenarioId && SCENARIO_BY_ID.get(m.scenarioId))
    || SCENARIO_BY_ID.get(slot.curatedScenarioId);
  if (!scenario) return null;
  const seed = Number.isFinite(S && S.seed) ? S.seed : 42;
  let step = 0;
  const detRand = () => {
    step += 1;
    return deterministicFloat(seed, slot.num, step, 37);
  };
  const tierCfg = { id: 'standard', extraHours: 0 };
  const fresh = buildScenarioStage(slot, scenario, tierCfg, detRand, {
    campaignRunCount: Number((S && S.campaignRunCount) || 0),
    variedEnv: Boolean(S && S.variedEnv),
    jitter: 0,
  });
  return fresh;
}

function hasStructuralMissionMismatch(oldM, freshM, shelf) {
  if (!oldM || !freshM) return false;
  if (Boolean(freshM.handoffExternal) !== Boolean(oldM.handoffExternal)) return true;
  if (Boolean(freshM.checkShift) !== Boolean(oldM.checkShift)) return true;
  if (Boolean(freshM.offRepo) !== Boolean(oldM.offRepo)) return true;
  if ((freshM.glossaryChoiceId || null) !== (oldM.glossaryChoiceId || null)) return true;
  if (freshM.wayfinderConfig) {
    const oldCfg = oldM.wayfinderConfig;
    const newCfg = freshM.wayfinderConfig;
    if (!oldCfg) return true;
    if (oldCfg.destination !== newCfg.destination) return true;
    if (Boolean(freshM.multiTicket) !== Boolean(oldM.multiTicket)) return true;
    const newHasResearch = (newCfg.tickets || []).some((t) => t.type === 'research');
    const oldHasResearch = (oldCfg.tickets || []).some((t) => t.type === 'research');
    if (newHasResearch && !oldHasResearch) return true;
    const newHasFog = (newCfg.fogOfWar || []).length > 0;
    const oldHasFog = (oldCfg.fogOfWar || []).length > 0;
    if (newHasFog && !oldHasFog) return true;
    const wfMap = shelf && shelf.wayfinderMap;
    if (wfMap) {
      if (wfMap.destination !== newCfg.destination) return true;
      if (newHasFog && (!Array.isArray(wfMap.fogOfWar) || wfMap.fogOfWar.length === 0)) return true;
      if (newHasResearch && !(wfMap.tickets || []).some((t) => t.type === 'research')) return true;
    }
  }
  return false;
}

export function reconcileSavedPersona(st) {
  if (!st || typeof st !== 'object' || !st.persona || typeof st.persona.id !== 'string') return st;
  const fresh = PERSONAS.find((p) => p.id === st.persona.id);
  if (fresh) {
    st.persona = stripPersonaForState(fresh);
  }
  return st;
}

function normalizeMigratedRunLog(rawLog) {
  if (!Array.isArray(rawLog)) return [];
  const out = [];
  for (const e of rawLog.slice(-300)) {
    if (!e || typeof e !== 'object') continue;
    const copy = clone(e);
    const hasStageNum = typeof copy.stageNum === 'number' && Number.isFinite(copy.stageNum) && copy.stageNum > 0;
    if (!hasStageNum) {
      copy.stageNum = null;
      if (!copy.stageTitle) copy.stageTitle = msg('debriefArchiveGroupTitle');
    } else {
      copy.stageNum = Math.floor(copy.stageNum);
    }
    copy.usedDirectHint = Boolean(copy.usedDirectHint);
    if (!Number.isFinite(Number(copy.hoursLost))) copy.hoursLost = 0;
    out.push(copy);
  }
  return out;
}

function migrateCampaignState(rawState, sourceVersion, forPlay) {
  if (
    !rawState
    || typeof rawState !== 'object'
    || !rawState.mission
    || typeof rawState.mission !== 'object'
    || typeof rawState.mission.num !== 'number'
    || !Array.isArray(rawState.stack)
    || !rawState.shelf
    || typeof rawState.shelf !== 'object'
    || Array.isArray(rawState.shelf)
  ) {
    return null;
  }

  // Legacy ADR 0007 remap: fan_out_implement -> spec_fanout
  const remapLegacyRetroList = (arr) => {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (const rawId of arr) {
      const mapped = rawId === 'fan_out_implement' ? 'spec_fanout' : rawId;
      if (mapped && !out.includes(mapped)) out.push(mapped);
    }
    return out;
  };

  // The storage envelope and the campaign rules have independent versions.
  // Replays keep their original rules. Continuing a week uses today's stages.
  const oldRules = rawState.campaignVersion == null || rawState.campaignVersion === 2;
  if (sourceVersion < 5 || (forPlay && oldRules)) {
    const seed = Number.isFinite(Number(rawState.seed)) ? Number(rawState.seed) : 42;
    const tier = Number.isFinite(Number(rawState.tier)) ? Number(rawState.tier) : 2;
    const campaignRunCount = Math.max(0, Math.floor(Number(rawState.campaignRunCount) || 0));
    const oldStageNum = clamp(
      Math.floor(Number(rawState.mission.num || (Number(rawState.stage) || 0) + 1)),
      1,
      CAMPAIGN_STAGE_SLOTS.length,
    );
    const oldTurn = Math.max(0, Math.floor(Number(rawState.turn) || 0));
    const showMigrationNotice = oldStageNum > 1 || oldTurn > 0;

    let step = 0;
    const detRand = () => {
      step += 1;
      return deterministicFloat(seed, oldStageNum, step, 53);
    };
    const idx = oldStageNum - 1;
    const st = campaignBase(seed, tier, detRand, idx);
    const current = st.mission;
    st.mission = null;
    st.campaignRunCount = campaignRunCount;
    st.campaignStart = clamp(Math.floor(Number(rawState.campaignStart) || 1),1,oldStageNum);
    st.stagesCleared = oldStageNum - st.campaignStart;
    st.totalStages = st.campaignTotal - st.campaignStart + 1;

    // Preserve durable Repo Files & compatible subset of 5 campaign Env Guardrails
    const keptChips = remapLegacyRetroList(rawState.shelf.retroChips)
      .filter((id) => CAMPAIGN_RETRO_GUARDRAIL_IDS.includes(id));
    const keptCollected = remapLegacyRetroList(rawState.shelf.collectedRetroChips || rawState.shelf.retroChips)
      .filter((id) => CAMPAIGN_RETRO_GUARDRAIL_IDS.includes(id));
    for (const cid of keptChips) {
      if (!keptCollected.includes(cid)) keptCollected.push(cid);
    }
    const rawChipMeta = (rawState.shelf.retroChipMeta && typeof rawState.shelf.retroChipMeta === 'object')
      ? rawState.shelf.retroChipMeta
      : {};
    const keptMeta = {};
    for (const cid of keptChips) {
      if (rawChipMeta[cid] && typeof rawChipMeta[cid] === 'object') {
        keptMeta[cid] = clone(rawChipMeta[cid]);
      }
    }

    st.shelf.docsAgents = Boolean(rawState.shelf.docsAgents);
    st.shelf.glossary = Boolean(rawState.shelf.glossary);
    st.shelf.adrCount = Math.max(0, Math.floor(Number(rawState.shelf.adrCount) || 0));
    st.shelf.glossaryWording = (rawState.shelf.glossaryWording === 'precise' || rawState.shelf.glossaryWording === 'vague')
      ? rawState.shelf.glossaryWording
      : null;
    st.shelf.archDebtCleared = Boolean(rawState.shelf.archDebtCleared);
    st.shelf.retroChips = keptChips.slice();
    st.shelf.collectedRetroChips = keptCollected.slice();
    st.shelf.retroChipMeta = keptMeta;
    st.shelf.denisBombs = [];

    const oldTrail = (rawState.trail && typeof rawState.trail === 'object') ? rawState.trail : {};
    st.trail.unresolvedDebt = Math.max(0, Math.floor(Number(oldTrail.unresolvedDebt) || 0));
    st.trail.riskBuilds = Math.max(0, Math.floor(Number(oldTrail.riskBuilds) || 0));
    st.trail.tornadoHits = Math.max(0, Math.floor(Number(oldTrail.tornadoHits) || 0));
    st.trail.reviewBounces = Math.max(0, Math.floor(Number(oldTrail.reviewBounces) || 0));
    st.trail.cleanBoundaryStreak = Math.max(0, Math.floor(Number(oldTrail.cleanBoundaryStreak) || 0));
    st.trail.maxCleanBoundaryStreak = Math.max(
      st.trail.cleanBoundaryStreak,
      Math.floor(Number(oldTrail.maxCleanBoundaryStreak) || 0),
    );
    st.trail.skippedGlossary = Boolean(oldTrail.skippedGlossary);
    st.trail.archRefactors = Math.max(0, Math.floor(Number(oldTrail.archRefactors) || 0));
    st.trail.parallelBuilds = Math.max(0, Math.floor(Number(oldTrail.parallelBuilds) || 0));
    st.trail.denisHacksUsed = 0;
    st.trail.reviewPushes = 0;
    st.trail.guardrailIntercepts = 0;
    st.trail.guardrailInterceptCounts = {};

    // Enter once, after restoring the permanent repo files and guardrails.
    enterMissionStage(st, current, false);
    st.turn = 0;
    st.stepSeq = 0;
    st.activeStrip = null;
    st.lastStageDebrief = null;
    st.mission.caprice = null;
    st.mission.retroWindow = false;
    st.mission.pendingReviewChoice = null;
    st.mission.pendingGlossaryChoice = null;
    st.mission.pendingWayfinderChoice = null;
    st.mission.activeMidEvent = null;

    // Strip legacy roguelite fields & initialize v5 counters
    st.repoHealth = 100;
    st.maxRepoHealth = 100;
    st.stability = 100;
    st.maxStability = 100;
    st.score = 0;
    st.hardcoreQualified = false;
    st.settings = { hideBadgesFromAct1: false };
    st.symptomHintsUsed = 0;
    st.directHintsUsed = Math.max(0, Math.floor(Number(rawState.directHintsUsed) || 0));
    st.stageRetries = 0;
    st.retriedStages = [];
    st.failedAttemptPatterns = [];
    st.levelLog = [];
    st.runLog = normalizeMigratedRunLog(rawState.runLog);
    st.playedScenarios = Array.isArray(rawState.playedScenarios) ? rawState.playedScenarios.slice() : [];
    st.playedSkills = Array.isArray(rawState.playedSkills) ? rawState.playedSkills.slice() : [];
    st._rng = (typeof rawState._rng === 'number' && Number.isFinite(rawState._rng))
      ? rawState._rng
      : (Math.imul((seed >>> 0) || 1, 2654435761) >>> 0);

    // Reconcile peakTokens, peakContextStage=null, and riskZoneEntries
    const oldPeakTokens = Math.max(0, Math.round(Number(rawState.peakTokens) || 0));
    const startK = (st.stack || []).reduce((sum, b) => sum + b.tokensK, 0);
    st.peakTokens = Math.max(oldPeakTokens, startK);
    st.peakContextStage = null;
    st.trail.riskZoneEntries = oldPeakTokens > ZONE_THRESHOLDS.SMART_MAX
      ? Math.max(1, Math.floor(Number(oldTrail.riskBuilds) || 0))
      : 0;

    if (sourceVersion === 5) {
      for (const key of ['symptomHintsUsed','stageRetries','goodMoves','badMoves']) {
        st[key] = Math.max(0,Math.floor(Number(rawState[key]) || 0));
      }
      for (const key of ['retriedStages','failedAttemptPatterns']) {
        if (Array.isArray(rawState[key])) st[key] = clone(rawState[key]);
      }
      st.trail.guardrailIntercepts = Math.max(0,Number(oldTrail.guardrailIntercepts) || 0);
      st.trail.guardrailInterceptCounts = clone(oldTrail.guardrailInterceptCounts || {});
    }
    syncMirrors(st, { trackSmartExceed: false, trackContextStats: false });
    syncHandSlots(st);
    return {
      state: st,
      stageRebuilt: true,
      migratedFromLegacy: true,
      showMigrationNotice,
    };
  }

  // Already v5: soft normalization without stage rebuild
  const st = clone(rawState);
  st.mode = 'campaign';
  reconcileSavedPersona(st);
  const legacyCampaign = st.campaignVersion !== 3;
  hydrateLegacyMissionInPlace(st.mission, { isCampaign: legacyCampaign });
  if (Array.isArray(st.future)) {
    for (const fm of st.future) hydrateLegacyMissionInPlace(fm, { isCampaign: legacyCampaign });
  }
  st.repoHealth = 100;
  st.maxRepoHealth = 100;
  st.stability = 100;
  st.maxStability = 100;
  st.score = 0;
  st.hardcoreQualified = false;
  st.settings = { ...(st.settings || {}), hideBadgesFromAct1: false };
  if (typeof st.symptomHintsUsed !== 'number') st.symptomHintsUsed = 0;
  if (typeof st.directHintsUsed !== 'number') st.directHintsUsed = 0;
  if (typeof st.stageRetries !== 'number') st.stageRetries = 0;
  if (!Array.isArray(st.retriedStages)) st.retriedStages = [];
  if (!Array.isArray(st.failedAttemptPatterns)) st.failedAttemptPatterns = [];
  if (typeof st.stepSeq !== 'number') st.stepSeq = 0;
  if (st.peakContextStage === undefined) st.peakContextStage = null;
  if (st.trail && typeof st.trail === 'object') {
    if (typeof st.trail.riskZoneEntries !== 'number') st.trail.riskZoneEntries = 0;
    if (typeof st.trail.guardrailIntercepts !== 'number') st.trail.guardrailIntercepts = 0;
    if (!st.trail.guardrailInterceptCounts || typeof st.trail.guardrailInterceptCounts !== 'object') {
      st.trail.guardrailInterceptCounts = {};
    }
  }
  st.runLog = normalizeMigratedRunLog(st.runLog);
  if ((!Array.isArray(st.handSlots) || st.handSlots.length === 0) && status(st) === 'playing') {
    syncHandSlots(st);
  }
  return {
    state: st,
    stageRebuilt: false,
    migratedFromLegacy: false,
    showMigrationNotice: false,
  };
}

export function migrateSavedCampaign(data, { forPlay = true } = {}) {
  if (!data || typeof data !== 'object' || (data.version !== 3 && data.version !== 4 && data.version !== 5)) return null;
  const migrated = migrateCampaignState(data.state, data.version, forPlay);
  if (!migrated) return null;
  let migratedEntry = null;
  if (migrated.stageRebuilt) {
    migratedEntry = clone(migrated.state);
    // Both versions begin BILLING-70 with the audit. Other branch answers
    // have changed meaning, so never infer them from the old ticket count.
    const st = migrated.state;
    if (forPlay && st.mission.billing && data.state.mission.scenarioId === st.mission.scenarioId
        && Array.isArray(data.state.shelf.wayfinderMap?.tickets)
        && data.state.shelf.wayfinderMap.tickets.some(ticket => ticket?.id === 'wf-res' && ticket.resolved)) {
      applyWithTeaching(st, {id:'wayfinder',target:'audit'});
      st.turn++;
      if (data.state.lastAction === 'clear' && !data.state.stack.length) {
        applyWithTeaching(st, {id:'clear'});
        st.turn++;
      }
    }
  } else if (data.levelEntrySnapshot && typeof data.levelEntrySnapshot === 'object') {
    const entryRes = migrateCampaignState(data.levelEntrySnapshot, data.version, forPlay);
    migratedEntry = entryRes ? entryRes.state : null;
  }
  return {
    ...data,
    version: 5,
    stageRebuilt: migrated.stageRebuilt,
    migratedFromLegacy: migrated.migratedFromLegacy,
    showMigrationNotice: migrated.showMigrationNotice,
    state: migrated.state,
    levelEntrySnapshot: migratedEntry || clone(migrated.state),
  };
}

// Choose the legal targets once. The UI only selects a matching dialog.
function campaignChoices(S,id) {
  if (id==='subagent') {
    const targets=assignmentOptions(S);
    return {targets,workshop:targets[0]?.tickets?'graph':null};
  }
  const graph=graphTargets(S.mission,id);
  if (graph) return {targets:graph,workshop:'graph'};
  const release=releaseTargets(S,id);
  if (release) return {targets:release,workshop:'release'};
  const receipt=receiptTargets(S,id);
  if (receipt) return {targets:receipt,workshop:'receipt'};
  const interview=actOneTargets(S,id);
  if (interview) return {targets:interview};
  return {targets:workshopTargets(S,id),workshop:'standard'};
}

// --- Exported GAME_RULES Contract ---

export const GAME_RULES = {
  config: {
    id: 'skill-grill',
    title: 'Скилл-Гриль',
    subtitle: 'Прожарь идею раньше, чем сгорит агент',
    family: 'card-roguelite',
    smartZoneLimit: SMART_ZONE_LIMIT,
    zoneThresholds: ZONE_THRESHOLDS,
    totalStages: STAGE_SLOTS.length,
    browserTier: 2,
    acts: ACTS,
    levels: STAGE_SLOTS,
    campaignStageSlots: CAMPAIGN_STAGE_SLOTS,
    comicStrips: COMIC_STRIPS,
    epilogueArchetypes: EPILOGUE_ARCHETYPES,
    epilogueTeamFates: EPILOGUE_TEAM_FATES,
    personas: PERSONAS,
    denisHacks: DENIS_HACKS,
    lenaCaprices: LENA_CAPRICES,
    trophies: TROPHIES,
    scenarios: SCENARIO_POOL,
    domains: DOMAINS,
    castEmotions: CAST_EMOTIONS,
    runNodeTypes: RUN_NODE_TYPES,
    midStageEvents: MID_STAGE_EVENTS,
    dailyModifiers: DAILY_MODIFIERS,
    codexCategories: CODEX_CATEGORIES,
    codex: SKILL_CODEX,
    phaseBoundaryTree: PHASE_BOUNDARY_TREE,
    skills: SKILLS,
    dilemmas: DILEMMAS,
    introduces: INTRODUCES,
    retroUpgrades: RETRO_UPGRADES,
    synergies: SYNERGIES,
  },
  MODE_POLICIES,
  resolveMode,
  getModePolicy,
  getHandoffCapK,
  isTwoStepDiagnoseActive,
  getD4CompromiseFactors,
  assignmentOptions,
  canNightSubagentPrecheck,
  selectFocusedTable,
  buildCampaignStage,
  campaignForecast,
  tokenCost,
  hourCost,
  chooseOptimalAction,
  getContextZone,
  getEffectiveSmartMax,
  getCompactMinK,
  getRetroSalvageHealPct,
  getGuaranteedActionHpLoss,
  getSubagentNetAfterK,
  getCompactAfterK,
  getDeclarativeGuardrailPreviews,
  getEndHygieneFactKey,
  classifyCampaignRetroTrigger,
  getHandoffPreview,
  getSubagentPreview,
  getClearPreview,
  isRetroTakeAction,
  classifyReviewDefect,
  getReviewRisk,
  isGlossaryMismatchBouncePending,
  getShelfItems,
  getActiveSynergies,
  getActiveDilemmas,
  getActiveSymptoms,
  getViewModel,
  computeShift,
  computeRank,
  getMaxRetroSlots,
  getAvailableDenisHack,
  buildBossCertificateJson,
  buildAgentsMdSnippet,
  computeEpilogueArchetype,
  dateToDailySeed,
  getDailyDayNumber,
  getDailyInfo,
  formatDailyMoveStrip,
  buildDailyShareText,
  buildReleasePassData,
  DUEL_PAYLOAD_VERSION,
  DUEL_RULESET_VERSION,
  createDuelPayload,
  encodeDuelPayload,
  decodeDuelPayload,
  parseDuelFromSearch,
  buildDuelUrl,
  buildDuelShareText,
  isDuelMatchingView,
  buildDuelBannerData,
  buildDuelVerdictData,
  buildTomorrowPlan,
  hasOpenWork,
  recommendAction,
  requestHint,
  preserveMonotonicRunFlags,
  setSettings,
  syncHandSlots,
  migrateSavedCampaign,
  reconcileSavedPersona,
  shouldOpenCampaignRetro,
  isCampaignRetroMode,
  CAMPAIGN_RETRO_GUARDRAIL_IDS,
  CAMPAIGN_RETRO_FILE_BY_ID,
  onRestore(S) {
    if (S && (!Array.isArray(S.handSlots) || S.handSlots.length === 0) && status(S) === 'playing') {
      syncHandSlots(S);
    }
  },
  makeLevelState(seed, levelIndex, tools, options = {}) {
    return startState(seed, 2, tools.rand, levelIndex, options);
  },
  makeCampaignState(seed, tools, options = {}) {
    return startState(seed, 2, tools.rand, options.stageIndex ?? 0, options);
  },
  makeRunState(seed, tools, options = {}) {
    return startRunState(seed, tools, options);
  },
  makeDailyState(dateStr, tools, options = {}) {
    return startDailyState(dateStr, tools, options);
  },
  makeBossState(seed, tools, options = {}) {
    return startBossState(seed, tools, options);
  },
  init(seed, tools, options = {}) {
    return startState(seed, 2, tools.rand, 0, options);
  },
  status,
  progress,
  phase(S) {
    if (S.run && S.run.active && S.run.phase !== 'stage') return S.run.phase;
    return S.mission.beat || 'opening';
  },
  actions(S) {
    const m = S.mission;
    const shelfCount = (S.shelf && Array.isArray(S.shelf.retroChips)) ? S.shelf.retroChips.length : 0;
    const retroSlotCount = (!isCampaignRetroMode(S) && m && m.retroWindow && shelfCount >= getMaxRetroSlots(S)) ? shelfCount : 0;
    return legalActionIds(S).map((id) => {
      const meta = SKILLS[id] || { id, group: 'skill', modelInvoked: false };
      const {targets,workshop}=getModePolicy(S).projectHistory ? campaignChoices(S,id) : {};
      const isRetroPick = id === 'retro-a' || id === 'retro-b' || id === 'retro-c' || id === 'retro-log';
      return {
        id,
        type: id,
        ...(targets?.length && { target:targets[0].target,...(workshop && {workshop}),
          targets:id==='subagent' && targets.length>1 ?
            targets.map(job=>({...job,forecast:campaignForecast(S,id,job.target)})) : targets }),
        ...((m.release && id==='begin-demo' || S.project && m.pendingGlossaryChoice && id.startsWith('glossary_')) && {consumesTurn:false}),
        ...(getModePolicy(S).projectHistory && { forecast: campaignForecast(S, id) }),
        group: meta.group,
        cost: tokenCost(S, id),
        hours: hourCost(S, id),
        hourCost: hourCost(S, id),
        reviewRisk: getReviewRisk(S, id),
        modelInvoked: Boolean(meta.modelInvoked),
        idle: id === 'wait',
        replaceSlotCount: isRetroPick ? retroSlotCount : 0,
      };
    });
  },
  tags(S, act) {
    return evaluateTags(S, act.id);
  },
  apply(S, act) {
    applyWithTeaching(S, act);
  },
  knownSkills(levelNum) {
    return [...knownSkills(levelNum)];
  },
  env: {
    observe,
    task({ difficulty }, random) {
      return {
        campaignVersion: 3,
        tier: clamp(Number(difficulty ?? 2), 0, 2),
        offset: 1 + Math.floor(random() * 97),
      };
    },
    setup(S, task) {
      let word = (S.seed ^ Math.imul(task.spec.offset, 2654435761)) >>> 0;
      const random = () => {
        word = (Math.imul(word, 1664525) + 1013904223) >>> 0;
        return word / 4294967296;
      };
      delete S.project;
      Object.assign(S, startState(S.seed, task.spec.tier, random, 0, { variedEnv: true, campaignVersion: task.spec.campaignVersion ?? 2 }));
    },
    verify(S) {
      const outcome = status(S);
      const policy = getModePolicy(S);
      if (!policy.hasRankAndScore) {
        const wonBonus = outcome === 'won' ? 500 : 0;
        const stagesPts = (S.stagesCleared || 0) * 100;
        const spareHoursTotal = (S.trail && S.trail.spareHoursTotal) || 0;
        const sparePts = Math.max(0, spareHoursTotal) * 15;
        const mistakePenalty = (S.badMoves || 0) * 25;
        const tornadoPenalty = ((S.trail && S.trail.tornadoHits) || 0) * 80;
        const bouncePenalty = ((S.trail && S.trail.reviewBounces) || 0) * 20;
        const rlScore = Math.max(0, wonBonus + stagesPts + sparePts - mistakePenalty - tornadoPenalty - bouncePenalty);
        return {
          success: outcome === 'won',
          outcome,
          score: rlScore,
          metrics: {
            stagesCleared: S.stagesCleared,
            spareHoursTotal,
            retroChips: S.shelf.retroChips.length,
            peakTokens: S.peakTokens,
            goodMoves: S.goodMoves,
            badMoves: S.badMoves,
            tornadoHits: S.trail.tornadoHits,
            reviewBounces: (S.trail && S.trail.reviewBounces) || 0,
            archRefactors: S.trail.archRefactors,
          },
        };
      }
      return {
        success: outcome === 'won',
        outcome,
        score: computeRank(S).score,
        metrics: {
          stagesCleared: S.stagesCleared,
          retroChips: S.shelf.retroChips.length,
          repoHealth: S.repoHealth,
          stability: S.repoHealth,
          peakTokens: S.peakTokens,
          goodMoves: S.goodMoves,
          badMoves: S.badMoves,
          tornadoHits: S.trail.tornadoHits,
          archRefactors: S.trail.archRefactors,
        },
      };
    },
    counterfactual(S) {
      const alt = clone(S);
      alt._rng = (alt._rng ^ 0x5bd1e995) >>> 0;
      if (alt.future && alt.future.length > 1) {
        alt.future = alt.future.slice().reverse();
      }
      return [alt];
    },
  },
};

if (typeof window !== 'undefined') window.GAME_RULES = GAME_RULES;
if (typeof globalThis !== 'undefined') globalThis.GAME_RULES = GAME_RULES;

export default GAME_RULES;
