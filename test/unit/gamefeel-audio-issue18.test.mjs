import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AUDIO_MIX_STORAGE_KEY,
  SoundEngine,
} from '../../public/play/sound.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function makeMockAudioContext() {
  let constructed = 0;
  let lastCtx = null;
  const makeParam = (initial = 0) => ({
    value: initial,
    setValueAtTime(v) { this.value = v; },
    linearRampToValueAtTime(v) { this.value = v; },
    exponentialRampToValueAtTime(v) { this.value = v; },
    cancelScheduledValues() {},
    cancelAndHoldAtTime() {},
  });
  class MockAudioContext {
    constructor() {
      constructed += 1;
      this.state = 'running';
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.destination = {};
      lastCtx = this;
    }
    createGain() {
      return { gain: makeParam(1), connect() {}, disconnect() {} };
    }
    createBiquadFilter() {
      return { type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1), connect() {}, disconnect() {} };
    }
    createDelay() {
      return { delayTime: makeParam(0.25), connect() {}, disconnect() {} };
    }
    createDynamicsCompressor() {
      return {
        threshold: makeParam(-12),
        knee: makeParam(12),
        ratio: makeParam(4),
        attack: makeParam(0.005),
        release: makeParam(0.15),
        connect() {},
        disconnect() {},
      };
    }
    createStereoPanner() {
      return { pan: makeParam(0), connect() {}, disconnect() {} };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: makeParam(440),
        connect() {},
        disconnect() {},
        start() {},
        stop() {},
      };
    }
    createBuffer(channels, length, rate) {
      const data = new Float32Array(length);
      return { numberOfChannels: channels, length, sampleRate: rate, getChannelData: () => data };
    }
    createBufferSource() {
      return { buffer: null, connect() {}, disconnect() {}, start() {}, stop() {} };
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    }
    addEventListener() {}
    removeEventListener() {}
  }
  return {
    Ctor: MockAudioContext,
    getConstructed: () => constructed,
    getInstance: () => lastCtx,
  };
}

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
  };
}

test('Issue #18: SoundEngine auto-clears masterMuted on slider > 0 and enabling Music/SFX, and supports force unlock before unmute', () => {
  const store = makeMemoryStorage({
    [AUDIO_MIX_STORAGE_KEY]: JSON.stringify({ masterMuted: true, musicVolume: 0.7, sfxVolume: 0.8 }),
  });
  const mock = makeMockAudioContext();
  const eng = new SoundEngine({ audioContextCtor: mock.Ctor, storage: store, doc: { hidden: false } });

  assert.equal(eng.masterMuted, true);
  eng.unlock();
  assert.equal(mock.getConstructed(), 0, 'Plain unlock() while masterMuted must still not create AudioContext');

  // Force unlock right before toggleMasterMute allows unmute click cue to play
  eng.unlock({ force: true });
  assert.equal(mock.getConstructed(), 1, 'unlock({ force: true }) must initialize AudioContext before unmute');
  let clickCount = 0;
  const origClick = eng.playClick.bind(eng);
  eng.playClick = () => {
    clickCount += 1;
    return origClick();
  };
  const mutedAfter = eng.toggleMasterMute();
  assert.equal(mutedAfter, false);
  assert.equal(eng.masterMuted, false);
  assert.equal(clickCount, 1, 'Unmuting after unlock({ force: true }) must trigger playClick()');

  // Re-mute, then adjust music volume > 0 -> auto-clears masterMuted
  eng.toggleMasterMute();
  assert.equal(eng.masterMuted, true);
  eng.setMusicVolume(0.55);
  assert.equal(eng.masterMuted, false, 'setMusicVolume(>0) must clear masterMuted');
  assert.equal(JSON.parse(store.getItem(AUDIO_MIX_STORAGE_KEY)).masterMuted, false);

  // Re-mute, then adjust SFX volume > 0 -> auto-clears masterMuted
  eng.toggleMasterMute();
  assert.equal(eng.masterMuted, true);
  eng.setSfxVolume(0.65);
  assert.equal(eng.masterMuted, false, 'setSfxVolume(>0) must clear masterMuted');

  // Re-mute with sfxEnabled=false, toggling SFX ON clears masterMuted; toggling OFF keeps masterMuted
  eng.sfxEnabled = false;
  eng.toggleMasterMute();
  assert.equal(eng.masterMuted, true);
  eng.toggleSfx();
  assert.equal(eng.sfxEnabled, true);
  assert.equal(eng.masterMuted, false, 'Turning SFX ON must clear masterMuted');

  eng.musicEnabled = false;
  eng.toggleMasterMute();
  assert.equal(eng.masterMuted, true);
  eng.toggleMusic();
  assert.equal(eng.musicEnabled, true);
  assert.equal(eng.masterMuted, false, 'Turning Music ON must clear masterMuted');

  // Turning SFX OFF while masterMuted=true must NOT clear masterMuted
  eng.toggleMasterMute();
  assert.equal(eng.masterMuted, true);
  eng.toggleSfx();
  assert.equal(eng.sfxEnabled, false);
  assert.equal(eng.masterMuted, true, 'Turning SFX OFF while muted must keep masterMuted=true');

  // Risk Zone cue plays cleanly when unmuted
  eng.toggleSfx();
  eng.playCue('risk_zone');
  assert.ok(eng._recentCues.some((c) => c.kind === 'risk_zone'), 'risk_zone cue must be synthesized and recorded');

  eng.destroy();
});

