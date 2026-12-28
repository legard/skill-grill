// Zero-DOM Run Mode domain module for Skill Grill:
// 5-day branching Run Map, node builders, Overtime escalation & transitions,
// mid-stage events, Denis hacks, and Lena caprices.

import { DEFAULT_LOCALE, ensureLocale, getLocaleEntry, t as i18nT } from './i18n/index.js';
import {
  TIER_CONFIG,
  ZONE_THRESHOLDS,
  barkDesc,
  cloneData,
  deterministicFloat,
  getModePolicy,
  makeDeterministicRand,
  msg,
  nextStateRand,
} from './domain-core.js';
import { SCENARIO_POOL, buildScenarioStage, computeEpilogueArchetype } from './scenarios.js';

export const DENIS_HACKS = [
  {
    id: 'hack_ts_ignore',
    cmd: '// @ts-ignore',
    title: 'Заткнуть баг или блок шума',
    costText: '0 ч · 0k сейчас',
    bombLabel: 'Бомба Дениса: @ts-ignore (+15% ревью)',
    bombDesc: 'Мгновенно закрывает баг или снимает блок шума, но вешает +15% риска ревью на весь забег.',
    bark: 'Типы подождут до понедельника!',
  },
  {
    id: 'hack_copypaste',
    cmd: 'Скопипастить ответ',
    title: 'Обход разведки и стен',
    costText: '0 ч · 0k сейчас',
    bombLabel: 'Бомба Дениса: копипаст (+18k старта)',
    bombDesc: 'Мгновенно закрывает чужой API / анкету / OAuth (−10% репо, без ранга S), но добавит +18k шума в старт следующих этапов.',
    bark: 'Работает на моём ноуте!',
  },
  {
    id: 'hack_make_pretty',
    cmd: '«Сделай красиво»',
    title: 'Скип прожарки и спеки',
    costText: '1 ч · +8k сейчас',
    bombLabel: 'Бомба Дениса: мутный промпт (жаргон)',
    bombDesc: 'Мгновенно заменяет прожарку и спеку, но Бот сорвётся в жаргон на следующих этапах.',
    bark: 'Зачем гриль? И так ясно!',
  },
  {
    id: 'hack_skip_tests',
    cmd: 'Без проверок (SKIP_HOOKS=1)',
    title: 'Обход триажа, макета или долга',
    costText: '0 ч · +4k сейчас',
    bombLabel: 'Бомба Дениса: SKIP_HOOKS (+10% ревью / +8% пуш)',
    bombDesc: 'Мгновенно снимает завал тикетов, туман UI или Ком грязи (−10% репо, без S), но усиливает риск ревью (+10%) и урон пуша (+8%) до конца забега.',
    bark: 'Хуки тормозят релиз — пушим без проверки!',
  },
  {
    id: 'hack_force_push',
    cmd: 'Форс-пуш (git push -f)',
    title: 'Протолкнуть тикет в обход',
    costText: '0 ч · +6k сейчас',
    bombLabel: 'Бомба Дениса: git push -f (−1 ч дальше)',
    bombDesc: 'Мгновенно закрывает 1 тикет Ночной смены (−12% репо, без S), но отнимает −1 ч бюджета на следующих этапах.',
    bark: 'Форс-пушнул в main — погнали дальше!',
  },
];

export const LENA_CAPRICES = [
  {
    id: 'no_compact',
    title: 'Без сжатия и шума',
    desc: 'Закрой этап без /compact и Шумной спеки: +65 очков и расширение выбора /retro до 3 защит (если было 2).',
    bonusScore: 65,
  },
  {
    id: 'spare_4h',
    title: 'Запас ≥ 4 ч',
    desc: 'Финишируй с запасом от 4 часов: +65 очков и расширение выбора /retro до 3 защит (если было 2).',
    bonusScore: 65,
  },
  {
    id: 'clean_smart',
    title: 'Чистая Умная зона',
    desc: 'Не выходи из Умной зоны весь этап: +75 очков и расширение выбора /retro до 3 защит (если было 2).',
    bonusScore: 75,
  },
  {
    id: 'zero_mistakes',
    title: 'Ни одной осечки',
    desc: 'Пройди этап с 0 ошибок и 0 торнадо: +60 очков и расширение выбора /retro до 3 защит (если было 2).',
    bonusScore: 60,
  },
  {
    id: 'glossary_first',
    title: 'Словарь вместо устного брифа',
    desc: 'Закрой этап с GLOSSARY.md и без /grill-me: +60 очков и расширение выбора /retro до 3 защит (если было 2).',
    bonusScore: 60,
  },
  {
    id: 'no_risk_build',
    title: 'Сборка только в Умной зоне',
    desc: 'Проведи все сборки строго в Умной зоне: +70 очков и расширение выбора /retro до 3 защит (если было 2).',
    bonusScore: 70,
  },
  {
    id: 'single_clear_cap',
    title: 'Не больше одного /clear',
    desc: 'Закрой этап, нажав /clear не более 1 раза: +65 очков и расширение выбора /retro до 3 защит (если было 2).',
    bonusScore: 65,
  },
];

export const RUN_NODE_TYPES = {
  prod_bug: {
    id: 'prod_bug',
    title: 'Срочный прод-баг',
    subtitle: 'Быстрый фикс в одном окне',
    riskLabel: 'Риск для репо',
    rewardLabel: '+2 часа на следующий день',
    archetypes: ['bug_full_cycle'],
    bonusHoursNext: 2,
    rareRetro: false,
    grantsChip: false,
    slotTemplate: {
      beat: 'onramps',
      difficulty: 3,
      multiTicket: false,
      needsGrill: false,
      bugOnly: true,
      publishPr: false,
      hoursBudget: 5,
      flags: { bugActive: true },
    },
  },
  debt_audit: {
    id: 'debt_audit',
    title: 'Аудит техдолга',
    subtitle: '/improve-codebase-architecture + поток',
    riskLabel: 'Тратит время сейчас',
    rewardLabel: 'Снимает налог долга + 15% репо',
    archetypes: ['arch_debt_dilemma'],
    bonusHoursNext: 0,
    rareRetro: false,
    grantsChip: false,
    slotTemplate: {
      beat: 'debt',
      difficulty: 3,
      multiTicket: false,
      needsGrill: false,
      bugOnly: false,
      publishPr: false,
      hoursBudget: 8,
      flags: { mudDebt: true },
    },
  },
  wayfinder_epic: {
    id: 'wayfinder_epic',
    title: 'Мега-эпик /wayfinder',
    subtitle: 'Многосессионная карта развилок',
    riskLabel: 'Повышенная сложность',
    rewardLabel: 'Редкая защита /retro',
    archetypes: ['wayfinder_epic'],
    bonusHoursNext: 0,
    rareRetro: true,
    grantsChip: true,
    epicScoreBonus: 55,
    slotTemplate: {
      beat: 'climax',
      difficulty: 4,
      multiTicket: true,
      needsGrill: false,
      bugOnly: false,
      publishPr: true,
      hoursBudget: 13,
      wayfinderDestination: 'spec',
      flags: { epicScale: true },
    },
  },
  product_feature: {
    id: 'product_feature',
    title: 'Продуктовая фича',
    subtitle: 'Туман UI/API и дилеммы смены',
    riskLabel: 'Зона риска и туман UI/API',
    rewardLabel: 'Сбалансированный PR + защита',
    archetypes: ['prototype_and_risk_zone', 'research_and_jargon'],
    bonusHoursNext: 0,
    rareRetro: false,
    grantsChip: true,
    slotTemplate: {
      beat: 'detours',
      difficulty: 3,
      multiTicket: true,
      needsGrill: true,
      bugOnly: false,
      publishPr: true,
      hoursBudget: 11,
      flags: { uiFog: true },
    },
  },
  friday_boss: {
    id: 'friday_boss',
    title: 'Пятница-босс: релиз',
    subtitle: 'Финальный PR под давлением',
    riskLabel: 'Все угрозы недели сразу',
    rewardLabel: 'Победа и выход в Овертайм',
    archetypes: ['friday_boss_climax'],
    bonusHoursNext: 0,
    rareRetro: true,
    grantsChip: true,
    slotTemplate: {
      beat: 'climax',
      difficulty: 5,
      multiTicket: true,
      needsGrill: false,
      bugOnly: false,
      publishPr: true,
      hoursBudget: 18,
      flags: {
        jargonFog: true,
        externalUnknown: true,
        stakeholderBlocked: true,
        epicScale: true,
        uiFog: true,
        humanWall: true,
      },
    },
  },
};

export const MID_STAGE_EVENTS = {
  oauth_wall: {
    id: 'oauth_wall',
    title: 'ЧП на этапе! Провайдер сбросил OAuth',
    speaker: 'bot',
    emotion: 'strained',
    text: 'OAuth-консоль не пускает роботов — нужна рука человека с капчей и ключом в браузере.',
    bark: 'ЧП с OAuth — роботов не пускают!',
  },
  jargon_burst: {
    id: 'jargon_burst',
    title: 'ЧП на этапе! Жаргонная буря',
    speaker: 'bot',
    emotion: 'strained',
    text: 'Вы абсолютно правы! Уже поднял «адаптер-синглтон»… Стой — останови меня и переведи на человеческий!',
    bark: 'Срываюсь в жаргон — тормози!',
  },
  debt_spike: {
    id: 'debt_spike',
    title: 'ЧП на этапе! Всплеск техдолга',
    speaker: 'matt',
    emotion: 'skeptic',
    text: 'В модуле всплыл скрытый ком грязи — обзор /improve-codebase-architecture или удар по репо и налог токенов.',
    bark: 'Всплыл техдолг — чиним или терпим?',
  },
  scope_creep: {
    id: 'scope_creep',
    title: 'ЧП на этапе! Вброс в скоуп',
    speaker: 'lena',
    emotion: 'urgent',
    text: 'Заказчик срочно докинул мелкую доработку к демо — в Стек прилетели лишние требования и шум.',
    bark: 'Ещё одна срочная мелочь к демо!',
  },
  ci_flake: {
    id: 'ci_flake',
    title: 'ЧП на этапе! Флаки-падение CI',
    speaker: 'denis',
    emotion: 'panic',
    text: 'Пайплайн покраснел на плавающем тесте: логи забили Стек, а риск замечания на проверке вырос на +12%.',
    bark: 'CI покраснел на ровном месте!',
  },
  context_drift: {
    id: 'context_drift',
    title: 'ЧП на этапе! Дрейф контекста',
    speaker: 'bot',
    emotion: 'strained',
    text: 'В памяти смешались старая и новая версии задачи — Умная зона сжалась на 10k до чистого сброса окна.',
    bark: 'Путаю старую и новую версию задачи!',
  },
  review_defect_standards: {
    id: 'review_defect',
    vector: 'Standards',
    title: 'Замечание /code-review [Стандарты]',
    speaker: 'matt',
    emotion: 'skeptic',
    text: 'Ревью [Стандарты] нашло разнобой имён и контрактов. Потратишь час на фикс или пушишь с уроном репо?',
    bark: 'На ревью всплыл разнобой — чиним?',
  },
  review_defect_spec: {
    id: 'review_defect',
    vector: 'Spec',
    title: 'Замечание /code-review [Спека]',
    speaker: 'matt',
    emotion: 'skeptic',
    text: 'Ревью [Спека] поймало забытый крайний случай в PR. Фикс за час или пуш с уроном репо?',
    bark: 'На ревью нашли дыру в спеке — чиним?',
  },
};

