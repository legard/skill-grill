import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAME_RULES,
  computeRank,
  getReviewRisk,
  getViewModel,
  legalActionIds,
  observe,
  requestHint,
} from '../../public/play/rules.js';
import {
  BOSS_MOVES,
  buildBossCertificateJson,
  getBossMastery,
  localizeBossMove,
} from '../../public/play/boss.js';
import { getLocaleEntry } from '../../public/play/i18n/index.js';
import { chooseBossOptimalAction, chooseOptimalAction } from '../../public/play/solver.js';
import {
  loadKernel,
  startBoss,
  startCampaign,
  startDaily,
  startRun,
} from './_helpers.mjs';

test('Issue #15 (1/3): Daily Grill 730-day (2026 + 2027) fairness, 0 penalizing L2 hints, 0 hacks, cautious survival, dynamic S-rank & deterministic strict_review', () => {
  const dates2026 = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10));
  const dates2027 = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2027, 0, 1) + i * 86400000).toISOString().slice(0, 10));
  const allDates = [...dates2026, ...dates2027];

  const badL2 = [];
  const optFailuresOrHacks = [];
  const flawlessNoS = [];
  const spotChecks = {};
  let cautSingleImpProtoTotal = 0;
  let cautSingleImpProtoWins = 0;

  for (const d of allDates) {
    const { api } = loadKernel();
    startDaily(api, d);
    const s0 = api.state();
    const modId = s0.daily.modifier.id;
    const archs = [s0.mission.archetype, s0.future[0]?.archetype];

    for (let step = 0; step < 60 && api.status() === 'playing'; step += 1) {
      const S = api.state();
      const legal = api.legalActions();
      const hint = requestHint(S, 'en', { level: 2 });
      if (hint.actionId) {
        const snap = api.snapshot();
        const bBad = S.badMoves;
        const bTorn = S.trail.tornadoHits || 0;
        api.step(hint.actionId);
        const after = api.state();
        if (!after.ok || after.badMoves > bBad || (after.trail.tornadoHits || 0) > bTorn || after.lastNotice === 'compactEarly' || after.lastNotice === 'tacticalTornado') {
          badL2.push({ d, modId, stage: S.stage + 1, step, act: hint.actionId, ok: after.ok, notice: after.lastNotice });
        }
        api.restore(snap);
      }
      const act = chooseOptimalAction(observe(S), legal, { mode: 'optimal' });
      api.step(act);
    }

    const finalS = api.state();
    const rk = computeRank(finalS, 'en');
    if (api.status() !== 'won' || (finalS.trail.denisHacksUsed || 0) > 0) {
      optFailuresOrHacks.push({ d, modId, archs, status: api.status(), hacks: finalS.trail.denisHacksUsed || 0, rank: rk.rank });
    }
    if (
      api.status() === 'won'
      && finalS.repoHealth === 100
      && finalS.badMoves === 0
      && (finalS.trail.tornadoHits || 0) === 0
      && (finalS.trail.denisHacksUsed || 0) === 0
      && (finalS.trail.reviewBounces || 0) === 0
      && rk.rank !== 'S'
    ) {
      flawlessNoS.push({ d, modId, archs, score: rk.score, sThreshold: rk.breakdown.sThreshold });
    }

    if (['2026-01-14', '2026-03-06', '2026-06-19', '2026-08-01', '2026-11-30', '2027-03-20', '2027-11-17'].includes(d)) {
      spotChecks[d] = {
        status: api.status(),
        rank: rk.rank,
        score: rk.score,
        sThreshold: rk.breakdown.sThreshold,
        hp: finalS.repoHealth,
        badMoves: finalS.badMoves,
        hacks: finalS.trail.denisHacksUsed || 0,
      };
    }

    if (modId === 'single_implement' && archs.includes('prototype_and_risk_zone')) {
      cautSingleImpProtoTotal += 1;
      const { api: cApi } = loadKernel();
      startDaily(cApi, d);
      for (let step = 0; step < 60 && cApi.status() === 'playing'; step += 1) {
        const act = chooseOptimalAction(observe(cApi.state()), cApi.legalActions(), { mode: 'cautious' });
        cApi.step(act);
      }
      if (cApi.status() === 'won') cautSingleImpProtoWins += 1;
    }
  }

  assert.equal(badL2.length, 0, `0/730 penalizing L2 hints required across 2026+2027, got: ${JSON.stringify(badL2.slice(0, 5))}`);
  assert.equal(optFailuresOrHacks.length, 0, `Optimal must win 730/730 with 0 Denis Shortcuts, got: ${JSON.stringify(optFailuresOrHacks.slice(0, 5))}`);
  assert.equal(flawlessNoS.length, 0, `Flawless 100% HP / 0-mistake / 0-bounce runs must ALWAYS achieve S-rank, got: ${JSON.stringify(flawlessNoS.slice(0, 5))}`);
  assert.ok(cautSingleImpProtoTotal >= 20, `Expected >=20 single_implement+prototype dates across 2026+2027, got ${cautSingleImpProtoTotal}`);
  assert.equal(
    cautSingleImpProtoWins,
    cautSingleImpProtoTotal,
    `Cautious policy must survive 100% of single_implement+prototype_and_risk_zone dates (${cautSingleImpProtoWins}/${cautSingleImpProtoTotal})`,
  );

  // Spot date verifications from SG-PX-12
  assert.equal(spotChecks['2026-01-14'].rank, 'S', `2026-01-14 flawless run must earn S: ${JSON.stringify(spotChecks['2026-01-14'])}`);
  assert.equal(spotChecks['2026-03-06'].badMoves, 0);
  assert.equal(spotChecks['2026-06-19'].badMoves, 0);
  assert.equal(spotChecks['2026-08-01'].hacks, 0);
  assert.equal(spotChecks['2026-11-30'].hacks, 0);
  assert.equal(spotChecks['2027-03-20'].status, 'won');
  assert.equal(spotChecks['2027-03-20'].hacks, 0);
  assert.equal(spotChecks['2027-11-17'].status, 'won');
  assert.equal(spotChecks['2027-11-17'].hacks, 0);

  // Deterministic strict_review rule + EN/ZH/RU modifier descriptions
  for (const loc of ['en', 'zh', 'ru']) {
    const desc = getLocaleEntry(loc, 'dailyMod_strict_review_desc');
    assert.ok(typeof desc === 'string' && desc.includes('/implement-spec'), `${loc}: dailyMod_strict_review_desc must document deterministic /implement-spec rule: ${desc}`);
    assert.ok(desc.length <= 110, `${loc}: dailyMod_strict_review_desc must stay <= 110 chars (${desc.length})`);
  }
  const { api } = loadKernel();
  startDaily(api, '2026-01-06');
  const st = api.state();
  assert.equal(st.daily.modifier.id, 'strict_review');
  st.shelf.glossary = true;
  st.stack = [];
  st.contextK = 0;
  st.mission.grilled = true;
  st.mission.specDone = true;
  st.mission.ticketsDone = true;
  st.mission.ticketsRemaining = 2;
  st.mission.multiTicket = true;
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
  st.mission.subagentReviewed = false;
  assert.equal(getReviewRisk(st, 'implement'), 0, 'strict_review Smart Zone single /implement must have 0% RNG bounce');
  assert.equal(getReviewRisk(st, 'implement-spec'), 100, 'strict_review unchecked /implement-spec must deterministically be 100%');
  st.mission.subagentReviewed = true;
  assert.equal(getReviewRisk(st, 'implement-spec'), 0, 'strict_review Subagent-checked /implement-spec must drop to 0%');
});

