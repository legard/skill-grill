import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DAILY_MODIFIERS,
  buildDailyShareText,
  buildDuelBannerData,
  buildDuelUrl,
  buildDuelVerdictData,
  buildReleasePassData,
  computeRank,
  formatDailyMoveStrip,
  getReviewRisk,
  getViewModel,
  observe,
  parseDuelFromSearch,
  requestHint,
} from '../../public/play/rules.js';
import {
  applyDailyOutcome,
  buildDailyArchiveEntries,
  recomputeDailyStats,
} from '../../public/play/daily.js';
import { chooseOptimalAction } from '../../public/play/solver.js';
import { makePolicy } from '../../agents/policy.mjs';
import { loadKernel, startDaily } from './_helpers.mjs';

test('Task 0008 (1/4): Zero L2 /clear self-sabotage across all 365 dates of 2026, 100% optimal wins, fair S-rank on tight_clock & single_implement, and 0% vibecoding wins', () => {
  const startMs = Date.UTC(2026, 0, 1);
  const dates = Array.from({ length: 365 }, (_, i) => new Date(startMs + i * 86400000).toISOString().slice(0, 10));

  let wins = 0;
  let sRanks = 0;
  let badSolverClears = 0;
  let badHintClears = 0;
  const badSamples = [];
  const spotResults = {};
  const byMod = {};
  for (const m of DAILY_MODIFIERS) byMod[m.id] = { n: 0, wins: 0, s: 0 };

  for (const d of dates) {
    const { api } = loadKernel();
    startDaily(api, d);
    const modId = api.state().daily.modifier.id;
    byMod[modId].n += 1;

    for (let step = 0; step < 60 && api.status() === 'playing'; step += 1) {
      const S = api.state();
      const legal = api.legalActions();
      const hint = requestHint(S, 'en', { level: 2 });
      const act = chooseOptimalAction(observe(S), legal, { mode: 'optimal' });
      const beforeBad = S.badMoves;

      if (hint.actionId === 'clear') {
        const snap = api.snapshot();
        api.step('clear');
        const afterHint = api.state();
        if (afterHint.badMoves > beforeBad) {
          badHintClears += 1;
          badSamples.push({ kind: 'hint', d, modId, stage: S.stage + 1, step, notice: afterHint.lastNotice });
        }
        api.restore(snap);
      }

      api.step(act);
      const after = api.state();
      if (act === 'clear' && after.badMoves > beforeBad) {
        badSolverClears += 1;
        badSamples.push({ kind: 'solver', d, modId, stage: S.stage + 1, step, notice: after.lastNotice });
      }
    }

    const finalS = api.state();
    const rk = computeRank(finalS, 'en');
    if (api.status() === 'won') {
      wins += 1;
      byMod[modId].wins += 1;
      if (rk.rank === 'S') {
        sRanks += 1;
        byMod[modId].s += 1;
      }
    }
    if (['2026-01-03', '2026-01-15', '2026-02-17', '2026-03-26', '2026-01-24'].includes(d)) {
      spotResults[d] = {
        status: api.status(),
        modId,
        rank: rk.rank,
        score: rk.score,
        sThreshold: rk.breakdown.sThreshold,
        hp: finalS.repoHealth,
        badMoves: finalS.badMoves,
        denisHacks: finalS.trail.denisHacksUsed || 0,
      };
    }
  }

  assert.equal(badSolverClears, 0, `solver.js must NEVER recommend a penalized /clear across 365 dates: ${JSON.stringify(badSamples)}`);
  assert.equal(badHintClears, 0, `requestHint L2 must NEVER recommend a penalized /clear across 365 dates: ${JSON.stringify(badSamples)}`);
  assert.equal(wins, 365, `optimal must win 365/365 Daily Grill dates, got ${wins}/365`);
  assert.ok((sRanks / 365) >= 0.70, `yearly S-rate must be >=70%, got ${(100 * sRanks / 365).toFixed(1)}%`);

  for (const m of DAILY_MODIFIERS) {
    const st = byMod[m.id];
    assert.equal(st.wins, st.n, `Modifier ${m.id} must win 100%, got ${st.wins}/${st.n}`);
    assert.ok((st.s / st.n) >= 0.60, `Modifier ${m.id} S-rate must be >=60%, got ${(100 * st.s / st.n).toFixed(1)}%`);
  }

  // Spot date assertions (SG-AUD-06)
  assert.equal(spotResults['2026-01-03'].badMoves, 0, '2026-01-03 (narrow_smart after arch) must have 0 badMoves');
  assert.equal(spotResults['2026-03-26'].rank, 'S', `2026-03-26 (tight_clock, 100% HP, 0 mistakes) must fairly achieve S: ${JSON.stringify(spotResults['2026-03-26'])}`);
  assert.equal(spotResults['2026-03-26'].hp, 100);
  assert.equal(spotResults['2026-03-26'].badMoves, 0);
  assert.equal(spotResults['2026-01-15'].rank, 'S', `2026-01-15 (single_implement) must achieve S with 0 hacks: ${JSON.stringify(spotResults['2026-01-15'])}`);
  assert.equal(spotResults['2026-01-15'].denisHacks, 0);
  assert.equal(spotResults['2026-02-17'].rank, 'S', `2026-02-17 (single_implement) must achieve S with 0 hacks: ${JSON.stringify(spotResults['2026-02-17'])}`);
  assert.equal(spotResults['2026-02-17'].denisHacks, 0);

  // Sharpened strict_review baseline scrutiny in Smart Zone (mitigated by /subagent)
  {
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
    st.mission.subagentReviewed = false;
    assert.equal(getReviewRisk(st, 'implement'), 0, 'strict_review Smart Zone single /implement must have 0% random bounce');
    st.mission.multiTicket = true;
    st.mission.ticketsDone = true;
    assert.equal(getReviewRisk(st, 'implement-spec'), 100, 'strict_review unreviewed parallel /implement-spec must deterministically require review (100%)');
    st.mission.subagentReviewed = true;
    assert.equal(getReviewRisk(st, 'implement-spec'), 0, 'strict_review /implement-spec review drops to 0% after Subagent pre-check');
  }

  // Vibecoding must win 0/365 across all Daily Grill dates
  const vibePol = makePolicy('vibecoding');
  let vibeWins = 0;
  for (const d of dates) {
    const { api } = loadKernel();
    startDaily(api, d);
    for (let step = 0; step < 60 && api.status() === 'playing'; step += 1) {
      const act = vibePol(observe(api.state()), api.legalActions());
      if (!api.step(act)) break;
    }
    if (api.status() === 'won') vibeWins += 1;
  }
  assert.equal(vibeWins, 0, `vibecoding must win 0/365 Daily dates, got ${vibeWins}`);
});

