import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { BASE_URL, createGamePage } from './e2e-helper.mjs';
import { observe } from '../public/play/rules.js';
import { chooseOptimalAction } from '../public/play/solver.js';

const CYRILLIC_RE = /[А-Яа-яЁё]/;
const HAN_RE = /\p{Script=Han}/u;

function parseArgs(argv = process.argv.slice(2)) {
  let filter = '';
  let smokeOnly = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--smoke') {
      smokeOnly = true;
    } else if (arg.startsWith('--filter=')) {
      filter = arg.slice('--filter='.length).trim();
    } else if (arg === '--filter' && argv[i + 1]) {
      filter = String(argv[++i]).trim();
    }
  }
  return { filter, smokeOnly };
}

async function openRunPage(browser, {
  url,
  viewport = { width: 1280, height: 800 },
  mobile = false,
  meta = null,
} = {}) {
  const ctxOpts = mobile
    ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : {};
  const { ctx, page } = await createGamePage(browser, viewport, ctxOpts);
  const consoleErrors = [];
  const pageErrors = [];
  const failedResources = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });
  page.on('response', (res) => {
    if (res.url().startsWith(BASE_URL) && res.status() >= 400) {
      failedResources.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.addInitScript((seedMeta) => {
    localStorage.setItem('skill_grill_tour_seen_v1', '1');
    if (!localStorage.getItem('skill-grill-meta-v1')) {
      const baseMeta = {
        seenSideModeBridge: ['run', 'daily', 'boss'],
        ...(seedMeta || {}),
      };
      localStorage.setItem('skill-grill-meta-v1', JSON.stringify(baseMeta));
    }
  }, meta);

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__GA_READY__ === true);
  await page.evaluate(() => {
    const bridge = document.getElementById('side-mode-bridge-modal');
    if (bridge && !bridge.hidden) document.getElementById('side-mode-bridge-go')?.click();
    const comic = document.getElementById('comic-overlay');
    if (comic && !comic.hidden) document.getElementById('comic-skip')?.click();
  });
  await page.evaluate(() => document.fonts?.ready);
  return { ctx, page, consoleErrors, pageErrors, failedResources };
}

async function assertLayoutHygiene(page, label, {
  consoleErrors,
  pageErrors,
  failedResources,
  expectedLang = null,
  checkLangPurity = false,
} = {}) {
  const metrics = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img')].filter((img) => {
      const style = window.getComputedStyle(img);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = img.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    await Promise.all(imgs.map((img) => (
      img.complete ? Promise.resolve() : new Promise((res) => { img.onload = res; img.onerror = res; })
    )));
    const brokenImages = imgs
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') || '(no-src)');
    return {
      lang: document.documentElement.lang,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      brokenImages,
      bodyText: document.body.innerText || '',
    };
  });

  if (expectedLang) {
    assert.equal(metrics.lang, expectedLang, `${label}: expected lang=${expectedLang}, got ${metrics.lang}`);
  }
  assert.deepEqual(consoleErrors, [], `${label}: console errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(pageErrors, [], `${label}: page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(failedResources, [], `${label}: failed resources: ${failedResources.join('; ')}`);
  assert.deepEqual(metrics.brokenImages, [], `${label}: broken visible images: ${metrics.brokenImages.join(', ')}`);
  assert.equal(metrics.overflowPx, 0, `${label}: horizontal overflow ${metrics.overflowPx}px (scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth})`);
  if (checkLangPurity && expectedLang === 'zh') {
    assert.match(metrics.bodyText, HAN_RE, `${label}: zh UI must render Simplified Chinese`);
  }
  if (checkLangPurity && expectedLang === 'en') {
    assert.equal(CYRILLIC_RE.test(metrics.bodyText), false, `${label}: en UI leaked Cyrillic`);
  }
}

async function switchLocale(page, targetLang, switcherSelector = '[data-ga-locale-switch]') {
  const btn = page.locator(`${switcherSelector} [data-lang-opt="${targetLang}"]`).first();
  await btn.click();
  await page.waitForFunction((l) => document.documentElement.lang === l, targetLang);
}

async function autoplayRunUntil(page, stopPredicate, { maxSteps = 220 } = {}) {
  for (let i = 0; i < maxSteps; i += 1) {
    const snap = await page.evaluate(() => {
      const debrief = document.getElementById('debrief-modal');
      if (debrief && !debrief.hidden) {
        document.getElementById('debrief-close')?.click();
      }
      return {
        state: window.__GA__.state(),
        legal: window.__GA__.legalActions(),
        status: window.__GA__.status(),
      };
    });
    if (stopPredicate(snap)) return snap;
    assert.ok(snap.legal && snap.legal.length > 0, `No legal actions at step ${i} (status=${snap.status}, phase=${snap.state?.run?.phase})`);
    const actionId = chooseOptimalAction(observe(snap.state), snap.legal, { mode: 'optimal' });
    assert.ok(actionId, `Solver returned null action at step ${i}`);
    const ok = await page.evaluate((id) => Boolean(window.__GA__.step(id)), actionId);
    assert.equal(ok, true, `window.__GA__.step(${actionId}) returned false at step ${i}`);
  }
  throw new Error(`autoplayRunUntil did not satisfy stopPredicate within ${maxSteps} steps`);
}

// Fast (~4s) desktop smoke path wired into npm run check (test:smoke:desktop)
export async function runSmoke(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
    url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
  });
  try {
    await page.waitForSelector('#run-map-panel:not([hidden])');
    const forkCount = await page.locator('#run-fork-grid .run-node-btn').count();
    assert.equal(forkCount, 2, 'run-smoke: Run Map must show 2 fork choices');
    await assertLayoutHygiene(page, 'run-smoke-map-en', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
    });

    await page.click('[data-ga-action="choose_node_0"]');
    await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
    await page.waitForSelector('#hand-cards .playing-card');

    const firstCard = page.locator('#hand-cards .playing-card:not([disabled])').first();
    await firstCard.click();
    await page.waitForFunction(() => window.__GA__.state().turn >= 1);

    const snapBefore = await page.evaluate(() => window.__GA__.snapshot());
    for (const loc of ['zh', 'ru', 'en']) {
      await switchLocale(page, loc, '#locale-btn');
      await assertLayoutHygiene(page, `run-smoke-table-${loc}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
      });
    }
    const snapAfter = await page.evaluate(() => window.__GA__.snapshot());
    assert.deepEqual(snapAfter, snapBefore, 'run-smoke: live EN->ZH->RU->EN switch must preserve exact state');
  } finally {
    await ctx.close();
  }
  console.log('✓ run-smoke (1280x800 Run Map -> fork -> move -> EN/ZH/RU hygiene, 0 errors)');
}

// 1. Run Map 3-tier layout, fork divergence, build bar disclosures, and EN/ZH/RU hygiene
export async function runMapAndForks(browser) {
  let fork0Scenario = '';
  let fork1Scenario = '';

  for (const lang of ['en', 'zh', 'ru']) {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=${lang}&fast=1`,
    });
    try {
      await page.waitForSelector('#run-map-panel:not([hidden])');
      const mapCheck = await page.evaluate(async () => {
        const imgs = [...document.querySelectorAll('#run-fork-grid img.run-node-art')];
        await Promise.all(imgs.map((img) => (
          img.complete ? Promise.resolve() : new Promise((res) => { img.onload = res; img.onerror = res; })
        )));
        const trackRect = document.getElementById('run-days-track').getBoundingClientRect();
        const forkRect = document.getElementById('run-fork-grid').getBoundingClientRect();
        const buildRect = document.getElementById('run-map-build-bar').getBoundingClientRect();
        const btns = [...document.querySelectorAll('#run-fork-grid .run-node-btn')];
        const cards = [...document.querySelectorAll('#run-fork-grid .run-node-card')];
        return {
          daySteps: document.querySelectorAll('#run-days-track .run-day-step').length,
          tierOrder: trackRect.bottom <= forkRect.top + 2 && forkRect.bottom <= buildRect.top + 2,
          arts: imgs.map((i) => ({
            src: i.getAttribute('src'),
            loading: i.getAttribute('loading'),
            w: i.naturalWidth,
            h: i.naturalHeight,
          })),
          primaryFlags: btns.map((b) => ({ act: b.dataset.gaAction, hasPrimary: b.hasAttribute('data-primary') })),
          forkMeta: cards.map((c) => ({
            hours: c.querySelector('.run-hours-pill')?.textContent?.trim() || '',
            retro: c.querySelector('.run-retro-pill')?.textContent?.trim() || '',
          })),
          buildHasGaButton: [...document.querySelectorAll('#run-map-build-bar .run-build-chip')]
            .some((b) => b.classList.contains('ga-button')),
          hasPersonaPortrait: Boolean(document.querySelector('#run-map-build-bar .run-build-avatar img')?.naturalWidth > 0),
        };
      });

      assert.equal(mapCheck.daySteps, 5, `${lang}: Day 1 Run Map must show 5 day steps`);
      assert.equal(mapCheck.tierOrder, true, `${lang}: Run Map tiers must stack Track < Forks < Build Bar`);
      assert.equal(mapCheck.arts.length, 2, `${lang}: Run Map must render 2 fork art banners`);
      for (const art of mapCheck.arts) {
        assert.match(art.src, /^assets\/run-map\/.+\.webp$/, `${lang}: unexpected run-map art src ${art.src}`);
        assert.equal(art.loading, 'lazy', `${lang}: run-map art must be lazy-loaded`);
        assert.ok(art.w > 0 && art.h > 0, `${lang}: broken run-map art ${art.src}`);
      }
      assert.deepEqual(mapCheck.primaryFlags, [
        { act: 'choose_node_0', hasPrimary: false },
        { act: 'choose_node_1', hasPrimary: false },
      ], `${lang}: fork buttons must have equal visual weight (no data-primary)`);
      for (const fm of mapCheck.forkMeta) {
        assert.match(fm.hours, /⏱\s*\d+/, `${lang}: fork card missing hours pill: ${fm.hours}`);
        assert.match(fm.retro, /\/retro/, `${lang}: fork card missing /retro pill: ${fm.retro}`);
      }
      assert.equal(mapCheck.buildHasGaButton, false, `${lang}: #run-map-build-bar chips must not use .ga-button`);
      assert.equal(mapCheck.hasPersonaPortrait, true, `${lang}: #run-map-build-bar must show persona portrait`);

      // Inspect interactive #run-map-build-bar chips and verify live locale refresh
      if (lang === 'en') {
        for (const kind of ['persona', 'files', 'guardrails']) {
          await page.click(`#run-map-build-bar .run-build-chip[data-run-build="${kind}"]`);
          await page.waitForFunction(() => !document.getElementById('card-info').hidden);
          const popText = (await page.textContent('#card-info'))?.trim() || '';
          assert.ok(popText.length > 5, `build-bar ${kind} must open #card-info`);
          if (kind !== 'guardrails') {
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => document.getElementById('card-info').hidden);
          }
        }
        await switchLocale(page, 'zh', '#locale-btn');
        const zhPop = await page.textContent('#card-info');
        assert.match(zhPop || '', HAN_RE, 'Pinned build-bar popover must refresh to ZH live');
        await switchLocale(page, 'en', '#locale-btn');
        await page.keyboard.press('Escape');
      }

      await assertLayoutHygiene(page, `run-map-${lang}-desktop`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });

      // Verify fork 0 vs fork 1 enter distinct nodes
      const pickAction = lang === 'ru' ? 'choose_node_1' : 'choose_node_0';
      await page.click(`[data-ga-action="${pickAction}"]`);
      await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
      await page.waitForSelector('#hand-cards .playing-card');
      const entered = await page.evaluate(() => ({
        phase: window.__GA__.state().run.phase,
        scenarioId: window.__GA__.state().mission.scenarioId,
      }));
      assert.equal(entered.phase, 'stage');
      if (lang === 'en') fork0Scenario = entered.scenarioId;
      if (lang === 'ru') fork1Scenario = entered.scenarioId;

      await assertLayoutHygiene(page, `run-table-${lang}-desktop`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  assert.ok(fork0Scenario && fork1Scenario, 'Both fork choices must enter valid scenarios');
  assert.notEqual(fork0Scenario, fork1Scenario, `Fork 0 (${fork0Scenario}) and Fork 1 (${fork1Scenario}) on seed 42 must branch to distinct scenarios`);
  console.log(`✓ run-map-and-forks (EN/ZH/RU 3-tier map, build-bar disclosures, fork divergence ${fork0Scenario} vs ${fork1Scenario})`);
}

