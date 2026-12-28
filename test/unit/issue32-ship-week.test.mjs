import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAME_RULES,
  buildTomorrowPlan,
  campaignForecast,
  getViewModel,
  observe,
  requestHint,
  tokenCost,
} from '../../public/play/rules.js';
import { getCodex } from '../../public/play/codex.js';
import { predictActionContextPreview } from '../../public/play/forecast.js';
import { makePolicy } from '../../agents/policy.mjs';
import { loadKernel, startCampaign } from './_helpers.mjs';

function runToStage(seed, targetStage, options = {}) {
  const { kernel, api } = loadKernel();
  startCampaign(api, seed, options);
  const opt = makePolicy('optimal');
  for (let i = 0; i < 160 && api.status() === 'playing' && kernel.S.mission.num < targetStage; i += 1) {
    const move = opt({ observation: observe(kernel.S), legal: api.legalActions() });
    assert.ok(api.step(move), `seed=${seed} stage=${kernel.S.mission.num} failed step ${move}`);
  }
  return { kernel, api };
}

function runFullWeek(seed, options = {}, mode = 'optimal') {
  const { kernel, api } = loadKernel();
  startCampaign(api, seed, options);
  const pol = makePolicy(mode);
  for (let i = 0; i < 160 && api.status() === 'playing'; i += 1) {
    const move = pol({ observation: observe(kernel.S), legal: api.legalActions() });
    assert.ok(api.step(move), `seed=${seed} stage=${kernel.S.mission.num} failed step ${move}`);
  }
  return { status: api.status(), state: kernel.S, api };
}

test('Issue #32 AC1: Stage 10 0h demo offers terminal postpone without duplicating materials, and solver exits defer -> prepare cleanly', () => {
  const { kernel, api } = runToStage(400320, 10);
  for (const move of [
    'questionnaire', 'research', 'clear', 'wayfinder', 'prototype',
    { id: 'wayfinder_pick_audience', target: 'demo' }, 'to-spec', 'to-tickets', 'implement-spec',
  ]) {
    assert.ok(api.step(move), `setup step failed: ${JSON.stringify(move)}`);
  }
  while (kernel.S.mission.release?.demo?.scene !== 'decision') {
    assert.ok(api.step('begin-demo'));
  }
  const decisionSnap = api.snapshot();

  // (a) 0h deadlock eliminated + zero material duplication across defer <-> revise
  api.restore(decisionSnap);
  kernel.S.hoursLeft = 0;
  assert.ok(api.step({ id: 'begin-demo', target: 'defer' }));
  const countAfterFirstDefer = kernel.S.project.materials.filter((m) => m.name === 'RELEASE-100/next').length;
  assert.equal(countAfterFirstDefer, 1);

  for (let loop = 0; loop < 3; loop += 1) {
    assert.ok(api.step({ id: 'begin-demo', target: 'revise' }));
    assert.ok(api.step({ id: 'begin-demo', target: 'defer' }));
    const nextCount = kernel.S.project.materials.filter((m) => m.name === 'RELEASE-100/next').length;
    assert.equal(nextCount, 1, 'defer <-> revise must never duplicate RELEASE-100/next');
  }

  const targetsAtZero = api.legalActions().find((a) => a.id === 'begin-demo').targets.map((t) => t.target);
  assert.equal(targetsAtZero[0], 'postpone', '0h no-launch-scope decision must offer terminal postpone first');
  assert.ok(api.step({ id: 'begin-demo', target: 'postpone' }));
  assert.equal(api.status(), 'won');
  assert.equal(kernel.S.mission.release.launched, false);
  assert.equal(kernel.S.mission.release.decision.outcome, 'stopped');
  assert.equal(kernel.S.mission.release.decision.blocker, 'hours');

  // (b) defer -> prepare with 4h remaining: solver upgrades to pilot without looping on begin-demo(resume)
  api.restore(decisionSnap);
  kernel.S.hoursLeft = 4;
  assert.ok(api.step({ id: 'begin-demo', target: 'defer' }));
  assert.ok(api.step({ id: 'begin-demo', target: 'prepare' }));
  const opt = makePolicy('optimal');
  let resumeCalls = 0;
  for (let i = 0; i < 32 && api.status() === 'playing'; i += 1) {
    const legal = api.legalActions();
    const move = opt({ observation: observe(kernel.S), legal });
    if (move === 'begin-demo' && kernel.S.mission.release?.savedDemo) resumeCalls += 1;
    assert.ok(api.step(move), `post-prepare step failed: ${move}`);
  }
  assert.equal(resumeCalls, 0, 'solver must not loop back into begin-demo(resume) when hours remain to upgrade');
  assert.equal(api.status(), 'won');
  assert.equal(kernel.S.mission.release.launched, 'pilot');
  assert.equal(kernel.S.mission.release.decision.outcome, 'controlled');

  // (c) defer -> prepare with 1h left reaches 0h and exits cleanly via resume -> postpone without looping
  api.restore(decisionSnap);
  assert.ok(api.step({ id: 'begin-demo', target: 'defer' }));
  assert.ok(api.step({ id: 'begin-demo', target: 'prepare' }));
  kernel.S.hoursLeft = 1;
  for (let i = 0; i < 12 && api.status() === 'playing'; i += 1) {
    const move = opt({ observation: observe(kernel.S), legal: api.legalActions() });
    assert.ok(api.step(move), `1h post-prepare step failed: ${move}`);
  }
  assert.equal(api.status(), 'won');
  assert.equal(kernel.S.mission.release.decision.outcome, 'stopped');
});

