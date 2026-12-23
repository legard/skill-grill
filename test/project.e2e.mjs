import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { BASE_URL, createGamePage } from './e2e-helper.mjs';

export async function projectWeek(browser) {
  for (const lang of ['ru','en']) for (const [width,height] of [[1280,800],[390,844],[844,390]]) {
    const touch = width < 1000;
    const { ctx, page } = await createGamePage(browser, {width,height}, {hasTouch: touch, reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(BASE_URL + '/?mode=campaign&lang=' + lang, {waitUntil:'networkidle'});
      await page.waitForFunction(() => window.__GA_READY__);
      if (await page.locator('#comic-skip').isVisible()) await page.click('#comic-skip');
      assert.equal(await page.locator('#open-project, #menu-project').count(),0);
      const before = await page.evaluate(() => __GA__.snapshot());
      const hours = page.locator('[data-stat-id="hours"]:visible').first();
      if (!touch) {
        const fits = await hours.locator('.measure-head').evaluate(head => head.scrollWidth <= head.clientWidth + 1);
        assert.ok(fits, lang + ' desktop hours label should fit');
      }
      const activate = async el => touch ? el.tap() : el.press('Enter');
      await activate(hours);
      const info = page.locator('#card-info');
      await info.waitFor({state:'visible'});
      assert.match(await info.innerText(),lang === 'ru' ? /инженерной работы/i : /engineering hours/i);
      await page.keyboard.press('Escape');
      assert.deepEqual(await page.evaluate(() => __GA__.snapshot()),before);
      await page.evaluate(() => { __GA__.step('setup'); __GA__.step('grill'); });
      await page.reload();
      await page.waitForFunction(() => window.__GA_READY__ && __GA__.state().mission.grilled);
      if (await page.locator('#comic-skip').isVisible()) await page.click('#comic-skip');
      const checkpoint = await page.evaluate(() => __GA__.snapshot());
      await activate(page.locator('#pause'));
      assert.equal(await page.locator('#menu button').filter({hasText:/История недели|Week history/i}).count(),0);
      assert.deepEqual(await page.evaluate(() => __GA__.snapshot()),checkpoint);
      await activate(page.locator('#resume'));
      await page.evaluate(() => {
        for (const id of ['to-spec','to-tickets','clear','implement','clear','implement','triage','implement','clear','implement']) {
          if (!__GA__.step(id)) throw Error(id);
        }
      });
      const report = page.locator('#hand-cards .playing-card[data-ga-action="subagent"]');
      await report.waitFor({state:'visible'});
      assert.match(await page.innerText('#mission-text'), /56k/);
      const beforeReport = await page.evaluate(() => __GA__.snapshot());
      await activate(report);
      if (touch) {
        await page.tap('#mobile-confirm-cancel');
        assert.deepEqual(await page.evaluate(() => __GA__.snapshot()),beforeReport);
        await activate(report);
        await page.tap('#mobile-confirm-play');
      }
      await page.waitForFunction(() => __GA__.state().contextK === 34);
      await page.reload();
      await page.waitForFunction(() => window.__GA_READY__ && __GA__.state().contextK === 34);
      assert.equal(await page.evaluate(() => __GA__.legalActions().find(a => a.id === 'diagnose').forecast.nextK),62);
      // Use the same two-link scenario as the public kernel replay.
      await page.evaluate(before=>{
        before.mission.sources.push({...before.mission.sources[0],id:'second-log',tokensK:8});
        __GA__.restore(before);
      },beforeReport);
      const choose=async ()=>{
        await activate(report);
        if (touch) await page.tap('#mobile-confirm-play');
        await page.waitForSelector('#project-journal[open]');
      };
      await choose();
      const jobs=page.locator('#project-body button');
      assert.match(await jobs.nth(0).innerText(),/70k/);
      assert.match(await jobs.nth(1).innerText(),/118k.*50%/);
      const beforeCancel=await page.evaluate(()=>__GA__.snapshot());
      await page.keyboard.press('Escape');
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),beforeCancel);
      await choose();
      await activate(jobs.nth(1));
      await page.waitForFunction(()=>__GA__.state().runLog.at(-1).target==='second-log@1');
      await page.reload();
      await page.waitForFunction(()=>__GA_READY__ && __GA__.state().contextK===34);
      assert.equal(await page.evaluate(()=>__GA__.state().runLog.at(-1).forecast.followUp.nextK),118);
      assert.deepEqual(errors,[]);
    } finally { await ctx.close(); }
  }
}

