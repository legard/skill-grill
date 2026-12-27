import assert from 'node:assert/strict';

import {
  BASE_URL,
  PUBLIC_DIR,
  createGamePage,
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

  console.log('✓ perf-0010-cold-start-and-runtime (landing <=5KB & 0 EN fetch, /play/ 0 hidden guide/comic/deferred loads, inert/aria-busy boot, renderDeck=1, 0 rect on pointermove, dynamic modals & PNG)');
}