test('Issue #15 (2/3): Ask Matt L2 contract across all 10 Ship Week stages, Open Run, and Daily Grill (EN/ZH/RU) + Stage 7 & Stage 9 fixes', () => {
  const expectedTokenForAction = (actionId, loc) => {
    if (actionId.startsWith('wayfinder_pick_')) return '/wayfinder';
    if (actionId.startsWith('choose_node_')) return null; // map fork hint
    if (actionId === 'retro-a' || actionId === 'retro-b' || actionId === 'retro-c' || actionId === 'retro-log' || actionId === 'retro_skip') return '/retro';
    if (actionId === 'glossary_precise') return 'GLOSSARY.md';
    if (actionId === 'review_fix' || actionId === 'review_push') return null; // modal review buttons
    if (actionId === 'finish_run' || actionId === 'enter_overtime' || actionId === 'denis_hack' || actionId === 'retro-salvage-hours' || actionId === 'retro-salvage-heal') return null;
    const cmd = getLocaleEntry(loc, `act_${actionId}_cmd`);
    if (typeof cmd === 'string' && cmd.length > 0) return cmd;
    return null;
  };

  const assertL2Contract = (S, label) => {
    for (const loc of ['en', 'zh', 'ru']) {
      const h2 = requestHint(S, loc, { level: 2 });
      if (h2.blocked || !h2.actionId) continue;
      const expectedToken = expectedTokenForAction(h2.actionId, loc);
      assert.ok(typeof h2.text === 'string' && h2.text.trim().length >= 16, `${label} [${loc}] ${h2.actionId}: L2 hint too short: "${h2.text}"`);
      if (expectedToken) {
        assert.ok(
          h2.text.includes(expectedToken),
          `${label} [${loc}] action=${h2.actionId}: L2 must name exact highlighted command "${expectedToken}", got: "${h2.text}"`,
        );
      }
      // Specifically forbid Stage 7 contradiction: /clear hint must NEVER tell the player to use /to-spec
      if (h2.actionId === 'clear') {
        assert.equal(h2.text.includes('/to-spec'), false, `${label} [${loc}] /clear L2 must NEVER mention /to-spec: "${h2.text}"`);
      }
    }
  };

  // 1. All 10 Ship Week stages (Stages 1..10)
  const { api: campApi } = loadKernel();
  startCampaign(campApi, 1);
  const visitedStages = new Set();
  const stage9L1Texts = [];
  let stage7ClearChecked = false;
  for (let step = 0; step < 120 && campApi.status() === 'playing'; step += 1) {
    const S = campApi.state();
    visitedStages.add(S.mission.num);
    if (S.mission.num === 9) {
      const h1 = requestHint(S, 'en', { level: 1 });
      stage9L1Texts.push(h1.text);
    }
    const h2En = requestHint(S, 'en', { level: 2 });
    if (S.mission.num === 7 && h2En.actionId === 'clear') {
      stage7ClearChecked = true;
    }
    assertL2Contract(S, `ShipWeek S${S.mission.num} step ${step}`);
    const act = chooseOptimalAction(observe(S), campApi.legalActions(), { mode: 'optimal' });
    if (!campApi.step(act)) break;
  }
  assert.equal(visitedStages.size, 10, `Must traverse all 10 Ship Week stages, visited: ${[...visitedStages].join(',')}`);
  assert.equal(stage7ClearChecked, true, 'Must verify Stage 7 /clear L2 hint specifically');
  assert.ok(
    new Set(stage9L1Texts).size >= 4,
    `Stage 9 L1 loop must be broken (>=4 distinct L1 cues across turns), got ${new Set(stage9L1Texts).size}: ${JSON.stringify(stage9L1Texts)}`,
  );

  // 2. Open Run (full 5-day run across map + stages)
  const { api: runApi } = loadKernel();
  startRun(runApi, 77);
  for (let step = 0; step < 100 && runApi.status() === 'playing'; step += 1) {
    const S = runApi.state();
    assertL2Contract(S, `OpenRun day ${S.run?.day} step ${step}`);
    const act = chooseOptimalAction(observe(S), runApi.legalActions(), { mode: 'optimal' });
    if (!runApi.step(act)) break;
  }

  // 3. Daily Grill (sample across all 11 modifiers)
  const dailyDates = Array.from({ length: 11 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i) ).toISOString().slice(0, 10));
  for (const d of dailyDates) {
    const { api: dApi } = loadKernel();
    startDaily(dApi, d);
    for (let step = 0; step < 50 && dApi.status() === 'playing'; step += 1) {
      const S = dApi.state();
      assertL2Contract(S, `Daily ${d} step ${step}`);
      const act = chooseOptimalAction(observe(S), dApi.legalActions(), { mode: 'optimal' });
      if (!dApi.step(act)) break;
    }
  }
});

