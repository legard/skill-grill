import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAME_RULES,
  RETRO_UPGRADES,
  buildDeadline,
  getReviewRisk,
  hourCost,
  recommendAction,
  tokenCost,
} from '../../public/play/rules.js';
import {
  buildDailyArchiveEntries,
  recomputeDailyStats,
} from '../../public/play/daily.js';
import {
  localizeRunNode,
  maybeTriggerMidStageEvent,
} from '../../public/play/run.js';
import {
  buildUnifiedActionForecast,
  clearForecastCache,
  predictActionContextPreview,
} from '../../public/play/forecast.js';
import {
  jumpRogueliteStage,
  jumpV2Stage,
  loadKernel,
  startDaily,
} from './_helpers.mjs';

function clearStageBlockers(S) {
  const m = S.mission;
  m.jargonFog = false;
  m.jargonCleared = true;
  m.backlogChaos = false;
  m.triaged = true;
  m.mudDebt = false;
  m.archRefactored = true;
  m.archCleaned = true;
  m.archPlanned = false;
  m.bugActive = false;
  m.bugFixed = true;
  m.bugOnly = false;
  m.externalUnknown = false;
  m.researched = true;
  m.stakeholderBlocked = false;
  m.questionnaireDone = true;
  m.epicScale = false;
  m.wayfound = true;
  m.uiFog = false;
  m.prototypeReturned = true;
  m.humanWall = false;
  m.wizardDone = true;
  m.handoffExternal = false;
  m.handoffExternalDone = true;
  m.needsGrill = true;
  m.grilled = true;
  m.specDone = true;
  m.multiTicket = false;
  m.ticketsDone = true;
  m.ticketsRemaining = 1;
  m.retroWindow = false;
  m.pendingReviewChoice = null;
  m.pendingGlossaryChoice = null;
  m.pendingWayfinderChoice = null;
}

test('SG-AUD-12: buildDeadline respects Daily no_subagent and exposes fatal review_fix', () => {
  const { api } = loadKernel();
  // Find a Daily date with no_subagent modifier
  let targetDate = null;
  for (let d = 1; d <= 31; d += 1) {
    const iso = `2026-01-${String(d).padStart(2, '0')}`;
    const probe = GAME_RULES.makeDailyState(iso);
    if (probe.daily?.modifier?.id === 'no_subagent') {
      targetDate = iso;
      break;
    }
  }
  assert.ok(targetDate, 'Expected a Jan 2026 Daily date with no_subagent');
  startDaily(api, targetDate);
  const S = api.state();
  // Night Shift, 2 tickets left, large noisy block that subagent WOULD have offloaded if legal,
  // clear_tax disabled so clear=1h, implement-spec=1h; pending review_fix=1h, hoursLeft=2.
  // With subagent (if legal + 0h/1h): wait — test when clear=2h (clearTax) vs subagent=1h!
  S.mission.jargonFog = false;
  S.mission.jargonCleared = true;
  S.mission.backlogChaos = false;
  S.mission.triaged = true;
  S.mission.mudDebt = false;
  S.mission.archRefactored = true;
  S.mission.bugActive = false;
  S.mission.bugFixed = true;
  S.mission.externalUnknown = false;
  S.mission.researched = true;
  S.mission.stakeholderBlocked = false;
  S.mission.questionnaireDone = true;
  S.mission.epicScale = false;
  S.mission.wayfound = true;
  S.mission.uiFog = false;
  S.mission.prototypeReturned = true;
  S.mission.humanWall = false;
  S.mission.wizardDone = true;
  S.mission.needsGrill = true;
  S.mission.grilled = true;
  S.mission.specDone = true;
  S.mission.multiTicket = true;
  S.mission.ticketsDone = true;
  S.mission.ticketsRemaining = 2;
  S.mission.clearTax = true;
  S.mission.denisHackUsedThisStage = true;
  S.mission.pendingReviewChoice = {
    sourceAction: 'implement-spec',
    fixHours: 1,
    pushDamage: 12,
    sourceMeta: {},
  };
  S.stack = [
    { id: 'heavy-noise', kind: 'logs', tokensK: 70, noise: true, jargon: false },
    { id: 'work', kind: 'task', tokensK: 55, noise: false, jargon: false },
  ];
  S.contextK = 125;
  S.hoursLeft = 2;
  S.hoursLimit = 8;
  S.repoHealth = 10; // Cannot survive compact night (-8 -4 = -12)

  // With no_subagent: subagent is illegal, compact is lethal at 10 HP, clear takes 2h + 1h fan = 3h > left(1h).
  // Wait: pendingReviewChoice for implement-spec has intermediate=false -> remaining=0; test intermediate ticket!
  S.mission.pendingReviewChoice = {
    sourceAction: 'implement',
    fixHours: 1,
    pushDamage: 12,
    sourceMeta: { multiTicketTicketOnly: true },
  };
  S.mission.ticketsRemaining = 3; // after fix -> remaining = 2
  S.hoursLeft = 3; // after fix -> left = 2; subagent(1h)+fan(1h)=2h WOULD fit if legal, clear(2h)+fan(1h)=3h > 2h!

  const dl = buildDeadline(S);
  assert.ok(dl, 'buildDeadline must return a deadline object');
  assert.equal(dl.fatal, true, 'Daily no_subagent must NOT treat illegal subagent as available (review_fix must be fatal)');
  assert.notEqual(dl.fanFirst, 'subagent', 'fanFirst must never be subagent under no_subagent');
});

