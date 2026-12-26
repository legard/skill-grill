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
      await open('implement');
      assert.match(await page.innerText('#workshop'),/CART-41.*CART-42/s);
      await use('#workshop-cancel');
      await page.waitForSelector('#workshop', { state: 'detached' });
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),cart);
      await open('implement-spec');
      assert.match(await page.innerText('#workshop'),/integration\/cart/);
      assert.match(await page.innerText('.build-flow'), /CART-41.*CART-42.*CART-41/s);
      assert.match(await page.innerText('.build-budget'), /2.*74k → 87k.*4/s);
      assert.equal(await page.locator('.build-extra').evaluate(el=>el.open),false);
      assert.ok(await page.locator('#workshop-submit').evaluate(el=>{
        const submit = el.getBoundingClientRect();
        const budget = document.querySelector('.build-budget').getBoundingClientRect();
        return budget.bottom<=submit.top && submit.bottom<=innerHeight;
      }), 'Price and submit must be visible together');
      await use('.build-extra summary');
      assert.match(await page.innerText('.build-extra'),/\.\/CART-42/);
      await use('.build-extra summary');
      await use('#workshop-submit');
      await page.waitForFunction(()=>__GA__.state().mission.num===5);
      await page.waitForSelector('#debrief-modal:not([hidden])');
      assert.match(await page.innerText('#debrief-modal'),/CART-41.*CART-42.*800/s);
      await use('#debrief-close');
      await page.waitForSelector('#debrief-modal', { state: 'hidden' });
      const friday = await reach(9);
      assert.equal(friday.contextK,34);
      // G8.30 Check Shift permits symptoms but no answer, including after
      // repeated requests. Use a real campaign stage, not the level picker.
      for (let request=1;request<=2;request++) {
        await page.keyboard.press('KeyP');
        const message=await page.textContent('#news-consequence');
        assert.doesNotMatch(message,/\/(wait-what|subagent|grill|implement)/);
        if (request===1) assert.match(message,/архив|archive/i);
        assert.equal(await page.locator('.hinted').count(),0);
      }
      assert.equal(await page.evaluate(()=>__GA__.state().directHintsUsed || 0),0);
      await page.evaluate(()=>__GA__.step('wait-what'));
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
      await open('implement-spec');
      assert.match(await page.innerText('#workshop'),/PAY-301.*PAY-302.*PAY-303.*PAY-304/s);
      await use('#merge-PAY-303');
      await use('.build-extra summary');
      assert.match(await page.innerText('.build-extra'),/PAY-304 ← merge\/PAY-302/);
      await use('#workshop-submit');
      await page.waitForFunction(()=>__GA__.state().mission.num===10);
      await page.waitForSelector('#debrief-modal:not([hidden])');
      const pr = await page.evaluate(()=>__GA__.state().project.materials.findLast(x=>x.stage===9 && x.name==='PR'));
      assert.equal(pr.jobs[1].ticket,'PAY-303');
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
      await open('subagent');
      assert.match(await page.innerText('#workshop'),/PAY-302.*PAY-303.*100%.*45%/s);
      await use('#workshop-cancel');
      await page.waitForSelector('#workshop', { state: 'detached' });
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),fork);
      await open('subagent');
      await use('#workshop-submit');
      await page.waitForSelector('#workshop', { state: 'detached' });
      await page.waitForFunction(()=>__GA__.state().mission.nightSubagentChecked);
      assert.equal(await page.evaluate(()=>__GA__.legalActions().find(a=>a.id==='implement-spec').forecast.reviewRisk),45);
      await page.evaluate(saved=>__GA__.restore(saved),fork);
      await open('implement-spec');
      await use('#workshop-submit');
      await page.waitForSelector('#review-choice-modal:not([hidden])');
      assert.match(await page.innerText('#review-choice-modal'),/50[ ,]000.*500/s);
      await use('#review-choice-actions [data-ga-action=review_fix]');
      await page.waitForFunction(()=>__GA__.state().project.scenes.some(x=>x.id==='receipt-fixed'));
      assert.deepEqual(errors,[]);
    } finally {await ctx.close();}
  }
}
