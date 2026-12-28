import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAME_RULES,
  computeRank,
  getViewModel,
  legalActionIds,
  observe,
  recommendAction,
  requestHint,
} from '../../public/play/rules.js';
import {
  BOSS_MOVES,
  getBossMastery,
  localizeBossMove,
} from '../../public/play/boss.js';
import {
  chooseBossOptimalAction,
  chooseOptimalAction,
  inferBossCounterFromObservation,
} from '../../public/play/solver.js';
import { makeBossPolicy } from '../../agents/policy.mjs';
import { loadKernel, startBoss, startDaily } from './_helpers.mjs';

test('Issue #34 (SG-A3-12): Daily Grill 730-day solver riskBuf recovery, 730/730 wins, 0 hacks, 0 bad L2 & 6 spot S-ranks', () => {
  const { api } = loadKernel();
  const dates = Array.from({ length: 730 }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10));
  const spotDates = new Set([
    '2026-05-03',
    '2026-06-04',
    '2026-06-16',
    '2026-06-27',
    '2026-09-28',
    '2026-10-31',
  ]);
  const spotResults = {};
  const losses = [];
  const badL2 = [];
  let denisMudTotal = 0;
  let denisMudS = 0;
  let denisMud2027Total = 0;
  let denisMud2027S = 0;
  let totalS = 0;

  for (const d of dates) {
    startDaily(api, d);
    const mod = api.state().daily.modifier.id;
    const is2027 = d.startsWith('2027-');
    if (mod === 'denis_mud') {
      denisMudTotal += 1;
      if (is2027) denisMud2027Total += 1;
    }

    for (let step = 0; step < 60 && api.status() === 'playing'; step += 1) {
      const S = api.state();
      const legal = legalActionIds(S);
      const h2 = requestHint(S, 'en', { level: 2 });
      if (h2.actionId) {
        const snap = api.snapshot();
        const bBad = S.badMoves;
        const bTorn = S.trail.tornadoHits || 0;
        api.step(h2.actionId);
        const after = api.state();
        if (!after.ok || after.badMoves > bBad || (after.trail.tornadoHits || 0) > bTorn || after.lastNotice === 'compactEarly' || after.lastNotice === 'tacticalTornado') {
          badL2.push({ d, mod, step, act: h2.actionId, notice: after.lastNotice });
        }
        api.restore(snap);
      }
      const act = chooseOptimalAction(observe(S), legal, { mode: 'optimal' });
      api.step(act);
    }

    const finalS = api.state();
    const rk = computeRank(finalS, 'en');
    if (api.status() !== 'won' || (finalS.trail.denisHacksUsed || 0) > 0) {
      losses.push({ d, mod, status: api.status(), hacks: finalS.trail.denisHacksUsed || 0 });
    }
    if (api.status() === 'won' && rk.rank === 'S') {
      totalS += 1;
      if (mod === 'denis_mud') {
        denisMudS += 1;
        if (is2027) denisMud2027S += 1;
      }
    }
    if (spotDates.has(d)) {
      spotResults[d] = {
        status: api.status(),
        rank: rk.rank,
        hp: finalS.repoHealth,
        score: rk.score,
        badMoves: finalS.badMoves,
      };
    }
  }

  assert.equal(losses.length, 0, `All 730 Daily dates must win with 0 hacks, got: ${JSON.stringify(losses.slice(0, 5))}`);
  assert.equal(badL2.length, 0, `0 penalizing L2 hints allowed across 730 dates, got: ${JSON.stringify(badL2.slice(0, 5))}`);
  assert.ok(denisMud2027S / denisMud2027Total >= 0.8, `denis_mud 2027 S-rate must rise >= 80% (got ${denisMud2027S}/${denisMud2027Total})`);
  assert.ok(denisMudS / denisMudTotal >= 0.85, `denis_mud overall S-rate must rise >= 85% (got ${denisMudS}/${denisMudTotal})`);
  assert.ok(totalS >= 650, `Overall 730-day S-rate must rise substantially (got ${totalS}/730)`);

  for (const d of spotDates) {
    assert.equal(spotResults[d].status, 'won', `${d} must win`);
    assert.equal(spotResults[d].rank, 'S', `${d} must recover to S-rank: ${JSON.stringify(spotResults[d])}`);
    assert.equal(spotResults[d].badMoves, 0, `${d} must finish with 0 badMoves`);
  }
});

