import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAME_RULES,
  getViewModel,
  observe,
  tokenCost,
  getReviewRisk,
} from '../../public/play/rules.js';
import { makePolicy } from '../../agents/policy.mjs';
import { loadKernel, startCampaign } from './_helpers.mjs';

function runCampaignToEnd(seed, options = {}, mode = 'optimal') {
  const { kernel, api } = loadKernel();
  startCampaign(api, seed, options);
  const pol = makePolicy(mode);
  const steps = [];
  for (let i = 0; i < 160 && api.status() === 'playing'; i += 1) {
    const S = kernel.S;
    const legal = api.legalActions();
    const act = pol({ observation: observe(S), legal });
    const a = legal.find((x) => x.id === act);
    const stage = S.mission.num;
    const beforeH = S.hoursLeft;
    steps.push({
      stage,
      act,
      workshop: a?.workshop || null,
      targetCount: a?.targets?.length || 0,
      inDemo: Boolean(S.mission.release?.demo),
      budget: S.mission.hoursBudget,
      hoursCost: a?.hours || 0,
      beforeH,
    });
    assert.ok(api.step(act), `seed=${seed} stage=${stage} failed step ${act}`);
    steps.at(-1).afterH = kernel.S.mission.num === stage ? kernel.S.hoursLeft : beforeH - (a?.hours || 0);
  }
  return { status: api.status(), state: kernel.S, steps };
}

test('Issue #13 (SG-PX-09): Rotated New Week populates all 9 readiness rows, unlocks all 5 Friday demo scenes with zero missing proofs, and anchors Friday finale', () => {
  const run1 = runCampaignToEnd(1000, { campaignRunCount: 0, recentScenarios: [] });
  assert.equal(run1.status, 'won');
  const curatedIds = run1.state.playedScenarios.slice();
  assert.equal(curatedIds.length, 10);

  for (const seed of [1001, 1002, 1003, 1004, 1005]) {
    const rot = runCampaignToEnd(seed, { campaignRunCount: 1, recentScenarios: curatedIds });
    assert.equal(rot.status, 'won', `rotated seed=${seed} must win`);
    const S = rot.state;
    const candidate = S.mission.release?.candidate;
    assert.ok(candidate, `seed=${seed} must build Friday release candidate`);
    assert.deepEqual(
      Array.from(candidate.safeScenes),
      ['buyer', 'events', 'partner', 'analytics', 'refund'],
      `seed=${seed} rotated New Week must unlock all 5 Friday demo scenes`,
    );
    assert.ok(S.project.churn && S.project.churn.id, `seed=${seed} rotated Stage 8 must record churn report`);

    // Zero bogus "missing record" entries: every demo scene meets its required proof count
    const needed = { buyer: 2, events: 2, partner: 1, analytics: 1, refund: 1 };
    for (const [scene, minCount] of Object.entries(needed)) {
      const ids = candidate.proof?.[scene] || [];
      assert.ok(
        ids.length >= minCount,
        `seed=${seed} scene "${scene}" expected >=${minCount} proof records, got ${ids.length} (${JSON.stringify(ids)})`,
      );
    }

    // All 9 readiness rows populated across stages 1..9 in EN/ZH/RU
    for (const loc of ['en', 'zh', 'ru']) {
      const readiness = getViewModel(S, loc).project.readiness;
      assert.equal(readiness.length, 9);
      for (const row of readiness) {
        assert.ok(row.records.length > 0, `seed=${seed} (${loc}) readiness stage ${row.stage} must not be empty`);
      }
      for (const st of [1, 2, 3, 4, 6, 8, 9]) {
        assert.equal(
          readiness[st - 1].checkedOn,
          candidate.version,
          `seed=${seed} (${loc}) readiness stage ${st} must be certified on ${candidate.version}`,
        );
      }
    }
  }

  // Friday release finale is always anchored on pay-friday-boss (rotateFinale removed cleanly)
  const { api } = loadKernel();
  startCampaign(api, 1007, { campaignRunCount: 1, recentScenarios: curatedIds });
  const snap = api.snapshot();
  assert.equal('rotateFinale' in snap, false, 'rotateFinale must be removed from campaign state');
  const future10 = snap.future.at(-1);
  assert.equal(future10.scenarioId, 'pay-friday-boss', 'Stage 10 finale must always stay anchored on pay-friday-boss');
  const migrated = GAME_RULES.migrateSavedCampaign({ version: 5, state: snap });
  assert.equal('rotateFinale' in migrated.state, false);
  assert.equal('rotateFinale' in getViewModel(migrated.state, 'en').campaign, false);
});

