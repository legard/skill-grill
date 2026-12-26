import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import { actOne } from './act-one.e2e.mjs';
import { bossSmoke } from './boss.e2e.mjs';
import { dailySmoke } from './daily.e2e.mjs';
import { campaignDesk } from './desk.e2e.mjs';
import {
  BASE_URL,
  GAME_DIR,
  HAN_RE,
  MIME,
  PUBLIC_DIR,
  assertLayoutHygiene,
  createGamePage,
  mountGameRoute,
  openModePage,
  parseE2eArgs,
  withSuiteArtifacts,
} from './e2e-helper.mjs';
import { graphs } from './graph.e2e.mjs';
import { interactiveGuide, skillComics } from './guide.e2e.mjs';
import { partner } from './partner.e2e.mjs';
import { projectWeek, reviewWeek } from './project.e2e.mjs';
import { releaseHints, releaseScreens } from './release.e2e.mjs';
import { runSmoke } from './run.e2e.mjs';
import { stageClarity } from './stage-clarity.e2e.mjs';
import { stageEntry } from './stage-entry.e2e.mjs';
import { thursday } from './thursday.e2e.mjs';
import { workshops } from './workshops.e2e.mjs';

export { BASE_URL, GAME_DIR, MIME, createGamePage, mountGameRoute };
export const parseE2eOptions = parseE2eArgs;

