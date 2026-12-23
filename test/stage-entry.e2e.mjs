import assert from 'node:assert/strict';
import { BASE_URL, createGamePage } from './e2e-helper.mjs';

async function checkBookmarks(page, area) {
  const links = page.locator(area + ' .card-codex-link');
  assert.ok(await links.count(), 'Expected Codex bookmarks in ' + area);
  const problems = await links.evaluateAll(buttons => buttons.flatMap(button => {
    const target = button.getBoundingClientRect();
    const icon = button.querySelector('svg').getBoundingClientRect();
    const result = [];
    if (target.width < 44 || target.height < 44) result.push(button.id + ' small target');
    for (const label of button.parentElement.querySelectorAll('.c-medal, .hk-pill, .more-item-cost')) {
      const box = label.getBoundingClientRect();
      if (box.width && icon.left < box.right && icon.right > box.left &&
          icon.top < box.bottom && icon.bottom > box.top) {
        result.push(button.id + ' covers ' + label.innerText);
      }
    }
    return result;
  }));
  assert.deepEqual(problems, []);
}

export async function stageEntry(browser) {
  for (const [lang,width,height] of [['ru',1280,800],['en',390,844],['ru',844,390]]) {
    const touch = width < 1000;
    const {page,ctx} = await createGamePage(browser,{width,height},{hasTouch:touch,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    const go = async params => {
      await page.goto(BASE_URL+'/?fast=1&lang='+lang+'&'+params,{waitUntil:'networkidle'});
      await page.waitForFunction(()=>window.__GA_READY__);
    };
    const click = async selector => {
      const el = page.locator(selector).first();
      if (touch) await el.tap();
      else await el.click();
    };
    const snapshot = () => page.evaluate(()=>__GA__.snapshot());
    const saved = () => page.evaluate(()=>JSON.parse(localStorage.getItem('skill-grill-campaign-v3')).state);
    const read = async (selector,keyboard=false) => {
      const before = await snapshot();
      const button = page.locator(selector).first();
      const dest = await button.getAttribute('data-book');
      const id = await button.getAttribute('id');
      assert.match(await button.getAttribute('aria-label'), /Кодексе|Codex/);
      if (keyboard) await button.press('Enter');
      else await click(selector);
      await page.waitForSelector('#codex-modal.book-single');
      const cards = page.locator('#codex-grid .codex-card');
      assert.equal(await cards.count(),1);
      assert.equal('card/'+await cards.first().getAttribute('data-codex-id'),dest);
      if (touch) await click('#codex-close');
      else await page.keyboard.press('Escape');
      await page.waitForSelector('#codex-modal',{state:'hidden'});
      assert.equal(await page.evaluate(()=>document.activeElement.id),id);
      assert.deepEqual(await snapshot(),before);
    };
    try {
      await go('level=6');
      const s = await snapshot();
      assert.equal(s.mode,'campaign');
      assert.equal(s.campaignVersion,3);
      assert.equal(s.mission.num,6);
      assert.ok(s.mission.auth.task);
      assert.equal(s.future.length,4);
      assert.match(await page.innerText('#stage-badge'),/6\/10/);
      await read('#codex-for-research');
      await read('#codex-for-arch',!touch);
      await click('#more-toggle-btn');
      assert.equal(await page.locator('.more-item-btn').count(),await page.locator('#more-drawer .card-codex-link').count());
      await checkBookmarks(page, '#more-drawer');
      await read('#more-drawer .card-codex-link');
      assert.ok(await page.isVisible('#more-drawer'));
      await click('#more-toggle-btn');
      await page.evaluate(()=>__GA__.step('research'));
      const prior = await saved();
      assert.ok(prior.mission.researched);
      await page.reload({waitUntil:'networkidle'});
      await page.waitForFunction(()=>window.__GA_READY__);
      assert.equal((await snapshot()).turn,prior.turn);
      await click('#stage-badge');
      await click('#levels-grid .lvl-card:has(.lvl-num:text-is("7"))');
      await click('#confirm-no');
      assert.deepEqual(await saved(),prior);
      await click('#stage-badge');
      await click('#levels-grid .lvl-card:has(.lvl-num:text-is("7"))');
      await click('#confirm-yes');
      assert.ok((await snapshot()).mission.billing);
      assert.equal((await saved()).mission.num,7);
      await read('#codex-for-wayfinder');
      await click('[data-ga-action=wayfinder]');
      if (await page.isVisible('#mobile-confirm-play')) await click('#mobile-confirm-play');
      await click('#workshop-submit');
      await page.waitForSelector('#migration-map [data-state=open]');
      await click('#workshop-cancel');
      await read('[id^="codex-for-wayfinder_pick_"]');
      const billing = await saved();
      await go('mode=run&seed=4');
      await page.evaluate(()=>__GA__.step('choose_node_0'));
      await read('#hand-cards .card-codex-link');
      await go('mode=daily&seed=4');
      await checkBookmarks(page, '#hand-cards');
      await read('#hand-cards .card-codex-link');
      await go('level=4&seed=11');
      await checkBookmarks(page, '#hand-cards');
      assert.deepEqual(await saved(),billing);
      await continueOldWeek(page,BASE_URL);
      assert.deepEqual(errors,[]);
    } finally { await ctx.close(); }
  }
}

// The old code and the current code both write version 5. Reproduce the
// actual 1/3 audit save, including a pre-audit retry checkpoint.
export async function continueOldWeek(page, base) {
  const key = 'skill-grill-campaign-v3';
  await page.goto(base+'/?mode=campaign&lang=ru&fast=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__GA_READY__);
  const legacy = await page.evaluate(key=>{
    const entry = {...__GA__.snapshot(),...GAME_RULES.makeCampaignState(11,{rand:()=>0.5},{campaignVersion:2,stageIndex:6})};
    entry.stagesCleared=6;
    entry.totalStages=10;
    delete entry.campaignStart;
    delete entry.project;
    delete entry.campaignVersion;
    entry.shelf.adrCount=3;
    entry.shelf.archDebtCleared=true;
    __GA__.restore(entry);
    __GA__.step('wayfinder');
    const state=__GA__.snapshot();
    const raw=JSON.stringify({version:5,state,levelEntrySnapshot:entry});
    localStorage.setItem(key,raw);
    return {raw,resolved:state.shelf.wayfinderMap.resolved,total:state.shelf.wayfinderMap.total};
  },key);
  assert.deepEqual([legacy.resolved,legacy.total],[1,3]);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__GA_READY__);
  const snapshot=()=>page.evaluate(()=>__GA__.snapshot());
  const upgraded=await snapshot();
  assert.equal(upgraded.campaignVersion,3);
  assert.equal(upgraded.stagesCleared,6);
  assert.equal(upgraded.mission.num,7);
  assert.ok(upgraded.mission.billing.answers.audit);
  assert.equal(upgraded.hoursLeft,7);
  assert.equal(upgraded.shelf.adrCount,3);
  assert.equal(upgraded.shelf.archDebtCleared,true);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k+'-before-upgrade'),key),legacy.raw);
  assert.match(await page.innerText('#migration-notice-text'),/wayfinder:map/);
  const file='[data-shelf-id="wayfinder-map"]';
  if(!await page.isVisible(file)) await page.click('#mobile-shelf-toggle');
  await page.click(file);
  await page.waitForSelector('#migration-map [data-state=open]');
  assert.equal(await page.isVisible('#workshop-submit'),false);
  await page.click('#workshop-cancel');
  assert.deepEqual(await snapshot(),upgraded);
  await page.click(file);
  await page.click('#route-lag');
  await page.click('#billQuarter');
  await page.click('#workshop-submit');
  const moved=await snapshot();
  assert.ok(moved.mission.billing.answers.lag);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__GA_READY__);
  const resumed=await snapshot();
  assert.deepEqual(resumed.mission.billing,moved.mission.billing);
  assert.equal(resumed.hoursLeft,moved.hoursLeft);
  assert.equal(await page.isVisible('#migration-notice-bar'),false);
}
