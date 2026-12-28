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

test('Issue #19: Variant C unified layout, non-clipping #mode-strip, dark-theme contrast, and RU masthead hygiene', () => {
  const html = readFileSync(path.join(playDir, 'index.html'), 'utf8');
  const layoutCss = readFileSync(path.join(playDir, 'layout.css'), 'utf8');
  const cardsCss = readFileSync(path.join(playDir, 'cards-board.css'), 'utf8');
  const modalsCss = readFileSync(path.join(playDir, 'modals.css'), 'utf8');
  const boardJs = readFileSync(path.join(playDir, 'board-ui.js'), 'utf8');

  // Dedicated non-clipping #mode-strip houses #archive-day-pill, #daily-mod-banner, #overtime-mod-banner, #mid-event-banner, #jit-cue-banner
  const mastStart = html.indexOf('<header id="mast"');
  const mastEnd = html.indexOf('</header>', mastStart);
  assert.equal(html.slice(mastStart, mastEnd).includes('id="archive-day-pill"'), false, '#archive-day-pill must not live in #mast');
  const stripStart = html.indexOf('<section id="mode-strip"');
  const stripEnd = html.indexOf('</section>', stripStart);
  assert.ok(stripStart > 0 && stripEnd > stripStart, 'index.html must define #mode-strip');
  const stripHtml = html.slice(stripStart, stripEnd);
  for (const id of ['archive-day-pill', 'daily-mod-banner', 'overtime-mod-banner', 'mid-event-banner', 'jit-cue-banner']) {
    assert.ok(stripHtml.includes(`id="${id}"`), `#mode-strip must contain #${id}`);
  }

  // No silent max-height 224px/232px crop on .story-row, and no order: 1 putting #objects below #inspector-anchor
  assert.equal(layoutCss.includes('max-height: clamp(148px, 29vh, 232px)'), false, '.story-row must not hard-crop at 232px');
  assert.equal(layoutCss.includes('max-height: clamp(148px, 27.5vh, 224px)'), false, '.story-row must not hard-crop at 224px');
  assert.equal(cardsCss.includes('.desk-world #objects { order: 1; }'), false, '#objects must not use order: 1 above #inspector-anchor');

  // Single-line stack blocks are NOT gated behind data-focused-table="1"
  assert.equal(cardsCss.includes('#stage[data-focused-table="1"] .stack-block .block-left'), false, 'Single-line stack blocks must apply to all modes');

  // Dark-theme contrast: .end-scroll-hint keeps dark ink on gold bg; .mobile-sheet-close uses light ink in dark shift / Boss; .daily-strip-pill has explicit contrast
  const rogueliteCss = readFileSync(path.join(playDir, 'roguelite.css'), 'utf8');
  assert.match(modalsCss, /\.end-scroll-hint\s*\{[\s\S]{0,120}background:\s*#ffe174;[\s\S]{0,80}color:\s*#1f1933;/);
  assert.match(layoutCss, /\.mobile-sheet-close:not\(\[hidden\]\)\s*\{[\s\S]{0,160}color:\s*#fffdf4;/);
  assert.match(rogueliteCss, /\.daily-strip-pill\s*\{[\s\S]{0,140}color:\s*var\(--ga-ink\);/);
  assert.match(rogueliteCss, /\.daily-strip-pill\s*\{[\s\S]{0,120}background:\s*#1b1630;[\s\S]{0,60}color:\s*#fffdf4;/);

  // Mobile grid placement: #mode-strip explicitly spans full width (1 / -1) at row 3 below #mast
  assert.match(layoutCss, /#mode-strip\s*\{[\s\S]{0,80}grid-column:\s*1\s*\/\s*-1;\s*grid-row:\s*3;/);

  // Uniform carets on #stage-badge & non-danger hours during /retro
  assert.ok(boardJs.includes('withCaret('), 'board-ui.js must apply uniform ▾ caret on #stage-badge across all modes');
  assert.ok(boardJs.includes('(inRunMapNow || mission.retroWindow)'), 'board-ui.js must avoid red danger hours during /retro');
});
