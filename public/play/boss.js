// Secret Fighting-Game Boss subsystem — Dark Matt · The Rulemaker.
// Pure zero-DOM ES module: attack bag, rematch patterns, Phase 2 cooldown locks,
// Feint baiting, Super counter, localization, and JSON certificate export.

import {
  DEFAULT_LOCALE,
  ensureLocale,
  getLocaleEntry,
  t as i18nT,
} from './i18n/index.js';
import {
  SMART_ZONE_LIMIT,
  clamp,
  cloneData as clone,
  computeRank,
  makeDeterministicRand,
  nextStateRand,
  shuffleDeterministic,
} from './domain-core.js';
import {
  COMIC_STRIPS,
  PERSONAS,
} from './scenarios.js';

export const BOSS_ATTACKS = [
  { id: 'vibe_flood', phase: 1, counterId: 'boss_clear', dmg: 28 },
  { id: 'jargon_storm', phase: 1, counterId: 'boss_wait_what', dmg: 28 },
  { id: 'denis_ambush', phase: 1, counterId: 'boss_grill', dmg: 28 },
  { id: 'log_avalanche', phase: 1, counterId: 'boss_subagent', dmg: 28 },
  { id: 'oauth_curse', phase: 2, counterId: 'boss_wizard', dmg: 32 },
  { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 },
  { id: 'scope_creep', phase: 2, counterId: 'boss_grill', dmg: 32 },
  { id: 'zombie_thread', phase: 2, counterId: 'boss_clear', dmg: 32 },
  { id: 'trace_deluge', phase: 2, counterId: 'boss_subagent', dmg: 32 },
  { id: 'acronym_blizzard', phase: 2, counterId: 'boss_wait_what', dmg: 32 },
  { id: 'ci_secrets_wall', phase: 2, counterId: 'boss_wizard', dmg: 32 },
];

const BOSS_COUNTER_TAUNT_KEYS = {
  boss_clear: ['boss_taunt_counter_boss_clear_0', 'boss_taunt_counter_boss_clear_1'],
  boss_wait_what: ['boss_taunt_counter_boss_wait_what_0', 'boss_taunt_counter_boss_wait_what_1'],
  boss_grill: ['boss_taunt_counter_boss_grill_0', 'boss_taunt_counter_boss_grill_1'],
  boss_subagent: ['boss_taunt_counter_boss_subagent_0', 'boss_taunt_counter_boss_subagent_1'],
  boss_wizard: ['boss_taunt_counter_boss_wizard_0', 'boss_taunt_counter_boss_wizard_1'],
};

const BOSS_ARCHETYPE_IDS = new Set([
  'architect',
  'night_sprinter',
  'adrenaline_firefighter',
  'king_of_duct_tape',
]);

const BOSS_ARCHETYPE_TITLE_TO_ID = {
  'Архитектор чистого репо': 'architect',
  'Clean-Repo Architect': 'architect',
  'Ночной спринтер': 'night_sprinter',
  'Night Sprinter': 'night_sprinter',
  'Пожарный на адреналине': 'adrenaline_firefighter',
  'Adrenaline Firefighter': 'adrenaline_firefighter',
  'Король костылей': 'king_of_duct_tape',
  'King of Duct Tape': 'king_of_duct_tape',
};

export const BOSS_MOVES = {
  boss_clear: {
    id: 'boss_clear',
    key: '1',
    cmd: '/clear',
    label: '⚡ /clear',
    counterDmg: 18,
    superGain: 20,
  },
  boss_wait_what: {
    id: 'boss_wait_what',
    key: '2',
    cmd: '/wait-what',
    label: '🗣 /wait-what',
    counterDmg: 18,
    superGain: 20,
  },
  boss_grill: {
    id: 'boss_grill',
    key: '3',
    cmd: '/grill-with-docs',
    label: '🔍 /grill-with-docs',
    counterDmg: 20,
    superGain: 20,
  },
  boss_subagent: {
    id: 'boss_subagent',
    key: '4',
    cmd: 'Subagent',
    label: '🤖 Subagent',
    counterDmg: 20,
    superGain: 20,
  },
  boss_wizard: {
    id: 'boss_wizard',
    key: '5',
    cmd: '/wizard',
    label: '🧙 /wizard',
    counterDmg: 22,
    superGain: 25,
  },
  boss_guard: {
    id: 'boss_guard',
    key: '6',
    guard: true,
    counterDmg: 20,
    superGain: 25,
    guardDmg: 8,
    guardDmgHardcore: 10,
    guardSuperGain: 10,
  },
  boss_ex: {
    id: 'boss_ex',
    key: 'E',
    cmd: 'EX BREAK',
    ex: true,
    exCost: 50,
    exDmg: 20,
  },
  boss_vibecode: {
    id: 'boss_vibecode',
    key: '7',
    trap: true,
  },
  boss_super: {
    id: 'boss_super',
    key: 'Space',
    cmd: '/retro + /implement-spec',
    superDmg: 50,
    superHeal: 10,
  },
};

export const BOSS_REMATCH_PATTERNS = ['standard', 'cd_blitz', 'feint_surge'];

export const BOSS_PATTERN_KEYS = {
  standard: { badge: 'boss_pattern_standard_badge', tip: 'boss_pattern_standard_tip' },
  cd_blitz: { badge: 'boss_pattern_cd_blitz_badge', tip: 'boss_pattern_cd_blitz_tip' },
  feint_surge: { badge: 'boss_pattern_feint_surge_badge', tip: 'boss_pattern_feint_surge_tip' },
};

export const BOSS_MASTERY_KEYS = {
  no_trap: 'boss_mastery_no_trap',
  combo_4: 'boss_mastery_combo_4',
  tactical_meter: 'boss_mastery_tactical_meter',
};

