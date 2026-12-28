import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAME_RULES,
  OT6_SHIFT_GUARDRAIL_IDS,
  PERSONAS,
  RETRO_UPGRADES,
  evaluateOutcomeTrophies,
  getCompactAfterK,
  getEffectiveSmartMax,
  getHandoffCapK,
  getOvertimeMilestoneTwist,
  getReviewRisk,
  getViewModel,
  hourCost,
  tokenCost,
} from '../../public/play/rules.js';
import {
  estimateMinStageHoursForCaprice,
  getSpareCapriceThreshold,
  localizeCaprice,
  localizeOvertimeMilestoneTwist,
  localizeOvertimeModifiers,
  maybeTriggerMidStageEvent,
} from '../../public/play/run.js';
import { predictActionContextPreview } from '../../public/play/forecast.js';
import { makePolicy } from '../../agents/policy.mjs';
import {
  jumpRogueliteStage,
  loadKernel,
  simulateFreeRunKernel,
  startRun,
} from './_helpers.mjs';

const SHARED_KERNEL = loadKernel();

test('Issue #33 AC1: real-kernel helper keeps integer S.turn & step legality, and optimal_no_retro honors skipRetro via retro_skip in Free Run', () => {
  let retroWindowsSeen = 0;
  let retroSkipsSent = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const { S } = simulateFreeRunKernel(seed * 31 + 7, {
      kernelSession: SHARED_KERNEL,
      personaId: 'default',
      policyFn: makePolicy('optimal_no_retro', { targetOvertimeDays: 0 }),
      maxSteps: 350,
      lockChips: true,
      onStepBefore: ({ O }) => {
        if (O.retroWindow) retroWindowsSeen += 1;
      },
      onStepAfter: ({ S: st, act }) => {
        assert.equal(Number.isInteger(st.turn), true, 'S.turn must always remain an integer');
        if (act === 'retro_skip') retroSkipsSent += 1;
      },
    });
    assert.equal(
      S.shelf.retroChips.length,
      0,
      `Seed ${seed * 31 + 7}: optimal_no_retro with locked debt_audit must finish with 0 guardrails (got [${S.shelf.retroChips.join(', ')}])`,
    );
  }
  assert.ok(retroWindowsSeen > 0 && retroSkipsSent === retroWindowsSeen, `optimal_no_retro must emit real retro_skip on every /retro window (${retroSkipsSent}/${retroWindowsSeen})`);
});

