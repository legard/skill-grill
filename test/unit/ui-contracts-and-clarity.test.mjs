import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync,
} from 'node:fs';
import {
  DAILY_MODIFIERS,
  GAME_RULES,
  RETRO_UPGRADES,
  buildDuelBannerData,
  buildDuelVerdictData,
  getViewModel,
  hourCost,
  requestHint,
} from '../../public/play/rules.js';
import {
  LENA_CAPRICES,
  RUN_NODE_TYPES,
  SCENARIO_POOL,
  buildRunDayFork,
  buildRunNodeMission,
  computeEpilogueArchetype,
  getOvertimeEscalation,
} from '../../public/play/scenarios.js';
import * as CODEX_MOD from '../../public/play/codex.js';
import * as RULES_MOD from '../../public/play/rules.js';
import * as SCENARIOS_MOD from '../../public/play/scenarios.js';
import {
  NBSP,
} from '../../public/play/i18n/plural.js';
import {
  getLocalePack,
  getLocaleEntry,
  t as i18nT,
} from '../../public/play/i18n/index.js';
import {
  chooseAction,
} from '../../agents/policy.mjs';
import {
  loadKernel,
  makeRng,
  startCampaign,
  startRun,
  startDaily,
  jumpV2Stage,
  makeRogueliteStageState,
  jumpRogueliteStage,
  publicLegal,
} from './_helpers.mjs';

test('Ticket 08 (Slice 2): getViewModel exposes tomorrowPlan on BOTH victory and defeat (excluding Boss Arena), and debrief entries include localized consequence', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const { api } = loadKernel();
  api.reset(42);

  // Make an intentional mistake on Stage 1 (triggers tutorial shield rollback with consequence)
  const legal = api.legalActions();
  const wrongAct = legal.find((a) => a.id === 'implement') || legal.find((a) => a.id === 'to-spec');
  assert.ok(wrongAct, 'Expected a wrong action to trigger mistake consequence');
  api.step(wrongAct);

  const vmRuMid = getViewModel(api.state(), 'ru');
  const vmEnMid = getViewModel(api.state(), 'en');
  assert.equal(vmRuMid.tomorrowPlan, null, 'Playing state must not build tomorrowPlan');
  assert.ok(vmRuMid.debrief.entries.length >= 1, 'Mistake must be recorded in debrief.entries');
  const badRu = vmRuMid.debrief.entries.find((e) => !e.ok);
  const badEn = vmEnMid.debrief.entries.find((e) => !e.ok);
  assert.ok(badRu && typeof badRu.consequence === 'string' && badRu.consequence.length > 10, `RU debrief entry must include consequence, got: ${JSON.stringify(badRu)}`);
  assert.ok(badEn && typeof badEn.consequence === 'string' && badEn.consequence.length > 10, `EN debrief entry must include consequence, got: ${JSON.stringify(badEn)}`);
  assert.equal(cyrillicRe.test(badEn.consequence), false, `EN debrief consequence leaked Cyrillic: ${badEn.consequence}`);

  // Force defeat (deadline) and verify tomorrowPlan is populated in both RU and EN
  const lostState = api.state();
  lostState.hoursLeft = 0;
  lostState.lastCause = 'deadline';
  assert.equal(GAME_RULES.status(lostState), 'lost');
  const vmLostRu = getViewModel(lostState, 'ru');
  const vmLostEn = getViewModel(lostState, 'en');
  assert.ok(vmLostRu.tomorrowPlan && vmLostRu.tomorrowPlan.recommendations.length === 2, 'Defeat must expose RU tomorrowPlan');
  assert.ok(vmLostEn.tomorrowPlan && vmLostEn.tomorrowPlan.recommendations.length === 2, 'Defeat must expose EN tomorrowPlan');
  assert.equal(cyrillicRe.test(vmLostEn.tomorrowPlan.summary), false);

  // Boss Arena defeat/victory still keeps tomorrowPlan null
  const bossLost = GAME_RULES.makeBossState(55, { rand: () => 0.5 });
  bossLost.boss.playerHp = 0;
  assert.equal(GAME_RULES.status(bossLost), 'lost');
  assert.equal(getViewModel(bossLost, 'en').tomorrowPlan, null, 'Boss Arena must keep tomorrowPlan null');
});

test('Code-review regressions: only Stage 9 is Check Shift (Stage 7 allows Level 2 Ask Matt), no stale Полкой in scenarios.js, and Wayfinder badge/preview keys exist in RU+EN', () => {
  const { api } = loadKernel();

  // 1. Only Stage 9 (act3_friday_nightshift) has checkShift === true; Stage 7 must be false and allow Level 2 Ask Matt
  const checkShiftSlots = SCENARIOS_MOD.STAGE_SLOTS.filter((slot) => Boolean(slot.checkShift));
  assert.deepEqual(
    checkShiftSlots.map((slot) => slot.num),
    [9],
    `Only Stage 9 must be a Check Shift, found: ${checkShiftSlots.map((s) => s.num).join(', ')}`,
  );

  jumpV2Stage(api, 17, 6); // Stage 7 (0-indexed 6)
  const vm7Ru = getViewModel(api.state(), 'ru');
  const vm7En = getViewModel(api.state(), 'en');
  assert.equal(vm7Ru.mission.checkShift, false, 'Stage 7 must have checkShift === false (RU)');
  assert.equal(vm7En.mission.checkShift, false, 'Stage 7 must have checkShift === false (EN)');

  const s7Live = api.state();
  const s7L1 = requestHint(s7Live, 'ru', { level: 1 });
  assert.equal(s7L1.canRevealDirect, true, 'Stage 7 Level 1 hint must allow revealing direct tip');
  const s7L2 = requestHint(s7Live, 'ru', { level: 2, record: true });
  assert.equal(s7L2.checkShiftBlocked, false, 'Stage 7 Level 2 hint must not be Check-Shift-blocked');
  assert.ok(typeof s7L2.actionId === 'string' && s7L2.actionId.length > 0, `Stage 7 Level 2 hint must reveal actionId, got: ${JSON.stringify(s7L2)}`);

  jumpV2Stage(api, 17, 8); // Stage 9 (0-indexed 8)
  assert.equal(getViewModel(api.state(), 'ru').mission.checkShift, true, 'Stage 9 must have checkShift === true');

  // 2. Stale «Полкой» fallback must not appear in EPILOGUE_TEAM_FATES.architect
  const archBot = SCENARIOS_MOD.EPILOGUE_TEAM_FATES.architect.find((f) => f.speaker === 'bot');
  assert.ok(archBot, 'EPILOGUE_TEAM_FATES.architect must have bot entry');
  assert.equal(/полк/i.test(archBot.text), false, `Stale Полка term in EPILOGUE_TEAM_FATES.architect: ${archBot.text}`);
  assert.ok(archBot.text.includes('Файлами репо'), `Expected Файлами репо in EPILOGUE_TEAM_FATES.architect: ${archBot.text}`);

  // 3. Wayfinder badge & preview i18n keys must exist in both RU and EN catalogs
  const requiredKeys = [
    'wf_badge_fog',
    'wf_badge_oos',
    'wf_badge_oos_saved',
    'wf_preview_destination',
    'wf_preview_decisions',
    'wf_preview_fog',
    'wf_preview_oos',
  ];
  for (const loc of ['ru', 'en']) {
    for (const key of requiredKeys) {
      const val = getLocaleEntry(loc, key);
      assert.equal(typeof val, 'string', `${loc} catalog must define ${key}`);
      assert.ok(val.length > 0, `${loc} catalog key ${key} must be non-empty`);
    }
  }
});

test('Orca Review F1: v3 save migration upgrades Stage 7 to BILLING-70 (charted & uncharted) and future Stage 8/9 while preserving progression', () => {
  assert.equal(typeof GAME_RULES.migrateSavedCampaign, 'function', 'GAME_RULES.migrateSavedCampaign must be exported');

  // Construct a real fde7ad0-shape v3 save at Stage 7 (db-zero-downtime-map) with old spec destination & untyped tickets
  const baseState = GAME_RULES.makeCampaignState(42, { rand: () => 0.42 }, { campaignRunCount: 0 });
  // Advance logically to Stage 7 state shape
  const stage7Slot = SCENARIOS_MOD.STAGE_SLOTS[6];
  const stage8Slot = SCENARIOS_MOD.STAGE_SLOTS[7];
  const stage9Slot = SCENARIOS_MOD.STAGE_SLOTS[8];
  const legacyStage7Mission = {
    ...baseState.future[5], // Stage 7
    multiTicket: true,
    checkShift: false,
    wayfinderConfig: {
      destination: 'spec',
      tickets: [
        { id: 'wf-1', title: 'Двойная запись vs теневая таблица' },
        { id: 'wf-2', title: 'Откат схемы без потери чеков' },
      ],
    },
  };
  const legacyStage8Mission = {
    ...baseState.future[6], // Stage 8
    handoffExternal: false,
    handoffExternalDone: true,
  };
  const legacyStage9Mission = {
    ...baseState.future[7], // Stage 9
    checkShift: false,
  };

  const makeLegacyV3Save = ({ charted }) => {
    const st = structuredClone(baseState);
    st.stage = 6;
    st.stagesCleared = 6;
    st.score = 412;
    st.repoHealth = 88;
    st.shelf.docsAgents = true;
    st.shelf.glossary = true;
    st.shelf.retroChips = ['double_review', 'iron_lint'];
    st.shelf.collectedRetroChips = ['double_review', 'iron_lint'];
    st.shelf.retroChipMeta = { double_review: { stageNum: 2 }, iron_lint: { stageNum: 4 } };
    st.playedScenarios = ['cart-add-btn', 'pay-card-bug', 'auth-oauth-setup', 'cart-oneclick-ui', 'lena-pitch-offrepo', 'pay-mud-debt'];
    st.runLog = [{ stage: 1, action: 'setup', ok: true, notice: 'ok' }];
    st.mission = structuredClone(legacyStage7Mission);
    st.future = [structuredClone(legacyStage8Mission), structuredClone(legacyStage9Mission), structuredClone(baseState.future[8])];
    if (charted) {
      st.shelf.wayfinderMap = {
        destination: 'spec',
        total: 2,
        resolved: 1,
        tickets: [
          { id: 'wf-1', title: 'Двойная запись vs теневая таблица', resolved: true },
          { id: 'wf-2', title: 'Откат схемы без потери чеков', resolved: false },
        ],
      };
    } else {
      st.shelf.wayfinderMap = null;
    }
    return {
      version: 3,
      state: st,
      levelEntrySnapshot: structuredClone(st),
      hintsUsed: 1,
    };
  };

  for (const charted of [false, true]) {
    const migrated = GAME_RULES.migrateSavedCampaign(makeLegacyV3Save({ charted }), {forPlay:true});
    assert.ok(migrated, `v3 save (charted=${charted}) must migrate cleanly`);
    assert.equal(migrated.version, 5, 'Migrated campaign save must have version 5');
    const s = migrated.state;
    assert.equal(s.mission.num, 7);
    assert.equal(s.campaignVersion, 3);
    assert.deepEqual(s.mission.billing.answers, {});
    assert.equal(s.mission.wayfinderConfig.destination, 'spec', `BILLING-70 ends with /to-spec (charted=${charted})`);
    assert.equal(s.mission.multiTicket, false, 'BILLING-70 must have multiTicket === false');
    assert.ok(s.mission.wayfinderConfig.tickets.some((t) => t.type === 'research'), 'Stage 7 must include auto-research branch');
    assert.ok(Array.isArray(s.mission.wayfinderConfig.fogOfWar) && s.mission.wayfinderConfig.fogOfWar.length >= 1, 'Stage 7 must include Fog of War');
    assert.equal(s.shelf.wayfinderMap, null, 'Incompatible legacy Stage 7 map must be cleanly reset for rebuilt Stage 7 entry');
    // Later stages retain their handoff and shift requirements.
    const fut8 = s.future.find((m) => m.num === stage8Slot.num);
    const fut9 = s.future.find((m) => m.num === stage9Slot.num);
    assert.equal(fut8.handoffExternal, true, 'Future Stage 8 must gain handoffExternal: true');
    assert.equal(fut8.handoffExternalDone, false, 'Future Stage 8 must have handoffExternalDone: false');
    assert.equal(fut9.checkShift, true, 'Future Stage 9 must gain checkShift: true');
    // Prior progression preserved under v5 two-resource rules (score=0, repoHealth=100, compatible 5 guardrails)
    assert.equal(s.stagesCleared, 6);
    assert.equal(s.score, 0);
    assert.equal(s.repoHealth, 100);
    assert.deepEqual(s.shelf.retroChips, ['double_review']);
    assert.deepEqual(s.shelf.retroChipMeta, { double_review: { stageNum: 2 } });
    assert.equal(s.playedScenarios.length, 6);
    assert.equal(s.runLog.length, 1);
    // View model renders without throwing
    const vm = getViewModel(s, 'en');
    assert.equal(vm.campaign.stageNum, 7);
    assert.equal(migrated.levelEntrySnapshot.mission.wayfinderConfig.destination, 'spec');
  }
});

test('Orca Review F2: Free Run wayfinder_epic ALWAYS forces destination=spec and multiTicket=true and adapts inplace brief text', () => {
  const wfScenarios = SCENARIO_POOL.filter((sc) => sc.archetype === 'wayfinder_epic');
  assert.ok(wfScenarios.length >= 3, 'Expected multiple wayfinder_epic scenarios');

  // 1. Every eligible wayfinder_epic scenario forced through Free Run node must be spec + multiTicket
  for (const sc of wfScenarios) {
    const node = { day: 3, type: 'wayfinder_epic', scenarioId: sc.id, id: `d3_wf_${sc.id}` };
    const mission = SCENARIOS_MOD.buildRunNodeMission(node, 4, { id: 'standard', extraHours: 0 }, {
      overtimeDay: 0,
      bonusHoursCarry: 0,
    });
    assert.equal(mission.wayfinderConfig.destination, 'spec', `Free Run ${sc.id} must have destination === 'spec'`);
    assert.equal(mission.multiTicket, true, `Free Run ${sc.id} must have multiTicket === true`);
    const enText = getLocaleEntry('en', mission.intro.textKey) || '';
    const ruText = getLocaleEntry('ru', mission.intro.textKey) || '';
    const enBark = getLocaleEntry('en', mission.intro.barkKey) || '';
    const ruBark = getLocaleEntry('ru', mission.intro.barkKey) || '';
    assert.equal(/no spec needed/i.test(enText), false, `Free Run EN brief for ${sc.id} must not promise no spec needed: ${enText}`);
    assert.equal(/спека не нужна/i.test(ruText), false, `Free Run RU brief for ${sc.id} must not promise no spec needed: ${ruText}`);
    assert.equal(/not every map ends in spec/i.test(enBark), false, `Free Run EN bark for ${sc.id} must not contradict spec exit: ${enBark}`);
    assert.equal(/не каждая карта ведёт в спеку/i.test(ruBark), false, `Free Run RU bark for ${sc.id} must not contradict spec exit: ${ruBark}`);
  }

  // 2. Seed 4 left-route counterexample: Day 3 wayfinder_epic with auth-multitenant-map
  const { api } = loadKernel();
  api.reset(4, { mode: 'run' });
  const runState = api.state();
  // Walk Day 1 -> Day 3 via left choices
  const d1 = SCENARIOS_MOD.buildRunDayFork(4, 1, []);
  const d2 = SCENARIOS_MOD.buildRunDayFork(4, 2, [d1[0].scenarioId]);
  const d3 = SCENARIOS_MOD.buildRunDayFork(4, 3, [d1[0].scenarioId, d2[0].scenarioId]);
  const wfNode = d3.find((n) => n.type === 'wayfinder_epic');
  assert.ok(wfNode, 'Seed 4 left route Day 3 should contain a wayfinder_epic node');
  const seed4Mission = SCENARIOS_MOD.buildRunNodeMission(wfNode, 4, { id: 'standard', extraHours: 0 }, {
    overtimeDay: 0,
    bonusHoursCarry: 0,
  });
  assert.equal(seed4Mission.wayfinderConfig.destination, 'spec');
  assert.equal(seed4Mission.multiTicket, true);
  assert.ok(runState);
});

test('Orca Review F3: Stage 4 GLOSSARY.md coupon choice & preview are bound strictly to cart-oneclick-ui (not repeat Stage 4 or later stages)', () => {
  // 1. Repeat-campaign Stage 4 with seed 1 selects a non-cart scenario (pay-split-proto) -> NO coupon choice
  const repeatQueue = SCENARIOS_MOD.buildCampaignQueue(
    { id: 'standard', extraHours: 0 },
    (() => { let x = 1; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; })(),
    { campaignRunCount: 1, recentScenarios: ['cart-oneclick-ui'] },
  );
  const repeatStage4 = repeatQueue[3];
  assert.notEqual(repeatStage4.scenarioId, 'cart-oneclick-ui', 'Repeat Stage 4 should pick a non-cart scenario');
  assert.equal(repeatStage4.glossaryChoiceId, null, `Non-cart Stage 4 (${repeatStage4.scenarioId}) must NOT have glossaryChoiceId`);

  // Play /grill-with-docs on non-cart Stage 4 -> must NOT open pendingGlossaryChoice
  const stNonCart = GAME_RULES.makeCampaignState(1, { rand: () => 0.1 }, { campaignRunCount: 1, recentScenarios: ['cart-oneclick-ui'] });
  stNonCart.stage = 3;
  stNonCart.mission = structuredClone(repeatStage4);
  stNonCart.mission.uiFog = false;
  stNonCart.mission.prototyped = true;
  stNonCart.mission.prototypeReturned = true;
  stNonCart.stack = [];
  stNonCart.contextK = 0;
  stNonCart.hoursLeft = 12;
  GAME_RULES.apply(stNonCart, { id: 'grill' });
  assert.equal(Boolean(stNonCart.mission.pendingGlossaryChoice), false, 'Non-cart Stage 4 must never open coupon glossary choice');

  // 2. Curated Stage 4 (cart-oneclick-ui) has glossaryChoiceId === 'cart_coupon_replace', and preview is scoped to that mission
  const { api } = loadKernel();
  jumpV2Stage(api, 7, 3); // Stage 4 curated (cart-oneclick-ui)
  const stCart = api.state();
  assert.equal(stCart.mission.scenarioId, 'cart-oneclick-ui');
  assert.equal(stCart.mission.glossaryChoiceId, 'cart_coupon_replace');
  stCart.shelf.glossary = true;
  stCart.shelf.glossaryWording = 'precise';
  const vmCartEn = getViewModel(stCart, 'en');
  const glossCart = vmCartEn.shelf.find((i) => i.id === 'glossary');
  assert.ok(glossCart && glossCart.preview.includes('Coupon'), 'Stage 4 cart-oneclick-ui glossary preview must show chosen coupon rule');

  // On Stage 5 (unrelated scenario), GLOSSARY.md preview must NOT append cart coupon rule even when shelf.glossaryWording is set
  jumpV2Stage(api, 7, 4); // Stage 5 (lena-pitch-offrepo)
  const stStage5 = api.state();
  stStage5.shelf.glossary = true;
  stStage5.shelf.glossaryWording = 'precise';
  const vmS5En = getViewModel(stStage5, 'en');
  const glossS5 = vmS5En.shelf.find((i) => i.id === 'glossary');
  assert.ok(glossS5, 'Stage 5 should render glossary shelf item when present');
  assert.equal(/coupon/i.test(glossS5.preview), false, `Unrelated Stage 5 GLOSSARY.md preview must NOT append cart coupon rule: ${glossS5.preview}`);
});

test('Orca Review F4: Pre-build counterfactual for Env Guardrail review intercept (no mutation, negative 82k, positive, near-ceiling)', () => {
  // 1. getReviewRisk accepts { excludeChipId } without mutating S.shelf.retroChips
  const st = GAME_RULES.makeCampaignState(1, { rand: () => 0.5 }, { campaignRunCount: 0 });
  st.stage = 3;
  st.mission = structuredClone(st.future[2]); // Stage 4 multi-ticket
  st.mission.tutorial = false;
  st.mission.uiFog = false;
  st.mission.prototyped = true;
  st.mission.prototypeReturned = true;
  st.mission.grilled = true;
  st.mission.specDone = true;
  st.mission.ticketsDone = true;
  st.mission.ticketsTotal = 2;
  st.mission.ticketsRemaining = 2;
  st.mission.implementDirtyInWindow = false;
  st.mission.reviewBouncedOnce = false;
  st.shelf.glossary = true;
  st.shelf.retroChips = ['double_review'];
  st.shelf.retroChipMeta = { double_review: { stageNum: 2 } };
  st.stack = [{ id: 'b1', kind: 'task', tokensK: 82, noise: false }];
  st.contextK = 82;
  st.hoursLeft = 10;

  const chipsRef = st.shelf.retroChips;
  const rWith = GAME_RULES.getReviewRisk(st, 'implement');
  const rWithout = GAME_RULES.getReviewRisk(st, 'implement', { excludeChipId: 'double_review' });
  assert.equal(st.shelf.retroChips, chipsRef, 'getReviewRisk must not replace or mutate retroChips array');
  assert.equal(rWith, 0, 'Pre-build 82k + 14k = 96k <= 100k must have 0% risk with chip');
  assert.equal(rWithout, 0, 'Pre-build 82k + 14k = 96k <= 100k must ALSO have 0% risk without chip');

  // 2. Negative intercept: executing /implement at 82k with double_review must NOT advertise guardrail intercept
  GAME_RULES.apply(st, { id: 'implement' });
  assert.notEqual(
    st.lastConsequence && st.lastConsequence.key,
    'notice_guardrail_intercept_review',
    'Stage 4 at 82k (0% risk with and without Double Review) must NOT claim a guardrail intercept',
  );

  // 3. Positive intercept: find a deterministic seed where riskWith < roll*100 < riskWithout
  let positiveTested = false;
  for (let seed = 1; seed <= 80; seed += 1) {
    const sp = GAME_RULES.makeCampaignState(seed, { rand: () => 0.5 }, { campaignRunCount: 0 });
    sp.stage = 3;
    sp.mission = structuredClone(sp.future[2]);
    sp.mission.tutorial = false;
    sp.mission.uiFog = false;
    sp.mission.prototyped = true;
    sp.mission.prototypeReturned = true;
    sp.mission.grilled = true;
    sp.mission.specDone = true;
    sp.mission.ticketsDone = true;
    sp.mission.ticketsTotal = 2;
    sp.mission.ticketsRemaining = 2;
    sp.mission.implementDirtyInWindow = false;
    sp.mission.reviewBouncedOnce = false;
    sp.shelf.glossary = true;
    sp.shelf.retroChips = ['double_review'];
    sp.shelf.retroChipMeta = { double_review: { stageNum: 2 } };
    sp.stack = [{ id: 'b1', kind: 'task', tokensK: 96, noise: false }];
    sp.contextK = 96; // 96 + 14 = 110k (Risk Zone: riskWith < riskWithout)
    sp.hoursLeft = 10;
    const rw = GAME_RULES.getReviewRisk(sp, 'implement');
    const rwo = GAME_RULES.getReviewRisk(sp, 'implement', { excludeChipId: 'double_review' });
    assert.ok(rwo > rw, 'At 96k -> 110k, double_review must strictly reduce review risk');
    GAME_RULES.apply(sp, { id: 'implement' });
    if (
      sp.lastConsequence
      && (sp.lastConsequence.key === 'notice_guardrail_intercept_review' || sp.lastConsequence.key === 'notice_guardrail_intercept_double_review_stage')
    ) {
      positiveTested = true;
      break;
    }
  }
  assert.equal(positiveTested, true, 'Must fire guardrail review intercept when roll lands between riskWith and riskWithout');

  // 4. Near-ceiling counterfactual: pre-build 128k + 14k = 142k <= 145k (post-build 142k + 14k = 156k > 145k!)
  let nearCeilingTested = false;
  for (let seed = 1; seed <= 120; seed += 1) {
    const sc = GAME_RULES.makeCampaignState(seed, { rand: () => 0.5 }, { campaignRunCount: 0 });
    sc.stage = 3;
    sc.mission = structuredClone(sc.future[2]);
    sc.mission.tutorial = false;
    sc.mission.uiFog = false;
    sc.mission.prototyped = true;
    sc.mission.prototypeReturned = true;
    sc.mission.grilled = true;
    sc.mission.specDone = true;
    sc.mission.ticketsDone = true;
    sc.mission.ticketsTotal = 2;
    sc.mission.ticketsRemaining = 2;
    sc.mission.implementDirtyInWindow = false;
    sc.mission.reviewBouncedOnce = false;
    sc.shelf.glossary = true;
    sc.shelf.retroChips = ['double_review'];
    sc.shelf.retroChipMeta = { double_review: { stageNum: 2 } };
    sc.stack = [{ id: 'b1', kind: 'task', tokensK: 124, noise: false }];
    sc.contextK = 124; // pre-build afterK = 142k <= 145k; post-build afterK would be 160k > 145k!
    sc.hoursLeft = 10;
    GAME_RULES.apply(sc, { id: 'implement' });
    if (
      sc.lastConsequence
      && (sc.lastConsequence.key === 'notice_guardrail_intercept_review' || sc.lastConsequence.key === 'notice_guardrail_intercept_double_review_stage')
    ) {
      nearCeilingTested = true;
      break;
    }
  }
  assert.equal(nearCeilingTested, true, 'Near-ceiling pre-build (128k + 14k = 142k) must still detect guardrail intercept');
});

