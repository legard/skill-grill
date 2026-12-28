import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync,
} from 'node:fs';
import path from 'node:path';
import {
  BOSS_ATTACKS,
  BOSS_MOVES,
  DAILY_MODIFIERS,
  GAME_RULES,
  RETRO_UPGRADES,
  buildDuelVerdictData,
  buildReleasePassData,
  buildTomorrowPlan,
  getDebtTaxK,
  getReviewRisk,
  getViewModel,
  hourCost,
  legalActionIds,
  observe,
  requestHint,
} from '../../public/play/rules.js';
import {
  COMPLICATIONS,
  PERSONAS,
  SCENARIO_POOL,
  STAGE_SLOTS,
  buildCampaignQueue,
  buildScenarioStage,
  computeEpilogueArchetype,
} from '../../public/play/scenarios.js';
import {
  DENIS_HACKS,
  LENA_CAPRICES,
  MID_STAGE_EVENTS,
  RUN_NODE_TYPES,
  buildRunDayFork,
  buildRunNodeMission,
  getOvertimeEscalation,
} from '../../public/play/run.js';
import {
  buildDailyArchiveEntries,
  buildDailyQueue,
} from '../../public/play/daily.js';
import {
  getLocaleEntry,
} from '../../public/play/i18n/index.js';
import * as RULES_MOD from '../../public/play/rules.js';
import {
  chooseAction,
  chooseOptimalAction as policyChooseOptimalAction,
  chooseVibecodeAction,
  chooseNoBoundariesAction,
  makePolicy,
  chooseBossOptimalAction,
  makeBossPolicy,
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
  jumpV2Stage,
  makeRogueliteStageState,
  jumpRogueliteStage,
  startBoss,
  stepAllViaKernel,
} from './_helpers.mjs';

test('Balance T01 Slice 1: zero passive auto-heal, applyHeal healMult, Risk Zone & compact HP costs, Tornado -20 base, escalating Debt Tax', () => {
  const startState = (seed) => makeRogueliteStageState(seed, 0);
  const applyAction = (S, id) => GAME_RULES.apply(S, { id });
  const legalActionIds = (S) => GAME_RULES.actions(S).map((a) => a.id);

  // 2. Zero passive auto-heal on stage close and /retro chip pick; explicit heal respects healMult
  {
    const S = startState(11, 2);
    S.stage = 1;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = false;
    S.mission.grilled = true;
    S.mission.grillSource = 'shelf';
    S.shelf.glossary = true;
    S.stack = [];
    S.contextK = 0;
    S.repoHealth = 70;
    S.hoursLeft = 6;
    applyAction(S, 'implement');
    assert.equal(S.repoHealth, 70, 'clean Smart Zone stage close must grant 0 passive auto-heal');
    assert.equal(S.mission.retroWindow, true, 'stage close should enter /retro window');
    const legal = legalActionIds(S);
    const retroPick = legal.find((id) => id === 'retro-a' || id === 'retro-b' || id === 'retro-log');
    assert.ok(retroPick, 'must have a /retro option');
    applyAction(S, retroPick);
    assert.equal(S.repoHealth, 70, 'choosing an Env Guardrail in /retro must grant 0 passive auto-heal');
  }

  // 2b. applyHeal respects healMult (e.g. 0.5 in OT4+) on retro-salvage-heal
  {
    const S = startState(11, 2);
    S.mission.retroWindow = true;
    S.mission.healMult = 0.5;
    S.shelf.retroChips = ['quick_clear', 'subagent_pool', 'smart_compact', 'auto_wizard'];
    S.repoHealth = 60;
    applyAction(S, 'retro-salvage-heal');
    assert.equal(S.repoHealth, 68, 'retro-salvage-heal (+15 raw) with healMult 0.5 must heal +8 HP (60 -> 68)');
  }

  // 2c. /arch -> /grill intermediate step grants 0 passive auto-heal
  {
    const S = startState(11, 2);
    S.mission.mudDebt = true;
    S.mission.archSurveyed = true;
    S.mission.archPlanned = false;
    S.stack = [];
    S.contextK = 0;
    S.repoHealth = 70;
    S.hoursLeft = 6;
    applyAction(S, 'grill');
    assert.equal(S.repoHealth, 70, '/arch -> /grill intermediate step must grant 0 passive auto-heal');
  }

  // 3. Risk Zone build HP cost (-5%, -10% with yolo_deploy), including 1st ticket multiTicket and bugOnly /diagnose
  {
    const S = startState(17, 2);
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = false;
    S.mission.grilled = true;
    S.mission.grillSource = 'shelf';
    S.mission.reviewBouncedOnce = true; // bypass review bounce to isolate Risk Zone HP cost
    S.shelf.glossary = true;
    S.stack = [{ id: 't1', kind: 'task', label: 'Task', tokensK: 95, noise: false }];
    S.contextK = 95;
    S.repoHealth = 80;
    S.hoursLeft = 6;
    applyAction(S, 'implement'); // 95 + 15 = 110k (Risk Zone)
    assert.equal(S.repoHealth, 75, 'Risk Zone /implement must cost -5% Repo Health');
  }
  {
    const S = startState(17, 2);
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = true;
    S.mission.ticketsTotal = 2;
    S.mission.ticketsRemaining = 2;
    S.mission.grilled = true;
    S.mission.specDone = true;
    S.mission.ticketsDone = true;
    S.mission.reviewBouncedOnce = true;
    S.shelf.glossary = true;
    S.shelf.retroChips = ['yolo_deploy'];
    S.stack = [{ id: 't1', kind: 'task', label: 'Task', tokensK: 105, noise: false }];
    S.contextK = 105;
    S.repoHealth = 80;
    S.hoursLeft = 6;
    applyAction(S, 'implement'); // 1st ticket of multiTicket in Risk Zone with yolo_deploy
    assert.equal(S.repoHealth, 70, '1st ticket multiTicket Risk Zone /implement with yolo_deploy must cost -10% Repo Health');
  }
  {
    const S = startState(17, 2);
    S.mission.tutorial = false;
    S.mission.act = 1;
    S.mission.bugOnly = true;
    S.mission.bugActive = true;
    S.mission.bugFixed = false;
    S.mission.humanWall = false;
    S.stack = [{ id: 't1', kind: 'task', label: 'Task', tokensK: 85, noise: false }];
    S.contextK = 85;
    S.repoHealth = 80;
    S.hoursLeft = 6;
    applyAction(S, 'diagnose'); // 85 + 24 = 109k (Risk Zone)
    assert.equal(S.repoHealth, 75, 'bugOnly /diagnosing-bugs in Risk Zone must cost -5% Repo Health');
  }

  // 4. Compacted window close penalty (-4% HP; 0% with smart_compact or iron_lint)
  for (const [chips, expectedHp, msgText] of [
    [[], 76, 'windowCompacted close without guardrail must cost -4% Repo Health'],
    [['smart_compact'], 80, 'windowCompacted close with smart_compact must cost 0% Repo Health'],
    [['iron_lint'], 80, 'windowCompacted close with iron_lint must cost 0% Repo Health'],
  ]) {
    const S = startState(21, 2);
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = false;
    S.mission.grilled = true;
    S.mission.windowCompacted = true;
    S.mission.reviewBouncedOnce = true;
    S.shelf.glossary = true;
    S.shelf.retroChips = chips;
    S.stack = [];
    S.contextK = 0;
    S.repoHealth = 80;
    S.hoursLeft = 6;
    applyAction(S, 'implement');
    assert.equal(S.repoHealth, expectedHp, msgText);
  }

  // 5. Tactical Tornado base damage -20% via damageAmount (Act 2: 20 * 1.25 = -25% HP)
  {
    const S = startState(23, 2);
    S.stage = 3;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = false;
    S.mission.grilled = true;
    S.shelf.glossary = true;
    S.stack = [{ id: 't1', kind: 'task', label: 'Task', tokensK: 140, noise: false }];
    S.contextK = 140;
    S.repoHealth = 80;
    S.hoursLeft = 6;
    applyAction(S, 'implement'); // 140 + 15 = 155 > 145 -> Tornado
    assert.equal(S.repoHealth, 55, 'Tactical Tornado in Act 2 must deal base 20 * 1.25 = -25% HP');
  }

  // 6. Escalating Debt Tax: 1 debt -> +6k, 2+ debts -> +10k (deep_modules halves to +3k / +5k); skip mudDebt deals base 18 via damageAmount (Act 2 -> 23)
  {
    const S = startState(29, 2);
    S.mission.mudDebt = true;
    S.mission.archRefactored = false;
    S.trail.unresolvedDebt = 0;
    assert.equal(getDebtTaxK(S), 6, '1 active debt -> +6k tax');
    S.trail.unresolvedDebt = 1;
    assert.equal(getDebtTaxK(S), 10, '2 active debts (stage mud + trail debt) -> +10k tax');
    S.shelf.retroChips = ['deep_modules'];
    assert.equal(getDebtTaxK(S), 5, '2 active debts with deep_modules -> +5k tax');
    S.trail.unresolvedDebt = 0;
    assert.equal(getDebtTaxK(S), 3, '1 active debt with deep_modules -> +3k tax');
  }
  {
    const S = startState(29, 2);
    S.stage = 3;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.mudDebt = true;
    S.mission.archRefactored = false;
    S.mission.archPlanned = false;
    S.mission.multiTicket = false;
    S.mission.grilled = true;
    S.mission.reviewBouncedOnce = true;
    S.shelf.glossary = true;
    S.stack = [];
    S.contextK = 0;
    S.repoHealth = 80;
    S.hoursLeft = 6;
    applyAction(S, 'implement');
    // Act 2 damageAmount(18) = Math.round(18 * 1.25) = 23 -> 80 - 23 = 57
    assert.equal(S.repoHealth, 57, 'skipping mudDebt in Act 2 must deal damageAmount(18) = -23% HP');
  }
});

test('Balance T01 Slice 2: noisySpec survives /clear, skill costs, getCompactMinK, and getUnderlyingReviewRisk order', () => {
  const startState = (seed) => makeRogueliteStageState(seed, 0);
  const applyAction = (S, id) => GAME_RULES.apply(S, { id });

  // 1. Dynamic getCompactMinK = Math.max(55, smartMax - 25)
  {
    const S = startState(11);
    S.mission.smartZoneOverride = null;
    assert.equal(GAME_RULES.getCompactMinK(S), 75, 'smartMax 100 -> compactMinK 75');
    S.mission.smartZoneOverride = 85;
    assert.equal(GAME_RULES.getCompactMinK(S), 60, 'smartMax 85 -> compactMinK 60');
    S.mission.smartZoneOverride = 75;
    assert.equal(GAME_RULES.getCompactMinK(S), 55, 'smartMax 75 -> compactMinK floor 55');
  }

  // 2. Skill token costs: /implement 20k (15k with glossary), /implement-spec 28k (21k with glossary)
  {
    const S = startState(11);
    S.mission.mudDebt = false;
    S.trail.unresolvedDebt = 0;
    S.shelf.glossary = false;
    assert.equal(GAME_RULES.tokenCost(S, 'implement'), 20, '/implement without glossary = 20k');
    assert.equal(GAME_RULES.tokenCost(S, 'implement-spec'), 28, '/implement-spec without glossary = 28k');
    S.shelf.glossary = true;
    assert.equal(GAME_RULES.tokenCost(S, 'implement'), 15, '/implement with glossary = 15k');
    assert.equal(GAME_RULES.tokenCost(S, 'implement-spec'), 21, '/implement-spec with glossary = 21k');
  }

  // 3. noisySpec set on planning step above smartMax, survives /clear, adds +15% on /implement and +25% on /implement-spec, blocks clean_boundary
  {
    const S = startState(13);
    S.stage = 3;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = true;
    S.mission.ticketsTotal = 2;
    S.mission.ticketsRemaining = 2;
    S.mission.grilled = true;
    S.mission.grillSource = 'shelf';
    S.mission.specDone = false;
    S.mission.ticketsDone = false;
    S.shelf.docsAgents = true;
    S.shelf.glossary = true;
    S.stack = [{ id: 't1', kind: 'task', label: 'Task', tokensK: 90, noise: false }];
    S.contextK = 90;
    S.hoursLeft = 10;
    applyAction(S, 'to-spec'); // 90 + 18 = 108k > 100k -> noisySpec = true!
    assert.equal(S.mission.noisySpec, true, '/to-spec finishing above smartMax must set m.noisySpec = true');
    applyAction(S, 'clear');
    assert.equal(S.mission.noisySpec, true, '/clear must NOT clear m.noisySpec');
    S.mission.ticketsDone = true;
    S.shelf.tickets = true;
    // Risk with noisySpec only (Smart Zone, glossary present, no debt, no compact)
    assert.equal(getReviewRisk(S, 'implement'), 15, 'noisySpec must add +15% on /implement');
    assert.equal(getReviewRisk(S, 'implement-spec'), 25, 'noisySpec must add +25% on /implement-spec');

    // Subagent x0.55 on noisySpec
    S.mission.subagentReviewed = true;
    assert.equal(getReviewRisk(S, 'implement'), Math.round(15 * 0.55), 'Subagent must multiply risk by 0.55 (15 -> 8)');
    assert.equal(getReviewRisk(S, 'implement-spec'), Math.round(25 * 0.55), 'Subagent must multiply risk by 0.55 (25 -> 14)');
    S.mission.subagentReviewed = false;

    // double_review with glossary cuts -20% when noisySpec (vs -15% normally)
    S.shelf.retroChips = ['double_review'];
    assert.equal(getReviewRisk(S, 'implement-spec'), 5, 'double_review with glossary must cut -20% when noisySpec (25 -> 5)');
    S.shelf.retroChips = [];

    // iron_lint -> immediate 0%
    S.shelf.retroChips = ['iron_lint'];
    assert.equal(getReviewRisk(S, 'implement-spec'), 0, 'iron_lint must give immediate 0% review risk');
    S.shelf.retroChips = [];
  }

  // 4. /implement-spec !glossary +28%, HP < 60% +18%, /grill-me +10% on multiTicket, strict_review x1.5 cap 90%
  {
    const S = startState(19);
    S.stage = 3;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = true;
    S.mission.offRepo = false;
    S.mission.grilled = true;
    S.mission.grillSource = 'stack';
    S.mission.specDone = true;
    S.mission.ticketsDone = true;
    S.shelf.glossary = false;
    S.stack = [];
    S.contextK = 0;
    S.repoHealth = 55; // < 60% -> +18% on /implement-spec
    // !glossary (28) + HP<60 (18) + grillSource==='stack' on multiTicket (10) = 56
    assert.equal(getReviewRisk(S, 'implement-spec'), 56, '/implement-spec: !glossary(28) + HP<60(18) + grill-me multiTicket(10) = 56%');
    // strict_review: unreviewed /implement-spec is deterministic 100%; with /subagent pre-check, nonzero risk multiplies by 1.5 (cap 90%)
    S.mission.strictReview = true;
    assert.equal(getReviewRisk(S, 'implement-spec'), 100, 'strict_review: unchecked /implement-spec must deterministically trigger review (100%)');
    S.mission.subagentReviewed = true;
    // 56 * 0.55 = 31 -> strict_review * 1.5 = 47
    assert.equal(getReviewRisk(S, 'implement-spec'), 47, 'strict_review must multiply nonzero pre-checked risk by 1.5 (31 -> 47)');
    // Single /implement nonzero risk: !glossary (12) + noisySpec (25) = 37 -> *1.5 = 56; with mudDebt (+22) = 59 -> *1.5 = 89; with contextK risk -> capped at 90%
    S.mission.subagentReviewed = false;
    S.mission.noisySpec = true;
    assert.equal(getReviewRisk(S, 'implement'), 56, 'strict_review must multiply nonzero /implement risk by 1.5 (37 -> 56)');
    S.mission.mudDebt = true;
    S.mission.archRefactored = false;
    S.contextK = 95;
    assert.equal(getReviewRisk(S, 'implement'), 90, 'strict_review cap for scaled nonzero risk must be 90%');
    S.contextK = 0;
    S.mission.strictReview = false;
    S.mission.noisySpec = true;
    assert.equal(getReviewRisk(S, 'implement-spec'), 85, 'normal review risk cap must be 85%');
  }

  // 5. /implement-spec review_fix = 2h, review_push base = 20 (Act 2: 25); /implement review_push base = 14 (Act 2: 18)
  {
    let foundSpec = null;
    for (let seed = 1; seed <= 40 && !foundSpec; seed += 1) {
      const S = startState(seed);
      S.stage = 3;
      S.mission.tutorial = false;
      S.mission.act = 2;
      S.mission.multiTicket = true;
      S.mission.ticketsTotal = 2;
      S.mission.ticketsRemaining = 2;
      S.mission.grilled = true;
      S.mission.specDone = true;
      S.mission.ticketsDone = true;
      S.mission.noisySpec = true;
      S.shelf.docsAgents = true;
      S.shelf.glossary = false;
      S.stack = [];
      S.contextK = 0;
      S.repoHealth = 55;
      S.hoursLeft = 8;
      applyAction(S, 'implement-spec');
      if (S.mission.pendingReviewChoice) foundSpec = S.mission.pendingReviewChoice;
    }
    assert.ok(foundSpec, 'must trigger review bounce on noisy /implement-spec');
    assert.equal(foundSpec.fixHours, 2, '/implement-spec review_fix must cost 2h');
    assert.equal(foundSpec.pushDamage, 25, '/implement-spec review_push in Act 2 must be damageAmount(20) = 25');
  }
});

test('Balance T01 Slice 3: honest scoring (zero step-by-step inflation) and unified computeRank formula', () => {
  const startState = (seed) => makeRogueliteStageState(seed, 0, { runDay: 2 });
  const applyAction = (S, id) => GAME_RULES.apply(S, { id });

  // 1. Intermediate Day Shift steps and Phase Boundaries add 0 to S.score (roguelite_v1)
  {
    const S = startState(11);
    S.score = 0;
    S.hoursLeft = 10;
    applyAction(S, 'setup');
    assert.equal(S.score, 0, '/setup must add 0 score');
    applyAction(S, 'grill');
    assert.equal(S.score, 0, '/grill-with-docs must add 0 score');
    applyAction(S, 'clear');
    assert.equal(S.score, 0, '/clear must add 0 score');
    // Clean stage close: +100 base + 15 * hoursLeft + 40 clean
    S.mission.multiTicket = false;
    S.mission.grilled = true;
    S.hoursLeft = 5;
    applyAction(S, 'implement'); // consumes 1h -> hoursLeft = 4
    // Expected: 100 + 15 * 4 + 40 = 200
    assert.equal(S.score, 200, 'clean stage close with 4h left must add 100 + 15*4 + 40 = 200');
  }

  // 2. Stage close with Denis Hack gets 0 clean bonus (+100 + 15*hoursLeft only)
  {
    const S = startState(11);
    S.score = 0;
    S.stage = 3;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = false;
    S.mission.grilled = true;
    S.mission.denisHackUsedThisStage = true;
    S.mission.reviewBouncedOnce = true;
    S.shelf.glossary = true;
    S.stack = [];
    S.contextK = 0;
    S.hoursLeft = 5;
    applyAction(S, 'implement'); // hoursLeft -> 4
    assert.equal(S.score, 160, 'stage close with Denis Hack must omit +40 clean bonus (100 + 15*4 = 160)');
  }

  // 3. computeRank formula: 180*N + 160 (N=10 -> 1960, N=5 -> 1060, N=2 -> 520), rankCapped on directHintsUsed or denisHacksUsed, badLimit
  {
    const S = GAME_RULES.init(11, { rand: () => 0.5 });
    S.totalStages = 10;
    S.repoHealth = 100; // healthBonus = 200
    S.score = 1760; // finalScore = 1960 (exact S threshold for N=10)
    S.badMoves = 1; // allowed in Ship Week (badLimit = 1)
    S.directHintsUsed = 0;
    S.trail.tornadoHits = 0;
    S.trail.denisHacksUsed = 0;
    const rS = GAME_RULES.computeRank(S, 'en');
    assert.equal(rS.rank, 'S', 'N=10 finalScore=1960, HP=100, badMoves=1 must be S');
    assert.equal(rS.score, 1960, 'finalScore must be S.score + Math.round(health * 2)');

    // 1 point below S threshold -> A
    S.score = 1759;
    assert.equal(GAME_RULES.computeRank(S, 'en').rank, 'A', 'N=10 finalScore=1959 must be A');
    S.score = 1760;

    // Denis Hack caps S -> A
    S.trail.denisHacksUsed = 1;
    const rHack = GAME_RULES.computeRank(S, 'en');
    assert.equal(rHack.rank, 'A', '1 Denis Hack must cap S -> A');
    assert.equal(rHack.cappedByHint, true, 'cappedByHint must be true when rankCapped');
    S.trail.denisHacksUsed = 0;

    // Cross-stage S.directHintsUsed caps S -> A even when S.mission.directHintsUsed is 0
    S.directHintsUsed = 1;
    S.mission.directHintsUsed = 0;
    assert.equal(GAME_RULES.computeRank(S, 'en').rank, 'A', 'S.directHintsUsed > 0 must cap S -> A');
    S.directHintsUsed = 0;

    // Daily Grill: N=2 -> S threshold = 520, badLimit = 0
    const Sd = GAME_RULES.makeDailyState('2026-06-15', { rand: () => 0.5 });
    Sd.repoHealth = 100; // +200
    Sd.score = 320; // finalScore = 520
    Sd.badMoves = 0;
    assert.equal(GAME_RULES.computeRank(Sd, 'en').rank, 'S', 'Daily N=2 finalScore=520 badMoves=0 must be S');
    Sd.badMoves = 1;
    assert.equal(GAME_RULES.computeRank(Sd, 'en').rank, 'A', 'Daily badLimit is 0, so badMoves=1 must drop S -> A');
  }
});

