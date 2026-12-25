import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { BASE_URL, createGamePage } from './e2e-helper.mjs';
import { DAILY_MODIFIERS, getDailyInfo, observe } from '../public/play/rules.js';
import { chooseOptimalAction } from '../public/play/solver.js';

const CYRILLIC_RE = /[А-Яа-яЁё]/;
const HAN_RE = /\p{Script=Han}/u;
const FIXED_DAILY_DATE = '2026-06-15';

function parseArgs(argv = process.argv.slice(2)) {
  let filter = '';
  let smokeOnly = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--smoke') {
      smokeOnly = true;
    } else if (arg.startsWith('--filter=')) {
      filter = arg.slice('--filter='.length).trim();
    } else if (arg === '--filter' && argv[i + 1]) {
      filter = String(argv[++i]).trim();
    }
  }
  return { filter, smokeOnly };
}

function addDaysUtc(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function findDateForModifier(modId, startDate = '2026-01-01', maxScanDays = 60) {
  for (let offset = 0; offset < maxScanDays; offset += 1) {
    const dateStr = addDaysUtc(startDate, offset);
    if (getDailyInfo(dateStr).modifier.id === modId) return dateStr;
  }
  throw new Error(`Could not find a calendar date for daily modifier "${modId}" within ${maxScanDays} days of ${startDate}`);
}

async function openDailyPage(browser, {
  url,
  viewport = { width: 1280, height: 800 },
  mobile = false,
  meta = null,
  dailyHistory = null,
  extraInit = null,
} = {}) {
  const ctxOpts = mobile
    ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : {};
  const { ctx, page } = await createGamePage(browser, viewport, ctxOpts);
  const consoleErrors = [];
  const pageErrors = [];
  const failedResources = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });
  page.on('response', (res) => {
    if (res.url().startsWith(BASE_URL) && res.status() >= 400) {
      failedResources.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.addInitScript(({ seedMeta, seedDaily }) => {
    localStorage.setItem('skill_grill_tour_seen_v1', '1');
    if (!localStorage.getItem('skill-grill-meta-v1')) {
      const baseMeta = {
        seenSideModeBridge: ['run', 'daily', 'boss'],
        ...(seedMeta || {}),
      };
      localStorage.setItem('skill-grill-meta-v1', JSON.stringify(baseMeta));
    }
    if (seedDaily && !localStorage.getItem('skill-grill-daily-history-v1')) {
      localStorage.setItem('skill-grill-daily-history-v1', JSON.stringify(seedDaily));
    }
  }, { seedMeta: meta, seedDaily: dailyHistory });

  if (typeof extraInit === 'function') {
    await page.addInitScript(extraInit);
  }

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__GA_READY__ === true);
  await page.evaluate(() => {
    const bridge = document.getElementById('side-mode-bridge-modal');
    if (bridge && !bridge.hidden) document.getElementById('side-mode-bridge-go')?.click();
    const comic = document.getElementById('comic-overlay');
    if (comic && !comic.hidden) document.getElementById('comic-skip')?.click();
  });
  await page.evaluate(() => document.fonts?.ready);
  return { ctx, page, consoleErrors, pageErrors, failedResources };
}

async function assertLayoutHygiene(page, label, {
  consoleErrors,
  pageErrors,
  failedResources,
  expectedLang = null,
  checkLangPurity = false,
} = {}) {
  const metrics = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img')].filter((img) => {
      const style = window.getComputedStyle(img);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = img.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    await Promise.all(imgs.map((img) => (
      img.complete ? Promise.resolve() : new Promise((res) => { img.onload = res; img.onerror = res; })
    )));
    const brokenImages = imgs
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') || '(no-src)');
    return {
      lang: document.documentElement.lang,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      brokenImages,
      bodyText: document.body.innerText || '',
    };
  });

  if (expectedLang) {
    assert.equal(metrics.lang, expectedLang, `${label}: expected lang=${expectedLang}, got ${metrics.lang}`);
  }
  assert.deepEqual(consoleErrors, [], `${label}: console errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(pageErrors, [], `${label}: page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(failedResources, [], `${label}: failed resources: ${failedResources.join('; ')}`);
  assert.deepEqual(metrics.brokenImages, [], `${label}: broken visible images: ${metrics.brokenImages.join(', ')}`);
  assert.equal(metrics.overflowPx, 0, `${label}: horizontal overflow ${metrics.overflowPx}px (scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth})`);
  if (checkLangPurity && expectedLang === 'zh') {
    assert.match(metrics.bodyText, HAN_RE, `${label}: zh UI must render Simplified Chinese`);
  }
  if (checkLangPurity && expectedLang === 'en') {
    assert.equal(CYRILLIC_RE.test(metrics.bodyText), false, `${label}: en UI leaked Cyrillic`);
  }
}

