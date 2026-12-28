import assert from 'node:assert/strict';
import fs from 'node:fs';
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

const SHOTS_DIR = process.env.ISSUE35_SHOTS_DIR
  ? path.resolve(process.env.ISSUE35_SHOTS_DIR)
  : null;

async function maybeShot(page, name) {
  if (!SHOTS_DIR) return;
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS_DIR, name) });
}

async function autoplayUntil(page, stopPredicate, { maxSteps = 180 } = {}) {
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

function rectsOverlap(a, b, tol = 1) {
  const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return ox > tol && oy > tol;
}

export async function issue35UxPolishE2e(browser) {
  // =========================================================================
  // 1. Desktop 1280x800 & 1440x900 (EN/ZH/RU):
  //    Pre-OT6 Pit-Stop (+ Skip /retro), Lena 5/5 replacement slots,
  //    Daily Duel hands, and proportional stack blocks min-height + scroll.
  // =========================================================================
  for (const vp of [
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    for (const lang of ['en', 'zh', 'ru']) {
      // 1a. Pre-OT6 Pit-Stop & Lena 5/5 guardrail replacement
      const { ctx, page, pageErrors } = await openModePage(browser, {
        url: `${BASE_URL}/?mode=run&seed=42&lang=${lang}&fast=1`,
        viewport: vp,
      });
      try {
        await page.waitForSelector('#run-map-panel:not([hidden])');
        await page.click('#run-fork-grid [data-ga-action="choose_node_0"]');
        await page.waitForFunction(() => window.__GA__.state().run?.phase === 'stage');

        // Inject realistic Pre-OT6 Pit-Stop state (Day 10 / OT5 closing -> OT6 next, 4/4 equipped guardrails)
        await page.evaluate(() => {
          const st = window.__GA__.state();
          st.run.day = 10;
          st.run.isOvertime = true;
          st.run.overtimeDay = 5;
          st.run.overtimeCleared = 4;
          st.run.phase = 'stage';
          st.shelf.retroChips = ['subagent_pool', 'deep_modules', 'async_senior', 'quick_clear'];
          st.mission.retroWindow = true;
          st.mission.preOt6Rebuild = true;
          st.mission.retroCleared = false;
          st.mission.retroChoices = ['tdd_seams', 'double_review', 'blitz_grill'];
          window.__GA__.restore(st);
        });
        await page.waitForSelector('#retro-pitstop-banner:not([hidden])');
        await page.waitForSelector('#retro-skip-bar:not([hidden]) .retro-skip-btn');

        const pitGeom = await page.evaluate(() => {
          const content = document.querySelector('.desk-content').getBoundingClientRect();
          const insp = document.querySelector('#inspector-anchor').getBoundingClientRect();
          const skipBtn = document.querySelector('#retro-skip-bar .retro-skip-btn').getBoundingClientRect();
          const cards = [...document.querySelectorAll('#hand-cards .playing-card')].map((c) => c.getBoundingClientRect());
          const maxCardBottom = Math.max(...cards.map((r) => r.bottom));
          return {
            contentBottom: content.bottom,
            inspTop: insp.top,
            maxCardBottom,
            skipBottom: skipBtn.bottom,
            skipHeight: skipBtn.height,
            cardCount: cards.length,
          };
        });
        assert.ok(pitGeom.cardCount >= 2, `Pit-Stop ${vp.width} ${lang}: expected >=2 retro cards`);
        assert.ok(
          pitGeom.maxCardBottom <= Math.min(pitGeom.contentBottom, pitGeom.inspTop) + 2,
          `Pit-Stop ${vp.width} ${lang}: retro cards clipped behind inspector (cardBottom=${pitGeom.maxCardBottom.toFixed(1)}, limit=${Math.min(pitGeom.contentBottom, pitGeom.inspTop).toFixed(1)})`,
        );
        assert.ok(
          pitGeom.skipBottom <= Math.min(pitGeom.contentBottom, pitGeom.inspTop) + 2 && pitGeom.skipHeight >= 26,
          `Pit-Stop ${vp.width} ${lang}: Skip /retro clipped (skipBottom=${pitGeom.skipBottom.toFixed(1)}, limit=${Math.min(pitGeom.contentBottom, pitGeom.inspTop).toFixed(1)})`,
        );
        if (vp.width === 1280 && lang === 'ru') {
          await maybeShot(page, 'issue35-1280-ru-pitstop.png');
        }

        // Lena 5/5 guardrail replacement slots with cursed banner active
        await page.evaluate(() => {
          const st = window.__GA__.state();
          st.run.day = 4;
          st.run.isOvertime = false;
          st.run.overtimeDay = 0;
          st.persona = { ...st.persona, id: 'lena', retroSlots: 5, retroOptions: 3 };
          st.shelf.retroChips = ['subagent_pool', 'deep_modules', 'async_senior', 'quick_clear', 'yolo_deploy'];
          st.mission.retroWindow = true;
          st.mission.preOt6Rebuild = false;
          st.mission.retroCleared = false;
          st.mission.retroChoices = ['tdd_seams', 'double_review', 'blitz_grill'];
          window.__GA__.restore(st);
        });
        await page.waitForSelector('#hand-cards .playing-card');
        await page.click('#hand-cards .playing-card');
        await page.mouse.move(4, 4);
        await page.waitForSelector('#shelf-space.is-replace-picking');
        await page.waitForSelector('#shelf-chips [data-replace-slot="4"]');

        const lenaGeom = await page.evaluate(() => {
          const chipsRow = document.querySelector('#shelf-chips-bar .shelf-chips-row').getBoundingClientRect();
          const cursed = document.getElementById('retro-cursed-banner');
          const cursedRect = cursed && !cursed.hidden ? cursed.getBoundingClientRect() : null;
          const insp = document.getElementById('inspector-anchor').getBoundingClientRect();
          const slots = [0, 1, 2, 3, 4].map((i) => {
            const el = document.querySelector(`#shelf-chips [data-replace-slot="${i}"]`);
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return {
              i,
              top: r.top,
              bottom: r.bottom,
              left: r.left,
              right: r.right,
              height: r.height,
              hitDesc: hit ? `${hit.tagName}#${hit.id}.${hit.className}` : 'null',
              hitExact: Boolean(hit && (hit === el || el.contains(hit))),
            };
          });
          return { chipsRow, cursedRect, inspTop: insp.top, slots };
        });

        for (const sl of lenaGeom.slots) {
          assert.ok(sl.height >= 18, `Lena 5/5 ${vp.width} ${lang}: slot ${sl.i} collapsed (h=${sl.height})`);
          assert.ok(
            sl.bottom <= lenaGeom.chipsRow.bottom + 2 && sl.bottom <= lenaGeom.inspTop + 1,
            `Lena 5/5 ${vp.width} ${lang}: slot ${sl.i} clipped (bottom=${sl.bottom.toFixed(1)}, rowBottom=${lenaGeom.chipsRow.bottom.toFixed(1)})`,
          );
          if (lenaGeom.cursedRect) {
            assert.equal(
              rectsOverlap(sl, lenaGeom.cursedRect, 1),
              false,
              `Lena 5/5 ${vp.width} ${lang}: slot ${sl.i} overlapped .retro-cursed-banner`,
            );
          }
          assert.equal(sl.hitExact, true, `Lena 5/5 ${vp.width} ${lang}: slot ${sl.i} must be clickable (hit=${sl.hitDesc}, rect=${JSON.stringify({ t: Math.round(sl.top), b: Math.round(sl.bottom), l: Math.round(sl.left), r: Math.round(sl.right) })})`);
        }
        if (vp.width === 1280 && lang === 'ru') {
          await maybeShot(page, 'issue35-1280-ru-lena-5-of-5.png');
        }
        assert.deepEqual(pageErrors, []);
      } finally {
        await ctx.close();
      }
    }
  }

  // 1b. Daily Duel hands at 1280x800 & 1440x900 (EN/ZH/RU)
  let duelToken;
  {
    const { ctx, page } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=daily&date=2026-06-15&lang=en&fast=1`,
      viewport: { width: 1280, height: 800 },
    });
    try {
      const fin = await autoplayUntil(page, ({ status }) => status !== 'playing', { maxSteps: 90 });
      duelToken = encodeDuelPayload(fin.state);
    } finally {
      await ctx.close();
    }
  }
  assert.ok(duelToken && duelToken.length > 6, 'Expected valid Daily duel token');

  for (const vp of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
    for (const lang of ['en', 'zh', 'ru']) {
      const { ctx, page, pageErrors } = await openModePage(browser, {
        url: `${BASE_URL}/?challenge=${encodeURIComponent(duelToken)}&lang=${lang}&fast=1`,
        viewport: vp,
      });
      try {
        await page.waitForSelector('#duel-challenge-banner:not([hidden])');
        await page.waitForSelector('#hand-cards .playing-card');
        const geom = await page.evaluate(() => {
          const content = document.querySelector('.desk-content').getBoundingClientRect();
          const insp = document.getElementById('inspector-anchor').getBoundingClientRect();
          const cards = [...document.querySelectorAll('#hand-cards .playing-card')].map((c) => c.getBoundingClientRect());
          return {
            contentBottom: content.bottom,
            inspTop: insp.top,
            maxCardBottom: Math.max(...cards.map((r) => r.bottom)),
            docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        assert.ok(
          geom.maxCardBottom <= Math.min(geom.contentBottom, geom.inspTop) + 2,
          `Daily Duel ${vp.width} ${lang}: hand clipped behind inspector (${geom.maxCardBottom.toFixed(1)} > ${Math.min(geom.contentBottom, geom.inspTop).toFixed(1)})`,
        );
        assert.ok(geom.docOverflowX <= 1, `Daily Duel ${vp.width} ${lang}: horizontal overflow ${geom.docOverflowX}`);
        assert.deepEqual(pageErrors, []);
      } finally {
        await ctx.close();
      }
    }
  }

  // 1c. Proportional stack blocks readable min-height + clean scroll at 1024x768 & 1280x800
  for (const vp of [{ width: 1024, height: 768 }, { width: 1280, height: 800 }]) {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=daily&date=2026-06-15&lang=ru&fast=1`,
      viewport: vp,
    });
    try {
      await page.waitForSelector('#hand-cards .playing-card');
      await page.evaluate(() => {
        const st = window.__GA__.state();
        st.stack = Array.from({ length: 8 }, (_, i) => ({
          id: `blk-${i}`,
          label: `Context block #${i + 1}`,
          tokensK: 14,
          kind: 'skill',
        }));
        st.contextK = 112;
        window.__GA__.restore(st);
      });
      await page.waitForSelector('#stack-blocks .stack-block');
      const stackCheck = await page.evaluate(() => {
        const tube = document.getElementById('flask-tube');
        const blocks = [...document.querySelectorAll('#stack-blocks .stack-block')];
        const minH = Math.min(...blocks.map((b) => b.getBoundingClientRect().height));
        const tubeCs = getComputedStyle(tube);
        const laserZ = Number(getComputedStyle(document.getElementById('flask-laser-smart')).zIndex) || 0;
        const blocksZ = Number(getComputedStyle(document.getElementById('stack-blocks')).zIndex) || 0;
        return {
          count: blocks.length,
          minH,
          overflowY: tubeCs.overflowY,
          laserBehindBlocks: laserZ < blocksZ,
        };
      });
      assert.equal(stackCheck.count, 8);
      assert.ok(stackCheck.minH >= 19.5, `Stack blocks ${vp.width}: crushed to ${stackCheck.minH.toFixed(1)}px (expected >=20px)`);
      assert.ok(stackCheck.overflowY === 'auto' || stackCheck.overflowY === 'scroll', `Flask tube must scroll cleanly (overflowY=${stackCheck.overflowY})`);
      assert.equal(stackCheck.laserBehindBlocks, true, '100k laser line must render behind stack block text');
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // =========================================================================
  // 2. Desktop #overtime-modal symmetric 2x2 tally, untruncated #modes-modal,
  //    4-step Tour zero overlap, and #more-drawer #card-info zero obscuring.
  // =========================================================================
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=ru&fast=1`,
      viewport: { width: 1280, height: 800 },
    });
    try {
      await autoplayUntil(page, ({ state }) => state.run?.phase === 'overtime_choice', { maxSteps: 180 });
      await page.waitForSelector('#overtime-modal:not([hidden])');
      const otCheck = await page.evaluate(() => {
        const modal = document.getElementById('overtime-modal');
        const items = [...document.querySelectorAll('#overtime-tally .tally-item')];
        const rows = new Set(items.map((el) => Math.round(el.getBoundingClientRect().top)));
        const seedPill = document.getElementById('overtime-seed-pill');
        return {
          tileCount: items.length,
          rowCount: rows.size,
          scrollOverflowY: modal.scrollHeight - modal.clientHeight,
          hasSeedInHeader: Boolean(seedPill && seedPill.textContent.trim().length > 0),
        };
      });
      assert.equal(otCheck.tileCount, 4, `#overtime-tally must have 4 symmetric tiles (got ${otCheck.tileCount})`);
      assert.equal(otCheck.rowCount, 2, `#overtime-tally must form a 2x2 grid (got ${otCheck.rowCount} rows)`);
      assert.equal(otCheck.hasSeedInHeader, true, 'Seed must be surfaced in #overtime-modal header');
      assert.ok(otCheck.scrollOverflowY <= 2, `#overtime-modal must fit 1280x800 without vertical scroll overflow (got ${otCheck.scrollOverflowY}px)`);
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // Untruncated #modes-modal descriptions across EN/ZH/RU
  for (const lang of ['en', 'zh', 'ru']) {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=campaign&lang=${lang}&fast=1`,
      viewport: { width: 1280, height: 800 },
    });
    try {
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-card');
      const modesCheck = await page.evaluate(() => {
        const vh = window.innerHeight;
        const descs = [...document.querySelectorAll('#modes-modal .mode-card p')].map((p) => {
          const cs = getComputedStyle(p);
          return {
            text: p.textContent.trim().slice(0, 40),
            lineClamp: cs.webkitLineClamp || cs.lineClamp || 'none',
            clipped: p.scrollHeight > p.clientHeight + 1,
          };
        });
        const btns = [...document.querySelectorAll('#modes-modal .mode-launch-btn')].map((b) => b.getBoundingClientRect().bottom);
        return { descs, maxBtnBottom: Math.max(...btns), vh };
      });
      assert.equal(modesCheck.descs.length, 4);
      for (const d of modesCheck.descs) {
        assert.equal(d.clipped, false, `#modes-modal ${lang}: description truncated ("${d.text}")`);
      }
      assert.ok(modesCheck.maxBtnBottom <= modesCheck.vh, `#modes-modal ${lang}: launch buttons must stay above fold at 1280x800`);
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // 4-step Spotlight Tour zero overlap (desktop 1280x800 & mobile 390x844) + #more-drawer #card-info
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=campaign&lang=ru&fast=1`,
      viewport: { width: 1280, height: 800 },
    });
    try {
      await page.click('#guide-btn');
      await page.waitForSelector('#guide:not([hidden]) #guide-tour-btn');
      await page.click('#guide-tour-btn');
      await page.waitForSelector('#tour-overlay:not([hidden])');
      for (let stepIdx = 0; stepIdx < 4; stepIdx += 1) {
        const tourGeom = await page.evaluate(() => {
          const spot = document.getElementById('tour-spotlight').getBoundingClientRect();
          const card = document.getElementById('tour-card').getBoundingClientRect();
          return { spot, card, vw: window.innerWidth, vh: window.innerHeight };
        });
        assert.equal(
          rectsOverlap(tourGeom.spot, tourGeom.card, 1),
          false,
          `Desktop Tour Step ${stepIdx + 1}: #tour-card overlapped #tour-spotlight`,
        );
        assert.ok(tourGeom.card.left >= 0 && tourGeom.card.right <= tourGeom.vw + 1 && tourGeom.card.top >= 0 && tourGeom.card.bottom <= tourGeom.vh + 1, `Desktop Tour Step ${stepIdx + 1}: #tour-card escaped viewport`);
        await page.click('#tour-next');
      }

      // Open #more-drawer on Stage 5 (many unlocked actions) and hover a drawer card
      await page.goto(`${BASE_URL}/?mode=campaign&stage=5&lang=ru&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.waitForSelector('#more-toggle-btn:not([hidden])');
      await page.click('#more-toggle-btn');
      await page.waitForSelector('#more-drawer:not([hidden]) .more-item-btn');
      await page.hover('#more-drawer .more-item-btn');
      await page.waitForSelector('#card-info:not([hidden])');
      const moreGeom = await page.evaluate(() => {
        const info = document.getElementById('card-info').getBoundingClientRect();
        const toggle = document.getElementById('more-toggle-btn').getBoundingClientRect();
        const handCards = [...document.querySelectorAll('#hand-cards .playing-card')].map((c) => c.getBoundingClientRect());
        return { info, toggle, handCards };
      });
      assert.equal(rectsOverlap(moreGeom.info, moreGeom.toggle, 1), false, '#card-info above #more-drawer must not obscure #more-toggle-btn');
      for (const hc of moreGeom.handCards) {
        assert.equal(rectsOverlap(moreGeom.info, hc, 1), false, '#card-info for #more-drawer must not obscure main #hand-cards');
      }
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // =========================================================================
  // 3. Mobile 390x844 & 360x740 (EN/ZH/RU):
  //    Sticky #modes-modal header, 360px #workshop header, #retro-salvage-bar
  //    active-sheet-only + 0px shelf overflow, #dilemma-banner ellipsis,
  //    #stack-thresh unclipped, dock clearance, Run map mobile Repo Health,
  //    Daily #news no "below", Daily #end Copy result above fold, empty Codex CTA,
  //    Dark Matt Phase 2 SUPER (mobile) & 0px overflow (1024x768 RU),
  //    mobile touch targets >=44px, concise 1-line .c-ru on mobile hand cards.
  // =========================================================================
  for (const vp of [
    { width: 390, height: 844 },
    { width: 360, height: 740 },
  ]) {
    // 3a. Landing returning pills >= 44px
    {
      const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true });
      await mountGameRoute(ctx, { gameDir: PUBLIC_DIR });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));
      await page.addInitScript(() => {
        localStorage.setItem('skill-grill-meta-v1', JSON.stringify({
          trophies: ['run_winner'],
          campaignRunCount: 1,
          clearedStages: [1, 2, 3],
        }));
      });
      try {
        await page.goto(`${BASE_URL}/index.html`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#returning-strip:not([hidden]) .returning-pill');
        const landingTouch = await page.evaluate(() => {
          const pills = [...document.querySelectorAll('#returning-strip .returning-pill')].map((a) => ({
            id: a.id,
            h: a.getBoundingClientRect().height,
          }));
          const langs = [...document.querySelectorAll('.lang-btn')].map((b) => ({
            lang: b.dataset.lang,
            h: b.getBoundingClientRect().height,
          }));
          return { pills, langs, overflowX: document.documentElement.scrollWidth - window.innerWidth };
        });
        assert.ok(landingTouch.overflowX <= 1, `Landing ${vp.width}: horizontal overflow ${landingTouch.overflowX}`);
        for (const p of landingTouch.pills) {
          assert.ok(p.h >= 44, `Landing ${vp.width}: #${p.id} height ${p.h}px < 44px`);
        }
        for (const l of landingTouch.langs) {
          assert.ok(l.h >= 44, `Landing ${vp.width}: lang ${l.lang} height ${l.h}px < 44px`);
        }
        assert.deepEqual(pageErrors, []);
      } finally {
        await ctx.close();
      }
    }

    for (const lang of ['en', 'zh', 'ru']) {
      // 3b. Mobile #modes-modal sticky header/Close + >=44px buttons/tabs + empty #codex-modal CTA + #news-details-cue >=44px + 360px #workshop header
      const { ctx, page, pageErrors } = await openModePage(browser, {
        url: `${BASE_URL}/?mode=campaign&lang=${lang}&fast=1`,
        viewport: vp,
        contextOptions: { isMobile: true, hasTouch: true },
      });
      try {
        await page.waitForSelector('#hand-cards .playing-card');

        // #news-details-cue >= 44px when visible
        const cueCheck = await page.evaluate(() => {
          const el = document.getElementById('news-details-cue');
          if (!el || getComputedStyle(el).display === 'none') return null;
          return el.getBoundingClientRect().height;
        });
        if (cueCheck !== null) {
          assert.ok(cueCheck >= 44, `Mobile ${vp.width} ${lang}: #news-details-cue height ${cueCheck}px < 44px`);
        }

        // #workshop header at 360x740 (1-tap workshop card opens dialog#workshop directly)
        if (vp.width === 360) {
          const grillCard = page.locator('#hand-cards .playing-card[data-ga-action="grill-me"], #hand-cards .playing-card[data-ga-action="grill"]').first();
          if (await grillCard.count()) {
            await grillCard.tap();
            await page.waitForSelector('dialog#workshop[open]');
            const wsCheck = await page.evaluate(() => {
              const title = document.getElementById('workshop-title');
              const r = title.getBoundingClientRect();
              const cs = getComputedStyle(title);
              const lh = parseFloat(cs.lineHeight) || 18;
              return {
                text: title.textContent.trim(),
                height: r.height,
                width: r.width,
                approxLines: Math.round(r.height / lh),
                overflowX: title.scrollWidth - title.clientWidth,
              };
            });
            assert.ok(wsCheck.approxLines <= 3, `360x740 ${lang} #workshop header broke into ${wsCheck.approxLines} lines ("${wsCheck.text}", w=${wsCheck.width.toFixed(0)}px)`);
            assert.ok(wsCheck.overflowX <= 1, `360x740 ${lang} #workshop title clipped (${wsCheck.overflowX}px)`);
            if (lang === 'ru') await maybeShot(page, 'issue35-360-ru-workshop.png');
            await page.click('#workshop-cancel');
            await page.waitForSelector('dialog#workshop[open]', { state: 'detached' });
          }
        }

        // Sticky #modes-modal header & Close button + >=44px touch targets
        await page.locator('#modes-btn').tap();
        await page.waitForSelector('#modes-modal:not([hidden]) .mode-launch-btn');
        const modesMob = await page.evaluate(() => {
          const modal = document.getElementById('modes-modal');
          const launchHeights = [...modal.querySelectorAll('.mode-launch-btn')].map((b) => b.getBoundingClientRect().height);
          const tabHeights = [...modal.querySelectorAll('.modes-detail-tab')].map((b) => b.getBoundingClientRect().height);
          modal.scrollTop = 650;
          const head = modal.querySelector('.guide-header').getBoundingClientRect();
          const close = document.getElementById('modes-close').getBoundingClientRect();
          const hit = document.elementFromPoint(close.left + close.width / 2, close.top + close.height / 2);
          return {
            minLaunchH: Math.min(...launchHeights),
            minTabH: Math.min(...tabHeights),
            headTop: head.top,
            closeTop: close.top,
            closeBottom: close.bottom,
            closeH: close.height,
            closeHit: Boolean(hit && (hit.id === 'modes-close' || document.getElementById('modes-close').contains(hit))),
            vh: window.innerHeight,
          };
        });
        assert.ok(modesMob.minLaunchH >= 44, `Mobile ${vp.width} ${lang}: Modes launch btn ${modesMob.minLaunchH}px < 44px`);
        assert.ok(modesMob.minTabH >= 44, `Mobile ${vp.width} ${lang}: Modes detail tab ${modesMob.minTabH}px < 44px`);
        assert.ok(modesMob.closeTop >= 0 && modesMob.closeBottom <= modesMob.vh && modesMob.closeH >= 44, `Mobile ${vp.width} ${lang}: #modes-close scrolled off-screen (top=${modesMob.closeTop}, h=${modesMob.closeH})`);
        assert.equal(modesMob.closeHit, true, `Mobile ${vp.width} ${lang}: sticky #modes-close must be clickable after scrolling`);
        if (vp.width === 360 && lang === 'ru') await maybeShot(page, 'issue35-360-ru-modes-sticky.png');
        await page.locator('#modes-close').tap();
        await page.waitForSelector('#modes-modal', { state: 'hidden' });

        // Empty #codex-modal CTA clears footer cleanly + Codex tabs >=44px
        await page.locator('#pause').tap();
        await page.waitForSelector('#menu:not([hidden])');
        await page.locator('#menu-codex').tap();
        await page.waitForSelector('#codex-modal:not([hidden])');
        await page.fill('#codex-search', 'zzznomatch999');
        await page.waitForSelector('#codex-modal .codex-empty button');
        const codexMob = await page.evaluate(() => {
          const modal = document.getElementById('codex-modal');
          const scroll = document.getElementById('codex-scroll').getBoundingClientRect();
          const cta = modal.querySelector('.codex-empty button');
          const ctaRect = cta.getBoundingClientRect();
          const footer = modal.querySelector('.codex-footer').getBoundingClientRect();
          const tabs = [...modal.querySelectorAll('.codex-tab-btn')].map((b) => b.getBoundingClientRect().height);
          const hit = document.elementFromPoint(ctaRect.left + ctaRect.width / 2, ctaRect.top + ctaRect.height / 2);
          return {
            ctaBottom: ctaRect.bottom,
            ctaH: ctaRect.height,
            footerTop: footer.top,
            scrollBottom: scroll.bottom,
            minTabH: Math.min(...tabs),
            ctaHit: Boolean(hit && (hit === cta || cta.contains(hit))),
          };
        });
        assert.ok(codexMob.minTabH >= 44, `Mobile ${vp.width} ${lang}: Codex tab ${codexMob.minTabH}px < 44px`);
        assert.ok(codexMob.ctaH >= 44, `Mobile ${vp.width} ${lang}: Codex empty CTA height ${codexMob.ctaH}px < 44px`);
        assert.ok(codexMob.ctaBottom <= codexMob.footerTop + 1 && codexMob.ctaBottom <= codexMob.scrollBottom + 1, `Mobile ${vp.width} ${lang}: Codex empty CTA clipped behind footer (ctaBottom=${codexMob.ctaBottom.toFixed(1)}, footerTop=${codexMob.footerTop.toFixed(1)})`);
        assert.equal(codexMob.ctaHit, true, `Mobile ${vp.width} ${lang}: Codex empty CTA must be hit-testable`);
        if (vp.width === 360 && lang === 'ru') await maybeShot(page, 'issue35-360-ru-codex-empty.png');
        assert.deepEqual(pageErrors, []);
      } finally {
        await ctx.close();
      }

      // 3c. Mobile Free Run map (Repo Health above route cards + header buttons >=44px) + Pre-OT6 Pit-Stop (#retro-salvage-bar sheet only + 0px shelf overflow) + #stack-thresh + #dilemma-banner + mobile hand .c-ru + dock clearance
      {
        const { ctx, page, pageErrors } = await openModePage(browser, {
          url: `${BASE_URL}/?mode=run&seed=42&lang=${lang}&fast=1`,
          viewport: vp,
          contextOptions: { isMobile: true, hasTouch: true },
        });
        try {
          await page.waitForSelector('#run-map-panel:not([hidden]) #run-map-mobile-health');
          const runMapMob = await page.evaluate(() => {
            const hp = document.getElementById('run-map-mobile-health').getBoundingClientRect();
            const fork = document.getElementById('run-fork-grid').getBoundingClientRect();
            const headBtns = [...document.querySelectorAll('#stage.in-run-map #mast .tool-btn, #stage.in-run-map #mast .issue-tag')]
              .filter((b) => !b.hidden && getComputedStyle(b).display !== 'none')
              .map((b) => ({ id: b.id, h: b.getBoundingClientRect().height }));
            return {
              hpHeight: hp.height,
              hpBottom: hp.bottom,
              forkTop: fork.top,
              headBtns,
              overflowX: document.documentElement.scrollWidth - window.innerWidth,
            };
          });
          assert.ok(runMapMob.hpHeight >= 36, `Mobile Run Map ${vp.width} ${lang}: compact Repo Health must be visible`);
          assert.ok(runMapMob.hpBottom <= runMapMob.forkTop + 2, `Mobile Run Map ${vp.width} ${lang}: Repo Health must sit above route cards (hpBottom=${runMapMob.hpBottom}, forkTop=${runMapMob.forkTop})`);
          for (const hb of runMapMob.headBtns) {
            assert.ok(hb.h >= 44, `Mobile Run Map ${vp.width} ${lang}: header button #${hb.id} height ${hb.h}px < 44px`);
          }
          assert.ok(runMapMob.overflowX <= 1, `Mobile Run Map ${vp.width} ${lang}: horizontal overflow ${runMapMob.overflowX}`);
          if (vp.width === 390 && lang === 'ru') await maybeShot(page, 'issue35-390-ru-run-map.png');

          // Enter Day 1 stage -> check .c-ru on mobile hand cards, #stack-thresh unclipped, #dilemma-banner ellipsis, Denis hack pocket + dock clearance
          await page.locator('#run-fork-grid [data-ga-action="choose_node_0"]').tap();
          await page.waitForSelector('#hand-cards .playing-card');
          await page.evaluate(() => {
            const st = window.__GA__.state();
            st.contextK = 108;
            st.persona = { id: 'denis' };
            window.__GA__.restore(st);
          });
          await page.waitForTimeout(80);
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await page.waitForTimeout(80);

          const tableMob = await page.evaluate(() => {
            const botWorld = document.getElementById('bot-world').getBoundingClientRect();
            const thresh = document.getElementById('stack-thresh');
            const threshR = thresh.getBoundingClientRect();
            const dilemma = document.getElementById('dilemma-banner');
            const dilemmaOk = !dilemma || dilemma.hidden
              ? true
              : (dilemma.scrollWidth <= dilemma.clientWidth + 1);
            const verbs = [...document.querySelectorAll('#hand-cards .playing-card .c-ru')].map((el) => {
              const cs = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              return { display: cs.display, text: el.textContent.trim(), h: r.height };
            });
            const dock = document.getElementById('mobile-confirm-dock');
            const dockR = dock && !dock.hidden ? dock.getBoundingClientRect() : null;
            const objectsR = document.getElementById('objects').getBoundingClientRect();
            const denis = document.getElementById('denis-hack-pocket');
            const denisR = denis && !denis.hidden ? denis.getBoundingClientRect() : null;
            return {
              threshClipped: threshR.right > botWorld.right + 1 || threshR.left < botWorld.left - 1 || thresh.scrollWidth > thresh.clientWidth + 1,
              dilemmaOk,
              verbs,
              dockTop: dockR ? dockR.top : window.innerHeight,
              objectsBottom: objectsR.bottom,
              denisBottom: denisR ? denisR.bottom : 0,
              overflowX: document.documentElement.scrollWidth - window.innerWidth,
            };
          });
          assert.equal(tableMob.threshClipped, false, `Mobile Table ${vp.width} ${lang}: #stack-thresh clipped inside 92px column`);
          assert.equal(tableMob.dilemmaOk, true, `Mobile Table ${vp.width} ${lang}: #dilemma-banner clipped mid-word (scrollWidth > clientWidth)`);
          assert.ok(tableMob.verbs.length >= 2, `Mobile Table ${vp.width} ${lang}: expected hand card .c-ru verbs`);
          for (const v of tableMob.verbs) {
            assert.notEqual(v.display, 'none', `Mobile Table ${vp.width} ${lang}: .c-ru must be visible on mobile hand cards`);
            assert.ok(v.text.length > 0 && v.h <= 24, `Mobile Table ${vp.width} ${lang}: .c-ru must be concise 1-line verb (h=${v.h})`);
          }
          assert.ok(tableMob.objectsBottom <= tableMob.dockTop + 2, `Mobile Table ${vp.width} ${lang}: hand cards overlapped by mobile dock (objectsBottom=${tableMob.objectsBottom.toFixed(1)}, dockTop=${tableMob.dockTop.toFixed(1)})`);
          if (tableMob.denisBottom > 0) {
            assert.ok(tableMob.denisBottom <= tableMob.dockTop + 2, `Mobile Table ${vp.width} ${lang}: Denis hack pocket overlapped by mobile dock (${tableMob.denisBottom.toFixed(1)} > ${tableMob.dockTop.toFixed(1)})`);
          }
          assert.ok(tableMob.overflowX <= 1, `Mobile Table ${vp.width} ${lang}: horizontal overflow ${tableMob.overflowX}`);

          // Pre-OT6 Pit-Stop on mobile: expand Repo Files -> zero duplicate #retro-salvage-bar & zero horizontal shelf overflow
          await page.evaluate(() => {
            const st = window.__GA__.state();
            st.run.day = 10;
            st.run.isOvertime = true;
            st.run.overtimeDay = 5;
            st.shelf.retroChips = ['subagent_pool', 'deep_modules', 'async_senior', 'quick_clear'];
            st.mission.retroWindow = true;
            st.mission.preOt6Rebuild = true;
            st.mission.retroCleared = false;
            st.mission.retroChoices = ['tdd_seams', 'double_review', 'blitz_grill'];
            window.__GA__.restore(st);
          });
          await page.waitForSelector('#mobile-shelf-toggle');
          await page.locator('#mobile-shelf-toggle').tap();
          await page.waitForTimeout(80);
          const pitMob = await page.evaluate(() => {
            const rsb = document.getElementById('retro-salvage-bar');
            const rsbVisible = Boolean(rsb && !rsb.hidden && getComputedStyle(rsb).display !== 'none');
            const shelf = document.getElementById('shelf-space');
            const chips = document.getElementById('shelf-chips');
            return {
              rsbVisible,
              shelfOverflowX: shelf.scrollWidth - shelf.clientWidth,
              chipsOverflowX: chips.scrollWidth - chips.clientWidth,
              docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
            };
          });
          assert.equal(pitMob.rsbVisible, false, `Mobile Pit-Stop ${vp.width} ${lang}: #retro-salvage-bar must NOT render inside expanded shelf`);
          assert.ok(pitMob.shelfOverflowX <= 1 && pitMob.chipsOverflowX <= 1 && pitMob.docOverflowX <= 1, `Mobile Pit-Stop ${vp.width} ${lang}: horizontal shelf overflow (shelf=${pitMob.shelfOverflowX}, chips=${pitMob.chipsOverflowX}, doc=${pitMob.docOverflowX})`);
          if (vp.width === 390 && lang === 'ru') await maybeShot(page, 'issue35-390-ru-pitstop-shelf.png');
          assert.deepEqual(pageErrors, []);
        } finally {
          await ctx.close();
        }
      }

      // 3d. Mobile Daily #news spatial wording + Daily #end Copy result above fold
      {
        const { ctx, page, pageErrors } = await openModePage(browser, {
          url: `${BASE_URL}/?mode=daily&date=2026-06-15&lang=${lang}&fast=1`,
          viewport: vp,
          contextOptions: { isMobile: true, hasTouch: true },
        });
        try {
          await page.waitForSelector('#hand-cards .playing-card');
          const newsText = await page.evaluate(() => document.getElementById('news-consequence')?.textContent || '');
          assert.equal(/\bbelow\b|ниже|下方/i.test(newsText), false, `Mobile Daily ${vp.width} ${lang}: #news must not contain wrong "below" spatial wording ("${newsText}")`);

          await autoplayUntil(page, ({ status }) => status !== 'playing', { maxSteps: 90 });
          await page.waitForSelector('#end:not([hidden])');
          const endMob = await page.evaluate(() => {
            const copy = document.getElementById('daily-share-copy-btn');
            const viralBtns = document.querySelector('#end-viral-bar .end-viral-btns');
            const copyR = copy.getBoundingClientRect();
            const hit = document.elementFromPoint(copyR.left + copyR.width / 2, copyR.top + copyR.height / 2);
            return {
              inViralRow: Boolean(viralBtns && viralBtns.contains(copy)),
              copyTop: copyR.top,
              copyBottom: copyR.bottom,
              copyH: copyR.height,
              copyHit: Boolean(hit && (hit === copy || copy.contains(hit))),
              vh: window.innerHeight,
            };
          });
          assert.equal(endMob.inViralRow, true, `Mobile Daily #end ${vp.width} ${lang}: Copy result must be in top share row alongside PNG/Duel`);
          assert.ok(endMob.copyH >= 44, `Mobile Daily #end ${vp.width} ${lang}: Copy result height ${endMob.copyH}px < 44px`);
          assert.ok(endMob.copyBottom <= endMob.vh, `Mobile Daily #end ${vp.width} ${lang}: Copy result fell below fold (bottom=${endMob.copyBottom.toFixed(1)}, vh=${endMob.vh})`);
          assert.equal(endMob.copyHit, true, `Mobile Daily #end ${vp.width} ${lang}: Copy result must be clickable above fold`);
          if (vp.width === 360 && lang === 'ru') await maybeShot(page, 'issue35-360-ru-daily-end.png');
          assert.deepEqual(pageErrors, []);
        } finally {
          await ctx.close();
        }
      }
    }
  }

  // =========================================================================
  // 4. Dark Matt Phase 2:
  //    - Desktop 1024x768 (EN/ZH/RU): 0px vertical & horizontal overflow
  //    - Mobile 360x740 & 390x844 (EN/ZH/RU): SUPER cleanly accessible
  // =========================================================================
  for (const [vp, isMob] of [
    [{ width: 1024, height: 768 }, false],
    [{ width: 390, height: 844 }, true],
    [{ width: 360, height: 740 }, true],
  ]) {
    for (const lang of ['en', 'zh', 'ru']) {
      const { ctx, page, pageErrors } = await openModePage(browser, {
        url: `${BASE_URL}/?mode=boss&seed=55&lang=${lang}&fast=1`,
        viewport: vp,
        contextOptions: isMob ? { isMobile: true, hasTouch: true } : {},
      });
      try {
        await page.waitForSelector('#boss-arena:not([hidden])');
        // Force Dark Matt Phase 2 with SUPER charged (100%)
        await page.evaluate(() => {
          const st = window.__GA__.state();
          st.boss.phase = 2;
          st.boss.bossHp = Math.min(st.boss.bossHp, Math.floor(st.boss.bossMaxHp * 0.45));
          st.boss.superCharge = 100;
          st.boss.combo = 3;
          window.__GA__.restore(st);
        });
        await page.waitForSelector('#boss-arena[data-boss-phase="2"] #boss-moves-grid .boss-move-btn.is-super');
        const bossGeom = await page.evaluate(() => {
          const sup = document.querySelector('#boss-moves-grid .boss-move-btn.is-super');
          const r = sup.getBoundingClientRect();
          return {
            vw: window.innerWidth,
            vh: window.innerHeight,
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
            overflowY: document.documentElement.scrollHeight - window.innerHeight,
            superBottom: r.bottom,
            superH: r.height,
          };
        });
        assert.ok(bossGeom.overflowX <= 1, `Boss P2 ${vp.width}x${vp.height} ${lang}: horizontal overflow ${bossGeom.overflowX}`);
        if (!isMob) {
          assert.ok(bossGeom.overflowY <= 1, `Boss P2 ${vp.width}x${vp.height} ${lang}: vertical overflow ${bossGeom.overflowY}px (expected 0px)`);
        } else {
          assert.ok(bossGeom.superH >= 44, `Boss P2 mobile ${vp.width}x${vp.height} ${lang}: SUPER height ${bossGeom.superH}px < 44px`);
          assert.ok(bossGeom.superBottom <= bossGeom.vh + 2, `Boss P2 mobile ${vp.width}x${vp.height} ${lang}: SUPER fell below fold (bottom=${bossGeom.superBottom.toFixed(1)}, vh=${bossGeom.vh})`);
          if (vp.width === 360 && lang === 'ru') await maybeShot(page, 'issue35-360-ru-boss-p2.png');
        }
        assert.deepEqual(pageErrors, []);
      } finally {
        await ctx.close();
      }
    }
  }

  // Mobile 390x844 Tour zero overlap
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=campaign&lang=ru&fast=1`,
      viewport: { width: 390, height: 844 },
      contextOptions: { isMobile: true, hasTouch: true },
    });
    try {
      await page.locator('#guide-btn').tap();
      await page.waitForSelector('#guide:not([hidden]) #guide-tour-btn');
      await page.locator('#guide-tour-btn').tap();
      await page.waitForSelector('#tour-overlay:not([hidden])');
      for (let stepIdx = 0; stepIdx < 4; stepIdx += 1) {
        const tg = await page.evaluate(() => ({
          spot: document.getElementById('tour-spotlight').getBoundingClientRect(),
          card: document.getElementById('tour-card').getBoundingClientRect(),
        }));
        assert.equal(rectsOverlap(tg.spot, tg.card, 1), false, `Mobile Tour Step ${stepIdx + 1}: #tour-card overlapped #tour-spotlight`);
        await page.locator('#tour-next').tap();
      }
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ issue35-ux-polish-e2e (1280/1440 Pit-Stop, Lena 5/5, Daily Duel, stack min-height, 2x2 Overtime, untruncated Modes, Tour & More drawer, 390/360 sticky Modes, 360 Workshop, Pit-Stop shelf, dilemma ellipsis, stack-thresh, dock clearance, mobile Run HP, Daily #news/#end, empty Codex, Dark Matt P2, >=44px touch targets & .c-ru across EN/ZH/RU)');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  withSuiteArtifacts('issue35-ux-polish', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      await issue35UxPolishE2e(browser);
    } finally {
      await browser.close();
    }
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
