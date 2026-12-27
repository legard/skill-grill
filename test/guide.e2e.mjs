import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGamePage, BASE_URL } from './e2e-helper.mjs';

const { seed, trace } = JSON.parse(readFileSync(new URL('./fixtures/path.json', import.meta.url)));
const sizes = [[320,568], [390,844], [568,320], [844,390], [1280,720], [1920,1080]];

async function checkCardColumns(page) {
  const geometry = await page.locator('.codex-card:only-child').evaluate(card => {
    const head = card.querySelector('.codex-card-head').getBoundingClientRect();
    const fields = [...card.querySelectorAll('p.codex-field')].map(el => {
      const { left, right } = el.getBoundingClientRect();
      return { left, right };
    });
    return { headRight: head.right, fields };
  });
  assert.equal(geometry.fields.length, 3);
  for (const { left, right } of geometry.fields) {
    assert.ok(left >= geometry.headRight && left === geometry.fields[0].left
      && right === geometry.fields[0].right, JSON.stringify(geometry));
  }
}

async function checkLayout(page, pane) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const data = await page.locator(pane).evaluate(el => ({
      overflow: el.scrollWidth - el.clientWidth,
      readable: el.clientHeight,
      clipped: [...el.querySelectorAll('button')].filter(b => b.offsetHeight && b.scrollWidth > b.clientWidth + 1).map(b => b.textContent),
    }));
    assert.ok(data.overflow <= 1 && data.readable >= 100 && !data.clipped.length,
      `${pane} at ${width}×${height}: ${JSON.stringify(data)}`);
  }
}

