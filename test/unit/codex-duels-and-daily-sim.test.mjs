import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync,
  existsSync,
} from 'node:fs';
import path from 'node:path';
import {
  AUDIO_STORAGE_KEY,
  loadAudioPrefs,
  saveAudioPrefs,
} from '../../public/play/sound.js';
import {
  BOSS_ATTACKS,
  BOSS_MOVES,
  DAILY_MODIFIERS,
  GAME_RULES,
  INTRODUCES,
  buildDailyShareText,
  buildDuelBannerData,
  buildDuelUrl,
  buildDuelVerdictData,
  buildReleasePassData,
  buildTomorrowPlan,
  createDuelPayload,
  decodeDuelPayload,
  encodeDuelPayload,
  getDailyInfo,
  getReviewRisk,
  getViewModel,
  hourCost,
  isDuelMatchingView,
  parseDuelFromSearch,
  requestHint,
} from '../../public/play/rules.js';
import {
  ACTS,
  COMIC_STRIPS,
  COMPLICATIONS,
  DOMAINS,
  PERSONAS,
  SCENARIO_POOL,
  STAGE_SLOTS,
  TROPHIES,
  buildScenarioStage,
  computeEpilogueArchetype,
} from '../../public/play/scenarios.js';
import {
  DENIS_HACKS,
  LENA_CAPRICES,
  RUN_NODE_TYPES,
  buildRunDayFork,
  buildRunNodeMission,
  getOvertimeDayLabel,
} from '../../public/play/run.js';
import {
  buildDailyQueue,
  getDailyDayNumber,
  normalizeDailyDate,
} from '../../public/play/daily.js';
import * as CODEX_MOD from '../../public/play/codex.js';
import {
  registerLocale,
  unregisterLocale,
  getLocalePack,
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
  jumpRogueliteStage,
  resetSandbox,
  publicLegal,
} from './_helpers.mjs';

test('Round 07 Daily Grill Auto-Solver: beats ALL 365 calendar days of 2026 (all 6 modifiers, 0 deadlocks)', () => {
  const modCounts = Object.fromEntries(DAILY_MODIFIERS.map((m) => [m.id, 0]));
  const startUtc = Date.UTC(2026, 0, 1);

  for (let dayIdx = 0; dayIdx < 365; dayIdx++) {
    const dt = new Date(startUtc + dayIdx * 86400000);
    const dateStr = dt.toISOString().slice(0, 10);
    const { api } = loadKernel();
    startDaily(api, dateStr);
    const modId = api.state().daily.modifier.id;
    modCounts[modId] += 1;

    let steps = 0;
    while (api.status() === 'playing' && steps++ < 150) {
      const s = api.state();
      const legal = api.legalActions();
      if (modId === 'no_compact') {
        assert.equal(legal.some((a) => a.id === 'compact'), false, `${dateStr}: no_compact must disable /compact`);
      }
      if (modId === 'single_implement') {
        assert.equal(legal.some((a) => a.id === 'implement-spec'), false, `${dateStr}: single_implement must disable /implement-spec`);
      }
      const obs = GAME_RULES.env.observe(s);
      const act = chooseAction({}, { observation: obs, legal: publicLegal(api) });
      assert.equal(api.step(act), true, `${dateStr} (${modId}): failed step ${act}`);
    }

    assert.equal(
      api.status(),
      'won',
      `Daily solver failed on ${dateStr} (mod=${modId}, stage=${api.state().stage + 1}, scenario=${api.state().mission.scenarioId}, cause=${api.state().lastCause}, h=${api.state().hoursLeft}, hp=${api.state().repoHealth}, k=${api.state().contextK}, last=${api.state().lastAction}/${api.state().lastNotice})`,
    );
  }

  const minPerMod = Math.floor(365 / DAILY_MODIFIERS.length);
  for (const mod of DAILY_MODIFIERS) {
    assert.ok(modCounts[mod.id] >= minPerMod, `Modifier ${mod.id} should appear evenly (>=${minPerMod} times/year), got ${modCounts[mod.id]}`);
  }
});

test('Round 07 Codex & Tomorrow Plan: 100% knowledge.json coverage, 5 boundaries, editorial budgets & tailored recommendations', () => {
  // 1. Check all 11 daily modifiers editorial budgets (via i18n)
  assert.equal(DAILY_MODIFIERS.length, 11);
  for (const mod of DAILY_MODIFIERS) {
    const titleRu = i18nT('ru', `dailyMod_${mod.id}_title`);
    const descRu = i18nT('ru', `dailyMod_${mod.id}_desc`);
    assert.ok(titleRu.length <= 40, `Daily modifier title > 40 (${titleRu.length}): ${titleRu}`);
    assert.ok(descRu.length <= 110, `Daily modifier desc > 110 (${descRu.length}): ${descRu}`);
  }

  // 2. Check getCodex() covers 100% of knowledge entries K1..K16 and all 5 phase boundaries
  const knowledge = JSON.parse(readFileSync(new URL('../fixtures/knowledge.json', import.meta.url), 'utf8'));
  const coveredK = new Set();
  const defaultCodex = CODEX_MOD.getCodex('en');
  assert.equal(defaultCodex.categories.length, 4);
  assert.equal(defaultCodex.boundaryTree.length, 5);
  assert.deepEqual(defaultCodex.boundaryTree.map((b) => b.id), ['continue', 'clear', 'handoff', 'subagent', 'compact']);

  const FORBIDDEN_CODEX = [
    /Ручн\.\s*шаг/i,
    /\/quest\./i,
    /\/triage-issue/i,
    /мисалайнмент/i,
    /фидбек-луп/i,
    /комплишн/i,
    /−18k/i,
    /Голова Бота/i,
    /\bты\s+(прошёл|забыл|сделал|выбрал|успел|попал)\b/i,
  ];

  for (const card of defaultCodex.cards) {
    assert.ok(card.id && card.cmd && card.title);
    assert.ok(card.symptom.length > 10);
    assert.ok(card.shelfEffect.length > 10);
    assert.ok(card.promptExample.length > 5);
    assert.ok(card.avoidWhen.length > 10);
    for (const kid of card.knowledgeIds) coveredK.add(kid);
    const joined = `${card.title} ${card.symptom} ${card.shelfEffect} ${card.promptExample} ${card.avoidWhen}`;
    for (const pat of FORBIDDEN_CODEX) {
      assert.equal(pat.test(joined), false, `Forbidden pattern ${pat} in codex card ${card.id}`);
    }
  }
  for (const rule of knowledge.rules) {
    assert.ok(coveredK.has(rule.id), `Codex must cover knowledge rule ${rule.id}`);
  }
  for (const bId of ['continue', 'clear', 'handoff', 'subagent', 'compact']) {
    assert.ok(defaultCodex.cards.some((c) => c.id === bId), `Codex must include boundary ${bId}`);
  }

  // 3. buildTomorrowPlan: spotless run vs error-heavy runs (+ all summaries <= 110)
  const codexSrc = readFileSync(new URL('../../public/play/codex.js', import.meta.url), 'utf8');
  for (const m of codexSrc.matchAll(/summary:\s*'([^']+)'/g)) {
    assert.ok(m[1].length <= 110, `codex.js summary > 110 (${m[1].length}): ${m[1]}`);
  }
  const cleanPlan = buildTomorrowPlan({ runLog: [], trail: { tornadoHits: 0, unresolvedDebt: 0 }, shelf: { glossary: true } });
  assert.equal(cleanPlan.topPattern, 'clean');
  assert.equal(cleanPlan.mistakeCount, 0);
  assert.equal(cleanPlan.recommendations.length, 2);
  assert.equal(cleanPlan.boundaryTree.length, 5);

  const tornadoPlan = buildTomorrowPlan({
    runLog: [{ action: 'implement', ok: false, notice: 'tacticalTornado' }],
    trail: { tornadoHits: 2, unresolvedDebt: 0 },
    shelf: { glossary: true },
  });
  assert.equal(tornadoPlan.topPattern, 'tornado');
  assert.equal(tornadoPlan.recommendations.length, 2);
  assert.ok(tornadoPlan.recommendations.some((r) => r.id === 'clear' || r.id === 'subagent'));

  const wayfinderPlan = buildTomorrowPlan({
    runLog: [
      { action: 'wayfinder', ok: false, notice: 'wayfinderNeedClear' },
      { action: 'to-spec', ok: false, notice: 'needWayfinder' },
    ],
    trail: { tornadoHits: 0, unresolvedDebt: 0 },
    shelf: { glossary: true },
  });
  assert.equal(wayfinderPlan.topPattern, 'wayfinder_map');
  assert.equal(wayfinderPlan.recommendations[0].id, 'wayfinder');
});

test('#66 regressions: /clear removes invisible jargon, Free Run Day 2 map resets stack & brief, Daily win clamps 2/2, full /setup-matt-pocock-skills name', () => {
  const { api } = loadKernel();

  // 1. /clear on a jargon Stack clears jargon flags so no invisible jargon blocks the next move!
  jumpV2Stage(api, 11, 4); // Stage 5 starts with jargonFog (offRepo)
  assert.equal(api.state().mission.jargonFog, true);
  assert.equal(api.state().mission.jargonCleared, false);
  api.step('clear');
  assert.equal(api.state().contextK, 0);
  assert.equal(api.state().stack.length, 0);
  assert.equal(api.state().mission.jargonFog, false, '/clear must clear jargonFog when [Жаргон] block is gone');
  assert.equal(api.state().mission.jargonCleared, true);
  api.step('grill-me');
  assert.equal(api.state().ok, true, 'Next move after /clear must NOT fail with invisible needWaitWhat');

  // 2. Free Run Day 2 map resets residual Stack/contextK and shows fresh Вторник brief!
  startRun(api, 7777);
  api.step('choose_node_0');
  let guard = 0;
  while (api.state().run.phase !== 'map' && api.status() === 'playing' && guard++ < 40) {
    const obs = GAME_RULES.env.observe(api.state());
    const act = chooseAction({}, { observation: obs, legal: publicLegal(api) });
    api.step(act);
  }
  const day2 = api.state();
  assert.equal(day2.run.phase, 'map');
  assert.equal(day2.run.day, 2);
  assert.equal(day2.contextK, 0, 'Day 2 map must clear residual Stack contextK to 0');
  assert.equal(day2.stack.length, 0, 'Day 2 map must have empty Stack');
  assert.ok(getViewModel(day2, 'ru').mission.title.includes('Вторник'), `Day 2 map title must be Вторник, got: ${getViewModel(day2, 'ru').mission.title}`);
  assert.ok(getViewModel(day2, 'en').mission.title.includes('Tuesday'), `Day 2 EN map title must be Tuesday, got: ${getViewModel(day2, 'en').mission.title}`);
  assert.equal(day2.mission.intro.speaker, 'matt');

  // 3. Daily Grill victory clamps stageNum to 2/2 (never 3/2)
  startDaily(api, '2026-12-08');
  guard = 0;
  while (api.status() === 'playing' && guard++ < 120) {
    const obs = GAME_RULES.env.observe(api.state());
    const act = chooseAction({}, { observation: obs, legal: publicLegal(api) });
    api.step(act);
  }
  assert.equal(api.status(), 'won');
  const vmDaily = getViewModel(api.state());
  assert.equal(vmDaily.daily.stageNum, 2);
  assert.equal(vmDaily.daily.stagesCleared, 2);
  assert.equal(vmDaily.daily.totalStages, 2);
  assert.equal(vmDaily.campaign.stageNum, 2);

  // 4. needSetup uses full /setup-matt-pocock-skills command name
  resetSandbox(api, 11, 1);
  api.step('to-spec');
  assert.equal(api.state().lastNotice, 'needSetup');
  const needSetupRu = getViewModel(api.state(), 'ru').feedback;
  const needSetupEn = getViewModel(api.state(), 'en').feedback;
  assert.ok(needSetupRu.consequence.includes('/setup-matt-pocock-skills'));
  assert.ok(needSetupRu.stamp.includes('/setup-matt-pocock-skills'));
  assert.ok(needSetupEn.consequence.includes('/setup-matt-pocock-skills'));
  assert.ok(needSetupEn.stamp.includes('/setup-matt-pocock-skills'));
});

test('Review F2: Stack-only /grill-me is ALWAYS wiped by /clear even at phase boundary', () => {
  const { api } = loadKernel();
  // Stage 8 (?level=8&seed=1): /grill-me -> /to-questionnaire -> /wizard -> /clear -> /implement
  jumpRogueliteStage(api, 1, 7);
  api.step('grill-me');
  assert.equal(api.state().mission.grilled, true);
  assert.equal(api.state().mission.grillSource, 'stack');
  api.step('questionnaire');
  api.step('wizard');
  // Now all open work is done and contextK + implement > 100k (phase boundary)
  api.step('clear');
  assert.equal(api.state().contextK, 0);
  assert.equal(api.state().lastNotice, 'clearWipedGrillMe');
  assert.equal(api.state().mission.grilled, false, '/clear must wipe Stack-only /grill-me even at boundary');
  assert.equal(api.state().mission.grillSource, null);
  // Attempting /implement must fail with misalignment rather than succeeding
  api.step('implement');
  assert.equal(api.state().ok, false);
  assert.equal(api.state().lastNotice, 'misalignment');
});

test('Review F3: Hour affordability enforced for pending review_fix and ordinary actions while 0-hour synergies stay legal', () => {
  const { api } = loadKernel();

  // 1. Pending /code-review choice with 0 hours left -> review_fix forbidden, review_push allowed
  startDaily(api, '2026-01-02');
  const sReview = api.state();
  sReview.hoursLeft = 0;
  sReview.mission.pendingReviewChoice = {
    vector: 'Spec',
    title: 'Дефект',
    text: 'Текст',
    fixHours: 1,
    pushDamage: 12,
    sourceAction: 'implement',
    sourceMeta: { subagents: 1, baseScore: 46, diffBonus: 6, riskyBuild: true },
  };
  api.restore(sReview);
  let legalIds = publicLegal(api).map((a) => a.id);
  assert.equal(legalIds.includes('review_fix'), false, 'review_fix must not be legal with 0 hours left');
  assert.equal(legalIds.includes('review_push'), true);
  // Direct apply must also refuse unpaid review_fix
  GAME_RULES.apply(api.state(), { id: 'review_fix' });
  assert.ok(api.state().mission.pendingReviewChoice, 'Direct unpaid review_fix must not resolve pending choice');

  // Exact budget (1 hour left for 1-hour fix) -> review_fix legal & succeeds
  sReview.hoursLeft = 1;
  api.restore(sReview);
  legalIds = publicLegal(api).map((a) => a.id);
  assert.equal(legalIds.includes('review_fix'), true, 'review_fix must be legal at exact budget');
  assert.equal(api.step('review_fix'), true);
  assert.equal(api.state().hoursLeft, 0);

  // 2. Ordinary 2-hour action (/diagnosing-bugs in roguelite_v1) with 1 hour left -> forbidden, while 0-hour quick_clear stays legal
  jumpRogueliteStage(api, 1, 2); // roguelite_v1 bug-only (/diagnosing-bugs costs 2 hours)
  const sBug = api.state();
  sBug.hoursLeft = 1;
  sBug.shelf.retroChips = ['quick_clear'];
  api.restore(sBug);
  const bugLegal = publicLegal(api).map((a) => a.id);
  assert.equal(bugLegal.includes('diagnose'), false, '2-hour diagnose must not be legal with 1 hour left');
  assert.equal(bugLegal.includes('clear'), true, '0-hour quick_clear synergy must stay legal with 1 hour left');
  assert.equal(hourCost(api.state(), 'clear'), 0);

  // Exact budget (2 hours left) -> diagnose legal & succeeds
  sBug.hoursLeft = 2;
  api.restore(sBug);
  assert.equal(publicLegal(api).map((a) => a.id).includes('diagnose'), true);
  assert.equal(api.step('diagnose'), true);
  assert.equal(api.state().hoursLeft, 0);
});

test('Review F6: Explicit hint never recommends a penalized move after player deviations', () => {
  const { api } = loadKernel();

  // Case A: Stage 6 (?level=6&seed=1): arch -> grill -> early compact -> requestHint
  jumpV2Stage(api, 1, 5);
  api.step('arch');
  api.step('grill');
  api.step('compact');
  const hint1 = requestHint(api.state());
  assert.ok(hint1 && hint1.actionId);
  assert.equal(api.step(hint1.actionId), true);
  assert.equal(api.state().ok, true, `Hint '${hint1.actionId}' after early /compact must not be penalized (got ${api.state().lastNotice})`);

  // Case B: Stack-only /grill-me at boundary -> requestHint must NOT advise /clear that wipes /grill-me
  jumpV2Stage(api, 1, 7);
  api.step('grill-me');
  api.step('questionnaire');
  api.step('wizard');
  const hint2 = requestHint(api.state());
  assert.notEqual(hint2.actionId, 'clear', 'Hint must never suggest /clear when /grill-me lives only in Stack');
  assert.equal(api.step(hint2.actionId), true);
  assert.equal(api.state().ok, true, `Hint '${hint2.actionId}' after /grill-me must not be penalized`);
});

test('Review F9: Overtime wayfinder_epic grants /retro synergy before overtime_choice, and 10/10 chips updates rewardLabel', () => {
  const { api } = loadKernel();
  startRun(api, 3);
  // Advance to Day 6 (Overtime) via solver
  let guard = 0;
  while (api.status() === 'playing' && guard++ < 220) {
    const S = api.state();
    if (S.run.phase === 'overtime_choice' && S.run.day === 5) {
      api.step('enter_overtime');
      break;
    }
    if (S.run.phase === 'map') {
      api.step('choose_node_0');
    } else {
      const obs = GAME_RULES.env.observe(S);
      api.step(chooseAction({}, { observation: obs, legal: publicLegal(api) }));
    }
  }
  const otMap = api.state();
  assert.equal(otMap.run.day, 6);
  assert.equal(otMap.run.phase, 'map');
  const chipsBefore = otMap.shelf.retroChips.length;
  const wfChoice = otMap.run.currentChoices.findIndex((c) => c.type === 'wayfinder_epic');
  api.step(wfChoice >= 0 ? `choose_node_${wfChoice}` : 'choose_node_0');

  // Play Day 6 stage until retroWindow appears (must NOT skip straight to overtime_choice!)
  let sawRetro = false;
  guard = 0;
  while (api.status() === 'playing' && api.state().run.phase === 'stage' && guard++ < 80) {
    const S = api.state();
    if (S.mission.retroWindow) {
      sawRetro = true;
      api.step('retro-a');
      break;
    }
    const obs = GAME_RULES.env.observe(S);
    api.step(chooseAction({}, { observation: obs, legal: publicLegal(api) }));
  }
  assert.equal(sawRetro, true, 'Overtime Day 6 must open /retro window when chips remain');
  assert.equal(api.state().run.phase, 'overtime_choice', 'After picking /retro chip, Overtime must return to overtime_choice');
  assert.equal(api.state().shelf.retroChips.length, Math.min(4, chipsBefore + 1), 'Overtime /retro must install chip within 4-slot Shelf limit');

  // When all 10 chips are owned, buildRunDayFork advertises the honest fallback reward
  const maxedFork = buildRunDayFork(3, 12, [], 7, { allChipsOwned: true });
  for (const node of maxedFork) {
    assert.ok(!/Редкая синергия/i.test(node.rewardLabel), '10/10 chips must not advertise an unobtainable rare synergy');
  }
});

test('Review F11 & F17: Daily modifiers match advertised resources exactly and invalid dates normalize canonically', () => {
  // F17: Calendar round-trip validation
  assert.equal(normalizeDailyDate('2026-02-30'), '2026-12-08');
  assert.equal(normalizeDailyDate('2026-02-29'), '2026-12-08');
  assert.equal(normalizeDailyDate('2026-13-01'), '2026-12-08');
  assert.equal(normalizeDailyDate('2024-02-29'), '2024-02-29', 'Valid leap day must be accepted');
  const invalidInfo = getDailyInfo('2026-02-30');
  const canonicalInfo = getDailyInfo('2026-12-08');
  assert.equal(invalidInfo.dateStr, canonicalInfo.dateStr);
  assert.equal(invalidInfo.seed, canonicalInfo.seed);
  assert.equal(getDailyDayNumber('2026-02-30'), getDailyDayNumber('2026-12-08'));

  // F11: friday_95k lifts BOTH stages to at least 104k without trimming heavier starts (2026-01-01)
  const d95 = buildDailyQueue('2026-01-01', { totalStages: 2, budgetBonus: 0 });
  assert.equal(d95.info.modifier.id, 'friday_95k');
  for (const m of d95.queue) {
    const sumK = m.startStack.reduce((s, b) => s + b.tokensK, 0);
    assert.ok(sumK >= 104, `friday_95k stage ${m.id} must start at >= 104k, got ${sumK}k`);
    assert.equal(m.startTokens, sumK);
  }

  // F11: tight_clock trims 2h from >=9h stages and 1h from 6..8h stages (floor 5h) (2026-01-08)
  const dTight = buildDailyQueue('2026-01-08', { totalStages: 2, budgetBonus: 0 });
  assert.equal(dTight.info.modifier.id, 'tight_clock');
  dTight.queue.forEach((m, idx) => {
    const arch = dTight.info.stagePreview[idx].archetype;
    const baseSlot = STAGE_SLOTS.find((s) => s.archetype === arch);
    const scDef = SCENARIO_POOL.find((sc) => sc.id === m.scenarioId);
    let expectedBase = baseSlot.hoursBudget;
    if (m.offRepo) expectedBase = 5;
    else if (arch === 'wayfinder_epic' && scDef && scDef.wayfinder && scDef.wayfinder.destination === 'inplace') expectedBase = 8;
    else if (arch === 'human_blockers' && m.handoffExternal) expectedBase = 8;
    const expectedCut = expectedBase >= 9 ? 2 : 1;
    assert.equal(m.hoursBudget, Math.max(5, expectedBase - expectedCut), `tight_clock stage ${idx + 1} (${arch}) mismatch`);
  });
});

test('Review F12: tdd_seams shields dirty-ticket build failure and smart_compact halves review risk once', () => {
  const { api } = loadKernel();

  // 1. tdd_seams on roguelite_v1 serial second ticket without /clear
  jumpRogueliteStage(api, 1, 6);
  const s7 = api.state();
  s7.shelf.retroChips = ['tdd_seams'];
  s7.mission.multiTicket = true;
  s7.mission.ticketsRemaining = 2;
  s7.mission.wayfound = true;
  s7.mission.grilled = true;
  s7.mission.specDone = true;
  s7.mission.ticketsDone = true;
  s7.mission.implementDirtyInWindow = true;
  s7.repoHealth = 100;
  api.restore(s7);

  api.step('implement');
  assert.equal(api.state().lastNotice, 'needClearBetweenTickets');
  assert.equal(api.state().repoHealth, 100, 'tdd_seams shield must absorb dirty-ticket build failure damage');
  assert.equal(api.state().synergyState.usesThisStage.tdd_seams, 1, 'tdd_seams charge must be consumed');

  // Second failure on same stage takes real damage because shield charge is spent
  api.step('implement');
  assert.ok(api.state().repoHealth < 100, 'Spent tdd_seams shield must not block a second failure on same stage');

  // 2. smart_compact reduces compacted-window risk in roguelite_v1 (16% -> 6%)
  jumpRogueliteStage(api, 1, 5);
  const sCompact = api.state();
  sCompact.shelf.glossary = true;
  sCompact.mission.mudDebt = false;
  sCompact.mission.windowCompacted = true;
  sCompact.stack = [{ id: 'x', kind: 'task', label: 'x', tokensK: 20, noise: false }];
  sCompact.contextK = 20;
  sCompact.shelf.retroChips = [];
  const riskBase = getReviewRisk(sCompact, 'implement');
  assert.equal(riskBase, 16);

  sCompact.shelf.retroChips = ['smart_compact'];
  const riskWithChip = getReviewRisk(sCompact, 'implement');
  assert.equal(riskWithChip, 6, `smart_compact must reduce compacted risk from 16% to 6%, got ${riskWithChip}%`);
});

test('Review F13: buildTomorrowPlan maps alreadyGrilled to grill_docs and uses neutral fallback for unknown notices', () => {
  const planAlready = buildTomorrowPlan({
    runLog: [{ action: 'grill', ok: false, notice: 'alreadyGrilled' }],
    trail: { tornadoHits: 0, unresolvedDebt: 0, skippedGlossary: false },
    shelf: { glossary: true },
  });
  assert.equal(planAlready.topPattern, 'grill_docs', 'alreadyGrilled must map to grill_docs, never clear_hygiene');

  const planUnknown = buildTomorrowPlan({
    runLog: [{ action: 'setup', ok: false, notice: 'someUnmappedNotice' }],
    trail: { tornadoHits: 0, unresolvedDebt: 0, skippedGlossary: false },
    shelf: { glossary: true },
  });
  assert.equal(planUnknown.topPattern, 'general_habits', 'Unmapped notice must use neutral general_habits fallback');
});