export async function reviewWeek(browser) {
  const {trace}=JSON.parse(readFileSync(new URL('./fixtures/path.json',import.meta.url)));
  for (const lang of ['en','ru']) {
    const {ctx,page}=await createGamePage(browser,{width:1280,height:800},{reducedMotion:'reduce'});
    try {
      await page.goto(BASE_URL+'/?fast=1&seed=1000&lang='+lang,{waitUntil:'networkidle'});
      await page.waitForFunction(()=>__GA_READY__);
      const briefs=await page.evaluate(trace=>{
        const result={};
        __GA__.reset(1000);
        for (const id of trace) {
          const n=__GA__.state().mission.num;
          result[n]??=document.querySelector('#mission-text').textContent;
          if (n===10) break;
          if (!__GA__.step(id)) throw Error(id);
        }
        __GA__.reset(1000);
        return result;
      },trace);
      for (const n of [3,9,10]) assert.ok(briefs[n].length<=110,lang+' stage '+n+' '+briefs[n]);
      assert.equal(briefs[9].match(/64k/g)?.length,1);
      assert.doesNotMatch(briefs[1],/Бот|Bot/);
      assert.match(await page.innerText("#bot-world"),/Two clicks|Два клика/);
      if (lang==='ru') {
        await page.evaluate(trace=>{
          for (const id of trace) {
            if (__GA__.state().mission.release?.demo?.scene==='decision') break;
            if (!__GA__.step(id)) throw Error(id);
          }
        },trace);
        await page.locator('#mission-scale-pill').press('Enter');
        const journal=await page.textContent('#project-body');
        assert.doesNotMatch(journal,/pay-friday-boss|pay-checkout-setup|wh-storm-triage|buyer → events|у вас|Выберите|Спланируйте|Проверьте/);
        assert.match(journal,/Покупатель → Повтор события/);
        await page.locator('#project-close').press('Enter');
      }
      const build=page.locator('#hand-cards [data-ga-action="implement"]');
      const preview=async precise=>{
        await page.evaluate(({trace,precise})=>{
          __GA__.reset(1000);
          for (const step of trace.slice(0,trace.indexOf('glossary_precise'))) {
            if (!__GA__.step(step)) throw Error(step);
          }
          for (const action of [precise?'glossary_precise':'glossary_vague',{id:'to-spec',target:'rule'},'to-tickets','clear']) {
            if (!__GA__.step(action)) throw Error(JSON.stringify(action));
          }
        },{trace,precise});
        await page.mouse.move(0,0);
        await build.hover();
        await page.waitForSelector('#card-info:visible');
        return page.innerText('#card-info');
      };
      const precise=await preview(true);
      assert.doesNotMatch(precise,/with \/clear between tickets|previous ticket still|между тикетами/i);
      assert.match(precise,/\/clear/);
      assert.equal(await preview(false),precise);
      await preview(true);
      for (const ticket of ['CART-41','CART-42']) {
        await build.press('Enter');
        const play=page.locator('#workshop-submit');
        await play.waitFor({state:'visible'});
        assert.match(await page.innerText('#workshop'),new RegExp(ticket));
        const style=()=>play.evaluate(el=>{
          const s=getComputedStyle(el);
          return [s.borderTopWidth,s.boxShadow,s.backgroundColor,s.color,s.outlineStyle,s.transform];
        });
        await play.focus();
        const normal=await style();
        assert.equal(normal[0],'3px');
        assert.notEqual(normal[1],'none');
        assert.equal(normal[4],'solid');
        await play.hover();
        assert.notEqual((await style())[5],'none');
        await page.mouse.down();
        assert.notEqual((await style())[1],normal[1]);
        await page.mouse.up();
      }
      assert.equal(await page.evaluate(()=>__GA__.state().mission.num),5);
      const reach=actions=>page.evaluate(actions=>{
        for (const action of actions) if (!__GA__.step(action)) throw Error(JSON.stringify(action));
      },actions);
      await page.goto(BASE_URL+'/?fast=1&seed=1001&lang='+lang,{waitUntil:'networkidle'});
      await page.waitForFunction(()=>__GA_READY__);
      await reach([...trace.slice(0,trace.indexOf('wayfinder_pick_audience')),
        {id:'wayfinder_pick_audience',target:'demo'},'to-spec','to-tickets','implement-spec']);
      await page.evaluate(()=>{
        for (let n=0; n<24 && __GA__.state().mission.release.demo?.scene!=='decision'; n++) __GA__.step('begin-demo');
      });
      await page.locator('#hand-cards [data-ga-action="begin-demo"]').press('Enter');
      await page.locator('#demo-defer').press('Enter');
      await page.locator('#demo-prepare').press('Enter');
      assert.equal(await page.evaluate(()=>__GA__.state().hoursLeft),6);
      await reach(['clear','wayfinder_pick_audience','to-spec','to-tickets','wizard']);
      await build.press('Enter');
      await page.locator('#workshop-submit').press('Enter');
      const updated=await page.evaluate(()=>__GA__.state());
      assert.equal(updated.hoursLeft,0);
      assert.equal(updated.mission.release.candidate.version,'RELEASE-100/rc2');
    } finally { await ctx.close(); }
  }
}