test('Balance T01 Slice 4: Denis Shortcuts (priority, HP, bombs, final-stage), Lena Caprices & exclusions, maxEvents & isReviewFixFatal bugfixes', () => {
  const startState = (seed) => makeRogueliteStageState(seed, 0);
  const applyAction = (S, id) => GAME_RULES.apply(S, { id });

  // 1. Preserve existing IDs (ADR 0007) + M4 additions
  assert.deepEqual(
    DENIS_HACKS.map((h) => h.id),
    ['hack_ts_ignore', 'hack_copypaste', 'hack_make_pretty', 'hack_skip_tests', 'hack_force_push'],
    'DENIS_HACKS IDs must be preserved with M4 additions',
  );
  assert.deepEqual(
    LENA_CAPRICES.map((c) => c.id),
    ['no_compact', 'spare_4h', 'clean_smart', 'zero_mistakes', 'glossary_first', 'no_risk_build', 'single_clear_cap'],
    'LENA_CAPRICES IDs must be preserved with M4 additions',
  );

  // 2. Denis Hack priority: bug > external/wall > !grilled/!spec > heavy noise >= 18k near smartMax
  {
    const S = startState(11);
    S.stage = 4;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.hoursLeft = 6;
    S.stack = [{ id: 'n1', kind: 'logs', label: 'Logs', tokensK: 40, noise: true }];
    S.contextK = 40;
    S.mission.bugActive = false;
    S.mission.bugFixed = true;
    S.mission.externalUnknown = true;
    S.mission.researched = false;
    S.mission.grilled = false;
    assert.equal(GAME_RULES.getAvailableDenisHack(S)?.id, 'hack_copypaste', 'externalUnknown must beat !grilled and low-context noise');

    S.mission.bugActive = true;
    S.mission.bugFixed = false;
    assert.equal(GAME_RULES.getAvailableDenisHack(S)?.id, 'hack_ts_ignore', 'active bug must be priority #1');

    S.mission.bugFixed = true;
    S.mission.researched = true;
    assert.equal(GAME_RULES.getAvailableDenisHack(S)?.id, 'hack_make_pretty', '!grilled must be priority #3');

    S.mission.grilled = true;
    S.mission.multiTicket = false;
    assert.equal(GAME_RULES.getAvailableDenisHack(S), null, 'noise at 40k (< smartMax - 15) must not offer hack_ts_ignore');

    S.stack = [{ id: 'n1', kind: 'logs', label: 'Logs', tokensK: 88, noise: true }];
    S.contextK = 88;
    assert.equal(GAME_RULES.getAvailableDenisHack(S)?.id, 'hack_ts_ignore', 'contextK >= smartMax - 15 with heavy noise >= 18k must offer hack_ts_ignore');
  }

  // 3. Immediate HP cost (-10%, -16% on bugOnly hack_ts_ignore) & hack_make_pretty sets noisySpec = true
  {
    const S = startState(11);
    S.stage = 4;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.bugOnly = true;
    S.mission.bugActive = true;
    S.mission.bugFixed = false;
    S.mission.humanWall = false;
    S.repoHealth = 80;
    S.hoursLeft = 5;
    applyAction(S, 'denis_hack');
    assert.equal(S.repoHealth, 64, 'hack_ts_ignore on bugOnly must deal immediate -16% HP (80 -> 64)');
  }
  {
    const S = startState(11);
    S.stage = 4;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.bugActive = false;
    S.mission.bugFixed = true;
    S.mission.externalUnknown = false;
    S.mission.stakeholderBlocked = false;
    S.mission.humanWall = false;
    S.mission.grilled = false;
    S.mission.noisySpec = false;
    S.stack = [];
    S.contextK = 0;
    S.repoHealth = 80;
    S.hoursLeft = 6;
    applyAction(S, 'denis_hack');
    assert.equal(S.repoHealth, 70, 'hack_make_pretty must deal immediate -10% HP (80 -> 70)');
    assert.equal(S.mission.noisySpec, true, 'hack_make_pretty must immediately set m.noisySpec = true');
  }

  // 4. Final-stage hack_copypaste adds immediate +18k noise block (cap 138k)
  {
    const S = startState(11);
    S.run.day = 5;
    S.stage = 9;
    S.stagesCleared = 9;
    S.totalStages = 10;
    S.mission.tutorial = false;
    S.mission.act = 3;
    S.mission.bugActive = false;
    S.mission.bugFixed = true;
    S.mission.externalUnknown = true;
    S.mission.researched = false;
    S.stack = [{ id: 't1', kind: 'task', label: 'Task', tokensK: 80, noise: false }];
    S.contextK = 80;
    S.repoHealth = 80;
    S.hoursLeft = 6;
    applyAction(S, 'denis_hack');
    assert.equal(S.contextK, 98, 'final-stage hack_copypaste must add immediate +18k noise block (80 -> 98)');
    assert.equal(S.repoHealth, 70, 'final-stage hack_copypaste must deal immediate -10% HP');
  }

  // 5. Lena's Stretch Goals: no_compact fails on noisySpec; spare_4h dynamic threshold = Math.max(2, Math.round(hoursLimit * 0.25)); blocked by denisHackUsedThisStage
  {
    const S = startState(11);
    S.stage = 4;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = false;
    S.mission.grilled = true;
    S.mission.reviewBouncedOnce = true;
    S.mission.stageCompacted = false;
    S.mission.noisySpec = true;
    S.mission.caprice = { id: 'no_compact', bonusScore: 65 };
    S.shelf.glossary = true;
    S.stack = [];
    S.contextK = 0;
    S.hoursLimit = 8;
    S.hoursLeft = 5;
    applyAction(S, 'implement');
    assert.equal(Boolean(S.mission.capriceDone), false, 'no_compact must NOT complete when m.noisySpec is true');
  }
  {
    const S = startState(11);
    S.stage = 4;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = false;
    S.mission.grilled = true;
    S.mission.reviewBouncedOnce = true;
    S.mission.caprice = { id: 'spare_4h', bonusScore: 65 };
    S.shelf.glossary = true;
    S.stack = [];
    S.contextK = 0;
    S.hoursLimit = 8; // dynamic threshold = max(2, round(8*0.25)) = 2
    S.hoursLeft = 3; // after /implement (1h) -> 2h left >= 2h -> met!
    applyAction(S, 'implement');
    assert.equal(S.mission.capriceDone, true, 'spare_4h with hoursLimit=8 must complete at 2h remaining');
  }

  // 6. Bugfix: isReviewFixFatal on intermediate multiTicket ticket checks (hoursLeft - fixHours) < hourCost('clear') + hourCost('implement')
  {
    const S = startState(11);
    S.stage = 4;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.multiTicket = true;
    S.mission.ticketsTotal = 2;
    S.mission.ticketsRemaining = 2;
    S.hoursLeft = 2; // fixHours = 1 -> 1h left, but need clear(1) + implement(1) = 2h -> FATAL!
    S.mission.pendingReviewChoice = {
      id: 'review_defect',
      vector: 'Spec',
      titleKey: 'review_defect_spec_title',
      textKey: 'review_defect_spec_text',
      textParams: { hours: { unit: 'hour', n: 1 } },
      barkKey: 'review_defect_spec_bark',
      fixHours: 1,
      pushDamage: 18,
      sourceAction: 'implement',
      sourceMeta: { multiTicketTicketOnly: true },
    };
    const vm = getViewModel(S, 'en');
    assert.equal(vm.mission.pendingReviewChoice.fixCausesDeadlineLoss, true, 'intermediate ticket review_fix leaving 1h (< clear+implement 2h) must flag fixCausesDeadlineLoss=true');
  }
});

test('Balance T01 Slice 5: HUD consequence previews (R14), Codex NOTICE_TO_PATTERN noisySpec, debtInfo, discRank*, and RU/EN sync', () => {
  const startState = (seed) => makeRogueliteStageState(seed, 0);
  const mainSrc = readFileSync(path.resolve(import.meta.dirname, '../../public/play/main.js'), 'utf8');
  const html = readFileSync(path.resolve(import.meta.dirname, '../../public/play/index.html'), 'utf8');
  const codexSrc = readFileSync(path.resolve(import.meta.dirname, '../../public/play/codex.js'), 'utf8');
  const ru = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../public/play/i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../public/play/i18n/en.json'), 'utf8'));

  // 1. Codex NOTICE_TO_PATTERN includes noisySpec
  assert.ok(/noisySpec\s*:/.test(codexSrc), 'codex.js NOTICE_TO_PATTERN must include noisySpec');

  // 2. getViewModel exposes mission.noisySpec, updated debtInfo (1 vs 2+ debts), and denisHack immediateHpLoss + finalStageEffect
  {
    const S = startState(11);
    S.stage = 4;
    S.mission.tutorial = false;
    S.mission.act = 2;
    S.mission.noisySpec = true;
    S.mission.mudDebt = true;
    S.mission.archRefactored = false;
    S.trail.unresolvedDebt = 1; // 2 active debts total
    S.hoursLeft = 6;
    S.hoursLimit = 8;
    S.mission.caprice = { id: 'spare_4h', bonusScore: 65 };
    const vmRu = getViewModel(S, 'ru');
    const vmEn = getViewModel(S, 'en');
    assert.equal(vmRu.mission.noisySpec, true, 'view.mission.noisySpec must be true');
    assert.equal(vmRu.mission.debtInfo.taxK, 10, '2 debts -> debtInfo.taxK = 10');
    assert.equal(vmRu.mission.debtInfo.implementRiskPct, 28, '2 debts -> debtInfo.implementRiskPct = 28');
    assert.equal(vmRu.mission.debtInfo.specRiskPct, 34, '2 debts -> debtInfo.specRiskPct = 34');
    assert.equal(vmRu.mission.debtInfo.skipHpPenalty, 23, 'Act 2 skip mudDebt -> damageAmount(18) = 23');
    assert.ok(vmRu.mission.caprice.title.includes('2') && !vmRu.mission.caprice.title.includes('{h}'), 'RU spare_4h title must interpolate dynamic {h}=2');
    assert.ok(vmEn.mission.caprice.title.includes('2') && !vmEn.mission.caprice.title.includes('{h}'), 'EN spare_4h title must interpolate dynamic {h}=2');
  }
  {
    const S = startState(11);
    S.run.day = 5;
    S.stage = 9;
    S.stagesCleared = 9;
    S.totalStages = 10;
    S.mission.tutorial = false;
    S.mission.act = 3;
    S.mission.bugActive = false;
    S.mission.bugFixed = true;
    S.mission.externalUnknown = true;
    S.mission.researched = false;
    S.hoursLeft = 5;
    const vm = getViewModel(S, 'en');
    assert.equal(vm.denisHack.id, 'hack_copypaste');
    assert.equal(vm.denisHack.immediateHpLoss, 10, 'denisHack must expose immediateHpLoss=10');
    assert.equal(vm.denisHack.capsRankBelowS, true, 'denisHack must expose capsRankBelowS=true');
    assert.equal(vm.denisHack.finalStageEffect, 'noise', 'final-stage hack_copypaste must expose finalStageEffect=noise');
  }

  // 3. HUD elements & no hardcoded > 145 in denisHackPocket
  const boardSrc = readFileSync(path.resolve(import.meta.dirname, '../../public/play/board-ui.js'), 'utf8');
  const uiSharedSrc = readFileSync(path.resolve(import.meta.dirname, '../../public/play/ui-shared.js'), 'utf8');
  assert.ok(html.includes('id="mission-noisy-spec-pill"'), 'index.html must include #mission-noisy-spec-pill');
  assert.ok(uiSharedSrc.includes('missionNoisySpecPill') && boardSrc.includes('missionNoisySpecPill'), 'UI must wire missionNoisySpecPill');
  assert.ok(boardSrc.includes('noisySpecBadge'), 'board-ui.js must render noisySpecBadge on Day Shift planning cards');
  assert.equal(boardSrc.includes('+ hackCost > 145') || mainSrc.includes('+ hackCost > 145'), false, 'UI must not hardcode > 145 in denisHackPocket');
  assert.ok(boardSrc.includes('denisHackNoSBadge'), 'board-ui.js must render No-S badge on Denis Shortcut card');

  // 4. Mechanical effects in /grill-me and /prototype card info (RU & EN)
  assert.ok(ru['learn_grill-me_not'].includes('+10%'), 'RU learn_grill-me_not must mention +10% [Спека] on multiTicket');
  assert.ok(en['learn_grill-me_not'].includes('+10%'), 'EN learn_grill-me_not must mention +10% [Spec] on multiTicket');
  assert.ok(ru.learn_prototype_not.includes('Стек') || ru.learn_prototype_not.includes('шум'), 'RU learn_prototype_not must mention context clutter without /handoff');
  assert.ok(/clutter|noise|Stack/i.test(en.learn_prototype_not), 'EN learn_prototype_not must mention context clutter without /handoff');
});

test('Balance T02 (Slice 1): Dark Matt 11 attacks, 250 HP, Phase 2 thresholds, damages, moves, and observe(S).boss', () => {
  // 1. 11 attacks: all 9 legacy IDs preserved + 2 new Phase 2 attacks (2 per counter skill + feint_bait)
  assert.equal(BOSS_ATTACKS.length, 11);
  const byId = Object.fromEntries(BOSS_ATTACKS.map((a) => [a.id, a]));
  for (const legacyId of [
    'vibe_flood', 'jargon_storm', 'denis_ambush', 'log_avalanche',
    'oauth_curse', 'feint_bait', 'scope_creep', 'zombie_thread', 'trace_deluge',
  ]) {
    assert.ok(byId[legacyId], `Legacy attack ID ${legacyId} must be preserved`);
  }
  assert.deepEqual(byId.acronym_blizzard, { id: 'acronym_blizzard', phase: 2, counterId: 'boss_wait_what', dmg: 32 });
  assert.deepEqual(byId.ci_secrets_wall, { id: 'ci_secrets_wall', phase: 2, counterId: 'boss_wizard', dmg: 32 });
  assert.equal(byId.vibe_flood.dmg, 28);
  assert.equal(byId.oauth_curse.dmg, 32);
  assert.equal(byId.feint_bait.dmg, 40);

  // 2. Updated BOSS_MOVES stats
  assert.equal(BOSS_MOVES.boss_guard.counterDmg, 20);
  assert.equal(BOSS_MOVES.boss_guard.superGain, 25);
  assert.equal(BOSS_MOVES.boss_guard.guardDmg, 8);
  assert.equal(BOSS_MOVES.boss_guard.guardDmgHardcore, 10);
  assert.equal(BOSS_MOVES.boss_guard.guardSuperGain, 10);
  assert.equal(BOSS_MOVES.boss_super.superDmg, 50);
  assert.equal(BOSS_MOVES.boss_super.superHeal, 10);

  // 3. Initial state Normal vs Clean Run
  const normalS = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: false });
  assert.equal(normalS.boss.bossHp, 250);
  assert.equal(normalS.boss.bossMaxHp, 250);
  assert.equal(normalS.boss.phase2Threshold, 160);
  assert.equal(normalS.boss.cdMax, 2);

  const cleanS = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: true });
  assert.equal(cleanS.boss.bossHp, 250);
  assert.equal(cleanS.boss.phase2Threshold, 180);
  assert.equal(cleanS.boss.cdMax, 3);

  // 4. observe(S).boss exposes public arena fields
  const obs = observe(normalS);
  assert.ok(obs.boss && obs.boss.bossHp === 250 && obs.boss.cdMax === 2 && obs.boss.currentAttack);

  // 5. boss_vibecode: -30 Normal / -34 Clean Run, -50% Super, tornadoHits += 1
  normalS.boss.superCharge = 60;
  GAME_RULES.apply(normalS, { id: 'boss_vibecode' });
  assert.equal(normalS.boss.playerHp, 70);
  assert.equal(normalS.boss.superCharge, 10);
  assert.equal(normalS.trail.tornadoHits, 1);

  cleanS.boss.superCharge = 40;
  GAME_RULES.apply(cleanS, { id: 'boss_vibecode' });
  assert.equal(cleanS.boss.playerHp, 66);
  assert.equal(cleanS.boss.superCharge, 0);

  // 6. boss_guard vs normal: -8 Normal / -10 Clean Run, +10% Super, resets combo & lock
  normalS.boss.lockedMoveId = 'boss_clear';
  normalS.boss.combo = 3;
  const hpBeforeGuardN = normalS.boss.playerHp;
  const supBeforeGuardN = normalS.boss.superCharge;
  GAME_RULES.apply(normalS, { id: 'boss_guard' });
  assert.equal(normalS.boss.playerHp, hpBeforeGuardN - 8);
  assert.equal(normalS.boss.superCharge, supBeforeGuardN + 10);
  assert.equal(normalS.boss.combo, 0);
  assert.equal(normalS.boss.lockedMoveId, null);

  const hpBeforeGuardC = cleanS.boss.playerHp;
  GAME_RULES.apply(cleanS, { id: 'boss_guard' });
  assert.equal(cleanS.boss.playerHp, hpBeforeGuardC - 10);

  // 7. boss_super: 50 dmg + +10 HP heal + clears lock + extends combo
  normalS.boss.superCharge = 100;
  normalS.boss.lockedMoveId = 'boss_grill';
  normalS.boss.combo = 2;
  const hpBeforeSuper = normalS.boss.playerHp;
  const bossHpBeforeSuper = normalS.boss.bossHp;
  GAME_RULES.apply(normalS, { id: 'boss_super' });
  assert.equal(normalS.boss.bossHp, bossHpBeforeSuper - 50);
  assert.equal(normalS.boss.playerHp, Math.min(100, hpBeforeSuper + 10));
  assert.equal(normalS.boss.lockedMoveId, null);
  assert.equal(normalS.boss.combo, 3);

  // 8. Wrong counter: -25% Super + scaled damage (P1 28/34, P2 32/38, CD-trap 36/42, Feint 40/46)
  const wN = GAME_RULES.makeBossState(101, { rand: () => 0.5 }, { hideBadgesFromAct1: false });
  wN.boss.superCharge = 60;
  const wrongP1 = ['boss_clear', 'boss_wait_what'].find((id) => id !== wN.boss.currentAttack.counterId);
  GAME_RULES.apply(wN, { id: wrongP1 });
  assert.equal(wN.boss.playerHp, 100 - 28);
  assert.equal(wN.boss.superCharge, 35);

  wN.boss.phase = 2;
  wN.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
  wN.boss.currentAttackId = 'feint_bait';
  const hpBeforeFeint = wN.boss.playerHp;
  GAME_RULES.apply(wN, { id: 'boss_clear' });
  assert.equal(wN.boss.playerHp, hpBeforeFeint - 40);
  assert.equal(wN.boss.superCharge, 10);

  // Clean Run CD-trap wrong counter = 42 dmg
  const wC = GAME_RULES.makeBossState(101, { rand: () => 0.5 }, { hideBadgesFromAct1: true });
  wC.boss.phase = 2;
  wC.boss.currentAttack = { id: 'scope_creep', phase: 2, counterId: 'boss_grill', isCdTrap: true, dmg: 32 };
  wC.boss.currentAttackId = 'scope_creep';
  GAME_RULES.apply(wC, { id: 'boss_clear' });
  assert.equal(wC.boss.playerHp, 100 - 42);
});

test('Balance T02 (Slice 2): Boss computeRank (S/A/B/C), buildBossCertificateJson (rank/score), and Release Pass KO+rank+score', () => {
  const makeWin = (overrides = {}) => {
    const S = GAME_RULES.makeBossState(77, { rand: () => 0.5 }, { hideBadgesFromAct1: Boolean(overrides.hardcore) });
    S.boss.bossHp = 0;
    S.boss.round = overrides.round ?? 10;
    S.boss.playerHp = overrides.playerHp ?? 100;
    S.boss.maxCombo = overrides.maxCombo ?? 10;
    S.boss.vibecodeTriggered = Boolean(overrides.vibecodeTriggered);
    S.badMoves = overrides.badMoves ?? 0;
    S.directHintsUsed = overrides.directHintsUsed ?? 0;
    return S;
  };

  // S-rank Normal: 300 + (15-10)*35 + 100*3 + 10*15 = 300 + 175 + 300 + 150 = 925
  const sNorm = makeWin();
  const rNorm = GAME_RULES.computeRank(sNorm, 'en');
  assert.equal(rNorm.rank, 'S');
  assert.equal(rNorm.score, 925);
  assert.equal(rNorm.cappedByHint, false);

  // S-rank Clean Run: +100 -> 1025
  const sClean = makeWin({ hardcore: true });
  const rClean = GAME_RULES.computeRank(sClean, 'en');
  assert.equal(rClean.rank, 'S');
  assert.equal(rClean.score, 1025);

  // Capped to A by vibecodeTriggered (-150 -> 775)
  const sVibe = makeWin({ vibecodeTriggered: true });
  const rVibe = GAME_RULES.computeRank(sVibe, 'en');
  assert.equal(rVibe.rank, 'A');
  assert.equal(rVibe.score, 775);
  assert.equal(rVibe.cappedByHint, true);

  // Capped to A by directHintsUsed > 0 (score still 925, cappedByHint true)
  const sHint = makeWin({ directHintsUsed: 1 });
  const rHint = GAME_RULES.computeRank(sHint, 'en');
  assert.equal(rHint.rank, 'A');
  assert.equal(rHint.score, 925);
  assert.equal(rHint.cappedByHint, true);

  // B-rank: win with HP=40, badMoves=2
  const sB = makeWin({ playerHp: 40, badMoves: 2, round: 12 });
  assert.equal(GAME_RULES.computeRank(sB, 'en').rank, 'B');

  // C-rank on win with HP < 25
  const sCLow = makeWin({ playerHp: 20, badMoves: 3, round: 14 });
  assert.equal(GAME_RULES.computeRank(sCLow, 'en').rank, 'C');

  // Defeat score: round((250 - 100) * 1.5) = 225, rank C
  const sLoss = GAME_RULES.makeBossState(77, { rand: () => 0.5 });
  sLoss.boss.bossHp = 100;
  sLoss.boss.playerHp = 0;
  const rLoss = GAME_RULES.computeRank(sLoss, 'en');
  assert.equal(rLoss.rank, 'C');
  assert.equal(rLoss.score, 225);

  // buildBossCertificateJson includes rank & score
  const cert = JSON.parse(GAME_RULES.buildBossCertificateJson(sNorm, 'en'));
  assert.equal(cert.verdict, 'PROMOTED_TO_PROD');
  assert.equal(cert.rank, 'S');
  assert.equal(cert.score, 925);

  // buildReleasePassData keeps KO stamp and displays rank & score
  const passEn = buildReleasePassData(sNorm, 'en');
  const passRu = buildReleasePassData(sNorm, 'ru');
  assert.equal(passEn.stampValue, 'KO');
  assert.ok(passEn.detailsLine2.includes('Rank S') && passEn.detailsLine2.includes('925'), `EN boss pass line2: ${passEn.detailsLine2}`);
  assert.ok(passRu.detailsLine2.includes('Ранг S') && passRu.detailsLine2.includes('925'), `RU boss pass line2: ${passRu.detailsLine2}`);
});

test('Balance T02 (Slice 3): Boss 2-step requestHint (L1 -> L2) tracks directHintsUsed and caps rank below S', () => {
  const S = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: false });
  assert.equal(S.directHintsUsed, 0);

  // L1 hint: situational cue, no button name, no directHintsUsed increment
  const l1En = requestHint(S, 'en', { level: 1, record: true });
  const l1Ru = requestHint(S, 'ru', { level: 1, record: true });
  assert.equal(l1En.level, 1);
  assert.equal(l1En.actionId, null);
  assert.equal(l1En.canRevealDirect, true);
  assert.equal(l1En.speaker, 'bot');
  assert.equal(S.directHintsUsed, 0);
  assert.equal(S.mission.directHintsUsed || 0, 0);
  assert.ok(l1En.text.length > 10 && l1En.text.length <= 110, `EN L1 counter: ${l1En.text}`);
  assert.ok(l1Ru.text.length > 10 && l1Ru.text.length <= 110, `RU L1 counter: ${l1Ru.text}`);

  // L2 hint with record: true increments S.directHintsUsed & S.mission.directHintsUsed
  const l2En = requestHint(S, 'en', { level: 2, record: true });
  assert.equal(l2En.level, 2);
  assert.equal(l2En.actionId, S.boss.currentAttack.counterId);
  assert.equal(l2En.canRevealDirect, false);
  assert.equal(S.directHintsUsed, 1);
  assert.equal(S.mission.directHintsUsed, 1);

  // L2 hint with record: false does not double-count
  requestHint(S, 'en', { level: 2, record: false });
  assert.equal(S.directHintsUsed, 1);

  // Dynamic guardDmg (8 Normal / 10 Clean Run) & guardSuperGain (10%) in boss_hint_cd_trap
  const cdNorm = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: false });
  cdNorm.boss.phase = 2;
  cdNorm.boss.lockedMoveId = 'boss_clear';
  cdNorm.boss.currentAttack = { id: 'zombie_thread', phase: 2, counterId: 'boss_clear', isCdTrap: true, dmg: 32 };
  cdNorm.boss.currentAttackId = 'zombie_thread';
  const cdHintNorm = requestHint(cdNorm, 'en', { level: 2, record: false });
  assert.equal(cdHintNorm.actionId, 'boss_guard');
  assert.ok(cdHintNorm.text.includes('8') && cdHintNorm.text.includes('10%'), `Normal CD hint: ${cdHintNorm.text}`);

  const cdClean = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: true });
  cdClean.boss.phase = 2;
  cdClean.boss.lockedMoveId = 'boss_clear';
  cdClean.boss.currentAttack = { id: 'zombie_thread', phase: 2, counterId: 'boss_clear', isCdTrap: true, dmg: 32 };
  cdClean.boss.currentAttackId = 'zombie_thread';
  const cdHintClean = requestHint(cdClean, 'en', { level: 2, record: false });
  assert.equal(cdHintClean.actionId, 'boss_guard');
  assert.ok(cdHintClean.text.includes('10 HP') && cdHintClean.text.includes('10%'), `Clean Run CD hint: ${cdHintClean.text}`);

  // Super hint mentions +10 HP heal
  cdNorm.boss.superCharge = 100;
  const supHintEn = requestHint(cdNorm, 'en', { level: 2, record: false });
  const supHintRu = requestHint(cdNorm, 'ru', { level: 2, record: false });
  assert.equal(supHintEn.actionId, 'boss_super');
  assert.ok(supHintEn.text.includes('50') && supHintEn.text.includes('+10 HP'), `EN super hint: ${supHintEn.text}`);
  assert.ok(supHintRu.text.includes('50') && supHintRu.text.includes('+10'), `RU super hint: ${supHintRu.text}`);

  // L1 feint, cd_trap, and super cues all work without incrementing directHintsUsed
  const supL1 = requestHint(cdNorm, 'en', { level: 1, record: true });
  assert.equal(supL1.level, 1);
  assert.equal(supL1.actionId, null);
  assert.equal(cdNorm.directHintsUsed, 0);
});

