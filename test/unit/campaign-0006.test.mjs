import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAME_RULES,
  BOSS_REMATCH_PATTERNS,
  campaignForecast,
  computeShift,
  getViewModel,
  legalActionIds,
  observe,
  selectFocusedTable,
  setSettings,
  shouldOpenCampaignRetro,
} from '../../public/play/rules.js';
import { confirmations, pilot, mergeMastery } from '../../public/play/guide.js';
import { buildUnifiedActionForecast } from '../../public/play/forecast.js';
import { makeBossPolicy, makePolicy } from '../../agents/policy.mjs';
import { loadKernel, startCampaign, startBoss } from './_helpers.mjs';

test('0006 AC1 (SG-AUD-05): two consecutive Ship Week runs with real recentScenarios both reach release+demo and diverge (controlled vs debt), plus replaySameProject', () => {
  const opt = makePolicy('optimal');

  const runFullWeek = (seed, options, { localAccess = false } = {}) => {
    const { kernel, api } = loadKernel();
    startCampaign(api, seed, options);
    const s6Local = ['research', 'clear', 'implement'];
    let s6Idx = 0;
    let demoSteps = 0;
    let retroCount = 0;
    for (let step = 0; api.status() === 'playing' && step < 160; step += 1) {
      const m = kernel.S.mission;
      if (m.retroWindow) retroCount += 1;
      const legal = api.legalActions();
      let act;
      if (localAccess && m.num === 6 && s6Idx < s6Local.length && legal.some((a) => a.id === s6Local[s6Idx])) {
        act = s6Local[s6Idx++];
      } else {
        act = opt({ observation: observe(kernel.S), legal });
      }
      if (act === 'begin-demo') demoSteps += 1;
      assert.ok(api.step(act), `seed=${seed} stage=${m.num} failed step ${act}`);
    }
    return {
      status: api.status(),
      state: kernel.S,
      demoSteps,
      retroCount,
    };
  };

  // Run 1: curated week with AccessGuard
  const run1 = runFullWeek(1000, { campaignRunCount: 0, recentScenarios: [] }, { localAccess: false });
  assert.equal(run1.status, 'won');
  assert.equal(run1.state.project.access?.policy, 'AccessGuard');
  assert.ok(run1.state.mission.release, 'Run 1 must reach Friday release');
  assert.ok(run1.state.mission.release.demo, 'Run 1 must run Friday demo');
  assert.equal(run1.state.mission.release.decision?.outcome, 'controlled');
  assert.equal(run1.state.epilogue?.id, 'architect');
  assert.ok(run1.demoSteps >= 5 && run1.demoSteps <= 8, `Run 1 mandatory demo must fit in <=8 actions (got ${run1.demoSteps})`);
  assert.ok(run1.retroCount >= 2 && run1.retroCount <= 3, `Clean Ship Week must open 2-3 /retro windows (got ${run1.retroCount})`);

  // Run 2: consecutive replay with real recentScenarios from Run 1 and alternative access policy (local)
  const recentFromRun1 = run1.state.playedScenarios.slice();
  assert.equal(recentFromRun1.length, 10);
  const run2 = runFullWeek(1001, { campaignRunCount: 1, recentScenarios: recentFromRun1 }, { localAccess: true });
  assert.equal(run2.status, 'won');
  assert.equal(run2.state.project.access?.policy, 'local');
  assert.ok(run2.state.mission.release, 'Run 2 with real recentScenarios must still reach Friday release');
  assert.ok(run2.state.mission.release.demo, 'Run 2 with real recentScenarios must still run Friday demo');
  assert.equal(run2.state.mission.release.decision?.outcome, 'debt');
  assert.notEqual(run2.state.epilogue?.id, 'architect', 'Debt outcome must align coherently with non-architect epilogue');
  assert.ok(run2.demoSteps <= 8, `Run 2 mandatory demo must fit in <=8 actions (got ${run2.demoSteps})`);

  // Explicit replaySameProject cleanly loads all 10 curated project scenarios despite full recentScenarios
  const { api: sameApi } = loadKernel();
  startCampaign(sameApi, 1002, {
    campaignRunCount: 2,
    recentScenarios: recentFromRun1,
    replaySameProject: true,
  });
  const sameIds = [sameApi.state().mission.scenarioId, ...sameApi.state().future.map((m) => m.scenarioId)];
  assert.deepEqual(Array.from(sameIds), Array.from(recentFromRun1), 'replaySameProject must load the exact same 10 curated scenarios cleanly');
  assert.equal(sameApi.state().mission.tutorial, false, 'replaySameProject keeps campaignRunCount>0 (no Stage 1 tutorial)');
});

