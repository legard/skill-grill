import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

import {
  FALLBACK_CJK_STACK,
  assembleCoord,
  createAppState,
  flashButtonLabel,
  readCssFontVar,
} from '../../public/play/ui-shared.js';
import { SCENARIO_POOL } from '../../public/play/scenarios.js';
import { createDevServer } from '../../scripts/dev-server.mjs';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PLAY_DIR = path.join(ROOT, 'public', 'play');
const UNIT_DIR = path.join(ROOT, 'test', 'unit');

const CSS_FILES = [
  'style-pack/tokens.css',
  'style-pack/kit.css',
  'layout.css',
  'cards-board.css',
  'modals.css',
  'boss.css',
  'workshops.css',
  'roguelite.css',
];

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsFiles(full, out);
    else if (entry.isFile() && /\.(?:js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function httpRequest(port, reqPath, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: reqPath, method }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('Issue #37 (SG-A3-24): readCssFontVar properly expands var(--ga-cjk-fallback)', () => {
  const mockStyles = {
    getPropertyValue(prop) {
      if (prop === '--ga-font') return '"Oswald", var(--ga-cjk-fallback), system-ui, sans-serif';
      if (prop === '--ga-double') return 'var(--ga-cjk-fallback), var(--ga-cjk-fallback)';
      if (prop === '--ga-plain') return '"Onest", sans-serif';
      return '';
    },
  };

  const expanded = readCssFontVar(mockStyles, '--ga-font', 'fallback', '"CustomCJK"');
  assert.equal(expanded, '"Oswald", "CustomCJK", system-ui, sans-serif');
  assert.equal(expanded.includes('var('), false, 'Expanded font string must not retain raw var(...)');

  const expandedDefault = readCssFontVar(mockStyles, '--ga-font', 'fallback');
  assert.equal(expandedDefault, `"Oswald", ${FALLBACK_CJK_STACK}, system-ui, sans-serif`);

  const expandedDouble = readCssFontVar(mockStyles, '--ga-double', 'fallback', '"CJK"');
  assert.equal(expandedDouble, '"CJK", "CJK"');

  assert.equal(readCssFontVar(mockStyles, '--ga-plain', 'fallback'), '"Onest", sans-serif');
  assert.equal(readCssFontVar(mockStyles, '--missing', 'fallback'), 'fallback');
  assert.equal(readCssFontVar(null, '--ga-font', 'fallback'), 'fallback');
});

test('Issue #37 (SG-A3-24): dev-server.mjs redirects GET/HEAD /play to /play/ with 301 preserving query string', async (t) => {
  const server = createDevServer({ publicDir: path.join(ROOT, 'public') });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const { port } = server.address();

  const resBare = await httpRequest(port, '/play', 'GET');
  assert.equal(resBare.status, 301);
  assert.equal(resBare.headers.location, '/play/');

  const resQuery = await httpRequest(port, '/play?mode=run&lang=ru', 'GET');
  assert.equal(resQuery.status, 301);
  assert.equal(resQuery.headers.location, '/play/?mode=run&lang=ru');

  const resHead = await httpRequest(port, '/play', 'HEAD');
  assert.equal(resHead.status, 301);
  assert.equal(resHead.headers.location, '/play/');

  const resSlash = await httpRequest(port, '/play/', 'GET');
  assert.equal(resSlash.status, 200);
  assert.match(resSlash.headers['content-type'] || '', /text\/html/);
});

test('Issue #37 (SG-A3-24): flashButtonLabel cancels overlapping timers and honors restore guard', async () => {
  const btn = { textContent: 'Copy' };
  flashButtonLabel(btn, 'Copied 1', () => 'Copy', 40);
  assert.equal(btn.textContent, 'Copied 1');

  await new Promise((r) => setTimeout(r, 20));
  flashButtonLabel(btn, 'Copied 2', () => 'Copy', 60);
  assert.equal(btn.textContent, 'Copied 2');

  // After the first timer's original deadline (40ms total), label must still show 'Copied 2'
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(btn.textContent, 'Copied 2', 'First timer must have been cancelled by second click');

  // After the second timer finishes, label restores
  await new Promise((r) => setTimeout(r, 45));
  assert.equal(btn.textContent, 'Copy');

  // Restore guard returning false prevents clobbering stale button
  const guardedBtn = { textContent: 'Copy' };
  flashButtonLabel(guardedBtn, 'Temp', () => 'Restored', 20, () => false);
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(guardedBtn.textContent, 'Temp');
});

test('Issue #37 (SG-A3-24): utility hygiene (no redundant dynamic ui-shared imports, missionCallout typo, or empty pendingAudioCueTimers)', () => {
  const mainSrc = fs.readFileSync(path.join(PLAY_DIR, 'main.js'), 'utf8');
  const disclosuresSrc = fs.readFileSync(path.join(PLAY_DIR, 'disclosures.js'), 'utf8');
  const fxSrc = fs.readFileSync(path.join(PLAY_DIR, 'fx-bridge.js'), 'utf8');
  const modalsSrc = fs.readFileSync(path.join(PLAY_DIR, 'modals-ui.js'), 'utf8');
  const endSrc = fs.readFileSync(path.join(PLAY_DIR, 'end-modal-ui.js'), 'utf8');
  const modesSrc = fs.readFileSync(path.join(PLAY_DIR, 'modes-modal-ui.js'), 'utf8');

  assert.equal(/import\(['"]\.\/ui-shared\.js['"]\)/.test(mainSrc), false, 'main.js must not dynamically import ./ui-shared.js');
  assert.equal(disclosuresSrc.includes('ui.missionCallout'), false, 'disclosures.js must not reference typo ui.missionCallout');
  assert.equal(fxSrc.includes('pendingAudioCueTimers'), false, 'fx-bridge.js must remove empty pendingAudioCueTimers');
  assert.ok(modalsSrc.includes('flashButtonLabel('), 'modals-ui.js must use shared flashButtonLabel helper');
  assert.ok(endSrc.includes('flashButtonLabel('), 'end-modal-ui.js must use shared flashButtonLabel helper');
  assert.ok(modesSrc.includes('flashButtonLabel('), 'modes-modal-ui.js must use shared flashButtonLabel helper');
});

test('Issue #37 (SG-A3-21): Structural architecture check — zero ESM cycles, zero coord key collisions, subsystem-structured appState, zero direct UI mutation of core state, and zero duplicated main.js < 2500 caps', () => {
  // 1. Unit contract for assembleCoord & createAppState
  const target = { baseFn: () => 1 };
  assembleCoord(
    target,
    { a: 1, bindListeners: () => 'ctrl1' },
    { b: 2, bindListeners: () => 'ctrl2' },
  );
  assert.equal('bindListeners' in target, false, 'assembleCoord must exclude bindListeners');
  assert.equal(target.a, 1);
  assert.equal(target.b, 2);
  assert.throws(() => assembleCoord({ x: 1 }, { x: 2 }), /coord key collision/);

  const structured = createAppState({
    session: { token: 1 },
    modals: { activeModal: null },
  });
  assert.deepEqual(Object.keys(structured), ['session', 'modals'], 'createAppState enumerable keys must be owning subsystems');
  assert.equal(structured.$owners.token, 'session');
  assert.equal(structured.$owners.activeModal, 'modals');
  structured.token = 42;
  assert.equal(structured.session.token, 42);
  structured.modals.activeModal = 'guide';
  assert.equal(structured.activeModal, 'guide');
  assert.throws(() => createAppState({ a: { dup: 1 }, b: { dup: 2 } }), /appState field collision/);

  // 2. Zero key collisions across real coord base + 5 controllers + main.js inline entries
  const mainSrc = fs.readFileSync(path.join(PLAY_DIR, 'main.js'), 'utf8');
  assert.ok(mainSrc.includes('assembleCoord(coord, storage, fx, disclosures, board, modals,'), 'main.js must assemble coord via assembleCoord');
  assert.ok(mainSrc.includes('const appState = createAppState({'), 'main.js must structure appState by owning subsystem');

  const extractReturnKeys = (file) => {
    const src = fs.readFileSync(path.join(PLAY_DIR, file), 'utf8');
    const idx = src.lastIndexOf('return {');
    const m = src.slice(idx).match(/return \{([\s\S]*?)\n {2}\};/);
    assert.ok(m, `Could not parse return block in ${file}`);
    return [...m[1].matchAll(/^\s{4}([A-Za-z0-9_]+)\s*[,:]/gm)].map((x) => x[1]);
  };
  const coordBaseMatch = mainSrc.match(/const coord = \{([\s\S]*?)\n\};/);
  assert.ok(coordBaseMatch, 'main.js must declare const coord = { ... }');
  const coordBaseKeys = [...coordBaseMatch[1].matchAll(/^\s{2}([A-Za-z0-9_]+)\s*(?:[,:(])/gm)].map((x) => x[1]);

  const inlineMatch = mainSrc.match(/assembleCoord\(coord, storage, fx, disclosures, board, modals, \{([\s\S]*?)\n\}\);/);
  assert.ok(inlineMatch, 'main.js must pass inline methods to assembleCoord');
  const inlineKeys = [...inlineMatch[1].matchAll(/^\s{2}([A-Za-z0-9_]+)\s*[,:]/gm)].map((x) => x[1]);

  const realTarget = Object.fromEntries(coordBaseKeys.map((k) => [k, true]));
  const controllerSources = ['storage.js', 'fx-bridge.js', 'disclosures.js', 'board-ui.js', 'modals-ui.js'].map((file) => {
    const keys = extractReturnKeys(file);
    return Object.fromEntries(keys.map((k) => [k, file]));
  });
  const inlineSource = Object.fromEntries(inlineKeys.map((k) => [k, 'main.js']));
  assert.doesNotThrow(
    () => assembleCoord(realTarget, ...controllerSources, inlineSource),
    'Assembling real coord from all 5 controllers + main.js must have zero key collisions',
  );
  assert.equal('bindListeners' in realTarget, false, 'Real assembled coord must not contain bindListeners');

  // 3. Zero circular ES module imports across public/play/**/*.js
  const jsFiles = collectJsFiles(PLAY_DIR);
  const graph = new Map();
  const importRe = /(?:^|\n)\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  for (const file of jsFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const deps = [];
    for (const m of src.matchAll(importRe)) {
      const targetFile = path.resolve(path.dirname(file), m[1]);
      if (fs.existsSync(targetFile)) deps.push(targetFile);
    }
    graph.set(file, deps);
  }
  const visited = new Set();
  const stack = new Set();
  const cycles = [];
  const dfs = (node, trail) => {
    visited.add(node);
    stack.add(node);
    for (const dep of graph.get(node) || []) {
      if (stack.has(dep)) cycles.push([...trail, dep].map((f) => path.relative(PLAY_DIR, f)).join(' -> '));
      else if (!visited.has(dep)) dfs(dep, [...trail, dep]);
    }
    stack.delete(node);
  };
  for (const file of jsFiles) {
    if (!visited.has(file)) dfs(file, [file]);
  }
  assert.deepEqual(cycles, [], `Circular ES module imports detected: ${cycles.join('; ')}`);

  // 4. Zero direct DOM-controller mutation of core kernel.S state
  const uiControllers = [
    'main.js',
    'storage.js',
    'disclosures.js',
    'fx-bridge.js',
    'board-ui.js',
    'modals-ui.js',
    'run-map-ui.js',
    'modes-modal-ui.js',
    'end-modal-ui.js',
    'workshop-ui.js',
  ];
  const directMutationRe = /\bkernel\.S(?:\.[A-Za-z0-9_$]+)+\s*(?:=(?!=)|\+=|-=|\+\+|--|\.(?:push|pop|splice|shift|unshift)\()|\bdelete\s+kernel\.S\./;
  for (const file of uiControllers) {
    const src = fs.readFileSync(path.join(PLAY_DIR, file), 'utf8');
    assert.equal(directMutationRe.test(src), false, `${file} must not directly mutate kernel.S`);
  }

  // 5. No duplicated mechanical main.js < 2500 line-count checks remain in test/unit/*.test.mjs
  const unitFiles = fs.readdirSync(UNIT_DIR).filter((f) => f.endsWith('.test.mjs') && f !== 'issue37-cleanup.test.mjs');
  for (const uf of unitFiles) {
    const src = fs.readFileSync(path.join(UNIT_DIR, uf), 'utf8');
    assert.equal(/main(?:Lines|Src\.split\(['"]\\n['"]\)\.length)\s*<\s*2500|lines\s*<\s*2500/.test(src), false, `${uf} must not duplicate mechanical main.js < 2500 cap`);
  }
});

test('Issue #37 (SG-A3-25): Dead core branches, unused hooks, and zero-BC legacy normalizers are deleted', () => {
  const playJs = collectJsFiles(PLAY_DIR).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  for (const deadSym of [
    'wayfinder_pick_visibility',
    'debt-echo-bug',
    'zeroHourLockout',
    'shouldAutoStartSpotlightTour',
    'onLocaleRegistered',
    'normalizeLegacyScenarioIntro',
    'normalizeLegacyMissionObject',
    'normalizeLegacySavedStatePortraits',
    'patchLegacyMsgDesc',
    'meterHoursStage',
    'glossaryChoiceHelpBodyV2',
  ]) {
    assert.equal(playJs.includes(deadSym), false, `Dead symbol "${deadSym}" must be removed from public/play/*.js`);
  }

  // Verify SCENARIO_POOL speakers never depended on runtime intro normalization
  assert.ok(SCENARIO_POOL.length >= 40);
  for (const sc of SCENARIO_POOL) {
    assert.ok(sc.speaker && sc.speaker !== 'matt' && sc.speaker !== 'bot', `SCENARIO_POOL "${sc.id}" must have explicit cast speaker, got "${sc.speaker}"`);
  }
});

test('Issue #37 (SG-A3-21): CSS & DOM cleanup — data-card-count, removed legacy DOM duplicates, zero dead selectors, and consolidated @media breakpoints', () => {
  const html = fs.readFileSync(path.join(PLAY_DIR, 'index.html'), 'utf8');
  const boardSrc = fs.readFileSync(path.join(PLAY_DIR, 'board-ui.js'), 'utf8');
  const allCss = CSS_FILES.map((f) => fs.readFileSync(path.join(PLAY_DIR, f), 'utf8')).join('\n');

  // 1. Legacy hidden DOM duplicates removed from index.html
  for (const deadId of ['run-persona-pill', 'run-map-build-bar', 'wayfinder-choice-modal']) {
    assert.equal(html.includes(`id="${deadId}"`), false, `Legacy hidden DOM element #${deadId} must be removed from index.html`);
  }

  // 2. [style*="--card-count: N"] replaced with explicit data-card-count attribute
  assert.equal(allCss.includes('style*="--card-count'), false, 'CSS must not use fragile [style*="--card-count"] selectors');
  assert.ok(allCss.includes('[data-card-count="4"]') && allCss.includes('[data-card-count="5"]'), 'cards-board.css must use explicit [data-card-count] selectors');
  assert.ok(boardSrc.includes('ui.handCards.dataset.cardCount ='), 'board-ui.js must set data-card-count on #hand-cards');

  // 3. Confirmed dead CSS IDs and classes removed
  for (const deadSel of [
    '#hand-feedback',
    '#coupon-welcome',
    '#wizard-demo',
    '.mission-edge-chips',
    '.run-map-build-bar',
    '.run-persona-pill',
    '.wf-opt-type',
    '.daily-archive-note-tag',
    '.daily-archive-progress',
    '.guide-note',
    '.fx-confetti',
    '.p-glyph',
    '.zone-ticks',
    '.stack-info-trigger',
    '.dh-title',
    '.dh-sub',
    '.msb-btn',
  ]) {
    assert.equal(allCss.includes(deadSel), false, `Confirmed dead CSS selector "${deadSel}" must be removed`);
  }

  // 4. Fragmented @media queries consolidated to a small canonical set
  const uniqueMedia = new Set();
  for (const m of allCss.matchAll(/@media\s+([^{]+)\{/g)) {
    uniqueMedia.add(m[1].trim().replace(/\s+/g, ' '));
  }
  assert.ok(uniqueMedia.size <= 16, `Expected <= 16 canonical @media conditions, got ${uniqueMedia.size}: ${[...uniqueMedia].join(' | ')}`);

  // 5. Zero unused CSS custom properties across all /play/ CSS
  const allCode = [html, ...collectJsFiles(PLAY_DIR).map((f) => fs.readFileSync(f, 'utf8'))].join('\n');
  const definedVars = new Set([...allCss.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)].map((m) => m[1]));
  const unusedVars = [...definedVars].filter((v) => !new RegExp(`var\\(\\s*${v}\\b`).test(allCss) && !allCode.includes(v));
  assert.deepEqual(unusedVars, [], `Unused CSS custom properties found: ${unusedVars.join(', ')}`);
});