test('Balance T02 (Slice 5): Dark Matt 7-point CI gate (>=50 seeds × Normal & Clean Run) + zero impossible CD-locks + main.js wiring', () => {
  const SEEDS = 60;

  const runBossSim = (seed, hardcore, kind) => {
    const { kernel, api } = loadKernel();
    startBoss(api, seed, { hideBadgesFromAct1: hardcore });
    const policy = makeBossPolicy(kind, seed);
    let impossibleCdLocks = 0;
    let consecutiveCdTraps = 0;
    let prevWasCdTrap = false;
    let maxDisguiseTurns = 0;
    let disguiseTurnsSeen = 0;
    let steps = 0;
    while (api.status() === 'playing' && steps++ < 80) {
      const S = kernel.S;
      const legal = legalActionIds(S);
      if (!legal.includes('boss_guard') && !legal.includes('boss_super')) {
        impossibleCdLocks += 1;
      }
      const isCd = Boolean(S.boss.currentAttack && S.boss.currentAttack.isCdTrap);
      if (isCd && prevWasCdTrap) consecutiveCdTraps += 1;
      prevWasCdTrap = isCd;
      if (S.boss.vibecodeDisguised) {
        disguiseTurnsSeen += 1;
        maxDisguiseTurns = Math.max(maxDisguiseTurns, disguiseTurnsSeen);
      }
      const obs = observe(S);
      const act = policy({ observation: obs, legal });
      assert.equal(api.step(act), true, `runBossSim(seed=${seed}, kind=${kind}): action "${act}" rejected`);
    }
    const S = kernel.S;
    const r = GAME_RULES.computeRank(S, 'en');
    return {
      won: api.status() === 'won',
      rank: r.rank,
      score: r.score,
      round: S.boss.round,
      hp: S.boss.playerHp,
      cdDone: S.boss.cdConflictsDone || 0,
      impossibleCdLocks,
      consecutiveCdTraps,
      disguiseTurnsSeen,
    };
  };

  for (const hardcore of [false, true]) {
    const modeLabel = hardcore ? 'Clean Run' : 'Normal';
    const evalKind = (kind) => {
      let wins = 0;
      let sRanks = 0;
      let rounds = 0;
      let hpSum = 0;
      let scoreSum = 0;
      let impossibleCdLocks = 0;
      let consecutiveCdTraps = 0;
      let maxCdDone = 0;
      for (let i = 1; i <= SEEDS; i++) {
        const res = runBossSim(i * 73 + 7, hardcore, kind);
        if (res.won) {
          wins += 1;
          if (res.rank === 'S') sRanks += 1;
          rounds += res.round;
          hpSum += res.hp;
        }
        scoreSum += res.score;
        impossibleCdLocks += res.impossibleCdLocks;
        consecutiveCdTraps += res.consecutiveCdTraps;
        maxCdDone = Math.max(maxCdDone, res.cdDone);
      }
      return {
        wr: wins / SEEDS,
        sr: sRanks / SEEDS,
        avgRound: wins ? rounds / wins : 0,
        avgHp: wins ? hpSum / wins : 0,
        avgScore: scoreSum / SEEDS,
        impossibleCdLocks,
        consecutiveCdTraps,
        maxCdDone,
      };
    };

    // Gate 1: optimal_smart — 100% win, 9–11.5 rounds, HP >= 90, S >= 90%, 0 impossible CD-locks, never consecutive CD-traps
    const opt = evalKind('optimal_smart');
    assert.equal(opt.wr, 1, `${modeLabel} optimal_smart WR must be 100% (got ${opt.wr})`);
    assert.ok(opt.avgRound >= 9 && opt.avgRound <= 11.5, `${modeLabel} optimal_smart avgRound ${opt.avgRound} must be in [9, 11.5]`);
    assert.ok(opt.avgHp >= 90, `${modeLabel} optimal_smart avgHp ${opt.avgHp} must be >= 90`);
    assert.ok(opt.sr >= 0.9, `${modeLabel} optimal_smart S-rank ${opt.sr} must be >= 90%`);
    assert.equal(opt.impossibleCdLocks, 0, `${modeLabel} must have 0 impossible CD-locks`);
    assert.equal(opt.consecutiveCdTraps, 0, `${modeLabel} must never spawn consecutive CD-traps`);
    assert.ok(opt.maxCdDone <= (hardcore ? 3 : 2), `${modeLabel} CD-traps ${opt.maxCdDone} exceeded limit`);

    // Gate 2: optimal_no_super — slower by >= 1.5 rounds, lower HP by >= 8 (Normal) / >= 20 (Clean Run)
    const noSup = evalKind('optimal_no_super');
    assert.ok(noSup.avgRound - opt.avgRound >= 1.5, `${modeLabel} optimal_no_super (${noSup.avgRound}) must be >=1.5 rounds slower than optimal_smart (${opt.avgRound})`);
    const minHpDiff = hardcore ? 20 : 8;
    assert.ok(opt.avgHp - noSup.avgHp >= minHpDiff, `${modeLabel} optimal_no_super HP (${noSup.avgHp}) must be >=${minHpDiff} lower than optimal_smart (${opt.avgHp})`);

    // Gate 3: no_guard_optimal = 0% wins
    assert.equal(evalKind('no_guard_optimal').wr, 0, `${modeLabel} no_guard_optimal must be 0% WR`);

    // Gate 4: all cheeses = 0% wins
    for (const cheese of ['guard_spam_plus_super', 'guard_spam_only', 'vibecode_spam', 'random_legal']) {
      assert.equal(evalKind(cheese).wr, 0, `${modeLabel} ${cheese} must be 0% WR`);
    }

    // Gate 5: mistake_2 = 100%, mistake_3 = 0% in Clean Run & >0% in Normal, mistake_4 = 0%
    assert.equal(evalKind('mistake_2').wr, 1, `${modeLabel} mistake_2 must be 100% WR`);
    const m3 = evalKind('mistake_3');
    if (hardcore) {
      assert.equal(m3.wr, 0, `Clean Run mistake_3 must be 0% WR (got ${m3.wr})`);
    } else {
      assert.ok(m3.wr > 0, `Normal mistake_3 must be >0% WR (got ${m3.wr})`);
    }
    assert.equal(evalKind('mistake_4').wr, 0, `${modeLabel} mistake_4 must be 0% WR`);

    // Gate 6: vibecode_once = 100% wins, rank <= A (0% S), score gap >= 250
    const vibe = evalKind('vibecode_once');
    assert.equal(vibe.wr, 1, `${modeLabel} vibecode_once must be 100% WR`);
    assert.equal(vibe.sr, 0, `${modeLabel} vibecode_once must never get S-rank`);
    assert.ok(opt.avgScore - vibe.avgScore >= 250, `${modeLabel} vibecode_once score gap (${opt.avgScore - vibe.avgScore}) must be >= 250`);
  }

  // Gate 7: L1 hint preserves S-rank; L2 hint records directHintsUsed and caps rank below S
  for (const useL2 of [false, true]) {
    const { kernel, api } = loadKernel();
    startBoss(api, 73 + 7, { hideBadgesFromAct1: false });
    const S = kernel.S;
    requestHint(S, 'en', { level: 1, record: true });
    assert.equal(S.directHintsUsed, 0);
    if (useL2) {
      requestHint(S, 'en', { level: 2, record: true });
      assert.equal(S.directHintsUsed, 1);
      assert.equal(S.mission.directHintsUsed, 1);
    }
    const policy = makeBossPolicy('optimal_smart', 80);
    let guard = 0;
    while (api.status() === 'playing' && guard++ < 40) {
      const act = policy({ observation: observe(kernel.S), legal: legalActionIds(kernel.S) });
      assert.equal(api.step(act), true, `Gate 7 (useL2=${useL2}): action "${act}" rejected`);
    }
    assert.equal(api.status(), 'won');
    const r = GAME_RULES.computeRank(kernel.S, 'en');
    assert.equal(r.rank, useL2 ? 'A' : 'S');
    assert.equal(r.cappedByHint, useL2);
  }

  // Verify UI modules & end-modal-ui.js wiring for boss 2-step hints, rank/score end screen, rank disclosure, and dynamic phase2Threshold
  const disclosuresSrc = readFileSync(new URL('../../public/play/disclosures.js', import.meta.url), 'utf8');
  const boardSrc = readFileSync(new URL('../../public/play/board-ui.js', import.meta.url), 'utf8');
  const modalsSrc = readFileSync(new URL('../../public/play/modals-ui.js', import.meta.url), 'utf8');
  const endModalUiSrc = readFileSync(new URL('../../public/play/end-modal-ui.js', import.meta.url), 'utf8');
  assert.ok(endModalUiSrc.includes("t('boss_tally_score')") && endModalUiSrc.includes('rankGlyph: bossRank'), 'end-modal-ui.js must render boss rank stamp and 4-tile 2x2 boss tally');
  assert.ok(disclosuresSrc.includes("t('discRankBossFormulaText'"), 'disclosures.js must render boss rank formula in disclosure popover');
  assert.ok(boardSrc.includes("t('bossAskBotRevealBtn')"), 'board-ui.js must render L1->L2 reveal label on boss hint button');
  assert.ok(modalsSrc.includes("t('boss_move_phase2_lock_sub', { hp:"), 'modals-ui.js must pass dynamic phase2Threshold to boss_move_phase2_lock_sub');
});

test('Balance T03 (Slice 1): Ship Week 99h curated budget curve (ship_week_v2), roguelite_v1 STAGE_SLOTS 92h preserved, 3-profile SCENARIO_POOL on Stages 4-10, and Stage 1 Tutorial Shield', () => {
  // 1. Curated Ship Week v2 total budget = 99h (12/7/6/13/5/9/8/8/12/19)
  const stdTier = { totalStages: 10, extraHours: 0, tokenJitter: 0 };
  const curatedQueue = buildCampaignQueue(stdTier, () => 0.5, { campaignRunCount: 0 });
  assert.equal(curatedQueue.length, 10, 'Ship Week must keep all 10 stages');
  const expectedCuratedBudgets = [12, 7, 6, 13, 5, 8, 8, 8, 12, 16];
  const actualCuratedBudgets = curatedQueue.map((m) => m.hoursBudget);
  assert.deepEqual(actualCuratedBudgets, expectedCuratedBudgets, 'Curated Ship Week v2 hoursBudget curve must match calibrated curve');
  assert.equal(
    actualCuratedBudgets.reduce((a, b) => a + b, 0),
    95,
    'Curated Ship Week v2 total hoursBudget must be exactly 95h',
  );

  // Slot defaults (non-offRepo Stage 5 = 12h, non-inplace Stage 7 = 12h, non-handoffExt Stage 8 = 7h)
  const expectedSlotBudgets = [11, 6, 6, 12, 12, 6, 12, 7, 12, 18];
  const expectedSlotTokens = [12, 26, 86, 96, 102, 66, 76, 78, 124, 96];
  assert.deepEqual(STAGE_SLOTS.map((s) => s.hoursBudget), expectedSlotBudgets, 'STAGE_SLOTS hoursBudget must match spec 3.1');
  assert.deepEqual(STAGE_SLOTS.map((s) => s.startTokens), expectedSlotTokens, 'STAGE_SLOTS startTokens must match spec 3.1');

  // Non-offRepo Stage 5, spec Stage 7, and non-handoffExt Stage 8 budgets via buildScenarioStage
  const byId = new Map(SCENARIO_POOL.map((sc) => [sc.id, sc]));
  const rng = () => 0.5;
  const st5Std = buildScenarioStage(STAGE_SLOTS[4], byId.get('wh-signing-research'), stdTier, rng, { campaignRunCount: 0 });
  assert.equal(st5Std.hoursBudget, 12, 'In-repo Stage 5 must have 12h budget');
  const st7Spec = buildScenarioStage(STAGE_SLOTS[6], byId.get('pay-multicurrency-map'), stdTier, rng, { campaignRunCount: 0 });
  assert.equal(st7Spec.hoursBudget, 12, 'Spec-destination Stage 7 must have 12h budget');
  const st8Std = buildScenarioStage(STAGE_SLOTS[7], byId.get('wh-prod-secrets-wall'), stdTier, rng, { campaignRunCount: 0 });
  assert.equal(st8Std.hoursBudget, 7, 'Non-handoffExternal Stage 8 must have 7h budget');

  // 2. Stages 4-10 SCENARIO_POOL have 3 distinct tactical profiles (curated / heavy noise >=18k / dense task with no noise >=18k)
  const sumBlocks = (sc) => sc.stackBlocks.reduce((acc, b) => acc + b.tokensK, 0);
  const maxNonJargonNoise = (sc) => Math.max(0, ...sc.stackBlocks.filter((b) => b.noise && !b.jargon).map((b) => b.tokensK));
  const taskTotal = (sc) => sc.stackBlocks.filter((b) => !b.noise).reduce((acc, b) => acc + b.tokensK, 0);

  const stageProfiles = [
    { stage: 4, k1: 'cart-oneclick-ui', k2: 'ana-filters-proto', k3: 'pay-split-proto', total: 96, k2Noise: 54, k3Task: 82 },
    { stage: 5, k1: 'pay-3ds-research', k2: 'wh-signing-research', k3: 'ana-warehouse-research', total: 102, k2Noise: 52, k3Task: 56 },
    { stage: 6, k1: 'auth-middleware-debt', k2: 'db-legacy-monolith', k3: 'cart-spaghetti-debt', total: 66, k2Noise: 46, k3Task: 52 },
    { stage: 7, k1: 'db-zero-downtime-map', k2: 'pay-multicurrency-map', k3: 'auth-multitenant-map', total: 76, k2Noise: 48, k3Task: 64 },
    { stage: 8, k1: 'ana-oauth-wall', k2: 'wh-prod-secrets-wall', k3: 'pay-kyc-wall', total: 78, k2Noise: 52, k3Task: 64 },
    { stage: 9, k1: 'pay-nightshift-pack', k2: 'cart-nightshift-pack', k3: 'db-nightshift-pack', total: null, k2Noise: 54, k3Task: 56 },
    { stage: 10, k1: 'pay-friday-boss', k2: 'cart-friday-boss', k3: 'wh-friday-boss', total: 96, k2Noise: 50, k3Task: 54 },
  ];

  for (const p of stageProfiles) {
    const sc1 = byId.get(p.k1);
    const sc2 = byId.get(p.k2);
    const sc3 = byId.get(p.k3);
    assert.ok(sc1 && sc2 && sc3, `Stage ${p.stage}: all 3 scenario IDs must exist`);
    if (p.total !== null) {
      assert.equal(sumBlocks(sc1), p.total, `Stage ${p.stage} K1 (${p.k1}) stack total must be ${p.total}k`);
      assert.equal(sumBlocks(sc2), p.total, `Stage ${p.stage} K2 (${p.k2}) stack total must be ${p.total}k`);
      assert.equal(sumBlocks(sc3), p.total, `Stage ${p.stage} K3 (${p.k3}) stack total must be ${p.total}k`);
    } else {
      assert.equal(sumBlocks(sc1), 124, 'Stage 9 K1 stack total must be 124k');
      assert.equal(sumBlocks(sc2), 98, 'Stage 9 K2 stack total must be 98k');
      assert.equal(sumBlocks(sc3), 98, 'Stage 9 K3 stack total must be 98k');
    }
    assert.equal(maxNonJargonNoise(sc2), p.k2Noise, `Stage ${p.stage} K2 (${p.k2}) heavy noise block must be ${p.k2Noise}k`);
    assert.ok(maxNonJargonNoise(sc3) < 18, `Stage ${p.stage} K3 (${p.k3}) must have NO non-jargon noise block >=18k (got ${maxNonJargonNoise(sc3)}k)`);
    assert.equal(taskTotal(sc3), p.k3Task, `Stage ${p.stage} K3 (${p.k3}) task tokens must be ${p.k3Task}k`);
  }

  // 3. Stage 1 Tutorial Shield (R19) stays intact under the 12h ship_week_v2 budget
  const { api } = loadKernel();
  startCampaign(api, 7);
  const s1 = api.state();
  assert.equal(s1.hoursLimit, 12, 'Stage 1 starts at 12h in ship_week_v2');
  assert.equal(s1.repoHealth, 100, 'Ship Week starts at 100% Repo Health');
  GAME_RULES.apply(api.state(), { id: 'implement' }); // Mistake before /setup -> Tutorial Shield rolls back
  assert.equal(api.state().hoursLeft, 12, 'Stage 1 Tutorial Shield must roll back hours on first mistake');
  assert.equal(api.state().repoHealth, 100, 'Stage 1 Tutorial Shield must roll back Repo Health on first mistake');
  assert.equal(api.state().badMoves, 0, 'Stage 1 Tutorial Shield must roll back badMoves on first mistake');
});

test('Balance T03 (Slice 2): Campaign events (jargon_burst 30% / 0h, oauth_wall +1h only at <=2h), /retro salvage (+1h / +15% / 0 score), and COMPLICATIONS guards', () => {
  // 1. COMPLICATIONS guards
  const tight = COMPLICATIONS.find((c) => c.id === 'tight-deadline');
  const jargonSpike = COMPLICATIONS.find((c) => c.id === 'jargon-spike');
  const manualWall = COMPLICATIONS.find((c) => c.id === 'manual-env-wall');
  assert.ok(tight && jargonSpike && manualWall, 'Core complications must exist');

  assert.equal(tight.compatible({ tutorial: false, hoursBudget: 11, checkShift: false }), false, 'tight-deadline must reject hoursBudget < 12');
  assert.equal(tight.compatible({ tutorial: false, hoursBudget: 12, checkShift: true }), false, 'tight-deadline must reject checkShift stages');
  assert.equal(tight.compatible({ tutorial: true, hoursBudget: 12, checkShift: false }), false, 'tight-deadline must reject tutorial');
  assert.equal(tight.compatible({ tutorial: false, hoursBudget: 12, checkShift: false }), true, 'tight-deadline must accept non-tutorial, non-checkShift hoursBudget >= 12');

  const mHighJ = { num: 6, hoursBudget: 12, startTokens: 66, startStack: [], jargonFog: false, jargonCleared: false };
  jargonSpike.apply(mHighJ);
  assert.equal(mHighJ.hoursBudget, 12, 'jargon-spike must NOT grant +1h when hoursBudget > 8');

  const mLowJ = { num: 6, hoursBudget: 6, startTokens: 66, startStack: [], jargonFog: false, jargonCleared: false };
  jargonSpike.apply(mLowJ);
  assert.equal(mLowJ.hoursBudget, 7, 'jargon-spike must grant +1h when hoursBudget <= 8');

  const mHighW = { num: 9, hoursBudget: 12, startTokens: 96, startStack: [], humanWall: false, wizardDone: false };
  manualWall.apply(mHighW);
  assert.equal(mHighW.hoursBudget, 12, 'manual-env-wall must NOT grant +1h when hoursBudget > 8');

  const mLowW = { num: 8, hoursBudget: 7, startTokens: 78, startStack: [], humanWall: false, wizardDone: false };
  manualWall.apply(mLowW);
  assert.equal(mLowW.hoursBudget, 8, 'manual-env-wall must grant +1h when hoursBudget <= 8');

  // 2. /retro salvage (roguelite_v1): retro-salvage-hours gives +1h and 0 score; retro-salvage-heal gives +15% HP and 0 score
  const { api } = loadKernel();
  startDaily(api, '2026-01-02');
  const sH = api.state();
  sH.shelf.retroChips = ['deep_modules', 'tdd_seams', 'double_review', 'clean_pr'];
  sH.mission.retroWindow = true;
  sH.mission.retroOptions = ['auto_wizard', 'quick_clear'];
  sH.nextStageBonusHours = 0;
  const nextBaseH = sH.future && sH.future[0] ? sH.future[0].hoursBudget : 7;
  const scoreBeforeH = sH.score;
  GAME_RULES.apply(sH, { id: 'retro-salvage-hours' });
  assert.equal(sH.score, scoreBeforeH, 'retro-salvage-hours must grant 0 score');
  assert.equal(sH.hoursLimit, nextBaseH + 1, `retro-salvage-hours must grant +1h (not +2h) to next stage (${nextBaseH}h -> ${nextBaseH + 1}h)`);

  jumpRogueliteStage(api, 11, 0);
  const sHeal = api.state();
  sHeal.shelf.retroChips = ['tdd_seams', 'double_review', 'quick_clear', 'auto_wizard'];
  sHeal.repoHealth = 70;
  sHeal.mission.retroWindow = true;
  sHeal.mission.retroOptions = ['auto_wizard', 'quick_clear'];
  const scoreBeforeHeal = sHeal.score;
  GAME_RULES.apply(sHeal, { id: 'retro-salvage-heal' });
  assert.equal(sHeal.score, scoreBeforeHeal, 'retro-salvage-heal must grant 0 score');
  assert.equal(sHeal.repoHealth, 85, 'retro-salvage-heal must heal +15% Repo Health (70 -> 85)');

  // 3. roguelite_v1 mid-stage events: jargon_burst grants 0h insurance even when hoursLeft <= 4; oauth_wall grants +1h ONLY when hoursLeft <= 2
  let sawJargonNoFreeHour = false;
  let sawOauthNoFreeHourAt3 = false;
  let sawOauthFreeHourAt2 = false;

  for (let seed = 1; seed <= 80 && (!sawJargonNoFreeHour || !sawOauthNoFreeHourAt3 || !sawOauthFreeHourAt2); seed++) {
    // Probe jargon_burst on roguelite_v1 Stage 9 (Risk Zone, hoursLeft = 4 -> after 1h to-spec = 3h, must NOT bounce back to 4h!)
    if (!sawJargonNoFreeHour) {
      const st = makeRogueliteStageState(seed, 8);
      st.mission.grilled = true;
      st.mission.jargonCleared = true;
      st.mission.jargonFog = false;
      st.stack = [{ id: 'risk-blk', kind: 'task', tokensK: 95, noise: false, jargon: false }];
      st.contextK = 95;
      st.hoursLeft = 4;
      st.turn = 2;
      GAME_RULES.apply(st, { id: 'to-spec' }); // costs 1h -> 3h left; contextK 95+18=113 > 100 -> eligible for jargon_burst
      if (st.mission.midEventsFired.includes('jargon_burst')) {
        assert.equal(st.hoursLeft, 3, `seed ${seed}: jargon_burst must give 0h insurance (expected 3h left, got ${st.hoursLeft})`);
        sawJargonNoFreeHour = true;
      }
    }

    // Probe oauth_wall on roguelite_v1 Stage 9 (Act 3, wizard known, grilled=true) at hoursLeft=4 (after 1h action -> 3h, must NOT get +1h)
    if (!sawOauthNoFreeHourAt3) {
      const st = makeRogueliteStageState(seed, 8);
      st.mission.grilled = true;
      st.mission.jargonCleared = true;
      st.mission.jargonFog = false;
      st.stack = [{ id: 'clean-blk', kind: 'task', tokensK: 20, noise: false, jargon: false }];
      st.contextK = 20;
      st.hoursLeft = 4;
      st.turn = 3;
      GAME_RULES.apply(st, { id: 'to-spec' }); // costs 1h -> 3h left; eligible for oauth_wall
      if (st.mission.midEventsFired.includes('oauth_wall')) {
        assert.equal(st.hoursLeft, 3, `seed ${seed}: oauth_wall must NOT give +1h when hoursLeft is 3 (> 2)`);
        sawOauthNoFreeHourAt3 = true;
      }
    }

    // Probe oauth_wall at hoursLeft=3 (after 1h action -> 2h, MUST get +1h -> 3h)
    if (!sawOauthFreeHourAt2) {
      const st = makeRogueliteStageState(seed, 8);
      st.mission.grilled = true;
      st.mission.jargonCleared = true;
      st.mission.jargonFog = false;
      st.stack = [{ id: 'clean-blk', kind: 'task', tokensK: 20, noise: false, jargon: false }];
      st.contextK = 20;
      st.hoursLeft = 3;
      st.turn = 3;
      GAME_RULES.apply(st, { id: 'to-spec' }); // costs 1h -> 2h left; eligible for oauth_wall -> +1h -> 3h
      if (st.mission.midEventsFired.includes('oauth_wall')) {
        assert.equal(st.hoursLeft, 3, `seed ${seed}: oauth_wall MUST give +1h when hoursLeft <= 2 (2h -> 3h)`);
        sawOauthFreeHourAt2 = true;
      }
    }
  }
  assert.ok(sawJargonNoFreeHour, 'Must observe at least one jargon_burst trigger across seeds 1..80');
  assert.ok(sawOauthNoFreeHourAt3, 'Must observe at least one oauth_wall trigger at hoursLeft=3 across seeds 1..80');
  assert.ok(sawOauthFreeHourAt2, 'Must observe at least one oauth_wall trigger at hoursLeft=2 across seeds 1..80');
});

