import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createGuideCopy } from '../../public/play/guide.js';
import { formatRub } from '../../public/play/i18n/plural.js';
import { MotionVfxEngine } from '../../public/play/motion-vfx.js';
import { GAME_RULES, buildReleasePassData } from '../../public/play/rules.js';
import { SoundEngine, AUDIO_MIX_STORAGE_KEY } from '../../public/play/sound.js';

function relativeLuminance(hex) {
  const clean = hex.replace('#', '');
  const [r, g, b] = clean.match(/../g).map((part) => {
    const c = parseInt(part, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function makeMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
}

function createSpyAudioContext() {
  let constructed = 0;
  class SpyAudioContext {
    constructor() {
      constructed += 1;
      this.state = 'running';
      this.sampleRate = 44100;
      this.currentTime = 0;
      this.destination = {};
    }
    createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
          cancelScheduledValues() {},
          cancelAndHoldAtTime() {},
        },
        connect() {},
        disconnect() {},
      };
    }
    createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: {
          value: 1000,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
          cancelScheduledValues() {},
          cancelAndHoldAtTime() {},
        },
        Q: { value: 1 },
        connect() {},
        disconnect() {},
      };
    }
    createDynamicsCompressor() {
      return {
        threshold: { value: -12 },
        knee: { value: 12 },
        ratio: { value: 4 },
        attack: { value: 0.005 },
        release: { value: 0.1 },
        connect() {},
        disconnect() {},
      };
    }
    createDelay() {
      return {
        delayTime: {
          value: 0.2,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          cancelScheduledValues() {},
          cancelAndHoldAtTime() {},
        },
        connect() {},
        disconnect() {},
      };
    }
    createBuffer(ch, len) {
      return { duration: len / 44100, length: len, getChannelData: () => new Float32Array(len) };
    }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }
  return { Ctor: SpyAudioContext, getConstructed: () => constructed };
}

test('Task 0009: formatRub formats currency per locale and guide/workshop have no hardcoded Russian rubles for EN/ZH', () => {
  assert.equal(formatRub('en', 1000), '₽1,000');
  assert.equal(formatRub('zh', 1000), '₽1,000');
  assert.equal(formatRub('en', 100000), '₽100,000');
  assert.equal(formatRub('zh', 800), '₽800');
  assert.equal(formatRub('ru', 1000), '1\u00A0000\u00A0₽');
  assert.equal(formatRub('ru', 800), '800\u00A0₽');
  assert.equal(formatRub('en', -200), '−₽200');

  const workshopSrc = readFileSync(path.resolve('public/play/workshop-ui.js'), 'utf8');
  assert.equal(workshopSrc.includes("'1 000\u00A0₽'"), false, 'workshop-ui.js must use formatRub instead of hardcoded 1 000 ₽');
  assert.equal(workshopSrc.includes("'700\u00A0₽ → 800\u00A0₽'"), false, 'workshop-ui.js must use formatRub for 700 → 800');
  assert.equal(workshopSrc.includes("o.amount+' ₽'"), false, 'workshop-ui.js must use formatRub for refund amount');
  assert.equal(workshopSrc.includes("+' 000'"), false, 'workshop-ui.js pitchCalc must use formatNumber instead of space-separated 000');

  const enPack = JSON.parse(readFileSync(path.resolve('public/play/i18n/en.json'), 'utf8'));
  const zhPack = JSON.parse(readFileSync(path.resolve('public/play/i18n/zh.json'), 'utf8'));
  const ruPack = JSON.parse(readFileSync(path.resolve('public/play/i18n/ru.json'), 'utf8'));
  assert.ok(zhPack.dilemmaBannerText.includes('：') && !zhPack.dilemmaBannerText.includes(':'), 'ZH dilemmaBannerText must use full-width colon');
  assert.ok(enPack.demoPilotPay.includes('₽800'), 'EN demoPilotPay must format ₽800 cleanly');
  assert.ok(zhPack.demoPilotPay.includes('₽800'), 'ZH demoPilotPay must format ₽800 cleanly');

  const dummyCards = [{ id: 'grill', cmd: '/grill-with-docs', promptExample: 'test' }];
  const esc = (s) => String(s);
  const enBook = createGuideCopy((k) => enPack[k] || k, esc, 'en');
  const zhBook = createGuideCopy((k) => zhPack[k] || k, esc, 'zh');
  const ruBook = createGuideCopy((k) => ruPack[k] || k, esc, 'ru');
  const enComic = enBook.comic('coupon', dummyCards);
  const zhComic = zhBook.comic('coupon', dummyCards);
  const ruComic = ruBook.comic('coupon', dummyCards);
  assert.ok(enComic.includes('₽1,000') && !enComic.includes('1 000'), `EN coupon comic must use formatRub: ${enComic}`);
  assert.ok(zhComic.includes('₽1,000') && !zhComic.includes('1 000'), `ZH coupon comic must use formatRub: ${zhComic}`);
  assert.ok(ruComic.includes('1\u00A0000\u00A0₽'), `RU coupon comic must use formatRub: ${ruComic}`);
});

