import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { BASE_URL, createGamePage } from './e2e-helper.mjs';

export async function graphs(browser) {
  const {seed,trace} = JSON.parse(readFileSync(new URL('./fixtures/path.json',import.meta.url)));
  for (const lang of ['ru','en']) for (const [width,height] of [[1280,800],[390,844],[844,390]]) {
    const touch = width < 1000;
    const {ctx,page} = await createGamePage(browser,{width,height},{hasTouch:touch,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    const use = async selector => {
      const el = page.locator(selector).first();
      await el.waitFor({ state: 'visible' });
      if (touch) await el.tap();
      else {
        const isInput = await el.evaluate(e => e.matches('input'));
        await el.press(isInput ? 'Space' : 'Enter');
      }
    };
    const open = async id => {
      await use('#hand-cards [data-ga-action="'+id+'"]');
      if (await page.isVisible('#mobile-confirm-play')) await use('#mobile-confirm-play');
      await page.waitForSelector('#workshop[open]');
      assert.ok(await page.locator('#workshop section').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    };
    const reach = stage => page.evaluate(({trace,stage,seed})=>{
      __GA__.reset(seed);
      for (const id of trace) {
        const m = __GA__.state().mission;
        if (m.num===stage && (stage===9 || m.ticketsDone)) return __GA__.snapshot();
        if (!__GA__.step(id)) throw Error(id);
      }
      throw Error('stage '+stage);
    },{trace,stage,seed});
    try {
      await page.goto(BASE_URL+'/?fast=1&seed='+seed+'&lang='+lang,{waitUntil:'networkidle'});
      await page.waitForFunction(()=>__GA_READY__);
      const cart = await reach(4);
      // Single-target CART-41 & implement-spec execute directly on table click without rubber-stamp modal (SG-PX-10)
      await use('#hand-cards [data-ga-action="implement-spec"]');
      if (await page.isVisible('#mobile-confirm-play')) await use('#mobile-confirm-play');
      assert.equal(await page.locator('#workshop[open]').count(), 0, 'Stage 4 implement-spec must resolve directly without modal');
      await page.waitForFunction(()=>__GA__.state().mission.num===5);
      await page.waitForSelector('#debrief-modal:not([hidden])');
      assert.match(await page.innerText('#debrief-modal'),/CART-41.*CART-42.*800/s);
      await use('#debrief-close');
      await page.waitForSelector('#debrief-modal', { state: 'hidden' });
      assert.ok(cart);
      const friday = await reach(9);
      assert.equal(friday.contextK,34);
      // G8.30 Check Shift permits current-step symptoms (jargon before /wait-what,
      // archive after /wait-what) but never reveals a direct answer or increments directHintsUsed.
      for (let request=1;request<=2;request++) {
        await page.keyboard.press('KeyP');
        const message=await page.textContent('#news-consequence');
        assert.doesNotMatch(message,/\/(wait-what|subagent|grill|implement)/);
        if (request===1) assert.match(message,/жаргон|jargon|buzzwords/i);
        assert.equal(await page.locator('.hinted').count(),0);
      }
      assert.equal(await page.evaluate(()=>__GA__.state().directHintsUsed || 0),0);
      await page.evaluate(()=>__GA__.step('wait-what'));
      await page.keyboard.press('KeyP');
      assert.match(await page.textContent('#news-consequence'),/архив|archive/i);
      assert.equal(await page.evaluate(()=>__GA__.state().directHintsUsed || 0),0);
      await open('grill');
      const dialog = await page.innerText('#workshop');
      for (const token of ['64k','121k','61k']) assert.ok(dialog.includes(token),dialog);
      await use('#workshop-cancel');
      await page.waitForSelector('#workshop', { state: 'detached' });
      await page.evaluate(()=>__GA__.step('subagent'));
      await open('grill');
      await use('#amount-service');
      await use('#workshop-submit');
      await page.waitForSelector('#workshop', { state: 'detached' });
      await page.waitForFunction(()=>__GA__.state().mission.receipt?.convertAt==='service');
      assert.equal(await page.evaluate(()=>__GA__.state().contextK),61);
      await page.evaluate(()=>{__GA__.step('to-spec');__GA__.step('to-tickets');});
      await use('#hand-cards [data-ga-action="implement-spec"]');
      if (await page.isVisible('#mobile-confirm-play')) await use('#mobile-confirm-play');
      assert.equal(await page.locator('#workshop[open]').count(), 0, 'Stage 9 implement-spec resolves directly without modal');
      await page.waitForFunction(()=>__GA__.state().mission.num===10);
      await page.waitForSelector('#debrief-modal:not([hidden])');
      const pr = await page.evaluate(()=>__GA__.state().project.materials.findLast(x=>x.stage===9 && x.name==='PR'));
      assert.ok(['PAY-302','PAY-303'].includes(pr.jobs[1].ticket));
      assert.match(await page.innerText('#debrief-modal'),/integration\/receipts.*500/s);
      await use('#debrief-close');
      await page.waitForSelector('#debrief-modal', { state: 'hidden' });
      await page.evaluate(saved=>{
        __GA__.restore(saved);
        for (const act of ['wait-what','subagent',{id:'grill',target:'raw'},'to-spec','to-tickets']) {
          if (!__GA__.step(act)) throw Error(act.id || act);
        }
      },friday);
      const fork = await page.evaluate(()=>__GA__.snapshot());
      await use('#hand-cards [data-ga-action="subagent"]');
      if (await page.isVisible('#mobile-confirm-play')) await use('#mobile-confirm-play');
      assert.equal(await page.locator('#workshop[open]').count(), 0, 'Single-target Stage 9 contract preflight resolves directly');
      await page.waitForFunction(()=>__GA__.state().mission.nightSubagentChecked);
      assert.equal(await page.evaluate(()=>__GA__.legalActions().find(a=>a.id==='implement-spec').forecast.reviewRisk),45);
      await page.evaluate(saved=>__GA__.restore(saved),fork);
      await use('#hand-cards [data-ga-action="implement-spec"]');
      if (await page.isVisible('#mobile-confirm-play')) await use('#mobile-confirm-play');
      await page.waitForSelector('#review-choice-modal:not([hidden])');
      assert.match(await page.innerText('#review-choice-modal'),/50[ ,]000.*500/s);
      await use('#review-choice-actions [data-ga-action=review_fix]');
      await page.waitForFunction(()=>__GA__.state().project.scenes.some(x=>x.id==='receipt-fixed'));
      assert.deepEqual(errors,[]);
    } finally {await ctx.close();}
  }
}