test('Balance T03 (Slice 3): S.trail.reviewPushes counter and computeEpilogueArchetype for all 4 epilogue archetypes', () => {
  // 1. S.trail.reviewPushes starts at 0 and increments on review_push (roguelite_v1)
  const S = makeRogueliteStageState(7, 5); // roguelite_v1 Stage 6
  assert.equal(S.trail.reviewPushes, 0, 'S.trail.reviewPushes must initialize to 0');
  S.mission.pendingReviewChoice = {
    sourceAction: 'implement',
    risk: 45,
    kind: 'standards',
    fixHours: 1,
    pushDamage: 12,
    sourceMeta: { cost: 24, multiTicketTicketOnly: false, inRisk: false },
  };
  GAME_RULES.apply(S, { id: 'review_push' });
  assert.equal(S.trail.reviewPushes, 1, 'review_push must increment S.trail.reviewPushes');

  // 2. Priority 1: king_of_duct_tape (denisHacksUsed >= 2) overrides everything
  assert.equal(
    computeEpilogueArchetype({
      shelf: { glossary: true },
      repoHealth: 50,
      trail: { denisHacksUsed: 2, tornadoHits: 2, reviewBounces: 3, reviewPushes: 1, unresolvedDebt: 1, riskBuilds: 2 },
    }).id,
    'king_of_duct_tape',
  );

  // 3. Priority 2: adrenaline_firefighter (tornadoHits >= 1 || health < 65 || reviewBounces >= 2)
  assert.equal(
    computeEpilogueArchetype({
      shelf: { glossary: true },
      repoHealth: 95,
      trail: { denisHacksUsed: 0, tornadoHits: 0, reviewBounces: 2, reviewPushes: 0, unresolvedDebt: 0, riskBuilds: 0 },
    }).id,
    'adrenaline_firefighter',
    'reviewBounces >= 2 must trigger adrenaline_firefighter even at 95% HP and 0 tornadoHits',
  );
  assert.equal(
    computeEpilogueArchetype({
      shelf: { glossary: true },
      repoHealth: 64,
      trail: { denisHacksUsed: 0, tornadoHits: 0, reviewBounces: 0, reviewPushes: 0, unresolvedDebt: 0, riskBuilds: 0 },
    }).id,
    'adrenaline_firefighter',
  );

  // 4. Priority 3: architect (denisHacksUsed===0 && reviewPushes===0 && glossary && debt===0 && health>=85 && riskBuilds===0)
  assert.equal(
    computeEpilogueArchetype({
      shelf: { glossary: true },
      repoHealth: 85,
      trail: { denisHacksUsed: 0, reviewPushes: 0, tornadoHits: 0, reviewBounces: 1, unresolvedDebt: 0, riskBuilds: 0, grillMeUsed: 1, parallelBuilds: 3 },
    }).id,
    'architect',
    'Clean architect at HP 85, 0 hacks, 0 pushes, 0 debt, 0 riskBuilds must get architect even if grillMeUsed/parallelBuilds > 0',
  );
  // Health 84 or reviewPushes >= 1 or denisHacksUsed === 1 fails Priority 3 -> falls through to night_sprinter when sprinter condition holds
  assert.equal(
    computeEpilogueArchetype({
      shelf: { glossary: true },
      repoHealth: 90,
      trail: { denisHacksUsed: 1, reviewPushes: 0, tornadoHits: 0, reviewBounces: 0, unresolvedDebt: 0, riskBuilds: 0 },
    }).id,
    'night_sprinter',
    'denisHacksUsed === 1 must disqualify architect and trigger night_sprinter',
  );
  assert.equal(
    computeEpilogueArchetype({
      shelf: { glossary: true },
      repoHealth: 90,
      trail: { denisHacksUsed: 0, reviewPushes: 1, tornadoHits: 0, reviewBounces: 1, unresolvedDebt: 0, riskBuilds: 0, parallelBuilds: 2 },
    }).id,
    'night_sprinter',
    'reviewPushes === 1 must disqualify architect and allow night_sprinter',
  );
  assert.equal(
    computeEpilogueArchetype({
      shelf: { glossary: true },
      repoHealth: 84,
      trail: { denisHacksUsed: 0, reviewPushes: 0, tornadoHits: 0, reviewBounces: 0, unresolvedDebt: 0, riskBuilds: 0, grillMeUsed: 1 },
    }).id,
    'night_sprinter',
    'health < 85 (84) must disqualify architect and allow night_sprinter via grillMeUsed >= 1',
  );

  // 5. Fallback: architect when none of 1..4 match
  assert.equal(
    computeEpilogueArchetype({
      shelf: { glossary: false },
      repoHealth: 80,
      trail: { denisHacksUsed: 0, reviewPushes: 0, tornadoHits: 0, reviewBounces: 0, unresolvedDebt: 0, riskBuilds: 0, grillMeUsed: 0, parallelBuilds: 0 },
    }).id,
    'architect',
    'Fallback when no other archetype triggers must be architect per spec 3.2',
  );
});

test('Balance T03 (Slice 4): RU/EN copy sync for /retro salvage (+1h, 0 score), epilogue summaries, and campaign hints without Avoid terms', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. /retro salvage: +1h (never +2h) and 0 score (never +25 points)
  const salvageKeys = [
    'retroSalvageHoursBtn',
    'stamp_retro_salvage_hours',
    'notice_retro_salvage_hours',
    'notice_retro_salvage_heal',
    'bark_retro_salvage_hours',
    'act_retro-salvage-hours_cmd',
    'act_retro-salvage-hours_ru',
    'learn_retro-salvage-hours_when',
    'learn_retro-salvage-heal_not',
  ];
  for (const k of salvageKeys) {
    assert.ok(ru[k] && en[k], `Key ${k} must exist in both RU and EN`);
    assert.equal(/\+2[\s\u00a0]*(ч|h|час|hour)|два часа|two extra hours/i.test(ru[k]), false, `ru.${k} must not promise +2h: ${ru[k]}`);
    assert.equal(/\+2[\s\u00a0]*(ч|h|час|hour)|два часа|two extra hours/i.test(en[k]), false, `en.${k} must not promise +2h: ${en[k]}`);
    assert.equal(/\+25/.test(ru[k]), false, `ru.${k} must not promise +25 score: ${ru[k]}`);
    assert.equal(/\+25/.test(en[k]), false, `en.${k} must not promise +25 score: ${en[k]}`);
  }
  assert.ok(/\+1[\s\u00a0]*ч/.test(ru.retroSalvageHoursBtn) && /\+1h/.test(en.retroSalvageHoursBtn), 'retroSalvageHoursBtn must state +1h');
  assert.ok(/\+1[\s\u00a0]*ч/.test(ru.notice_retro_salvage_hours) && /\+1h/.test(en.notice_retro_salvage_hours), 'notice_retro_salvage_hours must state +1h');

  // 2. Epilogue summaries reflect updated two-resource criteria
  assert.ok(/GLOSSARY\.md.*Умн/i.test(ru.epilogue_architect_summary), 'ru.epilogue_architect_summary must reflect GLOSSARY.md and Smart Zone builds');
  assert.ok(/GLOSSARY\.md.*Smart Zone/i.test(en.epilogue_architect_summary), 'en.epilogue_architect_summary must reflect GLOSSARY.md and Smart Zone builds');
  assert.ok(/ревью|торнадо/i.test(ru.epilogue_adrenaline_firefighter_summary), 'ru.epilogue_adrenaline_firefighter_summary must reflect tornado/review bounces');
  assert.ok(/review|tornado/i.test(en.epilogue_adrenaline_firefighter_summary), 'en.epilogue_adrenaline_firefighter_summary must reflect tornado/review bounces');
  assert.ok(/ревью|лезв/i.test(ru.epilogue_adrenaline_firefighter_summary_no_tornado), 'ru.epilogue_adrenaline_firefighter_summary_no_tornado must cover no-tornado bounce/low-HP wins');
  assert.ok(/review|edge/i.test(en.epilogue_adrenaline_firefighter_summary_no_tornado), 'en.epilogue_adrenaline_firefighter_summary_no_tornado must cover no-tornado bounce/low-HP wins');

  // 3. Campaign hint typo fix
  assert.equal(ru['hint_grill-me_off_repo'].includes('Файлы репо лишняя'), false, 'ru.hint_grill-me_off_repo must not have broken gender agreement');
});

test('Balance T03 (Slice 5): Reproducible advantage scenarios for both branches of dilemmas D1-D4 under 92h Ship Week', () => {
  const stdTier = { totalStages: 10, extraHours: 0, tokenJitter: 0 };
  const byId = new Map(SCENARIO_POOL.map((sc) => [sc.id, sc]));

  // --- D1: /grill-with-docs vs /grill-me ---
  // Branch A (/grill-with-docs advantage): on multiTicket in-repo stage, writes GLOSSARY.md/ADR to Repo Files and avoids +10% spec risk
  const sD1A = GAME_RULES.makeLevelState(11, 4, { rand: () => 0.5 }, {campaignVersion:2}); // Stage 5
  sD1A.mission = buildScenarioStage(STAGE_SLOTS[4], byId.get('pay-3ds-research'), stdTier, () => 0.5, { campaignRunCount: 0 });
  sD1A.mission.jargonFog = false;
  sD1A.mission.jargonCleared = true;
  sD1A.mission.externalUnknown = false;
  sD1A.mission.midEventsFired = [];
  sD1A.shelf.glossary = false;
  sD1A.stack = [{ id: 't1', kind: 'task', tokensK: 20, noise: false, jargon: false }];
  sD1A.contextK = 20;
  sD1A.hoursLeft = 12;
  GAME_RULES.apply(sD1A, { id: 'grill' });
  if (sD1A.mission.pendingGlossaryChoice) {
    const gActs = legalActionIds(sD1A);
    GAME_RULES.apply(sD1A, { id: gActs[0] });
  }
  assert.equal(sD1A.shelf.glossary, true, 'D1-A: /grill-with-docs writes GLOSSARY.md to Repo Files');
  assert.equal(sD1A.mission.grillSource, 'shelf', 'D1-A: /grill-with-docs sets durable Repo Files grillSource');

  // Branch B (/grill-me advantage): on tight 7h single-ticket Stage 8 with GLOSSARY.md already in Repo Files, saves 1h vs /grill-with-docs
  const sD1B = GAME_RULES.makeLevelState(11, 7, { rand: () => 0.5 }, {campaignVersion:2}); // Stage 8
  sD1B.mission = buildScenarioStage(STAGE_SLOTS[7], byId.get('wh-prod-secrets-wall'), stdTier, () => 0.5, { campaignRunCount: 0 });
  sD1B.shelf.glossary = true;
  sD1B.mission.wizardDone = true;
  sD1B.mission.humanWall = false;
  sD1B.stack = [{ id: 't1', kind: 'task', tokensK: 20, noise: false, jargon: false }];
  sD1B.contextK = 20;
  sD1B.hoursLeft = 7;
  assert.ok(
    GAME_RULES.hourCost(sD1B, 'grill-me') < GAME_RULES.hourCost(sD1B, 'grill'),
    'D1-B: /grill-me must cost fewer hours than /grill-with-docs on tight 7h Stage 8',
  );

  // --- D2: Subagent vs /compact (3-profile SCENARIO_POOL) ---
  // Branch A (Subagent advantage on K2 heavy-noise Stage 4 ana-filters-proto: 54n+18n+24t)
  const sD2A = makeRogueliteStageState(11, 3);
  sD2A.mission = buildScenarioStage(STAGE_SLOTS[3], byId.get('ana-filters-proto'), stdTier, () => 0.5, { campaignRunCount: 0 });
  sD2A.stack = sD2A.mission.startStack.map((b) => ({ ...b }));
  sD2A.contextK = sD2A.stack.reduce((a, b) => a + b.tokensK, 0);
  const netSubK2 = GAME_RULES.getSubagentNetAfterK(sD2A);
  assert.ok(netSubK2 <= 60, `D2-A: Subagent on K2 heavy-noise (54k) must drop context sharply (got ${netSubK2}k)`);

  // Branch B (/compact advantage on K3 dense-task Stage 4 pay-split-proto: 14n+42t+40t, compact unlocked at Stage 6+ or roguelite_v1)
  const sD2B = makeRogueliteStageState(11, 3);
  sD2B.mission = buildScenarioStage(STAGE_SLOTS[3], byId.get('pay-split-proto'), stdTier, () => 0.5, { campaignRunCount: 0 });
  sD2B.mission.num = 6;
  sD2B.stack = sD2B.mission.startStack.map((b) => ({ ...b }));
  sD2B.contextK = sD2B.stack.reduce((a, b) => a + b.tokensK, 0);
  const netSubK3 = GAME_RULES.getSubagentNetAfterK(sD2B);
  assert.ok(netSubK3 > 80, `D2-B: Subagent on K3 dense-task (only 14k noise) barely frees space (got ${netSubK3}k)`);
  GAME_RULES.apply(sD2B, { id: 'compact' });
  assert.ok(sD2B.contextK < netSubK3 - 20, `D2-B: /compact on K3 dense-task frees far more space (${sD2B.contextK}k) than Subagent (${netSubK3}k)`);

  // --- D3: /improve-codebase-architecture pay-debt vs skip-debt ---
  // Branch A (Pay debt advantage): Stage 6 with comfortable hours resolves debt via /arch -> /grill -> /implement and avoids Debt Tax
  const sD3A = GAME_RULES.makeLevelState(11, 5, { rand: () => 0.5 }, {campaignVersion:2}); // Stage 6
  sD3A.shelf.glossary = true;
  sD3A.mission.externalUnknown = false;
  sD3A.mission.researched = true;
  sD3A.stack = [{ id: 't1', kind: 'task', tokensK: 20, noise: false, jargon: false }];
  sD3A.contextK = 20;
  sD3A.hoursLeft = 6;
  GAME_RULES.apply(sD3A, { id: 'arch' });
  GAME_RULES.apply(sD3A, { id: 'grill' });
  GAME_RULES.apply(sD3A, { id: 'implement' });
  assert.equal(sD3A.trail.unresolvedDebt, 0, 'D3-A: Paying debt via /improve-codebase-architecture + main flow clears unresolvedDebt');

  // Branch B (Skip debt advantage): Stage 6 with only 1h left survives by skipping /arch instead of running out of hours
  const sD3B = GAME_RULES.makeLevelState(11, 5, { rand: () => 0.5 }, {campaignVersion:2}); // Stage 6
  sD3B.mission.externalUnknown = false;
  sD3B.mission.researched = true;
  sD3B.mission.reviewBouncedOnce = true;
  sD3B.stack = [{ id: 't1', kind: 'task', tokensK: 20, noise: false, jargon: false }];
  sD3B.contextK = 20;
  sD3B.hoursLeft = 1;
  GAME_RULES.apply(sD3B, { id: 'implement' });
  assert.equal(sD3B.ok, true, 'D3-B: Skipping /arch with 1h left completes the stage without deadline loss');
  assert.ok(sD3B.trail.unresolvedDebt >= 1, 'D3-B: Skipping /arch records unresolvedDebt trade-off');

  // --- D4: Serial /implement vs Parallel /implement-spec ---
  // Branch A (Serial /implement advantage): under noisySpec, /implement carries strictly lower review risk than /implement-spec
  const sD4 = GAME_RULES.makeLevelState(11, 8, { rand: () => 0.5 }, {campaignVersion:2}); // Stage 9 (multiTicket)
  sD4.mission.jargonFog = false;
  sD4.mission.jargonCleared = true;
  sD4.mission.grilled = true;
  sD4.mission.specDone = true;
  sD4.mission.ticketsDone = true;
  sD4.mission.noisySpec = true;
  sD4.mission.mudDebt = false;
  sD4.trail.unresolvedDebt = 0;
  sD4.shelf.glossary = true;
  sD4.shelf.spec = true;
  sD4.shelf.tickets = true;
  sD4.stack = [];
  sD4.contextK = 0;
  sD4.shift = 'night';
  const riskSerial = GAME_RULES.getReviewRisk(sD4, 'implement');
  const riskParallel = GAME_RULES.getReviewRisk(sD4, 'implement-spec');
  assert.ok(riskSerial < riskParallel, `D4-A: Under noisySpec, serial /implement risk (${riskSerial}%) must be lower than /implement-spec (${riskParallel}%)`);

  // Branch B (Parallel /implement-spec advantage): on clean spec with 1h left, /implement-spec finishes both tickets in 1h while serial needs 2h
  sD4.mission.noisySpec = false;
  sD4.hoursLeft = 1;
  assert.equal(GAME_RULES.hourCost(sD4, 'implement-spec'), 1, 'D4-B: /implement-spec closes both tickets in 1h');
  GAME_RULES.apply(sD4, { id: 'implement-spec' });
  assert.equal(sD4.lastStageDebrief?.stageNum, 9, 'D4-B: /implement-spec closes all tickets in a single 1h move');
});