test('Orca Review F5: Daily Grill does NOT inherit Check Shift and scopes final-stage Denis hack to round 2 only (without patching mission.num)', () => {
  // 1. 2026-01-04 round 1 is pay-nightshift-pack: must NOT be Check Shift
  const d04 = GAME_RULES.makeDailyState('2026-01-04', { rand: () => 0.5 });
  assert.equal(d04.mission.checkShift, false, 'Daily 2026-01-04 round 1 must have checkShift === false');
  const h2 = requestHint(d04, 'en', { level: 2, record: false });
  assert.equal(h2.checkShiftBlocked, false, 'Daily 2026-01-04 round 1 must NOT block Ask Matt Level 2');
  assert.equal(getViewModel(d04, 'en').mission.checkShift, false, 'Daily view model must expose checkShift === false');

  // 2. 2026-01-01 round 1 vs round 2 Denis hack WITHOUT patching mission.num (mission.num stays 10!)
  const d01 = GAME_RULES.makeDailyState('2026-01-01', { rand: () => 0.5 });
  assert.equal(d01.mission.num, 10, 'Daily round 1 keeps num === 10 for card unlocks');
  assert.equal(d01.stagesCleared, 0);
  // Make sure Denis hack is legal on round 1
  d01.mission.denisHackUsedThisStage = false;
  GAME_RULES.apply(d01, { id: 'denis_hack' });
  assert.equal(
    d01.mission.finalStageDenisHackRisk || 0,
    0,
    'Daily round 1 Denis hack must NOT set finalStageDenisHackRisk (round 2 still follows!)',
  );

  // Simulate round 2 (stagesCleared === 1, mission.num still 10)
  const d01r2 = GAME_RULES.makeDailyState('2026-01-01', { rand: () => 0.5 });
  d01r2.stagesCleared = 1;
  d01r2.stage = 1;
  d01r2.mission = structuredClone(d01r2.future[0]);
  assert.equal(d01r2.mission.num, 10);
  d01r2.mission.denisHackUsedThisStage = false;
  GAME_RULES.apply(d01r2, { id: 'denis_hack' });
  assert.ok(
    (d01r2.mission.finalStageDenisHackRisk || 0) > 0,
    'Daily round 2 Denis hack MUST set finalStageDenisHackRisk > 0',
  );
});

test('Orca Review F7: Tomorrow Plan uses task-parameterized transfer prompts (with sequential fallback) and preserves offRepoUseGrillMe in mixed miss logs', () => {
  const customTasks = [
    { en: 'prepare a hiring interview', ru: 'подготовить интервью на найм' },
    { en: 'plan database backup drill', ru: 'провести учения по бэкапу БД' },
  ];
  const staleHardcodedRe = /(quarterly board pitch|discount calculation|квартального питча|расчёта скидок)/i;

  for (const loc of ['en', 'ru']) {
    const codex = CODEX_MOD.getCodex(loc);
    for (const card of codex.cards) {
      assert.ok(typeof card.transferPrompt === 'string' && card.transferPrompt.includes('{task}'), `${loc} card ${card.id} must define transferPrompt with {task}`);
      for (const taskPair of customTasks) {
        const task = taskPair[loc];
        const formatted = CODEX_MOD.formatPromptWithTask(card.transferPrompt, task, loc);
        assert.ok(formatted.includes(task), `${loc} formatted prompt for ${card.id} must include "${task}"`);
        assert.equal(staleHardcodedRe.test(formatted), false, `${loc} formatted prompt for ${card.id} leaked stale example: ${formatted}`);
      }
    }
    // Delegation cards include sequential fallback when subagents are unavailable
    for (const delId of ['subagent', 'implement-spec']) {
      const card = codex.cards.find((c) => c.id === delId);
      const formatted = CODEX_MOD.formatPromptWithTask(card.transferPrompt, customTasks[0][loc], loc);
      const fallbackRe = loc === 'en' ? /(sequential|one at a time|fresh session)/i : /(последовательно|по одному|чистой сессии)/i;
      assert.ok(fallbackRe.test(formatted), `${loc} ${delId} transferPrompt must include sequential fallback: ${formatted}`);
    }

    // Mixed miss log: 2x needResearch + 1x offRepoUseGrillMe -> must NOT recommend /grill-with-docs; must recommend /grill-me
    const mixedLog = [
      { ok: false, notice: 'needResearch' },
      { ok: false, notice: 'needResearch' },
      { ok: false, notice: 'offRepoUseGrillMe' },
    ];
    const plan = CODEX_MOD.buildTomorrowPlan(mixedLog, loc);
    const ids = plan.recommendations.map((r) => r.id);
    assert.equal(ids.includes('grill'), false, `${loc} mixed log with offRepoUseGrillMe must NOT recommend /grill-with-docs, got: ${ids.join(', ')}`);
    assert.equal(ids.includes('grill-me'), true, `${loc} mixed log with offRepoUseGrillMe MUST recommend /grill-me, got: ${ids.join(', ')}`);
    for (const rec of plan.recommendations) {
      assert.ok(typeof rec.transferPrompt === 'string' && rec.transferPrompt.includes('{task}'), `${loc} plan rec ${rec.id} must expose transferPrompt`);
      assert.ok(typeof rec.reason === 'string' && rec.reason.length > 5 && !rec.reason.startsWith('plan_patterns.'), `${loc} plan rec ${rec.id} must have valid localized reason`);
    }
  }
});

test('Orca Review F9: Wayfinder records distinct localized branch outcomes in decisionsSoFar and displays them in wayfinder:map preview (RU & EN)', () => {
  const cyrillicRe = /[\u0400-\u04FF]/;
  const { api } = loadKernel();
  jumpV2Stage(api, 11, 6); // Stage 7 (db-zero-downtime-map, direct branch cards in ship_week_v2)
  api.step({ id: 'wayfinder' }); // charts map & auto-resolves research branch
  api.step({ id: 'clear' });
  const directOpt = api.legalActions().find((a) => String(a.id).startsWith('wayfinder_pick_'));
  assert.ok(directOpt, 'Expected direct wayfinder branch card after /clear');
  api.step({ id: directOpt.id }); // resolves wf-1

  for (const loc of ['ru', 'en']) {
    const vm = getViewModel(api.state(), loc);
    const wfItem = vm.shelf.find((i) => i.id === 'wayfinder-map');
    assert.ok(wfItem, `${loc}: wayfinder-map must be on shelf`);
    assert.ok(wfItem.decisionsSoFar.length >= 2, `${loc}: expected >= 2 recorded decisions`);
    for (const dec of wfItem.decisionsSoFar) {
      assert.ok(typeof dec.outcome === 'string' && dec.outcome.length > 5, `${loc}: decision ${dec.id} must have non-empty outcome`);
      assert.notEqual(dec.outcome, dec.title, `${loc}: decision ${dec.id} outcome must be distinct from title (${dec.title})`);
      assert.ok(wfItem.preview.includes(dec.outcome), `${loc}: wayfinder:map preview must display outcome "${dec.outcome}", got:\n${wfItem.preview}`);
      if (loc === 'en') {
        assert.equal(cyrillicRe.test(dec.outcome), false, `EN outcome leaked Cyrillic: ${dec.outcome}`);
      }
    }
  }
});

test('Side Modes T01 (Slice 1): Overtime stop irreversibly locks 5-day Free Run victory, trophies, S-rank eligibility, and Tomorrow Plan', () => {
  const { api } = loadKernel();

  const makeRunState = ({ day, overtimeDay, completedCount, bossDefeated, hoursLeft, repoHealth, tornadoHits = 0, badMoves = 0, score = 400 }) => {
    api.reset(19);
    const st = api.state();
    const completedNodes = Array.from({ length: completedCount }, (_, i) => ({
      day: i + 1,
      overtimeDay: i >= 5 ? i - 4 : 0,
      nodeId: `n${i + 1}`,
      type: i === 4 ? 'friday_boss' : 'prod_bug',
      scenarioId: 'pay-double-charge',
    }));
    st.run = {
      active: true,
      seed: 19,
      day,
      overtimeDay,
      isOvertime: overtimeDay > 0,
      bossDefeated,
      phase: 'stage',
      mapDays: completedNodes.map((n) => ({
        day: n.day,
        overtimeDay: n.overtimeDay,
        completed: true,
        choices: [],
        chosenNodeId: n.nodeId,
      })),
      currentChoices: [],
      completedNodes,
      usedScenarioIds: ['pay-double-charge'],
      bonusHoursCarry: 0,
      record: null,
    };
    st.hoursLeft = hoursLeft;
    st.repoHealth = repoHealth;
    st.score = score;
    st.badMoves = badMoves;
    st.trail = { ...(st.trail || {}), tornadoHits };
    st.mission.retroWindow = false;
    st.mission.pendingReviewChoice = null;
    api.restore(st);
    return api.state();
  };

  // 1. Overtime Day 6 stop by hours=0 with >= 85% repoHealth and 0 tornadoes -> victory locked, run_winner + s_rank, tomorrowPlan present
  const stHoursStop = makeRunState({
    day: 6, overtimeDay: 1, completedCount: 5, bossDefeated: true,
    hoursLeft: 0, repoHealth: 90, tornadoHits: 0, badMoves: 0, score: 900,
  });
  const vmHoursStop = getViewModel(stHoursStop, 'ru');
  assert.equal(vmHoursStop.status, 'lost');
  assert.equal(vmHoursStop.run.victoryLocked, true, 'Day 6 stop after Friday Boss must lock 5-day victory');
  assert.equal(vmHoursStop.run.overtimeStopped, true, 'Day 6 stop must flag overtimeStopped');
  assert.ok(vmHoursStop.tomorrowPlan, 'Day 6 Overtime stop must include Tomorrow Plan');
  const trophiesHoursStop = RULES_MOD.evaluateOutcomeTrophies(vmHoursStop);
  assert.ok(trophiesHoursStop.includes('run_winner'), `Overtime stop must award run_winner, got ${JSON.stringify(trophiesHoursStop)}`);
  assert.ok(trophiesHoursStop.includes('s_rank'), `Overtime hours-stop with 90% HP & 0 tornadoes must award s_rank, got ${JSON.stringify(trophiesHoursStop)}`);

  // 2. Overtime Day 6 stop by repoHealth=0 -> victory locked, run_winner awarded, but NO s_rank (rank naturally drops)
  const stHpStop = makeRunState({
    day: 6, overtimeDay: 1, completedCount: 5, bossDefeated: true,
    hoursLeft: 4, repoHealth: 0, tornadoHits: 1, badMoves: 3, score: 420,
  });
  const vmHpStop = getViewModel(stHpStop, 'en');
  assert.equal(vmHpStop.status, 'lost');
  assert.equal(vmHpStop.run.victoryLocked, true);
  assert.equal(vmHpStop.run.overtimeStopped, true);
  assert.ok(vmHpStop.tomorrowPlan, 'Overtime HP-stop must still include Tomorrow Plan');
  assert.notEqual(vmHpStop.rank.rank, 'S', '0% Repo Health must not reach rank S');
  const trophiesHpStop = RULES_MOD.evaluateOutcomeTrophies(vmHpStop);
  assert.ok(trophiesHpStop.includes('run_winner'), `Overtime HP-stop must award run_winner, got ${JSON.stringify(trophiesHpStop)}`);
  assert.equal(trophiesHpStop.includes('s_rank'), false, `Overtime HP-stop must NOT award s_rank, got ${JSON.stringify(trophiesHpStop)}`);

  // 3. Overtime Day 9 stop after 8 cleared days -> awards BOTH run_winner and overtime_8
  const stOt8 = makeRunState({
    day: 9, overtimeDay: 4, completedCount: 8, bossDefeated: true,
    hoursLeft: 0, repoHealth: 70, tornadoHits: 1, badMoves: 2, score: 600,
  });
  const vmOt8 = getViewModel(stOt8, 'ru');
  const trophiesOt8 = RULES_MOD.evaluateOutcomeTrophies(vmOt8);
  assert.ok(trophiesOt8.includes('run_winner'), 'Day 9 Overtime stop must award run_winner');
  assert.ok(trophiesOt8.includes('overtime_8'), 'Day 9 Overtime stop (8 cleared) must preserve overtime_8');

  // 4. Loss on Day 3 (before Friday Boss) -> NOT victoryLocked, NO run_winner, NO s_rank; ADR 0006 still shows Tomorrow Plan on defeat
  const stEarlyLoss = makeRunState({
    day: 3, overtimeDay: 0, completedCount: 2, bossDefeated: false,
    hoursLeft: 0, repoHealth: 95, tornadoHits: 0, badMoves: 0, score: 450,
  });
  const vmEarlyLoss = getViewModel(stEarlyLoss, 'ru');
  assert.equal(vmEarlyLoss.status, 'lost');
  assert.equal(vmEarlyLoss.run.victoryLocked, false, 'Day 3 loss must NOT lock victory');
  assert.equal(vmEarlyLoss.run.overtimeStopped, false, 'Day 3 loss must NOT flag overtimeStopped');
  assert.ok(vmEarlyLoss.tomorrowPlan, 'Day 3 loss must include Tomorrow Plan under ADR 0006');
  const trophiesEarlyLoss = RULES_MOD.evaluateOutcomeTrophies(vmEarlyLoss);
  assert.equal(trophiesEarlyLoss.includes('run_winner'), false, 'Day 3 loss must NOT award run_winner');
  assert.equal(trophiesEarlyLoss.includes('s_rank'), false, 'Day 3 loss must NOT award s_rank');
});

test('Side Modes T01 (Slice 2): nextOvertimePreview in overtime_choice matches exact buildRunNodeMission modifiers for Days 6..10 in RU and EN', () => {
  const { api } = loadKernel();

  const expectedByOtDay = [
    { otDay: 1, day: 6, keys: ['ot_mod_budget', 'ot_mod_jitter', 'ot_mod_smart_cap', 'ot_mod_risk'], jitterK: 8, smartK: 90, ruMust: ['−1\u00A0ч', 'ЧП', '+8k', '90k', '×1.15'], enMust: ['−1h', 'Stage Incident', '+8k', '90k', '×1.15'] },
    { otDay: 2, day: 7, keys: ['ot_mod_budget', 'ot_mod_jitter', 'ot_mod_smart_cap', 'ot_mod_risk'], jitterK: 14, smartK: 80, ruMust: ['−2\u00A0ч', '+14k', '80k', '×1.3'], enMust: ['−2h', '+14k', '80k', '×1.3'] },
    { otDay: 3, day: 8, keys: ['ot_mod_budget', 'ot_mod_jitter', 'ot_mod_smart_cap', 'ot_mod_risk', 'ot_mod_free_cap_1'], jitterK: 20, smartK: 75, ruMust: ['+20k', '75k', '×1.5', '+30%'], enMust: ['+20k', '75k', '×1.5', '+30%'] },
    { otDay: 4, day: 9, keys: ['ot_mod_budget', 'ot_mod_jitter', 'ot_mod_smart_cap', 'ot_mod_risk', 'ot_mod_free_cap_1', 'ot_mod_heal_half'], jitterK: 26, smartK: 70, ruMust: ['−3\u00A0ч', '+26k', '70k', '×1.75', '×0.5'], enMust: ['−3h', '+26k', '70k', '×1.75', '×0.5'] },
    { otDay: 5, day: 10, keys: ['ot_mod_budget', 'ot_mod_jitter', 'ot_mod_smart_cap', 'ot_mod_risk', 'ot_mod_free_cap_1', 'ot_mod_heal_half', 'ot_mod_max_events'], jitterK: 30, smartK: 65, ruMust: ['−3\u00A0ч', '+30k', '65k', '×2', '+50%'], enMust: ['−3h', '+30k', '65k', '×2', '+50%'] },
  ];

  for (const row of expectedByOtDay) {
    api.reset(19);
    const st = api.state();
    st.run = {
      active: true,
      seed: 19,
      day: row.day - 1,
      overtimeDay: row.otDay - 1,
      isOvertime: row.otDay - 1 > 0,
      bossDefeated: true,
      phase: 'overtime_choice',
      mapDays: [],
      currentChoices: [],
      completedNodes: Array.from({ length: row.day - 1 }, (_, i) => ({
        day: i + 1, overtimeDay: i >= 5 ? i - 4 : 0, nodeId: `n${i + 1}`, type: i === 4 ? 'friday_boss' : 'prod_bug', scenarioId: 'pay-double-charge',
      })),
      usedScenarioIds: [],
      bonusHoursCarry: 0,
      record: null,
    };
    api.restore(st);

    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    const previewRu = vmRu.run.nextOvertimePreview;
    const previewEn = vmEn.run.nextOvertimePreview;

    assert.ok(previewRu && previewEn, `Day ${row.day}: nextOvertimePreview must be populated in overtime_choice`);
    assert.equal(previewRu.day, row.day);
    assert.equal(previewRu.overtimeDay, row.otDay);

    // Cross-check against actual buildRunNodeMission output for the same Overtime day
    const fork = buildRunDayFork(19, row.day, [], row.otDay);
    const actualMission = buildRunNodeMission(fork[0], 19, { contextScale: 1, hpScale: 1 }, { overtimeDay: row.otDay });
    assert.deepEqual(
      previewRu.modifiers.map((m) => m.key),
      actualMission.overtimeModifiers.map((m) => m.key),
      `Day ${row.day}: preview modifier keys must exactly match buildRunNodeMission`,
    );
    assert.deepEqual(previewRu.modifiers.map((m) => m.key), row.keys);
    if (row.smartK) {
      const capMod = previewRu.modifiers.find((m) => m.key === 'ot_mod_smart_cap');
      assert.equal(capMod?.params?.k, row.smartK);
    }

    const joinedRu = previewRu.modifiers.map((m) => m.text).join(' | ');
    const joinedEn = previewEn.modifiers.map((m) => m.text).join(' | ');
    for (const token of row.ruMust) {
      assert.ok(joinedRu.includes(token), `Day ${row.day} RU preview must include "${token}", got: ${joinedRu}`);
    }
    for (const token of row.enMust) {
      assert.ok(joinedEn.includes(token), `Day ${row.day} EN preview must include "${token}", got: ${joinedEn}`);
    }
    assert.equal(/[А-Яа-яЁё]/.test(joinedEn), false, `Day ${row.day} EN preview must not leak Cyrillic: ${joinedEn}`);
  }

  // Outside overtime_choice, nextOvertimePreview must be null
  api.reset(19);
  const stStage = api.state();
  stStage.run = {
    active: true, seed: 19, day: 5, overtimeDay: 0, isOvertime: false, bossDefeated: false,
    phase: 'stage', mapDays: [], currentChoices: [], completedNodes: [], usedScenarioIds: [], bonusHoursCarry: 0, record: null,
  };
  api.restore(stStage);
  assert.equal(getViewModel(api.state(), 'ru').run.nextOvertimePreview, null);
});

test('Side Modes T03: recomputeDailyStats and applyDailyOutcome enforce honest calendar Daily Streak, liveWin, Archive isolation, bestStreak, and legacy compatibility', () => {
  assert.equal(typeof SCENARIOS_MOD.recomputeDailyStats, 'function', 'scenarios.js must export recomputeDailyStats');
  assert.equal(typeof RULES_MOD.recomputeDailyStats, 'function', 'rules.js must re-export recomputeDailyStats');
  assert.equal(typeof SCENARIOS_MOD.applyDailyOutcome, 'function', 'scenarios.js must export applyDailyOutcome');

  const recompute = SCENARIOS_MOD.recomputeDailyStats;
  const applyOutcome = SCENARIOS_MOD.applyDailyOutcome;

  // 1. Active live streak ending today (2 days in a row)
  const todayStats = recompute({
    '2026-04-09': { won: true, liveWin: true, moveStrip: '✅✅', peakContextK: 78, tornadoCount: 0, repoHealth: 100 },
    '2026-04-10': { won: true, liveWin: true, moveStrip: '✅✅', peakContextK: 82, tornadoCount: 0, repoHealth: 95 },
  }, '2026-04-10');
  assert.equal(todayStats.streak, 2);
  assert.equal(todayStats.bestStreak, 2);
  assert.equal(todayStats.wins, 2);
  assert.equal(todayStats.lastWonDate, '2026-04-10');

  // 2. Active live streak ending yesterday (still alive on todayIso before playing today)
  const yesterdayStats = recompute({
    '2026-04-08': { won: true, liveWin: true },
    '2026-04-09': { won: true, liveWin: true },
  }, '2026-04-10');
  assert.equal(yesterdayStats.streak, 2, 'Live win yesterday must keep streak alive today');
  assert.equal(yesterdayStats.bestStreak, 2);
  assert.equal(yesterdayStats.wins, 2);

  // 3. Gap >= 2 days resets current streak to 0 while preserving historical bestStreak
  const expiredStats = recompute({
    '2026-04-05': { won: true, liveWin: true },
    '2026-04-06': { won: true, liveWin: true },
    '2026-04-07': { won: true, liveWin: true },
  }, '2026-04-10');
  assert.equal(expiredStats.streak, 0, 'Missing >= 2 calendar days must reset current streak to 0');
  assert.equal(expiredStats.bestStreak, 3, 'Historical bestStreak must be preserved');
  assert.equal(expiredStats.wins, 3);

  // 4. Archive win (liveWin: false) increments wins & marks day cleared, but does NOT stitch streak retroactively
  const archiveNoStitch = recompute({
    '2026-04-08': { won: true, liveWin: true },
    '2026-04-09': { won: true, liveWin: false }, // completed via Daily Archive
    '2026-04-10': { won: true, liveWin: true },
  }, '2026-04-10');
  assert.equal(archiveNoStitch.wins, 3, 'Archive win must count toward total wins');
  assert.equal(archiveNoStitch.streak, 1, 'Archive win must NOT stitch a 3-day streak retroactively');
  assert.equal(archiveNoStitch.bestStreak, 1);
  assert.equal(archiveNoStitch.playedDates['2026-04-09'].won, true);
  assert.equal(archiveNoStitch.playedDates['2026-04-09'].liveWin, false);

  // 5. Archive win on yesterday does NOT revive an expired live streak from 2+ days ago
  const archiveNoRevive = recompute({
    '2026-04-07': { won: true, liveWin: true },
    '2026-04-08': { won: true, liveWin: true },
    '2026-04-09': { won: true, liveWin: false },
  }, '2026-04-10');
  assert.equal(archiveNoRevive.wins, 3);
  assert.equal(archiveNoRevive.streak, 0, 'Archive win on yesterday must NOT revive expired live streak');
  assert.equal(archiveNoRevive.bestStreak, 2);

  // 6. Legacy records without liveWin field default to liveWin: true
  const legacyStats = recompute({
    '2026-04-08': { won: true, moveStrip: '✅✅', peakContextK: 70, tornadoCount: 0, repoHealth: 100 },
    '2026-04-09': { won: true, moveStrip: '✅✅', peakContextK: 75, tornadoCount: 0, repoHealth: 100 },
  }, '2026-04-10');
  assert.equal(legacyStats.streak, 2, 'Legacy records without liveWin must be treated as liveWin: true');
  assert.equal(legacyStats.bestStreak, 2);
  assert.equal(legacyStats.playedDates['2026-04-08'].liveWin, true);
  assert.equal(legacyStats.playedDates['2026-04-09'].liveWin, true);

  // 7. applyDailyOutcome records liveWin: true on same-day win, liveWin: false on past-date Archive win, and preserves prior liveWin: true
  const step1 = applyOutcome({}, {
    dateStr: '2026-04-10',
    todayIso: '2026-04-10',
    won: true,
    moveStrip: '✅✅',
    peakContextK: 80,
    tornadoCount: 0,
    repoHealth: 100,
  });
  assert.equal(step1.playedDates['2026-04-10'].liveWin, true);
  assert.equal(step1.streak, 1);
  assert.equal(step1.wins, 1);

  const step2 = applyOutcome(step1.playedDates, {
    dateStr: '2026-04-09',
    todayIso: '2026-04-10',
    won: true,
    moveStrip: '✅✅',
    peakContextK: 88,
    tornadoCount: 0,
    repoHealth: 90,
  });
  assert.equal(step2.playedDates['2026-04-09'].won, true);
  assert.equal(step2.playedDates['2026-04-09'].liveWin, false, 'Past-date win must record liveWin: false');
  assert.equal(step2.wins, 2);
  assert.equal(step2.streak, 1, 'Past-date win must not extend current streak');

  // Replaying an already live-won past date from Archive must preserve liveWin: true
  const step3 = applyOutcome({
    '2026-04-09': { won: true, liveWin: true },
    '2026-04-10': { won: true, liveWin: true },
  }, {
    dateStr: '2026-04-09',
    todayIso: '2026-04-10',
    won: true,
    moveStrip: '✅✅',
    peakContextK: 64,
    tornadoCount: 0,
    repoHealth: 100,
  });
  assert.equal(step3.playedDates['2026-04-09'].liveWin, true, 'Replaying a live-won date must preserve liveWin: true');
  assert.equal(step3.streak, 2);
});

