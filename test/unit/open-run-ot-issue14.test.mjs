import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  OT6_SHIFT_GUARDRAIL_IDS,
  OVERTIME_MILESTONE_TWISTS,
  computeRank,
  getEffectiveSmartMax,
  getHandoffCapK,
  getOvertimeMilestoneTwist,
  getReviewRisk,
  getViewModel,
  hourCost,
  tokenCost,
} from '../../public/play/rules.js';
import { localizeOvertimeMilestoneTwist, localizeOvertimeModifiers } from '../../public/play/run.js';
import { makePolicy } from '../../agents/policy.mjs';
import { loadKernel, jumpRogueliteStage, simulateFreeRunKernel, startRun } from './_helpers.mjs';

const SHARED_KERNEL = loadKernel();

function simulateRun(seed, personaId = 'default', opts = {}, maxSteps = 600) {
  const pol = makePolicy('optimal', {
    ...opts,
    ...(opts.skipAllRetro ? { skipRetro: true } : {}),
  });
  let fridayHoursLimit = null;
  let fridayHadTightDeadline = false;
  let freshOffered = 0;
  let freshPicked = 0;
  let preOt6Choices = null;

  const { S, status } = simulateFreeRunKernel(seed, {
    kernelSession: SHARED_KERNEL,
    personaId,
    policyFn: ({ observation: O, legal: l }) => {
      const act = (opts.skipAllRetro && O.retroWindow)
        ? (l.includes('retro_skip') ? 'retro_skip' : l[0])
        : pol({ observation: O, legal: l });
      if (O.retroWindow && ['retro-a', 'retro-b', 'retro-c'].includes(act)) {
        const idx = act === 'retro-a' ? 0 : (act === 'retro-b' ? 1 : 2);
        if ((O.retroChoices || [])[idx] === 'fresh_glossary') freshPicked += 1;
      }
      return act;
    },
    maxSteps,
    lockChips: Boolean(opts.lockChips),
    skipAllRetro: Boolean(opts.skipAllRetro),
    onStepBefore: ({ S: st, O }) => {
      if (st.run.day === 5 && st.run.phase === 'stage' && fridayHoursLimit === null) {
        fridayHoursLimit = st.hoursLimit;
        fridayHadTightDeadline = Boolean(
          st.mission.tightDeadline
          || (st.mission.complications || []).some((c) => (typeof c === 'string' ? c : c && c.id) === 'tight-deadline'),
        );
      }
      if (st.mission && st.mission.retroWindow && st.mission.preOt6Rebuild && !preOt6Choices) {
        preOt6Choices = (st.mission.retroChoices || []).slice();
      }
      if (O.retroWindow && Array.isArray(O.retroChoices) && O.retroChoices.includes('fresh_glossary')) {
        freshOffered += 1;
      }
    },
  });

  return {
    S,
    won: status === 'won' || Boolean(S.run.bossDefeated),
    days: (S.run.completedNodes || []).length,
    otDays: Math.max(0, (S.run.completedNodes || []).length - 5),
    fridayHoursLimit,
    fridayHadTightDeadline,
    freshOffered,
    freshPicked,
    preOt6Choices,
  };
}