test('Balance T04 (Slice 1): 10 standard Guardrails — exact effects, perStageUses, freeActionsCap, applyHeal, and telemetry', () => {
  // 1. Verify perStageUses table on RETRO_UPGRADES
  const byId = new Map(RETRO_UPGRADES.map((u) => [u.id, u]));
  const expectedUses = {
    quick_clear: 1,
    subagent_pool: 1,
    smart_compact: 1,
    auto_wizard: 1,
    tdd_seams: 1,
    clean_pr: null,
    fresh_glossary: 1,
    spec_fanout: null,
    double_review: 1,
    deep_modules: 1,
  };
  for (const [id, uses] of Object.entries(expectedUses)) {
    assert.ok(byId.has(id), `RETRO_UPGRADES must contain ${id}`);
    assert.equal(byId.get(id).perStageUses, uses, `${id} perStageUses must be ${uses}`);
  }

  const { api } = loadKernel();

  // 2. smart_compact: 1st /compact costs 0h (consumes 1 use & freeActionsUsed), 2nd costs 1h; 34% shrink; +6% risk; 0% HP penalty
  jumpRogueliteStage(api, 11, 4); // roguelite_v1 heavy context stage
  const sComp = api.state();
  sComp.shelf.retroChips = ['smart_compact'];
  sComp.mission.jargonFog = false;
  sComp.mission.jargonCleared = true;
  sComp.mission.grilled = false; // keep open work so /compact is valid
  sComp.stack = [{ id: 'w1', kind: 'logs', label: 'Big', tokensK: 100, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sComp.contextK = 100;
  sComp.hoursLeft = 8;
  sComp.mission.freeActionsUsed = 0;
  sComp.mission.freeActionsCap = 1;
  api.restore(sComp);
  assert.equal(GAME_RULES.hourCost(api.state(), 'compact'), 0, '1st /compact with smart_compact must cost 0h');
  api.step('compact');
  assert.equal(api.state().hoursLeft, 8, '1st /compact with smart_compact spent 0h');
  assert.equal(api.state().contextK, 34, 'smart_compact shrinks 100k to 34k');
  assert.equal(api.state().synergyState.usesThisStage.smart_compact, 1, 'smart_compact charge consumed');
  assert.equal(api.state().mission.freeActionsUsed, 1, '0h smart_compact counts toward freeActionsUsed');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('smart_compact'), true);
  assert.equal(GAME_RULES.hourCost(api.state(), 'compact'), 1, '2nd /compact on same stage costs 1h');

  // 3. auto_wizard: 1st /wizard costs 0h (keeps 14k tokens), 2nd costs 1h; respects freeActionsCap
  jumpRogueliteStage(api, 12, 7); // roguelite_v1 humanWall stage
  const sWiz = api.state();
  sWiz.shelf.retroChips = ['auto_wizard'];
  sWiz.shelf.glossary = false;
  sWiz.mission.humanWall = true;
  sWiz.mission.wizardDone = false;
  sWiz.stack = [{ id: 'w0', kind: 'task', label: 'Work', tokensK: 20, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sWiz.contextK = 20;
  sWiz.hoursLeft = 8;
  sWiz.mission.freeActionsUsed = 0;
  sWiz.mission.freeActionsCap = 1;
  api.restore(sWiz);
  assert.equal(GAME_RULES.hourCost(api.state(), 'wizard'), 0, '1st /wizard with auto_wizard costs 0h');
  assert.equal(GAME_RULES.tokenCost(api.state(), 'wizard'), 14, 'auto_wizard keeps 14k token cost');
  api.step('wizard');
  assert.equal(api.state().hoursLeft, 8, '1st /wizard spent 0h');
  assert.equal(api.state().contextK, 34, '1st /wizard still added 14k');
  assert.equal(api.state().synergyState.usesThisStage.auto_wizard, 1, 'auto_wizard charge consumed');
  assert.equal(api.state().mission.freeActionsUsed, 1, '0h auto_wizard counts toward freeActionsUsed');
  assert.equal(GAME_RULES.hourCost(api.state(), 'wizard'), 1, '2nd /wizard on same stage costs 1h');

  // 4. deep_modules: 1st /arch costs 0h (consumes 1 use & freeActionsUsed), 2nd costs 1h; halves debt tax/risk; +4% HP scaled by healMult
  jumpRogueliteStage(api, 13, 5); // roguelite_v1 mudDebt stage
  const sArch = api.state();
  sArch.shelf.retroChips = ['deep_modules'];
  sArch.mission.mudDebt = true;
  sArch.mission.archPlanned = false;
  sArch.mission.archRefactored = false;
  sArch.hoursLeft = 8;
  sArch.mission.freeActionsUsed = 0;
  sArch.mission.freeActionsCap = 1;
  api.restore(sArch);
  assert.equal(getDebtTaxK(api.state()), 3, 'deep_modules halves 1-debt +6k to +3k');
  assert.equal(GAME_RULES.hourCost(api.state(), 'arch'), 0, '1st /arch with deep_modules costs 0h');
  api.step('arch');
  assert.equal(api.state().hoursLeft, 8, '1st /arch spent 0h');
  assert.equal(api.state().synergyState.usesThisStage.deep_modules, 1, 'deep_modules /arch charge consumed');
  assert.equal(api.state().mission.freeActionsUsed, 1, '0h /arch counts toward freeActionsUsed');
  assert.equal(GAME_RULES.hourCost(api.state(), 'arch'), 1, '2nd /arch costs 1h');

  // 5. subagent_pool under freeActionsCap = 0: costs 1h (cap blocks 0h), STILL costs 0k on 1st use and consumes its 1 charge
  jumpRogueliteStage(api, 14, 2); // roguelite_v1 stage 3
  const sSub = api.state();
  sSub.shelf.retroChips = ['subagent_pool'];
  sSub.stack = [
    { id: 'n1', kind: 'logs', label: 'Heavy1', tokensK: 30, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false },
    { id: 'n2', kind: 'logs', label: 'Heavy2', tokensK: 24, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false },
  ];
  sSub.contextK = 54;
  sSub.hoursLeft = 6;
  sSub.mission.freeActionsUsed = 0;
  sSub.mission.freeActionsCap = 0;
  api.restore(sSub);
  assert.equal(GAME_RULES.hourCost(api.state(), 'subagent'), 1, 'freeActionsCap=0 disables 0h on subagent_pool');
  assert.equal(GAME_RULES.tokenCost(api.state(), 'subagent'), 0, 'subagent_pool 0k still works when freeActionsCap=0');
  api.step('subagent');
  assert.equal(api.state().hoursLeft, 5, 'subagent spent 1h under freeActionsCap=0');
  assert.equal(api.state().contextK, 24, 'subagent added 0k while dropping 30k heavy noise');
  assert.equal(api.state().synergyState.usesThisStage.subagent_pool, 1, 'subagent_pool charge consumed even when 0h blocked');
  assert.equal(GAME_RULES.tokenCost(api.state(), 'subagent'), 4, '2nd subagent costs normal +4k after charge spent');

  // 6. quick_clear under freeActionsCap = 0: costs 1h, does not consume charge
  jumpRogueliteStage(api, 15, 2);
  const sQc = api.state();
  sQc.shelf.retroChips = ['quick_clear'];
  sQc.mission.freeActionsUsed = 0;
  sQc.mission.freeActionsCap = 0;
  api.restore(sQc);
  assert.equal(GAME_RULES.hourCost(api.state(), 'clear'), 1, 'freeActionsCap=0 disables 0h on quick_clear');

  // 7. tdd_seams: -6k on /implement AND triggers markSynergyTriggered(S, 'tdd_seams')
  jumpRogueliteStage(api, 16, 1); // roguelite_v1 single ticket stage
  const sTdd = api.state();
  sTdd.shelf.retroChips = ['tdd_seams'];
  sTdd.shelf.glossary = false;
  sTdd.mission.backlogChaos = false;
  sTdd.mission.triaged = true;
  sTdd.mission.grilled = true;
  sTdd.mission.reviewBouncedOnce = true;
  sTdd.stack = [{ id: 't1', kind: 'task', label: 'Task', tokensK: 20, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sTdd.contextK = 20;
  api.restore(sTdd);
  assert.equal(GAME_RULES.tokenCost(api.state(), 'implement'), 14, 'tdd_seams cuts /implement 20k -> 14k without glossary');
  sTdd.shelf.glossary = true;
  api.restore(sTdd);
  assert.equal(GAME_RULES.tokenCost(api.state(), 'implement'), 9, 'tdd_seams cuts /implement 15k -> 9k with glossary');
  api.step('implement');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('tdd_seams'), true, 'tdd_seams -6k discount must record markSynergyTriggered');

  // 8. double_review: -15% (-20% vs noisySpec), 1/stage -1h on review_fix, and does NOT delete stack noise on clean release
  jumpRogueliteStage(api, 17, 1);
  const sDr = api.state();
  sDr.shelf.retroChips = ['double_review'];
  sDr.shelf.glossary = true;
  sDr.mission.backlogChaos = false;
  sDr.mission.triaged = true;
  sDr.mission.grilled = true;
  sDr.mission.noisySpec = true;
  sDr.mission.windowCompacted = true; // 16% + 15% noisySpec = 31% -> -20% = 11%
  sDr.stack = [{ id: 'n1', kind: 'logs', label: 'Noise', tokensK: 30, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sDr.contextK = 30;
  api.restore(sDr);
  assert.equal(GAME_RULES.getReviewRisk(api.state(), 'implement'), 11, 'double_review cuts noisySpec risk by -20% (31% -> 11%)');
  // Clean release must NOT splice stack noise anymore
  const sDrClean = api.state();
  sDrClean.mission.reviewBouncedOnce = true;
  api.restore(sDrClean);
  api.step('implement');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('double_review'), true, 'double_review telemetry on clean release');
  assert.equal(api.state().stack.some((b) => b.id === 'n1'), true, 'double_review must no longer delete stack noise block on clean release');

  // 9. clean_pr (+1h next stage, +4% HP scaled by healMult, blocked by denisHack) & spec_fanout (-8k, -10%, +4% HP scaled by healMult)
  jumpRogueliteStage(api, 18, 1);
  const sPr = api.state();
  sPr.shelf.retroChips = ['clean_pr'];
  sPr.shelf.glossary = true;
  sPr.mission.backlogChaos = false;
  sPr.mission.triaged = true;
  sPr.mission.grilled = true;
  sPr.mission.publishPr = true;
  sPr.mission.reviewBouncedOnce = true;
  sPr.mission.healMult = 0.5;
  sPr.repoHealth = 70;
  sPr.nextStageBonusHours = 0;
  sPr.stack = [];
  sPr.contextK = 0;
  api.restore(sPr);
  api.step('implement');
  assert.equal(api.state().nextStageBonusHours, 1, 'clean_pr grants +1h next stage');
  assert.equal(api.state().repoHealth, 72, 'clean_pr +4% HP scales through applyHeal (healMult=0.5 -> +2%)');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('clean_pr'), true);

  jumpRogueliteStage(api, 19, 3); // roguelite_v1 multiTicket stage
  const sFan = api.state();
  sFan.shelf.retroChips = ['spec_fanout'];
  sFan.shelf.glossary = true;
  sFan.mission.uiFog = false;
  sFan.mission.prototypeReturned = true;
  sFan.mission.grilled = true;
  sFan.mission.specDone = true;
  sFan.mission.ticketsDone = true;
  sFan.mission.multiTicket = true;
  sFan.mission.reviewBouncedOnce = true;
  sFan.mission.healMult = 0.5;
  sFan.repoHealth = 70;
  sFan.stack = [];
  sFan.contextK = 0;
  api.restore(sFan);
  assert.equal(GAME_RULES.tokenCost(api.state(), 'implement-spec'), 13, 'spec_fanout cuts /implement-spec 21k -> 13k with glossary');
  api.step('implement-spec');
  assert.equal(api.state().repoHealth, 72, 'spec_fanout +4% HP scales through applyHeal (healMult=0.5 -> +2%)');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('spec_fanout'), true);

  // 10. fresh_glossary: intercepts 1st jargon_burst when GLOSSARY.md present (verified on OT bugOnly entry)
  startRun(api, 20);
  const sFg = api.state();
  sFg.shelf.glossary = true;
  sFg.shelf.retroChips = ['fresh_glossary'];
  sFg.run.phase = 'map';
  sFg.run.day = 6;
  sFg.run.overtimeDay = 1;
  sFg.run.lastOvertimeEvent = 'oauth_wall';
  sFg.run.currentChoices = [{
    nodeId: 'ot1-bug',
    choiceIndex: 0,
    day: 6,
    overtimeDay: 1,
    type: 'prod_bug',
    scenarioId: 'pay-checkout-bug',
    domain: 'payments',
    speaker: 'denis',
    emotion: 'panic',
  }];
  api.restore(sFg);
  api.step('choose_node_0');
  assert.equal(api.state().mission.activeMidEvent, null, 'fresh_glossary must intercept jargon_burst on entry');
  assert.equal(api.state().synergyState.usesThisStage.fresh_glossary, 1, 'fresh_glossary charge consumed');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('fresh_glossary'), true, 'fresh_glossary telemetry recorded');
});

test('Balance T04 (Slice 2): 5 Risky Guardrails — exact effects, non-vanishing downsides, iron_lint+quick_clear, async_senior relative narrowing, and telemetry', () => {
  const byId = new Map(RETRO_UPGRADES.map((u) => [u.id, u]));
  for (const cid of ['hotfix_gremlin', 'async_senior', 'monorepo_steroids', 'yolo_deploy', 'iron_lint']) {
    assert.ok(byId.has(cid), `RETRO_UPGRADES must contain ${cid}`);
    assert.equal(byId.get(cid).cursed, true, `${cid} must be cursed: true`);
  }

  const { api } = loadKernel();

  // 1. hotfix_gremlin: +1h on entry (and map preview), +14k non-noise working block AFTER 124k trim (cap 138k), telemetry
  startRun(api, 31);
  const sGremMap = api.state();
  const baseChoiceBudget = GAME_RULES.getViewModel(sGremMap, 'en').run.currentChoices[0].hoursBudget;
  sGremMap.shelf.retroChips = ['hotfix_gremlin'];
  api.restore(sGremMap);
  const gremChoiceBudget = GAME_RULES.getViewModel(api.state(), 'en').run.currentChoices[0].hoursBudget;
  assert.equal(gremChoiceBudget, baseChoiceBudget + 1, 'hotfix_gremlin must add +1h (not +2h) in Run Map preview');
  api.step('choose_node_0');
  const sGremStage = api.state();
  assert.equal(sGremStage.hoursLimit, gremChoiceBudget, 'hotfix_gremlin must add +1h on stage entry');
  const gremBlock = sGremStage.stack.find((b) => b.msgKey === 'stack_gremlin_noise');
  assert.ok(gremBlock, 'hotfix_gremlin must add starting block');
  assert.equal(gremBlock.tokensK, 14, 'hotfix_gremlin block must be +14k');
  assert.equal(gremBlock.noise, false, 'hotfix_gremlin block must be non-noise (noise: false)');
  assert.equal(gremBlock.kind, 'task', 'hotfix_gremlin block must be kind: task');
  assert.equal(sGremStage.synergyState.triggeredThisStep.includes('hotfix_gremlin'), true, 'hotfix_gremlin telemetry on stage entry');

  // Verify hotfix_gremlin +14k is added AFTER 124k trim (non-vanishing on 124k Stage 9!)
  jumpV2Stage(api, 32, 8); // Stage 9 (124k curated startStack)
  const sGrem124 = api.state();
  sGrem124.shelf.retroChips = ['hotfix_gremlin'];
  // Re-enter Stage 9 via Free Run map node with 124k scenario (pay-nightshift-pack)
  startRun(api, 33);
  const sGremHeavy = api.state();
  sGremHeavy.shelf.retroChips = ['hotfix_gremlin'];
  sGremHeavy.run.currentChoices = [{
    nodeId: 'd1-heavy',
    choiceIndex: 0,
    day: 1,
    overtimeDay: 0,
    type: 'product_feature',
    scenarioId: 'pay-nightshift-pack',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'urgent',
  }];
  api.restore(sGremHeavy);
  api.step('choose_node_0');
  assert.equal(api.state().contextK, 138, 'hotfix_gremlin +14k must apply AFTER 124k trim up to 138k cap');

  // 2. async_senior: 0h subagent/research (respecting freeActionsCap), relative -15k smartMax (floor 45k), telemetry
  jumpRogueliteStage(api, 34, 4); // roguelite_v1 externalUnknown stage
  const sAsync = api.state();
  sAsync.shelf.retroChips = ['async_senior'];
  sAsync.mission.smartZoneOverride = null;
  api.restore(sAsync);
  assert.equal(GAME_RULES.getEffectiveSmartMax(api.state()), 85, 'async_senior narrows 100k -> 85k');
  sAsync.mission.smartZoneOverride = 80;
  api.restore(sAsync);
  assert.equal(GAME_RULES.getEffectiveSmartMax(api.state()), 65, 'async_senior narrows 80k -> 65k relatively');
  sAsync.mission.smartZoneOverride = 55;
  api.restore(sAsync);
  assert.equal(GAME_RULES.getEffectiveSmartMax(api.state()), 45, 'async_senior respects 45k floor (55 - 15 -> 45)');
  sAsync.mission.smartZoneOverride = null;
  sAsync.mission.jargonFog = false;
  sAsync.mission.jargonCleared = true;
  sAsync.mission.externalUnknown = true;
  sAsync.mission.researched = false;
  sAsync.mission.freeActionsUsed = 0;
  sAsync.mission.freeActionsCap = 1;
  sAsync.hoursLeft = 8;
  sAsync.stack = [];
  sAsync.contextK = 0;
  api.restore(sAsync);
  assert.equal(GAME_RULES.hourCost(api.state(), 'research'), 0, 'async_senior makes /research 0h when freeActionsCap allows');
  assert.equal(GAME_RULES.hourCost(api.state(), 'subagent'), 0, 'async_senior makes Subagent 0h when freeActionsCap allows');
  api.step('research');
  assert.equal(api.state().hoursLeft, 8, 'async_senior /research spent 0h');
  assert.equal(api.state().mission.freeActionsUsed, 1, 'async_senior 0h /research consumes freeActionsCap');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('async_senior'), true, 'async_senior telemetry on 0h /research');
  assert.equal(GAME_RULES.hourCost(api.state(), 'subagent'), 1, 'async_senior respects freeActionsCap after 1st free action');

  // 3. monorepo_steroids: 0h /implement-spec (respecting freeActionsCap), +8k and +12% [Spec] always, telemetry
  jumpRogueliteStage(api, 35, 3); // roguelite_v1 multiTicket stage
  const sMono = api.state();
  sMono.shelf.retroChips = ['monorepo_steroids'];
  sMono.shelf.glossary = true;
  sMono.mission.uiFog = false;
  sMono.mission.prototypeReturned = true;
  sMono.mission.grilled = true;
  sMono.mission.specDone = true;
  sMono.mission.ticketsDone = true;
  sMono.mission.multiTicket = true;
  sMono.mission.freeActionsUsed = 0;
  sMono.mission.freeActionsCap = 1;
  sMono.hoursLeft = 6;
  sMono.stack = [];
  sMono.contextK = 0;
  api.restore(sMono);
  assert.equal(GAME_RULES.hourCost(api.state(), 'implement-spec'), 0, 'monorepo_steroids makes /implement-spec 0h');
  assert.equal(GAME_RULES.tokenCost(api.state(), 'implement-spec'), 29, 'monorepo_steroids adds +8k (21 + 8 = 29k with glossary)');
  assert.equal(GAME_RULES.getReviewRisk(api.state(), 'implement-spec'), 12, 'monorepo_steroids adds +12% [Spec] risk even with GLOSSARY.md');
  sMono.mission.reviewBouncedOnce = true;
  api.restore(sMono);
  api.step('implement-spec');
  assert.equal(api.state().hoursLeft, 6, 'monorepo_steroids /implement-spec spent 0h');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('monorepo_steroids'), true, 'monorepo_steroids telemetry on /implement-spec');

  // 4. yolo_deploy: -6k in Risk Zone, x0.5 Risk Zone risk, -10% HP on Risk Zone build, x1.5 Tornado/error damage, telemetry
  jumpRogueliteStage(api, 36, 1); // roguelite_v1 stage 2
  const sYolo = api.state();
  sYolo.shelf.retroChips = ['yolo_deploy'];
  sYolo.shelf.glossary = true;
  sYolo.mission.backlogChaos = false;
  sYolo.mission.triaged = true;
  sYolo.mission.grilled = true;
  sYolo.stack = [{ id: 'r1', kind: 'task', label: 'Risk', tokensK: 105, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sYolo.contextK = 105;
  sYolo.repoHealth = 100;
  api.restore(sYolo);
  assert.equal(GAME_RULES.tokenCost(api.state(), 'implement'), 9, 'yolo_deploy cuts -6k in Risk Zone (15 - 6 = 9k)');
  const riskWithYolo = GAME_RULES.getReviewRisk(api.state(), 'implement');
  const sNoYolo = api.state();
  sNoYolo.shelf.retroChips = [];
  sNoYolo.stack = [{ id: 'r1', kind: 'task', label: 'Risk', tokensK: 99, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sNoYolo.contextK = 99; // 99 + 15 = 114 (same afterK as 105 + 9 = 114)
  api.restore(sNoYolo);
  const riskNoYolo = GAME_RULES.getReviewRisk(api.state(), 'implement');
  assert.equal(riskWithYolo, Math.round(riskNoYolo * 0.5), 'yolo_deploy halves Risk Zone review risk');
  // Risk Zone build HP cost = -10% and telemetry
  sYolo.mission.reviewBouncedOnce = true;
  api.restore(sYolo);
  api.step('implement');
  assert.equal(api.state().repoHealth, 90, 'yolo_deploy Risk Zone build costs -10% HP');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('yolo_deploy'), true, 'yolo_deploy telemetry on Risk Zone build');

  // 5. iron_lint: 0% review risk, 0% compact HP penalty, /clear 2h (1h wayfinder), iron_lint + quick_clear = 1h then 2h, telemetry
  jumpRogueliteStage(api, 37, 6); // roguelite_v1 wayfinder + multiTicket stage
  const sIron = api.state();
  sIron.shelf.retroChips = ['iron_lint', 'quick_clear'];
  sIron.shelf.glossary = true;
  sIron.mission.epicScale = false;
  sIron.mission.wayfound = true;
  sIron.mission.grilled = true;
  sIron.mission.specDone = true;
  sIron.mission.ticketsDone = true;
  sIron.mission.freeActionsUsed = 0;
  sIron.mission.freeActionsCap = 0; // iron_lint + quick_clear is 1h (not 0h), so works even at cap=0!
  sIron.hoursLeft = 8;
  sIron.stack = [{ id: 'c1', kind: 'logs', label: 'Logs', tokensK: 50, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sIron.contextK = 50;
  api.restore(sIron);
  assert.equal(GAME_RULES.hourCost(api.state(), 'clear'), 1, 'iron_lint + quick_clear 1st /clear costs 1h (2h -> 1h)');
  api.step('clear');
  assert.equal(api.state().hoursLeft, 7, 'iron_lint + quick_clear 1st /clear spent 1h');
  assert.equal(api.state().synergyState.usesThisStage.quick_clear, 1, 'quick_clear charge consumed with iron_lint');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('iron_lint'), true, 'iron_lint telemetry on /clear');
  assert.equal(GAME_RULES.hourCost(api.state(), 'clear'), 2, 'iron_lint 2nd /clear costs 2h after quick_clear spent');
  // Wayfinder clear stays 1h even with iron_lint
  const sIronWf = api.state();
  sIronWf.mission.epicScale = true;
  sIronWf.mission.wayfound = false;
  sIronWf.mission.wayfinderJustWorkedInWindow = true;
  sIronWf.shelf.wayfinderMap = { total: 2, resolved: 0, tickets: [], fogOfWar: [] };
  api.restore(sIronWf);
  assert.equal(GAME_RULES.hourCost(api.state(), 'clear'), 1, 'iron_lint exempts /wayfinder branch clears (1h)');
  // Build release records iron_lint telemetry even without windowCompacted
  const sIronBuild = api.state();
  sIronBuild.mission.epicScale = false;
  sIronBuild.mission.wayfound = true;
  sIronBuild.mission.multiTicket = true;
  sIronBuild.mission.windowCompacted = false;
  sIronBuild.mission.reviewBouncedOnce = true;
  sIronBuild.stack = [];
  sIronBuild.contextK = 0;
  api.restore(sIronBuild);
  api.step('implement-spec');
  assert.equal(api.state().synergyState.triggeredThisStep.includes('iron_lint'), true, 'iron_lint telemetry on build release');
});

test('Balance T04 (Slice 3): 15 preserved RETRO_UPGRADES IDs, legacy fan_out_implement remap, and Free Run deck memory offeredRetroIds', () => {
  // 1. All 15 existing RETRO_UPGRADES IDs preserved (ADR 0007)
  const expectedIds = [
    'tdd_seams', 'double_review', 'subagent_pool', 'auto_wizard', 'deep_modules',
    'clean_pr', 'quick_clear', 'fresh_glossary', 'smart_compact', 'spec_fanout',
    'yolo_deploy', 'monorepo_steroids', 'async_senior', 'iron_lint', 'hotfix_gremlin',
  ];
  assert.equal(RETRO_UPGRADES.length, 19, 'RETRO_UPGRADES must have 19 entries (15 preserved + 4 M4)');
  const actualIds = RETRO_UPGRADES.map((u) => u.id);
  for (const id of expectedIds) {
    assert.ok(actualIds.includes(id), `RETRO_UPGRADES must preserve ID ${id}`);
  }

  // 2. Denis Free Run starter uses canonical spec_fanout directly
  const { api } = loadKernel();
  startRun(api, 41, { personaId: 'denis' });
  assert.ok(api.state().shelf.retroChips.includes('spec_fanout'), 'Denis starter uses spec_fanout');
  assert.equal(api.state().shelf.retroChips.includes('fan_out_implement'), false);

  // 3. Free Run deck memory S.shelf.offeredRetroIds: prefers unseen guardrails until pool exhausted, then cycles
  startRun(api, 43);
  const seenAcrossRounds = new Set();
  // Simulate 9 consecutive /retro offers without taking any chips -> 18 distinct offers out of 19!
  for (let round = 0; round < 9; round++) {
    const st = api.state();
    st.run.phase = 'stage';
    st.run.day = 2; // non-boss day so /retro window opens
    st.stage = round;
    st.stagesCleared = round;
    st.shelf.glossary = true;
    st.mission = {
      ...st.mission,
      num: 2,
      grantsChip: true,
      retroWindow: false,
      multiTicket: false,
      backlogChaos: false,
      triaged: true,
      jargonFog: false,
      jargonCleared: true,
      bugActive: false,
      bugFixed: true,
      externalUnknown: false,
      researched: true,
      stakeholderBlocked: false,
      questionnaireDone: true,
      epicScale: false,
      wayfound: true,
      uiFog: false,
      prototypeReturned: true,
      handoffExternal: false,
      handoffExternalDone: true,
      humanWall: false,
      wizardDone: true,
      mudDebt: false,
      archRefactored: true,
      grilled: true,
      reviewBouncedOnce: true,
      offRepo: false,
      bugOnly: false,
    };
    st.stack = [];
    st.contextK = 0;
    st.hoursLeft = 6;
    api.restore(st);
    api.step('implement');
    const stRetro = api.state();
    assert.equal(stRetro.mission.retroWindow, true, `round ${round}: retro window must open`);
    assert.ok(Array.isArray(stRetro.shelf.offeredRetroIds), `round ${round}: S.shelf.offeredRetroIds must be an array`);
    const choices = stRetro.mission.retroChoices;
    assert.equal(choices.length, 2, `round ${round}: should offer 2 choices`);
    for (const cid of choices) {
      assert.equal(seenAcrossRounds.has(cid), false, `round ${round}: ${cid} must not repeat before unowned pool is exhausted`);
      seenAcrossRounds.add(cid);
      assert.ok(stRetro.shelf.offeredRetroIds.includes(cid), `round ${round}: ${cid} must be recorded in offeredRetroIds`);
    }
  }
  assert.equal(seenAcrossRounds.size, 18, '9 rounds of 2 offers must surface 18 distinct guardrails via offeredRetroIds');

  // 10th round: only 1 unseen left -> must include the 19th unseen guardrail + 1 cycled guardrail
  const st8 = api.state();
  st8.run.phase = 'stage';
  st8.run.day = 2;
  st8.stage = 9;
  st8.stagesCleared = 9;
  st8.mission.retroWindow = false;
  st8.mission.reviewBouncedOnce = true;
  st8.stack = [];
  st8.contextK = 0;
  st8.hoursLeft = 6;
  api.restore(st8);
  api.step('implement');
  const choices8 = api.state().mission.retroChoices;
  assert.equal(choices8.length, 2);
  const unseenInRound8 = choices8.filter((cid) => !seenAcrossRounds.has(cid));
  assert.equal(unseenInRound8.length, 1, '10th round must include the remaining 19th unseen guardrail');
});

test('Balance T04 (Slice 4): RU/EN Guardrail copy, fallbacks, discDebtRiskRowIronLint, and notice_compact_smart match spec 4.3 with zero Avoid terms', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const byId = new Map(RETRO_UPGRADES.map((u) => [u.id, u]));

  // 1. No "Швы" in RETRO_UPGRADES fallbacks or RU i18n
  assert.equal(byId.get('tdd_seams').name, 'Границы /tdd', 'rules.js fallback name must be Границы /tdd');
  assert.equal(/швы|шов/i.test(byId.get('tdd_seams').bark.text), false, 'rules.js tdd_seams bark must not use Avoid term Швы');
  assert.equal(ru.synergy_tdd_seams_name, 'Границы /tdd');

  // 2. Updated numbers & mechanics in RU/EN effects
  assert.ok(ru.synergy_tdd_seams_effect.includes('−6k') && ru.synergy_tdd_seams_effect.includes('/implement'));
  assert.ok(en.synergy_tdd_seams_effect.includes('−6k') && en.synergy_tdd_seams_effect.includes('/implement'));

  assert.ok(ru.synergy_double_review_effect.includes('−15%') && ru.synergy_double_review_effect.includes('−20%') && ru.synergy_double_review_effect.includes('−1'));
  assert.ok(en.synergy_double_review_effect.includes('−15%') && en.synergy_double_review_effect.includes('−20%') && en.synergy_double_review_effect.includes('−1'));

  assert.ok(ru.synergy_auto_wizard_effect.includes('1') && ru.synergy_auto_wizard_effect.includes('0'));
  assert.ok(en.synergy_auto_wizard_effect.includes('First') && en.synergy_auto_wizard_effect.includes('0'));

  assert.ok(ru.synergy_deep_modules_effect.includes('+4%') && ru.synergy_deep_modules_effect.includes('/improve-codebase-architecture'));
  assert.ok(en.synergy_deep_modules_effect.includes('+4%') && en.synergy_deep_modules_effect.includes('/improve-codebase-architecture'));

  assert.ok(ru.synergy_clean_pr_effect.includes('+4%') && ru.synergy_clean_pr_effect.includes('+1'));
  assert.ok(en.synergy_clean_pr_effect.includes('+4%') && en.synergy_clean_pr_effect.includes('+1'));

  assert.ok(ru.synergy_smart_compact_effect.includes('34%') && ru.synergy_smart_compact_effect.includes('+6%') && ru.synergy_smart_compact_effect.includes('0'));
  assert.ok(en.synergy_smart_compact_effect.includes('34%') && en.synergy_smart_compact_effect.includes('+6%') && en.synergy_smart_compact_effect.includes('0'));

  assert.ok(ru.synergy_spec_fanout_effect.includes('−8k') && ru.synergy_spec_fanout_effect.includes('−10%') && ru.synergy_spec_fanout_effect.includes('+4%'));
  assert.ok(en.synergy_spec_fanout_effect.includes('−8k') && en.synergy_spec_fanout_effect.includes('−10%') && en.synergy_spec_fanout_effect.includes('+4%'));

  assert.ok(ru.synergy_yolo_deploy_effect.includes('−6k') && ru.synergy_yolo_deploy_effect.includes('−10%') && ru.synergy_yolo_deploy_effect.includes('×1.5'));
  assert.ok(en.synergy_yolo_deploy_effect.includes('−6k') && en.synergy_yolo_deploy_effect.includes('−10%') && en.synergy_yolo_deploy_effect.includes('×1.5'));

  assert.ok(ru.synergy_monorepo_steroids_effect.includes('+8k') && ru.synergy_monorepo_steroids_effect.includes('+12%'));
  assert.ok(en.synergy_monorepo_steroids_effect.includes('+8k') && en.synergy_monorepo_steroids_effect.includes('+12%'));

  assert.ok(ru.synergy_async_senior_effect.includes('−15k') && ru.synergy_async_senior_effect.includes('45k'));
  assert.ok(en.synergy_async_senior_effect.includes('−15k') && en.synergy_async_senior_effect.includes('45k'));

  assert.ok(ru.synergy_iron_lint_effect.includes('0%') && ru.synergy_iron_lint_effect.includes('2') && ru.synergy_iron_lint_effect.includes('/wayfinder'));
  assert.ok(en.synergy_iron_lint_effect.includes('0%') && en.synergy_iron_lint_effect.includes('2') && en.synergy_iron_lint_effect.includes('/wayfinder'));

  assert.ok(ru.synergy_hotfix_gremlin_effect.includes('+1') && ru.synergy_hotfix_gremlin_effect.includes('+14k'));
  assert.ok(en.synergy_hotfix_gremlin_effect.includes('+1') && en.synergy_hotfix_gremlin_effect.includes('+14k'));

  // 3. notice_compact_smart & discDebtRiskRowIronLint synced
  assert.ok(ru.notice_compact_smart.includes('34%') && ru.notice_compact_smart.includes('+6%'));
  assert.ok(en.notice_compact_smart.includes('34%') && en.notice_compact_smart.includes('+6%'));
  assert.ok(ru.discDebtRiskRowIronLint.includes('0%') && ru.discDebtRiskRowIronLint.includes('{implRisk}') && ru.discDebtRiskRowIronLint.includes('{specRisk}'));
  assert.ok(en.discDebtRiskRowIronLint.includes('0%') && en.discDebtRiskRowIronLint.includes('{implRisk}') && en.discDebtRiskRowIronLint.includes('{specRisk}'));
});

test('Balance T06 (Slice 1): 8-day Daily rotation without 7-day repeats, 8 modifiers without hidden gifts, generator compatibility, and jargon_storm >85k Day Shift trigger', () => {
  const EXPECTED_ROTATION = [
    'friday_95k',
    'denis_mud',
    'narrow_smart',
    'single_implement',
    'no_compact',
    'strict_review',
    'jargon_storm',
    'tight_clock',
    'heavy_logs',
    'clear_tax',
    'no_subagent',
  ];

  // 1. All 11 modifiers present (8 preserved + 3 M4) within editorial budgets (via i18n)
  assert.equal(DAILY_MODIFIERS.length, 11);
  for (const id of EXPECTED_ROTATION) {
    const mod = DAILY_MODIFIERS.find((m) => m.id === id);
    assert.ok(mod, `Missing DAILY_MODIFIERS entry: ${id}`);
    const titleRu = getLocaleEntry('ru', `dailyMod_${id}_title`);
    const descRu = getLocaleEntry('ru', `dailyMod_${id}_desc`);
    assert.ok(typeof titleRu === 'string' && titleRu.length <= 40, `Modifier ${id} RU title > 40: ${titleRu}`);
    assert.ok(typeof descRu === 'string' && descRu.length <= 110, `Modifier ${id} RU desc > 110: ${descRu}`);
  }

  // 2. Across all 365 dates of 2026: exact DAILY_ROTATION[(dayNumber - 1) % 11], 0 repeats in any 7-day rolling window,
  //    generator compatibility filters, and zero hidden +h gifts / start trims
  const startUtc = Date.UTC(2026, 0, 1);
  const tierCfg = { totalStages: 2, budgetBonus: 0 };
  const yearModIds = [];

  for (let dayIdx = 0; dayIdx < 365; dayIdx++) {
    const dateStr = new Date(startUtc + dayIdx * 86400000).toISOString().slice(0, 10);
    const { info, queue } = buildDailyQueue(dateStr, tierCfg);
    const expectedModId = EXPECTED_ROTATION[(info.dayNumber - 1) % EXPECTED_ROTATION.length];
    assert.equal(info.modifier.id, expectedModId, `${dateStr} (day #${info.dayNumber}): expected ${expectedModId}, got ${info.modifier.id}`);
    yearModIds.push(info.modifier.id);

    // 7-day rolling Archive has 7 distinct modifiers for every date whose 7-day archive is in epoch (>= 2026-01-08)
    if (dayIdx >= 7) {
      const archive = buildDailyArchiveEntries(dateStr, {}, 'en', 7);
      const archiveMods = new Set(archive.map((e) => e.modifierId));
      assert.equal(archiveMods.size, 7, `${dateStr}: 7-day Archive must have 7 distinct modifiers, got ${archive.map((e) => e.modifierId).join(',')}`);
    }

    // Compute unmodified base budgets & startK for each stage
    const baseStages = info.stagePreview.map((preview, idx) => {
      const baseSlot = STAGE_SLOTS.find((s) => s.archetype === preview.archetype);
      const scDef = SCENARIO_POOL.find((sc) => sc.id === preview.scenarioId);
      let expectedBaseHours = baseSlot.hoursBudget;
      if (scDef && scDef.offRepo) expectedBaseHours = 5;
      else if (preview.archetype === 'wayfinder_epic' && scDef && scDef.wayfinder && scDef.wayfinder.destination === 'inplace') expectedBaseHours = 8;
      else if (preview.archetype === 'human_blockers' && scDef && scDef.flags && scDef.flags.handoffExternal) expectedBaseHours = 8;
      const blocks = (scDef && scDef.stackBlocks) || [];
      const baseK = blocks.reduce((s, b) => s + b.tokensK, 0);
      const baseNoiseK = blocks.filter((b) => b.noise && !b.jargon).reduce((s, b) => s + b.tokensK, 0);
      return { baseSlot, scDef, expectedBaseHours, baseK, baseNoiseK, arch: preview.archetype, idx };
    });

    if (expectedModId === 'single_implement') {
      for (let i = 0; i < 2; i++) {
        assert.equal(queue[i].multiTicket, true, `${dateStr} single_implement stage ${i + 1} must be multiTicket`);
        assert.notEqual(baseStages[i].arch, 'arch_debt_dilemma');
        assert.notEqual(baseStages[i].arch, 'human_blockers');
        assert.notEqual(baseStages[i].scDef.wayfinder && baseStages[i].scDef.wayfinder.destination, 'inplace');
        if (baseStages[i].arch === 'prototype_and_risk_zone') {
          assert.equal(queue[i].ticketsTotal, 2, `${dateStr} single_implement prototype_and_risk_zone must scope to 2 serial tickets`);
          assert.equal(queue[i].hoursBudget, baseStages[i].expectedBaseHours + 2, `${dateStr} single_implement prototype_and_risk_zone gets +2h calibration`);
        } else {
          assert.equal(queue[i].hoursBudget, baseStages[i].expectedBaseHours, `${dateStr} single_implement must have +0h gift on non-prototype stages`);
        }
      }
    } else if (expectedModId === 'no_compact') {
      for (let i = 0; i < 2; i++) {
        assert.ok(baseStages[i].baseK - baseStages[i].baseNoiseK <= 95, `${dateStr} no_compact stage ${i + 1} has non-noise ${baseStages[i].baseK - baseStages[i].baseNoiseK}k > 95k`);
        const expectedK = baseStages[i].baseK < 85 ? baseStages[i].baseK + 12 : baseStages[i].baseK;
        assert.equal(queue[i].startTokens, expectedK, `${dateStr} no_compact stage ${i + 1} startTokens mismatch`);
        if (baseStages[i].baseK < 85) {
          const added = queue[i].startStack.find((b) => b.msgKey === 'stack_daily_no_compact');
          assert.ok(added && added.tokensK === 12 && added.noise === false, `${dateStr} no_compact added block must be +12k non-noise`);
        }
        assert.equal(queue[i].hoursBudget, baseStages[i].expectedBaseHours);
      }
    } else if (expectedModId === 'denis_mud') {
      const builtinMudCount = baseStages.filter((b) => Boolean(b.baseSlot.flags && b.baseSlot.flags.mudDebt)).length;
      assert.ok(builtinMudCount < 2, `${dateStr} denis_mud must have at least 1 stage without built-in mudDebt`);
      for (let i = 0; i < 2; i++) {
        assert.equal(queue[i].mudDebt, true);
        assert.equal(queue[i].hoursBudget, baseStages[i].expectedBaseHours, `${dateStr} denis_mud must have +0h gift`);
      }
    } else if (expectedModId === 'friday_95k') {
      for (let i = 0; i < 2; i++) {
        const expectedK = Math.max(baseStages[i].baseK, 104);
        assert.equal(queue[i].startTokens, expectedK, `${dateStr} friday_95k stage ${i + 1} must be max(baseK, 104)`);
        if (baseStages[i].baseK < 104) {
          const added = queue[i].startStack.find((b) => b.msgKey === 'stack_daily_friday_95k');
          assert.ok(added && added.noise === false, `${dateStr} friday_95k added block must have noise: false`);
        }
        assert.equal(queue[i].hoursBudget, baseStages[i].expectedBaseHours);
      }
    } else if (expectedModId === 'jargon_storm') {
      for (let i = 0; i < 2; i++) {
        assert.equal(queue[i].jargonFog, true, `${dateStr} jargon_storm stage ${i + 1} must start with jargon`);
        assert.equal(queue[i].startTokens <= 128 || baseStages[i].baseK > 128, true);
        assert.equal(queue[i].hoursBudget, baseStages[i].expectedBaseHours, `${dateStr} jargon_storm must have +0h gift`);
      }
    } else if (expectedModId === 'tight_clock') {
      for (let i = 0; i < 2; i++) {
        const cut = baseStages[i].expectedBaseHours >= 9 ? 2 : 1;
        const expectedH = Math.max(5, baseStages[i].expectedBaseHours - cut);
        assert.equal(queue[i].hoursBudget, expectedH, `${dateStr} tight_clock stage ${i + 1} expected ${expectedH}h, got ${queue[i].hoursBudget}h`);
      }
    } else if (expectedModId === 'narrow_smart') {
      for (let i = 0; i < 2; i++) {
        assert.equal(queue[i].smartZoneOverride, 80);
        assert.equal(queue[i].hoursBudget, baseStages[i].expectedBaseHours);
      }
    } else if (expectedModId === 'strict_review') {
      for (let i = 0; i < 2; i++) {
        assert.equal(queue[i].strictReview, true);
        assert.equal(queue[i].hoursBudget, baseStages[i].expectedBaseHours);
      }
    }
  }

  // Rolling 7-day window check across all 365 days
  for (let i = 0; i <= yearModIds.length - 7; i++) {
    const win = new Set(yearModIds.slice(i, i + 7));
    assert.equal(win.size, 7, `Rolling 7-day window at day ${i + 1} had repeat: ${yearModIds.slice(i, i + 7).join(',')}`);
  }

  // 3. narrow_smart sets smartMax = 80 and compactMinK = 55 in live state
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-03'); // dayNumber 3 -> narrow_smart
    assert.equal(api.state().daily.modifier.id, 'narrow_smart');
    const vm = getViewModel(api.state(), 'en');
    assert.equal(vm.resources.smartMax, 80);
    assert.equal(vm.resources.compactMinK, 55);
  }

  // 4. strict_review scales non-zero review risk ×1.5 (cap 90%), review_fix +1h, review_push ×1.5 damage
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-06'); // dayNumber 6 -> strict_review
    assert.equal(api.state().daily.modifier.id, 'strict_review');
    const st = api.state();
    assert.equal(st.mission.strictReview, true);
    st.shelf.glossary = false;
    st.stack = [{ id: 't1', kind: 'task', tokensK: 90, noise: false, jargon: false }];
    st.contextK = 90;
    st.mission.grilled = true;
    st.mission.specDone = true;
    st.mission.ticketsDone = true;
    st.mission.ticketsRemaining = 1;
    st.mission.jargonFog = false;
    st.mission.jargonCleared = true;
    st.mission.mudDebt = false;
    st.mission.archRefactored = true;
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
    st.mission.bugActive = false;
    st.mission.bugFixed = true;
    st.mission.backlogChaos = false;
    st.mission.triaged = true;
    st.mission.handoffExternal = false;
    st.mission.handoffExternalDone = true;
    const strictRisk = getReviewRisk(st, 'implement');
    st.mission.strictReview = false;
    const normalRisk = getReviewRisk(st, 'implement');
    assert.ok(normalRisk > 0, `Expected non-zero base risk, got ${normalRisk}`);
    assert.equal(strictRisk, Math.min(90, Math.round(normalRisk * 1.5)));
  }

  // 5. jargon_storm triggers jargon_burst on Day Shift step above 85k (even while <= 100k Smart Zone)
  {
    let triggeredAbove85InSmart = false;
    for (let day = 7; day <= 365 && !triggeredAbove85InSmart; day += 11) {
      const dateStr = new Date(startUtc + (day - 1) * 86400000).toISOString().slice(0, 10);
      const { api } = loadKernel();
      startDaily(api, dateStr);
      const st = api.state();
      assert.equal(st.daily.modifier.id, 'jargon_storm');
      st.mission.jargonFog = false;
      st.mission.jargonCleared = true;
      st.mission.midEventsFired = [];
      st.mission.grilled = false;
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
      st.mission.backlogChaos = false;
      st.mission.triaged = true;
      st.mission.handoffExternal = false;
      st.mission.handoffExternalDone = true;
      st.mission.multiTicket = true;
      st.mission.specDone = false;
      st.mission.ticketsDone = false;
      st.stack = [{ id: 'base', kind: 'task', tokensK: 76, noise: false, jargon: false }];
      st.contextK = 76;
      st.shift = 'day';
      // grill-me adds +14k -> 90k (>85k, <=100k Smart Zone, Day Shift)
      GAME_RULES.apply(st, { id: 'grill-me' });
      assert.equal(st.ok, true, `Expected grill-me to succeed on ${dateStr}: ${st.lastNotice}`);
      if (st.mission.midEventsFired.includes('jargon_burst')) {
        triggeredAbove85InSmart = true;
      }
    }
    assert.equal(triggeredAbove85InSmart, true, 'jargon_storm must trigger jargon_burst on Day Shift > 85k even within Smart Zone');
  }
});

test('Balance T06 (Slice 2): Daily Grill smart 2-stage /retro, 0 incompatible Lena Stretch Goals, startDailyState trackSmartExceed:false, and 0 echo-bug leaks across all 365 dates', () => {
  const startUtc = Date.UTC(2026, 0, 1);
  const byId = new Map(RETRO_UPGRADES.map((u) => [u.id, u]));

  let sawHeavyStartNotExceeded = false;
  let sawEchoGuardChecked = false;

  for (let dayIdx = 0; dayIdx < 365; dayIdx++) {
    const dateStr = new Date(startUtc + dayIdx * 86400000).toISOString().slice(0, 10);
    const { api } = loadKernel();
    startDaily(api, dateStr);
    const st = api.state();
    const modId = st.daily.modifier.id;
    const smartMax = st.smartZoneLimit;

    // 1. startDailyState must NOT set stageExceededSmart before 1st move even on heavy starts
    assert.equal(Boolean(st.mission.stageExceededSmart), false, `${dateStr} (${modId}): startDailyState must not mark stageExceededSmart before 1st move (contextK=${st.contextK}, smartMax=${smartMax})`);
    if (st.contextK > smartMax) {
      sawHeavyStartNotExceeded = true;
    }

    // 2. Stage 1 Lena Stretch Goal compatibility check
    const capId = st.mission.caprice && st.mission.caprice.id;
    const hasHeavyNoise = st.stack.some((b) => b.noise && !b.jargon && b.tokensK >= 18);
    if (st.contextK > smartMax - 12) {
      assert.notEqual(capId, 'clean_smart', `${dateStr} (${modId}): incompatible clean_smart with startK=${st.contextK}, smartMax=${smartMax}`);
    }
    if (modId === 'no_compact' || st.contextK < 50 || (st.contextK > smartMax - 12 && !hasHeavyNoise)) {
      assert.notEqual(capId, 'no_compact', `${dateStr} (${modId}): incompatible no_compact`);
    }
    if (modId === 'tight_clock' && st.hoursLimit <= 6) {
      assert.notEqual(capId, 'spare_4h', `${dateStr} (${modId}): incompatible spare_4h at ${st.hoursLimit}h`);
    }

    // 3. Stage 1 -> /retro offers check (enter retroWindow cleanly via public viewModel after marking stage ready for retro)
    const nextM = st.future[0];
    assert.ok(nextM, `${dateStr}: Daily Grill must have Stage 2 in future`);
    st.mission.retroWindow = true;
    st.mission.retroChoices = [];
    const vmRetro = getViewModel(st, 'en');
    const offeredIds = (vmRetro.mission.retroChoices || []).map((c) => c.id);
    assert.ok(offeredIds.length >= 2, `${dateStr} (${modId}): /retro must offer at least 2 cards, got ${offeredIds.length}`);

    // Must guarantee 1 compatible Risky Guardrail (cursed: true)
    const cursedOffered = offeredIds.filter((id) => byId.get(id)?.cursed);
    assert.ok(cursedOffered.length >= 1, `${dateStr} (${modId}): Daily /retro must guarantee >= 1 compatible Risky Guardrail, got [${offeredIds.join(',')}]`);

    // Must NEVER offer clean_pr, modifier conflicts, or dead Stage 2 cards
    for (const id of offeredIds) {
      assert.notEqual(id, 'clean_pr', `${dateStr}: Daily /retro must exclude clean_pr`);
      if (modId === 'no_compact') {
        assert.notEqual(id, 'smart_compact', `${dateStr}: Daily /retro must exclude smart_compact under no_compact`);
      }
      if (modId === 'single_implement') {
        assert.notEqual(id, 'spec_fanout', `${dateStr}: Daily /retro must exclude spec_fanout under single_implement`);
        assert.notEqual(id, 'monorepo_steroids', `${dateStr}: Daily /retro must exclude monorepo_steroids under single_implement`);
      }
      if (id === 'auto_wizard') {
        assert.equal(Boolean(nextM.humanWall), true, `${dateStr}: auto_wizard offered without Stage 2 humanWall`);
      }
      if (id === 'deep_modules') {
        assert.equal(Boolean(nextM.mudDebt || modId === 'denis_mud'), true, `${dateStr}: deep_modules offered without Stage 2 debt`);
      }
      if (id === 'fresh_glossary') {
        assert.equal(Boolean(nextM.jargonFog || modId === 'jargon_storm'), true, `${dateStr}: fresh_glossary offered without Stage 2 jargon`);
      }
      if (id === 'spec_fanout' || id === 'monorepo_steroids') {
        assert.equal(Boolean(nextM.multiTicket), true, `${dateStr}: ${id} offered without Stage 2 multiTicket`);
      }
    }

    // 4. Bugfix 1: applyWeeklyTrailToStage must NOT leak Stage 10 campaign echo-bug into Stage 2 of Daily Grill
    if (!nextM.bugActive) {
      sawEchoGuardChecked = true;
      st.trail.unresolvedDebt = 1;
      st.shelf.archDebtCleared = false;
      st.mission.retroWindow = true;
      st.mission.retroChoices = offeredIds;
      GAME_RULES.apply(st, { id: 'retro-a' });
      assert.equal(st.stage, 1, `${dateStr}: retro-a must advance to Stage 2`);
      assert.equal(st.mission.bugActive, false, `${dateStr}: campaign Stage 10 echo-bug leaked into Daily Stage 2!`);
      assert.equal((st.mission.trailEffects || []).some((tr) => tr.id === 'debt-echo-bug'), false, `${dateStr}: debt-echo-bug trailEffect leaked into Daily Stage 2!`);
    }
  }

  assert.equal(sawHeavyStartNotExceeded, true, 'Expected heavy starts (>smartMax) to be verified for trackSmartExceed:false');
  assert.equal(sawEchoGuardChecked, true, 'Expected Daily Stage 2 echo-bug guard to be verified');
});

test('Balance T06 (Slice 3): Duel verdict tie-breaker ladders (daily & run), payload v2 compatibility, and explicit RU/EN tie-breaker text without Avoid terms', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const dateStr = '2026-04-12';

  const makeDailyView = ({ score = 1200, hp = 95, won = true, moves = 14, directHints = 0 }) => {
    const { api } = loadKernel();
    startDaily(api, dateStr);
    const st = api.state();
    st.score = score;
    st.repoHealth = won ? hp : 0;
    st.stagesCleared = won ? st.totalStages : 1;
    st.turn = moves;
    st.directHintsUsed = directHints;
    const vmRu = getViewModel(st, 'ru');
    const vmEn = getViewModel(st, 'en');
    return {
      ru: vmRu,
      en: vmEn,
      score: Math.round(vmRu.rank.score),
      rank: vmRu.rank.rank,
      hp: Math.round(vmRu.resources.repoHealth),
      moves: vmRu.daily.moves,
    };
  };

  // --- Daily Grill ladder: validFinish -> score -> rank -> hp -> moves -> draw ---
  {
    const myS = makeDailyView({ score: 1200, hp: 95, won: true, moves: 14, directHints: 0 });
    assert.equal(myS.rank, 'S');
    assert.equal(myS.moves, 14);

    // 1. Tie on score, win on rank (S vs A)
    const duelRankBehind = { v: 2, mode: 'daily', date: dateStr, dayNumber: myS.ru.daily.dayNumber, modifierId: myS.ru.daily.modifier.id, score: myS.score, rank: 'A', hp: 100, moves: 8 };
    const rBeatRu = buildDuelVerdictData(duelRankBehind, myS.ru, 'ru');
    const rBeatEn = buildDuelVerdictData(duelRankBehind, myS.en, 'en');
    assert.equal(rBeatRu.outcome, 'beat');
    assert.equal(rBeatRu.tieBreaker, 'rank');
    assert.ok(rBeatRu.text.includes('по рангу') && rBeatRu.text.includes('S') && rBeatRu.text.includes('A'), `RU rank tie-breaker: ${rBeatRu.text}`);
    assert.ok(/by rank/i.test(rBeatEn.text) && rBeatEn.text.includes('S') && rBeatEn.text.includes('A'), `EN rank tie-breaker: ${rBeatEn.text}`);
    assert.equal(cyrillicRe.test(rBeatEn.text), false);

    // 2. Tie on score, lose on rank (A vs S)
    const myA = makeDailyView({ score: 1200, hp: 95, won: true, moves: 10, directHints: 1 });
    assert.equal(myA.rank, 'A');
    const duelRankAhead = { ...duelRankBehind, score: myA.score, rank: 'S', hp: 85, moves: 20 };
    const rBehRu = buildDuelVerdictData(duelRankAhead, myA.ru, 'ru');
    const rBehEn = buildDuelVerdictData(duelRankAhead, myA.en, 'en');
    assert.equal(rBehRu.outcome, 'behind');
    assert.equal(rBehRu.tieBreaker, 'rank');
    assert.ok(rBehRu.text.includes('по рангу'), `RU behind rank tie-breaker: ${rBehRu.text}`);
    assert.ok(/by rank/i.test(rBehEn.text), `EN behind rank tie-breaker: ${rBehEn.text}`);

    // 3. Tie on score & rank, win on hp (95% vs 90%)
    const duelHpLower = { ...duelRankBehind, score: myS.score, rank: 'S', hp: 90, moves: 8 };
    const hBeatRu = buildDuelVerdictData(duelHpLower, myS.ru, 'ru');
    const hBeatEn = buildDuelVerdictData(duelHpLower, myS.en, 'en');
    assert.equal(hBeatRu.outcome, 'beat');
    assert.equal(hBeatRu.tieBreaker, 'hp');
    assert.ok(hBeatRu.text.includes('Здоровью репо') && hBeatRu.text.includes('95%') && hBeatRu.text.includes('90%'), `RU hp tie-breaker: ${hBeatRu.text}`);
    assert.ok(hBeatEn.text.includes('Repo Health') && hBeatEn.text.includes('95%') && hBeatEn.text.includes('90%'), `EN hp tie-breaker: ${hBeatEn.text}`);
    assert.equal(/\bHP\b/.test(hBeatEn.text), false, 'Must not use Avoid term HP in EN verdict');

    // 4. Tie on score, rank & hp, win on fewer moves (14 vs 18)
    const duelMoreMoves = { ...duelRankBehind, score: myS.score, rank: 'S', hp: 95, moves: 18 };
    const mBeatRu = buildDuelVerdictData(duelMoreMoves, myS.ru, 'ru');
    const mBeatEn = buildDuelVerdictData(duelMoreMoves, myS.en, 'en');
    assert.equal(mBeatRu.outcome, 'beat');
    assert.equal(mBeatRu.tieBreaker, 'moves');
    assert.ok(mBeatRu.text.includes('14') && mBeatRu.text.includes('18') && !/ходов|ходы/i.test(mBeatRu.text), `RU moves tie-breaker: ${mBeatRu.text}`);
    assert.ok(mBeatEn.text.includes('14') && mBeatEn.text.includes('18') && !/\bmoves\b/i.test(mBeatEn.text), `EN moves tie-breaker: ${mBeatEn.text}`);

    // 5. Tie on score, rank & hp, lose on more moves (14 vs 11)
    const duelFewerMoves = { ...duelRankBehind, score: myS.score, rank: 'S', hp: 95, moves: 11 };
    const mBehRu = buildDuelVerdictData(duelFewerMoves, myS.ru, 'ru');
    assert.equal(mBehRu.outcome, 'behind');
    assert.equal(mBehRu.tieBreaker, 'moves');

    // 6. Exact tie on all rungs -> draw; and legacy payload without moves (moves: 0) -> draw
    const duelExactTie = { ...duelRankBehind, score: myS.score, rank: 'S', hp: 95, moves: 14 };
    assert.equal(buildDuelVerdictData(duelExactTie, myS.ru, 'ru').outcome, 'draw');
    const duelLegacyNoMoves = { ...duelRankBehind, score: myS.score, rank: 'S', hp: 95, moves: 0 };
    assert.equal(buildDuelVerdictData(duelLegacyNoMoves, myS.ru, 'ru').outcome, 'draw');
  }

  // --- Free Run ladder: validFinish -> days -> score -> rank -> hp -> draw ---
  {
    const makeRunView = ({ days = 5, score = 1400, hp = 90, directHints = 0 }) => {
      const { api } = loadKernel();
      startRun(api, 4242, { personaId: 'default' });
      const st = api.state();
      st.score = score;
      st.repoHealth = hp;
      st.directHintsUsed = directHints;
      st.run.completedNodes = Array.from({ length: days }, (_, idx) => ({
        day: idx + 1,
        overtimeDay: idx >= 5 ? idx - 4 : 0,
        nodeId: `n${idx + 1}`,
        type: idx === 4 ? 'friday_boss' : 'prod_bug',
        scenarioId: 'pay-double-charge',
      }));
      st.run.bossDefeated = days >= 5;
      st.run.day = days;
      st.run.phase = 'finished';
      const vmRu = getViewModel(st, 'ru');
      const vmEn = getViewModel(st, 'en');
      return { ru: vmRu, en: vmEn, score: Math.round(vmRu.rank.score), rank: vmRu.rank.rank, hp };
    };

    const runS = makeRunView({ days: 5, score: 1400, hp: 90, directHints: 0 });
    assert.equal(runS.rank, 'S');

    // 1. Tie on days & score, win on rank (S vs A)
    const runDuelRank = { v: 2, mode: 'run', seed: 4242, personaId: 'default', days: 5, score: runS.score, rank: 'A', hp: 100 };
    const rRunRu = buildDuelVerdictData(runDuelRank, runS.ru, 'ru');
    const rRunEn = buildDuelVerdictData(runDuelRank, runS.en, 'en');
    assert.equal(rRunRu.outcome, 'beat');
    assert.equal(rRunRu.tieBreaker, 'rank');
    assert.ok(rRunRu.text.includes('по рангу'), `RU run rank tie-breaker: ${rRunRu.text}`);
    assert.ok(/by rank/i.test(rRunEn.text), `EN run rank tie-breaker: ${rRunEn.text}`);

    // 2. Tie on days, score & rank, win on hp (90% vs 85%)
    const runDuelHp = { v: 2, mode: 'run', seed: 4242, personaId: 'default', days: 5, score: runS.score, rank: 'S', hp: 85 };
    const hRunRu = buildDuelVerdictData(runDuelHp, runS.ru, 'ru');
    const hRunEn = buildDuelVerdictData(runDuelHp, runS.en, 'en');
    assert.equal(hRunRu.outcome, 'beat');
    assert.equal(hRunRu.tieBreaker, 'hp');
    assert.ok(hRunRu.text.includes('Здоровью репо'), `RU run hp tie-breaker: ${hRunRu.text}`);
    assert.ok(hRunEn.text.includes('Repo Health'), `EN run hp tie-breaker: ${hRunEn.text}`);

    // 3. Tie on days, score & rank, lose on hp (90% vs 96%)
    const runDuelHpHigher = { ...runDuelHp, hp: 96 };
    const hRunBeh = buildDuelVerdictData(runDuelHpHigher, runS.ru, 'ru');
    assert.equal(hRunBeh.outcome, 'behind');
    assert.equal(hRunBeh.tieBreaker, 'hp');

    // 4. Exact tie on all rungs -> draw
    const runDuelExact = { ...runDuelHp, hp: 90 };
    assert.equal(buildDuelVerdictData(runDuelExact, runS.ru, 'ru').outcome, 'draw');
  }
});

