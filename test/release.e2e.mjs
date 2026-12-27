import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE_URL, createGamePage, toggleEnRu } from './e2e-helper.mjs';

const { trace } = JSON.parse(readFileSync(new URL('./fixtures/path.json', import.meta.url), 'utf8'));
const { version: PKG_VERSION } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const meeting=trace.indexOf('begin-demo');

async function play(page, ids) {
  await page.evaluate(actions => {
    for (const id of actions) if (!window.__GA__.step(id)) throw Error('Illegal action ' + id);
  }, ids);
}

async function visibleHand(page) {
  const boxes = await page.locator('#hand-cards .playing-card :is(.c-ru,.c-cost):visible').evaluateAll(nodes =>
    nodes.map(node => {
      const r = node.getBoundingClientRect();
      return { text: node.textContent, visible: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0
        && r.right <= innerWidth && node.closest('button').contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
    }));
  assert.ok(boxes.length >= 6 && boxes.every(b => b.visible), JSON.stringify(boxes));
}

async function contrast(page) {
  const ratios = await page.evaluate(() => {
    const lum = rgb => rgb.match(/\d+/g).slice(0, 3).map(Number).reduce((sum, n, i) => {
      const c = n / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
    return ['#stack-tokens', '#mcd-idle'].map(selector => {
      let node = document.querySelector(selector);
      const fg = lum(getComputedStyle(node).color);
      while (getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)') node = node.parentElement;
      const bg = lum(getComputedStyle(node).backgroundColor);
      return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    });
  });
  assert.ok(ratios.every(n => n >= 4.5), 'contrast ' + ratios);
}

// Stage 2 after triage has a long /clear explanation and a separate loss warning.
async function checkClearHelp(page, touch) {
  const card = page.locator('#hand-cards [data-ga-action="clear"]');
  if (touch) {
    await card.tap();
    await page.tap('#mobile-confirm-info');
  } else {
    await card.hover();
  }
  await page.waitForSelector('#card-info .ci-loss');
  const sizes = await page.locator('#card-info').evaluate(panel => {
    const font = selector => parseFloat(getComputedStyle(panel.querySelector(selector)).fontSize);
    const r = panel.getBoundingClientRect();
    return {
      body: font('.ci-when'), warning: font('.ci-loss'), forecast: font('.ci-forecast'),
      visible: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
      fits: panel.scrollWidth <= panel.clientWidth + 1,
      scrollable: panel.scrollHeight > panel.clientHeight + 1,
    };
  });
  assert.ok(sizes.visible && sizes.fits && sizes.body >= 16 && sizes.warning >= 16 && sizes.forecast >= 14,
    JSON.stringify(sizes));
  if (touch) {
    const dock = await page.locator('#mobile-confirm-dock').boundingBox();
    const info = await page.locator('#card-info').boundingBox();
    assert.ok(info.y + info.height <= dock.y, 'help covers the confirmation buttons');
    await page.tap('#card-info .ci-close-btn');
    await page.tap('#mobile-confirm-cancel');
  } else {
    assert.ok(!sizes.scrollable, 'hover warnings must be visible without scrolling');
    await card.click({ trial: true });
    await page.mouse.move(0, 0);
  }
}

async function checkIllustrations(page, selector, count) {
  const images = page.locator(selector);
  assert.equal(await images.count(), count);
  await images.evaluateAll(nodes => Promise.all(nodes.map(img => img.decode())));
  assert.ok(await images.evaluateAll(nodes => nodes.every(img => img.naturalWidth && img.alt === ''
    && img.parentNode.scrollWidth <= img.parentNode.clientWidth + 1)), selector);
}

// Seed 1000, stage 2. File previews must not consume a turn or mark unfinished work as done.
async function checkRepoFiles(page, touch) {
  const toggle = page.locator('#mobile-shelf-toggle');
  if (touch) {
    assert.match(await toggle.innerText(), /0\/2/);
    assert.doesNotMatch(await toggle.getAttribute('aria-label'), /TICKETS ✓/);
    await toggle.tap();
  }
  const files = page.locator('#shelf-items .shelf-card');
  assert.deepEqual(await files.locator('.shelf-sticker img').evaluateAll(async images =>
    Promise.all(images.map(async img => {
      await img.decode();
      return img.src.split('/').pop();
    }))), ['setup.webp', 'grill.webp', 'to-tickets.webp']);
  assert.ok(await files.evaluateAll(nodes => nodes.every(el => el.scrollWidth <= el.clientWidth + 1)));
  assert.equal(await files.locator('.shelf-progress i').count(), 2);
  assert.equal(await files.locator('.shelf-progress .is-filled').count(), 0);
  const tickets = page.locator('.shelf-card[data-shelf-id="tickets"]');
  if (touch) await tickets.tap();
  else await tickets.press('Enter');
  await page.waitForSelector('#card-info .ci-snippet');
  assert.equal(await page.getAttribute('#card-info .ci-file-art', 'src'), 'assets/cards/to-tickets.webp');
  await page.click('#card-info .ci-close-btn');
  if (touch) await toggle.tap();
  assert.equal(await page.evaluate(() => __GA__.state().turn), 9);
  await play(page, trace.slice(9, 10));
  assert.equal(await files.locator('.shelf-progress .is-filled').count(), 1);
  if (touch) assert.match(await toggle.innerText(), /1\/2/);
}

async function checkMemoryAndDrawer(page, notes, cards) {
  const turn = await page.evaluate(() => __GA__.state().turn);
  await page.click('#phase-tree-trigger');
  await checkIllustrations(page, '#card-info .illustrated-note img', notes);
  await page.click('#card-info .ci-close-btn');
  await page.click('#more-toggle-btn');
  await checkIllustrations(page, '#more-drawer .more-item-art', cards);
  assert.equal(await page.locator('#more-drawer .more-item-cost').count(), cards);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#more-drawer'), false);
  assert.equal(await page.evaluate(() => __GA__.state().turn), turn);
}

// Check every focused hand on the accepted route. Dedicated stage tests
// exercise the dialogs and controls via keyboard or touch.
async function campaignHands(browser,lang) {
  for (const [width,height] of [[390,844],[844,390],[1280,800]]) {
    const {ctx,page}=await createGamePage(browser,{width,height},{hasTouch:width<1000,reducedMotion:'reduce'});
    try {
      await page.goto(BASE_URL+'/?seed=1000&lang='+lang+'&fast=1',{waitUntil:'networkidle'});
      await page.waitForFunction(()=>__GA_READY__);
      const stages=await page.evaluate(actions=>{
        const checked=new Set();
        for (const id of actions) {
          const stage=__GA__.state().mission.num;
          for (const card of document.querySelectorAll('#hand-cards .playing-card')) {
            if (!card.getClientRects().length) continue;
            checked.add(stage);
            const b=card.getBoundingClientRect();
            const label=stage+' '+card.dataset.gaAction;
            if (b.top<0 || b.bottom>innerHeight+1 || b.left<0 || b.right>innerWidth+1) {
              throw Error(label+' outside viewport');
            }
            for (const field of card.querySelectorAll('.c-cost,.c-ru,.c-cmd')) {
              const box=field.getBoundingClientRect();
              if (!box.width) continue;
              if (box.bottom>b.bottom+1 || box.left<b.left-1 || box.right>b.right+1 ||
                (field.clientWidth && field.scrollWidth>field.clientWidth+1)) {
                throw Error(label+' clipped '+field.textContent);
              }
            }
          }
          if (!__GA__.step(id)) throw Error('Rejected '+id);
        }
        return [...checked];
      },trace);
      assert.equal(stages.length,10,lang+' '+width+'×'+height);
    } finally { await ctx.close(); }
  }
}

export async function releaseScreens(browser) {
  for (const lang of ['ru', 'en']) {
    await campaignHands(browser,lang);
    const { page, ctx } = await createGamePage(browser, { width: 360, height: 640 }, { isMobile: true, hasTouch: true });
    try {
      await page.goto(BASE_URL + '/?fast=1&seed=1000&lang=' + lang);
      await page.waitForFunction(() => window.__GA_READY__);
      await visibleHand(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await contrast(page);
      await page.tap('[data-ga-action="setup"]');
      for (const [width, height] of [[844, 390], [932, 430]]) {
        await page.setViewportSize({ width, height });
        await page.tap('#mobile-confirm-info');
        await page.waitForSelector('#card-info');
        assert.ok(await page.locator('#card-info').evaluate(node => {
          const r = node.getBoundingClientRect();
          return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
            && [r.left + 12, r.right - 12].every(x => node.contains(document.elementFromPoint(x, r.y + r.height / 2)));
        }), 'help must sit above both panels');
        await page.tap('#card-info .ci-close-btn');
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.tap('#mobile-confirm-play');
      assert.equal(await page.evaluate(() => __GA__.state().lastAction), 'setup');
      await play(page, trace.slice(1, 4));
      await contrast(page);
      await page.tap('[data-ga-action="clear"]');
      await page.tap('#mobile-confirm-cancel');
      await contrast(page);
      assert.equal(await page.evaluate(() => __GA__.state().turn), 4);
      await play(page, trace.slice(4, 9));
      await page.setViewportSize({ width: 360, height: 640 });
      await checkClearHelp(page, true);
      await page.setViewportSize({ width: 390, height: 844 });
      await checkRepoFiles(page, true);
      await play(page, trace.slice(10,meeting-4));
      await visibleHand(page);
      const brief = await page.textContent('#mission-text');
      await page.tap('#mission-details');
      await page.waitForSelector('#card-info');
      assert.ok(brief && (await page.innerText('#card-info')).includes(brief));
      await page.tap('#card-info .ci-close-btn');
      await visibleHand(page);
      await play(page, trace.slice(meeting-4));
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForSelector('#end-archetype');
      assert.equal(await page.isVisible('#end-codex-btn'), true, 'Ship Week end modal must show Skill Codex button');
      assert.equal(await page.isVisible('#end-same-seed-btn'), true, 'Ship Week end modal must show Replay same project button');
      await checkIllustrations(page, '#next-modes img', 3);
      await checkIllustrations(page, '#end-team-fates img', 4);
      const title = await page.locator('#end-archetype').boundingBox();
      const stamp = await page.locator('#end-rank-stamp').boundingBox();
      assert.ok(title.x + title.width <= stamp.x || title.y + title.height <= stamp.y, 'title overlaps stamp');
    } finally { await ctx.close(); }
    for (const [width, height] of [[1280, 800], [1366, 768]]) {
      const { ctx, page } = await createGamePage(browser, { width, height });
      try {
        await page.goto(BASE_URL + '/?fast=1&seed=1000&lang=' + lang);
        await page.waitForFunction(() => window.__GA_READY__);
        await page.focus('#skip-cards');
        await page.keyboard.press('Enter');
        assert.ok(await page.locator('#hand-cards .playing-card:focus-visible').count());
        await play(page, trace.slice(0, 9));
        await checkClearHelp(page, false);
        await checkMemoryAndDrawer(page, 2, 4);
        await checkRepoFiles(page, false);
        await play(page, trace.slice(10,meeting-7));
        // Source assignment is explained in Memory and absent from the drawer when there is no useful target.
        await checkMemoryAndDrawer(page, 5, 1);
        await visibleHand(page);
        await page.click('#mobile-shelf-toggle');
        await visibleHand(page);
        await page.click('#more-toggle-btn', { trial: true });
        await play(page, trace.slice(meeting-7,meeting-1));
        await visibleHand(page);
        assert.ok((await page.locator('#mission-title').boundingBox()).y > 0);
        await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: text => { window.copied = JSON.parse(text); } },
        }));
        await page.click('#pause');
        await page.click('#copy-diagnostics');
        const { version, ...details } = await page.evaluate(() => window.copied);
        assert.equal(version, PKG_VERSION);
        await page.evaluate(() => {
          navigator.clipboard.writeText = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
          document.execCommand = () => false;
        });
        await page.click('#copy-diagnostics');
        const fallback = await page.innerText('#diagnostic-result');
        assert.deepEqual(JSON.parse(fallback), { version, ...details });
        assert.deepEqual(details, { mode: 'campaign', seed: 1000, stage: 10, language: lang, viewport: [width, height] });
      } finally { await ctx.close(); }
    }
  }
}

export async function releaseHints(browser) {
  // Without a compulsory clear between tickets, a single hour still buys
  // a final ticket. Leave both CART tickets open. Ambiguity adds a known fix.
  for (const seed of [1, 400303]) {
    const { ctx, page } = await createGamePage(browser);
    const missing = [];
    page.on('response', response => { if (response.status() >= 400) missing.push(response.url()); });
    try {
      await page.goto(BASE_URL + '/?fast=1&lang=ru&seed=' + seed);
      await page.waitForFunction(() => window.__GA_READY__);
      await page.keyboard.press('p');
      await page.keyboard.press('p');
      assert.doesNotMatch(await page.innerText('#news'), /ранг/i);
      await play(page, trace.slice(0, trace.indexOf('glossary_precise')));
      await play(page, seed === 1
        ? ['glossary_precise', 'to-spec', 'to-tickets', 'wait', 'wait', 'wait', 'wait', 'clear']
        : ['glossary_vague', {id:'to-spec',target:'rule'}, 'to-tickets', 'wait', 'wait', 'wait', 'clear']);
      assert.equal(await page.evaluate(()=>__GA__.state().hoursLeft),seed === 1 ? 1 : 2);
      for (const key of ['p', 'p']) {
        await page.keyboard.press(key);
        assert.match(await page.textContent('#news-consequence'), /Повтори этап 4/);
        assert.equal(await page.locator('.hinted').count(), 0);
      }
      await toggleEnRu(page, '[data-ga-locale-switch]');
      await page.waitForFunction(() => document.documentElement.lang === 'en');
      assert.match(await page.textContent('#news-consequence'), /Retry stage 4/);
      await page.click('#pause');
      await page.click('#retry-deadline');
      assert.equal(await page.evaluate(() => __GA__.state().mission.num), 4);
      assert.equal(await page.evaluate(() => __GA__.state().hoursLeft), 13);
      assert.deepEqual(missing, []);
    } finally { await ctx.close(); }
  }
}

// Use the actual controls for the move under test. Direct kernel steps skip UI effects.
export async function releaseMotion(browser) {
  for (const mobile of [false, true]) {
    const { ctx, page } = await createGamePage(browser,
      mobile ? { width: 360, height: 640 } : { width: 1280, height: 800 },
      { isMobile: mobile, hasTouch: mobile });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const move = async id => {
      const card = page.locator('[data-ga-action="' + id + '"]:visible').first();
      if (mobile) {
        await card.tap();
        await page.tap('#mobile-confirm-play');
      } else await card.click();
    };
    const portrait = page.locator('#bot-portrait .portrait-motion');
    try {
      await page.goto(BASE_URL + '/?level=1&seed=1000&lang=' + (mobile ? 'en' : 'ru'));
      await page.waitForFunction(() => window.__GA_READY__);
      await page.waitForSelector('#mission-portrait [data-beat="pitch"]');
      await page.evaluate(() => document.fonts.ready);
      await move('setup');
      // Poll at frame cadence so locator backoff cannot miss a 380 ms stamp.
      await page.waitForFunction(selector => document.querySelector(selector)?.getBoundingClientRect().width > 0,
        mobile ? '#mobile-shelf-toggle.is-received' : '[data-shelf-id="docs-agents"].is-snapping');
      assert.equal(await portrait.getAttribute('data-beat'), 'focus');
      assert.equal(await portrait.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
      await move('grill');
      await page.waitForSelector('#news-cascade .fx-chain');
      assert.equal(await page.locator('.chain-count').textContent(), mobile ? 'Combo ×2' : 'Комбо ×2');
      await play(page, ['to-spec', 'to-tickets']);
      await move('clear');
      await page.waitForSelector('#flask-tube .fx-clear');
      await page.waitForSelector('#bot-portrait [data-beat="clear"]');
      assert.ok(await page.locator('#shelf-space.is-persisted-glow').count());
      await move('implement');
      await page.waitForSelector('#bot-portrait [data-beat="built"]');
      assert.equal(await portrait.count(), 1);
      assert.equal(await page.locator('.fx-clear').count(), 0);
      assert.equal(await page.locator('.is-persisted-glow').count(), 0);
      assert.equal(await page.locator('.shelf-progress .is-filled.is-new-ticket').count(), 1);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForFunction(() => document.documentElement.dataset.reduced === '1');
      assert.equal(await page.locator('.portrait-motion, .is-new-ticket, .is-reviewed').count(), 0);
      await move('clear');
      assert.equal(await page.locator('.portrait-motion, .is-persisted-glow, .comic-effect').count(), 0);
      assert.equal(await page.locator('.shelf-progress .is-filled').count(), 1);
      assert.equal(await page.evaluate(() => __GA__.state().contextK), 0);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto(BASE_URL + '/?mode=campaign&seed=1000&lang=' + (mobile ? 'en' : 'ru'));
      await page.waitForFunction(() => window.__GA_READY__);
      if (await page.isVisible('#comic-skip')) await page.click('#comic-skip');
      await play(page, trace.slice(0, 6));
      await move('clear');
      await page.waitForSelector('#bot-portrait [data-beat="forgot"]');
      await move('implement');
      await page.waitForSelector('#debrief-modal .finish-strip.clean');
      await page.waitForSelector('#debrief-modal [data-beat="perfect"]');
      assert.ok(await page.isEnabled('#debrief-close'));
      assert.equal(await page.locator('#debrief-modal .fx-confetti').count(), 1);
      await page.click('#debrief-close');
      assert.equal(await page.locator('.fx-confetti').count(), 0);
      await page.click('#pause');
      await page.click('#menu-trophies');
      await page.click('.sticker-book summary');
      assert.equal(await page.locator('.team-sticker:visible').count(), 4);
      if (!mobile) {
        await page.goto(BASE_URL + '/?level=6&lang=ru&seed=1000');
        await page.waitForSelector('#mission-portrait [data-beat="rush"]');
        // Deliberately repeat research until the stack crosses the actual threshold.
        await play(page, ['research', 'research', 'research']);
        const before = await page.evaluate(() => __GA__.state().turn);
        await page.locator('#hand-cards [data-ga-action="research"]').hover({ position: { x: 35, y: 48 } });
        await page.waitForSelector('#bot-portrait [data-beat="warning"]');
        assert.equal(await page.evaluate(() => __GA__.state().turn), before);
        assert.ok(await page.locator('[data-ga-action="research"]').first().evaluate(el => el.style.getPropertyValue('--yaw')));
        await move('research');
        await page.waitForSelector('#bot-portrait [data-beat="risk"]');
        await move('research');
        await page.waitForSelector('#bot-portrait [data-beat="tornado"]');
        await page.waitForSelector('#mission-portrait [data-beat="panic"]');
        await page.waitForSelector('#flask-tube .fx-vortex');
        await move('compact');
        await page.waitForSelector('#flask-tube .fx-compact');
        assert.equal(await page.locator('.fx-vortex').count(), 0);
        assert.equal(await page.locator('.is-new-ticket').count(), 0);
        await page.waitForFunction(() => !document.querySelector('.portrait-motion') && __GA_VFX__.rafId === null);
        await page.goto(BASE_URL + '/?mode=boss&lang=en&seed=55');
        await page.waitForFunction(() => window.__GA_READY__);
        if (await page.isVisible('#comic-skip')) await page.click('#comic-skip');
        if (await page.isVisible('#side-mode-bridge-go')) await page.click('#side-mode-bridge-go');
        await move('boss_guard');
        await page.waitForSelector('#boss-enemy-portrait .portrait-motion');
        await page.waitForSelector('#boss-player-portrait .portrait-motion');
        // The phase banner and arena accents must coexist on the transition frame.
        for (let i = 0; i < 6; i++) {
          const boss = await page.evaluate(() => __GA__.state().boss);
          if (boss.phase >= 2) break;
          await move(boss.currentAttack.counterId);
        }
        await page.waitForSelector('#boss-phase-banner');
        await page.waitForSelector('#boss-enemy-portrait .portrait-motion');
        assert.equal(await page.locator('#boss-enemy-portrait .portrait-motion').count(), 1);
      }
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }
  console.log('✓ release-motion (desktop, touch, rapid play, reduce, team reactions, boss arena)');
}