test('Issue #32 AC2: Stage 8 gross churn dialog matches 2h rework cost and unagreed 3.33% formula is flagged disputed rather than verified 4%', () => {
  // 1. Workshop dialog trade-off copy matches exact 2h rework charged by build engine in EN/ZH/RU
  const { api } = runToStage(1000, 8);
  assert.ok(api.step({ id: 'questionnaire', target: 'irina' }));
  assert.ok(api.step('wizard'));
  assert.ok(api.step({ id: 'grill', target: 'gross' }));
  assert.ok(api.step('handoff'));
  const grossForecast = campaignForecast(api.state(), 'implement');
  assert.equal(grossForecast.reviewRisk, 100);
  assert.equal(grossForecast.rework, 2, 'Stage 8 gross churn review rework must be 2h');

  for (const loc of ['en', 'zh', 'ru']) {
    const dict = JSON.parse(readFileSync(new URL(`../../public/play/i18n/${loc}.json`, import.meta.url), 'utf8'));
    assert.match(dict.churnTradeoff_gross, /2\s?(?:h|ч)/i, `${loc}.json churnTradeoff_gross must advertise 2h rework`);
    assert.doesNotMatch(dict.churnTradeoff_gross, /\+1\s?(?:h|ч)/i, `${loc}.json churnTradeoff_gross must not promise +1h rework`);
  }

  // 2. Find a seed where grill('new') (45% review risk) passes review without review_fix -> must be flagged disputed, NOT verified 4%
  let foundPass = false;
  for (let seed = 1000; seed < 1060 && !foundPass; seed += 1) {
    const { kernel: k8, api: a8 } = loadKernel();
    startCampaign(a8, seed, { stageIndex: 7 });
    assert.ok(a8.step({ id: 'questionnaire', target: 'irina' }));
    assert.ok(a8.step('wizard'));
    assert.ok(a8.step({ id: 'grill', target: 'new' }));
    assert.ok(a8.step('handoff'));
    assert.ok(a8.step('implement'));
    if (!k8.S.mission.pendingReviewChoice && k8.S.project.churn) {
      foundPass = true;
      assert.equal(k8.S.project.churn.percent, 3.33);
      assert.equal(k8.S.project.churn.disputed, true);
      const rec = k8.S.project.materials.find((x) => x.id === k8.S.project.churn.id);
      assert.equal(rec.status, 'disputed', 'Unagreed 3.33% formula must be flagged disputed, never verified');
      assert.notEqual(rec.detailKey, 'churnResult', 'Must not reuse agreed 4% churnResult description');
      assert.ok(rec.limits.includes('churnDisputedLimit'));

      for (const loc of ['en', 'zh', 'ru']) {
        const vmMat = getViewModel(k8.S, loc).project.materials.find((x) => x.id === rec.id);
        assert.match(vmMat.detail, /3\.33|3,33/, `${loc}: disputed report detail must cite 3.33%`);
        assert.doesNotMatch(vmMat.detail, /40\s*\/\s*1\s*000\s*=\s*4%/, `${loc}: disputed report must not claim 40 / 1 000 = 4%`);
      }
    }
  }
  assert.ok(foundPass, 'Must encounter at least one seed where 45% new-churn review passes');
});

