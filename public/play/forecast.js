// Action forecast & context preview engine for Skill Grill.
// Zero DOM dependencies — shared by hand badges, hover tooltips, touch confirmation sheets,
// and Skill Codex live `book-forecast` across Campaign, Free Run, and Daily Grill.

import { DEFAULT_LOCALE, ensureLocale, t } from './i18n/index.js';
import { formatTokens, formatUnit } from './i18n/plural.js';
import {
  DIAGNOSE_FIX_HOURS,
  ZONE_THRESHOLDS,
  fnv1a32,
  getModePolicy,
  resolveMode,
} from './domain-core.js';
import {
  CASCADE_ONLY_SKILL_IDS,
  CODEX_BOUNDARY_ID_SET,
} from './codex.js';

const D4_FACTOR_KEY_BY_ID = Object.freeze({
  amount_units: 'amountConflict',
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
      m.smartCompactOt6Clean ? 1 : 0,
      m.quickClearDiscountK || 0,
      m.quickClearRiskCut || 0,
      m.subagentPoolDiscountK || 0,
      m.autoWizardRiskCut || 0,
      m.spareCapriceBlockerHours || 0,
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

export function prepareForecastSimulationBase(S) {
  if (!S || typeof S !== 'object') return S;
  const base = {
    ...S,
    runLog: [],
    levelLog: [],
    log: [],
    moveHistory: [],
    events: [],
    lastStageDebrief: null,
    playedSkills: [],
    playedScenarios: [],
  };
  if (S.run && typeof S.run === 'object') {
    const r = S.run;
    base.run = {
      ...r,
      mapDays: Array.isArray(r.mapDays)
        ? r.mapDays.map((d) => (d ? {
          day: d.day,
          overtimeDay: d.overtimeDay || 0,
          completed: Boolean(d.completed),
          chosenNodeId: d.chosenNodeId || null,
        } : d))
        : [],
      completedNodes: Array.isArray(r.completedNodes)
        ? r.completedNodes.map((n) => (n ? {
          day: n.day,
          overtimeDay: n.overtimeDay || 0,
        } : n))
        : [],
      lastClosedSnapshot: null,
    };
  }
  if (S.daily && typeof S.daily === 'object') {
    base.daily = {
      ...S.daily,
      stageMoves: [[], []],
    };
  }
  return base;
}

function computeActionContextPreviewUncached(rulesApi, S, actId, loc, target = undefined, precomputedLegalById = null, precomputedSimBase = null) {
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
  const rawTokenCost = typeof rulesApi.tokenCost === 'function' ? rulesApi.tokenCost(S, actId, target) : 0;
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
    const addK = rulesApi.tokenCost(S, actId, target);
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

  const simSource = precomputedSimBase || prepareForecastSimulationBase(S);
  const clone = typeof structuredClone === 'function'
    ? structuredClone(simSource)
    : JSON.parse(JSON.stringify(simSource));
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
  const addK = rulesApi.tokenCost(S, actId, target);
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

export function predictActionContextPreview(rulesApi, S, actId, locale = DEFAULT_LOCALE, target = undefined, precomputedLegalById = null, precomputedSimBase = null) {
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

  const computed = computeActionContextPreviewUncached(rulesApi, S, actId, loc, target, precomputedLegalById, precomputedSimBase);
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
  _simBase = null,
} = {}) {
  if (!rulesApi || !S || !actId || CASCADE_ONLY_SKILL_IDS.has(actId)) return null;
  const loc = ensureLocale(locale);
  const preview = predictActionContextPreview(rulesApi, S, actId, loc, target, _legalById, _simBase);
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
  let clearLossWarning = '';
  if (actId === 'clear' && !(S.mission && S.mission.retroWindow)) {
    const { mission, project, shelf, stack = [], hoursLeft = 0 } = S;
    const clearData = preview.declarative
      ? {
        unsavedWorkingBlocks: preview.unsavedWorkingBlocks || [],
        preservedFiles: preview.preservedFiles || [],
      }
      : (typeof rulesApi.getClearPreview === 'function'
        ? rulesApi.getClearPreview(S, loc)
        : { unsavedWorkingBlocks: [], preservedFiles: [] });
    const rawUnsaved = Array.isArray(clearData.unsavedWorkingBlocks) ? clearData.unsavedWorkingBlocks : [];
    const preservedFiles = Array.isArray(clearData.preservedFiles) ? clearData.preservedFiles : [];
    const checkout = Boolean(preview.declarative && project && mission && mission.scenarioId === 'pay-checkout-setup' && mission.grilled && !mission.ticketsDone);
    const next = checkout && shelf && shelf.spec ? '/to-tickets' : '';
    const brief = preview.declarative && project && Array.isArray(project.materials)
      ? project.materials.find((item) => item.id === mission.briefId)
      : null;
    const unsaved = rawUnsaved.map(({ id, label }) => ({
      label: stack.some((block) => block.id === id && block.kind === 'summary-triage')
        ? t(loc, 'inboxSummary')
        : (label.length > 48 ? label.split(' · ', 1)[0] : label),
    }));
    const noise = stack.reduce((k, b) => k + (b.noise ? b.tokensK : 0), 0);
    if (noise) unsaved.push({ label: `${t(loc, 'stackTagNoise')} ${formatTokens(noise)}` });
    const left = f
      ? formatCampaignBudgetForecastText(loc, f, skillsConfig)
      : t(loc, 'workAfter', { left: formatUnit(loc, 'hour', Math.max(0, hoursLeft - preview.hourCost)) });
    let note = '';
    if (checkout) note = next ? t(loc, 'clearNext') : t(loc, 'payLost');
    else if (preview.declarative && project && mission && mission.tutorial && brief?.tokensK) note = t(loc, 'clearReadBrief', { k: brief.tokensK });
    else if (preview.declarative && project) note = getSessionNote('clear');
    clearSummary = {
      curK: preview.curK,
      nextK: preview.nextK,
      price: hoursPart,
      left,
      unsaved,
      files: preservedFiles,
      next,
      note,
    };
    clearLossWarning = [
      rawUnsaved.length && t(loc, 'forecastClearWipesBlocks', { blocks: rawUnsaved.map((b) => b.label).join(', ') }),
      preservedFiles.length > 5
        ? t(loc, 'forecastClearRepoStays')
        : (preservedFiles.length
          ? t(loc, preservedFiles.length === 1 ? 'forecastClearSavedOne' : 'forecastClearSaved', { files: preservedFiles.join(', ') })
          : t(loc, 'forecastClearRepoEmpty')),
    ].filter(Boolean).join(' ');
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
      tooltip = {
        zone: 'neutral',
        clearSummary,
        text: `${preview.curK}k → 0k · ${hoursPart}`,
        lossWarning: clearLossWarning,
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
      tooltip = { zone: 'risk', text: t(loc, 'forecastClearShielded', { curK: preview.curK }), lossWarning: clearLossWarning, guardrailNote: '', clearSummary };
    } else {
      const hp = preview.clearHpLoss || preview.guaranteedHpLoss || 0;
      if (preview.clearStatus === 'wipes_grill_me') {
        tooltip = { zone: 'dumb', text: t(loc, 'forecastClearWipesGrillMe', { hours: hoursPart, hp }), lossWarning: clearLossWarning, guardrailNote: '', clearSummary };
      } else if (preview.clearStatus === 'rollback_before_spec') {
        tooltip = { zone: 'dumb', text: t(loc, 'forecastClearRollbackSpec', { hours: hoursPart, hp }), lossWarning: clearLossWarning, guardrailNote: '', clearSummary };
      } else if (preview.clearStatus === 'lost_thread') {
        tooltip = { zone: 'risk', text: t(loc, 'forecastClearLostThread', { hours: hoursPart, hp }), lossWarning: clearLossWarning, guardrailNote: '', clearSummary };
      } else if (preview.clearStatus === 'unneeded') {
        tooltip = { zone: 'risk', text: t(loc, 'forecastClearUnneeded', { hours: hoursPart, hp }), lossWarning: clearLossWarning, guardrailNote: '', clearSummary };
      } else {
        tooltip = { zone: 'smart', text: t(loc, 'forecastClearSafe', { hours: hoursPart }), lossWarning: clearLossWarning, guardrailNote: '', clearSummary };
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

  const policy = rulesApi && S && typeof rulesApi.getModePolicy === 'function'
    ? rulesApi.getModePolicy(S)
    : getModePolicy(S);
  const simBase = (policy && policy.declarativeForecast) ? null : prepareForecastSimulationBase(S);
  const sharedOpts = {
    ...opts,
    _legalIds: legalIds,
    _legalById: legalById,
    _simBase: simBase,
  };
  for (const id of uniqueIds) {
    const fc = buildUnifiedActionForecast(rulesApi, S, id, sharedOpts);
    if (fc) out[id] = fc;
  }
  return out;
}

export default {
  clearForecastCache,
  getForecastStateFingerprint,
  prepareForecastSimulationBase,
  predictActionContextPreview,
  canShowCodexForecast,
  buildUnifiedActionForecast,
  getHandForecastMap,
};
