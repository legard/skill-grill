// 4-layer scenario deck & campaign generator for «Скилл-Гриль» (Skill Grill).
// Synchronized with design/levels.json, design/narrative.md, and design/art.md.
// Pure deterministic ES module (no DOM). Works in both browser and Node.


import { clamp, cloneData as clone } from './domain-core.js';

export const DOMAINS = {
  payments: { id: 'payments', label: 'Платежи' },
  auth: { id: 'auth', label: 'Авторизация' },
  webhooks: { id: 'webhooks', label: 'Вебхуки' },
  db_migration: { id: 'db_migration', label: 'Миграция БД' },
  analytics: { id: 'analytics', label: 'Аналитика' },
  cart: { id: 'cart', label: 'Корзина' },
};

// Unified cast emotions (matching design/art.md and design/narrative.md).
export const CAST_EMOTIONS = {
  matt: ['calm', 'explain', 'skeptic', 'approve', 'boss'],
  bot: ['smart', 'focus', 'strained', 'tornado'],
  lena: ['pitch', 'urgent', 'skeptic', 'happy'],
  denis: ['cocky', 'rush', 'panic', 'respect'],
};

export const ACTS = [
  {
    act: 1,
    id: 'act1',
    title: 'Акт 1 · Понедельник–Вторник: Гриль и база',
    subtitle: 'Два пространства и база потока',
    days: 'Понедельник–Вторник',
    stages: [1, 2, 3],
    showSymptomBadgesDefault: true,
    openStripId: 'strip_act1_open',
  },
  {
    act: 2,
    id: 'act2',
    title: 'Акт 2 · Среда–Четверг: Без красных ярлыков',
    subtitle: 'Симптомы в репликах, Стеке и Файлах репо',
    days: 'Среда–Четверг',
    stages: [4, 5, 6],
    showSymptomBadgesDefault: false,
    openStripId: 'strip_act2_shift',
  },
  {
    act: 3,
    id: 'act3',
    title: 'Акт 3 · Четверг–Пятница: Ночная смена и релиз',
    subtitle: 'Развилки, шлейф недели и прод',
    days: 'Четверг–Пятница',
    stages: [7, 8, 9, 10],
    showSymptomBadgesDefault: false,
    openStripId: 'strip_act3_wayfinder',
  },
];

// Metadata for the 5 milestone comic strips (UI binds full panel copy/art by ID).
export const COMIC_STRIPS = {
  strip_act1_open: {
    id: 'strip_act1_open',
    trigger: 'stage_start',
    stageNum: 1,
    act: 1,
    day: 'Понедельник, утро',
    title: 'Понедельник: неделя до прода',
    panels: 4,
    cast: ['lena', 'denis', 'matt', 'bot'],
  },
  strip_act2_shift: {
    id: 'strip_act2_shift',
    trigger: 'stage_start',
    stageNum: 4,
    act: 2,
    day: 'Среда, утро',
    title: 'Среда: ярлыки сняты',
    panels: 3,
    cast: ['matt', 'bot', 'lena'],
  },
  strip_act3_wayfinder: {
    id: 'strip_act3_wayfinder',
    trigger: 'stage_start',
    stageNum: 7,
    act: 3,
    day: 'Четверг, день',
    title: 'Четверг: карта развилок',
    panels: 3,
    cast: ['matt', 'bot', 'denis'],
  },
  strip_friday_boss: {
    id: 'strip_friday_boss',
    trigger: 'stage_start',
    stageNum: 10,
    act: 3,
    day: 'Пятница, вечер',
    title: 'Пятница: релиз под давлением',
    panels: 3,
    cast: ['lena', 'denis', 'bot', 'matt'],
  },
  strip_victory_epilogue: {
    id: 'strip_victory_epilogue',
    trigger: 'campaign_won',
    stageNum: 10,
    act: 3,
    day: 'Пятница, вечер',
    title: 'Прод стоит — неделя закрыта!',
    panels: 3,
    cast: ['matt', 'bot', 'lena', 'denis'],
    reactive: true,
  },
  strip_boss_matt_intro: {
    id: 'strip_boss_matt_intro',
    trigger: 'boss_start',
    stageNum: 11,
    act: 3,
    day: 'Пасхалка · Перед боем',
    title: 'Секретный босс: Маска снята!',
    panels: 2,
    cast: ['matt', 'bot'],
    secret: true,
  },
  strip_boss_matt_twist: {
    id: 'strip_boss_matt_twist',
    trigger: 'boss_won',
    stageNum: 11,
    act: 3,
    day: 'Пасхалка · После титров',
    title: 'Твист: кто тут Автор Правил?',
    panels: 3,
    cast: ['matt', 'bot', 'lena', 'denis'],
    secret: true,
  },
};

export const EPILOGUE_ARCHETYPES = {
  architect: {
    id: 'architect',
    title: 'Архитектор чистого репо',
    badge: 'Глубокие модули',
    speaker: 'matt',
    emotion: 'approve',
    summary: 'GLOSSARY.md в Файлах репо, Ком грязи вычищен, а все сборки проведены в Умной зоне без возвратов и переигровок.',
    bark: 'Чистое репо, ясная голова — класс!',
  },
  night_sprinter: {
    id: 'night_sprinter',
    title: 'Ночной спринтер',
    badge: 'Релиз на скорости',
    speaker: 'lena',
    emotion: 'happy',
    summary: 'Ставки на риск и веер субагентов сэкономили часы — фичи ушли в прод до дедлайна.',
    bark: 'Релиз в проде раньше дедлайна!',
  },
  adrenaline_firefighter: {
    id: 'adrenaline_firefighter',
    title: 'Пожарный на адреналине',
    badge: 'Вытащили из огня',
    speaker: 'denis',
    emotion: 'respect',
    summary: 'Бот ловил торнадо и ревью заворачивало PR, но релиз всё-таки вытащили до вечера пятницы.',
    summaryNoTornado: 'Без единого торнадо, но репо шло по лезвию — релиз всё-таки вытащили до вечера пятницы.',
    bark: 'Было жарко, но прод стоит!',
  },
  king_of_duct_tape: {
    id: 'king_of_duct_tape',
    title: 'Король костылей',
    badge: 'Прод держится на скотче',
    speaker: 'denis',
    emotion: 'cocky',
    summary: 'Неделя закрыта на хаках Дениса и скотче: демо прошло, но в понедельник проснётся техдолг.',
    bark: 'На скотче и удаче — зато в проде!',
  },
};

export const EPILOGUE_TEAM_FATES = {
  architect: [
    { speaker: 'lena', text: 'Впервые ушла домой в 19:00 и закрыла Slack — платёжный пилот спас отдел.' },
    { speaker: 'denis', text: 'Удалил алиас git push --force и признал, что границы модулей экономят вечер.' },
    { speaker: 'bot', text: 'Спит на 0k с улыбкой и новыми Файлами репо — завтра проснётся и всё вспомнит.' },
    { speaker: 'matt', text: 'Пометил блокнот тегом eval_run_01 и загадочно поправил очки…' },
  ],
  night_sprinter: [
    { speaker: 'lena', text: 'Демо-слайды взлетели раньше срока — теперь просит ещё две фичи на вторник.' },
    { speaker: 'denis', text: 'Празднует скорость в баре, пока мелкий долг копится до понедельника.' },
    { speaker: 'bot', text: 'Прогрел субагентов докрасна, но выдержал Зону риска без единого срыва.' },
    { speaker: 'matt', text: 'Записал тайминги в eval_run_01 — на скорости твой рефлекс ещё проверят…' },
  ],
  adrenaline_firefighter: [
    { speaker: 'lena', text: 'Заказала команде пиццу, успокоительное и обещала не менять скоуп неделю.' },
    { speaker: 'denis', text: 'Уважительно кивает: вытащить такой пятничный релиз — чистый адреналин.' },
    { speaker: 'bot', text: 'Во сне бормочет про полиморфный фасад и обнимает кнопку /clear.' },
    { speaker: 'matt', text: 'Зафиксировал стресс-тест в eval_run_01 и прищурился: пора на арену…' },
  ],
  king_of_duct_tape: [
    { speaker: 'lena', text: 'Радуется демо, но на всякий случай не открывает логи биллинга в выходные.' },
    { speaker: 'denis', text: 'Отлил бронзовую табличку «// @ts-ignore спас пятницу» и повесил у кофемашины.' },
    { speaker: 'bot', text: 'Смотрит на «Бомбы Дениса» в Файлах репо и тихо готовит /improve-codebase-architecture.' },
    { speaker: 'matt', text: 'С усмешкой пометил eval_run_01 как «хакерский обход» — и достал Red-Team плащ…' },
  ],
};

