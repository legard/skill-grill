import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  BASE_URL,
  CYRILLIC_RE,
  HAN_RE,
  assertLayoutHygiene,
  openModePage as openDailyPage,
  parseE2eArgs as parseArgs,
  switchLocale,
  withSuiteArtifacts,
} from './e2e-helper.mjs';
import { DAILY_MODIFIERS, computeRank, encodeDuelPayload, getDailyInfo, observe } from '../public/play/rules.js';
import { chooseOptimalAction } from '../public/play/solver.js';

const FIXED_DAILY_DATE = '2026-06-15';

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

async function playDailyToEnd(page, { maxSteps = 120, onStep = null } = {}) {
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
    if (typeof onStep === 'function') await onStep(snap, i);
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

// 1. Daily Grill across ALL 11 DAILY_MODIFIERS (banner, positive+negative live rule invariants on a.id, full completion, EN/ZH/RU hygiene)
export async function dailyModifiersMatrix(browser) {
  assert.equal(DAILY_MODIFIERS.length, 11, `Expected all 11 DAILY_MODIFIERS, got ${DAILY_MODIFIERS.length}`);
  const langs = ['en', 'zh', 'ru'];
  let sawCompactEnabledControl = false;
  let sawImplementSpecEnabledControl = false;
  let sawSubagentEnabledControl = false;
  let sawStandardClearCostControl = false;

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

      // Verify legal actions are action objects with string .id
      assert.ok(live.legal.length > 0 && live.legal.every((a) => typeof a?.id === 'string'), `${mod.id}: legalActions must return action objects with string id`);
      const hasAction = (legal, id) => legal.some((a) => a.id === id);
      const findAction = (legal, id) => legal.find((a) => a.id === id);

      if (mod.id !== 'no_compact' && hasAction(live.legal, 'compact')) sawCompactEnabledControl = true;
      if (mod.id !== 'no_subagent' && hasAction(live.legal, 'subagent')) sawSubagentEnabledControl = true;
      if (mod.id !== 'clear_tax' && findAction(live.legal, 'clear')?.hours === 1) sawStandardClearCostControl = true;

      // Verify modifier-specific gameplay invariant (positive + negative assertions on action objects)
      if (mod.id === 'friday_95k') {
        assert.ok(live.state.contextK >= 104, `friday_95k must start >= 104k, got ${live.state.contextK}k`);
        assert.equal(hasAction(live.legal, 'compact'), true, 'friday_95k positive control: /compact must be legal at >=104k');
      } else if (mod.id === 'denis_mud') {
        assert.equal(live.state.mission.mudDebt, true, 'denis_mud must enable mission.mudDebt');
      } else if (mod.id === 'no_compact') {
        assert.equal(hasAction(live.legal, 'compact'), false, 'no_compact must disable /compact on initial legalActions');
        // Verify /compact stays illegal even when contextK is in compactable Risk Zone (95k), and step('compact') is rejected
        const compactCheck = await page.evaluate(() => {
          const orig = window.__GA__.snapshot();
          const probe = structuredClone(orig);
          probe.contextK = 95;
          probe.tokens = 95;
          probe.stack = [{ id: 'probe-1', kind: 'task', msgKey: 'stack_daily_friday_95k', tokensK: 95, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
          window.__GA__.restore(probe);
          const blockedLegal = window.__GA__.legalActions().some((a) => a.id === 'compact');
          const blockedStep = Boolean(window.__GA__.step('compact'));
          // Positive control: removing modifier on same 95k probe re-enables /compact
          const unblocked = structuredClone(probe);
          unblocked.daily.modifier = { id: 'friday_95k', title: 'control' };
          window.__GA__.restore(unblocked);
          const allowedLegal = window.__GA__.legalActions().some((a) => a.id === 'compact');
          window.__GA__.restore(orig);
          return { blockedLegal, blockedStep, allowedLegal };
        });
        assert.equal(compactCheck.blockedLegal, false, 'no_compact must omit action with a.id === "compact" even at 95k');
        assert.equal(compactCheck.blockedStep, false, 'no_compact must reject window.__GA__.step("compact")');
        assert.equal(compactCheck.allowedLegal, true, 'no_compact positive control: same 95k state without no_compact must offer a.id === "compact"');
      } else if (mod.id === 'single_implement') {
        assert.equal(hasAction(live.legal, 'implement-spec'), false, 'single_implement must disable /implement-spec on initial legalActions');
        // Positive & negative control when ticketsDone is true on multiTicket stage
        const specCheck = await page.evaluate(() => {
          const orig = window.__GA__.snapshot();
          const probe = structuredClone(orig);
          probe.mission.multiTicket = true;
          probe.mission.grilled = true;
          probe.mission.specDone = true;
          probe.mission.ticketsDone = true;
          probe.mission.humanWall = false;
          probe.mission.jargonFog = false;
          probe.mission.bugActive = false;
          probe.mission.externalUnknown = false;
          probe.mission.backlogChaos = false;
          probe.mission.epicScale = false;
          probe.mission.uiFog = false;
          window.__GA__.restore(probe);
          const blockedIds = window.__GA__.legalActions().map((a) => a.id);
          const blockedStep = Boolean(window.__GA__.step('implement-spec'));
          const unblocked = structuredClone(probe);
          unblocked.daily.modifier = { id: 'friday_95k', title: 'control' };
          window.__GA__.restore(unblocked);
          const allowedIds = window.__GA__.legalActions().map((a) => a.id);
          window.__GA__.restore(orig);
          return {
            blockedHasSpec: blockedIds.includes('implement-spec'),
            blockedHasSingle: blockedIds.includes('implement'),
            blockedStep,
            allowedHasSpec: allowedIds.includes('implement-spec'),
          };
        });
        assert.equal(specCheck.blockedHasSpec, false, 'single_implement must omit a.id === "implement-spec" even with ticketsDone=true');
        assert.equal(specCheck.blockedHasSingle, true, 'single_implement must keep single a.id === "implement" legal');
        assert.equal(specCheck.blockedStep, false, 'single_implement must reject step("implement-spec")');
        assert.equal(specCheck.allowedHasSpec, true, 'single_implement positive control: same ticketsDone state without single_implement must offer a.id === "implement-spec"');
      } else if (mod.id === 'jargon_storm') {
        assert.equal(live.state.mission.jargonFog, true, 'jargon_storm must enable mission.jargonFog');
        assert.ok(live.state.stack.some((b) => b.jargon), 'jargon_storm must place a jargon block on the stack');
      } else if (mod.id === 'tight_clock') {
        assert.ok(live.state.hoursLimit >= 5, `tight_clock hoursLimit floor must be >= 5, got ${live.state.hoursLimit}`);
        assert.equal(live.state.mission.hoursBudget, live.state.hoursLimit, 'tight_clock hoursLimit must match reduced mission.hoursBudget');
      } else if (mod.id === 'narrow_smart') {
        assert.equal(live.state.mission.smartZoneOverride, 80, 'narrow_smart must set smartZoneOverride=80');
      } else if (mod.id === 'strict_review') {
        assert.equal(live.state.mission.strictReview, true, 'strict_review must set mission.strictReview=true');
      } else if (mod.id === 'heavy_logs') {
        const logBlock = live.state.stack.find((b) => b.msgKey === 'stack_daily_heavy_logs');
        assert.ok(logBlock && logBlock.kind === 'logs' && logBlock.noise === true && logBlock.tokensK >= 18,
          `heavy_logs must inject >=18k noisy logs block, got ${JSON.stringify(logBlock)}`);
        assert.equal(hasAction(live.legal, 'subagent'), true, 'heavy_logs positive control: /subagent must be available to offload logs');
      } else if (mod.id === 'clear_tax') {
        assert.equal(live.state.mission.clearTax, true, 'clear_tax must set mission.clearTax=true');
        const clearAction = findAction(live.legal, 'clear');
        assert.ok(clearAction, 'clear_tax must expose a.id === "clear"');
        assert.equal(clearAction.hours, 2, `clear_tax must price /clear at 2h, got ${clearAction.hours}h`);
      } else if (mod.id === 'no_subagent') {
        assert.equal(hasAction(live.legal, 'subagent'), false, 'no_subagent must omit a.id === "subagent"');
        const subagentCheck = await page.evaluate(() => {
          const orig = window.__GA__.snapshot();
          const blockedStep = Boolean(window.__GA__.step('subagent'));
          const probe = structuredClone(orig);
          probe.daily.modifier = { id: 'heavy_logs', title: 'control' };
          window.__GA__.restore(probe);
          const allowedLegal = window.__GA__.legalActions().some((a) => a.id === 'subagent');
          window.__GA__.restore(orig);
          return { blockedStep, allowedLegal };
        });
        assert.equal(subagentCheck.blockedStep, false, 'no_subagent must reject step("subagent")');
        assert.equal(subagentCheck.allowedLegal, true, 'no_subagent positive control: same state without no_subagent must offer a.id === "subagent"');
      } else {
        assert.fail(`Unhandled DAILY_MODIFIERS id in E2E matrix: ${mod.id}`);
      }

      await assertLayoutHygiene(page, `daily-mod-${mod.id}-${lang}-table`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });

      let sawSingleImplementTicketsReady = false;
      const finalSnap = await playDailyToEnd(page, {
        onStep: (snap) => {
          const ids = snap.legal.map((a) => a.id);
          if (mod.id === 'no_compact') {
            assert.equal(ids.includes('compact'), false, 'no_compact must never offer a.id === "compact" during play');
          }
          if (mod.id === 'no_subagent') {
            assert.equal(ids.includes('subagent'), false, 'no_subagent must never offer a.id === "subagent" during play');
          }
          if (mod.id === 'single_implement') {
            assert.equal(ids.includes('implement-spec'), false, 'single_implement must never offer a.id === "implement-spec" during play');
            if (snap.state.mission?.multiTicket && snap.state.mission?.ticketsDone && ids.includes('implement')) {
              sawSingleImplementTicketsReady = true;
            }
          } else if (ids.includes('implement-spec')) {
            sawImplementSpecEnabledControl = true;
          }
          if (mod.id !== 'no_compact' && ids.includes('compact')) {
            sawCompactEnabledControl = true;
          }
          if (mod.id !== 'no_subagent' && ids.includes('subagent')) {
            sawSubagentEnabledControl = true;
          }
        },
      });
      assert.equal(finalSnap.status, 'won', `${mod.id} (${dateStr}): optimal solver must win Daily Grill`);
      if (mod.id === 'single_implement') {
        assert.equal(sawSingleImplementTicketsReady, true, 'single_implement must reach ticketsDone multi-ticket build using single /implement');
      }
      await page.waitForSelector('#end:not([hidden])');
      await assertLayoutHygiene(page, `daily-mod-${mod.id}-${lang}-end`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  assert.equal(sawCompactEnabledControl, true, 'Positive control: /compact must be offered on non-no_compact Daily dates');
  assert.equal(sawImplementSpecEnabledControl, true, 'Positive control: /implement-spec must be offered on non-single_implement Daily dates');
  assert.equal(sawSubagentEnabledControl, true, 'Positive control: /subagent must be offered on non-no_subagent Daily dates');
  assert.equal(sawStandardClearCostControl, true, 'Positive control: /clear must cost 1h on non-clear_tax Daily dates');
  console.log(`✓ daily-modifiers-matrix (all ${DAILY_MODIFIERS.length} modifiers verified with positive+negative a.id checks & won across EN/ZH/RU)`);
}

// 2. 7-Day Daily Archive browsing (open immediately, no 3-day lock), distinct modifiers, best score/rank display, and launching a past date
export async function dailyArchiveSevenDays(browser) {
  // 2A. Fresh profile (0 trophies) IMMEDIATELY exposes all 7 archive days without 3-day lock
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=en&fast=1`,
      meta: { trophies: [] },
      dailyHistory: { streak: 0, wins: 0, liveWins: 0, lastWinDate: null, playedDates: {} },
    });
    try {
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden])');
      await page.waitForSelector('#modes-daily-archive .archive-day-btn');
      const freshArchive = await page.evaluate(() => ({
        stripExists: Boolean(document.getElementById('modes-daily-archive')),
        btnCount: document.querySelectorAll('#modes-daily-archive .archive-day-btn').length,
        progressExists: Boolean(document.querySelector('#modes-modal .daily-archive-progress')),
      }));
      assert.equal(freshArchive.stripExists, true, 'Fresh profile with 0 trophies must immediately expose #modes-daily-archive');
      assert.equal(freshArchive.btnCount, 7, `Fresh profile must see all 7 archive days, got ${freshArchive.btnCount}`);
      assert.equal(freshArchive.progressExists, false, '3-day archive lock progress banner must no longer exist');
      await assertLayoutHygiene(page, 'daily-archive-open-fresh-en', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 2B. Profile with recorded wins displays best rank/score per archived day + launches past date + protects best win on repeat defeat
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=en&fast=1`,
      meta: { trophies: [] },
      extraInit: () => {
        if (!localStorage.getItem('skill-grill-daily-history-v1')) {
          const now = new Date();
          const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const d1 = fmt(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
          const d3 = fmt(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3));
          localStorage.setItem('skill-grill-daily-history-v1', JSON.stringify({
            playedDates: {
              [d1]: { won: true, liveWin: true, peakContextK: 68, tornadoCount: 0, repoHealth: 100, bestScore: 615, bestRank: 'S' },
              [d3]: { won: true, liveWin: true, peakContextK: 72, tornadoCount: 0, repoHealth: 100, bestScore: 540, bestRank: 'A' },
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
          bestScore: Number(btn.dataset.bestScore || 0),
          bestRank: btn.dataset.bestRank || '',
          statusText: btn.querySelector('.archive-day-status')?.textContent?.trim() || '',
          modText: btn.querySelector('.archive-day-mod')?.textContent?.trim() || '',
        }))
      ));
      assert.equal(archiveEntries.length, 7, `7-day Archive must render 7 buttons, got ${archiveEntries.length}`);
      const distinctModIds = new Set(archiveEntries.map((e) => getDailyInfo(e.date).modifier.id));
      assert.equal(distinctModIds.size, 7, `7-day Archive must display 7 distinct modifiers, got ${[...distinctModIds].join(', ')}`);
      const clearedEntries = archiveEntries.filter((e) => e.cleared);
      assert.equal(clearedEntries.length, 2, 'Archive must highlight the 2 cleared past dates');
      assert.ok(clearedEntries.some((e) => e.bestScore === 615 && e.bestRank === 'S' && e.statusText.includes('615')),
        `Cleared archive chip must display best rank & score, got ${JSON.stringify(clearedEntries)}`);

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

// 3. Cross-language Duels (?challenge=, EN/ZH/RU banner + verdict, honest defeat, guest persona)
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

  // 3B. EN recipient opens via ?challenge=<token>&lang=en -> live EN/ZH/RU banner + completion verdict + live toggle
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?challenge=${encodeURIComponent(duelToken)}&lang=en&fast=1`,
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
    const payload = encodeDuelPayload({
      mode: 'daily',
      date: '2026-04-12',
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      score: 100,
      rank: 'A',
      hp: 90,
    });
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
      const endDefeatCheck = await page.evaluate(() => ({
        verdict: document.getElementById('end-duel-verdict')?.textContent?.trim() || '',
        stampRank: document.getElementById('end-rank-stamp')?.dataset?.rank || '',
        stampFactual: document.getElementById('end-rank-stamp')?.classList.contains('is-factual') || false,
        breakdownText: document.getElementById('end-rank-breakdown')?.textContent?.trim() || '',
        breakdownThreshold: Number(document.getElementById('end-rank-breakdown')?.dataset?.sThreshold || 0),
        breakdownHidden: Boolean(document.getElementById('end-rank-breakdown')?.hidden),
        state: window.__GA__.state(),
      }));
      const expectedDefeatSThreshold = computeRank(endDefeatCheck.state, 'en').breakdown.sThreshold;
      assert.ok(endDefeatCheck.verdict.includes('Daily Grill failed') && !endDefeatCheck.verdict.includes('Teammate still leads'),
        `EN lost Daily duel verdict must be honest: ${endDefeatCheck.verdict}`);
      assert.equal(endDefeatCheck.stampRank, 'DEFEAT', `Defeat must render factual DEFEAT stamp, not A/B: ${endDefeatCheck.stampRank}`);
      assert.equal(endDefeatCheck.stampFactual, true, 'Defeat rank stamp must be factual');
      assert.equal(endDefeatCheck.breakdownHidden, false, 'Defeat end modal must still show #end-rank-breakdown transparently');
      assert.equal(
        endDefeatCheck.breakdownThreshold,
        expectedDefeatSThreshold,
        `Defeat #end-rank-breakdown dataset.sThreshold must equal exact computed S-threshold (${expectedDefeatSThreshold}), got ${endDefeatCheck.breakdownThreshold}`,
      );
      assert.match(
        endDefeatCheck.breakdownText,
        new RegExp(`\\b${expectedDefeatSThreshold}\\b`),
        `Defeat breakdown must surface exact computed S-threshold (${expectedDefeatSThreshold}): ${endDefeatCheck.breakdownText}`,
      );
      await assertLayoutHygiene(page, 'daily-duel-honest-defeat-en', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 3E. Dual goals side-by-side ("to S" + "to beat colleague") on 2026-01-24 (551 A beats 544 S) with EN/ZH/RU verdict parity
  {
    const info = getDailyInfo('2026-01-24');
    const payload = encodeDuelPayload({
      mode: 'daily',
      date: '2026-01-24',
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      score: 544,
      rank: 'S',
      hp: 96,
      moves: 18,
    });
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?challenge=${payload}&lang=en&fast=1`,
    });
    try {
      await page.waitForSelector('#duel-challenge-banner:not([hidden])');
      const goalsUi = await page.evaluate(() => ({
        sGoal: document.querySelector('#duel-challenge-banner .duel-goal-chip.is-s-goal')?.textContent?.trim() || '',
        peerGoal: document.querySelector('#duel-challenge-banner .duel-goal-chip.is-peer-goal')?.textContent?.trim() || '',
      }));
      assert.ok(/\b460\b/.test(goalsUi.sGoal), `Active duel banner must display calibrated S-rank goal (460): ${goalsUi.sGoal}`);
      assert.ok(goalsUi.peerGoal.includes('544'), `Active duel banner must display colleague goal: ${goalsUi.peerGoal}`);

      // Simulate winning finish with 551 A (381 base + 85*2 HP bonus, badMoves=1 -> Rank A, beats 544 S!)
      await page.evaluate(() => {
        const s = window.__GA__.state();
        s.score = 381;
        s.repoHealth = 85;
        s.badMoves = 1;
        s.stagesCleared = 2;
        window.__GA__.restore(s);
      });
      await page.waitForSelector('#end:not([hidden])');
      await page.waitForSelector('#end-duel-verdict:not([hidden])');

      const outcomes = {};
      for (const loc of ['en', 'zh', 'ru']) {
        if (loc !== 'en') await switchLocale(page, loc, '#end-locale-btn');
        const check = await page.evaluate(() => ({
          outcome: document.getElementById('end-duel-verdict')?.dataset?.outcome || '',
          verdictText: document.getElementById('end-duel-verdict')?.textContent?.trim() || '',
          stampRank: document.getElementById('end-rank-stamp')?.dataset?.rank || '',
          failedChecks: document.getElementById('end-rank-breakdown')?.dataset?.failedChecks || '',
        }));
        outcomes[loc] = check;
        assert.equal(check.outcome, 'beat', `${loc}: 551 A must beat 544 S`);
        assert.equal(check.stampRank, 'A', `${loc}: won run with 1 mistake must display Rank A`);
        assert.ok(check.failedChecks.includes('badMovesOk'), `${loc}: #end-rank-breakdown must surface failed badMovesOk check: ${check.failedChecks}`);
        assert.ok(check.verdictText.includes('551') && check.verdictText.includes('544'), `${loc}: verdict must show 551 vs 544: ${check.verdictText}`);
        await assertLayoutHygiene(page, `daily-duel-2026-01-24-${loc}`, {
          consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
        });
      }
      assert.equal(outcomes.en.outcome, outcomes.zh.outcome);
      assert.equal(outcomes.en.outcome, outcomes.ru.outcome);
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ daily-cross-language-duels (RU -> EN/ZH ?challenge=, live EN/ZH/RU banner & verdict, dual goals, honest defeat)');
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
        window.__canvasDraws = [];
        window.__fontLoads = [];
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async (text) => { window.__copiedTexts.push(String(text)); } },
        });
        if (document.fonts && typeof document.fonts.load === 'function') {
          const origLoad = document.fonts.load.bind(document.fonts);
          document.fonts.load = (...args) => {
            window.__fontLoads.push({ spec: String(args[0] || ''), drawCountAtLoad: window.__canvasDraws.length });
            return origLoad(...args);
          };
        }
        const origFillText = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
          if (this.canvas && this.canvas.width === 760 && this.canvas.height === 440) {
            const width = this.measureText(String(text || '')).width;
            window.__canvasDraws.push({
              text: String(text || ''),
              x,
              y,
              width,
              font: this.font,
              textAlign: this.textAlign,
            });
          }
          return origFillText.call(this, text, x, y, maxWidth);
        };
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

      // Copy share card to clipboard (unified Wordle + score + rank + ?challenge=), MUST NOT award duel_challenger
      await page.click('#daily-share-copy-btn');
      await page.waitForTimeout(50);
      const copiedInfo = await page.evaluate(() => {
        const metaRaw = localStorage.getItem('skill-grill-meta-v1');
        const trophies = metaRaw ? (JSON.parse(metaRaw).trophies || []) : [];
        return {
          copied: window.__copiedTexts[window.__copiedTexts.length - 1] || '',
          hasDuelChallenger: trophies.includes('duel_challenger'),
          breakdownVisible: !document.getElementById('end-rank-breakdown')?.hidden,
          breakdownText: document.getElementById('end-rank-breakdown')?.textContent?.trim() || '',
          breakdownScore: Number(document.getElementById('end-rank-breakdown')?.dataset?.score || 0),
          breakdownThreshold: Number(document.getElementById('end-rank-breakdown')?.dataset?.sThreshold || 0),
        };
      });
      const expectedSThreshold = computeRank(endSnap.state, lang).breakdown.sThreshold;
      assert.equal(copiedInfo.copied, shareInfo.preview, `${lang}: #daily-share-copy-btn must copy exact share preview`);
      assert.ok(copiedInfo.copied.includes('?challenge='), `${lang}: unified Daily share preview must include ?challenge= link: ${copiedInfo.copied}`);
      assert.equal(copiedInfo.hasDuelChallenger, false, `${lang}: local copy must NOT award duel_challenger trophy`);
      assert.equal(copiedInfo.breakdownVisible, true, `${lang}: Daily end modal must display #end-rank-breakdown`);
      assert.ok(copiedInfo.breakdownScore > 0, `${lang}: #end-rank-breakdown must expose positive score`);
      assert.equal(
        copiedInfo.breakdownThreshold,
        expectedSThreshold,
        `${lang}: #end-rank-breakdown dataset.sThreshold must equal exact computed S-threshold (${expectedSThreshold}), got ${copiedInfo.breakdownThreshold}`,
      );
      assert.match(
        copiedInfo.breakdownText,
        new RegExp(`\\b${expectedSThreshold}\\b`),
        `${lang}: #end-rank-breakdown text must display exact computed S-threshold (${expectedSThreshold}): ${copiedInfo.breakdownText}`,
      );

      // Export 760x440 PNG Release Pass (must include score & MUST NOT award duel_challenger)
      await page.evaluate(() => {
        window.__canvasDraws = [];
        window.__fontLoads = [];
      });
      await page.click('#end-share-png-btn');
      await page.waitForFunction(() => window.__capturedPng !== null);
      const pngRes = await page.evaluate(() => {
        const metaRaw = localStorage.getItem('skill-grill-meta-v1');
        const trophies = metaRaw ? (JSON.parse(metaRaw).trophies || []) : [];
        return {
          png: window.__capturedPng,
          filename: window.__capturedFilename,
          btnText: document.getElementById('end-share-png-btn')?.textContent?.trim() || '',
          draws: window.__canvasDraws,
          fontLoads: window.__fontLoads,
          hasDuelChallenger: trophies.includes('duel_challenger'),
        };
      });
      assert.equal(pngRes.hasDuelChallenger, false, `${lang}: local PNG download must NOT award duel_challenger trophy`);
      assert.ok(
        pngRes.draws.some((d) => d.text.includes(String(copiedInfo.breakdownScore))),
        `${lang}: Daily Release Pass PNG must draw score ${copiedInfo.breakdownScore}: ${pngRes.draws.map((d) => d.text).join(' | ')}`,
      );
      assert.deepEqual(pngRes.png.sig, [137, 80, 78, 71, 13, 10, 26, 10], `${lang}: Release Pass must be a valid PNG`);
      assert.equal(pngRes.png.width, 760, `${lang}: Release Pass PNG width must be 760`);
      assert.equal(pngRes.png.height, 440, `${lang}: Release Pass PNG height must be 440`);
      assert.ok(pngRes.png.size > 4000, `${lang}: Release Pass PNG unexpectedly small (${pngRes.png.size} bytes)`);
      assert.equal(pngRes.filename, 'skill-grill-pass.png', `${lang}: Release Pass filename mismatch`);
      assert.ok(pngRes.draws.length >= 6, `${lang}: expected Release Pass canvas fillText calls, got ${pngRes.draws.length}`);
      assert.equal(
        pngRes.draws.some((d) => /IBM Plex Mono/i.test(d.font)),
        false,
        `${lang}: Release Pass canvas must never reference nonexistent IBM Plex Mono`,
      );
      assert.ok(
        pngRes.draws.some((d) => /JetBrains Mono/i.test(d.font) && /PingFang SC/i.test(d.font)),
        `${lang}: Release Pass mono text must use JetBrains Mono + shared CJK fallback stack`,
      );
      assert.ok(
        pngRes.draws.some((d) => /Oswald/i.test(d.font) && /PingFang SC/i.test(d.font)),
        `${lang}: Release Pass display text must use Oswald + shared CJK fallback stack`,
      );
      assert.ok(
        pngRes.draws.some((d) => /Onest/i.test(d.font) && /PingFang SC/i.test(d.font)),
        `${lang}: Release Pass UI text must use Onest + shared CJK fallback stack`,
      );
      assert.ok(
        pngRes.fontLoads.some((l) => /JetBrains Mono/i.test(l.spec) && l.drawCountAtLoad === 0),
        `${lang}: Release Pass must request JetBrains Mono font readiness before drawing`,
      );
      for (const d of pngRes.draws) {
        if (d.textAlign === 'left') {
          assert.ok(d.x + d.width <= 746, `${lang}: Release Pass text "${d.text}" clipped past right frame (${d.x + d.width}px)`);
        }
      }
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

  // Exact computed S-rank threshold on tight_clock end-screen (lowered below 440, e.g. 420 on 2026-01-08)
  {
    const tightClockDate = findDateForModifier('tight_clock');
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${tightClockDate}&lang=en&fast=1`,
    });
    try {
      const endSnap = await playDailyToEnd(page);
      assert.equal(endSnap.status, 'won', `tight_clock (${tightClockDate}) must finish in won state`);
      assert.equal(endSnap.state.daily?.modifier?.id, 'tight_clock');
      await page.waitForSelector('#end:not([hidden])');
      const expectedTightThreshold = computeRank(endSnap.state, 'en').breakdown.sThreshold;
      assert.ok(
        expectedTightThreshold < 440,
        `Expected tight_clock (${tightClockDate}) S-rank threshold < 440, got ${expectedTightThreshold}`,
      );
      const tightBreakdown = await page.evaluate(() => ({
        visible: !document.getElementById('end-rank-breakdown')?.hidden,
        threshold: Number(document.getElementById('end-rank-breakdown')?.dataset?.sThreshold || 0),
        text: document.getElementById('end-rank-breakdown')?.textContent?.trim() || '',
      }));
      assert.equal(tightBreakdown.visible, true, 'tight_clock end modal must display #end-rank-breakdown');
      assert.equal(
        tightBreakdown.threshold,
        expectedTightThreshold,
        `tight_clock (${tightClockDate}) dataset.sThreshold must equal exact computed ${expectedTightThreshold}, got ${tightBreakdown.threshold}`,
      );
      assert.match(
        tightBreakdown.text,
        new RegExp(`\\b${expectedTightThreshold}\\b`),
        `tight_clock (${tightClockDate}) breakdown text must include exact S-threshold ${expectedTightThreshold}: ${tightBreakdown.text}`,
      );
      await assertLayoutHygiene(page, `daily-tight-clock-threshold-${tightClockDate}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // Deep Canvas checks: document.fonts.ready gate, CJK/EN/RU Intl.Segmenter wrapping, and 4/5/7 synergy pills + "+N" overflow badge
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=zh&fast=1`,
      extraInit: () => {
        window.__capturedBlobs = [];
        const origCreate = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (blob) => {
          if (blob && blob.type === 'image/png') {
            window.__capturedBlobs.push(blob);
          }
          return origCreate(blob);
        };
        const origClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
          if (this.download) return;
          return origClick.apply(this, arguments);
        };
      },
    });
    try {
      const results = await page.evaluate(async () => {
        const endUi = await import('/end-modal-ui.js');
        const rules = await import('/rules.js');
        const i18n = await import('/i18n/index.js');

        // 1. Verify document.fonts.ready is awaited BEFORE the first canvas fillText call
        let fontsReadyResolved = false;
        let firstDrawSawFontsReady = null;
        const origFillText = CanvasRenderingContext2D.prototype.fillText;
        const realFonts = document.fonts;
        const deferredReady = new Promise((resolve) => {
          setTimeout(() => {
            fontsReadyResolved = true;
            resolve(realFonts);
          }, 35);
        });
        Object.defineProperty(document, 'fonts', {
          configurable: true,
          get: () => ({
            load: (spec) => realFonts.load(spec),
            ready: deferredReady,
          }),
        });
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
          if (this.canvas && this.canvas.width === 760 && this.canvas.height === 440 && firstDrawSawFontsReady === null) {
            firstDrawSawFontsReady = fontsReadyResolved;
          }
          return origFillText.call(this, text, x, y, maxWidth);
        };
        try {
          const sampleView = rules.getViewModel(window.__GA__.state(), 'zh');
          await endUi.generateAndShareResultPng(sampleView, 'zh');
        } finally {
          CanvasRenderingContext2D.prototype.fillText = origFillText;
          delete document.fonts;
        }

        // 2. Verify CJK (zh), EN, and RU Intl.Segmenter wrapping on real Canvas 2D metrics
        const probeCanvas = document.createElement('canvas');
        probeCanvas.width = 760;
        probeCanvas.height = 440;
        const pctx = probeCanvas.getContext('2d');
        const rootStyles = window.getComputedStyle(document.documentElement);
        const uiFont = rootStyles.getPropertyValue('--ga-ui-font').trim();
        const monoFont = rootStyles.getPropertyValue('--ga-mono-font').trim();
        pctx.font = `600 14.5px ${uiFont}`;

        const zhNoSpaces = '每日词条：严格模式要求每次构建后必须通过更严苛的审查清单并且保持零债务';
        const zhLinesFit = endUi.wrapCanvasText(pctx, zhNoSpaces, 340, 2, 'zh');
        const zhLinesOverflow = endUi.wrapCanvasText(pctx, `${zhNoSpaces}以及完整覆盖核心边界与回归测试`, 240, 2, 'zh');
        const zhSlash = '词条：“严格 /implement-spec 每次构建必须先过审查清单再提交上线”';
        const zhSlashLines = endUi.wrapCanvasText(pctx, zhSlash, 260, 2, 'zh');
        const enText = 'Modifier: Strict /code-review requires every /implement-spec build to stay cleanly inside the smart zone';
        const enLines = endUi.wrapCanvasText(pctx, enText, 360, 2, 'en');
        const ruText = 'Модификатор: строгий /code-review требует прогонять каждый /implement-spec без долгов и переполнения';
        const ruLines = endUi.wrapCanvasText(pctx, ruText, 380, 2, 'ru');

        const measureLines = (lines) => lines.map((line) => ({
          line,
          width: Math.ceil(pctx.measureText(line).width),
        }));

        // 3. Verify 4, 5, and 10 synergies in EN/ZH/RU with real Release Pass PNG export + zero clipping
        const allSynergyIds = [
          'tdd_seams',
          'double_review',
          'subagent_pool',
          'deep_modules',
          'spec_fanout',
          'monorepo_steroids',
          'async_senior',
          'yolo_deploy',
          'fresh_glossary',
          'smart_compact',
        ];
        const synergyChecks = [];

        for (const loc of ['en', 'zh', 'ru']) {
          await i18n.loadLocale(loc);
          for (const count of [4, 5, 10]) {
            const runState = rules.default.makeRunState(4242, { rand: () => 0.5 }, { personaId: 'matt', locale: loc });
            runState.shelf.retroChips = allSynergyIds.slice(0, count);
            runState.run.completedNodes = [0, 1, 2, 3, 4];
            runState.status = 'won';
            const runView = rules.getViewModel(runState, loc);

            const labels = runView.synergies.map((s) => s.name);
            const layout = endUi.layoutSynergyPills(pctx, labels, {
              maxWidth: 484,
              maxRows: 2,
              fontFamily: uiFont,
              locale: loc,
            });

            const draws = [];
            const prevFill = CanvasRenderingContext2D.prototype.fillText;
            CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
              if (this.canvas && this.canvas.width === 760 && this.canvas.height === 440) {
                draws.push({
                  text: String(text || ''),
                  x,
                  y,
                  width: this.measureText(String(text || '')).width,
                  font: this.font,
                  textAlign: this.textAlign,
                });
              }
              return prevFill.call(this, text, x, y, maxWidth);
            };
            const beforeBlobs = window.__capturedBlobs.length;
            let status;
            try {
              status = await endUi.generateAndShareResultPng(runView, loc);
            } finally {
              CanvasRenderingContext2D.prototype.fillText = prevFill;
            }
            const blob = window.__capturedBlobs[beforeBlobs];
            const buf = blob ? await blob.arrayBuffer() : new ArrayBuffer(0);
            const bytes = new Uint8Array(buf);
            const dv = new DataView(buf);

            synergyChecks.push({
              loc,
              count,
              status,
              pngWidth: bytes.length >= 24 ? dv.getUint32(16, false) : 0,
              pngHeight: bytes.length >= 24 ? dv.getUint32(20, false) : 0,
              pngSize: bytes.length,
              labelsCount: labels.length,
              visibleSynergyCount: layout.visibleSynergyCount,
              overflowCount: layout.overflowCount,
              rowCount: layout.rowCount,
              maxPillRight: Math.max(0, ...layout.pills.map((p) => p.x + p.width)),
              pillTexts: layout.pills.map((p) => p.text),
              drawnTexts: draws.map((d) => d.text),
              detailDrawsOutOfBounds: draws.filter((d) => (
                d.textAlign === 'left'
                && d.y >= 202
                && d.y <= 344
                && (d.x < 50 || d.x + d.width > 540)
              )),
              anyIBM: draws.some((d) => /IBM Plex Mono/i.test(d.font)),
              hasJetBrains: draws.some((d) => /JetBrains Mono/i.test(d.font)),
            });
          }
        }

        return {
          uiFont,
          monoFont,
          firstDrawSawFontsReady,
          zhLinesFit: measureLines(zhLinesFit),
          zhLinesOverflow: measureLines(zhLinesOverflow),
          zhSlashLines: measureLines(zhSlashLines),
          enLines: measureLines(enLines),
          ruLines: measureLines(ruLines),
          synergyChecks,
        };
      });

      // Assert font tokens & document.fonts.ready gate
      assert.match(results.monoFont, /JetBrains Mono/i, `tokens.css --ga-mono-font must use JetBrains Mono: ${results.monoFont}`);
      assert.match(results.monoFont, /PingFang SC/i, `tokens.css --ga-mono-font must include CJK fallback: ${results.monoFont}`);
      assert.equal(results.firstDrawSawFontsReady, true, 'generateAndShareResultPng must await document.fonts.ready before drawing');

      // Assert CJK zh wrapping without premature truncation & kinsoku hygiene
      assert.equal(results.zhLinesFit.length, 2, `zh text should wrap across 2 lines: ${JSON.stringify(results.zhLinesFit)}`);
      assert.equal(results.zhLinesFit.join('').includes('…'), false, `zh text that fits 2 lines must not prematurely truncate: ${JSON.stringify(results.zhLinesFit)}`);
      for (const item of results.zhLinesFit) {
        assert.ok(item.width <= 340, `zh wrapped line "${item.line}" (${item.width}px) exceeded 340px`);
      }
      assert.equal(/^[,.;:!?，。、；：！？）》」』】]/.test(results.zhLinesFit[1].line), false, `zh line 2 must not start with closing punctuation: "${results.zhLinesFit[1].line}"`);

      assert.equal(results.zhLinesOverflow.length, 2, 'overflowing zh text must cap at maxLines=2');
      assert.ok(results.zhLinesOverflow[1].line.endsWith('…'), `overflowing zh line 2 must end with ellipsis: "${results.zhLinesOverflow[1].line}"`);
      for (const item of results.zhLinesOverflow) {
        assert.ok(item.width <= 240, `overflowing zh line "${item.line}" (${item.width}px) exceeded 240px`);
      }

      assert.ok(
        results.zhSlashLines.some((item) => item.line.includes('/implement-spec')),
        `zh wrapping must keep /implement-spec intact: ${JSON.stringify(results.zhSlashLines)}`,
      );
      assert.ok(
        results.enLines.some((item) => item.line.includes('/code-review')),
        `en wrapping must keep /code-review intact: ${JSON.stringify(results.enLines)}`,
      );
      assert.ok(
        results.ruLines.some((item) => item.line.includes('/code-review')),
        `ru wrapping must keep /code-review intact: ${JSON.stringify(results.ruLines)}`,
      );
      for (const item of results.enLines) assert.ok(item.width <= 360, `en wrapped line exceeded 360px: ${JSON.stringify(item)}`);
      for (const item of results.ruLines) assert.ok(item.width <= 380, `ru wrapped line exceeded 380px: ${JSON.stringify(item)}`);

      // Assert 4/5/7 synergy pills + explicit "+N" overflow badge across EN/ZH/RU
      for (const c of results.synergyChecks) {
        const tag = `${c.loc}/${c.count}syn`;
        assert.equal(c.status, 'downloaded', `${tag}: generateAndShareResultPng must succeed`);
        assert.equal(c.pngWidth, 760, `${tag}: PNG width must be 760`);
        assert.equal(c.pngHeight, 440, `${tag}: PNG height must be 440`);
        assert.ok(c.pngSize > 4000, `${tag}: PNG unexpectedly small (${c.pngSize} bytes)`);
        assert.equal(c.anyIBM, false, `${tag}: must never reference IBM Plex Mono`);
        assert.equal(c.hasJetBrains, true, `${tag}: must render mono line with JetBrains Mono`);
        assert.ok(c.rowCount >= 1 && c.rowCount <= 2, `${tag}: pills must fit within 2 rows, got ${c.rowCount}`);
        assert.ok(c.maxPillRight <= 484, `${tag}: pills overflowed 484px box (${c.maxPillRight}px)`);
        assert.deepEqual(c.detailDrawsOutOfBounds, [], `${tag}: detail text clipped outside card: ${JSON.stringify(c.detailDrawsOutOfBounds)}`);
        assert.equal(c.visibleSynergyCount + c.overflowCount, c.count, `${tag}: visible + overflow must equal total synergies (no silent drops)`);

        if (c.loc === 'zh') {
          assert.match(c.pillTexts.join(' '), HAN_RE, `${tag}: zh synergy pills must render Simplified Chinese`);
        } else if (c.loc === 'ru') {
          assert.match(c.pillTexts.join(' '), CYRILLIC_RE, `${tag}: ru synergy pills must render Cyrillic`);
        } else {
          assert.equal(CYRILLIC_RE.test(c.pillTexts.join(' ')), false, `${tag}: en synergy pills must not leak Cyrillic`);
          assert.equal(HAN_RE.test(c.pillTexts.join(' ')), false, `${tag}: en synergy pills must not leak Han characters`);
        }

        if (c.count <= 5) {
          assert.equal(c.overflowCount, 0, `${tag}: all ${c.count} synergies must render cleanly without overflow, got pills=${JSON.stringify(c.pillTexts)}`);
          assert.equal(c.visibleSynergyCount, c.count, `${tag}: all ${c.count} pills must be visible`);
        } else {
          assert.ok(c.overflowCount >= 1, `${tag}: ${c.count} synergies must trigger explicit +N overflow badge, got pills=${JSON.stringify(c.pillTexts)}`);
          const expectedBadge = `+${c.overflowCount}`;
          assert.ok(c.pillTexts.includes(expectedBadge), `${tag}: pill layout must include explicit "${expectedBadge}" badge`);
          assert.ok(c.drawnTexts.includes(expectedBadge), `${tag}: canvas must draw explicit "${expectedBadge}" badge`);
        }
      }

      await assertLayoutHygiene(page, 'daily-release-pass-deep-checks', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'zh', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }
  console.log('✓ daily-share-and-release-pass (EN/ZH/RU Share Card + 760x440 Canvas PNG, JetBrains Mono + CJK wrap + 4/5/10 synergy pills)');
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

// 6. M4 UX Polish: locale formatDate everywhere, Archive Day HUD badge & note, readable >=12px Archive cards,
//    Daily victory celebration parity, and 390x844 RU mobile top-bar hygiene
export async function dailyUxPolishM4(browser) {
  const RAW_ISO_RE = /\b20\d{2}-\d{2}-\d{2}\b/;
  const RAW_SHORT_RE = /\b\d{2}-\d{2}\b/;

  // 6A. Past Archive Day across EN/ZH/RU on 390x844 mobile: Archive Day HUD badge & note, formatted dates, >=12px Archive cards, zero RU button clip
  for (const [lang, expectedBadge] of [['en', 'Archive Day'], ['zh', '往期补玩'], ['ru', 'Архивный день']]) {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=${lang}`,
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
      await page.waitForSelector('#archive-day-pill:not([hidden])');

      const hud = await page.evaluate(() => {
        const shiftPill = document.getElementById('shift-pill')?.textContent?.trim() || '';
        const archivePill = document.getElementById('archive-day-pill')?.textContent?.trim() || '';
        const archiveNote = document.querySelector('#daily-mod-banner .daily-archive-note')?.textContent?.trim() || '';
        const hintBtn = document.getElementById('hint-btn');
        return {
          shiftPill,
          archivePill,
          archiveNote,
          hintClipped: Boolean(hintBtn && hintBtn.scrollWidth > hintBtn.clientWidth + 1),
        };
      });
      assert.equal(hud.archivePill, expectedBadge, `${lang}: #archive-day-pill must display "${expectedBadge}"`);
      assert.ok(hud.archiveNote.length > 10, `${lang}: .daily-archive-note must explain streak & autosave semantics`);
      assert.equal(RAW_ISO_RE.test(hud.shiftPill), false, `${lang}: #shift-pill must use locale formatDate, not raw YYYY-MM-DD: ${hud.shiftPill}`);
      assert.equal(RAW_ISO_RE.test(hud.archiveNote), false, `${lang}: .daily-archive-note must use locale formatDate, not raw YYYY-MM-DD: ${hud.archiveNote}`);
      assert.equal(hud.hintClipped, false, `${lang}: 390px mobile #hint-btn must not clip horizontally`);

      // Open Modes Modal -> verify formatted dates & >=12px readable Archive cards
      await page.locator('#modes-btn').tap();
      await page.waitForSelector('#modes-daily-archive .archive-day-btn');
      const archiveMetrics = await page.evaluate(() => {
        const badge = document.querySelector('#modes-modal .mode-daily .mode-card-badge')?.textContent?.trim() || '';
        const desc = document.querySelector('#modes-modal .mode-daily p')?.textContent?.trim() || '';
        const cards = [...document.querySelectorAll('#modes-daily-archive .archive-day-btn')].map((btn) => {
          const dateEl = btn.querySelector('.archive-day-date');
          const modEl = btn.querySelector('.archive-day-mod');
          const stEl = btn.querySelector('.archive-day-status');
          return {
            dataDate: btn.dataset.dailyDate || '',
            dateText: dateEl?.textContent?.trim() || '',
            dateSize: parseFloat(window.getComputedStyle(dateEl).fontSize),
            modSize: parseFloat(window.getComputedStyle(modEl).fontSize),
            statusSize: parseFloat(window.getComputedStyle(stEl).fontSize),
            height: Math.round(btn.getBoundingClientRect().height),
          };
        });
        return { badge, desc, cards };
      });
      assert.equal(RAW_ISO_RE.test(archiveMetrics.badge), false, `${lang}: Modes daily badge must use formatDate: ${archiveMetrics.badge}`);
      assert.equal(RAW_ISO_RE.test(archiveMetrics.desc), false, `${lang}: Modes daily desc must use formatDate: ${archiveMetrics.desc}`);
      assert.equal(archiveMetrics.cards.length, 7);
      for (const c of archiveMetrics.cards) {
        assert.match(c.dataDate, /^\d{4}-\d{2}-\d{2}$/, `${lang}: data-daily-date must remain machine ISO`);
        assert.equal(RAW_ISO_RE.test(c.dateText), false, `${lang}: Archive date label must not be raw ISO: ${c.dateText}`);
        assert.equal(RAW_SHORT_RE.test(c.dateText), false, `${lang}: Archive date label must not be raw MM-DD: ${c.dateText}`);
        assert.ok(c.dateSize >= 12, `${lang}: .archive-day-date must be >= 12px, got ${c.dateSize}px`);
        assert.ok(c.modSize >= 12, `${lang}: .archive-day-mod must be >= 12px, got ${c.modSize}px`);
        assert.ok(c.statusSize >= 12, `${lang}: .archive-day-status must be >= 12px, got ${c.statusSize}px`);
        assert.ok(c.height >= 44, `${lang}: mobile .archive-day-btn must be >= 44px tall, got ${c.height}px`);
      }

      await assertLayoutHygiene(page, `m4-daily-archive-mobile-${lang}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });
      await page.locator('#modes-close').tap();
      await page.waitForFunction(() => document.getElementById('modes-modal')?.hidden === true);

      // Win Daily Grill (with the winning move executed via real UI click/tap to verify victory celebrations)
      for (let step = 0; step < 120; step += 1) {
        const snap = await page.evaluate(() => {
          const debrief = document.getElementById('debrief-modal');
          if (debrief && !debrief.hidden) document.getElementById('debrief-close')?.click();
          return {
            state: window.__GA__.state(),
            legal: window.__GA__.legalActions(),
            status: window.__GA__.status(),
          };
        });
        if (snap.status !== 'playing') break;
        const actionId = chooseOptimalAction(observe(snap.state), snap.legal, { mode: 'optimal' });
        // Click via real UI on stage 2 (where the winning move occurs) so stepAction/uiCtx fires full VFX + audio
        if ((snap.state.stagesCleared || 0) >= 1) {
          const clickedUi = await page.evaluate((id) => {
            const btn = [...document.querySelectorAll(`[data-ga-action="${CSS.escape(id)}"]`)]
              .find((el) => !el.disabled && el.offsetWidth > 0 && el.offsetHeight > 0);
            if (!btn) return false;
            btn.click();
            const confirmBtn = document.getElementById('mobile-confirm-play');
            if (confirmBtn && !confirmBtn.hidden && !confirmBtn.disabled) confirmBtn.click();
            return true;
          }, actionId);
          if (!clickedUi) {
            await page.evaluate((id) => window.__GA__.step(id), actionId);
          }
        } else {
          await page.evaluate((id) => window.__GA__.step(id), actionId);
        }
      }
      await page.waitForSelector('#end:not([hidden])');
      const endCheck = await page.evaluate(() => ({
        status: window.__GA__.status(),
        archetype: document.getElementById('end-archetype')?.textContent?.trim() || '',
        celebrating: document.getElementById('end')?.classList.contains('is-celebrating'),
        hasConfettiCanvas: Boolean(document.querySelector('#end .fx-confetti')),
        vfxEvent: window.__GA_VFX__?.lastEvent?.type || null,
        soundCue: window.__GA_SOUND__?.lastCueKind || null,
      }));
      assert.equal(endCheck.status, 'won');
      assert.equal(RAW_ISO_RE.test(endCheck.archetype), false, `${lang}: Daily End Modal archetype must use formatDate: ${endCheck.archetype}`);
      assert.equal(endCheck.celebrating, true, `${lang}: Daily victory must trigger playVictory (is-celebrating)`);
      assert.equal(endCheck.hasConfettiCanvas, true, `${lang}: Daily victory must render celebrate() confetti canvas`);
      assert.equal(endCheck.vfxEvent, 'won', `${lang}: Daily victory must trigger vfxEngine victory burst`);
      assert.equal(endCheck.soundCue, 'won', `${lang}: Daily victory must play won cue`);

      // Verify Release Pass PNG canvas draws locale-formatted date (not raw YYYY-MM-DD)
      const passCanvasTexts = await page.evaluate(async () => {
        const texts = [];
        const origFillText = CanvasRenderingContext2D.prototype.fillText;
        const origCreateObjUrl = URL.createObjectURL;
        const origRevokeObjUrl = URL.revokeObjectURL;
        CanvasRenderingContext2D.prototype.fillText = function patchedFillText(text, ...rest) {
          texts.push(String(text));
          return origFillText.call(this, text, ...rest);
        };
        URL.createObjectURL = () => 'blob:mock-release-pass';
        URL.revokeObjectURL = () => {};
        const origClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = () => {};
        try {
          const { generateAndShareResultPng } = await import('./end-modal-ui.js');
          const { getViewModel } = await import('./rules.js');
          const view = getViewModel(window.__GA__.state(), document.documentElement.lang);
          await generateAndShareResultPng(view, document.documentElement.lang);
        } finally {
          CanvasRenderingContext2D.prototype.fillText = origFillText;
          URL.createObjectURL = origCreateObjUrl;
          URL.revokeObjectURL = origRevokeObjUrl;
          HTMLAnchorElement.prototype.click = origClick;
        }
        return texts;
      });
      const joinedPassTexts = passCanvasTexts.join(' | ');
      assert.ok(passCanvasTexts.length >= 4, `${lang}: Release Pass canvas must draw text lines`);
      assert.equal(RAW_ISO_RE.test(joinedPassTexts), false, `${lang}: Release Pass PNG must use formatDate, not raw YYYY-MM-DD: ${joinedPassTexts}`);
    } finally {
      await ctx.close();
    }
  }

  // 6B. Today's live Daily must NOT show Archive Day badge/note
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&lang=en&fast=1`,
    });
    try {
      await page.waitForSelector('#daily-mod-banner:not([hidden])');
      const liveCheck = await page.evaluate(() => ({
        archivePillHidden: Boolean(document.getElementById('archive-day-pill')?.hidden),
        hasArchiveNote: Boolean(document.querySelector('#daily-mod-banner .daily-archive-note')),
      }));
      assert.equal(liveCheck.archivePillHidden, true, 'Live today Daily must keep #archive-day-pill hidden');
      assert.equal(liveCheck.hasArchiveNote, false, 'Live today Daily must not render .daily-archive-note');

      await assertLayoutHygiene(page, 'm4-daily-live-no-archive-badge', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ daily-ux-polish-m4 (locale formatDate everywhere, Archive Day HUD badge/note, >=12px Archive cards, Daily victory celebration parity)');
}

// 7. Wave M5: Skill Codex lessonReview, Skill Mastery persistence & Duel isolation in Daily Grill
export async function dailyCodexLessonReviewAndMastery(browser) {
  const RAW_ISO_RE = /\b\d{4}-\d{2}-\d{2}\b/;

  // 7A. Live Daily Grill: lessonReview in Codex + End Modal, and Mastery persistence across EN/ZH/RU
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=en&fast=1`,
    });
    try {
      await page.waitForSelector('#daily-mod-banner:not([hidden])');
      await page.waitForSelector('#hand-cards .playing-card');

      // Trigger a genuine reviewable mistake on Daily Stage 1 without state hacks
      const dailyMistake = await page.evaluate(() => {
        const reviewable = new Set([
          'clearTooEarly', 'clearLostThread', 'clearLostThreadCompact', 'tacticalTornado',
          'clearWipedGrillMe', 'offRepoUseGrillMe', 'clearWipedRedTest', 'needDiagnose',
          'compactEarly', 'misalignment', 'needHandoffFirst', 'needHandoffBack', 'uiFogBlocked',
          'needSpecFirst', 'needSpecAndTickets', 'needTicketsFirst', 'ticketsRepeated',
          'needClearBetweenTickets', 'useImplementForSingle', 'wayfinderNeedClear', 'needWayfinder',
        ]);
        const probeOrder = ['implement', 'implement-spec', 'to-tickets', 'to-spec', 'prototype', 'compact', 'clear'];
        const legalIds = new Set(window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a?.id)));
        for (const act of probeOrder) {
          if (!legalIds.has(act)) continue;
          const snap = window.__GA__.snapshot();
          window.__GA__.step(act);
          const last = window.__GA__.state().runLog?.at(-1);
          if (last && last.ok === false && reviewable.has(last.notice)) {
            return { act, notice: last.notice };
          }
          window.__GA__.restore(snap);
        }
        return null;
      });
      assert.ok(dailyMistake, 'Daily Stage 1 must allow triggering a genuine reviewable mistake');

      // Open Skill Codex -> verify live lessonReview renders cleanly across EN/ZH/RU
      await page.click('#codex-btn');
      await page.waitForSelector('#codex-modal:not([hidden])');
      await page.waitForSelector('#book-page .book-review summary');
      const summaryEn = (await page.textContent('#book-page .book-review summary'))?.trim() || '';
      assert.ok(summaryEn.includes('Worth revisiting'), `EN Daily lessonReview summary mismatch: ${summaryEn}`);
      assert.equal(/\bStage 10\b/.test(summaryEn), false, `Daily lessonReview must not display misleading Stage 10: ${summaryEn}`);

      await page.click('#book-page .book-review summary');
      await page.waitForSelector('#book-page .book-review [data-book^="lesson/"]');

      for (const loc of ['zh', 'ru', 'en']) {
        await switchLocale(page, loc, '#codex-locale-btn');
        const reviewText = (await page.innerText('#book-page .book-review'))?.trim() || '';
        assert.ok(reviewText.length > 12, `${loc}: Daily lessonReview body must be non-empty`);
        assert.equal(/Stage 10|Этап\s*10|第\s*10\s*关/.test(reviewText), false, `${loc}: Daily review must not show Stage 10: ${reviewText}`);
        if (loc === 'zh') {
          assert.match(reviewText, HAN_RE, `ZH Daily lessonReview must render Chinese: ${reviewText}`);
          assert.equal(CYRILLIC_RE.test(reviewText), false, `ZH Daily lessonReview leaked Cyrillic: ${reviewText}`);
        } else if (loc === 'ru') {
          assert.match(reviewText, CYRILLIC_RE, `RU Daily lessonReview must render Russian: ${reviewText}`);
        } else {
          assert.equal(CYRILLIC_RE.test(reviewText), false, `EN Daily lessonReview leaked Cyrillic: ${reviewText}`);
        }
        await assertLayoutHygiene(page, `daily-m5-codex-review-${loc}`, {
          consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
        });
      }

      // Navigate to the linked 3-panel comic and back
      await page.click('#book-page .book-review [data-book^="lesson/"]');
      await page.waitForSelector('.book-comic article');
      assert.equal(await page.locator('.book-comic article').count(), 3);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#book-page .book-review');
      await page.click('#codex-done-btn');
      await page.waitForFunction(() => document.getElementById('codex-modal')?.hidden === true);

      // Finish both stages of the Daily Grill cleanly
      const endSnap = await playDailyToEnd(page);
      assert.equal(endSnap.status, 'won', 'Daily Grill must complete in victory');
      await page.waitForSelector('#end:not([hidden])');
      await page.waitForSelector('#end-debrief .book-review summary');

      // Verify Skill Mastery persisted to skill-grill-mastery-v1 with daily:<date>:s1/s2 tokens
      const masteryRaw = await page.evaluate(() => localStorage.getItem('skill-grill-mastery-v1'));
      assert.ok(masteryRaw, 'Daily completion must persist skill-grill-mastery-v1');
      const masteryData = JSON.parse(masteryRaw);
      const pilotSkills = ['clear', 'grill', 'handoff'];
      const dailyTokens = pilotSkills
        .flatMap((id) => masteryData.skills?.[id]?.applied || [])
        .filter((tok) => typeof tok === 'string' && tok.startsWith(`daily:${FIXED_DAILY_DATE}:s`));
      assert.ok(dailyTokens.length >= 1, `Expected daily:${FIXED_DAILY_DATE}:sN mastery marks, got ${JSON.stringify(masteryData)}`);
      const masteredIds = pilotSkills.filter((id) => (masteryData.skills?.[id]?.solo?.length || 0) >= 2);
      const appliedIds = pilotSkills.filter((id) => (masteryData.skills?.[id]?.applied?.length || 0) >= 1);
      assert.ok(appliedIds.length >= 1, `Expected >=1 pilot skill with mastery progress in Daily Grill, got ${JSON.stringify(masteryData)}`);

      // Re-open Daily page in same context (keeping localStorage) and verify Skill Codex status + Mastery collection across EN/ZH/RU
      await page.goto(`${BASE_URL}/?mode=daily&date=${FIXED_DAILY_DATE}&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.click('#codex-btn');
      await page.waitForSelector('#codex-modal:not([hidden])');

      const checkId = masteredIds[0] || appliedIds[0];
      const expectMastered = masteredIds.length > 0;
      const badgeEn = (await page.textContent(`.codex-card[data-codex-id="${checkId}"] .codex-badge.seen`))?.trim() || '';
      assert.equal(badgeEn, expectMastered ? 'Mastered' : 'Applied', `EN Codex badge mismatch for ${checkId}: "${badgeEn}"`);

      await page.click('#book-tools [data-book="collection"]');
      await page.waitForSelector('#book-page .book-tiles article');
      for (const [loc, expectedMastered, expectedApplied] of [
        ['zh', '已精通', '已用过'],
        ['ru', 'Освоено', 'Применено'],
        ['en', 'Mastered', 'Applied'],
      ]) {
        await switchLocale(page, loc, '#codex-locale-btn');
        const tilesText = (await page.innerText('#book-page .book-tiles'))?.trim() || '';
        const expectedMark = expectMastered ? expectedMastered : expectedApplied;
        assert.ok(tilesText.toLowerCase().includes(expectedMark.toLowerCase()), `${loc}: Daily Mastery tiles missing "${expectedMark}": ${tilesText}`);
        assert.equal(/daily:/.test(tilesText), false, `${loc}: Daily Mastery tiles leaked raw daily: token: ${tilesText}`);
        assert.equal(RAW_ISO_RE.test(tilesText), false, `${loc}: Daily Mastery tiles leaked raw ISO date: ${tilesText}`);
        await assertLayoutHygiene(page, `daily-m5-codex-mastery-${loc}`, {
          consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
        });
      }
    } finally {
      await ctx.close();
    }
  }

  // 7B. Duel session (?challenge=) must NOT corrupt permanent skill-grill-mastery-v1
  {
    const info = getDailyInfo(FIXED_DAILY_DATE);
    const payload = encodeDuelPayload({
      mode: 'daily',
      date: FIXED_DAILY_DATE,
      dayNumber: info.dayNumber,
      modifierId: info.modifier.id,
      score: 400,
      rank: 'A',
      hp: 95,
    });

    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?challenge=${payload}&lang=en&fast=1`,
    });
    try {
      await page.waitForSelector('#duel-challenge-banner:not([hidden])');
      const endSnap = await playDailyToEnd(page);
      assert.equal(endSnap.status, 'won');
      const duelMastery = await page.evaluate(() => localStorage.getItem('skill-grill-mastery-v1'));
      assert.equal(duelMastery, null, `Duel challenge must not write skill-grill-mastery-v1, got ${duelMastery}`);
      await assertLayoutHygiene(page, 'daily-m5-duel-mastery-isolated', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ daily-codex-lesson-review-and-mastery (Stage 1 lessonReview, skill-grill-mastery-v1 persistence, EN/ZH/RU Codex Mastery, Duel isolation)');
}

// 8. Issue #34: Doomed 1h off-path Daily Ask Matt L2 deadline guidance (EN/ZH/RU) + 6h debt S-rank recovery
export async function dailyIssue34DeadlineAndDebt(browser) {
  // 8A. Doomed 1h off-path Daily position explains deadline & retry/rollback instead of recommending /implement into Tornado
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=2026-01-03&lang=en&fast=1`,
    });
    try {
      await page.waitForSelector('#hand-cards .playing-card');
      await page.evaluate(() => {
        const s = window.__GA__.state();
        s.hoursLeft = 1;
        s.turnsLeft = 1;
        s.contextK = 132;
        s.tokens = 132;
        s.stack = [{
          id: 'doomed-e2e-1',
          kind: 'task',
          msgKey: 'stack_daily_friday_95k',
          tokensK: 132,
          noise: false,
          jargon: false,
          ephemeral: true,
          compacted: false,
          clarified: false,
        }];
        s.mission.grilled = true;
        s.mission.jargonFog = false;
        s.mission.jargonCleared = true;
        s.mission.multiTicket = false;
        window.__GA__.restore(s);
      });

      for (const loc of ['en', 'zh', 'ru']) {
        if (loc !== 'en') await switchLocale(page, loc, '#locale-btn');
        await page.click('#hint-btn');
        await page.waitForSelector('#news-consequence:not(:empty)');
        const hintCheck = await page.evaluate(() => ({
          highlighted: document.querySelector('#hand-cards .playing-card.is-hint')?.dataset?.gaAction || null,
          text: document.getElementById('news-consequence')?.textContent?.trim() || '',
          stamp: document.getElementById('news-stamp')?.textContent?.trim() || '',
        }));
        assert.equal(hintCheck.highlighted, null, `${loc}: doomed 1h Daily L2 must not highlight /implement (got ${hintCheck.highlighted})`);
        assert.ok(hintCheck.text.includes('1') && !hintCheck.text.includes('{left}'), `${loc}: doomed 1h Daily L2 must explain 1h deadline: ${hintCheck.text}`);
        await assertLayoutHygiene(page, `daily-issue34-doomed-${loc}`, {
          consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
        });
      }
    } finally {
      await ctx.close();
    }
  }

  // 8B. 6h debt date 2026-06-04 completes cleanly with S-rank
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openDailyPage(browser, {
      url: `${BASE_URL}/?mode=daily&date=2026-06-04&lang=en&fast=1`,
    });
    try {
      const endSnap = await playDailyToEnd(page);
      assert.equal(endSnap.status, 'won');
      await page.waitForSelector('#end:not([hidden])');
      const rank = await page.evaluate(() => document.getElementById('end-rank-stamp')?.dataset?.rank || '');
      assert.equal(rank, 'S', `2026-06-04 must recover to S-rank in E2E (got ${rank})`);
      await assertLayoutHygiene(page, 'daily-issue34-debt-s-rank-en', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ daily-issue34-deadline-and-debt (doomed 1h L2 EN/ZH/RU guidance + 2026-06-04 S-rank recovery)');
}

const SUITES = [
  { name: 'daily-smoke', fn: dailySmoke },
  { name: 'daily-modifiers-matrix', fn: dailyModifiersMatrix },
  { name: 'daily-archive-7days', fn: dailyArchiveSevenDays },
  { name: 'daily-cross-language-duels', fn: dailyCrossLanguageDuels },
  { name: 'daily-share-and-release-pass', fn: dailyShareCardAndReleasePass },
  { name: 'daily-mobile-and-locales', fn: dailyMobileAndLocalesHygiene },
  { name: 'daily-ux-polish-m4', fn: dailyUxPolishM4 },
  { name: 'daily-codex-lesson-review-and-mastery', fn: dailyCodexLessonReviewAndMastery },
  { name: 'daily-issue34-deadline-and-debt', fn: dailyIssue34DeadlineAndDebt },
];

export async function dailyE2eSuite(browser, options = {}) {
  const { filter = '', smokeOnly = false } = options;
  const targets = smokeOnly
    ? SUITES.filter((s) => s.name === 'daily-smoke')
    : SUITES.filter((s) => !filter || s.name.toLowerCase().includes(filter.toLowerCase()) || new RegExp(filter, 'i').test(s.name));

  assert.ok(targets.length > 0, `No daily.e2e suites matched filter "${filter}"`);
  for (const suite of targets) {
    await withSuiteArtifacts(suite.name, () => suite.fn(browser));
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
