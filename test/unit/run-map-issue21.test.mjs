import test from 'node:test';
import assert from 'node:assert/strict';

import { getViewModel } from '../../public/play/rules.js';
import { t as i18nT } from '../../public/play/i18n/index.js';
import { buildRunMapRouteHint } from '../../public/play/run-map-ui.js';
import { loadKernel, startRun } from './_helpers.mjs';

test('Issue #21: buildRunMapRouteHint generates localized route-tradeoff guidance across EN/ZH/RU for forks, low-HP audit, guardrail vs tempo, and Friday Boss', () => {
  const { api } = loadKernel();
  startRun(api, 42);

  for (const loc of ['en', 'zh', 'ru']) {
    const t = (key, vars) => i18nT(loc, key, vars);
    const vm = getViewModel(api.state(), loc);
    assert.equal(vm.run.phase, 'map');

    // Standard 2-fork hint
    const forkHint = buildRunMapRouteHint(vm, loc, t);
    assert.ok(forkHint.title.length > 0, `${loc}: hint title must be non-empty`);
    assert.ok(forkHint.advice.length > 10, `${loc}: hint advice must be non-empty`);
    assert.ok(forkHint.compareLine.includes('(1)') && forkHint.compareLine.includes('(2)'), `${loc}: compareLine must list both forks`);
    assert.equal(/\{[\w.-]+\}/.test(`${forkHint.title} ${forkHint.advice} ${forkHint.compareLine}`), false, `${loc}: no unresolved placeholders`);

    // Low HP + debt_audit synthetic view
    const lowHpVm = {
      ...vm,
      resources: { ...vm.resources, repoHealth: 55 },
      run: {
        ...vm.run,
        currentChoices: [
          { type: 'debt_audit', title: 'Audit', scenarioTitle: 'Audit', hoursBudget: 8, hasRetro: false, hazards: [] },
          { type: 'prod_bug', title: 'Bug', scenarioTitle: 'Bug', hoursBudget: 5, hasRetro: false, hazards: [{ label: 'H1' }] },
        ],
      },
    };
    const auditHint = buildRunMapRouteHint(lowHpVm, loc, t);
    assert.ok(auditHint.advice.includes('55%'), `${loc}: low-HP audit hint must cite current Repo Health`);

    // Guardrail vs tempo synthetic view
    const retroVm = {
      ...vm,
      resources: { ...vm.resources, repoHealth: 95 },
      synergies: [],
      maxRetroSlots: 4,
      run: {
        ...vm.run,
        currentChoices: [
          { type: 'prod_bug', title: 'Bug', scenarioTitle: 'Bug', hoursBudget: 5, hasRetro: false, hazards: [] },
          { type: 'product_feature', title: 'Feature', scenarioTitle: 'Feature', hoursBudget: 9, hasRetro: true, hazards: [] },
        ],
      },
    };
    const retroHint = buildRunMapRouteHint(retroVm, loc, t);
    assert.ok(retroHint.advice.includes('0/4'), `${loc}: guardrail-vs-tempo hint must cite guardrail slots`);

    // Single Friday Boss node
    const bossVm = {
      ...vm,
      run: {
        ...vm.run,
        currentChoices: [
          { type: 'friday_boss', title: 'Boss', scenarioTitle: 'Friday Boss', hoursBudget: 16, hasRetro: false, hazards: [] },
        ],
      },
    };
    const bossHint = buildRunMapRouteHint(bossVm, loc, t);
    assert.equal(bossHint.compareLine, '', `${loc}: single-node Friday Boss should omit 2-fork compareLine`);
    assert.ok(bossHint.advice.includes(`${vm.resources.repoHealth}%`), `${loc}: boss hint must cite Repo Health`);
  }
});