test('Ticket 04 (Slice 1): prod_bug Overtime +2h bonus is applied on top of the 6h floor for overtimeDay 1..5', () => {
  const bugScenario = SCENARIO_POOL.find((sc) => sc.archetype === 'bug_full_cycle');
  assert.ok(bugScenario, 'Expected a bug_full_cycle scenario in SCENARIO_POOL');
  const tierCfg = { totalStages: 10, startHealth: 100, extraHours: 0, tokenJitter: 8 };

  for (let overtimeDay = 1; overtimeDay <= 5; overtimeDay += 1) {
    const node = {
      nodeId: `ot-prod-bug-d${5 + overtimeDay}`,
      day: 5 + overtimeDay,
      choiceIndex: 0,
      type: 'prod_bug',
      scenarioId: bugScenario.id,
      rareRetro: false,
    };
    const withoutBonus = buildRunNodeMission(node, 42, tierCfg, { bonusHoursCarry: 0, overtimeDay });
    const withBonus = buildRunNodeMission(node, 42, tierCfg, { bonusHoursCarry: 2, overtimeDay });

    assert.ok(withoutBonus.hoursBudget >= 5, `overtimeDay=${overtimeDay} prod_bug without bonus must respect 5h floor (got ${withoutBonus.hoursBudget})`);
    assert.equal(withBonus.hoursBudget, withoutBonus.hoursBudget + 2, `overtimeDay=${overtimeDay} prod_bug with +2h bonus must be strictly +2h above without-bonus`);
    assert.equal(withBonus.turnBudget, withBonus.hoursBudget, `overtimeDay=${overtimeDay} turnBudget must stay synced with hoursBudget`);
  }
});

test('Ticket 04 (Slice 2): Daily Grill no_compact modifier never collides with Lena Stretch Goal no_compact across all 365 days of 2026', () => {
  const startUtc = Date.UTC(2026, 0, 1);
  let noCompactDays = 0;

  for (let dayIdx = 0; dayIdx < 365; dayIdx += 1) {
    const dt = new Date(startUtc + dayIdx * 86400000);
    const dateStr = dt.toISOString().slice(0, 10);
    const { api } = loadKernel();
    startDaily(api, dateStr);
    const s1 = api.state();
    const modId = s1.daily.modifier.id;
    assert.ok(s1.mission.caprice && s1.mission.caprice.id, `${dateStr} Stage 1 must have a Lena Stretch Goal`);

    if (modId !== 'no_compact') continue;
    noCompactDays += 1;

    assert.notEqual(
      s1.mission.caprice.id,
      'no_compact',
      `${dateStr} Stage 1: Daily modifier no_compact must not pair with Stretch Goal no_compact`,
    );

    // Determinism check on Stage 1
    const { api: apiRepeat } = loadKernel();
    startDaily(apiRepeat, dateStr);
    assert.equal(
      apiRepeat.state().mission.caprice.id,
      s1.mission.caprice.id,
      `${dateStr} Stage 1 Stretch Goal must remain deterministic by date`,
    );

    // Advance cleanly to Stage 2 and verify Stage 2 caprice never collides either
    let steps = 0;
    while (api.status() === 'playing' && api.state().stage === 0 && steps++ < 80) {
      const obs = GAME_RULES.env.observe(api.state());
      const act = chooseAction({}, { observation: obs, legal: publicLegal(api) });
      assert.equal(api.step(act), true, `${dateStr}: failed step ${act} while reaching Stage 2`);
    }
    const s2 = api.state();
    assert.equal(s2.stage, 1, `${dateStr}: expected to reach Daily Grill Stage 2`);
    assert.ok(s2.mission.caprice && s2.mission.caprice.id, `${dateStr} Stage 2 must have a Lena Stretch Goal`);
    assert.notEqual(
      s2.mission.caprice.id,
      'no_compact',
      `${dateStr} Stage 2: Daily modifier no_compact must not pair with Stretch Goal no_compact`,
    );
  }

  assert.ok(noCompactDays >= Math.floor(365 / DAILY_MODIFIERS.length), `Expected >= ${Math.floor(365 / DAILY_MODIFIERS.length)} no_compact days in 2026, got ${noCompactDays}`);
});

test('Ticket 04 (Slice 3): Lena Stretch Goal description omits /retro bonus on Daily Stage 2, Free Run Friday Boss, and Lena persona (RU + EN)', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. Daily Grill Stage 1 (grants /retro) vs Stage 2 (no /retro window)
  const { api: dailyApi } = loadKernel();
  startDaily(dailyApi, '2026-03-10');
  const vmDaily1Ru = getViewModel(dailyApi.state(), 'ru');
  const vmDaily1En = getViewModel(dailyApi.state(), 'en');
  assert.equal(vmDaily1Ru.mission.caprice.grantsRetroBonus, true, 'Daily Stage 1 should grant /retro expansion');
  assert.ok(vmDaily1Ru.mission.caprice.desc.includes('/retro'), `Daily Stage 1 RU desc should mention /retro: ${vmDaily1Ru.mission.caprice.desc}`);
  assert.ok(vmDaily1En.mission.caprice.desc.includes('/retro'), `Daily Stage 1 EN desc should mention /retro: ${vmDaily1En.mission.caprice.desc}`);

  let steps = 0;
  while (dailyApi.status() === 'playing' && dailyApi.state().stage === 0 && steps++ < 80) {
    const obs = GAME_RULES.env.observe(dailyApi.state());
    const act = chooseAction({}, { observation: obs, legal: publicLegal(dailyApi) });
    assert.equal(dailyApi.step(act), true, `Daily Stage 1 step failed: ${act}`);
  }
  assert.equal(dailyApi.state().stage, 1, 'Expected Daily Grill to reach Stage 2');

  // Check all 4 caprice IDs on Daily Stage 2 in RU + EN
  for (const cap of LENA_CAPRICES) {
    const s2 = JSON.parse(JSON.stringify(dailyApi.state()));
    s2.mission.caprice = { id: cap.id, bonusScore: cap.bonusScore };
    const vmRu = getViewModel(s2, 'ru');
    const vmEn = getViewModel(s2, 'en');
    assert.equal(vmRu.mission.caprice.grantsRetroBonus, false, `Daily Stage 2 (${cap.id}) must have grantsRetroBonus=false`);
    assert.equal(vmRu.mission.caprice.desc.includes('/retro'), false, `Daily Stage 2 RU (${cap.id}) must omit /retro: ${vmRu.mission.caprice.desc}`);
    assert.equal(vmEn.mission.caprice.desc.includes('/retro'), false, `Daily Stage 2 EN (${cap.id}) must omit /retro: ${vmEn.mission.caprice.desc}`);
    assert.ok(vmRu.mission.caprice.desc.includes(`+${cap.bonusScore}${NBSP}очков`), `Daily Stage 2 RU (${cap.id}) must include score bonus with NBSP: ${vmRu.mission.caprice.desc}`);
    assert.ok(vmEn.mission.caprice.desc.includes(`+${cap.bonusScore} pts`), `Daily Stage 2 EN (${cap.id}) must include score bonus: ${vmEn.mission.caprice.desc}`);
    assert.equal(cyrillicRe.test(vmEn.mission.caprice.desc), false, `Daily Stage 2 EN (${cap.id}) leaked Cyrillic: ${vmEn.mission.caprice.desc}`);
  }

  // 2. Free Run Day 1: Standard persona on a /retro-granting node (grants /retro) vs non-retro node vs Lena persona (already 3 /retro options)
  const { api: runStdApi } = loadKernel();
  startRun(runStdApi, 77, { personaId: 'standard' });
  const day1Choices = runStdApi.state().run.currentChoices || [];
  const grantsRetro = (c) => c && (c.type === 'product_feature' || c.type === 'wayfinder_epic' || c.rareRetro);
  const retroIdx = day1Choices.findIndex(grantsRetro);
  const nonRetroIdx = day1Choices.findIndex((c) => !grantsRetro(c));
  assert.ok(retroIdx >= 0, 'Expected at least one /retro-granting node on Free Run Day 1');
  assert.equal(runStdApi.step(`choose_node_${retroIdx}`), true, 'Expected Free Run Day 1 branch choice for standard persona');
  const vmRunStdRu = getViewModel(runStdApi.state(), 'ru');
  const vmRunStdEn = getViewModel(runStdApi.state(), 'en');
  assert.equal(vmRunStdRu.mission.caprice.grantsRetroBonus, true, 'Free Run Day 1 standard persona on retro node should grant /retro expansion');
  assert.ok(vmRunStdRu.mission.caprice.desc.includes('/retro'), `Free Run Day 1 standard RU should mention /retro: ${vmRunStdRu.mission.caprice.desc}`);
  assert.ok(vmRunStdEn.mission.caprice.desc.includes('/retro'), `Free Run Day 1 standard EN should mention /retro: ${vmRunStdEn.mission.caprice.desc}`);

  if (nonRetroIdx >= 0) {
    const { api: runNoRetroApi } = loadKernel();
    startRun(runNoRetroApi, 77, { personaId: 'standard' });
    assert.equal(runNoRetroApi.step(`choose_node_${nonRetroIdx}`), true);
    const vmNoRetro = getViewModel(runNoRetroApi.state(), 'ru');
    assert.equal(vmNoRetro.mission.caprice.grantsRetroBonus, false, 'Free Run node with grantsChip=false must omit /retro promise');
    assert.equal(vmNoRetro.mission.caprice.desc.includes('/retro'), false, 'Free Run node with grantsChip=false RU must omit /retro');
  }

  const { api: runLenaApi } = loadKernel();
  startRun(runLenaApi, 77, { personaId: 'lena' });
  assert.equal(runLenaApi.step(`choose_node_${retroIdx}`), true, 'Expected Free Run Day 1 branch choice for Lena persona');
  const vmRunLenaRu = getViewModel(runLenaApi.state(), 'ru');
  const vmRunLenaEn = getViewModel(runLenaApi.state(), 'en');
  assert.equal(vmRunLenaRu.mission.caprice.grantsRetroBonus, false, 'Free Run with Lena persona must have grantsRetroBonus=false');
  assert.equal(vmRunLenaRu.mission.caprice.desc.includes('/retro'), false, `Free Run Lena RU must omit /retro: ${vmRunLenaRu.mission.caprice.desc}`);
  assert.equal(vmRunLenaEn.mission.caprice.desc.includes('/retro'), false, `Free Run Lena EN must omit /retro: ${vmRunLenaEn.mission.caprice.desc}`);
  assert.equal(cyrillicRe.test(vmRunLenaEn.mission.caprice.desc), false, `Free Run Lena EN leaked Cyrillic: ${vmRunLenaEn.mission.caprice.desc}`);

  // 3. Free Run Day 5 Friday Boss (standard persona, no /retro window after boss)
  let bossSteps = 0;
  while (runStdApi.status() === 'playing' && runStdApi.state().run.day < 5 && bossSteps++ < 220) {
    const obs = GAME_RULES.env.observe(runStdApi.state());
    const act = chooseAction({}, { observation: obs, legal: publicLegal(runStdApi) });
    assert.equal(runStdApi.step(act), true, `Free Run step failed before Friday Boss: ${act}`);
  }
  assert.equal(runStdApi.state().run.day, 5, 'Expected Free Run to reach Day 5 Friday Boss');
  assert.equal(runStdApi.state().mission.runNodeType, 'friday_boss', 'Expected Day 5 node to be friday_boss');
  const vmBossRu = getViewModel(runStdApi.state(), 'ru');
  const vmBossEn = getViewModel(runStdApi.state(), 'en');
  assert.equal(vmBossRu.mission.caprice.grantsRetroBonus, false, 'Free Run Friday Boss must have grantsRetroBonus=false');
  assert.equal(vmBossRu.mission.caprice.desc.includes('/retro'), false, `Free Run Friday Boss RU must omit /retro: ${vmBossRu.mission.caprice.desc}`);
  assert.equal(vmBossEn.mission.caprice.desc.includes('/retro'), false, `Free Run Friday Boss EN must omit /retro: ${vmBossEn.mission.caprice.desc}`);
  assert.equal(cyrillicRe.test(vmBossEn.mission.caprice.desc), false, `Free Run Friday Boss EN leaked Cyrillic: ${vmBossEn.mission.caprice.desc}`);
});

test('Side Modes T05: unified menu Modes & Personas key, side-mode continue/reset-guard i18n parity, and removed dead menu keys', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');

  // Unified menu replaces duplicate Free Run / Daily Grill launch buttons with Modes & Personas
  assert.equal(ru.menuDailyBtn, undefined, 'menuDailyBtn must be removed');
  assert.equal(en.menuDailyBtn, undefined, 'menuDailyBtn must be removed');
  assert.equal(ru.menuFreeRunBtn, undefined, 'menuFreeRunBtn must be removed');
  assert.equal(en.menuFreeRunBtn, undefined, 'menuFreeRunBtn must be removed');
  assert.equal(html.includes('id="menu-daily"'), false, 'index.html must remove #menu-daily');
  assert.equal(html.includes('id="menu-free-run"'), false, 'index.html must remove #menu-free-run');
  assert.equal(html.includes('id="menu-modes"'), true, 'index.html must expose #menu-modes');

  const requiredKeys = [
    'menuModesBtn',
    'modesContinueRun',
    'modesContinueDaily',
    'modesStartNewBtn',
    'confirmRunTitle',
    'confirmNewRun',
    'confirmDailyTitle',
    'confirmNewDaily',
    'confirmStay',
    'confirmLeaveIsolatedTitle',
    'confirmLeaveIsolated',
    'confirmLeaveYes',
  ];
  for (const key of requiredKeys) {
    assert.equal(typeof ru[key], 'string', `Missing RU key: ${key}`);
    assert.equal(typeof en[key], 'string', `Missing EN key: ${key}`);
    assert.ok(ru[key].trim().length > 0, `Empty RU key: ${key}`);
    assert.ok(en[key].trim().length > 0, `Empty EN key: ${key}`);
  }
  assert.match(en.menuModesBtn, /Modes.*Personas/i);
  assert.match(ru.menuModesBtn, /Режимы.*персоны/i);
});

test('Side Modes T02 (Slice 1): Free Run duel verdict uses 3-state outcome (beat/draw/behind), includes pluralized days & scores in RU+EN, and accepts Overtime stop', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const makeNodes = (count) => Array.from({ length: count }, (_, idx) => ({
    day: idx + 1,
    overtimeDay: idx >= 5 ? idx - 4 : 0,
    nodeId: `n${idx + 1}`,
    type: idx === 4 ? 'friday_boss' : 'prod_bug',
    scenarioId: 'pay-double-charge',
  }));

  const makeRunView = ({ seed = 4242, personaId = 'default', days = 5, score = 1400, status = 'won', overtimeStopped = false }) => {
    const { api } = loadKernel();
    startRun(api, seed, { personaId });
    const st = api.state();
    st.score = score;
    st.repoHealth = 90;
    st.run.completedNodes = makeNodes(days);
    st.run.bossDefeated = days >= 5;
    st.run.day = overtimeStopped ? days + 1 : days;
    st.run.overtimeDay = overtimeStopped ? Math.max(1, days - 4) : Math.max(0, days - 5);
    st.run.isOvertime = st.run.overtimeDay > 0;
    if (status === 'won') {
      st.run.phase = 'finished';
    } else if (status === 'lost') {
      st.run.phase = 'stage';
      st.hoursLeft = 0;
    }
    const vmRu = getViewModel(st, 'ru');
    const vmEn = getViewModel(st, 'en');
    return {
      ru: vmRu,
      en: vmEn,
      score: Math.round(vmRu.rank.score),
    };
  };

  // 1. Beat by days even with LOWER score (6 days / lower score vs 5 days / higher score)
  {
    const myRun = makeRunView({ days: 6, score: 600, status: 'won' });
    const targetScore = myRun.score + 600;
    const duel = { v: 2, mode: 'run', seed: 4242, personaId: 'default', days: 5, score: targetScore, rank: 'S', hp: 95 };

    const vRu = buildDuelVerdictData(duel, myRun.ru, 'ru');
    const vEn = buildDuelVerdictData(duel, myRun.en, 'en');
    assert.equal(vRu.visible, true);
    assert.equal(vRu.outcome, 'beat');
    assert.equal(vRu.beat, true);
    assert.equal(vEn.outcome, 'beat');
    assert.equal(vEn.beat, true);
    assert.ok(vRu.text.includes(`6${NBSP}дней`) && vRu.text.includes(`5${NBSP}дней`), `RU beat must show both days: ${vRu.text}`);
    assert.ok(vRu.text.includes(`${myRun.score}${NBSP}очков`) && vRu.text.includes(`${targetScore}${NBSP}очков`), `RU beat must show both scores with NBSP: ${vRu.text}`);
    assert.ok(vEn.text.includes(`6${NBSP}days`) && vEn.text.includes(`5${NBSP}days`), `EN beat must show both days: ${vEn.text}`);
    assert.ok(vEn.text.includes(`${myRun.score} pts`) && vEn.text.includes(`${targetScore} pts`), `EN beat must show both scores: ${vEn.text}`);
    assert.equal(cyrillicRe.test(vEn.text), false, `EN beat leaked Cyrillic: ${vEn.text}`);
  }

  // 2. Behind by days even with HIGHER score (5 days / higher score vs 6 days / lower score)
  {
    const myRun = makeRunView({ days: 5, score: 2200, status: 'won' });
    const targetScore = Math.max(100, myRun.score - 700);
    const duel = { v: 2, mode: 'run', seed: 4242, personaId: 'default', days: 6, score: targetScore, rank: 'A', hp: 85 };

    const vRu = buildDuelVerdictData(duel, myRun.ru, 'ru');
    const vEn = buildDuelVerdictData(duel, myRun.en, 'en');
    assert.equal(vRu.outcome, 'behind');
    assert.equal(vRu.beat, false);
    assert.equal(vEn.outcome, 'behind');
    assert.equal(vEn.beat, false);
    assert.ok(vRu.text.includes(`5${NBSP}дней`) && vRu.text.includes(`6${NBSP}дней`), `RU behind must show both days: ${vRu.text}`);
    assert.ok(vRu.text.includes(`${myRun.score}${NBSP}очков`) && vRu.text.includes(`${targetScore}${NBSP}очков`), `RU behind must show both scores with NBSP: ${vRu.text}`);
    assert.ok(vEn.text.includes(`5${NBSP}days`) && vEn.text.includes(`6${NBSP}days`), `EN behind must show both days: ${vEn.text}`);
    assert.equal(cyrillicRe.test(vEn.text), false, `EN behind leaked Cyrillic: ${vEn.text}`);
  }

  // 3. Exact tie in Free Run (same days, score, rank & hp) -> outcome === 'draw', beat === false
  {
    const myRun = makeRunView({ days: 5, score: 1400, status: 'won' });
    const duel = { v: 2, mode: 'run', seed: 4242, personaId: 'default', days: 5, score: myRun.score, rank: myRun.ru.rank.rank, hp: 90 };

    const vRu = buildDuelVerdictData(duel, myRun.ru, 'ru');
    const vEn = buildDuelVerdictData(duel, myRun.en, 'en');
    assert.equal(vRu.outcome, 'draw');
    assert.equal(vRu.beat, false);
    assert.equal(vEn.outcome, 'draw');
    assert.equal(vEn.beat, false);
    assert.ok(vRu.text.includes('Ничья — счёт повторен!'), `RU draw verdict must say Ничья — счёт повторен!: ${vRu.text}`);
    assert.ok(vRu.text.includes(`5${NBSP}дней`) && vRu.text.includes(`${myRun.score}${NBSP}очков`), `RU draw must show days and score: ${vRu.text}`);
    assert.ok(/Draw/i.test(vEn.text) && vEn.text.includes(`5${NBSP}days`) && vEn.text.includes(`${myRun.score} pts`), `EN draw must show Draw, days and score: ${vEn.text}`);
    assert.equal(cyrillicRe.test(vEn.text), false, `EN draw leaked Cyrillic: ${vEn.text}`);
  }

  // 4. Overtime stop on Day 7 (6 cleared days, status === 'lost', victoryLocked === true) is valid for Duel
  {
    const otStop = makeRunView({ days: 6, score: 1100, status: 'lost', overtimeStopped: true });
    assert.equal(otStop.ru.run.victoryLocked, true);
    assert.equal(otStop.ru.run.overtimeStopped, true);

    const duel5Days = { v: 2, mode: 'run', seed: 4242, personaId: 'default', days: 5, score: otStop.score + 500, rank: 'S', hp: 95 };
    const beatOt = buildDuelVerdictData(duel5Days, otStop.ru, 'ru');
    assert.equal(beatOt.outcome, 'beat', 'Overtime stop with 6 cleared days must beat 5-day duel');
    assert.equal(beatOt.beat, true);

    const duelTieOt = { v: 2, mode: 'run', seed: 4242, personaId: 'default', days: 6, score: otStop.score, rank: otStop.ru.rank.rank, hp: 90 };
    const drawOt = buildDuelVerdictData(duelTieOt, otStop.ru, 'ru');
    assert.equal(drawOt.outcome, 'draw', 'Overtime stop with identical days & score must be draw');
    assert.equal(drawOt.beat, false);
  }

  // 5. Early loss before Friday Boss (Day 3, 2 cleared days, status === 'lost', victoryLocked === false) -> behind + RU/EN pluralization (1 day / 2 days)
  {
    const earlyLoss = makeRunView({ days: 2, score: 900, status: 'lost', overtimeStopped: false });
    assert.equal(earlyLoss.ru.run.victoryLocked, false);
    const duel1Day = { v: 2, mode: 'run', seed: 4242, personaId: 'default', days: 1, score: 200, rank: 'B', hp: 70 };
    const vRu = buildDuelVerdictData(duel1Day, earlyLoss.ru, 'ru');
    const vEn = buildDuelVerdictData(duel1Day, earlyLoss.en, 'en');
    assert.equal(vRu.outcome, 'behind', 'Pre-Friday loss must always be behind');
    assert.equal(vRu.beat, false);
    assert.ok(vRu.text.includes(`2${NBSP}дня`) && vRu.text.includes(`1${NBSP}день`), `RU pluralization for 2/1 days: ${vRu.text}`);
    assert.ok(vEn.text.includes(`2${NBSP}days`) && vEn.text.includes(`1${NBSP}day`), `EN pluralization for 2/1 days: ${vEn.text}`);
  }
});

