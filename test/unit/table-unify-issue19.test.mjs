import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';

import GAME_RULES, { getViewModel } from '../../public/play/rules.js';
import { buildUnifiedActionForecast } from '../../public/play/forecast.js';
import { loadKernel, startRun, startDaily } from './_helpers.mjs';

const playDir = path.resolve(new URL('../../public/play', import.meta.url).pathname);

test('Issue #19: #side-mode-bridge-modal is completely removed across HTML, CSS, JS, and i18n', () => {
  const files = [
    'index.html',
    'layout.css',
    'ui-shared.js',
    'main.js',
    'board-ui.js',
    'modals-ui.js',
    'disclosures.js',
    'storage.js',
    'i18n/en.json',
    'i18n/zh.json',
    'i18n/ru.json',
  ];
  for (const rel of files) {
    const content = readFileSync(path.join(playDir, rel), 'utf8');
    assert.equal(/side-mode-bridge|sideModeBridge|seenSideModeBridge/i.test(content), false, `${rel} must not contain side-mode-bridge references`);
  }
});

test('Issue #19: Open Run & Daily Grill expose autoShelfTrack while preserving stageGoals=null, and populate clearSummary', () => {
  const { api: runApi } = loadKernel();
  startRun(runApi, 42);
  assert.equal(runApi.step('choose_node_0'), true);
  for (const loc of ['en', 'zh', 'ru']) {
    const vm = getViewModel(runApi.state(), loc);
    assert.equal(vm.mission.stageGoals, null, `${loc}: Open Run must keep ship_week stageGoals null`);
    assert.equal(vm.mission.shelfTrack, null, `${loc}: Open Run must keep Stage 1 tutorial shelfTrack null`);
    assert.ok(vm.mission.autoShelfTrack && vm.mission.autoShelfTrack.isAutoTrack, `${loc}: Open Run must expose autoShelfTrack`);
    assert.ok(vm.mission.autoShelfTrack.steps.length >= 1, `${loc}: Open Run autoShelfTrack must have >=1 step`);
    assert.ok(vm.mission.autoShelfTrack.steps.some((s) => s.active || s.done), `${loc}: autoShelfTrack must highlight an active/done step`);
  }

  // Daily Grill autoShelfTrack & clearSummary
  const { api: dailyApi } = loadKernel();
  startDaily(dailyApi, '2026-06-15');
  for (const loc of ['en', 'zh', 'ru']) {
    const vm = getViewModel(dailyApi.state(), loc);
    assert.equal(vm.mission.stageGoals, null, `${loc}: Daily Grill must keep ship_week stageGoals null`);
    assert.equal(vm.mission.shelfTrack, null, `${loc}: Daily Grill must keep Stage 1 tutorial shelfTrack null`);
    assert.ok(vm.mission.autoShelfTrack && vm.mission.autoShelfTrack.isAutoTrack, `${loc}: Daily Grill must expose autoShelfTrack`);
    assert.ok(vm.mission.autoShelfTrack.steps.length >= 1, `${loc}: Daily autoShelfTrack must have >=1 step`);
  }

  // Collapsible /clear preview populates clearSummary in roguelite modes too
  const S = dailyApi.state();
  S.contextK = 48;
  S.stack = [{ id: 'blk-1', label: 'Brief', tokensK: 48, kind: 'work', noise: false }];
  const fc = buildUnifiedActionForecast(GAME_RULES, S, 'clear', { locale: 'en' });
  assert.ok(fc && fc.tooltip && fc.tooltip.clearSummary, 'Daily Grill /clear forecast must populate clearSummary');
  assert.ok(fc.tooltip.lossWarning.length > 0, 'Daily Grill /clear forecast must populate lossWarning');
});

test('Issue #19: Open Run /retro offers legal 0h retro_skip that advances cleanly without installing a guardrail', () => {
  const { api } = loadKernel();
  startRun(api, 19);
  assert.equal(api.step('choose_node_0'), true);
  const S = api.snapshot();
  S.mission.retroWindow = true;
  S.mission.retroCleared = false;
  S.hoursLeft = 0;
  api.restore(S);
  const legalBefore = api.legalActions().map((a) => a.id);
  assert.ok(legalBefore.includes('retro_skip'), `Run /retro before /clear must offer retro_skip, got ${legalBefore}`);
  const hpBefore = S.repoHealth;
  const chipsBefore = S.shelf.retroChips.length;
  assert.equal(api.step('retro_skip'), true, 'retro_skip must succeed in Open Run /retro');
  assert.equal(api.state().mission.retroWindow, false, 'retro_skip must exit /retro');
  assert.equal(api.state().repoHealth, hpBefore, 'retro_skip must not penalize Repo Health');
  assert.equal(api.state().shelf.retroChips.length, chipsBefore, 'retro_skip must not install a guardrail');
});
