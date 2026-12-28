// Zero-DOM Cross-Language Duels domain module for Skill Grill (?challenge=<b64>).
// Handles compact v3 payload encoding/decoding, URL parsing, banner data, share text, and tie-breaker verdicts.

import { DEFAULT_LOCALE, ensureLocale, t as i18nT } from './i18n/index.js';
import { formatUnit } from './i18n/plural.js';
import { computeRank } from './domain-core.js';
import { EPILOGUE_ARCHETYPES, PERSONAS } from './scenarios.js';
import { DAILY_MODIFIERS, getDailyInfo, localizeDailyModifier, parseStrictDailyDate } from './daily.js';
import { isFreeRunVictoryLocked } from './run.js';

function inferDuelStatus(S) {
  if (!S || typeof S !== 'object') return 'playing';
  if (S.run && S.run.active) {
    if (S.run.phase === 'finished') return 'won';
    if (S.repoHealth <= 0) return 'lost';
    if (
      S.run.phase === 'stage'
      && S.hoursLeft <= 0
      && !(S.mission && (
        S.mission.retroWindow
        || S.mission.pendingReviewChoice
        || S.mission.pendingGlossaryChoice
        || S.mission.pendingWayfinderChoice
      ))
    ) {
      return 'lost';
    }
    return 'playing';
  }
  if ((S.stagesCleared || 0) >= (S.totalStages || 2)) return 'won';
  if ((S.repoHealth ?? 100) <= 0) return 'lost';
  if (
    S.hoursLeft <= 0
    && !(S.mission && (
      S.mission.retroWindow
      || S.mission.pendingReviewChoice
      || S.mission.pendingGlossaryChoice
      || S.mission.pendingWayfinderChoice
    ))
  ) {
    return 'lost';
  }
  return 'playing';
}

function resolveDuelView(stateOrView, loc, opts = {}) {
  if (!stateOrView || typeof stateOrView !== 'object') return null;
  if (typeof opts.resolveView === 'function') {
    return opts.resolveView(stateOrView, loc);
  }
  if (stateOrView.resources && stateOrView.campaign) {
    return {
      ...stateOrView,
      locale: loc,
      daily: stateOrView.daily
        ? {
            ...stateOrView.daily,
            modifier: stateOrView.daily.modifier ? localizeDailyModifier(stateOrView.daily.modifier, loc) : null,
          }
        : stateOrView.daily,
    };
  }
  const rankFn = typeof opts.computeRank === 'function' ? opts.computeRank : computeRank;
  const runVictoryLocked = isFreeRunVictoryLocked(stateOrView);
  const runOvertimeStopped = Boolean(stateOrView.run && stateOrView.run.active && stateOrView.run.overtimeStopped);
  return {
    locale: loc,
    status: typeof stateOrView.status === 'string' ? stateOrView.status : inferDuelStatus(stateOrView),
    seed: stateOrView.seed,
    turn: stateOrView.turn,
    persona: stateOrView.persona || null,
    rank: rankFn(stateOrView, loc),
    resources: {
      repoHealth: stateOrView.repoHealth ?? 100,
    },
    campaign: {
      score: stateOrView.score ?? 0,
      epilogue: stateOrView.epilogue || null,
    },
    run: stateOrView.run
      ? {
          ...stateOrView.run,
          seed: stateOrView.run.seed ?? stateOrView.seed,
          bossDefeated: runVictoryLocked,
          victoryLocked: runVictoryLocked,
          overtimeStopped: runOvertimeStopped,
        }
      : stateOrView.run,
    daily: stateOrView.daily
      ? {
          ...stateOrView.daily,
          stagesCleared: stateOrView.stagesCleared ?? stateOrView.daily.stagesCleared ?? 0,
          moves: Number(stateOrView.turn ?? stateOrView.daily.moves ?? (Array.isArray(stateOrView.moveHistory) ? stateOrView.moveHistory.length : 0)),
          modifier: stateOrView.daily.modifier ? localizeDailyModifier(stateOrView.daily.modifier, loc) : null,
        }
      : stateOrView.daily,
  };
}

export const DUEL_PAYLOAD_VERSION = 3;
export const DUEL_RULESET_VERSION = 2;
export const MAX_DUEL_PAYLOAD_CHARS = 1024;