test('Side Modes T02 (Slice 2): Daily Grill duel verdict distinguishes beat, draw, and behind in RU and EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const dateStr = '2026-04-12';

  const makeDailyView = ({ score = 1200, won = true }) => {
    const { api } = loadKernel();
    startDaily(api, dateStr);
    const st = api.state();
    st.score = score;
    st.repoHealth = won ? 95 : 0;
    st.stagesCleared = won ? st.totalStages : 1;
    const vmRu = getViewModel(st, 'ru');
    const vmEn = getViewModel(st, 'en');
    return {
      ru: vmRu,
      en: vmEn,
      score: Math.round(vmRu.rank.score),
    };
  };

  const baseDaily = makeDailyView({ score: 1200, won: true });
  const duelBase = {
    v: 2,
    mode: 'daily',
    date: dateStr,
    dayNumber: baseDaily.ru.daily.dayNumber,
    modifierId: baseDaily.ru.daily.modifier.id,
    score: baseDaily.score,
    rank: baseDaily.ru.rank.rank,
    hp: 95,
  };

  // 1. Exact tie -> draw (NOT beat!)
  {
    const vRu = buildDuelVerdictData(duelBase, baseDaily.ru, 'ru');
    const vEn = buildDuelVerdictData(duelBase, baseDaily.en, 'en');
    assert.equal(vRu.visible, true);
    assert.equal(vRu.outcome, 'draw');
    assert.equal(vRu.beat, false);
    assert.equal(vEn.outcome, 'draw');
    assert.equal(vEn.beat, false);
    assert.ok(vRu.text.includes('Ничья — счёт повторен!'), `RU daily draw must say Ничья — счёт повторен!: ${vRu.text}`);
    assert.ok(vRu.text.includes(`${baseDaily.score}${NBSP}очков`), `RU daily draw must use NBSP before очков: ${vRu.text}`);
    assert.ok(/Draw/i.test(vEn.text) && vEn.text.includes(`${baseDaily.score} pts`), `EN daily draw: ${vEn.text}`);
    assert.equal(cyrillicRe.test(vEn.text), false, `EN daily draw leaked Cyrillic: ${vEn.text}`);
  }

  // 2. Beat (strictly greater score)
  {
    const higher = makeDailyView({ score: 1700, won: true });
    assert.ok(higher.score > duelBase.score);
    const vRu = buildDuelVerdictData(duelBase, higher.ru, 'ru');
    const vEn = buildDuelVerdictData(duelBase, higher.en, 'en');
    assert.equal(vRu.outcome, 'beat');
    assert.equal(vRu.beat, true);
    assert.equal(vEn.outcome, 'beat');
    assert.equal(vEn.beat, true);
    assert.equal(cyrillicRe.test(vEn.text), false);
  }

  // 3. Behind (lower score, even when won)
  {
    const lower = makeDailyView({ score: 600, won: true });
    assert.ok(lower.score < duelBase.score);
    const vRu = buildDuelVerdictData(duelBase, lower.ru, 'ru');
    const vEn = buildDuelVerdictData(duelBase, lower.en, 'en');
    assert.equal(vRu.outcome, 'behind');
    assert.equal(vRu.beat, false);
    assert.equal(vEn.outcome, 'behind');
    assert.equal(vEn.beat, false);
    assert.equal(cyrillicRe.test(vEn.text), false);
  }

  // 4. Lost Daily Grill -> always behind even if score >= target
  {
    const lost = makeDailyView({ score: 2500, won: false });
    const vRu = buildDuelVerdictData({ ...duelBase, score: 100 }, lost.ru, 'ru');
    assert.equal(vRu.outcome, 'behind');
    assert.equal(vRu.beat, false);
  }

  // 5. Non-matching duel date -> visible: false, outcome: null, beat: false
  {
    const mismatched = buildDuelVerdictData({ ...duelBase, date: '2026-04-13' }, baseDaily.ru, 'ru');
    assert.equal(mismatched.visible, false);
    assert.equal(mismatched.outcome, null);
    assert.equal(mismatched.beat, false);
  }
});

test('Ticket 06 (Slice 1): Free Run view-model exposes bonusHoursCarry and current-day overtimeModifiers on map in RU and EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. Campaign baseline: bonusHoursCarry = 0, overtimeModifiers = []
  const { api: campApi } = loadKernel();
  campApi.reset(1);
  const vmCamp = getViewModel(campApi.state(), 'ru');
  assert.equal(vmCamp.run.bonusHoursCarry, 0, 'Campaign view-model should have bonusHoursCarry === 0');
  assert.deepEqual(vmCamp.run.overtimeModifiers, [], 'Campaign view-model should have empty overtimeModifiers');

  // 2. Free Run Day 1 map: bonusHoursCarry = 0, overtimeModifiers = []
  const { api: runApi } = loadKernel();
  startRun(runApi, 42, { personaId: 'lena' });
  const vmDay1Ru = getViewModel(runApi.state(), 'ru');
  assert.equal(vmDay1Ru.run.phase, 'map');
  assert.equal(vmDay1Ru.persona.id, 'lena');
  assert.equal(vmDay1Ru.run.bonusHoursCarry, 0, 'Fresh Free Run map should start with bonusHoursCarry === 0');
  assert.deepEqual(vmDay1Ru.run.overtimeModifiers, [], 'Day 1 map should have empty overtimeModifiers');

  // 3. Carried bonus hours from prod_bug (+2h) and nextStageBonusHours (+1h)
  const carryState = JSON.parse(JSON.stringify(runApi.state()));
  carryState.run.bonusHoursCarry = 2;
  assert.equal(getViewModel(carryState, 'ru').run.bonusHoursCarry, 2, 'View-model should expose run.bonusHoursCarry = 2');
  carryState.nextStageBonusHours = 1;
  assert.equal(getViewModel(carryState, 'en').run.bonusHoursCarry, 3, 'View-model should sum run.bonusHoursCarry + nextStageBonusHours');

  // 4. Overtime map Days 6 (ot=1), 7 (ot=2), 9 (ot=4), 10 (ot=5): current-day overtimeModifiers match spec thresholds
  const expectedByOtDay = [
    { otDay: 1, keys: ['ot_mod_budget', 'ot_mod_jitter', 'ot_mod_smart_cap', 'ot_mod_risk'], expectTextSub: '+8k' },
    { otDay: 2, keys: ['ot_mod_budget', 'ot_mod_jitter', 'ot_mod_smart_cap', 'ot_mod_risk'], expectTextSub: '80k' },
    { otDay: 4, keys: ['ot_mod_budget', 'ot_mod_jitter', 'ot_mod_smart_cap', 'ot_mod_risk', 'ot_mod_free_cap_1', 'ot_mod_heal_half'], expectTextSub: '70k' },
    { otDay: 5, keys: ['ot_mod_budget', 'ot_mod_jitter', 'ot_mod_smart_cap', 'ot_mod_risk', 'ot_mod_free_cap_1', 'ot_mod_heal_half', 'ot_mod_max_events'], expectTextSub: '65k' },
  ];
  for (const { otDay, keys, expectTextSub } of expectedByOtDay) {
    const otState = JSON.parse(JSON.stringify(runApi.state()));
    otState.run.day = 5 + otDay;
    otState.run.overtimeDay = otDay;
    otState.run.isOvertime = true;
    otState.run.phase = 'map';

    const vmRu = getViewModel(otState, 'ru');
    const vmEn = getViewModel(otState, 'en');

    assert.deepEqual(vmRu.run.overtimeModifiers.map((m) => m.key), keys, `RU otDay=${otDay} modifier keys mismatch`);
    assert.deepEqual(vmEn.run.overtimeModifiers.map((m) => m.key), keys, `EN otDay=${otDay} modifier keys mismatch`);
    for (const mod of vmRu.run.overtimeModifiers) {
      assert.ok(mod.text.length > 0, `RU otDay=${otDay} mod text must be non-empty`);
    }
    for (const mod of vmEn.run.overtimeModifiers) {
      assert.ok(mod.text.length > 0, `EN otDay=${otDay} mod text must be non-empty`);
      assert.equal(cyrillicRe.test(mod.text), false, `EN otDay=${otDay} leaked Cyrillic: ${mod.text}`);
    }
    if (expectTextSub) {
      assert.ok(vmRu.run.overtimeModifiers.some((m) => m.text.includes(expectTextSub)), `RU otDay=${otDay} must mention ${expectTextSub}`);
      assert.ok(vmEn.run.overtimeModifiers.some((m) => m.text.includes(expectTextSub)), `EN otDay=${otDay} must mention ${expectTextSub}`);
    }
  }
});

test('Orca Review F7 & F8: Overtime budget modifier copy names persona-aware floor (EN/RU), and capriceGrantsRetroBonus is false when /retro chip pool is depleted', () => {
  // F7: Overtime budget modifier copy explicitly states the floor (5h in OT1-OT5, 4h in OT6+) in EN and RU
  for (const h of [1, 2, 3, 4]) {
    const enText = i18nT('en', 'ot_mod_budget', { h, minH: 5 });
    const ruText = i18nT('ru', 'ot_mod_budget', { h, minH: 5 });
    assert.ok(enText.includes('(min 5h)'), `EN ot_mod_budget must mention 5h floor: ${enText}`);
    assert.ok(ruText.includes('(минимум\u00A05\u00A0ч)'), `RU ot_mod_budget must mention 5h floor with NBSP: ${ruText}`);
    const enFloor4 = i18nT('en', 'ot_mod_budget', { h, minH: 4 });
    const ruFloor4 = i18nT('ru', 'ot_mod_budget', { h, minH: 4 });
    assert.ok(enFloor4.includes('(min 4h)'), `EN ot_mod_budget OT6+ must mention 4h floor: ${enFloor4}`);
    assert.ok(ruFloor4.includes('(минимум\u00A04\u00A0ч)'), `RU ot_mod_budget OT6+ must mention 4h floor with NBSP: ${ruFloor4}`);
  }

  // F8: capriceGrantsRetroBonus returns false when all 15 Retro Chips are collected in Overtime
  // or when <= personaChoices (2) eligible uncollected chips remain
  const { api } = loadKernel();
  startRun(api, 77, { personaId: 'default' });
  const f8Choices = api.state().run.currentChoices || [];
  const f8RetroIdx = Math.max(0, f8Choices.findIndex((c) => c && (c.type === 'product_feature' || c.type === 'wayfinder_epic' || c.rareRetro)));
  api.step(`choose_node_${f8RetroIdx}`);
  const baseSt = JSON.parse(JSON.stringify(api.state()));
  assert.ok(baseSt.mission && baseSt.mission.caprice, 'Free Run Day 1 stage must have a Lena Stretch Goal (caprice)');

  const allChipIds = RULES_MOD.RETRO_UPGRADES.map((u) => u.id);
  assert.ok(allChipIds.length >= 15, `Expected >= 15 RETRO_UPGRADES, got ${allChipIds.length}`);

  // Case 1: Fresh pool (many eligible chips > 2) -> grantsRetroBonus = true
  baseSt.shelf.retroChips = [];
  baseSt.shelf.collectedRetroChips = [];
  const vmFreshRu = getViewModel(baseSt, 'ru');
  const vmFreshEn = getViewModel(baseSt, 'en');
  assert.equal(vmFreshRu.mission.caprice.grantsRetroBonus, true, 'Fresh pool must grant /retro bonus');
  assert.equal(vmFreshEn.mission.caprice.grantsRetroBonus, true, 'Fresh pool EN must grant /retro bonus');

  // Case 2: Overtime Day 6 with all 15 guardrails collected -> grantsRetroBonus = false (score-only copy)
  const otFull = JSON.parse(JSON.stringify(baseSt));
  otFull.run.day = 6;
  otFull.run.overtimeDay = 1;
  otFull.run.isOvertime = true;
  otFull.shelf.retroChips = allChipIds.slice(0, 4);
  otFull.shelf.collectedRetroChips = allChipIds.slice();
  const vmOtFullRu = getViewModel(otFull, 'ru');
  const vmOtFullEn = getViewModel(otFull, 'en');
  assert.equal(vmOtFullRu.mission.caprice.grantsRetroBonus, false, 'Overtime with all 15 guardrails collected must NOT promise /retro bonus');
  assert.equal(vmOtFullEn.mission.caprice.grantsRetroBonus, false, 'Overtime EN with all 15 guardrails collected must NOT promise /retro bonus');
  assert.equal(vmOtFullEn.mission.caprice.desc.includes('3 guardrails') || vmOtFullEn.mission.caprice.desc.includes('/retro'), false, `EN score-only caprice must not promise 3 guardrails: ${vmOtFullEn.mission.caprice.desc}`);
  assert.equal(vmOtFullRu.mission.caprice.desc.includes('3 защиты') || vmOtFullRu.mission.caprice.desc.includes('3\u00A0защиты') || vmOtFullRu.mission.caprice.desc.includes('/retro'), false, `RU score-only caprice must not promise 3 guardrails: ${vmOtFullRu.mission.caprice.desc}`);

  // Case 3: Exactly 2 eligible chips remaining (<= personaChoices=2) -> grantsRetroBonus = false
  const depleted2 = JSON.parse(JSON.stringify(baseSt));
  depleted2.shelf.retroChips = allChipIds.slice(0, 4);
  depleted2.shelf.collectedRetroChips = allChipIds.slice(0, allChipIds.length - 2);
  assert.equal(getViewModel(depleted2, 'en').mission.caprice.grantsRetroBonus, false, 'Only 2 eligible chips left cannot expand choice to 3');

  // Case 4: 3 eligible chips remaining (> personaChoices=2) -> grantsRetroBonus = true
  const eligible3 = JSON.parse(JSON.stringify(baseSt));
  eligible3.shelf.retroChips = allChipIds.slice(0, 4);
  eligible3.shelf.collectedRetroChips = allChipIds.slice(0, allChipIds.length - 3);
  assert.equal(getViewModel(eligible3, 'en').mission.caprice.grantsRetroBonus, true, '3 eligible chips left can expand choice from 2 to 3');
});

test('Ticket 01 Slice 2: --comic-gold CSS token is defined in :root with high contrast against --ga-ink for all 4 usages', () => {
  const css = readFileSync(new URL('../../public/play/scene.css', import.meta.url), 'utf8');
  const rootMatch = css.match(/:root\s*\{([^}]*)\}/);
  assert.ok(rootMatch, 'scene.css must have a :root block');
  const goldMatch = rootMatch[1].match(/--comic-gold\s*:\s*#([0-9a-fA-F]{6})\s*;/);
  assert.ok(goldMatch, ':root must define --comic-gold as a 6-digit hex color');

  const hex = goldMatch[1];
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const lumGold = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const lumInk = 0.015; // dark --ga-ink (#181326 / #1a1626)
  const contrast = (lumGold + 0.05) / (lumInk + 0.05);
  assert.ok(contrast >= 7, `--comic-gold (#${hex}) contrast against --ga-ink must be >= 7:1, got ${contrast.toFixed(2)}`);

  const usages = css.match(/var\(--comic-gold\)/g) || [];
  assert.ok(usages.length >= 4, `Expected at least 4 var(--comic-gold) rules in scene.css, found ${usages.length}`);
});

test('Ticket 01 Slice 5: getReviewRisk returns 0 when build is blocked by unmet preconditions and > 0 once buildable', () => {
  // roguelite_v1 Stage 6 (multi-ticket, in-repo, non-tutorial, all skills unlocked)
  const S = makeRogueliteStageState(44, 5);
  // Ensure context is in Risk Zone (110k) without glossary so risk would be > 0 if buildable
  S.contextK = 110;
  S.shelf.glossary = false;
  S.mission.reviewBouncedOnce = false;

  // 1. Blocked by unmet firstBlocker (e.g. !grilled)
  S.mission.grilled = false;
  assert.equal(RULES_MOD.getReviewRisk(S, 'implement'), 0, 'getReviewRisk(implement) must be 0 when blocked by firstBlocker');
  assert.equal(RULES_MOD.getReviewRisk(S, 'implement-spec'), 0, 'getReviewRisk(implement-spec) must be 0 when blocked by firstBlocker');

  // Clear all general blockers
  S.mission.jargonFog = false; S.mission.jargonCleared = true;
  S.mission.backlogChaos = false; S.mission.triaged = true;
  S.mission.bugActive = false; S.mission.bugFixed = true;
  S.mission.externalUnknown = false; S.mission.researched = true;
  S.mission.stakeholderBlocked = false; S.mission.questionnaireDone = true;
  S.mission.epicScale = false; S.mission.wayfound = true;
  S.mission.uiFog = false; S.mission.prototypeReturned = true;
  S.mission.grilled = true;

  // 2. Blocked by jargonFog
  S.mission.jargonFog = true; S.mission.jargonCleared = false;
  S.mission.multiTicket = true; S.mission.specDone = true; S.mission.ticketsDone = true;
  assert.equal(RULES_MOD.getReviewRisk(S, 'implement'), 0, 'getReviewRisk must be 0 when jargonFog blocks build');
  S.mission.jargonFog = false; S.mission.jargonCleared = true;

  // 3. Blocked by humanWall
  S.mission.humanWall = true; S.mission.wizardDone = false;
  assert.equal(RULES_MOD.getReviewRisk(S, 'implement'), 0, 'getReviewRisk must be 0 when humanWall blocks build');
  S.mission.humanWall = false; S.mission.wizardDone = true;

  // 4. Blocked by multiTicket && !ticketsDone
  S.mission.ticketsDone = false;
  assert.equal(RULES_MOD.getReviewRisk(S, 'implement'), 0, 'getReviewRisk(implement) must be 0 when multiTicket && !ticketsDone');
  assert.equal(RULES_MOD.getReviewRisk(S, 'implement-spec'), 0, 'getReviewRisk(implement-spec) must be 0 when multiTicket && !ticketsDone');

  // 5. Blocked by multiTicket && implementDirtyInWindow for implement (but implement-spec is buildable!)
  S.mission.ticketsDone = true;
  S.mission.implementDirtyInWindow = true;
  assert.equal(RULES_MOD.getReviewRisk(S, 'implement'), 0, 'getReviewRisk(implement) must be 0 when implementDirtyInWindow');
  assert.ok(RULES_MOD.getReviewRisk(S, 'implement-spec') > 0, 'getReviewRisk(implement-spec) must be > 0 when buildable');

  // 6. Clean multiTicket buildable -> implement risk > 0
  S.mission.implementDirtyInWindow = false;
  assert.ok(RULES_MOD.getReviewRisk(S, 'implement') > 0, 'getReviewRisk(implement) must be > 0 when buildable');

  // 7. Single-ticket stage -> implement-spec is blocked (!multiTicket), implement is buildable
  S.mission.multiTicket = false;
  assert.equal(RULES_MOD.getReviewRisk(S, 'implement-spec'), 0, 'getReviewRisk(implement-spec) must be 0 on single-ticket stage');
  assert.ok(RULES_MOD.getReviewRisk(S, 'implement') > 0, 'getReviewRisk(implement) must be > 0 on single-ticket stage when buildable');
});

test('Ticket 03 Slice 1: 7 trophy rules, on_the_edge (X/3) stamp progress, and RU/EN copy alignment', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  // 1. run_winner: awarded when completedNodes.length >= 5 EVEN on Overtime loss, NOT when < 5
  const runOvertimeLoss5 = {
    status: 'lost',
    run: { active: true, completedNodes: ['d1', 'd2', 'd3', 'd4', 'd5'], day: 6 },
    trail: { onTheEdgeCount: 0 },
  };
  const runLoss4 = {
    status: 'lost',
    run: { active: true, completedNodes: ['d1', 'd2', 'd3', 'd4'], day: 5 },
    trail: { onTheEdgeCount: 0 },
  };
  assert.ok(RULES_MOD.evaluateOutcomeTrophies(runOvertimeLoss5).includes('run_winner'),
    'run_winner must be awarded when 5 days cleared even after Overtime loss');
  assert.equal(RULES_MOD.evaluateOutcomeTrophies(runLoss4).includes('run_winner'), false,
    'run_winner must NOT be awarded when fewer than 5 days cleared');

  // 2. daily_streak_3: requires status === 'won' (never awarded on Daily Grill loss)
  const dailyLossWith3Wins = {
    status: 'lost',
    daily: { active: true, dateStr: '2026-04-10' },
    trail: { onTheEdgeCount: 0 },
  };
  const dailyWinWith3Wins = {
    status: 'won',
    daily: { active: true, dateStr: '2026-04-10' },
    trail: { onTheEdgeCount: 0 },
  };
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies(dailyLossWith3Wins, { dailyWins: 3, dailyStreak: 3 }).includes('daily_streak_3'),
    false,
    'daily_streak_3 must NOT be awarded on Daily Grill loss',
  );
  assert.ok(
    RULES_MOD.evaluateOutcomeTrophies(dailyWinWith3Wins, { dailyWins: 3, dailyStreak: 1 }).includes('daily_streak_3'),
    'daily_streak_3 must be awarded on Daily Grill win with 3 wins',
  );

  // 3. Risk Zone clear stamp omits ×1.5 and (X/3) under ADR 0006 (on_the_edge replaced by clean_boundary)
  assert.equal(/×1\.5|\(1\/3\)|\{cur\}/.test(ru.stamp_on_the_edge), false, `RU stamp_on_the_edge: ${ru.stamp_on_the_edge}`);
  assert.equal(/×1\.5|\(1\/3\)|\{cur\}/.test(en.stamp_on_the_edge), false, `EN stamp_on_the_edge: ${en.stamp_on_the_edge}`);

  // 4. All trophy RU/EN copy & persona unlock hints aligned 1:1 with rules
  // zen_master: Trophy Board title, NOT Matt persona
  assert.equal(/Мэтт/i.test(ru.trophy_zen_master_reward), false, `RU zen_master reward must be a title, not Matt: ${ru.trophy_zen_master_reward}`);
  assert.equal(/Matt/i.test(en.trophy_zen_master_reward), false, `EN zen_master reward must be a title, not Matt: ${en.trophy_zen_master_reward}`);
  assert.ok(/Титул/.test(ru.trophy_zen_master_reward) && /Title/.test(en.trophy_zen_master_reward));
  assert.ok(/Недел/i.test(ru.persona_matt_unlockHint) && !/Дзен-мастер/i.test(ru.persona_matt_unlockHint), `RU matt hint: ${ru.persona_matt_unlockHint}`);
  assert.ok(/Ship Week/i.test(en.persona_matt_unlockHint) && !/Zen Master/i.test(en.persona_matt_unlockHint), `EN matt hint: ${en.persona_matt_unlockHint}`);

  // run_winner: Persona reward labeled "(for Free Run)" / "(для Свободного забега)" & Lena hint has no Daily Grill
  assert.ok(ru.trophy_run_winner_reward.includes('(для Свободного забега)'), `RU run_winner reward: ${ru.trophy_run_winner_reward}`);
  assert.ok(en.trophy_run_winner_reward.includes('(for Free Run)'), `EN run_winner reward: ${en.trophy_run_winner_reward}`);
  assert.equal(/Грил/i.test(ru.persona_lena_unlockHint), false, `RU lena hint must not mention Daily Grill: ${ru.persona_lena_unlockHint}`);
  assert.equal(/Daily/i.test(en.persona_lena_unlockHint), false, `EN lena hint must not mention Daily Grill: ${en.persona_lena_unlockHint}`);

  // overtime_8: Clear 8+ days (not "Reach Day 8+")
  assert.ok(/Пройти 8\+/.test(ru.trophy_overtime_8_desc), `RU overtime_8 desc: ${ru.trophy_overtime_8_desc}`);
  assert.ok(/Clear 8\+/i.test(en.trophy_overtime_8_desc), `EN overtime_8 desc: ${en.trophy_overtime_8_desc}`);

  // daily_streak_3: 3 different dates
  assert.ok(/3[\s\u00a0]разные даты/i.test(ru.trophy_daily_streak_3_desc), `RU daily_streak_3 desc: ${ru.trophy_daily_streak_3_desc}`);
  assert.ok(/3 different dates/i.test(en.trophy_daily_streak_3_desc), `EN daily_streak_3 desc: ${en.trophy_daily_streak_3_desc}`);

  // king_duct_tape (Free Run 5 days + >=2 Denis Shortcuts) & architect_pure (Ship Week)
  assert.ok(/Свободн/i.test(ru.trophy_king_duct_tape_desc) && /Free Run/i.test(en.trophy_king_duct_tape_desc));
  assert.ok(/Титул/.test(ru.trophy_king_duct_tape_reward) && /Title/.test(en.trophy_king_duct_tape_reward));
  assert.ok(/Недел/i.test(ru.trophy_architect_pure_desc) && /Ship Week/i.test(en.trophy_architect_pure_desc));

  // clean_boundary (replaces on_the_edge under ADR 0006)
  assert.equal(ru.trophy_on_the_edge_desc, undefined, 'Legacy trophy_on_the_edge_desc must be removed');
  assert.equal(en.trophy_on_the_edge_desc, undefined, 'Legacy trophy_on_the_edge_desc must be removed');
  assert.ok(/Умной зоне/i.test(ru.trophy_clean_boundary_desc), `RU clean_boundary desc: ${ru.trophy_clean_boundary_desc}`);
  assert.ok(/Smart Zone/i.test(en.trophy_clean_boundary_desc), `EN clean_boundary desc: ${en.trophy_clean_boundary_desc}`);
});

test('Ticket 03 Slice 2: recomputeDailyStats resets stale streak on missed calendar day and preserves active today/yesterday streak', () => {
  assert.equal(typeof RULES_MOD.recomputeDailyStats, 'function', 'rules.js must export recomputeDailyStats');

  const played = {
    '2026-04-01': { won: true, moveStrip: '✅', peakContextK: 70, tornadoCount: 0, repoHealth: 100 },
    '2026-04-02': { won: true, moveStrip: '✅', peakContextK: 75, tornadoCount: 0, repoHealth: 100 },
    '2026-04-03': { won: true, moveStrip: '✅', peakContextK: 80, tornadoCount: 0, repoHealth: 100 },
  };

  // Same day as last win -> streak = 3
  const sameDay = RULES_MOD.recomputeDailyStats(played, '2026-04-03');
  assert.equal(sameDay.wins, 3);
  assert.equal(sameDay.streak, 3);
  assert.equal(sameDay.bestStreak, 3);
  assert.equal(sameDay.lastWonDate, '2026-04-03');

  // Next day (yesterday won) -> streak still active = 3
  const nextDay = RULES_MOD.recomputeDailyStats(played, '2026-04-04');
  assert.equal(nextDay.streak, 3);
  assert.equal(nextDay.bestStreak, 3);

  // Skipped a full calendar day (today is 2026-04-05, last win 2026-04-03, diff = 2) -> streak resets to 0!
  const stale = RULES_MOD.recomputeDailyStats(played, '2026-04-05');
  assert.equal(stale.wins, 3);
  assert.equal(stale.streak, 0, 'stale streak must reset to 0 when >1 day elapsed since lastWonDate');
  assert.equal(stale.bestStreak, 3, 'bestStreak must remain 3');
  assert.equal(stale.lastWonDate, '2026-04-03');

  // Empty history
  const empty = RULES_MOD.recomputeDailyStats({}, '2026-04-05');
  assert.equal(empty.wins, 0);
  assert.equal(empty.streak, 0);
  assert.equal(empty.bestStreak, 0);
  assert.equal(empty.lastWonDate, null);
});

