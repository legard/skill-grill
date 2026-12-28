import { demoMove } from './demo.js';
import { limitRelease, recordRelease, enterRelease, releaseTargets, releaseMove, receiveReleaseAnswers } from './release.js';
import { receiptTargets, isReceipt } from './receipts.js';
import { graphTargets, graphFor, pendingContract, contractTarget, schedule } from './build-graph.js';
import { defineChurn, reportInputs, transferReport, verifyReport, answerBilling, writeBillingPlan, billingInputs, chartBilling, enterThursday, authInputs, recordAudit, authSession, agreePolicy, verifyGuest } from './thursday.js';
import { actOneTargets, checkoutRetest, currentTickets, manualBuild, nextTicket } from './act-one.js';
import { isAnalytics, askIrina, deliverAnswer, connectDemo, explainPitch, isPitch, pitchDraft, sharePitch, ambiguousCoupon, couponRule, writeCouponSpec, cartPacket, transferCart, isCart, recordCouponTrial, workshopTargets } from './workshops.js';
import { projectSavings, enterProject, recordProjectMove } from './project.js';
import { prepareSources, sourceJobs, requiredInputs as projectInputs } from './sources.js';
// Pure deterministic rules engine for «Скилл-Гриль» (Skill Grill) — Round 06.
// Zero DOM dependencies — runs identically in browser (ES module + window.GAME_RULES) and Node.

import {
  CAMPAIGN_RETRO_FILE_BY_ID,
  CAMPAIGN_RETRO_GUARDRAIL_IDS,
  DIAGNOSE_FIX_HOURS,
  GLOSSARY_FIX_HOURS,
  MODE_POLICIES,
  SMART_ZONE_LIMIT,
  TIER_CONFIG,
  ZONE_THRESHOLDS,
  barkDesc,
  clamp,
  cloneData as clone,
  computeRank,
  createBaseGameState,
  deterministicFloat,
  getContextZoneCore,
  getModePolicy,
  isCampaignRetroMode,
  msg,
  nextStateRand,
  resolveMode,
  shuffleDeterministic,
} from './domain-core.js';
import {
  ACTS,
  CAST_EMOTIONS,
  COMIC_STRIPS,
  DOMAINS,
  EPILOGUE_ARCHETYPES,
  EPILOGUE_TEAM_FATES,
  PERSONAS,
  SCENARIO_POOL,
  STAGE_SLOTS,
  CAMPAIGN_STAGE_SLOTS,
  TROPHIES,
  buildCampaignQueue,
  buildCampaignStage,
  buildVariedEnvQueue,
  computeEpilogueArchetype,
} from './scenarios.js';
import {
  DENIS_HACKS,
  LENA_CAPRICES,
  MID_STAGE_EVENTS,
  OT6_SHIFT_GUARDRAIL_IDS,
  OVERTIME_MILESTONE_TWISTS,
  RUN_NODE_TYPES,
  advanceRunStage,
  applyOvertimeEntryEvent,
  applyRunMapChoice,
  applyRunOvertimeChoice,
  buildRunDayFork,
  countClearedOvertimeDays,
  getAvailableDenisHack as getAvailableDenisHackCore,
  getCapriceExcludeIds,
  getOvertimeDayLabel,
  getOvertimeMilestoneTwist,
  getOvertimeSmartMax,
  getSpareCapriceThreshold,
  isFreeRunVictoryLocked,
  makeRunMapMission,
  maybeTriggerMidStageEvent as maybeTriggerMidStageEventCore,
  pickLenaCaprice,
  stripRunNodeForState,
} from './run.js';
import {
  DAILY_MODIFIERS,
  applyDailyOutcome,
  buildDailyQueue,
  dateToDailySeed,
  getDailyDayNumber,
  getDailyInfo,
  recomputeDailyStats,
  stripDailyModifierForState,
} from './daily.js';
import {
  DUEL_PAYLOAD_VERSION,
  DUEL_RULESET_VERSION,
  buildDuelBannerData,
  buildDuelShareText,
  buildDuelUrl,
  buildDuelVerdictData,
  createDuelPayload,
  decodeDuelPayload,
  encodeDuelPayload,
  isDuelMatchingView,
  parseDuelFromSearch,
} from './duels.js';
import {
  buildAgentsMdSnippet,
  buildTomorrowPlan,
  getCodex,
  getCodexCategories,
  getPhaseBoundaryTree,
} from './codex.js';
import {
  DEFAULT_LOCALE,
  ensureLocale,
  t as i18nT,
} from './i18n/index.js';
import { chooseOptimalAction } from './solver.js';
import {
  BOSS_ATTACKS,
  BOSS_MOVES,
  BOSS_REMATCH_PATTERNS,
  applyBossAction as applyBossActionCore,
  buildBossCertificateJson,
  startBossState as startBossStateCore,
} from './boss.js';
import { createHintsSubsystem } from './hints.js';
import {
  CURATED_SHELF_PREVIEW_OVERRIDES,
  DOMAIN_CONFLICT_KINDS,
  SHELF_PREVIEW_ARTIFACTS,
  createViewModelSubsystem,
  evaluateOutcomeTrophies,
  migrateTrophyIds,
} from './view-model.js';

export {
  BOSS_ATTACKS,
  BOSS_MOVES,
  BOSS_REMATCH_PATTERNS,
  CAMPAIGN_RETRO_FILE_BY_ID,
  CURATED_SHELF_PREVIEW_OVERRIDES,
  DOMAIN_CONFLICT_KINDS,
  SHELF_PREVIEW_ARTIFACTS,
  buildBossCertificateJson,
  evaluateOutcomeTrophies,
  migrateTrophyIds,
  CAMPAIGN_RETRO_GUARDRAIL_IDS,
  DAILY_MODIFIERS,
  DENIS_HACKS,
  DIAGNOSE_FIX_HOURS,
  DUEL_PAYLOAD_VERSION,
  DUEL_RULESET_VERSION,
  EPILOGUE_TEAM_FATES,
  LENA_CAPRICES,
  MODE_POLICIES,
  OT6_SHIFT_GUARDRAIL_IDS,
  OVERTIME_MILESTONE_TWISTS,
  PERSONAS,
  SMART_ZONE_LIMIT,
  TROPHIES,
  ZONE_THRESHOLDS,
  applyDailyOutcome,
  buildAgentsMdSnippet,
  buildDuelBannerData,
  buildDuelShareText,
  buildDuelUrl,
  buildDuelVerdictData,
  buildTomorrowPlan,
  chooseOptimalAction,
  computeRank,
  countClearedOvertimeDays,
  createDuelPayload,
  dateToDailySeed,
  decodeDuelPayload,
  encodeDuelPayload,
  getDailyDayNumber,
  getDailyInfo,
  getModePolicy,
  getOvertimeDayLabel,
  getOvertimeMilestoneTwist,
  getOvertimeSmartMax,
  isCampaignRetroMode,
  isDuelMatchingView,
  isFreeRunVictoryLocked,
  parseDuelFromSearch,
  recomputeDailyStats,
  resolveMode,
};

// Tracker skills requiring /setup-matt-pocock-skills (docs/agents + tracker config).
const TRACKER_SKILLS = new Set([
  'to-spec',
  'to-tickets',
  'triage',
  'wayfinder',
  'implement-spec',
]);

// Complete metadata for every skill card, phase-boundary control, and Round 06 run/event action.
function skillDef(id, { cmd, shortCmd, group = 'skill', suit = 'flow', modelInvoked = false, requiresSetup = false, baseTokens = 0, hours = 1, dilemma = null } = {}) {
  return {
    id,
    ...(cmd !== undefined ? { cmd } : {}),
    ...(shortCmd !== undefined ? { shortCmd } : {}),
    group,
    suit,
    modelInvoked,
    requiresSetup,
    baseTokens,
    hours,
    dilemma,
  };
}

export const SKILLS = {
  setup: skillDef('setup', { cmd: '/setup-matt-pocock-skills', shortCmd: '/setup', baseTokens: 12 }),
  grill: skillDef('grill', { cmd: '/grill-with-docs', shortCmd: '/grill-with-docs', baseTokens: 22, hours: 2, dilemma: 'grill-vs-docs' }),
  'grill-me': skillDef('grill-me', { cmd: '/grill-me', shortCmd: '/grill-me', baseTokens: 14, dilemma: 'grill-vs-docs' }),
  'to-spec': skillDef('to-spec', { cmd: '/to-spec', shortCmd: '/to-spec', requiresSetup: true, baseTokens: 24 }),
  'to-tickets': skillDef('to-tickets', { cmd: '/to-tickets', shortCmd: '/to-tickets', requiresSetup: true, baseTokens: 22 }),
  implement: skillDef('implement', { cmd: '/implement', shortCmd: '/implement', suit: 'build', baseTokens: 20, dilemma: 'serial-vs-parallel' }),
  'implement-spec': skillDef('implement-spec', { cmd: '/implement-spec', shortCmd: '/implement-spec', suit: 'build', requiresSetup: true, baseTokens: 28, dilemma: 'serial-vs-parallel' }),
  triage: skillDef('triage', { cmd: '/triage', shortCmd: '/triage', suit: 'rescue', requiresSetup: true, baseTokens: 16 }),
  diagnose: skillDef('diagnose', { cmd: '/diagnosing-bugs', shortCmd: '/diagnosing-bugs', suit: 'rescue', modelInvoked: true, baseTokens: 24, hours: 2 }),
  arch: skillDef('arch', { cmd: '/improve-codebase-architecture', shortCmd: '/improve-codebase-architecture', suit: 'health', baseTokens: 20, dilemma: 'debt-vs-speed' }),
  research: skillDef('research', { cmd: '/research', shortCmd: '/research', suit: 'rescue', modelInvoked: true, baseTokens: 8 }),
  prototype: skillDef('prototype', { cmd: '/prototype', shortCmd: '/prototype', suit: 'detour', modelInvoked: true, baseTokens: 20 }),
  questionnaire: skillDef('questionnaire', { cmd: '/to-questionnaire', shortCmd: '/to-questionnaire', suit: 'detour', baseTokens: 14 }),
  wizard: skillDef('wizard', { cmd: '/wizard', shortCmd: '/wizard', suit: 'detour', modelInvoked: true, baseTokens: 14 }),
  'wait-what': skillDef('wait-what', { cmd: '/wait-what', shortCmd: '/wait-what', suit: 'rescue', baseTokens: 6 }),
  wayfinder: skillDef('wayfinder', { cmd: '/wayfinder', shortCmd: '/wayfinder', suit: 'detour', requiresSetup: true, baseTokens: 18 }),
  clear: skillDef('clear', { cmd: '/clear', shortCmd: '/clear', group: 'boundary', suit: 'boundary', dilemma: 'risk-vs-clear' }),
  handoff: skillDef('handoff', { cmd: '/handoff', shortCmd: '/handoff', group: 'boundary', suit: 'boundary' }),
  subagent: skillDef('subagent', { cmd: 'Subagent', shortCmd: 'Subagent', group: 'boundary', suit: 'boundary', baseTokens: 4, dilemma: 'risk-vs-clear' }),
  compact: skillDef('compact', { cmd: '/compact', shortCmd: '/compact', group: 'boundary', suit: 'boundary', dilemma: 'risk-vs-clear' }),
  'retro-a': skillDef('retro-a', { cmd: '/retro', group: 'retro', suit: 'retro', hours: 0 }),
  'retro-b': skillDef('retro-b', { cmd: '/retro', group: 'retro', suit: 'retro', hours: 0 }),
  'retro-c': skillDef('retro-c', { cmd: '/retro', group: 'retro', suit: 'retro', hours: 0 }),
  'retro-salvage-hours': skillDef('retro-salvage-hours', { group: 'retro', suit: 'retro', hours: 0 }),
  'retro-salvage-heal': skillDef('retro-salvage-heal', { group: 'retro', suit: 'retro', hours: 0 }),
  denis_hack: skillDef('denis_hack', { group: 'hack', suit: 'build', hours: 0 }),
  'retro-log': skillDef('retro-log', { group: 'retro', suit: 'retro', hours: 0 }),
  retro_skip: skillDef('retro_skip', { group: 'retro', suit: 'boundary', hours: 0 }),
  review_fix: skillDef('review_fix', { cmd: 'review_fix', group: 'event', suit: 'rescue' }),
  review_push: skillDef('review_push', { cmd: 'review_push', group: 'event', suit: 'build', hours: 0 }),
  choose_node_0: skillDef('choose_node_0', { cmd: 'choose_node_0', group: 'run_map', hours: 0 }),
  choose_node_1: skillDef('choose_node_1', { cmd: 'choose_node_1', group: 'run_map', hours: 0 }),
  finish_run: skillDef('finish_run', { cmd: 'finish_run', group: 'run_overtime', hours: 0 }),
  enter_overtime: skillDef('enter_overtime', { cmd: 'enter_overtime', group: 'run_overtime', suit: 'build', hours: 0 }),
  wait: skillDef('wait', { cmd: 'wait', group: 'idle', suit: 'idle' }),
};

const DILEMMAS = {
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
    effect: 'Режет налог, риск и урон Кома грязи вдвое, 1-й /improve-codebase-architecture за 0 ч (0k в OT6+) и +4% репо за чистый /improve-codebase-architecture',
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
  // Wave M4: 4 new /retro Guardrails (2 standard + 2 cursed trade-offs)
  {
    id: 'prompt_cache',
    name: 'Кэш промпта CLAUDE.md',
    effect: '1-й шаг планирования на этапе (−8k токенов) и −6% риска [Спека] при чистой SPEC.md',
    rarity: 'common',
    perStageUses: 1,
    bark: { speaker: 'bot', emotion: 'smart', text: 'Кэш промпта сэкономил 8k на старте!' },
  },
  {
    id: 'handoff_relay',
    name: 'Эстафета /handoff',
    effect: '1-й /handoff на этапе за 0 ч со сжатием Стека до 30k, а /prototype и /wayfinder −6k',
    rarity: 'rare',
    perStageUses: 1,
    bark: { speaker: 'matt', emotion: 'approve', text: 'Чистая передача ветки за 0 ч и 30k!' },
  },
  {
    id: 'blitz_grill',
    name: 'Блиц-гриль на скорости',
    effect: '/grill-with-docs стоит 1 ч, а /to-spec — 0 ч, но оба шага добавляют +10k в Стек',
    rarity: 'cursed',
    cursed: true,
    perStageUses: null,
    bark: { speaker: 'lena', emotion: 'urgent', text: 'Спека в два раза быстрее — следи за Стеком!' },
  },
  {
    id: 'glass_cannon_tdd',
    name: 'Жёсткий CI-гейт',
    effect: '/implement и /diagnose стоят −8k и −12% риска ревью, но правка ревью +1 ч и пуш +10% урона репо',
    rarity: 'cursed',
    cursed: true,
    perStageUses: null,
    bark: { speaker: 'matt', emotion: 'skeptic', text: 'Строгий гейт режет риск — срыв дорог!' },
  },
];

export const SYNERGIES = RETRO_UPGRADES;

// Progressive skill introduction by stage number (1..10).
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

const SCENARIO_BY_ID = new Map(SCENARIO_POOL.map((sc) => [sc.id, sc]));

// --- Locale-Agnostic Message Descriptors (ADR-0001) ---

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

// --- Context Zone, Stack & Shelf helpers ---

export function getMaxRetroSlots(S) {
  if (isCampaignRetroMode(S)) return CAMPAIGN_RETRO_GUARDRAIL_IDS.length;
  return (S && S.persona && S.persona.retroSlots) || 4;
}

