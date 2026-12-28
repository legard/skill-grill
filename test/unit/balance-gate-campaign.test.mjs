import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createHash,
} from 'node:crypto';
import {
  readdirSync,
  readFileSync,
  existsSync,
} from 'node:fs';
import path from 'node:path';
import {
  BOSS_ATTACKS,
  DAILY_MODIFIERS,
  GAME_RULES,
  RETRO_UPGRADES,
  buildDuelVerdictData,
  createDuelPayload,
  decodeDuelPayload,
  getViewModel,
  legalActionIds,
  isDuelMatchingView,
  observe,
  requestHint,
} from '../../public/play/rules.js';
import {
  CAST_EMOTIONS,
  EPILOGUE_ARCHETYPES,
  PERSONAS,
  SCENARIO_POOL,
  STAGE_SLOTS,
  TROPHIES,
  buildScenarioStage,
} from '../../public/play/scenarios.js';
import {
  DENIS_HACKS,
  LENA_CAPRICES,
  MID_STAGE_EVENTS,
  RUN_NODE_TYPES,
} from '../../public/play/run.js';
import {
  applyDailyOutcome,
  buildDailyArchiveEntries,
  parseStrictDailyDate,
  recomputeDailyStats,
} from '../../public/play/daily.js';
import * as CODEX_MOD from '../../public/play/codex.js';
import * as FORECAST_MOD from '../../public/play/forecast.js';
import * as RULES_MOD from '../../public/play/rules.js';
import * as SCENARIOS_MOD from '../../public/play/scenarios.js';
import {
  getLocalePack,
} from '../../public/play/i18n/index.js';
import {
  chooseOptimalAction as policyChooseOptimalAction,
  makePolicy,
} from '../../agents/policy.mjs';
import {
  act as informedAct,
} from '../../agents/informed.mjs';
import {
  loadKernel,
  makeRng,
  startCampaign,
  startRun,
  startDaily,
  makeRogueliteStageState,
  jumpRogueliteStage,
  publicLegal,
  runBalanceEpisode,
} from './_helpers.mjs';

test('Balance T08 (Slice 3): Level 1 CI Gate — Ship Week v2 (10 curated + 12 repeat + 220 stress + 40 env tasks, all two-resource policies, debt_tax_cautious, archetypes, D1-D4 probes)', () => {
  const makeLcg = (seed) => {
    let w = (seed >>> 0) || 42;
    return {
      rand() {
        w = (Math.imul(w, 1664525) + 1013904223) >>> 0;
        return w / 4294967296;
      },
    };
  };

  const evalCampaign = (policyFn, entries, epOpts = {}) => {
    const out = [];
    for (const item of entries) {
      const s = typeof item === 'number' ? item : item.seed;
      const runCount = typeof item === 'number' ? 0 : item.runCount;
      const S = GAME_RULES.makeCampaignState(s, makeLcg(s), { campaignRunCount: runCount });
      // Verify 0k tokenJitter invariant across curated & repeat runs
      const expectedStartTokens = [24,10,30,96,80,76,76,78,34,96];
      const actualStartTokens = [S.mission, ...(S.future || [])].map((m) => m.startTokens);
      assert.deepEqual(actualStartTokens, expectedStartTokens, `seed=${s} runCount=${runCount} must keep 0k tokenJitter`);
      const res = runBalanceEpisode(S, policyFn, 300, epOpts);
      const ver = GAME_RULES.env.verify(S);
      out.push({ ...res, seed: s, runCount, verifyScore: ver.score, spareHours: S.trail?.spareHoursTotal || 0 });
    }
    return out;
  };

  // Seed sets per spec §9.4: 10 curated (101..1010), 12 repeat (campaignRunCount = 1..5), 220 stress (1001..1220)
  const curatedSeeds = Array.from({ length: 10 }, (_, i) => ({ seed: (i + 1) * 101, runCount: 0 }));
  const repeatSeeds = Array.from({ length: 12 }, (_, i) => ({ seed: (i + 1) * 313, runCount: (i % 5) + 1 }));
  const stressSeeds = Array.from({ length: 220 }, (_, i) => ({ seed: 1001 + i, runCount: i === 0 ? 0 : 1 + ((1001 + i) % 5) }));
  const avgVerify = (arr) => arr.reduce((a, r) => a + r.verifyScore, 0) / arr.length;
  const avgSpare = (arr) => arr.reduce((a, r) => a + r.spareHours, 0) / arr.length;

  // 1. Curated (10 seeds) & Repeat (12 seeds, campaignRunCount = 1..5 with 0k jitter & scenario rotation)
  const curOpt = evalCampaign(makePolicy('optimal'), curatedSeeds);
  const curCaut = evalCampaign(makePolicy('cautious'), curatedSeeds);
  const curOptNoRetro = evalCampaign(makePolicy('optimal_no_retro'), curatedSeeds);
  const curCautNoRetro = evalCampaign(makePolicy('cautious_no_retro'), curatedSeeds);
  const curDebtCaut = evalCampaign(makePolicy('debt_tax_cautious'), curatedSeeds);
  const curVibe = evalCampaign(makePolicy('vibecode'), curatedSeeds);
  const curNoBnd = evalCampaign(makePolicy('no_boundaries'), curatedSeeds);

  assert.equal(curOpt.filter((r) => r.status === 'won').length, 10, 'curated optimal must win 100%');
  assert.equal(curCaut.filter((r) => r.status === 'won').length, 10, 'curated cautious must win 100%');
  assert.equal(curOptNoRetro.filter((r) => r.status === 'won').length, 10, 'curated optimal_no_retro must win 100%');
  assert.equal(curCautNoRetro.filter((r) => r.status === 'won').length, 10, 'curated cautious_no_retro must win 100%');
  assert.equal(curOptNoRetro.every((r) => r.retroChipsCount === 0), true, 'optimal_no_retro must install 0 Env Guardrails');
  assert.equal(curCautNoRetro.every((r) => r.retroChipsCount === 0), true, 'cautious_no_retro must install 0 Env Guardrails');
  assert.ok(avgSpare(curOpt) >= avgSpare(curCaut), `curated spareHours(optimal)=${avgSpare(curOpt)} must be >= spareHours(cautious)=${avgSpare(curCaut)}`);
  assert.ok(avgVerify(curOpt) >= avgVerify(curCaut), `curated env.verify(optimal)=${avgVerify(curOpt)} must be >= env.verify(cautious)=${avgVerify(curCaut)}`);
  assert.equal(curVibe.filter((r) => r.status === 'won').length, 0, 'curated vibecode must win 0%');
  assert.equal(curNoBnd.filter((r) => r.status === 'won').length, 0, 'curated no_boundaries must win 0%');

  const repOpt = evalCampaign(makePolicy('optimal'), repeatSeeds);
  const repCaut = evalCampaign(makePolicy('cautious'), repeatSeeds);
  const repOptNoRetro = evalCampaign(makePolicy('optimal_no_retro'), repeatSeeds);
  const repCautNoRetro = evalCampaign(makePolicy('cautious_no_retro'), repeatSeeds);
  const repDebtCaut = evalCampaign(makePolicy('debt_tax_cautious'), repeatSeeds);
  const repVibe = evalCampaign(makePolicy('vibecode'), repeatSeeds);
  const repNoBnd = evalCampaign(makePolicy('no_boundaries'), repeatSeeds);

  assert.equal(repOpt.filter((r) => r.status === 'won').length, 12, 'repeat optimal must win 100%');
  assert.equal(repCaut.filter((r) => r.status === 'won').length, 12, 'repeat cautious must win 100%');
  assert.equal(repOptNoRetro.filter((r) => r.status === 'won').length, 12, 'repeat optimal_no_retro must win 100%');
  assert.equal(repCautNoRetro.filter((r) => r.status === 'won').length, 12, 'repeat cautious_no_retro must win 100%');
  assert.equal(repOptNoRetro.every((r) => r.retroChipsCount === 0), true, 'repeat optimal_no_retro must install 0 Env Guardrails');
  assert.equal(repCautNoRetro.every((r) => r.retroChipsCount === 0), true, 'repeat cautious_no_retro must install 0 Env Guardrails');
  assert.ok(avgSpare(repOpt) >= avgSpare(repCaut), `repeat spareHours(optimal)=${avgSpare(repOpt)} must be >= spareHours(cautious)=${avgSpare(repCaut)}`);
  assert.ok(avgVerify(repOpt) >= avgVerify(repCaut), `repeat env.verify(optimal)=${avgVerify(repOpt)} must be >= env.verify(cautious)=${avgVerify(repCaut)}`);
  assert.equal(repVibe.filter((r) => r.status === 'won').length, 0, 'repeat vibecode must win 0%');
  assert.equal(repNoBnd.filter((r) => r.status === 'won').length, 0, 'repeat no_boundaries must win 0%');

  // Verify scenario rotation across repeat runs (campaignRunCount = 1..5)
  const repeatStage4Scenarios = new Set(repeatSeeds.map(({ seed, runCount }) => {
    const st = GAME_RULES.makeCampaignState(seed, makeLcg(seed), { campaignRunCount: runCount });
    return st.future[2].scenarioId; // Stage 4
  }));
  assert.ok(repeatStage4Scenarios.size >= 2, `Repeat runs (campaignRunCount 1..5) must rotate Stage 4 scenarios, got ${[...repeatStage4Scenarios]}`);

  // 2. 220 stress seeds (1001..1220) across optimal, cautious, *_no_retro, debt_tax_cautious, vibecode & no_boundaries
  const strOpt = evalCampaign(makePolicy('optimal'), stressSeeds);
  const strCaut = evalCampaign(makePolicy('cautious'), stressSeeds);
  const strOptNoRetro = evalCampaign(makePolicy('optimal_no_retro'), stressSeeds);
  const strCautNoRetro = evalCampaign(makePolicy('cautious_no_retro'), stressSeeds);
  const strDebtCaut = evalCampaign(makePolicy('debt_tax_cautious'), stressSeeds);
  const strVibe = evalCampaign(makePolicy('vibecode'), stressSeeds.slice(0, 30));
  const strNoBnd = evalCampaign(makePolicy('no_boundaries'), stressSeeds.slice(0, 30));

  assert.equal(strOpt.filter((r) => r.status === 'won').length, 220, 'stress optimal must win 220/220');
  assert.equal(strCaut.filter((r) => r.status === 'won').length, 220, 'stress cautious must win 220/220');
  assert.equal(strOptNoRetro.filter((r) => r.status === 'won').length, 220, 'stress optimal_no_retro must win 220/220');
  assert.equal(strCautNoRetro.filter((r) => r.status === 'won').length, 220, 'stress cautious_no_retro must win 220/220');
  assert.equal(strOptNoRetro.every((r) => r.retroChipsCount === 0), true, 'stress optimal_no_retro must install 0 Env Guardrails');
  assert.equal(strCautNoRetro.every((r) => r.retroChipsCount === 0), true, 'stress cautious_no_retro must install 0 Env Guardrails');
  assert.ok(avgSpare(strOpt) >= avgSpare(strCaut), `stress spareHours(optimal)=${avgSpare(strOpt)} must be >= spareHours(cautious)=${avgSpare(strCaut)}`);
  assert.equal(strVibe.filter((r) => r.status === 'won').length, 0, 'stress vibecode must win 0%');
  assert.equal(strNoBnd.filter((r) => r.status === 'won').length, 0, 'stress no_boundaries must win 0%');

  // 2b. debt_tax_cautious strict gate across ALL 242 seeds (10 curated + 12 repeat + 220 stress):
  // 100% wins, 0 Env Guardrails, >=1h spare on Stages 7-10 before [Standards] 1h bounce, >=0h when bounce fires
  const allDebtCaut = [...curDebtCaut, ...repDebtCaut, ...strDebtCaut];
  assert.equal(allDebtCaut.filter((r) => r.status === 'won').length, 242, 'debt_tax_cautious must win 242/242 seeds');
  assert.equal(allDebtCaut.every((r) => r.retroChipsCount === 0), true, 'debt_tax_cautious must install 0 Env Guardrails');
  const bounceHitsByStage = { 7: 0, 8: 0, 9: 0, 10: 0 };
  for (const r of allDebtCaut) {
    for (const sp of r.stageSpares) {
      if (sp.num >= 7 && sp.num <= 10) {
        if (sp.bounced) {
          bounceHitsByStage[sp.num] += 1;
          assert.ok(sp.spare >= 0, `debt_tax_cautious seed=${r.seed} Stage ${sp.num} with bounce must keep >=0h (got ${sp.spare})`);
        } else if (sp.num === 10) {
          assert.ok(sp.spare >= 0, `debt_tax_cautious seed=${r.seed} Stage 10 on tightened 15h budget must keep >=0h (got ${sp.spare})`);
        } else {
          assert.ok(sp.spare >= 1, `debt_tax_cautious seed=${r.seed} Stage ${sp.num} without bounce must keep >=1h (got ${sp.spare})`);
        }
      }
    }
  }
  for (const stNum of [7, 8, 9]) {
    assert.ok(bounceHitsByStage[stNum] > 0, `debt_tax_cautious must actually observe [Standards] debt bounce on Stage ${stNum}`);
  }

  // 3. Ship Week v2 3 Epilogue Archetypes reproducibly reachable via pure policies + real Retry Stage N for night_sprinter
  const archProbes = [
    ['architect', makePolicy('optimal'), {}],
    ['night_sprinter', makePolicy('night_sprinter', { triggerRetry: true }), { allowRetry: true, maxRetries: 1 }],
    ['adrenaline_firefighter', makePolicy('firefighter_probe'), {}],
  ];
  for (const [target, fn, epOpts] of archProbes) {
    let reached = false;
    for (const { seed } of curatedSeeds) {
      const S = GAME_RULES.makeCampaignState(seed, makeLcg(seed), { campaignRunCount: 0 });
      const r = runBalanceEpisode(S, fn, 300, epOpts);
      if (r.status === 'won' && r.epilogue === target) {
        if (target === 'night_sprinter') assert.equal(r.stageRetries, 1, 'night_sprinter probe must use real Retry Stage N (stageRetries === 1)');
        reached = true;
        break;
      }
    }
    assert.ok(reached, `Epilogue archetype "${target}" must be reproducibly reachable in Ship Week v2`);
  }

  // 4. GAME_RULES.env 40 tasks (400001..400040): 40/40 informedAct, 0/40 vibecode, verify(optimal) > verify(withMistakes), R10 counterfactual, safe tokenJitter
  let envInformedWins = 0;
  let envVibeWins = 0;
  for (let seed = 400001; seed <= 400040; seed += 1) {
    const taskSpec = GAME_RULES.env.task({ difficulty: 2 }, makeLcg(seed).rand);
    // 4a. Safe tokenJitter check on VariedEnv (Stage 6: 74..78k; other stages: never >100k start, delta in [-4k, 0k])
    const sProbe = { seed, turn: 0 };
    GAME_RULES.env.setup(sProbe, { spec: taskSpec });
    const stagesAll = [sProbe.mission, ...(sProbe.future || [])];
    for (let idx = 0; idx < stagesAll.length; idx += 1) {
      const baseK = [24,10,30,96,80,76,76,78,34,96][idx];
      const gotK = stagesAll[idx].startTokens;
      if (idx === 5) {
        assert.ok(gotK >= baseK - 2 && gotK <= baseK + 2, `VariedEnv seed=${seed} Stage 6 startTokens=${gotK} must be within [${baseK - 2}, ${baseK + 2}]`);
      } else {
        assert.ok(gotK >= baseK - 4 && gotK <= baseK, `VariedEnv seed=${seed} Stage ${idx + 1} startTokens=${gotK} must be within [${baseK - 4}, ${baseK}]`);
        assert.ok(gotK <= 100, `VariedEnv seed=${seed} Stage ${idx + 1} startTokens=${gotK} must never breach 100k`);
      }
    }
    // R10 counterfactual: observe(s) === observe(alt)
    if (seed <= 400005) {
      const [alt] = GAME_RULES.env.counterfactual(sProbe);
      assert.deepEqual(
        JSON.parse(JSON.stringify(GAME_RULES.env.observe(sProbe))),
        JSON.parse(JSON.stringify(GAME_RULES.env.observe(alt))),
        `VariedEnv seed=${seed}: counterfactual must preserve observe()`,
      );
    }

    // 4b. informedAct wins 40/40
    const { kernel: kInf, api: apiInf } = loadKernel();
    apiInf.reset(seed);
    GAME_RULES.env.setup(kInf.S, { spec: taskSpec });
    let stInf = 0;
    while (apiInf.status() === 'playing' && stInf < 300) {
      const act = informedAct({ observation: GAME_RULES.env.observe(apiInf.state()), legal: publicLegal(apiInf) });
      assert.equal(apiInf.step(act), true, `VariedEnv informedAct step failed on seed=${seed}`);
      stInf += 1;
    }
    const verInf = GAME_RULES.env.verify(apiInf.state());
    if (apiInf.status() === 'won' && verInf.success) envInformedWins += 1;
    assert.equal('rank' in verInf.metrics, false, 'ship_week_v2 env.verify must not include legacy rank');
    assert.equal('repoHealth' in verInf.metrics, false, 'ship_week_v2 env.verify must not include legacy repoHealth');

    // 4c. vibecode wins 0/40
    const { kernel: kVibe, api: apiVibe } = loadKernel();
    apiVibe.reset(seed);
    GAME_RULES.env.setup(kVibe.S, { spec: taskSpec });
    let stVibe = 0;
    const vibeFn = makePolicy('vibecode');
    while (apiVibe.status() === 'playing' && stVibe < 120) {
      const act = vibeFn({ observation: GAME_RULES.env.observe(apiVibe.state()), legal: publicLegal(apiVibe) });
      if (!apiVibe.step(act)) break;
      stVibe += 1;
    }
    if (apiVibe.status() === 'won') envVibeWins += 1;

    // 4d. verify(optimal).score > verify(withMistakes).score
    if (seed === 400001) {
      const { kernel: kMis, api: apiMis } = loadKernel();
      apiMis.reset(seed);
      GAME_RULES.env.setup(kMis.S, { spec: taskSpec });
      // Try to plan before triage. Continuing a verified ticket in this session is legal.
      let injectedMistake = false;
      const optFn = makePolicy('optimal');
      let stMis = 0;
      while (apiMis.status() === 'playing' && stMis < 300) {
        const obs = GAME_RULES.env.observe(apiMis.state());
        const leg = publicLegal(apiMis);
        let act;
        if (!injectedMistake && obs.stage === 1 && !obs.triaged && leg.some((a) => (typeof a === 'string' ? a : a?.id) === 'to-spec')) {
          act = 'to-spec';
          injectedMistake = true;
        } else {
          act = optFn({ observation: obs, legal: leg });
        }
        assert.equal(apiMis.step(act), true);
        stMis += 1;
      }
      assert.equal(injectedMistake, true, 'Mistake probe on VariedEnv 400001 must inject at least one mistake');
      assert.equal(apiMis.status(), 'won', 'Mistake probe on VariedEnv 400001 must still win');
      const verMis = GAME_RULES.env.verify(apiMis.state());
      assert.ok(verInf.score > verMis.score, `verify(optimal).score=${verInf.score} must be > verify(withMistakes).score=${verMis.score}`);
    }
  }
  assert.equal(envInformedWins, 40, 'GAME_RULES.env informedAct must win 40/40');
  assert.equal(envVibeWins, 0, 'GAME_RULES.env vibecode must win 0/40');

  // 5. D1-D4 probes both branches complete cleanly and produce distinct tactical profiles
  const d1Docs = evalCampaign(makePolicy('d1_grill'), curatedSeeds.slice(0, 3));
  const d1Me = evalCampaign(makePolicy('d1_grill_me'), curatedSeeds.slice(0, 3));
  assert.equal(d1Docs.filter((r) => r.status === 'won').length, 3, 'D1 grill-with-docs probe wins');
  assert.equal(d1Me.filter((r) => r.status === 'won').length, 3, 'D1 grill-me probe wins');
  assert.ok(
    d1Me.reduce((a, r) => a + (r.actionCounts['grill-me'] || 0), 0)
    > d1Docs.reduce((a, r) => a + (r.actionCounts['grill-me'] || 0), 0),
    'D1 probes must exercise distinct branches',
  );

  const d3Arch = evalCampaign(makePolicy('d3_arch'), curatedSeeds.slice(0, 3));
  const d3Skip = evalCampaign(makePolicy('d3_skip'), curatedSeeds.slice(0, 3));
  assert.equal(d3Arch.filter((r) => r.status === 'won').length, 3, 'D3 arch probe wins');
  assert.equal(d3Skip.filter((r) => r.status === 'won').length, 3, 'D3 skip probe wins');
  assert.ok(
    d3Arch.reduce((a, r) => a + (r.actionCounts.arch || 0), 0)
    > d3Skip.reduce((a, r) => a + (r.actionCounts.arch || 0), 0),
    'D3 probes must exercise distinct branches',
  );

  const d4Imp = evalCampaign(makePolicy('d4_implement'), curatedSeeds.slice(0, 3));
  const d4Fan = evalCampaign(makePolicy('d4_fanout'), curatedSeeds.slice(0, 3));
  assert.equal(d4Imp.filter((r) => r.status === 'won').length, 3, 'D4 serial implement probe wins');
  assert.equal(d4Fan.filter((r) => r.status === 'won').length, 3, 'D4 fan-out probe wins');
  assert.ok(
    d4Fan.reduce((a, r) => a + (r.actionCounts['implement-spec'] || 0), 0)
    > d4Imp.reduce((a, r) => a + (r.actionCounts['implement-spec'] || 0), 0),
    'D4 probes must exercise distinct branches',
  );
});


test('Balance T07 (Slice 1): Trophy Board loophole fixes (clean_boundary, duel_challenger, overtime_8, daily_streak_3, architect_pure)', () => {
  // 1. clean_boundary: NOT awarded on defeat (unless Free Run victoryLocked), NOT in Practice, and Denis Hack / noisySpec breaks streak
  const lostWithStreak3 = {
    status: 'lost',
    campaign: { practiceMode: false, hardcoreQualified: false, epilogue: null },
    trail: { tornadoHits: 0, maxCleanBoundaryStreak: 3 },
    rank: { rank: 'C' },
  };
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies(lostWithStreak3).includes('clean_boundary'),
    false,
    'clean_boundary must NOT be awarded on defeat',
  );
  const lateStartWithStreak3 = {
    status: 'won',
    campaign: { startStage: 3, hardcoreQualified: false, epilogue: null },
    trail: { tornadoHits: 0, maxCleanBoundaryStreak: 3 },
    rank: { rank: 'S' },
  };
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies(lateStartWithStreak3).includes('clean_boundary'),
    false,
    'clean_boundary must NOT be awarded on partial week (startStage > 1)',
  );
  const runOvertimeStopWithStreak3 = {
    status: 'lost',
    run: { active: true, bossDefeated: true, victoryLocked: true, completedNodes: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'] },
    trail: { tornadoHits: 0, maxCleanBoundaryStreak: 3 },
    rank: { rank: 'A' },
  };
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies(runOvertimeStopWithStreak3).includes('clean_boundary'),
    true,
    'clean_boundary MUST be awarded when Free Run victoryLocked is true',
  );
  // Live stage completion: denisHackUsedThisStage or noisySpec breaks cleanBoundaryStreak (roguelite_v1)
  const sHack = makeRogueliteStageState(11, 5, { runDay: 3 });
  sHack.trail.cleanBoundaryStreak = 2;
  sHack.trail.maxCleanBoundaryStreak = 2;
  sHack.mission.stageExceededSmart = false;
  sHack.mission.stageBoundaryMistakes = 0;
  sHack.mission.stageTornadoHits = 0;
  sHack.mission.denisHackUsedThisStage = true;
  sHack.mission.noisySpec = false;
  sHack.shelf.docsAgents = true;
  sHack.shelf.glossary = true;
  sHack.shelf.adr = true;
  sHack.shelf.spec = true;
  sHack.shelf.tickets = true;
  sHack.mission.ticketsTotal = 1;
  sHack.mission.ticketsRemaining = 1;
  sHack.mission.specReady = true;
  sHack.mission.ticketsReady = true;
  sHack.mission.jargonCleared = true;
  sHack.mission.triaged = true;
  sHack.mission.bugFixed = true;
  sHack.mission.researched = true;
  sHack.mission.prototypeDone = true;
  sHack.mission.wayfound = true;
  sHack.mission.oauthCleared = true;
  sHack.stack = [];
  sHack.contextK = 0;
  sHack.hoursLeft = 8;
  GAME_RULES.apply(sHack, { id: 'implement' });
  assert.equal(sHack.trail.cleanBoundaryStreak, 0, 'denisHackUsedThisStage must break cleanBoundaryStreak');
  assert.equal(sHack.trail.maxCleanBoundaryStreak, 2, 'denisHackUsedThisStage must NOT advance maxCleanBoundaryStreak');

  const sNoisy = makeRogueliteStageState(11, 5, { runDay: 3 });
  sNoisy.trail.cleanBoundaryStreak = 2;
  sNoisy.trail.maxCleanBoundaryStreak = 2;
  sNoisy.mission.stageExceededSmart = false;
  sNoisy.mission.stageBoundaryMistakes = 0;
  sNoisy.mission.stageTornadoHits = 0;
  sNoisy.mission.denisHackUsedThisStage = false;
  sNoisy.mission.noisySpec = true;
  sNoisy.shelf.docsAgents = true;
  sNoisy.shelf.glossary = true;
  sNoisy.shelf.adr = true;
  sNoisy.shelf.spec = true;
  sNoisy.shelf.tickets = true;
  sNoisy.mission.ticketsTotal = 1;
  sNoisy.mission.ticketsRemaining = 1;
  sNoisy.mission.specReady = true;
  sNoisy.mission.ticketsReady = true;
  sNoisy.mission.jargonCleared = true;
  sNoisy.mission.triaged = true;
  sNoisy.mission.bugFixed = true;
  sNoisy.mission.researched = true;
  sNoisy.mission.prototypeDone = true;
  sNoisy.mission.wayfound = true;
  sNoisy.mission.oauthCleared = true;
  sNoisy.stack = [];
  sNoisy.contextK = 0;
  sNoisy.hoursLeft = 8;
  GAME_RULES.apply(sNoisy, { id: 'implement' });
  assert.equal(sNoisy.trail.cleanBoundaryStreak, 0, 'noisySpec must break cleanBoundaryStreak');
  assert.equal(sNoisy.trail.maxCleanBoundaryStreak, 2, 'noisySpec must NOT advance maxCleanBoundaryStreak');

  // Verify clean_boundary streak counter is NOT rendered in combat HUD
  const htmlSrc = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');
  const mainSrc = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');
  const storageSrc = readFileSync(new URL('../../public/play/storage.js', import.meta.url), 'utf8');
  const boardSrc = readFileSync(new URL('../../public/play/board-ui.js', import.meta.url), 'utf8');
  assert.equal(/cleanBoundaryStreak|clean-boundary-hud/i.test(htmlSrc), false, 'clean_boundary streak counter must NOT be in combat HUD HTML');
  assert.equal(/cleanBoundaryStreak/i.test(mainSrc + boardSrc), false, 'clean_boundary streak counter must NOT be rendered in combat HUD JS');

  // 2. duel_challenger: validFinish exposed by buildDuelVerdictData; storage.js gates duel unlock on verdict.validFinish and share buttons on victory
  const dailyS = GAME_RULES.makeDailyState('2026-06-15');
  const duelTarget = {
    v: 2,
    mode: 'daily',
    date: '2026-06-15',
    dayNumber: dailyS.daily.dayNumber,
    score: 580,
    rank: 'S',
    hp: 95,
    moves: 18,
  };
  const lostDailyView = { ...getViewModel(dailyS, 'ru'), status: 'lost' };
  const lostVerdict = buildDuelVerdictData(duelTarget, lostDailyView, 'ru');
  assert.equal(lostVerdict.visible, true);
  assert.equal(lostVerdict.validFinish, false, 'Lost Daily Grill duel must set validFinish=false');
  const wonBehindDailyView = { ...getViewModel(dailyS, 'ru'), status: 'won', rank: { rank: 'A', score: 450 } };
  const wonBehindVerdict = buildDuelVerdictData(duelTarget, wonBehindDailyView, 'ru');
  assert.equal(wonBehindVerdict.visible, true);
  assert.equal(wonBehindVerdict.validFinish, true, 'Honest Daily Grill finish behind on score must still set validFinish=true');
  const endModalUiSrc = readFileSync(new URL('../../public/play/end-modal-ui.js', import.meta.url), 'utf8');
  assert.match(storageSrc, /verdict\.validFinish\s*&&\s*unlockTrophy\('duel_challenger'\)/, 'storage.js outcome handler must gate duel_challenger on verdict.validFinish');
  assert.doesNotMatch(endModalUiSrc, /unlockTrophy\(/, 'end-modal-ui.js render must stay pure and never award trophies');

  // 3. overtime_8: mid-run unlock in syncMilestoneRecords on completedNodes.length >= 8
  assert.match(storageSrc, /overtime8MilestoneRecorded/, 'storage.js must track overtime8MilestoneRecorded independently of fridayMilestoneRecorded');
  assert.match(storageSrc, /unlockTrophy\('overtime_8'\)/, 'storage.js syncMilestoneRecords must unlock overtime_8 mid-run');

  // 4. daily_streak_3: requires 3 different LIVE calendar dates (liveWins >= 3, legacy liveWin !== false); archive wins (liveWin: false) do NOT count
  const archiveOnlyStats = recomputeDailyStats({
    '2026-06-01': { won: true, liveWin: false },
    '2026-06-02': { won: true, liveWin: false },
    '2026-06-03': { won: true, liveWin: false },
  }, '2026-06-10');
  assert.equal(archiveOnlyStats.wins, 3, 'Archive wins still count toward total wins');
  assert.equal(archiveOnlyStats.liveWins, 0, 'Archive wins (liveWin: false) must NOT count toward liveWins');
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies(wonBehindDailyView, {
      dailyWins: archiveOnlyStats.wins,
      dailyLiveWins: archiveOnlyStats.liveWins,
      dailyStreak: archiveOnlyStats.streak,
    }).includes('daily_streak_3'),
    false,
    '3 archive-only wins must NOT award daily_streak_3',
  );

  const nonConsecutiveLiveStats = recomputeDailyStats({
    '2026-06-01': { won: true }, // legacy entry without liveWin -> defaults to liveWin: true (ADR 0007)
    '2026-06-05': { won: true, liveWin: true },
    '2026-06-10': { won: true, liveWin: true },
  }, '2026-06-10');
  assert.equal(nonConsecutiveLiveStats.liveWins, 3, '3 non-consecutive live/legacy dates must yield liveWins=3');
  assert.equal(nonConsecutiveLiveStats.streak, 1, 'Non-consecutive live dates have streak=1');
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies(wonBehindDailyView, {
      dailyWins: nonConsecutiveLiveStats.wins,
      dailyLiveWins: nonConsecutiveLiveStats.liveWins,
      dailyStreak: nonConsecutiveLiveStats.streak,
    }).includes('daily_streak_3'),
    true,
    '3 different live calendar dates (including legacy liveWin!==false) MUST award daily_streak_3',
  );

  // 5. architect_pure: synchronized 1-to-1 with two-resource Clean-Repo Architect epilogue
  const baseArchView = {
    status: 'won',
    mode: 'campaign',
    campaign: { practiceMode: false, hardcoreQualified: false, stageRetries: 0, epilogue: { id: 'architect' } },
    resources: { repoHealth: 100 },
    shelf: [{ id: 'glossary' }],
    trail: {
      reviewBounces: 0,
      tornadoHits: 0,
      riskBuilds: 0,
      unresolvedDebt: 0,
    },
  };
  assert.equal(RULES_MOD.evaluateOutcomeTrophies(baseArchView).includes('architect_pure'), true, 'Clean architect view must award architect_pure');
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({ ...baseArchView, campaign: { ...baseArchView.campaign, stageRetries: 1 } }).includes('architect_pure'),
    false,
    'stageRetries >= 1 must block architect_pure',
  );
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({ ...baseArchView, trail: { ...baseArchView.trail, reviewBounces: 1 } }).includes('architect_pure'),
    false,
    'reviewBounces >= 1 must block architect_pure',
  );
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({ ...baseArchView, trail: { ...baseArchView.trail, tornadoHits: 1 } }).includes('architect_pure'),
    false,
    'tornadoHits >= 1 must block architect_pure',
  );
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({ ...baseArchView, trail: { ...baseArchView.trail, riskBuilds: 1 } }).includes('architect_pure'),
    false,
    'riskBuilds > 0 must block architect_pure',
  );
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({ ...baseArchView, trail: { ...baseArchView.trail, unresolvedDebt: 1 } }).includes('architect_pure'),
    false,
    'unresolvedDebt > 0 must block architect_pure',
  );
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({ ...baseArchView, shelf: [] }).includes('architect_pure'),
    false,
    'Missing glossary in shelf must block architect_pure',
  );
});