const RUN_DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница'];
const FORK_NODE_POOL = ['prod_bug', 'debt_audit', 'wayfinder_epic', 'product_feature'];

// Single source of truth for Env Guardrails whose 0h behavior shifts at OT6+ (freeActionsCap === 0).
export const OT6_SHIFT_GUARDRAIL_IDS = new Set([
  'quick_clear',
  'auto_wizard',
  'async_senior',
  'monorepo_steroids',
  'subagent_pool',
  'handoff_relay',
  'smart_compact',
  'blitz_grill',
  'deep_modules',
]);

// Rotating Overtime milestone twists triggered every 3 Overtime days (OT3, OT6, OT9, OT12, ...).
export const OVERTIME_MILESTONE_TWISTS = [
  {
    id: 'audit_crunch',
    cycle: 0,
    reviewRiskBonus: 10,
    cleanRewardHeal: 6,
    cleanRewardScore: 60,
  },
  {
    id: 'zero_hour_lock',
    cycle: 1,
    zeroHourLockout: true,
    reviewRiskBonus: 8,
    cleanRewardHeal: 6,
    cleanRewardScore: 80,
  },
  {
    id: 'hot_context',
    cycle: 2,
    startStackBonusK: 8,
    skillDiscountK: 4,
    cleanRewardHours: 1,
    cleanRewardScore: 100,
  },
];

export function getOvertimeMilestoneEffectiveHeal(twist, overtimeDay = null) {
  if (!twist || !(twist.cleanRewardHeal > 0)) return 0;
  const ot = overtimeDay != null ? Math.max(0, Math.floor(Number(overtimeDay) || 0)) : Math.max(0, Math.floor(Number(twist.overtimeDay) || 0));
  const healMult = ot >= 4 ? 0.5 : 1;
  return Math.max(1, Math.round(twist.cleanRewardHeal * healMult));
}

export function getOvertimeMilestoneTwist(overtimeDay = 0) {
  const ot = Math.max(0, Math.floor(Number(overtimeDay) || 0));
  if (ot <= 0 || ot % 3 !== 0) return null;
  const cycleIdx = (Math.floor(ot / 3) - 1) % OVERTIME_MILESTONE_TWISTS.length;
  const base = OVERTIME_MILESTONE_TWISTS[cycleIdx] || OVERTIME_MILESTONE_TWISTS[0];
  return {
    ...base,
    overtimeDay: ot,
    day: 5 + ot,
    effectiveCleanRewardHeal: getOvertimeMilestoneEffectiveHeal(base, ot),
  };
}

export function localizeOvertimeMilestoneTwist(twist, locale = DEFAULT_LOCALE) {
  if (!twist || !twist.id) return null;
  const loc = ensureLocale(locale);
  const heal = getOvertimeMilestoneEffectiveHeal(twist);
  const params = { ot: twist.overtimeDay, day: twist.day, ...(heal > 0 ? { heal } : {}) };
  return {
    ...twist,
    effectiveCleanRewardHeal: heal,
    title: i18nT(loc, `ot_twist_${twist.id}_title`, params),
    desc: i18nT(loc, `ot_twist_${twist.id}_desc`, params),
    reward: i18nT(loc, `ot_twist_${twist.id}_reward`, params),
    modText: i18nT(loc, `ot_twist_${twist.id}_mod`, params),
  };
}

export function getRunDayDescriptor(day, overtimeDay = 0, { isBoss = false } = {}) {
  if (overtimeDay === 1) return { key: 'overtimeDay_1', params: { day } };
  if (overtimeDay === 2) return { key: 'overtimeDay_2', params: { day } };
  if (overtimeDay >= 3) return { key: 'overtimeDay_loop', params: { loop: overtimeDay - 1, day } };
  if (isBoss && day === 5) return { key: 'runDay_5_boss', params: {} };
  if (day >= 1 && day <= 5) return { key: `runDay_${day}`, params: {} };
  return { key: 'runDay_generic', params: { day } };
}

export function getOvertimeDayLabel(day, overtimeDay, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const desc = getRunDayDescriptor(day, overtimeDay);
  const entry = getLocaleEntry(loc, desc.key);
  if (typeof entry === 'string') return i18nT(loc, desc.key, desc.params);
  if (overtimeDay === 1) return `Суббота (День ${day}) · Хотфикс из кофейни`;
  if (overtimeDay === 2) return `Воскресенье (День ${day}) · Пароль от прода`;
  if (overtimeDay >= 3) return `Понедельник №${overtimeDay - 1} (День ${day}) · Петля времени?`;
  return RUN_DAY_NAMES[day - 1] || `День ${day}`;
}

export function getOvertimeSmartMax(overtimeDay = 0) {
  const ot = Math.max(0, Math.floor(Number(overtimeDay) || 0));
  if (ot <= 0) return 100;
  if (ot === 1) return 90;
  if (ot === 2) return 80;
  if (ot === 3) return 75;
  if (ot === 4) return 70;
  if (ot === 5) return 65;
  if (ot === 6) return 60;
  return Math.max(50, 60 - 5 * (ot - 6));
}

export function getOvertimeEscalation(overtimeDay = 0, { personaHoursDelta = 0 } = {}) {
  const ot = Math.max(0, Math.floor(Number(overtimeDay) || 0));
  const smartCap = getOvertimeSmartMax(ot);
  if (ot <= 0) {
    return {
      penalty: 0,
      minHours: 5,
      jitterK: 0,
      smartCap,
      riskMult: 1,
      dmgMult: 1,
      freeActionsCap: Infinity,
      healMult: 1,
      maxEvents: 1,
      guaranteedEvent: false,
      milestoneTwist: null,
      modifiers: [],
    };
  }
  const penaltyTable = [0, 1, 2, 2, 3, 3, 4];
  const penalty = ot <= 6 ? penaltyTable[ot] : (4 + (ot - 6));
  const minHours = ot >= 6 ? 4 : 5;
  const jitterTable = [0, 8, 14, 20, 26, 30, 34];
  const jitterK = ot <= 6 ? jitterTable[ot] : Math.min(46, 34 + 4 * (ot - 6));
  const riskTable = [1, 1.15, 1.3, 1.5, 1.75, 2.0, 2.25];
  const riskMult = ot <= 6 ? riskTable[ot] : Number((2.25 + (ot - 6) * 0.25).toFixed(2));
  const dmgTable = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.65];
  const dmgMult = ot <= 6 ? dmgTable[ot] : Number((1.65 + (ot - 6) * 0.15).toFixed(2));
  const freeActionsCap = ot >= 6 ? 0 : (ot >= 3 ? 1 : Infinity);
  const healMult = ot >= 4 ? 0.5 : 1;
  const maxEvents = ot >= 5 ? 2 : 1;
  const guaranteedEvent = true;
  const milestoneTwist = getOvertimeMilestoneTwist(ot);
  const modifiers = [
    { key: 'ot_mod_budget', params: { h: penalty, minH: minHours } },
    { key: 'ot_mod_jitter', params: { k: jitterK } },
  ];
  if (smartCap < 100) {
    modifiers.push({ key: 'ot_mod_smart_cap', params: { k: smartCap } });
  }
  if (riskMult > 1) {
    modifiers.push({ key: 'ot_mod_risk', params: { mult: riskMult, dmgPct: Math.round((dmgMult - 1) * 100) } });
  }
  if (freeActionsCap === 1) {
    modifiers.push({ key: 'ot_mod_free_cap_1' });
  } else if (freeActionsCap === 0) {
    modifiers.push({ key: 'ot_mod_free_cap_0' });
  }
  if (healMult < 1) {
    modifiers.push({ key: 'ot_mod_heal_half' });
  }
  if (maxEvents >= 2) {
    modifiers.push({ key: 'ot_mod_max_events', params: { n: maxEvents } });
  }
  if (milestoneTwist) {
    const heal = getOvertimeMilestoneEffectiveHeal(milestoneTwist, ot);
    modifiers.push({
      key: `ot_twist_${milestoneTwist.id}_mod`,
      params: { ot, day: 5 + ot, ...(heal > 0 ? { heal } : {}) },
      isMilestone: true,
      twistId: milestoneTwist.id,
    });
  }
  return {
    penalty,
    minHours,
    jitterK,
    smartCap,
    riskMult,
    dmgMult,
    freeActionsCap,
    healMult,
    maxEvents,
    guaranteedEvent,
    milestoneTwist,
    modifiers,
  };
}

export function getOvertimeModifiers(overtimeDay = 0, opts = {}) {
  return getOvertimeEscalation(overtimeDay, opts).modifiers;
}

/**
 * Generate a 2-node fork for a given Free Run day (1..4 or Overtime day 6+).
 * 100% deterministic by (seed, day, usedScenarioIds).
 */
export function buildRunDayFork(seed, day, usedScenarioIds = [], overtimeDay = 0, { allChipsOwned = false, debtLockedPool = false, locale = DEFAULT_LOCALE } = {}) {
  const loc = ensureLocale(locale);
  const rand = makeDeterministicRand(seed, day * 131 + overtimeDay * 977);
  const pool = FORK_NODE_POOL.slice();
  // Shuffle deterministically and pick 2 distinct node types
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const chosenTypes = [pool[0], pool[1]];
  const used = new Set(usedScenarioIds || []);

  return chosenTypes.map((typeId, choiceIdx) => {
    const def = RUN_NODE_TYPES[typeId];
    const candidates = SCENARIO_POOL.filter((sc) => def.archetypes.includes(sc.archetype) && !sc.offRepo);
    let fresh = candidates.filter((sc) => !used.has(sc.id));
    if (fresh.length === 0) fresh = candidates;
    const scenario = fresh[Math.floor(rand() * fresh.length)] || candidates[0];
    used.add(scenario.id);
    const dayDesc = getRunDayDescriptor(day, overtimeDay);
    const dayLabel = getOvertimeDayLabel(day, overtimeDay, loc);
    const grantsChip = Boolean(def.grantsChip || def.rareRetro);
    const useAllChipsReward = Boolean(allChipsOwned && grantsChip);
    const useDebtLockedReward = Boolean(!useAllChipsReward && debtLockedPool && grantsChip);
    const rewardLabel = useAllChipsReward
      ? i18nT(loc, 'runNode_allChipsReward')
      : (useDebtLockedReward
        ? i18nT(loc, 'runNode_reward_debt_locked')
        : i18nT(loc, `runNode_${typeId}_rewardLabel`));

    return {
      nodeId: `run-d${day}-c${choiceIdx}-${typeId}`,
      choiceIndex: choiceIdx,
      day,
      dayKey: dayDesc.key,
      dayParams: dayDesc.params,
      dayLabel,
      overtimeDay,
      type: typeId,
      allChipsOwned: Boolean(allChipsOwned),
      debtLockedPool: Boolean(debtLockedPool),
      title: i18nT(loc, `runNode_${typeId}_title`),
      subtitle: i18nT(loc, `runNode_${typeId}_subtitle`),
      riskLabel: i18nT(loc, `runNode_${typeId}_riskLabel`),
      rewardLabel,
      bonusHoursNext: def.bonusHoursNext,
      rareRetro: def.rareRetro,
      scenarioId: scenario.id,
      scenarioTitle: i18nT(loc, `sc_${scenario.id}_title`),
      domain: scenario.domain,
      domainLabel: i18nT(loc, `domain_${scenario.domain}`),
      speaker: scenario.speaker,
      emotion: scenario.emotion,
    };
  });
}

