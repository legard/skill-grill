import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  BASE_URL,
  PUBLIC_DIR,
  mountGameRoute,
  openModePage,
  withSuiteArtifacts,
} from './e2e-helper.mjs';
import { encodeDuelPayload, observe } from '../public/play/rules.js';
import { chooseOptimalAction } from '../public/play/solver.js';

async function autoplayUntil(page, stopPredicate, { maxSteps = 120 } = {}) {
  for (let i = 0; i < maxSteps; i += 1) {
    const snap = await page.evaluate(() => ({
      state: window.__GA__.state(),
      legal: window.__GA__.legalActions(),
      status: window.__GA__.status(),
    }));
    if (stopPredicate(snap)) return snap;
    if (!snap.legal || !snap.legal.length) {
      throw new Error(`No legal actions at step ${i} (status=${snap.status})`);
    }
    const actionId = chooseOptimalAction(observe(snap.state), snap.legal, { mode: 'optimal' });
    if (!actionId) throw new Error(`Solver returned null at step ${i}`);
    const ok = await page.evaluate((id) => {
      const debrief = document.getElementById('debrief-modal');
      if (debrief && !debrief.hidden) document.getElementById('debrief-close')?.click();
      return Boolean(window.__GA__.step(id));
    }, actionId);
    if (!ok) throw new Error(`step(${actionId}) failed at step ${i}`);
  }
  throw new Error(`autoplayUntil timed out after ${maxSteps} steps`);
}