test('Issue #13 (SG-PX-10): Single-target rubber-stamps execute directly on table, keeping Ship Week workshop modal frequency <= 25%', () => {
  const run = runCampaignToEnd(1000, { campaignRunCount: 0, recentScenarios: [] });
  assert.equal(run.status, 'won');

  const demoAsOneMoves = run.steps.filter((s) => !(s.act === 'begin-demo' && s.inDemo));
  const workshopMoves = demoAsOneMoves.filter((s) => Boolean(s.workshop));
  const singleTargetModals = workshopMoves.filter((s) => s.targetCount === 1 && s.act !== 'begin-demo');

  assert.equal(singleTargetModals.length, 0, `Zero single-target rubber-stamp modals allowed, found: ${JSON.stringify(singleTargetModals)}`);
  const ratioDemoAsOne = workshopMoves.length / demoAsOneMoves.length;
  const ratioAllSteps = workshopMoves.length / run.steps.length;
  assert.ok(
    ratioDemoAsOne <= 0.25,
    `Workshop modal frequency (demo-as-1) must be <= 25%, got ${(ratioDemoAsOne * 100).toFixed(1)}% (${workshopMoves.length}/${demoAsOneMoves.length})`,
  );
  assert.ok(
    ratioAllSteps <= 0.25,
    `Workshop modal frequency (all steps) must be <= 25%, got ${(ratioAllSteps * 100).toFixed(1)}% (${workshopMoves.length}/${run.steps.length})`,
  );
});

