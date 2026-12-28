import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {BASE_URL,createGamePage,toggleEnRu} from './e2e-helper.mjs';

export async function partner(browser) {
  await rotatedNewWeekReadiness(browser);
  await directReleaseMap(browser);
  const route=JSON.parse(readFileSync(new URL('./fixtures/path.json',import.meta.url)));
  for (const lang of ['ru','en']) for (const [width,height] of [[390,844],[1280,800],[844,390],[667,375]]) {
    const touch=width<1000;
    const {page,ctx}=await createGamePage(browser,{width,height},{hasTouch:touch,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const use=async selector=>{
      const item=page.locator(selector).first();
      if (touch) await item.tap();
      else await item.press('Enter');
    };
    try {
      await page.goto(BASE_URL+'/?fast=1&seed=1000&lang='+lang,{waitUntil:'networkidle'});
      await page.waitForFunction(()=>__GA_READY__);
      const start=await page.evaluate(({trace,seed})=>{
        __GA__.reset(seed);
        for (const id of trace) {
          if (__GA__.state().mission.num===10) break;
          if (!__GA__.step(id)) throw Error(id);
        }
        return __GA__.snapshot();
      },route);
      const trigger=await page.isVisible('#mission-scale-pill')?'#mission-scale-pill':'#mission-details';
      const openJournal=()=>use(trigger);
      const closeJournal=async ()=>{
        await use('#project-close');
        assert.equal(await page.evaluate(()=>document.activeElement.id),trigger.slice(1));
      };
      await openJournal();
      assert.equal(await page.locator('#readiness > details').count(),9);
      await use('#readiness details:last-child summary');
      assert.match(await page.innerText('#readiness'),/PAY-304.*500/s);
      assert.ok(await page.locator('#project-journal').evaluate(el=>el.clientWidth===el.scrollWidth));
      await closeJournal();
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),start);
      const play=async id=>{
        await use('#hand-cards [data-ga-action="'+id+'"]');
        if (await page.isVisible('#mobile-confirm-play')) await use('#mobile-confirm-play');
      };
      if (touch && width===390) {
        await use('#hand-cards [data-ga-action="clear"]');
        const crop=await page.locator('#mcd-active .mcd-top, #mcd-desc').evaluateAll(rows=>
          rows.map(row=>row.scrollHeight-row.clientHeight));
        assert.ok(Math.max(...crop)<=1,lang+' clear preview cropped by '+crop);
        await use('#mobile-confirm-cancel');
      }
      await play('questionnaire');
      await use('#rel-pilot');
      await page.waitForFunction(()=>__GA__.state().mission.release.pending);
      await play('research');
      await page.waitForFunction(()=>__GA__.state().mission.release.permissions.warning==='approved');
      assert.equal(await page.evaluate(()=>__GA__.state().hoursLeft),13);
      await play("clear");
      await page.waitForFunction(()=>__GA__.state().contextK===0);
      await play('wayfinder');
      await page.waitForFunction(()=>Boolean(__GA__.state().mission.release?.map));
      assert.equal(await page.locator('#workshop[open]').count(),0,'Stage 10 /wayfinder resolves directly without auto-popping modal');
      assert.equal(await page.isVisible('#project-journal[open]'),false);
      const before=await page.evaluate(()=>__GA__.snapshot());
      const file='[data-shelf-id="wayfinder-map"]';
      if (!await page.isVisible(file)) await use('#mobile-shelf-toggle');
      await use(file);
      await page.waitForSelector('#migration-map #route-confirmation');
      assert.equal(await page.locator('#migration-map [data-state=answered]').count(),4);
      assert.equal(await page.locator('#migration-map [data-node=audience][data-state=fog]').count(),1);
      assert.equal(await page.locator('#route-audience').count(),0);
      assert.doesNotMatch(await page.innerText('#migration-map'),/Q-/);
      assert.match(await page.innerText('#migration-map'),/BILLING-70.*90.*AUTH-42.*AccessGuard/s);
      await use('#migration-map [data-node=access] summary');
      await use('#route-confirmation');
      assert.ok(await page.locator('#route-board').evaluate(el=>el.scrollWidth===el.clientWidth));
      await use('#workshop-cancel');
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),before);
      if (await page.isVisible('#mobile-shelf-toggle[aria-expanded=true]')) await use('#mobile-shelf-toggle');
      await play('prototype');
      assert.ok(await page.isEnabled('#workshop-submit'), 'Stage 10 prototype must not gate submit behind a 5-step 1-button chain');
      assert.equal(await page.locator('#rel-proto-full-flow').count(), 1, 'Stage 10 prototype must offer full-flow choice');
      assert.equal(await page.locator('#rel-proto-short-path').count(), 1, 'Stage 10 prototype must offer short-path choice');
      for (const id of ['short','request','cancel','retry','confirm']) await use('#rel-'+id);
      assert.match(await page.innerText('#workshop'),/800/);
      await use('#workshop-submit');
      await page.waitForFunction(()=>__GA__.state().mission.release.trial);
      await play('wayfinder_pick_audience');
      const board=await page.locator('#workshop').elementHandle();
      assert.equal(await page.locator('#migration-map [data-node=confirmation][data-state=answered]').count(),1);
      assert.match(await page.innerText('#workshop'),/125/);
      assert.ok(await page.isDisabled('#workshop-submit'));
      const pick=await page.evaluate(()=>__GA__.snapshot());
      await page.locator('#rel-pilot').check();
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),pick);
      await use('#workshop-submit');
      await page.waitForFunction(()=>__GA__.state().mission.release.scope==='pilot');
      assert.ok(await board.evaluate(el=>el.open && el.isConnected));
      assert.equal(await page.locator('#migration-map [data-state=answered]').count(),6);
      await use('#route-revise');
      assert.equal(await page.locator('#rel-demo').count(),1);
      assert.equal(await page.locator('#rel-pilot').count(),0);
      await use('#workshop-cancel');
      await play('to-spec');
      await page.waitForFunction(()=>__GA__.state().mission.specDone);
      await play('to-tickets');
      await page.waitForFunction(()=>__GA__.state().mission.graph);
      await play('wizard');
      await page.waitForFunction(()=>__GA__.state().project.paymentAccess);
      await play('implement-spec');
      await page.waitForFunction(()=>__GA__.state().mission.release.candidate);
      await openJournal();
      assert.match(await page.innerText('#release-result'),/RELEASE-100.*REL-104/s);
      assert.equal(await page.evaluate(()=>__GA__.status()),'playing');
      await closeJournal();
      const resources=()=>page.evaluate(()=>{const s=__GA__.state();return [s.hoursLeft,s.contextK,s.turn,s._rng];});
      const budget=await resources();
      await play('begin-demo');
      const screen=await page.locator('#workshop').elementHandle();
      await page.focus('#workshop-submit');
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'demo-controls');
      assert.equal(await page.evaluate(()=>__GA__.state().mission.release.demo.last),undefined);
      assert.equal(await page.locator('.demo-primary-controls #demo-pilot-pay').count(), 1, 'Minimal pilot button must be separated in .demo-primary-controls');
      assert.equal(await page.locator('.demo-optional-controls #demo-welcome').count(), 1, 'Optional checks must be separated in .demo-optional-controls');
      const demo=async target=>{
        const selector='#demo-'+target;
        const clipping=await page.locator(selector).evaluate(button=>{
          const modal=button.closest('dialog');
          return Math.max(button.scrollWidth-button.clientWidth,modal.scrollWidth-modal.clientWidth);
        });
        assert.ok(clipping<=1,lang+' '+width+' '+selector+' clipped by '+clipping);
        await use(selector);
      };
      await demo('welcome');
      assert.ok(await screen.evaluate(el=>el.open && el.isConnected));
      assert.match(await page.innerText('#demo-order'),/900/);
      await demo('save');
      await demo('invalid');
      assert.match(await page.innerText('#workshop'),/800.*BAD/s);
      for (const id of ['pay','pay','wait','cancel','pay','pay','confirm','receipt','repeat','parallel']) await demo(id);
      assert.match(await page.innerText('#demo-order'),/E42.*4/s);
      assert.match(await page.innerText('#workshop'),/вторник|Tuesday/);
      await use('#demo-proof summary');
      assert.match(await page.innerText('#demo-proof'),/E42 ∥ E42/);
      await demo('parallel');
      assert.doesNotMatch(await page.innerText('#workshop'),/вторник|Tuesday/);
      for (const target of ['partner','settings','discount','launch','foreign','customers','report','formula']) {
        await demo(target);
        assert.doesNotMatch(await page.innerText('#workshop'),/TEST-42|E42|800/);
      }
      assert.match(await page.innerText('#workshop'),/40 \/ 1[,\s\u00A0]000 = 4%/);
      await demo('exit');
      await demo('refund');
      await use('#workshop-cancel');
      await page.waitForSelector('#workshop',{state:'detached'});
      await toggleEnRu(page, '#locale-btn', { tap: touch });
      await page.waitForFunction(lang=>document.documentElement.lang!==lang,lang);
      await play('begin-demo');
      assert.equal(await page.locator('#demo-refund').count(),0);
      await demo('buyer');
      assert.match(await page.innerText('#workshop'),/TEST-42.*800.*20 000.*200.*600/s);
      await demo('decision');
      await demo('defer');
      assert.equal(await page.evaluate(()=>__GA__.status()),'playing');
      await demo('revise');
      await demo('pilot');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'demo-controls');
      assert.ok(await page.locator('#demo-launch-approved').evaluate(el=>{
        const box=el.getBoundingClientRect(), pane=el.closest('section').getBoundingClientRect();
        return box.top>=pane.top-1 && box.bottom<=pane.bottom+1;
      }),lang+' '+width+' launch button clipped');
      await demo('launch-approved');
      await page.waitForSelector('#end:not([hidden])');
      assert.ok(await page.evaluate(()=>document.activeElement.closest('#end')!==null));
      assert.deepEqual(await resources(),budget);
      assert.equal(await page.evaluate(()=>__GA__.status()),'won');
      await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:text=>window.copied=text}}));
      if (await page.locator('#plan-fold:not([open]) > summary').isVisible()) {
        await use('#plan-fold > summary');
      }
      assert.equal(await page.locator('.tp-preset-chip').count(), 3);
      await use('.tp-preset-chip');
      const selectedTask = await page.inputValue('#tp-task-input');
      assert.ok(selectedTask.length > 5);
      await use('.tp-recs .codex-copy-btn');
      assert.ok((await page.evaluate(()=>window.copied)).includes(selectedTask));
      assert.doesNotMatch(await page.evaluate(()=>window.copied),/20\s?000|копе|kopeck|戈比/i);
      assert.match(await page.innerText('.tp-install-cmd'),/npx skills@latest add mattpocock\/skills/);
      await use('#tp-copy-all-btn');
      const bundle = await page.evaluate(()=>window.copied);
      assert.ok(bundle.includes(selectedTask) && bundle.includes('npx skills@latest add mattpocock/skills'));
      assert.doesNotMatch(bundle,/20\s?000|копе|kopeck|戈比|₽200/i);
      assert.equal(await page.locator('.end-col-stats #demo-workflow').count(), 1);
      await use('#demo-workflow summary');
      assert.match(await page.innerText('#demo-workflow'),/RELEASE-100/);
      await use('#end-epilogue-comic-btn');
      assert.match(await page.textContent('#comic-panels'),/Context cleared|Контекст очищен|上下文已清空/);
      assert.match(await page.innerText('#comic-next'),/итоги|summary|总结/i);
      await use('#comic-next');
      assert.ok(await page.isVisible('#end'));
      // Same save, alternative legal response. The ending, desk and comic
      // must agree about the hold despite a fully successful demonstration.
      await page.evaluate(s=>{
        __GA__.restore(s);
        for (const a of [{id:'questionnaire',target:'draft'},'research','clear','wayfinder',
          'wayfinder_pick_confirmation','wayfinder_pick_audience',
          'to-spec','to-tickets','implement-spec']) {
          if (!__GA__.step(a)) throw Error(JSON.stringify(a));
        }
        for (let i=0;i<24 && __GA__.state().mission.release.demo?.scene!=='decision';i++) {
          if (!__GA__.step('begin-demo')) throw Error('Demo blocked');
        }
      },start);
      await play('begin-demo');
      assert.equal(await page.locator('#demo-pilot,#demo-expand').count(),0);
      await demo('stop-warning');
      assert.match(await page.innerText('#workshop'),/юрист|Legal/);
      await demo('sign-off');
      assert.match(await page.innerText('#end-title'),/остановка|stop/i);
      await use('#end-desk');
      assert.match(await page.innerText('#desk-object'),/остановка|stop/i);
      await use('#desk-close');
      await page.waitForSelector('#desk-close', { state: 'hidden' });
      const epBtn = page.locator('#end-epilogue-comic-btn');
      await epBtn.waitFor({ state: 'visible' });
      await epBtn.scrollIntoViewIfNeeded();
      await use('#end-epilogue-comic-btn');
      await page.waitForSelector('#comic-overlay:not([hidden])');
      assert.match(await page.textContent('#comic-panels'),/текст|notice/);
      await use('#comic-skip');
      assert.deepEqual(errors,[]);
    } finally {await ctx.close();}
  }
}