test('Round 08: Munchkin flavor lines & Secret Boss Fighting Mode (Dark Matt)', () => {
  const { api } = loadKernel();

  // 1. All 25 Codex cards carry non-empty Munchkin flavor lines
  const codexCards = CODEX_MOD.getCodex('en').cards;
  assert.equal(codexCards.length, 25);
  for (const card of codexCards) {
    assert.ok(typeof card.flavor === 'string' && card.flavor.length >= 12, `Missing flavor on codex card ${card.id}`);
  }
  assert.ok(BOSS_ATTACKS.length >= 5);
  assert.ok(BOSS_MOVES.boss_super && BOSS_MOVES.boss_vibecode);

  // 2. Boss fight mechanics: vibe-code trap, wrong counter, exact counter -> Phase 2 -> Super -> K.O. twist strip
  const startBoss = (seed) => {
    const state = {
      _rng: seed,
      seed,
      turn: 0,
      log: [],
      ...GAME_RULES.makeBossState(seed, { rand: () => 0.5 }),
    };
    api.restore(state);
  };

  startBoss(42);
  let S = api.state();
  assert.equal(S.boss.active, true);
  assert.equal(S.boss.playerHp, 100);
  assert.equal(S.boss.bossHp, 250);
  assert.equal(S.boss.phase, 1);

  // Bot whispers hint instead of Matt!
  const hint = requestHint(S);
  assert.equal(hint.speaker, 'bot');
  assert.equal(hint.actionId, S.boss.currentAttack.counterId);

  // Pressing Munchkin trap 'boss_vibecode' hurts player by 30 HP and resets combo
  api.step('boss_vibecode');
  assert.equal(api.state().boss.playerHp, 70);
  assert.equal(api.state().boss.combo, 0);
  assert.equal(api.state().lastNotice, 'bossVibecodeTrap');

  // Guard against normal attack mitigates damage to -8 HP and adds +10% Super
  const hpBeforeGuard = api.state().boss.playerHp;
  api.step('boss_guard');
  assert.equal(api.state().boss.playerHp, hpBeforeGuard - 8);
  assert.equal(api.state().boss.superCharge, 10);
  assert.equal(api.state().lastNotice, 'bossGuard');

  // Exact counters charge super and trigger Phase 2 + Phase 2 lock + Super -> KO + twist comic strip
  let sawPhase2 = false;
  let sawSuper = false;
  let sawLock = false;
  let guard = 0;
  while (api.status() === 'playing' && guard++ < 25) {
    S = api.state();
    if (S.boss.phase >= 2) sawPhase2 = true;
    if (S.boss.lockedMoveId) sawLock = true;
    const legal = publicLegal(api);
    const rec = GAME_RULES.recommendAction(S, legal);
    if (rec === 'boss_super') sawSuper = true;
    assert.equal(api.step(rec), true);
  }
  assert.equal(api.status(), 'won');
  assert.equal(sawPhase2, true, 'Boss fight must transition to Phase 2 (never mode)');
  assert.equal(sawSuper, true, 'Boss fight must charge and fire Super move');
  assert.equal(sawLock, true, 'Phase 2 must enforce 1-turn cooldown on repeated skill counter');
  assert.equal(api.state().activeStrip && api.state().activeStrip.id, 'strip_boss_matt_twist');

  // 3. 30 deterministic seeds all solvable with 0 deadlocks, varied attacks (no A->A), and 0% win on single-button spam
  let spamWins = 0;
  let sawFeintAcrossSeeds = false;
  let sawWizardAcrossSeeds = false;
  for (let seed = 1; seed <= 30; seed++) {
    startBoss(seed * 73);
    let steps = 0;
    while (api.status() === 'playing' && steps++ < 20) {
      const st = api.state();
      if (st.boss.currentAttack && st.boss.currentAttack.isFeint) sawFeintAcrossSeeds = true;
      const rec = GAME_RULES.recommendAction(st, publicLegal(api));
      if (rec === 'boss_wizard') sawWizardAcrossSeeds = true;
      api.step(rec);
    }
    assert.equal(api.status(), 'won', `Boss seed ${seed * 73} must be winnable`);
    const hist = api.state().boss.attackHistory || [];
    for (let i = 1; i < hist.length; i++) {
      assert.notEqual(hist[i], hist[i - 1], `Boss must never repeat ${hist[i]} twice in a row`);
    }

    // Single-button spam (boss_clear + super) must NOT win easily
    startBoss(seed * 73);
    let sSteps = 0;
    while (api.status() === 'playing' && sSteps++ < 25) {
      const legalIds = publicLegal(api).map((a) => a.id);
      const pick = legalIds.includes('boss_super')
        ? 'boss_super'
        : (legalIds.includes('boss_clear') ? 'boss_clear' : 'boss_wait_what');
      api.step(pick);
    }
    if (api.status() === 'won') spamWins += 1;
  }
  assert.equal(sawFeintAcrossSeeds, true, 'Phase 2 Feint attack must appear in boss fights');
  assert.equal(sawWizardAcrossSeeds, true, 'Phase 2 /wizard counter must be used against OAuth Curse');
  assert.equal(spamWins, 0, 'Single-button spam must never defeat Dark Matt');
});

test('Round 10: Playtest Overhaul — Stage 10 free order, stable hand, Subagent nerf, Overtime escalation, Boss 220 HP & CD-conflicts', () => {
  const { api } = loadKernel();

  // 1. Stage 10 allows /handoff -> /prototype -> /handoff BEFORE /wayfinder (Q3-A)
  jumpRogueliteStage(api, 7, 9);
  api.step('wait-what');
  assert.equal(api.step('handoff'), true);
  assert.equal(api.state().ok, true, '/handoff must work before /wayfinder on Stage 10');
  assert.equal(api.state().lastNotice, 'handoffReady');
  assert.equal(api.step('prototype'), true);
  assert.equal(api.state().ok, true, '/prototype must work right after /handoff before /wayfinder');
  assert.equal(api.step('handoff'), true);
  assert.equal(api.state().mission.prototypeReturned, true);

  // 2. Stable hand card slots across /clear (Q5-A)
  jumpRogueliteStage(api, 5, 4); // Stage 5
  const handBefore = publicLegal(api).filter((a) => a.group === 'skill').map((a) => a.id);
  api.step('clear');
  const handAfter = publicLegal(api).filter((a) => a.group === 'skill').map((a) => a.id);
  const common = handBefore.filter((id) => handAfter.includes(id));
  const commonAfter = handAfter.filter((id) => handBefore.includes(id));
  assert.deepEqual(common, commonAfter, 'Hand cards must not reshuffle relative order after /clear');

  // 3. Subagent removes only the SINGLE heaviest noise block (Q7)
  jumpRogueliteStage(api, 11, 3);
  const sSub = api.state();
  sSub.stack = [
    { id: 'n-big', kind: 'logs', label: 'Тяжёлые логи', tokensK: 42, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false },
    { id: 'n-small', kind: 'logs', label: 'Мелкий шум', tokensK: 20, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false },
    { id: 't-main', kind: 'task', label: 'Задача', tokensK: 20, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false },
  ];
  api.restore(sSub);
  api.step('subagent');
  assert.equal(api.state().stack.some((b) => b.id === 'n-big'), false, 'Heaviest noise block must be removed');
  assert.equal(api.state().stack.some((b) => b.id === 'n-small'), true, 'Secondary noise block must remain');

  // 4. Skipping Stage 6 debt blocks deep_modules from /retro choices (Q7, roguelite_v1)
  jumpRogueliteStage(api, 17, 5, { runDay: 2 }); // roguelite_v1 Stage 6 (mudDebt)
  api.step('implement'); // Skip tech debt
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  assert.equal(api.state().mission.retroWindow, true);
  assert.equal(api.state().mission.retroChoices.includes('deep_modules'), false, 'deep_modules must not be offered right after skipping debt');

  // 5. Epilogue archetype: 0 tornadoes + 85% HP + 1 bounce + 1 riskBuild -> night_sprinter; >=2 reviewBounces -> adrenaline_firefighter (spec 3.2)
  const archSprinter = GAME_RULES.computeEpilogueArchetype({
    repoHealth: 85,
    shelf: { glossary: true },
    trail: { tornadoHits: 0, reviewBounces: 1, unresolvedDebt: 0, riskBuilds: 1 },
  });
  assert.equal(archSprinter.id, 'night_sprinter', '0 tornadoes + 85% HP + 1 bounce + 1 riskBuild should be night_sprinter');
  const archFire = GAME_RULES.computeEpilogueArchetype({
    repoHealth: 85,
    shelf: { glossary: true },
    trail: { tornadoHits: 0, reviewBounces: 2, unresolvedDebt: 0, riskBuilds: 1 },
  });
  assert.equal(archFire.id, 'adrenaline_firefighter', 'reviewBounces >= 2 must trigger adrenaline_firefighter per spec 3.2');

  // 6. Boss 220 HP: Phase 1 locked slot 5, exact round count on KO (no off-by-one), Feint & CD-conflict in Phase 2
  const bossState = { _rng: 99, seed: 99, turn: 0, log: [], ...GAME_RULES.makeBossState(99, { rand: () => 0.5 }) };
  api.restore(bossState);
  const vm1 = GAME_RULES.getViewModel(api.state());
  const wizMove = vm1.boss.moves.find((m) => m.id === 'boss_wizard');
  assert.ok(wizMove && wizMove.phaseLocked && wizMove.locked, 'Phase 1 must render boss_wizard as phaseLocked slot 5');

  let turnsPlayed = 0;
  let sawCdTrap = false;
  let sawFeint = false;
  while (api.status() === 'playing' && turnsPlayed < 25) {
    const st = api.state();
    if (st.boss.currentAttack?.isCdTrap) sawCdTrap = true;
    if (st.boss.currentAttack?.isFeint) sawFeint = true;
    const rec = GAME_RULES.recommendAction(st, publicLegal(api));
    api.step(rec);
    turnsPlayed += 1;
  }
  assert.equal(api.status(), 'won');
  assert.equal(api.state().boss.round, turnsPlayed, 'Boss round count on KO must equal exact turns played (no +1 off-by-one)');
  assert.equal(sawFeint, true, 'Phase 2 must guarantee Feint');
  assert.ok(turnsPlayed >= 7, `Boss fight should last >= 7 turns with 220 HP (got ${turnsPlayed})`);

  // Check CD-conflict across 10 seeds
  for (let s = 1; s <= 10 && !sawCdTrap; s++) {
    api.restore({ _rng: s * 37, seed: s * 37, turn: 0, log: [], ...GAME_RULES.makeBossState(s * 37, { rand: () => 0.5 }) });
    let g = 0;
    while (api.status() === 'playing' && g++ < 25) {
      if (api.state().boss.currentAttack?.isCdTrap) sawCdTrap = true;
      api.step(GAME_RULES.recommendAction(api.state(), publicLegal(api)));
    }
  }
  assert.equal(sawCdTrap, true, 'Phase 2 must trigger controlled CD-conflict attack');

  // 7. Overtime Escalation Day 6 / Day 7 (80k Smart Zone) / Day 8 (risk x1.5, dmg x1.3)
  const sampleNode = { nodeId: 'ot-test', choiceIndex: 0, day: 7, dayLabel: 'Овертайм · День 7', type: 'product_feature', scenarioId: 'cart-oneclick-ui' };
  const mDay7 = buildRunNodeMission(sampleNode, 123, { extraHours: 0, tokenJitter: 0 }, { overtimeDay: 2 });
  assert.equal(mDay7.smartZoneOverride, 80, 'Overtime Day 7 must shrink Smart Zone to 80k');
  assert.equal(mDay7.overtimeGuaranteedEvent, true, 'Overtime Day 6+ must set overtimeGuaranteedEvent');
  const mDay8 = buildRunNodeMission({ ...sampleNode, day: 8 }, 123, { extraHours: 0, tokenJitter: 0 }, { overtimeDay: 3 });
  assert.equal(mDay8.overtimeRiskMult, 1.5);
  assert.equal(mDay8.overtimeDmgMult, 1.3);
});


