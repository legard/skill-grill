import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE_URL, createGamePage } from './e2e-helper.mjs';

const { trace, seed } = JSON.parse(readFileSync(new URL('./fixtures/path.json', import.meta.url)));

// On the second path keep the debt, handle review findings, and manage the extra context.
async function replay(page, actions, defer = false) {
  await page.evaluate(({ ids, defer }) => {
    const play = id => {
      if (!window.__GA__.step(id)) throw Error('Illegal action ' + id);
    };
    for (const id of ids) {
      const stage = __GA__.state().mission.num;
      if (defer && stage === 6 && ['arch', 'grill'].includes(id)) continue;
      if (defer && stage === 7 && id === 'to-spec') play('wayfinder_pick_isolation');
      if (defer && stage === 9 && id === 'to-tickets') play('clear');
      if (defer && stage === 9 && id === 'implement-spec') {
        for (let i=0;i<4;i++) {
          play('implement');
          if (__GA__.state().mission.pendingReviewChoice) play('review_fix');
        }
      } else play(id);
      if (defer && __GA__.state().mission.pendingReviewChoice) play('review_fix');
      if (defer && __GA__.state().mission.num === 9 && __GA__.state().mission.retroWindow) play('retro-a');
    }
  }, { ids: actions, defer });
}

export async function campaignDesk(browser) {
  for (const touch of [false, true]) {
    const { ctx, page } = await createGamePage(browser,
      touch ? { width: 360, height: 640 } : { width: 1280, height: 800 },
      { isMobile: touch, hasTouch: touch, reducedMotion: touch ? 'reduce' : 'no-preference' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const press = selector => touch ? page.tap(selector) : page.click(selector);
    const dismissComic = async () => {
      if (await page.isVisible('#comic-skip')) await press('#comic-skip');
    };
    const fits = async () => {
      await page.locator('#week-desk[open] #desk-scene [data-item]').first().waitFor({ state: 'visible' });
      assert.ok(await page.locator('#week-desk').evaluate(d => d.open &&
        d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight &&
        d.getBoundingClientRect().bottom <= innerHeight), 'Desk needs to fit the viewport');
    };
    try {
      // A URL seed deliberately disables autosave. Exercise normal saves first.
      const url = BASE_URL + '/?mode=campaign&lang=' + (touch ? 'en' : 'ru');
      await page.goto(url);
      await page.waitForFunction(() => window.__GA_READY__);
      await dismissComic();
      await press('#pause');
      await press('#menu-desk');
      await fits();
      assert.ok(await page.isDisabled('#desk-next'));
      assert.equal(await page.locator('#desk-scene [data-item="1"]').count(), 0);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement.id === 'menu-desk');
      await press('#resume');

      await replay(page, trace.slice(0, 7));
      await press('.playing-card[data-ga-action="implement"]');
      if (touch) await press('#mobile-confirm-play');
      await press('#result-desk');
      assert.equal(await page.locator('#desk-scene [data-item="1"]').count(), 1);
      await page.keyboard.press('ArrowLeft');
      assert.ok(await page.isDisabled('#desk-back'));
      await press('#desk-close');
      assert.ok(await page.isVisible('#debrief-close'));
      await press('#debrief-close');
      await page.reload();
      await page.waitForFunction(() => window.__GA_READY__ && __GA__.state().stagesCleared === 1);
      await dismissComic();
      await press('#pause');
      await press('#menu-desk');
      assert.match(await page.innerText('#desk-position'), /1\/10/);
      await press('#desk-close');
      await press('#resume');

      // Lose stage two and retry. Only the first stage should be on the desk.
      await page.evaluate(() => {
        for (let i = 0; i < 20 && __GA__.status() === 'playing'; i++) {
          if (!__GA__.step('wait')) throw Error('Wait was rejected');
        }
      });
      await press('#retry-level');
      await press('#pause');
      await press('#menu-desk');
      assert.match(await page.innerText('#desk-position'), /1\/10/);
      assert.equal(await page.locator('#desk-scene [data-item="2"]').count(), 0);
      await press('#desk-close');

      // The internal coupon response no longer rolls a turn. 1002 keeps
      // the debt route's single review fix in the resulting RNG sequence.
      await page.goto(url + '&seed=' + (touch ? 1002 : seed));
      await page.waitForFunction(() => window.__GA_READY__);
      await dismissComic();
      // The timer keeps its own help. Only the illustration opens the desk.
      const shortcut = page.locator('#stats .desk-shortcut');
      if (touch) {
        assert.ok(await shortcut.isHidden());
        await page.setViewportSize({width:1280,height:800});
      }
      await shortcut.waitFor({state:'visible'});
      const box = await shortcut.boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44);
      await press('#stats .measure-hours');
      assert.ok(await page.isVisible('#card-info'));
      assert.ok(await page.isHidden('#week-desk'));
      await press('#stats .desk-shortcut');
      await page.locator('#desk-scene [data-item="11"][aria-pressed="true"]').waitFor({ state: 'visible' });
      assert.ok(await page.isHidden('#card-info'));
      assert.ok(await page.isVisible('#desk-scene [data-item="11"][aria-pressed="true"]'));
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement.matches('.desk-shortcut'));
      await replay(page, trace.slice(0, 12), touch);
      await dismissComic();
      if (await page.isVisible('#debrief-close')) await press('#debrief-close');
      if (touch) await press('#stats .desk-shortcut');
      else await shortcut.press('Enter');
      await fits();
      assert.match(await page.innerText('#desk-position'), /2\/10/);
      assert.ok(await page.isVisible('#desk-scene [data-item="1"][aria-pressed="true"]'));
      await press('#desk-close');
      if (touch) await page.setViewportSize({width:360,height:640});
      await replay(page, trace.slice(12), touch);
      await dismissComic();
      const snapshot = () => page.evaluate(() => JSON.stringify(__GA__.state()));
      const before = await snapshot();
      assert.equal(await page.evaluate(() => __GA__.status()), 'won');
      await press('#end-desk');
      await fits();
      assert.match(await page.innerText('#desk-memory'), touch ? /69.*4\shours.*fix.*1/ : /65.*5\sчасов/);
      await press('#desk-scene [data-item="6"]');
      assert.match(await page.innerText('#desk-object'), touch ? /Tangled/ : /в порядке/);
      if (touch) {
        await page.setViewportSize({width:844,height:390});
        await page.waitForFunction(() => document.querySelector('#desk-scene').viewBox.baseVal.width === 1000);
        await fits();
        assert.match(await page.innerText('#desk-object'), /Tangled/);
      }
      for (const id of [3, 6, 7, 8, 9, 10, 12]) {
        const selector = '#desk-scene [data-item="' + id + '"]';
        await press(selector);
        assert.equal(await page.innerText('#desk-object'), await page.getAttribute(selector, 'aria-label'));
      }
      await press('#week-desk nav button:nth-child(4)');
      assert.equal(await page.locator('#desk-scene [data-item="8"]').count(), 0);
      await press('#desk-play');
      assert.ok(await page.isDisabled('#desk-back'));
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement.id === 'end-desk');
      assert.equal(await snapshot(), before);
      await page.goto(BASE_URL + '/?level=6&seed=1000');
      await page.waitForFunction(() => window.__GA_READY__);
      await dismissComic();
      assert.equal(await shortcut.count(), 0);
      await press('#pause');
      assert.ok(await page.isHidden('#menu-desk'));
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }
  console.log('✓ campaign-desk (RU/EN, two paths, focus, touch, resize, reload and practice isolation)');
}
