// Hints, build-deadline analysis, and explicit L1/L2 hint requests (R14) for Skill Grill.
// Pure zero-DOM ES module — zero imports from rules.js (zero ESM cycles).

import {
  DEFAULT_LOCALE,
  ensureLocale,
  getLocaleEntry,
  t as i18nT,
} from './i18n/index.js';
import {
  GLOSSARY_FIX_HOURS,
  ZONE_THRESHOLDS,
  cloneData as clone,
  getModePolicy,
  isCampaignRetroMode,
} from './domain-core.js';
import { chooseOptimalAction } from './solver.js';
import { BOSS_ATTACKS, BOSS_MOVES, localizeBossAttack } from './boss.js';
import { manualBuild } from './act-one.js';
import { ambiguousCoupon, isAnalytics, isCart } from './workshops.js';
import { isReceipt } from './receipts.js';

export function isCheckShiftStage(S) {
  const m = S && S.mission;
  if (!m || (S.boss && S.boss.active)) return false;
  if ((S.run && S.run.active) || (S.daily && S.daily.active)) return false;
  return Boolean(m.checkShift || m.num === 9);
}

export function createHintsSubsystem(deps) {
  function simulateDenisRescue(S, choice) {
    const policy = getModePolicy(S);
    if (!policy.hasDenisShortcuts || S._deadlineSimulating) return null;
    const startStage = S.stage;
    const startStagesCleared = S.stagesCleared || 0;
    const startRunDay = (S.run && S.run.day) || 0;
    const startHours = S.hoursLeft;

    const isFinishedAndAlive = (st) => {
      if (!st) return false;
      if (deps.status(st) === 'lost') return false;
      if (policy.hasRepoHealth && st.repoHealth <= 0) return false;
      if (deps.status(st) === 'won') return true;
      if (st.stage !== startStage || (st.stagesCleared || 0) !== startStagesCleared) return true;
      if (st.mission && st.mission.retroWindow) return true;
      if (st.run && st.run.active && (st.run.phase !== 'stage' || (st.run.day || 0) !== startRunDay)) return true;
      return false;
    };

    const stepSim = (st, actId) => {
      if (!st || deps.status(st) !== 'playing') return false;
      if (!deps.legalActionIds(st).includes(actId)) return false;
      const prevTurn = st.turn || 0;
      const prevHours = st.hoursLeft;
      const prevCtx = st.contextK;
      const prevTickets = st.mission ? st.mission.ticketsRemaining : 0;
      const prevPending = Boolean(st.mission && st.mission.pendingReviewChoice);
      const prevHack = Boolean(st.mission && st.mission.denisHackUsedThisStage);
      const stepH = actId === 'review_fix'
        ? (st.mission?.pendingReviewChoice?.fixHours ?? 1)
        : deps.hourCost(st, actId);
      deps.applyAction(st, { id: actId });
      st._simSpentHours = (st._simSpentHours || 0) + stepH;
      if (deps.status(st) === 'lost') return false;
      if (policy.hasRepoHealth && st.repoHealth <= 0) return false;
      if (isFinishedAndAlive(st)) return true;
      if (st.ok === false) return false;
      if (
        (st.turn || 0) === prevTurn
        && st.hoursLeft === prevHours
        && st.contextK === prevCtx
        && (st.mission ? st.mission.ticketsRemaining : 0) === prevTickets
        && Boolean(st.mission && st.mission.pendingReviewChoice) === prevPending
        && Boolean(st.mission && st.mission.denisHackUsedThisStage) === prevHack
      ) {
        return false;
      }
      return true;
    };

    const root = clone(S);
    root._forecastNoRng = true;
    root._deadlineSimulating = true;
    root._simSpentHours = 0;
    if (choice) {
      root.mission.pendingReviewChoice = clone(choice);
      if (!stepSim(root, 'review_fix')) return null;
      if (isFinishedAndAlive(root)) {
        return {
          requiredHours: Math.max(0, root._simSpentHours || 0),
          firstAction: null,
          usedFan: false,
          hpLeft: Number(root.repoHealth || 0),
        };
      }
    } else if (root.mission && root.mission.pendingReviewChoice) {
      root.mission.pendingReviewChoice = null;
    }

    let best = null;
    const consider = (endState, firstAction, usedFan, priority) => {
      if (!isFinishedAndAlive(endState)) return;
      const requiredHours = Math.max(0, endState._simSpentHours || 0);
      if (requiredHours > startHours) return;
      const hpLeft = Number(endState.repoHealth || 0);
      if (
        !best
        || requiredHours < best.requiredHours
        || (requiredHours === best.requiredHours && hpLeft > best.hpLeft)
        || (requiredHours === best.requiredHours && hpLeft === best.hpLeft && priority < best.priority)
      ) {
        best = { requiredHours, firstAction, usedFan, hpLeft, priority };
      }
    };

    const tryCleanFinish = (afterHack, firstAction, priority) => {
      if (isFinishedAndAlive(afterHack)) {
        consider(afterHack, firstAction, true, priority);
        return;
      }
      {
        const st = clone(afterHack);
        if (stepSim(st, 'implement-spec')) consider(st, firstAction, true, priority);
      }
      if (afterHack.contextK > 0 || afterHack.mission?.implementDirtyInWindow || afterHack.mission?.windowCompacted) {
        const st = clone(afterHack);
        if (stepSim(st, 'clear') && stepSim(st, 'implement-spec')) consider(st, firstAction, true, priority);
      }
      if (deps.legalActionIds(afterHack).includes('subagent')) {
        const st = clone(afterHack);
        if (stepSim(st, 'subagent') && stepSim(st, 'implement-spec')) consider(st, firstAction, true, priority);
      }
      for (const forceLeadingClear of [false, true]) {
        const st = clone(afterHack);
        if (forceLeadingClear) {
          if (!(st.contextK > 0 || st.mission?.implementDirtyInWindow || st.mission?.windowCompacted)) continue;
          if (!stepSim(st, 'clear')) continue;
        }
        let ok = true;
        for (let guard = 0; guard < 12 && !isFinishedAndAlive(st); guard += 1) {
          const mm = st.mission;
          const needClear = Boolean(
            mm
            && (mm.implementDirtyInWindow || st.contextK + deps.tokenCost(st, 'implement') > ZONE_THRESHOLDS.RISK_MAX),
          );
          if (needClear) {
            if (!stepSim(st, 'clear')) { ok = false; break; }
          } else if (!stepSim(st, 'implement')) {
            ok = false;
            break;
          }
        }
        if (ok) consider(st, firstAction, false, priority);
      }
    };

    const isRescueHack = (st) => {
      const h = deps.getAvailableDenisHack(st);
      return Boolean(h && (h.id === 'hack_ts_ignore' || h.id === 'hack_force_push'));
    };

    if (isRescueHack(root)) {
      const st = clone(root);
      if (stepSim(st, 'denis_hack')) {
        tryCleanFinish(st, 'denis_hack', 0);
      }
    }

    if (root.contextK > 0 || root.mission?.implementDirtyInWindow || root.mission?.windowCompacted) {
      const st = clone(root);
      if (stepSim(st, 'clear') && isRescueHack(st) && stepSim(st, 'denis_hack')) {
        tryCleanFinish(st, 'clear', 1);
      }
    }

    if (deps.legalActionIds(root).includes('subagent')) {
      const st = clone(root);
      if (stepSim(st, 'subagent') && isRescueHack(st) && stepSim(st, 'denis_hack')) {
        tryCleanFinish(st, 'subagent', 2);
      }
    }

    return best;
  }

  // Minimum remaining build time. Count mandatory rework, never assume a random bounce.
  // Pending review still owns its ticket until finishPendingBuild runs.
  function buildDeadline(S, choice = S.mission?.pendingReviewChoice) {
    const m = S.mission;
    if (!m || m.release?.candidate || m.retroWindow || S.boss?.active || (S.run?.active && S.run.phase !== 'stage')) return null;
    if (!choice && (!m.multiTicket || !m.ticketsDone || deps.hasBlockingOpenWork(S))) return null;
    const policy = getModePolicy(S);
    const fix = choice ? (choice.fixHours ?? 1) : 0;
    const intermediate = choice && (choice.sourceMeta?.multiTicketTicketOnly
      || (m.multiTicket && m.ticketsRemaining > 1 && choice.sourceAction !== 'implement-spec'));
    const remaining = choice ? (intermediate ? Math.max(1, m.ticketsRemaining - 1) : 0) : m.ticketsRemaining;
    const left = S.hoursLeft - fix;
    const dirty = !manualBuild(S) && Boolean(intermediate || m.implementDirtyInWindow);
    const clearH = deps.hourCost(S, 'clear');
    const needsClear = remaining > 0 && (dirty || S.contextK + deps.tokenCost(S, 'implement') > ZONE_THRESHOLDS.RISK_MAX);
    const clears = m.graph
      ? Number(S.contextK + remaining * deps.tokenCost(S, 'implement') > ZONE_THRESHOLDS.RISK_MAX)
      : (manualBuild(S) ? 0 : Math.max(0, remaining - 1)) + Number(needsClear);
    const mismatch = !choice && policy.independentGlossaryCheck && m.glossaryWordingReadyForProof
      && ambiguousCoupon(S) ? GLOSSARY_FIX_HOURS : 0;
    const repeatClear = (deps.hasChip(S, 'iron_lint') || Boolean(m.clearTax)) ? 2 : 1;
    let serial = (m.graph ? remaining
      : remaining * deps.hourCost(S, 'implement')) + mismatch
      + (clears ? clearH + (clears - 1) * repeatClear : 0);
    const known = deps.knownSkills(m.num || 1, S);
    const dailyMod = S.daily?.active && S.daily.modifier ? S.daily.modifier.id : null;
    const compactMinK = typeof deps.getCompactMinK === 'function' ? deps.getCompactMinK(S) : 75;
    const compactIsClean = Boolean(deps.hasOpenWork(S) && S.contextK >= compactMinK);
    const compactImmediateHp = compactIsClean ? 0 : 8;
    const compactCloseHp = (deps.hasChip(S, 'smart_compact') || deps.hasChip(S, 'iron_lint')) ? 0 : 4;
    const canUseCompact = Boolean(
      known.has('compact')
      && dailyMod !== 'no_compact'
      && (!policy.hasRepoHealth || S.repoHealth > compactImmediateHp + compactCloseHp),
    );
    const compactH = canUseCompact ? deps.hourCost(S, 'compact') : Infinity;
    const afterCompactK = canUseCompact ? deps.getCompactAfterK(S) : Infinity;
    if (!dirty && needsClear && canUseCompact && compactIsClean && compactH < clearH) {
      const fitsSerialCompact = m.graph
        ? (afterCompactK + remaining * deps.tokenCost({ ...S, contextK: afterCompactK }, 'implement') <= ZONE_THRESHOLDS.RISK_MAX)
        : (afterCompactK + deps.tokenCost({ ...S, contextK: afterCompactK }, 'implement') <= ZONE_THRESHOLDS.RISK_MAX);
      if (fitsSerialCompact) {
        serial -= (clearH - compactH);
      }
    }
    const canFan = remaining > 0 && m.ticketsDone && known.has('implement-spec')
      && !(policy.focusedTable && remaining === 1)
      && dailyMod !== 'single_implement';
    let fan = Infinity;
    let fanFirst = 'implement-spec';
    const fitsFan = (k) => k + deps.tokenCost({ ...S, contextK: k }, 'implement-spec') <= ZONE_THRESHOLDS.RISK_MAX;
    if (canFan) {
      const fanCost = deps.hourCost(S, 'implement-spec');
      const conflict = policy.focusedTable && !choice && !m.reviewBouncedOnce
        && deps.getD4CompromiseFactors(S).length && !deps.hasContractReview(S);
      const fanRework = conflict ? deps.integrationFix(m, deps.getSynergyUsesLeft(S, 'spec_fanout') > 0) : 0;
      fan = fanCost + mismatch + fanRework;
      if (!fitsFan(S.contextK)) {
        fanFirst = 'clear';
        fan = clearH + Math.max(1, fanCost + mismatch + fanRework);
        if (canUseCompact && fitsFan(afterCompactK) && (compactIsClean || fan > left)) {
          const smartCompactReady = deps.hasChip(S, 'smart_compact') && deps.getSynergyUsesLeft(S, 'smart_compact') > 0;
          const compactConflict = policy.focusedTable && !choice && !m.reviewBouncedOnce
            && (conflict || !smartCompactReady)
            && !deps.hasContractReview(S);
          const compactFanRework = compactConflict ? deps.integrationFix(m, deps.getSynergyUsesLeft(S, 'spec_fanout') > 0) : 0;
          const compactFan = compactH + Math.max(1, fanCost + mismatch + compactFanRework);
          if (compactFan < fan) {
            fanFirst = 'compact';
            fan = compactFan;
          }
        }
      }
      if (known.has('subagent') && dailyMod !== 'no_subagent') {
        const noise = policy.projectHistory ? 0 : Math.max(0, ...S.stack.filter((b) => b.noise && !b.jargon && b.tokensK >= 18).map((b) => b.tokensK));
        const subH = deps.hourCost(S, 'subagent');
        const after = S.contextK - noise + deps.tokenCost(S, 'subagent');
        const checked = subH + Math.max(1, fanCost + mismatch);
        if ((noise || (conflict && deps.canNightSubagentPrecheck(S))) && fitsFan(after) && checked < fan) {
          fanFirst = 'subagent';
          fan = checked;
        }
      }
    }
    const immediateZeroHourFinish = !choice && remaining > 0 && canFan
      && fanFirst === 'implement-spec' && fan === 0;
    const cleanRequiredHours = fix + (remaining ? (immediateZeroHourFinish ? 0 : Math.max(1, Math.min(serial, fan))) : 0);

    let requiredHours = cleanRequiredHours;
    let rescueAction = null;

    if (policy.hasDenisShortcuts && !S._deadlineSimulating && remaining > 0 && cleanRequiredHours > S.hoursLeft && left >= 1) {
      const rescue = simulateDenisRescue(S, choice);
      if (rescue && rescue.requiredHours <= S.hoursLeft) {
        requiredHours = rescue.requiredHours;
        rescueAction = choice ? null : rescue.firstAction;
        if (rescue.firstAction) {
          if (rescue.usedFan) {
            fanFirst = rescue.firstAction;
          } else {
            serial = Math.min(serial, Math.max(0, rescue.requiredHours - fix));
          }
        }
      }
    }

    const fatal = requiredHours > S.hoursLeft;
    const cleanFatal = cleanRequiredHours > S.hoursLeft;
    return {
      requiredHours,
      cleanRequiredHours,
      remainingHours: S.hoursLeft,
      fatal,
      cleanFatal,
      needsClear,
      hoursAfterFix: Math.max(0, left),
      serial,
      fanoutOnly: !fatal && left < serial,
      fanFirst,
      rescueAction,
    };
  }

  function analyzeReviewFixDeadline(S, choice) {
    return buildDeadline(S, choice) || { fatal: false, fanoutOnly: false, hoursAfterFix: S.hoursLeft };
  }

  function isReviewFixFatal(S, choice = null) {
    return Boolean((choice || S.mission?.pendingReviewChoice) && analyzeReviewFixDeadline(S, choice || S.mission.pendingReviewChoice).fatal);
  }

  function wouldClearPenalizeNow(S) {
    if (!S || !S.mission || S.mission.retroWindow || S.boss?.active) return false;
    if (S.mission.release && S.contextK) return false;
    if (S.mission.billing?.map) return false;
    if (deps.needsWayfinderClear(S)) return false;
    return !deps.isReadyForClear(S);
  }

  function evaluateMovePenalty(S, actId) {
    if (!S || !actId || S._hintSimulating || (S.run && S.run.active && S.run.phase !== 'stage')) {
      return { hardPenalty: false, hpLoss: 0, sStripped: false, fatal: false };
    }
    if (S.boss && S.boss.active) {
      const sim = clone(S);
      sim._forecastNoRng = true;
      sim._hintSimulating = true;
      const beforeBad = Number(S.badMoves || 0);
      const beforeHp = Number(S.boss.playerHp ?? 100);
      const beforeFeintHits = Number(S.boss.feintHitsTaken || 0);
      const beforeVibe = Boolean(S.boss.vibecodeTriggered);
      deps.applyAction(sim, { id: actId });
      const notOk = sim.ok === false;
      const bad = Number(sim.badMoves || 0) > beforeBad;
      const feintHit = Number(sim.boss?.feintHitsTaken || 0) > beforeFeintHits;
      const vibeHit = !beforeVibe && Boolean(sim.boss?.vibecodeTriggered);
      const fatal = deps.status(sim) === 'lost';
      const afterHp = Number(sim.boss?.playerHp ?? beforeHp);
      const hpLoss = Math.max(0, beforeHp - afterHp);
      const sStripped = Boolean(bad || feintHit || vibeHit || (beforeHp >= 85 && afterHp < 85));
      return {
        hardPenalty: Boolean(notOk || bad || feintHit || vibeHit || fatal),
        hpLoss,
        sStripped,
        fatal,
        feintHit,
      };
    }
    if (actId === 'clear' && wouldClearPenalizeNow(S)) {
      return { hardPenalty: true, hpLoss: 10, sStripped: true, fatal: false };
    }
    const sim = clone(S);
    sim._forecastNoRng = true;
    sim._hintSimulating = true;
    const beforeBad = Number(S.badMoves || 0);
    const beforeTorn = Number((S.trail && S.trail.tornadoHits) || 0);
    const beforeHp = Number(S.repoHealth ?? 100);
    const beforeHacks = Number((S.trail && S.trail.denisHacksUsed) || 0);
    const target = typeof deps.defaultTarget === 'function' ? deps.defaultTarget(sim, actId) : undefined;
    deps.applyAction(sim, target !== undefined ? { id: actId, target } : { id: actId });
    const policy = getModePolicy(S);
    const notOk = sim.ok === false;
    const bad = Number(sim.badMoves || 0) > beforeBad;
    const tornado = Number((sim.trail && sim.trail.tornadoHits) || 0) > beforeTorn || sim.lastNotice === 'tacticalTornado';
    const compactEarly = sim.lastNotice === 'compactEarly';
    const fatal = deps.status(sim) === 'lost' || Boolean(buildDeadline(sim)?.fatal);
    const hpLoss = policy.hasRepoHealth ? Math.max(0, beforeHp - Number(sim.repoHealth ?? beforeHp)) : 0;
    const hackUsed = Number((sim.trail && sim.trail.denisHacksUsed) || 0) > beforeHacks;
    const sStripped = Boolean(
      policy.hasRankAndScore
      && (bad || tornado || hackUsed || (beforeHp >= 85 && Number(sim.repoHealth ?? beforeHp) < 85)),
    );
    return {
      hardPenalty: Boolean(notOk || bad || tornado || compactEarly || fatal),
      hpLoss,
      sStripped,
      fatal,
      hackUsed,
    };
  }

  function recommendAction(S, legal) {
    const legalList = Array.isArray(legal) ? legal : deps.legalActionIds(S);
    const legalIds = legalList.map((a) => (typeof a === 'string' ? a : a?.id)).filter(Boolean);
    const observation = deps.observe(S);
    if (observation.buildDeadline?.fatal && (!S.mission.pendingReviewChoice || !observation.policy.allowReviewPush)) return null;
    if (observation.buildDeadline?.rescueAction && legalIds.includes(observation.buildDeadline.rescueAction)) {
      return observation.buildDeadline.rescueAction;
    }
    const picked = chooseOptimalAction(observation, legalList, { mode: 'optimal' });
    if (!picked || S._hintSimulating || (S.run && S.run.active && S.run.phase !== 'stage')) {
      return picked;
    }

    const pickedEval = evaluateMovePenalty(S, picked);
    if (S.boss && S.boss.active) {
      if (!pickedEval.hardPenalty && pickedEval.hpLoss === 0) return picked;
      const bossSafePool = [];
      for (const id of legalIds) {
        if (id === picked) continue;
        const ev = evaluateMovePenalty(S, id);
        if (!ev.hardPenalty) bossSafePool.push({ id, ev });
      }
      if (!pickedEval.hardPenalty) {
        const strictlyBetterHp = bossSafePool.filter((x) => x.ev.hpLoss < pickedEval.hpLoss && !x.ev.sStripped);
        if (strictlyBetterHp.length === 0) return picked;
        const ids = strictlyBetterHp.map((x) => x.id);
        const alt = chooseOptimalAction(observation, ids, { mode: 'optimal' });
        return (alt && ids.includes(alt)) ? alt : ids[0];
      }
      if (bossSafePool.length > 0) {
        const zeroHpClean = bossSafePool.filter((x) => x.ev.hpLoss === 0 && !x.ev.sStripped).map((x) => x.id);
        const zeroHp = bossSafePool.filter((x) => x.ev.hpLoss === 0).map((x) => x.id);
        const clean = bossSafePool.filter((x) => !x.ev.sStripped).map((x) => x.id);
        const candidates = zeroHpClean.length > 0
          ? zeroHpClean
          : (zeroHp.length > 0 ? zeroHp : (clean.length > 0 ? clean : bossSafePool.map((x) => x.id)));
        const alt = chooseOptimalAction(observation, candidates, { mode: 'optimal' });
        if (alt && candidates.includes(alt)) return alt;
        return candidates[0];
      }
      return picked;
    }

    if (!pickedEval.hardPenalty) return picked;

    // Generalized safety check: reject ANY penalizing recommendation (!sim.ok, compactEarly,
    // tacticalTornado, badMoves/HP/S-rank strip, or instant loss) whenever a non-penalizing legal move exists.
    const safePool = [];
    let allFatal = Boolean(pickedEval.fatal);
    for (const id of legalIds) {
      if (id === picked) continue;
      if (S.daily && S.daily.active && id === 'denis_hack') continue;
      const ev = evaluateMovePenalty(S, id);
      if (!ev.fatal) allFatal = false;
      if (!ev.hardPenalty) {
        safePool.push({ id, ev });
      }
    }
    if (safePool.length > 0) {
      const preferredNonIdle = safePool
        .filter((x) => x.id !== 'wait' && x.id !== 'denis_hack' && !x.ev.sStripped)
        .map((x) => x.id);
      const secondary = safePool
        .filter((x) => x.id !== 'wait' && x.id !== 'denis_hack')
        .map((x) => x.id);
      const fallback = safePool.map((x) => x.id);
      const candidates = preferredNonIdle.length > 0
        ? preferredNonIdle
        : (secondary.length > 0 ? secondary : fallback);
      const alt = chooseOptimalAction(observation, candidates, { mode: 'optimal' });
      if (alt && candidates.includes(alt)) return alt;
      return candidates[0];
    }
    if (S.daily && S.daily.active && allFatal) {
      return null;
    }
    return picked;
  }

  function requestHint(S, locale = DEFAULT_LOCALE, opts = {}) {
    const loc = ensureLocale(locale);
    const legal = deps.legalActionIds(S);
    const actionId = (opts && typeof opts.actionId === 'string' && legal.includes(opts.actionId))
      ? opts.actionId
      : recommendAction(S, legal);
    if (S.boss && S.boss.active) {
      const rawAtk = S.boss.currentAttack || BOSS_ATTACKS.find((a) => a.id === S.boss.currentAttackId) || BOSS_ATTACKS[0];
      const atk = localizeBossAttack(rawAtk, loc, { hideSpoilerBadges: false });
      const isSuper = actionId === 'boss_super';
      const isEx = actionId === 'boss_ex';
      const isGuard = actionId === 'boss_guard';
      const isFeint = Boolean(atk && atk.isFeint);
      const isFeintSurge = S.boss.pattern === 'feint_surge';
      const requestedLevel = opts && opts.level === 1 ? 1 : 2;
      const isHardMode = S.boss.combatHardMode !== undefined
        ? Boolean(S.boss.combatHardMode)
        : Boolean(S.settings && S.settings.hideBadgesFromAct1);

      if (requestedLevel === 1) {
        if (opts && opts.allowHijack && S.boss.whisperHijackPending && !S.boss.whisperHijackUsed && isFeint) {
          // One-time Boss Phase 2 Bot Whisper hijack on Feint ONLY while Feint is active (never increments directHintsUsed)
          S.boss.whisperHijackUsed = true;
          S.boss.whisperHijackPending = false;
          return {
            level: 2,
            actionId: 'boss_guard',
            speaker: 'matt',
            emotion: 'boss',
            isHijack: true,
            canRevealDirect: false,
            checkShiftBlocked: false,
            blocked: false,
            bark: i18nT(loc, 'boss_whisper_hijack_bark'),
            text: i18nT(loc, 'boss_whisper_hijack_text'),
          };
        }
        if (opts && opts.record && S) {
          S.symptomHintsUsed = (Number(S.symptomHintsUsed) || 0) + 1;
          if (S.mission) {
            S.mission.symptomHintsUsed = (Number(S.mission.symptomHintsUsed) || 0) + 1;
          }
        }
        const l1Key = isSuper
          ? 'boss_hint_l1_super'
          : isEx
            ? 'boss_hint_l1_ex'
            : isGuard
              ? (isFeint ? 'boss_hint_l1_feint' : 'boss_hint_l1_cd_trap')
              : 'boss_hint_l1_counter';
        return {
          level: 1,
          actionId: null,
          canRevealDirect: true,
          checkShiftBlocked: false,
          blocked: false,
          speaker: 'bot',
          emotion: 'focus',
          bark: i18nT(loc, 'boss_hint_bark'),
          text: i18nT(loc, l1Key),
        };
      }

      if (opts && opts.record && S) {
        S.directHintsUsed = (Number(S.directHintsUsed) || 0) + 1;
        if (S.mission) {
          S.mission.directHintsUsed = (Number(S.mission.directHintsUsed) || 0) + 1;
        }
      }

      const guardDmg = isHardMode
        ? (BOSS_MOVES.boss_guard.guardDmgHardcore || 10)
        : (BOSS_MOVES.boss_guard.guardDmg || 8);
      return {
        level: 2,
        actionId,
        canRevealDirect: false,
        checkShiftBlocked: false,
        blocked: false,
        speaker: 'bot',
        emotion: 'focus',
        bark: i18nT(loc, 'boss_hint_bark'),
        text: isSuper
          ? i18nT(loc, isFeintSurge ? 'boss_hint_super_feint_surge' : 'boss_hint_super', {
              dmg: BOSS_MOVES.boss_super.superDmg,
              heal: BOSS_MOVES.boss_super.superHeal || 10,
            })
          : isEx
            ? i18nT(loc, 'boss_hint_ex', {
                dmg: BOSS_MOVES.boss_ex.exDmg || 20,
              })
            : isGuard
              ? (isFeint
                ? i18nT(loc, 'boss_hint_feint', { attackName: atk.name })
                : i18nT(loc, 'boss_hint_cd_trap', {
                    dmg: guardDmg,
                    superGain: BOSS_MOVES.boss_guard.guardSuperGain,
                  }))
              : i18nT(loc, 'boss_hint_counter', { attackName: atk.name, counterLabel: atk.counterLabel }),
      };
    }

    const requestedLevel = opts && opts.level === 1 ? 1 : 2;
    const checkShift = isCheckShiftStage(S);

    const deadline = buildDeadline(S);
    if (deadline?.fatal && (!S.mission.pendingReviewChoice || !getModePolicy(S).allowReviewPush)
      && !(checkShift && requestedLevel === 2)) {
      const { requiredHours, remainingHours } = deadline;
      return {
        level: requestedLevel,
        actionId: null,
        requiredHours,
        remainingHours,
        deadline: true,
        canRevealDirect: false,
        checkShiftBlocked: false,
        blocked: true,
        speaker: 'matt',
        emotion: 'skeptic',
        bark: i18nT(loc, 'deadlineBark'),
        text: i18nT(loc, isCampaignRetroMode(S) ? 'deadlineHint' : 'deadlineRunHint', { need: requiredHours, left: remainingHours, n: S.mission.num }),
      };
    }

    if (S.daily && S.daily.active && !actionId && !S.mission?.retroWindow && !S.mission?.pendingReviewChoice) {
      return {
        level: requestedLevel,
        actionId: null,
        remainingHours: S.hoursLeft,
        deadline: true,
        canRevealDirect: false,
        checkShiftBlocked: false,
        blocked: true,
        speaker: 'matt',
        emotion: 'skeptic',
        bark: i18nT(loc, 'deadlineBark'),
        text: i18nT(loc, 'deadlineDailyUnrecoverableHint', { left: S.hoursLeft }),
      };
    }

    if (requestedLevel === 1) {
      if (opts && opts.record && S) {
        S.symptomHintsUsed = (Number(S.symptomHintsUsed) || 0) + 1;
        if (S.mission) {
          S.mission.symptomHintsUsed = (Number(S.mission.symptomHintsUsed) || 0) + 1;
        }
      }
      const l1Key = S.project && actionId === 'diagnose' ? 'raceWarning' : isAnalytics(S) && actionId === 'wizard' ? 'wizardPrivate' : actionId === 'clear' && S.mission.implementDirtyInWindow ? 'dirtyCue' : (actionId === 'grill-me' && S.mission && S.mission.offRepo)
        ? 'hint_l1_grill-me_off_repo'
        : (actionId === 'grill-me' && S.mission && !S.mission.offRepo)
          ? 'hint_l1_grill-me_tight'
          : (actionId === 'handoff' && S.mission && deps.isReadyForHandoffExternal(S.mission))
            ? 'hint_l1_handoff_external'
            : (actionId === 'glossary_precise')
              ? 'hint_l1_glossary_precise'
              : (actionId === 'retro-b' || actionId === 'retro-c')
                ? 'hint_l1_retro-a'
                : (actionId && actionId.startsWith('choose_node_'))
                  ? 'hint_l1_choose_node_0'
                  : (actionId && actionId.startsWith('wayfinder_pick_'))
                    ? 'hint_l1_wayfinder_pick'
                    : `hint_l1_${actionId}`;
      const receiptL1Key = isReceipt(S)
        ? ((actionId === 'subagent' || actionId === 'research') && !S.mission.ticketsDone
          ? 'archiveSymptom'
          : (S.mission.ticketsDone && (actionId === 'implement-spec' || actionId === 'subagent')
            ? 'amountSymptom'
            : null))
        : null;
      const l1Entry = getLocaleEntry(
        loc,
        receiptL1Key
          || (getModePolicy(S).projectHistory && actionId === 'subagent' ? 'projectQuestion' : l1Key),
      );
      const text = typeof l1Entry === 'string' ? l1Entry : i18nT(loc, 'hint_l1_default');
      return {
        level: 1,
        actionId: null,
        canRevealDirect: !checkShift,
        checkShiftBlocked: false,
        blocked: false,
        speaker: 'matt',
        emotion: 'explain',
        bark: i18nT(loc, 'hint_l1_bark'),
        text,
      };
    }

    if (checkShift) {
      return {
        level: 1,
        actionId: null,
        canRevealDirect: false,
        checkShiftBlocked: true,
        blocked: true,
        speaker: 'matt',
        emotion: 'focus',
        bark: i18nT(loc, 'hint_check_shift_bark'),
        text: i18nT(loc, 'hint_check_shift_blocked'),
      };
    }

    if (opts && opts.record && S) {
      S.directHintsUsed = (Number(S.directHintsUsed) || 0) + 1;
      S.directHintActiveThisTurn = true;
      if (S.mission) {
        S.mission.directHintsUsed = (Number(S.mission.directHintsUsed) || 0) + 1;
      }
    }

    const hintKey = S.project && actionId === 'diagnose'
      ? 'raceHint'
      : (S.mission.billing && actionId === 'wayfinder')
        ? 'billWayfinderHint'
      : (S.mission.billing && S.mission.wayfound && actionId === 'to-spec')
        ? 'billHint'
        : isAnalytics(S) && actionId === 'wizard'
          ? 'wizardHint'
          : isCart(S) && actionId === 'handoff'
            ? 'hint_handoff_32'
            : actionId === 'clear' && S.mission.implementDirtyInWindow
              ? (manualBuild(S) ? 'manualClearHint' : 'dirtyDirect')
              : (actionId === 'grill-me' && S.mission && S.mission.offRepo)
                ? 'hint_grill-me_off_repo'
                : (actionId === 'grill-me' && S.mission && !S.mission.offRepo)
                  ? 'hint_grill-me_tight'
                  : (actionId === 'handoff' && S.mission && deps.isReadyForHandoffExternal(S.mission))
                    ? 'hint_handoff_external'
                    : (actionId === 'handoff' && getModePolicy(S).focusedTable && deps.getHandoffCapK(S) <= 32)
                      ? 'hint_handoff_32'
                      : (actionId === 'glossary_precise')
                        ? 'hint_glossary_precise'
                        : (actionId === 'retro-b' || actionId === 'retro-c')
                          ? 'hint_retro-a'
                          : (actionId && actionId.startsWith('choose_node_'))
                            ? 'hint_choose_node_0'
                            : (actionId && actionId.startsWith('wayfinder_pick_'))
                              ? 'hint_wayfinder_pick'
                              : `hint_${actionId}`;
    const resolvedKey = (getModePolicy(S).projectHistory && actionId === 'subagent')
      ? (deps.canNightSubagentPrecheck(S) ? 'hint_subagent_contracts' : 'projectWhen')
      : hintKey;
    const reasonEntry = getLocaleEntry(loc, resolvedKey);
    const text = typeof reasonEntry === 'string' ? reasonEntry : i18nT(loc, 'hint_default');
    return {
      level: 2,
      actionId,
      ...(actionId && getModePolicy(S).projectHistory && { forecast: deps.campaignForecast(S, actionId) }),
      canRevealDirect: false,
      checkShiftBlocked: false,
      blocked: false,
      speaker: 'matt',
      emotion: 'explain',
      bark: i18nT(loc, 'hint_matt_bark'),
      text,
    };
  }

  return {
    simulateDenisRescue,
    buildDeadline,
    analyzeReviewFixDeadline,
    isReviewFixFatal,
    wouldClearPenalizeNow,
    recommendAction,
    isCheckShiftStage,
    requestHint,
  };
}