test('Issue #33 AC2: OT6 guardrail conversions trigger strictly under freeActionsCap === 0, never prematurely on OT3-OT5 after spending 1 free action', () => {
  const { api } = loadKernel();

  // Helper: set up an OT4 stage (freeActionsCap = 1, freeActionsUsed = 1) -> NOT OT6!
  const setupOt4AfterFreeUse = (chips) => {
    jumpRogueliteStage(api, 701, 4);
    const S = api.state();
    S.run.day = 9;
    S.run.overtimeDay = 4;
    S.run.isOvertime = true;
    S.mission.overtimeDay = 4;
    S.mission.freeActionsCap = 1;
    S.mission.freeActionsUsed = 1; // 1 free action already spent on OT4!
    S.shelf.retroChips = chips.slice();
    S.shelf.collectedRetroChips = chips.slice();
    S.shelf.glossary = false;
    S.mission.jargonFog = false;
    S.mission.jargonCleared = true;
    S.mission.backlogChaos = false;
    S.mission.triaged = true;
    S.mission.bugActive = false;
    S.mission.bugFixed = true;
    S.mission.externalUnknown = false;
    S.mission.researched = true;
    S.mission.stakeholderBlocked = false;
    S.mission.questionnaireDone = true;
    S.mission.epicScale = false;
    S.mission.wayfound = true;
    S.mission.mudDebt = false;
    S.mission.archRefactored = true;
    S.mission.uiFog = false;
    S.mission.prototyped = true;
    S.mission.prototypeReturned = true;
    S.mission.handoffExternal = false;
    S.mission.handoffExternalDone = true;
    S.mission.humanWall = true;
    S.mission.wizardDone = false;
    S.mission.grilled = true;
    S.mission.grillSource = 'shelf';
    S.mission.specDone = true;
    S.mission.ticketsDone = true;
    S.mission.multiTicket = true;
    S.mission.reviewBouncedOnce = false;
    S.stack = [{ id: 's1', kind: 'logs', tokensK: 80, noise: true, jargon: false }];
    S.contextK = 80;
    S.hoursLeft = 6;
    api.restore(S);
    return api.state();
  };

  // 1. UI ot6Shifted is false on OT4 even after spending 1 free action
  {
    const st = setupOt4AfterFreeUse(['quick_clear', 'auto_wizard', 'handoff_relay', 'monorepo_steroids']);
    const vm = getViewModel(st, 'en');
    for (const syn of vm.synergies) {
      assert.equal(syn.ot6Shifted, false, `OT4 ${syn.id} must NOT report ot6Shifted after spending 1 free action`);
    }
  }

  // 2. handoff_relay stays at 30k (not 24k) and does NOT apply OT6 -6k on /grill or /to-spec
  {
    const st = setupOt4AfterFreeUse(['handoff_relay']);
    assert.equal(getHandoffCapK(st), 30, 'OT4 after 1 free action: handoff_relay cap must remain 30k (not 24k)');
    assert.equal(tokenCost(st, 'grill'), 22, 'OT4 after 1 free action: handoff_relay must NOT discount /grill');
    assert.equal(tokenCost(st, 'to-spec'), 24, 'OT4 after 1 free action: handoff_relay must NOT discount /to-spec');
  }

  // 3. auto_wizard stays 14k (not 0k) and does NOT arm -8% review risk cut on OT4
  {
    const st = setupOt4AfterFreeUse(['auto_wizard']);
    assert.equal(tokenCost(st, 'wizard'), 14, 'OT4 after 1 free action: auto_wizard must NOT convert /wizard to 0k');
    assert.equal(api.step('wizard'), true);
    assert.equal(api.state().mission.autoWizardRiskCut || 0, 0, 'OT4 after 1 free action: auto_wizard must NOT arm OT6 risk cut');
  }

  // 4. quick_clear does NOT arm OT6 -10k / -8% risk on OT4
  {
    setupOt4AfterFreeUse(['quick_clear']);
    assert.equal(hourCost(api.state(), 'clear'), 1);
    assert.equal(api.step('clear'), true);
    assert.equal(api.state().mission.quickClearDiscountK || 0, 0, 'OT4 quick_clear must NOT arm OT6 -10k discount');
    assert.equal(api.state().mission.quickClearRiskCut || 0, 0, 'OT4 quick_clear must NOT arm OT6 -8% risk cut');
  }

  // 5. monorepo_steroids keeps normal +8k / +12% (not OT6 -8k / +6%) on OT4
  {
    const st = setupOt4AfterFreeUse(['monorepo_steroids']);
    st.mission.humanWall = false;
    st.mission.wizardDone = true;
    st.shelf.glossary = true;
    st.stack = [];
    st.contextK = 0;
    api.restore(st);
    assert.equal(tokenCost(api.state(), 'implement-spec'), 29, 'OT4 monorepo_steroids must keep +8k (21 + 8 = 29k), not OT6 -8k');
    assert.equal(getReviewRisk(api.state(), 'implement-spec'), 12, 'OT4 monorepo_steroids must keep +12% risk, not OT6 +6%');
  }

  // 6. subagent_pool does NOT arm OT6 -6k next skill or x0.45 boost on OT4
  {
    setupOt4AfterFreeUse(['subagent_pool']);
    assert.equal(api.step('subagent'), true);
    assert.equal(api.state().mission.subagentPoolDiscountK || 0, 0, 'OT4 subagent_pool must NOT arm OT6 -6k discount');
  }

  // 7. smart_compact keeps 34% (not 28%) and does NOT set smartCompactOt6Clean on OT4
  {
    const st = setupOt4AfterFreeUse(['smart_compact']);
    st.mission.grilled = false;
    st.stack = [{ id: 'b1', kind: 'logs', tokensK: 100, noise: true, jargon: false }];
    st.contextK = 100;
    api.restore(st);
    assert.equal(getCompactAfterK(api.state()), 34, 'OT4 smart_compact forecast must be 34k, not 28k');
    assert.equal(api.step('compact'), true);
    assert.equal(api.state().contextK, 34, 'OT4 smart_compact execution must be 34k, not 28k');
    assert.equal(api.state().mission.smartCompactOt6Clean, false, 'OT4 smart_compact must NOT set smartCompactOt6Clean');
  }

  // 8. blitz_grill does NOT gain OT6 -6k on /grill on OT4 after 1 free action
  {
    const st = setupOt4AfterFreeUse(['blitz_grill']);
    assert.equal(tokenCost(st, 'grill'), 22, 'OT4 blitz_grill must NOT gain OT6 -6k on /grill');
  }

  // 9. deep_modules does NOT gain OT6 -8k on /arch on OT4 after 1 free action, DOES gain -8k at freeActionsCap === 0
  {
    const st = setupOt4AfterFreeUse(['deep_modules']);
    assert.equal(tokenCost(st, 'arch'), 20, 'OT4 deep_modules must NOT gain OT6 -8k on /arch');
    st.mission.freeActionsCap = 0;
    st.mission.freeActionsUsed = 0;
    st.run.overtimeDay = 6;
    api.restore(st);
    assert.equal(tokenCost(api.state(), 'arch'), 12, 'OT6 deep_modules 1st /arch must gain -8k (20 -> 12k)');
    const vmOt6 = getViewModel(api.state(), 'en');
    assert.equal(vmOt6.synergies.find((x) => x.id === 'deep_modules')?.ot6Shifted, true, 'OT6 UI ot6Shifted must be true for deep_modules');
  }
});

