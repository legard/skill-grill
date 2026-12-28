// View-model, public observation, shelf/hand-layout projections, and share/pass builders for Skill Grill.
// Pure zero-DOM ES module — zero imports from rules.js (zero ESM cycles).

import {
  DEFAULT_LOCALE,
  ensureLocale,
  getLocaleEntry,
  t as i18nT,
} from './i18n/index.js';
import {
  formatDate,
  formatTokens,
  formatUnit,
} from './i18n/plural.js';
import {
  CAMPAIGN_RETRO_FILE_BY_ID,
  GLOSSARY_FIX_HOURS,
  ZONE_THRESHOLDS,
  barkDesc,
  cloneData as clone,
  computeRank,
  fnv1a32,
  getContextZoneCore,
  getModePolicy,
  isCampaignRetroMode,
  resolveMode,
  shuffleDeterministic,
} from './domain-core.js';
import {
  ACTS,
  CAMPAIGN_STAGE_SLOTS,
  COMPLICATIONS,
  DOMAINS,
  EPILOGUE_TEAM_FATES,
  PERSONAS,
  SCENARIO_POOL,
  STAGE_SLOTS,
} from './scenarios.js';
import {
  DENIS_HACKS,
  MID_STAGE_EVENTS,
  OT6_SHIFT_GUARDRAIL_IDS,
  countClearedOvertimeDays,
  getOvertimeDayLabel,
  getOvertimeMilestoneTwist,
  isFreeRunVictoryLocked,
  localizeCaprice,
  localizeCompletedNode,
  localizeDenisHack,
  localizeOvertimeMilestoneTwist,
  localizeOvertimeModifiers,
  localizeRunMapDay,
  localizeRunNode,
} from './run.js';
import {
  buildDailyShareText as buildDailyShareTextCore,
  formatDailyMoveStrip as formatDailyMoveStripCore,
  localizeDailyModifier,
} from './daily.js';
import { buildDuelUrl } from './duels.js';
import { buildTomorrowPlan } from './codex.js';
import {
  BOSS_ATTACKS,
  BOSS_MASTERY_KEYS,
  BOSS_PATTERN_KEYS,
  buildBossCertificateJson,
  getBossComboBonus,
  getBossMastery,
  localizeBossAttack,
  localizeBossMove,
  resolveBossMessage,
} from './boss.js';
import { isCheckShiftStage } from './hints.js';
import { ending, releaseView } from './demo.js';
import { releaseHand, releaseLesson, releaseMapView } from './release.js';
import { isReceipt } from './receipts.js';
import { graphTargets } from './build-graph.js';
import { analyticsHand, billingHand, billingView } from './thursday.js';
import { currentTickets, manualBuild, nextTicket } from './act-one.js';
import { cartPacket, isAnalytics, isCart, isPitch } from './workshops.js';
import { projectView } from './project.js';
import { sourceReady } from './sources.js';

export const SHELF_PREVIEW_ARTIFACTS = [
  'docs_agents',
  'glossary',
  'spec',
  'tickets',
  'prototype_branch',
  'research_doc',
  'arch_candidate',
  'arch_clean',
  'wayfinder_map',
  'wizard_sh',
  'questionnaire_doc',
];

export const CURATED_SHELF_PREVIEW_OVERRIDES = {
  'pay-checkout-setup': ['docs_agents', 'glossary', 'spec', 'tickets'],
  'wh-storm-triage': ['docs_agents', 'glossary', 'tickets'],
  'wh-flaky-bug': ['glossary', 'spec'],
  'cart-oneclick-ui': ['glossary', 'prototype_branch', 'spec', 'tickets'],
  'lena-pitch-offrepo': ['research_doc'],
  'auth-middleware-debt': ['arch_candidate', 'arch_clean', 'glossary'],
  'db-zero-downtime-map': ['wayfinder_map', 'glossary', 'spec', 'tickets'],
  'ana-oauth-wall': ['questionnaire_doc', 'wizard_sh', 'glossary'],
  'pay-nightshift-pack': ['glossary', 'spec', 'tickets'],
  'pay-friday-boss': ['wayfinder_map', 'research_doc', 'prototype_branch', 'questionnaire_doc', 'wizard_sh', 'spec', 'tickets'],
};

export const DOMAIN_CONFLICT_KINDS = [
  'missing_glossary',
  'no_spec',
  'dirty_tickets',
  'review_standards',
  'review_spec',
];

export function migrateTrophyIds(ids) {
  if (!Array.isArray(ids)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of ids) {
    if (typeof raw !== 'string' || !raw) continue;
    if (!seen.has(raw)) {
      seen.add(raw);
      out.push(raw);
    }
  }
  return out;
}

export function evaluateOutcomeTrophies(view, { dailyWins = 0, dailyLiveWins, dailyStreak = 0 } = {}) {
  if (!view || (view.status !== 'won' && view.status !== 'lost')) return [];
  const earned = [];
  const isBoss = Boolean(view.boss && view.boss.active);
  const isDaily = Boolean(view.daily && view.daily.active);
  const isRun = Boolean(view.run && view.run.active);
  const fullWeek = !(view.campaign?.startStage > 1);
  const runVictoryLocked = isRun && (view.status === 'won' || isFreeRunVictoryLocked(view));
  const isWonOrLocked = view.status === 'won' || runVictoryLocked;
  const eligibleForSRank = (view.status === 'won' && isDaily) || runVictoryLocked;
  if (eligibleForSRank && view.rank && view.rank.rank === 'S') earned.push('s_rank');
  if (isWonOrLocked && fullWeek && !isBoss && !isDaily && view.trail && (view.trail.maxCleanBoundaryStreak || 0) >= 3) {
    earned.push('clean_boundary');
  }
  if (isBoss) {
    if (view.status === 'won') {
      earned.push('boss_ko');
      if (view.boss.vibecodeTriggered) earned.push('survived_vibecode');
      if (view.boss.hardcoreQualified) earned.push('no_badges_clear');
    }
  } else if (isDaily) {
    const effectiveLiveWins = typeof dailyLiveWins === 'number' ? dailyLiveWins : dailyWins;
    if (view.status === 'won' && (effectiveLiveWins >= 3 || dailyStreak >= 3)) earned.push('daily_streak_3');
  } else if (isRun) {
    if (runVictoryLocked) earned.push('run_winner');
    if (runVictoryLocked && ((view.trail && view.trail.denisHacksUsed) || 0) >= 2) earned.push('king_duct_tape');
    if ((view.run.completedNodes || []).length >= 8) earned.push('overtime_8');
  } else if (view.status === 'won' && fullWeek) {
    const trail = view.trail || {};
    const tornadoHits = trail.tornadoHits || 0;
    if (tornadoHits === 0) earned.push('zen_master');
    const hasGlossary = Array.isArray(view.shelf)
      ? view.shelf.some((item) => item && item.id === 'glossary')
      : true;
    const stageRetries = Number((view.campaign && view.campaign.stageRetries) || 0);
    const isArchitectPure = Boolean(view.campaign && view.campaign.epilogue && view.campaign.epilogue.id === 'architect')
      && hasGlossary
      && (trail.unresolvedDebt || 0) === 0
      && (trail.riskBuilds || 0) === 0
      && tornadoHits === 0
      && (trail.reviewBounces || 0) === 0
      && stageRetries === 0;
    if (isArchitectPure) earned.push('architect_pure');
  }
  return earned;
}

// --- Tutorial Wrapper (R19: 1st mistake of each unique type rolled back; repeats penalized) ---

export function createViewModelSubsystem(deps) {
  const {
    SKILLS,
    DILEMMAS,
    RETRO_UPGRADES,
    SKILL_INTRO_STAGE,
    ONRAMP_IDS,
    FLOW_IDS,
    ALL_HAND_IDS,
    hasChip,
    getCollectedRetroChipSet,
    getSynergyPerStageUses,
    getSynergyUsesLeft,
    knownSkills,
    getMaxRetroSlots,
    getEffectiveSmartMax,
    getHandoffCapK,
    getActiveDebtCount,
    getDebtTaxK,
    getRetroSalvageHealPct,
    computeShiftId,
    getNightShiftSubKey,
    coveredReport,
    getCampaignGuardrailEffectKey,
    shouldOpenCampaignRetro,
    getEligibleRetroUpgrades,
    capriceGrantsRetroBonus,
    getCompactMinK,
    getD4CompromiseFactors,
    hourCost,
    tokenCost,
    requiredInputs,
    getUnderlyingReviewRisk,
    getReviewRisk,
    getChipOriginStage,
    damageAmount,
    pickRetroChoices,
    isSingleTicketFanoutBlockedV2,
    canNightSubagentPrecheck,
    assignmentOptions,
    canSubagentHelp,
    getSubagentNetAfterK,
    isReadyForClear,
    isReadyForHandoffOut,
    isReadyForHandoffBack,
    isReadyForHandoffExternal,
    campaignForecast,
    legalActionIds,
    getPendingBuildGuaranteedHpLoss,
    buildDeadline,
    analyzeReviewFixDeadline,
    isReviewFixFatal,
    getAvailableDenisHack,
    buildCampaignRetroReason,
    status,
    getDenisHackImmediateHpLoss,
    isFinalStage,
    hasContractReview,
  } = deps;

function resolveParamValue(loc, val) {
  if (val == null) return '';
  if (typeof val !== 'object') return val;
  if (typeof val.raw === 'string') return val.raw;
  if (typeof val.unit === 'string') {
    const formatted = formatUnit(loc, val.unit, val.n);
    return val.upper ? formatted.toUpperCase() : (val.lower ? formatted.toLowerCase() : formatted);
  }
  if (typeof val.chipId === 'string') {
    const key = val.campaign && CAMPAIGN_RETRO_FILE_BY_ID[val.chipId]
      ? `campaign_guardrail_${val.chipId}_name`
      : `synergy_${val.chipId}_name`;
    const name = i18nT(loc, key);
    return val.upper ? name.toUpperCase() : (val.lower ? name.toLowerCase() : name);
  }
  if (Array.isArray(val.items)) {
    const joined = val.items
      .map((item) => resolveMsg(loc, item, typeof item === 'string' ? item : ''))
      .filter(Boolean)
      .join(typeof val.join === 'string' ? val.join : ' · ');
    return val.upper ? joined.toUpperCase() : (val.lower ? joined.toLowerCase() : joined);
  }
  if (typeof val.key === 'string') {
    const nested = resolveMsg(loc, val, val.fallback || '');
    return val.upper ? nested.toUpperCase() : (val.lower ? nested.toLowerCase() : nested);
  }
  return String(val);
}

function resolveMsg(loc, value, fallback = '', state = null) {
  if (value == null) return fallback;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && typeof value.key === 'string') {
    const rawParams = value.params;
    const resolvedParams = {};
    if (rawParams && typeof rawParams === 'object') {
      for (const [k, v] of Object.entries(rawParams)) {
        resolvedParams[k] = resolveParamValue(loc, v);
      }
    }
    if ((value.key === 'notice_clear_lost_compact' || value.key === 'notice_compact_early') && resolvedParams.minK === undefined) {
      resolvedParams.minK = state ? getCompactMinK(state) : 75;
    }
    if ((value.key === 'stamp_retro_salvage_heal' || value.key === 'notice_retro_salvage_heal' || value.key === 'bark_retro_salvage_heal') && resolvedParams.pct === undefined) {
      resolvedParams.pct = state ? getRetroSalvageHealPct(state) : 15;
    }
    if ((value.key === 'notice_clear_unneeded' || value.key === 'notice_clear_unneeded_v2' || value.key === 'notice_research_unneeded') && resolvedParams.hours === undefined) {
      resolvedParams.hours = formatUnit(loc, 'hour', 1);
    }
    const entry = getLocaleEntry(loc, value.key);
    if (typeof entry !== 'string') {
      return typeof value.fallback === 'string' ? value.fallback : fallback;
    }
    const rendered = i18nT(loc, value.key, resolvedParams);
    if (value.shortFallback && value.maxLen != null) {
      const limit = typeof value.maxLen === 'number' ? value.maxLen : value.maxLen[loc];
      if (typeof limit === 'number' && rendered.length > limit) {
        return resolveMsg(loc, value.shortFallback, rendered, state);
      }
    }
    return rendered;
  }
  return fallback;
}

function resolveBark(loc, value) {
  if (!value) return null;
  if (typeof value === 'string') return { speaker: 'matt', emotion: 'calm', text: value };
  if (typeof value === 'object') {
    const text = value.msgKey
      ? resolveMsg(loc, { key: value.msgKey, params: value.msgParams }, value.text || '')
      : (typeof value.text === 'string' ? value.text : '');
    return {
      speaker: value.speaker || 'matt',
      emotion: value.emotion || 'calm',
      text,
    };
  }
  return null;
}

const SCENARIO_BY_ID = new Map(SCENARIO_POOL.map((sc) => [sc.id, sc]));
const STAGE_SLOT_BY_ID = new Map(STAGE_SLOTS.map((sl) => [sl.id, sl]));
const COMPLICATION_IDS = new Set(COMPLICATIONS.map((c) => c.id));

function resolveLegacyStackBlockMsgKey(blk, scenarioId) {
  if (!blk || blk.msgKey) return blk ? blk.msgKey || null : null;
  if (typeof blk.id !== 'string') return null;
  const scMatch = blk.id.match(/^s\d+-b(\d+)$/);
  if (scMatch && scenarioId && SCENARIO_BY_ID.has(scenarioId)) {
    return `sc_${scenarioId}_b${scMatch[1]}`;
  }
  if (blk.id.startsWith('cmp-logs-')) return 'comp_stale-logs_block';
  if (blk.id.startsWith('cmp-risk-')) return 'comp_extra-risk-tokens_block';
  if (blk.id.startsWith('cmp-jargon-')) return 'comp_jargon-spike_block';
  if (blk.id.startsWith('gremlin-noise-')) return 'stack_gremlin_noise';
  if (blk.id.startsWith('denis-bomb-copy-')) return 'stack_denis_bomb_copy';
  if (blk.id.startsWith('ot-jargon-')) return 'stack_ot_jargon';
  return null;
}

function resolveMissionTitle(m, loc) {
  if (!m) return '';
  if (m.titleKey) return resolveMsg(loc, { key: m.titleKey, params: m.titleParams }, m.title || '');
  if (m.scenarioId && SCENARIO_BY_ID.has(m.scenarioId)) return i18nT(loc, `sc_${m.scenarioId}_title`);
  return m.title || '';
}

function resolveMissionDomainLabel(m, loc) {
  if (!m) return '';
  if (m.domainLabelKey) return i18nT(loc, m.domainLabelKey);
  if (m.domain && DOMAINS[m.domain]) return i18nT(loc, `domain_${m.domain}`);
  return m.domainLabel || '';
}

function resolveMissionDay(m, loc) {
  if (!m) return '';
  if (m.dayKey) return resolveMsg(loc, { key: m.dayKey, params: m.dayParams }, m.day || '');
  if (m.kind && STAGE_SLOT_BY_ID.has(m.kind)) return i18nT(loc, `slot_${m.kind}_day`);
  return m.day || '';
}

function resolveMissionIntro(m, loc) {
  if (!m || !m.intro) return m ? m.intro : null;
  if (m.num === 9 && m.jargonCleared && m.trailEffects?.some(e => e.id === 'fresh-glossary-start')) {
    return { ...m.intro, text: i18nT(loc, 'jargonHandled'), bark: i18nT(loc, 'jargonReady') };
  }
  const knownSc = Boolean(m.scenarioId && SCENARIO_BY_ID.has(m.scenarioId));
  const text = m.intro.textKey
    ? resolveMsg(loc, { key: m.intro.textKey, params: m.intro.textParams }, m.intro.text || '')
    : (knownSc ? i18nT(loc, `sc_${m.scenarioId}_mission`) : (m.intro.text || ''));
  const bark = m.intro.barkKey
    ? resolveMsg(loc, { key: m.intro.barkKey, params: m.intro.barkParams }, m.intro.bark || '')
    : (knownSc ? i18nT(loc, `sc_${m.scenarioId}_bark`) : (m.intro.bark || ''));
  return {
    speaker: m.intro.speaker,
    emotion: m.intro.emotion,
    text,
    bark,
  };
}

function resolveMidEventForView(ev, loc) {
  if (!ev) return null;
  const inferredKey = ev.key || (
    ev.id === 'review_defect'
      ? (ev.vector === 'Spec' ? 'review_defect_spec' : 'review_defect_standards')
      : (ev.id && MID_STAGE_EVENTS[ev.id] ? ev.id : null)
  );
  const vectorLabel = ev.vector
    ? i18nT(loc, ev.vector === 'Spec' ? 'review_vector_spec' : 'review_vector_standards')
    : undefined;
  const baseText = ev.textKey
    ? resolveMsg(loc, { key: ev.textKey, params: ev.textParams }, ev.text || '')
    : (inferredKey ? i18nT(loc, `midEvent_${inferredKey}_text`) : (ev.text || ''));
  const text = ev.glossaryProofClean
    ? `${i18nT(loc, 'review_defect_glossary_pass_prefix')}\n${baseText}`
    : baseText;
  return {
    ...clone(ev),
    eventId: ev.eventId || ev.id || inferredKey || '',
    ...(vectorLabel ? { vectorLabel } : {}),
    title: ev.titleKey
      ? resolveMsg(loc, { key: ev.titleKey, params: ev.titleParams }, ev.title || '')
      : (inferredKey ? i18nT(loc, `midEvent_${inferredKey}_title`) : (ev.title || '')),
    text,
    bark: ev.barkKey
      ? resolveMsg(loc, { key: ev.barkKey, params: ev.barkParams }, ev.bark || '')
      : (inferredKey ? i18nT(loc, `midEvent_${inferredKey}_bark`) : (ev.bark || '')),
  };
}

const SHIP_WEEK_STACK_BLOCK_STORY_KEYS = {
  'sc_pay-checkout-setup_b1': 'stackStory_pay-checkout-setup_b1',
  'sc_wh-storm-triage_b2': 'stackStory_wh-storm-triage_b2',
  'sc_wh-flaky-bug_b2': 'stackStory_wh-flaky-bug_b2',
  projectLog: 'stackStory_projectLog',
  'sc_cart-oneclick-ui_b1': 'stackStory_cart-oneclick-ui_b1',
  'sc_cart-oneclick-ui_b2': 'stackStory_cart-oneclick-ui_b2',
  'sc_cart-oneclick-ui_b3': 'stackStory_cart-oneclick-ui_b3',
  'sc_lena-pitch-offrepo_b1': 'stackStory_lena-pitch-offrepo_b1',
  'sc_lena-pitch-offrepo_b2': 'stackStory_lena-pitch-offrepo_b2',
  'sc_lena-pitch-offrepo_b3': 'stackStory_lena-pitch-offrepo_b3',
  'sc_auth-middleware-debt_b1': 'stackStory_auth-middleware-debt_b1',
  'sc_auth-middleware-debt_b2': 'stackStory_auth-middleware-debt_b2',
  'sc_db-zero-downtime-map_b1': 'stackStory_db-zero-downtime-map_b1',
  'sc_db-zero-downtime-map_b2': 'stackStory_db-zero-downtime-map_b2',
  'sc_ana-oauth-wall_b1': 'stackStory_ana-oauth-wall_b1',
  'sc_ana-oauth-wall_b2': 'stackStory_ana-oauth-wall_b2',
  'sc_pay-nightshift-pack_b2': 'stackStory_pay-nightshift-pack_b2',
  'sc_pay-nightshift-pack_b3': 'stackStory_pay-nightshift-pack_b3',
  projectArchive: 'stackStory_projectArchive',
  'sc_pay-friday-boss_b1': 'stackStory_pay-friday-boss_b1',
  'sc_pay-friday-boss_b2': 'stackStory_pay-friday-boss_b2',
  'sc_pay-friday-boss_b3': 'stackStory_pay-friday-boss_b3',
};

const SHIP_WEEK_BRIEF_STORY_BY_SCENARIO = {
  'pay-checkout-setup': 'stackStory_pay-checkout-setup_b1',
  'wh-storm-triage': 'stackStory_wh-storm-triage_b2',
  'wh-flaky-bug': 'stackStory_wh-flaky-bug_b2',
  'cart-oneclick-ui': 'stackStory_cart-oneclick-ui_b3',
  'lena-pitch-offrepo': 'stackStory_lena-pitch-offrepo_b3',
  'auth-middleware-debt': 'stackStory_auth-middleware-debt_b2',
  'db-zero-downtime-map': 'stackStory_db-zero-downtime-map_b2',
  'ana-oauth-wall': 'stackStory_ana-oauth-wall_b2',
  'pay-nightshift-pack': 'stackStory_pay-nightshift-pack_b3',
  'pay-friday-boss': 'stackStory_pay-friday-boss_b3',
};

function resolveStackBlockStory(blk, loc, scenarioId = null, policy = null) {
  if (!blk || !policy || !policy.projectHistory) return '';
  if (blk.compacted || blk.kind === 'tornado') return '';
  const msgKey = blk.msgKey || resolveLegacyStackBlockMsgKey(blk, scenarioId);
  let storyKey = msgKey ? SHIP_WEEK_STACK_BLOCK_STORY_KEYS[msgKey] : null;
  if (!storyKey && (msgKey === 'projectBriefLabel' || msgKey === 'pitchRestore') && scenarioId) {
    storyKey = SHIP_WEEK_BRIEF_STORY_BY_SCENARIO[scenarioId] || null;
  }
  if (!storyKey || typeof getLocaleEntry(loc, storyKey) !== 'string') return '';
  return i18nT(loc, storyKey);
}

function resolveStackBlockLabel(blk, loc, scenarioId = null) {
  if (!blk) return '';
  if (blk.msgKey) {
    return resolveMsg(loc, { key: blk.msgKey, params: blk.msgParams }, blk.label || '');
  }
  const inferred = resolveLegacyStackBlockMsgKey(blk, scenarioId);
  if (inferred && typeof getLocaleEntry(loc, inferred) === 'string') {
    return i18nT(loc, inferred);
  }
  return typeof blk.label === 'string' ? blk.label : '';
}

function resolveTrailEffect(tr, loc) {
  if (!tr) return null;
  if (tr.msgKey) {
    return {
      ...tr,
      label: resolveMsg(loc, { key: tr.msgKey, params: tr.msgParams }, tr.label || ''),
    };
  }
  return { ...tr, label: typeof tr.label === 'string' ? tr.label : '' };
}

function computeShift(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const id = computeShiftId(S);
  return {
    id,
    label: i18nT(loc, id === 'night' ? 'shiftNight' : 'shiftDay'),
    subtitle: i18nT(loc, id === 'night' ? getNightShiftSubKey(S) : 'shiftDaySub'),
  };
}

function domainConflictParam(S, kind) {
  return { key: `conflict_dom_${resolveShelfDomain(S)}_${kind}` };
}

function resolveShelfDomain(S) {
  const m = S.mission || {};
  if (m.domain && DOMAINS[m.domain]) return m.domain;
  const sc = m.scenarioId ? SCENARIO_BY_ID.get(m.scenarioId) : null;
  if (sc && sc.domain && DOMAINS[sc.domain]) return sc.domain;
  return 'payments';
}