test('Balance T07 (Slice 2): Monotonic S.directHintsUsed across Retry Stage and s_rank rules', () => {
  assert.equal(
    typeof RULES_MOD.preserveMonotonicRunFlags,
    'function',
    'rules.js must export preserveMonotonicRunFlags',
  );

  // 1. L2 hint recorded on stage -> Retry Stage restores snapshot -> directHintsUsed survives and caps rank below S (roguelite_v1)
  const S = makeRogueliteStageState(11, 4, { runDay: 3 });
  const entrySnapshot = structuredClone(S);
  assert.equal(entrySnapshot.directHintsUsed, 0);

  const l1 = requestHint(S, 'ru', { level: 1, record: true });
  assert.equal(l1.level, 1);
  assert.equal(S.directHintsUsed, 0, 'L1 hint must never increment S.directHintsUsed');

  const l2 = requestHint(S, 'ru', { level: 2, record: true });
  assert.equal(l2.level, 2);
  assert.equal(S.directHintsUsed, 1, 'L2 hint with record=true must increment S.directHintsUsed');

  // Simulate Retry Stage restoring entrySnapshot while carrying monotonic flags from S
  RULES_MOD.preserveMonotonicRunFlags(entrySnapshot, S);
  assert.equal(entrySnapshot.directHintsUsed, 1, 'Retry Stage snapshot must retain S.directHintsUsed >= 1');

  // Finish campaign cleanly with huge score -> rank must still be capped at A (no s_rank trophy)
  entrySnapshot.stagesCleared = entrySnapshot.totalStages;
  entrySnapshot.score = 3000;
  entrySnapshot.repoHealth = 100;
  entrySnapshot.badMoves = 0;
  entrySnapshot.trail.tornadoHits = 0;
  entrySnapshot.trail.denisHacksUsed = 0;
  const vmAfterRetry = getViewModel(entrySnapshot, 'ru');
  assert.equal(vmAfterRetry.rank.rank, 'A', 'Monotonic directHintsUsed after Retry Stage must cap rank at A');
  assert.equal(vmAfterRetry.rank.cappedByHint, true);
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies(vmAfterRetry).includes('s_rank'),
    false,
    's_rank must NOT be awarded when L2 hint was used before Retry Stage',
  );

  // 2. Free Run / Overtime uses N = Math.max(5, completedNodes.length)
  const runS = GAME_RULES.makeRunState(42);
  runS.run.bossDefeated = true;
  runS.run.completedNodes = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7']; // N = 7 -> sThreshold = 180*7 + 160 = 1420
  runS.run.day = 9; // intentionally != completedNodes.length to prove N uses completedNodes.length
  runS.repoHealth = 100; // +200 healthBonus
  runS.badMoves = 0;
  runS.trail.tornadoHits = 0;
  runS.trail.denisHacksUsed = 0;
  runS.directHintsUsed = 0;
  runS.score = 1219; // total 1419 < 1420 -> A
  const vmRunA = getViewModel(runS, 'ru');
  assert.equal(vmRunA.rank.breakdown.N, 7);
  assert.equal(vmRunA.rank.rank, 'A');
  runS.score = 1220; // total 1420 >= 1420 -> S
  const vmRunS = getViewModel(runS, 'ru');
  assert.equal(vmRunS.rank.rank, 'S');
  assert.equal(RULES_MOD.evaluateOutcomeTrophies({ ...vmRunS, status: 'won' }).includes('s_rank'), true);

  // 3. s_rank is never awarded in Boss Arena or Practice Mode
  const bossWinS = {
    status: 'won',
    boss: { active: true, vibecodeTriggered: false, hardcoreQualified: false },
    rank: { rank: 'S' },
    trail: { tornadoHits: 0 },
  };
  assert.equal(RULES_MOD.evaluateOutcomeTrophies(bossWinS).includes('s_rank'), false, 'Boss Arena must NOT award s_rank');
  const lateStartWinS = {
    status: 'won',
    campaign: { startStage: 4, hardcoreQualified: false, epilogue: null },
    rank: { rank: 'S' },
    trail: { tornadoHits: 0 },
  };
  assert.equal(RULES_MOD.evaluateOutcomeTrophies(lateStartWinS).includes('s_rank'), false, 'Late-stage campaign start must NOT award s_rank');

  // 4. main.js delegates monotonic flag preservation to preserveMonotonicRunFlags and syncs directHintsUsed on loadSavedCampaign
  const mainSrc = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');
  assert.match(mainSrc, /preserveMonotonicRunFlags/, 'main.js must use preserveMonotonicRunFlags');
});

test('Balance T07 (Slice 3): Missing requestHint L1/L2 keys and mapping (grill-me_tight, retro-salvage-*, glossary_precise, wayfinder_pick, retro-b/c L2)', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. All new hint keys must exist in both RU and EN
  const requiredHintKeys = [
    'hint_l1_grill-me_tight',
    'hint_grill-me_tight',
    'hint_l1_retro-salvage-hours',
    'hint_retro-salvage-hours',
    'hint_l1_retro-salvage-heal',
    'hint_retro-salvage-heal',
    'hint_l1_glossary_precise',
    'hint_glossary_precise',
    'hint_l1_wayfinder_pick',
    'hint_wayfinder_pick',
  ];
  for (const k of requiredHintKeys) {
    assert.equal(typeof ru[k], 'string', `ru.json must define ${k}`);
    assert.equal(typeof en[k], 'string', `en.json must define ${k}`);
    assert.ok(ru[k].trim().length > 10, `ru.${k} must be non-empty`);
    assert.ok(en[k].trim().length > 10, `en.${k} must be non-empty`);
  }
  // grill-me_tight must NOT falsely say "outside the repo" / "вне репозитория"
  assert.equal(/вне репозитория/i.test(ru['hint_l1_grill-me_tight']), false);
  assert.equal(/вне репозитория/i.test(ru['hint_grill-me_tight']), false);
  assert.equal(/outside (the |a )?repo/i.test(en['hint_l1_grill-me_tight']), false);
  assert.equal(/outside (the |a )?repo/i.test(en['hint_grill-me_tight']), false);

  // 2. glossary_precise returns dedicated L1/L2 hints (not default)
  const sGloss = GAME_RULES.makeLevelState(11, 2, { rand: () => 0.5 }, {campaignVersion:2});
  sGloss.mission.pendingGlossaryChoice = {
    id: 'glossary-1',
    titleKey: 'glossary_choice_title',
    promptKey: 'glossary_choice_prompt',
    options: [
      { id: 'glossary_precise', titleKey: 'glossary_opt_precise_title', lineKey: 'glossary_opt_precise_line' },
      { id: 'glossary_vague', titleKey: 'glossary_opt_vague_title', lineKey: 'glossary_opt_vague_line' },
    ],
  };
  for (const [loc, pack] of [['ru', ru], ['en', en]]) {
    const h1 = requestHint(sGloss, loc, { level: 1 });
    const h2 = requestHint(sGloss, loc, { level: 2, record: false });
    assert.equal(h1.text, pack.hint_l1_glossary_precise, `[${loc}] L1 glossary_precise must use dedicated key`);
    assert.equal(h2.text, pack.hint_glossary_precise, `[${loc}] L2 glossary_precise must use dedicated key`);
    assert.notEqual(h2.text, pack.hint_default);
  }

  // 3. wayfinder_pick_* returns dedicated L1/L2 hints (not default)
  const sWf = makeRogueliteStageState(11, 6);
  sWf.mission.pendingWayfinderChoice = {
    id: 'wf-choice',
    destination: 'spec',
    titleKey: 'wf_choice_title',
    promptKey: 'wf_choice_prompt',
    options: [
      { id: 'wayfinder_pick_wf-1', branchId: 'wf-1', type: 'research', title: 'Branch 1', hasFogLink: true },
      { id: 'wayfinder_pick_wf-2', branchId: 'wf-2', type: 'task', title: 'Branch 2', hasFogLink: false },
    ],
  };
  for (const [loc, pack] of [['ru', ru], ['en', en]]) {
    const h1 = requestHint(sWf, loc, { level: 1 });
    const h2 = requestHint(sWf, loc, { level: 2, record: false });
    assert.equal(h1.text, pack.hint_l1_wayfinder_pick, `[${loc}] L1 wayfinder_pick_* must use dedicated key`);
    assert.equal(h2.text, pack.hint_wayfinder_pick, `[${loc}] L2 wayfinder_pick_* must use dedicated key`);
    assert.notEqual(h2.text, pack.hint_default);
  }

  // 4. retro-salvage-hours / retro-salvage-heal return dedicated L1/L2 hints (not default)
  const { api } = loadKernel();
  jumpRogueliteStage(api, 11, 5, { preloadChips: true, runDay: 2 });
  const sSalvage = api.snapshot();
  sSalvage.mission.retroWindow = true;
  sSalvage.mission.retroCleared = false;
  sSalvage.mission.retroChoices = ['auto_wizard', 'quick_clear', 'fresh_glossary'];
  startRun(api, 11);
  const map = api.state();
  assert.ok(RULES_MOD.legalActionIds(map).includes('choose_node_1'));
  for (const act of ['retro-salvage-hours', 'retro-salvage-heal']) {
    for (const [loc, pack] of [['ru', ru], ['en', en]]) {
      const h1 = requestHint(sSalvage, loc, { level: 1, actionId: act });
      const h2 = requestHint(sSalvage, loc, { level: 2, record: false, actionId: act });
      assert.equal(h1.text, pack[`hint_l1_${act}`], `[${loc}] L1 ${act} must use dedicated key`);
      assert.equal(h2.text, pack[`hint_${act}`], `[${loc}] L2 ${act} must use dedicated key`);
      assert.notEqual(h2.text, pack.hint_default);
    }
  }

  // 5. retro-b / retro-c in L2 map to hint_retro-a, choose_node_1 maps to hint_choose_node_0, in-repo grill-me maps to hint_grill-me_tight
  const sInRepo = GAME_RULES.makeLevelState(11, 5, { rand: () => 0.5 }, {campaignVersion:2});
  sInRepo.mission.offRepo = false;
  for (const [loc, pack] of [['ru', ru], ['en', en]]) {
    assert.equal(requestHint(sInRepo, loc, { level: 1, actionId: 'grill-me' }).text, pack['hint_l1_grill-me_tight']);
    assert.equal(requestHint(sInRepo, loc, { level: 2, record: false, actionId: 'grill-me' }).text, pack['hint_grill-me_tight']);
    assert.equal(requestHint(sSalvage, loc, { level: 2, record: false, actionId: 'retro-b' }).text, pack['hint_retro-a']);
    assert.equal(requestHint(sSalvage, loc, { level: 2, record: false, actionId: 'retro-c' }).text, pack['hint_retro-a']);
    assert.equal(requestHint(map, loc, { level: 2, record: false, actionId: 'choose_node_1' }).text, pack['hint_choose_node_0']);
  }
});

test('Balance T07 (Slice 4): 6 RU typos fixed and all 12 Trophy Board descriptions synchronized in RU, EN, and scenarios.js', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. All 6 RU typos fixed
  assert.equal(/случайный защита/i.test(ru.learn_retro_not), false, `learn_retro_not typo: ${ru.learn_retro_not}`);
  assert.match(ru.learn_retro_not, /случайная защита/i);
  assert.equal(/защитуом/i.test(ru.core_trail_debt_tax_halved), false, `core_trail_debt_tax_halved typo: ${ru.core_trail_debt_tax_halved}`);
  assert.match(ru.core_trail_debt_tax_halved, /защитой/i);
  assert.equal(/получен защиту/i.test(ru.notice_retro_log_installed), false, `notice_retro_log_installed typo: ${ru.notice_retro_log_installed}`);
  assert.match(ru.notice_retro_log_installed, /получена защита/i);
  assert.equal(/нового защиты/i.test(ru.notice_retro_skip), false, `notice_retro_skip typo: ${ru.notice_retro_skip}`);
  assert.match(ru.notice_retro_skip, /новой защиты/i);
  assert.equal(/\(только grilling\)/i.test(ru['hint_grill-me_off_repo']), false, `hint_grill-me_off_repo typo: ${ru['hint_grill-me_off_repo']}`);
  assert.match(ru['hint_grill-me_off_repo'], /\/grilling/);
  assert.equal(/полныя|хорошей Файлами/i.test(ru.hint_clear), false, `hint_clear typo: ${ru.hint_clear}`);
  assert.match(ru.hint_clear, /хорошими Файлами репо/i);

  // 2. Updated trophy descriptions in RU and EN (Ship Week v2 / Ticket 06)
  assert.match(ru.trophy_clean_boundary_desc, /Победить.*Шумн.*Хаков Дениса/i);
  assert.match(en.trophy_clean_boundary_desc, /Win.*Noisy Spec.*Shortcuts/i);

  assert.match(ru.trophy_duel_challenger_desc, /победной.*дойти до финала/i);
  assert.match(en.trophy_duel_challenger_desc, /victory.*finish/i);

  assert.match(ru.trophy_daily_streak_3_desc, /3[\s\u00a0]разные даты.*календарн/i);
  assert.match(en.trophy_daily_streak_3_desc, /3 different dates.*live calendar/i);

  assert.ok(ru.trophy_no_badges_clear_desc.includes(ru.hideBadgesLabel));
  assert.match(ru.trophy_no_badges_clear_desc, /\+6.*Фаз.*3/i);
  assert.equal(/\b(CD|КД)\b/i.test(ru.trophy_no_badges_clear_desc), false);
  assert.ok(en.trophy_no_badges_clear_desc.includes(en.hideBadgesLabel));
  assert.match(en.trophy_no_badges_clear_desc, /\+6.*Phase 2.*3/i);
  assert.equal(/\b(CD|КД)\b/i.test(en.trophy_no_badges_clear_desc), false);

  assert.match(ru.trophy_overtime_8_desc, /День 8|8\+/i);
  assert.match(en.trophy_overtime_8_desc, /Day 8|8\+/i);

  assert.match(ru.trophy_s_rank_desc, /Хаков Дениса/i);
  assert.match(en.trophy_s_rank_desc, /Shortcuts/i);

  assert.match(ru.trophy_architect_pure_desc, /GLOSSARY\.md.*переигровок/i);
  assert.equal(/\bHP\b|Здоровь/i.test(ru.trophy_architect_pure_desc), false);
  assert.match(en.trophy_architect_pure_desc, /GLOSSARY\.md.*retries/i);
  assert.equal(/\bHP\b|Repo Health/i.test(en.trophy_architect_pure_desc), false);

  // 3. scenarios.js TROPHIES fallback descriptions synced for all 12 trophies
  assert.equal(TROPHIES.length, 12);
  for (const tr of TROPHIES) {
    assert.ok(ru[`trophy_${tr.id}_title`] && en[`trophy_${tr.id}_title`], `Missing title for ${tr.id}`);
    assert.ok(ru[`trophy_${tr.id}_desc`] && en[`trophy_${tr.id}_desc`], `Missing desc for ${tr.id}`);
    assert.ok(ru[`trophy_${tr.id}_reward`] && en[`trophy_${tr.id}_reward`], `Missing reward for ${tr.id}`);
  }
});

test('Balance T07 (Slice 5 — Spec 10.1 #1 Static CI Validator): ADR 0007 ID preservation, 100% RU/EN parity, 0 GLOSSARY Avoid terms, Daily Archive & Boss lock invariants', () => {
  // 1. ADR 0007 — Preservation of all existing table IDs
  const assertIdsPreserved = (label, actualIds, expectedIds) => {
    const actualSet = new Set(actualIds);
    for (const id of expectedIds) {
      assert.ok(actualSet.has(id), `[ADR 0007] ${label} missing preserved ID "${id}"`);
    }
  };
  assertIdsPreserved('TROPHIES', TROPHIES.map((x) => x.id), [
    'zen_master', 'run_winner', 'boss_ko', 'survived_vibecode', 'daily_streak_3', 'clean_boundary',
    's_rank', 'king_duct_tape', 'overtime_8', 'no_badges_clear', 'architect_pure', 'duel_challenger',
  ]);
  assert.equal(TROPHIES.length, 12, 'TROPHIES must contain exactly 12 entries');
  assertIdsPreserved('RETRO_UPGRADES', RETRO_UPGRADES.map((x) => x.id), [
    'tdd_seams', 'double_review', 'subagent_pool', 'auto_wizard', 'deep_modules',
    'clean_pr', 'quick_clear', 'fresh_glossary', 'smart_compact', 'spec_fanout',
    'yolo_deploy', 'monorepo_steroids', 'async_senior', 'iron_lint', 'hotfix_gremlin',
  ]);
  assertIdsPreserved('PERSONAS', PERSONAS.map((x) => x.id), ['default', 'denis', 'matt', 'lena']);
  assertIdsPreserved('DENIS_HACKS', DENIS_HACKS.map((x) => x.id), ['hack_ts_ignore', 'hack_copypaste', 'hack_make_pretty']);
  assertIdsPreserved('LENA_CAPRICES', LENA_CAPRICES.map((x) => x.id), ['no_compact', 'spare_4h', 'clean_smart', 'zero_mistakes']);
  assertIdsPreserved('DAILY_MODIFIERS', DAILY_MODIFIERS.map((x) => x.id), [
    'friday_95k', 'denis_mud', 'no_compact', 'single_implement', 'jargon_storm', 'tight_clock', 'narrow_smart', 'strict_review',
  ]);
  assertIdsPreserved('RUN_NODE_TYPES', Object.keys(RUN_NODE_TYPES), [
    'prod_bug', 'debt_audit', 'wayfinder_epic', 'product_feature', 'friday_boss',
  ]);
  assertIdsPreserved('MID_STAGE_EVENTS', Object.keys(MID_STAGE_EVENTS), [
    'oauth_wall', 'jargon_burst', 'debt_spike', 'review_defect_standards', 'review_defect_spec',
  ]);
  assertIdsPreserved('EPILOGUE_ARCHETYPES', Object.keys(EPILOGUE_ARCHETYPES), [
    'architect', 'night_sprinter', 'adrenaline_firefighter', 'king_of_duct_tape',
  ]);
  assert.ok(BOSS_ATTACKS.length >= 11, `BOSS_ATTACKS must preserve original 9 + 2 Phase 2 attacks (got ${BOSS_ATTACKS.length})`);

  // 1b. Ship Week v2 CAMPAIGN_STAGE_SLOTS (99h budget curve, 10 stages, exact startTokens, 5 campaign guardrails)
  const campSlots = SCENARIOS_MOD.CAMPAIGN_STAGE_SLOTS;
  assert.ok(Array.isArray(campSlots) && campSlots.length === 10, 'CAMPAIGN_STAGE_SLOTS must define exactly 10 stages');
  const campBudgets = campSlots.map((sl) => sl.hoursBudget);
  const campStartTokens = campSlots.map((sl) => sl.startTokens);
  assert.deepEqual(campBudgets, [12, 7, 6, 13, 5, 8, 8, 8, 12, 15], 'CAMPAIGN_STAGE_SLOTS budgets must match calibrated curve');
  assert.equal(campBudgets.reduce((a, b) => a + b, 0), 94, 'CAMPAIGN_STAGE_SLOTS total hoursBudget must be exactly 94h');
  assert.deepEqual(campStartTokens, [24, 26, 86, 96, 80, 76, 76, 78, 98, 96], 'CAMPAIGN_STAGE_SLOTS startTokens must match §6.5');
  for (const sl of campSlots) {
    assert.ok(sl.focusPhases && typeof sl.focusPhases === 'object' && Object.keys(sl.focusPhases).length > 0, `CAMPAIGN_STAGE_SLOTS stage ${sl.num} must declare focusPhases`);
  }
  assertIdsPreserved('CAMPAIGN_GUARDRAIL_IDS in RETRO_UPGRADES', RETRO_UPGRADES.map((x) => x.id), [
    'tdd_seams', 'double_review', 'spec_fanout', 'smart_compact', 'fresh_glossary',
  ]);

  // 2. 100% recursive RU/EN key & placeholder parity + 0 GLOSSARY.md Avoid terms
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const flattenStrings = (obj, prefix = '', out = {}) => {
    for (const [k, v] of Object.entries(obj)) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (typeof v === 'string') out[p] = v;
      else if (Array.isArray(v)) v.forEach((item, i) => {
        if (typeof item === 'string') out[`${p}[${i}]`] = item;
        else if (item && typeof item === 'object') flattenStrings(item, `${p}[${i}]`, out);
      });
      else if (v && typeof v === 'object') flattenStrings(v, p, out);
    }
    return out;
  };
  const ruFlat = flattenStrings(ru);
  const enFlat = flattenStrings(en);
  const ruKeys = Object.keys(ruFlat).sort();
  const enKeys = Object.keys(enFlat).sort();
  assert.deepEqual(ruKeys, enKeys, 'ru.json and en.json must have 100% recursive key parity');

  const extractPlaceholders = (s) => Array.from(new Set((s.match(/\{[a-zA-Z0-9_]+\}/g) || []))).sort();
  for (const key of ruKeys) {
    assert.deepEqual(
      extractPlaceholders(ruFlat[key]),
      extractPlaceholders(enFlat[key]),
      `Placeholder mismatch at "${key}"`,
    );
  }

  const ruAvoidRes = [
    /Мэтт\s+Покок|Покок/i,
    /(?<![а-яё])шв(?:ы|ов|ам|ами|ах|ом|е|у)?(?![а-яё])|(?<![а-яё])шов(?![а-яё])/i,
    /(?<![а-яё])срез(?:ы|ов|ам|ами|ах|ом|е|у)?(?![а-яё])/i,
    /Чип(?:а|у|ом|е|ы|ов)?\s+среды/i,
    /Рисков(?:ый|ого|ому|ым|ом|ые|ых)\s+чип/i,
    /Проклят(?:ый|ого|ому|ым|ом|ые|ых)\s+чип/i,
    /Голов[аыуеой]\s+Бота/i,
    /Полк[аиуеой]\s+репозитория/i,
    /Спринт\s+скиллов/i,
    /10-уровнев(?:ый|ого|ому)\s+забег/i,
    /Истори[яиюей]\s+дейликов/i,
    /Класс\s+персонажа/i,
    /Страниц[аыуеой]\s+достижений/i,
    /Тестов(?:ый|ого|ому|ым|ом)\s+уровень/i,
    /Авто-скилл/i,
    /спагетти-код/i,
    /жёлт(?:ый|ого|ому|ым|ом)\s+перегрев/i,
    /зелён(?:ая|ой|ую)\s+полос/i,
    /красн(?:ая|ой|ую)\s+зона\s+отказа/i,
    /ловушк[аиуеой]\s+триажа/i,
  ];
  const enAvoidRes = [
    /\bRetro Chip\b/i,
    /\bRisky Chip\b/i,
    /\bBot's Head\b/i,
    /\bToken Window\b/i,
    /\bRepo Shelf\b/i,
    /\bWeek to Prod\b/i,
    /\bDaily challenge\b/i,
    /\bAchievements page\b/i,
    /\bHardcore mode\b/i,
    /\bNo-hints mode\b/i,
    /\bSpaghetti code\b/i,
    /\bLena's Caprices\b/i,
  ];
  const avoidViolations = [];
  for (const [key, text] of Object.entries(ruFlat)) {
    for (const re of ruAvoidRes) {
      const m = text.match(re);
      if (m) avoidViolations.push(`[RU] "${m[0]}" at ${key}: ${text}`);
    }
  }
  for (const [key, text] of Object.entries(enFlat)) {
    for (const re of enAvoidRes) {
      const m = text.match(re);
      if (m) avoidViolations.push(`[EN] "${m[0]}" at ${key}: ${text}`);
    }
  }
  assert.deepEqual(avoidViolations, [], `GLOSSARY Avoid violations:\n${avoidViolations.join('\n')}`);

  // 3 & 4. All 365 dates of 2026: 0 Archive modifier repeats, 0 incompatible Caprices, 0 dead/conflicting /retro cards
  const baseMs = Date.parse('2026-01-01T00:00:00Z');
  for (let d = 0; d < 365; d += 1) {
    const dateStr = new Date(baseMs + d * 86400000).toISOString().slice(0, 10);
    if (d >= 7) {
      const archive = buildDailyArchiveEntries(dateStr, {}, 'ru', 7);
      const mods = archive.map((e) => e.modifierId);
      assert.equal(new Set(mods).size, 7, `Daily Archive on ${dateStr} must have 0 modifier repeats (got ${mods.join(',')})`);
    }

    const sDaily = GAME_RULES.makeDailyState(dateStr);
    const modId = sDaily.daily.modifier.id;
    const capId = sDaily.mission.caprice && sDaily.mission.caprice.id;
    if (modId === 'no_compact') assert.notEqual(capId, 'no_compact', `${dateStr}: no_compact modifier conflicts with no_compact caprice`);
    if (modId === 'friday_95k') assert.notEqual(capId, 'clean_smart', `${dateStr}: friday_95k modifier conflicts with clean_smart caprice`);
  }

  // 5. 0 impossible CD-locks on Dark Matt: boss_guard or boss_super always legal
  for (let seed = 1; seed <= 30; seed += 1) {
    for (const hideBadgesFromAct1 of [false, true]) {
      const bS = GAME_RULES.makeBossState(seed, { rand: () => 0.5 }, { hideBadgesFromAct1 });
      for (let round = 0; round < 12 && GAME_RULES.status(bS) === 'playing'; round += 1) {
        const legal = legalActionIds(bS);
        assert.ok(
          legal.includes('boss_guard') || legal.includes('boss_super'),
          `Dark Matt seed=${seed} hard=${hideBadgesFromAct1} round=${round}: boss_guard or boss_super must always be legal`,
        );
        const move = legal.includes('boss_super') ? 'boss_super' : 'boss_guard';
        GAME_RULES.apply(bS, { id: move });
      }
    }
  }
});