test('Issue #33 AC3: Pre-OT6 Pit-Stop marks EVERY guardrail whose 0h cost changes between OT5 and OT6 (incl. blitz_grill & deep_modules) and never offers them', () => {
  // Dynamically discover every guardrail whose hourCost changes between freeActionsCap=1 and freeActionsCap=0
  const { api } = loadKernel();
  const skillsToProbe = ['clear', 'compact', 'handoff', 'subagent', 'research', 'wizard', 'arch', 'to-spec', 'implement-spec'];
  const actualShifting = new Set();
  for (const u of RETRO_UPGRADES) {
    jumpRogueliteStage(api, 811, 5);
    const base = api.state();
    base.shelf.retroChips = [u.id];
    base.mission.freeActionsUsed = 0;
    base.mission.clearTax = false;
    for (const sk of skillsToProbe) {
      base.mission.freeActionsCap = 1;
      const hOt5 = hourCost(base, sk);
      base.mission.freeActionsCap = 0;
      const hOt6 = hourCost(base, sk);
      if (hOt5 !== hOt6) actualShifting.add(u.id);
    }
  }
  assert.ok(actualShifting.has('blitz_grill'), 'Probe must detect blitz_grill 0h shift');
  assert.ok(actualShifting.has('deep_modules'), 'Probe must detect deep_modules 0h shift');
  assert.deepEqual(
    [...OT6_SHIFT_GUARDRAIL_IDS].sort(),
    [...actualShifting].sort(),
    'OT6_SHIFT_GUARDRAIL_IDS must match 100% of guardrails whose hourCost shifts between OT5 and OT6',
  );

  // Trigger Pre-OT6 Pit-Stop across 30 seeds with blitz_grill & deep_modules equipped
  for (let seed = 1; seed <= 30; seed += 1) {
    startRun(api, seed * 17 + 3);
    const S = api.state();
    S.run.day = 10;
    S.run.overtimeDay = 5;
    S.run.isOvertime = true;
    S.run.bossDefeated = true;
    S.run.phase = 'stage';
    S.shelf.retroChips = ['blitz_grill', 'deep_modules', 'clean_pr'];
    S.shelf.collectedRetroChips = S.shelf.retroChips.slice();
    S.mission = {
      ...S.mission,
      num: 10,
      runDay: 10,
      overtimeDay: 5,
      bugOnly: true,
      bugActive: true,
      bugFixed: false,
      jargonFog: false,
      jargonCleared: true,
      humanWall: false,
      wizardDone: true,
      grantsChip: false,
      reviewBouncedOnce: true,
      freeActionsCap: 1,
      freeActionsUsed: 0,
    };
    S.stack = [];
    S.contextK = 0;
    S.hoursLeft = 5;
    S.hoursLimit = 5;
    S.repoHealth = 90;
    api.restore(S);
    assert.equal(api.step('diagnose'), true);
    const st = api.state();
    assert.equal(st.mission.preOt6Rebuild, true);
    for (const cid of st.mission.retroChoices) {
      assert.equal(OT6_SHIFT_GUARDRAIL_IDS.has(cid), false, `Seed ${seed}: Pit-Stop must never offer 0h-shifting guardrail "${cid}"`);
    }
    if (seed === 1) {
      for (const loc of ['en', 'zh', 'ru']) {
        const vm = getViewModel(st, loc);
        assert.deepEqual([...vm.mission.preOt6PitStop.shiftingChipIds], ['blitz_grill', 'deep_modules']);
        for (const id of ['blitz_grill', 'deep_modules']) {
          const syn = vm.synergies.find((x) => x.id === id);
          assert.equal(syn.ot6Shifted, true, `${loc}: ${id} must be flagged ot6Shifted`);
          assert.ok(syn.ot6EffectNote.length >= 10 && !syn.ot6EffectNote.includes('synergy_'), `${loc}: ${id} must have localized ot6EffectNote`);
        }
      }
    }
  }
});