function buildShelfItemMeta(S, loc, itemId, extra = {}) {
  const sh = S.shelf || {};
  const m = S.mission || {};
  const scId = m.scenarioId || '';
  const domId = resolveShelfDomain(S);

  if (itemId.startsWith('chip-')) {
    const chipId = itemId.slice(5);
    const stageNum = Number((m && m.num) || (S.stage + 1) || 1);
    const originStage = extra.originStage || getChipOriginStage(S, chipId);
    const triggeredThisStage = Boolean(extra.triggeredThisStage);
    const roleKey = `shelf_role_guardrail_${chipId}`;
    const roleBase = typeof getLocaleEntry(loc, roleKey) === 'string' ? i18nT(loc, roleKey) : '';
    const originText = originStage
      ? i18nT(loc, 'shelf_guardrail_origin_stage', { stage: originStage })
      : i18nT(loc, 'shelf_guardrail_origin_repo');
    const trigNote = triggeredThisStage ? ` · ${i18nT(loc, 'shelf_guardrail_triggered_stage')}` : '';
    const role = `${originText} · ${roleBase}${trigNote}`;
    let prevKey = `shelf_prev_guardrail_${chipId}`;
    if (chipId==='spec_fanout' && S.project && stageNum>=9) prevKey='contractGuard';
    else if (chipId === 'spec_fanout' && stageNum < 9) {
      prevKey = 'shelf_prev_guardrail_spec_fanout_pre9';
    } else if (chipId === 'fresh_glossary' && stageNum < 5) {
      prevKey = 'shelf_prev_guardrail_fresh_glossary_pre5';
    }
    const preview = typeof getLocaleEntry(loc, prevKey) === 'string' ? i18nT(loc, prevKey) : '';
    return { role, preview };
  }

  if (itemId.startsWith('bomb-')) {
    const bombId = itemId.slice(5);
    const cmdKey = `denisHack_${bombId}_cmd`;
    const descKey = `denisHack_${bombId}_bombDesc`;
    const cmd = typeof getLocaleEntry(loc, cmdKey) === 'string' ? i18nT(loc, cmdKey) : bombId;
    const desc = typeof getLocaleEntry(loc, descKey) === 'string' ? i18nT(loc, descKey) : '';
    const inRun = Boolean(S && S.run && S.run.active);
    const unrehab = Math.max(0, ((S && S.trail && S.trail.denisHacksUsed) || 0) - ((S && S.trail && S.trail.denisHacksRehabilitated) || 0));
    const prevKey = inRun
      ? (unrehab <= 1 ? 'shelf_prev_bomb_run_rehab_s' : 'shelf_prev_bomb_run_rehab')
      : 'shelf_prev_bomb_template';
    return {
      role: i18nT(loc, 'shelf_role_bomb'),
      preview: i18nT(loc, prevKey, { cmd, desc }),
    };
  }

  const artKey = itemId.replace(/-/g, '_');
  const roleKey = `shelf_role_${artKey}`;
  const role = typeof getLocaleEntry(loc, roleKey) === 'string' ? i18nT(loc, roleKey) : '';
  if (S.project && scId === 'wh-flaky-bug' && artKey === 'glossary') {
    const glossary = S.project.materials.findLast(x=>x.name==='GLOSSARY.md');
    if (glossary) return {role,preview:'# GLOSSARY.md\n'+i18nT(loc,glossary.detailKey).split(/(?<=\.) /).join('\n')};
  }
  if (S.project && scId === 'wh-storm-triage' && artKey === 'tickets') {
    const lines = ['HOOKS-201 · '+i18nT(loc,'inboxQueue')];
    lines.push(m.triaged ? 'HOOKS-202 · '+i18nT(loc,'inboxRetry') : i18nT(loc,'inboxExamples'));
    return {role,preview:lines.flatMap(line=>line.split(/(?<=\.) /)).join('\n')};
  }
  if (S.project && scId === 'pay-checkout-setup') {
    const keys = {docs_agents:['projectSetup'], glossary:['projectTerms','projectCheckout'], spec:['projectSpec']}[artKey];
    if (artKey === 'tickets') return {role,preview:'# TICKETS · SPEC.md\nPAY-101 · '+i18nT(loc,'paySuccess')+'\nPAY-102 · '+i18nT(loc,'payDecline')+'\nPAY-101 → PAY-102'};
    if (keys) return {role, preview:'# '+itemId+'\n'+keys.flatMap(key => i18nT(loc,key).split(/(?<=\.) /)).join('\n')};
  }

  const params = {
    adr: sh.adrCount || 0,
    done: sh.ticketsDoneCount || 0,
    total: sh.ticketsTotal || 0,
  };

  if (itemId === 'wayfinder-map' && extra.wayfinder) {
    const wf = extra.wayfinder;
    const destLabel = wf.destination === 'inplace' ? i18nT(loc, 'wayfinderDestInplace') : i18nT(loc, 'wayfinderDestSpec');
    const scKey = scId ? `shelf_prev_sc_${scId}_wayfinder_map` : null;
    const domKey = `shelf_prev_dom_${domId}_wayfinder_map`;
    const baseText = (scKey && typeof getLocaleEntry(loc, scKey) === 'string')
      ? i18nT(loc, scKey, params)
      : i18nT(loc, domKey, params);
    const baseLines = baseText.split('\n').filter((l) => l.trim().length > 0);
    const header = baseLines[0] || '# wayfinder:map';
    const autoTag = i18nT(loc, 'wf_auto_tag');
    const decisions = extra.localizedDecisions || [];
    const decList = decisions.length > 0
      ? decisions.map((d) => `${d.outcome || d.title}${d.autoResolved ? ` (${autoTag})` : ''}`).join('; ')
      : '—';
    const decLine = i18nT(loc, 'wf_preview_decisions', { list: decList });
    const ticketLines = (extra.localizedTickets || []).slice(0, 4).map((tk) => {
      const typeLabel = tk.typeLabel || (tk.type ? localizeWayfinderBranchType(tk.type, loc) : '');
      const typeTag = typeLabel ? `[${typeLabel}] ` : '';
      const mark = tk.resolved ? 'x' : ' ';
      const autoNote = tk.status === 'auto_resolved' ? ` (${autoTag})` : '';
      return `- [${mark}] ${typeTag}${tk.title}${autoNote}`;
    });
    const activeFog = (extra.localizedFog || []).filter((f) => f.status === 'fog');
    const fogList = activeFog.length > 0
      ? activeFog.map((f) => f.title).join('; ')
      : i18nT(loc, 'wf_fog_cleared_short');
    const fogLine = i18nT(loc, 'wf_preview_fog', { list: fogList });
    const oosList = extra.localizedOutOfScope || [];
    const oosText = oosList.length > 0
      ? oosList.map((o) => (o.hoursSaved > 0 ? `${o.title} (+${formatUnit(loc, 'hour', o.hoursSaved)})` : o.title)).join('; ')
      : '—';
    const oosLine = i18nT(loc, 'wf_preview_oos', { list: oosText });
    const destLine = i18nT(loc, 'wf_preview_destination', { dest: destLabel });
    const merged = [header, destLine, decLine, ...ticketLines, fogLine, oosLine];
    return { role, preview: merged.slice(0, 8).join('\n') };
  }

  const scKey = scId ? `shelf_prev_sc_${scId}_${artKey}` : null;
  const domKey = `shelf_prev_dom_${domId}_${artKey}`;
  let preview = (scKey && typeof getLocaleEntry(loc, scKey) === 'string')
    ? i18nT(loc, scKey, params)
    : (typeof getLocaleEntry(loc, domKey) === 'string' ? i18nT(loc, domKey, params) : '');

  if (S.mission.graph && itemId==='tickets') {
    const graph = S.mission.graph;
    return {role,preview:graph.nodes.map(node=>{
      const done = graph.jobs.some(job=>job.ticket===node.id);
      return (done?'✓ ':'○ ')+node.id+' · '+i18nT(loc,node.label)+(node.needs.length?' ← '+node.needs.join(' + '):'');
    }).join('\n')};
  }
  if (isReceipt(S) && S.mission.receipt && ['glossary','spec'].includes(itemId)) {
    return {role,preview:i18nT(loc,S.mission.receipt.key)};
  }
  if (m.release) {
    const r=m.release;
    const key={'research-doc':'relFacts','questionnaire-doc':r.pending?'relWaiting':r.latest,
      'prototype-branch':'relConfirm','wizard-sh':'relGrant',spec:'relSpec'}[itemId];
    if (key) return {role,preview:i18nT(loc,key)};
  }
  if (S.mission.auth && itemId === 'research-doc') return {role,preview:i18nT(loc,'authFacts')};
  if (S.mission.auth && itemId === 'glossary') {
    return {role,preview:S.mission.auth.adr ? ['authTerms','authADR'].map(k => i18nT(loc,k)).join('\n') :
      i18nT(loc,S.project.materials.findLast(x => x.name === 'GLOSSARY.md')?.detailKey || 'projectTerms')};
  }
  if (isAnalytics(S) && itemId === 'glossary') {
    return {role,preview:i18nT(loc,S.mission.definition ? 'churnFormula' : 'churnNeed')};
  }
  if (isAnalytics(S) && itemId === 'questionnaire-doc') {
    return {role,preview:[i18nT(loc,'surveyDraft'),i18nT(loc,S.mission.questionnaireDone ? 'surveyAnswer' : 'surveyWaiting')].join('\n')};
  }
  if (isCart(S) && S.mission.cart?.rule && ['glossary','spec'].includes(itemId)) {
    const cart = S.mission.cart;
    const spec = S.project.materials.find(item => item.id === cart.spec);
    const lines = [cart.rule,'couponInvalidRule'];
    if (itemId === 'spec' && spec) lines.push(spec.detailKey);
    return {role,preview:[...new Set(lines)].map(key => i18nT(loc,key)).join('\n')};
  }
  if (isCart(S) && itemId === 'prototype-branch' && S.mission.cart) {
    preview = ['couponSandbox', S.project.materials.find(x => x.id === S.mission.cart.trial)?.detailKey || 'couponObserved', 'couponDecision']
      .map(key => i18nT(loc,key)).join('\n');
  }
  if (itemId === 'tickets' && preview && params.total) {
    const [header, ...rows] = preview.split('\n');
    const tasks = rows.filter(row => row.startsWith('- [ ]')).slice(0, params.total)
      .map((row, i) => i < params.done ? row.replace('[ ]', '[x]') : row);
    preview = [header, ...tasks, i18nT(loc, manualBuild(S) ? 'manualSerialRule' : 'ticketsSerialRule')].join('\n');
  }

  if (
    itemId === 'glossary'
    && S.mission
    && S.mission.glossaryChoiceId === 'cart_coupon_replace'
    && (sh.glossaryWording === 'precise' || sh.glossaryWording === 'vague')
  ) {
    const chosenLine = i18nT(loc, sh.glossaryWording === 'precise' ? 'glossary_choice_cart_precise_line' : 'glossary_choice_cart_vague_line');
    const lines = preview.split('\n').filter((l) => l.trim().length > 0);
    const trimmed = lines.slice(0, 7);
    trimmed.push(i18nT(loc, 'glossaryEntry', { rule: chosenLine }));
    preview = trimmed.join('\n');
  }

  return { role, preview };
}

const WF_BRANCH_TYPE_KEYS = {
  research: 'wf_type_research',
  grilling: 'wf_type_grilling',
  prototype: 'wf_type_prototype',
  task: 'wf_type_task',
};

function localizeWayfinderBranchType(type, loc) {
  const key = WF_BRANCH_TYPE_KEYS[type] || WF_BRANCH_TYPE_KEYS.task;
  return i18nT(loc, key);
}

// The incoming ticket is separate from any generated implementation graph.
function hasAccessTicket(S) {
  return Boolean(S.mission?.auth?.task);
}

function getShelfItems(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const sh = S.shelf || {};
  const items = [];
  if (sh.docsAgents) items.push({ id: 'docs-agents', code: 'docs/agents', label: i18nT(loc, 'shelf_docs_agents'), scope: 'repo', status: 'done', ...buildShelfItemMeta(S, loc, 'docs-agents') });
  if (sh.glossary) items.push({ id: 'glossary', code: 'GLOSSARY.md', label: i18nT(loc, 'shelf_glossary', { n: sh.adrCount }), scope: 'repo', status: 'done', ...buildShelfItemMeta(S, loc, 'glossary') });
  if (hasAccessTicket(S)) {
    const m = S.mission;
    const delivered = m.retroWindow || m.prMerged;
    const ticket = S.project?.materials.find(item => item.id === m.auth?.task);
    items.push({
      id:'auth-ticket', code:ticket?.name || 'AUTH-42', scope:'tracker', status:delivered?'done':'active',
      label:i18nT(loc, delivered ? 'authDelivered' : m.archPlanned ? 'authAgreed' : 'authTicketLabel'),
      role:i18nT(loc,'authTicketOwner'),
      preview:i18nT(loc,ticket?.detailKey || 'authCriteria'),
    });
  }
  if (sh.archDebtCleared) {
    const localMud = Boolean(S.mission && S.mission.mudDebt && !S.mission.archRefactored);
    items.push({
      id: 'arch-clean',
      code: 'Deep Module',
      label: i18nT(loc, localMud ? 'shelf_arch_clean_local' : 'shelf_arch_clean'),
      scope: 'repo',
      status: localMud ? 'pending' : 'done',
      ...buildShelfItemMeta(S, loc, 'arch-clean'),
    });
  } else if (sh.archCandidates && sh.archCandidates.length > 0) {
    const lastCand = sh.archCandidates[sh.archCandidates.length - 1];
    items.push({
      id: 'arch-candidate',
      code: 'arch-report.html',
      label: resolveMsg(loc, lastCand, i18nT(loc, 'shelf_arch_candidate_default')),
      scope: 'repo',
      status: 'pending',
      ...buildShelfItemMeta(S, loc, 'arch-candidate'),
    });
  }
  if (sh.researchDoc) items.push({ id: 'research-doc', code: 'research.md', label: i18nT(loc, 'shelf_research_doc'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'research-doc') });
  if (sh.questionnaireDoc) items.push({ id: 'questionnaire-doc', code: 'to-questionnaire.md', label: i18nT(loc, isAnalytics(S) && !S.mission.questionnaireDone ? 'surveySent' : 'shelf_questionnaire_doc'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'questionnaire-doc') });
  if (sh.wayfinderMap) {
    const wf = sh.wayfinderMap;
    const scId = S.mission && S.mission.scenarioId;
    const knownSc = scId ? SCENARIO_BY_ID.get(scId) : null;
    const resolveWfText = (entry, fallbackIdx = -1) => {
      if (entry.titleKey) {
        return resolveMsg(loc, { key: entry.titleKey, params: entry.titleParams }, entry.title || '');
      }
      if (knownSc && fallbackIdx >= 0) {
        const inferredKey = knownSc.wayfinder ? `sc_${knownSc.id}_wf_${fallbackIdx + 1}` : `shelf_wf_default_${fallbackIdx + 1}`;
        if (typeof getLocaleEntry(loc, inferredKey) === 'string') {
          return i18nT(loc, inferredKey);
        }
      }
      return entry.title || '';
    };
    const localizedTickets = Array.isArray(wf.tickets)
      ? wf.tickets.map((tk, idx) => {
        const type = tk.type || 'task';
        return {
          ...tk,
          type,
          typeLabel: localizeWayfinderBranchType(type, loc),
          status: tk.status || (tk.resolved ? 'resolved' : 'open'),
          resolved: Boolean(tk.resolved || tk.status === 'resolved' || tk.status === 'auto_resolved'),
          title: resolveWfText(tk, idx),
        };
      })
      : [];
    const resolveWfOutcome = (entry) => {
      if (entry.outcomeKey && typeof getLocaleEntry(loc, entry.outcomeKey) === 'string') {
        return i18nT(loc, entry.outcomeKey, entry.outcomeParams || {});
      }
      if (entry.titleKey && typeof getLocaleEntry(loc, `${entry.titleKey}_out`) === 'string') {
        return i18nT(loc, `${entry.titleKey}_out`);
      }
      return entry.outcome || resolveWfText(entry);
    };
    const localizedDecisions = Array.isArray(wf.decisionsSoFar)
      ? wf.decisionsSoFar.map((d) => ({
        ...d,
        title: resolveWfText(d),
        outcome: resolveWfOutcome(d),
      }))
      : [];
    const localizedFog = Array.isArray(wf.fogOfWar)
      ? wf.fogOfWar.map((f) => ({
        ...f,
        title: resolveWfText(f),
      }))
      : [];
    const localizedOutOfScope = Array.isArray(wf.outOfScope)
      ? wf.outOfScope.map((o) => ({
        ...o,
        title: resolveWfText(o),
      }))
      : [];
    items.push({
      id: 'wayfinder-map',
      code: 'wayfinder:map',
      label: i18nT(loc, 'shelf_wayfinder_map', { resolved: wf.resolved, total: wf.total }),
      scope: 'stage',
      status: wf.resolved >= wf.total ? 'done' : 'pending',
      tickets: localizedTickets,
      decisionsSoFar: localizedDecisions,
      fogOfWar: localizedFog,
      outOfScope: localizedOutOfScope,
      hoursSavedTotal: Number(wf.hoursSavedTotal || 0),
      destination: wf.destination,
      ...buildShelfItemMeta(S, loc, 'wayfinder-map', {
        wayfinder: wf,
        localizedTickets,
        localizedDecisions,
        localizedFog,
        localizedOutOfScope,
      }),
    });
  }
  if (sh.prototypeBranch) items.push({ id: 'prototype-branch', code: 'prototype/', label: i18nT(loc, 'shelf_prototype_branch'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'prototype-branch') });
  if (sh.spec) items.push({ id: 'spec', code: 'SPEC.md', label: i18nT(loc, 'shelf_spec'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'spec') });
  if (sh.tickets) {
    items.push({
      id: 'tickets',
      code: 'TICKETS',
      label: i18nT(loc, 'shelf_tickets', { done: sh.ticketsDoneCount, total: sh.ticketsTotal }),
      scope: 'stage',
      status: sh.ticketsDoneCount >= sh.ticketsTotal ? 'done' : 'active',
      ...buildShelfItemMeta(S, loc, 'tickets'),
    });
  }
  if (sh.wizardScript) items.push({ id: 'wizard-sh', code: 'wizard.sh', label: i18nT(loc, 'shelf_wizard_sh'), scope: 'stage', status: 'done', ...buildShelfItemMeta(S, loc, 'wizard-sh') });
  for (const bombId of (sh.denisBombs || [])) {
    const h = DENIS_HACKS.find((x) => x.id === bombId);
    if (h) {
      const bombEntry = getLocaleEntry(loc, `denisHack_${bombId}_bombLabel`);
      const cmdEntry = getLocaleEntry(loc, `denisHack_${bombId}_cmd`);
      items.push({
        id: `bomb-${bombId}`,
        code: typeof cmdEntry === 'string' ? cmdEntry : h.cmd,
        label: typeof bombEntry === 'string' ? bombEntry : h.bombLabel,
        scope: 'repo',
        status: 'bomb',
        ...buildShelfItemMeta(S, loc, `bomb-${bombId}`),
      });
    }
  }
  const campaignRetro = isCampaignRetroMode(S);
  const triggeredStepSet = new Set((S.synergyState && S.synergyState.triggeredThisStep) || []);
  const triggeredStageSet = new Set((S.synergyState && S.synergyState.triggeredThisStage) || []);
  for (const chipId of (sh.retroChips || [])) {
    const chip = RETRO_UPGRADES.find((u) => u.id === chipId);
    if (chip) {
      if (campaignRetro && CAMPAIGN_RETRO_FILE_BY_ID[chip.id]) {
        const locChip = localizeRetroChip(chip, loc, S);
        const originStage = getChipOriginStage(S, chip.id);
        const triggeredThisStage = triggeredStageSet.has(chip.id) || triggeredStepSet.has(chip.id);
        items.push({
          id: `chip-${chip.id}`,
          chipId: chip.id,
          code: CAMPAIGN_RETRO_FILE_BY_ID[chip.id],
          label: locChip ? locChip.name : i18nT(loc, `synergy_${chip.id}_name`),
          scope: 'repo',
          status: 'done',
          isGuardrailFile: true,
          originStage,
          triggeredThisStep: triggeredStepSet.has(chip.id),
          triggeredThisStage,
          ...buildShelfItemMeta(S, loc, `chip-${chip.id}`, { chip, originStage, triggeredThisStage }),
        });
      } else {
        items.push({
          id: `chip-${chip.id}`,
          code: '/retro',
          label: i18nT(loc, `synergy_${chip.id}_name`),
          scope: 'repo',
          status: chip.cursed ? 'cursed' : 'done',
        });
      }
    }
  }
  return items;
}

function retroStripFeedback(S, loc) {
  const { key, params } = S.lastConsequence || {};
  if (key === 'notice_retro_campaign_installed' || key === 'notice_retro_log_campaign_installed') {
    const consequence = resolveMsg(loc, params?.effect);
    return consequence ? { consequence, bark: null } : null;
  }
  if (key === 'notice_retro_installed' || key === 'notice_retro_replaced'
    || key === 'notice_retro_log_installed' || key === 'notice_retro_log_replaced') {
    const id = params?.name?.chipId;
    if (!id) return null;
    return {
      consequence: `${i18nT(loc, `synergy_${id}_effect`)}.`,
      bark: params.replaced
        ? resolveBark(loc, barkDesc('matt', 'approve', 'retroReplacement', { replaced: params.replaced }))
        : null,
    };
  }
  return null;
}

function localizeRetroChip(def, loc, S = null) {
  if (!def) return null;
  if (S && isCampaignRetroMode(S) && CAMPAIGN_RETRO_FILE_BY_ID[def.id]) {
    const stageNum = Number((S.mission && S.mission.num) || (S.stage + 1) || 1);
    const effectKey = S.project && def.id==='spec_fanout' && stageNum>=9
      ? 'contractGuard' : getCampaignGuardrailEffectKey(def.id, stageNum);
    return {
      ...def,
      envFile: CAMPAIGN_RETRO_FILE_BY_ID[def.id],
      rarity: null,
      cursed: false,
      perStageUses: getSynergyPerStageUses(S, def),
      name: i18nT(loc, `campaign_guardrail_${def.id}_name`),
      effect: i18nT(loc, effectKey),
      principle: S.project && S.mission.scenarioId === 'wh-flaky-bug'
        ? i18nT(loc,def.id === 'tdd_seams' ? 'raceCi' : 'raceReview')
        : i18nT(loc, `campaign_guardrail_${def.id}_principle`),
      bark: def.bark
        ? {
          speaker: def.bark.speaker,
          emotion: def.bark.emotion,
          text: i18nT(loc, `campaign_guardrail_${def.id}_bark`),
        }
        : null,
    };
  }
  const isCursed = Boolean(def.cursed || def.rarity === 'cursed');
  const benefitKey = `synergy_${def.id}_benefit`;
  const tradeoffKey = `synergy_${def.id}_tradeoff`;
  const benefitVal = isCursed ? i18nT(loc, benefitKey) : '';
  const tradeoffVal = isCursed ? i18nT(loc, tradeoffKey) : '';
  return {
    ...def,
    name: i18nT(loc, `synergy_${def.id}_name`),
    effect: i18nT(loc, `synergy_${def.id}_effect`),
    ...(benefitVal && benefitVal !== benefitKey ? { benefit: benefitVal } : {}),
    ...(tradeoffVal && tradeoffVal !== tradeoffKey ? { tradeoff: tradeoffVal } : {}),
    bark: def.bark
      ? {
        speaker: def.bark.speaker,
        emotion: def.bark.emotion,
        text: i18nT(loc, `synergy_${def.id}_bark`),
      }
      : null,
  };
}

function localizeDilemma(def, loc) {
  if (!def) return null;
  return {
    ...def,
    title: i18nT(loc, `dilemma_${def.id}_title`),
    summary: i18nT(loc, `dilemma_${def.id}_summary`),
  };
}

function localizePersona(p, loc) {
  const base = p || PERSONAS[0];
  const id = base.id || 'default';
  const entry = (field, fallback) => {
    const val = getLocaleEntry(loc, `persona_${id}_${field}`);
    return typeof val === 'string' ? val : (fallback || '');
  };
  return {
    ...base,
    name: entry('name', base.name),
    role: entry('role', base.role),
    unlockHint: entry('unlockHint', base.unlockHint),
    bonus: entry('bonus', base.bonus),
    tradeoff: entry('tradeoff', base.tradeoff),
  };
}

function localizeComicStrip(strip, loc) {
  if (!strip || !strip.id) return null;
  const entry = getLocaleEntry(loc, `strips.${strip.id}`);
  const day = entry && typeof entry.day === 'string' ? entry.day : (strip.day || '');
  const title = entry && typeof entry.title === 'string' ? entry.title : (strip.title || '');
  return {
    ...strip,
    day,
    title,
  };
}

function localizeEpilogue(ep, loc) {
  if (!ep) return null;
  const archId = ep.id || 'architect';
  const lookup = (key, fallbackKey, rawFallback) => {
    if (key) {
      const val = getLocaleEntry(loc, key);
      if (typeof val === 'string') return val;
    }
    if (fallbackKey) {
      const val = getLocaleEntry(loc, fallbackKey);
      if (typeof val === 'string') return val;
    }
    return rawFallback || '';
  };
  return {
    ...ep,
    title: lookup(ep.titleKey, `epilogue_${archId}_title`, ep.title),
    badge: lookup(ep.badgeKey, `epilogue_${archId}_badge`, ep.badge),
    summary: lookup(ep.summaryKey, `epilogue_${archId}_summary`, ep.summary),
    bark: lookup(ep.barkKey, `epilogue_${archId}_bark`, ep.bark),
  };
}

function localizeEpilogueTeamFates(ep, loc) {
  if (!ep) return null;
  const archId = EPILOGUE_TEAM_FATES[ep.id] ? ep.id : 'architect';
  const baseList = EPILOGUE_TEAM_FATES[archId] || EPILOGUE_TEAM_FATES.architect;
  return baseList.map((f) => {
    const entry = getLocaleEntry(loc, `epilogue_fate_${archId}_${f.speaker}`);
    return {
      speaker: f.speaker,
      text: typeof entry === 'string' ? entry : f.text,
    };
  });
}