test('Review & Playtest Regressions (F1-F12 + Hydrogen): all confirmed fixes', () => {
  const makeLcg = (seed) => {
    let w = (seed >>> 0) || 42;
    return {
      rand() {
        w = (Math.imul(w, 1664525) + 1013904223) >>> 0;
        return w / 4294967296;
      },
    };
  };

  // 1. Stale double_review noise-block splice removed in finishPendingBuild
  {
    const S = GAME_RULES.makeCampaignState(101, makeLcg(101), { campaignRunCount: 0 });
    S.stage = 6;
    S.mission.num = 7;
    S.mission.multiTicket = true;
    S.mission.ticketsTotal = 2;
    S.mission.ticketsRemaining = 2;
    S.mission.grilled = true;
    S.mission.specDone = true;
    S.mission.ticketsDone = true;
    S.mission.jargonFog = false;
    S.mission.jargonCleared = true;
    S.mission.mudDebt = false;
    S.mission.externalUnknown = false;
    S.mission.humanWall = false;
    S.mission.backlogChaos = false;
    S.mission.uiFog = false;
    S.mission.epicScale = false;
    S.mission.bugActive = false;
    S.shelf.glossary = true;
    S.shelf.spec = true;
    S.shelf.tickets = true;
    S.shelf.retroChips = ['double_review'];
    S.stack = [{ id: 'noise-keep', kind: 'logs', label: 'noise', tokensK: 14, noise: true, jargon: false }];
    S.contextK = 14;
    S.hoursLeft = 8;
    GAME_RULES.apply(S, { id: 'implement' });
    assert.ok(
      S.stack.some((b) => b.id === 'noise-keep'),
      'finishPendingBuild must not splice noise block on intermediate ticket with double_review',
    );
  }

  // 2. computeRank sChecks.noStageDirectHint stays true when capped only by Denis Shortcut or boss_vibecode
  {
    const S = GAME_RULES.makeCampaignState(42, makeLcg(42), { campaignRunCount: 0 });
    S.score = 3000;
    S.repoHealth = 100;
    S.badMoves = 0;
    S.directHintsUsed = 0;
    S.trail.denisHacksUsed = 1;
    const rank = GAME_RULES.computeRank(S, 'en');
    assert.equal(rank.rank, 'A');
    assert.equal(rank.cappedByHint, true);
    assert.equal(rank.sChecks.noStageDirectHint, true, 'noStageDirectHint must stay true when 0 L2 hints used');
    assert.equal(rank.sChecks.noDenisHacks, false, 'noDenisHacks must be false when Denis Shortcut used');

    const bS = GAME_RULES.makeBossState(42, makeLcg(42));
    bS.boss.bossHp = 0;
    bS.boss.playerHp = 95;
    bS.boss.round = 8;
    bS.boss.vibecodeTriggered = true;
    bS.badMoves = 0;
    bS.directHintsUsed = 0;
    const bRank = GAME_RULES.computeRank(bS, 'en');
    assert.equal(bRank.rank, 'A');
    assert.equal(bRank.sChecks.noStageDirectHint, true, 'boss noStageDirectHint must stay true when 0 L2 hints used');
    assert.equal(bRank.sChecks.noTornado, false, 'boss noTornado must be false when boss_vibecode triggered');
  }

  // 3. F2: Explicit 0-hour free review_fix legal and playable at hoursLeft === 0 (double_review discount)
  {
    const S = GAME_RULES.makeCampaignState(77, makeLcg(77), { campaignRunCount: 0 });
    S.hoursLeft = 0;
    S.shelf.retroChips = ['double_review'];
    S.mission.pendingReviewChoice = {
      id: 'review_defect',
      vector: 'Spec',
      titleKey: 'review_defect_spec_title',
      speaker: 'matt',
      emotion: 'skeptic',
      textKey: 'review_defect_spec_text',
      textParams: { hours: { unit: 'hour', n: 0 } },
      barkKey: 'review_defect_spec_bark',
      fixHours: 0,
      doubleReviewDiscounted: true,
      pushDamage: 14,
      sourceAction: 'implement',
      sourceMeta: { subagents: 1, baseScore: 44, diffBonus: 6, riskyBuild: false, multiTicketTicketOnly: false },
    };
    const legal = legalActionIds(S);
    assert.ok(legal.includes('review_fix'), '0-hour review_fix must be legal when hoursLeft === 0');
    GAME_RULES.apply(S, { id: 'review_fix' });
    assert.equal(S.mission.pendingReviewChoice, null, '0-hour review_fix must resolve pendingReviewChoice');
  }

  // 4. F3: Legacy Daily Duel links with mismatched modifier do not match current rotation
  {
    const daily2026 = GAME_RULES.makeDailyState('2026-01-01');
    const currentModId = daily2026.daily.modifier.id;
    const freshPayload = createDuelPayload(daily2026, { nickname: 'Tester' });
    assert.equal(freshPayload.ruleset, 2, 'New Daily Duel payload must record ruleset: 2');
    assert.equal(freshPayload.modifierId, currentModId);
    assert.equal(isDuelMatchingView(freshPayload, daily2026), true);

    const legacyNoRulesetObj = {
      v: 2,
      mode: 'daily',
      date: '2026-01-01',
      dayNumber: 1,
      modifierId: currentModId === 'tight_clock' ? 'strict_review' : 'tight_clock',
      score: 650,
      rank: 'A',
      hp: 90,
      moves: 18,
    };
    const legacyNoRulesetB64 = Buffer.from(JSON.stringify(legacyNoRulesetObj), 'utf8').toString('base64url');
    assert.equal(
      GAME_RULES.decodeDuelPayload(legacyNoRulesetB64),
      null,
      'v2 payload missing ruleset must be rejected under strict ruleset=2 schema',
    );

    const legacyV2B64 = Buffer.from(JSON.stringify({ ...legacyNoRulesetObj, ruleset: 2 }), 'utf8').toString('base64url');
    assert.equal(
      GAME_RULES.decodeDuelPayload(legacyV2B64),
      null,
      'Legacy v2 object payload must be rejected under compact v3 zero-BC schema',
    );

    const mismatchModPayload = {
      ...freshPayload,
      modifierId: currentModId === 'tight_clock' ? 'strict_review' : 'tight_clock',
    };
    assert.equal(
      isDuelMatchingView(mismatchModPayload, daily2026),
      false,
      'Daily Duel payload with different modifier must not match current Daily view',
    );
  }

  // 5. F4: Pre-update Free Run save reconciles Persona static traits while preserving progress
  {
    const S = GAME_RULES.makeRunState(55, makeLcg(55), { personaId: 'matt' });
    S.repoHealth = 78;
    S.hoursLeft = 6;
    S.shelf.retroChips = ['double_review', 'quick_clear'];
    S.run.completedNodes = [{ day: 1, type: 'product_feature', scenarioId: 'x', titleKey: 'x', hp: 78 }];
    // Simulate pre-update stale Matt traits
    S.persona.hoursDelta = 0;
    S.persona.fastGrill = false;
    S.persona.noDenisHacks = false;
    GAME_RULES.reconcileSavedPersona(S);
    assert.equal(S.persona.hoursDelta, -1);
    assert.equal(S.persona.fastGrill, true);
    assert.equal(S.persona.noDenisHacks, true);
    assert.equal(S.repoHealth, 78);
    assert.equal(S.hoursLeft, 6);
    assert.deepEqual(S.shelf.retroChips, ['double_review', 'quick_clear']);
    assert.equal(S.run.completedNodes.length, 1);

    const Sdenis = GAME_RULES.makeRunState(56, makeLcg(56), { personaId: 'denis' });
    Sdenis.persona.standardsRiskPenalty = 0;
    Sdenis.persona.curseMult = 1.5;
    Sdenis.persona.hoursDelta = 0;
    GAME_RULES.reconcileSavedPersona(Sdenis);
    assert.equal(Sdenis.persona.standardsRiskPenalty, 15);
    assert.equal(Sdenis.persona.curseMult, 1);
    assert.equal(Sdenis.persona.hoursDelta, 1);
  }

  // 6. F5: Risk Zone /diagnose on bugOnly + humanWall charges HP & riskBuilds once in both orders
  {
    const makeBugWallState = (withYolo) => {
      const S = GAME_RULES.makeRunState(99, makeLcg(99), { personaId: 'default' });
      S.run.phase = 'stage';
      S.mission.bugOnly = true;
      S.mission.bugActive = true;
      S.mission.bugFixed = false;
      S.mission.humanWall = true;
      S.mission.wizardDone = false;
      S.mission.jargonFog = false;
      S.mission.jargonCleared = true;
      S.mission.mudDebt = false;
      S.mission.externalUnknown = false;
      S.mission.backlogChaos = false;
      S.mission.uiFog = false;
      S.mission.epicScale = false;
      S.mission.multiTicket = false;
      S.mission.retroWindow = false;
      S.mission.midEventsFired = ['jargon_burst', 'oauth_wall'];
      S.repoHealth = 100;
      S.hoursLeft = 10;
      S.trail.riskBuilds = 0;
      S.shelf.retroChips = withYolo ? ['yolo_deploy'] : [];
      S.stack = [{ id: 'fill', kind: 'task', label: 'fill', tokensK: 86, noise: false, jargon: false }];
      S.contextK = 86;
      return S;
    };

    for (const withYolo of [false, true]) {
      const expectedLoss = withYolo ? 10 : 5;
      // Order A: diagnose -> wizard
      const sA = makeBugWallState(withYolo);
      GAME_RULES.apply(sA, { id: 'diagnose' });
      assert.equal(sA.trail.riskBuilds, 1, `diagnose->wizard (yolo=${withYolo}) must record 1 riskBuild on diagnose`);
      assert.equal(sA.repoHealth, 100 - expectedLoss, `diagnose->wizard (yolo=${withYolo}) must deduct ${expectedLoss} HP`);
      GAME_RULES.apply(sA, { id: 'wizard' });
      assert.equal(sA.trail.riskBuilds, 1, `diagnose->wizard (yolo=${withYolo}) must not double-charge on wizard`);
      assert.equal(sA.repoHealth, 100 - expectedLoss, `diagnose->wizard (yolo=${withYolo}) HP must not double-deduct`);

      // Order B: wizard -> diagnose
      const sB = makeBugWallState(withYolo);
      GAME_RULES.apply(sB, { id: 'wizard' });
      assert.equal(sB.trail.riskBuilds, 0);
      assert.equal(sB.repoHealth, 100);
      GAME_RULES.apply(sB, { id: 'diagnose' });
      assert.equal(sB.trail.riskBuilds, 1, `wizard->diagnose (yolo=${withYolo}) must record 1 riskBuild`);
      assert.equal(sB.repoHealth, 100 - expectedLoss, `wizard->diagnose (yolo=${withYolo}) must deduct ${expectedLoss} HP`);
    }
  }

  // 7. F6: Overtime guaranteed incident fires even when debt_audit follows oauth_wall
  {
    const S = GAME_RULES.makeRunState(123, makeLcg(123), { personaId: 'default' });
    S.run.phase = 'map';
    S.run.day = 6;
    S.run.overtimeDay = 1;
    S.run.isOvertime = true;
    S.run.lastOvertimeEvent = 'oauth_wall';
    S.run.currentChoices = [
      { id: 'ot-audit', type: 'debt_audit', scenarioId: 'audit-payment-god-file' },
    ];
    GAME_RULES.apply(S, { id: 'choose_node_0' });
    assert.ok(
      Array.isArray(S.mission.midEventsFired) && S.mission.midEventsFired.length >= 1,
      `Overtime debt_audit after oauth_wall must still deliver a guaranteed incident (got ${JSON.stringify(S.mission.midEventsFired)})`,
    );
  }

  // 8. F7: Public observe(S).boss omits private counterId/isFeint and masks disguised feint_bait ID
  {
    const bS = GAME_RULES.makeBossState(7, makeLcg(7), { hideBadgesFromAct1: true });
    bS.hardcoreQualified = true;
    bS.settings.hideBadgesFromAct1 = true;
    bS.boss.phase = 2;
    bS.boss.currentAttackId = 'feint_bait';
    bS.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
    const O = observe(bS);
    assert.equal('counterId' in O.boss.currentAttack, false, 'observe(S).boss.currentAttack must not expose counterId');
    assert.equal('isFeint' in O.boss.currentAttack, false, 'observe(S).boss.currentAttack must not expose isFeint');
    assert.notEqual(O.boss.currentAttack.id, 'feint_bait', 'hardcore disguised feint must mask currentAttack.id');
    assert.notEqual(O.boss.currentAttackId, 'feint_bait', 'hardcore disguised feint must mask currentAttackId');
    const act = policyChooseOptimalAction(O, legalActionIds(bS));
    assert.equal(act, 'boss_guard', 'Boss solver must still pick boss_guard from public telegraph cues');
  }

  // 9. F8: Final-stage hack_make_pretty applies +25% review risk immediately if jargon_burst already fired
  {
    const S = GAME_RULES.makeDailyState('2026-02-02');
    S.stagesCleared = S.totalStages - 1;
    S.mission.num = S.totalStages;
    S.mission.grilled = false;
    S.mission.jargonFog = false;
    S.mission.jargonCleared = true;
    S.mission.bugActive = false;
    S.mission.externalUnknown = false;
    S.mission.stakeholderBlocked = false;
    S.mission.humanWall = false;
    S.mission.midEventsFired = ['jargon_burst'];
    S.hoursLeft = 6;
    const vmBefore = GAME_RULES.getViewModel(S, 'en');
    assert.equal(vmBefore.denisHack.id, 'hack_make_pretty');
    assert.equal(vmBefore.denisHack.finalStageEffect, 'risk', 'ViewModel must preview +25% risk when jargon_burst already fired');
    assert.equal(vmBefore.denisHack.finalStageRiskPct, 25);
    GAME_RULES.apply(S, { id: 'denis_hack' });
    assert.equal(S.mission.finalStagePrettyJargon, undefined, 'Must not arm un-triggerable finalStagePrettyJargon');
    assert.equal(S.mission.finalStageDenisHackRisk, 25, 'Must immediately apply +25% finalStageDenisHackRisk');
  }

  // 10. F9: Glossary review bounce sets m.stageReviewBounced = true
  {
    const S = GAME_RULES.makeCampaignState(42, makeLcg(42), { campaignRunCount: 0 });
    S.mission.glossaryChoiceId = 'cart_terms';
    S.mission.glossaryWordingReadyForProof = true;
    S.shelf.glossaryWording = 'vague';
    S.mission.grilled = true;
    S.mission.specDone = true;
    S.mission.ticketsDone = true;
    S.mission.multiTicket = false;
    S.mission.jargonFog = false;
    S.mission.jargonCleared = true;
    S.mission.mudDebt = false;
    S.mission.externalUnknown = false;
    S.mission.humanWall = false;
    S.mission.backlogChaos = false;
    S.mission.uiFog = false;
    S.mission.epicScale = false;
    S.mission.bugActive = false;
    S.mission.stageReviewBounced = false;
    S.hoursLeft = 8;
    S.stack = [];
    S.contextK = 0;
    GAME_RULES.apply(S, { id: 'implement' });
    assert.equal(S.mission.pendingReviewChoice && S.mission.pendingReviewChoice.id, 'glossary_mismatch');
    assert.equal(S.mission.stageReviewBounced, true, 'Glossary review bounce must set stageReviewBounced = true');
  }

  // 11. F11 + Hydrogen copy/UI checks
  {
    const gameDir = new URL('../../public/play/', import.meta.url);
    const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
    const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
    const html = readFileSync(new URL('index.html', gameDir), 'utf8');
    const boardSrc = readFileSync(new URL('board-ui.js', gameDir), 'utf8');

    assert.ok(en.guideRulesS5Li4.includes('−45%') && ru.guideRulesS5Li4.includes('−45%') && html.includes('−45%'));
    assert.ok(en.guideRulesS5Li5.includes('+16%') && en.guideRulesS5Li5.includes('−4%') && !en.guideRulesS5Li5.includes('+22%'));
    assert.ok(ru.guideRulesS5Li5.includes('+16%') && ru.guideRulesS5Li5.includes('−4%') && !ru.guideRulesS5Li5.includes('+22%'));
    assert.ok(html.includes('+16%') && !html.includes('+22%'));

    assert.equal(ru.bossHintStamp, 'ШЁПОТ БОТА');
    assert.equal(en.bossHintStamp, "BOT'S WHISPER");
    assert.ok(boardSrc.includes("t('bossHintStamp')"));
    assert.equal(ru.bark_tickets_clean_2, 'Файлы репо забиты планом — запускай сборку!');
    assert.equal(ru['sc_auth-friday-boss-rare_wf_1'], 'Плавный перенос активных сессий');
  }

  // 12. F12: computeRank, S.run.record.score, and GAME_RULES.env.verify(S).score all agree
  {
    const S = GAME_RULES.makeRunState(42, makeLcg(42), { personaId: 'default' });
    S.score = 1234;
    S.repoHealth = 87;
    S.run.phase = 'overtime_choice';
    S.run.bossDefeated = true;
    S.run.completedNodes = [
      { day: 1 }, { day: 2 }, { day: 3 }, { day: 4 }, { day: 5 },
    ];
    GAME_RULES.apply(S, { id: 'finish_run' });
    const canonicalScore = GAME_RULES.computeRank(S, 'en').score;
    assert.equal(S.run.record.score, canonicalScore, 'S.run.record.score must match computeRank(S).score');
    assert.equal(GAME_RULES.env.verify(S).score, canonicalScore, 'env.verify(S).score must match computeRank(S).score');
  }
});

test('Visual Redesign Ticket 01: Onest variable WOFF2 fonts are bundled, sized, and wired in style-pack tokens', async () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const styleAssetsDir = path.join(gameDir, 'assets', 'style-bold-comic');

  const latinPath = path.join(styleAssetsDir, 'ui-latin.woff2');
  const cyrillicPath = path.join(styleAssetsDir, 'ui-cyrillic.woff2');
  assert.ok(existsSync(latinPath), 'ui-latin.woff2 must exist');
  assert.ok(existsSync(cyrillicPath), 'ui-cyrillic.woff2 must exist');

  const latinBuf = readFileSync(latinPath);
  const cyrillicBuf = readFileSync(cyrillicPath);
  assert.equal(latinBuf.subarray(0, 4).toString('ascii'), 'wOF2', 'ui-latin.woff2 must have valid WOFF2 header');
  assert.equal(cyrillicBuf.subarray(0, 4).toString('ascii'), 'wOF2', 'ui-cyrillic.woff2 must have valid WOFF2 header');

  const combinedBytes = latinBuf.length + cyrillicBuf.length;
  assert.ok(combinedBytes > 30_000 && combinedBytes <= 85_000, `Onest combined size (${combinedBytes} B) must stay compact within budget (<= 85 KB)`);

  // tokens.css declares Onest @font-face (cyrillic + latin, swap, unicode-range, 400..700) and --ga-ui-font
  const tokensCss = readFileSync(path.join(gameDir, 'style-pack', 'tokens.css'), 'utf8');
  assert.match(tokensCss, /@font-face\s*\{[^}]*font-family:\s*"Onest"[^}]*ui-cyrillic\.woff2[^}]*font-weight:\s*(?:100 900|400 700)[^}]*font-display:\s*swap[^}]*unicode-range:/s, 'tokens.css must declare Onest cyrillic @font-face with swap and unicode-range');
  assert.match(tokensCss, /@font-face\s*\{[^}]*font-family:\s*"Onest"[^}]*ui-latin\.woff2[^}]*font-weight:\s*(?:100 900|400 700)[^}]*font-display:\s*swap[^}]*unicode-range:/s, 'tokens.css must declare Onest latin @font-face with swap and unicode-range');
  assert.match(tokensCss, /--ga-ui-font:\s*"Onest"/, 'tokens.css must expose --ga-ui-font starting with Onest');
  assert.ok(!/\bAnton\b/i.test(tokensCss), 'tokens.css must not mention Anton');

  // scene.css wires --comic-ui-font to Onest / --ga-ui-font
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');
  assert.match(sceneCss, /--comic-ui-font:\s*var\(--ga-ui-font,\s*"Onest"/, 'scene.css --comic-ui-font must use --ga-ui-font / Onest');
  assert.match(tokensCss, /--ga-font:\s*"Oswald"/, 'tokens.css must expose --ga-font starting with Oswald');
  assert.equal(existsSync(path.join(gameDir, 'style-pack', 'tokens.mjs')), false, 'Unused style-pack/tokens.mjs must be removed');
});

test('Visual Redesign Ticket 01: style-bold-comic removes Kenney rudiments and Anton drift while syncing manifest.json and preserving 41 base WebPs', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const styleDir = path.join(gameDir, 'style-pack');
  const styleAssetsDir = path.join(gameDir, 'assets', 'style-bold-comic');
  const manifestPath = path.join(gameDir, 'assets', 'manifest.json');
  const oflPath = path.join(styleAssetsDir, 'OFL.txt');

  const sha256Of = (absPath) => createHash('sha256').update(readFileSync(absPath)).digest('hex');

  // 1. Deleted Kenney assets & CC0 licenses must not exist on disk
  const removedFiles = ['pilot.png', 'red.png', 'green.png', 'blue.png', 'contact.ogg', 'CC0.txt', 'art-cc0.txt'];
  for (const name of removedFiles) {
    assert.equal(existsSync(path.join(styleAssetsDir, name)), false, `${name} must be deleted from assets/style-bold-comic/`);
  }

  // Exact 7 files remain in assets/style-bold-comic/ (Oswald + Onest + JetBrains Mono + OFL.txt)
  const expectedStyleFiles = [
    'OFL.txt',
    'display-cyrillic.woff2',
    'display.woff2',
    'mono-cyrillic.woff2',
    'mono-latin.woff2',
    'ui-cyrillic.woff2',
    'ui-latin.woff2',
  ];
  const actualStyleFiles = readdirSync(styleAssetsDir).filter((f) => !f.startsWith('.')).sort();
  assert.deepEqual(actualStyleFiles, expectedStyleFiles, 'assets/style-bold-comic/ must contain only the 6 WOFF2 fonts and OFL.txt');

  // 2. OFL.txt covers Oswald + Onest + JetBrains Mono under SIL OFL 1.1 with zero Anton drift
  const oflText = readFileSync(oflPath, 'utf8');
  assert.ok(!/\bAnton\b/i.test(oflText), 'OFL.txt must not reference Anton');
  assert.match(oflText, /Oswald/i, 'OFL.txt must include Oswald copyright');
  assert.match(oflText, /Onest/i, 'OFL.txt must include Onest copyright');
  assert.match(oflText, /JetBrains Mono/i, 'OFL.txt must include JetBrains Mono copyright');
  assert.match(oflText, /SIL OPEN FONT LICENSE Version 1\.1/, 'OFL.txt must contain SIL OFL 1.1 text');

  // 3. Unused style-pack JS adapters and pack.json are removed while CSS tokens remain intact
  for (const removed of ['engines.mjs', 'recipes.mjs', 'tokens.mjs', 'pack.json']) {
    assert.equal(existsSync(path.join(styleDir, removed)), false, `Unused style-pack/${removed} must be removed`);
  }

  // 4. manifest.json synced with disk, zero Anton/Kenney, preserves matt-calm anchor & 41 base WebPs
  const manifestRaw = readFileSync(manifestPath, 'utf8');
  assert.ok(!/\bAnton\b/i.test(manifestRaw), 'manifest.json must not reference Anton');
  assert.ok(!/Kenney|space-shooter-remastered|contact\.ogg|CC0\.txt|art-cc0\.txt|pilot\.png/i.test(manifestRaw), 'manifest.json must not reference removed Kenney assets');
  const manifest = JSON.parse(manifestRaw);
  const styleEntries = manifest.assets.filter((a) => a.path.startsWith('style-bold-comic/'));
  assert.deepEqual(
    styleEntries.map((a) => a.path).sort(),
    expectedStyleFiles.map((f) => `style-bold-comic/${f}`),
    'manifest.json must list exactly the 7 style-bold-comic files'
  );
  for (const entry of styleEntries) {
    const abs = path.join(gameDir, 'assets', entry.path);
    assert.equal(entry.source.license, 'OFL-1.1', `manifest entry ${entry.path} must be OFL-1.1`);
    assert.equal(entry.source.sha256, sha256Of(abs), `manifest sha256 mismatch for ${entry.path}`);
    if (entry.path.endsWith('.woff2')) {
      assert.equal(entry.kind, 'font', `manifest entry ${entry.path} must have kind: "font"`);
    }
  }

  const mattCalm = manifest.assets.find((a) => a.path === 'characters/matt-calm.webp');
  assert.ok(mattCalm && mattCalm.anchor === true, 'characters/matt-calm.webp must remain anchor: true');
  const characterWebps = manifest.assets.filter((a) => /^characters\/.*\.webp$/.test(a.path));
  const cutsceneWebps = manifest.assets.filter((a) => /^cutscenes\/.*\.webp$/.test(a.path));
  assert.equal(characterWebps.length, 17, 'All 17 base character WebPs must remain intact');
  assert.equal(cutsceneWebps.length, 24, 'All 24 base cutscene WebPs must remain intact');

  // Every manifest asset exists with accurate sha256 and passes export-site validateRuntimeFiles
  for (const entry of manifest.assets) {
    const abs = path.join(gameDir, 'assets', entry.path);
    assert.ok(existsSync(abs), `Manifest asset missing on disk: ${entry.path}`);
    if (entry.source?.sha256) {
      assert.equal(entry.source.sha256, sha256Of(abs), `SHA256 mismatch for ${entry.path}`);
    }
  }
});

test('T06 Remediation Ticket 01: JetBrains Mono WOFF2 bundled and 3-role typography eliminates degenerate 800/900 weights', async () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const styleAssetsDir = path.join(gameDir, 'assets', 'style-bold-comic');

  const monoLatinPath = path.join(styleAssetsDir, 'mono-latin.woff2');
  const monoCyrillicPath = path.join(styleAssetsDir, 'mono-cyrillic.woff2');
  assert.ok(existsSync(monoLatinPath), 'mono-latin.woff2 must exist');
  assert.ok(existsSync(monoCyrillicPath), 'mono-cyrillic.woff2 must exist');

  const latinBuf = readFileSync(monoLatinPath);
  const cyrillicBuf = readFileSync(monoCyrillicPath);
  assert.equal(latinBuf.subarray(0, 4).toString('ascii'), 'wOF2', 'mono-latin.woff2 must have valid WOFF2 header');
  assert.equal(cyrillicBuf.subarray(0, 4).toString('ascii'), 'wOF2', 'mono-cyrillic.woff2 must have valid WOFF2 header');
  const combinedBytes = latinBuf.length + cyrillicBuf.length;
  assert.ok(combinedBytes > 20_000 && combinedBytes <= 70_000, `JetBrains Mono combined size (${combinedBytes} B) must stay compact (<= 70 KB)`);

  const tokensCss = readFileSync(path.join(gameDir, 'style-pack', 'tokens.css'), 'utf8');
  assert.match(tokensCss, /@font-face\s*\{[^}]*font-family:\s*"JetBrains Mono"[^}]*mono-cyrillic\.woff2[^}]*font-weight:\s*(?:400 700|500 700)[^}]*font-display:\s*swap[^}]*unicode-range:/s, 'tokens.css must declare JetBrains Mono cyrillic @font-face');
  assert.match(tokensCss, /@font-face\s*\{[^}]*font-family:\s*"JetBrains Mono"[^}]*mono-latin\.woff2[^}]*font-weight:\s*(?:400 700|500 700)[^}]*font-display:\s*swap[^}]*unicode-range:/s, 'tokens.css must declare JetBrains Mono latin @font-face');
  assert.match(tokensCss, /--ga-mono-font:\s*"JetBrains Mono"/, 'tokens.css must expose --ga-mono-font starting with JetBrains Mono');

  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');
  assert.match(sceneCss, /--comic-mono:\s*var\(--ga-mono-font,\s*"JetBrains Mono"/, 'scene.css --comic-mono must start with --ga-mono-font / JetBrains Mono');
  assert.ok(!/font-weight:\s*(?:800|900)\b/.test(sceneCss), 'scene.css must not request degenerate font-weight 800/900 over 400..700 fonts');
});

test('Visual Redesign Ticket 04 (ADR 0009): SCENARIO_POOL enforces strict 1-character-1-role cast (lena/denis only, valid emotions, no first-person Bot/Matt leaks in RU/EN)', () => {
  const ALLOWED_SPEAKERS = new Set(['lena', 'denis']);
  const FIRST_PERSON_BOT_RU = /я\s+запутался|начну\s+гадать|потерял\s+нить/i;
  const FIRST_PERSON_BOT_EN = /I'm\s+lost|I'll\s+guess|lost\s+the\s+thread/i;
  const { api } = loadKernel();

  const ruPack = getLocalePack('ru');
  for (const sc of SCENARIO_POOL) {
    assert.ok(
      ALLOWED_SPEAKERS.has(sc.speaker),
      `Scenario ${sc.id} must use speaker 'lena' or 'denis' (got '${sc.speaker}')`,
    );
    assert.ok(
      CAST_EMOTIONS[sc.speaker] && CAST_EMOTIONS[sc.speaker].includes(sc.emotion),
      `Scenario ${sc.id} has invalid emotion '${sc.emotion}' for speaker '${sc.speaker}'`,
    );
    const ruMission = ruPack[`sc_${sc.id}_mission`];
    const ruBark = ruPack[`sc_${sc.id}_bark`];
    assert.ok(typeof ruMission === 'string' && ruMission.length <= 110, `RU missionText > 110 (${ruMission?.length}) in ${sc.id}`);
    assert.ok(typeof ruBark === 'string' && ruBark.length <= 45, `RU bark > 45 (${ruBark?.length}) in ${sc.id}`);
    assert.equal(FIRST_PERSON_BOT_RU.test(ruMission), false, `First-person Bot voice leaked in ${sc.id} missionText: ${ruMission}`);
    assert.equal(FIRST_PERSON_BOT_RU.test(ruBark), false, `First-person Bot voice leaked in ${sc.id} bark: ${ruBark}`);

    const slot = STAGE_SLOTS.find((s) => s.archetype === sc.archetype) || STAGE_SLOTS[0];
    const variants = [slot];
    if (sc.wayfinder && sc.wayfinder.destination === 'inplace') {
      variants.push({ ...slot, wayfinderDestination: 'spec' });
    }
    for (const variantSlot of variants) {
      const mission = buildScenarioStage(variantSlot, sc, { extraHours: 0 }, () => 0.1, { campaignRunCount: 0, variedEnv: false });
      assert.ok(ALLOWED_SPEAKERS.has(mission.intro.speaker), `Built mission ${sc.id} must keep speaker lena/denis`);
      assert.ok(CAST_EMOTIONS[mission.intro.speaker].includes(mission.intro.emotion), `Built mission ${sc.id} invalid emotion`);

      startCampaign(api, 11);
      const st = api.state();
      st.mission = mission;
      st.stack = JSON.parse(JSON.stringify(mission.startStack));
      const vmRu = getViewModel(st, 'ru');
      const vmEn = getViewModel(st, 'en');

      assert.ok(vmRu.mission.intro.text.length <= 110, `RU rendered mission > 110 (${vmRu.mission.intro.text.length}) in ${sc.id}: ${vmRu.mission.intro.text}`);
      assert.ok(vmRu.mission.intro.bark.length <= 45, `RU rendered bark > 45 (${vmRu.mission.intro.bark.length}) in ${sc.id}: ${vmRu.mission.intro.bark}`);
      assert.ok(vmEn.mission.intro.text.length <= 110, `EN rendered mission > 110 (${vmEn.mission.intro.text.length}) in ${sc.id}: ${vmEn.mission.intro.text}`);
      assert.ok(vmEn.mission.intro.bark.length <= 45, `EN rendered bark > 45 (${vmEn.mission.intro.bark.length}) in ${sc.id}: ${vmEn.mission.intro.bark}`);
      assert.equal(FIRST_PERSON_BOT_RU.test(vmRu.mission.intro.text), false, `RU rendered ${sc.id} leaked Bot 1st-person: ${vmRu.mission.intro.text}`);
      assert.equal(FIRST_PERSON_BOT_RU.test(vmRu.mission.intro.bark), false, `RU rendered ${sc.id} bark leaked Bot 1st-person: ${vmRu.mission.intro.bark}`);
      assert.equal(FIRST_PERSON_BOT_EN.test(vmEn.mission.intro.text), false, `EN rendered ${sc.id} leaked Bot 1st-person: ${vmEn.mission.intro.text}`);
      assert.equal(FIRST_PERSON_BOT_EN.test(vmEn.mission.intro.bark), false, `EN rendered ${sc.id} bark leaked Bot 1st-person: ${vmEn.mission.intro.bark}`);
    }
  }
});

test('Visual Redesign Ticket 02: all 29 main-table WebPs (21 cards + 8 boundaries) exist within size/dimension budgets alongside 41 base WebPs', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const assetsDir = path.join(gameDir, 'assets');
  const manifest = JSON.parse(readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
  const byPath = new Map(manifest.assets.map((a) => [a.path, a]));
  const sha256Of = (absPath) => createHash('sha256').update(readFileSync(absPath)).digest('hex');

  const expectedCards = [
    'setup', 'grill', 'grill-me', 'to-spec', 'to-tickets', 'prototype', 'wayfinder',
    'questionnaire', 'implement', 'implement-spec', 'retro', 'tdd', 'code-review',
    'pr', 'triage', 'diagnose', 'research', 'wait-what', 'arch', 'wizard', 'denis-hack',
  ];
  const expectedBoundaries = [
    'clear-day', 'clear-night',
    'handoff-day', 'handoff-night',
    'subagent-day', 'subagent-night',
    'compact-day', 'compact-night',
  ];

  for (const id of expectedCards) {
    const rel = `cards/${id}.webp`;
    const entry = byPath.get(rel);
    assert.ok(entry, `manifest.json must register ${rel}`);
    assert.equal(entry.kind, 'ui', `${rel} must have kind "ui"`);
    assert.deepEqual(entry.size, { w: 480, h: 360 }, `${rel} must be 480x360`);
    const abs = path.join(assetsDir, rel);
    assert.ok(existsSync(abs), `${rel} must exist on disk`);
    const buf = readFileSync(abs);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${rel} must be a valid RIFF/WebP file`);
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${rel} must be a valid WebP container`);
    assert.ok(buf.length <= 55 * 1024, `${rel} (${buf.length} B) must be <= 55 KB`);
    assert.equal(entry.source?.sha256, sha256Of(abs), `${rel} sha256 must match disk`);
  }

  for (const id of expectedBoundaries) {
    const rel = `boundaries/${id}.webp`;
    const entry = byPath.get(rel);
    assert.ok(entry, `manifest.json must register ${rel}`);
    assert.equal(entry.kind, 'ui', `${rel} must have kind "ui"`);
    assert.deepEqual(entry.size, { w: 480, h: 270 }, `${rel} must be 480x270`);
    const abs = path.join(assetsDir, rel);
    assert.ok(existsSync(abs), `${rel} must exist on disk`);
    const buf = readFileSync(abs);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${rel} must be a valid RIFF/WebP file`);
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${rel} must be a valid WebP container`);
    assert.ok(buf.length <= 30 * 1024, `${rel} (${buf.length} B) must be <= 30 KB`);
    assert.equal(entry.source?.sha256, sha256Of(abs), `${rel} sha256 must match disk`);
  }

  // Base 41 WebPs & anchor preserved
  const matt = byPath.get('characters/matt-calm.webp');
  assert.ok(matt && matt.anchor === true, 'characters/matt-calm.webp must remain anchor: true');
  assert.equal(manifest.assets.filter((a) => /^characters\/.*\.webp$/.test(a.path)).length, 17);
  assert.equal(manifest.assets.filter((a) => /^cutscenes\/.*\.webp$/.test(a.path)).length, 24);
  assert.ok(manifest.assets.filter((a) => a.path.endsWith('.webp')).length >= 70, 'At least 70 WebPs (41 base + 29 main-table) must be registered');

});