test('Balance T05 (Slice 1): RUN_NODE_TYPES budgets, maxComplications=1 in Days 1-4, prod_bug OT +1h, and debt_audit clean-entry reward', () => {
  // 1. Updated node budgets in RUN_NODE_TYPES
  assert.equal(RUN_NODE_TYPES.product_feature.slotTemplate.hoursBudget, 11);
  assert.equal(RUN_NODE_TYPES.wayfinder_epic.slotTemplate.hoursBudget, 13);
  assert.equal(RUN_NODE_TYPES.wayfinder_epic.rareRetro, true);
  assert.equal(RUN_NODE_TYPES.prod_bug.slotTemplate.hoursBudget, 5);
  assert.equal(RUN_NODE_TYPES.prod_bug.bonusHoursNext, 2);
  assert.equal(RUN_NODE_TYPES.debt_audit.slotTemplate.hoursBudget, 8);
  assert.equal(RUN_NODE_TYPES.friday_boss.slotTemplate.hoursBudget, 18);

  // 2. prod_bug grants +2h in Days 1-4 and +1h in Overtime
  const tier2 = { totalStages: 10, startHealth: 100, extraHours: 0, tokenJitter: 8 };
  const bugDay2 = buildRunNodeMission(
    { nodeId: 'd2-bug', choiceIndex: 0, day: 2, overtimeDay: 0, type: 'prod_bug', scenarioId: 'pay-double-charge' },
    42,
    tier2,
    { overtimeDay: 0 },
  );
  assert.equal(bugDay2.bonusHoursOnClear, 2, 'prod_bug in Days 1-4 grants +2h next day');

  const bugOt1 = buildRunNodeMission(
    { nodeId: 'd6-bug', choiceIndex: 0, day: 6, overtimeDay: 1, type: 'prod_bug', scenarioId: 'pay-double-charge' },
    42,
    tier2,
    { overtimeDay: 1 },
  );
  assert.equal(bugOt1.bonusHoursOnClear, 1, 'prod_bug in Overtime grants +1h next day');

  // 3. Days 1-4 cap complications at maxComplications = 1 across 40 seeds
  for (let seed = 1; seed <= 40; seed++) {
    for (const type of ['product_feature', 'wayfinder_epic', 'debt_audit', 'prod_bug']) {
      const fork = buildRunDayFork(seed, 3, [], 0);
      const node = fork.find((n) => n.type === type);
      if (!node) continue;
      const m = buildRunNodeMission(node, seed, tier2, { overtimeDay: 0 });
      assert.ok(
        (m.complications || []).length <= 1,
        `seed=${seed} type=${type} Day 3 must have <= 1 complication, got ${(m.complications || []).length}`,
      );
    }
  }

  // 4a. debt_audit clean-entry (0 unresolvedDebt on entry, clean kernel path seed=103) grants 1 uncollected guardrail from repo pool
  {
    const { kernel, api } = loadKernel();
    startRun(api, 103, { personaId: 'default' });
    const init = api.state();
    init.run.currentChoices = [{
      nodeId: 'd1-audit',
      choiceIndex: 0,
      day: 1,
      overtimeDay: 0,
      type: 'debt_audit',
      scenarioId: 'auth-middleware-debt',
      domain: 'auth',
      speaker: 'matt',
      emotion: 'skeptic',
    }];
    init.repoHealth = 70;
    init.trail.unresolvedDebt = 0;
    api.restore(init);
    stepAllViaKernel(api, ['choose_node_0'], 'debt_audit clean entry');
    assert.equal(kernel.S.mission.debtAuditCleanEntry, true, 'debt_audit with 0 unresolvedDebt sets debtAuditCleanEntry');
    stepAllViaKernel(api, ['arch', 'grill', 'clear', 'implement'], 'debt_audit clean completion');
    assert.equal(kernel.S.turn, 5, 'GAKernel must increment turn on every accepted step');
    assert.deepEqual(kernel.S.mission.midEventsFired, [], 'seed=103 debt_audit clean path must have 0 mid-stage incidents');
    assert.equal(kernel.S.repoHealth, 85, 'debt_audit clean completion heals +15% HP (70 -> 85)');
    const cleanRepoPool = ['tdd_seams', 'double_review', 'clean_pr', 'prompt_cache', 'deep_modules'];
    assert.equal(kernel.S.shelf.retroChips.length, 1, `debt_audit clean entry must grant 1 repo guardrail (got ${JSON.stringify(kernel.S.shelf.retroChips)})`);
    assert.ok(
      cleanRepoPool.includes(kernel.S.shelf.retroChips[0]),
      `debt_audit clean entry must grant a guardrail from the repo pool (got ${JSON.stringify(kernel.S.shelf.retroChips)})`,
    );
  }

  // 4b. debt_audit incident path (seed=101 via GAKernel): turn increment genuinely fires oauth_wall mid-stage incident
  {
    const { kernel, api } = loadKernel();
    startRun(api, 101, { personaId: 'default' });
    const init = api.state();
    init.run.currentChoices = [{
      nodeId: 'd1-audit-incident',
      choiceIndex: 0,
      day: 1,
      overtimeDay: 0,
      type: 'debt_audit',
      scenarioId: 'auth-middleware-debt',
      domain: 'auth',
      speaker: 'matt',
      emotion: 'skeptic',
    }];
    init.repoHealth = 70;
    init.trail.unresolvedDebt = 0;
    api.restore(init);
    stepAllViaKernel(api, ['choose_node_0', 'arch', 'grill'], 'debt_audit incident trigger');
    assert.equal(kernel.S.turn, 3);
    assert.ok(
      kernel.S.mission.midEventsFired.includes('oauth_wall'),
      `seed=101 with real turn increment must fire oauth_wall incident (got ${JSON.stringify(kernel.S.mission.midEventsFired)})`,
    );
    assert.equal(kernel.S.mission.humanWall, true, 'oauth_wall incident must activate humanWall');
  }

  // 5. debt_audit clean-entry fallback when all 4 repo guardrails already owned -> +1h next day (via GAKernel)
  {
    const { kernel, api } = loadKernel();
    startRun(api, 103, { personaId: 'default' });
    const init = api.state();
    init.shelf.retroChips = ['deep_modules', 'tdd_seams', 'double_review', 'prompt_cache'];
    init.shelf.collectedRetroChips = init.shelf.retroChips.slice();
    init.run.currentChoices = [{
      nodeId: 'd1-audit-full',
      choiceIndex: 0,
      day: 1,
      overtimeDay: 0,
      type: 'debt_audit',
      scenarioId: 'auth-middleware-debt',
      domain: 'auth',
      speaker: 'matt',
      emotion: 'skeptic',
    }];
    init.trail.unresolvedDebt = 0;
    api.restore(init);
    stepAllViaKernel(api, ['choose_node_0', 'arch', 'grill', 'clear', 'implement'], 'debt_audit full-pool fallback');
    assert.equal(kernel.S.turn, 5);
    assert.equal(kernel.S.nextStageBonusHours, 1, 'debt_audit clean entry with all 4 repo guardrails owned grants +1h next day');
  }
});

