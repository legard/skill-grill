import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { BASE_URL, createGamePage } from './e2e-helper.mjs';

export async function thursday(browser) {
  const replay = JSON.parse(readFileSync(new URL('./fixtures/path.json',import.meta.url)));
  for (const lang of ['ru','en']) for (const [width,height] of [[1280,800],[390,844],[844,390]]) {
    const touch = width < 1000;
    const {ctx,page} = await createGamePage(browser,{width,height},{hasTouch:touch,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
      if (r.status() === 404 && r.url().includes('/assets/characters/')) errors.push(r.url());
    });
    const activate = async selector => {
      const el = page.locator(selector).first();
      if (touch) await el.tap();
      else await el.press(await el.evaluate(node => node.matches('input')) ? 'Space' : 'Enter');
    };
    const inspectTicket = async () => {
      const before = await page.evaluate(() => __GA__.snapshot());
      const ticket = '[data-shelf-id="auth-ticket"]';
      const collapsed = !await page.isVisible(ticket);
      if (collapsed) {
        assert.match(await page.innerText('#mobile-shelf-toggle'),/AUTH-42/);
        await activate('#mobile-shelf-toggle');
      }
      assert.match(await page.innerText(ticket),/AUTH-42/);
      await activate(ticket);
      await page.waitForSelector('#card-info .ci-snippet');
      assert.match(await page.innerText('#card-info'),/Данные покупателей|Customer records/i);
      await activate('#card-info .ci-close-btn');
      if (collapsed) await activate('#mobile-shelf-toggle');
      assert.deepEqual(await page.evaluate(() => __GA__.snapshot()),before);
    };
    const checkAgreed = async () => {
      assert.match(await page.innerText('#news-consequence'),/AUTH-42.*ADR.*\/implement/s);
      assert.match(await page.innerText('#hand-cards [data-ga-action="implement"]'),/✓ AUTH-42.*✓ ADR/s);
      assert.match(await page.textContent('[data-shelf-id="auth-ticket"]'),/ADR/);
    };
    const open = async id => {
      await activate('#hand-cards [data-ga-action="'+id+'"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      await page.waitForSelector('#workshop[open]');
    };
    try {
      await page.goto(BASE_URL+'/?fast=1&seed=1000&lang='+lang,{waitUntil:'networkidle'});
      await page.waitForFunction(() => __GA_READY__);
      await page.evaluate(trace => {
        for (const id of trace) {
          if (__GA__.state().mission.num === 6) return;
          if (!__GA__.step(id)) throw Error(id);
        }
      }, replay.trace);
      await inspectTicket();
      await activate(await page.isVisible('#mission-scale-pill') ? '#mission-scale-pill' : '#mission-details');
      assert.match(await page.innerText('#project-body'),/AUTH-42.*ready-for-agent/s);
      await activate('#project-close');
      await activate('#hand-cards [data-ga-action="research"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      assert.equal(await page.locator('#workshop[open]').count(), 0, 'Single-target Stage 6 /research resolves directly on table click');
      await page.waitForFunction(() => __GA__.state().mission.researched);
      await page.evaluate(() => __GA__.step('arch'));
      await activate(await page.isVisible('#mission-scale-pill') ? '#mission-scale-pill' : '#mission-details');
      assert.match(await page.innerText('#project-body'),/roles.*membership.*arch-report.html/s);
      assert.equal(await page.locator('#project-body summary').filter({hasText:/\.js$/}).count(),6);
      await activate('#project-close');
      await open('grill');
      assert.ok(await page.isEnabled('#workshop-submit'), 'AUTH-42 grill must not submit-lock on single-target decision');
      await activate('#authAllowB');
      await activate('#authDenyB');
      await activate('#workshop-submit');
      await checkAgreed();
      await page.evaluate(() => {
        __GA__.step('clear');
        __GA__.step('implement');
        if (__GA__.state().mission.pendingReviewChoice) __GA__.step('review_fix');
        if (__GA__.state().mission.retroWindow) __GA__.step('retro_skip');
      });
      await activate(await page.isVisible('#mission-scale-pill') ? '#mission-scale-pill' : '#mission-details');
      const journal = page.locator('#project-journal');
      await journal.waitFor({state:'visible'});
      const decision = journal.locator('summary').filter({hasText:'ADR-001'}).first();
      assert.ok(await journal.locator('summary').evaluateAll(els=>els.every(el=>el.getBoundingClientRect().height>=44)));
      const filter = journal.locator('#project-search');
      await filter.fill('nonexistent-ticket');
      assert.ok(await decision.isHidden());
      await filter.fill('adr-001');
      assert.ok(await decision.isVisible());
      if (touch) await decision.tap();
      else await decision.press('Enter');
      assert.match(await journal.innerText(),lang === 'ru' ? /провайдера/i : /provider/i);
      await filter.fill('');
      const turn = await page.evaluate(() => __GA__.state().turn);
      let consoleRoot = '#project-journal .guest-console';
      const pick = (project,op) => activate(consoleRoot+' [data-project="'+project+'"][data-op="'+op+'"]');
      const result = () => page.innerText(consoleRoot+' output');
      assert.equal(await page.locator(consoleRoot).evaluate(el=>el.open),false);
      await activate(consoleRoot+' > summary');
      const switches = page.locator(consoleRoot+' button');
      assert.equal(await switches.count(),18);
      assert.ok(await switches.evaluateAll(nodes=>nodes.every(node=>node.offsetHeight>=44 && node.offsetWidth>=44)));
      assert.ok(await page.locator(consoleRoot).evaluate(el=>el.scrollWidth===el.clientWidth));
      await pick('A','launch');
      assert.match(await result(),/администратор|admin/i);
      await activate(consoleRoot+' [data-role="admin"]');
      await pick('A','launch');
      assert.match(await result(),/Allowed|Разрешено/);
      await pick('B','launch');
      assert.match(await result(),/B.*(Гость|Guest).*(администратор|admin)/is);
      await pick('A','discount');
      assert.match(await result(),/SAVE200.*99%/);
      await pick('B','discount');
      assert.match(await result(),/Денис|Denis/);
      await pick('B','discount');
      assert.doesNotMatch(await result(),/Денис|Denis/);
      await pick('B','settings');
      assert.match(await result(),/SAVE200.*20%/);
      await activate(consoleRoot+' [data-role="guest"]');
      await pick('A','customers');
      assert.match(await result(),/denied|запрещён/);
      await pick('C','report');
      assert.match(await result(),/not a member|не.участник/i);
      assert.equal(await page.evaluate(() => __GA__.state().turn),turn);
      await activate('#project-close');
      await activate('#hand-cards [data-ga-action="wayfinder"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      assert.equal(await page.locator('#workshop[open]').count(), 0, 'Single-target Stage 7 /wayfinder charts directly on table click');
      await page.waitForFunction(() => Boolean(__GA__.state().mission.billing?.map));
      await open('wayfinder_pick_lag');
      await page.waitForSelector('#migration-map');
      assert.equal(await page.locator('#migration-map [data-state=fog] button').count(),0);
      assert.equal(await page.locator('#migration-map [data-state=blocked] button').count(),0);
      await activate('#migration-map > details:first-child summary');
      assert.match(await page.innerText('#migration-map'),/42/);
      assert.ok(await page.locator('#workshop').evaluate(el => el.scrollWidth === el.clientWidth));
      const board = await page.locator('#workshop').elementHandle();
      const beforeRoute = await page.evaluate(()=>__GA__.snapshot());
      assert.ok(await page.isEnabled('#workshop-submit'), 'BILLING-70 lag must not submit-lock on decision');
      await activate('#billDaily');
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),beforeRoute);
      await activate('#billQuarter');
      await activate('#workshop-submit');
      await activate('#route-scope');
      await activate('#bill-archive');
      await activate('#workshop-submit');
      await page.waitForSelector('#route-batch');
      assert.ok(await board.evaluate(el=>el.open && el.isConnected));
      assert.equal(await page.locator('#migration-map [data-state=fog]').count(),0);
      await activate('#workshop-cancel');
      const mapped = await page.evaluate(() => __GA__.snapshot());
      await page.goto(BASE_URL+'/?mode=campaign&fast=1&lang='+lang);
      await page.waitForFunction(() => __GA_READY__);
      await page.evaluate(s => { __GA__.restore(s); __GA__.step('clear'); },mapped);
      await page.reload();
      await page.waitForFunction(() => __GA_READY__ && __GA__.state().mission.billing?.history === 'archive');
      await activate('#hand-cards [data-ga-action="wayfinder_pick_batch"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      await page.waitForFunction(() => Boolean(__GA__.state().mission.billing?.answers?.batch));
      await activate('#hand-cards [data-ga-action="wayfinder_pick_reconcile"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      await page.waitForFunction(() => Boolean(__GA__.state().mission.billing?.answers?.reconcile));
      await open('wayfinder_pick_sync');
      await activate('#bill-stream');
      await activate('#workshop-submit');
      assert.match(await page.innerText('#workshop'),/5 (лет|years)/);
      await activate('#workshop-submit');
      await page.waitForFunction(() => __GA__.state().mission.num === 8);
      if (await page.isVisible('#debrief-close')) await activate('#debrief-close');
      await page.evaluate(() => {
        for (const id of ['questionnaire','wizard','compact']) if (!__GA__.step(id)) throw Error(id);
      });
      const beforeChurn = await page.evaluate(()=>__GA__.snapshot());
      await open('grill');
      assert.match(await page.innerText('#workshop dl'),/1[,\s\u00A0]000.*90.*50.*200/s);
      assert.ok(await page.isEnabled('#workshop-submit'), 'ANALYTICS-108 churn must not submit-lock on single-target decision');
      for (const key of ['gross','new','cohort']) {
        await activate('#churn-'+key);
        assert.match(await page.innerText('#workshop output'),{gross:/50/,new:/200/,cohort:/4%/}[key]);
      }
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),beforeChurn);
      await activate('#workshop-submit');
      await activate('#hand-cards [data-ga-action="handoff"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      assert.equal(await page.locator('#workshop[open]').count(), 0, 'Single-target Stage 8 /handoff resolves directly on table click');
      await page.waitForFunction(() => Boolean(__GA__.state().mission.packet));
      assert.deepEqual(await page.evaluate(()=>{
        const state = __GA__.state();
        const packet = state.project.materials.find(x=>x.id===state.mission.packet);
        return [packet.recipient,packet.parts,state.contextK,packet.calculation.percent];
      }),['denis',['task','answer','formula','example','connection'],32,4]);
      await activate('#hand-cards [data-ga-action="implement"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      if (await page.evaluate(()=>Boolean(__GA__.state().mission.pendingReviewChoice))) {
        await activate('[data-ga-action="review_fix"]:visible');
        if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      }
      await activate('#retro-skip-bar [data-ga-action="retro_skip"]');
      await page.waitForSelector('#debrief-modal .guest-console');
      consoleRoot = '#debrief-modal .guest-console';
      assert.equal(await page.locator(consoleRoot).evaluate(el=>el.open),false);
      await activate(consoleRoot+' > summary');
      await pick('B','report');
      await activate(consoleRoot+' output summary');
      assert.match(await result(),/40.*1[,\s\u00A0]000.*4%/s);
      await pick('C','report');
      assert.doesNotMatch(await result(),/4%/);
      await page.goto(BASE_URL+'/?level=6&seed=1000&fast=1&lang='+lang,{waitUntil:'networkidle'});
      await page.waitForFunction(() => __GA_READY__);
      await inspectTicket();
      await page.evaluate(() => {
        for (const id of ['research','clear','arch','grill']) if (!__GA__.step(id)) throw Error(id);
      });
      await checkAgreed();
      assert.deepEqual(errors,[]);
    } finally { await ctx.close(); }
  }
}
