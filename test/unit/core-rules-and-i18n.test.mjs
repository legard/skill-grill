import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync,
} from 'node:fs';
import {
  GAME_RULES,
  RETRO_UPGRADES,
  SKILLS,
  SYNERGIES,
  getContextZone,
  getDebtTaxK,
  getReviewRisk,
  getViewModel,
  hourCost,
  requestHint,
  setSettings,
} from '../../public/play/rules.js';
import {
  CAST_EMOTIONS,
  COMIC_STRIPS,
  DOMAINS,
  EPILOGUE_ARCHETYPES,
  SCENARIO_POOL,
  STAGE_SLOTS,
  computeEpilogueArchetype,
} from '../../public/play/scenarios.js';
import {
  MID_STAGE_EVENTS,
} from '../../public/play/run.js';
import {
  MINUS,
  NBSP,
  pluralRu,
  pluralEn,
  formatUnit,
  formatNumber,
  formatDate,
  formatHours,
  formatTickets,
  formatMistakes,
  formatTokens,
  formatSigned,
} from '../../public/play/i18n/plural.js';
import {
  DEFAULT_LOCALE,
  LANG_STORAGE_KEY,
  SUPPORTED_LOCALES,
  ensureLocale,
  resolveLocale,
  saveLocalePreference,
  registerLocale,
  hasLocalePack,
  getLocalePack,
  getLocaleEntry,
  loadLocale,
  t as i18nT,
} from '../../public/play/i18n/index.js';
import {
  chooseAction,
} from '../../agents/policy.mjs';
import {
  act as informedAct,
} from '../../agents/informed.mjs';
import {
  loadKernel,
  startCampaign,
  startRun,
  jumpV2Stage,
  jumpRogueliteStage,
  resetSandbox,
  publicLegal,
} from './_helpers.mjs';

// 1. Russian Pluralization & Formatting
// =========================================================================

test('pluralRu handles all Russian declension cases including teens and negatives', () => {
  assert.equal(pluralRu(1, 'час', 'часа', 'часов'), 'час');
  assert.equal(pluralRu(2, 'час', 'часа', 'часов'), 'часа');
  assert.equal(pluralRu(4, 'час', 'часа', 'часов'), 'часа');
  assert.equal(pluralRu(5, 'час', 'часа', 'часов'), 'часов');
  assert.equal(pluralRu(0, 'час', 'часа', 'часов'), 'часов');
  assert.equal(pluralRu(11, 'час', 'часа', 'часов'), 'часов');
  assert.equal(pluralRu(12, 'час', 'часа', 'часов'), 'часов');
  assert.equal(pluralRu(14, 'час', 'часа', 'часов'), 'часов');
  assert.equal(pluralRu(21, 'час', 'часа', 'часов'), 'час');
  assert.equal(pluralRu(22, 'час', 'часа', 'часов'), 'часа');
  assert.equal(pluralRu(25, 'час', 'часа', 'часов'), 'часов');
  assert.equal(pluralRu(101, 'тикет', 'тикета', 'тикетов'), 'тикет');
  assert.equal(pluralRu(111, 'тикет', 'тикета', 'тикетов'), 'тикетов');
  assert.equal(pluralRu(-2, 'ошибка', 'ошибки', 'ошибок'), 'ошибки');

  assert.equal(formatHours(1, { locale: 'ru' }), `1${NBSP}час`);
  assert.equal(formatHours(3, { locale: 'ru' }), `3${NBSP}часа`);
  assert.equal(formatHours(5, { locale: 'ru' }), `5${NBSP}часов`);
  assert.equal(formatTickets(2, { locale: 'ru' }), `2${NBSP}тикета`);
  assert.equal(formatMistakes(11, { locale: 'ru' }), `11${NBSP}ошибок`);
  assert.equal(formatTokens(-18), `${MINUS}18k`);
  assert.equal(formatSigned(-6, { unit: 'k' }), `${MINUS}6k`);
  assert.equal(formatSigned(6, { unit: 'k' }), '+6k');
});

test('pluralEn, formatUnit, formatNumber, and formatDate handle English and Russian units', () => {
  assert.equal(pluralEn(1, 'hour', 'hours'), 'hour');
  assert.equal(pluralEn(-1, 'hour', 'hours'), 'hour');
  assert.equal(pluralEn(0, 'hour', 'hours'), 'hours');
  assert.equal(pluralEn(2, 'hour', 'hours'), 'hours');
  assert.equal(pluralEn(11, 'hour', 'hours'), 'hours');
  assert.equal(pluralEn(21, 'hour', 'hours'), 'hours');
  assert.equal(pluralEn(1.5, 'hour', 'hours'), 'hours');
  assert.equal(pluralEn(NaN, 'hour', 'hours'), 'hours');

  const expectedUnits = [
    ['hour', '1\u00A0hour', '2\u00A0hours', '0\u00A0hours', '1\u00A0час', '2\u00A0часа'],
    ['ticket', '1\u00A0ticket', '2\u00A0tickets', '0\u00A0tickets', '1\u00A0тикет', '2\u00A0тикета'],
    ['mistake', '1\u00A0mistake', '2\u00A0mistakes', '0\u00A0mistakes', '1\u00A0ошибка', '2\u00A0ошибки'],
    ['block', '1\u00A0block', '2\u00A0blocks', '0\u00A0blocks', '1\u00A0блок', '2\u00A0блока'],
    ['chip', '1\u00A0guardrail', '2\u00A0guardrails', '0\u00A0guardrails', '1\u00A0защита', '2\u00A0защиты'],
    ['stage', '1\u00A0stage', '2\u00A0stages', '0\u00A0stages', '1\u00A0этап', '2\u00A0этапа'],
    ['branch', '1\u00A0branch', '2\u00A0branches', '0\u00A0branches', '1\u00A0развилка', '2\u00A0развилки'],
    ['day', '1\u00A0day', '2\u00A0days', '0\u00A0days', '1\u00A0день', '2\u00A0дня'],
    ['move', '1\u00A0move', '2\u00A0moves', '0\u00A0moves', '1\u00A0ход', '2\u00A0хода'],
    ['session', '1\u00A0session', '2\u00A0sessions', '0\u00A0sessions', '1\u00A0сессия', '2\u00A0сессии'],
  ];
  for (const [unit, en1, en2, en0, ru1, ru2] of expectedUnits) {
    assert.equal(formatUnit('en', unit, 1), en1);
    assert.equal(formatUnit('en', unit, 2), en2);
    assert.equal(formatUnit('en', unit, 0), en0);
    assert.equal(formatUnit('ru', unit, 1), ru1);
    assert.equal(formatUnit('ru', unit, 2), ru2);
  }
  assert.equal(formatUnit('en', 'hour', 3, { nbsp: false }), '3 hours');
  assert.equal(formatUnit('en', 'branch', -2), `${MINUS}2${NBSP}branches`);
  assert.equal(formatHours(1, { locale: 'en' }), `1${NBSP}hour`);
  assert.equal(formatHours(4, { locale: 'en' }), `4${NBSP}hours`);
  assert.equal(formatHours(4), `4${NBSP}hours`);
  assert.equal(formatHours(4, { locale: 'ru' }), `4${NBSP}часа`);

  assert.equal(formatNumber('en', 3284), '3,284');
  assert.equal(formatNumber('en', -42), `${MINUS}42`);
  assert.ok(formatNumber('ru', 3284).includes('284'));
  assert.equal(formatNumber('ru', -42), `${MINUS}42`);

  const enDate = formatDate('en', '2026-04-12');
  const ruDate = formatDate('ru', '2026-04-12');
  assert.ok(/Apr/i.test(enDate) && /12/.test(enDate), `Expected EN date, got ${enDate}`);
  assert.ok(/12/.test(ruDate) && /апр/i.test(ruDate), `Expected RU date, got ${ruDate}`);
});

test('i18n/index.js resolves locale priority without mutating storage and loads packs without DOM', async () => {
  assert.equal(LANG_STORAGE_KEY, 'skill-grill-lang-v1');
  assert.deepEqual(SUPPORTED_LOCALES, ['en', 'zh', 'ru']);

  const makeMemStorage = (initial = {}) => {
    const map = new Map(Object.entries(initial));
    let writes = 0;
    return {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => { writes += 1; map.set(k, String(v)); },
      get writes() { return writes; },
    };
  };

  // 1. ?lang= takes top priority and NEVER overwrites storage
  const stRu = makeMemStorage({ [LANG_STORAGE_KEY]: 'ru' });
  assert.equal(resolveLocale({ search: '?lang=en&level=1', storage: stRu, navigatorLanguages: ['ru-RU'] }), 'en');
  assert.equal(resolveLocale({ search: '?lang=zh-CN', storage: stRu, navigatorLanguages: ['en-US'] }), 'zh');
  assert.equal(stRu.getItem(LANG_STORAGE_KEY), 'ru');
  assert.equal(stRu.writes, 0);

  const stEn = makeMemStorage({ [LANG_STORAGE_KEY]: 'en' });
  assert.equal(resolveLocale({ search: '?lang=RU', storage: stEn, navigatorLanguages: ['en-US'] }), 'ru');
  assert.equal(stEn.getItem(LANG_STORAGE_KEY), 'en');
  assert.equal(stEn.writes, 0);

  // 2. Invalid ?lang= falls through to localStorage
  assert.equal(resolveLocale({ search: '?lang=fr', storage: stRu, navigatorLanguages: ['en-US'] }), 'ru');

  // 3. localStorage beats navigator
  assert.equal(resolveLocale({ search: '', storage: stEn, navigatorLanguages: ['zh-CN', 'ru-RU'] }), 'en');

  // 4. Navigator languages / language: ru/uk/be/kk -> ru, zh* -> zh, others -> en
  const emptySt = makeMemStorage();
  assert.equal(resolveLocale({ search: '', storage: emptySt, navigatorLanguages: ['uk-UA', 'en-US'] }), 'ru');
  assert.equal(resolveLocale({ search: '', storage: emptySt, navigatorLanguages: ['zh-CN', 'en-US'] }), 'zh');
  assert.equal(resolveLocale({ search: '', storage: emptySt, navigatorLanguages: ['zh-Hans'] }), 'zh');
  assert.equal(resolveLocale({ search: '', storage: emptySt, navigatorLanguages: ['en-US', 'ru-RU'] }), 'en');
  assert.equal(resolveLocale({ search: '', storage: emptySt, navigatorLanguages: ['de-DE', 'ru-RU'] }), 'en');
  assert.equal(resolveLocale({ search: '', storage: emptySt, navigatorLanguage: 'kk' }), 'ru');
  assert.equal(resolveLocale({ search: '', storage: emptySt, navigatorLanguage: 'zh-SG' }), 'zh');
  assert.equal(resolveLocale({ search: '', storage: emptySt, navigatorLanguage: 'es-MX' }), 'en');

  // 5. Fallback is en when nothing is provided
  assert.equal(resolveLocale({}), 'en');
  assert.equal(ensureLocale('ru'), 'ru');
  assert.equal(ensureLocale('zh-CN'), 'zh');
  assert.equal(ensureLocale('EN'), 'en');
  assert.equal(ensureLocale('fr'), DEFAULT_LOCALE);
  assert.equal(ensureLocale(undefined), DEFAULT_LOCALE);
  assert.equal(ensureLocale(null), DEFAULT_LOCALE);

  // 6. saveLocalePreference persists only supported locales
  saveLocalePreference('zh', stRu);
  assert.equal(stRu.getItem(LANG_STORAGE_KEY), 'zh');
  saveLocalePreference('de', stRu);
  assert.equal(stRu.getItem(LANG_STORAGE_KEY), 'zh');

  // 7. Node synchronous load + t() interpolation + custom fetcher loadLocale
  assert.equal(typeof getLocalePack('ru').title, 'string');
  assert.equal(i18nT('ru', 'stageBadgeCampaign', { n: 3, total: 10 }), 'ЭТАП 3/10');
  assert.ok(Array.isArray(getLocaleEntry('ru', 'tourStepsV2')));
  assert.equal(i18nT('ru', '__nonexistent_key__'), '__nonexistent_key__');

  let fetchCalls = 0;
  const prevEn = getLocalePack('en');
  const mockPack = { greeting: 'Hi {name}!' };
  try {
    const loaded = await loadLocale('en', {
      force: true,
      fetcher: async (url) => {
        fetchCalls += 1;
        assert.ok(url.endsWith('/en.json'));
        return { ok: true, json: async () => mockPack };
      },
    });
    assert.equal(fetchCalls, 1);
    assert.equal(loaded.greeting, 'Hi {name}!');
    assert.equal(i18nT('en', 'greeting', { name: 'Matt' }), 'Hi Matt!');
  } finally {
    if (prevEn && Object.keys(prevEn).length) registerLocale('en', prevEn);
  }
});