test('Issue #34 (SG-A3-12): Doomed 1h off-path Daily L2 explains unrecoverable deadline and recommends retry/rollback instead of Tactical Tornado', () => {
  const { api } = loadKernel();
  startDaily(api, '2026-01-03');
  const S = api.state();
  // Construct a doomed 1h single-ticket state where /implement triggers Tactical Tornado (>145k) and every other legal move hits 0h deadline
  S.hoursLeft = 1;
  S.turnsLeft = 1;
  S.contextK = 132;
  S.tokens = 132;
  S.stack = [{
    id: 'doomed-stack-1',
    kind: 'task',
    msgKey: 'stack_daily_friday_95k',
    tokensK: 132,
    noise: false,
    jargon: false,
    ephemeral: true,
    compacted: false,
    clarified: false,
  }];
  S.mission.grilled = true;
  S.mission.jargonFog = false;
  S.mission.jargonCleared = true;
  S.mission.multiTicket = false;

  const legal = legalActionIds(S);
  assert.ok(legal.includes('implement'), 'Precondition: /implement must be legal in doomed 1h state');
  assert.equal(recommendAction(S, legal), null, 'recommendAction must return null when every legal Daily move loses');

  for (const loc of ['en', 'zh', 'ru']) {
    const beforeHints = S.directHintsUsed;
    const h2 = requestHint(S, loc, { level: 2, record: true });
    assert.equal(h2.actionId, null, `${loc}: doomed 1h Daily L2 must not recommend any move (got ${h2.actionId})`);
    assert.equal(h2.deadline, true, `${loc}: doomed 1h Daily L2 must set deadline=true`);
    assert.equal(h2.blocked, true, `${loc}: doomed 1h Daily L2 must set blocked=true`);
    assert.equal(h2.canRevealDirect, false, `${loc}: doomed 1h Daily L2 must set canRevealDirect=false`);
    assert.equal(S.directHintsUsed, beforeHints, `${loc}: unrecoverable deadline warning must not charge directHintsUsed`);
    assert.equal(h2.text.includes('{left}'), false, `${loc}: placeholder must be interpolated: ${h2.text}`);
    assert.ok(h2.text.includes('1'), `${loc}: text must mention 1h remaining: ${h2.text}`);
  }
});

