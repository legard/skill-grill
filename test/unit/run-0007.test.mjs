import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RETRO_UPGRADES,
  computeRank,
  evaluateOutcomeTrophies,
  getViewModel,
  hourCost,
  legalActionIds,
  observe,
  tokenCost,
} from '../../public/play/rules.js';
import { estimateMinStageHoursForCaprice } from '../../public/play/run.js';
import { createDuelPayload, buildDuelVerdictData } from '../../public/play/duels.js';
import { makePolicy } from '../../agents/policy.mjs';
import { loadKernel, simulateFreeRunKernel, startRun } from './_helpers.mjs';

const SHARED_KERNEL = loadKernel();

function playRun(seed, personaId = 'default', policyKind = 'optimal', opts = {}, maxSteps = 550) {
  const pol = makePolicy(policyKind, {
    ...opts,
    ...(opts.skipAllRetro ? { skipRetro: true } : {}),
  });
  let chipsBeforeFri = 0;
  let cursedOffered = 0;
  let cursedPicked = 0;
  let preOt6RebuildSeen = false;
  const otEvents = {};
  let debtAuditOtDays = 0;
  let debtAuditZeroEvents = 0;
  let curDay = 0;
  let curType = null;
  let curEvCount = 0;
  let prevLen = 0;

  const { S, status } = simulateFreeRunKernel(seed, {
    kernelSession: SHARED_KERNEL,
    personaId,
    policyFn: ({ observation: O, legal: l }) => {
      const act = (opts.skipAllRetro && O.retroWindow)
        ? (l.includes('retro_skip') ? 'retro_skip' : l[0])
        : pol({ observation: O, legal: l });
      if (O.retroWindow && ['retro-a', 'retro-b', 'retro-c'].includes(act)) {
        const idx = act === 'retro-a' ? 0 : (act === 'retro-b' ? 1 : 2);
        const cid = (O.retroChoices || [])[idx];
        if (RETRO_UPGRADES.find((u) => u.id === cid)?.cursed) cursedPicked += 1;
      }
      return act;
    },
    maxSteps,
    skipAllRetro: Boolean(opts.skipAllRetro),
    onStepBefore: ({ S: st, O }) => {
      if (st.run.day === 5 && st.run.phase === 'stage' && chipsBeforeFri === 0) {
        chipsBeforeFri = st.shelf.retroChips.length;
      }
      if (st.mission && st.mission.preOt6Rebuild) preOt6RebuildSeen = true;
      if (st.run.overtimeDay > 0 && st.run.phase === 'stage' && st.run.day !== curDay) {
        if (curDay > 5 && curType === 'debt_audit') {
          debtAuditOtDays += 1;
          if (curEvCount === 0) debtAuditZeroEvents += 1;
        }
        curDay = st.run.day;
        curType = st.mission.runNodeType;
        curEvCount = (st.mission.midEventsFired || []).length;
        for (const ev of (st.mission.midEventsFired || [])) {
          otEvents[ev] = (otEvents[ev] || 0) + 1;
        }
      }
      if (O.retroWindow && Array.isArray(O.retroChoices)) {
        if (O.retroChoices.some((c) => RETRO_UPGRADES.find((u) => u.id === c)?.cursed)) {
          cursedOffered += 1;
        }
      }
      prevLen = (st.mission && Array.isArray(st.mission.midEventsFired)) ? st.mission.midEventsFired.length : 0;
    },
    onStepAfter: ({ S: st }) => {
      if (st.run.overtimeDay > 0 && st.mission && Array.isArray(st.mission.midEventsFired) && st.mission.midEventsFired.length > prevLen) {
        for (let k = prevLen; k < st.mission.midEventsFired.length; k += 1) {
          const ev = st.mission.midEventsFired[k];
          otEvents[ev] = (otEvents[ev] || 0) + 1;
          curEvCount += 1;
        }
      }
    },
  });
  if (curDay > 5 && curType === 'debt_audit') {
    debtAuditOtDays += 1;
    if (curEvCount === 0) debtAuditZeroEvents += 1;
  }
  const rankObj = computeRank(S, 'en');
  return {
    S,
    status,
    won: status === 'won' || Boolean(S.run.bossDefeated),
    days: S.run.completedNodes.length,
    otDays: Math.max(0, S.run.completedNodes.length - 5),
    score: rankObj.score,
    rank: rankObj.rank,
    fiveDayRank: S.run.fiveDayRank ? S.run.fiveDayRank.rank : null,
    chipsBeforeFri,
    cursedOffered,
    cursedPicked,
    preOt6RebuildSeen,
    otEvents,
    debtAuditOtDays,
    debtAuditZeroEvents,
  };
}