test('Issue #18: source contracts for Boss VFX, Phase 2 banner hold, idle prefetch, Pause mute UI, localized 100cqw scanner, and .card-slot deal', () => {
  const mainSrc = readText('public/play/main.js');
  const fxSrc = readText('public/play/fx-bridge.js');
  const modalsSrc = readText('public/play/modals-ui.js');
  const boardSrc = readText('public/play/board-ui.js');
  const bossCss = readText('public/play/boss.css');
  const cardsCss = readText('public/play/cards-board.css');
  const html = readText('public/play/index.html');

  // 1. main.js routes boss moves to orchestrateMoveVfx and emits risk_zone cue
  assert.equal(mainSrc.includes('!(view.boss && view.boss.active) && !(view.run.active'), false, 'main.js must not skip orchestrateMoveVfx during Dark Matt boss fights');
  assert.ok(mainSrc.includes("soundEngine.playCue('risk_zone')"), 'main.js must fire risk_zone cue on Smart -> Risk crossing');

  // 2. fx-bridge.js fixes scheduleIdlePrefetch options and unlocks before toggleMasterMute
  assert.ok(fxSrc.includes('prefetchedStore: prefetchedAssets'), 'scheduleIdlePrefetch must pass prefetchedStore');
  assert.ok(fxSrc.includes('onComplete:'), 'scheduleIdlePrefetch must pass onComplete');
  assert.equal(fxSrc.includes('onPrefetched:'), false, 'scheduleIdlePrefetch must not use legacy onPrefetched key');
  const muteFnIdx = fxSrc.indexOf('function handleQuickMuteToggle');
  const muteFnBody = fxSrc.slice(muteFnIdx, muteFnIdx + 360);
  assert.ok(
    muteFnBody.indexOf('soundEngine.unlock(') !== -1
    && muteFnBody.indexOf('soundEngine.unlock(') < muteFnBody.indexOf('soundEngine.toggleMasterMute()'),
    'handleQuickMuteToggle must call soundEngine.unlock() BEFORE soundEngine.toggleMasterMute()',
  );

  // 3. Boss Phase 2 banner holds ~1500ms and has reduced-motion static fallback
  assert.ok(modalsSrc.includes('}, 1500);'), 'renderBossArena must hold #boss-phase-banner for 1500ms');
  assert.match(bossCss, /bossPhaseBannerPop\s+1500ms/, 'boss.css must animate bossPhaseBannerPop for 1500ms');
  assert.ok(bossCss.includes('.boss-phase-banner.is-reduced-static'), 'boss.css must define reduced-motion static fallback for Phase 2 banner');
  assert.ok(modalsSrc.includes('boss-move-icon'), 'renderBossArena must render WebP .boss-move-icon on boss counter buttons');

  // 4. Localized review-scanner with 100cqw sweep & .card-slot.is-dealing
  assert.ok(html.includes('data-i18n="reviewScannerStandards"') && html.includes('data-i18n="reviewScannerSpec"'), '#review-scanner must use data-i18n keys');
  assert.ok(html.includes('id="menu-mute-banner"'), '#menu must include #menu-mute-banner');
  assert.ok(cardsCss.includes('container-type: inline-size'), '.shelf-panel must establish inline-size container for 100cqw');
  assert.ok(cardsCss.includes('100cqw'), '@keyframes reviewSweep must use 100cqw instead of 100vw');
  assert.equal(cardsCss.includes('calc(100vw * 0.72)'), false, 'reviewSweep must not sweep with 100vw');
  assert.ok(cardsCss.includes('.desk-world .card-slot.is-dealing'), 'cards-board.css must apply .is-dealing to .card-slot');
  assert.ok(boardSrc.includes("slot.className = `card-slot${isFifthSlot ? ' is-slot-5' : ''}${shouldDealAnimate ? ' is-dealing' : ''}`"), 'board-ui.js must apply is-dealing to .card-slot');
});
