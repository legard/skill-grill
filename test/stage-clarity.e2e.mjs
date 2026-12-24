import assert from 'node:assert/strict';
import { BASE_URL, createGamePage, toggleEnRu } from './e2e-helper.mjs';

const CYRILLIC_RE = /[А-Яа-яЁё]/;
const SLASH_CMD_RE = /(^|[\s(«"'`])\/[a-z][a-z0-9-]*/i;
const STUB_NEWS_RE = /Следующий этап|Next stage|Этап \d+ открыт|Stage \d+ open/i;

export async function stageClarity(browser) {
  const pageErrors = [];
  const consoleErrors = [];

  const attachErrorGuards = (page, tag) => {
    page.on('pageerror', (e) => pageErrors.push(`${tag}: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`${tag}: ${msg.text()}`);
    });
  };

  // ---------------------------------------------------------------------------
  // 1. Stages 1, 2, 4, 6, 8, 10 across RU & EN on Desktop (1280x800) & Phone (390x844), reducedMotion: 'reduce'
  //    - No stageStartBark stub; structured #news summary present
  //    - 1-line neutral card-face effects on Stages 2-10 (desktop)
  //    - Inline Stage Goals on Stages 2-9 (zero /commands in Acts 2-3)
  //    - Stack block popover shows .ci-story + left >= stack.right on desktop (ADR 0009)
  // ---------------------------------------------------------------------------
  const spotStages = [1, 2, 4, 6, 8, 10];
  for (const lang of ['ru', 'en']) {
    for (const mobile of [false, true]) {
      const vp = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };
      const tag = `${lang}-${mobile ? '390x844' : '1280x800'}`;
      const { ctx, page } = await createGamePage(browser, vp, {
        hasTouch: mobile,
        isMobile: mobile,
        reducedMotion: 'reduce',
      });
      attachErrorGuards(page, tag);
      await page.addInitScript(() => localStorage.setItem('skill_grill_tour_seen_v1', '1'));
      try {
        for (const stageNum of spotStages) {
          await page.goto(`${BASE_URL}/?level=${stageNum}&seed=1000&lang=${lang}&fast=1`, { waitUntil: 'networkidle' });
          await page.waitForFunction((n) => window.__GA_READY__ === true && window.__GA__.state().mission.num === n, stageNum);

          const snap = await page.evaluate((n) => {
            const news = document.getElementById('news');
            const sit = news?.querySelector('.news-summary-row.is-situation')?.textContent?.trim() || '';
            const goal = news?.querySelector('.news-summary-row.is-goal')?.textContent?.trim() || '';
            const missionText = document.getElementById('mission-text')?.textContent?.trim() || '';
            const missionSpeaker = document.getElementById('mission-speaker')?.textContent?.trim() || '';
            const track = document.getElementById('shelf-track');
            const trackVisible = Boolean(track && !track.hidden && track.getBoundingClientRect().height > 0);
            const trackGoals = Boolean(track && track.classList.contains('is-stage-goals') && track.classList.contains('goals-rail'));
            const goalSteps = track ? [...track.querySelectorAll('.shelf-track-step')].map((el) => el.textContent.trim()) : [];
            const cards = [...document.querySelectorAll('#hand-cards .playing-card')];
            const cardEffects = cards.map((c) => {
              const fx = c.querySelector('.c-stage-effect');
              return {
                id: c.dataset.gaAction,
                text: fx?.textContent?.trim() || '',
                visible: Boolean(fx && fx.getBoundingClientRect().height > 0),
              };
            });
            const overflowX = document.documentElement.scrollWidth - window.innerWidth;
            const briefBtn = document.getElementById('mission-brief-btn');
            const sceneBtn = document.getElementById('mission-scene-btn');
            return {
              n,
              isSummary: Boolean(news?.classList.contains('is-stage-summary')),
              newsText: news?.innerText?.trim() || '',
              sit,
              goal,
              missionText,
              missionSpeaker,
              trackVisible,
              trackGoals,
              goalSteps,
              cardEffects,
              overflowX,
              briefHasCue: Boolean(briefBtn && !briefBtn.hidden && briefBtn.querySelector('.disc-cue')),
              sceneVisible: Boolean(sceneBtn && !sceneBtn.hidden),
              sceneHasCue: Boolean(sceneBtn && !sceneBtn.hidden && sceneBtn.querySelector('.disc-cue')),
            };
          }, stageNum);

          assert.equal(snap.isSummary, true, `${tag} Stage ${stageNum}: #news must render structured stage summary`);
          assert.equal(snap.briefHasCue, true, `${tag} Stage ${stageNum}: #mission-brief-btn must show ADR 0009 .disc-cue`);
          if (snap.sceneVisible) {
            assert.equal(snap.sceneHasCue, true, `${tag} Stage ${stageNum}: #mission-scene-btn must show ADR 0009 .disc-cue`);
          }
          assert.ok(snap.sit.length > 0 && snap.goal.length > 0, `${tag} Stage ${stageNum}: summary must include situation and goal`);
          assert.equal(STUB_NEWS_RE.test(snap.newsText), false, `${tag} Stage ${stageNum}: #news must not show stub "${snap.newsText}"`);
          assert.ok(snap.missionText.length <= 110, `${tag} Stage ${stageNum}: #mission-text <= 110 (got ${snap.missionText.length})`);
          assert.ok(snap.overflowX <= 1, `${tag} Stage ${stageNum}: horizontal overflow ${snap.overflowX}px`);

          if (lang === 'en') {
            assert.equal(CYRILLIC_RE.test(`${snap.newsText} ${snap.missionText}`), false, `${tag} Stage ${stageNum}: Cyrillic leak in EN header`);
          }
          if (stageNum === 1) {
            assert.match(snap.missionSpeaker, /Лена|Lena/i, `${tag} Stage 1: speaker must be Lena`);
            assert.doesNotMatch(snap.missionText, /Бот|Bot|Денис|Denis/, `${tag} Stage 1: Lena brief must not mention Bot/Denis`);
          }
          if (stageNum >= 4) {
            assert.equal(SLASH_CMD_RE.test(snap.newsText), false, `${tag} Stage ${stageNum}: Act 2-3 #news summary must not spoil /commands`);
          }

          if (stageNum >= 2 && stageNum <= 9) {
            assert.equal(snap.trackVisible && snap.trackGoals, true, `${tag} Stage ${stageNum}: inline Stage Goals rail must be visible`);
            assert.ok(snap.goalSteps.length >= 2, `${tag} Stage ${stageNum}: Stage Goals must show >= 2 steps`);
            if (stageNum >= 4) {
              for (const stepText of snap.goalSteps) {
                assert.equal(SLASH_CMD_RE.test(stepText), false, `${tag} Stage ${stageNum}: Act 2-3 goal step spoiled /command: ${stepText}`);
              }
            }
          }

          if (!mobile && stageNum >= 2) {
            assert.ok(snap.cardEffects.length >= 2, `${tag} Stage ${stageNum}: expected focused hand cards`);
            for (const ce of snap.cardEffects) {
              assert.equal(ce.visible && ce.text.length > 0, true, `${tag} Stage ${stageNum}: card ${ce.id} must show .c-stage-effect`);
              assert.equal(SLASH_CMD_RE.test(ce.text), false, `${tag} Stage ${stageNum}: card ${ce.id} effect spoiled /command: ${ce.text}`);
            }
          }

          // Stack block popover check on desktop (Stage 4 has multiple thematic noise + task blocks)
          if (!mobile && stageNum === 4) {
            await page.locator('#stack-blocks .stack-block').first().click();
            await page.waitForFunction(() => {
              const ci = document.getElementById('card-info');
              return ci && !ci.hidden && ci.classList.contains('is-floating') && ci.classList.contains('is-stack-popover');
            });
            const pop = await page.evaluate(() => {
              const ci = document.getElementById('card-info');
              const ciR = ci.getBoundingClientRect();
              const stR = document.getElementById('stack-space').getBoundingClientRect();
              const story = ci.querySelector('.ci-story')?.textContent?.trim() || '';
              const mech = ci.querySelector('.ci-mech')?.textContent?.trim() || '';
              return {
                ciLeft: ciR.left,
                ciRight: ciR.right,
                stRight: stR.right,
                story,
                mech,
                innerW: window.innerWidth,
              };
            });
            assert.ok(pop.ciLeft >= pop.stRight - 1, `${tag} Stage 4: stack popover must open right of stack (${pop.ciLeft} >= ${pop.stRight})`);
            assert.ok(pop.ciRight <= pop.innerW + 1, `${tag} Stage 4: stack popover must stay within viewport`);
            assert.ok(pop.story.length > 0, `${tag} Stage 4: stack popover must show narrative .ci-story`);
            assert.ok(pop.mech.length > 0, `${tag} Stage 4: stack popover must show mechanical .ci-mech below story`);
            if (lang === 'en') {
              assert.equal(CYRILLIC_RE.test(`${pop.story} ${pop.mech}`), false, `${tag} Stage 4: stack popover EN Cyrillic leak`);
            }
            assert.equal(SLASH_CMD_RE.test(pop.story), false, `${tag} Stage 4: Act 2 stack story must not spoil /commands`);
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => document.getElementById('card-info').hidden === true);
          }
        }
      } finally {
        await ctx.close();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Project Brief Dossier (#project-journal) across ALL 10 stages
  //    - Opens on all 10 stages (1..10) on desktop 1280x800 and phone 390x844
  //    - Both tabs (Stage Dossier & Ship Week Map) render cleanly
  //    - Live RU <-> EN switch in place with 0 Cyrillic in EN
  //    - Zero state mutation (turn, hoursLeft, contextK, _rng identical)
  // ---------------------------------------------------------------------------
  for (const mobile of [false, true]) {
    const vp = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };
    const tag = `dossier-${mobile ? '390x844' : '1280x800'}`;
    const { ctx, page } = await createGamePage(browser, vp, {
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: 'reduce',
    });
    attachErrorGuards(page, tag);
    await page.addInitScript(() => localStorage.setItem('skill_grill_tour_seen_v1', '1'));
    try {
      const stagesToCheck = mobile ? [1, 2, 4, 6, 8, 10] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      for (const stageNum of stagesToCheck) {
        await page.goto(`${BASE_URL}/?level=${stageNum}&seed=1000&lang=ru&fast=1`, { waitUntil: 'networkidle' });
        await page.waitForFunction((n) => window.__GA_READY__ === true && window.__GA__.state().mission.num === n, stageNum);

        const before = await page.evaluate(() => {
          const s = window.__GA__.state();
          return { turn: s.turn, hoursLeft: s.hoursLeft, contextK: s.contextK, rng: s._rng };
        });

        const press = (sel) => (mobile ? page.locator(sel).tap() : page.locator(sel).click());
        await press('#mission-brief-btn');
        await page.waitForSelector('#project-journal[open][data-mode="dossier"]');

        const tab1 = await page.evaluate(() => {
          const dlg = document.getElementById('project-journal');
          const body = document.getElementById('project-body');
          return {
            castCount: body.querySelectorAll('.cast-card').length,
            clueCount: body.querySelectorAll('.clue-card').length,
            hasXray: Boolean(body.querySelector('.stack-xray')),
            overflowX: dlg.scrollWidth - dlg.clientWidth,
            text: body.innerText.trim(),
          };
        });
        assert.ok(tab1.castCount >= 2, `${tag} Stage ${stageNum}: Dossier Tab 1 must render >= 2 cast cards`);
        assert.ok(tab1.clueCount >= 1, `${tag} Stage ${stageNum}: Dossier Tab 1 must render >= 1 clue`);
        assert.equal(tab1.hasXray, true, `${tag} Stage ${stageNum}: Dossier Tab 1 must render Stack X-ray`);
        assert.ok(tab1.overflowX <= 1, `${tag} Stage ${stageNum}: Dossier Tab 1 horizontal overflow ${tab1.overflowX}px`);

        // Switch to Tab 2 (Week Map 1-10)
        await press('#project-tab-week');
        const tab2 = await page.evaluate((curStage) => {
          const dlg = document.getElementById('project-journal');
          const body = document.getElementById('project-body');
          const curCard = body.querySelector(`.week-node.is-current[data-stage="${curStage}"]`);
          return {
            selected: document.getElementById('project-tab-week').getAttribute('aria-selected'),
            cards: body.querySelectorAll('.week-node').length,
            currentCards: body.querySelectorAll('.week-node.is-current').length,
            curHasSceneBtn: Boolean(curCard?.querySelector('[data-dossier-replay-scene]')),
            overflowX: dlg.scrollWidth - dlg.clientWidth,
          };
        }, stageNum);
        assert.equal(tab2.selected, 'true', `${tag} Stage ${stageNum}: Week Map tab must become active`);
        assert.equal(tab2.cards, 10, `${tag} Stage ${stageNum}: Week Map must render all 10 stage slots`);
        assert.equal(tab2.currentCards, 1, `${tag} Stage ${stageNum}: Week Map must mark exactly 1 current stage`);
        if (stageNum === 1 || stageNum === 4 || stageNum === 7) {
          assert.equal(tab2.curHasSceneBtn, false, `${tag} Stage ${stageNum}: comic stage without scenes must not render broken Tab 2 scene button`);
        }
        assert.ok(tab2.overflowX <= 1, `${tag} Stage ${stageNum}: Dossier Tab 2 horizontal overflow ${tab2.overflowX}px`);

        // Live RU -> EN switch inside open Dossier (test on Stages 1, 6, 10)
        if (stageNum === 1 || stageNum === 6 || stageNum === 10) {
          await toggleEnRu(page, '#project-locale-btn');
          await page.waitForFunction(() => document.documentElement.lang === 'en');
          const enDossierText = await page.evaluate(() => document.getElementById('project-journal').innerText);
          assert.equal(CYRILLIC_RE.test(enDossierText), false, `${tag} Stage ${stageNum}: live RU->EN inside Dossier leaked Cyrillic: ${enDossierText.slice(0, 200)}`);
          await press('#project-tab-dossier');
          const enTab1Text = await page.evaluate(() => document.getElementById('project-body').innerText);
          assert.equal(CYRILLIC_RE.test(enTab1Text), false, `${tag} Stage ${stageNum}: live EN Dossier Tab 1 leaked Cyrillic`);
          await toggleEnRu(page, '#project-locale-btn');
          await page.waitForFunction(() => document.documentElement.lang === 'ru');
        }

        await press('#project-close');
        await page.waitForFunction(() => !document.getElementById('project-journal').open);

        const after = await page.evaluate(() => {
          const s = window.__GA__.state();
          return { turn: s.turn, hoursLeft: s.hoursLeft, contextK: s.contextK, rng: s._rng };
        });
        assert.deepEqual(after, before, `${tag} Stage ${stageNum}: opening/inspecting Dossier must not mutate turn/hours/contextK/rng`);
      }
    } finally {
      await ctx.close();
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Office Scenes: Stage 2 (hooks-mail) & Stage 8 (churn-intro + bot-back payoff)
  //    - Fresh non-fast entry auto-opens; closes via Space / Esc / click; live RU/EN
  //    - Auto-skips on repeat visit (skill-grill-replay-v1) & with ?fast=1
  // ---------------------------------------------------------------------------
  for (const lang of ['ru', 'en']) {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, { reducedMotion: 'reduce' });
    attachErrorGuards(page, `scenes-${lang}`);
    await page.addInitScript(() => localStorage.setItem('skill_grill_tour_seen_v1', '1'));
    try {
      await page.goto(`${BASE_URL}/?mode=campaign&lang=${lang}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      if (await page.locator('#comic-skip').isVisible()) await page.click('#comic-skip');

      const jumpViaLevels = async (stageNum) => {
        await page.click('#stage-badge');
        await page.waitForSelector('#levels-modal:not([hidden])');
        await page.click(`#levels-grid .lvl-card:has(.lvl-num:text-is("${stageNum}"))`);
        if (await page.isVisible('#confirm-modal:not([hidden])')) {
          await page.click('#confirm-yes');
        }
        await page.waitForFunction((n) => window.__GA__.state().mission.num === n, stageNum);
      };

      // Stage 2 fresh entry opens hooks-mail opener; closes via Space
      await jumpViaLevels(2);
      await page.waitForSelector('#scene-modal:not([hidden])');
      const s2Scene = await page.evaluate(() => ({
        text: document.getElementById('scene-modal').innerText,
        lines: document.querySelectorAll('#scene-body .dialogue-line').length,
      }));
      assert.ok(s2Scene.lines >= 2, `Stage 2 (${lang}): hooks-mail scene must show >= 2 lines`);
      assert.match(s2Scene.text, /HOOKS-201|14/, `Stage 2 (${lang}): hooks-mail scene must cover Stage 2 hook/inbox context`);
      if (lang === 'en') {
        assert.equal(CYRILLIC_RE.test(s2Scene.text), false, 'Stage 2 EN scene leaked Cyrillic');
      }
      await page.keyboard.press('Space');
      await page.waitForFunction(() => document.getElementById('scene-modal').hidden === true);

      // Re-entering Stage 2 -> skill-grill-replay-v1 auto-skips already-seen scene
      await jumpViaLevels(2);
      await page.waitForTimeout(80);
      assert.equal(await page.isVisible('#scene-modal'), false, `Stage 2 (${lang}): repeat entry must auto-skip seen scene`);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('skill-grill-replay-v1') || '{}')['scene/hooks-mail']), true);

      // Stage 8 fresh entry opens churn-intro with Denis's password setup; live RU<->EN; closes via Escape
      await jumpViaLevels(8);
      await page.waitForSelector('#scene-modal:not([hidden])');
      const s8Scene = await page.evaluate(() => document.getElementById('scene-modal').innerText);
      assert.match(s8Scene, /парол|password/i, `Stage 8 (${lang}): churn-intro must include Denis's password setup`);
      assert.equal(SLASH_CMD_RE.test(s8Scene), false, `Stage 8 (${lang}): Act 3 opener scene must not spoil /commands`);
      await toggleEnRu(page, '#scene-locale-btn');
      await page.waitForFunction((target) => document.documentElement.lang === target, lang === 'ru' ? 'en' : 'ru');
      const s8Switched = await page.evaluate(() => document.getElementById('scene-modal').innerText);
      if (lang === 'ru') {
        assert.equal(CYRILLIC_RE.test(s8Switched), false, 'Stage 8 scene live RU->EN leaked Cyrillic');
      }
      await toggleEnRu(page, '#scene-locale-btn');
      await page.waitForFunction((target) => document.documentElement.lang === target, lang);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('scene-modal').hidden === true);

      // Play /wizard on Stage 8 -> bot-back payoff Office Scene auto-opens with bot-back visual; closes on click
      await page.evaluate(() => {
        if (!window.__GA__.step('clear')) throw new Error('clear rejected on Stage 8');
      });
      await page.locator('.playing-card[data-ga-action="wizard"]').click();
      await page.waitForSelector('#workshop[open]');
      await page.locator('#wizard-demo').click();
      await page.locator('#workshop-submit').click();
      await page.waitForSelector('#scene-modal:not([hidden])');
      const botBack = await page.evaluate(() => ({
        hasVisual: Boolean(document.querySelector('#scene-body [data-scene-visual="bot-back"]')),
        text: document.getElementById('scene-modal').innerText,
      }));
      assert.equal(botBack.hasVisual, true, `Stage 8 (${lang}): bot-back payoff scene must render back-of-head visual`);
      assert.match(botBack.text, /парол|отвернись|password|turn around/i, `Stage 8 (${lang}): bot-back payoff punchline missing`);
      await page.locator('#scene-ok-btn').click();
      await page.waitForFunction(() => document.getElementById('scene-modal').hidden === true);
    } finally {
      await ctx.close();
    }

    // Fresh context with ?fast=1 auto-skips Stage 2 & Stage 8 opener scenes even via Levels modal
    const fastCtx = await createGamePage(browser, { width: 390, height: 844 }, {
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
    });
    attachErrorGuards(fastCtx.page, `fast-${lang}`);
    await fastCtx.page.addInitScript(() => localStorage.setItem('skill_grill_tour_seen_v1', '1'));
    try {
      await fastCtx.page.goto(`${BASE_URL}/?mode=campaign&lang=${lang}&fast=1`, { waitUntil: 'networkidle' });
      await fastCtx.page.waitForFunction(() => window.__GA_READY__ === true);
      for (const stageNum of [2, 8]) {
        await fastCtx.page.locator('#stage-badge').tap();
        await fastCtx.page.waitForSelector('#levels-modal:not([hidden])');
        await fastCtx.page.locator(`#levels-grid .lvl-card:has(.lvl-num:text-is("${stageNum}"))`).tap();
        if (await fastCtx.page.isVisible('#confirm-modal:not([hidden])')) {
          await fastCtx.page.locator('#confirm-yes').tap();
        }
        await fastCtx.page.waitForFunction((n) => window.__GA__.state().mission.num === n, stageNum);
        await fastCtx.page.waitForTimeout(80);
        assert.equal(await fastCtx.page.isVisible('#scene-modal'), false, `Stage ${stageNum} (${lang}): ?fast=1 must auto-skip opener scene`);
      }
    } finally {
      await fastCtx.ctx.close();
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Legacy st.practiceMode save is safely ignored without crashing
  // ---------------------------------------------------------------------------
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, { reducedMotion: 'reduce' });
    attachErrorGuards(page, 'legacy-practice-save');
    await page.addInitScript(() => {
      localStorage.setItem('skill_grill_tour_seen_v1', '1');
      localStorage.setItem('skill-grill-campaign-v3', JSON.stringify({
        version: 5,
        savedAt: Date.now(),
        state: {
          seed: 999,
          stage: 4,
          totalStages: 10,
          stagesCleared: 4,
          hoursLeft: 6,
          hoursLimit: 8,
          repoHealth: 100,
          maxRepoHealth: 100,
          contextK: 40,
          score: 0,
          turn: 3,
          practiceMode: true,
          mission: { num: 5, act: 2, difficulty: 3 },
          stack: [],
          shelf: { retroChips: [] },
          trail: {},
          future: [],
        },
      }));
    });
    try {
      await page.goto(`${BASE_URL}/?lang=ru&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true);
      const st = await page.evaluate(() => ({
        stageNum: window.__GA__.state().mission.num,
        practiceMode: Boolean(window.__GA__.state().practiceMode),
        turn: window.__GA__.state().turn,
      }));
      assert.equal(st.stageNum, 1, 'legacy practiceMode save must be ignored and fall back to fresh Stage 1');
      assert.equal(st.practiceMode, false);
      assert.equal(st.turn, 0);
    } finally {
      await ctx.close();
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Post-review regressions:
  //    (a) Dossier Stack X-ray does not mark clarified jargon as Jargon
  //    (b) ?level=1 deep link keeps initial load non-blocking, then auto-opens Stage 2 Office Scene after #debrief-close
  // ---------------------------------------------------------------------------
  {
    const { ctx, page } = await createGamePage(browser, { width: 1280, height: 800 }, { reducedMotion: 'reduce' });
    attachErrorGuards(page, 'post-review-regressions');
    await page.addInitScript(() => localStorage.setItem('skill_grill_tour_seen_v1', '1'));
    try {
      // (a) Stage 5 clarified jargon check in Dossier Stack X-ray
      await page.goto(`${BASE_URL}/?level=5&seed=1000&lang=ru&fast=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true && window.__GA__.state().mission.num === 5);
      await page.evaluate(() => {
        if (!window.__GA__.step('wait-what')) throw new Error('wait-what failed on Stage 5');
      });
      await page.click('#mission-brief-btn');
      await page.waitForSelector('#project-journal[open][data-mode="dossier"]');
      const xrayAfterClarify = await page.evaluate(() => ({
        jargonSegs: document.querySelectorAll('#project-body .xray-seg.kind-jargon').length,
        xrayText: document.querySelector('#project-body .stack-xray')?.innerText || '',
      }));
      assert.equal(xrayAfterClarify.jargonSegs, 0, 'Clarified jargon must not render as kind-jargon in Dossier Stack X-ray');
      assert.doesNotMatch(xrayAfterClarify.xrayText, /Жаргон|Jargon/i, 'Clarified jargon must not show Jargon label in Dossier X-ray');
      await page.click('#project-close');

      // (b) ?level=1 (non-fast) advances cleanly into Stage 2 and auto-opens hooks-mail opener Office Scene
      await page.evaluate(() => localStorage.removeItem('skill-grill-replay-v1'));
      await page.goto(`${BASE_URL}/?level=1&seed=1000&lang=ru`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__GA_READY__ === true && window.__GA__.state().mission.num === 1);
      assert.equal(await page.isVisible('#scene-modal'), false, 'Initial ?level=1 load must stay non-blocking');
      await page.evaluate(() => {
        for (const act of ['setup', 'grill', 'to-spec', 'to-tickets', 'clear', 'implement', 'clear']) {
          if (!window.__GA__.step(act)) throw new Error(`Stage 1 setup failed: ${act}`);
        }
      });
      await page.click('#hand-cards [data-ga-action="implement"]');
      if (await page.isVisible('#review-choice-modal:not([hidden])')) {
        await page.click('#review-choice-actions [data-ga-action="review_fix"]');
      }
      await page.waitForSelector('#debrief-modal.is-stage-result:not([hidden])');
      await page.click('#debrief-close');
      await page.waitForSelector('#scene-modal[data-scene-id="hooks-mail"]:not([hidden])');
      await page.click('#scene-ok-btn');
      await page.waitForSelector('#scene-modal', { state: 'hidden' });
    } finally {
      await ctx.close();
    }
  }

  assert.deepEqual(pageErrors, [], `stage-clarity pageerrors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `stage-clarity console errors: ${consoleErrors.join('; ')}`);
  console.log('✓ stage-clarity (RU/EN, 1280x800 & 390x844, reducedMotion, Stages 1-10 Dossier + live RU/EN + 0 mutation, Stack popover left>=stack.right, Stage 2 & 8 Scenes + bot-back + replay/?fast=1 skip, legacy practiceMode save guard, 0 errors)');
}
