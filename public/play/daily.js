// Zero-DOM Daily Grill domain module for Skill Grill:
// Daily modifiers, date/seed utilities, 7-day Archive, stats, queue builder, and share strip.

import { DEFAULT_LOCALE, ensureLocale, getLocaleEntry, t as i18nT } from './i18n/index.js';
import { formatDate } from './i18n/plural.js';
import { cloneData, computeRank, fnv1a32, makeDeterministicRand } from './domain-core.js';
import { SCENARIO_POOL, STAGE_SLOTS, buildScenarioStage } from './scenarios.js';

export const DAILY_MODIFIERS = [
  { id: 'friday_95k' },
  { id: 'denis_mud' },
  { id: 'no_compact' },
  { id: 'single_implement' },
  { id: 'jargon_storm' },
  { id: 'tight_clock' },
  { id: 'narrow_smart' },
  { id: 'strict_review' },
  { id: 'heavy_logs' },
  { id: 'clear_tax' },
  { id: 'no_subagent' },
];

const DAILY_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAILY_EPOCH_UTC_MS = Date.UTC(2026, 0, 1);

export function parseStrictDailyDate(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const m = trimmed.match(DAILY_DATE_RE);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() === y
    && dt.getUTCMonth() === mo - 1
    && dt.getUTCDate() === d
  ) {
    return trimmed;
  }
  return null;
}

export function normalizeDailyDate(dateStr) {
  return parseStrictDailyDate(dateStr) || '2026-12-08';
}

function getDailyEpochOffsetDays(dateStr) {
  const norm = normalizeDailyDate(dateStr);
  const m = norm.match(DAILY_DATE_RE);
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.floor((utc - DAILY_EPOCH_UTC_MS) / 86400000);
}

export function getDailyDayNumber(dateStr) {
  return Math.max(1, getDailyEpochOffsetDays(dateStr) + 1);
}

/**
 * Deterministic 32-bit seed from calendar date string YYYY-MM-DD (identical on every timezone/device).
 */
export function dateToDailySeed(dateStr) {
  const norm = normalizeDailyDate(dateStr);
  let h = fnv1a32(norm);
  // Avalanche mix
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) || 1;
}

const DAILY_STAGE1_ARCHETYPES = [
  'prototype_and_risk_zone',
  'research_and_jargon',
  'arch_debt_dilemma',
  'human_blockers',
  'night_shift_choice',
];

const DAILY_STAGE2_ARCHETYPES = [
  'wayfinder_epic',
  'friday_boss_climax',
  'research_and_jargon',
  'night_shift_choice',
];

function archetypeToDailySlot(archetype, stageIndex) {
  const baseSlot = STAGE_SLOTS.find((s) => s.archetype === archetype) || STAGE_SLOTS[3];
  return {
    ...cloneData(baseSlot),
    num: 10, // All skills unlocked in Daily Grill
    id: `daily_s${stageIndex + 1}_${archetype}`,
    act: stageIndex === 0 ? 2 : 3,
    dayKey: stageIndex === 0 ? 'daily_slot_stage_1' : 'daily_slot_stage_2',
    tutorial: false,
    checkShift: false,
    dailyRoundIndex: stageIndex,
    stripBefore: null,
  };
}

/**
 * Deterministic Daily Grill descriptor for any YYYY-MM-DD date.
 */