test('SG-AUD-12: buildDeadline considers /compact under clear_tax (2026-02-12 no false fatal=true)', () => {
  const { api } = loadKernel();
  startDaily(api, '2026-02-12');
  const S = api.state();
  assert.equal(S.daily?.modifier?.id, 'clear_tax', '2026-02-12 must be clear_tax');

  // Set up Night Shift with 2 tickets remaining, high context so implement-spec overflows 145k,
  // hoursLeft = 2 (clear=2h + implement-spec=1h = 3h > 2h, but compact=1h + implement-spec=1h = 2h <= 2h).
  S.mission.jargonFog = false;
  S.mission.jargonCleared = true;
  S.mission.backlogChaos = false;
  S.mission.triaged = true;
  S.mission.mudDebt = false;
  S.mission.archRefactored = true;
  S.mission.bugActive = false;
  S.mission.bugFixed = true;
  S.mission.externalUnknown = false;
  S.mission.researched = true;
  S.mission.stakeholderBlocked = false;
  S.mission.questionnaireDone = true;
  S.mission.epicScale = false;
  S.mission.wayfound = true;
  S.mission.uiFog = false;
  S.mission.prototypeReturned = true;
  S.mission.humanWall = false;
  S.mission.wizardDone = true;
  S.mission.needsGrill = true;
  S.mission.grilled = true;
  S.mission.specDone = true;
  S.mission.multiTicket = true;
  S.mission.ticketsDone = true;
  S.mission.ticketsRemaining = 2;
  S.mission.denisHackUsedThisStage = true;
  S.shelf.spec = true;
  S.shelf.tickets = true;
  S.stack = [{ id: 'big-work', kind: 'task', tokensK: 132, noise: false, jargon: false }];
  S.contextK = 132;
  S.hoursLeft = 2;
  S.hoursLimit = 8;
  S.repoHealth = 100;
  S.shift = 'night';
  api.restore(S);

  const live = api.state();
  const dl = buildDeadline(live);
  assert.ok(dl, 'Expected buildDeadline on 2026-02-12 Night Shift');
  assert.equal(dl.fatal, false, 'compact(1h) + implement-spec(1h) = 2h must NOT be reported fatal');
  assert.equal(dl.fanFirst, 'compact', 'buildDeadline should identify compact as the opening move');
  const rec = recommendAction(live);
  assert.equal(rec, 'compact', 'recommendAction must advise compact instead of null');

  // Execute compact -> implement-spec and confirm stage actually clears!
  assert.equal(api.step('compact'), true);
  assert.equal(api.step('implement-spec'), true);
  assert.notEqual(api.status(), 'lost', 'compact -> implement-spec must not lose on 2026-02-12');
});

