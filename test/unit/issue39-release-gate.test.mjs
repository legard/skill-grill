import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { BUILD_ID } from '../../public/play/ui-shared.js';
import {
  CRITICAL_CLIP_SELECTORS,
  EXPECTED_SHOT_SPECS,
  evaluateCaptureSummary,
} from '../../scripts/capture-roguelite-screenshots.mjs';
import { CAMPAIGN_SHARDS, SUITE_REGISTRY, validateSuiteRegistry } from '../browser.e2e.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('Issue #39 — Blocking visual CI gate, PR #26 DOM E2E, docs sync & v1.1.0 release cut', () => {
  test('visual audit gate defines 12 specs/locale (36 frames), checks critical clip containers, and rejects frame/lang/control/clip failures', () => {
    assert.equal(EXPECTED_SHOT_SPECS.length, 12);
    for (const sel of ['#dilemma-banner', '#bot-world', '#mode-strip', '#mission-caprice-pill']) {
      assert.equal(CRITICAL_CLIP_SELECTORS.includes(sel), true, `CRITICAL_CLIP_SELECTORS must include ${sel}`);
    }

    const baseGood = {
      expectedShots: 36,
      totalShots: 36,
      missingFrames: [],
      totalConsoleErrors: 0,
      totalPageErrors: 0,
      totalBrokenImages: 0,
      maxHorizontalOverflowPx: 0,
      docLangMismatches: 0,
      totalMissingControls: 0,
      totalClippedContainers: 0,
      shots: [
        { lang: 'en', docLang: 'en', missingControls: [], clippedContainers: [] },
      ],
    };
    assert.equal(evaluateCaptureSummary(baseGood).ok, true);

    assert.equal(evaluateCaptureSummary({ ...baseGood, totalShots: 35 }).ok, false, 'Must fail on frame count mismatch');
    assert.equal(evaluateCaptureSummary({ ...baseGood, missingFrames: ['08-modes-modal-ru-desktop.png'] }).ok, false, 'Must fail on missing frame');
    assert.equal(evaluateCaptureSummary({ ...baseGood, docLangMismatches: 1 }).ok, false, 'Must fail on docLang mismatch');
    assert.equal(evaluateCaptureSummary({ ...baseGood, totalMissingControls: 1 }).ok, false, 'Must fail on missing above-the-fold control');
    assert.equal(evaluateCaptureSummary({ ...baseGood, totalClippedContainers: 1 }).ok, false, 'Must fail on clipped container');
    assert.equal(
      evaluateCaptureSummary({
        ...baseGood,
        shots: [{ lang: 'ru', docLang: 'en', missingControls: [], clippedContainers: [] }],
      }).ok,
      false,
      'Must fail when shot.docLang !== shot.lang',
    );
  });

  test('package.json exposes test:visual, ci.yml wires blocking visual-audit job, and SUITE_REGISTRY registers issue39-pr26-dom-behavior', () => {
    const pkg = JSON.parse(readText('package.json'));
    assert.equal(pkg.scripts['test:visual'], 'node scripts/capture-roguelite-screenshots.mjs --check');
    assert.equal(pkg.version, '1.1.0');
    assert.equal(BUILD_ID, '1.1.0');

    const ciYml = readText('.github/workflows/ci.yml');
    const visualIdx = ciYml.indexOf('  visual-audit:');
    assert.ok(visualIdx > 0, 'ci.yml must define blocking visual-audit job');
    const visualSection = ciYml.slice(visualIdx);
    assert.match(visualSection, /needs:\s*verify/);
    assert.match(visualSection, /run:\s*npm run test:visual/);
    assert.match(visualSection, /node-version-file:\s*['"]?\.nvmrc['"]?/);
    assert.equal(/continue-on-error:\s*true/.test(visualSection), false, 'visual-audit must be blocking (no continue-on-error)');

    const jobTimeout = Number(visualSection.match(/^\s{4}timeout-minutes:\s*(\d+)/m)?.[1] || 0);
    const stepTimeout = Number(visualSection.match(/Run 36-frame visual audit gate[^\n]*\n\s+timeout-minutes:\s*(\d+)/)?.[1] || 0);
    assert.ok(stepTimeout > 0 && stepTimeout < jobTimeout, `visual-audit step timeout (${stepTimeout}m) must be < job timeout (${jobTimeout}m)`);

    const regSummary = validateSuiteRegistry(SUITE_REGISTRY, CAMPAIGN_SHARDS);
    assert.equal(regSummary.campaignCount, regSummary.shardedCount);
    assert.ok(SUITE_REGISTRY.some((s) => s.id === 'issue39-pr26-dom-behavior' && s.groups.includes('campaign')));
  });

  test('public docs unify canonical Run mode name (zero Open Run drift), sync v1.1.0 changelog, and document test:visual', () => {
    const docFiles = [
      'README.md',
      'README.ru.md',
      'README.zh-CN.md',
      'docs/ARCHITECTURE.md',
      'docs/LOCALIZATION.md',
      'CONTRIBUTING.md',
      'AGENTS.md',
      'docs/agents/domain.md',
      'CHANGELOG.md',
    ];
    for (const rel of docFiles) {
      const text = readText(rel);
      assert.equal(/\bOpen Run\b/.test(text), false, `${rel} must not contain stale "Open Run"`);
    }

    const changelog = readText('CHANGELOG.md');
    assert.match(changelog, /^## \[1\.1\.0\]/m, 'CHANGELOG.md must include a [1.1.0] release section');
    assert.match(changelog, /Duels v3/i, 'CHANGELOG.md [1.1.0] must mention Duels v3');
    assert.match(changelog, /test:visual/, 'CHANGELOG.md [1.1.0] must mention test:visual');

    const localizationDoc = readText('docs/LOCALIZATION.md');
    assert.equal(localizationDoc.includes('收益，但代价'), false, 'docs/LOCALIZATION.md must not document deleted ZH punctuation parser');
    assert.match(localizationDoc, /synergy_<id>_benefit/);
    assert.match(localizationDoc, /synergy_<id>_tradeoff/);
    assert.match(localizationDoc, /5,602/);
  });
});
