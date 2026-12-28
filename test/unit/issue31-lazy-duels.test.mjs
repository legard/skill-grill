import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  applyDailyOutcome,
  buildSavedDailyShareState,
  compareDailyAttempts,
  recomputeDailyStats,
} from '../../public/play/daily.js';
import {
  buildDuelShareText,
  buildDuelUrl,
  buildDuelVerdictData,
  createDuelPayload,
  decodeDuelPayload,
  encodeDuelPayload,
  parseDuelFromSearch,
  sanitizeDuelNickname,
} from '../../public/play/duels.js';
import { GAME_RULES } from '../../public/play/rules.js';
import {
  META_KEY,
  createStorageController,
  sanitizeEquippedBadge,
  validateAndMigrateSavedState,
} from '../../public/play/storage.js';
import { loadKernel, startBoss, startCampaign, startDaily, startRun } from './_helpers.mjs';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PLAY_DIR = path.join(ROOT, 'public', 'play');

function b64url(str) {
  return Buffer.from(str, 'utf8').toString('base64url');
}

// =========================================================================
// SG-A3-16: Atomic Daily best-attempt snapshot & Duels v3 edge cases
// =========================================================================
test('Issue #31 (SG-A3-16): Daily history stores atomic bestAttempt (650/S + 705/A never creates 705/S)', () => {
  const first = applyDailyOutcome({}, {
    dateStr: '2026-06-21',
    todayIso: '2026-06-21',
    won: true,
    startedAsLiveToday: true,
    stageMoves: [['green', 'green'], ['green', 'green']],
    moves: 4,
    moveStrip: '1/2 🟢🟢✅\n2/2 🟢🟢✅',
    peakContextK: 86,
    tornadoCount: 0,
    repoHealth: 95,
    score: 650,
    rank: 'S',
  });
  const second = applyDailyOutcome(first.playedDates, {
    dateStr: '2026-06-21',
    todayIso: '2026-06-21',
    won: true,
    startedAsLiveToday: true,
    stageMoves: [['green', 'yellow', 'green'], ['green', 'green']],
    moves: 5,
    moveStrip: '1/2 🟢🟡🟢✅\n2/2 🟢🟢✅',
    peakContextK: 112,
    tornadoCount: 0,
    repoHealth: 80,
    score: 705,
    rank: 'A',
  });

  const rec = second.playedDates['2026-06-21'];
  assert.equal(rec.bestScore, 705);
  assert.equal(rec.bestRank, 'A', 'Higher-score A attempt must NOT inherit S rank from lower-score attempt');
  assert.equal(rec.repoHealth, 80);
  assert.equal(rec.moves, 5);
  assert.deepEqual(rec.bestAttempt, {
    score: 705,
    rank: 'A',
    repoHealth: 80,
    moves: 5,
    peakContextK: 112,
    tornadoCount: 0,
    moveStrip: '1/2 🟢🟡🟢✅\n2/2 🟢🟢✅',
    stageMoves: [['green', 'yellow', 'green'], ['green', 'green']],
  });

  // Re-shared duel link represents the real 705/A attempt and draws against an identical 705/A replay
  const saved = buildSavedDailyShareState('2026-06-21', rec, 'en');
  const url = buildDuelUrl(saved, 'https://legard.github.io/skill-grill/', { nickname: 'Player' });
  const duel = parseDuelFromSearch(url);
  assert.equal(duel.score, 705);
  assert.equal(duel.rank, 'A');
  assert.equal(duel.hp, 80);
  assert.equal(duel.moves, 5);

  const verdict = buildDuelVerdictData(duel, saved, 'en');
  assert.equal(verdict.outcome, 'draw', 'Exact replay of own re-shared attempt must draw, never lose');

  // Tie-breaker: equal score + rank + hp prefers fewer moves atomically
  const faster = applyDailyOutcome(second.playedDates, {
    dateStr: '2026-06-21',
    todayIso: '2026-06-21',
    won: true,
    startedAsLiveToday: true,
    stageMoves: [['green', 'green'], ['green', 'green']],
    moves: 4,
    moveStrip: '1/2 🟢🟢✅\n2/2 🟢🟢✅',
    peakContextK: 100,
    tornadoCount: 0,
    repoHealth: 80,
    score: 705,
    rank: 'A',
  });
  assert.equal(faster.playedDates['2026-06-21'].moves, 4, 'Fewer moves must win tie-breaker atomically');
  assert.equal(faster.playedDates['2026-06-21'].bestAttempt.moves, 4);

  // Slower tie must NOT overwrite faster winning attempt
  const slower = applyDailyOutcome(faster.playedDates, {
    dateStr: '2026-06-21',
    todayIso: '2026-06-21',
    won: true,
    startedAsLiveToday: true,
    moves: 9,
    repoHealth: 80,
    score: 705,
    rank: 'A',
  });
  assert.equal(slower.playedDates['2026-06-21'].moves, 4);

  // Comparator order: score -> rank -> hp -> moves
  assert.ok(compareDailyAttempts({ score: 705, rank: 'A', repoHealth: 80, moves: 9 }, { score: 650, rank: 'S', repoHealth: 100, moves: 3 }) > 0);
  assert.ok(compareDailyAttempts({ score: 650, rank: 'S', repoHealth: 80, moves: 9 }, { score: 650, rank: 'A', repoHealth: 100, moves: 3 }) > 0);
  assert.ok(compareDailyAttempts({ score: 650, rank: 'A', repoHealth: 95, moves: 9 }, { score: 650, rank: 'A', repoHealth: 80, moves: 3 }) > 0);
  assert.ok(compareDailyAttempts({ score: 650, rank: 'A', repoHealth: 95, moves: 4 }, { score: 650, rank: 'A', repoHealth: 95, moves: 6 }) > 0);

  // recomputeDailyStats rejects string "false" for won
  const fakeWon = recomputeDailyStats({ '2026-06-21': { won: 'false', bestScore: 999, bestRank: 'S' } }, '2026-06-21');
  assert.equal(fakeWon.playedDates['2026-06-21'].won, false);
  assert.equal(fakeWon.playedDates['2026-06-21'].bestRank, '');
});