test('SG-AUD-12: codex.js passes target for /handoff (Stage 4: 56k vs 32k) and caches per target', () => {
  const { api } = loadKernel();
  jumpV2Stage(api, 1000, 3); // Stage 4 (cart-checkout / kit)
  const S = api.state();
  clearForecastCache(GAME_RULES);

  // Reach handoff-ready state on Stage 4
  const legal = api.legalActions().map((a) => a.id);
  assert.ok(legal.includes('handoff'), `Expected handoff to be legal on Stage 4 start, got ${legal.join(', ')}`);

  const fcBrief = buildUnifiedActionForecast(GAME_RULES, S, 'handoff', {
    locale: 'en',
    target: 'experiment',
  });
  const fcLogs = buildUnifiedActionForecast(GAME_RULES, S, 'handoff', {
    locale: 'en',
    target: 'experiment+logs',
  });
  assert.ok(fcBrief && fcLogs, 'Expected handoff forecasts for both targets');
  assert.equal(fcBrief.preview.nextK, 32, 'handoff target=experiment must predict 32k');
  assert.equal(fcLogs.preview.nextK, 56, 'handoff target=experiment+logs must predict 56k, not cached 32k');
  assert.equal(fcBrief.badge.tokLabel, '→ 32k');
  assert.equal(fcLogs.badge.tokLabel, '→ 56k');
});

test('SG-AUD-12: codex.js cache key includes project.checkoutSample (updates after S1->S2 choice)', () => {
  const { api } = loadKernel();
  jumpV2Stage(api, 1000, 1); // Stage 2 (pay-checkout-setup)
  const S = api.state();
  assert.ok(S.project, 'Stage 2 must have S.project');
  clearForecastCache(GAME_RULES);

  delete S.project.checkoutSample;
  const fcNone = predictActionContextPreview(GAME_RULES, S, 'triage', 'en');
  S.project.checkoutSample = 'triage';
  const fcTriage = predictActionContextPreview(GAME_RULES, S, 'triage', 'en');
  assert.ok(fcNone && fcTriage, 'Expected triage previews before and after checkoutSample toggle');
  assert.notEqual(
    fcNone.nominalAddK,
    fcTriage.nominalAddK,
    `Changing S.project.checkoutSample must invalidate forecast cache (got ${fcNone.nominalAddK}k vs ${fcTriage.nominalAddK}k)`,
  );
  assert.equal(fcTriage.nominalAddK, tokenCost(S, 'triage'), 'Forecast nominalAddK must match live tokenCost after checkoutSample change');
});

test('SG-AUD-12: _forecastNoRng does not hide guaranteed hack_make_pretty (finalPrettyJargon) bomb', () => {
  const { api } = loadKernel();
  startDaily(api, '2026-01-03');
  const S = api.state();
  // Simulate being on final Daily stage right after hack_make_pretty armed finalStagePrettyJargon
  clearStageBlockers(S);
  S.stage = S.totalStages - 1;
  S.future = [];
  S.mission.offRepo = false;
  S.mission.finalStagePrettyJargon = true;
  S.mission.midEventsFired = [];
  S.mission.specDone = true;
  S.mission.multiTicket = true;
  S.mission.ticketsDone = false;
  S.shelf.docsAgents = true;
  S.shelf.spec = true;
  S.stack = [{ id: 'work', kind: 'task', tokensK: 80, noise: false, jargon: false }];
  S.contextK = 80;
  S.hoursLeft = 6;
  api.restore(S);

  clearForecastCache(GAME_RULES);
  const before = api.state();
  const preview = predictActionContextPreview(GAME_RULES, before, 'to-tickets', 'en');
  assert.ok(preview, 'Expected to-tickets preview');

  // Now actually execute to-tickets and compare live contextK with forecast nextK
  const legalIds = api.legalActions().map((a) => a.id);
  assert.ok(legalIds.includes('to-tickets'), `Expected to-tickets to be legal, got ${legalIds.join(', ')}`);
  assert.equal(api.step('to-tickets'), true);
  const after = api.state();
  assert.equal(after.mission.jargonFog, true, 'Guaranteed finalStagePrettyJargon bomb must fire on next non-boundary action');
  assert.equal(
    preview.nextK,
    after.contextK,
    `Forecast nextK (${preview.nextK}k) must match live contextK (${after.contextK}k) including guaranteed +12k hack_make_pretty bomb`,
  );
});

