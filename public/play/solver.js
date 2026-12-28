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
const ZERO_HOUR_ONLY_CHIPS = new Set([
  'quick_clear',
  'auto_wizard',
  'async_senior',
  'monorepo_steroids',
  'subagent_pool',
  'handoff_relay',
  'smart_compact',
  'blitz_grill',
  'deep_modules',
]);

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
  if (!O.runActive && O.mudDebt && !O.archPlanned && !O.archRefactored) return true;
  return false;
}

function estimateRemainingHours(O) {
  let h = 0;
  if (!O.configured && (O.multiTicket || O.backlogChaos || O.epicScale)) h += 1;
  if (O.jargonFog && !O.jargonCleared) h += 1;
  if (O.backlogChaos && !O.triaged) h += 1;
  if (O.bugActive && !O.bugFixed) h += hasChip(O, 'glass_cannon_tdd') ? 1 : 2;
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
      const remT = Math.max(1, O.ticketsRemaining || 3);
      h += (O.dailyModifierId === 'single_implement' || !fanUnlocked ? (remT * 2 - 1) : 1);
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
  const isFeintSurge = b.pattern === 'feint_surge';
  const cdTrap = Boolean(atk && !has(legalIds, inferred.counterId));
  const comboBonus = (b.combo || 0) >= 1 ? Math.min(6, (b.combo || 0) * 2) : 0;

  if (has(legalIds, 'boss_super') && b.superCharge >= 100) {
    const feintBaited = isFeintSurge && inferred.isFeint;
    const lethal = !feintBaited && b.bossHp <= 50;
    const cdExhausted = (b.cdConflictsDone || 0) >= (b.cdMax || 2);
    const lowHp = b.playerHp <= 70;
    if (!feintBaited && (lethal || cdTrap || (b.phase >= 2 && atk && !inferred.isFeint && (cdExhausted || lowHp)))) {
      return 'boss_super';
    }
  }
  // EX Break (50% Charge): tactical spend on CD-trap (preserves combo + 0 HP taken) or lethal finish (never into a Feint!)
  if (has(legalIds, 'boss_ex') && b.superCharge >= 50 && atk && !inferred.isFeint) {
    const exLethal = b.bossHp <= 20 + comboBonus;
    if (exLethal || (cdTrap && b.superCharge < 100)) {
      return 'boss_ex';
    }
  }
  if (atk && has(legalIds, inferred.counterId)) return inferred.counterId;
  if (has(legalIds, 'boss_super') && b.superCharge >= 100 && !(isFeintSurge && inferred.isFeint)) return 'boss_super';
  if (has(legalIds, 'boss_guard')) return 'boss_guard';
  return legalIds[0] || 'boss_guard';
}

// --- Phase / Priority Sub-Solvers ---

function scoreRunMapNode(O, c) {
  if (!c) return -999;
  const ot = O.overtimeDay || 0;
  const hp = O.repoHealth ?? 100;
  const maxSlots = O.maxRetroSlots || (O.personaId === 'lena' ? 5 : 4);
  const needChips = (O.retroCount || 0) < maxSlots;
  const hasHaz = (id) => Array.isArray(c.hazardIds) && c.hazardIds.includes(id);
  let sc = 0;

  if (c.type === 'debt_audit') {
    if ((O.denisBombsCount || 0) > 0 || (O.unrehabilitatedHacks || 0) > 0) sc += 140;
    else if ((O.unresolvedDebt || 0) > 0) sc += 130;
    else if (ot === 0 && hp < 90) sc += 128;
    else if (ot >= 1 && hp <= 88) sc += 112;
    else if (ot >= 3 && hp <= 95) sc += 102;
    else if (ot === 0 && needChips) sc += 84;
    else sc += 74;
  } else if (c.type === 'prod_bug') {
    if (ot >= 2) sc += 98;
    else if (O.runDay === 4) sc += (O.personaId === 'lena' && needChips ? 72 : 120);
    else if (ot === 1) sc += 84;
    else if (O.personaId === 'matt' || (O.personaId === 'lena' && needChips)) sc += (needChips ? 70 : 95);
    else sc += (O.runDay === 1 ? 82 : (needChips ? 80 : 102));
  } else if (c.type === 'product_feature') {
    if (ot >= 4) sc += 45;
    else if (ot >= 1) sc += 64;
    else if (O.personaId === 'matt' || (O.personaId === 'lena' && needChips)) sc += (needChips ? 96 : 60);
    else sc += (!O.glossary && (O.runDay || 1) === 1 ? 99 : (needChips ? 88 : 55));
    if (hasHaz('uiFog') && !hasChip(O, 'handoff_relay') && ot >= 2) sc -= 18;
    if (hasHaz('humanWall') && !hasChip(O, 'auto_wizard') && ot >= 3) sc -= 12;
  } else if (c.type === 'wayfinder_epic') {
    if (ot >= 2) sc += 10;
    else if (ot === 1) sc += 32;
    else if (O.personaId === 'matt') sc += 45;
    else if (O.runDay === 4) sc += (hp >= 90 && (c.hoursBudget || 12) >= 12 ? 94 : 40);
    else sc += (hp >= 90 ? 105 : 52);
  } else {
    sc += 30;
  }

  if (typeof c.hoursBudget === 'number' && ot >= 2) {
    sc += Math.min(12, c.hoursBudget * 2);
  }
  if (hasHaz('bugActive') && hasChip(O, 'glass_cannon_tdd')) sc += 16;
  if (hasHaz('uiFog') && hasChip(O, 'handoff_relay')) sc += 12;
  if (hasHaz('externalUnknown') && hasChip(O, 'async_senior')) sc += 10;
  if (hasHaz('jargonFog') && O.glossary && hasChip(O, 'fresh_glossary')) sc += 8;
  if (O.personaId === 'denis' && c.type === 'debt_audit' && hp < 95) sc += 25;
  return sc;
}

