import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { encodeDuelPayload } from '../public/play/rules.js';

import {
  BASE_URL,
  PUBLIC_DIR,
  createGamePage,
  withSuiteArtifacts,
} from './e2e-helper.mjs';

export async function seamsFixIssue17E2e(browser) {
  // 1. URL cleanup + F5 reload after mode switch & duel exit + honest invalid ?challenge= notice
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const urlAfterCampBoot = new URL(page.url());
      assert.equal(urlAfterCampBoot.searchParams.has('mode'), false, 'One-shot ?mode=campaign should clear after boot');
      assert.equal(urlAfterCampBoot.searchParams.get('lang'), 'en', 'Locale param ?lang= must be preserved');

      // Switch to Open Run via Modes modal, start Day 1 node, reload -> must stay in Open Run!
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-run [data-mode-action="start-run"]');
      await page.click('#modes-modal .mode-run [data-mode-action="start-run"]');
      await page.waitForFunction(() => window.__GA__.state().run?.active === true);
      await page.click('#run-fork-grid [data-ga-action="choose_node_0"]');
      await page.waitForFunction(() => window.__GA__.state().run?.phase === 'stage');
      const runSeedBefore = await page.evaluate(() => window.__GA__.state().seed);
      assert.equal(new URL(page.url()).searchParams.has('mode'), false);

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const afterRunReload = await page.evaluate(() => ({
        runActive: Boolean(window.__GA__.state().run?.active),
        phase: window.__GA__.state().run?.phase,
        seed: window.__GA__.state().seed,
      }));
      assert.equal(afterRunReload.runActive, true, 'F5 must preserve Open Run mode after mode switch');
      assert.equal(afterRunReload.phase, 'stage', 'F5 must preserve active Open Run stage');
      assert.equal(afterRunReload.seed, runSeedBefore, 'F5 must preserve exact Open Run seed');

      // Open a valid ?challenge= duel, exit to Ship Week -> ?challenge= cleared -> F5 stays in Ship Week
      const duelPayload = encodeDuelPayload({
        mode: 'run', seed: 777, personaId: 'default', days: 5, score: 620, rank: 'A', hp: 85,
      });
      await page.goto(`${BASE_URL}/play/?challenge=${duelPayload}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(await page.evaluate(() => !document.getElementById('duel-challenge-banner').hidden), true);

      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-campaign [data-mode-action="play-campaign"]');
      await page.click('#modes-modal .mode-campaign [data-mode-action="play-campaign"]');
      await page.waitForFunction(() => !window.__GA__.state().run?.active);
      assert.equal(new URL(page.url()).searchParams.has('challenge'), false, 'Exiting duel must clear ?challenge= from URL');

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const afterDuelExitReload = await page.evaluate(() => ({
        inRun: Boolean(window.__GA__.state().run?.active),
        duelBannerHidden: Boolean(document.getElementById('duel-challenge-banner').hidden),
      }));
      assert.equal(afterDuelExitReload.inRun, false, 'F5 after exiting duel must NOT snap back into duel');
      assert.equal(afterDuelExitReload.duelBannerHidden, true);

      // Malformed ?challenge= link: honest guest-session notice + personal storage untouched
      await page.evaluate(() => localStorage.clear());
      await page.goto(`${BASE_URL}/play/?challenge=NOT_A_VALID_DUEL&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const invalidInfo = await page.evaluate(() => ({
        toastVisible: !document.getElementById('mobile-toast')?.hidden,
        toastText: document.getElementById('mobile-toast')?.textContent || '',
        campaignSave: localStorage.getItem('skill-grill-campaign-v3'),
      }));
      assert.equal(invalidInfo.toastVisible, true, 'Invalid ?challenge= must show notice toast');
      assert.match(invalidInfo.toastText, /guest session/i, `Notice must honestly mention guest session, got: ${invalidInfo.toastText}`);
      assert.equal(invalidInfo.campaignSave, null, 'Invalid ?challenge= guest session must not write personal campaign autosave');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 2. Boss fight persistence across F5 reload (started from Modes)
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        localStorage.setItem('skill-grill-meta-v1', JSON.stringify({ campaignRunCount: 1, bossUnlocked: true }));
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-boss [data-mode-action="play-boss"]');
      await page.click('#modes-modal .mode-boss [data-mode-action="play-boss"]');
      await page.waitForSelector('#boss-arena:not([hidden])');

      await page.locator('#boss-moves-grid .boss-move-btn:not([disabled])').first().click();
      await page.waitForFunction(() => window.__GA__.state().turn >= 1);
      const bossBeforeReload = await page.evaluate(() => ({
        turn: window.__GA__.state().turn,
        round: window.__GA__.state().boss?.round,
        bossHp: window.__GA__.state().boss?.bossHp,
        playerHp: window.__GA__.state().boss?.playerHp,
        seed: window.__GA__.state().seed,
      }));
      assert.ok(bossBeforeReload.turn >= 1);

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.waitForSelector('#boss-arena:not([hidden])');
      const bossAfterReload = await page.evaluate(() => ({
        bossActive: Boolean(window.__GA__.state().boss?.active),
        turn: window.__GA__.state().turn,
        round: window.__GA__.state().boss?.round,
        bossHp: window.__GA__.state().boss?.bossHp,
        playerHp: window.__GA__.state().boss?.playerHp,
        seed: window.__GA__.state().seed,
      }));
      assert.equal(bossAfterReload.bossActive, true, 'F5 during boss fight must stay in Dark Matt arena');
      assert.equal(bossAfterReload.turn, bossBeforeReload.turn);
      assert.equal(bossAfterReload.round, bossBeforeReload.round);
      assert.equal(bossAfterReload.bossHp, bossBeforeReload.bossHp);
      assert.equal(bossAfterReload.playerHp, bossBeforeReload.playerHp);
      assert.equal(bossAfterReload.seed, bossBeforeReload.seed);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 3. Lazy import() network abort resilience: Modes clears stuck backdrop + retry toast; #end shows resilient fallback (no soft-lock) + retry recovery
  {
    let failModes = true;
    let failEnd = true;
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: {
        gameDir: PUBLIC_DIR,
        onRequest: async (route, { rel }) => {
          if (rel === '/play/modes-modal-ui.js' && failModes) {
            await route.abort('failed');
            return true;
          }
          if (rel === '/play/end-modal-ui.js' && failEnd) {
            await route.abort('failed');
            return true;
          }
          return false;
        },
      },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      // 3a. Aborted modes-modal-ui.js must NOT leave #modal-backdrop stuck and must show retry toast
      await page.click('#modes-btn');
      await page.waitForSelector('#lazy-load-retry-btn', { timeout: 5000 });
      const modesFailState = await page.evaluate(() => ({
        backdropHidden: document.getElementById('modal-backdrop')?.hidden,
        modesHidden: document.getElementById('modes-modal')?.hidden,
        toastEdge: document.getElementById('mobile-toast')?.dataset.edge,
      }));
      assert.equal(modesFailState.backdropHidden, true, 'Failed lazy modes import must clear stuck #modal-backdrop');
      assert.equal(modesFailState.modesHidden, true);
      assert.equal(modesFailState.toastEdge, 'bottom');

      // Re-enable network and click Retry -> Modes opens cleanly
      failModes = false;
      await page.click('#lazy-load-retry-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-card', { timeout: 5000 });
      await page.click('#modes-close');

      // 3b. Aborted end-modal-ui.js must render fallback #end (Play again / Switch mode / Retry) instead of soft-lock
      await page.evaluate(() => {
        for (let i = 0; i < 30 && window.__GA__.status() === 'playing'; i += 1) {
          if (!window.__GA__.step('wait')) break;
        }
      });
      await page.waitForSelector('#end[data-fallback="1"]:not([hidden])', { timeout: 5000 });
      const fallbackState = await page.evaluate(() => ({
        title: document.getElementById('end-title')?.textContent?.trim(),
        restartVisible: !document.getElementById('restart')?.hidden,
        modesBtnVisible: Boolean(document.getElementById('end-fallback-modes-btn')),
        retryBtnVisible: Boolean(document.getElementById('end-fallback-retry-btn')),
        focusInEnd: document.getElementById('end')?.contains(document.activeElement),
      }));
      assert.ok(fallbackState.title.length > 0, 'Fallback #end must show a localized title');
      assert.equal(fallbackState.restartVisible, true, 'Fallback #end must show Play again');
      assert.equal(fallbackState.modesBtnVisible, true, 'Fallback #end must show Switch mode');
      assert.equal(fallbackState.retryBtnVisible, true, 'Fallback #end must show Retry summary');
      assert.equal(fallbackState.focusInEnd, true, 'Keyboard focus must land inside fallback #end');

      // Re-enable network and click Retry summary -> full #end renders cleanly
      failEnd = false;
      await page.click('#end-fallback-retry-btn');
      await page.waitForFunction(() => document.getElementById('end')?.dataset.fallback !== '1' && !document.getElementById('end')?.hidden, null, { timeout: 5000 });
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 4. Rapid double-click concurrency guards on slow workshop-ui.js & desk.js
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: {
        gameDir: PUBLIC_DIR,
        onRequest: async (route, { rel }) => {
          if (rel === '/play/workshop-ui.js' || rel === '/play/desk.js') {
            await new Promise((r) => setTimeout(r, 450));
          }
          return false;
        },
      },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      // 4a. Rapid double-click on slow workshop card -> ONLY 1 <dialog id="workshop">
      const grillBtn = page.locator('#hand-cards .playing-card[data-ga-action="grill"]');
      await grillBtn.click();
      await page.waitForTimeout(30);
      await grillBtn.click();
      await page.waitForSelector('dialog#workshop[open]', { timeout: 5000 });
      await page.waitForTimeout(150);
      const workshopCount = await page.evaluate(() => document.querySelectorAll('dialog#workshop').length);
      assert.equal(workshopCount, 1, `Expected exactly 1 <dialog id="workshop">, got ${workshopCount}`);
      await page.click('#workshop-cancel');
      await page.waitForFunction(() => !document.querySelector('dialog#workshop[open]'));

      // 4b. Click .desk-shortcut then immediately open Pause (#menu) -> #week-desk MUST NOT layer over #menu
      const deskLoaded = page.waitForResponse(
        (res) => res.url().replace(BASE_URL, '').split('?')[0] === '/play/desk.js' && res.status() === 200,
        { timeout: 5000 },
      );
      await page.click('.desk-shortcut');
      await page.waitForTimeout(40);
      await page.click('#pause');
      await page.waitForSelector('#menu:not([hidden])');
      await deskLoaded;
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const deskRaceState = await page.evaluate(() => ({
        menuVisible: !document.getElementById('menu')?.hidden,
        deskOpen: Boolean(document.getElementById('week-desk')?.open),
      }));
      assert.equal(deskRaceState.menuVisible, true, 'Pause menu must remain visible');
      assert.equal(deskRaceState.deskOpen, false, '#week-desk must NOT layer on top of #menu when Pause opened during load');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 5. Keyboard Esc closes #confirm-modal & on-demand debrief + bottom dismissible ANOTHER TAB toast
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      // Make 1 move so Pause -> Reset opens #confirm-modal
      await page.evaluate(() => {
        const legal = window.__GA__.legalActions();
        window.__GA__.step(legal[0]);
      });
      await page.click('#pause');
      await page.waitForSelector('#menu:not([hidden])');
      await page.click('#reset');
      await page.waitForSelector('#confirm-modal:not([hidden])');

      // Press Escape -> MUST close #confirm-modal!
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('confirm-modal')?.hidden === true, null, { timeout: 3000 });

      // Trigger on-demand debrief modal -> press Escape -> MUST close #debrief-modal!
      await page.evaluate(() => {
        const st = window.__GA__.snapshot();
        st.mission.retroWindow = true;
        st.levelLog = [{ ok: false, action: 'wait', hoursLost: 1, stageNum: 1, stageTitle: { key: 'sc_pay-checkout-setup_title' } }];
        window.__GA__.restore(st);
      });
      await page.waitForSelector('#retro-debrief-btn:not([hidden])', { timeout: 3000 });
      await page.click('#retro-debrief-btn');
      await page.waitForSelector('#debrief-modal:not([hidden])', { timeout: 3000 });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('debrief-modal')?.hidden === true, null, { timeout: 3000 });

      // Trigger ANOTHER TAB stale-session toast -> verify bottom edge & working dismiss × button
      await page.evaluate(() => {
        const raw = localStorage.getItem('skill-grill-campaign-v3');
        const parsed = JSON.parse(raw);
        parsed.writerId = 'other-tab-writer';
        parsed.rev = (Number(parsed.rev) || 1) + 5;
        const nextRaw = JSON.stringify(parsed);
        localStorage.setItem('skill-grill-campaign-v3', nextRaw);
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'skill-grill-campaign-v3',
          oldValue: raw,
          newValue: nextRaw,
          storageArea: localStorage,
        }));
      });
      await page.waitForSelector('#stale-session-dismiss-btn', { timeout: 3000 });
      const toastGeom = await page.evaluate(() => {
        const toast = document.getElementById('mobile-toast');
        const rect = toast.getBoundingClientRect();
        return {
          edge: toast.dataset.edge,
          top: rect.top,
          bottom: rect.bottom,
          vh: window.innerHeight,
        };
      });
      assert.equal(toastGeom.edge, 'bottom');
      assert.ok(toastGeom.top > toastGeom.vh * 0.5, `ANOTHER TAB toast must sit near bottom edge (top=${toastGeom.top}, vh=${toastGeom.vh})`);
      await page.click('#stale-session-dismiss-btn');
      await page.waitForFunction(() => document.getElementById('mobile-toast')?.hidden === true, null, { timeout: 3000 });
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 6. Project Dossier (#project-journal) preserves search input, open <details>, and scrollTop across EN -> ZH -> RU switch
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      await page.click('#mission-brief-btn');
      await page.waitForSelector('#project-journal[open] #project-search', { timeout: 5000 });

      const setupState = await page.evaluate(() => {
        const dialog = document.getElementById('project-journal');
        const stackDet = dialog.querySelector('details[data-dossier-key="archive-stack"]');
        const compareDet = dialog.querySelector('details[data-dossier-key="archive-compare"]');
        if (stackDet) stackDet.open = true;
        if (compareDet) compareDet.open = true;
        dialog.scrollTop = 180;
        return {
          hasStack: Boolean(stackDet),
          hasCompare: Boolean(compareDet),
          scrollTop: dialog.scrollTop,
        };
      });
      assert.equal(setupState.hasStack, true);
      assert.equal(setupState.hasCompare, true);
      assert.ok(setupState.scrollTop > 0, `Expected scrollable #project-journal, got scrollTop=${setupState.scrollTop}`);

      await page.fill('#project-search', 'SPEC');
      // Re-scroll in case fill scrolled the input into view
      const scrollBeforeSwitch = await page.evaluate(() => {
        const dialog = document.getElementById('project-journal');
        dialog.scrollTop = 160;
        return dialog.scrollTop;
      });
      assert.ok(scrollBeforeSwitch > 50, `Expected scrollTop > 50 before locale switch, got ${scrollBeforeSwitch}`);

      // Switch EN -> ZH -> RU via #project-locale-btn
      for (const expectedLang of ['zh', 'ru']) {
        await page.click(`#project-locale-btn [data-lang-opt="${expectedLang}"]`);
        await page.waitForFunction((loc) => document.documentElement.lang === loc, expectedLang, { timeout: 5000 });
        const afterSwitch = await page.evaluate(() => {
          const dialog = document.getElementById('project-journal');
          const search = dialog.querySelector('#project-search');
          const stackDet = dialog.querySelector('details[data-dossier-key="archive-stack"]');
          const compareDet = dialog.querySelector('details[data-dossier-key="archive-compare"]');
          return {
            open: dialog.open,
            searchValue: search?.value || '',
            stackOpen: Boolean(stackDet?.open),
            compareOpen: Boolean(compareDet?.open),
            scrollTop: dialog.scrollTop,
          };
        });
        assert.equal(afterSwitch.open, true, `${expectedLang}: Dossier must remain open`);
        assert.equal(afterSwitch.searchValue, 'SPEC', `${expectedLang}: #project-search value must be preserved`);
        assert.equal(afterSwitch.stackOpen, true, `${expectedLang}: archive-stack <details> must remain open`);
        assert.equal(afterSwitch.compareOpen, true, `${expectedLang}: archive-compare <details> must remain open`);
        assert.ok(afterSwitch.scrollTop >= scrollBeforeSwitch - 20, `${expectedLang}: scrollTop must be preserved (before=${scrollBeforeSwitch}, after=${afterSwitch.scrollTop})`);
      }
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 7. Idle prefetch warms all 4 lazy UI modules cleanly after initial playable frame (non-fast mode)
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const lazyMods = [
      '/play/modes-modal-ui.js',
      '/play/end-modal-ui.js',
      '/play/workshop-ui.js',
      '/play/desk.js',
    ];
    const requested = new Set();
    const completed = new Set();
    const waiters = new Map();
    const waitForMod = (mod) => {
      if (completed.has(mod)) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiters.delete(mod);
          reject(new Error(`Timed out waiting for idle prefetch response for ${mod} (completed: ${[...completed].join(', ') || 'none'})`));
        }, 12000);
        waiters.set(mod, {
          resolve: () => {
            clearTimeout(timer);
            resolve();
          },
          cancel: () => clearTimeout(timer),
        });
      });
    };
    page.on('request', (req) => {
      requested.add(req.url().replace(BASE_URL, '').split('?')[0]);
    });
    page.on('response', (res) => {
      if (res.status() !== 200) return;
      const rel = res.url().replace(BASE_URL, '').split('?')[0];
      if (!lazyMods.includes(rel)) return;
      completed.add(rel);
      const waiter = waiters.get(rel);
      if (waiter) {
        waiters.delete(rel);
        waiter.resolve();
      }
    });
    try {
      await page.goto(`${BASE_URL}/play/?lang=en`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      // Cold start still loads 0 deferred modules immediately
      for (const mod of lazyMods) {
        assert.equal(requested.has(mod), false, `Cold start must not eagerly load ${mod}`);
      }
      // Deterministically wait for network completion of all 4 idle-prefetched lazy UI modules
      await Promise.all(lazyMods.map((mod) => waitForMod(mod)));
      for (const mod of lazyMods) {
        assert.equal(requested.has(mod), true, `Idle prefetch must request ${mod}`);
        assert.equal(completed.has(mod), true, `Idle prefetch must complete HTTP 200 for ${mod}`);
      }
    } finally {
      for (const waiter of waiters.values()) waiter.cancel();
      waiters.clear();
      await ctx.close();
    }
  }

  console.log('✓ seams-fix-issue17-e2e (URL/F5, boss reload, lazy offline resilience & fallback #end, double-click/desk concurrency, Esc, bottom dismissible ANOTHER TAB, Dossier locale state, idle prefetch)');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  withSuiteArtifacts('seams-fix-issue17', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      await seamsFixIssue17E2e(browser);
    } finally {
      await browser.close();
    }
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