const MAX_DUEL_SCORE = 100000;
const MAX_DUEL_HP = 100;
const MAX_DUEL_MOVES = 1000;
const MAX_DUEL_DAYS = 365;
const MAX_DUEL_SEED = 0xffffffff;
const MIN_DUEL_DATE = '2026-01-01';
const MAX_DUEL_DATE = '2099-12-31';

const COMPACT_DATE_RE = /^(\d{4})(\d{2})(\d{2})$/;
const VALID_DUEL_RANKS = new Set(['S', 'A', 'B', 'C']);
const VALID_DAILY_MODIFIER_IDS = new Set(DAILY_MODIFIERS.map((m) => m.id));

function parseBoundedInt(val, min, max, { optional = false, fallback = 0 } = {}) {
  if (val === undefined) return optional ? fallback : null;
  if (typeof val !== 'number' || !Number.isSafeInteger(val)) return null;
  if (val < min || val > max) return null;
  return val === 0 ? 0 : val;
}

function toBase64Url(str) {
  try {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

function fromBase64Url(raw) {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > MAX_DUEL_PAYLOAD_CHARS) return '';
    const cleaned = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    if (
      !cleaned
      || /[^A-Za-z0-9+/=]/.test(cleaned)
      || cleaned.length % 4 === 1
      || /=[^=]/.test(cleaned)
      || /={3}/.test(cleaned)
    ) {
      return '';
    }
    const padLen = (4 - (cleaned.length % 4)) % 4;
    const padded = cleaned + '='.repeat(padLen);
    const bin = atob(padded);
    if (bin.length > MAX_DUEL_PAYLOAD_CHARS) return '';
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

export function sanitizeDuelNickname(val) {
  if (typeof val !== 'string') return '';
  const cleaned = val
    .replace(/[\r\n\t<>]/g, ' ')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(cleaned).slice(0, 24).join('').trim();
}

function sanitizeDuelRank(val) {
  if (typeof val !== 'string') return '';
  const norm = val.trim().toUpperCase();
  return VALID_DUEL_RANKS.has(norm) ? norm : '';
}

function sanitizeDuelArchetypeId(val) {
  if (typeof val !== 'string' || !val) return '';
  if (Array.isArray(EPILOGUE_ARCHETYPES)) {
    return EPILOGUE_ARCHETYPES.some((a) => a.id === val) ? val : '';
  }
  return Object.prototype.hasOwnProperty.call(EPILOGUE_ARCHETYPES, val) ? val : '';
}

function sanitizeDuelModifierId(val, normDate) {
  if (val === undefined) {
    const info = normDate ? getDailyInfo(normDate) : null;
    return (info && info.modifier && info.modifier.id) || DAILY_MODIFIERS[0].id;
  }
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return VALID_DAILY_MODIFIER_IDS.has(trimmed) ? trimmed : null;
}

function parseCompactDailyDate(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const m = trimmed.match(COMPACT_DATE_RE);
  const iso = m ? parseStrictDailyDate(`${m[1]}-${m[2]}-${m[3]}`) : parseStrictDailyDate(trimmed);
  if (!iso || iso < MIN_DUEL_DATE || iso > MAX_DUEL_DATE) return null;
  return iso;
}

function normalizeDuelObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  if (obj.v !== DUEL_PAYLOAD_VERSION) return null;
  if (obj.ruleset !== DUEL_RULESET_VERSION) return null;
  if (obj.nickname !== undefined && typeof obj.nickname !== 'string') return null;
  const nickname = sanitizeDuelNickname(obj.nickname);
  const archetypeId = sanitizeDuelArchetypeId(obj.archetypeId);
  const rank = sanitizeDuelRank(obj.rank);
  if (!rank) return null;

  if (obj.mode === 'daily') {
    const normDate = parseCompactDailyDate(obj.date);
    if (!normDate) return null;
    const info = getDailyInfo(normDate);
    if (obj.modifierId !== undefined) {
      const checkedMod = sanitizeDuelModifierId(obj.modifierId, normDate);
      if (!checkedMod) return null;
    }
    const score = parseBoundedInt(obj.score, 0, MAX_DUEL_SCORE);
    const hp = parseBoundedInt(obj.hp, 0, MAX_DUEL_HP);
    const moves = parseBoundedInt(obj.moves, 0, MAX_DUEL_MOVES, { optional: true, fallback: 0 });
    if (score === null || hp === null || moves === null) {
      return null;
    }
    const out = {
      v: DUEL_PAYLOAD_VERSION,
      ruleset: DUEL_RULESET_VERSION,
      mode: 'daily',
      date: normDate,
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      score,
      rank,
      hp,
      moves,
    };
    if (nickname) out.nickname = nickname;
    if (archetypeId) out.archetypeId = archetypeId;
    return out;
  }

  if (obj.mode === 'run') {
    const seedNum = parseBoundedInt(obj.seed, 1, MAX_DUEL_SEED);
    if (seedNum === null) return null;
    const pid = obj.personaId === undefined ? 'default' : obj.personaId;
    if (typeof pid !== 'string' || !PERSONAS.some((p) => p.id === pid)) return null;
    const days = parseBoundedInt(obj.days, 0, MAX_DUEL_DAYS);
    const score = parseBoundedInt(obj.score, 0, MAX_DUEL_SCORE);
    const hp = parseBoundedInt(obj.hp, 0, MAX_DUEL_HP);
    if (days === null || score === null || hp === null) return null;
    const out = {
      v: DUEL_PAYLOAD_VERSION,
      ruleset: DUEL_RULESET_VERSION,
      mode: 'run',
      seed: seedNum,
      personaId: pid,
      days,
      score,
      rank,
      hp,
    };
    if (nickname) out.nickname = nickname;
    if (archetypeId) out.archetypeId = archetypeId;
    return out;
  }

  return null;
}

function packV3Tuple(normalized) {
  const nick = normalized.nickname || '';
  const arch = normalized.archetypeId || '';
  let tuple;
  if (normalized.mode === 'daily') {
    const compactDate = normalized.date.replace(/-/g, '');
    tuple = [
      DUEL_PAYLOAD_VERSION,
      DUEL_RULESET_VERSION,
      'd',
      compactDate,
      normalized.score,
      normalized.rank,
      normalized.hp,
      normalized.moves,
    ];
  } else {
    tuple = [
      DUEL_PAYLOAD_VERSION,
      DUEL_RULESET_VERSION,
      'r',
      normalized.seed,
      normalized.personaId,
      normalized.days,
      normalized.score,
      normalized.rank,
      normalized.hp,
    ];
  }
  if (arch) {
    tuple.push(nick, arch);
  } else if (nick) {
    tuple.push(nick);
  }
  return tuple;
}

function unpackV3Tuple(arr) {
  if (!Array.isArray(arr)) return null;
  if (arr[0] !== DUEL_PAYLOAD_VERSION || arr[1] !== DUEL_RULESET_VERSION) return null;
  const tag = arr[2];
  if (tag === 'd') {
    if (arr.length < 8 || arr.length > 10) return null;
    if (typeof arr[3] !== 'string' || !COMPACT_DATE_RE.test(arr[3])) return null;
    if (arr.length >= 9 && typeof arr[8] !== 'string') return null;
    if (arr.length === 10 && typeof arr[9] !== 'string') return null;
    return normalizeDuelObject({
      v: arr[0],
      ruleset: arr[1],
      mode: 'daily',
      date: arr[3],
      score: arr[4],
      rank: arr[5],
      hp: arr[6],
      moves: arr[7],
      nickname: arr.length >= 9 ? arr[8] : undefined,
      archetypeId: arr.length === 10 ? arr[9] : undefined,
    });
  }
  if (tag === 'r') {
    if (arr.length < 9 || arr.length > 11) return null;
    if (arr.length >= 10 && typeof arr[9] !== 'string') return null;
    if (arr.length === 11 && typeof arr[10] !== 'string') return null;
    return normalizeDuelObject({
      v: arr[0],
      ruleset: arr[1],
      mode: 'run',
      seed: arr[3],
      personaId: arr[4],
      days: arr[5],
      score: arr[6],
      rank: arr[7],
      hp: arr[8],
      nickname: arr.length >= 10 ? arr[9] : undefined,
      archetypeId: arr.length === 11 ? arr[10] : undefined,
    });
  }
  return null;
}

/**
 * Create a language-agnostic v2 duel payload from game state S or ViewModel.
 */
function getRunClosedSnapshot(stateOrView) {
  const run = stateOrView && stateOrView.run;
  if (!run || !run.active || !run.lastClosedSnapshot) return null;
  const snap = run.lastClosedSnapshot;
  const completedCount = Array.isArray(run.completedNodes) ? run.completedNodes.length : 0;
  if (snap.days !== completedCount) return null;
  const st = typeof stateOrView.status === 'string' ? stateOrView.status : inferDuelStatus(stateOrView);
  const stoppedOrClosed = st === 'won'
    || st === 'lost'
    || run.phase === 'finished'
    || run.phase === 'overtime_choice'
    || Boolean(run.overtimeStopped);
  if (!stoppedOrClosed) return null;
  return snap;
}

export function createDuelPayload(stateOrView, opts = {}) {
  if (!stateOrView || typeof stateOrView !== 'object') return null;
  const isDaily = Boolean(stateOrView.daily && stateOrView.daily.active);
  const isRun = Boolean(!isDaily && stateOrView.run && stateOrView.run.active);
  if (!isDaily && !isRun) return null;

  const st = typeof stateOrView.status === 'string' ? stateOrView.status : inferDuelStatus(stateOrView);
  const runVictoryLocked = isRun && (
    isFreeRunVictoryLocked(stateOrView)
    || Boolean(stateOrView.run.victoryLocked || stateOrView.run.overtimeStopped || stateOrView.run.bossDefeated)
  );
  if (st === 'lost' && !runVictoryLocked) return null;

  const isRawState = Boolean(stateOrView.mission && !stateOrView.resources);
  const rankFn = typeof opts.computeRank === 'function' ? opts.computeRank : computeRank;
  const closedSnap = isRun ? getRunClosedSnapshot(stateOrView) : null;
  const rankObj = isRawState
    ? rankFn(stateOrView, 'en')
    : (stateOrView.rank && typeof stateOrView.rank === 'object' ? stateOrView.rank : rankFn(stateOrView, 'en'));
  const rawScore = Number(
    (closedSnap && closedSnap.score)
    ?? (rankObj && rankObj.score)
    ?? (stateOrView.campaign && stateOrView.campaign.score)
    ?? stateOrView.score
    ?? 0,
  );
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(MAX_DUEL_SCORE, Math.round(rawScore))) : 0;
  const rank = sanitizeDuelRank((closedSnap && closedSnap.rank) || (rankObj && rankObj.rank));
  if (!rank) return null;
  const rawHp = Number(
    (closedSnap && closedSnap.repoHealth)
    ?? (stateOrView.resources && stateOrView.resources.repoHealth)
    ?? stateOrView.repoHealth
    ?? 100,
  );
  const hp = Number.isFinite(rawHp) ? Math.max(0, Math.min(MAX_DUEL_HP, Math.round(rawHp))) : 0;
  const epilogueId = (stateOrView.campaign && stateOrView.campaign.epilogue && stateOrView.campaign.epilogue.id)
    || (stateOrView.epilogue && stateOrView.epilogue.id)
    || '';
  const archetypeId = sanitizeDuelArchetypeId(opts.archetypeId !== undefined ? opts.archetypeId : epilogueId);
  const nickname = sanitizeDuelNickname(opts.nickname);

  if (isDaily) {
    const rawModId = stateOrView.daily.modifier && stateOrView.daily.modifier.id;
    const rawMoves = Number(opts.moves !== undefined
      ? opts.moves
      : (stateOrView.turn ?? (stateOrView.daily && stateOrView.daily.moves) ?? 0));
    const moves = Number.isFinite(rawMoves) ? Math.max(0, Math.min(MAX_DUEL_MOVES, Math.round(rawMoves))) : 0;
    return normalizeDuelObject({
      v: DUEL_PAYLOAD_VERSION,
      ruleset: DUEL_RULESET_VERSION,
      mode: 'daily',
      date: stateOrView.daily.dateStr,
      dayNumber: stateOrView.daily.dayNumber,
      modifierId: rawModId,
      score,
      rank,
      hp,
      moves,
      nickname,
      archetypeId,
    });
  }

  return normalizeDuelObject({
    v: DUEL_PAYLOAD_VERSION,
    ruleset: DUEL_RULESET_VERSION,
    mode: 'run',
    seed: stateOrView.run.seed ?? stateOrView.seed,
    personaId: (stateOrView.persona && stateOrView.persona.id) || 'default',
    days: closedSnap ? closedSnap.days : (Array.isArray(stateOrView.run.completedNodes) ? stateOrView.run.completedNodes.length : 0),
    score,
    rank,
    hp,
    nickname,
    archetypeId,
  });
}