test('Issue #13 (SG-PX-10): Act 2-3 converted quizzes (AccessGuard, lag, Stage 8 questionnaire, compareChurn, Stage 10 prototype) produce distinct mechanical outcomes', () => {
  // 1. Stage 6 AccessGuard vs allow_b
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: 5 });
    assert.ok(api.step('research'));
    assert.ok(api.step('arch'));
    const fork = api.snapshot();

    api.restore(fork);
    assert.ok(api.step({ id: 'grill', target: 'AccessGuard' }));
    const kGuard = api.state().contextK;
    assert.ok(api.step('clear'));
    const riskGuard = getReviewRisk(api.state(), 'implement');
    assert.ok(api.step('implement'));
    const policyGuard = api.state().project.access?.policy;
    const debtGuard = api.state().trail.unresolvedDebt;

    api.restore(fork);
    assert.ok(api.step({ id: 'grill', target: 'allow_b' }));
    const kAllow = api.state().contextK;
    assert.ok(kAllow < kGuard, `allow_b must save tokens now (${kAllow}k < ${kGuard}k)`);
    assert.ok(api.step('clear'));
    const riskAllow = getReviewRisk(api.state(), 'implement');
    assert.ok(riskAllow > riskGuard, `allow_b must carry higher review risk (${riskAllow}% > ${riskGuard}%)`);
    assert.ok(api.step('implement'));
    if (api.state().mission.pendingReviewChoice) assert.ok(api.step('review_fix'));
    assert.equal(policyGuard, 'AccessGuard');
    assert.equal(api.state().project.access?.policy, 'local');
    assert.equal(debtGuard, 0);
    assert.equal(api.state().trail.unresolvedDebt, 1);
  }

  // 2. Stage 7 lag: quarter vs instant vs daily
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: 6 });
    assert.ok(api.step('wayfinder'));
    assert.ok(api.step('clear'));
    const fork = api.snapshot();

    const results = {};
    for (const target of ['quarter', 'instant', 'daily']) {
      api.restore(fork);
      assert.ok(api.step({ id: 'wayfinder_pick_lag', target }), target);
      results[target] = {
        contextK: api.state().contextK,
        lagMinutes: api.state().mission.billing.lagMinutes,
        syncCostK: tokenCost(api.state(), 'wayfinder_pick_sync'),
      };
    }
    assert.equal(results.quarter.lagMinutes, 15);
    assert.equal(results.instant.lagMinutes, 0);
    assert.equal(results.daily.lagMinutes, 1440);
    assert.ok(results.instant.contextK > results.quarter.contextK, 'instant lag must add lock-contention noise');
    assert.ok(results.daily.contextK < results.quarter.contextK, 'daily lag must save tokens on lag step');
    assert.ok(results.daily.syncCostK < results.quarter.syncCostK, 'daily lag must reduce sync token cost');
  }

  // 3. Stage 8 questionnaire: irina vs irina-brief vs denis
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: 7 });
    const fork = api.snapshot();
    const out = {};
    for (const target of ['irina', 'irina-brief', 'denis']) {
      api.restore(fork);
      assert.ok(api.step({ id: 'questionnaire', target }), target);
      out[target] = {
        done: api.state().mission.questionnaireDone,
        remaining: api.state().mission.questionnaire.remaining,
        contextK: api.state().contextK,
        risk: api.state().mission.analyticsBriefRisk,
      };
    }
    assert.equal(out.irina.done, false);
    assert.equal(out.irina.remaining, 1);
    assert.equal(out.irina.risk, 0);
    assert.equal(out['irina-brief'].done, true);
    assert.equal(out['irina-brief'].remaining, 0);
    assert.ok(out['irina-brief'].contextK < out.irina.contextK);
    assert.equal(out['irina-brief'].risk, 15);
    assert.equal(out.denis.done, true);
    assert.ok(out.denis.contextK > out.irina.contextK, 'denis must add raw-log noise block');
    assert.equal(out.denis.risk, 25);
  }

  // 4. Stage 8 compareChurn: cohort vs gross vs new
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: 7 });
    for (const act of ['questionnaire', 'wizard', 'clear']) assert.ok(api.step(act));
    const fork = api.snapshot();
    const out = {};
    for (const target of ['cohort', 'gross', 'new']) {
      api.restore(fork);
      assert.ok(api.step({ id: 'grill', target }), target);
      const afterGrillK = api.state().contextK;
      assert.ok(api.step('handoff'));
      out[target] = {
        afterGrillK,
        formula: api.state().mission.churnFormula,
        implementRisk: getReviewRisk(api.state(), 'implement'),
      };
    }
    assert.equal(out.cohort.implementRisk, 0);
    assert.equal(out.gross.implementRisk, 100);
    assert.equal(out.new.implementRisk, 45);
    assert.ok(out.gross.afterGrillK < out.cohort.afterGrillK);
    assert.ok(out.new.afterGrillK < out.cohort.afterGrillK);
  }

  // 5. Stage 10 prototype: full-flow vs short-path
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: 9 });
    for (const act of [{ id: 'questionnaire', target: 'pilot' }, 'research', 'clear', 'wayfinder']) assert.ok(api.step(act));
    const fork = api.snapshot();

    api.restore(fork);
    assert.ok(api.step({ id: 'prototype', target: 'full-flow' }));
    const kFull = api.state().contextK;
    for (const act of [{ id: 'wayfinder_pick_audience', target: 'pilot' }, 'to-spec', 'to-tickets', 'wizard']) assert.ok(api.step(act));
    const riskFull = getReviewRisk(api.state(), 'implement-spec');

    api.restore(fork);
    assert.ok(api.step({ id: 'prototype', target: 'short-path' }));
    const kShort = api.state().contextK;
    for (const act of [{ id: 'wayfinder_pick_audience', target: 'pilot' }, 'to-spec', 'to-tickets', 'wizard']) assert.ok(api.step(act));
    const riskShort = getReviewRisk(api.state(), 'implement-spec');

    assert.ok(kShort < kFull, `short-path must save tokens (${kShort}k < ${kFull}k)`);
    assert.equal(riskFull, 0);
    assert.equal(riskShort, 30);
  }
});