async function switchLocale(page, targetLang, switcherSelector = '[data-ga-locale-switch]') {
  const btn = page.locator(`${switcherSelector} [data-lang-opt="${targetLang}"]`).first();
  await btn.click();
  await page.waitForFunction((l) => document.documentElement.lang === l, targetLang);
}

async function playDailyToEnd(page, { maxSteps = 120 } = {}) {
  for (let i = 0; i < maxSteps; i += 1) {
    const snap = await page.evaluate(() => {
      const debrief = document.getElementById('debrief-modal');
      if (debrief && !debrief.hidden) document.getElementById('debrief-close')?.click();
      return {
        state: window.__GA__.state(),
        legal: window.__GA__.legalActions(),
        status: window.__GA__.status(),
      };
    });
    if (snap.status !== 'playing') return snap;
    assert.ok(snap.legal && snap.legal.length > 0, `No legal actions in Daily Grill at step ${i}`);
    const actionId = chooseOptimalAction(observe(snap.state), snap.legal, { mode: 'optimal' });
    assert.ok(actionId, `Solver returned null action at step ${i}`);
    const ok = await page.evaluate((id) => Boolean(window.__GA__.step(id)), actionId);
    assert.equal(ok, true, `window.__GA__.step(${actionId}) failed at step ${i}`);
  }
  throw new Error(`Daily Grill did not finish within ${maxSteps} steps`);
}

// Fast (~4s) desktop smoke path wired into npm run check (test:smoke:desktop)
export async function dailySmoke(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
    url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=en&fast=1`,
  });
  try {
    await page.waitForSelector('#daily-mod-banner:not([hidden])');
    await page.waitForSelector('#hand-cards .playing-card');
    await assertLayoutHygiene(page, 'daily-smoke-en', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
    });

    await page.locator('#hand-cards .playing-card:not([disabled])').first().click();
    await page.waitForFunction(() => window.__GA__.state().turn >= 1);

    const snapBefore = await page.evaluate(() => window.__GA__.snapshot());
    for (const loc of ['zh', 'ru', 'en']) {
      await switchLocale(page, loc, '#locale-btn');
      await assertLayoutHygiene(page, `daily-smoke-${loc}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
      });
    }
    const snapAfter = await page.evaluate(() => window.__GA__.snapshot());
    assert.deepEqual(snapAfter, snapBefore, 'daily-smoke: live EN->ZH->RU->EN switch must preserve exact state');
  } finally {
    await ctx.close();
  }
  console.log('✓ daily-smoke (1280x800 Daily Grill banner -> move -> EN/ZH/RU hygiene, 0 errors)');
}