export function getEffectiveSmartMax(S) {
  let maxK = (S && S.mission && S.mission.smartZoneOverride) || ZONE_THRESHOLDS.SMART_MAX;
  if (S && S.persona && S.run && S.run.active && (S.run.overtimeDay || 0) > 0 && S.persona.smartZoneBonusK && maxK < ZONE_THRESHOLDS.SMART_MAX) {
    maxK = Math.min(ZONE_THRESHOLDS.SMART_MAX, maxK + Number(S.persona.smartZoneBonusK));
  }
  if (S && hasChip(S, 'async_senior')) {
    const shrinkK = isOt6ZeroHourLocked(S) ? 8 : 15;
    maxK = Math.max(45, maxK - shrinkK);
  }
  if (S && S.mission && S.mission.contextDriftPenaltyK > 0) {
    maxK = Math.max(45, maxK - S.mission.contextDriftPenaltyK);
  }
  return maxK;
}

export function getHandoffCapK(S) {
  if (getModePolicy(S).focusedTable) return 32;
  if (S && hasChip(S, 'handoff_relay')) return isOt6ZeroHourLocked(S) ? 24 : 30;
  return 42;
}

function coveredReport(S) {
  return Boolean(isAnalytics(S) && S.project?.billing?.accessId
    && S.project.billing.accessId === S.project.access?.id);
}

