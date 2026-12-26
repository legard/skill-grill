import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  BASE_URL,
  CYRILLIC_RE,
  HAN_RE,
  assertLayoutHygiene,
  openModePage,
  parseE2eArgs,
  switchLocale,
  withSuiteArtifacts,
} from './e2e-helper.mjs';

// Fast desktop smoke path for Dark Matt (mode=boss) wired into npm run test:smoke
export async function bossSmoke(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openModePage(browser, {
    url: `${BASE_URL}/?mode=boss&seed=55&lang=en&fast=1`,
  });
  try {
    await page.waitForSelector('#boss-arena:not([hidden])');
    await page.waitForSelector('#boss-moves-grid .boss-move-btn:not([disabled])');
    await assertLayoutHygiene(page, 'boss-smoke-en', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
    });

    await page.locator('#boss-moves-grid .boss-move-btn:not([disabled])').first().click();
    await page.waitForFunction(() => window.__GA__.state().turn >= 1);

    const snapBefore = await page.evaluate(() => window.__GA__.snapshot());
    for (const loc of ['zh', 'ru', 'en']) {
      await switchLocale(page, loc, '#locale-btn');
      await assertLayoutHygiene(page, `boss-smoke-${loc}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
      });
    }
    const snapAfter = await page.evaluate(() => window.__GA__.snapshot());
    assert.deepEqual(snapAfter, snapBefore, 'boss-smoke: live EN->ZH->RU->EN switch must preserve exact state');
  } finally {
    await ctx.close();
  }
  console.log('✓ boss-smoke (1280x800 Dark Matt arena -> move -> EN/ZH/RU hygiene, 0 errors)');
}

// 1. Full Dark Matt boss battle: Phase 1 -> Phase 2, live hint + EN/ZH/RU switch, KO victory & JSON certificate
export async function bossFullFightAndLocales(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openModePage(browser, {
    url: `${BASE_URL}/?mode=boss&seed=55&lang=en&fast=1`,
  });
  try {
    await page.waitForSelector('#boss-arena:not([hidden])');

    // Step into Phase 2 using optimal counter recommendations
    await page.evaluate(() => {
      let guard = 0;
      while (window.__GA__.status() === 'playing' && window.__GA__.state().boss.phase < 2 && guard++ < 15) {
        const st = window.__GA__.state();
        const rec = window.GAME_RULES.recommendAction(st, window.__GA__.legalActions());
        if (!window.__GA__.step(rec)) throw new Error(`Boss step failed: ${rec}`);
      }
    });
    await page.waitForFunction(() => window.__GA__.state().boss?.phase === 2);

    // Open Bot Whisper hint before live locale switching
    await page.click('#hint-btn');
    await page.waitForSelector('#news-consequence:not(:empty)');

    const beforeSwitch = await page.evaluate(() => ({
      state: window.__GA__.snapshot(),
      arenaText: document.getElementById('boss-arena')?.textContent || '',
      newsText: document.getElementById('news')?.textContent || '',
      roundPill: document.getElementById('boss-round-pill')?.textContent?.trim() || '',
      phasePill: document.getElementById('boss-phase-pill')?.textContent?.trim() || '',
      attackName: document.getElementById('boss-attack-name')?.textContent?.trim() || '',
      taunt: document.getElementById('boss-taunt-line')?.textContent?.trim() || '',
    }));

    assert.equal(beforeSwitch.state.boss.active, true);
    assert.equal(beforeSwitch.state.boss.phase, 2);
    assert.equal(CYRILLIC_RE.test(beforeSwitch.arenaText), false, `EN #boss-arena leaked Cyrillic: ${beforeSwitch.arenaText}`);
    assert.equal(CYRILLIC_RE.test(beforeSwitch.newsText), false, `EN #news leaked Cyrillic in boss fight: ${beforeSwitch.newsText}`);

    // Live switch EN -> ZH -> RU -> EN mid-boss-fight
    await switchLocale(page, 'zh', '#locale-btn');
    const inZh = await page.evaluate(() => ({
      state: window.__GA__.snapshot(),
      arenaText: document.getElementById('boss-arena')?.textContent || '',
    }));
    assert.deepEqual(inZh.state, beforeSwitch.state, 'EN -> ZH switch mid-boss-fight must preserve exact state');
    assert.match(inZh.arenaText, HAN_RE, 'ZH #boss-arena must render Simplified Chinese');
    await assertLayoutHygiene(page, 'boss-phase2-zh', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'zh', checkLangPurity: true,
    });

    await switchLocale(page, 'ru', '#locale-btn');
    const inRu = await page.evaluate(() => ({
      state: window.__GA__.snapshot(),
      arenaText: document.getElementById('boss-arena')?.textContent || '',
      newsText: document.getElementById('news')?.textContent || '',
      phasePill: document.getElementById('boss-phase-pill')?.textContent?.trim() || '',
      taunt: document.getElementById('boss-taunt-line')?.textContent?.trim() || '',
    }));
    assert.deepEqual(inRu.state, beforeSwitch.state, 'ZH -> RU switch mid-boss-fight must preserve exact state');
    assert.match(inRu.arenaText, CYRILLIC_RE, 'RU #boss-arena must render Russian text');
    assert.match(inRu.newsText, CYRILLIC_RE, 'RU #news must render Russian text');
    assert.notEqual(inRu.phasePill, beforeSwitch.phasePill);
    assert.notEqual(inRu.taunt, beforeSwitch.taunt);
    await assertLayoutHygiene(page, 'boss-phase2-ru', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'ru', checkLangPurity: true,
    });

    await switchLocale(page, 'en', '#locale-btn');
    assert.deepEqual(await page.evaluate(() => window.__GA__.snapshot()), beforeSwitch.state);

    // Finish boss fight to KO victory
    await page.evaluate(() => {
      let guard = 0;
      while (window.__GA__.status() === 'playing' && guard++ < 25) {
        const st = window.__GA__.state();
        const rec = window.GAME_RULES.recommendAction(st, window.__GA__.legalActions());
        if (!window.__GA__.step(rec)) throw new Error(`Boss KO step failed: ${rec}`);
      }
    });
    await page.waitForFunction(() => window.__GA__.status() === 'won');
    if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
      await page.click('#comic-skip');
    }
    await page.waitForSelector('#end:not([hidden])');

    const endEn = await page.evaluate(() => ({
      bossEndText: [
        '#end-seal', '#end-title', '#end-archetype', '#end-cause', '#end-facts', '#boss-cert-box', '#tally',
      ].map((sel) => document.querySelector(sel)?.textContent || '').join(' '),
      certText: document.querySelector('#boss-cert-box .boss-cert-pre')?.textContent || '',
    }));
    assert.equal(CYRILLIC_RE.test(endEn.bossEndText), false, `EN boss victory modal leaked Cyrillic: ${endEn.bossEndText}`);
    const parsedCert = JSON.parse(endEn.certText);
    assert.equal(parsedCert.verdict, 'PROMOTED_TO_PROD');
    assert.equal(parsedCert.title, 'The Rulemaker');
    assert.equal(parsedCert.opponent, 'Dark Matt · The Rulemaker');

    await assertLayoutHygiene(page, 'boss-victory-en', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
    });
  } finally {
    await ctx.close();
  }
  console.log('✓ boss-full-fight-and-locales (Phase 1 -> Phase 2 -> KO victory, EN/ZH/RU live switch & JSON cert)');
}