function getActiveSynergies(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const owned = (S.shelf && S.shelf.retroChips) || [];
  const triggered = (S.synergyState && S.synergyState.triggeredThisStep) || [];
  const triggeredStage = (S.synergyState && S.synergyState.triggeredThisStage) || [];
  const isOt6OrPre = Boolean(
    S.run && S.run.active
    && ((S.run.overtimeDay || 0) >= 6 || (S.mission && S.mission.preOt6Rebuild) || (S.mission && S.mission.freeActionsCap === 0)),
  );
  return owned.map((id) => {
    const def = RETRO_UPGRADES.find((u) => u.id === id);
    if (!def) return null;
    const locDef = localizeRetroChip(def, loc, S);
    const ot6Shifted = Boolean(isOt6OrPre && OT6_SHIFT_GUARDRAIL_IDS.has(id));
    return {
      id: locDef.id,
      name: locDef.name,
      effect: locDef.effect,
      ...(locDef.envFile ? { envFile: locDef.envFile } : {}),
      ...(locDef.principle ? { principle: locDef.principle } : {}),
      rarity: locDef.rarity,
      cursed: Boolean(locDef.cursed),
      ot6Shifted,
      ot6EffectNote: ot6Shifted ? i18nT(loc, `synergy_${id}_ot6_note`) : '',
      perStageUses: getSynergyPerStageUses(S, def),
      usesLeft: getSynergyUsesLeft(S, id),
      triggeredThisStep: triggered.includes(id),
      triggeredThisStage: triggeredStage.includes(id),
      bark: locDef.bark,
    };
  }).filter(Boolean);
}

// --- Cost & Risk Calculations (Exact Hour & Token Costs with Synergies!) ---

const V2_LEARN_COPY_KEYS = {
  compact: { when: 'learn_compact_when_v2', not: 'learn_compact_not_v2' },
  handoff: { when: 'learn_handoff_when_v2' },
  subagent: { when: 'learn_subagent_when_v2', not: 'learn_subagent_not_v2' },
  prototype: { not: 'learn_prototype_not_v2' },
  'grill-me': { not: 'learn_grill-me_not_v2' },
  implement: { when: 'learn_implement_when_v2' },
  'code-review': { not: 'learn_code-review_not_v2' },
  review_fix: { when: 'learn_review_fix_when_v2', not: 'learn_review_fix_not_v2' },
};

function resolveLearnCopyKey(S, actId, field, loc = 'en') {
  const rawId = String(actId || '');
  const isWfPick = rawId.startsWith('wayfinder_pick_');
  const fallbackId = isWfPick ? 'wayfinder' : rawId;

  if (field === 'stage') {
    if (!S || !getModePolicy(S).projectHistory) return null;
    if (S.mission?.release) {
      const relKey = releaseLesson(rawId, 'stage');
      if (relKey) return relKey;
    }
    if (isAnalytics(S) && rawId === 'wizard') return 'stageCtx_ana_wizard';
    if (isAnalytics(S) && rawId === 'questionnaire') return 'stageCtx_ana_questionnaire';
    if (rawId === 'grill-me' && isPitch(S)) return 'pitchBrief';
    if (isAnalytics(S) && rawId === 'handoff') return 'churnNeed';
    if (S.mission?.billing && isWfPick) return 'billBranchCtx';
    if (S.mission?.billing && rawId === 'wayfinder') return 'billIntro';
    if (rawId === 'handoff' && isCart(S)) return 'kitWhen';
    if (rawId === 'prototype' && isCart(S)) return 'couponTry';
    if (rawId === 'implement' && manualBuild(S)) return 'manualAdvice';
    if (rawId === 'subagent') return 'projectWhen';
    if (rawId === 'review_fix' && S.mission?.graph) return 'reviewChoiceHelpBodyV2';
    if (rawId === 'implement-spec') return 'graphRun';
    if (rawId === 'diagnose') return 'projectDiagnostic';
    if (rawId === 'triage' && S.mission?.scenarioId === 'wh-storm-triage') return 'inboxWhen';
    return null;
  }

  if (field === 'when' && S && getModePolicy(S).projectHistory) {
    if ((S.mission?.billing || S.mission?.release) && (rawId === 'wayfinder' || isWfPick)) {
      return 'billWayfinderWhen';
    }
  }

  if (field === 'not' && S && getModePolicy(S).projectHistory) {
    if ((S.mission?.billing || S.mission?.release) && (rawId === 'wayfinder' || isWfPick)) {
      return 'billWayfinderNot';
    }
    if (S.mission?.release) {
      const relNot = releaseLesson(rawId, 'not');
      if (relNot) return relNot;
    }
    if (rawId === 'implement' && manualBuild(S)) return 'manualAvoid';
    if (rawId === 'subagent') return 'projectSubagentNot';
    if (rawId === 'triage') return 'inboxAvoid';
  }

  const baseKey = `learn_${fallbackId}_${field}`;
  if (S && getModePolicy(S).focusedTable) {
    const v2Key = V2_LEARN_COPY_KEYS[fallbackId] && V2_LEARN_COPY_KEYS[fallbackId][field];
    if (v2Key && typeof getLocaleEntry(loc, v2Key) === 'string') return v2Key;
  }
  return baseKey;
}

const STAGE_CARD_EFFECT_KEYS = {
  'wh-storm-triage': {
    triage: 'cardStageFx_s2_triage',
    implement: 'cardStageFx_s2_implement',
  },
  'wh-flaky-bug': {
    diagnose: 'cardStageFx_s3_diagnose',
    subagent: 'cardStageFx_s3_subagent',
  },
  'cart-oneclick-ui': {
    prototype: 'cardStageFx_s4_prototype',
    grill: 'cardStageFx_s4_grill',
  },
  'lena-pitch-offrepo': {
    'grill-me': 'cardStageFx_s5_grill-me',
    grill: 'cardStageFx_s5_grill',
    'deliver-plan': 'cardStageFx_s5_deliver-plan',
  },
  'auth-middleware-debt': {
    research: 'cardStageFx_s6_research',
    arch: 'cardStageFx_s6_arch',
    implement: 'cardStageFx_s6_implement',
  },
  'db-zero-downtime-map': {
    wayfinder: 'cardStageFx_s7_wayfinder',
    'to-spec': 'cardStageFx_s7_to-spec',
  },
  'ana-oauth-wall': {
    questionnaire: 'cardStageFx_s8_questionnaire',
    wizard: 'cardStageFx_s8_wizard',
    'await-reply': 'cardStageFx_s8_await',
    handoff: 'cardStageFx_s8_handoff',
  },
  'pay-nightshift-pack': {
    subagent: 'cardStageFx_s9_subagent',
    'implement-spec': 'cardStageFx_s9_implement-spec',
  },
  'pay-friday-boss': {
    research: 'cardStageFx_s10_research',
    questionnaire: 'cardStageFx_s10_questionnaire',
    'await-reply': 'cardStageFx_s10_await',
    wayfinder: 'cardStageFx_s10_wayfinder',
    wayfinder_pick_visibility: 'cardStageFx_s10_wf_visibility',
    wayfinder_pick_confirmation: 'cardStageFx_s10_wf_confirmation',
    wayfinder_pick_audience: 'cardStageFx_s10_wf_audience',
    prototype: 'cardStageFx_s10_prototype',
    wizard: 'cardStageFx_s10_wizard',
    'begin-demo': 'cardStageFx_s10_begin-demo',
  },
};

const DEFAULT_CARD_EFFECT_KEYS = {
  setup: 'cardStageFx_setup',
  grill: 'cardStageFx_grill',
  'grill-me': 'cardStageFx_grill-me',
  'to-spec': 'cardStageFx_to-spec',
  'to-tickets': 'cardStageFx_to-tickets',
  implement: 'cardStageFx_implement',
  'implement-spec': 'cardStageFx_implement-spec',
  triage: 'cardStageFx_triage',
  diagnose: 'cardStageFx_diagnose',
  arch: 'cardStageFx_arch',
  research: 'cardStageFx_research',
  prototype: 'cardStageFx_prototype',
  wayfinder: 'cardStageFx_wayfinder',
  questionnaire: 'cardStageFx_questionnaire',
  wizard: 'cardStageFx_wizard',
  'wait-what': 'cardStageFx_wait-what',
  handoff: 'cardStageFx_handoff',
  clear: 'cardStageFx_clear',
  compact: 'cardStageFx_compact',
  subagent: 'cardStageFx_subagent',
  'await-reply': 'cardStageFx_await-reply',
  'deliver-plan': 'cardStageFx_deliver-plan',
  'begin-demo': 'cardStageFx_begin-demo',
  review_fix: 'cardStageFx_review_fix',
  wait: 'cardStageFx_wait',
};

function resolveCardStageEffectKey(S, actId) {
  if (!S || !getModePolicy(S).projectHistory) return null;
  const m = S.mission;
  if (!m || m.tutorial || m.retroWindow || Number(m.num || 1) < 2) return null;
  const rawId = String(actId || '');
  if (!rawId || rawId.startsWith('retro-') || rawId === 'retro_skip') return null;
  const isWfPick = rawId.startsWith('wayfinder_pick_');
  const fallbackId = isWfPick ? 'wayfinder' : rawId;

  if (m.scenarioId === 'cart-oneclick-ui' && rawId === 'handoff') {
    return isReadyForHandoffBack(m) ? 'cardStageFx_s4_handoff_back' : 'cardStageFx_s4_handoff_out';
  }
  if (m.scenarioId === 'db-zero-downtime-map' && isWfPick) {
    return 'cardStageFx_s7_branch';
  }
  const stageMap = STAGE_CARD_EFFECT_KEYS[m.scenarioId];
  if (stageMap && stageMap[rawId]) return stageMap[rawId];
  return DEFAULT_CARD_EFFECT_KEYS[fallbackId] || null;
}

function getDeclarativeGuardrailPreviews(S, actId) {
  if (!S || !S.mission || S.mission.retroWindow || !isCampaignRetroMode(S) || !actId) return [];
  const m = S.mission;
  const out = [];
  let rawNextK = S.contextK || 0;
  let willTornado = false;
  if (actId === 'subagent') {
    const sp = getSubagentPreview(S);
    rawNextK = sp.nextK;
    willTornado = Boolean(sp.willTornado);
  } else if (actId !== 'clear' && actId !== 'compact' && actId !== 'handoff') {
    const addK = tokenCost(S, actId);
    if (Number.isFinite(addK)) {
      rawNextK = Math.max(0, (S.contextK || 0) + addK);
      willTornado = rawNextK > ZONE_THRESHOLDS.RISK_MAX;
    }
  }
  const isDiagCheck = actId === 'diagnose'
    && m.bugActive
    && !m.bugFixed;

  if (hasChip(S, 'tdd_seams') && getSynergyUsesLeft(S, 'tdd_seams') > 0) {
    if (willTornado) {
      out.push({ id: 'tdd_seams', file: CAMPAIGN_RETRO_FILE_BY_ID.tdd_seams, kind: 'dumb' });
    } else if (actId === 'implement' || actId === 'implement-spec') {
      out.push({ id: 'tdd_seams', file: CAMPAIGN_RETRO_FILE_BY_ID.tdd_seams, kind: 'build' });
    }
  }

  if (hasChip(S, 'smart_compact') && getSynergyUsesLeft(S, 'smart_compact') > 0) {
    if (actId === 'compact') {
      out.push({ id: 'smart_compact', file: CAMPAIGN_RETRO_FILE_BY_ID.smart_compact, kind: 'compact_action' });
    } else if (!willTornado && m.windowCompacted && !m.reviewBouncedOnce && (actId === 'implement' || isDiagCheck)) {
      out.push({ id: 'smart_compact', file: CAMPAIGN_RETRO_FILE_BY_ID.smart_compact, kind: 'compacted_window' });
    }
  }

  if (hasChip(S, 'double_review') && !willTornado && !m.reviewBouncedOnce && (actId === 'implement' || isDiagCheck)) {
    const afterRisk = getUnderlyingReviewRisk(S, actId, { ignoreGlossaryMismatch: true });
    const beforeRisk = getUnderlyingReviewRisk(S, actId, { excludeChipId: 'double_review', ignoreGlossaryMismatch: true });
    if (beforeRisk > afterRisk) {
      out.push({
        id: 'double_review',
        file: CAMPAIGN_RETRO_FILE_BY_ID.double_review,
        kind: 'review_cut',
        beforeRisk,
        afterRisk,
      });
    }
  }

  if (hasChip(S, 'spec_fanout') && getSynergyUsesLeft(S, 'spec_fanout') > 0 && !willTornado && !m.reviewBouncedOnce) {
    if (actId === 'implement-spec' && getD4CompromiseFactors(S).length > 0) {
      out.push({ id: 'spec_fanout', file: CAMPAIGN_RETRO_FILE_BY_ID.spec_fanout, kind: 'd4_cut', graph:Boolean(m.graph) });
    } else if (actId === 'implement' && m.noisySpec && rawNextK <= getEffectiveSmartMax(S)) {
      out.push({ id: 'spec_fanout', file: CAMPAIGN_RETRO_FILE_BY_ID.spec_fanout, kind: 'noisy_spec_cut' });
    }
  }

  return out;
}

function getEndHygieneFactKey(S) {
  const shelf = (S && S.shelf) || {};
  const trail = (S && S.trail) || {};
  const m = (S && S.mission) || {};
  const hasGlossary = Boolean(shelf.glossary);
  const glossaryVague = Boolean(
    hasGlossary && (
      shelf.glossaryWording === 'vague'
      || trail.glossaryBounced
      || m.glossaryProofResult === 'mismatch'
    ),
  );
  const debtClean = Boolean(shelf.archDebtCleared || Number(trail.unresolvedDebt || 0) === 0);
  if (!hasGlossary) {
    return debtClean ? 'endFactHygieneNoGlossaryDebtClean' : 'endFactHygieneNoGlossaryDebtOpen';
  }
  if (glossaryVague) {
    return debtClean ? 'endFactHygieneGlossaryVagueDebtClean' : 'endFactHygieneGlossaryVagueDebtOpen';
  }
  return debtClean ? 'endFactHygieneGlossaryCleanDebtClean' : 'endFactHygieneGlossaryCleanDebtOpen';
}

function getHandoffPreview(S, target) {
  if (isAnalytics(S) && S.mission.definition && S.mission.wizardDone && !S.mission.handoffExternalDone) {
    return {nextK:32,cap:32,removedAll:true,removedIds:S.stack.map(b => b.id),dir:'external'};
  }
  const packet = cartPacket(S, target);
  if (packet) return {
    nextK:packet.nextK,cap:packet.nextK,removedAll:true,removedIds:S.stack.map(b => b.id),
    dir:S.mission.prototyped ? 'back' : 'out',
  };
  const curK = S ? (S.contextK || 0) : 0;
  const m = S && S.mission;
  const cap = getHandoffCapK(S);
  const isOut = Boolean(m && isReadyForHandoffOut(m));
  const isBack = Boolean(m && isReadyForHandoffBack(m));
  const isExt = Boolean(m && isReadyForHandoffExternal(m));
  if ((isOut || isExt) && curK > cap) {
    return {
      nextK: cap,
      cap,
      removedAll: true,
      removedIds: (Array.isArray(S.stack) ? S.stack : []).map((b) => b.id),
      dir: isOut ? 'out' : 'external',
    };
  }
  return {
    nextK: curK,
    cap,
    removedAll: false,
    removedIds: [],
    dir: isBack ? 'back' : (isOut ? 'out' : (isExt ? 'external' : 'none')),
  };
}

function getSubagentPreview(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const curK = S ? (S.contextK || 0) : 0;
  const m = S && S.mission;
  const stack = Array.isArray(S && S.stack) ? S.stack : [];
  const noisyBlocks = stack.filter((b) => b && b.noise && !b.jargon);
  const heaviestNoise = noisyBlocks.reduce((best, b) => (!best || b.tokensK > best.tokensK ? b : best), null);
  const removedK = !getModePolicy(S).projectHistory && heaviestNoise && heaviestNoise.tokensK >= 18 && canSubagentHelp(S) ? heaviestNoise.tokensK : 0;
  const summaryCost = tokenCost(S, 'subagent');
  const rawNextK = Math.max(0, curK - removedK + summaryCost);
  const willTornado = rawNextK > ZONE_THRESHOLDS.RISK_MAX;
  const nextK = willTornado ? 172 : rawNextK;
  return {
    nextK,
    rawNextK,
    willTornado,
    summaryCost,
    removedK,
    removedIds: (removedK > 0 && !willTornado && heaviestNoise) ? [heaviestNoise.id] : [],
    removedBlockLabel: (removedK > 0 && heaviestNoise)
      ? resolveStackBlockLabel(heaviestNoise, loc, m ? m.scenarioId : null)
      : '',
  };
}

// The Stack contains both working notes and records of writes to Repo Files.
// A /clear removes both kinds of block, but the files themselves survive.
const STACK_FILE_IDS = {
  stack_setup_docs: 'docs-agents',
  stack_spec_done: 'spec',
  stack_tickets_graph: 'tickets',
  stack_research_done: 'research-doc',
  stack_questionnaire_done: 'questionnaire-doc',
  stack_wayfinder_map: 'wayfinder-map',
  stack_proto_done: 'prototype-branch',
  stack_wizard_done: 'wizard-sh',
  stack_arch_survey: 'arch-candidate',
};

function getClearPreview(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const m = S && S.mission;
  const stack = Array.isArray(S && S.stack) ? S.stack : [];
  const files = S && S.shelf ? getShelfItems(S, loc).filter((item) => item.scope !== 'tracker' && !item.id.startsWith('chip-')) : [];
  const saved = new Set(files.map((item) => item.id));
  const unsavedWorkingBlocks = [];
  for (const b of stack) {
    if (!b || b.noise || saved.has(STACK_FILE_IDS[b.msgKey])) continue;
    // The tracker and saved documents keep their own copies of these inputs.
    if (m?.auth && b.materialId && [m.auth.task, m.auth.research, m.auth.adr].includes(b.materialId)) continue;
    let label = resolveStackBlockLabel(b, loc, m?.scenarioId);
    if (b.msgKey === 'stack_grill_docs' && saved.has('glossary')) {
      if (!m?.multiTicket || !m.needsGrill || saved.has('spec')) continue;
      label = i18nT(loc, 'clearInterviewNotes');
    }
    unsavedWorkingBlocks.push({ id: b.id, tokensK: b.tokensK || 0, label });
  }
  return {
    nextK: 0,
    removedIds: stack.map((b) => b.id),
    removedAll: stack.length > 0,
    preservedFiles: files.map((item) => item.code),
    unsavedWorkingBlocks,
  };
}

function getActiveDilemmas(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const m = S.mission;
  if (!m || m.retroWindow || m.pendingReviewChoice || m.pendingGlossaryChoice || m.pendingWayfinderChoice || (S.run && S.run.active && S.run.phase !== 'stage')) {
    return [];
  }
  const known = knownSkills(m.num || 1, S);
  const dailyMod = S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;
  const out = [];
  if (!m.grilled && known.has('grill') && known.has('grill-me') && S.hoursLeft >= hourCost(S, 'grill')) {
    out.push(localizeDilemma(DILEMMAS['grill-vs-docs'], loc));
  }
  if (dailyMod !== 'no_compact' && known.has('compact') && S.contextK > getEffectiveSmartMax(S) && S.contextK <= ZONE_THRESHOLDS.RISK_MAX) {
    out.push(localizeDilemma(DILEMMAS['risk-vs-clear'], loc));
  }
  if (m.mudDebt && !m.archSurveyed && !m.archRefactored && known.has('arch')) {
    out.push(localizeDilemma(DILEMMAS['debt-vs-speed'], loc));
  }
  if (dailyMod !== 'single_implement' && known.has('implement-spec') && m.multiTicket && m.ticketsDone && (!m.humanWall || m.wizardDone)) {
    const dilemma = localizeDilemma(DILEMMAS['serial-vs-parallel'], loc);
    out.push(S.project ? {...dilemma,title:i18nT(loc,'graphChoose'),summary:i18nT(loc,'graphTime')} : dilemma);
  }
  if (m.auth || m.billing || m.release || isAnalytics(S)) {
    const legal = legalActionIds(S);
    return out.filter(item => legal.includes(item.left) && legal.includes(item.right));
  }
  return out;
}

const PREP_ITEM_KEY_BY_ID = {
  setup: 'prepItem_setup',
  'wait-what': 'prepItem_wait_what',
  triage: 'prepItem_triage',
  diagnose: 'prepItem_diagnose',
  research: 'prepItem_research',
  questionnaire: 'prepItem_questionnaire',
  wayfinder: 'prepItem_wayfinder',
  prototype: 'prepItem_prototype',
  handoff: 'prepItem_handoff',
  grill: 'prepItem_grill',
  wizard: 'prepItem_wizard',
};

function getStagePrepItems(S, locale = DEFAULT_LOCALE) {
  const m = S && S.mission;
  if (!m || m.retroWindow || (S.boss && S.boss.active) || (S.run && S.run.active && S.run.phase !== 'stage')) {
    return [];
  }
  const loc = ensureLocale(locale);
  const items = [];
  const pushCheck = (id, done) => {
    const key = id === 'prototype' && isCart(S) ? 'couponTry' : id === 'grill' && m.num === 1 ? 'prepItem_grill_first' : PREP_ITEM_KEY_BY_ID[id];
    items.push({ id, done: Boolean(done), label: key ? i18nT(loc, key) : id });
  };
  const needsTrackerSetup = Boolean(
    !m.offRepo
    && (m.multiTicket || m.backlogChaos || m.epicScale)
    && (m.needsSetup || (m.num === 1 && !(S.run && S.run.active)) || !S.shelf.docsAgents)
  );
  if (needsTrackerSetup) pushCheck('setup', S.shelf.docsAgents);
  if (!m.release && (m.jargonFog || m.hadJargon)) pushCheck('wait-what', m.jargonCleared);
  if (m.backlogChaos) pushCheck('triage', m.triaged);
  if (m.bugActive) pushCheck('diagnose', m.bugFixed);
  if (m.externalUnknown) pushCheck('research', m.researched);
  if (m.stakeholderBlocked) pushCheck('questionnaire', m.questionnaireDone);
  if (m.epicScale) pushCheck('wayfinder', m.wayfound);
  if (m.uiFog) pushCheck('prototype', m.prototypeReturned);
  if (m.handoffExternal) pushCheck('handoff', m.handoffExternalDone);
  if (m.needsGrill) pushCheck('grill', m.grilled);
  if (m.humanWall) pushCheck('wizard', m.wizardDone);
  return items;
}

function getStagePrepProgress(S) {
  const items = getStagePrepItems(S);
  return {
    done: items.filter((it) => it.done).length,
    total: items.length,
  };
}

function getHiddenQueuedSkills(S, visibleIds, locale = DEFAULT_LOCALE) {
  const m = S && S.mission;
  if (!m || m.retroWindow || (S.boss && S.boss.active) || (S.run && S.run.active && S.run.phase !== 'stage')) {
    return [];
  }
  const loc = ensureLocale(locale);
  const known = knownSkills(m.num || 1, S);
  const visible = new Set(visibleIds || []);
  const pending = [];
  if (!S.shelf.docsAgents && (m.multiTicket || m.backlogChaos || m.epicScale)) pending.push('setup');
  if (!m.release && m.jargonFog && !m.jargonCleared) pending.push('wait-what');
  if (m.backlogChaos && !m.triaged) pending.push('triage');
  if (m.bugActive && !m.bugFixed) pending.push('diagnose');
  if (m.externalUnknown && !m.researched) pending.push('research');
  if (!m.release?.pending && m.stakeholderBlocked && !m.questionnaireDone) pending.push('questionnaire');
  if (m.epicScale && !m.wayfound) pending.push('wayfinder');
  if (m.humanWall && !m.wizardDone) pending.push('wizard');
  if (m.uiFog && !m.prototyped) pending.push('prototype');
  return pending
    .filter((id) => known.has(id) && !visible.has(id))
    .map((id) => {
      const meta = SKILLS[id];
      const cmdEntry = getLocaleEntry(loc, `act_${id}_cmd`);
      const labelEntry = getLocaleEntry(loc, `act_${id}_ru`);
      return {
        id,
        cmd: typeof cmdEntry === 'string' ? cmdEntry : ((meta && meta.cmd) || `/${id}`),
        label: typeof labelEntry === 'string' ? labelEntry : ((meta && meta.ru) || id),
      };
    });
}

function getCardReadinessBadge(_S, _id, _loc = DEFAULT_LOCALE) {
  // Strict R14 (ADR 0003 / 0005 / 0006): never display global ⏳ wait badges or soft-dim hand cards.
  // Players read symptoms from dialogue, Context Stack, and Repo Files (only unaffordable hours disable cards).
  return null;
}

