import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { encodeDuelPayload } from '../public/play/duels.js';
import {
  BASE_URL,
  CYRILLIC_RE,
  GAME_DIR,
  HAN_RE,
  PUBLIC_DIR,
  createGamePage,
  withSuiteArtifacts,
} from './e2e-helper.mjs';

function makeDeferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

export async function issue31LazyDuelsE2e(browser) {
  // 1. Delayed workshop cross-mode cancellation (Ship Week -> Daily Grill at stage 0, turn 0)
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const workshopGate = makeDeferred();
    let interceptedWorkshop = false;
    await page.route('**/play/workshop-ui.js*', async (route) => {
      if (!interceptedWorkshop) {
        interceptedWorkshop = true;
        await workshopGate.promise;
      }
      const body = fs.readFileSync(path.join(GAME_DIR, 'workshop-ui.js'));
      await route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body });
    });
    try {
      await page.goto(`${BASE_URL}/play/?lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.click('#hand-cards .playing-card[data-ga-action="grill"]');
      await page.waitForTimeout(80);
      assert.equal(interceptedWorkshop, true, 'Clicking grill must start lazy loading workshop-ui.js');

      // Switch to Daily Grill BEFORE workshop-ui.js resolves (Daily also starts at stage 0, turn 0!)
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-daily [data-mode-action="start-daily"]');
      await page.click('#modes-modal .mode-daily [data-mode-action="start-daily"]');
      await page.waitForFunction(() => window.__GA__.state().daily?.active === true);
      const dailyHoursBefore = await page.evaluate(() => window.__GA__.state().hoursLeft);

      // Now let the delayed Ship Week workshop-ui.js finish loading
      workshopGate.resolve();
      await page.waitForTimeout(200);

      const after = await page.evaluate(() => ({
        workshopOpen: Boolean(document.querySelector('dialog#workshop[open]')),
        dailyActive: Boolean(window.__GA__.state().daily?.active),
        turn: window.__GA__.state().turn,
        hoursLeft: window.__GA__.state().hoursLeft,
      }));
      assert.equal(after.workshopOpen, false, 'Delayed Ship Week workshop must NOT open over newly started Daily Grill');
      assert.equal(after.dailyActive, true);
      assert.equal(after.turn, 0);
      assert.equal(after.hoursLeft, dailyHoursBefore, 'Daily hoursLeft must remain untouched');
      assert.deepEqual(errors, []);
    } finally {
      workshopGate.resolve();
      await ctx.close();
    }
  }

  // 2. Offline #end fallback recovery (including Overtime victory-locked stop as win) + subsequent end screens
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let blockEndUi = true;
    await page.route('**/play/end-modal-ui.js*', async (route) => {
      if (blockEndUi) {
        await route.abort('failed');
        return;
      }
      const body = fs.readFileSync(path.join(GAME_DIR, 'end-modal-ui.js'));
      await route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body });
    });
    try {
      await page.goto(`${BASE_URL}/play/?mode=run&seed=42&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      // Construct a victory-locked Overtime stop state (day 6, bossDefeated/victoryLocked/overtimeStopped, repoHealth=0)
      await page.evaluate(() => {
        const st = window.__GA__.snapshot();
        st.run.day = 6;
        st.run.overtimeDay = 1;
        st.run.isOvertime = true;
        st.run.phase = 'stage';
        st.run.bossDefeated = true;
        st.run.overtimeStopped = true;
        st.run.completedNodes = [1, 2, 3, 4, 5].map((d) => ({ day: d, scenarioId: `sc-${d}`, type: 'feature' }));
        st.run.lastClosedSnapshot = {
          days: 5,
          score: 1120,
          rank: 'S',
          repoHealth: 92,
          breakdown: { baseScore: 936, repoHealth: 92, healthBonus: 184, sThreshold: 1060 },
          sChecks: { scoreOk: true, healthOk: true, noTornado: true, badMovesOk: true, noStageDirectHint: true },
        };
        st.repoHealth = 0;
        window.__GA__.restore(st);
      });

      await page.waitForSelector('#end[data-fallback="1"]:not([hidden])');
      const fallbackCheck = await page.evaluate(() => ({
        isLost: document.getElementById('end').classList.contains('lost'),
        title: document.getElementById('end-title')?.textContent || '',
        retryBtnPresent: Boolean(document.getElementById('end-fallback-retry-btn')),
        rankHidden: Boolean(document.getElementById('end-rank-stamp')?.hidden),
      }));
      assert.equal(fallbackCheck.isLost, false, 'Offline #end fallback must recognize victory-locked Overtime stop as a win');
      assert.match(fallbackCheck.title, /overtime|day 6/i, `Fallback title must show Overtime stop, got "${fallbackCheck.title}"`);
      assert.equal(fallbackCheck.retryBtnPresent, true);
      assert.equal(fallbackCheck.rankHidden, true);

      // Restore network and click Retry
      blockEndUi = false;
      await page.click('#end-fallback-retry-btn');
      await page.waitForFunction(() => !document.getElementById('end').dataset.fallback && !document.getElementById('end').hidden);

      const afterRetry = await page.evaluate(() => ({
        rankHidden: Boolean(document.getElementById('end-rank-stamp')?.hidden),
        rankText: document.getElementById('end-rank-stamp')?.textContent?.trim() || '',
        metricsHidden: Boolean(document.getElementById('end-head-metrics')?.hidden),
        tallyHidden: Boolean(document.getElementById('tally')?.hidden),
        debriefHidden: Boolean(document.getElementById('end-debrief')?.hidden),
        planFoldHidden: Boolean(document.getElementById('plan-fold')?.hidden),
      }));
      assert.equal(afterRetry.rankHidden, false, 'Rank stamp must be visible after offline #end retry');
      assert.equal(afterRetry.rankText, 'S');
      assert.equal(afterRetry.metricsHidden, false, 'Header metrics must be visible after retry');
      assert.equal(afterRetry.tallyHidden, false, '2x2 tally must be visible after retry');
      assert.equal(afterRetry.debriefHidden, false, 'Debrief section must be visible after retry');
      assert.equal(afterRetry.planFoldHidden, false, 'Tomorrow Plan fold must be visible after retry');

      // Subsequent end screen (Daily defeat) must ALSO keep all permanent sections visible
      await page.click('#end-daily-btn');
      await page.waitForFunction(() => window.__GA__.state().daily?.active === true);
      await page.evaluate(() => {
        const st = window.__GA__.snapshot();
        st.repoHealth = 0;
        window.__GA__.restore(st);
      });
      await page.waitForSelector('#end:not([hidden])');
      const secondEnd = await page.evaluate(() => ({
        rankHidden: Boolean(document.getElementById('end-rank-stamp')?.hidden),
        metricsHidden: Boolean(document.getElementById('end-head-metrics')?.hidden),
        tallyHidden: Boolean(document.getElementById('tally')?.hidden),
        debriefHidden: Boolean(document.getElementById('end-debrief')?.hidden),
      }));
      assert.deepEqual(secondEnd, { rankHidden: false, metricsHidden: false, tallyHidden: false, debriefHidden: false });
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 3. Offline PNG export from Modes (zero pageerror + retry toast), desk.js prefetch backoff, & Stage 6/8 no literal "null"
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let deskRequestCount = 0;
    await page.route('**/play/end-modal-ui.js*', (route) => route.abort('failed'));
    await page.route('**/play/desk.js*', (route) => {
      deskRequestCount += 1;
      return route.abort('failed');
    });
    await page.route('**/play/workshop-ui.js*', (route) => route.abort('failed'));

    try {
      await page.goto(`${BASE_URL}/play/?lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      // Seed today's won Daily in localStorage with atomic bestAttempt (705/A)
      await page.evaluate(() => {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        localStorage.setItem('skill-grill-daily-history-v1', JSON.stringify({
          playedDates: {
            [today]: {
              won: true,
              liveWin: true,
              bestScore: 705,
              bestRank: 'A',
              repoHealth: 80,
              moves: 5,
              moveStrip: '1/2 🟢🟡🟢✅\n2/2 🟢🟢✅',
              bestAttempt: {
                score: 705,
                rank: 'A',
                repoHealth: 80,
                moves: 5,
                peakContextK: 110,
                tornadoCount: 0,
                moveStrip: '1/2 🟢🟡🟢✅\n2/2 🟢🟢✅',
              },
            },
          },
        }));
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      // Open Modes -> Daily tab -> click PNG export while end-modal-ui.js is offline
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) [data-detail-tab="daily"]');
      await page.click('#modes-modal [data-detail-tab="daily"]');
      await page.waitForSelector('#modes-daily-png-btn');
      const shareText = await page.textContent('#modes-daily-share-preview');
      assert.match(shareText, /705/, 'Atomic Daily share card should show 705');
      assert.match(shareText, /\bA\b/, 'Atomic Daily share card should show rank A');

      await page.click('#modes-daily-png-btn');
      await page.waitForSelector('#mobile-toast:not([hidden])');
      await page.click('#modes-close');

      // Check desk.js prefetch backoff on Stage 2 across multiple syncDOM triggers
      await page.goto(`${BASE_URL}/play/?level=2&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const st = window.__GA__.snapshot();
        st.stagesCleared = 1;
        st.campaignStart = 1;
        window.__GA__.restore(st);
      });
      const deskBefore = deskRequestCount;
      // Trigger multiple syncDOM calls via locale switches
      await page.click('#locale-btn [data-lang-opt="ru"]');
      await page.waitForFunction(() => document.documentElement.lang === 'ru');
      await page.click('#locale-btn [data-lang-opt="en"]');
      await page.waitForFunction(() => document.documentElement.lang === 'en');
      await page.click('#locale-btn [data-lang-opt="zh"]');
      await page.waitForFunction(() => document.documentElement.lang === 'zh');
      await page.waitForTimeout(150);
      assert.ok(deskRequestCount - deskBefore <= 1, `Offline desk.js must not storm on syncDOM (requests: ${deskRequestCount - deskBefore})`);

      // Check Stage 6 transition debrief never inserts literal "null" when workshop-ui.js is unloaded
      const replay = JSON.parse(fs.readFileSync(new URL('./fixtures/path.json', import.meta.url), 'utf8'));
      await page.goto(`${BASE_URL}/play/?fast=1&seed=1000&lang=en`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate((trace) => {
        for (const step of trace) {
          if (window.__GA__.state().mission.num === 6) break;
          window.__GA__.step(step);
        }
        window.__GA__.step('research');
        window.__GA__.step('arch');
        window.__GA__.step({ id: 'grill', target: 'AccessGuard' });
        window.__GA__.step('clear');
      }, replay.trace);
      await page.click('#hand-cards .playing-card[data-ga-action="implement"]');
      await page.waitForFunction(() => {
        const s = window.__GA__.state();
        return s.mission.num === 7 || Boolean(s.mission.pendingReviewChoice) || Boolean(s.mission.retroWindow);
      });
      await page.evaluate(() => {
        if (window.__GA__.state().mission.pendingReviewChoice) window.__GA__.step('review_fix');
        if (window.__GA__.state().mission.retroWindow) window.__GA__.step('retro_skip');
      });
      if (await page.isVisible('#debrief-modal')) {
        const debriefText = await page.textContent('#debrief-body');
        assert.equal(/\bnull\b/.test(debriefText || ''), false, `Stage 6 debrief must NOT contain literal "null": ${debriefText}`);
      }

      assert.deepEqual(errors, [], `Unexpected pageerrors: ${errors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // 3b. Delayed openFreeRunEntry must NOT hijack an open Skill Codex modal
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const modesGate = makeDeferred();
    let interceptedModes = false;
    await page.route('**/play/modes-modal-ui.js*', async (route) => {
      if (!interceptedModes) {
        interceptedModes = true;
        await modesGate.promise;
      }
      const body = fs.readFileSync(path.join(GAME_DIR, 'modes-modal-ui.js'));
      await route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body });
    });
    try {
      await page.goto(`${BASE_URL}/play/?lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        localStorage.setItem('skill-grill-meta-v1', JSON.stringify({ campaignRunCount: 1, trophies: ['zen_master'] }));
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      // Reach Daily end screen where #end-free-run-btn and #end-codex-btn are both present
      await page.goto(`${BASE_URL}/play/?mode=daily&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        const st = window.__GA__.snapshot();
        st.repoHealth = 0;
        window.__GA__.restore(st);
      });
      await page.waitForSelector('#end:not([hidden]) #end-free-run-btn:not([hidden])');
      await page.click('#end-free-run-btn');
      await page.waitForTimeout(80);
      assert.equal(interceptedModes, true, 'Clicking #end-free-run-btn must start loading modes-modal-ui.js');

      // Open Skill Codex BEFORE modes-modal-ui.js resolves
      await page.click('#end-codex-btn');
      await page.waitForSelector('#codex-modal:not([hidden])');

      modesGate.resolve();
      await page.waitForTimeout(200);
      const after = await page.evaluate(() => ({
        codexOpen: !document.getElementById('codex-modal')?.hidden,
        modesOpen: !document.getElementById('modes-modal')?.hidden,
      }));
      assert.equal(after.codexOpen, true, 'Skill Codex must remain open');
      assert.equal(after.modesOpen, false, 'Delayed openFreeRunEntry must NOT hijack open Skill Codex');
      assert.deepEqual(errors, []);
    } finally {
      modesGate.resolve();
      await ctx.close();
    }
  }

  // 4. Duel banner $-pattern + emoji nickname rendering (SG-A3-16)
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      const nick = "A$'B$&C$$🔥";
      const b64 = encodeDuelPayload({
        mode: 'daily',
        date: '2026-06-20',
        score: 610,
        rank: 'S',
        hp: 95,
        moves: 6,
        nickname: nick,
      });
      await page.goto(`${BASE_URL}/play/?challenge=${b64}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const bannerText = await page.textContent('#duel-challenge-banner');
      assert.ok(bannerText.includes(nick), `Duel banner must preserve exact $ patterns & emoji "${nick}", got: ${bannerText}`);
      assert.equal(bannerText.includes('#39;'), false, `Duel banner must not corrupt HTML entities: ${bannerText}`);
      assert.equal(bannerText.includes('amp;'), false, `Duel banner must not corrupt HTML entities: ${bannerText}`);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }

  // 5. Landing page & /play/ corrupt localStorage resilience (SG-A3-17)
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/?lang=en`, { waitUntil: 'networkidle' });
      await page.evaluate(() => {
        localStorage.setItem('skill-grill-meta-v1', JSON.stringify({
          campaignRunCount: { toString: null },
          trophies: ['zen_master', 'bogus_trophy_1', 'bogus_trophy_2'],
          bossDefeated: 'false',
        }));
        localStorage.setItem('skill-grill-campaign-v3', JSON.stringify({
          version: 5,
          state: { mission: { num: 9 } },
        }));
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__LANDING_I18N__));
      await page.evaluate(() => window.__LANDING_I18N__.ready);

      const landingEn = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        collection: document.getElementById('returning-collection')?.textContent || '',
        campLinkText: document.getElementById('returning-campaign-link')?.textContent || '',
        campCue: document.getElementById('campaign-cue')?.textContent || '',
      }));
      assert.equal(landingEn.lang, 'en');
      assert.match(landingEn.collection, /1\/12/, `Landing must count only valid catalog trophies (1/12), got "${landingEn.collection}"`);
      assert.equal(/9\/10|Stage 9/i.test(landingEn.campLinkText + landingEn.campCue), false, 'Landing must NOT offer Continue Stage 9/10 for truncated save');

      // Locale switcher & link updates must still work cleanly
      await page.click('#lang-switch button[data-lang="ru"]');
      await page.waitForFunction(() => document.documentElement.lang === 'ru');
      const ruHref = await page.getAttribute('#link-campaign', 'href');
      assert.match(ruHref, /lang=ru/);

      // Corrupt boss & daily saves in /play/ must not crash
      await page.evaluate(() => {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        localStorage.setItem('skill-grill-boss-v1', JSON.stringify({
          version: 1,
          state: {
            seed: 1, stage: 10, totalStages: 1, stagesCleared: 0, turn: 1,
            hoursLeft: 99, hoursLimit: 99, repoHealth: 100, maxRepoHealth: 100, contextK: 0, score: 0,
            stack: [], future: [], shelf: { retroChips: [] }, trail: {},
            mission: { num: 11, act: 3, difficulty: 5 },
            boss: { active: true, bossHp: 100, bossMaxHp: 0, playerHp: 100, playerMaxHp: 100, round: 1, phase: 1, currentAttack: {} },
          },
        }));
        localStorage.setItem('skill-grill-daily-v1', JSON.stringify({
          version: 1,
          dateStr: today,
          state: {
            seed: 1, stage: 0, totalStages: 2, stagesCleared: 0, turn: 1,
            hoursLeft: 8, hoursLimit: 10, repoHealth: 100, maxRepoHealth: 100, contextK: 30, score: 0,
            stack: [], future: [], shelf: { retroChips: [] }, trail: {},
            mission: { num: 10, act: 2, difficulty: 3 },
            daily: { active: true, dateStr: today, stageMoves: [null, []] },
          },
        }));
      });
      await page.goto(`${BASE_URL}/play/?mode=boss&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const bossHpText = await page.textContent('#boss-enemy-hp-num');
      assert.equal(bossHpText.includes('Infinity'), false, `Boss must reject bossMaxHp:0 save, got "${bossHpText}"`);

      await page.goto(`${BASE_URL}/play/?mode=daily&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      assert.deepEqual(errors, [], `Corrupt storage must produce zero pageerrors, got: ${errors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // 6. Native <dialog> locale parity: wayfinder:map switcher & workshop unsaved selection preservation (SG-A3-18)
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      // A) Stage 5 pitchMeeting unsaved selection preservation (pilot -> all, buyers slider, signups metric)
      await page.goto(`${BASE_URL}/play/?level=5&seed=1000&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.click('#hand-cards .playing-card[data-ga-action="grill-me"]');
      await page.waitForSelector('dialog#workshop[open]');
      await page.click('#pitch-all');
      await page.waitForSelector('#pitch-signups');
      await page.click('#pitch-signups');
      await page.click('#workshop-locale-btn [data-lang-opt="en"]'); // clicking already-active locale must be a no-op
      assert.equal(await page.getAttribute('#pitch-signups', 'aria-pressed'), 'true');

      await page.click('#workshop-locale-btn [data-lang-opt="ru"]');
      await page.waitForFunction(() => document.documentElement.lang === 'ru');
      const pitchRu = await page.evaluate(() => ({
        title: document.getElementById('workshop-title')?.textContent || '',
        allPressed: document.getElementById('pitch-all')?.getAttribute('aria-pressed'),
        signupsPressed: document.getElementById('pitch-signups')?.getAttribute('aria-pressed'),
        submitDisabled: Boolean(document.getElementById('workshop-submit')?.disabled),
      }));
      assert.match(pitchRu.title, CYRILLIC_RE, 'Pitch workshop title must translate to RU');
      assert.equal(pitchRu.allPressed, 'true', 'Pitch proposal selection must survive locale switch');
      assert.equal(pitchRu.signupsPressed, 'true', 'Pitch metric selection must survive locale switch');
      assert.equal(pitchRu.submitDisabled, false);
      await page.click('#workshop-cancel');

      // B) Stage 7 wayfinder:map dialog has locale switcher AND preserves unsaved route choice
      await page.goto(`${BASE_URL}/play/?level=7&seed=1000&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      // Single-target Stage 7 /wayfinder charts directly on table click so wayfinder-map appears on Repo Files
      await page.click('#hand-cards .playing-card[data-ga-action="wayfinder"]');
      await page.waitForFunction(() => Boolean(window.__GA__.state().mission.billing?.map));

      // Open standalone wayfinder:map from Repo Files shelf
      await page.click('#shelf-items [data-shelf-id="wayfinder-map"]');
      await page.waitForSelector('dialog#workshop[open] #workshop-locale-btn');
      await page.click('#route-lag');
      await page.waitForSelector('#billInstant');
      await page.click('#billInstant');
      assert.equal(await page.getAttribute('#billInstant', 'aria-pressed'), 'true');

      await page.click('#workshop-locale-btn [data-lang-opt="ru"]');
      await page.waitForFunction(() => document.documentElement.lang === 'ru');
      const wfRu = await page.evaluate(() => ({
        open: Boolean(document.querySelector('dialog#workshop[open]')),
        instantPressed: document.getElementById('billInstant')?.getAttribute('aria-pressed'),
        instantText: document.getElementById('billInstant')?.textContent || '',
      }));
      assert.equal(wfRu.open, true, 'wayfinder:map dialog must remain open on locale switch');
      assert.equal(wfRu.instantPressed, 'true', 'Selected lag option must survive locale switch inside wayfinder:map');
      assert.match(wfRu.instantText, CYRILLIC_RE);

      await page.click('#workshop-locale-btn [data-lang-opt="zh"]');
      await page.waitForFunction(() => document.documentElement.lang === 'zh');
      const wfZh = await page.evaluate(() => ({
        instantPressed: document.getElementById('billInstant')?.getAttribute('aria-pressed'),
        instantText: document.getElementById('billInstant')?.textContent || '',
      }));
      assert.equal(wfZh.instantPressed, 'true');
      assert.match(wfZh.instantText, HAN_RE);
      await page.click('#workshop-cancel');

      // C) Stage 8 questionnaire & compareChurn preserve non-default selections across locale switch
      await page.goto(`${BASE_URL}/play/?level=8&seed=1000&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.click('#hand-cards .playing-card[data-ga-action="questionnaire"]');
      await page.waitForSelector('dialog#workshop[open] #survey-denis');
      await page.click('#survey-denis');
      assert.equal(await page.getAttribute('#survey-denis', 'aria-pressed'), 'true');
      await page.click('#workshop-locale-btn [data-lang-opt="ru"]');
      await page.waitForFunction(() => document.documentElement.lang === 'ru');
      assert.equal(await page.getAttribute('#survey-denis', 'aria-pressed'), 'true', 'Questionnaire recipient selection must survive locale switch');
      await page.click('#workshop-cancel');

      // Advance to Stage 8 compareChurn (/grill-with-docs) and verify non-default churn option survives locale switch
      await page.evaluate(() => {
        window.__GA__.step({ id: 'questionnaire', target: 'irina' });
        window.__GA__.step('wizard');
      });
      await page.click('#hand-cards .playing-card[data-ga-action="grill"]');
      await page.waitForSelector('dialog#workshop[open] #churn-gross');
      await page.click('#churn-gross');
      assert.equal(await page.getAttribute('#churn-gross', 'aria-pressed'), 'true');
      await page.click('#workshop-locale-btn [data-lang-opt="en"]');
      await page.waitForFunction(() => document.documentElement.lang === 'en');
      assert.equal(await page.getAttribute('#churn-gross', 'aria-pressed'), 'true', 'compareChurn selection must survive locale switch');
      await page.click('#workshop-cancel');

      // D) Stage 9 refundTerms preserves non-default radio selection across locale switch
      await page.goto(`${BASE_URL}/play/?level=9&seed=1000&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => window.__GA__.step('wait-what'));
      await page.click('#hand-cards .playing-card[data-ga-action="grill"]');
      await page.waitForSelector('dialog#workshop[open] #amount-service');
      await page.check('#amount-service');
      await page.click('#workshop-locale-btn [data-lang-opt="ru"]');
      await page.waitForFunction(() => document.documentElement.lang === 'ru');
      const checkedAfter = await page.evaluate(() => Boolean(document.getElementById('amount-service')?.checked));
      assert.equal(checkedAfter, true, 'refundTerms radio selection must survive locale switch');
      await page.click('#workshop-cancel');

      // E) Stage 10 releaseChoice (prototype) preserves non-default choice across locale switch
      await page.goto(`${BASE_URL}/play/?level=10&seed=1000&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.evaluate(() => {
        window.__GA__.step({ id: 'questionnaire', target: 'pilot' });
        window.__GA__.step('research');
        window.__GA__.step('clear');
        window.__GA__.step('wayfinder');
      });
      await page.click('#hand-cards .playing-card[data-ga-action="prototype"]');
      await page.waitForSelector('dialog#workshop[open] #rel-proto-short-path');
      await page.click('#rel-proto-short-path');
      assert.equal(await page.getAttribute('#rel-proto-short-path', 'aria-pressed'), 'true');
      await page.click('#workshop-locale-btn [data-lang-opt="ru"]');
      await page.waitForFunction(() => document.documentElement.lang === 'ru');
      assert.equal(await page.getAttribute('#rel-proto-short-path', 'aria-pressed'), 'true', 'releaseChoice selection must survive locale switch');
      await page.click('#workshop-cancel');

      assert.deepEqual(errors, [], `Dialog locale tests must produce zero pageerrors, got: ${errors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  await withSuiteArtifacts('issue31-lazy-duels', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      await issue31LazyDuelsE2e(browser);
    } finally {
      await browser.close();
    }
  });
  console.log('[issue31-lazy-duels.e2e] ALL CHECKS PASSED');
}