test('Balance T05 (Slice 2): 4 Personas, stripPersonaForState serialization, and all 4 non-vanishing downsides', () => {
  // 1. All 4 Persona IDs preserved with exact spec 4.2 stats
  assert.deepEqual(PERSONAS.map((p) => p.id), ['default', 'denis', 'matt', 'lena']);
  const byId = Object.fromEntries(PERSONAS.map((p) => [p.id, p]));

  assert.equal(byId.default.retroSlots, 4);
  assert.equal(byId.default.retroOptions, 2);
  assert.equal(byId.default.hoursDelta, 0);
  assert.equal(byId.default.startHealth, 100);

  assert.equal(byId.denis.hoursDelta, 1);
  assert.equal(byId.denis.startHealth, 80);
  assert.equal(byId.denis.startDebt, false);
  assert.deepEqual(byId.denis.startChips, ['spec_fanout']);
  assert.equal(byId.denis.standardsRiskPenalty, 15);

  assert.equal(byId.matt.hoursDelta, -1);
  assert.equal(byId.matt.startHealth, 100);
  assert.equal(byId.matt.startGlossary, true);
  assert.deepEqual(byId.matt.startChips, ['double_review']);
  assert.equal(byId.matt.fastGrill, true);
  assert.equal(byId.matt.noDenisHacks, true);
  assert.equal(byId.matt.ot6FloorProtected, true);
  assert.equal(byId.matt.overtimeGlossaryDiscountK, 4);

  assert.equal(byId.lena.retroSlots, 5);
  assert.equal(byId.lena.retroOptions, 3);
  assert.equal(byId.lena.hoursDelta, 0);
  assert.equal(byId.lena.curseMult, 1);
  assert.equal(byId.lena.startScopeBloatedK, 12);

  // 2. stripPersonaForState preserves all persona fields across JSON serialization
  const sDenis = JSON.parse(JSON.stringify(GAME_RULES.makeRunState(201, {}, { personaId: 'denis' })));
  const sMatt = JSON.parse(JSON.stringify(GAME_RULES.makeRunState(202, {}, { personaId: 'matt' })));
  const sLena = JSON.parse(JSON.stringify(GAME_RULES.makeRunState(203, {}, { personaId: 'lena' })));
  assert.equal(sDenis.persona.standardsRiskPenalty, 15, 'denis standardsRiskPenalty survives serialization');
  assert.equal(sMatt.persona.fastGrill, true, 'matt fastGrill survives serialization');
  assert.equal(sMatt.persona.noDenisHacks, true, 'matt noDenisHacks survives serialization');
  assert.equal(sMatt.persona.ot6FloorProtected, true, 'matt ot6FloorProtected survives serialization');
  assert.equal(sMatt.persona.overtimeGlossaryDiscountK, 4, 'matt overtimeGlossaryDiscountK survives serialization');
  assert.equal(sLena.persona.startScopeBloatedK, 12, 'lena startScopeBloatedK survives serialization');

  // 3. Denis: 80% HP, 0 debt, +1h/day, permanent +15% [Standards] risk scaled by overtimeRiskMult
  assert.equal(sDenis.repoHealth, 80);
  assert.equal(sDenis.trail.unresolvedDebt, 0);
  assert.deepEqual(sDenis.shelf.retroChips, ['spec_fanout']);
  sDenis.run.currentChoices = [{
    nodeId: 'd1-feat',
    choiceIndex: 0,
    day: 1,
    overtimeDay: 0,
    type: 'product_feature',
    scenarioId: 'pay-split-proto',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'pitch',
  }];
  GAME_RULES.apply(sDenis, { id: 'choose_node_0' });
  assert.equal(sDenis.hoursLimit, sDenis.mission.hoursBudget + 1, 'Denis gets +1h on product_feature');
  // Prepare clean Smart Zone build with GLOSSARY.md so ONLY Denis's +10% standardsRiskPenalty contributes
  sDenis.shelf.glossary = true;
  sDenis.shelf.spec = true;
  sDenis.shelf.tickets = true;
  sDenis.mission.grilled = true;
  sDenis.mission.grillSource = 'shelf';
  sDenis.mission.specDone = true;
  sDenis.mission.ticketsDone = true;
  sDenis.mission.uiFog = false;
  sDenis.mission.prototyped = true;
  sDenis.mission.prototypeReturned = true;
  sDenis.mission.humanWall = false;
  sDenis.mission.wizardDone = true;
  sDenis.mission.jargonFog = false;
  sDenis.mission.jargonCleared = true;
  sDenis.mission.externalUnknown = false;
  sDenis.mission.researched = true;
  sDenis.mission.stakeholderBlocked = false;
  sDenis.mission.questionnaireDone = true;
  sDenis.mission.backlogChaos = false;
  sDenis.mission.triaged = true;
  sDenis.mission.bugActive = false;
  sDenis.mission.bugFixed = true;
  sDenis.mission.noisySpec = false;
  sDenis.mission.windowCompacted = false;
  sDenis.mission.mudDebt = false;
  sDenis.stack = [];
  sDenis.contextK = 0;
  assert.equal(getReviewRisk(sDenis, 'implement'), 15, 'Denis adds permanent +15% [Standards] risk on /implement');
  sDenis.mission.overtimeRiskMult = 1.5;
  assert.equal(getReviewRisk(sDenis, 'implement'), 23, 'Denis +15% [Standards] risk scales with overtimeRiskMult (round(15 * 1.5) = 23)');

  // 4. Matt: GLOSSARY + ADR + double_review, /grill-with-docs costs 1h, -1h/day, Denis Shortcuts disabled
  assert.equal(sMatt.shelf.glossary, true);
  assert.equal(sMatt.shelf.adrCount, 1);
  assert.deepEqual(sMatt.shelf.retroChips, ['double_review']);
  sMatt.run.currentChoices = [{
    nodeId: 'd1-feat',
    choiceIndex: 0,
    day: 1,
    overtimeDay: 0,
    type: 'product_feature',
    scenarioId: 'pay-split-proto',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'pitch',
  }];
  GAME_RULES.apply(sMatt, { id: 'choose_node_0' });
  assert.equal(sMatt.hoursLimit, sMatt.mission.hoursBudget - 1, 'Matt gets -1h on product_feature');
  assert.equal(hourCost(sMatt, 'grill'), 1, 'Matt /grill-with-docs costs 1h');
  assert.equal(RULES_MOD.getAvailableDenisHack(sMatt), null, 'Matt has Denis Shortcuts permanently disabled');

  // 5. Lena: 5 retro slots, 3 options, +12k non-noise working block after base 124k trim, capped <= 134k (138k in OT)
  sLena.run.currentChoices = [{
    nodeId: 'd1-feat',
    choiceIndex: 0,
    day: 1,
    overtimeDay: 0,
    type: 'product_feature',
    scenarioId: 'pay-split-proto',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'pitch',
  }];
  GAME_RULES.apply(sLena, { id: 'choose_node_0' });
  const lenaBlock = sLena.stack.find((b) => b.msgKey === 'stack_lena_scope');
  assert.ok(lenaBlock, 'Lena starts every day with stack_lena_scope block');
  assert.equal(lenaBlock.tokensK, 12, 'Lena bloated scope block is +12k');
  assert.equal(lenaBlock.noise, false, 'Lena bloated scope block is non-noise (not removable by Subagent)');
  assert.ok(sLena.contextK <= 134, `Lena Day 1-5 start stack capped <= 134k (got ${sLena.contextK})`);
});

test('Balance T05 (Slice 3): debt_spike mid-stage event, 3-slot Overtime rotation, 0h jargon / <=2h oauth guard, and Codex mapping', () => {
  // 1. MID_STAGE_EVENTS.debt_spike defined
  assert.ok(MID_STAGE_EVENTS.debt_spike, 'MID_STAGE_EVENTS.debt_spike must exist');
  assert.equal(MID_STAGE_EVENTS.debt_spike.id, 'debt_spike');

  // Helper to enter an Overtime node with given lastOvertimeEvent
  const enterOtNode = (type, scenarioId, lastOtEvent, otDay = 1) => {
    const S = GAME_RULES.makeRunState(301, {}, { personaId: 'default' });
    S.run.day = 5 + otDay;
    S.run.overtimeDay = otDay;
    S.run.isOvertime = true;
    S.run.bossDefeated = true;
    S.run.lastOvertimeEvent = lastOtEvent;
    S.run.currentChoices = [{
      nodeId: `ot-${otDay}-${type}`,
      choiceIndex: 0,
      day: 5 + otDay,
      overtimeDay: otDay,
      type,
      scenarioId,
      domain: 'payments',
      speaker: 'lena',
      emotion: 'pitch',
    }];
    GAME_RULES.apply(S, { id: 'choose_node_0' });
    return S;
  };

  // 2. debt_spike fires on stage entry (before grilling) when lastOvertimeEvent === 'oauth_wall'
  const sSpike = enterOtNode('product_feature', 'pay-split-proto', 'oauth_wall', 1);
  assert.equal(sSpike.mission.mudDebt, true, 'debt_spike sets m.mudDebt = true on entry');
  assert.equal(sSpike.mission.archRefactored, false, 'debt_spike sets m.archRefactored = false');
  assert.ok(sSpike.mission.midEventsFired.includes('debt_spike'), 'debt_spike recorded in midEventsFired');
  assert.equal(sSpike.run.lastOvertimeEvent, 'debt_spike', 'lastOvertimeEvent updated to debt_spike');
  assert.equal(sSpike.mission.activeMidEvent && sSpike.mission.activeMidEvent.id, 'debt_spike');

  // 3. debt_spike is skipped on debt_audit and bugOnly (prod_bug)
  const sAudit = enterOtNode('debt_audit', 'auth-middleware-debt', 'oauth_wall', 1);
  assert.equal(sAudit.mission.midEventsFired.includes('debt_spike'), false, 'debt_spike skipped on debt_audit');
  const sBug = enterOtNode('prod_bug', 'pay-double-charge', 'oauth_wall', 1);
  assert.equal(sBug.mission.midEventsFired.includes('debt_spike'), false, 'debt_spike skipped on bugOnly prod_bug');
  assert.ok(sBug.mission.midEventsFired.includes('jargon_burst'), 'bugOnly falls back to jargon_burst');

  // 4. jargon_burst grants 0h compensation (even at low hours)
  assert.equal(sBug.hoursLeft, sBug.hoursLimit, 'jargon_burst on OT prod_bug does not add free +1h');
  const sWrap = enterOtNode('product_feature', 'pay-split-proto', 'debt_spike', 1);
  sWrap.hoursLeft = 4;
  sWrap.hoursLimit = 4;
  GAME_RULES.apply(sWrap, { id: 'grill' });
  assert.ok(sWrap.mission.midEventsFired.includes('jargon_burst'), 'After debt_spike, Overtime rotation wraps to jargon_burst');
  assert.equal(sWrap.hoursLeft, 2, 'jargon_burst adds 0h free compensation (4h - 2h grill = 2h)');

  // 5. oauth_wall grants +1h ONLY when hoursLeft <= 2
  const sOauthHigh = enterOtNode('product_feature', 'pay-split-proto', 'jargon_burst', 1);
  sOauthHigh.stack = [];
  sOauthHigh.contextK = 0;
  sOauthHigh.mission.humanWall = false;
  sOauthHigh.mission.wizardDone = true;
  sOauthHigh.hoursLeft = 6;
  sOauthHigh.hoursLimit = 6;
  GAME_RULES.apply(sOauthHigh, { id: 'grill' });
  assert.ok(sOauthHigh.mission.midEventsFired.includes('oauth_wall'), 'After jargon_burst, Overtime rotation fires oauth_wall');
  assert.equal(sOauthHigh.hoursLeft, 4, 'oauth_wall at hoursLeft=4 (>2) gives 0h bonus');

  const sOauthLow = enterOtNode('product_feature', 'pay-split-proto', 'jargon_burst', 1);
  sOauthLow.stack = [];
  sOauthLow.contextK = 0;
  sOauthLow.mission.humanWall = false;
  sOauthLow.mission.wizardDone = true;
  sOauthLow.hoursLeft = 4;
  sOauthLow.hoursLimit = 4;
  GAME_RULES.apply(sOauthLow, { id: 'grill' }); // 4 - 2 = 2 <= 2 -> +1h -> 3
  assert.ok(sOauthLow.mission.midEventsFired.includes('oauth_wall'));
  assert.equal(sOauthLow.hoursLeft, 3, 'oauth_wall at hoursLeft=2 (<=2) grants +1h fairness guard');

  // 6. Codex NOTICE_TO_PATTERN maps debt_spike to debt_trail (recommends arch & grill)
  const plan = buildTomorrowPlan([{ ok: false, notice: 'debt_spike' }], 'en');
  assert.deepEqual(
    plan.recommendations.map((r) => r.id),
    ['arch', 'grill'],
    'codex buildTomorrowPlan maps debt_spike notice to debt_trail',
  );
});