test('Issue #32 AC3: Stage 7 BILLING-70 guidance is accurate and all 8 Act 2-3 target choices match target-aware forecasts (including >100k)', () => {
  // 1. Stage 7 BILLING-70 guidance does not tell the player to /clear after every branch
  {
    const { kernel } = runToStage(1000, 7);
    for (const loc of ['en', 'zh', 'ru']) {
      const h2 = requestHint(kernel.S, loc, { level: 2, record: false });
      assert.equal(h2.actionId, 'wayfinder');
      assert.match(h2.text, /100k/, `${loc} BILLING-70 L2 hint must explain clearing near 100k`);
      const vm = getViewModel(kernel.S, loc);
      const wfCard = (vm.actions?.focus || vm.actions?.skills || []).find((a) => a.id === 'wayfinder');
      assert.ok(wfCard, `${loc} BILLING-70 hand must include wayfinder card`);
      assert.match(wfCard.when, /100k/, `${loc} BILLING-70 card when must explain clearing near 100k`);
      const codexWf = getCodex(loc, GAME_RULES.getModePolicy(kernel.S)).cards.find((c) => c.id === 'wayfinder');
      assert.match(codexWf.shelfEffect, /100k/, `${loc} Codex wayfinder shelfEffect must explain 100k clear rule`);
      assert.doesNotMatch(codexWf.avoidWhen, /never tackle more than one fork|никогда не закрывай больше одной|同时攻克多条分叉/i);
    }
  }

  // 2. All 8 target-dependent Act 2-3 choices: forecast nextK === actual post-step S.contextK
  const verifyTargetForecast = (api, id, target, { expectZone = null } = {}) => {
    const snap = api.snapshot();
    const stBefore = api.state();
    const cf = campaignForecast(stBefore, id, target);
    const prev = predictActionContextPreview(GAME_RULES, stBefore, id, 'en', target);
    const tc = tokenCost(stBefore, id, target);
    assert.equal(cf.cost, tc, `${id}(${target}): campaignForecast.cost must match tokenCost`);
    assert.equal(prev.nextK, cf.nextK, `${id}(${target}): predictActionContextPreview.nextK must match campaignForecast.nextK`);
    if (expectZone) {
      assert.equal(prev.zone, expectZone, `${id}(${target}): expected zone ${expectZone}, got ${prev.zone} (${prev.nextK}k)`);
    }
    assert.ok(api.step({ id, target }), `${id}(${target}) step failed`);
    const actualK = api.state().contextK;
    assert.equal(actualK, prev.nextK, `${id}(${target}): forecast (${prev.nextK}k) must equal actual (${actualK}k)`);
    api.restore(snap);
  };

  // Choice 1: Stage 6 grill(allow_b)
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: 5 });
    assert.ok(api.step('research'));
    assert.ok(api.step('arch'));
    verifyTargetForecast(api, 'grill', 'AccessGuard');
    verifyTargetForecast(api, 'grill', 'allow_b');
    assert.ok(tokenCost(api.state(), 'grill', 'allow_b') < tokenCost(api.state(), 'grill', 'AccessGuard'));
  }

  // Choices 2 & 3: Stage 7 wayfinder_pick_lag(daily) & wayfinder_pick_lag(instant) crossing >100k into Risk Zone!
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: 6 });
    assert.ok(api.step('wayfinder'));
    assert.equal(api.state().contextK, 88);
    verifyTargetForecast(api, 'wayfinder_pick_lag', 'quarter', { expectZone: 'smart' });
    verifyTargetForecast(api, 'wayfinder_pick_lag', 'daily', { expectZone: 'smart' });
    verifyTargetForecast(api, 'wayfinder_pick_lag', 'instant', { expectZone: 'risk' });
    assert.equal(campaignForecast(api.state(), 'wayfinder_pick_lag', 'instant').nextK, 106, 'wayfinder_pick_lag(instant) from 88k must forecast 106k (>100k Risk Zone)');
  }

  // Choices 4 & 5: Stage 8 questionnaire(irina-brief) & questionnaire(denis)
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: 7 });
    verifyTargetForecast(api, 'questionnaire', 'irina');
    verifyTargetForecast(api, 'questionnaire', 'irina-brief');
    verifyTargetForecast(api, 'questionnaire', 'denis');
  }

  // Choices 6 & 7: Stage 8 grill(gross) & grill(new)
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: 7 });
    assert.ok(api.step({ id: 'questionnaire', target: 'irina' }));
    assert.ok(api.step('wizard'));
    verifyTargetForecast(api, 'grill', 'cohort');
    verifyTargetForecast(api, 'grill', 'gross');
    verifyTargetForecast(api, 'grill', 'new');
  }

  // Choice 8: Stage 10 prototype(short-path)
  {
    const { api } = runToStage(1000, 10);
    assert.ok(api.step('questionnaire'));
    assert.ok(api.step('research'));
    assert.ok(api.step('clear'));
    assert.ok(api.step('wayfinder'));
    verifyTargetForecast(api, 'prototype', 'full-flow');
    verifyTargetForecast(api, 'prototype', 'short-path');
    assert.ok(tokenCost(api.state(), 'prototype', 'short-path') < tokenCost(api.state(), 'prototype', 'full-flow'));
  }
});