// 2. Mobile 390x844 ZH touch turn + defeat & rematch recovery
export async function bossMobileAndRematch(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openModePage(browser, {
    url: `${BASE_URL}/?mode=boss&seed=55&lang=zh&fast=1`,
    viewport: { width: 390, height: 844 },
    mobile: true,
  });
  try {
    await page.waitForSelector('#boss-arena:not([hidden])');
    await assertLayoutHygiene(page, 'boss-mobile-zh-start', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'zh', checkLangPurity: true,
    });

    // Execute an interactive touch turn on mobile 390x844
    const firstMove = page.locator('#boss-moves-grid .boss-move-btn:not([disabled])').first();
    await firstMove.waitFor({ state: 'visible' });
    await firstMove.tap();
    if (await page.isVisible('#mobile-confirm-play')) {
      await page.locator('#mobile-confirm-play').tap();
    }
    await page.waitForFunction(() => window.__GA__.state().turn >= 1);
    await assertLayoutHygiene(page, 'boss-mobile-zh-after-turn', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'zh', checkLangPurity: true,
    });

    // Trigger rematch via #restart after defeat and verify clean reset
    await page.evaluate(() => {
      let guard = 0;
      while (window.__GA__.status() === 'playing' && guard++ < 30) {
        const st = window.__GA__.state();
        const counterId = st.boss?.currentAttack?.counterId;
        const legal = window.__GA__.legalActions();
        const wrong = legal.find((a) => a.id !== counterId && a.id !== 'boss_guard' && a.id !== 'boss_super') || legal[0];
        if (!window.__GA__.step(wrong.id)) break;
      }
    });
    await page.waitForFunction(() => window.__GA__.status() !== 'playing');
    if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
      await page.locator('#comic-skip').tap();
    }
    await page.waitForSelector('#end:not([hidden])');
    await page.locator('#restart').tap();
    await page.waitForFunction(() => window.__GA__.status() === 'playing' && window.__GA__.state().turn === 0 && window.__GA__.state().boss?.active === true);
    const rematchInfo = await page.evaluate(() => ({
      pattern: window.__GA__.state().boss?.pattern,
      rematchCount: window.__GA__.state().boss?.rematchCount,
    }));
    assert.ok(rematchInfo.rematchCount >= 1, `Rematch must increment rematchCount (got ${rematchInfo.rematchCount})`);
    assert.ok(['cd_blitz', 'feint_surge'].includes(rematchInfo.pattern), `Rematch must activate a variable pattern (got ${rematchInfo.pattern})`);
    await assertLayoutHygiene(page, 'boss-mobile-zh-rematch', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'zh', checkLangPurity: true,
    });
  } finally {
    await ctx.close();
  }
  console.log('✓ boss-mobile-and-rematch (390x844 ZH touch turn, end screen & rematch recovery)');
}