test('Issue #15 (3/3): Dark Matt cd_blitz Hardcore fix, honest feint_surge Super, boss_ex 50% Charge depth, Mastery objectives, rematch persistence & Hardcore CTA', () => {
  // 1. cd_blitz cdMax raises cooldown pressure (Normal: 3, Hardcore: 4 — NEVER drops 3 -> 2!)
  const cdBlitzNorm = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: false, pattern: 'cd_blitz', rematchCount: 1 });
  const cdBlitzHard = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: true, pattern: 'cd_blitz', rematchCount: 1 });
  assert.equal(cdBlitzNorm.boss.cdMax, 3, 'Normal cd_blitz must raise cdMax to 3');
  assert.equal(cdBlitzHard.boss.cdMax, 4, 'Hardcore cd_blitz must raise cdMax to 4 (not drop 3 -> 2!)');

  // 2. Honest feint_surge Super copy (EN/ZH/RU) + solver never fires Super into Feint during feint_surge
  for (const loc of ['en', 'zh', 'ru']) {
    const mvPassive = localizeBossMove('boss_super', loc, { feintSurge: true, feintActive: false, hideSpoilerBadges: false });
    const mvActive = localizeBossMove('boss_super', loc, { feintSurge: true, feintActive: true, hideSpoilerBadges: false });
    const mvHardcore = localizeBossMove('boss_super', loc, { feintSurge: true, feintActive: true, hideSpoilerBadges: true });
    assert.equal(/breaks any attack or Feint|破除任何招式或虚招|пробивает любую атаку и Обманку/i.test(mvPassive.sub), false, `${loc}: feint_surge Super copy must NOT promise breaking Feints: ${mvPassive.sub}`);
    assert.ok(mvActive.sub.includes('⚠'), `${loc}: active Feint in feint_surge must display explicit warning: ${mvActive.sub}`);
    assert.equal(mvHardcore.sub, mvPassive.sub, `${loc}: Hardcore feint_surge must keep honest non-spoiler rule copy`);
  }

  const fs = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { hideBadgesFromAct1: false, pattern: 'feint_surge', rematchCount: 1 });
  fs.boss.phase = 2;
  fs.boss.superCharge = 100;
  fs.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
  fs.boss.currentAttackId = 'feint_bait';
  const fsView = getViewModel(fs, 'en');
  assert.equal(fsView.boss.pattern, 'feint_surge');
  assert.ok(fsView.boss.patternLabel.length > 0 && !fsView.boss.patternLabel.includes('feint_surge'));
  const superMoveView = fsView.boss.moves.find((m) => m.id === 'boss_super');
  assert.equal(superMoveView.feintWarn, true, 'feint_surge with active Feint must set feintWarn=true on boss_super');
  assert.equal(chooseBossOptimalAction(observe(fs), legalActionIds(fs)), 'boss_guard', 'Solver must press boss_guard (not boss_super!) on active Feint in feint_surge');

  // 3. EX Break (50% Charge): available at >=50%, deals 28+combo, clears cooldown, 0 HP taken, punished on Feint
  assert.equal(BOSS_MOVES.boss_ex.exCost, 50);
  assert.equal(BOSS_MOVES.boss_ex.exDmg, 28);
  const { kernel, api } = loadKernel();
  startBoss(api, 77, { hideBadgesFromAct1: false });
  assert.equal(legalActionIds(kernel.S).includes('boss_ex'), false, 'boss_ex must not be legal below 50% Charge');
  kernel.S.boss.phase = 2;
  kernel.S.boss.superCharge = 60;
  kernel.S.boss.combo = 2;
  kernel.S.boss.lockedMoveId = 'boss_clear';
  kernel.S.boss.currentAttack = { id: 'zombie_thread', phase: 2, counterId: 'boss_clear', isCdTrap: true, dmg: 32 };
  kernel.S.boss.currentAttackId = 'zombie_thread';
  assert.equal(legalActionIds(kernel.S).includes('boss_ex'), true, 'boss_ex must be legal at >=50% Charge');
  assert.equal(chooseBossOptimalAction(observe(kernel.S), legalActionIds(kernel.S)), 'boss_ex', 'Solver uses boss_ex on CD-trap at 50-90% Charge to save HP & combo');
  const hpBefore = kernel.S.boss.playerHp;
  const bossBefore = kernel.S.boss.bossHp;
  assert.equal(api.step('boss_ex'), true);
  assert.equal(kernel.S.boss.playerHp, hpBefore, 'EX Break on normal/CD-trap takes 0 HP damage');
  assert.equal(kernel.S.boss.bossHp, bossBefore - (28 + 4), 'EX Break deals 28 + comboBonus(×3 -> +4) = 32 DMG');
  assert.equal(kernel.S.boss.superCharge, 10, 'EX Break deducts 50% Charge');
  assert.equal(kernel.S.boss.lockedMoveId, null, 'EX Break clears cooldown lock');
  assert.equal(kernel.S.boss.combo, 3, 'EX Break preserves and extends combo');
  assert.equal(kernel.S.boss.exUsedCount, 1);

  // EX Break swung into a Feint is punished
  kernel.S.boss.superCharge = 50;
  kernel.S.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
  kernel.S.boss.currentAttackId = 'feint_bait';
  const hpBeforeFeint = kernel.S.boss.playerHp;
  assert.equal(api.step('boss_ex'), true);
  assert.equal(kernel.S.boss.playerHp, hpBeforeFeint - 40, 'Swinging EX Break into a Feint must be punished');
  assert.equal(kernel.S.boss.combo, 0);
  assert.equal(kernel.S.boss.feintHitsTaken, 1);

  // 4. Mastery mini-objectives tracked in getBossMastery & buildBossCertificateJson
  const cleanBoss = GAME_RULES.makeBossState(42, { rand: () => 0.5 }, { pattern: 'cd_blitz', rematchCount: 2 });
  cleanBoss.boss.maxCombo = 5;
  cleanBoss.boss.exUsedCount = 1;
  cleanBoss.boss.bossHp = 0;
  const mastery = getBossMastery(cleanBoss.boss);
  assert.equal(mastery.completed, 3);
  assert.equal(mastery.total, 3);
  const cert = JSON.parse(buildBossCertificateJson(cleanBoss, 'en'));
  assert.equal(cert.rematch_style, 'cd_blitz');
  assert.equal(cert.mastery_objectives, '3/3');

  // 5. Persistence & UI wiring assertions
  const storageSrc = readFileSync(new URL('../../public/play/storage.js', import.meta.url), 'utf8');
  const mainSrc = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');
  const modalsSrc = readFileSync(new URL('../../public/play/modals-ui.js', import.meta.url), 'utf8');
  const endUiSrc = readFileSync(new URL('../../public/play/end-modal-ui.js', import.meta.url), 'utf8');
  const htmlSrc = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');
  assert.ok(storageSrc.includes('bossRematchCount:'), 'storage.js must persist bossRematchCount in meta');
  assert.ok(mainSrc.includes('appState.bossRematchCount = appState.meta.bossRematchCount'), 'main.js must hydrate bossRematchCount from meta');
  assert.ok(htmlSrc.includes('id="boss-pattern-pill"'), 'index.html must include #boss-pattern-pill HUD badge');
  assert.ok(htmlSrc.includes('id="boss-mastery-row"'), 'index.html must include #boss-mastery-row HUD strip');
  assert.ok(htmlSrc.includes('id="end-boss-hardcore-btn"'), 'index.html must include Hardcore Rematch CTA on end screen');
  assert.ok(modalsSrc.includes('ui.bossPatternPill'), 'modals-ui.js must render rematch style badge');
  assert.ok(endUiSrc.includes('showBossHardcoreBtn: Boolean(won && !boss.hideSpoilerBadges)'), 'end-modal-ui.js must expose Hardcore Rematch CTA on victory');
});
