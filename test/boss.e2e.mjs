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

// 4. Issue #34: Dark Matt feint_surge honest recoil feedback, dynamic -16/-18 HP Super warning, EX -50% copy & safe L2 at bossHp<=20
export async function bossFeintSurgeHonestFeedbackAndL2(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openModePage(browser, {
    url: `${BASE_URL}/?mode=boss&seed=55&lang=en&fast=1`,
  });
  try {
    await page.waitForSelector('#boss-arena:not([hidden])');

    // Configure feint_surge active Feint with bossHp=15 (<=20) and 100% Super Charge
    await page.evaluate(() => {
      const s = window.__GA__.state();
      s.boss.pattern = 'feint_surge';
      s.boss.phase = 2;
      s.boss.bossHp = 15;
      s.boss.playerHp = 100;
      s.boss.superCharge = 100;
      s.boss.combo = 5;
      s.boss.combatHardMode = false;
      s.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
      s.boss.currentAttackId = 'feint_bait';
      window.__GA__.restore(s);
    });

    // Verify dynamic -16 HP Normal warning label + Boss L2 recommends boss_guard (NOT boss_super!) at bossHp=15
    const beforeStep = await page.evaluate(() => {
      const superSub = document.querySelector('#boss-moves-grid [data-ga-action="boss_super"] .boss-move-sub')?.textContent?.trim() || '';
      const rec = window.GAME_RULES.recommendAction(window.__GA__.state(), window.__GA__.legalActions());
      return { superSub, rec };
    });
    assert.ok(beforeStep.superSub.includes('16') && !beforeStep.superSub.includes('{dmg}'), `Normal feint_surge Super label must show -16 HP: ${beforeStep.superSub}`);
    assert.equal(beforeStep.rec, 'boss_guard', `Boss L2 must recommend boss_guard into active Feint even at bossHp=15 (got ${beforeStep.rec})`);

    // Flip locked combatHardMode=true (with spoiler badges shown) -> dynamic -18 HP label
    await page.evaluate(() => {
      const s = window.__GA__.state();
      s.boss.combatHardMode = true;
      s.boss.bossHp = 120;
      window.__GA__.restore(s);
    });
    const hardSub = await page.evaluate(() => document.querySelector('#boss-moves-grid [data-ga-action="boss_super"] .boss-move-sub')?.textContent?.trim() || '');
    assert.ok(hardSub.includes('18') && !hardSub.includes('{dmg}'), `Hardcore feint_surge Super label must show -18 HP: ${hardSub}`);

    // Trigger non-lethal boss_super into active Feint -> honest recoil (ok=false, -18 HP, combo=0, valid stamp/consequence across EN/ZH/RU)
    await page.click('#boss-moves-grid [data-ga-action="boss_super"]');
    await page.waitForFunction(() => window.__GA__.state().boss?.playerHp === 82);
    const recoilState = await page.evaluate(() => ({
      ok: window.__GA__.state().ok,
      badMoves: window.__GA__.state().badMoves,
      combo: window.__GA__.state().boss?.combo,
      stamp: document.getElementById('news-stamp')?.textContent?.trim() || '',
      conseq: document.getElementById('news-consequence')?.textContent?.trim() || '',
    }));
    assert.equal(recoilState.ok, false, 'Non-lethal Super into Feint must set ok=false');
    assert.equal(recoilState.badMoves, 1, 'Non-lethal Super into Feint must increment badMoves');
    assert.equal(recoilState.combo, 0, 'Non-lethal Super into Feint must reset combo');
    assert.equal(recoilState.stamp.includes('boss_stamp_'), false, `Stamp leaked raw key: ${recoilState.stamp}`);
    assert.equal(/SUPER −50/i.test(recoilState.stamp), false, `Recoil must never stamp SUPER -50: ${recoilState.stamp}`);
    assert.ok(recoilState.conseq.includes('18'), `Recoil consequence must show -18 HP: ${recoilState.conseq}`);

    for (const loc of ['zh', 'ru', 'en']) {
      await switchLocale(page, loc, '#locale-btn');
      const localizedConseq = await page.evaluate(() => document.getElementById('news-consequence')?.textContent?.trim() || '');
      assert.ok(localizedConseq.includes('18') && !localizedConseq.includes('boss_conseq_'), `${loc}: localized Super recoil copy invalid: ${localizedConseq}`);
      await assertLayoutHygiene(page, `boss-issue34-super-recoil-${loc}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
      });
    }

    // Trigger boss_ex into active Feint -> reports actual -50% Super charge spent (NOT -25%)
    await page.evaluate(() => {
      const s = window.__GA__.state();
      s.boss.superCharge = 60;
      s.boss.playerHp = 100;
      s.boss.currentAttack = { id: 'feint_bait', phase: 2, counterId: 'boss_guard', isFeint: true, dmg: 40 };
      s.boss.currentAttackId = 'feint_bait';
      window.__GA__.restore(s);
    });
    await page.click('#boss-moves-grid [data-ga-action="boss_ex"]');
    await page.waitForFunction(() => window.__GA__.state().boss?.superCharge === 10);
    const exConseq = await page.evaluate(() => document.getElementById('news-consequence')?.textContent?.trim() || '');
    assert.ok(exConseq.includes('50%') && !exConseq.includes('25%'), `EX-into-Feint copy must report -50% charge: ${exConseq}`);
  } finally {
    await ctx.close();
  }
  console.log('✓ boss-feint-surge-honest-feedback-and-l2 (dynamic -16/-18 HP, honest recoil EN/ZH/RU, EX -50% copy & safe L2)');
}

const SUITES = [
  { name: 'boss-smoke', fn: bossSmoke },
  { name: 'boss-full-fight-and-locales', fn: bossFullFightAndLocales },
  { name: 'boss-mobile-and-rematch', fn: bossMobileAndRematch },
  { name: 'boss-toggle-hide-badges-sync', fn: bossToggleHideBadgesSync },
  { name: 'boss-feint-surge-honest-feedback-and-l2', fn: bossFeintSurgeHonestFeedbackAndL2 },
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