test('SG-AUD-08: hack_skip_tests relieves debt tax & risk on current stage and defers unresolvedDebt to stage close', () => {
  const { api } = loadKernel();
  jumpRogueliteStage(api, 77, 2);
  const S = api.state();
  clearStageBlockers(S);
  S.mission.mudDebt = true;
  S.mission.archRefactored = false;
  S.mission.archPlanned = false;
  S.mission.denisHackUsedThisStage = false;
  S.shelf.spec = true;
  S.shelf.glossary = true;
  S.shelf.archDebtCleared = true; // Previously cleared earlier debt!
  S.trail.unresolvedDebt = 0;
  S.stack = [{ id: 'work', kind: 'task', tokensK: 50, noise: false, jargon: false }];
  S.contextK = 50;
  S.hoursLeft = 6;
  api.restore(S);

  const pre = api.state();
  const costBefore = tokenCost(pre, 'implement');
  const riskBefore = getReviewRisk(pre, 'implement');
  assert.ok(riskBefore >= 18, `Expected debt review risk before hack_skip_tests, got ${riskBefore}`);

  assert.equal(api.step('denis_hack'), true);
  const mid = api.state();
  assert.equal(mid.mission.deferredDebtByHack, true, 'hack_skip_tests must mark deferredDebtByHack on current stage');
  assert.equal(mid.trail.unresolvedDebt, 0, 'hack_skip_tests must NOT increment trail.unresolvedDebt before stage close');
  const costAfterHack = tokenCost(mid, 'implement');
  assert.equal(costAfterHack, costBefore - 6, 'hack_skip_tests must relieve +6k mudDebt tax on current stage');
  const riskAfterHack = getReviewRisk(mid, 'implement');
  assert.ok(riskAfterHack < riskBefore, `hack_skip_tests must lower review risk on current stage (${riskAfterHack} vs ${riskBefore})`);

  // Force clean implement completion (bypass RNG bounce via zeroing risk/reviewBouncedOnce)
  mid.mission.reviewBouncedOnce = true;
  api.restore(mid);
  assert.equal(api.step('implement'), true);
  const closed = api.state();
  assert.equal(closed.trail.unresolvedDebt, 1, 'Deferred debt from hack_skip_tests must be added to trail.unresolvedDebt at stage close');
  assert.equal(closed.shelf.archDebtCleared, false, 'Deferred debt must clear stale archDebtCleared so new debt is not silently erased');
});