test('Issue #13 (SG-PX-10): Stage 5 pitch and Stage 7 sync branches produce real downstream mechanical trade-offs on later stages', () => {
  // 1. Stage 5 pitch: pilot vs all affects Stage 6 & Stage 10
  {
    const runFromS5 = (proposal) => {
      const { api } = loadKernel();
      startCampaign(api, 1000, { stageIndex: 4 });
      assert.ok(api.step('wait-what'));
      assert.ok(api.step({ id: 'grill-me', target: proposal }));
      assert.ok(api.step('deliver-plan'));
      const s6ContextK = api.state().contextK;
      const s6Trail = (api.state().mission.trailEffects || []).map((e) => e.id);
      // Finish Stages 6..9 cleanly via optimal policy
      const pol = makePolicy('optimal');
      for (let i = 0; i < 80 && api.state().mission.num < 10; i += 1) {
        const legal = api.legalActions();
        assert.ok(api.step(pol({ observation: observe(api.state()), legal })));
      }
      const s10StartK = api.state().contextK;
      assert.ok(api.step({ id: 'questionnaire', target: 'pilot' }));
      assert.ok(api.step('research'));
      const expansion = api.state().mission.release.permissions.expansion;
      return { s6ContextK, s6Trail, s10StartK, expansion };
    };
    const pilotRes = runFromS5('pilot');
    const allRes = runFromS5('all');
    assert.equal(allRes.s6ContextK - pilotRes.s6ContextK, 10, 'pitch=all must add +10k board scrutiny on Stage 6');
    assert.ok(allRes.s6Trail.includes('pitch-all-scrutiny'));
    assert.equal(allRes.s10StartK - pilotRes.s10StartK, 8, 'pitch=all must add +8k load-plan noise on Stage 10');
    assert.equal(pilotRes.expansion, undefined);
    assert.equal(allRes.expansion, 'approved', 'pitch=all must auto-approve Stage 10 expand without extra questionnaire');
  }

  // 2. Stage 7 sync: poll vs stream affects Stage 8 & Stage 9
  {
    const runFromS7 = (syncTarget) => {
      const { api } = loadKernel();
      startCampaign(api, 1000, { stageIndex: 6 });
      assert.ok(api.step('wayfinder'));
      assert.ok(api.step({ id: 'wayfinder_pick_lag', target: 'quarter' }));
      assert.ok(api.step({ id: 'wayfinder_pick_scope', target: 'recent' }));
      assert.ok(api.step('clear'));
      assert.ok(api.step({ id: 'wayfinder_pick_sync', target: syncTarget }));
      assert.ok(api.step('wayfinder_pick_boundary'));
      assert.ok(api.step('wayfinder_pick_isolation'));
      assert.ok(api.step('to-spec'));
      assert.equal(api.state().mission.num, 8);
      for (const act of ['questionnaire', 'wizard', 'clear', 'grill', 'handoff']) assert.ok(api.step(act));
      const s8ImpK = tokenCost(api.state(), 'implement');
      assert.ok(api.step('implement'));
      if (api.state().mission.pendingReviewChoice) assert.ok(api.step('review_fix'));
      if (api.state().mission.retroWindow) assert.ok(api.step('retro_skip'));
      assert.equal(api.state().mission.num, 9);
      assert.ok(api.step('wait-what'));
      assert.ok(api.step('subagent'));
      const s9GrillK = tokenCost(api.state(), 'grill');
      assert.ok(api.step({ id: 'grill', target: 'raw' }));
      assert.ok(api.step('to-spec'));
      assert.ok(api.step('to-tickets'));
      assert.ok(api.step('subagent'));
      const s9DisputedRisk = getReviewRisk(api.state(), 'implement-spec');
      return { s8ImpK, s9GrillK, s9DisputedRisk };
    };
    const pollRes = runFromS7('poll');
    const streamRes = runFromS7('stream');
    assert.ok(pollRes.s8ImpK < streamRes.s8ImpK, `poll must be cheaper on Stage 8 build (${pollRes.s8ImpK}k < ${streamRes.s8ImpK}k)`);
    assert.ok(streamRes.s9GrillK < pollRes.s9GrillK, `stream must save tokens on Stage 9 grill (${streamRes.s9GrillK}k < ${pollRes.s9GrillK}k)`);
    assert.equal(pollRes.s9DisputedRisk - streamRes.s9DisputedRisk, 10, 'stream must reduce Stage 9 disputed review risk by 10%');
  }
});