test('Task 0009: SoundEngine never creates AudioContext when masterMuted=true or on Tab key; zeroed sliders report muted', () => {
  const listeners = new Map();
  const doc = {
    hidden: false,
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      listeners.get(ev)?.delete(fn);
    },
  };
  const spy = createSpyAudioContext();
  const mutedStore = makeMemoryStorage({
    [AUDIO_MIX_STORAGE_KEY]: JSON.stringify({ masterMuted: true, musicVolume: 1, sfxVolume: 1 }),
  });
  const eng = new SoundEngine({ audioContextCtor: spy.Ctor, storage: mutedStore, doc });
  eng.bindUnlock(doc);

  assert.equal(eng.isEffectivelyMuted(), true);
  // First trusted click, pointerdown, Tab, and direct unlock() must NOT create AudioContext when masterMuted: true
  for (const evType of ['pointerdown', 'click', 'keydown']) {
    for (const fn of listeners.get(evType) || []) {
      fn({ type: evType, key: evType === 'keydown' ? 'Tab' : undefined, isTrusted: true });
    }
  }
  eng.unlock();
  assert.equal(spy.getConstructed(), 0, 'masterMuted: true must never instantiate AudioContext');
  eng.destroy();

  // Unmuted engine: Tab key must NOT instantiate AudioContext, while trusted click does
  const spy2 = createSpyAudioContext();
  const listeners2 = new Map();
  const doc2 = {
    hidden: false,
    addEventListener(ev, fn) {
      if (!listeners2.has(ev)) listeners2.set(ev, new Set());
      listeners2.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      listeners2.get(ev)?.delete(fn);
    },
  };
  const eng2 = new SoundEngine({ audioContextCtor: spy2.Ctor, storage: makeMemoryStorage(), doc: doc2 });
  eng2.bindUnlock(doc2);
  for (const fn of listeners2.get('keydown') || []) fn({ type: 'keydown', key: 'Tab', isTrusted: true });
  assert.equal(spy2.getConstructed(), 0, 'First Tab keydown must never instantiate AudioContext');

  // Zeroing both volume sliders reflects muted state in isEffectivelyMuted()
  eng2.setMusicVolume(0);
  eng2.setSfxVolume(0);
  assert.equal(eng2.isEffectivelyMuted(), true, 'Zeroed music & SFX sliders must report muted');
  for (const fn of listeners2.get('pointerdown') || []) fn({ type: 'pointerdown', isTrusted: true });
  assert.equal(spy2.getConstructed(), 0, 'Zeroed sliders (effectively muted) must not create AudioContext');

  // Restoring volume via toggleMasterMute makes engine audible again
  eng2.toggleMasterMute();
  assert.equal(eng2.isEffectivelyMuted(), false);
  assert.ok(eng2.musicVolume > 0 && eng2.sfxVolume > 0);
  for (const fn of listeners2.get('pointerdown') || []) fn({ type: 'pointerdown', isTrusted: true });
  assert.equal(spy2.getConstructed(), 1, 'Trusted pointerdown while unmuted must create AudioContext');
  eng2.destroy();
});