export function localizeBossMove(id, locale = DEFAULT_LOCALE, {
  disguised = false,
  feintSurge = false,
  feintActive = false,
  hideSpoilerBadges = false,
  combatHardMode = false,
} = {}) {
  const loc = ensureLocale(locale);
  const base = BOSS_MOVES[id];
  if (!base) return null;
  const cmdEntry = getLocaleEntry(loc, `boss_move_${id}_cmd`);
  const labelEntry = getLocaleEntry(loc, `boss_move_${id}_label`);
  const label = disguised
    ? i18nT(loc, 'boss_move_vibecode_disguised_label')
    : (typeof labelEntry === 'string' ? labelEntry : (base.label || id));
  const recoilDmg = (combatHardMode || hideSpoilerBadges) ? 18 : 16;
  let sub;
  if (disguised) {
    sub = i18nT(loc, 'boss_move_vibecode_disguised_sub');
  } else if (id === 'boss_super' && feintSurge) {
    sub = i18nT(
      loc,
      (feintActive && !hideSpoilerBadges) ? 'boss_move_boss_super_feint_active_sub' : 'boss_move_boss_super_feint_surge_sub',
      { dmg: recoilDmg },
    );
  } else {
    sub = i18nT(loc, `boss_move_${id}_sub`);
  }
  return {
    ...base,
    cmd: typeof cmdEntry === 'string' ? cmdEntry : (base.cmd || id),
    label,
    sub,
    flavor: i18nT(loc, `boss_move_${id}_flavor`),
    callout: i18nT(loc, `boss_move_${id}_callout`),
  };
}

export function localizeBossAttack(atk, locale = DEFAULT_LOCALE, { hideSpoilerBadges = false } = {}) {
  const loc = ensureLocale(locale);
  if (!atk) return null;
  const base = BOSS_ATTACKS.find((a) => a.id === atk.id) || atk;
  const isHardcoreFeint = Boolean(hideSpoilerBadges && base.isFeint);
  return {
    ...clone(base),
    ...(atk.isCdTrap ? { isCdTrap: true } : {}),
    name: i18nT(loc, isHardcoreFeint ? 'boss_atk_feint_bait_hardcore_name' : `boss_atk_${base.id}_name`),
    badge: i18nT(loc, `boss_atk_${base.id}_badge`),
    telegraph: i18nT(loc, isHardcoreFeint ? 'boss_atk_feint_bait_hardcore_telegraph' : `boss_atk_${base.id}_telegraph`),
    counterLabel: i18nT(loc, `boss_move_${base.counterId}_counter_label`),
  };
}

export function resolveBossMessage(key, params = {}, locale = DEFAULT_LOCALE, fallback = '') {
  if (!key) return fallback || '';
  const loc = ensureLocale(locale);
  const resolved = { ...(params || {}) };
  if (resolved.attackId) {
    const atk = localizeBossAttack({ id: resolved.attackId }, loc, { hideSpoilerBadges: false });
    if (atk) {
      resolved.attackName = atk.name;
      resolved.counterLabel = atk.counterLabel;
    }
  }
  if (resolved.moveId) {
    const mv = localizeBossMove(resolved.moveId, loc);
    if (mv) {
      resolved.moveCmd = mv.cmd;
      resolved.moveCallout = mv.callout;
    }
  }
  if (resolved.archetypeId && BOSS_ARCHETYPE_IDS.has(resolved.archetypeId)) {
    resolved.archetype = i18nT(loc, `boss_archetype_${resolved.archetypeId}`);
  } else if (resolved.archetypeTitle) {
    const mapped = BOSS_ARCHETYPE_TITLE_TO_ID[resolved.archetypeTitle];
    resolved.archetype = mapped ? i18nT(loc, `boss_archetype_${mapped}`) : resolved.archetypeTitle;
  }
  if (key === 'boss_callout_counter') {
    return `${resolved.moveCallout || ''} −${resolved.dmg ?? 0}`.trim();
  }
  if (key === 'boss_stamp_counter') {
    return `${resolved.moveCallout || ''} (×${resolved.combo ?? 1})`.trim();
  }
  return i18nT(loc, key, resolved);
}

function shuffleWithRng(list, randFn) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randFn() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildBossAttackBag(seed, salt, phase, prevId = null, randFn = null) {
  const pool = phase >= 2 ? BOSS_ATTACKS : BOSS_ATTACKS.filter((a) => a.phase === 1);
  const ids = typeof randFn === 'function'
    ? shuffleWithRng(pool.map((a) => a.id), randFn)
    : shuffleDeterministic(pool.map((a) => a.id), seed, salt);
  if (prevId && ids.length > 1 && ids[0] === prevId) {
    const swapIdx = ids.findIndex((id) => id !== prevId);
    if (swapIdx > 0) [ids[0], ids[swapIdx]] = [ids[swapIdx], ids[0]];
  }
  return ids;
}

