import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { decodeDuelPayload, encodeDuelPayload } from '../public/play/rules.js';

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
import { issue29UiContrastE2e } from './issue29-ui-contrast.e2e.mjs';
import { issue30SaveIsolationE2e } from './issue30-save-isolation.e2e.mjs';
import { issue31LazyDuelsE2e } from './issue31-lazy-duels.e2e.mjs';
import { issue35UxPolishE2e } from './issue35-ux-polish.e2e.mjs';
import { issue38GuideAndTourColdStart } from './issue38-guide-i18n.e2e.mjs';
import { issue39Pr26DomBehaviorE2e } from './issue39-pr26-dom-behavior.e2e.mjs';
import { partner } from './partner.e2e.mjs';
import { perf0010ColdStartAndRuntime } from './perf-0010.e2e.mjs';
import { projectWeek, reviewWeek } from './project.e2e.mjs';
import { releaseHints, releaseScreens } from './release.e2e.mjs';
import { runSmoke } from './run.e2e.mjs';
import { seamsFixIssue17E2e } from './seams-fix-issue17.e2e.mjs';
import { stageClarity } from './stage-clarity.e2e.mjs';
import { stageEntry } from './stage-entry.e2e.mjs';
import { thursday } from './thursday.e2e.mjs';
import { ux0009MobileA11yAudioI18n } from './ux-0009.e2e.mjs';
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
    const duelPayload = encodeDuelPayload({
      mode: 'run', seed: 777, personaId: 'lena', days: 5, score: 650, rank: 'S', hp: 90,
    });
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

    // Second interactive tap turn: /grill workshop opens directly on 1st mobile tap + tap answer
    const grillCard = page.locator('#hand-cards .playing-card[data-ga-action="grill"]');
    await grillCard.waitFor({ state: 'visible' });
    await grillCard.tap();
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

