import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  DUEL_PAYLOAD_VERSION,
  DUEL_RULESET_VERSION,
  buildDuelBannerData,
  buildDuelUrl,
  decodeDuelPayload,
  encodeDuelPayload,
  parseDuelFromSearch,
} from '../../public/play/duels.js';
import {
  applyDailyOutcome,
  buildSavedDailyShareState,
  formatDailyMoveLines,
  recomputeDailyStats,
} from '../../public/play/daily.js';
import {
  buildDailyShareText,
  buildReleasePassData,
  getViewModel,
} from '../../public/play/rules.js';
import { wrapCanvasText } from '../../public/play/end-modal-ui.js';
import { loadKernel, startDaily, startRun } from './_helpers.mjs';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);

test('Issue #22 AC1: Compact v3 ?challenge= encoding is >=50% shorter than v2, derives dayNumber/modifierId from date, rejects v2 (zero-BC), and round-trips EN/ZH/RU nicknames', () => {
  assert.equal(DUEL_PAYLOAD_VERSION, 3);
  assert.equal(DUEL_RULESET_VERSION, 2);

  const { api } = loadKernel();
  startDaily(api, '2026-01-06');
  const st = api.state();
  st.score = 460;
  st.repoHealth = 95;
  st.stagesCleared = 2;
  st.turn = 14;

  for (const nick of ['', 'Alex', 'Алекс', '小明']) {
    const url = buildDuelUrl(st, 'https://legard.github.io/skill-grill/', { nickname: nick, archetypeId: 'architect' });
    const b64 = new URL(url).searchParams.get('challenge');
    assert.ok(b64 && b64.length > 0);

    // Compare against legacy v2 JSON object size (~200-250 base64url chars)
    const legacyV2Obj = {
      v: 2,
      ruleset: 2,
      mode: 'daily',
      date: '2026-01-06',
      dayNumber: 6,
      modifierId: 'strict_review',
      score: 650,
      rank: 'S',
      hp: 95,
      moves: 14,
      ...(nick ? { nickname: nick } : {}),
      archetypeId: 'architect',
    };
    const legacyV2Len = Buffer.from(JSON.stringify(legacyV2Obj), 'utf8').toString('base64url').length;
    assert.ok(
      b64.length <= Math.ceil(legacyV2Len * 0.55),
      `v3 Daily challenge (${b64.length} chars, nick="${nick}") must be ~50%+ shorter than v2 (${legacyV2Len} chars)`,
    );

    const parsed = parseDuelFromSearch(url);
    assert.ok(parsed);
    assert.equal(parsed.v, 3);
    assert.equal(parsed.ruleset, 2);
    assert.equal(parsed.mode, 'daily');
    assert.equal(parsed.date, '2026-01-06');
    assert.equal(parsed.dayNumber, 6, 'dayNumber must be deterministically derived from date');
    assert.equal(parsed.modifierId, 'strict_review', 'modifierId must be deterministically derived from date');
    assert.equal(parsed.hp, 95);
    assert.equal(parsed.moves, 14);
    assert.equal(parsed.archetypeId, 'architect');
    assert.equal(parsed.nickname || '', nick);

    // Zero-BC: legacy v2 object is rejected
    const legacyB64 = Buffer.from(JSON.stringify(legacyV2Obj), 'utf8').toString('base64url');
    assert.equal(decodeDuelPayload(legacyB64), null, 'v2 payload must be rejected under v3 zero-BC');

    // Guest Daily banner exposes localized guestStreakNote across EN/ZH/RU
    for (const loc of ['en', 'zh', 'ru']) {
      const banner = buildDuelBannerData(parsed, st, loc);
      assert.equal(banner.visible, true);
      assert.ok(banner.guestStreakNote && banner.guestStreakNote.length > 5, `${loc}: guest Daily duel must explain personal streak is unaffected`);
    }
  }

  // Open Run compact v3 round-trip & size reduction
  const { api: runApi } = loadKernel();
  startRun(runApi, 4242, { personaId: 'lena' });
  const rSt = runApi.state();
  rSt.score = 1120;
  rSt.repoHealth = 92;
  rSt.run.completedNodes = Array.from({ length: 6 }, (_, i) => ({ day: i + 1, overtimeDay: i >= 5 ? i - 4 : 0 }));
  const runB64 = encodeDuelPayload(rSt, { nickname: 'Алекс' });
  const runDecoded = decodeDuelPayload(runB64);
  assert.ok(runB64.length <= 75, `v3 Run challenge must be compact (<=75 chars), got ${runB64.length}`);
  assert.equal(runDecoded.v, 3);
  assert.equal(runDecoded.mode, 'run');
  assert.equal(runDecoded.seed, 4242);
  assert.equal(runDecoded.personaId, 'lena');
  assert.equal(runDecoded.days, 6);
  assert.equal(runDecoded.nickname, 'Алекс');
});