// 2. Real end-to-end Overtime entry (NO state-injection shortcuts) -> Day 6 -> Finish Run
export async function runOvertimeEndToEnd(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
    url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
  });
  try {
    await page.waitForSelector('#run-map-panel:not([hidden])');
    // Genuinely play Days 1..5 through Friday Boss using the public solver (zero restore() shortcuts!)
    const otSnap = await autoplayRunUntil(
      page,
      ({ state }) => state.run?.phase === 'overtime_choice',
      { maxSteps: 220 },
    );
    assert.equal(otSnap.state.run.bossDefeated, true, 'Friday Boss must be defeated organically before Overtime choice');
    assert.equal(otSnap.state.run.completedNodes.length, 5, 'Exactly 5 completed nodes expected on first Overtime prompt');
    assert.equal(otSnap.state.run.overtimeDay, 0, 'Initial Overtime prompt must be after Day 5 (overtimeDay=0)');

    await page.waitForSelector('#overtime-modal:not([hidden])');
    const otModalEn = await page.evaluate(() => ({
      text: document.getElementById('overtime-modal')?.innerText || '',
      previewHidden: document.getElementById('overtime-preview')?.hidden,
      state: window.__GA__.state(),
    }));
    assert.equal(otModalEn.previewHidden, false, 'Overtime modal must display #overtime-preview');
    assert.ok(otModalEn.text.includes('Overtime'), `EN Overtime modal missing Overtime copy: ${otModalEn.text}`);
    assert.equal(CYRILLIC_RE.test(otModalEn.text), false, `EN Overtime modal leaked Cyrillic: ${otModalEn.text}`);

    // Live EN -> ZH -> RU -> EN locale switching inside #overtime-modal preserves exact state
    await switchLocale(page, 'zh', '#overtime-locale-btn');
    assert.match(await page.innerText('#overtime-modal'), HAN_RE, 'ZH Overtime modal must render Chinese');
    await switchLocale(page, 'ru', '#overtime-locale-btn');
    assert.match(await page.innerText('#overtime-modal'), CYRILLIC_RE, 'RU Overtime modal must render Russian');
    await switchLocale(page, 'en', '#overtime-locale-btn');
    assert.deepEqual(await page.evaluate(() => window.__GA__.state()), otModalEn.state, 'Overtime modal locale round-trip must preserve state');
    await assertLayoutHygiene(page, 'run-overtime-modal-en', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
    });

    // Click real UI button to enter Overtime Day 6
    await page.click('#overtime-enter-btn');
    await page.waitForSelector('#run-map-panel:not([hidden])');
    await page.waitForSelector('#run-map-overtime-strip:not([hidden])');

    const day6Map = await page.evaluate(() => {
      const st = window.__GA__.state();
      const stamp = document.querySelector('#run-days-track .run-day-step.is-week-done');
      const otSteps = document.querySelectorAll('#run-days-track .run-day-step.overtime').length;
      const otRect = document.getElementById('run-map-overtime-strip').getBoundingClientRect();
      const forkRect = document.getElementById('run-fork-grid').getBoundingClientRect();
      return {
        isOvertime: st.run.isOvertime,
        day: st.run.day,
        overtimeDay: st.run.overtimeDay,
        stampText: stamp?.textContent?.trim() || '',
        otSteps,
        otAboveFork: otRect.bottom <= forkRect.top + 2,
      };
    });
    assert.equal(day6Map.isOvertime, true);
    assert.equal(day6Map.day, 6);
    assert.equal(day6Map.overtimeDay, 1);
    assert.match(day6Map.stampText, /Mon–Fri/, `EN Overtime week collapse stamp mismatch: ${day6Map.stampText}`);
    assert.ok(day6Map.otSteps >= 1, 'Overtime Day 6 map must render fiery Overtime day node');
    assert.equal(day6Map.otAboveFork, true, '#run-map-overtime-strip must sit strictly above #run-fork-grid');
    await assertLayoutHygiene(page, 'run-overtime-day6-map-en', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
    });

    // Play Overtime Day 6 organically to completion -> lock in record via #overtime-finish-btn
    const afterDay6 = await autoplayRunUntil(
      page,
      ({ state }) => state.run?.phase === 'overtime_choice' && state.run?.completedNodes?.length >= 6,
      { maxSteps: 90 },
    );
    assert.equal(afterDay6.state.run.completedNodes.length, 6);
    await page.waitForSelector('#overtime-modal:not([hidden])');
    await page.click('#overtime-finish-btn');
    await page.waitForSelector('#end:not([hidden])');

    const endCheck = await page.evaluate(() => ({
      status: window.__GA__.status(),
      facts: document.getElementById('end-facts')?.innerText || '',
      title: document.getElementById('end-title')?.textContent?.trim() || '',
      sharePngVisible: !document.getElementById('end-share-png-btn')?.hidden,
      duelVisible: !document.getElementById('end-duel-btn')?.hidden,
    }));
    assert.equal(endCheck.status, 'won', 'Finishing run from Overtime prompt must end in victory');
    assert.ok(endCheck.facts.includes('6') && /Overtime/i.test(endCheck.facts), `Overtime end facts mismatch: ${endCheck.facts}`);
    assert.equal(endCheck.sharePngVisible, true);
    assert.equal(endCheck.duelVisible, true);
    await assertLayoutHygiene(page, 'run-overtime-end-en', {
      consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
    });
  } finally {
    await ctx.close();
  }
  console.log('✓ run-overtime-e2e (real Day 1..5 -> Friday Boss -> Overtime Day 6 -> Finish Run victory, zero state injection)');
}