export function encodeDuelPayload(payloadOrState, opts = {}) {
  if (!payloadOrState || typeof payloadOrState !== 'object') return '';
  const isStateOrView = Boolean(
    payloadOrState.mission
    || payloadOrState.resources
    || (payloadOrState.run && typeof payloadOrState.run === 'object')
    || (payloadOrState.daily && typeof payloadOrState.daily === 'object'),
  );
  const isPayloadShape = !isStateOrView && (payloadOrState.mode === 'daily' || payloadOrState.mode === 'run');
  const normalized = isPayloadShape
    ? normalizeDuelObject({
      v: DUEL_PAYLOAD_VERSION,
      ruleset: DUEL_RULESET_VERSION,
      ...payloadOrState,
      ...(opts.nickname !== undefined ? { nickname: opts.nickname } : {}),
    })
    : createDuelPayload(payloadOrState, opts);
  if (!normalized) return '';
  return toBase64Url(JSON.stringify(packV3Tuple(normalized)));
}

export function decodeDuelPayload(raw) {
  const json = fromBase64Url(raw);
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    return unpackV3Tuple(parsed);
  } catch {
    return null;
  }
}

/**
 * Parse canonical compact v3 duel payload from a URL or query string (?challenge=<b64>).
 */
export function parseDuelFromSearch(searchOrUrl) {
  if (!searchOrUrl || typeof searchOrUrl !== 'string') return null;
  try {
    let queryStr = searchOrUrl;
    if (/^https?:\/\//i.test(searchOrUrl)) {
      queryStr = new URL(searchOrUrl).search;
    } else {
      const hashIdx = queryStr.indexOf('#');
      if (hashIdx >= 0) queryStr = queryStr.slice(0, hashIdx);
      const qIdx = queryStr.indexOf('?');
      if (qIdx >= 0) queryStr = queryStr.slice(qIdx + 1);
    }
    const params = new URLSearchParams(queryStr);
    const raw = params.get('challenge');
    return decodeDuelPayload(raw);
  } catch {
    return null;
  }
}

