// Pure unified solver for «Скилл-Гриль» (Skill Grill).
// Operates strictly on public observations from observe(S) and the legal action list (R10).
// Shared by in-game recommendAction(S, legal) (L2 hints) and agents/policy.mjs (optimal + CI policies).

import { MODE_POLICIES, ZONE_THRESHOLDS, getModePolicy } from './domain-core.js';

export const CURSED_RETRO_SET = new Set([
  'yolo_deploy',
  'monorepo_steroids',
  'async_senior',
  'iron_lint',
  'hotfix_gremlin',
  'blitz_grill',
  'glass_cannon_tdd',
]);

const RISK_MAX = ZONE_THRESHOLDS.RISK_MAX;

function getObsPolicy(O) {
  if (O && O.policy && typeof O.policy === 'object') return O.policy;
  if (O && (O.runActive || O.dailyActive || O.boss)) return MODE_POLICIES.roguelite_v1;
  return getModePolicy(O);
}

function normalizeLegal(legal) {
  if (!Array.isArray(legal)) return [];
  return legal.map((a) => (typeof a === 'string' ? a : a?.id)).filter(Boolean);
}

const has = (legalIds, id) => legalIds.includes(id);

function pickSafe(legalIds, id, allowHack = false) {
  if (id && has(legalIds, id) && (allowHack || id !== 'denis_hack')) return id;
  if (!allowHack) {
    const nonHack = legalIds.find((x) => x !== 'denis_hack');
    if (nonHack) return nonHack;
  }
  return legalIds[0] || id;
}

function metaOf(O, id) {
  return (O && O.legalMeta && O.legalMeta[id]) || {
    hourCost: 1,
    tokenCost: 0,
    reviewRisk: 0,
    fixHours: 0,
    pushDamage: 0,
  };
}

function hasChip(O, id) {
  return Boolean(O && Array.isArray(O.retroChips) && O.retroChips.includes(id));
}

function hasOpenWork(O) {
  if (O.jargonFog && !O.jargonCleared) return true;
  if (O.backlogChaos && !O.triaged) return true;
  if (O.bugActive && !O.bugFixed) return true;
  if (O.externalUnknown && !O.researched) return true;
  if (O.stakeholderBlocked && !O.questionnaireDone) return true;
  if (O.epicScale && !O.wayfound) return true;
  if (!O.grilled) return true;
  if (O.uiFog && !O.prototypeReturned) return true;
  if (O.handoffExternal && !O.handoffExternalDone) return true;
  if (O.multiTicket && !O.ticketsDone) return true;
  if (O.humanWall && !O.wizardDone) return true;
  return false;
}

function estimateRemainingHours(O) {
  let h = 0;
  if (!O.configured && (O.multiTicket || O.backlogChaos || O.epicScale)) h += 1;
  if (O.jargonFog && !O.jargonCleared) h += 1;
  if (O.backlogChaos && !O.triaged) h += 1;
  if (O.bugActive && !O.bugFixed) h += O.twoStepDiagnose ? (O.diagnoseRedTestReady ? 1 : 2) : 2;
  if (O.externalUnknown && !O.researched) h += hasChip(O, 'async_senior') ? 0 : 1;
  if (O.stakeholderBlocked && !O.questionnaireDone) h += 1;
  if (O.epicScale && !O.wayfound) {
    const rem = Math.max(1, (O.wayfinderTotal || 3) - (O.wayfinderResolved || 0));
    h += (O.wayfinderCharted ? rem * 2 - 1 : rem * 2);
  }
  if (O.uiFog && !O.prototyped) h += (O.handoffReady ? 2 : (hasChip(O, 'handoff_relay') ? 2 : 3));
  else if (O.uiFog && !O.prototypeReturned) h += hasChip(O, 'handoff_relay') ? 0 : 1;
  if (O.handoffExternal && !O.handoffExternalDone) h += hasChip(O, 'handoff_relay') ? 0 : 1;
  if (!O.grilled || (O.archSurveyed && !O.archPlanned)) h += (O.offRepo || O.personaId === 'matt' || hasChip(O, 'blitz_grill')) ? 1 : 2;
  if (O.multiTicket && !O.specDone) h += hasChip(O, 'blitz_grill') ? 0 : 1;
  if (O.multiTicket && !O.ticketsDone) h += 1;
  if (O.humanWall && !O.wizardDone) h += hasChip(O, 'auto_wizard') ? 0 : 1;
  if (!O.bugOnly && !O.offRepo) {
    if (O.multiTicket) {
      const fanUnlocked = !(O.policy && !O.policy.hasRepoHealth && (O.levelNum || 1) < 9);
      h += (O.dailyModifierId === 'single_implement' || !fanUnlocked ? 3 : 1);
    } else {
      h += 1;
    }
  }
  return h;
}