// 1. Daily Grill across all 8+ DAILY_MODIFIERS (banner, live rule invariant, full completion, EN/ZH/RU hygiene)
export async function dailyModifiersMatrix(browser) {
  assert.ok(DAILY_MODIFIERS.length >= 8, `Expected at least 8 DAILY_MODIFIERS, got ${DAILY_MODIFIERS.length}`);
  const langs = ['en', 'zh', 'ru'];

  for (let i = 0; i < DAILY_MODIFIERS.length; i += 1) {
    const mod = DAILY_MODIFIERS[i];
    const lang = langs[i % langs.length];
    const dateStr = findDateForModifier(mod.id);
    const info = getDailyInfo(dateStr, lang);

    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${dateStr}&lang=${lang}&fast=1`,
    });
    try {
      await page.waitForSelector('#daily-mod-banner:not([hidden])');
      const live = await page.evaluate(() => ({
        state: window.__GA__.state(),
        legal: window.__GA__.legalActions(),
        banner: document.getElementById('daily-mod-banner')?.innerText?.trim() || '',
      }));

      assert.equal(live.state.daily.active, true, `${mod.id}: daily.active must be true`);
      assert.equal(live.state.daily.dateStr, dateStr, `${mod.id}: daily.dateStr mismatch`);
      assert.equal(live.state.daily.modifier.id, mod.id, `${mod.id}: active modifier id mismatch`);
      assert.ok(live.banner.includes(info.modifier.title), `${mod.id} (${lang}): banner "${live.banner}" missing localized title "${info.modifier.title}"`);

      // Verify modifier-specific gameplay invariant on initial stage state
      if (mod.id === 'friday_95k') {
        assert.ok(live.state.contextK >= 104, `friday_95k must start >= 104k, got ${live.state.contextK}k`);
      } else if (mod.id === 'denis_mud') {
        assert.equal(live.state.mission.mudDebt, true, 'denis_mud must enable mission.mudDebt');
      } else if (mod.id === 'no_compact') {
        assert.equal(live.legal.includes('compact'), false, 'no_compact must disable /compact');
      } else if (mod.id === 'single_implement') {
        assert.equal(live.legal.includes('implement-spec'), false, 'single_implement must disable /implement-spec');
      } else if (mod.id === 'jargon_storm') {
        assert.equal(live.state.mission.jargonFog, true, 'jargon_storm must enable mission.jargonFog');
      } else if (mod.id === 'narrow_smart') {
        assert.equal(live.state.mission.smartZoneOverride, 80, 'narrow_smart must set smartZoneOverride=80');
      } else if (mod.id === 'tight_clock') {
        assert.ok(live.state.hoursLimit >= 5, `tight_clock hoursLimit floor must be >= 5, got ${live.state.hoursLimit}`);
      } else if (mod.id === 'strict_review') {
        assert.equal(live.state.mission.strictReview, true, 'strict_review must set mission.strictReview=true');
      }

      await assertLayoutHygiene(page, `daily-mod-${mod.id}-${lang}-table`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });

      const finalSnap = await playDailyToEnd(page);
      assert.equal(finalSnap.status, 'won', `${mod.id} (${dateStr}): optimal solver must win Daily Grill`);
      await page.waitForSelector('#end:not([hidden])');
      await assertLayoutHygiene(page, `daily-mod-${mod.id}-${lang}-end`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }
  console.log(`✓ daily-modifiers-matrix (all ${DAILY_MODIFIERS.length} modifiers verified & won across EN/ZH/RU)`);
}

// 2. 7-Day Daily Archive browsing, distinct modifiers, locked vs unlocked states, and launching a past date
export async function dailyArchiveSevenDays(browser) {
  // 2A. Locked profile shows 0/3 progress instead of archive buttons
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=en&fast=1`,
      meta: { trophies: [] },
      dailyHistory: { streak: 0, wins: 0, liveWins: 0, lastWinDate: null, playedDates: [] },
    });
    try {
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden])');
      const lockedArchive = await page.evaluate(() => ({
        stripExists: Boolean(document.getElementById('modes-daily-archive')),
        progressText: document.querySelector('#modes-modal .daily-archive-progress')?.textContent?.trim() || '',
      }));
      assert.equal(lockedArchive.stripExists, false, 'Locked profile must not expose #modes-daily-archive');
      assert.ok(lockedArchive.progressText.includes('0/3'), `Expected 0/3 archive unlock progress, got: ${lockedArchive.progressText}`);
      await assertLayoutHygiene(page, 'daily-archive-locked-en', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 2B. Unlocked profile (daily_streak_3) renders 7 archive days with 7 distinct modifiers + launches past date
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=en&fast=1`,
      meta: { trophies: ['daily_streak_3'] },
      extraInit: () => {
        if (!localStorage.getItem('skill-grill-daily-history-v1')) {
          const now = new Date();
          const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const d1 = fmt(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
          const d3 = fmt(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3));
          localStorage.setItem('skill-grill-daily-history-v1', JSON.stringify({
            playedDates: {
              [d1]: { won: true, liveWin: true, peakContextK: 68, tornadoCount: 0, repoHealth: 100 },
              [d3]: { won: true, liveWin: true, peakContextK: 72, tornadoCount: 0, repoHealth: 100 },
            },
          }));
        }
      },
    });
    try {
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden])');
      await page.waitForSelector('#modes-daily-archive .archive-day-btn');

      const archiveEntries = await page.evaluate(() => (
        [...document.querySelectorAll('#modes-daily-archive .archive-day-btn')].map((btn) => ({
          date: btn.dataset.dailyDate,
          cleared: btn.dataset.cleared === '1',
          modText: btn.querySelector('.archive-day-mod')?.textContent?.trim() || '',
        }))
      ));
      assert.equal(archiveEntries.length, 7, `7-day Archive must render 7 buttons, got ${archiveEntries.length}`);
      const distinctModIds = new Set(archiveEntries.map((e) => getDailyInfo(e.date).modifier.id));
      assert.equal(distinctModIds.size, 7, `7-day Archive must display 7 distinct modifiers, got ${[...distinctModIds].join(', ')}`);
      assert.equal(archiveEntries.filter((e) => e.cleared).length, 2, 'Archive must highlight the 2 cleared past dates');

      // Live EN -> ZH -> RU -> EN inside Modes modal with 7-day Archive open
      for (const loc of ['zh', 'ru', 'en']) {
        await switchLocale(page, loc, '#modes-locale-btn');
        await assertLayoutHygiene(page, `daily-archive-modes-${loc}`, {
          consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
        });
      }

      // Click an uncleared past date in Archive -> launches that exact historical Daily Grill
      const target = archiveEntries.find((e) => !e.cleared);
      assert.ok(target, 'Expected at least one uncleared day in 7-day Archive');
      await page.click(`#modes-daily-archive .archive-day-btn[data-daily-date="${target.date}"]`);
      await page.waitForFunction(() => document.getElementById('modes-modal')?.hidden === true);
      await page.waitForFunction((d) => window.__GA__.state().daily?.dateStr === d, target.date);

      const expectedModTitle = getDailyInfo(target.date, 'en').modifier.title;
      const bannerText = await page.innerText('#daily-mod-banner');
      assert.ok(bannerText.includes(expectedModTitle), `Archive launch banner "${bannerText}" missing "${expectedModTitle}"`);

      // Complete archived Daily Grill and verify #end-archive-btn re-opens archive
      const endSnap = await playDailyToEnd(page);
      assert.equal(endSnap.status, 'won');
      await page.waitForSelector('#end:not([hidden])');
      await page.waitForSelector('#end-archive-btn:not([hidden])');
      await page.click('#end-archive-btn');
      await page.waitForSelector('#modes-modal:not([hidden])');
      await page.waitForSelector('#modes-daily-archive');
      await assertLayoutHygiene(page, 'daily-archive-reopen-en', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }
  console.log('✓ daily-archive-7days (locked 0/3, unlocked 7 distinct modifiers, EN/ZH/RU, historical launch & #end-archive-btn)');
}