function drawNextBossAttack(seed, b, prevId = null, { enteredPhase2 = false, randFn = null } = {}) {
  const pool = b.phase >= 2 ? BOSS_ATTACKS : BOSS_ATTACKS.filter((a) => a.phase === 1);
  const byId = (id) => pool.find((a) => a.id === id);
  const pattern = b.pattern || 'standard';
  const useBagRng = pattern !== 'standard' && typeof randFn === 'function' ? randFn : null;

  const trySpawnCdTrap = (minTurn = 2) => {
    const cdMax = b.cdMax || 2;
    const lastCdTurn = b.lastCdConflictTurn ?? -99;
    if (
      b.phase >= 2
      && b.lockedMoveId
      && b.lockedMoveId !== 'boss_guard'
      && (b.cdConflictsDone || 0) < cdMax
      && (b.phase2Turns || 0) >= minTurn
      && ((b.phase2Turns || 0) - lastCdTurn) >= 2
    ) {
      const conflictAtk = pool.find((a) => a.counterId === b.lockedMoveId && a.id !== prevId);
      if (conflictAtk) {
        b.cdConflictsDone = (b.cdConflictsDone || 0) + 1;
        b.lastCdConflictTurn = b.phase2Turns || 0;
        const cloned = clone(conflictAtk);
        cloned.isCdTrap = true;
        return cloned;
      }
    }
    return null;
  };

  if (pattern === 'feint_surge') {
    if (enteredPhase2 && !b.feintsShown) {
      if (b.combatHardMode && (b.superCharge || 0) < 100 && !b.oauthShown) {
        b.oauthShown = true;
        b.feintPending = true;
        b.attackBag = buildBossAttackBag(seed, b.round * 31 + 23, 2, 'oauth_curse', useBagRng);
        const oauth = byId('oauth_curse');
        if (oauth && oauth.counterId !== b.lockedMoveId) return clone(oauth);
      }
      b.feintsShown = 1;
      b.oauthPending = true;
      b.attackBag = buildBossAttackBag(seed, b.round * 31 + 23, 2, 'feint_bait', useBagRng);
      const feint = byId('feint_bait');
      if (feint) {
        b.whisperHijackPending = true;
        return clone(feint);
      }
    }
    if (b.phase >= 2 && b.feintPending && prevId !== 'feint_bait') {
      b.feintPending = false;
      b.feintsShown = (b.feintsShown || 0) + 1;
      const feint = byId('feint_bait');
      if (feint) {
        b.whisperHijackPending = true;
        return clone(feint);
      }
    }
    if (b.phase >= 2 && b.oauthPending && !b.oauthShown) {
      b.oauthPending = false;
      b.oauthShown = true;
      const oauth = byId('oauth_curse');
      if (oauth && oauth.counterId !== b.lockedMoveId && oauth.id !== prevId) return clone(oauth);
    }
    if (b.phase >= 2 && (b.phase2Turns || 0) === 4 && (b.feintsShown || 0) < 2 && prevId !== 'feint_bait') {
      b.feintsShown = (b.feintsShown || 0) + 1;
      const feint = byId('feint_bait');
      if (feint) {
        b.whisperHijackPending = true;
        return clone(feint);
      }
    }
    const cdTrap = trySpawnCdTrap(2);
    if (cdTrap) return cdTrap;
  } else if (pattern === 'cd_blitz') {
    if (enteredPhase2 && !b.oauthShown) {
      b.oauthShown = true;
      b.feintPending = true;
      b.attackBag = buildBossAttackBag(seed, b.round * 31 + 19, 2, 'oauth_curse', useBagRng);
      const oauth = byId('oauth_curse');
      if (oauth && oauth.counterId !== b.lockedMoveId) return clone(oauth);
    }
    const cdTrap = trySpawnCdTrap(1);
    if (cdTrap) return cdTrap;
    if (b.phase >= 2 && b.feintPending && (b.phase2Turns || 0) >= 2 && prevId !== 'feint_bait') {
      b.feintPending = false;
      b.feintsShown = (b.feintsShown || 0) + 1;
      const feint = byId('feint_bait');
      if (feint) {
        b.whisperHijackPending = true;
        return clone(feint);
      }
    }
  } else {
    if (enteredPhase2 && !b.oauthShown) {
      b.oauthShown = true;
      b.feintPending = true;
      const rest = shuffleDeterministic(
        pool.filter((a) => a.id !== 'oauth_curse' && a.id !== 'feint_bait').map((a) => a.id),
        seed,
        b.round * 31 + 17,
      );
      b.attackBag = rest;
      const oauth = byId('oauth_curse');
      if (oauth && oauth.counterId !== b.lockedMoveId) return clone(oauth);
    }

    if (b.phase >= 2 && b.feintPending && prevId !== 'feint_bait') {
      b.feintPending = false;
      b.feintsShown = (b.feintsShown || 0) + 1;
      const feint = byId('feint_bait');
      if (feint) {
        b.whisperHijackPending = true;
        return clone(feint);
      }
    }
    if (b.phase >= 2 && (b.phase2Turns || 0) === 5 && (b.feintsShown || 0) < 2 && prevId !== 'feint_bait') {
      b.feintsShown = (b.feintsShown || 0) + 1;
      const feint = byId('feint_bait');
      if (feint) return clone(feint);
    }

    const cdTrap = trySpawnCdTrap(2);
    if (cdTrap) return cdTrap;
  }

  if (!Array.isArray(b.attackBag) || b.attackBag.length === 0) {
    b.bagCycles = (b.bagCycles || 0) + 1;
    b.attackBag = buildBossAttackBag(seed, b.round * 29 + b.bagCycles * 97 + b.phase * 13, b.phase, prevId, useBagRng);
  }

  const isPlayable = (id) => {
    const a = byId(id);
    if (!a) return false;
    if (a.id === prevId) return false;
    if (b.lockedMoveId && a.counterId === b.lockedMoveId) return false;
    return true;
  };

  let pickIdx = b.attackBag.findIndex(isPlayable);
  if (pickIdx < 0) {
    b.bagCycles = (b.bagCycles || 0) + 1;
    const fresh = buildBossAttackBag(seed, b.round * 37 + b.bagCycles * 101 + b.phase * 19, b.phase, prevId, useBagRng);
    b.attackBag = fresh;
    pickIdx = b.attackBag.findIndex(isPlayable);
  }
  if (pickIdx < 0) pickIdx = 0;

  const [chosenId] = b.attackBag.splice(pickIdx, 1);
  return clone(byId(chosenId) || pool[0]);
}

export function getBossMastery(b) {
  const boss = b && typeof b === 'object' ? b : {};
  const noTrap = !boss.vibecodeTriggered && (Number(boss.feintHitsTaken) || 0) === 0;
  const combo4 = (Number(boss.maxCombo) || 0) >= 4;
  const tacticalMeter = (Number(boss.exUsedCount) || 0) > 0 || (Number(boss.superUsedCount) || 0) > 0;
  const items = [
    { id: 'no_trap', done: noTrap },
    { id: 'combo_4', done: combo4 },
    { id: 'tactical_meter', done: tacticalMeter },
  ];
  return {
    noTrap,
    combo4,
    tacticalMeter,
    items,
    completed: items.filter((it) => it.done).length,
    total: items.length,
  };
}