// 3. Personas (default, denis, matt, lena), Lena Caprice, and 5th Lena /retro slot
export async function runPersonasAndLenaFifthSlot(browser) {
  // 3A. Modes modal Persona picker (locked vs unlocked, persistent 2-line #persona-details in EN/ZH/RU)
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
      meta: {
        campaignRunCount: 1,
        trophies: ['run_winner', 'zen_master', 'daily_streak_3'],
        selectedPersona: 'default',
      },
    });
    try {
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden])');
      const personaCount = await page.locator('#modes-grid .persona-btn').count();
      assert.equal(personaCount, 4, 'Modes modal must render all 4 personas');

      for (const pid of ['default', 'denis', 'matt', 'lena']) {
        await page.click(`#modes-grid .persona-btn[data-persona-id="${pid}"]`);
        const details = await page.evaluate(() => {
          const el = document.getElementById('persona-details');
          return {
            hidden: !el || el.hidden,
            rows: el ? el.querySelectorAll('.persona-detail-row').length : 0,
            text: el?.innerText?.trim() || '',
          };
        });
        assert.equal(details.hidden, false, `Persona ${pid} must show #persona-details`);
        assert.equal(details.rows, 2, `Unlocked persona ${pid} must show 2 detail rows (Plus / Risk)`);
        assert.ok(details.text.length > 20, `Persona ${pid} details too short: ${details.text}`);
      }

      // Live EN -> ZH -> RU -> EN inside #modes-modal
      for (const loc of ['zh', 'ru', 'en']) {
        await switchLocale(page, loc, '#modes-locale-btn');
        await assertLayoutHygiene(page, `run-modes-personas-${loc}`, {
          consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
        });
      }

      // Verify Lena is selected and launch a fresh Lena run from Modes Modal
      await page.click('#modes-grid .persona-btn[data-persona-id="lena"]');
      await page.click('#modes-grid .mode-run-play-btn');
      await page.waitForSelector('#run-map-panel:not([hidden])');
      const lenaRun = await page.evaluate(() => {
        const st = window.__GA__.state();
        return {
          personaId: st.persona.id,
          retroSlots: st.persona.retroSlots,
          retroOptions: st.persona.retroOptions,
          startScopeBloatedK: st.persona.startScopeBloatedK,
        };
      });
      assert.deepEqual(lenaRun, {
        personaId: 'lena',
        retroSlots: 5,
        retroOptions: 3,
        startScopeBloatedK: 12,
      });

      // Switch to deterministic seed=42 (Lena stays selected in localStorage) for repeatable Caprice + 5th-slot checks
      await page.goto(`${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.waitForSelector('#run-map-panel:not([hidden])');

      // Enter Day 1 as Lena: verify +12k bloated scope and Lena Caprice pill disclosure
      await page.click('[data-ga-action="choose_node_0"]');
      await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
      const lenaStage = await page.evaluate(() => ({
        contextK: window.__GA__.state().contextK,
        caprice: window.__GA__.state().mission.caprice,
        capriceHidden: document.getElementById('mission-caprice-pill')?.hidden,
        capriceText: document.getElementById('mission-caprice-pill')?.textContent?.trim() || '',
      }));
      assert.ok(lenaStage.contextK >= 12, `Lena Day 1 must include +12k bloated scope, got ${lenaStage.contextK}k`);
      assert.ok(lenaStage.caprice && lenaStage.caprice.id, 'Run stage must roll a Lena Caprice');
      assert.equal(lenaStage.capriceHidden, false, '#mission-caprice-pill must be visible on Free Run stage');

      await page.click('#mission-caprice-pill');
      await page.waitForSelector('#card-info:not([hidden])');
      const capricePop = await page.innerText('#card-info');
      assert.ok(capricePop.includes('Stretch Goal') && /\+\d+\s*pts/i.test(capricePop), `Caprice popover must explain Stretch Goal & score bonus: ${capricePop}`);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('card-info')?.hidden === true);

      // Play cleanly via solver into /retro window and verify 3 retro choices + 5th Lena slot capacity!
      await autoplayRunUntil(page, ({ state }) => state.mission?.retroWindow === true, { maxSteps: 140 });
      const retroCardsCount = await page.locator('#hand-cards .playing-card').count();
      assert.equal(retroCardsCount, 3, 'Lena must see 3 /retro guardrail options in hand');

      const retroSnap = await page.evaluate(() => window.__GA__.snapshot());

      // Check A: Fill slots 1..4, then install the 5th guardrail via UI — Lena's 5th slot must accept it directly (no replace picker at 4/5!)
      const fifthCheck = await page.evaluate(() => {
        const st = window.__GA__.state();
        const offeredChipIds = (st.mission.retroChoices || []).map((c) => (typeof c === 'string' ? c : c.id));
        const pool = ['tdd_seams', 'double_review', 'subagent_pool', 'auto_wizard', 'deep_modules', 'spec_fanout', 'iron_lint', 'clean_pr'];
        const seed4 = pool.filter((c) => !offeredChipIds.includes(c)).slice(0, 4);
        st.shelf.retroChips = seed4;
        window.__GA__.restore(st);
        const firstCardAct = document.querySelector('#hand-cards .playing-card')?.dataset.gaAction || 'retro-a';
        return { offeredAction: firstCardAct, expectedNewChip: offeredChipIds[0], seed4 };
      });
      await page.click(`#hand-cards .playing-card[data-ga-action="${fifthCheck.offeredAction}"]`);
      await page.waitForFunction(() => window.__GA__.state().shelf.retroChips.length === 5);
      const after5th = await page.evaluate(() => ({
        chips: window.__GA__.state().shelf.retroChips,
        phase: window.__GA__.state().run.phase,
      }));
      assert.equal(after5th.chips.length, 5, 'Lena 5th /retro slot must hold 5 guardrails simultaneously');
      assert.equal(after5th.chips[4], fifthCheck.expectedNewChip, '5th Lena slot must store the newly installed guardrail');
      assert.equal(after5th.phase, 'map', 'Installing into Lena 5th slot (4/5 -> 5/5) must succeed directly and advance to next day map');

      // Check B: Restore the same /retro window with 5/5 slots full -> verify 5-slot desktop replace picker + slot 5 replacement!
      const replaceSetup = await page.evaluate((snap) => {
        window.__GA__.restore(snap);
        const st = window.__GA__.state();
        const offeredChipIds = (st.mission.retroChoices || []).map((c) => (typeof c === 'string' ? c : c.id));
        const pool = ['tdd_seams', 'double_review', 'subagent_pool', 'auto_wizard', 'deep_modules', 'spec_fanout', 'iron_lint', 'clean_pr'];
        const seed5 = pool.filter((c) => !offeredChipIds.includes(c)).slice(0, 5);
        st.shelf.retroChips = seed5;
        window.__GA__.restore(st);
        return { expectedNewChip: offeredChipIds[0], oldSlot5: seed5[4] };
      }, retroSnap);
      await page.locator('#hand-cards .playing-card').first().click();
      await page.waitForSelector('#retro-salvage-bar:not([hidden])');
      const rsbInfo = await page.evaluate(() => ({
        slotCount: document.querySelectorAll('#shelf-chips [data-replace-slot]').length,
        hasCancel: Boolean(document.getElementById('rsb-cancel')),
        hasHours: Boolean(document.getElementById('rsb-hours')),
        hasHeal: Boolean(document.getElementById('rsb-heal')),
      }));
      assert.equal(rsbInfo.slotCount, 5, 'Full 5/5 Lena desktop /retro replace mode must mark all 5 shelf slots replaceable');
      assert.equal(rsbInfo.hasCancel, true);
      assert.equal(rsbInfo.hasHours, true);
      assert.equal(rsbInfo.hasHeal, true);
      await page.locator('#shelf-chips [data-replace-slot="4"]').click();
      await page.waitForFunction(() => window.__GA__.state().run.phase === 'map');
      const afterReplace = await page.evaluate(() => window.__GA__.state().shelf.retroChips);
      assert.equal(afterReplace.length, 5);
      assert.equal(afterReplace[4], replaceSetup.expectedNewChip, 'Clicking [data-replace-slot="4"] must replace Lena 5th slot');
      assert.notEqual(afterReplace[4], replaceSetup.oldSlot5);
      await assertLayoutHygiene(page, 'run-lena-5th-slot', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 3B. Verify Denis & Matt personas apply their exact mechanics (and Matt disables Denis Hack)
  for (const [personaId, verifyFn] of [
    ['denis', (st, denisHackHidden) => {
      assert.equal(st.persona.id, 'denis');
      assert.equal(st.repoHealth, 85, 'Denis must start at 85% Repo Health');
      assert.ok(st.shelf.retroChips.includes('spec_fanout'), 'Denis must start with spec_fanout');
      assert.equal(st.persona.hoursDelta, 1);
      assert.equal(denisHackHidden, false, 'Denis must still have access to Denis Hack');
    }],
    ['matt', (st, denisHackHidden) => {
      assert.equal(st.persona.id, 'matt');
      assert.equal(st.shelf.glossary, true, 'Matt must start with GLOSSARY.md');
      assert.ok(st.shelf.retroChips.includes('double_review'), 'Matt must start with double_review');
      assert.equal(st.persona.hoursDelta, -1);
      assert.equal(denisHackHidden, true, 'Matt persona must disable #denis-hack-pocket');
    }],
  ]) {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
      meta: {
        campaignRunCount: 1,
        trophies: ['run_winner'],
        selectedPersona: personaId,
      },
    });
    try {
      await page.waitForSelector('#run-map-panel:not([hidden])');
      await page.click('[data-ga-action="choose_node_0"]');
      await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
      const res = await page.evaluate(() => ({
        state: window.__GA__.state(),
        denisHackHidden: document.getElementById('denis-hack-pocket')?.hidden,
      }));
      verifyFn(res.state, res.denisHackHidden);
      await assertLayoutHygiene(page, `run-persona-${personaId}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }
  console.log('✓ run-personas-and-lena-5th-slot (all 4 personas, Denis/Matt/Lena mechanics, Caprice pill, 5th Lena /retro slot + 5/5 replace bar)');
}

// 4. Denis Hack end-to-end UI flow & Time Bomb on shelf across EN/ZH/RU
export async function runDenisHackFlow(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
    url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
  });
  try {
    await page.waitForSelector('#run-map-panel:not([hidden])');
    await page.click('[data-ga-action="choose_node_0"]');
    await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
    await page.waitForSelector('#denis-hack-pocket:not([hidden]) .denis-hack-btn');

    const before = await page.evaluate(() => ({
      hp: window.__GA__.state().repoHealth,
      bombs: (window.__GA__.state().shelf.denisBombs || []).length,
      artLoaded: Boolean(document.querySelector('#denis-hack-pocket img')?.naturalWidth > 0),
    }));
    assert.equal(before.artLoaded, true, 'Denis Hack card art must load cleanly');

    // Open disclosure popover via ⓘ button
    await page.click('#denis-hack-pocket .denis-hack-info-trigger');
    await page.waitForSelector('#card-info:not([hidden])');
    const hackInfoText = await page.innerText('#card-info');
    assert.ok(hackInfoText.length > 20, `Denis Hack disclosure too short: ${hackInfoText}`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('card-info')?.hidden === true);

    // Trigger Denis Hack via real button click
    await page.click('#denis-hack-pocket .denis-hack-btn');
    await page.waitForFunction(() => window.__GA__.state().mission.denisHackUsedThisStage === true);

    const after = await page.evaluate(() => ({
      hp: window.__GA__.state().repoHealth,
      bombs: window.__GA__.state().shelf.denisBombs || [],
      hacksUsed: window.__GA__.state().trail.denisHacksUsed,
      pocketHidden: document.getElementById('denis-hack-pocket')?.hidden,
      shelfText: document.getElementById('shelf-items')?.innerText || '',
    }));
    assert.ok(after.hp < before.hp, `Denis Hack must reduce Repo Health (${before.hp} -> ${after.hp})`);
    assert.equal(after.bombs.length, before.bombs + 1, 'Denis Hack must plant a Denis Time Bomb on shelf');
    assert.equal(after.hacksUsed, 1);
    assert.equal(after.pocketHidden, true, 'Denis Hack pocket must hide after being used on this stage');
    assert.ok(after.shelfText.includes("Denis's Time Bomb"), `EN shelf must display Denis's Time Bomb: ${after.shelfText}`);

    for (const loc of ['zh', 'ru', 'en']) {
      await switchLocale(page, loc, '#locale-btn');
      await assertLayoutHygiene(page, `run-denis-hack-bomb-${loc}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
      });
    }
  } finally {
    await ctx.close();
  }
  console.log('✓ run-denis-hack (disclosure popover, click commit, Repo Health loss, Time Bomb on shelf in EN/ZH/RU)');
}

// 5. Mobile Hybrid M2 (390x844) + EN/ZH/RU layout hygiene + 5/5 Lena sheet + live 780px resize
export async function runMobileHybridM2AndLocales(browser) {
  for (const lang of ['en', 'zh', 'ru']) {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=${lang}&fast=1`,
      viewport: { width: 390, height: 844 },
      mobile: true,
      meta: {
        campaignRunCount: 1,
        trophies: ['run_winner'],
        selectedPersona: lang === 'en' ? 'lena' : 'default',
      },
    });
    try {
      await page.waitForSelector('#run-map-panel:not([hidden])');
      await assertLayoutHygiene(page, `run-mobile-map-${lang}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });

      await page.locator('[data-ga-action="choose_node_0"]').tap();
      await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
      await page.waitForSelector('#hand-cards .playing-card');

      // Verify Mobile Hybrid M2 geometry
      const m2 = await page.evaluate(() => {
        const bw = document.getElementById('bot-world')?.getBoundingClientRect();
        const mis = document.getElementById('mission-callout')?.getBoundingClientRect();
        const clearBtn = document.getElementById('mobile-clear-select')?.getBoundingClientRect();
        const phaseBtn = document.getElementById('mobile-phase-trigger')?.getBoundingClientRect();
        const zOf = (id) => Number(getComputedStyle(document.getElementById(id)).zIndex) || 0;
        return {
          bwW: bw ? Math.round(bw.width) : 0,
          bwRight: bw ? Math.round(bw.right) : 0,
          misLeft: mis ? Math.round(mis.left) : 0,
          clearVisible: Boolean(clearBtn && clearBtn.height >= 30),
          phaseH: phaseBtn ? Math.round(phaseBtn.height) : 0,
          dockZ: zOf('mobile-confirm-dock'),
          stickyZ: zOf('mobile-sticky-bar'),
          backdropZ: zOf('modal-backdrop'),
        };
      });
      assert.ok(m2.bwW >= 88 && m2.bwW <= 98, `M2 ${lang}: left Bot column must be ~92px, got ${m2.bwW}px`);
      assert.ok(m2.misLeft >= m2.bwRight - 1, `M2 ${lang}: right column must sit right of Bot column`);
      assert.equal(m2.clearVisible, true, `M2 ${lang}: /clear select button must sit under flask`);
      assert.ok(m2.phaseH >= 44, `M2 ${lang}: #mobile-phase-trigger must be >= 44px, got ${m2.phaseH}px`);
      assert.ok(m2.dockZ < m2.backdropZ && m2.stickyZ < m2.backdropZ, `M2 ${lang}: dock/sticky z-index must stay below #modal-backdrop`);

      await assertLayoutHygiene(page, `run-mobile-table-${lang}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: lang, checkLangPurity: true,
      });

      // Full M2 touch interaction suite on EN (and light card tap check on ZH/RU)
      if (lang === 'en') {
        // /clear button selects into #mobile-confirm-dock without auto-clearing
        const beforeClear = await page.evaluate(() => ({
          turn: window.__GA__.state().turn,
          contextK: window.__GA__.state().contextK,
        }));
        await page.locator('#mobile-clear-select').tap();
        await page.waitForTimeout(50);
        const clearSel = await page.evaluate(() => ({
          turn: window.__GA__.state().turn,
          contextK: window.__GA__.state().contextK,
          dockActive: document.getElementById('mobile-confirm-dock')?.classList.contains('is-active'),
        }));
        assert.equal(clearSel.turn, beforeClear.turn, 'M2: tapping #mobile-clear-select must NOT auto-clear');
        assert.equal(clearSel.contextK, beforeClear.contextK, 'M2: contextK must not change before confirm');
        assert.equal(clearSel.dockActive, true, 'M2: #mobile-confirm-dock must activate on /clear tap');

        // Info button -> #card-info -> Esc closes #card-info without hiding dock CTA
        await page.locator('#mobile-confirm-info').tap();
        await page.waitForSelector('#card-info:not([hidden])');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.getElementById('card-info')?.hidden === true);
        assert.equal(await page.evaluate(() => document.getElementById('mcd-active')?.hidden), false, 'M2: Esc closing #card-info must keep dock CTA visible');

        // 2-tap Denis Hack focuses dock without committing immediately
        if (await page.isVisible('#denis-hack-pocket .denis-hack-btn')) {
          await page.locator('#denis-hack-pocket .denis-hack-btn').tap();
          assert.equal(await page.evaluate(() => window.__GA__.state().mission.denisHackUsedThisStage), false, 'M2: first tap on Denis Hack must only focus dock');
        }

        // 2-tap normal playing card commits cleanly
        const turnBeforeCard = await page.evaluate(() => window.__GA__.state().turn);
        await page.locator('#hand-cards .playing-card:not([disabled])').first().tap();
        await page.locator('#mobile-confirm-play').tap();
        await page.waitForFunction((t) => window.__GA__.state().turn > t, turnBeforeCard);

        // Live resize across 780px commits 0 moves and toggles dock cleanly
        const turnBefore = await page.evaluate(() => window.__GA__.state().turn);
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.waitForTimeout(80);
        assert.equal(await page.evaluate(() => window.__GA__.state().turn), turnBefore);
        assert.equal(await page.evaluate(() => document.getElementById('mobile-confirm-dock')?.hidden), true);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(80);
        assert.equal(await page.evaluate(() => document.getElementById('mobile-confirm-dock')?.hidden), false);

        // 5/5 Lena /retro replace bottom sheet fits inside 390x844 with sticky footer unclipped
        await autoplayRunUntil(page, ({ state }) => state.mission?.retroWindow === true, { maxSteps: 140 });
        await page.evaluate(() => {
          const st = window.__GA__.state();
          const offeredChipIds = (st.mission.retroChoices || []).map((c) => (typeof c === 'string' ? c : c.id));
          const pool = ['tdd_seams', 'double_review', 'subagent_pool', 'auto_wizard', 'deep_modules', 'spec_fanout', 'iron_lint', 'clean_pr'];
          st.shelf.retroChips = pool.filter((c) => !offeredChipIds.includes(c)).slice(0, 5);
          window.__GA__.restore(st);
        });
        await page.locator('#hand-cards .playing-card').first().tap();
        await page.locator('#mobile-confirm-play').tap();
        await page.waitForFunction(() => document.getElementById('stage')?.dataset.mobileSheet === 'retro');
        const retroMob = await page.evaluate(() => {
          const bar = document.getElementById('retro-salvage-bar')?.getBoundingClientRect();
          const hBtn = document.getElementById('rsb-hours')?.getBoundingClientRect();
          const hpBtn = document.getElementById('rsb-heal')?.getBoundingClientRect();
          const cancelBtn = document.getElementById('rsb-cancel')?.getBoundingClientRect();
          return {
            slotCount: document.querySelectorAll('#retro-salvage-bar .rsb-slot-btn').length,
            barBottom: bar ? Math.round(bar.bottom) : 9999,
            hBottom: hBtn ? Math.round(hBtn.bottom) : 9999,
            hpBottom: hpBtn ? Math.round(hpBtn.bottom) : 9999,
            cancelBottom: cancelBtn ? Math.round(cancelBtn.bottom) : 9999,
            vh: window.innerHeight,
          };
        });
        assert.equal(retroMob.slotCount, 5, 'M2 390x844 Lena /retro Replace Sheet must show all 5 slots');
        assert.ok(
          retroMob.barBottom <= retroMob.vh + 1
          && retroMob.hBottom <= retroMob.vh + 1
          && retroMob.hpBottom <= retroMob.vh + 1
          && retroMob.cancelBottom <= retroMob.vh + 1,
          `M2 390x844 /retro Replace Sheet clipped: ${JSON.stringify(retroMob)}`,
        );
        await page.locator('#rsb-cancel').tap();
        await assertLayoutHygiene(page, 'run-mobile-after-lena-retro-en', {
          consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
        });
      }
    } finally {
      await ctx.close();
    }
  }
  console.log('✓ run-mobile-hybrid-m2 (390x844 EN/ZH/RU Run Map + Table, /clear dock, 2-tap commit, 5/5 Lena sheet, live 780px resize)');
}

// 6. Hotkey L navigation (side modes -> #modes-modal, campaign -> #levels-modal) & cross-tab StorageEvent sync
export async function runNavAndStorageSync(browser) {
  // 6A. Mode=run: hotkey L toggles #modes-modal on Run Map & stage + cross-tab StorageEvent sync for records, daily history, audio prefs, and storage clear
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
      meta: {
        campaignRunCount: 1,
        trophies: ['daily_streak_3'],
      },
    });
    try {
      await page.waitForSelector('#run-map-panel:not([hidden])');

      // Verify pre-AudioContext-unlock audio sync via synthetic StorageEvent BEFORE any user gesture
      const audioBeforeUnlock = await page.evaluate(() => ({
        hasCtx: Boolean(window.__GA_SOUND__?.ctx),
        muted: document.getElementById('mute-btn')?.getAttribute('aria-pressed'),
      }));
      assert.equal(audioBeforeUnlock.hasCtx, false, 'AudioContext should remain locked before user gesture');

      const mixMutedPayload = JSON.stringify({ masterMuted: true, musicVolume: 0.45, sfxVolume: 0.3 });
      await page.evaluate((payload) => {
        localStorage.setItem('skill-grill-audio-mix-v1', payload);
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'skill-grill-audio-mix-v1',
          newValue: payload,
          oldValue: null,
        }));
      }, mixMutedPayload);

      const audioAfterMix = await page.evaluate(() => ({
        muteText: document.getElementById('mute-btn')?.textContent?.trim(),
        mutePressed: document.getElementById('mute-btn')?.getAttribute('aria-pressed'),
        musicVal: document.getElementById('music-vol')?.value,
        musicLabel: document.getElementById('music-vol-val')?.textContent?.trim(),
        sfxVal: document.getElementById('sfx-vol')?.value,
        sfxLabel: document.getElementById('sfx-vol-val')?.textContent?.trim(),
        engineMuted: window.__GA_SOUND__?.masterMuted,
        engineMusicVol: window.__GA_SOUND__?.musicVolume,
        engineSfxVol: window.__GA_SOUND__?.sfxVolume,
        hasCtx: Boolean(window.__GA_SOUND__?.ctx),
      }));
      assert.deepEqual(audioAfterMix, {
        muteText: '🔇',
        mutePressed: 'true',
        musicVal: '45',
        musicLabel: '45%',
        sfxVal: '30',
        sfxLabel: '30%',
        engineMuted: true,
        engineMusicVol: 0.45,
        engineSfxVol: 0.3,
        hasCtx: false,
      });

      const prefsPayload = JSON.stringify({ sfx: false, music: true });
      const mixUnmutedPayload = JSON.stringify({ masterMuted: false, musicVolume: 0.75, sfxVolume: 0.6 });
      await page.evaluate(([prefsRaw, mixRaw]) => {
        localStorage.setItem('skill-grill-audio-v1', prefsRaw);
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'skill-grill-audio-v1',
          newValue: prefsRaw,
          oldValue: null,
        }));
        localStorage.setItem('skill-grill-audio-mix-v1', mixRaw);
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'skill-grill-audio-mix-v1',
          newValue: mixRaw,
          oldValue: null,
        }));
      }, [prefsPayload, mixUnmutedPayload]);

      const audioAfterPrefs = await page.evaluate(() => ({
        muteText: document.getElementById('mute-btn')?.textContent?.trim(),
        mutePressed: document.getElementById('mute-btn')?.getAttribute('aria-pressed'),
        soundBtnText: document.getElementById('sound')?.textContent?.trim(),
        musicBtnText: document.getElementById('music')?.textContent?.trim(),
        musicVal: document.getElementById('music-vol')?.value,
        sfxVal: document.getElementById('sfx-vol')?.value,
        sfxEnabled: window.__GA_SOUND__?.sfxEnabled,
        musicEnabled: window.__GA_SOUND__?.musicEnabled,
        masterMuted: window.__GA_SOUND__?.masterMuted,
      }));
      assert.equal(audioAfterPrefs.muteText, '🔊');
      assert.equal(audioAfterPrefs.mutePressed, 'false');
      assert.equal(audioAfterPrefs.sfxEnabled, false);
      assert.equal(audioAfterPrefs.musicEnabled, true);
      assert.equal(audioAfterPrefs.masterMuted, false);
      assert.equal(audioAfterPrefs.musicVal, '75');
      assert.equal(audioAfterPrefs.sfxVal, '60');
      assert.match(audioAfterPrefs.soundBtnText || '', /off/i, `SFX button should reflect off state: ${audioAfterPrefs.soundBtnText}`);
      assert.match(audioAfterPrefs.musicBtnText || '', /on/i, `Music button should reflect on state: ${audioAfterPrefs.musicBtnText}`);

      // Press 'l' on Run Map -> opens #modes-modal (not #levels-modal), pressing again closes it
      await page.keyboard.press('l');
      await page.waitForFunction(() => !document.getElementById('modes-modal').hidden);
      assert.equal(await page.evaluate(() => document.getElementById('levels-modal').hidden), true, 'mode=run map: hotkey L must NOT open #levels-modal');
      await page.keyboard.press('l');
      await page.waitForFunction(() => document.getElementById('modes-modal').hidden);

      // Dispatch RUN_RECORD_KEY while #run-map-panel is open -> #run-record-pill updates live
      assert.equal(await page.evaluate(() => document.getElementById('run-record-pill').hidden), true, 'Initial #run-record-pill should be hidden');
      const runRec1 = JSON.stringify({ bestDays: 8, bestOvertime: 3, bestSeed: 777, runsFinished: 2 });
      await page.evaluate((payload) => {
        localStorage.setItem('skill-grill-run-record-v1', payload);
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'skill-grill-run-record-v1',
          newValue: payload,
          oldValue: null,
        }));
      }, runRec1);
      const pillAfterRec1 = await page.evaluate(() => ({
        hidden: document.getElementById('run-record-pill').hidden,
        text: document.getElementById('run-record-pill').textContent?.trim() || '',
      }));
      assert.equal(pillAfterRec1.hidden, false, '#run-record-pill must appear after RUN_RECORD_KEY StorageEvent');
      assert.ok(pillAfterRec1.text.includes('8'), `#run-record-pill must reflect bestDays=8, got: ${pillAfterRec1.text}`);

      // Open #modes-modal via hotkey L, then dispatch RUN_RECORD_KEY and DAILY_HISTORY_KEY updates live
      await page.keyboard.press('l');
      await page.waitForFunction(() => !document.getElementById('modes-modal').hidden);

      const runRec2 = JSON.stringify({ bestDays: 11, bestOvertime: 6, bestSeed: 999, runsFinished: 4 });
      await page.evaluate((payload) => {
        localStorage.setItem('skill-grill-run-record-v1', payload);
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'skill-grill-run-record-v1',
          newValue: payload,
          oldValue: null,
        }));
      }, runRec2);
      const runCardMeta = await page.textContent('#modes-grid .mode-run .mode-card-meta');
      assert.ok(runCardMeta && runCardMeta.includes('11') && runCardMeta.includes('999'), `Open #modes-modal must refresh Run record live: ${runCardMeta}`);

      const { todayIso, archiveDateIso } = await page.evaluate(() => {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        const firstChip = document.querySelector('#modes-daily-archive .archive-day-btn');
        return {
          todayIso: `${y}-${m}-${d}`,
          archiveDateIso: firstChip?.dataset?.dailyDate || '',
        };
      });
      assert.ok(archiveDateIso, 'Open #modes-modal must render 7-day Archive chips when daily_streak_3 trophy is unlocked');
      const dailyHistPayload = JSON.stringify({
        playedDates: {
          [todayIso]: { won: true, liveWin: true, moveStrip: '✅', peakContextK: 64, tornadoCount: 0, repoHealth: 100 },
          [archiveDateIso]: { won: true, liveWin: true, moveStrip: '✅', peakContextK: 62, tornadoCount: 0, repoHealth: 100 },
        },
      });
      await page.evaluate((payload) => {
        localStorage.setItem('skill-grill-daily-history-v1', payload);
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'skill-grill-daily-history-v1',
          newValue: payload,
          oldValue: null,
        }));
      }, dailyHistPayload);

      const dailySyncCheck = await page.evaluate((archiveDate) => {
        const metaText = document.querySelector('#modes-grid .mode-daily .mode-card-meta')?.textContent?.trim() || '';
        const chip = document.querySelector(`#modes-daily-archive .archive-day-btn[data-daily-date="${archiveDate}"]`);
        return {
          metaText,
          chipCleared: chip?.dataset?.cleared,
          chipHasClass: chip?.classList.contains('is-cleared'),
        };
      }, archiveDateIso);
      assert.equal(dailySyncCheck.chipCleared, '1', 'Open #modes-modal 7-day Archive must mark archive day cleared after DAILY_HISTORY_KEY StorageEvent');
      assert.equal(dailySyncCheck.chipHasClass, true, 'Archive day chip must gain .is-cleared');
      assert.ok(/2/.test(dailySyncCheck.metaText), `Daily meta must reflect updated 2-day streak/wins: ${dailySyncCheck.metaText}`);

      // Dispatch storage clear (e.key === null) -> resets cached records/history/audio and updates open #modes-modal, #run-map-panel, and audio UI
      await page.evaluate(() => {
        localStorage.removeItem('skill-grill-run-record-v1');
        localStorage.removeItem('skill-grill-daily-history-v1');
        localStorage.removeItem('skill-grill-audio-v1');
        localStorage.removeItem('skill-grill-audio-mix-v1');
        window.dispatchEvent(new StorageEvent('storage', { key: null }));
      });
      const afterClear = await page.evaluate((archiveDate) => ({
        runMeta: document.querySelector('#modes-grid .mode-run .mode-card-meta')?.textContent?.trim() || '',
        archiveChipCleared: document.querySelector(`#modes-daily-archive .archive-day-btn[data-daily-date="${archiveDate}"]`)?.dataset?.cleared,
        pillHidden: document.getElementById('run-record-pill').hidden,
        muteText: document.getElementById('mute-btn')?.textContent?.trim(),
        musicVal: document.getElementById('music-vol')?.value,
        sfxVal: document.getElementById('sfx-vol')?.value,
        sfxEnabled: window.__GA_SOUND__?.sfxEnabled,
        musicEnabled: window.__GA_SOUND__?.musicEnabled,
        masterMuted: window.__GA_SOUND__?.masterMuted,
      }), archiveDateIso);
      assert.equal(afterClear.runMeta.includes('999'), false, `Storage clear must clear cached run record from #modes-modal: ${afterClear.runMeta}`);
      assert.equal(afterClear.archiveChipCleared, '0', 'Storage clear must reset archive day chip');
      assert.equal(afterClear.pillHidden, true, 'Storage clear must hide #run-record-pill on #run-map-panel');
      assert.equal(afterClear.muteText, '🔊');
      assert.equal(afterClear.musicVal, '100');
      assert.equal(afterClear.sfxVal, '100');
      assert.equal(afterClear.sfxEnabled, true);
      assert.equal(afterClear.musicEnabled, true);
      assert.equal(afterClear.masterMuted, false);

      // Close #modes-modal, enter a Run stage, and verify hotkey L still opens #modes-modal (not #levels-modal)
      await page.keyboard.press('l');
      await page.waitForFunction(() => document.getElementById('modes-modal').hidden);
      await page.click('[data-ga-action="choose_node_0"]');
      await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
      await page.keyboard.press('L');
      await page.waitForFunction(() => !document.getElementById('modes-modal').hidden);
      assert.equal(await page.evaluate(() => document.getElementById('levels-modal').hidden), true, 'mode=run stage: hotkey L must NOT open #levels-modal');
      await page.keyboard.press('l');
      await page.waitForFunction(() => document.getElementById('modes-modal').hidden);

      await assertLayoutHygiene(page, 'run-nav-storage-sync-run', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 6B. Mode=daily: hotkey L opens #modes-modal (not #levels-modal), and open #end updates on DAILY_HISTORY_KEY StorageEvent
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=daily&lang=en&fast=1`,
    });
    try {
      await page.waitForSelector('#hand-cards .playing-card');
      await page.keyboard.press('l');
      await page.waitForFunction(() => !document.getElementById('modes-modal').hidden);
      assert.equal(await page.evaluate(() => document.getElementById('levels-modal').hidden), true, 'mode=daily: hotkey L must NOT open #levels-modal');
      await page.keyboard.press('l');
      await page.waitForFunction(() => document.getElementById('modes-modal').hidden);

      // Play daily run cleanly to #end modal and verify DAILY_HISTORY_KEY StorageEvent refreshes #daily-end-streak live
      await autoplayRunUntil(page, ({ status }) => status !== 'playing', { maxSteps: 80 });
      await page.waitForSelector('#end:not([hidden])');
      const dates3 = await page.evaluate(() => {
        const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const out = [];
        for (let i = 0; i < 3; i += 1) {
          const dt = new Date();
          dt.setDate(dt.getDate() - i);
          out.push(fmt(dt));
        }
        return out;
      });
      const threeDayPayload = JSON.stringify({
        playedDates: Object.fromEntries(dates3.map((d) => [d, { won: true, liveWin: true, moveStrip: '✅', peakContextK: 60, tornadoCount: 0, repoHealth: 100 }])),
      });
      await page.evaluate((payload) => {
        localStorage.setItem('skill-grill-daily-history-v1', payload);
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'skill-grill-daily-history-v1',
          newValue: payload,
          oldValue: null,
        }));
      }, threeDayPayload);
      const streakText = await page.textContent('#daily-end-streak');
      assert.ok(streakText && streakText.includes('3'), `Open #end modal must refresh #daily-end-streak on DAILY_HISTORY_KEY StorageEvent: ${streakText}`);

      await assertLayoutHygiene(page, 'run-nav-storage-sync-daily', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 6C. Campaign mode: hotkey L still opens #levels-modal (not #modes-modal)
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?level=1&lang=en&fast=1`,
    });
    try {
      await page.evaluate(() => {
        const scene = document.getElementById('scene-modal');
        if (scene && !scene.hidden) document.getElementById('scene-ok-btn')?.click();
      });
      await page.waitForSelector('#hand-cards .playing-card');
      await page.keyboard.press('l');
      await page.waitForFunction(() => !document.getElementById('levels-modal').hidden);
      assert.equal(await page.evaluate(() => document.getElementById('modes-modal').hidden), true, 'campaign: hotkey L must NOT open #modes-modal');
      await page.keyboard.press('l');
      await page.waitForFunction(() => document.getElementById('levels-modal').hidden);

      await assertLayoutHygiene(page, 'run-nav-storage-sync-campaign', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ run-nav-and-storage-sync (hotkey L routing in run/daily/campaign + cross-tab StorageEvent sync for records, daily history, audio & clear)');
}

// 7. M4 UX Polish: Victory celebrations (5-day run + Overtime stop), native <dialog> audio mood,
//    Denis Hack focus preview + hotkey D, and 390x844 mobile visual fixes (RU Ask Matt + dark red-shift limit 100k)
export async function runUxPolishM4(browser) {
  // 7A. Native <dialog> syncAudioMood(): #project-journal, #week-desk, and #workshop engage reading mood & restore on close
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?level=1&lang=en&fast=1`,
    });
    try {
      await page.evaluate(() => {
        const scene = document.getElementById('scene-modal');
        if (scene && !scene.hidden) document.getElementById('scene-ok-btn')?.click();
      });
      await page.waitForSelector('#hand-cards .playing-card');
      assert.equal(await page.evaluate(() => window.__GA_SOUND__.reading), false, 'Gameplay baseline must have reading=false');

      // #project-journal
      await page.click('#mission-brief-btn');
      await page.waitForFunction(() => document.getElementById('project-journal')?.open === true);
      assert.equal(await page.evaluate(() => window.__GA_SOUND__.reading), true, 'Opening #project-journal must set reading=true');
      await page.click('#project-ok-btn');
      await page.waitForFunction(() => document.getElementById('project-journal')?.open === false);
      assert.equal(await page.evaluate(() => window.__GA_SOUND__.reading), false, 'Closing #project-journal must restore reading=false');

      // #week-desk (opened via .desk-shortcut or Menu -> #menu-desk; close pause modal afterwards)
      await page.click('#pause');
      await page.waitForSelector('#menu-desk:not([hidden])');
      await page.click('#menu-desk');
      await page.waitForFunction(() => document.getElementById('week-desk')?.open === true);
      assert.equal(await page.evaluate(() => window.__GA_SOUND__.reading), true, 'Opening #week-desk must set reading=true');
      await page.evaluate(() => document.getElementById('week-desk')?.close());
      await page.waitForFunction(() => document.getElementById('week-desk')?.open === false);
      assert.equal(await page.evaluate(() => window.__GA_SOUND__.reading), false, 'Closing #week-desk must restore reading=false');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('menu')?.hidden === true);

      // #workshop (Act 1 grill picker dialog)
      await page.click('#hand-cards .playing-card[data-ga-action="grill"]');
      await page.waitForFunction(() => document.getElementById('workshop')?.open === true);
      assert.equal(await page.evaluate(() => window.__GA_SOUND__.reading), true, 'Opening #workshop must set reading=true');
      await page.click('#workshop-cancel');
      await page.waitForFunction(() => !document.getElementById('workshop')?.open);
      assert.equal(await page.evaluate(() => window.__GA_SOUND__.reading), false, 'Closing #workshop must restore reading=false');

      await assertLayoutHygiene(page, 'm4-native-dialogs-audio-mood', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 7B. Keyboard focus/blur preview + hotkey D + a11y attributes on .denis-hack-btn
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
    });
    try {
      await page.waitForSelector('#run-fork-grid .run-node-btn');
      await page.click('#run-fork-grid .run-node-btn[data-ga-action="choose_node_0"]');
      await page.waitForSelector('#denis-hack-pocket:not([hidden]) .denis-hack-btn');

      const attrs = await page.evaluate(() => {
        const btn = document.querySelector('#denis-hack-pocket .denis-hack-btn');
        const pill = document.querySelector('#denis-hack-pocket .dh-hk-pill');
        return {
          keyshortcuts: btn?.getAttribute('aria-keyshortcuts') || '',
          ariaLabel: btn?.getAttribute('aria-label') || '',
          pillText: pill?.textContent?.trim() || '',
          pillVisible: Boolean(pill && window.getComputedStyle(pill).display !== 'none'),
        };
      });
      assert.equal(attrs.keyshortcuts, 'D', '.denis-hack-btn must expose aria-keyshortcuts="D"');
      assert.ok(attrs.ariaLabel.includes('D'), `.denis-hack-btn aria-label must mention hotkey D, got: ${attrs.ariaLabel}`);
      assert.equal(attrs.pillText, 'D', '.denis-hack-pocket must render visible keycap hint D');
      assert.equal(attrs.pillVisible, true, 'Desktop keycap hint D must be visible');

      // Keyboard focus shows preview (#card-info), blur hides it
      await page.evaluate(() => document.querySelector('#denis-hack-pocket .denis-hack-btn')?.focus());
      await page.waitForFunction(() => {
        const ci = document.getElementById('card-info');
        return ci && !ci.hidden && (ci.textContent || '').trim().length > 0;
      });
      await page.evaluate(() => document.querySelector('#denis-hack-pocket .denis-hack-btn')?.blur());
      await page.waitForFunction(() => document.getElementById('card-info')?.hidden === true);

      // Press hotkey D to execute denis_hack
      await page.keyboard.press('d');
      await page.waitForFunction(() => window.__GA__.state().mission?.denisHackUsedThisStage === true);
      assert.equal(await page.evaluate(() => window.__GA__.state().trail?.denisHacksUsed), 1, 'Hotkey D must commit denis_hack');

      await assertLayoutHygiene(page, 'm4-denis-hack-keyboard-a11y', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 7C. Victory celebrations parity: clean 5-day run victory AND locked Overtime stop (overtimeStopped: true)
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=101&lang=en`,
    });
    try {
      await page.waitForSelector('#run-fork-grid .run-node-btn');
      await autoplayRunUntil(page, ({ state }) => state.run?.phase === 'overtime_choice', { maxSteps: 220 });
      await page.waitForSelector('#overtime-modal:not([hidden])');
      await page.click('#overtime-finish-btn');
      await page.waitForSelector('#end:not([hidden])');

      const win5Celebration = await page.evaluate(() => ({
        status: window.__GA__.status(),
        celebrating: document.getElementById('end')?.classList.contains('is-celebrating'),
        hasConfettiCanvas: Boolean(document.querySelector('#end .fx-confetti')),
        vfxEvent: window.__GA_VFX__?.lastEvent?.type || null,
        soundCue: window.__GA_SOUND__?.lastCueKind || null,
      }));
      assert.equal(win5Celebration.status, 'won');
      assert.equal(win5Celebration.celebrating, true, 'Clean 5-day run victory must trigger playVictory (is-celebrating)');
      assert.equal(win5Celebration.hasConfettiCanvas, true, 'Clean 5-day run victory must render celebrate() confetti canvas');
      assert.equal(win5Celebration.vfxEvent, 'won', 'Clean 5-day run victory must trigger vfxEngine victory burst');
      assert.equal(win5Celebration.soundCue, 'won', 'Clean 5-day run victory must play won cue');

      await assertLayoutHygiene(page, 'm4-run-5day-victory-celebration', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=101&lang=en`,
    });
    try {
      await page.waitForSelector('#run-fork-grid .run-node-btn');
      await autoplayRunUntil(page, ({ state }) => state.run?.phase === 'overtime_choice', { maxSteps: 220 });
      await page.waitForSelector('#overtime-modal:not([hidden])');
      await page.click('#overtime-enter-btn');
      await page.waitForSelector('#run-map-panel:not([hidden])');
      await page.click('#run-fork-grid .run-node-btn[data-ga-action="choose_node_0"]');
      await page.waitForSelector('#hand-cards .playing-card');

      // Organically trigger Overtime stop on Day 6 by burning hours/stack until status !== 'playing'
      for (let i = 0; i < 40; i += 1) {
        const done = await page.evaluate(() => {
          const debrief = document.getElementById('debrief-modal');
          if (debrief && !debrief.hidden) document.getElementById('debrief-close')?.click();
          if (window.__GA__.status() !== 'playing') return true;
          const st = window.__GA__.state();
          if (st.run?.phase === 'map') {
            document.querySelector('#run-fork-grid .run-node-btn')?.click();
            return false;
          }
          if (st.run?.phase === 'overtime_choice') {
            document.getElementById('overtime-enter-btn')?.click();
            return false;
          }
          const reviewPush = document.querySelector('#review-choice-modal:not([hidden]) [data-ga-action="review_push"]');
          if (reviewPush) { reviewPush.click(); return false; }
          const wfBtn = document.querySelector('#wayfinder-choice-modal:not([hidden]) button[data-ga-action]');
          if (wfBtn) { wfBtn.click(); return false; }
          const glossBtn = document.querySelector('#glossary-choice-modal:not([hidden]) button[data-ga-action]');
          if (glossBtn) { glossBtn.click(); return false; }
          // Prefer high-token or wait/implement moves to force an organic Overtime stop
          const cards = [...document.querySelectorAll('#hand-cards .playing-card:not([disabled])')];
          const preferred = cards.find((c) => ['implement', 'implement-spec', 'grill', 'to-spec'].includes(c.dataset.gaAction))
            || cards[0];
          if (preferred) preferred.click();
          return false;
        });
        if (done) break;
        await page.waitForTimeout(25);
      }

      await page.waitForSelector('#end:not([hidden])');
      const otStop = await page.evaluate(() => ({
        status: window.__GA__.status(),
        overtimeDay: window.__GA__.state().run?.overtimeDay || 0,
        daysCleared: (window.__GA__.state().run?.completedNodes || []).length,
        endLostClass: document.getElementById('end')?.classList.contains('lost'),
        celebrating: document.getElementById('end')?.classList.contains('is-celebrating'),
        hasConfettiCanvas: Boolean(document.querySelector('#end .fx-confetti')),
        vfxEvent: window.__GA_VFX__?.lastEvent?.type || null,
        soundCue: window.__GA_SOUND__?.lastCueKind || null,
      }));
      assert.equal(otStop.status, 'lost');
      assert.ok(otStop.overtimeDay >= 1 && otStop.daysCleared >= 5, `Day 6 stop must have overtimeDay>=1 and daysCleared>=5, got ${JSON.stringify(otStop)}`);
      assert.equal(otStop.endLostClass, false, 'Locked Overtime stop must render #end as victory (without .lost class)');
      assert.equal(otStop.celebrating, true, 'Locked Overtime stop must trigger playVictory (is-celebrating)');
      assert.equal(otStop.hasConfettiCanvas, true, 'Locked Overtime stop must render celebrate() confetti canvas');
      assert.equal(otStop.vfxEvent, 'overtime_stopped', 'Locked Overtime stop must trigger celebratory VFX burst');
      assert.equal(otStop.soundCue, 'overtime_stopped', 'Locked Overtime stop must play overtime_stopped fanfare');

      await assertLayoutHygiene(page, 'm4-run-overtime-stop-celebration', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 7D. Mobile 390x844 RU Ask Matt zero-clipping & dark red-shift limit 100k contrast check
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=ru&fast=1`,
      viewport: { width: 390, height: 844 },
      mobile: true,
    });
    try {
      await page.waitForSelector('#run-fork-grid .run-node-btn');
      await page.locator('#run-fork-grid .run-node-btn[data-ga-action="choose_node_0"]').tap();
      await page.waitForSelector('#hand-cards .playing-card');

      const mobileChecks = await page.evaluate(() => {
        const hintBtn = document.getElementById('hint-btn');
        const toolBtns = [...document.querySelectorAll('#settings .tool-btn')].filter((el) => (
          window.getComputedStyle(el).display !== 'none'
        ));
        const clippedTools = toolBtns
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => `${el.id}(scroll=${el.scrollWidth},client=${el.clientWidth})`);

        // Verify dark night-shift red-shift (dumb zone) .stack-thresh computed contrast
        const stage = document.getElementById('stage');
        const prevShift = stage.dataset.shift;
        const prevZone = stage.dataset.zone;
        stage.dataset.shift = 'night';
        stage.dataset.zone = 'dumb';
        const threshEl = document.getElementById('stack-thresh');
        const threshStyle = threshEl ? window.getComputedStyle(threshEl) : null;
        const threshColor = threshStyle ? threshStyle.color : '';
        const threshOpacity = threshStyle ? Number(threshStyle.opacity) : 0;
        const rgb = threshColor.match(/\d+/g)?.map(Number) || [0, 0, 0];
        const luma = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
        stage.dataset.shift = prevShift;
        stage.dataset.zone = prevZone;

        return {
          hintText: hintBtn?.textContent?.trim() || '',
          hintScrollW: hintBtn?.scrollWidth || 0,
          hintClientW: hintBtn?.clientWidth || 0,
          clippedTools,
          threshColor,
          threshOpacity,
          threshLuma: Number(luma.toFixed(3)),
        };
      });

      assert.equal(mobileChecks.hintText, 'Спросить Мэтта');
      assert.ok(
        mobileChecks.hintScrollW <= mobileChecks.hintClientW + 1,
        `RU mobile #hint-btn must not clip horizontally (scrollWidth=${mobileChecks.hintScrollW}, clientWidth=${mobileChecks.hintClientW})`,
      );
      assert.deepEqual(mobileChecks.clippedTools, [], `RU mobile top-bar buttons must not clip: ${mobileChecks.clippedTools.join(', ')}`);
      assert.equal(mobileChecks.threshOpacity, 1, 'Mobile .stack-thresh must render at full opacity=1');
      assert.ok(
        mobileChecks.threshLuma >= 0.72,
        `Mobile dark red-shift .stack-thresh must have high-contrast light color, got ${mobileChecks.threshColor} (luma=${mobileChecks.threshLuma})`,
      );

      await assertLayoutHygiene(page, 'm4-mobile-390-ru-visual-fixes', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'ru', checkLangPurity: true,
      });
    } finally {
      await ctx.close();
    }
  }

  // 7E. Mobile 390x844 direct Wayfinder branch cards + Denis Hack coexistence & denis_bomb SFX cue
  {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
      viewport: { width: 390, height: 844 },
      mobile: true,
    });
    try {
      await page.waitForSelector('#run-fork-grid .run-node-btn');
      await page.locator('#run-fork-grid .run-node-btn[data-ga-action="choose_node_0"]').tap();
      await page.waitForSelector('#hand-cards .playing-card');

      // Stage an epic with direct Wayfinder branch cards AND Denis Hack pocket visible simultaneously
      await page.evaluate(() => {
        const s = window.__GA__.state();
        s.mission.epicScale = true;
        s.mission.wayfound = false;
        s.mission.multiTicket = true;
        s.mission.specDone = false;
        s.mission.grilled = false;
        s.mission.jargonFog = false; s.mission.jargonCleared = true;
        s.mission.backlogChaos = false; s.mission.triaged = true;
        s.mission.bugActive = false; s.mission.bugFixed = true; s.mission.bugOnly = false;
        s.mission.externalUnknown = false; s.mission.researched = true;
        s.mission.stakeholderBlocked = false; s.mission.questionnaireDone = true;
        s.mission.uiFog = false; s.mission.prototypeReturned = true;
        s.mission.humanWall = false; s.mission.wizardDone = true;
        s.mission.mudDebt = false; s.mission.archRefactored = true;
        s.shelf.wayfinderMap = null;
        s.hoursLeft = 10;
        window.__GA__.restore(s);
        window.__GA__.step('wayfinder');
        window.__GA__.step('clear');
      });

      await page.waitForSelector('#hand-cards .playing-card.is-wayfinder-branch-card');
      await page.waitForSelector('#denis-hack-pocket:not([hidden]) .denis-hack-btn');

      const wfMobile = await page.evaluate(() => ({
        modalHidden: Boolean(document.getElementById('wayfinder-choice-modal')?.hidden),
        branchCount: document.querySelectorAll('#hand-cards .playing-card.is-wayfinder-branch-card').length,
        denisVisible: !document.getElementById('denis-hack-pocket')?.hidden,
      }));
      assert.equal(wfMobile.modalHidden, true, '390x844 roguelite_v1 must keep #wayfinder-choice-modal hidden');
      assert.ok(wfMobile.branchCount >= 2, `Expected >=2 direct Wayfinder branch cards, got ${wfMobile.branchCount}`);
      assert.equal(wfMobile.denisVisible, true, 'Denis Hack pocket must coexist with direct Wayfinder branch cards');

      await assertLayoutHygiene(page, 'm4-mobile-390-wayfinder-direct-denis-en', {
        consoleErrors, pageErrors, failedResources, expectedLang: 'en', checkLangPurity: true,
      });

      // Trigger Denis Hack via mobile tap (confirm dock if shown on touch viewport) and verify denis_bomb + shortcut_risk SFX cues
      await page.evaluate(() => { window.__GA_SOUND__?.clearRecentCues?.(); });
      await page.locator('#denis-hack-pocket .denis-hack-btn').tap();
      const confirmDockVisible = await page.evaluate(() => !document.getElementById('mobile-confirm-dock')?.hidden);
      if (confirmDockVisible) {
        await page.locator('#mobile-confirm-play').tap();
      }
      await page.waitForFunction(() => window.__GA__.state().mission.denisHackUsedThisStage === true);
      const cuesAfterHack = await page.evaluate(() => window.__GA_SOUND__?.recentCues || []);
      assert.ok(cuesAfterHack.includes('shortcut_risk'), `Denis Hack must emit shortcut_risk cue, got ${JSON.stringify(cuesAfterHack)}`);
      assert.ok(cuesAfterHack.includes('denis_bomb'), `Denis Hack must emit denis_bomb cue, got ${JSON.stringify(cuesAfterHack)}`);
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ run-ux-polish-m4 (native <dialog> audio mood, Denis Hack focus+D hotkey, 5-day & Overtime stop celebrations, 390px RU Ask Matt & red-shift contrast, direct Wayfinder + Denis Hack mobile)');
}