test('i18n catalogs ru.json and en.json have 100% key/placeholder parity, 0 Cyrillic in EN, and canonical glossary', () => {
  assert.equal(hasLocalePack('ru'), true, 'ru.json must preload synchronously in Node');
  assert.equal(hasLocalePack('en'), true, 'en.json must preload synchronously in Node');

  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  const flattenLeaves = (obj, prefix = '', out = new Map()) => {
    if (Array.isArray(obj)) {
      out.set(prefix, { type: 'array', length: obj.length });
      obj.forEach((item, idx) => flattenLeaves(item, `${prefix}[${idx}]`, out));
      return out;
    }
    if (obj && typeof obj === 'object') {
      out.set(prefix, { type: 'object', length: Object.keys(obj).length });
      for (const [k, v] of Object.entries(obj)) {
        flattenLeaves(v, prefix ? `${prefix}.${k}` : k, out);
      }
      return out;
    }
    out.set(prefix, { type: typeof obj, value: obj });
    return out;
  };

  const ruMap = flattenLeaves(ru);
  const enMap = flattenLeaves(en);

  const missingInEn = [...ruMap.keys()].filter((k) => !enMap.has(k));
  const extraInEn = [...enMap.keys()].filter((k) => !ruMap.has(k));
  assert.deepEqual(missingInEn, [], `Keys missing in en.json: ${missingInEn.slice(0, 10).join(', ')}`);
  assert.deepEqual(extraInEn, [], `Unexpected extra keys in en.json: ${extraInEn.slice(0, 10).join(', ')}`);

  const cyrillicRe = /[А-Яа-яЁё]/;
  const placeholderRe = /\{(\w+)\}/g;
  const extractVars = (str) => [...new Set([...str.matchAll(placeholderRe)].map((m) => m[1]))].sort();

  for (const [key, ruLeaf] of ruMap.entries()) {
    const enLeaf = enMap.get(key);
    assert.equal(enLeaf.type, ruLeaf.type, `Type mismatch at ${key}`);
    if (ruLeaf.type === 'array') {
      assert.equal(enLeaf.length, ruLeaf.length, `Array length mismatch at ${key}`);
    }
    if (ruLeaf.type === 'string') {
      assert.ok(ruLeaf.value.trim().length > 0, `Empty RU string at ${key}`);
      assert.ok(enLeaf.value.trim().length > 0, `Empty EN string at ${key}`);
      assert.equal(cyrillicRe.test(enLeaf.value), false, `Cyrillic leaked into en.json at ${key}: ${enLeaf.value}`);
      assert.equal(/[«»]/.test(enLeaf.value), false, `Russian guillemets in en.json at ${key}: ${enLeaf.value}`);
      assert.equal(enLeaf.value.includes('--'), false, `Double hyphen "--" in en.json at ${key}: ${enLeaf.value}`);
      assert.deepEqual(extractVars(enLeaf.value), extractVars(ruLeaf.value), `Placeholder mismatch at ${key}`);
    }
  }

  // Canonical GLOSSARY.md checks on Ticket 02 surface
  assert.equal(en.title, 'Skill Grill');
  assert.ok(en.menuLevelsBtn.includes('Ship Week'));
  assert.equal(en.zoneSmart, 'Smart Zone');
  assert.equal(en.meterRepoHealth, 'Repo Health');
  assert.equal(en.meterHours, 'Hours to Ship');
  assert.equal(en.shiftDay, 'Day Shift');
  assert.equal(en.shiftNight, 'Night Shift');
  assert.equal(en.shelfTitle, 'Repo Files');
  assert.ok(en.stackTitle.includes("Bot's Context"), `stackTitle should use Bot's Context: ${en.stackTitle}`);
  assert.ok(en.modesRunTitle.includes('Free Run'));
  assert.match(en.dailyBadge, /Daily Grill/i);
  assert.ok(en.codexModalTitle.includes('Skill Codex'));
  assert.ok(en.codexModalTitle.includes('20 skills + 5 phase boundaries'));
  assert.ok(ru.codexModalTitle.includes('20 скиллов + 5 границ фазы'));
  assert.ok(en.tomorrowPlanTitle.includes("Tomorrow's Plan"));
  assert.equal(Array.isArray(en.tourStepsV2) && en.tourStepsV2.length, 4);
  assert.equal(typeof en.docTitle, 'string');
  assert.equal(typeof en.langSwitchTitle, 'string');
  assert.equal(typeof en.guideTitle, 'string');
  assert.equal(typeof en.guideCodexBtn, 'string');
  assert.equal(en.guideTabRules, undefined, 'Duplicate guideTabRules key must be removed');
  assert.equal(en.guideTabSkills, undefined, 'Duplicate guideTabSkills key must be removed');
  assert.equal(typeof en.guideKeys, 'string');
});

test('getViewModel(S, locale) localizes HUD, shift, zones, skills, and boundaries without mutating S', () => {
  const { api } = loadKernel();
  startCampaign(api, 7);
  api.legalActions(); // ensure initial handSlots are populated just as in live play
  const stateBefore = api.state();
  const snapshotCopy = JSON.parse(JSON.stringify(stateBefore));

  const vmRu = getViewModel(stateBefore, 'ru');
  const vmEn = getViewModel(stateBefore, 'en');
  const vmDefault = getViewModel(stateBefore);

  // Switching locales via getViewModel must never mutate state S
  assert.deepEqual(JSON.parse(JSON.stringify(stateBefore)), snapshotCopy, 'getViewModel must never mutate state S');
  assert.equal(vmDefault.resources.hoursLabel, vmEn.resources.hoursLabel);

  // RU vs EN resources, zones, shifts
  assert.ok(vmRu.resources.hoursLabel.includes('час'));
  assert.ok(/\bhours?\b/.test(vmEn.resources.hoursLabel), `Expected EN hoursLabel, got ${vmEn.resources.hoursLabel}`);
  assert.equal(vmRu.resources.zone.label, 'Умная зона');
  assert.equal(vmEn.resources.zone.label, 'Smart Zone');
  assert.equal(vmEn.bot.zone.label, 'Smart Zone');
  assert.equal(vmRu.shift.label, 'Дневная смена');
  assert.equal(vmEn.shift.label, 'Day Shift');
  assert.equal(vmEn.shift.subtitle, 'Scope & plan');

  // Action cards & boundaries in EN contain zero Cyrillic
  const cyrillicRe = /[А-Яа-яЁё]/;
  assert.ok(vmEn.actions.skills.length > 0);
  for (const act of [...vmEn.actions.skills, ...vmEn.actions.boundaries]) {
    assert.equal(cyrillicRe.test(act.label), false, `EN action ${act.id} leaked Cyrillic: ${act.label}`);
    assert.equal(cyrillicRe.test(act.cmd), false, `EN action ${act.id} cmd leaked Cyrillic: ${act.cmd}`);
  }
  const waitEn = vmEn.actions.all.find((a) => a.id === 'wait');
  assert.ok(waitEn && waitEn.cmd === 'Wait' && !cyrillicRe.test(waitEn.label));

  // Verify Risk Zone, Dumb Zone, Night Shift, and dynamic Wayfinder branch label in EN
  const sMod = api.state();
  sMod.contextK = 120;
  sMod.zone = getContextZone(120);
  sMod.shiftMeta = { id: 'night', label: 'Ночная смена', subtitle: 'Автономная сборка' };
  sMod.mission.num = 8;
  sMod.mission.epicScale = true;
  sMod.mission.wayfound = false;
  sMod.shelf.docsAgents = true;
  sMod.shelf.wayfinderMap = { resolved: 0, total: 2, destination: 'spec', tickets: [] };
  sMod.handSlots = ['wayfinder', 'implement', null, null, null];
  const vmRiskEn = getViewModel(sMod, 'en');
  assert.equal(vmRiskEn.resources.zone.label, 'Risk Zone');
  assert.equal(vmRiskEn.shift.label, 'Night Shift');
  assert.equal(vmRiskEn.shift.subtitle, 'Time to run the build');
  const wfEn = vmRiskEn.actions.skills.find((a) => a.id === 'wayfinder');
  assert.ok(wfEn, 'wayfinder must be present in skills');
  assert.equal(wfEn.label, 'Close branch (1/2)');

  sMod.contextK = 155;
  sMod.zone = getContextZone(155);
  assert.equal(getViewModel(sMod, 'en').resources.zone.label, 'Tactical Tornado');
});

test('Ticket 03 (Slice 1): Stack, Shelf, Symptoms, Trail, Rank are locale-agnostic in S and support legacy v3 fallback', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. Engine-generated stack blocks store msgKey (no Russian label in S.stack) and render in RU & EN
  resetSandbox(api, 11);
  api.step('setup');
  api.step('grill');
  api.step('to-spec');
  api.step('to-tickets');
  const stFlow = api.state();
  assert.equal(stFlow.zone.label, undefined, 'S.zone must not store localized label');
  assert.equal(stFlow.shiftMeta.label, undefined, 'S.shiftMeta must not store localized label');

  const engineBlocks = stFlow.stack.filter((b) => b.msgKey);
  assert.ok(engineBlocks.length >= 4, 'Engine actions must push blocks with msgKey');
  for (const b of engineBlocks) {
    assert.equal(b.label, undefined, `Engine stack block ${b.id} must not store raw label`);
  }

  const vmFlowRu = getViewModel(stFlow, 'ru');
  const vmFlowEn = getViewModel(stFlow, 'en');
  for (const b of vmFlowEn.stack.filter((x) => x.msgKey)) {
    assert.ok(b.label && !cyrillicRe.test(b.label), `EN stack block leaked Cyrillic: ${b.label}`);
  }
  assert.ok(vmFlowRu.stack.some((b) => b.label.includes('SPEC.md')));
  assert.ok(vmFlowEn.stack.some((b) => b.label.includes('SPEC.md')));

  // Compacted Summary renders localized in RU & EN without raw label in S (roguelite_v1 for Rank + /compact on Stage 4)
  jumpRogueliteStage(api, 11, 3);
  api.step('compact');
  const stCompact = api.state();
  assert.equal(stCompact.stack[0].msgKey, 'stack_compact_summary');
  assert.equal(stCompact.stack[0].label, undefined);
  assert.equal(getViewModel(stCompact, 'ru').stack[0].label, 'Сжатый пересказ');
  assert.equal(getViewModel(stCompact, 'en').stack[0].label, 'Compacted Summary');

  // 2. Shelf items, Symptoms, Rank, and Trail effects in EN have 0 Cyrillic
  const sAll = api.state();
  sAll.shelf = {
    docsAgents: true,
    glossary: true,
    adrCount: 2,
    archCandidates: [],
    archDebtCleared: true,
    retroChips: ['tdd_seams', 'double_review'],
    denisBombs: [],
    spec: true,
    tickets: true,
    ticketsTotal: 3,
    ticketsDoneCount: 1,
    prototypeBranch: true,
    researchDoc: true,
    questionnaireDoc: true,
    wizardScript: true,
    wayfinderMap: {
      destination: 'spec',
      total: 2,
      resolved: 1,
      tickets: [
        { id: 'wf-1', titleKey: 'shelf_wf_default_1', resolved: true },
        { id: 'wf-2', titleKey: 'shelf_wf_default_2', resolved: false },
      ],
    },
  };
  sAll.mission.jargonFog = true;
  sAll.mission.jargonCleared = false;
  sAll.mission.backlogChaos = true;
  sAll.mission.triaged = false;
  sAll.mission.bugActive = true;
  sAll.mission.bugFixed = false;
  sAll.mission.externalUnknown = true;
  sAll.mission.researched = false;
  sAll.mission.stakeholderBlocked = true;
  sAll.mission.questionnaireDone = false;
  sAll.mission.epicScale = true;
  sAll.mission.wayfound = false;
  sAll.mission.mudDebt = true;
  sAll.mission.archRefactored = false;
  sAll.mission.uiFog = true;
  sAll.mission.prototypeReturned = false;
  sAll.mission.humanWall = true;
  sAll.mission.wizardDone = false;
  sAll.mission.trailEffects = [
    { id: 'missing-glossary-jargon', msgKey: 'core_trail_missing_glossary' },
    { id: 'unresolved-debt-tax', msgKey: 'core_trail_debt_tax', msgParams: { taxK: 6, riskAdd: 14 } },
    { id: 'debt-echo-bug', msgKey: 'core_trail_debt_echo_bug' },
    { id: 'fresh-glossary-overtime', msgKey: 'core_trail_fresh_glossary_overtime' },
  ];
  const vmAllEn = getViewModel(sAll, 'en');
  assert.ok(vmAllEn.shelf.length >= 11);
  assert.equal(vmAllEn.shelf.some((item) => item.id === 'subagent-report'), false, 'Subagent must never render a phantom file card in Repo Files');
  for (const item of vmAllEn.shelf) {
    assert.ok(item.label && !cyrillicRe.test(item.label), `EN shelf item ${item.id} leaked Cyrillic: ${item.label}`);
    if (Array.isArray(item.tickets)) {
      for (const tk of item.tickets) {
        assert.ok(tk.title && !cyrillicRe.test(tk.title), `EN wayfinder ticket leaked Cyrillic: ${tk.title}`);
      }
    }
  }
  assert.ok(vmAllEn.mission.allSymptoms.length >= 9);
  for (const sym of vmAllEn.mission.allSymptoms) {
    assert.ok(sym.label && !cyrillicRe.test(sym.label), `EN symptom ${sym.id} leaked Cyrillic: ${sym.label}`);
  }
  for (const tr of vmAllEn.mission.trailEffects) {
    assert.ok(tr.label && !cyrillicRe.test(tr.label), `EN trail effect ${tr.id} leaked Cyrillic: ${tr.label}`);
  }
  assert.ok(vmAllEn.rank.label && !cyrillicRe.test(vmAllEn.rank.label), `EN rank leaked Cyrillic: ${vmAllEn.rank.label}`);

  // 3. Legacy v3 save compatibility (raw pre-rendered strings with no msgKey)
  const legacyState = api.state();
  legacyState.stack = [
    { id: 'v3-1', kind: 'compact', label: 'Сжатый пересказ', tokensK: 40, noise: true, jargon: false, ephemeral: true, compacted: true, clarified: false },
  ];
  legacyState.mission.trailEffects = [{ id: 'legacy-tr', label: 'Старый шлейф' }];
  legacyState.lastStamp = 'СТАРЫЙ ШТАМП';
  legacyState.lastConsequence = 'Старое последствие без ключа.';
  legacyState.lastBark = { speaker: 'matt', emotion: 'calm', text: 'Старый bark.' };
  const vmLegacyEn = getViewModel(legacyState, 'en');
  assert.equal(vmLegacyEn.stack[0].label, 'Сжатый пересказ');
  assert.equal(vmLegacyEn.mission.trailEffects[0].label, 'Старый шлейф');
  assert.equal(vmLegacyEn.feedback.stamp, 'СТАРЫЙ ШТАМП');
  assert.equal(vmLegacyEn.feedback.consequence, 'Старое последствие без ключа.');
  assert.equal(vmLegacyEn.feedback.bark.text, 'Старый bark.');
});

