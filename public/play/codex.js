// «Кодекс скиллов» (Field Guide), дерево 5 границ фазы и персональный «План на завтра».
// Pure ES module (no DOM). Covers all 20 mattpocock/skills cards (K1–K16) and 5 context-boundary moves.

import { DEFAULT_LOCALE, ensureLocale, getLocaleEntry, t } from './i18n/index.js';

const CODEX_CATEGORY_IDS = ['flow', 'build', 'diag', 'boundary'];
export const INSTALL_SKILLS_CMD = 'npx skills@latest add mattpocock/skills';
export const CODEX_SYMPTOM_CHIP_IDS = ['memory', 'refactor', 'logs', 'plan', 'review', 'blocked'];

// Cross-locale engineering aliases so common English symptoms work in every locale.
const CODEX_SEARCH_ALIASES = {
  setup: 'setup init tracker github issues docs agents config install',
  grill: 'grill plan scope spec glossary requirements interview questions terms',
  'grill-me': 'grill plan pitch brainstorm interview questions off-repo idea',
  prototype: 'prototype mockup ui ux experiment branch folder plan',
  'to-spec': 'spec plan design acceptance criteria seams architecture',
  'to-tickets': 'tickets tasks breakdown vertical slice plan backlog',
  wayfinder: 'wayfinder map epic roadmap branches plan explore fog',
  questionnaire: 'questionnaire questions legal compliance stakeholder async blocked',
  implement: 'implement code build ticket single feature',
  'implement-spec': 'implement parallel fanout graph subagents build multi-ticket',
  tdd: 'tdd test red green refactor bug regression seams review',
  'code-review': 'review pr audit standards defects quality check diff',
  pr: 'pr pull request merge review summary release',
  retro: 'retro retrospective guardrail linter debt rules review lessons',
  triage: 'triage backlog inbox bugs issues logs prioritize blocked',
  diagnose: 'bug diagnose debug flaky crash logs trace repro test',
  arch: 'refactor architecture debt spaghetti mud coupling deep module cleanup',
  research: 'research docs api external spec library blocked unknown',
  wizard: 'wizard secrets oauth credentials captcha script human blocked',
  'wait-what': 'jargon unclear confused explain buzzwords blocked plain english',
  continue: 'continue memory context keep window phase',
  clear: 'clear reset memory context window clean flush phase',
  handoff: 'handoff transfer memory context session folder teammate phase',
  subagent: 'subagent delegate memory context logs review isolate offload phase',
  compact: 'compact compress summarize memory context window full phase',
};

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
    keywords: t(loc, `codex_cards.${meta.id}.keywords`),
    artPathDay: getCodexCardArtPath(meta.id, 'day'),
    artPathNight: getCodexCardArtPath(meta.id, 'night'),
  }));

  if (policy?.projectHistory) {
    cards.find(card=>card.id==='pr').shelfEffect=t(loc,'relBuilt');
    Object.assign(cards.find(card => card.id === 'wayfinder'), {
      shelfEffect: t(loc, 'billCodex'),
      avoidWhen: t(loc, 'billWayfinderNot'),
    });
    cards.find(card => card.id === 'arch').shelfEffect = t(loc,'authCodex');
    Object.assign(cards.find(card => card.id === 'subagent'), {
      symptom:t(loc,'projectQuestion'), shelfEffect:t(loc,'projectWhen'),
      avoidWhen:t(loc,'projectAvoid'),promptExample:t(loc,'projectPrompt'),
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
    startShipWeekBtn: t(loc, 'codexStartShipWeekBtn'),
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

export function getCodexSymptomChips(locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  return CODEX_SYMPTOM_CHIP_IDS.map((id) => ({
    id,
    label: t(loc, `codex_symptom_chips.${id}.label`),
    query: t(loc, `codex_symptom_chips.${id}.query`),
  }));
}

export function searchCodexCards(cards, query = '', { category = 'all' } = {}) {
  const list = Array.isArray(cards) ? cards : [];
  const raw = typeof query === 'string' ? query.trim().toLowerCase() : '';
  const tokens = raw && !raw.startsWith('/') ? raw.split(/\s+/).filter(Boolean) : [];
  return list.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!raw) return true;
    // A leading slash looks up the command, excluding mentions on unrelated cards.
    if (raw.startsWith('/')) return String(item.cmd || '').toLowerCase().startsWith(raw);
    const haystack = [
      item.cmd,
      item.title,
      item.symptom,
      item.shelfEffect,
      item.avoidWhen,
      item.keywords,
      CODEX_SEARCH_ALIASES[item.id],
    ].filter(Boolean).join(' ').toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export function getTomorrowTaskPresets(locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  return [t(loc, 'tpPreset1'), t(loc, 'tpPreset2'), t(loc, 'tpPreset3')];
}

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
  if (actionId === 'await-reply') return 'questionnaire';
  if (actionId === 'deliver-plan') return 'grill-me';
  if (['begin-demo', 'limit-demo', 'record-blocker'].includes(actionId)) return '';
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

  const rankedPatterns = Object.entries(counts)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);
  const topPattern = rankedPatterns[0] ? rankedPatterns[0][0] : 'clean';
  const secondPattern = rankedPatterns[1] ? rankedPatterns[1][0] : null;
  const topPatterns = rankedPatterns.slice(0, 2).map(([pat]) => pat);

  const codex = getCodex(loc, resolvedPolicy);
  const cardsById = Object.fromEntries(codex.cards.map((c) => [c.id, c]));

  const directHintCount = Math.max(
    directHintEntries.length,
    Number((S && S.directHintsUsed) || 0),
  );
  const r = S?.mission?.release;
  const isStoppedLaunch = Boolean(!isDefeat && !isLogArray && r?.decision?.outcome === 'stopped');
  const isL2Focus = !isDefeat && mistakes.length === 0 && tornadoCount === 0 && directHintCount > 0;
  let topL2SkillId = '';
  let topL2SkillCount = 0;
  for (const [cid, cnt] of Object.entries(l2SkillCounts)) {
    if (cnt > topL2SkillCount && cardsById[cid]) {
      topL2SkillCount = cnt;
      topL2SkillId = cid;
    }
  }

  const patternKey = PATTERN_PICKS[topPattern] ? topPattern : 'clean';
  const secondPatternKey = (secondPattern && PATTERN_PICKS[secondPattern] && secondPattern !== patternKey)
    ? secondPattern
    : null;

  const pickEntries = [];
  const pushPick = (id, patKey) => {
    if (!id || pickEntries.some((entry) => entry.id === id)) return;
    pickEntries.push({ id, patternKey: patKey });
  };
  if (secondPatternKey) {
    pushPick(PATTERN_PICKS[patternKey][0], patternKey);
    for (const candidate of PATTERN_PICKS[secondPatternKey]) {
      if (pickEntries.length >= 2) break;
      pushPick(candidate, secondPatternKey);
    }
    for (const fallback of PATTERN_PICKS[patternKey]) {
      if (pickEntries.length >= 2) break;
      pushPick(fallback, patternKey);
    }
  } else {
    for (const id of PATTERN_PICKS[patternKey]) pushPick(id, patternKey);
  }

  const hasOffRepoMiss = mistakes.some((m) => m.notice === 'offRepoUseGrillMe');
  if (hasOffRepoMiss && patternKey !== 'off_repo_grill_me') {
    const grillIdx = pickEntries.findIndex((entry) => entry.id === 'grill');
    if (grillIdx !== -1) {
      pickEntries[grillIdx] = { id: 'grill-me', patternKey: 'off_repo_grill_me' };
    } else if (!pickEntries.some((entry) => entry.id === 'grill-me') && pickEntries.length > 0) {
      pickEntries[pickEntries.length - 1] = { id: 'grill-me', patternKey: 'off_repo_grill_me' };
    }
  }
  if (isL2Focus && topL2SkillId && cardsById[topL2SkillId]) {
    const existingIdx = pickEntries.findIndex((entry) => entry.id === topL2SkillId);
    if (existingIdx > 0) {
      const [moved] = pickEntries.splice(existingIdx, 1);
      pickEntries.unshift(moved);
    } else if (existingIdx === -1) {
      pickEntries.unshift({ id: topL2SkillId, patternKey });
      if (pickEntries.length > 2) pickEntries.length = 2;
    }
  }

  const recommendations = pickEntries.map(({ id: pickId, patternKey: entryPatternKey }) => {
    const card = cardsById[pickId] || codex.cards[0];
    const reasonPatternKey = (pickId === 'grill-me' && entryPatternKey !== 'off_repo_grill_me')
      ? 'off_repo_grill_me'
      : entryPatternKey;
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
      patternKey: hasReason ? reasonPatternKey : null,
      reason,
      symptom: card.symptom,
      shelfEffect: card.shelfEffect,
      promptExample: card.promptExample,
      transferPrompt: card.transferPrompt,
      copiesExample: Boolean(card.copiesExample),
    };
  });

  // Build Ship Week retrospective separately without overwriting real Tomorrow's Plan recommendations.
  let workflow;
  if (r?.decision?.outcome && S?.project && Array.isArray(S.project.materials)) {
    const documents = {
      setup: 'docs/agents/',
      grill: 'GLOSSARY.md',
      'to-spec': 'SPEC.md',
      'to-tickets': 'TICKETS',
      prototype: 'proto/cart-coupons',
      handoff: 'handoff.md',
      questionnaire: 'to-questionnaire.md',
      'implement-spec': 'PR',
      wizard: 'RELEASE-100/grant',
    };
    workflow = codex.cards.filter((c) => c.id !== 'continue').map((c) => {
      const move = fullLog.findLast((e) => e.ok && e.action === c.id);
      const records = S.project.materials.filter((x) => move && x.stage === move.stageNum
        && (c.id !== 'implement-spec' || x.jobs?.some((job) => job.fresh)));
      const record = records.findLast((x) => x.name === documents[c.id])
        || records.findLast((x) => (x.action === c.id && x.choice !== 'skip') || x.checks.includes(c.cmd));
      const stage = move?.stageNum || record?.stage;
      const material = record || records.find((x) => x.stage === stage && x.name === 'brief');
      const result = record
        ? t(loc, record.detailKey, record.params)
        : (move?.consequence?.key
          ? t(loc, move.consequence.key, move.consequence.params)
          : c.shelfEffect);
      return { cmd: c.cmd, used: Boolean(stage), situation: c.symptom, stage, source: material?.name, result };
    });
    // A skill used on Monday may still be an untried approach to Friday's graph.
    for (const id of ['implement', 'implement-spec']) {
      const card = cardsById[id];
      const row = workflow.find((item) => item.cmd === card.cmd);
      if (!row.used) Object.assign(row, { stage: 10, source: 'RELEASE-100' });
      else if (row.stage !== 10) {
        workflow.push({ cmd: card.cmd, used: false, situation: card.symptom, stage: 10, source: 'RELEASE-100', result: card.shelfEffect });
      }
    }
  }

  const primaryCmd = (recommendations[0] && recommendations[0].cmd) || '/grill-with-docs';
  const isVictoryRun = !isDefeat && !isLogArray && Boolean(
    S && (
      S.status === 'won'
      || S?.rank?.rank === 'S'
      || S?.run?.fiveDayRank?.rank === 'S'
      || (typeof S.stagesCleared === 'number' && typeof S.totalStages === 'number' && S.totalStages > 0 && S.stagesCleared >= S.totalStages)
    ),
  );
  const isMinorSlip = Boolean(isVictoryRun && !isL2Focus && !isStoppedLaunch && tornadoCount === 0 && mistakes.length === 1);
  let summary;
  if (isDefeat && mistakes.length === 0 && tornadoCount === 0) {
    const isDeadlineLoss = Boolean(S && (S.lastCause === 'deadline' || (typeof S.hoursLeft === 'number' && S.hoursLeft <= 0)));
    summary = t(loc, isDeadlineLoss ? 'tpSummaryDeadlineClean' : 'tpSummaryDefeatClean');
  } else if (isStoppedLaunch && mistakes.length === 0 && tornadoCount === 0 && !isL2Focus) {
    const nextAction = r?.decision?.action ? t(loc, r.decision.action) : t(loc, 'demoRevisit');
    summary = t(loc, 'tpSummaryStoppedLaunch', { next: nextAction });
  } else if (isL2Focus) {
    summary = topL2SkillId && cardsById[topL2SkillId]
      ? t(loc, 'tpSummaryCleanWithL2', { cmd: cardsById[topL2SkillId].cmd })
      : t(loc, 'tpSummaryCleanWithL2Neutral');
  } else if (isMinorSlip) {
    summary = t(loc, 'tpSummaryMinorSlip', { cmd: primaryCmd });
  } else {
    summary = t(loc, `plan_patterns.${patternKey}.summary`);
  }

  return {
    locale: loc,
    source,
    topPattern,
    topPatterns,
    isL2Focus,
    isMinorSlip,
    mistakeCount: mistakes.length,
    directHintCount,
    tornadoCount: trail.tornadoHits || 0,
    summary,
    ...(workflow && { workflow }),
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

export function formatCodexPrompt(cardOrCmd, promptText, { format = 'plain' } = {}) {
  const trimmed = typeof promptText === 'string' ? promptText.trim() : '';
  if (!trimmed) return '';
  const cmd = typeof cardOrCmd === 'string' ? cardOrCmd : (cardOrCmd && cardOrCmd.cmd) || '';
  if (format !== 'slash') return toBareAgentPrompt(trimmed);
  if (cmd && cmd.startsWith('/')) {
    if (trimmed.toLowerCase().startsWith(cmd.toLowerCase())) return trimmed;
    return `${cmd} — ${toBareAgentPrompt(trimmed)}`;
  }
  return toBareAgentPrompt(trimmed);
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

export function formatTransferPrompt(card, { format = 'plain', taskText = '', locale = DEFAULT_LOCALE } = {}) {
  const base = (card && (card.transferPrompt || card.promptExample)) || '';
  const bare = formatPromptWithTask(base, taskText, locale);
  if (format === 'slash' && card && typeof card.cmd === 'string' && card.cmd.startsWith('/')) {
    return `${card.cmd} — ${bare}`;
  }
  return bare;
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

  const fallbackPatternKey = plan && PATTERN_PICKS[plan.topPattern] ? plan.topPattern : null;
  const recs = (plan && Array.isArray(plan.recommendations)) ? plan.recommendations : [];
  for (const r of recs) {
    const recPatKey = (r && r.patternKey && PATTERN_PICKS[r.patternKey]) ? r.patternKey : fallbackPatternKey;
    const reasonKey = (recPatKey && r && r.id) ? `plan_patterns.${recPatKey}.reasons.${r.id}` : '';
    let localizedReason;
    if (reasonKey && typeof getLocaleEntry(loc, reasonKey) === 'string') {
      localizedReason = t(loc, reasonKey);
    } else if (r && r.id && CODEX_VALID_ID_SET.has(r.id)) {
      localizedReason = t(loc, `codex_cards.${r.id}.symptom`);
    } else {
      localizedReason = r.reason;
    }
    rules.push(`- \`${r.cmd}\` — ${localizedReason}`);
  }
  if ((state?.trail?.denisHacksUsed || 0) > 0) {
    rules.push(t(loc, 'agents_md_rule_no_hacks'));
  }
  rules.push(t(loc, 'agents_md_rule_retro'));
  return rules.join('\n');
}

export function buildTomorrowPlanBundle(plan, state = {}, taskText = '', locale = DEFAULT_LOCALE) {
  const loc = ensureLocale(locale);
  const resolvedPlan = (plan && typeof plan === 'object' && Array.isArray(plan.recommendations))
    ? plan
    : buildTomorrowPlan(plan || state, loc);
  const lines = [
    `## ${t(loc, 'tomorrowPlanTitle')}`,
    resolvedPlan.summary,
    '',
  ];
  const recs = Array.isArray(resolvedPlan.recommendations) ? resolvedPlan.recommendations : [];
  recs.forEach((rec, idx) => {
    const basePrompt = rec.transferPrompt || rec.promptExample;
    const formattedPrompt = formatPromptWithTask(basePrompt, taskText, loc);
    lines.push(`${idx + 1}. ${rec.cmd} — ${rec.title}`);
    lines.push(rec.reason);
    lines.push(formattedPrompt);
    lines.push('');
  });
  lines.push(`### ${t(loc, 'tpInstallTitle')}`);
  lines.push(INSTALL_SKILLS_CMD);
  lines.push('');
  lines.push(buildAgentsMdSnippet(resolvedPlan, state, loc));
  return lines.join('\n');
}


export default {
  DEFAULT_CODEX_SEEN,
  CODEX_BOUNDARY_ID_SET,
  CASCADE_ONLY_SKILL_IDS,
  INSTALL_SKILLS_CMD,
  CODEX_SYMPTOM_CHIP_IDS,
  normalizeSkillId,
  codexEntryForAction,
  getCodexCardArtPath,
  hasAutoSkillCascade,
  sanitizeCodexSeen,
  collectCodexUnlocks,
  formatCodexProgress,
  getCodex,
  getCodexCategories,
  getCodexSymptomChips,
  searchCodexCards,
  getTomorrowTaskPresets,
  getPhaseBoundaryTree,
  getSkillFlavor,
  buildTomorrowPlan,
  toBareAgentPrompt,
  formatCodexPrompt,
  formatPromptWithTask,
  formatTransferPrompt,
  buildAgentsMdSnippet,
  buildTomorrowPlanBundle,
};