test('Task 0007 AC1 (SG-AUD-04): Overtime never downgrades Friday S-rank or s_rank trophy, and seed=92 OT2 loss draws voluntary OT1 stop', () => {
  // 1. Friday S-rank stays locked as S (and keeps s_rank trophy) even when losing later in Overtime
  let verifiedSCount = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const res = playRun(seed, 'default', 'optimal', { targetOvertimeDays: 25 }, 650);
    if (res.fiveDayRank === 'S') {
      verifiedSCount += 1;
      assert.equal(res.rank, 'S', `Seed ${seed}: Friday S-rank must NEVER downgrade after losing in Overtime (got ${res.rank})`);
      const vm = getViewModel(res.S, 'en');
      assert.equal(vm.rank.rank, 'S', `Seed ${seed}: ViewModel rank must stay S`);
      assert.equal(vm.run.fiveDayRank?.rank, 'S', `Seed ${seed}: ViewModel must expose locked fiveDayRank=S`);
      const trophies = evaluateOutcomeTrophies(vm);
      assert.ok(trophies.includes('s_rank'), `Seed ${seed}: s_rank trophy must be preserved after Overtime loss`);
      assert.ok(trophies.includes('run_winner'), `Seed ${seed}: run_winner trophy must be preserved after Overtime loss`);
    }
  }
  assert.ok(verifiedSCount >= 20, `Expected >=20 Friday S-rank seeds to test lock, got ${verifiedSCount}`);

  // 2. seed=92 exact closed-day duel snapshot parity: finish_run after OT1 vs lose mid-OT2 with higher live HP
  const { kernel, api } = loadKernel();
  startRun(api, 92, { personaId: 'default' });
  const pol = makePolicy('optimal', { targetOvertimeDays: 1 });
  let steps = 0;
  while (
    api.status() === 'playing'
    && !(kernel.S.run.phase === 'overtime_choice' && kernel.S.run.completedNodes.length === 6)
    && steps < 300
  ) {
    const O = observe(kernel.S);
    const l = legalActionIds(kernel.S);
    assert.equal(api.step(pol({ observation: O, legal: l })), true);
    assert.equal(Number.isInteger(kernel.S.turn), true);
    steps += 1;
  }
  const S = api.state();
  assert.equal(S.run.phase, 'overtime_choice', 'seed=92 must reach OT1 overtime_choice');
  assert.equal(S.run.completedNodes.length, 6, 'seed=92 must have 6 closed days after OT1');
  // Simulate finishing OT1 at 96 HP and lock closed snapshot at 96 HP
  S.repoHealth = 96;
  S.run.lastClosedSnapshot.repoHealth = 96;
  S.run.lastClosedSnapshot.score = (S.score || 0) + 192;

  // Branch A: voluntary finish_run after OT1
  const { api: apiStop } = loadKernel();
  apiStop.restore(structuredClone(S));
  assert.equal(apiStop.step('finish_run'), true);
  const payloadStop = createDuelPayload(apiStop.state());

  // Branch B: enter OT2, gain live HP (96 -> 100), and lose by deadline mid-OT2
  const { kernel: kLose, api: apiLose } = loadKernel();
  apiLose.restore(structuredClone(S));
  assert.equal(apiLose.step('enter_overtime'), true);
  assert.equal(apiLose.step('choose_node_0'), true);
  kLose.S.repoHealth = 100;
  while (apiLose.status() === 'playing' && kLose.S.hoursLeft > 0) {
    assert.equal(apiLose.step('wait'), true);
  }
  assert.equal(apiLose.status(), 'lost', 'Branch B must lose mid-OT2 by deadline');
  const sLoseOt2 = apiLose.state();
  const payloadLoseOt2 = createDuelPayload(sLoseOt2);

  assert.equal(payloadLoseOt2.days, payloadStop.days, 'Closed-day duel days must match (6)');
  assert.equal(payloadLoseOt2.score, payloadStop.score, 'Closed-day duel score must match voluntary stop');
  assert.equal(payloadLoseOt2.hp, payloadStop.hp, 'Closed-day duel HP must match voluntary stop (96, NOT 100!)');
  assert.equal(payloadLoseOt2.rank, payloadStop.rank, 'Closed-day duel rank must match voluntary stop');

  const verdict = buildDuelVerdictData(payloadStop, sLoseOt2, 'en');
  assert.equal(verdict.outcome, 'draw', 'Losing mid-OT2 must draw (NEVER beat!) a voluntary stop after OT1');
  assert.equal(verdict.tieBreaker, null);
});

