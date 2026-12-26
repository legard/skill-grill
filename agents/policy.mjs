// Informed reference policy & Level 1 CI policy suite for «Скилл-Гриль» (Skill Grill).
// Plays Ship Week, 5-day branching Free Run + Overtime, Daily Grill, and Dark Matt Boss Arena
// using ONLY public observations (observe(S)) and legal actions via the unified pure solver.

import {
  CURSED_RETRO_SET,
  inferBossCounterFromObservation,
  chooseBossOptimalAction,
  chooseOptimalAction,
} from '../public/play/solver.js';

export {
  CURSED_RETRO_SET,
  inferBossCounterFromObservation,
  chooseBossOptimalAction,
  chooseOptimalAction,
};

function normalizeLegal(legal) {
  if (!Array.isArray(legal)) return [];
  return legal.map((a) => (typeof a === 'string' ? a : a?.id)).filter(Boolean);
}

const has = (ids, id) => ids.includes(id);
const pick = (ids, id) => (has(ids, id) ? id : ids[0]);

export function chooseAction(config = {}, { observation: O, legal }) {
  return chooseOptimalAction(O, legal, config || {});
}

export function chooseVibecodeAction(O, legal) {
  const ids = normalizeLegal(legal);
  if (!ids.length) return null;
  if (O.boss) return pick(ids, 'boss_vibecode');
  if (O.runActive && O.runPhase === 'map') return pick(ids, 'choose_node_0');
  if (O.runActive && O.runPhase === 'overtime_choice') return pick(ids, 'finish_run');
  if (O.pendingReviewChoice) return pick(ids, 'review_push');
  if (O.pendingGlossaryChoice) return pick(ids, 'glossary_vague');
  if (O.pendingWayfinderChoice) return ids.find((id) => id.startsWith('wayfinder_pick_')) || ids[0];
  if (O.retroWindow) return pick(ids, has(ids, 'retro_skip') ? 'retro_skip' : 'clear');
  if (has(ids, 'denis_hack')) return 'denis_hack';
  if (has(ids, 'implement-spec')) return 'implement-spec';
  if (has(ids, 'implement')) return 'implement';
  const wfDirect = ids.find((id) => id.startsWith('wayfinder_pick_'));
  if (wfDirect) return wfDirect;
  return ids[0];
}

export function chooseNoBoundariesAction(O, legal) {
  const ids = normalizeLegal(legal);
  if (!ids.length) return null;
  const filtered = ids.filter((id) => !['clear', 'compact', 'handoff', 'subagent'].includes(id));
  const useLegal = filtered.length > 0 ? filtered : ids;
  return chooseOptimalAction(O, useLegal, { mode: 'optimal' });
}

export function makePolicy(kind = 'optimal', opts = {}) {
  if (kind === 'vibecode') {
    return ({ observation: O, legal }) => chooseVibecodeAction(O, legal);
  }
  if (kind === 'no_boundaries') {
    return ({ observation: O, legal }) => chooseNoBoundariesAction(O, legal);
  }
  if (kind === 'firefighter_probe') {
    return ({ observation: O, legal }) => {
      const ids = normalizeLegal(legal);
      const tornadoHits = Number(O?.tornadoHits ?? O?.trail?.tornadoHits ?? 0);
      if (O && O.stage === 3 && tornadoHits === 0 && O.uiFog) {
        if ((O.contextK || 0) + 22 <= 145 && has(ids, 'grill') && !O.grilled) return 'grill';
        if ((O.contextK || 0) >= 100 && has(ids, 'to-spec')) return 'to-spec';
        if ((O.contextK || 0) >= 125 && has(ids, 'to-tickets')) return 'to-tickets';
        if ((O.contextK || 0) >= 122 && has(ids, 'prototype')) return 'prototype';
      }
      return chooseOptimalAction(O, ids, { mode: 'optimal', ...opts });
    };
  }
  if (kind === 'night_sprinter') {
    return ({ observation: O, legal }) => {
      const ids = normalizeLegal(legal);
      const retries = Number(O?.stageRetries ?? 0);
      // Controlled Stage 3 deadline burn on attempt 0 (for real "Retry Stage N" semantics with monotonic stageRetries)
      if (opts.triggerRetry && O && O.stage === 2 && retries === 0) {
        if (has(ids, 'clear')) return 'clear';
        if (has(ids, 'implement')) return 'implement';
      }
      return chooseOptimalAction(O, ids, { mode: 'optimal', ...opts });
    };
  }
  const probeMap = {
    optimal_no_retro: { mode: 'optimal', skipRetro: true },
    cautious_no_retro: { mode: 'cautious', skipRetro: true },
    debt_tax_cautious: { mode: 'cautious', skipRetro: true, d3Force: 'skip', d4Force: 'implement' },
    d1_grill: { mode: 'optimal', d1Force: 'grill' },
    d1_grill_me: { mode: 'optimal', d1Force: 'grill-me' },
    d3_arch: { mode: 'optimal', d3Force: 'arch' },
    d3_skip: { mode: 'optimal', d3Force: 'skip' },
    d4_implement: { mode: 'optimal', d4Force: 'implement' },
    d4_fanout: { mode: 'optimal', d4Force: 'implement-spec' },
  };
  const cfg = probeMap[kind]
    ? { ...probeMap[kind], ...opts }
    : { mode: kind, ...opts };
  return ({ observation: O, legal }) => chooseOptimalAction(O, legal, cfg);
}