export function inferBossCounterFromObservation(O) {
  const b = O && O.boss;
  const atk = b && b.currentAttack;
  if (!atk) return { counterId: 'boss_guard', isFeint: false };
  const cueText = `${atk.name || ''} ${atk.badge || ''} ${atk.telegraph || ''}`.toLowerCase();
  const id = atk.id || '';

  // Detect feint purely from public HUD telegraph/badge/name cues (no private isFeint/counterId fields!)
  if (
    id === 'feint_bait'
    || /fakeout|feint|bait|diff is empty|greedy swing|greedy counter/.test(cueText)
  ) {
    return { counterId: 'boss_guard', isFeint: true };
  }
  if (
    id === 'vibe_flood'
    || id === 'zombie_thread'
    || /slop cannon|session overheat|zombie thread|context overflow|whole week in one chat|same bloated morning chat/.test(cueText)
  ) {
    return { counterId: 'boss_clear', isFeint: false };
  }
  if (
    id === 'jargon_storm'
    || id === 'acronym_blizzard'
    || /jargon squall|monad|acronym blizzard|buzzword fog|cqrs/.test(cueText)
  ) {
    return { counterId: 'boss_wait_what', isFeint: false };
  }
  if (
    id === 'denis_ambush'
    || id === 'scope_creep'
    || /denis ambush|blind 1,200-line pr|last-minute feature dump|3 features before demo|without asking|zero questions asked/.test(cueText)
  ) {
    return { counterId: 'boss_grill', isFeint: false };
  }
  if (
    id === 'log_avalanche'
    || id === 'trace_deluge'
    || /log avalanche|main-thread flood|stacktrace deluge|noisy ci dump|crash logs|ci traces/.test(cueText)
  ) {
    return { counterId: 'boss_subagent', isFeint: false };
  }
  if (
    id === 'oauth_curse'
    || id === 'ci_secrets_wall'
    || /oauth|captcha|secrets wall|github secrets|2fa|hand it to a human/.test(cueText)
  ) {
    return { counterId: 'boss_wizard', isFeint: false };
  }
  return { counterId: 'boss_guard', isFeint: false };
}

export function chooseBossOptimalAction(O, legal) {
  const legalIds = normalizeLegal(legal);
  const b = O && O.boss;
  if (!b) return legalIds[0] || 'boss_guard';
  const atk = b.currentAttack;
  const inferred = inferBossCounterFromObservation(O);
  if (has(legalIds, 'boss_super') && b.superCharge >= 100) {
    const lethal = b.bossHp <= 50;
    const cdTrap = Boolean(atk && !has(legalIds, inferred.counterId));
    const cdExhausted = (b.cdConflictsDone || 0) >= (b.cdMax || 2);
    const lowHp = b.playerHp <= 70;
    if (lethal || cdTrap || (b.phase >= 2 && atk && !inferred.isFeint && (cdExhausted || lowHp))) {
      return 'boss_super';
    }
  }
  if (atk && has(legalIds, inferred.counterId)) return inferred.counterId;
  if (has(legalIds, 'boss_super') && b.superCharge >= 100) return 'boss_super';
  if (has(legalIds, 'boss_guard')) return 'boss_guard';
  return legalIds[0] || 'boss_guard';
}