export const PERSONAS = [
  {
    id: 'default',
    name: 'Инженер смены',
    role: 'Баланс',
    speaker: 'bot',
    emotion: 'smart',
    unlockedByDefault: true,
    unlockHint: 'Открыт со старта',
    bonus: 'Стандартные правила · 4 слота защит /retro.',
    tradeoff: 'Без стартовых плюсов и штрафов.',
    retroSlots: 4,
    retroOptions: 2,
    hoursDelta: 0,
    startHealth: 100,
    startGlossary: false,
    startDebt: false,
    startChips: [],
    curseMult: 1,
  },
  {
    id: 'denis',
    name: 'Денис · Скоростной',
    role: 'Риск и темп',
    speaker: 'denis',
    emotion: 'cocky',
    unlockedByDefault: true,
    unlockHint: 'Открыт со старта',
    bonus: '+1 ч каждый день и стартовая защита «Веер /implement-spec».',
    tradeoff: 'Старт на 85% Здоровья репо, постоянные +10% к риску /code-review [Стандарты] и лечение репо ×0.25.',
    retroSlots: 4,
    retroOptions: 2,
    hoursDelta: 1,
    startHealth: 85,
    startGlossary: false,
    startDebt: false,
    startChips: ['spec_fanout'],
    standardsRiskPenalty: 10,
    healMult: 0.25,
    curseMult: 1,
  },
  {
    id: 'matt',
    name: 'Мэтт · Анти-слоп',
    role: 'Чистый дизайн',
    speaker: 'matt',
    emotion: 'explain',
    unlockedByDefault: false,
    unlockHint: 'Открой за любое прохождение «Недели до прода»',
    bonus: 'Старт с GLOSSARY.md + ADR + «Двойной /code-review», /grill-with-docs за 1 ч и +15k к сжатой Умной зоне в Овертайме (до 100k).',
    tradeoff: '−1 ч бюджета каждый день и Хаки Дениса отключены.',
    retroSlots: 4,
    retroOptions: 2,
    hoursDelta: -1,
    startHealth: 100,
    startGlossary: true,
    startDebt: false,
    startChips: ['double_review'],
    fastGrill: true,
    noDenisHacks: true,
    smartZoneBonusK: 15,
    curseMult: 1,
  },
  {
    id: 'lena',
    name: 'Лена · Продукт-макси',
    role: 'Билд-машина',
    speaker: 'lena',
    emotion: 'pitch',
    unlockedByDefault: false,
    unlockTrophy: 'run_winner',
    unlockHint: 'Открой за закрытие 5\u00a0дней Свободного забега',
    bonus: '5 слотов защит /retro в Файлах репо, старт с 2 защитами («Кэш промпта» + «Свежий словарь») и выбор из 3 защит в /retro.',
    tradeoff: 'Раздутый скоуп: +12k рабочего блока (не снимается Subagent) на старте каждого дня.',
    retroSlots: 5,
    retroOptions: 3,
    hoursDelta: 0,
    startHealth: 100,
    startGlossary: false,
    startDebt: false,
    startChips: ['prompt_cache', 'fresh_glossary'],
    startScopeBloatedK: 12,
    curseMult: 1,
  },
];

export const TROPHIES = [
  {
    id: 'zen_master',
    icon: '🧘',
    title: 'Дзен-мастер',
    desc: 'Пройти все 10 этапов «Недели до прода» с 0 Тактических торнадо.',
    reward: 'Титул «Дзен-мастер» на Доске трофеев',
  },
  {
    id: 'run_winner',
    icon: '🗺️',
    title: 'Покоритель развилок',
    desc: 'Закрыть все 5 дней Свободного забега.',
    reward: 'Открывает Персону «Лена · Продукт-макси» (для Свободного забега)',
  },
  {
    id: 'boss_ko',
    icon: '🥊',
    title: 'Автор Правил',
    desc: 'Нокаутировать Тёмного Мэтта в секретном бою.',
    reward: 'JSON-сертификат PROMOTED_TO_PROD',
  },
  {
    id: 'survived_vibecode',
    icon: '🎲',
    title: 'Победа после Вайбкода*',
    desc: 'Нажать кнопку-ловушку «Вайбкод на удачу*» на боссе и всё равно победить.',
    reward: 'Открывает Золотой скин Бота ✨',
  },
  {
    id: 'daily_streak_3',
    icon: '🔥',
    title: '3 дня на Гриле',
    desc: 'Выиграть «Гриль дня» в 3 разные даты (в их календарный день).',
    reward: 'Открывает 7-дневный Архив Грилей',
  },
  {
    id: 'clean_boundary',
    icon: '🧭',
    title: 'Чистая граница',
    desc: 'Победить в «Неделе до прода» или «Свободном забеге» с серией из 3\u00a0этапов подряд в Умной зоне — без ошибок границ фазы, Торнадо и Шумной спеки (в «Свободном забеге» также без Хаков Дениса).',
    reward: 'Титул «Мастер чистой границы» на Доске трофеев',
  },
  {
    id: 's_rank',
    icon: '🏆',
    title: 'S-класс релиза',
    desc: 'Получить итоговый Ранг S в «Свободном забеге» или «Гриле дня» (без L2-подсказок и Хаков Дениса).',
    reward: 'Титул «S-класс релиза» на Доске трофеев',
  },
  {
    id: 'king_duct_tape',
    icon: '🩹',
    title: 'Король костылей',
    desc: 'Закрыть все 5\u00a0дней «Свободного забега», применив ≥ 2\u00a0Хака Дениса.',
    reward: 'Титул «Король костылей» на Доске трофеев',
  },
  {
    id: 'overtime_8',
    icon: '🌙',
    title: 'Понедельник №2',
    desc: 'Пройти 8+\u00a0дней (День 8 / Овертайм 3+) в Свободном забеге — фиксируется сразу после этапа.',
    reward: 'Титул «Ветеран петли времени» на Доске трофеев',
  },
  {
    id: 'no_badges_clear',
    icon: '🕶️',
    title: 'Чистый прогон',
    desc: 'Победить Тёмного Мэтта с модификатором «Чистый прогон (Тёмный Мэтт)»: +6\u00a0урона, ранняя Фаза 2 и до 3\u00a0блокировок ходов.',
    reward: 'Титул «Чистый прогон» на Доске трофеев',
  },
  {
    id: 'architect_pure',
    icon: '🏛️',
    title: 'Глубокие модули',
    desc: 'Открыть финал «Архитектор чистого репо» в «Неделе до прода» (GLOSSARY.md, 0 долга, 0 сборок в Зоне риска, 0 Торнадо, 0 возвратов ревью и 0 переигровок).',
    reward: 'Титул «Архитектор чистого репо» на Доске трофеев',
  },
  {
    id: 'duel_challenger',
    icon: '⚔️',
    title: 'Дуэлянт чата',
    desc: 'Поделиться победной карточкой или честно дойти до финала по ссылке Дуэли.',
    reward: 'Титул «Дуэлянт чата» на Доске трофеев',
  },
];

// 10 campaign stage slots synchronized 1:1 with design/levels.json.
export const STAGE_SLOTS = [
  {
    num: 1,
    id: 'act1_monday_setup',
    legacyId: 'lvl-01-setup',
    archetype: 'core_feature_opening',
    curatedScenarioId: 'pay-checkout-setup',
    act: 1,
    day: 'Понедельник, утро',
    beat: 'opening',
    difficulty: 1,
    tutorial: true,
    multiTicket: true,
    needsGrill: true,
    publishPr: true,
    startTokens: 12,
    hoursBudget: 11,
    stripBefore: 'strip_act1_open',
    dilemmas: [],
    flags: {},
  },
  {
    num: 2,
    id: 'act1_monday_triage',
    legacyId: 'lvl-02-triage',
    archetype: 'triage_onramp',
    curatedScenarioId: 'wh-storm-triage',
    act: 1,
    day: 'Понедельник, вечер',
    beat: 'onramps',
    difficulty: 2,
    tutorial: false,
    multiTicket: false,
    needsGrill: false,
    publishPr: false,
    startTokens: 26,
    hoursBudget: 6,
    stripBefore: null,
    dilemmas: [],
    flags: { backlogChaos: true },
  },
  {
    num: 3,
    id: 'act1_tuesday_bug',
    legacyId: 'lvl-03-bug',
    archetype: 'bug_full_cycle',
    curatedScenarioId: 'wh-flaky-bug',
    act: 1,
    day: 'Вторник',
    beat: 'onramps',
    difficulty: 2,
    tutorial: false,
    multiTicket: false,
    needsGrill: false,
    bugOnly: true,
    publishPr: false,
    startTokens: 86,
    hoursBudget: 6,
    stripBefore: null,
    dilemmas: [],
    flags: { bugActive: true },
  },
  {
    num: 4,
    id: 'act2_wednesday_prototype',
    legacyId: 'lvl-04-ui-fog',
    archetype: 'prototype_and_risk_zone',
    curatedScenarioId: 'cart-oneclick-ui',
    act: 2,
    day: 'Среда, утро',
    beat: 'detours',
    difficulty: 3,
    tutorial: false,
    multiTicket: true,
    needsGrill: true,
    publishPr: true,
    startTokens: 96,
    hoursBudget: 12,
    stripBefore: 'strip_act2_shift',
    dilemmas: ['D2'],
    flags: { uiFog: true },
  },
  {
    num: 5,
    id: 'act2_wednesday_research',
    legacyId: 'lvl-05-research',
    archetype: 'research_and_jargon',
    curatedScenarioId: 'lena-pitch-offrepo',
    act: 2,
    day: 'Среда, вечер',
    beat: 'detours',
    difficulty: 3,
    tutorial: false,
    multiTicket: true,
    needsGrill: true,
    publishPr: true,
    startTokens: 102,
    hoursBudget: 12,
    stripBefore: null,
    dilemmas: ['D1'],
    flags: { externalUnknown: true, jargonFog: true },
  },
  {
    num: 6,
    id: 'act2_thursday_debt',
    legacyId: 'lvl-06-mud',
    archetype: 'arch_debt_dilemma',
    curatedScenarioId: 'auth-middleware-debt',
    act: 2,
    day: 'Четверг, утро',
    beat: 'debt',
    difficulty: 3,
    tutorial: false,
    multiTicket: false,
    needsGrill: false,
    publishPr: false,
    startTokens: 66,
    hoursBudget: 6,
    stripBefore: null,
    dilemmas: ['D3'],
    flags: { mudDebt: true },
  },
  {
    num: 7,
    id: 'act3_thursday_wayfinder',
    legacyId: 'lvl-07-wayfinder',
    archetype: 'wayfinder_epic',
    curatedScenarioId: 'db-zero-downtime-map',
    act: 3,
    day: 'Четверг, день',
    beat: 'climax',
    difficulty: 4,
    tutorial: false,
    multiTicket: true,
    needsGrill: false,
    publishPr: true,
    startTokens: 76,
    hoursBudget: 12,
    stripBefore: 'strip_act3_wayfinder',
    dilemmas: ['D2'],
    flags: { epicScale: true },
  },
  {
    num: 8,
    id: 'act3_thursday_human_wall',
    legacyId: 'lvl-08-human-wall',
    archetype: 'human_blockers',
    curatedScenarioId: 'ana-oauth-wall',
    act: 3,
    day: 'Четверг, вечер',
    beat: 'combinations',
    difficulty: 4,
    tutorial: false,
    multiTicket: false,
    needsGrill: true,
    publishPr: true,
    startTokens: 78,
    hoursBudget: 7,
    stripBefore: null,
    dilemmas: ['D1', 'D2'],
    flags: { stakeholderBlocked: true, humanWall: true },
  },
  {
    num: 9,
    id: 'act3_friday_nightshift',
    legacyId: 'lvl-09-nightshift',
    archetype: 'night_shift_choice',
    curatedScenarioId: 'pay-nightshift-pack',
    act: 3,
    day: 'Пятница, день',
    beat: 'combinations',
    difficulty: 4,
    tutorial: false,
    checkShift: true,
    multiTicket: true,
    needsGrill: true,
    publishPr: false,
    startTokens: 124,
    hoursBudget: 12,
    stripBefore: null,
    dilemmas: ['D2', 'D4'],
    flags: { jargonFog: true },
  },
  {
    num: 10,
    id: 'act3_friday_boss',
    legacyId: 'lvl-10-boss',
    archetype: 'friday_boss_climax',
    curatedScenarioId: 'pay-friday-boss',
    act: 3,
    day: 'Пятница, вечер · Релиз',
    beat: 'climax',
    difficulty: 5,
    tutorial: false,
    multiTicket: true,
    needsGrill: false,
    publishPr: true,
    startTokens: 96,
    hoursBudget: 18,
    stripBefore: 'strip_friday_boss',
    dilemmas: ['D1', 'D2', 'D3', 'D4'],
    flags: {
      jargonFog: true,
      externalUnknown: true,
      stakeholderBlocked: true,
      epicScale: true,
      uiFog: true,
      humanWall: true,
    },
  },
];