// T00: Fast desktop smoke check (1280x800, EN / ZH / RU, clean profile, comic dismiss, 1 move, 3-way switcher, M toggle, landing /)
export async function desktopSmoke(browser) {
  const errors = [];
  for (const loc of ['en', 'zh', 'ru']) {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    const failedResources = [];
    const consoleErrors = [];
    page.on('pageerror', (e) => errors.push(`desktop-smoke-${loc}: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (res) => {
      if (res.url().startsWith(BASE_URL) && res.status() >= 400) {
        failedResources.push(`${res.status()} ${res.url()}`);
      }
    });

    try {
      await page.goto(`${BASE_URL}/?seed=11&lang=${loc}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
        await page.click('#comic-skip');
      }
      await page.waitForFunction(() => document.getElementById('comic-overlay')?.hidden === true);
      assert.equal(
        await page.evaluate(() => document.getElementById('tour-overlay')?.hidden === true),
        true,
        `desktop-smoke (${loc}): closing strip_act1_open must NOT auto-start spotlight tour`,
      );

      const toSpecBtn = page.locator('#hand-cards .playing-card[data-ga-action="to-spec"]');
      await toSpecBtn.waitFor({ state: 'visible' });
      await toSpecBtn.hover();
      await page.waitForFunction(() => !document.getElementById('card-info')?.hidden);
      const r14Hover = await page.evaluate(() => ({
        forecast: document.querySelector('#card-info .ci-forecast')?.textContent?.trim() || '',
        hintedCount: document.querySelectorAll('#hand-cards .hinted').length,
      }));
      assert.equal(r14Hover.hintedCount, 0, `desktop-smoke (${loc}): R14 must keep 0 unsolicited card highlights on Stage 1 Turn 0`);
      assert.match(r14Hover.forecast, /48k/, `desktop-smoke (${loc}): R14 /to-spec hover must forecast 48k, got "${r14Hover.forecast}"`);
      assert.equal(/→\s*24k|откат|rollback|回滚/i.test(r14Hover.forecast), false, `desktop-smoke (${loc}): R14 hover leaked rollback: "${r14Hover.forecast}"`);
      await page.mouse.move(8, 8);

      const setupBtn = page.locator('#hand-cards .playing-card[data-ga-action="setup"]');
      await setupBtn.waitFor({ state: 'visible' });
      const box = await setupBtn.boundingBox();
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 1280 && box.y + box.height <= 800,
        `desktop-smoke (${loc}): setup card must fit inside 1280x800, got ${JSON.stringify(box)}`);

      await setupBtn.click();
      await page.waitForFunction(() => window.__GA__.state().turn === 1);
      await page.keyboard.press('m');

      const smokeState = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        turn: window.__GA__.state().turn,
        docsAgents: Boolean(window.__GA__.state().shelf?.docsAgents),
        focusedTable: document.getElementById('stage')?.dataset.focusedTable,
        repoHealthVisible: Boolean(document.querySelector('#stats [data-stat-id="health"]')),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        bodyText: document.body.innerText || '',
        audioMix: JSON.parse(localStorage.getItem('skill-grill-audio-mix-v1') || '{}'),
        masterMuted: Boolean(window.__GA_SOUND__?.masterMuted),
      }));
      assert.equal(smokeState.lang, loc);
      assert.equal(smokeState.turn, 1);
      assert.equal(smokeState.docsAgents, true);
      assert.equal(smokeState.focusedTable, '1', `desktop-smoke (${loc}): Campaign must run focused table`);
      assert.equal(smokeState.repoHealthVisible, false, `desktop-smoke (${loc}): Campaign must hide Repo Health`);
      assert.ok(smokeState.overflowX <= 0, `desktop-smoke (${loc}): horizontal overflow ${smokeState.overflowX}px`);
      if (loc === 'zh') {
        assert.match(smokeState.bodyText, HAN_RE, 'desktop-smoke (zh): must render Simplified Chinese text');
      }
      assert.equal(smokeState.masterMuted, true, `desktop-smoke (${loc}): M should master-mute audio`);
      assert.equal(smokeState.audioMix.masterMuted, true, `desktop-smoke (${loc}): M should persist masterMuted in skill-grill-audio-mix-v1`);
      assert.deepEqual(consoleErrors, [], `desktop-smoke (${loc}): console errors: ${consoleErrors.join('; ')}`);
      assert.deepEqual(failedResources, [], `desktop-smoke (${loc}): failed local resources: ${failedResources.join('; ')}`);

      // Verify direct 3-segment language switching preserves exact game state
      if (loc === 'en') {
        const snapBefore = await page.evaluate(() => window.__GA__.snapshot());
        await page.click('#locale-btn [data-lang-opt="zh"]');
        await page.waitForFunction(() => document.documentElement.lang === 'zh');
        await page.click('#locale-btn [data-lang-opt="ru"]');
        await page.waitForFunction(() => document.documentElement.lang === 'ru');
        await page.click('#locale-btn [data-lang-opt="en"]');
        await page.waitForFunction(() => document.documentElement.lang === 'en');
        const snapAfter = await page.evaluate(() => window.__GA__.snapshot());
        assert.deepEqual(snapAfter, snapBefore, '3-way EN->ZH->RU->EN switch must preserve exact game state');
      }
    } finally {
      await ctx.close();
    }
  }

  // Title page (/) smoke across EN / ZH / RU + launch navigation into /play/
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const landingErrors = [];
    page.on('pageerror', (e) => errors.push(`desktop-smoke-landing: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') landingErrors.push(msg.text());
    });
    try {
      await page.goto(`${BASE_URL}/?lang=en`, { waitUntil: 'networkidle' });
      for (const [loc, expectedBtn] of [['en', 'Ship Week'], ['zh', '上线周'], ['ru', 'Неделя до прода']]) {
        await page.click(`#lang-switch button[data-lang="${loc}"]`);
        await page.waitForFunction((l) => document.documentElement.lang === l, loc);
        const check = await page.evaluate(() => ({
          label: document.getElementById('label-campaign')?.textContent?.trim() || '',
          href: document.getElementById('link-campaign')?.getAttribute('href') || '',
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
        }));
        assert.equal(check.label, expectedBtn, `Landing (${loc}) primary CTA mismatch`);
        assert.equal(check.href, `./play/?mode=campaign&lang=${loc}`, `Landing (${loc}) launch href mismatch`);
        assert.ok(check.overflowX <= 0, `Landing (${loc}) horizontal overflow ${check.overflowX}px`);
      }
      await page.click('#lang-switch button[data-lang="en"]');
      await page.click('#link-campaign');
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
      assert.deepEqual(landingErrors, [], `Landing console errors: ${landingErrors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }
  assert.deepEqual(errors, [], `desktop-smoke pageerrors: ${errors.join('; ')}`);
  console.log('✓ T00 desktop-smoke (landing / + 1280x800 EN/ZH/RU boot + 3-way switcher, 0 errors)');
}

// 1. F1 (keyboard 1 on full 4-slot shelf opens picker + replaces slot 1 in roguelite_v1) & F11 (no s_rank on late start)
async function regressionF1AndF11(browser) {
  const { ctx, page } = await createGamePage(browser);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(`${BASE_URL}/?mode=run&seed=44&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    await page.locator('#run-fork-grid button').first().click();
    await page.waitForFunction(() => window.__GA__.state().run?.phase === 'stage');
    await page.evaluate(() => {
      const s = window.__GA__.state();
      s.shelf.retroChips = ['tdd_seams', 'double_review', 'clean_pr', 'quick_clear'];
      s.mission.retroWindow = true;
      s.mission.retroCleared = false;
      s.mission.retroChoices = ['auto_wizard', 'smart_compact'];
      s.mission.retroOptions = ['auto_wizard', 'smart_compact'];
      window.__GA__.restore(s);
    });
    const chipsBefore = await page.evaluate(() => window.__GA__.state().shelf.retroChips.slice());
    assert.equal(chipsBefore.length, 4);

    await page.keyboard.press('1');
    await page.waitForSelector('#shelf-chips .retro-chip-pill.is-replace-target[data-replace-slot]');
    assert.equal(await page.evaluate(() => window.__GA__.state().mission.retroWindow), true);
    assert.equal(await page.locator('#shelf-chips .retro-chip-pill.is-replace-target[data-replace-slot]').count(), 4);
    assert.equal(await page.locator('#retro-salvage-bar .rsb-slot-btn').count(), 0);

    await page.keyboard.press('2');
    await page.waitForFunction(() => window.__GA__.state().mission.retroWindow === false);
    const after = await page.evaluate(() => ({
      retroWindow: window.__GA__.state().mission.retroWindow,
      chips: window.__GA__.state().shelf.retroChips.slice(),
    }));
    assert.equal(after.chips[0], chipsBefore[0]);
    assert.notEqual(after.chips[1], chipsBefore[1]);
    assert.equal(after.retroWindow, false);

    // F11: Late-stage campaign start (startStage > 1) win never awards s_rank
    await page.goto(`${BASE_URL}/?level=10&seed=44&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    await page.evaluate(() => {
      const snap = window.__GA__.snapshot();
      snap.stagesCleared = snap.totalStages;
      window.__GA__.restore(snap);
    });
    await page.waitForFunction(() => window.__GA__.status() === 'won');
    const pracAfter = await page.evaluate(() => ({
      status: window.__GA__.status(),
      meta: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'),
    }));
    assert.equal(pracAfter.status, 'won');
    assert.equal((pracAfter.meta.trophies || []).includes('s_rank'), false);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
  console.log('✓ F1 (keyboard full-shelf picker) & F11 (late-start s_rank exclusion)');
}

// 2. F4 (Duel guest Lena persona + clearing duel banner on switching run)
async function regressionF4(browser) {
  const { ctx, page } = await createGamePage(browser);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    const duelPayload = Buffer.from(JSON.stringify({
      v: 2, ruleset: 2, mode: 'run', seed: 777, personaId: 'lena', days: 5, score: 650, rank: 'S', hp: 90,
    })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await page.goto(`${BASE_URL}/?challenge=${duelPayload}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);

    const duelState = await page.evaluate(() => ({
      personaId: window.__GA__.state().persona.id,
      seed: window.__GA__.state().seed,
      bannerVisible: !document.getElementById('duel-challenge-banner').hidden,
      metaPersona: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}').selectedPersona || 'default',
    }));
    assert.equal(duelState.personaId, 'lena');
    assert.equal(duelState.seed, 777);
    assert.equal(duelState.bannerVisible, true);
    assert.notEqual(duelState.metaPersona, 'lena');

    await page.click('#pause');
    await page.click('#menu-modes');
    await page.waitForFunction(() => !document.getElementById('modes-modal').hidden);
    await page.click('#modes-modal .mode-run [data-mode-action="start-run"]');
    await page.waitForFunction(() => document.getElementById('duel-challenge-banner').hidden === true);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
  console.log('✓ F4 (Duel binding & guest persona)');
}