export function makeBossPolicy(kind = 'optimal_smart', seed = 1) {
  let mistakesDone = 0;
  let vibecodeDone = false;
  return ({ observation: O, legal }) => {
    const ids = normalizeLegal(legal);
    const b = O && O.boss;
    const atk = b && b.currentAttack;
    const inferred = inferBossCounterFromObservation(O);
    if (kind === 'optimal_smart') return chooseBossOptimalAction(O, ids);
    if (kind === 'optimal_greedy') {
      if (has(ids, 'boss_super') && b.superCharge >= 100) return 'boss_super';
      if (atk && has(ids, inferred.counterId)) return inferred.counterId;
      return pick(ids, 'boss_guard');
    }
    if (kind === 'optimal_no_super') {
      if (atk && has(ids, inferred.counterId)) return inferred.counterId;
      return pick(ids, 'boss_guard');
    }
    if (kind === 'no_guard_optimal') {
      const noGuard = ids.filter((id) => id !== 'boss_guard');
      if (has(noGuard, 'boss_super') && b.superCharge >= 100) return 'boss_super';
      if (atk && has(noGuard, inferred.counterId)) return inferred.counterId;
      return noGuard.find((id) => id !== 'boss_vibecode') || noGuard[0];
    }
    if (kind.startsWith('mistake_')) {
      const wantM = Number(kind.split('_')[1]);
      if (mistakesDone < wantM && atk && !inferred.isFeint) {
        const wrong = ids.find((id) => id !== inferred.counterId && id !== 'boss_guard' && id !== 'boss_super' && id !== 'boss_vibecode');
        if (wrong) {
          mistakesDone += 1;
          return wrong;
        }
      }
      return chooseBossOptimalAction(O, ids);
    }
    if (kind === 'vibecode_once') {
      if (!vibecodeDone && b.round >= 2 && has(ids, 'boss_vibecode')) {
        vibecodeDone = true;
        return 'boss_vibecode';
      }
      return chooseBossOptimalAction(O, ids);
    }
    if (kind === 'guard_spam_plus_super') {
      if (has(ids, 'boss_super') && b.superCharge >= 100) return 'boss_super';
      return pick(ids, 'boss_guard');
    }
    if (kind === 'guard_spam_only') return pick(ids, 'boss_guard');
    if (kind === 'vibecode_spam') return pick(ids, 'boss_vibecode');
    if (kind === 'random_legal') {
      const idx = (seed + (b.round || 1) * 37) % ids.length;
      return ids[idx];
    }
    return ids[0];
  };
}

export default {
  CURSED_RETRO_SET,
  chooseAction,
  chooseOptimalAction,
  chooseVibecodeAction,
  chooseNoBoundariesAction,
  makePolicy,
  chooseBossOptimalAction,
  makeBossPolicy,
};