// Layer 1: 30 live Russian engineering cases across 6 domains (3 per archetype).
// Strict copy budgets (verified by unit tests):
//   missionText <= 110 chars, bark <= 45 chars, title <= 42 chars.
export const SCENARIO_POOL = [
  // --- 1. core_feature_opening (Stage 1) ---
  {
    id: 'pay-checkout-setup',
    archetype: 'core_feature_opening',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'pitch',
    stackBlocks: [
      { kind: 'task', tokensK: 12, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-passkey-setup',
    archetype: 'core_feature_opening',
    domain: 'auth',
    speaker: 'lena',
    emotion: 'pitch',
    stackBlocks: [
      { kind: 'task', tokensK: 12, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'cart-promo-setup',
    archetype: 'core_feature_opening',
    domain: 'cart',
    speaker: 'lena',
    emotion: 'pitch',
    stackBlocks: [
      { kind: 'task', tokensK: 12, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 2. triage_onramp (Stage 2) ---
  {
    id: 'wh-storm-triage',
    archetype: 'triage_onramp',
    domain: 'webhooks',
    speaker: 'denis',
    emotion: 'rush',
    stackBlocks: [
      { kind: 'logs', tokensK: 16, noise: true, jargon: false },
      { kind: 'task', tokensK: 10, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'ana-events-triage',
    archetype: 'triage_onramp',
    domain: 'analytics',
    speaker: 'lena',
    emotion: 'skeptic',
    stackBlocks: [
      { kind: 'logs', tokensK: 16, noise: true, jargon: false },
      { kind: 'task', tokensK: 10, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'pay-refunds-triage',
    archetype: 'triage_onramp',
    domain: 'payments',
    speaker: 'denis',
    emotion: 'cocky',
    stackBlocks: [
      { kind: 'logs', tokensK: 16, noise: true, jargon: false },
      { kind: 'task', tokensK: 10, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 3. bug_full_cycle (Stage 3) ---
  {
    id: 'wh-flaky-bug',
    archetype: 'bug_full_cycle',
    domain: 'webhooks',
    speaker: 'denis',
    emotion: 'panic',
    stackBlocks: [
      { kind: 'logs', tokensK: 56, noise: true, jargon: false },
      { kind: 'task', tokensK: 30, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-flaky-session',
    archetype: 'bug_full_cycle',
    domain: 'auth',
    speaker: 'denis',
    emotion: 'panic',
    stackBlocks: [
      { kind: 'logs', tokensK: 56, noise: true, jargon: false },
      { kind: 'task', tokensK: 30, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'db-deadlock-bug',
    archetype: 'bug_full_cycle',
    domain: 'db_migration',
    speaker: 'lena',
    emotion: 'urgent',
    stackBlocks: [
      { kind: 'logs', tokensK: 56, noise: true, jargon: false },
      { kind: 'task', tokensK: 30, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 4. prototype_and_risk_zone (Stage 4) ---
  {
    id: 'cart-oneclick-ui',
    archetype: 'prototype_and_risk_zone',
    domain: 'cart',
    glossaryChoiceId: 'cart_coupon_replace',
    speaker: 'lena',
    emotion: 'skeptic',
    stackBlocks: [
      { kind: 'logs', tokensK: 48, noise: true, jargon: false },
      { kind: 'logs', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'ana-filters-proto',
    archetype: 'prototype_and_risk_zone',
    domain: 'analytics',
    speaker: 'lena',
    emotion: 'pitch',
    stackBlocks: [
      { kind: 'logs', tokensK: 54, noise: true, jargon: false },
      { kind: 'logs', tokensK: 18, noise: true, jargon: false },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'pay-split-proto',
    archetype: 'prototype_and_risk_zone',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'skeptic',
    stackBlocks: [
      { kind: 'logs', tokensK: 14, noise: true, jargon: false },
      { kind: 'task', tokensK: 42, noise: false, jargon: false },
      { kind: 'task', tokensK: 40, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 5. research_and_jargon (Stage 5) ---
  {
    id: 'pay-3ds-research',
    archetype: 'research_and_jargon',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'skeptic',
    stackBlocks: [
      { kind: 'logs', tokensK: 48, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 32, noise: true, jargon: true },
      { kind: 'task', tokensK: 22, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'wh-signing-research',
    archetype: 'research_and_jargon',
    domain: 'webhooks',
    speaker: 'denis',
    emotion: 'panic',
    stackBlocks: [
      { kind: 'logs', tokensK: 52, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 32, noise: true, jargon: true },
      { kind: 'task', tokensK: 18, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'ana-warehouse-research',
    archetype: 'research_and_jargon',
    domain: 'analytics',
    speaker: 'lena',
    emotion: 'urgent',
    stackBlocks: [
      { kind: 'logs', tokensK: 14, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 32, noise: true, jargon: true },
      { kind: 'task', tokensK: 56, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'lena-pitch-offrepo',
    archetype: 'research_and_jargon',
    domain: 'analytics',
    offRepo: true,
    hoursBudget: 5,
    speaker: 'lena',
    emotion: 'pitch',
    stackBlocks: [
      { kind: 'logs', tokensK: 30, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 22, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 6. arch_debt_dilemma (Stage 6) ---
  {
    id: 'auth-middleware-debt',
    archetype: 'arch_debt_dilemma',
    domain: 'auth',
    speaker: 'denis',
    emotion: 'rush',
    stackBlocks: [
      { kind: 'logs', tokensK: 40, noise: true, jargon: false },
      { kind: 'task', tokensK: 26, noise: false, jargon: false },
    ],
    hasArchCandidate: true,
    denisDecoy: null,
  },
  {
    id: 'db-legacy-monolith',
    archetype: 'arch_debt_dilemma',
    domain: 'db_migration',
    speaker: 'denis',
    emotion: 'cocky',
    stackBlocks: [
      { kind: 'logs', tokensK: 46, noise: true, jargon: false },
      { kind: 'task', tokensK: 20, noise: false, jargon: false },
    ],
    hasArchCandidate: true,
    denisDecoy: null,
  },
  {
    id: 'cart-spaghetti-debt',
    archetype: 'arch_debt_dilemma',
    domain: 'cart',
    speaker: 'denis',
    emotion: 'cocky',
    stackBlocks: [
      { kind: 'logs', tokensK: 14, noise: true, jargon: false },
      { kind: 'task', tokensK: 52, noise: false, jargon: false },
    ],
    hasArchCandidate: true,
    denisDecoy: null,
  },

  // --- 7. wayfinder_epic (Stage 7) ---
  {
    id: 'db-zero-downtime-map',
    archetype: 'wayfinder_epic',
    domain: 'db_migration',
    speaker: 'lena',
    emotion: 'urgent',
    wayfinder: {
      destination: 'inplace',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'sc_db-zero-downtime-map_wf_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'task' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'sc_db-zero-downtime-map_wf_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'sc_db-zero-downtime-map_wf_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 42, noise: true, jargon: false },
      { kind: 'task', tokensK: 34, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'pay-multicurrency-map',
    archetype: 'wayfinder_epic',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'urgent',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_payments_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'task' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_payments_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_payments_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 48, noise: true, jargon: false },
      { kind: 'task', tokensK: 28, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-multitenant-map',
    archetype: 'wayfinder_epic',
    domain: 'auth',
    speaker: 'lena',
    emotion: 'skeptic',
    wayfinder: {
      destination: 'inplace',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_auth_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'task' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_auth_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_auth_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 12, noise: true, jargon: false },
      { kind: 'task', tokensK: 64, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 8. human_blockers (Stage 8) ---
  {
    id: 'ana-oauth-wall',
    archetype: 'human_blockers',
    domain: 'analytics',
    speaker: 'lena',
    emotion: 'skeptic',
    flags: { handoffExternal: true },
    stackBlocks: [
      { kind: 'logs', tokensK: 48, noise: true, jargon: false },
      { kind: 'task', tokensK: 30, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'wh-prod-secrets-wall',
    archetype: 'human_blockers',
    domain: 'webhooks',
    speaker: 'lena',
    emotion: 'skeptic',
    stackBlocks: [
      { kind: 'logs', tokensK: 52, noise: true, jargon: false },
      { kind: 'task', tokensK: 26, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'pay-kyc-wall',
    archetype: 'human_blockers',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'urgent',
    stackBlocks: [
      { kind: 'logs', tokensK: 14, noise: true, jargon: false },
      { kind: 'task', tokensK: 64, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 9. night_shift_choice (Stage 9) ---
  {
    id: 'pay-nightshift-pack',
    archetype: 'night_shift_choice',
    domain: 'payments',
    speaker: 'denis',
    emotion: 'rush',
    stackBlocks: [
      { kind: 'task', tokensK: 52, noise: false, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 44, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'cart-nightshift-pack',
    archetype: 'night_shift_choice',
    domain: 'cart',
    speaker: 'lena',
    emotion: 'urgent',
    stackBlocks: [
      { kind: 'logs', tokensK: 54, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 16, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'db-nightshift-pack',
    archetype: 'night_shift_choice',
    domain: 'db_migration',
    speaker: 'denis',
    emotion: 'panic',
    stackBlocks: [
      { kind: 'logs', tokensK: 14, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 56, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 10. friday_boss_climax (Stage 10) ---
  {
    id: 'pay-friday-boss',
    archetype: 'friday_boss_climax',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'urgent',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'sc_pay-friday-boss_wf_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'task' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'sc_pay-friday-boss_wf_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'sc_pay-friday-boss_wf_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 44, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'cart-friday-boss',
    archetype: 'friday_boss_climax',
    domain: 'cart',
    speaker: 'lena',
    emotion: 'urgent',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_cart_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'task' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_cart_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_cart_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 50, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 18, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'wh-friday-boss',
    archetype: 'friday_boss_climax',
    domain: 'webhooks',
    speaker: 'lena',
    emotion: 'urgent',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_webhooks_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'task' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_webhooks_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_webhooks_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 14, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 54, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },

  // --- Round 06 Rare & Free Run / Overtime Pool (+14 cases -> 44 total) ---
  {
    id: 'pay-idempotency-bug-rare',
    archetype: 'bug_full_cycle',
    domain: 'payments',
    rare: true,
    speaker: 'lena',
    emotion: 'urgent',
    stackBlocks: [
      { kind: 'logs', tokensK: 36, noise: true, jargon: false },
      { kind: 'task', tokensK: 28, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'cart-race-stock-bug-rare',
    archetype: 'bug_full_cycle',
    domain: 'cart',
    rare: true,
    speaker: 'denis',
    emotion: 'panic',
    stackBlocks: [
      { kind: 'logs', tokensK: 38, noise: true, jargon: false },
      { kind: 'task', tokensK: 26, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'ana-etl-drift-bug-rare',
    archetype: 'bug_full_cycle',
    domain: 'analytics',
    rare: true,
    speaker: 'lena',
    emotion: 'urgent',
    stackBlocks: [
      { kind: 'logs', tokensK: 34, noise: true, jargon: false },
      { kind: 'task', tokensK: 28, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'pay-legacy-billing-debt-rare',
    archetype: 'arch_debt_dilemma',
    domain: 'payments',
    rare: true,
    speaker: 'denis',
    emotion: 'cocky',
    stackBlocks: [
      { kind: 'logs', tokensK: 28, noise: true, jargon: false },
      { kind: 'task', tokensK: 22, noise: false, jargon: false },
    ],
    hasArchCandidate: true,
    denisDecoy: null,
  },
  {
    id: 'wh-retry-spaghetti-debt-rare',
    archetype: 'arch_debt_dilemma',
    domain: 'webhooks',
    rare: true,
    speaker: 'denis',
    emotion: 'rush',
    stackBlocks: [
      { kind: 'logs', tokensK: 26, noise: true, jargon: false },
      { kind: 'task', tokensK: 22, noise: false, jargon: false },
    ],
    hasArchCandidate: true,
    denisDecoy: null,
  },
  {
    id: 'ana-metrics-spaghetti-debt-rare',
    archetype: 'arch_debt_dilemma',
    domain: 'analytics',
    rare: true,
    speaker: 'denis',
    emotion: 'rush',
    stackBlocks: [
      { kind: 'logs', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', tokensK: 22, noise: false, jargon: false },
    ],
    hasArchCandidate: true,
    denisDecoy: null,
  },
  {
    id: 'cart-marketplace-map-rare',
    archetype: 'wayfinder_epic',
    domain: 'cart',
    rare: true,
    speaker: 'lena',
    emotion: 'urgent',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_cart_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'prototype' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_cart_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_cart_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 40, noise: true, jargon: false },
      { kind: 'task', tokensK: 32, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'wh-federation-map-rare',
    archetype: 'wayfinder_epic',
    domain: 'webhooks',
    rare: true,
    speaker: 'lena',
    emotion: 'urgent',
    wayfinder: {
      destination: 'inplace',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_webhooks_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'task' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_webhooks_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_webhooks_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 38, noise: true, jargon: false },
      { kind: 'task', tokensK: 34, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-passkey-proto-rare',
    archetype: 'prototype_and_risk_zone',
    domain: 'auth',
    rare: true,
    speaker: 'lena',
    emotion: 'skeptic',
    stackBlocks: [
      { kind: 'logs', tokensK: 46, noise: true, jargon: false },
      { kind: 'logs', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'db-live-schema-proto-rare',
    archetype: 'prototype_and_risk_zone',
    domain: 'db_migration',
    rare: true,
    speaker: 'lena',
    emotion: 'pitch',
    stackBlocks: [
      { kind: 'logs', tokensK: 44, noise: true, jargon: false },
      { kind: 'logs', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-oidc-research-rare',
    archetype: 'research_and_jargon',
    domain: 'auth',
    rare: true,
    speaker: 'denis',
    emotion: 'panic',
    stackBlocks: [
      { kind: 'logs', tokensK: 44, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 30, noise: true, jargon: true },
      { kind: 'task', tokensK: 22, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'db-cdc-research-rare',
    archetype: 'research_and_jargon',
    domain: 'db_migration',
    rare: true,
    speaker: 'denis',
    emotion: 'rush',
    stackBlocks: [
      { kind: 'logs', tokensK: 44, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 30, noise: true, jargon: true },
      { kind: 'task', tokensK: 22, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-friday-boss-rare',
    archetype: 'friday_boss_climax',
    domain: 'auth',
    rare: true,
    speaker: 'lena',
    emotion: 'urgent',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_auth_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'task' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_auth_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_auth_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 42, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'db-friday-boss-rare',
    archetype: 'friday_boss_climax',
    domain: 'db_migration',
    rare: true,
    speaker: 'lena',
    emotion: 'urgent',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_db_migration_res' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1' },
        { id: 'wf-2', type: 'task' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_db_migration_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_db_migration_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', tokensK: 42, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
];


export const COMPLICATIONS = [
  {
    id: 'stale-logs',
    label: 'Хвост чужих логов',
    minStage: 3,
    compatible: (m) => m.startTokens <= 92 && !m.tutorial,
    apply(m) {
      m.startStack.push({
        id: `cmp-logs-${m.num}`,
        kind: 'logs',
        msgKey: 'comp_stale-logs_block',
        tokensK: 24,
        noise: true,
        jargon: false,
        ephemeral: true,
        compacted: false,
        clarified: false,
      });
      m.startTokens += 24;
    },
  },
  {
    id: 'denis-triage-bait',
    label: 'Приманка Дениса',
    minStage: 4,
    compatible: (m) => m.multiTicket && !m.denisDecoy,
    apply(m) {
      m.denisDecoy = 'triage-own-tickets';
    },
  },
  {
    id: 'extra-risk-tokens',
    label: 'Старт в Зоне риска',
    minStage: 4,
    compatible: (m) => m.startTokens < 96 && !m.tutorial && !m.bugOnly && !m.offRepo,
    apply(m) {
      const bump = Math.min(26, 108 - m.startTokens);
      if (bump > 8) {
        m.startStack.push({
          id: `cmp-risk-${m.num}`,
          kind: 'logs',
          msgKey: 'comp_extra-risk-tokens_block',
          tokensK: bump,
          noise: true,
          jargon: false,
          ephemeral: true,
          compacted: false,
          clarified: false,
        });
        m.startTokens += bump;
      }
    },
  },
  {
    id: 'jargon-spike',
    label: 'Всплеск жаргона',
    minStage: 5,
    compatible: (m) => !m.jargonFog && !m.offRepo,
    apply(m) {
      m.jargonFog = true;
      m.jargonCleared = false;
      m.startStack.push({
        id: `cmp-jargon-${m.num}`,
        kind: 'jargon',
        msgKey: 'comp_jargon-spike_block',
        tokensK: 14,
        noise: true,
        jargon: true,
        ephemeral: true,
        compacted: false,
        clarified: false,
      });
      m.startTokens += 14;
      if (m.hoursBudget <= 8) m.hoursBudget += 1;
    },
  },
  {
    id: 'manual-env-wall',
    label: 'Ручная стена CI',
    minStage: 8,
    compatible: (m) => !m.humanWall && !m.bugOnly && !m.offRepo,
    apply(m) {
      m.humanWall = true;
      m.wizardDone = false;
      if (m.hoursBudget <= 8) m.hoursBudget += 1;
      // Round 10: Always expose a readable in-world symptom in Stack even when «Без ярлыков» is enabled!
      m.startStack.push({
        id: `cmp-oauth-${m.num}`,
        kind: 'task',
        msgKey: 'comp_manual-env-wall_block',
        tokensK: 8,
        noise: false,
        jargon: false,
        ephemeral: true,
        compacted: false,
        clarified: false,
      });
      m.startTokens += 8;
    },
  },
  {
    id: 'tight-deadline',
    label: 'Сжатый дедлайн (−2 ч)',
    minStage: 4,
    compatible: (m) => !m.tutorial && m.hoursBudget >= 12 && !m.checkShift,
    apply(m) {
      m.hoursBudget = Math.max(7, m.hoursBudget - 2);
      m.tightDeadline = true;
    },
  },
];


function makeStackFromScenario(scenario, stageNum, tokenJitter = 0) {
  const blocks = (scenario.stackBlocks || []).map((b, i) => ({
    id: `s${stageNum}-b${i + 1}`,
    kind: b.kind || 'task',
    msgKey: `sc_${scenario.id}_b${i + 1}`,
    tokensK: Math.max(4, Math.round(b.tokensK)),
    noise: Boolean(b.noise),
    jargon: Boolean(b.jargon),
    ephemeral: true,
    compacted: false,
    clarified: false,
  }));

  if (tokenJitter !== 0 && blocks.length > 0) {
    const currentSum = blocks.reduce((acc, b) => acc + b.tokensK, 0);
    const targetSum = clamp(currentSum + tokenJitter, 8, 122);
    const diff = targetSum - currentSum;
    const target = blocks.find((b) => b.noise) || blocks[0];
    target.tokensK = Math.max(4, target.tokensK + diff);
  }
  return blocks;
}

/**
 * Pick a scenario for a given stage slot.
 * - First campaign run (`campaignRunCount === 0 && !variedEnv`): always picks `slot.curatedScenarioId`.
 * - Repeat runs or `variedEnv`: shuffles from matching archetype pool, avoiding `recentScenarios`.
 */
export function pickScenarioForSlot(slot, random, {
  campaignRunCount = 0,
  variedEnv = false,
  recentScenarios = [],
  usedInRun = new Set(),
} = {}) {
  const candidates = SCENARIO_POOL.filter((sc) => sc.archetype === slot.archetype);
  if (campaignRunCount === 0 && !variedEnv) {
    return candidates.find((sc) => sc.id === slot.curatedScenarioId) || candidates[0];
  }
  const recentSet = new Set(recentScenarios || []);
  let fresh = candidates.filter((sc) => !recentSet.has(sc.id) && !usedInRun.has(sc.id));
  if (fresh.length === 0) fresh = candidates.filter((sc) => !usedInRun.has(sc.id));
  if (fresh.length === 0) fresh = candidates;
  const idx = Math.floor(random() * fresh.length);
  return fresh[idx] || candidates[0];
}

/**
 * Build a complete playable Mission object from a slot + scenario + optional complications.
 */
export function buildScenarioStage(slot, scenario, tierCfg, random, {
  campaignRunCount = 0,
  variedEnv = false,
  jitter = 0,
  maxStackCap = 124,
  maxComplications = 2,
} = {}) {
  const f = { ...(slot.flags || {}), ...(scenario.flags || {}) };
  const isOffRepo = Boolean(scenario.offRepo || f.offRepo);
  if (isOffRepo) {
    f.backlogChaos = false;
    f.mudDebt = false;
    f.bugActive = false;
    f.epicScale = false;
    f.uiFog = false;
    f.humanWall = false;
    f.handoffExternal = false;
  }
  const wayfinderCfg = !isOffRepo && scenario.wayfinder
    ? (() => {
      let manualIdx = 0;
      return {
        destination: slot.wayfinderDestination || scenario.wayfinder.destination || 'spec',
        tickets: (scenario.wayfinder.tickets || []).map((tk) => {
          const tKey = tk.titleKey || (() => {
            manualIdx += 1;
            return `sc_${scenario.id}_wf_${manualIdx}`;
          })();
          return {
            id: tk.id,
            type: tk.type || 'task',
            titleKey: tKey,
            outcomeKey: tk.outcomeKey || `${tKey}_out`,
            ...(tk.fogId ? { fogId: tk.fogId } : {}),
          };
        }),
        fogOfWar: (scenario.wayfinder.fogOfWar || []).map((fg) => ({
          id: fg.id,
          titleKey: fg.titleKey,
          hoursSaved: fg.hoursSaved ?? 1,
        })),
        outOfScope: (scenario.wayfinder.outOfScope || []).map((oo) => ({
          id: oo.id,
          titleKey: oo.titleKey,
        })),
      };
    })()
    : (!isOffRepo && f.epicScale
      ? {
          destination: slot.wayfinderDestination || 'spec',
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
        }
      : null);

  const isMultiTicket = isOffRepo
    ? false
    : Boolean(wayfinderCfg && wayfinderCfg.destination === 'inplace' ? false : slot.multiTicket);
  const needsGrill = isOffRepo ? true : Boolean(slot.needsGrill);
  const ticketsTotal = isMultiTicket ? 2 : 1;
  const startStack = makeStackFromScenario(scenario, slot.num, jitter);
  const startTokens = startStack.reduce((sum, b) => sum + b.tokensK, 0);
  const isKnownCampaignSlot = STAGE_SLOTS.some((s) => s.id === slot.id);
  const resolvedDayKey = slot.dayKey || (isKnownCampaignSlot ? `slot_${slot.id}_day` : null);

  let baseHours = (isOffRepo && Number.isFinite(scenario.hoursBudget))
    ? scenario.hoursBudget
    : (isOffRepo ? 5 : slot.hoursBudget);
  if (!isOffRepo && slot.archetype === 'wayfinder_epic' && wayfinderCfg && wayfinderCfg.destination === 'inplace' && !slot.wayfinderDestination) {
    baseHours = 8;
  }
  if (!isOffRepo && slot.archetype === 'human_blockers' && f.handoffExternal) {
    baseHours = 8;
  }
  const resolvedHours = baseHours + (tierCfg.extraHours ?? tierCfg.extraTurns ?? 0);
  const forcedSpecFromInplace = Boolean(
    scenario.wayfinder
    && scenario.wayfinder.destination === 'inplace'
    && wayfinderCfg
    && wayfinderCfg.destination === 'spec',
  );
  const inplaceToSpecIntro = forcedSpecFromInplace
    ? ({
      'auth-multitenant-map': {
        textKey: 'sc_auth-multitenant-map_mission_spec',
        barkKey: 'sc_auth-multitenant-map_bark_spec',
      },
      'wh-federation-map-rare': {
        textKey: 'sc_wh-federation-map-rare_mission_spec',
      },
      'db-zero-downtime-map': {
        textKey: 'sc_db-zero-downtime-map_mission_spec',
      },
    }[scenario.id] || null)
    : null;
  const mission = {
    num: slot.num,
    kind: slot.id,
    legacyId: slot.legacyId,
    archetype: slot.archetype,
    scenarioId: scenario.id,
    domain: scenario.domain,
    domainLabelKey: `domain_${scenario.domain}`,
    titleKey: `sc_${scenario.id}_title`,
    act: slot.act,
    ...(resolvedDayKey ? { dayKey: resolvedDayKey, ...(slot.dayParams && Object.keys(slot.dayParams).length ? { dayParams: clone(slot.dayParams) } : {}) } : { day: slot.day }),
    beat: slot.beat,
    difficulty: slot.difficulty,
    tutorial: Boolean(slot.tutorial && campaignRunCount === 0 && !variedEnv),
    checkShift: Boolean(slot.checkShift),
    directHintsUsed: 0,
    offRepo: isOffRepo,
    multiTicket: isMultiTicket,
    needsGrill,
    bugOnly: isOffRepo ? false : Boolean(slot.bugOnly),
    publishPr: isOffRepo ? false : Boolean(slot.publishPr),
    stripBefore: slot.stripBefore || null,
    glossaryChoiceId: scenario.glossaryChoiceId || null,
    intro: {
      speaker: scenario.speaker,
      emotion: scenario.emotion,
      textKey: (inplaceToSpecIntro && inplaceToSpecIntro.textKey) || `sc_${scenario.id}_mission`,
      barkKey: (inplaceToSpecIntro && inplaceToSpecIntro.barkKey) || `sc_${scenario.id}_bark`,
    },
    hoursBudget: resolvedHours,
    turnBudget: resolvedHours,
    startTokens,
    startStack,
    complications: [],
    denisDecoy: scenario.denisDecoy || null,
    archCandidateTitleKey: scenario.hasArchCandidate ? `sc_${scenario.id}_arch` : 'shelf_arch_candidate_default',
    wayfinderConfig: wayfinderCfg ? clone(wayfinderCfg) : null,

    jargonFog: Boolean(f.jargonFog),
    backlogChaos: Boolean(f.backlogChaos),
    mudDebt: Boolean(f.mudDebt),
    bugActive: Boolean(f.bugActive),
    externalUnknown: Boolean(f.externalUnknown),
    stakeholderBlocked: Boolean(f.stakeholderBlocked),
    epicScale: Boolean(f.epicScale),
    uiFog: Boolean(f.uiFog),
    humanWall: Boolean(f.humanWall),
    handoffExternal: Boolean(f.handoffExternal),

    jargonCleared: !f.jargonFog,
    triaged: !f.backlogChaos,
    archSurveyed: false,
    archPlanned: false,
    archRefactored: !f.mudDebt,
    archCleaned: !f.mudDebt,
    handoffExternalDone: !f.handoffExternal,
    bugFixed: !f.bugActive,
    redLoopBuilt: !f.bugActive,
    researched: !f.externalUnknown,
    questionnaireDone: !f.stakeholderBlocked,
    wayfound: !f.epicScale,
    wayfinderJustWorkedInWindow: false,
    grilled: !needsGrill,
    grillSource: !needsGrill ? 'none' : null,
    handoffReady: false,
    prototyped: !f.uiFog,
    prototypeReturned: !f.uiFog,
    specDone: !isMultiTicket,
    specCompacted: false,
    ticketsDone: !isMultiTicket,
    ticketsTotal,
    ticketsRemaining: ticketsTotal,
    planningInWindow: false,
    implementDirtyInWindow: false,
    windowCompacted: false,
    subagentReviewed: false,
    reviewBouncedOnce: false,
    wizardDone: !f.humanWall,
    prMerged: false,
    retroWindow: false,
    retroCleared: false,
    retroChoices: [],
    trailEffects: [],
    midEventsFired: [],
    pendingReviewChoice: null,
    activeMidEvent: null,
    tutorialShieldUsed: false,
    tutorialShieldedNotices: [],
    cascade: [],
  };

  // Layer 2: Combinatorial complications on repeat runs / variedEnv (1–2 compatible complications)
  if ((campaignRunCount > 0 || variedEnv) && !mission.tutorial && slot.num >= 3) {
    const eligible = COMPLICATIONS.filter((c) => slot.num >= c.minStage && c.compatible(mission));
    if (eligible.length > 0) {
      const count = Math.min(maxComplications, slot.num >= 7 && random() < 0.45 ? 2 : 1);
      const pool = eligible.slice();
      for (let i = 0; i < count && pool.length > 0; i++) {
        const pickIdx = Math.floor(random() * pool.length);
        const comp = pool.splice(pickIdx, 1)[0];
        if (comp.compatible(mission)) {
          comp.apply(mission);
          mission.complications.push({ id: comp.id, labelKey: `comp_${comp.id}_label` });
        }
      }
      const totalK = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      if (totalK > maxStackCap) {
        const excess = totalK - maxStackCap;
        const noisy = mission.startStack.find((b) => b.noise) || mission.startStack[0];
        if (noisy) noisy.tokensK = Math.max(6, noisy.tokensK - excess);
      }
      mission.startTokens = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      mission.turnBudget = mission.hoursBudget;
    }
  }

  return mission;
}


export function buildCampaignQueue(tierCfg, random, {
  campaignRunCount = 0,
  recentScenarios = [],
  replaySameProject = false,
  rotateFinale = false,
} = {}) {
  const usedInRun = new Set();
  return CAMPAIGN_STAGE_SLOTS.slice(0, tierCfg.totalStages).map((slot) => {
    const scenario = pickCampaignScenarioForSlot(slot, random, {
      campaignRunCount,
      variedEnv: false,
      recentScenarios,
      usedInRun,
      replaySameProject,
      rotateFinale,
    });
    usedInRun.add(scenario.id);
    return buildCampaignStage(slot, scenario, tierCfg, random, {
      campaignRunCount,
      variedEnv: false,
    });
  });
}

export function buildVariedEnvQueue(tierCfg, random, { recentScenarios = [] } = {}) {
  const usedInRun = new Set();
  return CAMPAIGN_STAGE_SLOTS.slice(0, tierCfg.totalStages).map((slot) => {
    const scenario = pickCampaignScenarioForSlot(slot, random, {
      campaignRunCount: 1,
      variedEnv: true,
      recentScenarios,
      usedInRun,
      rotateFinale: true,
    });
    usedInRun.add(scenario.id);
    return buildCampaignStage(slot, scenario, tierCfg, random, {
      campaignRunCount: 1,
      variedEnv: true,
    });
  });
}

function toEpilogueDescriptor(base, { noTornado = false } = {}) {
  return {
    id: base.id,
    speaker: base.speaker,
    emotion: base.emotion,
    titleKey: `epilogue_${base.id}_title`,
    badgeKey: `epilogue_${base.id}_badge`,
    summaryKey: noTornado && base.summaryNoTornado
      ? `epilogue_${base.id}_summary_no_tornado`
      : `epilogue_${base.id}_summary`,
    barkKey: `epilogue_${base.id}_bark`,
  };
}

/**
 * Compute reactive victory epilogue archetype based on the week's play style.
 * IDs: 'architect' | 'night_sprinter' | 'adrenaline_firefighter' | 'king_of_duct_tape'.
 */
export function computeEpilogueArchetype(S) {
  const trail = (S && S.trail) || {};
  const shelf = (S && S.shelf) || {};
  const isShipWeekV2 = Boolean(S && S.mode === 'campaign');

  if (isShipWeekV2) {
    const stageRetries = Number((S && S.stageRetries) || 0);
    const releaseOutcome = S && S.mission && S.mission.release && S.mission.release.decision
      ? S.mission.release.decision.outcome
      : null;
    const localAccessDebt = Boolean(
      releaseOutcome === 'debt'
      || (S && S.project && S.project.access && S.project.access.policy === 'local'),
    );
    const releaseStopped = releaseOutcome === 'stopped';
    if ((trail.tornadoHits || 0) >= 1 || (trail.reviewBounces || 0) >= 2 || stageRetries >= 2) {
      return toEpilogueDescriptor(EPILOGUE_ARCHETYPES.adrenaline_firefighter, {
        noTornado: (trail.tornadoHits || 0) === 0,
      });
    }
    if (
      Boolean(shelf.glossary)
      && (trail.unresolvedDebt || 0) === 0
      && !localAccessDebt
      && !releaseStopped
      && (trail.riskBuilds || 0) === 0
      && (trail.tornadoHits || 0) === 0
      && (trail.reviewBounces || 0) === 0
      && stageRetries === 0
    ) {
      return toEpilogueDescriptor(EPILOGUE_ARCHETYPES.architect);
    }
    return toEpilogueDescriptor(EPILOGUE_ARCHETYPES.night_sprinter);
  }

  const health = S.repoHealth ?? S.stability ?? 0;

  if ((trail.denisHacksUsed || 0) >= 2) {
    return toEpilogueDescriptor(EPILOGUE_ARCHETYPES.king_of_duct_tape);
  }

  if ((trail.tornadoHits || 0) >= 1 || health < 65 || (trail.reviewBounces || 0) >= 2) {
    return toEpilogueDescriptor(EPILOGUE_ARCHETYPES.adrenaline_firefighter, {
      noTornado: (trail.tornadoHits || 0) === 0,
    });
  }

  if (
    (trail.denisHacksUsed || 0) === 0
    && (trail.reviewPushes || 0) === 0
    && shelf.glossary
    && (trail.unresolvedDebt || 0) === 0
    && health >= 85
    && (trail.riskBuilds || 0) === 0
  ) {
    return toEpilogueDescriptor(EPILOGUE_ARCHETYPES.architect);
  }

  if (
    (trail.riskBuilds || 0) >= 1
    || (trail.grillMeUsed || 0) >= 1
    || (trail.denisHacksUsed || 0) === 1
    || (trail.parallelBuilds || 0) >= 2
  ) {
    return toEpilogueDescriptor(EPILOGUE_ARCHETYPES.night_sprinter);
  }

  return toEpilogueDescriptor(EPILOGUE_ARCHETYPES.architect);
}

// =========================================================================
// Ship Week v2 (ADR 0010): Isolated Campaign Stage Slots & Builder
// Existing STAGE_SLOTS, SCENARIO_POOL, COMPLICATIONS, and buildScenarioStage
// remain untouched for roguelite_v1 (Free Run, Overtime, Daily Grill, Duels v2).
// =========================================================================

export const CAMPAIGN_STAGE_SLOTS = [
  {
    num: 1,
    id: 'act1_monday_setup',
    legacyId: 'lvl-01-setup',
    archetype: 'core_feature_opening',
    curatedScenarioId: 'pay-checkout-setup',
    act: 1,
    day: 'Понедельник, утро',
    beat: 'opening',
    difficulty: 1,
    tutorial: true,
    multiTicket: true,
    needsGrill: true,
    publishPr: true,
    startTokens: 24,
    hoursBudget: 12,
    stripBefore: 'strip_act1_open',
    dilemmas: [],
    flags: {},
    startBlocks: [
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['grill', 'setup', 'to-spec'],
      planning: ['to-spec', 'to-tickets', 'clear'],
      night: ['implement', 'clear', 'to-spec'],
    },
  },
  {
    num: 2,
    id: 'act1_monday_triage',
    legacyId: 'lvl-02-triage',
    archetype: 'triage_onramp',
    curatedScenarioId: 'wh-storm-triage',
    act: 1,
    day: 'Понедельник, вечер',
    beat: 'onramps',
    difficulty: 2,
    tutorial: false,
    multiTicket: true,
    preloadedOwnTicket: true,
    denisDecoy: 'triage-own-tickets',
    needsGrill: false,
    publishPr: false,
    startTokens: 26,
    hoursBudget: 7,
    stripBefore: null,
    dilemmas: [],
    flags: { backlogChaos: true },
    startBlocks: [
      { kind: 'logs', tokensK: 16, noise: true, jargon: false },
      { kind: 'task', tokensK: 10, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['triage', 'implement', 'clear'],
      night: ['implement', 'clear', 'triage'],
    },
  },
  {
    num: 3,
    id: 'act1_tuesday_bug',
    legacyId: 'lvl-03-bug',
    archetype: 'bug_full_cycle',
    curatedScenarioId: 'wh-flaky-bug',
    act: 1,
    day: 'Вторник',
    beat: 'onramps',
    difficulty: 2,
    tutorial: false,
    multiTicket: false,
    needsGrill: false,
    bugOnly: true,
    diagnoseStepTokens: 18,
    publishPr: false,
    startTokens: 86,
    hoursBudget: 6,
    stripBefore: null,
    dilemmas: [],
    flags: { bugActive: true },
    startBlocks: [
      { kind: 'logs', tokensK: 56, noise: true, jargon: false },
      { kind: 'task', tokensK: 30, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['subagent', 'diagnose', 'clear'],
      step2: ['diagnose', 'clear', 'implement'],
    },
  },
  {
    num: 4,
    id: 'act2_wednesday_prototype',
    legacyId: 'lvl-04-ui-fog',
    archetype: 'prototype_and_risk_zone',
    curatedScenarioId: 'cart-oneclick-ui',
    act: 2,
    day: 'Среда, утро',
    beat: 'detours',
    difficulty: 3,
    tutorial: false,
    multiTicket: true,
    needsGrill: true,
    publishPr: true,
    startTokens: 96,
    hoursBudget: 13,
    stripBefore: 'strip_act2_shift',
    focusCap: 4,
    newSymptom: 'uiFog',
    dilemmas: ['D2'],
    flags: { uiFog: true },
    startBlocks: [
      { kind: 'logs', tokensK: 48, noise: true, jargon: false },
      { kind: 'logs', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['handoff', 'prototype', 'grill', 'clear'],
      planning: ['grill', 'to-spec', 'to-tickets', 'clear'],
      night: ['implement', 'implement-spec', 'clear', 'to-spec'],
    },
  },
  {
    num: 5,
    id: 'act2_wednesday_research',
    legacyId: 'lvl-05-research',
    archetype: 'research_and_jargon',
    curatedScenarioId: 'lena-pitch-offrepo',
    fixedScenarioId: 'lena-pitch-offrepo',
    act: 2,
    day: 'Среда, вечер',
    beat: 'detours',
    difficulty: 3,
    tutorial: false,
    offRepo: true,
    multiTicket: false,
    needsGrill: true,
    publishPr: false,
    startTokens: 80,
    hoursBudget: 5,
    stripBefore: null,
    focusCap: 4,
    newSymptom: 'jargonFog',
    dilemmas: ['D1'],
    flags: { offRepo: true, jargonFog: true },
    startBlocks: [
      { kind: 'logs', tokensK: 30, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 22, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['wait-what', 'grill-me', 'grill', 'clear'],
    },
  },
  {
    num: 6,
    id: 'act2_thursday_debt',
    legacyId: 'lvl-06-mud',
    archetype: 'arch_debt_dilemma',
    curatedScenarioId: 'auth-middleware-debt',
    anchorProjectScenarioId: 'auth-middleware-debt',
    act: 2,
    day: 'Четверг, утро',
    beat: 'debt',
    difficulty: 3,
    tutorial: false,
    multiTicket: false,
    needsGrill: false,
    publishPr: false,
    startTokens: 76,
    hoursBudget: 8,
    stripBefore: null,
    focusCap: 4,
    newSymptom: 'externalUnknown',
    dilemmas: ['D3'],
    flags: { mudDebt: true, externalUnknown: true },
    startBlocks: [
      { kind: 'task', tokensK: 42, noise: false, jargon: false },
      { kind: 'task', tokensK: 34, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['research', 'arch', 'implement', 'clear'],
      planning: ['grill', 'compact', 'clear', 'implement'],
      night: ['implement', 'clear', 'compact', 'arch'],
    },
  },
  {
    num: 7,
    id: 'act3_thursday_wayfinder',
    legacyId: 'lvl-07-wayfinder',
    archetype: 'wayfinder_epic',
    curatedScenarioId: 'db-zero-downtime-map',
    act: 3,
    day: 'Четверг, день',
    beat: 'climax',
    difficulty: 4,
    tutorial: false,
    multiTicket: false,
    needsGrill: false,
    publishPr: true,
    wayfinderDestination: 'inplace',
    startTokens: 76,
    hoursBudget: 8,
    stripBefore: 'strip_act3_wayfinder',
    focusCap: 5,
    dilemmas: ['D2'],
    flags: { epicScale: true },
    startBlocks: [
      { kind: 'logs', tokensK: 42, noise: true, jargon: false },
      { kind: 'task', tokensK: 34, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['wayfinder', 'to-spec', 'subagent', 'compact', 'clear'],
      night: ['implement', 'to-spec', 'clear', 'compact', 'subagent'],
    },
  },
  {
    num: 8,
    id: 'act3_thursday_human_wall',
    legacyId: 'lvl-08-human-wall',
    archetype: 'human_blockers',
    curatedScenarioId: 'ana-oauth-wall',
    act: 3,
    day: 'Четверг, вечер',
    beat: 'combinations',
    difficulty: 4,
    tutorial: false,
    multiTicket: false,
    needsGrill: true,
    publishPr: true,
    startTokens: 78,
    hoursBudget: 8,
    stripBefore: null,
    focusCap: 5,
    dilemmas: ['D1', 'D2'],
    flags: { stakeholderBlocked: true, humanWall: true, handoffExternal: true },
    startBlocks: [
      { kind: 'logs', tokensK: 48, noise: true, jargon: false },
      { kind: 'task', tokensK: 30, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['questionnaire', 'wizard', 'handoff', 'wayfinder', 'clear'],
      planning: ['grill', 'grill-me', 'handoff', 'compact', 'clear'],
      night: ['implement', 'clear', 'compact', 'wizard'],
    },
  },
  {
    num: 9,
    id: 'act3_friday_nightshift',
    legacyId: 'lvl-09-nightshift',
    archetype: 'night_shift_choice',
    curatedScenarioId: 'pay-nightshift-pack',
    act: 3,
    day: 'Пятница, день',
    beat: 'combinations',
    difficulty: 4,
    tutorial: false,
    checkShift: true,
    multiTicket: true,
    needsGrill: true,
    publishPr: false,
    startTokens: 98,
    hoursBudget: 12,
    stripBefore: null,
    focusCap: 5,
    dilemmas: ['D2', 'D4'],
    flags: { jargonFog: true },
    startBlocks: [
      { kind: 'logs', tokensK: 64, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 18, noise: true, jargon: true },
      { kind: 'task', tokensK: 16, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['wait-what', 'subagent', 'compact', 'grill', 'clear'],
      planning: ['grill', 'to-spec', 'to-tickets', 'subagent', 'clear'],
      night: ['implement-spec', 'implement', 'subagent', 'clear', 'compact'],
    },
  },
  {
    num: 10,
    id: 'act3_friday_boss',
    legacyId: 'lvl-10-boss',
    archetype: 'friday_boss_climax',
    curatedScenarioId: 'pay-friday-boss',
    anchorProjectScenarioId: 'pay-friday-boss',
    act: 3,
    day: 'Пятница, вечер · Релиз',
    beat: 'climax',
    difficulty: 5,
    tutorial: false,
    multiTicket: true,
    needsGrill: false,
    publishPr: true,
    wayfinderDestination: 'spec',
    startTokens: 96,
    hoursBudget: 19,
    stripBefore: 'strip_friday_boss',
    focusCap: 5,
    milestones: ['gather_inputs', 'resolve_branches_and_prototype', 'ship_pr_to_prod'],
    dilemmas: ['D1', 'D2', 'D3', 'D4'],
    flags: {
      jargonFog: true,
      externalUnknown: true,
      stakeholderBlocked: true,
      epicScale: true,
      uiFog: true,
      humanWall: true,
    },
    startBlocks: [
      { kind: 'logs', tokensK: 44, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    focusPhases: {
      milestone_1: ['wait-what', 'research', 'questionnaire', 'subagent', 'clear'],
      milestone_2: ['wayfinder', 'handoff', 'prototype', 'clear', 'compact'],
      milestone_3: ['to-spec', 'to-tickets', 'wizard', 'implement-spec', 'clear'],
      night: ['implement-spec', 'implement', 'clear', 'compact'],
    },
  },
];

// Compact per-scenario text overrides ONLY where rotated scenarios need localized
// labels for slot-normalized blocks not matched 1:1 in SCENARIO_POOL.
export const CAMPAIGN_SCENARIO_TEXT_OVERRIDES = {
  'lena-pitch-offrepo': {
    missionKey: 'sc_lena-pitch-offrepo_v2_mission',
    barkKey: 'sc_lena-pitch-offrepo_v2_bark',
  },
  'pay-split-proto': {
    blocks: {
      0: { msgKey: 'sc_pay-split-proto_v2_b1' },
      1: { msgKey: 'sc_pay-split-proto_v2_b2' },
      2: { msgKey: 'sc_pay-split-proto_v2_b3' },
    },
  },
};

function buildCampaignStartStack(slot, scenario, random, { variedEnv = false } = {}) {
  const sourceBlocks = Array.isArray(scenario.stackBlocks) ? scenario.stackBlocks : [];
  const usedSourceIdx = new Set();
  const overrides = (CAMPAIGN_SCENARIO_TEXT_OVERRIDES[scenario.id] && CAMPAIGN_SCENARIO_TEXT_OVERRIDES[scenario.id].blocks) || null;

  const findMatchingBlockIdx = (spec) => {
    const matcher = (b) => Boolean(b.jargon) === Boolean(spec.jargon) && Boolean(b.noise) === Boolean(spec.noise);
    for (let i = 0; i < sourceBlocks.length; i += 1) {
      if (!usedSourceIdx.has(i) && matcher(sourceBlocks[i])) return i;
    }
    for (let i = 0; i < sourceBlocks.length; i += 1) {
      if (!usedSourceIdx.has(i)) return i;
    }
    return -1;
  };

  const blocks = (slot.startBlocks || []).map((spec, idx) => {
    const srcIdx = findMatchingBlockIdx(spec);
    if (srcIdx >= 0) usedSourceIdx.add(srcIdx);
    const override = overrides && overrides[idx];
    const msgKey = override && override.msgKey
      ? override.msgKey
      : (srcIdx >= 0 ? `sc_${scenario.id}_b${srcIdx + 1}` : null);
    return {
      id: `s${slot.num}-b${idx + 1}`,
      kind: spec.kind || 'task',
      ...(msgKey ? { msgKey } : { label: `Block ${idx + 1}` }),
      tokensK: Math.max(4, Math.round(spec.tokensK)),
      noise: Boolean(spec.noise),
      jargon: Boolean(spec.jargon),
      ephemeral: true,
      compacted: false,
      clarified: false,
    };
  });

  // Token jitter is strictly 0k in Ship Week; bounded safe jitter applies ONLY in headless VariedEnv.
  if (variedEnv && blocks.length > 0 && typeof random === 'function') {
    if (slot.num === 6) {
      const delta = Math.floor(random() * 5) - 2; // [-2k, +2k] -> 74..78k
      blocks[0].tokensK = Math.max(4, blocks[0].tokensK + delta);
    } else {
      const target = blocks.find((b) => b.noise && !b.jargon);
      if (target) {
        const delta = -Math.floor(random() * 5); // [-4k, 0k]
        target.tokensK = Math.max(4, target.tokensK + delta);
      }
    }
  }
  return blocks;
}

export function pickCampaignScenarioForSlot(slot, random, opts = {}) {
  if (slot && slot.fixedScenarioId) {
    return SCENARIO_POOL.find((sc) => sc.id === slot.fixedScenarioId) || SCENARIO_POOL[0];
  }
  if (opts && opts.replaySameProject && slot && slot.curatedScenarioId) {
    return SCENARIO_POOL.find((sc) => sc.id === slot.curatedScenarioId) || SCENARIO_POOL[0];
  }
  if (
    slot
    && slot.anchorProjectScenarioId
    && !(opts && (opts.variedEnv || opts.rotateFinale))
  ) {
    return SCENARIO_POOL.find((sc) => sc.id === slot.anchorProjectScenarioId) || SCENARIO_POOL[0];
  }
  return pickScenarioForSlot(slot, random, opts);
}

/**
 * Build a ship_week_v2 campaign/env mission from CAMPAIGN_STAGE_SLOTS + SCENARIO_POOL.
 * Applies slot mechanical invariants uniformly to any rotated scenario with 0 COMPLICATIONS
 * and 0k jitter in campaign (bounded safe jitter in variedEnv only).
 */
export function buildCampaignStage(slot, scenario, tierCfg, random, {
  campaignRunCount = 0,
  variedEnv = false,
} = {}) {
  const effectiveScenario = slot.fixedScenarioId
    ? (SCENARIO_POOL.find((sc) => sc.id === slot.fixedScenarioId) || scenario)
    : scenario;

  const base = buildScenarioStage(slot, effectiveScenario, tierCfg || { extraHours: 0 }, random || (() => 0.5), {
    campaignRunCount: 0,
    variedEnv: false,
    jitter: 0,
    maxComplications: 0,
  });

  const isOffRepo = Boolean(slot.offRepo);
  const f = { ...(slot.flags || {}) };
  if (isOffRepo) {
    f.backlogChaos = false;
    f.mudDebt = false;
    f.bugActive = false;
    f.externalUnknown = false;
    f.stakeholderBlocked = false;
    f.epicScale = false;
    f.uiFog = false;
    f.humanWall = false;
    f.handoffExternal = false;
  }

  const startStack = buildCampaignStartStack(slot, effectiveScenario, random, { variedEnv });
  const startTokens = startStack.reduce((sum, b) => sum + b.tokensK, 0);
  const resolvedHours = slot.hoursBudget + ((tierCfg && (tierCfg.extraHours ?? tierCfg.extraTurns)) || 0);
  const isMultiTicket = isOffRepo ? false : Boolean(slot.multiTicket);
  const ticketsTotal = isMultiTicket ? 2 : 1;

  base.tutorial = Boolean(slot.tutorial && campaignRunCount === 0 && !variedEnv);
  base.offRepo = isOffRepo;
  base.multiTicket = isMultiTicket;
  base.needsGrill = isOffRepo ? true : Boolean(slot.needsGrill);
  base.bugOnly = isOffRepo ? false : Boolean(slot.bugOnly);
  base.publishPr = isOffRepo ? false : Boolean(slot.publishPr);
  base.preloadedOwnTicket = Boolean(slot.preloadedOwnTicket);
  base.diagnoseStepTokens = Number.isFinite(slot.diagnoseStepTokens) ? slot.diagnoseStepTokens : null;
  base.diagnoseRedTestReady = false;
  base.nightSubagentChecked = false;
  base.glossaryFixTurnShift = 0;
  base.noisySpec = false;
  base.newSymptom = slot.newSymptom || null;
  base.focusCap = Number.isFinite(slot.focusCap) ? slot.focusCap : 3;
  base.focusPhases = slot.focusPhases ? clone(slot.focusPhases) : null;
  base.milestones = Array.isArray(slot.milestones) ? slot.milestones.slice() : null;
  base.denisDecoy = slot.denisDecoy || effectiveScenario.denisDecoy || null;

  base.hoursBudget = resolvedHours;
  base.turnBudget = resolvedHours;
  base.startStack = startStack;
  base.startTokens = startTokens;
  base.complications = [];

  base.jargonFog = Boolean(f.jargonFog);
  base.backlogChaos = Boolean(f.backlogChaos);
  base.mudDebt = Boolean(f.mudDebt);
  base.bugActive = Boolean(f.bugActive);
  base.externalUnknown = Boolean(f.externalUnknown);
  base.stakeholderBlocked = Boolean(f.stakeholderBlocked);
  base.epicScale = Boolean(f.epicScale);
  base.uiFog = Boolean(f.uiFog);
  base.humanWall = Boolean(f.humanWall);
  base.handoffExternal = Boolean(f.handoffExternal);

  base.jargonCleared = !base.jargonFog;
  base.triaged = !base.backlogChaos;
  base.archRefactored = !base.mudDebt;
  base.archCleaned = !base.mudDebt;
  base.handoffExternalDone = !base.handoffExternal;
  base.bugFixed = !base.bugActive;
  base.redLoopBuilt = !base.bugActive;
  base.researched = !base.externalUnknown;
  base.questionnaireDone = !base.stakeholderBlocked;
  base.wayfound = !base.epicScale;
  base.grilled = !base.needsGrill;
  base.grillSource = !base.needsGrill ? 'none' : null;
  base.prototyped = !base.uiFog;
  base.prototypeReturned = !base.uiFog;
  base.specDone = base.preloadedOwnTicket ? true : !isMultiTicket;
  base.ticketsDone = base.preloadedOwnTicket ? true : !isMultiTicket;
  base.ticketsTotal = ticketsTotal;
  base.ticketsRemaining = ticketsTotal;
  base.wizardDone = !base.humanWall;

  if (base.wayfinderConfig && slot.wayfinderDestination) {
    base.wayfinderConfig.destination = slot.wayfinderDestination;
  }
  const textOverride = CAMPAIGN_SCENARIO_TEXT_OVERRIDES[effectiveScenario.id];
  if (textOverride && base.intro) {
    if (textOverride.missionKey) base.intro.textKey = textOverride.missionKey;
    if (textOverride.barkKey) base.intro.barkKey = textOverride.barkKey;
  }

  return base;
}


export default {
  DOMAINS,
  CAST_EMOTIONS,
  ACTS,
  COMIC_STRIPS,
  EPILOGUE_ARCHETYPES,
  EPILOGUE_TEAM_FATES,
  PERSONAS,
  TROPHIES,
  STAGE_SLOTS,
  CAMPAIGN_STAGE_SLOTS,
  CAMPAIGN_SCENARIO_TEXT_OVERRIDES,
  SCENARIO_POOL,
  COMPLICATIONS,
  pickScenarioForSlot,
  pickCampaignScenarioForSlot,
  buildScenarioStage,
  buildCampaignStage,
  buildCampaignQueue,
  buildVariedEnvQueue,
  computeEpilogueArchetype,
};