test('Issue #31 (SG-A3-16): Duels v3 Unicode code-point nicknames, realistic dates, and no bogus defeat rank / ?mode=boss', () => {
  // 1. Unicode code-point slicing never splits astral emoji surrogate pairs
  const mixed = `${'a'.repeat(23)}🔥🚀`;
  const truncated = sanitizeDuelNickname(mixed);
  assert.equal(Array.from(truncated).length, 24);
  assert.equal(truncated, `${'a'.repeat(23)}🔥`);
  assert.equal(/[\uD800-\uDFFF]/.test(truncated.replace(/\p{Emoji}/gu, '')), false, 'Must not contain lone surrogate halves');
  // Verify well-formed UTF-16 (encode/decode round-trip matches)
  assert.equal(new TextDecoder().decode(new TextEncoder().encode(truncated)), truncated);

  const allEmojis = '🔥'.repeat(30);
  const emojiTrunc = sanitizeDuelNickname(allEmojis);
  assert.equal(Array.from(emojiTrunc).length, 24);
  assert.equal(emojiTrunc, '🔥'.repeat(24));

  // $-patterns survive sanitization intact
  const dollarNick = "A$'B$&C$$D$`";
  assert.equal(sanitizeDuelNickname(dollarNick), dollarNick);

  // 2. Realistic date validation (2026-01-01..2099-12-31)
  const makeRawDaily = (compactDate) => b64url(JSON.stringify([3, 2, 'd', compactDate, 550, 'A', 90, 6]));
  assert.equal(decodeDuelPayload(makeRawDaily('01000101')), null, 'Year 0100 must be rejected');
  assert.equal(decodeDuelPayload(makeRawDaily('20251231')), null, 'Pre-2026 date must be rejected');
  assert.equal(decodeDuelPayload(makeRawDaily('21000101')), null, 'Year 2100 must be rejected');
  assert.equal(decodeDuelPayload(makeRawDaily('99991231')), null, 'Year 9999 must be rejected');
  assert.equal(decodeDuelPayload(makeRawDaily('20260101'))?.date, '2026-01-01');
  assert.equal(decodeDuelPayload(makeRawDaily('20991231'))?.date, '2099-12-31');

  // 3. No bogus defeat rank 'A' and no ?mode=boss URL on null/non-duel/defeat payloads
  assert.equal(buildDuelUrl(null, 'https://legard.github.io/skill-grill/play/'), 'https://legard.github.io/skill-grill/play/');
  assert.equal(buildDuelUrl({}, 'https://legard.github.io/skill-grill/play/').includes('mode=boss'), false);

  const { api } = loadKernel();
  startCampaign(api, 11);
  assert.equal(createDuelPayload(api.state()), null);
  assert.equal(buildDuelUrl(api.state(), 'https://example.com/play/'), 'https://example.com/play/');

  startDaily(api, '2026-06-20');
  const lostDaily = structuredClone(api.state());
  lostDaily.repoHealth = 0;
  assert.equal(GAME_RULES.status(lostDaily), 'lost');
  assert.equal(createDuelPayload(lostDaily), null, 'Daily defeat must not emit a duel payload with bogus rank');
  assert.equal(encodeDuelPayload(lostDaily), '');
  assert.equal(buildDuelUrl(lostDaily, 'https://example.com/play/'), 'https://example.com/play/');

  const lostShare = buildDuelShareText(lostDaily, '', 'en');
  assert.equal(/\bA\b/.test(lostShare), false, `Defeat share text must not contain bogus rank A: ${lostShare}`);

  startRun(api, 42);
  const lostRun = structuredClone(api.state());
  lostRun.repoHealth = 0;
  assert.equal(createDuelPayload(lostRun), null, 'Pre-Day-5 Run defeat must return null payload');
  assert.equal(buildDuelUrl(lostRun, 'https://example.com/play/'), 'https://example.com/play/');
});

