import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

import {
  BASE_URL,
  PUBLIC_DIR,
  createGamePage,
  withSuiteArtifacts,
} from './e2e-helper.mjs';

const HIDDEN_GUIDE_ONLY_IMGS = [
  '/play/assets/cards/code-review.webp',
  '/play/assets/cards/pr.webp',
  '/play/assets/cards/wayfinder.webp',
  '/play/assets/cards/diagnose.webp',
  '/play/assets/characters/denis-cocky.webp',
  '/play/assets/characters/bot-tornado.webp',
];

const DEFERRED_UI_MODULES = [
  '/play/workshop-ui.js',
  '/play/end-modal-ui.js',
  '/play/modes-modal-ui.js',
  '/play/desk.js',
];

export async function perf0010ColdStartAndRuntime(browser) {
  // 1. Landing (/): EN makes ZERO locale JSON fetch; RU/ZH fetch <= 5 KB lightweight JSON and NEVER play/i18n/*.json
  {
    for (const [loc, expectedJson] of [['en', null], ['ru', '/i18n/landing-ru.json'], ['zh', '/i18n/landing-zh.json']]) {
      const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
        routeOptions: { gameDir: PUBLIC_DIR },
      });
      const reqs = [];
      page.on('response', async (res) => {
        const url = res.url().replace(BASE_URL, '');
        let bytes = 0;
        try { bytes = (await res.body()).length; } catch { /* ignore */ }
        reqs.push({ url, status: res.status(), bytes });
      });
      try {
        await page.goto(`${BASE_URL}/?lang=${loc}`, { waitUntil: 'networkidle' });
        await page.evaluate(() => window.__LANDING_I18N__?.ready);
        const jsonReqs = reqs.filter((r) => r.url.endsWith('.json'));
        assert.equal(
          jsonReqs.some((r) => r.url.includes('/play/i18n/')),
          false,
          `Landing (${loc}) must NEVER request /play/i18n/*.json, saw: ${jsonReqs.map((r) => r.url).join(', ')}`,
        );
        if (expectedJson === null) {
          assert.equal(jsonReqs.length, 0, `Landing (en) must make 0 locale JSON fetches, got: ${jsonReqs.map((r) => r.url).join(', ')}`);
        } else {
          assert.equal(jsonReqs.length, 1, `Landing (${loc}) must fetch exactly 1 lightweight JSON, got ${jsonReqs.length}`);
          assert.equal(jsonReqs[0].url, expectedJson);
          assert.ok(jsonReqs[0].bytes <= 5120, `Landing (${loc}) JSON must be <= 5 KB, got ${jsonReqs[0].bytes} bytes`);
        }
        // Switching back to EN from RU/ZH must also make 0 extra JSON fetches
        if (loc !== 'en') {
          const beforeCount = reqs.filter((r) => r.url.endsWith('.json')).length;
          await page.click('#lang-switch button[data-lang="en"]');
          await page.waitForFunction(() => document.documentElement.lang === 'en');
          const afterCount = reqs.filter((r) => r.url.endsWith('.json')).length;
          assert.equal(afterCount, beforeCount, `Switching landing ${loc}->en must make 0 extra JSON fetches`);
          assert.equal(await page.textContent('#label-campaign'), 'Ship Week');
        }
      } finally {
        await ctx.close();
      }
    }
  }

  // 2. /play/ cold start across campaign, run, daily, ?codex=1:
  //    - 0 hidden #guide images downloaded
  //    - 0 comic panel downloads on run, daily, ?codex=1
  //    - 0 entry.css or deferred UI module downloads on cold start
  //    - clean campaign boot calls renderDeck exactly 1 time
  for (const tc of [
    { name: 'campaign', path: '/play/?mode=campaign&seed=11&lang=en', allowComic: true, expectRenderDeck: 1 },
    { name: 'run', path: '/play/?mode=run&seed=42&lang=en', allowComic: false, expectRenderDeck: 0 },
    { name: 'daily', path: '/play/?mode=daily&date=2026-01-06&lang=en', allowComic: false, expectRenderDeck: 1 },
    { name: 'codex', path: '/play/?codex=1&seed=11&lang=en', allowComic: false, expectRenderDeck: 1 },
  ]) {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const urls = [];
    page.on('request', (req) => {
      urls.push(req.url().replace(BASE_URL, '').split('?')[0]);
    });
    try {
      await page.goto(`${BASE_URL}${tc.path}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true, null, { timeout: 15000 });

      assert.equal(urls.includes('/play/style-pack/entry.css'), false, `${tc.name}: must not request entry.css`);
      const activeNonGuideImgs = await page.evaluate(() => {
        const used = new Set();
        for (const img of document.querySelectorAll('img')) {
          if (img.closest('#guide')) continue;
          const attr = img.getAttribute('src');
          if (!attr) continue;
          try {
            used.add(new URL(attr, location.href).pathname);
          } catch { /* ignore */ }
        }
        return [...used];
      });
      const activeNonGuideSet = new Set(activeNonGuideImgs);
      for (const img of HIDDEN_GUIDE_ONLY_IMGS) {
        if (activeNonGuideSet.has(img)) continue;
        assert.equal(urls.includes(img), false, `${tc.name}: hidden #guide image ${img} must not download on cold start`);
      }
      const guideLazyCount = await page.evaluate(() => (
        document.querySelectorAll('#guide img[loading="lazy"]').length
      ));
      assert.equal(guideLazyCount, 18, `${tc.name}: all 18 #guide images must remain lazy before Rules opens`);
      if (!tc.allowComic) {
        const comicReqs = urls.filter((u) => u.includes('/assets/cutscenes/'));
        assert.deepEqual(comicReqs, [], `${tc.name}: must not download comic panels on cold start, got: ${comicReqs.join(', ')}`);
      }
      for (const mod of DEFERRED_UI_MODULES) {
        assert.equal(urls.includes(mod), false, `${tc.name}: deferred module ${mod} must not load on cold start`);
      }
      const perf = await page.evaluate(() => ({
        renderDeckCount: window.__GA_PERF__?.renderDeckCount,
        syncDomCount: window.__GA_PERF__?.syncDomCount,
        ariaBusy: document.getElementById('stage')?.getAttribute('aria-busy'),
        bootLoadingHidden: document.getElementById('boot-loading')?.hidden,
        marks: performance.getEntriesByName('ga:first-playable-frame').length,
      }));
      assert.equal(perf.renderDeckCount, tc.expectRenderDeck, `${tc.name}: expected renderDeckCount=${tc.expectRenderDeck}, got ${perf.renderDeckCount}`);
      assert.equal(perf.syncDomCount, 1, `${tc.name}: expected single initial syncDOM, got ${perf.syncDomCount}`);
      assert.equal(perf.ariaBusy, null, `${tc.name}: aria-busy must clear after boot`);
      assert.equal(perf.bootLoadingHidden, true, `${tc.name}: #boot-loading must be hidden after boot`);
      assert.ok(perf.marks >= 1, `${tc.name}: ga:first-playable-frame mark must exist`);
    } finally {
      await ctx.close();
    }
  }

  // 3. Delayed locale fetch: unready board stays inert + aria-busy="true" with localized RU loading label until ready
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    let releaseRu = null;
    const ruBlocked = new Promise((resolve) => { releaseRu = resolve; });
    await page.route('**/play/i18n/ru.json', async (route) => {
      await ruBlocked;
      await route.continue();
    });
    try {
      await page.goto(`${BASE_URL}/play/?mode=campaign&lang=ru&fast=1`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('boot-loading-text')?.textContent?.includes('Загрузка'), null, { timeout: 5000 });
      const loadingState = await page.evaluate(() => ({
        ariaBusy: document.getElementById('stage')?.getAttribute('aria-busy'),
        shellInert: Boolean(document.querySelector('.app-shell')?.inert),
        skipInert: Boolean(document.getElementById('skip-cards')?.inert),
        loadingVisible: !document.getElementById('boot-loading')?.hidden,
        loadingText: document.getElementById('boot-loading-text')?.textContent?.trim(),
        ready: Boolean(window.__GA_READY__),
      }));
      assert.equal(loadingState.ariaBusy, 'true', 'Unready #stage must have aria-busy="true"');
      assert.equal(loadingState.shellInert, true, 'Unready .app-shell must be inert');
      assert.equal(loadingState.skipInert, true, 'Unready #skip-cards must be inert');
      assert.equal(loadingState.loadingVisible, true, '#boot-loading must be visible while locale loads');
      assert.ok(loadingState.loadingText.includes('Загрузка'), `Expected RU loading text, got "${loadingState.loadingText}"`);
      assert.equal(loadingState.ready, false, '__GA_READY__ must remain false while locale is pending');

      releaseRu();
      await page.waitForFunction(() => window.__GA_READY__ === true, null, { timeout: 15000 });
      const readyState = await page.evaluate(() => ({
        ariaBusy: document.getElementById('stage')?.getAttribute('aria-busy'),
        shellInert: Boolean(document.querySelector('.app-shell')?.inert),
        loadingHidden: Boolean(document.getElementById('boot-loading')?.hidden),
      }));
      assert.equal(readyState.ariaBusy, null);
      assert.equal(readyState.shellInert, false);
      assert.equal(readyState.loadingHidden, true);
    } finally {
      releaseRu?.();
      await ctx.close();
    }
  }

  // 4. Runtime perf & deferred dynamic imports:
  //    - zero getBoundingClientRect() on pointermove over cards
  //    - expanding "More actions" does not re-run renderDeck / tear down #hand-cards
  //    - dynamic import of modes-modal-ui.js, workshop-ui.js, desk.js, end-modal-ui.js + PNG export all work with 0 errors
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const loadedModules = new Set();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (req) => {
      const u = req.url().replace(BASE_URL, '').split('?')[0];
      if (u.endsWith('.js')) loadedModules.add(u);
    });
    try {
      await page.goto(`${BASE_URL}/play/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true, null, { timeout: 15000 });

      // 4a. Zero getBoundingClientRect() during pointermove over a playing card
      const cardBox = await page.locator('#hand-cards .playing-card:not(:disabled)').first().boundingBox();
      assert.ok(cardBox, 'Expected playable card on Stage 1');
      // Move pointer into the card first to trigger pointerenter caching
      await page.mouse.move(cardBox.x + cardBox.width * 0.25, cardBox.y + cardBox.height * 0.25);
      await page.evaluate(() => {
        window.__GA_RECT_CALLS__ = 0;
        const orig = Element.prototype.getBoundingClientRect;
        window.__GA_ORIG_RECT__ = orig;
        Element.prototype.getBoundingClientRect = function patchedRect() {
          window.__GA_RECT_CALLS__ += 1;
          return orig.call(this);
        };
      });
      for (let i = 1; i <= 8; i += 1) {
        await page.mouse.move(
          cardBox.x + cardBox.width * (0.2 + i * 0.08),
          cardBox.y + cardBox.height * (0.2 + i * 0.08),
        );
      }
      const rectCallsDuringMove = await page.evaluate(() => {
        if (window.__GA_ORIG_RECT__) Element.prototype.getBoundingClientRect = window.__GA_ORIG_RECT__;
        return window.__GA_RECT_CALLS__;
      });
      assert.equal(rectCallsDuringMove, 0, `pointermove over card must call getBoundingClientRect 0 times, got ${rectCallsDuringMove}`);

      // 4b. Expanding "More actions" does not re-render #hand-cards (renderDeckCount unchanged)
      const deckCountBeforeMore = await page.evaluate(() => window.__GA_PERF__?.renderDeckCount || 0);
      await page.click('#more-toggle-btn');
      await page.waitForSelector('#more-drawer:not([hidden]) .more-item-btn');
      const deckCountAfterMore = await page.evaluate(() => window.__GA_PERF__?.renderDeckCount || 0);
      assert.equal(deckCountAfterMore, deckCountBeforeMore, 'Expanding More actions must not trigger full renderDeck teardown');
      await page.click('#more-toggle-btn');

      // 4c. Dynamic import: modes-modal-ui.js on demand
      assert.equal(loadedModules.has('/play/modes-modal-ui.js'), false);
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-card');
      assert.equal(loadedModules.has('/play/modes-modal-ui.js'), true, 'Opening Modes modal must dynamically load modes-modal-ui.js');
      await page.click('#modes-close');

      // 4d. Dynamic import: desk.js on demand
      assert.equal(loadedModules.has('/play/desk.js'), false);
      await page.click('.desk-shortcut');
      await page.waitForSelector('#week-desk[open]');
      assert.equal(loadedModules.has('/play/desk.js'), true, 'Opening My desk must dynamically load desk.js');
      await page.click('#desk-close');

      // 4e. Dynamic import: workshop-ui.js on demand (Act 1 /grill-with-docs opens workshop)
      assert.equal(loadedModules.has('/play/workshop-ui.js'), false);
      await page.click('#hand-cards .playing-card[data-ga-action="grill"]');
      await page.waitForSelector('#workshop[open]');
      assert.equal(loadedModules.has('/play/workshop-ui.js'), true, 'Playing workshop card must dynamically load workshop-ui.js');
      await page.click('#workshop-cancel');
      await page.waitForFunction(() => !document.querySelector('#workshop[open]'));

      // 4f. Dynamic import: end-modal-ui.js + Release Pass PNG export on demand
      assert.equal(loadedModules.has('/play/end-modal-ui.js'), false);
      await page.evaluate(() => {
        for (let i = 0; i < 30 && window.__GA__.status() === 'playing'; i += 1) {
          if (!window.__GA__.step('wait')) break;
        }
      });
      await page.waitForSelector('#end:not([hidden]) #end-title:not(:empty)');
      assert.equal(loadedModules.has('/play/end-modal-ui.js'), true, 'Reaching end modal must dynamically load end-modal-ui.js');
      const pngOk = await page.evaluate(async () => {
        const { generateAndShareResultPng } = await import('./end-modal-ui.js');
        const { getViewModel } = await import('./rules.js');
        const origClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = () => {};
        try {
          const view = getViewModel(window.__GA__.state(), 'en');
          const res = await generateAndShareResultPng(view, 'en');
          return res === 'downloaded' || res === 'shared';
        } finally {
          HTMLAnchorElement.prototype.click = origClick;
        }
      });
      assert.equal(pngOk, true, 'Dynamic end-modal-ui.js Release Pass PNG export must succeed cleanly');

      assert.deepEqual(errors, [], `Unexpected page errors: ${errors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // 5. Issue #36 (SG-A3-19, SG-A3-20) regressions:
  //    5a. Modal open/close zero-churn: dRenderDeck === 0 & dSyncDom === 0 & #hand-cards DOM preserved
  //    5b. Mode switches run <= 1 syncDOM pass (no double syncDOM after G.restore)
  //    5c. window.scroll triggers 0 synchronous getBoundingClientRect / getComputedStyle calls
  //    5d. Card play overlay transition resets trigger 0 synchronous offsetWidth reflows
  //    5e. Standalone ?codex=1 avoids hidden background portraits & #codex-grid artwork uses loading="lazy"
  //    5f. Late i18n/preload.js never double-fetches locale JSON; mode-scoped idle prefetch
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    const reqUrls = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (req) => {
      reqUrls.push(req.url().replace(BASE_URL, '').split('?')[0]);
    });
    try {
      await page.goto(`${BASE_URL}/play/?mode=campaign&seed=11&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true, null, { timeout: 15000 });

      // 5a. Modal open/close zero-churn (dRenderDeck === 0, dSyncDom === 0, same card DOM node, inert & focus intact)
      await page.evaluate(() => {
        window.__FIRST_CARD_REF__ = document.querySelector('#hand-cards .playing-card');
      });
      const beforeModals = await page.evaluate(() => ({
        renderDeck: window.__GA_PERF__?.renderDeckCount || 0,
        syncDom: window.__GA_PERF__?.syncDomCount || 0,
      }));
      for (let cycle = 0; cycle < 3; cycle += 1) {
        await page.click('#codex-btn');
        await page.waitForSelector('#codex-modal:not([hidden])');
        const codexInert = await page.evaluate(() => Boolean(document.querySelector('.app-shell')?.inert));
        assert.equal(codexInert, true, 'App shell must be inert while Codex is open');
        await page.click('#codex-close');
        await page.waitForSelector('#codex-modal[hidden]', { state: 'attached' });

        await page.click('#guide-btn');
        await page.waitForSelector('#guide:not([hidden])');
        await page.click('#guide-header-close');
        await page.waitForSelector('#guide[hidden]', { state: 'attached' });

        await page.click('#pause');
        await page.waitForSelector('#menu:not([hidden])');
        await page.click('#resume');
        await page.waitForSelector('#menu[hidden]', { state: 'attached' });
      }
      const afterModals = await page.evaluate(() => ({
        renderDeck: window.__GA_PERF__?.renderDeckCount || 0,
        syncDom: window.__GA_PERF__?.syncDomCount || 0,
        sameCardNode: document.querySelector('#hand-cards .playing-card') === window.__FIRST_CARD_REF__,
        shellInert: Boolean(document.querySelector('.app-shell')?.inert),
      }));
      assert.equal(
        afterModals.renderDeck - beforeModals.renderDeck,
        0,
        `Opening/closing modals must have dRenderDeck === 0, got ${afterModals.renderDeck - beforeModals.renderDeck}`,
      );
      assert.equal(
        afterModals.syncDom - beforeModals.syncDom,
        0,
        `Opening/closing modals must have dSyncDom === 0, got ${afterModals.syncDom - beforeModals.syncDom}`,
      );
      assert.equal(afterModals.sameCardNode, true, '#hand-cards DOM nodes must not be torn down by modal cycles');
      assert.equal(afterModals.shellInert, false, 'App shell inert must clear after modals close');

      // 5b. Mode switches run <= 1 syncDOM pass each
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-card');
      const syncBeforeDaily = await page.evaluate(() => window.__GA_PERF__?.syncDomCount || 0);
      await page.click('#modes-modal .mode-daily [data-mode-action="start-daily"]');
      await page.waitForFunction(() => window.__GA__.state().daily?.active === true);
      const syncAfterDaily = await page.evaluate(() => window.__GA_PERF__?.syncDomCount || 0);
      assert.ok(
        syncAfterDaily - syncBeforeDaily <= 1,
        `Switching to Daily Grill must run <= 1 syncDOM pass, got ${syncAfterDaily - syncBeforeDaily}`,
      );

      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-run [data-mode-action="start-run"]');
      const syncBeforeRun = await page.evaluate(() => window.__GA_PERF__?.syncDomCount || 0);
      await page.click('#modes-modal .mode-run [data-mode-action="start-run"]');
      await page.waitForFunction(() => window.__GA__.state().run?.active === true);
      const syncAfterRun = await page.evaluate(() => window.__GA_PERF__?.syncDomCount || 0);
      assert.ok(
        syncAfterRun - syncBeforeRun <= 1,
        `Switching to Free Run must run <= 1 syncDOM pass, got ${syncAfterRun - syncBeforeRun}`,
      );

      // 5c. window.scroll triggers 0 synchronous getBoundingClientRect / getComputedStyle calls
      const scrollStats = await page.evaluate(() => {
        let rectCalls = 0;
        let styleCalls = 0;
        const origRect = Element.prototype.getBoundingClientRect;
        const origStyle = window.getComputedStyle;
        Element.prototype.getBoundingClientRect = function patchedRect() {
          rectCalls += 1;
          return origRect.call(this);
        };
        window.getComputedStyle = function patchedStyle(...args) {
          styleCalls += 1;
          return origStyle.apply(this, args);
        };
        try {
          for (let i = 0; i < 6; i += 1) {
            window.dispatchEvent(new Event('scroll'));
          }
        } finally {
          Element.prototype.getBoundingClientRect = origRect;
          window.getComputedStyle = origStyle;
        }
        return { rectCalls, styleCalls };
      });
      assert.equal(scrollStats.rectCalls, 0, `window.scroll must call getBoundingClientRect 0 times, got ${scrollStats.rectCalls}`);
      assert.equal(scrollStats.styleCalls, 0, `window.scroll must call getComputedStyle 0 times, got ${scrollStats.styleCalls}`);

      assert.deepEqual(errors, [], `Unexpected page errors in section 5a-5c: ${errors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // 5d. Non-fast card play overlay resets trigger 0 synchronous offsetWidth reflows (rAF batched)
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?mode=daily&date=2026-01-06&lang=en`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true, null, { timeout: 15000 });
      const offsetReads = await page.evaluate(() => {
        const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
        let reads = 0;
        Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
          configurable: true,
          get() {
            reads += 1;
            return desc.get.call(this);
          },
        });
        try {
          // Two consecutive moves exercise both fresh class adds and active animation restarts
          window.__GA__.step('wait');
          window.__GA__.step('wait');
        } finally {
          Object.defineProperty(HTMLElement.prototype, 'offsetWidth', desc);
        }
        return reads;
      });
      assert.equal(offsetReads, 0, `Consecutive card plays must trigger 0 synchronous offsetWidth reflows, got ${offsetReads}`);
      assert.deepEqual(errors, [], `Unexpected page errors in section 5d: ${errors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // 5e. Standalone ?codex=1 avoids loading hidden background portraits & #codex-grid uses loading="lazy"
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const reqs = [];
    page.on('request', (req) => {
      reqs.push(req.url().replace(BASE_URL, '').split('?')[0]);
    });
    try {
      await page.goto(`${BASE_URL}/play/?codex=1&seed=11&lang=en`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true, null, { timeout: 15000 });
      await page.waitForSelector('#codex-grid .codex-card');

      const bgPortraitReqs = reqs.filter((u) => u.includes('/assets/characters/'));
      assert.deepEqual(
        bgPortraitReqs,
        [],
        `Standalone ?codex=1 must not fetch hidden background portraits, saw: ${bgPortraitReqs.join(', ')}`,
      );
      const codexImgStats = await page.evaluate(() => {
        const imgs = [...document.querySelectorAll('#codex-grid img')];
        return {
          total: imgs.length,
          allLazy: imgs.every((img) => img.getAttribute('loading') === 'lazy'),
        };
      });
      assert.ok(codexImgStats.total >= 20, `Expected >= 20 #codex-grid artwork images, got ${codexImgStats.total}`);
      assert.equal(codexImgStats.allLazy, true, 'All #codex-grid artwork images must have loading="lazy"');

      // Closing standalone Codex hydrates background portraits without rebuilding #hand-cards
      const deckBeforeClose = await page.evaluate(() => window.__GA_PERF__?.renderDeckCount || 0);
      await page.click('#codex-done-btn');
      await page.waitForSelector('#codex-modal[hidden]', { state: 'attached' });
      const afterClose = await page.evaluate(() => ({
        deckCount: window.__GA_PERF__?.renderDeckCount || 0,
        botPortraitImg: Boolean(document.querySelector('#bot-portrait img')),
        missionPortraitImg: Boolean(document.querySelector('#mission-portrait img')),
      }));
      assert.equal(afterClose.deckCount, deckBeforeClose, 'Closing standalone Codex must not rebuild #hand-cards');
      assert.equal(afterClose.botPortraitImg, true, 'Closing standalone Codex must hydrate #bot-portrait');
      assert.equal(afterClose.missionPortraitImg, true, 'Closing standalone Codex must hydrate #mission-portrait');
    } finally {
      await ctx.close();
    }
  }

  // 5f. Mode-scoped idle prefetch (no denis-hack.webp in Ship Week; no workshop-ui/desk in Daily Grill)
  //     + late i18n/preload.js never double-fetches locale JSON
  {
    // Ship Week: idle asset prefetch must NOT include denis-hack.webp
    const { ctx: c1, page: p1 } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const shipWeekReqs = [];
    p1.on('request', (req) => shipWeekReqs.push(req.url().replace(BASE_URL, '').split('?')[0]));
    try {
      await p1.goto(`${BASE_URL}/play/?mode=campaign&seed=11&lang=en`, { waitUntil: 'networkidle' });
      await p1.waitForFunction(() => window.__GA_READY__ === true, null, { timeout: 15000 });
      await p1.waitForFunction(() => (window.__GA_VFX__?.prefetched?.length || 0) >= 5, null, { timeout: 8000 });
      const prefetched = await p1.evaluate(() => window.__GA_VFX__?.prefetched || []);
      assert.equal(
        prefetched.some((u) => u.includes('denis-hack.webp')),
        false,
        `Ship Week idle prefetch must exclude denis-hack.webp, got: ${prefetched.join(', ')}`,
      );
      assert.equal(
        shipWeekReqs.some((u) => u.includes('denis-hack.webp')),
        false,
        'Ship Week must never request denis-hack.webp',
      );
    } finally {
      await c1.close();
    }

    // Daily Grill: lazy-module idle prefetch loads modes/end ONLY (never workshop-ui.js or desk.js)
    // AND delayed i18n/preload.js triggers at most 1 fetch of /play/i18n/en.json
    const { ctx: c2, page: p2 } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const dailyReqs = [];
    p2.on('request', (req) => dailyReqs.push(req.url().replace(BASE_URL, '').split('?')[0]));
    await p2.route('**/play/i18n/preload.js', async (route) => {
      await new Promise((r) => setTimeout(r, 350));
      await route.continue();
    });
    try {
      await p2.goto(`${BASE_URL}/play/?mode=daily&date=2026-01-06&lang=en`, { waitUntil: 'networkidle' });
      await p2.waitForFunction(() => window.__GA_READY__ === true, null, { timeout: 15000 });
      // Wait for post-load 3s idle lazy module prefetch to warm modes/end
      await p2.waitForTimeout(3600);
      const enJsonFetches = dailyReqs.filter((u) => u === '/play/i18n/en.json').length;
      assert.equal(enJsonFetches, 1, `Delayed preload.js must not double-fetch en.json, got ${enJsonFetches} fetches`);
      assert.equal(dailyReqs.includes('/play/workshop-ui.js'), false, 'Daily Grill must NOT idle-prefetch workshop-ui.js');
      assert.equal(dailyReqs.includes('/play/desk.js'), false, 'Daily Grill must NOT idle-prefetch desk.js');
    } finally {
      await c2.close();
    }
  }

  console.log('✓ perf-0010-cold-start-and-runtime (landing <=5KB & 0 EN fetch, /play/ modulepreload + scoped prefetch, zero-churn modals, <=1 mode-switch syncDOM, 0 scroll/overlay reflows, standalone ?codex=1)');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  withSuiteArtifacts('perf-0010', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      await perf0010ColdStartAndRuntime(browser);
    } finally {
      await browser.close();
    }
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
