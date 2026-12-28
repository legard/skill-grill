import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CAMPAIGN_SHARDS,
  SUITE_REGISTRY,
  validateSuiteRegistry,
} from '../browser.e2e.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Issue #28 — CI E2E sharding, Pages HEAD guard, smoke/seams wiring & tooling hygiene', () => {
  test('SUITE_REGISTRY campaign shards cover 100% of campaign suites with zero duplicates or omissions', () => {
    const summary = validateSuiteRegistry(SUITE_REGISTRY, CAMPAIGN_SHARDS);
    assert.ok(CAMPAIGN_SHARDS.length >= 3, `Expected >=3 campaign shards, got ${CAMPAIGN_SHARDS.length}`);
    assert.equal(summary.campaignCount, summary.shardedCount);
    assert.ok(summary.campaignCount >= 30, `Expected >=30 campaign suites including seams-fix-issue17, got ${summary.campaignCount}`);

    const campaignSuites = SUITE_REGISTRY.filter((s) => s.groups.includes('campaign'));
    const union = [];
    for (const shard of CAMPAIGN_SHARDS) {
      const members = SUITE_REGISTRY.filter((s) => s.groups.includes(shard));
      assert.ok(members.length > 0, `Shard ${shard} must not be empty`);
      for (const m of members) union.push(m.id);
    }
    assert.equal(union.length, new Set(union).size, 'Shards must not duplicate any suite');
    assert.deepEqual(
      new Set(union),
      new Set(campaignSuites.map((s) => s.id)),
      'Union of campaign shards must exactly match 100% of campaign suites',
    );

    // seams-fix-issue17 must be registered in campaign + a shard
    const seams = SUITE_REGISTRY.find((s) => s.id === 'seams-fix-issue17');
    assert.ok(seams, 'seams-fix-issue17 must be registered in SUITE_REGISTRY');
    assert.equal(seams.groups.includes('campaign'), true, 'seams-fix-issue17 must belong to campaign group');
    assert.equal(
      seams.groups.filter((g) => CAMPAIGN_SHARDS.includes(g)).length,
      1,
      'seams-fix-issue17 must belong to exactly one campaign shard',
    );

    // Negative checks: validator catches omissions, duplicates, and empty shards
    const noop = () => {};
    assert.throws(
      () => validateSuiteRegistry([
        { id: 'a', groups: ['campaign', 'campaign-1'], fn: noop },
        { id: 'b', groups: ['campaign'], fn: noop },
      ], ['campaign-1']),
      /must belong to exactly one shard/,
    );
    assert.throws(
      () => validateSuiteRegistry([
        { id: 'a', groups: ['campaign', 'campaign-1', 'campaign-2'], fn: noop },
      ], ['campaign-1', 'campaign-2']),
      /multiple campaign shards/,
    );
    assert.throws(
      () => validateSuiteRegistry([
        { id: 'a', groups: ['campaign', 'campaign-1'], fn: noop },
        { id: 'a', groups: ['campaign', 'campaign-2'], fn: noop },
      ], ['campaign-1', 'campaign-2']),
      /Duplicate SUITE_REGISTRY id/,
    );
    assert.throws(
      () => validateSuiteRegistry([
        { id: 'a', groups: ['campaign', 'campaign-1'], fn: noop },
      ], ['campaign-1', 'campaign-2']),
      /0 registered suites/,
    );
  });

  test('smoke group executes mobile CJK campaign alongside desktop/run/daily/boss smoke checks', () => {
    const smokeIds = new Set(SUITE_REGISTRY.filter((s) => s.groups.includes('smoke')).map((s) => s.id));
    for (const required of ['T00 desktop-smoke', 'mobile-campaign-zh', 'run-smoke', 'daily-smoke', 'boss-smoke']) {
      assert.equal(smokeIds.has(required), true, `smoke group must include "${required}"`);
    }
  });

  test('CI workflow shards campaign E2E, sets inner step timeouts, pins Node via .nvmrc, and runs npm audit', () => {
    const ciYml = readText('.github/workflows/ci.yml');
    const pkg = JSON.parse(readText('package.json'));

    const matrixMatch = ciYml.match(/matrix:\s*\n\s*group:\s*\[([^\]]+)\]/);
    assert.ok(matrixMatch, 'ci.yml must define e2e-full matrix.group');
    const groups = matrixMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    assert.equal(groups.includes('campaign'), false, 'ci.yml e2e-full matrix must use sharded campaign-* groups, not sequential campaign');
    for (const expected of [...CAMPAIGN_SHARDS, 'run', 'daily', 'boss']) {
      assert.equal(groups.includes(expected), true, `ci.yml e2e-full matrix missing group "${expected}"`);
    }
    for (const group of groups) {
      const scriptName = `test:e2e:${group}`;
      assert.equal(typeof pkg.scripts?.[scriptName], 'string', `package.json missing script "${scriptName}" for CI matrix group "${group}"`);
    }

    // Inner step timeout must be strictly below the 20m job timeout so failure artifacts upload before cancellation
    const e2eSection = ciYml.slice(ciYml.indexOf('e2e-full:'));
    const jobTimeoutMatch = e2eSection.match(/^\s{4}timeout-minutes:\s*(\d+)/m);
    const stepTimeoutMatch = e2eSection.match(/Run Playwright E2E group[^\n]*\n\s+timeout-minutes:\s*(\d+)/);
    assert.ok(jobTimeoutMatch, 'e2e-full must declare job timeout-minutes');
    assert.ok(stepTimeoutMatch, 'e2e-full E2E execution step must declare inner timeout-minutes');
    assert.ok(
      Number(stepTimeoutMatch[1]) < Number(jobTimeoutMatch[1]),
      `e2e-full step timeout (${stepTimeoutMatch[1]}m) must be strictly less than job timeout (${jobTimeoutMatch[1]}m)`,
    );

    assert.match(ciYml, /npm audit --audit-level=high/, 'CI verify job must run npm audit --audit-level=high');
    assert.match(ciYml, /node-version-file:\s*['"]?\.nvmrc['"]?/, 'CI setup-node must read Node version from .nvmrc');

    const nvmrc = readText('.nvmrc').trim();
    assert.match(nvmrc, /^22(\.\d+\.\d+)?$/, `.nvmrc must pin Node 22.x, got "${nvmrc}"`);
  });

  test('deploy.yml guards GitHub Pages publish against refs/heads/main HEAD with least-privilege permissions', () => {
    const deployYml = readText('.github/workflows/deploy.yml');
    const packageIdx = deployYml.indexOf('  package:');
    const deployIdx = deployYml.indexOf('  deploy:');
    assert.ok(packageIdx > 0 && deployIdx > packageIdx, 'deploy.yml must define package and deploy jobs');

    const topSection = deployYml.slice(0, packageIdx);
    const packageSection = deployYml.slice(packageIdx, deployIdx);
    const deploySection = deployYml.slice(deployIdx);

    // HEAD guard checks refs/heads/main against workflow_run.head_sha in BOTH package and deploy (post-approval recheck)
    for (const [label, section] of [['package', packageSection], ['deploy', deploySection]]) {
      assert.match(section, /git\/ref\/heads\/main/, `${label} job must query refs/heads/main HEAD`);
      assert.match(section, /EXPECTED_SHA:\s*\$\{\{\s*github\.event\.workflow_run\.head_sha\s*\}\}/, `${label} job must compare workflow_run.head_sha`);
      assert.match(section, /\^\[0-9a-f\]\{40\}\$/, `${label} job must validate 40-hex SHA format`);
      assert.match(section, /exit 1/, `${label} job must fail closed on invalid/failed SHA lookup`);
      assert.match(section, /should_deploy=false/, `${label} job must set should_deploy=false on HEAD mismatch`);
      assert.match(section, /should_deploy=true/, `${label} job must set should_deploy=true on HEAD match`);
    }
    assert.match(deploySection, /if:\s*needs\.package\.outputs\.should_deploy\s*==\s*'true'/, 'deploy job must be gated by package should_deploy == true');
    const recheckIdx = deploySection.indexOf('id: head-recheck');
    const deployPagesIdx = deploySection.indexOf('uses: actions/deploy-pages@');
    assert.ok(recheckIdx > 0 && deployPagesIdx > recheckIdx, 'deploy job must run head-recheck step before actions/deploy-pages');
    assert.match(
      deploySection.slice(recheckIdx, deployPagesIdx),
      /if:\s*steps\.head-recheck\.outputs\.should_deploy\s*==\s*'true'/,
      'actions/deploy-pages must be gated by steps.head-recheck.outputs.should_deploy == true',
    );

    // Least-privilege permissions preserved: pages:write and id-token:write strictly in deploy job
    assert.equal(/pages:\s*write|id-token:\s*write/.test(topSection), false, 'Top-level workflow permissions must not grant pages/id-token write');
    assert.equal(/pages:\s*write|id-token:\s*write/.test(packageSection), false, 'package job must not grant pages/id-token write');
    assert.match(packageSection, /contents:\s*read/, 'package job must keep contents: read');
    assert.match(deploySection, /contents:\s*read/, 'deploy job must declare contents: read for head-recheck');
    assert.match(deploySection, /pages:\s*write/, 'deploy job must keep pages: write');
    assert.match(deploySection, /id-token:\s*write/, 'deploy job must keep id-token: write');
  });

  test('seams-fix-issue17.e2e.mjs idle-prefetch check uses deterministic network waits instead of fixed sleeps', () => {
    const seamsSrc = readText('test/seams-fix-issue17.e2e.mjs');
    const prefetchIdx = seamsSrc.indexOf('// 7. Idle prefetch');
    assert.ok(prefetchIdx > 0, 'Expected section 7 (Idle prefetch) in test/seams-fix-issue17.e2e.mjs');
    const prefetchBlock = seamsSrc.slice(prefetchIdx);
    assert.equal(prefetchBlock.includes('waitForTimeout'), false, 'Idle prefetch test must not use hard waitForTimeout sleep');
    assert.match(prefetchBlock, /page\.on\('response'/, 'Idle prefetch test must deterministically observe HTTP 200 responses');
  });
});
