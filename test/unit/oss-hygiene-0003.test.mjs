import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { ZERO_DOM_CORE_FILES } from '../../eslint.config.mjs';
import { BUILD_ID } from '../../public/play/ui-shared.js';
import { verifyBuildVersion } from '../../scripts/preflight.mjs';
import {
  evaluateCaptureSummary,
  parseArgs as parseCaptureArgs,
} from '../../scripts/capture-roguelite-screenshots.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

describe('Task 0003 — OSS hygiene, strict ESLint boundary, BUILD_ID sync, media & capture --check', () => {
  test('ESLint forbids document, window, localStorage, process, require, and Buffer in zero-DOM core modules', async () => {
    const eslint = new ESLint({ cwd: ROOT });
    const coreTargets = [
      'public/play/rules.js',
      'public/play/duels.js',
      'public/play/i18n/index.js',
      'public/play/forecast.js',
    ];
    for (const rel of coreTargets) {
      assert.ok(ZERO_DOM_CORE_FILES.includes(rel), `${rel} must be listed in ZERO_DOM_CORE_FILES`);
    }

    const forbiddenSamples = [
      { label: 'document', code: 'export const x = document.body;\n' },
      { label: 'window', code: 'export const x = window.location;\n' },
      { label: 'localStorage', code: 'export const x = localStorage.getItem("k");\n' },
      { label: 'process', code: 'export const x = process.cwd();\n' },
      { label: 'require', code: 'export const x = require("node:fs");\n' },
      { label: 'Buffer', code: 'export const x = Buffer.from("abc");\n' },
    ];

    for (const rel of coreTargets) {
      const filePath = path.join(ROOT, rel);
      for (const sample of forbiddenSamples) {
        const [result] = await eslint.lintText(sample.code, { filePath });
        const hasNoUndef = result.messages.some(
          (m) => m.ruleId === 'no-undef' && m.severity === 2,
        );
        assert.equal(
          hasNoUndef,
          true,
          `Expected ESLint no-undef error for "${sample.label}" in zero-DOM core file ${rel}, got: ${JSON.stringify(result.messages)}`,
        );
      }
    }
  });

  test('ESLint forbids Node globals (process, require, Buffer) in browser runtime modules under public/', async () => {
    const eslint = new ESLint({ cwd: ROOT });
    for (const rel of ['public/play/main.js', 'public/landing.js']) {
      const filePath = path.join(ROOT, rel);
      for (const expr of ['process.cwd()', 'require("node:fs")', 'Buffer.from("x")']) {
        const [result] = await eslint.lintText(`export const v = ${expr};\n`, { filePath });
        const hasNoUndef = result.messages.some(
          (m) => m.ruleId === 'no-undef' && m.severity === 2,
        );
        assert.equal(
          hasNoUndef,
          true,
          `Expected ESLint no-undef error for "${expr}" in browser module ${rel}`,
        );
      }
    }
  });

  test('BUILD_ID is synchronized with package.json version, engines require Node >=22.13.0, and lint enforces --max-warnings=0', (t) => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.equal(BUILD_ID, pkg.version, `BUILD_ID (${BUILD_ID}) must match package.json version (${pkg.version})`);
    assert.equal(BUILD_ID.includes('0.3.0-rc'), false, 'BUILD_ID must not use stale 0.3.0-rc version');
    assert.match(pkg.engines?.node || '', />=22\.13\.0/, 'package.json engines.node must require >=22.13.0');
    assert.match(pkg.scripts?.lint || '', /--max-warnings=0/, 'package.json lint script must enforce --max-warnings=0');

    const realCheck = verifyBuildVersion(ROOT);
    assert.equal(realCheck.ok, true, `verifyBuildVersion failed: ${realCheck.errors.join('; ')}`);

    // Negative check: verifyBuildVersion catches version drift
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-grill-ver-'));
    t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(tmpDir, 'public', 'play'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ version: '2.0.0' }));
    fs.writeFileSync(path.join(tmpDir, 'public', 'play', 'ui-shared.js'), "export const BUILD_ID = '1.0.0';\n");
    const mismatch = verifyBuildVersion(tmpDir);
    assert.equal(mismatch.ok, false);
    assert.match(mismatch.errors[0], /does not match package\.json version/i);
  });

  test('capture-roguelite-screenshots.mjs --check flag parses cleanly and fails on errors, broken images, or overflow', () => {
    const parsedDefault = parseCaptureArgs([]);
    assert.equal(parsedDefault.check, false);
    assert.deepEqual(parsedDefault.langs, ['en', 'zh', 'ru']);

    const parsedCheck = parseCaptureArgs(['--out', '.tmp/test-out', '--langs=en,ru', '--check']);
    assert.equal(parsedCheck.check, true);
    assert.deepEqual(parsedCheck.langs, ['en', 'ru']);
    assert.ok(parsedCheck.outDir.endsWith(path.join('.tmp', 'test-out')));

    assert.equal(evaluateCaptureSummary({
      totalShots: 36,
      totalConsoleErrors: 0,
      totalPageErrors: 0,
      totalBrokenImages: 0,
      maxHorizontalOverflowPx: 0,
    }).ok, true);

    assert.equal(evaluateCaptureSummary({
      totalShots: 0,
      totalConsoleErrors: 0,
      totalPageErrors: 0,
      totalBrokenImages: 0,
      maxHorizontalOverflowPx: 0,
    }).ok, false);

    assert.equal(evaluateCaptureSummary({
      totalShots: 36,
      totalConsoleErrors: 1,
      totalPageErrors: 0,
      totalBrokenImages: 0,
      maxHorizontalOverflowPx: 0,
    }).ok, false);

    assert.equal(evaluateCaptureSummary({
      totalShots: 36,
      totalConsoleErrors: 0,
      totalPageErrors: 1,
      totalBrokenImages: 0,
      maxHorizontalOverflowPx: 0,
    }).ok, false);

    assert.equal(evaluateCaptureSummary({
      totalShots: 36,
      totalConsoleErrors: 0,
      totalPageErrors: 0,
      totalBrokenImages: 2,
      maxHorizontalOverflowPx: 0,
    }).ok, false);

    assert.equal(evaluateCaptureSummary({
      totalShots: 36,
      totalConsoleErrors: 0,
      totalPageErrors: 0,
      totalBrokenImages: 0,
      maxHorizontalOverflowPx: 4,
    }).ok, false);
  });

  test('OSS showcase hygiene: no stray PR#10 root files, optimized social-preview <= 300 KB, valid README media links', () => {
    assert.equal(fs.existsSync(path.join(ROOT, 'SUMMARY.md')), false, 'SUMMARY.md must not exist');
    assert.equal(fs.existsSync(path.join(ROOT, 'TEAMWORK_BRIEF.md')), false, 'TEAMWORK_BRIEF.md must not exist');
    assert.equal(fs.existsSync(path.join(ROOT, 'docs', 'media', 'cover.png')), false, 'Duplicate docs/media/cover.png must be removed');

    const socialPreviewPath = path.join(ROOT, 'public', 'social-preview.png');
    assert.equal(fs.existsSync(socialPreviewPath), true, 'public/social-preview.png must exist');
    const previewBytes = fs.statSync(socialPreviewPath).size;
    assert.ok(previewBytes > 0 && previewBytes <= 300 * 1024, `public/social-preview.png must be <= 300 KB, got ${(previewBytes / 1024).toFixed(1)} KB`);

    // Every local image referenced in README.md, README.ru.md, README.zh-CN.md must resolve on disk
    for (const readme of ['README.md', 'README.ru.md', 'README.zh-CN.md']) {
      const content = fs.readFileSync(path.join(ROOT, readme), 'utf8');
      const imgRe = /<img\b[^>]*\bsrc="([^"]+)"/gi;
      let match;
      let count = 0;
      while ((match = imgRe.exec(content)) !== null) {
        const src = match[1];
        if (/^https?:\/\//i.test(src)) continue;
        count += 1;
        const abs = path.resolve(ROOT, src);
        assert.equal(fs.existsSync(abs), true, `Broken image link "${src}" in ${readme}`);
      }
      assert.ok(count >= 7, `Expected >=7 local media links in ${readme}, found ${count}`);
    }

    // CODE_OF_CONDUCT.md must not route conduct reports to Security Advisories as the reporting channel
    const coc = fs.readFileSync(path.join(ROOT, 'CODE_OF_CONDUCT.md'), 'utf8');
    assert.equal(/reported privately via the repository’s \*\*Security → Advisories/i.test(coc), false);

    // docs/agents/domain.md must not contain boilerplate event-sourced-orders/postgres examples
    const domainDoc = fs.readFileSync(path.join(ROOT, 'docs', 'agents', 'domain.md'), 'utf8');
    assert.equal(/event-sourced-orders|postgres-for-write-model/i.test(domainDoc), false);
  });
});