export async function interactiveGuide(browser) {
  for (const locale of ['ru', 'en']) {
    const { ctx, page } = await createGamePage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const step = async ids => {
      const failed = await page.evaluate(actions => {
        for (const id of actions) {
          if (!window.__GA__.step(id)) return id;
          document.querySelector('#comic-overlay:not([hidden]) #comic-skip')?.click();
        }
        return null;
      }, ids);
      assert.equal(failed, null);
    };
    const back = () => page.keyboard.press('Escape');
    const snapshot = () => page.evaluate(() => JSON.stringify(window.__GA__.state()));
    const open = async id => {
      const sel = `[data-book="${id}"]:visible`;
      for (const modal of ['#codex-modal:not([hidden])', '#guide:not([hidden])']) {
        const inside = page.locator(`${modal} ${sel}`).first();
        if (await inside.count()) return inside.click();
      }
      return page.locator(sel).first().click();
    };
    try {
      await page.goto(`${BASE_URL}/?seed=${seed}&lang=${locale}&fast=1`);
      await page.waitForFunction(() => window.__GA_READY__);
      if (await page.isVisible('#comic-skip')) await page.click('#comic-skip');
      const lead = locale === 'ru' ? /техлид/i : /tech lead/i;
      assert.match(await page.innerText('#news-stamp'), lead);
      await page.click('#guide-btn');
      const team = page.locator('.guide-team');
      assert.match(await team.locator('summary').innerText(), lead);
      await team.locator('summary').press('Enter');
      assert.equal(await team.locator('li:visible').count(), 4);
      assert.ok(await team.locator('img').evaluateAll(async images => {
        await Promise.all(images.map(async (img) => {
          if (!img.complete) {
            await new Promise((resolve) => {
              img.addEventListener('load', resolve, { once: true });
              img.addEventListener('error', resolve, { once: true });
            });
          }
          await img.decode();
        }));
        return images.every(img => img.naturalWidth > 0);
      }));
      await checkLayout(page, '#panel-rules');
      await team.locator('summary').press('Enter');
      await page.click('#book-routes summary');
      await open('card/diagnose');
      assert.equal(await page.textContent('.codex-cmd'), '/diagnosing-bugs');
      assert.match(await page.textContent('#codex-progress'), /0\/25/);
      await back();
      assert.ok(await page.locator('#book-routes').evaluate(el => el.open));
      await page.click('#guide-close');
      await step([...trace.slice(0,trace.indexOf('glossary_precise')), 'glossary_vague', {id:'to-spec',target:'rule'}, 'to-tickets']);
      const before = await snapshot();
      await page.click('#guide-btn');
      assert.match(await page.innerText('#book-route'), /74k.*0\/2.*GLOSSARY.md/s);
      await checkLayout(page, '#panel-rules');
      await open('memory');
      await checkLayout(page, '#codex-scroll');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.click('[data-axis="1"]');
      await open('card/compact');
      assert.equal(await page.locator('.book-forecast').count(), 0);
      await page.setViewportSize({ width: 1440, height: 900 });
      await checkCardColumns(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await back();
      assert.equal(await page.locator('.book-matrix').getAttribute('data-criterion'), '1');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.book), 'card/compact');
      await open('card/clear');
      assert.match(await page.textContent('.book-forecast'), /74k → 0k/);
      await open('memory');
      await page.click('[data-compare=build]');
      await open('card/implement');
      assert.match(await page.textContent('.book-forecast'), /74k → 89k/);
      await checkLayout(page, '#codex-scroll');
      await back();
      assert.equal(await page.getAttribute('[data-compare=build]', 'aria-pressed'), 'true');
      await back();
      await page.click('#guide-close');
      assert.equal(await snapshot(), before);
      await step(['clear', 'implement']);
      assert.ok(await page.isVisible('#review-choice-modal'));
      await step(['review_fix']);
      await page.click('#codex-btn');
      await page.click('#book-page summary');
      assert.match(await page.innerText('#book-page'), /700 ≠ 800.*1/);
      await open('lesson/coupon');
      await checkLayout(page, '#codex-scroll');
      assert.equal(await page.locator('.book-comic article').count(), 3);
      await open('card/grill');
      await back();
      await back();
      await open('collection');
      assert.match(await page.innerText('.book-tiles'), /1, 2, 4/);
      await checkLayout(page, '#codex-scroll');
      await back();
      await page.fill('#codex-search', '/handoff');
      await checkCardColumns(page);
      await page.click('.book-command');
      await checkCardColumns(page);
      await page.click('#codex-locale-btn');
      await page.waitForFunction(lang => document.documentElement.lang !== lang, locale);
      await back();
      assert.equal(await page.inputValue('#codex-search'), '/handoff');
      assert.equal(await page.textContent('.codex-cmd'), '/handoff');
      await page.click('#codex-done-btn');
      await step(['clear']);
      await page.click('.playing-card[data-ga-action="implement"]');
      await page.click('#workshop-submit');
      await page.click('#retro-debrief-btn');
      assert.ok(await page.isVisible('#debrief-body .book-review summary'));
      await page.click('#debrief-close');
      await page.click('[data-ga-action="retro-a"]:visible');
      await page.click('#debrief-body .book-review summary');
      const transition = await snapshot();
      await open('lesson/coupon');
      await back();
      assert.ok(await page.isVisible('#debrief-body .book-review [data-book="lesson/coupon"]'));
      assert.equal(await snapshot(), transition);
      await page.click('#debrief-close');
      if (await page.isVisible('#comic-skip')) await page.click('#comic-skip');
      await page.click('#pause');
      await page.click('#menu-reset-all');
      await page.click('#menu-reset-all');
      assert.equal(await page.evaluate(() => localStorage.getItem('skill-grill-mastery-v1')), null);
      await page.goto(`${BASE_URL}/?codex=1&lang=${locale}&fast=1`);
      await page.waitForFunction(() => window.__GA_READY__);
      // ?codex=1 opens immediately with all 25 cards visible and "Start Ship Week" CTA
      assert.equal(await page.isChecked('#codex-show-all'), true);
      assert.equal(await page.locator('#codex-grid .codex-card').count(), 25);
      assert.match(await page.innerText('#codex-done-btn'), locale === 'ru' ? /Неделю до прода/ : /Start Ship Week/);
      // Synonym search (refactor / memory) and clickable symptom chips
      await page.fill('#codex-search', locale === 'ru' ? 'рефакторинг' : 'refactor');
      assert.ok(await page.locator('#codex-grid [data-codex-id="arch"]').count() === 1);
      await page.fill('#codex-search', locale === 'ru' ? 'память' : 'memory');
      assert.ok(await page.locator('#codex-grid [data-codex-id="clear"]').count() === 1);
      await page.fill('#codex-search', '');
      assert.equal(await page.locator('#codex-symptom-chips .codex-symptom-chip').count(), 6);
      await page.click('#codex-symptom-chips .codex-symptom-chip:first-child');
      assert.ok(await page.locator('#codex-grid .codex-card').count() >= 4);
      await page.click('#codex-symptom-chips .codex-symptom-chip:first-child');
      assert.equal(await page.locator('#codex-grid .codex-card').count(), 25);
      // Prompt format toggle: Plain chat prompt vs mattpocock/skills slash command
      await page.click('[data-codex-id="grill"] .codex-example summary');
      const plainGrillPrompt = await page.textContent('[data-codex-id="grill"] .codex-prompt');
      assert.equal(plainGrillPrompt.startsWith('/grill-with-docs'), false);
      await page.click('#codex-format-toggle [data-prompt-format="slash"]');
      const slashGrillPrompt = await page.textContent('[data-codex-id="grill"] .codex-prompt');
      assert.ok(slashGrillPrompt.startsWith('/grill-with-docs'));
      await page.click('#codex-format-toggle [data-prompt-format="plain"]');
      await open('gallery');
      await open('lesson/coupon');
      await open('card/grill');
      assert.equal(await page.locator('.book-forecast').count(), 0);
      assert.match(await page.textContent('#codex-progress'), /0\/25/);
      await back();
      await back();
      await back();
      assert.ok(await page.isVisible('#codex-search'));
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }
}