// 8. Wave M5: Skill Codex lessonReview & Skill Mastery parity in Run Mode (including Overtime)
export async function runCodexLessonReviewAndMastery(browser) {
  const { ctx, page, consoleErrors, pageErrors, failedResources } = await openRunPage(browser, {
    url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
  });
  try {
    await page.waitForSelector('#run-map-panel:not([hidden])');
    await page.click('[data-ga-action="choose_node_0"]');
    await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
    await page.waitForSelector('#hand-cards .playing-card');

    // Trigger a genuine reviewable mistake on Run Day 1 without mutating state
    const day1Mistake = await page.evaluate(() => {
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
    assert.ok(day1Mistake, 'Run Day 1 must allow triggering a genuine reviewable mistake');

    // Open Skill Codex -> verify live lessonReview card renders across EN/ZH/RU
    await page.click('#codex-btn');
    await page.waitForSelector('#codex-modal:not([hidden])');
    await page.waitForSelector('#book-page .book-review summary');
    const summaryEn = (await page.textContent('#book-page .book-review summary'))?.trim() || '';
    assert.ok(summaryEn.includes('Worth revisiting'), `EN Run lessonReview summary mismatch: ${summaryEn}`);
    assert.equal(/\bStage 10\b/.test(summaryEn), false, `Run Day 1 lessonReview must not display misleading Stage 10: ${summaryEn}`);

    await page.click('#book-page .book-review summary');
    await page.waitForSelector('#book-page .book-review [data-book^="lesson/"]');
    await page.waitForSelector('#book-page .book-review [data-book^="card/"]');

    for (const loc of ['zh', 'ru', 'en']) {
      await switchLocale(page, loc, '#codex-locale-btn');
      const reviewText = (await page.innerText('#book-page .book-review'))?.trim() || '';
      assert.ok(reviewText.length > 12, `${loc}: Run lessonReview body must be non-empty`);
      assert.equal(/Stage 10|Этап\s*10|第\s*10\s*关/.test(reviewText), false, `${loc}: Run Day 1 review must not show Stage 10: ${reviewText}`);
      if (loc === 'zh') {
        assert.match(reviewText, HAN_RE, `ZH Run lessonReview must render Chinese: ${reviewText}`);
        assert.equal(CYRILLIC_RE.test(reviewText), false, `ZH Run lessonReview leaked Cyrillic: ${reviewText}`);
      } else if (loc === 'ru') {
        assert.match(reviewText, CYRILLIC_RE, `RU Run lessonReview must render Russian: ${reviewText}`);
      } else {
        assert.equal(CYRILLIC_RE.test(reviewText), false, `EN Run lessonReview leaked Cyrillic: ${reviewText}`);
      }
      await assertLayoutHygiene(page, `run-m5-codex-review-${loc}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
      });
    }

    // Open linked Skill Comic and navigate back cleanly
    await page.click('#book-page .book-review [data-book^="lesson/"]');
    await page.waitForSelector('.book-comic article');
    assert.equal(await page.locator('.book-comic article').count(), 3, 'Linked lesson comic must show 3 panels');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#book-page .book-review');
    await page.click('#codex-done-btn');
    await page.waitForFunction(() => document.getElementById('codex-modal')?.hidden === true);

    // Play organically through Days 1..5 -> Friday Boss -> enter Overtime Day 6
    await autoplayRunUntil(
      page,
      ({ state }) => state.run?.phase === 'overtime_choice',
      { maxSteps: 220 },
    );
    await page.waitForSelector('#overtime-modal:not([hidden])');
    const masteryBeforeOt = await page.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-mastery-v1') || '{}'));
    await page.click('#overtime-enter-btn');
    await page.waitForSelector('#run-map-panel:not([hidden])');
    await page.click('[data-ga-action="choose_node_0"]');
    await page.waitForFunction(() => document.getElementById('run-map-panel')?.hidden === true);
    const masteryAtDay6Start = await page.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-mastery-v1') || '{}'));
    const day6TokensBeforePlay = Object.values(masteryAtDay6Start.skills || {})
      .flatMap((s) => [...(s.applied || []), ...(s.solo || [])])
      .filter((tok) => tok === 'run:d6');
    assert.deepEqual(day6TokensBeforePlay, [], 'R1-F2: enter_overtime + choose_node_0 must not award run:d6 mastery before any Day 6 skill is played');
    assert.deepEqual(masteryAtDay6Start, masteryBeforeOt, 'R1-F2: Overtime/map transitions alone must leave skill-grill-mastery-v1 unchanged');

    // Trigger a reviewable mistake on Overtime Day 6 and verify Skill Codex updates lessonReview
    const otMistake = await page.evaluate(() => {
      const reviewable = new Set([
        'clearTooEarly', 'clearLostThread', 'clearLostThreadCompact', 'tacticalTornado',
        'clearWipedGrillMe', 'offRepoUseGrillMe', 'clearWipedRedTest', 'needDiagnose',
        'compactEarly', 'misalignment', 'needHandoffFirst', 'needHandoffBack', 'uiFogBlocked',
        'needSpecFirst', 'needSpecAndTickets', 'needTicketsFirst', 'ticketsRepeated',
        'needClearBetweenTickets', 'useImplementForSingle', 'wayfinderNeedClear', 'needWayfinder',
      ]);
      const beforeLen = window.__GA__.state().runLog?.length || 0;
      const probeOrder = ['implement', 'implement-spec', 'to-tickets', 'to-spec', 'prototype', 'compact', 'clear'];
      const legalIds = new Set(window.__GA__.legalActions().map((a) => (typeof a === 'string' ? a : a?.id)));
      for (const act of probeOrder) {
        if (!legalIds.has(act)) continue;
        const snap = window.__GA__.snapshot();
        window.__GA__.step(act);
        const st = window.__GA__.state();
        const last = st.runLog?.at(-1);
        if (st.runLog.length > beforeLen && last && last.ok === false && reviewable.has(last.notice)) {
          return { act, notice: last.notice, day: st.run.day };
        }
        window.__GA__.restore(snap);
      }
      return null;
    });
    assert.ok(otMistake && otMistake.day === 6, `Overtime Day 6 must record a reviewable mistake, got ${JSON.stringify(otMistake)}`);

    await page.click('#codex-btn');
    await page.waitForSelector('#codex-modal:not([hidden])');
    await page.waitForSelector('#book-page .book-review summary');
    await page.click('#codex-done-btn');
    await page.waitForFunction(() => document.getElementById('codex-modal')?.hidden === true);

    // Complete Overtime Day 6 -> lock in record via Finish Run
    const afterDay6 = await autoplayRunUntil(
      page,
      ({ state }) => state.run?.phase === 'overtime_choice' && state.run?.completedNodes?.length >= 6,
      { maxSteps: 90 },
    );
    assert.equal(afterDay6.state.run.completedNodes.length, 6);
    await page.waitForSelector('#overtime-modal:not([hidden])');
    await page.click('#overtime-finish-btn');
    await page.waitForSelector('#end:not([hidden])');
    await page.waitForSelector('#end-debrief .book-review summary');

    // Verify Skill Mastery persisted to skill-grill-mastery-v1 with Run day tokens (including Overtime)
    const masteryRaw = await page.evaluate(() => localStorage.getItem('skill-grill-mastery-v1'));
    assert.ok(masteryRaw, 'Run completion must persist skill-grill-mastery-v1');
    const masteryData = JSON.parse(masteryRaw);
    const pilotSkills = ['clear', 'grill', 'handoff'];
    const masteredIds = pilotSkills.filter((id) => (masteryData.skills?.[id]?.solo?.length || 0) >= 2);
    const runTokens = pilotSkills.flatMap((id) => masteryData.skills?.[id]?.applied || []).filter((tok) => typeof tok === 'string' && tok.startsWith('run:d'));
    assert.ok(runTokens.length >= 2, `Expected >=2 distinct run:dN mastery marks, got ${JSON.stringify(masteryData)}`);
    assert.ok(masteredIds.length >= 1, `Expected >=1 pilot skill mastered across 6-day Run, got ${JSON.stringify(masteryData)}`);

    // Reload a fresh Run page in the same context (preserving localStorage) and verify Codex Mastery UI across EN/ZH/RU
    await page.goto(`${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__GA_READY__ === true);
    await page.click('#codex-btn');
    await page.waitForSelector('#codex-modal:not([hidden])');

    // Verify card-level status badge reflects Mastery/Applied
    const firstMasteredId = masteredIds[0];
    const badgeEn = (await page.textContent(`.codex-card[data-codex-id="${firstMasteredId}"] .codex-badge.seen`))?.trim() || '';
    assert.equal(badgeEn, 'Mastered', `EN Codex card badge for ${firstMasteredId} must show Mastered, got "${badgeEn}"`);

    // Open Mastery collection view and verify EN / ZH / RU rendering & zero slug leaks
    await page.click('#book-tools [data-book="collection"]');
    await page.waitForSelector('#book-page .book-tiles article');
    for (const [loc, expectedBadge, expectedDayRe] of [
      ['zh', '已精通', /第 \d+ 天/],
      ['ru', 'Освоено', /День \d+/],
      ['en', 'Mastered', /\bDay \d+/],
    ]) {
      await switchLocale(page, loc, '#codex-locale-btn');
      const tilesText = (await page.innerText('#book-page .book-tiles'))?.trim() || '';
      assert.ok(tilesText.toLowerCase().includes(expectedBadge.toLowerCase()), `${loc}: Mastery tiles missing "${expectedBadge}": ${tilesText}`);
      assert.match(tilesText, expectedDayRe, `${loc}: Mastery tiles missing localized Run day label: ${tilesText}`);
      assert.equal(/run:d\d+/.test(tilesText), false, `${loc}: Mastery tiles leaked raw run:dN token: ${tilesText}`);
      await assertLayoutHygiene(page, `run-m5-codex-mastery-${loc}`, {
        consoleErrors, pageErrors, failedResources, expectedLang: loc, checkLangPurity: true,
      });
    }
  } finally {
    await ctx.close();
  }
  console.log('✓ run-codex-lesson-review-and-mastery (Day 1 + Overtime Day 6 lessonReview, skill-grill-mastery-v1 persistence, EN/ZH/RU Codex Mastery)');
}

const SUITES = [
  { name: 'run-smoke', fn: runSmoke },
  { name: 'run-map-and-forks', fn: runMapAndForks },
  { name: 'run-overtime-e2e', fn: runOvertimeEndToEnd },
  { name: 'run-personas-and-lena-5th-slot', fn: runPersonasAndLenaFifthSlot },
  { name: 'run-denis-hack', fn: runDenisHackFlow },
  { name: 'run-mobile-hybrid-m2', fn: runMobileHybridM2AndLocales },
  { name: 'run-nav-and-storage-sync', fn: runNavAndStorageSync },
  { name: 'run-ux-polish-m4', fn: runUxPolishM4 },
  { name: 'run-codex-lesson-review-and-mastery', fn: runCodexLessonReviewAndMastery },
];

export async function runE2eSuite(browser, options = {}) {
  const { filter = '', smokeOnly = false } = options;
  const targets = smokeOnly
    ? SUITES.filter((s) => s.name === 'run-smoke')
    : SUITES.filter((s) => !filter || s.name.toLowerCase().includes(filter.toLowerCase()) || new RegExp(filter, 'i').test(s.name));

  assert.ok(targets.length > 0, `No run.e2e suites matched filter "${filter}"`);
  for (const suite of targets) {
    await suite.fn(browser);
  }
  return targets.length;
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  const t0 = Date.now();
  const browser = await chromium.launch({ headless: true });
  try {
    const ran = await runE2eSuite(browser, opts);
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`\nALL RUN E2E CHECKS PASSED (${ran} suite(s), ${sec}s, 0 errors)!`);
  } finally {
    await browser.close();
  }
}
