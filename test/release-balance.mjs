// Match the December pre-release audit. Each alternative forks the same kernel snapshot.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { GAME_RULES, legalActionIds, observe, selectFocusedTable } from '../public/play/rules.js';
import { makePolicy } from '../agents/policy.mjs';

const context = { window: {} };
runInNewContext(readFileSync(new URL('../public/play/ga-kernel.js', import.meta.url), 'utf8'), context);
const makeKernel = () => context.window.GAKernel(GAME_RULES);
const optimal = makePolicy();
const choose = state => optimal({ observation: observe(state), legal: legalActionIds(state) });
const stages = Array.from({ length: 10 }, (_, i) => ({ stage: i + 1, trials: 0, lost: 0, deferred: 0 }));
const base = makeKernel();
const fork = makeKernel();
for (let seed = 400300; seed < 400364; seed++) {
  base.api.reset(seed);
  while (base.api.status() === 'playing') {
    assert.ok(base.S.stepSeq < 160);
    const { mission } = base.S;
    const ideal = choose(base.S);
    if (!mission.retroWindow && !mission.pendingReviewChoice) {
      const legal = legalActionIds(base.S);
      const hand = mission.pendingGlossaryChoice || mission.pendingWayfinderChoice
        ? legal : selectFocusedTable(base.S).focusIds.filter(id => legal.includes(id));
      for (const alternative of hand.filter(id => id !== ideal)) {
        const stats = stages[mission.num - 1];
        stats.trials++;
        fork.api.restore(base.S);
        assert.ok(fork.api.step(alternative));
        for (let step = 1; fork.api.status() === 'playing' && fork.S.mission.num === mission.num
          && !fork.S.mission.retroWindow; step++) {
          // An explicit hold is a continuation point, not a win or an instruction
          // to spend the remaining hours on a second build.
          if (fork.S.mission.release?.decision?.outcome === null) {
            assert.equal(fork.S.mission.release.launched, false);
            stats.deferred++;
            break;
          }
          assert.ok(step < 64, `stalled after ${alternative} on seed ${seed}`);
          assert.ok(fork.api.step(choose(fork.S)));
        }
        if (fork.api.status() === 'lost') stats.lost++;
      }
    }
    assert.ok(base.api.step(ideal));
  }
  assert.equal(base.api.status(), 'won');
  assert.equal(base.S.mission.release.launched, 'pilot');
}
const trials = stages.reduce((n, s) => n + s.trials, 0);
const lost = stages.reduce((n, s) => n + s.lost, 0);
console.log(JSON.stringify({ seeds: [400300, 400363], trials, lost, stages }, null, 2));
// Acts 2-3 expand focused hand from 3 to 4-5 cards (increasing single-deviation trial breadth),
// while Act 1 (Stages 1-3) remains forgiving and Act 3 (Stages 8-9) carries real single-deviation tension.
assert.ok(trials >= 9000 && trials <= 11000, `Expected 9000..11000 trials with expanded Acts 2-3 hands, got ${trials}`);
assert.equal(stages[0].lost + stages[1].lost + stages[2].lost, 0, 'Act 1 (Stages 1-3) single deviations must stay forgiving');
assert.ok(stages[7].lost > 0 && stages[8].lost > 0, 'Act 3 (Stages 8-9) must have real single-deviation deadline tension');
assert.ok(lost > 0 && lost <= 250, `Total single-deviation losses must stay in calibrated corridor (got ${lost})`);
assert.equal(stages[9].deferred, 256);