test('Ticket 02 Slice 1: getViewModel flags fixCausesDeadlineLoss only when review_fix zeroes hoursLeft on an intermediate ticket', () => {
  const S = makeRogueliteStageState(44, 5); // roguelite_v1 Stage 6 (multi-ticket, implement-spec unlocked)
  S.mission.multiTicket = true;
  S.mission.ticketsTotal = 2;
  S.mission.ticketsRemaining = 2;
  S.hoursLeft = 1;
  S.mission.pendingReviewChoice = {
    id: 'review_defect',
    vector: 'Spec',
    titleKey: 'review_defect_spec_title',
    speaker: 'matt',
    emotion: 'skeptic',
    textKey: 'review_defect_spec_fragile_text',
    barkKey: 'review_defect_spec_fragile_bark',
    fixHours: 1,
    pushDamage: 16,
    sourceAction: 'implement',
    sourceMeta: { multiTicketTicketOnly: true },
  };

  // 1. Intermediate ticket (ticketsRemaining = 2) with hoursLeft === fixHours -> fatal
  const vmFatalRu = getViewModel(S, 'ru');
  const vmFatalEn = getViewModel(S, 'en');
  assert.equal(vmFatalRu.mission.pendingReviewChoice.fixCausesDeadlineLoss, true,
    'RU viewModel must flag fixCausesDeadlineLoss on intermediate ticket when hoursLeft === fixHours');
  assert.equal(vmFatalEn.mission.pendingReviewChoice.fixCausesDeadlineLoss, true,
    'EN viewModel must flag fixCausesDeadlineLoss on intermediate ticket when hoursLeft === fixHours');

  // 2. Intermediate ticket with 2h left (2 - 1 = 1h): when /implement-spec is available (ticketsDone=true),
  // review_fix is NOT fatal (flags fixLeavesFanoutOnly=true); when /implement-spec is blocked (single_implement or !ticketsDone), it IS fatal.
  S.hoursLeft = 2;
  assert.equal(getViewModel(S, 'ru').mission.pendingReviewChoice.fixCausesDeadlineLoss, false,
    'fixCausesDeadlineLoss must be false when 1h remains and /implement-spec fan-out can finish without /clear');
  assert.equal(getViewModel(S, 'ru').mission.pendingReviewChoice.fixLeavesFanoutOnly, true,
    'fixLeavesFanoutOnly must be true when 1h remains and only /implement-spec can finish without /clear');
  S.daily = { active: true, modifier: { id: 'single_implement' } };
  assert.equal(getViewModel(S, 'ru').mission.pendingReviewChoice.fixCausesDeadlineLoss, true,
    'fixCausesDeadlineLoss must be true when hoursLeft - fixHours < hourCost(clear) + hourCost(implement) and /implement-spec is unavailable');
  S.daily = { active: false, modifier: null };
  S.hoursLeft = 3;
  assert.equal(getViewModel(S, 'ru').mission.pendingReviewChoice.fixCausesDeadlineLoss, false,
    'fixCausesDeadlineLoss must be false when hoursLeft - fixHours >= hourCost(clear) + hourCost(implement)');

  // 3. Final ticket (ticketsRemaining = 1) with hoursLeft === fixHours -> safe (finishes stage)
  S.hoursLeft = 1;
  S.mission.ticketsRemaining = 1;
  S.mission.pendingReviewChoice.sourceMeta = { multiTicketTicketOnly: false };
  assert.equal(getViewModel(S, 'ru').mission.pendingReviewChoice.fixCausesDeadlineLoss, false,
    'fixCausesDeadlineLoss must be false on final ticket');

  // 4. Parallel /implement-spec on multi-ticket with hoursLeft === fixHours -> safe (completes all tickets)
  S.mission.ticketsRemaining = 2;
  S.mission.pendingReviewChoice.sourceAction = 'implement-spec';
  S.mission.pendingReviewChoice.sourceMeta = { multiTicketTicketOnly: false };
  assert.equal(getViewModel(S, 'ru').mission.pendingReviewChoice.fixCausesDeadlineLoss, false,
    'fixCausesDeadlineLoss must be false for /implement-spec');

  // 5. RU/EN warning copy exists and mentions deadline
  assert.match(i18nT('ru', 'reviewChoiceFixFatal'), /дедлайн/i);
  assert.match(i18nT('en', 'reviewChoiceFixFatal'), /deadline/i);
});

test('Ticket 04 Slice 1: headless wait remains legal and consumes 1h without incrementing goodMoves; guideKeys omits hour from Space', () => {
  const { api } = loadKernel();
  api.reset(11);
  const before = api.state();
  const prevHours = before.hoursLeft;
  const prevGood = before.goodMoves;
  assert.equal(api.legalActions().some((a) => a.id === 'wait'), true, 'headless/RL wait must remain in legalActions');
  assert.equal(api.step('wait'), true, 'headless/RL wait must still succeed');
  const after = api.state();
  assert.equal(after.hoursLeft, prevHours - 1, 'wait must still spend 1 hour');
  assert.equal(after.goodMoves, prevGood, 'wait must NOT increment goodMoves');

  const ruKeys = i18nT('ru', 'guideKeys');
  const enKeys = i18nT('en', 'guideKeys');
  const html = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');
  const guideKeysHtmlMatch = html.match(/data-i18n-html="guideKeys"[^>]*>([\s\S]*?)<\/div>/);
  assert.ok(guideKeysHtmlMatch, 'index.html must contain guideKeys');
  assert.equal(/час/i.test(ruKeys), false, `RU guideKeys must not mention час for Space: ${ruKeys}`);
  assert.equal(/hour/i.test(enKeys), false, `EN guideKeys must not mention hour for Space: ${enKeys}`);
  assert.equal(/hour/i.test(guideKeysHtmlMatch[1]), false, `HTML guideKeys must not mention hour for Space: ${guideKeysHtmlMatch[1]}`);
  assert.match(ruKeys, /Space.*комикс/i);
  assert.match(enKeys, /Space.*comic/i);
});

test('Ticket 04 Slice 2: tourSteps[1] explains all 3 zones + Tornado Repo Health damage, tourSteps[3] omits /compact, and stageStartNoBadges does not duplicate noBadgesHint', () => {
  const ru = getLocalePack('ru');
  const en = getLocalePack('en');

  // Step 2: Smart Zone (0-100k), Risk Zone (100-145k) + review risk, >145k Tactical Tornado + Repo Health damage
  const ruStep2 = `${ru.tourSteps[1].title} ${ru.tourSteps[1].text}`;
  const enStep2 = `${en.tourSteps[1].title} ${en.tourSteps[1].text}`;
  assert.match(ruStep2, /0–100k/);
  assert.match(ruStep2, /100–145k/);
  assert.match(ruStep2, /Зона риска/i);
  assert.match(ruStep2, /ревью/i);
  assert.match(ruStep2, /145k/);
  assert.match(ruStep2, /Здоровь/i);

  assert.match(enStep2, /0–100k/);
  assert.match(enStep2, /100–145k/);
  assert.match(enStep2, /Risk Zone/i);
  assert.match(enStep2, /review/i);
  assert.match(enStep2, /145k/);
  assert.match(enStep2, /Repo Health/i);

  // Step 4: no premature /compact on Stage 1, keeps /clear
  assert.equal(ru.tourSteps[3].text.includes('/compact'), false, `RU tourSteps[3] must not mention premature /compact: ${ru.tourSteps[3].text}`);
  assert.equal(en.tourSteps[3].text.includes('/compact'), false, `EN tourSteps[3] must not mention premature /compact: ${en.tourSteps[3].text}`);
  assert.match(ru.tourSteps[3].text, /\/clear/);
  assert.match(en.tourSteps[3].text, /\/clear/);

  // stageStartNoBadges removed under ADR 0006 so Act 2 never duplicates noBadgesHint
  assert.equal(ru.stageStartNoBadges, undefined, 'RU stageStartNoBadges must be removed under ADR 0006');
  assert.equal(en.stageStartNoBadges, undefined, 'EN stageStartNoBadges must be removed under ADR 0006');
});

test('Review F8: proactive Subagent works on Stage 4 seed 1 after denis_hack + clear while getReviewRisk stays 0 when blocked', () => {
  const { api } = loadKernel();
  jumpRogueliteStage(api, 1, 3); // roguelite_v1 Stage 4
  assert.equal(api.step('denis_hack'), true);
  assert.equal(api.step('clear'), true);
  const beforeSub = api.state();
  // Preconditions for implement are still unmet, so displayed badge getReviewRisk must remain 0
  assert.equal(RULES_MOD.getReviewRisk(beforeSub, 'implement'), 0, 'getReviewRisk must remain 0 while blocked by unmet preconditions');
  assert.equal(RULES_MOD.getReviewRisk(beforeSub, 'implement-spec'), 0, 'getReviewRisk(implement-spec) must remain 0 while blocked');
  const healthBefore = beforeSub.repoHealth;
  assert.equal(api.step('subagent'), true);
  const afterSub = api.state();
  assert.equal(afterSub.mission.subagentReviewed, true, 'subagent must succeed proactively on Stage 4 after denis_hack + clear');
  assert.notEqual(afterSub.lastOutcome && afterSub.lastOutcome.notice, 'subagentUnneeded', 'subagent must not return subagentUnneeded');
  assert.equal(afterSub.repoHealth, healthBefore, 'proactive subagent must not penalize repoHealth');
});

test('Integration Review F5: malformed v3 campaign checkpoints return null from migrateSavedCampaign without throwing', () => {
  assert.equal(
    GAME_RULES.migrateSavedCampaign({ version: 3, state: { mission: { num: 7 }, future: [] } }),
    null,
    'Incomplete v3 state missing stack/shelf/synergyState must return null instead of throwing',
  );
  assert.equal(
    GAME_RULES.migrateSavedCampaign({ version: 3, state: { mission: { num: 1 }, stack: [], shelf: null } }),
    null,
    'Malformed v3 state with null shelf must return null',
  );
  assert.equal(
    GAME_RULES.migrateSavedCampaign({ version: 3, state: { mission: {} } }),
    null,
    'Malformed v3 state with non-numeric mission.num must return null',
  );
});

test('UI Clarity T01 (Slice 1): Stage 1 Tutorial Shield rolls back S.badMoves for 3 distinct mistakes, keeps S-rank eligibility, and increments S.badMoves on repeat', () => {
  const { api } = loadKernel();
  startCampaign(api, 11);

  assert.equal(api.state().badMoves, 0);

  // Mistake 1: /to-spec before /setup (needSetup) -> shielded rollback
  api.step('to-spec');
  assert.equal(api.state().rolledBack, true);
  assert.equal(api.state().badMoves, 0, '1st shielded mistake (needSetup) must not increment S.badMoves');

  // Mistake 2: /clear on low Stack (clearUnneeded) -> shielded rollback
  api.step('clear');
  assert.equal(api.state().rolledBack, true);
  assert.equal(api.state().badMoves, 0, '2nd distinct shielded mistake (clearUnneeded) must not increment S.badMoves');

  // Advance with /setup -> /grill-with-docs, then trigger Mistake 3: /clear before /to-spec (clearTooEarly)
  api.step('setup');
  api.step('grill');
  api.step('clear');
  assert.equal(api.state().rolledBack, true);
  assert.equal(api.state().lastNotice, 'clearTooEarly');
  assert.equal(api.state().badMoves, 0, '3rd distinct shielded mistake (clearTooEarly) must leave S.badMoves === 0');

  // Verify S-rank eligibility math is preserved after 3 distinct shielded mistakes (while ship_week_v2 view hides rank)
  const stForRank = api.state();
  stForRank.score = 1800; // N=10 S threshold = 1960 (1800 + 200 = 2000)
  stForRank.repoHealth = 100;
  stForRank.trail.tornadoHits = 0;
  assert.equal(getViewModel(stForRank, 'ru').rank, null, 'ship_week_v2 campaign must hide rank');
  assert.equal(RULES_MOD.computeRank(stForRank).rank, 'S', '3 distinct shielded mistakes must not block S rank math');

  // Repeat of mistake type 3 (clearTooEarly) -> NOT shielded, must penalize and increment S.badMoves
  api.step('clear');
  assert.equal(api.state().rolledBack, false);
  assert.equal(api.state().repeatMiss, true);
  assert.equal(api.state().badMoves, 1, 'Repeated mistake of an already-shielded type must increment S.badMoves');
});

test('UI Clarity T01 (Slice 2): Subagent view-model netAfterK/willTornado matches engine Tornado check at >145k', () => {
  const { api } = loadKernel();
  jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4 (Subagent unlocked)

  // Case A: 143k clean/small noise (<18k) -> Subagent (+4k) yields 147k > 145k -> willTornado = true & actually triggers Tornado
  const stHot = api.state();
  stHot.stack = [
    { id: 'c1', kind: 'task', msgKey: 'stack_spec_done', tokensK: 133, noise: false, jargon: false },
    { id: 'n-small', kind: 'noise', msgKey: 'stack_noise_logs', tokensK: 10, noise: true, jargon: false },
  ];
  stHot.contextK = 143;
  stHot.shelf.retroChips = [];
  api.restore(stHot);

  const subHot = getViewModel(api.state(), 'ru').actions.boundaries.find((b) => b.id === 'subagent');
  assert.ok(subHot, 'Subagent must be unlocked on Stage 4');
  assert.equal(subHot.netAfterK, 147, 'Subagent without >=18k noise at 143k must predict 147k');
  assert.equal(subHot.willTornado, true, 'Subagent predicting 147k (>145k) must set willTornado = true');
  api.step('subagent');
  assert.equal(api.state().lastNotice, 'tacticalTornado', 'Executing Subagent at 143k without >=18k noise must trigger Tactical Tornado');

  // Case B: 142k WITH a 30k noise block -> Subagent (-30k +4k = 116k <= 145k) -> willTornado = false
  jumpV2Stage(api, 11, 3);
  const stSafe = api.state();
  stSafe.stack = [
    { id: 'c1', kind: 'task', msgKey: 'stack_spec_done', tokensK: 112, noise: false, jargon: false },
    { id: 'n-big', kind: 'noise', msgKey: 'stack_noise_logs', tokensK: 30, noise: true, jargon: false },
  ];
  stSafe.contextK = 142;
  stSafe.shelf.retroChips = [];
  api.restore(stSafe);

  const subSafe = getViewModel(api.state(), 'en').actions.boundaries.find((b) => b.id === 'subagent');
  assert.equal(subSafe.netAfterK, 116, 'Subagent with 30k noise at 142k must predict 116k');
  assert.equal(subSafe.willTornado, false, 'Subagent offloading 30k noise must set willTornado = false');
  api.step('subagent');
  assert.notEqual(api.state().lastNotice, 'tacticalTornado', 'Executing Subagent with 30k noise must not trigger Tornado');
});

test('UI Clarity T01 (Slice 3): Final-stage view.denisHack flags isFinalStage + 25% immediate review risk and provides RU/EN pre-click warning copy', () => {
  const { api } = loadKernel();

  // Final stage (roguelite_v1 Day 5) -> view.denisHack.isFinalStage === true, finalStageRiskPct === 25
  jumpRogueliteStage(api, 11, 9, { runDay: 5 }); // roguelite_v1 final stage
  const st10 = api.state();
  st10.mission.denisHackUsedThisStage = false;
  st10.mission.grilled = false;
  api.restore(st10);

  const vm10Ru = getViewModel(api.state(), 'ru');
  const vm10En = getViewModel(api.state(), 'en');
  assert.ok(vm10Ru.denisHack, 'Stage 10 must offer a Denis Hack card');
  assert.equal(vm10Ru.denisHack.isFinalStage, true, 'Stage 10 view.denisHack.isFinalStage must be true');
  assert.ok(['risk', 'noise', 'jargon'].includes(vm10Ru.denisHack.finalStageEffect), 'Stage 10 view.denisHack must specify finalStageEffect');
  assert.equal(vm10En.denisHack.isFinalStage, true, 'EN Stage 10 view.denisHack.isFinalStage must be true');

  // Non-final Stage 7 (roguelite_v1 Day 3) -> isFinalStage === false, finalStageRiskPct === 0
  jumpRogueliteStage(api, 11, 6, { runDay: 3 }); // roguelite_v1 Stage 7
  const st7 = api.state();
  st7.mission.denisHackUsedThisStage = false;
  st7.mission.grilled = false;
  api.restore(st7);
  const vm7 = getViewModel(api.state(), 'ru');
  assert.ok(vm7.denisHack, 'Stage 7 must offer a Denis Hack card');
  assert.equal(vm7.denisHack.isFinalStage, false, 'Stage 7 view.denisHack.isFinalStage must be false');
  assert.equal(vm7.denisHack.finalStageRiskPct, 0, 'Stage 7 view.denisHack.finalStageRiskPct must be 0');

  // RU & EN pre-click warning copy must explicitly warn about +25% /code-review risk
  assert.match(i18nT('ru', 'denisHackFinalStageWarn'), /\+25%/, 'RU denisHackFinalStageWarn must mention +25%');
  assert.match(i18nT('en', 'denisHackFinalStageWarn'), /\+25%/, 'EN denisHackFinalStageWarn must mention +25%');
  assert.match(i18nT('ru', 'denisHackFinalStageDesc'), /\+25%.*\/code-review|\/code-review.*\+25%/, 'RU denisHackFinalStageDesc must mention +25% and /code-review');
  assert.match(i18nT('en', 'denisHackFinalStageDesc'), /\+25%.*\/code-review|\/code-review.*\+25%/, 'EN denisHackFinalStageDesc must mention +25% and /code-review');

  // CSS visibility contract: .denis-hack-info-trigger must be visible on desktop (display: inline-flex) without overriding 44px mobile/touch target
  const css = readFileSync(new URL('../../public/play/scene.css', import.meta.url), 'utf8');
  const triggerRule = css.match(/\.denis-hack-info-trigger\s*\{([^}]*)\}/);
  assert.ok(triggerRule, 'scene.css must define .denis-hack-info-trigger rule');
  assert.match(triggerRule[1], /display\s*:\s*inline-flex\s*;/, '.denis-hack-info-trigger must set display: inline-flex for desktop visibility');
  assert.equal(/\b(?:width|height)\s*:/.test(triggerRule[1]), false, '.denis-hack-info-trigger must not override .boundary-info-trigger 44px mobile/touch dimensions');
});

test('UI Clarity T01 (Slice 4): Unaffordable phase boundary stays in view.actions.boundaries with affordable=false while legalActionIds excludes it (F3G contract)', () => {
  const { api } = loadKernel();
  jumpV2Stage(api, 11, 5); // Stage 6 (all 4 boundaries unlocked)
  const st = api.state();
  st.shelf.retroChips = ['iron_lint']; // /clear costs 2h
  st.hoursLeft = 1;
  api.restore(st);

  assert.equal(hourCost(api.state(), 'clear'), 2, 'iron_lint must make /clear cost 2h');
  assert.equal(api.legalActions().some((a) => a.id === 'clear'), false, 'legalActionIds must exclude unaffordable 2h /clear at 1h left (F3G)');

  const vmRu = getViewModel(api.state(), 'ru');
  const clearBoundary = vmRu.actions.boundaries.find((b) => b.id === 'clear');
  const subagentBoundary = vmRu.actions.boundaries.find((b) => b.id === 'subagent');
  assert.ok(clearBoundary, 'view.actions.boundaries must retain unlocked /clear even when unaffordable');
  assert.equal(clearBoundary.affordable, false, 'Unaffordable /clear must have affordable: false');
  assert.equal(clearBoundary.unaffordable, true, 'Unaffordable /clear must have unaffordable: true');
  assert.ok(subagentBoundary, 'Affordable Subagent must still be present in view.actions.boundaries');
  assert.equal(subagentBoundary.affordable, true, 'Affordable Subagent must have affordable: true');
  assert.equal(subagentBoundary.unaffordable, false, 'Affordable Subagent must have unaffordable: false');
});

test('UI Clarity T01 (Slice 5): computeEpilogueArchetype withholds architect_pure on firefighter/sprinter triggers and uses no-tornado summary when tornadoHits=0', () => {
  const { api } = loadKernel();

  const cases = [
    {
      label: 'reviewBounces >= 2 with 0 tornadoHits',
      state: { shelf: { glossary: true }, repoHealth: 90, trail: { tornadoHits: 0, reviewBounces: 2, riskBuilds: 0, unresolvedDebt: 0, denisHacksUsed: 0, parallelBuilds: 0, grillMeUsed: 0 } },
    },
    {
      label: 'repoHealth < 65 with 0 tornadoHits',
      state: { shelf: { glossary: true }, repoHealth: 60, trail: { tornadoHits: 0, reviewBounces: 0, riskBuilds: 0, unresolvedDebt: 0, denisHacksUsed: 0, parallelBuilds: 0, grillMeUsed: 0 } },
    },
  ];

  for (const c of cases) {
    const ep = computeEpilogueArchetype(c.state);
    assert.equal(ep.id, 'adrenaline_firefighter', `${c.label}: must be adrenaline_firefighter, got ${ep.id}`);
    assert.equal(
      ep.summaryKey,
      'epilogue_adrenaline_firefighter_summary_no_tornado',
      `${c.label}: adrenaline_firefighter with tornadoHits=0 must use no-tornado summary`,
    );

    startCampaign(api, 11);
    const st = api.state();
    st.stagesCleared = st.totalStages;
    st.epilogue = ep;
    const vm = getViewModel(st, 'en');
    const earned = RULES_MOD.evaluateOutcomeTrophies(vm);
    assert.equal(earned.includes('architect_pure'), false, `${c.label}: must not earn architect_pure trophy`);
  }

  // Clean Architect still gets architect + architect_pure
  const cleanEp = computeEpilogueArchetype({
    shelf: { glossary: true },
    repoHealth: 85,
    trail: { tornadoHits: 0, riskBuilds: 0, unresolvedDebt: 0, denisHacksUsed: 0, parallelBuilds: 0, grillMeUsed: 0 },
  });
  assert.equal(cleanEp.id, 'architect', 'Clean pass with GLOSSARY.md, 0 debt, HP>=80, 0 riskBuilds must earn architect');
  startCampaign(api, 11);
  const stClean = api.state();
  stClean.shelf.glossary = true;
  stClean.stagesCleared = stClean.totalStages;
  stClean.epilogue = cleanEp;
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies(getViewModel(stClean, 'en')).includes('architect_pure'),
    true,
    'Clean architect pass must still earn architect_pure trophy',
  );
});

test('UI Clarity T01 (Slice 6): Campaign debrief runEntries preserve full-week mistakes and debriefTruncated copy exists in RU & EN', () => {
  const { api } = loadKernel();
  startCampaign(api, 11);

  const st = api.state();
  st.levelLog = [
    { action: 'implement', ok: true, rec: 'implement', rolledBack: false },
  ];
  st.runLog = [
    { action: 'clear', ok: false, rec: 'setup', notice: 'clearUnneeded', rolledBack: false },
    { action: 'to-spec', ok: false, rec: 'setup', notice: 'needSetup', rolledBack: false },
    { action: 'clear', ok: false, rec: 'to-spec', notice: 'clearTooEarly', rolledBack: false },
    { action: 'implement', ok: false, rec: 'wait-what', notice: 'needWaitWhat', rolledBack: false },
    { action: 'handoff', ok: false, rec: 'clear', notice: 'handoffUnneeded', rolledBack: false },
    { action: 'triage', ok: false, rec: 'implement', notice: 'triageOwnTickets', rolledBack: false },
    { action: 'implement', ok: true, rec: 'implement', rolledBack: false },
  ];
  api.restore(st);

  const vmRu = getViewModel(api.state(), 'ru');
  const vmEn = getViewModel(api.state(), 'en');
  assert.equal(vmRu.debrief.entries.length, 1, 'levelLog holds only current stage moves');
  assert.equal(vmRu.debrief.runEntries.length, 7, 'runEntries aggregates full campaign week moves');
  assert.equal(vmRu.debrief.runEntries.filter((e) => !e.ok).length, 6, 'runEntries retains all 6 mistakes across week');
  assert.equal(vmEn.debrief.runEntries.filter((e) => !e.ok).length, 6, 'EN runEntries retains all 6 mistakes');

  const truncRu = i18nT('ru', 'debriefTruncated', { shown: 4, total: 6 });
  const truncEn = i18nT('en', 'debriefTruncated', { shown: 4, total: 6 });
  assert.notEqual(truncRu, 'debriefTruncated', 'RU debriefTruncated key must exist');
  assert.notEqual(truncEn, 'debriefTruncated', 'EN debriefTruncated key must exist');
  assert.ok(truncRu.includes('4') && truncRu.includes('6'), `RU debriefTruncated must mention 4 and 6: ${truncRu}`);
  assert.ok(truncEn.includes('4') && truncEn.includes('6'), `EN debriefTruncated must mention 4 and 6: ${truncEn}`);
  assert.equal(/[А-Яа-яЁё]/.test(truncEn), false, `EN debriefTruncated must have 0 Cyrillic: ${truncEn}`);
});