test('Issue #14 AC1: Matt achieves 100% 5-day solvability across 120 seeds with zero 15h Friday Bosses, and Matt/Lena stay competitive in Overtime', () => {
  const SEEDS = 120;
  let mattWins = 0;
  let tightCount = 0;
  let sub16Count = 0;

  for (let s = 1; s <= SEEDS; s += 1) {
    const r = simulateRun(s, 'matt', { targetOvertimeDays: 0 }, 350);
    if (r.won) mattWins += 1;
    if (r.fridayHadTightDeadline) tightCount += 1;
    if (r.fridayHoursLimit !== null && r.fridayHoursLimit < 16) sub16Count += 1;
  }

  assert.equal(mattWins, SEEDS, `Matt must achieve 100% 5-day solvability over ${SEEDS} seeds, got ${mattWins}/${SEEDS}`);
  assert.equal(tightCount, 0, 'Friday Boss must NEVER roll tight-deadline complication');
  assert.equal(sub16Count, 0, 'Matt Friday Boss must NEVER drop below 16 hours');

  // Overtime competitiveness across 40 seeds
  const avg = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
  const otByPersona = {};
  for (const p of ['default', 'denis', 'matt', 'lena']) {
    const ots = [];
    for (let s = 1; s <= 40; s += 1) {
      const r = simulateRun(s * 97 + 13, p, { targetOvertimeDays: 25 });
      assert.equal(r.won, true, `${p} seed ${s * 97 + 13} must win 5-day run`);
      ots.push(r.otDays);
    }
    otByPersona[p] = { avg: avg(ots), max: Math.max(...ots) };
    assert.ok(otByPersona[p].max <= 15, `${p} OT max must stay <= 15d, got ${otByPersona[p].max}`);
  }
  assert.ok(
    otByPersona.matt.avg >= otByPersona.default.avg - 0.15,
    `Unlocked Matt OT avg (${otByPersona.matt.avg.toFixed(2)}) must stay competitive with default (${otByPersona.default.avg.toFixed(2)})`,
  );
  assert.ok(
    otByPersona.lena.avg >= otByPersona.default.avg,
    `Unlocked Lena OT avg (${otByPersona.lena.avg.toFixed(2)}) must outperform default (${otByPersona.default.avg.toFixed(2)})`,
  );
});

test('Issue #14 AC2: Pre-OT6 Overtime Pit-Stop exposes OT6 preview, highlights shifting slots, filters 0h offers, and fixes above/below copy', () => {
  // 1. Trigger Pre-OT6 Pit-Stop on OT5 completion and inspect ViewModel across EN/ZH/RU
  const { api } = loadKernel();
  startRun(api, 42);
  const S = api.state();
  S.run.day = 10;
  S.run.overtimeDay = 5;
  S.run.isOvertime = true;
  S.run.bossDefeated = true;
  S.run.phase = 'stage';
  S.shelf.retroChips = ['quick_clear', 'subagent_pool', 'handoff_relay', 'deep_modules', 'clean_pr'];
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
  assert.equal(api.step('diagnose'), true, 'OT5 bug clear should succeed');

  const st = api.state();
  assert.equal(st.mission.retroWindow, true, 'OT5 completion must open Pre-OT6 Pit-Stop /retro window');
  assert.equal(st.mission.preOt6Rebuild, true, 'preOt6Rebuild flag must be true');
  assert.ok(st.mission.retroChoices.length >= 1, 'Pre-OT6 Pit-Stop must offer guardrails');
  for (const cid of st.mission.retroChoices) {
    assert.equal(
      OT6_SHIFT_GUARDRAIL_IDS.has(cid),
      false,
      `Pre-OT6 offer pool must NOT include 0h-shifting guardrail "${cid}"`,
    );
  }

  for (const loc of ['en', 'zh', 'ru']) {
    const vm = getViewModel(st, loc);
    assert.equal(vm.mission.preOt6Rebuild, true, `${loc}: mission.preOt6Rebuild must be true`);
    assert.ok(vm.mission.preOt6PitStop, `${loc}: mission.preOt6PitStop must be populated`);
    assert.equal(vm.mission.preOt6PitStop.nextDay, 11);
    assert.equal(vm.mission.preOt6PitStop.nextOvertimeDay, 6);
    assert.ok(
      vm.mission.preOt6PitStop.nextModifiers.some((m) => m.key === 'ot_mod_free_cap_0'),
      `${loc}: Pit-Stop preview must include OT6 freeActionsCap=0 modifier`,
    );
    assert.ok(
      vm.mission.preOt6PitStop.nextModifiers.some((m) => m.isMilestone && m.twistId === 'zero_hour_lock'),
      `${loc}: Pit-Stop preview must include OT6 milestone twist`,
    );
    assert.deepEqual(
      [...vm.mission.preOt6PitStop.shiftingChipIds],
      ['quick_clear', 'subagent_pool', 'handoff_relay', 'deep_modules'],
      `${loc}: Pit-Stop must highlight all equipped 0h-shifting guardrails including deep_modules`,
    );
    const qcSyn = vm.synergies.find((x) => x.id === 'quick_clear');
    const dmSyn = vm.synergies.find((x) => x.id === 'deep_modules');
    const cpSyn = vm.synergies.find((x) => x.id === 'clean_pr');
    assert.equal(qcSyn.ot6Shifted, true, `${loc}: quick_clear must be flagged ot6Shifted`);
    assert.ok(qcSyn.ot6EffectNote.length >= 10, `${loc}: quick_clear must carry localized ot6EffectNote`);
    assert.equal(dmSyn.ot6Shifted, true, `${loc}: deep_modules must be flagged ot6Shifted (0h /arch shifts at OT6)`);
    assert.ok(dmSyn.ot6EffectNote.length >= 10, `${loc}: deep_modules must carry localized ot6EffectNote`);
    assert.equal(cpSyn.ot6Shifted, false, `${loc}: clean_pr must not be flagged ot6Shifted`);
  }

  // 2. Verify retroShelfFullHint click order ("below" first, then "above") across EN/ZH/RU
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const zh = JSON.parse(readFileSync(new URL('../../public/play/i18n/zh.json', import.meta.url), 'utf8'));
  assert.ok(/below/i.test(en.retroShelfFullHint) && /above/i.test(en.retroShelfFullHint), 'EN retroShelfFullHint must say pick card below first, then slot above');
  assert.ok(/ниже/i.test(ru.retroShelfFullHint) && /выше/i.test(ru.retroShelfFullHint), 'RU retroShelfFullHint must say pick card below (ниже) first, then slot above (выше)');
  assert.ok(zh.retroShelfFullHint.includes('下方') && zh.retroShelfFullHint.includes('上方'), 'ZH retroShelfFullHint must say pick card below (下方) first, then slot above (上方)');
});

