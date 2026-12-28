import assert from 'node:assert/strict';
import {
  readFileSync,
} from 'node:fs';
import vm from 'node:vm';
import {
  GAME_RULES,
  RETRO_UPGRADES,
  dateToDailySeed,
  legalActionIds,
  observe,
} from '../../public/play/rules.js';
import {
  STAGE_SLOTS,
  buildScenarioStage,
} from '../../public/play/scenarios.js';
import * as SCENARIOS_MOD from '../../public/play/scenarios.js';
import { mulberry32Step } from '../../public/play/domain-core.js';

const KERNEL_SCRIPT = new vm.Script(
  readFileSync(new URL('../../public/play/ga-kernel.js', import.meta.url), 'utf8'),
  { filename: 'ga-kernel.js' },
);

export function loadKernel() {
  const sandbox = { window: {}, globalThis: {} };
  sandbox.globalThis = sandbox;
  KERNEL_SCRIPT.runInNewContext(sandbox);
  const kernel = sandbox.window.GAKernel(GAME_RULES);
  return { kernel, api: kernel.api, rules: GAME_RULES };
}

export function makeRng(seed) {
  let rng = Math.imul(seed >>> 0, 2654435761) >>> 0;
  return {
    get state() { return rng; },
    rand() {
      const step = mulberry32Step(rng);
      rng = step.state;
      return step.value;
    },
  };
}

export function startCampaign(api, seed, options = {}) {
  const rng = makeRng(seed);
  const st = {
    _rng: rng.state,
    seed,
    turn: 0,
    log: [],
    ...GAME_RULES.makeCampaignState(seed, { rand: () => rng.rand() }, options),
  };
  st._rng = rng.state;
  api.restore(st);
}

export function startRun(api, seed, options = {}) {
  const rng = makeRng(seed);
  const st = {
    _rng: rng.state,
    seed,
    turn: 0,
    stepSeq: 0,
    log: [],
    ...GAME_RULES.makeRunState(seed, { rand: () => rng.rand() }, options),
  };
  st._rng = rng.state;
  api.restore(st);
}

export function startDaily(api, dateStr, options = {}) {
  const seed = dateToDailySeed(dateStr);
  const rng = makeRng(seed);
  const st = {
    _rng: rng.state,
    seed,
    turn: 0,
    log: [],
    ...GAME_RULES.makeDailyState(dateStr, { rand: () => rng.rand() }, options),
  };
  st._rng = rng.state;
  api.restore(st);
}

export function jumpV2Stage(api, seed, levelIndex, options = {}) {
  const rng = makeRng(seed);
  const st = {
    _rng: rng.state,
    seed,
    turn: 0,
    log: [],
    ...GAME_RULES.makeLevelState(seed, levelIndex, { rand: () => rng.rand() }, options),
  };
  st._rng = rng.state;
  api.restore(st);
}

// Retargeting helper for roguelite_v1 (Free Run) unit tests after ADR 0010 mode isolation.
export function makeRogueliteStageState(seed, levelIndex = 0, options = {}) {
  const rng = makeRng(seed);
  const runSt = GAME_RULES.makeRunState(seed, { rand: () => rng.rand() }, options);
  const slot = STAGE_SLOTS[Math.max(0, Math.min(STAGE_SLOTS.length - 1, levelIndex))];
  const scenario = SCENARIOS_MOD.pickScenarioForSlot(slot, () => rng.rand(), {
    campaignRunCount: options.campaignRunCount || 0,
    variedEnv: false,
    recentScenarios: options.recentScenarios || [],
  });
  const tierCfg = { totalStages: 10, startHealth: 100, extraHours: 0, tokenJitter: 0 };
  const mission = buildScenarioStage(slot, scenario, tierCfg, () => rng.rand(), {
    campaignRunCount: options.campaignRunCount || 0,
    variedEnv: false,
    jitter: 0,
    maxComplications: 0,
  });
  if (options.useFullSkills !== false) {
    mission.num = options.stageNum ?? 10;
  }
  const stack = JSON.parse(JSON.stringify(mission.startStack || []));
  const contextK = stack.reduce((sum, b) => sum + (b.tokensK || 0), 0);
  const preloadedChips = options.preloadChips
    ? RETRO_UPGRADES.filter((c) => !c.cursed).slice(0, Math.min(4, levelIndex)).map((c) => c.id)
    : runSt.shelf.retroChips;
  const isNight = !mission.jargonFog
    && !mission.backlogChaos
    && !mission.bugActive
    && !mission.externalUnknown
    && !mission.stakeholderBlocked
    && !mission.epicScale
    && !mission.uiFog
    && (!mission.needsGrill || mission.grilled)
    && (!mission.multiTicket || mission.ticketsDone);
  const st = {
    ...runSt,
    mode: 'run',
    stage: levelIndex,
    shift: isNight ? 'night' : 'day',
    mission,
    stack,
    contextK,
    tokens: contextK,
    hoursLeft: mission.hoursBudget,
    hoursLimit: mission.hoursBudget,
    turnsLeft: mission.hoursBudget,
    turnLimit: mission.hoursBudget,
    shelf: {
      ...runSt.shelf,
      docsAgents: levelIndex > 0,
      glossary: levelIndex > 0,
      adrCount: levelIndex > 0 ? 1 : 0,
      retroChips: preloadedChips.slice(),
      collectedRetroChips: preloadedChips.slice(),
    },
    repo: {
      ...runSt.repo,
      configured: levelIndex > 0,
      glossary: levelIndex > 0,
      adrCount: levelIndex > 0 ? 1 : 0,
      retroChips: preloadedChips.slice(),
    },
    run: {
      ...runSt.run,
      active: true,
      phase: 'stage',
      day: options.runDay ?? Math.min(5, Math.max(1, levelIndex + 1)),
    },
  };
  return st;
}

