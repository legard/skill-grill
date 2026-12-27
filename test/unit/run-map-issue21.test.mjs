import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';

import { getViewModel } from '../../public/play/rules.js';
import { t as i18nT } from '../../public/play/i18n/index.js';
import { buildRunMapRouteHint } from '../../public/play/run-map-ui.js';
import { loadKernel, startRun } from './_helpers.mjs';

const playDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);

test('Issue #21: Run Map preserves 2-column desktop shell, moves Run Build Summary into #bot-world, removes duplicate .story-row, and enables Ask Matt', () => {
  const html = readFileSync(path.join(playDir, 'index.html'), 'utf8');
  const layoutCss = readFileSync(path.join(playDir, 'layout.css'), 'utf8');
  const rogueliteCss = readFileSync(path.join(playDir, 'roguelite.css'), 'utf8');
  const boardJs = readFileSync(path.join(playDir, 'board-ui.js'), 'utf8');
  const mainJs = readFileSync(path.join(playDir, 'main.js'), 'utf8');

  // 1. #run-build-summary lives inside #bot-world; #run-map-hint-banner lives inside #run-map-panel
  const botStart = html.indexOf('id="bot-world"');
  const deskStart = html.indexOf('id="desk-world"');
  const summaryIdx = html.indexOf('id="run-build-summary"');
  assert.ok(summaryIdx > botStart && summaryIdx < deskStart, '#run-build-summary must live inside #bot-world');

  const mapStart = html.indexOf('id="run-map-panel"');
  const mapEnd = html.indexOf('</section>', mapStart);
  const mapHtml = html.slice(mapStart, mapEnd);
  assert.ok(mapHtml.includes('id="run-map-hint-banner"'), '#run-map-panel must include #run-map-hint-banner');
  assert.match(mapHtml, /id="run-map-build-bar"[^>]*\bhidden\b/, '#run-map-build-bar must be hidden by default');

  // 2. Desktop CSS preserves 2-column frame on #stage.in-run-map (no 2->1->2 jump)
  assert.equal(layoutCss.includes('#stage.in-run-map .app-shell { grid-template-columns: minmax(0, 1fr); }'), false, 'layout.css must not collapse #stage.in-run-map .app-shell to 1 column');
  assert.equal(layoutCss.includes('#stage.in-run-map .desk-world {\n    grid-column: 1 / -1;'), false, 'layout.css must not span #desk-world across 1 / -1 on map');
  assert.match(rogueliteCss, /@media \(min-width: 781px\)[\s\S]{0,80}\.run-map-build-bar\s*\{\s*display:\s*none;/, 'roguelite.css must hide redundant bottom #run-map-build-bar on desktop');

  // 3. board-ui.js keeps #bot-world visible on map, hides duplicate .story-row, and enables Ask Matt on map
  assert.match(boardJs, /if \(ui\.botWorld\) ui\.botWorld\.hidden = isBoss;/, 'board-ui.js must keep #bot-world visible during Run Map');
  assert.match(boardJs, /if \(ui\.storyRow\) ui\.storyRow\.hidden = \(isBoss && !appState\.hintData\) \|\| inRunMap;/, 'board-ui.js must hide duplicate .story-row during Run Map');
  assert.match(boardJs, /const hintBtnUnavailable = run\.active && run\.phase !== 'stage' && run\.phase !== 'map';/, 'board-ui.js must not disable #hint-btn on the Run Map');

  // 4. main.js stays strictly under 2500 lines
  const mainLines = mainJs.split('\n').length;
  assert.ok(mainLines < 2500, `main.js must remain < 2500 lines, got ${mainLines}`);
});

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