test('Issue #33 AC4: smart_compact 28% OT6 forecast/execution parity & 1st-compact-only; single pre-consumption review risk; honest OT6 milestone heal & clean-day criteria', () => {
  const { api } = loadKernel();

  // 1. smart_compact OT6+: 1st /compact forecasts & executes 28% with 0% compaction risk; 2nd /compact on same stage forecasts & executes 34% with +6% risk!
  {
    jumpRogueliteStage(api, 901, 4);
    const S = api.state();
    S.shelf.retroChips = ['smart_compact'];
    S.shelf.glossary = true;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    S.mission.jargonFog = false;
    S.mission.jargonCleared = true;
    S.mission.grilled = false;
    S.stack = [{ id: 'b1', kind: 'logs', tokensK: 100, noise: true, jargon: false }];
    S.contextK = 100;
    S.hoursLeft = 6;
    api.restore(S);

    assert.equal(getCompactAfterK(api.state()), 28, 'OT6+ 1st smart_compact forecast must be 28k');
    const prev1 = predictActionContextPreview(GAME_RULES, api.state(), 'compact', 'en');
    assert.equal(prev1.nextK, 28, 'OT6+ 1st smart_compact predictActionContextPreview must be 28k');
    assert.equal(api.step('compact'), true);
    assert.equal(api.state().contextK, 28, 'OT6+ 1st smart_compact execution must be 28k');
    assert.equal(api.state().mission.smartCompactOt6Clean, true, '1st OT6+ smart_compact must arm clean 0% risk');

    // Refill stack to 100k on the SAME stage -> 2nd /compact must revert to 34% and drop smartCompactOt6Clean!
    const S2 = api.state();
    S2.stack = [{ id: 'b2', kind: 'logs', tokensK: 100, noise: true, jargon: false }];
    S2.contextK = 100;
    api.restore(S2);
    assert.equal(getCompactAfterK(api.state()), 34, 'OT6+ 2nd smart_compact forecast must revert to 34k');
    const prev2 = predictActionContextPreview(GAME_RULES, api.state(), 'compact', 'en');
    assert.equal(prev2.nextK, 34, 'OT6+ 2nd smart_compact preview must revert to 34k');
    assert.equal(api.step('compact'), true);
    assert.equal(api.state().contextK, 34, 'OT6+ 2nd smart_compact execution must be 34k');
    assert.equal(api.state().mission.smartCompactOt6Clean, false, '2nd /compact on same stage must reset smartCompactOt6Clean to false');

    // Verify compaction review risk is now +6% (not 0%)
    const S3 = api.state();
    S3.mission.jargonFog = false;
    S3.mission.jargonCleared = true;
    S3.mission.backlogChaos = false;
    S3.mission.triaged = true;
    S3.mission.bugActive = false;
    S3.mission.bugFixed = true;
    S3.mission.externalUnknown = false;
    S3.mission.researched = true;
    S3.mission.stakeholderBlocked = false;
    S3.mission.questionnaireDone = true;
    S3.mission.epicScale = false;
    S3.mission.wayfound = true;
    S3.mission.mudDebt = false;
    S3.mission.archRefactored = true;
    S3.mission.grilled = true;
    S3.mission.grillSource = 'shelf';
    S3.mission.specDone = true;
    S3.mission.ticketsDone = true;
    S3.mission.multiTicket = false;
    S3.mission.uiFog = false;
    S3.mission.prototyped = true;
    S3.mission.prototypeReturned = true;
    S3.mission.handoffExternal = false;
    S3.mission.handoffExternalDone = true;
    S3.mission.humanWall = false;
    S3.mission.wizardDone = true;
    S3.mission.reviewBouncedOnce = false;
    S3.mission.smartZoneOverride = 100;
    api.restore(S3);
    assert.equal(getReviewRisk(api.state(), 'implement'), 6, 'After 2nd /compact on same OT6 stage, compaction review risk must be +6%');
  }

  // 2. Single pre-consumption review risk: quick_clear -10k discount & OT4 free-slot consumption never cause execution risk to diverge from forecast!
  {
    jumpRogueliteStage(api, 902, 4);
    const S = api.state();
    S.shelf.retroChips = ['quick_clear'];
    S.shelf.glossary = true;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    S.mission.quickClearDiscountK = 10; // next /implement costs 15 - 10 = 5k (96 + 5 = 101k Risk Zone, NOT 96 + 15 = 111k!)
    S.mission.quickClearRiskCut = 8;
    S.mission.offRepo = false;
    S.mission.bugOnly = false;
    S.mission.bugActive = false;
    S.mission.bugFixed = true;
    S.mission.jargonFog = false;
    S.mission.jargonCleared = true;
    S.mission.backlogChaos = false;
    S.mission.triaged = true;
    S.mission.externalUnknown = false;
    S.mission.researched = true;
    S.mission.stakeholderBlocked = false;
    S.mission.questionnaireDone = true;
    S.mission.epicScale = false;
    S.mission.wayfound = true;
    S.mission.mudDebt = false;
    S.mission.archRefactored = true;
    S.mission.uiFog = false;
    S.mission.prototyped = true;
    S.mission.prototypeReturned = true;
    S.mission.handoffExternal = false;
    S.mission.handoffExternalDone = true;
    S.mission.humanWall = false;
    S.mission.wizardDone = true;
    S.mission.grilled = true;
    S.mission.grillSource = 'shelf';
    S.mission.multiTicket = false;
    S.mission.reviewBouncedOnce = false;
    S.mission.smartZoneOverride = 100;
    // Stack at 90k: with -10k discount implement adds 5k -> 95k (Smart Zone -> 0% risk!).
    // Without pre-consumption risk, zeroing quickClearDiscountK first would see 90 + 15 = 105k (Risk Zone -> >0% risk!).
    S.stack = [{ id: 's1', kind: 'task', tokensK: 90, noise: false, jargon: false }];
    S.contextK = 90;
    S.hoursLeft = 5;
    api.restore(S);
    const forecastRisk = getReviewRisk(api.state(), 'implement');
    assert.equal(forecastRisk, 0, 'Pre-consumption forecast risk at 90k + 5k = 95k must be 0%');
    const preview = predictActionContextPreview(GAME_RULES, api.state(), 'implement', 'en');
    assert.equal(preview.reviewRisk, 0);
    // Execute across 40 seeds — must NEVER bounce when forecast risk is 0%
    const baseSnap = api.state();
    for (let s = 1; s <= 40; s += 1) {
      const snap = structuredClone(baseSnap);
      snap.seed = s * 73 + 1;
      api.restore(snap);
      assert.equal(api.step('implement'), true);
      assert.equal(api.state().mission.pendingReviewChoice, null, `Seed ${s}: 0% forecast risk must never trigger a review bounce`);
    }
  }

  // 3. Honest OT6 milestone heal (+3% under 0.5x healMult) & clean-day criteria (0 mistakes, 0 review bounces)
  {
    const tw6 = getOvertimeMilestoneTwist(6);
    assert.equal(tw6.id, 'zero_hour_lock');
    assert.equal(tw6.effectiveCleanRewardHeal, 3, 'OT6 milestone effective heal under 0.5x healMult must be +3%');
    for (const loc of ['en', 'zh', 'ru']) {
      const lt6 = localizeOvertimeMilestoneTwist(tw6, loc);
      assert.ok(lt6.desc.includes('+3%') && lt6.reward.includes('+3%') && lt6.modText.includes('+3%'), `${loc}: OT6 milestone copy must advertise +3% effective heal, got ${lt6.desc}`);
      assert.equal(lt6.desc.includes('+6%'), false, `${loc}: OT6 milestone copy must NOT advertise +6%`);
      const mods6 = localizeOvertimeModifiers(6, loc);
      const m6 = mods6.find((x) => x.twistId === 'zero_hour_lock');
      assert.ok(m6 && m6.text.includes('+3%'), `${loc}: OT6 modifier pill must advertise +3%`);
      const tw3 = getOvertimeMilestoneTwist(3);
      const lt3 = localizeOvertimeMilestoneTwist(tw3, loc);
      assert.ok(lt3.desc.includes('+6%'), `${loc}: OT3 milestone (healMult=1) must advertise +6%`);
    }

    // Verify clean-day bonus is NOT awarded after a stage mistake (stageMistakes = 1) and IS awarded cleanly (+3% HP)
    const runOt6Milestone = (withMistake) => {
      startRun(api, 505);
      const S = api.state();
      S.run.day = 11;
      S.run.overtimeDay = 6;
      S.run.isOvertime = true;
      S.run.bossDefeated = true;
      S.run.phase = 'stage';
      S.mission = {
        ...S.mission,
        num: 10,
        runDay: 11,
        overtimeDay: 6,
        healMult: 0.5,
        overtimeMilestoneTwist: getOvertimeMilestoneTwist(6),
        bugOnly: true,
        bugActive: true,
        bugFixed: false,
        jargonFog: false,
        jargonCleared: true,
        humanWall: false,
        wizardDone: true,
        grantsChip: false,
        reviewBouncedOnce: true,
        stageMistakes: withMistake ? 1 : 0,
        stageReviewBounced: false,
        stageTornadoHits: 0,
        denisHackUsedThisStage: false,
      };
      S.stack = [];
      S.contextK = 0;
      S.hoursLeft = 4;
      S.hoursLimit = 4;
      S.repoHealth = 80;
      S.score = 1000;
      api.restore(S);
      assert.equal(api.step('diagnose'), true);
      return api.state();
    };
    const cleanSt = runOt6Milestone(false);
    const mistakeSt = runOt6Milestone(true);
    assert.equal(cleanSt.repoHealth, 83, 'Clean OT6 milestone clear must heal exact +3% HP (80 -> 83)');
    assert.equal(mistakeSt.repoHealth, 80, 'OT6 milestone with stageMistakes=1 must NOT award clean-day heal');
    assert.ok(cleanSt.score >= mistakeSt.score + 80, 'Clean OT6 milestone clear must award +80 milestone score over mistake clear');
  }
});