test('Issue #22 AC2: Wordle 2-stage format has zero mid-run truncation on >16 moves and uses localized dates (no raw ISO) across EN/ZH/RU', () => {
  const { api } = loadKernel();
  startDaily(api, '2026-04-12');
  const st = api.state();
  st.stagesCleared = 2;
  st.repoHealth = 90;
  st.score = 420;
  st.peakTokens = 104;
  st.daily.stageMoves = [
    ['green', 'green', 'yellow', 'green', 'green', 'green', 'green', 'green', 'green'],
    ['green', 'yellow', 'green', 'green', 'green', 'green', 'green', 'green', 'green', 'green'],
  ];
  st.moveHistory = [...st.daily.stageMoves[0], ...st.daily.stageMoves[1]]; // 19 total moves (>16)

  const stageLines = formatDailyMoveLines(st, () => 'won');
  assert.equal(stageLines.length, 2);
  assert.equal(stageLines[0], '1/2 🟢🟢🟡🟢🟢🟢🟢🟢🟢✅');
  assert.equal(stageLines[1], '2/2 🟢🟡🟢🟢🟢🟢🟢🟢🟢🟢✅');

  for (const loc of ['en', 'zh', 'ru']) {
    const share = buildDailyShareText(st, 'https://legard.github.io/skill-grill/', loc);
    const lines = share.split('\n');
    assert.equal(lines.length, 5, `${loc}: 2-stage share card must have 5 lines`);
    assert.equal(share.includes('2026-04-12'), false, `${loc}: share card must NOT contain raw ISO date 2026-04-12`);
    assert.equal(share.includes('…(+'), false, `${loc}: share card must NOT truncate mid-run moves`);
    assert.equal(lines[1], stageLines[0]);
    assert.equal(lines[2], stageLines[1]);
    assert.ok(lines[4].includes('?challenge='), `${loc}: line 5 must embed v3 duel link`);
  }
});

