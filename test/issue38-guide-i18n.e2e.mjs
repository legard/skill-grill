import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  BASE_URL,
  createGamePage,
  withSuiteArtifacts,
} from './e2e-helper.mjs';
import { computeRank } from '../public/play/domain-core.js';

export async function issue38GuideAndTourColdStart(browser) {
  for (const locale of ['en', 'zh', 'ru']) {
    const { ctx, page } = await createGamePage(browser);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      // 1. Cold-start Run: zero leftover Ship Week BILLING-70 rules before any language switch
      await page.goto(`${BASE_URL}/?mode=run&seed=11&lang=${locale}&fast=1`);
      await page.waitForFunction(() => window.__GA_READY__);
      await page.click('#guide-btn');
      await page.click('#guide-tab-ref');
      const runRefText = await page.evaluate(() => document.getElementById('guide-panel-ref').innerText);
      assert.equal(/BILLING-70/.test(runRefText), false, `Run cold-start #guide must not leak Ship Week BILLING-70 (${locale})`);
      const runWayfinderText = await page.evaluate(() => document.querySelector('#guide [data-i18n-html="guideRulesS3Li11"]').textContent);
      const expectedWfRe = locale === 'ru' ? /Туман войны/i : (locale === 'zh' ? /战争迷雾/ : /Fog of War/i);
      assert.match(runWayfinderText, expectedWfRe, `Run cold-start #guide must show roguelite wayfinder rule (${locale}): ${runWayfinderText}`);
      const runMultiPath = await page.evaluate(() => document.querySelector('#guide [data-i18n-html="guideRouteMultiPath"]').textContent);
      assert.ok(runMultiPath.includes('/to-tickets'), `Run cold-start #guide must show roguelite multi-ticket route (${locale}): ${runMultiPath}`);
      assert.equal(await page.locator('#guide-ref-score-section').isVisible(), true, `Run #guide must show score/ranks section (${locale})`);
      await page.click('#guide-close');

      // 2. Cold-start Daily Grill on narrow_smart date (2026-04-01): zero BILLING-70, dynamic S/A thresholds, dynamic 0–80k Tour
      await page.goto(`${BASE_URL}/?mode=daily&date=2026-04-01&lang=${locale}&fast=1`);
      await page.waitForFunction(() => window.__GA_READY__);
      const dailyState = await page.evaluate(() => window.__GA__.state());
      const expectedRank = computeRank(dailyState, locale).breakdown;

      await page.click('#guide-btn');
      await page.click('#guide-tab-ref');
      const dailyRefText = await page.evaluate(() => document.getElementById('guide-panel-ref').innerText);
      assert.equal(/BILLING-70/.test(dailyRefText), false, `Daily cold-start #guide must not leak BILLING-70 (${locale})`);
      const dailyScoreText = await page.evaluate(() => document.querySelector('#guide [data-i18n-html="guideRef4Score"]').textContent);
      assert.ok(dailyScoreText.includes(String(expectedRank.sThreshold)), `Daily #guide must show dynamic S threshold ${expectedRank.sThreshold} (${locale}): ${dailyScoreText}`);
      assert.ok(dailyScoreText.includes(String(expectedRank.aThreshold)), `Daily #guide must show dynamic A threshold ${expectedRank.aThreshold} (${locale}): ${dailyScoreText}`);
      assert.equal(dailyScoreText.includes('180×N'), false, `Daily #guide must not show static 180×N formula (${locale}): ${dailyScoreText}`);

      // Roguelite Tour step 2 shows dynamic 0–80k & 81–145k under narrow_smart; step 3 separates stage files vs /retro guardrails
      await page.click('#guide-tour-btn');
      await page.waitForSelector('#tour-overlay:not([hidden])');
      await page.click('#tour-next');
      const tourStep2 = await page.textContent('#tour-text');
      assert.ok(tourStep2.includes('0–80k') && tourStep2.includes('81–145k'), `narrow_smart Tour step 2 must show 0–80k and 81–145k (${locale}): ${tourStep2}`);
      await page.click('#tour-next');
      const tourStep3 = await page.textContent('#tour-text');
      assert.equal(/Everything here survives|这里的一切都会跨|Всё здесь переживает/i.test(tourStep3), false, `Tour step 3 must not claim all Repo Files carry across stages (${locale}): ${tourStep3}`);
      await page.click('#tour-skip');

      // 3. Skill Codex legend has no "2-step /diagnosing-bugs"
      await page.click('#codex-btn');
      const codexFootnote = await page.evaluate(() => document.getElementById('codex-mode-footnote')?.textContent || '');
      assert.equal(/2-step|两步|два шага/i.test(codexFootnote), false, `Codex footnote must not claim 2-step /diagnosing-bugs (${locale}): ${codexFootnote}`);
      await page.click('#codex-close');

      assert.deepEqual(errors, [], `Zero pageerrors expected in ${locale}: ${errors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }
}

const isMain = path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url);
if (isMain) {
  const browser = await chromium.launch({ headless: true });
  try {
    await withSuiteArtifacts('issue38-guide-i18n', () => issue38GuideAndTourColdStart(browser));
    console.log('[PASS] issue38-guide-i18n (EN / ZH / RU cold-start #guide, dynamic Daily S/A, narrow_smart Tour, Codex legend)');
  } finally {
    await browser.close();
  }
}