export function buildDuelUrl(stateOrView, baseUrl = '', opts = {}) {
  const base = String(baseUrl || '');
  const payload = createDuelPayload(stateOrView, opts);
  if (!payload) return base;
  const b64 = encodeDuelPayload(payload);
  return b64 ? `${base}?challenge=${b64}` : base;
}

export function isDuelMatchingView(duel, stateOrView) {
  if (!duel || !stateOrView) return false;
  if (duel.ruleset !== undefined && Number(duel.ruleset) !== DUEL_RULESET_VERSION) return false;
  if (duel.mode === 'daily') {
    if (!stateOrView.daily || !stateOrView.daily.active) return false;
    const normDate = parseStrictDailyDate(duel.date);
    if (!normDate || stateOrView.daily.dateStr !== normDate) return false;
    const viewModId = stateOrView.daily.modifier && stateOrView.daily.modifier.id;
    const duelModId = duel.modifierId || '';
    if (duelModId && viewModId && duelModId !== viewModId) return false;
    return true;
  }
  if (duel.mode === 'run') {
    const viewPersonaId = (stateOrView.persona && stateOrView.persona.id) || 'default';
    const seedVal = stateOrView.run ? (stateOrView.run.seed ?? stateOrView.seed) : stateOrView.seed;
    return Boolean(
      stateOrView.run
      && stateOrView.run.active
      && Number(seedVal) === Number(duel.seed)
      && viewPersonaId === (duel.personaId || 'default'),
    );
  }
  return false;
}