export function chooseOptimalAction(O, legal, opts = {}) {
  const legalIds = normalizeLegal(legal);
  if (!legalIds.length) return null;

  const policy = getObsPolicy(O);
  const mode = opts.mode || 'optimal'; // 'optimal' | 'cautious' | 'risky' | 'realistic'
  const allowHack = mode === 'risky';
  const d1Force = opts.d1Force || null; // 'grill' | 'grill-me'
  const d3Force = opts.d3Force || null; // 'arch' | 'skip'
  const d4Force = opts.d4Force || null; // 'implement' | 'implement-spec'
  const pick = (id) => pickSafe(legalIds, id, allowHack);

  // Secret Boss Arena (Dark Matt · The Rulemaker)
  if (O && O.boss) {
    return chooseBossOptimalAction(O, legalIds);
  }

  // Free Run map fork
  if (O.runActive && O.runPhase === 'map') {
    if (opts.branchStrategy) {
      if (opts.branchStrategy === 'right' && has(legalIds, 'choose_node_1')) return 'choose_node_1';
      if (opts.branchStrategy === 'alternate') {
        const want = ((O.runDay || 1) % 2 === 0) ? 'choose_node_1' : 'choose_node_0';
        return pick(want);
      }
      return pick('choose_node_0');
    }
    const choices = O.runChoices || [];
    if (choices.length >= 2) {
      if (mode === 'realistic') {
        const wantIdx = ((O.runDay || 1) + (O.repoHealth || 0)) % 2;
        return pick(wantIdx === 1 ? 'choose_node_1' : 'choose_node_0');
      }
      const scoreNode = (c) => {
        if (!c) return -999;
        if (c.type === 'debt_audit') {
          if ((O.unresolvedDebt || 0) > 0 || (O.repoHealth ?? 100) <= 75) return 100;
          if ((O.overtimeDay || 0) >= 3 && (O.repoHealth ?? 100) <= 88) return 90;
          return 45;
        }
        if (c.type === 'prod_bug') {
          if ((O.overtimeDay || 0) >= 2) return 70;
          return (O.runDay === 4) ? 80 : 55;
        }
        if (c.type === 'product_feature') return (O.retroCount || 0) < 4 ? 75 : 50;
        if (c.type === 'wayfinder_epic') {
          if ((O.overtimeDay || 0) >= 3) return 20;
          return (O.retroCount || 0) < 4 ? 65 : 35;
        }
        return 30;
      };
      const s0 = scoreNode(choices[0]);
      const s1 = scoreNode(choices[1]);
      return pick(s1 > s0 ? 'choose_node_1' : 'choose_node_0');
    }
    return pick('choose_node_0');
  }

  // Free Run post-boss Overtime decision
  if (O.runActive && O.runPhase === 'overtime_choice') {
    const targetOt = Number(opts.targetOvertimeDays ?? 0);
    if ((O.overtimeDay || 0) < targetOt && has(legalIds, 'enter_overtime')) return 'enter_overtime';
    return pick('finish_run');
  }

  // Mid-stage /code-review tactical choice
  if (O.pendingReviewChoice) {
    if (has(legalIds,'limit-demo') && !has(legalIds,'review_fix')) return 'limit-demo';
    if (!policy.allowReviewPush || !has(legalIds, 'review_push')) {
      return pick('review_fix');
    }
    const needH = O.reviewFixHours ?? 1;
    const fixFatal = Boolean(O.reviewFixFatal);
    const pushDmg = O.reviewPushDamage || 0;
    const pushFatal = (O.repoHealth ?? 100) <= pushDmg;
    const realisticPushFatal = (O.repoHealth ?? 100) <= (O.reviewPushBaseDamage ?? pushDmg);
    if (mode === 'risky' && !pushFatal && (O.hoursLeft ?? 0) <= needH + 1) {
      return pick('review_push');
    }
    if (mode === 'realistic' && !realisticPushFatal) {
      const h = O.hoursLeft ?? 0;
      const pushThreshold = h >= 6 ? 75 : 55;
      if ((((O.runDay || 1) * 19 + Math.floor(O.contextK || 0) * 7 + h * 11) % 100) < pushThreshold) {
        return pick('review_push');
      }
    }
    if ((O.hoursLeft ?? 0) >= needH && has(legalIds, 'review_fix') && (!fixFatal || pushFatal)) {
      return 'review_fix';
    }
    return pick('review_push');
  }

  if (O.analytics && !O.retroWindow) {
    if (has(legalIds,'grill') && O.contextK > 90 && O.hoursLeft >= 5 && has(legalIds,'compact')) return 'compact';
    return ['questionnaire','wizard','await-reply','grill','handoff','implement'].find(id => has(legalIds,id)) || pick('clear');
  }
  if (O.release && has(legalIds,'setup')) return 'setup';
  if (has(legalIds,'begin-demo')) return 'begin-demo';
  if (O.release && O.specDone) {
    const next=['to-tickets','wizard',opts.d4Force==='implement'?'implement':'implement-spec','implement'].find(id=>has(legalIds,id));
    if (next && O.contextK+metaOf(O,next).tokenCost>100 && O.contextK>50 && O.hoursLeft>metaOf(O,next).hourCost) return pick('clear');
    return pick(next);
  }
  if (O.release && (!O.questionnaireDone || !O.researched)) {
    return ['questionnaire','research','await-reply'].find(id=>has(legalIds,id)) || pick('clear');
  }
  if (O.release && !O.specDone) {
    const next=legalIds.find(id=>id==='to-spec') || legalIds.find(id=>id.startsWith('wayfinder'));
    if (next && O.contextK+metaOf(O,next).tokenCost>100 && O.contextK>50 && has(legalIds,'clear')) return 'clear';
    return pick(next);
  }
  if (O.billing) {
    if (!O.configured && has(legalIds,'setup')) return 'setup';
    const next = legalIds.find(id => id.startsWith('wayfinder') || id === 'to-spec');
    if (next && O.contextK + metaOf(O,next).tokenCost > 100 && has(legalIds,'clear') && O.hoursLeft > 1) return 'clear';
    return pick(next);
  }
  if (has(legalIds,'await-reply')) return has(legalIds,'wizard') ? 'wizard' : 'await-reply';
  if (has(legalIds,'deliver-plan')) return 'deliver-plan';
  if (O.pendingGlossaryChoice) return pick('glossary_precise');

  if (O.pendingWayfinderChoice) {
    const pickIds = legalIds.filter((id) => id.startsWith('wayfinder_pick_'));
    if (pickIds.length > 0) return pickIds[0];
  }

  // Retro window
  if (O.retroWindow) {
    if (policy.retroMode === 'campaign_interceptors') {
      if (opts.skipRetro && has(legalIds, 'retro_skip')) return 'retro_skip';
      if (O.retroCleared) return pick(has(legalIds, 'retro-log') ? 'retro-log' : 'retro_skip');
      if (has(legalIds, 'retro-a')) return 'retro-a';
      if (has(legalIds, 'retro-b')) return 'retro-b';
      return pick(has(legalIds, 'retro_skip') ? 'retro_skip' : 'clear');
    }
    if (O.retroCleared) return pick(has(legalIds, 'retro-log') ? 'retro-log' : 'clear');
    const hp = policy.hasRepoHealth ? (O.repoHealth ?? O.stability ?? 100) : 100;
    const maxSlots = O.personaId === 'lena' ? 5 : 4;
    if ((O.retroCount || 0) >= maxSlots) {
      if (policy.hasRepoHealth && hp <= 80 && has(legalIds, 'retro-salvage-heal')) return 'retro-salvage-heal';
      if (has(legalIds, 'retro-salvage-hours')) return 'retro-salvage-hours';
    }
    if (mode === 'realistic') {
      const slots = ['retro-a', 'retro-b', 'retro-c'].filter((s) => has(legalIds, s));
      const choices = Array.isArray(O.retroChoices) ? O.retroChoices : [];
      if (slots.length > 0) {
        const pickIdx = (O.runDay || 0) % slots.length;
        const slotIdx = ['retro-a', 'retro-b', 'retro-c'].indexOf(slots[pickIdx]);
        const chosenId = choices[slotIdx];
        if (chosenId === 'iron_lint' && (O.hoursLimit || 9) <= 8 && slots.length > 1) {
          return slots[(pickIdx + 1) % slots.length];
        }
        return slots[pickIdx];
      }
      return pick('clear');
    }
    const choices = Array.isArray(O.retroChoices) ? O.retroChoices : [];
    const slots = ['retro-a', 'retro-b', 'retro-c'];
    const chipScore = (cid) => {
      if (CURSED_RETRO_SET.has(cid)) {
        if (mode === 'cautious') return -50;
        if (cid === 'yolo_deploy' && hp <= 75) return -30;
        if (cid === 'iron_lint' && O.dailyModifierId === 'single_implement' && !hasChip(O, 'quick_clear')) return -40;
        if (cid === 'iron_lint') return (O.dailyModifierId === 'strict_review' ? 50 : (mode === 'risky' ? 20 : -5));
        if (cid === 'hotfix_gremlin') return mode === 'risky' ? 35 : 5;
        if (cid === 'monorepo_steroids') return O.dailyModifierId === 'single_implement' ? -50 : (mode === 'risky' ? 40 : 12);
        if (cid === 'async_senior') return (O.dailyModifierId === 'narrow_smart' || O.dailyModifierId === 'no_subagent' ? -30 : 10);
        if (cid === 'blitz_grill') return (O.dailyModifierId === 'narrow_smart' || O.dailyModifierId === 'friday_95k' ? -25 : (mode === 'risky' ? 35 : 14));
        if (cid === 'glass_cannon_tdd') return (O.dailyModifierId === 'strict_review' ? -30 : (mode === 'risky' ? 28 : 16));
        return 0;
      }
      const weights = {
        quick_clear: O.dailyModifierId === 'clear_tax' ? 56 : 48,
        subagent_pool: O.dailyModifierId === 'heavy_logs' ? 58 : 46,
        double_review: 44,
        spec_fanout: 42,
        clean_pr: 40,
        prompt_cache: 39,
        deep_modules: 38,
        tdd_seams: 36,
        handoff_relay: 35,
        smart_compact: (O.dailyModifierId === 'no_subagent' || O.dailyModifierId === 'clear_tax') ? 45 : 34,
        auto_wizard: 30,
        fresh_glossary: 28,
      };
      return weights[cid] ?? 20;
    };
    let bestIdx = -1;
    let bestVal = -999;
    for (let i = 0; i < choices.length && i < slots.length; i++) {
      if (!has(legalIds, slots[i])) continue;
      const val = chipScore(choices[i]);
      if (val > bestVal) {
        bestVal = val;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) return slots[bestIdx];
    return pick('clear');
  }

  const contextK = O.contextK ?? O.tokens ?? 0;
  const smartMax = O.smartZoneLimit ?? 100;
  const hrsLeft = O.hoursLeft ?? O.turnsLeft ?? 0;
  const costK = (id) => metaOf(O, id).tokenCost;
  const costH = (id) => metaOf(O, id).hourCost;
  const riskOf = (id) => metaOf(O, id).reviewRisk;
  const clearH = costH('clear');
  const subH = costH('subagent');
  const subK = costK('subagent');
  const compactH = costH('compact');
  const compactMinK = O.compactMinK ?? Math.max(55, smartMax - 25);
  const heaviestNoiseK = O.heaviestNoiseK ?? O.noisyK ?? 0;
  const canSubOffload = !policy.projectHistory && has(legalIds, 'subagent') && heaviestNoiseK >= 18;
  const subAfterK = canSubOffload ? Math.max(0, contextK - heaviestNoiseK + subK) : contextK + subK;

  // Risky policy: opportunistically use Denis's Shortcut when hours are tight or pressured.
  // Optimal & cautious NEVER recommend Denis Shortcuts (ADR 0004).
  if (mode === 'risky' && has(legalIds, 'denis_hack')) {
    const needH = estimateRemainingHours(O);
    if (hrsLeft <= needH || hrsLeft <= 5 || contextK > smartMax) {
      return 'denis_hack';
    }
  }

  // Dumb Zone recovery
  if (O.zone === 'dumb' || contextK > RISK_MAX) {
    if (hasOpenWork(O) && has(legalIds, 'compact') && !O.wayfinderJustWorkedInWindow) return 'compact';
    if (has(legalIds, 'clear')) return 'clear';
  }

  // Multi-session /wayfinder requires /clear between charting and branches
  if (O.epicScale && O.wayfinderCharted && !O.wayfound && O.wayfinderJustWorkedInWindow && has(legalIds, 'clear')) {
    return 'clear';
  }

  const isPlanningStep = (id) => ['grill', 'grill-me', 'to-spec', 'to-tickets'].includes(id);
  const safePlanMax = O.dailyModifierId === 'jargon_storm' ? Math.min(smartMax, 85) : smartMax;
  const estRemH = estimateRemainingHours(O);

  // Realistic policy: human-like bounded player (knows domain rules, occasionally slips into Risk Zone / forgets proactive Subagent / pushes through review / picks suboptimal map branch or extra boundary)
  const realisticRoll = mode === 'realistic'
    ? ((O.stage * 17 + (O.runDay || 0) * 31 + Math.floor(contextK) * 7 + (O.hoursLeft || 0) * 13) % 100)
    : 99;
  if (mode === 'realistic') {
    if (realisticRoll < 18 && has(legalIds, 'compact') && hasOpenWork(O) && contextK >= compactMinK && hrsLeft >= compactH + 3 && !O.windowCompacted) {
      return 'compact';
    }
    if (realisticRoll < 36 && has(legalIds, 'denis_hack') && hrsLeft >= 5 && (O.repoHealth ?? 100) > 25) {
      return 'denis_hack';
    }
  }
  const realisticLax = mode === 'realistic' && (
    hrsLeft >= 6
      ? ((O.stage * 3 + (O.runDay || 0) * 5 + Math.floor(contextK / 7)) % 10 !== 0)
      : ((O.stage * 3 + (O.runDay || 0) * 5 + Math.floor(contextK / 7)) % 3 !== 0)
  );

  const safeExec = (id) => {
    const cK = costK(id);
    const nextK = contextK + cK;
    const minAfterBoundary = Math.max(1, costH(id));
    // 1. Hard Tornado guard (> 145k) — never spend last hours on a non-finishing boundary if it drops hoursLeft to 0!
    if (nextK > RISK_MAX) {
      if (canSubOffload && subAfterK + cK <= RISK_MAX && hrsLeft >= subH + minAfterBoundary) return 'subagent';
      if (O.multiTicket && O.ticketsDone && has(legalIds, 'clear') && hrsLeft >= clearH + minAfterBoundary) return 'clear';
      if (hasOpenWork(O) && contextK >= compactMinK && has(legalIds, 'compact') && hrsLeft >= compactH + minAfterBoundary) return 'compact';
      if (has(legalIds, 'clear') && !(O.grilled && O.grillSource === 'stack' && !O.specDone) && hrsLeft >= clearH + minAfterBoundary) return 'clear';
      if (has(legalIds, 'compact') && hasOpenWork(O) && hrsLeft > compactH) return 'compact';
      if (has(legalIds, 'clear') && hrsLeft > clearH) return 'clear';
      return pick(id);
    }

    // 2. Proactive Day Shift protection against noisySpec & jargon_storm (> safePlanMax)
    if (isPlanningStep(id) && !O.offRepo && nextK > safePlanMax && !realisticLax) {
      const capriceNoCompact = O.caprice && O.caprice.id === 'no_compact';
      if (canSubOffload && subAfterK + cK <= safePlanMax && hrsLeft >= subH + estRemH) {
        return 'subagent';
      }
      const preferCompact = hasChip(O, 'smart_compact')
        || O.strictReview
        || (O.overtimeDay || 0) > 0
        || O.dailyModifierId === 'friday_95k'
        || mode === 'cautious'
        || (!policy.hasRepoHealth && !canSubOffload);
      if (
        preferCompact
        && !capriceNoCompact
        && hasOpenWork(O)
        && contextK >= compactMinK
        && has(legalIds, 'compact')
        && hrsLeft >= compactH + estRemH
      ) {
        return 'compact';
      }
      if (canSubOffload && subAfterK < contextK - 14 && hrsLeft >= subH + estRemH && !(O.uiFog && !O.prototyped && !O.handoffReady)) {
        return 'subagent';
      }
    }

    // 3. Cautious policy stays in Smart Zone on ALL non-build moves when hours allow
    //    (in ship_week_v2, /wayfinder immediately precedes /clear with zero Risk Zone penalties, so don't waste 1h on /compact right before /wayfinder)
    if (mode === 'cautious' && nextK > smartMax && !(!policy.hasRepoHealth && (id === 'wayfinder' || id.startsWith('wayfinder_pick_')))) {
      if (canSubOffload && subAfterK + cK <= smartMax && hrsLeft >= subH + estRemH) return 'subagent';
      if (hasOpenWork(O) && contextK >= compactMinK && has(legalIds, 'compact') && hrsLeft >= compactH + estRemH) return 'compact';
    }

    return pick(id);
  };

  // Setup before tracker skills
  if (!O.configured && (O.multiTicket || O.backlogChaos || O.epicScale) && has(legalIds, 'setup')) {
    return safeExec('setup');
  }

  // Clear jargon fog first — EXCEPT when Night Shift is already ready and /clear flushes jargon + resets stack in <=1h!
  if (O.jargonFog && !O.jargonCleared) {
    const onlyJargonBlocksNight = !O.offRepo
      && !O.bugOnly
      && !(O.backlogChaos && !O.triaged)
      && !(O.bugActive && !O.bugFixed)
      && !(O.externalUnknown && !O.researched)
      && !(O.stakeholderBlocked && !O.questionnaireDone)
      && !(O.epicScale && !O.wayfound)
      && O.grilled
      && O.grillSource !== 'stack'
      && !(O.uiFog && !O.prototypeReturned)
      && !(O.handoffExternal && !O.handoffExternalDone)
      && (!O.multiTicket || O.ticketsDone);
    if (onlyJargonBlocksNight && has(legalIds, 'clear') && clearH <= 1 && hrsLeft > clearH && contextK >= smartMax - 15) {
      return 'clear';
    }
    if (
      (O.overtimeDay || 0) > 0
      && contextK >= 120
      && !O.grilled
      && !O.specDone
      && !O.bugActive
      && !O.wayfinderCharted
      && !(clearH > 0 && O.uiFog && !O.prototyped && contextK + costK('wait-what') <= RISK_MAX)
      && !(canSubOffload && subH === 0 && subAfterK + costK('wait-what') <= RISK_MAX)
      && has(legalIds, 'clear')
      && clearH <= 1
      && hrsLeft > clearH
    ) {
      return 'clear';
    }
    if (has(legalIds, 'wait-what')) return safeExec('wait-what');
  }

  if (policy.projectHistory && has(legalIds,'subagent') && !realisticLax) {
    const source = O.assignments?.find(job => job.sourceId);
    if (source && hrsLeft >= subH + costH(source.next) && contextK + subK <= RISK_MAX) return 'subagent';
  }

  // Proactive Subagent offload for bugOnly / noisy starts before diagnose or when no_compact
  if (O.bugOnly && O.bugActive && !O.bugFixed) {
    const diagStepsLeft = (O.twoStepDiagnose && !O.diagnoseRedTestReady) ? 2 : 1;
    const diagAfter = contextK + costK('diagnose') * diagStepsLeft;
    if (diagAfter > smartMax && canSubOffload && subAfterK + costK('diagnose') * diagStepsLeft <= smartMax && hrsLeft >= subH + costH('diagnose') * diagStepsLeft && !realisticLax) {
      return 'subagent';
    }
  }
  if (
    canSubOffload
    && !O.offRepo
    && !O.subagentReviewed
    && !(O.uiFog && !O.prototyped && !O.handoffReady)
    && hrsLeft > subH
    && (
      (O.dailyModifierId === 'no_compact' && contextK >= 68)
      || (O.dailyModifierId === 'heavy_logs' && heaviestNoiseK >= 18 && hrsLeft >= subH + Math.max(1, estRemH))
      || (O.ciFlakeActive && hrsLeft >= subH + Math.max(1, estRemH))
      || (contextK >= smartMax && hrsLeft >= subH + Math.max(1, estRemH))
      || (subH === 0 && heaviestNoiseK >= 24)
    )
    && !realisticLax
  ) {
    return 'subagent';
  }

  // Independent obstacles (run /wizard before /wayfinder or /handoff only if it doesn't force an extra boundary)
  if (O.backlogChaos && !O.triaged && has(legalIds, 'triage')) return safeExec('triage');
  if (O.bugActive && !O.bugFixed && has(legalIds, 'diagnose')) return safeExec('diagnose');
  if (O.externalUnknown && !O.researched && has(legalIds, 'research')) return safeExec('research');
  if (O.stakeholderBlocked && !O.questionnaireDone && has(legalIds, 'questionnaire')) return safeExec('questionnaire');
  const wizardBeforeWayfinderLimit = (mode === 'cautious' || !policy.hasRepoHealth) ? smartMax : RISK_MAX;
  if (O.epicScale && !O.wayfound && O.humanWall && !O.wizardDone && contextK + costK('wizard') + costK('wayfinder') <= wizardBeforeWayfinderLimit && has(legalIds, 'wizard')) return 'wizard';
  if (!(O.epicScale && !O.wayfound) && O.uiFog && !O.prototyped && !O.handoffReady && O.humanWall && !O.wizardDone && contextK + costK('wizard') <= RISK_MAX && has(legalIds, 'wizard')) {
    return 'wizard';
  }
  if (O.epicScale && !O.wayfound) {
    const directPickIds = legalIds.filter((id) => id.startsWith('wayfinder_pick_')).sort();
    if (directPickIds.length > 0) return safeExec(directPickIds[0]);
    if (has(legalIds, 'wayfinder')) return safeExec('wayfinder');
  }

  // Dilemma 3: /improve-codebase-architecture — compare against FULL remaining work hours + safety buffer
  if (O.mudDebt && !O.archRefactored && !O.archSurveyed && has(legalIds, 'arch')) {
    const archH = costH('arch');
    const extraGrillH = O.grilled ? (O.personaId === 'matt' ? 1 : 2) : 0;
    const postArchK = contextK + costK('arch');
    const estGrillK = costK('grill') || 22;
    const riskBuf = (postArchK >= smartMax || (O.grilled && postArchK + estGrillK > safePlanMax)) ? 2 : 1;
    const minNeededForArch = estRemH + archH + extraGrillH + riskBuf;
    const shouldArch = d3Force === 'arch'
      ? hrsLeft >= (estRemH + archH + extraGrillH)
      : d3Force === 'skip'
        ? false
        : (
          mode === 'cautious'
            ? hrsLeft >= minNeededForArch
            : mode === 'realistic'
              ? (hrsLeft >= minNeededForArch && (realisticRoll >= (hrsLeft >= 6 ? 65 : 25) || (O.repoHealth ?? 100) <= 50))
              : (hrsLeft >= minNeededForArch && ((O.overtimeDay || 0) === 0 || (O.repoHealth ?? 100) <= 85 || archH === 0))
        );
    // Research survives a reset. Keep the architect's caveat, discussion and
    // implementation together in a fresh session instead of clearing after the ADR.
    if (shouldArch && policy.projectHistory && O.scenarioId==='auth-middleware-debt'
      && mode==='optimal' && postArchK>smartMax && has(legalIds,'clear')
      && hrsLeft>=clearH+archH+costH('grill')+costH('implement')) return 'clear';
    if (shouldArch) return safeExec('arch');
  }
  if (O.archSurveyed && !O.archPlanned && has(legalIds, 'grill')) {
    return safeExec('grill');
  }

  // Prototype detour (handoff resets stack to <=42k)
  if (O.uiFog && !O.prototyped) {
    if (!O.handoffReady && has(legalIds, 'handoff')) return 'handoff';
    if (has(legalIds, 'prototype')) return safeExec('prototype');
  }
  if (O.uiFog && !O.prototypeReturned && has(legalIds, 'handoff')) {
    return 'handoff';
  }
  if (O.handoffExternal && !O.handoffExternalDone && has(legalIds, 'handoff')) {
    return 'handoff';
  }

  // Off-repo brainstorm
  if (O.offRepo && !O.grilled && has(legalIds, 'grill-me')) return safeExec('grill-me');

  // Dilemma 1: /grill-with-docs vs /grill-me
  if (!O.grilled) {
    const grillDocsH = costH('grill');
    const grillMeH = costH('grill-me');
    const wantGlossaryCaprice = Boolean(O.caprice && O.caprice.id === 'glossary_first' && hrsLeft >= grillDocsH + estRemH - 1);
    const canUseGrillMe = has(legalIds, 'grill-me') && O.personaId !== 'matt' && O.glossary && !wantGlossaryCaprice;
    if (d1Force === 'grill-me' && has(legalIds, 'grill-me')) return safeExec('grill-me');
    if (d1Force === 'grill' && has(legalIds, 'grill')) return safeExec('grill');
    if (mode !== 'cautious' && canUseGrillMe && grillMeH < grillDocsH) {
      if (!O.multiTicket && contextK + costK('grill-me') + costK('implement') <= smartMax) {
        return safeExec('grill-me');
      }
      if (O.multiTicket && hrsLeft <= estRemH + 1 && !O.strictReview) {
        return safeExec('grill-me');
      }
    }
    if (mode !== 'cautious' && has(legalIds, 'grill-me') && O.personaId !== 'matt' && grillMeH < grillDocsH && (hrsLeft < estRemH || ((O.overtimeDay || 0) > 0 && O.multiTicket && hrsLeft <= estRemH + 1))) {
      return safeExec('grill-me');
    }
    if (has(legalIds, 'grill')) return safeExec('grill');
    if (has(legalIds, 'grill-me')) return safeExec('grill-me');
  }

  // Planning flow
  if (O.multiTicket && !O.specDone && has(legalIds, 'to-spec')) return safeExec('to-spec');
  if (O.multiTicket && !O.ticketsDone && has(legalIds,'to-tickets')) {
    if (policy.projectHistory && O.scenarioId==='pay-nightshift-pack' && contextK+costK('to-tickets')>smartMax
      && has(legalIds,'clear') && hrsLeft>clearH) return 'clear';
    return safeExec('to-tickets');
  }
  if (O.humanWall && !O.wizardDone && has(legalIds, 'wizard')) {
    if (!policy.hasRepoHealth && O.multiTicket && O.ticketsDone && contextK + costK('wizard') > smartMax && has(legalIds, 'clear') && hrsLeft >= clearH + costH('wizard') + 1) {
      return 'clear';
    }
    return safeExec('wizard');
  }

  // Night shift build (Dilemma 4 & Dilemma 2)
  if (O.multiTicket) {
    const impH = costH('implement');
    const fanH = costH('implement-spec');
    const impK = costK('implement');
    const fanK = costK('implement-spec');
    const remTickets = O.ticketsRemaining ?? 2;
    const deadline = O.buildDeadline;
    const graph = metaOf(O,'implement-spec').forecast;
    if (graph?.build && mode==='optimal' && !d4Force && has(legalIds,'implement-spec')) {
      const checked = metaOf(O,'subagent').forecast?.followUp;
      if (has(legalIds,'subagent') && checked?.build && checked.nextK<=RISK_MAX
        && checked.hoursAfterRework>=0 && graph.reviewRisk>checked.reviewRisk) return 'subagent';
      // A full parent session may need a clear, isolated workers never do.
      if (graph.nextK>RISK_MAX && has(legalIds,'clear') && hrsLeft>=clearH+fanH) return 'clear';
      if (graph.nextK<=RISK_MAX && graph.hoursAfterRework>=0) return 'implement-spec';
    }
    if (metaOf(O,'implement').forecast?.build && has(legalIds,'implement') && !realisticLax
      && (d4Force==='implement' || (d4Force!=='implement-spec' && mode==='cautious') || graph?.hoursAfterRework<0)) {
      if (contextK+remTickets*impK>smartMax && has(legalIds,'clear') && hrsLeft>=clearH+remTickets) return 'clear';
      return 'implement';
    }
    if (deadline?.fanoutOnly && has(legalIds, deadline.fanFirst) && !d4Force && mode === 'optimal') return deadline.fanFirst;
    const needSerialH = remTickets * impH + Math.max(0, remTickets - 1) * clearH;
    const needSerialWithInitClear = (deadline?.serial ?? needSerialH)
      + ((!deadline?.needsClear && (contextK + impK > smartMax || O.windowCompacted || O.implementDirtyInWindow)) ? clearH : 0);

    const canFan = has(legalIds, 'implement-spec') && (
      remTickets >= 2
      || (mode !== 'realistic' && O.implementDirtyInWindow && hrsLeft < clearH + impH && hrsLeft >= fanH)
    );
    const isV2 = !policy.hasRepoHealth;
    const d4Factors = Array.isArray(O.d4CompromiseFactors) ? O.d4CompromiseFactors : [];
    const d4CleanV2 = isV2 && d4Factors.length === 0;
    let pickFan = false;
    if (canFan) {
      if (d4Force === 'implement-spec') {
        pickFan = true;
      } else if (d4Force === 'implement') {
        pickFan = false;
      } else if (mode === 'cautious') {
        pickFan = isV2 ? (d4CleanV2 && hrsLeft < needSerialWithInitClear) : (hrsLeft < needSerialWithInitClear);
      } else if (mode === 'realistic') {
        pickFan = hrsLeft <= needSerialH
          ? true
          : ((O.hoursLimit || 9) <= 8 && hrsLeft <= needSerialH + 1) ? (realisticRoll < 35) : (realisticRoll < 22);
      } else if (isV2) {
        // Honest Ship Week v2 D4: clean SPEC -> fan-out (1h, 0% risk even in parent Risk Zone); compromised -> serial (4h) strictly beats conflict (5h)
        pickFan = d4CleanV2 || hrsLeft < needSerialWithInitClear;
      } else {
        const fanRiskNow = riskOf('implement-spec');
        const impRiskNow = riskOf('implement');
        const fanCleanable = contextK + fanK > smartMax && has(legalIds, 'clear') && hrsLeft >= clearH + Math.max(1, fanH);
        const fanHealthy = (!policy.hasRepoHealth || (O.repoHealth ?? 100) >= 60) && O.glossary && !O.specCompacted && !O.noisySpec;
        if (hrsLeft <= needSerialWithInitClear) {
          pickFan = true;
        } else if (hasChip(O, 'tdd_seams') && !hasChip(O, 'spec_fanout') && hrsLeft >= needSerialWithInitClear + 1 && fanRiskNow > impRiskNow) {
          pickFan = false;
        } else if (fanHealthy || hasChip(O, 'spec_fanout') || hasChip(O, 'iron_lint') || fanRiskNow <= 15 || fanCleanable) {
          pickFan = true;
        }
      }
    }

    if (pickFan) {
      // Clear before fan-out if we'd enter Risk/Dumb Zone or have windowCompacted — NEVER drop hoursLeft to 0!
      // In ship_week_v2 (K7), parent Risk Zone (100-145k) does NOT penalize clean /implement-spec, so only clear when > RISK_MAX!
      const afterFanK = contextK + fanK;
      const minAfterClear = Math.max(1, fanH);
      if (!isV2 && (afterFanK > smartMax || O.windowCompacted) && has(legalIds, 'clear') && hrsLeft >= clearH + minAfterClear && !realisticLax) {
        return 'clear';
      }
      if (afterFanK > RISK_MAX) {
        if (has(legalIds, 'clear') && hrsLeft >= clearH + minAfterClear) return 'clear';
        if (has(legalIds, 'compact') && hrsLeft >= compactH + minAfterClear) return 'compact';
      }
      if (!isV2 && riskOf('implement-spec') >= 25 && !O.subagentReviewed && has(legalIds, 'subagent') && hrsLeft >= subH + minAfterClear + 1 && !realisticLax) {
        return 'subagent';
      }
      return 'implement-spec';
    }

    // Serial /implement path
    const minAfterImpClear = Math.max(1, impH);
    if (O.implementDirtyInWindow && !O.canContinueBuild && has(legalIds, 'clear') && hrsLeft >= clearH + minAfterImpClear && !(mode === 'realistic' && realisticRoll < 40)) return 'clear';
    if ((contextK + impK > smartMax || O.windowCompacted) && has(legalIds, 'clear') && hrsLeft >= Math.max(needSerialH, 1) + clearH && !realisticLax) {
      return 'clear';
    }
    if (!isV2 && riskOf('implement') >= 25 && !O.subagentReviewed && has(legalIds, 'subagent') && hrsLeft >= Math.max(needSerialH, 1) + subH + 1 && !realisticLax) {
      return 'subagent';
    }
    if (has(legalIds, 'implement')) return safeExec('implement');
    return safeExec('implement-spec');
  }

  // Single-ticket Night Shift build
  const impK = costK('implement');
  const impH = costH('implement');
  const minAfterSingle = Math.max(1, impH);
  const shouldClearBeforeSingle = (contextK + impK > smartMax || O.windowCompacted) && !realisticLax;
  if (shouldClearBeforeSingle) {
    if (O.grillSource !== 'stack' && has(legalIds, 'clear') && hrsLeft >= clearH + minAfterSingle) return 'clear';
    if (canSubOffload && !O.subagentReviewed && subAfterK + impK <= smartMax && hrsLeft >= subH + minAfterSingle) return 'subagent';
    if (has(legalIds, 'subagent') && !O.subagentReviewed && hrsLeft >= subH + minAfterSingle && contextK + subK <= RISK_MAX) return 'subagent';
  }
  return safeExec('implement');
}

export default { CURSED_RETRO_SET, inferBossCounterFromObservation, chooseBossOptimalAction, chooseOptimalAction };
