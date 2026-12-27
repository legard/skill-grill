import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { GAME_RULES, requestHint } from '../../public/play/rules.js';
import { recordWitnessedProjectScenes } from '../../public/play/project.js';
import {
  FALLBACK_CJK_STACK,
  PERSONA_AVATARS,
  PERSONA_PORTRAIT_MAP,
  readCssFontVar,
} from '../../public/play/ui-shared.js';
import { FALLBACK_CJK_STACK as VFX_CJK_STACK } from '../../public/play/motion-vfx.js';
import { PERSONA_AVATARS as MODES_AVATARS } from '../../public/play/modes-modal-ui.js';
import { PERSONA_PORTRAIT_MAP as RUN_MAP_PORTRAITS } from '../../public/play/run-map-ui.js';
import { loadKernel, startBoss } from './_helpers.mjs';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PUBLIC_DIR = path.join(ROOT, 'public');
const PLAY_DIR = path.join(PUBLIC_DIR, 'play');

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsFiles(full, out);
    else if (entry.isFile() && /\.(?:js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('Task 0013 AC1: main.js is a thin coordinator (< 2,500 lines, 0 module-level lets), all 6 extracted modules are registered in preflight.mjs, dynamic imports preserved, and 0 ESM cycles', () => {
  const mainSrc = fs.readFileSync(path.join(PLAY_DIR, 'main.js'), 'utf8');
  const mainLines = mainSrc.split('\n').length;
  assert.ok(mainLines < 2500, `Expected public/play/main.js < 2,500 lines, got ${mainLines}`);

  const topLevelLets = mainSrc.split('\n').filter((line) => /^let\s+/.test(line));
  assert.deepEqual(topLevelLets, [], `main.js must group state into appState instead of module-level lets: ${topLevelLets.join('; ')}`);
  assert.ok(mainSrc.includes('const appState = {'), 'main.js must declare explicit appState object');

  const preflightSrc = fs.readFileSync(path.join(ROOT, 'scripts/preflight.mjs'), 'utf8');
  for (const mod of ['ui-shared.js', 'storage.js', 'disclosures.js', 'fx-bridge.js', 'board-ui.js', 'modals-ui.js']) {
    assert.ok(fs.existsSync(path.join(PLAY_DIR, mod)), `Expected extracted module public/play/${mod}`);
    assert.ok(preflightSrc.includes(`'${mod}'`), `scripts/preflight.mjs REQUIRED_RUNTIME_FILES must register '${mod}'`);
  }

  for (const deferred of ['workshop-ui.js', 'end-modal-ui.js', 'modes-modal-ui.js', 'desk.js']) {
    const staticRe = new RegExp(`^\\s*import\\b[^\\n]*['"]\\./${deferred.replace('.', '\\.')}['"]`, 'm');
    assert.equal(staticRe.test(mainSrc), false, `main.js must not statically import ./${deferred}`);
    assert.ok(mainSrc.includes(`import('./${deferred}')`), `main.js must keep dynamic import('./${deferred}')`);
  }

  // Static ESM cycle check across public/**/*.{js,mjs}
  const files = collectJsFiles(PUBLIC_DIR);
  const graph = new Map();
  const importRe = /(?:^|\n)\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const deps = [];
    for (const m of src.matchAll(importRe)) {
      const target = path.resolve(path.dirname(file), m[1]);
      if (fs.existsSync(target)) deps.push(target);
    }
    graph.set(file, deps);
  }
  const state = new Map();
  const cycles = [];
  const visit = (node, stack) => {
    state.set(node, 1);
    stack.push(node);
    for (const dep of graph.get(node) || []) {
      const st = state.get(dep) || 0;
      if (st === 1) {
        const idx = stack.indexOf(dep);
        cycles.push([...stack.slice(idx), dep].map((f) => path.relative(PUBLIC_DIR, f)).join(' -> '));
      } else if (st === 0) {
        visit(dep, stack);
      }
    }
    stack.pop();
    state.set(node, 2);
  };
  for (const file of files) {
    if (!state.has(file)) visit(file, []);
  }
  assert.deepEqual(cycles, [], `ESM import cycles found in public/: ${cycles.join('; ')}`);
});

test('Task 0013 AC2: modes-modal-ui, end-modal-ui, and run-map-ui use narrow { container/elements, data, commands } contracts with zero localStorage/raw S access and deduplicated shared helpers', () => {
  const modesSrc = fs.readFileSync(path.join(PLAY_DIR, 'modes-modal-ui.js'), 'utf8');
  const endSrc = fs.readFileSync(path.join(PLAY_DIR, 'end-modal-ui.js'), 'utf8');
  const runMapSrc = fs.readFileSync(path.join(PLAY_DIR, 'run-map-ui.js'), 'utf8');
  const vfxSrc = fs.readFileSync(path.join(PLAY_DIR, 'motion-vfx.js'), 'utf8');

  // Narrow 3-key signatures
  assert.match(modesSrc, /export function renderModesModal\(\{\s*container,\s*data,\s*commands\s*\}\)/);
  assert.match(endSrc, /export function renderEndModal\(\{\s*elements,\s*data,\s*commands\s*\}\)/);
  assert.match(runMapSrc, /export function renderRunMap\(\{\s*elements,\s*data,\s*commands\s*\}\)/);
  assert.match(runMapSrc, /export function renderOvertimeModal\(\{\s*elements,\s*data,\s*commands\s*\}\)/);

  // Zero localStorage / storage-mutation / raw kernel.S access inside render modules (strip comments first)
  const stripComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\n)\s*\/\/[^\n]*/g, '$1');
  for (const [name, rawSrc] of [['modes-modal-ui.js', modesSrc], ['end-modal-ui.js', endSrc], ['run-map-ui.js', runMapSrc]]) {
    const src = stripComments(rawSrc);
    assert.equal(/\blocalStorage\b/.test(src), false, `${name} must not access localStorage during render`);
    assert.equal(/\bgetKernelState\b|\brefreshDailyStreakForToday\b|\bloadSavedCampaign\b|\bloadSavedFreeRun\b|\bloadSavedDaily\b|\bsaveMeta\b/.test(src), false, `${name} must not read/write persistence during render`);
    assert.equal(/\bui\.[a-zA-Z]/.test(src), false, `${name} must not accept the global 355-key ui bag`);
  }

  // Deduplicated font & persona helpers point to identical ui-shared.js references
  assert.strictEqual(VFX_CJK_STACK, FALLBACK_CJK_STACK);
  assert.strictEqual(MODES_AVATARS, PERSONA_AVATARS);
  assert.strictEqual(RUN_MAP_PORTRAITS, PERSONA_PORTRAIT_MAP);
  assert.equal(typeof readCssFontVar, 'function');
  assert.equal(/function readCssFontVar\b/.test(endSrc), false, 'end-modal-ui.js must import readCssFontVar from ui-shared.js');
  assert.equal(/function readCssFontVar\b/.test(vfxSrc), false, 'motion-vfx.js must import readCssFontVar from ui-shared.js');
});