export function buildDuelBannerData(duel, stateOrView, locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  const view = resolveDuelView(stateOrView, loc, opts);
  if (!duel || !view || !isDuelMatchingView(duel, view)) {
    return {
      visible: false,
      validFinish: false,
      locale: loc,
      mode: duel ? duel.mode : null,
      title: '',
      targetText: '',
      fullText: '',
      personaName: '',
      modifierTitle: '',
      archetypeTitle: '',
      nickname: '',
      guestStreakNote: '',
    };
  }

  const nickname = sanitizeDuelNickname(duel.nickname);
  const title = nickname
    ? i18nT(loc, 'duelBannerTitleFrom', { name: nickname })
    : i18nT(loc, 'duelBannerTitle');
  const archetypeTitle = duel.archetypeId
    ? i18nT(loc, `epilogue_${duel.archetypeId}_title`)
    : '';

  if (duel.mode === 'daily') {
    const modId = sanitizeDuelModifierId(duel.modifierId, duel.date) || DAILY_MODIFIERS[0].id;
    const modObj = DAILY_MODIFIERS.find((m) => m.id === modId) || DAILY_MODIFIERS[0];
    const localizedMod = localizeDailyModifier(modObj, loc);
    const modifierTitle = (localizedMod && localizedMod.title) || i18nT(loc, 'daily_share_fallback_mod');
    const targetText = i18nT(loc, 'duelBannerDaily', {
      n: duel.dayNumber || (view.daily && view.daily.dayNumber) || 1,
      mod: modifierTitle,
      score: duel.score,
      rank: duel.rank || 'A',
      hp: duel.hp,
    });
    const sThreshold = Number(view.rank && view.rank.breakdown && view.rank.breakdown.sThreshold) || 520;
    const currentScore = Math.round(Number((view.rank && view.rank.score) ?? (view.campaign && view.campaign.score) ?? 0));
    const sGoalText = i18nT(loc, 'duelGoalSRank', { current: currentScore, threshold: sThreshold });
    const duelGoalText = i18nT(loc, 'duelGoalBeatDaily', { score: duel.score, rank: duel.rank || 'A', hp: duel.hp });
    return {
      visible: true,
      locale: loc,
      mode: 'daily',
      title,
      targetText,
      fullText: `${title} ${targetText}`,
      goals: {
        sThreshold,
        currentScore,
        targetScore: duel.score,
        targetRank: duel.rank || 'A',
        sGoalText,
        duelGoalText,
      },
      personaName: '',
      modifierTitle,
      archetypeTitle,
      nickname,
      guestStreakNote: i18nT(loc, 'duelGuestDailyStreakNote'),
    };
  }

  const pObj = PERSONAS.find((p) => p.id === (duel.personaId || 'default')) || PERSONAS[0];
  const personaName = i18nT(loc, `persona_${pObj.id}_name`);
  const personaUnlocked = opts.personaUnlocked !== undefined ? Boolean(opts.personaUnlocked) : true;
  const guestNote = !personaUnlocked && pObj.id !== 'default'
    ? i18nT(loc, 'duelGuestAccess', { name: personaName })
    : (pObj.id !== 'default' ? ` · ${personaName}` : '');
  const targetText = i18nT(loc, 'duelBannerRun', {
    seed: duel.seed,
    guest: guestNote,
    days: formatUnit(loc, 'day', duel.days),
    score: duel.score,
  });
  const sThreshold = Number(view.rank && view.rank.breakdown && view.rank.breakdown.sThreshold) || 1060;
  const currentScore = Math.round(Number((view.rank && view.rank.score) ?? (view.campaign && view.campaign.score) ?? 0));
  const sGoalText = i18nT(loc, 'duelGoalSRank', { current: currentScore, threshold: sThreshold });
  const duelGoalText = i18nT(loc, 'duelGoalBeatRun', { days: formatUnit(loc, 'day', duel.days), score: duel.score });

  return {
    visible: true,
    locale: loc,
    mode: 'run',
    title,
    targetText,
    fullText: `${title} ${targetText}`,
    goals: {
      sThreshold,
      currentScore,
      targetScore: duel.score,
      targetDays: duel.days,
      targetRank: duel.rank || 'A',
      sGoalText,
      duelGoalText,
    },
    personaName,
    modifierTitle: '',
    archetypeTitle,
    nickname,
    guestStreakNote: '',
  };
}