test('UI Clarity T02 (Slice 1): Clean riskyBuild and windowCompacted release do not deduct hidden -3% or -2% Repo Health', () => {
  // Case A: Clean Risk Zone build (afterK in 101..145, review passes cleanly) -> 0 hidden HP loss, riskBuilds still recorded
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 2); // roguelite_v1 non-tutorial stage
    const st = api.state();
    st.mission.multiTicket = false;
    st.mission.bugOnly = false;
    st.mission.mudDebt = false;
    st.mission.needsGrill = false;
    st.mission.grilled = true;
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.humanWall = false;
    st.mission.bugActive = false;
    st.mission.backlogChaos = false;
    st.mission.externalUnknown = false;
    st.mission.stakeholderBlocked = false;
    st.mission.epicScale = false;
    st.mission.uiFog = false;
    st.mission.handoffExternal = false;
    st.mission.reviewBouncedOnce = true; // guarantee clean review pass
    st.mission.windowCompacted = false;
    st.shelf.glossary = true;
    st.shelf.retroChips = [];
    st.stack = [{ id: 'blk-risk', kind: 'task', label: 'Risk stack', tokensK: 95, noise: false, jargon: false }];
    st.contextK = 95; // + implement cost (~20k) -> ~115k (Risk Zone, <= 145k)
    st.repoHealth = 90;
    st.hoursLeft = 6;
    api.restore(st);

    const prevRiskBuilds = api.state().trail.riskBuilds || 0;
    api.step('implement');
    const after = api.state();
    assert.equal(after.mission.retroWindow || after.mission.prMerged, true, 'Risk Zone build should complete release');
    assert.equal(after.trail.riskBuilds, prevRiskBuilds + 1, 'riskBuilds trail counter must still increment');
    assert.equal(after.repoHealth, 85, 'Risk Zone build must explicitly cost -5% Repo Health (90 -> 85, 0 passive heal)');
  }

  // Case B: Clean Smart Zone build with windowCompacted = true -> 0 hidden HP loss
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 2);
    const st = api.state();
    st.mission.multiTicket = false;
    st.mission.bugOnly = false;
    st.mission.mudDebt = false;
    st.mission.needsGrill = false;
    st.mission.grilled = true;
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.humanWall = false;
    st.mission.bugActive = false;
    st.mission.backlogChaos = false;
    st.mission.externalUnknown = false;
    st.mission.stakeholderBlocked = false;
    st.mission.epicScale = false;
    st.mission.uiFog = false;
    st.mission.handoffExternal = false;
    st.mission.reviewBouncedOnce = true;
    st.mission.windowCompacted = true;
    st.shelf.glossary = true;
    st.shelf.retroChips = [];
    st.stack = [{ id: 'blk-cmp', kind: 'compact', label: 'Compacted', tokensK: 40, noise: true, compacted: true }];
    st.contextK = 40;
    st.repoHealth = 90;
    st.hoursLeft = 6;
    api.restore(st);

    api.step('implement');
    const after = api.state();
    assert.equal(after.mission.retroWindow || after.mission.prMerged, true, 'Compacted build should complete release');
    assert.equal(after.repoHealth, 86, 'Build with windowCompacted must explicitly cost -4% Repo Health (90 -> 86, 0 passive heal)');
  }

  // Case C: Combined Risk Zone + windowCompacted clean build -> 0 hidden HP loss
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 2);
    const st = api.state();
    st.mission.multiTicket = false;
    st.mission.bugOnly = false;
    st.mission.mudDebt = false;
    st.mission.needsGrill = false;
    st.mission.grilled = true;
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.humanWall = false;
    st.mission.bugActive = false;
    st.mission.backlogChaos = false;
    st.mission.externalUnknown = false;
    st.mission.stakeholderBlocked = false;
    st.mission.epicScale = false;
    st.mission.uiFog = false;
    st.mission.handoffExternal = false;
    st.mission.reviewBouncedOnce = true;
    st.mission.windowCompacted = true;
    st.shelf.glossary = true;
    st.shelf.retroChips = [];
    st.stack = [{ id: 'blk-both', kind: 'compact', label: 'Compacted risk', tokensK: 95, noise: true, compacted: true }];
    st.contextK = 95;
    st.repoHealth = 90;
    st.hoursLeft = 6;
    api.restore(st);

    api.step('implement');
    const after = api.state();
    assert.equal(after.mission.retroWindow || after.mission.prMerged, true, 'Combined Risk+Compacted build should complete release');
    assert.equal(after.repoHealth, 81, 'Risk+Compacted build must explicitly cost -5% - 4% = -9% Repo Health (90 -> 81, 0 passive heal)');
  }
});

test('UI Clarity T02 (Slice 2): getViewModel exposes rank breakdown/sChecks, prepProgress items, debtInfo, queuedSkills, and dynamic compactMinK in /compact copy', () => {
  // 1. Rank breakdown, live S-rank checklist, and cappedByHint (roguelite_v1)
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 3, { runDay: 2 }); // roguelite_v1 Stage 4
    const st = api.state();
    st.score = 1800; // N=10 -> S threshold 1960 (1800 + 180 = 1980)
    st.repoHealth = 90;
    st.hoursLeft = 5;
    st.badMoves = 1;
    st.trail.tornadoHits = 0;
    st.directHintsUsed = 0;
    st.mission.directHintsUsed = 0;
    api.restore(st);

    const vmS = getViewModel(api.state(), 'en');
    assert.equal(vmS.rank.rank, 'S');
    assert.equal(vmS.rank.score, 1800 + Math.round(90 * 2));
    assert.deepEqual(vmS.rank.breakdown, {
      baseScore: 1800,
      repoHealth: 90,
      healthBonus: 180,
      hoursLeft: 5,
      hoursBonus: 0,
      tornadoes: 0,
      badMoves: 1,
      denisHacks: 0,
      stageDirectHints: 0,
      sThreshold: 1060,
      aThreshold: 780,
      badLimit: 1,
      N: 5,
    });
    assert.deepEqual(vmS.rank.sChecks, {
      noTornado: true,
      healthOk: true,
      badMovesOk: true,
      scoreOk: true,
      noStageDirectHint: true,
      noDenisHacks: true,
    });

    const stCap = api.state();
    stCap.directHintsUsed = 1;
    stCap.mission.directHintsUsed = 1;
    api.restore(stCap);
    const vmCap = getViewModel(api.state(), 'ru');
    assert.equal(vmCap.rank.rank, 'A');
    assert.equal(vmCap.rank.cappedByHint, true);
    assert.equal(vmCap.rank.sChecks.noStageDirectHint, false);
  }

  // 2. prepProgress.items localized checklist + debtInfo details (roguelite_v1)
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 5); // roguelite_v1 mudDebt stage
    const st = api.state();
    st.mission.mudDebt = true;
    st.mission.archRefactored = false;
    st.mission.needsGrill = true;
    st.mission.grilled = false;
    st.mission.jargonFog = true;
    st.mission.jargonCleared = false;
    st.shelf.docsAgents = true;
    st.shelf.retroChips = [];
    api.restore(st);

    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    assert.ok(Array.isArray(vmRu.mission.prepItems), 'prepItems must be an array');
    assert.equal(vmRu.mission.prepItems.length, vmRu.mission.prepProgress.total);
    assert.ok(vmRu.mission.prepItems.some((it) => it.id === 'grill' && it.done === false && it.label.length > 0));
    assert.equal(/[А-Яа-яЁё]/.test(vmEn.mission.prepItems.map((i) => i.label).join(' ')), false);

    assert.equal(vmRu.mission.debtInfo.activeMud, true);
    assert.equal(vmRu.mission.debtInfo.taxK, 6);
    assert.equal(vmRu.mission.debtInfo.implementRiskPct, 18);
    assert.equal(vmRu.mission.debtInfo.specRiskPct, 22);
    assert.equal(vmRu.mission.debtInfo.skipHpPenalty, 23);

    // With deep_modules guardrail -> halved
    st.shelf.retroChips = ['deep_modules'];
    api.restore(st);
    const vmDeep = getViewModel(api.state(), 'en');
    assert.equal(vmDeep.mission.debtInfo.deepModulesHalved, true);
    assert.equal(vmDeep.mission.debtInfo.taxK, 3);
    assert.equal(vmDeep.mission.debtInfo.implementRiskPct, 9);
    assert.equal(vmDeep.mission.debtInfo.specRiskPct, 11);
    assert.equal(vmDeep.mission.debtInfo.skipHpPenalty, 11);
  }

  // 3. actions.queuedSkills matches actions.queuedCount with localized cmd/label
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 9, { runDay: 5 }); // roguelite_v1 final stage (all skills known -> excess active needs queue cleanly)
    const st = api.state();
    st.handSlots = ['grill', 'to-spec', 'to-tickets', 'implement', 'implement-spec'];
    st.mission.jargonFog = true;
    st.mission.jargonCleared = false;
    st.mission.humanWall = true;
    st.mission.wizardDone = false;
    st.mission.externalUnknown = true;
    st.mission.researched = false;
    api.restore(st);

    const vmEn = getViewModel(api.state(), 'en');
    const visibleIds = new Set(vmEn.actions.skillSlots.filter((s) => !s.empty).map((s) => s.id));
    assert.ok(vmEn.actions.queuedCount >= 2, `Expected >= 2 hidden queued skills, got ${vmEn.actions.queuedCount}`);
    assert.equal(vmEn.actions.queuedSkills.length, vmEn.actions.queuedCount);
    for (const q of vmEn.actions.queuedSkills) {
      assert.equal(visibleIds.has(q.id), false, `Queued skill ${q.id} must not already be in visible hand slots`);
      assert.ok(q.cmd.startsWith('/'), `Queued skill ${q.id} must expose slash cmd, got ${q.cmd}`);
      assert.ok(q.label.length > 0, `Queued skill ${q.id} must expose non-empty label`);
    }
    assert.equal(/[А-Яа-яЁё]/.test(vmEn.actions.queuedSkills.map((q) => q.label).join(' ')), false);
  }

  // 4. Dynamic getCompactMinK(S) interpolated into /compact boundary notWhen (85k -> 80k / 70k / 60k)
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 3); // roguelite_v1 Stage 4 (compact unlocked)
    const cases = [
      { label: 'default 100k', override: null, chips: [], expectedMinK: 75 },
      { label: 'async_senior 85k', override: null, chips: ['async_senior'], expectedMinK: 60 },
      { label: 'Overtime 75k', override: 75, chips: [], expectedMinK: 55 },
      { label: 'Overtime 65k', override: 65, chips: [], expectedMinK: 55 },
    ];
    for (const c of cases) {
      const st = api.state();
      st.mission.smartZoneOverride = c.override;
      st.shelf.retroChips = c.chips;
      api.restore(st);
      const vmRu = getViewModel(api.state(), 'ru');
      const vmEn = getViewModel(api.state(), 'en');
      assert.equal(vmRu.resources.compactMinK, c.expectedMinK, `${c.label}: expected compactMinK=${c.expectedMinK}`);
      const compactRu = vmRu.actions.boundaries.find((b) => b.id === 'compact');
      const compactEn = vmEn.actions.boundaries.find((b) => b.id === 'compact');
      assert.ok(compactRu, 'compact boundary should exist on Stage 4');
      assert.ok(compactRu.notWhen.includes(`${c.expectedMinK}k`), `RU /compact notWhen must show ${c.expectedMinK}k (${c.label}), got: ${compactRu.notWhen}`);
      assert.ok(compactEn.notWhen.includes(`${c.expectedMinK}k`), `EN /compact notWhen must show ${c.expectedMinK}k (${c.label}), got: ${compactEn.notWhen}`);
      assert.equal(compactRu.notWhen.includes('{minK}'), false, 'RU /compact notWhen must not leak raw {minK}');
      assert.equal(compactEn.notWhen.includes('{minK}'), false, 'EN /compact notWhen must not leak raw {minK}');
    }
  }
});

test('UI Clarity T02 (Slice 3): Honest core-loop, boundary, Ask Matt, #menu, and Repo Files preview copy in RU & EN (4-step tour intact)', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');

  // 1. Rules & JIT: no claim that Noise blocks directly raise /code-review risk; mention narrowing Smart Zone (85k/75k/65k) & real factors
  assert.equal(/шум.*повышает.*(?:риск|шанс)/i.test(ru.jit_first_risk_zone), false, `RU jit_first_risk_zone must not blame Noise directly: ${ru.jit_first_risk_zone}`);
  assert.equal(/noise.*raises.*review/i.test(en.jit_first_risk_zone), false, `EN jit_first_risk_zone must not blame Noise directly: ${en.jit_first_risk_zone}`);
  assert.equal(/шум.*повышает.*(?:риск|шанс)/i.test(ru.guideRulesS3Li2), false, `RU guideRulesS3Li2 must not blame Noise directly: ${ru.guideRulesS3Li2}`);
  assert.equal(/noise.*raises.*review/i.test(en.guideRulesS3Li2), false, `EN guideRulesS3Li2 must not blame Noise directly: ${en.guideRulesS3Li2}`);
  assert.equal(/шум.*повышает.*(?:риск|шанс)/i.test(ru['learn_code-review_not']), false, `RU learn_code-review_not must not blame Noise directly: ${ru['learn_code-review_not']}`);
  assert.equal(/noise.*raises.*review/i.test(en['learn_code-review_not']), false, `EN learn_code-review_not must not blame Noise directly: ${en['learn_code-review_not']}`);

  assert.match(ru.guideRulesS2Li1, /80k.*50k.*45k/, 'RU Smart Zone rule must mention real narrowing 80k / 50k / 45k');
  assert.match(en.guideRulesS2Li1, /80k.*50k.*45k/, 'EN Smart Zone rule must mention real narrowing 80k / 50k / 45k');
  assert.match(ru.guideRulesS2Li2, /GLOSSARY\.md/i, 'RU Risk Zone rule must list real review risk factors including GLOSSARY.md');
  assert.match(en.guideRulesS2Li2, /GLOSSARY\.md/i, 'EN Risk Zone rule must list real review risk factors including GLOSSARY.md');
  assert.match(ru.guideRulesS3Li2, /18k.*Subagent|Subagent.*18k/i, 'RU Noise glossary entry must note >= 18k Subagent offload');
  assert.match(en.guideRulesS3Li2, /18k.*Subagent|Subagent.*18k/i, 'EN Noise glossary entry must note >= 18k Subagent offload');

  // 2. Boundary cards: Subagent (1 noise block >= 18k & -65% review risk), /compact (+22%, 2h, specCompacted), /clear (thresholds & pre-/to-spec rollback), /handoff (3 valid cases + jargon block)
  assert.match(ru.learn_subagent_when, /1\u00A0блок|один блок/i, `RU learn_subagent_when must mention 1 block: ${ru.learn_subagent_when}`);
  assert.match(ru.learn_subagent_when, /18k/, `RU learn_subagent_when must mention 18k: ${ru.learn_subagent_when}`);
  assert.match(ru.learn_subagent_when, /45%/, `RU learn_subagent_when must mention -45% review risk: ${ru.learn_subagent_when}`);
  assert.match(en.learn_subagent_when, /1\b.*18k|one.*18k/i, `EN learn_subagent_when must mention 1 block >= 18k: ${en.learn_subagent_when}`);
  assert.match(en.learn_subagent_when, /45%/, `EN learn_subagent_when must mention -45% review risk: ${en.learn_subagent_when}`);

  assert.match(ru.learn_compact_when, /16%/, 'RU learn_compact_when must mention +16% risk');
  assert.match(ru.learn_compact_when, /2\u00A0ч/, 'RU learn_compact_when must mention 2h fix with NBSP');
  assert.match(ru.learn_compact_when, /\/to-spec/, 'RU learn_compact_when must mention spec flag surviving /clear');
  assert.match(en.learn_compact_when, /16%/, 'EN learn_compact_when must mention +16% risk');
  assert.match(en.learn_compact_when, /2\s?h/i, 'EN learn_compact_when must mention 2h fix');
  assert.match(en.learn_compact_when, /\/to-spec/, 'EN learn_compact_when must mention spec flag surviving /clear');

  assert.match(ru.learn_clear_not, /50k/, 'RU learn_clear_not must state 50k threshold');
  assert.match(ru.learn_clear_not, /\/to-spec/, 'RU learn_clear_not must warn about pre-/to-spec rollback');
  assert.match(en.learn_clear_not, /50k/, 'EN learn_clear_not must state 50k threshold');
  assert.match(en.learn_clear_not, /\/to-spec/, 'EN learn_clear_not must warn about pre-/to-spec rollback');

  assert.match(ru.learn_handoff_when, /\/prototype/, 'RU learn_handoff_when must mention /prototype');
  assert.match(ru.learn_handoff_not, /жаргон/i, 'RU learn_handoff_not must warn about Jargon Fog block');
  assert.match(en.learn_handoff_when, /\/prototype/, 'EN learn_handoff_when must mention /prototype');
  assert.match(en.learn_handoff_not, /jargon/i, 'EN learn_handoff_not must warn about Jargon Fog block');

  // 3. Ask Matt 2-step pre-click explanation + run-wide rank cap A (persists across Retry)
  assert.match(ru.hintBtnTitle, /1-й.*2-й/i, `RU hintBtnTitle must explain 2 steps: ${ru.hintBtnTitle}`);
  assert.match(ru.hintBtnTitle, /ранг забега до A/i, `RU hintBtnTitle must specify run rank max A: ${ru.hintBtnTitle}`);
  assert.match(en.hintBtnTitle, /1st.*2nd/i, `EN hintBtnTitle must explain 2 steps: ${en.hintBtnTitle}`);
  assert.match(en.hintBtnTitle, /run rank at A/i, `EN hintBtnTitle must specify run rank max A: ${en.hintBtnTitle}`);
  assert.match(ru.askMattRevealBtn, /ранг забега до A/i, `RU askMattRevealBtn must specify run rank max A: ${ru.askMattRevealBtn}`);
  assert.match(en.askMattRevealBtn, /run rank at A/i, `EN askMattRevealBtn must specify run rank max A: ${en.askMattRevealBtn}`);
  assert.match(ru.mattHintL2Stamp, /РАНГ ЗАБЕГА ДО A/, `RU mattHintL2Stamp must specify run rank max A: ${ru.mattHintL2Stamp}`);
  assert.match(en.mattHintL2Stamp, /RUN RANK MAX A/, `EN mattHintL2Stamp must specify run rank max A: ${en.mattHintL2Stamp}`);

  // 4. #menu Clean Run (Dark Matt) honest description (Ticket 06: Dark Matt modifier only)
  assert.match(ru.hideBadgesHint, /Чистого прогона.*до старта|до старта.*Чистого прогона/i);
  assert.match(ru.hideBadgesHint, /Тёмным Мэттом/i);
  assert.match(ru.hideBadgesHint, /Фазу 2/i);
  assert.match(en.hideBadgesHint, /Dark Matt.*Phase 2/i);
  assert.match(en.hideBadgesHint, /before starting/i);

  // 5. Repo Files clickable preview hint in shelfSubtitle + static index.html sync
  assert.match(ru.shelfSubtitle, /превью/i);
  assert.match(en.shelfSubtitle, /preview/i);
  assert.ok(html.includes(en.shelfSubtitle), 'index.html static shelfSubtitle must match en.json');

  // 6. ADR 0005: Spotlight Tour remains strictly 4 steps
  assert.equal(ru.tourSteps.length, 4, 'ADR 0005: RU tourSteps must stay 4 steps');
  assert.equal(en.tourSteps.length, 4, 'ADR 0005: EN tourSteps must stay 4 steps');
});

test('UI Clarity T02 (Slice 4): Main table disclosure triggers use button.info-disclosure-btn, preserve classes on #shelf-debt-badge, and register live RU/EN refresh handlers', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');
  const mainSrc = readFileSync(new URL('main.js', gameDir), 'utf8');

  const staticDisclosureIds = [
    'mission-rank-pill',
    'shelf-prep-badge',
    'shelf-debt-badge',
    'mission-persona-pill',
    'mission-check-shift-pill',
    'clean-run-pill',
    'mission-scale-pill',
    'hand-queue-pill',
  ];
  for (const id of staticDisclosureIds) {
    const tagRe = new RegExp(`<button[^>]*\\bid="${id}"[^>]*>`, 'i');
    const match = html.match(tagRe);
    assert.ok(match, `index.html must render #${id} as <button> for accessible disclosure`);
    assert.ok(match[0].includes('info-disclosure-btn'), `#${id} must have class info-disclosure-btn`);
    assert.ok(match[0].includes('aria-expanded="false"'), `#${id} must declare aria-expanded="false"`);
  }

  // #shelf-debt-badge must NOT overwrite className (which would strip info-disclosure-btn)
  assert.equal(
    /ui\.shelfDebtBadge\.className\s*=/.test(mainSrc),
    false,
    'main.js must use classList.toggle on #shelf-debt-badge instead of overwriting className',
  );

  // Every new disclosure type must be handled in DISCLOSURE_RESOLVERS / resolveCustomDisclosureFromMeta for live RU<->EN refresh
  const resolveStart = mainSrc.indexOf('const DISCLOSURE_RESOLVERS = {');
  const resolveEnd = mainSrc.indexOf('function isTouchPrimary(');
  assert.ok(resolveStart > 0 && resolveEnd > resolveStart, 'DISCLOSURE_RESOLVERS lookup table must exist');
  const resolveBody = mainSrc.slice(resolveStart, resolveEnd);
  for (const type of ['rank', 'prep', 'debt', 'persona', 'check-shift', 'clean-run', 'scale', 'hand-queue', 'stat', 'stack-block', 'ask-matt']) {
    const keyRe = new RegExp(`(?:['"]${type}['"]|\\b${type})\\s*:`);
    assert.ok(
      keyRe.test(resolveBody),
      `DISCLOSURE_RESOLVERS must handle type '${type}' for live locale refresh`,
    );
  }

  // No Ticket 02 disclosure or prepItem keys may be identical across RU and EN (i18n untranslated diagnostic)
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const identicalNewKeys = Object.keys(ru)
    .filter((k) => /^(?:disc|prepItem_)/.test(k) && ru[k] === en[k]);
  assert.deepEqual(identicalNewKeys, [], `RU and EN must not share identical strings for new keys: ${identicalNewKeys.join(', ')}`);
});