test('Issue #22 AC3: Stopped Overtime Release Pass PNG reads locked lastClosedSnapshot (never 0% HP / 1 Meltdown on S rank) and resolves equippedBadge / goldenBot / Persona showcase + balanced wrap', () => {
  const { api } = loadKernel();
  startRun(api, 909, { personaId: 'lena' });
  const st = api.state();
  st.repoHealth = 0; // Post-defeat in Overtime Day 6
  st.trail.tornadoHits = 1; // Fatal meltdown on OT Day 6
  st.score = 1350;
  st.run.overtimeStopped = true;
  st.run.victoryLocked = true;
  st.run.bossDefeated = true;
  st.run.completedNodes = Array.from({ length: 5 }, (_, i) => ({ day: i + 1, overtimeDay: 0 }));
  st.run.lastClosedSnapshot = {
    days: 5,
    overtimeDays: 0,
    rank: 'S',
    liveRank: 'S',
    fiveDayRank: 'S',
    score: 1410,
    baseScore: 1210,
    repoHealth: 100,
    cappedByHint: false,
    breakdown: { tornadoes: 0, repoHealth: 100, sThreshold: 1060 },
    sChecks: { scoreOk: true, healthOk: true, noTornado: true },
  };

  for (const loc of ['en', 'zh', 'ru']) {
    const passDefault = buildReleasePassData(st, loc);
    assert.equal(passDefault.stampValue, 'S');
    assert.ok(passDefault.subtitle.includes('100%'), `${loc}: OT stopped PNG must read locked 100% HP, got ${passDefault.subtitle}`);
    assert.equal(/\b0%/.test(passDefault.subtitle), false, `${loc}: OT stopped PNG must NEVER show 0% HP with S rank: ${passDefault.subtitle}`);
    assert.ok(passDefault.subtitle.includes('1410'), `${loc}: OT stopped PNG must read locked score 1410: ${passDefault.subtitle}`);
    assert.equal(/\b1\b/.test(passDefault.subtitle.split('·').pop() || ''), false, `${loc}: OT stopped PNG must read locked 0 meltdowns, got ${passDefault.subtitle}`);
    assert.equal(passDefault.showcase.kind, 'persona');
    assert.equal(passDefault.showcase.artPath, 'assets/characters/lena-pitch.webp');

    // Equipped sticker overrides default portrait
    const passSticker = buildReleasePassData(st, loc, { equippedBadge: { kind: 'sticker', id: 'zen_master' } });
    assert.equal(passSticker.showcase.kind, 'sticker');
    assert.equal(passSticker.showcase.artPath, 'assets/characters/bot-smart.webp');

    // Equipped trophy overrides default portrait
    const passTrophy = buildReleasePassData(st, loc, { equippedBadge: { kind: 'trophy', id: 's_rank' } });
    assert.equal(passTrophy.showcase.kind, 'trophy');
    assert.equal(passTrophy.showcase.artPath, 'assets/trophies/s_rank.webp');

    // Golden Bot shows when no badge equipped
    const passGolden = buildReleasePassData(st, loc, { goldenBot: true });
    assert.equal(passGolden.showcase.kind, 'golden_bot');
    assert.equal(passGolden.showcase.isGolden, true);
  }

  // Widow/orphan avoidance in wrapCanvasText: no 1-word closing paren orphan
  const mockCtx = { measureText: (s) => ({ width: String(s).length * 7.2 }) };
  const balanced = wrapCanvasText(mockCtx, 'Ходы: 🟢🟢🟡🟢✅ (по зонам контекста)', 210, 2, 'ru');
  assert.equal(balanced.length, 2);
  assert.notEqual(balanced[1].trim(), 'контекста)', `wrapCanvasText must prevent orphan closing word: ${JSON.stringify(balanced)}`);

  // Explicit newline preservation for 2-stage Daily moves
  const multi = wrapCanvasText(mockCtx, 'Moves · 1/2 🟢🟢✅\n2/2 🟢🟡✅', 484, 2, 'en');
  assert.deepEqual(multi, ['Moves · 1/2 🟢🟢✅', '2/2 🟢🟡✅']);
});

test('Issue #22 AC4: Persisted today Daily share snapshot survives reload/F5, resists defeat overwrite, and reconstructs share card + Release Pass PNG', () => {
  const afterWin = applyDailyOutcome({}, {
    dateStr: '2026-06-20',
    todayIso: '2026-06-20',
    won: true,
    startedAsLiveToday: true,
    stageMoves: [
      ['green', 'green', 'yellow', 'green'],
      ['green', 'green', 'green'],
    ],
    moves: 7,
    moveStrip: '1/2 🟢🟢🟡🟢✅\n2/2 🟢🟢🟢✅',
    peakContextK: 92,
    tornadoCount: 0,
    repoHealth: 95,
    score: 615,
    rank: 'S',
  });

  // Simulate F5 reload through recomputeDailyStats
  const reloaded = recomputeDailyStats(JSON.parse(JSON.stringify(afterWin.playedDates)), '2026-06-20');
  const rec = reloaded.playedDates['2026-06-20'];
  assert.ok(rec && rec.won);
  assert.deepEqual(rec.stageMoves, [['green', 'green', 'yellow', 'green'], ['green', 'green', 'green']]);
  assert.equal(rec.moves, 7);

  // Subsequent defeat must NOT overwrite persisted share snapshot
  const afterDefeat = applyDailyOutcome(reloaded.playedDates, {
    dateStr: '2026-06-20',
    todayIso: '2026-06-20',
    won: false,
    stageMoves: [['red', 'red'], []],
    moves: 2,
    repoHealth: 0,
    score: 40,
    rank: 'C',
  });
  assert.deepEqual(afterDefeat.playedDates['2026-06-20'].stageMoves, [['green', 'green', 'yellow', 'green'], ['green', 'green', 'green']]);
  assert.equal(afterDefeat.playedDates['2026-06-20'].bestScore, 615);

  // Reconstruct share state after F5 across EN/ZH/RU
  for (const loc of ['en', 'zh', 'ru']) {
    const savedState = buildSavedDailyShareState('2026-06-20', afterDefeat.playedDates['2026-06-20'], loc);
    assert.ok(savedState);
    const url = buildDuelUrl(savedState, 'https://legard.github.io/skill-grill/', { nickname: 'Ada' });
    const parsed = parseDuelFromSearch(url);
    assert.equal(parsed.v, 3);
    assert.equal(parsed.score, 615);
    assert.equal(parsed.rank, 'S');
    assert.equal(parsed.moves, 7);
    assert.equal(parsed.nickname, 'Ada');

    const shareText = buildDailyShareText(savedState, url, loc);
    assert.ok(shareText.includes('1/2 🟢🟢🟡🟢✅'));
    assert.ok(shareText.includes('2/2 🟢🟢🟢✅'));
    assert.equal(shareText.includes('2026-06-20'), false);

    const pass = buildReleasePassData(savedState, loc, { equippedBadge: { kind: 'sticker', id: 'run_winner' } });
    assert.equal(pass.mode, 'daily');
    assert.equal(pass.stampValue, 'S');
    assert.ok(pass.subtitle.includes('615'));
    assert.equal(pass.showcase.kind, 'sticker');
  }
});

