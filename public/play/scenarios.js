// 4-layer scenario deck & campaign generator for «Скилл-Гриль» (Skill Grill).
// Synchronized with design/levels.json, design/narrative.md, and design/art.md.
// Pure deterministic ES module (no DOM). Works in both browser and Node.

import { DEFAULT_LOCALE, ensureLocale, t as i18nT, getLocaleEntry } from './i18n/index.js';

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
    tradeoff: 'Старт на 85% Здоровья репо и постоянные +10% к риску /code-review [Стандарты].',
    retroSlots: 4,
    retroOptions: 2,
    hoursDelta: 1,
    startHealth: 85,
    startGlossary: false,
    startDebt: false,
    startChips: ['spec_fanout'],
    standardsRiskPenalty: 10,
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
    bonus: 'Старт с GLOSSARY.md + ADR + «Двойной /code-review», а /grill-with-docs стоит 1 ч.',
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
    bonus: '5 слотов защит /retro в Файлах репо и выбор из 3 защит в /retro.',
    tradeoff: 'Раздутый скоуп: +12k рабочего блока (не снимается Subagent) на старте каждого дня.',
    retroSlots: 5,
    retroOptions: 3,
    hoursDelta: 0,
    startHealth: 100,
    startGlossary: false,
    startDebt: false,
    startChips: [],
    startScopeBloatedK: 12,
    curseMult: 1,
  },
];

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
    title: 'Оплата подписки в два клика',
    speaker: 'lena',
    emotion: 'pitch',
    missionText: 'За смену подготовь оплату к проверке. В пятницу покажем её клиенту.',
    bark: 'Запустим оплату без хаоса!',
    stackBlocks: [
      { kind: 'task', label: 'Бриф оплаты от Лены', tokensK: 12, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-passkey-setup',
    archetype: 'core_feature_opening',
    domain: 'auth',
    title: 'Вход по passkey без паролей',
    speaker: 'lena',
    emotion: 'pitch',
    missionText: 'Под вход по passkey открыли пустое репо — правил и границ задачи пока нет. К демо нужен готовый PR.',
    bark: 'Чистое репо — чистый старт!',
    stackBlocks: [
      { kind: 'task', label: 'ТЗ на вход по passkey', tokensK: 12, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'cart-promo-setup',
    archetype: 'core_feature_opening',
    domain: 'cart',
    title: 'Промокоды и пересчёт корзины',
    speaker: 'lena',
    emotion: 'pitch',
    missionText: 'Свежий сервис корзины ещё без правил, а условия промокодов плавают. Маркетинг ждёт PR к пятничному демо.',
    bark: 'Промокоды ждёт маркетинг!',
    stackBlocks: [
      { kind: 'task', label: 'Заявка на промокоды', tokensK: 12, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 2. triage_onramp (Stage 2) ---
  {
    id: 'wh-storm-triage',
    archetype: 'triage_onramp',
    domain: 'webhooks',
    title: 'Завал тикетов по вебхукам',
    speaker: 'denis',
    emotion: 'rush',
    missionText: 'В трекере 14 заявок о сбоях вебхуков. Разберись, какие из них Бот уже может взять в работу.',
    bark: 'Да бери верхний тикет, чего ждать!',
    stackBlocks: [
      { kind: 'logs', label: 'Сырой дамп 14 чужих задач', tokensK: 16, noise: true, jargon: false },
      { kind: 'task', label: 'Сбой доставки вебхуков', tokensK: 10, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'ana-events-triage',
    archetype: 'triage_onramp',
    domain: 'analytics',
    title: 'Хвост заявок по метрикам',
    speaker: 'lena',
    emotion: 'skeptic',
    missionText: 'Аналитики закидали трекер дублями и жалобами на воронки. Непонятно, что вообще готово к сборке.',
    bark: 'В трекере полная каша из дублей!',
    stackBlocks: [
      { kind: 'logs', label: 'Переписка по воронкам', tokensK: 16, noise: true, jargon: false },
      { kind: 'task', label: 'Сырой список событий', tokensK: 10, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'pay-refunds-triage',
    archetype: 'triage_onramp',
    domain: 'payments',
    title: 'Очередь тикетов на возвраты',
    speaker: 'denis',
    emotion: 'cocky',
    missionText: 'Поддержка накидала тикетов про возвраты без логов и шагов. Может, просто нажмём /implement наугад?',
    bark: 'Разберёмся по ходу в проде!',
    stackBlocks: [
      { kind: 'logs', label: 'Тикеты поддержки без шагов', tokensK: 16, noise: true, jargon: false },
      { kind: 'task', label: 'Возвраты по картам', tokensK: 10, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 3. bug_full_cycle (Stage 3) ---
  {
    id: 'wh-flaky-bug',
    archetype: 'bug_full_cycle',
    domain: 'webhooks',
    title: 'Плавающий сбой вебхуков',
    speaker: 'denis',
    emotion: 'panic',
    missionText: 'Примерно раз в пять отправок вебхук даёт сбой. Воспроизведи ошибку и исправь её в одном чате.',
    bark: 'У меня работало, а в проде пожар!',
    stackBlocks: [
      { kind: 'logs', label: 'Обрывки логов вебхуков', tokensK: 56, noise: true, jargon: false },
      { kind: 'task', label: 'Баг-репорт: тихий сбой', tokensK: 30, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-flaky-session',
    archetype: 'bug_full_cycle',
    domain: 'auth',
    title: 'Плавающий вылет сессии',
    speaker: 'denis',
    emotion: 'panic',
    missionText: 'Сессия вылетает раз в пять входов, а у меня тихо! Поймай воспроизводимый тест и закрой фикс в одном окне.',
    bark: 'Меня самого выкинуло из сессии!',
    stackBlocks: [
      { kind: 'logs', label: 'Трейсы авторизации', tokensK: 56, noise: true, jargon: false },
      { kind: 'task', label: 'Баг-репорт: вылет токена', tokensK: 30, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'db-deadlock-bug',
    archetype: 'bug_full_cycle',
    domain: 'db_migration',
    title: 'Случайный дедлок при записи',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Транзакция встаёт колом под нагрузкой, но локально не ловится. Не чини вслепую — поймай падающий тест!',
    bark: 'Дедлок прячется под нагрузкой!',
    stackBlocks: [
      { kind: 'logs', label: 'Снимки блокировок БД', tokensK: 56, noise: true, jargon: false },
      { kind: 'task', label: 'Падение ночного импорта', tokensK: 30, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 4. prototype_and_risk_zone (Stage 4) ---
  {
    id: 'cart-oneclick-ui',
    archetype: 'prototype_and_risk_zone',
    domain: 'cart',
    glossaryChoiceId: 'cart_coupon_replace',
    title: 'Выдвижная корзина и логика скидок',
    speaker: 'lena',
    emotion: 'skeptic',
    missionText: 'Основная ветка занята. Проверь смену купона в отдельной ветке и верни правило в проект.',
    bark: 'Надо пощупать живой макет!',
    stackBlocks: [
      { kind: 'logs', label: 'Заметки созвона по UI', tokensK: 48, noise: true, jargon: false },
      { kind: 'logs', label: 'Старые правки корзины', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', label: 'Сценарий выдвижной корзины', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'ana-filters-proto',
    archetype: 'prototype_and_risk_zone',
    domain: 'analytics',
    title: 'Конструктор фильтров дашборда',
    speaker: 'lena',
    emotion: 'pitch',
    missionText: 'Логика вложенных фильтров путает команду, а окно набито хвостами. Уведи проверку на черновую ветку.',
    bark: 'Проверь логику на черновой ветке!',
    stackBlocks: [
      { kind: 'logs', label: 'Скриншоты старого дашборда', tokensK: 54, noise: true, jargon: false },
      { kind: 'logs', label: 'История споров в треде', tokensK: 18, noise: true, jargon: false },
      { kind: 'task', label: 'Состояния фильтров', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'pay-split-proto',
    archetype: 'prototype_and_risk_zone',
    domain: 'payments',
    title: 'Разделение чека между картами',
    speaker: 'lena',
    emotion: 'skeptic',
    missionText: 'Экран сплит-оплаты и статусы возврата пока в тумане, а в Стеке тесно. Сначала проверь идею в песочнице.',
    bark: 'Сначала макет, потом спека!',
    stackBlocks: [
      { kind: 'logs', label: 'Черновик сценария сплита', tokensK: 14, noise: true, jargon: false },
      { kind: 'task', label: 'Логи тестовых чеков', tokensK: 42, noise: false, jargon: false },
      { kind: 'task', label: 'Логика частичной оплаты', tokensK: 40, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 5. research_and_jargon (Stage 5) ---
  {
    id: 'pay-3ds-research',
    archetype: 'research_and_jargon',
    domain: 'payments',
    title: 'API 3-D Secure v3 и жаргон Бота',
    speaker: 'lena',
    emotion: 'skeptic',
    missionText: 'Бот выдал «асинхронный оркестратор 3DS» и не знает новый API шлюза. Расшифруй заумь и разведай доку в фоне!',
    bark: 'Ни слова не понятно — и API чужой!',
    stackBlocks: [
      { kind: 'logs', label: 'История прошлого спринта', tokensK: 48, noise: true, jargon: false },
      { kind: 'jargon', label: 'Жаргонный отчёт Бота', tokensK: 32, noise: true, jargon: true },
      { kind: 'task', label: 'Интеграция 3DS v3', tokensK: 22, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'wh-signing-research',
    archetype: 'research_and_jargon',
    domain: 'webhooks',
    title: 'Подписи Ed25519 и заумь про DLQ',
    speaker: 'denis',
    emotion: 'panic',
    missionText: 'Бот несёт про «транзакционный дренаж DLQ поверх Ed25519»! Переведи по-человечески и разведай доку в фоне!',
    bark: 'Бот сыплет заумью — без доки завалит!',
    stackBlocks: [
      { kind: 'logs', label: 'Логи отклонённых вебхуков', tokensK: 52, noise: true, jargon: false },
      { kind: 'jargon', label: 'Заумь про дренаж DLQ', tokensK: 32, noise: true, jargon: true },
      { kind: 'task', label: 'Переход на подпись Ed25519', tokensK: 18, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'ana-warehouse-research',
    archetype: 'research_and_jargon',
    domain: 'analytics',
    title: 'Стриминг в ClickHouse и жаргон',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Бот сыплет птичьим языком про витрины и не знает новый протокол стриминга. Расчисти туман без перегрева.',
    bark: 'Выгрузка нужна к завтрашнему демо!',
    stackBlocks: [
      { kind: 'logs', label: 'Сырые батчи событий', tokensK: 14, noise: true, jargon: false },
      { kind: 'jargon', label: 'Птичий язык про регидрацию', tokensK: 32, noise: true, jargon: true },
      { kind: 'task', label: 'Коннектор стриминга', tokensK: 56, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'lena-pitch-offrepo',
    archetype: 'research_and_jargon',
    domain: 'analytics',
    offRepo: true,
    hoursBudget: 5,
    title: 'Питч плана для совета (вне репо)',
    speaker: 'lena',
    emotion: 'pitch',
    missionText: 'Кода нет — это питч для совета. Переведи жаргон про EBITDA, разведай рынок и прожарь план без репо.',
    bark: 'Кода нет — убери жаргон, изучи рынок и питч!',
    stackBlocks: [
      { kind: 'logs', label: 'Черновик слайдов и тезисов', tokensK: 30, noise: true, jargon: false },
      { kind: 'jargon', label: 'Жаргон про EBITDA и синергию', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', label: 'Питч плана для совета (вне репо)', tokensK: 22, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 6. arch_debt_dilemma (Stage 6) ---
  {
    id: 'auth-middleware-debt',
    archetype: 'arch_debt_dilemma',
    domain: 'auth',
    title: 'Ком грязи в проверках доступа',
    speaker: 'denis',
    emotion: 'rush',
    missionText: 'Права доступа проверяются в шести файлах. Добавим ещё одну проверку или соберём их в одном месте?',
    bark: 'Влепим enum ролей — никто не заметит!',
    stackBlocks: [
      { kind: 'logs', label: 'Клубок дублей проверок ролей', tokensK: 40, noise: true, jargon: false },
      { kind: 'task', label: 'Права гостевого доступа', tokensK: 26, noise: false, jargon: false },
    ],
    archCandidateTitle: 'Единый шлюз политик доступа',
    denisDecoy: null,
  },
  {
    id: 'db-legacy-monolith',
    archetype: 'arch_debt_dilemma',
    domain: 'db_migration',
    title: 'Клубок обёрток в слое миграций',
    speaker: 'denis',
    emotion: 'cocky',
    missionText: 'Слой БД — ком грязи из 12 обёрток. Можно пробить фичу прямо сверху… или сперва сделать обзор границ модулей?',
    bark: 'Прикрутим костыль — и домой!',
    stackBlocks: [
      { kind: 'logs', label: 'Клубок мелких обёрток БД', tokensK: 46, noise: true, jargon: false },
      { kind: 'task', label: 'Новая колонка биллинга', tokensK: 20, noise: false, jargon: false },
    ],
    archCandidateTitle: 'Глубокий модуль репозитория БД',
    denisDecoy: null,
  },
  {
    id: 'cart-spaghetti-debt',
    archetype: 'arch_debt_dilemma',
    domain: 'cart',
    title: 'Лапша расчёта скидок',
    speaker: 'denis',
    emotion: 'cocky',
    missionText: 'Скидки размазаны по шести файлам. Влепим новый if поверх — или реально пойдём в обзор и рефактор стыка?',
    bark: 'Шесть файлов, один if — и к обеду!',
    stackBlocks: [
      { kind: 'logs', label: 'Шесть пересекающихся утилит', tokensK: 14, noise: true, jargon: false },
      { kind: 'task', label: 'Комбо-скидка на набор', tokensK: 52, noise: false, jargon: false },
    ],
    archCandidateTitle: 'Единый движок прайсинга',
    denisDecoy: null,
  },

  // --- 7. wayfinder_epic (Stage 7) ---
  {
    id: 'db-zero-downtime-map',
    archetype: 'wayfinder_epic',
    domain: 'db_migration',
    title: 'Переезд биллинга без простоя',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Перенеси платежи в новую базу без остановки магазина. Составь карту вопросов. На каждый нужен свой чат.',
    bark: 'Простой биллинга нам не простят!',
    wayfinder: {
      destination: 'inplace',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'sc_db-zero-downtime-map_wf_res', title: 'Аудит индексов и блокировок ledger_v1' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Двойная запись vs теневая таблица' },
        { id: 'wf-2', type: 'task', title: 'Откат схемы без потери чеков' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'sc_db-zero-downtime-map_wf_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'sc_db-zero-downtime-map_wf_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Аудит таблиц биллинга', tokensK: 42, noise: true, jargon: false },
      { kind: 'task', label: 'Эпик переезда БД без простоя', tokensK: 34, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'pay-multicurrency-map',
    archetype: 'wayfinder_epic',
    domain: 'payments',
    title: 'Мультивалютный биллинг',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Выходим в три страны: курсы, налоги и возвраты сцеплены узлом. В одну спеку не влезет — сначала карта!',
    bark: 'Три валюты — это не один тикет!',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_payments_res', title: 'Аудит ставок и округлений провайдера' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Фиксация курса на момент чека' },
        { id: 'wf-2', type: 'task', title: 'Возвраты при скачке валюты' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_payments_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_payments_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Требования по трём странам', tokensK: 48, noise: true, jargon: false },
      { kind: 'task', label: 'Мультивалютный контур оплат', tokensK: 28, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-multitenant-map',
    archetype: 'wayfinder_epic',
    domain: 'auth',
    title: 'Разделение тенантов и SSO',
    speaker: 'lena',
    emotion: 'skeptic',
    missionText: 'Корпоративные клиенты ждут изоляцию и SSO — после карты сразу в код! Закрой обе развилки по одной за сессию.',
    bark: 'Без спеки быстрее — но держи карту!',
    wayfinder: {
      destination: 'inplace',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_auth_res', title: 'Аудит cookie-доменов и JWKS' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Изоляция ключей по тенантам' },
        { id: 'wf-2', type: 'task', title: 'Единый выход из всех сессий' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_auth_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_auth_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Схема доменов и кук', tokensK: 12, noise: true, jargon: false },
      { kind: 'task', label: 'Изоляция тенантов SSO', tokensK: 64, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 8. human_blockers (Stage 8) ---
  {
    id: 'ana-oauth-wall',
    archetype: 'human_blockers',
    domain: 'analytics',
    title: 'Спор по метрикам и ключи OAuth',
    speaker: 'lena',
    emotion: 'skeptic',
    missionText: 'Согласуй формулу оттока клиентов, запиши её в репо и передай коллеге. Получи ключи OAuth.',
    bark: 'Без ответов коллег и ключей встанем!',
    flags: { handoffExternal: true },
    stackBlocks: [
      { kind: 'logs', label: 'Ошибки 401 без client_secret', tokensK: 48, noise: true, jargon: false },
      { kind: 'task', label: 'Коннектор метрик + OAuth', tokensK: 30, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'wh-prod-secrets-wall',
    archetype: 'human_blockers',
    domain: 'webhooks',
    title: 'Лимиты партнёра и секреты CI',
    speaker: 'lena',
    emotion: 'skeptic',
    missionText: 'Партнёр не подтвердил лимит ретраев, а ключ вебхука лежит в закрытом хранилище. Собери оба ответа чисто.',
    bark: 'Без ключей и лимитов деплой встанет!',
    stackBlocks: [
      { kind: 'logs', label: 'Лог ручной настройки CI', tokensK: 52, noise: true, jargon: false },
      { kind: 'task', label: 'Прод-подписка на вебхуки', tokensK: 26, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'pay-kyc-wall',
    archetype: 'human_blockers',
    domain: 'payments',
    title: 'Лимиты проверки и сертификат мерчанта',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Бизнес молчит по лимитам, а сертификат мерчанта выдают только вручную. Закрой стены и закрепи правила в репо!',
    bark: 'Без лимитов и сертификата не выйдем!',
    stackBlocks: [
      { kind: 'logs', label: 'Тред с финмониторингом', tokensK: 14, noise: true, jargon: false },
      { kind: 'task', label: 'Боевой ключ мерчанта', tokensK: 64, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 9. night_shift_choice (Stage 9) ---
  {
    id: 'pay-nightshift-pack',
    archetype: 'night_shift_choice',
    domain: 'payments',
    title: 'Пакет тикетов в ночную смену',
    speaker: 'denis',
    emotion: 'rush',
    missionText: 'Бот сыплет терминами, а чат забит черновиками. Успеешь за дневную смену подготовить план чеков к ночной?',
    bark: 'Запускай веер на ночь — утром в прод!',
    stackBlocks: [
      { kind: 'task', label: 'Черновик разбора чеков', tokensK: 52, noise: false, jargon: false },
      { kind: 'jargon', label: 'Заумный отчёт Бота (жаргон)', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', label: 'Пакет чеков и возвратов', tokensK: 44, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'cart-nightshift-pack',
    archetype: 'night_shift_choice',
    domain: 'cart',
    title: 'Ночная сборка скидок и доставки',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Два тикета корзины к утру: разбери жаргон, собери дневной план в Файлы репо и выбери темп Ночной смены.',
    bark: 'До релиза осталась одна смена!',
    stackBlocks: [
      { kind: 'logs', label: 'Логи расчёта доставки', tokensK: 54, noise: true, jargon: false },
      { kind: 'jargon', label: 'Жаргон про агрегацию корзины', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', label: 'Срезы доставки и скидок', tokensK: 16, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'db-nightshift-pack',
    archetype: 'night_shift_choice',
    domain: 'db_migration',
    title: 'Пакет индексов и архивации',
    speaker: 'denis',
    emotion: 'panic',
    missionText: 'Бот выдал «детерминированная консистентность партиций» прямо перед ночью! Переведи блок и выкати оба тикета!',
    bark: 'Бот оркестрирует сагу, а ночь уже тут!',
    stackBlocks: [
      { kind: 'logs', label: 'Трейсы репликации БД', tokensK: 14, noise: true, jargon: false },
      { kind: 'jargon', label: 'Туманный жаргон про саги', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', label: 'Пакет архивации таблиц', tokensK: 56, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },

  // --- 10. friday_boss_climax (Stage 10) ---
  {
    id: 'pay-friday-boss',
    archetype: 'friday_boss_climax',
    domain: 'payments',
    title: 'Пятничный релиз платёжного ядра',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Сегодня запускаем оплату. Уточни требования юристов, проверь макет и подключи платёжный сервис.',
    bark: 'Пятница, 17:00 — держи Умную зону!',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'sc_pay-friday-boss_wf_res', title: 'Сверка таймаутов резервного шлюза' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Переключение шлюза без простоя' },
        { id: 'wf-2', type: 'task', title: 'Фолбэк при падении провайдера' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'sc_pay-friday-boss_wf_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'sc_pay-friday-boss_wf_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Логи предрелизного прогона', tokensK: 44, noise: true, jargon: false },
      { kind: 'jargon', label: 'Жаргонный отчёт Бота', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', label: 'Финальный релиз платёжки', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'cart-friday-boss',
    archetype: 'friday_boss_climax',
    domain: 'cart',
    title: 'Чёрная пятница: новый чекаут',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'В полночь распродажа! Жаргон, чужой API доставки, ответы коллег, макет, ключи и карта развилок. Собери PR!',
    bark: 'До распродажи считаные часы!',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_cart_res', title: 'Замер блокировок остатков на пике' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Резерв товара на 10 минут' },
        { id: 'wf-2', type: 'task', title: 'Деградация при пике нагрузки' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_cart_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_cart_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Нагрузочные логи чекаута', tokensK: 50, noise: true, jargon: false },
      { kind: 'jargon', label: 'Заумь про кэш-контур', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', label: 'Релиз чекаута распродажи', tokensK: 18, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'wh-friday-boss',
    archetype: 'friday_boss_climax',
    domain: 'webhooks',
    title: 'Публичная платформа вебхуков 2.0',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Вебхуки 2.0 к вечеру! Жаргон, чужой API, ответы партнёров, макет, ключи и карта развилок — доведи до PR!',
    bark: 'Весь релиз недели на кону!',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_webhooks_res', title: 'Профиль ретраев и дедлеттер-очереди' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Гарантия порядка доставки' },
        { id: 'wf-2', type: 'task', title: 'Автопауза сломанных URL' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_webhooks_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_webhooks_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Трейсы партнёрских хуков', tokensK: 14, noise: true, jargon: false },
      { kind: 'jargon', label: 'Жаргонный дамп брокера', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', label: 'Релиз платформы вебхуков', tokensK: 54, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },

  // --- Round 06 Rare & Free Run / Overtime Pool (+14 cases -> 44 total) ---
  {
    id: 'pay-idempotency-bug-rare',
    archetype: 'bug_full_cycle',
    domain: 'payments',
    rare: true,
    title: 'Двойное списание на ретрае шлюза',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'При таймауте чек списывается дважды, но локально тихо. Поймай падающий тест и закрой баг в одном окне!',
    bark: 'Клиенты ловят двойное списание!',
    stackBlocks: [
      { kind: 'logs', label: 'Трейсы повторных платежей', tokensK: 36, noise: true, jargon: false },
      { kind: 'task', label: 'Инцидент ключа идемпотентности', tokensK: 28, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'cart-race-stock-bug-rare',
    archetype: 'bug_full_cycle',
    domain: 'cart',
    rare: true,
    title: 'Гонка резерва последнего товара',
    speaker: 'denis',
    emotion: 'panic',
    missionText: 'Спасай: двое берут последний товар разом, а локально чисто! Нужен воспроизводимый тест и фикс в одном окне.',
    bark: 'Склад в минусе, сейчас влетит!',
    stackBlocks: [
      { kind: 'logs', label: 'Дамп конкурентных заказов', tokensK: 38, noise: true, jargon: false },
      { kind: 'task', label: 'Баг гонки резерва корзины', tokensK: 26, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'ana-etl-drift-bug-rare',
    archetype: 'bug_full_cycle',
    domain: 'analytics',
    rare: true,
    title: 'Пропавшие события в полночь UTC',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Ровно в полночь витрина теряет 12% покупок. Поймай сбой часового пояса и закрой тестом без /clear!',
    bark: 'Полночь съедает выручку в отчёте!',
    stackBlocks: [
      { kind: 'logs', label: 'Логи ночной выгрузки данных', tokensK: 34, noise: true, jargon: false },
      { kind: 'task', label: 'Сбой окна дат в аналитике', tokensK: 28, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'pay-legacy-billing-debt-rare',
    archetype: 'arch_debt_dilemma',
    domain: 'payments',
    rare: true,
    title: 'Ком грязи в биллинге подписок',
    speaker: 'denis',
    emotion: 'cocky',
    missionText: 'Подписки размазаны по девяти хелперам. Вставим костыль за час — или прогоним обзор и углубим модуль?',
    bark: 'Девять файлов — один маленький if!',
    stackBlocks: [
      { kind: 'logs', label: 'Клубок хелперов биллинга', tokensK: 28, noise: true, jargon: false },
      { kind: 'task', label: 'Пауза годовой подписки', tokensK: 22, noise: false, jargon: false },
    ],
    archCandidateTitle: 'Глубокий модуль подписок',
    denisDecoy: null,
  },
  {
    id: 'wh-retry-spaghetti-debt-rare',
    archetype: 'arch_debt_dilemma',
    domain: 'webhooks',
    rare: true,
    title: 'Лапша ретраев и таймаутов',
    speaker: 'denis',
    emotion: 'rush',
    missionText: 'В очереди вебхуков пять копипаст. Скопируем шестую за час — или прогоним обзор границ и снимем налог долга?',
    bark: 'Пять копипаст работают — шестая тоже!',
    stackBlocks: [
      { kind: 'logs', label: 'Пять копий логики ретраев', tokensK: 26, noise: true, jargon: false },
      { kind: 'task', label: 'Нарастающие паузы повторов', tokensK: 22, noise: false, jargon: false },
    ],
    archCandidateTitle: 'Единый планировщик ретраев',
    denisDecoy: null,
  },
  {
    id: 'ana-metrics-spaghetti-debt-rare',
    archetype: 'arch_debt_dilemma',
    domain: 'analytics',
    rare: true,
    title: 'Разбросанные трекеры событий',
    speaker: 'denis',
    emotion: 'rush',
    missionText: 'События шлются напрямую из каждого компонента. Можно дописать ещё один вызов или навести порядок через обзор.',
    bark: 'Докинем событие и полетели!',
    stackBlocks: [
      { kind: 'logs', label: 'Прямые вызовы трекера в UI', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', label: 'События шагов чекаута', tokensK: 22, noise: false, jargon: false },
    ],
    archCandidateTitle: 'Типизированная шина событий',
    denisDecoy: null,
  },
  {
    id: 'cart-marketplace-map-rare',
    archetype: 'wayfinder_epic',
    domain: 'cart',
    rare: true,
    title: 'Мультикорзина для нескольких продавцов',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Доставки, купоны и возвраты разных продавцов сцеплены узлом. Собери карту развилок — по одной за сессию!',
    bark: 'Слишком много узлов для одной спеки!',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_cart_res', title: 'Замер блокировок остатков на пике' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Разделение чека по продавцам' },
        { id: 'wf-2', type: 'prototype', title: 'Частичная отмена одной посылки' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_cart_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_cart_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Схема заказов маркетплейса', tokensK: 40, noise: true, jargon: false },
      { kind: 'task', label: 'Эпик мультикорзины', tokensK: 32, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'wh-federation-map-rare',
    archetype: 'wayfinder_epic',
    domain: 'webhooks',
    rare: true,
    title: 'Федерация очередей по регионам',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Запуск по регионам упёрся в две развилки маршрута. Спека не нужна — разложи карту и бери по одной развилке!',
    bark: 'Региональные партнёры ждут маршрут!',
    wayfinder: {
      destination: 'inplace',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_webhooks_res', title: 'Профиль ретраев и дедлеттер-очереди' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Маршрут по региону клиента' },
        { id: 'wf-2', type: 'task', title: 'Изоляция ключей подписи' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_webhooks_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_webhooks_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Топология региональных очередей', tokensK: 38, noise: true, jargon: false },
      { kind: 'task', label: 'Федерация доставки хуков', tokensK: 34, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-passkey-proto-rare',
    archetype: 'prototype_and_risk_zone',
    domain: 'auth',
    rare: true,
    title: 'Экран восстановления passkey',
    speaker: 'lena',
    emotion: 'skeptic',
    missionText: 'Непонятно, как провести пользователя при потере телефона, а Стек уже тесный. Уведи макет в отдельную папку!',
    bark: 'Сценарий потери ключа надо пощупать!',
    stackBlocks: [
      { kind: 'logs', label: 'Заметки поддержки по входу', tokensK: 46, noise: true, jargon: false },
      { kind: 'logs', label: 'Черновик экранов восстановления', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', label: 'Сценарий резервных кодов passkey', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'db-live-schema-proto-rare',
    archetype: 'prototype_and_risk_zone',
    domain: 'db_migration',
    rare: true,
    title: 'Мастер предпросмотра миграции',
    speaker: 'lena',
    emotion: 'pitch',
    missionText: 'Логика сухого прогона миграции путает команду. Проверь модель состояний на черновой ветке до спеки.',
    bark: 'Сначала проверь состояния на макете!',
    stackBlocks: [
      { kind: 'logs', label: 'Логи прошлых откатов БД', tokensK: 44, noise: true, jargon: false },
      { kind: 'logs', label: 'Схема статусов миграции', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', label: 'Экран предпросмотра миграции', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-oidc-research-rare',
    archetype: 'research_and_jargon',
    domain: 'auth',
    rare: true,
    title: 'Корпоративный OIDC и жаргон Бота',
    speaker: 'denis',
    emotion: 'panic',
    missionText: 'Бот выдал «федерированный шлюз интроспекции» и плывёт в OIDC-API! Расшифруй заумь и пробей доку в фоне.',
    bark: 'Что за PKCE-контур?! И доки нет!',
    stackBlocks: [
      { kind: 'logs', label: 'История корпоративных логинов', tokensK: 44, noise: true, jargon: false },
      { kind: 'jargon', label: 'Жаргон про федерированный OIDC', tokensK: 30, noise: true, jargon: true },
      { kind: 'task', label: 'Интеграция корпоративного SSO', tokensK: 22, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'db-cdc-research-rare',
    archetype: 'research_and_jargon',
    domain: 'db_migration',
    rare: true,
    title: 'Поток репликации Postgres и заумь',
    speaker: 'denis',
    emotion: 'rush',
    missionText: 'Бот загнул про «идемпотентный WAL-консьюмер поверх слота»! Переведи это и вынеси разведку репликации в фон!',
    bark: 'Опять заумь про БД — тащи доки в фоне!',
    stackBlocks: [
      { kind: 'logs', label: 'Дамп логической репликации', tokensK: 44, noise: true, jargon: false },
      { kind: 'jargon', label: 'Птичий язык про WAL-консьюмер', tokensK: 30, noise: true, jargon: true },
      { kind: 'task', label: 'Стриминг изменений таблиц', tokensK: 22, noise: false, jargon: false },
    ],
    denisDecoy: null,
  },
  {
    id: 'auth-friday-boss-rare',
    archetype: 'friday_boss_climax',
    domain: 'auth',
    rare: true,
    title: 'Пятничный переезд на единый SSO',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Единый SSO для всех сервисов! Жаргон, чужой OIDC, ответы ИБ, макет, ключи и карта развилок — доведи до PR!',
    bark: 'Весь вход компании висит на этом PR!',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_auth_res', title: 'Аудит cookie-доменов и JWKS' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Бесшовный перенос активных сессий' },
        { id: 'wf-2', type: 'task', title: 'Аварийный откат на старый шлюз' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_auth_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_auth_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Трейсы тестовой миграции SSO', tokensK: 42, noise: true, jargon: false },
      { kind: 'jargon', label: 'Заумный аудит безопасности', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', label: 'Финальный релиз единого SSO', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
  {
    id: 'db-friday-boss-rare',
    archetype: 'friday_boss_climax',
    domain: 'db_migration',
    rare: true,
    title: 'Пятничный сплит главной базы',
    speaker: 'lena',
    emotion: 'urgent',
    missionText: 'Сплит главной БД! Жаргон, новый CDC-драйвер, ответы юристов, макет, секреты и карта развилок — доведи до PR!',
    bark: 'Пятница на максимуме — без торнадо!',
    wayfinder: {
      destination: 'spec',
      tickets: [
        { id: 'wf-res', type: 'research', titleKey: 'wf_dom_db_migration_res', title: 'Аудит лага реплики и индексов' },
        { id: 'wf-1', type: 'grilling', fogId: 'fog-1', title: 'Двойная запись без рассинхрона' },
        { id: 'wf-2', type: 'task', title: 'Переключение чтения по фича-флагу' },
      ],
      fogOfWar: [
        { id: 'fog-1', titleKey: 'wf_dom_db_migration_fog', hoursSaved: 1 },
      ],
      outOfScope: [
        { id: 'oos-0', titleKey: 'wf_dom_db_migration_oos' },
      ],
    },
    stackBlocks: [
      { kind: 'logs', label: 'Профайлинг запросов главной БД', tokensK: 42, noise: true, jargon: false },
      { kind: 'jargon', label: 'Жаргон про партиции и саги', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', label: 'Финальный релиз сплита БД', tokensK: 24, noise: false, jargon: false },
    ],
    denisDecoy: 'triage-own-tickets',
  },
];

// =========================================================================
// Round 06: «Свободный забег» (5-Day Branching Map + Overtime) & Mid-Events
// =========================================================================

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

function makeDeterministicRand(seed, salt = 0) {
  let state = ((seed >>> 0) ^ Math.imul((salt + 1) >>> 0, 2654435761)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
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
  const def = RUN_NODE_TYPES.friday_boss;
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
  let flags = clone(def.slotTemplate.flags);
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
  const overtimeJitter = escalation.jitterK;
  const mission = buildScenarioStage(slot, scenario, tierCfg, rand, {
    campaignRunCount: 1,
    variedEnv: true,
    jitter: overtimeJitter,
    maxStackCap: overtimeDay > 0 ? 138 : 124,
    maxComplications: (overtimeDay > 0 || node.day >= 5) ? 2 : 1,
  });

  // Round 11 (Q1-A): Continued Overtime Escalation Modifiers (Day 6 / 7 / 8 / 9 / 10+)
  if (escalation.guaranteedEvent) {
    mission.overtimeGuaranteedEvent = true;
  }
  if (escalation.smartCap < 100) {
    mission.smartZoneOverride = escalation.smartCap;
  }
  if (escalation.riskMult > 1) {
    mission.overtimeRiskMult = escalation.riskMult;
  }
  if (escalation.dmgMult > 1) {
    mission.overtimeDmgMult = escalation.dmgMult;
  }
  mission.overtimeMinHours = escalation.minHours;
  mission.overtimeFloored = Boolean(overtimeDay >= 6 && (def.slotTemplate.hoursBudget - overtimePenalty) <= escalation.minHours);
  mission.freeActionsCap = escalation.freeActionsCap;
  mission.healMult = escalation.healMult;
  mission.overtimeMaxEvents = escalation.maxEvents;
  mission.overtimeModifiers = escalation.modifiers;

  mission.runNodeType = node.type;
  mission.runNodeId = node.nodeId;
  mission.runDay = node.day;
  mission.overtimeDay = overtimeDay;
  mission.rareRetroReward = Boolean(node.rareRetro);
  mission.grantsChip = Boolean(def.grantsChip || def.rareRetro);
  mission.bonusHoursCarry = bonusHoursCarry;
  mission.bonusHoursOnClear = (node.type === 'prod_bug' && overtimeDay > 0) ? 1 : (def.bonusHoursNext || 0);
  mission.midEventsFired = [];
  mission.pendingReviewChoice = null;
  mission.activeMidEvent = null;

  return mission;
}

// Layer 2: Combinatorial complications applied on repeat runs / varied env runs.
// Guarded by minStage so an obstacle NEVER appears before its solving skill is unlocked!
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

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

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
    archCandidateTitleKey: scenario.archCandidateTitle ? `sc_${scenario.id}_arch` : 'shelf_arch_candidate_default',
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

// =========================================================================
// Round 07: «Гриль дня» (Daily Grill — 100% static, deterministic by YYYY-MM-DD)
// =========================================================================

export const DAILY_MODIFIERS = [
  {
    id: 'friday_95k',
    title: 'Пятница 18:00: старт 104k',
    desc: 'Оба этапа стартуют минимум со 104k рабочих данных в Контексте Бота — сразу в Зоне риска.',
    culprit: 'Лена: «Скинула в чат рабочие заметки за три недели, чтобы был контекст!»',
  },
  {
    id: 'denis_mud',
    title: 'Наследие Дениса: ком грязи',
    desc: 'Техдолг активен на оба этапа: сними налог через /improve-codebase-architecture или терпи +6k.',
    culprit: 'Денис: «Я поправил одну строчку в пятницу ночью и выключил телефон».',
  },
  {
    id: 'no_compact',
    title: 'Без /compact',
    desc: 'Команда /compact отключена, лёгкие старты (<85k) +12k — держи Умную зону /clear и Subagent.',
    culprit: 'Мэтт: «Выдернул рубильник /compact ради чистоты бенчмарка — выкручивайся».',
  },
  {
    id: 'single_implement',
    title: 'Только одиночный /implement',
    desc: 'Веер /implement-spec отключён — закрывай тикеты поштучно с /clear между тикетами.',
    culprit: 'Бот: «Субагенты ушли на профилактику — собираем руками по одному!»',
  },
  {
    id: 'jargon_storm',
    title: 'Жаргонный шторм',
    desc: 'Стартовый жаргон (+12k) и 90% риск срыва в Зоне риска или Дневной смене выше 85k.',
    culprit: 'Бот: «Ночью я прочёл три книги про энтерпрайз и не могу остановиться!»',
  },
  {
    id: 'tight_clock',
    title: 'Короткий день: −1/−2 ч',
    desc: 'На этапах от 9 ч — минус 2 ч, на коротких 6–8 ч — минус 1 ч (пол 5 ч).',
    culprit: 'Лена: «Демо перенесли раньше — инвесторы улетают!»',
  },
  {
    id: 'narrow_smart',
    title: 'Узкая Умная зона: 80k',
    desc: 'Умная зона сжата до 80k на оба этапа (порог /compact — 55k).',
    culprit: 'Мэтт: «Сегодня жёсткий контекстный бюджет — 80k и точка!»',
  },
  {
    id: 'strict_review',
    title: 'Жёсткое /code-review',
    desc: 'Ненулевой риск ревью ×1.5 (кап 90%), правка +1 ч, пуш ×1.5 урона Здоровью репо.',
    culprit: 'Мэтт: «Сегодня ревью без поблажек — либо 0% риска, либо чини по полной!»',
  },
];

const DAILY_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAILY_EPOCH_UTC_MS = Date.UTC(2026, 0, 1);

export function parseStrictDailyDate(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const m = trimmed.match(DAILY_DATE_RE);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() === y
    && dt.getUTCMonth() === mo - 1
    && dt.getUTCDate() === d
  ) {
    return trimmed;
  }
  return null;
}

export function normalizeDailyDate(dateStr) {
  return parseStrictDailyDate(dateStr) || '2026-12-08';
}

export function getDailyDayNumber(dateStr) {
  const norm = normalizeDailyDate(dateStr);
  const m = norm.match(DAILY_DATE_RE);
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const diffDays = Math.floor((utc - DAILY_EPOCH_UTC_MS) / 86400000);
  return Math.max(1, diffDays + 1);
}

/**
 * Deterministic 32-bit seed from calendar date string YYYY-MM-DD (identical on every timezone/device).
 */
export function dateToDailySeed(dateStr) {
  const norm = normalizeDailyDate(dateStr);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  // Avalanche mix
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) || 1;
}

const DAILY_STAGE1_ARCHETYPES = [
  'prototype_and_risk_zone',
  'research_and_jargon',
  'arch_debt_dilemma',
  'human_blockers',
  'night_shift_choice',
];

const DAILY_STAGE2_ARCHETYPES = [
  'wayfinder_epic',
  'friday_boss_climax',
  'research_and_jargon',
  'night_shift_choice',
];

function archetypeToDailySlot(archetype, stageIndex) {
  const baseSlot = STAGE_SLOTS.find((s) => s.archetype === archetype) || STAGE_SLOTS[3];
  return {
    ...clone(baseSlot),
    num: 10, // All skills unlocked in Daily Grill
    id: `daily_s${stageIndex + 1}_${archetype}`,
    act: stageIndex === 0 ? 2 : 3,
    dayKey: stageIndex === 0 ? 'daily_slot_stage_1' : 'daily_slot_stage_2',
    tutorial: false,
    checkShift: false,
    dailyRoundIndex: stageIndex,
    stripBefore: null,
  };
}

/**
 * Deterministic Daily Grill descriptor for any YYYY-MM-DD date.
 */
export function getDailyInfo(dateStr, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const norm = normalizeDailyDate(dateStr);
  const seed = dateToDailySeed(norm);
  const dayNumber = getDailyDayNumber(norm);
  const rand = makeDeterministicRand(seed, 707);

  // Rotate modifiers evenly across an 8-day fixed interleaved cycle so every rolling 7-day Archive has 7 distinct modifiers
  const DAILY_ROTATION = [
    'friday_95k',
    'denis_mud',
    'narrow_smart',
    'single_implement',
    'jargon_storm',
    'strict_review',
    'no_compact',
    'tight_clock',
  ];
  const modId = DAILY_ROTATION[(dayNumber - 1) % DAILY_ROTATION.length];
  const modifier = DAILY_MODIFIERS.find((m) => m.id === modId) || DAILY_MODIFIERS[0];
  const localizedMod = {
    id: modifier.id,
    title: i18nT(loc, `dailyMod_${modifier.id}_title`),
    desc: i18nT(loc, `dailyMod_${modifier.id}_desc`),
    culprit: i18nT(loc, `dailyMod_${modifier.id}_culprit`),
  };

  const isScenarioEligibleForDailyMod = (sc, arch, activeModId) => {
    if (sc.offRepo) return false;
    if (activeModId === 'single_implement') {
      if (arch === 'arch_debt_dilemma' || arch === 'human_blockers') return false;
      if (sc.wayfinder && sc.wayfinder.destination === 'inplace') return false;
    }
    if (activeModId === 'no_compact') {
      const blocks = sc.stackBlocks || [];
      const totalK = blocks.reduce((s, b) => s + b.tokensK, 0);
      const noiseK = blocks.filter((b) => b.noise && !b.jargon).reduce((s, b) => s + b.tokensK, 0);
      if (totalK - noiseK > 95) return false;
    }
    return true;
  };

  const validArch1 = DAILY_STAGE1_ARCHETYPES.filter((a) =>
    SCENARIO_POOL.some((sc) => sc.archetype === a && isScenarioEligibleForDailyMod(sc, a, modifier.id)),
  );
  const arch1 = validArch1[Math.floor(rand() * validArch1.length)] || DAILY_STAGE1_ARCHETYPES[0];
  const pool1 = SCENARIO_POOL.filter((sc) => sc.archetype === arch1 && isScenarioEligibleForDailyMod(sc, arch1, modifier.id));
  const sc1 = pool1[Math.floor(rand() * pool1.length)] || SCENARIO_POOL[0];

  const validArch2 = DAILY_STAGE2_ARCHETYPES.filter((a) => {
    if (modifier.id === 'denis_mud' && arch1 === 'arch_debt_dilemma' && a === 'arch_debt_dilemma') return false;
    return SCENARIO_POOL.some((sc) => sc.archetype === a && sc.id !== sc1.id && isScenarioEligibleForDailyMod(sc, a, modifier.id));
  });
  const arch2 = validArch2[Math.floor(rand() * validArch2.length)] || DAILY_STAGE2_ARCHETYPES[0];
  const pool2All = SCENARIO_POOL.filter((sc) => sc.archetype === arch2 && sc.id !== sc1.id && isScenarioEligibleForDailyMod(sc, arch2, modifier.id));
  const pool2DiffDomain = pool2All.filter((sc) => sc.domain !== sc1.domain);
  const pool2 = pool2DiffDomain.length > 0 ? pool2DiffDomain : pool2All;
  const sc2 = pool2[Math.floor(rand() * pool2.length)] || SCENARIO_POOL[SCENARIO_POOL.length - 1];

  return {
    dateStr: norm,
    dayNumber,
    seed,
    modifier: localizedMod,
    stagePreview: [
      { stageNum: 1, scenarioId: sc1.id, archetype: arch1, title: i18nT(loc, `sc_${sc1.id}_title`), domain: sc1.domain, domainLabel: i18nT(loc, `domain_${sc1.domain}`) },
      { stageNum: 2, scenarioId: sc2.id, archetype: arch2, title: i18nT(loc, `sc_${sc2.id}_title`), domain: sc2.domain, domainLabel: i18nT(loc, `domain_${sc2.domain}`) },
    ],
  };
}

/**
 * Build deterministic past-N-days Daily Grill Archive entries with localized modifier titles and cleared status.
 */
export function buildDailyArchiveEntries(todayIso, playedDates = {}, locale = DEFAULT_LOCALE, days = 7) {
  const loc = ensureLocale(locale);
  const normToday = normalizeDailyDate(todayIso);
  const baseMs = Date.parse(`${normToday}T00:00:00Z`) || Date.now();
  const count = Math.max(1, Math.min(30, Number(days) || 7));
  const map = playedDates && typeof playedDates === 'object' ? playedDates : {};
  const entries = [];
  for (let i = 1; i <= count; i++) {
    const dt = new Date(baseMs - i * 86400000);
    const dateStr = dt.toISOString().slice(0, 10);
    const info = getDailyInfo(dateStr, loc);
    const rec = map[dateStr];
    entries.push({
      dateStr,
      shortDate: dateStr.slice(5),
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      modifierTitle: info.modifier.title,
      cleared: Boolean(rec && rec.won),
      attempted: Boolean(rec),
    });
  }
  return entries;
}

function dayDiffYmd(prevStr, curStr) {
  if (!prevStr || !curStr) return 999;
  const a = Date.parse(`${prevStr}T00:00:00Z`);
  const b = Date.parse(`${curStr}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86400000);
}

function defaultTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Pure computation of Daily Grill stats relative to todayIso.
 * Current streak only counts consecutive dates with won && liveWin ending on todayIso or yesterday;
 * gaps >= 2 calendar days reset streak to 0 while preserving historical bestStreak.
 * Legacy entries without liveWin default to liveWin: true.
 */
export function recomputeDailyStats(playedDatesRaw, todayIso = defaultTodayIso()) {
  const normToday = parseStrictDailyDate(todayIso) || defaultTodayIso();
  const cleanDates = {};
  if (playedDatesRaw && typeof playedDatesRaw === 'object' && !Array.isArray(playedDatesRaw)) {
    for (const [k, v] of Object.entries(playedDatesRaw)) {
      if (typeof k !== 'string' || parseStrictDailyDate(k) !== k || !v || typeof v !== 'object' || Array.isArray(v)) continue;
      const won = Boolean(v.won);
      cleanDates[k] = {
        won,
        liveWin: typeof v.liveWin === 'boolean' ? v.liveWin : true,
        moveStrip: typeof v.moveStrip === 'string' ? v.moveStrip : '',
        peakContextK: Number.isFinite(Number(v.peakContextK)) ? Number(v.peakContextK) : 0,
        tornadoCount: Number.isFinite(Number(v.tornadoCount)) ? Number(v.tornadoCount) : 0,
        repoHealth: Number.isFinite(Number(v.repoHealth)) ? Number(v.repoHealth) : 0,
      };
    }
  }

  // Isolate future dates (> local todayIso) from aggregate wins, streaks, and lastWonDate
  const wonDates = Object.keys(cleanDates)
    .filter((d) => cleanDates[d].won && d <= normToday)
    .sort();
  const liveWonDates = wonDates.filter((d) => cleanDates[d].liveWin);

  let bestStreak = 0;
  let currentRun = 0;
  let prev = null;
  for (const d of liveWonDates) {
    if (prev && dayDiffYmd(prev, d) === 1) currentRun += 1;
    else currentRun = 1;
    if (currentRun > bestStreak) bestStreak = currentRun;
    prev = d;
  }

  const lastLiveWon = liveWonDates.length ? liveWonDates[liveWonDates.length - 1] : null;
  const gapFromToday = lastLiveWon ? dayDiffYmd(lastLiveWon, normToday) : 999;
  const streak = lastLiveWon && gapFromToday >= 0 && gapFromToday <= 1 ? currentRun : 0;

  return {
    playedDates: cleanDates,
    wins: wonDates.length,
    liveWins: liveWonDates.length,
    streak,
    bestStreak,
    lastWonDate: wonDates.length ? wonDates[wonDates.length - 1] : null,
  };
}

/**
 * Record a Daily Grill outcome into playedDates and recompute stats relative to todayIso.
 * Same-day wins record liveWin: true; past-date (Archive / URL param) wins record liveWin: false
 * unless the date already had a live win.
 */
export function applyDailyOutcome(playedDatesRaw, {
  dateStr,
  todayIso = defaultTodayIso(),
  won = false,
  moveStrip = '',
  peakContextK = 0,
  tornadoCount = 0,
  repoHealth = 0,
} = {}) {
  const normToday = parseStrictDailyDate(todayIso) || defaultTodayIso();
  const base = recomputeDailyStats(playedDatesRaw, normToday);
  const canonicalDate = parseStrictDailyDate(dateStr);
  if (!canonicalDate) return base;
  const prev = base.playedDates[canonicalDate];
  const prevWon = Boolean(prev && prev.won);
  const prevLiveWin = prevWon && prev.liveWin !== false;
  const nextWon = Boolean(won || prevWon);
  const isLiveTodayWin = Boolean(won) && canonicalDate === normToday;
  const nextLiveWin = nextWon ? Boolean(prevLiveWin || isLiveTodayWin) : false;

  const mergedDates = {
    ...base.playedDates,
    [canonicalDate]: {
      won: nextWon,
      liveWin: nextLiveWin,
      moveStrip: typeof moveStrip === 'string' ? moveStrip : '',
      peakContextK: Number.isFinite(Number(peakContextK)) ? Number(peakContextK) : 0,
      tornadoCount: Number.isFinite(Number(tornadoCount)) ? Number(tornadoCount) : 0,
      repoHealth: Number.isFinite(Number(repoHealth)) ? Number(repoHealth) : 0,
    },
  };
  return recomputeDailyStats(mergedDates, normToday);
}

/**
 * Build the deterministic 2-stage mission queue for a Daily Grill date.
 */
export function buildDailyQueue(dateStr, tierCfg) {
  const info = getDailyInfo(dateStr);
  const mod = info.modifier;
  const rand = makeDeterministicRand(info.seed, 809);

  const queue = info.stagePreview.map((preview, idx) => {
    const slot = archetypeToDailySlot(preview.archetype, idx);
    const scenario = SCENARIO_POOL.find((sc) => sc.id === preview.scenarioId) || SCENARIO_POOL[0];
    const mission = buildScenarioStage(slot, scenario, tierCfg, rand, {
      campaignRunCount: 0, // Clean deterministic base without random extra complications on top of daily modifier
      variedEnv: false,
      jitter: 0,
    });

    mission.dailyModifierId = mod.id;
    mission.dailyStageIndex = idx;

    // Apply Daily Modifier cleanly (zero hidden +h gifts or start trims)
    if (mod.id === 'friday_95k') {
      const currentK = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      if (currentK < 104) {
        const diff = 104 - currentK;
        mission.startStack.push({
          id: `daily-104k-${idx + 1}`,
          kind: 'task',
          msgKey: 'stack_daily_friday_95k',
          tokensK: diff,
          noise: false,
          jargon: false,
          ephemeral: true,
          compacted: false,
          clarified: false,
        });
      }
      mission.startTokens = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
    } else if (mod.id === 'denis_mud') {
      if (!mission.mudDebt && !mission.offRepo) {
        mission.mudDebt = true;
        mission.archRefactored = false;
        mission.archCleaned = false;
      }
    } else if (mod.id === 'no_compact') {
      const currentK = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      if (currentK < 85) {
        mission.startStack.push({
          id: `daily-nocompact-${idx + 1}`,
          kind: 'task',
          msgKey: 'stack_daily_no_compact',
          tokensK: 12,
          noise: false,
          jargon: false,
          ephemeral: true,
          compacted: false,
          clarified: false,
        });
      }
      mission.startTokens = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
    } else if (mod.id === 'single_implement') {
      // Disables /implement-spec with zero gift hours
    } else if (mod.id === 'jargon_storm') {
      if (!mission.jargonFog && !mission.offRepo) {
        const currentK = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
        const addK = Math.min(12, Math.max(6, 128 - currentK));
        mission.jargonFog = true;
        mission.jargonCleared = false;
        mission.startStack.push({
          id: `daily-jargon-${idx + 1}`,
          kind: 'jargon',
          msgKey: 'stack_daily_jargon_storm',
          tokensK: addK,
          noise: true,
          jargon: true,
          ephemeral: true,
          compacted: false,
          clarified: false,
        });
        mission.startTokens = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      }
    } else if (mod.id === 'tight_clock') {
      const cut = mission.hoursBudget >= 9 ? 2 : 1;
      mission.hoursBudget = Math.max(5, mission.hoursBudget - cut);
    } else if (mod.id === 'narrow_smart') {
      mission.smartZoneOverride = 80;
    } else if (mod.id === 'strict_review') {
      mission.strictReview = true;
    }

    mission.turnBudget = mission.hoursBudget;
    return mission;
  });

  return { info, queue };
}

export function buildCampaignQueue(tierCfg, random, {
  campaignRunCount = 0,
  recentScenarios = [],
} = {}) {
  const usedInRun = new Set();
  return CAMPAIGN_STAGE_SLOTS.slice(0, tierCfg.totalStages).map((slot) => {
    const scenario = pickCampaignScenarioForSlot(slot, random, {
      campaignRunCount,
      variedEnv: false,
      recentScenarios,
      usedInRun,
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
    if ((trail.tornadoHits || 0) >= 1 || (trail.reviewBounces || 0) >= 2 || stageRetries >= 2) {
      return toEpilogueDescriptor(EPILOGUE_ARCHETYPES.adrenaline_firefighter, {
        noTornado: (trail.tornadoHits || 0) === 0,
      });
    }
    if (
      Boolean(shelf.glossary)
      && (trail.unresolvedDebt || 0) === 0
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
    twoStepDiagnose: true,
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
    newSymptom: 'uiFog',
    dilemmas: ['D2'],
    flags: { uiFog: true },
    startBlocks: [
      { kind: 'logs', tokensK: 48, noise: true, jargon: false },
      { kind: 'logs', tokensK: 24, noise: true, jargon: false },
      { kind: 'task', tokensK: 24, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['handoff', 'prototype', 'grill'],
      planning: ['grill', 'to-spec', 'to-tickets'],
      night: ['implement', 'clear', 'to-spec'],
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
    newSymptom: 'jargonFog',
    dilemmas: ['D1'],
    flags: { offRepo: true, jargonFog: true },
    startBlocks: [
      { kind: 'logs', tokensK: 30, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 28, noise: true, jargon: true },
      { kind: 'task', tokensK: 22, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['wait-what', 'grill-me', 'grill'],
    },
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
    startTokens: 76,
    hoursBudget: 9,
    stripBefore: null,
    newSymptom: 'externalUnknown',
    dilemmas: ['D3'],
    flags: { mudDebt: true, externalUnknown: true },
    startBlocks: [
      { kind: 'task', tokensK: 42, noise: false, jargon: false },
      { kind: 'task', tokensK: 34, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['research', 'arch', 'implement'],
      planning: ['grill', 'compact', 'clear'],
      night: ['implement', 'clear', 'arch'],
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
    dilemmas: ['D2'],
    flags: { epicScale: true },
    startBlocks: [
      { kind: 'logs', tokensK: 42, noise: true, jargon: false },
      { kind: 'task', tokensK: 34, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['wayfinder', 'to-spec', 'subagent'],
      night: ['implement', 'to-spec', 'clear'],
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
    focusCap: 4,
    dilemmas: ['D1', 'D2'],
    flags: { stakeholderBlocked: true, humanWall: true, handoffExternal: true },
    startBlocks: [
      { kind: 'logs', tokensK: 48, noise: true, jargon: false },
      { kind: 'task', tokensK: 30, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['questionnaire', 'wizard', 'handoff', 'wayfinder'],
      planning: ['grill', 'grill-me', 'handoff'],
      night: ['implement', 'clear', 'wizard'],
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
    dilemmas: ['D2', 'D4'],
    flags: { jargonFog: true },
    startBlocks: [
      { kind: 'logs', tokensK: 64, noise: true, jargon: false },
      { kind: 'jargon', tokensK: 18, noise: true, jargon: true },
      { kind: 'task', tokensK: 16, noise: false, jargon: false },
    ],
    focusPhases: {
      opening: ['wait-what', 'subagent', 'compact'],
      planning: ['grill', 'to-spec', 'to-tickets'],
      night: ['implement-spec', 'implement', 'clear'],
    },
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
    wayfinderDestination: 'spec',
    startTokens: 96,
    hoursBudget: 19,
    stripBefore: 'strip_friday_boss',
    focusCap: 4,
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
      milestone_1: ['wait-what', 'research', 'questionnaire', 'subagent'],
      milestone_2: ['wayfinder', 'handoff', 'prototype', 'clear'],
      milestone_3: ['to-spec', 'to-tickets', 'wizard', 'implement-spec'],
      night: ['implement-spec', 'implement', 'clear'],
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
  base.twoStepDiagnose = Boolean(slot.twoStepDiagnose);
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
  DENIS_HACKS,
  LENA_CAPRICES,
  TROPHIES,
  STAGE_SLOTS,
  CAMPAIGN_STAGE_SLOTS,
  CAMPAIGN_SCENARIO_TEXT_OVERRIDES,
  SCENARIO_POOL,
  COMPLICATIONS,
  RUN_NODE_TYPES,
  MID_STAGE_EVENTS,
  DAILY_MODIFIERS,
  getRunDayDescriptor,
  getOvertimeDayLabel,
  getOvertimeSmartMax,
  getOvertimeEscalation,
  getOvertimeModifiers,
  normalizeDailyDate,
  getDailyDayNumber,
  dateToDailySeed,
  getDailyInfo,
  buildDailyQueue,
  pickScenarioForSlot,
  pickCampaignScenarioForSlot,
  buildScenarioStage,
  buildCampaignStage,
  buildCampaignQueue,
  buildVariedEnvQueue,
  buildRunDayFork,
  buildRunBossNode,
  buildRunNodeMission,
  computeEpilogueArchetype,
};