test('Issue #33 AC5: honest personas (no hidden OT overrides), Matt primary+holdout parity, deep_modules <=50% share & shuffled debt_audit, yolo_deploy non-negative OT, s_rank/king_duct_tape copy', () => {
  // 1. Verify NO hidden Denis OT hour/risk overrides: Denis keeps +1h on OT7+ and constant +15% Standards risk
  {
    const { api } = loadKernel();
    startRun(api, 77, { personaId: 'denis' });
    const S = api.state();
    S.run.day = 12;
    S.run.overtimeDay = 7;
    S.run.isOvertime = true;
    S.run.currentChoices = [{
      nodeId: 'run-d12-c0-product_feature',
      choiceIndex: 0,
      day: 12,
      overtimeDay: 7,
      type: 'product_feature',
      bonusHoursNext: 0,
      rareRetro: false,
      scenarioId: 'cart-oneclick-ui',
      domain: 'cart',
      speaker: 'lena',
      emotion: 'pitch',
    }];
    api.restore(S);
    assert.equal(api.step('choose_node_0'), true);
    const denisH = api.state().hoursLimit;

    startRun(api, 77, { personaId: 'default' });
    const S2 = api.state();
    S2.run.day = 12;
    S2.run.overtimeDay = 7;
    S2.run.isOvertime = true;
    S2.run.currentChoices = [{
      nodeId: 'run-d12-c0-product_feature',
      choiceIndex: 0,
      day: 12,
      overtimeDay: 7,
      type: 'product_feature',
      bonusHoursNext: 0,
      rareRetro: false,
      scenarioId: 'cart-oneclick-ui',
      domain: 'cart',
      speaker: 'lena',
      emotion: 'pitch',
    }];
    api.restore(S2);
    assert.equal(api.step('choose_node_0'), true);
    const defaultH = api.state().hoursLimit;
    assert.equal(denisH, defaultH + 1, 'Denis must honestly keep his documented +1h on OT7+ (no hidden clamp)');
    assert.equal(PERSONAS.find((p) => p.id === 'denis').startHealth, 80);
    assert.equal(PERSONAS.find((p) => p.id === 'denis').standardsRiskPenalty, 15);
    assert.equal(PERSONAS.find((p) => p.id === 'matt').ot6FloorProtected, true);
    assert.equal(PERSONAS.find((p) => p.id === 'matt').overtimeGlossaryDiscountK, 4);
  }

  // 2. debt_audit clean entry does NOT drop guaranteed #1 deep_modules
  {
    const { api } = loadKernel();
    const firstDrops = new Set();
    for (let seed = 1; seed <= 25; seed += 1) {
      startRun(api, seed * 29 + 1);
      const S = api.state();
      S.run.phase = 'stage';
      S.mission = {
        ...S.mission,
        num: 10,
        runDay: 1,
        runNodeType: 'debt_audit',
        debtAuditCleanEntry: true,
        mudDebt: true,
        archPlanned: true,
        archRefactored: false,
        multiTicket: false,
        bugOnly: false,
        bugActive: false,
        bugFixed: true,
        jargonFog: false,
        jargonCleared: true,
        backlogChaos: false,
        triaged: true,
        externalUnknown: false,
        researched: true,
        stakeholderBlocked: false,
        questionnaireDone: true,
        epicScale: false,
        wayfound: true,
        uiFog: false,
        prototyped: true,
        prototypeReturned: true,
        humanWall: false,
        wizardDone: true,
        grilled: true,
        reviewBouncedOnce: true,
        grantsChip: false,
      };
      S.shelf.glossary = true;
      S.shelf.retroChips = [];
      S.stack = [];
      S.contextK = 0;
      S.hoursLeft = 5;
      S.repoHealth = 95;
      api.restore(S);
      assert.equal(api.step('implement'), true);
      if (api.state().shelf.retroChips[0]) firstDrops.add(api.state().shelf.retroChips[0]);
    }
    assert.ok(firstDrops.size >= 3, `Clean debt_audit must drop varied guardrails (not guaranteed #1 deep_modules), got [${[...firstDrops].join(', ')}]`);
  }

  // 3. Matt competitive on BOTH primary and independent holdout seeds; deep_modules <= 50% of full build value; yolo_deploy >= 0 OT value
  const avg = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
  const runOtAvg = (seeds, personaId, opts = {}, initChips = null) => {
    const ots = [];
    let wins5d = 0;
    const pol = makePolicy('optimal', { targetOvertimeDays: 25, ...opts });
    for (const seed of seeds) {
      const { S, status } = simulateFreeRunKernel(seed, {
        kernelSession: SHARED_KERNEL,
        personaId,
        policyFn: pol,
        initChips,
        lockChips: Boolean(opts.lockChips),
        skipAllRetro: Boolean(opts.skipRetro),
        maxSteps: 600,
      });
      if (status === 'won' || S.run.bossDefeated) wins5d += 1;
      ots.push(Math.max(0, (S.run.completedNodes || []).length - 5));
    }
    return { avg: avg(ots), max: Math.max(...ots), wins5d };
  };

  const primarySeeds = Array.from({ length: 40 }, (_, i) => (i + 1) * 97 + 13);
  const holdoutSeeds = Array.from({ length: 40 }, (_, i) => (i + 1) * 193 + 7001);

  const primDef = runOtAvg(primarySeeds, 'default');
  const primMatt = runOtAvg(primarySeeds, 'matt');
  const primDenis = runOtAvg(primarySeeds, 'denis');
  assert.equal(primMatt.wins5d, primarySeeds.length, 'Matt must maintain 100% 5-day survivability on primary seeds');
  assert.ok(primMatt.avg >= primDef.avg - 0.15, `Primary Matt (${primMatt.avg.toFixed(2)}) must stay competitive with Default (${primDef.avg.toFixed(2)})`);
  assert.ok(primMatt.avg >= primDenis.avg - 0.5, `Primary Matt (${primMatt.avg.toFixed(2)}) must stay competitive with Denis (${primDenis.avg.toFixed(2)})`);

  const holdDef = runOtAvg(holdoutSeeds, 'default');
  const holdMatt = runOtAvg(holdoutSeeds, 'matt');
  const holdDenis = runOtAvg(holdoutSeeds, 'denis');
  assert.equal(holdMatt.wins5d, holdoutSeeds.length, 'Matt must maintain 100% 5-day survivability on independent holdout seeds');
  assert.ok(holdMatt.avg >= holdDef.avg - 0.15, `Holdout Matt (${holdMatt.avg.toFixed(2)}) must stay competitive with Default (${holdDef.avg.toFixed(2)})`);
  assert.ok(holdMatt.avg >= holdDenis.avg - 0.5, `Holdout Matt (${holdMatt.avg.toFixed(2)}) must stay competitive with Denis (${holdDenis.avg.toFixed(2)})`);

  const noChips = runOtAvg(primarySeeds, 'default', { skipRetro: true, lockChips: true }, []);
  const deepOnly = runOtAvg(primarySeeds, 'default', { skipRetro: true, lockChips: true }, ['deep_modules']);
  const yoloOnly = runOtAvg(primarySeeds, 'default', { skipRetro: true, lockChips: true }, ['yolo_deploy']);
  const fullGain = primDef.avg - noChips.avg;
  const deepGain = deepOnly.avg - noChips.avg;
  const yoloGain = yoloOnly.avg - noChips.avg;
  assert.ok(fullGain > 1.2, `Full build OT gain must be substantial (got +${fullGain.toFixed(2)})`);
  assert.ok(
    deepGain <= fullGain * 0.5,
    `deep_modules alone (+${deepGain.toFixed(2)}) must NOT dominate >50% of full build value (+${fullGain.toFixed(2)}, share=${((deepGain / fullGain) * 100).toFixed(1)}%)`,
  );
  assert.ok(
    yoloGain >= 0,
    `yolo_deploy must achieve non-negative OT expectation under intentional play (got ${yoloGain >= 0 ? '+' : ''}${yoloGain.toFixed(2)})`,
  );

  // 4. s_rank / king_duct_tape copy has no contradiction when 2 shortcuts are rehabilitated
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const zh = JSON.parse(readFileSync(new URL('../../public/play/i18n/zh.json', import.meta.url), 'utf8'));
  assert.ok(/unrehabilitated/i.test(en.trophy_s_rank_desc), `EN trophy_s_rank_desc must specify unrehabilitated shortcuts: ${en.trophy_s_rank_desc}`);
  assert.ok(/нереабилитирован/i.test(ru.trophy_s_rank_desc), `RU trophy_s_rank_desc must specify unrehabilitated shortcuts: ${ru.trophy_s_rank_desc}`);
  assert.ok(/未拆除/.test(zh.trophy_s_rank_desc), `ZH trophy_s_rank_desc must specify unrehabilitated shortcuts: ${zh.trophy_s_rank_desc}`);

  const synthView = {
    status: 'won',
    run: { active: true, bossDefeated: true, completedNodes: new Array(5).fill({ day: 1 }) },
    rank: { rank: 'S' },
    trail: { denisHacksUsed: 2, denisHacksRehabilitated: 2 },
  };
  const trophies = evaluateOutcomeTrophies(synthView);
  assert.ok(trophies.includes('s_rank') && trophies.includes('king_duct_tape'), 'Rehabilitated 2-shortcut S-rank run grants both trophies cleanly with consistent copy');
});