test('Task 0009: Daily/Run/Boss Release Pass PNG header colors meet WCAG 2.2 AA contrast >= 4.5:1 against #ffe174', () => {
  const rand = () => 0.5;
  const dailyState = GAME_RULES.makeDailyState('2026-12-26', { rand });
  const runState = GAME_RULES.makeRunState(42, { rand });
  const bossState = GAME_RULES.makeBossState(11, { rand });

  for (const [label, st] of [['daily', dailyState], ['run', runState], ['boss', bossState]]) {
    const pass = buildReleasePassData(st, 'en');
    const ratio = contrastRatio('#ffe174', pass.headerColor);
    assert.ok(ratio >= 4.5, `${label} Release Pass header #ffe174 on ${pass.headerColor} contrast ${ratio.toFixed(2)}:1 < 4.5:1`);
  }
});

test('Task 0009: MotionVfxEngine never renders raw truncated choose_nod token on canvas', () => {
  const drawnTexts = [];
  const fakeCtx = {
    setTransform() {},
    clearRect() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    fillRect() {},
    fillText(txt) { drawnTexts.push(String(txt)); },
  };
  const fakeCanvas = {
    hidden: true,
    width: 800,
    height: 600,
    style: {},
    getContext: () => fakeCtx,
  };
  const vfx = new MotionVfxEngine(fakeCanvas, { isReduced: () => false });
  vfx.spawnArcProjectile({ x: 50, y: 50 }, { x: 250, y: 200 }, { label: 'choose_node_0', durationMs: 300 });
  vfx._tick(16);
  vfx._tick(100);
  vfx.clearAll();
  assert.equal(drawnTexts.some((t) => /choose_nod/i.test(t)), false, `Canvas must never draw raw choose_nod, got: ${JSON.stringify(drawnTexts)}`);
});

test('Task 0009: index.html consolidates aria-live to <= 2 non-nested regions and fixes #mission-scale-pill / #route-choice', () => {
  const html = readFileSync(path.resolve('public/play/index.html'), 'utf8');
  const css = ['layout.css', 'cards-board.css', 'modals.css', 'boss.css', 'workshops.css', 'roguelite.css']
    .map((f) => readFileSync(path.resolve('public/play', f), 'utf8'))
    .join('\n');

  const liveMatches = html.match(/aria-live\s*=/g) || [];
  assert.ok(liveMatches.length >= 1 && liveMatches.length <= 2, `Expected 1-2 aria-live regions in index.html, got ${liveMatches.length}`);
  assert.equal(/id="jit-cue-banner"[^>]*aria-live/.test(html), false, '#jit-cue-banner must not be a nested aria-live region');
  assert.equal(/id="mission-callout"[^>]*aria-live/.test(html), false, '#mission-callout must not carry aria-live');
  assert.ok(/id="sr-live-region"[^>]*aria-live="polite"/.test(html), '#sr-live-region must exist with aria-live="polite"');

  const scaleTag = html.match(/<button[^>]*id="mission-scale-pill"[^>]*>/i)?.[0] || '';
  assert.ok(scaleTag, '#mission-scale-pill must exist');
  assert.equal(scaleTag.includes('aria-controls="card-info"'), false, '#mission-scale-pill must not hardcode bogus aria-controls="card-info"');

  assert.equal(/#route-choice:focus\s*\{\s*outline:\s*none;\s*\}/.test(css), false, '#route-choice:focus must not strip outline unconditionally');
  assert.ok(css.includes('#route-choice:focus-visible'), '#route-choice must define visible :focus-visible outline');
});