export async function skillComics(browser) {
  for (const locale of ['ru', 'en']) {
    const { ctx, page } = await createGamePage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const back = () => page.keyboard.press('Escape');
    const gallery = '#book-tools [data-book="gallery"]';
    const viewed = 'skill-grill-viewed-lessons-v1';
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: async value => { window.lastCopy = value; } },
      });
    });
    try {
      await page.goto(`${BASE_URL}/?lang=${locale}&fast=1&seed=1000`);
      await page.waitForFunction(() => window.__GA_READY__);
      if (await page.isVisible('#comic-skip')) await page.click('#comic-skip');
      const snapshot = () => page.evaluate(() => JSON.stringify(window.__GA__.state()));
      const before = await snapshot();
      await page.click('#codex-btn');
      await page.click(gallery);
      assert.equal(await page.locator('.lesson-tile').count(), 17);
      assert.equal(await page.locator('[data-book="lesson/coupon"]').count(), 0);
      await page.click('[data-viewed="read"]');
      assert.equal(await page.locator('.lesson-tile').count(), 0);
      await back();
      await page.check('#codex-show-all');
      assert.equal(await page.locator('#codex-grid .lesson-open').count(), 18);
      await page.click('[data-codex-id="prototype"] .lesson-open');
      assert.ok(await page.isVisible('.lesson-summary [data-book="card/handoff"]'));
      assert.ok(await page.isVisible('.lesson-summary [data-book="card/prototype"]'));
      await back();
      await page.click('#codex-done-btn');
      assert.equal(await snapshot(), before);
      await page.click('#pause');
      await page.click('#menu-comics');
      await page.click('#comics-modal [data-book="gallery"]');
      await page.click('[data-viewed="read"]');
      assert.equal(await page.locator('.lesson-tile').count(), 1);
      await back();
      assert.ok(await page.isVisible('#comics-modal'));
      await page.goto(`${BASE_URL}/?lang=${locale}&codex=1&gallery=1&fast=1`);
      await page.waitForFunction(() => window.__GA_READY__);
      await page.click('[data-viewed="read"]');
      assert.equal(await page.locator('.lesson-tile').count(), 1);
      await page.click('[data-viewed="all"]');
      const tiles = page.locator('.lesson-tile');
      assert.equal(await tiles.count(), 18);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.evaluate(() => document.fonts.ready);
      for (let i = 0; i < 18; i++) {
        const id = (await tiles.nth(i).getAttribute('data-book')).split('/')[1];
        await tiles.nth(i).click();
        assert.equal(await page.locator('.book-comic article').count(), 3);
        assert.ok(await page.locator('.lesson-summary').evaluate(el =>
          el.getBoundingClientRect().bottom <= document.querySelector('#codex-scroll').getBoundingClientRect().bottom + 1
        ), `${locale} ${id} copy buttons should be visible at 1280×720`);
        const prompts = [];
        for (const kind of ['example', 'template']) {
          const block = page.locator(`.lesson-prompt[data-prompt="${kind}"]`);
          const prompt = await block.locator('p').textContent();
          assert.ok(prompt.length > 50 && !prompt.startsWith('lessons.'));
          assert.equal(prompt.includes('['), kind === 'template');
          await block.locator('button').click();
          assert.equal(await page.evaluate(() => window.lastCopy), prompt);
          prompts.push(prompt);
        }
        const cardId = id === 'coupon' ? 'grill' : id;
        await page.click(`.lesson-summary [data-book="card/${cardId}"]`);
        const details = page.locator('#codex-grid .codex-example');
        await details.locator('summary').click();
        assert.deepEqual(await details.locator('.codex-prompt').allTextContents(), prompts);
        if (id === 'implement' || id === 'coupon') {
          await details.locator('button').first().click();
          assert.match(await page.evaluate(() => window.lastCopy), id === 'coupon' ? /800/ : /#42/);
          await details.locator('button').last().click();
          assert.equal(await page.evaluate(() => window.lastCopy), prompts[1]);
        }
        await back();
        await back();
        assert.ok(await tiles.nth(i).evaluate(el => el === document.activeElement));
      }
      assert.equal(await page.locator('.lesson-tick').count(), 18);
      assert.match(await page.textContent('#codex-progress'), /0\/25/);
      await page.click('[data-viewed="read"]');
      await tiles.first().click();
      await page.click('#codex-locale-btn');
      await page.waitForFunction(lang => document.documentElement.lang !== lang, locale);
      await checkLayout(page, '#codex-scroll');
      await back();
      assert.equal(await page.getAttribute('[data-viewed="read"]', 'aria-pressed'), 'true');
      await checkLayout(page, '#codex-scroll');
      await page.click('#codex-done-btn');
      await page.click('#pause');
      await page.click('#menu-reset-all');
      await page.click('#menu-reset-all');
      assert.equal(await page.evaluate(key => localStorage.getItem(key), viewed), null);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }
}