// Direct entry has no prior AUTH or BILLING. A draft warning permits only a demo.
async function directReleaseMap(browser) {
  const {page,ctx}=await createGamePage(browser,{width:1280,height:800},{reducedMotion:'reduce'});
  try {
    await page.goto(BASE_URL+'/?level=10&lang=ru&fast=1',{waitUntil:'networkidle'});
    await page.waitForFunction(()=>__GA_READY__);
    await page.evaluate(()=>{
      for (const action of [{id:'questionnaire',target:'draft'},'research','clear']) {
        if (!__GA__.step(action)) throw Error(JSON.stringify(action));
      }
    });
    await page.click('#hand-cards [data-ga-action=wayfinder]');
    await page.waitForFunction(()=>Boolean(__GA__.state().mission.release?.map));
    const file='[data-shelf-id="wayfinder-map"]';
    if (!await page.isVisible(file)) await page.click('#mobile-shelf-toggle');
    await page.click(file);
    await page.waitForSelector('#route-confirmation');
    assert.equal(await page.locator('.route-inputs li').count(),1);
    assert.equal(await page.locator('.route-inputs [data-node=api]').count(),1);
    assert.equal(await page.locator('[data-node=visibility][data-state=answered]').count(),1);
    await page.click('#route-clear');
    await page.click('#workshop-submit');
    assert.equal(await page.evaluate(()=>__GA__.state().contextK),0);
    await page.click('#workshop-cancel');
    const saved=await page.evaluate(()=>__GA__.snapshot());
    await page.reload({waitUntil:'networkidle'});
    await page.waitForFunction(()=>__GA_READY__);
    if (!await page.isVisible(file)) await page.click('#mobile-shelf-toggle');
    await page.click(file);
    await page.click('#route-confirmation');
    assert.equal(await page.locator('[data-node=visibility][data-state=answered]').count(),1);
    assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),saved);
    await page.click('#workshop-submit');
    await page.click('#route-audience');
    assert.equal(await page.locator('#rel-pilot,#rel-expand').count(),0);
    await page.check('#rel-demo');
    await page.click('#workshop-submit');
    assert.equal(await page.locator('#route-revise').count(),0);
    await page.click('#workshop-submit');
    await page.waitForFunction(()=>__GA__.state().mission.specDone);
    assert.equal(await page.isVisible('#workshop'),false);
  } finally { await ctx.close(); }
}