test('0006 AC2 (SG-AUD-09): compressed Stage 10 demo <= 8 actions with optional checks separated & no 1-button chains in workshop-ui.js', () => {
  const { api } = loadKernel();
  const pathData = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url), 'utf8'));
  const demoCount = pathData.trace.filter((id) => id === 'begin-demo').length;
  assert.ok(demoCount <= 8, `Mandatory Stage 10 demo must be <= 8 actions (got ${demoCount})`);

  api.reset(pathData.seed);
  const demoStart = pathData.trace.indexOf('begin-demo');
  for (const id of pathData.trace.slice(0, demoStart + 1)) {
    assert.ok(api.step(id), id);
  }
  const buyerTargets = api.legalActions().find((a) => a.id === 'begin-demo').targets;
  assert.equal(buyerTargets[0].target, 'pilot-pay');
  assert.equal(buyerTargets[0].optional, false);
  assert.ok(buyerTargets.some((x) => x.target === 'welcome' && x.optional === true), 'Optional buyer checks must be marked optional');

  // Verify workshop-ui.js removed the 5-step 1-button releaseChoice chain, #coupon-ask, #wizard-demo, and #pitch-proof
  const workshopUiSrc = readFileSync(new URL('../../public/play/workshop-ui.js', import.meta.url), 'utf8');
  assert.equal(workshopUiSrc.includes('coupon-ask'), false, 'couponInterview 1-button #coupon-ask chain must be eliminated');
  assert.equal(workshopUiSrc.includes('wizard-demo'), false, 'wizard 1-button #wizard-demo chain must be eliminated');
  assert.equal(workshopUiSrc.includes('pitch-proof'), false, 'pitchMeeting 1-button #pitch-proof chain must be eliminated');
  assert.equal(/function next\(i\)\s*\{[\s\S]*steps\.length/.test(workshopUiSrc), false, '5-step 1-button releaseChoice chain must be eliminated');
});

test('0006 AC3 (SG-AUD-09): Acts 2-3 expand focused hand to 4-5 cards, Stage 9 separates reviewRisk vs deadlineRisk, vibecode=0% wins', () => {
  // 1. Focused hand size: Act 1 = 3, Act 2 = 4, Act 3 = 4-5
  for (const [stageIdx, minCap, maxCap] of [
    [0, 3, 3],
    [3, 4, 4],
    [5, 4, 4],
    [6, 4, 5],
    [8, 4, 5],
    [9, 4, 5],
  ]) {
    const { api } = loadKernel();
    startCampaign(api, 1000, { stageIndex: stageIdx });
    const ft = selectFocusedTable(api.state());
    assert.ok(
      ft.focusIds.length >= minCap && ft.focusIds.length <= maxCap,
      `Stage ${stageIdx + 1}: expected ${minCap}..${maxCap} focused cards, got ${ft.focusIds.length} (${ft.focusIds.join(', ')})`,
    );
  }

  // 2. Stage 9 forecast clearly separates reviewRisk vs deadlineRisk on raw vs raw + subagent
  const { api } = loadKernel();
  startCampaign(api, 1001, { stageIndex: 8 });
  for (const act of ['wait-what', 'subagent', { id: 'grill', target: 'raw' }, 'to-spec', 'to-tickets']) {
    assert.ok(api.step(act), String(act.id || act));
  }
  const rawNoPre = campaignForecast(api.state(), 'implement-spec');
  const subPre = campaignForecast(api.state(), 'subagent');
  assert.equal(rawNoPre.reviewRisk, 100);
  assert.equal(rawNoPre.deadlineRisk, 0, 'raw without preflight fits inside remaining 6h -> 0% deadline risk');
  assert.equal(subPre.followUp.reviewRisk, 45);
  assert.equal(subPre.followUp.deadlineRisk, 45, 'raw with 1h subagent preflight overflows 6h on rework -> 45% deadline risk');

  // Verify unified forecast surfaces deadline risk text in EN/ZH/RU
  for (const loc of ['en', 'zh', 'ru']) {
    const uSub = buildUnifiedActionForecast(GAME_RULES, api.state(), 'subagent', { locale: loc });
    assert.match(uSub.tooltip.text, /45%/, `${loc} subagent forecast must disclose 45% deadline risk`);
  }

  // 3. Vibecoding and unbounded play stay strictly at 0% wins
  for (const kind of ['vibecode', 'no_boundaries']) {
    let wins = 0;
    for (let seed = 1001; seed <= 1015; seed += 1) {
      const { api: a } = loadKernel();
      a.reset(seed);
      const pol = makePolicy(kind);
      let guard = 0;
      while (a.status() === 'playing' && guard++ < 160) {
        const move = pol({ observation: observe(a.state()), legal: legalActionIds(a.state()) });
        if (!a.step(move)) break;
      }
      if (a.status() === 'won') wins += 1;
    }
    assert.equal(wins, 0, `${kind} must stay at 0% wins`);
  }
});

