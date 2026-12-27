import assert from 'node:assert/strict';

import {
  BASE_URL,
  PUBLIC_DIR,
  createGamePage,
  openModePage,
} from './e2e-helper.mjs';

function parseRgb(str) {
  const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function rgbLuminance([r, g, b]) {
  const [rr, gg, bb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rr + 0.7152 * gg + 0.0722 * bb;
}

function rgbContrast(fg, bg) {
  const l1 = rgbLuminance(fg);
  const l2 = rgbLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export async function ux0009MobileA11yAudioI18n(browser) {
  // 1. Mobile 390x844 Daily #360 (2026-12-26) across EN / ZH / RU:
  //    - Zero overlap between .c-badges and .c-cmd (/grill-me, /grill-with-docs)
  //    - Touch target height >= 28px & font >= 11px for interactive pills, track steps, #hint-info-btn
  //    - RU #hint-btn ("Спросить Мэтта") does NOT break mid-word into 3 lines or clip
  //    - Explicit card deselection via #mobile-confirm-cancel & second tap in Daily
  //    - Side-mode bridge intro copy has NO desktop-only "2×2 left panel" text on 390x844
  //    - Tab/Shift+Tab focused elements are NOT covered by fixed #mobile-confirm-dock
  //    - ZH dilemma banner uses full-width "："
  for (const loc of ['en', 'zh', 'ru']) {
    const { ctx, page, consoleErrors, pageErrors, failedResources } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=daily&date=2026-12-26&lang=${loc}&fast=1`,
      viewport: { width: 390, height: 844 },
      mobile: true,
    });
    try {
      // If side-mode bridge is visible on first entry, verify mobile-adapted copy then dismiss
      const bridgeVisible = await page.evaluate(() => !document.getElementById('side-mode-bridge-modal')?.hidden);
      if (bridgeVisible) {
        const bridgeText = await page.locator('#side-mode-bridge-list').innerText();
        assert.equal(
          /2×2|2x2|on the left|слева|左侧/i.test(bridgeText),
          false,
          `Mobile 390x844 (${loc}) Daily side-mode bridge must not mention desktop left 2x2 panel: ${bridgeText}`,
        );
        await page.locator('#side-mode-bridge-go').tap();
        await page.waitForFunction(() => document.getElementById('side-mode-bridge-modal')?.hidden === true);
      }

      await page.waitForSelector('#hand-cards .playing-card');

      const geom = await page.evaluate(() => {
        const overlaps = [];
        for (const card of document.querySelectorAll('#hand-cards .playing-card')) {
          const badges = card.querySelector('.c-badges');
          const cmd = card.querySelector('.c-cmd');
          if (!badges || !cmd) continue;
          const b = badges.getBoundingClientRect();
          const c = cmd.getBoundingClientRect();
          if (b.width <= 0 || b.height <= 0 || c.width <= 0 || c.height <= 0) continue;
          const intersectX = Math.min(b.right, c.right) - Math.max(b.left, c.left);
          const intersectY = Math.min(b.bottom, c.bottom) - Math.max(b.top, c.top);
          if (intersectX > 1 && intersectY > 1) {
            overlaps.push({
              action: card.dataset.gaAction,
              cmd: cmd.textContent.trim(),
              badgesBottom: Math.round(b.bottom),
              cmdTop: Math.round(c.top),
            });
          }
        }

        const pillChecks = [];
        for (const sel of [
          '#mission-scale-pill',
          '#mission-brief-btn',
          '#mission-rank-pill',
          '#mission-caprice-pill',
          '#hint-info-btn',
          '.shelf-track-step',
        ]) {
          for (const el of document.querySelectorAll(sel)) {
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            if (el.hidden || st.display === 'none' || r.width === 0 || r.height === 0) continue;
            pillChecks.push({
              sel,
              id: el.id || el.textContent.trim().slice(0, 16),
              height: Math.round(r.height * 10) / 10,
              fontSize: Math.round(parseFloat(st.fontSize) * 10) / 10,
            });
          }
        }

        const hintBtn = document.getElementById('hint-btn');
        let hintLines = 0;
        let hintFirstWordBroken = false;
        if (hintBtn && hintBtn.firstChild && hintBtn.firstChild.nodeType === Node.TEXT_NODE) {
          const txt = hintBtn.firstChild.textContent || '';
          const firstSpace = txt.indexOf(' ');
          if (firstSpace > 0) {
            const r1 = document.createRange();
            r1.setStart(hintBtn.firstChild, 0);
            r1.setEnd(hintBtn.firstChild, firstSpace);
            hintFirstWordBroken = r1.getClientRects().length > 1;
          }
          const rAll = document.createRange();
          rAll.selectNodeContents(hintBtn.firstChild);
          hintLines = rAll.getClientRects().length;
        }

        const dilemmaText = document.getElementById('dilemma-banner')?.hidden === false
          ? document.getElementById('dilemma-banner').textContent.trim()
          : '';

        return {
          overlaps,
          pillChecks,
          hintText: hintBtn?.textContent?.trim() || '',
          hintScrollW: hintBtn?.scrollWidth || 0,
          hintClientW: hintBtn?.clientWidth || 0,
          hintLines,
          hintFirstWordBroken,
          dilemmaText,
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
        };
      });

      assert.deepEqual(geom.overlaps, [], `Daily #360 (${loc}) 390x844 badge/title overlap: ${JSON.stringify(geom.overlaps)}`);
      assert.ok(geom.overflowX <= 0, `Daily #360 (${loc}) 390x844 horizontal overflow: ${geom.overflowX}px`);
      for (const p of geom.pillChecks) {
        assert.ok(p.height >= 28, `Daily #360 (${loc}) ${p.sel} (${p.id}) height ${p.height}px < 28px`);
        assert.ok(p.fontSize >= 11, `Daily #360 (${loc}) ${p.sel} (${p.id}) fontSize ${p.fontSize}px < 11px`);
      }
      if (loc === 'ru') {
        assert.equal(geom.hintFirstWordBroken, false, `RU #hint-btn "${geom.hintText}" must not break first word mid-word`);
        assert.ok(geom.hintLines <= 2, `RU #hint-btn "${geom.hintText}" must not wrap into 3+ lines (got ${geom.hintLines})`);
        assert.ok(geom.hintScrollW <= geom.hintClientW + 1, `RU #hint-btn must not clip horizontally`);
      }
      if (loc === 'zh' && geom.dilemmaText) {
        assert.ok(geom.dilemmaText.includes('：') && !geom.dilemmaText.includes(':'), `ZH dilemma banner must use full-width colon: "${geom.dilemmaText}"`);
      }

      // Explicit deselect in Daily on mobile: #mobile-confirm-cancel must be visible & clear selection
      const firstCard = page.locator('#hand-cards .playing-card:not(:disabled)').first();
      await firstCard.tap();
      await page.waitForSelector('#mobile-confirm-dock.is-active');
      assert.equal(
        await page.evaluate(() => document.getElementById('mobile-confirm-cancel')?.hidden === false),
        true,
        `Daily (${loc}) mobile must show #mobile-confirm-cancel`,
      );
      await page.locator('#mobile-confirm-cancel').tap();
      await page.waitForFunction(() => !document.getElementById('mobile-confirm-dock')?.classList.contains('is-active'));

      // Also test Tab navigation clearance against fixed #mobile-confirm-dock on EN
      if (loc === 'en') {
        await page.locator('#hand-cards .playing-card:not(:disabled)').first().focus();
        for (let step = 0; step < 6; step += 1) {
          await page.keyboard.press('Tab');
          const check = await page.evaluate(() => {
            const el = document.activeElement;
            const dock = document.getElementById('mobile-confirm-dock');
            if (!el || !dock || dock.hidden || dock.contains(el)) return { skip: true };
            const r = el.getBoundingClientRect();
            const d = dock.getBoundingClientRect();
            const cx = Math.max(1, Math.min(window.innerWidth - 1, r.left + r.width / 2));
            const cy = Math.max(1, Math.min(window.innerHeight - 1, r.top + r.height / 2));
            const hit = document.elementFromPoint(cx, cy);
            return {
              skip: false,
              id: el.id || el.dataset?.gaAction || el.tagName,
              elBottom: Math.round(r.bottom),
              dockTop: Math.round(d.top),
              coveredByDock: Boolean(hit && dock.contains(hit)),
            };
          });
          if (!check.skip) {
            assert.equal(
              check.coveredByDock,
              false,
              `Mobile Tab focused "${check.id}" covered by #mobile-confirm-dock (elBottom=${check.elBottom}, dockTop=${check.dockTop})`,
            );
          }
        }
      }

      assert.deepEqual(consoleErrors, [], `Daily #360 (${loc}) console errors: ${consoleErrors.join('; ')}`);
      assert.deepEqual(pageErrors, [], `Daily #360 (${loc}) page errors: ${pageErrors.join('; ')}`);
      assert.deepEqual(failedResources, [], `Daily #360 (${loc}) failed resources: ${failedResources.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // 2. Mobile 390x844 Run explicit deselect + Run side-mode bridge mobile text
  {
    const { ctx, page } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=run&seed=42&lang=en&fast=1`,
      viewport: { width: 390, height: 844 },
      mobile: true,
    });
    try {
      const bridgeVisible = await page.evaluate(() => !document.getElementById('side-mode-bridge-modal')?.hidden);
      if (bridgeVisible) {
        const txt = await page.locator('#side-mode-bridge-list').innerText();
        assert.equal(/2×2|2x2|on the left/i.test(txt), false, `Mobile Run bridge must match device: ${txt}`);
        await page.locator('#side-mode-bridge-go').tap();
      }
      await page.waitForSelector('#run-fork-grid .run-node-btn');
      await page.locator('#run-fork-grid .run-node-btn[data-ga-action="choose_node_0"]').tap();
      await page.waitForSelector('#hand-cards .playing-card');
      await page.locator('#hand-cards .playing-card:not(:disabled)').first().tap();
      await page.waitForSelector('#mobile-confirm-dock.is-active');
      assert.equal(
        await page.evaluate(() => document.getElementById('mobile-confirm-cancel')?.hidden === false),
        true,
        'Run mobile must show #mobile-confirm-cancel',
      );
      await page.locator('#mobile-confirm-cancel').tap();
      await page.waitForFunction(() => !document.getElementById('mobile-confirm-dock')?.classList.contains('is-active'));
    } finally {
      await ctx.close();
    }
  }

  // 3. Mobile 390x844 Ship Week Stage 1: cancelling #workshop returns focus cleanly to the card (never BODY)
  {
    const { ctx, page } = await openModePage(browser, {
      url: `${BASE_URL}/?seed=11&lang=en&fast=1`,
      viewport: { width: 390, height: 844 },
      mobile: true,
    });
    try {
      if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
        await page.locator('#comic-skip').tap();
      }
      await page.waitForSelector('#hand-cards .playing-card[data-ga-action="grill"]');
      await page.locator('#hand-cards .playing-card[data-ga-action="grill"]').tap();
      await page.waitForSelector('#mobile-confirm-dock.is-active');
      await page.locator('#mobile-confirm-play').tap();
      await page.waitForSelector('#workshop[open]');
      await page.locator('#workshop-cancel').tap();
      await page.waitForFunction(() => !document.getElementById('workshop'));
      const afterFocus = await page.evaluate(() => ({
        tag: document.activeElement?.tagName,
        action: document.activeElement?.dataset?.gaAction || '',
      }));
      assert.notEqual(afterFocus.tag, 'BODY', 'Cancelling #workshop on mobile must not drop focus to BODY');
      assert.equal(afterFocus.action, 'grill', `Cancelling #workshop on mobile must return focus to grill card, got ${JSON.stringify(afterFocus)}`);
    } finally {
      await ctx.close();
    }
  }

  // 4. Desktop 1280x800: First-contact clarity (collapsed early /clear forecast, workshop badge),
  //    comic overlay SR isolation + live announcement, #mission-scale-pill ARIA,
  //    hotkeys (M inside #project-journal & #workshop, full-width ？, e.code, isComposing, guarded 1-5/C on #skip-cards),
  //    #skip-cards on Run Map, WCAG 2.2 AA contrast ratios >= 4.5:1
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => pageErrors.push(e.message));
    try {
      await page.goto(`${BASE_URL}/?seed=11&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);

      // Comic overlay SR isolation & live announcement
      const comicVisible = await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden);
      if (comicVisible) {
        const comicA11y = await page.evaluate(() => {
          const panels = [...document.querySelectorAll('#comic-panels .comic-panel')];
          const active = panels.filter((p) => p.getAttribute('aria-current') === 'step');
          const hiddenInactive = panels.filter((p) => p.getAttribute('aria-hidden') === 'true');
          return {
            total: panels.length,
            activeCount: active.length,
            hiddenInactiveCount: hiddenInactive.length,
            srText: document.getElementById('sr-live-region')?.textContent?.trim() || '',
          };
        });
        assert.equal(comicA11y.activeCount, 1, 'Comic overlay must mark exactly 1 active panel');
        assert.equal(comicA11y.hiddenInactiveCount, comicA11y.total - 1, 'Comic overlay must hide inactive panels from SR');
        assert.ok(comicA11y.srText.length > 0, 'Comic overlay must announce active panel in #sr-live-region');
        await page.click('#comic-skip');
        await page.waitForFunction(() => document.getElementById('comic-overlay')?.hidden === true);
      }

      // First-contact clarity: collapsed early /clear forecast + workshop badge + ARIA checks
      const stage1Check = await page.evaluate(() => {
        const clearEl = document.getElementById('stack-clear-preview');
        const clearRect = clearEl && !clearEl.hidden ? clearEl.getBoundingClientRect() : null;
        const grillCard = document.querySelector('#hand-cards .playing-card[data-ga-action="grill"]');
        const setupCard = document.querySelector('#hand-cards .playing-card[data-ga-action="setup"]');
        const scalePill = document.getElementById('mission-scale-pill');
        const liveRegions = [...document.querySelectorAll('[aria-live]')];
        const nestedLive = liveRegions.some((el) => el.parentElement?.closest('[aria-live]'));
        return {
          clearHidden: Boolean(clearEl?.hidden),
          clearEarlyCollapsed: Boolean(clearEl?.classList.contains('is-early-collapsed')),
          clearHeight: clearRect ? Math.round(clearRect.height) : 0,
          grillKind: grillCard?.dataset?.cardKind || '',
          grillHasWorkshopBadge: Boolean(grillCard?.querySelector('.pill-workshop')),
          setupKind: setupCard?.dataset?.cardKind || '',
          setupHasWorkshopBadge: Boolean(setupCard?.querySelector('.pill-workshop')),
          scaleAriaControls: scalePill?.getAttribute('aria-controls') || '',
          scaleAriaHaspopup: scalePill?.getAttribute('aria-haspopup') || '',
          liveCount: liveRegions.length,
          nestedLive,
        };
      });

      if (!stage1Check.clearHidden) {
        assert.equal(stage1Check.clearEarlyCollapsed, true, 'Stage 1 Turn 0 /clear forecast must start collapsed');
        assert.ok(stage1Check.clearHeight <= 54, `Collapsed Stage 1 /clear forecast must be compact (<=54px), got ${stage1Check.clearHeight}px`);
      }
      assert.equal(stage1Check.grillKind, 'workshop');
      assert.equal(stage1Check.grillHasWorkshopBadge, true, '/grill-with-docs must display a visual workshop badge');
      assert.equal(stage1Check.setupKind, 'instant');
      assert.equal(stage1Check.setupHasWorkshopBadge, false, 'Instant card /setup must not have workshop badge');
      assert.equal(stage1Check.scaleAriaControls, 'project-journal', 'Ship Week #mission-scale-pill must control #project-journal, not #card-info');
      assert.equal(stage1Check.scaleAriaHaspopup, 'dialog');
      assert.ok(stage1Check.liveCount >= 1 && stage1Check.liveCount <= 2, `Expected 1-2 aria-live regions, got ${stage1Check.liveCount}`);
      assert.equal(stage1Check.nestedLive, false, 'Nested aria-live regions must be eliminated');

      // Single-key move guard: pressing '1' while focused on #skip-cards must NOT spend a move
      await page.focus('#skip-cards');
      const turnBeforeGuard = await page.evaluate(() => window.__GA__.state().turn);
      await page.keyboard.press('1');
      assert.equal(await page.evaluate(() => window.__GA__.state().turn), turnBeforeGuard, 'Pressing 1 while focused on #skip-cards must not spend a move');

      // Full-width ？ opens Rules guide
      await page.evaluate(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '？', bubbles: true, cancelable: true }));
      });
      await page.waitForFunction(() => document.getElementById('guide')?.hidden === false);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('guide')?.hidden === true);

      // M inside #project-journal toggles masterMuted (including via layout-independent e.code='KeyM' with Cyrillic key)
      await page.click('#mission-brief-btn');
      await page.waitForSelector('#project-journal[open]');
      const muteBeforeJournal = await page.evaluate(() => Boolean(window.__GA_SOUND__?.masterMuted));
      await page.evaluate(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ь', code: 'KeyM', bubbles: true, cancelable: true }));
      });
      const muteAfterJournal = await page.evaluate(() => Boolean(window.__GA_SOUND__?.masterMuted));
      assert.equal(muteAfterJournal, !muteBeforeJournal, 'M (e.code=KeyM) must toggle mute inside #project-journal');
      await page.click('#project-close');
      await page.waitForFunction(() => !document.getElementById('project-journal')?.open);

      // M inside #workshop toggles masterMuted, and isComposing=true in interview does NOT click an answer
      await page.click('#hand-cards .playing-card[data-ga-action="grill"]');
      await page.waitForSelector('#workshop[open]');
      const muteBeforeWorkshop = await page.evaluate(() => Boolean(window.__GA_SOUND__?.masterMuted));
      await page.evaluate(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', bubbles: true, cancelable: true }));
      });
      assert.equal(
        await page.evaluate(() => Boolean(window.__GA_SOUND__?.masterMuted)),
        !muteBeforeWorkshop,
        'M must toggle mute inside #workshop',
      );
      await page.evaluate(() => {
        const dlg = document.getElementById('workshop');
        dlg?.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', isComposing: true, bubbles: true, cancelable: true }));
      });
      assert.equal(await page.evaluate(() => Boolean(document.getElementById('workshop')?.open)), true, 'isComposing=true digit in #workshop interview must not click answer');
      await page.click('#workshop-cancel');
      await page.waitForFunction(() => !document.getElementById('workshop'));

      // Codex search isComposing=true Escape must NOT clear search value
      await page.click('#codex-btn');
      await page.waitForFunction(() => document.getElementById('codex-modal')?.hidden === false);
      await page.fill('#codex-search', 'grill');
      await page.evaluate(() => {
        const inp = document.getElementById('codex-search');
        inp?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true }));
      });
      assert.equal(await page.inputValue('#codex-search'), 'grill', 'isComposing=true Escape in #codex-search must not clear search');
      await page.click('#codex-close');

      // Computed WCAG 2.2 AA contrast ratios >= 4.5:1 on live styles
      const contrastSamples = await page.evaluate(() => {
        const resolveOpaqueBg = (el) => {
          let node = el;
          while (node && node !== document.documentElement) {
            const bg = getComputedStyle(node).backgroundColor;
            const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
            if (m && (m[4] === undefined || parseFloat(m[4]) >= 0.85)) return bg;
            node = node.parentElement;
          }
          return 'rgb(249, 223, 223)';
        };
        const stage = document.getElementById('stage');
        // 1. Boss telegraph badge (normal + feint)
        const bossArena = document.getElementById('boss-arena');
        const prevBossHidden = bossArena.hidden;
        bossArena.hidden = false;
        const card = document.getElementById('boss-telegraph-card');
        const badge = document.getElementById('boss-attack-badge');
        card.classList.remove('is-feint');
        const normalBadge = { fg: getComputedStyle(badge).color, bg: resolveOpaqueBg(badge) };
        card.classList.add('is-feint');
        const feintBadge = { fg: getComputedStyle(badge).color, bg: resolveOpaqueBg(badge) };
        card.classList.remove('is-feint');
        bossArena.hidden = prevBossHidden;

        // 2. Dumb Zone Smart ruler mark (.ruler-mark.m100)
        const prevZone = stage.dataset.zone;
        stage.dataset.zone = 'dumb';
        const smartMark = document.getElementById('flask-mark-smart');
        const dumbSmart = {
          fg: getComputedStyle(smartMark).color,
          bg: resolveOpaqueBg(smartMark),
        };
        stage.dataset.zone = prevZone;

        // 3. .shelf-track-sep
        const sep = document.querySelector('.shelf-track-sep') || (() => {
          const s = document.createElement('span');
          s.className = 'shelf-track-sep';
          document.getElementById('shelf-space').appendChild(s);
          return s;
        })();
        const shelfSep = {
          fg: getComputedStyle(sep).color,
          bg: resolveOpaqueBg(sep),
        };
        return { normalBadge, feintBadge, dumbSmart, shelfSep };
      });
      for (const [label, sample] of Object.entries(contrastSamples)) {
        const fg = parseRgb(sample.fg);
        const bg = parseRgb(sample.bg);
        assert.ok(fg && bg, `Failed to read RGB for ${label}: ${JSON.stringify(sample)}`);
        const cr = rgbContrast(fg, bg);
        assert.ok(cr >= 4.5, `${label} contrast ${cr.toFixed(2)}:1 < 4.5:1 (${sample.fg} on ${sample.bg})`);
      }

      assert.deepEqual(consoleErrors, [], `Desktop UX-0009 console errors: ${consoleErrors.join('; ')}`);
      assert.deepEqual(pageErrors, [], `Desktop UX-0009 page errors: ${pageErrors.join('; ')}`);
    } finally {
      await ctx.close();
    }
  }

  // 5. Web Audio: masterMuted=true never creates AudioContext on first click/Tab; zeroed sliders show muted icon;
  //    #skip-cards works on Run Map; Canvas VFX never draws raw "choose_nod"
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    await page.addInitScript(() => {
      localStorage.setItem('skill-grill-audio-mix-v1', JSON.stringify({ masterMuted: true, musicVolume: 1, sfxVolume: 1 }));
      localStorage.setItem('skill-grill-side-bridge-v1', JSON.stringify({ run: true, daily: true, boss: true }));
      window.__AUDIO_CTX_CONSTRUCTED__ = 0;
      const OrigAC = window.AudioContext || window.webkitAudioContext;
      if (OrigAC) {
        const WrappedAC = function WrappedAC(...args) {
          window.__AUDIO_CTX_CONSTRUCTED__ += 1;
          return new OrigAC(...args);
        };
        WrappedAC.prototype = OrigAC.prototype;
        window.AudioContext = WrappedAC;
        window.webkitAudioContext = WrappedAC;
      }
      window.__CANVAS_TEXTS__ = [];
      const origFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function patchedFillText(text, ...rest) {
        window.__CANVAS_TEXTS__.push(String(text));
        return origFillText.call(this, text, ...rest);
      };
    });
    try {
      await page.goto(`${BASE_URL}/?mode=run&seed=42&lang=en`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      await page.waitForSelector('#run-fork-grid .run-node-btn');

      // First Tab + real click on side-mode bridge (or title) + #skip-cards while masterMuted=true MUST NOT instantiate AudioContext
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => !document.getElementById('side-mode-bridge-modal')?.hidden)) {
        await page.click('#side-mode-bridge-go');
        await page.waitForFunction(() => document.getElementById('side-mode-bridge-modal')?.hidden === true);
      } else {
        await page.click('#run-map-title');
      }
      await page.focus('#skip-cards');
      await page.keyboard.press('Enter');
      const skipTarget = await page.evaluate(() => ({
        isRunNode: Boolean(document.activeElement?.classList?.contains('run-node-btn')),
        audioCtxCount: window.__AUDIO_CTX_CONSTRUCTED__,
      }));
      assert.equal(skipTarget.isRunNode, true, '#skip-cards on Run Map must focus .run-node-btn');
      assert.equal(skipTarget.audioCtxCount, 0, 'masterMuted=true must not instantiate AudioContext on Tab or click');

      // Pick a Run branch -> verify Canvas VFX never draws raw "choose_nod"
      await page.click('#run-fork-grid .run-node-btn[data-ga-action="choose_node_0"]');
      await page.waitForSelector('#hand-cards .playing-card');
      await page.waitForTimeout(220);
      const canvasTexts = await page.evaluate(() => window.__CANVAS_TEXTS__);
      assert.equal(
        canvasTexts.some((txt) => /choose_nod/i.test(txt)),
        false,
        `Canvas VFX must never draw raw choose_nod, saw: ${JSON.stringify(canvasTexts)}`,
      );

      // Unmute, then zero both volume sliders -> mute button indicator must reflect muted state (🔇 / aria-pressed=true)
      await page.click('#mute-btn');
      await page.click('#pause');
      await page.waitForFunction(() => document.getElementById('menu')?.hidden === false);
      await page.evaluate(() => {
        const m = document.getElementById('music-vol');
        const s = document.getElementById('sfx-vol');
        m.value = '0';
        m.dispatchEvent(new Event('input', { bubbles: true }));
        s.value = '0';
        s.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const muteUi = await page.evaluate(() => ({
        icon: document.getElementById('mute-btn')?.textContent?.trim(),
        pressed: document.getElementById('mute-btn')?.getAttribute('aria-pressed'),
      }));
      assert.equal(muteUi.icon, '🔇', 'Zeroed sliders must display muted 🔇 indicator');
      assert.equal(muteUi.pressed, 'true', 'Zeroed sliders must set aria-pressed="true" on #mute-btn');
    } finally {
      await ctx.close();
    }
  }

  // 6. Live localization race (slow zh.json + fast ru.json -> stays ru) & clicking active RU segment stays RU
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 });
    let releaseZhFetch;
    const zhDelayGate = new Promise((resolve) => { releaseZhFetch = resolve; });
    await page.route('**/i18n/zh.json', async (route) => {
      await zhDelayGate;
      await route.continue();
    });
    try {
      await page.goto(`${BASE_URL}/?seed=11&lang=en&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
        await page.click('#comic-skip');
      }

      // Click ZH (delayed), then immediately click RU (fast)
      await page.click('#locale-btn [data-lang-opt="zh"]');
      await page.click('#locale-btn [data-lang-opt="ru"]');
      await page.waitForFunction(() => document.documentElement.lang === 'ru');
      // Release delayed ZH response and confirm it does NOT overwrite RU
      releaseZhFetch();
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => document.documentElement.lang), 'ru', 'Slow zh.json must never overwrite newer ru choice');

      // Clicking already-active RU segment must NOT toggle back to EN
      await page.click('#locale-btn [data-lang-opt="ru"]');
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => document.documentElement.lang), 'ru', 'Clicking active RU segment must not cycle to EN');
    } finally {
      releaseZhFetch?.();
      await ctx.close();
    }
  }

  // 7. Landing page (/): if zh.json fetch fails, html.lang matches displayed fallback language ('en')
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, {
      routeOptions: { gameDir: PUBLIC_DIR },
    });
    await page.route('**/i18n/landing-zh.json', (route) => route.abort('failed'));
    try {
      await page.goto(`${BASE_URL}/?lang=zh`, { waitUntil: 'networkidle' });
      await page.evaluate(() => window.__LANDING_I18N__?.ready);
      const landingCheck = await page.evaluate(() => ({
        lang: document.documentElement.lang,
        campaignLabel: document.getElementById('label-campaign')?.textContent?.trim() || '',
      }));
      assert.equal(landingCheck.lang, 'en', `Landing fallback html.lang must be 'en' when zh.json fails, got '${landingCheck.lang}'`);
      assert.equal(landingCheck.campaignLabel, 'Ship Week');
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ ux-0009-mobile-a11y-audio-i18n (390x844 Daily #360 EN/ZH/RU, touch targets, dock Tab clearance, workshop focus, clarity, hotkeys/IME, WCAG >=4.5:1, AudioContext mute, locale race, landing fallback, Canvas token)');
}