export function getDailyInfo(dateStr, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const norm = normalizeDailyDate(dateStr);
  const seed = dateToDailySeed(norm);
  const offsetDays = getDailyEpochOffsetDays(norm);
  const dayNumber = Math.max(1, offsetDays + 1);
  const rand = makeDeterministicRand(seed, 707);

  const rotLen = DAILY_ROTATION.length;
  const rotIdx = ((offsetDays % rotLen) + rotLen) % rotLen;
  const modId = DAILY_ROTATION[rotIdx];
  const modifier = DAILY_MODIFIERS.find((m) => m.id === modId) || DAILY_MODIFIERS[0];
  const localizedMod = {
    id: modifier.id,
    title: i18nT(loc, `dailyMod_${modifier.id}_title`),
    desc: i18nT(loc, `dailyMod_${modifier.id}_desc`),
    culprit: i18nT(loc, `dailyMod_${modifier.id}_culprit`),
  };

  const isScenarioEligibleForDailyMod = (sc, arch, activeModId) => {
    if (sc.offRepo) return false;
    if (activeModId === 'single_implement') {
      if (arch === 'arch_debt_dilemma' || arch === 'human_blockers') return false;
      if (sc.wayfinder && sc.wayfinder.destination === 'inplace') return false;
    }
    if (activeModId === 'no_compact') {
      const blocks = sc.stackBlocks || [];
      const totalK = blocks.reduce((s, b) => s + b.tokensK, 0);
      const noiseK = blocks.filter((b) => b.noise && !b.jargon).reduce((s, b) => s + b.tokensK, 0);
      if (totalK - noiseK > 95) return false;
    }
    if (activeModId === 'heavy_logs') {
      const blocks = sc.stackBlocks || [];
      const totalK = blocks.reduce((s, b) => s + b.tokensK, 0);
      const noiseK = blocks.filter((b) => b.noise && !b.jargon).reduce((s, b) => s + b.tokensK, 0);
      if (totalK > 114 || totalK - noiseK > 96) return false;
    }
    if (activeModId === 'no_subagent') {
      const blocks = sc.stackBlocks || [];
      const totalK = blocks.reduce((s, b) => s + b.tokensK, 0);
      if (totalK > 110) return false;
    }
    return true;
  };

  const validArch1 = DAILY_STAGE1_ARCHETYPES.filter((a) =>
    SCENARIO_POOL.some((sc) => sc.archetype === a && isScenarioEligibleForDailyMod(sc, a, modifier.id)),
  );
  const arch1 = validArch1[Math.floor(rand() * validArch1.length)] || DAILY_STAGE1_ARCHETYPES[0];
  const pool1 = SCENARIO_POOL.filter((sc) => sc.archetype === arch1 && isScenarioEligibleForDailyMod(sc, arch1, modifier.id));
  const sc1 = pool1[Math.floor(rand() * pool1.length)] || SCENARIO_POOL[0];

  const validArch2 = DAILY_STAGE2_ARCHETYPES.filter((a) => {
    if (modifier.id === 'denis_mud' && arch1 === 'arch_debt_dilemma' && a === 'arch_debt_dilemma') return false;
    return SCENARIO_POOL.some((sc) => sc.archetype === a && sc.id !== sc1.id && isScenarioEligibleForDailyMod(sc, a, modifier.id));
  });
  const arch2 = validArch2[Math.floor(rand() * validArch2.length)] || DAILY_STAGE2_ARCHETYPES[0];
  const pool2All = SCENARIO_POOL.filter((sc) => sc.archetype === arch2 && sc.id !== sc1.id && isScenarioEligibleForDailyMod(sc, arch2, modifier.id));
  const pool2DiffDomain = pool2All.filter((sc) => sc.domain !== sc1.domain);
  const pool2 = pool2DiffDomain.length > 0 ? pool2DiffDomain : pool2All;
  const sc2 = pool2[Math.floor(rand() * pool2.length)] || SCENARIO_POOL[SCENARIO_POOL.length - 1];

  return {
    dateStr: norm,
    dayNumber,
    seed,
    modifier: localizedMod,
    stagePreview: [
      { stageNum: 1, scenarioId: sc1.id, archetype: arch1, title: i18nT(loc, `sc_${sc1.id}_title`), domain: sc1.domain, domainLabel: i18nT(loc, `domain_${sc1.domain}`) },
      { stageNum: 2, scenarioId: sc2.id, archetype: arch2, title: i18nT(loc, `sc_${sc2.id}_title`), domain: sc2.domain, domainLabel: i18nT(loc, `domain_${sc2.domain}`) },
    ],
  };
}

/**
 * Build deterministic past-N-days Daily Grill Archive entries with localized modifier titles and cleared status.
 */
export function buildDailyArchiveEntries(todayIso, playedDates = {}, locale = DEFAULT_LOCALE, days = 7) {
  const loc = ensureLocale(locale);
  const normToday = normalizeDailyDate(todayIso);
  const parsedMs = Date.parse(`${normToday}T00:00:00Z`);
  const baseMs = Number.isFinite(parsedMs) ? parsedMs : Date.now();
  const count = Math.max(1, Math.min(30, Number(days) || 7));
  const map = playedDates && typeof playedDates === 'object' ? playedDates : {};
  const entries = [];
  for (let i = 1; i <= count; i++) {
    const dt = new Date(baseMs - i * 86400000);
    const dateStr = dt.toISOString().slice(0, 10);
    const info = getDailyInfo(dateStr, loc);
    const rec = map[dateStr];
    entries.push({
      dateStr,
      shortDate: dateStr.slice(5),
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      modifierTitle: info.modifier.title,
      cleared: Boolean(rec && rec.won),
      attempted: Boolean(rec),
      bestScore: rec && rec.won ? toSafeStatNum(rec.bestScore) : 0,
      bestRank: rec && rec.won && typeof rec.bestRank === 'string' ? rec.bestRank : '',
    });
  }
  return entries;
}