test('Task 0007 AC2 (SG-AUD-07 & SG-AUD-08): 200-seed branch/retro superiority, persona parity, Lena 5th slot before Friday, Matt competitive in OT, hazard forecast', () => {
  const N = 200;
  const runBatch = (personaId, kind, opts) => {
    let wins = 0;
    let wonS = 0;
    let sumScore = 0;
    let cursedOff = 0;
    let cursedPick = 0;
    let fri5 = 0;
    for (let s = 1; s <= N; s += 1) {
      const r = playRun(s, personaId, kind, opts);
      if (r.won) {
        wins += 1;
        if (r.rank === 'S') wonS += 1;
      }
      sumScore += r.score;
      cursedOff += r.cursedOffered;
      cursedPick += r.cursedPicked;
      if (r.chipsBeforeFri >= 5) fri5 += 1;
    }
    return {
      wins,
      winPct: (wins / N) * 100,
      wonS,
      avgScore: sumScore / N,
      cursedOff,
      cursedPick,
      fri5,
    };
  };

  const opt = runBatch('default', 'optimal', { targetOvertimeDays: 0 });
  const left = runBatch('default', 'optimal', { targetOvertimeDays: 0, branchStrategy: 'left' });
  const right = runBatch('default', 'optimal', { targetOvertimeDays: 0, branchStrategy: 'right' });
  const noRetro = runBatch('default', 'optimal', { targetOvertimeDays: 0, skipAllRetro: true });
  const real = runBatch('default', 'realistic', { targetOvertimeDays: 0 });
  const vibe = runBatch('default', 'vibecode', {});
  const noBound = runBatch('default', 'no_boundaries', {});

  assert.ok(opt.winPct >= 95, `optimal 200-seed winrate must be >= 95%, got ${opt.winPct.toFixed(1)}%`);
  assert.ok(real.winPct >= 50 && real.winPct <= 70, `realistic 200-seed winrate must be in 50-70%, got ${real.winPct.toFixed(1)}%`);
  assert.equal(vibe.wins, 0, 'vibecode must have strictly 0% wins');
  assert.equal(noBound.wins, 0, 'no_boundaries must have strictly 0% wins');

  // Meaningful node selection + /retro statistically beats blind single-side & skipping /retro
  assert.ok(opt.avgScore > left.avgScore + 15, `optimal score (${opt.avgScore.toFixed(1)}) must beat blind left (${left.avgScore.toFixed(1)})`);
  assert.ok(opt.avgScore > right.avgScore + 15, `optimal score (${opt.avgScore.toFixed(1)}) must beat blind right (${right.avgScore.toFixed(1)})`);
  assert.ok(opt.avgScore > noRetro.avgScore + 15, `optimal score (${opt.avgScore.toFixed(1)}) must beat no_retro (${noRetro.avgScore.toFixed(1)})`);
  assert.ok(opt.wonS > left.wonS && opt.wonS > right.wonS && opt.wonS > noRetro.wonS, `optimal S-ranks (${opt.wonS}) must beat left (${left.wonS}), right (${right.wonS}), no_retro (${noRetro.wonS})`);

  // Cursed chip situational selection (NOT 0/443!)
  assert.ok(opt.cursedOff > 0 && opt.cursedPick >= 20, `solver must select cursed chips situationally, got ${opt.cursedPick}/${opt.cursedOff}`);

  // 4-Persona 200-seed balance
  const denis = runBatch('denis', 'optimal', { targetOvertimeDays: 0 });
  const matt = runBatch('matt', 'optimal', { targetOvertimeDays: 0 });
  const lena = runBatch('lena', 'optimal', { targetOvertimeDays: 0 });
  const denisReal = runBatch('denis', 'realistic', { targetOvertimeDays: 0 });
  const mattReal = runBatch('matt', 'realistic', { targetOvertimeDays: 0 });
  const lenaReal = runBatch('lena', 'realistic', { targetOvertimeDays: 0 });

  const optPcts = [opt.winPct, denis.winPct, matt.winPct, lena.winPct];
  const realPcts = [real.winPct, denisReal.winPct, mattReal.winPct, lenaReal.winPct];
  for (const pct of optPcts) assert.ok(pct >= 95, `All personas optimal must be >= 95%, got ${optPcts}`);
  for (const pct of realPcts) assert.ok(pct >= 50 && pct <= 70, `All personas realistic must be 50-70%, got ${realPcts}`);
  assert.ok(Math.max(...optPcts) - Math.min(...optPcts) <= 15, `Optimal persona spread <= 15pp, got ${optPcts}`);
  assert.ok(Math.max(...realPcts) - Math.min(...realPcts) <= 15, `Realistic persona spread <= 15pp, got ${realPcts}`);

  // Lena genuinely leverages her 5th slot BEFORE Friday!
  assert.ok(lena.fri5 >= N * 0.9, `Lena must reach 5 chips before Friday on >=90% runs, got ${lena.fri5}/${N}`);
  // Starter Denis does NOT dominate unlockable Matt & Lena across all metrics
  assert.ok(
    lena.wonS > denis.wonS || matt.wonS > denis.wonS || lena.avgScore > denis.avgScore,
    `Starter Denis (S=${denis.wonS}, score=${denis.avgScore.toFixed(1)}) must not dominate unlockables Matt (S=${matt.wonS}) & Lena (S=${lena.wonS}, score=${lena.avgScore.toFixed(1)})`,
  );

  // Map node hazard forecasts present and localized in EN/RU/ZH
  const { api: apiMap } = loadKernel();
  startRun(apiMap, 42, { personaId: 'default' });
  const sMap = apiMap.state();
  for (const loc of ['en', 'ru', 'zh']) {
    const vm = getViewModel(sMap, loc);
    assert.equal(vm.run.currentChoices.length, 2);
    for (const node of vm.run.currentChoices) {
      assert.ok(Array.isArray(node.hazards) && node.hazards.length >= 1, `${loc}: map node ${node.type} must expose hazard forecast`);
      assert.ok(node.hazards.every((h) => typeof h.label === 'string' && h.label.length >= 2), `${loc}: invalid hazard labels`);
    }
  }
});

