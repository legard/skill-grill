import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  buildUnifiedActionForecast,
  clearForecastCache,
  getHandForecastMap,
} from '../../public/play/forecast.js';
import { GAME_RULES, getViewModel } from '../../public/play/rules.js';
import { validateLandingCopy } from '../../scripts/preflight.mjs';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const PUBLIC_DIR = path.join(ROOT, 'public');
const PLAY_DIR = path.join(PUBLIC_DIR, 'play');

function makeRng(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return {
    rand() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsFiles(full, out);
    else if (entry.isFile() && /\.(?:js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('Task 0010 AC1: lightweight landing i18n JSONs <= 5 KB, zero full-catalog fetch in landing.js, preflight valid', () => {
  for (const loc of ['en', 'zh', 'ru']) {
    const file = path.join(PUBLIC_DIR, 'i18n', `landing-${loc}.json`);
    assert.ok(fs.existsSync(file), `Missing ${file}`);
    const bytes = fs.statSync(file).size;
    assert.ok(bytes > 0 && bytes <= 5120, `landing-${loc}.json must be <= 5 KB, got ${bytes} bytes`);
  }

  const landingSrc = fs.readFileSync(path.join(PUBLIC_DIR, 'landing.js'), 'utf8');
  assert.equal(/play\/i18n\/(?:en|zh|ru)\.json|['"]\.\/play\/i18n['"]/.test(landingSrc), false, 'landing.js must not fetch play/i18n/*.json');
  assert.ok(landingSrc.includes('INITIAL_EN_COPY'), 'landing.js must preserve EN copy from DOM without network fetch');
  assert.ok(landingSrc.includes('landing-${loc}.json'), 'landing.js must fetch lightweight landing-${loc}.json');

  const check = validateLandingCopy({
    landingPath: path.join(PUBLIC_DIR, 'landing.js'),
    landingI18nDir: path.join(PUBLIC_DIR, 'i18n'),
    glossaryPath: path.join(ROOT, 'test/fixtures/glossary.json'),
  });
  assert.deepEqual(check.errors, [], `Landing preflight validation failed: ${check.errors.join('; ')}`);
});

test('Task 0010 AC2: /play/index.html lazy-loads hidden guide/phase-tree images, drops entry.css & comic preload, guards unready board with inert/aria-busy', () => {
  const html = fs.readFileSync(path.join(PLAY_DIR, 'index.html'), 'utf8');

  assert.equal(fs.existsSync(path.join(PLAY_DIR, 'style-pack', 'entry.css')), false, 'style-pack/entry.css must be removed');
  assert.equal(fs.existsSync(path.join(PLAY_DIR, 'style-pack', 'theme.css')), false, 'style-pack/theme.css must be merged into kit.css and removed');
  assert.equal(html.includes('style-pack/entry.css'), false, 'index.html must not reference style-pack/entry.css');
  assert.equal(html.includes('style-pack/theme.css'), false, 'index.html must not reference style-pack/theme.css');
  assert.ok(html.includes('href="style-pack/tokens.css"'), 'index.html must link tokens.css directly');
  assert.ok(html.includes('href="style-pack/kit.css"'), 'index.html must link kit.css directly');
  const kitCss = fs.readFileSync(path.join(PLAY_DIR, 'style-pack', 'kit.css'), 'utf8');
  assert.ok(kitCss.includes('border-block-end-width: 5px'), 'kit.css must include merged .ga-menu border-block-end-width rule');

  assert.equal(
    /rel="preload"[^>]*strip_act1_open-p1\.webp/.test(html),
    false,
    'Unconditional preload of strip_act1_open-p1.webp must be removed',
  );
  assert.ok(
    /<script\b[^>]*src="i18n\/preload\.js"/.test(html),
    'index.html must start parallel locale preload via i18n/preload.js',
  );

  // Unready board protection & localized loading indicator without breaking Task 0009 <=2 aria-live invariant
  assert.ok(/id="stage"[^>]*aria-busy="true"/.test(html), '#stage must start with aria-busy="true"');
  assert.ok(/id="boot-loading"/.test(html), 'index.html must include #boot-loading indicator');
  assert.ok(/class="app-shell"[^>]*\binert\b/.test(html), '.app-shell must start with inert');
  assert.ok(/id="skip-cards"[^>]*\binert\b/.test(html), '#skip-cards must start with inert');
  const liveMatches = html.match(/aria-live\s*=/g) || [];
  assert.ok(liveMatches.length <= 2, `index.html must keep <= 2 aria-live regions (Task 0009), got ${liveMatches.length}`);

  // All hidden <img> inside #phase-tree-trigger and #guide must carry loading="lazy" and decoding="async"
  const phaseTriggerMatch = html.match(/id="phase-tree-trigger"[\s\S]*?<\/button>/);
  assert.ok(phaseTriggerMatch, '#phase-tree-trigger must exist');
  const guideMatch = html.match(/<section id="guide"[\s\S]*?<\/section>/);
  assert.ok(guideMatch, '#guide section must exist');
  const hiddenImgs = [
    ...(phaseTriggerMatch[0].match(/<img\b[^>]*>/g) || []),
    ...(guideMatch[0].match(/<img\b[^>]*>/g) || []),
  ];
  assert.equal(hiddenImgs.length, 19, `Expected 19 hidden <img> inside #phase-tree-trigger + #guide, got ${hiddenImgs.length}`);
  for (const tag of hiddenImgs) {
    assert.ok(/loading="lazy"/.test(tag), `Hidden <img> must have loading="lazy": ${tag}`);
    assert.ok(/decoding="async"/.test(tag), `Hidden <img> must have decoding="async": ${tag}`);
  }
});

test('Task 0010 AC2/AC3: deferred UI modules use dynamic import(), zero static ESM cycles across public/, zero getBoundingClientRect in pointermove', () => {
  const mainSrc = fs.readFileSync(path.join(PLAY_DIR, 'main.js'), 'utf8');

  for (const modName of ['workshop-ui.js', 'end-modal-ui.js', 'modes-modal-ui.js', 'desk.js']) {
    const staticRe = new RegExp(`^\\s*import\\b[^\\n]*['"]\\./${modName.replace('.', '\\.')}['"]`, 'm');
    assert.equal(staticRe.test(mainSrc), false, `main.js must not statically import ./${modName}`);
    assert.ok(mainSrc.includes(`import('./${modName}')`), `main.js must dynamically import('./${modName}') on demand`);
  }

  // Zero getBoundingClientRect inside pointermove listeners in main.js
  const pmBlocks = [...mainSrc.matchAll(/addEventListener\(\s*['"]pointermove['"]\s*,[\s\S]*?\}\s*(?:,\s*\{[^}]*\}\s*)?\);/g)];
  assert.ok(pmBlocks.length >= 1, 'Expected pointermove listener in main.js');
  for (const m of pmBlocks) {
    assert.equal(m[0].includes('getBoundingClientRect'), false, 'pointermove handler must not call getBoundingClientRect()');
  }

  // Static ESM import graph cycle check across all public/**/*.{js,mjs}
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
  assert.deepEqual(cycles, [], `Static ESM cycles detected in public/: ${cycles.join('; ')}`);
});

test('Task 0010 AC3 (SG-AUD-22): getHandForecastMap calls rulesApi.actions(S) <= 1 time per pass across all 10 campaign stages + Run + Daily with bitwise deepStrictEqual results', () => {
  const verifyState = (label, S) => {
    const view = getViewModel(S, 'en');
    const actIds = [
      ...(view.actions.focused || []).map((a) => a.id),
      ...(view.actions.skills || []).map((a) => a.id),
      ...(view.actions.moreSkills || []).map((a) => a.id),
      ...(view.actions.moreBoundaries || []).map((a) => a.id),
      ...(view.actions.boundaries || []).map((a) => a.id),
    ].filter(Boolean);
    assert.ok(actIds.length >= 3, `${label}: expected >= 3 actions to forecast`);

    // Baseline: calling buildUnifiedActionForecast individually per action
    clearForecastCache(GAME_RULES);
    const expected = {};
    for (const id of actIds) {
      if (expected[id]) continue;
      const fc = buildUnifiedActionForecast(GAME_RULES, S, id, { locale: 'en' });
      if (fc) expected[id] = fc;
    }

    // Instrumented wrapper counting rulesApi.actions(S) calls inside getHandForecastMap
    let actionsCalls = 0;
    const spyRules = Object.create(GAME_RULES, {
      actions: {
        value(stateArg) {
          actionsCalls += 1;
          return GAME_RULES.actions(stateArg);
        },
      },
    });
    clearForecastCache(spyRules);
    const actual = getHandForecastMap(spyRules, S, actIds, { locale: 'en' });

    assert.ok(
      actionsCalls <= 1,
      `${label}: getHandForecastMap called rulesApi.actions(S) ${actionsCalls} times (must be <= 1)`,
    );
    assert.deepStrictEqual(
      actual,
      expected,
      `${label}: getHandForecastMap output must be bitwise deepStrictEqual to individual buildUnifiedActionForecast calls`,
    );
  };

  // All 10 Ship Week campaign stages
  for (let stageIdx = 0; stageIdx < 10; stageIdx += 1) {
    const rng = makeRng(100 + stageIdx);
    const S = GAME_RULES.makeCampaignState(100 + stageIdx, { rand: () => rng.rand() }, { stageIndex: stageIdx });
    verifyState(`campaign stage ${stageIdx + 1}`, S);
  }

  // Daily Grill stage
  {
    const rng = makeRng(20260401);
    const S = GAME_RULES.makeDailyState('2026-04-01', { rand: () => rng.rand() });
    verifyState('daily 2026-04-01', S);
  }

  // Run mode stage (enter node 0)
  {
    const rng = makeRng(77);
    const S = GAME_RULES.makeRunState(77, { rand: () => rng.rand() });
    const acts = GAME_RULES.actions(S);
    const choose0 = acts.find((a) => a.id === 'choose_node_0');
    assert.ok(choose0, 'Expected choose_node_0 on run map');
    GAME_RULES.apply(S, choose0);
    verifyState('run day 1 stage', S);
  }
});
