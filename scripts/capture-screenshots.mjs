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

async function capture() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  try {
    // 1. EN main table (Stage 1, after 1 setup move so Repo Files lights up)
    {
      const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
      await page.addInitScript(() => localStorage.setItem('skill_grill_tour_seen_v1', '1'));
      await page.goto(`${BASE_URL}/?seed=11&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
        await page.click('#comic-skip');
      }
      await page.click('#hand-cards .playing-card[data-ga-action="setup"]');
      await page.waitForFunction(() => window.__GA__.state().turn === 1);
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(OUT_DIR, '01-table-en.png') });

      // 2. EN Project Brief Dossier (Week Map tab)
      await page.click('#mission-brief-btn');
      await page.waitForSelector('#project-journal[open]');
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT_DIR, '02-dossier-en.png') });
      await page.click('#project-close');

      // 3. EN Skill Codex
      await page.click('#codex-btn');
      await page.waitForSelector('#codex-modal:not([hidden])');
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT_DIR, '03-codex-en.png') });
      await ctx.close();
    }

    // 4. ZH main table (Stage 1)
    {
      const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
      await page.addInitScript(() => localStorage.setItem('skill_grill_tour_seen_v1', '1'));
      await page.goto(`${BASE_URL}/?seed=11&lang=zh&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
        await page.click('#comic-skip');
      }
      await page.click('#hand-cards .playing-card[data-ga-action="setup"]');
      await page.waitForFunction(() => window.__GA__.state().turn === 1);
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(OUT_DIR, '04-table-zh.png') });
      await ctx.close();
    }

    console.log('Captured screenshots in docs/media/: 01-table-en.png, 02-dossier-en.png, 03-codex-en.png, 04-table-zh.png');
  } finally {
    await browser.close();
  }
}

capture().catch((err) => {
  console.error(err);
  process.exit(1);
});