function getActiveSymptoms(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const m = S.mission;
  if (!m || m.retroWindow || (S.run && S.run.active && S.run.phase !== 'stage')) return [];
  const list = [];
  if (!S.shelf.docsAgents && (m.multiTicket || m.backlogChaos || m.epicScale)) {
    list.push({ id: 'no-setup', label: i18nT(loc, 'core_symptom_no-setup') });
  }
  if (m.offRepo && !m.grilled) list.push({ id: 'off-repo', label: i18nT(loc, 'core_symptom_off-repo') });
  if (!m.release && m.jargonFog && !m.jargonCleared) list.push({ id: 'jargon', label: i18nT(loc, 'core_symptom_jargon') });
  if (m.backlogChaos && !m.triaged) list.push({ id: 'backlog', label: i18nT(loc, 'core_symptom_backlog') });
  if (m.bugActive && !m.bugFixed) list.push({ id: 'bug', label: i18nT(loc, 'core_symptom_bug') });
  if (m.externalUnknown && !m.researched) {
    list.push({ id: 'api', label: i18nT(loc, m.offRepo ? 'core_symptom_external_facts' : 'core_symptom_api') });
  }
  if (m.stakeholderBlocked && !m.questionnaireDone) list.push({ id: 'stakeholder', label: i18nT(loc, 'core_symptom_stakeholder') });
  if (m.epicScale && !m.wayfound) list.push({ id: 'epic', label: i18nT(loc, 'core_symptom_epic') });
  if (m.mudDebt && !m.archRefactored) list.push({ id: 'mud', label: i18nT(loc, 'core_symptom_mud', { k: getDebtTaxK(S) || 6 }) });
  if (m.uiFog && !m.prototypeReturned) list.push({ id: 'ui-fog', label: i18nT(loc, 'core_symptom_ui-fog') });
  if (m.handoffExternal && !m.handoffExternalDone) list.push({ id: 'handoff-external', label: i18nT(loc, 'core_symptom_handoff_external') });
  if (m.humanWall && !m.wizardDone) list.push({ id: 'human-wall', label: i18nT(loc, 'core_symptom_human-wall') });
  if (S.zone && S.zone.id === 'risk') {
    list.push({ id: 'risk-zone', label: i18nT(loc, 'core_symptom_risk-zone', { smartMax: getEffectiveSmartMax(S) }) });
  }
  if (S.zone && S.zone.id === 'dumb') list.push({ id: 'dumb-zone', label: i18nT(loc, 'core_symptom_dumb-zone') });
  return list;
}

const ACT2_NEW_SYMPTOM_BY_STAGE = Object.freeze({
  4: 'ui-fog',
  5: 'jargon',
  6: 'api',
});

function getVisibleSymptoms(S, locale = DEFAULT_LOCALE) {
  const policy = getModePolicy(S);
  const m = S && S.mission;
  if (!m || m.retroWindow || (S.run && S.run.active && S.run.phase !== 'stage')) return [];
  if (!policy.steppedAct2Badges) {
    return S.showSymptomBadges ? getActiveSymptoms(S, locale) : [];
  }
  if ((Number(S.campaignRunCount) || 0) > 0) return [];
  if (m.act === 1) {
    if (!S.showSymptomBadges) return [];
    const all = getActiveSymptoms(S, locale);
    return m.num === 1 ? all.filter((sym) => sym.id !== 'no-setup') : all;
  }
  if (m.act === 2) {
    const newSymId = ACT2_NEW_SYMPTOM_BY_STAGE[m.num];
    if (!newSymId) return [];
    return getActiveSymptoms(S, locale)
      .filter((sym) => sym.id === newSymId)
      .map((sym) => ({ ...sym, calm: true }));
  }
  return [];
}

// --- Smart Hand & Boundary Controls ---

function boundaryIds(known, S = null) {
  const modId = S && S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;
  return ['clear', 'handoff', 'subagent', 'compact'].filter((id) => {
    if (!known.has(id)) return false;
    if (id === 'subagent' && getModePolicy(S).projectHistory && !canSubagentHelp(S)) return false;
    if (modId === 'no_compact' && id === 'compact') return false;
    if (modId === 'no_subagent' && id === 'subagent') return false;
    return true;
  });
}

function getUnlockedBoundaryIds(S) {
  if (S.boss && S.boss.active) return [];
  if (S.run && S.run.active && S.run.phase !== 'stage') return [];
  const m = S.mission;
  if (!m || m.pendingReviewChoice || m.pendingGlossaryChoice || m.pendingWayfinderChoice) return [];
  if (m.retroWindow) {
    if (isCampaignRetroMode(S)) {
      return m.retroCleared ? [] : ['clear'];
    }
    return ['clear'];
  }
  const known = knownSkills(m.num || 1, S);
  const boundaries = boundaryIds(known, S);
  if (!S.shelf.docsAgents && m.num === 1 && !(S.run && S.run.active)) {
    return S.contextK > 95 ? boundaries : ['clear'];
  }
  return boundaries;
}

function selectFocusedTable(S) {
  const m = S && S.mission;
  if (!m) {
    return {
      phaseKey: 'empty',
      basePhaseKey: 'empty',
      cap: 3,
      focusIds: [],
      moreSkills: [],
      moreBoundaries: [],
      directWayfinderBranches: false,
    };
  }
  const policy = getModePolicy(S);
  const known = knownSkills(m.num || 1, S);
  if (m.release) return releaseHand(S,canSubagentHelp(S));
  if (m.billing) return billingHand(m,S.handSlots);
  if (m.auth) {
    if (m.researched) known.delete('research');
    else known.delete('implement');
    if (m.archSurveyed) known.delete('arch');
    if (!m.archSurveyed || m.archPlanned || !m.researched) known.delete('grill');
  }
  if (isAnalytics(S)) return analyticsHand(m,S.handSlots);
  if (isPitch(S) && m.pitch) {
    return {phaseKey:'delivery',basePhaseKey:'delivery',cap:2,focusIds:['deliver-plan','clear'],
      moreSkills:[],moreBoundaries:[],directWayfinderBranches:false};
  }
  if (policy.projectHistory && !canSubagentHelp(S)) known.delete('subagent');
  if (policy.projectHistory && m.num === 2 && m.triaged) known.delete('triage');
  if (isReceipt(S) && m.grilled && (m.grillSource === 'shelf' || m.specDone)) {
    known.delete('grill');
    known.delete('grill-me');
  }
  const knownBoundaries = boundaryIds(known, S);
  const knownSkillIds = ALL_HAND_IDS.filter((id) => known.has(id) && !isSingleTicketFanoutBlockedV2(S, id));
  const wf = S.shelf && S.shelf.wayfinderMap;
  const openWfBranches = (wf && !m.wayfound && Array.isArray(wf.tickets))
    ? wf.tickets.filter((t) => t && !t.resolved)
    : [];
  const directWfBranches = Boolean(
    policy.directWayfinderBranchCards
    && wf
    && !m.wayfound
    && !m.wayfinderJustWorkedInWindow
    && openWfBranches.length > 0,
  );
  const wfNeedsClear = Boolean(wf && !m.wayfound && m.wayfinderJustWorkedInWindow);
  const isNightMulti = Boolean(m.multiTicket && m.ticketsDone);
  const needsWizardAfterTickets = Boolean(isNightMulti && m.humanWall && !m.wizardDone);
  const isCompromisedD4 = Boolean(canNightSubagentPrecheck(S) && known.has('subagent'));

  // Layer B: observable stage phase (strictly from observable world state)
  let basePhaseKey;
  if (Array.isArray(m.milestones) && m.milestones.length >= 3) {
    const m1Open = (m.jargonFog && !m.jargonCleared)
      || (m.externalUnknown && !m.researched)
      || (m.stakeholderBlocked && !m.questionnaireDone);
    const m2Open = (m.epicScale && !m.wayfound)
      || (m.uiFog && !m.prototypeReturned);
    if (m.ticketsDone && (!m.humanWall || m.wizardDone)) basePhaseKey = 'night';
    else if (m1Open) basePhaseKey = 'milestone_1';
    else if (m2Open) basePhaseKey = 'milestone_2';
    else basePhaseKey = 'milestone_3';
  } else if (policy.projectHistory && m.bugActive && !m.bugFixed) {
    basePhaseKey = 'opening';
  } else if (m.offRepo) {
    basePhaseKey = 'opening';
  } else if (isNightMulti && (!m.humanWall || m.wizardDone)) {
    basePhaseKey = 'night';
  } else if (m.num === 1) {
    basePhaseKey = (!m.grilled || !(S.shelf && S.shelf.docsAgents)) ? 'opening' : 'planning';
  } else if (m.backlogChaos) {
    basePhaseKey = !m.triaged ? 'opening' : 'night';
  } else if (m.uiFog) {
    basePhaseKey = !m.prototypeReturned ? 'opening' : 'planning';
  } else if (m.mudDebt) {
    basePhaseKey = !m.archSurveyed ? 'opening' : (!m.archPlanned ? 'planning' : 'night');
  } else if (m.epicScale) {
    basePhaseKey = !m.wayfound ? 'opening' : 'night';
  } else if (m.stakeholderBlocked || m.humanWall) {
    const openingBlockers = (m.stakeholderBlocked && !m.questionnaireDone) || (m.humanWall && !m.wizardDone);
    basePhaseKey = (openingBlockers && !m.grilled) ? 'opening' : (!m.grilled ? 'planning' : 'night');
  } else if (m.jargonFog) {
    basePhaseKey = !m.jargonCleared ? 'opening' : 'planning';
  } else {
    basePhaseKey = m.grilled ? (m.multiTicket ? 'planning' : 'night') : 'opening';
  }

  // Layer A: reactive world-state triggers (highest priority, max 2 slots except direct wayfinder branches)
  const smartMax = getEffectiveSmartMax(S);
  const riskMax = ZONE_THRESHOLDS.RISK_MAX;
  const noiseK = (S.stack || []).reduce((sum, b) => (b && b.noise && !b.jargon ? sum + (b.tokensK || 0) : sum), 0);
  const layerA = [];
  let layerTag = '';

  const pushLayerA = (id) => {
    if (id && (known.has(id) || String(id).startsWith('wayfinder_pick_')) && !layerA.includes(id)) {
      layerA.push(id);
    }
  };

  if (S.contextK > riskMax) {
    layerTag = 'tornado';
    pushLayerA('clear');
    pushLayerA('compact');
  } else if (wfNeedsClear) {
    layerTag = 'wf_clear';
    pushLayerA('clear');
    pushLayerA('wayfinder');
  } else if (directWfBranches) {
    const branchIds = openWfBranches.map((t) => `wayfinder_pick_${t.id}`);
    layerTag = `wf_branches_${openWfBranches.map((t) => t.id).join('_')}`;
    branchIds.forEach(pushLayerA);
    const jumpContrast = (wf && wf.destination === 'inplace') ? 'implement' : 'to-spec';
    pushLayerA(jumpContrast);
  } else if (S.contextK > smartMax) {
    layerTag = 'risk';
    const handoffRelevant = (m.uiFog && !m.prototypeReturned) || (m.handoffExternal && !m.handoffExternalDone);
    const planningOpen = Boolean(
      (m.jargonFog && !m.jargonCleared)
      || (m.externalUnknown && !m.researched)
      || (m.stakeholderBlocked && !m.questionnaireDone)
      || (m.backlogChaos && !m.triaged)
      || (m.bugActive && !m.bugFixed)
      || (m.epicScale && !m.wayfound)
      || (m.mudDebt && !m.archPlanned)
      || !m.grilled
      || (m.multiTicket && !m.ticketsDone),
    );
    if (handoffRelevant && known.has('handoff')) {
      pushLayerA('handoff');
    } else if (known.has('compact') && S.contextK >= getCompactMinK(S) && planningOpen) {
      pushLayerA('compact');
      pushLayerA('clear');
    } else if (noiseK >= 18 && known.has('subagent')) {
      pushLayerA('subagent');
      pushLayerA('clear');
    } else {
      pushLayerA('clear');
    }
  } else if (isCompromisedD4) {
    layerTag = 'd4_compromised';
    pushLayerA('subagent');
  }

  let cap = 3;
  let picked = [];
  if (directWfBranches) {
    cap = Math.max(3, Math.min(4, layerA.length));
    picked = layerA.slice(0, cap);
  } else {
    const slotDef = CAMPAIGN_STAGE_SLOTS.find((sl) => sl.num === m.num) || null;
    const phases = (m.focusPhases && typeof m.focusPhases === 'object')
      ? m.focusPhases
      : ((slotDef && slotDef.focusPhases) || {});
    let layerB = Array.isArray(phases[basePhaseKey]) ? phases[basePhaseKey].slice() : [];
    if (isReceipt(S) && m.jargonCleared && !m.grilled) layerB = ['grill', 'subagent', 'grill-me', 'compact', 'clear'];
    if (m.graph && isNightMulti) layerB = ['implement', 'implement-spec', 'subagent', 'clear', 'compact'];
    if (needsWizardAfterTickets) {
      layerB = ['wizard', 'implement-spec', 'implement', 'clear', 'compact'];
    }
    if (wfNeedsClear) {
      const jumpContrast = (wf && wf.destination === 'inplace') ? 'implement' : 'to-spec';
      layerB = [jumpContrast, ...layerB];
    }
    const stageNum = Number(m.num || (S.stage + 1) || 1);
    const actNum = Number(m.act || (stageNum <= 3 ? 1 : stageNum <= 6 ? 2 : 3));
    const isMultiPathPhase = Boolean(
      (m.focusCap >= 4 && (basePhaseKey === 'opening' || basePhaseKey.startsWith('milestone_')))
      || isCompromisedD4,
    );
    if (actNum >= 3) {
      cap = Math.min(5, Math.max(4, Number.isFinite(m.focusCap) ? m.focusCap : 5));
    } else if (actNum === 2) {
      cap = isCompromisedD4 ? 5 : 4;
    } else {
      cap = isMultiPathPhase ? 4 : 3;
    }

    // Priority truncation when > cap: (1) Layer A reactive boundary (max 2), (2) Layer B phase set
    const addPicked = (id) => {
      if (!id || picked.length >= cap || picked.includes(id)) return;
      if (isSingleTicketFanoutBlockedV2(S, id)) return;
      if (known.has(id) || String(id).startsWith('wayfinder_pick_')) {
        picked.push(id);
      }
    };
    layerA.slice(0, 2).forEach(addPicked);
    layerB.forEach(addPicked);
    if (actNum >= 2 && picked.length < cap) {
      for (const fallbackId of ['clear', 'compact', 'subagent', ...knownSkillIds]) {
        if (picked.length >= cap) break;
        if (fallbackId === 'wait') continue;
        addPicked(fallbackId);
      }
    }
    if (picked.length < 2) {
      addPicked('clear');
      knownSkillIds.forEach(addPicked);
    }
  }

  // R13: deterministic shuffle from (seed, stage, phaseKey) so order stays fixed inside the phase
  const phaseKey = layerTag ? `${basePhaseKey}:${layerTag}` : basePhaseKey;
  const phaseSalt = ((S.stage + 1) * 97 + (fnv1a32(phaseKey) % 997)) >>> 0;
  const shuffled = shuffleDeterministic(picked, S.seed, phaseSalt);
  // Keep surviving shortcuts, filling holes in seeded order (including a 4 → 3 shrink).
  const previous = S.handSlots || [];
  const pinned = shuffled.map((_, i) => picked.includes(previous[i]) && previous.indexOf(previous[i]) === i ? previous[i] : null);
  const incoming = shuffled.filter(id => !pinned.includes(id));
  const focusIds = pinned.map(id => id || incoming.shift());
  const focusSet = new Set(focusIds);
  const moreSkills = knownSkillIds.filter((id) => !focusSet.has(id) && !(directWfBranches && id === 'wayfinder'));
  const moreBoundaries = knownBoundaries.filter((id) => !focusSet.has(id));

  return {
    phaseKey,
    basePhaseKey,
    cap,
    focusIds,
    moreSkills,
    moreBoundaries,
    directWayfinderBranches: directWfBranches,
  };
}
// --- END selectFocusedTable ---

function computeHandLayout(S) {
  // Secret Boss Fighting Mode (Round 08 + 1B shuffle-bag & Phase 2 lock)
  if (S.boss && S.boss.active) {
    if (S.boss.bossHp <= 0 || S.boss.playerHp <= 0) return { legalIds: [], handSlots: null };
    const list = ['boss_clear', 'boss_wait_what', 'boss_grill', 'boss_subagent'];
    if (S.boss.phase >= 2) list.push('boss_wizard');
    list.push('boss_guard');
    if (S.boss.superCharge >= 50) list.push('boss_ex');
    list.push('boss_vibecode');
    if (S.boss.superCharge >= 100) list.push('boss_super');
    return { legalIds: list.filter((id) => id !== S.boss.lockedMoveId), handSlots: null };
  }

  // Free Run non-stage phases
  if (S.run && S.run.active) {
    if (S.run.phase === 'map') {
      const count = Array.isArray(S.run.currentChoices) ? S.run.currentChoices.length : 0;
      if (count <= 0) return { legalIds: [], handSlots: null };
      return { legalIds: count >= 2 ? ['choose_node_0', 'choose_node_1'] : ['choose_node_0'], handSlots: null };
    }
    if (S.run.phase === 'overtime_choice') {
      return { legalIds: ['finish_run', 'enter_overtime'], handSlots: null };
    }
    if (S.run.phase === 'finished') {
      return { legalIds: [], handSlots: null };
    }
  }

  const m = S.mission;
  // Mid-stage /code-review tactical choice — enforce hour affordability for review_fix (F3)
  if (m.pendingReviewChoice) {
    const fixHours = m.pendingReviewChoice.fixHours ?? 1;
    if (!getModePolicy(S).allowReviewPush) {
      const legalIds=S.hoursLeft>=fixHours?['review_fix']:[];
      if (m.release) legalIds.push('limit-demo','record-blocker');
      return {legalIds,handSlots:null};
    }
    return { legalIds: S.hoursLeft >= fixHours ? ['review_fix', 'review_push'] : ['review_push'], handSlots: null };
  }
  if (m.pendingGlossaryChoice) {
    return { legalIds: ['glossary_precise', 'glossary_vague'], handSlots: null };
  }
  if (m.pendingWayfinderChoice) {
    const wfOpts = Array.isArray(m.pendingWayfinderChoice.options)
      ? m.pendingWayfinderChoice.options.map((o) => (o && typeof o.id === 'string' ? o.id : '')).filter(Boolean)
      : [];
    return { legalIds: wfOpts, handSlots: null };
  }

  const filterAffordable = (ids) => ids.filter((id) => hourCost(S, id) <= S.hoursLeft);

  // Round 11 (Q7-A): Ironclad in-place slot stability — cards stay at their exact slot index 0..4!
  const stageSalt = S.stage * 97 + ((S.run && S.run.day) || 0) * 31 + (m.retroWindow ? 7 : 0);
  const slotOrder = shuffleDeterministic(ALL_HAND_IDS, S.seed, stageSalt);
  const slotRank = (id) => (String(id).startsWith('wayfinder_pick_') ? slotOrder.indexOf('wayfinder') : slotOrder.indexOf(id));
  const sortStable = (arr) => arr.slice().sort((a, b) => {
    const diff = slotRank(a) - slotRank(b);
    if (diff !== 0) return diff;
    return String(a).localeCompare(String(b));
  });
  const computePinnedSlots = (arr) => {
    const desired = sortStable(arr).slice(0, 5);
    const prev = Array.isArray(S.handSlots) ? S.handSlots.slice(0, 5) : [];
    if (prev.length === 0) {
      return { slots: desired.slice(), ordered: desired };
    }
    const desiredSet = new Set(desired);
    const slotLen = Math.max(prev.length, desired.length);
    const result = new Array(slotLen).fill(null);
    const placed = new Set();
    // Keep EVERY surviving card at its EXACT prior slot index 0..4 (including 5->4 transitions!)
    for (let i = 0; i < prev.length; i++) {
      if (prev[i] && desiredSet.has(prev[i]) && !placed.has(prev[i])) {
        result[i] = prev[i];
        placed.add(prev[i]);
      }
    }
    // Fill only vacated slots with newly entering cards
    const incoming = desired.filter((id) => !placed.has(id));
    let ptr = 0;
    for (let i = 0; i < result.length && ptr < incoming.length; i++) {
      if (!result[i]) {
        result[i] = incoming[ptr++];
      }
    }
    while (ptr < incoming.length && result.length < 5) {
      result.push(incoming[ptr++]);
    }
    while (result.length > 0 && result[result.length - 1] === null) {
      result.pop();
    }
    return { slots: result, ordered: result.filter(Boolean) };
  };
  const known = knownSkills(m.num || 1, S);
  const boundaries = boundaryIds(known, S);
  const dailyMod = S.daily && S.daily.active && S.daily.modifier ? S.daily.modifier.id : null;

  // Fix #41: NO 'wait' (Пропустить час) inside /retro window!
  if (m.retroWindow) {
    const choices = m.retroChoices && m.retroChoices.length ? m.retroChoices : pickRetroChoices(S);
    if (isCampaignRetroMode(S)) {
      if (m.retroCleared) {
        return { legalIds: [...(choices.length > 0 ? ['retro-log'] : []), 'retro_skip'], handSlots: null };
      }
      const retroActs = [];
      if (choices.length >= 1) retroActs.push('retro-a');
      if (choices.length >= 2) retroActs.push('retro-b');
      return { legalIds: [...retroActs, 'clear', 'retro_skip'], handSlots: null };
    }
    const salvageActs = S.shelf.retroChips.length >= getMaxRetroSlots(S)
      ? ['retro-salvage-hours', 'retro-salvage-heal']
      : [];
    if (m.retroCleared) {
      return { legalIds: [...(choices.length > 0 ? ['retro-log'] : []), ...salvageActs, 'clear', 'retro_skip'], handSlots: null };
    }
    const retroActs = [];
    if (choices.length >= 1) retroActs.push('retro-a');
    if (choices.length >= 2) retroActs.push('retro-b');
    if (choices.length >= 3) retroActs.push('retro-c');
    return { legalIds: [...retroActs, ...salvageActs, 'clear', 'retro_skip'], handSlots: null };
  }

  // ship_week_v2 Focused Table (Hybrid B+C): pure pre-verdict focus row + full unlocked More catalog
  if (getModePolicy(S).focusedTable) {
    const ft = selectFocusedTable(S);
    const allIds = m.release?.candidate ? ft.focusIds : [...ft.focusIds, ...ft.moreSkills, ...ft.moreBoundaries, 'wait'];
    return {
      legalIds: filterAffordable(allIds),
      handSlots: ft.focusIds.slice(),
      focusedTable: ft,
    };
  }

  if (!S.shelf.docsAgents && m.num === 1 && !(S.run && S.run.active)) {
    const openingPool = ['setup', ...(m.grilled ? [] : ['grill']), 'to-spec'].filter((id) => known.has(id));
    const { slots, ordered } = computePinnedSlots(openingPool);
    const openingBoundaries = S.contextK > 95 ? boundaries : ['clear'];
    return { legalIds: filterAffordable([...ordered, ...openingBoundaries, 'wait']), handSlots: slots };
  }

  const wf = S.shelf && S.shelf.wayfinderMap;
  const openWfBranches = (wf && !m.wayfound && Array.isArray(wf.tickets))
    ? wf.tickets.filter((t) => t && !t.resolved)
    : [];
  const directWfBranches = Boolean(
    getModePolicy(S).directWayfinderBranchCards
    && wf
    && !m.wayfound
    && !m.wayfinderJustWorkedInWindow
    && openWfBranches.length > 0,
  );
  const activeObstacles = [];
  if (!S.shelf.docsAgents && (m.multiTicket || m.backlogChaos || m.epicScale)) activeObstacles.push('setup');
  if (m.jargonFog && !m.jargonCleared) activeObstacles.push('wait-what');
  if (m.backlogChaos && !m.triaged) activeObstacles.push('triage');
  if (m.bugActive && !m.bugFixed) activeObstacles.push('diagnose');
  if (m.externalUnknown && !m.researched) activeObstacles.push('research');
  if (m.stakeholderBlocked && !m.questionnaireDone) activeObstacles.push('questionnaire');
  if (m.epicScale && !m.wayfound) {
    if (directWfBranches) {
      openWfBranches.forEach((t) => activeObstacles.push(`wayfinder_pick_${t.id}`));
    } else {
      activeObstacles.push('wayfinder');
    }
  }
  if (m.humanWall && !m.wizardDone) activeObstacles.push('wizard');

  const required = [];
  const isKnownOrWfPick = (id) => Boolean(id && (known.has(id) || (directWfBranches && String(id).startsWith('wayfinder_pick_'))));
  const pushReq = (id) => {
    if (dailyMod === 'single_implement' && id === 'implement-spec') return;
    if (directWfBranches && id === 'wayfinder') return;
    if (isKnownOrWfPick(id) && !required.includes(id)) required.push(id);
  };

  activeObstacles.slice(0, directWfBranches ? Math.max(2, openWfBranches.length) : 2).forEach(pushReq);

  // Always keep /prototype visible while uiFog is unsolved (Fix #41: even before grilling!)
  if (m.uiFog && !m.prototyped) pushReq('prototype');

  // Dilemma 3: arch vs feature
  if (m.mudDebt && !m.archSurveyed && known.has('arch')) pushReq('arch');
  if (m.archSurveyed && !m.archPlanned && known.has('grill')) pushReq('grill');

  // Dilemma 1: /grill-with-docs vs /grill-me
  if (!m.grilled) {
    pushReq('grill');
    pushReq('grill-me');
  } else {
    if (m.multiTicket && !m.specDone) pushReq('to-spec');
    if (m.multiTicket && m.specDone && !m.ticketsDone) pushReq('to-tickets');
    if (m.multiTicket && m.ticketsDone) {
      pushReq('implement');
      pushReq('implement-spec');
      if (m.denisDecoy === 'triage-own-tickets' && known.has('triage')) pushReq('triage');
    } else if (!m.multiTicket && !m.bugOnly && !m.offRepo) {
      pushReq('implement');
    }
  }

  const targetSize = required.length >= 5 ? 5 : (required.length === 4 ? 4 : Math.min(5, Math.max(4, required.length + 1)));
  const cards = required.slice(0, 5);

  const pushFill = (id) => {
    if (dailyMod === 'single_implement' && id === 'implement-spec') return;
    if (directWfBranches && id === 'wayfinder') return;
    if ((id === 'grill' || id === 'grill-me') && m.grilled && !(m.archSurveyed && !m.archPlanned)) return;
    if (isKnownOrWfPick(id) && !cards.includes(id) && cards.length < targetSize) cards.push(id);
  };

  activeObstacles.slice(directWfBranches ? Math.max(2, openWfBranches.length) : 2).forEach(pushFill);

  const hasDebtTrailWithoutMud = Boolean(!m.mudDebt && S.trail && S.trail.unresolvedDebt > 0 && !(S.shelf && S.shelf.archDebtCleared));
  const foreignOnramps = shuffleDeterministic(
    ONRAMP_IDS.filter((id) => {
      if (!known.has(id) || activeObstacles.includes(id) || cards.includes(id)) return false;
      if (directWfBranches && id === 'wayfinder') return false;
      // Round 10: Don't deal /arch as a fake trap on Stage 7+ when debt trail badge is visible
      if (id === 'arch' && hasDebtTrailWithoutMud) return false;
      return true;
    }),
    S.seed,
    stageSalt + 3,
  );
  if (!m.multiTicket && !m.bugOnly && !m.offRepo && known.has('implement')) pushFill('implement');
  pushFill(foreignOnramps[0]);
  shuffleDeterministic(FLOW_IDS, S.seed, stageSalt + 5).forEach(pushFill);
  foreignOnramps.slice(1).forEach(pushFill);

  const { slots, ordered } = computePinnedSlots(cards);
  const hackExtra = getAvailableDenisHack(S) ? ['denis_hack'] : [];
  return { legalIds: filterAffordable([...ordered, ...boundaries, ...hackExtra, 'wait']), handSlots: slots };
}

