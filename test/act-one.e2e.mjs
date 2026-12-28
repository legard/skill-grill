import assert from 'node:assert/strict';
import { BASE_URL, createGamePage } from './e2e-helper.mjs';

async function resultContrast(result) {
  const ratios=await result.locator('.result-dialogue p, .result-dialogue strong, .result-next h3').evaluateAll(elements=>{
    function luminance(color) {
      return color.match(/\d+/g).slice(0,3).reduce((total,value,index)=>{
        const c=value/255;
        return total+[.2126,.7152,.0722][index]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
      },0);
    }
    return elements.map(el=>{
      const ink=luminance(getComputedStyle(el).color);
      const surface=luminance(getComputedStyle(el.closest('p, .result-next')).backgroundColor);
      return (Math.max(ink,surface)+.05)/(Math.min(ink,surface)+.05);
    });
  });
  assert.ok(ratios.length>1 && Math.min(...ratios)>=4.5, 'Stage result contrast '+ratios);
}

export async function actOne(browser) {
  for (const lang of ['ru','en']) for (const [width,height] of [[1280,800],[390,844],[844,390]]) {
    const touch = width < 1000;
    const {ctx,page} = await createGamePage(browser,{width,height},{hasTouch:touch,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(BASE_URL + '/?mode=campaign&lang=' + lang, {waitUntil:'networkidle'});
      await page.waitForFunction(() => window.__GA_READY__);
      if (await page.locator('#comic-skip').isVisible()) await page.click('#comic-skip');
      const choose = async selector => {
        const el = page.locator(selector).first();
        await el.waitFor({ state: 'visible' });
        if (touch) await el.tap();
        else await el.press('Enter');
      };
      const play = async id => {
        await choose('#hand-cards .playing-card[data-ga-action="'+id+'"]');
        if (touch && await page.isVisible('#mobile-confirm-play')) await choose('#mobile-confirm-play');
      };
      const before = await page.evaluate(() => __GA__.snapshot());
      await play('grill');
      if (touch) await choose('[data-interview=color]');
      else await page.keyboard.press(await page.getAttribute('[data-interview=color]','aria-keyshortcuts'));
      assert.deepEqual(await page.evaluate(() => __GA__.snapshot()),before);
      await choose('[data-interview=activation]');
      assert.equal(await page.evaluate(() => __GA__.state().runLog.at(-1).target),'color');
      const advance = ids => page.evaluate(steps => {
        for (const id of steps) if (!__GA__.step(id)) throw Error(id);
      },ids);
      await advance(['setup','to-spec']);
      const saved = await page.evaluate(() => __GA__.snapshot());
      if (touch) await choose('#hand-cards [data-ga-action="clear"]');
      const preview = page.locator(touch ? '#mcd-active' : '#stack-clear-preview');
      assert.match(await preview.locator('.clear-metrics').innerText(), new RegExp(saved.contextK+'k.*0k.*−1.*7','s'));
      assert.match(await preview.locator('.clear-loss').innerText(), /Лены|Lena/);
      assert.deepEqual((await preview.locator('.clear-kept code').allTextContents()).sort(), ['GLOSSARY.md','SPEC.md','docs/agents']);
      assert.equal(await preview.locator('.clear-next code').innerText(), '/to-tickets');
      assert.ok(await preview.evaluate(el => {
        const r = el.getBoundingClientRect();
        const detail = el.querySelector('#stack-clear-detail, #mcd-desc');
        return r.top >= 0 && r.bottom <= innerHeight + 1 && el.scrollWidth <= el.clientWidth + 1
          && detail.scrollHeight <= detail.clientHeight + 1 && detail.scrollWidth <= detail.clientWidth + 1;
      }), lang + ' ' + width + ' clear preview fits');
      if (touch) await choose('#mobile-confirm-cancel');
      assert.deepEqual(await page.evaluate(() => __GA__.snapshot()), saved);
      await advance(['to-tickets','clear']);
      const build = page.locator('#hand-cards .playing-card[data-ga-action="implement"]');
      assert.match(await build.innerText(),/PAY-101/);
      await play('implement');
      assert.match(await build.innerText(),/PAY-102/);
      const lastBuild=await page.evaluate(()=>__GA__.snapshot());
      await play('implement');
      const result = page.locator('#debrief-modal.is-stage-result');
      await result.waitFor({ state: 'visible' });
      assert.match(await result.innerText(),/\/implement-spec/);
      assert.ok(await result.locator('[disabled]').count());
      const log=(await result.textContent()).replaceAll('\u00a0',' ');
      assert.doesNotMatch(log, /(?:Осталось [^·]+|\d+ hours? left) · \d+% · (?:Осталось|\d+ hours? left)/i);
      await resultContrast(result);
      const triageCost=()=>page.evaluate(()=>__GA__.legalActions().find(a=>a.id==='triage').forecast.nextK);
      const base=await triageCost();
      await choose('[data-sample=triage]');
      assert.equal(await triageCost(),base-6);
      await choose('[data-sample=diagnose]');
      assert.equal(await triageCost(),base);
      assert.equal(await page.locator('.checkout-samples [aria-pressed=true]').count(),1);
      await choose('[data-sample=diagnose]');
      assert.equal(await page.evaluate(()=>__GA__.state().project.checkoutSample),undefined);
      await choose('#debrief-close');
      await page.waitForSelector('#debrief-modal', { state: 'hidden' });
      // Stage 2 opener Office Scene (glued hooks-mail) opens on first entry and closes cleanly
      await page.waitForSelector('#scene-modal:not([hidden])');
      assert.equal(await page.getAttribute('#scene-modal', 'data-scene-id'), 'hooks-mail');
      await choose('#scene-ok-btn');
      await page.waitForSelector('#scene-modal', { state: 'hidden' });
      assert.match(await page.innerText('#news-stamp'),/(stage|этап)\s+2/i);
      if (touch && await page.locator('#news-details-cue').isVisible()) {
        await choose('#news-details-cue');
      }
      assert.match(await page.innerText('#news-consequence'),/HOOKS-201/);
      assert.ok(await page.isHidden('#news-cascade'));
      await play('triage');
      assert.equal(await page.locator('#repeat-inbox').count(),0);
      await choose('[data-interview=missing]');
      await choose('[data-interview=close]');
      await choose('[data-interview=request]');
      await choose('[data-interview=merge]');
      await choose('[data-interview=link]');
      const sorted=await page.evaluate(()=>__GA__.snapshot());
      assert.equal(sorted.contextK,22);
      if (!touch) {
        assert.match(await preview.locator('.clear-loss').innerText(),/14/);
        assert.ok(await preview.locator('#stack-clear-detail').evaluate(el=>el.scrollHeight<=el.clientHeight+1));
      }
      await page.evaluate(save=>__GA__.restore(save),lastBuild);
      await play('implement');
      await result.waitFor({ state: 'visible' });
      const story=result.locator('details.result-story');
      assert.equal(await story.getAttribute('open'),null);
      await choose('.result-story summary');
      assert.match(await story.innerText(),/implement-spec/);
      await choose('#debrief-close');
      await page.waitForSelector('#debrief-modal', { state: 'hidden' });
      // Stage 2 repeat entry auto-skips already-seen hooks-mail scene via skill-grill-replay-v1
      assert.equal(await page.isVisible('#scene-modal'), false);
      await play('triage');
      await choose('#repeat-inbox');
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),sorted);
      assert.match(await build.innerText(),/HOOKS-201/);
      await advance(['implement','clear']);
      assert.match(await build.innerText(),/HOOKS-202/);
      await play('implement');
      await result.waitFor({ state: 'visible' });
      assert.match(await result.innerText(),/needs-info/);
      await resultContrast(result);
      await choose('#debrief-close');
      await page.waitForSelector('#debrief-modal', { state: 'hidden' });
      // Stage 3 opener Office Scene (flaky-intro) opens on first entry
      await page.waitForSelector('#scene-modal:not([hidden])');
      assert.equal(await page.getAttribute('#scene-modal', 'data-scene-id'), 'flaky-intro');
      await choose('#scene-ok-btn');
      await page.waitForSelector('#scene-modal', { state: 'hidden' });
      await play('subagent');
      await play('diagnose');
      assert.match(await page.innerText('#workshop-title'), /diagnosing-bugs/);
      if (!touch) {
        const rows=await page.locator('.answers button').evaluateAll(nodes=>new Set(nodes.map(el=>el.offsetTop)).size);
        assert.equal(rows,2);
      }
      await choose('[data-interview=mail]');
      assert.equal(await page.isVisible('dialog[open]'),false);
      assert.match(await page.innerText('#diagnosis-proof'),/E42.*2.*1/s);
      if (width===390) {
        assert.ok(await page.isVisible('[data-jit-cue="first_retro"]'));
        const visible=await page.evaluate(()=>{
          const top=document.querySelector('#mobile-confirm-dock').getBoundingClientRect().top;
          return [...document.querySelectorAll('#hand-cards .playing-card')].filter(el=>el.offsetWidth)
            .map(el=>el.getBoundingClientRect().bottom-top);
        });
        assert.ok(visible.length>=2 && Math.max(...visible)<=1,lang+' retro below dock '+visible);
      }
      const afterDiagnosis = await page.evaluate(()=>__GA__.snapshot());
      await choose('#diagnosis-proof');
      await page.waitForSelector('#project-journal[open]');
      assert.match(await page.innerText('#project-body'),/E42.*event_id/s);
      assert.match(await page.textContent('#project-body'),/Денис|Denis/);
      const projectClose = page.locator('#project-close');
      await projectClose.waitFor({ state: 'visible' });
      if (touch) await projectClose.tap();
      else await projectClose.click();
      await page.waitForSelector('#project-journal:not([open])', { state: 'attached' });
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),afterDiagnosis);
      assert.equal(afterDiagnosis.contextK,62);
      if (width===390) {
        for (let i=0;i<2;i++) {
          await choose('#hint-btn');
          await page.waitForSelector('#news[data-tone=hint] #news-consequence:visible');
          assert.ok((await page.innerText('#news-consequence')).length>15);
          assert.ok(await page.locator('#hand-cards .playing-card:visible').count()>=2);
        }
      }
      const guardrail = page.locator('[data-ga-action=retro-a]:visible').first();
      const delivery = lang==='ru' ? /одновременно/i : /concurrent/i;
      if (touch) {
        await guardrail.tap();
        assert.match(await page.innerText('#mcd-desc'),delivery);
        await choose('#mobile-confirm-play');
      } else {
        assert.match(await guardrail.innerText(),delivery);
        await guardrail.press('Enter');
      }
      assert.match(await result.innerText(),/regression.test/);
      await resultContrast(result);
      await page.reload();
      await page.waitForFunction(() => window.__GA_READY__ && __GA__.state().mission.num===4);
      assert.equal(await page.evaluate(()=>__GA__.state().project.materials.find(x=>x.action==='retro').choice),'tdd_seams');
      await page.goto(BASE_URL+'/?level=2&lang='+lang+'&fast=1',{waitUntil:'networkidle'});
      await choose('#confirm-yes');
      await advance(['implement','triage']);
      if (touch) await choose('#hand-cards [data-ga-action="clear"]');
      assert.match(await preview.locator('.clear-metrics').innerText(),/37k.*0k.*−1.*4/s);
      assert.match(await preview.locator('.clear-kept').innerText(),/TICKETS/);
      assert.match(await preview.locator('.clear-loss').innerText(),/14/);
      if (!touch) {
        assert.ok(await page.evaluate(()=>localStorage.getItem('skill-grill-replay-v1')));
        await page.click('#pause');
        await page.click('#menu-reset-all');
        await page.click('#menu-reset-all');
        await page.waitForFunction(()=>!localStorage.getItem('skill-grill-replay-v1'));
      }
      assert.deepEqual(errors,[]);
    } finally { await ctx.close(); }
  }
}