test('UI Clarity T03 (Slice 1): /wayfinder localizes RU branch types & map labels, uses deterministic Fog of War copy, documents /wayfinder in Rules & Codex, and wires RU/EN + 1/2 hotkeys in choice modals', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');
  const mainSrc = readFileSync(new URL('main.js', gameDir), 'utf8');

  // 1. Branch type labels and deterministic Fog of War hint
  assert.equal(ru.wf_type_research, 'исследование');
  assert.equal(ru.wf_type_grilling, 'прожарка');
  assert.equal(ru.wf_type_prototype, 'макет');
  assert.equal(ru.wf_type_task, 'задача');
  assert.equal(en.wf_type_research, 'research');
  assert.equal(en.wf_type_grilling, 'grilling');
  assert.equal(en.wf_type_prototype, 'prototype');
  assert.equal(en.wf_type_task, 'task');

  assert.equal(ru.wf_badge_fog, 'Туман войны: {n}');
  assert.equal(ru.wf_badge_oos, 'Вне рамок: {n}');
  assert.equal(ru.wf_badge_oos_saved, 'Вне рамок: {n} (+{saved})');
  assert.equal(ru.wf_choice_fog_hint, 'Рассеивает Туман войны (+1\u00A0ч)');
  assert.equal(en.wf_choice_fog_hint, 'Lifts Fog of War (+1 h)');
  assert.equal(/Decisions so far/i.test(ru.notice_wayfinder_pick), false, `RU notice_wayfinder_pick must not leak EN: ${ru.notice_wayfinder_pick}`);

  // Live view-model exposes localized typeLabel on shelf tickets and direct branch cards (roguelite_v1)
  const { api } = loadKernel();
  jumpRogueliteStage(api, 11, 6); // Stage 7 roguelite_v1 (direct wayfinder branch cards)
  api.step('wayfinder');
  api.step('clear');
  const vmRu = getViewModel(api.state(), 'ru');
  const vmEn = getViewModel(api.state(), 'en');
  const ruBranchCards = vmRu.actions.skills.filter((a) => a.id.startsWith('wayfinder_pick_'));
  const enBranchCards = vmEn.actions.skills.filter((a) => a.id.startsWith('wayfinder_pick_'));
  assert.ok(ruBranchCards.length >= 2 && enBranchCards.length >= 2);
  const ruTypes = ruBranchCards.map((o) => o.branchTypeLabel);
  const enTypes = enBranchCards.map((o) => o.branchTypeLabel);
  assert.ok(ruTypes.every((lbl) => ['исследование', 'прожарка', 'макет', 'задача'].includes(lbl)), `RU option typeLabels must be localized: ${JSON.stringify(ruTypes)}`);
  assert.ok(enTypes.every((lbl) => ['research', 'grilling', 'prototype', 'task'].includes(lbl)), `EN option typeLabels must be canonical: ${JSON.stringify(enTypes)}`);
  const wfShelfRu = vmRu.shelf.find((i) => i.id === 'wayfinder-map');
  assert.ok(wfShelfRu.tickets.some((tk) => tk.typeLabel === 'исследование'), 'RU wayfinder shelf tickets must expose typeLabel');

  // 2. Rules & Codex explain /wayfinder, Fog of War, inplace vs /to-spec, and auto-closing grilling
  assert.match(ru.guideRulesS3Li11 || '', /\/wayfinder.*Туман войны|Туман войны.*\/wayfinder/i, 'RU Rules must explain /wayfinder and Fog of War');
  assert.match(ru.guideRulesS3Li11 || '', /\/implement.*\/to-spec|\/to-spec.*\/implement/i, 'RU Rules must contrast inplace (/implement) vs /to-spec exits');
  assert.match(en.guideRulesS3Li11 || '', /\/wayfinder.*Fog of War|Fog of War.*\/wayfinder/i, 'EN Rules must explain /wayfinder and Fog of War');
  assert.match(en.guideRulesS3Li11 || '', /\/implement.*\/to-spec|\/to-spec.*\/implement/i, 'EN Rules must contrast inplace (/implement) vs /to-spec exits');
  assert.match(ru.codex_cards.wayfinder.shelfEffect, /Туман войны/i, 'RU wayfinder Codex card must explain Fog of War');
  assert.match(ru.codex_cards.wayfinder.shelfEffect, /\/to-spec/i, 'RU wayfinder Codex card must explain inplace vs /to-spec');
  assert.match(en.codex_cards.wayfinder.shelfEffect, /Fog of War/i, 'EN wayfinder Codex card must explain Fog of War');
  assert.match(en.codex_cards.wayfinder.shelfEffect, /\/to-spec/i, 'EN wayfinder Codex card must explain inplace vs /to-spec');

  // 3. Choice modals wire RU/EN toggle buttons and hotkey badges 1/2
  assert.ok(html.includes('id="glossary-locale-btn"'), 'index.html must include #glossary-locale-btn');
  assert.ok(html.includes('id="wayfinder-locale-btn"'), 'index.html must include #wayfinder-locale-btn');
  assert.ok(mainSrc.includes('ui.glossaryLocaleBtn') && mainSrc.includes('ui.wayfinderLocaleBtn'), 'main.js getLocaleSwitchButtons must register glossary/wayfinder locale toggles');
  for (const fnName of ['renderReviewChoiceModal', 'renderGlossaryChoiceModal', 'renderWayfinderChoiceModal']) {
    const start = mainSrc.indexOf(`function ${fnName}(`);
    const nextFn = mainSrc.indexOf('\nfunction ', start + 1);
    const body = mainSrc.slice(start, nextFn > start ? nextFn : mainSrc.length);
    assert.ok(body.includes('hk-pill'), `${fnName} must render visual 1/2 hotkey badge (.hk-pill)`);
  }
});

test('UI Clarity T03 (Slice 2): Codex keeps 25 cards (ADR 0003) while naming all 4 cascade-only steps in parent cards, and Trophy Board clarifies boss_ko, Persona Lena, and duel_challenger', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');

  // 1. ADR 0003: strictly 20 + 5 = 25 Codex cards
  const codexRu = CODEX_MOD.getCodex('ru');
  const codexEn = CODEX_MOD.getCodex('en');
  assert.equal(codexRu.cards.length, 25, 'ADR 0003: Codex must keep 25 cards in RU');
  assert.equal(codexEn.cards.length, 25, 'ADR 0003: Codex must keep 25 cards in EN');

  // 4 cascade-only steps documented in parent cards
  for (const [loc, cat] of [['ru', ru], ['en', en]]) {
    assert.match(cat.codex_cards.grill.shelfEffect, /grilling/i, `${loc} grill card must mention grilling cascade`);
    assert.match(cat.codex_cards.grill.shelfEffect, /domain-modeling/i, `${loc} grill card must mention domain-modeling cascade`);
    assert.match(cat.codex_cards.diagnose.shelfEffect, /regression-test/i, `${loc} diagnose card must mention regression-test cascade`);
    assert.match(cat.codex_cards.arch.shelfEffect, /codebase-design/i, `${loc} arch card must mention codebase-design cascade`);
  }

  // 2. Trophy Board: boss_ko unlock hint (no easter-egg spoiler), trophiesSub names Persona Lena, duel_challenger requires finishing or sharing
  assert.match(ru.trophy_boss_ko_desc, /\(откроется после «Недели до прода»\)/, `RU boss_ko desc mismatch: ${ru.trophy_boss_ko_desc}`);
  assert.match(en.trophy_boss_ko_desc, /\(unlocks after Ship Week\)/, `EN boss_ko desc mismatch: ${en.trophy_boss_ko_desc}`);
  assert.match(ru.trophiesSub, /Персону Лену/, `RU trophiesSub must specify Persona Lena: ${ru.trophiesSub}`);
  assert.match(en.trophiesSub, /Persona Lena/, `EN trophiesSub must specify Persona Lena: ${en.trophiesSub}`);
  assert.ok(html.includes(en.trophiesSub), 'index.html static trophiesSub must match en.json');
  assert.match(ru.trophy_duel_challenger_desc, /дойти до финала/i, `RU duel_challenger must clarify reaching the end: ${ru.trophy_duel_challenger_desc}`);
  assert.match(en.trophy_duel_challenger_desc, /reach the end|finish/i, `EN duel_challenger must clarify reaching the end: ${en.trophy_duel_challenger_desc}`);
});

test('UI Clarity T03 (Slice 3): Free Run fork cards expose exact hoursBudget & hasRetro, #run-map-build-bar registers interactive disclosures, Persona cards explain starter guardrails & Stage Incidents, and Overtime reflects Matt 5h floor + context jitter', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const mainSrc = readFileSync(new URL('main.js', gameDir), 'utf8');

  // 1. Free Run node hoursBudget matches actual stage S.hoursLimit on entry, and hasRetro matches RUN_NODE_TYPES
  for (const personaId of ['default', 'denis', 'matt', 'lena']) {
    const { api } = loadKernel();
    startRun(api, 31, { personaId });
    const vmMap = getViewModel(api.state(), 'ru');
    assert.equal(vmMap.run.phase, 'map');
    const choices = vmMap.run.currentChoices;
    assert.equal(choices.length, 2);
    for (const node of choices) {
      assert.equal(typeof node.hoursBudget, 'number', `${personaId}: node.hoursBudget must be numeric`);
      assert.equal(typeof node.hasRetro, 'boolean', `${personaId}: node.hasRetro must be boolean`);
      const def = RUN_NODE_TYPES[node.type];
      assert.equal(node.hasRetro, Boolean(def.grantsChip || def.rareRetro), `${personaId}: node.hasRetro mismatch for ${node.type}`);
    }
    const chosenExpectedHours = choices[0].hoursBudget;
    api.step('choose_node_0');
    assert.equal(api.state().hoursLimit, chosenExpectedHours, `${personaId}: fork card hoursBudget (${chosenExpectedHours}) must match actual stage S.hoursLimit (${api.state().hoursLimit})`);
  }

  // 2. Overtime with Matt Persona shows 5h floor + starting context jitter (+7k / +14k / +20k)
  const { api: mattApi } = loadKernel();
  startRun(mattApi, 77, { personaId: 'matt' });
  const otSt = JSON.parse(JSON.stringify(mattApi.state()));
  otSt.run.day = 5;
  otSt.run.overtimeDay = 0;
  otSt.run.phase = 'overtime_choice';
  otSt.run.bossDefeated = true;
  const vmMattPreviewRu = getViewModel(otSt, 'ru');
  const vmMattPreviewEn = getViewModel(otSt, 'en');
  const ruPreviewText = vmMattPreviewRu.run.nextOvertimePreview.modifiers.map((m) => m.text).join(' | ');
  const enPreviewText = vmMattPreviewEn.run.nextOvertimePreview.modifiers.map((m) => m.text).join(' | ');
  assert.ok(ruPreviewText.includes('минимум\u00A05\u00A0ч'), `Matt RU Overtime preview must show 5h floor: ${ruPreviewText}`);
  assert.ok(enPreviewText.includes('min 5h'), `Matt EN Overtime preview must show 5h floor: ${enPreviewText}`);
  assert.ok(ruPreviewText.includes('+8k') && enPreviewText.includes('+8k'), `Day 6 Overtime preview must show +8k jitter: ${ruPreviewText}`);

  // Also verify Overtime map node hoursBudget with Matt on a prod_bug node matches actual S.hoursLimit on entry (5h floor, 0h jargon compensation)
  otSt.run.day = 6;
  otSt.run.overtimeDay = 1;
  otSt.run.isOvertime = true;
  otSt.run.phase = 'map';
  otSt.run.currentChoices = [{ ...otSt.run.currentChoices[0], type: 'prod_bug', day: 6, overtimeDay: 1 }];
  const vmMattOtMap = getViewModel(otSt, 'ru');
  assert.equal(vmMattOtMap.run.currentChoices[0].hoursBudget, 5, 'Matt on Overtime prod_bug must preview 5h (5h floor, 0h jargon compensation)');
  const otStWithGlossary = JSON.parse(JSON.stringify(otSt));
  otStWithGlossary.shelf.glossary = true;
  otStWithGlossary.shelf.retroChips = ['fresh_glossary'];
  const vmMattOtMapIntercepted = getViewModel(otStWithGlossary, 'ru');
  assert.equal(vmMattOtMapIntercepted.run.currentChoices[0].hoursBudget, 5, 'Matt on Overtime prod_bug with fresh_glossary intercepting jargon_burst must preview 5h');

  // 3. Persona descriptions explain starter guardrails and non-vanishing downsides
  assert.match(ru.persona_denis_bonus, /−8k/i, `RU Denis bonus must explain Fan-Out effect: ${ru.persona_denis_bonus}`);
  assert.match(en.persona_denis_bonus, /−8k/i, `EN Denis bonus must explain Fan-Out effect: ${en.persona_denis_bonus}`);
  assert.match(ru.persona_matt_bonus, /−15%/i, `RU Matt bonus must explain Double /code-review effect: ${ru.persona_matt_bonus}`);
  assert.match(en.persona_matt_bonus, /−15%/i, `EN Matt bonus must explain Double /code-review effect: ${en.persona_matt_bonus}`);
  assert.match(ru.persona_lena_tradeoff, /\+12k/i, `RU Lena tradeoff must explain +12k bloated scope: ${ru.persona_lena_tradeoff}`);
  assert.match(en.persona_lena_tradeoff, /\+12k/i, `EN Lena tradeoff must explain +12k bloated scope: ${en.persona_lena_tradeoff}`);

  // 4. #run-map-build-bar disclosure handlers registered in DISCLOSURE_RESOLVERS
  const resolveStart = mainSrc.indexOf('const DISCLOSURE_RESOLVERS = {');
  const resolveEnd = mainSrc.indexOf('function isTouchPrimary(');
  const resolveBody = mainSrc.slice(resolveStart, resolveEnd);
  for (const type of ['run-map-persona', 'run-map-files', 'run-map-guardrails']) {
    assert.ok(resolveBody.includes(`'${type}':`), `DISCLOSURE_RESOLVERS must handle '${type}'`);
  }
});

test('UI Clarity T03 (Slice 4): Daily Grill card copy & wins display, honest Daily Duel loss verdict even when myScore > targetScore, and Free Run Duel priority (days first, then score)', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const modesUiSrc = readFileSync(new URL('modes-modal-ui.js', gameDir), 'utf8');

  // 1. Archive progress clarifies different dates + streak vs wins legend exists in RU & EN
  assert.match(ru.modesDailyArchiveProgress, /разные даты/i, `RU archive progress must mention different dates: ${ru.modesDailyArchiveProgress}`);
  assert.match(en.modesDailyArchiveProgress, /different dates/i, `EN archive progress must mention different dates: ${en.modesDailyArchiveProgress}`);
  assert.ok(typeof ru.modesDailyStreakLegend === 'string' && ru.modesDailyStreakLegend.length > 0, 'RU modesDailyStreakLegend must exist');
  assert.ok(typeof en.modesDailyStreakLegend === 'string' && en.modesDailyStreakLegend.length > 0, 'EN modesDailyStreakLegend must exist');
  assert.match(ru.modesDailyStreakLegend, /Серия.*Архив|Архив.*Серия/i, `RU legend must contrast Streak vs Archive Wins: ${ru.modesDailyStreakLegend}`);
  assert.match(en.modesDailyStreakLegend, /Streak.*Archive|Archive.*Streak/i, `EN legend must contrast Streak vs Archive Wins: ${en.modesDailyStreakLegend}`);
  assert.ok(modesUiSrc.includes('dailyInfo.modifier.desc'), 'renderModesModal must render dailyInfo.modifier.desc');

  // 2. Daily Duel loss verdict is honest even when player score > colleague target
  const { api } = loadKernel();
  startDaily(api, '2026-04-12');
  const stLost = api.state();
  stLost.score = 2500;
  stLost.repoHealth = 0;
  api.restore(stLost);
  const duelTarget = { v: 2, mode: 'daily', date: '2026-04-12', dayNumber: 1, modifierId: stLost.daily.modifier.id, score: 100, rank: 'A', hp: 90 };
  const vRu = buildDuelVerdictData(duelTarget, api.state(), 'ru');
  const vEn = buildDuelVerdictData(duelTarget, api.state(), 'en');
  assert.equal(vRu.outcome, 'behind', 'Daily loss keeps outcome=behind for compatibility');
  assert.equal(vRu.beat, false);
  assert.match(vRu.text, /Гриль дня не пройден/i, `RU lost Daily duel must state defeat honestly: ${vRu.text}`);
  assert.equal(/Коллега пока впереди/i.test(vRu.text), false, `RU lost Daily duel must NOT say teammate leads: ${vRu.text}`);
  assert.match(vEn.text, /Daily Grill failed/i, `EN lost Daily duel must state defeat honestly: ${vEn.text}`);
  assert.equal(/Teammate still leads/i.test(vEn.text), false, `EN lost Daily duel must NOT say teammate leads: ${vEn.text}`);

  // 3. Free Run Duel banner explicitly states comparison priority (days first, then score)
  const { api: runApi } = loadKernel();
  startRun(runApi, 777, { personaId: 'default' });
  const runDuel = { v: 2, mode: 'run', seed: 777, personaId: 'default', days: 5, score: 650, rank: 'S', hp: 90 };
  const bRu = buildDuelBannerData(runDuel, runApi.state(), 'ru');
  const bEn = buildDuelBannerData(runDuel, runApi.state(), 'en');
  assert.match(bRu.targetText, /сначала дни.*затем очки/i, `RU Free Run duel banner must state priority: ${bRu.targetText}`);
  assert.match(bEn.targetText, /days first.*then pts|days first.*then score/i, `EN Free Run duel banner must state priority: ${bEn.targetText}`);
});

test('UI Clarity T03 (Slice 5): Boss Arena Guard/Ult%/Streak/EN P2 copy matches rules.js, and regression gate enforces zero UI synergy remnants, zero broken RU declensions, and zero EN "Repo Files files"', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');
  const mainSrc = readFileSync(new URL('main.js', gameDir), 'utf8');
  const scenariosSrc = readFileSync(new URL('scenarios.js', gameDir), 'utf8');

  // 1. Boss Arena: Hard Guard caption reflects BOTH normal guard (-8/-10 HP, clears CD, +10% Super) AND Feint catch (+streak, counter-hit, +25% Super)
  const ruGuardCombined = `${ru.boss_move_boss_guard_sub} ${ru.boss_move_boss_guard_flavor}`;
  const enGuardCombined = `${en.boss_move_boss_guard_sub} ${en.boss_move_boss_guard_flavor}`;
  assert.equal(/Без комбо/i.test(ruGuardCombined), false, `RU Guard caption must not claim "Без комбо": ${ruGuardCombined}`);
  assert.equal(/No combo/i.test(enGuardCombined), false, `EN Guard caption must not claim "No combo": ${enGuardCombined}`);
  assert.match(ruGuardCombined, /−8\/−10\u00A0HP.*10%|10%.*−8\/−10\u00A0HP/, `RU Guard must document -8/-10 HP & +10% Super: ${ruGuardCombined}`);
  assert.match(ruGuardCombined, /25%/, `RU Guard must document +25% Super on Feint catch: ${ruGuardCombined}`);
  assert.match(enGuardCombined, /−8\/−10 HP.*10%|10%.*−8\/−10 HP/, `EN Guard must document -8/-10 HP & +10% Super: ${enGuardCombined}`);
  assert.match(enGuardCombined, /25%/, `EN Guard must document +25% Super on Feint catch: ${enGuardCombined}`);

  // 2. Super % readout & Streak with flat +bonus damage
  assert.ok(html.includes('id="boss-super-pct"'), 'index.html must include #boss-super-pct numeric Super meter label');
  assert.ok(mainSrc.includes('bossSuperPct'), 'main.js must update #boss-super-pct');
  assert.equal(ru.boss_hud_combo, 'СЕРИЯ {n} (+{bonus}\u00A0урона)');
  assert.equal(en.boss_hud_combo, 'STREAK {n} (+{bonus} DMG)');
  assert.equal(/КОМБО ×|COMBO ×/.test(ru.boss_hud_combo + en.boss_hud_combo), false);

  // 3. EN Phase 2 taunt accurately describes 1-turn cooldown on each played counter (not "repeat a counter")
  assert.equal(/Repeat a counter and it goes on cooldown/i.test(en.boss_taunt_super_p2), false,
    `EN boss_taunt_super_p2 must not misstate Phase 2 cooldown rule: ${en.boss_taunt_super_p2}`);
  assert.match(en.boss_taunt_super_p2, /cooldown/i);

  // 4. Regression gate: zero UI synergy remnants (except intentional comedy jargon), zero broken RU declensions, zero EN "Repo Files files"
  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, ptr ? `${ptr}/${k}` : k, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };
  const allowedSynergyKeys = new Set(['boss_atk_jargon_storm_badge', 'sc_lena-pitch-offrepo_b2', 'pitchJargon', 'pitchJoke', 'pitchLena']);
  const ruSynergyLeaks = flattenStrings(ru).filter(([k, v]) => !allowedSynergyKeys.has(k) && /синерг/i.test(v));
  const enSynergyLeaks = flattenStrings(en).filter(([k, v]) => !allowedSynergyKeys.has(k) && /synerg/i.test(v));
  assert.deepEqual(ruSynergyLeaks, [], `RU UI still contains stale "синерг*" terms: ${JSON.stringify(ruSynergyLeaks)}`);
  assert.deepEqual(enSynergyLeaks, [], `EN UI still contains stale "synerg*" terms: ${JSON.stringify(enSynergyLeaks)}`);
  assert.equal(/синерги/i.test(scenariosSrc.replace(/EBITDA и синергию/g, '')), false, 'scenarios.js fallbacks must not contain stale "синерги*"');

  const brokenRuDeclensionRe = /(?:Стеку и Файлах репо|Контексту Бота и Файлах репо|к Файлах репо|Файлы репо (?:подождёт|реально спасает|защит)|файлы Файлов репо|стартовый защита|третий защиту|лишний защиту|нужнее новую защиту)/i;
  const ruDeclensionHits = flattenStrings(ru).filter(([, v]) => brokenRuDeclensionRe.test(v));
  assert.deepEqual(ruDeclensionHits, [], `RU catalog has broken declensions: ${JSON.stringify(ruDeclensionHits)}`);

  const enRepoFilesDupes = flattenStrings(en).filter(([, v]) => /Repo Files files/i.test(v));
  assert.deepEqual(enRepoFilesDupes, [], `EN catalog has "Repo Files files" duplications: ${JSON.stringify(enRepoFilesDupes)}`);

  // ADR 0004: no fighting jargon (КД/CD) or internal snake_case guardrail IDs in player-facing copy
  const ruCdLeaks = flattenStrings(ru).filter(([, v]) => /(?:^|[^\p{L}])КД(?:$|[^\p{L}])/u.test(v));
  const enCdLeaks = flattenStrings(en).filter(([, v]) => /\bCD\b/.test(v));
  assert.deepEqual(ruCdLeaks, [], `RU catalog violates ADR 0004 (use "перезарядка", not "КД"): ${JSON.stringify(ruCdLeaks)}`);
  assert.deepEqual(enCdLeaks, [], `EN catalog violates ADR 0004 (use "cooldown", not "CD"): ${JSON.stringify(enCdLeaks)}`);
  const guardrailIdRe = new RegExp(`\\b(?:${RETRO_UPGRADES.map((u) => u.id).join('|')})\\b`);
  const ruIdLeaks = flattenStrings(ru).filter(([, v]) => guardrailIdRe.test(v));
  const enIdLeaks = flattenStrings(en).filter(([, v]) => guardrailIdRe.test(v));
  assert.deepEqual(ruIdLeaks, [], `RU catalog exposes internal guardrail ID (use localized name): ${JSON.stringify(ruIdLeaks)}`);
  assert.deepEqual(enIdLeaks, [], `EN catalog exposes internal guardrail ID (use localized name): ${JSON.stringify(enIdLeaks)}`);
});

test('UI Clarity Review Fixes (Slice 1): boss comboBonus, getSubagentNetAfterK export, Free Run hasRetro honesty, handoff excluded from #hand-queue-pill, Overtime minHours for Matt/Lena/Denis, and dead getHiddenQueuedCount removed', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const rulesSrc = readFileSync(new URL('rules.js', gameDir), 'utf8');

  // 1. Finding 6e: dead getHiddenQueuedCount removed
  assert.equal(/\bgetHiddenQueuedCount\b/.test(rulesSrc), false, 'Dead helper getHiddenQueuedCount must be removed from rules.js');

  // 2. Finding 6b: GAME_RULES exports getSubagentNetAfterK as single source of truth
  assert.equal(typeof GAME_RULES.getSubagentNetAfterK, 'function', 'GAME_RULES must expose getSubagentNetAfterK');

  // 3. Finding 6a: view.boss exposes comboBonus matching Math.min(6, (combo - 1) * 2) for combo >= 2, else 0
  const { api: bossApi } = loadKernel();
  const bossRng = makeRng(17);
  const bossSt = {
    _rng: bossRng.state,
    seed: 17,
    turn: 0,
    log: [],
    ...GAME_RULES.makeBossState(17, { rand: () => bossRng.rand() }),
  };
  bossApi.restore(bossSt);
  assert.equal(getViewModel(bossApi.state(), 'en').boss.comboBonus, 0, 'combo=0 -> comboBonus=0');
  for (const [comboVal, expectedBonus] of [[1, 0], [2, 2], [3, 4], [4, 6], [7, 6]]) {
    const st = bossApi.state();
    st.boss.combo = comboVal;
    bossApi.restore(st);
    assert.equal(getViewModel(bossApi.state(), 'en').boss.comboBonus, expectedBonus, `combo=${comboVal} -> comboBonus=${expectedBonus}`);
  }

  // 4. Finding 9: Free Run localizeRunNode hasRetro matches completeMissionRelease exactly
  const { api: runApi } = loadKernel();
  startRun(runApi, 42, { personaId: 'default' });
  const day5St = runApi.state();
  day5St.run.day = 5;
  day5St.run.phase = 'map';
  day5St.run.currentChoices = [{
    nodeId: 'd5-boss',
    choiceIndex: 0,
    day: 5,
    overtimeDay: 0,
    type: 'friday_boss',
    scenarioId: 'friday-release-demo',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'panic',
  }];
  runApi.restore(day5St);
  assert.equal(
    getViewModel(runApi.state(), 'ru').run.currentChoices[0].hasRetro,
    false,
    'Day 5 friday_boss must report hasRetro=false (matches completeMissionRelease)',
  );

  // allChipsOwned -> hasRetro=false
  const allOwnedSt = runApi.state();
  allOwnedSt.run.day = 6;
  allOwnedSt.run.overtimeDay = 1;
  allOwnedSt.run.currentChoices = [{
    nodeId: 'd6-feat',
    choiceIndex: 0,
    day: 6,
    overtimeDay: 1,
    type: 'product_feature',
    allChipsOwned: true,
    scenarioId: 'checkout-coupon',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'pitch',
  }];
  runApi.restore(allOwnedSt);
  assert.equal(
    getViewModel(runApi.state(), 'ru').run.currentChoices[0].hasRetro,
    false,
    'Node with allChipsOwned=true must report hasRetro=false',
  );

  // debtLockedPool -> hasRetro=false
  const debtLockedSt = runApi.state();
  debtLockedSt.run.currentChoices = [{
    nodeId: 'd6-wf',
    choiceIndex: 0,
    day: 6,
    overtimeDay: 1,
    type: 'wayfinder_epic',
    debtLockedPool: true,
    scenarioId: 'checkout-coupon',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'pitch',
  }];
  runApi.restore(debtLockedSt);
  assert.equal(
    getViewModel(runApi.state(), 'ru').run.currentChoices[0].hasRetro,
    false,
    'Node with debtLockedPool=true must report hasRetro=false',
  );

  // Normal Day 2 product_feature with eligible retro chips -> hasRetro=true
  const { api: freshRunApi } = loadKernel();
  startRun(freshRunApi, 42, { personaId: 'default' });
  const normalSt = freshRunApi.state();
  normalSt.run.day = 2;
  normalSt.run.phase = 'map';
  normalSt.run.currentChoices = [{
    nodeId: 'd2-feat',
    choiceIndex: 0,
    day: 2,
    overtimeDay: 0,
    type: 'product_feature',
    scenarioId: 'checkout-coupon',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'pitch',
  }];
  freshRunApi.restore(normalSt);
  assert.equal(
    getViewModel(freshRunApi.state(), 'ru').run.currentChoices[0].hasRetro,
    true,
    'Day 2 product_feature with eligible retro chips must report hasRetro=true',
  );

  // 5. Finding 10: #hand-queue-pill (view.actions.queuedSkills) must NOT include Phase Boundary /handoff
  const { api: s8Api } = loadKernel();
  jumpV2Stage(s8Api, 7, 7); // Stage 8 (has handoffExternal)
  const s8 = s8Api.state();
  s8.mission.handoffExternal = true;
  s8.mission.handoffExternalDone = false;
  s8.handSlots = ['grill', 'to-spec', 'to-tickets', 'implement', 'implement-spec'];
  s8Api.restore(s8);
  const vmS8 = getViewModel(s8Api.state(), 'en');
  assert.equal(
    vmS8.actions.queuedSkills.some((q) => q.id === 'handoff'),
    false,
    'Phase Boundary /handoff must never be queued in view.actions.queuedSkills',
  );

  // 6. Finding 12: Overtime minHours floor is 5h in OT1-OT5 and 4h in OT6+ (regardless of personaHoursDelta)
  assert.equal(getOvertimeEscalation(1, { personaHoursDelta: -1 }).minHours, 5, 'OT1 floor must be 5h');
  assert.equal(getOvertimeEscalation(5, { personaHoursDelta: 0 }).minHours, 5, 'OT5 floor must be 5h');
  assert.equal(getOvertimeEscalation(6, { personaHoursDelta: 1 }).minHours, 4, 'OT6+ floor must be 4h');
});

