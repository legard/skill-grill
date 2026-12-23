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
// v3 has no second diagnosis and no second interview after recording receipt
// terms. The demo interactions are free. See qa/campaign-balance-v3.md.
// Continuing the second verified ticket omits one optional clear each
// on Monday morning (128 alternatives) and afternoon (64 alternatives).
assert.equal(trials, 6720);
assert.ok(lost <= 47 && stages[8].lost === lost);
assert.equal(stages[9].deferred, 256);