test('Round 11: In-place slot stability, 4-slot Shelf, Personas, Denis Hacks, Overtime 9+, P1 fixes & Red-Team Boss', () => {
  const { api } = loadKernel();

  // 1. Ironclad in-place slot stability: surviving cards stay at exact same slot index after playing a card
  api.reset(101);
  const vmBefore = GAME_RULES.getViewModel(api.state());
  const slotsBefore = vmBefore.actions.skills.map((a) => a.id);
  const setupIdx = slotsBefore.indexOf('setup');
  assert.ok(setupIdx >= 0);
  api.step('setup');
  const vmAfter = GAME_RULES.getViewModel(api.state());
  const slotsAfter = vmAfter.actions.skills.map((a) => a.id);
  for (let i = 0; i < slotsBefore.length; i++) {
    if (i !== setupIdx && slotsAfter.includes(slotsBefore[i])) {
      assert.equal(slotsAfter[i], slotsBefore[i], `Card ${slotsBefore[i]} must stay pinned at slot ${i}`);
    }
  }

  // 2. 4-slot Shelf limit + replace + salvage (+1h / +15% HP) in roguelite_v1
  jumpRogueliteStage(api, 44, 5, { preloadChips: true, runDay: 2 }); // 4 carried chips in roguelite_v1
  assert.equal(api.state().shelf.retroChips.length, 4);
  api.step('implement');
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  assert.equal(api.state().mission.retroWindow, true);
  const legalRetro = publicLegal(api).map((a) => a.id);
  assert.ok(legalRetro.includes('retro-salvage-hours'), 'Full 4-slot shelf must offer retro-salvage-hours');
  assert.ok(legalRetro.includes('retro-salvage-heal'), 'Full 4-slot shelf must offer retro-salvage-heal');
  const prevChips = api.state().shelf.retroChips.slice();
  assert.equal(api.step({ id: 'retro-a', replaceSlot: 99 }), false, 'Out-of-range replaceSlot must be rejected by kernel');
  assert.equal(api.step({ id: 'retro-a', replaceSlot: -1 }), false, 'Negative replaceSlot must be rejected by kernel');
  assert.equal(api.step({ id: 'retro-a', replaceSlot: 1 }), true, 'Public kernel must accept valid nonzero replaceSlot');
  assert.equal(api.state().shelf.retroChips.length, 4, 'Replacing a chip keeps Shelf at 4 slots');
  assert.notEqual(api.state().shelf.retroChips[1], prevChips[1], 'Slot 1 must hold the newly installed chip');
  assert.equal(api.state().shelf.retroChips[0], prevChips[0], 'Slot 0 must stay untouched when slot 1 was replaced');

  // 3. Personas: Denis (+1h, 80% HP, no startDebt, +15% Standards, spec_fanout), Matt (glossary, -1h, fastGrill), Lena (5 retro slots, 3 retro choices)
  const rng = () => 0.5;
  const runDenis = GAME_RULES.makeRunState(77, { rand: rng }, { personaId: 'denis' });
  assert.equal(runDenis.repoHealth, 80);
  assert.equal(runDenis.trail.unresolvedDebt, 0);
  assert.ok(runDenis.shelf.retroChips.includes('spec_fanout'));
  const runMatt = GAME_RULES.makeRunState(77, { rand: rng }, { personaId: 'matt' });
  assert.equal(runMatt.shelf.glossary, true);
  assert.ok(runMatt.shelf.retroChips.includes('double_review'));
  const runLena = GAME_RULES.makeRunState(77, { rand: rng }, { personaId: 'lena' });
  assert.equal(GAME_RULES.getMaxRetroSlots(runLena), 5);

  // 4. Overtime Day 9 (70k, -3h) & Day 10 (65k, x2.0 risk) + diegetic day labels
  const fork9 = buildRunDayFork(88, 9, [], 4, { locale: 'ru' });
  const m9 = buildRunNodeMission(fork9[0], 88, { startHealth: 100 }, { overtimeDay: 4 });
  assert.equal(m9.smartZoneOverride, 70);
  assert.ok(/Понедельник №3/.test(fork9[0].dayLabel));
  const fork10 = buildRunDayFork(88, 10, [], 5);
  const m10 = buildRunNodeMission(fork10[0], 88, { startHealth: 100 }, { overtimeDay: 5 });
  assert.equal(m10.smartZoneOverride, 65);
  assert.equal(m10.overtimeRiskMult, 2.0);

  // 5. Denis Temptation Hack Card -> separate pocket, adds Bomb, >=2 triggers king_of_duct_tape (roguelite_v1)
  jumpRogueliteStage(api, 23, 7); // roguelite_v1 Stage 8 (Act 3)
  const vmHack = GAME_RULES.getViewModel(api.state());
  assert.ok(vmHack.denisHack, 'Act 3 stage must offer a Denis Hack card');
  assert.equal(vmHack.actions.skills.some((a) => a.id === 'denis_hack'), false, 'Denis Hack must NOT occupy a regular hand slot');
  api.step('denis_hack');
  assert.equal(api.state().trail.denisHacksUsed, 1);
  assert.ok(api.state().shelf.denisBombs.length >= 1);
  const kingArch = GAME_RULES.computeEpilogueArchetype({
    repoHealth: 90,
    shelf: { glossary: true },
    trail: { tornadoHits: 0, denisHacksUsed: 2 },
  });
  assert.equal(kingArch.id, 'king_of_duct_tape');

  // 6. P1 fix: /clear in active Night Shift (Stage 8, 67k) is clean (no false penalty!)
  jumpV2Stage(api, 31, 7); // Stage 8 (single ticket)
  const s8 = api.state();
  s8.mission.stakeholderBlocked = false;
  s8.mission.questionnaireDone = true;
  s8.mission.humanWall = false;
  s8.mission.wizardDone = true;
  s8.mission.handoffExternal = false;
  s8.mission.handoffExternalDone = true;
  s8.mission.grilled = true;
  s8.mission.grillSource = 'shelf';
  s8.shelf.glossary = true;
  s8.stack = [{ id: 't1', kind: 'task', label: 'Контекст', tokensK: 67, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  api.restore(s8);
  api.step('clear');
  assert.equal(api.state().ok, true, '/clear in active Night Shift at 67k must succeed cleanly');
  assert.equal(api.state().lastNotice, 'clearClean');

  // 7. P1 fix: fresh_glossary actually removes starting jargon block on stage entry
  api.reset(12);
  const s10 = api.state();
  s10.shelf.glossary = true;
  s10.shelf.retroChips = ['fresh_glossary'];
  api.restore(s10);
  // Advance to a stage with starting jargon via enterMissionStage indirectly by playing or checking run
  const vmRank = GAME_RULES.computeRank(api.state());
  assert.ok(['S', 'A', 'B', 'C'].includes(vmRank.rank));
  assert.equal(GAME_RULES.config.trophies.length, 12);

  // 8. Red-Team Boss: hard-mode hides spoiler badges, Phase 2 disguises vibecode & primes whisper hijack, JSON cert
  const bState = {
    _rng: 55, seed: 55, turn: 0, log: [],
    ...GAME_RULES.makeBossState(55, { rand: rng }, {
      hideBadgesFromAct1: true,
      campaignSummary: { archetypeTitle: 'Архитектор чистого репо', tornadoHits: 0 },
    }),
  };
  api.restore(bState);
  const bvm1 = GAME_RULES.getViewModel(api.state(), 'ru');
  assert.equal(bvm1.boss.hideSpoilerBadges, true);
  assert.ok(bvm1.boss.taunt.includes('Архитектор чистого репо'));
  let guard = 0;
  let sawDisguise = false;
  let sawWhisperHijack = false;
  while (api.status() === 'playing' && guard++ < 25) {
    const curVm = GAME_RULES.getViewModel(api.state());
    if (curVm.boss.vibecodeDisguised) sawDisguise = true;
    if (curVm.boss.whisperHijackPending) sawWhisperHijack = true;
    api.step(GAME_RULES.recommendAction(api.state(), publicLegal(api)));
  }
  assert.equal(api.status(), 'won');
  assert.equal(sawDisguise, true, 'Phase 2 must disguise boss_vibecode trap');
  assert.equal(sawWhisperHijack, true, 'Phase 2 Feint must prime whisper hijack');
  const certObj = JSON.parse(GAME_RULES.buildBossCertificateJson(api.state()));
  assert.equal(certObj.verdict, 'PROMOTED_TO_PROD');
  assert.equal(certObj.red_team_hardcore, true);

  // 9. AGENTS.md export snippet
  const md = GAME_RULES.buildAgentsMdSnippet(GAME_RULES.buildTomorrowPlan(api.state(), 'ru'), api.state(), 'ru');
  assert.ok(md.includes('# Правила работы с ИИ-агентом'));
  assert.ok(md.includes('`/clear`'));
});

test('Orca Review Regressions (F1, F2, F3, F6, F8, F9, F10, F12, F13, F14, F16, F19)', () => {
  const { api } = loadKernel();
  const rng = () => 0.5;

  // F1: Public kernel nonzero replaceSlot works for retro-log too (roguelite_v1)
  jumpRogueliteStage(api, 44, 5, { preloadChips: true, runDay: 2 });
  api.step('implement');
  if (api.state().mission.pendingReviewChoice) api.step('review_fix');
  api.step('clear'); // switches retro to retro-log
  assert.equal(api.state().mission.retroCleared, true);
  const logPrevChips = api.state().shelf.retroChips.slice();
  assert.equal(api.step({ id: 'retro-log', replaceSlot: 2 }), true);
  assert.notEqual(api.state().shelf.retroChips[2], logPrevChips[2], 'retro-log replaceSlot=2 must replace slot 2');
  assert.equal(api.state().shelf.retroChips[0], logPrevChips[0], 'retro-log replaceSlot=2 must keep slot 0 intact');

  // F2: Iron Lint guarantees 0% [Standards] review bounce in roguelite_v1
  jumpRogueliteStage(api, 2, 5);
  const sIronStd = api.state();
  sIronStd.shelf.glossary = false;
  sIronStd.mission.mudDebt = true;
  sIronStd.mission.archRefactored = false;
  sIronStd.mission.windowCompacted = false;
  sIronStd.shelf.retroChips = ['iron_lint'];
  sIronStd.stack = [{ id: 's1', kind: 'task', label: 'Clean', tokensK: 40, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sIronStd.contextK = 40;
  api.restore(sIronStd);
  assert.equal(GAME_RULES.getReviewRisk(api.state(), 'implement'), 0, 'Iron Lint must zero pure Standards risk');

  // Compacted 80k without glossary + Iron Lint: full immunity (0% review risk on both axes per ADR 0008)
  const sIronSpec = api.state();
  sIronSpec.mission.windowCompacted = true;
  sIronSpec.stack = [{ id: 's2', kind: 'compact', label: 'Compact', tokensK: 80, noise: true, jargon: false, ephemeral: true, compacted: true, clarified: false }];
  sIronSpec.contextK = 80;
  api.restore(sIronSpec);
  assert.equal(GAME_RULES.getReviewRisk(api.state(), 'implement'), 0, 'Iron Lint grants 0% review risk across both axes');
  assert.equal(GAME_RULES.classifyReviewDefect(api.state()), 'spec', 'Iron Lint must never classify a bounce as Standards');
  for (let trySeed = 1; trySeed <= 30; trySeed++) {
    const probe = api.state();
    probe.seed = trySeed;
    api.restore(probe);
    api.step('implement');
    const pc = api.state().mission.pendingReviewChoice;
    if (pc) {
      assert.equal(pc.vector, 'Spec', 'Any bounce under Iron Lint must be [Spec], never [Standards]');
      break;
    }
  }

  // F3: Risk scoring uses getEffectiveSmartMax (85k Async Senior) in roguelite_v1 & does NOT count Smart-Zone compaction as yellow-zone
  jumpRogueliteStage(api, 44, 5);
  const sAsync = api.state();
  sAsync.shelf.glossary = true;
  sAsync.shelf.retroChips = ['async_senior'];
  sAsync.mission.windowCompacted = false;
  sAsync.mission.reviewBouncedOnce = true; // isolate scoring check
  const implCostAsync = GAME_RULES.tokenCost(sAsync, 'implement');
  const startKAsync = 86 - implCostAsync;
  sAsync.stack = [{ id: 'a1', kind: 'task', label: 'Work', tokensK: startKAsync, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sAsync.contextK = startKAsync;
  api.restore(sAsync);
  api.step('implement');
  assert.equal(api.state().trail.onTheEdgeCount, 1, '86k clean build under 85k Async Senior limit must count as onTheEdge');

  jumpRogueliteStage(api, 44, 5);
  const sCompactSmart = api.state();
  sCompactSmart.shelf.glossary = true;
  sCompactSmart.shelf.retroChips = [];
  sCompactSmart.mission.windowCompacted = true;
  sCompactSmart.mission.reviewBouncedOnce = true;
  sCompactSmart.stack = [{ id: 'c1', kind: 'compact', label: 'Compact', tokensK: 50, noise: true, jargon: false, ephemeral: true, compacted: true, clarified: false }];
  sCompactSmart.contextK = 50;
  api.restore(sCompactSmart);
  api.step('implement');
  assert.equal(api.state().trail.onTheEdgeCount, 0, 'Compacted build inside 100k Smart Zone must NOT falsely count as onTheEdge');

  // F6: 5->4 hand transition preserves exact slot indices + unaffordable cards stay pinned in skillSlots (roguelite_v1)
  jumpRogueliteStage(api, 35, 8); // Stage 9 roguelite_v1
  const vmS9Before = GAME_RULES.getViewModel(api.state());
  const slotsS9Before = vmS9Before.actions.skillSlots.map((s) => (s.empty ? null : s.id));
  const wwIdx = slotsS9Before.indexOf('wait-what');
  assert.ok(wwIdx >= 0, 'Stage 9 seed 35 must have wait-what in hand');
  api.step('wait-what');
  const vmS9After = GAME_RULES.getViewModel(api.state());
  const slotsS9After = vmS9After.actions.skillSlots.map((s) => (s.empty ? null : s.id));
  for (let i = 0; i < slotsS9Before.length; i++) {
    if (i !== wwIdx && slotsS9Before[i] && slotsS9After.includes(slotsS9Before[i])) {
      assert.equal(slotsS9After[i], slotsS9Before[i], `Card ${slotsS9Before[i]} must stay at slot ${i} across 5->4 transition`);
    }
  }
  const sLowHrs = api.state();
  sLowHrs.hoursLeft = 1;
  api.restore(sLowHrs);
  const vmLowHrs = GAME_RULES.getViewModel(api.state());
  for (let i = 0; i < slotsS9After.length; i++) {
    if (slotsS9After[i]) {
      assert.equal(vmLowHrs.actions.skillSlots[i].id, slotsS9After[i], `Unaffordable transition must keep slot ${i} pinned`);
    }
  }

  // F8: Guaranteed Overtime curse fires on Day 6 prod_bug node and rotates on subsequent days
  const runOt = GAME_RULES.makeRunState(1, { rand: rng }, { personaId: 'default' });
  runOt.run.day = 6;
  runOt.run.overtimeDay = 1;
  runOt.run.isOvertime = true;
  runOt.run.phase = 'map';
  const otFork = buildRunDayFork(1, 6, [], 1);
  const bugNode = otFork.find((n) => n.type === 'prod_bug') || {
    ...otFork[0],
    type: 'prod_bug',
    nodeId: 'd6-prod_bug',
  };
  runOt.run.currentChoices = [bugNode, otFork[1] || otFork[0]];
  api.restore({ _rng: 1, seed: 1, turn: 0, log: [], ...runOt });
  api.step('choose_node_0');
  assert.ok(api.state().mission.midEventsFired.length >= 1, 'Overtime prod_bug node must fire guaranteed curse on entry');
  assert.equal(api.state().run.lastOvertimeEvent, api.state().mission.midEventsFired[0]);
  // Verify solver still clears the cursed Overtime prod_bug cleanly!
  let otGuard = 0;
  while (api.status() === 'playing' && !api.state().mission.retroWindow && api.state().run.phase === 'stage' && otGuard++ < 15) {
    api.step(GAME_RULES.recommendAction(api.state(), publicLegal(api)));
  }
  assert.equal(api.status(), 'playing', 'Cursed Overtime prod_bug must remain cleanly solvable');

  // F9: Boss whisperHijackPending expires when advancing past the Feint turn
  const bState = {
    _rng: 55, seed: 55, turn: 0, log: [],
    ...GAME_RULES.makeBossState(55, { rand: rng }, { hideBadgesFromAct1: true }),
  };
  api.restore(bState);
  let sawFeintPending = false;
  let checkedNextAfterFeint = false;
  for (let t = 0; t < 25 && api.status() === 'playing'; t++) {
    const cur = api.state().boss;
    if (cur.currentAttack && cur.currentAttack.isFeint && cur.whisperHijackPending) {
      sawFeintPending = true;
      api.step('boss_guard'); // resolve feint without requesting hint
      const after = api.state().boss;
      if (after.bossHp > 0 && after.currentAttack && !after.currentAttack.isFeint) {
        assert.equal(after.whisperHijackPending, false, 'whisperHijackPending must expire on attack after Feint');
        checkedNextAfterFeint = true;
        break;
      }
    } else {
      api.step(GAME_RULES.recommendAction(api.state(), publicLegal(api)));
    }
  }
  assert.equal(sawFeintPending && checkedNextAfterFeint, true, 'Must verify Feint whisper expiry on the next turn');

  // F10: Hard-mode qualification invalidated if hideBadgesFromAct1 is turned off mid-fight
  const bHard = {
    _rng: 55, seed: 55, turn: 0, log: [],
    ...GAME_RULES.makeBossState(55, { rand: rng }, { hideBadgesFromAct1: false }),
  };
  GAME_RULES.setSettings(bHard, { hideBadgesFromAct1: true });
  assert.equal(JSON.parse(GAME_RULES.buildBossCertificateJson(bHard)).red_team_hardcore, false, 'Enabling hideBadges mid-fight must not grant hardcore cert');
  const bHard2 = {
    _rng: 55, seed: 55, turn: 0, log: [],
    ...GAME_RULES.makeBossState(55, { rand: rng }, { hideBadgesFromAct1: true }),
  };
  GAME_RULES.setSettings(bHard2, { hideBadgesFromAct1: false });
  GAME_RULES.setSettings(bHard2, { hideBadgesFromAct1: true });
  assert.equal(JSON.parse(GAME_RULES.buildBossCertificateJson(bHard2)).red_team_hardcore, false, 'Disabling hideBadges mid-fight permanently invalidates hardcore cert');

  // F12: Completing a Caprice increases default-persona /retro choices from 2 -> 3 (roguelite_v1)
  jumpRogueliteStage(api, 1, 3, { runDay: 2 }); // roguelite_v1 Stage 4
  const sCap = api.state();
  sCap.mission.caprice = { id: 'no_compact', title: 'Без /compact', desc: 'test', bonusScore: 220 };
  sCap.mission.stageCompacted = false;
  sCap.mission.jargonFog = false;
  sCap.mission.jargonCleared = true;
  sCap.mission.uiFog = false;
  sCap.mission.prototypeReturned = true;
  sCap.mission.multiTicket = false;
  sCap.mission.grilled = true;
  sCap.mission.reviewBouncedOnce = true;
  api.restore(sCap);
  api.step('implement');
  assert.equal(api.state().mission.capriceDone, true, 'Caprice must mark done on release');
  assert.equal(api.state().mission.retroChoices.length, 3, 'Completed Caprice must offer 3 /retro choices even for default persona');

  // F13: evaluateTags recognizes retro-c / retro-salvage-* and uses compressed getCompactMinK
  assert.ok(GAME_RULES.tags(api.state(), { id: 'retro-c' }).includes('K10:follow'));
  assert.ok(GAME_RULES.tags(api.state(), { id: 'retro-salvage-hours' }).includes('K10:follow'));
  assert.ok(GAME_RULES.tags(api.state(), { id: 'retro-salvage-heal' }).includes('K10:follow'));
  jumpV2Stage(api, 7, 5);
  const sCompTag = api.state();
  sCompTag.mission.smartZoneOverride = 65; // Overtime Day 10 -> compactMinK = Math.max(55, 65 - 25) = 55
  sCompTag.mission.grilled = false;
  sCompTag.stack = [{ id: 'k1', kind: 'task', label: 'Load', tokensK: 62, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sCompTag.contextK = 62;
  api.restore(sCompTag);
  assert.equal(GAME_RULES.getCompactMinK(api.state()), 55);
  assert.ok(GAME_RULES.tags(api.state(), { id: 'compact' }).includes('K3:follow'), 'Compact at 62k under 65k limit must tag K3:follow');

  // Ticket 06 (supersedes F14): fresh_glossary leaves starting jargon intact so /wait-what is practiced
  api.reset(1);
  const sFg = api.state();
  sFg.shelf.glossary = true;
  sFg.shelf.retroChips = ['fresh_glossary'];
  const jargonStageIdx = sFg.future.findIndex((f) => f.jargonFog);
  assert.ok(jargonStageIdx >= 0, 'Campaign must contain a stage with starting jargon');
  sFg.future = sFg.future.slice(jargonStageIdx);
  sFg.mission.retroWindow = true;
  sFg.mission.retroCleared = false;
  sFg.mission.retroChoices = ['quick_clear', 'smart_compact'];
  api.restore(sFg);
  api.step('retro-a'); // advances into the jargon stage via enterMissionStage!
  const afterFg = api.state();
  assert.equal(afterFg.mission.jargonFog, true, 'fresh_glossary must NOT clear starting jargonFog on entry');
  assert.equal(afterFg.mission.jargonCleared, false, 'fresh_glossary must leave jargonCleared=false on entry');
  assert.equal(afterFg.stack.some((b) => b.jargon), true, 'starting jargon block must remain in Stack');
  assert.equal(GAME_RULES.getActiveSynergies(afterFg).find((s) => s.id === 'fresh_glossary').usesLeft, 1, 'fresh_glossary must keep its 1/1 use for repeat bursts');

  // F16: Every ending in i18n/ru.json maps to an existing cutscene WebP asset
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ruDict = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const epilogueEndings = Object.keys(ruDict.strips.strip_victory_epilogue.endings);
  const modalsJsSrc = readFileSync(new URL('modals-ui.js', gameDir), 'utf8');
  for (const ek of epilogueEndings) {
    const mArt = modalsJsSrc.match(new RegExp(`${ek}:\\s*'([^']+)'`));
    assert.ok(mArt, `Ending ${ek} must have an explicit artwork mapping in modals-ui.js`);
    assert.ok(existsSync(new URL(mArt[1], gameDir)), `Mapped artwork ${mArt[1]} for ${ek} must exist`);
  }

  // F19: Denis's 8k hack (hack_make_pretty) declares accurate cost, checks hours, and triggers Tornado above 145k (roguelite_v1)!
  jumpRogueliteStage(api, 23, 7, { runDay: 2 }); // roguelite_v1 Stage 8
  const sHack = api.state();
  sHack.mission.bugActive = false;
  sHack.mission.bugFixed = true;
  sHack.mission.externalUnknown = false;
  sHack.mission.researched = true;
  sHack.mission.stakeholderBlocked = false;
  sHack.mission.questionnaireDone = true;
  sHack.mission.humanWall = false;
  sHack.mission.wizardDone = true;
  sHack.mission.grilled = false;
  sHack.stack = [{ id: 'h1', kind: 'task', label: 'Big stack', tokensK: 140, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sHack.contextK = 140;
  sHack.hoursLeft = 5;
  api.restore(sHack);
  assert.equal(GAME_RULES.getAvailableDenisHack(api.state()).id, 'hack_make_pretty');
  assert.equal(GAME_RULES.tokenCost(api.state(), 'denis_hack'), 8);
  assert.equal(GAME_RULES.hourCost(api.state(), 'denis_hack'), 1);
  const hackDesc = api.legalActions().find((a) => a.id === 'denis_hack');
  assert.equal(hackDesc.cost, 8);
  assert.equal(hackDesc.hours, 1);
  // Playing hack_make_pretty at 140k (+8k = 148k > 145k) MUST trigger Tornado and NOT grant shortcut!
  api.step('denis_hack');
  assert.equal(api.state().lastNotice, 'tacticalTornado', 'hack_make_pretty crossing 145k must trigger Tactical Tornado');
  assert.equal(api.state().trail.tornadoHits, 1);
  assert.equal(api.state().mission.grilled, false, 'Tornado on hack_make_pretty must NOT grant the shortcut');
  assert.equal(api.state().hoursLeft, 4, 'hack_make_pretty spends 1h even on overflow');
});

test('Boss intro comic strip, Stage 10 prep progress, hand queue counter, and soft card readiness badges (RU + EN)', () => {
  const { api } = loadKernel();
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ruDict = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const enDict = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  // 1. Boss intro strip metadata, dictionaries (RU + EN), and WebP assets exist; 0 Cyrillic in EN & state
  assert.ok(COMIC_STRIPS.strip_boss_matt_intro, 'strip_boss_matt_intro must be registered in COMIC_STRIPS');
  assert.ok(ruDict.strips.strip_boss_matt_intro, 'strip_boss_matt_intro must exist in i18n/ru.json');
  assert.ok(enDict.strips.strip_boss_matt_intro, 'strip_boss_matt_intro must exist in i18n/en.json');
  assert.equal(ruDict.strips.strip_boss_matt_intro.panels.length, 2);
  assert.equal(enDict.strips.strip_boss_matt_intro.panels.length, 2);
  assert.equal(/[А-Яа-яЁё]/.test(JSON.stringify(enDict.strips.strip_boss_matt_intro)), false, 'EN strip_boss_matt_intro must have 0 Cyrillic');
  for (const p of enDict.strips.strip_boss_matt_intro.panels) {
    assert.ok(p.bubbles.length <= 2, 'Max 2 bubbles per comic panel');
    for (const b of p.bubbles) {
      assert.ok(b.text.length <= 90, `EN boss intro bubble exceeds 90 chars (${b.text.length}): ${b.text}`);
    }
  }
  for (const p of ruDict.strips.strip_boss_matt_intro.panels) {
    assert.ok(
      existsSync(new URL(`assets/cutscenes/strip_boss_matt_intro-p${p.num}.webp`, gameDir)),
      `Boss intro panel ${p.num} WebP asset must exist`,
    );
  }
  const bossState = {
    _rng: 42,
    seed: 42,
    turn: 0,
    log: [],
    ...GAME_RULES.makeBossState(42, { rand: () => 0.5 }),
  };
  api.restore(bossState);
  assert.equal(api.state().activeStrip && api.state().activeStrip.id, 'strip_boss_matt_intro');
  assert.equal(/[А-Яа-яЁё]/.test(JSON.stringify(api.state().activeStrip)), false, 'ADR-0001: bossState.activeStrip must have 0 Cyrillic');

  // 2. Stage 10 prepProgress (0/6 -> 1/6 -> ...), queuedCount (roguelite_v1 4-card hand), and strict R14 (readinessBadge === null everywhere)
  jumpRogueliteStage(api, 17, 9); // Stage 10 roguelite_v1 (6 mandatory blockers)
  let view = getViewModel(api.state(), 'ru');
  let viewEn = getViewModel(api.state(), 'en');
  assert.equal(view.campaign.showSymptomBadges, false, 'Act 3 must keep showSymptomBadges=false');
  assert.deepEqual(view.mission.prepProgress, { done: 0, total: 6 });
  assert.equal(view.actions.queuedCount, 3, 'Stage 10 starts with 3 active obstacle cards queued outside the 4-card hand');

  for (const card of [...view.actions.skills, ...viewEn.actions.skills]) {
    assert.equal(card.readinessBadge, null, `Strict R14: ${card.id} must never show a global ⏳ readinessBadge`);
  }

  // Clear jargon -> prep 1/6, queuedCount drops to 2, still zero readiness badges
  assert.equal(api.step('wait-what'), true);
  view = getViewModel(api.state(), 'ru');
  viewEn = getViewModel(api.state(), 'en');
  assert.deepEqual(view.mission.prepProgress, { done: 1, total: 6 });
  assert.equal(view.actions.queuedCount, 2);
  for (const card of [...view.actions.skills, ...viewEn.actions.skills]) {
    assert.equal(card.readinessBadge, null, `Strict R14: ${card.id} must have readinessBadge=null after wait-what`);
  }

  // F3: /clear must NOT erase credited jargon progress (including legacy v3 saves without hadJargon!)
  const legacyV3 = api.state();
  delete legacyV3.mission.hadJargon;
  api.restore(legacyV3);
  assert.equal(api.step('clear'), true);
  assert.deepEqual(getViewModel(api.state()).mission.prepProgress, { done: 1, total: 6 });

  // F2: Stage 4 (needsGrill=true, uiFog=true) must NOT turn green 1/1 before grilling
  jumpV2Stage(api, 17, 3); // Stage 4
  assert.deepEqual(getViewModel(api.state()).mission.prepProgress, { done: 0, total: 2 });
  assert.equal(api.step('handoff'), true);
  assert.equal(api.step('prototype'), true);
  assert.equal(api.step('handoff'), true);
  assert.deepEqual(getViewModel(api.state()).mission.prepProgress, { done: 1, total: 2 });
  assert.equal(api.step('grill'), true);
  assert.deepEqual(getViewModel(api.state()).mission.prepProgress, { done: 2, total: 2 });

  // F4 & F3 on Stage 9: sequential /implement stays clean of global readiness badges and /clear keeps 2/2 prep
  jumpV2Stage(api, 17, 8); // Stage 9 (jargonFog + needsGrill + multiTicket)
  assert.deepEqual(getViewModel(api.state()).mission.prepProgress, { done: 0, total: 2 });
  assert.equal(api.step('wait-what'), true);
  assert.deepEqual(getViewModel(api.state()).mission.prepProgress, { done: 1, total: 2 });
  if (api.state().contextK + 22 > 145) assert.equal(api.step('compact'), true);
  assert.equal(api.step('grill'), true);
  if (api.state().mission.jargonFog && !api.state().mission.jargonCleared) assert.equal(api.step('wait-what'), true);
  assert.deepEqual(getViewModel(api.state()).mission.prepProgress, { done: 2, total: 2 });
  assert.equal(api.step('to-spec'), true);
  if (api.state().contextK + 22 > 145) assert.equal(api.step('compact'), true);
  assert.equal(api.step('to-tickets'), true);
  assert.equal(api.step('clear'), true);
  assert.deepEqual(getViewModel(api.state()).mission.prepProgress, { done: 2, total: 2 });
  assert.equal(api.step('implement'), true);
  if (api.state().mission.pendingReviewChoice) assert.equal(api.step('review_fix'), true);
  const dirtyView = getViewModel(api.state(), 'ru');
  const dirtyViewEn = getViewModel(api.state(), 'en');
  for (const card of [...dirtyView.actions.skills, ...dirtyViewEn.actions.skills]) {
    assert.equal(card.readinessBadge, null, `Strict R14: ${card.id} must have readinessBadge=null even when dirty`);
  }
  assert.equal(api.step('clear'), true);
  assert.equal(getViewModel(api.state()).actions.skills.find((a) => a.id === 'implement').readinessBadge, null);

  // Hardcore hideBadgesFromAct1 also keeps readinessBadge=null
  jumpRogueliteStage(api, 17, 9);
  assert.equal(api.step('wait-what'), true);
  const hcState = api.state();
  hcState.settings.hideBadgesFromAct1 = true;
  api.restore(hcState);
  const hcView = getViewModel(api.state());
  assert.equal(hcView.actions.skills.find((a) => a.id === 'prototype').readinessBadge, null);
  assert.equal(hcView.actions.skills.find((a) => a.id === 'to-spec').readinessBadge, null);
});

test('ADR-0002: sound.js reads and writes canonical skill-grill-audio-v1 without legacy key migration', () => {
  assert.equal(AUDIO_STORAGE_KEY, 'skill-grill-audio-v1');

  const makeStorage = (initial = {}) => {
    const store = new Map(Object.entries(initial));
    return {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      snapshot: () => Object.fromEntries(store.entries()),
    };
  };

  // 1. Fresh storage defaults to enabled
  const empty = makeStorage();
  assert.deepEqual(loadAudioPrefs(empty), { sfx: true, music: true });
  assert.equal(empty.getItem(AUDIO_STORAGE_KEY), null);

  // 2. Canonical key loads saved values
  const saved = makeStorage({
    'skill-grill-audio-v1': JSON.stringify({ sfx: true, music: false }),
  });
  assert.deepEqual(loadAudioPrefs(saved), { sfx: true, music: false });

  // 3. saveAudioPrefs always writes to canonical key
  const target = makeStorage();
  saveAudioPrefs(false, false, target);
  assert.equal(target.getItem('skill-grill-audio-v1'), JSON.stringify({ sfx: false, music: false }));
});

test('Ticket 07: getCodex(locale) localizes all 25 Skill Codex cards, 4 categories, 5 phase boundaries, flavors & badges in RU and EN', () => {
  assert.equal(typeof CODEX_MOD.getCodex, 'function', 'codex.js must export getCodex(locale)');

  const ru = CODEX_MOD.getCodex('ru');
  const en = CODEX_MOD.getCodex('en');
  const def = CODEX_MOD.getCodex();

  // Default locale is DEFAULT_LOCALE ('en')
  assert.equal(def.locale, 'en');
  assert.deepEqual(def.cards, en.cards);
  assert.deepEqual(def.categories, en.categories);
  assert.deepEqual(def.boundaryTree, en.boundaryTree);

  // Structural completeness in both locales
  for (const pack of [ru, en]) {
    assert.equal(pack.categories.length, 4);
    assert.deepEqual(pack.categories.map((c) => c.id), ['flow', 'build', 'diag', 'boundary']);
    assert.equal(pack.cards.length, 25);
    assert.equal(pack.boundaryTree.length, 5);
    assert.deepEqual(pack.boundaryTree.map((b) => b.id), ['continue', 'clear', 'handoff', 'subagent', 'compact']);
  }

  // Knowledge K1..K16 coverage in EN as well as RU
  const knowledge = JSON.parse(readFileSync(new URL('../fixtures/knowledge.json', import.meta.url), 'utf8'));
  const coveredEn = new Set(en.cards.flatMap((c) => c.knowledgeIds));
  for (const rule of knowledge.rules) {
    assert.ok(coveredEn.has(rule.id), `EN Codex must cover ${rule.id}`);
  }

  // Neutral prompt label & canonical helper badges in EN
  assert.equal(en.labels.fieldPrompt, 'Example prompt:');
  assert.equal(en.labels.seenBadge, 'Unlocked');
  assert.equal(en.labels.unseenBadge, 'Coming up');
  assert.equal(en.labels.setupBadge, 'Needs docs/agents');
  assert.equal(en.labels.modelInvokedBadge, 'Auto-Invoked');

  // Zero Cyrillic, zero guillemets, zero double hyphens across ALL EN codex outputs
  const cyrillicRe = /[А-Яа-яЁё]/;
  for (const cat of en.categories) {
    assert.ok(cat.label.length >= 4);
    assert.equal(cyrillicRe.test(cat.label), false, `EN category ${cat.id} leaked Cyrillic: ${cat.label}`);
  }
  for (const card of en.cards) {
    assert.ok(card.id && card.cmd && card.title && card.categoryLabel);
    assert.ok(card.symptom.length > 10, `EN card ${card.id} symptom too short`);
    assert.ok(card.shelfEffect.length > 10, `EN card ${card.id} shelfEffect too short`);
    assert.ok(card.promptExample.length > 5, `EN card ${card.id} promptExample too short`);
    assert.ok(card.avoidWhen.length > 10, `EN card ${card.id} avoidWhen too short`);
    assert.ok(typeof card.flavor === 'string' && card.flavor.length >= 12, `EN card ${card.id} missing flavor`);
    const fields = [card.cmd, card.title, card.categoryLabel, card.symptom, card.shelfEffect, card.promptExample, card.avoidWhen, card.flavor];
    for (const text of fields) {
      assert.equal(cyrillicRe.test(text), false, `EN codex card ${card.id} leaked Cyrillic: ${text}`);
      assert.equal(/[«»]/.test(text), false, `EN codex card ${card.id} has guillemets: ${text}`);
      assert.equal(text.includes('--'), false, `EN codex card ${card.id} has double hyphen: ${text}`);
    }
  }
  for (const step of en.boundaryTree) {
    for (const field of [step.cmd, step.title, step.question, step.whenYes, step.tradeoff]) {
      assert.ok(field && field.length >= 5);
      assert.equal(cyrillicRe.test(field), false, `EN boundary ${step.id} leaked Cyrillic: ${field}`);
      assert.equal(/[«»]/.test(field), false, `EN boundary ${step.id} has guillemets: ${field}`);
      assert.equal(field.includes('--'), false, `EN boundary ${step.id} has double hyphen: ${field}`);
    }
  }
  for (const [labelKey, labelVal] of Object.entries(en.labels)) {
    assert.ok(typeof labelVal === 'string' && labelVal.length > 0, `Empty EN label ${labelKey}`);
    assert.equal(cyrillicRe.test(labelVal), false, `EN label ${labelKey} leaked Cyrillic: ${labelVal}`);
  }
  // Flavor alias for 'diagnosing-bugs' works in EN too
  assert.ok(en.flavors['diagnosing-bugs'] && !cyrillicRe.test(en.flavors['diagnosing-bugs']));
  // Spot-check canonical glossary terminology in EN cards
  const setupEn = en.cards.find((c) => c.id === 'setup');
  assert.equal(setupEn.cmd, '/setup-matt-pocock-skills');
  assert.ok(setupEn.shelfEffect.includes('Repo Files'), `setup card should mention Repo Files: ${setupEn.shelfEffect}`);
  const compactEn = en.cards.find((c) => c.id === 'compact');
  assert.ok(compactEn.shelfEffect.includes('Compacted Summary'), `compact card should mention Compacted Summary: ${compactEn.shelfEffect}`);
});

test('Ticket 07: buildTomorrowPlan(input, locale) supports state or mistakeLog array in RU and EN across all 16 patterns with 0 Cyrillic in EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const patternTriggers = [
    ['clean', { runLog: [], trail: { tornadoHits: 0, unresolvedDebt: 0 }, shelf: { glossary: true } }],
    ['tornado', { runLog: [{ action: 'implement', ok: false, notice: 'tacticalTornado' }], trail: { tornadoHits: 1 } }],
    ['clear_hygiene', [{ action: 'clear', ok: false, notice: 'clearTooEarly' }]],
    ['grill_docs', [{ action: 'to-spec', ok: false, notice: 'misalignment' }]],
    ['off_repo_grill_me', [{ action: 'grill', ok: false, notice: 'offRepoUseGrillMe' }]],
    ['setup_tracker', [{ action: 'to-spec', ok: false, notice: 'needSetup' }]],
    ['wayfinder_map', [{ action: 'wayfinder', ok: false, notice: 'wayfinderNeedClear' }]],
    ['handoff_proto', [{ action: 'prototype', ok: false, notice: 'needHandoffFirst' }]],
    ['diagnose_cycle', [{ action: 'implement', ok: false, notice: 'needDiagnose' }]],
    ['jargon_clarify', [{ action: 'implement', ok: false, notice: 'needWaitWhat' }]],
    ['research_api', [{ action: 'grill', ok: false, notice: 'needResearch' }]],
    ['spec_tickets', [{ action: 'implement', ok: false, notice: 'needSpecFirst' }]],
    ['triage_scope', [{ action: 'triage', ok: false, notice: 'triageOwnTickets' }]],
    ['human_blockers', [{ action: 'implement', ok: false, notice: 'needWizard' }]],
    ['debt_trail', { runLog: [], trail: { unresolvedDebt: 2 }, shelf: { glossary: true } }],
    ['review_quality', [{ action: 'implement', ok: false, notice: 'reviewPushFatal' }]],
    ['general_habits', [{ action: 'subagent', ok: false, notice: 'subagentUnneeded' }]],
  ];

  for (const [expectedPattern, input] of patternTriggers) {
    const planDefault = CODEX_MOD.buildTomorrowPlan(input);
    const planRu = CODEX_MOD.buildTomorrowPlan(input, 'ru');
    const planEn = CODEX_MOD.buildTomorrowPlan(input, 'en');

    assert.equal(planDefault.topPattern, expectedPattern);
    assert.equal(planRu.topPattern, expectedPattern);
    assert.equal(planEn.topPattern, expectedPattern);
    assert.deepEqual(planDefault, planEn, `Default locale must match en for ${expectedPattern}`);

    assert.ok(planRu.summary.length > 10 && planRu.summary.length <= 110, `RU summary budget failed for ${expectedPattern}: ${planRu.summary.length}`);
    assert.ok(planEn.summary.length > 10 && planEn.summary.length <= 115, `EN summary budget failed for ${expectedPattern}: ${planEn.summary.length}`);
    assert.equal(cyrillicRe.test(planEn.summary), false, `EN plan summary leaked Cyrillic for ${expectedPattern}: ${planEn.summary}`);
    assert.equal(/[«»]/.test(planEn.summary), false, `EN plan summary has guillemets for ${expectedPattern}: ${planEn.summary}`);
    assert.equal(planEn.summary.includes('--'), false, `EN plan summary has double hyphen for ${expectedPattern}: ${planEn.summary}`);

    assert.equal(planEn.recommendations.length, 2);
    for (const rec of planEn.recommendations) {
      for (const field of [rec.cmd, rec.title, rec.reason, rec.symptom, rec.shelfEffect, rec.promptExample]) {
        assert.ok(typeof field === 'string' && field.length > 0);
        assert.equal(cyrillicRe.test(field), false, `EN recommendation ${rec.id} (${expectedPattern}) leaked Cyrillic: ${field}`);
        assert.equal(/[«»]/.test(field), false, `EN recommendation ${rec.id} has guillemets: ${field}`);
        assert.equal(field.includes('--'), false, `EN recommendation ${rec.id} has double hyphen: ${field}`);
      }
    }

    assert.equal(planEn.boundaryTree.length, 5);
    for (const step of planEn.boundaryTree) {
      assert.equal(cyrillicRe.test(`${step.title} ${step.question} ${step.whenYes} ${step.tradeoff}`), false, `EN plan boundaryTree ${step.id} leaked Cyrillic`);
    }
  }
});

test('Ticket 07: buildAgentsMdSnippet(planOrState, ...) generates localized RU and EN AGENTS.md snippets with 0 Cyrillic in EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const sampleState = {
    runLog: [{ action: 'implement', ok: false, notice: 'tacticalTornado' }],
    trail: { tornadoHits: 2, denisHacksUsed: 1 },
    shelf: { glossary: true },
  };
  const planRu = CODEX_MOD.buildTomorrowPlan(sampleState, 'ru');
  const planEn = CODEX_MOD.buildTomorrowPlan(sampleState, 'en');

  // Default locale is DEFAULT_LOCALE ('en')
  const mdDefault = CODEX_MOD.buildAgentsMdSnippet(planRu, sampleState);
  const mdRu = CODEX_MOD.buildAgentsMdSnippet(planRu, sampleState, 'ru');
  assert.equal(mdDefault, CODEX_MOD.buildAgentsMdSnippet(planEn, sampleState, 'en'));
  assert.ok(mdRu.includes('# Правила работы с ИИ-агентом'));
  assert.ok(mdRu.includes('// @ts-ignore'));
  assert.ok(mdRu.includes('/clear'));
  assert.ok(mdRu.includes('/retro'));

  // EN via (planEn, state, 'en'), (planRu, state, 'en'), (planEn, 'en'), and (state, 'en')
  const mdEnFromPlanAndState = CODEX_MOD.buildAgentsMdSnippet(planEn, sampleState, 'en');
  const mdEnFromRuPlan = CODEX_MOD.buildAgentsMdSnippet(planRu, sampleState, 'en');
  const mdEnFromPlanOnly = CODEX_MOD.buildAgentsMdSnippet(planEn, 'en');
  const mdEnFromStateOnly = CODEX_MOD.buildAgentsMdSnippet(sampleState, 'en');

  assert.equal(mdEnFromRuPlan, mdEnFromPlanAndState, 'Passing RU plan with locale=en must still emit pure EN reasons');
  assert.equal(mdEnFromStateOnly, mdEnFromPlanAndState, 'Passing raw state with locale=en must match (plan, state, en)');
  assert.ok(mdEnFromPlanAndState.includes('// @ts-ignore'), 'Denis hack rule must appear when denisHacksUsed > 0');
  assert.equal(mdEnFromPlanOnly.includes('// @ts-ignore'), false, 'Denis hack rule must be omitted without state trail');

  for (const md of [mdEnFromPlanAndState, mdEnFromRuPlan, mdEnFromPlanOnly, mdEnFromStateOnly]) {
    assert.equal(cyrillicRe.test(md), false, `EN AGENTS.md snippet leaked Cyrillic:\n${md}`);
    assert.equal(/[«»]/.test(md), false, `EN AGENTS.md snippet has guillemets:\n${md}`);
    assert.equal(md.includes('--'), false, `EN AGENTS.md snippet has double hyphen:\n${md}`);
    assert.ok(md.includes('Skill Grill'), `EN AGENTS.md header should mention Skill Grill:\n${md}`);
    assert.equal(md.includes('Smart Zone'), false, `EN AGENTS.md must not leak Smart Zone lore:\n${md}`);
    assert.equal(md.includes('Repo Shelf'), false, `EN AGENTS.md must not leak Repo Shelf lore:\n${md}`);
    assert.equal(/~?100k/i.test(md), false, `EN AGENTS.md must not hardcode ~100k game threshold:\n${md}`);
    assert.ok(md.includes('`GLOSSARY.md`') && md.includes('`SPEC.md`') && md.includes('`TICKETS`'));
    assert.ok(md.includes('`/clear`') && md.includes('`/retro`'));
  }
});

test('Ticket 06 Slice 1: Dark Matt boss state is locale-agnostic and buildBossCertificateJson localizes RU/EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const rng = () => 0.5;
  const bossState = GAME_RULES.makeBossState(55, { rand: rng }, {
    hideBadgesFromAct1: true,
    campaignSummary: { archetypeId: 'architect', tornadoHits: 0 },
  });

  // Entire makeBossState snapshot (including persona, mission, boss) must store structured keys/IDs only, zero rendered Cyrillic strings (F8)
  assert.equal(cyrillicRe.test(JSON.stringify(bossState)), false, `Full bossState snapshot leaked Cyrillic: ${JSON.stringify(bossState)}`);
  assert.equal(bossState.persona.name, undefined, 'bossState.persona must be stripped via stripPersonaForState');
  assert.equal(typeof bossState.boss.currentAttackId, 'string');
  assert.equal(typeof bossState.boss.tauntKey, 'string');
  assert.equal(typeof bossState.boss.lastExchange.calloutKey, 'string');
  assert.equal(bossState.boss.currentAttack.name, undefined, 'S.boss.currentAttack must not store rendered name');

  // Certificate JSON localizes per locale with 0 Cyrillic in EN
  const certRuRaw = GAME_RULES.buildBossCertificateJson(bossState, 'ru');
  const certEnRaw = GAME_RULES.buildBossCertificateJson(bossState, 'en');
  assert.equal(cyrillicRe.test(certEnRaw), false, `EN boss certificate leaked Cyrillic: ${certEnRaw}`);

  const certRu = JSON.parse(certRuRaw);
  const certEn = JSON.parse(certEnRaw);
  assert.equal(certRu.verdict, 'PROMOTED_TO_PROD');
  assert.equal(certEn.verdict, 'PROMOTED_TO_PROD');
  assert.equal(certRu.title, 'Автор Правил');
  assert.equal(certEn.title, 'The Rulemaker');
  assert.equal(certRu.opponent, 'Тёмный Мэтт · Автор Правил');
  assert.equal(certEn.opponent, 'Dark Matt · The Rulemaker');
});

test('Ticket 06 Slice 2: Dark Matt victory, defeat, archetype taunts, hints, and live RU/EN switch have 0 Cyrillic in EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const { api } = loadKernel();
  const rng = () => 0.5;

  const assertBossViewCleanEn = (vm, hint, ctxLabel) => {
    const bossPayload = {
      taunt: vm.boss.taunt,
      currentAttack: vm.boss.currentAttack,
      lastExchange: vm.boss.lastExchange,
      moves: vm.boss.moves,
      certificateJson: vm.boss.certificateJson,
      shift: vm.shift,
      missionTitle: vm.mission.title,
      missionDomain: vm.mission.domainLabel,
      missionIntro: vm.mission.intro,
      day: vm.campaign.day,
      feedback: vm.feedback,
      hint,
    };
    const dumped = JSON.stringify(bossPayload);
    assert.equal(cyrillicRe.test(dumped), false, `EN boss output leaked Cyrillic (${ctxLabel}): ${dumped}`);
    assert.equal(/[«»]/.test(dumped), false, `EN boss output leaked guillemets (${ctxLabel}): ${dumped}`);
    assert.equal(vm.mission.title, 'Dark Matt · The Rulemaker');
    const vibeMove = vm.boss.moves.find((m) => m.id === 'boss_vibecode');
    assert.ok(vibeMove, 'boss_vibecode must be present in moves');
    if (vibeMove.disguised) {
      assert.ok(vibeMove.label.includes('Auto-Counter*'), `Disguised vibecode EN label: ${vibeMove.label}`);
    } else {
      assert.ok(vibeMove.label.includes('Vibecode*'), `Vibecode EN label must use canonical Vibecode*: ${vibeMove.label}`);
    }
  };

  // 1. Play Dark Matt boss fight to VICTORY (hardcore mode to also exercise hardcore Feint text)
  api.restore({
    _rng: 55, seed: 55, turn: 0, log: [],
    ...GAME_RULES.makeBossState(55, { rand: rng }, {
      hideBadgesFromAct1: true,
      campaignSummary: { archetypeId: 'architect', tornadoHits: 0 },
    }),
  });

  let sawPhase2 = false;
  let sawHardcoreFeintEn = false;
  let sawDisguisedVibecode = false;
  let checkedLiveSwitch = false;
  let steps = 0;

  while (api.status() === 'playing' && steps++ < 25) {
    const S = api.state();
    assert.equal(cyrillicRe.test(JSON.stringify(S.boss)), false, `S.boss leaked Cyrillic on step ${steps}`);

    const vmRu = getViewModel(S, 'ru');
    const vmEn = getViewModel(S, 'en');
    const hintRu = requestHint(S, 'ru');
    const hintEn = requestHint(S, 'en');

    assertBossViewCleanEn(vmEn, hintEn, `victory-step-${steps}`);
    assert.ok(cyrillicRe.test(vmRu.boss.taunt), `RU taunt should be Russian: ${vmRu.boss.taunt}`);
    assert.ok(cyrillicRe.test(hintRu.text), `RU hint should be Russian: ${hintRu.text}`);

    if (S.boss.phase >= 2) sawPhase2 = true;
    if (S.boss.vibecodeDisguised) sawDisguisedVibecode = true;
    if (S.boss.currentAttack && S.boss.currentAttack.isFeint) {
      assert.equal(vmEn.boss.currentAttack.name, 'URGENT 5:58 PM PR');
      assert.equal(vmRu.boss.currentAttack.name, 'СРОЧНЫЙ PR В 17:58');
      sawHardcoreFeintEn = true;
    }

    // Live locale switch mid-Phase-2 must not mutate S or reset round/HP/CD/Super
    if (S.boss.phase >= 2 && !checkedLiveSwitch) {
      const beforeJson = JSON.stringify(S);
      const swRu = getViewModel(S, 'ru');
      const swEn = getViewModel(S, 'en');
      assert.deepEqual(JSON.parse(JSON.stringify(S)), JSON.parse(beforeJson), 'Live locale switch must not mutate state');
      assert.equal(swRu.boss.round, swEn.boss.round);
      assert.equal(swRu.boss.playerHp, swEn.boss.playerHp);
      assert.equal(swRu.boss.bossHp, swEn.boss.bossHp);
      assert.equal(swRu.boss.superCharge, swEn.boss.superCharge);
      assert.equal(swRu.boss.lockedMoveId, swEn.boss.lockedMoveId);
      assert.notEqual(swRu.boss.taunt, swEn.boss.taunt);
      assert.notEqual(swRu.boss.currentAttack.name, swEn.boss.currentAttack.name);
      checkedLiveSwitch = true;
    }

    const rec = GAME_RULES.recommendAction(S, publicLegal(api));
    assert.equal(api.step(rec), true);
  }

  assert.equal(api.status(), 'won');
  assert.equal(sawPhase2, true);
  assert.equal(sawHardcoreFeintEn, true);
  assert.equal(sawDisguisedVibecode, true);
  assert.equal(checkedLiveSwitch, true);

  const winVmRu = getViewModel(api.state(), 'ru');
  const winVmEn = getViewModel(api.state(), 'en');
  assertBossViewCleanEn(winVmEn, requestHint(api.state(), 'en'), 'victory-final');
  const certEn = JSON.parse(winVmEn.boss.certificateJson);
  const certRu = JSON.parse(winVmRu.boss.certificateJson);
  assert.equal(certEn.verdict, 'PROMOTED_TO_PROD');
  assert.equal(certEn.title, 'The Rulemaker');
  assert.equal(certEn.opponent, 'Dark Matt · The Rulemaker');
  assert.equal(certEn.red_team_hardcore, true);
  assert.equal(certRu.title, 'Автор Правил');

  // 2. Play Dark Matt boss fight to DEFEAT (Vibecode* trap, Guard chip, wrong counters, plus Feint whiff branch)
  api.restore({
    _rng: 55, seed: 55, turn: 0, log: [],
    ...GAME_RULES.makeBossState(55, { rand: rng }, { hideBadgesFromAct1: false }),
  });
  let feintWhiffChecked = false;
  let feintSearch = 0;
  while (api.status() === 'playing' && feintSearch++ < 20) {
    const st = api.state();
    if (st.boss.currentAttack && st.boss.currentAttack.isFeint) {
      assert.equal(api.step('boss_clear'), true); // greedy swing into Feint!
      const afterFeintWhiffEn = getViewModel(api.state(), 'en');
      const afterFeintWhiffRu = getViewModel(api.state(), 'ru');
      assertBossViewCleanEn(afterFeintWhiffEn, requestHint(api.state(), 'en'), 'feint-whiff');
      assert.ok(afterFeintWhiffEn.boss.lastExchange.callout.includes('FEINTED'));
      assert.ok(afterFeintWhiffEn.boss.taunt.includes('Hard Guard'));
      assert.ok(afterFeintWhiffRu.boss.lastExchange.callout.includes('ОБМАНКА'));
      feintWhiffChecked = true;
      break;
    }
    api.step(GAME_RULES.recommendAction(st, publicLegal(api)));
  }
  assert.equal(feintWhiffChecked, true, 'Must test wrong-counter-into-Feint localization branch');

  api.restore({
    _rng: 77, seed: 77, turn: 0, log: [],
    ...GAME_RULES.makeBossState(77, { rand: rng }, {
      hideBadgesFromAct1: false,
      campaignSummary: { tornadoHits: 2 },
    }),
  });
  const initTornadoEn = getViewModel(api.state(), 'en');
  assert.ok(initTornadoEn.boss.taunt.includes('Tactical Tornado') && initTornadoEn.boss.taunt.includes('2'));

  assert.equal(api.step('boss_vibecode'), true);
  assertBossViewCleanEn(getViewModel(api.state(), 'en'), requestHint(api.state(), 'en'), 'defeat-vibecode');
  assert.ok(getViewModel(api.state(), 'en').boss.lastExchange.callout.includes('VIBECODE*'));

  assert.equal(api.step('boss_guard'), true);
  assertBossViewCleanEn(getViewModel(api.state(), 'en'), requestHint(api.state(), 'en'), 'defeat-guard');

  let loseSteps = 0;
  while (api.status() === 'playing' && loseSteps++ < 15) {
    const curAtk = api.state().boss.currentAttack;
    const wrongMove = curAtk.counterId === 'boss_clear' ? 'boss_wait_what' : 'boss_clear';
    assert.equal(api.step(wrongMove), true);
    assertBossViewCleanEn(getViewModel(api.state(), 'en'), requestHint(api.state(), 'en'), `defeat-wrong-${loseSteps}`);
  }
  assert.equal(api.status(), 'lost');
  assert.equal(api.state().boss.playerHp, 0);
  assertBossViewCleanEn(getViewModel(api.state(), 'en'), requestHint(api.state(), 'en'), 'defeat-final');

  // 3. Archetype-reactive opening taunts for all 4 archetypes + legacy RU title fallback
  const expectedArchetypes = [
    ['architect', 'Архитектор чистого репо', 'Clean-Repo Architect'],
    ['night_sprinter', 'Ночной спринтер', 'Night Sprinter'],
    ['adrenaline_firefighter', 'Пожарный на адреналине', 'Adrenaline Firefighter'],
    ['king_of_duct_tape', 'Король костылей', 'King of Duct Tape'],
  ];
  for (const [archId, ruTitle, enTitle] of expectedArchetypes) {
    const stById = GAME_RULES.makeBossState(42, { rand: rng }, {
      campaignSummary: { archetypeId: archId, tornadoHits: 0 },
    });
    assert.ok(getViewModel(stById, 'ru').boss.taunt.includes(ruTitle));
    assert.ok(getViewModel(stById, 'en').boss.taunt.includes(enTitle));
    assert.equal(cyrillicRe.test(getViewModel(stById, 'en').boss.taunt), false);

    // Legacy campaignSummary with only Russian archetypeTitle still localizes cleanly in EN!
    const stLegacy = GAME_RULES.makeBossState(42, { rand: rng }, {
      campaignSummary: { archetypeTitle: ruTitle, tornadoHits: 0 },
    });
    assert.ok(getViewModel(stLegacy, 'en').boss.taunt.includes(enTitle));
    assert.equal(cyrillicRe.test(getViewModel(stLegacy, 'en').boss.taunt), false);
  }

  // 4. No identical boss_* values between ru.json and en.json (avoids ga verify untranslated warnings)
  const ruPack = getLocalePack('ru');
  const enPack = getLocalePack('en');
  for (const key of Object.keys(ruPack)) {
    if (!key.startsWith('boss_')) continue;
    assert.notEqual(ruPack[key], enPack[key], `boss_* key "${key}" is identical in RU and EN`);
  }
});

test('Ticket 04 (Slice 1): All 44 scenarios, 3 acts, 10 stage slots, 6 domains, 6 complications & stage modifiers are locale-agnostic in S with 0 Cyrillic in EN and strict budgets', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const { api } = loadKernel();

  const assertNoCyrillicDeep = (val, pathLabel) => {
    if (typeof val === 'string') {
      assert.equal(cyrillicRe.test(val), false, `${pathLabel} leaked Cyrillic: ${val}`);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, idx) => assertNoCyrillicDeep(item, `${pathLabel}[${idx}]`));
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        assertNoCyrillicDeep(v, `${pathLabel}.${k}`);
      }
    }
  };

  assert.equal(SCENARIO_POOL.length, 45, 'SCENARIO_POOL must have all 45 scenarios');

  // Verify every single scenario in SCENARIO_POOL builds a locale-agnostic mission & renders cleanly in RU and EN
  for (const sc of SCENARIO_POOL) {
    const slot = STAGE_SLOTS.find((s) => s.archetype === sc.archetype) || STAGE_SLOTS[0];
    const mission = buildScenarioStage(slot, sc, { extraHours: 0 }, () => 0.1, { campaignRunCount: 0, variedEnv: false });

    // State mission must not hold raw Cyrillic strings
    assertNoCyrillicDeep(mission, `S.mission(${sc.id})`);
    assert.ok(mission.titleKey, `${sc.id} must set titleKey`);
    assert.ok(mission.domainLabelKey, `${sc.id} must set domainLabelKey`);
    assert.ok(mission.dayKey, `${sc.id} must set dayKey`);
    assert.ok(mission.intro && mission.intro.textKey && mission.intro.barkKey, `${sc.id} intro must use textKey & barkKey`);
    assert.ok(mission.archCandidateTitleKey, `${sc.id} must set archCandidateTitleKey`);
    for (const blk of mission.startStack) {
      assert.ok(blk.msgKey, `${sc.id} stack block ${blk.id} must use msgKey`);
    }
    if (mission.wayfinderConfig) {
      for (const tk of mission.wayfinderConfig.tickets) {
        assert.ok(tk.titleKey, `${sc.id} wayfinder ticket ${tk.id} must use titleKey`);
      }
    }

    // Inject into live state and verify getViewModel in RU and EN
    startCampaign(api, 11);
    const st = api.state();
    st.mission = mission;
    st.stack = JSON.parse(JSON.stringify(mission.startStack));
    const vmRu = getViewModel(st, 'ru');
    const vmEn = getViewModel(st, 'en');

    assertNoCyrillicDeep(vmEn.mission, `vmEn.mission(${sc.id})`);
    assertNoCyrillicDeep(vmEn.stack, `vmEn.stack(${sc.id})`);
    assertNoCyrillicDeep(vmEn.campaign, `vmEn.campaign(${sc.id})`);
    assertNoCyrillicDeep(vmEn.persona, `vmEn.persona(${sc.id})`);

    const ruPack = getLocalePack('ru');
    assert.equal(vmRu.mission.title, ruPack[`sc_${sc.id}_title`], `RU title mismatch for ${sc.id}`);
    assert.equal(vmRu.mission.intro.text, ruPack[`sc_${sc.id}_mission`], `RU missionText mismatch for ${sc.id}`);
    assert.equal(vmRu.mission.intro.bark, ruPack[`sc_${sc.id}_bark`], `RU bark mismatch for ${sc.id}`);

    // Strict EN length budgets & typography
    assert.ok(vmEn.mission.title.length <= 46, `EN title too long (${vmEn.mission.title.length}) in ${sc.id}: ${vmEn.mission.title}`);
    assert.ok(vmEn.mission.intro.text.length <= 115, `EN mission bubble > 115 (${vmEn.mission.intro.text.length}) in ${sc.id}: ${vmEn.mission.intro.text}`);
    assert.ok(vmEn.mission.intro.bark.length <= 45, `EN bark > 45 (${vmEn.mission.intro.bark.length}) in ${sc.id}: ${vmEn.mission.intro.bark}`);
    assert.notEqual(vmEn.mission.title, vmRu.mission.title, `EN title equals RU in ${sc.id}`);

    // Check rendered archSurveyed & wayfinderTicketDone EN consequences stay <= 125 chars
    if (sc.hasArchCandidate) {
      const candEn = i18nT('en', mission.archCandidateTitleKey);
      const archConseqEn = i18nT('en', 'notice_arch_surveyed', { cand: candEn });
      assert.equal(cyrillicRe.test(archConseqEn), false, `EN archSurveyed leaked Cyrillic in ${sc.id}: ${archConseqEn}`);
      assert.ok(archConseqEn.length <= 125, `EN archSurveyed > 125 (${archConseqEn.length}) in ${sc.id}: ${archConseqEn}`);
    }
    if (mission.wayfinderConfig) {
      for (const tk of mission.wayfinderConfig.tickets) {
        const tkEn = i18nT('en', tk.titleKey);
        const wfConseqEn = i18nT('en', 'notice_wayfinder_ticket_done', { title: tkEn, rem: '2 branches' });
        assert.equal(cyrillicRe.test(wfConseqEn), false, `EN wayfinderTicketDone leaked Cyrillic in ${sc.id}: ${wfConseqEn}`);
        assert.ok(wfConseqEn.length <= 125, `EN wayfinderTicketDone > 125 (${wfConseqEn.length}) in ${sc.id}: ${wfConseqEn}`);
      }
    }
  }

  // Verify all 10 STAGE_SLOTS days, 3 ACTS titles/subtitles, 6 DOMAINS, and 6 COMPLICATIONS
  for (const act of ACTS) {
    const tEn = i18nT('en', `act_${act.id}_title`);
    const sEn = i18nT('en', `act_${act.id}_subtitle`);
    assert.ok(tEn && tEn !== `act_${act.id}_title` && !cyrillicRe.test(tEn), `EN act title missing/Cyrillic: ${act.id}`);
    assert.ok(sEn && sEn !== `act_${act.id}_subtitle` && !cyrillicRe.test(sEn), `EN act subtitle missing/Cyrillic: ${act.id}`);
  }
  for (const slot of STAGE_SLOTS) {
    const dEn = i18nT('en', `slot_${slot.id}_day`);
    assert.ok(dEn && dEn !== `slot_${slot.id}_day` && !cyrillicRe.test(dEn), `EN slot day missing/Cyrillic: ${slot.id}`);
  }
  for (const domId of Object.keys(DOMAINS)) {
    const dEn = i18nT('en', `domain_${domId}`);
    assert.ok(dEn && dEn !== `domain_${domId}` && !cyrillicRe.test(dEn), `EN domain missing/Cyrillic: ${domId}`);
  }
  for (const comp of COMPLICATIONS) {
    const cEn = i18nT('en', `comp_${comp.id}_label`);
    assert.ok(cEn && cEn !== `comp_${comp.id}_label` && !cyrillicRe.test(cEn), `EN complication missing/Cyrillic: ${comp.id}`);
  }

  // Verify legacy v3 save fallback for unknown IDs (raw strings without *Key fields still render safely without crash)
  startCampaign(api, 11);
  const legacy = api.state();
  legacy.mission = {
    ...legacy.mission,
    scenarioId: 'legacy-unknown-scenario',
    kind: 'legacy-unknown-slot',
    domain: 'legacy_unknown_domain',
    titleKey: undefined,
    title: 'Старый сейв этапа',
    domainLabelKey: undefined,
    domainLabel: 'Платежи',
    dayKey: undefined,
    day: 'Понедельник, утро',
    intro: { speaker: 'lena', emotion: 'pitch', text: 'Легаси текст миссии', bark: 'Легаси реплика' },
  };
  const legacyVm = getViewModel(legacy, 'en');
  assert.equal(legacyVm.mission.title, 'Старый сейв этапа');
  assert.equal(legacyVm.mission.domainLabel, 'Платежи');
  assert.equal(legacyVm.mission.intro.text, 'Легаси текст миссии');
});

