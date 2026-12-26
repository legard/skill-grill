// Reproduce the paired campaign subset of the pre-v3 survey. The legacy
// results (including Free Run and Daily Grill) are never opened for writing.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { GAME_RULES, observe } from '../public/play/rules.js';
import { makePolicy } from '../agents/policy.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseOutPath(argv = process.argv.slice(2)) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--out=')) {
      const value = arg.slice('--out='.length).trim();
      return path.resolve(value || path.join(REPO_ROOT, '.tmp', 'campaign-balance-v3.json'));
    }
    if (arg === '--out') {
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) return path.resolve(next);
      return path.join(REPO_ROOT, '.tmp', 'campaign-balance-v3.json');
    }
  }
  return null;
}

const context = { window: {} };
runInNewContext(readFileSync(new URL('../public/play/ga-kernel.js', import.meta.url), 'utf8'), context);
const choose = makePolicy();
const modes = { campaign: {}, repeat: { campaignRunCount: 2 }, env: { variedEnv: true } };

function start(seed, options = {}) {
  const kernel = context.window.GAKernel({
    ...GAME_RULES,
    init: (seed, tools) => GAME_RULES.makeCampaignState(seed, tools, options),
  });
  kernel.api.reset(seed);
  return kernel;
}

// A stage transition installs the next budget immediately. Use the charged
// action at that boundary. At all other times read the actual balance.
function play(kernel, manual, { stopBefore = 11, orders = [] } = {}) {
  const { api } = kernel;
  const stages = [];
  for (let n = 0; api.status() === 'playing' && kernel.S.mission.num < stopBefore; n++) {
    const { S } = kernel;
    const { mission, hoursLeft } = S;
    assert.ok(n < 160, 'stalled on '+S.seed+' '+mission.scenarioId);
    if (stages.at(-1)?.id !== mission.scenarioId) {
      stages.push({ id: mission.scenarioId, route: [], hours: hoursLeft });
    }
    const legal = api.legalActions().filter(a => manual || a.id !== 'subagent');
    const id = orders[n] ?? choose({ observation: observe(S), legal });
    const action = legal.find(a => a.id === id);
    assert.ok(action && api.step(id), S.seed+' '+mission.scenarioId+' '+id);
    const stage = stages.at(-1);
    stage.route.push(id === 'begin-demo' ? '@'+action.target : id);
    stage.hours = S.mission.num === mission.num ? S.hoursLeft : hoursLeft - action.hours;
    assert.ok(stage.hours >= 0);
  }
  const { S } = kernel;
  const r = S.mission.release;
  const outcome = api.status() !== 'won' ? api.status() : r ? r.decision?.outcome : 'variant';
  const route = stages.flatMap(s => s.route);
  const count = id => route.filter(x => x === id).length;
  return { stages, turns: S.turn, calls: count('subagent'), fixes: count('review_fix'),
    clears: count('clear'), compacts: count('compact'), overflow: S.trail.tornadoHits,
    returns: S.trail.reviewBounces, outcome, launched: r?.launched,
    scenes: r?.demo?.completed, report: r?.report };
}

const pairs = [];
const summary = [];
for (const [mode, options] of Object.entries(modes)) {
  for (let seed = 1001; seed <= 1064; seed++) {
    const manual = play(start(seed, options), true);
    const direct = play(start(seed, options), false);
    assert.equal(direct.calls, 0);
    assert.ok(manual.calls >= 2);
    const changed = [];
    const hoursDelta = [];
    for (const [i, stage] of manual.stages.entries()) {
      const other = direct.stages[i];
      assert.equal(stage.id, other.id);
      if (stage.route.join(' ') !== other.route.join(' ')) changed.push(i+1);
      hoursDelta.push(stage.hours - other.hours);
    }
    for (const run of [manual, direct]) {
      const label = mode+' '+seed;
      assert.equal(run.stages.length, 10, label);
      if (run.stages[9].id === 'pay-friday-boss') {
        assert.equal(run.launched, 'pilot', label);
        assert.equal(run.outcome, 'controlled', label);
        assert.ok(run.report && run.scenes.includes('refund'), label);
        if (mode === 'campaign') assert.equal(run.scenes.length, 5);
      } else {
        assert.equal(mode, 'env', `${label}: non-env campaign replay must reach pay-friday-boss`);
        assert.equal(run.outcome, 'variant', label);
      }
    }
    pairs.push({ mode, seed, manual, direct, changed, hoursDelta,
      overflowDelta: manual.overflow - direct.overflow, returnsDelta: manual.returns - direct.returns });
  }
  for (const reader of ['manual','direct']) {
    const runs = pairs.filter(p => p.mode === mode).map(p => p[reader]);
    const scenarios = new Set(runs.flatMap(run => run.stages.map(s => s.id)));
    assert.equal(scenarios.size, mode === 'campaign' ? 10 : mode === 'repeat' ? 31 : 40);
    const sum = f => runs.reduce((n, run) => n + Number(f(run)), 0);
    const totals = Object.fromEntries(['calls','clears','compacts','overflow','returns','fixes']
      .map(key => [key, sum(r => r[key])]));
    summary.push({ mode, reader, scenarios: scenarios.size, ...totals,
      controlled: sum(r => r.outcome === 'controlled'), debt: sum(r => r.outcome === 'debt'),
      stopped: sum(r => r.outcome === 'stopped'), variants: sum(r => r.outcome === 'variant'),
      hours: runs[0].stages.map((_, i) => sum(r => r.stages[i].hours)) });
  }
}
console.table(summary);
const kernel = start(1000);
play(kernel, true, { stopBefore: 6 });
const fork = kernel.api.snapshot();
const debt = {};
for (const policy of ['AccessGuard', 'local']) {
  kernel.api.restore(fork);
  const orders = policy === 'local' ? ['research','clear','implement'] : ['research','clear','arch','grill','implement'];
  debt[policy] = play(kernel, true, { orders });
  assert.equal(kernel.S.project.access.policy, policy);
  assert.equal(debt[policy].launched, 'pilot');
}
assert.equal(debt.AccessGuard.outcome, 'controlled');
assert.equal(debt.local.outcome, 'debt');
assert.deepEqual(debt.AccessGuard.stages.at(-1).route, debt.local.stages.at(-1).route);
assert.equal(debt.AccessGuard.stages.at(-1).hours - debt.local.stages.at(-1).hours, 1);

