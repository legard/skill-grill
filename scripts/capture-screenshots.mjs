#!/usr/bin/env node
// Capture fresh deterministic screenshots of Skill Grill across all 3 modes (Ship Week, Free Run, Daily Grill),
// Skill Codex, and EN / ZH / RU into docs/media/ using Playwright + palette PNG optimization.
// Uses page.route (no local port binding required).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { BASE_URL, createGamePage } from '../test/e2e-helper.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'docs', 'media');
const FIXED_RUN_SEED = 42;
const FIXED_DAILY_DATE = '2026-06-15';

function optimizePng(rawPath, outPath, tmpDir) {
  const palettePath = path.join(tmpDir, `${path.basename(outPath)}.palette.png`);
  execFileSync('ffmpeg', [
    '-y', '-i', rawPath,
    '-vf', 'scale=880:-1:flags=lanczos,palettegen=max_colors=256:stats_mode=single',
    palettePath,
  ], { stdio: 'pipe' });
  execFileSync('ffmpeg', [
    '-y', '-i', rawPath, '-i', palettePath,
    '-lavfi', 'scale=880:-1:flags=lanczos [x]; [x][1:v] paletteuse=dither=sierra2_4a',
    '-compression_level', '9',
    outPath,
  ], { stdio: 'pipe' });
}

async function dismissOverlays(page) {
  await page.evaluate(() => {
    const comic = document.getElementById('comic-overlay');
    if (comic && !comic.hidden) document.getElementById('comic-skip')?.click();
  });
  await page.waitForTimeout(150);
}

async function snap(page, filename, tmpDir) {
  await page.mouse.move(10, 10);
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(250);
  const rawPath = path.join(tmpDir, filename);
  const outPath = path.join(OUT_DIR, filename);
  await page.screenshot({ path: rawPath, type: 'png' });
  optimizePng(rawPath, outPath, tmpDir);
  return (fs.statSync(outPath).size / 1024).toFixed(1);
}

async function seedDefaults(page) {
  await page.addInitScript(() => {
    localStorage.setItem('skill_grill_tour_seen_v1', '1');
    localStorage.setItem('skill-grill-meta-v1', JSON.stringify({
      trophies: [],
    }));
  });
}

async function captureTableShot(browser, lang, filename, tmpDir) {
  const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
  try {
    await seedDefaults(page);
    await page.goto(`${BASE_URL}/?seed=11&lang=${lang}&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    await dismissOverlays(page);
    await page.click('#hand-cards .playing-card[data-ga-action="setup"]');
    await page.waitForFunction(() => window.__GA__.state().turn === 1);
    return await snap(page, filename, tmpDir);
  } finally {
    await ctx.close();
  }
}

async function capture() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-grill-shots-'));
  const browser = await chromium.launch({ headless: true });

  try {
    const sizes = {};
    // 1. Ship Week main table (EN)
    sizes['01-table-en.png'] = await captureTableShot(browser, 'en', '01-table-en.png', tmpDir);

    // 2. Free Run 5-day branching roguelite map (EN)
    {
      const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
      try {
        await seedDefaults(page);
        await page.goto(`${BASE_URL}/?mode=run&seed=${FIXED_RUN_SEED}&lang=en&fast=1`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.__GA_READY__ === true);
        await dismissOverlays(page);
        await page.waitForSelector('#run-map-panel:not([hidden])');
        sizes['02-run-map-en.png'] = await snap(page, '02-run-map-en.png', tmpDir);
      } finally {
        await ctx.close();
      }
    }

    // 3. Daily Grill table with rotating modifier banner (EN, mocked live date — no ARCHIVE DAY clutter)
    {
      const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
      try {
        await seedDefaults(page);
        await page.addInitScript((isoDate) => {
          const fixedTs = Date.parse(`${isoDate}T12:00:00Z`);
          const RealDate = Date;
          class FixedDate extends RealDate {
            constructor(...args) {
              if (args.length === 0) super(fixedTs);
              else super(...args);
            }
            static now() { return fixedTs; }
          }
          window.Date = FixedDate;
        }, FIXED_DAILY_DATE);
        await page.goto(`${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=en&fast=1`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.__GA_READY__ === true);
        await dismissOverlays(page);
        await page.waitForSelector('#daily-mod-banner:not([hidden])');
        await page.waitForSelector('#hand-cards .playing-card');
        const archiveHidden = await page.evaluate(() => document.getElementById('archive-day-pill')?.hidden === true);
        if (!archiveHidden) throw new Error('Expected live Daily Grill without #archive-day-pill in 03-daily-en.png');
        sizes['03-daily-en.png'] = await snap(page, '03-daily-en.png', tmpDir);
      } finally {
        await ctx.close();
      }
    }

    // 4. 25-card Skill Codex (EN, personal scope with realistic unlocked cards — never 0/25)
    {
      const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
      try {
        await seedDefaults(page);
        await page.addInitScript(() => {
          const unlockedSkills = [
            'setup',
            'grill',
            'grill-me',
            'prototype',
            'to-spec',
            'to-tickets',
            'implement',
            'implement-spec',
            'tdd',
            'code-review',
            'pr',
            'retro',
            'diagnose',
            'arch',
            'clear',
            'handoff',
          ];
          localStorage.setItem('skill-grill-codex-seen-v1', JSON.stringify(unlockedSkills));
        });
        await page.goto(`${BASE_URL}/?lang=en&fast=1`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.__GA_READY__ === true);
        await dismissOverlays(page);
        await page.click('#codex-btn');
        await page.waitForSelector('#codex-modal:not([hidden])');
        const progressText = await page.textContent('#codex-progress');
        if (!progressText || /\b0\/25\b/.test(progressText)) {
          throw new Error(`Expected realistic unlocked Codex progress, got "${progressText}"`);
        }
        sizes['04-codex-en.png'] = await snap(page, '04-codex-en.png', tmpDir);
      } finally {
        await ctx.close();
      }
    }

    // 5. Ship Week table in Simplified Chinese (ZH) & 6. Russian (RU)
    sizes['05-table-zh.png'] = await captureTableShot(browser, 'zh', '05-table-zh.png', tmpDir);
    sizes['06-table-ru.png'] = await captureTableShot(browser, 'ru', '06-table-ru.png', tmpDir);

    const summary = Object.entries(sizes).map(([f, kb]) => `${f} (${kb} KB)`).join(', ');
    console.log(`Captured optimized screenshots in docs/media/: ${summary}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await browser.close();
  }
}

capture().catch((err) => {
  console.error(err);
  process.exit(1);
});