function formatDailyMoveStrip(S) {
  return formatDailyMoveStripCore(S, status);
}

function buildDailyShareText(S, shareUrl = '', locale = DEFAULT_LOCALE, opts = {}) {
  let effectiveUrl = shareUrl;
  const st = S && S.mission ? status(S) : (S && S.status);
  if (
    effectiveUrl
    && typeof effectiveUrl === 'string'
    && S && S.daily && S.daily.active
    && !effectiveUrl.includes('?')
    && st === 'won'
  ) {
    effectiveUrl = buildDuelUrl(S, effectiveUrl.split('#')[0], opts);
  }
  return buildDailyShareTextCore(S, effectiveUrl, locale, S && S.mission ? status : null);
}

function resolveViewForHelper(stateOrView, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  if (!stateOrView || typeof stateOrView !== 'object') return null;
  if (stateOrView.resources && stateOrView.campaign && stateOrView.locale === loc) {
    return stateOrView;
  }
  if (stateOrView.mission && !stateOrView.resources) {
    return getViewModel(stateOrView, loc);
  }
  const relocalizedSynergies = Array.isArray(stateOrView.synergies)
    ? stateOrView.synergies.map((s) => {
      if (!s || !s.id) return s;
      const def = RETRO_UPGRADES.find((u) => u.id === s.id);
      return def ? { ...s, ...localizeRetroChip(def, loc, stateOrView) } : s;
    })
    : stateOrView.synergies;
  return {
    ...stateOrView,
    locale: loc,
    persona: stateOrView.persona ? localizePersona(stateOrView.persona, loc) : stateOrView.persona,
    synergies: relocalizedSynergies,
    daily: stateOrView.daily
      ? {
          ...stateOrView.daily,
          modifier: stateOrView.daily.modifier ? localizeDailyModifier(stateOrView.daily.modifier, loc) : null,
        }
      : stateOrView.daily,
    campaign: stateOrView.campaign
      ? {
          ...stateOrView.campaign,
          epilogue: stateOrView.campaign.epilogue ? localizeEpilogue(stateOrView.campaign.epilogue, loc) : null,
        }
      : stateOrView.campaign,
  };
}

const RELEASE_PASS_STICKER_MAP = {
  zen_master: { face: 'bot-smart', labelKey: 'stickerZen' },
  run_winner: { face: 'lena-happy', labelKey: 'stickerLena' },
  king_duct_tape: { face: 'denis-respect', labelKey: 'stickerDenis' },
  survived_vibecode: { face: 'bot-tornado', labelKey: 'stickerBot' },
};

const RELEASE_PASS_PERSONA_ART = {
  default: 'assets/characters/bot-smart.webp',
  denis: 'assets/characters/denis-cocky.webp',
  matt: 'assets/characters/matt-calm.webp',
  lena: 'assets/characters/lena-pitch.webp',
};

function resolveRunClosedSnapshotForPass(view) {
  const run = view && view.run;
  if (!run || !run.active || !run.lastClosedSnapshot) return null;
  const snap = run.lastClosedSnapshot;
  const daysDone = Array.isArray(run.completedNodes) ? run.completedNodes.length : 0;
  if (Number(snap.days) !== daysDone) return null;
  const stoppedOrClosed = view.status === 'won'
    || view.status === 'lost'
    || run.phase === 'finished'
    || run.phase === 'overtime_choice'
    || Boolean(run.overtimeStopped)
    || Boolean(run.victoryLocked);
  return stoppedOrClosed ? snap : null;
}

function resolveReleasePassShowcase(view, mode, loc, opts = {}) {
  const badge = opts && opts.equippedBadge && typeof opts.equippedBadge === 'object' ? opts.equippedBadge : null;
  if (badge && badge.id) {
    if (badge.kind === 'sticker' && RELEASE_PASS_STICKER_MAP[badge.id]) {
      const entry = RELEASE_PASS_STICKER_MAP[badge.id];
      return {
        kind: 'sticker',
        id: badge.id,
        artPath: `assets/characters/${entry.face}.webp`,
        label: i18nT(loc, entry.labelKey),
        tag: i18nT(loc, 'pass_showcase_sticker_tag'),
        isGolden: false,
      };
    }
    if (badge.kind === 'trophy') {
      return {
        kind: 'trophy',
        id: badge.id,
        artPath: `assets/trophies/${badge.id}.webp`,
        label: i18nT(loc, `trophy_${badge.id}_title`),
        tag: i18nT(loc, 'pass_showcase_trophy_tag'),
        isGolden: false,
      };
    }
  }
  if (opts && opts.goldenBot) {
    return {
      kind: 'golden_bot',
      id: 'golden_bot',
      artPath: 'assets/characters/bot-smart.webp',
      label: i18nT(loc, 'pass_showcase_golden_bot'),
      tag: '★ GOLDEN',
      isGolden: true,
    };
  }
  if (mode === 'run') {
    const pid = (view.persona && view.persona.id) || 'default';
    return {
      kind: 'persona',
      id: pid,
      artPath: RELEASE_PASS_PERSONA_ART[pid] || RELEASE_PASS_PERSONA_ART.default,
      label: (view.persona && view.persona.name) || i18nT(loc, 'pass_default_style'),
      tag: i18nT(loc, 'pass_showcase_persona_tag'),
      isGolden: false,
    };
  }
  if (mode === 'boss') {
    return {
      kind: 'portrait',
      id: 'boss_ko',
      artPath: 'assets/characters/matt-approve.webp',
      label: i18nT(loc, 'speaker_matt'),
      tag: i18nT(loc, 'boss_png_stamp'),
      isGolden: false,
    };
  }
  if (mode === 'daily') {
    return {
      kind: 'portrait',
      id: 'daily_bot',
      artPath: 'assets/characters/bot-smart.webp',
      label: i18nT(loc, 'speaker_bot'),
      tag: i18nT(loc, 'daily_share_fallback_mod'),
      isGolden: false,
    };
  }
  const ep = view.campaign && view.campaign.epilogue;
  const sp = (ep && ep.speaker) || 'lena';
  const em = (ep && ep.emotion) || 'happy';
  return {
    kind: 'portrait',
    id: (ep && ep.id) || 'campaign',
    artPath: `assets/characters/${sp}-${em}.webp`,
    label: i18nT(loc, `speaker_${sp}`),
    tag: (ep && ep.badge) || i18nT(loc, 'pass_stamp_shipped'),
    isGolden: false,
  };
}

/**
 * Pure zero-DOM data builder for all 4 Release Pass PNG card variants
 * (Ship Week, Free Run, Daily Grill, Dark Matt KO) in 'en', 'zh', or 'ru'.
 */
function buildReleasePassData(stateOrView, locale = DEFAULT_LOCALE, opts = {}) {
  const loc = ensureLocale(locale);
  const view = resolveViewForHelper(stateOrView, loc) || {};
  const isBoss = Boolean(view.boss && view.boss.active);
  const isDaily = Boolean(!isBoss && view.daily && view.daily.active);
  const isRun = Boolean(!isBoss && !isDaily && view.run && view.run.active);
  const mode = isBoss ? 'boss' : (isDaily ? 'daily' : (isRun ? 'run' : 'campaign'));
  const closedSnap = isRun ? resolveRunClosedSnapshotForPass(view) : null;

  const headerColor = isBoss ? '#842950' : (isDaily ? '#8c3500' : (isRun ? '#20584d' : '#1b1713'));
  let stampValue = isBoss ? 'KO' : ((closedSnap && closedSnap.rank) || (view.rank && view.rank.rank) || 'A');
  let stampLabel = isBoss ? i18nT(loc, 'boss_png_stamp') : i18nT(loc, 'pass_stamp_rank');
  let stampHighlight = stampValue === 'S' || stampValue === 'KO';

  const repoHealth = Math.round(
    (closedSnap && closedSnap.repoHealth)
    ?? (view.resources && view.resources.repoHealth)
    ?? 100,
  );
  const score = Math.round(
    (closedSnap && closedSnap.score)
    ?? (view.rank && view.rank.score)
    ?? (view.campaign && view.campaign.score)
    ?? 0,
  );
  const tornados = isDaily
    ? Math.round((view.daily && view.daily.tornadoCount) || 0)
    : (closedSnap
      ? Math.round(closedSnap.tornadoHits ?? (closedSnap.breakdown && closedSnap.breakdown.tornadoes) ?? 0)
      : Math.round((view.trail && view.trail.tornadoHits) || 0));

  let title;
  let subtitle;
  let detailsLine1;
  let detailsLine2;

  if (isBoss) {
    const bossRank = (view.rank && view.rank.rank) || 'C';
    title = i18nT(loc, 'boss_png_title');
    subtitle = i18nT(loc, 'boss_png_sub', {
      round: view.boss.round || 1,
      hp: view.boss.playerHp ?? 0,
      maxCombo: view.boss.maxCombo || 0,
    });
    detailsLine1 = i18nT(loc, view.boss.vibecodeTriggered ? 'boss_png_line1_vibecode' : 'boss_png_line1_clean');
    detailsLine2 = i18nT(loc, 'boss_png_line2', { rank: bossRank, score });
  } else if (isDaily) {
    const localizedDate = view.daily.dateStr ? formatDate(loc, view.daily.dateStr) : '';
    title = i18nT(loc, 'pass_daily_title', {
      dayNumber: view.daily.dayNumber || 1,
      dateStr: localizedDate,
    });
    subtitle = i18nT(loc, 'pass_metrics_daily', {
      score,
      peak: Math.round(view.daily.peakContextK || 0),
      tornados,
      hp: repoHealth,
    });
    detailsLine1 = i18nT(loc, 'pass_line1_daily_moves', {
      strip: view.daily.moveStrip || '1/2 🟢✅',
    });
    const modTitle = view.daily.modifier && view.daily.modifier.title;
    detailsLine2 = modTitle
      ? i18nT(loc, 'pass_line2_daily_mod', { mod: modTitle })
      : i18nT(loc, 'pass_line2_style', { style: (view.persona && view.persona.name) || i18nT(loc, 'pass_default_style') });
  } else if (isRun) {
    const daysDone = closedSnap
      ? closedSnap.days
      : (Array.isArray(view.run.completedNodes) ? view.run.completedNodes.length : 0);
    title = i18nT(loc, 'pass_run_title', {
      days: formatUnit(loc, 'day', daysDone),
      seed: view.run.seed || 1,
    });
    subtitle = i18nT(loc, 'pass_metrics_default', { hp: repoHealth, score, tornados });
    const chipNames = (view.synergies || []).map((s) => s.name).filter(Boolean);
    detailsLine1 = i18nT(loc, 'pass_line1_chips', {
      chips: chipNames.length ? chipNames.join(', ') : i18nT(loc, 'pass_clean_stack'),
    });
    detailsLine2 = i18nT(loc, 'pass_line2_style', {
      style: (view.persona && view.persona.name) || i18nT(loc, 'pass_default_style'),
    });
  } else {
    const ep = view.campaign && view.campaign.epilogue;
    const finale=view.campaign?.ending;
    stampValue = finale?.outcome==='lost'?'9/10':'10/10';
    stampLabel = i18nT(loc, finale?.stampKey || 'pass_stamp_shipped');
    stampHighlight = true;
    title = finale?i18nT(loc,finale.titleKey):(ep && ep.title) || i18nT(loc, 'pass_campaign_fallback_title');
    const peak = Math.round(
      (view.campaign && view.campaign.peakContextK)
      ?? (stateOrView && stateOrView.peakTokens)
      ?? (view.resources && view.resources.contextK)
      ?? 0,
    );
    const rb = Math.round((view.trail && view.trail.riskBuilds) || 0);
    subtitle = i18nT(loc, 'pass_metrics_campaign_v2', { peak, rb, t: tornados });

    const guardrailFiles = (view.synergies || [])
      .map((s) => s.envFile || CAMPAIGN_RETRO_FILE_BY_ID[s.id] || s.name)
      .filter(Boolean);
    const intercepts = Math.round((view.trail && view.trail.guardrailIntercepts) || 0);
    if (guardrailFiles.length === 0) {
      detailsLine1 = i18nT(loc, 'pass_line1_no_guardrails');
    } else if (intercepts > 0) {
      detailsLine1 = i18nT(loc, 'pass_line1_guardrails_intercepts', {
        files: guardrailFiles.join(', '),
        n: intercepts,
      });
    } else {
      detailsLine1 = i18nT(loc, 'pass_line1_guardrails', {
        files: guardrailFiles.join(', '),
      });
    }

    const l1 = Math.round((view.campaign && view.campaign.symptomHintsUsed) || 0);
    const l2 = Math.round((view.campaign && view.campaign.directHintsUsed) || 0);
    const autonomy = l2 > 0
      ? i18nT(loc, 'autonomy_l2_used', { n: l2 })
      : (l1 > 0 ? i18nT(loc, 'autonomy_l1_only', { k: l1 }) : i18nT(loc, 'autonomy_no_hints'));
    const retries = Math.round((view.campaign && view.campaign.stageRetries) || 0);
    const attempts = retries === 0
      ? i18nT(loc, 'pass_attempts_first_try')
      : i18nT(loc, 'pass_attempts_retries', { n: retries });
    detailsLine2 = i18nT(loc, 'pass_line2_campaign_v2', { autonomy, attempts });
  }

  const synergies = isBoss
    ? []
    : (view.synergies || [])
      .map((s) => {
        if (!s) return null;
        const label = (!isRun && !isDaily)
          ? (s.envFile || CAMPAIGN_RETRO_FILE_BY_ID[s.id] || s.name)
          : s.name;
        if (!label) return null;
        return {
          id: s.id || '',
          name: label,
          cursed: Boolean(s.cursed),
          rarity: s.rarity || 'common',
        };
      })
      .filter(Boolean);

  const showcase = resolveReleasePassShowcase(view, mode, loc, opts);

  return {
    locale: loc,
    mode,
    headerColor,
    header: i18nT(loc, 'pass_header'),
    stampValue,
    stampLabel,
    stampHighlight,
    title,
    subtitle,
    detailsLine1,
    detailsLine2,
    synergies,
    showcase,
    footer: i18nT(loc, 'pass_footer'),
    filename: opts.filename || 'skill-grill-pass.png',
    shareTitle: i18nT(loc, 'pass_share_title'),
    shareText: title,
    readyStatus: i18nT(loc, 'sharePngReady'),
    failedStatus: i18nT(loc, 'sharePngFailed'),
  };
}

function observe(S) {
  const m = S.mission;
  const wf = S.shelf.wayfinderMap;
  const noisyBlocks = (S.stack || []).filter((b) => b.noise && !b.jargon);
  const noisyK = noisyBlocks.reduce((sum, b) => sum + b.tokensK, 0);
  const heaviestNoiseK = noisyBlocks.reduce((mx, b) => Math.max(mx, b.tokensK), 0);
  const legal = legalActionIds(S);
  const legalMeta = {};
  for (const actId of legal) {
    legalMeta[actId] = {
      ...(getModePolicy(S).projectHistory && { forecast: campaignForecast(S, actId) }),
      hourCost: hourCost(S, actId),
      tokenCost: tokenCost(S, actId),
      reviewRisk: (actId === 'implement' || actId === 'implement-spec' || getModePolicy(S).projectHistory) ? getReviewRisk(S, actId) : 0,
      fixHours: (actId === 'review_fix' && m && m.pendingReviewChoice) ? m.pendingReviewChoice.fixHours : 0,
      pushDamage: (actId === 'review_push' && m && m.pendingReviewChoice) ? m.pendingReviewChoice.pushDamage : 0,
    };
  }
  const boss = (S.boss && S.boss.active)
    ? (() => {
      const isBossHardcore = Boolean(S.hardcoreQualified && S.settings && S.settings.hideBadgesFromAct1);
      const rawAtk = S.boss.currentAttack || BOSS_ATTACKS.find((a) => a.id === S.boss.currentAttackId) || null;
      const locAtk = rawAtk ? localizeBossAttack(rawAtk, 'en', { hideSpoilerBadges: isBossHardcore }) : null;
      const isDisguisedFeint = Boolean(isBossHardcore && rawAtk && rawAtk.isFeint);
      const publicAttackId = rawAtk ? (isDisguisedFeint ? 'disguised_attack' : rawAtk.id) : null;
      return {
        bossHp: S.boss.bossHp,
        bossMaxHp: S.boss.bossMaxHp,
        playerHp: S.boss.playerHp,
        playerMaxHp: S.boss.playerMaxHp,
        phase: S.boss.phase,
        round: S.boss.round,
        phase2Turns: S.boss.phase2Turns || 0,
        superCharge: S.boss.superCharge,
        exReady: S.boss.superCharge >= 50,
        combo: S.boss.combo || 0,
        lockedMoveId: S.boss.lockedMoveId,
        cdConflictsDone: S.boss.cdConflictsDone || 0,
        cdMax: S.boss.cdMax || 2,
        pattern: S.boss.pattern || 'standard',
        rematchCount: S.boss.rematchCount || 0,
        hideSpoilerBadges: isBossHardcore,
        currentAttackId: publicAttackId,
        currentAttack: rawAtk ? {
          id: publicAttackId,
          disguised: isDisguisedFeint,
          name: locAtk ? locAtk.name : '',
          badge: (locAtk && !isBossHardcore) ? locAtk.badge : '',
          telegraph: locAtk ? locAtk.telegraph : '',
          isCdTrap: Boolean(rawAtk.isCdTrap),
          dmg: rawAtk.dmg,
        } : null,
      };
    })()
    : null;
  return {
    mode: resolveMode(S),
    policy: getModePolicy(S),
    stage: S.stage,
    ...(isAnalytics(S) && {analytics:true}),
    ...(m.release && {release:true}),
    ...(m.release?.savedDemo && {releaseSavedDemo:true}),
    ...(m.release?.candidate && {releaseHasCandidate:true}),
    ...(m.billing && {billing:true}),
    levelNum: m.num,
    act: m.act,
    runActive: Boolean(S.run && S.run.active),
    runPhase: S.run ? S.run.phase : 'stage',
    runDay: S.run ? S.run.day : 0,
    overtimeDay: S.run ? S.run.overtimeDay : 0,
    runChoices: (S.run && S.run.phase === 'map' && Array.isArray(S.run.currentChoices))
      ? S.run.currentChoices.map((c) => {
          const locNode = localizeRunNode(c, 'en', S, {
            isCurrentChoice: true,
            collectedChipCount: getCollectedRetroChipSet(S).size,
            totalRetroCount: RETRO_UPGRADES.length,
            eligibleRetroCount: getEligibleRetroUpgrades(S).length,
          });
          return {
            type: c.type,
            scenarioId: c.scenarioId,
            hoursBudget: locNode ? locNode.hoursBudget : 8,
            hasRetro: Boolean(locNode && locNode.hasRetro),
            hazardIds: (locNode && Array.isArray(locNode.hazardIds)) ? locNode.hazardIds : [],
            startContextK: (locNode && locNode.startContextK) || 0,
          };
        })
      : [],
    dailyActive: Boolean(S.daily && S.daily.active),
    dailyModifierId: S.daily && S.daily.modifier ? S.daily.modifier.id : null,
    personaId: (S.persona && S.persona.id) || 'default',
    maxRetroSlots: getMaxRetroSlots(S),
    denisBombsCount: (S.shelf && Array.isArray(S.shelf.denisBombs)) ? S.shelf.denisBombs.length : 0,
    unrehabilitatedHacks: Math.max(0, ((S.trail && S.trail.denisHacksUsed) || 0) - ((S.trail && S.trail.denisHacksRehabilitated) || 0)),
    preOt6Rebuild: Boolean(m && m.preOt6Rebuild),
    boss,
    totalStages: S.totalStages,
    stagesCleared: S.stagesCleared,
    hoursLeft: S.hoursLeft,
    hoursLimit: S.hoursLimit,
    turnsLeft: S.hoursLeft,
    repoHealth: S.repoHealth,
    stability: S.repoHealth,
    contextK: S.contextK,
    tokens: S.contextK,
    zone: S.zone.id,
    smartZoneLimit: getEffectiveSmartMax(S),
    compactMinK: getCompactMinK(S),
    noisyK,
    heaviestNoiseK,
    noisySpec: Boolean(m.noisySpec),
    caprice: (getModePolicy(S).hasLenaCaprices && m.caprice) ? { id: m.caprice.id, bonusScore: m.caprice.bonusScore } : null,
    freeActionsUsed: m.freeActionsUsed || 0,
    freeActionsCap: Number.isFinite(m.freeActionsCap) ? m.freeActionsCap : null,
    strictReview: Boolean(m.strictReview),
    clearTax: Boolean(m.clearTax),
    clearReady: isReadyForClear(S),
    ciFlakeActive: Boolean(m.ciFlakeActive),
    contextDriftPenaltyK: Number(m.contextDriftPenaltyK || 0),
    stageClears: Number(m.stageClears || 0),
    stageUsedGrillMe: Boolean(m.stageUsedGrillMe),
    overtimeRiskMult: m.overtimeRiskMult || 1,
    legalMeta,
    ...(getModePolicy(S).projectHistory && { assignments:assignmentOptions(S) }),
    shift: S.shift,
    configured: S.shelf.docsAgents,
    glossary: S.shelf.glossary,
    archDebtCleared: S.shelf.archDebtCleared,
    retroCount: S.shelf.retroChips.length,
    retroChips: S.shelf.retroChips.slice(),
    missionKind: m.kind,
    scenarioId: m.scenarioId,
    offRepo: Boolean(m.offRepo),
    multiTicket: m.multiTicket,
    bugOnly: m.bugOnly,
    publishPr: m.publishPr,
    jargonFog: m.jargonFog,
    jargonCleared: m.jargonCleared,
    backlogChaos: m.backlogChaos,
    triaged: m.triaged,
    mudDebt: m.mudDebt,
    archSurveyed: m.archSurveyed,
    archPlanned: m.archPlanned,
    archRefactored: m.archRefactored,
    archCleaned: m.archRefactored,
    bugActive: m.bugActive,
    bugFixed: m.bugFixed,
    redLoopBuilt: m.bugFixed,
    externalUnknown: m.externalUnknown,
    researched: m.researched,
    stakeholderBlocked: m.stakeholderBlocked,
    questionnaireDone: m.questionnaireDone,
    epicScale: m.epicScale,
    wayfound: m.wayfound,
    wayfinderCharted: Boolean(wf),
    wayfinderResolved: wf ? wf.resolved : 0,
    wayfinderTotal: wf ? wf.total : 0,
    wayfinderDestination: wf ? wf.destination : null,
    wayfinderJustWorkedInWindow: m.wayfinderJustWorkedInWindow,
    grilled: m.grilled,
    grillSource: m.grillSource,
    uiFog: m.uiFog,
    handoffReady: m.handoffReady,
    prototyped: m.prototyped,
    prototypeReturned: m.prototypeReturned,
    handoffExternal: Boolean(m.handoffExternal),
    handoffExternalDone: Boolean(m.handoffExternalDone),
    specDone: m.specDone,
    specCompacted: m.specCompacted,
    ticketsDone: m.ticketsDone,
    ticketsRemaining: m.ticketsRemaining,
    planningInWindow: m.planningInWindow,
    implementDirtyInWindow: m.implementDirtyInWindow,
    ...(manualBuild(S) && {canContinueBuild:true}),
    windowCompacted: m.windowCompacted,
    subagentReviewed: m.subagentReviewed,
    nightSubagentChecked: Boolean(hasContractReview(S)),
    d4CompromiseFactors: getD4CompromiseFactors(S),
    canNightSubagentPrecheck: canNightSubagentPrecheck(S),
    humanWall: m.humanWall,
    wizardDone: m.wizardDone,
    pendingReviewChoice: Boolean(m.pendingReviewChoice),
    pendingGlossaryChoice: Boolean(m.pendingGlossaryChoice),
    pendingWayfinderChoice: Boolean(m.pendingWayfinderChoice),
    wayfinderOpenBranches: wf ? (wf.tickets || []).filter((t) => !t.resolved && (!m.billing || t.status === 'open')).length : 0,
    wayfinderHoursSaved: wf ? Number(wf.hoursSavedTotal || 0) : 0,
    glossaryWording: (S.shelf && S.shelf.glossaryWording) || null,
    glossaryProofResult: m.glossaryProofResult || null,
    reviewFixHours: m.pendingReviewChoice ? m.pendingReviewChoice.fixHours : 0,
    buildDeadline: buildDeadline(S),
    reviewFixFatal: isReviewFixFatal(S),
    reviewFixCleanFatal: Boolean(m.pendingReviewChoice && buildDeadline(S, m.pendingReviewChoice)?.cleanFatal),
    reviewPushBaseDamage: m.pendingReviewChoice ? (m.pendingReviewChoice.pushDamage || 0) : 0,
    reviewPushDamage: (() => {
      if (!m.pendingReviewChoice) return 0;
      const tddReady = hasChip(S, 'tdd_seams') && getSynergyUsesLeft(S, 'tdd_seams') > 0;
      const pushHit = tddReady ? 0 : (m.pendingReviewChoice.pushDamage || 0);
      return pushHit + getPendingBuildGuaranteedHpLoss(S, m.pendingReviewChoice).total;
    })(),
    retroWindow: m.retroWindow,
    retroCleared: m.retroCleared,
    retroChoices: (m.retroChoices || []).slice(),
    unresolvedDebt: S.trail.unresolvedDebt,
    tornadoHits: Number((S.trail && S.trail.tornadoHits) || 0),
    stageRetries: Number(S.stageRetries || 0),
    score: getModePolicy(S).hasRankAndScore ? S.score : 0,
  };
}