test('Issue #13 (SG-PX-10): Stage 10 budget (15h) is tightened below 19h and strictly tighter than Stage 5 while cleanly winnable on optimal and cautious lines', () => {
  for (const mode of ['optimal', 'cautious']) {
    const run = runCampaignToEnd(1000, { campaignRunCount: 0, recentScenarios: [] }, mode);
    assert.equal(run.status, 'won', `${mode} must win cleanly`);
    const stageSummary = (n) => {
      const st = run.steps.filter((s) => s.stage === n);
      return { budget: st[0].budget, left: st.at(-1).afterH, slack: st.at(-1).afterH / st[0].budget, steps: st.length };
    };
    const s5 = stageSummary(5);
    const s10 = stageSummary(10);
    assert.equal(s10.budget, 15);
    assert.ok(s10.steps < 19, `${mode}: Stage 10 step count must be tightened below 19 (got ${s10.steps})`);
    assert.ok(s10.slack < s5.slack, `${mode}: Stage 10 slack (${(s10.slack * 100).toFixed(1)}%) must be tighter than Stage 5 (${(s5.slack * 100).toFixed(1)}%)`);
    assert.ok(s10.slack < 0.20, `${mode}: Stage 10 slack (${(s10.slack * 100).toFixed(1)}%) must be < 20% (tightened from 26%)`);
    assert.ok(s10.left >= 1, `${mode}: Stage 10 must finish with >= 1h margin (got ${s10.left}h)`);
  }

  // Verify trade-off previews are present across EN/ZH/RU and rendered in workshop-ui.js
  const workshopUi = readFileSync(new URL('../../public/play/workshop-ui.js', import.meta.url), 'utf8');
  assert.ok(workshopUi.includes('choice-tradeoff'), 'workshop-ui.js must render trade-off previews on choice buttons');
  for (const loc of ['en', 'zh', 'ru']) {
    const dict = JSON.parse(readFileSync(new URL(`../../public/play/i18n/${loc}.json`, import.meta.url), 'utf8'));
    for (const key of [
      'authAllowBTradeoff', 'authDenyBTradeoff',
      'pitchLimitedTradeoff', 'pitchEveryoneTradeoff',
      'billInstantTradeoff', 'billQuarterTradeoff', 'billDailyTradeoff',
      'billSyncTradeoff_poll', 'billSyncTradeoff_stream',
      'surveyTradeoff_irina', 'surveyTradeoff_brief', 'surveyTradeoff_denis',
      'churnTradeoff_gross', 'churnTradeoff_cohort', 'churnTradeoff_new',
      'relProtoTradeoff_full', 'relProtoTradeoff_short',
    ]) {
      assert.ok(typeof dict[key] === 'string' && dict[key].length > 0, `${loc}.json missing ${key}`);
    }
  }
});