test('Issue #34 (SG-A3-11): Dark Matt feint_surge honest non-lethal & lethal Super recoil, dynamic -16/-18 HP label, and EX -50% charge copy', () => {
  // 0. Source code must NEVER reference missing boss_stamp_feint_hit
  const bossSrc = readFileSync(new URL('../../public/play/boss.js', import.meta.url), 'utf8');
  assert.equal(bossSrc.includes('boss_stamp_feint_hit'), false, 'boss.js must never reference non-existent boss_stamp_feint_hit');

  // 1. Dynamic -16 / -18 HP Feint-active Super button label across EN/ZH/RU
  for (const loc of ['en', 'zh', 'ru']) {
    const normMv = localizeBossMove('boss_super', loc, { feintSurge: true, feintActive: true, hideSpoilerBadges: false, combatHardMode: false });
    const hardMv = localizeBossMove('boss_super', loc, { feintSurge: true, feintActive: true, hideSpoilerBadges: false, combatHardMode: true });
    assert.ok(normMv.sub.includes('16') && !normMv.sub.includes('{dmg}'), `${loc} Normal feint-active Super sub must show 16: ${normMv.sub}`);
    assert.ok(hardMv.sub.includes('18') && !hardMv.sub.includes('{dmg}'), `${loc} Hardcore feint-active Super sub must show 18: ${hardMv.sub}`);
  }

  // Verify getViewModel propagates locked combatHardMode=true into the active warning label even if badges are toggled visible mid-fight
  const toggledS = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: true, pattern: 'feint_surge', rematchCount: 1 });
  toggledS.settings.hideBadgesFromAct1 = false;
  toggledS.boss.phase = 2;
  toggledS.boss.superCharge = 100;
  toggledS.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
  toggledS.boss.currentAttackId = 'feint_bait';
  const toggledVm = getViewModel(toggledS, 'en');
  const superVm = toggledVm.boss.moves.find((m) => m.id === 'boss_super');
  assert.ok(superVm && superVm.sub.includes('18'), `ViewModel must use locked combatHardMode recoil (-18 HP): ${superVm?.sub}`);

  // 2. Non-lethal boss_super into active Feint in feint_surge (Normal -16 HP & Hardcore -18 HP)
  for (const hardcore of [false, true]) {
    const expectedRecoil = hardcore ? 18 : 16;
    const { kernel, api } = loadKernel();
    startBoss(api, 42, { hideBadgesFromAct1: hardcore, pattern: 'feint_surge', rematchCount: 1 });
    kernel.S.boss.phase = 2;
    kernel.S.boss.bossHp = 120;
    kernel.S.boss.playerHp = 100;
    kernel.S.boss.superCharge = 100;
    kernel.S.boss.combo = 5;
    kernel.S.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
    kernel.S.boss.currentAttackId = 'feint_bait';

    assert.equal(api.step('boss_super'), true);
    const S = kernel.S;
    assert.equal(S.ok, false, `hardcore=${hardcore}: non-lethal Super into Feint must set ok=false`);
    assert.equal(S.badMoves, 1, `hardcore=${hardcore}: non-lethal Super into Feint must increment badMoves`);
    assert.equal(S.boss.playerHp, 100 - expectedRecoil, `hardcore=${hardcore}: player HP must drop by ${expectedRecoil}`);
    assert.equal(S.boss.bossHp, 100, 'Super into Feint deals 20 chip dmg');
    assert.equal(S.boss.combo, 0, 'Super into Feint must reset combo to 0');
    assert.equal(S.boss.feintHitsTaken, 1, 'Super into Feint must increment feintHitsTaken');
    assert.equal(S.boss.feedback.stampKey, 'boss_stamp_wrong_feint');
    assert.equal(S.boss.feedback.consequenceKey, 'boss_conseq_super_feint_recoil');
    for (const loc of ['en', 'zh', 'ru']) {
      const vm = getViewModel(S, loc);
      assert.equal(vm.feedback.stamp.includes('boss_stamp_'), false, `${loc}: stamp must not leak raw key`);
      assert.equal(/SUPER −50|УЛЬТА −50/i.test(vm.feedback.stamp), false, `${loc}: non-lethal recoil must never stamp SUPER -50: ${vm.feedback.stamp}`);
      assert.ok(vm.feedback.consequence.includes(String(expectedRecoil)), `${loc}: recoil consequence must mention ${expectedRecoil}: ${vm.feedback.consequence}`);
      assert.equal(vm.feedback.consequence.includes('boss_conseq_'), false, `${loc}: consequence must not leak raw key`);
    }
  }

  // 3. Lethal boss_super into active Feint in feint_surge
  {
    const { kernel, api } = loadKernel();
    startBoss(api, 42, { hideBadgesFromAct1: true, pattern: 'feint_surge', rematchCount: 1 });
    kernel.S.boss.phase = 2;
    kernel.S.boss.bossHp = 120;
    kernel.S.boss.playerHp = 15;
    kernel.S.boss.superCharge = 100;
    kernel.S.boss.combo = 4;
    kernel.S.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
    kernel.S.boss.currentAttackId = 'feint_bait';

    assert.equal(api.step('boss_super'), true);
    const S = kernel.S;
    assert.equal(api.status(), 'lost');
    assert.equal(S.ok, false);
    assert.equal(S.badMoves, 1);
    assert.equal(S.boss.playerHp, 0);
    assert.equal(S.boss.combo, 0);
    assert.equal(S.boss.feedback.stampKey, 'boss_stamp_wrong_feint');
    for (const loc of ['en', 'zh', 'ru']) {
      const vm = getViewModel(S, loc);
      assert.equal(vm.feedback.stamp.includes('boss_stamp_'), false, `${loc}: lethal stamp must resolve cleanly: ${vm.feedback.stamp}`);
      assert.ok(vm.feedback.consequence.includes('18'), `${loc}: lethal Hardcore recoil must report 18 HP: ${vm.feedback.consequence}`);
    }
  }

  // 4. EX Break into active Feint reports actual -50% Super charge spent (NOT -25%) across EN/ZH/RU
  {
    const { kernel, api } = loadKernel();
    startBoss(api, 42, { hideBadgesFromAct1: false, pattern: 'feint_surge', rematchCount: 1 });
    kernel.S.boss.phase = 2;
    kernel.S.boss.superCharge = 60;
    kernel.S.boss.combo = 3;
    kernel.S.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
    kernel.S.boss.currentAttackId = 'feint_bait';

    assert.equal(api.step('boss_ex'), true);
    const S = kernel.S;
    assert.equal(S.ok, false);
    assert.equal(S.boss.superCharge, 10, 'EX Break deducts 50% Super Charge');
    assert.equal(S.boss.combo, 0);
    assert.equal(S.boss.feintHitsTaken, 1);
    assert.equal(S.boss.feedback.consequenceKey, 'boss_conseq_ex_wrong_feint');
    for (const loc of ['en', 'zh', 'ru']) {
      const vm = getViewModel(S, loc);
      assert.ok(vm.feedback.consequence.includes('50%'), `${loc}: EX-into-Feint copy must report -50% charge spent: ${vm.feedback.consequence}`);
      assert.equal(vm.feedback.consequence.includes('25%'), false, `${loc}: EX-into-Feint copy must NOT report -25%: ${vm.feedback.consequence}`);
    }
  }
});