function resolveDebriefCmd(actionId, loc, legacyFallback = '') {
  if (!actionId) return legacyFallback;
  if (String(actionId).startsWith('wayfinder_pick_')) return '/wayfinder';
  if (actionId === 'glossary_precise') return i18nT(loc, 'debrief_cmd_glossary_precise');
  if (actionId === 'glossary_vague') return i18nT(loc, 'debrief_cmd_glossary_vague');
  if (String(actionId).startsWith('denis_hack')) {
    return i18nT(loc, 'debrief_cmd_denis_hack');
  }
  const debriefKey = getLocaleEntry(loc, `debrief_cmd_${actionId}`);
  if (typeof debriefKey === 'string') return debriefKey;
  const actCmd = getLocaleEntry(loc, `act_${actionId}_cmd`);
  if (typeof actCmd === 'string') return actCmd;
  if (SKILLS[actionId] && SKILLS[actionId].cmd) return SKILLS[actionId].cmd;
  return legacyFallback || String(actionId);
}

function formatDebriefEntries(rawLog, loc, state = null) {
  if (!Array.isArray(rawLog)) return [];
  const archiveFallback = i18nT(loc, 'debriefArchiveGroupTitle');
  return rawLog.map((e) => {
    if (!e || typeof e !== 'object') {
      return {
        action: '',
        actionCmd: typeof e === 'string' ? e : '',
        ok: false,
        notice: '',
        rec: '',
        recCmd: '',
        rolledBack: false,
        usedDirectHint: false,
        stageNum: null,
        stageTitle: archiveFallback,
        hoursLost: 0,
      };
    }
    const legacyLabel = typeof e.label === 'string' ? e.label : '';
    const stageNum = (typeof e.stageNum === 'number' && Number.isFinite(e.stageNum) && e.stageNum > 0)
      ? Math.floor(e.stageNum)
      : null;
    const rawStageTitle = e.stageTitle !== undefined
      ? resolveMsg(loc, e.stageTitle, typeof e.stageTitle === 'string' ? e.stageTitle : '', state)
      : '';
    const out = {
      action: e.action || '',
      actionCmd: resolveDebriefCmd(e.action, loc, legacyLabel),
      ...(e.forecast && { forecast: clone(e.forecast), spentHours: e.spentHours }),
      ok: Boolean(e.ok),
      notice: e.notice || '',
      rec: e.rec !== e.action ? (e.rec || '') : '',
      recCmd: e.rec && e.rec !== e.action ? resolveDebriefCmd(e.rec, loc, '') : '',
      rolledBack: Boolean(e.rolledBack),
      usedDirectHint: Boolean(e.usedDirectHint),
      stageNum,
      stageTitle: rawStageTitle || (stageNum === null ? archiveFallback : ''),
      hoursLost: Number.isFinite(Number(e.hoursLost)) ? Math.max(0, Math.round(Number(e.hoursLost))) : 0,
    };
    if (e.consequence !== undefined) {
      out.consequence = resolveMsg(loc, e.consequence, '', state);
    }
    return out;
  });
}

function buildStageGoals(S, loc) {
  const m = S && S.mission;
  const policy = getModePolicy(S);
  if (
    !m
    || !policy.projectHistory
    || m.retroWindow
    || m.tutorial
    || (Array.isArray(m.milestones) && m.milestones.length >= 3)
    || (S.run && S.run.active)
    || (S.daily && S.daily.active)
    || (S.boss && S.boss.active)
  ) {
    return null;
  }
  const num = Number(m.num || 0);
  if (num < 2 || num > 9) return null;

  const mkStep = (id, label, done, active, detail) => {
    const isDone = Boolean(done);
    const isActive = !isDone && Boolean(active);
    const status = isDone ? 'done' : (isActive ? 'active' : 'pending');
    return {
      id,
      label,
      status,
      done: isDone,
      active: isActive,
      detail: detail || '',
    };
  };

  let steps = null;
  const scId = m.scenarioId;

  if (num === 2) {
    const isCurated = scId === 'wh-storm-triage';
    const triaged = Boolean(m.triaged);
    const totalTickets = Math.max(2, Number(m.ticketsTotal) || 2);
    const rem = Number.isFinite(Number(m.ticketsRemaining)) ? Number(m.ticketsRemaining) : totalTickets;
    const t1Done = Boolean(m.prMerged || rem < totalTickets);
    const t2Done = Boolean(m.prMerged || rem === 0);
    steps = [
      mkStep(
        'triage_inbox',
        i18nT(loc, isCurated ? 'stageGoal_s2_triage' : 'stageGoal_s2_triage_generic'),
        triaged,
        !triaged,
        i18nT(loc, 'stageGoal_s2_triage_detail'),
      ),
      mkStep(
        'build_ticket_1',
        i18nT(loc, isCurated ? 'stageGoal_s2_t1' : 'stageGoal_s2_t1_generic'),
        t1Done,
        triaged && !t1Done,
        i18nT(loc, 'stageGoal_s2_t1_detail'),
      ),
      mkStep(
        'build_ticket_2',
        i18nT(loc, isCurated ? 'stageGoal_s2_t2' : 'stageGoal_s2_t2_generic'),
        t2Done,
        triaged && t1Done && !t2Done,
        i18nT(loc, 'stageGoal_s2_t2_detail'),
      ),
    ];
  } else if (num === 3) {
    const isCurated = scId === 'wh-flaky-bug';
    const src = Array.isArray(m.sources) ? m.sources[0] : null;
    const logsDone = Boolean(m.bugFixed || (src && sourceReady(S, src)) || m.pendingReviewChoice);
    const fixDone = Boolean(m.bugFixed);
    steps = [
      mkStep(
        'study_logs',
        i18nT(loc, isCurated ? 'stageGoal_s3_logs' : 'stageGoal_s3_logs_generic'),
        logsDone,
        !logsDone,
        i18nT(loc, 'stageGoal_s3_logs_detail'),
      ),
      mkStep(
        'fix_bug',
        i18nT(loc, isCurated ? 'stageGoal_s3_fix' : 'stageGoal_s3_fix_generic'),
        fixDone,
        logsDone && !fixDone,
        i18nT(loc, 'stageGoal_s3_fix_detail'),
      ),
    ];
  } else if (num === 4) {
    const isCurated = scId === 'cart-oneclick-ui';
    const protoReturned = Boolean(m.prototypeReturned);
    const protoWaitingReturn = Boolean(m.prototyped && !m.prototypeReturned);
    const ruleDone = Boolean(m.grilled);
    const planDone = Boolean(m.specDone && m.ticketsDone);
    const shipDone = Boolean(m.prMerged || (m.ticketsDone && Number(m.ticketsRemaining) === 0));
    const protoLabel = protoWaitingReturn
      ? i18nT(loc, 'stageGoal_s4_proto_return')
      : i18nT(loc, isCurated ? 'stageGoal_s4_proto' : 'stageGoal_s4_proto_generic');
    const planLabel = (m.specDone && !m.ticketsDone && isCurated)
      ? i18nT(loc, 'stageGoal_s4_plan_tickets')
      : i18nT(loc, isCurated ? 'stageGoal_s4_plan' : 'stageGoal_s4_plan_generic');
    steps = [
      mkStep('proto_coupon', protoLabel, protoReturned, !protoReturned, i18nT(loc, 'stageGoal_s4_proto_detail')),
      mkStep(
        'rule_coupon',
        i18nT(loc, isCurated ? 'stageGoal_s4_rule' : 'stageGoal_s4_rule_generic'),
        ruleDone,
        protoReturned && !ruleDone,
        i18nT(loc, 'stageGoal_s4_rule_detail'),
      ),
      mkStep('plan_cart', planLabel, planDone, protoReturned && ruleDone && !planDone, i18nT(loc, 'stageGoal_s4_plan_detail')),
      mkStep(
        'ship_cart',
        i18nT(loc, isCurated ? 'stageGoal_s4_ship' : 'stageGoal_s4_ship_generic'),
        shipDone,
        planDone && !shipDone,
        i18nT(loc, 'stageGoal_s4_ship_detail'),
      ),
    ];
  } else if (num === 5) {
    const jargonDone = Boolean(m.jargonCleared);
    const pitchDone = Boolean(m.pitch || m.grilled);
    const deliverDone = Boolean(m.prMerged || (S.project && S.project.pilot && S.project.pilot.id && m.pitch));
    steps = [
      mkStep('clear_jargon', i18nT(loc, 'stageGoal_s5_jargon'), jargonDone, !jargonDone, i18nT(loc, 'stageGoal_s5_jargon_detail')),
      mkStep('draft_pitch', i18nT(loc, 'stageGoal_s5_pitch'), pitchDone, jargonDone && !pitchDone, i18nT(loc, 'stageGoal_s5_pitch_detail')),
      mkStep('deliver_pitch', i18nT(loc, 'stageGoal_s5_deliver'), deliverDone, pitchDone && !deliverDone, i18nT(loc, 'stageGoal_s5_deliver_detail')),
    ];
  } else if (num === 6) {
    const isCurated = scId === 'auth-middleware-debt';
    const researchDone = Boolean(m.researched);
    const archDone = Boolean(m.archPlanned || m.archRefactored);
    const archWaitingAgree = Boolean(m.archSurveyed && !archDone);
    const shipDone = Boolean(m.prMerged || (m.auth && S.project && S.project.access));
    const archLabel = archWaitingAgree
      ? i18nT(loc, 'stageGoal_s6_arch_agree')
      : i18nT(loc, 'stageGoal_s6_arch');
    steps = [
      mkStep('check_api', i18nT(loc, 'stageGoal_s6_research'), researchDone, !researchDone, i18nT(loc, 'stageGoal_s6_research_detail')),
      mkStep('shared_access', archLabel, archDone, (researchDone || archWaitingAgree) && !archDone, i18nT(loc, 'stageGoal_s6_arch_detail')),
      mkStep(
        'ship_auth',
        i18nT(loc, isCurated ? 'stageGoal_s6_ship' : 'stageGoal_s6_ship_generic'),
        shipDone,
        researchDone && archDone && !shipDone,
        i18nT(loc, 'stageGoal_s6_ship_detail'),
      ),
    ];
  } else if (num === 7) {
    const isCurated = scId === 'db-zero-downtime-map';
    const wfMap = S.shelf && S.shelf.wayfinderMap;
    const mapDone = Boolean(m.billing ? m.billing.map : (wfMap || m.wayfound));
    const branchesDone = Boolean(m.wayfound);
    const planDone = Boolean(m.specDone || m.prMerged);
    const branchLabel = (mapDone && !branchesDone && wfMap && Number(wfMap.total) > 0)
      ? i18nT(loc, 'stageGoal_s7_branches_count', { done: Number(wfMap.resolved || 0), total: Number(wfMap.total) })
      : i18nT(loc, 'stageGoal_s7_branches');
    steps = [
      mkStep(
        'map_billing',
        i18nT(loc, isCurated ? 'stageGoal_s7_map' : 'stageGoal_s7_map_generic'),
        mapDone,
        !mapDone,
        i18nT(loc, 'stageGoal_s7_map_detail'),
      ),
      mkStep('resolve_branches', branchLabel, branchesDone, mapDone && !branchesDone, i18nT(loc, 'stageGoal_s7_branches_detail')),
      mkStep(
        'lock_plan',
        i18nT(loc, isCurated ? 'stageGoal_s7_plan' : 'stageGoal_s7_plan_generic'),
        planDone,
        branchesDone && !planDone,
        i18nT(loc, 'stageGoal_s7_plan_detail'),
      ),
    ];
  } else if (num === 8) {
    const isCurated = scId === 'ana-oauth-wall';
    const ownerDone = Boolean(m.questionnaireDone);
    const ownerWaiting = Boolean(!ownerDone && m.questionnaire && m.questionnaire.status === 'waiting');
    const waitHours = ownerWaiting ? Math.max(1, Number(m.questionnaire.remaining) || 1) : 1;
    const accessDone = Boolean(m.wizardDone);
    const formulaDone = isAnalytics(S) ? Boolean(m.definition) : Boolean(m.definition || m.grilled);
    const packetSent = Boolean(m.handoffExternalDone);
    const shipDone = Boolean(m.prMerged);
    const ownerLabel = ownerWaiting
      ? i18nT(loc, isCurated ? 'stageGoal_s8_owner_wait' : 'stageGoal_s8_owner_wait_generic', { h: waitHours })
      : i18nT(loc, isCurated ? 'stageGoal_s8_owner' : 'stageGoal_s8_owner_generic');
    const packetLabel = (packetSent && !shipDone)
      ? i18nT(loc, 'stageGoal_s8_packet_build')
      : i18nT(loc, isCurated ? 'stageGoal_s8_packet' : 'stageGoal_s8_packet_generic');
    steps = [
      mkStep('churn_owner', ownerLabel, ownerDone, !ownerDone, i18nT(loc, 'stageGoal_s8_owner_detail')),
      mkStep(
        'demo_access',
        i18nT(loc, isCurated ? 'stageGoal_s8_access' : 'stageGoal_s8_access_generic'),
        accessDone,
        !accessDone && (ownerWaiting || ownerDone),
        i18nT(loc, 'stageGoal_s8_access_detail'),
      ),
      mkStep(
        'churn_formula',
        i18nT(loc, isCurated ? 'stageGoal_s8_formula' : 'stageGoal_s8_formula_generic'),
        formulaDone,
        !formulaDone && ownerDone,
        i18nT(loc, 'stageGoal_s8_formula_detail'),
      ),
      mkStep(
        'denis_packet',
        packetLabel,
        shipDone,
        !shipDone && ((accessDone && formulaDone) || packetSent),
        i18nT(loc, 'stageGoal_s8_packet_detail'),
      ),
    ];
  } else if (num === 9) {
    const isCurated = scId === 'pay-nightshift-pack';
    const jargonDone = Boolean(m.jargonCleared);
    const ruleDone = Boolean(m.grilled);
    const planDone = Boolean(m.specDone && m.ticketsDone);
    const shipDone = Boolean(m.prMerged || (m.ticketsDone && Number(m.ticketsRemaining) === 0));
    const planLabel = (m.specDone && !m.ticketsDone && isCurated)
      ? i18nT(loc, 'stageGoal_s9_plan_tickets')
      : i18nT(loc, isCurated ? 'stageGoal_s9_plan' : 'stageGoal_s9_plan_generic');
    const graphDone = Array.isArray(m.graph?.jobs) ? m.graph.jobs.length : 0;
    const graphTotal = Array.isArray(m.graph?.nodes) ? m.graph.nodes.length : 0;
    const shipLabel = (m.ticketsDone && !shipDone && graphDone > 0 && graphTotal > 0 && isCurated)
      ? i18nT(loc, 'stageGoal_s9_ship_count', { done: graphDone, total: graphTotal })
      : i18nT(loc, isCurated ? 'stageGoal_s9_ship' : 'stageGoal_s9_ship_generic');
    steps = [
      mkStep(
        'clear_jargon',
        i18nT(loc, isCurated ? 'stageGoal_s9_jargon' : 'stageGoal_s9_jargon_generic'),
        jargonDone,
        !jargonDone,
        i18nT(loc, 'stageGoal_s9_jargon_detail'),
      ),
      mkStep(
        'refund_rule',
        i18nT(loc, isCurated ? 'stageGoal_s9_rule' : 'stageGoal_s9_rule_generic'),
        ruleDone,
        jargonDone && !ruleDone,
        i18nT(loc, 'stageGoal_s9_rule_detail'),
      ),
      mkStep('plan_receipts', planLabel, planDone, jargonDone && ruleDone && !planDone, i18nT(loc, 'stageGoal_s9_plan_detail')),
      mkStep('ship_receipts', shipLabel, shipDone, planDone && !shipDone, i18nT(loc, 'stageGoal_s9_ship_detail')),
    ];
  }

  if (!steps || !steps.length) return null;
  const done = steps.filter((stp) => stp.done).length;
  const total = steps.length;
  return {
    isAutoTrack: true,
    lead: i18nT(loc, 'stageGoalsLead'),
    ariaLabel: i18nT(loc, 'stageGoalsAria'),
    badgeLabel: i18nT(loc, done >= total ? 'stageGoalsBadgeDone' : 'stageGoalsBadge', { done, total }),
    done,
    total,
    steps,
  };
}

function buildStage10Milestones(S, loc) {
  const m = S && S.mission;
  const policy = getModePolicy(S);
  if (!m || !policy.focusedTable || !Array.isArray(m.milestones) || m.milestones.length < 3 || m.retroWindow) {
    return null;
  }
  const m1Done = (!m.jargonFog || m.jargonCleared)
    && (!m.externalUnknown || m.researched)
    && (!m.stakeholderBlocked || m.questionnaireDone);
  const m2Done = (!m.epicScale || m.wayfound)
    && (!m.uiFog || m.prototypeReturned);
  const m3Done = Boolean(m.prMerged || m.retroWindow);
  const activeIndex = !m1Done ? 0 : (!m2Done ? 1 : 2);
  return {
    lead: i18nT(loc, 'stage10MilestonesLead'),
    ariaLabel: i18nT(loc, 'stage10MilestonesAria'),
    activeIndex,
    badgeLabel: i18nT(loc, 'stage10MilestoneBadge', { cur: activeIndex + 1 }),
    steps: [
      { id: 'gather_inputs', code: '1', label: i18nT(loc, 'stage10Milestone_1'), done: m1Done, active: activeIndex === 0 },
      { id: 'resolve_branches_and_prototype', code: '2', label: i18nT(loc, m.release?'relPlanning':'stage10Milestone_2'), done: m2Done, active: activeIndex === 1 },
      { id: 'ship_pr_to_prod', code: '3', label: i18nT(loc, m.release?'relVersion':'stage10Milestone_3'), done: m3Done, active: activeIndex === 2 },
    ],
  };
}

const STAGE_SUMMARY_KEYS = {
  'pay-checkout-setup': ['stage_summary_pay-checkout-setup_situation', 'stage_summary_pay-checkout-setup_goal'],
  'wh-storm-triage': ['stage_summary_wh-storm-triage_situation', 'stage_summary_wh-storm-triage_goal'],
  'wh-flaky-bug': ['stage_summary_wh-flaky-bug_situation', 'stage_summary_wh-flaky-bug_goal'],
  'cart-oneclick-ui': ['stage_summary_cart-oneclick-ui_situation', 'stage_summary_cart-oneclick-ui_goal'],
  'lena-pitch-offrepo': ['stage_summary_lena-pitch-offrepo_situation', 'stage_summary_lena-pitch-offrepo_goal'],
  'auth-middleware-debt': ['stage_summary_auth-middleware-debt_situation', 'stage_summary_auth-middleware-debt_goal'],
  'db-zero-downtime-map': ['stage_summary_db-zero-downtime-map_situation', 'stage_summary_db-zero-downtime-map_goal'],
  'ana-oauth-wall': ['stage_summary_ana-oauth-wall_situation', 'stage_summary_ana-oauth-wall_goal'],
  'pay-nightshift-pack': ['stage_summary_pay-nightshift-pack_situation', 'stage_summary_pay-nightshift-pack_goal'],
  'pay-friday-boss': ['stage_summary_pay-friday-boss_situation', 'stage_summary_pay-friday-boss_goal'],
};

function buildStageSummary(S, loc) {
  const m = S && S.mission;
  const policy = getModePolicy(S);
  if (!m || !policy.projectHistory || m.retroWindow || (S.run && S.run.active) || (S.daily && S.daily.active) || (S.boss && S.boss.active)) {
    return null;
  }
  const keys = m.scenarioId && STAGE_SUMMARY_KEYS[m.scenarioId];
  if (!keys) return null;
  const [sitKey, goalKey] = keys;
  const situation = i18nT(loc, sitKey);
  const goal = i18nT(loc, goalKey);
  if (!situation || situation === sitKey || !goal || goal === goalKey) return null;
  return { situation, goal };
}

function buildAutoShelfTrack(S, loc) {
  const m = S && S.mission;
  if (
    !m
    || m.retroWindow
    || (S.boss && S.boss.active)
    || (S.run && S.run.active && S.run.phase !== 'stage')
  ) {
    return null;
  }
  const sh = S.shelf || {};
  const rawSteps = [];
  const pushStep = (id, label, done, detail) => {
    rawSteps.push({ id, label, done: Boolean(done), detail: detail || label });
  };

  if (m.jargonFog) {
    pushStep('auto_jargon', i18nT(loc, 'autoTrack_jargon'), m.jargonCleared, i18nT(loc, 'autoTrack_jargon_detail'));
  }
  if (!sh.docsAgents && (m.multiTicket || m.backlogChaos || m.epicScale)) {
    pushStep('auto_setup', 'docs/agents', sh.docsAgents, i18nT(loc, 'shelfTrack_docs_agents'));
  }
  if (m.backlogChaos) {
    pushStep('auto_triage', i18nT(loc, 'autoTrack_triage'), m.triaged, i18nT(loc, 'autoTrack_triage_detail'));
  }
  if (m.externalUnknown) {
    pushStep('auto_research', i18nT(loc, 'autoTrack_research'), m.researched, i18nT(loc, 'autoTrack_research_detail'));
  }
  if (m.stakeholderBlocked) {
    pushStep('auto_questionnaire', i18nT(loc, 'autoTrack_questionnaire'), m.questionnaireDone, i18nT(loc, 'autoTrack_questionnaire_detail'));
  }
  if (m.mudDebt) {
    pushStep('auto_refactor', i18nT(loc, 'autoTrack_refactor'), m.archRefactored, i18nT(loc, 'autoTrack_refactor_detail'));
  }
  if (m.epicScale) {
    pushStep('auto_wayfinder', i18nT(loc, 'autoTrack_wayfinder'), m.wayfound, i18nT(loc, 'autoTrack_wayfinder_detail'));
  }
  if (m.uiFog) {
    pushStep('auto_prototype', i18nT(loc, 'autoTrack_prototype'), m.prototypeReturned, i18nT(loc, 'autoTrack_prototype_detail'));
  }

  if (m.bugOnly) {
    pushStep('auto_diagnose', i18nT(loc, 'autoTrack_diagnose'), m.diagnosed || m.bugFixed, i18nT(loc, 'autoTrack_diagnose_detail'));
    pushStep('auto_fix', i18nT(loc, 'autoTrack_fix'), m.bugFixed || m.prMerged, i18nT(loc, 'autoTrack_fix_detail'));
  } else if (m.offRepo) {
    pushStep('auto_grill_offrepo', i18nT(loc, 'autoTrack_grill_offrepo'), m.grilled || m.prMerged, i18nT(loc, 'autoTrack_grill_offrepo_detail'));
  } else {
    pushStep('auto_glossary', 'GLOSSARY.md', m.grilled, i18nT(loc, 'shelfTrack_glossary'));
    if (m.multiTicket) {
      pushStep('auto_spec', 'SPEC.md', sh.spec, i18nT(loc, 'shelfTrack_spec'));
      pushStep('auto_tickets', 'TICKETS', sh.tickets, i18nT(loc, 'shelfTrack_tickets'));
    }
    pushStep('auto_pr', i18nT(loc, 'shelfTrack_pr'), m.prMerged || m.retroWindow, i18nT(loc, 'autoTrack_pr_detail'));
  }

  if (!rawSteps.length) return null;
  let activeAssigned = false;
  const steps = rawSteps.map((stp) => {
    const isDone = stp.done;
    const isActive = !isDone && !activeAssigned;
    if (isActive) activeAssigned = true;
    return {
      id: stp.id,
      label: stp.label,
      status: isDone ? 'done' : (isActive ? 'active' : 'pending'),
      done: isDone,
      active: isActive,
      detail: stp.detail,
    };
  });
  const done = steps.filter((stp) => stp.done).length;
  const total = steps.length;
  return {
    isAutoTrack: true,
    lead: i18nT(loc, 'stageGoalsLead'),
    ariaLabel: i18nT(loc, 'stageGoalsAria'),
    badgeLabel: i18nT(loc, done >= total ? 'stageGoalsBadgeDone' : 'stageGoalsBadge', { done, total }),
    done,
    total,
    steps,
  };
}