// 3. F5 (Corrupted campaign save without lastCascade recovers cleanly)
async function regressionF5(browser) {
  const { ctx, page } = await createGamePage(browser);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('skill-grill-campaign-v3'));
      delete raw.state.lastCascade;
      localStorage.setItem('skill-grill-campaign-v3', JSON.stringify(raw));
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    assert.equal(await page.evaluate(() => window.__GA_READY__ && window.__GA__.status() === 'playing'), true);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
  console.log('✓ F5 (Corrupted save validation & recovery)');
}

// 4. F7 (Trophies dialog focus trap & inert .app-shell)
async function regressionF7(browser) {
  const { ctx, page } = await createGamePage(browser);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(`${BASE_URL}/?level=2&seed=5`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    await page.click('#pause');
    await page.click('#menu-trophies');
    await page.waitForSelector('#trophies-modal:not([hidden])');
    const trapInfo = await page.evaluate(() => {
      const app = document.querySelector('.app-shell');
      const dlg = document.getElementById('trophies-modal');
      return {
        dlgVisible: !dlg.hidden,
        appInert: Boolean(app.inert),
        appAriaHidden: app.getAttribute('aria-hidden'),
        focusInside: dlg.contains(document.activeElement),
      };
    });
    assert.equal(trapInfo.dlgVisible, true);
    assert.equal(trapInfo.appInert, true);
    assert.equal(trapInfo.appAriaHidden, 'true');
    assert.equal(trapInfo.focusInside, true);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.getElementById('trophies-modal').contains(document.activeElement)), true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('trophies-modal').hidden && !document.querySelector('.app-shell').inert);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
  console.log('✓ F7 (Trophies modal focus trap & inert)');
}