test('Issue #22 AC5: Unified #end layout, 2x2 tally in all 4 modes, nickname UI, guest Daily CTA, Modes reopen share, and Landing duel advertising', () => {
  const modalsCss = fs.readFileSync(path.join(ROOT, 'public/play/modals.css'), 'utf8');
  const endUiSrc = fs.readFileSync(path.join(ROOT, 'public/play/end-modal-ui.js'), 'utf8');
  const modesUiSrc = fs.readFileSync(path.join(ROOT, 'public/play/modes-modal-ui.js'), 'utf8');
  const playHtml = fs.readFileSync(path.join(ROOT, 'public/play/index.html'), 'utf8');
  const landingHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');

  // Unified column order across ALL 4 modes (not gated to .is-ship-week-v2)
  assert.match(modalsCss, /#end\s+\.end-col-stats\s*\{\s*order:\s*-1;\s*\}/);
  assert.equal(modalsCss.includes('#end.is-ship-week-v2 .end-col-stats { order: -1; }'), false);

  // Mobile Tomorrow's Plan collapse & guest Daily CTA & nickname input
  assert.ok(endUiSrc.includes('max-width: 780px'));
  assert.ok(endUiSrc.includes('end-guest-own-daily-btn'));
  assert.ok(playHtml.includes('id="end-duel-nick-input"'));
  assert.ok(playHtml.indexOf('id="end-viral-bar"') < playHtml.indexOf('id="tally"'), '#end-viral-bar must sit above #tally so Share/PNG/Duel are above the fold on mobile');

  // Modes Hub advertises duels & supports reopening today's completed Daily share card
  assert.ok(modesUiSrc.includes('modesDuelCalloutDaily') && modesUiSrc.includes('modesDuelCalloutRun'));
  assert.ok(modesUiSrc.includes('modes-daily-share-card') && modesUiSrc.includes('reopen-daily-share'));

  // Landing advertises duels across EN/ZH/RU
  assert.match(landingHtml, /duel link/i);
  for (const [loc, re] of [['en', /duel link/i], ['ru', /дуэл/i], ['zh', /对决/]]) {
    const landingJson = JSON.parse(fs.readFileSync(path.join(ROOT, `public/i18n/landing-${loc}.json`), 'utf8'));
    assert.match(landingJson.about.join(' '), re, `landing-${loc}.json must advertise duels`);
  }

  // Zero-DOM view-model still works without DOM globals
  const { api } = loadKernel();
  startDaily(api, '2026-01-06');
  const vm = getViewModel(api.state(), 'en');
  assert.ok(Array.isArray(vm.daily.stageMoves));
});