test('Task 0007 AC3 (SG-AUD-07): spare_4h feasibility excludes impossible targets (including seed=179 Day 1 cart-oneclick-ui)', () => {
  const { api: api179 } = loadKernel();
  startRun(api179, 179, { personaId: 'default' });
  assert.equal(api179.state().run.currentChoices[0].scenarioId, 'cart-oneclick-ui');
  assert.equal(api179.step('choose_node_0'), true);
  const s179 = api179.state();
  assert.equal(s179.hoursLimit, 11);
  assert.notEqual(
    s179.mission.caprice && s179.mission.caprice.id,
    'spare_4h',
    'seed=179 Day 1 cart-oneclick-ui (11h) MUST NOT roll mathematically impossible spare_4h caprice',
  );

  // Across 200 seeds, whenever spare_4h is rolled on Day 1, minimum required hours leave >= spareThreshold
  let checkedSpare = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    for (const ch of ['choose_node_0', 'choose_node_1']) {
      startRun(SHARED_KERNEL.api, seed, { personaId: 'default' });
      assert.equal(SHARED_KERNEL.api.step(ch), true);
      const S = SHARED_KERNEL.kernel.S;
      if (S.mission.caprice && S.mission.caprice.id === 'spare_4h') {
        checkedSpare += 1;
        const spareThreshold = Math.max(2, Math.round(S.hoursLimit * 0.25));
        const minH = estimateMinStageHoursForCaprice(S.mission, {
          startStack: S.stack,
          hasGlossary: Boolean(S.shelf.glossary),
          chips: S.shelf.retroChips,
          persona: S.persona,
          freeActionsCap: S.mission.freeActionsCap,
          hasDocsAgents: Boolean(S.shelf.docsAgents),
        });
        assert.ok(
          S.hoursLimit - minH >= spareThreshold,
          `Seed ${seed} ${ch} (${S.mission.scenarioId}): spare_4h requires ${spareThreshold}h spare, but hoursLimit=${S.hoursLimit} minH=${minH}`,
        );
      }
    }
  }
  assert.ok(checkedSpare > 0, 'spare_4h must still be assigned on feasible Day 1 nodes');
});