export function buildDuelShareText(stateOrView, shareUrl = '', locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  const view = resolveDuelView(stateOrView, loc, opts) || {};
  const isRun = Boolean(view.run && view.run.active);
  const closedSnap = isRun ? getRunClosedSnapshot(view) : null;
  const myScore = Math.round((closedSnap && closedSnap.score) ?? (view.rank && view.rank.score) ?? (view.campaign && view.campaign.score) ?? 0);
  if (isRun) {
    const myDays = closedSnap ? closedSnap.days : (Array.isArray(view.run.completedNodes) ? view.run.completedNodes.length : 0);
    return i18nT(loc, 'duelShareRun', {
      seed: view.run.seed,
      days: formatUnit(loc, 'day', myDays),
      score: myScore,
      url: shareUrl || '',
    }).trim();
  }
  const modTitle = (view.daily && view.daily.modifier && view.daily.modifier.title)
    || i18nT(loc, 'daily_share_fallback_mod');
  const rawStrip = (view.daily && view.daily.moveStrip) || '';
  const strip = rawStrip.replace(/\s*\n+\s*/g, ' · ').trim();
  const shareRank = view.status === 'lost' ? '—' : ((view.rank && view.rank.rank) || 'C');
  return i18nT(loc, 'duelShareDaily', {
    n: (view.daily && view.daily.dayNumber) || (opts && opts.dayNumber) || 1,
    mod: modTitle,
    score: myScore,
    rank: shareRank,
    hp: Math.round((view.resources && view.resources.repoHealth) ?? 100),
    strip: strip ? `${strip} · ` : '',
    url: shareUrl || '',
  }).trim();
}