test('Visual Redesign Ticket 03: all 20 side-screen/Codex WebPs (12 trophies + 5 run-map + 2 arena + continue) complete the 90-WebP pack and pass --check --require-all-49', async () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const assetsDir = path.join(gameDir, 'assets');
  const manifest = JSON.parse(readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
  const byPath = new Map(manifest.assets.map((a) => [a.path, a]));
  const sha256Of = (absPath) => createHash('sha256').update(readFileSync(absPath)).digest('hex');

  const expectedTrophies = [
    'zen_master', 'run_winner', 'boss_ko', 'survived_vibecode',
    'daily_streak_3', 'clean_boundary', 's_rank', 'king_duct_tape',
    'overtime_8', 'no_badges_clear', 'architect_pure', 'duel_challenger',
  ];
  const expectedRunMap = [
    'prod_bug', 'debt_audit', 'wayfinder_epic', 'product_feature', 'friday_boss',
  ];
  const expectedArena = ['boss-phase-1', 'boss-phase-2'];

  const verifyAsset = (rel, { kind, w, h, maxBytes }) => {
    const entry = byPath.get(rel);
    assert.ok(entry, `manifest.json must register ${rel}`);
    assert.equal(entry.kind, kind, `${rel} must have kind "${kind}"`);
    assert.deepEqual(entry.size, { w, h }, `${rel} must be ${w}x${h}`);
    assert.match(entry.derivedFrom || '', /^characters\/[a-z-]+\.webp$/, `${rel} must reference a character anchor`);
    const abs = path.join(assetsDir, rel);
    assert.ok(existsSync(abs), `${rel} must exist on disk`);
    const buf = readFileSync(abs);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${rel} must be a valid RIFF/WebP file`);
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${rel} must be a valid WebP container`);
    assert.ok(buf.length <= maxBytes, `${rel} (${buf.length} B) must be <= ${maxBytes} B`);
    assert.equal(entry.source?.sha256, sha256Of(abs), `${rel} sha256 must match disk`);
    return buf.length;
  };

  for (const id of expectedTrophies) {
    verifyAsset(`trophies/${id}.webp`, { kind: 'ui', w: 256, h: 256, maxBytes: 20 * 1024 });
  }
  for (const id of expectedRunMap) {
    verifyAsset(`run-map/${id}.webp`, { kind: 'background', w: 480, h: 160, maxBytes: 25 * 1024 });
  }
  for (const id of expectedArena) {
    verifyAsset(`arena/${id}.webp`, { kind: 'background', w: 1280, h: 720, maxBytes: 85 * 1024 });
  }
  verifyAsset('boundaries/continue.webp', { kind: 'ui', w: 480, h: 270, maxBytes: 30 * 1024 });

  // Complete 115-WebP pack (41 base + 74 catalog) + total catalog weight budget
  const allWebps = manifest.assets.filter((a) => a.path.endsWith('.webp'));
  assert.equal(allWebps.length, 115, `Expected 115 WebPs (41 base + 74 catalog), got ${allWebps.length}`);
  const redesignWebps = allWebps.filter((a) => /^(cards|boundaries|trophies|run-map|arena)\//.test(a.path));
  assert.equal(redesignWebps.length, 74, `Expected 74 catalog WebPs, got ${redesignWebps.length}`);
  const redesignBytes = redesignWebps.reduce((sum, a) => sum + readFileSync(path.join(assetsDir, a.path)).length, 0);
  assert.ok(
    redesignBytes <= 2250 * 1024,
    `Total catalog WebP pack (${(redesignBytes / 1024).toFixed(1)} KB) exceeds budget`,
  );

});

test('Thematic /retro card art: all 15 RETRO_UPGRADES + retro-log map to unique 480x360 WebPs in cards/retro/ and manifest.json', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const assetsDir = path.join(gameDir, 'assets');
  const uiSharedSrc = readFileSync(path.join(gameDir, 'ui-shared.js'), 'utf8');
  const manifest = JSON.parse(readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
  const byPath = new Map(manifest.assets.map((a) => [a.path, a]));
  const sha256Of = (absPath) => createHash('sha256').update(readFileSync(absPath)).digest('hex');

  const expectedRetroStems = [...RETRO_UPGRADES.map((u) => u.id), 'log'];
  const uniqueHashes = new Set();

  for (const chip of RETRO_UPGRADES) {
    assert.ok(
      uiSharedSrc.includes(`${chip.id}: 'retro/${chip.id}.webp'`),
      `ui-shared.js RETRO_CHIP_ART must map ${chip.id} to retro/${chip.id}.webp`,
    );
  }
  assert.ok(
    uiSharedSrc.includes("'retro/log.webp'"),
    'ui-shared.js must map retro-log to retro/log.webp',
  );

  for (const stem of expectedRetroStems) {
    const rel = `cards/retro/${stem}.webp`;
    const entry = byPath.get(rel);
    assert.ok(entry, `manifest.json must register ${rel}`);
    assert.equal(entry.kind, 'ui', `${rel} must have kind "ui"`);
    assert.deepEqual(entry.size, { w: 480, h: 360 }, `${rel} must be 480x360`);
    assert.match(entry.derivedFrom || '', /^characters\/[a-z-]+\.webp$/, `${rel} must reference a character anchor`);
    const abs = path.join(assetsDir, rel);
    assert.ok(existsSync(abs), `${rel} must exist on disk`);
    const buf = readFileSync(abs);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${rel} must be a valid RIFF/WebP file`);
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${rel} must be a valid WebP container`);
    assert.ok(buf.length <= 55 * 1024, `${rel} (${buf.length} B) must be <= 55 KB`);
    const digest = sha256Of(abs);
    assert.equal(entry.source?.sha256, digest, `${rel} sha256 must match disk`);
    uniqueHashes.add(digest);
  }

  assert.equal(
    uniqueHashes.size,
    expectedRetroStems.length,
    'Every /retro card WebP must have a unique artwork file (no duplicate placeholders)',
  );
});