test('Issue #32 AC4: Dynamic rotated Dossier & Stage 8 demo proof, Replay same project lineup fidelity, no Stage 5 slider, and 15h Stage 10', () => {
  const run1 = runFullWeek(1000, { campaignRunCount: 0, recentScenarios: [] });
  assert.equal(run1.status, 'won');
  const curatedIds = run1.state.campaignLineup.slice();
  assert.equal(curatedIds.length, 10);

  // Rotated New Week
  const run2 = runFullWeek(1005, { campaignRunCount: 1, recentScenarios: curatedIds });
  assert.equal(run2.status, 'won');
  const rotIds = run2.state.campaignLineup.slice();
  assert.equal(rotIds.length, 10);
  assert.equal(rotIds[9], 'pay-friday-boss', 'Friday finale is always anchored');

  // Dynamic Project Dossier on rotated run: weekMap titles match actual rotated scenarios (0/10 mismatches)
  for (const loc of ['en', 'zh', 'ru']) {
    const dict = JSON.parse(readFileSync(new URL(`../../public/play/i18n/${loc}.json`, import.meta.url), 'utf8'));
    const vm = getViewModel(run2.state, loc);
    const { dossier, readiness } = vm.project;
    assert.equal(dossier.weekMap.length, 10);
    for (let i = 0; i < 10; i += 1) {
      assert.equal(dossier.weekMap[i].scenarioId, rotIds[i], `Stage ${i + 1} dossier scenarioId must match rotated lineup`);
      if (rotIds[i] !== curatedIds[i]) {
        assert.equal(
          dossier.weekMap[i].title,
          dict[`sc_${rotIds[i]}_title`],
          `[${loc}] Rotated stage ${i + 1} dossier title must match actual rotated scenario`,
        );
        if (i < 9) {
          assert.equal(
            readiness[i].title,
            dict[`sc_${rotIds[i]}_title`],
            `[${loc}] Rotated stage ${i + 1} readiness title must match actual rotated scenario`,
          );
        }
      }
    }
  }

  // Rotated Stage 8 demo proof has NO synthetic 4% churn
  const ch = run2.state.project.churn;
  assert.equal(ch.rotated, true);
  assert.equal(ch.percent, undefined, 'Rotated Stage 8 must not inject synthetic 4% churn');
  assert.equal(ch.task, rotIds[7]);
  assert.equal(ch.titleKey, `sc_${rotIds[7]}_title`);

  // Replay same project preserves last completed rotated campaign lineup
  const { api: replayApi } = loadKernel();
  startCampaign(replayApi, 1099, {
    campaignRunCount: 2,
    recentScenarios: [...curatedIds, ...rotIds].slice(-18),
    replaySameProject: true,
    replayLineup: rotIds,
  });
  assert.deepEqual(
    Array.from(replayApi.state().campaignLineup),
    Array.from(rotIds),
    'Replay same project must preserve the exact lineup of the last completed campaign run',
  );

  // First replay with no saved lineup falls back to starter curated project
  const { api: fallbackApi } = loadKernel();
  startCampaign(fallbackApi, 1099, {
    campaignRunCount: 1,
    recentScenarios: curatedIds,
    replaySameProject: true,
    replayLineup: [],
  });
  assert.deepEqual(
    Array.from(fallbackApi.state().campaignLineup),
    Array.from(curatedIds),
    'First replay with empty replayLineup must fall back to starter curated project',
  );

  // Stage 5 buyer slider removed (only pilot & all targets; no #pitch-buyers in workshop-ui.js)
  const { api: s5 } = loadKernel();
  startCampaign(s5, 1000, { stageIndex: 4 });
  assert.ok(s5.step('wait-what'));
  const pitchTargets = s5.legalActions().find((a) => a.id === 'grill-me').targets.map((t) => t.target);
  assert.deepEqual(Array.from(pitchTargets), ['pilot', 'all']);
  const workshopSrc = readFileSync(new URL('../../public/play/workshop-ui.js', import.meta.url), 'utf8');
  assert.equal(workshopSrc.includes('pitch-buyers'), false, 'Cosmetic #pitch-buyers slider must be removed');
});