test('Ticket 03 (Slice 2): All 4 Tactical Dilemmas and all 15 Retro Chips render with 0 Cyrillic in EN and respect length budgets', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;

  // Trigger all 4 dilemmas via state flags on a Stage 6 state (all skills known)
  jumpRogueliteStage(api, 11, 5);
  const stDil = api.state();
  stDil.mission.num = 10;
  stDil.mission.grilled = false;
  stDil.mission.mudDebt = true;
  stDil.mission.archSurveyed = false;
  stDil.mission.archRefactored = false;
  stDil.mission.multiTicket = true;
  stDil.mission.ticketsDone = true;
  stDil.mission.humanWall = false;
  stDil.contextK = 120;

  const vmDilRu = getViewModel(stDil, 'ru');
  const vmDilEn = getViewModel(stDil, 'en');
  assert.equal(vmDilEn.mission.activeDilemmas.length, 4, 'All 4 dilemmas must be active');
  assert.equal(vmDilRu.mission.activeDilemmas.length, 4);
  for (let i = 0; i < 4; i++) {
    const dEn = vmDilEn.mission.activeDilemmas[i];
    const dRu = vmDilRu.mission.activeDilemmas[i];
    assert.ok(dEn.title && !cyrillicRe.test(dEn.title), `EN dilemma ${dEn.id} title leaked Cyrillic: ${dEn.title}`);
    assert.ok(dEn.summary && !cyrillicRe.test(dEn.summary), `EN dilemma ${dEn.id} summary leaked Cyrillic: ${dEn.summary}`);
    assert.notEqual(dEn.title, dRu.title, `EN dilemma ${dEn.id} title must differ from RU`);
  }

  // Test all 19 Retro Chips (12 standard + 7 cursed) in both synergies and mission.retroChoices
  const allChipIds = RETRO_UPGRADES.map((u) => u.id);
  assert.equal(allChipIds.length, 19);
  stDil.shelf.retroChips = allChipIds.slice();
  stDil.mission.retroWindow = true;
  stDil.mission.retroChoices = allChipIds.slice();

  const vmChipsRu = getViewModel(stDil, 'ru');
  const vmChipsEn = getViewModel(stDil, 'en');
  assert.equal(vmChipsEn.synergies.length, 19);
  assert.equal(vmChipsEn.mission.retroChoices.length, 19);
  for (const list of [vmChipsEn.synergies, vmChipsEn.mission.retroChoices]) {
    for (const chip of list) {
      assert.ok(chip.name && !cyrillicRe.test(chip.name), `EN chip ${chip.id} name leaked Cyrillic: ${chip.name}`);
      assert.ok(chip.effect && !cyrillicRe.test(chip.effect), `EN chip ${chip.id} effect leaked Cyrillic: ${chip.effect}`);
      assert.ok(chip.bark && chip.bark.text && !cyrillicRe.test(chip.bark.text), `EN chip ${chip.id} bark leaked Cyrillic: ${chip.bark && chip.bark.text}`);
      assert.ok(chip.bark.text.length <= 45, `EN chip ${chip.id} bark > 45 (${chip.bark.text.length}): ${chip.bark.text}`);
    }
  }
  for (const chip of vmChipsRu.synergies) {
    assert.ok(chip.bark && chip.bark.text.length <= 45, `RU chip ${chip.id} bark > 45 (${chip.bark.text.length}): ${chip.bark.text}`);
  }
});

