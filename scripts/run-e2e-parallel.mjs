#!/usr/bin/env node
// Runs all 6 independent Playwright E2E shard groups in parallel without fail-fast,
// printing a full pass/fail summary across every shard.
//
// Usage:
//   node scripts/run-e2e-parallel.mjs [--concurrency=3] [--shards=campaign-1,campaign-2,...]

import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export const DEFAULT_E2E_SHARDS = Object.freeze([
  { id: 'campaign-1', script: 'test:e2e:campaign-1', args: ['test/browser.e2e.mjs', '--group=campaign-1'] },
  { id: 'campaign-2', script: 'test:e2e:campaign-2', args: ['test/browser.e2e.mjs', '--group=campaign-2'] },
  { id: 'campaign-3', script: 'test:e2e:campaign-3', args: ['test/browser.e2e.mjs', '--group=campaign-3'] },
  { id: 'run', script: 'test:e2e:run', args: ['test/run.e2e.mjs'] },
  { id: 'daily', script: 'test:e2e:daily', args: ['test/daily.e2e.mjs'] },
  { id: 'boss', script: 'test:e2e:boss', args: ['test/boss.e2e.mjs'] },
]);

export function parseParallelE2eArgs(argv, cpuCount = os.cpus().length) {
  const defaultConcurrency = Math.max(1, Math.min(3, Math.floor(cpuCount / 2) || 1));
  let concurrency = defaultConcurrency;
  let shardIds = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--concurrency' && argv[i + 1]) {
      concurrency = Number.parseInt(argv[++i], 10);
    } else if (arg.startsWith('--concurrency=')) {
      concurrency = Number.parseInt(arg.slice('--concurrency='.length), 10);
    } else if (arg === '--shards' && argv[i + 1]) {
      shardIds = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg.startsWith('--shards=')) {
      shardIds = arg.slice('--shards='.length).split(',').map((s) => s.trim()).filter(Boolean);
    }
  }

  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error(`Invalid --concurrency value: ${concurrency}`);
  }

  const byId = new Map(DEFAULT_E2E_SHARDS.map((s) => [s.id, s]));
  const shards = shardIds
    ? shardIds.map((id) => {
      const match = byId.get(id);
      if (!match) {
        throw new Error(`Unknown E2E shard "${id}". Valid shards: ${DEFAULT_E2E_SHARDS.map((s) => s.id).join(', ')}`);
      }
      return match;
    })
    : [...DEFAULT_E2E_SHARDS];

  if (shards.length === 0) {
    throw new Error('At least one E2E shard must be selected.');
  }

  return { concurrency: Math.min(concurrency, shards.length), shards };
}

function runShard(shard) {
  const startedAt = Date.now();
  return new Promise((resolve) => {
    const child = spawn(process.execPath, shard.args, {
      cwd: ROOT,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const chunks = [];
    child.stdout.on('data', (d) => chunks.push(d));
    child.stderr.on('data', (d) => chunks.push(d));
    child.on('error', (err) => {
      resolve({
        shard,
        ok: false,
        code: 1,
        durationSec: ((Date.now() - startedAt) / 1000).toFixed(1),
        output: `${Buffer.concat(chunks).toString('utf8')}\n${err?.stack || err}`,
      });
    });
    child.on('close', (code, signal) => {
      const ok = code === 0 && !signal;
      resolve({
        shard,
        ok,
        code: code ?? 1,
        signal: signal || null,
        durationSec: ((Date.now() - startedAt) / 1000).toFixed(1),
        output: Buffer.concat(chunks).toString('utf8'),
      });
    });
  });
}

async function main() {
  const { concurrency, shards } = parseParallelE2eArgs(process.argv.slice(2));
  const wallStart = Date.now();
  console.log(`[e2e:parallel] Running ${shards.length} shards (concurrency=${concurrency}): ${shards.map((s) => s.id).join(', ')}`);

  const results = new Array(shards.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < shards.length) {
      const idx = nextIdx++;
      const shard = shards[idx];
      console.log(`[e2e:parallel] START ${shard.id}`);
      const res = await runShard(shard);
      results[idx] = res;
      console.log(`[e2e:parallel] ${res.ok ? 'PASS' : 'FAIL'}  ${shard.id} (${res.durationSec}s)`);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const wallSec = ((Date.now() - wallStart) / 1000).toFixed(1);
  const failed = results.filter((r) => !r.ok);
  console.log(`[e2e:parallel] Summary: ${results.length - failed.length}/${results.length} shards passed in ${wallSec}s`);

  if (failed.length > 0) {
    for (const f of failed) {
      console.error(`\n=== FAILED SHARD: ${f.shard.id} (exit=${f.code}${f.signal ? `, signal=${f.signal}` : ''}, ${f.durationSec}s) ===`);
      console.error(f.output.trim() || '(no output)');
    }
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[e2e:parallel] ${err?.message || err}`);
    process.exit(1);
  });
}
