// «Кодекс скиллов» (Field Guide), дерево 5 границ фазы и персональный «План на завтра».
// Pure ES module (no DOM). Synchronized with design/knowledge.json (K1–K16) and research/03-upstream-skills-drift.md.

import { DEFAULT_LOCALE, ensureLocale, getLocaleEntry, onLocaleRegistered, t } from './i18n/index.js';
import { formatTokens, formatUnit } from './i18n/plural.js';
import {
  DIAGNOSE_FIX_HOURS,
  ZONE_THRESHOLDS,
  fnv1a32,
  getModePolicy,
  resolveMode,
} from './domain-core.js';

const CODEX_CATEGORY_IDS = ['flow', 'build', 'diag', 'boundary'];

// Structural metadata for all 25 Field Guide cards (copy resolved via i18n catalogs).
const SKILL_CODEX_META = [
  // --- Scope & Planning (flow) ---
  { id: 'setup', cmd: '/setup-matt-pocock-skills', category: 'flow', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K1'] },
  { id: 'grill', cmd: '/grill-with-docs', category: 'flow', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K2'] },
  { id: 'grill-me', cmd: '/grill-me', category: 'flow', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K2'] },
  { id: 'prototype', cmd: '/prototype', category: 'flow', modelInvoked: true, requiresSetup: false, knowledgeIds: ['K5', 'K8'] },
  { id: 'to-spec', cmd: '/to-spec', category: 'flow', modelInvoked: false, requiresSetup: true, knowledgeIds: ['K6'] },
  { id: 'to-tickets', cmd: '/to-tickets', category: 'flow', modelInvoked: false, requiresSetup: true, knowledgeIds: ['K6'] },
  { id: 'wayfinder', cmd: '/wayfinder', category: 'flow', modelInvoked: false, requiresSetup: true, knowledgeIds: ['K14'] },
  { id: 'questionnaire', cmd: '/to-questionnaire', category: 'flow', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K12'] },

  // --- Build & Review (build) ---
  { id: 'implement', cmd: '/implement', category: 'build', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K7'] },
  { id: 'implement-spec', cmd: '/implement-spec', category: 'build', modelInvoked: false, requiresSetup: true, knowledgeIds: ['K7'] },
  { id: 'tdd', cmd: '/tdd', category: 'build', modelInvoked: false, cascadeOnly: true, requiresSetup: false, knowledgeIds: ['K8'] },
  { id: 'code-review', cmd: '/code-review', category: 'build', modelInvoked: false, cascadeOnly: true, requiresSetup: false, knowledgeIds: ['K8'] },
  { id: 'pr', cmd: '/pr', category: 'build', modelInvoked: false, cascadeOnly: true, requiresSetup: false, knowledgeIds: ['K8'] },
  { id: 'retro', cmd: '/retro', category: 'build', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K10'] },

  // --- Diagnosis & Debt (diag) ---
  { id: 'triage', cmd: '/triage', category: 'diag', modelInvoked: false, requiresSetup: true, knowledgeIds: ['K9'] },
  { id: 'diagnose', cmd: '/diagnosing-bugs', category: 'diag', modelInvoked: true, requiresSetup: false, knowledgeIds: ['K8', 'K15'] },
  { id: 'arch', cmd: '/improve-codebase-architecture', category: 'diag', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K16'] },
  { id: 'research', cmd: '/research', category: 'diag', modelInvoked: true, requiresSetup: false, knowledgeIds: ['K8', 'K11'] },
  { id: 'wizard', cmd: '/wizard', category: 'diag', modelInvoked: true, requiresSetup: false, knowledgeIds: ['K8', 'K12'] },
  { id: 'wait-what', cmd: '/wait-what', category: 'diag', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K13'] },

  // --- Phase Boundaries (boundary) ---
  { id: 'continue', cmd: 'Continue', category: 'boundary', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K3', 'K4'] },
  { id: 'clear', cmd: '/clear', category: 'boundary', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K3', 'K4'] },
  { id: 'handoff', cmd: '/handoff', category: 'boundary', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K4', 'K5'] },
  { id: 'subagent', cmd: 'Subagent', category: 'boundary', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K4'] },
  { id: 'compact', cmd: '/compact', category: 'boundary', modelInvoked: false, requiresSetup: false, knowledgeIds: ['K3', 'K4'] },
];

const PHASE_BOUNDARY_META = [
  { order: 1, id: 'continue', cmd: 'Continue' },
  { order: 2, id: 'clear', cmd: '/clear' },
  { order: 3, id: 'handoff', cmd: '/handoff' },
  { order: 4, id: 'subagent', cmd: 'Subagent' },
  { order: 5, id: 'compact', cmd: '/compact' },
];

export const DEFAULT_CODEX_SEEN = Object.freeze([]);

const CODEX_VALID_ID_SET = new Set(SKILL_CODEX_META.map((m) => m.id));
export const CODEX_BOUNDARY_ID_SET = new Set(PHASE_BOUNDARY_META.map((b) => b.id));
export const CASCADE_ONLY_SKILL_IDS = new Set([
  'tdd',
  'code-review',
  'pr',
  'grilling',
  'domain-modeling',
  'regression-test',
  'codebase-design',
]);
const NON_SHELF_CODEX_IDS = new Set(['clear', 'compact', 'handoff', 'subagent', 'continue', 'wait-what', 'grill-me']);

export function normalizeSkillId(rawId) {
  if (typeof rawId !== 'string' || !rawId) return '';
  return rawId === 'diagnosing-bugs' ? 'diagnose' : rawId;
}

// Several choices and follow-up actions share a skill. Looking up a page
// does not discover the skill or record a played action.
export function codexEntryForAction(rawId) {
  const parent = rawId === 'await-reply' ? 'questionnaire'
    : rawId === 'deliver-plan' ? 'grill-me'
    : rawId === 'begin-demo' ? 'pr'
    : normalizeActionToCodexId(rawId);
  const id = normalizeCodexActionId(parent);
  return SKILL_CODEX_META.find(card => card.id === id);
}

export function getCodexCardArtPath(rawId, shift = 'day') {
  const id = codexEntryForAction(rawId)?.id;
  if (!id || !CODEX_VALID_ID_SET.has(id)) return '';
  if (id === 'continue') return 'assets/boundaries/continue.webp';
  if (CODEX_BOUNDARY_ID_SET.has(id)) {
    const suffix = shift === 'night' ? 'night' : 'day';
    return `assets/boundaries/${id}-${suffix}.webp`;
  }
  return `assets/cards/${id}.webp`;
}

export function hasAutoSkillCascade(feedback) {
  if (!feedback || !Array.isArray(feedback.cascade) || feedback.cascade.length === 0) return false;
  const actionNorm = normalizeSkillId(feedback.action || '');
  return feedback.cascade.some((rawId) => {
    const cid = normalizeSkillId(rawId);
    if (!cid) return false;
    if (actionNorm && cid === actionNorm) return false;
    if (CODEX_BOUNDARY_ID_SET.has(cid)) return false;
    return true;
  });
}

function normalizeCodexActionId(rawId) {
  if (typeof rawId !== 'string' || !rawId) return null;
  const canonical = normalizeSkillId(rawId);
  if (canonical === 'retro' || canonical.startsWith('retro-')) return 'retro';
  return CODEX_VALID_ID_SET.has(canonical) ? canonical : null;
}

export function sanitizeCodexSeen(rawIds) {
  if (!Array.isArray(rawIds) && !(rawIds instanceof Set)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of rawIds) {
    if (typeof raw !== 'string') continue;
    if (!CODEX_VALID_ID_SET.has(raw) || seen.has(raw)) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

export function collectCodexUnlocks(state, actId = '') {
  if (typeof actId !== 'string' || !actId) return [];
  const out = [];
  const add = (raw) => {
    const norm = normalizeCodexActionId(raw);
    if (norm && !out.includes(norm)) out.push(norm);
  };

  const playedNorm = normalizeCodexActionId(actId);
  if (playedNorm) add(playedNorm);

  const cascade = state && Array.isArray(state.lastCascade) ? state.lastCascade : [];
  for (const c of cascade) add(c);

  // Unlock 'continue' strictly after the first consecutive valid non-boundary skill move in the same window.
  if (
    playedNorm
    && playedNorm !== 'retro'
    && !CODEX_BOUNDARY_ID_SET.has(playedNorm)
    && state
    && state.ok !== false
    && !state.rolledBack
    && Array.isArray(state.levelLog)
  ) {
    const effective = [];
    for (const entry of state.levelLog) {
      if (!entry || entry.rolledBack) continue;
      const entryNorm = normalizeCodexActionId(entry.action);
      if (!entryNorm) continue;
      const isBoundary = CODEX_BOUNDARY_ID_SET.has(entryNorm);
      // A non-rolled-back boundary (/clear, /compact, /handoff, subagent) actually changed/reset
      // the context window even when penalized (ok: false), so it still breaks a 'continue' streak.
      if (entry.ok === false && !isBoundary) continue;
      effective.push(entryNorm);
    }
    if (effective.length >= 2) {
      const last = effective[effective.length - 1];
      const prev = effective[effective.length - 2];
      if (last === playedNorm && !CODEX_BOUNDARY_ID_SET.has(prev) && prev !== 'retro') {
        add('continue');
      }
    }
  }

  return out;
}

export function formatCodexProgress(seenIds, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const seen = sanitizeCodexSeen(seenIds).length;
  return t(loc, 'codexProgress', { seen, total: SKILL_CODEX_META.length });
}

export function getCodexCategories(locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  return CODEX_CATEGORY_IDS.map((id) => ({
    id,
    label: t(loc, `codex_categories.${id}`),
  }));
}

function resolvePolicyCodexText(loc, baseKey, isRoguelite, params = {}) {
  const suffixKey = isRoguelite ? `${baseKey}Roguelite` : `${baseKey}V2`;
  const override = getLocaleEntry(loc, suffixKey);
  if (typeof override === 'string') return t(loc, suffixKey, params);
  return t(loc, baseKey, params);
}

export function getPhaseBoundaryTree(locale = DEFAULT_LOCALE, policy = null) {
  const loc = ensureLocale(locale);
  const isRoguelite = Boolean(policy && (policy.id === 'roguelite_v1' || policy.hasRepoHealth));
  return PHASE_BOUNDARY_META.map((step) => ({
    order: step.order,
    id: step.id,
    cmd: step.cmd,
    title: t(loc, `codex_boundaries.${step.id}.title`),
    question: t(loc, `codex_boundaries.${step.id}.question`),
    whenYes: resolvePolicyCodexText(loc, `codex_boundaries.${step.id}.whenYes`, isRoguelite),
    tradeoff: resolvePolicyCodexText(loc, `codex_boundaries.${step.id}.tradeoff`, isRoguelite),
    ...(policy?.projectHistory && step.id === 'handoff' && {
      whenYes:t(loc,'kitWhen'),tradeoff:t(loc,'kitSession'),
    }),
    ...(policy?.projectHistory && step.id === 'subagent' && {
      question:t(loc,'projectQuestion'),whenYes:t(loc,'projectWhen'),tradeoff:t(loc,'projectAvoid'),
    }),
  }));
}

export function getSkillFlavor(skillId, locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const canonicalId = normalizeSkillId(skillId);
  const exists = SKILL_CODEX_META.some((m) => m.id === canonicalId);
  if (!exists) return '';
  return t(loc, `codex_cards.${canonicalId}.flavor`);
}

export function getCodex(locale = DEFAULT_LOCALE, policy = null) {
  const loc = ensureLocale(locale);
  const isRoguelite = Boolean(policy && (policy.id === 'roguelite_v1' || policy.hasRepoHealth));
  const categories = getCodexCategories(loc);
  const catLabelById = Object.fromEntries(categories.map((c) => [c.id, c.label]));

  const cards = SKILL_CODEX_META.map((meta) => ({
    id: meta.id,
    cmd: meta.cmd,
    title: t(loc, `codex_cards.${meta.id}.title`),
    category: meta.category,
    categoryLabel: catLabelById[meta.category] || meta.category,
    modelInvoked: Boolean(meta.modelInvoked),
    cascadeOnly: Boolean(meta.cascadeOnly) || CASCADE_ONLY_SKILL_IDS.has(meta.id),
    requiresSetup: meta.requiresSetup,
    writesToShelf: !NON_SHELF_CODEX_IDS.has(meta.id),
    copiesExample: true,
    knowledgeIds: meta.knowledgeIds.slice(),
    symptom: resolvePolicyCodexText(loc, `codex_cards.${meta.id}.symptom`, isRoguelite),
    shelfEffect: resolvePolicyCodexText(loc, `codex_cards.${meta.id}.shelfEffect`, isRoguelite),
    promptExample: t(loc, `codex_cards.${meta.id}.promptExample`),
    transferPrompt: t(loc, `codex_cards.${meta.id}.transferPrompt`, { task: '{task}' }),
    avoidWhen: resolvePolicyCodexText(loc, `codex_cards.${meta.id}.avoidWhen`, isRoguelite),
    flavor: t(loc, `codex_cards.${meta.id}.flavor`),
    artPathDay: getCodexCardArtPath(meta.id, 'day'),
    artPathNight: getCodexCardArtPath(meta.id, 'night'),
  }));

  if (policy?.projectHistory) {
    cards.find(card=>card.id==='pr').shelfEffect=t(loc,'relBuilt');
    cards.find(card => card.id === 'wayfinder').shelfEffect = t(loc,'billCodex');
    cards.find(card => card.id === 'arch').shelfEffect = t(loc,'authCodex');
    Object.assign(cards.find(card => card.id === 'subagent'), {
      symptom:t(loc,'projectQuestion'), shelfEffect:t(loc,'projectWhen'),
      avoidWhen:t(loc,'projectAvoid'),promptExample:t(loc,'projectPrompt'),transferPrompt:t(loc,'projectPrompt'),
    });
    Object.assign(cards.find(card => card.id === 'triage'), {
      symptom:t(loc,'inboxWhen'), shelfEffect:t(loc,'inboxResult'), avoidWhen:t(loc,'inboxAvoid'),
    });
    Object.assign(cards.find(card => card.id === 'implement-spec'), {
      title:t(loc,'graphTitle'),symptom:t(loc,'graphChoose'),shelfEffect:t(loc,'graphRun'),avoidWhen:t(loc,'graphTime'),
      transferPrompt:t(loc,'graphPrompt',{task:'{task}'}),
    });
    cards.find(card => card.id === 'implement').avoidWhen = t(loc,'manualAdvice');
    Object.assign(cards.find(card => card.id === 'diagnose'), {
      symptom:t(loc,'raceHint'), shelfEffect:t(loc,'projectDiagnostic'), avoidWhen:t(loc,'raceWarning'),
    });
    cards.find(card => card.id === 'wizard').shelfEffect = t(loc,'wizardHint');
    cards.find(card => card.id === 'questionnaire').shelfEffect = t(loc,'surveyGoal');
    cards.find(card => card.id === 'grill-me').shelfEffect = t(loc,'pitchNoDocs');
    cards.find(card => card.id === 'handoff').shelfEffect = t(loc,'kitWhen');
    cards.find(card => card.id === 'prototype').shelfEffect = t(loc,'couponTry');
  }
  const flavors = Object.fromEntries(cards.map((c) => [c.id, c.flavor]));
  flavors['diagnosing-bugs'] = flavors.diagnose || '';

  const boundaryTree = getPhaseBoundaryTree(loc, policy);
  const labels = {
    modalTitle: t(loc, 'codexModalTitle'),
    showAll: t(loc, 'codexShowAll'),
    tabAll: t(loc, 'codexTabAll'),
    emptyInitial: t(loc, 'codex_empty_initial'),
    emptyCategory: t(loc, 'codex_empty_category'),
    modelInvokedNote: t(loc, 'codexModelInvokedNote'),
    sideModeFootnote: t(loc, 'codexSideModeFootnote'),
    doneBtn: t(loc, 'codexDoneBtn'),
    seenBadge: t(loc, 'codexSeenBadge'),
    unseenBadge: t(loc, 'codexUnseenBadge'),
    modelInvokedBadge: t(loc, 'codexModelInvokedBadge'),
    cascadeBadge: t(loc, 'codexCascadeBadge'),
    setupBadge: t(loc, 'codexSetupBadge'),
    fieldSymptom: t(loc, 'codexFieldSymptom'),
    fieldShelf: t(loc, 'codexFieldShelf'),
    fieldResult: t(loc, 'codexFieldResult'),
    fieldAvoid: t(loc, 'codexFieldAvoid'),
    fieldPrompt: t(loc, 'codexFieldPrompt'),
    copyCmdBtn: t(loc, 'copyCmdBtn'),
    copyExampleBtn: t(loc, 'copyExampleBtn'),
    copiedCmdBtn: t(loc, 'copiedCmdBtn'),
    copyFailedBtn: t(loc, 'copyFailedBtn'),
    boundaryTreeSummary: t(loc, 'boundaryTreeSummary'),
  };

  return {
    locale: loc,
    policyId: policy?.id || (isRoguelite ? 'roguelite_v1' : 'ship_week_v3'),
    categories,
    cards,
    boundaryTree,
    flavors,
    labels,
  };
}

// Backward-compatible default exports (refreshed in place whenever a locale catalog registers,
// so cold browser module evaluation never retains raw translation keys).
const DEFAULT_CODEX = getCodex(DEFAULT_LOCALE);
export const CODEX_CATEGORIES = DEFAULT_CODEX.categories;
export const SKILL_CODEX = DEFAULT_CODEX.cards;
export const PHASE_BOUNDARY_TREE = DEFAULT_CODEX.boundaryTree;
export const SKILL_FLAVOR = DEFAULT_CODEX.flavors;

const CODEX_BY_ID = Object.fromEntries(SKILL_CODEX.map((c) => [c.id, c]));

function syncArrayInPlace(target, next) {
  if (target.length === next.length) {
    for (let i = 0; i < next.length; i += 1) {
      if (target[i] && typeof target[i] === 'object' && next[i] && typeof next[i] === 'object') {
        Object.assign(target[i], next[i]);
      } else {
        target[i] = next[i];
      }
    }
    return;
  }
  target.splice(0, target.length, ...next);
}

export function refreshDefaultCodexExports() {
  const fresh = getCodex(DEFAULT_LOCALE);
  syncArrayInPlace(CODEX_CATEGORIES, fresh.categories);
  syncArrayInPlace(SKILL_CODEX, fresh.cards);
  syncArrayInPlace(PHASE_BOUNDARY_TREE, fresh.boundaryTree);
  Object.assign(SKILL_FLAVOR, fresh.flavors);
  for (const card of SKILL_CODEX) {
    CODEX_BY_ID[card.id] = card;
  }
}

onLocaleRegistered(refreshDefaultCodexExports);

const NOTICE_TO_PATTERN = {
  tacticalTornado: 'tornado',
  clearTooEarly: 'clear_hygiene',
  clearWipedGrillMe: 'grill_docs',
  clearLostThread: 'clear_hygiene',
  clearLostThreadCompact: 'clear_hygiene',
  clearUnneeded: 'clear_hygiene',
  needClearBetweenTickets: 'clear_hygiene',
  compactEarly: 'clear_hygiene',
  needSetup: 'setup_tracker',
  setupAlready: 'setup_tracker',
  misalignment: 'grill_docs',
  alreadyGrilled: 'grill_docs',
  offRepoUseGrillMe: 'off_repo_grill_me',
  needResearch: 'research_api',
  researchUnneeded: 'research_api',
  needWaitWhat: 'jargon_clarify',
  waitWhatUnneeded: 'jargon_clarify',
  needDiagnose: 'diagnose_cycle',
  diagnoseUnneeded: 'diagnose_cycle',
  needWayfinder: 'wayfinder_map',
  wayfinderNeedClear: 'wayfinder_map',
  wayfinderUnneeded: 'wayfinder_map',
  needHandoffFirst: 'handoff_proto',
  uiFogBlocked: 'handoff_proto',
  needHandoffBack: 'handoff_proto',
  handoffUnneeded: 'handoff_proto',
  prototypeUnneeded: 'handoff_proto',
  needSpecFirst: 'spec_tickets',
  needTicketsFirst: 'spec_tickets',
  needSpecAndTickets: 'spec_tickets',
  specUnneeded: 'repeat_plan',
  ticketsRepeated: 'repeat_plan',
  useImplementForSingle: 'spec_tickets',
  triageOwnTickets: 'triage_scope',
  needTriage: 'triage_scope',
  triageUnneeded: 'triage_scope',
  needWizard: 'human_blockers',
  wizardUnneeded: 'human_blockers',
  needQuestionnaire: 'human_blockers',
  questionnaireUnneeded: 'human_blockers',
  archUnneeded: 'debt_trail',
  debt_spike: 'debt_trail',
  reviewPushFatal: 'review_quality',
  noisySpec: 'review_quality',
  subagentUnneeded: 'general_habits',
};

const PATTERN_PICKS = {
  tornado: ['clear', 'subagent'],
  clear_hygiene: ['clear', 'compact'],
  grill_docs: ['grill', 'to-spec'],
  off_repo_grill_me: ['grill-me', 'clear'],
  setup_tracker: ['setup', 'triage'],
  wayfinder_map: ['wayfinder', 'clear'],
  handoff_proto: ['handoff', 'prototype'],
  diagnose_cycle: ['diagnose', 'retro'],
  jargon_clarify: ['wait-what', 'grill'],
  research_api: ['research', 'grill'],
  repeat_plan: ['clear', 'implement'],
  spec_tickets: ['to-spec', 'to-tickets'],
  triage_scope: ['triage', 'implement-spec'],
  human_blockers: ['wizard', 'questionnaire'],
  debt_trail: ['arch', 'grill'],
  review_quality: ['code-review', 'subagent'],
  general_habits: ['grill', 'retro'],
  clean: ['grill', 'retro'],
};

const ACTION_TO_PATTERN = {
  clear: 'clear_hygiene',
  compact: 'clear_hygiene',
  grill: 'grill_docs',
  'grill-me': 'off_repo_grill_me',
  setup: 'setup_tracker',
  wayfinder: 'wayfinder_map',
  handoff: 'handoff_proto',
  prototype: 'handoff_proto',
  diagnose: 'diagnose_cycle',
  'wait-what': 'jargon_clarify',
  research: 'research_api',
  'to-spec': 'spec_tickets',
  'to-tickets': 'spec_tickets',
  triage: 'triage_scope',
  implement: 'spec_tickets',
  'implement-spec': 'triage_scope',
  wizard: 'human_blockers',
  questionnaire: 'human_blockers',
  arch: 'debt_trail',
  subagent: 'review_quality',
  review_fix: 'review_quality',
  retro: 'general_habits',
};

function normalizeActionToCodexId(actionId) {
  if (!actionId || typeof actionId !== 'string') return '';
  if (actionId.startsWith('wayfinder_pick_')) return 'wayfinder';
  if (actionId === 'review_fix') return 'code-review';
  return actionId;
}

function actionToPattern(actionId) {
  const norm = normalizeActionToCodexId(actionId);
  return ACTION_TO_PATTERN[norm] || ACTION_TO_PATTERN[actionId] || 'general_habits';
}

function isDefeatStateForPlan(S) {
  if (!S || typeof S !== 'object') return false;
  if (S.status === 'lost') return true;
  if (S.lastCause && S.lastCause !== 'won') return true;
  if (
    typeof S.hoursLeft === 'number'
    && S.hoursLeft <= 0
    && typeof S.stagesCleared === 'number'
    && typeof S.totalStages === 'number'
    && S.stagesCleared < S.totalStages
  ) {
    return true;
  }
  return false;
}

function inferPlanPolicy(S, explicitPolicy = null) {
  if (explicitPolicy && typeof explicitPolicy === 'object') return explicitPolicy;
  if (!S || typeof S !== 'object') return null;
  if (S.policy && typeof S.policy === 'object') return S.policy;
  if (S.modePolicy && typeof S.modePolicy === 'object') return S.modePolicy;
  if (S.mode === 'run' || S.mode === 'daily' || S.mode === 'boss') {
    return { id: 'roguelite_v1', hasRepoHealth: true };
  }
  if ((S.run && S.run.active) || (S.daily && S.daily.active) || (S.boss && S.boss.active)) {
    return { id: 'roguelite_v1', hasRepoHealth: true };
  }
  return null;
}

/**
 * Build personalized «План на завтра» / Tomorrow's Plan based on real run mistake history
 * (`S.runLog` / `S.levelLog` / `S.trail` / `S.failedAttemptPatterns` / `L2` hints) or a raw mistake log array.
 */
export function buildTomorrowPlan(input, locale = DEFAULT_LOCALE, policy = null) {
  const loc = ensureLocale(locale);
  const isLogArray = Array.isArray(input);
  const S = isLogArray ? null : input;
  const resolvedPolicy = inferPlanPolicy(S, policy);
  const isDefeat = !isLogArray && isDefeatStateForPlan(S);
  let source = 'runLog';
  let fullLog = [];
  if (isLogArray) {
    fullLog = input;
    source = 'array';
  } else if (isDefeat && Array.isArray(S && S.levelLog) && S.levelLog.length > 0) {
    fullLog = S.levelLog;
    source = 'levelLog';
  } else if (Array.isArray(S && S.runLog) && S.runLog.length > 0) {
    fullLog = S.runLog;
    source = 'runLog';
  } else if (Array.isArray(S && S.levelLog)) {
    fullLog = S.levelLog;
    source = 'levelLog';
  }

  const mistakes = fullLog.filter((e) => e && e.ok === false);
  const directHintEntries = fullLog.filter((e) => e && e.usedDirectHint === true);
  const trail = (S && S.trail) || {};

  const counts = {};
  const addScore = (pat, weight) => {
    if (!pat || !weight) return;
    counts[pat] = (counts[pat] || 0) + weight;
  };

  // Weight 2: real mistakes & Tactical Tornado
  for (const m of mistakes) {
    addScore(NOTICE_TO_PATTERN[m.notice] || 'general_habits', 2);
  }
  const tornadoCount = isDefeat && S && S.mission && typeof S.mission.stageTornadoHits === 'number'
    ? S.mission.stageTornadoHits
    : (trail.tornadoHits || 0);
  if (tornadoCount > 0) {
    addScore('tornado', tornadoCount * 2);
  }

  // Weight 1: unresolved Ball of Mud, skipped GLOSSARY.md, L2-assisted moves, failedAttemptPatterns
  if ((trail.unresolvedDebt || 0) > 0) {
    addScore('debt_trail', trail.unresolvedDebt);
  }
  if (trail.skippedGlossary && !(S && S.shelf && S.shelf.glossary)) {
    addScore('grill_docs', 1);
  }
  const l2SkillCounts = {};
  for (const entry of directHintEntries) {
    if (!mistakes.length) addScore(actionToPattern(entry.action), 1);
    const cid = normalizeActionToCodexId(entry.action);
    if (cid) l2SkillCounts[cid] = (l2SkillCounts[cid] || 0) + 1;
  }
  const failedPatterns = Array.isArray(S && S.failedAttemptPatterns) ? S.failedAttemptPatterns : [];
  for (const raw of failedPatterns) {
    if (typeof raw !== 'string' || !raw) continue;
    const pat = PATTERN_PICKS[raw] ? raw : (NOTICE_TO_PATTERN[raw] || actionToPattern(raw));
    addScore(pat, 1);
  }

  let topPattern = 'clean';
  let topScore = 0;
  for (const [pat, score] of Object.entries(counts)) {
    if (score > topScore) {
      topScore = score;
      topPattern = pat;
    }
  }

  const codex = getCodex(loc, resolvedPolicy);
  const cardsById = Object.fromEntries(codex.cards.map((c) => [c.id, c]));

  const directHintCount = Math.max(
    directHintEntries.length,
    Number((S && S.directHintsUsed) || 0),
  );
  const isL2Focus = mistakes.length === 0 && tornadoCount === 0 && directHintCount > 0;
  let topL2SkillId = '';
  let topL2SkillCount = 0;
  for (const [cid, cnt] of Object.entries(l2SkillCounts)) {
    if (cnt > topL2SkillCount && cardsById[cid]) {
      topL2SkillCount = cnt;
      topL2SkillId = cid;
    }
  }

  const patternKey = PATTERN_PICKS[topPattern] ? topPattern : 'clean';
  const pickIds = PATTERN_PICKS[patternKey].slice();
  const hasOffRepoMiss = mistakes.some((m) => m.notice === 'offRepoUseGrillMe');
  if (hasOffRepoMiss && patternKey !== 'off_repo_grill_me') {
    const grillIdx = pickIds.indexOf('grill');
    if (grillIdx !== -1) {
      pickIds[grillIdx] = 'grill-me';
    } else if (!pickIds.includes('grill-me') && pickIds.length > 0) {
      pickIds[pickIds.length - 1] = 'grill-me';
    }
  }
  if (isL2Focus && topL2SkillId && cardsById[topL2SkillId]) {
    const existingIdx = pickIds.indexOf(topL2SkillId);
    if (existingIdx > 0) {
      pickIds.splice(existingIdx, 1);
      pickIds.unshift(topL2SkillId);
    } else if (existingIdx === -1) {
      pickIds.unshift(topL2SkillId);
      if (pickIds.length > 2) pickIds.length = 2;
    }
  }

  const recommendations = pickIds.map((pickId) => {
    const card = cardsById[pickId] || codex.cards[0];
    const reasonPatternKey = (pickId === 'grill-me' && patternKey !== 'off_repo_grill_me')
      ? 'off_repo_grill_me'
      : patternKey;
    const reasonKey = `plan_patterns.${reasonPatternKey}.reasons.${pickId}`;
    const hasReason = typeof getLocaleEntry(loc, reasonKey) === 'string';
    const reason = hasReason
      ? t(loc, reasonKey)
      : (isL2Focus && pickId === topL2SkillId
        ? t(loc, 'tpL2ReasonFallback', { cmd: card.cmd })
        : card.symptom);
    return {
      id: card.id,
      cmd: card.cmd,
      title: card.title,
      reason,
      symptom: card.symptom,
      shelfEffect: card.shelfEffect,
      promptExample: card.promptExample,
      transferPrompt: card.transferPrompt,
      copiesExample: Boolean(card.copiesExample),
    };
  });

  // Only recommend work backed by this run's version and recorded checks.
  const r=S?.mission?.release;
  let workflow;
  if (r?.decision?.outcome) {
    const warning=r.decision.blocker==='warning';
    const issue=S.project.materials.some(x=>x.detailKey==='refundMismatch');
    const key=warning?'demoNoticePrompt':r.decision.blocker?'demoStatusPrompt':'demoTestPrompt';
    const card=cardsById[warning?'questionnaire':r.decision.blocker?'research':'to-spec'];
    const reason=t(loc,warning?'relBlock_warning':r.decision.blocker?'relBlock_integration':
      issue?'refundMismatch':'relDocuments');
    const transferPrompt=t(loc,key);
    recommendations.splice(0,recommendations.length,{...card,reason,transferPrompt,promptExample:transferPrompt});
    const documents={setup:'docs/agents/',grill:'GLOSSARY.md','to-spec':'SPEC.md','to-tickets':'TICKETS',
      prototype:'proto/cart-coupons',handoff:'handoff.md',questionnaire:'to-questionnaire.md',
      'implement-spec':'PR',wizard:'RELEASE-100/grant'};
    workflow=codex.cards.filter(c=>c.id!=='continue').map(c=>{
      const move=fullLog.findLast(e=>e.ok && e.action===c.id);
      const records=S.project.materials.filter(x=>move && x.stage===move.stageNum &&
        (c.id!=='implement-spec' || x.jobs?.some(job=>job.fresh)));
      const record=records.findLast(x=>x.name===documents[c.id]) ||
        records.findLast(x=>(x.action===c.id && x.choice!=='skip') || x.checks.includes(c.cmd));
      const stage=move?.stageNum || record?.stage;
      const material=record || records.find(x=>x.stage===stage && x.name==='brief');
      const result=record?t(loc,record.detailKey,record.params):move?.consequence?.key?
        t(loc,move.consequence.key,move.consequence.params):c.shelfEffect;
      return {cmd:c.cmd,used:Boolean(stage),situation:c.symptom,stage,source:material?.name,result};
    });
    // A skill used on Monday may still be an untried approach to Friday's graph.
    for (const id of ['implement','implement-spec']) {
      const card=cardsById[id];
      const row=workflow.find(item=>item.cmd===card.cmd);
      if (!row.used) Object.assign(row,{stage:10,source:'RELEASE-100'});
      else if (row.stage!==10) {
        workflow.push({cmd:card.cmd,used:false,situation:card.symptom,stage:10,source:'RELEASE-100',result:card.shelfEffect});
      }
    }
  }

  const primaryCmd = (recommendations[0] && recommendations[0].cmd) || '/grill-with-docs';
  const summary = isL2Focus
    ? t(loc, 'tpSummaryCleanWithL2', { cmd: primaryCmd })
    : t(loc, `plan_patterns.${patternKey}.summary`);

  return {
    locale: loc,
    source,
    topPattern,
    isL2Focus,
    mistakeCount: mistakes.length,
    directHintCount,
    tornadoCount: trail.tornadoHits || 0,
    summary:workflow?t(loc,'demoWorkflow'):summary,
    ...(workflow && {workflow}),
    recommendations,
    boundaryTree: codex.boundaryTree,
  };
}

export function toBareAgentPrompt(promptExample) {
  const trimmed = typeof promptExample === 'string' ? promptExample.trim() : '';
  if (!trimmed) return '';
  // Remove the command for plain chat, but keep its arguments (e.g. a ticket ID).
  const match = trimmed.match(/^\/[a-z0-9-]+(?:[ \t]+([^—–:\n]+?))?\s*[—–:]\s*(.+)$/is);
  if (!match) return trimmed;
  const [, args, body] = match;
  const sentence = body.charAt(0).toUpperCase() + body.slice(1);
  return args?.trim() ? `${args.trim()} — ${sentence}` : sentence;
}

export function formatPromptWithTask(promptExample, taskText = '', locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const prompt = toBareAgentPrompt(promptExample);
  const cleanedTask = typeof taskText === 'string' ? taskText.replace(/\s+/g, ' ').trim() : '';
  const task = cleanedTask || t(loc, 'tpTaskPlaceholder');
  if (prompt.includes('{task}')) {
    return prompt.replaceAll('{task}', task);
  }
  return t(loc, 'tpTaskPromptLine', { task, prompt });
}

export function buildAgentsMdSnippet(planOrState, stateOrLocale = {}, localeArg) {
  let state = {};
  let locInput = localeArg;
  if (typeof stateOrLocale === 'string') {
    locInput = stateOrLocale;
  } else if (stateOrLocale && typeof stateOrLocale === 'object') {
    state = stateOrLocale;
  }
  const loc = ensureLocale(locInput);

  let plan = planOrState;
  const looksLikePlan = planOrState && typeof planOrState === 'object' && Array.isArray(planOrState.recommendations);
  if (!looksLikePlan) {
    state = (planOrState && typeof planOrState === 'object') ? planOrState : state;
    plan = buildTomorrowPlan(planOrState, loc);
  }

  const rules = [
    t(loc, 'agents_md_header'),
    '',
    t(loc, 'agents_md_rule_smart_zone'),
    t(loc, 'agents_md_rule_shelf'),
  ];

  const patternKey = plan && PATTERN_PICKS[plan.topPattern] ? plan.topPattern : null;
  const recs = (plan && Array.isArray(plan.recommendations)) ? plan.recommendations : [];
  for (const r of recs) {
    const localizedReason = (patternKey && r && r.id && PATTERN_PICKS[patternKey].includes(r.id))
      ? t(loc, `plan_patterns.${patternKey}.reasons.${r.id}`)
      : r.reason;
    rules.push(`- \`${r.cmd}\` — ${localizedReason}`);
  }
  if ((state?.trail?.denisHacksUsed || 0) > 0) {
    rules.push(t(loc, 'agents_md_rule_no_hacks'));
  }
  rules.push(t(loc, 'agents_md_rule_retro'));
  return rules.join('\n');
}

const D4_FACTOR_KEY_BY_ID = Object.freeze({
  amount_units:'amountConflict',
  noisy_spec: 'forecastD4FactorNoisySpec',
  spec_compacted: 'forecastD4FactorSpecCompacted',
  no_glossary_or_oral: 'forecastD4FactorNoGlossaryOrOral',
  debt_tax: 'forecastD4FactorDebtTax',
});

function formatGuardrailPreviewEntry(entry, loc) {
  if (!entry || typeof entry !== 'object') return null;
  const file = entry.file || entry.id;
  let text = '';
  if (entry.id === 'tdd_seams') {
    text = entry.kind === 'dumb'
      ? t(loc, 'forecastGuardrailTddDumb', { file })
      : t(loc, 'forecastGuardrailTddBuild', { file });
  } else if (entry.id === 'double_review') {
    text = t(loc, 'forecastGuardrailDoubleReview', {
      file,
      before: entry.beforeRisk,
      after: entry.afterRisk,
    });
  } else if (entry.id === 'smart_compact') {
    text = entry.kind === 'compact_action'
      ? t(loc, 'forecastGuardrailSmartCompactAction', { file })
      : t(loc, 'forecastGuardrailSmartCompactWindow', { file });
  } else if (entry.id === 'spec_fanout') {
    text = entry.kind === 'd4_cut'
      ? t(loc, entry.graph ? 'contractGuard' : 'forecastGuardrailSpecFanoutD4', { file })
      : t(loc, 'forecastGuardrailSpecFanoutNoisy', { file });
  }
  return { ...entry, text };
}

const FORECAST_CACHE_MAX_ENTRIES = 256;
let forecastCacheByRulesApi = new WeakMap();

function getRulesApiForecastCache(rulesApi) {
  let cache = forecastCacheByRulesApi.get(rulesApi);
  if (!cache) {
    cache = new Map();
    forecastCacheByRulesApi.set(rulesApi, cache);
  }
  return cache;
}

export function clearForecastCache(rulesApi = null) {
  if (rulesApi && typeof rulesApi === 'object') {
    forecastCacheByRulesApi.delete(rulesApi);
  } else {
    forecastCacheByRulesApi = new WeakMap();
  }
}

/**
 * Fast, deterministic, zero-DOM fingerprint for caching action forecasts.
 * Captures stepSeq alongside mutable gameplay fields so both kernel steps and
 * direct state edits invalidate stale cache entries automatically.
 */
export function getForecastStateFingerprint(S) {
  if (!S || typeof S !== 'object') return 'null';
  const m = S.mission || {};
  const sh = S.shelf || {};
  const r = S.run || {};
  const d = S.daily || {};
  const tr = S.trail || {};
  const stackSig = Array.isArray(S.stack)
    ? S.stack.map((b) => (b ? `${b.id || ''}:${b.kind || ''}:${b.materialId || ''}:${b.sourceId || ''}:${b.sourceVersion || 0}:${b.tokensK || 0}:${b.noise ? 1 : 0}${b.jargon ? 1 : 0}${b.compacted ? 1 : 0}${b.clarified ? 1 : 0}` : '')).join(',')
    : '';
  const chipsSig = Array.isArray(sh.retroChips) ? sh.retroChips.join(',') : '';
  const bombsSig = Array.isArray(sh.denisBombs) ? sh.denisBombs.join(',') : '';
  const wfSig = sh.wayfinderMap && Array.isArray(sh.wayfinderMap.tickets)
    ? sh.wayfinderMap.tickets.map((tk) => (tk ? `${tk.id}:${tk.resolved ? 1 : 0}` : '')).join(',')
    : '';
  const usesObj = (S.synergyState && S.synergyState.usesThisStage) || {};
  const usesSig = Object.keys(usesObj).sort().map((k) => `${k}=${usesObj[k]}`).join(',');
  const projSig = S.project
    ? `${S.project.step || 0}|${S.project.checkoutSample || ''}|${m.graphVersion || 0}|${m.reviewedGraphVersion || 0}|${m.nightSubagentChecked ? 1 : 0}|${m.contractCheck || ''}|${Array.isArray(m.sources) ? m.sources.map((s) => `${s.id}:${s.version || 0}:${s.embedded ? 1 : 0}`).join(',') : ''}`
    : '';
  const raw = [
    S.mode || '',
    S.campaignVersion || 0,
    S.seed || 0,
    S.stage || 0,
    S.turn || 0,
    S.stepSeq || 0,
    S.hoursLeft ?? 0,
    S.hoursLimit ?? 0,
    S.contextK ?? 0,
    S.repoHealth ?? 0,
    S.smartZoneLimit ?? 0,
    S.lastHandoffDir || '',
    S.compactedCount || 0,
    S.stagesCleared || 0,
    S.totalStages || 0,
    S.persona?.id || '',
    r.active ? `R:${r.phase || ''}:${r.day || 0}:${r.overtimeDay || 0}:${r.bonusHoursCarry || 0}:${r.lastOvertimeEvent || ''}` : 'R0',
    d.active ? `D:${d.dateStr || ''}:${d.modifier?.id || ''}` : 'D0',
    S.boss?.active ? `B:${S.boss.bossHp || 0}:${S.boss.playerHp || 0}` : 'B0',
    stackSig,
    `${sh.docsAgents ? 1 : 0}${sh.glossary ? 1 : 0}${sh.spec ? 1 : 0}${sh.tickets ? 1 : 0}${sh.prototypeBranch ? 1 : 0}${sh.researchDoc ? 1 : 0}${sh.questionnaireDoc ? 1 : 0}${sh.wizardScript ? 1 : 0}${sh.subagentReport ? 1 : 0}${sh.archDebtCleared ? 1 : 0}:${sh.glossaryWording || ''}:${sh.ticketsTotal || 0}:${sh.ticketsDoneCount || 0}`,
    chipsSig,
    bombsSig,
    wfSig,
    usesSig,
    `${tr.unresolvedDebt || 0}:${tr.skippedGlossary ? 1 : 0}`,
    [
      m.num || 0,
      m.scenarioId || '',
      m.offRepo ? 1 : 0,
      m.multiTicket ? 1 : 0,
      m.bugOnly ? 1 : 0,
      m.jargonFog ? 1 : 0,
      m.jargonCleared ? 1 : 0,
      m.backlogChaos ? 1 : 0,
      m.triaged ? 1 : 0,
      m.mudDebt ? 1 : 0,
      m.archSurveyed ? 1 : 0,
      m.archPlanned ? 1 : 0,
      m.archRefactored ? 1 : 0,
      m.bugActive ? 1 : 0,
      m.bugFixed ? 1 : 0,
      m.redLoopBuilt ? 1 : 0,
      m.externalUnknown ? 1 : 0,
      m.researched ? 1 : 0,
      m.stakeholderBlocked ? 1 : 0,
      m.questionnaireDone ? 1 : 0,
      m.epicScale ? 1 : 0,
      m.wayfound ? 1 : 0,
      m.wayfinderCharted ? 1 : 0,
      m.wayfinderJustWorkedInWindow ? 1 : 0,
      m.uiFog ? 1 : 0,
      m.handoffReady ? 1 : 0,
      m.prototyped ? 1 : 0,
      m.prototypeReturned ? 1 : 0,
      m.handoffExternal ? 1 : 0,
      m.handoffExternalDone ? 1 : 0,
      m.humanWall ? 1 : 0,
      m.wizardDone ? 1 : 0,
      m.grilled ? 1 : 0,
      m.grillSource || '',
      m.specDone ? 1 : 0,
      m.specCompacted ? 1 : 0,
      m.noisySpec ? 1 : 0,
      m.ticketsDone ? 1 : 0,
      m.ticketsRemaining ?? 0,
      m.implementDirtyInWindow ? 1 : 0,
      m.windowCompacted ? 1 : 0,
      m.subagentReviewed ? 1 : 0,
      m.reviewBouncedOnce ? 1 : 0,
      m.tutorial ? 1 : 0,
      m.tutorialShieldUsed ? 1 : 0,
      Array.isArray(m.tutorialShieldedNotices) ? m.tutorialShieldedNotices.length : 0,
      m.retroWindow ? 1 : 0,
      m.pendingReviewChoice ? `${m.pendingReviewChoice.sourceAction}:${m.pendingReviewChoice.fixHours}` : '',
      m.pendingGlossaryChoice ? m.pendingGlossaryChoice.id || '1' : '',
      m.pendingWayfinderChoice ? (m.pendingWayfinderChoice.options || []).length : 0,
      m.glossaryWordingReadyForProof ? 1 : 0,
      m.denisHackUsedThisStage ? 1 : 0,
      m.strictReview ? 1 : 0,
      m.overtimeDay || 0,
      m.overtimeRiskMult || 1,
      m.overtimeDmgMult || 1,
      m.freeActionsUsed || 0,
      Number.isFinite(m.freeActionsCap) ? m.freeActionsCap : 'inf',
      Array.isArray(m.midEventsFired) ? m.midEventsFired.join(',') : '',
      m.activeMidEvent ? (m.activeMidEvent.eventId || m.activeMidEvent.id || '1') : '',
      m.ciFlakeActive ? 1 : 0,
      m.contextDriftPenaltyK || 0,
      m.clearTax ? 1 : 0,
      m.finalStagePrettyJargon ? 1 : 0,
      m.caprice ? `${m.caprice.id || ''}:${m.capriceDone ? 1 : 0}:${m.capriceFailed ? 1 : 0}` : '',
      m.dailyModifierId || '',
      m.smartZoneOverride || 0,
      m.glossaryFixTurnShift || 0,
      m.stageReviewBounced ? 1 : 0,
      m.finalStageDenisHackRisk || 0,
      m.deferredDebtByHack ? 1 : 0,
    ].join(':'),
    projSig,
  ].join('|');
  const h1 = fnv1a32(raw).toString(36);
  const h2 = fnv1a32(`rev:${raw.length}:${raw}`).toString(36);
  return `${S.stepSeq || 0}:${S.turn || 0}:${h1}:${h2}`;
}

function clonePreviewForCaller(preview) {
  if (!preview) return null;
  const out = { ...preview };
  if (Array.isArray(preview.removedIds)) out.removedIds = preview.removedIds.slice();
  if (Array.isArray(preview.d4Factors)) out.d4Factors = preview.d4Factors.slice();
  if (Array.isArray(preview.d4FactorLabels)) out.d4FactorLabels = preview.d4FactorLabels.slice();
  if (Array.isArray(preview.guardrailPreviews)) out.guardrailPreviews = preview.guardrailPreviews.map((g) => (g ? { ...g } : g));
  if (Array.isArray(preview.unsavedWorkingBlocks)) out.unsavedWorkingBlocks = preview.unsavedWorkingBlocks.map((b) => (b ? { ...b } : b));
  if (Array.isArray(preview.preservedFiles)) out.preservedFiles = preview.preservedFiles.slice();
  return out;
}

function computeActionContextPreviewUncached(rulesApi, S, actId, loc, target = undefined, precomputedLegalById = null) {
  const curK = S.contextK || 0;
  const smartMax = typeof rulesApi.getEffectiveSmartMax === 'function'
    ? rulesApi.getEffectiveSmartMax(S)
    : (S.smartZoneLimit || ZONE_THRESHOLDS.SMART_MAX);
  const riskMax = (rulesApi.config && rulesApi.config.zoneThresholds && rulesApi.config.zoneThresholds.RISK_MAX)
    || ZONE_THRESHOLDS.RISK_MAX;
  const zoneFor = (k, limit = smartMax) => (k > riskMax ? 'dumb' : (k > limit ? 'risk' : 'smart'));
  const hours = typeof rulesApi.hourCost === 'function' ? rulesApi.hourCost(S, actId) : 0;
  const policy = typeof rulesApi.getModePolicy === 'function' ? rulesApi.getModePolicy(S) : getModePolicy(S);
  const isDeclarative = Boolean(policy && policy.declarativeForecast);
  const rawTokenCost = typeof rulesApi.tokenCost === 'function' ? rulesApi.tokenCost(S, actId) : 0;
  const nominalAddK = Number.isFinite(rawTokenCost) ? rawTokenCost : 0;
  const rawNextK = Math.max(0, curK + nominalAddK);

  // Clean R14 declarative forecast (ship_week_v2 / ship_week_v3): NEVER runs rulesApi.apply(clone),
  // NEVER leaks Tutorial Shield rollback, ok:false, or glossary mismatch verdicts!
  if (isDeclarative) {
    const d4Factors = actId === 'implement-spec' && typeof rulesApi.getD4CompromiseFactors === 'function'
      ? rulesApi.getD4CompromiseFactors(S)
      : [];
    const d4FactorLabels = d4Factors.map((f) => (D4_FACTOR_KEY_BY_ID[f] ? t(loc, D4_FACTOR_KEY_BY_ID[f]) : f));
    const rawGuardrails = typeof rulesApi.getDeclarativeGuardrailPreviews === 'function'
      ? rulesApi.getDeclarativeGuardrailPreviews(S, actId)
      : [];
    const guardrailPreviews = rawGuardrails.map((g) => formatGuardrailPreviewEntry(g, loc)).filter(Boolean);
    const reviewRisk = (actId === 'implement' || actId === 'implement-spec' || actId === 'diagnose')
      && typeof rulesApi.getReviewRisk === 'function'
      ? rulesApi.getReviewRisk(S, actId, { ignoreGlossaryMismatch: true })
      : 0;
    const baseFields = {
      locale: loc,
      curK,
      rawNextK,
      nominalAddK,
      smartMax,
      riskMax,
      stageChanged: false,
      sameBoard: true,
      nextStatus: 'playing',
      nextRunPhase: null,
      rolledBack: false,
      ok: true,
      lastNotice: '',
      simulated: false,
      declarative: true,
      rngSafe: true,
      hourCost: hours,
      reviewRisk,
      glossaryMismatchPending: false,
      d4Factors,
      d4FactorLabels,
      guardrailPreviews,
      riskZoneHpLoss: 0,
      compactedCloseHpLoss: 0,
      debtHpLoss: 0,
      immediateHpLoss: 0,
      guaranteedHpLoss: 0,
      clearStatus: null,
      clearHpLoss: 0,
    };

    if (actId === 'clear') {
      const cp = typeof rulesApi.getClearPreview === 'function'
        ? rulesApi.getClearPreview(S, loc)
        : { nextK: 0, removedIds: (S.stack || []).map((b) => b.id), removedAll: (S.stack || []).length > 0, unsavedWorkingBlocks: [] };
      return {
        ...baseFields,
        nextK: 0,
        deltaK: -curK,
        zone: 'neutral',
        removedIds: cp.removedIds,
        removedAll: cp.removedAll,
        unsavedWorkingBlocks: cp.unsavedWorkingBlocks,
        preservedFiles: cp.preservedFiles || [],
        unchanged: curK === 0 && cp.removedIds.length === 0,
      };
    }

    if (actId === 'compact') {
      const nextK = typeof rulesApi.getCompactAfterK === 'function'
        ? rulesApi.getCompactAfterK(S)
        : Math.max(8, Math.round(curK * 0.45));
      const stack = Array.isArray(S.stack) ? S.stack : [];
      return {
        ...baseFields,
        nextK,
        deltaK: nextK - curK,
        zone: zoneFor(nextK, smartMax),
        removedIds: stack.map((b) => b.id),
        removedAll: stack.length > 0,
        unchanged: nextK === curK && stack.length === 0,
        isCompact: true,
      };
    }

    if (actId === 'handoff') {
      const hp = typeof rulesApi.getHandoffPreview === 'function'
        ? rulesApi.getHandoffPreview(S, target)
        : { nextK: curK, cap: 32, removedAll: false, removedIds: [], dir: 'none' };
      return {
        ...baseFields,
        nextK: hp.nextK,
        deltaK: hp.nextK - curK,
        zone: zoneFor(hp.nextK, smartMax),
        removedIds: hp.removedIds,
        removedAll: hp.removedAll,
        unchanged: hp.nextK === curK && hp.removedIds.length === 0,
        handoffCap: hp.cap,
        handoffDir: hp.dir,
      };
    }

    if (actId === 'subagent') {
      const sp = typeof rulesApi.getSubagentPreview === 'function'
        ? rulesApi.getSubagentPreview(S, loc)
        : {
          nextK: typeof rulesApi.getSubagentNetAfterK === 'function' ? rulesApi.getSubagentNetAfterK(S) : curK + 4,
          willTornado: false,
          removedIds: [],
          removedBlockLabel: '',
        };
      const nextStatus = (sp.willTornado && (S.hoursLeft - hours) <= 0) ? 'lost' : 'playing';
      return {
        ...baseFields,
        nextK: sp.nextK,
        deltaK: sp.nextK - curK,
        zone: zoneFor(sp.nextK, smartMax),
        nextStatus,
        removedIds: sp.removedIds,
        removedAll: false,
        removedBlockLabel: sp.removedBlockLabel || '',
        unchanged: sp.nextK === curK && sp.removedIds.length === 0,
      };
    }

    if (typeof rulesApi.tokenCost !== 'function') return null;
    const addK = rulesApi.tokenCost(S, actId);
    if (!Number.isFinite(addK)) return null;
    const calcRawNextK = Math.max(0, curK + addK);
    const willTornado = calcRawNextK > riskMax;
    const nextK = willTornado ? ZONE_THRESHOLDS.HARD_CAP : calcRawNextK;
    const nextStatus = (willTornado && (S.hoursLeft - hours) <= 0) ? 'lost' : 'playing';
    return {
      ...baseFields,
      nextK,
      rawNextK: calcRawNextK,
      nominalAddK: addK,
      deltaK: nextK - curK,
      zone: zoneFor(nextK, smartMax),
      nextStatus,
      removedIds: [],
      removedAll: false,
      unchanged: nextK === curK,
    };
  }

  // Roguelite (run / daily) RNG-safe cached forecast:
  // Simulates deterministic state transitions on an isolated clone with `_forecastNoRng = true`
  // so hover/render NEVER mutates live S and NEVER spoils probabilistic review or mid-stage event rolls.
  const reviewRisk = (actId === 'implement' || actId === 'implement-spec') && typeof rulesApi.getReviewRisk === 'function'
    ? rulesApi.getReviewRisk(S, actId)
    : 0;
  const glossaryMismatchPending = (actId === 'implement' || actId === 'implement-spec')
    && typeof rulesApi.isGlossaryMismatchBouncePending === 'function'
    && rulesApi.isGlossaryMismatchBouncePending(S, actId);
  const hasRepoHealth = policy ? Boolean(policy.hasRepoHealth) : true;
  const guaranteed = hasRepoHealth && typeof rulesApi.getGuaranteedActionHpLoss === 'function'
    ? rulesApi.getGuaranteedActionHpLoss(S, actId)
    : { riskZoneHpLoss: 0, compactedCloseHpLoss: 0, debtHpLoss: 0, immediateHpLoss: 0, total: 0 };

  const classifyClearStatus = (cloneState) => {
    if (actId !== 'clear') return null;
    const notice = cloneState && cloneState.lastNotice ? cloneState.lastNotice : '';
    const hadStackGrillNoSpec = Boolean(S.mission && S.mission.grilled && S.mission.grillSource === 'stack' && !(S.shelf && S.shelf.spec));
    if (notice === 'clearWipedGrillMe' || (notice === 'clearWayfinder' && hadStackGrillNoSpec)) return 'wipes_grill_me';
    if (notice === 'clearTooEarly') return 'rollback_before_spec';
    if (notice === 'clearLostThread' || notice === 'clearLostThreadCompact') return 'lost_thread';
    if (notice === 'clearUnneeded') return 'unneeded';
    return cloneState && cloneState.ok === false ? 'unneeded' : 'ok';
  };

  const clone = typeof structuredClone === 'function'
    ? structuredClone(S)
    : JSON.parse(JSON.stringify(S));
  clone._forecastNoRng = true;
  const legalAct = precomputedLegalById instanceof Map
    ? precomputedLegalById.get(actId)
    : (typeof rulesApi.actions === 'function' ? (rulesApi.actions(clone) || []) : []).find((a) => a && a.id === actId);
  if (legalAct && typeof rulesApi.apply === 'function') {
    try {
      rulesApi.apply(clone, { ...legalAct });
    } catch {
      return null;
    }
    const nextStatus = typeof rulesApi.status === 'function' ? rulesApi.status(clone) : (clone.status || 'playing');
    const sameBoard = clone.stage === S.stage
      && (clone.run?.day === S.run?.day)
      && (clone.run?.phase === S.run?.phase);
    const stageChanged = !sameBoard || nextStatus !== 'playing';
    const nextSmartMax = clone.smartZoneLimit || smartMax;
    const nextK = Math.max(0, clone.contextK || 0);
    const clearStatus = classifyClearStatus(clone);
    const simHpLoss = hasRepoHealth ? Math.max(0, (S.repoHealth || 0) - (clone.repoHealth || 0)) : 0;
    const isDeterministicPenaltyAction = actId === 'clear' || actId === 'compact' || actId === 'handoff';
    const guaranteedHpLoss = guaranteed.total > 0
      ? guaranteed.total
      : ((isDeterministicPenaltyAction && clone.ok === false) ? simHpLoss : 0);
    const extraForecast = {
      locale: loc,
      rawNextK,
      nominalAddK,
      declarative: false,
      rngSafe: true,
      hourCost: Number.isFinite(legalAct.hours) ? legalAct.hours : hours,
      reviewRisk,
      glossaryMismatchPending: Boolean(glossaryMismatchPending),
      riskZoneHpLoss: guaranteed.riskZoneHpLoss || 0,
      compactedCloseHpLoss: guaranteed.compactedCloseHpLoss || 0,
      debtHpLoss: guaranteed.debtHpLoss || 0,
      immediateHpLoss: guaranteed.immediateHpLoss || 0,
      guaranteedHpLoss,
      clearStatus,
      clearHpLoss: actId === 'clear' ? simHpLoss : 0,
    };
    if (stageChanged) {
      const buildNextK = sameBoard ? nextK : Math.min(ZONE_THRESHOLDS.HARD_CAP, rawNextK);
      const buildDeltaK = buildNextK - curK;
      const buildZone = zoneFor(buildNextK, smartMax);
      return {
        curK,
        nextK,
        deltaK: nextK - curK,
        zone: zoneFor(nextK, nextSmartMax),
        buildNextK,
        buildDeltaK,
        buildZone,
        postTransitionK: sameBoard ? null : nextK,
        smartMax: nextSmartMax,
        riskMax,
        stageChanged: true,
        sameBoard,
        nextStatus,
        nextRunPhase: clone.run?.phase || null,
        removedIds: [],
        removedAll: false,
        unchanged: nextK === curK,
        rolledBack: Boolean(clone.rolledBack),
        ok: Boolean(clone.ok),
        lastNotice: clone.lastNotice || '',
        simulated: true,
        ...extraForecast,
      };
    }
    const nextIds = new Set((clone.stack || []).map((b) => b.id));
    const prevStack = Array.isArray(S.stack) ? S.stack : [];
    const removedIds = prevStack.filter((b) => !nextIds.has(b.id)).map((b) => b.id);
    const removedAll = prevStack.length > 0 && removedIds.length === prevStack.length;
    const sameZone = zoneFor(nextK, nextSmartMax);
    return {
      curK,
      nextK,
      deltaK: nextK - curK,
      zone: sameZone,
      buildNextK: nextK,
      buildDeltaK: nextK - curK,
      buildZone: sameZone,
      postTransitionK: null,
      smartMax: nextSmartMax,
      riskMax,
      stageChanged: false,
      sameBoard: true,
      nextStatus,
      nextRunPhase: clone.run?.phase || null,
      removedIds,
      removedAll,
      unchanged: nextK === curK && removedIds.length === 0,
      rolledBack: Boolean(clone.rolledBack),
      ok: Boolean(clone.ok),
      lastNotice: clone.lastNotice || '',
      simulated: true,
      ...extraForecast,
    };
  }

  const fallbackExtra = {
    locale: loc,
    rawNextK,
    nominalAddK,
    declarative: false,
    rngSafe: true,
    hourCost: hours,
    reviewRisk,
    glossaryMismatchPending: Boolean(glossaryMismatchPending),
    riskZoneHpLoss: guaranteed.riskZoneHpLoss || 0,
    compactedCloseHpLoss: guaranteed.compactedCloseHpLoss || 0,
    debtHpLoss: guaranteed.debtHpLoss || 0,
    immediateHpLoss: guaranteed.immediateHpLoss || 0,
    guaranteedHpLoss: guaranteed.total || 0,
    clearStatus: actId === 'clear' ? 'ok' : null,
    clearHpLoss: 0,
  };

  if (actId === 'subagent' && typeof rulesApi.getSubagentNetAfterK === 'function') {
    const nextK = Math.max(0, rulesApi.getSubagentNetAfterK(S));
    return {
      curK,
      nextK,
      deltaK: nextK - curK,
      zone: zoneFor(nextK),
      smartMax,
      riskMax,
      stageChanged: false,
      sameBoard: true,
      nextStatus: 'playing',
      nextRunPhase: null,
      removedIds: [],
      removedAll: false,
      unchanged: nextK === curK,
      rolledBack: false,
      ok: true,
      lastNotice: '',
      simulated: false,
      ...fallbackExtra,
    };
  }
  if (typeof rulesApi.tokenCost !== 'function') return null;
  const addK = rulesApi.tokenCost(S, actId);
  if (!Number.isFinite(addK)) return null;
  const nextK = Math.max(0, curK + addK);
  return {
    curK,
    nextK,
    deltaK: nextK - curK,
    zone: zoneFor(nextK),
    smartMax,
    riskMax,
    stageChanged: false,
    sameBoard: true,
    nextStatus: 'playing',
    nextRunPhase: null,
    removedIds: [],
    removedAll: false,
    unchanged: nextK === curK,
    rolledBack: false,
    ok: true,
    lastNotice: '',
    simulated: false,
    ...fallbackExtra,
  };
}

export function predictActionContextPreview(rulesApi, S, actId, locale = DEFAULT_LOCALE, target = undefined, precomputedLegalById = null) {
  if (!rulesApi || !S || !actId || CASCADE_ONLY_SKILL_IDS.has(actId)) return null;
  if (S.mission && S.mission.retroWindow) return null;
  const curStatus = typeof rulesApi.status === 'function' ? rulesApi.status(S) : (S.status || 'playing');
  if (curStatus !== 'playing') return null;

  const loc = ensureLocale(locale);
  const cache = getRulesApiForecastCache(rulesApi);
  const targetKey = target === undefined || target === null ? '' : String(target);
  const key = `${getForecastStateFingerprint(S)}|${loc}|${actId}|${targetKey}`;
  if (cache.has(key)) {
    return clonePreviewForCaller(cache.get(key));
  }

  const computed = computeActionContextPreviewUncached(rulesApi, S, actId, loc, target, precomputedLegalById);
  if (computed) {
    if (!Number.isFinite(computed.buildNextK)) computed.buildNextK = computed.nextK;
    if (!Number.isFinite(computed.buildDeltaK)) computed.buildDeltaK = computed.deltaK;
    if (!computed.buildZone) computed.buildZone = computed.zone;
    if (computed.postTransitionK === undefined) computed.postTransitionK = null;
  }
  if (cache.size >= FORECAST_CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, computed);
  return clonePreviewForCaller(computed);
}

/**
 * Pure zero-DOM predicate: true when live Codex `book-forecast` is supported
 * for the active game state (Ship Week campaign, Run stage, or Daily Grill stage).
 */
export function canShowCodexForecast(rulesApi, S, actId = null, precomputedLegalIds = null) {
  if (!rulesApi || !S || typeof S !== 'object') return false;
  if (S.boss && S.boss.active) return false;
  if (S.mission && S.mission.retroWindow) return false;
  if (S.run && S.run.active && S.run.phase !== 'stage') return false;
  const curStatus = typeof rulesApi.status === 'function' ? rulesApi.status(S) : (S.status || 'playing');
  if (curStatus !== 'playing') return false;
  if (actId !== null && actId !== undefined) {
    if (!actId || CASCADE_ONLY_SKILL_IDS.has(actId)) return false;
    if (precomputedLegalIds instanceof Set) {
      return precomputedLegalIds.has(actId);
    }
    if (typeof rulesApi.actions === 'function') {
      const legal = rulesApi.actions(S) || [];
      return legal.some((a) => a && a.id === actId);
    }
  }
  return true;
}

function formatCampaignBudgetForecastText(loc, f, skillsConfig, { includeBalance = true } = {}) {
  const parts = includeBalance ? [t(loc, 'workAfter', { left: formatUnit(loc, 'hour', f.hoursAfter) })] : [];
  if (includeBalance && f.conditionalRework) {
    parts.push(t(loc, 'couponIfMismatch', { left: formatUnit(loc, 'hour', f.hoursAfter - f.conditionalRework) }));
  } else if (f.rework) {
    if (f.deadlineRisk > 0) {
      parts.push(t(loc, 'workDeadlineRisk', {
        risk: f.deadlineRisk,
        short: formatUnit(loc, 'hour', Math.abs(f.hoursAfterRework)),
      }));
    } else {
      parts.push(t(loc, 'workRework', { left: formatUnit(loc, 'hour', f.hoursAfterRework) }));
    }
  }
  if (Array.isArray(f.requirements) && f.requirements.length) {
    const cmds = f.requirements.map((id) => (skillsConfig && skillsConfig[id] && skillsConfig[id].shortCmd) || id);
    parts.push(t(loc, 'workNeed', { cmd: cmds.join(' + ') }));
  }
  return parts.join(' · ');
}

/**
 * Unified zero-DOM action forecast bundle shared by card badges, hover tooltips,
 * touch confirmation sheets, and Skill Codex live `book-forecast` across all modes
 * (`campaign`, `run`, `daily`). Uses the cached, RNG-safe `predictActionContextPreview`.
 */
export function buildUnifiedActionForecast(rulesApi, S, actId, {
  locale = DEFAULT_LOCALE,
  target = undefined,
  sessionChange = null,
  _legalIds = null,
  _legalById = null,
} = {}) {
  if (!rulesApi || !S || !actId || CASCADE_ONLY_SKILL_IDS.has(actId)) return null;
  const loc = ensureLocale(locale);
  const preview = predictActionContextPreview(rulesApi, S, actId, loc, target, _legalById);
  if (!preview) return null;

  const policy = typeof rulesApi.getModePolicy === 'function' ? rulesApi.getModePolicy(S) : getModePolicy(S);
  const mode = resolveMode(S);
  const skillsConfig = (rulesApi.config && rulesApi.config.skills) || null;
  const getSessionNote = (id) => (typeof sessionChange === 'function' ? (sessionChange(id) || '') : '');
  const f = policy.projectHistory && typeof rulesApi.campaignForecast === 'function'
    ? rulesApi.campaignForecast(S, actId, target)
    : null;

  let hoursPart = preview.hourCost > 0
    ? `−${formatUnit(loc, 'hour', preview.hourCost)}`
    : t(loc, 'freeCost');

  let clearSummary = null;
  if (actId === 'clear' && preview.declarative && !(S.mission && S.mission.retroWindow)) {
    const { mission, project, shelf, stack = [], hoursLeft = 0 } = S;
    const checkout = Boolean(project && mission && mission.scenarioId === 'pay-checkout-setup' && mission.grilled && !mission.ticketsDone);
    const next = checkout && shelf && shelf.spec ? '/to-tickets' : '';
    const brief = project && Array.isArray(project.materials)
      ? project.materials.find((item) => item.id === mission.briefId)
      : null;
    const unsaved = (preview.unsavedWorkingBlocks || []).map(({ id, label }) => ({
      label: stack.some((block) => block.id === id && block.kind === 'summary-triage')
        ? t(loc, 'inboxSummary')
        : (label.length > 48 ? label.split(' · ', 1)[0] : label),
    }));
    const noise = stack.reduce((k, b) => k + (b.noise ? b.tokensK : 0), 0);
    if (noise) unsaved.push({ label: `${t(loc, 'stackTagNoise')} ${formatTokens(noise)}` });
    const left = f
      ? formatCampaignBudgetForecastText(loc, f, skillsConfig)
      : t(loc, 'workAfter', { left: formatUnit(loc, 'hour', hoursLeft - preview.hourCost) });
    let note = '';
    if (checkout) note = next ? t(loc, 'clearNext') : t(loc, 'payLost');
    else if (project && mission && mission.tutorial && brief?.tokensK) note = t(loc, 'clearReadBrief', { k: brief.tokensK });
    else if (project) note = getSessionNote('clear');
    clearSummary = {
      curK: preview.curK,
      nextK: preview.nextK,
      price: hoursPart,
      left,
      unsaved,
      files: preview.preservedFiles || [],
      next,
      note,
    };
  }

  if (f) {
    hoursPart += ` · ${formatCampaignBudgetForecastText(loc, f, skillsConfig)}`;
    if (f.ticket) hoursPart += ` · ${f.ticket}`;
    if (Array.isArray(f.inputs) && f.inputs.length) {
      hoursPart += ` · ${t(loc, 'projectMissing')} · ${f.inputs.map((x) => `${t(loc, x.msgKey)} +${x.tokensK}k`).join(' · ')}`;
    }
    if (f.followUp?.build) {
      hoursPart += ` · ${t(loc, 'contractLater', {
        k: f.followUp.nextK,
        risk: f.followUp.reviewRisk,
        success: f.hours + f.followUp.hours,
        failure: f.hours + f.followUp.hours + f.followUp.rework,
      })}`;
      if (f.followUp.deadlineRisk > 0) {
        hoursPart += ` · ${t(loc, 'workDeadlineRisk', {
          risk: f.followUp.deadlineRisk,
          short: formatUnit(loc, 'hour', Math.abs(f.followUp.hoursAfterRework)),
        })}`;
      }
    } else if (f.followUp) {
      hoursPart += ` · ${t(loc, S.mission && S.mission.num === 9 ? 'archiveLater' : 'projectLater', {
        k: f.followUp.nextK,
        cost: formatUnit(loc, 'hour', f.hours + f.followUp.hours),
        risk: f.followUp.reviewRisk,
      })}`;
    }
    if (actId === 'subagent' && typeof rulesApi.canNightSubagentPrecheck === 'function') {
      hoursPart += ` · ${t(loc, rulesApi.canNightSubagentPrecheck(S) ? 'projectChecked' : 'projectChoice')}`;
    }
    if (S.project && ['clear', 'compact', 'handoff'].includes(actId)) {
      const scNote = getSessionNote(actId);
      if (scNote) hoursPart += ` · ${scNote}`;
    }
  }

  // For stage-transitioning roguelite builds (`stageChanged && !sameBoard`), display
  // the action's true pre-transition execution context (`buildNextK` / `buildZone`) across
  // badge, tooltip, and Codex so a Risk-Zone finishing build never renders as `0k · Smart Zone`
  // or green context relief (`isRelief: true`).
  const isStageTransition = Boolean(preview.stageChanged && !preview.sameBoard);
  const displayNextK = isStageTransition && Number.isFinite(preview.buildNextK)
    ? preview.buildNextK
    : preview.nextK;
  const displayDeltaK = isStageTransition && Number.isFinite(preview.buildDeltaK)
    ? preview.buildDeltaK
    : preview.deltaK;
  const displayZone = isStageTransition && preview.buildZone
    ? preview.buildZone
    : preview.zone;

  let tooltip;
  if (preview.declarative) {
    const zoneLabelClean = preview.zone === 'dumb'
      ? `${t(loc, 'zoneDumb')} ⚡`
      : (preview.zone === 'risk' ? `${t(loc, 'zoneRisk')} ⚠` : t(loc, 'zoneSmart'));
    const guardrailNote = Array.isArray(preview.guardrailPreviews)
      ? preview.guardrailPreviews.map((g) => g && g.text).filter(Boolean).join(' · ')
      : '';

    if (actId === 'clear') {
      const unsaved = Array.isArray(preview.unsavedWorkingBlocks) ? preview.unsavedWorkingBlocks : [];
      const files = preview.preservedFiles || [];
      const lossWarning = [
        unsaved.length && t(loc, 'forecastClearWipesBlocks', { blocks: unsaved.map((b) => b.label).join(', ') }),
        files.length > 5
          ? t(loc, 'forecastClearRepoStays')
          : (files.length
            ? t(loc, files.length === 1 ? 'forecastClearSavedOne' : 'forecastClearSaved', { files: files.join(', ') })
            : t(loc, 'forecastClearRepoEmpty')),
      ].filter(Boolean).join(' ');
      tooltip = {
        zone: 'neutral',
        clearSummary,
        text: `${preview.curK}k → 0k · ${hoursPart}`,
        lossWarning,
        guardrailNote,
      };
    } else if (actId === 'compact') {
      tooltip = {
        zone: 'risk',
        clearSummary: null,
        text: `${preview.curK}k → ~${preview.nextK}k · ${hoursPart} · ${t(loc, 'forecastCompactNote')}`,
        lossWarning: '',
        guardrailNote,
      };
    } else if (actId === 'handoff') {
      const parts = preview.deltaK < 0
        ? [`${preview.curK}k → ${preview.nextK}k`, hoursPart, t(loc, 'forecastHandoffClean', { cap: preview.handoffCap || 32 })]
        : [`${preview.curK}k → ${preview.nextK}k`, hoursPart, zoneLabelClean];
      tooltip = {
        zone: preview.zone,
        clearSummary: null,
        text: parts.join(' · '),
        lossWarning: '',
        guardrailNote,
      };
    } else if (actId === 'subagent') {
      const deltaStr = preview.deltaK > 0 ? ` (+${preview.deltaK}k)` : '';
      const detail = preview.removedBlockLabel
        ? t(loc, 'forecastSubagentOffload', { block: preview.removedBlockLabel })
        : zoneLabelClean;
      tooltip = {
        zone: preview.zone,
        clearSummary: null,
        text: `${preview.curK}k → ${preview.nextK}k${deltaStr} · ${hoursPart} · ${detail}`,
        lossWarning: preview.zone === 'dumb' ? t(loc, 'forecastTornadoWarn') : '',
        guardrailNote,
      };
    } else {
      const addK = Number.isFinite(preview.nominalAddK) ? preview.nominalAddK : Math.max(0, preview.deltaK);
      const deltaStr = addK > 0 ? ` (+${addK}k)` : '';
      const amount = preview.rawNextK > preview.riskMax
        ? t(loc, 'overloadCost', { cur: preview.curK, add: addK, raw: preview.rawNextK, limit: preview.riskMax, end: preview.nextK })
        : `${preview.curK}k → ${preview.nextK}k${deltaStr}`;
      const parts = [amount, hoursPart, zoneLabelClean];
      if (preview.reviewRisk > 0) {
        parts.push(actId === 'diagnose'
          ? t(loc, 'diagnoseRiskForecast', { risk: preview.reviewRisk, hours: formatUnit(loc, 'hour', DIAGNOSE_FIX_HOURS) })
          : t(loc, 'forecastReviewRisk', { risk: preview.reviewRisk }));
      }
      let lossWarning = '';
      if (preview.zone === 'dumb') {
        lossWarning = t(loc, 'forecastTornadoWarn');
      } else if (preview.zone === 'risk' && ['grill', 'grill-me', 'to-spec', 'to-tickets'].includes(actId)) {
        lossWarning = t(loc, 'forecastNoisySpecWarn', { smartMax: preview.smartMax });
      } else if (actId === 'implement-spec' && Array.isArray(preview.d4Factors) && preview.d4Factors.length > 0) {
        const factorList = Array.isArray(preview.d4FactorLabels) && preview.d4FactorLabels.length > 0
          ? preview.d4FactorLabels.join(', ')
          : preview.d4Factors.join(', ');
        lossWarning = S.mission && S.mission.graph
          ? factorList
          : t(loc, 'forecastD4ConflictWarn', { n: preview.d4Factors.length, factors: factorList });
      }
      tooltip = {
        zone: preview.zone,
        clearSummary: null,
        text: parts.join(' · '),
        lossWarning,
        guardrailNote,
      };
    }
  } else if (actId === 'clear' && preview.clearStatus) {
    if (preview.rolledBack) {
      tooltip = { zone: 'risk', text: t(loc, 'forecastClearShielded', { curK: preview.curK }), lossWarning: '', guardrailNote: '', clearSummary: null };
    } else {
      const hp = preview.clearHpLoss || preview.guaranteedHpLoss || 0;
      if (preview.clearStatus === 'wipes_grill_me') {
        tooltip = { zone: 'dumb', text: t(loc, 'forecastClearWipesGrillMe', { hours: hoursPart, hp }), lossWarning: '', guardrailNote: '', clearSummary: null };
      } else if (preview.clearStatus === 'rollback_before_spec') {
        tooltip = { zone: 'dumb', text: t(loc, 'forecastClearRollbackSpec', { hours: hoursPart, hp }), lossWarning: '', guardrailNote: '', clearSummary: null };
      } else if (preview.clearStatus === 'lost_thread') {
        tooltip = { zone: 'risk', text: t(loc, 'forecastClearLostThread', { hours: hoursPart, hp }), lossWarning: '', guardrailNote: '', clearSummary: null };
      } else if (preview.clearStatus === 'unneeded') {
        tooltip = { zone: 'risk', text: t(loc, 'forecastClearUnneeded', { hours: hoursPart, hp }), lossWarning: '', guardrailNote: '', clearSummary: null };
      } else {
        tooltip = { zone: 'smart', text: t(loc, 'forecastClearSafe', { hours: hoursPart }), lossWarning: '', guardrailNote: '', clearSummary: null };
      }
    }
  } else if (preview.rolledBack) {
    tooltip = { zone: 'risk', text: t(loc, 'forecastActionShielded', { curK: preview.curK }), lossWarning: '', guardrailNote: '', clearSummary: null };
  } else {
    let effectiveZone = displayZone;
    if (preview.guaranteedHpLoss > 0 && effectiveZone === 'smart') {
      effectiveZone = preview.guaranteedHpLoss >= 10 ? 'dumb' : 'risk';
    }
    const zoneLabel = displayZone === 'dumb'
      ? `${t(loc, 'zoneDumb')} ⚡`
      : (displayZone === 'risk' ? `${t(loc, 'zoneRisk')} ⚠` : `${t(loc, 'zoneSmart')} ✓`);
    const parts = [`${preview.curK}k → ${displayNextK}k`, hoursPart, zoneLabel];
    if (preview.riskZoneHpLoss > 0) parts.push(t(loc, 'forecastHpRiskZone', { hp: preview.riskZoneHpLoss }));
    if (preview.compactedCloseHpLoss > 0) parts.push(t(loc, 'forecastHpCompact', { hp: preview.compactedCloseHpLoss }));
    if (preview.debtHpLoss > 0) parts.push(t(loc, 'forecastHpDebt', { hp: preview.debtHpLoss }));
    if (preview.riskZoneHpLoss === 0 && preview.compactedCloseHpLoss === 0 && (preview.debtHpLoss || 0) === 0 && preview.guaranteedHpLoss > 0) {
      parts.push(t(loc, 'forecastHpGeneric', { hp: preview.guaranteedHpLoss }));
    }
    if (preview.glossaryMismatchPending) {
      parts.push(t(loc, 'forecastReviewGlossaryMismatch'));
    } else if (preview.reviewRisk > 0) {
      parts.push(t(loc, 'forecastReviewRisk', { risk: preview.reviewRisk }));
    }
    tooltip = {
      zone: effectiveZone,
      text: parts.join(' · '),
      lossWarning: '',
      guardrailNote: '',
      clearSummary: null,
    };
  }

  // Unified badge metrics derived directly from the exact same execution context as `tooltip`
  // (eliminates badge vs tooltip mismatch on stage-finishing and boundary cards).
  const curZoneId = preview.curK > preview.riskMax ? 'dumb' : (preview.curK > preview.smartMax ? 'risk' : 'smart');
  const afterK = displayNextK;
  const afterZone = displayZone;
  const isBoundary = CODEX_BOUNDARY_ID_SET.has(actId);
  const willTornado = Boolean((!preview.stageChanged || preview.sameBoard) && afterK > preview.riskMax);
  const isRelief = Boolean(
    !isStageTransition
    && (
      preview.nominalAddK < 0
      || displayDeltaK < 0
      || (curZoneId !== 'smart' && afterZone === 'smart')
    ),
  );
  const tokLabel = isBoundary
    ? (actId === 'clear' ? '→ 0k' : `→ ${afterK}k`)
    : (preview.nominalAddK < 0 ? `−${Math.abs(preview.nominalAddK)}k` : `+${preview.nominalAddK}k`);

  const codexAvailable = canShowCodexForecast(rulesApi, S, actId, _legalIds);

  return {
    actId,
    locale: loc,
    mode,
    declarative: Boolean(preview.declarative),
    rngSafe: true,
    preview,
    badge: {
      curK: preview.curK,
      afterK,
      rawAfterK: preview.rawNextK,
      deltaK: displayDeltaK,
      afterZone,
      effectiveZone: tooltip.zone,
      willTornado,
      isRelief,
      hourCost: preview.hourCost,
      nominalAddK: preview.nominalAddK,
      tokLabel,
    },
    tooltip,
    codex: {
      available: codexAvailable,
      zone: tooltip.zone,
      text: tooltip.text,
    },
    campaignForecast: f,
  };
}

export function getHandForecastMap(rulesApi, S, actIds = [], opts = {}) {
  const out = {};
  if (!Array.isArray(actIds) || !actIds.length) return out;
  const uniqueIds = [];
  const seen = new Set();
  for (const raw of actIds) {
    const id = typeof raw === 'string' ? raw : raw && raw.id;
    if (!id || seen.has(id) || CASCADE_ONLY_SKILL_IDS.has(id)) continue;
    seen.add(id);
    uniqueIds.push(id);
  }
  if (!uniqueIds.length) return out;

  let legalIds = null;
  let legalById = null;
  const providedLegal = Array.isArray(opts.legalActions) ? opts.legalActions : null;
  if (providedLegal) {
    legalIds = new Set();
    legalById = new Map();
    for (const a of providedLegal) {
      if (a && a.id) {
        legalIds.add(a.id);
        if (!legalById.has(a.id)) legalById.set(a.id, a);
      }
    }
  } else if (rulesApi && S && typeof rulesApi.actions === 'function') {
    const curStatus = typeof rulesApi.status === 'function' ? rulesApi.status(S) : (S.status || 'playing');
    if (curStatus === 'playing' && !(S.mission && S.mission.retroWindow)) {
      const legal = rulesApi.actions(S) || [];
      legalIds = new Set();
      legalById = new Map();
      for (const a of legal) {
        if (a && a.id) {
          legalIds.add(a.id);
          if (!legalById.has(a.id)) legalById.set(a.id, a);
        }
      }
    }
  }

  const sharedOpts = {
    ...opts,
    _legalIds: legalIds,
    _legalById: legalById,
  };
  for (const id of uniqueIds) {
    const fc = buildUnifiedActionForecast(rulesApi, S, id, sharedOpts);
    if (fc) out[id] = fc;
  }
  return out;
}

export default {
  CODEX_CATEGORIES,
  SKILL_CODEX,
  SKILL_FLAVOR,
  PHASE_BOUNDARY_TREE,
  DEFAULT_CODEX_SEEN,
  CODEX_BOUNDARY_ID_SET,
  normalizeSkillId,
  hasAutoSkillCascade,
  sanitizeCodexSeen,
  collectCodexUnlocks,
  formatCodexProgress,
  getCodex,
  getCodexCategories,
  getPhaseBoundaryTree,
  getSkillFlavor,
  buildTomorrowPlan,
  toBareAgentPrompt,
  formatPromptWithTask,
  buildAgentsMdSnippet,
  clearForecastCache,
  getForecastStateFingerprint,
  predictActionContextPreview,
  canShowCodexForecast,
  buildUnifiedActionForecast,
  getHandForecastMap,
};