// 5. F15 (Crossing 780px mobile breakpoint live without taking a turn)
async function regressionF15(browser) {
  const { ctx, page } = await createGamePage(browser);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(`${BASE_URL}/?mode=daily&date=2026-04-12`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    assert.equal(await page.evaluate(() => document.getElementById('mobile-sticky-bar').hidden), true);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => !document.getElementById('mobile-sticky-bar').hidden && !document.getElementById('mobile-shelf-toggle').hidden);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForFunction(() => document.getElementById('mobile-sticky-bar').hidden && document.getElementById('mobile-shelf-toggle').hidden);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
  console.log('✓ F15 (Live resize across 780px breakpoint)');
}

// 6. F17 (Multi-tab storage sync preserves goldenBot) & F18 (Share AbortError does not award trophy or download)
async function regressionF17AndF18(browser) {
  const { ctx, page } = await createGamePage(browser);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(`${BASE_URL}/?mode=daily&date=2026-01-02&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);

    await page.evaluate(() => {
      const cur = JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}');
      cur.trophies = ['survived_vibecode'];
      cur.goldenBot = true;
      localStorage.setItem('skill-grill-meta-v1', JSON.stringify(cur));
    });
    await page.click('#pause');
    await page.click('#toggle-hide-badges');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}').goldenBot === true);
    await page.keyboard.press('Escape');

    await page.evaluate(() => {
      window.__downloadClicked = false;
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) window.__downloadClicked = true;
        return origClick.apply(this, arguments);
      };
      navigator.canShare = () => true;
      navigator.share = () => Promise.reject(Object.assign(new Error('User cancelled'), { name: 'AbortError' }));
      const s = window.__GA__.state();
      s.stagesCleared = s.totalStages;
      window.__GA__.restore(s);
    });
    await page.waitForFunction(() => !document.getElementById('end').hidden && !document.getElementById('end-share-png-btn').hidden);
    await page.click('#end-share-png-btn');
    await page.waitForTimeout(150);
    const shareRes = await page.evaluate(() => ({
      downloadClicked: window.__downloadClicked,
      hasDuelTrophy: (JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}').trophies || []).includes('duel_challenger'),
    }));
    assert.equal(shareRes.downloadClicked, false);
    assert.equal(shareRes.hasDuelTrophy, false);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
  console.log('✓ F17 (Multi-tab goldenBot preservation) & F18 (Share cancellation & trophy gating)');
}

// 7. F16 (king_of_duct_tape epilogue panel 3 loads 768x432 WebP cleanly)
async function regressionF16(browser) {
  const { ctx, page } = await createGamePage(browser);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(`${BASE_URL}/?seed=1&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    await page.evaluate(() => {
      const s = window.__GA__.snapshot();
      s.mode = 'campaign';
      s.practiceMode = false;
      s.totalStages = 10;
      s.stagesCleared = 10;
      s.epilogue = {
        id: 'king_of_duct_tape',
        titleKey: 'epilogue_king_of_duct_tape_title',
        badgeKey: 'epilogue_king_of_duct_tape_badge',
        summaryKey: 'epilogue_king_of_duct_tape_summary',
        barkKey: 'epilogue_king_of_duct_tape_bark',
        speaker: 'denis',
        emotion: 'cocky',
      };
      window.__GA__.restore(s);
    });
    await page.waitForFunction(() => !document.getElementById('end').hidden);
    await page.click('#end-epilogue-comic-btn');
    await page.waitForSelector('#comic-panels img');
    await page.waitForFunction(() => [...document.querySelectorAll('#comic-panels img')].some((i) => i.src.includes('king_of_duct_tape') && i.complete && i.naturalWidth > 0));
    const imgs = await page.evaluate(() => [...document.querySelectorAll('#comic-panels img')].map((i) => ({
      src: i.getAttribute('src'),
      w: i.naturalWidth,
      h: i.naturalHeight,
    })));
    const panel3 = imgs.find((i) => i.src && i.src.includes('king_of_duct_tape'));
    assert.ok(panel3 && panel3.w === 768 && panel3.h === 432, 'king_of_duct_tape panel 3 must load at 768x432');
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
  console.log('✓ F16 (king_of_duct_tape panel 3 artwork loads 768x432)');
}

// 8. localStorage resilience: QuotaExceededError & SecurityError across boot, gameplay, and reload
export async function storageResilience(browser) {
  // Part A: QuotaExceededError mid-session -> gameplay continues with 0 pageerrors & reloads cleanly to last good save
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
      await page.waitForFunction(() => window.__GA__.state().turn === 1);
      assert.ok(await page.evaluate(() => Boolean(localStorage.getItem('skill-grill-campaign-v3'))), 'Turn 1 must persist before quota fault');

      // Inject QuotaExceededError on all subsequent writes
      await page.evaluate(() => {
        const quotaErr = () => new DOMException('Quota exceeded', 'QuotaExceededError');
        Storage.prototype.setItem = () => { throw quotaErr(); };
      });
      await page.locator('#hand-cards .playing-card[data-ga-action="grill"]').click();
      await page.waitForSelector('#workshop[open]');
      await page.locator('#workshop [data-interview="activation"]').click();
      await page.waitForFunction(() => window.__GA__.state().turn === 2);
      assert.equal(await page.evaluate(() => window.__GA__.status()), 'playing');

      // Reload (storage writable again): recovers cleanly to last valid saved state (turn 1) with 0 pageerrors
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const recovered = await page.evaluate(() => ({
        status: window.__GA__.status(),
        turn: window.__GA__.state().turn,
        docsAgents: Boolean(window.__GA__.state().shelf?.docsAgents),
      }));
      assert.equal(recovered.status, 'playing');
      assert.equal(recovered.turn, 1, 'Reload after QuotaExceededError must recover last persisted turn');
      assert.equal(recovered.docsAgents, true);
      assert.deepEqual(pageErrors, [], `QuotaExceededError caused uncaught pageerrors: ${pageErrors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // Part B: SecurityError blocking localStorage completely across initial boot, gameplay, and reload
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.addInitScript(() => {
      const deny = () => { throw new DOMException('Access is denied for this document.', 'SecurityError'); };
      Object.defineProperty(window, 'localStorage', { configurable: true, get: deny });
    });
    try {
      await page.goto(`${BASE_URL}/?mode=campaign&seed=11&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
        await page.click('#comic-skip');
      }
      await page.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
      await page.waitForFunction(() => window.__GA__.state().turn === 1);

      // Reload under persistent SecurityError -> still boots cleanly without crashing
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(await page.evaluate(() => window.__GA__.status()), 'playing');
      assert.deepEqual(pageErrors, [], `SecurityError caused uncaught pageerrors: ${pageErrors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }
  console.log('✓ storage-resilience (QuotaExceededError & SecurityError across boot, turns & reload)');
}

// 9. Interactive mobile tap turn in Campaign (390x844, zh)
export async function mobileCampaignZh(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openModePage(browser, {
    url: `${BASE_URL}/?mode=campaign&seed=11&lang=zh&fast=1`,
    viewport: { width: 390, height: 844 },
    mobile: true,
    contextOptions: { reducedMotion: 'reduce' },
  });
  try {
    await assertLayoutHygiene(page, 'mobile-campaign-zh-start', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'zh', checkLangPurity: true,
    });

    // Tap /setup card -> confirm in mobile dock -> turn 1
    const setupCard = page.locator('#hand-cards .playing-card[data-ga-action="setup"]');
    await setupCard.waitFor({ state: 'visible' });
    await setupCard.tap();
    const confirmPlay = page.locator('#mobile-confirm-play');
    await confirmPlay.waitFor({ state: 'visible' });
    assert.match(await page.innerText('#mobile-confirm-dock'), HAN_RE, 'Mobile confirm dock must render Simplified Chinese');
    await confirmPlay.tap();
    await page.waitForFunction(() => window.__GA__.state().turn === 1 && window.__GA__.state().shelf?.docsAgents === true);

    await assertLayoutHygiene(page, 'mobile-campaign-zh-after-setup', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'zh', checkLangPurity: true,
    });

    // Second interactive tap turn: /grill workshop via mobile dock + tap answer
    const grillCard = page.locator('#hand-cards .playing-card[data-ga-action="grill"]');
    await grillCard.waitFor({ state: 'visible' });
    await grillCard.tap();
    await confirmPlay.waitFor({ state: 'visible' });
    await confirmPlay.tap();
    await page.waitForSelector('#workshop[open]');
    const answerBtn = page.locator('#workshop [data-interview="activation"]');
    await answerBtn.waitFor({ state: 'visible' });
    await answerBtn.tap();
    await page.waitForFunction(() => window.__GA__.state().turn === 2);

    await assertLayoutHygiene(page, 'mobile-campaign-zh-after-grill', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'zh', checkLangPurity: true,
    });
  } finally {
    await ctx.close();
  }
  console.log('✓ mobile-campaign-zh (390x844 ZH interactive mobile tap turns + workshop, 0 overflow/errors)');
}

// 10. GitHub Pages subpath hosting (/skill-grill/ & /skill-grill/play/)
export async function subpathHosting(browser) {
  const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
    routeOptions: { gameDir: PUBLIC_DIR, pathPrefix: '/skill-grill' },
  });
  const consoleErrors = [];
  const pageErrors = [];
  const failedResources = [];
  const rootLeaks = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('response', (res) => {
    const u = new URL(res.url());
    if (u.origin === BASE_URL) {
      if (!u.pathname.startsWith('/skill-grill')) rootLeaks.push(u.pathname);
      if (res.status() >= 400) failedResources.push(`${res.status()} ${res.url()}`);
    }
  });

  try {
    // 1. Landing page under /skill-grill/ across EN / ZH / RU
    await page.goto(`${BASE_URL}/skill-grill/?lang=en`, { waitUntil: 'networkidle' });
    for (const [loc, expectedBtn] of [['zh', '上线周'], ['ru', 'Неделя до прода'], ['en', 'Ship Week']]) {
      await page.click(`#lang-switch button[data-lang="${loc}"]`);
      await page.waitForFunction((l) => document.documentElement.lang === l, loc);
      assert.equal(await page.textContent('#label-campaign'), expectedBtn);
    }

    // 2. Navigate from /skill-grill/ into /skill-grill/play/ and play a turn
    await page.click('#link-campaign');
    await page.waitForFunction(() => window.__GA_READY__ === true);
    assert.ok(page.url().startsWith(`${BASE_URL}/skill-grill/play/`), `Expected /skill-grill/play/ URL, got ${page.url()}`);
    if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
      await page.click('#comic-skip');
    }
    await page.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
    await page.waitForFunction(() => window.__GA__.state().turn === 1);
    await assertLayoutHygiene(page, 'subpath-hosting-campaign', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
    });

    // 3. Direct subpath launch into Dark Matt boss arena
    await page.goto(`${BASE_URL}/skill-grill/play/?mode=boss&seed=55&lang=ru&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    if (await page.evaluate(() => !document.getElementById('side-mode-bridge-modal')?.hidden)) {
      await page.click('#side-mode-bridge-go');
    }
    await page.waitForSelector('#boss-arena:not([hidden])');
    await assertLayoutHygiene(page, 'subpath-hosting-boss-ru', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'ru', checkLangPurity: true,
    });
    assert.deepEqual(rootLeaks, [], `Subpath /skill-grill/ leaked root-relative requests: ${rootLeaks.join(', ')}`);
  } finally {
    await ctx.close();
  }
  console.log('✓ subpath-hosting (/skill-grill/ landing -> /skill-grill/play/ campaign & boss, 0 404s or root leaks)');
}

// Explicit suite registry — zero silently filtered dead suites
export const SUITE_REGISTRY = [
  { id: 'G2 act-one', groups: ['campaign'], fn: actOne },
  { id: 'G1 project-week', groups: ['campaign'], fn: projectWeek },
  { id: 'review-week', groups: ['campaign'], fn: reviewWeek },
  { id: 'G5 graphs', groups: ['campaign'], fn: graphs },
  { id: 'G6 partner', groups: ['campaign'], fn: partner },
  { id: 'G4 thursday', groups: ['campaign'], fn: thursday },
  { id: 'G3 workshops', groups: ['campaign'], fn: workshops },
  { id: 'stage-entry', groups: ['campaign'], fn: stageEntry },
  { id: 'T00 desktop-smoke', groups: ['campaign', 'smoke'], fn: desktopSmoke },
  { id: '1. F1 & F11 shelf-picker-and-practice-rank', groups: ['campaign'], fn: regressionF1AndF11 },
  { id: '2. F4 duel-guest-persona', groups: ['campaign'], fn: regressionF4 },
  { id: '3. F5 corrupted-save-recovery', groups: ['campaign'], fn: regressionF5 },
  { id: '4. F7 trophies-focus-trap', groups: ['campaign'], fn: regressionF7 },
  { id: '5. F15 live-mobile-breakpoint', groups: ['campaign'], fn: regressionF15 },
  { id: '6. F17 & F18 multitab-goldenbot-and-share-abort', groups: ['campaign'], fn: regressionF17AndF18 },
  { id: '7. F16 king-of-duct-tape-artwork', groups: ['campaign'], fn: regressionF16 },
  { id: 'skill-comics', groups: ['campaign'], fn: skillComics },
  { id: 'interactive-guide', groups: ['campaign'], fn: interactiveGuide },
  { id: 'release-screens', groups: ['campaign'], fn: releaseScreens },
  { id: 'release-hints', groups: ['campaign'], fn: releaseHints },
  { id: 'campaign-desk', groups: ['campaign'], fn: campaignDesk },
  { id: 'stage-clarity', groups: ['campaign'], fn: stageClarity },
  { id: 'storage-resilience', groups: ['campaign'], fn: storageResilience },
  { id: 'mobile-campaign-zh', groups: ['campaign'], fn: mobileCampaignZh },
  { id: 'subpath-hosting', groups: ['campaign'], fn: subpathHosting },
  { id: 'run-smoke', groups: ['smoke'], fn: runSmoke },
  { id: 'daily-smoke', groups: ['smoke'], fn: dailySmoke },
  { id: 'boss-smoke', groups: ['smoke'], fn: bossSmoke },
];

export async function run(options = parseE2eArgs()) {
  const { filter = '', group = '', smokeOnly = false } = options || {};
  const effectiveGroup = smokeOnly ? 'smoke' : group;
  const filterLower = filter.toLowerCase();
  let filterRegex = null;
  if (filter) {
    try {
      filterRegex = new RegExp(filter, 'i');
    } catch {
      filterRegex = null;
    }
  }

  const targets = SUITE_REGISTRY.filter((entry) => {
    if (effectiveGroup && !entry.groups.includes(effectiveGroup)) return false;
    if (!filter) return true;
    return entry.id.toLowerCase().includes(filterLower) || Boolean(filterRegex && filterRegex.test(entry.id));
  });

  if (targets.length === 0) {
    throw new Error(`No E2E scenarios matched group="${effectiveGroup}" filter="${filter}"`);
  }

  const t0 = Date.now();
  const browser = await chromium.launch({ headless: true });
  try {
    for (const suite of targets) {
      const s0 = Date.now();
      await withSuiteArtifacts(suite.id, () => suite.fn(browser));
      console.log(`  [${suite.id}] ok (${((Date.now() - s0) / 1000).toFixed(1)}s)`);
    }
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`\nALL BROWSER E2E CHECKS PASSED (${targets.length} suite(s), ${sec}s, 0 errors)!`);
  } finally {
    await browser.close();
  }
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