// =========================================================================
// SG-A3-17: Corrupt localStorage validation
// =========================================================================
test('Issue #31 (SG-A3-17): validateAndMigrateSavedState rejects malformed stageMoves, boss attacks/HP, and oversized arrays/counters', () => {
  const { api } = loadKernel();

  // 1. Daily stageMoves: [null, []] rejected by storage validator + safe in rules.js
  startDaily(api, '2026-06-20');
  const validDaily = api.snapshot();
  assert.ok(validateAndMigrateSavedState(structuredClone(validDaily)));

  const nullStageMoves = structuredClone(validDaily);
  nullStageMoves.daily.stageMoves = [null, []];
  assert.equal(validateAndMigrateSavedState(nullStageMoves), null, 'daily.stageMoves = [null, []] must be rejected');

  // Defense-in-depth in rules.js: even if invoked directly, does not crash with TypeError
  const directDaily = structuredClone(validDaily);
  directDaily.daily.stageMoves = [null, []];
  const legal = GAME_RULES.actions(directDaily);
  assert.doesNotThrow(() => GAME_RULES.apply(directDaily, { id: legal[0].id }));
  assert.ok(Array.isArray(directDaily.daily.stageMoves[0]));

  // 2. Corrupt Dark Matt boss saves rejected
  startBoss(api, 77);
  const validBoss = api.snapshot();
  assert.ok(validateAndMigrateSavedState(structuredClone(validBoss)));

  const zeroMaxHp = structuredClone(validBoss);
  zeroMaxHp.boss.bossMaxHp = 0;
  assert.equal(validateAndMigrateSavedState(zeroMaxHp), null, 'bossMaxHp: 0 must be rejected');

  const emptyAttack = structuredClone(validBoss);
  emptyAttack.boss.currentAttack = {};
  assert.equal(validateAndMigrateSavedState(emptyAttack), null, 'currentAttack: {} must be rejected');

  const tamperedDmg = structuredClone(validBoss);
  tamperedDmg.boss.currentAttack = { id: 'vibe_flood', phase: 1, counterId: 'boss_clear', dmg: 999 };
  assert.equal(validateAndMigrateSavedState(tamperedDmg), null, 'Tampered boss attack damage must be rejected');

  const badPhase = structuredClone(validBoss);
  badPhase.boss.phase = 3;
  assert.equal(validateAndMigrateSavedState(badPhase), null, 'Invalid boss phase 3 must be rejected');

  const badLocked = structuredClone(validBoss);
  badLocked.boss.lockedMoveId = 'not_a_move';
  assert.equal(validateAndMigrateSavedState(badLocked), null, 'Invalid lockedMoveId must be rejected');

  // 3. Excessive arrays & numeric counters rejected
  startCampaign(api, 11);
  const validCamp = api.snapshot();
  assert.ok(validateAndMigrateSavedState(structuredClone(validCamp)));

  const hugeStack = structuredClone(validCamp);
  hugeStack.stack = Array.from({ length: 250 }, (_, i) => ({ id: `b${i}`, kind: 'task', tokensK: 1 }));
  assert.equal(validateAndMigrateSavedState(hugeStack), null, 'Oversized stack (>200) must be rejected');

  const hugeHours = structuredClone(validCamp);
  hugeHours.hoursLeft = 1e12;
  assert.equal(validateAndMigrateSavedState(hugeHours), null, 'Huge hoursLeft (1e12) must be rejected');

  const hugeTurn = structuredClone(validCamp);
  hugeTurn.turn = 999999;
  assert.equal(validateAndMigrateSavedState(hugeTurn), null, 'Huge turn must be rejected');

  // 4. Uncatalogued equipped badges & non-boolean string flags in META_KEY
  assert.equal(sanitizeEquippedBadge({ kind: 'trophy', id: 'fake_trophy' }, ['fake_trophy']), null);
  assert.equal(sanitizeEquippedBadge({ kind: 'sticker', id: 'boss_ko' }, ['boss_ko']), null);
  assert.deepEqual(sanitizeEquippedBadge({ kind: 'trophy', id: 'boss_ko' }, ['boss_ko']), { kind: 'trophy', id: 'boss_ko' });
  assert.deepEqual(sanitizeEquippedBadge({ kind: 'sticker', id: 'run_winner' }, ['run_winner']), { kind: 'sticker', id: 'run_winner' });

  // Mock localStorage to verify loadMetaFromStorage strict booleans and catalog filtering
  const store = new Map();
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  try {
    store.set(META_KEY, JSON.stringify({
      bossDefeated: 'false',
      bossUnlocked: 'false',
      goldenBot: 'false',
      hideBadgesFromAct1: 'false',
      rotateFinale: 'false',
      trophies: ['zen_master', 'bogus_1', 'bogus_2'],
      equippedBadge: { kind: 'trophy', id: 'bogus_1' },
      selectedPersona: 'hacker_persona',
    }));
    const ctrl = createStorageController({ ui: {}, appState: {}, kernel: null, G: null, t: (k) => k, coord: {} });
    const meta = ctrl.loadMetaFromStorage();
    assert.equal(meta.bossDefeated, false, 'String "false" must NOT coerce to true for bossDefeated');
    assert.equal(meta.bossUnlocked, false);
    assert.equal(meta.goldenBot, false);
    assert.equal(meta.hideBadgesFromAct1, false);
    assert.equal('rotateFinale' in meta, false, 'rotateFinale removed in #32 must not be resurrected by string "false"');
    assert.deepEqual(meta.trophies, ['zen_master'], 'Uncatalogued trophy IDs must be stripped');
    assert.equal(meta.equippedBadge, null, 'Uncatalogued equippedBadge must be rejected');
    assert.equal(meta.selectedPersona, 'default', 'Invalid persona ID must fall back to default');
  } finally {
    if (prevLS === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLS;
  }
});

// =========================================================================
// SG-A3-05 & SG-A3-18: Source contracts for lazy resilience & dialog locale
// =========================================================================
test('Issue #31 (SG-A3-05 & SG-A3-18): Source invariants for main.js size, callback replacer, backoff, fallback unhiding, and dialog locale', () => {
  const mainSrc = fs.readFileSync(path.join(PLAY_DIR, 'main.js'), 'utf8');
  const modalsSrc = fs.readFileSync(path.join(PLAY_DIR, 'modals-ui.js'), 'utf8');
  const endSrc = fs.readFileSync(path.join(PLAY_DIR, 'end-modal-ui.js'), 'utf8');
  const boardSrc = fs.readFileSync(path.join(PLAY_DIR, 'board-ui.js'), 'utf8');
  const workshopSrc = fs.readFileSync(path.join(PLAY_DIR, 'workshop-ui.js'), 'utf8');

  assert.ok(mainSrc.split('\n').length < 2500, `main.js must stay < 2500 lines (got ${mainSrc.split('\n').length})`);
  assert.ok(mainSrc.includes('captureRunGuard()'), 'main.js must bind lazy loads to active run token');
  assert.ok(mainSrc.includes("appState.lazyInFlight.has('modes-entry')"), 'openFreeRunEntry must guard concurrency');
  assert.ok(boardSrc.includes(".replace('\\u0000', () =>"), 'board-ui.js must use callback replacer for duel nickname');
  assert.ok(boardSrc.includes('appState.deskPrefetchFailed'), 'board-ui.js must gate background desk.js prefetch after offline error');
  assert.ok(modalsSrc.includes('if (guest) ui.debriefBody.querySelector'), 'renderStageResult must guard null guest console');
  assert.ok(modalsSrc.includes('data-fallback-hidden'), 'clearEndFallbackState must restore fallback-hidden elements');
  assert.ok(modalsSrc.includes('view.run.overtimeStopped || view.run.victoryLocked'), 'renderEndFallbackModal must recognize victory-locked Overtime stops');
  assert.ok(endSrc.includes('if (elements.rankStamp) elements.rankStamp.hidden = false;'), 'renderEndModal must restore permanent sections');
  assert.ok(workshopSrc.includes('export function openWayfinderMap(S,t,step,forecast,legalActions,onSwitchLocale)'), 'openWayfinderMap must accept onSwitchLocale');
  assert.ok(workshopSrc.includes('if (chosen && chosen === activeLocale()) return;'), 'workshop locale switcher must ignore already-active language');
});