// 3. #toggle-hide-badges profile reflection in Campaign + active Dark Matt combat parameter lock
export async function bossToggleHideBadgesSync(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openModePage(browser, {
    url: `${BASE_URL}/?mode=campaign&seed=1000&lang=en&fast=1`,
  });
  try {
    // Enable #toggle-hide-badges in Campaign pause menu and verify it stays checked on re-open
    await page.click('#pause');
    await page.waitForSelector('#menu:not([hidden])');
    assert.equal(await page.isChecked('#toggle-hide-badges'), false);
    await page.check('#toggle-hide-badges');
    await page.click('#resume');
    await page.click('#pause');
    assert.equal(await page.isChecked('#toggle-hide-badges'), true, '#toggle-hide-badges must reflect saved profile state in Campaign');
    await page.click('#resume');

    // Enter Dark Matt boss fight with saved profile hideBadges=true -> locked combatHardMode=true (180 HP, cdMax=3)
    await page.goto(`${BASE_URL}/?mode=boss&seed=55&lang=en&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__);
    await page.waitForSelector('#boss-arena:not([hidden])');
    const beforeToggle = await page.evaluate(() => ({
      checked: document.getElementById('toggle-hide-badges')?.checked,
      phase2Threshold: window.__GA__.state().boss?.phase2Threshold,
      cdMax: window.__GA__.state().boss?.cdMax,
      combatHardMode: window.__GA__.state().boss?.combatHardMode,
    }));
    assert.equal(beforeToggle.checked, true);
    assert.equal(beforeToggle.phase2Threshold, 180);
    assert.equal(beforeToggle.cdMax, 3);
    assert.equal(beforeToggle.combatHardMode, true);

    // Toggle OFF mid-fight via Pause menu (confirming forfeit modal when shown)
    await page.click('#pause');
    await page.waitForSelector('#menu:not([hidden])');
    await page.click('#toggle-hide-badges');
    await page.waitForSelector('#confirm-modal:not([hidden])');
    await page.click('#confirm-yes');
    await page.waitForFunction(() => !document.getElementById('toggle-hide-badges')?.checked);
    if (await page.isVisible('#menu:not([hidden])')) {
      await page.click('#resume');
    }
    const afterToggle = await page.evaluate(() => ({
      hardcoreQualified: window.__GA__.state().hardcoreQualified,
      phase2Threshold: window.__GA__.state().boss?.phase2Threshold,
      cdMax: window.__GA__.state().boss?.cdMax,
      combatHardMode: window.__GA__.state().boss?.combatHardMode,
      hpBefore: window.__GA__.state().boss?.playerHp,
    }));
    assert.equal(afterToggle.hardcoreQualified, false);
    assert.equal(afterToggle.phase2Threshold, 180, 'Active combat phase2Threshold must stay locked');
    assert.equal(afterToggle.cdMax, 3, 'Active combat cdMax must stay locked');
    assert.equal(afterToggle.combatHardMode, true, 'Active combatHardMode must stay locked');

    // Guard must still take locked hardcore damage (10), matching phase2Threshold/cdMax
    await page.click('#boss-moves-grid [data-ga-action="boss_guard"]');
    const hpAfter = await page.evaluate(() => window.__GA__.state().boss?.playerHp);
    assert.equal(afterToggle.hpBefore - hpAfter, 10, 'Mid-fight toggle must never desync guard damage from phase2Threshold/cdMax');

    await assertLayoutHygiene(page, 'boss-toggle-sync', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
    });
  } finally {
    await ctx.close();
  }
  console.log('✓ boss-toggle-hide-badges-sync (Campaign profile reflection + Dark Matt combat parameter lock)');
}

const SUITES = [
  { name: 'boss-smoke', fn: bossSmoke },
  { name: 'boss-full-fight-and-locales', fn: bossFullFightAndLocales },
  { name: 'boss-mobile-and-rematch', fn: bossMobileAndRematch },
  { name: 'boss-toggle-hide-badges-sync', fn: bossToggleHideBadgesSync },
];

export async function bossE2eSuite(browser, options = {}) {
  const { filter = '', smokeOnly = false } = options;
  const targets = smokeOnly
    ? SUITES.filter((s) => s.name === 'boss-smoke')
    : SUITES.filter((s) => !filter || s.name.toLowerCase().includes(filter.toLowerCase()) || new RegExp(filter, 'i').test(s.name));

  assert.ok(targets.length > 0, `No boss.e2e suites matched filter "${filter}"`);
  for (const suite of targets) {
    await withSuiteArtifacts(suite.name, () => suite.fn(browser));
  }
  return targets.length;
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const opts = parseE2eArgs(process.argv.slice(2));
  const t0 = Date.now();
  const browser = await chromium.launch({ headless: true });
  try {
    const ran = await bossE2eSuite(browser, opts);
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`\nALL BOSS E2E CHECKS PASSED (${ran} suite(s), ${sec}s, 0 errors)!`);
  } finally {
    await browser.close();
  }
}
