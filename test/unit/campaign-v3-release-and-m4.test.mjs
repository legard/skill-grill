import {
  releaseLesson,
} from '../../public/play/release.js';
import test from 'node:test';
import {
  currentRoute,
  confirmations,
  couponReview,
  mergeMastery,
  masteryStageIdForState,
  isValidMasteryStage,
  createGuideCopy,
  lessons,
  lessonReview,
  lessonForCard,
  couponAvailable,
} from '../../public/play/guide.js';
import assert from 'node:assert/strict';
import {
  readdirSync,
  readFileSync,
  existsSync,
} from 'node:fs';
import {
  DAILY_MODIFIERS,
  GAME_RULES,
  RETRO_UPGRADES,
  buildDeadline,
  buildReleasePassData,
  getAvailableDenisHack,
  getDailyInfo,
  getReviewRisk,
  getViewModel,
  hourCost,
  legalActionIds,
  observe,
  requestHint,
} from '../../public/play/rules.js';
import {
  LENA_CAPRICES,
  MID_STAGE_EVENTS,
  SCENARIO_POOL,
  buildDailyArchiveEntries,
  buildRunDayFork,
  computeEpilogueArchetype,
} from '../../public/play/scenarios.js';
import * as CODEX_MOD from '../../public/play/codex.js';
import * as RULES_MOD from '../../public/play/rules.js';
import * as SCENARIOS_MOD from '../../public/play/scenarios.js';
import {
  getLocalePack,
  t as i18nT,
} from '../../public/play/i18n/index.js';
import {
  chooseAction,
  chooseOptimalAction as policyChooseOptimalAction,
  makePolicy,
} from '../../agents/policy.mjs';
import {
  loadKernel,
  startCampaign,
  startRun,
  startDaily,
  jumpV2Stage,
  makeRogueliteStageState,
  jumpRogueliteStage,
  stepAllViaKernel,
  publicLegal,
} from './_helpers.mjs';

test('Orca Review R1 (F2–F7): D4 conflict isolation, policy-aware learn copy, Stage 10 late Wizard focus, Stage 4 glossary+guardrail coherence, pre-Stage-9 subagent gate, and frozen SCENARIO_POOL', () => {
  const ru = getLocalePack('ru');
  const en = getLocalePack('en');

  // F2 / R2-F1: In ship_week_v2, once 1 of 2 tickets is built serially, /implement-spec is disabled (single ticket left)
  // and analyzeReviewFixDeadline honestly flags deadline loss instead of promising an impossible fan-out recovery
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1, 8); // Stage 9 Practice, seed 1
    assert.equal(api.step('subagent'), true);
    assert.equal(api.step('wait-what'), true);
    assert.equal(api.step('grill-me'), true);
    assert.equal(api.step('to-spec'), true);
    assert.equal(api.step('to-tickets'), true);
    // Spend 3 hours waiting so only 3h remain before /implement -> 2h fix leaves 1h (< serialNeed 2h)
    assert.equal(api.step('wait'), true);
    assert.equal(api.step('wait'), true);
    assert.equal(api.step('wait'), true);
    assert.equal(api.step('implement'), true);
    const vmPending = getViewModel(api.state(), 'en');
    assert.ok(vmPending.mission.pendingReviewChoice, 'Stage 9 seed 1 serial implement with oral plan must trigger review defect');
    assert.equal(vmPending.mission.pendingReviewChoice.fixCausesDeadlineLoss, true, 'R2-F1: 1h left after serial fix must be marked fatal (no fake fan-out exit)');
    assert.equal(vmPending.mission.pendingReviewChoice.fixLeavesFanoutOnly, false, 'R2-F1: must NOT promise fan-out recovery when only 1 ticket remains');
    assert.equal(vmPending.mission.pendingReviewChoice.fixGuaranteedHpLoss, 0, 'R2-F2: Campaign review modal must have 0 Repo Health loss');

    // With enough hours, after serial review_fix only 1 ticket remains -> /implement-spec & D4 pre-check are disabled
    const stEnough = api.state();
    stEnough.hoursLeft = 6;
    api.restore(stEnough);
    assert.equal(api.step('review_fix'), true);
    assert.equal(api.state().mission.ticketsRemaining, 1);
    assert.equal(api.legalActions().some((a) => a.id === 'implement-spec'), false, 'R2-F1: /implement-spec must be illegal when only 1 ticket remains in ship_week_v2');
    assert.equal(RULES_MOD.selectFocusedTable(api.state()).focusIds.includes('implement-spec'), false, 'R2-F1: focused row must omit /implement-spec when 1 ticket remains');
    assert.equal(RULES_MOD.canNightSubagentPrecheck(api.state()), false, 'R2-F1: D4 pre-check must disable when 1 ticket remains');

    // R3-F5: Direct GAME_RULES.apply on rejected single-ticket fan-out must NOT charge hours or append log entries
    const directState = JSON.parse(JSON.stringify(api.state()));
    const hoursBeforeDirect = directState.hoursLeft;
    const levelLogBeforeDirect = (directState.levelLog || []).length;
    const runLogBeforeDirect = (directState.runLog || []).length;
    GAME_RULES.apply(directState, { id: 'implement-spec' });
    assert.equal(directState.hoursLeft, hoursBeforeDirect, 'R3-F5: direct apply of rejected implement-spec must not charge hours');
    assert.equal(directState.mission.ticketsRemaining, 1, 'R3-F5: direct apply must leave ticketsRemaining unchanged');
    assert.equal((directState.levelLog || []).length, levelLogBeforeDirect, 'R3-F5: direct apply must not append levelLog');
    assert.equal((directState.runLog || []).length, runLogBeforeDirect, 'R3-F5: direct apply must not append runLog');
  }

  // F3: Policy-aware learn copy (ship_week_v2 vs roguelite_v1) in both locales
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1, 8); // ship_week_v2 Stage 9
    const v2State = api.state();
    for (const loc of ['ru', 'en']) {
      const vm = getViewModel(v2State, loc);
      const compactAct = vm.actions.all.find((a) => a.id === 'compact');
      const handoffAct = vm.actions.all.find((a) => a.id === 'handoff');
      const subagentAct = vm.actions.all.find((a) => a.id === 'subagent');
      assert.ok(compactAct && handoffAct && subagentAct, `${loc}: actions must exist`);
      assert.equal(/Repo Health|Здоровь\S* репо|\+16%|\+25%/i.test(`${compactAct.when} ${compactAct.notWhen}`), false,
        `F3 (${loc}): v2 /compact help leaked roguelite rules: ${compactAct.when}`);
      assert.match(compactAct.when, /\+30/, `R2-F2 (${loc}): v2 /compact help must state +30 pp matching rules.js: ${compactAct.when}`);
      assert.match(handoffAct.when, /32k/, `F3 (${loc}): v2 /handoff help must state 32k: ${handoffAct.when}`);
      assert.equal(/42k/.test(handoffAct.when), false, `F3 (${loc}): v2 /handoff help must not state 42k: ${handoffAct.when}`);
      assert.equal(/Repo Health|Здоровь\S* репо|−6%|-6%/i.test(`${subagentAct.when} ${subagentAct.notWhen}`), false,
        `F3 (${loc}): v2 subagent help leaked Repo Health: ${subagentAct.notWhen}`);
    }
    // roguelite_v1 keeps legacy learn_* copy
    jumpRogueliteStage(api, 1, 8);
    const v1State = api.state();
    const v1Handoff = getViewModel(v1State, 'en').actions.all.find((a) => a.id === 'handoff');
    const v1Compact = getViewModel(v1State, 'en').actions.all.find((a) => a.id === 'compact');
    assert.match(v1Handoff.when, /42k/, 'F3: roguelite_v1 /handoff keeps 42k');
    assert.match(v1Compact.when, /Repo Health/, 'F3: roguelite_v1 /compact keeps Repo Health');
  }

  // F4: Stage 10 late-Wizard route keeps wizard in focused row after /to-tickets
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 9); // Stage 10 Practice, seed 1000
    assert.equal(api.step('subagent'), true);
    assert.equal(api.step('wait-what'), true);
    assert.equal(api.step('research'), true);
    assert.equal(api.step('questionnaire'), true);
    assert.equal(api.step('wayfinder'), true);
    assert.equal(api.step('clear'), true);
    const openBranches1 = api.legalActions().map((a) => a.id).filter((id) => id.startsWith('wayfinder_pick_'));
    assert.equal(api.step(openBranches1[0]), true);
    assert.equal(api.step('clear'), true);
    const openBranches2 = api.legalActions().map((a) => a.id).filter((id) => id.startsWith('wayfinder_pick_'));
    assert.equal(api.step(openBranches2[0]), true);
    assert.equal(api.step('handoff'), true);
    assert.equal(api.step('prototype'), true);
    assert.equal(api.step('handoff'), true);
    assert.equal(api.step('to-spec'), true);
    assert.equal(api.step('to-tickets'), true);
    const stLateWiz = api.state();
    assert.equal(stLateWiz.mission.ticketsDone, true);
    assert.equal(stLateWiz.mission.wizardDone, false);
    const focus = RULES_MOD.selectFocusedTable(stLateWiz);
    assert.ok(focus.focusIds.includes('wizard'), `F4: wizard must remain in focused row after /to-tickets, got ${focus.focusIds.join(',')}`);
    // Even if in Risk Zone (>100k), wizard still stays in focused row
    stLateWiz.contextK = 112;
    const focusRisk = RULES_MOD.selectFocusedTable(stLateWiz);
    assert.ok(focusRisk.focusIds.includes('wizard'), `F4: wizard must remain in focused row even in Risk Zone, got ${focusRisk.focusIds.join(',')}`);
  }

  // F5a: Stage 4 precise glossary + double_review intercept records intercept & reports both glossary + guardrail
  {
    const { api } = loadKernel();
    let verifiedCombinedClean = false;
    for (let seed = 1; seed <= 40 && !verifiedCombinedClean; seed += 1) {
      jumpV2Stage(api, seed, 3); // Stage 4
      const s = api.state();
      s.shelf.retroChips = ['double_review'];
      s.shelf.retroChipMeta = { double_review: { stageNum: 3 } };
      s.mission.uiFog = false;
      s.mission.prototyped = true;
      s.mission.prototypeReturned = true;
      s.mission.noisySpec = true;
      s.stack = [];
      s.contextK = 0;
      api.restore(s);
      api.step('grill');
      api.step('glossary_precise');
      api.step('to-spec');
      api.step('to-tickets');
      api.step('clear');
      const snap = api.snapshot();

      // Compare without double_review: does an independent defect fire?
      const noGuard = JSON.parse(JSON.stringify(snap));
      noGuard.shelf.retroChips = [];
      api.restore(noGuard);
      api.step('implement');
      const wouldBounceWithoutGuard = Boolean(api.state().mission.pendingReviewChoice);

      api.restore(snap);
      api.step('implement');
      const withGuard = api.state();
      if (wouldBounceWithoutGuard && !withGuard.mission.pendingReviewChoice) {
        assert.equal(withGuard.trail.guardrailIntercepts, 1, 'F5a: double_review intercept must increment guardrailIntercepts');
        assert.equal(withGuard.trail.guardrailInterceptCounts.double_review, 1, 'F5a: double_review intercept count must be 1');
        const msgEn = getViewModel(withGuard, 'en').feedback.consequence;
        const msgRu = getViewModel(withGuard, 'ru').feedback.consequence;
        assert.match(msgEn, /GLOSSARY\.md/, `F5a EN must keep glossary pass: ${msgEn}`);
        assert.match(msgEn, /CODING_STANDARDS\.md/, `F5a EN must report double_review intercept: ${msgEn}`);
        assert.match(msgRu, /GLOSSARY\.md/, `F5a RU must keep glossary pass: ${msgRu}`);
        assert.match(msgRu, /CODING_STANDARDS\.md/, `F5a RU must report double_review intercept: ${msgRu}`);

        // R2-F3: Same pre-choice snapshot with vague wording also records the double_review intercept and shows it in the 1h glossary modal
        const vagueSnap = JSON.parse(JSON.stringify(snap));
        vagueSnap.shelf.glossaryWording = 'vague';
        api.restore(vagueSnap);
        api.step('implement');
        const withVagueGuard = api.state();
        assert.ok(withVagueGuard.mission.pendingReviewChoice, 'R2-F3: vague wording must still open 1h glossary finding');
        assert.equal(withVagueGuard.mission.pendingReviewChoice.fixHours, 1, 'R2-F3: glossary-only finding with intercepted independent defect costs 1h');
        assert.equal(withVagueGuard.trail.guardrailIntercepts, 1, 'R2-F3: vague wording must still record double_review intercept');
        assert.equal(withVagueGuard.trail.guardrailInterceptCounts.double_review, 1, 'R2-F3: vague wording must increment double_review count');
        const vagueTextEn = getViewModel(withVagueGuard, 'en').mission.pendingReviewChoice.text;
        const vagueTextRu = getViewModel(withVagueGuard, 'ru').mission.pendingReviewChoice.text;
        assert.match(vagueTextEn, /GLOSSARY\.md/, `R2-F3 EN must include glossary mismatch: ${vagueTextEn}`);
        assert.match(vagueTextEn, /CODING_STANDARDS\.md/, `R2-F3 EN must include double_review attribution: ${vagueTextEn}`);
        assert.equal(/build passed cleanly/i.test(vagueTextEn), false, `R3-F4 EN must not claim clean build during glossary failure: ${vagueTextEn}`);
        assert.match(vagueTextRu, /GLOSSARY\.md/, `R2-F3 RU must include glossary mismatch: ${vagueTextRu}`);
        assert.match(vagueTextRu, /CODING_STANDARDS\.md/, `R2-F3 RU must include double_review attribution: ${vagueTextRu}`);
        assert.equal(/сборка прошла чисто/i.test(vagueTextRu), false, `R3-F4 RU must not claim clean build during glossary failure: ${vagueTextRu}`);

        verifiedCombinedClean = true;
      }
    }
    assert.equal(verifiedCombinedClean, true, 'F5a: must reproduce precise glossary + double_review intercept');
  }

  // F5b: Stage 4 vague glossary + independent Noisy Spec + spec_fanout discount -> consistent 1h + 1h = 2h report naming tests/contract.spec.ts
  {
    const { api } = loadKernel();
    let verifiedCombinedCut = false;
    for (let seed = 1; seed <= 40 && !verifiedCombinedCut; seed += 1) {
      jumpV2Stage(api, seed, 3); // Stage 4
      const s = api.state();
      s.shelf.retroChips = ['spec_fanout'];
      s.shelf.retroChipMeta = { spec_fanout: { stageNum: 3 } };
      s.mission.uiFog = false;
      s.mission.prototyped = true;
      s.mission.prototypeReturned = true;
      s.mission.noisySpec = true;
      s.stack = [];
      s.contextK = 0;
      api.restore(s);
      api.step('grill');
      api.step('glossary_vague');
      api.step('to-spec');
      api.step('to-tickets');
      api.step('clear');
      api.step('implement');
      const after = api.state();
      if (after.mission.pendingReviewChoice && after.mission.pendingReviewChoice.titleKey === 'review_defect_combined_title') {
        assert.equal(after.mission.pendingReviewChoice.fixHours, 2, 'F5b: combined fix with spec_fanout discount must be 2h');
        const txtEn = getViewModel(after, 'en').mission.pendingReviewChoice.text;
        const txtRu = getViewModel(after, 'ru').mission.pendingReviewChoice.text;
        assert.match(txtEn, /tests\/contract\.spec\.ts/, `F5b EN must cite tests/contract.spec.ts: ${txtEn}`);
        assert.match(txtEn, /2h → 1\u00a0h|2h → 1 h|2h → 1h/, `F5b EN must show 2h -> 1h cut: ${txtEn}`);
        assert.match(txtRu, /tests\/contract\.spec\.ts/, `F5b RU must cite tests/contract.spec.ts: ${txtRu}`);
        assert.match(txtRu, /2\u00a0ч → 1\u00a0ч/, `F5b RU must show 2ч -> 1ч cut: ${txtRu}`);
        verifiedCombinedCut = true;
      }
    }
    assert.equal(verifiedCombinedCut, true, 'F5b: must reproduce vague glossary + independent defect with spec_fanout cut');
  }

  // F6: D4 subagent pre-check must NOT appear before /implement-spec unlocks (Stage 4 vs Stage 9)
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 3); // Stage 4
    const s4 = api.state();
    s4.mission.uiFog = false;
    s4.mission.prototyped = true;
    s4.mission.prototypeReturned = true;
    s4.mission.noisySpec = true;
    s4.mission.grilled = true;
    s4.mission.specDone = true;
    s4.mission.ticketsDone = true;
    s4.stack = [];
    s4.contextK = 0;
    api.restore(s4);
    assert.equal(RULES_MOD.canNightSubagentPrecheck(api.state()), false, 'F6: Stage 4 must NOT allow Night Shift D4 pre-check');
    assert.equal(RULES_MOD.selectFocusedTable(api.state()).focusIds.includes('subagent'), false, 'F6: Stage 4 focused row must NOT surface subagent pre-check');
    const sub4 = getViewModel(api.state(), 'en').actions.all.find((a) => a.id === 'subagent');
    assert.notEqual(sub4.focusLabel, en.act_subagent_night_focus, 'F6: Stage 4 subagent must NOT use Night Shift pre-check label');

    // Stage 9 in the same noisy night state DOES allow D4 pre-check
    jumpV2Stage(api, 1000, 8); // Stage 9
    const s9 = api.state();
    s9.mission.jargonFog = false;
    s9.mission.jargonCleared = true;
    s9.mission.noisySpec = true;
    s9.mission.grilled = true;
    s9.mission.specDone = true;
    s9.mission.ticketsDone = true;
    s9.stack = [];
    s9.contextK = 0;
    api.restore(s9);
    assert.equal(RULES_MOD.canNightSubagentPrecheck(api.state()), true, 'F6: Stage 9 must allow Night Shift D4 pre-check');
    assert.equal(RULES_MOD.selectFocusedTable(api.state()).focusIds.includes('subagent'), true, 'F6: Stage 9 focused row must surface subagent pre-check');
  }

  // F7: Frozen SCENARIO_POOL keeps original lena-pitch-offrepo text while Campaign Stage 5 uses v2 override keys
  {
    const sc = SCENARIO_POOL.find((x) => x.id === 'lena-pitch-offrepo');
    assert.ok(sc, 'lena-pitch-offrepo must exist in SCENARIO_POOL');
    assert.match(sc.missionText, /разведай рынок/, 'F7: frozen SCENARIO_POOL lena-pitch-offrepo keeps original missionText');
    assert.match(en['sc_lena-pitch-offrepo_mission'], /research the market/, 'F7: shared EN key keeps original text');
    assert.match(ru['sc_lena-pitch-offrepo_mission'], /разведай рынок/, 'F7: shared RU key keeps original text');
    const { api } = loadKernel();
    jumpV2Stage(api, 7, 4); // Campaign Stage 5
    assert.equal(api.state().mission.intro.textKey, 'sc_lena-pitch-offrepo_v2_mission');
    assert.equal(api.state().mission.intro.barkKey, 'sc_lena-pitch-offrepo_v2_bark');
  }

  // R2-F4: Pre-fix v5 save payload hydrates Stage 5 v2 override keys in future queue and renders combined review text with no literal {indHours}
  {
    const { api } = loadKernel();
    startCampaign(api,7,{campaignVersion:2});
    const savedState = api.snapshot();
    // Simulate pre-fix v5 save: Stage 5 in future queue still has shared sc_lena-pitch-offrepo_mission/bark keys
    const s5Future = savedState.future.find((f) => f && f.scenarioId === 'lena-pitch-offrepo');
    assert.ok(s5Future, 'Campaign future queue must contain Stage 5 lena-pitch-offrepo');
    s5Future.intro.textKey = 'sc_lena-pitch-offrepo_mission';
    s5Future.intro.barkKey = 'sc_lena-pitch-offrepo_bark';
    // Simulate pre-fix v5 pending combined review without indHours param
    savedState.mission.pendingReviewChoice = {
      id: 'review_defect_spec',
      vector: 'Spec',
      titleKey: 'review_defect_combined_title',
      speaker: 'matt',
      emotion: 'skeptic',
      textKey: 'review_defect_combined_text',
      textParams: { hours: { unit: 'hour', n: 3 }, conflict: 'cart.reload.test.ts' },
      barkKey: 'review_defect_combined_bark',
      fixHours: 3,
      sourceAction: 'implement',
      sourceMeta: {},
    };
    const migrated = RULES_MOD.migrateSavedCampaign({ version: 5, state: savedState, levelEntrySnapshot: savedState }, {forPlay:false});
    assert.ok(migrated && migrated.state, 'R2-F4: v5 save must migrate cleanly');
    const hydratedS5 = migrated.state.future.find((f) => f && f.scenarioId === 'lena-pitch-offrepo');
    assert.equal(hydratedS5.intro.textKey, 'sc_lena-pitch-offrepo_v2_mission', 'R2-F4: v5 hydration must apply Stage 5 v2 mission override');
    assert.equal(hydratedS5.intro.barkKey, 'sc_lena-pitch-offrepo_v2_bark', 'R2-F4: v5 hydration must apply Stage 5 v2 bark override');
    const vmMigEn = getViewModel(migrated.state, 'en');
    const vmMigRu = getViewModel(migrated.state, 'ru');
    assert.equal(vmMigEn.mission.pendingReviewChoice.text.includes('{indHours}'), false, `R2-F4 EN must not leak {indHours}: ${vmMigEn.mission.pendingReviewChoice.text}`);
    assert.equal(vmMigRu.mission.pendingReviewChoice.text.includes('{indHours}'), false, `R2-F4 RU must not leak {indHours}: ${vmMigRu.mission.pendingReviewChoice.text}`);
    assert.match(vmMigEn.mission.pendingReviewChoice.text, /\(2h\)/);
    assert.match(vmMigRu.mission.pendingReviewChoice.text, /\(2\u00a0ч\)/);
  }
});

function releaseOpening(seed) {
  const { api } = loadKernel();
  startCampaign(api, seed, { campaignVersion: 2 });
  const path = JSON.parse(readFileSync(new URL('../fixtures/path-v2.json', import.meta.url), 'utf8'));
  for (const id of path.trace.slice(0, 16)) assert.ok(api.step(id), id);
  assert.equal(api.state().mission.num, 4);
  for (const id of ['handoff', 'prototype', 'handoff', 'grill', 'glossary_precise']) assert.ok(api.step(id), id);
  return api;
}

function assertDeadlineHint(api) {
  const state = api.state();
  assert.equal(GAME_RULES.recommendAction(state), null);
  for (const locale of ['ru', 'en']) {
    for (const level of [1, 2]) {
      const hint = requestHint(state, locale, { level, record: true });
      assert.equal(hint.actionId, null);
      assert.equal(hint.remainingHours, 1);
      assert.equal(hint.requiredHours, 2);
      assert.match(hint.text, locale === 'ru' ? /Повтори этап 4/ : /Retry stage 4/);
      assert.equal(hint.canRevealDirect, false);
    }
  }
  assert.equal(state.directHintsUsed, api.state().directHintsUsed);
}

test('Release 01–05 · seed 1, serial deadline before and after pre-commit, accurate repeat-plan debrief', () => {
  const api = releaseOpening(1);
  for (const id of ['to-spec', 'to-tickets', 'to-spec', 'subagent', 'clear', 'implement']) assert.ok(api.step(id), id);
  assert.equal(api.state().hoursLeft, 2);
  assert.equal(requestHint(api.state(), 'en').actionId, 'clear');
  assert.ok(api.step('to-spec'));
  assertDeadlineHint(api);
  const snapshot = api.snapshot();
  assert.ok(api.step('implement'));
  assert.equal(api.state().lastNotice, 'tddSeamsIntercepted');
  assert.equal(api.state().trail.bestSaving.origin, 3);
  assert.equal(api.state().trail.bestSaving.hours, 1);
  assert.equal(api.state().trail.bestSaving.tokens, RULES_MOD.tokenCost(snapshot, 'implement'));
  assertDeadlineHint(api);
  assert.ok(api.step('implement'));
  assert.equal(api.status(), 'lost');
  for (const locale of ['ru', 'en']) {
    const state = api.state();
    const entries = getViewModel(state, locale).debrief.entries;
    assert.ok(entries.every(e => e.ok || e.recCmd !== e.actionCmd));
    assert.equal(entries.at(-1).recCmd, '');
    assert.doesNotMatch(entries.find(e => e.notice === 'ticketsDone').consequence, /implement-spec/);
    assert.equal(CODEX_MOD.buildTomorrowPlan(state, locale).topPattern, 'repeat_plan');
  }
  snapshot.shelf.retroChips = [];
  api.restore(snapshot);
  assertDeadlineHint(api);
});

test('Release 01 · seed 400302, forced review and the next window agree on a lost deadline', () => {
  const api = releaseOpening(400302);
  for (const id of ['to-tickets', 'to-spec', 'to-tickets', 'clear', 'implement']) assert.ok(api.step(id), id);
  const s = api.state();
  assert.ok(getViewModel(s, 'en').mission.pendingReviewChoice.fixCausesDeadlineLoss);
  assert.equal(requestHint(s, 'en').requiredHours, 4);
  assert.ok(api.step('review_fix'));
  assertDeadlineHint(api);
});

test('Release 10 · focused slots survive phase changes, including restore and shrinking hands', () => {
  const { api } = loadKernel();
  const { seed, trace } = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url), 'utf8'));
  api.reset(seed);
  let transitions = 0;
  for (const action of trace) {
    const before = api.snapshot();
    assert.ok(api.step(action), action);
    const after = api.snapshot();
    if (before.stage !== after.stage || after.mission.retroWindow || api.status() !== 'playing') continue;
    const slots = after.handSlots;
    assert.equal(new Set(slots).size, slots.length);
    before.handSlots.forEach((id, i) => {
      if (i < slots.length && slots.includes(id)) assert.equal(slots[i], id);
    });
    if (before.handSlots.join() !== slots.join()) transitions++;
    api.restore(after);
    assert.deepEqual(api.state().handSlots, slots);
  }
  assert.ok(transitions > 10);
  assert.equal(api.status(), 'won');
});

test('Release Tier 2 · stage 9 brief and repository reflect the applied guardrail and actual ticket count', () => {
  const state = GAME_RULES.makeLevelState(11, 8, { rand: () => 0.5 });
  assert.equal(state.mission.num, 9);
  state.mission.jargonCleared = true;
  state.mission.trailEffects = [{ id: 'fresh-glossary-start' }];
  Object.assign(state.shelf, { tickets: true, ticketsTotal: 2, ticketsDoneCount: 2 });
  for (const loc of ['ru', 'en']) {
    const pack = JSON.parse(readFileSync(new URL(`../../public/play/i18n/${loc}.json`, import.meta.url), 'utf8'));
    assert.equal(getViewModel(state, loc).mission.intro.text, pack.jargonHandled);
    const tickets = RULES_MOD.getShelfItems(state, loc).find(item => item.id === 'tickets');
    assert.equal(tickets.status, 'done');
    assert.equal(tickets.preview.match(/\[x\]/g)?.length, 2);
    assert.doesNotMatch(tickets.preview, /\[ \]/);
  }
});

test('Interactive guide follows the real campaign and waits for a resolved coupon review', () => {
  const { seed, trace } = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url)));
  for (const wording of ['glossary_precise', 'glossary_vague']) {
    const { kernel, api } = loadKernel();
    api.reset(seed);
    const routes = new Set();
    for (const [i, id] of trace.entries()) {
      const before = JSON.stringify(kernel.S);
      const route = currentRoute(getViewModel(kernel.S, 'ru'), kernel.S);
      assert.equal(JSON.stringify(kernel.S), before);
      if (route) {
        routes.add(route.id);
        assert.ok(route.nodes.length <= 5);
        if (i === trace.indexOf('to-tickets',15) + 1) {
          assert.deepEqual(route.files, ['GLOSSARY.md', 'SPEC.md', 'TICKETS']);
          assert.equal(route.nodes.find(n => !n.done).name, 'Build');
        }
      }
      assert.ok(api.step(id === 'glossary_precise' ? wording : id === 'to-spec' && wording === 'glossary_vague' && api.state().mission.num === 4 ? {id,target:'rule'} : id));
      const credits = confirmations(kernel.S.runLog);
      if (i === 4) assert.equal(credits.length, 0);
      if (i === 5) assert.deepEqual(credits.map(e => e.id), ['clear', 'grill']);
      if (i === trace.indexOf('prototype') + 1) assert.deepEqual(credits, [{ id: 'handoff', stage: 4, solo: true }]);
      if (i !== trace.indexOf('implement',15)) continue;
      assert.equal(couponReview(kernel.S.runLog, 4), null);
      if (wording === 'glossary_precise') {
        assert.equal(kernel.S.shelf.ticketsDoneCount, 1);
        assert.ok(credits.some(e => e.id === 'grill'));
      } else {
        assert.equal(kernel.S.shelf.ticketsDoneCount, 0);
        assert.equal(credits.length, 0);
        assert.ok(api.step('review_fix'));
        assert.deepEqual(couponReview(kernel.S.runLog, 4), { stage: 4, hours: 1 });
        assert.deepEqual(confirmations(kernel.S.runLog).map(e => e.id), ['clear']);
        assert.ok(api.step('clear'));
        assert.ok(api.step('implement'));
        if (kernel.S.mission.retroWindow) assert.ok(api.step('retro-a'));
        const result = getViewModel(kernel.S, 'ru').lastStageDebrief;
        assert.equal(result.stageNum, 4);
        assert.equal(result.couponVerified, false, 'A paid fix must not trigger the coffee exchange');
        break;
      }
    }
    if (wording === 'glossary_precise') {
      assert.deepEqual([...routes].sort(), ['bug', 'epic', 'multi', 'off_repo', 'single']);
      assert.equal(currentRoute(getViewModel(kernel.S, 'en'), kernel.S), null);
    }
  }
});

test('Interactive guide deduplicates stage evidence, distinguishes direct help and fences resets', () => {
  const profile = (generation, applied, solo) => ({ generation, skills: { clear: { applied, solo } } });
  const merged = mergeMastery(3, null, {}, profile(2, [9], [9]), profile(3, [1,2,2], [2]),
    profile(3, ['3', 4, 11], [4, 8]), profile(3, {}, 'corrupt'));
  assert.deepEqual(merged.skills.clear, { applied: [1,2,4], solo: [2,4] });
  const event = (action, notice) => ({ action, notice, stageNum: 4, ok: true, usedDirectHint: false });
  const clear = event('clear', 'clearClean');
  const log = [event('to-tickets', 'ticketsDone'), clear, event('implement', 'ticketDoneMoreLeft')];
  clear.usedDirectHint = true;
  assert.deepEqual(confirmations(log), [{ id: 'clear', stage: 4, solo: false }]);
  clear.rolledBack = true;
  assert.deepEqual(confirmations(log), []);
});

test('Skill comics have complete bilingual panels, existing portraits and real Codex links', () => {
  for (const locale of ['en', 'ru']) {
    const copy = getLocalePack(locale).lessons;
    const { cards } = CODEX_MOD.getCodex(locale);
    assert.deepEqual(Object.keys(copy), Object.keys(lessons));
    assert.equal(cards.filter(card => lessonForCard(card.id)).length, 13);
    for (const [id, portraits] of Object.entries(lessons)) {
      assert.equal(portraits.length, 3);
      assert.ok(cards.some(c => lessonForCard(c.id) === (id === 'coupon' ? 'grill' : id)));
      for (const field of ['title', 'template', 'rule', 'tag0', 'tag1', 'tag2', 'line0', 'line1', 'line2']) {
        assert.ok(copy[id][field]?.trim(), `${locale} ${id} ${field}`);
      }
      assert.match(copy[id].template, /\[[^\]]+\]/);
      const example = id === 'coupon' ? copy[id].prompt
        : CODEX_MOD.toBareAgentPrompt(cards.find(card => card.id === id).promptExample);
      assert.ok(example.length > 50 && !example.includes('['), `${locale} ${id} example`);
      if (id === 'coupon') {
        for (const detail of ['WELCOME10', 'SAVE20', '100', '200', '800']) assert.ok(example.includes(detail));
      }
      if (id === 'implement') assert.match(example, /#42.*cityId/);
      if (id === 'compact') assert.match(example, /replies\.csv/);
      for (const face of portraits) {
        assert.ok(existsSync(new URL(`../../public/play/assets/characters/${face}.webp`, import.meta.url)));
      }
    }
  }
});

test('Skill comic suggestions follow the log, skip rollbacks and do not reveal a pending decision', () => {
  const entry = { stageNum: 3, ok: false, action: 'clear', notice: 'clearWipedRedTest' };
  assert.equal(lessonReview([{ ...entry, rolledBack: true }]), null);
  assert.equal(lessonReview([{ ...entry, notice: 'unknown' }]), null);
  assert.equal(lessonReview([entry], 4), null);
  assert.equal(lessonReview([entry]).id, 'diagnose');
  assert.equal(lessonReview([entry, entry]).id, 'retro');
  assert.equal(lessonReview([entry, { ...entry, stageNum: 4 }]).id, 'diagnose');
  const conflict = { action: 'implement-spec', ok: true, stageNum: 4, consequence: { key: 'review_defect_d4_conflict_text' } };
  assert.equal(lessonReview([conflict]), null);
  assert.equal(lessonReview([conflict, { stageNum: 4, action: 'review_fix', ok: true }]).id, 'implement-spec');
  const { seed, trace } = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url)));
  for (const choice of ['glossary_precise', 'glossary_vague']) {
    const { api, kernel } = loadKernel();
    api.reset(seed);
    for (const id of trace.slice(0,trace.indexOf('implement',15) + 1)) {
      assert.equal(couponAvailable(kernel.S), false);
      assert.ok(api.step(id === 'glossary_precise' ? choice : id === 'to-spec' && choice === 'glossary_vague' && api.state().mission.num === 4 ? {id,target:'rule'} : id));
    }
    if (choice === 'glossary_vague') {
      assert.equal(couponAvailable(kernel.S), false);
      assert.ok(api.step('review_fix'));
      assert.equal(lessonReview(kernel.S.runLog).id, 'coupon');
    }
    assert.equal(couponAvailable(kernel.S), true);
  }
});

test('G1.01 new Ship Week and simulations select campaign rules, explicit replay of unversioned snapshots keeps v2', () => {
  const { api } = loadKernel();
  api.reset(11);
  const state = api.snapshot();
  assert.equal(getViewModel(state, 'en').policy.id, 'ship_week_v3');
  const sim = api.state();
  const spec=GAME_RULES.env.task({difficulty:2},()=>4/97);
  assert.equal(spec.campaignVersion,3);
  GAME_RULES.env.setup(sim,{spec});
  assert.equal(observe(sim).policy.id, 'ship_week_v3');
  const old=api.snapshot();
  GAME_RULES.env.setup(old,{spec:{tier:spec.tier,offset:spec.offset}});
  assert.equal(observe(old).policy.id,'ship_week_v2');
  assert.equal(old.project,undefined);
  startCampaign(api, 11, { campaignVersion: 2 });
  const entry = api.snapshot();
  delete entry.campaignVersion;
  api.restore(entry);
  assert.ok(api.step('setup'));
  const saved = GAME_RULES.migrateSavedCampaign({ version:5, state:api.snapshot(), levelEntrySnapshot:entry }, {forPlay:false});
  for (const snapshot of [saved.state, saved.levelEntrySnapshot]) {
    api.restore(snapshot);
    assert.equal(observe(api.state()).policy.id, 'ship_week_v2');
    assert.equal(api.state().hoursLeft, snapshot.hoursLeft);
  }
  assert.ok(api.step('setup'));
  assert.equal(api.state().hoursLeft, saved.state.hoursLeft);
  assert.equal(api.state()._rng, saved.state._rng);
});

test('G1.01 Shift is a phase, scene time stays fixed while work and rework spend the budget', () => {
  const { api } = loadKernel();
  api.reset(11);
  const start = api.snapshot();
  assert.deepEqual(Array.from([start.mission, ...start.future], m => m.hoursBudget), [12,7,6,13,5,9,8,8,12,19]);
  const before = getViewModel(start, 'ru');
  const setup = api.legalActions().find(a => a.id === 'setup');
  assert.equal(setup.forecast.hoursAfter, 11);
  assert.deepEqual(observe(start).legalMeta.setup.forecast, structuredClone(setup.forecast));
  assert.ok(api.step('setup'));
  assert.equal(getViewModel(api.state(), 'ru').campaign.day, before.campaign.day);
  assert.equal(api.state().hoursLeft, setup.forecast.hoursAfter);
  assert.equal(api.state().runLog.at(-1).spentHours, 1);
  const friday = start.future.at(-1);
  api.restore({...start, mission:friday, stage:9, hoursLeft:19, hoursLimit:19});
  for (const lang of ['ru','en']) {
    const view = getViewModel(api.state(),lang);
    assert.match(view.campaign.day,/16:00.*18:00/);
    assert.equal(view.resources.hoursLeft,19);
  }
});

test('G1.02 A versioned checkout decision survives a fresh session, stage change and reload', () => {
  const { api } = loadKernel();
  api.reset(1000);
  const project = lang => getViewModel(api.state(), lang).project;
  const brief = project('ru').materials[0];
  assert.equal(brief.author, 'lena');
  assert.equal(brief.status, 'proposed');
  for (const id of ['setup','grill','to-spec','to-tickets','clear']) assert.ok(api.step(id),id);
  assert.equal(api.state().contextK, 0);
  const decision = project('en').materials.find(x => x.name === 'ADR-001');
  assert.equal(decision.status, 'agreed');
  assert.equal(decision.source, brief.id);
  assert.equal(decision.author,'lena');
  for (const id of ['implement','clear','implement']) assert.ok(api.step(id),id);
  const checkpoint = GAME_RULES.migrateSavedCampaign({ version:5, state:api.snapshot() });
  api.restore(checkpoint.state);
  assert.equal(api.state().mission.num,2);
  const restored = project('ru').materials.find(x => x.id === decision.id);
  assert.equal(restored.version,1);
  assert.notEqual(restored.detail,decision.detail);
  assert.ok(project('en').materials.some(x => x.status === 'verified' && x.checks.length));
});

function projectDiagnosis() {
  const { api } = loadKernel();
  api.reset(1000);
  for (const id of ['setup','grill','to-spec','to-tickets','clear','implement','clear','implement','triage','implement','clear','implement']) {
    assert.equal(api.legalActions().some(a => a.id === 'subagent'),false);
    assert.ok(api.step(id),id);
  }
  return api;
}

test('G1.03 A 56k linked source is paid for once, on direct use or by a 4k report', () => {
  const api = projectDiagnosis();
  const original = api.snapshot();
  assert.equal(original.contextK,30);
  const action = id => api.legalActions().find(a => a.id === id);
  assert.equal(action('diagnose').forecast.nextK,114);
  assert.equal(action('diagnose').forecast.hoursAfterRework,2);
  assert.equal(action('diagnose').forecast.reviewRisk,46);
  assert.ok(api.step('diagnose'));
  assert.equal(api.state().contextK,114);
  assert.equal(api.state().hoursLeft,4);
  api.restore(original);
  const job = action('subagent');
  assert.equal(job.forecast.nextK,34);
  assert.equal(job.forecast.hours,1);
  assert.ok(api.step(job));
  assert.equal(api.state().contextK,34);
  assert.equal(action('subagent'),undefined);
  assert.equal(action('diagnose').forecast.nextK,62);
  assert.equal(action('diagnose').forecast.reviewRisk,0);
  assert.ok(api.step('diagnose'));
  assert.equal(api.state().hoursLeft,3);
  assert.equal(api.state().contextK,62);
  assert.equal(api.state().mission.retroWindow,true);
});

test('G1.03 Selecting an assignment binds source and version, and expired reports cannot replace evidence', () => {
  const api = projectDiagnosis();
  const two = api.snapshot();
  const source = two.mission.sources[0];
  two.mission.sources.push({...source,id:'second-log',tokensK:8});
  api.restore(two);
  const choices = api.legalActions().find(a => a.id === 'subagent').targets;
  assert.equal(choices.length,2);
  assert.equal(api.step({id:'subagent',target:'stale-target'}),false);
  assert.deepEqual(structuredClone(api.snapshot()),structuredClone(two));
  const selected = {id:'subagent',target:choices[1].target};
  assert.ok(api.step(selected));
  const after = api.snapshot();
  assert.equal(after.stack.at(-1).sourceId,'second-log');
  assert.equal(after.runLog.at(-1).target,selected.target);
  const actual=api.legalActions().find(a=>a.id==='diagnose').forecast;
  assert.equal(actual.nextK,118);
  assert.equal(actual.reviewRisk,50);
  assert.equal(actual.hoursAfterRework,1);
  assert.deepEqual(after.runLog.at(-1).forecast.followUp,actual);
  assert.deepEqual(choices[1].forecast.followUp,actual);
  assert.equal(choices[0].forecast.followUp.nextK,70);
  api.restore(two);
  assert.ok(api.step(selected));
  assert.deepEqual(api.snapshot(),after);
  assert.ok(api.step('subagent'));
  const stale = api.snapshot();
  stale.mission.sources[0].version++;
  api.restore(stale);
  assert.equal(api.legalActions().find(a => a.id === 'diagnose').forecast.nextK,122);
  assert.ok(api.step('clear'));
  assert.equal(api.state().contextK,0);
  assert.equal(api.legalActions().find(a => a.id === 'diagnose').forecast.nextK,122);
  assert.equal(api.legalActions().find(a => a.id === 'subagent').targets.length,2);
});

test('G1.03 Both readers can finish the week. Restored v2 replays retain their original action list', () => {
  for (const delegate of [false, true]) {
    const {api} = loadKernel();
    api.reset(1000);
    const actions = [];
    while (api.status() === 'playing' && actions.length < 150) {
      const state = api.state();
      const legal = api.legalActions().filter(a => delegate || a.id !== 'subagent');
      const id = GAME_RULES.chooseOptimalAction(observe(state),legal);
      assert.ok(api.step(id),String(id));
      actions.push(id);
    }
    assert.equal(actions.includes('subagent'),delegate);
    assert.equal(api.status(),'won',actions.join(' '));
  }
  const replay = JSON.parse(readFileSync(new URL('../fixtures/path-v2.json',import.meta.url)));
  const {api} = loadKernel();
  startCampaign(api,replay.seed,{campaignVersion:2});
  for (const id of replay.trace) assert.ok(api.step(id),id);
  assert.equal(api.status(),'won');
});

test('G1.03 A new contract check works on the first try with a 47k summary and expires on graph changes', () => {
  const {api} = loadKernel();
  const {trace,seed} = JSON.parse(readFileSync(new URL('../fixtures/path.json',import.meta.url)));
  api.reset(seed);
  for (const id of trace.slice(0,trace.indexOf('implement-spec'))) assert.ok(api.step(id),id);
  const snapshot = api.snapshot();
  snapshot.stack = [{id:'summary',kind:'compact',compacted:true,noise:true,tokensK:47}];
  snapshot.contextK = 47;
  snapshot.mission.noisySpec = true;
  snapshot.mission.graphVersion = 1;
  api.restore(snapshot);
  const risk = () => api.legalActions().find(a => a.id === 'implement-spec').forecast.reviewRisk;
  assert.equal(risk(),100);
  assert.ok(api.step('subagent'));
  assert.equal(api.state().contextK,51);
  assert.equal(risk(),45);
  const changed = api.snapshot();
  changed.mission.graphVersion++;
  api.restore(changed);
  assert.equal(risk(),100);
});

test('G1.03 A saved report costs only the missing document read and cannot be resold', () => {
  const api = projectDiagnosis();
  const snapshot = api.snapshot();
  const source = snapshot.mission.sources[0];
  snapshot.project.materials.push({
    id:'case/report@1', name:'report.md', location:'repo', author:'helper', stage:3, task:snapshot.mission.scenarioId,
    sourceId:source.id, sourceVersion:1, report:true, detailKey:source.findingKey, tokensK:4,
    version:1, status:'proposed', checks:[], limits:[],
  });
  api.restore(snapshot);
  assert.ok(!api.legalActions().some(a => a.id === 'subagent'));
  assert.ok(api.step('clear'));
  const forecast = api.legalActions().find(a => a.id === 'diagnose').forecast;
  assert.equal(forecast.nextK,62);
  assert.ok(api.step('diagnose'));
  assert.equal(api.state().contextK,62);
  assert.equal(api.state().mission.retroWindow,true);
});

test('G1.01 Finishing the last paid assignment at zero leaves the free stage exit available', () => {
  const api = projectDiagnosis();
  assert.ok(api.step('subagent'));
  for (let i=0;i<3;i++) assert.ok(api.step('wait'));
  assert.ok(api.step('diagnose'));
  assert.equal(api.state().hoursLeft,0);
  assert.equal(api.status(),'playing');
  assert.equal(api.legalActions().find(a => a.id === 'retro_skip').hours,0);
  assert.ok(api.step('retro_skip'));
  assert.equal(api.state().mission.num,4);
  assert.equal(api.state().hoursLeft,13);
});

test('G2.04 Checkout records the opening question and loses interview details only before SPEC.md', () => {
  for (const first of ['activation','color','http']) {
    const {api} = loadKernel();
    api.reset(1000);
    const view = () => getViewModel(api.state(),'en');
    assert.equal(view().mission.ticketsTotal,0);
    if (first === 'activation') assert.ok(api.step('setup'));
    const grill = api.legalActions().find(a => a.id === 'grill');
    assert.ok(grill.targets.some(x => x.target === first));
    const before = api.snapshot();
    assert.ok(api.step({id:'grill',target:first}));
    assert.equal(api.state().hoursLeft,before.hoursLeft - grill.hours);
    assert.equal(api.state().turn,before.turn+1);
    assert.equal(api.state().runLog.at(-1).target,first);
    assert.match(view().project.materials.find(x=>x.name==='GLOSSARY.md').detail,/activ/i);
    if (first !== 'activation') assert.ok(api.step('setup'));
    const ready = api.snapshot();
    assert.ok(api.step('clear'));
    assert.ok(api.state().rolledBack);
    assert.ok(api.step('clear'));
    assert.equal(api.state().mission.grilled,false);
    assert.ok(view().project.materials.some(x=>x.name==='ADR-001'));
    api.restore(ready);
    assert.ok(api.step('to-spec'));
    assert.ok(api.step('clear'));
    assert.equal(api.state().rolledBack,false);
    assert.equal(api.state().contextK,0);
    assert.ok(api.step('to-tickets'));
    assert.ok(api.state().mission.ticketsDone);
  }
});

function checkoutKernel(first='setup') {
  const {api} = loadKernel();
  api.reset(1000);
  for (const id of [first,first==='setup'?'grill':'setup','to-spec','to-tickets']) assert.ok(api.step(id));
  return api;
}

test('G2.05 PAY-102 depends on verified PAY-101. Both manual routes open one PR', () => {
  for (const first of ['setup','grill']) for (const clear of [false,true]) {
    const api = checkoutKernel(first);
    const view = () => getViewModel(api.state(),'en');
    const tracker = name => view().project.materials.findLast(x=>x.name===name);
    assert.equal(tracker('PAY-102').dependsOn,'PAY-101');
    assert.equal(tracker('PAY-101').source,tracker('SPEC.md').id);
    const step = () => {
      const build = api.legalActions().find(a=>a.id==='implement');
      assert.equal(build.forecast.reviewRisk>0, !clear);
      assert.ok(api.step('implement'));
      if (api.state().mission.pendingReviewChoice) assert.ok(api.step('review_fix'));
      assert.equal(api.state().rolledBack,false);
    };
    if (clear) assert.ok(api.step('clear'));
    step();
    assert.equal(tracker('PAY-101').status,'verified');
    assert.equal(tracker('PAY-102').status,'agreed');
    assert.equal(view().mission.ticketsRemaining,1);
    if (clear) assert.ok(api.step('clear'));
    step();
    assert.equal(tracker('PAY-102').status,'verified');
    assert.ok(tracker('PR'));
    assert.equal(api.state().mission.num,2);
    assert.ok(!api.legalActions().some(a=>a.id==='implement-spec'));
  }
});

test('G2.06 Fourteen reports become one new bug, three links and two outstanding questions', () => {
  for (const triageFirst of [true,false]) {
    const api = checkoutKernel();
    for (const id of ['clear','implement','clear','implement']) assert.ok(api.step(id));
    const view = () => getViewModel(api.state(),'en');
    const items = () => view().project.materials.filter(x=>x.stage===2);
    const find = name => items().find(x=>x.name===name);
    assert.equal(find('HOOKS-201').state,'ready-for-agent');
    assert.equal(find('HOOKS-202'),undefined);
    assert.equal(view().mission.ticketsTotal,1);
    if (!triageFirst) for (const id of ['implement','clear']) assert.ok(api.step(id));
    const start = api.snapshot();
    assert.ok(api.step({id:'triage',target:triageFirst?'duplicates':'missing'}));
    assert.equal(api.state().hoursLeft,start.hoursLeft-1);
    assert.equal(api.state().contextK,start.contextK+12);
    assert.ok(!api.legalActions().some(x=>x.id==='triage'));
    if (triageFirst) for (const id of ['implement','clear']) assert.ok(api.step(id));
    assert.equal(find('HOOKS-201').status,'verified');
    assert.equal(find('HOOKS-201').reports.length,3);
    assert.equal(find('HOOKS-202').reports.length,9);
    assert.equal(find('HOOKS-202').state,'ready-for-agent');
    assert.equal(items().filter(x=>x.state==='needs-info').length,2);
    assert.equal(items().filter(x=>x.action==='triage').length,1);
    assert.ok(api.step('implement'));
    assert.equal(find('HOOKS-202').status,'verified');
    assert.equal(api.state().mission.num,3);
  }
});

test('G2.07 Every hypothesis order costs one diagnosis. Keep evidence and regression tests on the branch', () => {
  const api = projectDiagnosis();
  const initial = api.snapshot();
  for (const target of ['auto','race','ids','mail']) {
    api.restore(initial);
    assert.ok(api.step('subagent'));
    const before = api.snapshot();
    assert.ok(api.legalActions().find(a=>a.id==='diagnose').targets.some(t=>t.target===target));
    assert.ok(api.step({id:'diagnose',target}));
    const result = api.snapshot();
    assert.equal(result.turn,before.turn+1);
    assert.equal(result.hoursLeft,before.hoursLeft-2);
    assert.equal(result.runLog.filter(x=>x.action==='diagnose').length,1);
    assert.ok(result.mission.retroWindow);
    assert.ok(api.step('clear'));
    const items = getViewModel(api.state(),'en').project.materials.filter(x=>x.stage===3);
    assert.equal(items.find(x=>x.name==='HOOKS-203').status,'verified');
    assert.ok(items.find(x=>x.name==='regression.test').checks.length>=3);
    assert.equal(items.find(x=>x.name==='diagnosis').first,target);
    assert.equal(items.find(x=>x.name==='diagnosis').reader,'helper');
  }
  api.restore(initial);
  assert.ok(api.step('diagnose'));
  assert.equal(getViewModel(api.state(),'en').project.materials.find(x=>x.name==='diagnosis').reader,'bot');
});

test('G2.07 Genuine review failure waits for a separately priced fix, never a second diagnosis', () => {
  const api = projectDiagnosis();
  const initial = api.snapshot();
  for (let seed=1; seed<=20; seed++) {
    api.restore({...initial,seed});
    assert.ok(api.step({id:'diagnose',target:'ids'}));
    if (!api.state().mission.pendingReviewChoice) continue;
    assert.equal(api.state().mission.bugFixed,false);
    assert.equal(api.legalActions().find(x=>x.id==='review_fix').hours,2);
    assert.ok(!api.legalActions().some(x=>x.id==='diagnose'));
    api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot()}).state);
    assert.ok(api.step('review_fix'));
    assert.equal(api.state().hoursLeft,2);
    assert.equal(api.state().mission.bugFixed,true);
    assert.equal(api.state().runLog.filter(x=>x.action==='diagnose').length,1);
    assert.equal(getViewModel(api.state(),'ru').project.materials.find(x=>x.name==='HOOKS-203').status,'verified');
    return;
  }
  assert.fail('Expected a reproducible review failure in the Risk Zone');
});

test('G2.08 Tuesday guardrails persist and affect the same later premature build only when applicable', () => {
  const api = projectDiagnosis();
  for (const id of ['subagent','diagnose']) assert.ok(api.step(id));
  const diagnosed = api.snapshot();
  for (const [id,decision] of [['retro-a','tdd_seams'],['retro-b','double_review'],['retro_skip','skip']]) {
    api.restore(diagnosed);
    assert.ok(api.step(id));
    api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot()}).state);
    const records = getViewModel(api.state(),'en').project.materials;
    const retro = records.find(x=>x.stage===3 && x.action==='retro');
    assert.equal(retro.choice,decision);
    assert.equal(retro.location,decision==='skip'?'history':'repo');
    const before = api.snapshot();
    assert.ok(api.step('implement'));
    if (decision === 'tdd_seams') {
      assert.equal(api.state().hoursLeft,before.hoursLeft);
      assert.match(getViewModel(api.state(),'en').feedback.consequence,/Tuesday/);
      assert.equal(api.state().trail.lastSaving.origin,3);
      assert.ok(!getViewModel(api.state(),'en').project.materials.some(x=>x.stage===4 && x.name==='branch'));
    } else {
      assert.ok(api.state().hoursLeft<before.hoursLeft);
      assert.doesNotMatch(getViewModel(api.state(),'en').feedback.consequence,/Tuesday/);
    }
  }
});

test('G2.08 CODING_STANDARDS.md reduces independent review risk on the same later change', () => {
  const api = projectDiagnosis();
  for (const id of ['subagent','diagnose']) assert.ok(api.step(id));
  const diagnosed = api.snapshot();
  const risk = id => {
    api.restore(diagnosed);
    for (const action of [id,'handoff','prototype','handoff','grill','glossary_precise','to-spec','to-tickets']) assert.ok(api.step(action),action);
    const state = api.snapshot();
    // Both teams build exactly the same reviewed work in the Risk Zone.
    state.stack.push({kind:'task',tokensK:100-state.contextK,msgKey:'projectBriefLabel'});
    state.contextK=100;
    api.restore(state);
    return api.legalActions().find(a=>a.id==='implement').forecast.reviewRisk;
  };
  assert.equal(risk('retro-a'),risk('retro_skip'));
  assert.ok(risk('retro-b')<risk('retro_skip'));
});

function workshopStage(stage) {
  const { api } = loadKernel();
  api.reset(1000);
  const replay = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url)));
  for (const id of replay.trace) {
    if (api.state().mission.num === stage) break;
    assert.ok(api.step(id),id);
  }
  assert.equal(api.state().mission.num,stage);
  return api;
}

test('G3.09 A direct coupon experiment runs in the Risk Zone without changing live checkout', () => {
  const api = workshopStage(4);
  const before = api.snapshot();
  assert.equal(before.contextK,96);
  const card = api.legalActions().find(a => a.id === 'prototype');
  assert.equal(card.forecast.nextK,111);
  assert.ok(api.step({id:'prototype',target:'compare'}));
  const after = api.state();
  assert.ok(after.ok, after.lastNotice);
  assert.equal(after.hoursLeft,12);
  assert.equal(after.contextK,111);
  assert.ok(after.mission.prototypeReturned);
  const view = getViewModel(after,'ru').project;
  const experiment = view.materials.find(item => item.name === 'proto/cart-coupons');
  assert.equal(experiment.location,'link');
  assert.deepEqual(structuredClone(experiment.examples),{welcome:900,stack:700,replace:800,invalid:800,remove:1000});
  assert.equal(view.materials.at(-1).author,'lena');
  assert.ok(view.scenes.some(scene => scene.id === 'third-coupon'));
  api.restore(before);
  assert.ok(api.step('prototype'));
  const skipped = getViewModel(api.state(),'en').project;
  assert.ok(!skipped.scenes.some(scene => scene.id === 'third-coupon'));
  assert.equal(skipped.materials.find(item => item.name === 'proto/cart-coupons').examples.stack,undefined);
});

test('G3.10 Choosing a smaller return package changes the Stack once and survives restore', () => {
  const api = workshopStage(4);
  const transfer = () => api.legalActions().find(a => a.id === 'handoff');
  const original = api.snapshot();
  assert.equal(transfer().forecast.nextK,32);
  assert.equal(api.step({id:'handoff',target:'missing-model'}),false);
  assert.deepEqual(api.snapshot(),original);
  assert.ok(api.step({id:'handoff',target:'experiment+logs'}));
  assert.equal(api.state().contextK,56);
  assert.equal(api.state().shelf.prototypeBranch,false);
  api.restore(original);
  assert.ok(api.step('handoff'));
  assert.ok(api.step('prototype'));
  assert.equal(api.state().contextK,47);
  const report = transfer().targets.find(o => o.target === 'decision+link');
  assert.equal(report.nextK,10);
  assert.ok(api.step({id:'handoff',target:report.target}));
  const restored = GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot()});
  api.restore(restored.state);
  assert.equal(api.state().contextK,10);
  assert.equal(api.state().hoursLeft,10);
  const item = getViewModel(api.state(),'en').project.materials.at(-1);
  assert.equal(item.name,'handoff.md');
  assert.deepEqual(Array.from(item.parts),['decision','link']);
  assert.equal(item.tokensK,10);
  assert.equal(api.state().runLog.at(-1).forecast.nextK,10);
});

test('G3.10 An explicit ₽800 example disambiguates a general coupon rule. Conflicts stop the build', () => {
  const api = workshopStage(4);
  for (const id of ['handoff','prototype','handoff','grill']) assert.ok(api.step(id));
  const fork = api.snapshot();
  for (const [wording,target,proof] of [
    ['precise','rule','clean'],['vague','evidence','clean'],['vague','rule','mismatch'],
  ]) {
    api.restore(fork);
    assert.ok(api.step('glossary_'+wording));
    assert.ok(api.step({id:'to-spec',target}));
    const spec = getViewModel(api.state(),'en').project.materials.findLast(item => item.name === 'SPEC.md');
    assert.equal(spec.examples.replace,target === 'evidence' ? 800 : undefined);
    assert.equal(spec.invalidPolicy,'keep');
    for (const id of ['to-tickets','clear','implement']) assert.ok(api.step(id),id);
    assert.equal(observe(api.state()).glossaryProofResult,proof);
  }
  api.restore(fork);
  assert.ok(api.step('glossary_precise'));
  assert.ok(api.step({id:'to-spec',target:'stack'}));
  assert.equal(api.legalActions().some(a => a.id === 'implement'),false);
  assert.match(getViewModel(api.state(),'en').mission.pendingGlossaryChoice.prompt,/700.*800/);
  const hours = api.state().hoursLeft;
  assert.ok(api.step('glossary_precise'));
  assert.equal(api.state().hoursLeft,hours);
  assert.ok(api.step('to-tickets'));
  assert.ok(api.state().mission.ticketsDone);
});

test('G3.12 A direct pitch tests revenue before a free delivery. Approval arrives on Thursday', () => {
  const api = workshopStage(5);
  const start = api.snapshot();
  assert.equal(start.contextK,80);
  assert.equal(start.hoursLeft,5);
  const repository = state => state.project.materials.filter(item => ['repo','tracker'].includes(item.location));
  for (const [buyers,revenue] of [[110,88000],[125,100000],[140,112000]]) {
    api.restore(start);
    assert.ok(api.step({id:'grill-me',target:'pilot-'+buyers}));
    assert.ok(api.state().ok,api.state().lastNotice);
    assert.equal(api.state().mission.num,5);
    const draft = getViewModel(api.state(),'en').mission.pitch;
    assert.equal(draft.revenue,revenue);
    assert.equal(api.state().contextK,91);
    assert.equal(api.legalActions().find(a => a.id === 'deliver-plan').hours,0);
    assert.ok(api.step('deliver-plan'));
    assert.equal(api.state().mission.num,6);
    assert.equal(api.state().lastStageDebrief.hoursLeft,4);
    const plan = getViewModel(api.state(),'ru').project.materials.find(x => x.name === 'PILOT');
    assert.equal(plan.status,'proposed');
    assert.equal(plan.revenue,revenue);
    assert.deepEqual(Array.from(api.state().project.materials.find(x => x.id === plan.id).checks),['control','conversion','revenue','renewals']);
    const incoming = repository(api.state()).filter(x => x.stage === 6);
    assert.deepEqual(Array.from(incoming,x => x.name),['AUTH-42']);
    assert.deepEqual(repository(api.state()).filter(x => x.stage <= 5),repository(start));
  }
});

test('G3.12 Clearing the pitch loses chat and reloads the draft once. The last hour permits free delivery', () => {
  const api = workshopStage(5);
  for (const id of ['wait-what','grill-me']) assert.ok(api.step(id));
  assert.equal(api.state().contextK,97);
  assert.ok(api.step('clear'));
  assert.equal(api.legalActions().some(a => a.id === 'deliver-plan'),false);
  const forecast = api.legalActions().find(a => a.id === 'grill-me').forecast;
  assert.equal(forecast.nextK,33);
  assert.ok(api.step('wait'));
  assert.ok(api.step('grill-me'));
  assert.equal(api.state().contextK,33);
  assert.equal(api.state().hoursLeft,0);
  assert.ok(api.step('deliver-plan'));
  assert.equal(api.state().mission.num,6);
  assert.equal(api.state().project.pilot.board,'limited');
});

test('G3.17 Irina answers once after an hour spent in the wizard, waiting or clearing a session', () => {
  const api = workshopStage(8);
  const start = api.snapshot();
  assert.equal(start.hoursLeft,8);
  assert.equal(start.contextK,78);
  assert.equal(api.step({id:'questionnaire',target:'denis'}),false);
  assert.deepEqual(api.snapshot(),start);
  assert.ok(api.step('questionnaire'));
  const pending = api.snapshot();
  assert.equal(pending.contextK,89);
  assert.equal(pending.mission.questionnaireDone,false);
  assert.equal(pending.mission.questionnaire.status,'waiting');
  assert.equal(api.legalActions().some(a => a.id === 'questionnaire'),false);
  for (const id of ['wizard','await-reply','clear']) {
    const saved = GAME_RULES.migrateSavedCampaign({version:5,state:pending});
    api.restore(saved.state);
    for (const locale of ['ru','en']) {
      assert.equal(getViewModel(api.state(),locale).mission.questionnaire.remaining,1);
    }
    assert.ok(api.step(id),id);
    assert.equal(api.state().hoursLeft,6);
    assert.equal(api.state().mission.questionnaireDone,true);
    assert.equal(api.state().mission.wizardDone,id === 'wizard');
    assert.equal(api.legalActions().some(a => a.id === 'await-reply'),false);
    const answers = lang => getViewModel(api.state(),lang).project.materials.filter(item => item.author === 'irina');
    assert.equal(answers('ru').length,1);
    assert.notEqual(answers('ru')[0].detail,answers('en')[0].detail);
    if (id === 'wizard') {
      assert.equal(api.state().contextK,100);
      assert.equal(api.state().shelf.wizardScript,false);
    }
    assert.ok(api.step('wait'));
    assert.equal(answers('en').length,1);
  }
  api.restore(start);
  for (const id of ['wizard','questionnaire','await-reply']) assert.ok(api.step(id));
  assert.equal(api.state().hoursLeft,5);
  assert.ok(api.state().mission.wizardDone && api.state().mission.questionnaireDone);
});

test('G5.11 Cart orchestration waits for the first merge and accepts the same coupon examples as manual work', () => {
  const api = workshopStage(4);
  assert.equal(getViewModel(api.state(),'en').mission.ticketsTotal,0);
  for (const id of ['handoff','prototype','handoff','grill','glossary_precise','to-spec','to-tickets','clear']) assert.ok(api.step(id),id);
  const fork = api.snapshot();
  const action = id => api.legalActions().find(a=>a.id===id);
  const plan = action('implement-spec').forecast;
  assert.equal(plan.hours,2);
  assert.equal(plan.reviewRisk,0);
  assert.equal(action('subagent'),undefined);
  assert.equal(api.step({id:'implement',target:'CART-42'}),false);
  for (const route of [['implement-spec'],['implement','implement']]) {
    api.restore(fork);
    for (const id of route) {
      const {hours,nextK} = action(id).forecast;
      assert.ok(api.step(id));
      const entry = api.state().runLog.at(-1);
      assert.equal(entry.spentHours,hours);
      assert.equal(entry.forecast.nextK,nextK);
      api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot()}).state);
    }
    const journal = getViewModel(api.state(),'en').project;
    const pr = journal.materials.find(item=>item.stage===4 && item.name==='PR');
    assert.equal(pr.examples.replace,800);
    assert.equal(pr.status,'verified');
    const jobs = pr.jobs;
    assert.deepEqual(Array.from(jobs,x=>x.ticket),['CART-41','CART-42']);
    assert.equal(jobs[1].start,jobs[0].end);
    assert.equal(jobs[1].base,jobs[0].merge);
    assert.equal(jobs[0].directory===jobs[1].directory,route.length===2);
    assert.equal(journal.scenes.filter(scene=>scene.id==='cart-order').length,1);
  }
});

test('G5.19 Friday archive remains linked until chosen. Both readers can agree who converts the refund', () => {
  const api = workshopStage(9);
  const initial = api.snapshot();
  assert.equal(initial.contextK,34);
  const view = () => getViewModel(api.state(),'en');
  const offer = id => api.legalActions().find(a=>a.id===id);
  assert.equal(view().mission.ticketsTotal,0);
  assert.match(view().campaign.day,/09:00/);
  assert.ok(view().project.scenes.some(x=>x.id==='next-friday'));
  for (const [reader,conversion] of [['helper','display'],['bot','service'],['helper','raw']]) {
    api.restore(initial);
    assert.ok(api.step('wait-what'));
    assert.equal(offer('grill').forecast.nextK,121);
    assert.equal(offer('subagent').forecast.followUp.nextK,61);
    if (reader==='helper') assert.ok(api.step('subagent'));
    assert.ok(api.step({id:'grill',target:conversion}));
    assert.equal(api.state().contextK,reader==='helper'?61:121);
    assert.equal(offer('subagent'),undefined);
    assert.ok(api.step('to-spec'));
    const spec = view().project.materials.findLast(x=>x.name==='SPEC.md');
    assert.equal(spec.contract.reader,reader);
    assert.equal(spec.contract.convertAt,conversion);
    assert.equal(spec.contract.kopecks,50000);
    assert.equal(spec.contract.rubles,500);
    assert.equal(spec.contract.disputed,conversion==='raw');
    assert.equal(view().mission.ticketsTotal,0);
    assert.equal(api.state().mission.nightSubagentChecked,false);
    if (reader==='bot') {
      assert.ok(offer('to-tickets').forecast.nextK>145);
      assert.ok(api.step('clear'));
      assert.ok(api.step('to-tickets'));
      assert.equal(api.state().mission.ticketsDone,true);
    }
  }
});

function fridayGraph(conversion='display',delegate=true) {
  const api = workshopStage(9);
  for (const id of ['wait-what',...(delegate?['subagent']:[]),{id:'grill',target:conversion},'to-spec',...(delegate?[]:['clear'])]) {
    assert.ok(api.step(id),JSON.stringify(id));
  }
  assert.equal(getViewModel(api.state(),'en').project.materials.some(x=>x.name==='PAY-301'),false);
  assert.ok(api.step('to-tickets'));
  return api;
}

test('G5.20 Only the middle pair overlaps. Both merge orders unlock the same receipt, with a single integration charge', () => {
  const api = fridayGraph();
  const fork = api.snapshot();
  const legal = id=>api.legalActions().find(x=>x.id===id);
  const ready = ()=>Array.from(legal('implement').targets,x=>x.target);
  assert.equal(getViewModel(api.state(),'en').mission.ticketsRemaining,4);
  assert.deepEqual(ready(),['PAY-301']);
  const {forecast} = legal('implement-spec');
  assert.equal(forecast.build.workHours,3);
  assert.equal(forecast.hours,4);
  assert.equal(forecast.nextK,117);
  for (const first of ['PAY-302','PAY-303']) {
    for (const automatic of [false,true]) {
      api.restore(fork);
      if (automatic) {
        assert.ok(api.step({id:'implement-spec',target:first}));
      } else {
        assert.ok(api.step('clear'));
        assert.ok(api.step('implement'));
        assert.deepEqual(ready(),['PAY-302','PAY-303']);
        assert.ok(api.step({id:'implement',target:first}));
        api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot()}).state);
        assert.equal(api.step({id:'implement',target:'PAY-304'}),false);
        assert.ok(api.step('implement'));
        assert.deepEqual(ready(),['PAY-304']);
        assert.ok(api.step('implement'));
      }
      const s = api.state();
      const builds = s.runLog.filter(x=>x.stageNum===9 && x.action.startsWith('implement'));
      assert.equal(builds.reduce((h,e)=>h+e.spentHours,0),4);
      const pr = getViewModel(s,'en').project.materials.find(x=>x.stage===9 && x.name==='PR');
      assert.equal(pr.jobs[1].ticket,first);
      assert.equal(pr.jobs[3].start,automatic?2:3);
      assert.equal(pr.jobs[3].base,pr.jobs[2].merge);
      assert.equal(pr.jobs[1].base===pr.jobs[2].base,automatic);
      assert.equal(pr.contract.rubles,500);
      assert.equal(pr.status,'verified');
    }
  }
});

test('G5.11 An ambiguous coupon example still fails the shared test without clearing the parent', () => {
  const api = workshopStage(4);
  for (const id of ['handoff','prototype','handoff','grill','glossary_vague',{id:'to-spec',target:'rule'},'to-tickets']) assert.ok(api.step(id));
  const plan = api.legalActions().find(x=>x.id==='implement-spec').forecast;
  assert.equal(plan.rework,1);
  assert.ok(api.step('implement-spec'));
  assert.equal(api.state().mission.pendingReviewChoice.fixHours,1);
  assert.ok(api.step('review_fix'));
  if (api.state().mission.retroWindow) assert.ok(api.step('retro_skip'));
  assert.equal(api.state().mission.num,5);
});

test('G5.21 A preflight reads both descriptions at 47k before PAY-301. Only affected contracts expire', () => {
  const api = fridayGraph('raw');
  const offer = id => api.legalActions().find(x=>x.id===id);
  const risk = ()=>offer('implement-spec').forecast.reviewRisk;
  const summary = api.snapshot();
  summary.stack = [{id:'summary',kind:'compact',compacted:true,noise:true,tokensK:47}];
  summary.contextK=47;
  api.restore(summary);
  assert.equal(risk(),100);
  const check = offer('subagent');
  assert.deepEqual(Array.from(check.targets[0].tickets),['PAY-302','PAY-303']);
  assert.equal(check.forecast.nextK,51);
  assert.equal(check.forecast.followUp.reviewRisk,45);
  assert.equal(check.forecast.followUp.hoursAfter,summary.hoursLeft-5);
  assert.equal(offer('implement').target,'PAY-301');
  assert.ok(api.step({id:'subagent',target:check.target}));
  assert.equal(api.state().contextK,51);
  assert.equal(risk(),45);
  assert.equal(api.step('subagent'),false);
  const checked = api.snapshot();
  assert.ok(checked.project.materials.some(item=>item.target===check.target && item.source.endsWith('/SPEC.md@1')));
  checked.mission.graph.nodes.find(n=>n.id==='PAY-304').version=2;
  api.restore(checked);
  assert.equal(offer('subagent'),undefined);
  checked.mission.graph.nodes.find(n=>n.id==='PAY-303').version=2;
  api.restore(checked);
  assert.equal(risk(),100);
  assert.equal(api.step({id:'subagent',target:check.target}),false);
  assert.ok(api.step('subagent'));
  assert.equal(risk(),45);
  api.restore(summary);
  assert.ok(api.step('clear'));
  assert.ok(api.step('implement'));
  assert.ok(offer('subagent'));
  assert.ok(api.step('implement'));
  assert.equal(offer('subagent'),undefined);
  assert.equal(risk(),0);
});

test('G5.21 Local receipt tests can pass while the combined display fails. Fix and prevention are distinct', () => {
  const clean = fridayGraph();
  const large = clean.snapshot();
  large.stack.push({id:'extra',kind:'task',tokensK:10});
  large.contextK += 10;
  clean.restore(large);
  assert.equal(clean.legalActions().find(x=>x.id==='implement-spec').forecast.reviewRisk,0);
  assert.equal(clean.step('subagent'),false);
  assert.ok(clean.step('implement-spec'));
  assert.ok(clean.state().project.scenes.some(scene=>scene.id==='receipt-zeros'));

  const api = fridayGraph('raw');
  const fork = api.snapshot();
  const project = ()=>getViewModel(api.state(),'en').project;
  const action = id=>api.legalActions().find(x=>x.id===id);
  fork.shelf.retroChips = fork.shelf.retroChips.filter(id=>id!=='spec_fanout');
  const protectedFork = structuredClone(fork);
  protectedFork.shelf.retroChips.push('spec_fanout');
  api.restore(protectedFork);
  assert.equal(action('implement-spec').forecast.rework,1);
  assert.ok(api.step('implement-spec'));
  assert.equal(action('review_fix').hours,1);
  api.restore(fork);
  const plan = action('implement-spec').forecast;
  assert.equal(plan.rework,2);
  assert.ok(api.step('implement-spec'));
  assert.equal(api.state().hoursLeft,plan.hoursAfter);
  assert.equal(action('review_fix').hours,plan.rework);
  const failure = project().materials.find(x=>x.name==='refund.test');
  assert.equal(failure.actual,50000);
  assert.equal(failure.expected,500);
  assert.equal(failure.jobs.filter(j=>['PAY-302','PAY-303'].includes(j.ticket) && j.localTest).length,2);
  assert.equal(api.step('subagent'),false);
  assert.equal(project().scenes.some(x=>x.id==='receipt-fixed'),false);
  api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot()}).state);
  assert.ok(api.step('review_fix'));
  assert.equal(api.state().runLog.at(-1).spentHours,plan.rework);
  assert.equal(project().materials.findLast(x=>x.name==='refund.test').actual,500);
  assert.equal(project().scenes.filter(x=>x.id==='receipt-fixed').length,1);
  assert.equal(project().scenes.some(x=>x.id==='receipt-saved'),false);
  let prevented = false;
  for (let seed=1000;seed<1020 && !prevented;seed++) {
    api.restore({...structuredClone(fork),seed});
    const check = action('subagent').forecast;
    assert.ok(api.step('subagent'));
    const forecast = action('implement-spec').forecast;
    assert.equal(forecast.hoursAfterRework,check.followUp.hoursAfterRework);
    assert.ok(api.step('implement-spec'));
    if (api.state().mission.pendingReviewChoice || api.status()==='lost') continue;
    assert.ok(project().scenes.some(x=>x.id==='receipt-saved'));
    assert.equal(project().scenes.some(x=>x.id==='receipt-fixed'),false);
    assert.equal(project().materials.findLast(x=>x.name==='refund.test').actual,500);
    prevented = true;
  }
  assert.ok(prevented);
});

test('G5.21 The no-helper solver budgets graph integration before spending hours on optional clears', () => {
  const {api}=loadKernel();
  api.reset(1011);
  for (let i=0;i<100 && api.status()==='playing' && api.state().mission.num<=9;i++) {
    const legal = api.legalActions().filter(a=>a.id!=='subagent');
    assert.ok(api.step(GAME_RULES.chooseOptimalAction(observe(api.state()),legal)));
  }
  assert.equal(api.state().mission.num,10);
  const friday = api.state().runLog.filter(e=>e.stageNum===9);
  assert.equal(friday.some(e=>e.action==='subagent'),false);
  assert.ok(friday.some(e=>e.action==='implement-spec' || e.action==='implement'));
});

test('G5.21 An unaffordable correction keeps failed evidence and does not invent a verified receipt', () => {
  const api = fridayGraph('raw');
  const limited = api.snapshot();
  limited.hoursLeft = 4;
  api.restore(limited);
  assert.ok(api.step('implement-spec'));
  assert.equal(api.status(),'lost');
  const project = getViewModel(api.state(),'en').project;
  assert.equal(project.materials.findLast(x=>x.name==='refund.test')?.actual,50000);
  assert.equal(project.materials.some(x=>x.stage===9 && x.name==='PR'),false);
  assert.equal(project.scenes.some(x=>x.id==='receipt-fixed'),false);
});

test('G5.20 Repeat scenarios keep their own work and dependencies without copying the receipt story', () => {
  const seen = new Set();
  for (let seed=1001;seed<1065 && seen.size<6;seed++) {
    const {api}=loadKernel();
    startCampaign(api,seed,{campaignRunCount:1,recentScenarios:['cart-oneclick-ui','pay-nightshift-pack']});
    for (let i=0;i<100 && api.status()==='playing' && api.state().mission.num<=9;i++) {
      const m=api.state().mission;
      const legal=api.legalActions();
      if ([4,9].includes(m.num) && !['cart-oneclick-ui','pay-nightshift-pack'].includes(m.scenarioId) &&
        m.ticketsDone && !m.retroWindow && !m.pendingReviewChoice && m.ticketsRemaining===2) {
        const auto = legal.find(x=>x.id==='implement-spec');
        assert.equal(auto.forecast.build?.jobs.length,2,m.scenarioId);
        assert.equal(auto.forecast.build.workHours,m.num===4?2:1);
        assert.equal(legal.find(x=>x.id==='implement').targets.length,m.num===4?1:2);
        if(m.num===4) assert.equal(legal.some(x=>x.id==='subagent'),false);
        seen.add(m.scenarioId);
      }
      assert.ok(api.step(GAME_RULES.chooseOptimalAction(observe(api.state()),legal)));
    }
    assert.equal(api.state().mission.num,10);
  }
  assert.equal(seen.size,6);
});

test('G4.13 Denis’s ready AUTH-42 survives clearing, research and six-site audit are separate', () => {
  const api = workshopStage(6);
  const ticket = () => getViewModel(api.state(),'en').project.materials.find(x => x.name === 'AUTH-42');
  const onTable = () => getViewModel(api.state(),'en').shelf.find(x => x.scope === 'tracker');
  assert.equal(onTable().code,ticket().name);
  assert.equal(onTable().preview,ticket().detail);
  assert.equal(onTable().status,'active');
  const preview = RULES_MOD.getClearPreview(api.state(),'en');
  assert.ok(!preview.preservedFiles.includes('AUTH-42'));
  assert.equal(ticket()?.author,'denis');
  assert.equal(ticket().status,'ready-for-agent');
  assert.equal(ticket().location,'tracker');
  assert.equal(api.state().contextK,76);
  assert.ok(api.step('research'));
  assert.ok(api.legalActions().some(a => a.id === 'implement'));
  assert.ok(api.step('arch'));
  const saved = api.snapshot();
  const project = getViewModel(saved,'en').project;
  assert.match(project.materials.find(x => x.name === 'research.md' && x.stage === 6).detail,/roles.*membership/i);
  assert.equal(project.materials.find(x => x.name === 'arch-report.html').sites.length,6);
  assert.equal(project.materials.filter(x => x.author === 'helper' && x.stage === 6).length,2);
  assert.ok(project.scenes.some(x => x.id === 'six-copies'));
  assert.equal(saved.mission.archRefactored,false);
  assert.ok(api.step('compact'));
  assert.match(getViewModel(api.state(),'en').stack[0].label,/AccessGuard/);
  assert.equal(api.state().mission.archPlanned,false);
  api.restore(saved);
  assert.ok(api.step('clear'));
  assert.equal(api.state().contextK,0);
  assert.equal(ticket().author,'denis');
  assert.equal(onTable().code,'AUTH-42');
  assert.ok(api.legalActions().find(a => a.id === 'grill').forecast.inputs.some(x => x.msgKey === 'authAskAgain'));
});

test('G4.14 Only verified AccessGuard clears debt. Quick and reviewed paths preserve identical rights', () => {
  const api = workshopStage(6);
  assert.ok(api.step('research'));
  const fork = api.snapshot();
  for (const plan of [[],['arch'],['arch','compact','grill']]) {
    api.restore(fork);
    for (const id of plan) assert.ok(api.step(id),id);
    const shared = plan.includes('grill');
    assert.ok(!api.state().project.access);
    if (shared) {
      const adr = api.state().project.materials.find(x => x.id === api.state().mission.auth.adr);
      assert.match(adr.name,/ADR-\d+/);
      assert.equal(adr.status,'agreed');
      assert.equal(api.state().shelf.archDebtCleared,false);
    }
    assert.ok(api.step('clear'));
    assert.ok(api.step('implement'));
    while (api.state().mission.pendingReviewChoice) assert.ok(api.step('review_fix'));
    const s = api.state();
    assert.equal(getViewModel(s,'en').shelf.find(x => x.scope === 'tracker').status,'done');
    assert.equal(s.project.access?.policy,shared ? 'AccessGuard' : 'local');
    assert.equal(s.project.access.sites.length,6);
    assert.equal(s.trail.unresolvedDebt,shared ? 0 : 1);
    const rights = getViewModel(s,'en').project.access.rights;
    assert.ok(rights.guest.settings && rights.guest.report);
    assert.ok(!rights.guest.discount && !rights.guest.launch && !rights.guest.customers);
    assert.ok(rights.staff.discount && !rights.staff.launch);
    assert.ok(rights.admin.launch && rights.admin.discount);
    assert.ok(Object.values(rights.outsider).every(x => !x));
  }
});

test('G4.15 BILLING-70 has questions, causal fog and a priced map restore without implementation tickets', () => {
  const api = workshopStage(7);
  const s = api.state();
  assert.equal(s.contextK,76);
  assert.equal(s.hoursLeft,8);
  const entry = api.snapshot();
  assert.ok(api.step('clear'));
  const afterClear = api.legalActions().find(a => a.id === 'wayfinder').forecast;
  assert.equal(afterClear.inputs[0].tokensK,34);
  api.restore(entry);
  assert.ok(api.step('wayfinder'));
  const first = api.snapshot();
  const map = () => getViewModel(api.state(),'en').mission.billing;
  assert.equal(map()?.destination,'spec');
  assert.equal(first.mission.ticketsTotal,0);
  assert.equal(first.hoursLeft,7);
  assert.ok(first.contextK > 76);
  assert.ok(map().nodes.some(x => x.state === 'fog' && !x.action && !x.answer));
  assert.ok(map().nodes.some(x => x.state === 'blocked' && x.requires.includes('lag')));
  assert.ok(map().nodes.some(x => x.state === 'answered' && /42/.test(x.answer) && x.source));
  assert.ok(map().nodes.some(x => x.state === 'deferred'));
  assert.ok(api.step('clear'));
  assert.deepEqual(map().nodes,getViewModel(first,'en').mission.billing.nodes);
  const restored = api.snapshot();
  api.restore(restored);
  assert.equal(api.legalActions().find(a => a.id === 'wayfinder_pick_lag').forecast.inputs[0].tokensK,4);
  assert.equal(api.step('wayfinder_pick_sync'),false);
  assert.equal(api.step('implement'),false);
  assert.equal(api.step('to-spec'),false);
});

test('G4.16 Both history depths, either question order and either access policy end in a migration plan', () => {
  const api = workshopStage(6);
  const start = api.snapshot();
  for (const shared of [true,false]) for (const archive of [false,true]) {
    api.restore(start);
    for (const id of ['research',...(shared ? ['arch','compact','grill'] : []),'clear','implement']) assert.ok(api.step(id));
    if (api.state().mission.pendingReviewChoice) assert.ok(api.step('review_fix'));
    if (api.state().mission.retroWindow) assert.ok(api.step('retro_skip'));
    assert.ok(api.step('wayfinder'));
    const choose = (q,target) => {
      const id = 'wayfinder_pick_'+q;
      const forecast = api.legalActions().find(a => a.id === id)?.forecast;
      assert.ok(forecast,id);
      assert.ok(api.step(target ? {id,target} : id),id);
      assert.equal(api.state().hoursLeft,forecast.hoursAfter);
      assert.equal(api.state().contextK,forecast.nextK);
    };
    if (archive) choose('lag');
    choose('scope',archive ? 'archive' : 'recent');
    assert.equal(api.state().project.seen.includes('long-list'),!archive);
    assert.ok(api.step('clear'));
    api.restore(api.snapshot());
    if (!archive) choose('lag');
    choose('sync',archive ? 'stream' : 'poll');
    choose(archive ? 'batch' : 'boundary');
    if (archive) choose('reconcile');
    if (!shared) choose('isolation');
    assert.equal(api.state().hoursLeft,1 + Number(shared) + Number(!archive));
    const totalBefore = api.state().trail.spareHoursTotal;
    assert.ok(api.step('to-spec'));
    const s = api.state();
    assert.equal(s.mission.num,8);
    assert.equal(s.trail.spareHoursTotal-totalBefore,s.lastStageDebrief.hoursLeft);
    assert.equal(s.lastStageDebrief.hoursLeft, Number(shared) + Number(!archive));
    assert.equal(s.project.billing.history,archive ? 'archive' : 'recent');
    assert.equal(s.project.billing.lagMinutes,15);
    assert.equal(s.project.billing.sync,archive ? 'stream' : 'poll');
    assert.equal(s.project.billing.status,'agreed');
    for (const id of ['questionnaire','wizard','clear','grill','handoff']) assert.ok(api.step(id));
    const build = api.legalActions().find(a => a.id === 'implement');
    assert.equal(build.forecast.reviewRisk,0);
    assert.ok(api.step('implement'));
    assert.equal(api.state().project.churn.isolation,s.project.billing.isolation);
    const spec = getViewModel(s,'en').project.materials.find(x => x.id === s.project.billing.id);
    assert.match(spec.detail,archive ? /5 years/ : /90 days/);
    assert.match(spec.detail,/15 min/);
    assert.ok(!s.project.materials.some(x => x.stage === 7 && x.name === 'branch'));
  }
});

test('G8.30 A new session retains Irina’s reply and access, and rereading the link costs 4k', () => {
  const api = workshopStage(8);
  assert.ok(api.step('questionnaire'));
  assert.ok(api.step('wizard'));
  const answered = api.snapshot();
  assert.equal(answered.contextK,100);
  assert.ok(api.step('clear'));
  const clean = api.state();
  assert.equal(clean.runLog.at(-1).ok,true,clean.lastNotice);
  assert.equal(clean.contextK,0);
  assert.equal(clean.mission.questionnaire.answer,answered.mission.questionnaire.answer);
  assert.deepEqual(clean.project.analyticsAccess,answered.project.analyticsAccess);
  assert.ok(api.step('grill'));
  assert.equal(api.state().stack.find(b => b.materialId === answered.mission.questionnaire.answer).tokensK,4);
  assert.ok(api.step('handoff'));
  assert.ok(api.step('implement'));
  assert.equal(api.state().project.churn.percent,4);

  api.restore(answered);
  assert.ok(api.step('grill-me'));
  assert.ok(api.step('clear'));
  assert.equal(api.state().runLog.at(-1).ok,false,'The unsaved discussion was lost');
  assert.equal(api.step('handoff'),false);
  for (const id of ['grill','handoff','implement']) assert.ok(api.step(id));
  assert.equal(api.state().project.churn.percent,4);
  assert.notEqual(api.state().lastBark?.msgKey,'bark_close_no_fire');
});

test('G4.18 Irina confirms the period and cohort, Denis reproduces 40 / 1 000 before the report opens', () => {
  const api = workshopStage(8);
  assert.equal(api.step('handoff'),false);
  assert.equal(api.step('implement'),false);
  assert.ok(api.step('questionnaire'));
  assert.ok(api.step('wizard'));
  const answered = api.snapshot();
  assert.ok(api.step('grill-me'));
  assert.equal(api.step('handoff'),false);
  api.restore(answered);
  assert.equal(api.step({id:'grill',target:'all'}),false);
  assert.ok(api.step('compact'));
  assert.ok(api.step('grill'));
  assert.equal(api.step({id:'handoff',target:'empty'}),false);
  const before = api.snapshot();
  assert.equal(before.project.churn,undefined);
  assert.equal(api.legalActions().find(a => a.id === 'handoff').forecast.nextK,32);
  assert.ok(api.step('handoff'));
  const s = api.state();
  assert.equal(s.contextK,32);
  assert.equal(s.project.churn,undefined);
  const kit = s.project.materials.findLast(x => x.name === 'handoff.md');
  assert.equal(kit.recipient,'denis');
  assert.deepEqual(Array.from(kit.parts),['task','answer','formula','example','connection']);
  assert.equal(kit.calculation.lost,40);
  assert.equal(kit.calculation.base,1000);
  assert.equal(kit.calculation.percent,4);
  assert.ok(s.project.seen.includes('denis-fraction'));
  api.restore(api.snapshot());
  assert.ok(api.step('implement'));
  if (api.state().mission.pendingReviewChoice) assert.ok(api.step('review_fix'));
  const done = api.state();
  assert.equal(done.project.churn.percent,4);
  assert.equal(done.project.churn.isolation,done.project.billing.isolation);
  assert.equal(done.project.churn.environment,'demo');
  assert.equal(done.project.churn.scope,'own-project');
  assert.equal(done.project.billing.status,'agreed');
});

function releaseStage(local=false) {
  const api=workshopStage(6);
  if (local) for (const id of ['research','clear','implement']) assert.ok(api.step(id));
  for (let i=0;i<60 && api.state().mission.num<10;i++) {
    const id=GAME_RULES.chooseOptimalAction(observe(api.state()),api.legalActions());
    assert.ok(api.step(id),id);
  }
  return api;
}

test('G6.22 Friday opens nine dated results without certifying the changed API or loading any file',()=>{
  for (const local of [false,true]) {
    const api=releaseStage(local);
    const before=api.snapshot();
    const rows=()=>getViewModel(api.state(),'en').project.readiness;
    assert.equal(rows()?.length,9);
    assert.ok(rows().every(row=>row.records.length && !row.checkedOn));
    assert.equal(rows()[5].policy,local?'local':'AccessGuard');
    assert.equal(rows()[1].records.filter(x=>x.state==='needs-info').length,2);
    assert.ok(rows()[2].records.some(x=>x.action==='retro'));
    assert.ok(rows()[4].records.some(x=>x.status==='agreed'));
    assert.equal(rows()[6].records.find(x=>x.name==='SPEC.md').status,'agreed');
    assert.deepEqual(api.snapshot(),before);
    assert.ok(api.step('clear'));
    api.restore(api.snapshot());
    assert.equal(rows()[8].records.find(x=>x.name==='PR').contract.rubles,500);
    assert.equal(api.state().contextK,0);
    before.project.materials=before.project.materials.filter(x=>x.stage!==4);
    api.restore(before);
    assert.equal(rows()[3].records.length,0);
  }
});

test('G6.23 The epic carries no implementation work. Legal replies overlap API research in either order',()=>{
  const api=releaseStage();
  const start=api.snapshot();
  assert.deepEqual(Array.from(start.stack,b=>b.tokensK),[44,28,24]);
  assert.equal(start.mission.ticketsTotal,0);
  assert.equal(start.project.materials.find(x=>x.name==='RELEASE-100').author,'lena');
  assert.equal(api.step('subagent'),false);
  for (const researchFirst of [false,true]) {
    api.restore(start);
    if (researchFirst) assert.ok(api.step('research'));
    assert.ok(api.step({id:'questionnaire',target:'pilot'}));
    const pending=api.snapshot();
    assert.equal(pending.mission.release.permissions.warning,undefined);
    assert.equal(pending.project.pilot.board,'limited');
    assert.equal(api.step('wayfinder'),false);
    api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:pending}).state);
    assert.ok(api.step(researchFirst?'await-reply':'research'));
    const s=api.state();
    assert.equal(s.mission.release.permissions.warning,'approved');
    assert.equal(s.mission.release.permissions.expansion,undefined);
    assert.equal(s.project.materials.filter(x=>x.name==='research.md').length,2);
    assert.equal(s.hoursLeft,17-Number(researchFirst));
    assert.equal(getViewModel(s,'ru').mission.stage10Milestones.activeIndex,1);
    assert.ok(api.legalActions().some(x=>x.id==='wayfinder'));
  }
});

test('G6.23 A second run has its own evidence. Expansion approval can wait without suspending the pilot',()=>{
  const api=fridayGraph();
  const prior=api.snapshot();
  prior.campaignRunCount=1;
  api.restore(prior);
  assert.ok(api.step('implement-spec'));
  assert.ok(api.step('questionnaire'));
  assert.ok(api.step('research'));
  assert.ok(api.step({id:'questionnaire',target:'all'}));
  assert.ok(api.legalActions().some(a=>a.id==='wayfinder'));
  const read=()=>api.legalActions().find(a=>a.id==='wayfinder').forecast.inputs;
  assert.ok(read().some(x=>x.tokensK===32));
  assert.ok(api.step('subagent'));
  assert.equal(api.step('subagent'),false);
  assert.equal(read().length,0);
  const s=api.state();
  assert.equal(s.mission.release.permissions.expansion,'denied');
  assert.equal(s.project.pilot.board,'limited');
  assert.equal(s.mission.release.permissions.warning,'approved');
});

function releaseMap(terms='pilot',expansion=null,local=false) {
  const api=releaseStage(local);
  for (const action of [{id:'questionnaire',target:terms},'research',
    ...(expansion?[{id:'questionnaire',target:expansion}]:[]),'clear','wayfinder']) {
    assert.ok(api.step(action),JSON.stringify(action));
  }
  return api;
}

test('G6.24 The release map reuses the migration decision and one checkout rehearsal through narrowing',()=>{
  const api=releaseMap('pilot','expand',true);
  const map=()=>getViewModel(api.state(),'en').mission.release.mapView;
  const r=()=>api.state().mission.release;
  const billing=map().nodes.find(n=>n.source===api.state().project.billing.id);
  assert.ok(billing.title.includes(api.state().project.billing.history==='archive'?'5 years':'90 days'));
  assert.equal(map().nodes.find(n=>n.id==='access').title,'AUTH-42 · 6 checks');
  assert.ok(map().nodes.some(n=>n.state==='fog'));
  assert.equal(api.step('wayfinder_pick_audience'),false);
  assert.ok(api.step('prototype'));
  assert.equal(api.step('prototype'),false);
  assert.equal(r().trial.charges,1);
  assert.equal(r().trial.pendingAccess,false);
  assert.ok(api.step('clear'));
  api.restore(api.snapshot());
  assert.ok(api.step('wayfinder_pick_visibility'));
  assert.deepEqual(Array.from(r().affected),['payments','history']);
  assert.ok(api.step({id:'wayfinder_pick_audience',target:'expand'}));
  assert.equal(r().scope,'expand');
  assert.equal(r().monitor,'irina');
  assert.equal(api.state().mission.wayfound,true);
  assert.ok(api.step({id:'wayfinder_pick_audience',target:'demo'}));
  assert.equal(r().scope,'demo');
  assert.equal(r().trial.charges,1);
  assert.equal(api.step('wizard'),false);
  assert.equal(api.step('prototype'),false);
  assert.ok(api.legalActions().some(x=>x.id==='to-spec'));
});

test('G6.24 Only authorised cohorts can be prepared. A notice without an amount leaves a safe demo',()=>{
  for (const [terms,approval,options] of [['draft',null,['demo']],['pilot','all',['pilot','demo']],['pilot',null,['pilot','demo']]]) {
    const api=releaseMap(terms,approval);
    assert.ok(api.step('wayfinder_pick_visibility'));
    assert.ok(api.step('wayfinder_pick_confirmation'));
    assert.equal(api.step('prototype'),false);
    const scopes=api.legalActions().find(a=>a.id==='wayfinder_pick_audience').targets;
    assert.deepEqual(Array.from(scopes,t=>t.target),options);
    assert.equal(api.step({id:'wayfinder_pick_audience',target:'expand'}),false);
    assert.ok(api.step('wayfinder_pick_audience'));
    assert.equal(api.state().mission.release.scope,options[0]);
  }
});

function releaseGraph(scope='pilot',local=false,terms='pilot') {
  const api=releaseMap(terms,scope==='expand'?'expand':null,local);
  for (const action of ['wayfinder_pick_confirmation','wayfinder_pick_visibility',
    {id:'wayfinder_pick_audience',target:scope},'to-spec','to-tickets']) assert.ok(api.step(action),JSON.stringify(action));
  return api;
}

test('G6.25 Both REL strategies verify the same candidate and keep the meeting available at zero hours',()=>{
  const api=releaseGraph();
  const action=id=>api.legalActions().find(x=>x.id===id);
  const spec=api.state().project.materials.findLast(x=>x.name==='SPEC.md');
  assert.ok(spec.references?.some(x=>x.includes('pay-checkout-setup/SPEC.md')));
  assert.ok(spec.references.some(x=>x.includes('pay-nightshift-pack/SPEC.md')));
  assert.equal(api.state().project.paymentAccess,undefined);
  assert.ok(api.step('wizard'));
  assert.equal(api.step('wizard'),false);
  assert.ok(api.step('clear'));
  const ready=api.snapshot();
  ready.hoursLeft=4;
  for (const auto of [true,false]) {
    api.restore(ready);
    assert.equal(action('implement-spec').forecast.hours,4);
    assert.equal(action('subagent'),undefined);
    if (auto) assert.ok(api.step('implement-spec'));
    else {
      assert.ok(api.step('implement'));
      assert.deepEqual(Array.from(action('implement').targets,x=>x.target),['REL-102','REL-103']);
      assert.ok(api.step({id:'implement',target:'REL-103'}));
      assert.equal(api.step({id:'implement',target:'REL-104'}),false);
      assert.ok(api.step('implement'));
      assert.ok(api.step('implement'));
    }
    api.restore(api.snapshot());
    const s=api.state(), candidate=s.mission.release.candidate;
    assert.equal(s.hoursLeft,0);
    assert.equal(api.status(),'playing');
    assert.equal(s.stagesCleared,9);
    assert.equal(candidate.safeScenes.length,5);
    assert.deepEqual(Array.from(candidate.launchScopes),['pilot']);
    assert.ok(candidate.pr && !candidate.blockers.length);
    assert.ok(api.legalActions().some(a=>a.hours===0));
    assert.ok(getViewModel(s,'en').project.readiness[0].checkedOn);
  }
});

test('G6.25 Local checks and a second cohort each cost one extra hour. Dropping the cohort retains permission',()=>{
  const api=releaseGraph('expand',true);
  const s=api.snapshot();
  assert.equal(s.mission.ticketsRemaining,6);
  assert.equal(api.step('implement-spec'),false);
  assert.ok(api.step('wizard'));
  assert.equal(api.legalActions().find(a=>a.id==='implement-spec').hours,6);
  const expanded=api.snapshot();
  assert.ok(api.step('implement-spec'));
  if (api.state().mission.pendingReviewChoice) assert.ok(api.step('review_fix'));
  assert.deepEqual(Array.from(api.state().mission.release.candidate.launchScopes),['pilot','expand']);
  api.restore(expanded);
  assert.ok(api.step({id:'wayfinder_pick_audience',target:'pilot'}));
  assert.equal(api.state().mission.ticketsRemaining,5);
  assert.ok(api.step('implement-spec'));
  assert.equal(api.state().mission.release.candidate.debt,true);
  assert.deepEqual(Array.from(api.state().mission.release.candidate.launchScopes),['pilot']);
});

test('G6.25 No warning approval permits a full isolated demonstration without enabling launch',()=>{
  const api=releaseGraph('demo',true,'draft');
  assert.equal(api.step('wizard'),false);
  assert.ok(api.step('implement-spec'));
  const c=api.state().mission.release.candidate;
  assert.equal(c.safeScenes.length,5);
  assert.deepEqual(Array.from(c.blockers),['warning']);
  assert.equal(c.launchScopes.length,0);
});

test('G6.25 Conflict evidence allows correction, a safe subset or a recorded stop, never an unsafe PR',()=>{
  const api=releaseMap();
  for (const id of ['wayfinder_pick_confirmation','wayfinder_pick_visibility','wayfinder_pick_audience']) assert.ok(api.step(id));
  const noisy=api.snapshot();
  noisy.mission.noisySpec=true;
  api.restore(noisy);
  for (const id of ['to-spec','to-tickets','wizard']) assert.ok(api.step(id));
  const fork=api.snapshot();
  assert.ok(api.step('subagent'));
  assert.equal(api.step('subagent'),false);
  assert.equal(api.legalActions().find(a=>a.id==='implement-spec').forecast.reviewRisk,45);
  for (const id of ['review_fix','limit-demo','record-blocker']) {
    api.restore(fork);
    assert.ok(api.step('implement-spec'));
    assert.ok(api.step(id),id);
    const c=api.state().mission.release.candidate;
    if (id==='review_fix') assert.equal(c.safeScenes.length,5);
    else {
      assert.equal(c.safeScenes.includes('buyer'),false);
      assert.ok(c.blockers.includes('integration'));
      assert.equal(c.launchScopes.length,0);
      assert.equal(c.pr,undefined);
    }
  }
});

test('G6.25 Review at zero has a failure record, without creating a PR or approving an unsafe scene',()=>{
  const api=releaseGraph('demo');
  const before=api.snapshot();
  before.mission.noisySpec=true;
  before.hoursLeft=4;
  api.restore(before);
  assert.ok(api.step('implement-spec'));
  assert.equal(api.state().hoursLeft,0);
  assert.equal(api.step('review_fix'),false);
  assert.ok(api.step('limit-demo'));
  const candidate=api.state().mission.release.candidate;
  assert.deepEqual(Array.from(candidate.safeScenes),['partner','analytics']);
  assert.ok(candidate.failure);
  assert.equal(api.status(),'playing');
});

test('G6.25 Dropping the load test leaves the checked REL-102/103 pair checked',()=>{
  const api=releaseGraph('expand');
  const before=api.snapshot();
  before.mission.noisySpec=true;
  api.restore(before);
  assert.ok(api.step('wizard'));
  assert.ok(api.step('subagent'));
  assert.ok(api.step({id:'wayfinder_pick_audience',target:'pilot'}));
  assert.equal(api.step('subagent'),false);
  assert.equal(api.legalActions().find(a=>a.id==='implement-spec').forecast.reviewRisk,45);
});

function demoReady(scope='pilot',local=false,terms='pilot') {
  const api=releaseGraph(scope,local,terms);
  if (scope!=='demo') assert.ok(api.step('wizard'));
  assert.ok(api.step('clear'));
  assert.ok(api.step('implement-spec'));
  if (api.state().mission.pendingReviewChoice) assert.ok(api.step('review_fix'));
  return api;
}

function demonstrate(api,...targets) {
  for (const target of targets) assert.ok(api.step({id:'begin-demo',target}),target);
  return api.state().mission.release.demo;
}

test('G7.26 The last paid hour buys the build. The buyer can replace a coupon and retry after cancellation for free',()=>{
  const api=demoReady();
  const before=api.snapshot();
  before.hoursLeft=0;
  api.restore(before);
  const resources=s=>[s.hoursLeft,s.contextK,s.turn,s._rng,s.goodMoves];
  assert.deepEqual(api.legalActions().map(x=>x.id).join(), 'begin-demo');
  assert.equal(api.legalActions()[0].forecast.reviewRisk,0);
  assert.equal(demonstrate(api,'begin-demo').order.amount,1000);
  assert.equal(demonstrate(api,'welcome').order.amount,900);
  assert.equal(demonstrate(api,'save','invalid').order.amount,800);
  const pending=demonstrate(api,'pay','pay','wait');
  assert.equal(pending.order.attempts,1);
  assert.equal(pending.order.charges,0);
  assert.equal(pending.order.activations,0);
  assert.equal(demonstrate(api,'cancel').order.charges,0);
  assert.equal(api.step({id:'begin-demo',target:'confirm'}),false);
  api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot()}).state);
  const paid=demonstrate(api,'pay','pay','confirm').order;
  assert.equal(paid.charges,1);
  assert.equal(paid.amount,800);
  assert.equal(api.status(),'playing');
  assert.deepEqual(resources(api.state()),resources(before));
});

test('G7.26 Two clicks, one payment, one activation and one email after serial and simultaneous redelivery',()=>{
  const api=demoReady();
  const before=api.snapshot();
  demonstrate(api,'begin-demo','welcome','short','pay','receipt','repeat');
  api.restore(api.snapshot());
  const d=demonstrate(api,'parallel','parallel');
  assert.equal(d.order.amount,900);
  assert.equal(d.order.challenge,false);
  assert.equal(d.order.deliveries,6);
  assert.deepEqual([d.order.charges,d.order.activations,d.order.emails],[1,1,1]);
  assert.equal(api.step({id:'begin-demo',target:'pay'}),false);
  assert.equal(api.state().project.scenes.filter(x=>x.id==='demo-parallel').length,1);
  assert.equal(api.state().project.seen.includes('demo-chair'),before.project.seen.includes('third-coupon'));
  assert.equal(api.state().turn,before.turn);
  assert.equal(api.state()._rng,before._rng);
});

function demoGuest(api,alternate=false) {
  demonstrate(api,'begin-demo',alternate?'welcome':'save','short','pay','receipt','repeat','parallel','partner');
}

test('G7.27 Guest sees a sandbox, never customer records. Foreign project and edits denied on both policies',()=>{
  for (const local of [true,false]) {
    const api=demoReady('pilot',local);
    const start=api.snapshot();
    if (local) start.project.seen.push('guest-99');
    api.restore(start);
    demoGuest(api);
    assert.equal(api.step({id:'begin-demo',target:'refund'}),false);
    for (const target of ['settings','discount','launch','foreign','customers']) {
      const d=demonstrate(api,target);
      assert.equal(d.allowed,target==='settings');
      assert.equal(d.role,'guest');
      assert.equal(getViewModel(api.state(),'en').mission.release.demo.order,undefined);
    }
    assert.equal(api.state().project.seen.includes('demo-98'),local);
    const formula=demonstrate(api,'report','formula');
    assert.equal(formula.metric.percent,4);
    assert.equal(formula.metric.lost,40);
    assert.equal(formula.metric.base,1000);
    assert.equal(api.step({id:'begin-demo',target:'refund'}),false);
  }
});

test('G7.27 Staff refunds once after guest logout. Restored buyer receipt uses the actual coupon',()=>{
  const api=demoReady();
  const before=api.snapshot();
  for (const alternate of [false,true]) {
    api.restore(before);
    demoGuest(api,alternate);
    assert.equal(demonstrate(api,'report','formula','exit').role,'staff');
    demonstrate(api,'refund');
    api.restore(api.snapshot());
    assert.equal(api.step({id:'begin-demo',target:'refund'}),false);
    const d=demonstrate(api,'buyer');
    assert.equal(d.role,'buyer');
    assert.equal(d.order.refundKopecks,20000);
    assert.equal(d.order.balance,alternate?700:600);
    assert.equal(d.order.id,'TEST-42');
    for (const locale of ['ru','en']) assert.equal(getViewModel(api.state(),locale).mission.release.demo.order.balance,d.order.balance);
    assert.equal(demonstrate(api,'decision').completed.length,5);
    assert.equal(api.state().turn,before.turn);
  }
});

function toDecision(api) {
  const before=api.snapshot();
  for (let i=0;i<30 && api.state().mission.release.demo?.scene!=='decision';i++) {
    const act=GAME_RULES.chooseOptimalAction(observe(api.state()),api.legalActions());
    assert.ok(api.step(act),String(act));
  }
  const r=api.state().mission.release;
  assert.equal(r.demo.scene,'decision');
  assert.equal(api.state().turn,before.turn);
  assert.equal(r.launched,undefined);
  return r;
}

test('G7.28 Recommendation, evidence and launch on the reviewed version are separate from the demo',()=>{
  for (const [scope,local,outcome] of [['pilot',false,'controlled'],['expand',true,'debt']]) {
    const api=demoReady(scope,local);
    const r=toDecision(api);
    assert.equal(r.demo.completed.length,5);
    assert.ok(api.state().project.materials.some(x=>x.id===r.report && x.checks.length===5));
    const choice=api.snapshot();
    if (scope==='pilot') assert.equal(api.step({id:'begin-demo',target:'expand'}),false);
    demonstrate(api,scope);
    assert.equal(api.status(),'playing');
    assert.equal(api.state().mission.release.recommendation,scope);
    assert.equal(api.state().mission.release.launched,undefined);
    api.restore(api.snapshot());
    demonstrate(api,'launch-approved');
    assert.equal(api.status(),'won');
    const s=api.state();
    assert.equal(s.mission.release.launched,scope);
    assert.equal(s.mission.release.decision.outcome,outcome);
    assert.equal(s.turn,choice.turn);
    assert.equal(s._rng,choice._rng);
    assert.equal(s.stagesCleared,10);
    if (scope==='expand') {
      api.restore(choice);
      demonstrate(api,'pilot','launch-approved');
      assert.equal(api.state().mission.release.launched,'pilot');
    }
  }
});

test('G7.28 A verified warning blocker beats debt and requires a signed plan. A failed build only presents safe scenes',()=>{
  for (const source of ['warning','integration','none']) {
    const api=source==='warning'?demoReady('demo',true,'draft'):releaseGraph('demo');
    if (source!=='warning') {
      const s=api.snapshot();
      s.hoursLeft=4;
      s.mission.noisySpec=true;
      api.restore(s);
      assert.ok(api.step('implement-spec'));
      assert.ok(api.step(source==='none'?'record-blocker':'limit-demo'));
    }
    const r=toDecision(api);
    const blocker=source==='warning'?'warning':'integration';
    assert.equal(r.demo.completed.length,source==='none'?0:source==='warning'?5:2);
    for (const target of ['pilot','expand','launch-approved','defer','sign-off']) assert.equal(api.step({id:'begin-demo',target}),false);
    demonstrate(api,'stop-'+blocker);
    assert.equal(api.status(),'playing');
    demonstrate(api,'sign-off');
    assert.equal(api.status(),'won');
    const end=api.state().mission.release;
    assert.equal(end.launched,false);
    assert.equal(end.decision.outcome,'stopped');
    assert.match(getViewModel(api.state(),'en').feedback.stamp,/hold|stop/i);
    assert.equal(end.decision.blocker,blocker);
    for (const k of ['owner','consequence','action','check']) assert.ok(end.decision[k]);
  }
});

test('G7.28 A voluntary postponement keeps the demo and next step without a win or a defeat',()=>{
  for (const scope of ['pilot','demo']) {
    const api=demoReady(scope);
    toDecision(api);
    assert.equal(api.step({id:'begin-demo',target:'stop-warning'}),false);
    demonstrate(api,'defer');
    api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot()}).state);
    const r=api.state().mission.release;
    assert.ok(r.decision.action);
    assert.equal(r.decision.outcome,null);
    assert.equal(r.launched,false);
    assert.equal(api.status(),'playing');
    assert.equal(r.demo.completed.length,5);
    if (scope==='pilot') {
      demonstrate(api,'revise','pilot','launch-approved');
      assert.equal(api.status(),'won');
    } else {
      demonstrate(api,'prepare');
      assert.equal(api.status(),'playing');
      assert.ok(api.legalActions().some(x=>x.id==='wayfinder_pick_audience'));
    }
  }
});

test('G7.28 The comic, plan and pass follow facts, independently of play style. Loss has a recovery step',()=>{
  for (const outcome of ['controlled','stopped','lost']) {
    const api=outcome==='lost'?releaseStage():outcome==='stopped'?demoReady('demo',true,'draft'):demoReady();
    if (outcome==='lost') {
      while(api.status()==='playing') assert.ok(api.step('wait'));
    } else {
      toDecision(api);
      if (outcome==='stopped') demonstrate(api,'stop-warning','sign-off');
      else demonstrate(api,'pilot','launch-approved');
    }
    for (const locale of ['ru','en']) {
      const s=api.state();
      const view=getViewModel(s,locale);
      const end=view.campaign.ending;
      assert.equal(end.outcome,outcome);
      assert.equal(GAME_RULES.buildReleasePassData(s,locale).title,end.title);
      if (outcome==='lost') {
        assert.equal(end.comic.length,0);
        assert.ok(end.next);
      } else {
        assert.equal(end.comic.length,4);
        assert.match(JSON.stringify(end.comic),/SPEC.md/);
        assert.match(JSON.stringify(end.comic),outcome==='controlled'?/AccessGuard/:/шесть|six/);
        assert.match(JSON.stringify(end.comic.at(-1)),/Контекст очищен\. Знания сохранены|Context cleared\. Knowledge saved/);
        const plan=view.tomorrowPlan;
        assert.match(plan.recommendations[0].transferPrompt,outcome==='controlled'?/20 000/:/предупрежден|notice/);
        assert.ok(plan.workflow.some(row=>row.used && row.cmd==='/to-spec' && row.source==='SPEC.md'));
        assert.ok(plan.workflow.some(row=>!row.used));
      }
    }
  }
});

function repeatWeek(seed, stage) {
  const { api, kernel } = loadKernel();
  startCampaign(api,seed,{campaignRunCount:2});
  for (let n=0;kernel.S.mission.num<stage && n<100;n++) {
    assert.ok(api.step(GAME_RULES.chooseOptimalAction(observe(kernel.S),api.legalActions())));
  }
  assert.equal(kernel.S.mission.num,stage);
  return api;
}

test('G8.29 Monday review checks the selected project against its own specification',()=>{
  for (const [seed,domain] of [[1001,/promo/i],[1002,/passkey/i]]) {
    const api=repeatWeek(seed,2);
    const docs=getViewModel(api.state(),'en').project.materials;
    const spec=docs.find(x=>x.name==='SPEC.md');
    const review=docs.find(x=>x.author==='helper' && x.action==='implement');
    assert.equal(review.source,spec.id);
    assert.match(review.detail.split('→').at(-1),domain);
  }
});

test('G8.29 A temporary report leaves the assigned source and finding in history after clear',()=>{
  for (const [seed,stage,example] of [[1001,3,/lock/i],[1003,9,/delivery/i],[1004,9,/replication/i]]) {
    const api=repeatWeek(seed,stage);
    const job=api.legalActions().find(a=>a.id==='subagent').targets[0];
    assert.ok(api.step({id:'subagent',target:job.target}));
    assert.ok(api.step('clear'));
    const materials=getViewModel(api.state(),'en').project.materials;
    const record=materials.find(x=>x.stage===stage && x.action==='subagent');
    assert.equal(record?.target,job.target);
    assert.equal(record.location,'history');
    assert.match(record.detail,example);
    assert.ok(materials.some(x=>x.id===record.source && x.location==='link'));
    assert.ok(api.legalActions().some(a=>a.id==='subagent'));
  }
});

test('G8.29 A repeat infrastructure finale never inherits the payment meeting or readiness claims',()=>{
  for (const seed of [1002,1005,1013,1019]) {
    const api=repeatWeek(seed,10);
    const journal=()=>getViewModel(api.state(),'en').project;
    assert.equal(journal().scenes.some(s=>s.id==='release-plans'),false);
    assert.equal(journal().readiness,undefined);
    assert.ok(api.step('wait-what'));
    assert.ok(api.step('research'));
    const evidence=journal().materials.find(x=>x.stage===10 && x.action==='research');
    assert.match(evidence.detail,({1002:/slow queries/i,1005:/identifiers/i,1013:/failed deliveries/i,1019:/load test/i})[seed]);
  }
});

test('G8.29 Confirmed refund terms cannot silently revert to the default on a second interview',()=>{
  const api=workshopStage(9);
  for(const a of ['wait-what','subagent',{id:'grill',target:'service'}]) assert.ok(api.step(a));
  for(const id of ['grill','grill-me']) assert.equal(api.step(id),false);
  assert.ok(api.step('to-spec'));
  assert.equal(api.state().mission.receipt.convertAt,'service');
});

test('G8.30 The archived denominator joke retains Irina’s finding after the meeting',()=>{
  const api=demoReady();
  demoGuest(api);
  demonstrate(api,'report','formula','exit');
  api.restore(api.snapshot());
  for (const locale of ['ru','en']) {
    const project=getViewModel(api.state(),locale).project;
    const scenes=project.scenes.filter(x=>x.id==='demo-praise');
    assert.equal(scenes.length,1);
    const [finding,reaction]=scenes[0].lines;
    assert.match(finding.text,/знаменател|denominator/i);
    assert.notEqual(finding.speaker,reaction.speaker);
  }
});

test('Review · a deferred demo can be resumed or upgraded with a single end-to-end pilot check',()=>{
  const api=demoReady('demo');
  const {candidate,report}=toDecision(api);
  demonstrate(api,'defer','prepare');
  const saved=api.snapshot();
  for (const action of ['wayfinder_pick_audience','to-spec','to-tickets','wizard']) assert.ok(api.step(action),action);
  const work=api.legalActions().find(a=>a.id==='implement');
  assert.deepEqual(Array.from(work.targets,x=>x.target),['REL-104']);
  assert.equal(work.hours,1);
  assert.equal(api.state().hoursLeft,saved.hoursLeft-4);
  assert.ok(api.step('implement'));
  const upgraded=toDecision(api);
  assert.notEqual(upgraded.candidate.version,candidate.version);
  demonstrate(api,'pilot','launch-approved');
  assert.equal(api.status(),'won');

  saved.hoursLeft=1;
  api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:saved}).state);
  assert.ok(api.step('wayfinder_pick_audience'));
  assert.equal(api.state().hoursLeft,0);
  demonstrate(api,'resume');
  const r=api.state().mission.release;
  assert.equal(r.candidate.pr,candidate.pr);
  assert.equal(r.report,report);
  assert.equal(r.decision.outcome,null);
  assert.equal(api.status(),'playing');
});

test('Review · reloading and retrying the pitch retain the campaign brief',()=>{
  const {api}=loadKernel();
  const {seed,trace}=JSON.parse(readFileSync(new URL('../fixtures/path.json',import.meta.url)));
  api.reset(seed);
  for (const id of trace) {
    if (api.state().mission.num===5) break;
    assert.ok(api.step(id),id);
  }
  const entry=api.snapshot();
  assert.ok(api.step('wait-what'));
  const saved=GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot(),levelEntrySnapshot:entry});
  for (const snapshot of [saved.state,saved.levelEntrySnapshot]) {
    api.restore(snapshot);
    assert.equal(api.state().mission.intro.textKey,'pitchBrief');
  }
});

test('Review · internal coupon decisions preserve turn, RNG and hours on replay',()=>{
  const {api}=loadKernel();
  const {seed,trace}=JSON.parse(readFileSync(new URL('../fixtures/path.json',import.meta.url)));
  api.reset(seed);
  for (const id of trace.slice(0,trace.indexOf('glossary_precise'))) assert.ok(api.step(id),id);
  const before=api.snapshot();
  for (const replay of [false,true]) {
    if (replay) api.restore(before);
    for (const id of ['grill','to-spec']) {
      if (id==='to-spec') assert.ok(api.step({id,target:'stack'}));
      const pending=api.state();
      assert.equal(pending.turn,before.turn+Number(id==='to-spec'));
      assert.ok(api.step('glossary_precise'));
      const after=api.state();
      assert.equal(after.turn,pending.turn);
      assert.equal(after._rng,pending._rng);
      assert.equal(after.hoursLeft,pending.hoursLeft);
    }
  }
});

test('Review · repeat campaign map discoveries spend the forecast hour',()=>{
  const api=repeatWeek(1001,7);
  for (const id of ['wayfinder','clear','wayfinder_pick_wf-1']) {
    const forecast=api.legalActions().find(a=>a.id===id).forecast;
    assert.ok(api.step(id));
    assert.equal(api.state().hoursLeft,forecast.hoursAfter);
    assert.equal(api.state().runLog.at(-1).spentHours,forecast.hours);
  }
});

test('Review · a manual week lists orchestration only as an unused alternative',()=>{
  const {api}=loadKernel();
  api.reset(1001);
  const choose=makePolicy();
  for (let n=0;n<120 && api.status()==='playing';n++) {
    const legal=api.legalActions().filter(a=>a.id!=='implement-spec');
    assert.ok(api.step(choose({legal,observation:observe(api.state())})));
  }
  assert.equal(api.status(),'won');
  const rows=getViewModel(api.state(),'en').tomorrowPlan.workflow.filter(x=>x.cmd==='/implement-spec');
  assert.equal(rows.length,1);
  assert.equal(rows[0].used,false);
});

test('Review · premature planning and implementation forecast the same blockers and cost as the log',()=>{
  const {api}=loadKernel();
  const {seed,trace}=JSON.parse(readFileSync(new URL('../fixtures/path.json',import.meta.url)));
  for (const [n,id,required,notice] of [[8,'to-spec','triage','needTriage'],[12,'implement','diagnose','needDiagnose']]) {
    api.reset(seed);
    for (const step of trace.slice(0,n)) assert.ok(api.step(step),step);
    const f=api.legalActions().find(a=>a.id===id).forecast;
    assert.ok(f.requirements.includes(required));
    assert.ok(api.step(id));
    assert.equal(api.state().lastNotice,notice);
    assert.deepEqual(api.state().runLog.at(-1).forecast,f);
    assert.equal(api.state().hoursLeft,f.hoursAfter);
  }
});

test('Review · payment evidence cites accepted versions, never unrelated repeat tasks',()=>{
  for (const seed of [1001,1010]) {
    const api=repeatWeek(seed,10);
    while (!api.state().mission.release.candidate) {
      assert.ok(api.step(GAME_RULES.chooseOptimalAction(observe(api.state()),api.legalActions())));
    }
    const s=api.state(),c=s.mission.release.candidate;
    assert.ok(!c.verifiedStages.includes(3));
    assert.equal(c.verifiedStages.includes(9),seed===1001);
    const spec=s.project.materials.find(x=>x.id===s.mission.release.spec);
    assert.ok(!spec.references.some(x=>/deadlock|federation|cart-nightshift-pack/.test(x)));
    const refund=c.proof.refund.map(id=>s.project.materials.find(x=>x.id===id));
    if (seed===1001) {
      assert.equal(refund[0].task,'pay-nightshift-pack');
      assert.equal(refund[0].contract.rubles,500);
      assert.ok(refund[0].checks.includes('50000 → 500'));
    } else assert.equal(refund.length,0);
    toDecision(api);
    for (const lang of ['ru','en']) {
      const view=getViewModel(api.state(),lang);
      const report=view.project.materials.find(x=>x.name==='DEMO');
      assert.equal(report.checks.length,5);
      assert.doesNotMatch(report.checks.join(' '),/\b(buyer|events|partner|analytics|refund)\b/);
    }
  }
});

test('G1.02 Continuing keeps a receipt report, boundaries disclose the missing brief and archive',()=>{
  const api=workshopStage(9);
  for (const id of ['wait-what','subagent']) assert.ok(api.step(id));
  const before=api.snapshot();
  const forecast=id=>api.legalActions().find(a=>a.id===id).forecast;
  assert.equal(forecast('grill').nextK,61);
  for (const [boundary,size] of [['compact',20],['clear',0]]) {
    api.restore(before);
    const change=forecast(boundary);
    assert.deepEqual(Array.from(change.restoreInputs,x=>x.tokensK),[16,64]);
    assert.ok(api.step(boundary));
    assert.equal(api.state().contextK,size);
    assert.deepEqual(forecast('grill').inputs,change.restoreInputs);
    assert.ok(api.step('grill'));
    assert.equal(api.state().contextK,size+97);
  }
});

test('G1.02 Handoff versions, a noisy decision and unwitnessed scenes survive session changes without credit',()=>{
  const api=workshopStage(4);
  const start=api.snapshot();
  for (const id of ['prototype','grill','glossary_precise','clear']) assert.ok(api.step(id),id);
  assert.equal(api.state().mission.noisySpec,true);
  api.restore(start);
  for (const id of ['handoff','prototype','handoff','grill','glossary_precise','to-spec','to-tickets','clear','implement','implement']) assert.ok(api.step(id),id);
  const saved=GAME_RULES.migrateSavedCampaign({version:5,state:api.snapshot()});
  api.restore(saved.state);
  assert.equal(api.state().mission.num,5);
  const after=api.snapshot();
  for (const lang of ['ru','en','ru']) {
    const {materials,scenes}=getViewModel(api.state(),lang).project;
    const packets=materials.filter(x=>x.name==='handoff.md');
    assert.deepEqual(Array.from(packets,x=>x.version),[1,2]);
    assert.deepEqual(Array.from(packets,x=>x.tokensK),[32,22]);
    assert.equal(materials.find(x=>x.id===packets[1].source).author,'lena');
    assert.equal(new Set(materials.filter(x=>x.name==='SPEC.md').map(x=>x.task)).size,2);
    assert.ok(materials.find(x=>x.stage===4 && x.name==='PR').checks.includes('/code-review'));
    assert.ok(scenes.find(x=>x.id==='checkout-clicks').lines.length);
    assert.equal(scenes.filter(x=>x.id==='cart-order').length,1);
    assert.equal(scenes.some(x=>x.id==='third-coupon'),false);
  }
  assert.deepEqual(api.snapshot(),after);
});

test('Checkout samples reduce the chosen stage forecast and actual Stack after restore',()=>{
  for (const [stage,id,saved] of [[2,'triage',6],[3,'diagnose',14]]) {
    const api=workshopStage(stage);
    const start=api.snapshot();
    const forecast=()=>api.legalActions().find(a=>a.id===id).forecast.nextK;
    const normal=forecast();
    start.project.checkoutSample=id;
    api.restore(GAME_RULES.migrateSavedCampaign({version:5,state:start}).state);
    assert.equal(forecast(),normal-saved);
    assert.ok(api.step(id));
    assert.equal(api.state().contextK,normal-saved);
  }
});

test('Archive planning saves 6k on the next churn analysis after /clear',()=>{
  const api=workshopStage(8);
  for (const id of ['questionnaire','wizard','clear']) assert.ok(api.step(id));
  const fork=api.snapshot();
  const forecast=()=>api.legalActions().find(a=>a.id==='grill').forecast.nextK;
  fork.project.billing.history='recent';
  api.restore(fork);
  const normal=forecast();
  fork.project.billing.history='archive';
  api.restore(fork);
  assert.equal(forecast(),normal-6);
  assert.ok(api.step('grill'));
  assert.equal(api.state().contextK,normal-6);
});

test('Short coupon experiments keep only tested cases in the prototype and specification',()=>{
  const api=workshopStage(4);
  assert.ok(api.step('handoff'));
  const start=api.snapshot();
  for (const mode of ['replace','compare']) for (const extra of ['basic','invalid','remove']) {
    api.restore(start);
    assert.ok(api.step({id:'prototype',target:mode+':'+extra}));
    const examples={welcome:900,replace:800};
    if (extra==='invalid') examples.invalid=800;
    if (extra==='remove') examples.remove=1000;
    assert.deepEqual(structuredClone(api.state().mission.cart.examples),{...examples,...(mode==='compare' && {stack:700})});
    for (const id of ['handoff','grill','glossary_precise']) assert.ok(api.step(id));
    assert.ok(api.step({id:'to-spec',target:'evidence'}));
    const spec=api.state().project.materials.findLast(x=>x.name==='SPEC.md');
    assert.deepEqual(structuredClone(spec.examples),examples);
  }
});

test('Demo replays the saved cart example, keeps guest data private and stops for a separate launch',()=>{
  const api=demoReady();
  const start=api.snapshot();
  for (const [extra,total] of [['basic',800],['invalid',800],['remove',1000]]) {
    const trial=start.project.materials.findLast(x=>x.name==='proto/cart-coupons');
    trial.examples={welcome:900,replace:800,...(extra!=='basic' && {[extra]:total})};
    api.restore(start);
    const cart=demonstrate(api,'begin-demo','example');
    assert.equal(cart.order.amount,total);
    assert.equal(api.step({id:'begin-demo',target:'example'}),false);
    demonstrate(api,'short','pay','receipt','repeat','parallel','partner','report');
    assert.equal(api.step({id:'begin-demo',target:'refund-check'}),false);
    assert.equal(getViewModel(api.state(),'ru').mission.release.demo.order,undefined);
    const decision=demonstrate(api,'exit','refund-check');
    assert.equal(decision.scene,'decision');
    assert.equal(decision.order.balance,total-200);
    assert.equal(api.step({id:'begin-demo',target:'refund-check'}),false);
    assert.equal(api.step({id:'begin-demo',target:'launch-approved'}),false);
    demonstrate(api,'pilot');
    assert.equal(api.status(),'playing');
    demonstrate(api,'launch-approved');
    assert.equal(api.status(),'won');
  }
});

test('A payment fix names the same failed checkout check on the table and in history',()=>{
  const api=workshopStage(1);
  for (let seed=1;seed<=80;seed++) {
    api.reset(seed);
    for (const id of ['setup','grill']) assert.ok(api.step(id));
    const noisy=api.snapshot();
    noisy.mission.noisySpec=true;
    api.restore(noisy);
    assert.ok(api.step('to-spec'));
    assert.equal(api.state().lastConsequence.key,'specNoiseSaved');
    for (const id of ['to-tickets','clear','implement']) assert.ok(api.step(id));
    const choice=api.state().mission.pendingReviewChoice;
    if (choice?.textParams?.conflict?.key!=='conflict_dom_payments_review_spec') continue;
    assert.ok(api.step('review_fix'));
    assert.equal(api.state().lastConsequence.key,'payRetest');
    const review=getViewModel(api.state(),'ru').project.materials.findLast(x=>x.name==='review');
    assert.match(review.detail,/checkout\.test\.ts.*одно списание/);
    return;
  }
  assert.fail('No payment review found');
});

test('Campaign entry at each stage can reach release without claiming skipped stages', () => {
  const {api} = loadKernel();
  const {seed,trace} = JSON.parse(readFileSync(new URL('../fixtures/path.json',import.meta.url)));
  api.reset(seed);
  const byStage = Array.from({length:10},()=>[]);
  for (const step of trace) {
    byStage[api.state().mission.num-1].push(step);
    assert.ok(api.step(step),step);
  }
  for (let index=0;index<10;index++) {
    startCampaign(api,seed,{stageIndex:index});
    const steps = byStage.slice(index).flat();
    // Without Stage 6's shared policy the isolation question still needs an answer.
    if (index===6) steps.splice(steps.indexOf('to-spec'),0,'wayfinder_pick_isolation');
    for (const step of steps) {
      if (api.status() !== 'playing') break;
      assert.ok(api.step(step),`Stage ${index+1}, ${step}`);
    }
    assert.equal(api.status(),'won',`Stage ${index+1}`);
    assert.equal(api.state().mission.num,10);
    assert.equal(api.state().stagesCleared,10-index);
    if (index>0) assert.deepEqual(RULES_MOD.evaluateOutcomeTrophies(getViewModel(api.state(),'en'),{}),[]);
  }
});

test('Card Codex links resolve the parent skill of each choice', () => {
  for (const card of CODEX_MOD.getCodex('en').cards) {
    assert.equal(CODEX_MOD.codexEntryForAction(card.id).cmd,card.cmd);
  }
  for (const [action,skill] of Object.entries({
    'wayfinder_pick_lag':'wayfinder','retro-a':'retro','retro-log':'retro',
    'await-reply':'questionnaire','deliver-plan':'grill-me','begin-demo':'pr',
  })) assert.equal(CODEX_MOD.codexEntryForAction(action)?.id,skill);
});

test('Continuing a legacy week upgrades every stage and the retry snapshot once', () => {
  const {api}=loadKernel();
  for(let stageIndex=0;stageIndex<10;stageIndex++) {
    startCampaign(api,11,{stageIndex,campaignVersion:2});
    const old=api.snapshot();
    delete old.campaignStart; // Weeks saved before direct stage entry.
    old.totalStages=10;
    old.stagesCleared=stageIndex;
    if(stageIndex%2===0) delete old.campaignVersion;
    const saved=GAME_RULES.migrateSavedCampaign({version:5,state:old,levelEntrySnapshot:old},{forPlay:true});
    assert.equal(saved.stageRebuilt,true);
    for(const s of [saved.state,saved.levelEntrySnapshot]) {
      assert.equal(s.campaignVersion,3);
      assert.equal(s.mission.num,stageIndex+1);
      assert.equal(s.stagesCleared,stageIndex);
      assert.equal(s.future.length,9-stageIndex);
      assert.ok(s.future.every(m=>Array.isArray(m.sources)));
      assert.ok(s.project.materials.some(x=>x.id===s.mission.briefId));
      if(stageIndex>=5) assert.ok(s.project.pilot);
      if(stageIndex===5) assert.ok(s.mission.auth.task);
      if(stageIndex===6) assert.ok(s.mission.billing);
      api.restore(s);
      assert.ok(api.legalActions().length);
    }
    const twice=GAME_RULES.migrateSavedCampaign(saved,{forPlay:true});
    assert.equal(twice.stageRebuilt,false);
    assert.deepEqual(twice.state.project,saved.state.project);
  }
});

test('BILLING-70 carries over the old Wayfinder audit without charging twice', () => {
  const {api}=loadKernel();
  startCampaign(api,11,{stageIndex:6,campaignVersion:2});
  assert.ok(api.step('wayfinder'));
  const old=api.snapshot();
  assert.equal(old.shelf.wayfinderMap.resolved,1);
  old.shelf.archDebtCleared=true;
  old.shelf.adrCount=3;
  old.shelf.retroChips=['fresh_glossary'];
  for (const cleared of [false,true]) {
    if (cleared) assert.ok(api.step('clear'));
    const state=cleared ? api.snapshot() : old;
    const saved=GAME_RULES.migrateSavedCampaign({version:5,state},{forPlay:true});
    assert.equal(saved.state.hoursLeft,state.hoursLeft);
    assert.equal(saved.state.shelf.wayfinderMap.destination,'spec');
    assert.ok(saved.state.mission.billing.answers.audit);
    assert.equal(saved.levelEntrySnapshot.mission.billing.map,undefined);
    if(!cleared) {
      assert.equal(saved.state.shelf.adrCount,3);
      assert.equal(saved.state.shelf.archDebtCleared,true);
      assert.ok(saved.state.shelf.retroChips.includes('fresh_glossary'));
    }
    assert.equal(saved.state.contextK,cleared?0:88);
    const next=GAME_RULES.migrateSavedCampaign(saved,{forPlay:true});
    assert.equal(next.state.hoursLeft,state.hoursLeft);
    assert.deepEqual(next.state.mission.billing,saved.state.mission.billing);
    api.restore(next.state);
    const {trace}=JSON.parse(readFileSync(new URL('../fixtures/path.json',import.meta.url)));
    const remaining=trace.slice(trace.indexOf('wayfinder')+(cleared?2:1));
    remaining.splice(remaining.indexOf('to-spec'),0,'wayfinder_pick_isolation');
    for (const action of remaining) {
      if (api.status() !== 'playing') break;
      if (api.state().mission.retroWindow && action !== 'retro-a') assert.ok(api.step('retro_skip'));
      assert.ok(api.step(action),action+' on '+api.state().mission.num+' after '+api.state().lastNotice);
    }
    assert.equal(api.status(),'won');
    if (!cleared) api.restore(old);
  }
});

test('Stage Clarity Ticket 02 (Slice 1): #card-info separates stageContext vs notWhen, strips spoilers, preserves wayfinder_pick_* and isolates side modes', () => {
  const { api, kernel } = loadKernel();
  const { seed, trace } = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url), 'utf8'));
  const ruDict = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const enDict = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const cyrillicRe = /[А-Яа-яЁё]/;

  const forbiddenNotKeys = new Set([
    'surveyWrong', 'relFacts', 'pitchNoDocs', 'wizardPrivate', 'churnExclude',
    'billCodex', 'kitSession', 'couponSandbox', 'projectAvoid', 'graphTime',
    'raceWarning', 'relWaiting', 'relOwners', 'relLinks', 'rel_6', 'relNoRepeat',
    'relGate', 'relGrant',
  ]);

  const seenStage10Branches = new Map();
  let checkedStage5GrillMe = false;
  let checkedStage8Questionnaire = false;
  let checkedStage8Wizard = false;
  let checkedStage10Research = false;
  let checkedStage7Branches = 0;

  const inspectCurrentState = () => {
    const S = kernel.S;
    const vmRu = getViewModel(S, 'ru');
    const vmEn = getViewModel(S, 'en');
    const stageNum = S.mission.num;

    for (const [loc, vm, dict] of [['ru', vmRu, ruDict], ['en', vmEn, enDict]]) {
      const allCards = [...(vm.actions.focused || []), ...(vm.actions.moreSkills || []), ...(vm.actions.moreBoundaries || [])]
        .filter((a) => a && !a.empty);
      for (const act of allCards) {
        const stageKey = RULES_MOD.resolveLearnCopyKey(S, act.id, 'stage', loc);
        const whenKey = RULES_MOD.resolveLearnCopyKey(S, act.id, 'when', loc);
        const notKey = RULES_MOD.resolveLearnCopyKey(S, act.id, 'not', loc);

        if (stageKey) {
          assert.equal(typeof dict[stageKey], 'string', `Missing stage key ${stageKey} in ${loc} for stage ${stageNum} ${act.id}`);
        }
        assert.equal(typeof dict[whenKey], 'string', `Missing when key ${whenKey} in ${loc} for stage ${stageNum} ${act.id}`);
        assert.equal(typeof dict[notKey], 'string', `Missing not key ${notKey} in ${loc} for stage ${stageNum} ${act.id}`);
        assert.equal(forbiddenNotKeys.has(notKey), false, `Forbidden non-limitation key ${notKey} returned for 'not' on stage ${stageNum} ${act.id}`);

        assert.equal(typeof act.stageContext, 'string', `stageContext must be string on stage ${stageNum} ${act.id}`);
        if (loc === 'en') {
          assert.equal(cyrillicRe.test(act.stageContext), false, `EN stageContext leaked Cyrillic on stage ${stageNum} ${act.id}: ${act.stageContext}`);
          assert.equal(cyrillicRe.test(act.notWhen), false, `EN notWhen leaked Cyrillic on stage ${stageNum} ${act.id}: ${act.notWhen}`);
        }
      }
    }

    // Stage 5: /grill-me has pitchBrief in stageContext and no contradictory pitchNoDocs in notWhen
    if (stageNum === 5) {
      const gmRu = vmRu.actions.all.find((a) => a.id === 'grill-me');
      const gmEn = vmEn.actions.all.find((a) => a.id === 'grill-me');
      if (gmRu && gmEn) {
        checkedStage5GrillMe = true;
        assert.equal(gmRu.stageContext, ruDict.pitchBrief);
        assert.equal(gmEn.stageContext, enDict.pitchBrief);
        assert.doesNotMatch(gmRu.notWhen, /Для беседы запусти \/grill-me/);
        assert.doesNotMatch(gmEn.notWhen, /Use \/grill-me to discuss it/);
      }
    }

    // Stage 7: billing wayfinder_pick_* resolves cleanly with stageContext and valid notWhen
    if (stageNum === 7) {
      for (const act of vmRu.actions.focused.filter((a) => a && String(a.id).startsWith('wayfinder_pick_'))) {
        checkedStage7Branches += 1;
        assert.ok(act.stageContext.length > 0, `Stage 7 ${act.id} must have stageContext`);
        assert.ok(act.notWhen.length > 0 && act.notWhen !== ruDict.billCodex, `Stage 7 ${act.id} must have real notWhen`);
      }
    }

    // Stage 8: /to-questionnaire must NOT spoil Irina (surveyWrong) before move; /wizard must NOT put wizardPrivate in notWhen
    if (stageNum === 8 && !S.mission.questionnaireDone) {
      const qRu = vmRu.actions.all.find((a) => a.id === 'questionnaire');
      const qEn = vmEn.actions.all.find((a) => a.id === 'questionnaire');
      if (qRu && qEn) {
        checkedStage8Questionnaire = true;
        assert.ok(qRu.stageContext.length > 0 && qEn.stageContext.length > 0);
        assert.doesNotMatch(`${qRu.stageContext} ${qRu.when} ${qRu.notWhen}`, /Ирин/i);
        assert.doesNotMatch(`${qEn.stageContext} ${qEn.when} ${qEn.notWhen}`, /Irina/i);
        assert.notEqual(qRu.notWhen, ruDict.surveyWrong);
      }
      const wRu = vmRu.actions.all.find((a) => a.id === 'wizard');
      if (wRu) {
        checkedStage8Wizard = true;
        assert.ok(wRu.stageContext.length > 0);
        assert.notEqual(wRu.notWhen, ruDict.wizardPrivate);
      }
    }

    // Stage 10: /research before research must NOT spoil relFacts (requires_action / 20 000)
    if (stageNum === 10 && !S.mission.researched) {
      const rRu = vmRu.actions.all.find((a) => a.id === 'research');
      const rEn = vmEn.actions.all.find((a) => a.id === 'research');
      if (rRu && rEn) {
        checkedStage10Research = true;
        assert.equal(rRu.stageContext, ruDict.relDocs);
        assert.equal(rEn.stageContext, enDict.relDocs);
        assert.doesNotMatch(`${rRu.stageContext} ${rRu.when} ${rRu.notWhen}`, /requires_action|20\s*000/);
        assert.doesNotMatch(`${rEn.stageContext} ${rEn.when} ${rEn.notWhen}`, /requires_action|20[,\s]*000/);
      }
    }

    // Stage 10: wayfinder_pick_* branches keep their distinct releaseLesson stageContext (not collapsed to generic relMap)
    if (stageNum === 10) {
      for (const branchId of ['wayfinder_pick_visibility', 'wayfinder_pick_confirmation', 'wayfinder_pick_audience']) {
        const bRu = vmRu.actions.all.find((a) => a.id === branchId);
        const bEn = vmEn.actions.all.find((a) => a.id === branchId);
        if (bRu && bEn) {
          seenStage10Branches.set(branchId, { ru: bRu.stageContext, en: bEn.stageContext, notRu: bRu.notWhen });
        }
      }
    }
  };

  api.reset(seed);
  inspectCurrentState();
  for (const step of trace) {
    assert.ok(api.step(step), `Step failed: ${JSON.stringify(step)}`);
    inspectCurrentState();
  }

  assert.equal(checkedStage5GrillMe, true);
  assert.equal(checkedStage8Questionnaire, true);
  assert.equal(checkedStage8Wizard, true);
  assert.equal(checkedStage10Research, true);
  assert.ok(checkedStage7Branches >= 2, 'Expected to inspect Stage 7 wayfinder_pick_* branches');
  assert.equal(seenStage10Branches.get('wayfinder_pick_visibility')?.ru, ruDict.relVisibility);
  assert.equal(seenStage10Branches.get('wayfinder_pick_visibility')?.en, enDict.relVisibility);
  assert.equal(seenStage10Branches.get('wayfinder_pick_confirmation')?.ru, ruDict.relConfirmStage);
  assert.equal(seenStage10Branches.get('wayfinder_pick_confirmation')?.en, enDict.relConfirmStage);
  assert.equal(seenStage10Branches.get('wayfinder_pick_audience')?.ru, ruDict.relMonitor);
  assert.equal(seenStage10Branches.get('wayfinder_pick_audience')?.en, enDict.relMonitor);

  // Side modes & ship_week_v2 remain isolated: stageContext is empty, rules unchanged
  startCampaign(api, 11, { stageIndex: 3, campaignVersion: 2 });
  const v2Vm = getViewModel(kernel.S, 'en');
  const v2Handoff = v2Vm.actions.all.find((a) => a.id === 'handoff');
  assert.equal(v2Handoff.stageContext, '');
  assert.match(v2Handoff.when, /32k/);

  const dailyS = GAME_RULES.makeDailyState('2026-01-02', { rand: () => 0.5 });
  const dailyVm = getViewModel(dailyS, 'en');
  const dailyHandoff = dailyVm.actions.all.find((a) => a.id === 'handoff');
  assert.equal(dailyHandoff.stageContext, '');
  assert.match(dailyHandoff.when, /42k/);
});

test('Stage Clarity Ticket 02 (Slice 2): Stages 2-10 ship_week_v3 hand cards expose concise neutral command-free cardEffect in RU & EN', () => {
  const { api, kernel } = loadKernel();
  const { seed, trace } = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url), 'utf8'));
  const cyrillicRe = /[А-Яа-яЁё]/;
  const slashCmdRe = /(^|[\s(])\/[a-z][a-z-]*/i;
  const trapSpoilerRe = /приманк|ловушк|ошибк.*выбор|bait|trap|wrong move/i;

  const stagesChecked = new Set();
  const inspect = () => {
    const S = kernel.S;
    const stageNum = S.mission.num;
    for (const loc of ['ru', 'en']) {
      const vm = getViewModel(S, loc);
      const focused = (vm.actions.focused || []).filter((a) => a && !a.empty);
      if (vm.mission.tutorial || vm.mission.retroWindow) {
        for (const act of focused) {
          assert.equal(act.cardEffect, '', `Stage ${stageNum} tutorial/retro should leave cardEffect empty for ${act.id}`);
        }
        continue;
      }
      stagesChecked.add(stageNum);
      for (const act of [...focused, ...(vm.actions.moreSkills || []), ...(vm.actions.moreBoundaries || [])]) {
        if (!act || act.empty) continue;
        assert.equal(typeof act.cardEffect, 'string', `Missing cardEffect on stage ${stageNum} ${act.id} (${loc})`);
        assert.ok(act.cardEffect.length >= 16 && act.cardEffect.length <= 76,
          `Stage ${stageNum} ${act.id} (${loc}) cardEffect length out of bounds (${act.cardEffect.length}): "${act.cardEffect}"`);
        assert.doesNotMatch(act.cardEffect, /\{[a-z0-9_]+\}/i, `Unresolved placeholder in cardEffect: ${act.cardEffect}`);
        assert.doesNotMatch(act.cardEffect, slashCmdRe, `Card face effect must not name /commands: ${act.cardEffect}`);
        assert.doesNotMatch(act.cardEffect, trapSpoilerRe, `Card face effect must stay neutral: ${act.cardEffect}`);
        if (loc === 'en') {
          assert.equal(cyrillicRe.test(act.cardEffect), false, `EN cardEffect leaked Cyrillic: ${act.cardEffect}`);
        }
      }
    }
  };

  api.reset(seed);
  inspect();
  for (const step of trace) {
    assert.ok(api.step(step), `Step failed: ${JSON.stringify(step)}`);
    inspect();
  }

  for (let s = 2; s <= 10; s += 1) {
    assert.ok(stagesChecked.has(s), `Expected to check cardEffect on stage ${s}`);
  }

  // Stage 1 tutorial, ship_week_v2, and roguelite_v1 keep cardEffect empty
  startCampaign(api, 11, { stageIndex: 3, campaignVersion: 2 });
  const v2Vm = getViewModel(kernel.S, 'ru');
  assert.ok(v2Vm.actions.focused.every((a) => a.empty || a.cardEffect === ''));

  const dailyS = GAME_RULES.makeDailyState('2026-01-02', { rand: () => 0.5 });
  const dailyVm = getViewModel(dailyS, 'en');
  assert.ok(dailyVm.actions.all.every((a) => a.cardEffect === ''));
});

test('Stage Clarity Ticket 02 (Slice 3): main.js showCardInfo & renderDeck wire stageContext, raw wayfinder_pick_*, and bounded .c-stage-effect CSS', () => {
  const mainSrc = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');
  const cssSrc = readFileSync(new URL('../../public/play/scene.css', import.meta.url), 'utf8');

  const showInfoStart = mainSrc.indexOf('function showCardInfo(');
  assert.ok(showInfoStart > 0, 'showCardInfo must exist in main.js');
  const showInfoEnd = mainSrc.indexOf('\nfunction ', showInfoStart + 10);
  const showInfoBody = mainSrc.slice(showInfoStart, showInfoEnd);

  // 1. showCardInfo preserves raw wayfinder_pick_* ID when calling resolveLearnCopyKey
  assert.match(showInfoBody, /lookupId\s*=\s*isWfPick\s*\?\s*String\(rawActId\)\s*:\s*actId/,
    'showCardInfo must pass un-normalized wayfinder_pick_* ID into resolveLearnCopyKey');
  assert.match(showInfoBody, /resolveLearnCopyKey\(kernel\.S,\s*lookupId,\s*'stage',\s*currentLocale\)/,
    'showCardInfo must resolve stage context via resolveLearnCopyKey(..., "stage")');
  assert.match(showInfoBody, /resolveLearnCopyKey\(kernel\.S,\s*lookupId,\s*'not',\s*currentLocale\)/,
    'showCardInfo must resolve notWhen via resolveLearnCopyKey(..., "not") using lookupId');

  // 2. showCardInfo renders separate ci-stage (cardInfoStage) and ci-not (cardInfoNot) rows
  assert.match(showInfoBody, /class="ci-row ci-stage".*cardInfoStage/,
    'showCardInfo must render .ci-stage with cardInfoStage label');
  assert.match(showInfoBody, /class="ci-row ci-not".*cardInfoNot/,
    'showCardInfo must render .ci-not with cardInfoNot label');

  // 3. renderDeck renders .c-stage-effect from act.cardEffect while preserving Stage 1 .c-intro-effect
  assert.match(mainSrc, /c-intro-effect[\s\S]{0,220}act\.cardEffect[\s\S]{0,120}c-stage-effect/,
    'renderDeck must render .c-stage-effect from act.cardEffect alongside Stage 1 .c-intro-effect');

  // 4. scene.css styles .ci-stage b and constrains .c-stage-effect (2-line clamp + hidden <= 1150px)
  assert.match(cssSrc, /\.ci-stage\s+b\s*\{/, 'scene.css must style .ci-stage b');
  assert.match(cssSrc, /\.c-stage-effect\s*\{[\s\S]{0,220}-webkit-line-clamp\s*:\s*2/,
    'scene.css must clamp .c-stage-effect to 2 lines to prevent card clipping');
  assert.match(cssSrc, /@media\s*\(max-width:\s*1150px\)[\s\S]{0,200}\.c-stage-effect[\s\S]{0,160}display\s*:\s*none/,
    'scene.css must hide .c-stage-effect on <= 1150px viewports (390x844 / 844x390)');
});

test('Ticket 01: ship_week_v3 exposes structured stageSummary for all 10 stages in RU and EN without Act 2-3 command spoilers', () => {
  const { api } = loadKernel();
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const slashCmdRe = /(?:^|[\s(«"'`])\/[a-z][a-z0-9-]*/i;
  const cyrillicRe = /[А-Яа-яЁё]/;
  const placeholderRe = /\{[a-zA-Z0-9_]+\}/;

  for (let stageIndex = 0; stageIndex < 10; stageIndex++) {
    startCampaign(api, 1000, { stageIndex });
    const snapBefore = api.snapshot();
    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    assert.deepEqual(api.snapshot(), snapBefore, `Stage ${stageIndex + 1}: reading stageSummary must not mutate state`);

    for (const [loc, vm, dict] of [['ru', vmRu, ru], ['en', vmEn, en]]) {
      const sum = vm.mission.stageSummary;
      assert.ok(sum && typeof sum === 'object', `Stage ${stageIndex + 1} (${loc}): mission.stageSummary must exist`);
      assert.equal(typeof sum.situation, 'string', `Stage ${stageIndex + 1} (${loc}): situation must be string`);
      assert.equal(typeof sum.goal, 'string', `Stage ${stageIndex + 1} (${loc}): goal must be string`);
      assert.ok(sum.situation.trim().length >= 20, `Stage ${stageIndex + 1} (${loc}): situation too short`);
      assert.ok(sum.goal.trim().length >= 20, `Stage ${stageIndex + 1} (${loc}): goal too short`);
      assert.ok(sum.situation.length <= 140, `Stage ${stageIndex + 1} (${loc}): situation > 140 chars (${sum.situation.length})`);
      assert.ok(sum.goal.length <= 140, `Stage ${stageIndex + 1} (${loc}): goal > 140 chars (${sum.goal.length})`);
      assert.notEqual(sum.situation, dict.stageStartBark);
      assert.notEqual(sum.goal, dict.stageStartConsequence);
      assert.equal(placeholderRe.test(sum.situation), false, `Stage ${stageIndex + 1} (${loc}): unresolved placeholder in situation`);
      assert.equal(placeholderRe.test(sum.goal), false, `Stage ${stageIndex + 1} (${loc}): unresolved placeholder in goal`);
      if (loc === 'en') {
        assert.equal(cyrillicRe.test(sum.situation), false, `Stage ${stageIndex + 1} EN situation leaked Cyrillic`);
        assert.equal(cyrillicRe.test(sum.goal), false, `Stage ${stageIndex + 1} EN goal leaked Cyrillic`);
      }
      if (stageIndex === 1) {
        assert.match(`${sum.situation} ${sum.goal}`, /HOOKS-201/, `Stage 2 (${loc}): stageSummary must mention HOOKS-201`);
      }
      if (stageIndex >= 3) {
        assert.equal(slashCmdRe.test(sum.situation), false, `Stage ${stageIndex + 1} (${loc}) situation spoiled a /command: ${sum.situation}`);
        assert.equal(slashCmdRe.test(sum.goal), false, `Stage ${stageIndex + 1} (${loc}) goal spoiled a /command: ${sum.goal}`);
      }
    }
  }

  // Non-projectHistory modes must keep stageSummary === null
  startCampaign(api, 1000, { stageIndex: 0, campaignVersion: 2 });
  assert.equal(getViewModel(api.state(), 'ru').mission.stageSummary, null, 'Legacy ship_week_v2 must not enable v3 stageSummary');
  const runState = GAME_RULES.makeRunState(1000, { rand: () => 0.5 }, {});
  assert.equal(getViewModel(runState, 'ru').mission.stageSummary, null, 'Free Run must keep stageSummary === null');
  const dailyState = GAME_RULES.makeDailyState('2026-01-02', { rand: () => 0.5 }, {});
  assert.equal(getViewModel(dailyState, 'ru').mission.stageSummary, null, 'Daily Grill must keep stageSummary === null');
});

test('Ticket 01: header speaker parity, <= 110 char mission briefs, #mission-brief-btn, and structured #news wiring', () => {
  const { api } = loadKernel();
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const html = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');
  const mainSrc = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');

  // 1. All 10 stages speaker parity and <= 110 char effective #mission-text in RU and EN
  const expectedSpeakers = ['lena', 'denis', 'denis', 'lena', 'lena', 'lena', 'lena', 'lena', 'denis', 'lena'];
  for (let stageIndex = 0; stageIndex < 10; stageIndex++) {
    startCampaign(api, 1000, { stageIndex });
    for (const [loc, dict] of [['ru', ru], ['en', en]]) {
      const vm = getViewModel(api.state(), loc);
      assert.equal(vm.mission.intro.speaker, expectedSpeakers[stageIndex], `Stage ${stageIndex + 1} (${loc}) speaker mismatch`);
      const ext = vm.assignments.find((job) => job.sourceId);
      const read = ext
        ? `${dict.projectRead.replace('{source}', ext.label).replace('{k}', String(ext.tokensK))} · `
        : '';
      const effectiveText = vm.mission.scenarioId === 'wh-storm-triage'
        ? dict.inboxBrief
        : read + (vm.mission.scenarioId === 'wh-flaky-bug' ? dict.raceBrief : vm.mission.intro.text);
      assert.ok(effectiveText.length <= 110, `Stage ${stageIndex + 1} (${loc}) effective #mission-text > 110 (${effectiveText.length}): ${effectiveText}`);
      assert.equal(/^(Денис|Лена|Мэтт|Бот|Denis|Lena|Matt|Bot)\s*[—–:-]/i.test(effectiveText), false,
        `Stage ${stageIndex + 1} (${loc}) #mission-text must not prefix a foreign speaker: ${effectiveText}`);
      if (stageIndex === 0) {
        assert.doesNotMatch(effectiveText, /Бот|Bot/, `Stage 1 (${loc}) #mission-text must not mention Bot`);
        assert.doesNotMatch(effectiveText, /Денис|Denis/, `Stage 1 (${loc}) #mission-text must not be Denis speaking under Lena`);
      }
    }
  }

  // 2. main.js must not put Denis's payOpening under Lena's portrait in #mission-text
  assert.equal(/setTextIfChanged\(\s*ui\.missionText[^;]*t\(\s*['"]payOpening['"]\s*\)/.test(mainSrc), false,
    'main.js must not render Denis payOpening under Lena portrait in #mission-text');

  // 3. Persistent Class B #mission-brief-btn in #mission-callout (and forbidden IDs absent)
  assert.match(html, /id="mission-brief-btn"[^>]*class="[^"]*info-disclosure-btn|class="[^"]*info-disclosure-btn[^"]*"[^>]*id="mission-brief-btn"/,
    'index.html must define #mission-brief-btn with Class B info-disclosure-btn');
  assert.equal(/id="open-project"|id="menu-project"/.test(html), false, 'index.html must not add forbidden #open-project / #menu-project IDs');
  assert.equal(ru.missionBriefBtn, 'Бриф и история');
  assert.equal(en.missionBriefBtn, 'Brief & history');
  assert.match(mainSrc, /missionBriefBtn/, 'main.js must wire #mission-brief-btn');

  // 4. #news renders structured mission.stageSummary in ship_week_v3 before 1st move
  assert.match(mainSrc, /mission\.stageSummary/, 'main.js must render view.mission.stageSummary in #news');
  assert.match(mainSrc, /is-stage-summary/, 'main.js must toggle .is-stage-summary on #news');
});

// =========================================================
// Stage Clarity Ticket 03: Inline Stage Goals rail (Stages 2-9)
// =========================================================

test('Stage Clarity Ticket 03 (Slice 1): ship_week_v3 Stages 2-9 expose mission.stageGoals with RU/EN parity, zero /commands in Acts 2-3, and strict isolation', () => {
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;
  const unresolvedPlaceholderRe = /\{[a-zA-Z0-9_]+\}/;
  const slashCommandRe = /(?:^|[\s(«"'—–-])\/[a-z][a-z0-9-]*/i;

  // 1. Stage 1 keeps tutorial shelfTrack and has stageGoals === null
  startCampaign(api, 11, { stageIndex: 0 });
  const vm1Ru = getViewModel(api.state(), 'ru');
  const vm1En = getViewModel(api.state(), 'en');
  assert.ok(vm1Ru.mission.shelfTrack, 'Stage 1 tutorial must keep mission.shelfTrack');
  assert.equal(vm1Ru.mission.stageGoals, null, 'Stage 1 must not expose mission.stageGoals');
  assert.equal(vm1En.mission.stageGoals, null, 'Stage 1 EN must not expose mission.stageGoals');

  // 2. Stages 2-9 in ship_week_v3 expose mission.stageGoals while mission.shelfTrack stays strictly null
  for (let stageNum = 2; stageNum <= 9; stageNum += 1) {
    startCampaign(api, 11, { stageIndex: stageNum - 1 });
    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');

    assert.equal(vmRu.mission.shelfTrack, null, `Stage ${stageNum} must keep mission.shelfTrack === null`);
    assert.equal(vmEn.mission.shelfTrack, null, `Stage ${stageNum} EN must keep mission.shelfTrack === null`);

    for (const [loc, vm] of [['ru', vmRu], ['en', vmEn]]) {
      const g = vm.mission.stageGoals;
      assert.ok(g && typeof g === 'object', `Stage ${stageNum} (${loc}) must expose mission.stageGoals`);
      assert.ok(g.lead && g.lead.trim().length > 0, `Stage ${stageNum} (${loc}) stageGoals.lead required`);
      assert.ok(g.ariaLabel && g.ariaLabel.trim().length > 0, `Stage ${stageNum} (${loc}) stageGoals.ariaLabel required`);
      assert.match(
        g.badgeLabel,
        loc === 'ru' ? /^Цели этапа: \d+\/\d+$/ : /^Stage goals: \d+\/\d+$/,
        `Stage ${stageNum} (${loc}) badgeLabel format mismatch: ${g.badgeLabel}`,
      );
      assert.ok(Array.isArray(g.steps) && g.steps.length >= 2 && g.steps.length <= 4,
        `Stage ${stageNum} (${loc}) expected 2-4 steps, got ${g.steps?.length}`);
      assert.equal(g.total, g.steps.length);
      assert.equal(g.done, g.steps.filter((s) => s.done).length);
      assert.equal(g.done, 0, `Stage ${stageNum} (${loc}) starts with 0 completed goals`);
      assert.ok(g.steps.some((s) => s.active && s.status === 'active'),
        `Stage ${stageNum} (${loc}) must highlight at least one active step on entry`);

      for (const stp of g.steps) {
        assert.ok(stp.id && typeof stp.id === 'string');
        assert.ok(stp.label && stp.label.trim().length > 0);
        assert.ok(['pending', 'active', 'done'].includes(stp.status), `Invalid status ${stp.status}`);
        assert.equal(stp.done, stp.status === 'done');
        assert.equal(stp.active, stp.status === 'active');
        assert.equal(unresolvedPlaceholderRe.test(stp.label), false, `Unresolved placeholder in ${stp.label}`);
        if (stp.detail) {
          assert.equal(unresolvedPlaceholderRe.test(stp.detail), false, `Unresolved placeholder in ${stp.detail}`);
        }
        if (loc === 'en') {
          assert.equal(cyrillicRe.test(stp.label), false, `EN Stage ${stageNum} goal leaked Cyrillic: ${stp.label}`);
          assert.equal(cyrillicRe.test(stp.detail || ''), false, `EN Stage ${stageNum} detail leaked Cyrillic: ${stp.detail}`);
        }
        // Acts 2-3 (Stages 4-9): zero /commands in any goal text
        if (stageNum >= 4) {
          assert.equal(slashCommandRe.test(stp.label), false, `Stage ${stageNum} (${loc}) goal label spoiled /command: ${stp.label}`);
          assert.equal(slashCommandRe.test(stp.detail || ''), false, `Stage ${stageNum} (${loc}) goal detail spoiled /command: ${stp.detail}`);
        }
      }
      if (loc === 'en') {
        assert.equal(cyrillicRe.test(g.lead), false);
        assert.equal(cyrillicRe.test(g.ariaLabel), false);
        assert.equal(cyrillicRe.test(g.badgeLabel), false);
      }
    }

    assert.equal(vmRu.mission.stageGoals.steps.length, vmEn.mission.stageGoals.steps.length,
      `Stage ${stageNum} RU/EN step count parity`);
    assert.deepEqual(
      vmRu.mission.stageGoals.steps.map((s) => s.id),
      vmEn.mission.stageGoals.steps.map((s) => s.id),
      `Stage ${stageNum} RU/EN step id parity`,
    );
    assert.notEqual(vmRu.mission.stageGoals.lead, vmEn.mission.stageGoals.lead);
  }

  // Stage 8 curated labels match domain-term contract from spec/ticket
  startCampaign(api, 11, { stageIndex: 7 });
  const s8RuLabels = getViewModel(api.state(), 'ru').mission.stageGoals.steps.map((s) => s.label);
  assert.deepEqual(s8RuLabels, [
    'Определение оттока от Ирины',
    'Доступ к демосреде',
    'Формула в репо',
    'Пакет расчёта Денису',
  ]);

  // 3. Stage 10 keeps 3 milestones and has stageGoals === null
  startCampaign(api, 11, { stageIndex: 9 });
  const vm10Ru = getViewModel(api.state(), 'ru');
  assert.ok(vm10Ru.mission.stage10Milestones && vm10Ru.mission.stage10Milestones.steps.length === 3);
  assert.equal(vm10Ru.mission.stageGoals, null, 'Stage 10 must keep stage10Milestones and set stageGoals === null');

  // 4. Isolation: ship_week_v2, Free Run, Daily Grill, Boss, and retroWindow all return stageGoals === null
  jumpV2Stage(api, 11, 1); // v2 Stage 2
  assert.equal(getViewModel(api.state(), 'ru').mission.stageGoals, null, 'ship_week_v2 must not expose stageGoals');
  startRun(api, 11);
  assert.equal(getViewModel(api.state(), 'ru').mission.stageGoals, null);
  api.step('choose_node_0');
  assert.equal(getViewModel(api.state(), 'ru').mission.stageGoals, null, 'Free Run stage must not expose stageGoals');
  startDaily(api, '2026-01-02');
  assert.equal(getViewModel(api.state(), 'ru').mission.stageGoals, null, 'Daily Grill must not expose stageGoals');
  api.restore({ _rng: 11, seed: 11, turn: 0, log: [], ...GAME_RULES.makeBossState(11, { rand: () => 0.5 }) });
  assert.equal(getViewModel(api.state(), 'ru').mission.stageGoals, null, 'Boss must not expose stageGoals');

  // Repeat campaign (campaignRunCount >= 1) Stages 2-9 also expose valid domain-only stageGoals
  for (let stageNum = 2; stageNum <= 9; stageNum += 1) {
    startCampaign(api, 77, { stageIndex: stageNum - 1, campaignRunCount: 1 });
    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    assert.ok(vmRu.mission.stageGoals && vmRu.mission.stageGoals.steps.length >= 2, `Repeat Stage ${stageNum} RU needs stageGoals`);
    assert.ok(vmEn.mission.stageGoals && vmEn.mission.stageGoals.steps.length >= 2, `Repeat Stage ${stageNum} EN needs stageGoals`);
    if (stageNum >= 4) {
      for (const stp of [...vmRu.mission.stageGoals.steps, ...vmEn.mission.stageGoals.steps]) {
        assert.equal(slashCommandRe.test(stp.label), false, `Repeat Stage ${stageNum} spoiled /cmd: ${stp.label}`);
      }
    }
  }
});

test('Stage Clarity Ticket 03 (Slice 2): stageGoals update reactively across real moves (including Stage 8 1h wait & intermediate states) and survive save/restore', () => {
  const { api } = loadKernel();
  const slashCommandRe = /(?:^|[\s(«"'—–-])\/[a-z][a-z0-9-]*/i;
  const statuses = (loc = 'ru') => getViewModel(api.state(), loc).mission.stageGoals.steps.map((s) => s.status);

  // Stage 2: triage -> implement HOOKS-201 -> clear -> implement HOOKS-202
  startCampaign(api, 11, { stageIndex: 1 });
  assert.deepEqual(statuses(), ['active', 'pending', 'pending']);
  assert.ok(api.step('triage'));
  assert.deepEqual(statuses(), ['done', 'active', 'pending']);
  assert.equal(getViewModel(api.state(), 'ru').mission.stageGoals.badgeLabel, 'Цели этапа: 1/3');
  assert.equal(getViewModel(api.state(), 'en').mission.stageGoals.badgeLabel, 'Stage goals: 1/3');
  assert.ok(api.step('implement'));
  assert.deepEqual(statuses(), ['done', 'done', 'active']);

  // Stage 3: subagent -> diagnose (enters retroWindow where stageGoals is hidden)
  startCampaign(api, 11, { stageIndex: 2 });
  assert.deepEqual(statuses(), ['active', 'pending']);
  assert.ok(api.step('subagent'));
  assert.deepEqual(statuses(), ['done', 'active']);
  assert.ok(api.step('diagnose'));
  if (api.state().mission.retroWindow) {
    assert.equal(getViewModel(api.state(), 'ru').mission.stageGoals, null, 'retroWindow must hide stageGoals');
  }

  // Stage 4: handoff -> prototype (intermediate return label!) -> handoff return -> grill -> to-spec -> to-tickets
  startCampaign(api, 11, { stageIndex: 3 });
  assert.deepEqual(statuses(), ['active', 'pending', 'pending', 'pending']);
  assert.ok(api.step('handoff'));
  assert.ok(api.step('prototype'));
  const s4MidRu = getViewModel(api.state(), 'ru').mission.stageGoals;
  const s4MidEn = getViewModel(api.state(), 'en').mission.stageGoals;
  assert.deepEqual(s4MidRu.steps.map((s) => s.status), ['active', 'pending', 'pending', 'pending']);
  assert.match(s4MidRu.steps[0].label, /Вернуть итоги макета/);
  assert.match(s4MidEn.steps[0].label, /Return prototype findings/);
  assert.equal(slashCommandRe.test(s4MidRu.steps[0].label), false);
  assert.ok(api.step('handoff'));
  assert.deepEqual(statuses(), ['done', 'active', 'pending', 'pending']);
  assert.ok(api.step('grill'));
  if (api.state().mission.pendingGlossaryChoice) {
    assert.ok(api.step('glossary_precise'));
  }
  assert.deepEqual(statuses(), ['done', 'done', 'active', 'pending']);
  assert.ok(api.step('to-spec'));
  assert.match(getViewModel(api.state(), 'ru').mission.stageGoals.steps[2].label, /Тикеты по спеке/);
  assert.ok(api.step('to-tickets'));
  assert.deepEqual(statuses(), ['done', 'done', 'done', 'active']);

  // Stage 5: wait-what -> grill-me -> deliver-plan
  startCampaign(api, 11, { stageIndex: 4 });
  assert.deepEqual(statuses(), ['active', 'pending', 'pending']);
  assert.ok(api.step('wait-what'));
  assert.deepEqual(statuses(), ['done', 'active', 'pending']);
  assert.ok(api.step('grill-me'));
  assert.deepEqual(statuses(), ['done', 'done', 'active']);

  // Stage 6: research -> arch (intermediate agree label) -> grill -> implement ready
  startCampaign(api, 11, { stageIndex: 5 });
  assert.deepEqual(statuses(), ['active', 'pending', 'pending']);
  assert.ok(api.step('research'));
  assert.deepEqual(statuses(), ['done', 'active', 'pending']);
  assert.ok(api.step('arch'));
  const s6ArchRu = getViewModel(api.state(), 'ru').mission.stageGoals;
  const s6ArchEn = getViewModel(api.state(), 'en').mission.stageGoals;
  assert.deepEqual(s6ArchRu.steps.map((s) => s.status), ['done', 'active', 'pending']);
  assert.match(s6ArchRu.steps[1].label, /Согласовать единый модуль/);
  assert.match(s6ArchEn.steps[1].label, /Agree shared access/);
  assert.ok(api.step('grill'));
  assert.deepEqual(statuses(), ['done', 'done', 'active']);

  // Stage 7: wayfinder -> branch counter updates -> all resolved -> plan active
  startCampaign(api, 11, { stageIndex: 6 });
  assert.deepEqual(statuses(), ['active', 'pending', 'pending']);
  assert.ok(api.step('wayfinder'));
  const s7AfterMap = getViewModel(api.state(), 'ru').mission.stageGoals;
  assert.deepEqual(s7AfterMap.steps.map((s) => s.status), ['done', 'active', 'pending']);
  assert.match(s7AfterMap.steps[1].label, /\(\d+\/\d+\)/, 'Stage 7 branch step must show live counter while open');
  assert.equal(slashCommandRe.test(s7AfterMap.steps[1].label), false);

  // Stage 8: questionnaire (1h wait -> BOTH owner waiting & demo_access active!) + save/reload persistence -> wizard -> grill -> handoff
  startCampaign(api, 11, { stageIndex: 7 });
  assert.deepEqual(statuses(), ['active', 'pending', 'pending', 'pending']);
  assert.ok(api.step('questionnaire'));
  const s8WaitRu = getViewModel(api.state(), 'ru').mission.stageGoals;
  const s8WaitEn = getViewModel(api.state(), 'en').mission.stageGoals;
  assert.deepEqual(s8WaitRu.steps.map((s) => s.status), ['active', 'active', 'pending', 'pending'],
    'While waiting 1h for Irina, both churn_owner (waiting) and demo_access must be active');
  assert.match(s8WaitRu.steps[0].label, /ждём 1 ч/);
  assert.match(s8WaitEn.steps[0].label, /1h wait/);
  assert.equal(slashCommandRe.test(s8WaitRu.steps[0].label), false);
  assert.equal(slashCommandRe.test(s8WaitEn.steps[0].label), false);

  // Verify persistence across snapshot/restore (save/reload)
  const snapWaiting = JSON.parse(JSON.stringify(api.snapshot()));
  const { api: reloadedApi } = loadKernel();
  reloadedApi.restore(snapWaiting);
  assert.deepEqual(
    getViewModel(reloadedApi.state(), 'ru').mission.stageGoals,
    s8WaitRu,
    'stageGoals waiting state must survive JSON save/restore identically',
  );
  assert.deepEqual(
    getViewModel(reloadedApi.state(), 'en').mission.stageGoals,
    s8WaitEn,
    'stageGoals waiting state (EN) must survive JSON save/restore identically',
  );

  // Playing wizard spends 1h -> Irina replies & demo access completes simultaneously!
  assert.ok(api.step('clear'));
  assert.ok(api.step('wizard'));
  assert.deepEqual(statuses(), ['done', 'done', 'active', 'pending']);
  assert.equal(getViewModel(api.state(), 'ru').mission.stageGoals.done, 2);
  assert.ok(api.step('grill'));
  assert.deepEqual(statuses(), ['done', 'done', 'done', 'active']);
  assert.ok(api.step('handoff'));
  const s8PostHandoffRu = getViewModel(api.state(), 'ru').mission.stageGoals;
  assert.deepEqual(s8PostHandoffRu.steps.map((s) => s.status), ['done', 'done', 'done', 'active']);
  assert.match(s8PostHandoffRu.steps[3].label, /сборка/i);
  assert.equal(slashCommandRe.test(s8PostHandoffRu.steps[3].label), false);

  // Stage 9: wait-what -> grill -> to-spec -> to-tickets
  startCampaign(api, 11, { stageIndex: 8 });
  assert.deepEqual(statuses(), ['active', 'pending', 'pending', 'pending']);
  assert.ok(api.step('wait-what'));
  assert.deepEqual(statuses(), ['done', 'active', 'pending', 'pending']);
  assert.ok(api.step('subagent'));
  assert.ok(api.step('grill'));
  assert.deepEqual(statuses(), ['done', 'done', 'active', 'pending']);
  assert.ok(api.step('to-spec'));
  assert.match(getViewModel(api.state(), 'ru').mission.stageGoals.steps[2].label, /Тикеты по спеке/);
  assert.ok(api.step('to-tickets'));
  assert.deepEqual(statuses(), ['done', 'done', 'done', 'active']);
});

test('Stage Clarity Ticket 04: all Stages 1-10 ship_week_v3 Context Stack blocks expose RU/EN story content with zero Act 2-3 /command spoilers and side-mode isolation', () => {
  const { api } = loadKernel();
  const slashCommandRe = /\/[a-z][a-z0-9-]*/i;
  const cyrillicRe = /[А-Яа-яЁё]/;
  const placeholderRe = /\{[a-zA-Z0-9_]+\}/;

  for (let stageIndex = 0; stageIndex < 10; stageIndex += 1) {
    const stageNum = stageIndex + 1;
    startCampaign(api, 17, { stageIndex });
    const vRu = getViewModel(api.state(), 'ru');
    const vEn = getViewModel(api.state(), 'en');
    assert.ok(vRu.stack.length >= 1, `Stage ${stageNum}: expected at least 1 starting Context Stack block`);
    assert.equal(vRu.stack.length, vEn.stack.length, `Stage ${stageNum}: RU/EN stack length parity`);

    for (let i = 0; i < vRu.stack.length; i += 1) {
      const bRu = vRu.stack[i];
      const bEn = vEn.stack[i];
      assert.equal(typeof bRu.story, 'string', `Stage ${stageNum} block ${bRu.id}: RU story must be a string`);
      assert.equal(typeof bEn.story, 'string', `Stage ${stageNum} block ${bEn.id}: EN story must be a string`);
      assert.ok(bRu.story.trim().length >= 30, `Stage ${stageNum} block ${bRu.id} (${bRu.msgKey}): RU story must be concrete (1-2 lines), got "${bRu.story}"`);
      assert.ok(bEn.story.trim().length >= 30, `Stage ${stageNum} block ${bEn.id} (${bEn.msgKey}): EN story must be concrete (1-2 lines), got "${bEn.story}"`);
      assert.notEqual(bRu.story.trim(), bRu.label.trim(), `Stage ${stageNum} block ${bRu.id}: RU story must add content beyond label`);
      assert.notEqual(bEn.story.trim(), bEn.label.trim(), `Stage ${stageNum} block ${bEn.id}: EN story must add content beyond label`);
      assert.equal(placeholderRe.test(bRu.story), false, `Stage ${stageNum} block ${bRu.id}: unresolved RU placeholder in "${bRu.story}"`);
      assert.equal(placeholderRe.test(bEn.story), false, `Stage ${stageNum} block ${bEn.id}: unresolved EN placeholder in "${bEn.story}"`);
      assert.equal(cyrillicRe.test(bEn.story), false, `Stage ${stageNum} block ${bEn.id}: Cyrillic leaked into EN story "${bEn.story}"`);
      if (stageNum >= 4) {
        assert.equal(slashCommandRe.test(bRu.story), false, `Stage ${stageNum} block ${bRu.id}: RU story must not spoil /commands: "${bRu.story}"`);
        assert.equal(slashCommandRe.test(bEn.story), false, `Stage ${stageNum} block ${bEn.id}: EN story must not spoil /commands: "${bEn.story}"`);
      }
    }
  }

  // Re-read external sources (Stage 3 projectLog, Stage 9 projectArchive) & re-read brief (projectBriefLabel) also carry stories
  startCampaign(api, 17, { stageIndex: 2 }); // Stage 3
  const s3State = api.state();
  s3State.stack.push({ id: 'test-log', kind: 'logs', msgKey: 'projectLog', tokensK: 56, noise: true });
  s3State.stack.push({ id: 'test-brief', kind: 'task', msgKey: 'projectBriefLabel', tokensK: 30, noise: false });
  api.restore(s3State);
  const s3Ru = getViewModel(api.state(), 'ru');
  const s3En = getViewModel(api.state(), 'en');
  assert.ok(s3Ru.stack.find((b) => b.id === 'test-log')?.story?.length >= 30, 'Stage 3 projectLog block must expose RU story');
  assert.ok(s3En.stack.find((b) => b.id === 'test-log')?.story?.length >= 30, 'Stage 3 projectLog block must expose EN story');
  assert.ok(s3Ru.stack.find((b) => b.id === 'test-brief')?.story?.length >= 30, 'Stage 3 re-read brief block must expose RU story');

  startCampaign(api, 17, { stageIndex: 8 }); // Stage 9
  const s9State = api.state();
  s9State.stack.push({ id: 'test-arch', kind: 'logs', msgKey: 'projectArchive', tokensK: 64, noise: true });
  api.restore(s9State);
  const s9Ru = getViewModel(api.state(), 'ru');
  const s9En = getViewModel(api.state(), 'en');
  const s9ArchRu = s9Ru.stack.find((b) => b.id === 'test-arch')?.story || '';
  const s9ArchEn = s9En.stack.find((b) => b.id === 'test-arch')?.story || '';
  assert.ok(s9ArchRu.length >= 30, 'Stage 9 projectArchive block must expose RU story');
  assert.ok(s9ArchEn.length >= 30, 'Stage 9 projectArchive block must expose EN story');
  assert.equal(slashCommandRe.test(s9ArchRu), false, 'Stage 9 projectArchive RU story must not spoil /commands');
  assert.equal(slashCommandRe.test(s9ArchEn), false, 'Stage 9 projectArchive EN story must not spoil /commands');

  // Side mode isolation: roguelite_v1 Free Run / Daily Grill keep stack block story empty
  const dailyState = GAME_RULES.makeDailyState('2026-01-02', { rand: () => 0.42 }, {});
  const dailyViewRu = getViewModel(dailyState, 'ru');
  for (const blk of dailyViewRu.stack) {
    assert.equal(blk.story, '', `Daily Grill (roguelite_v1) block ${blk.id} must keep story empty for mode isolation`);
  }
});

test('Stage Clarity Ticket 05: view.project.dossier covers all 10 ship_week_v3 stages in RU/EN with cast, clues, weekMap, zero spoilers, zero forbidden copy, and side-mode isolation', () => {
  const { api } = loadKernel();
  const slashCommandRe = /\/[a-z][a-z0-9-]*/i;
  const cyrillicRe = /[А-Яа-яЁё]/;
  const placeholderRe = /\{[a-zA-Z0-9_]+\}/;
  const forbiddenRe = /pay-friday-boss|pay-checkout-setup|wh-storm-triage|wh-flaky-bug|cart-oneclick-ui|lena-pitch-offrepo|auth-middleware-debt|db-zero-downtime-map|ana-oauth-wall|pay-nightshift-pack|buyer → events|у вас|Выберите|Спланируйте|Проверьте/;
  const validCharFiles = new Set(
    readdirSync(new URL('../../public/play/assets/characters/', import.meta.url)).filter((f) => f.endsWith('.webp')),
  );

  for (let stageIndex = 0; stageIndex < 10; stageIndex += 1) {
    const stageNum = stageIndex + 1;
    startCampaign(api, 17, { stageIndex });
    const beforeSnap = JSON.stringify(api.state());

    const vRu = getViewModel(api.state(), 'ru');
    const vEn = getViewModel(api.state(), 'en');

    assert.equal(JSON.stringify(api.state()), beforeSnap, `Stage ${stageNum}: reading dossier view must not mutate S`);
    assert.ok(vRu.project && vRu.project.dossier, `Stage ${stageNum}: RU view.project.dossier must exist`);
    assert.ok(vEn.project && vEn.project.dossier, `Stage ${stageNum}: EN view.project.dossier must exist`);

    const dRu = vRu.project.dossier;
    const dEn = vEn.project.dossier;

    assert.equal(dRu.stageNum, stageNum);
    assert.equal(dEn.stageNum, stageNum);
    assert.ok(dRu.kicker && dRu.title && dRu.stamp, `Stage ${stageNum}: RU dossier header fields required`);
    assert.ok(dEn.kicker && dEn.title && dEn.stamp, `Stage ${stageNum}: EN dossier header fields required`);

    // Cast: 2-3 characters with valid existing avatar or initials
    assert.ok(Array.isArray(dRu.cast) && dRu.cast.length >= 2 && dRu.cast.length <= 3, `Stage ${stageNum}: expected 2-3 cast members`);
    assert.equal(dRu.cast.length, dEn.cast.length, `Stage ${stageNum}: RU/EN cast length parity`);
    for (let i = 0; i < dRu.cast.length; i += 1) {
      const cRu = dRu.cast[i];
      const cEn = dEn.cast[i];
      assert.ok(cRu.name && cRu.role && cRu.stance, `Stage ${stageNum} cast[${i}] RU incomplete`);
      assert.ok(cEn.name && cEn.role && cEn.stance, `Stage ${stageNum} cast[${i}] EN incomplete`);
      if (cRu.avatar) {
        const file = cRu.avatar.replace(/^assets\/characters\//, '');
        assert.ok(validCharFiles.has(file), `Stage ${stageNum} cast[${i}] avatar must exist: ${cRu.avatar}`);
      } else {
        assert.ok(cRu.initials && cEn.initials, `Stage ${stageNum} cast[${i}] without avatar must provide initials`);
      }
      for (const s of [cRu.name, cRu.role, cRu.stance, cEn.name, cEn.role, cEn.stance]) {
        assert.equal(placeholderRe.test(s), false, `Stage ${stageNum} cast unresolved placeholder: ${s}`);
        assert.equal(forbiddenRe.test(s), false, `Stage ${stageNum} cast forbidden text: ${s}`);
        if (stageNum >= 4) {
          assert.equal(slashCommandRe.test(s), false, `Stage ${stageNum} cast /command spoiler: ${s}`);
        }
      }
      for (const s of [cEn.name, cEn.role, cEn.stance]) {
        assert.equal(cyrillicRe.test(s), false, `Stage ${stageNum} cast EN Cyrillic leak: ${s}`);
      }
    }

    // Clues: 2-3 clues with metric badges
    assert.ok(Array.isArray(dRu.clues) && dRu.clues.length >= 2 && dRu.clues.length <= 3, `Stage ${stageNum}: expected 2-3 clues`);
    assert.equal(dRu.clues.length, dEn.clues.length, `Stage ${stageNum}: RU/EN clues length parity`);
    for (let i = 0; i < dRu.clues.length; i += 1) {
      const clRu = dRu.clues[i];
      const clEn = dEn.clues[i];
      assert.ok(clRu.title && clRu.metric && clRu.desc, `Stage ${stageNum} clue[${i}] RU incomplete`);
      assert.ok(clEn.title && clEn.metric && clEn.desc, `Stage ${stageNum} clue[${i}] EN incomplete`);
      for (const s of [clRu.title, clRu.metric, clRu.desc, clEn.title, clEn.metric, clEn.desc]) {
        assert.equal(placeholderRe.test(s), false, `Stage ${stageNum} clue unresolved placeholder: ${s}`);
        assert.equal(forbiddenRe.test(s), false, `Stage ${stageNum} clue forbidden text: ${s}`);
        if (stageNum >= 4) {
          assert.equal(slashCommandRe.test(s), false, `Stage ${stageNum} clue /command spoiler: ${s}`);
        }
      }
      for (const s of [clEn.title, clEn.metric, clEn.desc]) {
        assert.equal(cyrillicRe.test(s), false, `Stage ${stageNum} clue EN Cyrillic leak: ${s}`);
      }
    }

    // Week Map: all 10 stages with accurate done / current / future statuses
    assert.ok(Array.isArray(dRu.weekMap) && dRu.weekMap.length === 10, `Stage ${stageNum}: weekMap must have 10 items`);
    assert.equal(dEn.weekMap.length, 10);
    for (let j = 0; j < 10; j += 1) {
      const wRu = dRu.weekMap[j];
      const wEn = dEn.weekMap[j];
      const expectedStatus = (j + 1) < stageNum ? 'done' : ((j + 1) === stageNum ? 'current' : 'future');
      assert.equal(wRu.num, j + 1);
      assert.equal(wRu.status, expectedStatus, `Stage ${stageNum} weekMap[${j}] status`);
      assert.equal(wEn.status, expectedStatus);
      assert.ok(wRu.day && wRu.title && wRu.summary && wRu.artifact, `Stage ${stageNum} weekMap[${j}] RU incomplete`);
      assert.ok(wEn.day && wEn.title && wEn.summary && wEn.artifact, `Stage ${stageNum} weekMap[${j}] EN incomplete`);
      if (expectedStatus === 'future') {
        assert.equal(wRu.hasScene, false, `Stage ${stageNum} future node ${j + 1} must not expose scene replay`);
      }
      for (const s of [wRu.day, wRu.title, wRu.summary, wRu.artifact, wEn.day, wEn.title, wEn.summary, wEn.artifact]) {
        assert.equal(placeholderRe.test(s), false, `Stage ${stageNum} weekMap[${j}] placeholder: ${s}`);
        assert.equal(forbiddenRe.test(s), false, `Stage ${stageNum} weekMap[${j}] forbidden: ${s}`);
        if (j + 1 >= 4 && expectedStatus !== 'done') {
          assert.equal(slashCommandRe.test(s), false, `Stage ${stageNum} weekMap[${j}] /command spoiler: ${s}`);
        }
      }
      for (const s of [wEn.day, wEn.title, wEn.summary, wEn.artifact]) {
        assert.equal(cyrillicRe.test(s), false, `Stage ${stageNum} weekMap[${j}] EN Cyrillic leak: ${s}`);
      }
    }

    // Stage 8 anti-spoiler check: current node must not leak the cohort/40-of-1000 answer
    if (stageNum === 8) {
      const cur8Ru = dRu.weekMap[7].summary;
      const cur8En = dEn.weekMap[7].summary;
      assert.doesNotMatch(cur8Ru, /когорт|40\s*\/\s*1\s*000|правильн.*4%|ответ.*4%/i, `Stage 8 RU weekMap must not spoil churn answer: ${cur8Ru}`);
      assert.doesNotMatch(cur8En, /cohort|40\s*\/\s*1\s*000|correct.*4%|answer.*4%/i, `Stage 8 EN weekMap must not spoil churn answer: ${cur8En}`);
    }
  }

  // Side mode isolation: roguelite_v1 Daily Grill has no view.project / dossier
  const dailyState = GAME_RULES.makeDailyState('2026-01-02', { rand: () => 0.42 }, {});
  assert.equal(getViewModel(dailyState, 'ru').project, undefined, 'Daily Grill must omit view.project');
});

test('Stage Clarity Ticket 06: opener Office Scenes on non-comic stages (2, 3, 5, 6, 8, 9), comic stage isolation (1, 4, 7, 10), bot-back visual hook, RU/EN parity, and zero Act 2-3 spoilers', () => {
  const { api } = loadKernel();
  const slashCommandRe = /\/[a-z][a-z0-9-]*/i;
  const cyrillicRe = /[А-Яа-яЁё]/;
  const placeholderRe = /\{[a-zA-Z0-9_]+\}/;
  const validCharFiles = new Set(
    readdirSync(new URL('../../public/play/assets/characters/', import.meta.url)).filter((f) => f.endsWith('.webp')),
  );
  const expectedOpeners = {
    2: 'hooks-mail',
    3: 'flaky-intro',
    5: 'pitch-intro',
    6: 'auth-intro',
    8: 'churn-intro',
    9: 'next-friday',
  };

  for (let stageIndex = 0; stageIndex < 10; stageIndex += 1) {
    const stageNum = stageIndex + 1;
    startCampaign(api, 17, { stageIndex });
    const beforeSnap = JSON.stringify(api.state());

    const vRu = getViewModel(api.state(), 'ru');
    const vEn = getViewModel(api.state(), 'en');
    assert.equal(JSON.stringify(api.state()), beforeSnap, `Stage ${stageNum}: reading scene views must not mutate S`);

    const expectedId = expectedOpeners[stageNum] || null;
    if (!expectedId) {
      assert.equal(vRu.project.openerScene, null, `Comic Stage ${stageNum} must NOT expose an openerScene`);
      assert.equal(vEn.project.openerScene, null, `Comic Stage ${stageNum} EN must NOT expose an openerScene`);
      if (stageNum === 10) {
        const relRu = vRu.project.scenes.find((s) => s.id === 'release-plans');
        const relEn = vEn.project.scenes.find((s) => s.id === 'release-plans');
        assert.ok(relRu && relEn, 'Stage 10 must keep release-plans archived in project.scenes for Brief replay');
        assert.equal(relRu.isOpener, false, 'release-plans must not be flagged as auto-opener');
        const irinaRu = relRu.lines.find((l) => l.author === 'irina');
        const irinaEn = relEn.lines.find((l) => l.author === 'irina');
        assert.ok(irinaRu && !irinaRu.avatar && irinaRu.initials, 'Stage 10 release-plans Irina line must use CSS initials avatar');
        assert.ok(irinaEn && !irinaEn.avatar && irinaEn.initials, 'Stage 10 release-plans EN Irina line must use CSS initials avatar');
      }
      continue;
    }

    const scRu = vRu.project.openerScene;
    const scEn = vEn.project.openerScene;
    assert.ok(scRu && scEn, `Stage ${stageNum}: openerScene must exist in RU & EN`);
    assert.equal(scRu.id, expectedId, `Stage ${stageNum}: openerScene id`);
    assert.equal(scEn.id, expectedId, `Stage ${stageNum}: EN openerScene id`);
    assert.equal(scRu.stage, stageNum);
    assert.equal(scRu.isOpener, true);
    assert.ok(scRu.kicker && scRu.title && scRu.cta, `Stage ${stageNum}: RU scene header/cta required`);
    assert.ok(scEn.kicker && scEn.title && scEn.cta, `Stage ${stageNum}: EN scene header/cta required`);
    assert.ok(vRu.project.scenes.some((s) => s.id === expectedId), `Stage ${stageNum}: openerScene must also live in project.scenes`);
    assert.equal(vRu.project.dossier.hasScene, true, `Stage ${stageNum}: dossier.hasScene must be true`);
    assert.ok(vRu.project.dossier.sceneIds.includes(expectedId), `Stage ${stageNum}: dossier.sceneIds must include ${expectedId}`);

    assert.ok(scRu.lines.length >= 2 && scRu.lines.length <= 4, `Stage ${stageNum}: expected 2-4 dialogue beats, got ${scRu.lines.length}`);
    assert.equal(scRu.lines.length, scEn.lines.length, `Stage ${stageNum}: RU/EN line count parity`);

    for (let i = 0; i < scRu.lines.length; i += 1) {
      const lRu = scRu.lines[i];
      const lEn = scEn.lines[i];
      assert.ok(lRu.author && lRu.speaker && lRu.text, `Stage ${stageNum} line[${i}] RU incomplete`);
      assert.ok(lEn.author && lEn.speaker && lEn.text, `Stage ${stageNum} line[${i}] EN incomplete`);
      assert.equal(lRu.author, lEn.author, `Stage ${stageNum} line[${i}] author parity`);
      assert.equal(lRu.text.startsWith(`${lRu.speaker} ·`), false, `Stage ${stageNum} RU line[${i}] must not duplicate speaker prefix: ${lRu.text}`);
      assert.equal(lEn.text.startsWith(`${lEn.speaker} ·`), false, `Stage ${stageNum} EN line[${i}] must not duplicate speaker prefix: ${lEn.text}`);
      if (lRu.avatar) {
        const file = lRu.avatar.replace(/^assets\/characters\//, '');
        assert.ok(validCharFiles.has(file), `Stage ${stageNum} line[${i}] portrait must exist: ${lRu.avatar}`);
      } else {
        assert.ok(lRu.initials && lEn.initials, `Stage ${stageNum} line[${i}] without portrait must provide CSS initials`);
      }
      for (const s of [scRu.kicker, scRu.title, scRu.cta, lRu.speaker, lRu.text, scEn.kicker, scEn.title, scEn.cta, lEn.speaker, lEn.text]) {
        assert.equal(placeholderRe.test(s), false, `Stage ${stageNum} unresolved placeholder: ${s}`);
        if (stageNum >= 4) {
          assert.equal(slashCommandRe.test(s), false, `Stage ${stageNum} Act 2-3 /command spoiler in scene: ${s}`);
        }
      }
      for (const s of [scEn.kicker, scEn.title, scEn.cta, lEn.speaker, lEn.text]) {
        assert.equal(cyrillicRe.test(s), false, `Stage ${stageNum} EN Cyrillic leak: ${s}`);
      }
    }

    const ruJoined = scRu.lines.map((l) => l.text).join(' ');
    const enJoined = scEn.lines.map((l) => l.text).join(' ');
    if (stageNum === 2) {
      assert.equal(scRu.lines.length, 3, 'Stage 2 hooks-mail must glue Denis + Bot + Matt cue');
      assert.match(ruJoined, /четырнадцать багов.*четырнадцать писем.*HOOKS-201/is);
      assert.match(enJoined, /Fourteen bugs.*fourteen emails.*HOOKS-201/is);
    }
    if (stageNum === 3) {
      assert.match(ruJoined, /E42|HOOKS-203/);
      assert.match(enJoined, /E42|HOOKS-203/);
    }
    if (stageNum === 5) {
      assert.match(ruJoined, /скидк.*CAC.*EBITDA/is);
      assert.match(enJoined, /discount.*CAC.*EBITDA/is);
    }
    if (stageNum === 6) {
      assert.match(ruJoined, /AUTH-42/);
      assert.match(enJoined, /AUTH-42/);
    }
    if (stageNum === 8) {
      assert.match(ruJoined, /4%.*9%|9%.*4%/);
      assert.match(enJoined, /4%.*9%|9%.*4%/);
      assert.match(ruJoined, /парол.*демосред|парол.*Бот/i);
      assert.match(enJoined, /password.*Bot|demo password/i);
      assert.match(ruJoined, /обсуждали/i);
      assert.match(enJoined, /talked about/i);
      const irinaLine = scRu.lines.find((l) => l.author === 'irina');
      assert.ok(irinaLine && !irinaLine.avatar && irinaLine.initials, 'Stage 8 churn-intro must include Irina CSS initials avatar');
    }
    if (stageNum === 9) {
      assert.equal(scRu.lines.length, 4);
      assert.match(ruJoined, /следующую пятницу/i);
      assert.match(enJoined, /next Friday/i);
    }
  }

  // Reusable special visual variant support for Ticket 07's bot-back scene
  startCampaign(api, 17, { stageIndex: 7 });
  const st8 = api.state();
  st8.project.scenes.push({
    id: 'bot-back',
    stage: 8,
    lines: [
      { author: 'denis', key: 'wizardDenis' },
      { author: 'bot', key: 'wizardBot' },
      { author: 'matt', key: 'wizardMatt' },
    ],
  });
  api.restore(st8);
  const bbRu = getViewModel(api.state(), 'ru').project.scenes.find((s) => s.id === 'bot-back');
  const bbEn = getViewModel(api.state(), 'en').project.scenes.find((s) => s.id === 'bot-back');
  assert.ok(bbRu && bbEn, 'bot-back scene must render in projectView');
  assert.equal(bbRu.lines.find((l) => l.author === 'bot')?.visual, 'bot-back');
  assert.equal(bbEn.lines.find((l) => l.author === 'bot')?.visual, 'bot-back');
  assert.ok(bbRu.title && bbEn.title && bbRu.kicker && bbEn.kicker);
  assert.equal(cyrillicRe.test(`${bbEn.kicker} ${bbEn.title} ${bbEn.cta}`), false);

  // Side mode isolation: roguelite_v1 and ship_week_v2 have no project.openerScene
  const dailyState = GAME_RULES.makeDailyState('2026-01-02', { rand: () => 0.42 }, {});
  assert.equal(getViewModel(dailyState, 'ru').project, undefined);
});

test('Stage Clarity Ticket 07: lastStageDebrief.closeBark on clean transitions (Stages 1, 2, 4, 7 billNoMove, 8, 9), Stage 8 churnShow bug fix, payoff scene metadata & Stage 10 callbacks', () => {
  const { api } = loadKernel();
  const { seed, trace } = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url)));
  const cyrillicRe = /[А-Яа-яЁё]/;
  const placeholderRe = /\{[a-zA-Z0-9_]+\}/;
  const validCharFiles = new Set(
    readdirSync(new URL('../../public/play/assets/characters/', import.meta.url)).filter((f) => f.endsWith('.webp')),
  );

  // 1. Walk canonical path.json and collect lastStageDebrief.closeBark on Stages 1, 2, 4, 7, 9
  api.reset(seed);
  const seenCloseBarks = new Map();
  for (const act of trace) {
    const prevStage = api.state().mission.num;
    assert.ok(api.step(act), `path.json step failed: ${act}`);
    const curStage = api.state().mission.num;
    if (curStage !== prevStage && !seenCloseBarks.has(prevStage)) {
      const vmRu = getViewModel(api.state(), 'ru');
      const vmEn = getViewModel(api.state(), 'en');
      seenCloseBarks.set(prevStage, { ru: vmRu.lastStageDebrief?.closeBark || null, en: vmEn.lastStageDebrief?.closeBark || null });
    }
  }

  const expectedFromPath = [
    { stage: 1, speaker: 'bot', ruRe: /Кнопка есть.*знаю.*делает/i, enRe: /button.*know what it does/i },
    { stage: 2, speaker: 'denis', ruRe: /первую попавшуюся/i, enRe: /take the first one/i },
    { stage: 4, speaker: 'lena', ruRe: /сумма в корзине сходится/i, enRe: /cart total adds up/i },
    { stage: 7, speaker: 'denis', ruRe: /Без переезда.*Настроение улучшилось/i, enRe: /No migration today.*feel better/i },
    { stage: 9, speaker: 'bot', ruRe: /Чеки готовы.*Мэтт/i, enRe: /Receipts ready.*Matt/i },
  ];
  for (const exp of expectedFromPath) {
    const got = seenCloseBarks.get(exp.stage);
    assert.ok(got && got.ru && got.en, `Stage ${exp.stage} clean transition must populate lastStageDebrief.closeBark in RU & EN`);
    assert.equal(got.ru.speaker, exp.speaker, `Stage ${exp.stage} closeBark speaker`);
    assert.equal(got.en.speaker, exp.speaker, `Stage ${exp.stage} EN closeBark speaker`);
    assert.ok(got.ru.speakerName && got.en.speakerName, `Stage ${exp.stage} closeBark speakerName required`);
    assert.match(got.ru.text, exp.ruRe, `Stage ${exp.stage} RU closeBark mismatch: ${got.ru.text}`);
    assert.match(got.en.text, exp.enRe, `Stage ${exp.stage} EN closeBark mismatch: ${got.en.text}`);
    assert.equal(cyrillicRe.test(`${got.en.speakerName} ${got.en.text}`), false, `Stage ${exp.stage} EN closeBark leaked Cyrillic`);
    assert.equal(placeholderRe.test(`${got.ru.text} ${got.en.text}`), false);
    assert.ok(validCharFiles.has(`${got.ru.speaker}-${got.ru.emotion}.webp`), `Stage ${exp.stage} closeBark portrait missing: ${got.ru.speaker}-${got.ru.emotion}.webp`);
  }

  // 2. Stage 8 clean pass (using /clear instead of /compact) preserves bark_churn_done + fixes churnShow bug on /grill-with-docs & /grill-me
  startCampaign(api, 17, { stageIndex: 7 });
  assert.ok(api.step('questionnaire'));
  assert.ok(api.step('wizard'));
  const stAfterWiz = api.state();
  assert.ok(stAfterWiz.project.scenes.some((s) => s.id === 'bot-back'), 'Stage 8 /wizard must archive bot-back scene');
  assert.ok(api.step('clear'));

  // Check /grill-me oral path does NOT emit Irina's churnShow as Bot bark
  const snapBeforeGrill = api.snapshot();
  assert.ok(api.step('grill-me'));
  const oralRu = getViewModel(api.state(), 'ru').feedback.bark;
  const oralEn = getViewModel(api.state(), 'en').feedback.bark;
  assert.equal(oralRu.speaker, 'bot');
  assert.doesNotMatch(oralRu.text, /Покажи дробь/i, 'Stage 8 /grill-me must not assign Irina churnShow to Bot');
  assert.doesNotMatch(oralEn.text, /Show me the fraction/i, 'Stage 8 EN /grill-me must not assign Irina churnShow to Bot');
  assert.equal(cyrillicRe.test(oralEn.text), false);

  // Restore and check /grill-with-docs path
  api.restore(snapBeforeGrill);
  assert.ok(api.step({ id: 'grill', target: 'cohort' }));
  const grillRu = getViewModel(api.state(), 'ru').feedback.bark;
  const grillEn = getViewModel(api.state(), 'en').feedback.bark;
  assert.equal(grillRu.speaker, 'bot');
  assert.doesNotMatch(grillRu.text, /Покажи дробь/i, 'Stage 8 /grill-with-docs must not assign Irina churnShow to Bot');
  assert.doesNotMatch(grillEn.text, /Show me the fraction/i, 'Stage 8 EN /grill-with-docs must not assign Irina churnShow to Bot');
  assert.equal(cyrillicRe.test(grillEn.text), false);

  // Clean finish Stage 8 -> Stage 9 preserves bark_churn_done in lastStageDebrief.closeBark
  assert.ok(api.step('handoff'));
  assert.ok(api.step('implement'));
  if (api.state().mission.pendingReviewChoice) assert.ok(api.step('review_fix'));
  if (api.state().mission.num === 8 && api.state().mission.retroWindow) assert.ok(api.step('retro_skip'));
  assert.equal(api.state().mission.num, 9);
  const s8CloseRu = getViewModel(api.state(), 'ru').lastStageDebrief?.closeBark;
  const s8CloseEn = getViewModel(api.state(), 'en').lastStageDebrief?.closeBark;
  assert.ok(s8CloseRu && s8CloseEn, 'Stage 8 clean pass must populate lastStageDebrief.closeBark');
  assert.equal(s8CloseRu.speaker, 'lena');
  assert.match(s8CloseRu.text, /одна формула на всех/i);
  assert.match(s8CloseEn.text, /One formula we can all agree on/i);
  // Irina's churnShow remains intact inside denis-fraction scene
  const denisFracRu = getViewModel(api.state(), 'ru').project.scenes.find((s) => s.id === 'denis-fraction');
  assert.ok(denisFracRu && denisFracRu.lines.some((l) => l.author === 'irina' && /Покажи дробь/i.test(l.text)));

  // 3. Payoff scene titles & visuals in projectView: six-copies, guest-99, third-coupon, bot-back, receipt-mismatch, receipt-saved
  startCampaign(api, 17, { stageIndex: 5 });
  assert.ok(api.step('research'));
  assert.ok(api.step('clear'));
  assert.ok(api.step('arch'));
  const sixRu = getViewModel(api.state(), 'ru').project.scenes.find((s) => s.id === 'six-copies');
  const sixEn = getViewModel(api.state(), 'en').project.scenes.find((s) => s.id === 'six-copies');
  assert.ok(sixRu && sixEn && sixRu.isOpener === false, 'Stage 6 /arch must archive six-copies payoff scene');
  assert.notEqual(sixRu.title, getViewModel(api.state(), 'ru').project.scenes.find((s) => s.id === 'auth-intro').title, 'six-copies must have its own distinct scene title');
  assert.equal(cyrillicRe.test(`${sixEn.title} ${sixEn.lines.map((l) => l.text).join(' ')}`), false);

  // Stage 9 receipt-mismatch & receipt-saved titles
  startCampaign(api, 17, { stageIndex: 8 });
  for (const act of ['wait-what', 'subagent', { id: 'grill', target: 'raw' }, 'to-spec', 'to-tickets']) {
    assert.ok(api.step(act), `Stage 9 setup ${act}`);
  }
  const s9Fork = api.snapshot();
  assert.ok(api.step('implement-spec'));
  const mismatchRu = getViewModel(api.state(), 'ru').project.scenes.find((s) => s.id === 'receipt-mismatch');
  const mismatchEn = getViewModel(api.state(), 'en').project.scenes.find((s) => s.id === 'receipt-mismatch');
  assert.ok(mismatchRu && mismatchEn && mismatchRu.isOpener === false, 'Stage 9 failed integration must archive receipt-mismatch');
  assert.notEqual(mismatchRu.title, getViewModel(api.state(), 'ru').project.scenes.find((s) => s.id === 'next-friday').title);
  assert.equal(cyrillicRe.test(`${mismatchEn.title} ${mismatchEn.lines.map((l) => l.text).join(' ')}`), false);

  let savedRu = null;
  let savedEn = null;
  for (let s9Seed = 1; s9Seed <= 30 && !savedRu; s9Seed += 1) {
    startCampaign(api, s9Seed, { stageIndex: 8 });
    for (const act of ['wait-what', 'subagent', { id: 'grill', target: 'raw' }, 'to-spec', 'to-tickets', 'subagent', 'implement-spec']) {
      assert.ok(api.step(act), `Stage 9 saved setup seed=${s9Seed} ${act}`);
    }
    if (api.state().mission.pendingReviewChoice) continue;
    savedRu = getViewModel(api.state(), 'ru').project.scenes.find((s) => s.id === 'receipt-saved') || null;
    savedEn = getViewModel(api.state(), 'en').project.scenes.find((s) => s.id === 'receipt-saved') || null;
  }
  assert.ok(savedRu && savedEn && savedRu.isOpener === false, 'Stage 9 contract-check save must archive receipt-saved');
  assert.notEqual(savedRu.title, getViewModel(api.state(), 'ru').project.scenes.find((s) => s.id === 'next-friday').title);
  assert.equal(cyrillicRe.test(`${savedEn.title} ${savedEn.lines.map((l) => l.text).join(' ')}`), false);

  // 4. Stage 10 callbacks: demo-chair, demo-thumb, demo-98, demoMeetRepeat fire when prerequisites were seen
  api.reset(seed);
  for (const act of trace) {
    if (api.state().mission.num === 10) break;
    assert.ok(api.step(act), `callback setup ${act}`);
  }
  const st10 = api.state();
  for (const id of ['checkout-clicks', 'third-coupon', 'guest-99']) {
    if (!st10.project.seen.includes(id)) st10.project.seen.push(id);
  }
  api.restore(st10);
  const stage10Build = [
    { id: 'questionnaire', target: 'pilot' }, 'research', 'clear', 'wayfinder',
    'prototype', 'wayfinder_pick_visibility', { id: 'wayfinder_pick_audience', target: 'pilot' },
    'to-spec', 'to-tickets', 'wizard', 'implement-spec',
  ];
  for (const act of stage10Build) assert.ok(api.step(act), `s10 build ${act.id || act}`);
  assert.ok(api.step('begin-demo'));
  assert.equal(api.state().mission.release.demo.reaction, 'demo-chair', 'third-coupon must unlock demo-chair callback');
  assert.ok(api.step({ id: 'begin-demo', target: 'welcome' }));
  assert.equal(api.state().mission.release.demo.reaction, 'demo-thumb', 'demo-chair must unlock demo-thumb callback');
  for (const target of ['save', 'pay', 'pay', 'confirm', 'receipt', 'repeat', 'parallel', 'partner', 'discount']) {
    assert.ok(api.step({ id: 'begin-demo', target }), `demo ${target}`);
  }
  assert.equal(api.state().mission.release.demo.reaction, 'demo-98', 'guest-99 must unlock demo-98 callback');
  for (const target of ['report', 'formula', 'exit', 'refund', 'buyer', 'decision', 'pilot', 'launch-approved']) {
    assert.ok(api.step({ id: 'begin-demo', target }), `demo finish ${target}`);
  }
  assert.equal(api.status(), 'won');
  const endRu = getViewModel(api.state(), 'ru').campaign.ending;
  const endEn = getViewModel(api.state(), 'en').campaign.ending;
  assert.match(endRu.comic[0].text, /понедельник.*трижды.*двух/i, 'checkout-clicks + doubleClick must trigger demoMeetRepeat (RU)');
  assert.match(endEn.comic[0].text, /Monday.*three times.*twice/i, 'checkout-clicks + doubleClick must trigger demoMeetRepeat (EN)');
});

test('Stage Clarity Ticket 08 (Slice 1): dead Practice Mode checks removed while legacy st.practiceMode save guard and side-mode isolation remain intact', () => {
  // 1. evaluateOutcomeTrophies ignores dead campaign.practiceMode and gates full-week trophies solely by startStage > 1
  const withStalePracticeFlag = {
    status: 'won',
    campaign: { startStage: 1, practiceMode: true, hardcoreQualified: false, epilogue: { id: 'architect' } },
    trail: { tornadoHits: 0, maxCleanBoundaryStreak: 3 },
    shelf: [{ id: 'glossary' }],
    rank: { rank: 'A' },
  };
  const trophiesFull = RULES_MOD.evaluateOutcomeTrophies(withStalePracticeFlag);
  assert.ok(trophiesFull.includes('zen_master'), 'dead practiceMode flag must no longer block full-week zen_master');
  assert.ok(trophiesFull.includes('clean_boundary'), 'dead practiceMode flag must no longer block full-week clean_boundary');

  const withLateStart = {
    ...withStalePracticeFlag,
    campaign: { startStage: 6, hardcoreQualified: false, epilogue: null },
  };
  const trophiesPartial = RULES_MOD.evaluateOutcomeTrophies(withLateStart);
  assert.equal(trophiesPartial.includes('zen_master'), false, 'startStage > 1 must still withhold zen_master');
  assert.equal(trophiesPartial.includes('clean_boundary'), false, 'startStage > 1 must still withhold clean_boundary');

  // 2. computeEpilogueArchetype no longer treats dead mode === "practice" as Ship Week
  const deadPracticeEpilogue = computeEpilogueArchetype({
    mode: 'practice',
    repoHealth: 80,
    shelf: {},
    trail: { denisHacksUsed: 2, tornadoHits: 0, reviewBounces: 0 },
  });
  assert.equal(deadPracticeEpilogue.id, 'king_of_duct_tape', 'mode === "practice" must not enter the Ship Week branch');

  // 3. levels.json contains no stale practice* keys
  const levels = JSON.parse(readFileSync(new URL('../fixtures/levels.json', import.meta.url), 'utf8'));
  const collectPracticeKeys = (obj, path = '') => {
    const hits = [];
    if (!obj || typeof obj !== 'object') return hits;
    for (const [k, v] of Object.entries(obj)) {
      const next = path ? `${path}.${k}` : k;
      if (/practice/i.test(k)) hits.push(next);
      if (v && typeof v === 'object') hits.push(...collectPracticeKeys(v, next));
    }
    return hits;
  };
  assert.deepEqual(collectPracticeKeys(levels), [], 'levels.json must not retain stale practice* fields');

  // 4. rules.js and scenarios.js contain no live practiceMode / mode === "practice" checks; main.js keeps st.practiceMode save guard
  const rulesSrc = readFileSync(new URL('../../public/play/rules.js', import.meta.url), 'utf8');
  const scenariosSrc = readFileSync(new URL('../../public/play/scenarios.js', import.meta.url), 'utf8');
  const mainSrc = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');
  assert.equal(/\bpracticeMode\b/.test(rulesSrc), false, 'rules.js must not check practiceMode');
  assert.equal(/mode\s*===\s*['"]practice['"]/.test(scenariosSrc), false, 'scenarios.js must not check mode === "practice"');
  assert.match(mainSrc, /\|\|\s*st\.practiceMode/, 'main.js must keep st.practiceMode legacy save rejection');
});

test('Stage Clarity Ticket 08 (Slice 2): full 10-stage RU/EN parity, <=110 mission briefs & speaker parity, zero Act 2-3 /command spoilers, spoiler-free #card-info + wayfinder_pick_*, and side-mode isolation', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const { api } = loadKernel();
  const cyrillicRe = /[А-Яа-яЁё]/;
  const placeholderRe = /\{[a-zA-Z0-9_]+\}/;
  const slashCommandRe = /(^|[\s(«"'`])\/[a-z][a-z0-9-]*/i;
  // Detect accidental multi-word English prose leaked into RU copy (ignoring code/IDs/commands/filenames)
  const ruEnglishProseRe = /\b(?:the|this|that|with|from|into|without|before|after|stage|goal|situation|button|click|press|choose|check|verify|review|should|must)\s+[a-z]{3,}/i;
  const openerStages = new Set([2, 3, 5, 6, 8, 9]);
  const comicStages = new Set([1, 4, 7, 10]);

  const assertCleanText = (ruText, enText, label, { forbidCommands = false } = {}) => {
    assert.equal(typeof ruText, 'string', `${label}: RU must be a string`);
    assert.equal(typeof enText, 'string', `${label}: EN must be a string`);
    assert.ok(ruText.trim().length > 0, `${label}: RU must be non-empty`);
    assert.ok(enText.trim().length > 0, `${label}: EN must be non-empty`);
    assert.equal(placeholderRe.test(ruText), false, `${label}: unresolved placeholder in RU: "${ruText}"`);
    assert.equal(placeholderRe.test(enText), false, `${label}: unresolved placeholder in EN: "${enText}"`);
    assert.equal(cyrillicRe.test(enText), false, `${label}: Cyrillic leak in EN: "${enText}"`);
    assert.equal(ruEnglishProseRe.test(ruText), false, `${label}: English prose leak in RU: "${ruText}"`);
    if (forbidCommands) {
      assert.equal(slashCommandRe.test(ruText), false, `${label}: Act 2-3 /command spoiler in RU: "${ruText}"`);
      assert.equal(slashCommandRe.test(enText), false, `${label}: Act 2-3 /command spoiler in EN: "${enText}"`);
    }
  };

  for (let stageIdx = 0; stageIdx < 10; stageIdx += 1) {
    const stageNum = stageIdx + 1;
    const isAct23 = stageNum >= 4;
    startCampaign(api, 1000, { stageIndex: stageIdx });
    const S = api.state();
    const vmRu = getViewModel(S, 'ru');
    const vmEn = getViewModel(S, 'en');

    // 1. #mission-text budget (<= 110 chars ADR 0004) & speaker parity
    const introRu = stageNum === 2 ? ru.inboxBrief : stageNum === 3 ? ru.raceBrief : vmRu.mission.intro?.text;
    const introEn = stageNum === 2 ? en.inboxBrief : stageNum === 3 ? en.raceBrief : vmEn.mission.intro?.text;
    assertCleanText(introRu, introEn, `Stage ${stageNum} mission brief`);
    assert.ok(introRu.length <= 110, `Stage ${stageNum} RU #mission-text > 110 (${introRu.length}): "${introRu}"`);
    assert.ok(introEn.length <= 110, `Stage ${stageNum} EN #mission-text > 110 (${introEn.length}): "${introEn}"`);
    assert.equal(vmRu.mission.intro?.speaker, vmEn.mission.intro?.speaker, `Stage ${stageNum} speaker mismatch`);
    if (stageNum === 1) {
      assert.equal(vmRu.mission.intro?.speaker, 'lena', 'Stage 1 speaker must be Lena');
      assert.doesNotMatch(introRu, /Денис|Бот/, 'Stage 1 RU opening must be Lena without Denis/Bot');
      assert.doesNotMatch(introEn, /Denis|Bot/, 'Stage 1 EN opening must be Lena without Denis/Bot');
    }

    // 2. Starter #news summary (all 10 stages)
    assert.ok(vmRu.mission.stageSummary && vmEn.mission.stageSummary, `Stage ${stageNum}: stageSummary missing`);
    assertCleanText(
      vmRu.mission.stageSummary.situation,
      vmEn.mission.stageSummary.situation,
      `Stage ${stageNum} stageSummary.situation`,
      { forbidCommands: isAct23 },
    );
    assertCleanText(
      vmRu.mission.stageSummary.goal,
      vmEn.mission.stageSummary.goal,
      `Stage ${stageNum} stageSummary.goal`,
      { forbidCommands: isAct23 },
    );

    // 3. Inline Stage Goals on Stages 2-9 (null on 1 & 10; shelfTrack null on 2-10)
    if (stageNum >= 2 && stageNum <= 9) {
      assert.equal(vmRu.mission.shelfTrack, null, `Stage ${stageNum}: shelfTrack must stay null`);
      assert.ok(vmRu.mission.stageGoals && vmEn.mission.stageGoals, `Stage ${stageNum}: stageGoals missing`);
      assert.ok(vmRu.mission.stageGoals.steps.length >= 2, `Stage ${stageNum}: stageGoals must have >= 2 steps`);
      assert.equal(vmRu.mission.stageGoals.steps.length, vmEn.mission.stageGoals.steps.length);
      for (let i = 0; i < vmRu.mission.stageGoals.steps.length; i += 1) {
        const sr = vmRu.mission.stageGoals.steps[i];
        const se = vmEn.mission.stageGoals.steps[i];
        assertCleanText(sr.label, se.label, `Stage ${stageNum} stageGoals[${i}].label`, { forbidCommands: isAct23 });
        if (sr.detail || se.detail) {
          assertCleanText(sr.detail, se.detail, `Stage ${stageNum} stageGoals[${i}].detail`, { forbidCommands: isAct23 });
        }
      }
    } else {
      assert.equal(vmRu.mission.stageGoals, null, `Stage ${stageNum}: stageGoals must be null`);
    }

    // 4. Context Stack block narrative stories (all 10 stages)
    assert.ok(vmRu.stack.length > 0, `Stage ${stageNum}: expected starting stack blocks`);
    assert.equal(vmRu.stack.length, vmEn.stack.length);
    for (let i = 0; i < vmRu.stack.length; i += 1) {
      assertCleanText(
        vmRu.stack[i].story,
        vmEn.stack[i].story,
        `Stage ${stageNum} stack[${i}].story`,
        { forbidCommands: isAct23 },
      );
    }

    // 5. Project Brief Dossier (all 10 stages: cast, clues, weekMap)
    const dosRu = vmRu.project?.dossier;
    const dosEn = vmEn.project?.dossier;
    assert.ok(dosRu && dosEn, `Stage ${stageNum}: project.dossier missing`);
    assert.ok(dosRu.cast.length >= 2 && dosRu.cast.length === dosEn.cast.length, `Stage ${stageNum}: dossier.cast parity`);
    for (let i = 0; i < dosRu.cast.length; i += 1) {
      assertCleanText(dosRu.cast[i].stance, dosEn.cast[i].stance, `Stage ${stageNum} dossier.cast[${i}].stance`, { forbidCommands: isAct23 });
    }
    assert.ok(dosRu.clues.length >= 1 && dosRu.clues.length === dosEn.clues.length, `Stage ${stageNum}: dossier.clues parity`);
    for (let i = 0; i < dosRu.clues.length; i += 1) {
      assertCleanText(dosRu.clues[i].title, dosEn.clues[i].title, `Stage ${stageNum} dossier.clues[${i}].title`, { forbidCommands: isAct23 });
      assertCleanText(dosRu.clues[i].desc, dosEn.clues[i].desc, `Stage ${stageNum} dossier.clues[${i}].desc`, { forbidCommands: isAct23 });
    }
    assert.equal(dosRu.weekMap.length, 10, `Stage ${stageNum}: dossier.weekMap must list 10 stages`);
    assert.equal(dosEn.weekMap.length, 10);
    const activeSlotRu = dosRu.weekMap[stageIdx];
    const activeSlotEn = dosEn.weekMap[stageIdx];
    assert.equal(activeSlotRu.status, 'current');
    assertCleanText(activeSlotRu.title, activeSlotEn.title, `Stage ${stageNum} weekMap[current].title`, { forbidCommands: isAct23 });
    if (activeSlotRu.summary || activeSlotEn.summary) {
      assertCleanText(activeSlotRu.summary, activeSlotEn.summary, `Stage ${stageNum} weekMap[current].summary`, { forbidCommands: isAct23 });
    }

    // 6. Opener Office Scenes on non-comic stages (2, 3, 5, 6, 8, 9); none on comic stages (1, 4, 7, 10)
    const openersRu = (vmRu.project?.scenes || []).filter((s) => s.stage === stageNum && s.isOpener);
    const openersEn = (vmEn.project?.scenes || []).filter((s) => s.stage === stageNum && s.isOpener);
    if (openerStages.has(stageNum)) {
      assert.equal(openersRu.length, 1, `Stage ${stageNum}: expected 1 opener scene`);
      assert.equal(openersEn.length, 1);
      assert.ok(openersRu[0].lines.length >= 2 && openersRu[0].lines.length <= 5, `Stage ${stageNum} opener line count`);
      assert.equal(openersRu[0].lines.length, openersEn[0].lines.length);
      assertCleanText(openersRu[0].title, openersEn[0].title, `Stage ${stageNum} opener.title`, { forbidCommands: isAct23 });
      for (let i = 0; i < openersRu[0].lines.length; i += 1) {
        assertCleanText(
          openersRu[0].lines[i].text,
          openersEn[0].lines[i].text,
          `Stage ${stageNum} opener.lines[${i}]`,
          { forbidCommands: isAct23 },
        );
      }
    } else if (comicStages.has(stageNum)) {
      assert.equal(openersRu.length, 0, `Comic Stage ${stageNum}: must not archive an opener Office Scene`);
    }

    // 7. Card-face neutral effects on Stages 2-10
    if (stageNum >= 2) {
      const focusedRu = vmRu.actions.focused || [];
      const focusedEn = vmEn.actions.focused || [];
      assert.equal(focusedRu.length, focusedEn.length);
      for (let i = 0; i < focusedRu.length; i += 1) {
        assertCleanText(
          focusedRu[i].cardEffect,
          focusedEn[i].cardEffect,
          `Stage ${stageNum} card[${focusedRu[i].id}].cardEffect`,
          { forbidCommands: true },
        );
      }
    }
  }

  // 8. #card-info spoiler hygiene & Stage 10 wayfinder_pick_* reachability
  startCampaign(api, 1000, { stageIndex: 4 }); // Stage 5
  assert.notEqual(RULES_MOD.resolveLearnCopyKey(api.state(), 'grill-me', 'not', 'ru'), 'pitchNoDocs');
  startCampaign(api, 1000, { stageIndex: 7 }); // Stage 8
  assert.notEqual(RULES_MOD.resolveLearnCopyKey(api.state(), 'questionnaire', 'not', 'ru'), 'surveyWrong');
  startCampaign(api, 1000, { stageIndex: 9 }); // Stage 10
  assert.notEqual(RULES_MOD.resolveLearnCopyKey(api.state(), 'research', 'not', 'ru'), 'relFacts');
  assert.ok(api.step({ id: 'questionnaire', target: 'pilot' }));
  assert.ok(api.step('research'));
  assert.ok(api.step('clear'));
  assert.ok(api.step('wayfinder'));
  const wfBranches = ['wayfinder_pick_visibility', 'wayfinder_pick_confirmation', 'wayfinder_pick_audience'];
  const resolvedStageKeys = new Set();
  for (const branchId of wfBranches) {
    const stageKey = RULES_MOD.resolveLearnCopyKey(api.state(), branchId, 'stage', 'ru');
    assert.ok(stageKey && ru[stageKey] && en[stageKey], `${branchId} must resolve a dedicated stageContext key, got ${stageKey}`);
    assert.notEqual(stageKey, 'learn_wayfinder_when', `${branchId} must not fall back to generic wayfinder copy`);
    assertCleanText(ru[stageKey], en[stageKey], `${branchId} stageContext`);
    resolvedStageKeys.add(stageKey);
  }
  assert.equal(resolvedStageKeys.size, wfBranches.length, 'each wayfinder_pick_* branch must resolve distinct copy');

  // 9. Strict isolation for roguelite_v1 (Free Run, Daily Grill, Dark Matt Boss) & legacy ship_week_v2
  for (const [modeLabel, state] of [
    ['Free Run', GAME_RULES.makeRunState(42, { rand: () => 0.42 }, { personaId: 'lena' })],
    ['Daily Grill', GAME_RULES.makeDailyState('2026-04-15', { rand: () => 0.42 }, {})],
    ['Dark Matt Boss', GAME_RULES.makeBossState(42, { rand: () => 0.42 }, {})],
  ]) {
    const vm = getViewModel(state, 'ru');
    assert.equal(vm.mission.stageSummary, null, `${modeLabel} must not expose ship_week_v3 stageSummary`);
    assert.equal(vm.mission.stageGoals, null, `${modeLabel} must not expose ship_week_v3 stageGoals`);
    assert.equal(vm.project, undefined, `${modeLabel} must not expose ship_week_v3 project dossier`);
  }
  startCampaign(api, 1000, { stageIndex: 1 });
  const legacyV2State = api.state();
  legacyV2State.campaignVersion = 2;
  delete legacyV2State.project;
  const legacyV2Vm = getViewModel(legacyV2State, 'ru');
  assert.equal(legacyV2Vm.mission.stageSummary, null, 'legacy ship_week_v2 must not expose ship_week_v3 stageSummary');
  assert.equal(legacyV2Vm.mission.stageGoals, null, 'legacy ship_week_v2 must not expose ship_week_v3 stageGoals');
  assert.equal(legacyV2Vm.project, undefined, 'legacy ship_week_v2 must not expose ship_week_v3 project dossier');
});

test('Stage Clarity post-review fixes: RU Dossier localization, Stage 8 oral /grill-me goal rail, Stage 10 spoiler hygiene, and releaseLesson field guard', () => {
  const { api } = loadKernel();
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. ADR 0001 — No hardcoded English leakage in RU Dossier / scenes
  startCampaign(api, 1000, { stageIndex: 1 }); // Stage 2
  const s2Ru = getViewModel(api.state(), 'ru');
  const s2En = getViewModel(api.state(), 'en');
  const supRu = s2Ru.project.dossier.cast.find((c) => c.id === 'support');
  const supEn = s2En.project.dossier.cast.find((c) => c.id === 'support');
  assert.equal(supRu.initials, 'САП');
  assert.equal(supEn.initials, 'SUP');
  const stSup = api.state();
  stSup.project.scenes.push({
    id: 'support-initials-check',
    stage: 2,
    lines: [{ author: 'support', key: 'inboxMail' }],
  });
  const hmSupRu = getViewModel(stSup, 'ru').project.scenes.find((sc) => sc.id === 'support-initials-check').lines[0];
  const hmSupEn = getViewModel(stSup, 'en').project.scenes.find((sc) => sc.id === 'support-initials-check').lines[0];
  assert.equal(hmSupRu.initials, 'САП');
  assert.equal(hmSupEn.initials, 'SUP');

  startCampaign(api, 1000, { stageIndex: 7 }); // Stage 8
  const s8Ru = getViewModel(api.state(), 'ru');
  const s8En = getViewModel(api.state(), 'en');
  assert.equal(s8Ru.project.dossier.weekMap[3].artifact, 'макет + SPEC');
  assert.equal(s8En.project.dossier.weekMap[3].artifact, 'prototype + SPEC');
  assert.equal(s8Ru.project.dossier.weekMap[6].artifact, 'BILLING-70 · карта');
  assert.equal(s8En.project.dossier.weekMap[6].artifact, 'BILLING-70 · map');
  assert.equal(s8Ru.project.dossier.clues[0].metric, '4% против 9%');
  assert.equal(s8En.project.dossier.clues[0].metric, '4% vs 9%');
  assert.doesNotMatch(ru.dossierXraySub, /\bvs\b/i, 'RU dossierXraySub must not use English "vs"');

  // 2. Stage 8 Stage Goals rail: oral /grill-me leaves churn_formula NOT done; /grill-with-docs marks it done
  assert.ok(api.step('questionnaire'));
  assert.ok(api.step('wizard'));
  assert.ok(api.step('clear'));
  const beforeGrill = api.snapshot();

  assert.ok(api.step('grill-me'));
  const oralGoal = getViewModel(api.state(), 'ru').mission.stageGoals.steps.find((s) => s.id === 'churn_formula');
  assert.equal(oralGoal.done, false, 'Oral /grill-me on Stage 8 must NOT mark churn_formula done without m.definition');
  assert.equal(oralGoal.status, 'active', 'Oral /grill-me must leave churn_formula active');

  api.restore(beforeGrill);
  assert.ok(api.step({ id: 'grill', target: 'cohort' }));
  const docsGoal = getViewModel(api.state(), 'ru').mission.stageGoals.steps.find((s) => s.id === 'churn_formula');
  assert.equal(docsGoal.done, true, '/grill-with-docs on Stage 8 must mark churn_formula done');
  assert.equal(docsGoal.status, 'done');

  // 3. Stage 10 spoiler hygiene & releaseLesson explicit field guard
  assert.equal(releaseLesson('prototype', 'stage'), 'relConfirmStage');
  assert.equal(releaseLesson('wayfinder_pick_confirmation', 'stage'), 'relConfirmStage');
  assert.equal(releaseLesson('prototype', 'not'), 'relPrototypeNot');
  assert.equal(releaseLesson('prototype', 'when'), null);
  assert.equal(releaseLesson('prototype', 'unknown'), null);
  const spoilerRe = /requires_action|два клика|two clicks|отмен|cancel|повтор|retry/i;
  assert.doesNotMatch(ru.relConfirmStage, spoilerRe, 'RU relConfirmStage must not spoil requires_action / 2-click answer');
  assert.doesNotMatch(en.relConfirmStage, spoilerRe, 'EN relConfirmStage must not spoil requires_action / 2-click answer');
  assert.ok(ru.relConfirm && en.relConfirm, 'relConfirm remains live for post-decision confirmation displays');
});

test('M2a: zero-DOM extracted module boundaries (domain-core.js, run.js, daily.js, duels.js) & re-export identity', async () => {
  const [DOMAIN_CORE, RUN_MOD, DAILY_MOD, DUELS_MOD, SOLVER_MOD] = await Promise.all([
    import('../../public/play/domain-core.js'),
    import('../../public/play/run.js'),
    import('../../public/play/daily.js'),
    import('../../public/play/duels.js'),
    import('../../public/play/solver.js'),
  ]);

  // 1. Single source of truth for MODE_POLICIES & getModePolicy across domain-core and rules
  assert.strictEqual(RULES_MOD.MODE_POLICIES, DOMAIN_CORE.MODE_POLICIES);
  assert.strictEqual(RULES_MOD.getModePolicy, DOMAIN_CORE.getModePolicy);
  assert.strictEqual(RULES_MOD.resolveMode, DOMAIN_CORE.resolveMode);
  assert.strictEqual(RULES_MOD.ZONE_THRESHOLDS, DOMAIN_CORE.ZONE_THRESHOLDS);
  assert.strictEqual(DOMAIN_CORE.getModePolicy({ mode: 'campaign', campaignVersion: 3 }), DOMAIN_CORE.MODE_POLICIES.ship_week_v3);
  assert.strictEqual(DOMAIN_CORE.getModePolicy({ mode: 'campaign', campaignVersion: 2 }), DOMAIN_CORE.MODE_POLICIES.ship_week_v2);
  assert.strictEqual(DOMAIN_CORE.getModePolicy({ mode: 'run' }), DOMAIN_CORE.MODE_POLICIES.roguelite_v1);
  assert.strictEqual(DOMAIN_CORE.getModePolicy({ mode: 'daily' }), DOMAIN_CORE.MODE_POLICIES.roguelite_v1);
  assert.strictEqual(DOMAIN_CORE.getModePolicy({ mode: 'boss' }), DOMAIN_CORE.MODE_POLICIES.roguelite_v1);

  // Solver handles observations without O.policy via shared domain-core getModePolicy
  const obsAct = SOLVER_MOD.chooseOptimalAction(
    { mode: 'run', runActive: true, runPhase: 'map', runDay: 1, runChoices: [{ type: 'prod_bug' }, { type: 'debt_audit' }], repoHealth: 60, unresolvedDebt: 1 },
    ['choose_node_0', 'choose_node_1'],
  );
  assert.equal(obsAct, 'choose_node_1');

  // 2. PRNG / FNV-1a determinism
  assert.equal(DOMAIN_CORE.fnv1a32('2026-12-08'), DOMAIN_CORE.fnv1a32('2026-12-08'));
  assert.notEqual(DOMAIN_CORE.fnv1a32('2026-12-08'), DOMAIN_CORE.fnv1a32('2026-12-09'));
  const rA = DOMAIN_CORE.makeDeterministicRand(42, 7);
  const rB = DOMAIN_CORE.makeDeterministicRand(42, 7);
  assert.deepEqual([rA(), rA(), rA()], [rB(), rB(), rB()]);
  assert.deepEqual(
    DOMAIN_CORE.shuffleDeterministic([1, 2, 3, 4, 5], 99, 11),
    DOMAIN_CORE.shuffleDeterministic([1, 2, 3, 4, 5], 99, 11),
  );

  // 3. run.js boundary & re-export identity
  assert.strictEqual(SCENARIOS_MOD.RUN_NODE_TYPES, RUN_MOD.RUN_NODE_TYPES);
  assert.strictEqual(SCENARIOS_MOD.MID_STAGE_EVENTS, RUN_MOD.MID_STAGE_EVENTS);
  assert.strictEqual(SCENARIOS_MOD.DENIS_HACKS, RUN_MOD.DENIS_HACKS);
  assert.strictEqual(SCENARIOS_MOD.LENA_CAPRICES, RUN_MOD.LENA_CAPRICES);
  assert.strictEqual(SCENARIOS_MOD.buildRunDayFork, RUN_MOD.buildRunDayFork);
  assert.strictEqual(SCENARIOS_MOD.buildRunNodeMission, RUN_MOD.buildRunNodeMission);
  assert.strictEqual(RULES_MOD.countClearedOvertimeDays, RUN_MOD.countClearedOvertimeDays);
  assert.strictEqual(RULES_MOD.isFreeRunVictoryLocked, RUN_MOD.isFreeRunVictoryLocked);
  const fork = RUN_MOD.buildRunDayFork(7, 1, [], 0, { locale: 'en' });
  assert.equal(fork.length, 2);
  assert.equal(RUN_MOD.getOvertimeSmartMax(2), 80);

  // 4. daily.js boundary & re-export identity
  assert.strictEqual(SCENARIOS_MOD.DAILY_MODIFIERS, DAILY_MOD.DAILY_MODIFIERS);
  assert.strictEqual(SCENARIOS_MOD.getDailyInfo, DAILY_MOD.getDailyInfo);
  assert.strictEqual(SCENARIOS_MOD.buildDailyArchiveEntries, DAILY_MOD.buildDailyArchiveEntries);
  assert.strictEqual(SCENARIOS_MOD.buildDailyQueue, DAILY_MOD.buildDailyQueue);
  assert.equal(DAILY_MOD.DAILY_ROTATION.length, DAILY_MOD.DAILY_MODIFIERS.length);
  const archive = DAILY_MOD.buildDailyArchiveEntries('2026-06-15', {}, 'en', 7);
  assert.equal(archive.length, 7);
  assert.equal(new Set(archive.map((e) => e.modifierId)).size, 7);

  // 5. duels.js boundary & re-export identity
  assert.strictEqual(RULES_MOD.DUEL_PAYLOAD_VERSION, DUELS_MOD.DUEL_PAYLOAD_VERSION);
  assert.strictEqual(RULES_MOD.encodeDuelPayload, DUELS_MOD.encodeDuelPayload);
  assert.strictEqual(RULES_MOD.decodeDuelPayload, DUELS_MOD.decodeDuelPayload);
  assert.strictEqual(RULES_MOD.buildDuelBannerData, DUELS_MOD.buildDuelBannerData);
  assert.strictEqual(RULES_MOD.buildDuelVerdictData, DUELS_MOD.buildDuelVerdictData);
  const encoded = DUELS_MOD.encodeDuelPayload({
    v: DUELS_MOD.DUEL_PAYLOAD_VERSION,
    ruleset: DUELS_MOD.DUEL_RULESET_VERSION,
    mode: 'daily',
    date: '2026-06-15',
    score: 210,
    rank: 'S',
    hp: 100,
    moves: 11,
  });
  const decoded = DUELS_MOD.decodeDuelPayload(encoded);
  assert.equal(decoded.mode, 'daily');
  assert.equal(decoded.date, '2026-06-15');
  assert.equal(decoded.score, 210);
});

test('M2a: unified forecast cache determinism, invalidation, non-mutation, non-RNG-spoiling, and run/daily Codex support', () => {
  CODEX_MOD.clearForecastCache();

  // 1. Run mode: cache hits avoid repeated rulesApi.apply, live S/_rng never mutates, and invalidation works
  const { api } = loadKernel();
  api.restore(GAME_RULES.makeRunState(11, { rand: () => 0.5 }, { personaId: 'default' }));
  assert.equal(CODEX_MOD.canShowCodexForecast(GAME_RULES, api.state(), 'clear'), false, 'Run map phase must not show Codex live forecast');

  assert.equal(api.step('choose_node_0'), true);
  const runStageState = api.state();
  const snapBefore = JSON.stringify(runStageState);
  const legalIds = GAME_RULES.actions(runStageState).map((a) => a.id);
  const probeActId = legalIds.find((id) => !['wait', 'denis_hack'].includes(id));
  assert.ok(probeActId, 'Expected a legal stage action in Run mode');
  assert.equal(CODEX_MOD.canShowCodexForecast(GAME_RULES, runStageState, probeActId), true, 'Run stage must support Codex live forecast');

  let applyCount = 0;
  const spyRules = {
    ...GAME_RULES,
    apply(state, act) {
      applyCount += 1;
      return GAME_RULES.apply(state, act);
    },
  };

  const fc1 = CODEX_MOD.buildUnifiedActionForecast(spyRules, runStageState, probeActId, { locale: 'en' });
  assert.ok(fc1 && fc1.preview && fc1.badge && fc1.tooltip && fc1.codex);
  assert.equal(applyCount, 1, 'First forecast call computes once');
  assert.equal(JSON.stringify(runStageState), snapBefore, 'Forecast must never mutate live state or _rng');

  // Repeated calls for badge, tooltip, hover, and Codex must hit cache (0 additional apply calls!)
  const p2 = CODEX_MOD.predictActionContextPreview(spyRules, runStageState, probeActId, 'en');
  const fc2 = CODEX_MOD.buildUnifiedActionForecast(spyRules, runStageState, probeActId, { locale: 'en' });
  assert.equal(applyCount, 1, 'Repeated forecast calls on identical state/locale/action must hit cache');
  assert.deepEqual(fc2.preview, fc1.preview);
  assert.deepEqual(p2, fc1.preview);
  assert.equal(fc1.badge.afterK, fc1.preview.nextK, 'Badge afterK must match preview.nextK');
  assert.equal(fc1.badge.afterZone, fc1.preview.zone, 'Badge afterZone must match preview.zone');
  assert.equal(fc1.codex.available, true, 'Run stage unified forecast must enable Codex book-forecast');
  assert.equal(fc1.codex.text, fc1.tooltip.text, 'Codex book-forecast text must share tooltip source of truth');

  // Mutating caller's returned preview must NOT corrupt cache
  p2.nextK = 9999;
  p2.removedIds.push('corrupted');
  const p3 = CODEX_MOD.predictActionContextPreview(spyRules, runStageState, probeActId, 'en');
  assert.equal(p3.nextK, fc1.preview.nextK, 'Cached forecast must be isolated from caller mutations');
  assert.equal(p3.removedIds.includes('corrupted'), false);

  // Cache invalidates on locale change and state mutation
  const fcZh = CODEX_MOD.buildUnifiedActionForecast(spyRules, runStageState, probeActId, { locale: 'zh' });
  assert.equal(applyCount, 2, 'Different locale computes a separate cache entry');
  assert.equal(fcZh.locale, 'zh');

  const mutatedState = structuredClone(runStageState);
  mutatedState.hoursLeft = Math.max(1, mutatedState.hoursLeft - 1);
  assert.notEqual(
    CODEX_MOD.getForecastStateFingerprint(mutatedState),
    CODEX_MOD.getForecastStateFingerprint(runStageState),
    'State fingerprint must change when hoursLeft mutates even without stepSeq increment',
  );
  CODEX_MOD.predictActionContextPreview(spyRules, mutatedState, probeActId, 'en');
  assert.equal(applyCount, 3, 'Mutated state must invalidate cache');

  // 2. Daily mode: live Codex forecast & batch hand forecast map across EN / ZH / RU
  const dailyState = GAME_RULES.makeDailyState('2026-06-15', { rand: () => 0.5 });
  const dailyLegal = GAME_RULES.actions(dailyState).map((a) => a.id);
  assert.equal(CODEX_MOD.canShowCodexForecast(GAME_RULES, dailyState, dailyLegal[0]), true, 'Daily stage must support Codex live forecast');
  const handMap = CODEX_MOD.getHandForecastMap(GAME_RULES, dailyState, dailyLegal, { locale: 'ru' });
  assert.ok(Object.keys(handMap).length >= 3, 'getHandForecastMap must return forecasts for legal actions');
  for (const [aid, entry] of Object.entries(handMap)) {
    assert.equal(entry.mode, 'daily');
    assert.equal(entry.rngSafe, true);
    assert.equal(entry.badge.afterK, entry.preview.nextK, `Daily ${aid} badge/preview parity`);
    assert.equal(entry.codex.available, true, `Daily ${aid} Codex forecast available`);
    assert.ok(entry.codex.text.length > 0, `Daily ${aid} Codex forecast text non-empty`);
  }

  // 3. Non-RNG-spoiling guarantee in roguelite_v1:
  // Construct a Run/Roguelite state where /implement has nonzero reviewRisk AND real apply() WOULD bounce;
  // forecast must still report reviewRisk > 0 without pre-rolling/spoiling the bounce!
  let foundBouncingRoll = false;
  for (let seed = 1; seed <= 60 && !foundBouncingRoll; seed += 1) {
    const st = makeRogueliteStageState(seed, 4);
    st.turn = 2;
    st.hoursLeft = 8;
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.bugActive = false;
    st.mission.bugFixed = true;
    st.mission.externalUnknown = false;
    st.mission.researched = true;
    st.mission.stakeholderBlocked = false;
    st.mission.questionnaireDone = true;
    st.mission.epicScale = false;
    st.mission.wayfound = true;
    st.mission.uiFog = false;
    st.mission.prototyped = true;
    st.mission.prototypeReturned = true;
    st.mission.humanWall = false;
    st.mission.wizardDone = true;
    st.mission.offRepo = false;
    st.mission.multiTicket = false;
    st.mission.grilled = true;
    st.mission.grillSource = 'shelf';
    st.shelf.glossary = true;
    st.stack = [{ id: 'risk-pad', kind: 'task', label: 'Work', tokensK: 96, noise: false, jargon: false }];
    st.contextK = 96;
    st.tokens = 96;
    st.mission.strictReview = true;
    const risk = GAME_RULES.getReviewRisk(st, 'implement');
    if (risk <= 0 || risk >= 100) continue;

    const realClone = structuredClone(st);
    const legalAct = GAME_RULES.actions(realClone).find((a) => a.id === 'implement');
    if (!legalAct) continue;
    GAME_RULES.apply(realClone, { ...legalAct });
    if (realClone.mission.pendingReviewChoice) {
      foundBouncingRoll = true;
      const fc = CODEX_MOD.buildUnifiedActionForecast(GAME_RULES, st, 'implement', { locale: 'en' });
      assert.ok(fc && fc.preview);
      assert.equal(fc.rngSafe, true);
      assert.equal(fc.preview.reviewRisk, risk, 'Forecast must report honest probabilistic reviewRisk');
      assert.equal(fc.preview.lastNotice !== 'reviewDefect', true, 'RNG-safe forecast must NOT spoil probabilistic review bounce');
      assert.equal(fc.preview.stageChanged, true, 'Without spoiling random bounce, stage-finishing /implement forecasts stage completion cleanly');
    }
  }
  assert.equal(foundBouncingRoll, true, 'Must test at least one seed where real /implement roll bounces in roguelite_v1');

  // 4. Boss mode & retroWindow must disable Codex live forecast
  const bossState = GAME_RULES.makeBossState(1, { rand: () => 0.5 });
  assert.equal(CODEX_MOD.canShowCodexForecast(GAME_RULES, bossState), false, 'Boss mode must not show Codex live forecast');
  const retroState = structuredClone(dailyState);
  retroState.mission.retroWindow = true;
  assert.equal(CODEX_MOD.canShowCodexForecast(GAME_RULES, retroState), false, 'Retro window must not show Codex live forecast');

  // 5. Stage-transitioning Risk-Zone roguelite build (`stageChanged && !sameBoard`) must NEVER
  // clobber unified badge/tooltip/Codex with 0k Run Map reset or green relief (`badge.isRelief: true`)
  {
    const { api: runApi } = loadKernel();
    runApi.restore(GAME_RULES.makeRunState(42, { rand: () => 0.5 }, { personaId: 'default' }));
    const choices = runApi.state().run.currentChoices || [];
    const debtIdx = choices.findIndex((c) => c.type === 'debt_audit');
    const bugIdx = choices.findIndex((c) => c.type === 'prod_bug');
    const pickIdx = debtIdx >= 0 ? debtIdx : (bugIdx >= 0 ? bugIdx : 0);
    assert.equal(runApi.step(pickIdx === 1 ? 'choose_node_1' : 'choose_node_0'), true);
    const st = runApi.state();
    // Prepare a clean finishing build at 95k so +cost crosses 100k into Risk Zone and transitions to Day 2 Map
    st.hoursLeft = 6;
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.externalUnknown = false;
    st.mission.researched = true;
    st.mission.stakeholderBlocked = false;
    st.mission.questionnaireDone = true;
    st.mission.humanWall = false;
    st.mission.wizardDone = true;
    st.mission.backlogChaos = false;
    st.mission.triaged = true;
    st.mission.uiFog = false;
    st.mission.prototyped = true;
    st.mission.prototypeReturned = true;
    st.mission.epicScale = false;
    st.mission.wayfound = true;
    st.mission.multiTicket = false;
    st.mission.grantsChip = false;
    st.stack = [{ id: 'pad-95', kind: 'task', label: 'Task context', tokensK: 95, noise: false, jargon: false }];
    st.contextK = 95;
    st.tokens = 95;

    let finAct = 'implement';
    if (st.mission.bugOnly) {
      st.mission.bugActive = true;
      st.mission.bugFixed = false;
      finAct = 'diagnose';
    } else {
      st.mission.bugActive = false;
      st.mission.bugFixed = true;
      st.mission.grilled = true;
      st.mission.grillSource = 'shelf';
      st.shelf.glossary = true;
    }

    const fc = CODEX_MOD.buildUnifiedActionForecast(GAME_RULES, st, finAct, { locale: 'en' });
    assert.ok(fc && fc.preview, `Expected forecast for finishing ${finAct}`);
    assert.equal(fc.preview.stageChanged, true, 'Finishing build transitions to next Run day');
    assert.equal(fc.preview.sameBoard, false, 'Finishing build leaves current board');
    assert.equal(fc.preview.nextRunPhase, 'map', 'Day 1 finishing build transitions to Run Map');
    assert.ok(fc.preview.rawNextK > 100 && fc.preview.rawNextK <= 145, `Expected Risk-Zone rawNextK, got ${fc.preview.rawNextK}`);
    assert.equal(fc.preview.buildNextK, fc.preview.rawNextK, 'buildNextK must preserve pre-transition build context');
    assert.equal(fc.preview.buildZone, 'risk', 'buildZone must reflect Risk Zone');
    assert.equal(fc.badge.afterK, fc.preview.rawNextK, 'badge.afterK must match pre-transition Risk-Zone K (not 0k Map reset)');
    assert.equal(fc.badge.afterZone, 'risk', 'badge.afterZone must be risk');
    assert.equal(fc.badge.isRelief, false, 'Risk-Zone positive-cost build must NEVER be classified as relief');
    assert.match(fc.tooltip.text, new RegExp(`95k → ${fc.preview.rawNextK}k`), `Tooltip must show true build K, got: ${fc.tooltip.text}`);
    assert.doesNotMatch(fc.tooltip.text, /Smart Zone/i, `Risk-Zone build tooltip must NOT say Smart Zone: ${fc.tooltip.text}`);
    assert.equal(fc.codex.text, fc.tooltip.text, 'Codex book-forecast must share corrected tooltip text');
    assert.equal(fc.codex.zone, fc.tooltip.zone, 'Codex zone must match tooltip zone');
  }

  // 6. Fingerprint covers diagnoseRedTestReady, compactedCount, and stack block materialId
  {
    const baseFp = CODEX_MOD.getForecastStateFingerprint(dailyState);
    const sDiag = structuredClone(dailyState);
    sDiag.mission.diagnoseRedTestReady = !sDiag.mission.diagnoseRedTestReady;
    assert.notEqual(CODEX_MOD.getForecastStateFingerprint(sDiag), baseFp, 'Fingerprint must react to diagnoseRedTestReady');

    const sComp = structuredClone(dailyState);
    sComp.compactedCount = (sComp.compactedCount || 0) + 1;
    assert.notEqual(CODEX_MOD.getForecastStateFingerprint(sComp), baseFp, 'Fingerprint must react to compactedCount');

    const sMat = structuredClone(dailyState);
    if (!Array.isArray(sMat.stack) || sMat.stack.length === 0) {
      sMat.stack = [{ id: 'm1', kind: 'task', tokensK: 10 }];
    }
    const matFpBefore = CODEX_MOD.getForecastStateFingerprint(sMat);
    sMat.stack[0].materialId = 'mat-42';
    assert.notEqual(CODEX_MOD.getForecastStateFingerprint(sMat), matFpBefore, 'Fingerprint must react to stack block materialId');
  }
});

test('M3: buildDeadline() & requestHint() honor 0h monorepo_steroids finish and denis_hack rescue while keeping genuine fatal deadlines', () => {
  const makeNightShiftMultiTicketState = ({
    seed = 77,
    personaId = 'default',
    retroChips = [],
    hoursLeft = 1,
    repoHealth = 80,
    stack = [{ id: 'core', kind: 'task', label: 'Task', tokensK: 80, noise: false, jargon: false }],
    ticketsRemaining = 2,
    dailyModId = null,
    denisHackUsedThisStage = false,
  } = {}) => {
    const { api } = loadKernel();
    if (dailyModId) {
      startDaily(api, '2026-01-06');
    } else {
      startRun(api, seed, { personaId });
      assert.equal(api.step('choose_node_0'), true);
    }
    const st = api.state();
    if (dailyModId) {
      st.daily.modifier = { id: dailyModId, title: dailyModId, desc: dailyModId };
      st.mission.dailyModifierId = dailyModId;
    }
    st.shelf.retroChips = retroChips.slice();
    st.shelf.docsAgents = true;
    st.shelf.glossary = true;
    st.synergyState = { usesThisStage: {}, triggeredThisStep: [], triggeredThisStage: [], freeActionsUsedThisStage: 0 };
    st.mission.multiTicket = true;
    st.mission.bugOnly = false;
    st.mission.offRepo = false;
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.backlogChaos = false;
    st.mission.triaged = true;
    st.mission.bugActive = false;
    st.mission.bugFixed = true;
    st.mission.externalUnknown = false;
    st.mission.researched = true;
    st.mission.stakeholderBlocked = false;
    st.mission.questionnaireDone = true;
    st.mission.epicScale = false;
    st.mission.wayfound = true;
    st.mission.uiFog = false;
    st.mission.prototyped = true;
    st.mission.prototypeReturned = true;
    st.mission.handoffExternal = false;
    st.mission.handoffExternalDone = true;
    st.mission.humanWall = false;
    st.mission.wizardDone = true;
    st.mission.mudDebt = false;
    st.mission.archRefactored = true;
    st.mission.grilled = true;
    st.mission.grillSource = 'docs';
    st.mission.specDone = true;
    st.mission.ticketsDone = true;
    st.mission.ticketsTotal = Math.max(2, ticketsRemaining);
    st.mission.ticketsRemaining = ticketsRemaining;
    st.mission.implementDirtyInWindow = false;
    st.mission.pendingReviewChoice = null;
    st.mission.pendingGlossaryChoice = null;
    st.mission.pendingWayfinderChoice = null;
    st.mission.retroWindow = false;
    st.mission.freeActionsUsed = 0;
    st.mission.freeActionsCap = null;
    st.mission.denisHackUsedThisStage = denisHackUsedThisStage;
    st.mission.reviewBouncedOnce = true; // deterministic clean finish when executing the recommended rescue
    st.stack = stack.map((b) => ({ ...b }));
    st.contextK = st.stack.reduce((sum, b) => sum + b.tokensK, 0);
    st.tokens = st.contextK;
    st.hoursLeft = hoursLeft;
    st.repoHealth = repoHealth;
    api.restore(st);
    return api;
  };

  // 1. monorepo_steroids makes /implement-spec cost 0h -> not false-fatal, and requestHint returns actionable hint
  {
    // 1a. Direct 0h check (immediate 0h legal finish must report requiredHours === 0 and fatal === false)
    const apiZero = makeNightShiftMultiTicketState({
      seed: 101,
      retroChips: ['monorepo_steroids'],
      hoursLeft: 0,
      stack: [{ id: 'core', kind: 'task', label: 'Task', tokensK: 80, noise: false, jargon: false }],
    });
    const stZero = apiZero.state();
    assert.equal(hourCost(stZero, 'implement-spec'), 0);
    assert.ok(legalActionIds(stZero).includes('implement-spec'), '0h /implement-spec must be legal at 0h left');
    const dlZero = RULES_MOD.buildDeadline(stZero);
    assert.ok(dlZero, 'buildDeadline must evaluate multiTicket build phase');
    assert.equal(dlZero.fatal, false, '0h /implement-spec under monorepo_steroids must NOT declare false-fatal deadline');
    assert.equal(dlZero.requiredHours, 0);
    assert.equal(dlZero.fanFirst, 'implement-spec');

    const hintZeroL1 = requestHint(stZero, 'en', { level: 1 });
    assert.equal(hintZeroL1.blocked, false, 'Ask Matt L1 must not be blocked when 0h /implement-spec can finish');
    assert.notEqual(hintZeroL1.deadline, true);
    assert.equal(hintZeroL1.canRevealDirect, true);

    const hintZeroL2 = requestHint(stZero, 'en', { level: 2 });
    assert.equal(hintZeroL2.blocked, false, 'Ask Matt L2 must not be blocked when 0h /implement-spec can finish');
    assert.notEqual(hintZeroL2.deadline, true);
    assert.equal(hintZeroL2.actionId, 'implement-spec');

    // 1b. Live playable 1h stage with dirty window (serial needs 2h > 1h) -> 0h /implement-spec wins spending 0h
    const apiLive = makeNightShiftMultiTicketState({
      seed: 101,
      retroChips: ['monorepo_steroids'],
      hoursLeft: 1,
      ticketsRemaining: 1,
      stack: [{ id: 'core', kind: 'task', label: 'Task', tokensK: 80, noise: false, jargon: false }],
    });
    const stLive = apiLive.state();
    stLive.mission.implementDirtyInWindow = true;
    apiLive.restore(stLive);
    const dlLive = RULES_MOD.buildDeadline(apiLive.state());
    assert.equal(dlLive.fatal, false);
    assert.equal(dlLive.requiredHours, 0);
    assert.equal(dlLive.fanoutOnly, true);
    assert.equal(requestHint(apiLive.state(), 'en', { level: 2 }).actionId, 'implement-spec');
    assert.equal(apiLive.step('implement-spec'), true);
    assert.notEqual(apiLive.state().lastCause, 'deadline', 'Executing 0h /implement-spec must not lose on deadline');
    assert.notEqual(GAME_RULES.status(apiLive.state()), 'lost');
  }

  // 2. monorepo_steroids with !fits(contextK) at 1h left and 1h /clear (no denis_hack) IS genuinely fatal
  {
    const api = makeNightShiftMultiTicketState({
      seed: 102,
      retroChips: ['monorepo_steroids'],
      hoursLeft: 1,
      stack: [{ id: 'core', kind: 'task', label: 'Heavy task', tokensK: 135, noise: false, jargon: false }],
    });
    const st = api.state();
    const dl = RULES_MOD.buildDeadline(st);
    assert.equal(dl.fatal, true, '1h /clear before 0h /implement-spec at 1h left drops hoursLeft to 0 -> genuinely fatal');
    const hintL2 = requestHint(st, 'en', { level: 2 });
    assert.equal(hintL2.blocked, true);
    assert.equal(hintL2.deadline, true);
    assert.equal(hintL2.actionId, null);
  }

  // 3. denis_hack (hack_ts_ignore, 0h) rescues fan-out at 1h left when heavy noise pushes /implement-spec past 145k
  {
    const api = makeNightShiftMultiTicketState({
      seed: 103,
      hoursLeft: 1,
      repoHealth: 80,
      stack: [
        { id: 'core', kind: 'task', label: 'Task', tokensK: 114, noise: false, jargon: false },
        { id: 'noise', kind: 'logs', label: 'Noise', tokensK: 24, noise: true, jargon: false },
      ],
    });
    const st = api.state();
    assert.equal(RULES_MOD.getAvailableDenisHack(st)?.id, 'hack_ts_ignore');
    assert.ok(legalActionIds(st).includes('denis_hack'), 'denis_hack must be legal');
    const dl = RULES_MOD.buildDeadline(st);
    assert.equal(dl.fatal, false, 'Legal survivable hack_ts_ignore rescue must NOT be flagged fatal');
    assert.equal(dl.requiredHours, 1);
    assert.equal(dl.rescueAction, 'denis_hack');
    assert.equal(dl.fanFirst, 'denis_hack');

    const hintL1 = requestHint(st, 'en', { level: 1 });
    assert.equal(hintL1.blocked, false);
    assert.notEqual(hintL1.deadline, true);
    assert.equal(hintL1.canRevealDirect, true);

    const hintL2 = requestHint(st, 'en', { level: 2 });
    assert.equal(hintL2.blocked, false);
    assert.notEqual(hintL2.deadline, true);
    assert.equal(hintL2.actionId, 'denis_hack');

    // Executing denis_hack -> implement-spec genuinely rescues and clears the stage
    assert.equal(api.step('denis_hack'), true);
    assert.equal(api.state().hoursLeft, 1);
    assert.equal(api.state().contextK, 114);
    assert.equal(requestHint(api.state(), 'en', { level: 2 }).actionId, 'implement-spec');
    assert.equal(api.step('implement-spec'), true);
    assert.notEqual(api.state().lastCause, 'deadline');
    assert.notEqual(GAME_RULES.status(api.state()), 'lost');
  }

  // 4. denis_hack rescues serial final ticket under single_implement Daily modifier at 1h left
  {
    const api = makeNightShiftMultiTicketState({
      seed: 104,
      dailyModId: 'single_implement',
      ticketsRemaining: 1,
      hoursLeft: 1,
      repoHealth: 80,
      stack: [
        { id: 'core', kind: 'task', label: 'Task', tokensK: 112, noise: false, jargon: false },
        { id: 'noise', kind: 'logs', label: 'Noise', tokensK: 26, noise: true, jargon: false },
      ],
    });
    const st = api.state();
    const dl = RULES_MOD.buildDeadline(st);
    assert.equal(dl.fatal, false, 'hack_ts_ignore removing overflow noise rescues 1-ticket serial /implement at 1h');
    assert.equal(dl.rescueAction, 'denis_hack');
    const hintL2 = requestHint(st, 'en', { level: 2 });
    assert.equal(hintL2.blocked, false);
    assert.equal(hintL2.actionId, 'denis_hack');
  }

  // 5. Genuine fatal deadlines remain fatal when denis_hack cannot rescue (fatal HP, Persona Matt, already used, or no noise)
  {
    const fatalCases = [
      {
        label: 'fatal Repo Health (<=10 HP)',
        opts: {
          repoHealth: 10,
          stack: [
            { id: 'core', kind: 'task', label: 'Task', tokensK: 114, noise: false, jargon: false },
            { id: 'noise', kind: 'logs', label: 'Noise', tokensK: 24, noise: true, jargon: false },
          ],
        },
      },
      {
        label: 'Persona Matt (noDenisHacks)',
        opts: {
          personaId: 'matt',
          repoHealth: 80,
          stack: [
            { id: 'core', kind: 'task', label: 'Task', tokensK: 114, noise: false, jargon: false },
            { id: 'noise', kind: 'logs', label: 'Noise', tokensK: 24, noise: true, jargon: false },
          ],
        },
      },
      {
        label: 'denisHackUsedThisStage already true',
        opts: {
          denisHackUsedThisStage: true,
          repoHealth: 80,
          stack: [
            { id: 'core', kind: 'task', label: 'Task', tokensK: 114, noise: false, jargon: false },
            { id: 'noise', kind: 'logs', label: 'Noise', tokensK: 24, noise: true, jargon: false },
          ],
        },
      },
      {
        label: 'no heavy noise block to offload',
        opts: {
          repoHealth: 80,
          stack: [{ id: 'core', kind: 'task', label: 'Task', tokensK: 138, noise: false, jargon: false }],
        },
      },
    ];
    for (const tc of fatalCases) {
      const api = makeNightShiftMultiTicketState({ seed: 105, hoursLeft: 1, ...tc.opts });
      const st = api.state();
      const dl = RULES_MOD.buildDeadline(st);
      assert.equal(dl.fatal, true, `${tc.label}: deadline must remain fatal`);
      const hintL2 = requestHint(st, 'en', { level: 2 });
      assert.equal(hintL2.blocked, true, `${tc.label}: Ask Matt must report deadline block`);
      assert.equal(hintL2.deadline, true, `${tc.label}: Ask Matt must flag deadline: true`);
      assert.equal(hintL2.actionId, null, `${tc.label}: Ask Matt must not suggest an action on genuine fatal deadline`);
    }
  }
});

test('M3: spare_4h caprice is excluded on short run days (Persona Matt / hLimit <= 6) and Overtime days (hLimit <= 6)', async () => {
  const RUN_MOD = await import('../../public/play/run.js');

  // 1. Direct getCapriceExcludeIds contract regardless of dailyModId
  assert.ok(
    RUN_MOD.getCapriceExcludeIds({ startStack: [], hoursBudget: 6 }, { dailyModId: null, hoursLimit: 6 }).includes('spare_4h'),
    'hLimit === 6 without dailyModId must exclude spare_4h',
  );
  assert.ok(
    RUN_MOD.getCapriceExcludeIds({ startStack: [], hoursBudget: 5 }, { dailyModId: null, hoursLimit: 5 }).includes('spare_4h'),
    'hLimit === 5 without dailyModId must exclude spare_4h',
  );
  assert.equal(
    RUN_MOD.getCapriceExcludeIds({ startStack: [], hoursBudget: 7 }, { dailyModId: null, hoursLimit: 7 }).includes('spare_4h'),
    false,
    'hLimit === 7 should still allow spare_4h',
  );

  // 2. Live Run Mode with Persona Matt (hoursDelta: -1) across 60 seeds
  let mattShortDaysSeen = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    for (const choiceAct of ['choose_node_0', 'choose_node_1']) {
      const { api } = loadKernel();
      startRun(api, seed, { personaId: 'matt' });
      assert.equal(api.step(choiceAct), true);
      const st = api.state();
      if (st.hoursLimit <= 6) {
        mattShortDaysSeen += 1;
        assert.notEqual(
          st.mission.caprice && st.mission.caprice.id,
          'spare_4h',
          `Persona Matt seed=${seed} ${choiceAct} (${st.mission.runNodeType}, ${st.hoursLimit}h) must never receive spare_4h caprice`,
        );
      }
    }
  }
  assert.ok(mattShortDaysSeen > 0, 'Test must cover Persona Matt short days (hoursLimit <= 6)');

  // 3. Live Overtime days (overtimeDay = 1..6) across seeds where hLimit <= 6
  let overtimeShortDaysSeen = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    for (const otDay of [1, 2, 3, 4, 5, 6]) {
      const dayNum = 5 + otDay;
      const fork = buildRunDayFork(seed, dayNum, [], otDay, { locale: 'en' });
      for (const node of fork) {
        const { api } = loadKernel();
        startRun(api, seed, { personaId: seed % 2 === 0 ? 'matt' : 'default' });
        const st = api.state();
        st.run.day = dayNum;
        st.run.overtimeDay = otDay;
        st.run.isOvertime = true;
        st.run.bossDefeated = true;
        st.run.phase = 'map';
        st.run.currentChoices = fork;
        api.restore(st);
        const pickAct = node.choiceIndex === 1 ? 'choose_node_1' : 'choose_node_0';
        assert.equal(api.step(pickAct), true);
        const loaded = api.state();
        if (loaded.hoursLimit <= 6) {
          overtimeShortDaysSeen += 1;
          assert.notEqual(
            loaded.mission.caprice && loaded.mission.caprice.id,
            'spare_4h',
            `Overtime OT${otDay} seed=${seed} (${node.type}, ${loaded.hoursLimit}h) must never receive spare_4h caprice`,
          );
        }
      }
    }
  }
  assert.ok(overtimeShortDaysSeen > 20, `Expected substantial Overtime hLimit <= 6 coverage, saw ${overtimeShortDaysSeen}`);
});

test('M3: buildReleasePassData() returns all 4–5+ unlocked synergies without silent .slice(0, 3) truncation', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const fiveChips = ['quick_clear', 'smart_compact', 'tdd_seams', 'spec_fanout', 'monorepo_steroids'];
  const fourChips = ['quick_clear', 'double_review', 'clean_pr', 'iron_lint'];

  // 1. Persona Lena 5-slot Run across en / zh / ru + cross-locale ViewModel parity
  {
    const { api } = loadKernel();
    startRun(api, 404, { personaId: 'lena' });
    const st = api.state();
    st.repoHealth = 92;
    st.score = 2240;
    st.shelf.retroChips = fiveChips.slice();
    st.run.completedNodes = [
      { day: 1, overtimeDay: 0, nodeId: 'n1', type: 'prod_bug', scenarioId: 'pay-double-charge' },
      { day: 2, overtimeDay: 0, nodeId: 'n2', type: 'debt_audit', scenarioId: 'db-legacy-monolith' },
      { day: 3, overtimeDay: 0, nodeId: 'n3', type: 'product_feature', scenarioId: 'cart-oneclick-ui' },
      { day: 4, overtimeDay: 0, nodeId: 'n4', type: 'wayfinder_epic', scenarioId: 'pay-v2-wayfinder' },
      { day: 5, overtimeDay: 0, nodeId: 'n5', type: 'friday_boss', scenarioId: 'pay-friday-release' },
    ];

    for (const loc of ['en', 'zh', 'ru']) {
      const pass = buildReleasePassData(st, loc);
      assert.equal(pass.mode, 'run');
      assert.equal(Array.isArray(pass.synergies), true, `${loc}: pass.synergies must be an array`);
      assert.equal(pass.synergies.length, 5, `${loc}: all 5 synergies must be preserved without .slice(0, 3)`);
      assert.deepEqual(pass.synergies.map((s) => s.id), fiveChips);
      for (const s of pass.synergies) {
        assert.equal(typeof s.name, 'string');
        assert.ok(s.name.length > 0, `${loc}: synergy ${s.id} name must be non-empty`);
        assert.equal(typeof s.cursed, 'boolean');
        assert.equal(typeof s.rarity, 'string');
        assert.ok(
          pass.detailsLine1.includes(s.name),
          `${loc}: detailsLine1 must include all 5 chips including ${s.name}, got: ${pass.detailsLine1}`,
        );
      }
      assert.equal(pass.synergies.find((s) => s.id === 'monorepo_steroids').cursed, true);
      assert.equal(pass.synergies.find((s) => s.id === 'quick_clear').cursed, false);
    }

    const passEn = buildReleasePassData(st, 'en');
    const passEnFromEnView = buildReleasePassData(getViewModel(st, 'en'), 'en');
    const passEnFromRuView = buildReleasePassData(getViewModel(st, 'ru'), 'en');
    assert.deepEqual(passEnFromEnView, passEn, 'ViewModel and raw state must produce identical pass data');
    assert.deepEqual(passEnFromRuView, passEn, 'Cross-locale RU ViewModel must re-localize all 5 synergies to EN');
    assert.equal(cyrillicRe.test(JSON.stringify(passEnFromRuView)), false, 'EN pass from RU view must have 0 Cyrillic');
  }

  // 2. Standard 4-slot Run preserves all 4 synergies
  {
    const { api } = loadKernel();
    startRun(api, 405, { personaId: 'default' });
    const st = api.state();
    st.shelf.retroChips = fourChips.slice();
    const pass = buildReleasePassData(st, 'en');
    assert.equal(pass.synergies.length, 4);
    assert.deepEqual(pass.synergies.map((s) => s.id), fourChips);
    for (const s of pass.synergies) {
      assert.ok(pass.detailsLine1.includes(s.name), `4-slot run detailsLine1 must include ${s.name}`);
    }
  }

  // 3. Campaign exposes all guardrail files in synergies, and Boss exposes []
  {
    const { api } = loadKernel();
    api.reset(11);
    const campSt = api.state();
    campSt.stagesCleared = 10;
    campSt.shelf.retroChips = fourChips.slice();
    const campPass = buildReleasePassData(campSt, 'en');
    assert.equal(campPass.synergies.length, 4);
    for (const s of campPass.synergies) {
      assert.ok(campPass.detailsLine1.includes(s.name), `Campaign detailsLine1 must include ${s.name}`);
    }

    const bossSt = { _rng: 55, seed: 55, turn: 0, log: [], ...GAME_RULES.makeBossState(55, { rand: () => 0.5 }) };
    const bossPass = buildReleasePassData(bossSt, 'en');
    assert.deepEqual(bossPass.synergies, []);
  }
});

// =========================================================================
// Wave M4: Direct Wayfinder Cards, New Upgrades/Caprices/Hacks/Events/Daily Modifiers
// =========================================================================

test('M4: directWayfinderBranchCards is enabled in roguelite_v1 across Free Run and Daily Grill without blocking modal', () => {
  assert.equal(GAME_RULES.MODE_POLICIES.roguelite_v1.directWayfinderBranchCards, true);
  let runWayfinderDirectHits = 0;
  let dailyWayfinderDirectHits = 0;

  // 1. Free Run multi-seed check (35 seeds): every wayfinder_epic resolves via direct hand cards, never pendingWayfinderChoice
  for (let s = 1; s <= 35; s++) {
    const seed = 8100 + s * 17;
    const { api } = loadKernel();
    startRun(api, seed);
    let steps = 0;
    while (api.status() === 'playing' && steps++ < 260) {
      const st = api.state();
      assert.equal(Boolean(st.mission.pendingWayfinderChoice), false, `Run seed ${seed}: must never open blocking pendingWayfinderChoice`);
      const legal = publicLegal(api);
      if (legal.some((a) => a.id.startsWith('wayfinder_pick_'))) {
        runWayfinderDirectHits += 1;
        const vm = getViewModel(st, 'en');
        const skillIds = vm.actions.skills.map((a) => a.id);
        assert.ok(skillIds.some((id) => id.startsWith('wayfinder_pick_')), `Run seed ${seed}: direct wayfinder branch card must appear in vm.actions.skills`);
        assert.equal(skillIds.includes('wayfinder'), false, `Run seed ${seed}: generic wayfinder card must not duplicate direct branch cards`);
      }
      const act = chooseAction({ targetOvertimeDays: 0 }, { observation: observe(st), legal });
      assert.equal(api.step(act), true, `Run seed ${seed}: failed step ${act}`);
    }
    assert.equal(api.status(), 'won', `Run seed ${seed} must win cleanly`);
  }
  assert.ok(runWayfinderDirectHits >= 10, `Expected >= 10 direct wayfinder branch plays in Free Run, got ${runWayfinderDirectHits}`);

  // 2. Daily Grill multi-date check (45 dates): every wayfinder_epic stage uses direct branch cards with zero blocking modal
  const startUtc = Date.UTC(2026, 2, 1);
  for (let i = 0; i < 45; i++) {
    const dateStr = new Date(startUtc + i * 86400000).toISOString().slice(0, 10);
    const { api } = loadKernel();
    startDaily(api, dateStr);
    let steps = 0;
    while (api.status() === 'playing' && steps++ < 150) {
      const st = api.state();
      assert.equal(Boolean(st.mission.pendingWayfinderChoice), false, `Daily ${dateStr}: must never open blocking pendingWayfinderChoice`);
      const legal = publicLegal(api);
      if (legal.some((a) => a.id.startsWith('wayfinder_pick_'))) {
        dailyWayfinderDirectHits += 1;
      }
      const act = chooseAction({}, { observation: observe(st), legal });
      assert.equal(api.step(act), true, `Daily ${dateStr}: failed step ${act}`);
    }
    assert.equal(api.status(), 'won', `Daily ${dateStr} must win cleanly`);
  }
  assert.ok(dailyWayfinderDirectHits >= 8, `Expected >= 8 direct wayfinder branch plays in Daily Grill, got ${dailyWayfinderDirectHits}`);
});

test('M4: 4 new /retro upgrades (prompt_cache, handoff_relay, blitz_grill, glass_cannon_tdd) mechanics and 35-seed isolated simulation', () => {
  const newIds = ['prompt_cache', 'handoff_relay', 'blitz_grill', 'glass_cannon_tdd'];
  for (const id of newIds) {
    const def = RETRO_UPGRADES.find((u) => u.id === id);
    assert.ok(def, `RETRO_UPGRADES must contain ${id}`);
  }
  assert.equal(RETRO_UPGRADES.find((u) => u.id === 'blitz_grill').cursed, true);
  assert.equal(RETRO_UPGRADES.find((u) => u.id === 'glass_cannon_tdd').cursed, true);

  // Unit mechanics check
  const { api } = loadKernel();
  // 1. prompt_cache: -8k on 1st planning skill, -6% [Spec] risk on clean SPEC
  jumpRogueliteStage(api, 19, 3, { runDay: 2 });
  const baseGrillK = GAME_RULES.tokenCost(api.state(), 'grill');
  const sPc = api.state();
  sPc.shelf.retroChips = ['prompt_cache'];
  api.restore(sPc);
  assert.equal(GAME_RULES.tokenCost(api.state(), 'grill'), Math.max(4, baseGrillK - 8), 'prompt_cache must shave 8k off first planning skill');

  // 2. handoff_relay: 1st /handoff 0h, caps at 30k, /prototype & /wayfinder -6k
  jumpRogueliteStage(api, 19, 3, { runDay: 2 });
  const baseProtoK = GAME_RULES.tokenCost(api.state(), 'prototype');
  const sHr = api.state();
  sHr.shelf.retroChips = ['handoff_relay'];
  api.restore(sHr);
  assert.equal(hourCost(api.state(), 'handoff'), 0, 'handoff_relay makes first /handoff cost 0h');
  assert.equal(GAME_RULES.tokenCost(api.state(), 'prototype'), Math.max(4, baseProtoK - 6), 'handoff_relay shaves 6k off /prototype');
  api.step('handoff');
  assert.ok(api.state().contextK <= 30, `handoff_relay must cap stack at <=30k, got ${api.state().contextK}`);

  // 3. blitz_grill: /grill 1h (+10k), /to-spec 0h (+10k)
  jumpRogueliteStage(api, 19, 3, { runDay: 2 });
  const baseToSpecK = GAME_RULES.tokenCost(api.state(), 'to-spec');
  const sBg = api.state();
  sBg.shelf.retroChips = ['blitz_grill'];
  api.restore(sBg);
  assert.equal(hourCost(api.state(), 'grill'), 1, 'blitz_grill makes /grill-with-docs cost 1h');
  assert.equal(hourCost(api.state(), 'to-spec'), 0, 'blitz_grill makes /to-spec cost 0h');
  assert.equal(GAME_RULES.tokenCost(api.state(), 'to-spec'), baseToSpecK + 10, 'blitz_grill adds +10k to /to-spec');

  // 4. glass_cannon_tdd: /implement & /diagnose -8k and -12% risk, review_fix +1h, review_push +10%
  jumpRogueliteStage(api, 19, 3, { runDay: 2 });
  const baseImpK = GAME_RULES.tokenCost(api.state(), 'implement');
  const sGc = api.state();
  sGc.shelf.retroChips = ['glass_cannon_tdd'];
  api.restore(sGc);
  assert.equal(GAME_RULES.tokenCost(api.state(), 'implement'), Math.max(4, baseImpK - 8), 'glass_cannon_tdd shaves 8k off /implement');

  // 5. 35-seed isolated multi-seed simulation for each of the 4 new upgrades
  const makeLcg = (seed) => {
    let w = (seed >>> 0) || 42;
    return { rand() { w = (Math.imul(w, 1664525) + 1013904223) >>> 0; return w / 4294967296; } };
  };
  for (const cid of newIds) {
    let triggeredSeeds = 0;
    let maxOt = 0;
    let wins5d = 0;
    for (let s = 1; s <= 35; s++) {
      const seed = 9100 + s * 41;
      const S = GAME_RULES.makeRunState(seed, makeLcg(seed), { personaId: 'default' });
      S.shelf.retroChips = [cid];
      S.shelf.collectedRetroChips = [cid];
      S.turn = 0;
      let steps = 0;
      let triggered = false;
      while (GAME_RULES.status(S) === 'playing' && steps++ < 450) {
        if (S.mission && S.mission.debtAuditCleanEntry) S.mission.debtAuditCleanEntry = false;
        const O = observe(S);
        const l = legalActionIds(S);
        if (!l.length) break;
        const act = O.retroWindow
          ? (l.includes('clear') ? 'clear' : l[0])
          : policyChooseOptimalAction(O, l, { mode: 'optimal', targetOvertimeDays: 20 });
        GAME_RULES.apply(S, { id: act });
        S.turn += 1;
        if (S.synergyState?.triggeredThisStep?.includes(cid)) triggered = true;
      }
      if (triggered) triggeredSeeds += 1;
      if (S.run.bossDefeated) {
        wins5d += 1;
        maxOt = Math.max(maxOt, Math.max(0, (S.run.completedNodes || []).length - 5));
      }
    }
    assert.ok(triggeredSeeds >= 25, `Isolated ${cid} must trigger reliably (>=25/35), got ${triggeredSeeds}/35`);
    assert.ok(wins5d >= 33, `Isolated ${cid} must preserve >=94% 5d winrate, got ${wins5d}/35`);
    assert.ok(maxOt <= 15, `Isolated ${cid} must stay within Overtime ceiling <= 15d, got ${maxOt}d`);
  }
});

test('M4: 3 new Lena Caprices (glossary_first, no_risk_build, single_clear_cap) exclusions, completion & 40-seed simulation', async () => {
  const RUN_MOD = await import('../../public/play/run.js');
  const newCapIds = ['glossary_first', 'no_risk_build', 'single_clear_cap'];
  for (const cid of newCapIds) {
    const cap = LENA_CAPRICES.find((c) => c.id === cid);
    assert.ok(cap, `LENA_CAPRICES must contain ${cid}`);
    assert.ok(cap.bonusScore >= 40 && cap.bonusScore <= 80, `Caprice ${cid} bonusScore must be in 40..80`);
  }

  // Verify clean exclusions
  const exOffRepo = RUN_MOD.getCapriceExcludeIds({ offRepo: true, needsGrill: true, startStack: [] }, { hoursLimit: 6 });
  assert.ok(exOffRepo.includes('glossary_first') && exOffRepo.includes('no_risk_build'));
  const exHasGloss = RUN_MOD.getCapriceExcludeIds({ offRepo: false, bugOnly: false, needsGrill: true, startStack: [] }, { hasGlossary: true, hoursLimit: 10 });
  assert.ok(exHasGloss.includes('glossary_first'), 'glossary_first must be excluded when GLOSSARY.md is already owned');
  const exWayfinder = RUN_MOD.getCapriceExcludeIds({ epicScale: true, multiTicket: true, startStack: [] }, { hoursLimit: 12 });
  assert.ok(exWayfinder.includes('single_clear_cap'), 'single_clear_cap must be excluded on wayfinder_epic stages');
  const exSingleImpl = RUN_MOD.getCapriceExcludeIds({ multiTicket: true, startStack: [] }, { dailyModId: 'single_implement', hoursLimit: 12 });
  assert.ok(exSingleImpl.includes('single_clear_cap'), 'single_clear_cap must be excluded under single_implement');

  // 40-seed simulation confirming all 3 new caprices roll and complete cleanly with capriceCompleted event metadata
  const seen = Object.fromEntries(newCapIds.map((id) => [id, 0]));
  const done = Object.fromEntries(newCapIds.map((id) => [id, 0]));
  let telemetryHits = 0;

  for (let s = 1; s <= 40; s++) {
    const seed = 7200 + s * 29;
    const { api } = loadKernel();
    startRun(api, seed);
    let steps = 0;
    const countedStages = new Set();
    while (api.status() === 'playing' && steps++ < 260) {
      const st = api.state();
      const capId = st.mission?.caprice?.id;
      const stageKey = `${st.run.day}-${st.stage}`;
      if (capId && newCapIds.includes(capId) && !countedStages.has(stageKey)) {
        countedStages.add(stageKey);
        seen[capId] += 1;
      }
      const act = chooseAction({ targetOvertimeDays: 0 }, { observation: observe(st), legal: publicLegal(api) });
      api.step(act);
      const after = api.state();
      const ev = Array.isArray(after.events) ? after.events.find((e) => e && e.capriceCompleted) : null;
      if (ev && newCapIds.includes(ev.capriceId)) {
        done[ev.capriceId] += 1;
        telemetryHits += 1;
      }
    }
  }
  for (const cid of newCapIds) {
    assert.ok(seen[cid] >= 3, `Caprice ${cid} must appear across 40 seeds, got ${seen[cid]}`);
    assert.ok(done[cid] >= 1, `Caprice ${cid} must be achievable by optimal solver, got ${done[cid]}/${seen[cid]}`);
  }
  assert.ok(telemetryHits >= 3, `Expected capriceCompleted telemetry hits >= 3, got ${telemetryHits}`);
});

test('M4: 2 new Denis Hacks (hack_skip_tests, hack_force_push), honest buildDeadline rescue & 30-seed risky 0% S simulation', () => {
  // 1. hack_skip_tests: bypasses mudDebt/backlogChaos/uiFog, costs 0h +4k -10% HP, adds +10% review risk & +8% push damage
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 31, 5, { runDay: 2 }); // mudDebt stage, grilled=true
    const avail = GAME_RULES.getAvailableDenisHack(api.state());
    assert.equal(avail?.id, 'hack_skip_tests', 'mudDebt stage with grilled=true must offer hack_skip_tests');
    assert.equal(hourCost(api.state(), 'denis_hack'), 0);
    assert.equal(GAME_RULES.tokenCost(api.state(), 'denis_hack'), 4);
    const hpBefore = api.state().repoHealth;
    api.step('denis_hack');
    const after = api.state();
    assert.equal(after.ok, true);
    assert.equal(after.mission.archRefactored, true);
    assert.ok(after.shelf.denisBombs.includes('hack_skip_tests'));
    assert.ok(after.repoHealth < hpBefore, 'hack_skip_tests must deal immediate Repo Health damage');
    assert.equal(after.events[0].denisHackId, 'hack_skip_tests');
    assert.equal(after.events[0].denisBombArmed, true);
  }

  // 2. hack_force_push: available on multi-ticket Night Shift crunch, honest buildDeadline rescue (fatal: false, rescueAction: 'denis_hack')
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 33, 3, { runDay: 3 });
    const st = api.state();
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.uiFog = false;
    st.mission.prototyped = true;
    st.mission.prototypeReturned = true;
    st.mission.grilled = true;
    st.mission.specDone = true;
    st.mission.ticketsDone = true;
    st.mission.multiTicket = true;
    st.mission.ticketsTotal = 2;
    st.mission.ticketsRemaining = 2;
    st.mission.implementDirtyInWindow = true; // serial needs clear(1h)+imp(1h)+clear(1h)+imp(1h) = 4h; daily single_implement disables fan-out
    st.daily = { active: true, dateStr: '2026-01-04', dayNumber: 4, modifier: { id: 'single_implement' } };
    st.run.active = false;
    st.stack = [{ id: 't1', kind: 'task', tokensK: 40, noise: false, jargon: false }];
    st.contextK = 40;
    st.hoursLeft = 2; // clean serial needs 4h, but hack_force_push (0h, +6k) closes 1 ticket -> clear (1h) + implement (1h) = 2h!
    st.repoHealth = 80;
    api.restore(st);
    assert.equal(GAME_RULES.getAvailableDenisHack(api.state())?.id, 'hack_force_push');
    const dl = RULES_MOD.buildDeadline(api.state());
    assert.equal(dl.fatal, false, 'hack_force_push rescue must prevent false-fatal deadline');
    assert.equal(dl.rescueAction, 'denis_hack', 'buildDeadline must surface denis_hack rescueAction');
    assert.equal(GAME_RULES.recommendAction(api.state(), legalActionIds(api.state())), 'denis_hack');
    api.step('denis_hack');
    const after = api.state();
    assert.equal(after.mission.ticketsRemaining, 1, 'hack_force_push must close 1 ticket immediately at 0h');
    assert.equal(after.hoursLeft, 2, 'hack_force_push costs 0h');
    assert.ok(after.shelf.denisBombs.includes('hack_force_push'));
    assert.equal(after.events[0].denisHackId, 'hack_force_push');
  }

  // 3. 30-seed risky simulation: Denis Hacks used and ALWAYS yield 0% S-rank
  let hackRuns = 0;
  let hackSRanks = 0;
  const hacksSeen = new Set();
  for (let s = 1; s <= 30; s++) {
    const seed = 6500 + s * 31;
    const { api } = loadKernel();
    startRun(api, seed);
    let steps = 0;
    while (api.status() === 'playing' && steps++ < 260) {
      const act = chooseAction({ mode: 'risky', targetOvertimeDays: 0 }, { observation: observe(api.state()), legal: publicLegal(api) });
      api.step(act);
      for (const b of (api.state().shelf.denisBombs || [])) hacksSeen.add(b);
    }
    if ((api.state().trail.denisHacksUsed || 0) > 0) {
      hackRuns += 1;
      if (api.status() === 'won' && GAME_RULES.computeRank(api.state(), 'en').rank === 'S') hackSRanks += 1;
    }
  }
  assert.ok(hackRuns >= 20, `Risky policy should use Denis Hacks in >=20/30 runs, got ${hackRuns}`);
  assert.equal(hackSRanks, 0, 'Denis Hack runs must NEVER receive S rank');
  assert.ok(hacksSeen.size >= 3, `Expected diverse Denis Hacks triggered across 30 risky runs, got ${[...hacksSeen].join(', ')}`);
});

test('M4: 3 new Mid-Stage Events (scope_creep, ci_flake, context_drift) expose eventId metadata, zero slash spoilers, and trigger in 40-seed simulation', () => {
  const newEvIds = ['scope_creep', 'ci_flake', 'context_drift'];
  const slashCmdRe = /\/(setup|wait-what|triage|research|grill-me|grill-with-docs|grill|to-spec|to-tickets|handoff|prototype|implement-spec|implement|code-review|compact|clear|retro|wayfinder|wizard|questionnaire|arch-review|improve-codebase-architecture|diagnosing-bugs|subagent)\b/i;

  for (const evId of newEvIds) {
    assert.ok(MID_STAGE_EVENTS[evId], `MID_STAGE_EVENTS must define ${evId}`);
    for (const loc of ['en', 'zh', 'ru']) {
      const pack = getLocalePack(loc);
      assert.equal(slashCmdRe.test(pack[`midEvent_${evId}_text`]), false, `${loc} midEvent_${evId}_text must not spoil slash commands`);
      assert.equal(slashCmdRe.test(pack[`midEvent_${evId}_bark`]), false, `${loc} midEvent_${evId}_bark must not spoil slash commands`);
    }
  }

  // Mechanical checks for ci_flake (+12% risk cleared by subagent/clear) and context_drift (-10k Smart Zone cleared by clear)
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 47, 3, { runDay: 2 });
    const st = api.state();
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.uiFog = false;
    st.mission.prototypeReturned = true;
    st.mission.grilled = true;
    st.mission.specDone = true;
    st.mission.ticketsDone = true;
    st.mission.humanWall = false;
    st.mission.wizardDone = true;
    st.mission.mudDebt = false;
    st.mission.archRefactored = true;
    st.shelf.glossary = true;
    st.stack = [{ id: 'b1', kind: 'task', tokensK: 40, noise: false, jargon: false }];
    st.contextK = 40;
    const baseRisk = getReviewRisk(st, 'implement');
    st.mission.ciFlakeActive = true;
    assert.equal(getReviewRisk(st, 'implement'), baseRisk + 12, 'ci_flake must add +12% review risk');
    st.mission.contextDriftPenaltyK = 10;
    assert.equal(GAME_RULES.getEffectiveSmartMax(st), 90, 'context_drift must shrink Smart Zone by 10k');
    api.restore(st);
    api.step('clear');
    assert.equal(api.state().mission.ciFlakeActive, false, '/clear must clear ciFlakeActive');
    assert.equal(api.state().mission.contextDriftPenaltyK, 0, '/clear must clear contextDriftPenaltyK');
  }

  // 40-seed simulation confirming all 3 new events fire with clean eventId metadata and zero deadlocks
  const firedCounts = Object.fromEntries(newEvIds.map((id) => [id, 0]));
  let vmEventIdVerified = 0;
  for (let s = 1; s <= 40; s++) {
    const seed = 7600 + s * 37;
    const { api } = loadKernel();
    startRun(api, seed);
    let steps = 0;
    while (api.status() === 'playing' && steps++ < 350) {
      const act = chooseAction({ targetOvertimeDays: 2 }, { observation: observe(api.state()), legal: publicLegal(api) });
      assert.equal(api.step(act), true);
      const st = api.state();
      const activeEv = st.mission?.activeMidEvent;
      if (activeEv && newEvIds.includes(activeEv.eventId)) {
        firedCounts[activeEv.eventId] += 1;
        const vm = getViewModel(st, 'en');
        assert.equal(vm.mission.activeMidEvent.eventId, activeEv.eventId, 'getViewModel activeMidEvent must expose eventId');
        assert.ok(Array.isArray(st.events) && st.events.some((e) => e.eventId === activeEv.eventId), 'S.events must expose eventId');
        vmEventIdVerified += 1;
      }
    }
  }
  for (const evId of newEvIds) {
    assert.ok(firedCounts[evId] >= 3, `Mid-stage event ${evId} must trigger across 40 seeds, got ${firedCounts[evId]}`);
  }
  assert.ok(vmEventIdVerified >= 9, `Expected >= 9 eventId verifications, got ${vmEventIdVerified}`);
});

test('M4: 3 new Daily Modifiers (heavy_logs, clear_tax, no_subagent) and 365-day rolling 7-day Archive distinctness', () => {
  const newMods = ['heavy_logs', 'clear_tax', 'no_subagent'];
  for (const id of newMods) {
    assert.ok(DAILY_MODIFIERS.some((m) => m.id === id), `DAILY_MODIFIERS must contain ${id}`);
  }

  const startUtc = Date.UTC(2026, 0, 1);
  const stats = Object.fromEntries(newMods.map((id) => [id, { n: 0, wins: 0, sRanks: 0 }]));

  for (let dayIdx = 0; dayIdx < 365; dayIdx++) {
    const dateStr = new Date(startUtc + dayIdx * 86400000).toISOString().slice(0, 10);

    // Every rolling 7-day Archive window across all 365 days (including Jan 1-7 pre-epoch lookbacks) displays 7 distinct modifiers!
    const archive = buildDailyArchiveEntries(dateStr, {}, 'en', 7);
    assert.equal(archive.length, 7);
    const distinct = new Set(archive.map((e) => e.modifierId));
    assert.equal(distinct.size, 7, `${dateStr}: 7-day Archive must have 7 distinct modifiers, got ${archive.map((e) => e.modifierId).join(',')}`);

    const info = getDailyInfo(dateStr, 'en');
    const modId = info.modifier.id;
    if (!stats[modId]) continue;
    stats[modId].n += 1;

    const { api } = loadKernel();
    startDaily(api, dateStr);
    if (modId === 'heavy_logs') {
      assert.ok(api.state().stack.some((b) => b.msgKey === 'stack_daily_heavy_logs' && b.noise === true), `${dateStr}: heavy_logs must inject removable noise log block`);
    }
    if (modId === 'clear_tax') {
      assert.equal(hourCost(api.state(), 'clear'), 2, `${dateStr}: clear_tax must set /clear cost to 2h`);
    }
    let steps = 0;
    while (api.status() === 'playing' && steps++ < 150) {
      const legal = publicLegal(api);
      if (modId === 'no_subagent') {
        assert.equal(legal.some((a) => a.id === 'subagent'), false, `${dateStr}: no_subagent must disable subagent`);
      }
      const act = chooseAction({}, { observation: observe(api.state()), legal });
      assert.equal(api.step(act), true, `${dateStr} (${modId}): failed step ${act}`);
    }
    assert.equal(api.status(), 'won', `${dateStr} (${modId}) must be won by optimal solver`);
    stats[modId].wins += 1;
    if (GAME_RULES.computeRank(api.state(), 'en').rank === 'S') {
      stats[modId].sRanks += 1;
    }
  }

  for (const id of newMods) {
    const st = stats[id];
    assert.ok(st.n >= 33, `New daily modifier ${id} must appear >=33 times/year, got ${st.n}`);
    assert.equal(st.wins, st.n, `New daily modifier ${id} must have 100% optimal winrate`);
    const sPct = (st.sRanks / st.n) * 100;
    assert.ok(sPct >= 60, `New daily modifier ${id} S-rate must be >= 60%, got ${sPct.toFixed(1)}%`);
  }
});

test('M5: lessonReview supports mode=run (including Overtime) and mode=daily without Ship Week stage 1..10 restriction', () => {
  // 1. Run logs where all days share stageNum: 10 segment cleanly across stage completions & distinct titles
  const runDay1Miss = { stageNum: 10, stageTitle: { key: 'sc_a_title' }, ok: false, action: 'implement', notice: 'needSpecFirst' };
  const runDay1Clear = { stageNum: 10, stageTitle: { key: 'sc_a_title' }, ok: true, action: 'implement', notice: 'prMergedSingle' };
  const runDay2Miss = { stageNum: 10, stageTitle: { key: 'sc_b_title' }, ok: false, action: 'implement', notice: 'needSpecFirst' };
  const runOtDay6Miss = { stageNum: 10, stageTitle: { key: 'sc_ot6_title' }, ok: false, action: 'implement', notice: 'tacticalTornado' };
  const runOtExplicitStage = { stageNum: 11, ok: false, action: 'compact', notice: 'compactCollapseFatal' };
  const runOtDayOnly = { day: 6, ok: false, action: 'implement-spec', notice: 'reviewPushFatal' };

  assert.equal(lessonReview([runDay1Miss]).id, 'to-spec');
  assert.equal(lessonReview([runDay1Miss, runDay1Miss]).id, 'retro', 'Repeated mistake in same Run day escalates to retro');
  assert.equal(
    lessonReview([runDay1Miss, runDay1Clear, runDay2Miss]).id,
    'to-spec',
    'Mistake on Day 2 after Day 1 completion must NOT falsely escalate to retro even when both have stageNum: 10',
  );
  assert.deepEqual(
    lessonReview([runDay1Miss, runDay1Clear, runOtDay6Miss]),
    { id: 'clear', stage: 10, index: 2 },
    'Overtime Day 6 Tactical Tornado maps to clear lesson',
  );
  assert.deepEqual(
    lessonReview([runOtExplicitStage]),
    { id: 'compact', stage: 11, index: 0 },
    'Stage numbers > 10 (Overtime) are accepted by lessonReview',
  );
  assert.deepEqual(
    lessonReview([runOtDayOnly]),
    { id: 'implement-spec', stage: 6, index: 0 },
    'Entries keyed by day instead of stageNum are accepted by lessonReview',
  );

  // 2. Real headless Run (including Overtime Day 6) and Daily Grill runLog integration
  {
    const { api } = loadKernel();
    startRun(api, 42);
    assert.equal(api.step('choose_node_0'), true);
    const legalIds = new Set(publicLegal(api).map((a) => a.id));
    let triggered = false;
    for (const act of ['implement', 'implement-spec', 'to-tickets', 'to-spec', 'compact', 'clear']) {
      if (!legalIds.has(act)) continue;
      const snap = api.snapshot();
      api.step(act);
      const rev = lessonReview(api.state().runLog);
      if (rev) {
        assert.ok(Object.hasOwn(lessons, rev.id), `Expected valid lesson id, got ${rev.id}`);
        assert.equal(rev.index, api.state().runLog.length - 1);
        triggered = true;
        break;
      }
      api.restore(snap);
    }
    assert.equal(triggered, true, 'Real Run Day 1 mistake must produce a lessonReview record');
  }

  {
    const { api } = loadKernel();
    startDaily(api, '2026-06-15');
    const legalIds = new Set(publicLegal(api).map((a) => a.id));
    let triggered = false;
    for (const act of ['implement', 'implement-spec', 'to-tickets', 'to-spec', 'compact', 'clear']) {
      if (!legalIds.has(act)) continue;
      const snap = api.snapshot();
      api.step(act);
      const rev = lessonReview(api.state().runLog);
      if (rev) {
        assert.ok(Object.hasOwn(lessons, rev.id), `Expected valid lesson id for Daily, got ${rev.id}`);
        triggered = true;
        break;
      }
      api.restore(snap);
    }
    assert.equal(triggered, true, 'Real Daily Grill Stage 1 mistake must produce a lessonReview record');
  }
});

test('M5: Skill Mastery confirmations, mergeMastery & localized formatting work across campaign, run (Overtime) and daily', () => {
  // 1. Validation & deterministic merge/sort of campaign + run + daily mastery tokens
  assert.equal(isValidMasteryStage(1), true);
  assert.equal(isValidMasteryStage(10), true);
  assert.equal(isValidMasteryStage(11), false);
  assert.equal(isValidMasteryStage('3'), false);
  assert.equal(isValidMasteryStage('run:d1'), true);
  assert.equal(isValidMasteryStage('run:d6'), true);
  assert.equal(isValidMasteryStage('run:d0'), false);
  assert.equal(isValidMasteryStage('daily:2026-06-15:s1'), true);
  assert.equal(isValidMasteryStage('daily:2026-06-15:s2'), true);
  assert.equal(isValidMasteryStage('daily:2026-06-15:s3'), false);

  const merged = mergeMastery(
    5,
    { generation: 5, skills: { clear: { applied: ['run:d6', 2, 'run:d1', '3', 11], solo: ['run:d6', 'run:d1'] } } },
    { generation: 5, skills: { clear: { applied: ['daily:2026-06-15:s2', 'daily:2026-06-15:s1', 'run:d1'], solo: ['daily:2026-06-15:s1'] } } },
    { generation: 4, skills: { clear: { applied: ['run:d2'], solo: ['run:d2'] } } },
  );
  assert.deepEqual(merged.skills.clear, {
    applied: [2, 'run:d1', 'run:d6', 'daily:2026-06-15:s1', 'daily:2026-06-15:s2'],
    solo: ['run:d1', 'run:d6', 'daily:2026-06-15:s1'],
  });

  // 2. confirmations() segments Run days & Daily stages cleanly (no Day 1 bleed into Day 2) and handles dailyWon / runBossCleared / runOvertimeCleared
  const okEv = (action, notice, extra = {}) => ({ action, notice, stageNum: 10, ok: true, usedDirectHint: false, ...extra });
  const runLog = [
    okEv('grill', 'grillDocsDone', { stageTitle: { key: 'sc_d1' } }),
    okEv('to-spec', 'specDone', { stageTitle: { key: 'sc_d1' } }),
    okEv('clear', 'clearClean', { stageTitle: { key: 'sc_d1' } }),
    okEv('implement', 'prMergedSingle', { stageTitle: { key: 'sc_d1' } }),
  ];
  assert.deepEqual(confirmations(runLog, { stageId: 'run:d1' }), [
    { id: 'clear', stage: 'run:d1', solo: true },
    { id: 'grill', stage: 'run:d1', solo: true },
  ]);
  const runDay2NoGrill = [
    ...runLog,
    okEv('diagnose', 'bugFixedInWindow', { stageTitle: { key: 'sc_d2' } }),
    okEv('implement', 'runBossCleared', { stageTitle: { key: 'sc_d2' } }),
  ];
  assert.deepEqual(
    confirmations(runDay2NoGrill, { stageId: 'run:d5' }),
    [],
    'Day 5 without its own /grill or /clear must not inherit Day 1 credits despite identical stageNum: 10',
  );
  const dailyLog = [
    okEv('grill', 'grillDocsDone'),
    okEv('to-tickets', 'ticketsDone'),
    okEv('clear', 'clearClean'),
    okEv('implement-spec', 'dailyWon'),
  ];
  assert.deepEqual(confirmations(dailyLog, { stageId: 'daily:2026-06-15:s2' }), [
    { id: 'clear', stage: 'daily:2026-06-15:s2', solo: true },
    { id: 'grill', stage: 'daily:2026-06-15:s2', solo: true },
  ]);

  // 3. masteryStageIdForState resolves exact tokens for Run (including post-map/Overtime), Daily (Stage 1 & 2), and null for Boss
  assert.equal(masteryStageIdForState({ run: { active: true, phase: 'stage', day: 3 }, runLog: [] }), 'run:d3');
  assert.equal(masteryStageIdForState({ run: { active: true, phase: 'map', day: 3, completedNodes: [{ day: 2 }] }, runLog: [] }), 'run:d2');
  assert.equal(masteryStageIdForState({ run: { active: true, phase: 'overtime_choice', day: 6, completedNodes: [{ day: 6 }] }, runLog: [] }), 'run:d6');
  assert.equal(masteryStageIdForState({ daily: { active: true, dateStr: '2026-06-15' }, stage: 0, stagesCleared: 0, runLog: [] }), 'daily:2026-06-15:s1');
  assert.equal(
    masteryStageIdForState({ daily: { active: true, dateStr: '2026-06-15' }, stage: 1, stagesCleared: 1, mission: { retroWindow: false }, runLog: [okEv('implement', 'prMergedSingle')] }),
    'daily:2026-06-15:s1',
  );
  assert.equal(
    masteryStageIdForState({ daily: { active: true, dateStr: '2026-06-15' }, stage: 1, stagesCleared: 2, mission: { retroWindow: false }, runLog: [okEv('implement', 'dailyWon')] }),
    'daily:2026-06-15:s2',
  );
  assert.equal(masteryStageIdForState({ boss: { active: true } }), null);

  // 4. Localized book.status & book.review output across EN/ZH/RU never leaks raw slugs or ISO dates
  const esc = (s) => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const profileRun = mergeMastery(1, { generation: 1, skills: { clear: { applied: ['run:d1', 'run:d6'], solo: ['run:d1', 'run:d6'] } } });
  const profileDaily = mergeMastery(1, { generation: 1, skills: { grill: { applied: ['daily:2026-06-15:s1', 'daily:2026-06-15:s2'], solo: ['daily:2026-06-15:s1', 'daily:2026-06-15:s2'] } } });
  for (const loc of ['en', 'zh', 'ru']) {
    const tLoc = (key, vars) => i18nT(loc, key, vars);
    const guideUi = createGuideCopy(tLoc, esc);
    const runStatus = guideUi.status('clear', true, profileRun);
    const dailyStatus = guideUi.status('grill', true, profileDaily);
    assert.equal(runStatus.label, i18nT(loc, 'bookMastered'));
    assert.equal(dailyStatus.label, i18nT(loc, 'bookMastered'));
    assert.equal(/run:d/.test(runStatus.why), false, `${loc}: runStatus leaked raw token: ${runStatus.why}`);
    assert.equal(/daily:|\d{4}-\d{2}-\d{2}/.test(dailyStatus.why), false, `${loc}: dailyStatus leaked raw token/ISO: ${dailyStatus.why}`);
    const cards = CODEX_MOD.getCodex(loc).cards;
    const revHtml = guideUi.review({ id: 'clear', stage: 10, index: 0 }, cards, { actionCmd: '/clear', consequence: 'test' }, 'OAuth Callback');
    assert.ok(revHtml.includes('OAuth Callback'), `${loc}: custom stageLabel must render in book.review`);
    assert.equal(/Stage 10|Этап\s*10|第\s*10\s*关/.test(revHtml), false, `${loc}: book.review must not fall back to Stage 10 when stageLabel is supplied`);
  }
});

test('Orca Review R1-F1: buildDeadline() and requestHint() use exact Denis Hack HP loss (incl. close costs) and unblock Daily 2026-06-07 force-push win', () => {
  const { api } = loadKernel();

  // 1. Exact Daily 2026-06-07 replay from R1 review: 14 HP, 1h, 1 dirty ticket, hack_force_push wins at 2 HP
  startDaily(api, '2026-06-07');
  const replay = [
    'handoff', 'prototype', 'handoff', 'grill', 'to-spec', 'to-tickets',
    'implement', 'compact', 'implement', 'wait-what', 'denis_hack', 'implement', 'retro-b',
    'research', 'wait-what', 'research', 'questionnaire', 'wizard', 'wayfinder',
    'clear', 'wayfinder_pick_wf-1', 'clear', 'wayfinder_pick_wf-2',
    'handoff', 'prototype', 'handoff', 'to-spec', 'to-tickets', 'implement', 'wait', 'wait',
  ];
  stepAllViaKernel(api, replay, 'R1-F1 Daily 2026-06-07 replay');
  const stReplay = api.state();
  assert.equal(stReplay.repoHealth, 14, 'Expected 14 HP at Daily 2026-06-07 decision point');
  assert.equal(stReplay.hoursLeft, 1, 'Expected 1h left at Daily 2026-06-07 decision point');
  assert.equal(getAvailableDenisHack(stReplay)?.id, 'hack_force_push');
  const dlReplay = buildDeadline(stReplay);
  assert.equal(dlReplay.fatal, false, `buildDeadline must not mark survivable 14 HP force push fatal: ${JSON.stringify(dlReplay)}`);
  assert.equal(dlReplay.rescueAction, 'denis_hack');
  const hintReplay = requestHint(stReplay, 'en', 1);
  assert.equal(hintReplay.blocked, false, `requestHint must not block winnable force push: ${JSON.stringify(hintReplay)}`);
  assert.equal(hintReplay.actionId, 'denis_hack');
  assert.equal(api.step('denis_hack'), true);
  assert.equal(api.status(), 'won', 'Executing hack_force_push must immediately win the Daily');
  assert.equal(api.state().repoHealth, 2, 'hack_force_push must subtract exactly 12 HP (14 -> 2)');

  // 2. Exact survival boundaries for hack_force_push (raw 12 HP + optional 4 HP windowCompacted close cost)
  for (const { hp, compacted, expectFatal, label } of [
    { hp: 13, compacted: false, expectFatal: false, label: '13 HP clean force-push survives at 1 HP' },
    { hp: 12, compacted: false, expectFatal: true, label: '12 HP clean force-push is fatal (0 HP)' },
    { hp: 17, compacted: true, expectFatal: false, label: '17 HP compacted final force-push survives (17 - 12 - 4 = 1 HP)' },
    { hp: 16, compacted: true, expectFatal: true, label: '16 HP compacted final force-push is fatal (16 - 12 - 4 = 0 HP)' },
  ]) {
    const probe = structuredClone(stReplay);
    probe.repoHealth = hp;
    probe.mission.windowCompacted = compacted;
    const dl = buildDeadline(probe);
    assert.equal(dl.fatal, expectFatal, `${label}: got ${JSON.stringify(dl)}`);
    assert.equal(dl.rescueAction, expectFatal ? null : 'denis_hack', `${label}: rescueAction mismatch`);
  }

  // 3. Pending intermediate review_fix followed by closing hack_force_push accounts for post-fix remaining=1 close cost
  const pendingProbe = structuredClone(stReplay);
  pendingProbe.hoursLeft = 2;
  pendingProbe.mission.ticketsRemaining = 2;
  pendingProbe.mission.windowCompacted = true;
  pendingProbe.mission.pendingReviewChoice = {
    fixHours: 1,
    sourceAction: 'implement',
    sourceMeta: { multiTicketTicketOnly: true, riskyBuild: false },
  };
  pendingProbe.repoHealth = 17;
  assert.equal(buildDeadline(pendingProbe).fatal, false, '17 HP survives 1h review_fix + closing compacted force-push (12 + 4)');
  pendingProbe.repoHealth = 16;
  assert.equal(buildDeadline(pendingProbe).fatal, true, '16 HP dies on closing compacted force-push after review_fix');

  // 4. Exact survival boundaries for hack_ts_ignore (both Smart-Zone follow-up and Risk-Zone follow-up with live outcomes)
  startRun(api, 7, { personaId: 'default' });
  api.step('choose_node_0');
  const tsProbe = api.state();
  tsProbe.hoursLeft = 1;
  tsProbe.mission.multiTicket = true;
  tsProbe.mission.specDone = true;
  tsProbe.mission.ticketsDone = true;
  tsProbe.mission.ticketsRemaining = 1;
  tsProbe.mission.implementDirtyInWindow = false;
  tsProbe.mission.bugOnly = false;
  tsProbe.mission.offRepo = false;
  tsProbe.mission.grilled = true;
  tsProbe.mission.humanWall = false;
  tsProbe.mission.jargonFog = false;
  tsProbe.mission.mudDebt = false;
  tsProbe.mission.backlogChaos = false;
  tsProbe.mission.uiFog = false;
  tsProbe.mission.epicScale = false;
  tsProbe.mission.windowCompacted = false;
  tsProbe.mission.denisHackUsedThisStage = false;
  tsProbe.mission.reviewBouncedOnce = true;
  // 4a. Smart-Zone follow-up: 60k noise + 75k spec -> after hack_ts_ignore: 75k + 20k = 95k (Smart Zone, 0 followup dmg)
  tsProbe.stack = [
    { id: 'noise-heavy', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: 60, noise: true, jargon: false },
    { id: 'spec-core', kind: 'spec', msgKey: 'stack_spec', tokensK: 75, noise: false, jargon: false },
  ];
  tsProbe.contextK = 135;
  assert.equal(getAvailableDenisHack(tsProbe)?.id, 'hack_ts_ignore');
  tsProbe.repoHealth = 11;
  assert.equal(buildDeadline(tsProbe).fatal, false, '11 HP survives 10 HP hack_ts_ignore + Smart-Zone implement (0 followup dmg)');
  assert.equal(buildDeadline(tsProbe).rescueAction, 'denis_hack');
  api.restore(structuredClone(tsProbe));
  assert.equal(api.step('denis_hack'), true);
  assert.equal(api.step('implement'), true);
  assert.equal(api.state().repoHealth, 1, 'Smart-Zone follow-up after 11 HP hack_ts_ignore finishes at 1 HP');
  tsProbe.repoHealth = 10;
  assert.equal(buildDeadline(tsProbe).fatal, true, '10 HP dies immediately on hack_ts_ignore');

  // 4b. Risk-Zone follow-up: 50k noise + 85k spec -> after hack_ts_ignore: 85k + 20k = 105k (Risk Zone, -5 HP followup dmg)
  tsProbe.stack = [
    { id: 'noise-heavy', kind: 'logs', msgKey: 'comp_stale-logs_block', tokensK: 50, noise: true, jargon: false },
    { id: 'spec-core', kind: 'spec', msgKey: 'stack_spec', tokensK: 85, noise: false, jargon: false },
  ];
  tsProbe.contextK = 135;
  tsProbe.repoHealth = 15;
  assert.equal(buildDeadline(tsProbe).fatal, true, '15 HP must be fatal for 10 HP hack_ts_ignore + 5 HP Risk-Zone implement');
  assert.equal(buildDeadline(tsProbe).rescueAction, null);
  api.restore(structuredClone(tsProbe));
  assert.equal(api.step('denis_hack'), true);
  assert.equal(api.step('implement'), true);
  assert.equal(api.status(), 'lost', '15 HP Risk-Zone follow-up loses at 0 HP');
  tsProbe.repoHealth = 16;
  assert.equal(buildDeadline(tsProbe).fatal, false, '16 HP survives 10 HP hack_ts_ignore + 5 HP Risk-Zone implement at 1 HP');
  assert.equal(buildDeadline(tsProbe).rescueAction, 'denis_hack');
  api.restore(structuredClone(tsProbe));
  assert.equal(api.step('denis_hack'), true);
  assert.equal(api.step('implement'), true);
  assert.equal(api.state().repoHealth, 1, '16 HP Risk-Zone follow-up completes stage at 1 HP');

  // 5. R2-F1 unedited Daily 2026-06-07 two-ticket compacted replay: 15 HP and 16 HP lose to -4 HP compactCollapseFatal; 17 HP wins at 1 HP
  startDaily(api, '2026-06-07');
  const twoTicketReplay = [
    'handoff', 'prototype', 'handoff', 'grill', 'to-spec', 'to-tickets',
    'implement', 'compact', 'wait', 'wait-what', 'denis_hack', 'implement', 'retro-b',
    'research', 'wait-what', 'research', 'questionnaire', 'wizard', 'wayfinder',
    'clear', 'wayfinder_pick_wf-1', 'clear', 'wayfinder_pick_wf-2',
    'handoff', 'prototype', 'handoff', 'to-spec', 'to-tickets', 'handoff', 'handoff', 'compact',
  ];
  stepAllViaKernel(api, twoTicketReplay, 'R2-F1 Daily 2026-06-07 two-ticket compacted replay');
  const stTwoTicket = api.state();
  assert.equal(stTwoTicket.repoHealth, 15, 'Expected 15 HP at R2-F1 decision point');
  assert.equal(stTwoTicket.hoursLeft, 1);
  assert.equal(stTwoTicket.mission.ticketsRemaining, 2);
  assert.equal(stTwoTicket.mission.windowCompacted, true);
  assert.equal(getAvailableDenisHack(stTwoTicket)?.id, 'hack_force_push');

  // At 15 HP (unedited replay): fatal=true, Ask Matt blocked
  assert.equal(buildDeadline(stTwoTicket).fatal, true, 'R2-F1: 15 HP non-closing force push + compacted implement (12 + 4 = 16 HP) must be fatal');
  assert.equal(buildDeadline(stTwoTicket).rescueAction, null);
  const hint15 = requestHint(stTwoTicket, 'en', 1);
  assert.equal(hint15.blocked, true, `R2-F1: Ask Matt must block guaranteed loss at 15 HP, got ${JSON.stringify(hint15)}`);
  assert.equal(hint15.actionId, null);

  // Exact 16 HP vs 17 HP boundary with live final outcomes
  const st16 = structuredClone(stTwoTicket);
  st16.repoHealth = 16;
  assert.equal(buildDeadline(st16).fatal, true, 'R2-F1: 16 HP non-closing force push + 4 HP compact close must be fatal');
  assert.equal(buildDeadline(st16).rescueAction, null);
  assert.equal(requestHint(st16, 'en', 1).blocked, true);
  api.restore(structuredClone(st16));
  assert.equal(api.step('denis_hack'), true);
  assert.equal(api.step('implement'), true);
  assert.equal(api.status(), 'lost', '16 HP non-closing force push + implement must lose on compactCollapseFatal');
  assert.equal(api.state().lastNotice, 'compactCollapseFatal');

  const st17 = structuredClone(stTwoTicket);
  st17.repoHealth = 17;
  assert.equal(buildDeadline(st17).fatal, false, 'R2-F1: 17 HP survives 12 HP force push + 4 HP compact close at 1 HP');
  assert.equal(buildDeadline(st17).rescueAction, 'denis_hack');
  const hint17 = requestHint(st17, 'en', 1);
  assert.equal(hint17.blocked, false);
  assert.equal(hint17.actionId, 'denis_hack');
  api.restore(structuredClone(st17));
  assert.equal(api.step('denis_hack'), true);
  assert.equal(api.step('implement'), true);
  assert.equal(api.status(), 'won', '17 HP non-closing force push + implement must win at 1 HP');
  assert.equal(api.state().repoHealth, 1);
});

test('Orca Review R1-F2: non-logged Run transitions never duplicate mastery evidence and 300-entry runLog cap preserves monotonic logSeq', () => {
  const { api } = loadKernel();
  startRun(api, 1, { personaId: 'default' });
  stepAllViaKernel(api, [
    'choose_node_0', 'wayfinder', 'clear', 'wayfinder_pick_wf-1', 'clear', 'wayfinder_pick_wf-2',
    'to-spec', 'to-tickets', 'clear', 'implement-spec',
  ], 'R1-F2 Run seed 1 Day 1');
  if (api.legalActions().some((a) => a.id === 'review_fix')) {
    assert.equal(api.step('review_fix'), true);
  }

  const afterDay1 = api.state();
  assert.equal(afterDay1.mission.retroWindow, true, 'Day 1 must reach /retro window');
  assert.equal(afterDay1.runLogAddedLastStep, true, 'Day 1 finishing move must append a fresh runLog entry');
  const seqAfterDay1 = afterDay1.runLogSeq;
  assert.ok(seqAfterDay1 > 0);
  assert.equal(afterDay1.runLog.at(-1).masteryStage, 'run:d1', 'Day 1 decision must be stamped with run:d1');
  const day1Credits = confirmations(afterDay1.runLog);
  assert.deepEqual(day1Credits, [{ id: 'clear', stage: 'run:d1', solo: true }]);

  // retro-a, choose_node_1 (now Day 2!), and wait must NOT append runLog or award run:d2
  assert.equal(api.step('retro-a'), true);
  const afterRetro = api.state();
  assert.equal(afterRetro.runLogAddedLastStep, false, 'retro-a must not mark runLogAddedLastStep');
  assert.equal(afterRetro.runLogSeq, seqAfterDay1);
  assert.deepEqual(confirmations(afterRetro.runLog, { lastLogSeq: seqAfterDay1 }), []);

  assert.equal(api.step('choose_node_1'), true);
  const afterNode2 = api.state();
  assert.equal(afterNode2.run.day, 2);
  assert.equal(afterNode2.runLogAddedLastStep, false, 'choose_node_1 must not mark runLogAddedLastStep');
  assert.equal(afterNode2.runLogSeq, seqAfterDay1);
  assert.equal(afterNode2.runLog.at(-1).masteryStage, 'run:d1', 'Last log entry retains its originating run:d1 stage');
  assert.deepEqual(confirmations(afterNode2.runLog, { lastLogSeq: seqAfterDay1 }), []);

  assert.equal(api.step('wait'), true);
  const afterWait = api.state();
  assert.equal(afterWait.runLogAddedLastStep, false, 'wait must not mark runLogAddedLastStep');
  assert.equal(afterWait.runLogSeq, seqAfterDay1);
  assert.deepEqual(confirmations(afterWait.runLog, { lastLogSeq: seqAfterDay1 }), []);

  // 300-entry runLog cap: monotonic logSeq still distinguishes fresh vs stale decisions
  const capped = structuredClone(afterNode2);
  capped.runLog = Array.from({ length: 300 }, (_, i) => ({
    action: 'grill', ok: true, rolledBack: false, usedDirectHint: false,
    notice: 'grillDocsDone', stageNum: 10, logSeq: i + 1, masteryStage: 'run:d1',
  }));
  capped.runLogSeq = 300;
  api.restore(capped);
  const move = api.legalActions().find((a) => !['wait', 'denis_hack'].includes(a.id))?.id;
  assert.ok(move, 'Day 2 must have a legal gameplay move');
  assert.equal(api.step(move), true);
  const afterCappedMove = api.state();
  assert.equal(afterCappedMove.runLog.length, 300, 'runLog stays capped at 300 entries');
  assert.equal(afterCappedMove.runLogAddedLastStep, true);
  assert.equal(afterCappedMove.runLogSeq, 301, 'runLogSeq advances monotonically past 300');
  assert.equal(afterCappedMove.runLog.at(-1).logSeq, 301);
  assert.equal(afterCappedMove.runLog.at(-1).masteryStage, 'run:d2');
});

test('Orca Review R1-F3: carried hack_make_pretty bomb cannot let ordinary incidents bypass per-stage maxEvents budget', () => {
  // 1. Exact Run seed 11 risky policy replay from R1 review
  const { api } = loadKernel();
  startRun(api, 11, { personaId: 'default' });
  for (let i = 0; i < 180 && api.status() === 'playing'; i += 1) {
    const st = api.state();
    const m = st.mission;
    if (m && Array.isArray(m.midEventsFired)) {
      const maxEvents = m.overtimeMaxEvents || 1;
      const nonJargon = m.midEventsFired.filter((id) => id !== 'jargon_burst');
      assert.ok(
        nonJargon.length <= maxEvents,
        `Step ${i} Day ${st.run?.day}: non-jargon incidents [${nonJargon}] exceeded maxEvents=${maxEvents} (all=[${m.midEventsFired}])`,
      );
      const hasPrettyBomb = Boolean(st.shelf?.denisBombs?.includes('hack_make_pretty'));
      const allowedCap = hasPrettyBomb ? maxEvents + 1 : maxEvents;
      assert.ok(
        m.midEventsFired.length <= allowedCap,
        `Step ${i} Day ${st.run?.day}: total incidents [${m.midEventsFired}] exceeded allowedCap=${allowedCap}`,
      );
    }
    const choice = chooseAction(
      { mode: 'risky', targetOvertimeDays: 1 },
      { observation: observe(st), legal: api.legalActions() },
    );
    if (!choice || !api.step(choice)) break;
  }

  // 2. Direct unit check: maxEvents=1 with hack_make_pretty after jargon_burst blocks all further incidents;
  //    and Overtime maxEvents=2 with hack_make_pretty blocks a 3rd ordinary incident.
  for (const { maxEvents, alreadyFired } of [
    { maxEvents: 1, alreadyFired: ['jargon_burst'] },
    { maxEvents: 2, alreadyFired: ['jargon_burst', 'ci_flake'] },
  ]) {
    startRun(api, 11, { personaId: 'default' });
    api.step('choose_node_0');
    const probe = api.state();
    probe.shelf.denisBombs = ['hack_make_pretty'];
    probe.mission.overtimeMaxEvents = maxEvents;
    probe.mission.midEventsFired = alreadyFired.slice();
    probe.mission.jargonFog = false;
    probe.mission.jargonCleared = true;
    probe.mission.grilled = true;
    probe.contextK = 90;
    probe._rng = 1; // deterministic low roll if evaluated
    api.restore(probe);
    const legal = api.legalActions().map((a) => a.id);
    const stepId = legal.find((id) => ['to-spec', 'to-tickets', 'grill', 'research', 'questionnaire'].includes(id));
    if (stepId) {
      api.step(stepId);
      assert.deepEqual(
        Array.from(api.state().mission.midEventsFired),
        alreadyFired,
        `maxEvents=${maxEvents} with spent jargon_burst must not fire extra incidents`,
      );
    }
  }
});

test('Orca Review R1-F4: M4 mid-stage incident rolls route through GAKernel state._rng while forecasts never advance _rng', () => {
  const { api } = loadKernel();
  startRun(api, 1, { personaId: 'default' });
  stepAllViaKernel(api, [
    'choose_node_0', 'wayfinder', 'clear', 'wayfinder_pick_wf-1', 'clear', 'wayfinder_pick_wf-2',
  ], 'R1-F4 setup before to-spec');

  const baseSnap = api.snapshot();
  const rngBefore = baseSnap._rng;

  // 1. Unified forecast MUST NOT advance S._rng
  const preview = CODEX_MOD.buildUnifiedActionForecast(GAME_RULES, baseSnap, 'to-spec', { locale: 'en' });
  assert.ok(preview && preview.rngSafe === true);
  assert.equal(baseSnap._rng, rngBefore, 'Forecast must never mutate or advance state._rng');

  // 2. Live kernel step advances state._rng and is 100% deterministic under snapshot/restore
  assert.equal(api.step('to-spec'), true);
  const afterLive = api.state();
  assert.notEqual(afterLive._rng, rngBefore, 'Live step evaluating M4 incident roll must advance GAKernel state._rng');

  api.restore(baseSnap);
  assert.equal(api.step('to-spec'), true);
  assert.deepEqual(
    { rng: api.state()._rng, mid: api.state().mission.midEventsFired },
    { rng: afterLive._rng, mid: afterLive.mission.midEventsFired },
    'Restoring snapshot must replay identical _rng and incident outcome',
  );

  // 3. Changing state._rng on restored snapshot governs whether M4 incident triggers
  let triggeredState = null;
  let calmState = null;
  for (let probeRng = 1; probeRng <= 200 && (!triggeredState || !calmState); probeRng += 1) {
    const modSnap = structuredClone(baseSnap);
    modSnap._rng = Math.imul(probeRng, 2654435761) >>> 0;
    api.restore(modSnap);
    api.step('to-spec');
    const st = api.state();
    if (st.mission.midEventsFired.includes('ci_flake') && !triggeredState) triggeredState = st;
    if (st.mission.midEventsFired.length === 0 && !calmState) calmState = st;
  }
  assert.ok(triggeredState, 'Expected a state._rng value that triggers ci_flake');
  assert.ok(calmState, 'Expected a state._rng value that triggers no M4 incident');
});

test('Orca Review R2-F1 & R3-F1: buildDeadline simulates real applyAction for yolo_deploy cost shift and clear-unlocked hack_force_push', () => {
  // 1. R2-F1 unedited replay: Daily 2026-09-14 (single_implement + yolo_deploy, 18 HP, 139k, 3h, 2 tickets)
  {
    const { api } = loadKernel();
    startDaily(api, '2026-09-14');
    stepAllViaKernel(api, [
      'handoff', 'prototype', 'handoff', 'grill', 'to-spec', 'to-tickets', 'to-tickets', 'to-tickets',
      'clear', 'to-tickets', 'denis_hack', 'implement', 'retro-a',
      'wait-what', 'grill-me', 'to-spec', 'to-tickets', 'wizard', 'wait', 'wait', 'wait',
    ], 'R2-F1 Daily 2026-09-14 setup');

    const st = api.state();
    assert.equal(st.repoHealth, 18, 'Expected 18 HP before rescue');
    assert.equal(st.contextK, 139, 'Expected 139k context before rescue');
    assert.equal(st.hoursLeft, 3, 'Expected 3h left before rescue');
    assert.equal(st.mission.ticketsRemaining, 2, 'Expected 2 tickets remaining');

    const dl = buildDeadline(st);
    assert.ok(dl && dl.fatal === false, `Expected nonfatal simulated rescue, got ${JSON.stringify(dl)}`);
    assert.equal(dl.rescueAction, 'clear', 'Must reject lethal hack_ts_ignore (yolo_deploy discount expires) and pick clear -> hack_force_push');

    const hint2 = requestHint(st, 'en', { level: 2 });
    assert.equal(hint2.blocked, false, 'Ask Matt L2 must stay unblocked');
    assert.equal(hint2.actionId, 'clear', 'Ask Matt L2 must recommend clear first');

    // Follow recommendations through the winning last move (clear -> denis_hack -> implement -> review_fix)
    assert.equal(api.step(hint2.actionId), true);
    const afterClearHint = requestHint(api.state(), 'en', { level: 2 });
    assert.equal(afterClearHint.blocked, false);
    assert.equal(afterClearHint.actionId, 'denis_hack', 'After clear, Ask Matt must recommend hack_force_push');
    assert.equal(api.step('denis_hack'), true);
    assert.equal(api.step('implement'), true);
    if (api.state().mission?.pendingReviewChoice) {
      assert.equal(api.step('review_fix'), true);
    }
    assert.equal(api.status(), 'won', 'Following simulated rescue must win Daily 2026-09-14');
    assert.equal(api.state().repoHealth, 6, 'Expected winning finish at 6 HP');
  }

  // 2. R3-F1 unedited replay: Daily 2026-09-14 (13 HP, 144k, 3h, 2 tickets)
  {
    const { api } = loadKernel();
    startDaily(api, '2026-09-14');
    stepAllViaKernel(api, [
      'handoff', 'prototype', 'handoff', 'grill', 'to-spec', 'to-tickets',
      'compact', 'wait-what', 'implement', 'to-tickets', 'denis_hack', 'implement', 'review_push', 'retro-a',
      'wait-what', 'handoff', 'grill-me', 'to-spec', 'to-tickets', 'wait', 'wait', 'wait',
    ], 'R3-F1 Daily 2026-09-14 setup');

    const st = api.state();
    assert.equal(st.repoHealth, 13, 'Expected 13 HP before rescue');
    assert.equal(st.contextK, 144, 'Expected 144k context before rescue');
    assert.equal(st.hoursLeft, 3, 'Expected 3h left before rescue');
    assert.equal(st.mission.ticketsRemaining, 2, 'Expected 2 tickets remaining');

    const dl = buildDeadline(st);
    assert.ok(dl && dl.fatal === false, `Expected nonfatal clear->force_push rescue, got ${JSON.stringify(dl)}`);
    assert.equal(dl.rescueAction, 'clear');

    const hint1 = requestHint(st, 'en', { level: 1 });
    assert.equal(hint1.blocked, false, 'Ask Matt L1 must stay unblocked');
    const hint2 = requestHint(st, 'en', { level: 2 });
    assert.equal(hint2.blocked, false, 'Ask Matt L2 must stay unblocked');
    assert.equal(hint2.actionId, 'clear');

    assert.equal(api.step('clear'), true);
    assert.equal(requestHint(api.state(), 'en', { level: 2 }).actionId, 'denis_hack');
    assert.equal(api.step('denis_hack'), true);
    assert.equal(api.step('implement'), true);
    if (api.state().mission?.pendingReviewChoice) {
      assert.equal(api.step('review_fix'), true);
    }
    assert.equal(api.status(), 'won', 'Following R3-F1 rescue route must win Daily 2026-09-14');
    assert.equal(api.state().repoHealth, 1, 'Expected winning finish at 1 HP');
  }
});

test('Orca Review R1-F5..R1-F10: force-push single outcome, final-stage risk accuracy, forecast fingerprint, caprice events, no_subagent advice & Jan 1-7 Archive', () => {
  // R1-F5: Non-closing and closing hack_force_push emit single outcomes with hack_force_push telemetry (never denisHackOffRepo)
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-01');
    stepAllViaKernel(api, [
      'handoff', 'prototype', 'handoff', 'grill', 'compact', 'to-spec', 'to-tickets', 'clear',
    ], 'R1-F5 force-push setup');
    if (api.state().mission?.humanWall && !api.state().mission?.wizardDone) {
      assert.equal(api.step('wizard'), true, 'Clear oauth_wall if triggered so hack_force_push is exposed');
      if (api.state().contextK > 45) assert.equal(api.step('clear'), true);
    }
    const twoTicketsSnap = api.snapshot();

    // 1. Non-closing force-push (ticketsRemaining 2 -> 1)
    assert.equal(GAME_RULES.getAvailableDenisHack(api.state())?.id, 'hack_force_push');
    const prevGoodNonClose = api.state().goodMoves;
    const prevSaltNonClose = api.state().handSalt;
    assert.equal(api.step('denis_hack'), true);
    const afterNonClose = api.state();
    assert.equal(afterNonClose.mission.ticketsRemaining, 1);
    assert.equal(afterNonClose.mission.retroWindow, false);
    assert.equal(afterNonClose.goodMoves, prevGoodNonClose + 1);
    assert.equal(afterNonClose.handSalt, prevSaltNonClose + 1);
    assert.equal(afterNonClose.lastNotice, 'denisHackApplied');
    assert.equal(afterNonClose.events[0]?.denisHackId, 'hack_force_push');
    assert.equal(afterNonClose.events[0]?.denisBombArmed, true);

    // 2. Closing force-push (ticketsRemaining 1 -> 0, opens retroWindow)
    api.restore(twoTicketsSnap);
    assert.equal(api.step('implement'), true);
    if (api.state().mission?.pendingReviewChoice) assert.equal(api.step('review_fix'), true);
    assert.equal(api.state().mission.ticketsRemaining, 1);
    assert.equal(GAME_RULES.getAvailableDenisHack(api.state())?.id, 'hack_force_push');
    const before = api.state();
    const prevGood = before.goodMoves;
    const prevSalt = before.handSalt;
    assert.equal(api.step('denis_hack'), true);
    const after = api.state();
    assert.equal(after.mission.retroWindow, true, 'Closing force-push on stage 1 must open retroWindow');
    assert.equal(after.goodMoves, prevGood + 1, 'Closing force-push must increment goodMoves exactly once');
    assert.equal(after.handSalt, prevSalt + 1, 'Closing force-push must increment handSalt exactly once');
    assert.equal(after.lastNotice, 'denisHackApplied', 'Closing force-push must not emit denisHackOffRepo');
    assert.equal(after.events[0]?.denisHackId, 'hack_force_push', 'Final event must preserve denisHackId');
    assert.equal(after.events[0]?.denisBombArmed, true, 'Final event must preserve denisBombArmed');
    const vmEn = getViewModel(after, 'en');
    assert.match(vmEn.feedback.stamp, /GIT PUSH -F/i);
    assert.doesNotMatch(vmEn.feedback.stamp, /PITCH SKIPPED/i);
    assert.match(vmEn.feedback.consequence, /−1h/i);
  }

  // R1-F6: Final-stage hack_skip_tests & hack_force_push preview/notice match actual +20% (and 0% when closing last ticket)
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-02');
    stepAllViaKernel(api, ['arch', 'subagent', 'grill', 'implement', 'retro-b'], 'R1-F6 skip-tests final stage setup');
    const vmBefore = getViewModel(api.state(), 'en');
    assert.equal(vmBefore.denisHack?.id, 'hack_skip_tests');
    assert.equal(vmBefore.denisHack?.isFinalStage, true);
    assert.equal(vmBefore.denisHack?.finalStageEffect, 'risk');
    assert.equal(vmBefore.denisHack?.finalStageRiskPct, 20, 'Final-stage hack_skip_tests must advertise +20% risk, not +25%');
    assert.equal(api.step('denis_hack'), true);
    const vmAfter = getViewModel(api.state(), 'en');
    assert.match(vmAfter.feedback.consequence, /\+20%/);
    assert.doesNotMatch(vmAfter.feedback.consequence, /\+25%/);
  }
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-05');
    let guard = 0;
    while (api.status() === 'playing' && guard++ < 60) {
      const st = api.state();
      if (st.mission?.retroWindow) {
        assert.equal(api.step('retro-c'), true);
        continue;
      }
      if (st.stagesCleared === 1 && st.mission?.ticketsDone && st.mission?.ticketsRemaining === 2) {
        break;
      }
      const act = chooseAction({}, { observation: observe(st), legal: publicLegal(api) });
      assert.equal(api.step(act), true);
    }
    const vmTwo = getViewModel(api.state(), 'en');
    assert.equal(vmTwo.denisHack?.id, 'hack_force_push');
    assert.equal(vmTwo.denisHack?.isFinalStage, true);
    assert.equal(vmTwo.denisHack?.finalStageEffect, 'risk');
    assert.equal(vmTwo.denisHack?.finalStageRiskPct, 20, 'Non-closing final-stage hack_force_push must advertise +20%');

    // Close 1 ticket cleanly so 1 ticket remains -> closing force-push must suppress upcoming-review warning
    assert.equal(api.step('clear'), true);
    assert.equal(api.step('implement'), true);
    if (api.state().mission?.pendingReviewChoice) {
      assert.equal(api.step('review_fix'), true);
    }
    while (api.state().hoursLeft > 3) {
      assert.equal(api.step('wait'), true);
    }
    const vmOne = getViewModel(api.state(), 'en');
    assert.equal(vmOne.denisHack?.id, 'hack_force_push');
    assert.equal(vmOne.denisHack?.finalStageEffect, 'none', 'Closing final-stage hack_force_push must suppress upcoming-review warning');
    assert.equal(vmOne.denisHack?.finalStageRiskPct, 0);
  }

  // R1-F7: Forecast cache fingerprint invalidates when ciFlakeActive or contextDriftPenaltyK changes at the same stepSeq/turn
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-01');
    stepAllViaKernel(api, [
      'handoff', 'prototype', 'handoff', 'grill', 'compact', 'to-spec', 'to-tickets', 'clear',
    ], 'R1-F7 forecast cache setup');
    if (api.state().mission?.humanWall && !api.state().mission?.wizardDone) {
      assert.equal(api.step('wizard'), true);
      if (api.state().contextK > 45) assert.equal(api.step('clear'), true);
    }
    CODEX_MOD.clearForecastCache(GAME_RULES);
    const snapClean = api.snapshot();
    const fClean = CODEX_MOD.buildUnifiedActionForecast(GAME_RULES, snapClean, 'implement', { locale: 'en' });
    const fpClean = CODEX_MOD.getForecastStateFingerprint(snapClean);

    const snapFlake = structuredClone(snapClean);
    snapFlake.mission.ciFlakeActive = true;
    const fpFlake = CODEX_MOD.getForecastStateFingerprint(snapFlake);
    assert.notEqual(fpFlake, fpClean, 'ciFlakeActive must change forecast fingerprint');
    const fFlake = CODEX_MOD.buildUnifiedActionForecast(GAME_RULES, snapFlake, 'implement', { locale: 'en' });
    assert.equal(fFlake.preview.reviewRisk, getReviewRisk(snapFlake, 'implement'), 'Cached forecast must reflect ciFlakeActive risk immediately');
    assert.ok(fFlake.preview.reviewRisk > fClean.preview.reviewRisk, 'ciFlakeActive must raise forecast reviewRisk');
  }

  // R1-F8: main.js reads current-turn S.events directly (no prevEventsLen slice that drops caprice cues on stage transitions)
  {
    const mainSrc = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');
    assert.equal(/S\.events\.slice\([^)]*prevEventsLen/.test(mainSrc), false, 'main.js must not slice S.events by prevEventsLen');
  }

  // R1-F9: no_subagent Daily modifier never recommends Subagent after premature /clear
  {
    const { api } = loadKernel();
    startDaily(api, '2026-02-02');
    assert.equal(api.state().daily?.modifier?.id, 'no_subagent');
    assert.equal(api.legalActions().some((a) => a.id === 'subagent'), false);
    assert.equal(api.step('clear'), true);
    const vm = getViewModel(api.state(), 'en');
    assert.doesNotMatch(vm.feedback.consequence, /subagent/i, 'no_subagent must not advise offloading to Subagent');
    assert.doesNotMatch(vm.feedback.bark?.text || '', /subagent/i, 'no_subagent bark must not advise Subagent');
  }

  // R1-F10: Jan 1-7 pre-epoch Daily Archive windows all have 7/7 distinct modifiers
  for (let d = 1; d <= 7; d += 1) {
    const dateStr = `2026-01-0${d}`;
    const archive = buildDailyArchiveEntries(dateStr, {}, 'en', 7);
    assert.equal(archive.length, 7);
    assert.equal(
      new Set(archive.map((e) => e.modifierId)).size,
      7,
      `${dateStr} Archive must contain 7/7 distinct modifiers`,
    );
  }
});