export function jumpRogueliteStage(api, seed, levelIndex = 0, options = {}) {
  const rng = makeRng(seed);
  const st = {
    _rng: rng.state,
    seed,
    turn: 0,
    log: [],
    ...makeRogueliteStageState(seed, levelIndex, options),
  };
  st._rng = rng.state;
  api.restore(st);
}

export function startBoss(api, seed, options = {}) {
  const rng = makeRng(seed);
  const st = {
    _rng: rng.state,
    seed,
    turn: 0,
    log: [],
    ...GAME_RULES.makeBossState(seed, { rand: () => rng.rand() }, options),
  };
  st._rng = rng.state;
  api.restore(st);
}

export function stepAllViaKernel(api, actions, label = 'stepAllViaKernel') {
  for (const act of actions) {
    const id = typeof act === 'string' ? act : act.id;
    assert.equal(api.step(act), true, `${label}: expected action "${id}" to be accepted`);
  }
}

export function resetSandbox(api, seed, levelKnowledge = 10, options = {}) {
  startCampaign(api, seed, options);
  const s = api.state();
  s.mission.tutorial = false;
  s.mission.num = levelKnowledge;
  api.restore(s);
}

export function publicLegal(api) {
  return api.legalActions().map((a) => ({ id: a.id, idle: Boolean(a.idle) }));
}