function getActiveDebtCount(S) {
  if (coveredReport(S) || (S?.mission?.release && S.project.access)) return 0;
  const m = S && S.mission;
  const isV2 = getModePolicy(S).focusedTable;
  const stageMud = (m && m.mudDebt && !m.archRefactored && !(isV2 && m.archPlanned && !m.auth?.exception)) ? 1 : 0;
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

function getRetroSalvageHealPct(S) {
  const missionMult = (S && S.mission && Number.isFinite(S.mission.healMult)) ? S.mission.healMult : 1;
  const personaMult = (S && S.persona && S.run && S.run.active && Number.isFinite(S.persona.healMult)) ? S.persona.healMult : 1;
  return Math.max(1, Math.round(15 * missionMult * personaMult));
}

export function applyHeal(S, rawAmount) {
  if (!S || rawAmount <= 0 || !getModePolicy(S).hasRepoHealth) return 0;
  const missionMult = (S.mission && Number.isFinite(S.mission.healMult)) ? S.mission.healMult : 1;
  const personaMult = (S.persona && S.run && S.run.active && Number.isFinite(S.persona.healMult)) ? S.persona.healMult : 1;
  const delta = Math.round(rawAmount * missionMult * personaMult);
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

function isOt6ZeroHourLocked(S) {
  return Boolean(S && S.mission && S.mission.freeActionsCap === 0);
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

function trimStackToCap(S, cap, { preservePrefixes = [] } = {}) {
  let total = S.stack.reduce((sum, b) => sum + b.tokensK, 0);
  if (total <= cap) return;
  let excess = total - cap;
  for (let i = 0; i < S.stack.length && excess > 0; i++) {
    const b = S.stack[i];
    if (preservePrefixes.length > 0 && typeof b.id === 'string' && preservePrefixes.some((p) => b.id.startsWith(p))) {
      continue;
    }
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

function getNightShiftSubKey(S) {
  const m = S && S.mission;
  if (!m) return 'shiftNightSub';
  if (m.retroWindow) return 'shiftNightSubRetro';
  if (m.pendingReviewChoice) return 'shiftNightSubReview';
  if (m.release && m.release.candidate) return 'shiftNightSubDemo';
  if (m.offRepo || isPitch(S)) return 'shiftNightSubDeliverPlan';
  if (m.billing) return 'shiftNightSubToSpec';
  return 'shiftNightSub';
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
    ...(Number.isFinite(p.healMult) ? { healMult: p.healMult } : {}),
    ...(p.smartZoneBonusK ? { smartZoneBonusK: p.smartZoneBonusK } : {}),
    ...(p.ot6FloorProtected ? { ot6FloorProtected: true } : {}),
    ...(p.overtimeGlossaryDiscountK ? { overtimeGlossaryDiscountK: p.overtimeGlossaryDiscountK } : {}),
    ...(p.retroOnAllRunDays ? { retroOnAllRunDays: true } : {}),
    ...(p.fastGrill ? { fastGrill: true } : {}),
    ...(p.noDenisHacks ? { noDenisHacks: true } : {}),
    ...(p.startScopeBloatedK ? { startScopeBloatedK: p.startScopeBloatedK } : {}),
  };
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
  if (stageNum === 6) return true;
  if (stageNum === 8 && Number(S.campaignStart || 1) <= 6 && Number(S.trail?.retroCount || 0) < 2) return true;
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
  {
    id: 'stage6_anchor',
    reasonKey: 'retro_reason_stage6_anchor',
    match: (S, m) => Number(m.num || (S.stage + 1) || 1) === 6,
    candidates: () => ['spec_fanout', 'fresh_glossary', 'smart_compact'],
  },
  {
    id: 'stage8_anchor',
    reasonKey: 'retro_reason_stage8_anchor',
    match: (S, m) => Number(m.num || (S.stage + 1) || 1) === 8,
    candidates: () => ['smart_compact', 'spec_fanout', 'double_review'],
  },
];

function classifyCampaignRetroTrigger(S) {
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
      if (dailyMod === 'no_subagent' && (u.id === 'subagent_pool' || u.id === 'async_senior')) return false;
      if (dailyMod === 'single_implement' && (u.id === 'spec_fanout' || u.id === 'monorepo_steroids')) return false;
      if (nextM) {
        if (u.id === 'auto_wizard' && !nextM.humanWall) return false;
        if (u.id === 'handoff_relay' && !nextM.uiFog && !nextM.epicScale && !nextM.handoffExternal) return false;
        if (u.id === 'deep_modules' && !nextM.mudDebt && dailyMod !== 'denis_mud' && !(S.trail && S.trail.unresolvedDebt > 0)) return false;
        if (u.id === 'fresh_glossary' && !nextM.jargonFog && dailyMod !== 'jargon_storm') return false;
        if ((u.id === 'spec_fanout' || u.id === 'monorepo_steroids') && !nextM.multiTicket) return false;
      }
    }
    return true;
  });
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

export function getCompactMinK(S) {
  const smartMax = getEffectiveSmartMax(S);
  return Math.max(55, smartMax - 25);
}

function isRetroTakeAction(actionId) {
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
  if (S.mission?.release?.savedDemo && ['to-spec','to-tickets'].includes(actionId)) return 0;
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
  if (!isCampaignRetroMode(S) && actionId === 'handoff' && hasChip(S, 'handoff_relay') && getSynergyUsesLeft(S, 'handoff_relay') > 0 && freeOk) return 0;
  if (actionId === 'to-spec' && hasChip(S, 'blitz_grill') && freeOk) return 0;
  if (actionId === 'implement-spec' && hasChip(S, 'monorepo_steroids') && freeOk) return 0;
  if ((actionId === 'subagent' || actionId === 'research') && hasChip(S, 'async_senior') && freeOk) return 0;
  if (actionId === 'clear') {
    const hasQuick = hasChip(S, 'quick_clear') && getSynergyUsesLeft(S, 'quick_clear') > 0;
    const hasClearTax = Boolean((hasChip(S, 'iron_lint') || (S.mission && S.mission.clearTax)) && !needsWayfinderClear(S));
    if (hasClearTax) {
      return hasQuick ? 1 : 2;
    }
    if (hasQuick && freeOk) return 0;
  }
  if (actionId === 'subagent' && hasChip(S, 'subagent_pool') && getSynergyUsesLeft(S, 'subagent_pool') > 0 && freeOk) return 0;
  if (!isCampaignRetroMode(S) && actionId === 'diagnose' && hasChip(S, 'glass_cannon_tdd')) return 1;
  if (actionId === 'grill' && ((S.persona && S.persona.fastGrill && S.run && S.run.active) || hasChip(S, 'blitz_grill'))) return 1;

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

function targetAdjustedWorkTokens(S, actionId, target, base) {
  const m = S && S.mission;
  if (!m || !target) return base;
  if (m.auth && actionId === 'grill' && target === 'allow_b') return Math.max(4, base - 6);
  if (m.billing && actionId === 'wayfinder_pick_lag') {
    if (target === 'daily') return Math.max(2, base - 4);
    if (target === 'instant') return base + 12;
  }
  if (isAnalytics(S) && actionId === 'questionnaire') {
    if (target === 'irina-brief') return Math.max(4, base - 4);
    if (target === 'denis') return Math.max(4, base - 4) + 14;
  }
  if (isAnalytics(S) && actionId === 'grill' && (target === 'gross' || target === 'new')) {
    return Math.max(4, base - 4);
  }
  if (m.release && actionId === 'prototype' && target === 'short-path') {
    return Math.max(4, base - 6);
  }
  return base;
}

export function tokenCost(S, actionId, target = undefined) {
  if (isPitch(S) && actionId === 'grill') return 8;
  const base = targetAdjustedWorkTokens(S, actionId, target, workTokens(S, actionId));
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
    if (actionId === 'wayfinder_pick_sync' && S.mission.billing.lagMinutes === 1440) return 2;
    if (actionId.startsWith('wayfinder_pick_')) return 6;
    if (actionId === 'to-spec') return 12;
  }
  if (actionId === 'diagnose' && getModePolicy(S).projectHistory && S.mission.bugOnly) return 28 - projectSavings(S,actionId) + getDebtTaxK(S);

  if (actionId === 'denis_hack') {
    const hack = getAvailableDenisHack(S);
    if (!hack) return 0;
    if (hack.id === 'hack_make_pretty') return 8;
    if (hack.id === 'hack_force_push') return 6;
    if (hack.id === 'hack_skip_tests') return 4;
    return 0;
  }
  if (String(actionId).startsWith('wayfinder_pick_')) {
    if (S && S.mission && S.mission.pendingWayfinderChoice) return 0;
    return tokenCost(S, 'wayfinder');
  }
  const meta = SKILLS[actionId];
  const base = meta ? meta.baseTokens : 0;
  if (base === 0) return 0;
  if (actionId === 'wait-what') return base; // Honest fixed +6k plain-language re-pitch
  if (actionId === 'subagent') {
    if (hasChip(S, 'async_senior')) return 0;
    if (hasChip(S, 'subagent_pool') && getSynergyUsesLeft(S, 'subagent_pool') > 0) return 0;
    return base; // Unified +4k everywhere!
  }
  // OT6+ (freeActionsCap === 0): auto_wizard converts 1st /wizard per stage into a 0k action!
  const ot6Locked = isOt6ZeroHourLocked(S);
  if (!isCampaignRetroMode(S) && actionId === 'wizard' && hasChip(S, 'auto_wizard') && getSynergyUsesLeft(S, 'auto_wizard') > 0 && ot6Locked) {
    return 0;
  }

  let mult = 1;
  if (S.shelf && S.shelf.glossary) mult *= 0.75; // GLOSSARY.md cuts thinking tokens by 25%

  let flat = -projectSavings(S,actionId);
  const freeOk = canUseFreeAction(S);
  const smartMaxNow = getEffectiveSmartMax(S);
  if (!isCampaignRetroMode(S) && (actionId === 'implement' || actionId === 'diagnose') && hasChip(S, 'tdd_seams')) flat -= 6;
  if (!isCampaignRetroMode(S) && actionId === 'arch' && hasChip(S, 'deep_modules') && getSynergyUsesLeft(S, 'deep_modules') > 0 && ot6Locked) flat -= 8;
  if (!isCampaignRetroMode(S) && (actionId === 'implement' || actionId === 'diagnose') && hasChip(S, 'glass_cannon_tdd')) flat -= 8;
  if (!isCampaignRetroMode(S) && actionId === 'implement-spec' && hasChip(S, 'spec_fanout')) flat -= 8;
  if (!isCampaignRetroMode(S) && actionId === 'to-tickets' && hasChip(S, 'spec_fanout')) flat -= 6;
  if (!isCampaignRetroMode(S) && actionId === 'implement' && S.shelf && S.shelf.spec && hasChip(S, 'spec_fanout')) flat -= 4;
  if (!isCampaignRetroMode(S) && hasChip(S, 'handoff_relay')) {
    if (actionId === 'prototype' || actionId === 'wayfinder') flat -= 6;
    else if (ot6Locked && (actionId === 'grill' || actionId === 'to-spec')) flat -= 6;
  }
  if (!isCampaignRetroMode(S) && hasChip(S, 'auto_wizard') && (actionId === 'research' || actionId === 'questionnaire')) {
    flat -= 4;
  }
  if (!isCampaignRetroMode(S) && actionId === 'research' && hasChip(S, 'async_senior') && ot6Locked) {
    flat -= 10;
  }
  if (!isCampaignRetroMode(S) && ['grill', 'grill-me', 'to-spec', 'to-tickets', 'diagnose', 'arch'].includes(actionId) && hasChip(S, 'prompt_cache') && getSynergyUsesLeft(S, 'prompt_cache') > 0) {
    flat -= 8;
  }
  if (hasChip(S, 'monorepo_steroids')) {
    if (!ot6Locked) {
      if (actionId === 'implement-spec') flat += 8;
      else if (actionId === 'to-tickets') flat -= 6;
    } else if (actionId === 'implement-spec' || actionId === 'implement') {
      flat -= 8;
    }
  }
  if (hasChip(S, 'blitz_grill')) {
    if (actionId === 'to-spec' && freeOk) flat += 10;
    else if (actionId === 'grill' && ot6Locked) flat -= 6;
    else if (actionId === 'grill-me') flat -= 4;
  }
  if (hasChip(S, 'yolo_deploy')) {
    if (S.contextK > smartMaxNow) flat -= 6;
    else if (['implement', 'implement-spec', 'diagnose'].includes(actionId)) flat -= 6;
  }
  if (!isCampaignRetroMode(S) && S.mission && (S.mission.quickClearDiscountK || 0) > 0) {
    flat -= S.mission.quickClearDiscountK;
  }
  if (!isCampaignRetroMode(S) && S.mission && (S.mission.subagentPoolDiscountK || 0) > 0) {
    flat -= S.mission.subagentPoolDiscountK;
  }
  if (
    S.mission
    && S.mission.overtimeMilestoneTwist
    && S.mission.overtimeMilestoneTwist.skillDiscountK > 0
    && ['grill', 'grill-me', 'to-spec', 'to-tickets', 'implement', 'implement-spec', 'diagnose', 'arch'].includes(actionId)
  ) {
    flat -= S.mission.overtimeMilestoneTwist.skillDiscountK;
  }
  if (
    S.persona && S.persona.overtimeGlossaryDiscountK > 0
    && S.run && S.run.active && (S.run.overtimeDay || 0) >= 1
    && S.shelf && S.shelf.glossary
    && ['diagnose', 'arch', 'implement', 'implement-spec'].includes(actionId)
  ) {
    flat -= Number(S.persona.overtimeGlossaryDiscountK);
  }

  // Tech debt tax (halved by deep_modules synergy, zeroed permanently by archDebtCleared!)
  if (actionId !== 'arch' && !(S.mission && S.mission.offRepo)) {
    flat += getDebtTaxK(S);
  }

  // SG-AUD-17: Friday 18:00 bloat adds ongoing context pressure across active skills (keeps session hot beyond turn 1)
  const dailyMod = S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;
  if (
    dailyMod === 'friday_95k'
    && ['grill', 'to-spec', 'to-tickets', 'research', 'questionnaire', 'triage', 'diagnose', 'implement', 'implement-spec'].includes(actionId)
  ) {
    flat += 4;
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
      && !m.bugFixed;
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
      if (factors.length > 0) {
        let risk = hasContractReview(S) ? 45 : 100;
        if (m.num === 9 && S.project?.billing?.sync === 'stream') risk = Math.max(0, risk - 10);
        return risk;
      }
      if (m.release?.shortPrototype) return 30;
      return 0;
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
    if (m.auth?.exception) standardsRisk += 35;
    if (m.analyticsBriefRisk) specRisk += m.analyticsBriefRisk;
    if (m.churnReviewRisk >= 100) return 100;
    if (m.churnReviewRisk) specRisk += m.churnReviewRisk;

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
    if (m.windowCompacted) specRisk += (smartComp && m.smartCompactOt6Clean) ? 0 : (smartComp ? 6 : 16);
    if (m.noisySpec) specRisk += 15;
    if (!S.shelf.glossary) standardsRisk += 12;
    if (debtCount > 0) {
      const baseDebtRisk = debtCount >= 2 ? 28 : 18;
      standardsRisk += deepMod ? Math.round(baseDebtRisk * 0.5) : baseDebtRisk;
    }
    if (!m.noisySpec && !m.specCompacted && hasActiveChip('prompt_cache')) {
      specRisk = Math.max(0, specRisk - 6);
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
      specRisk += (smartComp && m.smartCompactOt6Clean) ? 0 : (smartComp ? 6 : 25);
    }
    if (S.repoHealth < 60) specRisk += 18;
    if (debtCount > 0) {
      const baseDebtRisk = debtCount >= 2 ? 34 : 22;
      standardsRisk += deepMod ? Math.round(baseDebtRisk * 0.5) : baseDebtRisk;
    }
    if (hasActiveChip('monorepo_steroids')) specRisk += isOt6ZeroHourLocked(S) ? 6 : 12;
    if (hasActiveChip('spec_fanout')) specRisk = Math.max(0, specRisk - 10);
    if (!m.noisySpec && !m.specCompacted && hasActiveChip('prompt_cache')) {
      specRisk = Math.max(0, specRisk - 6);
    }
  }

  if (m.multiTicket && !m.offRepo && m.grillSource === 'stack') {
    specRisk += 10;
  }
  if (m.ciFlakeActive) {
    specRisk += 12;
  }
  if (m.overtimeMilestoneTwist && m.overtimeMilestoneTwist.reviewRiskBonus > 0) {
    specRisk += m.overtimeMilestoneTwist.reviewRiskBonus;
  }
  if (S.persona && S.persona.standardsRiskPenalty && S.run && S.run.active) {
    standardsRisk += Number(S.persona.standardsRiskPenalty);
  }
  if (S.shelf && S.shelf.glossary && hasActiveChip('fresh_glossary')) {
    standardsRisk = Math.max(0, standardsRisk - 8);
  }

  let risk = standardsRisk + specRisk;
  if (actionId === 'implement' && hasActiveChip('glass_cannon_tdd')) {
    risk = Math.max(0, risk - 12);
  }
  if (yoloMod && afterK <= smartMax) {
    risk = Math.max(0, risk - 10);
  }
  if ((m.quickClearRiskCut || 0) > 0) {
    risk = Math.max(0, risk - m.quickClearRiskCut);
  }
  if ((m.autoWizardRiskCut || 0) > 0) {
    risk = Math.max(0, risk - m.autoWizardRiskCut);
  }

  if (m.subagentReviewed) {
    const ot6SubagentBoost = isOt6ZeroHourLocked(S) && (hasActiveChip('subagent_pool') || hasActiveChip('async_senior'));
    risk = Math.round(risk * (ot6SubagentBoost ? 0.45 : 0.55));
  }
  if (S.shelf && S.shelf.glossary && hasActiveChip('double_review')) {
    const cut = m.noisySpec ? 20 : 15;
    risk = Math.max(0, risk - cut);
  }
  if (S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_ts_ignore')) {
    risk += 15;
  }
  if (S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_skip_tests')) {
    risk += 10;
  }
  if (m.finalStageDenisHackRisk) {
    risk += m.finalStageDenisHackRisk;
  }
  if (m.overtimeRiskMult && m.overtimeRiskMult > 1) {
    risk = Math.round(risk * m.overtimeRiskMult);
  }
  let strictUnreviewedFanout = false;
  if (m.strictReview) {
    if (risk > 0) {
      risk = Math.round(risk * 1.5);
    }
    if (
      actionId === 'implement-spec'
      && !m.subagentReviewed
      && !(S.shelf && S.shelf.glossary && hasActiveChip('double_review'))
    ) {
      // Deterministic Strict /code-review gate: parallel /implement-spec without a Subagent pre-check
      // (or double_review + GLOSSARY.md) always triggers a review; clean Smart Zone single /implement has 0% RNG bounce.
      strictUnreviewedFanout = true;
      risk = 100;
    }
  }
  if (m.tutorial) risk = 0;

  return clamp(risk, 0, strictUnreviewedFanout ? 100 : (m.strictReview ? 90 : 85));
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
    && !m.bugFixed;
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

function damageAmount(S, raw, { skipYoloMult = false } = {}) {
  if (!getModePolicy(S).hasRepoHealth) return 0;
  const inSideMode = Boolean((S.run && S.run.active) || (S.daily && S.daily.active));
  if (S.stage === 0 && !inSideMode) return Math.max(4, Math.round(raw * 0.5));
  let mult = (inSideMode || S.stage >= 3) ? 1.25 : 1;
  if (S.mission && S.mission.overtimeDmgMult) mult *= S.mission.overtimeDmgMult;
  if (!skipYoloMult && hasChip(S, 'yolo_deploy')) mult *= 1.5;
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
  if (midEvents.includes('ci_flake')) add('subagent_pool', 'double_review', 'tdd_seams');
  if (midEvents.includes('scope_creep')) add('subagent_pool', 'spec_fanout', 'prompt_cache');
  if (midEvents.includes('context_drift')) add('quick_clear', 'handoff_relay', 'prompt_cache');
  if (m.bugActive || m.bugOnly) add('tdd_seams', 'subagent_pool');
  if (m.epicScale) add('handoff_relay', 'quick_clear', 'spec_fanout');
  if (m.uiFog) add('handoff_relay', 'smart_compact', 'quick_clear', 'double_review');
  if (m.backlogChaos) add('subagent_pool', 'quick_clear');
  if (m.externalUnknown) add('subagent_pool', 'fresh_glossary');
  if (m.multiTicket) add('prompt_cache', 'spec_fanout', 'clean_pr', 'double_review');
  if (m.publishPr) add('clean_pr', 'double_review');
  add('prompt_cache', 'tdd_seams', 'quick_clear', 'clean_pr');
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
  const rareChoices = (S.mission && (S.mission.rareRetroReward || S.mission.preOt6Rebuild)) ? 3 : 2;
  const wantCount = Math.min(3, Math.max(2, personaChoices, capriceChoices, rareChoices));
  const available = getEligibleRetroUpgrades(S);
  const salt = (S.stage + 1) * 43 + ((S.run && S.run.day) || 0) * 19 + (S.stagesCleared || 0) * 11;

  // SG-AUD-07 / SG-PX-11: Pre-OT6 Pit-Stop rebuild window (end of OT5 / Day 10) filters out ALL 7 0h-shifting guardrails!
  if (S.mission && S.mission.preOt6Rebuild && S.run && S.run.active) {
    const owned = new Set((S.shelf && S.shelf.retroChips) || []);
    const ot6PoolAll = RETRO_UPGRADES.filter((u) => !owned.has(u.id) && !OT6_SHIFT_GUARDRAIL_IDS.has(u.id));
    const ot6Fresh = available.filter((u) => !OT6_SHIFT_GUARDRAIL_IDS.has(u.id));
    const source = ot6Fresh.length >= 3 ? ot6Fresh : (ot6PoolAll.length > 0 ? ot6PoolAll : available);
    const shuffled = shuffleDeterministic(source, S.seed, salt + 61);
    return shuffled.slice(0, Math.min(3, shuffled.length)).map((u) => u.id);
  }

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
      if (dailyMod === 'heavy_logs') addCtx('subagent_pool', 'prompt_cache');
      if (dailyMod === 'clear_tax') addCtx('quick_clear', 'smart_compact', 'subagent_pool');
      if (dailyMod === 'no_subagent') addCtx('smart_compact', 'prompt_cache', 'quick_clear');
      if (nextM.uiFog || nextM.epicScale) addCtx('handoff_relay');
      if (nextM.multiTicket) addCtx('prompt_cache', 'spec_fanout', 'tdd_seams', 'double_review');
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

function hasBlockingOpenWork(S, { ignoreJargon = false } = {}) {
  const m = S.mission;
  if (!m) return false;
  if (!ignoreJargon && m.jargonFog && !m.jargonCleared) return true;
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
  // SG-AUD-06: Under no_compact, clearing after SPEC.md is saved on Repo Files or flushing a bloated pre-grill stack loses no thread.
  const dailyMod = S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;
  if (dailyMod === 'no_compact') {
    if (m.multiTicket && m.specDone && S.shelf.spec && (S.contextK > 45 || m.windowCompacted)) return true;
    if (!m.grilled && S.contextK >= 95) return true;
  }
  // Round 11 P1 fix: In active Night Shift (all required day work on Shelf!), /clear at >=30k is ALWAYS valid!
  // Fix #66 alignment (non-Overtime): flushing the stack also clears mid-stage jargon when all real work (incl. arch survey) is saved on Repo Files.
  const inRunOvertime = Boolean(S.run && S.run.active && (S.run.overtimeDay || 0) > 0);
  const onlyJargonLeftOnSingle = Boolean(
    !inRunOvertime
    && !m.multiTicket
    && m.jargonFog
    && !m.jargonCleared
    && !hasBlockingOpenWork(S, { ignoreJargon: true })
    && !(m.archSurveyed && !m.archPlanned),
  );
  if (!m.multiTicket && (!hasBlockingOpenWork(S) || onlyJargonLeftOnSingle) && (
    S.contextK + tokenCost(S, 'implement') > getEffectiveSmartMax(S)
    || S.contextK >= 30
    || m.windowCompacted
  )) {
    return true;
  }
  return false;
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
    || m.ciFlakeActive
  )) {
    return true;
  }
  if (m.ciFlakeActive) return true;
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
  const hasSmart = !isCampaignRetroMode(S) && hasChip(S, 'smart_compact');
  const ot6FirstClean = hasSmart && isOt6ZeroHourLocked(S) && getSynergyUsesLeft(S, 'smart_compact') > 0;
  const ratio = hasSmart ? (ot6FirstClean ? 0.28 : 0.34) : 0.45;
  return Math.max(8, Math.round(prevK * ratio));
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
  const cost = tokenCost(S, id, target);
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
  const hoursAfter = S.hoursLeft - hours;
  const hoursAfterRework = S.hoursLeft - hours - rework;
  const deadlineRisk = hoursAfter < 0
    ? 100
    : (reviewRisk > 0 && hoursAfterRework < 0 ? reviewRisk : 0);
  return { ...(build && {build}), ...(ticket && {ticket}), hours, cost, nextK, requirements, reviewRisk, deadlineRisk, rework, inputs:requiredInputs(S,id),
    ...(followUp && {followUp}),
    ...(restoreInputs.length && {restoreInputs}),
    ...(glossaryCheck && {conditionalRework:rework-couponFix+GLOSSARY_FIX_HOURS}),
    hoursAfter, hoursAfterRework };
}

export function legalActionIds(S) {
  return computeHandLayout(S).legalIds;
}

// --- Canonical Recommendation (used by explicit P hint & solver verification) ---

function getDebtSettlementHpLoss(S) {
  const m = S && S.mission;
  if (!m || !m.mudDebt || m.archRefactored || m.archPlanned) return 0;
  const baseDebt = hasChip(S, 'deep_modules') ? 14 : 18;
  return damageAmount(S, baseDebt, { skipYoloMult: true });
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
    const immediateHpLoss = getDenisHackImmediateHpLoss(S, hack);
    const closesBugOnly = Boolean(
      m.bugOnly
      && ((hack.id === 'hack_ts_ignore' && (!m.humanWall || m.wizardDone))
        || (hack.id === 'hack_copypaste' && m.bugFixed && m.humanWall && !m.wizardDone))
    );
    const closesForcePush = Boolean(
      hack.id === 'hack_force_push'
      && m.multiTicket
      && m.ticketsDone
      && (m.ticketsRemaining || 0) <= 1,
    );
    const closesStage = closesBugOnly || closesForcePush;
    const compactedCloseHpLoss = (closesStage && hasCompactedPenalty) ? 4 : 0;
    const debtHpLoss = closesStage ? getDebtSettlementHpLoss(S) : 0;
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

export function getAvailableDenisHack(S) {
  return getAvailableDenisHackCore(S, { getEffectiveSmartMax });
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
  const forcePushBombHours = (
    getModePolicy(S).hasDenisShortcuts
    && S.shelf
    && Array.isArray(S.shelf.denisBombs)
    && S.shelf.denisBombs.includes('hack_force_push')
  ) ? -1 : 0;
  const carryBonus = S.nextStageBonusHours || 0;
  S.nextStageBonusHours = 0;
  const baseMinH = nextMission.overtimeMinHours || 5;
  const minH = (nextMission.runNodeType === 'friday_boss' && forcePushBombHours === 0)
    ? Math.max(baseMinH, 16)
    : baseMinH;
  const baseBudgetWithoutCarry = nextMission.hoursBudget - (nextMission.bonusHoursCarry || 0);
  // In OT6+, hotfix_gremlin (+1h) does NOT bypass the Overtime floor (SG-AUD-08).
  // Persona rules are 100% transparent: Matt's ot6FloorProtected protects him from -1h on OT6+ floor-budget nodes; no hidden Denis overrides.
  const ot6Floored = Boolean(
    nextMission.overtimeDay >= 6
    && (nextMission.overtimeFloored || baseBudgetWithoutCarry <= baseMinH),
  );
  const effectivePersonaHours = (ot6Floored && personaHours < 0 && S.persona && S.persona.ot6FloorProtected)
    ? 0
    : personaHours;
  const effectiveGremlinHours = (ot6Floored && gremlinHours > 0) ? 0 : gremlinHours;
  S.hoursLimit = Math.max(minH, nextMission.hoursBudget + carryBonus + effectivePersonaHours + effectiveGremlinHours + forcePushBombHours);
  S.hoursLeft = S.hoursLimit;

  if (effectiveGremlinHours > 0) {
    markSynergyTriggered(S, 'hotfix_gremlin');
  }
  if (hasChip(S, 'async_senior')) {
    markSynergyTriggered(S, 'async_senior');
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

  // Overtime diversified event rotation on entry (bugOnly, debt_audit, debt_spike/ci_flake/context_drift)
  applyOvertimeEntryEvent(S, nextMission, { hasChip, consumeSynergyUse });

  const hasHotContextTwist = Boolean(nextMission.overtimeMilestoneTwist && nextMission.overtimeMilestoneTwist.startStackBonusK > 0);
  const hasLenaScope = Boolean(S.persona && S.persona.startScopeBloatedK && S.run && S.run.active);
  const applyGremlinPenalty = effectiveGremlinHours > 0;
  const hasCopyBomb = Boolean(getModePolicy(S).hasDenisShortcuts && S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_copypaste'));
  // Cap base stack before pushing cursed/persona blocks; reserve 14k headroom for hotfix_gremlin so it NEVER bypasses its +14k penalty while respecting 138k max start stack (SG-AUD-08)!
  const baseCap = nextMission.overtimeDay > 0 ? 138 : 124;
  trimStackToCap(S, applyGremlinPenalty ? Math.min(baseCap, 138 - 14) : baseCap);
  if (hasHotContextTwist) {
    S.stack.push({
      id: `ot-hot-context-${S.stage + 1}`,
      kind: 'logs',
      msgKey: 'stack_ot_hot_context',
      tokensK: nextMission.overtimeMilestoneTwist.startStackBonusK,
      noise: true,
      jargon: false,
      ephemeral: true,
      compacted: false,
      clarified: false,
    });
  }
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
  if (applyGremlinPenalty) {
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
  if (hasHotContextTwist || hasLenaScope || applyGremlinPenalty || hasCopyBomb) {
    const postCap = (nextMission.overtimeDay > 0 || applyGremlinPenalty || hasCopyBomb) ? 138 : 134;
    trimStackToCap(S, postCap, { preservePrefixes: applyGremlinPenalty ? ['gremlin-noise-'] : [] });
  }
  nextMission.quickClearDiscountK = 0;
  nextMission.quickClearRiskCut = 0;
  nextMission.subagentPoolDiscountK = 0;
  nextMission.autoWizardRiskCut = 0;
  nextMission.smartCompactOt6Clean = false;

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
  nextMission.stageUsedGrillMe = false;
  nextMission.stageClears = 0;
  nextMission.ciFlakeActive = false;
  nextMission.contextDriftPenaltyK = 0;
  nextMission.denisHackUsedThisStage = false;
  nextMission.capriceDone = false;
  nextMission.spareCapriceBlockerHours = 0;
  if (getModePolicy(S).hasLenaCaprices && !nextMission.tutorial && (nextMission.act >= 2 || (S.run && S.run.active) || (S.daily && S.daily.active))) {
    const dailyModId = nextMission.dailyModifierId || (S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null);
    const excludeIds = getCapriceExcludeIds(nextMission, {
      dailyModId,
      startStack: S.stack,
      effectiveSmartMax: getEffectiveSmartMax(S),
      hoursLimit: S.hoursLimit,
      hasGlossary: Boolean(S.shelf && S.shelf.glossary),
      knownHasFanout: knownSkills(nextMission.num || 1, S).has('implement-spec'),
      chips: (S.shelf && S.shelf.retroChips) || [],
      persona: S.persona || null,
      freeActionsCap: nextMission.freeActionsCap,
      hasDocsAgents: Boolean(S.shelf && S.shelf.docsAgents),
      debtCount: getActiveDebtCount(S),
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

  // --- Run mode branching progression ---
  if (S.run && S.run.active) {
    advanceRunStage(S, tookRetro, { onTheEdge }, {
      computeRank,
      withOnTheEdgeStamp,
      getCollectedRetroChipSet,
      totalRetroCount: RETRO_UPGRADES.length,
      pickRetroChoices,
      resetStageShelf,
      enterMissionStage,
      syncMirrors,
    });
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

// --- Deterministic Mid-Stage Events (oauth_wall, jargon_burst, ci_flake, context_drift, scope_creep) ---


function getDenisHackImmediateHpLoss(S, hack) {
  if (!hack) return 0;
  const m = S && S.mission;
  if (hack.id === 'hack_ts_ignore' && m && m.bugOnly) return 16;
  if (hack.id === 'hack_force_push') return 12;
  return 10;
}

function maybeTriggerMidStageEvent(S, lastActionId, tools = null) {
  maybeTriggerMidStageEventCore(S, lastActionId, {
    knownSkills,
    getEffectiveSmartMax,
    hasChip,
    consumeSynergyUse,
    recordGuardrailIntercept,
    guardrailInterceptMsg,
    pushStackBlock,
    syncMirrors,
    nextRand: () => nextStateRand(S, tools),
  });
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
  denisHackId = null,
  denisHackOnFinalStage = false,
  riskyBuild = false,
  reviewClean = true,
  fixedReview = false,
} = {}) {
  const denisHackMeta = denisHackId ? { denisHackId, denisBombArmed: true } : {};
  const m = S.mission;
  if (!offRepoFinish) m.prMerged = true;
  if (riskyBuild) m.riskyBuild = true;
  m.ticketsRemaining = 0;
  m.activeMidEvent = null;
  if (S.shelf.tickets) S.shelf.ticketsDoneCount = S.shelf.ticketsTotal;

  // Dilemma 3 settlement
  let debtOutcome = null;
  let debtRehabMeta = {};
  if (m.mudDebt && !m.archRefactored) {
    if (m.archPlanned && !m.auth?.exception) {
      m.archRefactored = true;
      m.archCleaned = true;
      S.shelf.archDebtCleared = true;
      S.trail.archRefactors += 1;
      S.trail.unresolvedDebt = 0;
      applyHeal(S, m.runNodeType === 'debt_audit' ? 15 : 10);
      if (hasChip(S, 'deep_modules')) {
        applyHeal(S, 4);
        markSynergyTriggered(S, 'deep_modules');
      }
      if (getModePolicy(S).hasRankAndScore) S.score += 30;
      debtOutcome = 'cleared';
      // SG-AUD-08: In Free Run, clean /improve-codebase-architecture defuses 1 Denis Time Bomb
      // and rehabilitates 1 Denis Hack (restoring S-rank eligibility once all hacks are repaid!).
      if (S.run && S.run.active) {
        const hadBomb = Boolean(S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.length > 0);
        const hadUnrehab = (S.trail.denisHacksUsed || 0) > (S.trail.denisHacksRehabilitated || 0);
        if (hadBomb) {
          S.shelf.denisBombs.shift();
        }
        if (hadUnrehab) {
          S.trail.denisHacksRehabilitated = (S.trail.denisHacksRehabilitated || 0) + 1;
        }
        if (hadBomb || hadUnrehab) {
          const remaining = Math.max(0, (S.trail.denisHacksUsed || 0) - (S.trail.denisHacksRehabilitated || 0));
          debtRehabMeta = {
            rehabilitatedHack: true,
            restoredSRank: remaining === 0,
          };
        }
      }
      // Clean debt_audit entry with 0 prior debt grants 1 shuffled repo guardrail (never guaranteed #1 deep_modules!) or +1h if slots full
      if (m.debtAuditCleanEntry && S.run && S.run.active) {
        const repoPool = ['tdd_seams', 'double_review', 'clean_pr', 'prompt_cache', 'deep_modules'];
        const owned = new Set(S.shelf.retroChips || []);
        const unowned = repoPool.filter((cid) => !owned.has(cid));
        const shuffled = shuffleDeterministic(unowned, S.seed, (S.stage + 1) * 37 + (S.run.day || 1) * 19);
        const grantId = shuffled[0] || null;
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
      S.trail.unresolvedDebt = (S.trail.unresolvedDebt || 0) + 1;
      S.shelf.archDebtCleared = false;
      debtOutcome = m.archSurveyed ? 'unplanned' : 'skipped';
    }
  } else if (m.deferredDebtByHack) {
    m.deferredDebtByHack = false;
    S.trail.unresolvedDebt = (S.trail.unresolvedDebt || 0) + 1;
    S.shelf.archDebtCleared = false;
  }
  if (m.auth) verifyGuest(S);
  if (isAnalytics(S)) verifyReport(S, { fixedReview });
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
  let capriceCompletedId = null;
  if (getModePolicy(S).hasLenaCaprices && m.caprice && !m.denisHackUsedThisStage) {
    const cid = m.caprice.id;
    const spareThreshold = getSpareCapriceThreshold(S.hoursLimit || 8, m);
    const met = (cid === 'no_compact' && !m.stageCompacted && !m.noisySpec)
      || (cid === 'spare_4h' && S.hoursLeft >= spareThreshold)
      || (cid === 'clean_smart' && !m.stageExceededSmart)
      || (cid === 'zero_mistakes' && (m.stageMistakes || 0) === 0 && (m.stageTornadoHits || 0) === 0 && !m.stageReviewBounced)
      || (cid === 'glossary_first' && Boolean(S.shelf && S.shelf.glossary) && !m.stageUsedGrillMe)
      || (cid === 'no_risk_build' && !m.riskyBuild && !riskyBuild)
      || (cid === 'single_clear_cap' && (m.stageClears || 0) <= 1);
    if (met) {
      m.capriceDone = true;
      capriceCompletedId = cid;
      if (getModePolicy(S).hasRankAndScore) S.score += m.caprice.bonusScore || 60;
    }
  }
  const capriceMeta = capriceCompletedId
    ? { capriceCompleted: true, capriceId: capriceCompletedId }
    : {};

  // Active Synergies on clean build/review/PR! (Round 11: do NOT let spec_fanout mute reactive cast barks!)
  // Off-repo pitches never run build/code-review/PR pipelines, so skip those synergies.
  let synBark = null;
  if (!offRepoFinish && !isCampaignRetroMode(S)) {
    if (hasChip(S, 'iron_lint')) {
      markSynergyTriggered(S, 'iron_lint');
    }
    if (reviewClean && S.shelf.glossary && hasChip(S, 'double_review')) {
      markSynergyTriggered(S, 'double_review');
      if (!m.stageReviewBounced && !m.denisHackUsedThisStage && m.publishPr) {
        applyHeal(S, 4);
      }
      synBark = barkDesc('matt', 'approve', 'synergy_double_review_bark');
    }
    if (reviewClean && S.shelf.glossary && hasChip(S, 'fresh_glossary')) {
      markSynergyTriggered(S, 'fresh_glossary');
    }
    if (reviewClean && !m.denisHackUsedThisStage && hasChip(S, 'clean_pr') && (m.publishPr || m.bugOnly || (m.runNodeType === 'debt_audit' && m.archRefactored))) {
      markSynergyTriggered(S, 'clean_pr');
      if (m.publishPr || (m.runNodeType === 'debt_audit' && m.archRefactored)) {
        S.nextStageBonusHours = (S.nextStageBonusHours || 0) + 1;
      }
      applyHeal(S, 4);
      synBark = barkDesc('lena', 'happy', 'synergy_clean_pr_bark');
    }
    if (reviewClean && actionId === 'implement-spec' && hasChip(S, 'spec_fanout')) {
      markSynergyTriggered(S, 'spec_fanout');
      applyHeal(S, 4);
    }
    if (reviewClean && m.humanWall && m.wizardDone && !m.denisHackUsedThisStage && hasChip(S, 'auto_wizard')) {
      markSynergyTriggered(S, 'auto_wizard');
      applyHeal(S, 4);
    }
    if (reviewClean && !m.denisHackUsedThisStage && hasChip(S, 'yolo_deploy')) {
      if (onTheEdge) {
        markSynergyTriggered(S, 'yolo_deploy');
        S.nextStageBonusHours = (S.nextStageBonusHours || 0) + 1;
      } else if (!riskyBuild && !m.riskyBuild && (m.publishPr || m.bugOnly || (m.runNodeType === 'debt_audit' && m.archRefactored))) {
        markSynergyTriggered(S, 'yolo_deploy');
        applyHeal(S, 4);
      }
    }
  }

  // SG-PX-11 / SG-A3-10: Rotating Overtime milestone twist rewards strictly on clean day completion (0 mistakes, 0 review bounces, 0 shortcuts, 0 tornadoes).
  const milestoneClean = (m.stageMistakes || 0) === 0
    && !m.stageReviewBounced
    && reviewClean
    && !m.denisHackUsedThisStage
    && (m.stageTornadoHits || 0) === 0;
  if (
    S.run && S.run.active
    && m.overtimeMilestoneTwist
    && milestoneClean
  ) {
    const tw = m.overtimeMilestoneTwist;
    if (tw.cleanRewardHours > 0) S.nextStageBonusHours = (S.nextStageBonusHours || 0) + tw.cleanRewardHours;
    if (tw.cleanRewardHeal > 0) applyHeal(S, tw.cleanRewardHeal);
    if (tw.cleanRewardScore > 0 && getModePolicy(S).hasRankAndScore) S.score += tw.cleanRewardScore;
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

  // Zero passive auto-heal; honest stage-result scoring (+100 base + clock bonus + 40 clean) in roguelite_v1 only
  const cleanStage = (m.stageMistakes || 0) === 0
    && !m.stageReviewBounced
    && (m.stageTornadoHits || 0) === 0
    && !m.denisHackUsedThisStage;
  const epicBonus = (m.runNodeType === 'wayfinder_epic' && cleanStage) ? 55 : 0;
  const activeDailyMod = S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;
  const hourBonusPerH = activeDailyMod === 'tight_clock' ? 25 : (activeDailyMod === 'single_implement' ? 20 : 15);
  const stagePts = 100 + hourBonusPerH * Math.max(0, S.hoursLeft) + (cleanStage ? 40 : 0) + epicBonus;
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
      ...capriceMeta,
      ...denisHackMeta,
    });
    advanceStage(S, false, { onTheEdge });
    return;
  }

  const isPreOt6Rebuild = Boolean(S.run && S.run.active && S.run.overtimeDay === 5);
  if (isPreOt6Rebuild) {
    m.preOt6Rebuild = true;
  }

  const allChipsCollected = getCollectedRetroChipSet(S).size >= RETRO_UPGRADES.length;
  if (S.run && S.run.active && S.run.day > 5 && allChipsCollected && !isPreOt6Rebuild) {
    recordOutcome(S, actionId, true, 'runOvertimeCleared', withOnTheEdgeStamp(S, msg('stamp_overtime_day_cleared', { n: S.run.day }), onTheEdge), {
      consequence: msg('notice_overtime_all_chips'),
      speaker: 'lena',
      emotion: 'happy',
      bark: msg('bark_all_chips_collected'),
      cascade,
      subagents,
      ...capriceMeta,
      ...denisHackMeta,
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
      ...capriceMeta,
      ...denisHackMeta,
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

  if (m.grantsChip === false && !isCampaignRetroMode(S) && !isPreOt6Rebuild) {
    const isForcePushClose = denisHackId === 'hack_force_push';
    recordOutcome(
      S,
      actionId,
      true,
      isForcePushClose ? 'denisHackApplied' : (bugOnlyFinish ? 'bugFixedRetro' : 'prMergedSingle'),
      msg(isForcePushClose ? 'stamp_hack_force_push' : (bugOnlyFinish ? 'stamp_bug_closed_retro' : 'stamp_tdd_branch_ready')),
      {
        consequence: msg(isForcePushClose
          ? (denisHackOnFinalStage ? 'notice_hack_final_stage_force_push_close' : 'notice_hack_force_push')
          : (bugOnlyFinish ? 'notice_close_bug_only' : 'notice_close_single')),
        speaker: isForcePushClose ? 'denis' : 'lena',
        emotion: isForcePushClose ? 'cocky' : 'happy',
        bark: msg(isForcePushClose ? 'denisHack_hack_force_push_bark' : 'bark_close_fallback_0'),
        cascade,
        subagents,
        riskyBuild,
        onTheEdge,
        ...capriceMeta,
        ...denisHackMeta,
      },
    );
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
        ...capriceMeta,
        ...denisHackMeta,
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
        ...capriceMeta,
        ...denisHackMeta,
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

  const isForcePushClose = denisHackId === 'hack_force_push';
  const notice = isForcePushClose
    ? 'denisHackApplied'
    : (denisHackFinish
      ? 'denisHackOffRepo'
      : (offRepoFinish
        ? 'grillMeOffRepo'
        : (bugOnlyFinish
          ? 'bugFixedRetro'
          : (subagents >= 3 ? 'prMergedParallel' : 'prMergedSingle'))));
  const stamp = isPreOt6Rebuild
    ? msg('stamp_pre_ot6_pitstop')
    : (isForcePushClose
      ? msg('stamp_hack_force_push')
      : (denisHackFinish
        ? msg('stamp_hack_make_pretty_off_repo')
        : (offRepoFinish
          ? msg('stamp_grill_me_off_repo')
          : (onTheEdge
            ? msg('stamp_on_the_edge')
            : (bugOnlyFinish
              ? msg('stamp_bug_closed_retro')
              : (m.publishPr ? msg('stamp_tdd_review_pr') : msg('stamp_tdd_branch_ready')))))));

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
  if (isPreOt6Rebuild) {
    consequence = msg('notice_pre_ot6_pitstop');
  } else if (isForcePushClose) {
    consequence = msg(denisHackOnFinalStage ? 'notice_hack_final_stage_force_push_close' : 'notice_hack_force_push');
  } else if (denisHackFinish) {
    consequence = msg('notice_hack_make_pretty_off_repo');
  } else if (offRepoFinish) {
    consequence = msg('notice_grill_me_off_repo');
  } else if (debtOutcome === 'unplanned') {
    consequence = msg('notice_close_debt_unplanned');
  } else if (debtOutcome === 'skipped') {
    consequence = msg('notice_close_debt_skipped');
  } else if (debtOutcome === 'cleared' && debtRehabMeta.rehabilitatedHack) {
    consequence = msg(debtRehabMeta.restoredSRank ? 'notice_close_debt_rehab_s' : 'notice_close_debt_rehab');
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

  const barkObj = isForcePushClose
    ? barkDesc('denis', 'cocky', 'denisHack_hack_force_push_bark')
    : (denisHackFinish
      ? barkDesc('denis', 'cocky', 'bark_hack_make_pretty_off_repo')
      : (offRepoFinish
        ? barkDesc('matt', 'approve', 'bark_grill_me_off_repo')
        : (pickReactiveCloseBark() || synBark)));

  recordOutcome(S, actionId, true, notice, stamp, {
    consequence,
    speaker: barkObj.speaker,
    emotion: barkObj.emotion,
    bark: barkObj,
    cascade,
    subagents,
    riskyBuild,
    onTheEdge,
    ...capriceMeta,
    ...denisHackMeta,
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
function campaignBase(seed, tier, random, startStageIndex = 0, options = {}) {
  const tierCfg = TIER_CONFIG[tier] || TIER_CONFIG[2];
  const campaignRunCount = Math.max(0, Number(options.campaignRunCount) || 0);
  const recentScenarios = Array.isArray(options.recentScenarios) ? options.recentScenarios.slice() : [];
  const queue = options.variedEnv
    ? buildVariedEnvQueue(tierCfg, random, { recentScenarios })
    : buildCampaignQueue(tierCfg, random, {
        campaignRunCount,
        recentScenarios,
        replaySameProject: Boolean(options.replaySameProject),
        replayLineup: Array.isArray(options.replayLineup) ? options.replayLineup : [],
      });

  const idx = clamp(startStageIndex, 0, queue.length - 1);
  const campaignLineup = queue.map((mission) => mission.scenarioId);
  queue.forEach(prepareSources);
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

  return createBaseGameState({
    mode: 'campaign',
    campaignVersion: 3,
    seed,
    tier,
    stage: idx,
    campaignStart: idx + 1,
    campaignRunCount,
    campaignLineup,
    persona: stripPersonaForState(PERSONAS[0]),
    totalStages: queue.length - idx,
    campaignTotal: queue.length,
    hoursBudget: current.hoursBudget,
    repoHealth: tierCfg.startHealth,
    hideBadgesFromAct1: false,
    showSymptomBadges: current.act === 1 && campaignRunCount === 0,
    stack: clone(current.startStack || []),
    shelf: {
      docsAgents: idx > 0,
      glossary: idx > 0,
      adrCount: idx > 0 ? 1 : 0,
      retroChips: carriedChips,
      collectedRetroChips: carriedChips.slice(),
      tickets: Boolean(current && current.preloadedOwnTicket),
      ticketsTotal: current && current.preloadedOwnTicket ? (current.ticketsTotal || 2) : 0,
    },
    repo: {
      configured: idx > 0,
      glossary: idx > 0,
      adrCount: idx > 0 ? 1 : 0,
      retroChips: carriedChips,
    },
    mission: current,
    future: remaining,
    activeStrip: (idx === 0 && current.stripBefore && COMIC_STRIPS[current.stripBefore])
      ? stripComicForState(COMIC_STRIPS[current.stripBefore])
      : null,
    lastNotice: idx === 0 ? 'opening' : 'levelJumped',
    lastStamp: msg('stamp_stage_num', { n: current.num }),
    lastConsequence: replayIntroText,
    lastBark: replayIntroBark,
  });
}

function startState(seed, tier, random, startStageIndex = 0, options = {}) {
  const S = campaignBase(seed,tier,random,startStageIndex,options);
  if (getModePolicy(S).projectHistory) { enterProject(S); enterThursday(S); enterRelease(S); }
  syncMirrors(S);
  syncHandSlots(S);
  return S;
}

function startRunState(seed, _tools, options = {}) {
  const s = (seed >>> 0) || 1;
  const tier = clamp(Number(options.tier ?? 2), 0, 2);
  const persona = PERSONAS.find((p) => p.id === options.personaId) || PERSONAS[0];
  const fork1 = buildRunDayFork(s, 1, [], 0).map(stripRunNodeForState);
  const placeholderMission = makeRunMapMission(1, 0);
  const startChips = (persona.startChips || []).slice();

  const S = createBaseGameState({
    mode: 'run',
    seed: s,
    tier,
    stage: 0,
    campaignRunCount: 1,
    persona: stripPersonaForState(persona),
    totalStages: 5,
    campaignTotal: 5,
    hoursBudget: 12,
    repoHealth: persona.startHealth || 100,
    hideBadgesFromAct1: true,
    showSymptomBadges: false,
    stack: [],
    shelf: {
      docsAgents: true,
      glossary: Boolean(persona.startGlossary),
      adrCount: persona.startGlossary ? 1 : 0,
      retroChips: startChips.slice(),
      collectedRetroChips: startChips.slice(),
      offeredRetroIds: [],
    },
    trail: {
      unresolvedDebt: persona.startDebt ? 1 : 0,
      denisHacksRehabilitated: 0,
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
      fiveDayRank: null,
      lastClosedSnapshot: null,
      bonusHoursCarry: 0,
      lastOvertimeEvent: '',
      recentOvertimeEvents: [],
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
    lastNotice: 'runOpened',
    lastStamp: msg('stamp_run_day_1'),
    lastConsequence: placeholderMission.intro.textKey ? msg(placeholderMission.intro.textKey, placeholderMission.intro.textParams) : placeholderMission.intro.text,
    lastBark: placeholderMission.intro.barkKey
      ? barkDesc('matt', 'explain', placeholderMission.intro.barkKey, placeholderMission.intro.barkParams)
      : { speaker: 'matt', emotion: 'explain', text: placeholderMission.intro.bark },
  });

  syncMirrors(S);
  syncHandSlots(S);
  return S;
}

function startDailyState(dateStr, _tools, options = {}) {
  const tier = clamp(Number(options.tier ?? 2), 0, 2);
  const tierCfg = TIER_CONFIG[tier] || TIER_CONFIG[2];
  const { info, queue } = buildDailyQueue(dateStr, tierCfg);
  const current = queue[0];
  if (!current.caprice) {
    const dailyModId = current.dailyModifierId || (info.modifier ? info.modifier.id : null);
    const excludeIds = getCapriceExcludeIds(current, {
      dailyModId,
      hoursLimit: current.hoursBudget,
      hasGlossary: false,
      knownHasFanout: true,
    });
    current.caprice = pickLenaCaprice(info.seed, 3, current.num || 1, { excludeIds });
  }
  current.stageUsedGrillMe = false;
  current.stageClears = 0;
  current.ciFlakeActive = false;
  current.contextDriftPenaltyK = 0;
  const remaining = queue.slice(1);

  const S = createBaseGameState({
    mode: 'daily',
    seed: info.seed,
    tier,
    stage: 0,
    campaignRunCount: 1,
    persona: stripPersonaForState(PERSONAS[0]),
    totalStages: queue.length,
    campaignTotal: queue.length,
    hoursBudget: current.hoursBudget,
    repoHealth: 100,
    hideBadgesFromAct1: true,
    showSymptomBadges: false,
    stack: clone(current.startStack || []),
    shelf: {
      docsAgents: true,
      glossary: false,
      adrCount: 0,
    },
    daily: {
      active: true,
      dateStr: info.dateStr,
      dayNumber: info.dayNumber,
      modifier: stripDailyModifierForState(info.modifier),
      startedAsLiveToday: Boolean(options.startedAsLiveToday),
      budgetTotal: queue.reduce((sum, item) => sum + (Number(item && item.hoursBudget) || 0), 0),
      stageBudgets: queue.map((item) => Number(item && item.hoursBudget) || 0),
      stageMoves: [[], []],
    },
    mission: current,
    future: remaining,
    activeStrip: null,
    lastNotice: 'dailyOpened',
    lastStamp: msg('stamp_daily_day', { n: info.dayNumber }),
    lastConsequence: info.modifier && info.modifier.id ? msg(`dailyMod_${info.modifier.id}_desc`) : '',
    lastBark: current.intro
      ? (current.intro.barkKey
        ? barkDesc(current.intro.speaker, current.intro.emotion, current.intro.barkKey, current.intro.barkParams)
        : { speaker: current.intro.speaker, emotion: current.intro.emotion, text: current.intro.bark })
      : null,
  });

  S._wasAboveSmart = false;
  syncMirrors(S, { trackSmartExceed: false, trackContextStats: true });
  syncHandSlots(S);
  return S;
}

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

function applyWithTeaching(S, act, tools = null) {
  if (S && typeof S === 'object') S.runLogAddedLastStep = false;
  return applyWithTeachingInner(S, act, tools);
}

function applyWithTeachingInner(S, act, tools = null) {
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
  const entryMasteryStage = (S.boss && S.boss.active)
    ? null
    : (S.run && S.run.active)
      ? (Number.isInteger(S.run.day) && S.run.day >= 1 ? `run:d${S.run.day}` : null)
      : (S.daily && S.daily.active)
        ? (() => {
          const slot = Math.max(1, Math.min(2, (Number(S.stage) || 0) + 1));
          const date = typeof S.daily.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(S.daily.dateStr)
            ? S.daily.dateStr
            : '';
          return date ? `daily:${date}:s${slot}` : `daily:s${slot}`;
        })()
        : (Number.isInteger(levelNum) && levelNum >= 1 && levelNum <= 10 ? levelNum : null);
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
  const rec = S._forecastNoRng ? null : recommendAction(S, legalActionIds(S));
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
  applyAction(S, act, tools);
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
  if (S._forecastNoRng) {
    return;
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
  if (S.daily && S.daily.active) {
    if (!Array.isArray(S.daily.stageMoves)) S.daily.stageMoves = [[], []];
    const dailyStageIdx = Math.min(
      1,
      Math.max(0, Number(S.mission && S.mission.dailyStageIndex !== undefined ? S.mission.dailyStageIndex : S.stagesCleared) || 0),
    );
    while (S.daily.stageMoves.length <= dailyStageIdx) S.daily.stageMoves.push([]);
    if (!Array.isArray(S.daily.stageMoves[dailyStageIdx])) S.daily.stageMoves[dailyStageIdx] = [];
    S.daily.stageMoves[dailyStageIdx].push(moveColor);
    if (S.daily.stageMoves[dailyStageIdx].length > 80) S.daily.stageMoves[dailyStageIdx].shift();
  }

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
  S.runLogSeq = (Number(S.runLogSeq) || 0) + 1;
  S.runLogAddedLastStep = true;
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
    logSeq: S.runLogSeq,
    ...(entryMasteryStage !== null ? { masteryStage: entryMasteryStage } : {}),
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

  if (id === 'retro_skip') {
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
    let defused = false;
    let restoredS = false;
    if (S.run && S.run.active) {
      const hadBomb = Boolean(S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.length > 0);
      const hadUnrehab = Boolean(S.trail && (S.trail.denisHacksUsed || 0) > (S.trail.denisHacksRehabilitated || 0));
      if (hadBomb) {
        S.shelf.denisBombs.shift();
      }
      if (hadUnrehab) {
        S.trail.denisHacksRehabilitated = (S.trail.denisHacksRehabilitated || 0) + 1;
      }
      if (hadBomb || hadUnrehab) {
        defused = true;
        const remaining = Math.max(0, (S.trail.denisHacksUsed || 0) - (S.trail.denisHacksRehabilitated || 0));
        restoredS = remaining === 0;
      }
    }
    const stampKey = defused ? (restoredS ? 'stamp_retro_salvage_rehab_s' : 'stamp_retro_salvage_rehab') : 'stamp_retro_salvage_heal';
    const noticeKey = defused ? (restoredS ? 'notice_retro_salvage_heal_rehab_s' : 'notice_retro_salvage_heal_rehab') : 'notice_retro_salvage_heal';
    recordOutcome(S, id, true, 'retroSalvaged', msg(stampKey, { pct: healPct }), {
      consequence: msg(noticeKey, { pct: healPct }),
      speaker: 'matt',
      emotion: 'approve',
      bark: msg(defused ? 'bark_retro_salvage_rehab' : 'bark_retro_salvage_heal', { pct: healPct }),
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
    let defaultSlot = 0;
    if (!Number.isInteger(act.replaceSlot) && S.run && S.run.active && (S.run.overtimeDay || 0) >= 5) {
      const idxZero = S.shelf.retroChips.findIndex((cid) => OT6_SHIFT_GUARDRAIL_IDS.has(cid));
      if (idxZero >= 0) defaultSlot = idxZero;
    }
    const explicitSlot = Number.isInteger(act.replaceSlot) ? act.replaceSlot : defaultSlot;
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

function applyReviewChoiceAction(S, id, m) {
  if (m.pendingReviewChoice) {
    const choice = m.pendingReviewChoice;

    if (m.release && ['limit-demo','record-blocker'].includes(id)) {
      limitRelease(S,id);
      recordOutcome(S,id,true,'releaseBlocked',msg('relFailed'),{
        consequence:msg('relBlock_integration'),speaker:'bot',emotion:'smart',bark:msg('relFailed'),
      });
      return true;
    }
    if (id === 'review_fix') {
      const fixHours = choice.fixHours ?? 1;
      if (S.hoursLeft < fixHours) return true;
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
      return true;
    }

    if (id === 'review_push') {
      if (!getModePolicy(S).allowReviewPush) return true;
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
        return true;
      }
      finishPendingBuild(S, choice.sourceAction, choice.sourceMeta, {
        reviewClean: false,
        overrideStamp: shielded ? msg('stamp_tdd_seams_saved') : msg('stamp_review_pushed', { dmg }),
        overrideConsequence: shielded
          ? guardrailInterceptMsg(S, 'tdd_seams', 'notice_guardrail_intercept_build', null)
          : null,
      });
      checkLossCause(S);
      return true;
    }
    return true;
  }

  return false;
}

function applyGlossaryChoiceAction(S, id, m) {
  if (m.pendingGlossaryChoice) {
    if (id === 'glossary_precise' || id === 'glossary_vague') {
      const precise = id === 'glossary_precise';
      if (isCart(S) && m.pendingGlossaryChoice.id === 'coupon-clarification') {
        m.pendingGlossaryChoice = null;
        const key = writeCouponSpec(S,precise ? 'evidence' : 'rule');
        recordOutcome(S,id,true,'specDone',msg('stamp_spec_done'),{consequence:msg(key),speaker:'lena',emotion:'happy',bark:msg('couponLenaRule')});
        checkLossCause(S);
        return true;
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
    return true;
  }

  return false;
}

function applyWayfinderChoiceAction(S, id, m) {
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
    return true;
  }

  return false;
}

function applyDenisHackAction(S, id, m, tools) {
  if (id === 'denis_hack') {
    if (!getModePolicy(S).hasDenisShortcuts) return true;
    const hack = getAvailableDenisHack(S);
    if (!hack) return true;
    const cost = tokenCost(S, id);
    const hCost = hourCost(S, id);
    if (hCost > S.hoursLeft) return true;
    if (cost > 0 && S.contextK + cost > ZONE_THRESHOLDS.RISK_MAX) {
      S.hoursLeft = Math.max(0, S.hoursLeft - hCost);
      triggerTacticalTornado(S, id, cost);
      return true;
    }
    S.hoursLeft = Math.max(0, S.hoursLeft - hCost);
    m.denisHackUsedThisStage = true;
    const onFinalStage = isFinalStage(S);
    S.shelf.denisBombs = S.shelf.denisBombs || [];
    const alreadyHadBomb = S.shelf.denisBombs.includes(hack.id);
    if (!alreadyHadBomb) S.shelf.denisBombs.push(hack.id);
    S.trail.denisHacksUsed = (S.trail.denisHacksUsed || 0) + 1;

    // Immediate Repo Health cost (-10% HP; -16% on bugOnly hack_ts_ignore; -12% on hack_force_push)
    const hackHpLoss = getDenisHackImmediateHpLoss(S, hack);
    const hackStampMap = {
      hack_ts_ignore: 'stamp_hack_ts_ignore',
      hack_copypaste: 'stamp_hack_copypaste',
      hack_make_pretty: 'stamp_hack_make_pretty',
      hack_skip_tests: 'stamp_hack_skip_tests',
      hack_force_push: 'stamp_hack_force_push',
    };
    const hackStampKey = hackStampMap[hack.id] || 'stamp_hack_ts_ignore';
    const hackBaseNoticeKey = hack.id === 'hack_ts_ignore'
      ? (m.bugOnly ? 'notice_hack_ts_ignore_bug' : 'notice_hack_ts_ignore')
      : (hack.id === 'hack_copypaste'
        ? 'notice_hack_copypaste'
        : (hack.id === 'hack_make_pretty'
          ? 'notice_hack_make_pretty'
          : (hack.id === 'hack_skip_tests' ? 'notice_hack_skip_tests' : 'notice_hack_force_push')));
    applyRepoDamage(S, hackHpLoss);
    if (getModePolicy(S).hasRepoHealth && S.repoHealth <= 0) {
      recordOutcome(S, id, false, 'denisHackFatal', msg(hackStampKey), {
        consequence: msg(hackBaseNoticeKey),
        speaker: 'denis',
        emotion: 'cocky',
        denisHackId: hack.id,
        denisBombArmed: true,
      });
      checkLossCause(S, 'repoHealth');
      return true;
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
        denisHackId: hack.id,
        denisBombArmed: true,
      });
      if (m.bugOnly && m.bugFixed && (!m.humanWall || m.wizardDone)) {
        completeMissionRelease(S, 'diagnose', { bugOnlyFinish: true, baseScore: 30, diffBonus: 4, reviewClean: false, denisHackFinish: true });
      }
      checkLossCause(S);
      return true;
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
          denisHackId: hack.id,
          denisBombArmed: true,
        });
        completeMissionRelease(S, 'wizard', { bugOnlyFinish: true, baseScore: 30, diffBonus: 4, reviewClean: false, denisHackFinish: true });
      } else if (!maybeCompleteOffRepo(S, id, { baseScore: 30, diffBonus: 4, reviewClean: false, denisHackFinish: true })) {
        recordOutcome(S, id, true, 'denisHackApplied', msg('stamp_hack_copypaste'), {
          consequence: msg(copyNoticeKey),
          speaker: 'denis',
          emotion: 'cocky',
          bark: msg(`denisHack_${hack.id}_bark`),
          denisHackId: hack.id,
          denisBombArmed: true,
        });
      }
      checkLossCause(S);
      return true;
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
          denisHackId: hack.id,
          denisBombArmed: true,
        });
        if (m.overtimeGuaranteedEvent && (!Array.isArray(m.midEventsFired) || m.midEventsFired.length === 0)) {
          maybeTriggerMidStageEvent(S, 'grill', tools);
        }
      }
      checkLossCause(S);
      return true;
    }

    if (hack.id === 'hack_skip_tests') {
      if (cost > 0) {
        pushStackBlock(S, { kind: 'noise', msgKey: 'stack_hack_skip_tests', tokensK: cost, noise: true });
      }
      if (onFinalStage) {
        m.finalStageDenisHackRisk = (m.finalStageDenisHackRisk || 0) + (alreadyHadBomb ? 20 : 10);
      }
      if (m.backlogChaos && !m.triaged) {
        m.triaged = true;
      } else if (m.mudDebt && !m.archRefactored && !m.archPlanned) {
        m.archRefactored = true;
        m.archCleaned = true;
        m.deferredDebtByHack = true;
      } else if (m.uiFog && !m.prototypeReturned) {
        m.prototyped = true;
        m.prototypeReturned = true;
        S.shelf.prototypeBranch = true;
      }
      recordOutcome(S, id, true, 'denisHackApplied', msg('stamp_hack_skip_tests'), {
        consequence: msg(onFinalStage ? 'notice_hack_final_stage_pct' : 'notice_hack_skip_tests', onFinalStage ? { pct: 20 } : undefined),
        speaker: 'denis',
        emotion: 'cocky',
        bark: msg('denisHack_hack_skip_tests_bark'),
        denisHackId: hack.id,
        denisBombArmed: true,
      });
      checkLossCause(S);
      return true;
    }

    if (hack.id === 'hack_force_push') {
      if (cost > 0) {
        pushStackBlock(S, { kind: 'noise', msgKey: 'stack_hack_force_push', tokensK: cost, noise: true });
      }
      const remBefore = Math.max(1, m.ticketsRemaining || 1);
      m.ticketsRemaining = Math.max(0, remBefore - 1);
      if (onFinalStage && m.ticketsRemaining > 0) {
        m.finalStageDenisHackRisk = (m.finalStageDenisHackRisk || 0) + 20;
      }
      if (S.shelf.tickets) S.shelf.ticketsDoneCount = Math.min(S.shelf.ticketsTotal || 2, (S.shelf.ticketsDoneCount || 0) + 1);
      if (m.ticketsRemaining <= 0) {
        completeMissionRelease(S, id, {
          baseScore: 30,
          diffBonus: 4,
          reviewClean: false,
          denisHackFinish: true,
          denisHackId: hack.id,
          denisHackOnFinalStage: onFinalStage,
        });
      } else {
        recordOutcome(S, id, true, 'denisHackApplied', msg('stamp_hack_force_push'), {
          consequence: msg(onFinalStage ? 'notice_hack_final_stage_force_push' : 'notice_hack_force_push'),
          speaker: 'denis',
          emotion: 'cocky',
          bark: msg('denisHack_hack_force_push_bark'),
          denisHackId: hack.id,
          denisBombArmed: true,
        });
      }
      checkLossCause(S);
      return true;
    }
    return true;
  }

  return false;
}

function applyPrePaymentAction(S, id, m, tools) {
  if (S.boss && S.boss.active) {
    applyBossActionCore(S, id, { stripComicForState, recordOutcome });
    syncMirrors(S);
    return true;
  }

  // --- Run Map Choice (choose_node_0 / choose_node_1) ---
  if (S.run && S.run.active && S.run.phase === 'map') {
    applyRunMapChoice(S, id, { enterMissionStage, recordOutcome });
    return true;
  }

  // --- Run Overtime Decision (finish_run / enter_overtime) ---
  if (S.run && S.run.active && S.run.phase === 'overtime_choice') {
    applyRunOvertimeChoice(S, id, {
      computeRank,
      getCollectedRetroChipSet,
      totalRetroCount: RETRO_UPGRADES.length,
      pickRetroChoices,
      resetStageShelf,
      recordOutcome,
    });
    return true;
  }

  if (m && m.pendingReviewChoice && applyReviewChoiceAction(S, id, m)) return true;
  if (m && m.pendingGlossaryChoice && applyGlossaryChoiceAction(S, id, m)) return true;
  if (m && m.pendingWayfinderChoice && applyWayfinderChoiceAction(S, id, m)) return true;

  // Clear previous mid-event banner on next move
  if (m) m.activeMidEvent = null;

  if (id === 'denis_hack' && applyDenisHackAction(S, id, m, tools)) return true;
  return false;
}

function chargeActionHoursAndSynergies(S, id, m, hCost) {
  // Consume synergy uses & track freeActionsUsed (OT3+ freeActionsCap) and all Risky Guardrails.
  // OT6+ conversions trigger strictly under freeActionsCap === 0 (ot6Locked), never prematurely on OT3-OT5!
  const baseHoursMeta = (SKILLS[id] && SKILLS[id].hours) ?? 1;
  const ot6Locked = isOt6ZeroHourLocked(S);
  const isTokenSkill = Boolean(SKILLS[id] && SKILLS[id].baseTokens > 0 && id !== 'wait-what' && id !== 'subagent');
  if (isTokenSkill && (m.quickClearDiscountK || 0) > 0) {
    m.quickClearDiscountK = 0;
    markSynergyTriggered(S, 'quick_clear');
  }
  if (isTokenSkill && (m.subagentPoolDiscountK || 0) > 0) {
    m.subagentPoolDiscountK = 0;
    markSynergyTriggered(S, 'subagent_pool');
  }
  if (id === 'clear' && hasChip(S, 'quick_clear') && getSynergyUsesLeft(S, 'quick_clear') > 0) {
    if (hCost === 0 || ((hasChip(S, 'iron_lint') || m.clearTax) && !needsWayfinderClear(S) && hCost === 1)) {
      consumeSynergyUse(S, 'quick_clear');
    } else if (ot6Locked) {
      // OT6+ conversion: 1st /clear grants -10k on next skill & -8% review risk in the clean window!
      consumeSynergyUse(S, 'quick_clear');
      m.quickClearDiscountK = 10;
      m.quickClearRiskCut = 8;
    }
  }
  if (id === 'clear' && hasChip(S, 'iron_lint') && !needsWayfinderClear(S)) {
    markSynergyTriggered(S, 'iron_lint');
  }
  if (id === 'subagent' && hasChip(S, 'subagent_pool') && getSynergyUsesLeft(S, 'subagent_pool') > 0 && (hCost === 0 || ot6Locked)) {
    consumeSynergyUse(S, 'subagent_pool');
    if (ot6Locked) m.subagentPoolDiscountK = 6;
  }
  if (hasChip(S, 'async_senior') && (id === 'subagent' || (id === 'research' && (hCost === 0 || ot6Locked)))) {
    markSynergyTriggered(S, 'async_senior');
  }
  if (id === 'wizard' && hasChip(S, 'auto_wizard') && getSynergyUsesLeft(S, 'auto_wizard') > 0) {
    if (hCost === 0) {
      consumeSynergyUse(S, 'auto_wizard');
    } else if (ot6Locked) {
      // OT6+ conversion: 1st /wizard costs 0k tokens and cuts stage review risk by -8%!
      consumeSynergyUse(S, 'auto_wizard');
      m.autoWizardRiskCut = 8;
    }
  }
  if (!isCampaignRetroMode(S) && (id === 'research' || id === 'questionnaire') && hasChip(S, 'auto_wizard')) {
    markSynergyTriggered(S, 'auto_wizard');
  }
  if (id === 'arch' && hasChip(S, 'deep_modules') && getSynergyUsesLeft(S, 'deep_modules') > 0 && (hCost === 0 || ot6Locked)) {
    consumeSynergyUse(S, 'deep_modules');
  }
  if (isTokenSkill && id !== 'arch' && !(m && m.offRepo) && hasChip(S, 'deep_modules') && getDebtTaxK(S) > 0) {
    markSynergyTriggered(S, 'deep_modules');
  }
  if (!isCampaignRetroMode(S) && id === 'compact' && hasChip(S, 'smart_compact')) {
    if (getSynergyUsesLeft(S, 'smart_compact') > 0) {
      if (hCost === 0) {
        consumeSynergyUse(S, 'smart_compact');
        m.smartCompactOt6Clean = false;
      } else if (ot6Locked) {
        consumeSynergyUse(S, 'smart_compact');
        m.smartCompactOt6Clean = true;
      } else {
        m.smartCompactOt6Clean = false;
      }
    } else {
      m.smartCompactOt6Clean = false;
    }
  }
  if (!isCampaignRetroMode(S) && id === 'handoff' && hasChip(S, 'handoff_relay')) {
    if (hCost === 0 && getSynergyUsesLeft(S, 'handoff_relay') > 0) {
      consumeSynergyUse(S, 'handoff_relay');
    } else if (ot6Locked) {
      markSynergyTriggered(S, 'handoff_relay');
    }
  }
  if (!isCampaignRetroMode(S) && hasChip(S, 'handoff_relay')) {
    if (id === 'prototype' || id === 'wayfinder' || String(id).startsWith('wayfinder_pick_')) {
      markSynergyTriggered(S, 'handoff_relay');
    } else if (ot6Locked && (id === 'grill' || id === 'to-spec')) {
      markSynergyTriggered(S, 'handoff_relay');
    }
  }
  if (!isCampaignRetroMode(S) && ['grill', 'grill-me', 'to-spec', 'to-tickets', 'diagnose', 'arch'].includes(id) && hasChip(S, 'prompt_cache') && getSynergyUsesLeft(S, 'prompt_cache') > 0) {
    consumeSynergyUse(S, 'prompt_cache');
  }
  if ((id === 'grill' || id === 'grill-me' || (id === 'to-spec' && hCost === 0)) && hasChip(S, 'blitz_grill')) {
    markSynergyTriggered(S, 'blitz_grill');
  }
  if (!isCampaignRetroMode(S) && (id === 'implement' || id === 'diagnose') && hasChip(S, 'tdd_seams')) {
    markSynergyTriggered(S, 'tdd_seams');
  }
  if (!isCampaignRetroMode(S) && (id === 'implement' || id === 'diagnose') && hasChip(S, 'glass_cannon_tdd')) {
    markSynergyTriggered(S, 'glass_cannon_tdd');
  }
  if ((id === 'implement-spec' || id === 'to-tickets' || (ot6Locked && id === 'implement')) && hasChip(S, 'monorepo_steroids')) {
    markSynergyTriggered(S, 'monorepo_steroids');
  }
  if (!isCampaignRetroMode(S) && id === 'to-tickets' && hasChip(S, 'spec_fanout')) {
    markSynergyTriggered(S, 'spec_fanout');
  }
  if (hasChip(S, 'yolo_deploy') && isTokenSkill) {
    if (S.contextK > getEffectiveSmartMax(S) || ['implement', 'implement-spec', 'diagnose'].includes(id)) {
      markSynergyTriggered(S, 'yolo_deploy');
    }
  }
  if (hCost === 0 && baseHoursMeta > 0 && id !== 'wait') {
    m.freeActionsUsed = (m.freeActionsUsed || 0) + 1;
  }

  // Spend stage hours
  S.hoursLeft -= hCost;
}

function applyBoundaryOrWaitAction(S, act, id, m, cost, hCost) {
  if (isAnalytics(S) && id === 'await-reply') {
    recordOutcome(S,id,true,'reply',msg('surveyIrina'),{
      consequence:msg('surveyDelivered'),speaker:'bot',emotion:'focus',bark:msg('surveyReceived'),
    });
    checkLossCause(S);
    return true;
  }
  if (isPitch(S) && id === 'deliver-plan' && m.pitch) {
    sharePitch(S);
    maybeCompleteOffRepo(S,id);
    return true;
  }

  if (id === 'wait') {
    recordOutcome(S, id, true, 'wait', msg('stamp_wait'), {
      consequence: msg('notice_wait', { hours: { unit: 'hour', n: S.hoursLeft } }),
      speaker: 'bot',
      emotion: 'smart',
      bark: msg('bark_wait'),
    });
    checkLossCause(S, 'deadline');
    return true;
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

    S.stack = [];
    // Fix #66: Honest board — flushing Stack to 0k removes any visible [Жаргон] block,
    // so clear jargon flags too (no invisible jargon trap after /clear!).
    if (m.jargonFog) m.hadJargon = true;
    m.jargonFog = false;
    m.jargonCleared = true;
    m.ciFlakeActive = false;
    m.contextDriftPenaltyK = 0;
    m.stageClears = (m.stageClears || 0) + 1;
    m.planningInWindow = false;
    m.implementDirtyInWindow = false;
    m.windowCompacted = false;
    m.smartCompactOt6Clean = false;
    m.wayfinderJustWorkedInWindow = false;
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
      const noSubagentMod = Boolean(S.daily && S.daily.active && S.daily.modifier && S.daily.modifier.id === 'no_subagent');
      const subagentFits = !getModePolicy(S).projectHistory && !noSubagentMod && hadHeavyNoise && knownSkills(m.num || 1, S).has('subagent');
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
    return true;
  }

  if (id === 'compact') {
    const prevK = S.contextK;
    const hasSmart = !isCampaignRetroMode(S) && hasChip(S, 'smart_compact');
    if (hasSmart) markSynergyTriggered(S, 'smart_compact');
    const ratio = hasSmart ? (m.smartCompactOt6Clean ? 0.28 : 0.34) : 0.45;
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
    return true;
  }

  if (id === 'handoff') {
    if (isAnalytics(S)) {
      transferReport(S);
      recordOutcome(S,id,true,'handoffExternalDone',msg('churnDenis'),{
        consequence:msg('churnReply'),speaker:'denis',emotion:'respect',bark:msg('churnGot'),
      });
      checkLossCause(S);
      return true;
    }
    const packet = cartPacket(S,act.target);
    if (packet) {
      const item = transferCart(S,packet);
      const back = S.lastHandoffDir === 'back';
      recordOutcome(S,id,true,back ? 'handoffBack' : 'handoffReady',msg('kitDelivered'),{
        consequence:msg(item.detailKey),speaker:'bot',emotion:'focus',bark:msg('kitSession'),
      });
      checkLossCause(S);
      return true;
    }
    const cap = getHandoffCapK(S);
    if (isReadyForHandoffOut(m)) {
      m.handoffReady = true;
      m.contextDriftPenaltyK = 0;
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
      m.contextDriftPenaltyK = 0;
      S.lastHandoffDir = 'back';
      recordOutcome(S, id, true, 'handoffBack', msg('stamp_handoff_back'), {
        consequence: msg(m.scenarioId === 'cart-oneclick-ui' ? 'cartReturned' : 'notice_handoff_back'),
        speaker: 'lena',
        emotion: 'happy',
        bark: msg('bark_handoff_back'),
      });
    } else if (isReadyForHandoffExternal(m)) {
      m.handoffExternalDone = true;
      m.contextDriftPenaltyK = 0;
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
    return true;
  }

  if (id === 'subagent' && getModePolicy(S).projectHistory) {
    const job = assignmentOptions(S).find(x => x.target === act.target) || assignmentOptions(S)[0];
    if (S.contextK + cost > ZONE_THRESHOLDS.RISK_MAX) {
      triggerTacticalTornado(S,id,cost);
      checkLossCause(S);
      return true;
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
    return true;
  }

  if (id === 'subagent') {
    const isV2 = getModePolicy(S).focusedTable;
    const noisyBlocks = S.stack.filter((b) => b.noise && !b.jargon);
    const heaviestNoise = noisyBlocks.reduce((best, b) => (!best || b.tokensK > best.tokensK ? b : best), null);
    const removedK = heaviestNoise ? heaviestNoise.tokensK : 0;
    const isNoiseOffload = Boolean(heaviestNoise && removedK >= 18);
    const isNightD4Precheck = Boolean(isV2 && !isNoiseOffload && canNightSubagentPrecheck(S));
    const useful = canSubagentHelp(S);
    const wasTokenFree = S.synergyState.triggeredThisStep.includes('subagent_pool');
    const wasHourFree = wasTokenFree && hCost === 0;
    const summaryCost = wasTokenFree ? 0 : SKILLS.subagent.baseTokens;
    const netAfterK = S.contextK - (useful && isNoiseOffload ? removedK : 0) + summaryCost;
    if (netAfterK > ZONE_THRESHOLDS.RISK_MAX) {
      if (tryCampaignTddSeamsIntercept(S, id, hCost, 'dumb')) return true;
      triggerTacticalTornado(S, id, summaryCost);
      return true;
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
            bark: msg(wasHourFree ? 'bark_subagent_free' : 'bark_subagent_done'),
            cascade: ['subagent'],
          });
        }
      } else {
        m.subagentReviewed = true;
        m.ciFlakeActive = false;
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
          bark: msg(wasHourFree ? 'bark_subagent_free' : 'bark_subagent_done'),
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
    return true;
  }

  // --- /wait-what: honest +6k clarification (NO fake -18k, NO /setup required!) ---
  if (id === 'wait-what') {
    if (S.contextK + cost > ZONE_THRESHOLDS.RISK_MAX) {
      if (tryCampaignTddSeamsIntercept(S, id, hCost, 'dumb')) return true;
      triggerTacticalTornado(S, id, cost);
      return true;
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
    return true;
  }

  return false;
}

function applySetupAndPreconditionGate(S, act, id, m, cost, hCost) {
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
    return true;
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
    return true;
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
    return true;
  }

  if (isPitch(S) && id === 'grill-me') {
    m.jargonCleared = true;
    const choices=act.targets ?? workshopTargets(S,id);
    m.pitch=pitchDraft(choices.find(choice=>choice.target===act.target) || choices[0]);
  }
  // The provider documents and responsible people can be consulted independently.
  if (!m.release && m.jargonFog && !m.jargonCleared) {
    if ((id === 'implement' || id === 'implement-spec') && tryCampaignTddSeamsIntercept(S, id, hCost, 'build')) {
      return true;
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
    return true;
  }

  return false;
}

function applyReleaseSkillAction(S, act, id, m, cost) {
  if (m.release) {
    const result=releaseMove(S,id,act.target);
    if (result) {
      const effectiveCost = id === 'prototype' && act.target === 'short-path' ? Math.max(4, cost - 6) : cost;
      if (effectiveCost) {
        pushStackBlock(S,{kind:'task',msgKey:result.key,tokensK:effectiveCost,noise:false});
        S.stack.at(-1).materialId=result.materialId;
      }
      recordOutcome(S,id,true,id,msg('relReady'),{
        consequence:msg(({relConfirm:'relTwo',relFacts:'relDocuments',relScope_demo:'relIsolated'})[result.key] || result.key),speaker:'bot',emotion:'smart',bark:msg('relSaved'),
      });
      checkLossCause(S);
      return true;
    }
  }

  return false;
}

function applyOnrampSkillAction(S, act, id, m, cost, hCost, tools, preReviewRisk = null) {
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
      maybeTriggerMidStageEvent(S, id, tools);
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
    return true;
  }

  // --- /diagnosing-bugs: FULL bug cycle in ONE window ---
  if (id === 'diagnose') {
    if (m.bugActive && !m.bugFixed) {
      const preDiagK = S.contextK;
      const diagRisky = preDiagK + cost > getEffectiveSmartMax(S);
      if (getModePolicy(S).projectHistory) {
        const diagRisk = preReviewRisk !== null ? preReviewRisk : getReviewRisk(S, 'diagnose');
        const diagAfterK = preDiagK + Math.max(0, Math.round(cost));
        const diagRoll = deterministicFloat(S.seed, S.stage, S.turn, diagAfterK);
        const diagInterceptChip = (diagRisk === 0 || diagRoll >= diagRisk / 100)
          ? getReviewInterceptChip(S, 'diagnose', diagRisk, diagRoll)
          : null;
        const diagInterceptMsg = diagInterceptChip
          ? buildCampaignReviewInterceptMsg(S, diagInterceptChip, 'diagnose', { riskyBuild: diagRisky })
          : null;
        pushStackBlock(S, { kind: 'diag', msgKey: 'stack_diagnose_done', tokensK: cost, noise: false });
        if (!S._forecastNoRng && diagRisk > 0 && diagRoll < diagRisk / 100) {
          openReviewDefectChoice(S, id, {
            subagents: 1,
            baseScore: 36,
            diffBonus: 6,
            bugOnlyFinish: Boolean(m.bugOnly && (!m.humanWall || m.wizardDone)),
            riskyBuild: diagRisky,
            multiTicketTicketOnly: false,
          });
          checkLossCause(S);
          return true;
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
          m.riskyBuild = true;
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
        maybeTriggerMidStageEvent(S, id, tools);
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
    return true;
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
      maybeTriggerMidStageEvent(S, id, tools);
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
    return true;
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
        maybeTriggerMidStageEvent(S, id, tools);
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
    return true;
  }

  if (isAnalytics(S) && ['grill','grill-me'].includes(id)) {
    const writing = id === 'grill';
    const churnTarget = writing ? (act.target || 'cohort') : 'cohort';
    if (writing) defineChurn(S, churnTarget);
    else {
      m.grilled = true;
      m.grillSource = 'stack';
    }
    const effectiveCost = writing && churnTarget !== 'cohort' ? Math.max(4, cost - 4) : cost;
    const result = writing
      ? (churnTarget === 'gross' ? 'churnGrossFormula' : churnTarget === 'new' ? 'churnNewFormula' : 'churnFormula')
      : 'churnOral';
    pushStackBlock(S,{kind:'grill',msgKey:result,tokensK:effectiveCost});
    recordOutcome(S,id,true,writing ? 'grillDone' : 'grillMeStackOnly',msg(writing ? 'churnSaved' : 'stamp_grill_me_done'),{
      consequence:msg(writing ? 'churnNeed' : result),speaker:'bot',emotion:'smart',bark:msg(writing ? 'churnBotSaved' : 'churnBotOral'),
      cascade:writing ? ['grilling','domain-modeling'] : ['grilling'],
    });
    checkLossCause(S);
    return true;
  }

  if (isAnalytics(S) && (id === 'questionnaire' || id === 'wizard')) {
    const setup = id === 'wizard';
    const qTarget = setup ? 'demo' : (act.target || 'irina');
    if (setup) connectDemo(S);
    else askIrina(S, qTarget);
    const effectiveCost = !setup && qTarget !== 'irina' ? Math.max(4, cost - 4) : cost;
    pushStackBlock(S,{kind:'task',tokensK:effectiveCost,msgKey:setup ? 'wizardConnected' : (qTarget === 'denis' ? 'surveyDraftDenis' : qTarget === 'irina-brief' ? 'surveyDraftBrief' : 'surveyDraft')});
    if (!setup && qTarget === 'denis') {
      pushStackBlock(S,{kind:'noise',tokensK:14,msgKey:'surveyDenisNoise',noise:true});
    }
    recordOutcome(S,id,true,setup ? 'wizardDone' : 'questionnaireSent',msg(setup ? 'wizardTitle' : 'surveySent'),{
      consequence:msg(setup ? 'wizardConnected' : (qTarget === 'irina' ? 'surveyWaiting' : 'surveyDelivered')),
      speaker:'bot',emotion:'focus',bark:msg(setup ? 'wizardConfirmed' : 'surveySentBark'),
      cascade:setup ? ['wizard'] : [],
    });
    checkLossCause(S);
    return true;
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
        maybeTriggerMidStageEvent(S, id, tools);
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
    return true;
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
    return true;
  }

  if (m.billing && id === 'to-spec' && m.wayfound) {
    writeBillingPlan(S);
    S.trail.spareHoursTotal = (S.trail.spareHoursTotal || 0) + Math.max(0,S.hoursLeft);
    pushStackBlock(S,{kind:'spec',msgKey:'billResult',tokensK:cost});
    recordOutcome(S,id,true,'stageTransitionClean',msg('billStamp'),{
      speaker:'denis',emotion:'respect',bark:msg('billNoMove'),consequence:msg('billDeferred'),
    });
    advanceStage(S,false);
    return true;
  }
  if (m.billing && id.startsWith('wayfinder_pick_')) {
    const chosenTarget = act.target || workshopTargets(S,id)[0].target;
    const answerKey = answerBilling(S,id,chosenTarget);
    const effectiveCost = id === 'wayfinder_pick_lag' && chosenTarget === 'daily' ? Math.max(2, cost - 4) : cost;
    pushStackBlock(S,{kind:'research',msgKey:answerKey,tokensK:effectiveCost});
    if (id === 'wayfinder_pick_lag' && chosenTarget === 'instant') {
      pushStackBlock(S,{kind:'noise',msgKey:'billLagInstantNoise',tokensK:12,noise:true});
    }
    recordOutcome(S,id,true,m.wayfound ? 'wayfinderCleared' : 'wayfinderTicketDone',msg('bill_answered'),{
      consequence:msg(answerKey),speaker:'bot',emotion:'smart',
      bark:msg(answerKey === 'billA_recent' ? 'billBack' : m.wayfound ? 'billStamp' : 'bill_open'),
    });
    checkLossCause(S);
    return true;
  }
  if (m.billing && id === 'wayfinder') {
    chartBilling(S);
    pushStackBlock(S,{kind:'research',msgKey:'billAudit',tokensK:cost});
    S.stack.at(-1).materialId = m.billing.map;
    recordOutcome(S,id,true,'wayfinderCharted',msg('billQ_audit'),{
      speaker:'bot',emotion:'smart',bark:msg('bill_open'),consequence:msg('billAudit'),
    });
    checkLossCause(S);
    return true;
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
      return true;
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
      return true;
    }

    if (isDirectPick && S.shelf.wayfinderMap) {
      const wf = S.shelf.wayfinderMap;
      const openBranches = (wf.tickets || []).filter((t) => t && !t.resolved);
      const chosenBranch = openBranches.find((t) => t.id === directBranchId) || openBranches[0] || null;
      resolveWayfinderBranch(S, wf, chosenBranch, cost, id);
      checkLossCause(S);
      return true;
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
      return true;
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
      return true;
    }

    resolveWayfinderBranch(S, wf, openBranches[0] || null, cost, id);
    checkLossCause(S);
    return true;
  }

  return false;
}

function applyGrillOrPrototypeAction(S, act, id, m, cost, tools) {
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
      const authTarget = m.auth ? (act.target || 'AccessGuard') : 'AccessGuard';
      const isAuthException = Boolean(m.auth && authTarget === 'allow_b');
      m.archPlanned = true;
      if (!m.grilled) {
        m.grilled = true;
        m.grillSource = 'shelf';
      }
      S.shelf.glossary = true;
      S.shelf.adrCount += 1;
      S.trail.skippedGlossary = false;
      const effectiveCost = isAuthException ? Math.max(4, cost - 6) : cost;
      pushStackBlock(S, { kind: 'grill', msgKey: 'stack_arch_plan', tokensK: effectiveCost, noise: false });
      if (S.contextK > getEffectiveSmartMax(S)) {
        if (hasChip(S, 'yolo_deploy')) markSynergyTriggered(S, 'yolo_deploy');
        else m.noisySpec = true;
      }
      if (m.auth) agreePolicy(S, authTarget);
      recordOutcome(S, id, true, 'archGrilledIntoFlow', msg('stamp_arch_grilled'), {
        consequence: msg(isAuthException ? 'authADRException' : (hasAccessTicket(S) ? 'authMattReady' : 'notice_arch_grilled')),
        speaker: isAuthException ? 'denis' : 'matt',
        emotion: isAuthException ? 'cocky' : 'approve',
        bark: msg(hasAccessTicket(S) ? 'authRule' : 'bark_arch_grilled'),
        cascade: ['grilling', 'domain-modeling'],
      });
      maybeTriggerMidStageEvent(S, id, tools);
    } else if (!m.grilled) {
      m.grilled = true;
      m.grillSource = 'shelf';
      m.planningInWindow = true;
      S.shelf.glossary = true;
      S.shelf.adrCount += 1;
      S.trail.skippedGlossary = false;
      pushStackBlock(S, { kind: 'grill', msgKey: 'stack_grill_docs', tokensK: cost, noise: false });
      if (S.contextK > getEffectiveSmartMax(S)) {
        if (hasChip(S, 'yolo_deploy')) markSynergyTriggered(S, 'yolo_deploy');
        else m.noisySpec = true;
      }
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
        maybeTriggerMidStageEvent(S, id, tools);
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
    return true;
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
        return true;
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
      m.stageUsedGrillMe = true;
      m.planningInWindow = true;
      S.trail.grillMeUsed += 1;
      if (!S.shelf.glossary) S.trail.skippedGlossary = true;
      pushStackBlock(S, { kind: 'grill', msgKey: 'stack_grill_me', tokensK: cost, noise: false, ephemeral: true });
      if (S.contextK > getEffectiveSmartMax(S)) {
        if (hasChip(S, 'yolo_deploy')) markSynergyTriggered(S, 'yolo_deploy');
        else m.noisySpec = true;
      }
      const hasGlossAlready = Boolean(S.shelf && S.shelf.glossary);
      recordOutcome(S, id, true, 'grillMeStackOnly', msg('stamp_grill_me_done'), {
        consequence: msg(hasGlossAlready ? 'notice_grill_me_has_gloss' : 'notice_grill_me_no_gloss'),
        speaker: 'matt',
        emotion: 'explain',
        bark: msg('bark_grill_me_done'),
        cascade: ['grilling'],
      });
      maybeTriggerMidStageEvent(S, id, tools);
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
    return true;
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
    return true;
  }

  return false;
}

function applyBlockerGate(S, id, m, cost, hCost) {
  // --- Gate Checks Before Planning & Build ---
  const blocker = firstBlocker(m, id);
  if (blocker) {
    if ((id === 'implement' || id === 'implement-spec') && tryCampaignTddSeamsIntercept(S, id, hCost, 'build')) {
      return true;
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
    return true;
  }

  return false;
}

function applyPlanningOrBuildAction(S, act, id, m, cost, hCost, tools, preReviewRisk = null) {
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
      if (S.contextK > getEffectiveSmartMax(S)) {
        if (hasChip(S, 'yolo_deploy')) markSynergyTriggered(S, 'yolo_deploy');
        else m.noisySpec = true;
      }
      const specBarkKeys = ['bark_spec_0', 'bark_spec_1', 'bark_spec_2'];
      recordOutcome(S, id, true, 'specDone', msg('stamp_spec_done'), {
        consequence: msg(S.project && m.noisySpec ? 'specNoiseSaved' : 'notice_spec_done'),
        speaker: 'matt',
        emotion: 'approve',
        bark: msg(specBarkKeys[(S.stage + S.turn) % specBarkKeys.length]),
      });
      maybeTriggerMidStageEvent(S, id, tools);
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
      if (S.contextK > getEffectiveSmartMax(S)) {
        if (hasChip(S, 'yolo_deploy')) markSynergyTriggered(S, 'yolo_deploy');
        else m.noisySpec = true;
      }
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
      maybeTriggerMidStageEvent(S, id, tools);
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
    const risk = preReviewRisk !== null
      ? preReviewRisk
      : (isIndependentGlossary
        ? getReviewRisk(S, id, { ignoreGlossaryMismatch: true })
        : getReviewRisk(S, id));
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
      const independentTriggered = !S._forecastNoRng && risk > 0 && reviewRoll < risk / 100;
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

    if (!S._forecastNoRng && risk > 0 && reviewRoll < risk / 100) {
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
    const risk = preReviewRisk !== null
      ? preReviewRisk
      : (isIndependentGlossary
        ? getReviewRisk(S, id, { ignoreGlossaryMismatch: true })
        : getReviewRisk(S, id));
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
      const independentTriggered = !S._forecastNoRng && risk > 0 && reviewRoll < risk / 100;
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

    if (!S._forecastNoRng && risk > 0 && reviewRoll < risk / 100) {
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

function applyAction(S, act, tools = null) {
  syncMirrors(S, { trackSmartExceed: false });
  const id = act.id;
  S.activeStrip = null;
  const m = S.mission;

  // Phase 1: Modal, mode, Denis pocket, and /retro dispatch (runs before stage hour payment)
  if (applyPrePaymentAction(S, id, m, tools)) return;
  if (m.retroWindow) {
    applyRetroAction(S, act);
    return;
  }

  // Phase 2: Affordability check, pre-consumption review risk snapshot, synergy/free-action accounting, and stage hour deduction
  let cost = tokenCost(S, id);
  const hCost = hourCost(S, id);
  if (hCost > S.hoursLeft) return;
  const preReviewRisk = (id === 'implement' || id === 'implement-spec' || id === 'diagnose')
    ? getReviewRisk(S, id, getModePolicy(S).independentGlossaryCheck ? { ignoreGlossaryMismatch: true } : {})
    : null;
  chargeActionHoursAndSynergies(S, id, m, hCost);

  // Phase 3: Wait, phase boundaries (/clear, /compact, /handoff, Subagent), and /wait-what
  if (applyBoundaryOrWaitAction(S, act, id, m, cost, hCost)) return;

  // Phase 4: Dumb Zone / Tactical Tornado guard (checked BEFORE landing any repo skill)
  const targetCheckCost = act.target ? tokenCost(S, id, act.target) : cost;
  if (S.contextK + targetCheckCost > ZONE_THRESHOLDS.RISK_MAX) {
    if (tryCampaignTddSeamsIntercept(S, id, hCost, 'dumb')) return;
    triggerTacticalTornado(S, id, targetCheckCost);
    return;
  }

  // Phase 5: /setup, tracker precondition gate, off-repo & jargon gates
  if (applySetupAndPreconditionGate(S, act, id, m, cost, hCost)) return;

  // Phase 6: Pull required project inputs into Stack and check Release stage dispatch
  if (getModePolicy(S).projectHistory) {
    for (const input of requiredInputs(S, id)) {
      pushStackBlock(S, { kind: 'source', ...input });
      Object.assign(S.stack.at(-1), input);
      cost -= input.tokensK;
    }
  }
  if (m.release && applyReleaseSkillAction(S, act, id, m, cost)) return;

  // Phase 7: On-ramp skills (/triage, /diagnose, /arch, /research, /questionnaire, /wizard, /wayfinder)
  if (applyOnrampSkillAction(S, act, id, m, cost, hCost, tools, preReviewRisk)) return;

  // Phase 8: Grilling & Prototype skills (/grill, /grill-me, /prototype)
  if (applyGrillOrPrototypeAction(S, act, id, m, cost, tools)) return;

  // Phase 9: Planning & Build blocker gate + execution (/to-spec, /to-tickets, /implement-spec, /implement)
  if (applyBlockerGate(S, id, m, cost, hCost)) return;
  applyPlanningOrBuildAction(S, act, id, m, cost, hCost, tools, preReviewRisk);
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
  let independentFixHours;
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
    if (hasChip(S, 'glass_cannon_tdd')) {
      fixHours += 1;
      markSynergyTriggered(S, 'glass_cannon_tdd');
    }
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
  if (hasChip(S, 'glass_cannon_tdd')) pushDamage += 10;
  if (S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_skip_tests')) {
    pushDamage += 8;
  }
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

export function reconcileSavedPersona(st) {
  if (!st || typeof st !== 'object' || !st.persona || typeof st.persona.id !== 'string') return st;
  const fresh = PERSONAS.find((p) => p.id === st.persona.id);
  if (fresh) {
    st.persona = stripPersonaForState(fresh);
  }
  return st;
}

function normalizeSavedRunLog(rawLog) {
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

function normalizeCampaignStateV5(rawState) {
  if (
    !rawState
    || typeof rawState !== 'object'
    || rawState.campaignVersion !== 3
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

  const st = clone(rawState);
  st.mode = 'campaign';
  reconcileSavedPersona(st);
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
  delete st.rotateFinale;
  if (!Array.isArray(st.campaignLineup)) st.campaignLineup = [];
  if (st.peakContextStage === undefined) st.peakContextStage = null;
  if (st.trail && typeof st.trail === 'object') {
    if (typeof st.trail.riskZoneEntries !== 'number') st.trail.riskZoneEntries = 0;
    if (typeof st.trail.guardrailIntercepts !== 'number') st.trail.guardrailIntercepts = 0;
    if (!st.trail.guardrailInterceptCounts || typeof st.trail.guardrailInterceptCounts !== 'object') {
      st.trail.guardrailInterceptCounts = {};
    }
  }
  st.runLog = normalizeSavedRunLog(st.runLog);
  if ((!Array.isArray(st.handSlots) || st.handSlots.length === 0) && status(st) === 'playing') {
    syncHandSlots(st);
  }
  return st;
}

export function migrateSavedCampaign(data) {
  if (!data || typeof data !== 'object' || data.version !== 5) return null;
  const state = normalizeCampaignStateV5(data.state);
  if (!state) return null;
  const entry = data.levelEntrySnapshot && typeof data.levelEntrySnapshot === 'object'
    ? normalizeCampaignStateV5(data.levelEntrySnapshot)
    : null;
  return {
    ...data,
    version: 5,
    state,
    levelEntrySnapshot: entry || clone(state),
  };
}

// Choose the legal targets once. Reserve modal workshops for genuine multi-option
// player decisions and the interactive Friday demo; single-target confirmations and
// cosmetic merge tie-breakers resolve directly on table click (SG-PX-10).
function campaignChoices(S,id) {
  if (id==='subagent') {
    const targets=assignmentOptions(S);
    return {targets,workshop:targets.length>1 && targets[0]?.tickets?'graph':null};
  }
  const graph=graphTargets(S.mission,id);
  if (graph) {
    const needsModal=id==='implement' && graph.length>1;
    return {targets:graph,workshop:needsModal?'graph':null};
  }
  const release=releaseTargets(S,id);
  if (release) {
    const needsModal=id==='begin-demo' || release.length>1;
    return {targets:release,workshop:needsModal?'release':null};
  }
  const receipt=receiptTargets(S,id);
  if (receipt) return {targets:receipt,workshop:receipt.length>1?'receipt':null};
  const interview=actOneTargets(S,id);
  if (interview) return {targets:interview};
  const standard=workshopTargets(S,id);
  return {targets:standard,workshop:standard?.length>1?'standard':null};
}


// --- Extracted Subsystems (hints.js & view-model.js — zero ESM cycles) ---

const hintsSubsystem = createHintsSubsystem({
  status,
  legalActionIds,
  hourCost,
  tokenCost,
  applyAction,
  getAvailableDenisHack,
  hasBlockingOpenWork,
  hasOpenWork,
  hasChip,
  knownSkills,
  getCompactAfterK,
  getCompactMinK,
  getD4CompromiseFactors,
  hasContractReview,
  integrationFix,
  getSynergyUsesLeft,
  canNightSubagentPrecheck,
  needsWayfinderClear,
  isReadyForClear,
  isReadyForHandoffExternal,
  getHandoffCapK,
  campaignForecast,
  defaultTarget: (S, id) => (getModePolicy(S).projectHistory ? campaignChoices(S, id)?.targets?.[0]?.target : undefined),
  observe: (S) => viewModelSubsystem.observe(S),
});

export const buildDeadline = hintsSubsystem.buildDeadline;
const analyzeReviewFixDeadline = hintsSubsystem.analyzeReviewFixDeadline;
const isReviewFixFatal = hintsSubsystem.isReviewFixFatal;
export const recommendAction = hintsSubsystem.recommendAction;
export const requestHint = hintsSubsystem.requestHint;

const viewModelSubsystem = createViewModelSubsystem({
  SKILLS,
  DILEMMAS,
  RETRO_UPGRADES,
  SKILL_INTRO_STAGE,
  ONRAMP_IDS,
  FLOW_IDS,
  ALL_HAND_IDS,
  hasChip,
  getCollectedRetroChipSet,
  getSynergyPerStageUses,
  getSynergyUsesLeft,
  knownSkills,
  getMaxRetroSlots,
  getEffectiveSmartMax,
  getHandoffCapK,
  getActiveDebtCount,
  getDebtTaxK,
  getRetroSalvageHealPct,
  computeShiftId,
  getNightShiftSubKey,
  coveredReport,
  getCampaignGuardrailEffectKey,
  shouldOpenCampaignRetro,
  getEligibleRetroUpgrades,
  capriceGrantsRetroBonus,
  getCompactMinK,
  getD4CompromiseFactors,
  hourCost,
  tokenCost,
  requiredInputs,
  getUnderlyingReviewRisk,
  getReviewRisk,
  getChipOriginStage,
  damageAmount,
  pickRetroChoices,
  isSingleTicketFanoutBlockedV2,
  canNightSubagentPrecheck,
  assignmentOptions,
  canSubagentHelp,
  getSubagentNetAfterK,
  isReadyForClear,
  isReadyForHandoffOut,
  isReadyForHandoffBack,
  isReadyForHandoffExternal,
  campaignForecast,
  legalActionIds,
  getPendingBuildGuaranteedHpLoss,
  buildDeadline,
  analyzeReviewFixDeadline,
  isReviewFixFatal,
  getAvailableDenisHack,
  buildCampaignRetroReason,
  status,
  getDenisHackImmediateHpLoss,
  isFinalStage,
  hasContractReview,
});

const {
  domainConflictParam,
  hasAccessTicket,
  computeHandLayout,
  getActiveSymptoms,
} = viewModelSubsystem;

export const computeShift = viewModelSubsystem.computeShift;
export const getShelfItems = viewModelSubsystem.getShelfItems;
export const getActiveSynergies = viewModelSubsystem.getActiveSynergies;
export const resolveLearnCopyKey = viewModelSubsystem.resolveLearnCopyKey;
export const getDeclarativeGuardrailPreviews = viewModelSubsystem.getDeclarativeGuardrailPreviews;
export const getEndHygieneFactKey = viewModelSubsystem.getEndHygieneFactKey;
export const getHandoffPreview = viewModelSubsystem.getHandoffPreview;
export const getSubagentPreview = viewModelSubsystem.getSubagentPreview;
export const getClearPreview = viewModelSubsystem.getClearPreview;
export const getActiveDilemmas = viewModelSubsystem.getActiveDilemmas;
export const selectFocusedTable = viewModelSubsystem.selectFocusedTable;
export const formatDailyMoveStrip = viewModelSubsystem.formatDailyMoveStrip;
export const buildDailyShareText = viewModelSubsystem.buildDailyShareText;
export const buildReleasePassData = viewModelSubsystem.buildReleasePassData;
export const observe = viewModelSubsystem.observe;
export const getViewModel = viewModelSubsystem.getViewModel;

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
    get codexCategories() { return getCodexCategories(); },
    get codex() { return getCodex().cards; },
    get phaseBoundaryTree() { return getPhaseBoundaryTree(); },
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
    return startBossStateCore(seed, tools, options, { stripPersonaForState, stripComicForState, getContextZone, syncMirrors, syncHandSlots });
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
  apply(S, act, tools) {
    applyWithTeaching(S, act, tools);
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
      Object.assign(S, startState(S.seed, task.spec.tier, random, 0, { variedEnv: true }));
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

if (typeof globalThis !== 'undefined') globalThis.GAME_RULES = GAME_RULES;

export default GAME_RULES;