// SG-PX-09: Rotated "New Week" readiness rows (9/9) and all 5 Friday demo scenes unlock with zero missing records.
async function rotatedNewWeekReadiness(browser) {
  for (const lang of ['en', 'ru']) {
    const { page, ctx } = await createGamePage(browser, { width: 1280, height: 800 }, { reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(BASE_URL + '/?fast=1&seed=1001&lang=' + lang, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => __GA_READY__);
      await page.evaluate(async () => {
        const [{ GAME_RULES, observe }, { chooseOptimalAction }] = await Promise.all([
          import('./rules.js'),
          import('./solver.js'),
        ]);
        const curated = [
          'pay-checkout-setup', 'wh-storm-triage', 'wh-flaky-bug', 'cart-oneclick-ui',
          'lena-pitch-offrepo', 'auth-middleware-debt', 'db-zero-downtime-map',
          'ana-oauth-wall', 'pay-nightshift-pack', 'pay-friday-boss',
        ];
        const s = GAME_RULES.makeCampaignState(1001, { rand: () => 0.37 }, {
          campaignRunCount: 1,
          recentScenarios: curated,
        });
        __GA__.restore(s);
        for (let i = 0; i < 120 && __GA__.status() === 'playing' && !__GA__.state().mission.release?.candidate; i += 1) {
          const legal = __GA__.legalActions();
          const act = chooseOptimalAction(observe(__GA__.state()), legal);
          if (!__GA__.step(act)) throw Error('Rotated step failed: ' + act);
        }
      });
      const candidate = await page.evaluate(() => __GA__.state().mission.release?.candidate);
      assert.deepEqual(candidate.safeScenes, ['buyer', 'events', 'partner', 'analytics', 'refund'], `${lang}: all 5 demo scenes must unlock`);

      // Verify all 9 readiness rows in Project Journal have non-empty records
      await page.click('#mission-scale-pill');
      await page.waitForSelector('#readiness > details');
      assert.equal(await page.locator('#readiness > details').count(), 9);
      const emptyRows = await page.locator('#readiness > details').evaluateAll((rows) =>
        rows.filter((d) => d.querySelectorAll('li, p').length === 0).length);
      assert.equal(emptyRows, 0, `${lang}: all 9 rotated readiness rows must have records`);
      await page.click('#project-close');

      // Step through all 5 Friday demo scenes and verify zero "Missing record" / "Нет записи" in #demo-proof
      await page.click('#hand-cards [data-ga-action="begin-demo"]');
      await page.waitForSelector('#workshop[open]');
      await page.click('#workshop-submit');
      for (const nextBtn of ['#demo-pilot-pay', '#demo-pilot-events', '#demo-report', '#demo-exit', '#demo-refund-check']) {
        await page.waitForSelector(nextBtn);
        await page.click('#demo-proof summary');
        const proofText = await page.innerText('#demo-proof');
        assert.doesNotMatch(proofText, /Missing record|Нет записи|缺少记录/i, `${lang}: ${nextBtn} must have zero missing proof records`);
        await page.click(nextBtn);
      }
      await page.waitForSelector('#demo-pilot');
      await page.click('#demo-pilot');
      await page.waitForSelector('#demo-launch-approved');
      await page.click('#demo-launch-approved');
      await page.waitForSelector('#end:not([hidden])');
      assert.equal(await page.evaluate(() => __GA__.status()), 'won');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }
}