// 11. Task 0005: Multi-tab stale overwrite guard, ?seed= / ?challenge= isolation, QuotaExceededError finish safety, corrupt storage & reset sync
export async function stability0005PersistenceAndIsolation(browser) {
  // 11A. 2-tab stale tab B clicking L -> new-run / new-daily MUST ask confirmation and NOT overwrite Tab A
  for (const mode of ['run', 'daily']) {
    const { ctx, page: tabA } = await createGamePage(browser, { width: 1280, height: 800 });
    const errors = [];
    tabA.on('pageerror', (e) => errors.push(e.message));
    try {
      const url = `${BASE_URL}/?mode=${mode}&lang=en&fast=1`;
      const saveKey = mode === 'run' ? 'skill-grill-run-v1' : 'skill-grill-daily-v1';
      await tabA.goto(url, { waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);

      // Open Tab B in same context on same mode (starts at turn 0)
      const tabB = await ctx.newPage();
      tabB.on('pageerror', (e) => errors.push(e.message));
      await tabB.goto(url, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);

      // Advance Tab A by at least 2 real moves so rev increases
      if (mode === 'run') {
        await tabA.locator('#run-fork-grid .run-node-btn').first().click();
        await tabA.waitForFunction(() => window.__GA__.state().run?.phase === 'stage');
        await tabA.evaluate(() => {
          const legal = window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
          const act = legal.find((id) => id !== 'clear' && id !== 'compact') || legal[0];
          window.__GA__.step(act);
        });
      } else {
        await tabA.evaluate(() => {
          const legal = window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
          const act = legal.find((id) => id !== 'clear' && id !== 'compact') || legal[0];
          window.__GA__.step(act);
        });
      }
      const saveAfterA = await tabA.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), saveKey);
      assert.ok(saveAfterA && saveAfterA.rev >= 2, `${mode}: Tab A must advance save rev >= 2, got ${JSON.stringify(saveAfterA?.rev)}`);

      // Tab B must detect stale session
      await tabB.waitForSelector('#stale-session-reload-btn', { timeout: 5000 });

      // Tab B opens Modes modal (L) and clicks new-run / new-daily -> MUST open #confirm-modal without overwriting Tab A!
      await tabB.keyboard.press('l');
      await tabB.waitForSelector('#modes-modal:not([hidden])');
      const secAction = mode === 'run' ? 'new-run' : 'new-daily';
      await tabB.click(`#modes-modal [data-mode-action="${secAction}"]`);
      await tabB.waitForSelector('#confirm-modal:not([hidden])');

      const saveDuringConfirm = await tabB.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), saveKey);
      assert.equal(saveDuringConfirm.sessionId, saveAfterA.sessionId, `${mode}: clicking ${secAction} before confirming must NOT overwrite Tab A sessionId`);
      assert.equal(saveDuringConfirm.rev, saveAfterA.rev, `${mode}: clicking ${secAction} before confirming must NOT overwrite Tab A rev`);

      // Cancel confirmation -> Tab A save stays intact
      await tabB.click('#confirm-no');
      await tabB.waitForFunction(() => document.getElementById('confirm-modal')?.hidden === true);
      const saveAfterCancel = await tabB.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), saveKey);
      assert.equal(saveAfterCancel.rev, saveAfterA.rev, `${mode}: cancelling confirmation must keep Tab A save intact`);

      // Confirm overwrite explicitly -> now starts new session
      await tabB.keyboard.press('l');
      await tabB.waitForSelector('#modes-modal:not([hidden])');
      await tabB.click(`#modes-modal [data-mode-action="${secAction}"]`);
      await tabB.waitForSelector('#confirm-modal:not([hidden])');
      await tabB.click('#confirm-yes');
      await tabB.waitForFunction(() => document.getElementById('confirm-modal')?.hidden === true);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 11B. Seeded campaign (?mode=campaign&seed=123) loss + #restart MUST NOT wipe personal skill-grill-campaign-v3
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
      await page.waitForFunction(() => window.__GA__.state().turn === 1);
      const personalBefore = await page.evaluate(() => localStorage.getItem('skill-grill-campaign-v3'));
      assert.ok(personalBefore, 'Personal campaign must be saved before opening seeded campaign');

      await page.goto(`${BASE_URL}/?mode=campaign&seed=123&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.hoursLeft = 0;
        s.turnsLeft = 0;
        s.lossCause = 'hours';
        s.status = 'lost';
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      await page.click('#restart');
      await page.waitForFunction(() => window.__GA__.status() === 'playing');
      const personalAfter = await page.evaluate(() => localStorage.getItem('skill-grill-campaign-v3'));
      assert.equal(personalAfter, personalBefore, 'Restarting ?mode=campaign&seed=123 must NOT wipe personal skill-grill-campaign-v3');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 11C. QuotaExceededError on Daily finish preserves working slot, single-shot warning (no toast spam), mode-switch warning & loadJson poison cleanup
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/?mode=daily&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        localStorage.setItem('skill-grill-run-record-v1', '{broken-json');
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(
        await page.evaluate(() => localStorage.getItem('skill-grill-run-record-v1')),
        null,
        'loadJson must clean up syntactically broken JSON poison instead of leaving it in localStorage',
      );

      // Make one move so skill-grill-daily-v1 exists
      await page.evaluate(() => {
        const legal = window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
        const act = legal.find((id) => id !== 'clear' && id !== 'compact') || legal[0];
        window.__GA__.step(act);
      });
      assert.ok(await page.evaluate(() => Boolean(localStorage.getItem('skill-grill-daily-v1'))), 'Working daily slot must exist before finish');

      // Test single-shot warning & mode-switch guard when storage quota fails on turns
      await page.evaluate(() => {
        const origSetItem = Storage.prototype.setItem;
        window.__origSetItem = origSetItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === 'skill-grill-daily-v1' || k === 'skill-grill-daily-history-v1') {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
          }
          return origSetItem.call(this, k, v);
        };
      });
      // First failing move -> toast appears
      await page.evaluate(() => {
        const legal = window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
        const act = legal.find((id) => id !== 'clear' && id !== 'compact') || legal[0];
        window.__GA__.step(act);
      });
      assert.equal(await page.evaluate(() => document.getElementById('mobile-toast')?.hidden), false, 'First quota failure must show storage warning toast');
      // Hide toast manually and take another failing move -> must NOT re-spam toast!
      await page.evaluate(() => {
        document.getElementById('mobile-toast').hidden = true;
        const legal = window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
        const act = legal.find((id) => id !== 'clear' && id !== 'compact') || legal[0];
        window.__GA__.step(act);
      });
      assert.equal(await page.evaluate(() => document.getElementById('mobile-toast')?.hidden), true, 'Second consecutive quota failure must NOT spam storage toast');

      // Mode switch with unsaved storage moves must ask confirmation
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden])');
      await page.click('#modes-modal .mode-run .mode-run-play-btn');
      await page.waitForSelector('#confirm-modal:not([hidden])');
      await page.click('#confirm-no');
      await page.waitForFunction(() => document.getElementById('confirm-modal')?.hidden === true);

      // Finish Daily while DAILY_HISTORY_KEY throws QuotaExceededError -> working slot MUST NOT be deleted
      await page.evaluate(() => {
        const snap = window.__GA__.snapshot();
        snap.stagesCleared = snap.totalStages;
        window.__GA__.restore(snap);
      });
      await page.waitForSelector('#end:not([hidden])');
      const slotStillExists = await page.evaluate(() => Boolean(localStorage.getItem('skill-grill-daily-v1')));
      assert.equal(slotStillExists, true, 'QuotaExceededError on DAILY_HISTORY_KEY must NOT delete working skill-grill-daily-v1 slot');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 11D. Guest ?challenge= (locked Lena & incompatible ruleset:1) and ?seed= isolation
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      const lenaDuel = encodeDuelPayload({
        mode: 'run', seed: 777, personaId: 'lena', days: 5, score: 650, rank: 'S', hp: 90,
      });
      await page.goto(`${BASE_URL}/?challenge=${lenaDuel}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.run.bossDefeated = true;
        s.run.victoryLocked = true;
        s.run.phase = 'finished';
        s.run.completedNodes = [
          { day: 1, type: 'product_feature' }, { day: 2, type: 'prod_bug' },
          { day: 3, type: 'debt_audit' }, { day: 4, type: 'stakeholder_fog' },
          { day: 5, type: 'friday_boss' },
        ];
        s.stagesCleared = 5;
        s.totalStages = 5;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      const afterLenaDuel = await page.evaluate(() => ({
        runRecord: localStorage.getItem('skill-grill-run-record-v1'),
        codexSeen: localStorage.getItem('skill-grill-codex-seen-v1'),
        mastery: localStorage.getItem('skill-grill-mastery-v1'),
        meta: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'),
      }));
      assert.equal(afterLenaDuel.runRecord, null, 'Guest duel must NOT write RUN_RECORD_KEY');
      assert.equal(afterLenaDuel.codexSeen, null, 'Guest duel must NOT write CODEX_SEEN_KEY');
      assert.equal(afterLenaDuel.mastery, null, 'Guest duel must NOT write MASTERY_KEY');
      assert.notEqual(afterLenaDuel.meta.selectedPersona, 'lena', 'Guest duel must NOT persist locked Lena as selectedPersona');
      assert.equal((afterLenaDuel.meta.trophies || []).includes('run_winner'), false, 'Guest duel must NOT unlock run_winner / Lena');
      assert.deepEqual(afterLenaDuel.meta.trophies || [], ['duel_challenger'], 'Compatible guest duel may ONLY award duel_challenger');

      // Valid v3 daily tuple (positive control) vs identical v3 tuple with ONLY ruleset slot [1] downgraded (2 -> 1)
      await page.evaluate(() => localStorage.clear());
      const validDailyDuel = encodeDuelPayload({
        mode: 'daily', date: '2026-01-06', score: 400, rank: 'A', hp: 90, moves: 12,
      });
      assert.ok(decodeDuelPayload(validDailyDuel), 'Positive control: valid v3 daily duel tuple must decode cleanly');
      const paddedDuel = validDailyDuel.replace(/-/g, '+').replace(/_/g, '/');
      const validTuple = JSON.parse(
        Buffer.from(paddedDuel + '='.repeat((4 - (paddedDuel.length % 4)) % 4), 'base64').toString('utf8'),
      );
      assert.equal(Array.isArray(validTuple), true, 'Encoded v3 duel must be a compact JSON array tuple');
      assert.equal(validTuple[0], 3, 'v3 duel tuple slot [0] must be payload version 3');
      assert.equal(validTuple[1], 2, 'v3 duel tuple slot [1] must be ruleset version 2');
      assert.equal(validTuple[2], 'd', 'Daily v3 duel tuple slot [2] must be mode tag "d"');

      await page.goto(`${BASE_URL}/?challenge=${validDailyDuel}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(
        await page.evaluate(() => !document.getElementById('duel-challenge-banner')?.hidden),
        true,
        'Positive control: valid v3 daily duel must show #duel-challenge-banner',
      );
      await page.evaluate(() => {
        const legal = window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
        window.__GA__.step(legal[0]);
        const s = window.__GA__.snapshot();
        s.stagesCleared = s.totalStages;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      const afterValidDailyDuel = await page.evaluate(() => ({
        dailyHistory: localStorage.getItem('skill-grill-daily-history-v1'),
        mastery: localStorage.getItem('skill-grill-mastery-v1'),
        codexSeen: localStorage.getItem('skill-grill-codex-seen-v1'),
        meta: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'),
      }));
      assert.equal(afterValidDailyDuel.dailyHistory, null, 'Valid guest daily duel must NOT write DAILY_HISTORY_KEY');
      assert.equal(afterValidDailyDuel.mastery, null, 'Valid guest daily duel must NOT write MASTERY_KEY');
      assert.equal(afterValidDailyDuel.codexSeen, null, 'Valid guest daily duel must NOT write CODEX_SEEN_KEY');
      assert.deepEqual(
        afterValidDailyDuel.meta.trophies || [],
        ['duel_challenger'],
        'Positive control: valid v3 daily duel must award duel_challenger',
      );

      // Incompatible ruleset: mutate ONLY tuple slot [1] (ruleset: 2 -> 1) on the same real v3 tuple
      await page.evaluate(() => localStorage.clear());
      const oldTuple = validTuple.slice();
      oldTuple[1] = 1;
      const oldDuel = Buffer.from(JSON.stringify(oldTuple))
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      assert.equal(decodeDuelPayload(oldDuel), null, 'v3 tuple with ruleset=1 must be rejected by decodeDuelPayload');
      await page.goto(`${BASE_URL}/?challenge=${oldDuel}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(
        await page.evaluate(() => Boolean(document.getElementById('duel-challenge-banner')?.hidden)),
        true,
        'Incompatible ruleset v3 tuple must keep #duel-challenge-banner hidden',
      );
      await page.evaluate(() => {
        const legal = window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
        window.__GA__.step(legal[0]);
        const s = window.__GA__.snapshot();
        s.stagesCleared = s.totalStages;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      const afterOldDuel = await page.evaluate(() => ({
        dailyHistory: localStorage.getItem('skill-grill-daily-history-v1'),
        mastery: localStorage.getItem('skill-grill-mastery-v1'),
        codexSeen: localStorage.getItem('skill-grill-codex-seen-v1'),
        meta: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'),
      }));
      assert.equal(afterOldDuel.dailyHistory, null, 'Incompatible ruleset duel must NOT write DAILY_HISTORY_KEY');
      assert.equal(afterOldDuel.mastery, null, 'Incompatible ruleset duel must NOT write MASTERY_KEY');
      assert.equal(afterOldDuel.codexSeen, null, 'Incompatible ruleset duel must NOT write CODEX_SEEN_KEY');
      assert.deepEqual(afterOldDuel.meta.trophies || [], [], 'Incompatible ruleset duel must NOT award any trophy');

      // Seeded run (?mode=run&seed=42) must NOT write RUN_RECORD_KEY, CODEX_SEEN_KEY, or run_winner
      await page.evaluate(() => localStorage.clear());
      await page.goto(`${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.run.bossDefeated = true;
        s.run.victoryLocked = true;
        s.run.phase = 'finished';
        s.run.completedNodes = [
          { day: 1, type: 'product_feature' }, { day: 2, type: 'prod_bug' },
          { day: 3, type: 'debt_audit' }, { day: 4, type: 'stakeholder_fog' },
          { day: 5, type: 'friday_boss' },
        ];
        s.stagesCleared = 5;
        s.totalStages = 5;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      const afterSeededRun = await page.evaluate(() => ({
        runRecord: localStorage.getItem('skill-grill-run-record-v1'),
        codexSeen: localStorage.getItem('skill-grill-codex-seen-v1'),
        meta: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'),
      }));
      assert.equal(afterSeededRun.runRecord, null, 'Seeded run must NOT write RUN_RECORD_KEY');
      assert.equal(afterSeededRun.codexSeen, null, 'Seeded run must NOT write CODEX_SEEN_KEY');
      assert.equal((afterSeededRun.meta.trophies || []).includes('run_winner'), false, 'Seeded run must NOT unlock run_winner / Lena');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 11E. Corrupt storage resilience ({"clearedStages":[{"toString":null}]}, future[0]=null, midEventsFired=null, foreign levelEntrySnapshot + runHintsUsed), Run map hoursLimit=0, e.key===null & post-reset 2nd tab
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        localStorage.setItem('skill-grill-meta-v1', '{"clearedStages":[{"toString":null}],"campaignRunCount":{"toString":null}}');
        const camp = JSON.parse(localStorage.getItem('skill-grill-campaign-v3'));
        camp.state.future = [null];
        camp.state.mission.midEventsFired = null;
        localStorage.setItem('skill-grill-campaign-v3', JSON.stringify(camp));
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(await page.evaluate(() => window.__GA__.status()), 'playing');

      // Foreign levelEntrySnapshot (wrong stage) must be ignored & retryCurrentStage preserves runHintsUsed
      await page.evaluate(() => {
        const camp = JSON.parse(localStorage.getItem('skill-grill-campaign-v3'));
        camp.runHintsUsed = 3;
        camp.levelEntrySnapshot = JSON.parse(JSON.stringify(camp.state));
        camp.levelEntrySnapshot.stage = 4;
        camp.levelEntrySnapshot.mission.num = 5;
        localStorage.setItem('skill-grill-campaign-v3', JSON.stringify(camp));
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.hoursLeft = 0;
        s.turnsLeft = 0;
        s.lossCause = 'hours';
        s.status = 'lost';
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      await page.click('#retry-level');
      await page.waitForFunction(() => window.__GA__.status() === 'playing');
      const retryCheck = await page.evaluate(() => ({
        stage: window.__GA__.state().stage,
        missionNum: window.__GA__.state().mission.num,
        savedRunHints: JSON.parse(localStorage.getItem('skill-grill-campaign-v3') || '{}').runHintsUsed,
      }));
      assert.equal(retryCheck.stage, 0, 'Retry must NOT jump to foreign levelEntrySnapshot stage');
      assert.equal(retryCheck.missionNum, 1, 'Retry must stay on Stage 1');
      assert.equal(retryCheck.savedRunHints, 3, 'retryCurrentStage() must preserve runHintsUsed');

      // Run map reload (e.g. Day 2+ / Overtime map where hoursLimit === 0) preserves hoursLimit === 0 (NOT 1)
      await page.goto(`${BASE_URL}/?mode=run&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.waitForSelector('#run-map-panel:not([hidden])');
      await page.evaluate(() => {
        const raw = JSON.parse(localStorage.getItem('skill-grill-run-v1'));
        raw.state.hoursLeft = 0;
        raw.state.hoursLimit = 0;
        raw.state.turnsLeft = 0;
        raw.state.turnLimit = 0;
        localStorage.setItem('skill-grill-run-v1', JSON.stringify(raw));
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const mapHoursLimit = await page.evaluate(() => window.__GA__.state().hoursLimit);
      assert.equal(mapHoursLimit, 0, `Reloading on Run map must preserve hoursLimit === 0, got ${mapHoursLimit}`);

      // Full reset in Tab A -> Tab B must NOT lock on first move; e.key === null clears in-memory meta
      await page.goto(`${BASE_URL}/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const tabB = await ctx.newPage();
      tabB.on('pageerror', (e) => errors.push(e.message));
      await tabB.goto(`${BASE_URL}/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);

      await page.click('#pause');
      await page.waitForSelector('#menu:not([hidden])');
      await page.click('#menu-reset-all');
      await page.click('#menu-reset-all');
      await page.waitForTimeout(200);

      await tabB.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
      await tabB.waitForFunction(() => window.__GA__.state().turn === 1);
      const tabBAfterReset = await tabB.evaluate(() => ({
        staleBtn: Boolean(document.getElementById('stale-session-reload-btn')),
        savedRev: JSON.parse(localStorage.getItem('skill-grill-campaign-v3') || '{}').rev || 0,
      }));
      assert.equal(tabBAfterReset.staleBtn, false, 'After full reset in Tab A, Tab B must NOT lock on its first move');
      assert.ok(tabBAfterReset.savedRev >= 2, `Tab B first move after reset must save rev >= 2, got ${tabBAfterReset.savedRev}`);

      // localStorage.clear() (e.key === null) in Tab A must clear Tab B in-memory meta so next toggle does not resurrect cleared trophies
      await page.evaluate(() => {
        localStorage.setItem('skill-grill-meta-v1', JSON.stringify({ trophies: ['zen_master'], clearedStages: [1, 2] }));
      });
      await tabB.reload({ waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => localStorage.clear());
      await tabB.waitForTimeout(150);
      await tabB.keyboard.press('Escape');
      await tabB.waitForSelector('#menu:not([hidden])');
      await tabB.click('#toggle-hide-badges');
      await tabB.waitForTimeout(100);
      const metaAfterClear = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'));
      assert.deepEqual(metaAfterClear.trophies || [], [], 'e.key === null must clear in-memory trophies so next write does not resurrect them');
      assert.deepEqual(metaAfterClear.clearedStages || [], [], 'e.key === null must clear in-memory clearedStages');

      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ stability-0005-persistence-and-isolation (2-tab stale guard, seeded restart, quota finish, guest isolation, corrupt storage, post-reset 2nd tab)');
}

// 12. Task 0004: CSP zero-violations (landing + play + Release Pass PNG export), <bdi> duel nickname, and localStorage HTML-injection / OOM safety
async function security0004CspAndStorageXss(browser) {
  const attachCspProbe = async (page) => {
    await page.addInitScript(() => {
      window.__CSP_VIOLATIONS__ = [];
      window.addEventListener('securitypolicyviolation', (ev) => {
        window.__CSP_VIOLATIONS__.push({
          violatedDirective: ev.violatedDirective,
          effectiveDirective: ev.effectiveDirective,
          blockedURI: ev.blockedURI,
        });
      });
    });
  };

  // 12A. Landing page (public/index.html) CSP enforcement & 0 violations across EN/ZH/RU
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    await attachCspProbe(page);
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', (e) => pageErrors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/?lang=en`, { waitUntil: 'networkidle' });
      const cspMeta = await page.evaluate(() =>
        document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '');
      assert.match(cspMeta, /script-src 'self'/);
      assert.match(cspMeta, /object-src 'none'/);
      assert.match(cspMeta, /form-action 'none'/);
      for (const loc of ['zh', 'ru', 'en']) {
        await page.click(`#lang-switch button[data-lang="${loc}"]`);
        await page.waitForFunction((l) => document.documentElement.lang === l, loc);
      }
      const violations = await page.evaluate(() => window.__CSP_VIOLATIONS__ || []);
      assert.deepEqual(violations, [], `Landing page CSP violations: ${JSON.stringify(violations)}`);
      assert.deepEqual(consoleErrors, [], `Landing page console errors: ${consoleErrors.join('; ')}`);
      assert.deepEqual(pageErrors, [], `Landing page errors: ${pageErrors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // 12B. Play page (/play/) CSP 0 violations including Release Pass PNG (blob:) export + <bdi> duel nickname + BiDi stripping
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    await attachCspProbe(page);
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', (e) => pageErrors.push(e.message));
    try {
      // Raw compact v3 tuple with embedded BiDi/control chars to verify browser-side decode sanitization
      const duelPayload = Buffer.from(JSON.stringify([
        3, 2, 'd', '20260106', 500, 'A', 90, 10, '\u202EAlice\x07\u202C',
      ])).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

      await page.goto(`${BASE_URL}/?challenge=${duelPayload}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.waitForSelector('#duel-challenge-banner:not([hidden])');

      const bannerCheck = await page.evaluate(() => {
        const bdi = document.querySelector('#duel-challenge-banner bdi');
        const text = document.getElementById('duel-challenge-banner')?.textContent || '';
        return {
          hasBdi: Boolean(bdi),
          bdiText: bdi ? bdi.textContent : '',
          hasBidiOrCtrl: /[\p{Cc}\p{Cf}]/u.test(text),
          cspMeta: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '',
        };
      });
      assert.match(bannerCheck.cspMeta, /script-src 'self'/);
      assert.equal(bannerCheck.hasBdi, true, 'Duel banner must wrap nickname inside <bdi>');
      assert.equal(bannerCheck.bdiText, 'Alice', 'Duel banner <bdi> text must be sanitized nickname');
      assert.equal(bannerCheck.hasBidiOrCtrl, false, 'Duel banner must contain no BiDi or control chars');

      // Finish Daily and trigger Release Pass PNG export (blob:) to verify 0 CSP violations
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.stagesCleared = s.totalStages;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      await page.waitForSelector('#end-share-png-btn:not([hidden])');
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 10000 }),
        page.click('#end-share-png-btn'),
      ]);
      assert.match(download.suggestedFilename(), /\.png$/i, 'Release Pass export must download a PNG file');

      const violations = await page.evaluate(() => window.__CSP_VIOLATIONS__ || []);
      assert.deepEqual(violations, [], `Play + PNG export CSP violations: ${JSON.stringify(violations)}`);
      assert.deepEqual(consoleErrors, [], `Play + PNG export console errors: ${consoleErrors.join('; ')}`);
      assert.deepEqual(pageErrors, [], `Play + PNG export page errors: ${pageErrors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // 12C. Crafted localStorage HTML injection (reviewRisk, hoursLeft, hoursLimit, wayfinderMap, ticketsDoneCount) & huge totalStages/ticketsTotal OOM bounds
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    await attachCspProbe(page);
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', (e) => pageErrors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
      await page.waitForFunction(() => window.__GA__.state().turn === 1);

      const xss = '<img src="x" onerror="window.__SG_XSS__=1">';
      await page.evaluate((payload) => {
        const raw = JSON.parse(localStorage.getItem('skill-grill-campaign-v3'));
        raw.state.totalStages = 999999999;
        raw.state.shelf.tickets = true;
        raw.state.shelf.ticketsTotal = 999999999;
        raw.state.shelf.ticketsDoneCount = payload;
        raw.state.mission.ticketsTotal = 999999999;
        raw.state.mission.epicScale = true;
        raw.state.shelf.wayfinderMap = {
          resolved: payload,
          total: payload,
          destination: 'spec',
          tickets: [],
          fogOfWar: [],
          outOfScope: [],
        };
        raw.state.levelLog = [];
        raw.state.lastStageDebrief = {
          stageNum: 1,
          count: 1,
          hoursLeft: payload,
          hoursLimit: payload,
          withoutRetro: true,
          hadEvents: true,
          result: 'Stage cleared',
          entries: [{
            ok: false,
            action: 'setup',
            actionCmd: '/setup-matt-pocock-skills',
            stageNum: 1,
            stageTitle: 'Stage 1',
            spentHours: 1,
            forecast: { hours: 1, hoursAfter: 5, reviewRisk: payload },
          }],
        };
        localStorage.setItem('skill-grill-campaign-v3', JSON.stringify(raw));
      }, xss);

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      // Open Guide modal (exercises guide.js currentRoute + route innerHTML)
      await page.click('#guide-btn');
      await page.waitForSelector('#guide:not([hidden])');
      const guideCheck = await page.evaluate(() => ({
        xssRan: window.__SG_XSS__ === 1,
        injectedImgs: document.querySelectorAll('img[src="x"]').length,
        shelfDots: document.querySelectorAll('#shelf-items .shelf-progress i').length,
        totalStages: window.__GA__.state().totalStages,
        ticketsTotal: window.__GA__.state().shelf.ticketsTotal,
        ticketsDoneCount: window.__GA__.state().shelf.ticketsDoneCount,
        wayfinderResolved: window.__GA__.state().shelf.wayfinderMap?.resolved,
        debriefHoursLeft: window.__GA__.state().lastStageDebrief?.hoursLeft,
        debriefReviewRisk: window.__GA__.state().lastStageDebrief?.entries?.[0]?.forecast?.reviewRisk,
      }));
      assert.equal(guideCheck.xssRan, false, 'Crafted localStorage HTML must NOT execute JS');
      assert.equal(guideCheck.injectedImgs, 0, 'Crafted localStorage HTML must NOT inject <img> elements');
      assert.ok(guideCheck.shelfDots <= 20, `Shelf ticket progress dots must be bounded <= 20, got ${guideCheck.shelfDots}`);
      assert.ok(guideCheck.totalStages <= 20, `totalStages must be bounded <= 20, got ${guideCheck.totalStages}`);
      assert.ok(guideCheck.ticketsTotal <= 20, `ticketsTotal must be bounded <= 20, got ${guideCheck.ticketsTotal}`);
      assert.equal(guideCheck.ticketsDoneCount, 0);
      assert.equal(guideCheck.wayfinderResolved, 0);
      assert.equal(guideCheck.debriefHoursLeft, 0);
      assert.equal(guideCheck.debriefReviewRisk, 0);

      // Close guide & open transition debrief modal (exercises renderStageResult + buildDebriefListItemHtml)
      await page.click('#guide-header-close');
      await page.waitForFunction(() => document.getElementById('guide')?.hidden === true);
      await page.waitForSelector('#transition-debrief-btn:not([hidden])');
      await page.click('#transition-debrief-btn');
      await page.waitForSelector('#debrief-modal:not([hidden])');
      const debriefCheck = await page.evaluate(() => ({
        xssRan: window.__SG_XSS__ === 1,
        injectedImgs: document.querySelectorAll('img[src="x"]').length,
        debriefItems: document.querySelectorAll('#debrief-body .debrief-list li').length,
        debriefText: document.getElementById('debrief-body')?.textContent || '',
        progressSpans: document.querySelectorAll('#debrief-body .result-progress span').length,
      }));
      assert.equal(debriefCheck.xssRan, false);
      assert.equal(debriefCheck.injectedImgs, 0);
      assert.ok(debriefCheck.debriefItems >= 1, 'Debrief modal must render sanitized entry list');
      assert.equal(debriefCheck.debriefText.includes('· 0%'), false, `Sanitized zero reviewRisk must not render bare · 0%, got: ${debriefCheck.debriefText}`);
      assert.equal(debriefCheck.debriefText.includes('<img'), false, `Sanitized reviewRisk must not leak raw markup: ${debriefCheck.debriefText}`);
      assert.ok(debriefCheck.progressSpans <= 20, `Debrief progress spans must be bounded <= 20, got ${debriefCheck.progressSpans}`);

      const violations = await page.evaluate(() => window.__CSP_VIOLATIONS__ || []);
      assert.deepEqual(violations, [], `Storage XSS check CSP violations: ${JSON.stringify(violations)}`);
      assert.deepEqual(consoleErrors, [], `Storage XSS check console errors: ${consoleErrors.join('; ')}`);
      assert.deepEqual(pageErrors, [], `Storage XSS check page errors: ${pageErrors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ security-0004-csp-and-storage-xss (landing + play + Release Pass PNG 0 CSP violations, <bdi> duel nickname, localStorage XSS/OOM safety)');
}

// Explicit suite registry — zero silently filtered dead suites
export const CAMPAIGN_SHARDS = ['campaign-1', 'campaign-2', 'campaign-3'];

export const SUITE_REGISTRY = [
  { id: 'G2 act-one', groups: ['campaign', 'campaign-3'], fn: actOne },
  { id: 'G1 project-week', groups: ['campaign', 'campaign-1'], fn: projectWeek },
  { id: 'review-week', groups: ['campaign', 'campaign-1'], fn: reviewWeek },
  { id: 'G5 graphs', groups: ['campaign', 'campaign-2'], fn: graphs },
  { id: 'G6 partner', groups: ['campaign', 'campaign-1'], fn: partner },
  { id: 'G4 thursday', groups: ['campaign', 'campaign-2'], fn: thursday },
  { id: 'G3 workshops', groups: ['campaign', 'campaign-2'], fn: workshops },
  { id: 'stage-entry', groups: ['campaign', 'campaign-1'], fn: stageEntry },
  { id: 'T00 desktop-smoke', groups: ['campaign', 'campaign-1', 'smoke'], fn: desktopSmoke },
  { id: '1. F1 & F11 shelf-picker-and-practice-rank', groups: ['campaign', 'campaign-1'], fn: regressionF1AndF11 },
  { id: '2. F4 duel-guest-persona', groups: ['campaign', 'campaign-1'], fn: regressionF4 },
  { id: '3. F5 corrupted-save-recovery', groups: ['campaign', 'campaign-1'], fn: regressionF5 },
  { id: '4. F7 trophies-focus-trap', groups: ['campaign', 'campaign-2'], fn: regressionF7 },
  { id: '5. F15 live-mobile-breakpoint', groups: ['campaign', 'campaign-2'], fn: regressionF15 },
  { id: '6. F17 & F18 multitab-goldenbot-and-share-abort', groups: ['campaign', 'campaign-2'], fn: regressionF17AndF18 },
  { id: '7. F16 king-of-duct-tape-artwork', groups: ['campaign', 'campaign-2'], fn: regressionF16 },
  { id: 'skill-comics', groups: ['campaign', 'campaign-2'], fn: skillComics },
  { id: 'interactive-guide', groups: ['campaign', 'campaign-2'], fn: interactiveGuide },
  { id: 'release-screens', groups: ['campaign', 'campaign-2'], fn: releaseScreens },
  { id: 'release-hints', groups: ['campaign', 'campaign-2'], fn: releaseHints },
  { id: 'campaign-desk', groups: ['campaign', 'campaign-2'], fn: campaignDesk },
  { id: 'stage-clarity', groups: ['campaign', 'campaign-3'], fn: stageClarity },
  { id: 'storage-resilience', groups: ['campaign', 'campaign-3'], fn: storageResilience },
  { id: 'stability-0005-persistence-and-isolation', groups: ['campaign', 'campaign-3'], fn: stability0005PersistenceAndIsolation },
  { id: 'security-0004-csp-and-storage-xss', groups: ['campaign', 'campaign-3'], fn: security0004CspAndStorageXss },
  { id: 'ux-0009-mobile-a11y-audio-i18n', groups: ['campaign', 'campaign-3'], fn: ux0009MobileA11yAudioI18n },
  { id: 'perf-0010-cold-start-and-runtime', groups: ['campaign', 'campaign-3'], fn: perf0010ColdStartAndRuntime },
  { id: 'mobile-campaign-zh', groups: ['campaign', 'campaign-3', 'smoke'], fn: mobileCampaignZh },
  { id: 'subpath-hosting', groups: ['campaign', 'campaign-3'], fn: subpathHosting },
  { id: 'seams-fix-issue17', groups: ['campaign', 'campaign-3'], fn: seamsFixIssue17E2e },
  { id: 'issue29-ui-contrast', groups: ['campaign', 'campaign-1'], fn: issue29UiContrastE2e },
  { id: 'issue30-save-isolation', groups: ['campaign', 'campaign-3'], fn: issue30SaveIsolationE2e },
  { id: 'issue31-lazy-duels', groups: ['campaign', 'campaign-1'], fn: issue31LazyDuelsE2e },
  { id: 'issue35-ux-polish', groups: ['campaign', 'campaign-1'], fn: issue35UxPolishE2e },
  { id: 'issue38-guide-i18n', groups: ['campaign', 'campaign-3'], fn: issue38GuideAndTourColdStart },
  { id: 'issue39-pr26-dom-behavior', groups: ['campaign', 'campaign-2'], fn: issue39Pr26DomBehaviorE2e },
  { id: 'run-smoke', groups: ['smoke'], fn: runSmoke },
  { id: 'daily-smoke', groups: ['smoke'], fn: dailySmoke },
  { id: 'boss-smoke', groups: ['smoke'], fn: bossSmoke },
];

export function validateSuiteRegistry(registry = SUITE_REGISTRY, shards = CAMPAIGN_SHARDS) {
  const seenIds = new Set();
  const shardSet = new Set(shards);
  const shardCounts = Object.fromEntries(shards.map((s) => [s, 0]));
  const campaignIds = [];
  const shardedIds = [];

  for (const entry of registry) {
    if (!entry || typeof entry.id !== 'string' || !entry.id.trim()) {
      throw new Error('SUITE_REGISTRY entry must have a non-empty string id');
    }
    if (seenIds.has(entry.id)) {
      throw new Error(`Duplicate SUITE_REGISTRY id: "${entry.id}"`);
    }
    seenIds.add(entry.id);
    if (!Array.isArray(entry.groups) || entry.groups.length === 0) {
      throw new Error(`SUITE_REGISTRY entry "${entry.id}" must declare at least one group`);
    }
    if (typeof entry.fn !== 'function') {
      throw new Error(`SUITE_REGISTRY entry "${entry.id}" must declare a suite function`);
    }

    const assignedShards = entry.groups.filter((g) => shardSet.has(g));
    const inCampaign = entry.groups.includes('campaign');
    if (assignedShards.length > 1) {
      throw new Error(`SUITE_REGISTRY entry "${entry.id}" is assigned to multiple campaign shards: ${assignedShards.join(', ')}`);
    }
    if (inCampaign && assignedShards.length !== 1) {
      throw new Error(`Campaign suite "${entry.id}" must belong to exactly one shard in [${shards.join(', ')}]`);
    }
    if (!inCampaign && assignedShards.length > 0) {
      throw new Error(`Suite "${entry.id}" belongs to shard "${assignedShards[0]}" without being in group "campaign"`);
    }
    if (inCampaign) {
      campaignIds.push(entry.id);
      shardedIds.push(entry.id);
      shardCounts[assignedShards[0]] += 1;
    }
  }

  for (const shard of shards) {
    if (shardCounts[shard] === 0) {
      throw new Error(`Campaign shard "${shard}" has 0 registered suites`);
    }
  }

  return {
    totalSuites: registry.length,
    campaignCount: campaignIds.length,
    shardedCount: shardedIds.length,
    shardCounts,
  };
}

export async function run(options = parseE2eArgs()) {
  validateSuiteRegistry();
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