/**
 * Generate the deterministic Friday Boss node for Day 5 of a Free Run.
 */
export function buildRunBossNode(seed, usedScenarioIds = [], { locale = DEFAULT_LOCALE } = {}) {
  const loc = ensureLocale(locale);
  const rand = makeDeterministicRand(seed, 5 * 131 + 503);
  const candidates = SCENARIO_POOL.filter((sc) => sc.archetype === 'friday_boss_climax' && !sc.offRepo);
  const used = new Set(usedScenarioIds || []);
  let fresh = candidates.filter((sc) => !used.has(sc.id));
  if (fresh.length === 0) fresh = candidates;
  const scenario = fresh[Math.floor(rand() * fresh.length)] || candidates[0];
  const dayDesc = getRunDayDescriptor(5, 0, { isBoss: true });

  return {
    nodeId: `run-d5-boss-${scenario.id}`,
    choiceIndex: 0,
    day: 5,
    dayKey: dayDesc.key,
    dayParams: dayDesc.params,
    dayLabel: i18nT(loc, dayDesc.key, dayDesc.params),
    overtimeDay: 0,
    type: 'friday_boss',
    allChipsOwned: false,
    title: i18nT(loc, 'runNode_friday_boss_title'),
    subtitle: i18nT(loc, 'runNode_friday_boss_subtitle'),
    riskLabel: i18nT(loc, 'runNode_friday_boss_riskLabel'),
    rewardLabel: i18nT(loc, 'runNode_friday_boss_rewardLabel'),
    bonusHoursNext: 0,
    rareRetro: true,
    scenarioId: scenario.id,
    scenarioTitle: i18nT(loc, `sc_${scenario.id}_title`),
    domain: scenario.domain,
    domainLabel: i18nT(loc, `domain_${scenario.domain}`),
    speaker: scenario.speaker,
    emotion: scenario.emotion,
  };
}

/**
 * Build a complete Mission object for a selected Free Run / Overtime map node.
 */
export function buildRunNodeMission(node, seed, tierCfg, { bonusHoursCarry = 0, overtimeDay = 0, personaHoursDelta = 0 } = {}) {
  const def = RUN_NODE_TYPES[node.type] || RUN_NODE_TYPES.product_feature;
  const scenario = SCENARIO_POOL.find((sc) => sc.id === node.scenarioId) || SCENARIO_POOL[0];
  const rand = makeDeterministicRand(seed, node.day * 257 + node.choiceIndex * 37 + overtimeDay * 71);

  // Derive accurate flags from scenario archetype for product_feature (UI fog vs Research+Jargon)
  let flags = cloneData(def.slotTemplate.flags);
  if (node.type === 'product_feature') {
    if (scenario.archetype === 'research_and_jargon') {
      flags = { externalUnknown: true, jargonFog: true };
    } else {
      flags = { uiFog: true };
    }
  }

  const dayDesc = getRunDayDescriptor(node.day, overtimeDay, { isBoss: node.type === 'friday_boss' });
  const escalation = getOvertimeEscalation(overtimeDay, { personaHoursDelta });
  const overtimePenalty = escalation.penalty;
  const slot = {
    num: 10, // All skills unlocked in Free Run
    id: `run_d${node.day}_${node.type}`,
    legacyId: `run-d${node.day}`,
    archetype: scenario.archetype,
    curatedScenarioId: scenario.id,
    act: node.day <= 2 ? 2 : 3,
    dayKey: dayDesc.key,
    dayParams: dayDesc.params,
    beat: def.slotTemplate.beat,
    difficulty: Math.min(5, def.slotTemplate.difficulty + (overtimeDay > 0 ? 1 : 0)),
    tutorial: false,
    multiTicket: def.slotTemplate.multiTicket,
    needsGrill: def.slotTemplate.needsGrill,
    bugOnly: def.slotTemplate.bugOnly,
    publishPr: def.slotTemplate.publishPr,
    wayfinderDestination: def.slotTemplate.wayfinderDestination || null,
    stripBefore: null,
    hoursBudget: Math.max(escalation.minHours, def.slotTemplate.hoursBudget - overtimePenalty) + bonusHoursCarry,
    flags,
  };

  // Escalate starting Stack load in Overtime (capped at 138k below Dumb Zone 145k)
  const isBossNode = node.type === 'friday_boss';
  const overtimeJitter = escalation.jitterK;
  const mission = buildScenarioStage(slot, scenario, tierCfg, rand, {
    campaignRunCount: 1,
    variedEnv: true,
    jitter: overtimeJitter,
    maxStackCap: overtimeDay > 0 ? 138 : 124,
    maxComplications: (overtimeDay > 0 || node.day >= 5) ? 2 : 1,
  });

  // SG-PX-11: Never stack tight-deadline on Day 5 Friday Boss (guarantees fair 17h+ budget for Matt without Denis Shortcuts).
  if (isBossNode && mission.tightDeadline) {
    mission.tightDeadline = false;
    mission.hoursBudget = Math.max(def.slotTemplate.hoursBudget + bonusHoursCarry, mission.hoursBudget + 2);
    if (Array.isArray(mission.complications)) {
      mission.complications = mission.complications.filter((c) => (typeof c === 'string' ? c : c && c.id) !== 'tight-deadline');
    }
  }

  // Round 11 (Q1-A): Continued Overtime Escalation Modifiers (Day 6 / 7 / 8 / 9 / 10+)
  if (escalation.guaranteedEvent) {
    mission.overtimeGuaranteedEvent = true;
  }
  if (escalation.smartCap < 100) {
    mission.smartZoneOverride = escalation.smartCap;
  }
  if (escalation.riskMult > 1) {
    mission.overtimeRiskMult = escalation.riskMult;
  } else if (isBossNode) {
    mission.overtimeRiskMult = 1.45;
  }
  if (escalation.dmgMult > 1) {
    mission.overtimeDmgMult = escalation.dmgMult;
  } else if (isBossNode) {
    mission.overtimeDmgMult = 1.35;
  }
  mission.overtimeMinHours = escalation.minHours;
  mission.overtimeFloored = Boolean(overtimeDay >= 6 && (def.slotTemplate.hoursBudget - overtimePenalty) <= escalation.minHours);
  mission.freeActionsCap = escalation.freeActionsCap;
  mission.healMult = escalation.healMult;
  mission.overtimeMaxEvents = escalation.maxEvents;
  mission.overtimeMilestoneTwist = escalation.milestoneTwist ? cloneData(escalation.milestoneTwist) : null;
  mission.overtimeModifiers = escalation.modifiers;

  mission.runNodeType = node.type;
  mission.runNodeId = node.nodeId;
  mission.runDay = node.day;
  mission.overtimeDay = overtimeDay;
  mission.rareRetroReward = Boolean(node.rareRetro);
  mission.grantsChip = Boolean(def.grantsChip || def.rareRetro);
  mission.bonusHoursCarry = bonusHoursCarry;
  mission.bonusHoursOnClear = (node.type === 'prod_bug' && overtimeDay > 0)
    ? (overtimeDay >= 5 ? 0 : 1)
    : (def.bonusHoursNext || 0);
  mission.midEventsFired = [];
  mission.pendingReviewChoice = null;
  mission.activeMidEvent = null;

  return mission;
}

// Layer 2: Combinatorial complications applied on repeat runs / varied env runs.

function hasRunChip(S, id) {
  return Boolean(S && S.shelf && Array.isArray(S.shelf.retroChips) && S.shelf.retroChips.includes(id));
}

function defaultResolveDescriptor(loc, desc, fallback = '') {
  if (!desc) return fallback;
  if (typeof desc === 'string') return desc;
  if (desc.key) return i18nT(loc, desc.key, desc.params);
  return fallback;
}

export function stripCapriceForState(cap) {
  if (!cap) return null;
  return {
    id: cap.id,
    bonusScore: cap.bonusScore,
  };
}

export function pickLenaCaprice(seed, stageSalt, missionNum, { excludeIds = [] } = {}) {
  const pool = excludeIds.length
    ? LENA_CAPRICES.filter((c) => !excludeIds.includes(c.id))
    : LENA_CAPRICES;
  const list = pool.length ? pool : LENA_CAPRICES;
  const capIdx = Math.floor(deterministicFloat(seed, stageSalt, missionNum || 1, 59) * list.length);
  return stripCapriceForState(list[capIdx] || list[0]);
}

export function getSpareCapriceThreshold(hoursLimit = 8, mission = null) {
  const base = Math.max(2, Math.round((hoursLimit || 8) * 0.25));
  const blockerRelief = Math.max(0, Math.floor(Number(mission && mission.spareCapriceBlockerHours) || 0));
  return Math.max(1, base - blockerRelief);
}