test('UI Clarity Review Fixes (Slice 2): ADR 0004 no КД/CD or snake_case IDs, GLOSSARY Ship Week in boss_ko, deep_modules /retro lock copy, Run score rank formula, and Smart /compact total risk honesty', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  // 1. Finding 1: ADR 0004 no fighting jargon КД / CD in boss_move_boss_guard_sub (with RU NBSP)
  assert.equal(/\bКД\b/i.test(ru.boss_move_boss_guard_sub), false, `RU boss_move_boss_guard_sub must not use КД: ${ru.boss_move_boss_guard_sub}`);
  assert.equal(/\bCD\b/i.test(en.boss_move_boss_guard_sub), false, `EN boss_move_boss_guard_sub must not use CD: ${en.boss_move_boss_guard_sub}`);
  assert.match(ru.boss_move_boss_guard_sub, /−8\/−10\u00A0HP.*перезарядку/i, `RU guard sub must use NBSP & перезарядку: ${ru.boss_move_boss_guard_sub}`);
  assert.match(en.boss_move_boss_guard_sub, /−8\/−10 HP.*cooldown/i, `EN guard sub must use cooldown: ${en.boss_move_boss_guard_sub}`);

  // 2. Finding 2 + 7: No internal snake_case IDs in player copy + explicit /retro lock for Deep Modules
  assert.equal(/deep_modules/.test(ru.discDebtHalvedBadge + en.discDebtHalvedBadge), false, 'discDebtHalvedBadge must not leak deep_modules');
  assert.ok(ru.discDebtHalvedBadge.includes('Глубокие модули'), `RU discDebtHalvedBadge must use localized name: ${ru.discDebtHalvedBadge}`);
  assert.ok(en.discDebtHalvedBadge.includes('Deep Modules'), `EN discDebtHalvedBadge must use localized name: ${en.discDebtHalvedBadge}`);

  assert.ok(typeof ru.discDebtLockRow === 'string' && ru.discDebtLockRow.length > 0, 'RU discDebtLockRow must exist');
  assert.ok(typeof en.discDebtLockRow === 'string' && en.discDebtLockRow.length > 0, 'EN discDebtLockRow must exist');
  assert.equal(/deep_modules/.test(ru.discDebtLockRow + en.discDebtLockRow), false, 'discDebtLockRow must not leak deep_modules');
  assert.ok(ru.discDebtLockRow.includes('Глубокие модули') && ru.discDebtLockRow.includes('/retro'), `RU discDebtLockRow incomplete: ${ru.discDebtLockRow}`);
  assert.ok(en.discDebtLockRow.includes('Deep Modules') && en.discDebtLockRow.includes('/retro'), `EN discDebtLockRow incomplete: ${en.discDebtLockRow}`);

  // 3. Finding 2 + 13: discBlockCompactedText uses Smart /compact localized name and states current +16%/+25% risk, -4% HP, and Smart /compact +6% risk / 0% HP
  assert.equal(/smart_compact/.test(ru.discBlockCompactedText + en.discBlockCompactedText), false, 'discBlockCompactedText must not leak smart_compact');
  assert.ok(ru.discBlockCompactedText.includes('Умный /compact') && ru.discBlockCompactedText.includes('+16%') && ru.discBlockCompactedText.includes('+6%'), `RU discBlockCompactedText must state current compact & Smart /compact mechanics: ${ru.discBlockCompactedText}`);
  assert.ok(en.discBlockCompactedText.includes('Smart /compact') && en.discBlockCompactedText.includes('+16%') && en.discBlockCompactedText.includes('+6%'), `EN discBlockCompactedText must state current compact & Smart /compact mechanics: ${en.discBlockCompactedText}`);

  // 4. Finding 3: GLOSSARY.md Ship Week -> «Недели до прода»
  assert.ok(ru.trophy_boss_ko_desc.includes('«Недели до прода»'), `RU trophy_boss_ko_desc must use GLOSSARY term: ${ru.trophy_boss_ko_desc}`);

  // 5. Finding 11: discRankFormulaText labels {base} as cumulative Run score (not Stage score)
  assert.ok(ru.discRankFormulaText.includes('Очки забега ({base})'), `RU discRankFormulaText must label cumulative run score: ${ru.discRankFormulaText}`);
  assert.ok(en.discRankFormulaText.includes('Run score ({base})'), `EN discRankFormulaText must label cumulative run score: ${en.discRankFormulaText}`);
  assert.notEqual(ru.discRankFormulaText, en.discRankFormulaText, 'RU and EN discRankFormulaText must remain distinct');
});

test('UI Clarity Review Fixes (Slice 3): A11y aria-controls on Denis hack trigger, Check Shift #hint-btn disclosure, deduplicated main.js helpers, debt /retro lock row, and always-visible menu mode applicability note', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const mainSrc = readFileSync(new URL('main.js', gameDir), 'utf8');
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');

  // 1. Finding 4: .denis-hack-info-trigger declares aria-controls="card-info"
  const denisBtnMatch = mainSrc.match(/class="[^"]*denis-hack-info-trigger[^"]*"[^>]*>/);
  assert.ok(denisBtnMatch, '.denis-hack-info-trigger button markup must exist in main.js');
  assert.ok(denisBtnMatch[0].includes('aria-controls="card-info"'), `.denis-hack-info-trigger must have aria-controls="card-info": ${denisBtnMatch[0]}`);

  // 2. Finding 5: #hint-btn hover uses buildAskMattDisclosurePayload with Check Shift check (discCheckShiftL2) and live refresh
  assert.ok(mainSrc.includes('function buildAskMattDisclosurePayload('), 'main.js must define buildAskMattDisclosurePayload');
  const askMattStart = mainSrc.indexOf('function buildAskMattDisclosurePayload(');
  const askMattBody = mainSrc.slice(askMattStart, askMattStart + 600);
  assert.ok(askMattBody.includes('checkShift') && askMattBody.includes('discCheckShiftL2'), 'buildAskMattDisclosurePayload must show discCheckShiftL2 on Check Shift');

  // 3. Finding 6a: renderBossArena consumes b.comboBonus instead of recomputing (b.combo - 1) * 2
  const bossStart = mainSrc.indexOf('function renderBossArena(');
  const bossBody = mainSrc.slice(bossStart, bossStart + 1800);
  assert.ok(bossBody.includes('b.comboBonus'), 'renderBossArena must consume view.boss.comboBonus');
  assert.equal(/\(b\.combo\s*-\s*1\)\s*\*\s*2/.test(bossBody), false, 'renderBossArena must not duplicate comboBonus math');

  // 4. Finding 6b: showStackHoverPreview('subagent') delegates to GAME_RULES.getSubagentNetAfterK(S)
  const previewStart = mainSrc.indexOf('function showStackHoverPreview(');
  const previewEnd = mainSrc.indexOf('function clearStackHoverPreview(');
  const previewBody = mainSrc.slice(previewStart, previewEnd);
  assert.ok(previewBody.includes('GAME_RULES.getSubagentNetAfterK('), 'showStackHoverPreview must delegate subagent netK math to GAME_RULES.getSubagentNetAfterK');
  assert.equal(/heaviestNoise/.test(previewBody), false, 'showStackHoverPreview must not duplicate heaviestNoise >= 18 math');

  // 5. Finding 6c: resolveCustomDisclosureFromMeta uses DISCLOSURE_RESOLVERS lookup table
  const resolveFnStart = mainSrc.indexOf('function resolveCustomDisclosureFromMeta(');
  const resolveFnEnd = mainSrc.indexOf('function isTouchPrimary(');
  const resolveFnBody = mainSrc.slice(resolveFnStart, resolveFnEnd);
  assert.ok(resolveFnBody.includes('DISCLOSURE_RESOLVERS[metaObj.type]'), 'resolveCustomDisclosureFromMeta must dispatch via DISCLOSURE_RESOLVERS');

  // 6. Finding 6d: buildRankDisclosurePayload consumes r.breakdown and r.sChecks directly without fallback math
  const rankStart = mainSrc.indexOf('function buildRankDisclosurePayload(');
  const rankEnd = mainSrc.indexOf('function buildPrepDisclosurePayload(');
  const rankBody = mainSrc.slice(rankStart, rankEnd);
  assert.equal(/r\.breakdown\s*\|\|\s*\{/.test(rankBody), false, 'buildRankDisclosurePayload must not duplicate r.breakdown fallback math');
  assert.equal(/r\.sChecks\s*\|\|\s*\{/.test(rankBody), false, 'buildRankDisclosurePayload must not duplicate r.sChecks fallback math');

  // 7. Finding 7: buildDebtDisclosurePayload includes discDebtLockRow
  const debtStart = mainSrc.indexOf('function buildDebtDisclosurePayload(');
  const debtEnd = mainSrc.indexOf('function buildPersonaDisclosurePayload(');
  const debtBody = mainSrc.slice(debtStart, debtEnd);
  assert.ok(debtBody.includes("t('discDebtLockRow')"), 'buildDebtDisclosurePayload must include discDebtLockRow');

  // 8. Finding 8: #toggle-hide-badges-mode-note is always visible in #menu (including Ship Week)
  assert.equal(/ui\.toggleHideBadgesModeNote\.hidden\s*=\s*!forcedHiddenMode/.test(mainSrc), false, '#toggle-hide-badges-mode-note must stay visible in Ship Week too');
  const noteHtmlMatch = html.match(/<small[^>]*id="toggle-hide-badges-mode-note"[^>]*>/);
  assert.ok(noteHtmlMatch, 'index.html must include #toggle-hide-badges-mode-note');
  assert.equal(/\bhidden\b/.test(noteHtmlMatch[0]), false, '#toggle-hide-badges-mode-note must not default to hidden');
});

test('UI Clarity Orca-Review Fixes (F1–F10): Overtime hours forecast, disclosure a11y, honest /clear & /compact & Subagent & Boss P2 rules, Ask Matt Check Shift, cumulative debrief hints, Iron Lint debt, and RU Wayfinder notices', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const mainSrc = readFileSync(new URL('main.js', gameDir), 'utf8');
  const html = readFileSync(new URL('index.html', gameDir), 'utf8');
  const css = readFileSync(new URL('scene.css', gameDir), 'utf8');

  // F1: Overtime node hoursBudget matches S.hoursLimit after choose_node_0 across all 3 cases
  const runOvertimeCase = ({ withFreshGlossary = false, lastOvertimeEvent = '' } = {}) => {
    const { api } = loadKernel();
    startRun(api, 77, { personaId: 'matt' });
    const st = JSON.parse(JSON.stringify(api.state()));
    st.run.day = 6;
    st.run.overtimeDay = 1;
    st.run.isOvertime = true;
    st.run.phase = 'map';
    st.run.lastOvertimeEvent = lastOvertimeEvent;
    if (withFreshGlossary) {
      st.shelf.glossary = true;
      st.shelf.retroChips = ['fresh_glossary'];
    }
    st.run.currentChoices = [{ ...st.run.currentChoices[0], type: 'prod_bug', day: 6, overtimeDay: 1 }];
    api.restore(st);
    const previewHours = getViewModel(api.state(), 'en').run.currentChoices[0].hoursBudget;
    api.step('choose_node_0');
    return { previewHours, actualLimit: api.state().hoursLimit };
  };

  const otNoIntercept = runOvertimeCase({ withFreshGlossary: false, lastOvertimeEvent: '' });
  assert.equal(otNoIntercept.previewHours, 5, 'F1: Overtime bug without fresh_glossary must preview 5h (0h jargon compensation)');
  assert.equal(otNoIntercept.actualLimit, otNoIntercept.previewHours, 'F1: Overtime bug actual S.hoursLimit must match preview (5h)');

  const otIntercepted = runOvertimeCase({ withFreshGlossary: true, lastOvertimeEvent: '' });
  assert.equal(otIntercepted.previewHours, 5, 'F1: Overtime bug with fresh_glossary intercepting jargon_burst must preview 5h');
  assert.equal(otIntercepted.actualLimit, otIntercepted.previewHours, 'F1: Overtime bug actual S.hoursLimit must match intercepted preview (5h)');

  const otOauth = runOvertimeCase({ withFreshGlossary: true, lastOvertimeEvent: 'jargon_burst' });
  assert.equal(otOauth.previewHours, 5, 'F1: Overtime bug on oauth_wall rotation at 5h (>2h) must preview 5h');
  assert.equal(otOauth.actualLimit, otOauth.previewHours, 'F1: Overtime bug oauth_wall actual S.hoursLimit must match preview (5h)');

  // F2: Disclosure accessibility (aria-live + aria-describedby lifecycle) & mobile sticky touch target height
  assert.ok(/<div[^>]*id="card-info"[^>]*aria-live="polite"/.test(html), 'F2: #card-info must have aria-live="polite"');
  assert.ok(mainSrc.includes("anchor.setAttribute('aria-describedby', 'card-info')"), 'F2: openCardInfoPopover must set aria-describedby="card-info"');
  assert.ok(mainSrc.includes("infoOwner.removeAttribute('aria-describedby')"), 'F2: hideCardInfo/openCardInfoPopover must clean up aria-describedby');
  assert.ok(/button\.msb-pill\.info-disclosure-btn[\s\S]{0,200}min-height:\s*3[2-9]px|min-height:\s*4[0-9]px/.test(css), 'F2: mobile sticky bar pills must have >= 32px min-height');

  // F3: Stage 6 single-ticket clean /clear at 46k succeeds (clearClean) and copy puts phase readiness before < 50k
  {
    const { api } = loadKernel();
    api.reset(7);
    const st = JSON.parse(JSON.stringify(api.state()));
    st.mission.multiTicket = false;
    st.mission.bugOnly = false;
    st.mission.needsGrill = true;
    st.mission.grilled = true;
    st.mission.needsTriage = false;
    st.mission.externalUnknown = false;
    st.mission.stakeholderBlocked = false;
    st.mission.humanWall = false;
    st.mission.uiFog = false;
    st.mission.jargonFog = false;
    st.mission.wayfinderNeeded = false;
    st.mission.mudDebt = false;
    st.stack = [
      { id: 'b1', kind: 'grill', label: 'Prep', tokensK: 26, noise: false },
      { id: 'b2', kind: 'logs', label: 'Logs', tokensK: 20, noise: true },
    ];
    st.contextK = 46;
    api.restore(st);
    api.step('clear');
    assert.equal(api.state().lastNotice, 'clearClean', 'F3: single-ticket stage with prep complete at 46k must succeed with clearClean');
    assert.ok(en.learn_clear_not.includes('30k') && en.guideRulesS5Li2.includes('30k'), 'F3: EN /clear help must explain single-ticket 30k readiness');
    assert.ok(ru.learn_clear_not.includes('30k') && ru.guideRulesS5Li2.includes('30k'), 'F3: RU /clear help must explain single-ticket 30k readiness');
  }

  // F4: /compact persistent spec risk after /clear vs still-compacted window in roguelite_v1 (ADR 0008 2h)
  {
    const makeBounceState = ({ compactedWindow = false, specCompacted = false, hoursLeft = 7 } = {}) => {
      const { api } = loadKernel();
      jumpRogueliteStage(api, 11, 5, { runDay: 3 });
      const st = JSON.parse(JSON.stringify(api.state()));
      st.stage = 5;
      st.mission.num = 10;
      st.mission.act = 2;
      st.mission.tutorial = false;
      st.mission.multiTicket = true;
      st.mission.ticketsTotal = 2;
      st.mission.ticketsRemaining = 2;
      st.mission.grilled = true;
      st.mission.specDone = true;
      st.mission.ticketsDone = true;
      st.mission.specCompacted = specCompacted;
      st.mission.windowCompacted = compactedWindow;
      st.mission.needsTriage = false;
      st.mission.externalUnknown = false;
      st.mission.stakeholderBlocked = false;
      st.mission.humanWall = false;
      st.mission.uiFog = false;
      st.mission.jargonFog = false;
      st.mission.wayfinderNeeded = false;
      st.mission.mudDebt = false;
      st.shelf.docsAgents = true;
      st.shelf.spec = true;
      st.shelf.tickets = true;
      st.shelf.glossary = false;
      st.handSlots = ['implement-spec', 'implement', 'clear'];
      st.hoursLeft = hoursLeft;
      st.hoursLimit = Math.max(hoursLeft, 8);
      st.stack = compactedWindow
        ? [{ id: 'cmp-1', kind: 'compacted', label: 'Compacted', tokensK: 95, compacted: true, noise: false }]
        : [{ id: 'rk-1', kind: 'logs', label: 'Heavy', tokensK: 112, compacted: false, noise: true }];
      st.contextK = compactedWindow ? 95 : 112;
      api.restore(st);
      // Force deterministic review bounce by trying seeds until pendingReviewChoice triggers
      for (let s = 1; s <= 40; s += 1) {
        const trial = JSON.parse(JSON.stringify(st));
        trial.seed = s;
        trial.turn = s;
        api.restore(trial);
        api.step('implement-spec');
        if (api.state().mission.pendingReviewChoice) {
          return api.state().mission.pendingReviewChoice;
        }
      }
      return null;
    };

    const postClearBounce = makeBounceState({ compactedWindow: false, specCompacted: true, hoursLeft: 7 });
    assert.ok(postClearBounce, 'F4: compacted-spec bounce after /clear must trigger pendingReviewChoice');
    assert.equal(postClearBounce.fixHours, 2, 'F4: /implement-spec bounce costs 2h (ADR 0008)');

    const inWindowBounce = makeBounceState({ compactedWindow: true, specCompacted: false, hoursLeft: 7 });
    assert.ok(inWindowBounce, 'F4: bounce in still-compacted window must trigger pendingReviewChoice');
    assert.equal(inWindowBounce.fixHours, 2, 'F4: bounce in still-compacted window with >= 2h left must cost 2h');

    assert.ok(en.learn_compact_when.includes('still-compacted') && en.learn_compact_when.includes('1h'), 'F4: EN learn_compact_when must distinguish window fix cost vs spec risk');
    assert.ok(ru.learn_compact_when.includes('сжатом окне') && ru.learn_compact_when.includes('1\u00A0ч'), 'F4: RU learn_compact_when must distinguish window fix cost vs spec risk');
  }

  // F5: Subagent help separates the two useful cases and states -6% Repo Health + 4k noise penalty
  assert.ok(en.learn_subagent_when.includes('Two useful cases') && en.learn_subagent_not.includes('−6%') && en.learn_subagent_not.includes('+4k'), 'F5: EN Subagent help must separate useful cases and state full wasted-call penalty');
  assert.ok(ru.learn_subagent_when.includes('Два полезных случая') && ru.learn_subagent_not.includes('−6%') && ru.learn_subagent_not.includes('+4k'), 'F5: RU Subagent help must separate useful cases and state full wasted-call penalty');

  // F6: Ask Matt Check Shift title/aria-label sync + #hint-info-btn touch disclosure + keyboard focus
  assert.ok(en.hintBtnTitleCheckShift && ru.hintBtnTitleCheckShift, 'F6: hintBtnTitleCheckShift must exist in EN & RU');
  assert.ok(mainSrc.includes("t('hintBtnTitleCheckShift')"), 'F6: main.js must sync Check Shift title on #hint-btn');
  assert.ok(mainSrc.includes("'ask-matt-info'") && html.includes('id="hint-info-btn"'), 'F6: #hint-info-btn touch disclosure must exist in HTML and main.js');

  // F7: Cumulative runHintsUsed for full-week Campaign Debrief
  assert.ok(mainSrc.includes('let runHintsUsed = 0;'), 'F7: main.js must track cumulative runHintsUsed');
  assert.ok(mainSrc.includes('useFullRunLog ? runHintsUsed : hintsUsed'), 'F7: renderDebriefInto must use runHintsUsed when useFullRunLog is true');

  // F8: debtInfo.ironLintActive exposed by rules.js and rendered by buildDebtDisclosurePayload
  {
    const { api } = loadKernel();
    api.reset(19);
    const st = JSON.parse(JSON.stringify(api.state()));
    st.mission.mudDebt = true;
    st.mission.archRefactored = false;
    st.shelf.archDebtCleared = false;
    st.shelf.retroChips = ['iron_lint'];
    api.restore(st);
    const vm = getViewModel(api.state(), 'en');
    assert.equal(vm.mission.debtInfo.ironLintActive, true, 'F8: view.mission.debtInfo.ironLintActive must be true when iron_lint is active');
    assert.ok(mainSrc.includes("t('discDebtRiskRowIronLint'"), 'F8: buildDebtDisclosurePayload must render discDebtRiskRowIronLint when Iron Lint is active');
  }

  // F9: RU Wayfinder action notices contain zero raw English 'research' or 'Out of Scope'
  for (const key of [
    'notice_wayfinder_charted_auto',
    'notice_wayfinder_cleared_inplace_fog',
    'notice_wayfinder_cleared_spec_fog',
    'notice_wayfinder_ticket_done_fog',
  ]) {
    assert.equal(/\bresearch\b|Out of Scope/i.test(ru[key]), false, `F9: RU ${key} must not leak raw English: ${ru[key]}`);
  }
  assert.ok(ru.notice_wayfinder_charted_auto.includes('ветка исследования'), 'F9: RU notice_wayfinder_charted_auto must use «ветка исследования»');
  assert.ok(ru.notice_wayfinder_cleared_spec_fog.includes('«Вне рамок»'), 'F9: RU notice_wayfinder_cleared_spec_fog must use «Вне рамок»');

  // F10: Dark Matt Phase 2 cooldown taunts/consequence clarify Hard Guard / Глухой блок is exempt
  assert.ok(/Hard Guard/i.test(en.boss_taunt_super_p2) && /Hard Guard/i.test(en.boss_conseq_super_p2), 'F10: EN Phase 2 cooldown copy must note Hard Guard is exempt');
  assert.ok(/Глухой блок/i.test(ru.boss_taunt_super_p2) && /Глухой блок/i.test(ru.boss_conseq_super_p2), 'F10: RU Phase 2 cooldown copy must note Глухой блок is exempt');
});