// 3. Cross-language Duels (?challenge= & ?duel=, EN/ZH/RU banner + verdict, honest defeat, guest persona)
export async function dailyCrossLanguageDuels(browser) {
  let copiedChallengeUrl;

  // 3A. RU player wins Daily Grill (2026-01-06 strict_review) and copies canonical ?challenge= invite
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=2026-01-06&lang=ru&fast=1`,
      extraInit: () => {
        window.__copiedTexts = [];
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async (text) => { window.__copiedTexts.push(String(text)); } },
        });
      },
    });
    try {
      const endSnap = await playDailyToEnd(page);
      assert.equal(endSnap.status, 'won');
      await page.waitForSelector('#end:not([hidden])');
      await page.click('#end-duel-btn');
      await page.waitForTimeout(60);

      const invite = await page.evaluate(() => window.__copiedTexts[window.__copiedTexts.length - 1] || '');
      assert.equal(invite.startsWith('http'), false, `Duel invite must include localized copy, not bare URL: ${invite}`);
      assert.ok(invite.includes('Скилл-Гриль'), `RU duel invite must use Скилл-Гриль: ${invite}`);
      const urlMatch = invite.match(/https?:\/\/\S+/);
      assert.ok(urlMatch && urlMatch[0].includes('?challenge='), `Canonical duel invite must include ?challenge=: ${invite}`);
      copiedChallengeUrl = urlMatch[0];
      await assertLayoutHygiene(page, 'daily-duel-sender-ru', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'ru',
      });
    } finally {
      await ctx.close();
    }
  }

  const duelToken = new URL(copiedChallengeUrl).searchParams.get('challenge');
  assert.ok(duelToken, 'Extracted ?challenge= token must be non-empty');

  // 3B. EN recipient opens via ?duel=<token>&lang=en -> live EN/ZH/RU banner + completion verdict + live toggle
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?duel=${encodeURIComponent(duelToken)}&lang=en&fast=1`,
    });
    try {
      await page.waitForSelector('#duel-challenge-banner:not([hidden])');
      const bannerEn = await page.innerText('#duel-challenge-banner');
      assert.equal(CYRILLIC_RE.test(bannerEn), false, `EN duel banner leaked Cyrillic: ${bannerEn}`);
      assert.ok(bannerEn.includes('Daily Grill #') && bannerEn.includes('Strict /code-review'), `EN duel banner mismatch: ${bannerEn}`);

      await switchLocale(page, 'zh', '[data-ga-locale-switch]');
      const bannerZh = await page.innerText('#duel-challenge-banner');
      assert.match(bannerZh, HAN_RE, `ZH duel banner must render Chinese: ${bannerZh}`);
      assert.equal(CYRILLIC_RE.test(bannerZh), false, `ZH duel banner leaked Cyrillic: ${bannerZh}`);

      await switchLocale(page, 'ru', '[data-ga-locale-switch]');
      const bannerRu = await page.innerText('#duel-challenge-banner');
      assert.ok(bannerRu.includes('Жёсткое /code-review'), `RU duel banner mismatch: ${bannerRu}`);

      await switchLocale(page, 'en', '[data-ga-locale-switch]');
      await assertLayoutHygiene(page, 'daily-duel-banner-en', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });

      const endSnap = await playDailyToEnd(page);
      assert.equal(endSnap.status, 'won');
      await page.waitForSelector('#end:not([hidden])');
      await page.waitForSelector('#end-duel-verdict:not([hidden])');

      const verdictEn = (await page.textContent('#end-duel-verdict'))?.trim() || '';
      assert.equal(CYRILLIC_RE.test(verdictEn), false, `EN duel verdict leaked Cyrillic: ${verdictEn}`);
      assert.ok(verdictEn.length > 10);

      await switchLocale(page, 'zh', '#end-locale-btn');
      assert.match((await page.textContent('#end-duel-verdict')) || '', HAN_RE, 'ZH duel verdict must render Chinese');
      await switchLocale(page, 'ru', '#end-locale-btn');
      assert.match((await page.textContent('#end-duel-verdict')) || '', CYRILLIC_RE, 'RU duel verdict must render Russian');
      await switchLocale(page, 'en', '#end-locale-btn');
      await assertLayoutHygiene(page, 'daily-duel-verdict-en', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 3C. ZH recipient opens canonical ?challenge=<token>&lang=zh directly
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?challenge=${encodeURIComponent(duelToken)}&lang=zh&fast=1`,
    });
    try {
      await page.waitForSelector('#duel-challenge-banner:not([hidden])');
      const bannerZh = await page.innerText('#duel-challenge-banner');
      assert.match(bannerZh, HAN_RE, `ZH ?challenge= banner must render Chinese: ${bannerZh}`);
      assert.equal(CYRILLIC_RE.test(bannerZh), false, `ZH ?challenge= banner leaked Cyrillic: ${bannerZh}`);
      await assertLayoutHygiene(page, 'daily-duel-recipient-zh', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'zh', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 3D. Honest defeat verdict on Daily duel (repoHealth=0 must say Daily Grill failed even if score > target)
  {
    const info = getDailyInfo('2026-04-12');
    const payload = Buffer.from(JSON.stringify({
      v: 2,
      ruleset: 2,
      mode: 'daily',
      date: '2026-04-12',
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      score: 100,
      rank: 'A',
      hp: 90,
    })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?challenge=${payload}&lang=en&fast=1`,
    });
    try {
      await page.evaluate(() => {
        const s = window.__GA__.state();
        s.score = 2500;
        s.repoHealth = 0;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      const lostVerdict = (await page.textContent('#end-duel-verdict'))?.trim() || '';
      assert.ok(lostVerdict.includes('Daily Grill failed') && !lostVerdict.includes('Teammate still leads'),
        `EN lost Daily duel verdict must be honest: ${lostVerdict}`);
      await assertLayoutHygiene(page, 'daily-duel-honest-defeat-en', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ daily-cross-language-duels (RU -> EN/ZH ?challenge= & ?duel=, live EN/ZH/RU banner & verdict, honest defeat)');
}

// 4. Share Card (spoiler-free, glossary parity, no deleted Telegram button) & 760x440 Canvas PNG Release Pass
export async function dailyShareCardAndReleasePass(browser) {
  for (const lang of ['en', 'zh', 'ru']) {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=${lang}&fast=1`,
      extraInit: () => {
        window.__copiedTexts = [];
        window.__capturedPng = null;
        window.__capturedFilename = null;
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async (text) => { window.__copiedTexts.push(String(text)); } },
        });
        const origCreate = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (blob) => {
          if (blob && blob.type === 'image/png') {
            blob.arrayBuffer().then((buf) => {
              const bytes = new Uint8Array(buf);
              const view = new DataView(buf);
              window.__capturedPng = {
                size: bytes.length,
                sig: [...bytes.slice(0, 8)],
                width: bytes.length >= 24 ? view.getUint32(16, false) : 0,
                height: bytes.length >= 24 ? view.getUint32(20, false) : 0,
              };
            });
          }
          return origCreate(blob);
        };
        const origClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
          if (this.download) {
            window.__capturedFilename = this.download;
            return;
          }
          return origClick.apply(this, arguments);
        };
      },
    });
    try {
      const endSnap = await playDailyToEnd(page);
      assert.equal(endSnap.status, 'won');
      await page.waitForSelector('#end:not([hidden])');
      await page.waitForSelector('#daily-share-box:not([hidden])');

      const shareInfo = await page.evaluate(() => ({
        title: document.querySelector('#daily-share-box .daily-share-title')?.textContent?.trim() || '',
        preview: document.getElementById('daily-share-preview')?.textContent || '',
        tgBtnExists: Boolean(document.getElementById('daily-share-tg-btn')),
      }));
      assert.equal(shareInfo.tgBtnExists, false, `${lang}: legacy #daily-share-tg-btn must not exist`);
      assert.ok(shareInfo.title.length > 0, `${lang}: share box title must be non-empty`);
      const expectedBrand = lang === 'ru' ? 'Скилл-Гриль' : 'Skill Grill';
      assert.ok(shareInfo.preview.includes(expectedBrand), `${lang}: share preview must use glossary brand "${expectedBrand}": ${shareInfo.preview}`);

      // Copy share card to clipboard
      await page.click('#daily-share-copy-btn');
      await page.waitForTimeout(50);
      const copied = await page.evaluate(() => window.__copiedTexts[window.__copiedTexts.length - 1] || '');
      assert.equal(copied, shareInfo.preview, `${lang}: #daily-share-copy-btn must copy exact share preview`);

      // Export 760x440 PNG Release Pass
      await page.click('#end-share-png-btn');
      await page.waitForFunction(() => window.__capturedPng !== null);
      const pngRes = await page.evaluate(() => ({
        png: window.__capturedPng,
        filename: window.__capturedFilename,
        btnText: document.getElementById('end-share-png-btn')?.textContent?.trim() || '',
      }));
      assert.deepEqual(pngRes.png.sig, [137, 80, 78, 71, 13, 10, 26, 10], `${lang}: Release Pass must be a valid PNG`);
      assert.equal(pngRes.png.width, 760, `${lang}: Release Pass PNG width must be 760`);
      assert.equal(pngRes.png.height, 440, `${lang}: Release Pass PNG height must be 440`);
      assert.ok(pngRes.png.size > 4000, `${lang}: Release Pass PNG unexpectedly small (${pngRes.png.size} bytes)`);
      assert.equal(pngRes.filename, 'skill-grill-pass.png', `${lang}: Release Pass filename mismatch`);
      if (lang === 'en') {
        assert.ok(pngRes.btnText.includes('Release Pass ready'), `EN PNG ready button mismatch: ${pngRes.btnText}`);
      } else if (lang === 'zh') {
        assert.match(pngRes.btnText, HAN_RE, `ZH PNG ready button must render Chinese: ${pngRes.btnText}`);
      }

      await assertLayoutHygiene(page, `daily-share-png-${lang}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }
  console.log('✓ daily-share-and-release-pass (EN/ZH/RU spoiler-free Share Card copy + 760x440 Canvas PNG Release Pass)');
}

// 5. Mobile (390x844) Daily Grill Table, 7-day Archive in Modes Modal, End Modal + EN/ZH/RU layout hygiene
export async function dailyMobileAndLocalesHygiene(browser) {
  for (const lang of ['en', 'zh', 'ru']) {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=${lang}&fast=1`,
      viewport: { width: 390, height: 844 },
      mobile: true,
      meta: { trophies: ['daily_streak_3'] },
      dailyHistory: {
        playedDates: {
          '2026-06-14': { won: true, liveWin: true, peakContextK: 68, tornadoCount: 0, repoHealth: 100 },
        },
      },
    });
    try {
      await page.waitForSelector('#daily-mod-banner:not([hidden])');
      await page.waitForSelector('#hand-cards .playing-card');
      await assertLayoutHygiene(page, `daily-mobile-table-${lang}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });

      // Open Modes Modal with 7-day Archive on 390x844 mobile
      await page.locator('#modes-btn').tap();
      await page.waitForSelector('#modes-modal:not([hidden])');
      await page.waitForSelector('#modes-daily-archive .archive-day-btn');
      assert.equal(await page.locator('#modes-daily-archive .archive-day-btn').count(), 7);
      await assertLayoutHygiene(page, `daily-mobile-archive-${lang}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });
      await page.locator('#modes-close').tap();
      await page.waitForFunction(() => document.getElementById('modes-modal')?.hidden === true);

      // Mobile 2-tap playing card commit
      await page.locator('#hand-cards .playing-card:not([disabled])').first().tap();
      await page.locator('#mobile-confirm-play').tap();
      await page.waitForFunction(() => window.__GA__.state().turn >= 1);

      // Finish Daily Grill and verify mobile End Modal + Share Card hygiene
      const endSnap = await playDailyToEnd(page);
      assert.equal(endSnap.status, 'won');
      await page.waitForSelector('#end:not([hidden])');
      await page.waitForSelector('#daily-share-box:not([hidden])');
      await assertLayoutHygiene(page, `daily-mobile-end-${lang}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }
  console.log('✓ daily-mobile-and-locales (390x844 EN/ZH/RU Daily Table, 7-day Archive, 2-tap play, End Modal + Share Card)');
}

const SUITES = [
  { name: 'daily-smoke', fn: dailySmoke },
  { name: 'daily-modifiers-matrix', fn: dailyModifiersMatrix },
  { name: 'daily-archive-7days', fn: dailyArchiveSevenDays },
  { name: 'daily-cross-language-duels', fn: dailyCrossLanguageDuels },
  { name: 'daily-share-and-release-pass', fn: dailyShareCardAndReleasePass },
  { name: 'daily-mobile-and-locales', fn: dailyMobileAndLocalesHygiene },
];

export async function dailyE2eSuite(browser, options = {}) {
  const { filter = '', smokeOnly = false } = options;
  const targets = smokeOnly
    ? SUITES.filter((s) => s.name === 'daily-smoke')
    : SUITES.filter((s) => !filter || s.name.toLowerCase().includes(filter.toLowerCase()) || new RegExp(filter, 'i').test(s.name));

  assert.ok(targets.length > 0, `No daily.e2e suites matched filter "${filter}"`);
  for (const suite of targets) {
    await suite.fn(browser);
  }
  return targets.length;
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  const t0 = Date.now();
  const browser = await chromium.launch({ headless: true });
  try {
    const ran = await dailyE2eSuite(browser, opts);
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`\nALL DAILY E2E CHECKS PASSED (${ran} suite(s), ${sec}s, 0 errors)!`);
  } finally {
    await browser.close();
  }
}