export function estimateMinStageHoursForCaprice(mission, {
  dailyModId = null,
  startStack = null,
  effectiveSmartMax = null,
  hasGlossary = false,
  knownHasFanout = true,
  chips = [],
  persona = null,
  freeActionsCap = Infinity,
  hasDocsAgents = true,
  debtCount = 0,
} = {}) {
  if (!mission) return 4;
  const chipSet = new Set(Array.isArray(chips) ? chips : []);
  const hasC = (id) => chipSet.has(id);
  const freeBudget = Number.isFinite(freeActionsCap) ? freeActionsCap : 99;
  const ot6Locked = freeActionsCap === 0;
  let freeLeft = freeBudget;
  const useFree = () => {
    if (freeLeft > 0) {
      freeLeft -= 1;
      return true;
    }
    return false;
  };

  let h = 0;
  if (!hasDocsAgents && (mission.multiTicket || mission.backlogChaos || mission.epicScale)) h += 1;
  if (mission.jargonFog && !mission.jargonCleared) h += 1;
  if (mission.backlogChaos && !mission.triaged) h += 1;
  if (mission.bugActive && !mission.bugFixed) h += hasC('glass_cannon_tdd') ? 1 : 2;
  if (mission.externalUnknown && !mission.researched) h += (hasC('async_senior') && useFree()) ? 0 : 1;
  if (mission.stakeholderBlocked && !mission.questionnaireDone) h += 1;
  if (mission.epicScale && !mission.wayfound) {
    // Chart (1h) + clear (0h w/ quick_clear else 1h) + 3 branches (each ~1-2h, at least 5h total w/o quick_clear)
    const clearCost = (hasC('quick_clear') && useFree()) ? 0 : 1;
    h += 5 + clearCost;
  }
  if (mission.uiFog && !mission.prototyped) {
    const ho1 = (hasC('handoff_relay') && useFree()) ? 0 : 1;
    h += ho1 + 1 + 1; // handoff + prototype + handoff back
  } else if (mission.uiFog && !mission.prototypeReturned) {
    h += (hasC('handoff_relay') && useFree()) ? 0 : 1;
  }
  if (mission.handoffExternal && !mission.handoffExternalDone) {
    h += (hasC('handoff_relay') && useFree()) ? 0 : 1;
  }

  // Build + planning steps (account for realistic clean Smart Zone /clear and glossary plan minimums!)
  const hasFastGrill = Boolean((persona && persona.fastGrill) || hasC('blitz_grill'));
  const hasFreeBoundary = Boolean(
    (hasC('quick_clear') && !hasC('iron_lint') && freeLeft > 0)
    || (hasC('subagent_pool') && freeLeft > 0)
    || (hasC('async_senior') && freeLeft > 0),
  );
  const smartMax = effectiveSmartMax ?? ((mission && mission.smartZoneOverride) || ZONE_THRESHOLDS.SMART_MAX);
  const stack = Array.isArray(startStack) ? startStack : (mission.startStack || []);
  const startK = stack.reduce((sum, b) => sum + (b.tokensK || 0), 0);
  const handoffCap = hasC('handoff_relay') ? (ot6Locked ? 24 : 30) : 42;
  const postResetK = mission.uiFog
    ? handoffCap
    : (mission.epicScale ? 24 : startK);
  const debtTax = (mission.offRepo ? 0 : (debtCount + (mission.mudDebt ? 1 : 0)) > 0 ? (hasC('deep_modules') ? 3 : 6) : 0);
  const mattGlossaryDisc = (persona && persona.overtimeGlossaryDiscountK && (mission.overtimeDay || 0) > 0)
    ? Number(persona.overtimeGlossaryDiscountK)
    : 0;

  let planAndBuildH = 0;
  if (mission.multiTicket) {
    if (!mission.specDone) planAndBuildH += (hasC('blitz_grill') && useFree()) ? 0 : 1;
    if (!mission.ticketsDone) planAndBuildH += 1;
  }
  if (mission.humanWall && !mission.wizardDone) {
    planAndBuildH += (hasC('auto_wizard') && useFree()) ? 0 : 1;
  }
  if (!mission.bugOnly && !mission.offRepo) {
    if (mission.multiTicket) {
      if (dailyModId === 'single_implement' || !knownHasFanout) {
        const tickets = Math.max(2, mission.ticketsTotal || 2);
        planAndBuildH += tickets + Math.max(0, tickets - 1);
      } else {
        planAndBuildH += (hasC('monorepo_steroids') && useFree()) ? 0 : 1;
      }
    } else {
      planAndBuildH += 1;
    }
  }

  let grillAndBoundaryH = 0;
  if (!mission.bugOnly && !mission.grilled) {
    // Estimate post-reset mandatory token accumulation using exact SKILLS base token costs
    const calcPostTokens = (withGlossary, useGrillMe) => {
      const m = withGlossary ? 0.75 : 1;
      let k = postResetK;
      if (mission.jargonFog && !mission.jargonCleared && !mission.uiFog && !mission.epicScale) k += 6;
      if (mission.backlogChaos && !mission.triaged && !mission.uiFog && !mission.epicScale) k += Math.round(16 * m) + debtTax;
      if (mission.externalUnknown && !mission.researched && !mission.uiFog && !mission.epicScale) k += Math.max(4, Math.round(8 * m) + debtTax);
      if (mission.stakeholderBlocked && !mission.questionnaireDone && !mission.uiFog && !mission.epicScale) k += Math.max(4, Math.round(14 * m) + debtTax);
      const grillBase = useGrillMe ? 14 : 22;
      const grillFlat = (hasC('prompt_cache') ? -8 : 0)
        + (!useGrillMe && hasC('blitz_grill') && ot6Locked ? -6 : 0)
        + (useGrillMe && hasC('blitz_grill') ? -4 : 0)
        + (!useGrillMe && hasC('handoff_relay') && ot6Locked ? -6 : 0);
      k += Math.max(4, Math.round(grillBase * m) + debtTax + grillFlat);
      if (mission.multiTicket) {
        if (!mission.specDone) {
          const specFlat = (hasC('blitz_grill') && !ot6Locked ? 10 : 0)
            + (hasC('handoff_relay') && ot6Locked ? -6 : 0);
          k += Math.max(4, Math.round(24 * m) + debtTax + specFlat);
        }
        if (!mission.ticketsDone) {
          const tickFlat = (hasC('spec_fanout') ? -6 : 0) + (hasC('monorepo_steroids') && !ot6Locked ? -6 : 0);
          k += Math.max(4, Math.round(22 * m) + debtTax + tickFlat);
        }
      }
      if (mission.humanWall && !mission.wizardDone) {
        k += (hasC('auto_wizard') && ot6Locked) ? 0 : Math.max(4, Math.round(14 * m) + debtTax);
      }
      if (!mission.offRepo) {
        const glossDisc = withGlossary ? -mattGlossaryDisc : 0;
        if (mission.multiTicket) {
          const fanFlat = (hasC('spec_fanout') ? -8 : 0)
            + (hasC('monorepo_steroids') ? (ot6Locked ? -8 : 8) : 0)
            + glossDisc;
          k += Math.max(4, Math.round(28 * m) + debtTax + fanFlat);
        } else {
          const impFlat = (hasC('tdd_seams') ? -6 : 0)
            + (hasC('glass_cannon_tdd') ? -8 : 0)
            + (hasC('monorepo_steroids') && ot6Locked ? -8 : 0)
            + glossDisc;
          k += Math.max(4, Math.round(20 * m) + debtTax + impFlat);
        }
      }
      return k;
    };

    const boundaryThreshold = hasC('yolo_deploy') ? ZONE_THRESHOLDS.RISK_MAX : smartMax;
    const grillDocsH = hasFastGrill ? 1 : 2;
    const docsTokens = calcPostTokens(true, false);
    const docsBoundaryH = docsTokens > boundaryThreshold ? (hasFreeBoundary ? 0 : 1) : 0;
    const pathDocsH = grillDocsH + docsBoundaryH;

    if (mission.offRepo) {
      const offTokens = calcPostTokens(hasGlossary, true);
      grillAndBoundaryH = 1 + (offTokens > ZONE_THRESHOLDS.RISK_MAX ? (hasFreeBoundary ? 0 : 1) : 0);
    } else if (!hasGlossary && mission.multiTicket) {
      // Realistic clean multi-ticket play without GLOSSARY.md uses /grill-with-docs rather than oral /grill-me
      grillAndBoundaryH = pathDocsH;
    } else {
      const meTokens = calcPostTokens(hasGlossary, true);
      const meBoundaryH = meTokens > boundaryThreshold ? (hasFreeBoundary ? 0 : 1) : 0;
      const pathMeH = 1 + meBoundaryH;
      grillAndBoundaryH = Math.min(pathDocsH, pathMeH);
    }
  } else if (mission.bugOnly) {
    const m = hasGlossary ? 0.75 : 1;
    const glossDisc = hasGlossary ? -mattGlossaryDisc : 0;
    const diagK = Math.max(4, Math.round(24 * m) + debtTax + (hasC('glass_cannon_tdd') ? -8 : 0) + glossDisc);
    if (startK + diagK > ZONE_THRESHOLDS.RISK_MAX && !hasFreeBoundary) {
      grillAndBoundaryH += 1;
    }
  }

  let total = h + planAndBuildH + grillAndBoundaryH;
  if (mission.overtimeGuaranteedEvent) {
    total += 1;
  }
  return total;
}

export function getCapriceExcludeIds(mission, {
  dailyModId = null,
  startStack = null,
  effectiveSmartMax = null,
  hoursLimit = null,
  hasGlossary = false,
  knownHasFanout = true,
  chips = [],
  persona = null,
  freeActionsCap = Infinity,
  hasDocsAgents = true,
  debtCount = 0,
} = {}) {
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
  const spareThreshold = getSpareCapriceThreshold(hLimit, mission);
  const minRequiredHours = estimateMinStageHoursForCaprice(mission, {
    dailyModId,
    startStack: stack,
    effectiveSmartMax: smartMax,
    hasGlossary,
    knownHasFanout,
    chips,
    persona,
    freeActionsCap,
    hasDocsAgents,
    debtCount,
  });
  if (hLimit <= 6 || (hLimit - minRequiredHours) < spareThreshold) {
    excludeIds.push('spare_4h');
  }
  if (hasGlossary || !mission || mission.offRepo || mission.bugOnly || !mission.needsGrill) {
    excludeIds.push('glossary_first');
  }
  if (!mission || mission.offRepo || (mission.bugOnly && startK > smartMax && !hasHeavyNoise)) {
    excludeIds.push('no_risk_build');
  }
  if (
    !mission
    || mission.epicScale
    || dailyModId === 'single_implement'
    || (mission.multiTicket && !knownHasFanout)
    || (hLimit <= 6 && mission.multiTicket)
  ) {
    excludeIds.push('single_clear_cap');
  }
  return excludeIds;
}

export function localizeCaprice(cap, loc = DEFAULT_LOCALE, { grantsRetroBonus = true, hoursLimit = 8, mission = null } = {}) {
  if (!cap) return null;
  const resolvedLoc = ensureLocale(loc);
  const spareThreshold = getSpareCapriceThreshold(hoursLimit, mission);
  const params = cap.id === 'spare_4h' ? { h: spareThreshold } : undefined;
  const titleKey = cap.id ? `caprice_${cap.id}_title` : null;
  const titleEntry = titleKey ? getLocaleEntry(resolvedLoc, titleKey) : undefined;
  const descKey = cap.id
    ? (grantsRetroBonus ? `caprice_${cap.id}_desc` : `caprice_${cap.id}_desc_score_only`)
    : null;
  const descEntry = descKey ? getLocaleEntry(resolvedLoc, descKey) : undefined;
  const fallbackDescKey = (!descEntry && cap.id) ? `caprice_${cap.id}_desc` : null;
  const fallbackDescEntry = fallbackDescKey ? getLocaleEntry(resolvedLoc, fallbackDescKey) : undefined;
  return {
    ...cap,
    grantsRetroBonus: Boolean(grantsRetroBonus),
    spareThreshold: cap.id === 'spare_4h' ? spareThreshold : undefined,
    title: typeof titleEntry === 'string' ? i18nT(resolvedLoc, titleKey, params) : (cap.title || ''),
    desc: typeof descEntry === 'string'
      ? i18nT(resolvedLoc, descKey, params)
      : (typeof fallbackDescEntry === 'string' ? i18nT(resolvedLoc, fallbackDescKey, params) : (cap.desc || '')),
  };
}

