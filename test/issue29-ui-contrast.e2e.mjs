import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  BASE_URL,
  openModePage,
  switchLocale,
  withSuiteArtifacts,
} from './e2e-helper.mjs';

// Shared in-page WCAG 2.2 relative luminance & effective composited contrast helper.
const CONTRAST_HELPERS_SRC = `
function parseRgba(str) {
  const m = String(str || '').match(/rgba?\\((\\d+(?:\\.\\d+)?)[,\\s]+(\\d+(?:\\.\\d+)?)[,\\s]+(\\d+(?:\\.\\d+)?)(?:[,\\s/]+(\\d+(?:\\.\\d+)?))?/i);
  if (!m) return { r: 0, g: 0, b: 0, a: 0 };
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
}
function compositeOver(fg, bg) {
  const a = fg.a;
  const outA = a + bg.a * (1 - a);
  if (outA <= 0) return { r: 255, g: 255, b: 255, a: 0 };
  return {
    r: (fg.r * a + bg.r * bg.a * (1 - a)) / outA,
    g: (fg.g * a + bg.g * bg.a * (1 - a)) / outA,
    b: (fg.b * a + bg.b * bg.a * (1 - a)) / outA,
    a: outA,
  };
}
function effectiveChain(el) {
  const chain = [];
  let cur = el;
  while (cur && cur.nodeType === 1) {
    chain.push(cur);
    cur = cur.parentElement;
  }
  chain.reverse();
  let bg = { r: 255, g: 255, b: 255, a: 1 };
  let fg = null;
  for (const node of chain) {
    const cs = getComputedStyle(node);
    const op = Number(cs.opacity ?? 1);
    const nodeBg = parseRgba(cs.backgroundColor);
    if (nodeBg.a > 0) {
      bg = compositeOver({ ...nodeBg, a: nodeBg.a * op }, bg);
    }
    if (node === el) {
      const textCol = parseRgba(cs.color);
      // Effective text color includes opacity of el and its ancestors over backdrop behind el
      let ancOp = 1;
      for (const aNode of chain) ancOp *= Number(getComputedStyle(aNode).opacity ?? 1);
      fg = compositeOver({ ...textCol, a: textCol.a * ancOp }, bg);
    }
  }
  return { fg, bg };
}
function relLum(c) {
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}
function contrastRatio(el) {
  const { fg, bg } = effectiveChain(el);
  const l1 = Math.max(relLum(fg), relLum(bg));
  const l2 = Math.min(relLum(fg), relLum(bg));
  return {
    ratio: Number(((l1 + 0.05) / (l2 + 0.05)).toFixed(2)),
    fg: \`rgb(\${Math.round(fg.r)},\${Math.round(fg.g)},\${Math.round(fg.b)})\`,
    bg: \`rgb(\${Math.round(bg.r)},\${Math.round(bg.g)},\${Math.round(bg.b)})\`,
  };
}
`;

