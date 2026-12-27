#!/usr/bin/env node
// Deterministic visual audit screenshot & telemetry capture for Roguelite Run (+ Overtime),
// Daily Grill (+ Archive / Duels), and Modes Modal across EN / ZH / RU (desktop + mobile).
// Uses Playwright page.route via test/e2e-helper.mjs (no local port binding required).
//
// Usage:
//   node scripts/capture-roguelite-screenshots.mjs [--out <dir>] [--langs en,zh,ru] [--check]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { BASE_URL, createGamePage } from '../test/e2e-helper.mjs';
import { encodeDuelPayload, observe } from '../public/play/rules.js';
import { chooseOptimalAction } from '../public/play/solver.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const FIXED_RUN_SEED = 42;
const FIXED_DAILY_DATE = '2026-06-15';
const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
};

export function parseArgs(argv) {
  let outDir = path.resolve(ROOT, '.tmp', 'visual-audit', 'current');
  let langs = ['en', 'zh', 'ru'];
  let check = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) {
      outDir = path.resolve(ROOT, argv[++i]);
    } else if (arg.startsWith('--out=')) {
      outDir = path.resolve(ROOT, arg.slice('--out='.length));
    } else if (arg === '--langs' && argv[i + 1]) {
      langs = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg.startsWith('--langs=')) {
      langs = arg.slice('--langs='.length).split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg === '--check') {
      check = true;
    }
  }
  return { outDir, langs, check };
}

export function evaluateCaptureSummary(summary) {
  const failures = [];
  if (!summary || typeof summary !== 'object') {
    return { ok: false, failures: ['Missing capture summary'] };
  }
  if ((summary.totalShots || 0) <= 0) failures.push('totalShots=0');
  if ((summary.totalConsoleErrors || 0) > 0) failures.push(`consoleErrors=${summary.totalConsoleErrors}`);
  if ((summary.totalPageErrors || 0) > 0) failures.push(`pageErrors=${summary.totalPageErrors}`);
  if ((summary.totalBrokenImages || 0) > 0) failures.push(`brokenImages=${summary.totalBrokenImages}`);
  if ((summary.maxHorizontalOverflowPx || 0) > 0) failures.push(`maxOverflow=${summary.maxHorizontalOverflowPx}px`);
  return { ok: failures.length === 0, failures };
}

async function dismissBlockingOverlays(page) {
  await page.evaluate(() => {
    const bridge = document.getElementById('side-mode-bridge-modal');
    if (bridge && !bridge.hidden) {
      document.getElementById('side-mode-bridge-go')?.click();
    }
    const comic = document.getElementById('comic-overlay');
    if (comic && !comic.hidden) {
      document.getElementById('comic-skip')?.click();
    }
  });
  await page.waitForTimeout(150);
}

async function openSeededPage(browser, { url, viewportKind, unlockMeta = false }) {
  const viewport = VIEWPORTS[viewportKind];
  const ctxOpts = viewportKind === 'mobile'
    ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : {};
  const { ctx, page } = await createGamePage(browser, viewport, ctxOpts);
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });

  await page.addInitScript((shouldUnlock) => {
    localStorage.setItem('skill_grill_tour_seen_v1', '1');
    const meta = {
      seenSideModeBridge: ['run', 'daily', 'boss'],
      trophies: shouldUnlock
        ? ['daily_streak_3', 'run_winner', 'survived_vibecode', 's_rank']
        : [],
    };
    localStorage.setItem('skill-grill-meta-v1', JSON.stringify(meta));
  }, unlockMeta);

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__GA_READY__ === true);
  await dismissBlockingOverlays(page);
  await page.evaluate(() => document.fonts?.ready);
  return { ctx, page, consoleErrors, pageErrors };
}

async function collectAndSnap(page, outDir, filename, meta) {
  await page.mouse.move(4, 4);
  await page.waitForTimeout(260);
  const telemetry = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')].filter((img) => {
      const style = window.getComputedStyle(img);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = img.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    const brokenVisibleImages = imgs
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') || '(no-src)');
    return {
      docLang: document.documentElement.lang,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      brokenVisibleImages,
    };
  });
  const filePath = path.join(outDir, filename);
  await page.screenshot({ path: filePath });
  return {
    file: filename,
    ...meta,
    ...telemetry,
  };
}

