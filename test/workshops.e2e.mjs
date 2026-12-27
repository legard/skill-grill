import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { formatNumber, formatRub } from '../public/play/i18n/plural.js';
import { BASE_URL, createGamePage } from './e2e-helper.mjs';

export async function workshops(browser) {
  const replay = JSON.parse(readFileSync(new URL('./fixtures/path.json',import.meta.url)));
  for (const lang of ['ru','en']) for (const [width,height] of [[1280,800],[390,844],[844,390]]) {
    const touch = width < 1000;
    const {ctx,page} = await createGamePage(browser,{width,height},{hasTouch:touch,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const activate = async selector => {
      const el = page.locator(selector).first();
      if (touch) await el.tap();
      else await el.press(await el.evaluate(node => node.matches('input')) ? 'Space' : 'Enter');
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
          if (__GA__.state().mission.num === 4) return;
          if (!__GA__.step(id)) throw Error(id);
        }
      }, replay.trace);
      const checkRecipients = async () => {
        const clipped = await page.locator('#kit-recipient').evaluate(select=>{
          const ctx = document.createElement('canvas').getContext('2d');
          ctx.font = getComputedStyle(select).font;
          return Array.from(select.options).filter(option=>ctx.measureText(option.label).width+40>select.clientWidth).map(o=>o.label);
        });
        assert.deepEqual(clipped,[],lang+' '+width+' clipped handoff options');
      };
      const before = await page.evaluate(() => __GA__.snapshot());
      await open('prototype');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#workshop',{state:'detached'});
      assert.deepEqual(await page.evaluate(() => __GA__.snapshot()),before);
      await open('prototype');
      for (const [op,amount] of [['welcome',900],['stack',700],['replace',800],['invalid',800],['remove',1000]]) {
        await activate('#coupon-'+op);
        assert.equal(await page.isDisabled('#workshop-submit'),['welcome','stack'].includes(op));
        const output = await page.innerText('#workshop output');
        assert.ok(output.includes(formatRub(lang, amount)), output);
        if (op === 'invalid') assert.ok(output.includes('SAVE200'));
      }
      assert.ok(await page.locator('#workshop').evaluate(el => el.scrollWidth === el.clientWidth));
      await activate('#workshop-submit');
      await page.waitForFunction(() => __GA__.state().contextK === 111);
      await page.evaluate(saved => __GA__.restore(saved),before);
      await open('handoff');
      await checkRecipients();
      await activate('#kit-auto');
      await activate('#kit-model');
      assert.ok(await page.isDisabled('#workshop-submit'));
      await activate('#kit-model');
      assert.match(await page.innerText('#workshop output'),/32k/);
      await activate('#workshop-submit');
      await page.waitForFunction(() => __GA__.state().contextK === 32);
      await open('prototype');
      await playWorkshop(page,'prototype');
      await open('handoff');
      await activate('#kit-examples');
      assert.match(await page.innerText('#workshop output'),/10k/);
      await activate('#workshop-submit');
      await page.waitForFunction(() => __GA__.state().contextK === 10);
      await activate('#hand-cards [data-ga-action="grill"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      await page.waitForSelector('#glossary-choice-actions [data-ga-action="glossary_vague"]');
      await activate('#glossary-choice-actions [data-ga-action="glossary_vague"]');
      await open('to-spec');
      assert.equal(await page.locator('#spec-evidence').count(),0);
      await activate('#spec-stack');
      await activate('#workshop-submit');
      await page.waitForFunction(() => __GA__.state().mission.pendingGlossaryChoice);
      assert.match(await page.innerText('#glossary-choice-modal'),/700.*800/s);
      await page.evaluate(({saved,trace}) => {
        __GA__.restore(saved);
        for (const id of trace.slice(trace.indexOf('handoff'))) {
          if (__GA__.state().mission.num === 5) return;
          if (!__GA__.step(id)) throw Error(id);
        }
      }, {saved:before,trace:replay.trace});
      const beforeS5 = await page.evaluate(() => __GA__.snapshot());
      await activate('#hand-cards [data-ga-action="grill"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      assert.equal(await page.locator('#workshop[open]').count(), 0, 'Stage 5 off-repo grill resolves directly without modal');
      assert.equal(await page.evaluate(() => __GA__.state().hoursLeft),3);
      await page.evaluate((s) => __GA__.restore(s), beforeS5);
      await open('grill-me');
      await activate('#pitch-explain');
      await activate('#pitch-all');
      assert.equal(await page.locator('#pitch-proof').count(), 0, '1-button #pitch-proof chain must not exist');
      for (const [key,amount] of [['Home',88000],['ArrowRight',100000],['End',112000]]) {
        await page.press('#pitch-buyers',key);
        assert.ok((await page.innerText('#workshop output')).includes(formatNumber(lang, amount)));
      }
      await activate('#pitch-control');
      await activate('#workshop-submit');
      assert.equal(await page.evaluate(() => __GA__.state().contextK),97);
      await activate('#hand-cards [data-ga-action="deliver-plan"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      assert.equal(await page.locator('#workshop[open]').count(), 0, 'Stage 5 deliver-plan resolves directly on table click');
      await page.waitForFunction(() => __GA__.state().mission.num === 6);
      assert.equal(await page.evaluate(() => __GA__.state().lastStageDebrief.hoursLeft),3);
      if (await page.isVisible('#debrief-close')) await page.click('#debrief-close');
      const analytics = await page.evaluate(trace => {
        for (const id of trace.slice(trace.indexOf('deliver-plan')+1)) {
          if (__GA__.state().mission.num === 8) return __GA__.snapshot();
          if (!__GA__.step(id)) throw Error(id);
        }
      },replay.trace);
      const url = BASE_URL+'/?fast=1&mode=campaign&lang=';
      await page.goto(url+lang);
      await page.waitForFunction(() => __GA_READY__);
      await page.evaluate(s => __GA__.restore(s),analytics);
      await open('questionnaire');
      assert.equal(await page.locator('#workshop input:checked').count(),6);
      assert.ok(await page.isEnabled('#workshop-submit'), 'questionnaire pre-selects Irina so submit is not redundantly locked');
      await activate('#survey-denis');
      assert.ok(await page.isEnabled('#workshop-submit'), 'Denis alternative must be submittable with explicit trade-off');
      assert.match(await page.innerText('#workshop output'),/Денис|Denis/);
      await activate('#survey-quick');
      assert.ok(await page.isEnabled('#workshop-submit'), 'Quick ping alternative must be submittable with explicit trade-off');
      await activate('#survey-irina');
      assert.ok(await page.isEnabled('#workshop-submit'));
      assert.match(await page.innerText('#workshop'),/to-questionnaire.md/);
      await activate('#workshop summary');
      await activate('#ask-period');
      assert.ok(await page.isEnabled('#workshop-submit'), 'Unchecking a question switches to quick ping rather than locking submit');
      await activate('#ask-period');
      await activate('#workshop-cancel');
      assert.deepEqual(await page.evaluate(()=>__GA__.snapshot()),analytics);
      await open('questionnaire');
      await activate('#survey-irina');
      await activate('#workshop-submit');
      await page.waitForFunction(() => __GA__.state().mission.questionnaire?.status === 'waiting');
      await page.goto(url+(lang === 'en' ? 'ru' : 'en'));
      await page.waitForFunction(() => __GA_READY__ && __GA__.state().mission.questionnaire?.status === 'waiting');
      await activate('#hand-cards [data-ga-action="wizard"]');
      if (await page.isVisible('#mobile-confirm-play')) await activate('#mobile-confirm-play');
      assert.equal(await page.locator('#workshop[open]').count(), 0, 'Single-target Stage 8 /wizard resolves directly without rubber-stamp modal');
      await page.waitForFunction(() => __GA__.state().mission.questionnaireDone);
      assert.ok(await page.evaluate(() => __GA__.state().project.scenes.some(x => x.id === 'bot-back')), 'Completing /wizard must archive bot-back scene');
      await page.evaluate(() => window.__GA_REPLAY_SCENE__({ stageNum: 8, sceneId: 'bot-back', sceneIds: ['bot-back'] }));
      await page.waitForSelector('#scene-modal[data-scene-id="bot-back"]:not([hidden])');
      assert.equal(await page.locator('#scene-modal [data-scene-visual="bot-back"]').count(), 1);
      await activate('#scene-ok-btn');
      await page.waitForSelector('#scene-modal', { state: 'hidden' });
      assert.equal(await page.evaluate(() => __GA__.state().hoursLeft),6);
      assert.equal(await page.evaluate(() => __GA__.state().project.materials.filter(x => x.author === 'irina').length),1);
      if (touch) {
        await activate('#hand-cards [data-ga-action="clear"]');
        assert.match(await page.innerText('#mcd-desc .clear-next'),/(Ирин|Irina).*4k/);
        await activate('#mobile-confirm-cancel');
      }
      assert.deepEqual(errors,[]);
    } finally { await ctx.close(); }
  }
}

export async function playWorkshop(page,id) {
  if (!await page.isVisible('#workshop[open]')) return;
  if (await page.isVisible('#rel-pilot')) {
    await page.click('#rel-pilot');
    if (id==='questionnaire') return;
  }
  if (id==='wayfinder' && await page.isVisible('#migration-map.release-map')) return;
  if (id === 'wayfinder_pick_lag') await page.click('#billQuarter');
  if (id === 'wayfinder_pick_scope') await page.click('#bill-recent');
  if (id === 'wayfinder_pick_sync') await page.click('#bill-poll');
  if (id === 'handoff' && await page.isVisible('#kit-auto')) await page.click('#kit-auto');
  if (id === 'grill' && await page.isVisible('#churn-cohort')) await page.click('#churn-cohort');
  if (id === 'grill' && await page.isVisible('#authDenyB')) await page.click('#authDenyB');
  if (id === 'grill' && await page.isVisible('#coupon-ask')) await page.click('#coupon-ask');
  if (id === 'grill-me') {
    await page.click('#pitch-pilot');
    await page.click('#pitch-control');
  }
  if (id === 'questionnaire') await page.click('#survey-irina');
  if (id === 'wizard' && await page.isVisible('#wizard-demo')) await page.click('#wizard-demo');
  if (id === 'prototype') {
    for (const op of ['welcome','replace','invalid','remove']) await page.click('#coupon-'+op);
  }
  await page.click('#workshop-submit');
}