test('Issue #34 (SG-A3-11): Boss solver & L2 never recommend boss_super into active Feint (including bossHp <= 20) & verify penalty/HP/feint', () => {
  for (const bossHp of [120, 20, 15, 5]) {
    for (const hardcore of [false, true]) {
      const S = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: hardcore, pattern: 'feint_surge', rematchCount: 1 });
      S.boss.phase = 2;
      S.boss.bossHp = bossHp;
      S.boss.playerHp = 100;
      S.boss.superCharge = 100;
      S.boss.combo = 5;
      S.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
      S.boss.currentAttackId = 'feint_bait';
      const legal = legalActionIds(S);

      assert.equal(
        chooseBossOptimalAction(observe(S), legal),
        'boss_guard',
        `bossHp=${bossHp}, hard=${hardcore}: solver must choose boss_guard (not boss_super) into active Feint`,
      );
      assert.equal(
        recommendAction(S, legal),
        'boss_guard',
        `bossHp=${bossHp}, hard=${hardcore}: recommendAction must verify feint/HP and choose boss_guard`,
      );
      const h2 = requestHint(S, 'en', { level: 2 });
      assert.equal(h2.actionId, 'boss_guard', `bossHp=${bossHp}, hard=${hardcore}: Boss L2 must recommend boss_guard`);
    }
  }
});