export function buildBossCertificateJson(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const b = (S && S.boss) || {};
  const hardcore = Boolean(S && S.hardcoreQualified && S.settings && S.settings.hideBadgesFromAct1);
  const rankObj = computeRank(S, loc);
  const mastery = getBossMastery(b);
  return JSON.stringify({
    verdict: 'PROMOTED_TO_PROD',
    title: i18nT(loc, 'boss_cert_title'),
    opponent: i18nT(loc, 'boss_cert_opponent'),
    rank: rankObj.rank,
    score: Math.round(rankObj.score || 0),
    rounds: b.round || 0,
    max_combo: b.maxCombo || 0,
    player_hp: b.playerHp ?? 100,
    vibecode_traps_dodged: !b.vibecodeTriggered,
    red_team_hardcore: hardcore,
    rematch_style: b.pattern || 'standard',
    mastery_objectives: `${mastery.completed}/${mastery.total}`,
  }, null, 2);
}

export function getBossComboBonus(combo) {
  return combo >= 2 ? Math.min(6, (combo - 1) * 2) : 0;
}

export function startBossState(seed, tools, options = {}, hooks = {}) {
  const { stripPersonaForState, stripComicForState, getContextZone, syncMirrors, syncHandSlots } = hooks;
  const s = (seed >>> 0) || 42;
  const rematchCount = Math.max(0, Number(options.rematchCount ?? options.rematch ?? 0) || 0);
  const randFn = (tools && typeof tools.rand === 'function')
    ? () => tools.rand()
    : makeDeterministicRand(s, 11 + rematchCount * 37);
  let pattern = 'standard';
  if (typeof options.pattern === 'string' && BOSS_REMATCH_PATTERNS.includes(options.pattern)) {
    pattern = options.pattern;
  } else if (rematchCount > 0) {
    const rematchPool = ['cd_blitz', 'feint_surge'];
    const filtered = options.prevPattern ? rematchPool.filter((p) => p !== options.prevPattern) : rematchPool;
    const pickPool = filtered.length ? filtered : rematchPool;
    pattern = pickPool[Math.floor(randFn() * pickPool.length)] || 'cd_blitz';
  }
  const useRngBag = pattern !== 'standard' || rematchCount > 0;
  const initBag = buildBossAttackBag(s, 11 + rematchCount * 17, 1, null, useRngBag ? randFn : null);
  const firstId = initBag.shift();
  const firstAttack = clone(BOSS_ATTACKS.find((a) => a.id === firstId) || BOSS_ATTACKS[0]);
  const combatHardMode = Boolean(options.hideBadgesFromAct1);
  const baseCdMax = combatHardMode ? 3 : 2;
  const cdMax = pattern === 'cd_blitz' ? (combatHardMode ? 4 : 3) : baseCdMax;
  const summary = options.campaignSummary || null;
  let tauntKey = 'boss_taunt_open_default';
  let tauntParams = {};
  if (summary && summary.tornadoHits > 0) {
    tauntKey = 'boss_taunt_open_tornado';
    tauntParams = { count: summary.tornadoHits };
  } else if (summary && summary.archetypeId && BOSS_ARCHETYPE_IDS.has(summary.archetypeId)) {
    tauntKey = 'boss_taunt_open_archetype';
    tauntParams = { archetypeId: summary.archetypeId };
  } else if (summary && summary.archetypeTitle) {
    const mappedId = BOSS_ARCHETYPE_TITLE_TO_ID[summary.archetypeTitle];
    tauntKey = 'boss_taunt_open_archetype';
    tauntParams = mappedId ? { archetypeId: mappedId } : { archetypeTitle: summary.archetypeTitle };
  }
  const S = {
    mode: 'boss',
    seed: s,
    tier: 2,
    stage: 10,
    campaignRunCount: 1,
    persona: stripPersonaForState(PERSONAS[0]),
    handSlots: [],
    playedScenarios: [],
    playedSkills: [],
    handSalt: 0,
    nextStageBonusHours: 0,
    totalStages: 1,
    campaignTotal: 1,
    stagesCleared: 0,
    hoursLeft: 99,
    hoursLimit: 99,
    turnsLeft: 99,
    turnLimit: 99,
    repoHealth: 100,
    maxRepoHealth: 100,
    stability: 100,
    maxStability: 100,
    contextK: 0,
    tokens: 0,
    peakTokens: 0,
    peakContextStage: null,
    _wasAboveSmart: false,
    smartZoneLimit: SMART_ZONE_LIMIT,
    zone: getContextZone(0),
    shift: 'night',
    shiftMeta: { id: 'night' },
    botEmotion: 'focus',
    settings: {
      hideBadgesFromAct1: Boolean(options.hideBadgesFromAct1),
    },
    hardcoreQualified: Boolean(options.hideBadgesFromAct1),
    showSymptomBadges: false,
    score: 0,
    goodMoves: 0,
    badMoves: 0,
    symptomHintsUsed: 0,
    directHintsUsed: 0,
    stageRetries: 0,
    retriedStages: [],
    failedAttemptPatterns: [],
    stepSeq: 0,
    planningContextLost: false,
    compactedCount: 0,
    _blockSeq: 0,
    stack: [],
    shelf: {
      docsAgents: true,
      glossary: true,
      adrCount: 1,
      archCandidates: [],
      archDebtCleared: true,
      retroChips: [],
      retroChipMeta: {},
      collectedRetroChips: [],
      spec: true,
      tickets: true,
      ticketsTotal: 1,
      ticketsDoneCount: 0,
      prototypeBranch: false,
      researchDoc: false,
      questionnaireDoc: false,
      wizardScript: false,
      wayfinderMap: null,
      subagentReport: false,
    },
    synergyState: { usesThisStage: {}, triggeredThisStep: [] },
    repo: { configured: true, glossary: true, archCleaned: true, retroChips: [] },
    trail: {
      skippedGlossary: false,
      unresolvedDebt: 0,
      debtCleared: true,
      tornadoHits: 0,
      riskyBuilds: 0,
      cleanBuilds: 0,
      archRefactors: 0,
      retroCount: 0,
    },
    mission: {
      num: 11,
      id: 'secret_boss_matt',
      kind: 'secret_boss_matt',
      act: 3,
      dayKey: 'boss_mission_day',
      beat: 'boss_fight',
      difficulty: 5,
      titleKey: 'boss_mission_title',
      domain: 'auth',
      domainLabelKey: 'boss_mission_domain',
      scenarioId: 'secret_boss_matt',
      intro: {
        speaker: 'matt',
        emotion: 'boss',
        textKey: 'boss_mission_intro_text',
        barkKey: 'boss_mission_intro_bark',
      },
      retroWindow: false,
      retroCleared: false,
      retroChoices: [],
      pendingReviewChoice: null,
      trailEffects: [],
      complications: [],
    },
    future: [],
    run: null,
    daily: null,
    boss: {
      active: true,
      playerHp: 100,
      playerMaxHp: 100,
      bossHp: 250,
      bossMaxHp: 250,
      phase2Threshold: combatHardMode ? 180 : 160,
      cdMax,
      combatHardMode,
      pattern,
      rematchCount,
      lastCdConflictTurn: -99,
      feintsShown: 0,
      oauthPending: false,
      superCharge: 0,
      exUsedCount: 0,
      superUsedCount: 0,
      feintHitsTaken: 0,
      combo: 0,
      maxCombo: 0,
      phase: 1,
      round: 1,
      phase2Turns: 0,
      attackBag: initBag,
      bagCycles: 0,
      oauthShown: false,
      feintPending: false,
      cdConflictsDone: 0,
      lockedMoveId: null,
      emeraldGridFlash: false,
      vibecodeDisguised: false,
      vibecodeTriggered: false,
      whisperHijackPending: false,
      whisperHijackUsed: false,
      attackHistory: [firstAttack.id],
      currentAttackId: firstAttack.id,
      currentAttack: firstAttack,
      tauntKey,
      tauntParams,
      lastExchange: {
        kind: 'intro',
        playerDmg: 0,
        bossDmg: 0,
        calloutKey: 'boss_callout_intro',
        calloutParams: {},
        attacker: 'boss',
        seq: 0,
      },
      feedback: {
        stampKey: 'boss_callout_intro',
        stampParams: {},
        consequenceKey: 'boss_intro_consequence',
        consequenceParams: {},
        barkKey: 'boss_intro_bark',
        barkParams: {},
        speaker: 'matt',
        emotion: 'boss',
      },
    },
    activeStrip: stripComicForState(COMIC_STRIPS.strip_boss_matt_intro),
    epilogue: null,
    levelLog: [],
    lastStageDebrief: null,
    runLog: [],
    moveHistory: [],
    lastAction: null,
    ok: true,
    lastNotice: 'bossIntro',
    lastStamp: '',
    lastConsequence: '',
    lastBark: null,
    lastCascade: [],
    lastCause: '',
    rolledBack: false,
    repeatMiss: false,
    events: [],
  };
  syncMirrors(S);
  syncHandSlots(S);
  return S;
}