test('0006 AC4 (SG-AUD-17): context-accurate Night Shift labels on all 10 stages, clean /retro windows, Codex end-modal button & >=8-12 mastered skills', () => {
  // 1. Stage 5 (deliver-plan) & Stage 7 (to-spec) & Stage 10 candidate (begin-demo) never say "run the build"
  const { api } = loadKernel();
  const pathData = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url), 'utf8'));
  api.reset(pathData.seed);
  const checkedStages = new Set();
  for (const id of pathData.trace) {
    const st = api.state();
    const num = st.mission.num;
    for (const loc of ['en', 'zh', 'ru']) {
      const shift = computeShift(st, loc);
      const vmShift = getViewModel(st, loc).shift;
      assert.equal(shift.subtitle, vmShift.subtitle, `computeShift and getViewModel must match (${loc} S${num})`);
      if (shift.id === 'night') {
        checkedStages.add(num);
        if (num === 5) {
          assert.doesNotMatch(shift.subtitle, /build|сборку|自动构建/i, `Stage 5 Night Shift (${loc}) must not say build: ${shift.subtitle}`);
        }
        if (num === 7) {
          assert.doesNotMatch(shift.subtitle, /build|сборку|自动构建/i, `Stage 7 Night Shift (${loc}) must not say build: ${shift.subtitle}`);
          assert.match(shift.subtitle, /SPEC\.md/, `Stage 7 Night Shift (${loc}) must reference SPEC.md: ${shift.subtitle}`);
        }
        if (num === 10 && st.mission.release?.candidate) {
          assert.doesNotMatch(shift.subtitle, /build|сборку|自动构建/i, `Stage 10 post-build Night Shift (${loc}) must reference demo: ${shift.subtitle}`);
        }
      }
    }
    assert.ok(api.step(id), id);
  }
  assert.ok(checkedStages.has(5) && checkedStages.has(7) && checkedStages.has(10), 'Stages 5, 7, 10 Night Shift labels must be verified');

  // 2. Clean Ship Week triggers /retro on Stages 3, 6, and Stage 8 (when full week has <2 retro windows)
  {
    const { api: a6 } = loadKernel();
    startCampaign(a6, 1000, { stageIndex: 5 });
    assert.equal(shouldOpenCampaignRetro(a6.state()), true, 'Stage 6 clean finish must open /retro anchor');
    const { api: a8 } = loadKernel();
    startCampaign(a8, 1000, { stageIndex: 7 });
    const s8 = a8.state();
    s8.campaignStart = 1;
    assert.equal(shouldOpenCampaignRetro(s8), true, 'Stage 8 clean finish in full week with <2 retros must open /retro anchor');
  }

  // 3. Skill Codex button enabled in Ship Week end modal
  const endModalSrc = readFileSync(new URL('../../public/play/end-modal-ui.js', import.meta.url), 'utf8');
  assert.equal(/showCodexBtn:\s*false/.test(endModalSrc), false, 'Ship Week end modal must show Skill Codex button');

  // 4. Codex skill mastery expanded from 3/25 to 12/25 core skills and credits all 12 on a full playthrough
  assert.ok(pilot.length >= 10 && pilot.length <= 12, `Expected 10-12 tracked Codex skills, got ${pilot.length}`);
  const { kernel: kM, api: aM } = loadKernel();
  aM.reset(pathData.seed);
  const credited = new Set();
  for (const id of pathData.trace) {
    assert.ok(aM.step(id), id);
    if (kM.S.runLogAddedLastStep) {
      for (const c of confirmations(kM.S.runLog)) credited.add(c.id);
    }
  }
  for (const skillId of pilot) {
    assert.ok(credited.has(skillId), `Core skill "${skillId}" must be credited by confirmations() during Ship Week`);
  }
  const merged = mergeMastery(1, { generation: 1, skills: Object.fromEntries(pilot.map((id) => [id, { applied: [1, 2], solo: [1, 2] }])) });
  assert.equal(Object.keys(merged.skills).length, pilot.length);
});