test('Balance T05 (Slice 4): OT1-OT7+ escalation, OT6+ Denis 4h clamp, 138k start-stack cap, HUD ot_mod_* banner, and RU/EN sync', () => {
  // 1. Verify exact OT1..OT8 + OT10 escalation table
  const expected = [
    { ot: 1, penalty: 1, minHours: 5, smartCap: 90, jitterK: 8, riskMult: 1.15, dmgMult: 1.1, freeActionsCap: Infinity, healMult: 1, maxEvents: 1 },
    { ot: 2, penalty: 2, minHours: 5, smartCap: 80, jitterK: 14, riskMult: 1.3, dmgMult: 1.2, freeActionsCap: Infinity, healMult: 1, maxEvents: 1 },
    { ot: 3, penalty: 2, minHours: 5, smartCap: 75, jitterK: 20, riskMult: 1.5, dmgMult: 1.3, freeActionsCap: 1, healMult: 1, maxEvents: 1 },
    { ot: 4, penalty: 3, minHours: 5, smartCap: 70, jitterK: 26, riskMult: 1.75, dmgMult: 1.4, freeActionsCap: 1, healMult: 0.5, maxEvents: 1 },
    { ot: 5, penalty: 3, minHours: 5, smartCap: 65, jitterK: 30, riskMult: 2.0, dmgMult: 1.5, freeActionsCap: 1, healMult: 0.5, maxEvents: 2 },
    { ot: 6, penalty: 4, minHours: 4, smartCap: 60, jitterK: 34, riskMult: 2.25, dmgMult: 1.65, freeActionsCap: 0, healMult: 0.5, maxEvents: 2 },
    { ot: 7, penalty: 5, minHours: 4, smartCap: 55, jitterK: 38, riskMult: 2.5, dmgMult: 1.8, freeActionsCap: 0, healMult: 0.5, maxEvents: 2 },
    { ot: 8, penalty: 6, minHours: 4, smartCap: 50, jitterK: 42, riskMult: 2.75, dmgMult: 1.95, freeActionsCap: 0, healMult: 0.5, maxEvents: 2 },
    { ot: 10, penalty: 8, minHours: 4, smartCap: 50, jitterK: 46, riskMult: 3.25, dmgMult: 2.25, freeActionsCap: 0, healMult: 0.5, maxEvents: 2 },
  ];
  for (const row of expected) {
    const esc = getOvertimeEscalation(row.ot);
    assert.equal(esc.penalty, row.penalty, `OT${row.ot} penalty`);
    assert.equal(esc.minHours, row.minHours, `OT${row.ot} minHours`);
    assert.equal(esc.smartCap, row.smartCap, `OT${row.ot} smartCap`);
    assert.equal(esc.jitterK, row.jitterK, `OT${row.ot} jitterK`);
    assert.equal(esc.riskMult, row.riskMult, `OT${row.ot} riskMult`);
    assert.equal(esc.dmgMult, row.dmgMult, `OT${row.ot} dmgMult`);
    assert.equal(esc.freeActionsCap, row.freeActionsCap, `OT${row.ot} freeActionsCap`);
    assert.equal(esc.healMult, row.healMult, `OT${row.ot} healMult`);
    assert.equal(esc.maxEvents, row.maxEvents, `OT${row.ot} maxEvents`);
    assert.equal(esc.guaranteedEvent, true, `OT${row.ot} guaranteedEvent`);
  }

  // 2. OT6+ honest persona hours: Denis honestly keeps +1h (no hidden clamp), while Matt's documented ot6FloorProtected protects him from -1h on floored nodes
  const sDenisOt6Bug = GAME_RULES.makeRunState(401, {}, { personaId: 'denis' });
  sDenisOt6Bug.run.day = 11;
  sDenisOt6Bug.run.overtimeDay = 6;
  sDenisOt6Bug.run.isOvertime = true;
  sDenisOt6Bug.run.bossDefeated = true;
  sDenisOt6Bug.run.currentChoices = [{
    nodeId: 'ot6-bug',
    choiceIndex: 0,
    day: 11,
    overtimeDay: 6,
    type: 'prod_bug',
    scenarioId: 'pay-double-charge',
    domain: 'payments',
    speaker: 'bot',
    emotion: 'strained',
  }];
  GAME_RULES.apply(sDenisOt6Bug, { id: 'choose_node_0' });
  assert.equal(sDenisOt6Bug.mission.overtimeFloored, true, 'OT6 prod_bug is flagged overtimeFloored');
  assert.equal(sDenisOt6Bug.hoursLimit, sDenisOt6Bug.mission.hoursBudget + 1, 'OT6 Denis honestly keeps +1h (no undocumented OT clamp)');

  // Compare Matt vs Default on same OT6 floored prod_bug with +1h carry: Matt's ot6FloorProtected preserves full carry without -1h deduction
  const sDefOt6Bug = GAME_RULES.makeRunState(401, {}, { personaId: 'default' });
  sDefOt6Bug.run.day = 11;
  sDefOt6Bug.run.overtimeDay = 6;
  sDefOt6Bug.run.isOvertime = true;
  sDefOt6Bug.run.bossDefeated = true;
  sDefOt6Bug.run.bonusHoursCarry = 1;
  sDefOt6Bug.run.currentChoices = [{
    nodeId: 'ot6-bug',
    choiceIndex: 0,
    day: 11,
    overtimeDay: 6,
    type: 'prod_bug',
    scenarioId: 'pay-double-charge',
    domain: 'payments',
    speaker: 'bot',
    emotion: 'strained',
  }];
  GAME_RULES.apply(sDefOt6Bug, { id: 'choose_node_0' });

  const sMattOt6Bug = GAME_RULES.makeRunState(401, {}, { personaId: 'matt' });
  sMattOt6Bug.run.day = 11;
  sMattOt6Bug.run.overtimeDay = 6;
  sMattOt6Bug.run.isOvertime = true;
  sMattOt6Bug.run.bossDefeated = true;
  sMattOt6Bug.run.bonusHoursCarry = 1;
  sMattOt6Bug.run.currentChoices = [{
    nodeId: 'ot6-bug',
    choiceIndex: 0,
    day: 11,
    overtimeDay: 6,
    type: 'prod_bug',
    scenarioId: 'pay-double-charge',
    domain: 'payments',
    speaker: 'bot',
    emotion: 'strained',
  }];
  GAME_RULES.apply(sMattOt6Bug, { id: 'choose_node_0' });
  assert.equal(sMattOt6Bug.hoursLimit, sDefOt6Bug.hoursLimit, 'OT6 Matt ot6FloorProtected must match Default on floored nodes with carry');

  // OT6 Denis on node above 4h floor (product_feature: 11-4=7 > 4) still gets +1h
  const sDenisOt6Feat = GAME_RULES.makeRunState(402, {}, { personaId: 'denis' });
  sDenisOt6Feat.run.day = 11;
  sDenisOt6Feat.run.overtimeDay = 6;
  sDenisOt6Feat.run.isOvertime = true;
  sDenisOt6Feat.run.bossDefeated = true;
  sDenisOt6Feat.run.currentChoices = [{
    nodeId: 'ot6-feat',
    choiceIndex: 0,
    day: 11,
    overtimeDay: 6,
    type: 'product_feature',
    scenarioId: 'pay-split-proto',
    domain: 'payments',
    speaker: 'lena',
    emotion: 'pitch',
  }];
  GAME_RULES.apply(sDenisOt6Feat, { id: 'choose_node_0' });
  assert.equal(sDenisOt6Feat.hoursLimit, sDenisOt6Feat.mission.hoursBudget + 1, 'OT6 Denis still gets +1h when base budget > 4h floor');

  // 3. No start-stack one-shot above 138k even under worst-case OT8 + Lena + hotfix_gremlin + hack_copypaste
  for (let seed = 1; seed <= 25; seed++) {
    const sMax = GAME_RULES.makeRunState(seed, {}, { personaId: 'lena' });
    sMax.shelf.retroChips = ['hotfix_gremlin'];
    sMax.shelf.denisBombs = ['hack_copypaste'];
    sMax.run.day = 13;
    sMax.run.overtimeDay = 8;
    sMax.run.isOvertime = true;
    sMax.run.bossDefeated = true;
    sMax.run.currentChoices = [{
      nodeId: `ot8-heavy-${seed}`,
      choiceIndex: 0,
      day: 13,
      overtimeDay: 8,
      type: 'product_feature',
      scenarioId: 'ana-warehouse-research',
      domain: 'analytics',
      speaker: 'lena',
      emotion: 'pitch',
    }];
    GAME_RULES.apply(sMax, { id: 'choose_node_0' });
    assert.ok(sMax.contextK <= 138, `seed=${seed} OT8 worst-case start stack must be <= 138k (strictly < 145k), got ${sMax.contextK}k`);
    assert.equal(sMax.repoHealth, 100, `seed=${seed} OT8 start must never trigger Tactical Tornado one-shot`);
  }

  // 4. HUD Overtime banner (ot_mod_*) reflects OT1-OT7+ modifiers in both RU and EN
  for (const loc of ['ru', 'en']) {
    const sMap = GAME_RULES.makeRunState(403, {}, { personaId: 'default' });
    sMap.run.isOvertime = true;
    sMap.run.bossDefeated = true;
    sMap.run.phase = 'map';

    for (const check of [
      { ot: 1, mustInclude: ['1', '90k', '×1.15'] },
      { ot: 3, mustInclude: ['2', '75k', '×1.5', '1'] },
      { ot: 4, mustInclude: ['3', '70k', '×1.75', '0.5'] },
      { ot: 5, mustInclude: ['3', '65k', '×2', '2'] },
      { ot: 6, mustInclude: ['4', '60k', '×2.25', '0'] },
      { ot: 7, mustInclude: ['5', '55k', '×2.5'] },
    ]) {
      sMap.run.overtimeDay = check.ot;
      sMap.run.day = 5 + check.ot;
      const vm = getViewModel(sMap, loc);
      const joined = vm.run.overtimeModifiers.map((m) => m.text).join(' | ');
      for (const token of check.mustInclude) {
        assert.ok(joined.includes(token), `[${loc}] OT${check.ot} banner must include "${token}", got: ${joined}`);
      }
      if (check.ot >= 3 && check.ot <= 5) {
        assert.ok(vm.run.overtimeModifiers.some((m) => m.key === 'ot_mod_free_cap_1'), `OT${check.ot} includes ot_mod_free_cap_1`);
      }
      if (check.ot >= 6) {
        assert.ok(vm.run.overtimeModifiers.some((m) => m.key === 'ot_mod_free_cap_0'), `OT${check.ot} includes ot_mod_free_cap_0`);
      }
      if (check.ot >= 4) {
        assert.ok(vm.run.overtimeModifiers.some((m) => m.key === 'ot_mod_heal_half'), `OT${check.ot} includes ot_mod_heal_half`);
      }
      if (check.ot >= 5) {
        assert.ok(vm.run.overtimeModifiers.some((m) => m.key === 'ot_mod_max_events'), `OT${check.ot} includes ot_mod_max_events`);
      }
    }
  }

  // 5. RU/EN copy sync for Personas, debt_spike, stack_lena_scope, and debt_audit reward
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  assert.ok(ru.persona_denis_bonus.includes('+1') && ru.persona_denis_tradeoff.includes('80%') && ru.persona_denis_tradeoff.includes('+15%'));
  assert.ok(en.persona_denis_bonus.includes('+1') && en.persona_denis_tradeoff.includes('80%') && en.persona_denis_tradeoff.includes('+15%'));
  assert.ok(ru.persona_matt_bonus.includes('1') && ru.persona_matt_tradeoff.includes('−1'));
  assert.ok(en.persona_matt_bonus.includes('1') && en.persona_matt_tradeoff.includes('−1'));
  assert.ok(ru.persona_lena_tradeoff.includes('+12k'));
  assert.ok(en.persona_lena_tradeoff.includes('+12k'));
  assert.ok(ru.runNode_debt_audit_rewardLabel.includes('15%'));
  assert.ok(en.runNode_debt_audit_rewardLabel.includes('15%'));
  assert.ok(ru.midEvent_debt_spike_title && en.midEvent_debt_spike_title);
  assert.ok(ru.midEvent_debt_spike_text && en.midEvent_debt_spike_text);
  assert.ok(ru.midEvent_debt_spike_bark && en.midEvent_debt_spike_bark);
  assert.ok(ru.stack_lena_scope && en.stack_lena_scope);
});

test('Balance T08 (Slice 1): observe(S) exposes public HUD fields & legalMeta without leaking hidden RNG (R10)', () => {
  // 1. Campaign state: public HUD fields + legalMeta match hourCost/tokenCost/getReviewRisk
  const sCamp = GAME_RULES.makeCampaignState(42, makeRng(42), { campaignRunCount: 0 });
  const obsCamp = observe(sCamp);
  assert.equal(typeof obsCamp.noisySpec, 'boolean');
  assert.equal(obsCamp.personaId, 'default');
  assert.equal(obsCamp.hoursLimit, sCamp.hoursLimit);
  assert.equal(obsCamp.compactMinK, GAME_RULES.getCompactMinK(sCamp));
  assert.equal(obsCamp.freeActionsUsed, 0);
  assert.equal(obsCamp.freeActionsCap, null);
  assert.equal(typeof obsCamp.heaviestNoiseK, 'number');
  assert.equal(typeof obsCamp.strictReview, 'boolean');
  assert.equal(obsCamp.overtimeRiskMult, 1);
  assert.deepEqual(obsCamp.runChoices, []);
  assert.equal(obsCamp.boss, null);
  assert.ok(obsCamp.legalMeta && typeof obsCamp.legalMeta === 'object', 'observe(S) must include legalMeta');
  const campLegal = legalActionIds(sCamp);
  for (const actId of campLegal) {
    assert.ok(obsCamp.legalMeta[actId], `legalMeta must cover legal action ${actId}`);
    assert.equal(obsCamp.legalMeta[actId].hourCost, GAME_RULES.hourCost(sCamp, actId));
    assert.equal(obsCamp.legalMeta[actId].tokenCost, GAME_RULES.tokenCost(sCamp, actId));
    assert.equal(
      obsCamp.legalMeta[actId].reviewRisk,
      (actId === 'implement' || actId === 'implement-spec') ? GAME_RULES.getReviewRisk(sCamp, actId) : 0,
    );
    assert.equal(obsCamp.legalMeta[actId].fixHours, 0);
    assert.equal(obsCamp.legalMeta[actId].pushDamage, 0);
  }

  // 2. Free Run map + Overtime state: personaId, runChoices, freeActionsCap, overtimeRiskMult, heaviestNoiseK
  const sRun = GAME_RULES.makeRunState(77, makeRng(77), { personaId: 'lena' });
  const obsMap = observe(sRun);
  assert.equal(obsMap.personaId, 'lena');
  assert.equal(obsMap.runPhase, 'map');
  assert.equal(obsMap.runChoices.length, 2);
  assert.ok(obsMap.runChoices[0].type && obsMap.runChoices[0].scenarioId);
  GAME_RULES.apply(sRun, { id: 'choose_node_0' });
  const obsStage = observe(sRun);
  const expectedHeaviest = (sRun.stack || []).filter((b) => b.noise && !b.jargon).reduce((mx, b) => Math.max(mx, b.tokensK), 0);
  assert.equal(obsStage.heaviestNoiseK, expectedHeaviest);
  assert.equal(obsStage.caprice ? obsStage.caprice.id : null, sRun.mission.caprice ? sRun.mission.caprice.id : null);

  // 3. Pending review choice populates fixHours and pushDamage in legalMeta
  sRun.mission.pendingReviewChoice = { fixHours: 2, pushDamage: 18, sourceAction: 'implement' };
  const obsRev = observe(sRun);
  assert.equal(obsRev.legalMeta.review_fix.fixHours, 2);
  assert.equal(obsRev.legalMeta.review_push.pushDamage, 18);

  // 4. Boss state: observe(S).boss and legalMeta work cleanly without throwing
  const sBoss = GAME_RULES.makeBossState(19, makeRng(19));
  const obsBoss = observe(sBoss);
  assert.ok(obsBoss.boss && obsBoss.boss.currentAttack);
  assert.ok(obsBoss.legalMeta && Object.keys(obsBoss.legalMeta).length > 0);

  // 5. R10 counterfactual check: perturbing hidden _rng and future must NOT change observe(S)
  const sCf = GAME_RULES.makeCampaignState(101, makeRng(101), { campaignRunCount: 0 });
  const [alt] = GAME_RULES.env.counterfactual(sCf);
  assert.deepEqual(observe(alt), observe(sCf), 'observe(S) must not leak hidden RNG or future state (R10)');
});

test('Balance T08 (Slice 2): unified chooseOptimalAction backs recommendAction & agents/policy.mjs, never recommends Denis Shortcuts, and avoids hoursLeft===0 traps', () => {
  assert.equal(typeof GAME_RULES.chooseOptimalAction, 'function', 'GAME_RULES must export chooseOptimalAction');
  assert.equal(policyChooseOptimalAction, GAME_RULES.chooseOptimalAction, 'agents/policy.mjs and rules.js must share the exact same chooseOptimalAction function');

  // 1. Parity across campaign, free run map, daily, and boss states (both string legal and object legal)
  const states = [
    GAME_RULES.makeCampaignState(42, makeRng(42), { campaignRunCount: 0 }),
    GAME_RULES.makeRunState(42, makeRng(42), { personaId: 'default' }),
    GAME_RULES.makeDailyState('2026-04-15', makeRng(15)),
    GAME_RULES.makeBossState(17, makeRng(17)),
  ];
  for (const st of states) {
    const obs = observe(st);
    const legalStr = legalActionIds(st);
    const legalObj = GAME_RULES.actions(st);
    const rec = GAME_RULES.recommendAction(st, legalStr);
    const optStr = GAME_RULES.chooseOptimalAction(obs, legalStr, { mode: 'optimal' });
    const optObj = GAME_RULES.chooseOptimalAction(obs, legalObj, { mode: 'optimal' });
    const pol = chooseAction({}, { observation: obs, legal: legalObj });
    const inf = informedAct({ observation: obs, legal: legalObj });
    assert.equal(rec, optStr);
    assert.equal(optObj, optStr);
    assert.equal(pol, optStr);
    assert.equal(inf, optStr);
  }

  // 2. Never recommends Denis Shortcuts (ADR 0004), even when denis_hack is legal under tight clock
  const sHack = GAME_RULES.makeRunState(55, makeRng(55), { personaId: 'default' });
  GAME_RULES.apply(sHack, { id: 'choose_node_0' });
  sHack.hoursLeft = 2;
  sHack.contextK = 118;
  sHack.mission.grilled = false;
  const hackLegal = legalActionIds(sHack);
  assert.ok(hackLegal.includes('denis_hack'), 'denis_hack must be legal in this setup');
  assert.notEqual(GAME_RULES.recommendAction(sHack, hackLegal), 'denis_hack', 'recommendAction must never recommend Denis Shortcuts');
  assert.notEqual(GAME_RULES.chooseOptimalAction(observe(sHack), hackLegal, { mode: 'optimal' }), 'denis_hack');

  // 3. No hoursLeft === 0 trap under monorepo_steroids (implement-spec is 0h, clear is 1h, hoursLeft === 1)
  const sMono = GAME_RULES.makeRunState(88, makeRng(88), { personaId: 'default' });
  GAME_RULES.apply(sMono, { id: 'choose_node_0' });
  sMono.shelf.retroChips = ['monorepo_steroids'];
  sMono.shelf.docsAgents = true;
  sMono.shelf.glossary = true;
  sMono.mission.multiTicket = true;
  sMono.mission.bugOnly = false;
  sMono.mission.offRepo = false;
  sMono.mission.jargonFog = false;
  sMono.mission.backlogChaos = false;
  sMono.mission.bugActive = false;
  sMono.mission.externalUnknown = false;
  sMono.mission.stakeholderBlocked = false;
  sMono.mission.epicScale = false;
  sMono.mission.uiFog = false;
  sMono.mission.handoffExternal = false;
  sMono.mission.humanWall = false;
  sMono.mission.mudDebt = false;
  sMono.mission.grilled = true;
  sMono.mission.grillSource = 'docs';
  sMono.mission.specDone = true;
  sMono.mission.ticketsDone = true;
  sMono.mission.ticketsRemaining = 2;
  sMono.mission.freeActionsUsed = 0;
  sMono.mission.freeActionsCap = null;
  sMono.contextK = 115;
  sMono.hoursLeft = 1;
  const monoLegal = legalActionIds(sMono);
  assert.ok(monoLegal.includes('clear') && monoLegal.includes('implement-spec'));
  assert.equal(GAME_RULES.hourCost(sMono, 'implement-spec'), 0);
  assert.equal(GAME_RULES.hourCost(sMono, 'clear'), 1);
  assert.equal(
    GAME_RULES.recommendAction(sMono, monoLegal),
    'implement-spec',
    'monorepo_steroids with hoursLeft=1 must NOT clear to 0h before 0h /implement-spec',
  );

  // 4. No hoursLeft === 0 trap under iron_lint (clear is 2h, hoursLeft === 2, implement-spec is 1h)
  const sIron = structuredClone(sMono);
  sIron.shelf.retroChips = ['iron_lint'];
  sIron.stack = [];
  sIron.hoursLeft = 2;
  const ironLegal = legalActionIds(sIron);
  assert.equal(GAME_RULES.hourCost(sIron, 'clear'), 2);
  assert.equal(GAME_RULES.hourCost(sIron, 'implement-spec'), 1);
  assert.equal(
    GAME_RULES.recommendAction(sIron, ironLegal),
    'implement-spec',
    'iron_lint with hoursLeft=2 must NOT clear to 0h before 1h /implement-spec',
  );

  // 5. Full CI policy suite exports work cleanly
  assert.equal(typeof chooseVibecodeAction, 'function');
  assert.equal(typeof chooseNoBoundariesAction, 'function');
  assert.equal(typeof makePolicy, 'function');
  assert.equal(typeof chooseBossOptimalAction, 'function');
  assert.equal(typeof makeBossPolicy, 'function');
  for (const kind of ['optimal', 'cautious', 'optimal_no_retro', 'cautious_no_retro', 'debt_tax_cautious', 'night_sprinter', 'firefighter_probe', 'realistic', 'risky', 'vibecode', 'no_boundaries']) {
    const fn = makePolicy(kind);
    const act = fn({ observation: observe(states[0]), legal: legalActionIds(states[0]) });
    assert.ok(legalActionIds(states[0]).includes(act), `makePolicy(${kind}) must return a legal action`);
  }
});