export function applyBossAction(S, id, hooks = {}) {
  const { stripComicForState, recordOutcome } = hooks;
  const b = S.boss;
  if (!b || !b.active || b.bossHp <= 0 || b.playerHp <= 0) return;

  const atk = b.currentAttack || BOSS_ATTACKS.find((a) => a.id === b.currentAttackId);
  const move = BOSS_MOVES[id];
  if (!move || !atk) return;
  if (b.lockedMoveId && id === b.lockedMoveId) return;

  const isHardMode = b.combatHardMode !== undefined
    ? Boolean(b.combatHardMode)
    : Boolean(S.settings && S.settings.hideBadgesFromAct1);
  const p2Threshold = b.phase2Threshold || (isHardMode ? 180 : 160);
  const seq = (b.lastExchange ? b.lastExchange.seq : 0) + 1;
  const advanceTurn = (enteredPhase2 = false) => {
    b.round += 1;
    if (b.phase >= 2) b.phase2Turns = (b.phase2Turns || 0) + 1;
    b.emeraldGridFlash = Boolean(enteredPhase2);
    const disguiseTurns = isHardMode ? 3 : 2;
    b.vibecodeDisguised = Boolean(b.phase >= 2 && b.phase2Turns >= 1 && b.phase2Turns <= disguiseTurns);
    b.whisperHijackPending = false;
    const randFn = (b.pattern && b.pattern !== 'standard') ? () => nextStateRand(S, 31 + b.round * 7) : null;
    const next = drawNextBossAttack(S.seed, b, atk.id, { enteredPhase2, randFn });
    b.currentAttackId = next.id;
    b.currentAttack = next;
    if (!Array.isArray(b.attackHistory)) b.attackHistory = [];
    b.attackHistory.push(next.id);
    return next;
  };

  // 1. SUPER MOVE: /retro + /implement-spec
  if (id === 'boss_super' && b.superCharge >= 100) {
    const feintSuperBaited = Boolean(b.pattern === 'feint_surge' && atk.isFeint);
    const dmg = feintSuperBaited ? 20 : move.superDmg;
    const heal = feintSuperBaited ? 0 : (move.superHeal || 10);
    const selfRecoil = feintSuperBaited ? (isHardMode ? 18 : 16) : 0;
    b.superCharge = 0;
    if (feintSuperBaited) {
      b.feintHitsTaken = (b.feintHitsTaken || 0) + 1;
    } else {
      b.superUsedCount = (b.superUsedCount || 0) + 1;
    }
    b.combo = feintSuperBaited ? 0 : b.combo + 1;
    b.maxCombo = Math.max(b.maxCombo, b.combo);
    b.lockedMoveId = null;
    b.bossHp = clamp(b.bossHp - dmg, 0, b.bossMaxHp);
    b.playerHp = clamp(b.playerHp + heal - selfRecoil, 0, b.playerMaxHp);
    S.repoHealth = b.playerHp;
    S.botEmotion = feintSuperBaited ? 'strained' : 'smart';
    b.lastExchange = {
      kind: b.bossHp <= 0 ? 'ko' : (feintSuperBaited ? 'hit' : 'super'),
      playerDmg: selfRecoil,
      bossDmg: dmg,
      calloutKey: b.bossHp <= 0 ? 'boss_callout_ko' : (feintSuperBaited ? 'boss_callout_feint_hit' : 'boss_move_boss_super_callout'),
      calloutParams: feintSuperBaited ? { dmg: selfRecoil } : {},
      attacker: feintSuperBaited ? 'boss' : 'player',
      seq,
    };

    if (b.playerHp <= 0 && b.bossHp > 0) {
      b.whisperHijackPending = false;
      b.tauntKey = 'boss_taunt_wrong_feint';
      b.tauntParams = {};
      b.feedback = {
        stampKey: 'boss_stamp_wrong_feint',
        stampParams: {},
        consequenceKey: 'boss_conseq_super_feint_recoil',
        consequenceParams: { dmg: selfRecoil, bossDmg: dmg },
        barkKey: 'boss_bark_wrong_feint',
        barkParams: {},
        speaker: 'matt',
        emotion: 'boss',
      };
      recordOutcome(S, id, false, 'bossFeintHit', '', {
        speaker: 'matt',
        emotion: 'boss',
      });
      S.lastCause = 'bossKO';
      return;
    }

    if (b.bossHp <= 0) {
      S.stagesCleared = 1;
      b.whisperHijackPending = false;
      S.activeStrip = stripComicForState(COMIC_STRIPS.strip_boss_matt_twist);
      b.tauntKey = 'boss_taunt_ko';
      b.tauntParams = {};
      b.feedback = {
        stampKey: 'boss_stamp_ko',
        stampParams: {},
        consequenceKey: 'boss_conseq_super_ko',
        consequenceParams: {},
        barkKey: 'boss_bark_super_ko',
        barkParams: {},
        speaker: 'bot',
        emotion: 'smart',
      };
      recordOutcome(S, id, !feintSuperBaited, 'bossKO', '', {
        speaker: 'bot',
        emotion: 'smart',
        cascade: ['retro', 'implement-spec'],
      });
      return;
    }

    if (feintSuperBaited) {
      const enteredPhase2 = b.phase === 1 && b.bossHp <= p2Threshold;
      if (enteredPhase2) b.phase = 2;
      advanceTurn(enteredPhase2);
      b.tauntKey = 'boss_taunt_wrong_feint';
      b.tauntParams = {};
      b.feedback = {
        stampKey: 'boss_stamp_wrong_feint',
        stampParams: {},
        consequenceKey: 'boss_conseq_super_feint_recoil',
        consequenceParams: { dmg: selfRecoil, bossDmg: dmg },
        barkKey: 'boss_bark_wrong_feint',
        barkParams: {},
        speaker: 'bot',
        emotion: 'strained',
      };
      recordOutcome(S, id, false, 'bossFeintHit', '', {
        speaker: 'bot',
        emotion: 'strained',
      });
      return;
    }

    const enteredPhase2 = b.phase === 1 && b.bossHp <= p2Threshold;
    if (enteredPhase2) b.phase = 2;
    const nextAtk = advanceTurn(enteredPhase2);
    b.tauntKey = enteredPhase2
      ? 'boss_taunt_super_p2'
      : (nextAtk && nextAtk.isCdTrap ? 'boss_taunt_super_cd_trap' : 'boss_taunt_super_hit');
    b.tauntParams = {};
    b.feedback = {
      stampKey: enteredPhase2 ? 'boss_stamp_phase2' : 'boss_move_boss_super_callout',
      stampParams: {},
      consequenceKey: enteredPhase2 ? 'boss_conseq_super_p2' : 'boss_conseq_super_hit',
      consequenceParams: { dmg, heal },
      barkKey: 'boss_bark_super_hit',
      barkParams: {},
      speaker: 'bot',
      emotion: 'smart',
    };
    recordOutcome(S, id, true, 'bossSuperHit', '', {
      speaker: 'bot',
      emotion: 'smart',
      cascade: ['retro', 'implement-spec'],
    });
    return;
  }

  // 1B. EX BREAK (50% Charge): enhanced counter that clears cooldown & takes 0 HP on normal attacks/CD-traps,
  // but swinging EX into a Feint is punished just like any greedy counter!
  if (id === 'boss_ex' && b.superCharge >= (move.exCost || 50)) {
    const exCost = move.exCost || 50;
    b.superCharge = clamp(b.superCharge - exCost, 0, 100);
    if (atk.isFeint) {
      const bossHit = 40 + (isHardMode ? 6 : 0);
      b.combo = 0;
      b.lockedMoveId = null;
      b.feintHitsTaken = (b.feintHitsTaken || 0) + 1;
      b.playerHp = clamp(b.playerHp - bossHit, 0, b.playerMaxHp);
      S.repoHealth = b.playerHp;
      S.botEmotion = 'strained';
      b.lastExchange = {
        kind: 'hit',
        playerDmg: bossHit,
        bossDmg: 0,
        calloutKey: 'boss_callout_feint_hit',
        calloutParams: { dmg: bossHit },
        attacker: 'boss',
        seq,
      };
      if (b.playerHp > 0) advanceTurn(false);
      b.tauntKey = 'boss_taunt_wrong_feint';
      b.tauntParams = {};
      b.feedback = {
        stampKey: 'boss_stamp_wrong_feint',
        stampParams: {},
        consequenceKey: 'boss_conseq_ex_wrong_feint',
        consequenceParams: { attackId: atk.id, dmg: bossHit, chargeLoss: exCost },
        barkKey: 'boss_bark_wrong_feint',
        barkParams: { attackId: atk.id },
        speaker: 'bot',
        emotion: 'strained',
      };
      recordOutcome(S, id, false, 'bossGuardBroken', '', {
        speaker: 'bot',
        emotion: 'strained',
      });
      if (b.playerHp <= 0) S.lastCause = 'bossKO';
      return;
    }

    b.exUsedCount = (b.exUsedCount || 0) + 1;
    b.combo += 1;
    b.maxCombo = Math.max(b.maxCombo, b.combo);
    const comboBonus = getBossComboBonus(b.combo);
    const dmg = (move.exDmg || 20) + comboBonus;
    b.lockedMoveId = null;
    b.bossHp = clamp(b.bossHp - dmg, 0, b.bossMaxHp);
    S.botEmotion = 'smart';
    const isKO = b.bossHp <= 0;
    b.lastExchange = {
      kind: isKO ? 'ko' : 'counter',
      playerDmg: 0,
      bossDmg: dmg,
      calloutKey: isKO ? 'boss_callout_ko' : 'boss_callout_ex',
      calloutParams: isKO ? {} : { dmg },
      attacker: 'player',
      seq,
    };

    if (isKO) {
      S.stagesCleared = 1;
      b.whisperHijackPending = false;
      S.activeStrip = stripComicForState(COMIC_STRIPS.strip_boss_matt_twist);
      b.tauntKey = 'boss_taunt_ko';
      b.tauntParams = {};
      b.feedback = {
        stampKey: 'boss_stamp_ko',
        stampParams: {},
        consequenceKey: 'boss_conseq_ex_ko',
        consequenceParams: {},
        barkKey: 'boss_bark_counter_ko',
        barkParams: {},
        speaker: 'bot',
        emotion: 'smart',
      };
      recordOutcome(S, id, true, 'bossKO', '', {
        speaker: 'bot',
        emotion: 'smart',
      });
      return;
    }

    const enteredPhase2 = b.phase === 1 && b.bossHp <= p2Threshold;
    if (enteredPhase2) b.phase = 2;
    const nextAtk = advanceTurn(enteredPhase2);
    b.tauntKey = enteredPhase2
      ? 'boss_taunt_counter_p2'
      : (nextAtk && nextAtk.isCdTrap ? 'boss_taunt_super_cd_trap' : 'boss_taunt_ex_hit');
    b.tauntParams = {};
    b.feedback = {
      stampKey: enteredPhase2 ? 'boss_stamp_phase2' : 'boss_stamp_ex',
      stampParams: enteredPhase2 ? {} : { dmg, combo: b.combo },
      consequenceKey: enteredPhase2 ? 'boss_conseq_ex_p2' : 'boss_conseq_ex_hit',
      consequenceParams: { dmg, superCharge: b.superCharge },
      barkKey: 'boss_bark_ex_hit',
      barkParams: { combo: b.combo },
      speaker: 'bot',
      emotion: 'smart',
    };
    recordOutcome(S, id, true, 'bossCounter', '', {
      speaker: 'bot',
      emotion: 'smart',
    });
    return;
  }

  // 2. MUNCHKIN TRAP: Lucky Vibecode*
  if (id === 'boss_vibecode') {
    const selfDmg = isHardMode ? 34 : 30;
    b.vibecodeTriggered = true;
    b.combo = 0;
    b.lockedMoveId = null;
    b.superCharge = Math.max(0, b.superCharge - 50);
    b.playerHp = clamp(b.playerHp - selfDmg, 0, b.playerMaxHp);
    S.repoHealth = b.playerHp;
    S.trail.tornadoHits += 1;
    S.botEmotion = 'tornado';
    b.lastExchange = {
      kind: 'trap',
      playerDmg: selfDmg,
      bossDmg: 0,
      calloutKey: 'boss_callout_vibecode',
      calloutParams: { dmg: selfDmg },
      attacker: 'self',
      seq,
    };
    b.tauntKey = 'boss_taunt_vibecode';
    b.tauntParams = {};
    if (b.playerHp > 0) advanceTurn(false);
    b.feedback = {
      stampKey: 'boss_stamp_vibecode',
      stampParams: {},
      consequenceKey: 'boss_conseq_vibecode',
      consequenceParams: { dmg: selfDmg },
      barkKey: 'boss_bark_vibecode',
      barkParams: {},
      speaker: 'matt',
      emotion: 'boss',
    };
    recordOutcome(S, id, false, 'bossVibecodeTrap', '', {
      speaker: 'matt',
      emotion: 'boss',
    });
    if (b.playerHp <= 0) S.lastCause = 'bossKO';
    return;
  }

  // 3. TACTICAL GUARD against a normal attack
  if (id === 'boss_guard' && !atk.isFeint) {
    const chipSelf = isHardMode ? (move.guardDmgHardcore || 10) : (move.guardDmg || 8);
    const superGain = move.guardSuperGain || 10;
    b.combo = 0;
    b.lockedMoveId = null;
    b.playerHp = clamp(b.playerHp - chipSelf, 0, b.playerMaxHp);
    b.superCharge = clamp(b.superCharge + superGain, 0, 100);
    S.repoHealth = b.playerHp;
    S.botEmotion = 'focus';
    b.lastExchange = {
      kind: 'guard',
      playerDmg: chipSelf,
      bossDmg: 0,
      calloutKey: 'boss_callout_guard',
      calloutParams: { dmg: chipSelf },
      attacker: 'boss',
      seq,
    };
    if (b.playerHp > 0) advanceTurn(false);
    b.tauntKey = atk.isCdTrap ? 'boss_taunt_guard_cd_trap' : 'boss_taunt_guard_normal';
    b.tauntParams = {};
    b.feedback = {
      stampKey: 'boss_stamp_guard',
      stampParams: { dmg: chipSelf },
      consequenceKey: 'boss_conseq_guard',
      consequenceParams: { attackId: atk.id, dmg: chipSelf, superGain },
      barkKey: 'boss_bark_guard',
      barkParams: { dmg: chipSelf },
      speaker: 'bot',
      emotion: 'focus',
    };
    recordOutcome(S, id, true, 'bossGuard', '', {
      speaker: 'bot',
      emotion: 'focus',
    });
    if (b.playerHp <= 0) S.lastCause = 'bossKO';
    return;
  }

  // 4. EXACT SKILL COUNTER
  if (id === atk.counterId) {
    b.combo += 1;
    b.maxCombo = Math.max(b.maxCombo, b.combo);
    const comboBonus = getBossComboBonus(b.combo);
    const dmg = move.counterDmg + comboBonus;
    b.bossHp = clamp(b.bossHp - dmg, 0, b.bossMaxHp);
    b.superCharge = clamp(b.superCharge + move.superGain, 0, 100);
    S.botEmotion = 'smart';
    const isKO = b.bossHp <= 0;
    const isFeintCatch = Boolean(atk.isFeint && id === 'boss_guard');
    b.lastExchange = {
      kind: isKO ? 'ko' : 'counter',
      playerDmg: 0,
      bossDmg: dmg,
      calloutKey: isKO ? 'boss_callout_ko' : 'boss_callout_counter',
      calloutParams: isKO ? {} : { moveId: id, dmg },
      attacker: 'player',
      seq,
    };

    if (isKO) {
      S.stagesCleared = 1;
      b.lockedMoveId = null;
      b.whisperHijackPending = false;
      S.activeStrip = stripComicForState(COMIC_STRIPS.strip_boss_matt_twist);
      b.tauntKey = 'boss_taunt_ko';
      b.tauntParams = {};
      b.feedback = {
        stampKey: 'boss_stamp_ko',
        stampParams: {},
        consequenceKey: 'boss_conseq_counter_ko',
        consequenceParams: { moveId: id },
        barkKey: 'boss_bark_counter_ko',
        barkParams: {},
        speaker: 'bot',
        emotion: 'smart',
      };
      recordOutcome(S, id, true, 'bossKO', '', {
        speaker: 'bot',
        emotion: 'smart',
      });
      return;
    }

    const enteredPhase2 = b.phase === 1 && b.bossHp <= p2Threshold;
    if (enteredPhase2) b.phase = 2;
    b.lockedMoveId = (b.phase >= 2 && id !== 'boss_guard') ? id : null;
    const nextAtk = advanceTurn(enteredPhase2);
    const tauntKeyPool = BOSS_COUNTER_TAUNT_KEYS[id];
    if (enteredPhase2) {
      b.tauntKey = 'boss_taunt_counter_p2';
      b.tauntParams = {};
    } else if (nextAtk && nextAtk.isCdTrap) {
      b.tauntKey = 'boss_taunt_counter_cd_trap';
      b.tauntParams = { moveId: id };
    } else if (isFeintCatch) {
      b.tauntKey = 'boss_taunt_counter_feint';
      b.tauntParams = {};
    } else if (tauntKeyPool) {
      b.tauntKey = tauntKeyPool[(b.round + b.combo) % tauntKeyPool.length];
      b.tauntParams = {};
    } else {
      b.tauntKey = 'boss_taunt_counter_fallback';
      b.tauntParams = { attackId: atk.id, moveId: id };
    }

    const superReady = b.superCharge >= 100;
    const consequenceKey = isFeintCatch
      ? 'boss_conseq_counter_feint'
      : b.lockedMoveId
        ? (superReady ? 'boss_conseq_counter_cd_super' : 'boss_conseq_counter_cd')
        : (superReady ? 'boss_conseq_counter_super' : 'boss_conseq_counter');
    const barkKey = isFeintCatch
      ? 'boss_bark_counter_feint'
      : (superReady ? 'boss_bark_counter_super_ready' : 'boss_bark_counter_combo');
    b.feedback = {
      stampKey: enteredPhase2 ? 'boss_stamp_phase2' : 'boss_stamp_counter',
      stampParams: enteredPhase2 ? {} : { moveId: id, combo: b.combo },
      consequenceKey,
      consequenceParams: { dmg, superCharge: b.superCharge, moveId: id },
      barkKey,
      barkParams: { combo: b.combo },
      speaker: 'bot',
      emotion: 'smart',
    };
    recordOutcome(S, id, true, 'bossCounter', '', {
      speaker: 'bot',
      emotion: 'smart',
    });
    return;
  }

  // 5. WRONG COUNTER (or greedy attack into a Feint!)
  const baseDmg = atk.isFeint
    ? 40
    : (atk.isCdTrap ? 36 : (b.phase >= 2 ? 32 : 28));
  const bossHit = baseDmg + (isHardMode ? 6 : 0);
  b.combo = 0;
  b.lockedMoveId = null;
  if (atk.isFeint) b.feintHitsTaken = (b.feintHitsTaken || 0) + 1;
  b.superCharge = Math.max(0, b.superCharge - 25);
  b.playerHp = clamp(b.playerHp - bossHit, 0, b.playerMaxHp);
  S.repoHealth = b.playerHp;
  S.botEmotion = 'strained';
  b.lastExchange = {
    kind: 'hit',
    playerDmg: bossHit,
    bossDmg: 0,
    calloutKey: atk.isFeint ? 'boss_callout_feint_hit' : 'boss_callout_guard_broken',
    calloutParams: { dmg: bossHit },
    attacker: 'boss',
    seq,
  };

  if (b.playerHp > 0) advanceTurn(false);
  b.tauntKey = atk.isFeint ? 'boss_taunt_wrong_feint' : 'boss_taunt_wrong_normal';
  b.tauntParams = atk.isFeint ? {} : { attackId: atk.id };
  b.feedback = {
    stampKey: atk.isFeint ? 'boss_stamp_wrong_feint' : 'boss_stamp_wrong_normal',
    stampParams: {},
    consequenceKey: atk.isFeint ? 'boss_conseq_wrong_feint' : 'boss_conseq_wrong_normal',
    consequenceParams: { attackId: atk.id, dmg: bossHit },
    barkKey: atk.isFeint ? 'boss_bark_wrong_feint' : 'boss_bark_wrong_normal',
    barkParams: { attackId: atk.id },
    speaker: 'bot',
    emotion: 'strained',
  };
  recordOutcome(S, id, false, 'bossGuardBroken', '', {
    speaker: 'bot',
    emotion: 'strained',
  });
  if (b.playerHp <= 0) S.lastCause = 'bossKO';
}