test('Task 0008 (2/4): Open 7-day Archive, best-score/rank protection on repeat defeat, and midnight startedAsLiveToday liveWin', () => {
  // 1. Archive non-overwrite on later defeat & best-score upgrade on better win
  const firstWin = applyDailyOutcome({}, {
    dateStr: '2026-06-14',
    todayIso: '2026-06-14',
    won: true,
    moveStrip: '🟢🟢🟡🟢✅',
    peakContextK: 108,
    tornadoCount: 0,
    repoHealth: 95,
    score: 540,
    rank: 'A',
  });
  assert.equal(firstWin.playedDates['2026-06-14'].won, true);
  assert.equal(firstWin.playedDates['2026-06-14'].bestScore, 540);
  assert.equal(firstWin.playedDates['2026-06-14'].bestRank, 'A');

  const afterDefeat = applyDailyOutcome(firstWin.playedDates, {
    dateStr: '2026-06-14',
    todayIso: '2026-06-15',
    won: false,
    moveStrip: '🔴🔴❌',
    peakContextK: 162,
    tornadoCount: 2,
    repoHealth: 0,
    score: 120,
    rank: 'C',
  });
  const kept = afterDefeat.playedDates['2026-06-14'];
  assert.equal(kept.won, true, 'Later defeat must preserve won=true');
  assert.equal(kept.liveWin, true, 'Later defeat must preserve liveWin=true');
  assert.equal(kept.moveStrip, '🟢🟢🟡🟢✅', 'Later defeat must NOT overwrite winning moveStrip');
  assert.equal(kept.peakContextK, 108, 'Later defeat must NOT overwrite winning peakContextK');
  assert.equal(kept.tornadoCount, 0, 'Later defeat must NOT overwrite winning tornadoCount');
  assert.equal(kept.repoHealth, 95, 'Later defeat must NOT overwrite winning repoHealth');
  assert.equal(kept.bestScore, 540, 'Later defeat must NOT overwrite bestScore');
  assert.equal(kept.bestRank, 'A', 'Later defeat must NOT overwrite bestRank');

  const afterLowerWin = applyDailyOutcome(afterDefeat.playedDates, {
    dateStr: '2026-06-14',
    todayIso: '2026-06-15',
    won: true,
    moveStrip: '🟡🟡🟡✅',
    peakContextK: 132,
    tornadoCount: 0,
    repoHealth: 85,
    score: 480,
    rank: 'A',
  });
  assert.equal(afterLowerWin.playedDates['2026-06-14'].bestScore, 540);
  assert.equal(afterLowerWin.playedDates['2026-06-14'].moveStrip, '🟢🟢🟡🟢✅');

  const afterBetterWin = applyDailyOutcome(afterLowerWin.playedDates, {
    dateStr: '2026-06-14',
    todayIso: '2026-06-15',
    won: true,
    moveStrip: '🟢🟢🟢✅',
    peakContextK: 88,
    tornadoCount: 0,
    repoHealth: 100,
    score: 620,
    rank: 'S',
  });
  assert.equal(afterBetterWin.playedDates['2026-06-14'].bestScore, 620);
  assert.equal(afterBetterWin.playedDates['2026-06-14'].bestRank, 'S');
  assert.equal(afterBetterWin.playedDates['2026-06-14'].moveStrip, '🟢🟢🟢✅');

  const entries = buildDailyArchiveEntries('2026-06-15', afterBetterWin.playedDates, 'en', 7);
  assert.equal(entries.length, 7);
  const jun14 = entries.find((e) => e.dateStr === '2026-06-14');
  assert.equal(jun14.cleared, true);
  assert.equal(jun14.bestScore, 620);
  assert.equal(jun14.bestRank, 'S');

  // 2. Midnight crossing: started at 23:55 on 2026-06-15, finished at 00:05 on 2026-06-16
  const midnightWin = applyDailyOutcome({}, {
    dateStr: '2026-06-15',
    todayIso: '2026-06-16',
    won: true,
    startedAsLiveToday: true,
    moveStrip: '🟢🟢✅',
    peakContextK: 90,
    tornadoCount: 0,
    repoHealth: 100,
    score: 590,
    rank: 'S',
  });
  assert.equal(midnightWin.playedDates['2026-06-15'].liveWin, true, 'startedAsLiveToday must earn liveWin after midnight');
  assert.equal(midnightWin.liveWins, 1);
  assert.equal(midnightWin.streak, 1, 'Midnight-crossed liveWin on yesterday must keep streak alive on new calendar day');

  // Regular archive replay (startedAsLiveToday=false) on yesterday must still have liveWin=false
  const archiveReplay = applyDailyOutcome({}, {
    dateStr: '2026-06-15',
    todayIso: '2026-06-16',
    won: true,
    startedAsLiveToday: false,
    score: 590,
    rank: 'S',
  });
  assert.equal(archiveReplay.playedDates['2026-06-15'].liveWin, false);
  assert.equal(archiveReplay.streak, 0);

  // recomputeDailyStats preserves bestScore / bestRank
  const recomputed = recomputeDailyStats(afterBetterWin.playedDates, '2026-06-15');
  assert.equal(recomputed.playedDates['2026-06-14'].bestScore, 620);
  assert.equal(recomputed.playedDates['2026-06-14'].bestRank, 'S');

  // Open Archive + non-destructive menu read + midnight autosave contracts
  const modesSrc = readFileSync(new URL('../../public/play/modes-modal-ui.js', import.meta.url), 'utf8');
  const mainSrc = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');
  const storageSrc = readFileSync(new URL('../../public/play/storage.js', import.meta.url), 'utf8');
  assert.equal(modesSrc.includes("hasTrophy('daily_streak_3')"), false, 'modes-modal-ui.js must open 7-day Archive immediately');
  assert.match(storageSrc, /function loadSavedDaily\(todayIso = getTodayDateStr\(\), \{ pruneExpired = false/, 'loadSavedDaily must default to non-destructive read (pruneExpired = false)');
  assert.match(mainSrc, /startedAsLiveToday: Boolean\(resolvedScope === 'personal' && targetDate === today\)/, 'startDailyGrill must stamp startedAsLiveToday for personal live runs');
});

test('Task 0008 (3/4): Unified Wordle (>16 moves truncation + score + rank + ?challenge=), Release Pass PNG score, duel_challenger trigger, and 2026-01-24 EN/ZH/RU dual goals', () => {
  const { api } = loadKernel();
  startDaily(api, '2026-01-24', { startedAsLiveToday: true });
  const st = api.state();
  st.moveHistory = Array.from({ length: 22 }, (_, i) => (i % 5 === 0 ? 'yellow' : 'green'));
  st.score = 381; // + 170 (85*2) = 551 total
  st.repoHealth = 85;
  st.badMoves = 1; // Forces Rank A despite score 551 >= 520!
  st.stagesCleared = 2;
  st.peakTokens = 112;

  // 1. Wordle 2-stage lines keep all 22 moves cleanly across 2 stages with ZERO mid-run truncation
  const strip = formatDailyMoveStrip(st);
  const stripLines = strip.split('\n');
  assert.equal(stripLines.length, 2, `Expected 2 stage lines for completed Daily, got: ${strip}`);
  assert.equal(strip.includes('…(+'), false, `2-stage Wordle strip must NOT truncate mid-run: ${strip}`);
  assert.match(stripLines[0], /^1\/2 [🟢🟡🔴]{11}✅$/u, `Stage 1 line must keep all 11 moves + ✅: ${stripLines[0]}`);
  assert.match(stripLines[1], /^2\/2 [🟢🟡🔴]{11}✅$/u, `Stage 2 line must keep all 11 moves + ✅: ${stripLines[1]}`);

  // 2. Unified buildDailyShareText includes localized date, 2-stage Wordle, score, rank, and compact v3 ?challenge=<b64> across EN/ZH/RU
  for (const loc of ['en', 'zh', 'ru']) {
    const text = buildDailyShareText(st, 'https://legard.github.io/skill-grill/', loc);
    const lines = text.split('\n');
    assert.equal(lines.length, 5, `${loc}: 2-stage Daily share card must be 5 lines`);
    assert.equal(lines[0].includes('2026-01-24'), false, `${loc}: line 1 must use localized date instead of raw ISO: ${lines[0]}`);
    assert.ok(lines[0].includes('551') && lines[0].includes('A'), `${loc}: line 1 must include score & rank: ${lines[0]}`);
    assert.ok(lines[1].startsWith('1/2 ') && lines[2].startsWith('2/2 '), `${loc}: lines 2-3 must be 2-stage Wordle lines`);
    const urlMatch = lines[4].match(/https?:\/\/\S+/);
    assert.ok(urlMatch && urlMatch[0].includes('?challenge='), `${loc}: line 5 must include direct ?challenge= link: ${lines[4]}`);
    const parsed = parseDuelFromSearch(urlMatch[0]);
    assert.ok(parsed && parsed.v === 3 && parsed.ruleset === 2 && parsed.mode === 'daily', `${loc}: embedded ?challenge= must decode cleanly under compact v3 schema`);
    assert.equal(parsed.score, 551);
    assert.equal(parsed.rank, 'A');
  }

  // 3. Daily Release Pass PNG includes score, localized date, and clean URL across EN/ZH/RU
  for (const loc of ['en', 'zh', 'ru']) {
    const pass = buildReleasePassData(st, loc);
    assert.ok(pass.subtitle.includes('551'), `${loc}: Daily Release Pass subtitle must include score 551: ${pass.subtitle}`);
    assert.equal(pass.title.includes('2026-01-24'), false, `${loc}: Daily Release Pass title must localize date: ${pass.title}`);
    assert.ok(pass.title.includes('2026'), `${loc}: Daily Release Pass title must include year: ${pass.title}`);
    assert.ok(pass.footer.includes('legard.github.io/skill-grill'), `${loc}: Release Pass footer must include clean URL: ${pass.footer}`);
  }

  // 4. 2026-01-24 duel: 551 A beats 544 S -> BOTH goals exposed and IDENTICAL verdict across EN/ZH/RU
  const opponentDuel = {
    v: 2,
    ruleset: 2,
    mode: 'daily',
    date: '2026-01-24',
    dayNumber: st.daily.dayNumber,
    modifierId: st.daily.modifier.id,
    score: 544,
    rank: 'S',
    hp: 96,
    moves: 18,
  };
  const verdicts = {};
  for (const loc of ['en', 'zh', 'ru']) {
    const view = getViewModel(st, loc);
    const banner = buildDuelBannerData(opponentDuel, view, loc);
    assert.equal(banner.visible, true);
    const expectedSThreshold = String(computeRank(st, loc).breakdown.sThreshold);
    assert.ok(banner.goals && banner.goals.sGoalText.includes(expectedSThreshold), `${loc}: banner must show S-rank goal (${expectedSThreshold}): ${JSON.stringify(banner.goals)}`);
    assert.ok(banner.goals && banner.goals.duelGoalText.includes('544'), `${loc}: banner must show colleague goal: ${JSON.stringify(banner.goals)}`);

    const v = buildDuelVerdictData(opponentDuel, view, loc);
    verdicts[loc] = v;
    assert.equal(v.visible, true);
    assert.equal(v.validFinish, true);
    assert.equal(v.outcome, 'beat', `${loc}: 551 A must beat 544 S by score`);
    assert.equal(v.beat, true);
    assert.equal(v.tieBreaker, 'score');
    assert.equal(v.myScore, 551);
    assert.equal(v.targetScore, 544);
    assert.equal(v.myRank, 'A');
    assert.equal(v.targetRank, 'S');
    assert.equal(v.sGoalMet, false);
  }
  assert.equal(verdicts.en.outcome, verdicts.zh.outcome);
  assert.equal(verdicts.en.outcome, verdicts.ru.outcome);
  assert.equal(verdicts.en.tieBreaker, verdicts.zh.tieBreaker);
  assert.equal(verdicts.en.tieBreaker, verdicts.ru.tieBreaker);

  // 5. duel_challenger MUST NOT be awarded for local PNG download or text copy
  const mainSrc = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');
  const storageSrc = readFileSync(new URL('../../public/play/storage.js', import.meta.url), 'utf8');
  assert.equal(mainSrc.includes('awardDuelChallengerWithToast') || storageSrc.includes('awardDuelChallengerWithToast'), false, 'Local PNG download and clipboard copy must NOT award duel_challenger');
  assert.match(storageSrc, /verdict\.visible && verdict\.validFinish && unlockTrophy\('duel_challenger'\)/, 'Genuine duel completion must still award duel_challenger');

  // 6. buildDuelUrl for Daily produces valid v2 URL
  const directUrl = buildDuelUrl(getViewModel(st, 'en'), 'https://legard.github.io/skill-grill/');
  assert.ok(directUrl.includes('?challenge='));
  assert.equal(parseDuelFromSearch(directUrl)?.score, 551);
});

test('Task 0008 (4/4): Transparent Daily & Run end modal contract (score, sThreshold, failed sChecks, honest DEFEAT stamp, preserved Run OT rank lock)', () => {
  const endUiSrc = readFileSync(new URL('../../public/play/end-modal-ui.js', import.meta.url), 'utf8');
  const htmlSrc = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');
  assert.ok(htmlSrc.includes('id="end-rank-breakdown"'), 'index.html must include #end-rank-breakdown container');
  assert.ok(endUiSrc.includes('buildRankBreakdownSpec'), 'end-modal-ui.js must compute transparent rank breakdown for Daily and Run');
  assert.ok(endUiSrc.includes("stampCode: 'DEFEAT'"), 'end-modal-ui.js must render factual DEFEAT stamp instead of victory A/B letter on defeat');
  assert.ok(endUiSrc.includes('endSCheckScore') && endUiSrc.includes('endSCheckHealth') && endUiSrc.includes('endSCheckBadMoves'), 'end-modal-ui.js must surface specific failed sChecks');
  assert.ok(endUiSrc.includes('showArchiveBtn: true'), 'Daily end modal must always show Archive CTA without 3-day lock');
});