test('Issue #14 AC3: OT6+ conversion of all 7 0h guardrails, synergy builds outperforming no_retro, fresh_glossary selection, and 3-day OT milestones', () => {
  const { api } = loadKernel();

  // 1. quick_clear at OT6+ (freeActionsCap = 0): 1st /clear grants -10k next skill and -8% review risk
  {
    jumpRogueliteStage(api, 21, 1);
    const S = api.state();
    S.shelf.retroChips = ['quick_clear'];
    S.shelf.glossary = false;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    S.mission.grilled = true;
    S.mission.backlogChaos = false;
    S.mission.triaged = true;
    S.stack = [{ id: 'n1', kind: 'logs', tokensK: 40, noise: true, jargon: false }];
    S.contextK = 40;
    S.hoursLeft = 6;
    api.restore(S);
    const riskBefore = getReviewRisk(api.state(), 'implement');
    assert.equal(hourCost(api.state(), 'clear'), 1);
    api.step('clear');
    assert.equal(api.state().mission.quickClearDiscountK, 10, 'OT6+ quick_clear must arm -10k next skill discount');
    assert.equal(api.state().mission.quickClearRiskCut, 8, 'OT6+ quick_clear must arm -8% review risk cut');
    assert.equal(tokenCost(api.state(), 'implement'), 10, 'OT6+ quick_clear must reduce /implement from 20k -> 10k');
    assert.equal(getReviewRisk(api.state(), 'implement'), Math.max(0, riskBefore - 8), 'OT6+ quick_clear must cut review risk by -8%');
  }

  // 2. subagent_pool at OT6+: 0k + -6k next skill + x0.45 review cut
  {
    jumpRogueliteStage(api, 22, 2);
    const S = api.state();
    S.shelf.retroChips = ['subagent_pool'];
    S.shelf.glossary = false;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    S.stack = [{ id: 'n1', kind: 'logs', tokensK: 30, noise: true, jargon: false }];
    S.contextK = 30;
    S.hoursLeft = 6;
    api.restore(S);
    assert.equal(tokenCost(api.state(), 'subagent'), 0);
    api.step('subagent');
    assert.equal(api.state().mission.subagentPoolDiscountK, 6, 'OT6+ subagent_pool must arm -6k next skill discount');
  }

  // 3. smart_compact at OT6+: 28% shrink & 0% compaction review risk
  {
    jumpRogueliteStage(api, 23, 4);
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
    api.step('compact');
    assert.equal(api.state().contextK, 28, 'OT6+ smart_compact must compress 100k -> 28k');
    assert.equal(api.state().mission.smartCompactOt6Clean, true, 'OT6+ smart_compact must zero out compaction review risk');
  }

  // 4. handoff_relay at OT6+: 24k handoff cap and -6k on /grill & /to-spec
  {
    jumpRogueliteStage(api, 24, 3);
    const S = api.state();
    S.shelf.retroChips = ['handoff_relay'];
    S.shelf.glossary = false;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    api.restore(S);
    assert.equal(getHandoffCapK(api.state()), 24, 'OT6+ handoff_relay must tighten handoff cap to 24k');
    assert.equal(tokenCost(api.state(), 'grill'), 16, 'OT6+ handoff_relay must cut /grill 22k -> 16k');
    assert.equal(tokenCost(api.state(), 'to-spec'), 18, 'OT6+ handoff_relay must cut /to-spec 24k -> 18k');
  }

  // 5. auto_wizard at OT6+: 0k on 1st /wizard & -8% review risk (plus -4k on /research & /questionnaire)
  {
    jumpRogueliteStage(api, 25, 7);
    const S = api.state();
    S.shelf.retroChips = ['auto_wizard'];
    S.shelf.glossary = false;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    S.mission.humanWall = true;
    S.mission.wizardDone = false;
    S.stack = [{ id: 'w0', kind: 'task', tokensK: 20, noise: false, jargon: false }];
    S.contextK = 20;
    S.hoursLeft = 6;
    api.restore(S);
    assert.equal(tokenCost(api.state(), 'wizard'), 0, 'OT6+ auto_wizard must convert 1st /wizard to 0k');
    assert.equal(tokenCost(api.state(), 'research'), 4, 'auto_wizard must cut /research 8k -> 4k');
    api.step('wizard');
    assert.equal(api.state().contextK, 20, 'OT6+ auto_wizard 1st /wizard must add 0k');
    assert.equal(api.state().mission.autoWizardRiskCut, 8, 'OT6+ auto_wizard must cut review risk by -8%');
  }

  // 6. async_senior at OT6+: Smart Zone shrinks only -8k (not -15k), /research -10k
  {
    jumpRogueliteStage(api, 26, 4);
    const S = api.state();
    S.shelf.retroChips = ['async_senior'];
    S.shelf.glossary = false;
    S.mission.smartZoneOverride = 60;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    api.restore(S);
    assert.equal(getEffectiveSmartMax(api.state()), 52, 'OT6+ async_senior Smart Zone shrink must soften from -15k to -8k (60 -> 52)');
    assert.equal(tokenCost(api.state(), 'research'), 4, 'OT6+ async_senior must cut /research 8k -> 4k');
  }

  // 7. monorepo_steroids at OT6+: converts from +8k to -8k on /implement-spec & /implement, +6% risk
  {
    jumpRogueliteStage(api, 27, 3);
    const S = api.state();
    S.shelf.retroChips = ['monorepo_steroids'];
    S.shelf.glossary = true;
    S.mission.freeActionsCap = 0;
    S.mission.freeActionsUsed = 0;
    S.mission.uiFog = false;
    S.mission.prototypeReturned = true;
    S.mission.grilled = true;
    S.mission.specDone = true;
    S.mission.ticketsDone = true;
    S.mission.multiTicket = true;
    S.stack = [];
    S.contextK = 0;
    api.restore(S);
    assert.equal(tokenCost(api.state(), 'implement-spec'), 13, 'OT6+ monorepo_steroids must convert /implement-spec to -8k (21 - 8 = 13k)');
    assert.equal(tokenCost(api.state(), 'implement'), 7, 'OT6+ monorepo_steroids must convert /implement to -8k (15 - 8 = 7k)');
    assert.equal(getReviewRisk(api.state(), 'implement-spec'), 6, 'OT6+ monorepo_steroids risk must soften to +6%');
  }

  // 8. Rotating Overtime Milestone Twists every 3 OT days across EN/ZH/RU
  assert.equal(OVERTIME_MILESTONE_TWISTS.length, 3);
  assert.equal(getOvertimeMilestoneTwist(0), null);
  assert.equal(getOvertimeMilestoneTwist(1), null);
  assert.equal(getOvertimeMilestoneTwist(2), null);
  assert.equal(getOvertimeMilestoneTwist(3)?.id, 'audit_crunch');
  assert.equal(getOvertimeMilestoneTwist(4), null);
  assert.equal(getOvertimeMilestoneTwist(6)?.id, 'zero_hour_lock');
  assert.equal(getOvertimeMilestoneTwist(9)?.id, 'hot_context');
  assert.equal(getOvertimeMilestoneTwist(12)?.id, 'audit_crunch');
  for (const ot of [3, 6, 9]) {
    const twist = getOvertimeMilestoneTwist(ot);
    for (const loc of ['en', 'zh', 'ru']) {
      const lt = localizeOvertimeMilestoneTwist(twist, loc);
      assert.ok(lt.title.length > 4 && lt.desc.length > 10 && lt.modText.length > 10, `${loc} OT${ot} twist must localize cleanly`);
      const mods = localizeOvertimeModifiers(ot, loc);
      assert.ok(mods.some((m) => m.isMilestone && m.twistId === twist.id), `${loc} OT${ot} modifiers must include milestone twist`);
    }
  }

  // 9. Synergy /retro builds outperform skipping /retro (no_retro & no_chips) in Overtime, and fresh_glossary is picked!
  const SIM_SEEDS = 40;
  let optSum = 0;
  let noRetroSum = 0;
  let noChipsSum = 0;
  let freshOff = 0;
  let freshPick = 0;
  for (let s = 1; s <= SIM_SEEDS; s += 1) {
    const seed = s * 97 + 13;
    const rOpt = simulateRun(seed, 'default', { targetOvertimeDays: 25 });
    const rNoRetro = simulateRun(seed, 'default', { targetOvertimeDays: 25, skipAllRetro: true });
    const rNoChips = simulateRun(seed, 'default', { targetOvertimeDays: 25, skipAllRetro: true, lockChips: true });
    optSum += rOpt.otDays;
    noRetroSum += rNoRetro.otDays;
    noChipsSum += rNoChips.otDays;
    freshOff += rOpt.freshOffered;
    freshPick += rOpt.freshPicked;
  }
  const optAvg = optSum / SIM_SEEDS;
  const noRetroAvg = noRetroSum / SIM_SEEDS;
  const noChipsAvg = noChipsSum / SIM_SEEDS;
  assert.ok(
    optAvg > noRetroAvg,
    `Synergy /retro build OT avg (${optAvg.toFixed(2)}) must outperform skipping /retro (${noRetroAvg.toFixed(2)})`,
  );
  assert.ok(
    optAvg > noChipsAvg + 1.5,
    `Synergy /retro build OT avg (${optAvg.toFixed(2)}) must strongly outperform zero-guardrail runs (${noChipsAvg.toFixed(2)})`,
  );
  assert.ok(freshOff > 0 && freshPick > 0, `Solver must select fresh_glossary when strong (got ${freshPick}/${freshOff})`);
});