test('Task 0013 AC3: UI & window.__GA__.step share unified game-fact processing with zero direct UI mutations of S.project.seen or boss whisperHijack', () => {
  const mainSrc = fs.readFileSync(path.join(PLAY_DIR, 'main.js'), 'utf8');
  assert.equal(mainSrc.includes('activeUiStepContext'), false, 'main.js must replace divergent activeUiStepContext with unified step facts');
  assert.equal(mainSrc.includes('S.project.seen.push'), false, 'main.js must not mutate S.project.seen directly');
  assert.equal(mainSrc.includes('whisperHijackUsed ='), false, 'main.js must not mutate boss.whisperHijackUsed directly');
  assert.equal(mainSrc.includes('whisperHijackPending ='), false, 'main.js must not mutate boss.whisperHijackPending directly');
  assert.ok(mainSrc.includes('recordWitnessedProjectScenes('), 'main.js must delegate witnessed project scenes to project.js helper');
  assert.ok(mainSrc.includes('deriveStepFacts('), 'main.js must run unified deriveStepFacts for both UI clicks and __GA__.step');

  // Verify requestHint allowHijack handles Boss Phase 2 Feint hijack cleanly inside hints.js
  const { api } = loadKernel();
  startBoss(api, 7);
  const st = api.state();
  st.boss.phase = 2;
  st.boss.whisperHijackPending = true;
  st.boss.whisperHijackUsed = false;
  st.boss.currentAttack = { id: 'feint_test', isFeint: true, counterId: 'boss_guard' };
  const hijack = requestHint(st, 'en', { level: 1, record: true, allowHijack: true });
  assert.equal(hijack.isHijack, true);
  assert.equal(hijack.actionId, 'boss_guard');
  assert.equal(st.boss.whisperHijackUsed, true);
  assert.equal(st.boss.whisperHijackPending, false);
  assert.equal(Number(st.directHintsUsed || 0), 0, 'Boss whisper hijack must not increment directHintsUsed');

  // Verify recordWitnessedProjectScenes marks witnessed scenes idempotently without duplicates
  const mockS = {
    ok: true,
    rolledBack: false,
    project: {
      scenes: [{ id: 'hooks-reproduction' }, { id: 'checkout-clicks' }, { id: 'checkout-orchestration' }],
      seen: [],
    },
  };
  recordWitnessedProjectScenes(mockS, { actId: 'diagnose', stageChanged: true, lastStageNum: 1, activeComic: false });
  recordWitnessedProjectScenes(mockS, { actId: 'diagnose', stageChanged: true, lastStageNum: 1, activeComic: false });
  assert.deepEqual(mockS.project.seen, ['hooks-reproduction', 'checkout-clicks', 'checkout-orchestration']);

  // Verify GAME_RULES stays DOM-independent
  assert.equal(typeof GAME_RULES.actions, 'function');
});