test('Issue #33 AC6: spare_4h excludes impossible Day 1 prototype nodes (incl. seeds 5 & 10) and adjusts cleanly when a mid-stage blocker fires', () => {
  const { api } = loadKernel();

  // 1. Seeds 5 and 10 Day 1 prototype nodes must NOT roll spare_4h
  for (const seed of [5, 10, 179]) {
    startRun(api, seed, { personaId: 'default' });
    assert.equal(api.step('choose_node_0'), true);
    const st = api.state();
    assert.notEqual(
      st.mission.caprice && st.mission.caprice.id,
      'spare_4h',
      `Seed ${seed} Day 1 (${st.mission.scenarioId}, ${st.hoursLimit}h) must NOT roll impossible spare_4h`,
    );
  }

  // 2. Across 200 seeds, every Day 1 spare_4h node satisfies realistic clean-plan & clear minimums
  let spareAssigned = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    for (const ch of ['choose_node_0', 'choose_node_1']) {
      startRun(SHARED_KERNEL.api, seed, { personaId: 'default' });
      assert.equal(SHARED_KERNEL.api.step(ch), true);
      const S = SHARED_KERNEL.kernel.S;
      if (S.mission.caprice && S.mission.caprice.id === 'spare_4h') {
        spareAssigned += 1;
        const threshold = getSpareCapriceThreshold(S.hoursLimit, S.mission);
        const minH = estimateMinStageHoursForCaprice(S.mission, {
          startStack: S.stack,
          effectiveSmartMax: getEffectiveSmartMax(S),
          hasGlossary: Boolean(S.shelf.glossary),
          chips: S.shelf.retroChips,
          persona: S.persona,
          freeActionsCap: S.mission.freeActionsCap,
          hasDocsAgents: Boolean(S.shelf.docsAgents),
        });
        assert.ok(
          S.hoursLimit - minH >= threshold,
          `Seed ${seed} ${ch} (${S.mission.scenarioId}): hLim=${S.hoursLimit} minH=${minH} < threshold=${threshold}`,
        );
      }
    }
  }
  assert.ok(spareAssigned > 0, 'spare_4h must remain reachable on genuinely feasible Day 1 nodes');

  // 3. When a mid-stage blocker (jargon_burst) fires on a spare_4h stage, threshold adjusts cleanly in both ViewModel and completion check!
  jumpRogueliteStage(api, 777, 1);
  const S = api.state();
  S.hoursLimit = 11;
  S.hoursLeft = 6;
  S.mission.caprice = { id: 'spare_4h', bonusScore: 65 };
  S.mission.spareCapriceBlockerHours = 0;
  S.mission.jargonFog = false;
  S.mission.jargonCleared = true;
  S.mission.finalStagePrettyJargon = true; // deterministically fires jargon_burst
  S.mission.midEventsFired = [];
  S.ok = true;
  api.restore(S);

  assert.equal(getSpareCapriceThreshold(11, api.state().mission), 3, 'Base spare_4h threshold for 11h is 3h');
  const liveS = api.state();
  maybeTriggerMidStageEvent(liveS, 'grill', {
    knownSkills: () => new Set(['wait-what', 'wizard']),
    getEffectiveSmartMax,
    hasChip: () => false,
    consumeSynergyUse: () => false,
    recordGuardrailIntercept: () => {},
    guardrailInterceptMsg: () => ({ key: 'noop' }),
    pushStackBlock: (st, b) => { st.stack.push({ id: 'ev', ...b }); st.contextK += b.tokensK; },
    syncMirrors: () => {},
  });
  assert.equal(liveS.mission.spareCapriceBlockerHours, 1, 'Mid-stage jargon_burst must add +1h spare_4h relief');
  assert.equal(getSpareCapriceThreshold(11, liveS.mission), 2, 'Adjusted spare_4h threshold after mid-stage blocker must be 2h');
  for (const loc of ['en', 'zh', 'ru']) {
    const locCap = localizeCaprice(liveS.mission.caprice, loc, { hoursLimit: 11, mission: liveS.mission });
    assert.equal(locCap.spareThreshold, 2, `${loc}: localizeCaprice must reflect adjusted spareThreshold=2`);
    assert.ok(locCap.title.includes('2'), `${loc}: caprice title must display adjusted 2h threshold, got ${locCap.title}`);
  }
});