export function buildDuelVerdictData(duel, stateOrView, locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  const view = resolveDuelView(stateOrView, loc, opts);
  if (!duel || !view || !isDuelMatchingView(duel, view)) {
    return {
      visible: false,
      validFinish: false,
      locale: loc,
      outcome: null,
      beat: false,
      tieBreaker: null,
      myScore: 0,
      targetScore: 0,
      myDays: 0,
      targetDays: 0,
      myRank: 'C',
      targetRank: 'C',
      myHp: 0,
      targetHp: 0,
      myMoves: 0,
      targetMoves: 0,
      text: '',
      shareMessage: '',
    };
  }

  const DUEL_RANK_WEIGHT = { S: 4, A: 3, B: 2, C: 1 };
  const won = view.status === 'won';
  const isRun = Boolean(view.run && view.run.active);
  const closedSnap = isRun ? getRunClosedSnapshot(view) : null;
  const validFinish = won || Boolean(
    isRun && (view.run.victoryLocked || view.run.overtimeStopped || view.run.bossDefeated),
  );
  const myScore = Math.round((closedSnap && closedSnap.score) ?? (view.rank && view.rank.score) ?? (view.campaign && view.campaign.score) ?? 0);
  const myDays = isRun
    ? (closedSnap ? closedSnap.days : (Array.isArray(view.run.completedNodes) ? view.run.completedNodes.length : 0))
    : ((view.daily && view.daily.stagesCleared) || 0);
  const myRank = sanitizeDuelRank((closedSnap && closedSnap.rank) || (view.rank && view.rank.rank) || 'C') || 'C';
  const myHp = Math.round((closedSnap && closedSnap.repoHealth) ?? (view.resources && view.resources.repoHealth) ?? 0);
  const myMoves = Math.max(0, Math.round(Number(
    (stateOrView && typeof stateOrView.turn === 'number' ? stateOrView.turn : undefined)
    ?? (view.daily && view.daily.moves)
    ?? 0,
  ) || 0));

  const targetScore = Number(duel.score) || 0;
  const targetDays = Number(duel.days) || 0;
  const targetRank = sanitizeDuelRank(duel.rank || 'A') || 'A';
  const targetHp = Math.max(0, Math.min(100, Math.round(Number(duel.hp) || 0)));
  const targetMoves = Math.max(0, Math.round(Number(duel.moves) || 0));

  let outcome;
  let tieBreaker;
  if (!validFinish) {
    outcome = 'behind';
    tieBreaker = 'validFinish';
  } else if (isRun) {
    // Free Run ladder: validFinish -> days (higher) -> score (higher) -> rank (S>A>B>C) -> hp (higher)
    if (myDays !== targetDays) {
      outcome = myDays > targetDays ? 'beat' : 'behind';
      tieBreaker = 'days';
    } else if (myScore !== targetScore) {
      outcome = myScore > targetScore ? 'beat' : 'behind';
      tieBreaker = 'score';
    } else if ((DUEL_RANK_WEIGHT[myRank] || 0) !== (DUEL_RANK_WEIGHT[targetRank] || 0)) {
      outcome = (DUEL_RANK_WEIGHT[myRank] || 0) > (DUEL_RANK_WEIGHT[targetRank] || 0) ? 'beat' : 'behind';
      tieBreaker = 'rank';
    } else if (myHp !== targetHp) {
      outcome = myHp > targetHp ? 'beat' : 'behind';
      tieBreaker = 'hp';
    } else {
      outcome = 'draw';
      tieBreaker = null;
    }
  } else {
    // Daily Grill ladder: validFinish -> score (higher) -> rank (S>A>B>C) -> hp (higher) -> moves (fewer)
    if (myScore !== targetScore) {
      outcome = myScore > targetScore ? 'beat' : 'behind';
      tieBreaker = 'score';
    } else if ((DUEL_RANK_WEIGHT[myRank] || 0) !== (DUEL_RANK_WEIGHT[targetRank] || 0)) {
      outcome = (DUEL_RANK_WEIGHT[myRank] || 0) > (DUEL_RANK_WEIGHT[targetRank] || 0) ? 'beat' : 'behind';
      tieBreaker = 'rank';
    } else if (myHp !== targetHp) {
      outcome = myHp > targetHp ? 'beat' : 'behind';
      tieBreaker = 'hp';
    } else if (myMoves > 0 && targetMoves > 0 && myMoves !== targetMoves) {
      outcome = myMoves < targetMoves ? 'beat' : 'behind';
      tieBreaker = 'moves';
    } else {
      outcome = 'draw';
      tieBreaker = null;
    }
  }
  const beat = outcome === 'beat';

  const tieReason = tieBreaker === 'rank'
    ? i18nT(loc, 'duelVerdictTieRank', { myRank, targetRank })
    : tieBreaker === 'hp'
      ? i18nT(loc, 'duelVerdictTieHp', { myHp, targetHp })
      : tieBreaker === 'moves'
        ? i18nT(loc, 'duelVerdictTieMoves', { myMoves, targetMoves })
        : '';

  const text = isRun
    ? i18nT(
      loc,
      tieReason
        ? (outcome === 'beat' ? 'duelVerdictRunBeatTie' : 'duelVerdictRunBehindTie')
        : (outcome === 'beat'
          ? 'duelVerdictRunBeat'
          : outcome === 'draw'
            ? 'duelVerdictRunDraw'
            : 'duelVerdictRunBehind'),
      {
        myDays: formatUnit(loc, 'day', myDays),
        my: myScore,
        targetDays: formatUnit(loc, 'day', targetDays),
        target: targetScore,
        reason: tieReason,
      },
    )
    : i18nT(
      loc,
      !validFinish
        ? 'duelVerdictDailyLost'
        : tieReason
          ? (outcome === 'beat' ? 'duelVerdictBeatTie' : 'duelVerdictBehindTie')
          : (outcome === 'beat'
            ? 'duelVerdictBeat'
            : outcome === 'draw'
              ? 'duelVerdictDraw'
              : 'duelVerdictBehind'),
      { my: myScore, target: targetScore, reason: tieReason },
    );

  const sThreshold = Number((closedSnap && closedSnap.breakdown && closedSnap.breakdown.sThreshold)
    ?? (view.rank && view.rank.breakdown && view.rank.breakdown.sThreshold)
    ?? (isRun ? 1060 : 520));
  const sGoalMet = Boolean(validFinish && myRank === 'S');
  const shareUrl = opts.url || '';
  const shareMessage = buildDuelShareText(view, shareUrl, loc, { dayNumber: duel.dayNumber });

  return {
    visible: true,
    validFinish,
    locale: loc,
    outcome,
    beat,
    tieBreaker,
    myScore,
    targetScore,
    myDays,
    targetDays,
    myRank,
    targetRank,
    myHp,
    targetHp,
    myMoves,
    targetMoves,
    sThreshold,
    sGoalMet,
    text,
    shareMessage,
  };
}


export default {
  DUEL_PAYLOAD_VERSION,
  DUEL_RULESET_VERSION,
  MAX_DUEL_PAYLOAD_CHARS,
  sanitizeDuelNickname,
  createDuelPayload,
  encodeDuelPayload,
  decodeDuelPayload,
  parseDuelFromSearch,
  buildDuelUrl,
  isDuelMatchingView,
  buildDuelBannerData,
  buildDuelShareText,
  buildDuelVerdictData,
};