test('Issue #34 (SG-A3-11): EX Break vs SUPER tuning & Hardcore feint_surge Phase 2 timing preserve 100% smart S-rank and punish greedy/EX-spam', () => {
  assert.equal(BOSS_MOVES.boss_ex.exCost, 50);
  assert.equal(BOSS_MOVES.boss_ex.exDmg, 20);

  const makeExSpam = () => ({ observation: O, legal }) => {
    const ids = legal.map((a) => (typeof a === 'string' ? a : a.id));
    const inf = inferBossCounterFromObservation(O);
    if (ids.includes('boss_ex') && O.boss.superCharge >= 50 && !inf.isFeint) return 'boss_ex';
    if (ids.includes(inf.counterId)) return inf.counterId;
    return ids.includes('boss_guard') ? 'boss_guard' : ids[0];
  };

  const { kernel, api } = loadKernel();
  const sim = (pattern, hardcore, polName, seeds = 64) => {
    let wins = 0;
    let sCount = 0;
    let mastery3 = 0;
    let scoreSum = 0;
    let roundSum = 0;
    let feintHits = 0;
    for (let seed = 1; seed <= seeds; seed += 1) {
      startBoss(api, seed, { hideBadgesFromAct1: hardcore, pattern, rematchCount: pattern === 'standard' ? 0 : 1 });
      const pol = polName === 'ex_spam' ? makeExSpam() : makeBossPolicy(polName, seed);
      for (let t = 0; t < 40 && api.status() === 'playing'; t += 1) {
        assert.equal(api.step(pol({ observation: observe(kernel.S), legal: legalActionIds(kernel.S) })), true);
      }
      const rk = computeRank(kernel.S, 'en');
      if (api.status() === 'won') wins += 1;
      if (api.status() === 'won' && rk.rank === 'S') sCount += 1;
      if (getBossMastery(kernel.S.boss).completed === 3) mastery3 += 1;
      scoreSum += rk.score;
      roundSum += kernel.S.boss.round;
      feintHits += kernel.S.boss.feintHitsTaken || 0;
    }
    return {
      wins,
      sCount,
      mastery3,
      avgScore: scoreSum / seeds,
      avgRound: roundSum / seeds,
      avgFeintHits: feintHits / seeds,
    };
  };

  for (const pattern of ['standard', 'cd_blitz', 'feint_surge']) {
    for (const hardcore of [false, true]) {
      const smart = sim(pattern, hardcore, 'optimal_smart');
      const exSpam = sim(pattern, hardcore, 'ex_spam');
      assert.equal(smart.wins, 64, `${pattern} hard=${hardcore}: optimal_smart must win 100%`);
      assert.equal(smart.sCount, 64, `${pattern} hard=${hardcore}: optimal_smart must achieve 100% S-rank`);
      assert.equal(smart.mastery3, 64, `${pattern} hard=${hardcore}: optimal_smart must achieve 100% 3/3 Mastery`);
      assert.ok(
        smart.avgScore > exSpam.avgScore,
        `${pattern} hard=${hardcore}: optimal_smart (${smart.avgScore.toFixed(1)}) must strictly beat ex_spam (${exSpam.avgScore.toFixed(1)})`,
      );
      assert.ok(
        smart.avgRound < exSpam.avgRound,
        `${pattern} hard=${hardcore}: optimal_smart (${smart.avgRound.toFixed(2)}R) must finish faster than ex_spam (${exSpam.avgRound.toFixed(2)}R)`,
      );
    }
  }

  // Hardcore & Normal feint_surge must both genuinely punish greedy Super usage (0% S-rank, >0 feint hits)
  for (const hardcore of [false, true]) {
    const greedy = sim('feint_surge', hardcore, 'optimal_greedy');
    assert.equal(greedy.sCount, 0, `feint_surge hard=${hardcore}: optimal_greedy must get 0% S-rank (got ${greedy.sCount}/64)`);
    assert.ok(greedy.avgFeintHits >= 0.9, `feint_surge hard=${hardcore}: optimal_greedy must walk into Phase 2 Feint (avgFeintHits=${greedy.avgFeintHits.toFixed(2)})`);
  }
});