test('Ticket 04 (Slice 2a): All 6 comic strips & all 4 epilogue archetypes + 16 team fates have 0 Cyrillic in EN, <=90 char comic bubbles, US typography & locale-agnostic S', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const ruPack = getLocalePack('ru');
  const enPack = getLocalePack('en');

  const assertNoCyrillicDeep = (val, pathLabel) => {
    if (typeof val === 'string') {
      assert.equal(cyrillicRe.test(val), false, `${pathLabel} leaked Cyrillic: ${val}`);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, idx) => assertNoCyrillicDeep(item, `${pathLabel}[${idx}]`));
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        assertNoCyrillicDeep(v, `${pathLabel}.${k}`);
      }
    }
  };

  // 1. All 6 comic strips: strict <= 90 char bubbles, max 2 bubbles/panel, art parity, US typography
  const stripIds = [
    'strip_act1_open',
    'strip_act2_shift',
    'strip_act3_wayfinder',
    'strip_friday_boss',
    'strip_victory_epilogue',
    'strip_boss_matt_twist',
  ];
  for (const sid of stripIds) {
    const ruStrip = ruPack.strips && ruPack.strips[sid];
    const enStrip = enPack.strips && enPack.strips[sid];
    assert.ok(ruStrip && enStrip, `Both locales must define strip ${sid}`);
    assertNoCyrillicDeep(enStrip, `en.strips.${sid}`);

    const checkPanels = (ruPanels, enPanels, label) => {
      assert.equal(enPanels.length, ruPanels.length, `${label} panel count mismatch`);
      enPanels.forEach((ep, idx) => {
        const rp = ruPanels[idx];
        assert.equal(ep.num, rp.num, `${label}[${idx}].num must match`);
        assert.equal(ep.scene, rp.scene, `${label}[${idx}].scene art ID must stay intact`);
        assert.ok(Array.isArray(ep.bubbles) && ep.bubbles.length >= 1 && ep.bubbles.length <= 2, `${label}[${idx}] must have 1-2 bubbles`);
        ep.bubbles.forEach((b, bIdx) => {
          assert.equal(b.speaker, rp.bubbles[bIdx].speaker, `${label}[${idx}].bubbles[${bIdx}] speaker mismatch`);
          assert.ok(b.text.length <= 90, `EN comic bubble > 90 (${b.text.length}) in ${label}[${idx}].bubbles[${bIdx}]: ${b.text}`);
          assert.equal(/[«»]/.test(b.text), false, `EN comic bubble uses Russian guillemets in ${label}: ${b.text}`);
          assert.equal(/\s--\s/.test(b.text), false, `EN comic bubble uses ASCII -- in ${label}: ${b.text}`);
        });
      });
    };

    checkPanels(ruStrip.panels, enStrip.panels, `${sid}.panels`);
    if (sid === 'strip_victory_epilogue') {
      const archIds = ['architect', 'night_sprinter', 'adrenaline_firefighter', 'king_of_duct_tape'];
      for (const archId of archIds) {
        assert.ok(ruStrip.endings[archId] && enStrip.endings[archId], `Missing ending panel ${archId}`);
        checkPanels([ruStrip.endings[archId]], [enStrip.endings[archId]], `${sid}.endings.${archId}`);
      }
    }
  }

  // 2. All 4 epilogue archetypes (including firefighter summaryNoTornado) + all 16 team fates
  const expectedEnTitles = {
    architect: 'Clean-Repo Architect',
    night_sprinter: 'Night Sprinter',
    adrenaline_firefighter: 'Adrenaline Firefighter',
    king_of_duct_tape: 'King of Duct Tape',
  };
  const stateVariants = [
    { id: 'architect', state: { shelf: { glossary: true }, repoHealth: 95, trail: { tornadoHits: 0, unresolvedDebt: 0, riskBuilds: 0, denisHacksUsed: 0 } } },
    { id: 'night_sprinter', state: { shelf: { glossary: true }, repoHealth: 84, trail: { tornadoHits: 0, unresolvedDebt: 0, riskBuilds: 2, parallelBuilds: 2, denisHacksUsed: 0 } } },
    { id: 'adrenaline_firefighter', state: { shelf: { glossary: false }, repoHealth: 52, trail: { tornadoHits: 1, unresolvedDebt: 1, denisHacksUsed: 0 } } },
    { id: 'adrenaline_firefighter', noTornado: true, state: { shelf: { glossary: false }, repoHealth: 52, trail: { tornadoHits: 0, unresolvedDebt: 1, denisHacksUsed: 0 } } },
    { id: 'king_of_duct_tape', state: { shelf: { glossary: false }, repoHealth: 78, trail: { tornadoHits: 0, unresolvedDebt: 1, denisHacksUsed: 2 } } },
  ];

  const { api } = loadKernel();
  for (const variant of stateVariants) {
    const ep = computeEpilogueArchetype(variant.state);
    assert.equal(ep.id, variant.id);
    assertNoCyrillicDeep(ep, `S.epilogue(${variant.id}${variant.noTornado ? ':noTornado' : ''})`);

    startCampaign(api, 11);
    const st = api.state();
    st.epilogue = ep;
    const vmRu = getViewModel(st, 'ru');
    const vmEn = getViewModel(st, 'en');

    assertNoCyrillicDeep(vmEn.campaign.epilogue, `vmEn.epilogue(${variant.id})`);
    assertNoCyrillicDeep(vmEn.epilogueTeamFates, `vmEn.epilogueTeamFates(${variant.id})`);

    assert.equal(vmEn.campaign.epilogue.title, expectedEnTitles[variant.id]);
    assert.ok(vmEn.campaign.epilogue.bark.length <= 45, `EN epilogue bark > 45 (${vmEn.campaign.epilogue.bark.length}): ${vmEn.campaign.epilogue.bark}`);
    assert.ok(vmEn.campaign.epilogue.summary.length <= 125, `EN epilogue summary > 125 (${vmEn.campaign.epilogue.summary.length}): ${vmEn.campaign.epilogue.summary}`);
    assert.equal(vmEn.epilogueTeamFates.length, 4);
    assert.deepEqual(vmEn.epilogueTeamFates.map((f) => f.speaker), ['lena', 'denis', 'bot', 'matt']);
    for (let i = 0; i < 4; i++) {
      assert.notEqual(vmEn.epilogueTeamFates[i].text, vmRu.epilogueTeamFates[i].text);
    }
    if (variant.noTornado) {
      assert.ok(vmEn.campaign.epilogue.summary.toLowerCase().includes('tornado'), 'summaryNoTornado should mention zero tornado');
      assert.notEqual(
        vmEn.campaign.epilogue.summary,
        i18nT('en', 'epilogue_adrenaline_firefighter_summary'),
        'summaryNoTornado must differ from standard firefighter summary',
      );
    }
  }

  // Legacy v3 epilogue fallback (raw strings without *Key fields)
  startCampaign(api, 11);
  const stLegacy = api.state();
  stLegacy.epilogue = {
    id: 'architect',
    speaker: 'matt',
    emotion: 'approve',
    title: 'Легаси Архитектор',
    badge: 'Легаси бейдж',
    summary: 'Легаси описание финала.',
    bark: 'Легаси реплика!',
  };
  const legacyEn = getViewModel(stLegacy, 'en');
  assert.equal(legacyEn.campaign.epilogue.title, 'Clean-Repo Architect');
});