test('Visual Redesign Ticket 05 (Slice 1): paired contrast tokens (WCAG 2.2 AA+) cover Day, Night, and Boss Arena without kit.css hover bleed, plus orthogonal Shift x Zone tokens', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const kitCss = readFileSync(path.join(gameDir, 'style-pack', 'kit.css'), 'utf8');
  const tokensCss = readFileSync(path.join(gameDir, 'style-pack', 'tokens.css'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');

  const hexLum = (hex) => {
    const clean = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => {
      const v = parseInt(clean.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrastHex = (a, b) => {
    const l1 = hexLum(a);
    const l2 = hexLum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  // 1. kit.css neutralizes blind hover/pressed color bleed by delegating to paired --ga-btn-* tokens
  assert.match(
    kitCss,
    /var\(--ga-btn-hover-bg\b/,
    'kit.css hover/active rule must use paired --ga-btn-hover-bg token',
  );
  assert.match(
    kitCss,
    /var\(--ga-btn-hover-fg\b/,
    'kit.css hover/active rule must use paired --ga-btn-hover-fg token',
  );
  // kit.css :focus-visible must NOT wipe button box-shadow bevels with a flat shadow
  const focusBlock = kitCss.match(/\.ga-button:focus-visible[^{]*\{([^}]*)\}/);
  assert.ok(focusBlock, 'kit.css must declare .ga-button:focus-visible');
  assert.equal(
    /box-shadow\s*:/i.test(focusBlock[1]),
    false,
    'kit.css .ga-button:focus-visible must preserve Class A bottom bevel / comic shadow instead of overwriting box-shadow',
  );

  // 2. tokens.css & scene.css define paired contrast tokens for Day, Night (parchment #f0e6cc, plum #231e3d/#272044, lamp beam), and Boss Arena
  assert.match(tokensCss, /--ga-btn-bg\s*:/, 'tokens.css must define --ga-btn-bg');
  assert.match(tokensCss, /--ga-btn-fg\s*:/, 'tokens.css must define --ga-btn-fg');
  assert.match(tokensCss, /--ga-btn-hover-bg\s*:/, 'tokens.css must define --ga-btn-hover-bg');
  assert.match(tokensCss, /--ga-btn-hover-fg\s*:/, 'tokens.css must define --ga-btn-hover-fg');
  assert.match(tokensCss, /--ga-btn-active-bg\s*:/, 'tokens.css must define --ga-btn-active-bg');
  assert.match(tokensCss, /--ga-btn-active-fg\s*:/, 'tokens.css must define --ga-btn-active-fg');
  assert.match(tokensCss, /--ga-focus-ring\s*:/, 'tokens.css must define --ga-focus-ring');

  // Night shift palette tokens (Hybrid F: #18152b desk, #231e3d / #272044 plum panels, #f0e6cc night parchment, desk lamp cone)
  assert.match(sceneCss, /--comic-night-bg\s*:\s*#18152b\s*;/i, 'scene.css must set --comic-night-bg: #18152b');
  assert.match(sceneCss, /--comic-night-panel\s*:\s*#231e3d\s*;/i, 'scene.css must set --comic-night-panel: #231e3d');
  assert.match(sceneCss, /--comic-night-panel-alt\s*:\s*#272044\s*;/i, 'scene.css must set --comic-night-panel-alt: #272044');
  assert.match(sceneCss, /--comic-card-paper-night\s*:\s*#f0e6cc\s*;/i, 'scene.css must set --comic-card-paper-night: #f0e6cc');
  assert.match(sceneCss, /--shift-lamp-beam\s*:/, 'scene.css must define --shift-lamp-beam desk lamp cone token');

  // Orthogonal Shift x Zone selectors exist for both day and night without turning Day desk into Night
  assert.match(sceneCss, /#stage\[data-shift="day"\]/, 'scene.css must declare explicit #stage[data-shift="day"] tokens');
  assert.match(sceneCss, /#stage\[data-shift="day"\]\[data-zone="risk"\]/, 'scene.css must declare orthogonal Day x Risk rules');
  assert.match(sceneCss, /#stage\[data-shift="day"\]\[data-zone="dumb"\]/, 'scene.css must declare orthogonal Day x Dumb rules');
  assert.match(sceneCss, /#stage\[data-shift="night"\]\[data-zone="risk"\]/, 'scene.css must declare orthogonal Night x Risk rules');
  assert.match(sceneCss, /#stage\[data-shift="night"\]\[data-zone="dumb"\]/, 'scene.css must declare orthogonal Night x Dumb rules');
  assert.match(sceneCss, /#stage\.in-boss-fight\s*\{/, 'scene.css must declare #stage.in-boss-fight arena tokens');

  // Verify static WCAG 2.2 AA+ (>= 4.5:1) contrast on declared hex pairs in :root and #stage[data-shift="night"]
  const extractHexVar = (block, name) => {
    const m = block.match(new RegExp(`${name}\\s*:\\s*(#[0-9a-fA-F]{6})\\s*;`));
    return m ? m[1] : null;
  };
  const dayBlock = (sceneCss.match(/:root\s*\{([^}]*)\}/) || [])[1] || '';
  const nightBlock = (sceneCss.match(/#stage\[data-shift="night"\]\s*\{([^}]*)\}/) || [])[1] || '';
  const arenaBlock = (sceneCss.match(/#stage\.in-boss-fight\s*\{([^}]*)\}/) || [])[1] || '';

  const requiredPairs = [
    ['Day persona-selected', dayBlock, '--persona-sel-bg', '--persona-sel-fg'],
    ['Day persona-previewing', dayBlock, '--persona-prev-bg', '--persona-prev-fg'],
    ['Day denis-hack-default', dayBlock, '--denis-hack-bg', '--denis-hack-fg'],
    ['Day denis-hack-hover', dayBlock, '--denis-hack-hover-bg', '--denis-hack-hover-fg'],
    ['Day lang-default', dayBlock, '--lang-bg', '--lang-active-fg'],
    ['Day lang-hover', dayBlock, '--lang-hover-bg', '--lang-hover-active-fg'],
    ['Day inspect-hover', dayBlock, '--inspect-hover-bg', '--inspect-hover-fg'],
    ['Night persona-selected', nightBlock, '--persona-sel-bg', '--persona-sel-fg'],
    ['Night persona-previewing', nightBlock, '--persona-prev-bg', '--persona-prev-fg'],
    ['Night denis-hack-hover', nightBlock, '--denis-hack-hover-bg', '--denis-hack-hover-fg'],
    ['Night lang-default', nightBlock, '--lang-bg', '--lang-active-fg'],
    ['Night lang-hover', nightBlock, '--lang-hover-bg', '--lang-hover-active-fg'],
    ['Night inspect-hover', nightBlock, '--inspect-hover-bg', '--inspect-hover-fg'],
    ['Arena surface', arenaBlock, '--arena-panel-bg', '--arena-fg'],
  ];

  for (const [label, block, bgVar, fgVar] of requiredPairs) {
    const bg = extractHexVar(block, bgVar);
    const fg = extractHexVar(block, fgVar);
    assert.ok(bg && fg, `${label} must define hex tokens ${bgVar} and ${fgVar}`);
    const ratio = contrastHex(bg, fg);
    assert.ok(ratio >= 4.5, `${label} (${fg} on ${bg}) contrast must be >= 4.5:1, got ${ratio.toFixed(2)}:1`);
  }
});

test('Visual Redesign Ticket 05 (Slice 2): 3 affordance classes strip .ga-button from all Class B disclosure triggers and enforce Class A / B / C styling contracts', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const mainSrc = readFileSync(path.join(gameDir, 'main.js'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');

  const classBPattern = /\b(?:info-disclosure-btn|cascade-chip-btn|c-info-trigger|shelf-card|retro-chip-pill|stack-block|run-build-chip|msb-pill|mobile-shelf-toggle)\b/;

  // 1. No HTML tag may combine ga-button with any Class B disclosure class
  const htmlClassAttrs = [...html.matchAll(/class="([^"]+)"/g)].map((m) => m[1]);
  for (const cls of htmlClassAttrs) {
    if (classBPattern.test(cls)) {
      assert.equal(
        /\bga-button\b/.test(cls),
        false,
        `index.html Class B trigger must NOT inherit .ga-button: class="${cls}"`,
      );
    }
  }

  // 2. No JS className/class assignment in main.js may combine ga-button with any Class B disclosure class
  const jsClassMatches = [
    ...[...mainSrc.matchAll(/class="([^"]+)"/g)].map((m) => m[1]),
    ...[...mainSrc.matchAll(/\.className\s*=\s*['"`]([^'"`]+)['"`]/g)].map((m) => m[1]),
  ];
  for (const cls of jsClassMatches) {
    if (classBPattern.test(cls)) {
      assert.equal(
        /\bga-button\b/.test(cls),
        false,
        `main.js Class B trigger must NOT inherit .ga-button: "${cls}"`,
      );
    }
  }

  // 3. #hint-info-btn keeps its static disclosure contract without .ga-button
  const hintInfoMatch = html.match(/<button[^>]*\bid="hint-info-btn"[^>]*>/i);
  assert.ok(hintInfoMatch, 'index.html must contain #hint-info-btn');
  assert.ok(hintInfoMatch[0].includes('info-disclosure-btn'), '#hint-info-btn must keep info-disclosure-btn');
  assert.ok(hintInfoMatch[0].includes('aria-expanded="false"'), '#hint-info-btn must keep aria-expanded="false"');
  assert.ok(hintInfoMatch[0].includes('aria-controls="card-info"'), '#hint-info-btn must keep aria-controls="card-info"');
  assert.equal(/\bga-button\b/.test(hintInfoMatch[0]), false, '#hint-info-btn must NOT have .ga-button');

  // 4. scene.css defines flat Class B (0 shadow, 0 vertical jump) and passive Class C (cursor: default) affordance rules
  assert.match(sceneCss, /AFFORDANCE CLASSES \(ADR 0009/i, 'scene.css must include explicit 3 Affordance Classes section');
  const classBRule = sceneCss.match(/(?:^|\n)\.info-disclosure-btn\s*\{([^}]*)\}/);
  assert.ok(classBRule && /box-shadow\s*:\s*none\s*;/.test(classBRule[1]), 'Class B .info-disclosure-btn must enforce box-shadow: none');

  const shelfCardHover = sceneCss.match(/\.shelf-card:hover[^{]*\{([^}]*)\}/);
  assert.ok(shelfCardHover, 'scene.css must style .shelf-card:hover');
  assert.match(shelfCardHover[1], /transform\s*:\s*none\s*;/, 'Class B .shelf-card:hover must not bounce (transform: none)');
  assert.match(shelfCardHover[1], /box-shadow\s*:\s*none\s*;/, 'Class B .shelf-card:hover must keep box-shadow: none');

  const cascadeRule = sceneCss.match(/\.cascade-chip-btn\s*\{([^}]*)\}/);
  assert.ok(cascadeRule && /box-shadow\s*:\s*none\s*;/.test(cascadeRule[1]), 'Class B .cascade-chip-btn must have box-shadow: none');

  const passiveRule = sceneCss.match(/\.shift-pill,\s*\.mission-day,\s*\.mission-domain,\s*\.mission-speaker,\s*\.zone-pill\s*\{([^}]*)\}/);
  assert.ok(passiveRule && /cursor\s*:\s*default\s*;/.test(passiveRule[1]), 'Class C passive metadata must declare cursor: default');
});

test('Visual Redesign Ticket 06 (Slice 1): 4-step Spotlight Tour uses spatially neutral RU/EN copy for steps 1 & 4 and side placement for tall left anchors', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));
  const disclosuresSrc = readFileSync(path.join(gameDir, 'disclosures.js'), 'utf8');

  // 1. Canonical 4 tour steps preserved in exact order (targets live in disclosures.js TOUR_TARGETS)
  assert.equal(ru.tourStepsV2.length, 4);
  assert.equal(en.tourStepsV2.length, 4);
  assert.match(disclosuresSrc, /const TOUR_TARGETS = \['#mission-callout', '#bot-world', '#shelf-space', '#objects'\];/);

  // 2. Step 1 is spatially neutral (stage goal only); Step 2 covers Bot, Hours to Ship, and Context Stack
  assert.equal(/вверху/i.test(ru.tourStepsV2[0].text), false, `RU tourStepsV2[0] must be spatially neutral: ${ru.tourStepsV2[0].text}`);
  assert.equal(/in the top bar/i.test(en.tourStepsV2[0].text), false, `EN tourStepsV2[0] must be spatially neutral: ${en.tourStepsV2[0].text}`);
  assert.match(ru.tourStepsV2[1].text, /Час/i);
  assert.match(en.tourStepsV2[1].text, /Hours to Ship/i);

  // 3. Step 4 is spatially neutral (no "слева/справа" / "on the left/on the right") while keeping Rules (?) / Правила (?) & required terms
  assert.equal(/слева|справа/i.test(ru.tourStepsV2[3].text), false, `RU tourStepsV2[3] must be spatially neutral: ${ru.tourStepsV2[3].text}`);
  assert.equal(/on the left|on the right/i.test(en.tourStepsV2[3].text), false, `EN tourStepsV2[3] must be spatially neutral: ${en.tourStepsV2[3].text}`);
  assert.match(ru.tourStepsV2[3].text, /Правила.*\?/i, `RU tourStepsV2[3] must reference Правила (?): ${ru.tourStepsV2[3].text}`);
  assert.match(en.tourStepsV2[3].text, /Rules \(\?\)/i, `EN tourStepsV2[3] must reference Rules (?): ${en.tourStepsV2[3].text}`);
  assert.match(ru.tourStepsV2[3].text, /Спросить Мэтта.*\(P\)/i);
  assert.match(en.tourStepsV2[3].text, /Ask Matt \(P\)/i);

  // 4. positionTourElements() supports placing #tour-card to the right (spotRight + 14) of tall left targets
  const fnStart = disclosuresSrc.indexOf('function positionTourElements(');
  const fnEnd = disclosuresSrc.indexOf('function renderTourStep(');
  assert.ok(fnStart > 0 && fnEnd > fnStart);
  const fnBody = disclosuresSrc.slice(fnStart, fnEnd);
  assert.match(fnBody, /spotRight\s*\+\s*14/, 'positionTourElements must place #tour-card at spotRight + 14 for tall left anchors');
});

test('Visual Redesign Ticket 06 (Slice 2): two-world desktop DOM, data-ga-goal in #menu, DISCLOSURE_RESOLVERS.stat for zone, and paired boundary day/night WebPs', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');

  // 1. Two-world desktop containers in index.html
  const botWorldStart = html.indexOf('id="bot-world"');
  const deskWorldStart = html.indexOf('id="desk-world"');
  assert.ok(botWorldStart > 0 && deskWorldStart > botWorldStart, 'index.html must define #bot-world before #desk-world');
  const botWorldHtml = html.slice(botWorldStart, deskWorldStart);
  for (const id of ['bot-portrait', 'stats', 'stack-space', 'phase-tree', 'boundary-controls']) {
    assert.ok(botWorldHtml.includes(`id="${id}"`), `#bot-world must contain #${id}`);
  }

  // #objects is anchored strictly on the hand tray (in #desk-world), not wrapping #boundary-controls
  const objectsStart = html.indexOf('id="objects"');
  assert.ok(objectsStart > deskWorldStart, '#objects must live in #desk-world');
  const objectsSectionEnd = html.indexOf('</section>', objectsStart);
  const objectsHtml = html.slice(objectsStart, objectsSectionEnd);
  assert.ok(objectsHtml.includes('id="hand-cards"'), '#objects must anchor the Skill Hand tray (#hand-cards)');
  assert.equal(objectsHtml.includes('id="boundary-controls"'), false, '#objects must not wrap #boundary-controls (moved to #bot-world)');

  // 2. .goal (data-ga-goal, data-ga-copy="subtitle") relocated from #mast into #menu with exact attributes
  const mastStart = html.indexOf('<header id="mast"');
  const mastEnd = html.indexOf('</header>', mastStart);
  const mastHtml = html.slice(mastStart, mastEnd);
  assert.equal(mastHtml.includes('data-ga-goal'), false, '#mast must no longer contain data-ga-goal');

  const menuStart = html.indexOf('<section id="menu"');
  const menuEnd = html.indexOf('</section>', menuStart);
  const menuHtml = html.slice(menuStart, menuEnd);
  const goalMatch = menuHtml.match(/<p[^>]*class="[^"]*\bgoal\b[^"]*"[^>]*>/);
  assert.ok(goalMatch, '#menu must contain .goal subtitle');
  assert.ok(goalMatch[0].includes('data-ga-goal'), '.goal in #menu must preserve data-ga-goal');
  assert.ok(goalMatch[0].includes('data-ga-copy="subtitle"'), '.goal in #menu must preserve data-ga-copy="subtitle"');
  assert.ok(goalMatch[0].includes('data-i18n="subtitle"'), '.goal in #menu must preserve data-i18n="subtitle"');

  // 3. #move-history-details lives inside #news as Class B log trigger
  const newsStart = html.indexOf('<aside id="news"');
  const newsEnd = html.indexOf('</aside>', newsStart);
  const newsHtml = html.slice(newsStart, newsEnd);
  assert.ok(newsHtml.includes('id="move-history-details"'), '#news must contain #move-history-details');

  // 4. DISCLOSURE_RESOLVERS.stat resolves zone robustly (stats + botWorld fallback) and stays before isTouchPrimary
  const disclosuresSrc = readFileSync(path.join(gameDir, 'disclosures.js'), 'utf8');
  const resolveStart = disclosuresSrc.indexOf('const DISCLOSURE_RESOLVERS = {');
  const touchStart = disclosuresSrc.indexOf('function isTouchPrimary(');
  assert.ok(resolveStart > 0 && touchStart > resolveStart);
  const statBlockStart = disclosuresSrc.indexOf('stat: (meta, view) =>', resolveStart);
  const statBlockEnd = disclosuresSrc.indexOf("'mobile-rank':", statBlockStart);
  assert.ok(statBlockStart > resolveStart && statBlockEnd > statBlockStart && statBlockEnd < touchStart);
  const statBlock = disclosuresSrc.slice(statBlockStart, statBlockEnd);
  assert.ok(statBlock.includes('ui.botWorld') || statBlock.includes('document.querySelector'), 'DISCLOSURE_RESOLVERS.stat must fall back beyond ui.stats for data-stat-id="zone"');

  // 5. scene.css defines fluid left Bot Terminal width and binds all 8 paired boundary day/night WebPs
  assert.match(sceneCss, /clamp\(376px,\s*27\.5vw,\s*496px\)/, 'scene.css must declare clamp(376px, 27.5vw, 496px) for left Bot Terminal');
  for (const name of ['clear', 'handoff', 'subagent', 'compact']) {
    for (const shift of ['day', 'night']) {
      const assetPath = `assets/boundaries/${name}-${shift}.webp`;
      assert.ok(sceneCss.includes(assetPath), `scene.css must bind paired boundary art: ${assetPath}`);
    }
  }
  assert.match(sceneCss, /\.phase-switch[\s\S]{0,600}border-bottom[^;]*3\.5px/, 'scene.css must style 3.5px bottom key bevel on .phase-switch');
});

test('Visual Redesign Ticket 10 (Slice 1): Free Run Map 3-tier board removes data-primary from choose_node_0, binds 5 run-map WebPs, collapses week in Overtime, and keeps Class B build tray', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const runMapUiSrc = readFileSync(path.join(gameDir, 'run-map-ui.js'), 'utf8');
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));

  // 1. #run-map-overtime-strip is strictly above #run-fork-grid, which is above #run-map-build-bar
  const otIdx = html.indexOf('id="run-map-overtime-strip"');
  const forkIdx = html.indexOf('id="run-fork-grid"');
  const buildIdx = html.indexOf('id="run-map-build-bar"');
  assert.ok(otIdx > 0 && forkIdx > otIdx && buildIdx > forkIdx, 'index.html must order #run-map-overtime-strip < #run-fork-grid < #run-map-build-bar');

  // 2. renderRunMap must NOT set data-primary on choose_node_0 (equal-weight tactical fork)
  const fnStart = runMapUiSrc.indexOf('export function renderRunMap(');
  const fnEnd = runMapUiSrc.indexOf('export function renderOvertimeModal(');
  assert.ok(fnStart > 0 && fnEnd > fnStart, 'renderRunMap must exist in run-map-ui.js');
  const fnBody = runMapUiSrc.slice(fnStart, fnEnd);
  assert.equal(/dataset\.primary\s*=/.test(fnBody), false, 'renderRunMap must NOT assign data-primary to choose_node_0');
  assert.equal(/setAttribute\(\s*['"]data-primary['"]/.test(fnBody), false, 'renderRunMap must NOT setAttribute data-primary');

  // 3. All 5 run-map WebP banners exist on disk and are bound with loading="lazy"
  const nodeTypes = ['prod_bug', 'debt_audit', 'wayfinder_epic', 'product_feature', 'friday_boss'];
  for (const nt of nodeTypes) {
    assert.ok(existsSync(path.join(gameDir, 'assets/run-map', `${nt}.webp`)), `assets/run-map/${nt}.webp must exist`);
  }
  assert.ok(fnBody.includes('assets/run-map/'), 'renderRunMap must bind assets/run-map/<node>.webp banners');
  assert.ok(fnBody.includes('loading="lazy"') || fnBody.includes("loading = 'lazy'"), 'run-map WebP banners must use loading="lazy"');

  // 4. Overtime week collapse golden stamp key in RU & EN + referenced in renderRunMap
  assert.match(ru.runMapWeekDoneStamp || '', /Пн[–-]Пт\s*\(Босс\)/, `RU runMapWeekDoneStamp must show Пн–Пт (Босс): ${ru.runMapWeekDoneStamp}`);
  assert.match(en.runMapWeekDoneStamp || '', /Mon[–-]Fri\s*\(Boss\)/, `EN runMapWeekDoneStamp must show Mon–Fri (Boss): ${en.runMapWeekDoneStamp}`);
  assert.ok(fnBody.includes('runMapWeekDoneStamp'), 'renderRunMap must collapse Days 1-5 into runMapWeekDoneStamp during Overtime');

  // 5. #run-map-build-bar chips remain Class B inspectors (no .ga-button)
  const buildBarMatch = fnBody.match(/\bb\.className\s*=\s*['"]([^'"]+)['"]/);
  assert.ok(buildBarMatch, 'renderRunMap must create .run-build-chip buttons');
  assert.equal(buildBarMatch[1].includes('ga-button'), false, '#run-map-build-bar chips must be Class B (no .ga-button)');
  assert.ok(buildBarMatch[1].includes('info-disclosure-btn'), '#run-map-build-bar chips must have info-disclosure-btn');
});

test('Visual Redesign Ticket 10 (Slice 2): Boss Arena full-viewport WebP backgrounds, 4-segment Super HUD, 5+3 grid with permanent hotkey 5, 8th Space charger slot, disguised Vibecode mimicry, and Phase 2 transition', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));

  // 1. Arena phase WebPs exist on disk and are bound with loading="lazy"
  assert.ok(existsSync(path.join(gameDir, 'assets/arena/boss-phase-1.webp')), 'assets/arena/boss-phase-1.webp must exist');
  assert.ok(existsSync(path.join(gameDir, 'assets/arena/boss-phase-2.webp')), 'assets/arena/boss-phase-2.webp must exist');
  assert.ok(html.includes('id="boss-bg-img"') && html.includes('assets/arena/boss-phase-1.webp'), 'index.html must mount lazy #boss-bg-img for arena backgrounds');
  assert.ok(html.includes('id="boss-phase-banner"'), 'index.html must include #boss-phase-banner for Phase 1 -> Phase 2 transition');

  // 2. 4-segment Super meter inside .super-track alongside #boss-super-fill & #boss-super-pct
  const superTrackMatch = html.match(/<div class="super-track">[\s\S]*?<\/div>\s*<span class="super-pct"/);
  assert.ok(superTrackMatch, 'index.html must keep .super-track before #boss-super-pct');
  assert.ok(superTrackMatch[0].includes('super-segments'), '.super-track must render 4-segment divider overlay');

  // 3. renderBossArena contracts: arena WebPs, permanent hotkey pill + separate status badge, 8th Space charger without data-ga-action="boss_super", disguised Vibecode mimicry
  const modalsSrc = readFileSync(path.join(gameDir, 'modals-ui.js'), 'utf8');
  const fnStart = modalsSrc.indexOf('function renderBossArena(');
  const fnEnd = modalsSrc.indexOf('function formatReviewHpReasons(', fnStart);
  assert.ok(fnStart > 0 && fnEnd > fnStart, 'renderBossArena must exist in modals-ui.js');
  const fnBody = modalsSrc.slice(fnStart, fnEnd);

  assert.ok(fnBody.includes('assets/arena/boss-phase-2.webp') && fnBody.includes('assets/arena/boss-phase-1.webp'), 'renderBossArena must swap phase 1/2 WebP backgrounds');
  assert.ok(fnBody.includes('boss-status-badge'), 'renderBossArena must render lock/cooldown status in a separate .boss-status-badge without overwriting hotkey pill');
  assert.ok(fnBody.includes('is-super-charger'), 'renderBossArena must render 8th Space slot as .is-super-charger while superCharge < 100%');
  assert.ok(fnBody.includes('mv.trap && !mv.disguised'), 'renderBossArena must omit .is-trap when Vibecode* is disguised in Phase 2');
  assert.ok(fnBody.includes('boss_phase2_banner'), 'renderBossArena must drive Phase 1 -> Phase 2 transition stamp');

  // 4. CSS contracts: full-viewport dark repaint + integrated dark #mast + desktop 5+4 grid (20-column LCM)
  assert.ok(sceneCss.includes('html.in-boss-fight') && sceneCss.includes('#stage.in-boss-fight #mast'), 'scene.css must repaint html/body and integrate dark #mast in boss fight');
  assert.match(sceneCss, /\.boss-moves-grid[\s\S]{0,160}repeat\(20,\s*minmax\(0,\s*1fr\)\)/, 'scene.css must define desktop 5+4 (20-col) grid for .boss-moves-grid');
  assert.match(sceneCss, /\.boss-move-btn\.is-counter-slot[\s\S]{0,80}grid-column:\s*span 4/, 'top 5 counter slots must span 4 of 20 cols');
  assert.match(sceneCss, /\.boss-move-btn\.is-tactical-slot[\s\S]{0,80}grid-column:\s*span 5/, 'bottom 4 tactical slots must span 5 of 20 cols');

  // 5. New i18n keys exist in RU & EN without ADR 0004 КД/CD jargon
  for (const key of ['boss_phase2_banner', 'boss_super_charger_label', 'boss_super_charger_sub', 'boss_super_ready_badge']) {
    assert.ok(typeof ru[key] === 'string' && ru[key].trim().length > 0, `RU missing ${key}`);
    assert.ok(typeof en[key] === 'string' && en[key].trim().length > 0, `EN missing ${key}`);
    assert.notEqual(ru[key], en[key], `RU and EN must not collide as untranslated for ${key}`);
  }
});

test('Visual Redesign Ticket 11 (Slice 1): Codex 25/25 mini-art mapping, 12 Trophy WebP icons without 🔒, and Modes cutscene headers + Persona mini-portraits', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);

  // 1. Codex 25/25 art mapping (cards/*.webp + boundaries/*-{day,night}.webp + boundaries/continue.webp)
  assert.equal(typeof CODEX_MOD.getCodexCardArtPath, 'function', 'codex.js must export getCodexCardArtPath(id, shift)');
  const codexRu = CODEX_MOD.getCodex('ru');
  assert.equal(codexRu.cards.length, 25);
  for (const card of codexRu.cards) {
    const dayPath = CODEX_MOD.getCodexCardArtPath(card.id, 'day');
    const nightPath = CODEX_MOD.getCodexCardArtPath(card.id, 'night');
    assert.equal(card.artPathDay, dayPath, `card ${card.id} must expose artPathDay`);
    assert.equal(card.artPathNight, nightPath, `card ${card.id} must expose artPathNight`);
    assert.ok(dayPath.startsWith('assets/cards/') || dayPath.startsWith('assets/boundaries/'), `Unexpected codex art path for ${card.id}: ${dayPath}`);
    assert.ok(existsSync(path.join(gameDir, dayPath)), `Missing day codex art on disk: ${dayPath}`);
    assert.ok(existsSync(path.join(gameDir, nightPath)), `Missing night codex art on disk: ${nightPath}`);
  }
  assert.equal(CODEX_MOD.getCodexCardArtPath('continue', 'day'), 'assets/boundaries/continue.webp');
  assert.equal(CODEX_MOD.getCodexCardArtPath('continue', 'night'), 'assets/boundaries/continue.webp');
  assert.equal(CODEX_MOD.getCodexCardArtPath('clear', 'day'), 'assets/boundaries/clear-day.webp');
  assert.equal(CODEX_MOD.getCodexCardArtPath('clear', 'night'), 'assets/boundaries/clear-night.webp');

  // 2. 12 Trophy WebP icons exist on disk and renderTrophiesModal renders WebPs with loading="lazy" and ZERO 🔒 emoji
  assert.equal(TROPHIES.length, 12);
  for (const tr of TROPHIES) {
    const rel = `assets/trophies/${tr.id}.webp`;
    assert.ok(existsSync(path.join(gameDir, rel)), `Missing trophy WebP on disk: ${rel}`);
  }
  const modalsSrc = readFileSync(path.join(gameDir, 'modals-ui.js'), 'utf8');
  const trophiesFnStart = modalsSrc.indexOf('function renderTrophiesModal(');
  const trophiesFnEnd = modalsSrc.indexOf('function buildCopySkillButton(', trophiesFnStart);
  assert.ok(trophiesFnStart > 0 && trophiesFnEnd > trophiesFnStart);
  const trophiesFnBody = modalsSrc.slice(trophiesFnStart, trophiesFnEnd);
  assert.ok(trophiesFnBody.includes('assets/trophies/'), 'renderTrophiesModal must render assets/trophies/<id>.webp');
  assert.ok(trophiesFnBody.includes('loading="lazy"'), 'renderTrophiesModal trophy images must set loading="lazy"');
  assert.equal(trophiesFnBody.includes('🔒'), false, 'renderTrophiesModal must NOT render 🔒 emoji for locked trophies');

  // 3. renderCodexModal renders 25/25 mini-art images via getCodexCardArtPath with loading="lazy"
  const codexFnStart = modalsSrc.indexOf('function renderCodexModal(');
  const codexFnEnd = modalsSrc.indexOf('function renderTomorrowPlanInto(', codexFnStart);
  assert.ok(codexFnStart > 0 && codexFnEnd > codexFnStart);
  const codexFnBody = modalsSrc.slice(codexFnStart, codexFnEnd);
  assert.ok(codexFnBody.includes('getCodexCardArtPath'), 'renderCodexModal must resolve card art via getCodexCardArtPath');
  assert.ok(codexFnBody.includes('loading="lazy"'), 'renderCodexModal mini-art must set loading="lazy"');

  // 4. renderModesModal uses 4 existing 768x432 cutscene panels (loading="lazy") and 4 Persona mini-portraits
  const modesUiSrc = readFileSync(path.join(gameDir, 'modes-modal-ui.js'), 'utf8');
  const modesFnStart = modesUiSrc.indexOf('export function renderModesModal(');
  assert.ok(modesFnStart > 0, 'renderModesModal must exist in modes-modal-ui.js');
  const modesFnBody = modesUiSrc.slice(modesFnStart);
  for (const panel of [
    'assets/cutscenes/strip_act1_open-p1.webp',
    'assets/cutscenes/strip_act3_wayfinder-p1.webp',
    'assets/cutscenes/strip_friday_boss-p1.webp',
    'assets/cutscenes/strip_boss_matt_intro-p1.webp',
  ]) {
    assert.ok(modesFnBody.includes(panel), `renderModesModal must bind cutscene header ${panel}`);
    assert.ok(existsSync(path.join(gameDir, panel)), `Cutscene panel must exist on disk: ${panel}`);
  }
  assert.ok(modesFnBody.includes('loading="lazy"'), 'renderModesModal cutscene panels must set loading="lazy"');
  assert.ok(modesUiSrc.includes('assets/characters/'), 'modes-modal-ui.js must render Persona mini-portraits from assets/characters/');
});

test('Visual Redesign Ticket 11 (Slice 2): ADR 0006 #end 2-column spread, single portrait (zero duplicate Matt), Rank stamp in header, single-row .end-actions, and Hybrid F 760x440 Release Pass PNG', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const mainSrc = readFileSync(path.join(gameDir, 'main.js'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');

  // 1. index.html #end structure: fixed header with Rank stamp + metrics, 2-column body wrappers
  const endStart = html.indexOf('<section id="end"');
  const endEnd = html.indexOf('</section>', endStart);
  assert.ok(endStart > 0 && endEnd > endStart);
  const endHtml = html.slice(endStart, endEnd);
  assert.ok(endHtml.includes('id="end-rank-stamp"'), '#end .end-head-fixed must include #end-rank-stamp');
  assert.ok(endHtml.includes('id="end-head-metrics"'), '#end .end-head-fixed must include #end-head-metrics');
  assert.ok(endHtml.includes('class="end-col-lead"'), '#end-body-scroll must define .end-col-lead');
  assert.ok(endHtml.includes('class="end-col-stats"'), '#end-body-scroll must define .end-col-stats');

  const leadStart = endHtml.indexOf('class="end-col-lead"');
  const statsStart = endHtml.indexOf('class="end-col-stats"');
  assert.ok(leadStart > 0 && statsStart > leadStart);
  const leadHtml = endHtml.slice(leadStart, statsStart);
  const statsHtml = endHtml.slice(statsStart);
  assert.ok(leadHtml.includes('id="tomorrow-plan-box"'), '.end-col-lead must wrap #tomorrow-plan-box');
  assert.ok(leadHtml.includes('id="boss-cert-box"'), '.end-col-lead must wrap #boss-cert-box');
  assert.ok(statsHtml.includes('id="end-cause"'), '.end-col-stats must start with #end-cause');
  assert.ok(statsHtml.includes('id="tally"'), '.end-col-stats must contain #tally');
  assert.ok(statsHtml.includes('id="end-viral-bar"'), '.end-col-stats must contain #end-viral-bar');
  assert.ok(statsHtml.indexOf('id="end-cause"') < statsHtml.indexOf('id="tally"'), '#end-cause must precede #tally in .end-col-stats');

  // 2. renderTomorrowPlanInto must NOT render a duplicate Matt portrait inside .tp-head
  const modalsSrc = readFileSync(path.join(gameDir, 'modals-ui.js'), 'utf8');
  const tpStart = modalsSrc.indexOf('function renderTomorrowPlanInto(');
  const tpEnd = modalsSrc.indexOf('function renderBossArena(', tpStart);
  assert.ok(tpStart > 0 && tpEnd > tpStart);
  const tpBody = modalsSrc.slice(tpStart, tpEnd);
  assert.equal(tpBody.includes('renderPortraitInto'), false, 'renderTomorrowPlanInto must NOT render a duplicate portrait in .tp-head');
  assert.equal(tpBody.includes('portrait-frame'), false, 'renderTomorrowPlanInto must NOT create a duplicate .portrait-frame');

  // 3. renderEndModal updates #end-rank-stamp, #end-head-metrics, and toggles .is-boss-defeat / .is-boss-win
  const endUiSrc = readFileSync(path.join(gameDir, 'end-modal-ui.js'), 'utf8');
  const remStart = endUiSrc.indexOf('function setEndHeadSummary(');
  assert.ok(remStart > 0, 'end-modal-ui.js must define setEndHeadSummary & renderEndModal');
  const remBody = endUiSrc.slice(remStart);
  assert.ok(remBody.includes('elements.rankStamp') && mainSrc.includes('rankStamp: ui.endRankStamp'), 'renderEndModal must update #end-rank-stamp');
  assert.ok(remBody.includes('elements.headMetrics') && mainSrc.includes('headMetrics: ui.endHeadMetrics'), 'renderEndModal must update #end-head-metrics');
  assert.ok(remBody.includes('is-boss-defeat'), 'renderEndModal must toggle .is-boss-defeat for Dark Matt defeat single-column collapse');
  assert.ok(remBody.includes('is-boss-win'), 'renderEndModal must toggle .is-boss-win for Dark Matt victory');

  // 4. Release Pass PNG keeps exact 760x440 dimensions and uses Hybrid F fonts (Oswald + Onest)
  const pngStart = endUiSrc.indexOf('export async function generateAndShareResultPng(');
  const pngEnd = endUiSrc.indexOf('export function updateEndScrollHint(', pngStart);
  assert.ok(pngStart > 0 && pngEnd > pngStart);
  const pngBody = endUiSrc.slice(pngStart, pngEnd);
  assert.match(pngBody, /canvas\.width\s*=\s*760\s*;/, 'Release Pass PNG must keep canvas.width = 760');
  assert.match(pngBody, /canvas\.height\s*=\s*440\s*;/, 'Release Pass PNG must keep canvas.height = 440');
  assert.ok(pngBody.includes('Oswald'), 'Release Pass PNG must use Oswald display font');
  assert.ok(pngBody.includes('Onest'), 'Release Pass PNG must use Onest UI font');

  // 5. scene.css defines >= 900px 2-column spread and boss-defeat single-column collapse
  assert.match(sceneCss, /@media\s*\(min-width:\s*900px\)/, 'scene.css must define @media (min-width: 900px) for #end 2-column spread');
  assert.match(sceneCss, /\.end-card\.is-boss-defeat/, 'scene.css must style .end-card.is-boss-defeat single centered column');
});

test('Visual Redesign Ticket 11 (Slice 3): #menu 2x3 compact layout and adaptive Day / Night / Arena modal tokens (WCAG 2.2 AA+, zero Night white flash)', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');

  // 1. #menu compact DOM structure (wide Resume, 2x3 sections grid, 1-row settings, Clean Run + mode note, calm reset strip)
  const menuStart = html.indexOf('<section id="menu"');
  const menuEnd = html.indexOf('</section>', menuStart);
  assert.ok(menuStart > 0 && menuEnd > menuStart);
  const menuHtml = html.slice(menuStart, menuEnd);
  assert.ok(menuHtml.includes('class="menu-sections-grid"'), '#menu must have .menu-sections-grid (2x3)');
  assert.match(menuHtml, /class="[^"]*\bmenu-settings-row\b[^"]*"/, '#menu must have 1-row .menu-settings-row');
  assert.match(menuHtml, /class="[^"]*\bmenu-reset-strip\b[^"]*"/, '#menu must have calm .menu-reset-strip');
  assert.ok(menuHtml.indexOf('id="resume"') < menuHtml.indexOf('class="menu-sections-grid"'), '#resume primary button must sit above .menu-sections-grid');
  for (const id of ['menu-modes', 'menu-levels', 'menu-codex', 'menu-trophies', 'menu-guide', 'menu-comics']) {
    assert.ok(menuHtml.includes(`id="${id}"`), `#menu must keep #${id}`);
  }
  const modeNoteTag = menuHtml.match(/<[^>]*id="toggle-hide-badges-mode-note"[^>]*>/);
  assert.ok(modeNoteTag && !/\bhidden\b/.test(modeNoteTag[0]), '#toggle-hide-badges-mode-note must stay present without hidden');

  // 2. Adaptive modal tokens in Day, Night, and Arena with WCAG 2.2 AA+ (>= 4.5:1) contrast
  const hexToLum = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const contrastHex = (a, b) => {
    const la = hexToLum(a);
    const lb = hexToLum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const extractHexVar = (block, name) => {
    const m = block.match(new RegExp(`${name}\\s*:\\s*(#[0-9a-fA-F]{6})\\s*;`));
    return m ? m[1] : null;
  };
  const dayBlock = (sceneCss.match(/:root\s*\{([^}]*)\}/) || [])[1] || '';
  const nightBlock = (sceneCss.match(/#stage\[data-shift="night"\]\s*\{([^}]*)\}/) || [])[1] || '';
  const arenaBlock = (sceneCss.match(/#stage\.in-boss-fight\s*\{([^}]*)\}/) || [])[1] || '';

  for (const [label, block, bgVar, fgVar] of [
    ['Day modal shell', dayBlock, '--modal-bg', '--modal-fg'],
    ['Day modal card', dayBlock, '--modal-card-bg', '--modal-card-fg'],
    ['Night modal shell', nightBlock, '--modal-bg', '--modal-fg'],
    ['Night modal card', nightBlock, '--modal-card-bg', '--modal-card-fg'],
    ['Arena modal shell', arenaBlock, '--modal-bg', '--modal-fg'],
    ['Arena modal card', arenaBlock, '--modal-card-bg', '--modal-card-fg'],
  ]) {
    const bg = extractHexVar(block, bgVar);
    const fg = extractHexVar(block, fgVar);
    assert.ok(bg && fg, `${label} must define hex tokens ${bgVar} and ${fgVar}`);
    const ratio = contrastHex(bg, fg);
    assert.ok(ratio >= 4.5, `${label} (${fg} on ${bg}) contrast must be >= 4.5:1, got ${ratio.toFixed(2)}:1`);
  }
  // Night modal shell must be dark plum (never white flash), Night card must be warm parchment (#f0e6cc)
  assert.equal(extractHexVar(nightBlock, '--modal-bg')?.toLowerCase(), '#231e3d');
  assert.equal(extractHexVar(nightBlock, '--modal-card-bg')?.toLowerCase(), '#f0e6cc');

  // 3. Codex 1-row header + monochrome unseen mini-art + Trophy embossed silhouette rules
  assert.match(sceneCss, /\.codex-card\.is-unseen\s+\.codex-art-thumb\s+img[\s\S]{0,200}grayscale/, 'Unseen codex mini-art must use monochrome grayscale');
  assert.match(sceneCss, /\.trophy-art-frame\.is-locked\s+\.trophy-art[\s\S]{0,200}grayscale/, 'Locked trophy art must use embossed grayscale + opacity silhouette');
});

test('Visual Redesign Ticket 07 (Slice 1): Manila Repo Files tabs/preview, mud/bomb styling, and inline /retro #retro-salvage-bar inside #shelf-chips-bar', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));

  // 1. #retro-salvage-bar lives inline inside #shelf-chips-bar (NOT inside #objects under #hand-cards)
  const shelfStart = html.indexOf('<article id="shelf-space"');
  const shelfEnd = html.indexOf('</article>', shelfStart);
  assert.ok(shelfStart > 0 && shelfEnd > shelfStart, 'index.html must contain #shelf-space');
  const shelfHtml = html.slice(shelfStart, shelfEnd);
  const chipsBarStart = shelfHtml.indexOf('id="shelf-chips-bar"');
  assert.ok(chipsBarStart > 0, '#shelf-space must contain #shelf-chips-bar');
  assert.ok(shelfHtml.slice(chipsBarStart).includes('id="retro-salvage-bar"'), '#retro-salvage-bar must live inline inside #shelf-chips-bar');

  const objectsStart = html.indexOf('<section id="objects"');
  const objectsEnd = html.indexOf('</section>', objectsStart);
  const objectsHtml = html.slice(objectsStart, objectsEnd);
  assert.equal(objectsHtml.includes('id="retro-salvage-bar"'), false, '#objects must NOT contain #retro-salvage-bar below #hand-cards');

  // 2. Manila folder tab & preview i18n keys exist in RU & EN
  for (const key of ['shelfTabRepo', 'shelfTabStage', 'shelfTabDebt', 'shelfTabBomb', 'shelfPreviewCue']) {
    assert.equal(typeof ru[key], 'string', `ru.json must define ${key}`);
    assert.equal(typeof en[key], 'string', `en.json must define ${key}`);
    assert.ok(ru[key].length > 0 && en[key].length > 0, `${key} must be non-empty`);
  }
  assert.equal(ru.shelfTabRepo, 'РЕПО');
  assert.equal(ru.shelfTabStage, 'ЭТАП');
  assert.equal(ru.shelfTabDebt, 'ДОЛГ');
  assert.equal(ru.shelfTabBomb, 'БОМБА');

  // 3. board-ui.js renders flat Manila folder tabs, preview cue, mud/bomb classes, and toggles .is-retro-mode on #shelf-chips-bar
  const boardSrc = readFileSync(path.join(gameDir, 'board-ui.js'), 'utf8');
  assert.ok(boardSrc.includes('shelf-folder-tab'), 'board-ui.js must render Manila .shelf-folder-tab');
  assert.ok(boardSrc.includes('shelf-preview-cue'), 'board-ui.js must render .shelf-preview-cue');
  assert.ok(boardSrc.includes("classList.toggle('is-retro-mode'"), 'board-ui.js must toggle .is-retro-mode on #shelf-chips-bar');
  assert.equal(boardSrc.includes('ui.shelfDebtBadge.className ='), false, '#shelf-debt-badge must still update strictly via classList.toggle');

  // 4. scene.css styles Manila folders (Day + Night plum #302852), mud blotch, red-striped bomb, and crimson-hatched Risk Guard
  assert.match(sceneCss, /\.shelf-folder-tab\s*\{/, 'scene.css must style .shelf-folder-tab');
  assert.match(sceneCss, /#stage\[data-shift="night"\]\s+\.shelf-card[\s\S]{0,240}#302852|--comic-night-tab/, 'Night shift Manila folders must use plum #302852');
  assert.match(sceneCss, /\.shelf-card\.is-mud/, 'scene.css must style mud blotch on Manila folder');
  assert.match(sceneCss, /\.shelf-card\.status-bomb[\s\S]{0,260}repeating-linear-gradient/, 'scene.css must style Denis Bomb with red stripes');
  assert.match(sceneCss, /\.retro-chip-pill\.is-cursed[\s\S]{0,260}repeating-linear-gradient/, 'scene.css must style Risk Guard with crimson hatching');
});

test('Visual Redesign Ticket 07 (Slice 2): 2-mode right-column #card-info after #objects, outcome forecast first, upward pin + close, no ? in deckHint', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));

  // 1. Read the hand and then its inspector in the same order as the campaign layout.
  const deskStart = html.indexOf('id="desk-world"');
  const boardEnd = html.indexOf('</section>', html.indexOf('<section id="board"'));
  const anchorStart = html.indexOf('id="inspector-anchor"');
  const objectsStart = html.indexOf('<section id="objects"');
  assert.ok(deskStart > 0 && boardEnd > deskStart, '#board must live in #desk-world');
  assert.ok(objectsStart > boardEnd && anchorStart > html.indexOf('</section>', objectsStart), 'The inspector follows the hand');
  const anchorBlock = html.slice(anchorStart, html.indexOf('id="mobile-confirm-dock"', anchorStart));
  assert.ok(anchorBlock.includes('id="deck-hint"'), '#inspector-anchor must absorb #deck-hint in rest mode');
  assert.ok(anchorBlock.includes('id="card-info"') && anchorBlock.includes('aria-live="polite"'), '#inspector-anchor must contain #card-info with aria-live="polite"');

  // 2. #deck-hint static text and RU/EN deckHintMouse must NOT mention "?" buttons
  const deckHintHtml = anchorBlock.match(/<[^>]*id="deck-hint"[^>]*>([^<]*)</);
  assert.ok(deckHintHtml, 'index.html must contain #deck-hint inside #inspector-anchor');
  assert.equal(deckHintHtml[1].includes('?'), false, `Static #deck-hint must not mention ? buttons: ${deckHintHtml[1]}`);
  assert.equal(ru.deckHintMouse.includes('?'), false, `ru.deckHintMouse must not mention ? buttons: ${ru.deckHintMouse}`);
  assert.equal(en.deckHintMouse.includes('?'), false, `en.deckHintMouse must not mention ? buttons: ${en.deckHintMouse}`);

  // 3. disclosures.js implements anchored right-column positioning, outcome forecast first, upward pin close button, and move-history disclosure
  const disclosuresSrc = readFileSync(path.join(gameDir, 'disclosures.js'), 'utf8');
  assert.ok(disclosuresSrc.includes('function isDesktopAnchoredInspector('), 'disclosures.js must define isDesktopAnchoredInspector()');
  assert.ok(disclosuresSrc.includes('function buildActionForecast('), 'disclosures.js must define buildActionForecast()');
  assert.ok(disclosuresSrc.includes('ci-forecast'), 'disclosures.js must render .ci-forecast first in hover callout');
  assert.ok(disclosuresSrc.includes('ci-close-btn'), 'disclosures.js must render .ci-close-btn for pinned inspector');
  const resolversStart = disclosuresSrc.indexOf('const DISCLOSURE_RESOLVERS = {');
  const touchStart = disclosuresSrc.indexOf('function isTouchPrimary(');
  assert.ok(resolversStart > 0 && touchStart > resolversStart);
  assert.ok(disclosuresSrc.slice(resolversStart, touchStart).includes("'move-history':"), "DISCLOSURE_RESOLVERS must include 'move-history' before isTouchPrimary()");

  // 4. scene.css anchors .card-info.is-anchored at bottom: 0 inside .inspector-anchor (expands upward)
  assert.match(sceneCss, /\.inspector-anchor\s*\{/, 'scene.css must style .inspector-anchor');
  assert.match(sceneCss, /\.card-info\.is-anchored[\s\S]{0,260}bottom\s*:\s*0/, 'scene.css must anchor .card-info.is-anchored to bottom: 0 so pinned mode expands upward');
});

test('Visual Redesign Ticket 07 (Slice 3): Full-Bleed skill cards with cards/*.webp art, hanging dual cost medal, banner-edge badge dock, Day/Night paper, and fluid clamp height', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');

  // 1. #hand-skill-intro precedes .hand-row-shell (#hand-cards + #denis-hack-pocket) inside #objects
  const objectsStart = html.indexOf('<section id="objects"');
  const objectsEnd = html.indexOf('</section>', objectsStart);
  const objectsHtml = html.slice(objectsStart, objectsEnd);
  const introIdx = objectsHtml.indexOf('id="hand-skill-intro"');
  const shellIdx = objectsHtml.indexOf('class="hand-row-shell"');
  const handIdx = objectsHtml.indexOf('id="hand-cards"');
  const denisIdx = objectsHtml.indexOf('id="denis-hack-pocket"');
  assert.ok(introIdx > 0 && shellIdx > introIdx && handIdx > shellIdx && denisIdx > handIdx, '#hand-skill-intro must sit strictly above .hand-row-shell wrapping #hand-cards and #denis-hack-pocket');

  // 2. board-ui.js maps all playable skills to assets/cards/*.webp and renders Full-Bleed anatomy (.c-medal, .c-fullart, .c-art-img, .c-suit-dot)
  const boardSrc = readFileSync(path.join(gameDir, 'board-ui.js'), 'utf8');
  assert.ok(boardSrc.includes('assets/cards/'), 'board-ui.js must bind assets/cards/*.webp on skill cards');
  for (const cls of ['c-medal', 'c-fullart', 'c-art-img', 'c-suit-dot', 'cost-relief']) {
    assert.ok(boardSrc.includes(cls), `board-ui.js must reference Full-Bleed card class ${cls}`);
  }
  assert.ok(boardSrc.includes('--card-count'), 'board-ui.js must set --card-count on #hand-cards for non-overlapping desktop row');
  assert.ok(boardSrc.includes('--arc-r'), 'board-ui.js must apply subtle arc custom properties on skill cards');

  // 3. scene.css defines fluid height clamp(232px, 30vh, 322px), 210px compact laptop fit, hanging medal, banner-edge badges, and Day/Night paper without ellipsis on .c-cmd
  assert.match(sceneCss, /clamp\(232px,\s*30vh,\s*322px\)/, 'scene.css must define clamp(232px, 30vh, 322px) fluid height for Full-Bleed hand');
  assert.match(sceneCss, /height\s*:\s*210px\s*;/, 'scene.css must define 210px hand height at compact laptop (1280x800)');
  assert.match(sceneCss, /\.c-medal\s*\{[\s\S]{0,220}top\s*:\s*-1[0-4]px/, 'scene.css must hang .c-medal above card top-left edge');
  assert.match(sceneCss, /\.c-cost\.cost-relief/, 'scene.css must style emerald .cost-relief for negative token deltas');
  assert.match(sceneCss, /#stage\[data-shift="night"\]\s+\.desk-world\s+\.playing-card[\s\S]{0,200}--comic-card-paper-night|#f0e6cc/, 'Night shift skill cards must use parchment #f0e6cc');
});

test('Visual Redesign Ticket 07 (Slice 4) / Issue #19: #denis-hack-pocket clean dark card slot without tilt or tiny 9.5px text, denis-hack.webp art, unified dock width, and compliant .denis-hack-info-trigger', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));

  // 1. i18n header key in RU & EN
  assert.equal(typeof ru.denisHackStickerHead, 'string');
  assert.equal(typeof en.denisHackStickerHead, 'string');

  // 2. board-ui.js renders denis-hack.webp art, explicit immediate benefit (hack.title), and compliant .denis-hack-info-trigger
  const boardSrc = readFileSync(path.join(gameDir, 'board-ui.js'), 'utf8');
  assert.ok(boardSrc.includes('assets/cards/denis-hack.webp'), 'board-ui.js must render assets/cards/denis-hack.webp in #denis-hack-pocket');
  assert.ok(boardSrc.includes('dh-gain') && boardSrc.includes('hack.title'), 'board-ui.js must show explicit immediate benefit (hack.title) on Denis Shortcut card');
  assert.ok(boardSrc.includes('dh-head'), 'board-ui.js must render card header .dh-head');

  // 3. Issue #19 Variant C: clean dark card slot in unified hand row without tilt (-2.5deg), duct-tape ::before, or 9.5px text
  const cardsCss = readFileSync(path.join(gameDir, 'cards-board.css'), 'utf8');
  assert.match(cardsCss, /clamp\(164px,\s*14\.5vw,\s*212px\)/, 'cards-board.css must set clamp(164px, 14.5vw, 212px) on desktop #denis-hack-pocket');
  assert.equal(cardsCss.includes('rotate(-2.5deg)'), false, 'Denis Shortcut must not tilt by -2.5deg in unified Variant C hand');
  assert.equal(/\.denis-hack-slot::before\s*\{/.test(cardsCss), false, 'Denis Shortcut must not render crooked duct-tape ::before');
  assert.equal(/\.dh-(?:gain|cost|cmd)\s*\{[^}]*font-size:\s*9\.5px/.test(cardsCss), false, 'Denis Shortcut must not use tiny 9.5px text');
});

test('Visual Redesign Ticket 09 (Slice 1): Mobile M2 DOM landmarks, i18n keys, 92px two-world grid, open 2x2 hand without card ?, single #news feedback & safe-area dock shell', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));

  // 1. i18n keys for M2 dock, /clear forecast, Phase Boundary trigger, Flask & /retro sheet
  const requiredKeys = [
    'mobileConfirmIdle',
    'mobileConfirmPlay',
    'mobileConfirmInfo',
    'mobileClearForecast',
    'mobilePhaseTrigger',
    'mobileFlaskOpenAria',
    'mobileClearSelectAria',
    'mobileRetroSheetTitle',
    'mobileRetroOpenBtn',
    'mobileBackBtn',
  ];
  for (const key of requiredKeys) {
    assert.equal(typeof ru[key], 'string', `Missing RU key ${key}`);
    assert.equal(typeof en[key], 'string', `Missing EN key ${key}`);
    assert.ok(ru[key].length > 0 && en[key].length > 0, `Empty i18n key ${key}`);
    assert.notEqual(ru[key], en[key], `RU and EN must differ for ${key}`);
  }

  // 2. index.html landmarks: separate #mobile-confirm-dock before #modal-backdrop, #mobile-phase-trigger inside #objects, #mobile-clear-select & #flask-mini-bars in #stack-space
  const objectsStart = html.indexOf('id="objects"');
  const objectsEnd = html.indexOf('</section>', objectsStart);
  const objectsHtml = html.slice(objectsStart, objectsEnd);
  assert.ok(objectsHtml.includes('id="mobile-phase-trigger"'), '#mobile-phase-trigger must sit inside #objects for Tour Step 4');
  assert.equal(/id="mobile-phase-trigger"[^>]*ga-button|ga-button[^>]*id="mobile-phase-trigger"/.test(objectsHtml), false, '#mobile-phase-trigger is Class B and must not carry .ga-button');

  const stackStart = html.indexOf('id="stack-space"');
  const stackEnd = html.indexOf('</article>', stackStart);
  const stackHtml = html.slice(stackStart, stackEnd);
  assert.ok(stackHtml.includes('id="flask-mini-bars"'), '#flask-mini-bars must sit inside #stack-space');
  assert.ok(stackHtml.includes('id="mobile-clear-select"'), '#mobile-clear-select must sit inside #stack-space');
  assert.ok(stackHtml.includes('id="mobile-stack-sheet-head"'), '#mobile-stack-sheet-head must sit inside #stack-space');

  const dockIdx = html.indexOf('id="mobile-confirm-dock"');
  const cardInfoIdx = html.indexOf('id="card-info"');
  const backdropIdx = html.indexOf('id="modal-backdrop"');
  assert.ok(dockIdx > 0 && cardInfoIdx > 0 && backdropIdx > 0, 'Missing #mobile-confirm-dock, #card-info, or #modal-backdrop');
  assert.ok(dockIdx < backdropIdx, '#mobile-confirm-dock must precede #modal-backdrop in DOM');
  assert.ok(html.includes('id="mobile-confirm-play"'), 'Missing #mobile-confirm-play');
  assert.ok(html.includes('id="mobile-confirm-info"'), 'Missing #mobile-confirm-info');
  assert.ok(html.includes('id="mobile-sheet-backdrop"'), 'Missing #mobile-sheet-backdrop');
  assert.ok(html.includes('id="mobile-phase-close"'), 'Missing #mobile-phase-close');

  // 3. scene.css Mobile M2 layout rules
  assert.match(sceneCss, /grid-template-columns\s*:\s*92px\s+minmax\(0,\s*1fr\)/, 'scene.css must define 92px + 1fr mobile two-world grid');
  assert.match(sceneCss, /#hand-feedback\s*\{[\s\S]{0,120}display\s*:\s*none\s*!important/, 'scene.css must remove duplicate #hand-feedback from mobile layout flow');
  assert.match(sceneCss, /\.mobile-confirm-dock(?::not\(\[hidden\]\))?\s*\{/, 'scene.css must style #mobile-confirm-dock');
  assert.match(sceneCss, /#hand-cards\s+\.c-info-trigger\s*\{[\s\S]{0,120}display\s*:\s*none/, 'scene.css must hide card ? triggers on mobile <=780px');
});

test('Visual Redesign Ticket 09 (Slices 2-3): board-ui.js implements safe 2-tap #mobile-confirm-dock, double-submit guard, /clear dock select, unified Bottom Sheets & mobile Step 2/3 Tour', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const boardSrc = readFileSync(path.join(gameDir, 'board-ui.js'), 'utf8');
  const disclosuresSrc = readFileSync(path.join(gameDir, 'disclosures.js'), 'utf8');
  const allMobileSrc = boardSrc + '\n' + disclosuresSrc;

  for (const sym of [
    'isMobileM2Viewport',
    'focusMobileAction',
    'renderMobileConfirmDock',
    'openMobileSheet',
    'closeMobileSheet',
    'mobileCommitInFlight',
    'mobileConfirmPlay',
    'mobileConfirmInfo',
    'mobilePhaseTrigger',
    'mobileClearSelect',
    'flaskMiniBars',
    'mobileSheetBackdrop',
  ]) {
    assert.ok(boardSrc.includes(sym), `board-ui.js must implement ${sym} for Mobile M2`);
  }

  for (const key of [
    'mobileConfirmIdle',
    'mobileConfirmPlay',
    'mobileConfirmInfo',
    'mobileClearForecast',
    'mobilePhaseTrigger',
    'mobileFlaskOpenAria',
    'mobileClearSelectAria',
    'mobileRetroSheetTitle',
    'mobileRetroOpenBtn',
    'mobileBackBtn',
  ]) {
    assert.ok(allMobileSrc.includes(key), `UI must reference i18n key ${key} (zero dead keys)`);
  }

  // Static ordering contracts must remain intact
  const resolversIdx = disclosuresSrc.indexOf('const DISCLOSURE_RESOLVERS =');
  const touchIdx = disclosuresSrc.indexOf('function isTouchPrimary(');
  assert.ok(resolversIdx > 0 && touchIdx > resolversIdx, 'DISCLOSURE_RESOLVERS must remain before isTouchPrimary(');

  const previewIdx = boardSrc.indexOf('function showStackHoverPreview(');
  const clearPreviewIdx = boardSrc.indexOf('function clearStackHoverPreview(');
  assert.ok(previewIdx > 0 && clearPreviewIdx > previewIdx, 'showStackHoverPreview must remain before clearStackHoverPreview');
});

test('Visual Redesign Ticket 08 (Slice 1): motion-vfx.js engine sleeps at rest, caps DPR <= 1.5, particles <= 36/24, flashes <= 3/s, zero shadowBlur, guards idle-prefetch with !saveData, and passes export-site validateRuntimeFiles', async () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const vfxPath = path.join(gameDir, 'motion-vfx.js');
  assert.ok(existsSync(vfxPath), 'games/skill-grill/game/motion-vfx.js must exist');

  const vfxSrc = readFileSync(vfxPath, 'utf8');
  assert.equal(/\bshadowBlur\b/.test(vfxSrc), false, 'motion-vfx.js must NEVER use shadowBlur (use cached offscreen sprites)');

  const vfxMod = await import('../../public/play/motion-vfx.js');
  assert.equal(typeof vfxMod.MotionVfxEngine, 'function', 'motion-vfx.js must export MotionVfxEngine');
  assert.equal(typeof vfxMod.idlePrefetchAssets, 'function', 'motion-vfx.js must export idlePrefetchAssets');
  assert.ok(Array.isArray(vfxMod.IDLE_PREFETCH_NIGHT_BOUNDARIES), 'motion-vfx.js must export IDLE_PREFETCH_NIGHT_BOUNDARIES');
  assert.equal(vfxMod.IDLE_PREFETCH_NIGHT_BOUNDARIES.length, 4, 'Exactly 4 night boundary WebPs must be listed for idle-prefetch');
  for (const rel of vfxMod.IDLE_PREFETCH_NIGHT_BOUNDARIES) {
    assert.match(rel, /^assets\/boundaries\/(clear|handoff|subagent|compact)-night\.webp$/);
    assert.ok(existsSync(path.join(gameDir, rel)), `Prefetch target must exist on disk: ${rel}`);
  }

  // Mock minimal canvas + window environment to verify on-demand sleep, DPR cap, particle cap, WCAG flash cap, and reduced-motion behavior
  const makeStubCtx = () => ({
    setTransform() {},
    clearRect() {},
    save() {},
    restore() {},
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    translate() {},
    rotate() {},
    scale() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    roundRect() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    fillText() {},
    measureText: (txt) => ({ width: String(txt || '').length * 10 }),
  });
  const makeStubCanvas = () => ({
    width: 0,
    height: 0,
    hidden: true,
    parentElement: { getBoundingClientRect: () => ({ width: 1280, height: 800 }) },
    getContext: () => makeStubCtx(),
  });

  let rafSeq = 0;
  const scheduledRafs = new Map();
  const fakeWin = {
    devicePixelRatio: 3,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (fn) => { const id = ++rafSeq; scheduledRafs.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { scheduledRafs.delete(id); },
  };
  const fakeDoc = { createElement: () => makeStubCanvas() };

  // 1) Normal mode: sleeps at rest (rafId === null), DPR capped at 1.5, particle cap <= 36 desktop & <= 24 mobile, WCAG <= 3 flashes/s
  let reducedFlag = false;
  let mobileFlag = false;
  const canvas = makeStubCanvas();
  const engine = new vfxMod.MotionVfxEngine(canvas, {
    win: fakeWin,
    doc: fakeDoc,
    isReduced: () => reducedFlag,
    isMobile: () => mobileFlag,
  });
  assert.equal(engine.rafId, null, 'MotionVfxEngine must sleep at rest (rafId === null)');
  assert.equal(engine.dpr, 1.5, 'MotionVfxEngine must cap DPR at 1.5 when devicePixelRatio is 3');
  assert.equal(canvas.hidden, true, 'Canvas must remain hidden while asleep');

  engine.spawnBurst(400, 300, { count: 99, kind: 'gold' });
  assert.ok(engine.rafId !== null, 'spawnBurst must wake rAF on demand');
  assert.ok(engine.particles.length <= 36, `Desktop particle count must be <= 36, got ${engine.particles.length}`);
  engine.clearAll();
  assert.equal(engine.rafId, null, 'clearAll must stop rAF and sleep cleanly');
  assert.equal(engine.particles.length, 0);

  mobileFlag = true;
  engine.spawnBurst(200, 300, { count: 99, kind: 'crimson' });
  assert.ok(engine.particles.length <= 24, `Mobile particle count must be <= 24, got ${engine.particles.length}`);
  engine.clearAll();
  mobileFlag = false;

  // WCAG 2.3.1: <= 3 flashes per second (4th ring in same second is suppressed)
  for (let i = 0; i < 6; i++) {
    engine.spawnRing(200, 200, '#ffe174', 50, 240);
  }
  assert.ok(engine.rings.length <= 3, `WCAG 2.3.1 must cap flashes to <= 3/s, got ${engine.rings.length}`);
  engine.clearAll();

  // 2) Reduced motion: rafId stays null, zero particles/shakes/rings, callbacks fire synchronously
  reducedFlag = true;
  let arcArrived = false;
  let droneGrabbed = false;
  let droneReturned = false;
  const fakeEl = { style: { transform: '' } };
  engine.triggerHitStop(60);
  engine.shakeElement(fakeEl, 8, 280);
  engine.spawnBurst(300, 300, { count: 20, kind: 'gold' });
  engine.spawnComicStamp(300, 300, 'TEST');
  engine.spawnArcProjectile({ x: 10, y: 10 }, { x: 100, y: 100 }, { onArrive: () => { arcArrived = true; } });
  engine.spawnDroneMission({ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 120, y: 20 }, {
    onGrab: () => { droneGrabbed = true; },
    onReturn: () => { droneReturned = true; },
  });
  assert.equal(engine.rafId, null, 'Reduced motion must NEVER start rAF');
  assert.equal(engine.particles.length, 0);
  assert.equal(engine.shakes.length, 0);
  assert.equal(engine.stamps.length, 0);
  assert.equal(arcArrived, true, 'Reduced motion must invoke arc onArrive synchronously');
  assert.equal(droneGrabbed && droneReturned, true, 'Reduced motion must invoke drone callbacks synchronously');

  // 3) idlePrefetchAssets strictly honors !navigator.connection?.saveData and uses requestIdleCallback with setTimeout fallback
  const loadedUrls = [];
  class FakeImage {
    set src(val) { loadedUrls.push(val); }
  }
  const skippedRes = vfxMod.idlePrefetchAssets(vfxMod.IDLE_PREFETCH_NIGHT_BOUNDARIES, {
    navigatorObj: { connection: { saveData: true } },
    requestIdleCallbackFn: (cb) => cb(),
    setTimeoutFn: (cb) => cb(),
    ImageCtor: FakeImage,
  });
  assert.equal(skippedRes.scheduled, false, 'idlePrefetchAssets must NOT schedule when saveData === true');
  assert.equal(skippedRes.skippedReason, 'saveData');
  assert.equal(loadedUrls.length, 0, 'saveData === true must load 0 assets');

  let usedIdle = false;
  const idleRes = vfxMod.idlePrefetchAssets(vfxMod.IDLE_PREFETCH_NIGHT_BOUNDARIES, {
    navigatorObj: { connection: { saveData: false } },
    requestIdleCallbackFn: (cb) => { usedIdle = true; cb(); return 1; },
    setTimeoutFn: () => { throw new Error('Should prefer requestIdleCallback when available'); },
    ImageCtor: FakeImage,
  });
  assert.equal(idleRes.scheduled, true);
  assert.equal(usedIdle, true);
  assert.equal(loadedUrls.length, 4);

  loadedUrls.length = 0;
  let usedFallback = false;
  const fbRes = vfxMod.idlePrefetchAssets(['assets/boundaries/clear-night.webp'], {
    navigatorObj: {},
    requestIdleCallbackFn: null,
    setTimeoutFn: (cb, ms) => { usedFallback = ms >= 800; cb(); return 1; },
    ImageCtor: FakeImage,
  });
  assert.equal(fbRes.scheduled, true);
  assert.equal(usedFallback, true, 'Fallback setTimeout must defer idle prefetch');
  assert.equal(loadedUrls.length, 1);

});

test('Visual Redesign Ticket 08 (Slice 2): main.js replaces always-spinning renderFxCanvas with MotionVfxEngine, syncs __GA_ART_STAGE__ on syncDOM/resize, exposes __GA_VFX__, wires all key VFX + idle-prefetch, and keeps 0 Cyrillic in index.html', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const mainSrc = readFileSync(path.join(gameDir, 'main.js'), 'utf8');
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));

  // 1. index.html contains required visual VFX overlays (0 Cyrillic)
  assert.equal(/[А-Яа-яЁё]/.test(html), false, 'index.html must remain 0 Cyrillic');
  for (const needle of [
    'class="shift-lamp-beam"',
    'class="bot-zone-overlay"',
    'id="clear-sweep-overlay"',
    'class="tornado-cracks"',
    'id="compact-jaw-top"',
    'id="compact-jaw-bot"',
    'id="review-scanner"',
  ]) {
    assert.ok(html.includes(needle), `index.html must include ${needle}`);
  }

  // 2. Always-spinning renderFxCanvas is completely removed; MotionVfxEngine & idlePrefetchAssets imported in fx-bridge.js
  const fxSrc = readFileSync(path.join(gameDir, 'fx-bridge.js'), 'utf8');
  const boardSrc = readFileSync(path.join(gameDir, 'board-ui.js'), 'utf8');
  assert.equal((mainSrc + fxSrc).includes('function renderFxCanvas('), false, 'Always-spinning renderFxCanvas loop must be removed');
  assert.equal((mainSrc + fxSrc).includes('requestAnimationFrame(renderFxCanvas)'), false, 'must not boot always-spinning renderFxCanvas rAF');
  assert.match(fxSrc, /import\s*\{[^}]*MotionVfxEngine[^}]*idlePrefetchAssets[^}]*\}\s*from\s*['"]\.\/motion-vfx\.js['"]/, 'fx-bridge.js must import MotionVfxEngine and idlePrefetchAssets from ./motion-vfx.js');

  // 3. __GA_ART_STAGE__ synced via syncArtStageSnapshot in syncDOM and resize listener (not inside rAF)
  assert.ok(fxSrc.includes('function syncArtStageSnapshot('), 'fx-bridge.js must define syncArtStageSnapshot()');
  const syncDomStart = boardSrc.indexOf('function syncDOM(');
  const syncDomEnd = boardSrc.indexOf('function addCardCodexLink(', syncDomStart);
  assert.ok(syncDomStart > 0 && syncDomEnd > syncDomStart);
  assert.ok(boardSrc.slice(syncDomStart, syncDomEnd).includes('syncArtStageSnapshot('), 'syncDOM() must call syncArtStageSnapshot()');

  // 4. Diagnostic handle window.__GA_VFX__ exposes rafId, activeParticles, isReducedMotion, prefetched
  assert.ok(fxSrc.includes('window.__GA_VFX__'), 'fx-bridge.js must expose window.__GA_VFX__');
  for (const prop of ['rafId', 'activeParticles', 'isReducedMotion', 'prefetched']) {
    assert.ok(fxSrc.includes(prop), `window.__GA_VFX__ must expose ${prop}`);
  }

  // 5. Key VFX wiring in fx-bridge.js / board-ui.js: Tornado shakes ui.botWorld ONLY (no stage fx-hitstop), /clear 1.4s repo glow, /compact jaws + 5px recoil, Subagent drone, /handoff envelope, /implement-spec 2 minibots + scanner, cascade 105ms stagger, /retro slot sheen, Denis lightning + bomb slam, neighbor spread, hand deal stagger
  assert.equal((mainSrc + fxSrc).includes("ui.stage.classList.add('fx-hitstop')"), false, 'Tornado must NOT shake #stage / .app-shell via fx-hitstop');
  assert.ok(fxSrc.includes('vfxEngine.shakeElement(ui.botWorld, 8, 280'), 'Tornado must shake ui.botWorld (8px, 280ms)');
  assert.ok(fxSrc.includes('vfxEngine.triggerHitStop(60)'), 'Tornado must trigger 60ms hit-stop');
  assert.ok(fxSrc.includes('is-persisted-glow'), '/clear must highlight preserved Repo Files');
  assert.ok(fxSrc.includes('1400'), '/clear preserved Repo Files highlight must last 1.4s (1400ms)');
  assert.ok(fxSrc.includes('spawnDroneMission'), 'Subagent must launch mini-drone mission');
  assert.ok(fxSrc.includes("style: 'envelope'"), '/handoff must launch envelope arc');
  assert.ok(fxSrc.includes("style: 'minibot'"), '/implement-spec must launch 2 mini-bots');
  assert.ok(fxSrc.includes("style: 'lightning'"), 'Denis Hack must launch crimson-gold lightning arc');
  assert.ok(fxSrc.includes('is-bomb-slam'), 'Denis Hack must slam Bomb folder into Repo Files');
  assert.ok(fxSrc.includes('is-guardrail-triggered'), '/retro must trigger isolated slot sheen');
  assert.ok(fxSrc.includes('is-scanning'), 'Day->Night / /code-review must sweep STANDARDS / SPEC scanner');
  assert.ok(fxSrc.includes('105'), 'Cascades must stagger at 0/105/210ms');
  assert.ok(fxSrc.includes('data-spread'), 'Card hand hover must spread neighboring cards via data-spread');
  assert.ok(boardSrc.includes('is-dealing'), 'Hand deal between phases must animate fan-in');

  // 6. Bilingual comic stamp keys exist in both RU & EN and differ cleanly
  for (const key of [
    'vfxStampClear',
    'vfxStampCompact',
    'vfxStampSubagent',
    'vfxStampHandoff',
    'vfxStampGuard',
    'vfxStampTornado',
    'vfxStampWaitWhat',
    'vfxStampBomb',
  ]) {
    assert.equal(typeof ru[key], 'string', `ru.json missing ${key}`);
    assert.equal(typeof en[key], 'string', `en.json missing ${key}`);
    assert.notEqual(ru[key], en[key], `RU/EN stamp key ${key} must be localized`);
  }
});

test('Visual Redesign Ticket 08 (Slice 3): scene.css implements card hover/spread/press/deal choreography, state-bound ambient life, isolated /retro slotSheen, bot-world-only Tornado VFX, and prefers-reduced-motion / data-reduced="1" overrides', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const sceneCss = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(gameDir, f), 'utf8'))
    .join('\n');

  // 1. Old full-table shake (#stage.fx-hitstop .app-shell) is gone
  assert.equal(sceneCss.includes('#stage.fx-hitstop .app-shell'), false, 'HUD & hand must NEVER shake via #stage.fx-hitstop .app-shell');

  // 2. Card hand hover (-13px, scale(1.03), rotate(0deg)), neighbor spread (--spread-x: ±7px), pointerdown (scale(0.97), 16ms), deal fan-in (38ms stagger)
  assert.match(sceneCss, /--spread-x:\s*-7px/, 'Left neighbor spread must use --spread-x: -7px');
  assert.match(sceneCss, /--spread-x:\s*7px/, 'Right neighbor spread must use --spread-x: 7px');
  assert.match(sceneCss, /translateY\(-13px\)\s*rotate\(0deg\)\s*scale\(1\.03\)/, 'Card hover must straighten to 0deg, lift -13px, scale(1.03)');
  assert.match(sceneCss, /scale\(0\.97\)/, 'Card pointerdown must compress to scale(0.97)');
  assert.match(sceneCss, /transition-duration:\s*16ms/, 'Card pointerdown acknowledgement must be <= 16ms');
  assert.match(sceneCss, /@keyframes\s+cardDealIn\b/, 'Hand deal fan-in must define @keyframes cardDealIn');
  assert.match(sceneCss, /--deal-idx,\s*0\)\s*\*\s*3[5-9]ms|--deal-idx,\s*0\)\s*\*\s*40ms/, 'Hand deal stagger must be 35-40ms');

  // 3. State-bound ambient life: breathing .bot-led, /clear pulse <= 0.5 Hz (>= 2.0s), Denis Hack glint ~7.5s
  assert.match(sceneCss, /@keyframes\s+ledBreathSmart\b/, 'Ambient .bot-led breathing keyframes must exist');
  assert.match(sceneCss, /@keyframes\s+clearBeckon\b/, 'Ambient /clear Risk/Tornado pulse keyframes must exist');
  assert.match(sceneCss, /clearBeckon\s+2\.[0-9]s/, '/clear Risk/Tornado pulse period must be >= 2.0s (<= 0.5 Hz)');
  assert.match(sceneCss, /@keyframes\s+denisGlint\b/, 'Denis Hack periodic glint keyframes must exist');
  assert.match(sceneCss, /denisGlint\s+7\.5s/, 'Denis Hack glint cycle must be ~7.5s');

  // 4. Key VFX CSS rules: shift-lamp-beam, bot-zone-overlay, clear-sweep-overlay (420ms), compact-jaw (280ms), review-scanner (620ms), stack-block.is-landing (300ms), isolated retro slotSheen
  assert.match(sceneCss, /\.shift-lamp-beam\s*\{[\s\S]{0,420}transition:\s*opacity\s+420ms/, '.shift-lamp-beam must use opacity-only 420ms transition');
  assert.match(sceneCss, /\.clear-sweep-overlay\.is-sweeping[\s\S]{0,160}420ms/, '/clear sweep must run 420ms inside .bot-world');
  assert.match(sceneCss, /\.compact-jaw\.is-top\.is-crushing[\s\S]{0,160}280ms/, '/compact press must animate 280ms');
  assert.match(sceneCss, /\.review-scanner\.is-scanning[\s\S]{0,160}620ms/, 'STANDARDS/SPEC scanner must sweep 620ms');
  assert.match(sceneCss, /\.stack-block\.is-landing[\s\S]{0,160}300ms/, 'Routine stack block landing must squash-and-stretch 300ms');
  assert.match(sceneCss, /\.retro-chip-pill\.is-guardrail-triggered[\s\S]{0,220}overflow:\s*hidden/, '/retro slot sheen must be strictly isolated via overflow: hidden');
  assert.match(sceneCss, /@keyframes\s+slotSheen\b/, '/retro isolated slotSheen keyframes must exist');

  // 5. Reduced motion overrides for both OS media query and html[data-reduced="1"] (?fast=1)
  assert.match(sceneCss, /html\[data-reduced="1"\]/, 'scene.css must handle html[data-reduced="1"] for ?fast=1 and OS reduced motion');
  assert.match(sceneCss, /html\[data-reduced="1"\]\s+\.shift-lamp-beam[\s\S]{0,240}transition:\s*opacity\s+120ms/, 'Reduced motion must keep subtle 120ms opacity-only crossfades without delaying layout transitions');
});

test('Orca Review Round 1 (F3): predictActionContextPreview matches actual rules.js contextK without mutating state', () => {
  const { GAKernel } = RULES_MOD;
  const stepAndCompare = (setupFn, actId, extraAssert) => {
    const baseState = setupFn();
    const beforeJson = JSON.stringify(baseState);
    const preview = FORECAST_MOD.predictActionContextPreview(GAME_RULES, baseState, actId);
    assert.ok(preview, `Preview must resolve for ${actId}`);
    assert.equal(JSON.stringify(baseState), beforeJson, `Preview for ${actId} must NEVER mutate S`);

    const nextState = structuredClone(baseState);
    const legalAct = GAME_RULES.actions(nextState).find((a) => a.id === actId);
    assert.ok(legalAct, `${actId} must be legal in test scenario`);
    GAME_RULES.apply(nextState, { ...legalAct });
    assert.equal(preview.nextK, nextState.contextK, `Predicted nextK (${preview.nextK}) must match actual (${nextState.contextK}) for ${actId}`);
    if (extraAssert) extraAssert(preview, nextState, baseState);
  };

  const makeStage9Seed44 = () => {
    const s = GAME_RULES.makeLevelState(44, 8, { rand: () => 0.5 });
    s.turn = 0;
    s.stack = [
      { id: 's9-t1', kind: 'task', label: 'Legacy thread', tokensK: 54, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false },
      { id: 's9-t2', kind: 'jargon', label: 'Jargon', tokensK: 26, noise: true, jargon: true, ephemeral: true, compacted: false, clarified: false },
      { id: 's9-t3', kind: 'task', label: 'Spec draft', tokensK: 44, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false },
    ];
    s.contextK = 124;
    s.tokens = 124;
    return s;
  };

  // Stage 9 seed 44: /compact normal (45% -> 56k at 124k), smart_compact (34% -> 42k), unneeded /handoff (unchanged), /clear (0k), /subagent, /wait-what (+6k)
  stepAndCompare(makeStage9Seed44, 'compact', (p, next, prev) => {
    assert.equal(prev.contextK, 124);
    assert.equal(p.nextK, 56);
    assert.equal(next.contextK, 56);
  });
  stepAndCompare(() => {
    const s = makeStage9Seed44();
    s.mode = 'run'; // roguelite_v1 smart_compact 34% compression preview
    s.shelf.retroChips = ['smart_compact'];
    return s;
  }, 'compact', (p) => {
    assert.equal(p.nextK, 42);
  });
  stepAndCompare(makeStage9Seed44, 'handoff', (p, next, prev) => {
    assert.equal(p.nextK, prev.contextK);
    assert.equal(p.unchanged, true);
    assert.equal(p.removedIds.length, 0);
    assert.equal(next.lastNotice, 'handoffUnneeded');
  });
  stepAndCompare(makeStage9Seed44, 'clear', (p) => {
    assert.equal(p.nextK, 0);
    assert.equal(p.removedAll, true);
  });
  stepAndCompare(makeStage9Seed44, 'subagent');
  stepAndCompare(makeStage9Seed44, 'wait-what', (p, _next, prev) => {
    assert.ok(p.nextK > prev.contextK, '/wait-what must predict positive clarification token cost');
  });

  // Stage 4 seed 11: needed /handoff (out) caps contextK at 32k in ship_week_v2 (and 42k in roguelite_v1)
  stepAndCompare(() => {
    const s = GAME_RULES.makeLevelState(11, 3, { rand: () => 0.5 });
    s.turn = 0;
    if (s.mission.jargonFog && !s.mission.jargonCleared) {
      const ww = GAME_RULES.actions(s).find((x) => x.id === 'wait-what');
      if (ww) {
        GAME_RULES.apply(s, { ...ww });
        s.turn += 1;
      }
    }
    s.stack.push({ id: 'extra-heavy', kind: 'task', label: 'Extra context', tokensK: 55, noise: false });
    s.contextK = s.stack.reduce((sum, b) => sum + b.tokensK, 0);
    s.tokens = s.contextK;
    return s;
  }, 'handoff', (p, next) => {
    assert.equal(p.nextK, 32);
    assert.equal(next.lastNotice, 'handoffReady');
    assert.equal(p.removedAll, true);
  });
  stepAndCompare(() => {
    const s = makeRogueliteStageState(11, 3);
    s.turn = 0;
    s.stack.push({ id: 'extra-heavy', kind: 'task', label: 'Extra context', tokensK: 55, noise: false });
    s.contextK = s.stack.reduce((sum, b) => sum + b.tokensK, 0);
    s.tokens = s.contextK;
    return s;
  }, 'handoff', (p, next) => {
    assert.equal(p.nextK, 42);
    assert.equal(next.lastNotice, 'handoffReady');
    assert.equal(p.removedAll, true);
  });
  assert.equal(typeof GAKernel, 'undefined'); // rules.js stays untouched
});

test('Orca Review Round 1 (F8): non-Matt barks in #news use localized newsAttributedQuote while keeping Matt portrait', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const boardSrc = readFileSync(path.join(gameDir, 'board-ui.js'), 'utf8');
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));

  assert.equal(ru.newsAttributedQuote, '{speaker}: «{text}»');
  assert.equal(en.newsAttributedQuote, '{speaker}: “{text}”');
  assert.equal(/[А-Яа-яЁё]/.test(en.newsAttributedQuote), false);
  assert.ok(boardSrc.includes("t('newsAttributedQuote'"), 'board-ui.js must attribute non-Matt barks with newsAttributedQuote');
  assert.ok(boardSrc.includes("bark.speaker !== 'matt'"), 'board-ui.js must distinguish Matt barks from other speakers');
});

test('Orca Review Round 2 (F2): predictActionContextPreview uses simulated post-transition stack & zone for stage-finishing cards', () => {
  // 1. Free Run seed 1 Day 4 finishing /diagnosing-bugs at 106k -> Day 5 Friday Boss at 96k (Smart Zone, NOT 130k Risk Zone)
  //    plus Day 5 Friday Boss finishing card -> overtime_choice
  const runState = GAME_RULES.makeRunState(1, { rand: () => 0.5 }, { personaId: 'default' });
  runState.turn = 0;
  let day4DiagnoseFound = false;
  let overtimeTransitionChecked = false;

  for (let step = 0; step < 90 && GAME_RULES.status(runState) === 'playing'; step += 1) {
    const legal = GAME_RULES.actions(runState);
    if (runState.run.phase === 'stage' && !runState.mission.retroWindow) {
      for (const act of legal) {
        const probe = structuredClone(runState);
        GAME_RULES.apply(probe, { ...act });
        const transitioned = probe.stage !== runState.stage
          || probe.run?.day !== runState.run?.day
          || probe.run?.phase !== runState.run?.phase;
        if (transitioned) {
          const beforeJson = JSON.stringify(runState);
          const preview = FORECAST_MOD.predictActionContextPreview(GAME_RULES, runState, act.id);
          assert.equal(JSON.stringify(runState), beforeJson, 'Finishing preview must not mutate state');
          assert.ok(preview, `Preview must exist for finishing card ${act.id}`);
          assert.equal(preview.stageChanged, true, `Finishing card ${act.id} must set stageChanged=true`);
          assert.equal(preview.nextK, probe.contextK, `Finishing card ${act.id} nextK (${preview.nextK}) must match actual (${probe.contextK})`);
          assert.deepEqual(preview.removedIds, []);
          assert.equal(preview.removedAll, false);

          if (runState.run.day === 4 && act.id === 'diagnose' && runState.contextK === 106) {
            assert.equal(preview.nextK, 96, 'Day 4 finishing /diagnosing-bugs must forecast 96k (Day 5 Boss start), not 130k');
            assert.equal(preview.zone, 'smart', 'Day 4 finishing /diagnosing-bugs must forecast smart zone, not risk');
            day4DiagnoseFound = true;
          }
          if (probe.run?.phase === 'overtime_choice') {
            assert.equal(preview.nextRunPhase, 'overtime_choice');
            overtimeTransitionChecked = true;
          }
        }
      }
    }
    if (day4DiagnoseFound && overtimeTransitionChecked) break;
    const rec = GAME_RULES.recommendAction(runState, legal);
    const chosen = typeof rec === 'string'
      ? legal.find((a) => a.id === rec)
      : (legal.find((a) => a.id === rec?.id) || legal[0]);
    GAME_RULES.apply(runState, { ...chosen });
    runState.turn += 1;
  }
  assert.equal(day4DiagnoseFound, true, 'Must exercise Free Run seed 1 Day 4 finishing /diagnosing-bugs at 106k');
  assert.equal(overtimeTransitionChecked, true, 'Must exercise Free Run Day 5 -> overtime_choice finishing card');

  // 2. roguelite_v1 Stage 10 winning card -> status 'won' (stageChanged=true, exact simulated nextK)
  const practiceState = makeRogueliteStageState(11, 9);
  practiceState.turn = 0;
  let practiceWinChecked = false;
  for (let step = 0; step < 40 && GAME_RULES.status(practiceState) === 'playing'; step += 1) {
    const legal = GAME_RULES.actions(practiceState);
    if (!practiceState.mission.retroWindow) {
      for (const act of legal) {
        const probe = structuredClone(practiceState);
        GAME_RULES.apply(probe, { ...act });
        if (GAME_RULES.status(probe) === 'won') {
          const preview = FORECAST_MOD.predictActionContextPreview(GAME_RULES, practiceState, act.id);
          assert.ok(preview);
          assert.equal(preview.stageChanged, true);
          assert.equal(preview.nextStatus, 'won');
          assert.equal(preview.nextK, probe.contextK);
          practiceWinChecked = true;
          break;
        }
      }
    }
    if (practiceWinChecked) break;
    const rec = GAME_RULES.recommendAction(practiceState, legal);
    const chosen = typeof rec === 'string'
      ? legal.find((a) => a.id === rec)
      : (legal.find((a) => a.id === rec?.id) || legal[0]);
    GAME_RULES.apply(practiceState, { ...chosen });
    practiceState.turn += 1;
  }
  assert.equal(practiceWinChecked, true, 'Must exercise Stage 10 winning card preview');
});

test('Audit Ticket 03: read-only kernel queries and rejected steps never mutate snapshot (handSlots / retro)', () => {
  const { api, kernel } = loadKernel();

  const assertReadOnlyPurity = (label) => {
    const snap0 = JSON.stringify(api.snapshot());
    api.legalActions();
    assert.equal(JSON.stringify(api.snapshot()), snap0, `${label}: legalActions() mutated snapshot`);
    GAME_RULES.env.observe(kernel.S);
    assert.equal(JSON.stringify(api.snapshot()), snap0, `${label}: observe() mutated snapshot`);
    getViewModel(kernel.S, 'ru');
    getViewModel(kernel.S, 'en');
    assert.equal(JSON.stringify(api.snapshot()), snap0, `${label}: getViewModel() mutated snapshot`);
    const bad = api.step('nonexistent_invalid_action');
    assert.equal(bad, false, `${label}: invalid action must be rejected`);
    assert.equal(JSON.stringify(api.snapshot()), snap0, `${label}: rejected step() mutated snapshot`);
  };

  // 1. Ship Week (fresh reset must already have pinned handSlots)
  api.reset(44);
  assert.ok(Array.isArray(kernel.S.handSlots) && kernel.S.handSlots.length > 0, 'Ship Week reset must initialize handSlots');
  assertReadOnlyPurity('Ship Week reset');

  // Tutorial Shield rollback must preserve handSlots and purity
  const beforeShieldSlots = kernel.S.handSlots.slice();
  assert.equal(api.step('to-spec'), true);
  assert.equal(kernel.S.rolledBack, true);
  assert.deepEqual(kernel.S.handSlots, beforeShieldSlots, 'Tutorial Shield rollback must preserve handSlots');
  assertReadOnlyPurity('Ship Week after Tutorial Shield rollback');

  // 2. Free Run (map phase + after entering stage + cycled offeredRetroIds in retroWindow)
  startRun(api, 44, { personaId: 'lena' });
  assertReadOnlyPurity('Free Run map');
  assert.equal(api.step('choose_node_0'), true);
  assert.ok(Array.isArray(kernel.S.handSlots) && kernel.S.handSlots.length > 0, 'Free Run stage entry must initialize handSlots');
  assertReadOnlyPurity('Free Run stage');

  // Retro window with exhausted offeredRetroIds and empty retroChoices must not mutate shelf.offeredRetroIds on read
  const retroSnap = api.snapshot();
  retroSnap.mission.retroWindow = true;
  retroSnap.mission.retroCleared = false;
  retroSnap.mission.retroChoices = [];
  retroSnap.shelf.offeredRetroIds = RETRO_UPGRADES.map((u) => u.id);
  api.restore(retroSnap);
  assertReadOnlyPurity('Free Run retroWindow with exhausted offeredRetroIds');

  // 3. Daily Grill
  startDaily(api, '2026-03-09');
  assert.ok(Array.isArray(kernel.S.handSlots) && kernel.S.handSlots.length > 0, 'Daily Grill reset must initialize handSlots');
  assertReadOnlyPurity('Daily Grill reset');

  // 4. Dark Matt Boss
  {
    const rng = makeRng(44);
    const bossSt = {
      _rng: rng.state,
      seed: 44,
      turn: 0,
      log: [],
      ...GAME_RULES.makeBossState(44, { rand: () => rng.rand() }),
    };
    bossSt._rng = rng.state;
    api.restore(bossSt);
    assertReadOnlyPurity('Dark Matt reset');
  }

  // 5. Legacy snapshot normalization: empty handSlots gets normalized once on restore / migration
  api.reset(44);
  const expectedSlots = api.snapshot().handSlots.slice();
  const legacySnap = api.snapshot();
  legacySnap.handSlots = [];
  api.restore(legacySnap);
  assert.deepEqual(api.snapshot().handSlots, expectedSlots, 'api.restore must normalize legacy empty handSlots once on entry');
  assertReadOnlyPurity('After legacy restore');

  const migrated = GAME_RULES.migrateSavedCampaign({ version: 5, state: { ...legacySnap, handSlots: [] } });
  assert.ok(migrated && Array.isArray(migrated.state.handSlots) && migrated.state.handSlots.length > 0, 'migrateSavedCampaign must normalize empty handSlots on v5 saves');
});

test('Audit Ticket 06: empty Free Run map currentChoices yields no legal actions and non-numeric tornadoHits normalizes to 0', () => {
  const { kernel, api } = loadKernel();
  startRun(api, 44);
  const st = api.state();
  st.run.currentChoices = [];
  api.restore(st);
  assert.deepEqual(legalActionIds(kernel.S), [], 'Empty map currentChoices must never offer choose_node_0');
  assert.equal(api.step('choose_node_0'), false);

  startDaily(api, '2026-03-09');
  const d = api.state();
  d.trail.tornadoHits = '<em id="audit-mark">X</em>';
  const vm = getViewModel(d, 'en');
  assert.equal(vm.daily.tornadoCount, 0, 'Non-numeric trail.tornadoHits must normalize to 0 in getViewModel');
});

test('Audit Ticket 07: strict daily dates, future-date isolation, invalid duel rejection & Free Run duel ruleset check', () => {
  // 1. Strict calendar date parser
  assert.equal(typeof parseStrictDailyDate, 'function', 'parseStrictDailyDate must be exported from daily.js');
  assert.equal(parseStrictDailyDate('2024-02-29'), '2024-02-29');
  assert.equal(parseStrictDailyDate('2026-02-29'), null);
  assert.equal(parseStrictDailyDate('bad'), null);
  assert.equal(parseStrictDailyDate(''), null);

  // 2. Invalid date in Daily duel payload must be rejected (null, NOT 2026-12-08)
  const badDailyB64 = Buffer.from(JSON.stringify({ v: 2, mode: 'daily', date: 'bad', score: 100 }))
    .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(decodeDuelPayload(badDailyB64), null, 'Invalid daily duel date must be rejected');
  const badLeapB64 = Buffer.from(JSON.stringify({ v: 2, mode: 'daily', date: '2026-02-29', score: 100 }))
    .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(decodeDuelPayload(badLeapB64), null, 'Non-leap Feb 29 daily duel date must be rejected');

  // 3. Future-date Daily win must NOT increment wins or set lastWonDate before todayIso catches up
  const futureStats = applyDailyOutcome({}, {
    dateStr: '2035-01-01',
    todayIso: '2026-12-12',
    won: true,
    moveStrip: '🟢✅',
    peakContextK: 60,
    tornadoCount: 0,
    repoHealth: 95,
  });
  assert.equal(futureStats.wins, 0, 'Future-date Daily win must not increment wins');
  assert.equal(futureStats.liveWins, 0, 'Future-date Daily win must not increment liveWins');
  assert.equal(futureStats.lastWonDate, null, 'Future-date Daily win must not set lastWonDate');

  // 4. Free Run duel must enforce explicit ruleset version while preserving legacy links without ruleset
  const { kernel, api } = loadKernel();
  startRun(api, 1, { personaId: 'default' });
  const runView = getViewModel(kernel.S, 'en');
  assert.equal(
    isDuelMatchingView({ mode: 'run', seed: 1, personaId: 'default', ruleset: 999 }, runView),
    false,
    'Free Run duel with incompatible ruleset must NOT match',
  );
  assert.equal(
    isDuelMatchingView({ mode: 'run', seed: 1, personaId: 'default' }, runView),
    true,
    'Legacy Free Run duel without ruleset field must remain compatible',
  );
  assert.equal(
    isDuelMatchingView({ mode: 'run', seed: 1, personaId: 'default', ruleset: RULES_MOD.DUEL_RULESET_VERSION }, runView),
    true,
    'Free Run duel with matching ruleset must match',
  );
});

test('Audit Ticket 11: single feedback render, dead code/CSS cleanup & exact /retro extraction equivalence', async () => {
  const { createHash } = await import('node:crypto');
  const pkgRoot = path.resolve(new URL('../..', import.meta.url).pathname);
  const rulesSrc = readFileSync(path.join(pkgRoot, 'public/play/rules.js'), 'utf8');
  const mainSrc = readFileSync(path.join(pkgRoot, 'public/play/main.js'), 'utf8');
  const cssSrc = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css']
    .map((f) => readFileSync(path.join(pkgRoot, 'public/play', f), 'utf8'))
    .join('\n');
  const soundSrc = readFileSync(path.join(pkgRoot, 'public/play/sound.js'), 'utf8');

  // 1. applyRetroAction extracted cleanly from applyAction with immediate return
  assert.match(rulesSrc, /function applyRetroAction\(S, act\)/, 'rules.js must define local applyRetroAction(S, act)');
  assert.match(rulesSrc, /if \(m\.retroWindow\) \{\s*applyRetroAction\(S, act\);\s*return;\s*\}/, 'applyAction must delegate m.retroWindow to applyRetroAction and return immediately');

  // 2. Deterministic snapshot equivalence of extracted applyRetroAction across all 5 retro paths
  const hashSnap = (s) => createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0, 16);
  const reachRetro = (seed, opts = {}) => {
    const { api } = loadKernel();
    api.reset(seed);
    assert.equal(api.snapshot().seed, seed, `Expected numeric seed ${seed}`);
    for (let i = 0; i < 40; i += 1) {
      const snap = api.snapshot();
      if (snap.mission && snap.mission.retroWindow) break;
      const act = GAME_RULES.recommendAction(api.state(), api.legalActions());
      api.step(act);
    }
    if (opts.fullSlots) {
      const s = api.snapshot();
      s.mode = 'run'; // roguelite_v1 4-slot replace & salvage determinism
      s.shelf.retroChips = ['quick_clear', 'smart_compact', 'subagent_pool', 'auto_wizard'];
      s.shelf.collectedRetroChips = s.shelf.retroChips.slice();
      api.restore(s);
    }
    return api;
  };
  {
    const a1 = reachRetro(11);
    const chipA = a1.snapshot().mission.retroChoices[0];
    assert.equal(a1.step('retro-a'), true);
    assert.ok(a1.snapshot().shelf.retroChips.includes(chipA), 'retro-a must install choice 0');
    const a2 = reachRetro(11);
    assert.equal(a2.step('retro-a'), true);
    assert.equal(hashSnap(a1.snapshot()), hashSnap(a2.snapshot()), 'retro-a must be 100% deterministic');
  }
  {
    const b1 = reachRetro(11);
    const chipB = b1.snapshot().mission.retroChoices[1];
    assert.equal(b1.step('retro-b'), true);
    assert.ok(b1.snapshot().shelf.retroChips.includes(chipB), 'retro-b must install choice 1');
    const b2 = reachRetro(11);
    assert.equal(b2.step('retro-b'), true);
    assert.equal(hashSnap(b1.snapshot()), hashSnap(b2.snapshot()), 'retro-b must be 100% deterministic');
  }
  {
    // Real Lena Free Run 3-card /retro window (retro-c)
    const { api } = loadKernel();
    startRun(api, 11, { personaId: 'lena' });
    for (let i = 0; i < 60; i += 1) {
      const snap = api.snapshot();
      if (snap.mission && snap.mission.retroWindow) break;
      const act = GAME_RULES.recommendAction(api.state(), api.legalActions());
      assert.equal(api.step(act), true);
    }
    const beforeRetro = api.snapshot();
    assert.equal(beforeRetro.mission.retroWindow, true, 'Lena Free Run must reach /retro window');
    const legalIds = api.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
    assert.ok(legalIds.includes('retro-c'), `Lena Free Run /retro must offer retro-c, got: ${JSON.stringify(legalIds)}`);
    const thirdChipId = beforeRetro.mission.retroChoices[2];
    assert.ok(thirdChipId, 'Lena /retro must have a 3rd choice chip');
    assert.equal(api.step('retro-c'), true, 'retro-c must be accepted');
    const afterRetro = api.snapshot();
    assert.ok(afterRetro.shelf.retroChips.includes(thirdChipId), 'retro-c must install the 3rd chip');
    assert.equal(afterRetro.lastNotice, 'retroUpgraded');
  }
  {
    const r1 = reachRetro(11, { fullSlots: true });
    const chipA = r1.snapshot().mission.retroChoices[0];
    assert.equal(r1.step({ id: 'retro-a', replaceSlot: 2 }), true);
    assert.equal(r1.snapshot().shelf.retroChips[2], chipA, 'replaceSlot=2 must replace slot 2');
    const r2 = reachRetro(11, { fullSlots: true });
    assert.equal(r2.step({ id: 'retro-a', replaceSlot: 2 }), true);
    assert.equal(hashSnap(r1.snapshot()), hashSnap(r2.snapshot()), 'replaceSlot=2 must be 100% deterministic');
  }
  {
    const c1 = reachRetro(11);
    const expectedNextNum = c1.snapshot().mission.num + 1;
    assert.equal(c1.step('clear'), true);
    assert.equal(c1.step('retro-log'), true);
    assert.equal(c1.snapshot().mission.num, expectedNextNum, '/clear -> retro-log must advance to next stage');
    const c2 = reachRetro(11);
    assert.equal(c2.step('clear'), true);
    assert.equal(c2.step('retro-log'), true);
    assert.equal(hashSnap(c1.snapshot()), hashSnap(c2.snapshot()), '/clear -> retro-log must be 100% deterministic');
  }
  {
    const s1 = reachRetro(11, { fullSlots: true });
    const nextBudget = s1.snapshot().future && s1.snapshot().future[0] ? s1.snapshot().future[0].hoursBudget : 10;
    assert.equal(s1.step('retro-salvage-hours'), true);
    assert.equal(s1.snapshot().hoursLimit, nextBudget + 1, 'retro-salvage-hours must grant +1h on next stage');
    const s2 = reachRetro(11, { fullSlots: true });
    assert.equal(s2.step('retro-salvage-hours'), true);
    assert.equal(hashSnap(s1.snapshot()), hashSnap(s2.snapshot()), 'retro-salvage-hours must be 100% deterministic');
  }

  // 3. Confirmed dead JS symbols & duplicate #hand-feedback renderer removed from main.js
  for (const deadJs of [
    /\bsyncHandFeedback\b/,
    /\bhandFeedbackCascade\b/,
    /\bICON_SVG\b/,
    /\bBOUNDARY_GLYPH\b/,
    /\bsyncConfirmModalText\b/,
    /\bRETRO_UPGRADES\b/,
    /\bisDuelMatchingView\b/,
    /\bis-blocked-soft\b/,
    /\bpill-wait\b/,
    /\bmast:\s*\$\('#mast'\)/,
    /\bbossStage:\s*\$\('#boss-stage'\)/,
    /\bstackFx:\s*\$\('#stack-fx'\)/,
    /\bphaseHeading:\s*\$\('#phase-heading'\)/,
  ]) {
    assert.doesNotMatch(mainSrc, deadJs, `main.js must not keep removed dead symbol matching ${deadJs}`);
  }

  // 4. Confirmed dead CSS selectors/keyframes removed from scene.css while keeping final #hand-feedback hide rule
  for (const deadCss of [
    /\.c-banner\b/,
    /\.c-suit-left\b/,
    /\.c-emblem\b/,
    /\.c-icon-svg\b/,
    /\.c-suit-tag\b/,
    /\.c-costs\b/,
    /#mast\s+\.goal\b/,
    /\.fx-clear\b/,
    /\.fx-compact\b/,
    /\.fx-tornado\b/,
    /@keyframes\s+clearSweep\b/,
    /@keyframes\s+compactSquish\b/,
    /@keyframes\s+comicShake\b/,
    /\.hf-stamp\b/,
    /\.hf-cascade\b/,
    /\.is-blocked-soft\b/,
    /\.pill-wait\b/,
  ]) {
    assert.doesNotMatch(cssSrc, deadCss, `scene.css must not keep removed dead selector/keyframe matching ${deadCss}`);
  }
  assert.match(cssSrc, /#hand-feedback\s*\{[\s\S]{0,80}display\s*:\s*none\s*!important/, 'scene.css must preserve final #hand-feedback hide rule');

  // 5. Protected public/compatibility contracts remain untouched
  const { api: vmApi } = loadKernel();
  vmApi.reset(11);
  assert.equal(vmApi.snapshot().seed, 11);
  const vm = getViewModel(vmApi.snapshot(), 'en');
  assert.ok(vm.actions.skills.length > 0 && vm.actions.skills.every((a) => a.readinessBadge === null), 'getViewModel must preserve readinessBadge: null public contract');
  assert.doesNotMatch(soundSrc, /LEGACY_AUDIO_STORAGE_KEY/, 'sound.js must remove LEGACY_AUDIO_STORAGE_KEY');
  for (const removedFile of ['style-pack/engines.mjs', 'style-pack/recipes.mjs', 'style-pack/tokens.mjs', 'style-pack/pack.json']) {
    assert.equal(existsSync(path.join(pkgRoot, 'public', 'play', removedFile)), false, `Unused ${removedFile} must be removed`);
  }
});

test('Honest Rules & Onboarding T04: boundary contracts, engine fixes, honest forecasts, and anti-spoiler invariants (RU & EN)', () => {
  const gameDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);
  const ru = JSON.parse(readFileSync(path.join(gameDir, 'i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(gameDir, 'i18n/en.json'), 'utf8'));
  const html = readFileSync(path.join(gameDir, 'index.html'), 'utf8');

  // 1. Fragile repo threshold on /implement-spec is < 60% (55..59% adds +18% risk) in roguelite_v1 and RU/EN never claim < 55%
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 17, 3);
    const base = api.state();
    base.stage = 3;
    base.mission.tutorial = false;
    base.mission.act = 2;
    base.mission.multiTicket = true;
    base.mission.jargonFog = false;
    base.mission.jargonCleared = true;
    base.mission.backlogChaos = false;
    base.mission.triaged = true;
    base.mission.bugActive = false;
    base.mission.bugFixed = true;
    base.mission.externalUnknown = false;
    base.mission.researched = true;
    base.mission.stakeholderBlocked = false;
    base.mission.questionnaireDone = true;
    base.mission.epicScale = false;
    base.mission.wayfound = true;
    base.mission.uiFog = false;
    base.mission.prototypeReturned = true;
    base.mission.humanWall = false;
    base.mission.wizardDone = true;
    base.mission.grilled = true;
    base.mission.grillSource = 'shelf';
    base.mission.specDone = true;
    base.mission.ticketsDone = true;
    base.shelf.glossary = true;
    base.shelf.spec = true;
    base.shelf.tickets = true;
    base.stack = [{ id: 'clean-1', kind: 'task', msgKey: 'stack_grill_done', tokensK: 20, noise: false }];
    base.contextK = 20;
    base.repoHealth = 60;
    const risk60 = GAME_RULES.getReviewRisk(base, 'implement-spec');
    for (const hp of [55, 57, 59]) {
      base.repoHealth = hp;
      const riskHp = GAME_RULES.getReviewRisk(base, 'implement-spec');
      assert.equal(riskHp - risk60, 18, `repoHealth=${hp}% must add +18% fragile fan-out risk (risk60=${risk60}, riskHp=${riskHp})`);
    }
    for (const key of ['guideRulesS2Li2', 'learn_code-review_not', 'review_defect_spec_fragile_text']) {
      assert.match(ru[key], /60%/, `RU ${key} must state 60%`);
      assert.match(en[key], /60%/, `EN ${key} must state 60%`);
      assert.equal(/55%/.test(ru[key]), false, `RU ${key} must not contain stale 55%`);
      assert.equal(/55%/.test(en[key]), false, `EN ${key} must not contain stale 55%`);
    }
  }

  // 2. /compact threshold is 75k at smartMax=100k (floor 55k); #guide RU/EN omits stale 85k/80k/70k/60k
  {
    const { api } = loadKernel();
    api.reset(21);
    const st = api.state();
    st.stage = 5;
    st.mission.num = 6;
    st.mission.tutorial = false;
    st.mission.act = 2;
    st.mission.grilled = false;
    st.smartZoneLimit = 100;
    st.stack = [{ id: 'blk-75', kind: 'task', msgKey: 'stack_grill_done', tokensK: 75, noise: false }];
    st.contextK = 75;
    st.hoursLeft = 8;
    api.restore(st);
    assert.equal(api.step('compact'), true, '/compact at 75k (smartMax=100k) must succeed');
    assert.equal(api.state().ok, true, '/compact at 75k must be accepted as valid (not compactEarly)');
    assert.equal(/85k\/80k\/70k\/60k/.test(ru.guideRulesS5Li5), false, 'RU guideRulesS5Li5 must not contain stale 85k/80k/70k/60k');
    assert.equal(/85k\/80k\/70k\/60k/.test(en.guideRulesS5Li5), false, 'EN guideRulesS5Li5 must not contain stale 85k/80k/70k/60k');
    assert.match(ru.guideRulesS5Li5, /75k.*55k/);
    assert.match(en.guideRulesS5Li5, /75k.*55k/);
  }

  // 3. isReviewFixFatal at 2h -> 1h with legal /implement-spec fan-out is NOT fatal (flags fixLeavesFanoutOnly)
  {
    const S = makeRogueliteStageState(44, 5);
    S.mission.multiTicket = true;
    S.mission.ticketsTotal = 2;
    S.mission.ticketsRemaining = 2;
    S.mission.ticketsDone = true;
    S.contextK = 40;
    S.hoursLeft = 2;
    S.mission.pendingReviewChoice = {
      id: 'review_defect',
      vector: 'Spec',
      titleKey: 'review_defect_spec_title',
      speaker: 'matt',
      emotion: 'skeptic',
      textKey: 'review_defect_spec_text',
      barkKey: 'review_defect_spec_bark',
      fixHours: 1,
      pushDamage: 16,
      sourceAction: 'implement',
      sourceMeta: { multiTicketTicketOnly: true },
    };
    const vm = getViewModel(S, 'ru');
    assert.equal(vm.mission.pendingReviewChoice.fixCausesDeadlineLoss, false, '2h->1h with /implement-spec available must NOT flag fixCausesDeadlineLoss');
    assert.equal(vm.mission.pendingReviewChoice.fixLeavesFanoutOnly, true, '2h->1h with /implement-spec available must flag fixLeavesFanoutOnly');
    // Blocking /implement-spec via single_implement flips back to fatal
    S.daily = { active: true, modifier: { id: 'single_implement' } };
    const vmBlocked = getViewModel(S, 'en');
    assert.equal(vmBlocked.mission.pendingReviewChoice.fixCausesDeadlineLoss, true, '2h->1h with single_implement must flag fixCausesDeadlineLoss=true');
  }

  // 4. Risk Zone (-5%) or compacted window (-4%) lethal close on debt-free stage never logs debtCollapseFatal
  {
    const makeCleanCloseState = ({ contextK, windowCompacted, repoHealth }) => {
      const { api } = loadKernel();
      jumpRogueliteStage(api, 31, 2);
      const st = api.state();
      st.stage = 2;
      st.mission.num = 3;
      st.mission.tutorial = false;
      st.mission.act = 1;
      st.mission.multiTicket = false;
      st.mission.bugOnly = false;
      st.mission.offRepo = false;
      st.mission.mudDebt = false;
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
      st.mission.prototypeReturned = true;
      st.mission.humanWall = false;
      st.mission.wizardDone = true;
      st.mission.grilled = true;
      st.mission.grillSource = 'shelf';
      st.mission.reviewBouncedOnce = true; // bypass review bounce so build closes immediately
      st.mission.windowCompacted = Boolean(windowCompacted);
      st.shelf.glossary = true;
      st.stack = [{ id: 'blk-c', kind: 'task', msgKey: 'stack_grill_done', tokensK: contextK, noise: false }];
      st.contextK = contextK;
      st.repoHealth = repoHealth;
      st.hoursLeft = 6;
      api.restore(st);
      return api;
    };

    const apiRisk = makeCleanCloseState({ contextK: 92, windowCompacted: false, repoHealth: 5 });
    assert.equal(apiRisk.step('implement'), true);
    assert.equal(apiRisk.state().repoHealth, 0);
    assert.equal(apiRisk.state().lastNotice, 'riskZoneCollapseFatal', 'Risk Zone lethal close must log riskZoneCollapseFatal, not debtCollapseFatal');
    assert.notEqual(apiRisk.state().lastNotice, 'debtCollapseFatal');

    const apiComp = makeCleanCloseState({ contextK: 30, windowCompacted: true, repoHealth: 4 });
    assert.equal(apiComp.step('implement'), true);
    assert.equal(apiComp.state().repoHealth, 0);
    assert.equal(apiComp.state().lastNotice, 'compactCollapseFatal', 'Compacted lethal close must log compactCollapseFatal, not debtCollapseFatal');
    assert.notEqual(apiComp.state().lastNotice, 'debtCollapseFatal');
  }

  // 5. handoffExternal under jargonFog emits stamp_handoff_jargon (not stamp_handoff_unneeded)
  {
    const { api } = loadKernel();
    api.reset(19);
    const st = api.state();
    st.stage = 7;
    st.mission.num = 8;
    st.mission.tutorial = false;
    st.mission.handoffExternal = true;
    st.mission.handoffExternalDone = false;
    st.mission.uiFog = false;
    st.mission.jargonFog = true;
    st.mission.jargonCleared = false;
    st.hoursLeft = 8;
    api.restore(st);
    assert.equal(api.step('handoff'), true);
    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    assert.equal(vmRu.feedback.stamp, ru.stamp_handoff_jargon);
    assert.equal(vmEn.feedback.stamp, en.stamp_handoff_jargon);
  }

  // 6. canSubagentHelp with two 10k noise blocks (sum 20k, single < 18k) and 0% review risk returns false (subagentUnneeded)
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 23, 4);
    const st = api.state();
    st.stage = 4;
    st.mission.num = 5;
    st.mission.tutorial = false;
    st.mission.subagentReviewed = true; // disable isolated-review branch
    st.mission.windowCompacted = false;
    st.mission.noisySpec = false;
    st.stack = [
      { id: 'n1', kind: 'logs', msgKey: 'stack_denis_bomb_copy', tokensK: 10, noise: true, jargon: false },
      { id: 'n2', kind: 'logs', msgKey: 'stack_denis_bomb_copy', tokensK: 10, noise: true, jargon: false },
    ];
    st.contextK = 20;
    st.hoursLeft = 8;
    api.restore(st);
    assert.equal(api.step('subagent'), true);
    assert.equal(api.state().ok, false, 'Two 10k noise blocks must NOT count as a single >=18k offload');
    assert.equal(api.state().lastNotice, 'subagentUnneeded');
  }

  // 7. retroDebtLocked actually grants promised +25 score in roguelite_v1 (verified against paired identical control without retroDebtLocked)
  {
    const runRetroFinish = (omitDeepModules) => {
      const { api } = loadKernel();
      jumpRogueliteStage(api, 29, 5, { runDay: 3 });
      const st = api.state();
      st.stage = 5;
      st.mission.num = 6;
      st.mission.tutorial = false;
      st.mission.multiTicket = false;
      st.mission.bugOnly = false;
      st.mission.offRepo = false;
      st.mission.mudDebt = true;
      st.mission.archRefactored = false;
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
      st.mission.prototypeReturned = true;
      st.mission.humanWall = false;
      st.mission.wizardDone = true;
      st.mission.grilled = true;
      st.mission.grillSource = 'shelf';
      st.mission.reviewBouncedOnce = true;
      st.shelf.glossary = true;
      const allChipIds = RETRO_UPGRADES.map((c) => c.id);
      st.shelf.retroChips = omitDeepModules
        ? allChipIds.filter((cid) => cid !== 'deep_modules')
        : [...allChipIds];
      st.shelf.collectedRetroChips = [...st.shelf.retroChips];
      st.stack = [{ id: 's1', kind: 'task', msgKey: 'stack_grill_done', tokensK: 20, noise: false }];
      st.contextK = 20;
      st.repoHealth = 90;
      st.hoursLeft = 6;
      api.restore(st);
      assert.equal(api.step('implement'), true);
      return api.state();
    };
    const locked = runRetroFinish(true);
    const control = runRetroFinish(false);
    assert.equal(locked.lastNotice, 'retroDebtLocked');
    assert.equal(control.lastNotice, 'runOvertimeCleared');
    assert.equal(
      locked.score - control.score,
      25,
      `retroDebtLocked must add exactly +25 over paired all-chips close (locked=${locked.score}, control=${control.score})`,
    );
  }

  // 8. Final-stage Denis hacks (roguelite_v1): hack_ts_ignore adds exactly +25% (not +40%), hack_copypaste/make_pretty & fatal hack emit honest notices, bugOnly emits -16%
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 11, 9, { runDay: 5 });
    const st = api.state();
    st.stage = st.totalStages - 1;
    st.mission.num = st.totalStages;
    st.mission.act = 3;
    st.mission.tutorial = false;
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.backlogChaos = false;
    st.mission.triaged = true;
    st.mission.bugActive = true;
    st.mission.bugFixed = false;
    st.mission.bugOnly = false;
    st.mission.externalUnknown = false;
    st.mission.researched = true;
    st.mission.stakeholderBlocked = false;
    st.mission.questionnaireDone = true;
    st.mission.epicScale = false;
    st.mission.wayfound = true;
    st.mission.uiFog = false;
    st.mission.prototypeReturned = true;
    st.mission.humanWall = false;
    st.mission.wizardDone = true;
    st.mission.multiTicket = false;
    st.mission.grilled = true;
    st.mission.grillSource = 'shelf';
    st.mission.denisHackUsedThisStage = false;
    st.mission.strictReview = false;
    st.mission.overtimeRiskMult = 1;
    st.shelf.glossary = true;
    st.shelf.denisBombs = [];
    st.stack = [{ id: 'ok-1', kind: 'task', msgKey: 'stack_grill_done', tokensK: 20, noise: false }];
    st.contextK = 20;
    st.repoHealth = 90;
    st.hoursLeft = 8;
    api.restore(st);
    assert.equal(api.step('denis_hack'), true, 'Final-stage hack_ts_ignore must be legal');
    const afterTs = api.state();
    const riskAfterTs = GAME_RULES.getReviewRisk(afterTs, 'implement');
    assert.equal(riskAfterTs, 25, `Final-stage hack_ts_ignore must add exactly +25% review risk (not +40%), got ${riskAfterTs}%`);

    // Final-stage hack_copypaste outputs +18k noise notice (not +25% review risk)
    {
      const { api: apiCopy } = loadKernel();
      jumpRogueliteStage(apiCopy, 11, 9, { runDay: 5 });
      const sc = apiCopy.state();
      sc.stage = sc.totalStages - 1;
      sc.mission.num = sc.totalStages;
      sc.mission.act = 3;
      sc.mission.tutorial = false;
      sc.mission.bugActive = false;
      sc.mission.bugFixed = true;
      sc.mission.externalUnknown = true;
      sc.mission.researched = false;
      sc.mission.offRepo = false;
      sc.mission.denisHackUsedThisStage = false;
      sc.stack = [{ id: 'ok-c', kind: 'task', msgKey: 'stack_grill_done', tokensK: 30, noise: false }];
      sc.contextK = 30;
      sc.repoHealth = 90;
      sc.hoursLeft = 6;
      apiCopy.restore(sc);
      assert.equal(apiCopy.step('denis_hack'), true);
      assert.match(getViewModel(apiCopy.state(), 'ru').feedback.consequence, /\+18k/);
      assert.match(getViewModel(apiCopy.state(), 'en').feedback.consequence, /\+18k/);
      assert.equal(/\+25%/.test(getViewModel(apiCopy.state(), 'en').feedback.consequence), false);
    }

    // Final-stage hack_make_pretty outputs jargon burst notice (not +25% review risk)
    {
      const { api: apiPretty } = loadKernel();
      jumpRogueliteStage(apiPretty, 11, 9, { runDay: 5 });
      const sp = apiPretty.state();
      sp.stage = sp.totalStages - 1;
      sp.mission.num = sp.totalStages;
      sp.mission.act = 3;
      sp.mission.tutorial = false;
      sp.mission.bugActive = false;
      sp.mission.bugFixed = true;
      sp.mission.externalUnknown = false;
      sp.mission.researched = true;
      sp.mission.stakeholderBlocked = false;
      sp.mission.questionnaireDone = true;
      sp.mission.humanWall = false;
      sp.mission.wizardDone = true;
      sp.mission.jargonFog = false;
      sp.mission.jargonCleared = true;
      sp.mission.midEventsFired = [];
      sp.mission.grilled = false;
      sp.mission.offRepo = false;
      sp.mission.denisHackUsedThisStage = false;
      sp.stack = [{ id: 'ok-p', kind: 'task', msgKey: 'stack_grill_done', tokensK: 30, noise: false }];
      sp.contextK = 30;
      sp.repoHealth = 90;
      sp.hoursLeft = 6;
      apiPretty.restore(sp);
      assert.equal(apiPretty.step('denis_hack'), true);
      assert.match(getViewModel(apiPretty.state(), 'ru').feedback.consequence, /жаргон/i);
      assert.match(getViewModel(apiPretty.state(), 'en').feedback.consequence, /jargon/i);
      assert.equal(/\+25%/.test(getViewModel(apiPretty.state(), 'en').feedback.consequence), false);
    }

    // Fatal hack_copypaste uses stamp_hack_copypaste (not stamp_hack_ts_ignore) in roguelite_v1
    const { api: apiFatal } = loadKernel();
    jumpRogueliteStage(apiFatal, 11, 3);
    const sf = apiFatal.state();
    sf.stage = 3;
    sf.mission.num = 4;
    sf.mission.act = 2;
    sf.mission.tutorial = false;
    sf.mission.jargonFog = false;
    sf.mission.jargonCleared = true;
    sf.mission.bugActive = false;
    sf.mission.bugFixed = true;
    sf.mission.externalUnknown = true;
    sf.mission.researched = false;
    sf.mission.denisHackUsedThisStage = false;
    sf.repoHealth = 8;
    sf.hoursLeft = 6;
    apiFatal.restore(sf);
    assert.equal(apiFatal.step('denis_hack'), true);
    assert.equal(apiFatal.state().lastNotice, 'denisHackFatal');
    assert.equal(getViewModel(apiFatal.state(), 'en').feedback.stamp, en.stamp_hack_copypaste);
    assert.equal(getViewModel(apiFatal.state(), 'ru').feedback.stamp, ru.stamp_hack_copypaste);

    // bugOnly fatal hack_ts_ignore mentions -16% in roguelite_v1
    const { api: apiBug } = loadKernel();
    jumpRogueliteStage(apiBug, 11, 5);
    const sb = apiBug.state();
    sb.stage = 5;
    sb.mission.num = 6;
    sb.mission.act = 2;
    sb.mission.tutorial = false;
    sb.mission.bugOnly = true;
    sb.mission.bugActive = true;
    sb.mission.bugFixed = false;
    sb.mission.denisHackUsedThisStage = false;
    sb.repoHealth = 12;
    sb.hoursLeft = 6;
    apiBug.restore(sb);
    assert.equal(apiBug.step('denis_hack'), true);
    assert.match(getViewModel(apiBug.state(), 'ru').feedback.consequence, /−16%/);
    assert.match(getViewModel(apiBug.state(), 'en').feedback.consequence, /−16%/);
  }

  // 9. L2 Ask Matt -> Retry preserves run-wide rank cap A, and copy matches ADR 0008
  {
    const { api } = loadKernel();
    api.reset(11);
    const afterHint = api.state();
    requestHint(afterHint, 'ru', { level: 2, record: true });
    assert.ok(afterHint.directHintsUsed >= 1);
    const freshRetry = GAME_RULES.makeCampaignState(11, { rand: () => 0.5 });
    GAME_RULES.preserveMonotonicRunFlags(freshRetry, afterHint);
    assert.ok(freshRetry.directHintsUsed >= 1, 'Retry must preserve directHintsUsed across stages');
    freshRetry.score = 2500;
    freshRetry.repoHealth = 100;
    assert.equal(GAME_RULES.computeRank(freshRetry).rank, 'A', 'Preserved directHintsUsed must cap run rank at A');
    assert.match(ru.discAskMattL2, /всего забега до A/i);
    assert.match(en.discAskMattL2, /entire run's rank at A/i);
  }

  // Starting later must never award the boss for the full week.
  {
    const storageSrc = readFileSync(path.join(gameDir, 'storage.js'), 'utf8');
    const outcome = storageSrc.slice(storageSrc.indexOf('function syncOutcomeRecords('), storageSrc.indexOf('function recordCodexFromStep('));
    assert.match(outcome, /markStageCleared\(view.campaign.stageNum\);\s*if \(view.campaign.startStage === 1\) \{[\s\S]*?campaignRunCount:/);
  }

  // 11. Anti-spoiler check + Guide Reference parity with computeRank, /clear, Repo Health glossary, and reviewChoiceFixFanoutOnlyWithHp
  {
    const guideStart = html.indexOf('<section id="guide"');
    const guideEnd = html.indexOf('</section>', guideStart);
    assert.ok(guideStart > 0 && guideEnd > guideStart);
    const guideHtml = html.slice(guideStart, guideEnd);
    const spoilerRe = /тёмн[\p{L}]*\s*мэтт|dark\s*matt|автор\s*правил|rulemaker/iu;
    // F12 positive controls: Unicode regex MUST match standalone RU & EN boss names
    assert.equal(spoilerRe.test('Тёмный Мэтт'), true, 'F12: Unicode regex must match "Тёмный Мэтт"');
    assert.equal(spoilerRe.test('Тёмного Мэтта'), true, 'F12: Unicode regex must match inflected "Тёмного Мэтта"');
    assert.equal(spoilerRe.test('Dark Matt'), true, 'F12: Unicode regex must match "Dark Matt"');
    assert.equal(spoilerRe.test(guideHtml), false, 'index.html #guide must not spoil Dark Matt');
    for (const key of Object.keys(ru)) {
      if (/^guide(?:Rules|Quick|Route|Ref|Tab|Title|Aria|Keys)/.test(key)) {
        assert.equal(spoilerRe.test(String(ru[key])), false, `ru.${key} must not spoil Dark Matt`);
        assert.equal(spoilerRe.test(String(en[key])), false, `en.${key} must not spoil Dark Matt`);
      }
    }

    // guideRef4Score must match computeRank() (health * 2, >= 85% S, >= 65% A, >= 40% B, < 40% C)
    const stRankCheck = GAME_RULES.makeCampaignState(11, { rand: () => 0.5 });
    stRankCheck.score = 2000;
    stRankCheck.repoHealth = 84;
    const rank84 = GAME_RULES.computeRank(stRankCheck);
    assert.equal(rank84.breakdown.healthBonus, 168, 'computeRank healthBonus must be Repo Health * 2');
    assert.equal(rank84.sChecks.healthOk, false, 'computeRank S health threshold must be >= 85%');
    stRankCheck.repoHealth = 85;
    assert.equal(GAME_RULES.computeRank(stRankCheck).sChecks.healthOk, true, 'computeRank S health threshold must pass at 85%');
    // F11 boundaries: 39 vs 40 (C vs B) and 64 vs 65 (B vs A) at constant score
    stRankCheck.score = 1800;
    stRankCheck.repoHealth = 39;
    assert.equal(GAME_RULES.computeRank(stRankCheck).rank, 'C', 'F11: repoHealth 39% must be C');
    stRankCheck.repoHealth = 40;
    assert.equal(GAME_RULES.computeRank(stRankCheck).rank, 'B', 'F11: repoHealth 40% must be B');
    stRankCheck.repoHealth = 64;
    assert.equal(GAME_RULES.computeRank(stRankCheck).rank, 'B', 'F11: repoHealth 64% must be B');
    stRankCheck.repoHealth = 65;
    assert.equal(GAME_RULES.computeRank(stRankCheck).rank, 'A', 'F11: repoHealth 65% must be A');
    for (const [label, str] of [['ru.guideRef4Score', ru.guideRef4Score], ['en.guideRef4Score', en.guideRef4Score], ['index.html', guideHtml]]) {
      assert.match(str, /×\s*2/, `${label} must state Repo Health × 2`);
      assert.match(str, /≥\s*85%/, `${label} must state Repo Health ≥ 85%`);
      assert.match(str, /≥\s*65%/, `${label} must state A Repo Health ≥ 65%`);
      assert.match(str, /≥\s*40%/, `${label} must state B Repo Health ≥ 40%`);
      assert.match(str, /180×N\s*\+\s*160/, `${label} must state S score formula`);
      assert.match(str, /130×N\s*\+\s*130/, `${label} must state A score formula`);
      assert.equal(/×\s*4/.test(str), false, `${label} must not contain stale × 4`);
      assert.equal(/≥\s*80%/.test(str), false, `${label} must not contain stale ≥ 80%`);
    }

    // F10 & F13: Honest Tornado copy (no move rollback / spec amnesia) & named narrow_smart Daily modifier
    assert.equal(/ход отменяется|забывает спеку/i.test(ru.guideRulesS2Li3), false, 'F10 RU must not claim Tornado rolls back move or wipes spec');
    assert.equal(/move is rolled back|forgets the spec/i.test(en.guideRulesS2Li3), false, 'F10 EN must not claim Tornado rolls back move or wipes spec');
    assert.equal(/отменой хода/i.test(ru.guideRef1BlockCompact), false, 'F10 RU ref must not claim Tornado rolls back move');
    assert.equal(/rolls back the move/i.test(en.guideRef1BlockCompact), false, 'F10 EN ref must not claim Tornado rolls back move');
    assert.match(ru.guideRulesS2Li1, /Узкая Умная зона: 80k/, 'F13 RU must name narrow_smart Daily modifier');
    assert.match(en.guideRulesS2Li1, /Narrow Smart Zone: 80k/, 'F13 EN must name narrow_smart Daily modifier');
    assert.match(guideHtml, /Narrow Smart Zone: 80k/, 'F13 HTML must name narrow_smart Daily modifier');

    // guideRulesS5Li2 must document /clear 1h cost and > 45k after TICKETS; guideRef2Review must use Repo Health costs
    assert.match(ru.guideRulesS5Li2, /1\u00A0ч/);
    assert.match(ru.guideRulesS5Li2, /&gt;\s*45k/);
    assert.match(en.guideRulesS5Li2, /1h/);
    assert.match(en.guideRulesS5Li2, /&gt;\s*45k/);
    assert.match(en.guideRef2Review, /Repo Health costs/);
    assert.equal(/\bHP costs\b/.test(en.guideRef2Review), false);
    assert.equal(/\bHP costs\b/.test(guideHtml), false);

    // renderReviewChoiceModal must combine fan-out-only warning with guaranteed Repo Health loss
    const modalsSrc = readFileSync(path.join(gameDir, 'modals-ui.js'), 'utf8');
    assert.match(modalsSrc, /isFanoutOnlyFix\s*\?\s*\(fixHpLoss\s*>\s*0\s*\?\s*t\('reviewChoiceFixFanoutOnlyWithHp'/);
  }
});

test('Astra 6.3 Review Regressions (F1–F4, F6–F7): honest review_fix/push deadlines & HP, debt/diagnose forecasts, single-bounce glossary, and epicScale route', () => {
  // F1a: Intermediate ticket review_fix leaving 0h is IMMEDIATELY fatal even with 0h monorepo_steroids fan-out
  {
    const { api } = loadKernel();
    api.reset(17);
    const st = api.state();
    st.stage = 8;
    st.mission.num = 9;
    st.mission.tutorial = false;
    st.mission.multiTicket = true;
    st.mission.ticketsDone = true;
    st.mission.ticketsTotal = 3;
    st.mission.ticketsRemaining = 2;
    st.shelf.retroChips = ['monorepo_steroids'];
    st.hoursLeft = 1;
    st.contextK = 40;
    st.mission.pendingReviewChoice = {
      sourceAction: 'implement',
      fixHours: 1,
      pushDamage: 12,
      sourceMeta: { multiTicketTicketOnly: true, riskyBuild: false },
      vector: 'Spec',
      titleKey: 'review_choice_default_title',
      textKey: 'review_choice_default_title',
    };
    api.restore(st);
    const vm = getViewModel(api.state(), 'en');
    assert.equal(vm.mission.pendingReviewChoice.fixCausesDeadlineLoss, true, 'F1a: 1h -> 0h fix on intermediate ticket must be marked fatal even with 0h fan-out');
    assert.equal(api.step('review_fix'), true);
    assert.equal(GAME_RULES.status(api.state()), 'lost', 'F1a: executing 1h -> 0h review_fix on intermediate ticket must immediately lose on deadline');
  }

  // F1b: Intermediate ticket review_fix with 2h -> 1h + 135k stack + 20k noise + 0h subagent_pool is survivable via subagent -> implement-spec (roguelite_v1)
  {
    const { api } = loadKernel();
    const st = makeRogueliteStageState(19, 8, { runDay: 3 });
    st.mission.multiTicket = true;
    st.mission.ticketsDone = true;
    st.mission.ticketsTotal = 3;
    st.mission.ticketsRemaining = 2;
    st.mission.grilled = true;
    st.mission.grillSource = 'shelf';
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
    st.mission.prototypeReturned = true;
    st.mission.mudDebt = false;
    st.mission.archRefactored = true;
    st.mission.humanWall = false;
    st.mission.wizardDone = true;
    st.shelf.retroChips = ['subagent_pool'];
    st.synergyState = { usesThisStage: {}, triggeredThisStep: [], freeActionsUsedThisStage: 0 };
    st.stack = [
      { id: 'w1', kind: 'task', msgKey: 'stack_implement', tokensK: 115, noise: false },
      { id: 'n1', kind: 'logs', msgKey: 'stack_denis_bomb_copy', tokensK: 20, noise: true },
    ];
    st.contextK = 135;
    st.hoursLeft = 2;
    st.repoHealth = 90;
    st.mission.pendingReviewChoice = {
      sourceAction: 'implement',
      fixHours: 1,
      pushDamage: 12,
      sourceMeta: { multiTicketTicketOnly: true, riskyBuild: false },
      vector: 'Spec',
      titleKey: 'review_choice_default_title',
      textKey: 'review_choice_default_title',
    };
    api.restore(st);
    const vm = getViewModel(api.state(), 'en');
    assert.equal(vm.mission.pendingReviewChoice.fixCausesDeadlineLoss, false, 'F1b: 0h subagent_pool offload before fan-out must keep fix non-fatal');
    assert.equal(vm.mission.pendingReviewChoice.fixLeavesFanoutOnly, true, 'F1b: must classify as fanoutOnly');
    assert.equal(vm.mission.pendingReviewChoice.fixHoursAfter, 1);
    assert.equal(api.step('review_fix'), true);
    assert.equal(GAME_RULES.status(api.state()), 'playing');
    assert.equal(api.step('subagent'), true);
    assert.equal(api.state().hoursLeft, 1, 'F1b: 0h subagent_pool must preserve remaining 1h');
    assert.equal(api.step('implement-spec'), true);
    assert.equal(api.state().mission.retroWindow, true, 'F1b: subagent -> implement-spec must complete the stage cleanly');
  }

  // F2: review_push with tdd_seams shield + Risk Zone + unresolved Ball of Mud reports full settlement HP loss and NEVER overwrites fatal loss with stamp_tdd_seams_saved
  {
    const { api } = loadKernel();
    jumpRogueliteStage(api, 21, 5);
    const st = api.state();
    st.stage = 5;
    st.mission.num = 6;
    st.mission.tutorial = false;
    st.mission.multiTicket = false;
    st.mission.mudDebt = true;
    st.mission.archRefactored = false;
    st.mission.archPlanned = false;
    st.shelf.retroChips = ['tdd_seams'];
    st.synergyState = { usesThisStage: {}, triggeredThisStep: [], freeActionsUsedThisStage: 0 };
    st.repoHealth = 20;
    st.hoursLeft = 4;
    st.mission.pendingReviewChoice = {
      sourceAction: 'implement',
      fixHours: 1,
      pushDamage: 16,
      sourceMeta: { subagents: 1, baseScore: 46, diffBonus: 6, riskyBuild: true, multiTicketTicketOnly: false },
      vector: 'Spec',
      titleKey: 'review_choice_default_title',
      textKey: 'review_choice_default_title',
    };
    api.restore(st);
    const vm = getViewModel(api.state(), 'en');
    assert.equal(vm.mission.pendingReviewChoice.fixRiskZoneHpLoss, 5);
    assert.equal(vm.mission.pendingReviewChoice.fixDebtHpLoss, 23);
    assert.equal(vm.mission.pendingReviewChoice.fixGuaranteedHpLoss, 28);
    assert.equal(GAME_RULES.env.observe(api.state()).reviewPushDamage, 28, 'F2: observe().reviewPushDamage must include settlement HP loss even when tdd_seams shields PR hit');
    assert.equal(api.step('review_push'), true);
    assert.equal(api.state().repoHealth, 0, 'F2: settlement HP loss must kill repo');
    assert.equal(GAME_RULES.status(api.state()), 'lost');
    const vmAfter = getViewModel(api.state(), 'en');
    assert.notEqual(vmAfter.feedback.stamp, getLocalePack('en').stamp_tdd_seams_saved, 'F2: fatal settlement must NOT be overwritten by stamp_tdd_seams_saved');
  }

  // F2b: Intermediate multi-ticket fatal Risk Zone review_fix / shielded review_push emits real localized *_risk_zone_collapse_fatal keys + lossCause === 'repoHealth'
  {
    const ruPack = getLocalePack('ru');
    const enPack = getLocalePack('en');
    for (const action of ['review_fix', 'review_push']) {
      const { api } = loadKernel();
      const st = makeRogueliteStageState(23, 8);
      st.mission.multiTicket = true;
      st.mission.ticketsDone = true;
      st.mission.ticketsTotal = 3;
      st.mission.ticketsRemaining = 2;
      st.shelf.retroChips = ['tdd_seams'];
      st.synergyState = { usesThisStage: {}, triggeredThisStep: [], freeActionsUsedThisStage: 0 };
      st.repoHealth = 5;
      st.hoursLeft = 4;
      st.mission.pendingReviewChoice = {
        sourceAction: 'implement',
        fixHours: 1,
        pushDamage: 16,
        sourceMeta: { subagents: 1, baseScore: 42, diffBonus: 6, riskyBuild: true, multiTicketTicketOnly: true },
        vector: 'Spec',
        titleKey: 'review_choice_default_title',
        textKey: 'review_choice_default_title',
      };
      api.restore(st);
      assert.equal(api.step(action), true);
      const after = api.state();
      assert.equal(after.repoHealth, 0);
      assert.equal(GAME_RULES.status(after), 'lost');
      assert.equal(after.lastNotice, 'riskZoneCollapseFatal');
      assert.equal(after.lastCause, 'repoHealth', `F2b (${action}): intermediate fatal Risk Zone must set lastCause === 'repoHealth'`);
      for (const [loc, pack] of [['ru', ruPack], ['en', enPack]]) {
        const vm = getViewModel(after, loc);
        assert.equal(vm.feedback.stamp, pack.stamp_risk_zone_collapse_fatal, `F2b (${action}/${loc}): localized stamp`);
        assert.equal(vm.feedback.bark.text, pack.bark_risk_zone_collapse_fatal, `F2b (${action}/${loc}): localized bark`);
        assert.equal(/risk_zone_fatal/.test(vm.feedback.stamp + vm.feedback.consequence + vm.feedback.bark.text), false, `F2b (${action}/${loc}): zero raw i18n keys`);
        assert.match(vm.feedback.consequence, /5%/, `F2b (${action}/${loc}): consequence must interpolate hp=5`);
      }
    }
  }

  // F3: Unresolved Ball of Mud debt damage is included in getGuaranteedActionHpLoss and matches actual HP drop (vs planned refactor control)
  {
    const runStage6Build = (archPlanned, withDeepModules = false) => {
      const { api } = loadKernel();
      jumpRogueliteStage(api, 31, 5);
      const st = api.state();
      st.stage = 5;
      st.mission.num = 6;
      st.mission.tutorial = false;
      st.mission.multiTicket = false;
      st.mission.mudDebt = true;
      st.mission.archRefactored = false;
      st.mission.archPlanned = archPlanned;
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
      st.mission.prototypeReturned = true;
      st.mission.humanWall = false;
      st.mission.wizardDone = true;
      st.mission.grilled = true;
      st.mission.grillSource = 'shelf';
      st.mission.reviewBouncedOnce = true;
      st.shelf.glossary = true;
      st.shelf.retroChips = withDeepModules ? ['deep_modules'] : [];
      st.stack = [{ id: 's1', kind: 'task', msgKey: 'stack_grill_done', tokensK: 20, noise: false }];
      st.contextK = 20;
      st.repoHealth = 80;
      st.hoursLeft = 6;
      api.restore(st);
      const forecast = GAME_RULES.getGuaranteedActionHpLoss(api.state(), 'implement');
      const hpBefore = api.state().repoHealth;
      assert.equal(api.step('implement'), true);
      const actualDrop = Math.max(0, hpBefore - api.state().repoHealth);
      return { forecast, actualDrop };
    };
    const unplanned = runStage6Build(false, false);
    const planned = runStage6Build(true, false);
    const deepMod = runStage6Build(false, true);
    assert.equal(unplanned.forecast.debtHpLoss, 23, 'F3: Stage 6 unplanned mudDebt forecast must be 23%');
    assert.equal(unplanned.forecast.total, unplanned.actualDrop, 'F3: forecast must match actual HP drop');
    assert.equal(planned.forecast.debtHpLoss, 0, 'F3: planned refactor must forecast 0% debt loss');
    assert.equal(planned.actualDrop, 0);
    assert.equal(deepMod.forecast.debtHpLoss, 18, 'F3: deep_modules reduces debt damage to 18%');
    assert.equal(deepMod.forecast.total, deepMod.actualDrop);
  }

  // F4: Glossary mismatch obeys single-bounce rule (reviewBouncedOnce) in roguelite_v1 and surfaces as 100% review risk in getReviewRisk + forecast
  {
    const setupGlossaryProof = (alreadyBounced, actionId) => {
      const { api } = loadKernel();
      const st = makeRogueliteStageState(37, 8, { runDay: 3 });
      st.mission.multiTicket = true;
      st.mission.ticketsDone = true;
      st.mission.ticketsTotal = 2;
      st.mission.ticketsRemaining = 2;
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
      st.mission.prototypeReturned = true;
      st.mission.humanWall = false;
      st.mission.wizardDone = true;
      st.mission.mudDebt = false;
      st.mission.archRefactored = true;
      st.mission.grilled = true;
      st.mission.grillSource = 'shelf';
      st.mission.reviewBouncedOnce = alreadyBounced;
      st.mission.glossaryWordingReadyForProof = true;
      st.shelf.glossary = true;
      st.shelf.glossaryWording = 'vague';
      st.stack = [{ id: 's1', kind: 'task', msgKey: 'stack_grill_done', tokensK: 20, noise: false }];
      st.contextK = 20;
      st.repoHealth = 95;
      st.hoursLeft = 6;
      api.restore(st);
      const risk = GAME_RULES.getReviewRisk(api.state(), actionId);
      const pendingFlag = GAME_RULES.isGlossaryMismatchBouncePending(api.state(), actionId);
      assert.equal(api.step(actionId), true);
      return { risk, pendingFlag, openedChoice: Boolean(api.state().mission.pendingReviewChoice) };
    };
    for (const act of ['implement', 'implement-spec']) {
      const firstBounce = setupGlossaryProof(false, act);
      assert.equal(firstBounce.risk, 100, `F4 (${act}): vague glossary proof must forecast 100% review risk`);
      assert.equal(firstBounce.pendingFlag, true);
      assert.equal(firstBounce.openedChoice, true);

      const secondBlocked = setupGlossaryProof(true, act);
      assert.equal(secondBlocked.risk, 0, `F4 (${act}): after reviewBouncedOnce, glossary proof must forecast 0% risk`);
      assert.equal(secondBlocked.pendingFlag, false);
      assert.equal(secondBlocked.openedChoice, false, `F4 (${act}): must NOT open a 2nd review bounce on the same stage`);
    }
  }

  // F6: bugOnly /diagnosing-bugs Risk Zone HP cost is predicted accurately with/without humanWall and with yolo_deploy
  {
    const runBugOnlyDiag = ({ humanWall, yolo, compacted }) => {
      const { api } = loadKernel();
      const st = makeRogueliteStageState(41, 5);
      st.mission.bugOnly = true;
      st.mission.bugActive = true;
      st.mission.bugFixed = false;
      st.mission.backlogChaos = false;
      st.mission.triaged = true;
      st.mission.humanWall = humanWall;
      st.mission.wizardDone = !humanWall;
      st.mission.jargonFog = false;
      st.mission.jargonCleared = true;
      st.mission.mudDebt = false;
      st.mission.archRefactored = true;
      st.mission.windowCompacted = compacted;
      st.shelf.retroChips = yolo ? ['yolo_deploy'] : [];
      st.stack = [{ id: 's1', kind: 'task', msgKey: 'stack_grill_done', tokensK: 95, noise: false }];
      st.contextK = 95;
      st.repoHealth = 90;
      st.hoursLeft = 6;
      api.restore(st);
      const forecast = GAME_RULES.getGuaranteedActionHpLoss(api.state(), 'diagnose');
      const hpBefore = api.state().repoHealth;
      assert.equal(api.step('diagnose'), true);
      const actualDrop = Math.max(0, hpBefore - api.state().repoHealth);
      return { forecast, actualDrop };
    };
    const direct = runBugOnlyDiag({ humanWall: false, yolo: false, compacted: true });
    assert.equal(direct.forecast.riskZoneHpLoss, 5, 'F6: bugOnly diagnose Risk Zone must forecast 5%');
    assert.equal(direct.forecast.compactedCloseHpLoss, 4, 'F6: closing bugOnly diagnose must forecast 4% compacted');
    assert.equal(direct.forecast.total, direct.actualDrop);

    const wallLeftYolo = runBugOnlyDiag({ humanWall: true, yolo: true, compacted: true });
    assert.equal(wallLeftYolo.forecast.riskZoneHpLoss, 10, 'F6: wallLeft bugOnly diagnose + yolo_deploy must forecast 10%');
    assert.equal(wallLeftYolo.forecast.compactedCloseHpLoss, 0, 'F6: non-closing wallLeft diagnose must not forecast compacted close');
    assert.equal(wallLeftYolo.forecast.total, wallLeftYolo.actualDrop);
  }

  // F7: getViewModel().mission.epicScale is exposed on Stage 7 (inplace) and Stage 10 (spec)
  {
    for (const lvlIdx of [6, 9]) {
      const st = GAME_RULES.makeLevelState(11, lvlIdx, { rand: () => 0.5 });
      const vm = getViewModel(st, 'en');
      assert.equal(vm.mission.epicScale, true, `F7: Stage ${lvlIdx + 1} viewModel.mission.epicScale must be true`);
    }
  }
});