async function autoplayUntil(page, stopPredicate, { maxSteps = 160 } = {}) {
  for (let i = 0; i < maxSteps; i++) {
    const snap = await page.evaluate(() => ({
      state: window.__GA__.state(),
      legal: window.__GA__.legalActions(),
      status: window.__GA__.status(),
    }));
    if (stopPredicate(snap)) return snap;
    if (!snap.legal || !snap.legal.length) {
      throw new Error(`No legal actions available at step ${i} (status=${snap.status})`);
    }
    const actionId = chooseOptimalAction(observe(snap.state), snap.legal, { mode: 'optimal' });
    if (!actionId) {
      throw new Error(`Solver returned null action at step ${i}`);
    }
    const ok = await page.evaluate((id) => {
      const debrief = document.getElementById('debrief-modal');
      if (debrief && !debrief.hidden) {
        document.getElementById('debrief-close')?.click();
      }
      return Boolean(window.__GA__.step(id));
    }, actionId);
    if (!ok) {
      throw new Error(`window.__GA__.step(${actionId}) failed at step ${i}`);
    }
  }
  throw new Error(`autoplayUntil did not satisfy stopPredicate within ${maxSteps} steps`);
}

async function captureLocale(browser, lang, outDir, results) {
  // 1-4: Desktop Roguelite Run (Map -> Table -> Overtime Choice Modal -> Overtime Day 6 Map)
  {
    const url = `${BASE_URL}/?mode=run&seed=${FIXED_RUN_SEED}&lang=${lang}&fast=1`;
    const { ctx, page, consoleErrors, pageErrors } = await openSeededPage(browser, {
      url,
      viewportKind: 'desktop',
    });
    try {
      await page.waitForSelector('#run-map-panel:not([hidden])');
      results.push(await collectAndSnap(page, outDir, `01-run-map-${lang}-desktop.png`, {
        screen: 'run-map', lang, viewport: 'desktop', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));

      await page.click('[data-ga-action="choose_node_0"]');
      await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
      await page.waitForSelector('#hand-cards .playing-card');
      results.push(await collectAndSnap(page, outDir, `02-run-table-${lang}-desktop.png`, {
        screen: 'run-table', lang, viewport: 'desktop', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));

      await autoplayUntil(page, ({ state }) => state.run?.phase === 'overtime_choice', { maxSteps: 180 });
      await page.waitForSelector('#overtime-modal:not([hidden])');
      results.push(await collectAndSnap(page, outDir, `03-run-overtime-modal-${lang}-desktop.png`, {
        screen: 'run-overtime-modal', lang, viewport: 'desktop', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));

      await page.click('#overtime-enter-btn');
      await page.waitForSelector('#run-map-panel:not([hidden])');
      await page.waitForSelector('#run-map-overtime-strip:not([hidden])');
      results.push(await collectAndSnap(page, outDir, `04-run-overtime-map-${lang}-desktop.png`, {
        screen: 'run-overtime-map', lang, viewport: 'desktop', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));
    } finally {
      await ctx.close();
    }
  }

  // 5-6: Desktop Daily Grill (Table -> End Modal with Share Card)
  let duelToken;
  {
    const url = `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=${lang}&fast=1`;
    const { ctx, page, consoleErrors, pageErrors } = await openSeededPage(browser, {
      url,
      viewportKind: 'desktop',
    });
    try {
      await page.waitForSelector('#daily-mod-banner:not([hidden])');
      await page.waitForSelector('#hand-cards .playing-card');
      results.push(await collectAndSnap(page, outDir, `05-daily-table-${lang}-desktop.png`, {
        screen: 'daily-table', lang, viewport: 'desktop', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));

      const finalSnap = await autoplayUntil(page, ({ status }) => status !== 'playing', { maxSteps: 90 });
      await page.waitForSelector('#end:not([hidden])');
      results.push(await collectAndSnap(page, outDir, `06-daily-end-${lang}-desktop.png`, {
        screen: 'daily-end', lang, viewport: 'desktop', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));

      duelToken = encodeDuelPayload(finalSnap.state);
    } finally {
      await ctx.close();
    }
  }

  // 7: Desktop Daily Duel Banner
  if (duelToken) {
    const url = `${BASE_URL}/?challenge=${encodeURIComponent(duelToken)}&lang=${lang}&fast=1`;
    const { ctx, page, consoleErrors, pageErrors } = await openSeededPage(browser, {
      url,
      viewportKind: 'desktop',
    });
    try {
      await page.waitForSelector('#duel-challenge-banner:not([hidden])');
      results.push(await collectAndSnap(page, outDir, `07-daily-duel-${lang}-desktop.png`, {
        screen: 'daily-duel', lang, viewport: 'desktop', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));
    } finally {
      await ctx.close();
    }
  }

  // 8: Desktop Modes Modal (Personas + 7-Day Daily Archive unlocked)
  {
    const url = `${BASE_URL}/?mode=run&seed=${FIXED_RUN_SEED}&lang=${lang}&fast=1`;
    const { ctx, page, consoleErrors, pageErrors } = await openSeededPage(browser, {
      url,
      viewportKind: 'desktop',
      unlockMeta: true,
    });
    try {
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden])');
      await page.waitForSelector('#modes-daily-archive');
      results.push(await collectAndSnap(page, outDir, `08-modes-modal-${lang}-desktop.png`, {
        screen: 'modes-modal', lang, viewport: 'desktop', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));
    } finally {
      await ctx.close();
    }
  }

  // 9-10: Mobile Roguelite Run (Map + Table)
  {
    const url = `${BASE_URL}/?mode=run&seed=${FIXED_RUN_SEED}&lang=${lang}&fast=1`;
    const { ctx, page, consoleErrors, pageErrors } = await openSeededPage(browser, {
      url,
      viewportKind: 'mobile',
    });
    try {
      await page.waitForSelector('#run-map-panel:not([hidden])');
      results.push(await collectAndSnap(page, outDir, `09-run-map-${lang}-mobile.png`, {
        screen: 'run-map', lang, viewport: 'mobile', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));

      await page.click('[data-ga-action="choose_node_0"]');
      await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
      await page.waitForSelector('#hand-cards .playing-card');
      results.push(await collectAndSnap(page, outDir, `10-run-table-${lang}-mobile.png`, {
        screen: 'run-table', lang, viewport: 'mobile', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));
    } finally {
      await ctx.close();
    }
  }

  // 11: Mobile Daily Grill Table
  {
    const url = `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=${lang}&fast=1`;
    const { ctx, page, consoleErrors, pageErrors } = await openSeededPage(browser, {
      url,
      viewportKind: 'mobile',
    });
    try {
      await page.waitForSelector('#daily-mod-banner:not([hidden])');
      results.push(await collectAndSnap(page, outDir, `11-daily-table-${lang}-mobile.png`, {
        screen: 'daily-table', lang, viewport: 'mobile', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));
    } finally {
      await ctx.close();
    }
  }

  // 12: Mobile Modes Modal (Personas + 7-Day Daily Archive)
  {
    const url = `${BASE_URL}/?mode=run&seed=${FIXED_RUN_SEED}&lang=${lang}&fast=1`;
    const { ctx, page, consoleErrors, pageErrors } = await openSeededPage(browser, {
      url,
      viewportKind: 'mobile',
      unlockMeta: true,
    });
    try {
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden])');
      await page.waitForSelector('#modes-daily-archive');
      results.push(await collectAndSnap(page, outDir, `12-modes-modal-${lang}-mobile.png`, {
        screen: 'modes-modal', lang, viewport: 'mobile', consoleErrors: [...consoleErrors], pageErrors: [...pageErrors],
      }));
    } finally {
      await ctx.close();
    }
  }
}

async function main() {
  const { outDir, langs, check } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const results = [];
  try {
    for (const lang of langs) {
      await captureLocale(browser, lang, outDir, results);
    }
  } finally {
    await browser.close();
  }

  const summary = {
    capturedAt: new Date().toISOString(),
    seed: FIXED_RUN_SEED,
    dailyDate: FIXED_DAILY_DATE,
    totalShots: results.length,
    totalConsoleErrors: results.reduce((n, r) => n + r.consoleErrors.length, 0),
    totalPageErrors: results.reduce((n, r) => n + r.pageErrors.length, 0),
    totalBrokenImages: results.reduce((n, r) => n + r.brokenVisibleImages.length, 0),
    maxHorizontalOverflowPx: results.reduce((m, r) => Math.max(m, r.horizontalOverflowPx), 0),
    overflowScreens: results
      .filter((r) => r.horizontalOverflowPx > 0)
      .map((r) => ({ file: r.file, px: r.horizontalOverflowPx })),
    shots: results,
  };

  fs.writeFileSync(path.join(outDir, 'metrics.json'), JSON.stringify(summary, null, 2));
  console.log(
    `Captured ${summary.totalShots} screenshots in ${path.relative(ROOT, outDir)} | `
    + `consoleErrors=${summary.totalConsoleErrors} pageErrors=${summary.totalPageErrors} `
    + `brokenImages=${summary.totalBrokenImages} maxOverflow=${summary.maxHorizontalOverflowPx}px`,
  );
  if (summary.overflowScreens.length > 0) {
    console.log('Overflow detected:', JSON.stringify(summary.overflowScreens));
  }
  if (check) {
    const verdict = evaluateCaptureSummary(summary);
    if (!verdict.ok) {
      console.error(`Visual audit --check FAILED: ${verdict.failures.join(', ')}`);
      process.exitCode = 1;
    } else {
      console.log(`Visual audit --check PASSED (${summary.totalShots} frames, 0 errors, 0px overflow)`);
    }
  }
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