export async function issue29UiContrastE2e(browser) {
  // =========================================================================
  // 1. Desktop 1024x768 layout (SG-A3-03): Open Run map clickable with mouse,
  //    starting hand visible in Ship Week / Open Run / Daily Grill across EN/ZH/RU,
  //    and #insp-rest-keys wraps without horizontal clipping.
  // =========================================================================
  for (const lang of ['en', 'zh', 'ru']) {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=run&seed=7&lang=${lang}&fast=1`,
      viewport: { width: 1024, height: 768 },
    });
    try {
      await page.waitForSelector('#run-map-panel:not([hidden])');
      await page.waitForSelector('#run-fork-grid [data-ga-action="choose_node_0"]');
      await page.waitForSelector('#run-fork-grid [data-ga-action="choose_node_1"]');

      const mapGeom = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const shell = document.querySelector('.app-shell').getBoundingClientRect();
        const desk = document.querySelector('#desk-world').getBoundingClientRect();
        const content = document.querySelector('.desk-content').getBoundingClientRect();
        const btns = [0, 1].map((i) => {
          const el = document.querySelector(`#run-fork-grid [data-ga-action="choose_node_${i}"]`);
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const hit = document.elementFromPoint(cx, cy);
          return {
            i,
            top: r.top,
            bottom: r.bottom,
            left: r.left,
            right: r.right,
            width: r.width,
            height: r.height,
            hitMatches: Boolean(hit && (hit === el || el.contains(hit))),
          };
        });
        return {
          vw,
          vh,
          shellHeight: shell.height,
          deskHeight: desk.height,
          contentBottom: content.bottom,
          docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
          btns,
        };
      });

      assert.ok(mapGeom.shellHeight >= 760, `1024x768 ${lang} Open Run: .app-shell must fill viewport (got ${mapGeom.shellHeight})`);
      assert.ok(mapGeom.deskHeight >= 760, `1024x768 ${lang} Open Run: #desk-world must fill viewport without dead space (got ${mapGeom.deskHeight})`);
      assert.ok(mapGeom.docOverflowX <= 1, `1024x768 ${lang} Open Run: horizontal overflow ${mapGeom.docOverflowX}`);
      for (const b of mapGeom.btns) {
        assert.ok(b.width > 40 && b.height >= 28, `1024x768 ${lang} route ${b.i} button collapsed`);
        assert.ok(b.bottom <= mapGeom.vh && b.bottom <= mapGeom.contentBottom + 1, `1024x768 ${lang} route ${b.i} CTA clipped (bottom=${b.bottom}, vh=${mapGeom.vh}, contentBottom=${mapGeom.contentBottom})`);
        assert.ok(b.right <= mapGeom.vw, `1024x768 ${lang} route ${b.i} CTA clipped horizontally`);
        assert.equal(b.hitMatches, true, `1024x768 ${lang} route ${b.i} CTA center must be hit-testable with mouse`);
      }

      // Real mouse click starts Day 1 without keyboard workarounds
      await page.click('#run-fork-grid [data-ga-action="choose_node_0"]');
      await page.waitForFunction(() => window.__GA__.state().run?.phase === 'stage');
      await page.waitForSelector('#hand-cards .playing-card');

      const runStageGeom = await page.evaluate(() => {
        const content = document.querySelector('.desk-content').getBoundingClientRect();
        const cards = [...document.querySelectorAll('#hand-cards .playing-card')];
        const visibleRatio = cards.reduce((acc, c) => {
          const r = c.getBoundingClientRect();
          const visH = Math.max(0, Math.min(r.bottom, content.bottom) - Math.max(r.top, content.top));
          return acc + (r.height > 0 ? visH / r.height : 0);
        }, 0) / Math.max(1, cards.length);
        const anchor = document.querySelector('#inspector-anchor').getBoundingClientRect();
        const keys = document.querySelector('#insp-rest-keys').getBoundingClientRect();
        return {
          cardCount: cards.length,
          visibleRatio,
          anchorRight: anchor.right,
          keysRight: keys.right,
          vw: window.innerWidth,
        };
      });
      assert.ok(runStageGeom.cardCount >= 1, `1024x768 ${lang} Open Run stage has cards`);
      assert.ok(runStageGeom.visibleRatio >= 0.75, `1024x768 ${lang} Open Run hand visibility too low (${runStageGeom.visibleRatio.toFixed(2)})`);
      assert.ok(runStageGeom.keysRight <= runStageGeom.anchorRight + 2 && runStageGeom.keysRight <= runStageGeom.vw, `1024x768 ${lang} Open Run #insp-rest-keys clipped right (keysRight=${runStageGeom.keysRight}, anchorRight=${runStageGeom.anchorRight})`);
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }

    // Daily Grill & Ship Week at 1024x768 across EN/ZH/RU
    for (const [modeLabel, url] of [
      ['daily', `${BASE_URL}/?mode=daily&date=2026-06-15&lang=${lang}&fast=1`],
      ['campaign', `${BASE_URL}/?mode=campaign&lang=${lang}&fast=1`],
    ]) {
      const { ctx: mCtx, page: mPage, pageErrors: mErrors } = await openModePage(browser, {
        url,
        viewport: { width: 1024, height: 768 },
      });
      try {
        await mPage.waitForSelector('#hand-cards .playing-card');
        const geom = await mPage.evaluate(() => {
          const desk = document.querySelector('#desk-world').getBoundingClientRect();
          const content = document.querySelector('.desk-content').getBoundingClientRect();
          const cards = [...document.querySelectorAll('#hand-cards .playing-card')];
          const visibleRatio = cards.reduce((acc, c) => {
            const r = c.getBoundingClientRect();
            const visH = Math.max(0, Math.min(r.bottom, content.bottom) - Math.max(r.top, content.top));
            return acc + (r.height > 0 ? visH / r.height : 0);
          }, 0) / Math.max(1, cards.length);
          const anchor = document.querySelector('#inspector-anchor').getBoundingClientRect();
          const keys = document.querySelector('#insp-rest-keys').getBoundingClientRect();
          return {
            deskHeight: desk.height,
            visibleRatio,
            anchorRight: anchor.right,
            keysRight: keys.right,
            vw: window.innerWidth,
            docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        assert.ok(geom.deskHeight >= 760, `1024x768 ${lang} ${modeLabel}: #desk-world collapsed (${geom.deskHeight})`);
        assert.ok(geom.visibleRatio >= 0.75, `1024x768 ${lang} ${modeLabel}: starting hand clipped (${geom.visibleRatio.toFixed(2)})`);
        assert.ok(geom.keysRight <= geom.anchorRight + 2 && geom.keysRight <= geom.vw, `1024x768 ${lang} ${modeLabel}: #insp-rest-keys clipped right (${geom.keysRight} > ${geom.anchorRight})`);
        assert.ok(geom.docOverflowX <= 1, `1024x768 ${lang} ${modeLabel}: horizontal overflow ${geom.docOverflowX}`);
        assert.deepEqual(mErrors, []);
      } finally {
        await mCtx.close();
      }
    }
  }

  // =========================================================================
  // 2. Comics Gallery & Stage-select Modal Close Handlers (SG-A3-04 part 1)
  // =========================================================================
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=campaign&lang=en&fast=1`,
      viewport: { width: 1280, height: 800 },
    });
    try {
      // Test Stage-select (#levels-modal): click #levels-close, then Enter on #levels-close
      for (const trigger of ['click', 'enter']) {
        await page.click('#stage-badge');
        await page.waitForSelector('#levels-modal:not([hidden])');
        assert.equal(await page.evaluate(() => document.querySelector('.app-shell').inert), true, 'app-shell must be inert while #levels-modal is open');

        if (trigger === 'click') {
          await page.click('#levels-close');
        } else {
          await page.focus('#levels-close');
          await page.keyboard.press('Enter');
        }
        await page.waitForSelector('#levels-modal', { state: 'hidden' });
        const after = await page.evaluate(() => ({
          modalHidden: document.getElementById('levels-modal').hidden,
          shellInert: document.querySelector('.app-shell').inert,
          activeId: document.activeElement?.id || '',
          inShell: document.querySelector('.app-shell').contains(document.activeElement),
        }));
        assert.equal(after.modalHidden, true, `#levels-close (${trigger}) must hide #levels-modal`);
        assert.equal(after.shellInert, false, `#levels-close (${trigger}) must clear inert from .app-shell`);
        assert.equal(after.inShell, true, `#levels-close (${trigger}) must restore focus into .app-shell (got #${after.activeId})`);
      }

      // Test Comics gallery (#comics-modal): click #comics-close, then Enter on #comics-close
      for (const trigger of ['click', 'enter']) {
        await page.click('#pause');
        await page.waitForSelector('#menu:not([hidden])');
        await page.click('#menu-comics');
        await page.waitForSelector('#comics-modal:not([hidden])');
        assert.equal(await page.evaluate(() => document.querySelector('.app-shell').inert), true, 'app-shell must be inert while #comics-modal is open');

        if (trigger === 'click') {
          await page.click('#comics-close');
        } else {
          await page.focus('#comics-close');
          await page.keyboard.press('Enter');
        }
        await page.waitForSelector('#comics-modal', { state: 'hidden' });
        const after = await page.evaluate(() => ({
          modalHidden: document.getElementById('comics-modal').hidden,
          shellInert: document.querySelector('.app-shell').inert,
          activeId: document.activeElement?.id || '',
          inShell: document.querySelector('.app-shell').contains(document.activeElement),
        }));
        assert.equal(after.modalHidden, true, `#comics-close (${trigger}) must hide #comics-modal`);
        assert.equal(after.shellInert, false, `#comics-close (${trigger}) must clear inert from .app-shell`);
        assert.equal(after.inShell, true, `#comics-close (${trigger}) must restore focus into .app-shell (got #${after.activeId})`);
      }
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // =========================================================================
  // 3. Dark Matt Victory & Defeat End-Screen Footer Wrapping & Center Hit-Testing
  //    across 1024x768, 1280x800, 1440x900 and EN, ZH, RU (SG-A3-04 part 2)
  // =========================================================================
  for (const outcome of ['win', 'lose']) {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=boss&seed=55&lang=en&fast=1`,
      viewport: { width: 1440, height: 900 },
    });
    try {
      await page.waitForSelector('#boss-arena:not([hidden])');
      if (outcome === 'win') {
        await page.evaluate(() => {
          let guard = 0;
          while (window.__GA__.status() === 'playing' && guard++ < 40) {
            const st = window.__GA__.state();
            const rec = window.GAME_RULES.recommendAction(st, window.__GA__.legalActions());
            if (!window.__GA__.step(rec)) throw new Error(`Boss win step failed: ${rec}`);
          }
        });
        await page.waitForFunction(() => window.__GA__.status() === 'won');
        if (await page.evaluate(() => !document.getElementById('comic-overlay')?.hidden)) {
          await page.click('#comic-skip');
        }
      } else {
        await page.evaluate(() => {
          let guard = 0;
          while (window.__GA__.status() === 'playing' && guard++ < 40) {
            const legal = window.__GA__.legalActions();
            const trap = legal.includes('boss_vibecode') ? 'boss_vibecode' : legal[0];
            if (!window.__GA__.step(trap)) throw new Error(`Boss defeat step failed: ${trap}`);
          }
        });
        await page.waitForFunction(() => window.__GA__.status() === 'lost');
      }
      await page.waitForSelector('#end:not([hidden])');

      for (const vp of [
        { width: 1440, height: 900 },
        { width: 1280, height: 800 },
        { width: 1024, height: 768 },
      ]) {
        await page.setViewportSize(vp);
        for (const lang of ['en', 'zh', 'ru']) {
          await switchLocale(page, lang, '#end-locale-btn');
          await page.waitForTimeout(40);
          const footerCheck = await page.evaluate(() => {
            const endEl = document.getElementById('end');
            const endRect = endEl.getBoundingClientRect();
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const btns = [...endEl.querySelectorAll('.end-actions button')].filter((b) => !b.hidden && b.offsetParent !== null);
            const rects = btns.map((b) => {
              const r = b.getBoundingClientRect();
              const cx = r.left + r.width / 2;
              const cy = r.top + r.height / 2;
              const hit = document.elementFromPoint(cx, cy);
              return {
                id: b.id,
                left: r.left,
                right: r.right,
                top: r.top,
                bottom: r.bottom,
                width: r.width,
                height: r.height,
                hitId: hit?.closest('button')?.id || hit?.id || '',
                hitExact: Boolean(hit && (hit === b || b.contains(hit))),
              };
            });
            const overlaps = [];
            for (let i = 0; i < rects.length; i += 1) {
              for (let j = i + 1; j < rects.length; j += 1) {
                const a = rects[i];
                const b = rects[j];
                const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                if (ox > 0.5 && oy > 0.5) overlaps.push(`${a.id} x ${b.id}`);
              }
            }
            return {
              vw,
              vh,
              endLeft: endRect.left,
              endRight: endRect.right,
              endBottom: endRect.bottom,
              btnCount: rects.length,
              rects,
              overlaps,
            };
          });

          assert.ok(footerCheck.btnCount >= 5, `Boss ${outcome} ${vp.width}x${vp.height} ${lang}: expected >=5 footer buttons, got ${footerCheck.btnCount}`);
          assert.deepEqual(footerCheck.overlaps, [], `Boss ${outcome} ${vp.width}x${vp.height} ${lang}: overlapping footer buttons`);
          for (const b of footerCheck.rects) {
            assert.ok(
              b.left >= footerCheck.endLeft - 1 && b.right <= footerCheck.endRight + 1 && b.right <= footerCheck.vw,
              `Boss ${outcome} ${vp.width}x${vp.height} ${lang}: #${b.id} clipped horizontally (btn=[${b.left.toFixed(1)},${b.right.toFixed(1)}], end=[${footerCheck.endLeft.toFixed(1)},${footerCheck.endRight.toFixed(1)}])`,
            );
            assert.ok(
              b.bottom <= footerCheck.endBottom + 1 && b.bottom <= footerCheck.vh,
              `Boss ${outcome} ${vp.width}x${vp.height} ${lang}: #${b.id} clipped vertically (btnBottom=${b.bottom.toFixed(1)}, endBottom=${footerCheck.endBottom.toFixed(1)}, vh=${footerCheck.vh})`,
            );
            assert.equal(
              b.hitExact,
              true,
              `Boss ${outcome} ${vp.width}x${vp.height} ${lang}: center of #${b.id} hit #${b.hitId} instead`,
            );
          }
        }
      }

      // On RU 1024x768 victory, actually click geometric center of #end-free-run-btn -> must launch Open Run entry (or Run map), NOT Ship Week
      if (outcome === 'win') {
        const box = await page.locator('#end-free-run-btn').boundingBox();
        assert.ok(box, 'RU 1024x768 boss victory #end-free-run-btn must have boundingBox');
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForFunction(() => (
          window.__GA__.state().run?.active === true
          || !document.getElementById('modes-modal')?.hidden
        ));
        const afterClick = await page.evaluate(() => ({
          runActive: Boolean(window.__GA__.state().run?.active),
          modesOpen: !document.getElementById('modes-modal')?.hidden,
          bossActive: Boolean(window.__GA__.state().boss?.active),
        }));
        assert.ok(
          afterClick.runActive || afterClick.modesOpen,
          `Clicking #end-free-run-btn must open Run mode/entry, not Ship Week: ${JSON.stringify(afterClick)}`,
        );
      }
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // =========================================================================
  // 4. Night Shift, Dossier, Daytime 100k Badge & Disabled Controls Contrast
  //    (SG-A3-08: >= 4.5:1 WCAG 2.2 AA)
  // =========================================================================
  // 4a. Mobile 390x844 Night Shift Context Stack sheet title
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=campaign&lang=en&fast=1`,
      viewport: { width: 390, height: 844 },
    });
    try {
      await page.waitForSelector('#hand-cards .playing-card');
      await page.evaluate(() => {
        const st = document.getElementById('stage');
        st.dataset.shift = 'night';
        st.dataset.mobileSheet = 'stack';
        const head = document.getElementById('mobile-stack-sheet-head');
        if (head) head.hidden = false;
      });
      const res = await page.evaluate(new Function(`
        ${CONTRAST_HELPERS_SRC}
        const el = document.getElementById('mobile-stack-sheet-title');
        return contrastRatio(el);
      `));
      assert.ok(res.ratio >= 4.5, `Mobile Night Shift #mobile-stack-sheet-title contrast ${res.ratio}:1 (${res.fg} on ${res.bg}) < 4.5:1`);
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // 4b. Night Shift #modes-modal (Daily modifier box + active detail tab), cursed /retro cards,
  //     daytime 100k SMART badge, Project Dossier active locale, #toggle-golden-bot:disabled, #desk-play:disabled
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=campaign&lang=en&fast=1`,
      viewport: { width: 1280, height: 800 },
    });
    try {
      await page.waitForSelector('#hand-cards .playing-card');

      // Check CSS custom properties are defined (no broken --comic-body / --desk-paper / --desk-ink)
      const tokenCheck = await page.evaluate(() => {
        const rs = getComputedStyle(document.documentElement);
        return {
          comicBody: rs.getPropertyValue('--comic-body').trim(),
          deskPaper: rs.getPropertyValue('--desk-paper').trim(),
          deskInk: rs.getPropertyValue('--desk-ink').trim(),
        };
      });
      assert.ok(tokenCheck.comicBody.length > 0, '--comic-body must be defined');
      assert.ok(tokenCheck.deskPaper.length > 0, '--desk-paper must be defined');
      assert.ok(tokenCheck.deskInk.length > 0, '--desk-ink must be defined');

      // Daytime 100k SMART risk-threshold badge contrast
      const badgeCheck = await page.evaluate(new Function(`
        ${CONTRAST_HELPERS_SRC}
        const m100 = document.getElementById('flask-mark-smart');
        m100.classList.add('is-risk-threshold-static');
        const res = contrastRatio(m100);
        m100.classList.remove('is-risk-threshold-static');
        return res;
      `));
      assert.ok(badgeCheck.ratio >= 4.5, `Daytime 100k SMART risk badge contrast ${badgeCheck.ratio}:1 (${badgeCheck.fg} on ${badgeCheck.bg}) < 4.5:1`);

      // Project Dossier active language option contrast
      await page.click('#mission-brief-btn');
      await page.waitForSelector('#project-journal[open]');
      const dossierLoc = await page.evaluate(new Function(`
        ${CONTRAST_HELPERS_SRC}
        const active = document.querySelector('#project-locale-btn .lang-opt.is-active');
        return contrastRatio(active);
      `));
      assert.ok(dossierLoc.ratio >= 4.5, `Dossier #project-locale-btn .lang-opt.is-active contrast ${dossierLoc.ratio}:1 (${dossierLoc.fg} on ${dossierLoc.bg}) < 4.5:1`);
      await page.click('#project-close');
      await page.waitForSelector('#project-journal', { state: 'hidden' });

      // Trophies modal #toggle-golden-bot:disabled (daytime + night shift)
      await page.click('#pause');
      await page.waitForSelector('#menu:not([hidden])');
      await page.click('#menu-trophies');
      await page.waitForSelector('#trophies-modal:not([hidden]) #toggle-golden-bot:disabled');
      for (const shift of ['day', 'night']) {
        const gbRes = await page.evaluate(new Function('shift', `
          ${CONTRAST_HELPERS_SRC}
          document.getElementById('stage').dataset.shift = shift;
          return contrastRatio(document.getElementById('toggle-golden-bot'));
        `), shift);
        assert.ok(gbRes.ratio >= 4.5, `${shift} #toggle-golden-bot:disabled contrast ${gbRes.ratio}:1 (${gbRes.fg} on ${gbRes.bg}) < 4.5:1`);
      }
      await page.click('#trophies-close');
      await page.waitForSelector('#trophies-modal', { state: 'hidden' });

      // Night Shift #modes-modal: open first, then apply night shift (syncDOM on modal open syncs from stage shift)
      await page.click('#modes-btn');
      await page.waitForSelector('#modes-modal:not([hidden]) .modes-detail-tab');
      const dailyTab = page.locator('#modes-modal .modes-detail-tab[data-detail-tab="daily"]');
      await dailyTab.click();
      await page.waitForSelector('#modes-modal .modes-detail-tab[data-detail-tab="daily"].is-active');
      await page.waitForSelector('#modes-modal:not([hidden]) .mode-daily-mod-box');
      await page.evaluate(() => { document.getElementById('stage').dataset.shift = 'night'; });
      const modesContrast = await page.evaluate(new Function(`
        ${CONTRAST_HELPERS_SRC}
        const shift = document.getElementById('stage').dataset.shift;
        const desc = document.querySelector('#modes-modal .mode-daily-mod-box .mode-card-mod-desc');
        const legend = document.querySelector('#modes-modal .mode-daily-mod-box .mode-card-legend');
        const activeTab = document.querySelector('#modes-modal .modes-detail-tab.is-active');
        const inactiveTab = document.querySelector('#modes-modal .modes-detail-tab:not(.is-active)');
        return {
          shift,
          desc: desc ? contrastRatio(desc) : null,
          legend: legend ? contrastRatio(legend) : null,
          activeTab: activeTab ? contrastRatio(activeTab) : null,
          activeBg: activeTab ? getComputedStyle(activeTab).backgroundColor : '',
          inactiveBg: inactiveTab ? getComputedStyle(inactiveTab).backgroundColor : '',
        };
      `));
      assert.equal(modesContrast.shift, 'night', 'Expected #stage to be in night shift during #modes-modal contrast check');
      assert.ok(modesContrast.desc && modesContrast.desc.ratio >= 4.5, `Night Shift #modes-modal Daily desc contrast ${modesContrast.desc?.ratio}:1 (${modesContrast.desc?.fg} on ${modesContrast.desc?.bg}) < 4.5:1`);
      if (modesContrast.legend) {
        assert.ok(modesContrast.legend.ratio >= 4.5, `Night Shift #modes-modal Daily legend contrast ${modesContrast.legend.ratio}:1 (${modesContrast.legend.fg} on ${modesContrast.legend.bg}) < 4.5:1`);
      }
      assert.ok(modesContrast.activeTab && modesContrast.activeTab.ratio >= 4.5, `Night Shift #modes-modal active detail tab contrast ${modesContrast.activeTab?.ratio}:1 < 4.5:1`);
      assert.notEqual(modesContrast.activeBg, modesContrast.inactiveBg, `Night Shift #modes-modal active detail tab highlight (${modesContrast.activeBg}) must differ from inactive tab (${modesContrast.inactiveBg})`);
      await page.click('#modes-close');
      await page.waitForSelector('#modes-modal', { state: 'hidden' });

      // Night Shift cursed /retro card (.c-retro-tradeoff & .c-retro-warn on cream card surface)
      const retroContrast = await page.evaluate(new Function(`
        ${CONTRAST_HELPERS_SRC}
        document.getElementById('stage').dataset.shift = 'night';
        const card = document.querySelector('#hand-cards .playing-card');
        const probe = document.createElement('div');
        probe.innerHTML = '<span class="c-retro-tradeoff">⚠ Tradeoff</span><div class="c-retro-warn">Locked guardrail</div>';
        card.appendChild(probe);
        const tradeoff = contrastRatio(probe.querySelector('.c-retro-tradeoff'));
        const warn = contrastRatio(probe.querySelector('.c-retro-warn'));
        probe.remove();
        return { tradeoff, warn };
      `));
      assert.ok(retroContrast.tradeoff.ratio >= 4.5, `Night Shift .c-retro-tradeoff contrast ${retroContrast.tradeoff.ratio}:1 (${retroContrast.tradeoff.fg} on ${retroContrast.tradeoff.bg}) < 4.5:1`);
      assert.ok(retroContrast.warn.ratio >= 4.5, `Night Shift .c-retro-warn contrast ${retroContrast.warn.ratio}:1 (${retroContrast.warn.fg} on ${retroContrast.warn.bg}) < 4.5:1`);

      // #week-desk #desk-play:disabled contrast
      const deskContrast = await page.evaluate(new Function(`
        ${CONTRAST_HELPERS_SRC}
        const dlg = document.getElementById('week-desk');
        const btn = document.getElementById('desk-play');
        btn.textContent = 'Play stage';
        btn.disabled = true;
        dlg.showModal();
        const res = contrastRatio(btn);
        dlg.close();
        btn.disabled = false;
        return res;
      `));
      assert.ok(deskContrast.ratio >= 4.5, `#desk-play:disabled contrast ${deskContrast.ratio}:1 (${deskContrast.fg} on ${deskContrast.bg}) < 4.5:1`);

      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  // 4c. Dark Matt locked/disabled boss move buttons contrast (>= 4.5:1)
  {
    const { ctx, page, pageErrors } = await openModePage(browser, {
      url: `${BASE_URL}/?mode=boss&seed=55&lang=en&fast=1`,
      viewport: { width: 1280, height: 800 },
    });
    try {
      await page.waitForSelector('#boss-arena:not([hidden]) #boss-moves-grid .boss-move-btn:disabled');
      const bossLockedChecks = await page.evaluate(new Function(`
        ${CONTRAST_HELPERS_SRC}
        const results = [];
        for (const btn of document.querySelectorAll('#boss-moves-grid .boss-move-btn:disabled')) {
          for (const sel of ['.boss-move-label', '.boss-move-sub', '.boss-move-flavor']) {
            const el = btn.querySelector(sel);
            if (!el || !el.textContent.trim() || getComputedStyle(el).display === 'none') continue;
            results.push({
              cls: btn.className,
              sel,
              ...contrastRatio(el),
            });
          }
        }
        return results;
      `));
      assert.ok(bossLockedChecks.length >= 2, 'Expected locked/disabled Dark Matt boss move buttons to verify');
      for (const item of bossLockedChecks) {
        assert.ok(
          item.ratio >= 4.5,
          `Dark Matt disabled move (${item.cls} ${item.sel}) contrast ${item.ratio}:1 (${item.fg} on ${item.bg}) < 4.5:1`,
        );
      }
      assert.deepEqual(pageErrors, []);
    } finally {
      await ctx.close();
    }
  }

  console.log('✓ issue29-ui-contrast-e2e (1024x768 Run Map & hand visibility EN/ZH/RU, #comics-close/#levels-close, Dark Matt end footer hit-testing across 3 viewports x 3 locales, Night Shift/dossier/disabled WCAG AA >=4.5:1)');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  withSuiteArtifacts('issue29-ui-contrast', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      await issue29UiContrastE2e(browser);
    } finally {
      await browser.close();
    }
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