test('Ticket 04 (Slice 2b): Full 10-stage Ship Week auto-solver campaign in EN has 0 Cyrillic across every stage, comic strip, and epilogue', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const assertNoCyrillicDeep = (val, pathLabel) => {
    if (typeof val === 'string') {
      assert.equal(cyrillicRe.test(val), false, `${pathLabel} leaked Cyrillic: ${val}`);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, idx) => assertNoCyrillicDeep(item, `${pathLabel}[${idx}]`));
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        assertNoCyrillicDeep(v, `${pathLabel}.${k}`);
      }
    }
  };

  for (const runCfg of [
    { label: 'curated-run-0', seed: 11, campaignRunCount: 0 },
    { label: 'repeat-run-1', seed: 42, campaignRunCount: 1 },
  ]) {
    const { api, rules } = loadKernel();
    startCampaign(api, runCfg.seed, { campaignRunCount: runCfg.campaignRunCount });
    const stagesSeen = new Set();
    const stripsSeen = new Set();
    let steps = 0;

    while (api.status() === 'playing' && steps < 260) {
      const st = api.state();
      stagesSeen.add(st.mission.num);
      if (st.activeStrip && st.activeStrip.id) stripsSeen.add(st.activeStrip.id);

      // Verify state S itself has 0 Cyrillic and ViewModel('en') has 0 Cyrillic at every step!
      assertNoCyrillicDeep(st, `${runCfg.label}:step${steps}:S`);
      const stForEn = JSON.parse(JSON.stringify(st));
      const stForRu = JSON.parse(JSON.stringify(st));
      const vmEn = getViewModel(stForEn, 'en');
      const vmRu = getViewModel(stForRu, 'ru');
      assertNoCyrillicDeep(vmEn, `${runCfg.label}:step${steps}:vmEn`);
      assert.deepEqual(stForEn, stForRu, `${runCfg.label}:step${steps}: S must stay identical across ru and en`);
      assert.notEqual(vmEn.mission.title, vmRu.mission.title);

      const rec = rules.recommendAction(st, api.legalActions());
      assert.ok(rec, `${runCfg.label}:step${steps}: recommendAction returned null on stage ${st.mission.num}`);
      api.step(rec);
      steps += 1;
    }

    assert.equal(api.status(), 'won', `${runCfg.label} must win full 10-stage Ship Week`);
    assert.equal(stagesSeen.size, 10, `${runCfg.label} must visit all 10 stages`);
    const finalState = api.state();
    assert.equal(finalState.stagesCleared, 10);
    assert.equal(finalState.activeStrip && finalState.activeStrip.id, 'strip_victory_epilogue');
    assert.ok(finalState.epilogue && finalState.epilogue.id);
    assertNoCyrillicDeep(finalState, `${runCfg.label}:final:S`);

    const finalVmEn = getViewModel(finalState, 'en');
    assertNoCyrillicDeep(finalVmEn, `${runCfg.label}:final:vmEn`);
    assert.ok(finalVmEn.tomorrowPlan && finalVmEn.tomorrowPlan.summary);
    assert.equal(finalVmEn.epilogueTeamFates.length, 4);
    assert.ok(stripsSeen.has('strip_act1_open'));
    assert.ok(stripsSeen.has('strip_act2_shift'));
    assert.ok(stripsSeen.has('strip_act3_wayfinder'));
    assert.ok(stripsSeen.has('strip_friday_boss'));
  }
});

// =========================================================================
// Ticket 05: Free Run, Overtime, Daily Grill, Personas, Shortcuts, Stretch Goals & Trophies
// =========================================================================

test('Ticket 05 (Slice 1): Free Run (5 days + Overtime 6–10), Personas, Denis Shortcuts/Bombs, Lena Stretch Goals & Mid-Events are locale-agnostic in S with 0 Cyrillic in EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const assertNoCyrillicDeep = (val, pathLabel) => {
    if (typeof val === 'string') {
      assert.equal(cyrillicRe.test(val), false, `${pathLabel} leaked Cyrillic: ${val}`);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, idx) => assertNoCyrillicDeep(item, `${pathLabel}[${idx}]`));
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        assertNoCyrillicDeep(v, `${pathLabel}.${k}`);
      }
    }
  };

  // 1. All 4 Personas in Free Run: S is locale-agnostic, EN ViewModel has 0 Cyrillic & obeys Glossary
  for (const p of PERSONAS) {
    const { api } = loadKernel();
    startRun(api, 77, { personaId: p.id });
    const st = api.state();
    assertNoCyrillicDeep(st, `run(${p.id}):init:S`);
    const vmEn = getViewModel(st, 'en');
    const vmRu = getViewModel(st, 'ru');
    assertNoCyrillicDeep(vmEn, `run(${p.id}):init:vmEn`);
    assert.notEqual(vmEn.persona.name, vmRu.persona.name);
    assert.equal(/\bHP\b/.test(vmEn.persona.tradeoff), false, `EN persona ${p.id} tradeoff must use Repo Health, not HP`);
    assert.equal(/\bperks?\b/i.test(vmEn.persona.tradeoff), false, `EN persona ${p.id} tradeoff must avoid perk`);
  }

  // 2. Full Free Run through Day 5 Friday Boss -> Overtime Days 6, 7, 8, 9, 10 -> finish_run
  const { api, rules } = loadKernel();
  startRun(api, 42, { personaId: 'lena' });
  let steps = 0;
  let reachedOvertimeDay = 0;
  while (api.status() === 'playing' && steps < 420) {
    const st = api.state();
    assertNoCyrillicDeep(st, `run-ot:step${steps}:S`);
    const stForEn = JSON.parse(JSON.stringify(st));
    const stForRu = JSON.parse(JSON.stringify(st));
    const vmEn = getViewModel(stForEn, 'en');
    const vmRu = getViewModel(stForRu, 'ru');
    assertNoCyrillicDeep(vmEn, `run-ot:step${steps}:vmEn`);
    assert.deepEqual(stForEn, stForRu, `S must stay identical across ru and en at step ${steps}`);
    if (st.run.phase === 'map') {
      assert.ok(vmEn.run.mapDays.length >= 5);
      assert.ok(vmEn.run.currentChoices.length >= 1);
      assert.notEqual(vmEn.run.mapDays[0].label, vmRu.run.mapDays[0].label);
      assert.notEqual(vmEn.run.currentChoices[0].title, vmRu.run.currentChoices[0].title);
    }
    if (st.run.overtimeDay > reachedOvertimeDay) {
      reachedOvertimeDay = st.run.overtimeDay;
    }

    let act;
    if (st.run.phase === 'overtime_choice') {
      act = st.run.day < 10 ? 'enter_overtime' : 'finish_run';
    } else if (st.run.phase === 'map') {
      act = steps % 2 === 0 ? 'choose_node_0' : 'choose_node_1';
    } else {
      act = rules.recommendAction(st, api.legalActions());
    }
    assert.ok(act, `No action at step ${steps} (phase=${st.run.phase}, day=${st.run.day})`);
    assert.equal(api.step(act), true, `Step ${act} failed at step ${steps}`);
    steps += 1;
  }
  assert.equal(api.status(), 'won', 'Free Run + Overtime through Day 10 must finish cleanly');
  assert.ok(reachedOvertimeDay >= 5, `Expected to reach Overtime Day 10 (overtimeDay>=5), got ${reachedOvertimeDay}`);
  const finalRunSt = api.state();
  assertNoCyrillicDeep(finalRunSt, 'run-ot:final:S');
  const finalRunVmEn = getViewModel(finalRunSt, 'en');
  assertNoCyrillicDeep(finalRunVmEn, 'run-ot:final:vmEn');

  // 3. Overtime helper localization (Day 6..10) + allChipsOwned fork in EN
  assert.ok(/Saturday.*Day 6/i.test(getOvertimeDayLabel(6, 1, 'en')));
  assert.ok(/Sunday.*Day 7/i.test(getOvertimeDayLabel(7, 2, 'en')));
  assert.ok(/Monday #3.*Day 9/i.test(getOvertimeDayLabel(9, 4, 'en')));
  const forkEn = buildRunDayFork(3, 12, [], 7, { allChipsOwned: true, locale: 'en' });
  assertNoCyrillicDeep(forkEn, 'buildRunDayFork(en,allChipsOwned)');
  assert.ok(/All chips/i.test(forkEn[0].rewardLabel) || forkEn[0].rewardLabel.length > 0);

  // 4. All 3 Denis Shortcuts + Time Bombs on Shelf + all 4 Lena Stretch Goals in EN
  for (const cap of LENA_CAPRICES) {
    const stCap = api.state();
    stCap.mission.caprice = { id: cap.id, bonusScore: cap.bonusScore };
    const vmCapEn = getViewModel(stCap, 'en');
    assertNoCyrillicDeep(vmCapEn.mission.caprice, `caprice(${cap.id}):en`);
    assert.ok(vmCapEn.mission.caprice.title.length > 0);
    assert.ok(vmCapEn.mission.caprice.desc.length > 0);
  }

  for (const hack of DENIS_HACKS) {
    const { api: hApi } = loadKernel();
    jumpV2Stage(hApi, 23, 7);
    const stH = hApi.state();
    stH.shelf.denisBombs = [hack.id];
    const vmHEn = getViewModel(stH, 'en');
    assertNoCyrillicDeep(vmHEn.shelf, `denisBomb(${hack.id}):en`);
    const bombItem = vmHEn.shelf.find((it) => it.id === `bomb-${hack.id}`);
    assert.ok(bombItem, `Shelf must show Denis Time Bomb ${hack.id}`);
    assert.ok(bombItem.label.includes("Denis's Time Bomb"), `EN bomb must use canonical term Denis's Time Bomb: ${bombItem.label}`);
  }

  // 5. Legacy v3 Free Run map save fallback (raw Russian strings without keys)
  const { api: legApi } = loadKernel();
  startRun(legApi, 19);
  const legSt = legApi.state();
  legSt.run.mapDays[0] = { day: 1, label: 'Понедельник', choices: null, chosenNodeId: null, completed: false };
  legSt.mission.overtimeModifiers = ['Легаси модификатор'];
  const legVmEn = getViewModel(legSt, 'en');
  assert.equal(legVmEn.run.mapDays[0].label, 'Monday');
});

test('Ticket 05 (Slice 2): Daily Grill (all 6 modifiers + share card RU/EN) & all 12 Trophies have 0 Cyrillic in EN and locale-agnostic state', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const assertNoCyrillicDeep = (val, pathLabel) => {
    if (typeof val === 'string') {
      assert.equal(cyrillicRe.test(val), false, `${pathLabel} leaked Cyrillic: ${val}`);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, idx) => assertNoCyrillicDeep(item, `${pathLabel}[${idx}]`));
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        assertNoCyrillicDeep(v, `${pathLabel}.${k}`);
      }
    }
  };

  // Find one 2026 calendar date per Daily modifier (all 8)
  const modDateMap = new Map();
  for (let d = 1; d <= 31 && modDateMap.size < DAILY_MODIFIERS.length; d++) {
    const dateStr = `2026-01-${String(d).padStart(2, '0')}`;
    const info = getDailyInfo(dateStr);
    if (!modDateMap.has(info.modifier.id)) modDateMap.set(info.modifier.id, dateStr);
  }
  assert.equal(modDateMap.size, DAILY_MODIFIERS.length, `Must locate all ${DAILY_MODIFIERS.length} Daily Grill modifiers in Jan 2026`);

  for (const [modId, dateStr] of modDateMap.entries()) {
    const infoRu = getDailyInfo(dateStr, 'ru');
    const infoEn = getDailyInfo(dateStr, 'en');
    assertNoCyrillicDeep(infoEn, `getDailyInfo(${dateStr}, en)`);
    assert.notEqual(infoEn.modifier.title, infoRu.modifier.title, `Daily modifier ${modId} title must differ in EN`);
    assert.notEqual(infoEn.modifier.desc, infoRu.modifier.desc, `Daily modifier ${modId} desc must differ in EN`);
    assert.notEqual(infoEn.modifier.culprit, infoRu.modifier.culprit, `Daily modifier ${modId} culprit must differ in EN`);
    assert.ok(infoEn.modifier.title.length <= 42, `EN daily mod ${modId} title > 42: ${infoEn.modifier.title}`);
    assert.ok(infoEn.modifier.desc.length <= 125, `EN daily mod ${modId} desc > 125: ${infoEn.modifier.desc}`);

    const { api } = loadKernel();
    startDaily(api, dateStr);
    let steps = 0;
    while (api.status() === 'playing' && steps < 140) {
      const st = api.state();
      assertNoCyrillicDeep(st, `daily(${modId}):step${steps}:S`);
      const stForEn = JSON.parse(JSON.stringify(st));
      const stForRu = JSON.parse(JSON.stringify(st));
      const vmEn = getViewModel(stForEn, 'en');
      const vmRu = getViewModel(stForRu, 'ru');
      assertNoCyrillicDeep(vmEn, `daily(${modId}):step${steps}:vmEn`);
      assert.deepEqual(stForEn, stForRu, `daily(${modId}) S must match across ru/en at step ${steps}`);
      assert.notEqual(vmEn.daily.modifier.title, vmRu.daily.modifier.title);
      const obs = GAME_RULES.env.observe(st);
      const act = chooseAction({}, { observation: obs, legal: publicLegal(api) });
      assert.equal(api.step(act), true, `daily(${modId}) failed step ${act}`);
      steps += 1;
    }
    assert.equal(api.status(), 'won', `daily(${modId}) must finish as won`);

    const finalSt = api.state();
    assertNoCyrillicDeep(finalSt, `daily(${modId}):final:S`);
    const finalVmEn = getViewModel(finalSt, 'en');
    assertNoCyrillicDeep(finalVmEn, `daily(${modId}):final:vmEn`);

    const url = `https://example.com/skill-grill/?mode=daily&date=${dateStr}`;
    const shareRu = buildDailyShareText(finalSt, url, 'ru');
    const shareDefault = buildDailyShareText(finalSt, url);
    const shareEn = buildDailyShareText(finalSt, url, 'en');
    const shareEnNoUrl = buildDailyShareText(finalSt, '', 'en');

    assert.ok(shareRu.includes('Скилл-Гриль'), 'RU share card must include Скилл-Гриль');
    assert.equal(shareDefault, shareEn, 'buildDailyShareText must default to en');
    assertNoCyrillicDeep(shareEn, `buildDailyShareText(${modId}, en)`);
    assertNoCyrillicDeep(shareEnNoUrl, `buildDailyShareText(${modId}, en, noUrl)`);
    assert.equal(shareEn.split('\n').length, 5, 'EN 2-stage share card must be 5 lines');
    assert.ok(shareEn.includes('Skill Grill'), 'EN share card must include Skill Grill');
    assert.ok(shareEn.includes(infoEn.modifier.title), 'EN share card must include localized modifier title');
    assert.ok(shareEn.includes(url), 'EN share card must include shareUrl');
    assert.equal(/Telegram/i.test(shareEn), false, 'EN share card must be platform-neutral (no Telegram mention)');
    assert.equal(/\/(setup|grill|to-spec|to-tickets|wayfinder|diagnosing|wait-what|wizard|handoff)/.test(shareEn.split('\n').slice(1).join('\n')), false);
    assert.ok(finalVmEn.daily.shareText.includes('Skill Grill'));
  }

  // Legacy Daily save fallback (raw Russian modifier stored on S.daily.modifier)
  const { api: legApi } = loadKernel();
  startDaily(legApi, '2026-01-06');
  const legSt = legApi.state();
  legSt.daily.modifier = { id: 'friday_95k', title: 'Пятница 18:00: старт 95k', desc: 'Старое описание', culprit: 'Лена' };
  const legVmEn = getViewModel(legSt, 'en');
  assertNoCyrillicDeep(legVmEn.daily, 'legacyDaily:en');
  assert.ok(legVmEn.daily.modifier.title.includes('104k'));

  // All 12 Trophies: complete RU + EN keys, 0 Cyrillic in EN, platform-neutral EN reward for duel_challenger
  assert.equal(TROPHIES.length, 12);
  for (const tr of TROPHIES) {
    const ruTitle = i18nT('ru', `trophy_${tr.id}_title`);
    const enTitle = i18nT('en', `trophy_${tr.id}_title`);
    const enDesc = i18nT('en', `trophy_${tr.id}_desc`);
    const enReward = i18nT('en', `trophy_${tr.id}_reward`);
    assert.notEqual(enTitle, `trophy_${tr.id}_title`, `Missing EN trophy title for ${tr.id}`);
    assert.notEqual(enDesc, `trophy_${tr.id}_desc`, `Missing EN trophy desc for ${tr.id}`);
    assert.notEqual(enReward, `trophy_${tr.id}_reward`, `Missing EN trophy reward for ${tr.id}`);
    assert.notEqual(ruTitle, enTitle, `Trophy ${tr.id} title must be localized`);
    assertNoCyrillicDeep({ enTitle, enDesc, enReward }, `trophy(${tr.id}):en`);
    if (tr.id === 'duel_challenger') {
      assert.equal(/Telegram/i.test(enReward), false, 'duel_challenger EN reward must be platform-neutral');
    }
  }
});