export function localizeDenisHack(hack, loc = DEFAULT_LOCALE) {
  if (!hack) return null;
  const resolvedLoc = ensureLocale(loc);
  const id = hack.id;
  const entry = (field, fallback) => {
    const val = getLocaleEntry(resolvedLoc, `denisHack_${id}_${field}`);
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

export function getAvailableDenisHack(S, { getEffectiveSmartMax } = {}) {
  if (!getModePolicy(S).hasDenisShortcuts) return null;
  const m = S && S.mission;
  if (!m || m.tutorial || m.retroWindow || m.pendingReviewChoice || m.pendingGlossaryChoice || m.pendingWayfinderChoice || m.denisHackUsedThisStage) return null;
  if (S.boss && S.boss.active) return null;
  if (S.run && S.run.active && S.run.phase !== 'stage') return null;
  if (S.run && S.run.active && S.persona && S.persona.noDenisHacks) return null;
  const inRun = Boolean(S.run && S.run.active);
  const inDaily = Boolean(S.daily && S.daily.active);
  if (!inRun && !inDaily && (m.act < 2 || S.stage < 3)) return null;
  const smartMax = typeof getEffectiveSmartMax === 'function'
    ? getEffectiveSmartMax(S)
    : Math.max(45, ((m.smartZoneOverride || ZONE_THRESHOLDS.SMART_MAX) - (hasRunChip(S, 'async_senior') ? 15 : 0)));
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
  if (
    (m.backlogChaos && !m.triaged)
    || (m.mudDebt && !m.archRefactored && !m.archPlanned)
    || (m.uiFog && !m.prototypeReturned)
  ) {
    return DENIS_HACKS.find((h) => h.id === 'hack_skip_tests');
  }
  const hasHeavyNoise = (S.stack || []).some((b) => b.noise && !b.jargon && b.tokensK >= 18);
  if (S.contextK >= smartMax - 15 && hasHeavyNoise) {
    return DENIS_HACKS.find((h) => h.id === 'hack_ts_ignore');
  }
  if (
    m.multiTicket
    && m.ticketsDone
    && (!m.humanWall || m.wizardDone)
    && (m.ticketsRemaining || 0) >= 1
    && (S.hoursLeft <= 3 || S.contextK >= smartMax - 10)
  ) {
    return DENIS_HACKS.find((h) => h.id === 'hack_force_push');
  }
  return null;
}

export function stripMidEventForState(evKey, ev) {
  if (!ev) return null;
  return {
    id: ev.id,
    eventId: ev.id,
    key: evKey,
    ...(ev.vector ? { vector: ev.vector } : {}),
    speaker: ev.speaker,
    emotion: ev.emotion,
    titleKey: `midEvent_${evKey}_title`,
    textKey: `midEvent_${evKey}_text`,
    barkKey: `midEvent_${evKey}_bark`,
  };
}

export function stripRunNodeForState(node) {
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

const RUN_HAZARD_KEY_MAP = {
  epicScale: 'runHazard_epicScale',
  bugActive: 'runHazard_bugActive',
  mudDebt: 'runHazard_mudDebt',
  uiFog: 'runHazard_uiFog',
  humanWall: 'runHazard_humanWall',
  jargonFog: 'runHazard_jargonFog',
  externalUnknown: 'runHazard_externalUnknown',
  backlogChaos: 'runHazard_backlogChaos',
  stakeholderBlocked: 'runHazard_stakeholderBlocked',
};

export function extractMissionHazardIds(mission) {
  if (!mission) return [];
  const out = [];
  if (mission.epicScale) out.push('epicScale');
  if (mission.bugActive) out.push('bugActive');
  if (mission.mudDebt) out.push('mudDebt');
  if (mission.uiFog) out.push('uiFog');
  if (mission.humanWall) out.push('humanWall');
  if (mission.jargonFog) out.push('jargonFog');
  if (mission.externalUnknown) out.push('externalUnknown');
  if (mission.backlogChaos) out.push('backlogChaos');
  if (mission.stakeholderBlocked) out.push('stakeholderBlocked');
  return out;
}

export function projectNodeEntryHoursBudget(S, previewMission, { includeEntryEvent = true } = {}) {
  const personaHours = (S && S.persona && S.run && S.run.active) ? (S.persona.hoursDelta || 0) : 0;
  const gremlinHours = (S && hasRunChip(S, 'hotfix_gremlin')) ? 1 : 0;
  const forcePushBombHours = (S && S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_force_push')) ? -1 : 0;
  const baseMinH = previewMission.overtimeMinHours || 5;
  const minH = (previewMission.runNodeType === 'friday_boss' && forcePushBombHours === 0)
    ? Math.max(baseMinH, 16)
    : baseMinH;
  const baseBudgetWithoutCarry = previewMission.hoursBudget - (previewMission.bonusHoursCarry || 0);
  const ot6Floored = Boolean(
    previewMission.overtimeDay >= 6
    && (previewMission.overtimeFloored || baseBudgetWithoutCarry <= baseMinH),
  );
  // Transparent persona rules only: Matt's ot6FloorProtected protects him from -1h on OT6+ floor-budget nodes; no hidden Denis overrides.
  const effectivePersonaHours = (ot6Floored && personaHours < 0 && S && S.persona && S.persona.ot6FloorProtected)
    ? 0
    : personaHours;
  const effectiveGremlinHours = (ot6Floored && gremlinHours > 0) ? 0 : gremlinHours;
  let hoursBudget = Math.max(minH, previewMission.hoursBudget + effectivePersonaHours + effectiveGremlinHours + forcePushBombHours);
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

export function localizeRunNode(node, loc = DEFAULT_LOCALE, S = null, {
  isCurrentChoice = false,
  resolveMsgFn = defaultResolveDescriptor,
  collectedChipCount = null,
  totalRetroCount = 19,
  eligibleRetroCount = null,
} = {}) {
  if (!node) return null;
  const resolvedLoc = ensureLocale(loc);
  const typeId = node.type || 'product_feature';
  const def = RUN_NODE_TYPES[typeId] || RUN_NODE_TYPES.product_feature;
  const dayDesc = getRunDayDescriptor(node.day, node.overtimeDay || 0, { isBoss: typeId === 'friday_boss' });
  const dayLabel = resolveMsgFn(resolvedLoc, dayDesc, node.dayLabel || '');
  const grantsChip = Boolean(def.grantsChip || def.rareRetro);
  const isFinalDayBoss = Boolean(node.day === 5 || typeId === 'friday_boss');
  const allChipsNow = Boolean(
    node.allChipsOwned
    || (collectedChipCount !== null && collectedChipCount >= totalRetroCount),
  );
  const debtLockedNow = Boolean(
    !allChipsNow && (
      node.debtLockedPool
      || (eligibleRetroCount !== null && eligibleRetroCount === 0)
    ),
  );
  const useAllChips = Boolean(allChipsNow && grantsChip && !isFinalDayBoss);
  const useDebtLocked = Boolean(!useAllChips && debtLockedNow && grantsChip && !isFinalDayBoss);
  const hasRetro = Boolean(grantsChip && !isFinalDayBoss && !allChipsNow && !debtLockedNow);
  const rewardLabel = useAllChips
    ? i18nT(resolvedLoc, 'runNode_allChipsReward')
    : (useDebtLocked
      ? i18nT(resolvedLoc, 'runNode_reward_debt_locked')
      : (typeId === 'prod_bug' && ((isCurrentChoice && S && S.run && S.run.active) ? (S.run.overtimeDay || 0) : (node.overtimeDay || 0)) > 0
        ? i18nT(resolvedLoc, 'runNode_prod_bug_rewardLabel_ot')
        : i18nT(resolvedLoc, `runNode_${typeId}_rewardLabel`)));
  const scTitleEntry = node.scenarioId ? getLocaleEntry(resolvedLoc, `sc_${node.scenarioId}_title`) : undefined;
  const domainEntry = node.domain ? getLocaleEntry(resolvedLoc, `domain_${node.domain}`) : undefined;
  const otDay = (isCurrentChoice && S && S.run && S.run.active) ? (S.run.overtimeDay || 0) : (node.overtimeDay || 0);
  const carryBonus = (isCurrentChoice && S && S.run && S.run.active)
    ? Math.max(0, (S.run.bonusHoursCarry || 0) + (S.nextStageBonusHours || 0))
    : 0;
  const personaHours = (S && S.persona && S.run && S.run.active) ? (S.persona.hoursDelta || 0) : 0;
  const gremlinHours = (S && hasRunChip(S, 'hotfix_gremlin')) ? 1 : 0;
  let hoursBudget;
  let hazardIds;
  let startContextK = 0;
  if (S && S.run && S.run.active) {
    const previewMission = buildRunNodeMission(node, S.seed, TIER_CONFIG[S.tier] || TIER_CONFIG[2], {
      bonusHoursCarry: carryBonus,
      overtimeDay: otDay,
      personaHoursDelta: personaHours,
    });
    hoursBudget = projectNodeEntryHoursBudget(S, previewMission, { includeEntryEvent: isCurrentChoice });
    hazardIds = extractMissionHazardIds(previewMission);
    startContextK = (previewMission.startStack || []).reduce((sum, b) => sum + (b.tokensK || 0), 0);
  } else {
    const escalation = getOvertimeEscalation(otDay);
    const minH = escalation.minHours || 5;
    const baseMissionHours = Math.max(minH, def.slotTemplate.hoursBudget - escalation.penalty);
    const ot6Floored = Boolean(otDay >= 6 && baseMissionHours <= minH);
    const effectivePersonaHours = (ot6Floored && personaHours < 0 && S && S.persona && S.persona.ot6FloorProtected)
      ? 0
      : personaHours;
    const effectiveGremlinHours = (ot6Floored && gremlinHours > 0) ? 0 : gremlinHours;
    hoursBudget = Math.max(minH, baseMissionHours + carryBonus + effectivePersonaHours + effectiveGremlinHours);
    hazardIds = extractMissionHazardIds(def.slotTemplate.flags);
  }
  const hazards = hazardIds.slice(0, 3).map((hid) => ({
    id: hid,
    label: i18nT(resolvedLoc, RUN_HAZARD_KEY_MAP[hid] || 'runHazard_mudDebt'),
  }));
  return {
    ...cloneData(node),
    dayLabel,
    title: i18nT(resolvedLoc, `runNode_${typeId}_title`),
    subtitle: i18nT(resolvedLoc, `runNode_${typeId}_subtitle`),
    riskLabel: i18nT(resolvedLoc, `runNode_${typeId}_riskLabel`),
    rewardLabel,
    hoursBudget,
    hasRetro,
    hazardIds,
    hazards,
    startContextK,
    scenarioTitle: typeof scTitleEntry === 'string' ? scTitleEntry : (node.scenarioTitle || i18nT(resolvedLoc, `runNode_${typeId}_title`)),
    domainLabel: typeof domainEntry === 'string' ? domainEntry : (node.domainLabel || node.domain || ''),
  };
}

export function localizeRunMapDay(dayEntry, loc = DEFAULT_LOCALE, S = null, opts = {}) {
  if (!dayEntry) return null;
  const resolvedLoc = ensureLocale(loc);
  const resolveMsgFn = opts.resolveMsgFn || defaultResolveDescriptor;
  const isOvertimeDay = dayEntry.day > 5 || Boolean(dayEntry.overtimeDay > 0);
  const isCurrentChoiceDay = Boolean(S && S.run && S.run.active && S.run.phase === 'map' && dayEntry.day === S.run.day);
  const label = isOvertimeDay
    ? i18nT(resolvedLoc, 'runMapDay_overtime', { day: dayEntry.day })
    : resolveMsgFn(resolvedLoc, getRunDayDescriptor(dayEntry.day, 0, { isBoss: dayEntry.day === 5 || Boolean(dayEntry.isBoss) }), dayEntry.label || '');
  return {
    ...cloneData(dayEntry),
    label,
    choices: Array.isArray(dayEntry.choices)
      ? dayEntry.choices.map((n) => localizeRunNode(n, resolvedLoc, S, { ...opts, isCurrentChoice: isCurrentChoiceDay }))
      : dayEntry.choices,
  };
}

export function localizeCompletedNode(entry, loc = DEFAULT_LOCALE) {
  if (!entry) return null;
  const resolvedLoc = ensureLocale(loc);
  const scTitleEntry = entry.scenarioId ? getLocaleEntry(resolvedLoc, `sc_${entry.scenarioId}_title`) : undefined;
  const typeTitle = entry.type ? i18nT(resolvedLoc, `runNode_${entry.type}_title`) : '';
  return {
    ...cloneData(entry),
    title: typeof scTitleEntry === 'string' ? scTitleEntry : (entry.title || typeTitle),
  };
}

export function localizeOvertimeModifiers(otDay, loc = DEFAULT_LOCALE, opts = {}) {
  const resolvedLoc = ensureLocale(loc);
  return getOvertimeModifiers(otDay, opts).map((mod) => ({
    key: mod.key,
    params: mod.params || null,
    isMilestone: Boolean(mod.isMilestone),
    twistId: mod.twistId || null,
    text: i18nT(resolvedLoc, mod.key, mod.params),
  }));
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

export function isFreeRunVictoryLocked(stateOrView) {
  const run = stateOrView && stateOrView.run;
  if (!run || !run.active) return false;
  return Boolean(run.bossDefeated || (Array.isArray(run.completedNodes) && run.completedNodes.length >= 5));
}

export function makeRunMapMission(day, overtimeDay = 0) {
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

const OT_EVENT_ROTATION = ['jargon_burst', 'oauth_wall', 'debt_spike', 'ci_flake', 'context_drift', 'scope_creep'];

function recordOvertimeEventHistory(S, evId) {
  if (!S || !S.run || !evId) return;
  S.run.lastOvertimeEvent = evId;
  if (!Array.isArray(S.run.recentOvertimeEvents)) S.run.recentOvertimeEvents = [];
  S.run.recentOvertimeEvents.push(evId);
  if (S.run.recentOvertimeEvents.length > 3) {
    S.run.recentOvertimeEvents = S.run.recentOvertimeEvents.slice(-3);
  }
}

function pickRotatedOvertimeEvent(S, eligibleIds, randVal) {
  if (!Array.isArray(eligibleIds) || eligibleIds.length === 0) return null;
  const recent = (S && S.run && Array.isArray(S.run.recentOvertimeEvents)) ? S.run.recentOvertimeEvents : [];
  const lastEv = (S && S.run && S.run.lastOvertimeEvent) || '';
  let pool = eligibleIds.filter((id) => !recent.includes(id));
  if (pool.length === 0) pool = eligibleIds.filter((id) => id !== lastEv);
  if (pool.length === 0) pool = eligibleIds;
  const r = Number.isFinite(randVal) ? Math.min(0.999999, Math.max(0, randVal)) : 0;
  return pool[Math.floor(r * pool.length)] || pool[0];
}

export function applyOvertimeEntryEvent(S, nextMission, { hasChip, consumeSynergyUse }) {
  nextMission.midEventsFired = Array.isArray(nextMission.midEventsFired) ? nextMission.midEventsFired : [];
  if (!getModePolicy(S).hasStageIncidents || !nextMission.overtimeGuaranteedEvent || nextMission.midEventsFired.length !== 0) {
    return;
  }
  const roll = deterministicFloat(S.seed, (nextMission.runDay || S.stage + 1) * 43, (nextMission.overtimeDay || 1) * 19, 89);

  const fireEntryJargon = () => {
    nextMission.midEventsFired.push('jargon_burst');
    recordOvertimeEventHistory(S, 'jargon_burst');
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
  const fireEntryOauth = () => {
    nextMission.midEventsFired.push('oauth_wall');
    recordOvertimeEventHistory(S, 'oauth_wall');
    nextMission.humanWall = true;
    nextMission.wizardDone = false;
    if (S.hoursLeft <= 2) {
      S.hoursLeft += 1;
      S.hoursLimit = Math.max(S.hoursLimit, S.hoursLeft);
    }
    nextMission.activeMidEvent = stripMidEventForState('oauth_wall', MID_STAGE_EVENTS.oauth_wall);
  };
  const fireEntryDebtSpike = () => {
    nextMission.midEventsFired.push('debt_spike');
    recordOvertimeEventHistory(S, 'debt_spike');
    nextMission.mudDebt = true;
    nextMission.archRefactored = false;
    nextMission.archCleaned = false;
    nextMission.activeMidEvent = stripMidEventForState('debt_spike', MID_STAGE_EVENTS.debt_spike);
  };
  const fireEntryCiFlake = () => {
    nextMission.midEventsFired.push('ci_flake');
    recordOvertimeEventHistory(S, 'ci_flake');
    nextMission.ciFlakeActive = true;
    const ciK = (nextMission.overtimeDay || 0) >= 3 ? 16 : 10;
    S.stack.push({
      id: `ot-ciflake-${S.stage + 1}`,
      kind: 'logs',
      msgKey: 'stack_event_ci_flake',
      tokensK: ciK,
      noise: true,
      jargon: false,
      ephemeral: true,
      compacted: false,
      clarified: false,
    });
    nextMission.activeMidEvent = stripMidEventForState('ci_flake', MID_STAGE_EVENTS.ci_flake);
  };
  const fireEntryDrift = () => {
    nextMission.midEventsFired.push('context_drift');
    recordOvertimeEventHistory(S, 'context_drift');
    nextMission.contextDriftPenaltyK = (nextMission.overtimeDay || 0) >= 3 ? 20 : 10;
    nextMission.activeMidEvent = stripMidEventForState('context_drift', MID_STAGE_EVENTS.context_drift);
  };

  const lastOtEvent = (S.run && S.run.lastOvertimeEvent) || '';

  // Bug-only & Debt-Audit OT nodes are short (2-3 turns) so fire their guaranteed rotated incident right on entry!
  if (nextMission.bugOnly) {
    if (lastOtEvent !== 'jargon_burst') {
      fireEntryJargon();
      return;
    }
    const eligible = ['ci_flake', 'context_drift'];
    if (!nextMission.humanWall) eligible.push('oauth_wall');
    const chosen = pickRotatedOvertimeEvent(S, eligible, roll);
    if (chosen === 'oauth_wall') fireEntryOauth();
    else if (chosen === 'ci_flake') fireEntryCiFlake();
    else fireEntryDrift();
    return;
  }

  if (nextMission.runNodeType === 'debt_audit') {
    const eligible = ['ci_flake', 'context_drift', 'jargon_burst'];
    if (!nextMission.humanWall) eligible.push('oauth_wall');
    const chosen = pickRotatedOvertimeEvent(S, eligible, roll);
    if (chosen === 'oauth_wall') fireEntryOauth();
    else if (chosen === 'ci_flake') fireEntryCiFlake();
    else if (chosen === 'context_drift') fireEntryDrift();
    else fireEntryJargon();
    return;
  }

  // Standard OT nodes: preserve oauth_wall -> debt_spike and debt_spike -> jargon_burst transitions, and rotate across all 6 event types!
  if (lastOtEvent === 'oauth_wall' && !nextMission.mudDebt && !nextMission.offRepo) {
    fireEntryDebtSpike();
    return;
  }
  if (lastOtEvent === 'debt_spike') {
    return;
  }
  if (lastOtEvent === 'jargon_burst' && (!Array.isArray(S.run?.recentOvertimeEvents) || S.run.recentOvertimeEvents.length === 0)) {
    return;
  }
  const eligible = OT_EVENT_ROTATION.filter((ev) => {
    if (ev === 'debt_spike') return !nextMission.mudDebt && !nextMission.offRepo;
    if (ev === 'oauth_wall') return !nextMission.humanWall && !nextMission.offRepo;
    if (ev === 'jargon_burst') return !nextMission.jargonFog || nextMission.jargonCleared;
    if (ev === 'ci_flake') return !nextMission.ciFlakeActive && !nextMission.offRepo;
    if (ev === 'context_drift') return !(nextMission.contextDriftPenaltyK > 0) && !nextMission.offRepo;
    if (ev === 'scope_creep') return !nextMission.offRepo;
    return false;
  });
  const chosen = pickRotatedOvertimeEvent(S, eligible, roll);
  if (chosen === 'debt_spike') fireEntryDebtSpike();
  else if (chosen === 'ci_flake') fireEntryCiFlake();
  else if (chosen === 'context_drift') fireEntryDrift();
}

export function maybeTriggerMidStageEvent(S, lastActionId, {
  knownSkills,
  getEffectiveSmartMax,
  hasChip,
  consumeSynergyUse,
  recordGuardrailIntercept,
  guardrailInterceptMsg,
  pushStackBlock,
  syncMirrors,
  nextRand = null,
}) {
  const noRng = Boolean(S && S._forecastNoRng);
  if (!getModePolicy(S).hasStageIncidents) return;
  const m = S.mission;
  if (!m || m.tutorial || m.retroWindow || m.pendingReviewChoice || m.pendingGlossaryChoice || m.pendingWayfinderChoice) return;
  if (!Array.isArray(m.midEventsFired)) m.midEventsFired = [];
  if (!S.ok) return;
  if (['clear', 'compact', 'handoff', 'subagent', 'wait', 'wait-what', 'wizard', 'setup'].includes(lastActionId)) return;
  if (noRng && !m.finalStagePrettyJargon) return;

  const known = knownSkills(m.num || 1, S);
  const inRun = Boolean(S.run && S.run.active);
  const dailyMod = S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;
  const smartMax = getEffectiveSmartMax(S);
  const curseMult = (S.persona && inRun) ? (S.persona.curseMult || 1) : 1;
  const hasPrettyBomb = Boolean(S.shelf && Array.isArray(S.shelf.denisBombs) && S.shelf.denisBombs.includes('hack_make_pretty'));
  const finalPrettyJargon = Boolean(m.finalStagePrettyJargon);
  const maxEvents = m.overtimeMaxEvents || 1;
  const pendingPrettyJargon = Boolean((hasPrettyBomb || finalPrettyJargon) && !m.midEventsFired.includes('jargon_burst'));
  if (m.midEventsFired.length >= maxEvents && !pendingPrettyJargon) return;
  const roll = deterministicFloat(S.seed, S.stage * 17 + (m.runDay || m.num), S.turn, S.contextK);

  const jargonReady = !m.jargonFog || m.jargonCleared;
  const overtimeNeedsEvent = Boolean(m.overtimeGuaranteedEvent && m.midEventsFired.length < maxEvents);
  const hadPriorJargon = Boolean(m.hadJargon || (m.jargonFog && m.jargonCleared));
  const overtimeTightNoExtraJargon = Boolean(hadPriorJargon && m.humanWall && m.uiFog && m.multiTicket && S.hoursLeft <= 5);

  const emitMidEventTelemetry = (evKey, activeEv) => {
    if (!activeEv) return;
    const eventEntry = {
      kind: 'midStageEvent',
      eventId: activeEv.id,
      key: evKey,
      speaker: activeEv.speaker,
      emotion: activeEv.emotion,
    };
    if (Array.isArray(S.events) && S.events.length > 0) {
      S.events[S.events.length - 1].midEventId = activeEv.id;
      S.events[S.events.length - 1].eventId = activeEv.id;
      S.events.push(eventEntry);
    } else {
      S.events = [eventEntry];
    }
  };

  const adjustSpareCapriceForBlocker = (hoursAdded = 1) => {
    if (hoursAdded > 0 && m.caprice && m.caprice.id === 'spare_4h') {
      m.spareCapriceBlockerHours = (m.spareCapriceBlockerHours || 0) + hoursAdded;
    }
  };

  const triggerJargon = () => {
    m.finalStagePrettyJargon = false;
    m.midEventsFired.push('jargon_burst');
    if (S.run && m.overtimeGuaranteedEvent) recordOvertimeEventHistory(S, 'jargon_burst');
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
    adjustSpareCapriceForBlocker(1);
    m.activeMidEvent = stripMidEventForState('jargon_burst', MID_STAGE_EVENTS.jargon_burst);
    emitMidEventTelemetry('jargon_burst', m.activeMidEvent);
    S.lastBark = m.activeMidEvent.barkKey
      ? barkDesc(m.activeMidEvent.speaker, m.activeMidEvent.emotion, m.activeMidEvent.barkKey)
      : { speaker: m.activeMidEvent.speaker, emotion: m.activeMidEvent.emotion, text: m.activeMidEvent.bark };
    syncMirrors(S);
  };

  const triggerOauth = () => {
    m.midEventsFired.push('oauth_wall');
    if (S.run && m.overtimeGuaranteedEvent) recordOvertimeEventHistory(S, 'oauth_wall');
    m.humanWall = true;
    m.wizardDone = false;
    const autoCompensated = S.hoursLeft <= 2;
    if (autoCompensated) S.hoursLeft += 1;
    const freeWizard = Boolean(
      hasChip(S, 'auto_wizard')
      && (!Number.isFinite(m.freeActionsCap) || (m.freeActionsUsed || 0) < m.freeActionsCap),
    );
    if (!autoCompensated && !freeWizard) {
      adjustSpareCapriceForBlocker(1);
    }
    m.activeMidEvent = stripMidEventForState('oauth_wall', MID_STAGE_EVENTS.oauth_wall);
    emitMidEventTelemetry('oauth_wall', m.activeMidEvent);
    S.lastBark = m.activeMidEvent.barkKey
      ? barkDesc(m.activeMidEvent.speaker, m.activeMidEvent.emotion, m.activeMidEvent.barkKey)
      : { speaker: m.activeMidEvent.speaker, emotion: m.activeMidEvent.emotion, text: m.activeMidEvent.bark };
    syncMirrors(S);
  };

  const triggerCiFlake = () => {
    m.midEventsFired.push('ci_flake');
    if (S.run && m.overtimeGuaranteedEvent) recordOvertimeEventHistory(S, 'ci_flake');
    m.ciFlakeActive = true;
    const room = Math.max(0, 138 - S.contextK);
    const targetK = (m.overtimeDay || 0) >= 3 ? 16 : 10;
    const addK = Math.min(targetK, room);
    if (addK >= 6) {
      pushStackBlock(S, {
        kind: 'logs',
        msgKey: 'stack_event_ci_flake',
        tokensK: addK,
        noise: true,
        jargon: false,
      });
    }
    m.activeMidEvent = stripMidEventForState('ci_flake', MID_STAGE_EVENTS.ci_flake);
    emitMidEventTelemetry('ci_flake', m.activeMidEvent);
    S.lastBark = barkDesc(m.activeMidEvent.speaker, m.activeMidEvent.emotion, m.activeMidEvent.barkKey);
    syncMirrors(S);
  };

  const triggerDrift = () => {
    m.midEventsFired.push('context_drift');
    if (S.run && m.overtimeGuaranteedEvent) recordOvertimeEventHistory(S, 'context_drift');
    m.contextDriftPenaltyK = (m.overtimeDay || 0) >= 3 ? 20 : 10;
    m.activeMidEvent = stripMidEventForState('context_drift', MID_STAGE_EVENTS.context_drift);
    emitMidEventTelemetry('context_drift', m.activeMidEvent);
    S.lastBark = barkDesc(m.activeMidEvent.speaker, m.activeMidEvent.emotion, m.activeMidEvent.barkKey);
    syncMirrors(S);
  };

  const triggerScopeCreep = () => {
    m.midEventsFired.push('scope_creep');
    if (S.run && m.overtimeGuaranteedEvent) recordOvertimeEventHistory(S, 'scope_creep');
    const room = Math.max(0, 138 - S.contextK);
    const addK = Math.min((m.overtimeDay || 0) >= 3 ? 16 : ((m.overtimeDay || 0) >= 2 ? 12 : 10), room);
    if (addK >= 6) {
      pushStackBlock(S, {
        kind: 'logs',
        msgKey: 'stack_event_scope_creep',
        tokensK: addK,
        noise: true,
        jargon: false,
      });
    }
    const minHForTicket = (m.overtimeDay || 0) >= 3 ? 2 : ((m.overtimeDay || 0) >= 2 ? 3 : 4);
    if (m.multiTicket && m.ticketsDone && (m.ticketsRemaining || 0) >= 1 && S.hoursLeft >= minHForTicket) {
      m.ticketsRemaining += 1;
      m.ticketsTotal = (m.ticketsTotal || 2) + 1;
      if (S.shelf && S.shelf.tickets) S.shelf.ticketsTotal = m.ticketsTotal;
    }
    m.activeMidEvent = stripMidEventForState('scope_creep', MID_STAGE_EVENTS.scope_creep);
    emitMidEventTelemetry('scope_creep', m.activeMidEvent);
    S.lastBark = barkDesc(m.activeMidEvent.speaker, m.activeMidEvent.emotion, m.activeMidEvent.barkKey);
    syncMirrors(S);
  };

  // 1. Pretty bomb / finalStagePrettyJargon takes strict priority (also runs during _forecastNoRng for finalPrettyJargon)
  if (
    (finalPrettyJargon || (!noRng && hasPrettyBomb && roll < 0.95))
    && known.has('wait-what')
    && jargonReady
    && !m.midEventsFired.includes('jargon_burst')
  ) {
    triggerJargon();
    return;
  }

  // Non-bomb incidents strictly respect the per-stage maxEvents budget (and never run during _forecastNoRng).
  if (noRng || m.midEventsFired.length >= maxEvents) return;

  // 2. Overtime guaranteed diversified event rotation (SG-AUD-07: eliminates 85% skew toward jargon/OAuth; keeps offRepo jargon defense-in-depth)
  if (overtimeNeedsEvent) {
    if (
      S.run
      && S.run.lastOvertimeEvent === 'debt_spike'
      && m.midEventsFired.length === 0
      && known.has('wait-what')
      && jargonReady
      && !overtimeTightNoExtraJargon
      && !m.midEventsFired.includes('jargon_burst')
    ) {
      triggerJargon();
      return;
    }
    if (
      S.run
      && S.run.lastOvertimeEvent === 'jargon_burst'
      && (!Array.isArray(S.run.recentOvertimeEvents) || S.run.recentOvertimeEvents.length === 0)
      && m.midEventsFired.length === 0
      && known.has('wizard')
      && !m.humanWall
      && !m.bugOnly
      && !m.offRepo
      && !m.midEventsFired.includes('oauth_wall')
    ) {
      triggerOauth();
      return;
    }
    const eligibleOt = [];
    if (known.has('wait-what') && jargonReady && !overtimeTightNoExtraJargon && !m.midEventsFired.includes('jargon_burst')) {
      eligibleOt.push('jargon_burst');
    }
    if (!m.offRepo) {
      if (known.has('wizard') && !m.humanWall && !m.bugOnly && !m.midEventsFired.includes('oauth_wall') && (m.grilled || m.specDone || S.turn >= 1)) {
        eligibleOt.push('oauth_wall');
      }
      if (!m.ciFlakeActive && !m.midEventsFired.includes('ci_flake')) {
        eligibleOt.push('ci_flake');
      }
      if (!(m.contextDriftPenaltyK > 0) && !m.midEventsFired.includes('context_drift')) {
        eligibleOt.push('context_drift');
      }
      if (!m.bugOnly && !m.midEventsFired.includes('scope_creep')) {
        eligibleOt.push('scope_creep');
      }
    }
    if (eligibleOt.length > 0) {
      // On OT6+ 2nd incident slot, prefer time-costing incidents (jargon_burst / oauth_wall) if eligible so late OT stays lethal!
      if ((m.overtimeDay || 0) >= 6 && m.midEventsFired.length >= 1) {
        const heavy = eligibleOt.filter((id) => id === 'jargon_burst' || id === 'oauth_wall');
        if (heavy.length > 0) {
          const rollRand = typeof nextRand === 'function' ? nextRand : () => nextStateRand(S);
          const chosenHeavy = pickRotatedOvertimeEvent(S, heavy, rollRand());
          if (chosenHeavy === 'jargon_burst') { triggerJargon(); return; }
          if (chosenHeavy === 'oauth_wall') { triggerOauth(); return; }
        }
      }
      const rollRand = typeof nextRand === 'function' ? nextRand : () => nextStateRand(S);
      const chosenOt = pickRotatedOvertimeEvent(S, eligibleOt, rollRand());
      if (chosenOt === 'jargon_burst') { triggerJargon(); return; }
      if (chosenOt === 'oauth_wall') { triggerOauth(); return; }
      if (chosenOt === 'ci_flake') { triggerCiFlake(); return; }
      if (chosenOt === 'context_drift') { triggerDrift(); return; }
      if (chosenOt === 'scope_creep') { triggerScopeCreep(); return; }
    }
  }

  // 3. Standard non-Overtime mid-stage incidents (Run Days 1-5 & Daily Grill)
  const dailyStormTrigger = Boolean(
    dailyMod === 'jargon_storm'
    && ((S.contextK > smartMax && S.contextK <= ZONE_THRESHOLDS.RISK_MAX)
      || (S.shift === 'day' && S.contextK > 85 && S.contextK <= ZONE_THRESHOLDS.RISK_MAX))
  );
  const jargonChance = dailyMod === 'jargon_storm' ? 0.9 : Math.min(0.85, (inRun ? 0.40 : 0.30) * curseMult);
  if (
    ((S.contextK > smartMax && S.contextK <= ZONE_THRESHOLDS.RISK_MAX) || dailyStormTrigger)
    && known.has('wait-what')
    && jargonReady
    && !m.midEventsFired.includes('jargon_burst')
    && roll < jargonChance
  ) {
    triggerJargon();
    return;
  }

  const roll2 = deterministicFloat(S.seed, S.stage * 29 + (m.runDay || m.num), S.turn + 5, 41);
  const oauthChance = Math.min(0.7, (inRun ? 0.22 : 0.14) * curseMult);
  // SG-AUD-06: On single_implement multi-ticket Daily stages, skip mid-stage oauth_wall when hours margin is already tight for serial /implement + /clear.
  const tightSingleImplOauthBlocked = Boolean(
    dailyMod === 'single_implement'
    && m.multiTicket
    && S.hoursLeft <= 8,
  );
  if (
    known.has('wizard')
    && !m.humanWall
    && !m.bugOnly
    && !m.offRepo
    && !tightSingleImplOauthBlocked
    && (m.grilled || m.specDone)
    && !m.midEventsFired.includes('oauth_wall')
    && roll2 < oauthChance
  ) {
    triggerOauth();
    return;
  }

  // M4 Mid-stage events: scope_creep, ci_flake, context_drift
  if (m.offRepo || lastActionId === 'arch') return;
  const canEvalCiFlake = !m.ciFlakeActive && !m.midEventsFired.includes('ci_flake') && (m.grilled || m.bugOnly);
  const canEvalDrift = !(m.contextDriftPenaltyK > 0) && !m.midEventsFired.includes('context_drift') && S.contextK >= 35;
  const canEvalScope = !m.bugOnly && m.grilled && !m.midEventsFired.includes('scope_creep');
  if (!canEvalCiFlake && !canEvalDrift && !canEvalScope) return;
  const rollRand = typeof nextRand === 'function' ? nextRand : () => nextStateRand(S);
  const roll3 = rollRand();

  let rollCursor = 0;
  const ciFlakeChance = Math.min(0.45, (inRun ? 0.13 : 0.10) * curseMult);
  if (canEvalCiFlake && roll3 < rollCursor + ciFlakeChance) {
    triggerCiFlake();
    return;
  }
  if (canEvalCiFlake) rollCursor += ciFlakeChance;

  const driftChance = Math.min(0.42, (inRun ? 0.22 : 0.09) * curseMult);
  if (canEvalDrift && roll3 >= rollCursor && roll3 < rollCursor + driftChance) {
    triggerDrift();
    return;
  }
  if (canEvalDrift) rollCursor += driftChance;

  const scopeChance = Math.min(0.40, (inRun ? 0.20 : 0.09) * curseMult);
  if (canEvalScope && roll3 >= rollCursor && roll3 < rollCursor + scopeChance) {
    triggerScopeCreep();
  }
}

export function advanceRunStage(S, tookRetro, { onTheEdge = false } = {}, {
  computeRank,
  withOnTheEdgeStamp,
  getCollectedRetroChipSet,
  totalRetroCount,
  pickRetroChoices,
  resetStageShelf,
  enterMissionStage,
  syncMirrors,
}) {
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

  // SG-AUD-04: Lock closed-day rank/score/HP snapshot at every closed day boundary (and lock 5-day rank at Day 5).
  if (typeof computeRank === 'function') {
    const liveRank = computeRank(S, 'en', { ignoreClosedSnapshot: true });
    if (r.day === 5 && !r.fiveDayRank) {
      r.fiveDayRank = {
        rank: liveRank.rank,
        score: liveRank.score,
        repoHealth: S.repoHealth,
        cappedByHint: Boolean(liveRank.cappedByHint),
        breakdown: cloneData(liveRank.breakdown || {}),
        sChecks: cloneData(liveRank.sChecks || {}),
      };
    }
    const RANK_W = { S: 4, A: 3, B: 2, C: 1 };
    const fiveRank = r.fiveDayRank ? r.fiveDayRank.rank : null;
    const lockedRank = (fiveRank && (RANK_W[fiveRank] || 0) > (RANK_W[liveRank.rank] || 0))
      ? fiveRank
      : liveRank.rank;
    r.lastClosedSnapshot = {
      days: r.completedNodes.length,
      overtimeDays: countClearedOvertimeDays(r),
      rank: lockedRank,
      liveRank: liveRank.rank,
      fiveDayRank: fiveRank,
      score: liveRank.score,
      baseScore: S.score || 0,
      repoHealth: S.repoHealth,
      cappedByHint: Boolean(lockedRank !== 'S' && liveRank.cappedByHint),
      breakdown: cloneData(liveRank.breakdown || {}),
      sChecks: cloneData(liveRank.sChecks || {}),
    };
  }

  S.mission.retroWindow = false;
  S.mission.retroCleared = false;
  S.mission.preOt6Rebuild = false;

  const keepRehabFeedback = Boolean(
    S.lastNotice === 'retroSalvaged'
    && S.lastConsequence
    && (S.lastConsequence.key === 'notice_retro_salvage_heal_rehab_s' || S.lastConsequence.key === 'notice_retro_salvage_heal_rehab'),
  );

  if (r.day >= 5) {
    r.bossDefeated = true;
    r.phase = 'overtime_choice';
    if (!keepRehabFeedback) {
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
    }
    syncMirrors(S);
    return;
  }

  r.day += 1;
  S.stage += 1;
  if (r.day < 5) {
    const allChipsOwned = getCollectedRetroChipSet(S).size >= totalRetroCount;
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
    if (!keepRehabFeedback) {
      S.lastStamp = msg('stamp_run_choose_branch', { n: r.day });
      S.lastConsequence = S.mission.intro.textKey ? msg(S.mission.intro.textKey, S.mission.intro.textParams) : S.mission.intro.text;
      S.lastBark = S.mission.intro.barkKey
        ? barkDesc('matt', 'calm', S.mission.intro.barkKey, S.mission.intro.barkParams)
        : { speaker: 'matt', emotion: 'calm', text: S.mission.intro.bark };
    }
    syncMirrors(S);
    return;
  }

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
}

export function applyRunMapChoice(S, id, { enterMissionStage, recordOutcome }) {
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
  const entryEv = mission.activeMidEvent;
  recordOutcome(S, id, true, 'runNodeChosen', msg('stamp_run_node_day', { day: { ...nodeDayDesc, upper: true } }), {
    consequence: mission.intro.textKey ? msg(mission.intro.textKey, mission.intro.textParams) : mission.intro.text,
    speaker: mission.intro.speaker,
    emotion: mission.intro.emotion,
    bark: mission.intro.barkKey ? msg(mission.intro.barkKey, mission.intro.barkParams) : mission.intro.bark,
    ...(entryEv ? { eventId: entryEv.id, midEventId: entryEv.id } : {}),
  });
}

export function applyRunOvertimeChoice(S, id, {
  computeRank,
  getCollectedRetroChipSet,
  totalRetroCount,
  pickRetroChoices,
  resetStageShelf,
  recordOutcome,
}) {
  if (id === 'finish_run') {
    S.run.phase = 'finished';
    S.epilogue = computeEpilogueArchetype(S);
    const closedSnap = S.run.lastClosedSnapshot;
    const rankObj = computeRank(S);
    S.run.record = {
      seed: S.seed,
      daysCleared: closedSnap ? closedSnap.days : S.run.completedNodes.length,
      overtimeDays: closedSnap ? closedSnap.overtimeDays : S.run.overtimeDay,
      repoHealth: closedSnap ? closedSnap.repoHealth : S.repoHealth,
      synergies: S.shelf.retroChips.slice(),
      archetype: S.epilogue.id,
      score: closedSnap ? closedSnap.score : rankObj.score,
      rank: rankObj.rank,
      fiveDayRank: S.run.fiveDayRank ? S.run.fiveDayRank.rank : rankObj.rank,
    };
    recordOutcome(S, id, true, 'runFinished', msg('stamp_run_finished'), {
      consequence: msg('notice_run_finished', { days: { unit: 'day', n: S.run.record.daysCleared }, hp: S.run.record.repoHealth }),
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
    const allChipsOwned = getCollectedRetroChipSet(S).size >= totalRetroCount;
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
  }
}

export default {
  DENIS_HACKS,
  LENA_CAPRICES,
  RUN_NODE_TYPES,
  MID_STAGE_EVENTS,
  OT6_SHIFT_GUARDRAIL_IDS,
  OVERTIME_MILESTONE_TWISTS,
  getRunDayDescriptor,
  getOvertimeDayLabel,
  getOvertimeSmartMax,
  getOvertimeMilestoneEffectiveHeal,
  getOvertimeMilestoneTwist,
  localizeOvertimeMilestoneTwist,
  getOvertimeEscalation,
  getOvertimeModifiers,
  buildRunDayFork,
  buildRunBossNode,
  buildRunNodeMission,
  stripCapriceForState,
  getSpareCapriceThreshold,
  estimateMinStageHoursForCaprice,
  pickLenaCaprice,
  getCapriceExcludeIds,
  localizeCaprice,
  localizeDenisHack,
  getAvailableDenisHack,
  stripMidEventForState,
  stripRunNodeForState,
  extractMissionHazardIds,
  projectNodeEntryHoursBudget,
  localizeRunNode,
  localizeRunMapDay,
  localizeCompletedNode,
  localizeOvertimeModifiers,
  countClearedOvertimeDays,
  isFreeRunVictoryLocked,
  makeRunMapMission,
  applyOvertimeEntryEvent,
  maybeTriggerMidStageEvent,
  advanceRunStage,
  applyRunMapChoice,
  applyRunOvertimeChoice,
};