test('Ticket 03 (Slice 3): Core feedback (stamps, consequences, barks, events) & /code-review modal are locale-agnostic with 0 Cyrillic in EN', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;

  const hasRawScenarioParam = (desc) => {
    if (!desc || typeof desc !== 'object') return false;
    if (typeof desc.raw === 'string') return true;
    if (desc.params && typeof desc.params === 'object') {
      return Object.values(desc.params).some((v) => hasRawScenarioParam(v));
    }
    return false;
  };

  const assertFeedbackClean = (st, label, { allowScenarioRaw = false } = {}) => {
    const vmRu = getViewModel(st, 'ru');
    const vmEn = getViewModel(st, 'en');
    // S stores structured descriptors (not raw Russian strings)
    if (st.lastStamp && typeof st.lastStamp === 'string') {
      assert.equal(cyrillicRe.test(st.lastStamp), false, `${label}: S.lastStamp stored raw Cyrillic: ${st.lastStamp}`);
    }
    if (st.lastConsequence && typeof st.lastConsequence === 'string') {
      assert.equal(cyrillicRe.test(st.lastConsequence), false, `${label}: S.lastConsequence stored raw Cyrillic: ${st.lastConsequence}`);
    }
    if (st.lastBark && typeof st.lastBark.text === 'string' && !st.lastBark.msgKey && !(allowScenarioRaw && st.mission && st.mission.activeMidEvent)) {
      assert.equal(cyrillicRe.test(st.lastBark.text), false, `${label}: S.lastBark stored raw Cyrillic: ${st.lastBark.text}`);
    }
    // EN ViewModel has 0 Cyrillic and respects budgets
    assert.ok(vmEn.feedback.stamp && !cyrillicRe.test(vmEn.feedback.stamp), `${label}: EN stamp leaked Cyrillic: ${vmEn.feedback.stamp}`);
    assert.ok(vmEn.feedback.stamp.length <= 45, `${label}: EN stamp > 45 (${vmEn.feedback.stamp.length}): ${vmEn.feedback.stamp}`);
    if (!(allowScenarioRaw && hasRawScenarioParam(st.lastConsequence))) {
      assert.ok(vmEn.feedback.consequence && !cyrillicRe.test(vmEn.feedback.consequence), `${label}: EN consequence leaked Cyrillic: ${vmEn.feedback.consequence}`);
    }
    assert.ok(vmEn.feedback.consequence.length <= 125, `${label}: EN consequence > 125 (${vmEn.feedback.consequence.length}): ${vmEn.feedback.consequence}`);
    if (vmEn.feedback.bark && !(allowScenarioRaw && st.lastBark && !st.lastBark.msgKey && st.mission && st.mission.activeMidEvent)) {
      assert.ok(vmEn.feedback.bark.text && !cyrillicRe.test(vmEn.feedback.bark.text), `${label}: EN bark leaked Cyrillic: ${vmEn.feedback.bark.text}`);
      assert.ok(vmEn.feedback.bark.text.length <= 45, `${label}: EN bark > 45 (${vmEn.feedback.bark.text.length}): ${vmEn.feedback.bark.text}`);
    }
    // RU ViewModel respects budgets
    assert.ok(vmRu.feedback.stamp.length <= 45, `${label}: RU stamp > 45 (${vmRu.feedback.stamp.length}): ${vmRu.feedback.stamp}`);
    assert.ok(vmRu.feedback.consequence.length <= 125, `${label}: RU consequence > 125 (${vmRu.feedback.consequence.length}): ${vmRu.feedback.consequence}`);
    if (vmRu.feedback.bark) {
      assert.ok(vmRu.feedback.bark.text.length <= 45, `${label}: RU bark > 45 (${vmRu.feedback.bark.text.length}): ${vmRu.feedback.bark.text}`);
    }
  };

  // Exercise core campaign path across all 10 stages via recommendAction
  resetSandbox(api, 11);
  let steps = 0;
  while (api.status() === 'playing' && steps++ < 140) {
    const rec = GAME_RULES.recommendAction(api.state(), publicLegal(api));
    api.step(rec);
    assertFeedbackClean(api.state(), `campaign step ${steps} (${rec})`, { allowScenarioRaw: true });
  }
  assert.equal(api.status(), 'won');

  // Verify subagent, arch, and wayfinder with msgKey-backed blocks/candidates/tickets produce 0 Cyrillic in EN
  jumpV2Stage(api, 11, 5);
  const sCore = api.state();
  sCore.stack = [{ id: 'n1', kind: 'logs', msgKey: 'stack_gremlin_noise', tokensK: 40, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sCore.mission.archCandidateTitle = '';
  sCore.mission.mudDebt = true;
  sCore.mission.archSurveyed = false;
  sCore.mission.epicScale = true;
  sCore.mission.wayfound = false;
  sCore.mission.wayfinderConfig = null;
  sCore.shelf.docsAgents = true;
  api.restore(sCore);
  api.step('subagent');
  assertFeedbackClean(api.state(), 'subagent(msgKey)');
  api.step('arch');
  assertFeedbackClean(api.state(), 'arch(default)');
  api.step('wayfinder');
  assertFeedbackClean(api.state(), 'wayfinder(chart)');
  api.step('clear');
  assertFeedbackClean(api.state(), 'clear(wayfinder)');
  api.step('wayfinder');
  assertFeedbackClean(api.state(), 'wayfinder(ticket 1)');

  // Exercise Tactical Tornado + /compact + /wait + /clear + /code-review choice modal (both Standards & Spec)
  jumpV2Stage(api, 7, 4);
  const sTorn = api.state();
  sTorn.stack = [{ id: 'big', kind: 'logs', msgKey: 'stack_gremlin_noise', tokensK: 138, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sTorn.mission.jargonFog = false;
  sTorn.mission.jargonCleared = true;
  api.restore(sTorn);
  api.step('grill'); // Tactical Tornado
  assertFeedbackClean(api.state(), 'tacticalTornado');
  api.step('compact');
  assertFeedbackClean(api.state(), 'compact');
  api.step('wait');
  assertFeedbackClean(api.state(), 'wait');

  // Trigger /code-review choice modal (Standards & Spec)
  for (const wantStandards of [true, false]) {
    jumpV2Stage(api, 19, 3);
    const sRev = api.state();
    sRev.shelf.glossary = !wantStandards;
    sRev.mission.mudDebt = wantStandards;
    sRev.mission.archRefactored = false;
    sRev.mission.tutorial = false;
    sRev.mission.jargonFog = false; sRev.mission.jargonCleared = true;
    sRev.mission.uiFog = false; sRev.mission.prototyped = true; sRev.mission.prototypeReturned = true;
    sRev.mission.grilled = true; sRev.mission.grillSource = 'shelf';
    sRev.mission.multiTicket = false;
    sRev.mission.windowCompacted = true;
    sRev.mission.reviewBouncedOnce = false;
    sRev.stack = [{ id: 'c1', kind: 'compact', msgKey: 'stack_compact_summary', tokensK: 108, noise: true, jargon: false, ephemeral: true, compacted: true, clarified: false }];
    api.restore(sRev);
    // Find a turn that triggers review bounce
    let bounced = false;
    for (let t = 0; t < 20 && !bounced; t++) {
      const sTry = JSON.parse(JSON.stringify(sRev));
      sTry.turn = t;
      api.restore(sTry);
      api.step('implement');
      if (api.state().mission.pendingReviewChoice) bounced = true;
    }
    assert.equal(bounced, true, `Must trigger review bounce (standards=${wantStandards})`);
    const stPc = api.state();
    const pcRaw = stPc.mission.pendingReviewChoice;
    assert.ok(pcRaw.titleKey && pcRaw.textKey && pcRaw.barkKey, 'pendingReviewChoice must store structured keys');
    assert.equal(pcRaw.text, undefined, 'pendingReviewChoice must not store raw Russian text');
    assertFeedbackClean(stPc, `reviewChoice(standards=${wantStandards})`);
    const pcEn = getViewModel(stPc, 'en').mission.pendingReviewChoice;
    assert.ok(pcEn.title && !cyrillicRe.test(pcEn.title), `EN review title leaked Cyrillic: ${pcEn.title}`);
    assert.ok(pcEn.text && !cyrillicRe.test(pcEn.text), `EN review text leaked Cyrillic: ${pcEn.text}`);
    assert.ok(pcEn.bark && !cyrillicRe.test(pcEn.bark), `EN review bark leaked Cyrillic: ${pcEn.bark}`);
    api.step(wantStandards ? 'review_fix' : 'review_push');
    assertFeedbackClean(api.state(), wantStandards ? 'review_fix' : 'review_push');
  }
});

test('Ticket 03 (Slice 4): Matt P hints (all 26 reasons) and post-stage Debrief log render with 0 Cyrillic in EN + legacy fallback', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;
  const ruDict = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const enDict = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. Live requestHint(S, 'en') across multiple stages & actions
  resetSandbox(api, 11);
  const seenHintActions = new Set();
  for (let i = 0; i < 8; i++) {
    const hRu = requestHint(api.state(), 'ru');
    const hEn = requestHint(api.state(), 'en');
    assert.equal(hEn.actionId, hRu.actionId, 'Hint actionId must be identical across locales');
    seenHintActions.add(hEn.actionId);
    assert.ok(hEn.bark && !cyrillicRe.test(hEn.bark), `EN hint bark leaked Cyrillic: ${hEn.bark}`);
    assert.ok(hEn.bark.length <= 45, `EN hint bark > 45: ${hEn.bark}`);
    assert.ok(hEn.text && !cyrillicRe.test(hEn.text), `EN hint text leaked Cyrillic (${hEn.actionId}): ${hEn.text}`);
    assert.ok(hEn.text.length <= 125, `EN hint text > 125 (${hEn.actionId}): ${hEn.text}`);
    assert.notEqual(hEn.text, hRu.text);
    api.step(hEn.actionId);
  }
  assert.ok(seenHintActions.size >= 4);

  // All 26 hint reason keys + default + bark exist in ru.json & en.json with 0 Cyrillic in EN
  const hintActionKeys = [
    'setup', 'grill', 'grill-me', 'wait-what', 'triage', 'diagnose', 'research', 'arch',
    'questionnaire', 'wizard', 'wayfinder', 'handoff', 'prototype', 'to-spec', 'to-tickets',
    'implement-spec', 'implement', 'clear', 'compact', 'subagent', 'retro-a', 'retro-log',
    'review_fix', 'review_push', 'choose_node_0', 'finish_run',
  ];
  for (const act of hintActionKeys) {
    const k = `hint_${act}`;
    assert.equal(typeof ruDict[k], 'string', `Missing RU key ${k}`);
    assert.equal(typeof enDict[k], 'string', `Missing EN key ${k}`);
    assert.equal(cyrillicRe.test(enDict[k]), false, `EN ${k} leaked Cyrillic: ${enDict[k]}`);
    assert.ok(enDict[k].length <= 125, `EN ${k} > 125 (${enDict[k].length}): ${enDict[k]}`);
  }
  assert.equal(cyrillicRe.test(enDict.hint_default), false);
  assert.equal(cyrillicRe.test(enDict.hint_matt_bark), false);

  // 2. Post-stage Debrief log in getViewModel(S, locale)
  startCampaign(api, 11);
  assert.equal(api.step('to-spec'), true, 'to-spec must be legal on Stage 1 opening');
  api.step('setup');
  api.step('grill');
  const stDeb = api.state();
  const vmDebRu = getViewModel(stDeb, 'ru');
  const vmDebEn = getViewModel(stDeb, 'en');
  assert.ok(vmDebEn.debrief, 'getViewModel must expose debrief');
  assert.ok(vmDebEn.debrief.title && !cyrillicRe.test(vmDebEn.debrief.title), `EN debrief title leaked Cyrillic: ${vmDebEn.debrief.title}`);
  assert.ok(vmDebRu.debrief.title.includes('Разбор'));
  assert.equal(vmDebEn.debrief.entries.length, stDeb.levelLog.length);
  const badEn = vmDebEn.debrief.entries.find((e) => !e.ok);
  assert.ok(badEn, 'Debrief must include the mistake entry');
  assert.equal(badEn.rolledBack, true);
  assert.ok(badEn.actionCmd && !cyrillicRe.test(badEn.actionCmd));
  assert.ok(badEn.recCmd && !cyrillicRe.test(badEn.recCmd));

  // Legacy v3 debrief entry fallback (malformed/raw string entry) must not crash
  const stLegacyDeb = api.state();
  stLegacyDeb.levelLog.push({ action: 'custom_legacy', ok: false, label: 'Старый ход v3', rec: '' });
  const vmLegDebEn = getViewModel(stLegacyDeb, 'en');
  const lastEntry = vmLegDebEn.debrief.entries[vmLegDebEn.debrief.entries.length - 1];
  assert.equal(lastEntry.actionCmd, 'Старый ход v3');
});

// =========================================================================
// 2. Stack vs Shelf Physics, Smooth Zones & Day/Night Shift
// =========================================================================

test('Smooth context zones: Smart (0-100k) -> Risk (101-145k) -> Dumb/Tornado (>145k)', () => {
  assert.equal(getContextZone(0).id, 'smart');
  assert.equal(getContextZone(100).id, 'smart');
  assert.equal(getContextZone(101).id, 'risk');
  assert.equal(getContextZone(145).id, 'risk');
  assert.equal(getContextZone(146).id, 'dumb');
  assert.equal(getContextZone(160).tornado, true);

  // Pushing past 145k triggers Tactical Tornado (garbage block + repoHealth damage in roguelite_v1 + botEmotion='tornado')
  const { api } = loadKernel();
  jumpRogueliteStage(api, 7, 4); // roguelite_v1 stage starts ~102k
  const s0 = api.state();
  s0.stack = [{ id: 'big', kind: 'logs', label: 'Логи', tokensK: 138, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  s0.mission.jargonFog = false;
  s0.mission.jargonCleared = true;
  api.restore(s0);

  const healthBefore = api.state().repoHealth;
  api.step('grill'); // +22k -> >145k -> Tornado!
  const s1 = api.state();
  assert.equal(s1.ok, false);
  assert.equal(s1.lastNotice, 'tacticalTornado');
  assert.equal(s1.zone.id, 'dumb');
  assert.equal(s1.botEmotion, 'tornado');
  assert.ok(s1.repoHealth < healthBefore);
  assert.equal(s1.trail.tornadoHits, 1);
  assert.ok(s1.stack.some((b) => b.kind === 'tornado'));
});

test('Stack vs Shelf: /clear flushes Stack to 0k while Shelf survives; /compact creates murky gray block', () => {
  const { api } = loadKernel();
  resetSandbox(api, 11);
  api.step('setup');
  api.step('grill');
  api.step('to-spec');
  api.step('to-tickets');
  assert.ok(api.state().contextK > 40);
  assert.equal(api.state().shelf.docsAgents, true);
  assert.equal(api.state().shelf.glossary, true);
  assert.equal(api.state().shelf.spec, true);
  assert.equal(api.state().shelf.tickets, true);
  assert.equal(api.state().shift, 'night');

  api.step('clear');
  const afterClear = api.state();
  assert.equal(afterClear.contextK, 0);
  assert.equal(afterClear.stack.length, 0);
  assert.equal(afterClear.shelf.docsAgents, true);
  assert.equal(afterClear.shelf.glossary, true);
  assert.equal(afterClear.shelf.spec, true);
  assert.equal(afterClear.shelf.tickets, true);

  // /compact collapses Stack into a single compacted block
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4 (~96k start)
  const beforeK = api.state().contextK;
  assert.ok(beforeK >= 85);
  api.step('compact');
  const afterCompact = api.state();
  assert.equal(afterCompact.ok, true);
  assert.equal(afterCompact.stack.length, 1);
  assert.equal(afterCompact.stack[0].kind, 'compact');
  assert.equal(afterCompact.stack[0].compacted, true);
  assert.equal(getViewModel(afterCompact, 'ru').stack[0].label, 'Сжатый пересказ');
  assert.equal(getViewModel(afterCompact, 'en').stack[0].label, 'Compacted Summary');
  assert.ok(afterCompact.contextK < beforeK);
  assert.equal(afterCompact.mission.windowCompacted, true);
});

// =========================================================================
// 3. All 4 Tactical Dilemmas (Both Branches Legal!) + Subagent
// =========================================================================

test('Dilemma 1: /grill-me is legal on in-repo Stage 5+ (cheaper, Stack-only, wiped by /clear) vs /grill-with-docs (Shelf GLOSSARY.md)', () => {
  const { api } = loadKernel();
  const setupInRepoDilemma1 = () => {
    jumpRogueliteStage(api, 11, 7); // Stage 8 is curated in-repo with Dilemma 1 (D1)
    const st = api.state();
    st.shelf.glossary = false;
    st.shelf.adrCount = 0;
    st.mission.stakeholderBlocked = false;
    st.mission.questionnaireDone = true;
    st.mission.humanWall = false;
    st.mission.wizardDone = true;
    api.restore(st);
  };

  setupInRepoDilemma1();
  const hand = api.legalActions().map((a) => a.id);
  assert.ok(hand.includes('grill') && hand.includes('grill-me'), 'In-repo Stage 8 hand must guarantee both sides of Dilemma 1');
  assert.ok(
    getViewModel(api.state()).mission.activeDilemmas.some((d) => d.id === 'grill-vs-docs'),
    'Dilemma 1 must be active before grilling',
  );

  const hoursBefore = api.state().hoursLeft;
  const kBefore = api.state().contextK;
  api.step('grill-me');
  const afterMe = api.state();
  assert.equal(afterMe.ok, true, '/grill-me MUST be legal, not a misalignment trap');
  assert.equal(afterMe.mission.grilled, true);
  assert.equal(afterMe.mission.grillSource, 'stack');
  assert.equal(afterMe.shelf.glossary, false);
  assert.equal(afterMe.trail.skippedGlossary, true);
  assert.equal(afterMe.hoursLeft, hoursBefore - 1);
  assert.ok(afterMe.contextK - kBefore <= 16);

  // Clearing Stack wipes ephemeral /grill-me understanding!
  api.step('clear');
  assert.equal(api.state().mission.grilled, false);
  assert.equal(api.state().lastNotice, 'clearWipedGrillMe');

  // Compare with /grill-with-docs: costs 2 hours, persists GLOSSARY.md + ADR on Shelf, cuts token cost
  setupInRepoDilemma1();
  const specCostBefore = GAME_RULES.tokenCost(api.state(), 'to-spec');
  const hBeforeDocs = api.state().hoursLeft;
  api.step('grill');
  const afterDocs = api.state();
  assert.equal(afterDocs.ok, true);
  assert.equal(afterDocs.hoursLeft, hBeforeDocs - 2);
  assert.equal(afterDocs.shelf.glossary, true);
  assert.equal(afterDocs.shelf.adrCount, 1);
  assert.ok(GAME_RULES.tokenCost(afterDocs, 'to-spec') < specCostBefore);
});

test('Dilemma 2 & Subagent: Risk Zone build carries deterministic review risk; Subagent offloads noise & removes bounce risk', () => {
  const { api } = loadKernel();
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4: ~96k noisy start
  const s = api.state();
  // Prepare a single-ticket Risk Zone build state to inspect risk directly
  s.mission.multiTicket = false;
  s.mission.grilled = true;
  s.mission.uiFog = false;
  s.mission.prototyped = true;
  s.mission.prototypeReturned = true;
  s.mission.specDone = true;
  s.mission.ticketsDone = true;
  api.restore(s);

  assert.ok(getReviewRisk(api.state(), 'implement') > 0, 'Building into Risk Zone must show deterministic review risk');

  // Calling Subagent offloads bulky noisy logs, returns a compact summary to Context Stack (when not free via subagent_pool),
  // drops review risk to 0%, and does NOT add a phantom file card to Repo Files (ADR 0006 — honest Subagent parity with Skill Codex)
  const sNoPool = api.state();
  sNoPool.shelf.retroChips = sNoPool.shelf.retroChips.filter((id) => id !== 'subagent_pool');
  api.restore(sNoPool);
  const kBefore = api.state().contextK;
  api.step('subagent');
  const afterSub = api.state();
  assert.equal(afterSub.ok, true);
  assert.equal(Boolean(afterSub.shelf.subagentReport), false, 'Subagent must NOT set shelf.subagentReport');
  assert.equal(afterSub.mission.subagentReviewed, true);
  assert.ok(afterSub.stack.some((b) => b.kind === 'subagent' && b.msgKey === 'stack_subagent_summary'), 'Subagent must return a compact summary block in Context Stack');
  const vmAfterSub = getViewModel(afterSub, 'en');
  assert.equal(vmAfterSub.shelf.some((item) => item.id === 'subagent-report'), false, 'Subagent must NOT add a phantom file card to Repo Files');
  assert.ok(afterSub.contextK < kBefore, 'Subagent should replace bulky noisy logs with compact summary');
  assert.equal(getReviewRisk(afterSub, 'implement'), 0, 'Subagent review drops bounce risk to 0%');
});

test('Dilemma 3: /improve-codebase-architecture is a SURVEY (not instant cure); both pay-debt and skip-debt paths work', () => {
  const { api } = loadKernel();
  // Path A: Skip debt completely -> legal! Saves hours, leaves unresolvedDebt trail (Stage 6 has externalUnknown -> /research first)
  jumpRogueliteStage(api, 11, 5); // Stage 6 (mudDebt + externalUnknown)
  {
    const st = api.state();
    st.run.day = 2;
    st.mission.grantsChip = true;
    api.restore(st);
  }
  const hand = api.legalActions().map((a) => a.id);
  assert.ok(hand.includes('arch') && hand.includes('implement'), 'Hand must guarantee both sides of Dilemma 3');
  api.step('research');
  api.step('implement');
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  const afterSkip = api.state();
  assert.equal(afterSkip.ok, true, 'Ball of Mud must NOT hard-block shipping a feature');
  assert.equal(afterSkip.mission.retroWindow, true);
  assert.equal(afterSkip.trail.unresolvedDebt, 1);
  assert.equal(afterSkip.shelf.archDebtCleared, false);

  // Path B: Survey via /improve-codebase-architecture -> puts candidate on Shelf -> /compact -> /grill-with-docs -> /clear -> /implement clears debt permanently!
  jumpRogueliteStage(api, 11, 5);
  const stMud = api.state();
  stMud.shelf.retroChips = []; // Test raw mudDebt tax
  stMud.hoursLeft = 9;
  stMud.hoursLimit = 9;
  api.restore(stMud);
  const costWithDebtRaw = GAME_RULES.tokenCost(api.state(), 'implement');
  assert.equal(SKILLS.arch.shortCmd, '/improve-codebase-architecture');
  assert.ok(api.actionTags('arch').includes('K16:follow'), 'arch must emit K16:follow per design/knowledge.json');
  assert.ok(GAME_RULES.getActiveDilemmas(api.state()).some((d) => d.id === 'debt-vs-speed'));
  api.step('research');
  api.step('arch');
  const afterSurvey = api.state();
  assert.equal(afterSurvey.ok, true);
  assert.equal(afterSurvey.mission.archSurveyed, true);
  assert.equal(afterSurvey.mission.archRefactored, false, 'Survey alone MUST NOT instantly cure mudDebt');
  const surveyConseqRu = getViewModel(afterSurvey, 'ru').feedback.consequence;
  assert.ok(surveyConseqRu.length <= 120, `archSurveyed consequence too long: ${surveyConseqRu.length}`);
  assert.equal(GAME_RULES.getActiveDilemmas(afterSurvey).some((d) => d.id === 'debt-vs-speed'), false, 'debt-vs-speed clears once archSurveyed');
  assert.ok(afterSurvey.shelf.archCandidates.length >= 1);

  api.step('compact');
  api.step('grill');
  assert.equal(api.state().ok, true);
  assert.equal(api.state().mission.archPlanned, true);

  api.step('clear');
  api.step('implement');
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  const afterRefactor = api.state();
  assert.equal(afterRefactor.ok, true);
  assert.ok(getViewModel(afterRefactor, 'ru').feedback.consequence.length <= 120);
  assert.equal(afterRefactor.shelf.archDebtCleared, true);
  assert.equal(afterRefactor.trail.unresolvedDebt, 0);
  assert.equal(afterRefactor.trail.archRefactors, 1);
  assert.ok(GAME_RULES.tokenCost(afterRefactor, 'implement') < costWithDebtRaw);
});

test('Dilemma 4: Serial /implement (needs /clear between tickets) vs parallel /implement-spec (NO parent /clear penalty!)', () => {
  const { api } = loadKernel();
  // Parallel /implement-spec right after /to-tickets WITHOUT /clear MUST succeed!
  jumpRogueliteStage(api, 11, 0);
  {
    const st = api.state();
    st.shelf.docsAgents = false;
    st.shelf.glossary = false;
    st.hoursLeft = 14;
    st.hoursLimit = 14;
    api.restore(st);
  }
  for (const a of ['setup', 'grill', 'to-spec', 'to-tickets']) {
    assert.equal(api.step(a), true);
  }
  const hand = api.legalActions().map((a) => a.id);
  assert.ok(hand.includes('implement') && hand.includes('implement-spec'), 'Hand must guarantee both sides of Dilemma 4');
  assert.equal(api.state().mission.planningInWindow, true);
  api.step('implement-spec');
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  assert.equal(api.state().ok, true, '/implement-spec must NOT penalize missing parent /clear');
  assert.ok(api.state().mission.retroWindow || api.state().mission.num === 2);

  // Serial /implement closes 1 ticket at a time and DOES require /clear between tickets
  jumpRogueliteStage(api, 11, 0);
  {
    const st = api.state();
    st.shelf.docsAgents = false;
    st.shelf.glossary = false;
    st.hoursLeft = 14;
    st.hoursLimit = 14;
    api.restore(st);
  }
  for (const a of ['setup', 'grill', 'to-spec', 'to-tickets', 'clear']) api.step(a);
  api.step('implement');
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  assert.equal(api.state().ok, true);
  assert.equal(api.state().mission.ticketsRemaining, 1);
  assert.equal(api.state().mission.implementDirtyInWindow, true);
  // Trying 2nd /implement without /clear fails
  api.step('implement');
  assert.equal(api.state().ok, false);
  assert.equal(api.state().lastNotice, 'needClearBetweenTickets');
  // Clearing and running 2nd /implement finishes cleanly
  api.step('clear');
  api.step('implement');
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  assert.equal(api.state().ok, true);
  assert.ok(api.state().mission.retroWindow || api.state().mission.num === 2);
});

// =========================================================================
// 4. All 5 Honest mattpocock/skills Rules + Second-Order Effects
// =========================================================================

test('Honest /diagnosing-bugs: completes full bug cycle in ONE window without /clear and opens /retro immediately', () => {
  const { api } = loadKernel();
  jumpRogueliteStage(api, 11, 2); // Stage 3 (bug_full_cycle, single-step /diagnosing-bugs)
  assert.equal(SKILLS.diagnose.modelInvoked, true);
  assert.ok(api.actionTags('diagnose').includes('K15:follow'), 'diagnose must emit K15:follow per design/knowledge.json');
  assert.equal(api.state().mission.bugOnly, true);
  api.step('subagent');
  api.step('diagnose'); // Full bug cycle in one window without /clear
  const s = api.state();
  assert.equal(s.ok, true);
  assert.equal(s.mission.bugFixed, true);
  assert.equal(s.mission.retroWindow, true, 'Full-cycle /diagnosing-bugs finishes into /retro in the SAME window');
  assert.deepEqual([...s.lastCascade], ['diagnosing-bugs', 'regression-test']);
});

test('Honest /wait-what: adds +6k (never subtracts tokens) and works WITHOUT /setup', () => {
  const { api } = loadKernel();
  jumpV2Stage(api, 11, 4); // Stage 5 (jargonFog)
  const s = api.state();
  s.shelf.docsAgents = false; // Unconfigured repo!
  api.restore(s);

  const kBefore = api.state().contextK;
  const expectedCost = GAME_RULES.tokenCost(api.state(), 'wait-what');
  assert.equal(expectedCost, 6);
  api.step('wait-what');
  const after = api.state();
  assert.equal(after.ok, true, '/wait-what must NOT require /setup');
  assert.equal(after.mission.jargonCleared, true);
  assert.equal(after.contextK, kBefore + 6, '/wait-what adds +6k, never removes tokens');
  assert.equal(after.stack.some((b) => b.jargon), false);
});

test('Honest /wayfinder: multi-session arc on Shelf (chart -> /clear -> pick branch 1 -> /clear -> branch 2)', () => {
  const { api } = loadKernel();
  jumpRogueliteStage(api, 11, 6); // Stage 7 roguelite_v1 (modal wayfinder_epic)
  // Session 1: chart the map (research branch auto-resolves in background)
  api.step('wayfinder');
  assert.equal(api.state().ok, true);
  assert.equal(api.state().lastNotice, 'wayfinderCharted');
  assert.equal(api.state().mission.wayfound, false);
  assert.equal(api.state().shelf.wayfinderMap.resolved, 1);
  assert.equal(api.state().shelf.wayfinderMap.total, 3);

  // Resolving in same session without /clear MUST fail!
  api.step('wayfinder');
  assert.equal(api.state().ok, false);
  assert.equal(api.state().lastNotice, 'wayfinderNeedClear');

  // Clear -> direct frontier branch cards in hand (no blocking modal!) -> resolve branch 1
  api.step('clear');
  assert.equal(api.state().ok, true);
  assert.equal(api.state().contextK, 0);
  assert.ok(api.state().shelf.wayfinderMap, 'wayfinderMap survives /clear on Shelf');
  assert.equal(Boolean(api.state().mission.pendingWayfinderChoice), false, 'directWayfinderBranchCards avoids blocking modal');
  const directLegal1 = api.legalActions().map((a) => a.id);
  assert.ok(directLegal1.includes('wayfinder_pick_wf-1') && directLegal1.includes('wayfinder_pick_wf-2'), `Expected direct wayfinder branch cards in hand, got ${directLegal1}`);
  api.step('wayfinder_pick_wf-1');
  assert.equal(api.state().ok, true);
  assert.equal(api.state().shelf.wayfinderMap.resolved, 2);
  assert.equal(api.state().mission.wayfound, false);

  // Clear -> resolve last branch directly from hand -> map cleared!
  api.step('clear');
  const directLegal2 = api.legalActions().map((a) => a.id);
  assert.ok(directLegal2.includes('wayfinder_pick_wf-2'), `Expected final direct branch card in hand, got ${directLegal2}`);
  api.step('wayfinder_pick_wf-2');
  assert.equal(api.state().ok, true);
  assert.equal(api.state().shelf.wayfinderMap.resolved, 3);
  assert.equal(api.state().mission.wayfound, true);
  assert.equal(api.state().mission.grilled, true);
});

test('Honest /retro: works BOTH before /clear (choice of 2) AND after /clear (log-based 1 chip, no deadlock)', () => {
  const { api } = loadKernel();
  // Before /clear: 2 distinct choices
  jumpV2Stage(api, 11, 2);
  api.step('subagent');
  api.step('diagnose');
  api.step('diagnose');
  assert.equal(api.state().mission.retroWindow, true);
  assert.equal(api.state().mission.retroCleared, false);
  const actsBefore = api.legalActions().map((a) => a.id);
  assert.ok(actsBefore.includes('retro-a') && actsBefore.includes('retro-b'));

  // Press /clear while in retroWindow -> switches to log-based /retro!
  api.step('clear');
  assert.equal(api.state().ok, true);
  assert.equal(api.state().contextK, 0);
  assert.equal(api.state().mission.retroWindow, true);
  assert.equal(api.state().mission.retroCleared, true);
  const actsAfter = api.legalActions().map((a) => a.id);
  assert.ok(actsAfter.includes('retro-log'));
  const chipsBefore = api.state().shelf.retroChips.length;
  api.step('retro-log');
  assert.equal(api.state().shelf.retroChips.length, chipsBefore + 1);
  assert.equal(api.state().mission.num,4);
});

test('Honest /pr cascade, modelInvoked badges, /setup scope, Denis decoy, and R14 explicit hints', () => {
  // 1. modelInvoked metadata
  for (const id of ['prototype', 'research', 'diagnose', 'wizard']) {
    assert.equal(SKILLS[id].modelInvoked, true, `${id} must be modelInvoked: true`);
  }
  for (const id of ['setup', 'grill', 'grill-me', 'to-spec', 'to-tickets', 'triage', 'wayfinder', 'wait-what', 'arch']) {
    assert.equal(SKILLS[id].modelInvoked, false, `${id} should be user-invoked only`);
  }

  // 2. /pr fires ONLY when publishPr === true
  const { api } = loadKernel();
  jumpV2Stage(api, 11, 1); // Stage 2: publishPr === false
  api.step('triage');
  api.step('implement');
  assert.deepEqual([...api.state().lastCascade], ['tdd', 'code-review'], 'Non-PR stage must NOT include pr in cascade');

  resetSandbox(api, 11); // Stage 1: publishPr === true
  for (const a of ['setup', 'grill', 'to-spec', 'to-tickets', 'implement-spec']) api.step(a);
  assert.deepEqual([...api.state().lastCascade], ['tdd', 'code-review', 'pr'], 'PR stage MUST include pr in cascade');

  // 3. /setup required ONLY for tracker skills (NOT for grill, grill-me, diagnose, wait-what)
  resetSandbox(api, 11, 1); // Stage 1 unconfigured repo: to-spec requires /setup, /grill-with-docs does not
  assert.equal(api.state().shelf.docsAgents, false);
  assert.equal(api.step('to-spec'), true);
  assert.equal(api.state().ok, false);
  assert.equal(api.state().lastNotice, 'needSetup');
  assert.equal(api.step('grill'), true);
  assert.equal(api.state().ok, true, '/grill-with-docs must work without /setup');

  jumpV2Stage(api, 11, 4); // Stage 5 has /grill-me unlocked: /grill-me also works without /setup
  const stUnconfigured = api.state();
  stUnconfigured.shelf.docsAgents = false;
  stUnconfigured.mission.externalUnknown = false;
  stUnconfigured.mission.researched = true;
  stUnconfigured.mission.jargonFog = false;
  stUnconfigured.mission.jargonCleared = true;
  api.restore(stUnconfigured);
  assert.equal(api.step('grill-me'), true);
  assert.equal(api.state().ok, true, '/grill-me must work without /setup');

  // 4. Denis decoy: /triage on own /to-tickets penalized with triageOwnTickets
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4 has denisDecoy: 'triage-own-tickets'
  for (const a of ['subagent', 'grill', 'glossary_precise', 'handoff', 'prototype', 'handoff', 'to-spec', 'to-tickets']) {
    if (api.state().contextK >= 115) api.step('compact');
    api.step(a);
  }
  const hand = api.legalActions().map((a) => a.id);
  assert.ok(hand.includes('triage'), 'Denis decoy should put /triage in hand after /to-tickets');
  api.step('triage');
  assert.equal(api.state().ok, false);
  assert.equal(api.state().lastNotice, 'triageOwnTickets');

  // 5. R14: hints NEVER auto-appear in state; only via requestHint(S)
  startCampaign(api, 11);
  assert.equal(api.state().lastHint, undefined);
  const hint = requestHint(api.state());
  assert.equal(hint.speaker, 'matt');
  assert.equal(hint.actionId, 'setup');
  assert.ok(hint.text.length > 10 && hint.text.length <= 120);
  assert.ok(hint.bark.length <= 45);
});

// =========================================================================
// 5. 3-Act Campaign, Symptom Badges Toggle, Safe Tutorial, Strips & Epilogues
// =========================================================================

test('3-Act campaign badges, hideBadgesFromAct1 setting, tutorial rollback, and 5 comic strips', () => {
  const { api } = loadKernel();
  startCampaign(api, 11);
  assert.equal(api.state().mission.act, 1);
  assert.equal(api.state().showSymptomBadges, true);
  assert.equal(api.state().activeStrip.id, 'strip_act1_open');

  // Clean Run (hideBadgesFromAct1) is Boss-only in ADR 0010 (ignored in Campaign, active in Boss)
  const s = api.state();
  setSettings(s, { hideBadgesFromAct1: true });
  api.restore(s);
  assert.equal(api.state().settings.hideBadgesFromAct1, false, 'Campaign ignores hideBadgesFromAct1');
  assert.equal(api.state().showSymptomBadges, true);
  const bossClean = GAME_RULES.makeBossState(11, { rand: () => 0.5 }, { hideBadgesFromAct1: true });
  assert.equal(bossClean.settings.hideBadgesFromAct1, true);
  assert.equal(bossClean.hardcoreQualified, true);

  // Act 2 hides badges automatically
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4 = Act 2
  assert.equal(api.state().mission.act, 2);
  assert.equal(api.state().showSymptomBadges, false);

  // Safe tutorial Stage 1 rolls back first mistake without spending hours or repoHealth
  startCampaign(api, 11);
  const before = api.state();
  api.step('to-spec');
  const afterMiss = api.state();
  assert.equal(afterMiss.ok, false);
  assert.equal(afterMiss.rolledBack, true);
  assert.equal(afterMiss.hoursLeft, before.hoursLeft);
  assert.equal(afterMiss.repoHealth, before.repoHealth);

  // Verify all 5 strip IDs exist
  for (const id of ['strip_act1_open', 'strip_act2_shift', 'strip_act3_wayfinder', 'strip_friday_boss', 'strip_victory_epilogue']) {
    assert.ok(COMIC_STRIPS[id], `Missing comic strip metadata: ${id}`);
  }

  // Verify all 3 epilogue archetypes compute cleanly
  assert.equal(
    computeEpilogueArchetype({ shelf: { glossary: true }, repoHealth: 90, trail: { tornadoHits: 0, reviewBounces: 0, unresolvedDebt: 0, riskBuilds: 0 } }).id,
    'architect',
  );
  assert.equal(
    computeEpilogueArchetype({ shelf: { glossary: true }, repoHealth: 84, trail: { tornadoHits: 0, reviewBounces: 0, unresolvedDebt: 0, riskBuilds: 2, parallelBuilds: 3 } }).id,
    'night_sprinter',
  );
  assert.equal(
    computeEpilogueArchetype({ shelf: { glossary: false }, repoHealth: 52, trail: { tornadoHits: 1, reviewBounces: 1, unresolvedDebt: 1 } }).id,
    'adrenaline_firefighter',
  );
});

// =========================================================================
// 6. 4-Layer SCENARIO_POOL Variability & Anti-Repeat
// =========================================================================

test('SCENARIO_POOL has 42+ cases across 6 domains, curated run 0 vs shuffled repeat runs with recentScenarios', () => {
  assert.ok(SCENARIO_POOL.length >= 42, `Expected >=42 scenarios, got ${SCENARIO_POOL.length}`);
  const domainsUsed = new Set(SCENARIO_POOL.map((s) => s.domain));
  assert.equal(domainsUsed.size, Object.keys(DOMAINS).length);

  // Curated run 0 always picks curatedScenarioId for every stage
  const { api } = loadKernel();
  startCampaign(api, 11, { campaignRunCount: 0 });
  const run0Ids = [api.state().mission.scenarioId, ...api.state().future.map((m) => m.scenarioId)];
  assert.deepEqual(run0Ids, STAGE_SLOTS.map((s) => s.curatedScenarioId));

  // Repeat run 1 with recentScenarios = run0Ids rotates all non-anchored stages
  // (Stage 5 offRepo, Stage 6 auth-middleware-debt, and Stage 10 pay-friday-boss stay anchored for Ship Week finale continuity!)
  startCampaign(api, 11, { campaignRunCount: 1, recentScenarios: run0Ids });
  const run1Ids = [api.state().mission.scenarioId, ...api.state().future.map((m) => m.scenarioId)];
  const overlap = run1Ids.filter((id, i) => ![4, 5, 9].includes(i) && id === run0Ids[i]).length;
  assert.equal(overlap, 0, 'Repeat run with recentScenarios should rotate all non-anchored stages');
  assert.equal(run1Ids[4], 'lena-pitch-offrepo', 'Stage 5 must remain pinned to offRepo lena-pitch-offrepo');
  assert.equal(run1Ids[5], 'auth-middleware-debt', 'Stage 6 must remain anchored for AccessGuard vs local replay');
  assert.equal(run1Ids[9], 'pay-friday-boss', 'Stage 10 must remain anchored for Friday release & demo replay');
  const run1Acts = [api.state().mission.act, ...api.state().future.map((m) => m.act)];
  assert.deepEqual(run1Acts, STAGE_SLOTS.map((s) => s.act));

  // Explicit rotateFinale=true rotates Stage 6 and Stage 10 too (used by variedEnv / infrastructure finale tests)
  startCampaign(api, 11, { campaignRunCount: 1, recentScenarios: run0Ids, rotateFinale: true });
  const rotIds = [api.state().mission.scenarioId, ...api.state().future.map((m) => m.scenarioId)];
  assert.equal(rotIds.filter((id, i) => i !== 4 && id === run0Ids[i]).length, 0, 'rotateFinale must rotate all non-Stage-5 slots');
});

// =========================================================================
// 7. Editorial & Copy Budgets Verification (ALL strings in scenarios.js & rules.js)
// =========================================================================

test('Editorial gate: strict character budgets, valid cast emotions, zero calques or gendered past forms', () => {
  const FORBIDDEN = [
    /Ручн\.\s*шаг/i,
    /\/quest\./i,
    /\/triage-issue/i,
    /мисалайнмент/i,
    /фидбек-луп/i,
    /комплишн/i,
    /\bты\s+(прошёл|забыл|сделал|выбрал|успел|попал|очистил|закрыл)\b/i,
  ];

  // Check every scenario in SCENARIO_POOL via canonical ru.json i18n keys
  const ruPack = getLocalePack('ru');
  for (const sc of SCENARIO_POOL) {
    const title = ruPack[`sc_${sc.id}_title`];
    const missionText = ruPack[`sc_${sc.id}_mission`];
    const bark = ruPack[`sc_${sc.id}_bark`];
    assert.ok(typeof title === 'string' && title.length <= 42, `Scenario title > 42 (${title?.length}): ${title}`);
    assert.ok(typeof missionText === 'string' && missionText.length <= 110, `missionText > 110 (${missionText?.length}) in ${sc.id}: ${missionText}`);
    assert.ok(typeof bark === 'string' && bark.length <= 45, `bark > 45 (${bark?.length}) in ${sc.id}: ${bark}`);
    assert.ok(
      CAST_EMOTIONS[sc.speaker] && CAST_EMOTIONS[sc.speaker].includes(sc.emotion),
      `Invalid emotion ${sc.speaker}:${sc.emotion} in ${sc.id}`,
    );
    for (let bi = 0; bi < sc.stackBlocks.length; bi += 1) {
      const lbl = ruPack[`sc_${sc.id}_b${bi + 1}`];
      assert.ok(typeof lbl === 'string' && lbl.length <= 36, `Stack block label > 36 (${lbl?.length}) in ${sc.id}: ${lbl}`);
    }
    for (const pat of FORBIDDEN) {
      assert.equal(pat.test(missionText), false, `Forbidden pattern ${pat} in ${sc.id} missionText`);
      assert.equal(pat.test(bark), false, `Forbidden pattern ${pat} in ${sc.id} bark`);
    }
  }

  // Check all epilogue archetypes
  for (const ep of Object.values(EPILOGUE_ARCHETYPES)) {
    assert.ok(ep.bark.length <= 45, `Epilogue bark > 45 (${ep.bark.length}): ${ep.bark}`);
    assert.ok(ep.summary.length <= 120, `Epilogue summary > 120 (${ep.summary.length}): ${ep.summary}`);
    assert.ok(CAST_EMOTIONS[ep.speaker].includes(ep.emotion), `Invalid epilogue emotion ${ep.speaker}:${ep.emotion}`);
  }

  // Check all 19 synergies & mid-stage events
  assert.equal(SYNERGIES.length, 19);
  for (const syn of SYNERGIES) {
    assert.ok(syn.bark.text.length <= 45, `Synergy bark > 45 (${syn.bark.text.length}): ${syn.id}`);
    assert.ok(CAST_EMOTIONS[syn.bark.speaker].includes(syn.bark.emotion), `Invalid synergy emotion: ${syn.id}`);
    assert.equal(/\+\d+\s*очк/i.test(syn.effect), false, `Synergy ${syn.id} must not mention invisible score points`);
  }
  for (const [k, ev] of Object.entries(MID_STAGE_EVENTS)) {
    assert.ok(ev.text.length <= 110, `Mid-event text > 110 (${ev.text.length}): ${k}`);
    assert.ok(ev.bark.length <= 45, `Mid-event bark > 45 (${ev.bark.length}): ${k}`);
    assert.ok(CAST_EMOTIONS[ev.speaker].includes(ev.emotion), `Invalid mid-event emotion: ${k}`);
  }

  // Static audit of rules.js string literals & template literals for forbidden calques and budgets
  const rulesSrc = readFileSync(new URL('../../public/play/rules.js', import.meta.url), 'utf8');
  for (const pat of FORBIDDEN) {
    assert.equal(pat.test(rulesSrc), false, `Forbidden pattern ${pat} found in rules.js`);
  }
  assert.equal(rulesSrc.includes('.slice(0, 120)'), false, 'rules.js must never truncate consequences mid-word with .slice(0, 120)');
  for (const m of rulesSrc.matchAll(/bark:\s*['`]([^'`]+)['`]/g)) {
    if (!m[1].includes('${')) assert.ok(m[1].length <= 45, `rules.js bark > 45 (${m[1].length}): ${m[1]}`);
  }
  for (const m of rulesSrc.matchAll(/consequence:\s*['`]([^'`]+)['`]/g)) {
    if (!m[1].includes('${')) assert.ok(m[1].length <= 120, `rules.js consequence > 120 (${m[1].length}): ${m[1]}`);
  }
  // Check worst-case archSurveyed consequence with every scenario's archCandidateTitle
  for (const sc of SCENARIO_POOL) {
    if (sc.hasArchCandidate) {
      const archTitle = ruPack[`sc_${sc.id}_arch`];
      const rendered = `Обзор готов: проведи «${archTitle}» через /grill-with-docs и сборку, чтобы снять техдолг.`;
      assert.ok(rendered.length <= 120, `archSurveyed > 120 (${rendered.length}) for ${sc.id}: ${rendered}`);
    }
  }
  // Check worst-case wayfinderTicketDone consequence with every scenario's ticket titles
  for (const sc of SCENARIO_POOL) {
    if (sc.wayfinder && sc.wayfinder.tickets) {
      let wfIdx = 0;
      for (const t of sc.wayfinder.tickets) {
        const key = t.titleKey || `sc_${sc.id}_wf_${++wfIdx}`;
        const title = ruPack[key];
        const rendered = `Закрыто «${title}». Впереди ещё 2\u00A0развилки — сделай /clear.`;
        assert.ok(rendered.length <= 120, `wayfinderTicketDone > 120 (${rendered.length}) for ${sc.id}: ${rendered}`);
      }
    }
  }
});

// =========================================================================
// 8. Deterministic Auto-Solver Stress Test: 220+ Random SCENARIO_POOL Seeds + 40 Env Tasks!
// =========================================================================

test('Auto-solver beats 220 random repeat-campaign seeds + 40 held-out env tasks with ZERO deadlocks', () => {
  const curatedIds = STAGE_SLOTS.map((s) => s.curatedScenarioId);

  // 220 varied campaign runs (covering all 30 scenarios, complications, wayfinder inplace & spec, etc.)
  let campaignWins = 0;
  let totalStagesWon = 0;
  for (let seed = 1001; seed <= 1220; seed++) {
    const { api, rules } = loadKernel();
    const recent = seed % 2 === 0 ? curatedIds : [];
    startCampaign(api, seed, {
      campaignRunCount: seed === 1001 ? 0 : 1 + (seed % 5),
      recentScenarios: recent,
    });

    let steps = 0;
    while (api.status() === 'playing' && steps < 260) {
      const s = api.state();
      const legal = api.legalActions();
      // Verify canonical recommendation is ALWAYS in legalActions
      const rec = rules.recommendAction(s, legal);
      assert.ok(legal.some((a) => a.id === rec), `seed ${seed} stage ${s.mission.num}: rec ${rec} missing from legal`);

      // Verify active dilemmas always have both sides available in legal actions
      const legalIds = new Set(legal.map((a) => a.id));
      for (const dil of rules.getActiveDilemmas(s)) {
        assert.ok(
          legalIds.has(dil.left) && legalIds.has(dil.right),
          `seed ${seed} stage ${s.mission.num}: active dilemma ${dil.id} missing ${dil.left} or ${dil.right} in [${[...legalIds]}]`,
        );
      }

      // Play using public-contract policy (agents/policy.mjs)
      const obs = rules.env.observe(s);
      const action = chooseAction({}, { observation: obs, legal: publicLegal(api) });
      assert.equal(api.step(action), true, `seed ${seed} stage ${s.mission.num}: failed to step ${action}`);
      const afterStep = api.state();
      const fbRu = getViewModel(afterStep, 'ru').feedback;
      assert.ok(
        (fbRu.consequence || '').length <= 120,
        `seed ${seed} stage ${afterStep.mission.num}: runtime consequence > 120 (${fbRu.consequence.length}): ${fbRu.consequence}`,
      );
      assert.ok(
        (fbRu.stamp || '').length <= 45,
        `seed ${seed} stage ${afterStep.mission.num}: runtime stamp > 45 (${fbRu.stamp.length}): ${fbRu.stamp}`,
      );
      if (fbRu.bark) {
        assert.ok(
          fbRu.bark.text.length <= 45,
          `seed ${seed} stage ${afterStep.mission.num}: runtime bark > 45 (${fbRu.bark.text.length}): ${fbRu.bark.text}`,
        );
      }
      steps += 1;
    }

    assert.equal(
      api.status(),
      'won',
      `Solver failed on seed ${seed} at stage ${api.state().mission.num} (${api.state().mission.scenarioId}): cause=${api.state().lastCause}, h=${api.state().hoursLeft}, hp=${api.state().repoHealth}, k=${api.state().contextK}, last=${api.state().lastAction}/${api.state().lastNotice}`,
    );
    assert.ok(api.state().epilogue && EPILOGUE_ARCHETYPES[api.state().epilogue.id]);
    campaignWins += 1;
    totalStagesWon += api.state().stagesCleared;
  }

  assert.equal(campaignWins, 220);
  assert.equal(totalStagesWon, 2200);

  // 40 varied headless env tasks using agents/informed.mjs
  let envWins = 0;
  for (let seed = 400001; seed <= 400040; seed++) {
    const { kernel, api, rules } = loadKernel();
    api.reset(seed);
    const taskSpec = rules.env.task({ difficulty: 2 }, () => ((seed * 31) % 97) / 97);
    rules.env.setup(kernel.S, { spec: taskSpec });
    let steps = 0;
    while (api.status() === 'playing' && steps < 260) {
      const obs = rules.env.observe(api.state());
      const action = informedAct({ observation: obs, legal: publicLegal(api) });
      assert.equal(api.step(action), true);
      steps += 1;
    }
    assert.equal(api.status(), 'won', `Env task failed on seed ${seed}`);
    assert.equal(rules.env.verify(api.state()).success, true);
    envWins += 1;
  }
  assert.equal(envWins, 40);
});

test('Counterfactual perturbs hidden future without leaking into observe() and hand is shuffled deterministically', () => {
  const { api, rules } = loadKernel();
  startCampaign(api, 11);
  const s = api.state();
  const [alt] = rules.env.counterfactual(s);
  assert.deepEqual(
    JSON.parse(JSON.stringify(rules.env.observe(s))),
    JSON.parse(JSON.stringify(rules.env.observe(alt))),
  );
  assert.notEqual(s._rng, alt._rng);

  // Optimal skill card does not always sit in slot 0 across seeds
  const slots = new Set();
  for (let seed = 1; seed <= 25; seed++) {
    startCampaign(api, seed);
    const skillIds = api.legalActions().filter((a) => a.group === 'skill').map((a) => a.id);
    slots.add(skillIds.indexOf('setup'));
  }
  assert.ok(slots.size >= 3, `Expected setup to shuffle across >=3 slots, got ${[...slots]}`);
});

test('Zero hint betrayal: recommendAction never causes a penalized move across all 10 stages and 5 seeds', () => {
  const { api, rules } = loadKernel();
  for (let lvl = 0; lvl < 10; lvl++) {
    for (let seed = 1; seed <= 5; seed++) {
      jumpV2Stage(api, seed, lvl);
      let guard = 0;
      while (api.state().stage === lvl && api.status() === 'playing' && guard++ < 60) {
        const rec = rules.recommendAction(api.state(), api.legalActions());
        api.step(rec);
        assert.equal(
          api.state().ok,
          true,
          `Hint betrayal on stage ${lvl + 1} seed ${seed}: rec=${rec}, notice=${api.state().lastNotice}, k=${api.state().contextK}`,
        );
      }
      assert.equal(api.state().stagesCleared,1);
    }
  }
});

test('Weekly trail consequences, inplace /wayfinder destination, and getViewModel contract', () => {
  // 1. Wayfinder with destination: 'inplace' resolves directly to /implement without /to-spec
  const { api } = loadKernel();
  let foundInplace = false;
  for (let seed = 1; seed <= 40; seed++) {
    jumpV2Stage(api, seed, 6, { campaignRunCount: 1 });
    if (api.state().mission.scenarioId === 'auth-multitenant-map') {
      foundInplace = true;
      assert.equal(api.state().mission.multiTicket, false);
      assert.equal(api.state().mission.wayfinderConfig.destination, 'inplace');
      if (api.state().mission.jargonFog && !api.state().mission.jargonCleared) api.step('wait-what');
      api.step('wayfinder'); // chart (research auto-resolves)
      api.step('clear');
      api.step('wayfinder_pick_wf-1'); // resolve branch 1 directly in ship_week_v2
      api.step('clear');
      api.step('wayfinder_pick_wf-2'); // resolve last branch -> map cleared
      assert.equal(api.state().mission.wayfound, true);
      api.step('implement'); // direct inplace fix!
      assert.equal(api.state().ok, true);
      assert.ok(api.state().mission.retroWindow || api.state().mission.num === 8);
      break;
    }
  }
  assert.equal(foundInplace, true, 'Should be able to draw auth-multitenant-map (inplace wayfinder)');

  // 2. Weekly trail: unresolved tech debt carries +8k tax & 30% [Standards] risk onto Friday Release (Stage 10) without debt-echo-bug in ship_week_v2
  startCampaign(api, 11);
  const s = api.state();
  s.trail.unresolvedDebt = 1;
  s.shelf.archDebtCleared = false;
  // Advance directly to stage 10 via stage 9 retro completion
  s.future = [s.future[s.future.length - 1]];
  s.stagesCleared = 8;
  s.stage = 8;
  s.mission.retroWindow = true;
  s.mission.retroCleared = false;
  s.mission.retroChoices = ['ci-checks', 'seam-tests'];
  api.restore(s);
  api.step('retro-a');
  const boss = api.state();
  assert.equal(boss.mission.num, 10);
  assert.equal(boss.mission.bugActive, false, 'ship_week_v2 Stage 10 must NOT inject debt-echo-bug');
  assert.ok(boss.mission.trailEffects.some((e) => e.id === 'unresolved-debt-tax'));
  assert.equal(getDebtTaxK(boss), 8);

  // 3. getViewModel returns complete structured UI snapshot
  const vmObj = getViewModel(boss);
  assert.equal(vmObj.status, 'playing');
  assert.ok(/\bhours?\b/.test(vmObj.resources.hoursLabel));
  assert.ok(vmObj.resources.tokensLabel.endsWith('k'));
  assert.ok(['day', 'night'].includes(vmObj.shift.id));
  assert.ok(Array.isArray(vmObj.stack) && vmObj.stack.length > 0);
  assert.ok(Array.isArray(vmObj.shelf));
  assert.ok(Array.isArray(vmObj.synergies));
  assert.ok(Array.isArray(vmObj.actions.skills) && vmObj.actions.skills.length >= 4);
  assert.deepEqual(vmObj.actions.boundaries.map(a => a.id), ['clear', 'handoff', 'compact']);
  assert.ok(CAST_EMOTIONS.bot.includes(vmObj.bot.emotion));
});

// =========================================================================
// 9. Round 06 Part A: All #41 Blind Playtest Fixes
// =========================================================================

test('#41 fixes: Stage 4 direct /handoff->/prototype, tutorial 1st-mistake-only shield, 100% start HP, stable hand, /retro no-wait, isNew, Subagent +4k', () => {
  const { api } = loadKernel();

  // 1. Fresh campaign & Free Run start at repoHealth === 100
  startCampaign(api, 11);
  assert.equal(api.state().repoHealth, 100);
  assert.equal(SKILLS.subagent.baseTokens, 4);

  // 2. Tutorial Stage 1: ONLY 1st mistake rolls back; 2nd mistake does NOT roll back; hand order stays stable on error!
  const handBeforeErr = api.legalActions().filter((a) => a.group === 'skill').map((a) => a.id);
  const hoursBeforeErr = api.state().hoursLeft;
  assert.equal(getViewModel(api.state()).mission.tutorialShieldUsed, false);
  api.step('to-spec'); // 1st mistake -> shielded!
  assert.equal(api.state().rolledBack, true);
  assert.equal(api.state().hoursLeft, hoursBeforeErr);
  assert.equal(api.state().repoHealth, 100);
  assert.equal(getViewModel(api.state()).mission.tutorialShieldUsed, true);
  assert.equal(api.state().levelLog[0].rolledBack, true);
  const handAfterErr1 = api.legalActions().filter((a) => a.group === 'skill').map((a) => a.id);
  assert.deepEqual(handAfterErr1, handBeforeErr, 'Hand slots MUST stay stable after an error/rollback');

  api.step('to-spec'); // 2nd mistake -> NOT rolled back!
  assert.equal(api.state().rolledBack, false);
  assert.equal(api.state().hoursLeft, hoursBeforeErr - 1);
  assert.equal(api.state().repoHealth, 100);
  assert.equal(api.state().levelLog[1].rolledBack, false);
  const handAfterErr2 = api.legalActions().filter((a) => a.group === 'skill').map((a) => a.id);
  assert.deepEqual(handAfterErr2, handBeforeErr, 'Hand slots MUST stay stable after a non-rolled-back error');

  // 3. Stage 4 (/prototype vs /handoff): direct /handoff -> /prototype -> /handoff WITHOUT re-grilling first!
  jumpV2Stage(api, 11, 3);
  assert.equal(api.state().mission.grilled, false);
  assert.equal(api.state().mission.uiFog, true);
  api.step('handoff');
  assert.equal(api.state().ok, true, 'Stage 4 /handoff MUST succeed directly when uiFog is active');
  assert.equal(api.state().mission.handoffReady, true);
  api.step('prototype');
  assert.equal(api.state().ok, true, 'Stage 4 /prototype MUST succeed right after /handoff');
  assert.equal(api.state().mission.prototyped, true);
  api.step('handoff');
  assert.equal(api.state().ok, true);
  assert.equal(api.state().mission.prototypeReturned, true);

  // 4. playedSkills clears isNew badge after first play + exact hourCost on all boundaries + NO 'wait' in /retro!
  jumpV2Stage(api, 11, 1); // Stage 2 introduces /triage
  const triageBefore = getViewModel(api.state()).actions.skills.find((a) => a.id === 'triage');
  assert.equal(triageBefore.isNew, true);
  for (const b of getViewModel(api.state()).actions.boundaries) {
    assert.equal(typeof b.hourCost, 'number');
  }
  api.step('triage');
  assert.ok(api.state().playedSkills.includes('triage'));
  const triageAfter = getViewModel(api.state()).actions.skills.find((a) => a.id === 'triage');
  if (triageAfter) assert.equal(triageAfter.isNew, false, 'isNew badge must clear after first play');
  // Open contextual /retro on Stage 3 anchor to verify /retro no-wait & 0h /clear
  jumpV2Stage(api, 11, 2);
  api.step('subagent');
  api.step('diagnose');
  api.step('diagnose');
  assert.equal(api.state().mission.retroWindow, true);
  const retroIds = api.legalActions().map((a) => a.id);
  assert.equal(retroIds.includes('wait'), false, '/retro window must NOT include wait (Пропустить час)');
  assert.equal(hourCost(api.state(), 'clear'), 0, '/clear in /retro window must report hourCost === 0');
});

// =========================================================================
// 10. Round 06 Part B: All 10 Active Synergies & 3 Mid-Stage Events
// =========================================================================

test('Round 06 Synergies: all 10 active synergies change gameplay mechanics accurately', () => {
  const { api } = loadKernel();

  // quick_clear (0h first /clear) & subagent_pool (0h, 0k first Subagent) & auto_wizard (0h /wizard)
  jumpRogueliteStage(api, 11, 7); // Stage 8 (humanWall)
  const s1 = api.state();
  s1.shelf.retroChips = ['quick_clear', 'subagent_pool', 'auto_wizard'];
  s1.stack = [{ id: 'n', kind: 'logs', label: 'Логи', tokensK: 105, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  api.restore(s1);

  assert.equal(hourCost(api.state(), 'subagent'), 0);
  assert.equal(GAME_RULES.tokenCost(api.state(), 'subagent'), 0);
  const h0 = api.state().hoursLeft;
  api.step('subagent');
  assert.equal(api.state().hoursLeft, h0, 'subagent_pool makes 1st Subagent cost 0 hours');
  assert.equal(api.state().contextK, 0, 'subagent_pool makes 1st Subagent cost 0k');
  assert.equal(hourCost(api.state(), 'subagent'), 1, '2nd Subagent on same stage costs 1 hour');

  assert.equal(hourCost(api.state(), 'wizard'), 0);
  api.step('wizard');
  assert.equal(api.state().hoursLeft, h0, 'auto_wizard makes /wizard cost 0 hours');
  assert.equal(api.state().mission.wizardDone, true);

  assert.equal(hourCost(api.state(), 'clear'), 0);
  api.step('clear');
  assert.equal(api.state().hoursLeft, h0, 'quick_clear makes 1st /clear cost 0 hours');
  assert.equal(hourCost(api.state(), 'clear'), 1, '2nd /clear costs 1 hour');

  // smart_compact (34% ratio & halved risk) + deep_modules (halved debt tax) + spec_fanout (-8k & +4% health) in roguelite_v1
  jumpRogueliteStage(api, 11, 5); // roguelite_v1 Stage 6 (mudDebt)
  const s2 = api.state();
  s2.shelf.retroChips = ['deep_modules', 'smart_compact', 'spec_fanout', 'clean_pr', 'double_review'];
  s2.shelf.glossary = true;
  s2.repoHealth = 80;
  s2.stack = [{ id: 'n2', kind: 'logs', label: 'Логи', tokensK: 100, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  api.restore(s2);
  const costHalvedDebtTax = GAME_RULES.tokenCost(api.state(), 'implement');
  assert.equal(costHalvedDebtTax, 18, 'deep_modules halves mudDebt +6k tax to +3k (20 * 0.75 + 3 = 18)');
  assert.equal(GAME_RULES.tokenCost(api.state(), 'implement-spec'), 16, 'spec_fanout cuts implement-spec by -8k (28 * 0.75 - 8 + 3 = 16)');
  api.step('compact');
  assert.equal(api.state().contextK, 34, 'smart_compact compresses to 34%');

  // tdd_seams (shields 1st build failure from repoHealth loss!) + review_defect (review_fix vs review_push) in roguelite_v1
  jumpRogueliteStage(api, 11, 3);
  const s3 = api.state();
  s3.shelf.retroChips = ['tdd_seams'];
  s3.repoHealth = 85;
  s3.mission.multiTicket = false;
  s3.mission.grilled = true;
  s3.mission.uiFog = false;
  s3.mission.prototyped = true;
  s3.mission.prototypeReturned = true;
  s3.mission.specDone = true;
  s3.mission.ticketsDone = true;
  s3.mission.pendingReviewChoice = {
    id: 'review_defect',
    vector: 'Standards',
    title: 'Ревью /code-review [Standards]',
    speaker: 'matt',
    emotion: 'skeptic',
    text: 'Ревью [Standards] нашло разнобой имён и контрактов.',
    bark: 'Standards ругается — чиним или пушим?',
    fixHours: 1,
    pushDamage: 12,
    sourceAction: 'implement',
    sourceMeta: { subagents: 1, baseScore: 46, diffBonus: 6, riskyBuild: false, multiTicketTicketOnly: false },
  };
  api.restore(s3);
  assert.deepEqual([...api.legalActions().map((a) => a.id)], ['review_fix', 'review_push']);
  api.step('review_push');
  assert.ok(api.state().repoHealth >= 85, 'tdd_seams must shield repoHealth when pushing a defective PR');
  assert.equal(api.state().mission.retroWindow, true);

  // fresh_glossary blocks jargon_burst in Risk Zone!
  let verifiedFreshGlossary = false;
  for (let seed = 1; seed <= 80; seed++) {
    startRun(api, seed);
    api.step('choose_node_0');
    const st = api.state();
    st.shelf.glossary = true;
    st.shelf.retroChips = ['fresh_glossary'];
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.externalUnknown = false;
    st.mission.researched = true;
    st.mission.grilled = false;
    st.mission.midEventsFired = [];
    st.stack = [{ id: 'r', kind: 'logs', label: 'Логи', tokensK: 102, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    api.restore(st);
    if (api.step('grill-me') && api.state().synergyState.triggeredThisStep.includes('fresh_glossary')) {
      assert.equal(api.state().mission.jargonFog, false, 'fresh_glossary must cancel jargon_burst cleanly');
      verifiedFreshGlossary = true;
      break;
    }
  }
  assert.equal(verifiedFreshGlossary, true, 'fresh_glossary synergy should intercept jargon_burst deterministically');
});

test('Round 06 Mid-Stage Events: oauth_wall, jargon_burst, and two-vector review_defect fire deterministically', () => {
  const { api } = loadKernel();
  let sawOauth = false;
  let sawJargon = false;
  let sawReview = false;

  for (let seed = 2001; seed <= 2090 && !(sawOauth && sawJargon && sawReview); seed++) {
    startRun(api, seed);
    let guard = 0;
    while (api.status() === 'playing' && guard++ < 160) {
      const s = api.state();
      if (s.mission.activeMidEvent) {
        if (s.mission.activeMidEvent.id === 'oauth_wall') sawOauth = true;
        if (s.mission.activeMidEvent.id === 'jargon_burst') sawJargon = true;
      }
      if (s.mission.pendingReviewChoice) {
        sawReview = true;
        assert.ok(['Standards', 'Spec'].includes(s.mission.pendingReviewChoice.vector));
      }
      const obs = GAME_RULES.env.observe(s);
      const act = chooseAction({ branchStrategy: seed % 2 === 0 ? 'left' : 'right' }, { observation: obs, legal: publicLegal(api) });
      api.step(act);
    }
  }

  assert.equal(sawOauth, true, 'Mid-stage oauth_wall should occur across runs');
  assert.equal(sawJargon, true, 'Mid-stage jargon_burst should occur across runs');
  assert.equal(sawReview, true, 'Mid-stage two-vector review_defect should occur across runs');
});

// =========================================================================
// 11. Round 06 «Свободный забег» Determinism, Overtime & 210-Run Solver!
// =========================================================================

test('Free Run determinism: identical seed + identical choices yield byte-identical map, events, synergies & record', () => {
  const runOnce = (seed) => {
    const { api } = loadKernel();
    startRun(api, seed);
    const trace = [];
    let guard = 0;
    while (api.status() === 'playing' && guard++ < 200) {
      const s = api.state();
      const obs = GAME_RULES.env.observe(s);
      const act = chooseAction({ branchStrategy: 'alternate', targetOvertimeDays: 1 }, { observation: obs, legal: publicLegal(api) });
      trace.push({
        act,
        phase: s.run.phase,
        day: s.run.day,
        choices: s.run.currentChoices.map((c) => c.nodeId),
        scenario: s.mission.scenarioId,
        midEvent: s.mission.activeMidEvent ? s.mission.activeMidEvent.id : null,
        retro: s.mission.retroChoices,
      });
      assert.equal(api.step(act), true);
    }
    return { status: api.status(), record: api.state().run.record, trace };
  };

  const a = runOnce(7777);
  const b = runOnce(7777);
  assert.equal(a.status, 'won');
  assert.equal(a.record.daysCleared, 6, '5 days + 1 Overtime day = 6 days cleared');
  assert.equal(a.record.overtimeDays, 1);
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'Two Free Runs with the same seed and choices MUST be byte-for-byte identical');
});