function buildTutorialShelfTrack(S, loc) {
  const m = S.mission;
  if (!m || !m.tutorial || (S.run && S.run.active) || (S.daily && S.daily.active) || (S.boss && S.boss.active)) {
    return null;
  }
  const sh = S.shelf || {};
  return {
    lead: i18nT(loc, 'shelfTrackLead'),
    ariaLabel: i18nT(loc, 'shelfTrackAria'),
    steps: [
      { id: 'docs-agents', code: 'docs/agents', label: i18nT(loc, 'shelfTrack_docs_agents'), done: Boolean(sh.docsAgents) },
      // This step tracks requirements. An early /clear can leave just the glossary file.
      { id: 'glossary', code: 'GLOSSARY', label: i18nT(loc, 'shelfTrack_glossary'), done: Boolean(m.grilled) },
      { id: 'spec', code: 'SPEC', label: i18nT(loc, 'shelfTrack_spec'), done: Boolean(sh.spec) },
      { id: 'tickets', code: 'TICKETS', label: i18nT(loc, 'shelfTrack_tickets'), done: Boolean(sh.tickets) },
      { id: 'pr', code: 'PR', label: i18nT(loc, 'shelfTrack_pr'), done: Boolean(m.prMerged || m.retroWindow) },
    ],
  };
}