export async function issue39Pr26DomBehaviorE2e(browser) {
  // =========================================================================
  // 1. Issue #23 + #19: Mobile 360x740 One-Screen UX, cancel button above the fold,
  //    1-tap workshop bypass, forecasts visible, <=480px header collapse,
  //    collapsible Daily banner, single-column /retro stack & modal touch targets.
  // =========================================================================
  for (const lang of ['en', 'ru', 'zh']) {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?seed=11&lang=${lang}&fast=1`,
      viewport: { width: 360, height: 740 },
      mobile: true,
    });
    try {
      // Idle confirm dock <= 56px, cancel hidden, hand cards visible above fold with .c-forecast
      const idle = await page.evaluate(() => {
        const dock = document.getElementById('mobile-confirm-dock');
        const cancel = document.getElementById('mobile-confirm-cancel');
        const localeBtn = document.querySelector('#mast #locale-btn');
        const hintInfoBtn = document.querySelector('#mast #hint-info-btn');
        const cards = [...document.querySelectorAll('#hand-cards .playing-card')];
        const visibleForecasts = [...document.querySelectorAll('#hand-cards .playing-card .c-forecast')]
          .filter((el) => window.getComputedStyle(el).display !== 'none').length;
        const firstCardRect = cards[0]?.getBoundingClientRect();
        return {
          hasSideBridge: Boolean(document.getElementById('side-mode-bridge-modal')),
          hasDeadHandFeedback: Boolean(document.getElementById('hand-feedback')),
          dockHeight: dock ? dock.getBoundingClientRect().height : 0,
          cancelHidden: cancel ? cancel.hidden : true,
          localeDisplay: localeBtn ? window.getComputedStyle(localeBtn).display : '',
          hintInfoDisplay: hintInfoBtn ? window.getComputedStyle(hintInfoBtn).display : '',
          cardCount: cards.length,
          firstCardBottom: firstCardRect ? firstCardRect.bottom : 9999,
          visibleForecasts,
          stageBadgeText: document.getElementById('stage-badge')?.textContent || '',
          overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        };
      });

      assert.equal(idle.hasSideBridge, false, `360x740 ${lang}: #side-mode-bridge-modal must not exist`);
      assert.equal(idle.hasDeadHandFeedback, false, `360x740 ${lang}: dead #hand-feedback must not exist`);
      assert.ok(idle.dockHeight > 0 && idle.dockHeight <= 60, `360x740 ${lang}: idle confirm dock height ${idle.dockHeight}px > 60px`);
      assert.equal(idle.cancelHidden, true, `360x740 ${lang}: #mobile-confirm-cancel must be hidden when idle`);
      assert.equal(idle.localeDisplay, 'none', `360x740 ${lang}: #mast #locale-btn must be hidden at <=480px`);
      assert.equal(idle.hintInfoDisplay, 'none', `360x740 ${lang}: #mast #hint-info-btn must be hidden at <=480px`);
      assert.ok(idle.cardCount >= 2, `360x740 ${lang}: expected >=2 hand cards`);
      assert.ok(idle.firstCardBottom <= 740, `360x740 ${lang}: first hand card must be above fold (bottom=${idle.firstCardBottom})`);
      assert.ok(idle.visibleForecasts >= 1, `360x740 ${lang}: mobile forecasts must remain visible`);
      assert.ok(idle.stageBadgeText.includes('▾'), `360x740 ${lang}: #stage-badge must include uniform ▾ caret`);
      assert.equal(idle.overflowPx, 0, `360x740 ${lang}: 0px horizontal overflow expected`);

      // Tap non-workshop card (/setup-matt-pocock-skills): confirm dock activates with >=44x44 ✕ cancel inside viewport
      await page.click('#hand-cards .playing-card[data-ga-action="setup"]');
      await page.waitForSelector('#mobile-confirm-dock.is-active');
      await page.waitForSelector('#mobile-confirm-cancel:not([hidden])');
      const activeDock = await page.evaluate(() => {
        const cancel = document.getElementById('mobile-confirm-cancel');
        const r = cancel.getBoundingClientRect();
        return {
          text: cancel.textContent?.trim(),
          ariaLabel: cancel.getAttribute('aria-label') || '',
          width: r.width,
          height: r.height,
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          turn: window.__GA__.state().turn,
        };
      });
      assert.equal(activeDock.text, '✕', `360x740 ${lang}: cancel button must display compact ✕`);
      assert.ok(activeDock.ariaLabel.length > 0, `360x740 ${lang}: cancel button must have localized aria-label`);
      assert.ok(activeDock.width >= 44 && activeDock.height >= 44, `360x740 ${lang}: cancel button >=44x44px, got ${activeDock.width}x${activeDock.height}`);
      assert.ok(activeDock.top >= 0 && activeDock.bottom <= 740 && activeDock.left >= 0 && activeDock.right <= 360,
        `360x740 ${lang}: cancel button must be fully inside 360x740 viewport, got ${JSON.stringify(activeDock)}`);
      assert.equal(activeDock.turn, 0, `360x740 ${lang}: first tap must arm confirm dock, not execute turn`);

      // Clicking cancel disarms confirm dock without executing move
      await page.click('#mobile-confirm-cancel');
      await page.waitForFunction(() => (
        !document.getElementById('mobile-confirm-dock')?.classList.contains('is-active')
        && document.getElementById('mcd-active')?.hidden === true
      ));
      assert.equal(await page.evaluate(() => window.__GA__.state().turn), 0);

      // 1-tap workshop bypass: execute setup, then tap /grill-with-docs -> opens #workshop directly in 1 tap
      await page.evaluate(() => window.__GA__.step('setup'));
      await page.waitForFunction(() => window.__GA__.state().turn === 1);
      await page.click('#hand-cards .playing-card[data-ga-action="grill"]');
      await page.waitForSelector('#workshop[open]');
      // Live locale switcher inside #workshop works (#24)
      const hasWsLocaleBtn = await page.locator('#workshop .workshop-locale-btn').isVisible();
      assert.equal(hasWsLocaleBtn, true, `360x740 ${lang}: #workshop must expose live locale switcher`);
      await page.click('#workshop-cancel');
      await page.waitForFunction(() => !document.getElementById('workshop')?.open);

      // Modal touch targets & heights at 360x740 (#23): open #menu -> verify >=44px tabs -> open #codex-modal
      await page.click('#pause');
      await page.waitForSelector('#menu:not([hidden])');
      const menuCheck = await page.evaluate(() => {
        const tabs = [...document.querySelectorAll('#menu .menu-header .tab-btn')].filter((el) => !el.hidden);
        return {
          minTabH: Math.min(...tabs.map((el) => el.getBoundingClientRect().height)),
          muteBannerExists: Boolean(document.getElementById('menu-mute-banner')),
        };
      });
      assert.ok(menuCheck.minTabH >= 44, `360x740 ${lang}: #menu header tabs must be >=44px tall, got ${menuCheck.minTabH}`);
      assert.equal(menuCheck.muteBannerExists, true, `360x740 ${lang}: #menu-mute-banner must exist`);

      await page.click('#menu-codex');
      await page.waitForSelector('#codex-modal:not([hidden])');
      const codexH = await page.evaluate(() => document.getElementById('codex-modal').getBoundingClientRect().height);
      assert.ok(codexH > 0 && codexH <= 740, `360x740 ${lang}: #codex-modal height ${codexH}px must fit <=740px`);
      await page.click('#codex-close');

      assert.deepEqual(pageErrors, [], `360x740 ${lang} pageErrors: ${pageErrors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // =========================================================================
  // 2. Mobile 360x740 Daily Grill (collapsible modifier banner, no campaign
  //    badges-off hint, #mode-strip outside #mast) & Free Run /retro vertical stack
  //    with cursed benefit/tradeoff (#19, #23, #24).
  // =========================================================================
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=daily&date=2026-06-15&lang=en&fast=1`,
      viewport: { width: 360, height: 740 },
      mobile: true,
    });
    try {
      await page.waitForSelector('#daily-mod-banner:not([hidden])');
      const dailyMob = await page.evaluate(() => {
        const mast = document.getElementById('mast');
        const strip = document.getElementById('mode-strip');
        const banner = document.getElementById('daily-mod-banner');
        const toggle = banner?.querySelector('.mode-mod-toggle');
        const noBadges = document.getElementById('no-badges-hint');
        return {
          stripOutsideMast: Boolean(strip && mast && !mast.contains(strip)),
          stripContainsBanner: Boolean(strip && banner && strip.contains(banner)),
          collapsedInitially: Boolean(banner && !banner.classList.contains('is-mobile-expanded')),
          hasToggle: Boolean(toggle),
          noBadgesHidden: !noBadges || noBadges.hidden,
          overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        };
      });
      assert.equal(dailyMob.stripOutsideMast, true, '360x740 Daily: #mode-strip must live outside #mast');
      assert.equal(dailyMob.stripContainsBanner, true, '360x740 Daily: #mode-strip must house #daily-mod-banner');
      assert.equal(dailyMob.collapsedInitially, true, '360x740 Daily: #daily-mod-banner must start collapsed on mobile');
      assert.equal(dailyMob.hasToggle, true, '360x740 Daily: #daily-mod-banner must render .mode-mod-toggle');
      assert.equal(dailyMob.noBadgesHidden, true, '360x740 Daily: campaign badges-off hint must stay hidden');
      assert.equal(dailyMob.overflowPx, 0, '360x740 Daily: 0px horizontal overflow');

      await page.click('#daily-mod-banner .mode-mod-toggle');
      const expanded = await page.evaluate(() => document.getElementById('daily-mod-banner')?.classList.contains('is-mobile-expanded'));
      assert.equal(expanded, true, '360x740 Daily: tapping .mode-mod-toggle must expand banner');
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=run&seed=19&lang=en&fast=1`,
      viewport: { width: 360, height: 740 },
      mobile: true,
    });
    try {
      await page.waitForSelector('#run-map-panel:not([hidden])');
      await page.click('[data-ga-action="choose_node_0"]');
      await page.waitForFunction(() => window.__GA__.state().run?.phase === 'stage');
      await page.evaluate(() => {
        const st = window.__GA__.state();
        st.hoursLeft = 0;
        st.mission.retroWindow = true;
        st.mission.retroCleared = false;
        st.mission.retroChoices = ['yolo_deploy', 'iron_lint'];
        window.__GA__.restore(st);
      });
      await page.waitForSelector('#hand-cards.is-retro-hand .playing-card');
      const retroDom = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('#hand-cards .playing-card')];
        const rects = cards.map((c) => c.getBoundingClientRect());
        const benefit = document.querySelector('#hand-cards .c-retro-benefit');
        const tradeoff = document.querySelector('#hand-cards .c-retro-tradeoff');
        const hoursEl = document.getElementById('hours-meter') || document.querySelector('[data-meter="hours"]');
        return {
          count: cards.length,
          stackedVertically: rects.length >= 2 && rects[1].top >= rects[0].bottom - 2,
          hasBenefit: Boolean(benefit && benefit.textContent.trim().length > 0),
          hasTradeoff: Boolean(tradeoff && tradeoff.textContent.trim().length > 0),
          hoursDanger: hoursEl ? hoursEl.classList.contains('danger') : false,
          overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        };
      });
      assert.ok(retroDom.count >= 2);
      assert.equal(retroDom.stackedVertically, true, '360x740 /retro must stack single-column vertically');
      assert.equal(retroDom.hasBenefit, true, 'cursed /retro must render explicit .c-retro-benefit');
      assert.equal(retroDom.hasTradeoff, true, 'cursed /retro must render explicit .c-retro-tradeoff');
      assert.equal(retroDom.hoursDanger, false, '0h during /retro must not show red danger state');
      assert.equal(retroDom.overflowPx, 0, '360x740 /retro: 0px overflow');
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // =========================================================================
  // 3. Desktop 1280x800: Free Run 2-column Map (#21), Modes Hub 4-card row (#20),
  //    Trophy Board + Golden Bot (#20), Review Scanner & Sound/VFX (#18),
  //    Daily End viral bar above tally + Modes reopen share + Guest Duel CTA (#22).
  // =========================================================================
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
      viewport: { width: 1280, height: 800 },
      meta: {
        trophies: ['boss_ko', 's_rank', 'run_winner', 'zen_master', 'survived_vibecode'],
        goldenBot: true,
        bossCertificateJson: JSON.stringify({ rank: 'S', score: 900, date: '2026-06-15' }),
        deskNewItems: 2,
      },
    });
    try {
      await page.waitForSelector('#run-map-panel:not([hidden])');
      const mapGeom = await page.evaluate(() => {
        const botWorld = document.getElementById('bot-world');
        const mapPanel = document.getElementById('run-map-panel');
        const summary = document.getElementById('run-build-summary');
        const storyRow = document.querySelector('.story-row');
        const hintBtn = document.getElementById('hint-btn');
        const botRect = botWorld.getBoundingClientRect();
        const mapRect = mapPanel.getBoundingClientRect();
        return {
          botVisible: !botWorld.hidden && botRect.width > 150,
          twoColumn: botRect.right <= mapRect.left + 8,
          summaryInsideBotWorld: Boolean(botWorld && summary && botWorld.contains(summary) && !summary.hidden),
          storyRowHidden: !storyRow || storyRow.hidden,
          hintEnabled: Boolean(hintBtn && !hintBtn.disabled),
          goldenBotActive: document.getElementById('stage')?.classList.contains('is-golden-bot') || false,
        };
      });
      assert.equal(mapGeom.botVisible, true, 'Run Map desktop: #bot-world must remain visible');
      assert.equal(mapGeom.twoColumn, true, 'Run Map desktop: 2-column layout must keep #bot-world left of #run-map-panel');
      assert.equal(mapGeom.summaryInsideBotWorld, true, 'Run Map desktop: #run-build-summary must live inside #bot-world');
      assert.equal(mapGeom.storyRowHidden, true, 'Run Map desktop: duplicate .story-row must be hidden');
      assert.equal(mapGeom.hintEnabled, true, 'Run Map desktop: Ask Matt #hint-btn must be enabled on map');
      assert.equal(mapGeom.goldenBotActive, true, 'Golden Bot meta must apply #stage.is-golden-bot');

      // Clicking Ask Matt on Run Map populates #run-map-hint-banner
      await page.click('#hint-btn');
      await page.waitForSelector('#run-map-hint-banner:not([hidden])');

      // Modes Hub 4-card row above the fold (#20)
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden])');
      const modesGeom = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('#modes-grid .mode-card')];
        const rects = cards.map((c) => c.getBoundingClientRect());
        const detail = document.querySelector('#modes-modal .modes-detail-pane');
        const colBar = document.querySelector('#modes-modal .modes-collection-bar');
        return {
          count: cards.length,
          hasBossCard: cards.some((c) => c.classList.contains('mode-boss')),
          singleRow: rects.length === 4 && Math.max(...rects.map((r) => r.top)) - Math.min(...rects.map((r) => r.top)) <= 8,
          allAboveFold: rects.every((r) => r.bottom <= window.innerHeight + 1),
          detailVisible: Boolean(detail && detail.getBoundingClientRect().height > 0),
          colBarVisible: Boolean(colBar && colBar.getBoundingClientRect().height > 0),
        };
      });
      assert.equal(modesGeom.count, 4, 'Modes Hub must render 4 mode cards');
      assert.equal(modesGeom.hasBossCard, true, 'Modes Hub must include .mode-boss card');
      assert.equal(modesGeom.singleRow, true, 'Modes Hub desktop must render 4 cards in 1 row');
      assert.equal(modesGeom.allAboveFold, true, 'Modes Hub desktop 4 cards must fit above the fold');
      assert.equal(modesGeom.detailVisible, true, 'Modes Hub must render .modes-detail-pane');
      assert.equal(modesGeom.colBarVisible, true, 'Modes Hub must render .modes-collection-bar');

      // Open Trophy Board from Modes Hub (#20): visible sticker book & reopenable PROMOTED_TO_PROD cert
      await page.click('#modes-trophies-btn');
      await page.waitForSelector('#trophies-modal:not([hidden])');
      const trophyDom = await page.evaluate(() => ({
        stickerVisible: Boolean(document.querySelector('#trophies-modal .sticker-book.is-visible')),
        certBtnVisible: Boolean(document.querySelector('#trophies-modal #trophy-open-boss-cert')),
        progressCount: document.querySelectorAll('#trophies-modal .trophy-progress-bar, #trophies-modal .trophy-progress').length,
      }));
      assert.equal(trophyDom.stickerVisible, true, 'Trophy Board must render visible .sticker-book.is-visible');
      assert.equal(trophyDom.certBtnVisible, true, 'Unlocked boss_ko must expose reopen PROMOTED_TO_PROD button');
      assert.ok(trophyDom.progressCount >= 1, 'Trophy Board must show numeric trophy progress');
      await page.click('#trophies-close');

      // Enter stage to verify #18 review-scanner container-type & .card-slot
      await page.click('[data-ga-action="choose_node_0"]');
      await page.waitForSelector('#hand-cards .card-slot .playing-card');
      const tableCheck = await page.evaluate(() => ({
        containerType: window.getComputedStyle(document.querySelector('.shelf-panel')).containerType,
        scannerText: document.getElementById('review-scanner')?.textContent?.trim() || '',
        cardSlots: document.querySelectorAll('#hand-cards .card-slot').length,
      }));
      assert.equal(tableCheck.containerType, 'inline-size', '.shelf-panel must use container-type: inline-size');
      assert.ok(tableCheck.scannerText.length > 0, '#review-scanner must render localized text');
      assert.ok(tableCheck.cardSlots >= 2, '#hand-cards must wrap cards in .card-slot');

      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // =========================================================================
  // 4. Issue #18 + #23: Dark Matt Boss Arena WebP move icons & 360x740 Phase 2 HUD
  // =========================================================================
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=boss&lang=en&fast=1`,
      viewport: { width: 360, height: 740 },
      mobile: true,
    });
    try {
      await page.waitForSelector('#boss-arena:not([hidden])');
      await page.evaluate(() => {
        const st = window.__GA__.state();
        st.boss.phase = 2;
        st.boss.superCharge = 100;
        st.boss.combo = 3;
        window.__GA__.restore(st);
      });
      await page.waitForSelector('#boss-arena .boss-move-icon');
      const bossDom = await page.evaluate(() => {
        const icons = [...document.querySelectorAll('#boss-arena .boss-move-icon')];
        const loadedIcons = icons.filter((img) => img.complete && img.naturalWidth > 0).length;
        const superTrack = document.querySelector('#boss-arena .super-track');
        const comboPill = document.querySelector('#boss-arena .combo-pill');
        return {
          iconCount: icons.length,
          loadedIcons,
          superTrackW: superTrack ? superTrack.getBoundingClientRect().width : 0,
          comboPillVisible: Boolean(comboPill && comboPill.getBoundingClientRect().height > 0),
          overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        };
      });
      assert.ok(bossDom.iconCount >= 3, 'Boss arena must render WebP .boss-move-icon buttons');
      assert.equal(bossDom.loadedIcons, bossDom.iconCount, 'All .boss-move-icon WebP images must load cleanly');
      assert.ok(bossDom.superTrackW >= 56, `Boss Phase 2 mobile .super-track must be >=56px wide, got ${bossDom.superTrackW}`);
      assert.equal(bossDom.comboPillVisible, true, 'Boss Phase 2 mobile .combo-pill must be visible');
      assert.equal(bossDom.overflowPx, 0, 'Boss Phase 2 mobile 360x740: 0px overflow');
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // =========================================================================
  // 5. Issue #22: Daily #end viral bar above #tally on 360x740, >=44px end actions,
  //    and guest Daily duel #end-guest-own-daily-btn.
  // =========================================================================
  let duelToken;
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=daily&date=2026-06-15&lang=en&fast=1`,
      viewport: { width: 360, height: 740 },
      mobile: true,
    });
    try {
      const finalSnap = await autoplayUntil(page, ({ status }) => status !== 'playing', { maxSteps: 90 });
      duelToken = encodeDuelPayload(finalSnap.state);
      await page.waitForSelector('#end:not([hidden])');
      const endGeom = await page.evaluate(() => {
        const viral = document.getElementById('end-viral-bar');
        const tally = document.getElementById('tally');
        const nick = document.getElementById('end-duel-nick-input');
        const btns = [...document.querySelectorAll('#end .end-actions .ga-button, #end .end-actions .end-sec-btn')]
          .filter((b) => !b.hidden && window.getComputedStyle(b).display !== 'none');
        return {
          viralAboveTally: Boolean(viral && tally && viral.getBoundingClientRect().bottom <= tally.getBoundingClientRect().top + 4),
          nickVisible: Boolean(nick && nick.getBoundingClientRect().height > 0),
          minBtnH: btns.length ? Math.min(...btns.map((b) => b.getBoundingClientRect().height)) : 0,
        };
      });
      assert.equal(endGeom.viralAboveTally, true, '360x740 Daily #end: #end-viral-bar must sit above #tally');
      assert.equal(endGeom.nickVisible, true, '360x740 Daily #end: #end-duel-nick-input must be visible');
      assert.ok(endGeom.minBtnH >= 44, `360x740 Daily #end action buttons must be >=44px tall, got ${endGeom.minBtnH}`);
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  if (duelToken) {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?challenge=${encodeURIComponent(duelToken)}&lang=en&fast=1`,
      viewport: { width: 1280, height: 800 },
    });
    try {
      await autoplayUntil(page, ({ status }) => status !== 'playing', { maxSteps: 90 });
      await page.waitForSelector('#end:not([hidden])');
      const guestBtnVisible = await page.locator('#end-guest-own-daily-btn').isVisible();
      assert.equal(guestBtnVisible, true, 'Guest Daily duel #end must expose #end-guest-own-daily-btn');
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // =========================================================================
  // 6. Issue #20: Landing page returning-player strip vs newcomer cue (EN/ZH/RU)
  // =========================================================================
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await mountGameRoute(ctx, { baseUrl: 'https://skill-grill.test', gameDir: PUBLIC_DIR });
    try {
      // Newcomer: #campaign-cue visible, #returning-strip hidden
      await page.goto('https://skill-grill.test/?lang=en', { waitUntil: 'networkidle' });
      const newcomer = await page.evaluate(() => ({
        cueVisible: !document.getElementById('campaign-cue')?.hidden,
        returningHidden: Boolean(document.getElementById('returning-strip')?.hidden),
      }));
      assert.equal(newcomer.cueVisible, true, 'Landing newcomer must show #campaign-cue');
      assert.equal(newcomer.returningHidden, true, 'Landing newcomer must hide #returning-strip');

      // Returning player: #returning-strip visible across EN/ZH/RU
      await page.evaluate(() => {
        localStorage.setItem('skill-grill-meta-v1', JSON.stringify({
          clearedStages: [1, 2, 3],
          trophies: ['s_rank'],
        }));
        localStorage.setItem('skill-grill-daily-history-v1', JSON.stringify({
          playedDates: { '2026-06-15': { won: true, bestScore: 600, bestRank: 'S' } },
        }));
      });
      for (const lang of ['en', 'zh', 'ru']) {
        await page.goto(`https://skill-grill.test/?lang=${lang}`, { waitUntil: 'networkidle' });
        const retVisible = await page.evaluate(() => !document.getElementById('returning-strip')?.hidden);
        assert.equal(retVisible, true, `Landing returning player (${lang}) must show #returning-strip`);
      }
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }
}

const isMain = path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url);
if (isMain) {
  const browser = await chromium.launch({ headless: true });
  try {
    await withSuiteArtifacts('issue39-pr26-dom-behavior', () => issue39Pr26DomBehaviorE2e(browser));
    console.log('[PASS] issue39-pr26-dom-behavior (PR #26 #18-#24 DOM/behavior + 360x740 mobile checks)');
  } finally {
    await browser.close();
  }
}