test('SG-AUD-12: glass_cannon_tdd reduces total review risk (including Standards/debt) and i18n aligns /diagnose', () => {
  const { api } = loadKernel();
  jumpRogueliteStage(api, 88, 1);
  const S = api.state();
  // Smart Zone (specRisk = 0), no glossary (+12% standardsRisk) + mudDebt (+18% standardsRisk) = 30%
  clearStageBlockers(S);
  S.mission.mudDebt = true;
  S.mission.archRefactored = false;
  S.mission.noisySpec = false;
  S.mission.windowCompacted = false;
  S.shelf.glossary = false;
  S.shelf.spec = true;
  S.shelf.retroChips = [];
  S.stack = [{ id: 'work', kind: 'task', tokensK: 40, noise: false, jargon: false }];
  S.contextK = 40;
  api.restore(S);

  const baseRisk = getReviewRisk(api.state(), 'implement');
  assert.equal(baseRisk, 30, 'Expected 30% pure standards/debt risk in Smart Zone');

  const withChip = api.state();
  withChip.shelf.retroChips = ['glass_cannon_tdd'];
  api.restore(withChip);
  const reducedRisk = getReviewRisk(api.state(), 'implement');
  assert.equal(reducedRisk, 18, 'glass_cannon_tdd must cut 12% from total review risk including Standards/debt');

  // Verify i18n descriptions no longer claim /diagnose review risk reduction
  for (const loc of ['en', 'ru', 'zh']) {
    const pack = JSON.parse(readFileSync(new URL(`../../public/play/i18n/${loc}.json`, import.meta.url), 'utf8'));
    const effect = pack.synergy_glass_cannon_tdd_effect;
    assert.ok(effect.includes('/implement') && effect.includes('/diagnosing-bugs'), `${loc}: effect must mention both commands`);
    assert.ok(effect.includes('−8k') && effect.includes('−12%'), `${loc}: effect must preserve −8k and −12%`);
    if (loc === 'zh') {
      assert.ok(effect.includes('，但'), 'zh risky guardrail must preserve ，但 trade-off phrasing');
    }
  }
});

test('SG-AUD-29: OT6+ (freeActionsCap = 0) edge cases for handoff_relay, blitz_grill, and subagent_pool', () => {
  const { api } = loadKernel();

  // 1. handoff_relay must NOT consume charge when freeActionsCap === 0 (hCost === 1)
  jumpRogueliteStage(api, 91, 3);
  {
    const S = api.state();
    S.run.overtimeDay = 6;
    S.mission.overtimeDay = 6;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    S.mission.uiFog = true;
    S.mission.handoffReady = true;
    S.mission.prototyped = false;
    S.mission.prototypeReturned = false;
    S.mission.jargonFog = false;
    S.mission.jargonCleared = true;
    S.shelf.retroChips = ['handoff_relay'];
    S.synergyState = { usesThisStage: {}, triggeredThisStep: [] };
    S.stack = [{ id: 'work', kind: 'task', tokensK: 80, noise: false, jargon: false }];
    S.contextK = 80;
    S.hoursLeft = 5;
    api.restore(S);

    assert.equal(hourCost(api.state(), 'handoff'), 1, 'On OT6+ freeActionsCap=0, handoff costs 1h');
    const usesBefore = api.state().synergyState.usesThisStage.handoff_relay || 0;
    assert.equal(api.step('handoff'), true);
    assert.equal(
      api.state().synergyState.usesThisStage.handoff_relay || 0,
      usesBefore,
      'handoff_relay must NOT burn its 0h charge when freeActionsCap=0 and 1h was spent',
    );
  }

  // 2. blitz_grill on /to-spec must NOT charge +10k penalty or trigger when freeActionsCap === 0
  jumpRogueliteStage(api, 92, 1);
  {
    const S = api.state();
    clearStageBlockers(S);
    S.run.overtimeDay = 6;
    S.mission.overtimeDay = 6;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    S.mission.specDone = false;
    S.shelf.spec = false;
    S.shelf.retroChips = [];
    const baseToSpecTokens = tokenCost(S, 'to-spec');

    S.shelf.retroChips = ['blitz_grill'];
    assert.equal(hourCost(S, 'to-spec'), 1, 'On OT6+ freeActionsCap=0, /to-spec costs 1h');
    assert.equal(
      tokenCost(S, 'to-spec'),
      baseToSpecTokens,
      'blitz_grill must NOT add +10k penalty to /to-spec when 0h bonus is disabled on OT6+',
    );
    S.synergyState = { usesThisStage: {}, triggeredThisStep: [] };
    S.hoursLeft = 5;
    api.restore(S);
    assert.equal(api.step('to-spec'), true);
    assert.equal(
      api.state().synergyState.triggeredThisStep.includes('blitz_grill'),
      false,
      'blitz_grill must not mark triggered on /to-spec when 0h bonus did not apply',
    );
  }

  // 3. subagent_pool on OT6+ (1h spent) must NOT emit bark_subagent_free ("for 0h!")
  jumpRogueliteStage(api, 93, 2);
  {
    const S = api.state();
    S.run.overtimeDay = 6;
    S.mission.overtimeDay = 6;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    S.mission.jargonFog = false;
    S.mission.jargonCleared = true;
    S.shelf.retroChips = ['subagent_pool'];
    S.synergyState = { usesThisStage: {}, triggeredThisStep: [] };
    S.stack = [{ id: 'logs', kind: 'logs', tokensK: 30, noise: true, jargon: false }];
    S.contextK = 30;
    S.hoursLeft = 5;
    api.restore(S);

    assert.equal(hourCost(api.state(), 'subagent'), 1, 'On OT6+ freeActionsCap=0, /subagent costs 1h');
    assert.equal(api.step('subagent'), true);
    const after = api.state();
    const barkKey = after.lastBark?.msgKey;
    assert.notEqual(
      barkKey,
      'bark_subagent_free',
      'subagent_pool must NOT claim 0h (bark_subagent_free) when 1h was spent on OT6+',
    );
    assert.equal(barkKey, 'bark_subagent_done');
  }
});