function getViewModel(S, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const m = S.mission;
  const actMeta = ACTS.find((a) => a.act === m.act) || ACTS[0];
  const playedSet = new Set(Array.isArray(S.playedSkills) ? S.playedSkills : []);
  const hideBadges = Boolean(S.settings && S.settings.hideBadgesFromAct1);
  const shelfChipsCount = (S.shelf && Array.isArray(S.shelf.retroChips)) ? S.shelf.retroChips.length : 0;
  const campaignRetro = isCampaignRetroMode(S);
  const retroSlotCount = (!campaignRetro && m && m.retroWindow && shelfChipsCount >= getMaxRetroSlots(S)) ? shelfChipsCount : 0;
  const activeRetroChoices = m && m.retroWindow
    ? (Array.isArray(m.retroChoices) && m.retroChoices.length ? m.retroChoices : pickRetroChoices(S))
    : (Array.isArray(m && m.retroChoices) ? m.retroChoices : []);
  const retroOfferCount = activeRetroChoices.length;
  const describeAction = (id, extra = {}) => {
    const policy = getModePolicy(S);
    const isWfPick = String(id).startsWith('wayfinder_pick_');
    const baseId = isWfPick ? 'wayfinder' : id;
    const meta = SKILLS[baseId] || { id, cmd: id, shortCmd: id, label: id, group: 'skill', suit: 'flow', modelInvoked: false };
    const introLvl = SKILL_INTRO_STAGE[baseId];
    const isFirstCampaignRetro = Boolean(
      campaignRetro
      && m && m.retroWindow
      && (id === 'retro-a' || id === 'retro-b' || id === 'retro-log')
      && S.trail && S.trail.retroFirstStage === Number(m.num || 1),
    );
    const isNew = Boolean(
      !hideBadges
      && !(S.run && S.run.active)
      && !(S.daily && S.daily.active)
      && (
        isFirstCampaignRetro
        || (introLvl >= 2 && introLvl === m.num && !playedSet.has(baseId))
      ),
    );
    const cmdEntry = getLocaleEntry(loc, `act_${baseId}_cmd`);
    const shortEntry = getLocaleEntry(loc, `act_${baseId}_short`);
    const labelEntry = getLocaleEntry(loc, `act_${baseId}_ru`);
    const focusEntry = getLocaleEntry(loc, `act_${baseId}_focus`);
    const stageKey = resolveLearnCopyKey(S, id, 'stage', loc);
    const whenKey = resolveLearnCopyKey(S, id, 'when', loc);
    const notKey = resolveLearnCopyKey(S, id, 'not', loc);
    const cardEffectKey = resolveCardStageEffectKey(S, id);
    const stageEntry = stageKey ? getLocaleEntry(loc, stageKey) : null;
    const whenEntry = getLocaleEntry(loc, whenKey);
    const notEntry = getLocaleEntry(loc, notKey);
    const cardEffectEntry = cardEffectKey ? getLocaleEntry(loc, cardEffectKey) : null;
    let dynamicLabel = typeof labelEntry === 'string' ? labelEntry : meta.label;
    let dynamicFocusLabel = typeof focusEntry === 'string' ? focusEntry : dynamicLabel;
    let wfBranchMeta = null;
    if (isWfPick && S.shelf && S.shelf.wayfinderMap && Array.isArray(S.shelf.wayfinderMap.tickets)) {
      const wf = S.shelf.wayfinderMap;
      const branchId = String(id).slice('wayfinder_pick_'.length);
      const branch = wf.tickets.find((t) => t && t.id === branchId) || null;
      const branchType = (branch && branch.type) || 'task';
      const branchTypeLabel = localizeWayfinderBranchType(branchType, loc);
      const branchTitle = branch
        ? (branch.titleKey ? resolveMsg(loc, { key: branch.titleKey, params: branch.titleParams }, branch.title || '') : (branch.title || ''))
        : branchId;
      const hasFogLink = Boolean(
        branch && branch.fogId && Array.isArray(wf.fogOfWar)
        && wf.fogOfWar.some((f) => f && f.id === branch.fogId && f.status === 'fog'),
      );
      dynamicFocusLabel = i18nT(loc, 'act_wayfinder_branch_focus', { type: branchTypeLabel, title: branchTitle });
      dynamicLabel = dynamicFocusLabel;
      wfBranchMeta = {
        branchId,
        branchType,
        branchTypeLabel,
        branchTitle,
        hasFogLink,
        fogHint: hasFogLink ? i18nT(loc, 'wf_choice_fog_hint') : '',
      };
    } else if (id === 'wayfinder' && S.shelf && S.shelf.wayfinderMap && !m.wayfound) {
      const wf = S.shelf.wayfinderMap;
      dynamicLabel = i18nT(loc, 'wayfinderCloseBranch', {
        cur: Math.min(wf.total, wf.resolved + 1),
        total: wf.total,
      });
      dynamicFocusLabel = i18nT(loc, 'act_wayfinder_close_focus');
    }
    if (id === 'handoff' && m && isReadyForHandoffBack(m)) {
      dynamicLabel = i18nT(loc, 'handoffReturnLabel');
      dynamicFocusLabel = i18nT(loc, 'act_handoff_return_focus');
    } else if (id === 'handoff') {
      dynamicFocusLabel = i18nT(loc, 'act_handoff_focus', { k: getHandoffPreview(S).nextK });
    }
    if (id === 'clear' && m.num === 2 && m.triaged && !m.implementDirtyInWindow
      && getModePolicy(S).focusedTable && S.contextK < 50) {
      dynamicFocusLabel = i18nT(loc, 'clearLowStack');
    }
    if (m.release && isWfPick) dynamicFocusLabel=i18nT(loc,'relQ_'+id.slice('wayfinder_pick_'.length));
    if (m.release && id==='await-reply') dynamicFocusLabel=dynamicLabel=i18nT(loc,'relReply');
    if (m.billing && isWfPick) dynamicFocusLabel = i18nT(loc,'billQ_'+id.slice('wayfinder_pick_'.length));
    if (id === 'implement' && hasAccessTicket(S)) {
      dynamicFocusLabel = i18nT(loc, !m.researched ? 'authNeedsApi' : m.archPlanned ? 'authShared' : 'authQuick');
    }
    if (policy.projectHistory && id === 'triage' && m.scenarioId === 'wh-storm-triage') dynamicFocusLabel = i18nT(loc,'inboxLabel');
    if (m.graph && id === 'implement') dynamicFocusLabel = graphTargets(m,id)?.[0].target;
    if (policy.projectHistory && id === 'implement' && nextTicket(m)) {
      dynamicFocusLabel = nextTicket(m) + (m.num === 1 ? ' · SPEC.md' : ' · '+i18nT(loc,'projectTracker'));
      dynamicLabel = dynamicFocusLabel;
    }
    if (isCart(S) && id === 'handoff' && isReadyForHandoffBack(m)) dynamicFocusLabel = i18nT(loc,'kitReturn');
    if (isAnalytics(S) && id === 'handoff') dynamicFocusLabel = i18nT(loc,'churnDenis');
    if (isAnalytics(S) && id === 'wizard') dynamicFocusLabel = i18nT(loc,'wizardTitle');
    if (isAnalytics(S) && id === 'questionnaire') dynamicFocusLabel = i18nT(loc,'surveySend');
    if (policy.projectHistory && id === 'implement-spec') dynamicFocusLabel = i18nT(loc,'graphTitle');
    if (policy.projectHistory && id === 'subagent') dynamicFocusLabel = i18nT(loc,'projectDelegate');
    if (policy.projectHistory && id === 'diagnose') {
      dynamicFocusLabel = i18nT(loc,requiredInputs(S,id).some(x => x.sourceId) ? 'projectDirect' : 'projectDiagnose');
    }
    if (id === 'subagent' && canNightSubagentPrecheck(S)) {
      dynamicFocusLabel = i18nT(loc, 'act_subagent_night_focus');
    }
    const resolvedCmd = id === 'retro-salvage-heal' && typeof cmdEntry === 'string'
      ? i18nT(loc, 'act_retro-salvage-heal_cmd', { pct: getRetroSalvageHealPct(S) })
      : (typeof cmdEntry === 'string' ? cmdEntry : meta.cmd);
    if (id === 'retro-salvage-heal' && typeof labelEntry === 'string') {
      dynamicLabel = i18nT(loc, 'act_retro-salvage-heal_ru', { pct: getRetroSalvageHealPct(S) });
      dynamicFocusLabel = dynamicLabel;
    }
    if (id === 'retro_skip') {
      dynamicLabel = i18nT(loc, 'retroSkipCampaignBtn');
    }
    const resolvedShortCmd = typeof shortEntry === 'string'
      ? shortEntry
      : (meta.shortCmd && meta.shortCmd.startsWith('/') ? meta.shortCmd : resolvedCmd);
    const isRetroOption = id === 'retro-a' || id === 'retro-b' || id === 'retro-c';
    const isRetroPick = isRetroOption || id === 'retro-log';
    const effectiveRetroCount = retroOfferCount > 0 ? retroOfferCount : 2;
    let resolvedStageContext = typeof stageEntry === 'string' ? stageEntry : '';
    let resolvedWhen = typeof whenEntry === 'string' ? whenEntry : (meta.when || '');
    let resolvedNotWhen = typeof notEntry === 'string' ? notEntry : (meta.notWhen || '');
    const compactMinK = getCompactMinK(S);
    if (isRetroOption) {
      if (retroOfferCount === 1) {
        resolvedWhen = i18nT(loc, 'learn_retro_single_when');
        resolvedNotWhen = i18nT(loc, 'learn_retro_single_not');
      } else {
        resolvedWhen = typeof whenEntry === 'string' ? i18nT(loc, `learn_${id}_when`, { n: effectiveRetroCount }) : resolvedWhen;
        resolvedNotWhen = typeof notEntry === 'string' ? i18nT(loc, `learn_${id}_not`, { n: effectiveRetroCount }) : resolvedNotWhen;
      }
    } else if (id === 'compact') {
      resolvedWhen = typeof whenEntry === 'string' ? i18nT(loc, whenKey, { minK: compactMinK }) : resolvedWhen;
      resolvedNotWhen = typeof notEntry === 'string' ? i18nT(loc, notKey, { minK: compactMinK }) : resolvedNotWhen;
    } else if (id === 'retro-salvage-heal') {
      const healPct = getRetroSalvageHealPct(S);
      resolvedWhen = typeof whenEntry === 'string' ? i18nT(loc, 'learn_retro-salvage-heal_when', { pct: healPct }) : resolvedWhen;
    }
    const subagentPreview = id === 'subagent'
      ? (() => {
        const netAfterK = getSubagentNetAfterK(S);
        return { netAfterK, willTornado: netAfterK > ZONE_THRESHOLDS.RISK_MAX };
      })()
      : null;
    return {
      ...meta,
      id,
      baseId,
      isBoundary: meta.group === 'boundary',
      cmd: resolvedCmd,
      shortCmd: resolvedShortCmd,
      label: dynamicLabel,
      focusLabel: dynamicFocusLabel,
      cardEffect: typeof cardEffectEntry === 'string' ? cardEffectEntry : '',
      stageContext: resolvedStageContext,
      when: resolvedWhen,
      notWhen: resolvedNotWhen,
      tokenCost: tokenCost(S, id),
      hourCost: hourCost(S, id),
      reviewRisk: getReviewRisk(S, id, policy.declarativeForecast ? { ignoreGlossaryMismatch: true } : {}),
      ...(policy.projectHistory && { forecast: campaignForecast(S, id) }),
      ...(subagentPreview || {}),
      ...(wfBranchMeta || {}),
      isNew,
      readinessBadge: getCardReadinessBadge(S, baseId, loc),
      idle: id === 'wait',
      replaceSlotCount: isRetroPick ? retroSlotCount : 0,
      ...extra,
    };
  };
  const layout = computeHandLayout(S);
  const legalIds = layout.legalIds;
  const legalSet = new Set(legalIds);
  const pinnedSlots = m.retroWindow
    ? []
    : (layout.handSlots !== null ? layout.handSlots : (Array.isArray(S.handSlots) ? S.handSlots : []));
  const slotIndexById = new Map();
  pinnedSlots.forEach((sid, idx) => {
    if (sid) slotIndexById.set(sid, idx);
  });
  const rawActions = legalIds.map((id) => describeAction(id, slotIndexById.has(id) ? { slotIndex: slotIndexById.get(id) } : {}));
  const skillSlots = m.retroWindow
    ? []
    : pinnedSlots.map((sid, idx) => {
      if (!sid) return { slotIndex: idx, empty: true };
      const legalAct = rawActions.find((a) => a.id === sid);
      if (legalAct) return { ...legalAct, slotIndex: idx, unaffordable: false };
      return describeAction(sid, { slotIndex: idx, unaffordable: !legalSet.has(sid) });
    });
  const boundaries = getUnlockedBoundaryIds(S).map((id) => {
    const legalAct = rawActions.find((a) => a.id === id);
    if (legalAct) return { ...legalAct, affordable: true, unaffordable: false };
    return describeAction(id, { affordable: false, unaffordable: true });
  });

  const baseZone = S.zone || getContextZoneCore(S.contextK, S.smartZoneLimit || ZONE_THRESHOLDS.SMART_MAX);
  const localizedZone = {
    ...baseZone,
    label: i18nT(loc, baseZone.id === 'smart' ? 'zoneSmart' : baseZone.id === 'risk' ? 'zoneRisk' : 'zoneDumb'),
    shortLabel: i18nT(loc, baseZone.id === 'smart' ? 'zoneShortSmart' : baseZone.id === 'risk' ? 'zoneShortRisk' : 'zoneShortDumb'),
  };
  const isBossActive = Boolean(S.boss && S.boss.active);
  const baseShift = S.shiftMeta || { id: computeShiftId(S) };
  const localizedShift = isBossActive
    ? {
        ...baseShift,
        label: i18nT(loc, 'boss_shift_label'),
        subtitle: i18nT(loc, 'boss_shift_sub'),
      }
    : {
        ...baseShift,
        label: i18nT(loc, baseShift.id === 'night' ? 'shiftNight' : 'shiftDay'),
        subtitle: i18nT(loc, baseShift.id === 'night' ? getNightShiftSubKey(S) : 'shiftDaySub'),
      };

  const mode = resolveMode(S);
  const policy = getModePolicy(S);
  const rankObj = policy.hasRankAndScore ? computeRank(S, loc) : null;
  const denisHack = policy.hasDenisShortcuts ? getAvailableDenisHack(S) : null;
  const onFinalStage = isFinalStage(S);
  const maxRetroSlots = getMaxRetroSlots(S);
  const isBossHardcore = Boolean(mode === 'boss' && S.settings && S.settings.hideBadgesFromAct1);
  const hardcoreQualified = Boolean(mode === 'boss' && S.hardcoreQualified && isBossHardcore);
  const bossFeedback = isBossActive && S.boss.feedback ? {
    stamp: resolveBossMessage(S.boss.feedback.stampKey, S.boss.feedback.stampParams, loc, S.lastStamp),
    consequence: resolveBossMessage(S.boss.feedback.consequenceKey, S.boss.feedback.consequenceParams, loc, S.lastConsequence),
    bark: S.boss.feedback.barkKey
      ? {
          speaker: S.boss.feedback.speaker || 'matt',
          emotion: S.boss.feedback.emotion || 'boss',
          text: resolveBossMessage(S.boss.feedback.barkKey, S.boss.feedback.barkParams, loc),
        }
      : S.lastBark,
  } : null;

  const currentStatus = status(S);
  const finale=ending(S,currentStatus,(key,params)=>i18nT(loc,key,params));
  const runVictoryLocked = isFreeRunVictoryLocked(S);
  const runOvertimeStopped = Boolean(S.run && S.run.active && currentStatus === 'lost' && runVictoryLocked);

  return {
    locale: loc,
    mode,
    policy,
    status: currentStatus,
    hud: {
      moves: Number(S.turn || 0),
      stepSeq: Number(S.stepSeq ?? S.turn ?? 0),
    },
    rank: rankObj,
    persona: localizePersona(S.persona || PERSONAS[0], loc),
    maxRetroSlots,
    denisHack: denisHack
      ? (() => {
        const immediateHpLoss = getDenisHackImmediateHpLoss(S, denisHack);
        const closesStageImmediately = (
          (denisHack.id === 'hack_force_push' && (m.ticketsRemaining || 1) <= 1)
          || (denisHack.id === 'hack_ts_ignore' && Boolean(m.bugOnly) && (!m.humanWall || m.wizardDone))
          || (denisHack.id === 'hack_copypaste' && Boolean(m.bugOnly) && m.bugFixed && m.humanWall && !m.wizardDone)
          || ((denisHack.id === 'hack_make_pretty' || denisHack.id === 'hack_copypaste') && Boolean(m.offRepo))
        );
        let finalStageEffect = 'risk';
        let finalStageRiskPct = 0;
        if (onFinalStage) {
          if (closesStageImmediately) {
            finalStageEffect = 'none';
            finalStageRiskPct = 0;
          } else {
            const jargonAlreadyFired = Array.isArray(m.midEventsFired) && m.midEventsFired.includes('jargon_burst');
            if (denisHack.id === 'hack_copypaste' && S.contextK + 18 <= 138) {
              finalStageEffect = 'noise';
            } else if (denisHack.id === 'hack_make_pretty' && (!m.jargonFog || m.jargonCleared) && !jargonAlreadyFired) {
              finalStageEffect = 'jargon';
            } else if (denisHack.id === 'hack_force_push' || denisHack.id === 'hack_skip_tests') {
              finalStageEffect = 'risk';
              finalStageRiskPct = 20;
            } else {
              finalStageEffect = 'risk';
              finalStageRiskPct = 25;
            }
          }
        }
        const unrehabilitatedHacks = Math.max(0, ((S.trail && S.trail.denisHacksUsed) || 0) - ((S.trail && S.trail.denisHacksRehabilitated) || 0));
        const activeBombsCount = (S.shelf && Array.isArray(S.shelf.denisBombs)) ? S.shelf.denisBombs.length : 0;
        const canRehabilitate = Boolean(S.run && S.run.active && !onFinalStage);
        return {
          ...localizeDenisHack(denisHack, loc),
          immediateHpLoss,
          capsRankBelowS: true,
          canRehabilitate,
          unrehabilitatedHacks,
          activeBombsCount,
          isFinalStage: onFinalStage,
          finalStageEffect,
          finalStageRiskPct,
        };
      })()
      : null,
    epilogueTeamFates: finale?.comic || localizeEpilogueTeamFates(S.epilogue, loc),
    resources: {
      contextK: S.contextK,
      smartMax: S.smartZoneLimit || ZONE_THRESHOLDS.SMART_MAX,
      compactMinK: getCompactMinK(S),
      riskMax: ZONE_THRESHOLDS.RISK_MAX,
      debtTaxK: getDebtTaxK(S),
      zone: localizedZone,
      ...(policy.hasRepoHealth ? {
        repoHealth: S.repoHealth,
        maxRepoHealth: S.maxRepoHealth,
      } : {}),
      hoursLeft: S.hoursLeft,
      hoursLimit: S.hoursLimit,
      hoursLabel: formatUnit(loc, 'hour', S.hoursLeft),
      tokensLabel: formatTokens(S.contextK),
    },
    shift: localizedShift,
    ...(policy.projectHistory && S.project && { project:projectView(S,loc),
      assignments:assignmentOptions(S).map(job => ({...job,label:i18nT(loc,job.labelKey)})),
    }),
    campaign: {
      act: m.act,
      actTitle: i18nT(loc, `act_${actMeta.id}_title`),
      actSubtitle: i18nT(loc, `act_${actMeta.id}_subtitle`),
      day: policy.projectHistory && [3,7,9,10].includes(m.num)
        ? i18nT(loc, {3:"workScene3",7:"workScene7",9:"workScene9",10:"workScene10"}[m.num]) : resolveMissionDay(m, loc),
      stageNum: (S.daily && S.daily.active) ? Math.min(S.stagesCleared + 1, S.totalStages) : Math.min(m.num, S.campaignTotal || m.num),
      totalStages: S.campaignStart ? S.campaignTotal : S.totalStages,
      stagesCleared: S.stagesCleared,
      startStage: S.campaignStart || 1,
      campaignRunCount: S.campaignRunCount,
      showSymptomBadges: S.showSymptomBadges,
      hideBadgesFromAct1: Boolean(mode === 'boss' && S.settings && S.settings.hideBadgesFromAct1),
      hardcoreQualified: false,
      playedSkills: Array.isArray(S.playedSkills) ? S.playedSkills.slice() : [],
      ...(finale && {ending:finale}),
      activeStrip: localizeComicStrip(S.activeStrip, loc),
      epilogue: localizeEpilogue(S.epilogue, loc),
      score: policy.hasRankAndScore ? S.score : 0,
      symptomHintsUsed: Number(S.symptomHintsUsed || 0),
      directHintsUsed: Number(S.directHintsUsed || 0),
      stageRetries: Number(S.stageRetries || 0),
      retriedStages: Array.isArray(S.retriedStages) ? S.retriedStages.slice() : [],
      failedAttemptPatterns: Array.isArray(S.failedAttemptPatterns) ? S.failedAttemptPatterns.slice() : [],
      peakContextK: Number.isFinite(Number(S.peakTokens)) ? Math.max(0, Math.round(Number(S.peakTokens))) : 0,
      peakContextStage: (typeof S.peakContextStage === 'number' && Number.isFinite(S.peakContextStage) && S.peakContextStage > 0)
        ? Math.floor(S.peakContextStage)
        : null,
    },
    run: {
      active: Boolean(S.run && S.run.active),
      seed: S.seed,
      phase: S.run ? S.run.phase : 'stage',
      day: S.run ? S.run.day : 0,
      overtimeDay: S.run ? S.run.overtimeDay : 0,
      overtimeCleared: S.run ? countClearedOvertimeDays(S.run) : 0,
      isOvertime: Boolean(S.run && S.run.isOvertime),
      bossDefeated: runVictoryLocked,
      victoryLocked: runVictoryLocked,
      overtimeStopped: runOvertimeStopped,
      fiveDayRank: S.run && S.run.fiveDayRank ? clone(S.run.fiveDayRank) : null,
      lastClosedSnapshot: S.run && S.run.lastClosedSnapshot ? clone(S.run.lastClosedSnapshot) : null,
      bonusHoursCarry: S.run && S.run.active
        ? Math.max(0, (S.run.bonusHoursCarry || 0) + (S.nextStageBonusHours || 0))
        : 0,
      overtimeModifiers: (S.run && S.run.active && (S.run.overtimeDay || 0) > 0)
        ? localizeOvertimeModifiers(S.run.overtimeDay, loc, { personaHoursDelta: (S.persona && S.persona.hoursDelta) || 0 })
        : [],
      overtimeMilestoneTwist: (S.run && S.run.active && (S.run.overtimeDay || 0) > 0)
        ? localizeOvertimeMilestoneTwist(getOvertimeMilestoneTwist(S.run.overtimeDay), loc)
        : null,
      nextOvertimePreview: (S.run && S.run.active && S.run.phase === 'overtime_choice')
        ? (() => {
            const nextDay = (S.run.day || 5) + 1;
            const nextOtDay = (S.run.overtimeDay || 0) + 1;
            return {
              day: nextDay,
              overtimeDay: nextOtDay,
              dayLabel: getOvertimeDayLabel(nextDay, nextOtDay, loc),
              milestoneTwist: localizeOvertimeMilestoneTwist(getOvertimeMilestoneTwist(nextOtDay), loc),
              modifiers: localizeOvertimeModifiers(nextOtDay, loc, { personaHoursDelta: (S.persona && S.persona.hoursDelta) || 0 }),
            };
          })()
        : null,
      mapDays: S.run ? (S.run.mapDays || []).map((d) => localizeRunMapDay(d, loc, S, {
        resolveMsgFn: resolveMsg,
        collectedChipCount: getCollectedRetroChipSet(S).size,
        totalRetroCount: RETRO_UPGRADES.length,
        eligibleRetroCount: getEligibleRetroUpgrades(S).length,
      })) : [],
      currentChoices: S.run && S.run.phase === 'map' ? (S.run.currentChoices || []).map((n) => localizeRunNode(n, loc, S, {
        isCurrentChoice: true,
        resolveMsgFn: resolveMsg,
        collectedChipCount: getCollectedRetroChipSet(S).size,
        totalRetroCount: RETRO_UPGRADES.length,
        eligibleRetroCount: getEligibleRetroUpgrades(S).length,
      })) : [],
      completedNodes: S.run ? (S.run.completedNodes || []).map((c) => localizeCompletedNode(c, loc)) : [],
      record: S.run && S.run.record ? clone(S.run.record) : null,
    },
    daily: {
      active: Boolean(S.daily && S.daily.active),
      dateStr: S.daily ? S.daily.dateStr : '',
      dayNumber: S.daily ? S.daily.dayNumber : 0,
      startedAsLiveToday: Boolean(S.daily && S.daily.startedAsLiveToday),
      modifier: S.daily && S.daily.modifier ? localizeDailyModifier(S.daily.modifier, loc) : null,
      stageNum: S.daily && S.daily.active ? Math.min(S.stagesCleared + 1, S.totalStages) : 0,
      stagesCleared: S.stagesCleared,
      totalStages: S.totalStages,
      peakContextK: Number.isFinite(Number(S.peakTokens)) ? Math.max(0, Math.round(Number(S.peakTokens))) : 0,
      tornadoCount: Number.isFinite(Number(S.trail && S.trail.tornadoHits)) ? Math.max(0, Math.floor(Number(S.trail.tornadoHits))) : 0,
      moves: Number(S.turn || (Array.isArray(S.moveHistory) ? S.moveHistory.length : 0)),
      stageMoves: S.daily && Array.isArray(S.daily.stageMoves) ? clone(S.daily.stageMoves) : null,
      moveStrip: formatDailyMoveStrip(S),
      shareText: S.daily && S.daily.active ? buildDailyShareText(S, '', loc) : '',
    },
    boss: isBossActive ? {
      ...clone(S.boss),
      comboBonus: getBossComboBonus(S.boss.combo || 0),
      hideSpoilerBadges: isBossHardcore,
      hardcoreQualified,
      pattern: S.boss.pattern || 'standard',
      patternLabel: i18nT(loc, (BOSS_PATTERN_KEYS[S.boss.pattern] || BOSS_PATTERN_KEYS.standard).badge),
      patternTip: i18nT(loc, (BOSS_PATTERN_KEYS[S.boss.pattern] || BOSS_PATTERN_KEYS.standard).tip),
      mastery: (() => {
        const mObj = getBossMastery(S.boss);
        return {
          ...mObj,
          items: mObj.items.map((it) => ({
            ...it,
            label: i18nT(loc, BOSS_MASTERY_KEYS[it.id] || 'boss_mastery_no_trap'),
          })),
        };
      })(),
      certificateJson: S.boss.bossHp <= 0 ? buildBossCertificateJson(S, loc) : '',
      taunt: S.boss.tauntKey
        ? resolveBossMessage(S.boss.tauntKey, S.boss.tauntParams, loc)
        : (S.boss.taunt || ''),
      lastExchange: S.boss.lastExchange
        ? {
            ...clone(S.boss.lastExchange),
            callout: S.boss.lastExchange.calloutKey
              ? resolveBossMessage(S.boss.lastExchange.calloutKey, S.boss.lastExchange.calloutParams, loc)
              : (S.boss.lastExchange.callout || ''),
          }
        : null,
      currentAttack: localizeBossAttack(
        S.boss.currentAttack || BOSS_ATTACKS.find((a) => a.id === S.boss.currentAttackId),
        loc,
        { hideSpoilerBadges: isBossHardcore },
      ),
      moves: (() => {
        const rawAtk = S.boss.currentAttack || BOSS_ATTACKS.find((a) => a.id === S.boss.currentAttackId);
        const isFeintSurge = S.boss.pattern === 'feint_surge';
        const feintActive = Boolean(rawAtk && rawAtk.isFeint);
        const isBossCombatHardcore = S.boss.combatHardMode !== undefined
          ? Boolean(S.boss.combatHardMode)
          : isBossHardcore;
        const list = ['boss_clear', 'boss_wait_what', 'boss_grill', 'boss_subagent', 'boss_wizard', 'boss_guard', 'boss_ex', 'boss_vibecode'];
        if (S.boss.superCharge >= 100) list.push('boss_super');
        return list.map((id) => {
          const disguised = Boolean(id === 'boss_vibecode' && S.boss.vibecodeDisguised);
          const localized = localizeBossMove(id, loc, {
            disguised,
            feintSurge: isFeintSurge,
            feintActive,
            hideSpoilerBadges: isBossHardcore,
            combatHardMode: isBossCombatHardcore,
          });
          if (!localized) return null;
          const exCharging = Boolean(id === 'boss_ex' && S.boss.superCharge < 50);
          return {
            ...localized,
            disguised,
            exCharging,
            feintWarn: Boolean(id === 'boss_super' && isFeintSurge && feintActive && !isBossHardcore),
            phaseLocked: Boolean(id === 'boss_wizard' && S.boss.phase < 2),
            locked: Boolean(
              (S.boss.lockedMoveId && S.boss.lockedMoveId === id)
              || (id === 'boss_wizard' && S.boss.phase < 2)
              || exCharging,
            ),
          };
        }).filter(Boolean);
      })(),
    } : { active: false },
    tomorrowPlan: (currentStatus !== 'playing' && !(S.boss && S.boss.active)) ? buildTomorrowPlan(S, loc, getModePolicy(S)) : null,
    stack: (Array.isArray(S.stack) ? S.stack : []).map((b) => ({
      ...b,
      label: resolveStackBlockLabel(b, loc, m ? m.scenarioId : null),
      story: resolveStackBlockStory(b, loc, m ? m.scenarioId : null, getModePolicy(S)),
    })),
    shelf: getShelfItems(S, loc),
    synergies: getActiveSynergies(S, loc),
    trail: { ...(S.trail || {}) },
    mission: {
      id: m.kind,
      scenarioId: m.scenarioId,
      title: resolveMissionTitle(m, loc),
      domain: m.domain,
      domainLabel: resolveMissionDomainLabel(m, loc),
      intro: resolveMissionIntro(m, loc),
      tutorial: m.tutorial,
      checkShift: isCheckShiftStage(S),
      symptomHintsUsed: Number(m.symptomHintsUsed || 0),
      directHintsUsed: Number(m.directHintsUsed || 0),
      stagePeakTokens: Number.isFinite(Number(m.stagePeakTokens)) ? Math.max(0, Math.round(Number(m.stagePeakTokens))) : Math.max(0, Math.round(Number(S.contextK || 0))),
      stageHoursLostOnMistakes: Number.isFinite(Number(m.stageHoursLostOnMistakes)) ? Math.max(0, Math.round(Number(m.stageHoursLostOnMistakes))) : 0,
      stageReviewBounces: Number.isFinite(Number(m.stageReviewBounces)) ? Math.max(0, Math.floor(Number(m.stageReviewBounces))) : (m.stageReviewBounced ? 1 : 0),
      tutorialShieldUsed: Boolean(m.tutorialShieldUsed || (Array.isArray(m.tutorialShieldedNotices) && m.tutorialShieldedNotices.length > 0)),
      tutorialShieldedNotices: Array.isArray(m.tutorialShieldedNotices) ? Array.from(m.tutorialShieldedNotices) : [],
      shelfTrack: buildTutorialShelfTrack(S, loc),
      autoShelfTrack: (!m.tutorial && !(Array.isArray(m.milestones) && m.milestones.length >= 3) && !buildStageGoals(S, loc))
        ? buildAutoShelfTrack(S, loc)
        : null,
      stageGoals: buildStageGoals(S, loc),
      stage10Milestones: buildStage10Milestones(S, loc),
      stageSummary: buildStageSummary(S, loc),
      offRepo: Boolean(m.offRepo),
      multiTicket: m.multiTicket,
      epicScale: Boolean(m.epicScale),
      bugOnly: Boolean(m.bugOnly),
      publishPr: m.publishPr,
      noisySpec: Boolean(m.noisySpec),
      caprice: (policy.hasLenaCaprices && m.caprice) ? localizeCaprice(m.caprice, loc, { grantsRetroBonus: capriceGrantsRetroBonus(S), hoursLimit: S.hoursLimit, mission: m }) : null,
      capriceDone: Boolean(policy.hasLenaCaprices && m.capriceDone),
      complications: (m.complications || []).map((c) => ({
        ...c,
        label: c.labelKey
          ? i18nT(loc, c.labelKey)
          : (c.id && COMPLICATION_IDS.has(c.id) ? i18nT(loc, `comp_${c.id}_label`) : (c.label || '')),
      })),
      trailEffects: (m.trailEffects || []).map((tr) => resolveTrailEffect(tr, loc)).filter(Boolean),
      activeMidEvent: resolveMidEventForView(m.activeMidEvent, loc),
      pendingReviewChoice: (() => {
        const resolved = resolveMidEventForView(m.pendingReviewChoice, loc);
        if (!resolved) return null;
        const fixCheck = analyzeReviewFixDeadline(S, resolved);
        const fixHp = getPendingBuildGuaranteedHpLoss(S, resolved);
        resolved.fixCausesDeadlineLoss = fixCheck.fatal;
        resolved.fixLeavesFanoutOnly = fixCheck.fanoutOnly;
        resolved.fixHoursAfter = fixCheck.hoursAfterFix;
        resolved.opensRetro = !resolved.sourceMeta?.multiTicketTicketOnly && shouldOpenCampaignRetro(S);
        resolved.fixGuaranteedHpLoss = fixHp.total;
        resolved.fixRiskZoneHpLoss = fixHp.riskZoneHpLoss;
        resolved.fixCompactedCloseHpLoss = fixHp.compactedCloseHpLoss;
        resolved.fixDebtHpLoss = fixHp.debtHpLoss;
        return resolved;
      })(),
      retroSalvageHealPct: getRetroSalvageHealPct(S),
      retroSalvageDefusesBomb: Boolean(
        S.run && S.run.active
        && (
          ((S.shelf && Array.isArray(S.shelf.denisBombs)) ? S.shelf.denisBombs.length : 0) > 0
          || Math.max(0, ((S.trail && S.trail.denisHacksUsed) || 0) - ((S.trail && S.trail.denisHacksRehabilitated) || 0)) > 0
        ),
      ),
      retroSalvageRestoresS: Boolean(
        S.run && S.run.active
        && Math.max(0, ((S.trail && S.trail.denisHacksUsed) || 0) - ((S.trail && S.trail.denisHacksRehabilitated) || 0)) === 1,
      ),
      unrehabilitatedHacks: Math.max(0, ((S.trail && S.trail.denisHacksUsed) || 0) - ((S.trail && S.trail.denisHacksRehabilitated) || 0)),
      overtimeMilestoneTwist: m.overtimeMilestoneTwist
        ? localizeOvertimeMilestoneTwist(m.overtimeMilestoneTwist, loc)
        : null,
      preOt6Rebuild: Boolean(m.preOt6Rebuild),
      preOt6PitStop: (m.retroWindow && m.preOt6Rebuild && S.run && S.run.active)
        ? (() => {
            const nextOtDay = (S.run.overtimeDay || 5) + 1;
            const nextDay = (S.run.day || 10) + 1;
            const shiftingChips = ((S.shelf && S.shelf.retroChips) || [])
              .filter((cid) => OT6_SHIFT_GUARDRAIL_IDS.has(cid))
              .map((cid) => ({
                id: cid,
                name: i18nT(loc, `synergy_${cid}_name`),
                ot6Note: i18nT(loc, `synergy_${cid}_ot6_note`),
              }));
            return {
              nextDay,
              nextOvertimeDay: nextOtDay,
              nextModifiers: localizeOvertimeModifiers(nextOtDay, loc, { personaHoursDelta: (S.persona && S.persona.hoursDelta) || 0 }),
              milestoneTwist: localizeOvertimeMilestoneTwist(getOvertimeMilestoneTwist(nextOtDay), loc),
              shiftingChipIds: shiftingChips.map((c) => c.id),
              shiftingChips,
            };
          })()
        : null,
      ...(m.release && {taskCode:'RELEASE-100',release:{...releaseView(m.release),mapView:releaseMapView(S,key=>i18nT(loc,key))}}),
      ...(m.billing && {taskCode:'BILLING-70',billing:billingView(m,key => i18nT(loc,key))}),
      ...(hasAccessTicket(S) && {taskCode:'AUTH-42'}),
      ...(m.auth && {auth:{...m.auth}}),
      ...(isAnalytics(S) && {taskCode:'ANALYTICS-108',definition:m.definition,reusesIsolation:coveredReport(S)}),
      ...(isAnalytics(S) && m.questionnaire && {
        questionnaire:{...m.questionnaire, draftText:i18nT(loc,'surveyDraft'),
          answerText:m.questionnaireDone ? i18nT(loc,'surveyAnswer') : ''},
      }),
      ...(isPitch(S) && m.pitch && {pitch:{...m.pitch}}),
      pendingGlossaryChoice: m.pendingGlossaryChoice
        ? {
          id: m.pendingGlossaryChoice.id,
          speaker: m.pendingGlossaryChoice.speaker || 'matt',
          emotion: m.pendingGlossaryChoice.emotion || 'explain',
          title: i18nT(loc, m.pendingGlossaryChoice.titleKey),
          prompt: i18nT(loc, m.pendingGlossaryChoice.promptKey),
          impact: isCart(S) ? i18nT(loc,'couponRead') : policy.declarativeForecast
            ? i18nT(loc, 'glossaryImpact', { hours: formatUnit(loc, 'hour', GLOSSARY_FIX_HOURS) })
            : '',
          options: (m.pendingGlossaryChoice.options || []).map((opt, idx) => ({
            id: opt.id,
            title: policy.declarativeForecast
              ? i18nT(loc, idx === 0 ? 'glossary_choice_opt_a' : 'glossary_choice_opt_b')
              : i18nT(loc, opt.titleKey),
            line: i18nT(loc, opt.lineKey),
          })),
        }
        : null,
      pendingWayfinderChoice: m.pendingWayfinderChoice
        ? {
          id: m.pendingWayfinderChoice.id,
          speaker: m.pendingWayfinderChoice.speaker || 'matt',
          emotion: m.pendingWayfinderChoice.emotion || 'explain',
          destination: m.pendingWayfinderChoice.destination || 'spec',
          destinationLabel: m.pendingWayfinderChoice.destination === 'inplace'
            ? i18nT(loc, 'wayfinderDestInplace')
            : i18nT(loc, 'wayfinderDestSpec'),
          title: i18nT(loc, m.pendingWayfinderChoice.titleKey),
          prompt: i18nT(loc, m.pendingWayfinderChoice.promptKey),
          options: (m.pendingWayfinderChoice.options || []).map((opt) => {
            const type = opt.type || 'task';
            return {
              id: opt.id,
              branchId: opt.branchId,
              type,
              typeLabel: localizeWayfinderBranchType(type, loc),
              title: opt.titleKey ? resolveMsg(loc, { key: opt.titleKey, params: opt.titleParams }, opt.title || '') : (opt.title || ''),
              hasFogLink: Boolean(opt.hasFogLink),
              fogHint: opt.hasFogLink ? i18nT(loc, 'wf_choice_fog_hint') : '',
            };
          }),
        }
        : null,
      glossaryWording: (S.shelf && S.shelf.glossaryWording) || null,
      glossaryProofResult: m.glossaryProofResult || null,
      activeSymptoms: getVisibleSymptoms(S, loc),
      allSymptoms: getActiveSymptoms(S, loc),
      prepProgress: getStagePrepProgress(S),
      prepItems: getStagePrepItems(S, loc),
      debtInfo: (() => {
        const debtCleared = Boolean(S.shelf && S.shelf.archDebtCleared);
        const activeMud = Boolean(m.mudDebt && !m.archRefactored);
        const trailDebt = Boolean(S.trail && S.trail.unresolvedDebt > 0 && !debtCleared);
        const debtCount = getActiveDebtCount(S);
        const deepModulesHalved = hasChip(S, 'deep_modules');
        const ironLintActive = hasChip(S, 'iron_lint');
        const taxK = getDebtTaxK(S) || (deepModulesHalved ? 3 : 6);
        const baseImpl = debtCount >= 2 ? 28 : 18;
        const baseSpec = debtCount >= 2 ? 34 : 22;
        const baseSkip = deepModulesHalved ? 9 : 18;
        return {
          activeMud,
          trailDebt,
          debtCount,
          cleared: debtCleared,
          taxK,
          implementRiskPct: deepModulesHalved ? Math.round(baseImpl * 0.5) : baseImpl,
          specRiskPct: deepModulesHalved ? Math.round(baseSpec * 0.5) : baseSpec,
          skipHpPenalty: damageAmount(S, baseSkip),
          deepModulesHalved,
          ironLintActive,
        };
      })(),
      activeDilemmas: getActiveDilemmas(S, loc),
      retroWindow: m.retroWindow,
      retroCleared: m.retroCleared,
      retroReason: m.retroWindow && campaignRetro ? buildCampaignRetroReason(S, loc) : '',
      retroChoices: activeRetroChoices.map((cid) => localizeRetroChip(RETRO_UPGRADES.find((u) => u.id === cid), loc, S)).filter(Boolean),
      ticketsTotal: currentTickets(S),
      ticketsRemaining: currentTickets(S) - (m.ticketsTotal - m.ticketsRemaining),
    },
    bot: {
      emotion: S.botEmotion,
      tornadoActive: localizedZone.id === 'dumb',
      zone: localizedZone,
    },
    feedback: (() => {
      const isLegacyOpening = (S.lastNotice === 'opening' || S.lastNotice === 'levelJumped')
        && Boolean(m && m.scenarioId && SCENARIO_BY_ID.has(m.scenarioId));
      const resolvedIntro = isLegacyOpening ? resolveMissionIntro(m, loc) : null;
      const stamp = bossFeedback
        ? bossFeedback.stamp
        : (typeof S.lastStamp === 'string' && isLegacyOpening && /^ЭТАП\s+\d+$/i.test(S.lastStamp.trim())
          ? i18nT(loc, 'stageStampShort', { n: m.num })
          : resolveMsg(loc, S.lastStamp, ''));
      const strip = bossFeedback || retroStripFeedback(S, loc);
      const consequence = strip
        ? strip.consequence
        : (typeof S.lastConsequence === 'string' && isLegacyOpening && resolvedIntro
          ? resolvedIntro.text
          : resolveMsg(loc, S.lastConsequence, '', S));
      const bark = strip
        ? strip.bark
        : (S.lastBark && !S.lastBark.msgKey && typeof S.lastBark.text === 'string' && isLegacyOpening && resolvedIntro
          ? { speaker: S.lastBark.speaker || resolvedIntro.speaker, emotion: S.lastBark.emotion || resolvedIntro.emotion, text: resolvedIntro.bark }
          : resolveBark(loc, S.lastBark));
      return {
        action: S.lastAction || '',
        ok: S.ok,
        notice: S.lastNotice,
        stamp,
        consequence,
        bark,
        cascade: Array.isArray(S.lastCascade) ? S.lastCascade.slice() : [],
        rolledBack: S.rolledBack,
        repeatMiss: S.repeatMiss,
        cause: S.lastCause,
      };
    })(),
    debrief: (() => {
      const isDailyMode = Boolean(S.daily && S.daily.active);
      const isRunMode = Boolean(S.run && S.run.active);
      const title = isDailyMode
        ? i18nT(loc, 'debrief_title_daily', { cur: Math.min(S.stagesCleared + 1, S.totalStages), total: S.totalStages })
        : isRunMode
          ? i18nT(loc, 'debrief_title_run', { day: S.run.day })
          : i18nT(loc, 'debriefTitle', { n: m ? m.num : 1 });
      const entries = formatDebriefEntries(S.levelLog, loc, S);
      return {
        title,
        count: entries.length,
        entries,
        runEntries: formatDebriefEntries(S.runLog, loc, S),
      };
    })(),
    lastStageDebrief: (() => {
      const last = S.lastStageDebrief;
      if (!last || !Array.isArray(last.entries) || last.entries.length === 0) return null;
      const entries = formatDebriefEntries(last.entries, loc, S);
      const resolvedCloseBark = last.closeBark ? resolveBark(loc, last.closeBark) : null;
      const closeBark = resolvedCloseBark && resolvedCloseBark.text
        ? { ...resolvedCloseBark, speakerName: i18nT(loc, `speaker_${resolvedCloseBark.speaker}`) }
        : null;
      return {
        stageNum: last.stageNum,
        couponVerified: Boolean(last.couponVerified),
        title: i18nT(loc, 'debriefTitle', { n: last.stageNum }),
        result: resolveMsg(loc, last.result),
        closeBark,
        hoursLeft: last.hoursLeft,
        hoursLimit: last.hoursLimit,
        count: entries.length,
        hadEvents: Boolean(last.hadEvents),
        withoutRetro: Boolean(last.withoutRetro),
        symptomHintsUsed: Number(last.symptomHintsUsed || 0),
        directHintsUsed: Number(last.directHintsUsed || 0),
        entries,
      };
    })(),
    actions: (() => {
      const queuedSkills = getHiddenQueuedSkills(S, pinnedSlots.filter(Boolean), loc);
      const ft = (policy.focusedTable && !m.retroWindow && layout.focusedTable) ? layout.focusedTable : null;
      const focused = ft
        ? ft.focusIds.map((id, idx) => describeAction(id, { slotIndex: idx, unaffordable: !legalSet.has(id) }))
        : null;
      const moreSkills = ft
        ? ft.moreSkills.map((id) => describeAction(id, { unaffordable: !legalSet.has(id) }))
        : [];
      const moreBoundaries = ft
        ? ft.moreBoundaries.map((id) => describeAction(id, { affordable: legalSet.has(id), unaffordable: !legalSet.has(id) }))
        : [];
      return {
        skills: rawActions.filter((a) => a.group === 'skill'),
        skillSlots,
        focused,
        moreSkills,
        moreBoundaries,
        focusPhaseKey: ft ? ft.phaseKey : null,
        focusCap: ft ? ft.cap : null,
        queuedCount: queuedSkills.length,
        queuedSkills,
        boundaries,
        retro: rawActions.filter((a) => a.group === 'retro'),
        events: rawActions.filter((a) => a.group === 'event'),
        runMap: rawActions.filter((a) => a.group === 'run_map'),
        runOvertime: rawActions.filter((a) => a.group === 'run_overtime'),
        all: rawActions,
      };
    })(),
  };
}

  return {
    resolveMsg,
    resolveBark,
    resolveStackBlockStory,
    resolveStackBlockLabel,
    computeShift,
    domainConflictParam,
    hasAccessTicket,
    getShelfItems,
    getActiveSynergies,
    resolveLearnCopyKey,
    resolveCardStageEffectKey,
    getDeclarativeGuardrailPreviews,
    getEndHygieneFactKey,
    getHandoffPreview,
    getSubagentPreview,
    getClearPreview,
    getActiveDilemmas,
    getStagePrepItems,
    getStagePrepProgress,
    getActiveSymptoms,
    selectFocusedTable,
    computeHandLayout,
    formatDailyMoveStrip,
    buildDailyShareText,
    buildReleasePassData,
    observe,
    getViewModel,
  };
}