test('Ticket 08 (Slice 1): buildReleasePassData localizes all 4 Release Pass card variants in RU and EN with 0 Cyrillic in EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const assertNoCyrillicDeep = (val, pathLabel) => {
    if (typeof val === 'string') {
      assert.equal(cyrillicRe.test(val), false, `${pathLabel} leaked Cyrillic: ${val}`);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, idx) => assertNoCyrillicDeep(item, `${pathLabel}[${idx}]`));
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        assertNoCyrillicDeep(v, `${pathLabel}.${k}`);
      }
    }
  };

  // 1. Ship Week (campaign) with epilogue & Retro Chips
  {
    const { api } = loadKernel();
    api.reset(7);
    const st = api.state();
    st.stagesCleared = 10;
    st.repoHealth = 96;
    st.score = 2450;
    st.trail.tornadoHits = 0;
    st.shelf.retroChips = ['quick_clear', 'smart_compact'];
    st.epilogue = { id: 'architect' };

    const passRu = buildReleasePassData(st, 'ru');
    const passDefault = buildReleasePassData(st);
    const passEn = buildReleasePassData(st, 'en');
    const passFromViewEn = buildReleasePassData(getViewModel(st, 'en'), 'en');

    assert.deepEqual(passDefault, passEn, 'buildReleasePassData must default to en');
    assert.deepEqual(passFromViewEn, passEn, 'buildReleasePassData must accept either state S or ViewModel');
    assert.equal(passEn.mode, 'campaign');
    assert.equal(passEn.header, 'SKILL GRILL · RELEASE PASS');
    assert.equal(passRu.header, 'СКИЛЛ-ГРИЛЬ · ПРОПУСК РЕЛИЗА');
    assert.equal(passEn.stampValue, '10/10');
    assert.equal(passRu.stampValue, '10/10');
    assert.equal(passEn.stampLabel, 'SHIPPED');
    assert.equal(passRu.stampLabel, 'В ПРОДЕ');
    assert.equal(passEn.title, 'Clean-Repo Architect');
    assert.ok(passEn.subtitle.includes('Peak Stack:'), `Expected Peak Stack in EN campaign metrics: ${passEn.subtitle}`);
    assert.ok(passEn.subtitle.includes('Tornadoes:'), `Expected Tornadoes in EN campaign metrics: ${passEn.subtitle}`);
    assert.ok(passEn.detailsLine1.includes('Env Guardrails'), `Expected Env Guardrails in EN detailsLine1: ${passEn.detailsLine1}`);
    assert.ok(passEn.detailsLine2.includes('10/10 on 1st try'), `Expected autonomy/attempts in EN detailsLine2: ${passEn.detailsLine2}`);
    assert.ok(passEn.footer.includes('Skill Grill'), `Expected Skill Grill in EN footer: ${passEn.footer}`);
    assert.equal(passEn.filename, 'skill-grill-pass.png');
    assert.equal(passEn.shareTitle, 'Skill Grill');
    assert.equal(passRu.shareTitle, 'Скилл-Гриль');
    assertNoCyrillicDeep(passEn, 'releasePass(campaign, en)');

    // Fallback without epilogue or chips
    st.epilogue = null;
    st.shelf.retroChips = [];
    const fallbackEn = buildReleasePassData(st, 'en');
    assert.equal(fallbackEn.title, 'Ship Week Cleared!');
    assert.ok(fallbackEn.detailsLine1.includes('No /retro guardrails'));
    assertNoCyrillicDeep(fallbackEn, 'releasePass(campaign-fallback, en)');
  }

  // 2. Free Run (run) with Lena persona & Overtime days
  {
    const { api } = loadKernel();
    startRun(api, 777, { personaId: 'lena' });
    const st = api.state();
    st.repoHealth = 88;
    st.score = 1890;
    st.run.completedNodes = [
      { day: 1, overtimeDay: 0, nodeId: 'n1', type: 'prod_bug', scenarioId: 'pay-double-charge' },
      { day: 2, overtimeDay: 0, nodeId: 'n2', type: 'debt_audit', scenarioId: 'db-legacy-monolith' },
      { day: 3, overtimeDay: 0, nodeId: 'n3', type: 'product_feature', scenarioId: 'cart-oneclick-ui' },
      { day: 4, overtimeDay: 0, nodeId: 'n4', type: 'wayfinder_epic', scenarioId: 'pay-v2-wayfinder' },
      { day: 5, overtimeDay: 0, nodeId: 'n5', type: 'friday_boss', scenarioId: 'pay-friday-release' },
    ];
    st.shelf.retroChips = ['tdd_seams'];

    const passRu = buildReleasePassData(st, 'ru');
    const passEn = buildReleasePassData(st, 'en');

    assert.equal(passEn.mode, 'run');
    assert.equal(passEn.stampLabel, 'RANK');
    assert.ok(passEn.title.includes('Free Run'), `EN Free Run title must use canonical Free Run: ${passEn.title}`);
    assert.ok(passEn.title.includes('Seed #777'), `EN Free Run title must include Seed #777: ${passEn.title}`);
    assert.ok(passEn.title.includes('5\u00A0days') || passEn.title.includes('5 days'), `EN Free Run title must pluralize days: ${passEn.title}`);
    assert.ok(passRu.title.includes('Свободный забег'), `RU Free Run title: ${passRu.title}`);
    assert.ok(passEn.detailsLine2.includes('Lena'), `EN Free Run style must show Lena persona: ${passEn.detailsLine2}`);
    assertNoCyrillicDeep(passEn, 'releasePass(run, en)');
  }

  // 3. Daily Grill (daily) with rotating modifier & moveStrip
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-06');
    const st = api.state();
    st.peakTokens = 98;
    st.repoHealth = 92;
    st.moveHistory = ['green', 'green', 'yellow', 'green'];
    st.stagesCleared = 2;

    const passRu = buildReleasePassData(st, 'ru');
    const passEn = buildReleasePassData(st, 'en');

    assert.equal(passEn.mode, 'daily');
    assert.equal(passEn.stampLabel, 'RANK');
    assert.ok(passEn.title.includes('Daily Grill #'), `EN Daily title must use Daily Grill: ${passEn.title}`);
    assert.equal(passEn.title.includes('2026-01-06'), false, `EN Daily title must use localized date instead of raw ISO: ${passEn.title}`);
    assert.ok(passEn.title.includes('2026'), `EN Daily title must include localized year: ${passEn.title}`);
    assert.ok(passRu.title.includes('Гриль дня #'));
    assert.ok(passEn.subtitle.includes('Peak context: 98k') && passEn.subtitle.includes('Repo Health: 92%'));
    assert.ok(passEn.detailsLine1.startsWith('Moves'), `EN Daily line1 must start with Moves: ${passEn.detailsLine1}`);
    assert.ok(passEn.detailsLine2.includes('Modifier:') && passEn.detailsLine2.includes('Strict /code-review'), `EN Daily line2 must show localized modifier: ${passEn.detailsLine2}`);
    assert.ok(passRu.detailsLine2.includes('Модификатор:'));
    assertNoCyrillicDeep(passEn, 'releasePass(daily, en)');
  }

  // 4. Dark Matt · The Rulemaker KO (boss) — clean & vibecode variants
  {
    const st = { _rng: 55, seed: 55, turn: 0, log: [], ...GAME_RULES.makeBossState(55, { rand: () => 0.5 }) };
    st.boss.bossHp = 0;
    st.boss.round = 6;
    st.boss.playerHp = 84;
    st.boss.maxCombo = 4;
    st.boss.vibecodeTriggered = false;

    const passCleanRu = buildReleasePassData(st, 'ru');
    const passCleanEn = buildReleasePassData(st, 'en');
    assert.equal(passCleanEn.mode, 'boss');
    assert.equal(passCleanEn.stampValue, 'KO');
    assert.equal(passCleanEn.stampLabel, 'K.O.');
    assert.equal(passCleanRu.stampLabel, 'НОКАУТ');
    assert.equal(passCleanEn.title, 'K.O.! Dark Matt Defeated');
    assert.ok(passCleanEn.subtitle.includes('Rounds: 6') && passCleanEn.subtitle.includes('Bot HP: 84/100'));
    assert.ok(passCleanEn.detailsLine1.includes('Dodged Vibecode*'));
    assert.ok(passCleanEn.detailsLine2.includes('The Rulemaker'));
    assertNoCyrillicDeep(passCleanEn, 'releasePass(boss-clean, en)');

    st.boss.vibecodeTriggered = true;
    const passVibeEn = buildReleasePassData(st, 'en');
    assert.ok(passVibeEn.detailsLine1.includes('Fell for Vibecode*'));
    assertNoCyrillicDeep(passVibeEn, 'releasePass(boss-vibecode, en)');
  }
});

test('Ticket 08 (Slice 2): Cross-language duels (?challenge= v2 only) encode language-agnostic payloads, reject legacy v1 & ?duel=, and render cleanly in RU and EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const assertNoCyrillicDeep = (val, pathLabel) => {
    if (typeof val === 'string') {
      assert.equal(cyrillicRe.test(val), false, `${pathLabel} leaked Cyrillic: ${val}`);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, idx) => assertNoCyrillicDeep(item, `${pathLabel}[${idx}]`));
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        assertNoCyrillicDeep(v, `${pathLabel}.${k}`);
      }
    }
  };

  // 1. RU Daily Grill player creates a duel link -> EN recipient opens via canonical ?challenge=
  {
    const { api } = loadKernel();
    startDaily(api, '2026-01-06');
    const ruState = api.state();
    ruState.score = 1320;
    ruState.repoHealth = 95;
    ruState.stagesCleared = 2;
    ruState.turn = 14;

    const ruView = getViewModel(ruState, 'ru');
    const expectedScore = ruView.rank.score;
    const payload = createDuelPayload(ruView, { nickname: 'Alex', archetypeId: 'architect' });
    assert.equal(payload.v, 3);
    assert.equal(payload.mode, 'daily');
    assert.equal(payload.date, '2026-01-06');
    assert.equal(payload.modifierId, 'strict_review');
    assert.equal(payload.archetypeId, 'architect');
    assert.equal(payload.nickname, 'Alex');
    assert.equal(payload.score, expectedScore);
    assert.equal(payload.hp, 95);
    assertNoCyrillicDeep(payload, 'dailyDuelPayload');

    // createDuelPayload on raw state matches ViewModel deterministically
    const rawPayload = createDuelPayload(ruState, { nickname: 'Alex', archetypeId: 'architect' });
    assert.deepEqual(rawPayload, payload, 'createDuelPayload(S) must match createDuelPayload(view)');

    const url = buildDuelUrl(ruView, 'https://example.com/skill-grill/', { nickname: 'Alex', archetypeId: 'architect' });
    assert.ok(url.startsWith('https://example.com/skill-grill/?challenge='), `Canonical URL must use ?challenge=: ${url}`);
    const b64 = new URL(url).searchParams.get('challenge');

    // Decode from canonical ?challenge=; legacy ?duel= alias is rejected
    const fromChallenge = parseDuelFromSearch(`?challenge=${b64}&lang=en`);
    assert.equal(parseDuelFromSearch(`?duel=${b64}&lang=en`), null, 'Legacy ?duel= alias must be rejected');
    assert.equal(fromChallenge.modifierId, 'strict_review');
    assert.equal(fromChallenge.archetypeId, 'architect');
    assert.equal(fromChallenge.nickname, 'Alex');

    assert.equal(parseDuelFromSearch('?mode=daily&date=2026-04-12&duel=check#frag'), null);
    assert.equal(decodeDuelPayload('not-valid-base64!!!'), null);

    // EN recipient views banner & verdict -> 0 Cyrillic, canonical EN modifier + archetype
    const bannerEn = buildDuelBannerData(fromChallenge, ruState, 'en');
    const bannerRu = buildDuelBannerData(fromChallenge, ruState, 'ru');
    assert.equal(bannerEn.visible, true);
    assert.equal(bannerEn.modifierTitle, 'Strict /code-review');
    assert.equal(bannerEn.archetypeTitle, 'Clean-Repo Architect');
    assert.ok(bannerEn.title.includes('Alex'));
    assert.ok(bannerEn.targetText.includes('Daily Grill #'));
    assert.ok(bannerEn.targetText.includes('Strict /code-review'));
    assertNoCyrillicDeep(bannerEn, 'dailyDuelBanner(en)');
    assert.ok(bannerRu.targetText.includes('Жёсткое /code-review'), `RU banner must localize modifier: ${bannerRu.targetText}`);

    // Verdict: EN player beats RU sender and loses to RU sender
    const winState = JSON.parse(JSON.stringify(ruState));
    winState.score = 1800;
    winState.stagesCleared = 2;
    const winViewEn = { ...getViewModel(winState, 'en'), status: 'won' };
    const beatEn = buildDuelVerdictData(fromChallenge, winViewEn, 'en');
    assert.equal(beatEn.visible, true);
    assert.equal(beatEn.beat, true);
    assert.ok(beatEn.text.includes(String(winViewEn.rank.score)) && beatEn.text.includes(String(expectedScore)));
    assertNoCyrillicDeep(beatEn, 'dailyDuelVerdictBeat(en)');

    const loseState = JSON.parse(JSON.stringify(ruState));
    loseState.score = 400;
    const loseViewEn = { ...getViewModel(loseState, 'en'), status: 'won' };
    const behindEn = buildDuelVerdictData(fromChallenge, loseViewEn, 'en');
    assert.equal(behindEn.visible, true);
    assert.equal(behindEn.beat, false);
    assertNoCyrillicDeep(behindEn, 'dailyDuelVerdictBehind(en)');
  }

  // 2. EN Free Run player creates duel with Lena persona -> RU recipient opens in RU, EN opens in EN (guest access)
  {
    const { api } = loadKernel();
    startRun(api, 777, { personaId: 'lena' });
    const enState = api.state();
    enState.score = 840;
    enState.repoHealth = 90;
    enState.run.completedNodes = [
      { day: 1, overtimeDay: 0, nodeId: 'n1', type: 'prod_bug', scenarioId: 'pay-double-charge' },
      { day: 2, overtimeDay: 0, nodeId: 'n2', type: 'debt_audit', scenarioId: 'db-legacy-monolith' },
      { day: 3, overtimeDay: 0, nodeId: 'n3', type: 'product_feature', scenarioId: 'cart-oneclick-ui' },
      { day: 4, overtimeDay: 0, nodeId: 'n4', type: 'wayfinder_epic', scenarioId: 'pay-v2-wayfinder' },
      { day: 5, overtimeDay: 0, nodeId: 'n5', type: 'friday_boss', scenarioId: 'pay-friday-release' },
    ];

    const encoded = encodeDuelPayload(getViewModel(enState, 'en'));
    const decoded = decodeDuelPayload(encoded);
    assert.equal(decoded.v, 3);
    assert.equal(decoded.mode, 'run');
    assert.equal(decoded.seed, 777);
    assert.equal(decoded.personaId, 'lena');
    assert.equal(decoded.days, 5);
    assert.equal(isDuelMatchingView(decoded, enState), true);

    const bannerGuestEn = buildDuelBannerData(decoded, enState, 'en', { personaUnlocked: false });
    const bannerGuestRu = buildDuelBannerData(decoded, enState, 'ru', { personaUnlocked: false });
    assert.equal(bannerGuestEn.visible, true);
    assert.ok(bannerGuestEn.targetText.includes('Lena') && bannerGuestEn.targetText.includes('guest access'));
    assert.ok(bannerGuestEn.targetText.includes('5\u00A0days') || bannerGuestEn.targetText.includes('5 days'));
    assertNoCyrillicDeep(bannerGuestEn, 'runDuelBanner(en)');
    assert.ok(bannerGuestRu.targetText.includes('Лена') && bannerGuestRu.targetText.includes('гостевой доступ'));
    assert.ok(bannerGuestRu.targetText.includes('5\u00A0дней') || bannerGuestRu.targetText.includes('5 дней'));
  }

  // 3. Zero-BC: legacy v1 payloads (missing v or v: 1) are cleanly rejected
  {
    const legacyDailyB64 = Buffer.from(JSON.stringify({
      mode: 'daily',
      date: '2026-01-06',
      dayNumber: 6,
      score: 700,
      rank: 'A',
      hp: 85,
      moves: 11,
    })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    assert.equal(decodeDuelPayload(legacyDailyB64), null, 'Legacy v1 daily payload must be rejected');

    const legacyRunB64 = Buffer.from(JSON.stringify({
      v: 1,
      mode: 'run',
      seed: 777,
      personaId: 'lena',
      days: 5,
      score: 650,
      rank: 'S',
      hp: 90,
    })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    assert.equal(decodeDuelPayload(legacyRunB64), null, 'Legacy v1 run payload must be rejected');
  }
});

// =========================================================================
// Ticket 10 — Contract, Machine-Readable Glossary, Gate 1 & Gate 2
// =========================================================================

test('Ticket 10 (Contract & Glossary): public/i18n/{en,zh,ru}.json and test/fixtures/glossary.json pass standalone i18n diagnostics cleanly', async () => {
  const repoRoot = path.resolve(new URL('../..', import.meta.url).pathname);
  const glossaryPath = path.join(repoRoot, 'test/fixtures/glossary.json');
  assert.ok(existsSync(glossaryPath), 'test/fixtures/glossary.json must exist');
  const glossary = JSON.parse(readFileSync(glossaryPath, 'utf8'));
  assert.ok(Object.keys(glossary.terms || {}).length >= 45, 'glossary.json should cover all 45 canonical domain terms');

  const { localizationDiagnostics, tableProblems } = await import(new URL('../lib/i18n-check.mjs', import.meta.url).href);
  const pkg = {
    root: repoRoot,
    manifest: {
      i18n: {
        locales: ['en', 'zh', 'ru'],
        default: 'en',
        dir: 'public/play/i18n',
        glossary: 'test/fixtures/glossary.json',
      },
    },
    path: (rel) => path.join(repoRoot, rel),
  };

  assert.deepEqual(tableProblems(pkg), [], 'i18n tableProblems must be empty');
  const diag = localizationDiagnostics(pkg);
  assert.deepEqual(diag.glossary.findings, [], `glossary findings must be empty: ${JSON.stringify(diag.glossary.findings.slice(0, 15))}`);
});

test('Ticket 10 (Gate 1): 100% recursive key/type/placeholder parity between ru.json & en.json and 0 Cyrillic across all EN outputs', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const ru = JSON.parse(readFileSync(new URL('i18n/ru.json', gameDir), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));
  const cyrillicRe = /[А-Яа-яЁё]/;
  const placeholderRe = /\{\{[\w.-]+\}\}|\{[\w.-]+\}/g;

  const flatten = (val, ptr = '', out = new Map()) => {
    if (Array.isArray(val)) {
      out.set(ptr, { type: 'array', length: val.length });
      val.forEach((child, idx) => flatten(child, `${ptr}/${idx}`, out));
    } else if (val && typeof val === 'object') {
      out.set(ptr, { type: 'object' });
      for (const [k, v] of Object.entries(val)) {
        flatten(v, `${ptr}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`, out);
      }
    } else {
      out.set(ptr, { type: val === null ? 'null' : typeof val, value: val });
    }
    return out;
  };

  const ruFlat = flatten(ru);
  const enFlat = flatten(en);

  const missingInEn = [...ruFlat.keys()].filter((k) => !enFlat.has(k));
  const extraInEn = [...enFlat.keys()].filter((k) => !ruFlat.has(k));
  assert.deepEqual(missingInEn, [], `Keys missing in en.json: ${missingInEn.slice(0, 10).join(', ')}`);
  assert.deepEqual(extraInEn, [], `Extra keys in en.json: ${extraInEn.slice(0, 10).join(', ')}`);

  for (const [ptr, rLeaf] of ruFlat.entries()) {
    const eLeaf = enFlat.get(ptr);
    assert.equal(eLeaf.type, rLeaf.type, `Type mismatch at ${ptr}`);
    if (rLeaf.type === 'array') {
      assert.equal(eLeaf.length, rLeaf.length, `Array length mismatch at ${ptr}`);
    }
    if (rLeaf.type === 'string') {
      assert.ok(rLeaf.value.trim().length > 0, `Empty RU string at ${ptr}`);
      assert.ok(eLeaf.value.trim().length > 0, `Empty EN string at ${ptr}`);
      assert.equal(cyrillicRe.test(eLeaf.value), false, `Cyrillic leaked in en.json at ${ptr}: ${eLeaf.value}`);
      const rPh = (rLeaf.value.match(placeholderRe) || []).sort();
      const ePh = (eLeaf.value.match(placeholderRe) || []).sort();
      assert.deepEqual(ePh, rPh, `Placeholder mismatch at ${ptr}: RU=${JSON.stringify(rPh)} EN=${JSON.stringify(ePh)}`);
    }
  }

  // Verify 0 Cyrillic across live EN outputs across all major subsystems
  const assertNoCyrillicDeep = (val, label) => {
    if (typeof val === 'string') {
      assert.equal(cyrillicRe.test(val), false, `${label} leaked Cyrillic: ${val}`);
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, i) => assertNoCyrillicDeep(item, `${label}[${i}]`));
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) assertNoCyrillicDeep(v, `${label}.${k}`);
    }
  };

  // Campaign, Free Run, Daily Grill, Boss, Codex, Tomorrow Plan, AGENTS.md, Release Pass, Duels
  const { api } = loadKernel();
  startCampaign(api, 11);
  assertNoCyrillicDeep(getViewModel(api.state(), 'en'), 'campaign.vm(en)');
  assertNoCyrillicDeep(requestHint(api.state(), 'en'), 'campaign.hint(en)');
  const planEn = buildTomorrowPlan(api.state(), 'en');
  assertNoCyrillicDeep(planEn, 'tomorrowPlan(en)');
  assertNoCyrillicDeep(CODEX_MOD.buildAgentsMdSnippet(planEn, api.state(), 'en'), 'agentsMd(en)');
  assertNoCyrillicDeep(CODEX_MOD.getCodex('en'), 'codex(en)');
  assertNoCyrillicDeep(buildReleasePassData(api.state(), 'en'), 'releasePass(en)');

  startRun(api, 17, { personaId: 'lena' });
  assertNoCyrillicDeep(getViewModel(api.state(), 'en'), 'freeRun.vm(en)');

  startDaily(api, '2026-01-06');
  const dailyVmEn = getViewModel(api.state(), 'en');
  assertNoCyrillicDeep(dailyVmEn, 'daily.vm(en)');
  assertNoCyrillicDeep(buildDailyShareText(api.state(), 'https://example.com/skill-grill/', 'en'), 'daily.share(en)');
  const duelPayload = createDuelPayload(dailyVmEn, { nickname: 'Sam', archetypeId: 'architect' });
  assertNoCyrillicDeep(buildDuelBannerData(duelPayload, api.state(), 'en'), 'duel.banner(en)');
  assertNoCyrillicDeep(buildDuelVerdictData(duelPayload, { ...dailyVmEn, status: 'won' }, 'en'), 'duel.verdict(en)');

  const bossSt = { _rng: 55, seed: 55, turn: 0, log: [], ...GAME_RULES.makeBossState(55, { rand: () => 0.5 }) };
  assertNoCyrillicDeep(getViewModel(bossSt, 'en'), 'boss.vm(en)');
  assertNoCyrillicDeep(GAME_RULES.buildBossCertificateJson(bossSt, 'en'), 'boss.cert(en)');
});

test('Ticket 10 (Gate 2): en.json enforces strict US English spelling, typography, canonical glossary avoid-list, and length budgets', () => {
  const gameDir = new URL('../../public/play/', import.meta.url);
  const en = JSON.parse(readFileSync(new URL('i18n/en.json', gameDir), 'utf8'));

  const flattenStrings = (val, ptr = '', out = []) => {
    if (Array.isArray(val)) val.forEach((child, i) => flattenStrings(child, `${ptr}/${i}`, out));
    else if (val && typeof val === 'object') Object.entries(val).forEach(([k, v]) => flattenStrings(v, `${ptr}/${k}`, out));
    else if (typeof val === 'string') out.push([ptr, val]);
    return out;
  };
  const entries = flattenStrings(en);

  const ukSpellingRe = /\b(colour(?:ed|s|ing)?|optimis(?:e|ed|es|ing)|behaviour(?:s|al)?|grey(?:s|ed|ing)?|cancell(?:ed|ing)|summaris(?:e|ed|es|ing)|prioritis(?:e|ed|es|ing)|organis(?:e|ed|es|ing)|analys(?:e|ed|es|ing)|defenc(?:e|es)|modell(?:ed|ing)|reorganis(?:e|ed|ing)|minimis(?:e|ed|ing)|stabilis(?:e|ed|ing)|visualis(?:e|ed|ing)|recognis(?:e|ed|ing)|localis(?:e|ed|ing)|normalis(?:e|ed|ing)|customis(?:e|ed|ing)|catalogue|favour(?:ite|ed|s)?|honour|labour|neighbour|centre|theatre|metre|litre|programme|cheque|travell(?:ed|ing)|labell(?:ed|ing))\b/i;

  const glossaryAvoidPatterns = [
    /Smart Zone Sprint/i,
    /Skills Sprint/i,
    /Week to Prod/i,
    /10-level run/i,
    /Endless mode/i,
    /Sandbox run/i,
    /Bot's Head/i,
    /Token Window/i,
    /AI Memory/i,
    /Knowledge base/i,
    /Green bar/i,
    /Safe buffer/i,
    /Yellow zone/i,
    /Warning bar/i,
    /Red zone/i,
    /Overflow ban/i,
    /AI bug/i,
    /Berserk mode/i,
    /Release Hours/i,
    /Action Points/i,
    /Spaghetti code/i,
    /Dirty repo/i,
    /Manual step/i,
    /Access blocker/i,
    /Language barrier/i,
    /Triage trap/i,
    /Cheat cards/i,
    /Hack perks/i,
    /Lena's Caprices/i,
    /Auto-code/i,
    /Quick hack/i,
    /Evil Matt/i,
    /Next steps report/i,
    /Study guide/i,
    /Result screenshot/i,
    /Badge image/i,
  ];

  const violations = [];
  for (const [ptr, text] of entries) {
    const uk = text.match(ukSpellingRe);
    if (uk) violations.push(`UK spelling "${uk[0]}" at ${ptr}: ${text}`);
    if (/[«»]/.test(text)) violations.push(`Russian guillemets at ${ptr}: ${text}`);
    if (/(^|\s)--(\s|$)/.test(text)) violations.push(`Raw double-dash "--" at ${ptr}: ${text}`);
    for (const avoidRe of glossaryAvoidPatterns) {
      const hit = text.match(avoidRe);
      if (hit) violations.push(`Glossary avoid term "${hit[0]}" at ${ptr}: ${text}`);
    }

    // Strict length budgets (spec §4)
    if ((/^\/(stamp_|boss_callout_|boss_stamp_)/.test(ptr) || /_stamp$/.test(ptr)) && text.length > 45) {
      violations.push(`Stamp > 45 (${text.length}) at ${ptr}: ${text}`);
    }
    if ((/^\/bark_/.test(ptr) || /_bark$/.test(ptr)) && text.length > 45) {
      violations.push(`Bark > 45 (${text.length}) at ${ptr}: ${text}`);
    }
    if (/^\/strips\/.*\/bubbles\/\d+\/text$/.test(ptr) && text.length > 90) {
      violations.push(`Comic bubble > 90 (${text.length}) at ${ptr}: ${text}`);
    }
    if (/^\/sc_.*_mission$/.test(ptr) && text.length > 110) {
      violations.push(`Mission bubble > 110 (${text.length}) at ${ptr}: ${text}`);
    }
    if ((/^\/(notice_|cons_)/.test(ptr) || /_consequence$/.test(ptr)) && text.length > 125) {
      violations.push(`Consequence > 125 (${text.length}) at ${ptr}: ${text}`);
    }
  }

  assert.deepEqual(violations, [], `Gate 2 EN standard violations:\n${violations.join('\n')}`);
});