// Extended Issue #32 coverage: alternative workshop targets & Stage 10 post-defer paths (15h budget)
{
  const cautious = makePolicy('cautious');
  const chooseCautious = state => cautious({ observation: observe(state), legal: legalActionIds(state) });

  // 1. Optimal & cautious both win cleanly on 15h Stage 10 budget
  for (const [label, picker] of [['optimal', choose], ['cautious', chooseCautious]]) {
    const k = makeKernel();
    k.api.reset(400300);
    for (let step = 0; k.api.status() === 'playing'; step++) {
      assert.ok(step < 160, `${label} stalled at step ${step}`);
      assert.ok(k.api.step(picker(k.S)));
    }
    assert.equal(k.api.status(), 'won', `${label} must win cleanly on 15h Stage 10`);
    assert.equal(k.S.mission.hoursBudget, 15, 'Stage 10 budget must be 15h');
    assert.equal(k.S.mission.release.launched, 'pilot', `${label} must launch pilot`);
  }

  // 2. Alternative Act 2-3 targets exercise distinct branches without stalling
  const altChecks = [
    { stage: 6, act: 'grill', target: 'allow_b' },
    { stage: 7, act: 'wayfinder_pick_lag', target: 'instant' },
    { stage: 7, act: 'wayfinder_pick_lag', target: 'daily' },
    { stage: 8, act: 'questionnaire', target: 'irina-brief' },
    { stage: 8, act: 'questionnaire', target: 'denis' },
    { stage: 8, act: 'grill', target: 'new' },
    { stage: 10, act: 'prototype', target: 'short-path' },
  ];
  let altOutcomes = 0;
  for (const check of altChecks) {
    const k = makeKernel();
    k.api.reset(400305);
    let injected = false;
    for (let step = 0; k.api.status() === 'playing'; step++) {
      assert.ok(step < 160, `alt target ${check.act}(${check.target}) stalled`);
      const legal = k.api.legalActions();
      const match = !injected && k.S.mission.num === check.stage
        && legal.find(a => a.id === check.act && a.targets?.some(t => t.target === check.target));
      if (match) {
        injected = true;
        assert.ok(k.api.step({ id: check.act, target: check.target }));
        continue;
      }
      assert.ok(k.api.step(choose(k.S)));
    }
    assert.ok(injected, `Must encounter ${check.act}(${check.target}) on Stage ${check.stage}`);
    assert.ok(['won', 'lost'].includes(k.api.status()));
    altOutcomes++;
  }
  assert.equal(altOutcomes, altChecks.length);

  // 3. Post-defer paths on Stage 10: (a) defer -> prepare with remaining hours upgrades to pilot without solver loop;
  //    (b) defer at 0h with demo-only scope exits via terminal postpone without duplicating materials.
  const reachDemoScopeDecision = (seed) => {
    const k = makeKernel();
    k.api.reset(seed);
    while (k.api.status() === 'playing' && k.S.mission.num < 10) {
      assert.ok(k.api.step(choose(k.S)));
    }
    // Build a demo-only candidate cleanly on Stage 10
    for (const move of [
      'questionnaire', 'research', 'clear', 'wayfinder', 'prototype',
      { id: 'wayfinder_pick_audience', target: 'demo' }, 'to-spec', 'to-tickets', 'implement-spec',
    ]) {
      assert.ok(k.api.step(move), `demo-scope setup failed on ${JSON.stringify(move)}`);
    }
    while (k.S.mission.release?.demo?.scene !== 'decision') {
      assert.ok(k.api.step('begin-demo'));
    }
    return k;
  };

  // (a) Post-defer -> prepare with 4h remaining: solver finishes upgraded pilot without looping on resume
  const kUpgrade = reachDemoScopeDecision(400310);
  kUpgrade.S.hoursLeft = 4;
  assert.ok(kUpgrade.api.step({ id: 'begin-demo', target: 'defer' }));
  assert.ok(kUpgrade.api.step({ id: 'begin-demo', target: 'prepare' }));
  let postSteps = 0;
  while (kUpgrade.api.status() === 'playing') {
    assert.ok(++postSteps < 32, 'solver must not loop on begin-demo(resume) after defer -> prepare');
    assert.ok(kUpgrade.api.step(choose(kUpgrade.S)));
  }
  assert.equal(kUpgrade.api.status(), 'won');
  assert.equal(kUpgrade.S.mission.release.launched, 'pilot');
  assert.equal(kUpgrade.S.mission.release.decision.outcome, 'controlled');

  // (b) Post-defer at 0h with no ready launch scope: terminal postpone exits cleanly & never duplicates materials
  const kZero = reachDemoScopeDecision(400311);
  kZero.S.hoursLeft = 0;
  assert.ok(kZero.api.step({ id: 'begin-demo', target: 'defer' }));
  const matCountAfterDefer = kZero.S.project.materials.length;
  assert.ok(kZero.api.step({ id: 'begin-demo', target: 'revise' }));
  assert.ok(kZero.api.step({ id: 'begin-demo', target: 'defer' }));
  assert.equal(kZero.S.project.materials.length, matCountAfterDefer, 'Repeated defer must not duplicate RELEASE-100/next');
  const zeroTargets = kZero.api.legalActions().find(a => a.id === 'begin-demo').targets.map(t => t.target);
  assert.ok(zeroTargets.includes('postpone'), `0h demo decision must offer terminal postpone (got ${JSON.stringify(zeroTargets)})`);
  assert.ok(kZero.api.step({ id: 'begin-demo', target: 'postpone' }));
  assert.equal(kZero.api.status(), 'won');
  assert.equal(kZero.S.mission.release.decision.outcome, 'stopped');
  assert.equal(kZero.S.mission.release.decision.blocker, 'hours');
}