test('Task 0007 AC4 (SG-AUD-08): hotfix_gremlin honest +14k & OT6+ floor, cursed chip upsides, and Denis Hack rehabilitation', () => {
  // 1. hotfix_gremlin honestly pays +14k penalty (not shaved away!) and respects OT6+ 4h floor
  {
    const { api: apiBase } = loadKernel();
    const { api: apiGrem } = loadKernel();
    startRun(apiBase, 42, { personaId: 'default' });
    startRun(apiGrem, 42, { personaId: 'default' });
    const gState = apiGrem.state();
    gState.shelf.retroChips = ['hotfix_gremlin'];
    apiGrem.restore(gState);
    assert.equal(apiBase.step('choose_node_0'), true);
    assert.equal(apiGrem.step('choose_node_0'), true);
    const sBase = apiBase.state();
    const sGrem = apiGrem.state();
    assert.equal(sGrem.hoursLimit, sBase.hoursLimit + 1, 'Days 1-5 hotfix_gremlin grants +1h');
    const gremBlock = sGrem.stack.find((b) => String(b.id).startsWith('gremlin-noise-'));
    assert.ok(gremBlock && gremBlock.tokensK === 14, 'hotfix_gremlin must keep its full 14k block untrimmed');
    assert.equal(sGrem.contextK, sBase.contextK + 14, 'hotfix_gremlin must honestly add +14k to starting contextK');

    // On OT6+ floored node, hotfix_gremlin must NOT bypass the OT6+ floor or apply +14k
    const makeOt6Floored = (chips) => {
      const { api: apiOt6 } = loadKernel();
      startRun(apiOt6, 42, { personaId: 'default' });
      const st = apiOt6.state();
      st.shelf.retroChips = chips;
      st.run.overtimeDay = 6;
      st.run.day = 11;
      st.run.isOvertime = true;
      st.run.currentChoices = [{
        nodeId: 'run-d11-c0-prod_bug',
        choiceIndex: 0,
        day: 11,
        overtimeDay: 6,
        type: 'prod_bug',
        bonusHoursNext: 0,
        rareRetro: false,
        scenarioId: 'wh-flaky-bug',
        domain: 'webhooks',
        speaker: 'denis',
        emotion: 'panic',
      }];
      apiOt6.restore(st);
      assert.equal(apiOt6.step('choose_node_0'), true);
      return apiOt6.state();
    };
    const sOt6Base = makeOt6Floored([]);
    const sOt6 = makeOt6Floored(['hotfix_gremlin']);
    assert.equal(sOt6.mission.overtimeFloored, true, 'OT6 prod_bug must be marked overtimeFloored');
    assert.equal(sOt6.hoursLimit, sOt6Base.hoursLimit, 'On OT6+ floored node, hotfix_gremlin must NOT add +1h above floor');
    assert.equal(
      sOt6.stack.some((b) => String(b.id).startsWith('gremlin-noise-')),
      false,
      'When hotfix_gremlin +1h is blocked by OT6+ floor, it must not charge +14k',
    );
  }

  // 2. Buffed cursed chips have concrete tactical upside
  {
    const { api: apiCursed } = loadKernel();
    startRun(apiCursed, 42, { personaId: 'default' });
    assert.equal(apiCursed.step('choose_node_0'), true);
    const S = apiCursed.state();
    S.shelf.retroChips = ['yolo_deploy', 'glass_cannon_tdd', 'blitz_grill', 'async_senior'];
    S.mission.jargonFog = false;
    S.mission.jargonCleared = true;
    S.mission.uiFog = false;
    S.mission.prototyped = true;
    S.mission.prototypeReturned = true;
    S.mission.grilled = false;
    S.mission.bugActive = true;
    S.mission.bugFixed = false;
    apiCursed.restore(S);
    assert.equal(hourCost(apiCursed.state(), 'diagnose'), 1, 'glass_cannon_tdd makes /diagnose cost 1h');
    assert.equal(tokenCost(apiCursed.state(), 'subagent'), 0, 'async_senior makes subagent cost 0k');
    const S2 = apiCursed.state();
    S2.stack = [{ id: 'w', kind: 'task', tokensK: 105, noise: false, jargon: false }];
    S2.contextK = 105;
    S2.hoursLeft = 8;
    S2.mission.bugActive = false;
    S2.mission.bugFixed = true;
    apiCursed.restore(S2);
    assert.equal(apiCursed.step('grill'), true);
    assert.equal(apiCursed.state().mission.noisySpec, false, 'yolo_deploy prevents noisySpec when planning in Risk Zone');
  }

  // 3. Denis Hack rehabilitation via clean /improve-codebase-architecture restores S-rank eligibility
  {
    const { api: apiRehab } = loadKernel();
    startRun(apiRehab, 77, { personaId: 'default' });
    const S = apiRehab.state();
    S.run.completedNodes = [
      { day: 1, type: 'product_feature' },
      { day: 2, type: 'prod_bug' },
      { day: 3, type: 'debt_audit' },
      { day: 4, type: 'product_feature' },
      { day: 5, type: 'friday_boss' },
    ];
    S.score = 920;
    S.repoHealth = 100;
    S.badMoves = 0;
    S.trail.tornadoHits = 0;
    S.trail.denisHacksUsed = 1;
    S.trail.denisHacksRehabilitated = 0;
    S.shelf.denisBombs = ['hack_ts_ignore'];
    apiRehab.restore(S);
    assert.equal(computeRank(apiRehab.state(), 'en').rank, 'A', 'Unrehabilitated Denis Hack caps S -> A');

    // Cleanly complete a mudDebt stage with archPlanned = true
    assert.equal(apiRehab.step('choose_node_0'), true);
    const S2 = apiRehab.state();
    S2.mission.mudDebt = true;
    S2.mission.archRefactored = false;
    S2.mission.archPlanned = true;
    S2.mission.multiTicket = false;
    S2.mission.bugOnly = false;
    S2.mission.bugActive = false;
    S2.mission.bugFixed = true;
    S2.mission.jargonFog = false;
    S2.mission.jargonCleared = true;
    S2.mission.backlogChaos = false;
    S2.mission.triaged = true;
    S2.mission.externalUnknown = false;
    S2.mission.researched = true;
    S2.mission.stakeholderBlocked = false;
    S2.mission.questionnaireDone = true;
    S2.mission.epicScale = false;
    S2.mission.wayfound = true;
    S2.mission.uiFog = false;
    S2.mission.prototyped = true;
    S2.mission.prototypeReturned = true;
    S2.mission.humanWall = false;
    S2.mission.wizardDone = true;
    S2.mission.grilled = true;
    S2.mission.reviewBouncedOnce = true;
    S2.mission.denisHackUsedThisStage = false;
    S2.shelf.glossary = true;
    S2.stack = [];
    S2.contextK = 0;
    S2.hoursLeft = 5;
    S2.repoHealth = 95;
    apiRehab.restore(S2);
    assert.equal(apiRehab.step('implement'), true);
    const S3 = apiRehab.state();
    assert.equal(S3.shelf.denisBombs.length, 0, 'Clean /arch completion must defuse 1 Denis Time Bomb');
    assert.equal(S3.trail.denisHacksRehabilitated, 1, 'Clean /arch completion must rehabilitate 1 Denis Hack');
    assert.equal(computeRank(S3, 'en', { ignoreClosedSnapshot: true }).rank, 'S', 'Rehabilitating the hack must restore S-rank eligibility');
  }
});