test('SG-AUD-29: run.js default totalRetroCount matches RETRO_UPGRADES.length (19) and daily.js handles 1970-01-01 & corrupt stats', () => {
  assert.equal(RETRO_UPGRADES.length, 19);
  const sampleNode = { day: 2, overtimeDay: 0, type: 'product_feature', scenarioId: 'cart-oneclick-ui' };
  const at15 = localizeRunNode(sampleNode, 'en', null, { collectedChipCount: 15 });
  assert.equal(at15.hasRetro, true, 'At 15 collected chips out of 19, node must still grant /retro');
  const at19 = localizeRunNode(sampleNode, 'en', null, { collectedChipCount: RETRO_UPGRADES.length });
  assert.equal(at19.hasRetro, false, 'At 19 collected chips, node must switch to all-chips reward');

  const epochEntries = buildDailyArchiveEntries('1970-01-01', {}, 'en', 3);
  assert.deepEqual(
    epochEntries.map((e) => e.dateStr),
    ['1969-12-31', '1969-12-30', '1969-12-29'],
    'buildDailyArchiveEntries("1970-01-01") must NOT fall back to Date.now() due to falsy 0',
  );

  // Corrupt object in daily stats must not throw TypeError
  const safeStats = recomputeDailyStats({
    '2026-01-01': { won: true, peakContextK: { toString: null }, tornadoCount: { toString: null }, repoHealth: { toString: null } },
  }, '2026-01-01');
  assert.equal(safeStats.wins, 1);
  assert.equal(safeStats.playedDates['2026-01-01'].peakContextK, 0);

  // Corrupt midEventsFired = null must not throw in maybeTriggerMidStageEvent
  const { api } = loadKernel();
  jumpRogueliteStage(api, 55, 1);
  const S = api.state();
  S.mission.midEventsFired = null;
  S.ok = true;
  assert.doesNotThrow(() => {
    maybeTriggerMidStageEvent(S, 'grill', {
      knownSkills: () => new Set(['wait-what', 'wizard']),
      getEffectiveSmartMax: () => 100,
      hasChip: () => false,
      consumeSynergyUse: () => false,
      recordGuardrailIntercept: () => {},
      guardrailInterceptMsg: () => '',
      pushStackBlock: () => {},
      syncMirrors: () => {},
    });
  });
  assert.ok(Array.isArray(S.mission.midEventsFired), 'maybeTriggerMidStageEvent must normalize null midEventsFired to array');
});