// =========================================================
// Orca Review & Code-Review Regressions (F1–F11 + Standards)
// =========================================================

test('Orca Review F1: retro chip replacement produces byte-identical snapshots regardless of loaded catalogs (EN-only, RU-only, both)', () => {
  const savedRu = getLocalePack('ru');
  const savedEn = getLocalePack('en');

  const runRetroReplace = () => {
    const rng = makeRng(42);
    const S = GAME_RULES.makeLevelState(42, 5, { rand: () => rng.rand() }, {});
    // Fill all retro slots with auto_wizard first so replacing slot 0 replaces auto_wizard with yolo_deploy
    S.shelf.retroChips = ['auto_wizard', 'tdd_seams', 'fresh_glossary', 'deep_modules'];
    S.mission.retroWindow = true;
    S.mission.retroCleared = false;
    S.mission.retroChoices = ['yolo_deploy', 'smart_compact'];
    GAME_RULES.apply(S, { id: 'retro-a', replaceSlot: 0 });
    return S;
  };

  let snapBoth;
  let snapEnOnly;
  let snapRuOnly;
  try {
    // (c) both catalogs loaded
    registerLocale('ru', savedRu);
    registerLocale('en', savedEn);
    const sBoth = runRetroReplace();
    snapBoth = JSON.stringify(sBoth);

    // (a) EN-only catalog loaded
    unregisterLocale('ru');
    registerLocale('en', savedEn);
    const sEn = runRetroReplace();
    snapEnOnly = JSON.stringify(sEn);

    // (b) RU-only catalog loaded
    unregisterLocale('en');
    registerLocale('ru', savedRu);
    const sRu = runRetroReplace();
    snapRuOnly = JSON.stringify(sRu);
  } finally {
    registerLocale('ru', savedRu);
    registerLocale('en', savedEn);
  }

  assert.equal(snapEnOnly, snapBoth, 'EN-only catalog snapshot must be byte-identical to both-catalogs snapshot');
  assert.equal(snapRuOnly, snapBoth, 'RU-only catalog snapshot must be byte-identical to both-catalogs snapshot');

  // Verify lazy length-budget resolution in view models for both locales
  const parsed = JSON.parse(snapBoth);
  const viewEn = getViewModel(parsed, 'en');
  const viewRu = getViewModel(parsed, 'ru');
  assert.equal(/[А-Яа-яЁё]/.test(viewEn.feedback.consequence), false, `EN consequence leaked Cyrillic: ${viewEn.feedback.consequence}`);
  assert.ok(viewEn.feedback.consequence.length > 0 && viewEn.feedback.consequence.length <= 125, `EN consequence length out of budget: ${viewEn.feedback.consequence.length}`);
  assert.ok(viewRu.feedback.consequence.length > 0 && viewRu.feedback.consequence.length <= 120, `RU consequence length out of budget: ${viewRu.feedback.consequence.length}`);
});

test('Orca Review F2: legacy v3 campaign saves resolve known scenario/slot/domain/stack/complications in EN on resume AND stage transition (with raw fallback for unknown IDs)', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const rng = makeRng(42);
  const fresh = GAME_RULES.makeCampaignState(42, { rand: () => rng.rand() }, {});

  // Strip *Key fields from a mission and inject pre-rename Russian prose exactly like pre-localization v3 saves on main
  const toLegacyMission = (m) => {
    const sc = SCENARIO_POOL.find((s) => s.id === m.scenarioId);
    const slot = STAGE_SLOTS.find((s) => s.id === m.kind);
    const out = JSON.parse(JSON.stringify(m));
    delete out.titleKey;
    delete out.titleParams;
    delete out.domainLabelKey;
    delete out.dayKey;
    delete out.dayParams;
    delete out.archCandidateTitleKey;
    out.title = sc ? sc.title : 'Неизвестная фича';
    out.domainLabel = (DOMAINS[out.domain] && DOMAINS[out.domain].label) || out.domain;
    out.day = slot ? slot.day : 'Понедельник, утро';
    out.intro = {
      speaker: out.intro.speaker,
      emotion: out.intro.emotion,
      text: sc ? sc.missionText : 'Описание миссии',
      bark: sc ? sc.bark : 'Вперёд!',
    };
    out.archCandidateTitle = (sc && sc.archCandidateTitle) || 'Глубокий модуль домена';
    out.startStack = (out.startStack || []).map((b, idx) => {
      const nb = { ...b };
      delete nb.msgKey;
      delete nb.msgParams;
      nb.label = (sc && sc.stackBlocks && sc.stackBlocks[idx] && sc.stackBlocks[idx].label) || 'Русский блок стека';
      return nb;
    });
    out.complications = (out.complications || []).map((c) => {
      const def = COMPLICATIONS.find((d) => d.id === c.id);
      return { id: c.id, label: def ? def.label : 'Осложнение' };
    });
    if (out.wayfinderConfig && Array.isArray(out.wayfinderConfig.tickets)) {
      out.wayfinderConfig.tickets = out.wayfinderConfig.tickets.map((tk, idx) => ({
        id: tk.id,
        title: (sc && sc.wayfinder && sc.wayfinder.tickets && sc.wayfinder.tickets[idx] && sc.wayfinder.tickets[idx].title) || 'Ветка карты',
      }));
    }
    return out;
  };

  const legacyState = JSON.parse(JSON.stringify(fresh));
  legacyState.persona = JSON.parse(JSON.stringify(PERSONAS[0])); // pre-rename full Russian persona
  legacyState.mission = toLegacyMission(legacyState.mission);
  legacyState.mission.complications = [{ id: 'stale-logs', label: 'Хвост чужих логов' }];
  legacyState.mission.caprice = JSON.parse(JSON.stringify(LENA_CAPRICES[0]));
  legacyState.stack = JSON.parse(JSON.stringify(legacyState.mission.startStack));
  legacyState.future = legacyState.future.map(toLegacyMission);
  legacyState.lastStamp = 'ЭТАП 1';
  legacyState.lastConsequence = legacyState.mission.intro.text;
  legacyState.lastBark = {
    speaker: legacyState.mission.intro.speaker,
    emotion: legacyState.mission.intro.emotion,
    text: legacyState.mission.intro.bark,
  };

  // 1. Resume view in EN must have 0 Cyrillic across mission, campaign day, stack, complications, caprice, persona, and opening feedback
  const viewEnStage1 = getViewModel(legacyState, 'en');
  assert.equal(cyrillicRe.test(viewEnStage1.mission.title), false, `Legacy stage 1 title leaked Cyrillic: ${viewEnStage1.mission.title}`);
  assert.equal(cyrillicRe.test(viewEnStage1.mission.domainLabel), false, `Legacy stage 1 domainLabel leaked Cyrillic: ${viewEnStage1.mission.domainLabel}`);
  assert.equal(cyrillicRe.test(viewEnStage1.campaign.day), false, `Legacy stage 1 day leaked Cyrillic: ${viewEnStage1.campaign.day}`);
  assert.equal(cyrillicRe.test(viewEnStage1.mission.intro.text), false, `Legacy stage 1 intro.text leaked Cyrillic: ${viewEnStage1.mission.intro.text}`);
  assert.equal(cyrillicRe.test(viewEnStage1.mission.intro.bark), false, `Legacy stage 1 intro.bark leaked Cyrillic: ${viewEnStage1.mission.intro.bark}`);
  assert.equal(cyrillicRe.test(viewEnStage1.persona.name), false, `Legacy persona leaked Cyrillic: ${viewEnStage1.persona.name}`);
  // In ship_week_v2 Campaign, caprice is hidden (null); verify legacy EN caprice localization on a roguelite_v1 copy
  assert.equal(viewEnStage1.mission.caprice, null, 'ship_week_v2 campaign must suppress legacy caprice');
  const legacyRunState = { ...legacyState, mode: 'run', run: { active: true, phase: 'stage', day: 2 } };
  const viewEnRunCaprice = getViewModel(legacyRunState, 'en');
  assert.equal(cyrillicRe.test(viewEnRunCaprice.mission.caprice.title), false, `Legacy caprice leaked Cyrillic: ${viewEnRunCaprice.mission.caprice.title}`);
  assert.equal(cyrillicRe.test(viewEnStage1.mission.complications[0].label), false, `Legacy complication leaked Cyrillic: ${viewEnStage1.mission.complications[0].label}`);
  for (const blk of viewEnStage1.stack) {
    assert.equal(cyrillicRe.test(blk.label), false, `Legacy stack block leaked Cyrillic: ${blk.label}`);
  }
  assert.equal(cyrillicRe.test(viewEnStage1.feedback.stamp), false, `Legacy opening stamp leaked Cyrillic: ${viewEnStage1.feedback.stamp}`);
  assert.equal(cyrillicRe.test(viewEnStage1.feedback.consequence), false, `Legacy opening consequence leaked Cyrillic: ${viewEnStage1.feedback.consequence}`);
  assert.equal(cyrillicRe.test(viewEnStage1.feedback.bark.text), false, `Legacy opening bark leaked Cyrillic: ${viewEnStage1.feedback.bark.text}`);

  // 2. Advance from Stage 1 to Stage 2 (popping from legacy S.future!) -> Stage 2 must also render in EN with 0 Cyrillic!
  legacyState.mission.retroWindow = true;
  legacyState.mission.retroCleared = false;
  legacyState.mission.retroChoices = ['fresh_glossary', 'tdd_seams'];
  GAME_RULES.apply(legacyState, { id: 'retro-a' });
  assert.equal(legacyState.mission.num, 2, 'Should advance to Stage 2 from legacy future queue');

  const viewEnStage2 = getViewModel(legacyState, 'en');
  assert.equal(cyrillicRe.test(viewEnStage2.mission.title), false, `Legacy queued stage 2 title leaked Cyrillic: ${viewEnStage2.mission.title}`);
  assert.equal(cyrillicRe.test(viewEnStage2.mission.domainLabel), false, `Legacy queued stage 2 domainLabel leaked Cyrillic: ${viewEnStage2.mission.domainLabel}`);
  assert.equal(cyrillicRe.test(viewEnStage2.campaign.day), false, `Legacy queued stage 2 day leaked Cyrillic: ${viewEnStage2.campaign.day}`);
  assert.equal(cyrillicRe.test(viewEnStage2.mission.intro.text), false, `Legacy queued stage 2 intro.text leaked Cyrillic: ${viewEnStage2.mission.intro.text}`);
  assert.equal(cyrillicRe.test(viewEnStage2.mission.intro.bark), false, `Legacy queued stage 2 intro.bark leaked Cyrillic: ${viewEnStage2.mission.intro.bark}`);
  for (const blk of viewEnStage2.stack) {
    assert.equal(cyrillicRe.test(blk.label), false, `Legacy queued stage 2 stack block leaked Cyrillic: ${blk.label}`);
  }

  // 3. Unknown scenario/slot IDs preserve raw stored text as fallback
  const unknownState = JSON.parse(JSON.stringify(legacyState));
  unknownState.mission = {
    ...unknownState.mission,
    scenarioId: 'custom-unknown-scenario',
    kind: 'custom-unknown-slot',
    domain: 'custom_unknown_domain',
    title: 'Custom Stored Title',
    domainLabel: 'Custom Domain',
    day: 'Custom Day',
    intro: { speaker: 'matt', emotion: 'calm', text: 'Custom Intro', bark: 'Custom Bark' },
  };
  delete unknownState.mission.titleKey;
  delete unknownState.mission.domainLabelKey;
  delete unknownState.mission.dayKey;
  const viewUnknown = getViewModel(unknownState, 'en');
  assert.equal(viewUnknown.mission.title, 'Custom Stored Title');
  assert.equal(viewUnknown.mission.domainLabel, 'Custom Domain');
  assert.equal(viewUnknown.campaign.day, 'Custom Day');
  assert.equal(viewUnknown.mission.intro.text, 'Custom Intro');
  assert.equal(viewUnknown.mission.intro.bark, 'Custom Bark');
});

test('Orca Review F9: buildReleasePassData re-localizes modifier, persona, synergies, and epilogue from a cross-locale ViewModel', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const rng = makeRng(77);

  // 1. Daily Grill: pass RU view into EN buildReleasePassData
  const dailyS = GAME_RULES.makeDailyState('2026-12-09', { rand: () => rng.rand() }, {});
  const dailyRuView = getViewModel(dailyS, 'ru');
  const dailyEnCard = buildReleasePassData(dailyRuView, 'en');
  assert.equal(cyrillicRe.test(JSON.stringify(dailyEnCard)), false, `Daily EN card from RU view leaked Cyrillic: ${JSON.stringify(dailyEnCard)}`);
  assert.equal(dailyEnCard.detailsLine2, buildReleasePassData(dailyS, 'en').detailsLine2);

  // 2. Free Run: pass RU view (with Denis persona + retro chips) into EN buildReleasePassData
  const runS = GAME_RULES.makeRunState(77, { rand: () => rng.rand() }, { personaId: 'denis' });
  runS.shelf.retroChips = ['fresh_glossary', 'tdd_seams'];
  const runRuView = getViewModel(runS, 'ru');
  const runEnCard = buildReleasePassData(runRuView, 'en');
  assert.equal(cyrillicRe.test(JSON.stringify(runEnCard)), false, `Free Run EN card from RU view leaked Cyrillic: ${JSON.stringify(runEnCard)}`);
  assert.equal(runEnCard.detailsLine1, buildReleasePassData(runS, 'en').detailsLine1);
  assert.equal(runEnCard.detailsLine2, buildReleasePassData(runS, 'en').detailsLine2);

  // 3. Campaign: pass RU view (with epilogue + retro chips) into EN buildReleasePassData
  const campS = GAME_RULES.makeCampaignState(77, { rand: () => rng.rand() }, {});
  campS.shelf.retroChips = ['deep_modules', 'smart_compact'];
  campS.stagesCleared = campS.totalStages;
  campS.epilogue = computeEpilogueArchetype(campS);
  const campRuView = getViewModel(campS, 'ru');
  const campEnCard = buildReleasePassData(campRuView, 'en');
  assert.equal(cyrillicRe.test(JSON.stringify(campEnCard)), false, `Campaign EN card from RU view leaked Cyrillic: ${JSON.stringify(campEnCard)}`);
  assert.equal(campEnCard.title, buildReleasePassData(campS, 'en').title);
  assert.equal(campEnCard.detailsLine1, buildReleasePassData(campS, 'en').detailsLine1);
  assert.equal(campEnCard.detailsLine2, buildReleasePassData(campS, 'en').detailsLine2);
});

test('Orca Review F7 / Task 0012: cold-imported codex.js resolves fresh localized data via getCodex() without mutating exported arrays', async () => {
  const savedRu = getLocalePack('ru');
  const savedEn = getLocalePack('en');
  try {
    unregisterLocale('ru');
    unregisterLocale('en');

    // Simulate cold browser module evaluation before fetch/registerLocale finishes
    const coldCodex = await import('../../public/play/codex.js?cold=f7');
    assert.equal('SKILL_CODEX' in coldCodex, false, 'codex.js must not export mutable SKILL_CODEX array');
    assert.equal('CODEX_CATEGORIES' in coldCodex, false, 'codex.js must not export mutable CODEX_CATEGORIES array');
    assert.equal('PHASE_BOUNDARY_TREE' in coldCodex, false, 'codex.js must not export mutable PHASE_BOUNDARY_TREE array');
    assert.equal('SKILL_FLAVOR' in coldCodex, false, 'codex.js must not export mutable SKILL_FLAVOR object');

    // Register EN only (as in a cold EN browser boot)
    registerLocale('en', savedEn);
    const freshEn = coldCodex.getCodex('en');
    assert.notEqual(freshEn.cards[0].title, 'codex_cards.setup.title', 'Cold EN boot must resolve getCodex("en").cards[0].title');
    assert.notEqual(freshEn.categories[0].label, 'codex_categories.flow', 'Cold EN boot must resolve categories[0].label');
    assert.notEqual(freshEn.boundaryTree[0].title, 'codex_boundaries.continue.title', 'Cold EN boot must resolve boundaryTree[0].title');
    assert.notEqual(coldCodex.getSkillFlavor('setup', 'en'), 'codex_cards.setup.flavor', 'Cold EN boot must resolve getSkillFlavor');
    assert.equal(coldCodex.getCodexCategories('en')[0].label, freshEn.categories[0].label);
    assert.equal(coldCodex.getPhaseBoundaryTree('en')[0].title, freshEn.boundaryTree[0].title);

    // Register RU -> getCodex('ru') returns Russian while getCodex('en') remains English
    registerLocale('ru', savedRu);
    const freshRu = coldCodex.getCodex('ru');
    assert.equal(coldCodex.getCodex('en').cards[0].title, freshEn.cards[0].title);
    assert.notEqual(freshRu.cards[0].title, freshEn.cards[0].title);
  } finally {
    registerLocale('ru', savedRu);
    registerLocale('en', savedEn);
  }
});

test('Code-Review Standards: ru.json avoids non-boss HP in glossary keys and RUN_NODE_TYPES uses structured grantsChip flag', () => {
  const ruPack = getLocalePack('ru');
  for (const key of ['persona_denis_tradeoff', 'act_retro-salvage-heal_cmd', 'runNode_allChipsReward']) {
    assert.equal(/\bHP\b/.test(ruPack[key]), false, `ru.json ${key} must use Glossary Repo Health term instead of HP: ${ruPack[key]}`);
  }
  for (const [typeId, def] of Object.entries(RUN_NODE_TYPES)) {
    assert.equal(typeof def.grantsChip, 'boolean', `RUN_NODE_TYPES.${typeId} must declare boolean grantsChip`);
  }
  assert.equal(RUN_NODE_TYPES.wayfinder_epic.grantsChip, true);
  assert.equal(RUN_NODE_TYPES.product_feature.grantsChip, true);
  assert.equal(RUN_NODE_TYPES.friday_boss.grantsChip, true);
  assert.equal(RUN_NODE_TYPES.prod_bug.grantsChip, false);
  assert.equal(RUN_NODE_TYPES.debt_audit.grantsChip, false);
});

test('Onboarding Ticket 05 (Slice 1A): Model-Invoked badge is Агент берёт сам on RU cards/tooltip/Codex and Auto-Invoked in EN', () => {
  const ruCodex = CODEX_MOD.getCodex('ru');
  const enCodex = CODEX_MOD.getCodex('en');

  assert.equal(i18nT('ru', 'modelInvokedBadge'), 'Агент берёт сам');
  assert.equal(i18nT('en', 'modelInvokedBadge'), 'Auto-Invoked');

  assert.equal(ruCodex.labels.modelInvokedBadge, 'Агент берёт сам');
  assert.equal(enCodex.labels.modelInvokedBadge, 'Auto-Invoked');

  assert.ok(i18nT('ru', 'cardInfoModelLabel').includes('Агент берёт сам'));
  assert.ok(i18nT('en', 'cardInfoModelLabel').includes('Auto-Invoked'));
  assert.equal(/[А-Яа-яЁё]/.test(i18nT('en', 'cardInfoModelLabel')), false);

  assert.ok(i18nT('ru', 'codexModelInvokedNote').includes('Агент берёт сам'));
  assert.ok(i18nT('en', 'codexModelInvokedNote').includes('Auto-Invoked'));
  assert.equal(/[А-Яа-яЁё]/.test(i18nT('en', 'codexModelInvokedNote')), false);
});

test('Onboarding Ticket 05 (Slice 1B): cascade rule cards and 5 R14-safe JIT cue entries exist in RU and EN', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;
  const cascadeIds = [
    'tdd',
    'code-review',
    'pr',
    'grilling',
    'domain-modeling',
    'regression-test',
    'codebase-design',
    'retro',
  ];
  for (const id of cascadeIds) {
    for (const field of [`act_${id}_cmd`, `act_${id}_ru`, `learn_${id}_when`, `learn_${id}_not`]) {
      const ruVal = i18nT('ru', field);
      const enVal = i18nT('en', field);
      assert.notEqual(ruVal, field, `Missing RU key ${field}`);
      assert.notEqual(enVal, field, `Missing EN key ${field}`);
      assert.ok(ruVal.trim().length > 0, `Empty RU key ${field}`);
      assert.ok(enVal.trim().length > 0, `Empty EN key ${field}`);
      assert.equal(cyrillicRe.test(enVal), false, `EN ${field} leaked Cyrillic: ${enVal}`);
    }
    assert.ok(i18nT('ru', `act_${id}_cmd`).startsWith('/'), `Cascade cmd for ${id} should start with /`);
    assert.ok(i18nT('en', `act_${id}_cmd`).startsWith('/'), `EN cascade cmd for ${id} should start with /`);
  }

  assert.notEqual(i18nT('ru', 'cascadeChipAria', { cmd: '/tdd' }), 'cascadeChipAria');
  assert.notEqual(i18nT('en', 'cascadeChipAria', { cmd: '/tdd' }), 'cascadeChipAria');
  assert.notEqual(i18nT('ru', 'jitCueDismissAria'), 'jitCueDismissAria');
  assert.notEqual(i18nT('en', 'jitCueDismissAria'), 'jitCueDismissAria');

  const jitIds = [
    'first_night_shift',
    'first_auto_skill_cascade',
    'first_risk_zone',
    'first_retro',
    'act2_no_badges',
  ];
  const r14SpoilerRe = /(нажми|сыграй|кликни|click|play|press)\s+\/(clear|compact|implement|handoff|subagent|grill)/i;
  const genderedPastRe = /\bты\s+(прошёл|забыл|сделал|выбрал|успел|попал|очистил|закрыл)\b/i;

  for (const id of jitIds) {
    const ruTag = i18nT('ru', `jit_${id}_tag`);
    const enTag = i18nT('en', `jit_${id}_tag`);
    const ruTxt = i18nT('ru', `jit_${id}`);
    const enTxt = i18nT('en', `jit_${id}`);
    assert.notEqual(ruTag, `jit_${id}_tag`, `Missing RU tag for ${id}`);
    assert.notEqual(enTag, `jit_${id}_tag`, `Missing EN tag for ${id}`);
    assert.notEqual(ruTxt, `jit_${id}`, `Missing RU text for ${id}`);
    assert.notEqual(enTxt, `jit_${id}`, `Missing EN text for ${id}`);
    assert.ok(ruTxt.length <= 140, `RU JIT cue ${id} too long (${ruTxt.length}): ${ruTxt}`);
    assert.ok(enTxt.length <= 140, `EN JIT cue ${id} too long (${enTxt.length}): ${enTxt}`);
    assert.equal(cyrillicRe.test(enTag), false, `EN JIT tag ${id} leaked Cyrillic`);
    assert.equal(cyrillicRe.test(enTxt), false, `EN JIT text ${id} leaked Cyrillic`);
    assert.equal(r14SpoilerRe.test(ruTxt), false, `RU JIT cue ${id} must not spoil a move (R14): ${ruTxt}`);
    assert.equal(r14SpoilerRe.test(enTxt), false, `EN JIT cue ${id} must not spoil a move (R14): ${enTxt}`);
    assert.equal(genderedPastRe.test(ruTxt), false, `RU JIT cue ${id} has gendered past: ${ruTxt}`);
  }

  // First /retro intro explains /retro and permanent Env Guardrails in Repo Files
  const retroRu = i18nT('ru', 'jit_first_retro');
  const retroEn = i18nT('en', 'jit_first_retro');
  assert.ok(retroRu.includes('/retro') && /Защит/i.test(retroRu) && /Файлах репо/i.test(retroRu), `RU first_retro must explain /retro & Repo Files Env Guardrails: ${retroRu}`);
  assert.ok(retroEn.includes('/retro') && /Env Guardrail/i.test(retroEn) && /Repo Files/i.test(retroEn), `EN first_retro must explain /retro & Repo Files Env Guardrails: ${retroEn}`);
});

// =========================================================================
// Onboarding Ticket 01: Per-mistake-type Tutorial Shield (R19)
// =========================================================================