// Two consecutive campaign runs with real recentScenarios history both reach release+demo and diverge (controlled vs debt)
const seq1 = start(1000, { campaignRunCount: 0, recentScenarios: [] });
const seq1Run = play(seq1, true);
assert.equal(seq1Run.outcome, 'controlled');
const seq2 = start(1001, { campaignRunCount: 1, recentScenarios: seq1.S.playedScenarios.slice() });
play(seq2, true, { stopBefore: 6 });
const seq2Run = play(seq2, true, { orders: ['research', 'clear', 'implement'] });
assert.equal(seq2.S.project.access?.policy, 'local');
assert.equal(seq2Run.launched, 'pilot');
assert.equal(seq2Run.outcome, 'debt');

const risks = [];
for (const [target, preflight, expected, expectedDeadline, withGuardrail] of [
  ['display', false, 0, 0, true],
  ['raw', false, 100, 0, false],
  ['raw', true, 45, 45, false],
  ['raw', true, 45, 0, true],
]) {
  const durations = {};
  let missed = 0;
  for (let seed = 1001; seed <= 1064; seed++) {
    const k = start(seed);
    play(k, true, { stopBefore: 9 });
    if (!withGuardrail) {
      k.S.shelf.retroChips = k.S.shelf.retroChips.filter((id) => id !== 'spec_fanout');
    }
    const { api } = k;
    for (const action of ['wait-what','subagent',{id:'grill', target},'to-spec','to-tickets']) assert.ok(api.step(action));
    const before = k.S.hoursLeft;
    if (preflight) assert.ok(api.step('subagent'));
    const build = api.legalActions().find(a => a.id === 'implement-spec');
    assert.equal(build.forecast.reviewRisk, expected);
    assert.equal(build.forecast.deadlineRisk, expectedDeadline);
    assert.ok(api.step(build));
    const fix = api.legalActions().find(a => a.id === 'review_fix');
    if (fix) assert.ok(api.step(fix));
    const duration = Number(preflight) + build.hours + (api.status() === 'lost' ? build.forecast.rework : fix?.hours || 0);
    if (duration > before) {
      assert.equal(api.status(), 'lost');
      missed++;
    } else assert.notEqual(api.status(), 'lost');
    durations[duration] = (durations[duration] || 0) + 1;
  }
  risks.push({target,preflight,withGuardrail,expected,expectedDeadline,durations,missed});
}
console.log(risks);
const outPath = parseOutPath();
if (outPath) {
  // Store each distinct sequence once. Every pair retains the complete route,
  // per-stage balances and verdict for each reader, including the demo targets.
  const routes = [];
  function compact(run) {
    const { stages, ...result } = run;
    const sequence = stages.map(s => s.route.join(' ')).join(' | ');
    if (!routes.includes(sequence)) routes.push(sequence);
    return { route: routes.indexOf(sequence), hours: stages.map(s => s.hours), ...result };
  }
  const rows = pairs.map(({ manual, direct, ...pair }) => JSON.stringify({
    ...pair, tasks: manual.stages.map(s => s.id), manual: compact(manual), direct: compact(direct),
  }));
  const data = JSON.stringify({ summary, debt, risks, routes }, null, 2);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath,
    data.slice(0,-2) + ',\n  "pairs": [\n    ' + rows.join(',\n    ') + '\n  ]\n}\n');
  console.log(`Wrote campaign balance report to ${outPath}`);
}