function chooseRunMapAction(O, legalIds, mode, opts, pick) {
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
    const s0 = scoreRunMapNode(O, choices[0]);
    const s1 = scoreRunMapNode(O, choices[1]);
    return pick(s1 > s0 ? 'choose_node_1' : 'choose_node_0');
  }
  return pick('choose_node_0');
}

function chooseReviewAction(O, legalIds, policy, mode, pick) {
  if (has(legalIds, 'limit-demo') && !has(legalIds, 'review_fix')) return 'limit-demo';
  if (!policy.allowReviewPush || !has(legalIds, 'review_push')) {
    return pick('review_fix');
  }
  const needH = O.reviewFixHours ?? 1;
  const fixFatal = Boolean(O.reviewFixFatal || (mode !== 'risky' && O.reviewFixCleanFatal));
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

function chooseWorkshopSpecialAction(O, legalIds, opts, pick) {
  if (O.analytics && !O.retroWindow) {
    if (has(legalIds, 'grill') && O.contextK > 90 && O.hoursLeft >= 5 && has(legalIds, 'compact')) return 'compact';
    return ['questionnaire', 'wizard', 'await-reply', 'grill', 'handoff', 'implement'].find((id) => has(legalIds, id)) || pick('clear');
  }
  if (O.release && has(legalIds, 'setup')) return 'setup';
  if (has(legalIds, 'begin-demo') && (!O.releaseSavedDemo || O.hoursLeft <= 0)) return 'begin-demo';
  if (O.release && O.specDone) {
    const next = ['to-tickets', 'wizard', opts.d4Force === 'implement' ? 'implement' : 'implement-spec', 'implement'].find((id) => has(legalIds, id));
    if (next && O.contextK + metaOf(O, next).tokenCost > 100 && O.contextK > 50 && O.hoursLeft > metaOf(O, next).hourCost + (O.releaseSavedDemo ? 1 : 0)) return pick('clear');
    if (next && O.hoursLeft >= metaOf(O, next).hourCost) return pick(next);
    if (has(legalIds, 'begin-demo')) return 'begin-demo';
    return pick(next);
  }
  if (O.release && (!O.questionnaireDone || !O.researched)) {
    return ['questionnaire', 'research', 'await-reply'].find((id) => has(legalIds, id)) || pick('clear');
  }
  if (O.release && !O.specDone) {
    const next = legalIds.find((id) => id === 'to-spec') || legalIds.find((id) => id.startsWith('wayfinder'));
    if (next && O.contextK + metaOf(O, next).tokenCost > 100 && O.contextK > 50 && has(legalIds, 'clear') && O.hoursLeft > metaOf(O, next).hourCost + (O.releaseSavedDemo ? 2 : 0)) return 'clear';
    if (next && O.hoursLeft >= metaOf(O, next).hourCost) return pick(next);
    if (has(legalIds, 'begin-demo')) return 'begin-demo';
    return pick(next);
  }
  if (O.billing) {
    if (!O.configured && has(legalIds, 'setup')) return 'setup';
    const next = legalIds.find((id) => id.startsWith('wayfinder') || id === 'to-spec');
    if (next && O.contextK + metaOf(O, next).tokenCost > 100 && has(legalIds, 'clear') && O.hoursLeft > 1) return 'clear';
    return pick(next);
  }
  if (has(legalIds, 'await-reply')) return has(legalIds, 'wizard') ? 'wizard' : 'await-reply';
  if (has(legalIds, 'deliver-plan')) return 'deliver-plan';
  if (O.pendingGlossaryChoice) return pick('glossary_precise');
  if (O.pendingWayfinderChoice) {
    const pickIds = legalIds.filter((id) => id.startsWith('wayfinder_pick_'));
    if (pickIds.length > 0) return pickIds[0];
  }
  return null;
}

function scoreRetroChip(O, cid, mode, hp, otDay, preOt6) {
  if (CURSED_RETRO_SET.has(cid)) {
    if (mode === 'cautious') return -50;
    // Keep Daily Grill tight_clock / friday_95k safe (0 regressions to 365/365 Daily)
    if (O.dailyActive && (O.dailyModifierId === 'tight_clock' || O.dailyModifierId === 'friday_95k')) {
      return cid === 'iron_lint' ? -5 : 10;
    }
    if (cid === 'yolo_deploy') {
      if (hp <= 75) return -30;
      const synBonus = (hasChip(O, 'tdd_seams') || hasChip(O, 'double_review') || hasChip(O, 'iron_lint')) ? 10 : 0;
      if (preOt6 || otDay >= 1 || O.personaId === 'lena' || O.dailyModifierId === 'narrow_smart') return 44 + synBonus;
      return (mode === 'risky' ? 42 : 36) + synBonus;
    }
    if (cid === 'iron_lint') {
      if (O.dailyModifierId === 'single_implement' && !hasChip(O, 'quick_clear')) return -40;
      if (O.dailyModifierId === 'strict_review') return 54;
      if (hasChip(O, 'quick_clear') || hasChip(O, 'smart_compact')) return 48;
      if (O.personaId === 'denis' && (O.overtimeDay || 0) === 0) return 34;
      return mode === 'risky' ? 34 : 18;
    }
    if (cid === 'hotfix_gremlin') {
      if (preOt6) return -10;
      if (O.personaId === 'matt') return 48;
      if (O.personaId === 'lena') return 20;
      if (hasChip(O, 'subagent_pool') || hasChip(O, 'quick_clear')) return 42;
      return mode === 'risky' ? 42 : 32;
    }
    if (cid === 'monorepo_steroids') {
      if (O.dailyModifierId === 'single_implement') return -50;
      if (preOt6) return (hasChip(O, 'double_review') || hasChip(O, 'spec_fanout') || hasChip(O, 'iron_lint')) ? 42 : 28;
      if (otDay === 0) return (O.glossary && (hasChip(O, 'double_review') || hasChip(O, 'spec_fanout'))) ? 40 : 30;
      if (O.glossary || hasChip(O, 'double_review') || hasChip(O, 'spec_fanout') || hasChip(O, 'iron_lint')) return 46;
      return mode === 'risky' ? 42 : 34;
    }
    if (cid === 'async_senior') {
      if (O.dailyModifierId === 'narrow_smart' || O.dailyModifierId === 'no_subagent') return -30;
      if (preOt6) return 24;
      if (O.personaId === 'matt' && !hasChip(O, 'subagent_pool')) return 44;
      if (!hasChip(O, 'subagent_pool') && O.personaId !== 'lena') return 38;
      return 20;
    }
    if (cid === 'blitz_grill') {
      if (O.dailyModifierId === 'narrow_smart' || O.dailyModifierId === 'friday_95k') return -25;
      const synBonus = (hasChip(O, 'prompt_cache') || hasChip(O, 'fresh_glossary')) ? 6 : 0;
      if (O.personaId === 'matt') return 26 + synBonus;
      if (preOt6) return 46 + synBonus;
      return (mode === 'risky' ? 48 : 45) + synBonus;
    }
    if (cid === 'glass_cannon_tdd') {
      if (O.dailyModifierId === 'strict_review') return -30;
      if (otDay === 0) return (hasChip(O, 'double_review') || hasChip(O, 'iron_lint')) ? 42 : 30;
      if (O.glossary || hasChip(O, 'double_review') || hasChip(O, 'iron_lint') || preOt6) return 48;
      return mode === 'risky' ? 42 : 38;
    }
    return 0;
  }
  const hasGloss = Boolean(O.glossary || O.personaId === 'matt');
  const weights = {
    deep_modules: preOt6 ? 46 : (O.dailyModifierId === 'denis_mud' ? 58 : 44),
    clean_pr: preOt6 ? 56 : 50,
    double_review: preOt6 ? 56 : 49,
    tdd_seams: preOt6 ? 54 : 47,
    spec_fanout: preOt6 ? 48 : 44,
    prompt_cache: preOt6 ? 48 : 43,
    fresh_glossary: preOt6 ? (hasGloss ? 48 : 30) : (hasGloss ? 44 : 28),
    quick_clear: preOt6 ? 32 : (O.dailyModifierId === 'clear_tax' ? 56 : 53),
    subagent_pool: preOt6 ? 34 : (O.dailyModifierId === 'heavy_logs' ? 58 : 52),
    smart_compact: preOt6 ? 34 : ((O.dailyModifierId === 'no_subagent' || O.dailyModifierId === 'clear_tax') ? 45 : 36),
    handoff_relay: preOt6 ? 30 : 36,
    auto_wizard: preOt6 ? 28 : 38,
  };
  return weights[cid] ?? 20;
}

function chooseRetroAction(O, legalIds, policy, mode, opts, pick) {
  if (opts.skipRetro && has(legalIds, 'retro_skip')) return 'retro_skip';
  if (policy.retroMode === 'campaign_interceptors') {
    if (O.retroCleared) return pick(has(legalIds, 'retro-log') ? 'retro-log' : 'retro_skip');
    if (has(legalIds, 'retro-a')) return 'retro-a';
    if (has(legalIds, 'retro-b')) return 'retro-b';
    return pick(has(legalIds, 'retro_skip') ? 'retro_skip' : 'clear');
  }
  if (O.retroCleared) return pick(has(legalIds, 'retro-log') ? 'retro-log' : 'clear');
  const hp = policy.hasRepoHealth ? (O.repoHealth ?? O.stability ?? 100) : 100;
  const maxSlots = O.maxRetroSlots || (O.personaId === 'lena' ? 5 : 4);
  const hasReplaceableZeroHourChip = Boolean(
    (O.preOt6Rebuild || (O.overtimeDay || 0) >= 5)
    && Array.isArray(O.retroChips)
    && O.retroChips.some((cid) => ZERO_HOUR_ONLY_CHIPS.has(cid)),
  );
  if ((O.retroCount || 0) >= maxSlots && !hasReplaceableZeroHourChip) {
    if (policy.hasRepoHealth && (hp <= 80 || (O.denisBombsCount || 0) > 0) && has(legalIds, 'retro-salvage-heal')) return 'retro-salvage-heal';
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
  const otDay = O.overtimeDay || 0;
  const preOt6 = Boolean(O.preOt6Rebuild || otDay >= 5);
  let bestIdx = -1;
  let bestVal = -999;
  for (let i = 0; i < choices.length && i < slots.length; i++) {
    if (!has(legalIds, slots[i])) continue;
    const val = scoreRetroChip(O, choices[i], mode, hp, otDay, preOt6);
    if (val > bestVal) {
      bestVal = val;
      bestIdx = i;
    }
  }
  if (bestIdx >= 0) return slots[bestIdx];
  return pick('clear');
}

function buildStageSolverContext(O, legalIds, policy, mode, opts, pick) {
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
  const safePlanMax = O.dailyModifierId === 'jargon_storm' ? Math.min(smartMax, 85) : smartMax;
  const estRemH = estimateRemainingHours(O);
  const realisticRoll = mode === 'realistic'
    ? ((O.stage * 17 + (O.runDay || 0) * 31 + Math.floor(contextK) * 7 + (O.hoursLeft || 0) * 13) % 100)
    : 99;
  const realisticLax = mode === 'realistic' && (
    hrsLeft >= 6
      ? ((O.stage * 3 + (O.runDay || 0) * 5 + Math.floor(contextK / 7)) % 10 !== 0)
      : ((O.stage * 3 + (O.runDay || 0) * 5 + Math.floor(contextK / 7)) % 3 !== 0)
  );
  const clearSafe = O.runActive
    ? ((O.overtimeDay || 0) > 0 || !O.mudDebt || O.archPlanned || O.archRefactored)
    : (O.clearReady !== false);
  const isPlanningStep = (id) => ['grill', 'grill-me', 'to-spec', 'to-tickets'].includes(id);

  const safeExec = (id) => {
    const cK = costK(id);
    const nextK = contextK + cK;
    const minAfterBoundary = Math.max(1, costH(id));
    // 1. Hard Tornado guard (> 145k) — never spend last hours on a non-finishing boundary if it drops hoursLeft to 0!
    //    SG-AUD-06: Never recommend a penalized /clear when clearSafe is false; prefer /subagent or /compact.
    if (nextK > RISK_MAX) {
      if (canSubOffload && subAfterK + cK <= RISK_MAX && hrsLeft >= subH + minAfterBoundary) return 'subagent';
      if (clearSafe && O.multiTicket && O.ticketsDone && has(legalIds, 'clear') && hrsLeft >= clearH + minAfterBoundary) return 'clear';
      if (hasOpenWork(O) && contextK >= compactMinK && has(legalIds, 'compact') && hrsLeft >= compactH + minAfterBoundary) return 'compact';
      if (clearSafe && has(legalIds, 'clear') && !(O.grilled && O.grillSource === 'stack' && !O.specDone) && hrsLeft >= clearH + minAfterBoundary) return 'clear';
      if (has(legalIds, 'compact') && hasOpenWork(O) && hrsLeft > compactH) return 'compact';
      if (clearSafe && has(legalIds, 'clear') && hrsLeft > clearH) return 'clear';
      if (!O.runActive && has(legalIds, 'subagent') && !O.subagentReviewed && subAfterK + cK <= RISK_MAX && hrsLeft >= subH + minAfterBoundary) return 'subagent';
      return pick(id);
    }

    // 2. Proactive Day Shift protection against noisySpec & jargon_storm (> safePlanMax)
    const compactMargin = O.dailyModifierId === 'single_implement' ? 2 : 0;
    const yoloWantsSafePlan = hasChip(O, 'yolo_deploy') && (O.repoHealth ?? 100) <= 70;
    if (isPlanningStep(id) && !O.offRepo && nextK > safePlanMax && !realisticLax && (!hasChip(O, 'yolo_deploy') || yoloWantsSafePlan)) {
      const capriceNoCompact = O.caprice && O.caprice.id === 'no_compact';
      if (canSubOffload && subAfterK + cK <= safePlanMax && hrsLeft >= subH + estRemH + compactMargin) {
        return 'subagent';
      }
      const preferCompact = hasChip(O, 'smart_compact')
        || O.strictReview
        || O.clearTax
        || (O.overtimeDay || 0) > 0
        || O.dailyModifierId === 'friday_95k'
        || O.dailyModifierId === 'narrow_smart'
        || mode === 'cautious'
        || (!policy.hasRepoHealth && !canSubOffload);
      if (
        preferCompact
        && !capriceNoCompact
        && hasOpenWork(O)
        && contextK >= compactMinK
        && has(legalIds, 'compact')
        && hrsLeft >= compactH + estRemH + compactMargin
      ) {
        return 'compact';
      }
      if (canSubOffload && subAfterK < contextK - 14 && hrsLeft >= subH + estRemH + compactMargin && !(O.uiFog && !O.prototyped && !O.handoffReady)) {
        return 'subagent';
      }
    }

    // 3. Cautious policy stays in Smart Zone on ALL non-build moves when hours allow
    if (mode === 'cautious' && nextK > smartMax && !(!policy.hasRepoHealth && (id === 'wayfinder' || id.startsWith('wayfinder_pick_')))) {
      if (canSubOffload && subAfterK + cK <= smartMax && hrsLeft >= subH + estRemH + compactMargin) return 'subagent';
      if (hasOpenWork(O) && contextK >= compactMinK && has(legalIds, 'compact') && hrsLeft >= compactH + estRemH + compactMargin) return 'compact';
    }

    return pick(id);
  };

  return {
    policy,
    mode,
    d1Force: opts.d1Force || null,
    d3Force: opts.d3Force || null,
    d4Force: opts.d4Force || null,
    pick,
    contextK,
    smartMax,
    hrsLeft,
    costK,
    costH,
    riskOf,
    clearH,
    subH,
    subK,
    compactH,
    compactMinK,
    heaviestNoiseK,
    canSubOffload,
    subAfterK,
    safePlanMax,
    estRemH,
    realisticRoll,
    realisticLax,
    clearSafe,
    safeExec,
  };
}

function chooseEmergencyOrModeSlipAction(O, legalIds, ctx) {
  const { mode, contextK, smartMax, hrsLeft, compactH, compactMinK, estRemH, realisticRoll } = ctx;

  // Risky policy: opportunistically use Denis's Shortcut when hours are tight or pressured.
  // Optimal & cautious NEVER recommend Denis Shortcuts (ADR 0004).
  if (mode === 'risky' && has(legalIds, 'denis_hack')) {
    if (hrsLeft <= estRemH || hrsLeft <= 5 || contextK > smartMax) {
      return 'denis_hack';
    }
  }

  // Dumb Zone recovery
  if (O.zone === 'dumb' || contextK > RISK_MAX) {
    if (hasOpenWork(O) && has(legalIds, 'compact') && !O.wayfinderJustWorkedInWindow) return 'compact';
    if (has(legalIds, 'clear')) return 'clear';
  }

  // Multi-session /wayfinder requires /clear between charting and branches.
  // In Daily Grill, piggyback an affordable Smart-Zone /arch + /grill right before that mandatory /clear
  // so the reset clears both the arch/grill tokens and unlocks the next /wayfinder branch in one hour.
  if (O.epicScale && O.wayfinderCharted && !O.wayfound && O.wayfinderJustWorkedInWindow && has(legalIds, 'clear')) {
    if (O.dailyActive && mode !== 'realistic') {
      const { costK, costH, clearH } = ctx;
      if (O.archSurveyed && !O.archPlanned && has(legalIds, 'grill') && contextK + (costK('grill') || 22) <= smartMax) {
        return 'grill';
      }
      if (
        O.mudDebt && !O.archRefactored && !O.archSurveyed && has(legalIds, 'arch')
        && contextK + costK('arch') + (costK('grill') || 22) <= smartMax
        && hrsLeft >= estRemH + clearH + costH('arch') + (O.grilled ? (O.personaId === 'matt' ? 1 : 2) : 0) + (costH('arch') > 0 ? 1 : 0)
      ) {
        return 'arch';
      }
    }
    return 'clear';
  }

  // Realistic policy bounded human-like slips
  if (mode === 'realistic') {
    if (realisticRoll < 18 && has(legalIds, 'compact') && hasOpenWork(O) && contextK >= compactMinK && hrsLeft >= compactH + 3 && !O.windowCompacted) {
      return 'compact';
    }
    if (realisticRoll < 36 && has(legalIds, 'denis_hack') && hrsLeft >= 5 && (O.repoHealth ?? 100) > 25) {
      return 'denis_hack';
    }
    const waitThresh = O.personaId === 'matt'
      ? ((O.runDay || 0) === 4 ? 85 : 86)
      : (O.personaId === 'lena' ? 86 : (O.personaId === 'denis' ? 93 : 95));
    if (
      O.runActive
      && has(legalIds, 'wait')
      && hrsLeft >= 2
      && (O.runDay || 0) >= 3
      && realisticRoll >= waitThresh
    ) {
      return 'wait';
    }
  }
  return null;
}

function choosePreparationAndPlanningAction(O, legalIds, ctx) {
  const {
    policy, mode, d1Force, d3Force, contextK, smartMax, hrsLeft,
    costK, costH, clearH, subH, subK, heaviestNoiseK,
    canSubOffload, subAfterK, safePlanMax, estRemH, realisticRoll, realisticLax,
    clearSafe, safeExec,
  } = ctx;

  // Setup before tracker skills
  if (!O.configured && (O.multiTicket || O.backlogChaos || O.epicScale) && has(legalIds, 'setup')) {
    return safeExec('setup');
  }

  // Clear jargon fog first — EXCEPT when Night Shift is already ready AND /clear is genuinely clean (clearSafe)!
  if (O.jargonFog && !O.jargonCleared) {
    const onlyJargonBlocksNight = clearSafe
      && !O.offRepo
      && !O.bugOnly
      && !(O.backlogChaos && !O.triaged)
      && !(O.bugActive && !O.bugFixed)
      && !(O.externalUnknown && !O.researched)
      && !(O.stakeholderBlocked && !O.questionnaireDone)
      && !(O.epicScale && !O.wayfound)
      && (O.runActive || !(O.humanWall && !O.wizardDone))
      && (O.runActive || !(O.archSurveyed && !O.archPlanned))
      && O.grilled
      && O.grillSource !== 'stack'
      && !(O.uiFog && !O.prototypeReturned)
      && !(O.handoffExternal && !O.handoffExternalDone)
      && (!O.multiTicket || O.ticketsDone);
    if (onlyJargonBlocksNight && has(legalIds, 'clear') && clearH <= 1 && hrsLeft > clearH && contextK >= smartMax - 15) {
      return 'clear';
    }
    if (
      O.dailyActive
      && onlyJargonBlocksNight
      && O.mudDebt
      && !O.archRefactored
      && !O.archSurveyed
      && has(legalIds, 'clear')
      && clearH <= 1
      && hrsLeft >= clearH + costH('arch') + (O.grilled ? (O.personaId === 'matt' ? 1 : 2) : 0) + Math.max(1, estRemH - 1)
      && (contextK + costK('arch') + (costK('grill') || 22) > safePlanMax)
    ) {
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

  if (policy.projectHistory && has(legalIds, 'subagent') && !realisticLax) {
    const source = O.assignments?.find((job) => job.sourceId);
    if (source && hrsLeft >= subH + costH(source.next) && contextK + subK <= RISK_MAX) return 'subagent';
  }

  // Proactive Subagent offload for bugOnly / noisy starts before diagnose or when no_compact
  if (O.bugOnly && O.bugActive && !O.bugFixed) {
    const diagAfter = contextK + costK('diagnose');
    if (diagAfter > smartMax && canSubOffload && subAfterK + costK('diagnose') <= smartMax && hrsLeft >= subH + costH('diagnose') && !realisticLax) {
      return 'subagent';
    }
  }
  if (
    canSubOffload
    && !O.offRepo
    && !O.subagentReviewed
    && !(
      O.uiFog
      && !O.prototyped
      && !O.handoffReady
      && !(O.humanWall && !O.wizardDone && subH === 0 && contextK + costK('wizard') > RISK_MAX && subAfterK + costK('wizard') <= RISK_MAX)
    )
    && !(O.dailyActive && O.multiTicket && O.ticketsDone && O.windowCompacted && clearSafe)
    && !(
      O.dailyActive
      && clearSafe
      && O.mudDebt
      && !O.archRefactored
      && !O.archSurveyed
      && has(legalIds, 'clear')
      && clearH <= 1
      && contextK >= smartMax
      && hrsLeft >= clearH + costH('arch') + (O.grilled ? (O.personaId === 'matt' ? 1 : 2) : 0) + estRemH
    )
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

  // Independent obstacles
  if (O.backlogChaos && !O.triaged && has(legalIds, 'triage')) return safeExec('triage');
  if (O.bugActive && !O.bugFixed && has(legalIds, 'diagnose')) return safeExec('diagnose');
  if (O.externalUnknown && !O.researched && has(legalIds, 'research')) return safeExec('research');
  if (O.stakeholderBlocked && !O.questionnaireDone && has(legalIds, 'questionnaire')) return safeExec('questionnaire');
  const wizardBeforeWayfinderLimit = (mode === 'cautious' || !policy.hasRepoHealth) ? smartMax : RISK_MAX;
  if (O.epicScale && !O.wayfound && O.humanWall && !O.wizardDone && contextK + costK('wizard') + costK('wayfinder') <= wizardBeforeWayfinderLimit && has(legalIds, 'wizard')) return 'wizard';
  if (!(O.epicScale && !O.wayfound) && O.uiFog && !O.prototyped && !O.handoffReady && O.humanWall && !O.wizardDone && contextK + costK('wizard') <= RISK_MAX && has(legalIds, 'wizard')) {
    return 'wizard';
  }
  if (O.dailyActive && !O.multiTicket && !O.grilled && O.humanWall && !O.wizardDone && contextK + costK('wizard') <= RISK_MAX && has(legalIds, 'wizard')) {
    return 'wizard';
  }
  if (O.epicScale && !O.wayfound) {
    const directPickIds = legalIds.filter((id) => id.startsWith('wayfinder_pick_')).sort();
    if (directPickIds.length > 0) return safeExec(directPickIds[0]);
    if (has(legalIds, 'wayfinder')) return safeExec('wayfinder');
  }

  // Dilemma 3: /improve-codebase-architecture
  if (O.mudDebt && !O.archRefactored && !O.archSurveyed && has(legalIds, 'arch')) {
    const archH = costH('arch');
    const extraGrillH = O.grilled ? (O.personaId === 'matt' ? 1 : 2) : 0;
    const postArchK = contextK + costK('arch');
    const estGrillK = costK('grill') || 22;
    const estPostPlanK = postArchK + estGrillK + (O.humanWall && !O.wizardDone ? costK('wizard') : 0);
    const needClearForArch = postArchK >= smartMax || estPostPlanK > safePlanMax;
    const noClearNeededForArch = O.runActive
      && (O.overtimeDay || 0) > 0
      && !needClearForArch
      && !O.multiTicket
      && !(O.humanWall && !O.wizardDone)
      && (estPostPlanK + costK('implement') <= smartMax);
    let riskBuf = needClearForArch
      ? (O.clearTax ? clearH + 1 : Math.max(2, clearH))
      : (noClearNeededForArch ? 0 : 1);
    let dailyClearBeforeArch = false;
    let dailyHandoffBeforeArch = false;
    if (O.dailyActive) {
      const hasHandoffReset = Boolean(
        (O.uiFog && !O.prototypeReturned)
        || (O.handoffExternal && !O.handoffExternalDone),
      );
      const estBuildK = O.multiTicket ? (costK('implement-spec') || 27) : (costK('implement') || 24);
      const estMultiPlanK = O.multiTicket ? ((costK('to-spec') || 24) + (costK('to-tickets') || 17)) : 0;
      const estAfterAllK = estPostPlanK + estMultiPlanK + estBuildK;
      const safeBuildCap = O.multiTicket ? smartMax : (RISK_MAX - 17);
      if (hasHandoffReset) {
        if (O.handoffExternal && !O.handoffExternalDone && !O.uiFog && contextK > 42 && has(legalIds, 'handoff')) {
          dailyHandoffBeforeArch = true;
          riskBuf = 0;
        } else if (O.multiTicket) {
          // Multi-ticket prototype stages still need a clean /clear before /implement-spec after returning from handoff
          riskBuf = clearH;
        } else {
          riskBuf = (postArchK > RISK_MAX || estPostPlanK > RISK_MAX) ? clearH : 0;
        }
      } else if (postArchK < smartMax && estPostPlanK <= safePlanMax && estAfterAllK <= safeBuildCap) {
        riskBuf = 0;
      } else if (clearSafe && has(legalIds, 'clear') && contextK > 0) {
        const mustClearForTornado = postArchK > RISK_MAX || estPostPlanK > RISK_MAX || estAfterAllK > (RISK_MAX - 17);
        const canAffordClearWithMargin = hrsLeft >= estRemH + archH + extraGrillH + clearH + 1;
        if (mustClearForTornado) {
          // Reserve clearH + 1h mid-stage buffer when pre-arch /clear is mandatory to avoid Tornado
          riskBuf = clearH + 1;
          dailyClearBeforeArch = true;
        } else if (canAffordClearWithMargin) {
          riskBuf = clearH;
          dailyClearBeforeArch = true;
        } else {
          riskBuf = O.multiTicket ? clearH : 0;
        }
      } else if (postArchK <= RISK_MAX && estPostPlanK <= RISK_MAX) {
        const needReset = estAfterAllK > safeBuildCap || (O.multiTicket && estPostPlanK > safePlanMax);
        riskBuf = needReset ? clearH : (estPostPlanK > smartMax ? 1 : 0);
      } else {
        riskBuf = clearH;
      }
    }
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
              : (hrsLeft >= minNeededForArch && ((O.overtimeDay || 0) === 0 || (O.repoHealth ?? 100) <= 95 || archH === 0))
        );
    if (shouldArch && dailyHandoffBeforeArch && mode !== 'realistic') return 'handoff';
    if (shouldArch && dailyClearBeforeArch && mode !== 'realistic' && hrsLeft >= estRemH + archH + extraGrillH + clearH) return 'clear';
    if (shouldArch && policy.projectHistory && O.scenarioId === 'auth-middleware-debt'
      && mode === 'optimal' && postArchK > smartMax && has(legalIds, 'clear')
      && hrsLeft >= clearH + archH + costH('grill') + costH('implement')) return 'clear';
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
    if (
      O.dailyModifierId === 'no_compact'
      && clearSafe
      && contextK >= 95
      && has(legalIds, 'clear')
      && hrsLeft >= clearH + estRemH
    ) {
      return 'clear';
    }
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
  if (O.multiTicket && !O.ticketsDone && has(legalIds, 'to-tickets')) {
    if (policy.projectHistory && O.scenarioId === 'pay-nightshift-pack' && contextK + costK('to-tickets') > smartMax
      && has(legalIds, 'clear') && hrsLeft > clearH) return 'clear';
    return safeExec('to-tickets');
  }
  if (O.humanWall && !O.wizardDone && has(legalIds, 'wizard')) {
    if (!policy.hasRepoHealth && O.multiTicket && O.ticketsDone && contextK + costK('wizard') > smartMax && has(legalIds, 'clear') && hrsLeft >= clearH + costH('wizard') + 1) {
      return 'clear';
    }
    return safeExec('wizard');
  }
  return null;
}

function chooseMultiTicketBuildAction(O, legalIds, ctx) {
  const {
    policy, mode, d4Force, contextK, smartMax, hrsLeft,
    costK, costH, riskOf, clearH, subH, compactH, compactMinK,
    realisticRoll, realisticLax, safeExec,
  } = ctx;

  const impH = costH('implement');
  const fanH = costH('implement-spec');
  const impK = costK('implement');
  const fanK = costK('implement-spec');
  const remTickets = O.ticketsRemaining ?? 2;
  const deadline = O.buildDeadline;
  const graph = metaOf(O, 'implement-spec').forecast;
  if (graph?.build && mode === 'optimal' && !d4Force && has(legalIds, 'implement-spec')) {
    const checked = metaOf(O, 'subagent').forecast?.followUp;
    if (has(legalIds, 'subagent') && checked?.build && checked.nextK <= RISK_MAX
      && checked.hoursAfterRework >= 0 && graph.reviewRisk > checked.reviewRisk) return 'subagent';
    if (graph.nextK > RISK_MAX && has(legalIds, 'clear') && hrsLeft >= clearH + fanH) return 'clear';
    if (graph.nextK <= RISK_MAX && graph.hoursAfterRework >= 0) return 'implement-spec';
  }
  if (metaOf(O, 'implement').forecast?.build && has(legalIds, 'implement') && !realisticLax
    && (d4Force === 'implement' || (d4Force !== 'implement-spec' && mode === 'cautious') || graph?.hoursAfterRework < 0)) {
    if (contextK + remTickets * impK > smartMax && has(legalIds, 'clear') && hrsLeft >= clearH + remTickets) return 'clear';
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
    const afterFanK = contextK + fanK;
    const minAfterClear = Math.max(1, fanH);
    if (!isV2 && (afterFanK > smartMax || O.windowCompacted) && has(legalIds, 'clear') && hrsLeft >= clearH + minAfterClear && !realisticLax) {
      if (O.clearTax && !O.windowCompacted && has(legalIds, 'compact') && hasOpenWork(O) && contextK >= compactMinK && hrsLeft < clearH + minAfterClear + 1) {
        return 'compact';
      }
      return 'clear';
    }
    if (afterFanK > RISK_MAX) {
      if (has(legalIds, 'clear') && hrsLeft >= clearH + minAfterClear) return 'clear';
      if (has(legalIds, 'compact') && hrsLeft >= compactH + minAfterClear) return 'compact';
    }
    const fanSubThreshold = O.strictReview
      ? 12
      : ((O.runActive && ((O.runDay || 0) === 5 || hrsLeft <= Math.max(1, fanH) + 2)) ? 10 : 25);
    if (!isV2 && riskOf('implement-spec') >= fanSubThreshold && !O.subagentReviewed && has(legalIds, 'subagent') && hrsLeft >= subH + minAfterClear + 1 && !realisticLax) {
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
  const impSubThreshold = O.strictReview ? 12 : 25;
  const minSubMargin = O.dailyModifierId === 'single_implement' ? 2 : 1;
  if (!isV2 && riskOf('implement') >= impSubThreshold && !O.subagentReviewed && has(legalIds, 'subagent') && hrsLeft >= Math.max(needSerialH, 1) + subH + minSubMargin && !realisticLax) {
    return 'subagent';
  }
  if (has(legalIds, 'implement')) return safeExec('implement');
  return safeExec('implement-spec');
}

function chooseSingleTicketBuildAction(O, legalIds, ctx) {
  const {
    contextK, smartMax, hrsLeft, costK, costH, riskOf,
    clearH, subH, subK, canSubOffload, subAfterK, realisticLax, clearSafe, safeExec,
  } = ctx;

  const impK = costK('implement');
  const impH = costH('implement');
  const minAfterSingle = Math.max(1, impH);
  const shouldClearBeforeSingle = (contextK + impK > smartMax || O.windowCompacted) && !realisticLax;
  if (shouldClearBeforeSingle) {
    if (clearSafe && O.grillSource !== 'stack' && has(legalIds, 'clear') && hrsLeft >= clearH + minAfterSingle) return 'clear';
    if (canSubOffload && !O.subagentReviewed && subAfterK + impK <= smartMax && hrsLeft >= subH + minAfterSingle) return 'subagent';
    if (has(legalIds, 'subagent') && !O.subagentReviewed && hrsLeft >= subH + minAfterSingle && contextK + subK <= RISK_MAX) return 'subagent';
  }
  if (O.strictReview && riskOf('implement') >= 12 && !O.subagentReviewed && has(legalIds, 'subagent') && hrsLeft >= subH + minAfterSingle + 1 && contextK + subK <= RISK_MAX && !realisticLax) {
    return 'subagent';
  }
  return safeExec('implement');
}

export function chooseOptimalAction(O, legal, opts = {}) {
  const legalIds = normalizeLegal(legal);
  if (!legalIds.length) return null;

  const policy = getObsPolicy(O);
  const mode = opts.mode || 'optimal'; // 'optimal' | 'cautious' | 'risky' | 'realistic'
  const allowHack = mode === 'risky';
  const pick = (id) => pickSafe(legalIds, id, allowHack);

  // Secret Boss Arena (Dark Matt · The Rulemaker)
  if (O && O.boss) return chooseBossOptimalAction(O, legalIds);

  // Free Run map fork & post-boss Overtime decision
  if (O.runActive && O.runPhase === 'map') return chooseRunMapAction(O, legalIds, mode, opts, pick);
  if (O.runActive && O.runPhase === 'overtime_choice') {
    const targetOt = Number(opts.targetOvertimeDays ?? 0);
    if ((O.overtimeDay || 0) < targetOt && has(legalIds, 'enter_overtime')) return 'enter_overtime';
    return pick('finish_run');
  }

  // Mid-stage /code-review tactical choice
  if (O.pendingReviewChoice) return chooseReviewAction(O, legalIds, policy, mode, pick);

  // Campaign workshop & modal choice branches (analytics, release, billing, glossary, wayfinder)
  const workshopAction = chooseWorkshopSpecialAction(O, legalIds, opts, pick);
  if (workshopAction !== null) return workshopAction;

  // Retro window
  if (O.retroWindow) return chooseRetroAction(O, legalIds, policy, mode, opts, pick);

  // Stage tactical context + priority cascade: emergency -> prep/planning -> build
  const ctx = buildStageSolverContext(O, legalIds, policy, mode, opts, pick);

  const emergencyAction = chooseEmergencyOrModeSlipAction(O, legalIds, ctx);
  if (emergencyAction !== null) return emergencyAction;

  const prepAction = choosePreparationAndPlanningAction(O, legalIds, ctx);
  if (prepAction !== null) return prepAction;

  if (O.multiTicket) return chooseMultiTicketBuildAction(O, legalIds, ctx);
  return chooseSingleTicketBuildAction(O, legalIds, ctx);
}

export default { CURSED_RETRO_SET, inferBossCounterFromObservation, chooseBossOptimalAction, chooseOptimalAction };