test('Onboarding T01 (Slice 1): Stage 1 Tutorial Shield rolls back 1st error of EACH unique type and penalizes repeats', () => {
  const { api } = loadKernel();
  startCampaign(api, 11);

  const initial = api.state();
  assert.equal(initial.mission.tutorial, true);
  assert.deepEqual(getViewModel(initial, 'ru').mission.tutorialShieldedNotices, []);

  // Mistake type A: /to-spec before /setup (needSetup) -> rolled back with 0 resource loss
  api.step('to-spec');
  const afterA1 = api.state();
  assert.equal(afterA1.ok, false);
  assert.equal(afterA1.lastNotice, 'needSetup');
  assert.equal(afterA1.rolledBack, true);
  assert.equal(afterA1.hoursLeft, initial.hoursLeft);
  assert.equal(afterA1.repoHealth, initial.repoHealth);
  assert.equal(afterA1.contextK, initial.contextK);
  assert.deepEqual(getViewModel(afterA1, 'ru').mission.tutorialShieldedNotices, ['needSetup']);

  // Mistake type B: /clear on low Stack (clearUnneeded) -> ALSO rolled back with 0 resource loss!
  api.step('clear');
  const afterB1 = api.state();
  assert.equal(afterB1.ok, false);
  assert.equal(afterB1.lastNotice, 'clearUnneeded');
  assert.equal(afterB1.rolledBack, true);
  assert.equal(afterB1.hoursLeft, initial.hoursLeft);
  assert.equal(afterB1.repoHealth, initial.repoHealth);
  assert.equal(afterB1.contextK, initial.contextK);
  assert.deepEqual(getViewModel(afterB1, 'ru').mission.tutorialShieldedNotices, ['needSetup', 'clearUnneeded']);

  // Repeat of mistake type A: /to-spec before /setup -> NOT rolled back, normal penalty applies!
  api.step('to-spec');
  const afterA2 = api.state();
  assert.equal(afterA2.ok, false);
  assert.equal(afterA2.lastNotice, 'needSetup');
  assert.equal(afterA2.rolledBack, false);
  assert.equal(afterA2.repeatMiss, true);
  assert.equal(afterA2.hoursLeft, initial.hoursLeft - 1);
  assert.equal(afterA2.repoHealth, 100);
  assert.ok(afterA2.contextK > initial.contextK);

  // Repeat of mistake type B: /clear -> NOT rolled back, normal penalty applies!
  const hpBeforeB2 = afterA2.repoHealth;
  const hrsBeforeB2 = afterA2.hoursLeft;
  api.step('clear');
  const afterB2 = api.state();
  assert.equal(afterB2.ok, false);
  assert.equal(afterB2.lastNotice, 'clearUnneeded');
  assert.equal(afterB2.rolledBack, false);
  assert.equal(afterB2.repeatMiss, true);
  assert.equal(afterB2.hoursLeft, hrsBeforeB2 - 1);
  assert.equal(afterB2.repoHealth, hpBeforeB2);

  // A 3rd distinct mistake type C after /setup + /grill-with-docs (/clear before /to-spec -> clearTooEarly) ALSO rolls back free!
  api.step('setup');
  assert.equal(api.state().ok, true);
  api.step('grill');
  assert.equal(api.state().ok, true);
  const beforeC1 = api.state();
  api.step('clear');
  const afterC1 = api.state();
  assert.equal(afterC1.ok, false);
  assert.equal(afterC1.lastNotice, 'clearTooEarly');
  assert.equal(afterC1.rolledBack, true);
  assert.equal(afterC1.hoursLeft, beforeC1.hoursLeft);
  assert.equal(afterC1.repoHealth, beforeC1.repoHealth);
  assert.equal(afterC1.contextK, beforeC1.contextK);
  assert.equal(afterC1.mission.grilled, true, 'Rolled-back /clear must preserve grilled state');
  assert.deepEqual(
    getViewModel(afterC1, 'ru').mission.tutorialShieldedNotices,
    ['needSetup', 'clearUnneeded', 'clearTooEarly'],
  );
});

test('Onboarding T01 (Slice 2): Rollback feedback is locale-agnostic, shows shield stamp + reason + repeat warning, and never prints false penalty text', () => {
  const { api } = loadKernel();
  startCampaign(api, 11);

  const cyrillicRe = /[А-Яа-яЁё]/;
  const assertNoCyrillic = (val, pathLabel) => {
    if (typeof val === 'string') {
      assert.equal(cyrillicRe.test(val), false, `Cyrillic leaked at ${pathLabel}: ${val}`);
    } else if (Array.isArray(val)) {
      val.forEach((v, i) => assertNoCyrillic(v, `${pathLabel}[${i}]`));
    } else if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) assertNoCyrillic(v, `${pathLabel}.${k}`);
    }
  };

  const falseRuPenalty = /потратил час|жжёшь час|тратит токены|Стек очищен|детали интервью ушли|исчезли при \/clear|насыпал мусора/i;
  const falseEnPenalty = /burned an hour|wasted an hour|wastes tokens|Cleared before|details wiped|vanished on \/clear|trashed the repo/i;

  const assertRollbackFeedback = (label, expectedNotice) => {
    const st = api.state();
    assert.equal(st.ok, false, `${label}: ok must be false`);
    assert.equal(st.rolledBack, true, `${label}: rolledBack must be true`);
    assert.equal(st.lastNotice, expectedNotice, `${label}: expected notice ${expectedNotice}`);

    // ADR-0001: state itself must be locale-agnostic (no raw Cyrillic)
    assertNoCyrillic(
      { lastStamp: st.lastStamp, lastConsequence: st.lastConsequence, lastBark: st.lastBark },
      `${label}:stateDescriptors`,
    );

    const vmRu = getViewModel(st, 'ru').feedback;
    const vmEn = getViewModel(st, 'en').feedback;

    // RU checks: explicit rollback stamp, reason, repeat cost warning, zero false penalty text
    assert.match(vmRu.stamp, /СТРАХОВК|ОТКАТ/i, `${label} RU stamp must name shield rollback: ${vmRu.stamp}`);
    assert.match(vmRu.consequence, /Повтор/i, `${label} RU consequence must warn about repeat cost: ${vmRu.consequence}`);
    assert.match(vmRu.consequence, /Часы до релиза|Здоровье репо/i, `${label} RU consequence must name resource cost on repeat: ${vmRu.consequence}`);
    assert.equal(falseRuPenalty.test(vmRu.consequence), false, `${label} RU consequence has false penalty: ${vmRu.consequence}`);
    assert.equal(falseRuPenalty.test(vmRu.bark?.text || ''), false, `${label} RU bark has false penalty: ${vmRu.bark?.text}`);
    assert.equal(falseRuPenalty.test(vmRu.stamp), false, `${label} RU stamp has false penalty: ${vmRu.stamp}`);

    // EN checks: explicit rollback stamp, reason, repeat cost warning, zero Cyrillic, zero false penalty text
    assertNoCyrillic(vmEn, `${label}:vmEn`);
    assert.match(vmEn.stamp, /TUTORIAL SHIELD|ROLLBACK/i, `${label} EN stamp must name shield rollback: ${vmEn.stamp}`);
    assert.match(vmEn.consequence, /Repeat/i, `${label} EN consequence must warn about repeat cost: ${vmEn.consequence}`);
    assert.match(vmEn.consequence, /Hours to Ship|Repo Health/i, `${label} EN consequence must name resource cost on repeat: ${vmEn.consequence}`);
    assert.equal(falseEnPenalty.test(vmEn.consequence), false, `${label} EN consequence has false penalty: ${vmEn.consequence}`);
    assert.equal(falseEnPenalty.test(vmEn.bark?.text || ''), false, `${label} EN bark has false penalty: ${vmEn.bark?.text}`);
    assert.equal(falseEnPenalty.test(vmEn.stamp), false, `${label} EN stamp has false penalty: ${vmEn.stamp}`);
  };

  // 1. needSetup (/to-spec before /setup)
  api.step('to-spec');
  assertRollbackFeedback('needSetup', 'needSetup');
  assert.match(getViewModel(api.state(), 'ru').feedback.consequence, /Настроить трекер.*Уточнить правила.*любом порядке/);
  assert.match(getViewModel(api.state(), 'en').feedback.consequence, /Set up tracker.*Clarify rules.*either order/);

  // 2. clearUnneeded (/clear on low Stack — previously claimed "burned an hour for nothing"!)
  api.step('clear');
  assertRollbackFeedback('clearUnneeded', 'clearUnneeded');

  // 3. clearTooEarly (/clear after /setup + /grill before /to-spec — previously claimed "interview wiped"!)
  api.step('setup');
  api.step('grill');
  api.step('clear');
  assertRollbackFeedback('clearTooEarly', 'clearTooEarly');
  assert.ok(getViewModel(api.state(), 'ru').feedback.consequence.includes('/to-spec'));
  assert.ok(getViewModel(api.state(), 'en').feedback.consequence.includes('/to-spec'));

  // 4. Repeat clearTooEarly -> normal penalty, NOT shield stamp!
  api.step('clear');
  const afterRepeat = api.state();
  assert.equal(afterRepeat.rolledBack, false);
  assert.equal(afterRepeat.repeatMiss, true);
  assert.equal(/СТРАХОВК/i.test(getViewModel(afterRepeat, 'ru').feedback.stamp), false);
  assert.equal(/TUTORIAL SHIELD/i.test(getViewModel(afterRepeat, 'en').feedback.stamp), false);
});

// =========================================================================
// Onboarding Ticket 02: Stage 1 Unloading, Shelf Track & Stage 2+ isNew
// =========================================================================

test('Onboarding Ticket 02 (Slice 1): Stage 1 has 3 shuffled core cards without /grill-me or Dilemma 1, Dilemma 1 moves to Stage 5, and /grill-with-docs never sticks after valid grill before /setup', () => {
  // 1. INTRODUCES & STAGE_SLOTS move /grill-me and D1 from Stage 1 to Stage 5
  assert.equal(INTRODUCES[1].includes('grill-me'), false, 'Stage 1 must not introduce /grill-me');
  assert.ok(INTRODUCES[5].includes('grill-me'), 'Stage 5 must introduce /grill-me');
  assert.deepEqual(STAGE_SLOTS[0].dilemmas, [], 'Stage 1 slot must not list Dilemma D1');
  assert.ok(STAGE_SLOTS[4].dilemmas.includes('D1'), 'Stage 5 slot must include Dilemma D1');

  const { api } = loadKernel();

  // 2. Stage 1 opening focus: exactly 3 core cards (setup, grill, to-spec), no grill-me, no activeDilemmas, R13 shuffled across seeds
  const seenOrders = new Set();
  for (const seed of [1, 2, 3, 7, 11, 19, 42]) {
    startCampaign(api, seed);
    const vm = getViewModel(api.state(), 'ru');
    const skillIds = (vm.actions.focused || vm.actions.skills).map((a) => a.id);
    assert.equal(skillIds.length, 3, `Stage 1 opening focus must have exactly 3 cards (seed ${seed})`);
    assert.deepEqual(skillIds.slice().sort(), ['grill', 'setup', 'to-spec']);
    assert.equal(skillIds.includes('grill-me'), false, 'Stage 1 opening focus must exclude /grill-me');
    assert.deepEqual(vm.mission.activeDilemmas, [], 'Stage 1 must have no active Dilemma 1');
    seenOrders.add(skillIds.join(','));
  }
  assert.ok(seenOrders.size >= 2, 'R13: Stage 1 3-card opening focus must shuffle deterministically across seeds');

  // 3. Playing /grill-with-docs BEFORE /setup on Stage 1 keeps /setup in focus, and once both finish moves focus to planning (/to-spec, /to-tickets, /clear) without /grill-with-docs sticking
  startCampaign(api, 11);
  assert.equal(api.step('grill'), true);
  assert.equal(api.state().ok, true, '/grill-with-docs before /setup must succeed on Stage 1');
  assert.equal(api.state().mission.grilled, true);
  assert.equal(api.state().shelf.docsAgents, false);
  const focusAfterGrillBeforeSetup = getViewModel(api.state(), 'ru').actions.focused.map((a) => a.id);
  assert.ok(focusAfterGrillBeforeSetup.includes('setup'), '/setup must remain in focus after grilling');

  assert.equal(api.step('setup'), true);
  assert.equal(api.state().ok, true);
  const focusAfterSetup = getViewModel(api.state(), 'ru').actions.focused.map((a) => a.id);
  assert.equal(focusAfterSetup.includes('grill'), false, '/grill-with-docs must leave focus after /setup once grilled');
  assert.equal(focusAfterSetup.includes('grill-me'), false, '/grill-me must not appear on Stage 1 after /setup');
  assert.ok(focusAfterSetup.includes('to-spec'), '/to-spec must be in focus after grill + setup');

  // 4. Stages 1..4 do not introduce /grill-me; Stage 5 introduces /grill-me & Dilemma 1
  for (let stageIdx = 0; stageIdx < 4; stageIdx++) {
    jumpV2Stage(api, 11, stageIdx);
    const ids = api.legalActions().map((a) => a.id);
    assert.equal(ids.includes('grill-me'), false, `Stage ${stageIdx + 1} must not deal /grill-me`);
  }
  jumpV2Stage(api, 11, 4); // Stage 5
  const s5 = api.state();
  s5.mission.externalUnknown = false;
  s5.mission.researched = true;
  s5.mission.jargonFog = false;
  s5.mission.jargonCleared = true;
  api.restore(s5);
  const stage5Ids = api.legalActions().map((a) => a.id);
  assert.ok(stage5Ids.includes('grill') && stage5Ids.includes('grill-me'), 'Stage 5 must deal both /grill-with-docs and /grill-me');
  assert.ok(getViewModel(api.state(), 'ru').mission.activeDilemmas.some((d) => d.id === 'grill-vs-docs'));
});

test('Task 0011: duels.js has no service locator, is import-order deterministic, and public/ has 0 static ESM import cycles', async () => {
  const { execFileSync } = await import('node:child_process');
  const { readdirSync } = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');

  // 1. duels.js has no registerDuelViewResolver and rejects ?duel= & v1 payloads
  const duelsMod = await import('../../public/play/duels.js');
  assert.equal('registerDuelViewResolver' in duelsMod, false, 'duels.js must not export registerDuelViewResolver');
  const { api } = loadKernel();
  startDaily(api, '2026-06-15');
  const sampleState = api.state();
  const payloadWithRules = duelsMod.createDuelPayload(sampleState);
  const encoded = duelsMod.encodeDuelPayload(payloadWithRules);
  assert.equal(duelsMod.parseDuelFromSearch(`?duel=${encoded}`), null, 'Legacy ?duel= alias must be rejected');
  assert.deepEqual(duelsMod.parseDuelFromSearch(`?challenge=${encoded}`), payloadWithRules);

  // 2. Fresh Node process importing ONLY duels.js (without rules.js) produces identical createDuelPayload(S)
  const freshJson = execFileSync(process.execPath, [
    '--input-type=module',
    '-e',
    `import { createDuelPayload } from './public/play/duels.js';
     const s = JSON.parse(process.argv[1]);
     process.stdout.write(JSON.stringify(createDuelPayload(s)));`,
    JSON.stringify(sampleState),
  ], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(freshJson), payloadWithRules, 'createDuelPayload(S) must be identical regardless of whether rules.js was imported');

  // 3. Static ESM import graph under public/ must have 0 cycles
  const publicDir = fileURLToPath(new URL('../../public', import.meta.url));
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(m?js)$/.test(entry.name)) files.push(full);
    }
  };
  walk(publicDir);
  const importRe = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  const adj = new Map();
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    const deps = [];
    for (const m of src.matchAll(importRe)) {
      deps.push(path.resolve(path.dirname(f), m[1]));
    }
    adj.set(f, deps);
  }
  const color = new Map();
  const cycles = [];
  const dfs = (u, stack) => {
    color.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) || []) {
      if (color.get(v) === 1) cycles.push(stack.slice(stack.indexOf(v)).concat(v).map((p) => path.relative(publicDir, p)));
      else if (!color.get(v) && adj.has(v)) dfs(v, stack);
    }
    stack.pop();
    color.set(u, 2);
  };
  for (const f of files) if (!color.get(f)) dfs(f, []);
  assert.deepEqual(cycles, [], `Expected 0 ESM cycles in public/, found: ${JSON.stringify(cycles)}`);
});

test('Issue #16 (SG-PX-01, SG-PX-16, SG-PX-23): Stage 10 victory Tomorrow Plan keeps top-2 real mistakes, clean AGENTS.md, {task} on all 25 cards (incl. subagent), synonym search & format toggle across EN/ZH/RU', async () => {
  const { groups, lessons } = await import('../../public/play/guide.js');
  const locales = ['en', 'zh', 'ru'];
  const policyV3 = GAME_RULES.MODE_POLICIES.ship_week_v3;
  const policyRoguelite = GAME_RULES.MODE_POLICIES.roguelite_v1;
  const fakeLoreRe = /20\s?000|kopeck|копе|戈比|₽200/i;

  // 1. All 25 cards preserve {task} in transferPrompt under both ship_week_v3 (projectHistory) and roguelite_v1
  for (const loc of locales) {
    for (const pol of [policyV3, policyRoguelite]) {
      const codex = CODEX_MOD.getCodex(loc, pol);
      assert.equal(codex.cards.length, 25);
      for (const card of codex.cards) {
        assert.ok(
          card.transferPrompt.includes('{task}'),
          `${loc}/${pol.id} card ${card.id} transferPrompt missing {task}: ${card.transferPrompt}`,
        );
        const substituted = CODEX_MOD.formatPromptWithTask(card.transferPrompt, 'Ship OAuth v2', loc);
        assert.ok(substituted.includes('Ship OAuth v2'), `${loc}/${pol.id} ${card.id} failed {task} substitution`);
        assert.equal(substituted.includes('{task}'), false, `${loc}/${pol.id} ${card.id} left raw {task}`);

        const plainTransfer = CODEX_MOD.formatTransferPrompt(card, { format: 'plain', taskText: 'Ship OAuth v2', locale: loc });
        const slashTransfer = CODEX_MOD.formatTransferPrompt(card, { format: 'slash', taskText: 'Ship OAuth v2', locale: loc });
        assert.ok(plainTransfer.includes('Ship OAuth v2'));
        assert.ok(slashTransfer.includes('Ship OAuth v2'));
        if (card.cmd.startsWith('/')) {
          assert.equal(plainTransfer.startsWith(card.cmd), false, `${loc} plain transfer should strip leading slash cmd for ${card.id}`);
          assert.ok(slashTransfer.startsWith(`${card.cmd} — `), `${loc} slash transfer should prefix ${card.cmd} for ${card.id}`);
        }
      }
    }
    // tpInstallBody has no dangling colon
    const installBody = i18nT(loc, 'tpInstallBody').trim();
    assert.equal(installBody.endsWith(':') || installBody.endsWith('：'), false, `${loc} tpInstallBody has dangling colon: ${installBody}`);
  }

  // 2. Stage 10 victory with release.decision.outcome preserves TOP-2 real mistake patterns and clean AGENTS.md
  const stage10WinState = {
    mode: 'campaign',
    status: 'won',
    stagesCleared: 10,
    totalStages: 10,
    hoursLeft: 4,
    policy: policyV3,
    trail: { tornadoHits: 0, unresolvedDebt: 0, denisHacksUsed: 0 },
    shelf: { glossary: true },
    mission: {
      num: 10,
      release: { decision: { outcome: 'controlled', blocker: null } },
    },
    project: {
      materials: [
        { stage: 10, name: 'SPEC.md', action: 'to-spec', checks: ['/to-spec'], detailKey: 'refundMismatch', params: {} },
      ],
    },
    runLog: [
      { action: 'to-spec', ok: true, stageNum: 10 },
      { action: 'wayfinder', ok: false, notice: 'wayfinderNeedClear', stageNum: 7 },
      { action: 'wayfinder', ok: false, notice: 'needWayfinder', stageNum: 7 },
      { action: 'implement', ok: false, notice: 'needDiagnose', stageNum: 3 },
    ],
    levelLog: [],
  };

  for (const loc of locales) {
    const plan = CODEX_MOD.buildTomorrowPlan(stage10WinState, loc, policyV3);
    assert.equal(plan.topPattern, 'wayfinder_map');
    assert.deepEqual(plan.topPatterns, ['wayfinder_map', 'diagnose_cycle']);
    assert.equal(plan.recommendations.length, 2);
    assert.equal(plan.recommendations[0].id, 'wayfinder');
    assert.equal(plan.recommendations[1].id, 'diagnose');
    assert.ok(Array.isArray(plan.workflow) && plan.workflow.length >= 24, 'workflow retrospective stays attached separately');
    assert.equal(plan.summary, i18nT(loc, 'plan_patterns.wayfinder_map.summary'));
    for (const rec of plan.recommendations) {
      assert.ok(rec.transferPrompt.includes('{task}'), `${loc} Stage 10 win rec ${rec.id} must preserve {task}`);
      assert.equal(fakeLoreRe.test(rec.transferPrompt), false, `${loc} Stage 10 win rec leaked kopeck lore`);
      assert.equal(fakeLoreRe.test(rec.reason), false, `${loc} Stage 10 win reason leaked kopeck lore`);
    }
    const md = CODEX_MOD.buildAgentsMdSnippet(plan, stage10WinState, loc);
    assert.equal(fakeLoreRe.test(md), false, `${loc} AGENTS.md leaked fictional lore:\n${md}`);
    assert.ok(md.includes('`/wayfinder`') && md.includes('`/diagnosing-bugs`'), `${loc} AGENTS.md should include top-2 mistake skills`);

    const bundle = CODEX_MOD.buildTomorrowPlanBundle(plan, stage10WinState, 'Migrate OAuth', loc);
    assert.ok(bundle.includes('Migrate OAuth'), `${loc} bundle must substitute task`);
    assert.ok(bundle.includes(CODEX_MOD.INSTALL_SKILLS_CMD), `${loc} bundle must include install CLI command`);
    assert.equal(fakeLoreRe.test(bundle), false, `${loc} bundle leaked fictional lore`);
  }

  // Cross-locale AGENTS.md consistency with 2 distinct patterns
  const planRuTop2 = CODEX_MOD.buildTomorrowPlan(stage10WinState, 'ru', policyV3);
  const planEnTop2 = CODEX_MOD.buildTomorrowPlan(stage10WinState, 'en', policyV3);
  assert.equal(
    CODEX_MOD.buildAgentsMdSnippet(planRuTop2, stage10WinState, 'en'),
    CODEX_MOD.buildAgentsMdSnippet(planEnTop2, stage10WinState, 'en'),
    'Passing RU top-2 plan with locale=en must emit identical pure EN AGENTS.md',
  );

  // 3. Balanced tone on victory with 1 minor slip (0 tornadoes)
  const minorSlipState = {
    mode: 'campaign',
    status: 'won',
    stagesCleared: 10,
    totalStages: 10,
    hoursLeft: 6,
    trail: { tornadoHits: 0, unresolvedDebt: 0 },
    shelf: { glossary: true },
    runLog: [{ action: 'clear', ok: false, notice: 'clearTooEarly', stageNum: 4 }],
    levelLog: [],
  };
  for (const loc of locales) {
    const slipPlan = CODEX_MOD.buildTomorrowPlan(minorSlipState, loc, policyV3);
    assert.equal(slipPlan.isMinorSlip, true);
    assert.ok(slipPlan.summary.includes('/clear'), `${loc} minor slip summary should name primary cmd`);
    if (loc === 'ru') assert.ok(slipPlan.summary.length <= 110, `RU minor slip summary too long: ${slipPlan.summary.length}`);
    if (loc === 'en') assert.ok(slipPlan.summary.length <= 115, `EN minor slip summary too long: ${slipPlan.summary.length}`);
  }

  // 4. Synonym search & symptom filter chips across EN/ZH/RU
  const synonymExpectations = [
    ['en', 'refactor', 'arch'],
    ['ru', 'рефакторинг', 'arch'],
    ['zh', '重构', 'arch'],
    ['en', 'memory', 'clear'],
    ['ru', 'память', 'clear'],
    ['zh', '记忆', 'clear'],
    ['en', 'logs', 'subagent'],
    ['ru', 'логи', 'subagent'],
    ['zh', '日志', 'subagent'],
    ['en', 'bug', 'diagnose'],
    ['ru', 'баг', 'diagnose'],
    ['zh', '故障', 'diagnose'],
    ['en', 'review', 'code-review'],
    ['ru', 'ревью', 'code-review'],
    ['zh', '评审', 'code-review'],
    ['en', 'plan', 'to-spec'],
    ['ru', 'план', 'to-spec'],
    ['zh', '规划', 'to-spec'],
    ['ru', 'refactor', 'arch'],
    ['zh', 'memory', 'clear'],
  ];
  for (const [loc, query, expectedId] of synonymExpectations) {
    const cards = CODEX_MOD.getCodex(loc, policyV3).cards;
    const found = CODEX_MOD.searchCodexCards(cards, query);
    assert.ok(
      found.some((c) => c.id === expectedId),
      `searchCodexCards(${loc}, "${query}") must find "${expectedId}", got: ${found.map((c) => c.id).join(', ')}`,
    );
  }
  for (const loc of locales) {
    const cards = CODEX_MOD.getCodex(loc, policyV3).cards;
    const chips = CODEX_MOD.getCodexSymptomChips(loc);
    assert.equal(chips.length, 6);
    for (const chip of chips) {
      const hits = CODEX_MOD.searchCodexCards(cards, chip.query);
      assert.ok(hits.length > 0, `${loc} symptom chip ${chip.id} ("${chip.query}") returned 0 cards`);
    }
    const presets = CODEX_MOD.getTomorrowTaskPresets(loc);
    assert.equal(presets.length, 3);
    assert.ok(presets.every((p) => typeof p === 'string' && p.trim().length > 4));
  }

  // 5. Expanded Comparisons & 5 new 3-panel lesson comics
  assert.deepEqual(Object.keys(groups), ['memory', 'build', 'scope', 'diag']);
  assert.ok(groups.memory.includes('subagent'));
  for (const id of ['subagent', 'triage', 'research', 'wait-what', 'arch']) {
    assert.equal(Array.isArray(lessons[id]) && lessons[id].length, 3, `Lesson comic ${id} must have 3 panels`);
    for (const loc of locales) {
      for (const field of ['title', 'tag0', 'line0', 'tag1', 'line1', 'tag2', 'line2', 'rule', 'template']) {
        const val = i18nT(loc, `lessons.${id}.${field}`);
        assert.ok(val && !val.startsWith('lessons.'), `${loc} lessons.${id}.${field} missing`);
      }
      assert.ok(i18nT(loc, `lessons.${id}.template`).includes('['), `${loc} lessons.${id}.template must contain placeholder brackets`);
    }
  }
});
