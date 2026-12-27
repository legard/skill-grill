import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_MODIFIERS,
  GAME_RULES,
  RETRO_UPGRADES,
  buildDailyShareText,
  getDailyInfo,
  getViewModel,
  legalActionIds,
  observe,
} from '../../public/play/rules.js';
import {
  chooseAction,
  chooseOptimalAction as policyChooseOptimalAction,
  makePolicy,
} from '../../agents/policy.mjs';
import {
  runBalanceEpisode,
  loadKernel,
  publicLegal,
  startDaily,
  startRun,
} from './_helpers.mjs';

test('Balance T08 (Slice 4): Level 1 CI Gate — Free Run & Overtime (50 seeds x 4 Personas) + 15 RETRO_UPGRADES isolated audit', () => {
  const makeLcg = (seed) => {
    let w = (seed >>> 0) || 42;
    return {
      rand() {
        w = (Math.imul(w, 1664525) + 1013904223) >>> 0;
        return w / 4294967296;
      },
    };
  };
  const median = (arr) => {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  const SEEDS = 50;
  const personas = ['default', 'denis', 'matt', 'lena'];

  // 1. 5-day Free Run: optimal (>=95%, spread <=15pp) and realistic (50-70%, spread <=15pp)
  const optRates = [];
  const realRates = [];
  for (const p of personas) {
    let optWins = 0;
    let realWins = 0;
    for (let s = 1; s <= SEEDS; s++) {
      const seed = s * 97 + 13;
      const sOpt = GAME_RULES.makeRunState(seed, makeLcg(seed), { personaId: p });
      const rOpt = runBalanceEpisode(sOpt, makePolicy('optimal', { targetOvertimeDays: 0 }));
      if (rOpt.status === 'won' || rOpt.bossDefeated) optWins += 1;

      const sReal = GAME_RULES.makeRunState(seed, makeLcg(seed), { personaId: p });
      const rReal = runBalanceEpisode(sReal, makePolicy('realistic', { targetOvertimeDays: 0 }));
      if (rReal.status === 'won' || rReal.bossDefeated) realWins += 1;
    }
    const optPct = (optWins / SEEDS) * 100;
    const realPct = (realWins / SEEDS) * 100;
    optRates.push(optPct);
    realRates.push(realPct);
    assert.ok(optPct >= 95, `Free Run 5d optimal winrate for ${p} must be >= 95%, got ${optPct.toFixed(1)}%`);
    assert.ok(realPct >= 50 && realPct <= 70, `Free Run 5d realistic winrate for ${p} must be in 50-70%, got ${realPct.toFixed(1)}%`);
  }
  assert.ok(Math.max(...optRates) - Math.min(...optRates) <= 15, `optimal Persona spread must be <= 15pp, got ${optRates}`);
  assert.ok(Math.max(...realRates) - Math.min(...realRates) <= 15, `realistic Persona spread must be <= 15pp, got ${realRates}`);

  // 2. Overtime (optimal, 50 seeds x 4 Personas): medians in 3-7 OT days, spread <= 2d, max <= 15d
  const otMedians = [];
  for (const p of personas) {
    const otDays = [];
    for (let s = 1; s <= SEEDS; s++) {
      const seed = s * 97 + 13;
      const S = GAME_RULES.makeRunState(seed, makeLcg(seed), { personaId: p });
      const r = runBalanceEpisode(S, makePolicy('optimal', { targetOvertimeDays: 25 }), 600);
      if (r.bossDefeated) {
        otDays.push(Math.max(0, r.daysCleared - 5));
      }
    }
    assert.ok(otDays.length >= SEEDS * 0.95, `${p} must enter Overtime on >= 95% seeds, got ${otDays.length}/${SEEDS}`);
    const med = median(otDays);
    const maxOt = Math.max(...otDays);
    otMedians.push(med);
    assert.ok(med >= 3 && med <= 7, `Overtime median for ${p} must be in 3-7 OT days, got ${med}`);
    assert.ok(maxOt <= 15, `Overtime max for ${p} must be <= 15 OT days (no infinite snowball), got ${maxOt}`);
  }
  assert.ok(
    Math.max(...otMedians) - Math.min(...otMedians) <= 2,
    `Overtime Persona median spread must be <= 2 days, got ${otMedians.join(', ')}`,
  );

  // 3. All 15 RETRO_UPGRADES trigger in isolation and none breaks the Overtime ceiling
  const ISO_SEEDS = 30;
  for (const u of RETRO_UPGRADES) {
    let triggeredRuns = 0;
    const otDays = [];
    for (let s = 1; s <= ISO_SEEDS; s++) {
      const seed = s * 131 + 5;
      const S = GAME_RULES.makeRunState(seed, makeLcg(seed), { personaId: 'default' });
      S.shelf.retroChips = [u.id];
      S.shelf.collectedRetroChips = [u.id];
      S.turn = S.turn || 0;
      let steps = 0;
      let triggered = false;
      while (GAME_RULES.status(S) === 'playing' && steps < 450) {
        if (S.mission && S.mission.debtAuditCleanEntry) {
          // Keep single-guardrail isolation strict: prevent clean debt_audit from installing a 2nd chip
          S.mission.debtAuditCleanEntry = false;
        }
        const O = observe(S);
        const l = legalActionIds(S);
        if (!l.length) break;
        let act;
        if (O.retroWindow) {
          act = l.includes('clear') ? 'clear' : l[0];
        } else if (O.runActive && O.runPhase === 'map' && Array.isArray(O.runChoices) && O.runChoices.length > 1) {
          const nonAuditIdx = O.runChoices.findIndex((c) => c.type !== 'debt_audit');
          act = nonAuditIdx >= 0 && l.includes(`choose_node_${nonAuditIdx}`)
            ? `choose_node_${nonAuditIdx}`
            : policyChooseOptimalAction(O, l, { mode: 'optimal', targetOvertimeDays: 20 });
        } else {
          act = policyChooseOptimalAction(O, l, { mode: 'optimal', targetOvertimeDays: 20 });
        }
        GAME_RULES.apply(S, { id: act });
        S.turn += 1;
        assert.strictEqual(
          S.shelf.retroChips.length,
          1,
          `Isolated guardrail "${u.id}" must stay at 1 chip (got [${S.shelf.retroChips.join(', ')}] at step ${steps})`,
        );
        if (S.synergyState && Array.isArray(S.synergyState.triggeredThisStep) && S.synergyState.triggeredThisStep.includes(u.id)) {
          triggered = true;
        }
        steps += 1;
      }
      if (triggered) triggeredRuns += 1;
      if (S.run.bossDefeated) {
        otDays.push(Math.max(0, (S.run.completedNodes || []).length - 5));
      }
    }
    assert.ok(triggeredRuns > 0, `RETRO_UPGRADES "${u.id}" must trigger in isolation (got 0/${ISO_SEEDS})`);
    const maxOt = otDays.length ? Math.max(...otDays) : 0;
    assert.ok(maxOt <= 15, `Isolated "${u.id}" must not break Overtime ceiling <= 15d (got ${maxOt}d)`);
  }
});

test('Free Run Auto-Solver: beats 210 random 5-day branching runs (left/right/alternate + Overtime) with ZERO deadlocks', () => {
  let runsWon = 0;
  let overtimeWins = 0;
  const strategies = ['left', 'right', 'alternate'];

  for (let i = 0; i < 210; i++) {
    const seed = 5001 + i;
    const strat = strategies[i % strategies.length];
    const targetOt = i % 10 === 0 ? 2 : (i % 5 === 0 ? 1 : 0);
    const { api } = loadKernel();
    startRun(api, seed);
    assert.equal(api.state().repoHealth, 100);
    assert.equal(api.state().run.active, true);
    assert.equal(api.state().run.phase, 'map');

    let steps = 0;
    while (api.status() === 'playing' && steps < 280) {
      const s = api.state();
      const obs = GAME_RULES.env.observe(s);
      const act = chooseAction({ branchStrategy: strat, targetOvertimeDays: targetOt }, { observation: obs, legal: publicLegal(api) });
      assert.equal(api.step(act), true, `Free Run seed ${seed} failed step ${act}`);
      const after = api.state();
      const fbRu = getViewModel(after, 'ru').feedback;
      assert.ok(
        (fbRu.consequence || '').length <= 120,
        `Free Run seed ${seed}: consequence > 120 (${fbRu.consequence.length}): ${fbRu.consequence}`,
      );
      assert.ok(
        (fbRu.stamp || '').length <= 45,
        `Free Run seed ${seed}: stamp > 45 (${fbRu.stamp.length}): ${fbRu.stamp}`,
      );
      if (fbRu.bark) {
        assert.ok(
          fbRu.bark.text.length <= 45,
          `Free Run seed ${seed}: bark > 45 (${fbRu.bark.text.length}): ${fbRu.bark.text}`,
        );
      }
      steps += 1;
    }

    assert.equal(
      api.status(),
      'won',
      `Free Run solver failed on seed ${seed} (strat=${strat}, ot=${targetOt}, day=${api.state().run.day}, cause=${api.state().lastCause}, h=${api.state().hoursLeft}, hp=${api.state().repoHealth}, k=${api.state().contextK}, last=${api.state().lastAction}/${api.state().lastNotice})`,
    );
    assert.equal(api.state().run.record.daysCleared, 5 + targetOt);
    runsWon += 1;
    if (targetOt > 0) overtimeWins += 1;
  }

  assert.equal(runsWon, 210);
  assert.ok(overtimeWins >= 42);
});

// =========================================================================
// 12. Round 07: «Гриль дня» (365-Day Calendar Solver), Share Card, Codex & Tomorrow Plan
// =========================================================================

test('Round 07 Daily Grill: determinism by YYYY-MM-DD, share card format & modifier enforcement', () => {
  const { api: apiA } = loadKernel();
  const { api: apiB } = loadKernel();
  startDaily(apiA, '2026-12-08');
  startDaily(apiB, '2026-12-08');

  assert.equal(JSON.stringify(apiA.state()), JSON.stringify(apiB.state()), 'Same date MUST produce byte-identical Daily Grill');

  // Different dates produce diverse modifiers & scenarios across the week
  const modsSeen = new Set();
  const scenariosSeen = new Set();
  for (let d = 1; d <= 18; d++) {
    const ds = `2026-12-${String(d).padStart(2, '0')}`;
    const info = getDailyInfo(ds);
    modsSeen.add(info.modifier.id);
    scenariosSeen.add(info.stagePreview[0].scenarioId);
  }
  assert.equal(modsSeen.size, DAILY_MODIFIERS.length, 'All 6 daily modifiers must appear across dates');
  assert.ok(scenariosSeen.size >= 5, 'Daily scenarios must vary across dates');

  // Play one Daily Grill to completion and validate 3-line spoiler-free share card + tomorrowPlan
  let steps = 0;
  while (apiA.status() === 'playing' && steps++ < 120) {
    const obs = GAME_RULES.env.observe(apiA.state());
    const act = chooseAction({}, { observation: obs, legal: publicLegal(apiA) });
    assert.equal(apiA.step(act), true);
  }
  assert.equal(apiA.status(), 'won');
  const vm = getViewModel(apiA.state());
  assert.equal(vm.daily.active, true);
  assert.equal(vm.daily.dateStr, '2026-12-08');
  assert.equal(vm.daily.dayNumber, 342);
  assert.ok(vm.daily.moveStrip.endsWith('✅'));
  assert.ok(vm.tomorrowPlan && vm.tomorrowPlan.recommendations.length === 2);

  const shareWithUrl = buildDailyShareText(apiA.state(), 'https://legard.github.io/skill-grill/');
  const lines = shareWithUrl.split('\n');
  assert.equal(lines.length, 5, 'Daily 2-stage share card must be 5 lines (header, stage 1, stage 2, metrics, CTA/URL)');
  assert.ok(lines[0].includes('#342') && !lines[0].includes('2026-12-08'), `Line 1 must use localized date instead of raw ISO: ${lines[0]}`);
  assert.ok(/^1\/2 [🟢🟡🔴]+✅$/u.test(lines[1]), `Line 2 must contain Stage 1 emoji strip: ${lines[1]}`);
  assert.ok(/^2\/2 [🟢🟡🔴]+✅$/u.test(lines[2]), `Line 3 must contain Stage 2 emoji strip: ${lines[2]}`);
  assert.ok(lines[4].includes('https://legard.github.io/skill-grill/'));
  // Ensure NO spoiler of move sequence (no skill commands leaked in share card)
  assert.equal(/\/(setup|grill|to-spec|to-tickets|wayfinder|diagnosing|wait-what|wizard|handoff)/.test(lines.slice(1).join('\n')), false);
});
