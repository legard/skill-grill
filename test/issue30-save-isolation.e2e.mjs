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

function isoDaysAgo(daysAgo) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function stepFirstNonBoundary(page) {
  return page.evaluate(() => {
    const legal = window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a.id));
    const act = legal.find((id) => id !== 'clear' && id !== 'compact' && id !== 'handoff') || legal[0];
    return window.__GA__.step(act);
  });
}

export async function issue30SaveIsolationE2e(browser) {
  // 1. All 5 unconfirmed save-overwrite guards:
  //    (1a) Modes replay-same-project, (1b) pre-opened Modes + #end #restart in stale tab,
  //    (1c) #end-guest-own-daily-btn, (1d) #end-boss-btn, (1e) post-midnight resumable Daily
  {
    const { ctx, page: tabA } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    tabA.on('pageerror', (e) => errors.push(e.message));
    try {
      // 1a. Replay same project in Modes MUST confirm before wiping campaign progress
      await tabA.goto(`${BASE_URL}/play/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await tabA.evaluate(() => {
        const meta = JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}');
        meta.campaignRunCount = 1;
        meta.bossUnlocked = true;
        localStorage.setItem('skill-grill-meta-v1', JSON.stringify(meta));
      });
      await tabA.reload({ waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await tabA.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
      await tabA.waitForFunction(() => window.__GA__.state().turn === 1);
      const campBeforeReplay = await tabA.evaluate(() => localStorage.getItem('skill-grill-campaign-v3'));

      await tabA.click('#modes-btn');
      await tabA.waitForSelector('#modes-modal:not([hidden]) [data-mode-action="replay-same-project"]');
      await tabA.click('#modes-modal [data-mode-action="replay-same-project"]');
      await tabA.waitForSelector('#confirm-modal:not([hidden])');
      assert.equal(
        await tabA.evaluate(() => localStorage.getItem('skill-grill-campaign-v3')),
        campBeforeReplay,
        '1a: replay-same-project must NOT wipe campaign save before confirmation',
      );
      await tabA.click('#confirm-no');
      await tabA.waitForFunction(() => document.getElementById('confirm-modal')?.hidden === true);
      assert.equal(
        await tabA.evaluate(() => localStorage.getItem('skill-grill-campaign-v3')),
        campBeforeReplay,
        '1a: cancelling replay-same-project must keep campaign save intact',
      );

      // 1b-i. Pre-opened Modes in Tab A while Tab B starts a new Free Run -> Tab A clicking Play Run resumes Tab B's Run instead of overwriting
      const tabB = await ctx.newPage();
      tabB.on('pageerror', (e) => errors.push(e.message));
      await tabA.click('#modes-btn');
      await tabA.waitForSelector('#modes-modal:not([hidden]) [data-mode-action="start-run"]');

      await tabB.goto(`${BASE_URL}/play/?mode=run&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);
      await tabB.locator('#run-fork-grid .run-node-btn').first().click();
      await tabB.waitForFunction(() => window.__GA__.state().run?.phase === 'stage');
      await stepFirstNonBoundary(tabB);
      const tabBRunSave = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-run-v1')));
      assert.ok(tabBRunSave && tabBRunSave.state.turn >= 1);

      await tabA.click('#modes-modal .mode-run .mode-run-play-btn');
      await tabA.waitForFunction(() => window.__GA__.state().run?.active === true);
      const tabAResumed = await tabA.evaluate(() => ({
        seed: window.__GA__.state().seed,
        turn: window.__GA__.state().turn,
        phase: window.__GA__.state().run?.phase,
        savedSession: JSON.parse(localStorage.getItem('skill-grill-run-v1') || '{}').sessionId,
      }));
      assert.equal(tabAResumed.seed, tabBRunSave.state.seed, '1b: pre-opened Modes Play Run must resume Tab B run seed');
      assert.equal(tabAResumed.turn, tabBRunSave.state.turn, '1b: pre-opened Modes Play Run must preserve Tab B turn');
      assert.equal(tabAResumed.savedSession, tabBRunSave.sessionId, '1b: pre-opened Modes Play Run must NOT overwrite Tab B sessionId');

      // 1b-ii. Tab A finishes Run (#end), Tab B starts a brand new Run -> Tab A clicking #restart MUST ask confirmation!
      await tabA.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.run.phase = 'finished';
        s.run.bossDefeated = true;
        s.run.victoryLocked = true;
        s.stagesCleared = 5;
        s.totalStages = 5;
        window.__GA__.restore(s);
        localStorage.removeItem('skill-grill-run-v1');
      });
      await tabA.waitForSelector('#end:not([hidden])');
      await tabB.goto(`${BASE_URL}/play/?mode=run&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);
      await tabB.locator('#run-fork-grid .run-node-btn').first().click();
      await tabB.waitForFunction(() => window.__GA__.state().run?.phase === 'stage');
      const freshTabBRun = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-run-v1')));

      await tabA.click('#restart');
      await tabA.waitForSelector('#confirm-modal:not([hidden])');
      assert.equal(
        await tabA.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-run-v1')).sessionId),
        freshTabBRun.sessionId,
        '1b: #restart from #end must NOT overwrite Tab B fresh Run before confirming',
      );
      await tabA.click('#confirm-no');
      await tabA.waitForFunction(() => document.getElementById('confirm-modal')?.hidden === true);

      // 1c. Guest Daily duel #end -> #end-guest-own-daily-btn MUST resume existing today's personal Daily instead of resetting it
      await tabB.goto(`${BASE_URL}/play/?mode=daily&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);
      await stepFirstNonBoundary(tabB);
      const ownDailyBefore = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-daily-v1')));
      assert.ok(ownDailyBefore && ownDailyBefore.state.turn >= 1);

      const duelPayload = encodeDuelPayload({
        mode: 'daily', date: isoDaysAgo(1), dayNumber: 100, modifierId: 'strict_review', score: 420, rank: 'A', hp: 90,
      });
      await tabA.goto(`${BASE_URL}/play/?challenge=${duelPayload}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await tabA.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.stagesCleared = s.totalStages;
        window.__GA__.restore(s);
      });
      await tabA.waitForSelector('#end-guest-own-daily-btn', { timeout: 5000 });
      await tabA.click('#end-guest-own-daily-btn');
      await tabA.waitForFunction(() => window.__GA__.status() === 'playing' && window.__GA__.state().daily?.active === true);
      const ownDailyAfter = await tabA.evaluate(() => ({
        turn: window.__GA__.state().turn,
        sessionId: JSON.parse(localStorage.getItem('skill-grill-daily-v1') || '{}').sessionId,
      }));
      assert.equal(ownDailyAfter.turn, ownDailyBefore.state.turn, '1c: guest-to-own-Daily must resume existing personal Daily turn');
      assert.equal(ownDailyAfter.sessionId, ownDailyBefore.sessionId, '1c: guest-to-own-Daily must NOT overwrite existing personal Daily sessionId');

      // 1d. Ship Week victory #end-boss-btn MUST resume saved BOSS_SAVE_KEY instead of wiping it
      await tabB.goto(`${BASE_URL}/play/?mode=boss&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);
      await tabB.locator('#boss-moves-grid .boss-move-btn:not([disabled])').first().click();
      await tabB.waitForFunction(() => window.__GA__.state().turn >= 1);
      const savedBossBefore = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-boss-v1')));
      assert.ok(savedBossBefore && savedBossBefore.state.turn >= 1);

      await tabA.goto(`${BASE_URL}/play/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await tabA.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.stage = s.totalStages - 1;
        s.stagesCleared = s.totalStages;
        window.__GA__.restore(s);
      });
      await tabA.waitForSelector('#end-boss-btn:not([hidden])', { timeout: 5000 });
      await tabA.click('#end-boss-btn');
      await tabA.waitForSelector('#boss-arena:not([hidden])');
      const bossResumed = await tabA.evaluate(() => ({
        turn: window.__GA__.state().turn,
        seed: window.__GA__.state().seed,
        sessionId: JSON.parse(localStorage.getItem('skill-grill-boss-v1') || '{}').sessionId,
      }));
      assert.equal(bossResumed.turn, savedBossBefore.state.turn, '1d: #end-boss-btn must resume saved boss fight turn');
      assert.equal(bossResumed.seed, savedBossBefore.state.seed, '1d: #end-boss-btn must resume saved boss fight seed');
      assert.equal(bossResumed.sessionId, savedBossBefore.sessionId, '1d: #end-boss-btn must NOT overwrite BOSS_SAVE_KEY');

      // 1e. Past midnight: yesterday's unfinished startedAsLiveToday Daily in DAILY_SAVE_KEY while in Campaign -> Modes Play Daily MUST confirm
      const yesterday = isoDaysAgo(1);
      await tabA.goto(`${BASE_URL}/play/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await tabA.evaluate((yDate) => {
        const dailySave = JSON.parse(localStorage.getItem('skill-grill-daily-v1'));
        dailySave.dateStr = yDate;
        dailySave.startedAsLiveToday = true;
        dailySave.state.daily.dateStr = yDate;
        dailySave.state.daily.startedAsLiveToday = true;
        localStorage.setItem('skill-grill-daily-v1', JSON.stringify(dailySave));
      }, yesterday);

      await tabA.click('#modes-btn');
      await tabA.waitForSelector('#modes-modal:not([hidden]) .mode-daily .mode-launch-btn');
      await tabA.click('#modes-modal .mode-daily .mode-launch-btn');
      await tabA.waitForSelector('#confirm-modal:not([hidden])');
      const overnightAfterCancel = await tabA.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-daily-v1')));
      assert.equal(overnightAfterCancel.dateStr, yesterday, '1e: Play Daily past midnight must NOT wipe yesterday resumable Daily before confirmation');
      await tabA.click('#confirm-no');
      await tabA.waitForFunction(() => document.getElementById('confirm-modal')?.hidden === true);

      await tabB.close();
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 2. Stale-tab reload recovery after localStorage.clear() + global reset closing native <dialog> & clearing ?challenge=
  {
    const { ctx, page: tabA } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    tabA.on('pageerror', (e) => errors.push(e.message));
    try {
      await tabA.goto(`${BASE_URL}/play/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await tabA.evaluate(() => {
        localStorage.setItem('skill-grill-meta-v1', JSON.stringify({ trophies: ['zen_master'], clearedStages: [1, 2] }));
      });
      await tabA.reload({ waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await tabA.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
      await tabA.waitForFunction(() => window.__GA__.state().turn === 1);

      const tabB = await ctx.newPage();
      tabB.on('pageerror', (e) => errors.push(e.message));
      await tabB.goto(`${BASE_URL}/play/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);

      // Tab B clears storage -> Tab A becomes stale and shows #stale-session-reload-btn
      await tabB.evaluate(() => localStorage.clear());
      await tabA.waitForSelector('#stale-session-reload-btn', { timeout: 5000 });
      await tabA.click('#stale-session-reload-btn');
      await tabA.waitForFunction(() => document.getElementById('stale-session-reload-btn') === null);

      // Next move in Tab A MUST persist cleanly (not stuck in stale state) and NOT resurrect cleared trophies
      await tabA.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
      await tabA.waitForFunction(() => window.__GA__.state().turn === 1);
      const recovered = await tabA.evaluate(() => ({
        staleBtn: Boolean(document.getElementById('stale-session-reload-btn')),
        save: JSON.parse(localStorage.getItem('skill-grill-campaign-v3') || 'null'),
        meta: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'),
      }));
      assert.equal(recovered.staleBtn, false, '2: clicking Load latest after clear must exit stale state permanently');
      assert.ok(recovered.save && recovered.save.rev >= 2 && recovered.save.state.turn === 1, '2: subsequent turns after Load latest must persist');
      assert.deepEqual(recovered.meta.trophies || [], [], '2: Load latest must NOT resurrect cleared trophies');

      // Global reset in Tab B while Tab A has ?challenge= AND open native <dialog id="project-journal">
      await tabA.goto(`${BASE_URL}/play/?challenge=BAD_DUEL_LINK&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await tabA.click('#mission-brief-btn');
      await tabA.waitForSelector('#project-journal[open]', { timeout: 5000 });

      await tabB.goto(`${BASE_URL}/play/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);
      await tabB.click('#pause');
      await tabB.waitForSelector('#menu:not([hidden])');
      await tabB.click('#menu-reset-all');
      await tabB.click('#menu-reset-all');
      await tabA.waitForFunction(() => !document.getElementById('project-journal')?.open, null, { timeout: 5000 });

      const tabAAfterGlobalReset = await tabA.evaluate(() => ({
        journalOpen: Boolean(document.getElementById('project-journal')?.open),
        hasChallenge: new URL(location.href).searchParams.has('challenge'),
      }));
      assert.equal(tabAAfterGlobalReset.journalOpen, false, '2: global reset in Tab B must close open native <dialog> in Tab A');
      assert.equal(tabAAfterGlobalReset.hasChallenge, false, '2: global reset in Tab B must clear ?challenge= URL in Tab A');

      await tabB.close();
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 3. Partial QuotaExceededError on META_KEY (no falsely displayed trophy) + syntactically corrupt JSON in all 4 mode slots
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?mode=run&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const orig = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === 'skill-grill-meta-v1') {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
          }
          return orig.call(this, k, v);
        };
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
      const quotaRes = await page.evaluate(() => ({
        trophiesHidden: Boolean(document.getElementById('end-trophies-box')?.hidden),
        trophiesText: document.getElementById('end-trophies-box')?.textContent || '',
        toastVisible: !document.getElementById('mobile-toast')?.hidden,
      }));
      assert.equal(quotaRes.trophiesHidden, true, `3: META_KEY QuotaExceededError must NOT show falsely persisted trophy banner, got: ${quotaRes.trophiesText}`);
      assert.equal(quotaRes.toastVisible, true, '3: META_KEY QuotaExceededError must show storage warning toast');

      // Syntactically corrupt JSON in all 4 mode slots
      const corruptCases = [
        { mode: 'campaign', key: 'skill-grill-campaign-v3', expectRe: /Ship Week/i },
        { mode: 'run', key: 'skill-grill-run-v1', expectRe: /Free Run/i },
        { mode: 'daily', key: 'skill-grill-daily-v1', expectRe: /Daily Grill/i },
        { mode: 'boss', key: 'skill-grill-boss-v1', expectRe: /Dark Matt/i },
      ];
      for (const c of corruptCases) {
        await page.goto(`${BASE_URL}/play/?lang=en&fast=1`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.__GA_READY__ === true);
        await page.evaluate(({ key, mode }) => {
          localStorage.clear();
          if (mode === 'boss') {
            localStorage.setItem('skill-grill-meta-v1', JSON.stringify({ campaignRunCount: 1, bossUnlocked: true }));
          }
          localStorage.setItem(key, '{broken-json');
        }, c);
        await page.goto(`${BASE_URL}/play/?mode=${c.mode}&lang=en&fast=1`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.__GA_READY__ === true);
        const toast = await page.evaluate(() => ({
          hidden: Boolean(document.getElementById('mobile-toast')?.hidden),
          text: document.getElementById('mobile-toast')?.textContent || '',
        }));
        assert.equal(toast.hidden, false, `3: syntactically corrupt ${c.key} must display corrupt-save notice`);
        assert.match(toast.text, c.expectRe, `3: corrupt notice for ${c.mode} must match ${c.expectRe}, got: ${toast.text}`);
      }
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 4. Archive Daily Grill defeat -> #restart -> win records archive victory while preserving today's personal Daily slot
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?mode=daily&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await stepFirstNonBoundary(page);
      const todayDailyRaw = await page.evaluate(() => localStorage.getItem('skill-grill-daily-v1'));
      assert.ok(todayDailyRaw, 'Today personal Daily slot must exist');

      // Open Modes -> Daily tab -> Archive day (yesterday)
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .archive-day-btn');
      const archiveDate = await page.locator('#modes-daily-archive .archive-day-btn').first().getAttribute('data-daily-date');
      await page.locator('#modes-daily-archive .archive-day-btn').first().click();
      await page.waitForFunction((d) => window.__GA__.state().daily?.dateStr === d, archiveDate);

      // Lose archive day
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.hoursLeft = 0;
        s.turnsLeft = 0;
        s.lossCause = 'hours';
        s.status = 'lost';
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');

      // Click Play Again (#restart) -> then win!
      await page.click('#restart');
      await page.waitForFunction((d) => window.__GA__.status() === 'playing' && window.__GA__.state().daily?.dateStr === d, archiveDate);
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.stagesCleared = s.totalStages;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');

      const archiveResult = await page.evaluate((d) => ({
        history: JSON.parse(localStorage.getItem('skill-grill-daily-history-v1') || '{}'),
        todaySlot: localStorage.getItem('skill-grill-daily-v1'),
        rec: (JSON.parse(localStorage.getItem('skill-grill-daily-history-v1') || '{}').playedDates || {})[d] || null,
      }), archiveDate);
      assert.equal(archiveResult.rec?.won, true, `4: archive Daily retry win for ${archiveDate} must be recorded in DAILY_HISTORY_KEY`);
      assert.equal(archiveResult.todaySlot, todayDailyRaw, '4: archive Daily retry must keep today personal DAILY_SAVE_KEY untouched');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 5. ?codex=1 URL cleanup on F5 + seeded run/daily/boss restart URL consistency across F5
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/play/?codex=1&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.waitForSelector('#codex-modal:not([hidden])');
      await page.click('#codex-done-btn');
      await page.waitForFunction(() => document.getElementById('codex-modal')?.hidden === true);
      assert.equal(new URL(page.url()).searchParams.has('codex'), false, '5: closing standalone ?codex=1 must strip codex param');

      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(
        await page.evaluate(() => document.getElementById('codex-modal')?.hidden),
        true,
        '5: F5 after leaving standalone ?codex=1 must stay in active game',
      );

      // Seeded Run: #end-same-seed-btn & #restart preserve mode=run&seed=... across F5
      await page.goto(`${BASE_URL}/play/?mode=run&seed=42&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.run.phase = 'finished';
        s.run.bossDefeated = true;
        s.stagesCleared = 5;
        s.totalStages = 5;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end-same-seed-btn:not([hidden])');
      await page.click('#end-same-seed-btn');
      await page.waitForFunction(() => window.__GA__.status() === 'playing');
      const urlAfterSameSeed = new URL(page.url());
      assert.equal(urlAfterSameSeed.searchParams.get('mode'), 'run', '5: seeded Run same-seed restart must keep mode=run');
      assert.equal(urlAfterSameSeed.searchParams.get('seed'), '42', '5: seeded Run same-seed restart must keep seed=42');
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(await page.evaluate(() => Boolean(window.__GA__.state().run?.active) && window.__GA__.state().seed === 42), true, '5: F5 must stay in seeded Run 42');

      // Seeded Daily: #restart preserves mode=daily&date=...&seed=... across F5
      await page.goto(`${BASE_URL}/play/?mode=daily&date=2026-01-05&seed=42&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.stagesCleared = s.totalStages;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      await page.click('#restart');
      await page.waitForFunction(() => window.__GA__.status() === 'playing');
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const afterDailyReload = await page.evaluate(() => ({
        dailyActive: Boolean(window.__GA__.state().daily?.active),
        dateStr: window.__GA__.state().daily?.dateStr,
      }));
      assert.equal(afterDailyReload.dailyActive, true, '5: F5 after seeded Daily restart must stay in Daily');
      assert.equal(afterDailyReload.dateStr, '2026-01-05', '5: F5 after seeded Daily restart must keep date');

      // Seeded Boss: #restart preserves mode=boss&seed=... across F5
      await page.goto(`${BASE_URL}/play/?mode=boss&seed=55&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.boss.bossHp = 0;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      await page.click('#restart');
      await page.waitForFunction(() => window.__GA__.status() === 'playing');
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.equal(await page.evaluate(() => Boolean(window.__GA__.state().boss?.active)), true, '5: F5 after seeded Boss restart must stay in Dark Matt');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 6. Full sessionScope isolation: direct ?mode=boss on locked profile, seeded & malformed ?challenge= isolation, explicit guest duelNickname allowed
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      // 6a. Direct ?mode=boss on fresh (locked) profile runs in seeded scope (no bossDefeated / boss_ko / BOSS_SAVE_KEY)
      await page.goto(`${BASE_URL}/play/?mode=boss&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.locator('#boss-moves-grid .boss-move-btn:not([disabled])').first().click();
      await page.waitForFunction(() => window.__GA__.state().turn >= 1);
      await page.evaluate(() => {
        const s = window.__GA__.snapshot();
        s.boss.bossHp = 0;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      const lockedBossRes = await page.evaluate(() => ({
        bossSave: localStorage.getItem('skill-grill-boss-v1'),
        meta: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'),
      }));
      assert.equal(lockedBossRes.bossSave, null, '6a: locked direct ?mode=boss must NOT write BOSS_SAVE_KEY');
      assert.equal(Boolean(lockedBossRes.meta.bossDefeated), false, '6a: locked direct ?mode=boss must NOT set bossDefeated');
      assert.equal((lockedBossRes.meta.trophies || []).includes('boss_ko'), false, '6a: locked direct ?mode=boss must NOT unlock boss_ko');

      // 6b. Seeded & malformed ?challenge= (incl. after #restart) cannot mutate mastery, replay, lessons, tour, deskNewItems, unseenTrophies, hideBadgesFromAct1
      await page.evaluate(() => {
        localStorage.clear();
        localStorage.setItem('skill-grill-meta-v1', JSON.stringify({
          trophies: ['zen_master'],
          unseenTrophies: ['zen_master'],
          deskNewItems: 3,
          hideBadgesFromAct1: false,
        }));
      });
      for (const pathUrl of ['/play/?mode=campaign&seed=123&lang=en&fast=1', '/play/?challenge=BROKEN_LINK&lang=en&fast=1']) {
        await page.goto(`${BASE_URL}${pathUrl}`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.__GA_READY__ === true);
        // Play a move, open Trophies, toggle Hide Badges, lose & #restart
        await page.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
        await page.waitForFunction(() => window.__GA__.state().turn >= 1);
        await page.click('#pause');
        await page.waitForSelector('#menu:not([hidden])');
        await page.click('#toggle-hide-badges');
        await page.click('#menu-trophies');
        await page.waitForSelector('#trophies-modal:not([hidden])');
        await page.click('#trophies-close');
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
        await page.locator('#hand-cards .playing-card[data-ga-action="setup"]').click();
        await page.waitForFunction(() => window.__GA__.state().turn >= 1);

        const isoCheck = await page.evaluate(() => ({
          mastery: localStorage.getItem('skill-grill-mastery-v1'),
          replay: localStorage.getItem('skill-grill-replay-v1'),
          lessons: localStorage.getItem('skill-grill-viewed-lessons-v1'),
          tour: localStorage.getItem('skill_grill_tour_seen_v1'),
          meta: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'),
        }));
        assert.equal(isoCheck.mastery, null, `6b (${pathUrl}): MASTERY_KEY must stay null`);
        assert.equal(isoCheck.replay, null, `6b (${pathUrl}): REPLAY_KEY must stay null`);
        assert.equal(isoCheck.lessons, null, `6b (${pathUrl}): LESSONS_KEY must stay null`);
        assert.equal(isoCheck.tour, null, `6b (${pathUrl}): TOUR_SEEN_KEY must stay null`);
        assert.deepEqual(isoCheck.meta.unseenTrophies, ['zen_master'], `6b (${pathUrl}): unseenTrophies must stay untouched`);
        assert.equal(isoCheck.meta.deskNewItems, 3, `6b (${pathUrl}): deskNewItems must stay untouched`);
        assert.equal(isoCheck.meta.hideBadgesFromAct1, false, `6b (${pathUrl}): hideBadgesFromAct1 must stay untouched`);
      }

      // 6c. Compatible guest ?challenge= duel: explicit duelNickname edit IS persisted while gameplay keys stay isolated
      await page.evaluate(() => localStorage.clear());
      const validDuel = encodeDuelPayload({
        mode: 'run', seed: 321, personaId: 'default', days: 5, score: 500, rank: 'A', hp: 80,
      });
      await page.goto(`${BASE_URL}/play/?challenge=${validDuel}&lang=en&fast=1`, { waitUntil: 'networkidle' });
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
      await page.waitForSelector('#end-duel-nick-input:not([hidden])');
      await page.fill('#end-duel-nick-input', 'GuestRival');
      const guestAfterNick = await page.evaluate(() => ({
        runRecord: localStorage.getItem('skill-grill-run-record-v1'),
        mastery: localStorage.getItem('skill-grill-mastery-v1'),
        meta: JSON.parse(localStorage.getItem('skill-grill-meta-v1') || '{}'),
      }));
      assert.equal(guestAfterNick.meta.duelNickname, 'GuestRival', '6c: explicit guest duelNickname edit must persist');
      assert.deepEqual(guestAfterNick.meta.trophies, ['duel_challenger'], '6c: only duel_challenger may be awarded');
      assert.equal(guestAfterNick.runRecord, null, '6c: RUN_RECORD_KEY must remain null');
      assert.equal(guestAfterNick.mastery, null, '6c: MASTERY_KEY must remain null');

      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 7. R1-F8: Multi-tab TOCTOU races while confirmLeaveIsolated or overwrite confirm modal is open
  {
    const { ctx, page: tabA } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const tabB = await ctx.newPage();
    const errors = [];
    tabA.on('pageerror', (e) => errors.push(e.message));
    tabB.on('pageerror', (e) => errors.push(e.message));
    try {
      const archiveDate = isoDaysAgo(2);

      // 7a. Archive Daily opens confirmLeaveIsolated while today DAILY_SAVE_KEY is empty ->
      //     Tab B writes turn-1 rev-2 Daily save -> clicking #confirm-yes resumes Tab B save!
      await tabA.goto(`${BASE_URL}/play/?mode=daily&date=${archiveDate}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await stepFirstNonBoundary(tabA);
      await tabA.click('#modes-btn');
      await tabA.waitForSelector('#modes-modal:not([hidden]) [data-mode-action="start-daily"]');
      await tabA.click('#modes-modal [data-mode-action="start-daily"]');
      await tabA.waitForSelector('#confirm-modal:not([hidden])');

      await tabB.goto(`${BASE_URL}/play/?mode=daily&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);
      await stepFirstNonBoundary(tabB);
      const tabBDaily = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-daily-v1')));
      assert.ok(tabBDaily && tabBDaily.rev >= 2 && tabBDaily.state.turn >= 1, '7a: Tab B must save turn-1 rev-2 Daily');

      await tabA.click('#confirm-yes');
      await tabA.waitForFunction((sid) => {
        const s = window.__GA__.state();
        const saved = JSON.parse(localStorage.getItem('skill-grill-daily-v1') || '{}');
        return s.daily?.active && s.turn >= 1 && saved.sessionId === sid;
      }, tabBDaily.sessionId);
      const tabADailyAfter = await tabA.evaluate(() => ({
        turn: window.__GA__.state().turn,
        dateStr: window.__GA__.state().daily?.dateStr,
        savedSession: JSON.parse(localStorage.getItem('skill-grill-daily-v1') || '{}').sessionId,
      }));
      assert.equal(tabADailyAfter.dateStr, tabBDaily.dateStr, '7a: Tab A must switch to today Daily');
      assert.equal(tabADailyAfter.turn, tabBDaily.state.turn, '7a: Tab A must resume Tab B turn-1 Daily instead of overwriting with turn 0');
      assert.equal(tabADailyAfter.savedSession, tabBDaily.sessionId, '7a: Tab B daily sessionId must be preserved');

      // 7b. Same TOCTOU race for Run (onPlayRun while RUN_SAVE_KEY is empty -> Tab B creates Run save -> Tab A resumes it)
      await tabA.evaluate(() => localStorage.removeItem('skill-grill-run-v1'));
      await tabA.goto(`${BASE_URL}/play/?mode=daily&date=${archiveDate}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabA.waitForFunction(() => window.__GA_READY__ === true);
      await stepFirstNonBoundary(tabA);
      await tabA.click('#modes-btn');
      await tabA.waitForSelector('#modes-modal:not([hidden]) .mode-run .mode-run-play-btn');
      await tabA.click('#modes-modal .mode-run .mode-run-play-btn');
      await tabA.waitForSelector('#confirm-modal:not([hidden])');

      await tabB.goto(`${BASE_URL}/play/?mode=run&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);
      await tabB.locator('#run-fork-grid .run-node-btn').first().click();
      await tabB.waitForFunction(() => window.__GA__.state().run?.phase === 'stage');
      await stepFirstNonBoundary(tabB);
      const tabBRun = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-run-v1')));
      assert.ok(tabBRun && tabBRun.state.turn >= 1, '7b: Tab B must save Run progress');

      await tabA.click('#confirm-yes');
      await tabA.waitForFunction((seed) => window.__GA__.state().run?.active && window.__GA__.state().seed === seed, tabBRun.state.seed);
      const tabARunAfter = await tabA.evaluate(() => ({
        seed: window.__GA__.state().seed,
        turn: window.__GA__.state().turn,
        savedSession: JSON.parse(localStorage.getItem('skill-grill-run-v1') || '{}').sessionId,
      }));
      assert.equal(tabARunAfter.turn, tabBRun.state.turn, '7b: Tab A must resume Tab B Run turn instead of overwriting');
      assert.equal(tabARunAfter.savedSession, tabBRun.sessionId, '7b: Tab B Run sessionId must be preserved');

      // 7c. Explicit overwrite prompt (requestStartNewRun & requestFreshCampaign):
      //     Tab B advances rev while confirm modal is open -> clicking #confirm-yes MUST re-prompt instead of overwriting!
      await tabA.click('#modes-btn');
      await tabA.waitForSelector('#modes-modal:not([hidden]) [data-mode-action="new-run"]');
      await tabA.click('#modes-modal [data-mode-action="new-run"]');
      await tabA.waitForSelector('#confirm-modal:not([hidden])');

      // Tab B advances another turn, bumping RUN_SAVE_KEY rev while Tab A confirm modal is open
      await stepFirstNonBoundary(tabB);
      const tabBRunAdvanced = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-run-v1')));
      assert.ok(tabBRunAdvanced.rev > tabBRun.rev, '7c: Tab B must bump Run save rev');

      await tabA.click('#confirm-yes');
      await tabA.waitForSelector('#confirm-modal:not([hidden])');
      const afterStaleConfirmRun = await tabA.evaluate(() => ({
        confirmHidden: document.getElementById('confirm-modal')?.hidden,
        saved: JSON.parse(localStorage.getItem('skill-grill-run-v1') || '{}'),
      }));
      assert.equal(afterStaleConfirmRun.confirmHidden, false, '7c: confirming stale Run overwrite must re-open confirmation modal');
      assert.equal(afterStaleConfirmRun.saved.rev, tabBRunAdvanced.rev, '7c: Tab B advanced Run save must NOT be overwritten on stale confirm');
      await tabA.click('#confirm-no');

      // 7d. Explicit Campaign overwrite prompt (requestFreshCampaign): Tab B advances Campaign while confirm modal is open -> re-prompts!
      await tabB.goto(`${BASE_URL}/play/?mode=campaign&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await tabB.waitForFunction(() => window.__GA_READY__ === true);
      await stepFirstNonBoundary(tabB);
      const campB1 = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-campaign-v3')));

      await tabA.click('#modes-btn');
      await tabA.waitForSelector('#modes-modal:not([hidden]) [data-mode-action="replay-same-project"]');
      await tabA.click('#modes-modal [data-mode-action="replay-same-project"]');
      await tabA.waitForSelector('#confirm-modal:not([hidden])');

      await stepFirstNonBoundary(tabB);
      const campB2 = await tabB.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-campaign-v3')));
      assert.ok(campB2.rev > campB1.rev, '7d: Tab B must bump Campaign save rev');

      await tabA.click('#confirm-yes');
      await tabA.waitForSelector('#confirm-modal:not([hidden])');
      const afterStaleConfirmCamp = await tabA.evaluate(() => ({
        confirmHidden: document.getElementById('confirm-modal')?.hidden,
        saved: JSON.parse(localStorage.getItem('skill-grill-campaign-v3') || '{}'),
      }));
      assert.equal(afterStaleConfirmCamp.confirmHidden, false, '7d: confirming stale Campaign overwrite must re-open confirmation modal');
      assert.equal(afterStaleConfirmCamp.saved.rev, campB2.rev, '7d: Tab B advanced Campaign save must NOT be overwritten on stale confirm');

      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ issue30-save-isolation-e2e (5 overwrite guards, stale recovery + global reset dialogs/URL, quota & 4-slot corrupt JSON, archive retry win, ?codex=1/seeded F5, full sessionScope + locked ?mode=boss)');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  withSuiteArtifacts('issue30-save-isolation', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      await issue30SaveIsolationE2e(browser);
    } finally {
      await browser.close();
    }
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