test('Issue #32 AC5: Tomorrow Plan handles deadline losses, stopped launches, unlinked L2 hints, and zero kopeck lore across EN/ZH/RU', () => {
  // 1. Deadline loss with empty mistake log does NOT praise a clean run
  const deadlineLossState = {
    mode: 'campaign',
    status: 'lost',
    lastCause: 'deadline',
    hoursLeft: 0,
    stagesCleared: 7,
    totalStages: 10,
    trail: { tornadoHits: 0, unresolvedDebt: 0 },
    shelf: { glossary: true },
    runLog: [{ action: 'wayfinder', ok: true, stageNum: 7 }],
    levelLog: [{ action: 'wayfinder', ok: true, stageNum: 7 }],
  };
  for (const loc of ['en', 'zh', 'ru']) {
    const dict = JSON.parse(readFileSync(new URL(`../../public/play/i18n/${loc}.json`, import.meta.url), 'utf8'));
    const plan = buildTomorrowPlan(deadlineLossState, loc);
    assert.notEqual(plan.summary, dict.plan_patterns.clean.summary, `[${loc}] Deadline loss must never praise a clean run`);
    assert.equal(plan.summary, dict.tpSummaryDeadlineClean, `[${loc}] Deadline loss with 0 mistakes must use tpSummaryDeadlineClean`);
  }

  // 2. Stopped launch on Stage 10 shows stopped-launch next step instead of generic clean praise
  const stoppedState = {
    mode: 'campaign',
    status: 'won',
    stagesCleared: 10,
    totalStages: 10,
    hoursLeft: 0,
    trail: { tornadoHits: 0, unresolvedDebt: 0 },
    shelf: { glossary: true },
    mission: {
      release: {
        decision: { outcome: 'stopped', blocker: 'hours', action: 'demoPostponeAction' },
      },
    },
    runLog: [{ action: 'to-spec', ok: true, stageNum: 10 }],
    levelLog: [],
  };
  for (const loc of ['en', 'zh', 'ru']) {
    const dict = JSON.parse(readFileSync(new URL(`../../public/play/i18n/${loc}.json`, import.meta.url), 'utf8'));
    const plan = buildTomorrowPlan(stoppedState, loc);
    assert.notEqual(plan.summary, dict.plan_patterns.clean.summary, `[${loc}] Stopped launch must not show generic clean praise`);
    assert.ok(plan.summary.includes(dict.demoPostponeAction), `[${loc}] Stopped launch summary must include the next step`);
  }

  // 3. Single L2 hint before begin-demo is NOT misattributed to /grill-with-docs
  const beginDemoL2State = {
    mode: 'campaign',
    status: 'won',
    stagesCleared: 10,
    totalStages: 10,
    hoursLeft: 2,
    directHintsUsed: 1,
    trail: { tornadoHits: 0, unresolvedDebt: 0 },
    shelf: { glossary: true },
    runLog: [
      { action: 'to-spec', ok: true, usedDirectHint: false, stageNum: 10 },
      { action: 'begin-demo', ok: true, usedDirectHint: true, stageNum: 10 },
    ],
    levelLog: [],
  };
  for (const loc of ['en', 'zh', 'ru']) {
    const dict = JSON.parse(readFileSync(new URL(`../../public/play/i18n/${loc}.json`, import.meta.url), 'utf8'));
    const plan = buildTomorrowPlan(beginDemoL2State, loc);
    assert.equal(plan.summary.includes('/grill-with-docs'), false, `[${loc}] L2 hint on begin-demo must never be misattributed to /grill-with-docs`);
    assert.equal(plan.summary, dict.tpSummaryCleanWithL2Neutral, `[${loc}] Unlinked L2 hint must use neutral wording`);
  }

  // 4. Zero fictional kopeck / currency lore in Codex & Tomorrow's Plan across EN/ZH/RU
  const forbidden = /копе|коп\.|kopeck|kopek|戈比|500\s*₽|5\s*₽|5\s*rubl|5\s*рубл|5\s*卢布/i;
  for (const loc of ['en', 'zh', 'ru']) {
    const codex = getCodex(loc);
    for (const card of codex.cards) {
      for (const field of ['title', 'symptom', 'shelfEffect', 'promptExample', 'transferPrompt', 'avoidWhen', 'flavor']) {
        assert.doesNotMatch(String(card[field] || ''), forbidden, `[${loc}] codex card ${card.id}.${field} must not contain kopeck lore`);
      }
    }
    const plan = buildTomorrowPlan(deadlineLossState, loc);
    for (const rec of plan.recommendations) {
      assert.doesNotMatch(rec.promptExample, forbidden, `[${loc}] recommendation ${rec.id} promptExample must not contain kopeck lore`);
      assert.doesNotMatch(rec.transferPrompt, forbidden, `[${loc}] recommendation ${rec.id} transferPrompt must not contain kopeck lore`);
    }
  }
});