function dayDiffYmd(prevStr, curStr) {
  if (!prevStr || !curStr) return 999;
  const a = Date.parse(`${prevStr}T00:00:00Z`);
  const b = Date.parse(`${curStr}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86400000);
}

function defaultTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Pure computation of Daily Grill stats relative to todayIso.
 * Current streak only counts consecutive dates with won && liveWin ending on todayIso or yesterday;
 * gaps >= 2 calendar days reset streak to 0 while preserving historical bestStreak.
 * Legacy entries without liveWin default to liveWin: true.
 */
function toSafeStatNum(val) {
  if (typeof val !== 'number' && typeof val !== 'string') return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

const DAILY_RANK_WEIGHT = { S: 4, A: 3, B: 2, C: 1 };
const VALID_MOVE_COLORS = new Set(['green', 'yellow', 'red']);

function sanitizeDailyStageMoves(raw) {
  if (!Array.isArray(raw)) return null;
  const stages = raw.slice(0, 2).map((stageList) => (
    Array.isArray(stageList)
      ? stageList.filter((c) => typeof c === 'string' && VALID_MOVE_COLORS.has(c)).slice(0, 80)
      : []
  ));
  while (stages.length < 2) stages.push([]);
  return stages.some((arr) => arr.length > 0) ? stages : null;
}

function toSafeDailyRank(val) {
  if (typeof val !== 'string') return '';
  const norm = val.trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(DAILY_RANK_WEIGHT, norm) ? norm : '';
}

/**
 * Compare two winning Daily Grill attempts using the exact Duels v3 verdict ladder:
 * score (higher) -> rank (S>A>B>C) -> repoHealth (higher) -> moves (fewer when both > 0).
 */
export function compareDailyAttempts(a, b) {
  if (!a && !b) return 0;
  if (!b) return 1;
  if (!a) return -1;
  const scoreA = Math.max(0, Math.round(toSafeStatNum(a.score ?? a.bestScore)));
  const scoreB = Math.max(0, Math.round(toSafeStatNum(b.score ?? b.bestScore)));
  if (scoreA !== scoreB) return scoreA - scoreB;
  const rankA = DAILY_RANK_WEIGHT[toSafeDailyRank(a.rank ?? a.bestRank)] || 0;
  const rankB = DAILY_RANK_WEIGHT[toSafeDailyRank(b.rank ?? b.bestRank)] || 0;
  if (rankA !== rankB) return rankA - rankB;
  const hpA = Math.max(0, Math.min(100, Math.round(toSafeStatNum(a.repoHealth ?? a.hp))));
  const hpB = Math.max(0, Math.min(100, Math.round(toSafeStatNum(b.repoHealth ?? b.hp))));
  if (hpA !== hpB) return hpA - hpB;
  const movesA = Math.max(0, Math.round(toSafeStatNum(a.moves)));
  const movesB = Math.max(0, Math.round(toSafeStatNum(b.moves)));
  if (movesA > 0 && movesB > 0 && movesA !== movesB) return movesB - movesA;
  return 0;
}

function sanitizeDailyBestAttempt(raw, fallback = null) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : fallback;
  if (!src || typeof src !== 'object' || Array.isArray(src)) return null;
  const stageMoves = sanitizeDailyStageMoves(src.stageMoves);
  const score = Math.max(0, Math.round(toSafeStatNum(src.score ?? src.bestScore)));
  const rank = toSafeDailyRank(src.rank ?? src.bestRank);
  const repoHealth = Math.max(0, Math.min(100, Math.round(toSafeStatNum(src.repoHealth ?? src.hp))));
  const moves = Math.max(0, Math.round(toSafeStatNum(src.moves)));
  const peakContextK = Math.max(0, Math.round(toSafeStatNum(src.peakContextK)));
  const tornadoCount = Math.max(0, Math.round(toSafeStatNum(src.tornadoCount)));
  const moveStrip = typeof src.moveStrip === 'string' ? src.moveStrip : '';
  return {
    score,
    rank,
    repoHealth,
    moves,
    peakContextK,
    tornadoCount,
    moveStrip,
    ...(stageMoves ? { stageMoves } : {}),
  };
}

export function recomputeDailyStats(playedDatesRaw, todayIso = defaultTodayIso()) {
  const normToday = parseStrictDailyDate(todayIso) || defaultTodayIso();
  const cleanDates = {};
  if (playedDatesRaw && typeof playedDatesRaw === 'object' && !Array.isArray(playedDatesRaw)) {
    for (const [k, v] of Object.entries(playedDatesRaw)) {
      if (typeof k !== 'string' || parseStrictDailyDate(k) !== k || !v || typeof v !== 'object' || Array.isArray(v)) continue;
      const won = v.won === true;
      const info = getDailyInfo(k);
      if (won) {
        const bestAttempt = sanitizeDailyBestAttempt(v.bestAttempt, v);
        cleanDates[k] = {
          won: true,
          liveWin: typeof v.liveWin === 'boolean' ? v.liveWin : true,
          moveStrip: bestAttempt.moveStrip,
          ...(bestAttempt.stageMoves ? { stageMoves: bestAttempt.stageMoves } : {}),
          moves: bestAttempt.moves,
          dayNumber: info.dayNumber,
          modifierId: info.modifier.id,
          peakContextK: bestAttempt.peakContextK,
          tornadoCount: bestAttempt.tornadoCount,
          repoHealth: bestAttempt.repoHealth,
          bestScore: bestAttempt.score,
          bestRank: bestAttempt.rank,
          bestAttempt,
        };
      } else {
        const stageMoves = sanitizeDailyStageMoves(v.stageMoves);
        cleanDates[k] = {
          won: false,
          liveWin: false,
          moveStrip: typeof v.moveStrip === 'string' ? v.moveStrip : '',
          ...(stageMoves ? { stageMoves } : {}),
          moves: Math.max(0, Math.round(toSafeStatNum(v.moves))),
          dayNumber: info.dayNumber,
          modifierId: info.modifier.id,
          peakContextK: Math.max(0, Math.round(toSafeStatNum(v.peakContextK))),
          tornadoCount: Math.max(0, Math.round(toSafeStatNum(v.tornadoCount))),
          repoHealth: Math.max(0, Math.min(100, Math.round(toSafeStatNum(v.repoHealth)))),
          bestScore: Math.max(0, Math.round(toSafeStatNum(v.bestScore ?? v.score))),
          bestRank: '',
        };
      }
    }
  }

  // Isolate future dates (> local todayIso) from aggregate wins, streaks, and lastWonDate
  const wonDates = Object.keys(cleanDates)
    .filter((d) => cleanDates[d].won && d <= normToday)
    .sort();
  const liveWonDates = wonDates.filter((d) => cleanDates[d].liveWin);

  let bestStreak = 0;
  let currentRun = 0;
  let prev = null;
  for (const d of liveWonDates) {
    if (prev && dayDiffYmd(prev, d) === 1) currentRun += 1;
    else currentRun = 1;
    if (currentRun > bestStreak) bestStreak = currentRun;
    prev = d;
  }

  const lastLiveWon = liveWonDates.length ? liveWonDates[liveWonDates.length - 1] : null;
  const gapFromToday = lastLiveWon ? dayDiffYmd(lastLiveWon, normToday) : 999;
  const streak = lastLiveWon && gapFromToday >= 0 && gapFromToday <= 1 ? currentRun : 0;

  return {
    playedDates: cleanDates,
    wins: wonDates.length,
    liveWins: liveWonDates.length,
    streak,
    bestStreak,
    lastWonDate: wonDates.length ? wonDates[wonDates.length - 1] : null,
  };
}

/**
 * Record a Daily Grill outcome into playedDates and recompute stats relative to todayIso.
 * Same-day wins record liveWin: true; past-date (Archive / URL param) wins record liveWin: false
 * unless the date already had a live win.
 */
export function applyDailyOutcome(playedDatesRaw, {
  dateStr,
  todayIso = defaultTodayIso(),
  won = false,
  startedAsLiveToday = false,
  moveStrip = '',
  stageMoves = null,
  moves = 0,
  peakContextK = 0,
  tornadoCount = 0,
  repoHealth = 0,
  score = 0,
  rank = '',
} = {}) {
  const normToday = parseStrictDailyDate(todayIso) || defaultTodayIso();
  const base = recomputeDailyStats(playedDatesRaw, normToday);
  const canonicalDate = parseStrictDailyDate(dateStr);
  if (!canonicalDate) return base;
  const info = getDailyInfo(canonicalDate);
  const prev = base.playedDates[canonicalDate];
  const prevWon = Boolean(prev && prev.won);
  const prevLiveWin = prevWon && prev.liveWin !== false;
  const nextWon = Boolean(won || prevWon);
  const isLiveTodayWin = Boolean(won) && (
    canonicalDate === normToday
    || (Boolean(startedAsLiveToday) && canonicalDate <= normToday)
  );
  const nextLiveWin = nextWon ? Boolean(prevLiveWin || isLiveTodayWin) : false;

  const incomingScore = Math.max(0, Math.round(toSafeStatNum(score)));
  const incomingRank = won ? toSafeDailyRank(rank) : '';
  const incomingStrip = typeof moveStrip === 'string' ? moveStrip : '';
  const incomingStageMoves = sanitizeDailyStageMoves(stageMoves);
  const incomingMoves = Math.max(0, Math.round(toSafeStatNum(moves)));
  const incomingPeak = toSafeStatNum(peakContextK);
  const incomingTornado = toSafeStatNum(tornadoCount);
  const incomingHp = toSafeStatNum(repoHealth);

  const incomingAttempt = {
    score: incomingScore,
    rank: incomingRank,
    repoHealth: Math.max(0, Math.min(100, Math.round(incomingHp))),
    moves: incomingMoves,
    peakContextK: Math.max(0, Math.round(incomingPeak)),
    tornadoCount: Math.max(0, Math.round(incomingTornado)),
    moveStrip: incomingStrip,
    ...(incomingStageMoves ? { stageMoves: incomingStageMoves } : {}),
  };

  let nextEntry;
  if (prevWon && !won) {
    // SG-AUD-16: A later defeat on an already-won day MUST NOT overwrite winning telemetry or best score/rank.
    nextEntry = {
      ...prev,
      won: true,
      liveWin: nextLiveWin,
    };
  } else if (won && prevWon) {
    const prevAttempt = sanitizeDailyBestAttempt(prev.bestAttempt, prev);
    const cmp = compareDailyAttempts(incomingAttempt, prevAttempt);
    const useIncoming = cmp > 0 || (cmp === 0 && !prevAttempt.moveStrip && Boolean(incomingAttempt.moveStrip));
    const chosen = useIncoming ? incomingAttempt : prevAttempt;
    nextEntry = {
      won: true,
      liveWin: nextLiveWin,
      moveStrip: chosen.moveStrip,
      ...(chosen.stageMoves ? { stageMoves: chosen.stageMoves } : {}),
      moves: chosen.moves,
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      peakContextK: chosen.peakContextK,
      tornadoCount: chosen.tornadoCount,
      repoHealth: chosen.repoHealth,
      bestScore: chosen.score,
      bestRank: chosen.rank,
      bestAttempt: chosen,
    };
  } else if (won) {
    nextEntry = {
      won: true,
      liveWin: nextLiveWin,
      moveStrip: incomingAttempt.moveStrip,
      ...(incomingAttempt.stageMoves ? { stageMoves: incomingAttempt.stageMoves } : {}),
      moves: incomingAttempt.moves,
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      peakContextK: incomingAttempt.peakContextK,
      tornadoCount: incomingAttempt.tornadoCount,
      repoHealth: incomingAttempt.repoHealth,
      bestScore: incomingAttempt.score,
      bestRank: incomingAttempt.rank,
      bestAttempt: incomingAttempt,
    };
  } else {
    nextEntry = {
      won: false,
      liveWin: false,
      moveStrip: incomingStrip,
      ...(incomingStageMoves ? { stageMoves: incomingStageMoves } : {}),
      moves: incomingMoves,
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      peakContextK: incomingPeak,
      tornadoCount: incomingTornado,
      repoHealth: incomingHp,
      bestScore: Math.max(prev ? Math.max(0, Math.round(toSafeStatNum(prev.bestScore))) : 0, incomingScore),
      bestRank: '',
    };
  }

  const mergedDates = {
    ...base.playedDates,
    [canonicalDate]: nextEntry,
  };
  return recomputeDailyStats(mergedDates, normToday);
}

/**
 * Build the deterministic 2-stage mission queue for a Daily Grill date.
 */
export function buildDailyQueue(dateStr, tierCfg) {
  const info = getDailyInfo(dateStr);
  const mod = info.modifier;
  const rand = makeDeterministicRand(info.seed, 809);

  const queue = info.stagePreview.map((preview, idx) => {
    const slot = archetypeToDailySlot(preview.archetype, idx);
    const scenario = SCENARIO_POOL.find((sc) => sc.id === preview.scenarioId) || SCENARIO_POOL[0];
    const mission = buildScenarioStage(slot, scenario, tierCfg, rand, {
      campaignRunCount: 0, // Clean deterministic base without random extra complications on top of daily modifier
      variedEnv: false,
      jitter: 0,
    });

    mission.dailyModifierId = mod.id;
    mission.dailyStageIndex = idx;

    // Apply Daily Modifier cleanly (zero hidden +h gifts or start trims)
    if (mod.id === 'friday_95k') {
      const currentK = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      if (currentK < 104) {
        const diff = 104 - currentK;
        mission.startStack.push({
          id: `daily-104k-${idx + 1}`,
          kind: 'task',
          msgKey: 'stack_daily_friday_95k',
          tokensK: diff,
          noise: false,
          jargon: false,
          ephemeral: true,
          compacted: false,
          clarified: false,
        });
      }
      mission.startTokens = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
    } else if (mod.id === 'denis_mud') {
      if (!mission.mudDebt && !mission.offRepo) {
        mission.mudDebt = true;
        mission.archRefactored = false;
        mission.archCleaned = false;
      }
    } else if (mod.id === 'no_compact') {
      const currentK = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      if (currentK < 85) {
        mission.startStack.push({
          id: `daily-nocompact-${idx + 1}`,
          kind: 'task',
          msgKey: 'stack_daily_no_compact',
          tokensK: 12,
          noise: false,
          jargon: false,
          ephemeral: true,
          compacted: false,
          clarified: false,
        });
      }
      mission.startTokens = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
    } else if (mod.id === 'single_implement') {
      // Disables /implement-spec; prototype_and_risk_zone has a 3h prototype detour + serial slices
      // and can still hit mid-stage scope_creep / review rework, so scope to 2 slices +2h breathing room.
      if (preview.archetype === 'prototype_and_risk_zone') {
        mission.ticketsTotal = 2;
        mission.ticketsRemaining = 2;
        mission.hoursBudget += 2;
      }
    } else if (mod.id === 'jargon_storm') {
      if (!mission.jargonFog && !mission.offRepo) {
        const currentK = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
        const addK = Math.min(12, Math.max(6, 128 - currentK));
        mission.jargonFog = true;
        mission.jargonCleared = false;
        mission.startStack.push({
          id: `daily-jargon-${idx + 1}`,
          kind: 'jargon',
          msgKey: 'stack_daily_jargon_storm',
          tokensK: addK,
          noise: true,
          jargon: true,
          ephemeral: true,
          compacted: false,
          clarified: false,
        });
        mission.startTokens = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      }
    } else if (mod.id === 'tight_clock') {
      const cut = mission.hoursBudget >= 9 ? 2 : 1;
      mission.hoursBudget = Math.max(5, mission.hoursBudget - cut);
    } else if (mod.id === 'narrow_smart') {
      mission.smartZoneOverride = 80;
    } else if (mod.id === 'strict_review') {
      mission.strictReview = true;
    } else if (mod.id === 'heavy_logs') {
      const currentK = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      const addK = Math.min(24, Math.max(18, 136 - currentK));
      mission.startStack.push({
        id: `daily-heavy-logs-${idx + 1}`,
        kind: 'logs',
        msgKey: 'stack_daily_heavy_logs',
        tokensK: addK,
        noise: true,
        jargon: false,
        ephemeral: true,
        compacted: false,
        clarified: false,
      });
      mission.startTokens = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
    } else if (mod.id === 'clear_tax') {
      mission.clearTax = true;
      if (mission.hoursBudget >= 10) {
        mission.hoursBudget = Math.max(6, mission.hoursBudget - 1);
      }
    } else if (mod.id === 'no_subagent') {
      const currentK = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      if (currentK < 88) {
        mission.startStack.push({
          id: `daily-nosubagent-${idx + 1}`,
          kind: 'task',
          msgKey: 'stack_daily_no_subagent',
          tokensK: 10,
          noise: false,
          jargon: false,
          ephemeral: true,
          compacted: false,
          clarified: false,
        });
        mission.startTokens = mission.startStack.reduce((s, b) => s + b.tokensK, 0);
      }
    }

    mission.turnBudget = mission.hoursBudget;
    return mission;
  });

  return { info, queue };
}

export const DAILY_ROTATION = Object.freeze([
  'friday_95k',
  'denis_mud',
  'narrow_smart',
  'single_implement',
  'no_compact',
  'strict_review',
  'jargon_storm',
  'tight_clock',
  'heavy_logs',
  'clear_tax',
  'no_subagent',
]);

export function stripDailyModifierForState(mod) {
  if (!mod || !mod.id) return null;
  return { id: mod.id };
}

export function localizeDailyModifier(mod, loc = DEFAULT_LOCALE) {
  if (!mod) return null;
  const resolvedLoc = ensureLocale(loc);
  const id = mod.id;
  if (!id) return cloneData(mod);
  const titleEntry = getLocaleEntry(resolvedLoc, `dailyMod_${id}_title`);
  const descEntry = getLocaleEntry(resolvedLoc, `dailyMod_${id}_desc`);
  const culpritEntry = getLocaleEntry(resolvedLoc, `dailyMod_${id}_culprit`);
  return {
    id,
    title: typeof titleEntry === 'string' ? titleEntry : (mod.title || ''),
    desc: typeof descEntry === 'string' ? descEntry : (mod.desc || ''),
    culprit: typeof culpritEntry === 'string' ? culpritEntry : (mod.culprit || ''),
  };
}

function inferDailyStatus(S) {
  if (!S || typeof S !== 'object') return 'playing';
  if (typeof S.status === 'string') return S.status;
  if ((S.stagesCleared || 0) >= (S.totalStages || 2)) return 'won';
  if ((S.repoHealth ?? 100) <= 0) return 'lost';
  if ((S.hoursLeft ?? 1) <= 0 && !(S.mission && (S.mission.retroWindow || S.mission.pendingReviewChoice || S.mission.pendingGlossaryChoice || S.mission.pendingWayfinderChoice))) {
    return 'lost';
  }
  return 'playing';
}

export function formatDailyMoveLines(S, statusFn = null) {
  const toEmoji = (c) => (c === 'red' ? '🔴' : (c === 'yellow' ? '🟡' : '🟢'));
  const st = typeof statusFn === 'function' ? statusFn(S) : inferDailyStatus(S);
  const stagesCleared = Math.max(0, Number(S && (S.stagesCleared ?? (S.daily && S.daily.stagesCleared))) || 0);
  const endEmoji = st === 'won' ? '✅' : (st === 'lost' ? '❌' : '⏳');
  const stageMovesRaw = sanitizeDailyStageMoves(S && S.daily && S.daily.stageMoves);

  let s1;
  let s2 = [];
  let hasStage2;

  if (stageMovesRaw) {
    s1 = stageMovesRaw[0];
    s2 = stageMovesRaw[1];
    hasStage2 = stagesCleared >= 1 || s2.length > 0;
  } else {
    const hist = Array.isArray(S && S.moveHistory) ? S.moveHistory : [];
    if ((stagesCleared >= 2 || st === 'won') && hist.length >= 2) {
      const mid = Math.ceil(hist.length / 2);
      s1 = hist.slice(0, mid);
      s2 = hist.slice(mid);
      hasStage2 = true;
    } else if (stagesCleared >= 1 && hist.length > 1) {
      const mid = Math.ceil(hist.length / 2);
      s1 = hist.slice(0, mid);
      s2 = hist.slice(mid);
      hasStage2 = true;
    } else {
      s1 = hist;
      hasStage2 = stagesCleared >= 1;
    }
  }

  const s1End = stagesCleared >= 1 ? '✅' : endEmoji;
  const line1 = `1/2 ${s1.map(toEmoji).join('')}${s1End}`;
  if (!hasStage2) return [line1];
  const s2End = st === 'won' || stagesCleared >= 2 ? '✅' : endEmoji;
  const line2 = `2/2 ${s2.map(toEmoji).join('')}${s2End}`;
  return [line1, line2];
}

export function formatDailyMoveStrip(S, statusFn = null) {
  return formatDailyMoveLines(S, statusFn).join('\n');
}

/**
 * Reconstruct a deterministic shareable Daily Grill snapshot (compatible with buildDailyShareText,
 * buildDuelUrl, buildDuelShareText, and buildReleasePassData) from a persisted playedDates entry.
 */
export function buildSavedDailyShareState(dateStr, entry, locale = DEFAULT_LOCALE) {
  const canonicalDate = parseStrictDailyDate(dateStr);
  if (!canonicalDate || !entry || typeof entry !== 'object' || !entry.won) return null;
  const loc = ensureLocale(locale);
  const info = getDailyInfo(canonicalDate, loc);
  const src = sanitizeDailyBestAttempt(entry.bestAttempt, entry);
  const stageMoves = src.stageMoves || null;
  const flatMoves = stageMoves ? [...stageMoves[0], ...stageMoves[1]] : [];
  const score = src.score;
  const rank = src.rank || 'A';
  const repoHealth = src.repoHealth;
  const peakContextK = src.peakContextK;
  const tornadoCount = src.tornadoCount;
  const moves = Math.max(flatMoves.length, src.moves);
  const snapshot = {
    locale: loc,
    status: 'won',
    seed: info.seed,
    turn: moves,
    score,
    repoHealth,
    peakTokens: peakContextK,
    stagesCleared: 2,
    totalStages: 2,
    moveHistory: flatMoves,
    trail: { tornadoHits: tornadoCount },
    rank: { rank, score },
    resources: { repoHealth },
    campaign: { score, epilogue: null },
    daily: {
      active: true,
      dateStr: canonicalDate,
      dayNumber: info.dayNumber,
      modifier: info.modifier,
      stagesCleared: 2,
      totalStages: 2,
      peakContextK,
      tornadoCount,
      moves,
      ...(stageMoves ? { stageMoves } : {}),
      moveStrip: '',
    },
  };
  snapshot.daily.moveStrip = stageMoves
    ? formatDailyMoveStrip(snapshot, () => 'won')
    : (src.moveStrip && src.moveStrip.trim()
      ? src.moveStrip.trim()
      : '1/2 🟢✅\n2/2 🟢✅');
  return snapshot;
}

/**
 * Spoiler-free share card for Daily Grill (localized date + 2-stage Wordle lines + score + rank + duel link).
 */
export function buildDailyShareText(S, shareUrl = '', locale = DEFAULT_LOCALE, statusFn = null) {
  const loc = ensureLocale(locale);
  const d = (S && S.daily) || { dayNumber: 1, dateStr: '2026-12-08', modifier: null };
  const localizedMod = d.modifier ? localizeDailyModifier(d.modifier, loc) : null;
  const modTitle = (localizedMod && localizedMod.title) || i18nT(loc, 'daily_share_fallback_mod');
  const hasExplicitStageMoves = Boolean(sanitizeDailyStageMoves(d.stageMoves));
  const hasRawHistory = Array.isArray(S && S.moveHistory) && S.moveHistory.length > 0;
  const strip = (hasExplicitStageMoves || hasRawHistory)
    ? formatDailyMoveLines(S, statusFn).join('\n')
    : (typeof d.moveStrip === 'string' && d.moveStrip.trim()
      ? d.moveStrip.trim()
      : formatDailyMoveLines(S, statusFn).join('\n'));
  const peak = Math.round((S && (S.peakTokens ?? d.peakContextK ?? S.contextK)) || 0);
  const tornados = Math.round((S && S.trail && S.trail.tornadoHits) ?? d.tornadoCount ?? 0);
  const health = Math.round((S && (S.repoHealth ?? (S.resources && S.resources.repoHealth))) ?? 100);
  const rk = S && S.rank && typeof S.rank.rank === 'string' && !S.mission
    ? S.rank
    : (S ? computeRank(S, loc) : { rank: 'A', score: 0 });
  const score = Math.round(Number(rk && rk.score) || 0);
  const rank = (rk && rk.rank) || 'A';
  const localizedDate = d.dateStr ? formatDate(loc, d.dateStr) : '';
  const line1 = i18nT(loc, 'daily_share_line1', { dayNumber: d.dayNumber, dateStr: localizedDate, modTitle, score, rank });
  const line2 = i18nT(loc, 'daily_share_line2', { strip, peak, tornados, health });
  const line3 = shareUrl
    ? i18nT(loc, 'daily_share_line3_url', { shareUrl })
    : i18nT(loc, 'daily_share_line3_plain');
  return `${line1}\n${line2}\n${line3}`;
}

export default {
  DAILY_MODIFIERS,
  DAILY_ROTATION,
  parseStrictDailyDate,
  normalizeDailyDate,
  getDailyDayNumber,
  dateToDailySeed,
  getDailyInfo,
  buildDailyArchiveEntries,
  compareDailyAttempts,
  recomputeDailyStats,
  applyDailyOutcome,
  buildDailyQueue,
  stripDailyModifierForState,
  localizeDailyModifier,
  formatDailyMoveLines,
  formatDailyMoveStrip,
  buildSavedDailyShareState,
  buildDailyShareText,
};