test('Issue #14 AC4: Explicit Denis Shortcut rehabilitation cues across badges, shelf bombs, salvage-heal, and notices (EN/ZH/RU)', () => {
  const { api } = loadKernel();
  startRun(api, 55);
  api.step('choose_node_0');

  // 1. Before taking a shortcut on Day 1 (non-final), denisHack exposes canRehabilitate: true
  const vmBefore = getViewModel(api.state(), 'en');
  assert.ok(vmBefore.denisHack, 'Open Run Day 1 must offer a Denis Shortcut');
  assert.equal(vmBefore.denisHack.canRehabilitate, true, 'Non-final Open Run Denis Shortcut must expose canRehabilitate=true');
  assert.equal(vmBefore.denisHack.unrehabilitatedHacks, 0);

  // 2. Take 1 Denis Shortcut -> shelf bomb preview explains rehab in EN/ZH/RU
  assert.equal(api.step('denis_hack'), true);
  assert.equal(api.state().shelf.denisBombs.length, 1);
  assert.equal(api.state().trail.denisHacksUsed, 1);
  for (const loc of ['en', 'zh', 'ru']) {
    const vmBomb = getViewModel(api.state(), loc);
    const bombItem = vmBomb.shelf.find((it) => it.id.startsWith('bomb-'));
    assert.ok(bombItem, `${loc}: armed Denis Time Bomb must appear on Repo Files shelf`);
    assert.ok(
      bombItem.preview.includes('/improve-codebase-architecture') && bombItem.preview.includes('/retro'),
      `${loc}: armed bomb preview must explain both /improve-codebase-architecture and /retro Salvage rehab`,
    );
  }

  // 3. Open /retro with full slots & 1 unrehabilitated hack -> retroSalvageRestoresS is true & salvage-heal restores S + emits explicit rehab notice!
  const sRetro = api.state();
  sRetro.shelf.retroChips = ['tdd_seams', 'double_review', 'clean_pr', 'prompt_cache'];
  sRetro.mission.retroWindow = true;
  sRetro.mission.retroCleared = false;
  sRetro.mission.retroChoices = ['deep_modules', 'fresh_glossary'];
  sRetro.repoHealth = 80;
  api.restore(sRetro);

  const vmRetro = getViewModel(api.state(), 'en');
  assert.equal(vmRetro.mission.retroSalvageDefusesBomb, true, 'mission.retroSalvageDefusesBomb must be true when bomb armed');
  assert.equal(vmRetro.mission.retroSalvageRestoresS, true, 'mission.retroSalvageRestoresS must be true when 1 hack is unrehabilitated');

  api.step('retro-salvage-heal');
  const stAfter = api.state();
  assert.equal(stAfter.shelf.denisBombs.length, 0, 'retro-salvage-heal must defuse armed bomb');
  assert.equal(stAfter.trail.denisHacksRehabilitated, 1, 'retro-salvage-heal must rehabilitate 1 hack');
  for (const loc of ['en', 'zh', 'ru']) {
    const fb = getViewModel(stAfter, loc).feedback;
    assert.ok(/S/.test(fb.consequence) || /S/.test(fb.stamp), `${loc}: salvage-heal rehab feedback must explicitly mention S-rank restoration`);
    if (loc === 'ru') {
      assert.ok(fb.consequence.length <= 120, `RU rehab consequence <= 120 chars (got ${fb.consequence.length})`);
      assert.ok(fb.stamp.length <= 45, `RU rehab stamp <= 45 chars (got ${fb.stamp.length})`);
      assert.ok(fb.bark.text.length <= 45, `RU rehab bark <= 45 chars (got ${fb.bark.text.length})`);
    }
  }

  // Verify S-rank eligibility is restored
  stAfter.run.completedNodes = [
    { day: 1, type: 'product_feature' },
    { day: 2, type: 'prod_bug' },
    { day: 3, type: 'debt_audit' },
    { day: 4, type: 'product_feature' },
    { day: 5, type: 'friday_boss' },
  ];
  stAfter.score = 920;
  stAfter.repoHealth = 95;
  stAfter.badMoves = 0;
  stAfter.trail.tornadoHits = 0;
  assert.equal(computeRank(stAfter, 'en', { ignoreClosedSnapshot: true }).rank, 'S', 'Defusing the only Denis Hack via salvage-heal must restore S-rank');
});