test('Task 0007 AC5 (SG-AUD-07): Pre-OT6 rebuild window before OT6, diversified OT event rotation, and 0 silent debt_audit OT days', () => {
  const otEvents = {};
  let totalDebtOt = 0;
  let totalDebtZero = 0;
  let preOt6Count = 0;
  const mattOtDays = [];
  const defaultOtDays = [];

  for (let s = 1; s <= 40; s += 1) {
    const rDef = playRun(s, 'default', 'optimal', { targetOvertimeDays: 25 }, 650);
    if (rDef.won) defaultOtDays.push(rDef.otDays);
    if (rDef.preOt6RebuildSeen) preOt6Count += 1;
    for (const [ev, cnt] of Object.entries(rDef.otEvents)) {
      otEvents[ev] = (otEvents[ev] || 0) + cnt;
    }
    totalDebtOt += rDef.debtAuditOtDays;
    totalDebtZero += rDef.debtAuditZeroEvents;

    const rMatt = playRun(s, 'matt', 'optimal', { targetOvertimeDays: 25 }, 650);
    if (rMatt.won) mattOtDays.push(rMatt.otDays);
  }

  // Pre-OT6 rebuild triggers whenever player reaches OT5 completion
  assert.ok(preOt6Count >= 15, `Expected pre-OT6 rebuild window to trigger on OT5 completions, got ${preOt6Count}/40`);

  // Diversified Overtime events (NOT 85% skew to jargon + oauth!)
  const totalEvents = Object.values(otEvents).reduce((a, b) => a + b, 0);
  const topTwoShare = ((otEvents.jargon_burst || 0) + (otEvents.oauth_wall || 0)) / Math.max(1, totalEvents);
  assert.ok(totalEvents >= 200, `Expected >=200 OT events sampled, got ${totalEvents}`);
  assert.ok(Object.keys(otEvents).length >= 5, `Expected >=5 distinct OT event types, got ${Object.keys(otEvents).join(', ')}`);
  assert.ok(topTwoShare < 0.65, `jargon_burst + oauth_wall share must be < 65% (was 85%), got ${(topTwoShare * 100).toFixed(1)}% (${JSON.stringify(otEvents)})`);

  // debt_audit in Overtime honestly fires its guaranteed incident on 100% of OT debt_audit days
  assert.ok(totalDebtOt >= 20, `Expected >=20 OT debt_audit days sampled, got ${totalDebtOt}`);
  assert.equal(totalDebtZero, 0, `OT debt_audit must NEVER silently skip its guaranteed incident (got ${totalDebtZero}/${totalDebtOt})`);

  // Matt is competitive in Overtime (median within 2 days of default)
  const med = (arr) => {
    const sorted = arr.slice().sort((a, b) => a - b);
    const m = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
  };
  assert.ok(
    Math.abs(med(mattOtDays) - med(defaultOtDays)) <= 2,
    `Matt OT median (${med(mattOtDays)}) must be competitive with default (${med(defaultOtDays)})`,
  );
});
