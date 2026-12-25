#!/usr/bin/env node
// Capture fresh deterministic screenshots of Skill Grill into docs/media/ using Playwright.
// Uses page.route (no local port binding required).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { BASE_URL, createGamePage } from '../test/e2e-helper.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'docs', 'media');

async function dismissIntro(page) {
  if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
    await page.click('#comic-skip');
    await page.waitForFunction(() => document.getElementById('comic-overlay')?.hidden === true);
  }
}

async function captureTableShot(browser, lang, filename) {
  const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
  try {
    await page.addInitScript(() => localStorage.setItem('skill_grill_tour_seen_v1', '1'));
    await page.goto(`${BASE_URL}/?seed=11&lang=${lang}&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    await dismissIntro(page);
    await page.click('#hand-cards .playing-card[data-ga-action="setup"]');
    await page.waitForFunction(() => window.__GA__.state().turn === 1);
    // Move pointer off the already-played card so no redundant "Avoid when" warning tooltip stays open
    await page.mouse.move(10, 10);
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(OUT_DIR, filename) });
  } finally {
    await ctx.close();
  }
}

async function capture() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  try {
    // 1. EN main table (Stage 1, after 1 setup move, clean unobstructed board)
    await captureTableShot(browser, 'en', '01-table-en.png');

    // 2. EN Project Brief Dossier (Turn 0 so stage blockers and 0/5 checklist are 100% consistent)
    //    + 3. EN Skill Codex (with "Show all 25" checked to show full 25-card deck)
    {
      const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
      try {
        await page.addInitScript(() => localStorage.setItem('skill_grill_tour_seen_v1', '1'));
        await page.goto(`${BASE_URL}/?seed=11&lang=en&fast=1`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.__GA_READY__ === true);
        await dismissIntro(page);

        await page.click('#mission-brief-btn');
        await page.waitForSelector('#project-journal[open]');
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(OUT_DIR, '02-dossier-en.png') });
        await page.click('#project-close');
        await page.waitForFunction(() => !document.getElementById('project-journal').open);

        await page.evaluate(() => {
          window.__GA__.step('setup');
          window.__GA__.step('grill');
        });
        await page.click('#codex-btn');
        await page.waitForSelector('#codex-modal:not([hidden])');
        await page.check('#codex-show-all');
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(OUT_DIR, '03-codex-en.png') });
      } finally {
        await ctx.close();
      }
    }

    // 4. ZH main table & 5. RU main table
    await captureTableShot(browser, 'zh', '04-table-zh.png');
    await captureTableShot(browser, 'ru', '05-table-ru.png');

    console.log('Captured screenshots in docs/media/: 01-table-en.png, 02-dossier-en.png, 03-codex-en.png, 04-table-zh.png, 05-table-ru.png');
  } finally {
    await browser.close();
  }
}

capture().catch((err) => {
  console.error(err);
  process.exit(1);
});