export function runBalanceEpisode(S, policyFn, maxSteps = 260, opts = {}) {
  S.turn = S.turn || 0;
  const allowRetry = Boolean(opts && opts.allowRetry);
  const maxRetries = Number(opts && opts.maxRetries != null ? opts.maxRetries : 1);
  let steps = 0;
  const actionCounts = {};
  let peakTokens = S.contextK || 0;
  let stageHoursSum = 0;
  let entrySnap = allowRetry ? structuredClone(S) : null;
  let prevSpareTotal = (S.trail && S.trail.spareHoursTotal) || 0;
  let stageBounced = false;
  const stageSpares = [];
  while (GAME_RULES.status(S) === 'playing' && steps < maxSteps) {
    const O = observe(S);
    const legal = legalActionIds(S);
    if (!legal.length) break;
    const act = policyFn({ observation: O, legal, state: S });
    assert.ok(legal.includes(act), `Policy returned illegal action "${act}" (legal: ${legal.join(', ')})`);
    actionCounts[act] = (actionCounts[act] || 0) + 1;
    const prevCleared = S.stagesCleared;
    const prevNum = S.mission ? S.mission.num : 0;
    const prevBounces = (S.trail && S.trail.reviewBounces) || 0;
    const preHours = S.hoursLeft;
    const action=GAME_RULES.actions(S).find(a=>a.id===act);
    GAME_RULES.apply(S, action);
    if (!S.rolledBack && action.consumesTurn!==false) S.turn += 1;
    if (((S.trail && S.trail.reviewBounces) || 0) > prevBounces) stageBounced = true;
    if (S.contextK > peakTokens) peakTokens = S.contextK;
    if (S.stagesCleared > prevCleared) {
      stageHoursSum += preHours;
      const curSpareTotal = (S.trail && S.trail.spareHoursTotal) || 0;
      stageSpares.push({ num: prevNum, spare: curSpareTotal - prevSpareTotal, bounced: stageBounced });
      prevSpareTotal = curSpareTotal;
      stageBounced = false;
      if (allowRetry) entrySnap = structuredClone(S);
    } else if (allowRetry && GAME_RULES.status(S) === 'lost' && (S.stageRetries || 0) < maxRetries && entrySnap) {
      const retry = structuredClone(entrySnap);
      GAME_RULES.preserveMonotonicRunFlags(retry, S, { recordRetry: true, retryStageNum: S.mission ? S.mission.num : 1 });
      Object.assign(S, retry);
      stageBounced = false;
    }
    steps += 1;
  }
  const st = GAME_RULES.status(S);
  assert.notStrictEqual(st, 'playing', `Balance episode did not terminate within ${maxSteps} steps`);
  const rankObj = GAME_RULES.computeRank(S, 'en');
  return {
    status: st,
    steps,
    rank: rankObj.rank,
    score: rankObj.score,
    hp: S.repoHealth,
    denisHacksUsed: (S.trail && S.trail.denisHacksUsed) || 0,
    tornadoHits: (S.trail && S.trail.tornadoHits) || 0,
    reviewBounces: (S.trail && S.trail.reviewBounces) || 0,
    stageRetries: S.stageRetries || 0,
    retroChipsCount: (S.shelf && Array.isArray(S.shelf.retroChips)) ? S.shelf.retroChips.length : 0,
    daysCleared: (S.run && S.run.completedNodes) ? S.run.completedNodes.length : S.stagesCleared,
    bossDefeated: Boolean(S.run && S.run.bossDefeated),
    epilogue: S.epilogue ? S.epilogue.id : (st === 'won' ? GAME_RULES.computeEpilogueArchetype(S).id : null),
    peakTokens: Math.max(peakTokens, S.peakTokens || 0),
    stageHoursSum,
    stageSpares,
    actionCounts,
  };
}

/**
 * Shared deterministic real-kernel Free Run / Overtime episode simulator.
 * Runs exclusively through GAKernel (`loadKernel` + `startRun` + `api.step`),
 * asserts integer `S.turn` before and after every step, verifies step legality,
 * and uses real `retro_skip` when `skipAllRetro` is enabled.
 */
export function simulateFreeRunKernel(seed, {
  kernelSession = null,
  personaId = 'default',
  policyFn = null,
  maxSteps = 600,
  initChips = null,
  lockChips = false,
  skipAllRetro = false,
  onStepBefore = null,
  onStepAfter = null,
} = {}) {
  const session = kernelSession || loadKernel();
  const { kernel, api } = session;
  startRun(api, seed, { personaId });
  if (Array.isArray(initChips)) {
    kernel.S.shelf.retroChips = initChips.slice();
    kernel.S.shelf.collectedRetroChips = initChips.slice();
  }
  assert.equal(Number.isInteger(kernel.S.turn), true, `Seed ${seed}: initial S.turn must be an integer`);
  let steps = 0;
  while (api.status() === 'playing' && steps < maxSteps) {
    const S = kernel.S;
    if (lockChips && S.mission && S.mission.debtAuditCleanEntry) {
      S.mission.debtAuditCleanEntry = false;
    }
    const O = observe(S);
    const legal = legalActionIds(S);
    if (!legal.length) break;
    if (typeof onStepBefore === 'function') onStepBefore({ S, O, legal, steps });
    const act = (skipAllRetro && O.retroWindow)
      ? (legal.includes('retro_skip') ? 'retro_skip' : legal[0])
      : policyFn({ observation: O, legal, state: S });
    assert.ok(
      legal.includes(act),
      `Seed ${seed} step ${steps}: policy returned illegal action "${act}" (legal: ${legal.join(', ')})`,
    );
    assert.equal(
      api.step(act),
      true,
      `Seed ${seed} step ${steps}: kernel rejected legal action "${act}"`,
    );
    assert.equal(
      Number.isInteger(kernel.S.turn),
      true,
      `Seed ${seed} step ${steps}: S.turn must remain an integer (got ${kernel.S.turn})`,
    );
    if (typeof onStepAfter === 'function') onStepAfter({ S: kernel.S, act, steps });
    steps += 1;
  }
  return { S: kernel.S, api, status: api.status(), steps };
}