test('0006 AC5 (SG-AUD-17): Dark Matt #toggle-hide-badges combat lock & rematch pattern variability defeat greedy/fixed sequences deterministically', () => {
  // 1. Toggling hideBadgesFromAct1 mid-boss-fight must NOT desync active combat parameters (phase2Threshold/cdMax vs damage)
  const { kernel, api } = loadKernel();
  startBoss(api, 55, { hideBadgesFromAct1: true });
  assert.equal(kernel.S.boss.phase2Threshold, 180);
  assert.equal(kernel.S.boss.cdMax, 3);
  assert.equal(kernel.S.boss.combatHardMode, true);
  setSettings(kernel.S, { hideBadgesFromAct1: false });
  assert.equal(kernel.S.hardcoreQualified, false, 'Turning off hideBadges mid-fight forfeits hardcoreQualified');
  assert.equal(kernel.S.boss.phase2Threshold, 180, 'Active fight phase2Threshold stays locked');
  assert.equal(kernel.S.boss.cdMax, 3, 'Active fight cdMax stays locked');
  assert.equal(kernel.S.boss.combatHardMode, true, 'Active fight combatHardMode stays locked');
  const hpBefore = kernel.S.boss.playerHp;
  // Guard on a non-feint attack should still take hardcore guard chip (10), matching locked combat parameters
  assert.ok(api.step('boss_guard'));
  assert.equal(hpBefore - kernel.S.boss.playerHp, 10, 'Mid-fight toggle must keep combat damage aligned with locked phase2Threshold/cdMax');

  // Verify board-ui.js checkbox reflects profile meta.hideBadgesFromAct1 outside boss mode
  const boardSrc = readFileSync(new URL('../../public/play/board-ui.js', import.meta.url), 'utf8');
  assert.match(boardSrc, /ui\.toggleHideBadges\.checked\s*=\s*isBoss\s*\?/, 'board-ui.js must bind #toggle-hide-badges to meta.hideBadgesFromAct1 outside Boss mode');

  // 2. Rematch patterns are deterministic via GAKernel _rng and break fixed/greedy sequences
  assert.deepEqual(BOSS_REMATCH_PATTERNS, ['standard', 'cd_blitz', 'feint_surge']);

  // Determinism check: same seed + rematchCount produces byte-identical initial state
  const kA = loadKernel();
  const kB = loadKernel();
  startBoss(kA.api, 777, { rematchCount: 1, prevPattern: 'standard' });
  startBoss(kB.api, 777, { rematchCount: 1, prevPattern: 'standard' });
  assert.equal(JSON.stringify(kA.api.snapshot()), JSON.stringify(kB.api.snapshot()), 'Rematch pattern selection must be 100% deterministic via GAKernel');
  assert.notEqual(kA.kernel.S.boss.pattern, 'standard', 'Rematch must pick a non-standard pattern when prevPattern=standard');

  // Fixed optimal button sequence from Fight 1 does NOT guarantee victory/S on rematch
  const fight1Moves = [];
  const k1 = loadKernel();
  startBoss(k1.api, 55, { hideBadgesFromAct1: false, rematchCount: 0 });
  const smart1 = makeBossPolicy('optimal_smart', 55);
  while (k1.api.status() === 'playing' && fight1Moves.length < 30) {
    const move = smart1({ observation: observe(k1.kernel.S), legal: legalActionIds(k1.kernel.S) });
    fight1Moves.push(move);
    assert.ok(k1.api.step(move));
  }
  assert.equal(GAME_RULES.computeRank(k1.kernel.S, 'en').rank, 'S');

  let fixedRematchSRanks = 0;
  for (const pat of ['cd_blitz', 'feint_surge']) {
    const kR = loadKernel();
    startBoss(kR.api, 55, { hideBadgesFromAct1: false, pattern: pat });
    for (const move of fight1Moves) {
      if (kR.api.status() !== 'playing') break;
      if (!kR.api.step(move)) break;
    }
    if (kR.api.status() === 'won' && GAME_RULES.computeRank(kR.kernel.S, 'en').rank === 'S') {
      fixedRematchSRanks += 1;
    }
  }
  assert.equal(fixedRematchSRanks, 0, 'Fixed Fight 1 button sequence must not guarantee S on rematch patterns');

  // Greedy policy fails to guarantee S across rematch patterns in Normal, while optimal_smart wins S cleanly
  for (const pat of ['cd_blitz', 'feint_surge']) {
    let smartS = 0;
    let greedyS = 0;
    const N = 30;
    for (let i = 1; i <= N; i += 1) {
      const sd = i * 73 + 7;
      for (const [kind, bump] of [['optimal_smart', () => { smartS += 1; }], ['optimal_greedy', () => { greedyS += 1; }]]) {
        const { kernel: kb, api: ab } = loadKernel();
        startBoss(ab, sd, { hideBadgesFromAct1: false, pattern: pat });
        const pol = makeBossPolicy(kind, sd);
        let guard = 0;
        while (ab.status() === 'playing' && guard++ < 50) {
          assert.ok(ab.step(pol({ observation: observe(kb.S), legal: legalActionIds(kb.S) })));
        }
        assert.equal(ab.status(), 'won');
        if (GAME_RULES.computeRank(kb.S, 'en').rank === 'S') bump();
      }
    }
    assert.ok(smartS >= Math.floor(N * 0.9), `${pat}: optimal_smart must keep >=90% S (got ${smartS}/${N})`);
    assert.ok(greedyS < N, `${pat}: optimal_greedy must NOT guarantee 100% S on rematch (got ${greedyS}/${N})`);
  }
});
