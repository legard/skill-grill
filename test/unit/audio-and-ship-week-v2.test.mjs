import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync,
} from 'node:fs';
import path from 'node:path';
import {
  AUDIO_STORAGE_KEY,
  AUDIO_MIX_STORAGE_KEY,
  VICTORY_FANFARE_CUES,
  NOTES,
  THEMES,
  SoundEngine,
  noteToMidi,
  transposeNote,
  selectFunkBassPassingNote,
  selectBossPhase2BassNote,
  getThemeLeadNote,
  getBossSuperShimmerNote,
  getStingerNotes,
  getTensionStabNotes,
  computeDelayTimesForBpm,
  isRetroChipSelectionId,
  cueKindForOutcome,
  planBossTurnCues,
  loadAudioPrefs,
  saveAudioPrefs,
  loadAudioMix,
  saveAudioMix,
} from '../../public/play/sound.js';
import {
  GAME_RULES,
  INTRODUCES,
  SKILLS,
  getDebtTaxK,
  getReviewRisk,
  getViewModel,
  hourCost,
  legalActionIds,
  observe,
  requestHint,
} from '../../public/play/rules.js';
import {
  SCENARIO_POOL,
  STAGE_SLOTS,
  TROPHIES,
  buildCampaignQueue,
  computeEpilogueArchetype,
} from '../../public/play/scenarios.js';
import * as CODEX_MOD from '../../public/play/codex.js';
import * as RULES_MOD from '../../public/play/rules.js';
import * as SCENARIOS_MOD from '../../public/play/scenarios.js';
import {
  t as i18nT,
} from '../../public/play/i18n/index.js';
import {
  makePolicy,
} from '../../agents/policy.mjs';
import {
  loadKernel,
  makeRng,
  startCampaign,
  startRun,
  startDaily,
  jumpV2Stage,
  jumpRogueliteStage,
} from './_helpers.mjs';

// =========================================================================
// AUDIO REDESIGN — TICKET 01: LIFECYCLE & SCENE STATE MACHINE
// =========================================================================
function createMockAudioContext({ initialState = 'running', throwOnConstruct = false, supportCancelAndHold = true } = {}) {
  const calls = {
    constructed: 0,
    resume: 0,
    suspend: 0,
    cancelAndHold: 0,
    cancelScheduled: 0,
  };
  let lastInstance = null;

  function makeParam(initial = 0) {
    const param = {
      value: initial,
      events: [],
      setValueAtTime(v, t) {
        this.value = v;
        this.events.push({ op: 'set', v, t });
      },
      linearRampToValueAtTime(v, t) {
        this.value = v;
        this.events.push({ op: 'linear', v, t });
      },
      exponentialRampToValueAtTime(v, t) {
        this.value = v;
        this.events.push({ op: 'exp', v, t });
      },
      cancelScheduledValues(t) {
        calls.cancelScheduled += 1;
        this.events.push({ op: 'cancel', t });
      },
    };
    if (supportCancelAndHold) {
      param.cancelAndHoldAtTime = function (t) {
        calls.cancelAndHold += 1;
        this.events.push({ op: 'cancelAndHold', t });
      };
    }
    return param;
  }

  class MockAudioContext {
    constructor() {
      calls.constructed += 1;
      if (throwOnConstruct) {
        const err = new Error('AudioContext not supported');
        err.name = 'NotSupportedError';
        throw err;
      }
      this.state = initialState;
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.destination = {};
      this._listeners = new Map();
      lastInstance = this;
    }
    addEventListener(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, new Set());
      this._listeners.get(ev).add(fn);
    }
    removeEventListener(ev, fn) {
      this._listeners.get(ev)?.delete(fn);
    }
    _setState(next) {
      this.state = next;
      for (const fn of this._listeners.get('statechange') || []) fn();
    }
    resume() {
      calls.resume += 1;
      this._setState('running');
      return Promise.resolve();
    }
    suspend() {
      calls.suspend += 1;
      this._setState('suspended');
      return Promise.resolve();
    }
    createGain() {
      return { gain: makeParam(1), connect() {}, disconnect() {} };
    }
    createBiquadFilter() {
      return { type: 'lowpass', frequency: makeParam(350), Q: makeParam(1), connect() {}, disconnect() {} };
    }
    createDynamicsCompressor() {
      return {
        threshold: makeParam(-24),
        knee: makeParam(30),
        ratio: makeParam(12),
        attack: makeParam(0.003),
        release: makeParam(0.25),
        connect() {},
        disconnect() {},
      };
    }
    createDelay() {
      return { delayTime: makeParam(0), connect() {}, disconnect() {} };
    }
    createStereoPanner() {
      return { pan: makeParam(0), connect() {}, disconnect() {} };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: makeParam(440),
        detune: makeParam(0),
        connect() {},
        start() {},
        stop() {},
      };
    }
    createBuffer(channels, len) {
      const data = new Float32Array(len);
      return {
        length: len,
        sampleRate: this.sampleRate,
        duration: len / this.sampleRate,
        getChannelData: () => data,
      };
    }
    createBufferSource() {
      return { buffer: null, connect() {}, start() {}, stop() {} };
    }
  }

  return { Ctor: MockAudioContext, calls, getInstance: () => lastInstance };
}

test('Audio Redesign Ticket 01: storage SecurityError/QuotaExceededError fallback preserves ADR-0002 & mix separation', () => {
  assert.equal(AUDIO_MIX_STORAGE_KEY, 'skill-grill-audio-mix-v1');

  const throwingStorage = {
    getItem() {
      const e = new Error('Storage blocked');
      e.name = 'SecurityError';
      throw e;
    },
    setItem() {
      const e = new Error('Quota exceeded');
      e.name = 'QuotaExceededError';
      throw e;
    },
  };

  // Reading & writing against throwing storage must never throw and must keep in-memory fallback
  assert.deepEqual(loadAudioPrefs(throwingStorage), { sfx: true, music: true });
  assert.doesNotThrow(() => saveAudioPrefs(false, true, throwingStorage));
  assert.deepEqual(loadAudioMix(throwingStorage), { masterMuted: false, musicVolume: 1, sfxVolume: 1 });
  assert.doesNotThrow(() => saveAudioMix({ masterMuted: true, musicVolume: 0.5, sfxVolume: 0.75 }, throwingStorage));

  // Normal storage keeps skill-grill-audio-v1 strictly { sfx, music } while mix lives in skill-grill-audio-mix-v1
  const map = new Map();
  const memStore = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
  saveAudioPrefs(true, false, memStore);
  saveAudioMix({ masterMuted: true, musicVolume: 0.4, sfxVolume: 0.8 }, memStore);
  assert.equal(memStore.getItem(AUDIO_STORAGE_KEY), JSON.stringify({ sfx: true, music: false }));
  assert.deepEqual(loadAudioMix(memStore), { masterMuted: true, musicVolume: 0.4, sfxVolume: 0.8 });

  // SoundEngine survives throwing globalThis.localStorage getter on construction
  const origDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      const e = new Error('Blocked localStorage getter');
      e.name = 'SecurityError';
      throw e;
    },
  });
  try {
    const eng = new SoundEngine({ doc: null });
    assert.equal(eng.sfxEnabled, true);
    assert.equal(eng.musicEnabled, true);
  } finally {
    if (origDesc) Object.defineProperty(globalThis, 'localStorage', origDesc);
    else delete globalThis.localStorage;
  }
});

test('Audio Redesign Ticket 01: AudioContext NotSupportedError enters silent mode cleanly without throwing', () => {
  const { Ctor, calls } = createMockAudioContext({ throwOnConstruct: true });
  const eng = new SoundEngine({ audioContextCtor: Ctor, storage: null, doc: null });
  assert.doesNotThrow(() => eng.unlock());
  assert.equal(eng.audioUnavailable, true);
  assert.equal(calls.constructed, 1);
  assert.doesNotThrow(() => eng.playClick());
  assert.doesNotThrow(() => eng.playCue('good'));
  assert.doesNotThrow(() => eng.toggleSfx());
  assert.doesNotThrow(() => eng.toggleMusic());
  assert.doesNotThrow(() => eng.setMood({ paused: true }));
  assert.equal(eng.timer, null);
});

test('Audio Redesign Ticket 01: scheduler starts only when running, stops on pause/mute/hidden/ended, and never wakes hidden tab', async () => {
  let hidden = false;
  const visListeners = [];
  const doc = {
    get hidden() { return hidden; },
    addEventListener(ev, fn) { if (ev === 'visibilitychange') visListeners.push(fn); },
    removeEventListener() {},
  };

  // Case A: AudioContext stays suspended until resume resolves -> scheduler must wait for running state
  let resolveResume;
  const mock = createMockAudioContext({ initialState: 'suspended' });
  const PendingCtor = class extends mock.Ctor {
    resume() {
      mock.calls.resume += 1;
      return new Promise((r) => {
        resolveResume = () => {
          this._setState('running');
          r();
        };
      });
    }
  };
  const eng = new SoundEngine({ audioContextCtor: PendingCtor, storage: null, doc });
  // Programmatic playCue before unlock must NOT construct AudioContext
  eng.playCue('comic');
  assert.equal(mock.calls.constructed, 0, 'playCue before unlock must not create AudioContext');

  eng.unlock();
  assert.equal(mock.calls.constructed, 1);
  assert.equal(eng.timer, null, 'Scheduler must not start while AudioContext is still suspended');

  resolveResume();
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(eng.timer !== null, 'Scheduler should start once AudioContext transitions to running');

  // Pause stops scheduler completely
  eng.setMood({ paused: true });
  assert.equal(eng.timer, null, 'Scheduler must stop on paused:true');

  // Resume from pause resets nextNoteTime without catch-up burst
  mock.getInstance().currentTime = 12.5;
  eng.setMood({ paused: false });
  assert.ok(eng.timer !== null, 'Scheduler resumes when unpaused');
  assert.ok(eng.nextNoteTime >= 12.5, 'Resumed nextNoteTime must track current audio time without backlog burst');

  // Ended (non-twist) stops scheduler
  eng.setMood({ ended: true, twistComic: false });
  assert.equal(eng.timer, null, 'Scheduler must stop when ended');
  eng.setMood({ ended: false });
  assert.ok(eng.timer !== null);

  // Music disabled stops scheduler
  eng.toggleMusic();
  assert.equal(eng.timer, null, 'Scheduler must stop when musicEnabled is false');
  eng.toggleMusic();
  assert.ok(eng.timer !== null);

  // Hidden tab suspends context, stops scheduler, and drops cues without calling resume()
  const resumesBeforeHidden = mock.calls.resume;
  hidden = true;
  for (const fn of visListeners) fn();
  assert.equal(eng.timer, null, 'Scheduler must stop when tab becomes hidden');
  assert.equal(mock.calls.suspend, 1);
  eng.playCue('shift_night');
  eng.playCue('boss_phase2');
  eng.playClick();
  assert.equal(mock.calls.resume, resumesBeforeHidden, 'Hidden tab cues must never resume suspended AudioContext');

  // Clean up timer
  eng.destroy();
});

test('Audio Redesign Ticket 01: initial graph matches mood cutoff, pendingScene clears on return, bar-boundary syncs cutoff/gain, and cancelAndHoldAtTime is used', () => {
  // 1. Initial graph on reading overlay or retro initializes filter directly (no jump from 18000 Hz)
  const mock1 = createMockAudioContext({ initialState: 'running', supportCancelAndHold: true });
  const eng1 = new SoundEngine({ audioContextCtor: mock1.Ctor, storage: null, doc: null });
  eng1.setMood({ mode: 'campaign', reading: true });
  eng1.unlock();
  assert.ok(eng1.musicFilter.frequency.value <= 1050, `Initial reading filter must start muffled, got ${eng1.musicFilter.frequency.value}`);
  assert.ok(eng1.musicBus.gain.value <= 0.55, `Initial reading gain must start ducked below active level, got ${eng1.musicBus.gain.value}`);
  eng1.destroy();

  // 2. Fast /retro (< 1 bar) return to workshop clears stale pendingScene
  const mock2 = createMockAudioContext({ initialState: 'running', supportCancelAndHold: true });
  const eng2 = new SoundEngine({ audioContextCtor: mock2.Ctor, storage: null, doc: null });
  eng2.setMood({ mode: 'campaign', act: 1, stage: 1, retro: false });
  eng2.unlock();
  eng2._stopScheduler(); // drive _schedule deterministically
  eng2.stepIndex = 4; // mid-bar
  eng2.setMood({ mode: 'campaign', act: 1, stage: 1, retro: true });
  assert.equal(eng2.pendingScene, 'retro');
  // Player picks guardrail before bar boundary -> returns to workshop
  eng2.setMood({ mode: 'campaign', act: 1, stage: 2, retro: false });
  assert.equal(eng2.pendingScene, null, 'Returning to currentScene before bar boundary must clear stale pendingScene');

  // 3. Real bar-boundary transition workshop -> retro -> workshop updates gain & cutoff synchronously
  eng2.stepIndex = 12;
  eng2.setMood({ mode: 'campaign', act: 1, stage: 2, retro: true });
  assert.equal(eng2.pendingScene, 'retro');
  const cutoffBeforeBar = eng2.musicFilter.frequency.value;
  assert.equal(cutoffBeforeBar, 18000, 'Workshop stays bright until bar boundary');

  // Advance to bar boundary (stepIndex = 16 -> 0): while boundary is in the future (1.02 > 1.0),
  // currentScene remains 'workshop' until currentTime crosses 1.02 (F2).
  eng2.stepIndex = 16;
  mock2.getInstance().currentTime = 1.0;
  eng2.nextNoteTime = 1.02;
  eng2._schedule();
  assert.equal(eng2.currentScene, 'workshop', 'Audible scene stays workshop until downbeat boundary elapses');
  assert.equal(eng2.pendingScene, 'retro');
  mock2.getInstance().currentTime = 1.025;
  eng2._commitElapsedTransition();
  assert.equal(eng2.currentScene, 'retro');
  assert.equal(eng2.pendingScene, null);
  assert.ok(eng2.musicFilter.frequency.value < 10000, `Retro cutoff must update at bar boundary, got ${eng2.musicFilter.frequency.value}`);

  // Interrupt an in-flight ramp (t=1.10 during [1.02, 1.37]) -> must use cancelAndHoldAtTime when supported
  mock2.getInstance().currentTime = 1.10;
  eng2._syncBusGains(1.10, false);
  assert.ok(mock2.calls.cancelAndHold > 0, 'In-flight AudioParam ramps must be cancelled via cancelAndHoldAtTime when supported');

  // Now transition retro -> workshop on bar boundary
  eng2.stepIndex = 16;
  eng2.setMood({ mode: 'campaign', act: 1, stage: 3, retro: false });
  assert.equal(eng2.pendingScene, 'workshop');
  mock2.getInstance().currentTime = 2.0;
  eng2.nextNoteTime = 2.02;
  eng2._schedule();
  mock2.getInstance().currentTime = 2.025;
  eng2._commitElapsedTransition();
  assert.equal(eng2.currentScene, 'workshop');
  assert.equal(eng2.musicFilter.frequency.value, 18000, 'Returning to workshop at bar boundary must restore full 18000 Hz cutoff');

  // 4. Fallback when cancelAndHoldAtTime is absent
  const mock3 = createMockAudioContext({ initialState: 'running', supportCancelAndHold: false });
  const eng3 = new SoundEngine({ audioContextCtor: mock3.Ctor, storage: null, doc: null });
  eng3.unlock();
  eng3.setMood({ reading: true });
  assert.ok(mock3.calls.cancelScheduled > 0, 'Fallback must use cancelScheduledValues when cancelAndHoldAtTime is unavailable');
  eng2.destroy();
  eng3.destroy();
});

// =========================================================================
// AUDIO REDESIGN — TICKET 02: EVENT FEEDBACK, BOSS PRIORITIES & KO -> TWIST
// =========================================================================
test('Audio Redesign Ticket 02: cueKindForOutcome maps every gameplay outcome accurately', () => {
  const baseView = (overrides = {}) => ({
    status: 'playing',
    boss: { active: false },
    run: { active: false, overtimeStopped: false },
    feedback: { ok: true, notice: null, cascade: [] },
    ...overrides,
  });

  // 1. /code-review defect choice -> review_notice (replaces dead reviewBounced)
  assert.equal(
    cueKindForOutcome(baseView({ feedback: { ok: true, notice: 'reviewDefectChoice', cascade: ['code-review'] } }), 'implement'),
    'review_notice',
  );

  // 2. Denis's Shortcut & non-fatal review_push -> shortcut_risk; fatal review_push -> lost
  assert.equal(cueKindForOutcome(baseView(), 'denis_hack'), 'shortcut_risk');
  assert.equal(cueKindForOutcome(baseView(), 'review_push'), 'shortcut_risk');
  assert.equal(
    cueKindForOutcome(baseView({ status: 'lost', feedback: { ok: false, notice: 'reviewPushFatal', cascade: [] } }), 'review_push'),
    'lost',
  );

  // 3. Normal 2-step /implement & /implement-spec builds (['tdd', 'code-review']) -> ship_step; full 3-step PR cascade -> cascade (F8)
  assert.equal(cueKindForOutcome(baseView({ feedback: { ok: true, cascade: ['tdd'] } }), 'implement'), 'ship_step');
  assert.equal(cueKindForOutcome(baseView({ feedback: { ok: true, cascade: [] } }), 'implement-spec'), 'ship_step');
  assert.equal(cueKindForOutcome(baseView({ feedback: { ok: true, cascade: ['tdd', 'code-review'] } }), 'implement'), 'ship_step');
  assert.equal(cueKindForOutcome(baseView({ feedback: { ok: true, cascade: ['tdd', 'code-review', 'pr'] } }), 'implement-spec'), 'cascade');

  // 4. All Env Guardrails via isRetroChipSelectionId (including Lena's retro-c & retro-log) -> retro; salvage -> retro_salvage
  for (const id of ['retro-a', 'retro-b', 'retro-c', 'retro-log']) {
    assert.equal(isRetroChipSelectionId(id), true);
    assert.equal(cueKindForOutcome(baseView(), id), 'retro');
  }
  assert.equal(isRetroChipSelectionId('retro-salvage-hours'), false);
  assert.equal(cueKindForOutcome(baseView(), 'retro-salvage-hours'), 'retro_salvage');
  assert.equal(cueKindForOutcome(baseView(), 'retro-salvage-heal'), 'retro_salvage');

  // 5. Free Run Friday boss clear -> run_boss_clear
  assert.equal(
    cueKindForOutcome(baseView({ feedback: { ok: true, notice: 'runBossCleared', cascade: ['tdd', 'code-review'] } }), 'implement'),
    'run_boss_clear',
  );

  // 6. ADR-0007 Overtime stopped -> overtime_stopped (NOT lost); regular loss -> lost
  assert.equal(
    cueKindForOutcome(baseView({ status: 'lost', run: { active: true, overtimeStopped: true } }), 'implement'),
    'overtime_stopped',
  );
  assert.equal(
    cueKindForOutcome(baseView({ status: 'lost', run: { active: true, overtimeStopped: false } }), 'implement'),
    'lost',
  );

  // 7. Victory fanfare set suppresses overlapping trophy chime
  for (const fanfare of ['won', 'boss_ko', 'run_boss_clear', 'overtime_stopped']) {
    assert.equal(VICTORY_FANFARE_CUES.has(fanfare), true, `${fanfare} must suppress same-tick trophy chime`);
  }
  assert.equal(VICTORY_FANFARE_CUES.has('ship_step'), false);
  assert.equal(VICTORY_FANFARE_CUES.has('cascade'), false);
});

test('Audio Redesign Ticket 02: explicit bad cue differs from good, dead overflow removed, boss priorities & KO->twist hold work', async () => {
  // Check dead 'overflow' case removed from sound.js source
  const soundSrc = readFileSync(path.resolve('public/play/sound.js'), 'utf8');
  assert.equal(soundSrc.includes("case 'overflow'"), false, 'Dead overflow case must be removed from sound.js');
  assert.equal(soundSrc.includes("case 'bad'"), true, "Explicit case 'bad' must exist in sound.js");

  // Priority ordering: boss_ko > boss_super > boss_phase2 > boss_super_ready > boss_hit/guard/hurt
  const koPlan = planBossTurnCues({ primaryCue: 'boss_ko', enteredPhase2: true, gainedSuperReady: true, status: 'won' });
  assert.deepEqual(koPlan.map((c) => c.kind), ['boss_ko']);

  const superP2Plan = planBossTurnCues({ primaryCue: 'boss_super', enteredPhase2: true, gainedSuperReady: false, status: 'playing' });
  assert.deepEqual(superP2Plan.map((c) => c.kind), ['boss_super', 'boss_phase2']);
  assert.ok(superP2Plan[1].delayMs >= 300, 'boss_phase2 after boss_super must be spaced cleanly');

  const bothPlan = planBossTurnCues({ primaryCue: 'boss_hit', enteredPhase2: true, gainedSuperReady: true, status: 'playing' });
  assert.deepEqual(bothPlan.map((c) => c.kind), ['boss_hit', 'boss_phase2', 'boss_super_ready']);
  assert.ok(bothPlan[1].delayMs >= 200 && bothPlan[2].delayMs - bothPlan[1].delayMs >= 300, 'Simultaneous phase2 + super_ready must be spaced without 3-cue pileup');

  // Cancelable scheduled cues & guard check: spending superCharge cancels delayed boss_super_ready
  const mock = createMockAudioContext({ initialState: 'running' });
  const eng = new SoundEngine({ audioContextCtor: mock.Ctor, storage: null, doc: null });
  eng.unlock();
  eng._stopScheduler();

  let superCharge = 100;
  eng.scheduleCue('boss_super_ready', 25, { tag: 'turn', guard: () => superCharge >= 100 });
  // Player presses Space immediately -> cancels turn cues & zeroes superCharge
  superCharge = 0;
  eng.cancelScheduledCues('turn');
  await new Promise((r) => setTimeout(r, 45));
  assert.equal(eng._recentCues.some((c) => c.kind === 'boss_super_ready'), false, 'Cancelled boss_super_ready must not fire');

  // Guard alone also blocks stale boss_super_ready if superCharge dropped
  eng.scheduleCue('boss_super_ready', 15, { tag: 'turn', guard: () => superCharge >= 100 });
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(eng._recentCues.some((c) => c.kind === 'boss_super_ready'), false, 'Stale boss_super_ready with superCharge < 100 must be dropped by guard');

  // New cues ('bad', 'review_notice', 'shortcut_risk', 'ship_step', 'retro_salvage', 'run_boss_clear', 'overtime_stopped', 'trophy') all run without throwing
  for (const cue of ['bad', 'review_notice', 'shortcut_risk', 'ship_step', 'retro_salvage', 'run_boss_clear', 'overtime_stopped', 'trophy']) {
    assert.doesNotThrow(() => eng.playCue(cue));
  }

  // boss_ko -> twist holds music for ~800ms on the audio clock before entering twist scene (F6)
  mock.getInstance().currentTime = 2.0;
  eng.setMood({ mode: 'boss', bossPhase: 2 });
  eng.playCue('boss_ko');
  assert.equal(eng._hardStopped, true);
  eng.setMood({ mode: 'boss', bossPhase: 2, twistComic: true, ended: true, outcome: 'won' });
  // Immediately after KO, hardStopped remains true during KO tail
  assert.equal(eng._hardStopped, true, 'Twist music must hold during boss_ko fanfare tail (~800ms audio time)');
  assert.ok(eng._koHoldEndAudioTime >= 2.75 && eng._koHoldEndAudioTime <= 2.90, `KO tail hold must track audio clock (~2.80s), got ${eng._koHoldEndAudioTime}`);

  eng.destroy();
});

// =========================================================================
// AUDIO REDESIGN — TICKET 03: HARMONY, BASS REGISTER & MODE THEMES
// =========================================================================
test('Audio Redesign Ticket 03: NOTES & transposeNote reach octave 1, bass never clamps up, and boss_p1->boss_p2 rises +1 semitone', () => {
  // Octave 1 notes exist and have true frequencies
  assert.ok(NOTES.C1 > 32 && NOTES.C1 < 33.5, `Expected C1 ~32.7Hz, got ${NOTES.C1}`);
  assert.ok(NOTES.A1 > 54.5 && NOTES.A1 < 55.5, `Expected A1 ~55Hz, got ${NOTES.A1}`);
  assert.ok(NOTES.Bb1 > 58 && NOTES.Bb1 < 59, `Expected Bb1 ~58.27Hz, got ${NOTES.Bb1}`);
  assert.ok(NOTES.B1 > 61 && NOTES.B1 < 62, `Expected B1 ~61.74Hz, got ${NOTES.B1}`);

  assert.equal(transposeNote('A2', -12), 'A1');
  assert.equal(transposeNote('Bb2', -12), 'Bb1');
  assert.equal(transposeNote('B2', -12), 'B1');

  // Across all 8 scenes and every bar, bassRoot === root - 12 semitones and bassOct === bassRoot + 12 semitones
  for (const [sceneId, theme] of Object.entries(THEMES)) {
    for (let bar = 0; bar < theme.chords.length; bar++) {
      const root = theme.chords[bar][0];
      const bassRoot = transposeNote(root, -12);
      const bassOct = transposeNote(bassRoot, 12);
      assert.ok(NOTES[bassRoot], `${sceneId} bar ${bar}: bassRoot ${bassRoot} must exist in NOTES`);
      assert.equal(
        noteToMidi(root) - noteToMidi(bassRoot),
        12,
        `${sceneId} bar ${bar}: bassRoot (${bassRoot}) must be strictly 12 semitones below chord root (${root})`,
      );
      assert.equal(
        noteToMidi(bassOct) - noteToMidi(bassRoot),
        12,
        `${sceneId} bar ${bar}: bassOct (${bassOct}) must be strictly +12 semitones above bassRoot (${bassRoot})`,
      );
    }
  }

  // Boss cadence bar 7 & 15 modulation: boss_p1 B1 -> boss_p2 C2 (+1 semitone, never -11)
  for (const cadenceBar of [7, 15]) {
    const p1Bass = transposeNote(THEMES.boss_p1.chords[cadenceBar][0], -12);
    const p2Bass = transposeNote(THEMES.boss_p2.chords[cadenceBar][0], -12);
    assert.equal(p1Bass, 'B1');
    assert.equal(p2Bass, 'C2');
    assert.equal(noteToMidi(p2Bass) - noteToMidi(p1Bass), 1);
  }
});

test('Audio Redesign Ticket 03: funk bass passing tone respects maj7/maj6 chord quality with zero false minor 7ths', () => {
  for (const sceneId of ['workshop', 'daily', 'overtime']) {
    const chords = THEMES[sceneId].chords;
    for (let bar = 0; bar < chords.length; bar++) {
      const chord = chords[bar];
      const rootMidi = noteToMidi(chord[0]);
      const intervals = new Set(chord.map((n) => ((noteToMidi(n) - rootMidi) % 12 + 12) % 12));
      const bassRoot = transposeNote(chord[0], -12);
      const passing = selectFunkBassPassingNote(chord, bassRoot);
      const passInterval = ((noteToMidi(passing) - noteToMidi(bassRoot)) % 12 + 12) % 12;

      if (!intervals.has(10)) {
        assert.notEqual(
          passInterval,
          10,
          `${sceneId} bar ${bar} (${chord.join(',')}): passing bass ${passing} must NEVER play minor 7th over maj7/maj6 chord`,
        );
      }
      assert.ok(
        intervals.has(passInterval) || passInterval === 0,
        `${sceneId} bar ${bar}: passing bass ${passing} (interval ${passInterval}) must belong to chord tones`,
      );
    }
  }
});

test('Audio Redesign Ticket 03: Daily Grill (G Mixolydian) and Overtime (F Dorian) have distinct custom themes with zero Bb4/B3 clash', () => {
  const dailyNotes = [];
  const overtimeNotes = [];
  const workshopNotes = [];
  for (let bar = 0; bar < 16; bar++) {
    const dailyChord = THEMES.daily.chords[bar];
    const dailyChordPcs = new Set(dailyChord.map((n) => noteToMidi(n) % 12));
    for (let inBar = 0; inBar < 16; inBar++) {
      const d = getThemeLeadNote('daily', bar, inBar);
      const o = getThemeLeadNote('overtime', bar, inBar);
      const w = getThemeLeadNote('workshop', bar, inBar);
      dailyNotes.push(d);
      overtimeNotes.push(o);
      workshopNotes.push(w);

      // Daily Grill G7 bars (which contain major 3rd B, pc=11) must NEVER play Bb (pc=10)
      if (d && dailyChordPcs.has(11) && dailyChordPcs.has(7)) {
        assert.notEqual(
          noteToMidi(d) % 12,
          10,
          `Daily Grill bar ${bar} step ${inBar}: lead note ${d} clashes (Bb vs B) over G7 chord`,
        );
      }
      if (d) assert.ok(NOTES[d], `Daily Grill note ${d} must exist in NOTES`);
      if (o) assert.ok(NOTES[o], `Overtime note ${o} must exist in NOTES`);
    }
  }

  // Daily and Overtime must NOT be simple transpositions of workshop
  const dailyDiffRhythm = dailyNotes.filter((n, i) => Boolean(n) !== Boolean(workshopNotes[i])).length;
  const overtimeDiffRhythm = overtimeNotes.filter((n, i) => Boolean(n) !== Boolean(workshopNotes[i])).length;
  assert.ok(dailyDiffRhythm >= 24, `Daily Grill must have its own rhythmic motif, got only ${dailyDiffRhythm} rhythmic differences from workshop`);
  assert.ok(overtimeDiffRhythm >= 24, `Overtime must have its own rhythmic motif, got only ${overtimeDiffRhythm} rhythmic differences from workshop`);
});

test('Audio Redesign Ticket 03: Boss P1/P2 harmony, F Phrygian bass, P2 breathing rests, chord-adaptive super shimmer, and tonal stingers', () => {
  // 1. Boss P1 bars 8 (C5), 9 (D5), 13 (F5) align with their bar chords
  const p1Bar8 = Array.from({ length: 16 }, (_, s) => getThemeLeadNote('boss_p1', 8, s)).filter(Boolean);
  const p1Bar9 = Array.from({ length: 16 }, (_, s) => getThemeLeadNote('boss_p1', 9, s)).filter(Boolean);
  const p1Bar13 = Array.from({ length: 16 }, (_, s) => getThemeLeadNote('boss_p1', 13, s)).filter(Boolean);
  assert.ok(p1Bar8.length > 0 && p1Bar8.some((n) => n.startsWith('C')) && !p1Bar8.includes('F5'), `Boss P1 bar 8 (C5) should fit C harmony, got ${p1Bar8}`);
  assert.ok(p1Bar9.length > 0 && p1Bar9.some((n) => n.startsWith('D')), `Boss P1 bar 9 (D5) should fit D harmony, got ${p1Bar9}`);
  assert.ok(p1Bar13.length > 0 && p1Bar13.some((n) => n.startsWith('F')) && !p1Bar13.includes('B4'), `Boss P1 bar 13 (F5) should fit F harmony without B4 clash, got ${p1Bar13}`);

  // 2. Boss P2 bass stays 100% inside F Phrygian {F(5), Gb(6), Ab(8), Bb(10), C(0), Db(1), Eb(3)} across all 16 bars
  const F_PHRYGIAN = new Set([5, 6, 8, 10, 0, 1, 3]);
  for (let bar = 0; bar < 16; bar++) {
    const root = THEMES.boss_p2.chords[bar][0];
    const bassRoot = transposeNote(root, -12);
    const bassFifth = transposeNote(bassRoot, 7);
    const bassOct = transposeNote(bassRoot, 12);
    for (const inBar of [0, 2, 3, 4, 6, 8, 10, 11, 12, 14, 15]) {
      const note = selectBossPhase2BassNote(bassRoot, inBar, bassFifth, bassOct);
      const pc = noteToMidi(note) % 12;
      assert.ok(
        F_PHRYGIAN.has(pc),
        `Boss P2 bar ${bar} step ${inBar} (root ${root}): bass note ${note} (pc=${pc}) exits F Phrygian!`,
      );
    }
  }

  // 3. Boss P2 lead has explicit 2-beat breathing rests (8 consecutive silent sixteenths)
  let p2BreathBars = 0;
  for (let bar = 0; bar < 16; bar++) {
    const secondHalf = Array.from({ length: 8 }, (_, s) => getThemeLeadNote('boss_p2', bar, 8 + s));
    if (secondHalf.every((n) => !n)) p2BreathBars += 1;
  }
  assert.ok(p2BreathBars >= 4, `Boss P2 lead must have >= 4 bars with 2-beat breaths, got ${p2BreathBars}`);

  // 4. Boss Super Ready shimmer fires sparsely (at most once per 2 bars) and uses chord tones (zero semitone clusters)
  let shimmerHits = 0;
  for (const sceneId of ['boss_p1', 'boss_p2']) {
    for (let bar = 0; bar < 16; bar++) {
      const chord = THEMES[sceneId].chords[bar];
      const chordPcs = new Set(chord.map((n) => noteToMidi(n) % 12));
      for (let inBar = 0; inBar < 16; inBar++) {
        const note = getBossSuperShimmerNote(sceneId, bar, inBar, chord);
        if (note) {
          shimmerHits += 1;
          const pc = noteToMidi(note) % 12;
          assert.ok(chordPcs.has(pc), `${sceneId} bar ${bar} step ${inBar}: shimmer note ${note} must belong to bar chord ${chord.join(',')}`);
          assert.equal(bar % 2, 0, `${sceneId}: shimmer accent must occur only every 2 bars`);
        }
      }
    }
  }
  assert.ok(shimmerHits > 0 && shimmerHits <= 32, `Shimmer should be sparse across both boss phases, got ${shimmerHits}`);

  // 5. Tonal unity of stingers: retro in D major (distinct from glossary C major), phase-aware boss stingers, twist common-tone E
  const retroNotes = getStingerNotes('retro');
  const glossaryNotes = getStingerNotes('glossary');
  const D_MAJOR_PCS = new Set([2, 4, 6, 7, 9, 11, 1]); // D E F# G A B C#
  for (const n of retroNotes) {
    assert.ok(D_MAJOR_PCS.has(noteToMidi(n) % 12), `retro stinger note ${n} must be in D major`);
  }
  assert.notDeepEqual(retroNotes, glossaryNotes, 'retro stinger must differ from glossary stinger');

  const srP1 = getStingerNotes('boss_super_ready', { bossPhase: 1 });
  const srP2 = getStingerNotes('boss_super_ready', { bossPhase: 2 });
  assert.equal(srP1[0].startsWith('E'), true, `Phase 1 boss_super_ready should anchor on E, got ${srP1}`);
  assert.equal(srP2[0].startsWith('F'), true, `Phase 2 boss_super_ready should anchor on F, got ${srP2}`);

  const supP1 = getStingerNotes('boss_super', { bossPhase: 1 });
  const supP2 = getStingerNotes('boss_super', { bossPhase: 2 });
  assert.equal(supP1[0].startsWith('E'), true, `Phase 1 boss_super should anchor on E, got ${supP1}`);
  assert.equal(supP2[0].startsWith('F'), true, `Phase 2 boss_super should anchor on F, got ${supP2}`);

  const koNotes = getStingerNotes('boss_ko');
  assert.ok(koNotes.some((n) => noteToMidi(n) % 12 === 4), 'boss_ko must contain pivot pitch E');
  assert.ok(THEMES.twist.chords[0].some((n) => noteToMidi(n) % 12 === 4), 'twist bar 0 chord must share pivot pitch E');
});

// =========================================================================
// AUDIO REDESIGN — TICKET 05: QUICK MUTE, SLIDERS, PAUSE PREVIEW & ADR-0009
// =========================================================================
test('Audio Redesign Ticket 05: masterMuted preserves separate flags, re-enables both if both off, and separates mix storage', () => {
  const map = new Map();
  const store = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
  const mock = createMockAudioContext({ initialState: 'running' });
  const eng = new SoundEngine({ audioContextCtor: mock.Ctor, storage: store, doc: null });
  eng.unlock();

  // Turn music off, keep SFX on
  eng.toggleMusic();
  assert.equal(eng.musicEnabled, false);
  assert.equal(eng.sfxEnabled, true);
  assert.equal(store.getItem(AUDIO_STORAGE_KEY), JSON.stringify({ sfx: true, music: false }));

  // Master mute -> mutes everything WITHOUT overwriting sfx/music flags!
  eng.toggleMasterMute();
  assert.equal(eng.masterMuted, true);
  assert.equal(eng.isEffectivelyMuted(), true);
  assert.equal(eng.sfxEnabled, true);
  assert.equal(eng.musicEnabled, false);
  assert.equal(store.getItem(AUDIO_STORAGE_KEY), JSON.stringify({ sfx: true, music: false }));
  assert.equal(JSON.parse(store.getItem(AUDIO_MIX_STORAGE_KEY)).masterMuted, true);

  // Unmute -> restores previous separate flags (sfx=true, music=false)
  eng.toggleMasterMute();
  assert.equal(eng.masterMuted, false);
  assert.equal(eng.sfxEnabled, true);
  assert.equal(eng.musicEnabled, false);

  // If BOTH sfx & music are off and user clicks master mute -> re-enables BOTH
  eng.toggleSfx();
  assert.equal(eng.sfxEnabled, false);
  assert.equal(eng.musicEnabled, false);
  assert.equal(eng.isEffectivelyMuted(), true);
  eng.toggleMasterMute();
  assert.equal(eng.masterMuted, false);
  assert.equal(eng.sfxEnabled, true);
  assert.equal(eng.musicEnabled, true);
  assert.equal(eng.isEffectivelyMuted(), false);

  eng.destroy();
});

test('Audio Redesign Ticket 05: pause menu music preview auto-stops scheduler and SFX slider debounces test cue', async () => {
  const mock = createMockAudioContext({ initialState: 'running' });
  const eng = new SoundEngine({ audioContextCtor: mock.Ctor, storage: null, doc: null });
  eng.unlock();
  eng.setMood({ paused: true });
  assert.equal(eng.timer, null, 'Scheduler must be stopped while paused');

  // Adjusting music volume while paused triggers short preview (use 80ms duration via triggerMusicPreview)
  eng.setMusicVolume(0.6, { preview: true, previewDurationMs: 60 });
  assert.equal(eng.musicVolume, 0.6);
  assert.equal(eng._isPreviewActive(), true, 'Music slider while paused must activate preview');
  assert.ok(eng.timer !== null, 'Scheduler must run during music preview in pause menu');

  await new Promise((r) => setTimeout(r, 110));
  assert.equal(eng._isPreviewActive(), false, 'Music preview must expire automatically');
  assert.equal(eng.timer, null, 'Scheduler must stop automatically after pause preview ends');

  // SFX volume slider plays debounced test tone even while paused, respects 120ms debounce
  let previewCount = 0;
  const origSfxTone = eng._sfxTone.bind(eng);
  eng._sfxTone = (...args) => {
    previewCount += 1;
    return origSfxTone(...args);
  };
  eng.setSfxVolume(0.7, { preview: true });
  eng.setSfxVolume(0.75, { preview: true }); // within 120ms debounce -> skipped
  assert.equal(previewCount, 1, `SFX slider must debounce preview tone within 120ms, got ${previewCount}`);

  eng.destroy();
});

test('Audio Redesign Ticket 05: RU SFX copy uses «Эффекты», guideKeys documents M, and ADR-0009 documents #mute-btn', () => {
  const ru = JSON.parse(readFileSync(path.resolve('public/play/i18n/ru.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.resolve('public/play/i18n/en.json'), 'utf8'));
  assert.equal(ru.soundOn, 'Эффекты: ВКЛ');
  assert.equal(ru.soundOff, 'Эффекты: ВЫКЛ');
  assert.equal(en.soundOn, 'SFX: ON');
  assert.equal(en.soundOff, 'SFX: OFF');
  assert.ok(ru.guideKeys.includes('<code>M</code>'), 'RU guideKeys must document M hotkey');
  assert.ok(en.guideKeys.includes('<code>M</code>'), 'EN guideKeys must document M hotkey');
  assert.ok(ru.audioToastMuted && ru.audioToastUnmuted && en.audioToastMuted && en.audioToastUnmuted);

});

// =========================================================================
// AUDIO REDESIGN — TICKET 04: MIX, TIMBRES, STEREO, BPM DELAY & NOISE OFFSET
// =========================================================================
test('Audio Redesign Ticket 04: BPM-synced delay times, urgentSwap delay flush, 2s noise buffer with random offsets, and SFX/stinger LPF', () => {
  // 1. BPM-synced ping-pong delay computes exact 1/8 and dotted-1/8 times
  const d120 = computeDelayTimesForBpm(120);
  assert.ok(Math.abs(d120.left - 0.25) < 0.001, `At 120 BPM 1/8 delay must be 0.25s, got ${d120.left}`);
  assert.ok(Math.abs(d120.right - 0.375) < 0.001, `At 120 BPM dotted-1/8 delay must be 0.375s, got ${d120.right}`);

  const d152 = computeDelayTimesForBpm(152);
  assert.ok(d152.left < d120.left && d152.right < d120.right, 'Higher BPM must shorten ping-pong delay times');

  // 2. Graph creates >= 2.0s noise buffer, SFX/stinger lowpass filters (4.5-6.0 kHz), non-bass HPF, and lounge cutoff in 5.5-7.5 kHz
  const startedOffsets = [];
  const baseMock = createMockAudioContext({ initialState: 'running' });
  class OffsetTrackingAC extends baseMock.Ctor {
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start(when, offset = 0, duration) {
          startedOffsets.push({ when, offset, duration });
        },
        stop() {},
      };
    }
  }
  const eng = new SoundEngine({ audioContextCtor: OffsetTrackingAC, storage: null, doc: null });
  eng.unlock();
  eng._stopScheduler();

  assert.ok(eng.noiseBuffer.duration >= 1.99, `Noise buffer must be ~2s, got ${eng.noiseBuffer.duration}s`);
  assert.ok(eng.sfxFilter && eng.sfxFilter.type === 'lowpass', 'sfxBus must have a warm lowpass filter');
  assert.ok(eng.sfxFilter.frequency.value >= 4500 && eng.sfxFilter.frequency.value <= 6000, `sfxFilter must be 4.5-6.0kHz, got ${eng.sfxFilter.frequency.value}`);
  assert.ok(eng.stingerFilter && eng.stingerFilter.type === 'lowpass', 'stingerBus must have a warm lowpass filter');
  assert.ok(eng.stingerFilter.frequency.value >= 4500 && eng.stingerFilter.frequency.value <= 6000, `stingerFilter must be 4.5-6.0kHz, got ${eng.stingerFilter.frequency.value}`);

  // Lounge scenes (retro, map) open cutoff into 5.5-7.5 kHz so brushes keep air
  eng.setMood({ mode: 'campaign', retro: true });
  eng.currentScene = 'retro';
  const retroTargets = eng._computeBusTargets();
  assert.ok(retroTargets.targetCutoff >= 5500 && retroTargets.targetCutoff <= 7500, `retro cutoff must be 5.5-7.5kHz, got ${retroTargets.targetCutoff}`);

  eng.setMood({ mode: 'run', runPhase: 'map', retro: false });
  eng.currentScene = 'map';
  const mapTargets = eng._computeBusTargets();
  assert.ok(mapTargets.targetCutoff >= 5500 && mapTargets.targetCutoff <= 7500, `map cutoff must be 5.5-7.5kHz, got ${mapTargets.targetCutoff}`);

  // Multiple hi-hat hits start at varied randomized offsets (not stuck at 0)
  for (let i = 0; i < 8; i++) eng._hat(i * 0.1, 0.05, false);
  const uniqueOffsets = new Set(startedOffsets.map((e) => Number(e.offset.toFixed(4))));
  assert.ok(uniqueOffsets.size >= 4, `Noise hits must use randomized offsets, got ${uniqueOffsets.size} unique offsets`);

  // Urgent swap into boss replaces delay chain cleanly: old return fades to 0 and fresh chain starts at 142 BPM (F11)
  const oldDelayRet = eng.delayReturnGain;
  const oldDelayFb = eng.delayFb;
  eng.setMood({ mode: 'boss', bossPhase: 1 });
  assert.ok(Math.abs(eng.delayL.delayTime.value - computeDelayTimesForBpm(142).left) < 0.005, 'Boss urgentSwap must sync delayL to 142 BPM');
  assert.notEqual(eng.delayReturnGain, oldDelayRet, 'urgentSwap must replace delay chain with a fresh silent buffer');
  assert.equal(oldDelayFb.gain.value, 0, 'Old delay feedback must be zeroed immediately on urgentSwap');
  assert.equal(oldDelayRet.gain.value, 0, 'Old delay return must fade to 0 on urgentSwap');

  eng.destroy();
});

// =========================================================================
// AUDIO REDESIGN — TICKET 06: AUDIO.MD DOC HYGIENE & GLOSSARY ALIGNMENT
// =========================================================================
test('Audio Redesign Review: tab hide cancels pending scheduled cues even if tab returns before delay, and dead bounce case is removed', async () => {
  const soundSrc = readFileSync(path.resolve('public/play/sound.js'), 'utf8');
  assert.equal(soundSrc.includes("case 'bounce'"), false, 'Dead bounce case must be removed from sound.js');

  let hidden = false;
  const visListeners = [];
  const doc = {
    get hidden() { return hidden; },
    addEventListener(ev, fn) { if (ev === 'visibilitychange') visListeners.push(fn); },
    removeEventListener() {},
  };
  const mock = createMockAudioContext({ initialState: 'running' });
  const eng = new SoundEngine({ audioContextCtor: mock.Ctor, storage: null, doc });
  eng.unlock();
  eng._stopScheduler();

  // Schedule a delayed cue, then hide tab and return BEFORE the delay elapses
  eng.scheduleCue('boss_super_ready', 50, { tag: 'turn' });
  hidden = true;
  for (const fn of visListeners) fn();
  hidden = false;
  for (const fn of visListeners) fn();

  await new Promise((r) => setTimeout(r, 80));
  assert.equal(
    eng._recentCues.some((c) => c.kind === 'boss_super_ready'),
    false,
    'Pending cue scheduled before tab hide must remain cancelled even if tab returns before delay',
  );
  eng.destroy();
});

test('Audio Redesign Review (F2/F3): lookahead reversal before downbeat cancels future retro voices & restores workshop flat', () => {
  const mock = createMockAudioContext({ initialState: 'running', supportCancelAndHold: true });
  const eng = new SoundEngine({ audioContextCtor: mock.Ctor, storage: null, doc: null });
  eng.setMood({ mode: 'campaign', act: 1, stage: 1, retro: false });
  eng.unlock();
  eng._stopScheduler();

  // Step 16 due in 120ms (inside 160ms lookahead) on an already-running scheduler
  const ac = mock.getInstance();
  ac.currentTime = 1.00;
  eng.stepIndex = 16;
  eng.setMood({ mode: 'campaign', act: 1, stage: 1, retro: true });
  eng._stopScheduler();
  eng.nextNoteTime = 1.12;
  eng._schedule();

  // Audible scene is STILL workshop; future retro transition is staged & cancellable
  assert.equal(eng.currentScene, 'workshop');
  assert.equal(eng.pendingScene, 'retro');
  assert.ok(eng._scheduledTransition && eng._scheduledTransition.toScene === 'retro');
  assert.ok(eng._scheduledTransition.voiceGains.length > 0, 'Future retro voices must be registered for cancellation');
  const futureGains = eng._scheduledTransition.voiceGains.map((v) => v.gain);

  // Also verify F3 anchor: musicBus.gain scheduled an anchor setValueAtTime at 1.12 before ramping to retro
  const anchorAtDownbeat = eng.musicBus.gain.events.some((e) => e.op === 'set' && Math.abs(e.t - 1.12) < 0.001 && Math.abs(e.v - 1.32) < 0.01);
  assert.equal(anchorAtDownbeat, true, 'Future ramp at 1.12 must be anchored at 1.12 with pre-ramp value 1.32');

  // Reversal BEFORE downbeat (ac.currentTime = 1.04 < 1.12)
  ac.currentTime = 1.04;
  eng.setMood({ mode: 'campaign', act: 1, stage: 2, retro: false });
  assert.equal(eng._scheduledTransition, null);
  assert.equal(eng.currentScene, 'workshop');
  assert.equal(eng.pendingScene, null);
  assert.equal(eng.tempo, eng._resolveTargetTempo('workshop'));
  assert.ok(futureGains.every((g) => g.value === 0), 'Every pre-scheduled future retro voice gain must be muted to 0');

  // Advance past the original downbeat boundary -> workshop stays active, zero retro bleed
  ac.currentTime = 1.20;
  eng._schedule();
  assert.equal(eng.currentScene, 'workshop');
  assert.equal(eng.pendingScene, null);
  eng.destroy();
});

test('Audio Redesign Review (F4/F5): untrusted clicks/settings never create AudioContext; suspension re-arms gesture recovery and drops stale cues', async () => {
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
  const mock = createMockAudioContext({ initialState: 'running' });
  const eng = new SoundEngine({ audioContextCtor: mock.Ctor, storage: null, doc });
  eng.bindUnlock(doc);

  // F5: Untrusted / synthetic calls before any trusted gesture must NOT create AudioContext
  for (const fn of listeners.get('click') || []) fn({ isTrusted: false });
  eng.playClick();
  eng.setMusicVolume(0.5, { preview: true });
  eng.setSfxVolume(0.4, { preview: true });
  eng.toggleMasterMute();
  eng.toggleMasterMute();
  eng.toggleSfx();
  eng.toggleSfx();
  eng.toggleMusic();
  eng.toggleMusic();
  assert.equal(mock.calls.constructed, 0, 'Pre-unlock controls and untrusted events must never create AudioContext');
  assert.equal(eng.unlocked, false);
  assert.equal(eng.musicVolume, 0.5, 'Preferences must still update cleanly before unlock');
  assert.equal(eng.sfxVolume, 0.4);

  // Trusted gesture unlocks graph
  for (const fn of listeners.get('pointerdown') || []) fn({ isTrusted: true });
  assert.equal(mock.calls.constructed, 1);
  assert.equal(eng.unlocked, true);
  assert.ok(eng.timer !== null);

  // F4: Later device suspension stops scheduler; stale playCue is dropped (NOT recorded!)
  const ac = mock.getInstance();
  ac._setState('suspended');
  assert.equal(eng.timer, null, 'Scheduler must stop on device suspension');
  eng.playCue('boss_hit');
  assert.equal(eng._recentCues.length, 0, 'Stale cue while suspended must be dropped without queueing');

  // Next trusted gesture re-runs resume via persistent bindUnlock listener and recovers running state
  let resolveRecovery;
  ac.resume = () => new Promise((r) => {
    resolveRecovery = () => {
      ac._setState('running');
      r();
    };
  });
  for (const fn of listeners.get('click') || []) fn({ isTrusted: true });
  // Gameplay click in same gesture fires playCue while resume promise is still settling
  eng.playCue('boss_hit');
  assert.equal(eng._recentCues.length, 0, 'Cue waits for running state rather than queuing on frozen clock');
  resolveRecovery();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(ac.state, 'running');
  assert.ok(eng.timer !== null, 'Scheduler must restart on recovery');
  assert.deepEqual(eng._recentCues.map((c) => c.kind), ['boss_hit'], 'Single fresh recovery cue plays once running');
  eng.destroy();
});

test('Audio Redesign Review (F6): boss_ko tail hold tracks audio clock and stays held across tab hide/suspend', async () => {
  let hidden = false;
  const visListeners = [];
  const doc = {
    get hidden() { return hidden; },
    addEventListener(ev, fn) { if (ev === 'visibilitychange') visListeners.push(fn); },
    removeEventListener() {},
  };
  const mock = createMockAudioContext({ initialState: 'running' });
  const eng = new SoundEngine({ audioContextCtor: mock.Ctor, storage: null, doc });
  eng.unlock();
  const ac = mock.getInstance();
  ac.currentTime = 0.08;
  eng.setMood({ mode: 'boss', bossPhase: 2 });
  eng.playCue('boss_ko');
  eng.setMood({ mode: 'boss', bossPhase: 2, twistComic: true, ended: true, outcome: 'won' });
  assert.equal(eng._hardStopped, true);

  // Hide tab while audio clock stays frozen at 0.08s
  hidden = true;
  for (const fn of visListeners) fn();
  assert.equal(ac.state, 'suspended');
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(eng._hardStopped, true, 'KO hold must NOT expire while tab is hidden and audio clock is frozen');

  // Return to tab with audio clock only at 0.18s (< 0.88s end time) -> twist must STILL be held!
  ac.currentTime = 0.18;
  hidden = false;
  for (const fn of visListeners) fn();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(eng._hardStopped, true, 'Twist must stay held after return until audio clock reaches KO tail');
  assert.equal(eng.timer, null);

  // Advance audio clock past 0.88s -> _tryReleaseKoHold cleanly starts twist!
  ac.currentTime = 0.90;
  eng._tryReleaseKoHold();
  assert.equal(eng._hardStopped, false);
  assert.equal(eng.currentScene, 'twist');
  assert.ok(eng.timer !== null);
  eng.destroy();
});

test('Audio Redesign Review (F9/F10/F12): audible-scene boss stingers, G7-safe Daily tension stabs, and zero-volume gating', () => {
  // F10: Daily tension stabs across all 16 bars never emit Bb over G7 (bar 0, 2, 4, 6, 8, 12)
  for (let bar = 0; bar < THEMES.daily.chords.length; bar++) {
    const chord = THEMES.daily.chords[bar];
    const stabNotes = getTensionStabNotes('daily', bar, chord);
    assert.equal(stabNotes.length, 3);
    const hasMajorThirdB = chord.some((n) => noteToMidi(n) % 12 === 11);
    if (hasMajorThirdB) {
      for (const sn of stabNotes) {
        assert.notEqual(noteToMidi(sn) % 12, 10, `Daily bar ${bar} tension stab must not emit Bb over chord ${chord.join(',')}, got ${sn}`);
      }
    }
  }

  // F9: Mid-bar bossPhase=2 while audible currentScene is still boss_p1 plays E Phrygian boss_super / boss_super_ready
  const mock = createMockAudioContext({ initialState: 'running' });
  const eng = new SoundEngine({ audioContextCtor: mock.Ctor, storage: null, doc: null });
  eng.setMood({ mode: 'boss', bossPhase: 1 });
  eng.unlock();
  eng._stopScheduler();
  eng.stepIndex = 3; // mid-bar
  eng.setMood({ mode: 'boss', bossPhase: 2 });
  assert.equal(eng.currentScene, 'boss_p1');
  assert.equal(eng.pendingScene, 'boss_p2');

  const playedFreqs = [];
  const origSfxTone = eng._sfxTone.bind(eng);
  eng._sfxTone = (freq, ...rest) => {
    playedFreqs.push(freq);
    return origSfxTone(freq, ...rest);
  };
  eng.playCue('boss_super');
  assert.deepEqual(playedFreqs, getStingerNotes('boss_super', { bossPhase: 1 }).map((n) => NOTES[n]), 'Mid-bar boss_super while boss_p1 is audible must play in E Phrygian');

  // F12: Zero sfxVolume skips cue synthesis & ducking; zero musicVolume stops scheduler and restarts when raised > 0
  eng.setMood({ mode: 'campaign', act: 1, stage: 1 });
  eng.setMusicVolume(0.8);
  assert.ok(eng.timer !== null);
  eng.setMusicVolume(0);
  assert.equal(eng.timer, null, 'musicVolume=0 must stop scheduler');
  eng.setMusicVolume(0.5);
  assert.ok(eng.timer !== null, 'Raising musicVolume above 0 must restart scheduler');

  eng.setSfxVolume(0);
  const duckEventsBefore = eng.stingerDuckGain.gain.events.length;
  const microEventsBefore = eng.sfxMicroDuckGain.gain.events.length;
  eng.playCue('retro');
  eng.playCue('good');
  eng.playClick();
  assert.equal(eng.stingerDuckGain.gain.events.length, duckEventsBefore, 'sfxVolume=0 must NOT duck music via stingerDuckGain');
  assert.equal(eng.sfxMicroDuckGain.gain.events.length, microEventsBefore, 'sfxVolume=0 must NOT micro-duck music via sfxMicroDuckGain');
  eng.destroy();
});

test('Audio Redesign Review (F15): readable storage with QuotaExceededError on setItem retains in-memory fallback for both empty and pre-populated stores', () => {
  // Case A: Empty readable store whose setItem always throws QuotaExceededError
  const emptyQuotaStore = {
    getItem() { return null; },
    setItem() {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    },
  };
  saveAudioPrefs(true, false, emptyQuotaStore);
  saveAudioMix({ masterMuted: true, musicVolume: 0.4, sfxVolume: 0.25 }, emptyQuotaStore);
  assert.deepEqual(loadAudioPrefs(emptyQuotaStore), { sfx: true, music: false });
  assert.deepEqual(loadAudioMix(emptyQuotaStore), { masterMuted: true, musicVolume: 0.4, sfxVolume: 0.25 });

  // Case B: Pre-populated readable store whose setItem fails, then later recovers
  const backing = new Map([
    [AUDIO_STORAGE_KEY, JSON.stringify({ sfx: true, music: true })],
    [AUDIO_MIX_STORAGE_KEY, JSON.stringify({ masterMuted: false, musicVolume: 1, sfxVolume: 1 })],
  ]);
  let failWrites = true;
  const flakyStore = {
    getItem(k) { return backing.has(k) ? backing.get(k) : null; },
    setItem(k, v) {
      if (failWrites) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      backing.set(k, String(v));
    },
  };
  saveAudioPrefs(false, true, flakyStore);
  saveAudioMix({ masterMuted: false, musicVolume: 0.65, sfxVolume: 0.35 }, flakyStore);
  assert.deepEqual(loadAudioPrefs(flakyStore), { sfx: false, music: true }, 'Failed write must prefer in-memory prefs over stale stored value');
  assert.deepEqual(loadAudioMix(flakyStore), { masterMuted: false, musicVolume: 0.65, sfxVolume: 0.35 }, 'Failed write must prefer in-memory mix over stale stored value');

  // Once writes succeed again, store takes over cleanly with ADR-0002 key separation intact
  failWrites = false;
  saveAudioPrefs(true, true, flakyStore);
  saveAudioMix({ masterMuted: false, musicVolume: 0.8, sfxVolume: 0.9 }, flakyStore);
  assert.deepEqual(JSON.parse(backing.get(AUDIO_STORAGE_KEY)), { sfx: true, music: true });
  assert.deepEqual(JSON.parse(backing.get(AUDIO_MIX_STORAGE_KEY)), { masterMuted: false, musicVolume: 0.8, sfxVolume: 0.9 });
  assert.deepEqual(loadAudioPrefs(flakyStore), { sfx: true, music: true });
  assert.deepEqual(loadAudioMix(flakyStore), { masterMuted: false, musicVolume: 0.8, sfxVolume: 0.9 });
});

test('T06 Astra Review F7: predictActionContextPreview preserves sameBoard=true and 172k cap on same-stage Tornado defeat', () => {
  const S = GAME_RULES.makeLevelState(11, 5, { rand: () => 0.5 });
  S.turn = 0;
  S.hoursLeft = 1;
  S.shelf.retroChips = [];
  S.stack = [
    { id: 'b1', kind: 'brief', label: 'Brief', tokensK: 80 },
    { id: 'b2', kind: 'logs', label: 'Logs', tokensK: 80, noise: true },
  ];
  S.contextK = 160;
  S.tokens = 160;
  S.zone = GAME_RULES.getContextZone(160);
  const legal = GAME_RULES.actions(S);
  const bigCard = legal.find((a) => a.id === 'prototype' || a.id === 'implement' || a.id === 'diagnose');
  assert.ok(bigCard, 'Expected a legal heavy card on Stage 6');
  const preview = CODEX_MOD.predictActionContextPreview(GAME_RULES, S, bigCard.id);
  assert.ok(preview, 'Preview must be produced');
  assert.equal(preview.sameBoard, true, 'Same-stage defeat must keep sameBoard=true');
  assert.equal(preview.nextStatus, 'lost', '0h Tornado must predict lost status');
  assert.equal(preview.nextK, 172, `Capped Tornado must predict 172k (not >172k), got ${preview.nextK}`);
  assert.equal(preview.zone, 'dumb', `Capped Tornado zone must be dumb, got ${preview.zone}`);
  // Execute real rules.apply and assert exact parity
  const clone = structuredClone(S);
  GAME_RULES.apply(clone, { ...bigCard });
  assert.equal(clone.contextK, preview.nextK, 'Real rules.apply contextK must match preview.nextK (172k)');
});

test('Matt portrait poke arc: 30 bilingual jokes, 5 stages, editorial/no-spoiler gate, and updated Overtime loop hint', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // Legacy boss_poke_* keys removed
  for (const oldKey of ['boss_poke_stamp', 'boss_poke_bark_early', 'boss_poke_bark_late', 'boss_poke_1', 'boss_poke_2', 'boss_poke_3', 'boss_poke_4']) {
    assert.equal(ru[oldKey], undefined, `Legacy RU key ${oldKey} must be removed`);
    assert.equal(en[oldKey], undefined, `Legacy EN key ${oldKey} must be removed`);
  }

  const spoilerRe = /арен|файтинг|плащ|злодей|секретн\w*\s+босс|тёмн\w*\s+мэтт|снимаю очки|arena|fighter|villain|cloak|dark matt|secret boss|glasses coming off/i;
  const stampForbiddenRe = /пасхалк|easter egg|\/\s*5|\/\s*30/i;
  const ruForbiddenRe = /ментор|покок|\bты\s+(прошёл|забыл|сделал|выбрал|успел|попал|очистил|закрыл|ждал|победил)\b/i;

  for (let stage = 1; stage <= 5; stage += 1) {
    const ruStamp = ru[`matt_poke_stamp_${stage}`];
    const enStamp = en[`matt_poke_stamp_${stage}`];
    const ruBark = ru[`matt_poke_bark_${stage}`];
    const enBark = en[`matt_poke_bark_${stage}`];
    assert.equal(typeof ruStamp, 'string', `Missing RU matt_poke_stamp_${stage}`);
    assert.equal(typeof enStamp, 'string', `Missing EN matt_poke_stamp_${stage}`);
    assert.equal(typeof ruBark, 'string', `Missing RU matt_poke_bark_${stage}`);
    assert.equal(typeof enBark, 'string', `Missing EN matt_poke_bark_${stage}`);
    assert.equal(stampForbiddenRe.test(ruStamp), false, `RU stamp ${stage} must not bait unlock: ${ruStamp}`);
    assert.equal(stampForbiddenRe.test(enStamp), false, `EN stamp ${stage} must not bait unlock: ${enStamp}`);
    assert.ok(ruBark.length <= 45, `RU matt_poke_bark_${stage} > 45 (${ruBark.length}): ${ruBark}`);
    assert.ok(enBark.length <= 45, `EN matt_poke_bark_${stage} > 45 (${enBark.length}): ${enBark}`);
    assert.equal(spoilerRe.test(ruBark), false, `RU bark ${stage} leaked boss spoiler: ${ruBark}`);
    assert.equal(spoilerRe.test(enBark), false, `EN bark ${stage} leaked boss spoiler: ${enBark}`);
  }

  const ruLines = new Set();
  const enLines = new Set();
  for (let i = 1; i <= 30; i += 1) {
    const key = `matt_poke_${i}`;
    const ruText = ru[key];
    const enText = en[key];
    assert.equal(typeof ruText, 'string', `Missing RU ${key}`);
    assert.equal(typeof enText, 'string', `Missing EN ${key}`);
    assert.ok(ruText.length <= 120, `RU ${key} > 120 (${ruText.length}): ${ruText}`);
    assert.ok(enText.length <= 120, `EN ${key} > 120 (${enText.length}): ${enText}`);
    assert.equal(spoilerRe.test(ruText), false, `RU ${key} leaked boss/arena spoiler: ${ruText}`);
    assert.equal(spoilerRe.test(enText), false, `EN ${key} leaked boss/arena spoiler: ${enText}`);
    assert.equal(ruForbiddenRe.test(ruText), false, `RU ${key} hit forbidden word/gendered form: ${ruText}`);
    ruLines.add(ruText);
    enLines.add(enText);
  }
  assert.equal(ruLines.size, 30, 'All 30 RU matt_poke jokes must be unique');
  assert.equal(enLines.size, 30, 'All 30 EN matt_poke jokes must be unique');

  // Overtime loop hint must point to Ship Week instead of portrait poking
  assert.equal(/портрет|нажать|тык/i.test(ru.run_map_intro_loop), false, `RU run_map_intro_loop still hints portrait: ${ru.run_map_intro_loop}`);
  assert.equal(/portrait|pok/i.test(en.run_map_intro_loop), false, `EN run_map_intro_loop still hints portrait: ${en.run_map_intro_loop}`);
  assert.ok(ru.run_map_intro_loop.includes('Недели до прода'), `RU run_map_intro_loop should reference Ship Week: ${ru.run_map_intro_loop}`);
  assert.ok(en.run_map_intro_loop.includes('Ship Week'), `EN run_map_intro_loop should reference Ship Week: ${en.run_map_intro_loop}`);
  assert.ok(ru.run_map_intro_loop.length <= 110, `RU run_map_intro_loop > 110 (${ru.run_map_intro_loop.length})`);
  assert.ok(en.run_map_intro_loop.length <= 110, `EN run_map_intro_loop > 110 (${en.run_map_intro_loop.length})`);
});

// =========================================================================
// Ship Week v2 — Ticket 01: Contracts (ADR 0010) & Mode Policy Isolation
// =========================================================================

test('Ship Week v2 T01 (Slice 1): S.mode, MODE_POLICIES, getModePolicy(S), and boss-only Clean Run', () => {
  const { MODE_POLICIES, getModePolicy, evaluateOutcomeTrophies } = RULES_MOD;
  assert.ok(MODE_POLICIES && MODE_POLICIES.ship_week_v2 && MODE_POLICIES.roguelite_v1, 'MODE_POLICIES must export ship_week_v2 and roguelite_v1');
  assert.equal(typeof getModePolicy, 'function', 'getModePolicy must be exported from rules.js');
  assert.equal(GAME_RULES.getModePolicy, getModePolicy, 'GAME_RULES must expose getModePolicy');
  assert.equal(GAME_RULES.MODE_POLICIES, MODE_POLICIES, 'GAME_RULES must expose MODE_POLICIES');

  const expectedShipWeek = {
    hasRepoHealth: false,
    hasRankAndScore: false,
    hasLenaCaprices: false,
    hasDenisShortcuts: false,
    hasStageIncidents: false,
    allowReviewPush: false,
    independentGlossaryCheck: true,
    focusedTable: true,
    declarativeForecast: true,
    retroMode: 'campaign_interceptors',
    twoStepDiagnose: true,
    directWayfinderBranchCards: true,
    epilogueMode: 'two_resource_3_archetypes',
    steppedAct2Badges: true,
  };
  const expectedRoguelite = {
    hasRepoHealth: true,
    hasRankAndScore: true,
    hasLenaCaprices: true,
    hasDenisShortcuts: true,
    hasStageIncidents: true,
    allowReviewPush: true,
    independentGlossaryCheck: false,
    focusedTable: false,
    declarativeForecast: false,
    retroMode: 'roguelite_slots',
    twoStepDiagnose: false,
    directWayfinderBranchCards: true,
    epilogueMode: 'roguelite_4_archetypes',
    steppedAct2Badges: false,
  };
  for (const [k, v] of Object.entries(expectedShipWeek)) {
    assert.equal(MODE_POLICIES.ship_week_v2[k], v, `ship_week_v2.${k} must be ${v}`);
  }
  for (const [k, v] of Object.entries(expectedRoguelite)) {
    assert.equal(MODE_POLICIES.roguelite_v1[k], v, `roguelite_v1.${k} must be ${v}`);
  }

  const rng = () => 0.5;
  const sCamp = GAME_RULES.makeCampaignState(11, { rand: rng }, { hideBadgesFromAct1: true });
  const sPrac = GAME_RULES.makeLevelState(11, 3, { rand: rng }, { hideBadgesFromAct1: true });
  const sRun = GAME_RULES.makeRunState(11, { rand: rng });
  const sDaily = GAME_RULES.makeDailyState('2026-06-15', { rand: rng });
  const sBoss = GAME_RULES.makeBossState(11, { rand: rng }, { hideBadgesFromAct1: true });

  assert.equal(sCamp.mode, 'campaign');
  assert.equal(sPrac.mode, 'campaign');
  assert.equal(sRun.mode, 'run');
  assert.equal(sDaily.mode, 'daily');
  assert.equal(sBoss.mode, 'boss');

  assert.equal(getModePolicy(sCamp), MODE_POLICIES.ship_week_v3);
  assert.equal(getModePolicy(sPrac), MODE_POLICIES.ship_week_v3);
  assert.equal(getModePolicy(sRun), MODE_POLICIES.roguelite_v1);
  assert.equal(getModePolicy(sDaily), MODE_POLICIES.roguelite_v1);
  assert.equal(getModePolicy(sBoss), MODE_POLICIES.roguelite_v1);

  // observe(S) and getViewModel(S) propagate explicit mode & policy
  assert.equal(observe(sCamp).mode, 'campaign');
  assert.equal(observe(sCamp).policy.hasRepoHealth, false);
  assert.equal(observe(sRun).mode, 'run');
  assert.equal(observe(sRun).policy.hasRepoHealth, true);
  assert.equal(getViewModel(sCamp, 'en').mode, 'campaign');
  assert.equal(getViewModel(sCamp, 'en').policy.focusedTable, true);
  assert.equal(getViewModel(sBoss, 'en').mode, 'boss');
  assert.equal(getViewModel(sBoss, 'en').policy.hasRepoHealth, true);

  // Clean Run (hardcoreQualified / no_badges_clear) is strictly bound to S.mode === 'boss'
  assert.equal(sCamp.hardcoreQualified, false, 'Campaign must not qualify for Clean Run');
  assert.equal(sPrac.hardcoreQualified, false, 'Practice must not qualify for Clean Run');
  assert.equal(sRun.hardcoreQualified, false, 'Free Run must not qualify for Clean Run');
  assert.equal(sDaily.hardcoreQualified, false, 'Daily Grill must not qualify for Clean Run');
  assert.equal(sBoss.hardcoreQualified, true, 'Dark Matt with hideBadgesFromAct1=true must qualify for Clean Run');

  assert.equal(getViewModel(sCamp, 'en').campaign.hardcoreQualified, false);
  assert.equal(getViewModel(sBoss, 'en').boss.hardcoreQualified, true);

  // evaluateOutcomeTrophies awards no_badges_clear ONLY on boss win, never on campaign win
  const campWinView = {
    mode: 'campaign',
    status: 'won',
    resources: { hoursLeft: 4 },
    campaign: { practiceMode: false, hardcoreQualified: true },
    run: { active: false },
    daily: { active: false },
    boss: null,
  };
  const bossWinView = {
    mode: 'boss',
    status: 'won',
    resources: { repoHealth: 100, hoursLeft: 0 },
    campaign: { practiceMode: false, hardcoreQualified: false },
    run: { active: false },
    daily: { active: false },
    boss: { active: true, hardcoreQualified: true, vibecodeClicks: 0 },
  };
  assert.equal(evaluateOutcomeTrophies(campWinView, {}).includes('no_badges_clear'), false, 'Campaign win must NOT award no_badges_clear');
  assert.equal(evaluateOutcomeTrophies(bossWinView, {}).includes('no_badges_clear'), true, 'Boss Clean Run win MUST award no_badges_clear');
});

test('Ship Week v2 T01 (Slice 2): frozen S.repoHealth=S.stability=100 in ship_week_v2, hidden from view.resources/HUD/end, R19 intact, and clean Practice start (0 guardrails)', () => {
  const rng = () => 0.5;
  // 1. Practice Mode starts every stage with 0 preloaded Env Guardrails
  for (let idx = 0; idx < 10; idx += 1) {
    const sp = GAME_RULES.makeLevelState(11, idx, { rand: rng });
    assert.equal(sp.mode, 'campaign');
    assert.equal(sp.campaignVersion, 3);
    assert.equal(sp.campaignStart, idx + 1);
    assert.ok(sp.project.materials.some(x => x.id === sp.mission.briefId));
    assert.equal(sp.stagesCleared,0);
    assert.equal(sp.future.length,9-idx);
    assert.equal(getViewModel(sp,'ru').campaign.totalStages,10);
    if (idx===5) assert.ok(sp.mission.auth.task);
    if (idx===6) assert.ok(sp.mission.billing);
    if (idx===9) assert.ok(sp.mission.release);
    assert.deepEqual(sp.shelf.retroChips, [], `Practice Stage ${idx + 1} must start with 0 preloaded Env Guardrails`);
    assert.deepEqual(sp.shelf.collectedRetroChips, [], `Practice Stage ${idx + 1} collectedRetroChips must be empty`);
    assert.deepEqual(sp.repo.retroChips, [], `Practice Stage ${idx + 1} repo.retroChips must be empty`);
  }

  // 2. Frozen S.repoHealth = S.stability = 100 in ship_week_v2 (mistakes, Tornado, debt skip never reduce it, never lose by repoHealth)
  const sCamp = GAME_RULES.makeCampaignState(11, { rand: rng });
  assert.equal(sCamp.repoHealth, 100);
  assert.equal(sCamp.stability, 100);
  // Repeat mistake on Stage 1 (burns hours, never drops repoHealth)
  GAME_RULES.apply(sCamp, { id: 'to-spec' });
  GAME_RULES.apply(sCamp, { id: 'to-spec' });
  assert.equal(sCamp.rolledBack, false);
  assert.equal(sCamp.repoHealth, 100, 'Repeated mistake in ship_week_v2 must keep S.repoHealth === 100');
  assert.equal(sCamp.stability, 100, 'Repeated mistake in ship_week_v2 must keep S.stability === 100');

  // Tactical Tornado in practice (ship_week_v2) keeps repoHealth = stability = 100
  const sTorn = GAME_RULES.makeLevelState(7, 4, { rand: rng });
  sTorn.stack = [{ id: 'big', kind: 'logs', label: 'Logs', tokensK: 138, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
  sTorn.contextK = 138;
  sTorn.mission.jargonFog = false;
  sTorn.mission.jargonCleared = true;
  GAME_RULES.apply(sTorn, { id: 'grill' });
  assert.equal(sTorn.lastNotice, 'tacticalTornado');
  assert.equal(sTorn.repoHealth, 100, 'Tactical Tornado in ship_week_v2 must keep repoHealth frozen at 100');
  assert.equal(sTorn.stability, 100, 'Tactical Tornado in ship_week_v2 must keep stability frozen at 100');
  assert.equal(GAME_RULES.status(sTorn), 'playing', 'ship_week_v2 must not lose by repoHealth');

  // Even if repoHealth were externally mutated to 0 on a ship_week_v2 state, status() does not trigger repoHealth defeat
  const sForced = GAME_RULES.makeCampaignState(11, { rand: rng });
  sForced.repoHealth = 0;
  sForced.stability = 0;
  assert.equal(GAME_RULES.status(sForced), 'playing', 'ship_week_v2 status() must ignore repoHealth <= 0');

  // 3. view.resources omits repoHealth / maxRepoHealth in ship_week_v2, keeps them in roguelite_v1
  const vmCamp = getViewModel(sCamp, 'en');
  const vmPrac = getViewModel(sTorn, 'en');
  const sRun = GAME_RULES.makeRunState(11, { rand: rng });
  const vmRun = getViewModel(sRun, 'en');
  const sDaily = GAME_RULES.makeDailyState('2026-06-15', { rand: rng });
  const vmDaily = getViewModel(sDaily, 'en');

  assert.equal('repoHealth' in vmCamp.resources, false, 'ship_week_v2 campaign view.resources must hide repoHealth');
  assert.equal('maxRepoHealth' in vmCamp.resources, false, 'ship_week_v2 campaign view.resources must hide maxRepoHealth');
  assert.equal('repoHealth' in vmPrac.resources, false, 'ship_week_v2 practice view.resources must hide repoHealth');
  assert.equal(vmRun.resources.repoHealth, 100, 'roguelite_v1 Free Run view.resources must keep repoHealth');
  assert.equal(vmDaily.resources.repoHealth, 100, 'roguelite_v1 Daily Grill view.resources must keep repoHealth');

});

test('Ship Week v2 T01 (Slice 3): CAMPAIGN_STAGE_SLOTS (99h), buildCampaignStage, CAMPAIGN_SCENARIO_TEXT_OVERRIDES, and untouched roguelite_v1 layer', () => {
  const { CAMPAIGN_STAGE_SLOTS, CAMPAIGN_SCENARIO_TEXT_OVERRIDES, buildCampaignStage } = SCENARIOS_MOD;
  assert.ok(Array.isArray(CAMPAIGN_STAGE_SLOTS) && CAMPAIGN_STAGE_SLOTS.length === 10, 'CAMPAIGN_STAGE_SLOTS must define 10 stages');
  assert.equal(typeof buildCampaignStage, 'function', 'buildCampaignStage must be exported from scenarios.js');
  assert.ok(CAMPAIGN_SCENARIO_TEXT_OVERRIDES && CAMPAIGN_SCENARIO_TEXT_OVERRIDES['pay-split-proto'], 'CAMPAIGN_SCENARIO_TEXT_OVERRIDES must cover pay-split-proto');

  // 1. Exact 99h budget curve and startTokens from spec §6.5
  const budgets = CAMPAIGN_STAGE_SLOTS.map((s) => s.hoursBudget);
  const tokens = CAMPAIGN_STAGE_SLOTS.map((s) => s.startTokens);
  assert.deepEqual(budgets, [12, 7, 6, 13, 5, 9, 8, 8, 12, 19], 'CAMPAIGN_STAGE_SLOTS hoursBudget must match §6.5');
  assert.equal(budgets.reduce((a, b) => a + b, 0), 99, 'CAMPAIGN_STAGE_SLOTS total budget must be 99h');
  assert.deepEqual(tokens, [24, 26, 86, 96, 80, 76, 76, 78, 98, 96], 'CAMPAIGN_STAGE_SLOTS startTokens must match §6.5');

  // 2. Existing roguelite_v1 STAGE_SLOTS remains completely unchanged (92h curated / original slot defaults)
  assert.deepEqual(STAGE_SLOTS.map((s) => s.hoursBudget), [11, 6, 6, 12, 12, 6, 12, 7, 12, 18], 'roguelite_v1 STAGE_SLOTS hoursBudget must remain untouched');
  assert.deepEqual(STAGE_SLOTS.map((s) => s.startTokens), [12, 26, 86, 96, 102, 66, 76, 78, 124, 96], 'roguelite_v1 STAGE_SLOTS startTokens must remain untouched');
  assert.equal(GAME_RULES.DUEL_RULESET_VERSION, 2, 'DUEL_RULESET_VERSION must remain 2');

  // 3. buildCampaignStage normalizes any rotated scenario to slot invariants with 0 complications & 0k jitter in campaign
  const byId = new Map(SCENARIO_POOL.map((sc) => [sc.id, sc]));
  const tierCfg = { totalStages: 10, extraHours: 0, tokenJitter: 8 };
  const rng = () => 0.99;

  // Stage 1: 24k single working block
  const m1 = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[0], byId.get('pay-checkout-setup'), tierCfg, rng, { campaignRunCount: 0 });
  assert.equal(m1.startTokens, 24);
  assert.equal(m1.hoursBudget, 12);
  assert.equal(m1.complications.length, 0);

  // Stage 2: 2 tickets (preloaded own ticket + foreign chaos) + Denis bait
  const m2 = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[1], byId.get('wh-storm-triage'), tierCfg, rng, { campaignRunCount: 1 });
  assert.equal(m2.hoursBudget, 7);
  assert.equal(m2.multiTicket, true);
  assert.equal(m2.preloadedOwnTicket, true);
  assert.equal(m2.denisDecoy, 'triage-own-tickets');
  assert.equal(m2.complications.length, 0);

  // Stage 3: twoStepDiagnose + baseTokens 18
  const m3 = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[2], byId.get('wh-flaky-bug'), tierCfg, rng, { campaignRunCount: 2 });
  assert.equal(m3.twoStepDiagnose, true);
  assert.equal(m3.diagnoseStepTokens, 18);
  assert.equal(m3.startTokens, 86);

  // Stage 4 rotated pay-split-proto normalized to 48k(N)+24k(N)+24k(W)=96k with override labels
  const m4Rot = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[3], byId.get('pay-split-proto'), tierCfg, rng, { campaignRunCount: 2 });
  assert.equal(m4Rot.startTokens, 96);
  assert.equal(m4Rot.hoursBudget, 13);
  assert.deepEqual(m4Rot.startStack.map((b) => [b.tokensK, b.noise]), [[48, true], [24, true], [24, false]]);

  // Stage 5 strictly pinned to offRepo (lena-pitch-offrepo, no externalUnknown) even if passed an in-repo scenario
  const m5 = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[4], byId.get('pay-3ds-research'), tierCfg, rng, { campaignRunCount: 3 });
  assert.equal(m5.scenarioId, 'lena-pitch-offrepo');
  assert.equal(m5.offRepo, true);
  assert.equal(m5.externalUnknown, false);
  assert.equal(m5.jargonFog, true);
  assert.equal(m5.startTokens, 80);
  assert.equal(m5.hoursBudget, 5);

  // Stage 6: externalUnknown + mudDebt + 76k non-noise blocks (42k W + 34k W)
  const m6 = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[5], byId.get('db-legacy-monolith'), tierCfg, rng, { campaignRunCount: 1 });
  assert.equal(m6.externalUnknown, true);
  assert.equal(m6.mudDebt, true);
  assert.equal(m6.startTokens, 76);
  assert.equal(m6.hoursBudget, 9);
  assert.deepEqual(m6.startStack.map((b) => [b.tokensK, b.noise]), [[42, false], [34, false]]);

  // Stage 7: inplace destination + 8h even on spec-destination rotated scenario
  const m7 = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[6], byId.get('pay-multicurrency-map'), tierCfg, rng, { campaignRunCount: 2 });
  assert.equal(m7.wayfinderConfig.destination, 'inplace');
  assert.equal(m7.hoursBudget, 8);
  assert.equal(m7.startTokens, 76);

  // Stage 8: handoffExternal=true + 8h on rotated scenario
  const m8 = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[7], byId.get('wh-prod-secrets-wall'), tierCfg, rng, { campaignRunCount: 2 });
  assert.equal(m8.handoffExternal, true);
  assert.equal(m8.hoursBudget, 8);
  assert.equal(m8.startTokens, 78);

  // Stage 9: checkShift + 98k (64N + 18NJ + 16W) + 12h + 0k jitter on repeats
  const m9 = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[8], byId.get('pay-nightshift-pack'), tierCfg, rng, { campaignRunCount: 4 });
  assert.equal(m9.checkShift, true);
  assert.equal(m9.startTokens, 98);
  assert.equal(m9.hoursBudget, 12);
  assert.deepEqual(m9.startStack.map((b) => [b.tokensK, b.noise, b.jargon]), [[64, true, false], [18, true, true], [16, false, false]]);

  // Stage 10: 19h, 96k, spec destination, 3 milestones
  const m10 = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[9], byId.get('pay-friday-boss'), tierCfg, rng, { campaignRunCount: 0 });
  assert.equal(m10.hoursBudget, 19);
  assert.equal(m10.startTokens, 96);
  assert.equal(m10.wayfinderConfig.destination, 'spec');
  assert.equal(Array.isArray(m10.milestones) && m10.milestones.length, 3);

  // 4. Safe variedEnv tokenJitter bounds: [-4k, 0k] on first noise&&!jargon block, [-2k, +2k] on Stage 6 (74..78k)
  for (let i = 0; i < 20; i += 1) {
    const r = () => (i + 0.5) / 20;
    const m9Env = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[8], byId.get('pay-nightshift-pack'), tierCfg, r, { variedEnv: true });
    assert.ok(m9Env.startTokens >= 94 && m9Env.startTokens <= 98, `variedEnv Stage 9 must stay in 94..98k (got ${m9Env.startTokens})`);
    const m6Env = buildCampaignStage(CAMPAIGN_STAGE_SLOTS[5], byId.get('auth-middleware-debt'), tierCfg, r, { variedEnv: true });
    assert.ok(m6Env.startTokens >= 74 && m6Env.startTokens <= 78, `variedEnv Stage 6 must stay in 74..78k (got ${m6Env.startTokens})`);
    assert.equal(m9Env.complications.length, 0, 'variedEnv ship_week_v2 must never attach COMPLICATIONS');
  }
});

test('Ship Week v2 Ticket 02 (Slice 1): ship_week_v2 disables Rank/Score, Lena Caprices, Denis Hacks/Bombs, Stage Incidents, and Clean Run while roguelite_v1 preserves them', () => {
  // 1. Campaign & Practice disable all 6 roguelite layers
  const { api: campApi } = loadKernel();
  startCampaign(campApi, 1000);
  const campS = campApi.state();
  const campVm = getViewModel(campS, 'ru');
  assert.equal(campS.mode, 'campaign');
  assert.equal(campVm.rank, null, 'Campaign view.rank must be null when hasRankAndScore is false');
  assert.equal(campVm.mission.caprice, null, 'Campaign must not have Lena Caprices');
  assert.equal(GAME_RULES.getAvailableDenisHack(campS), null, 'Campaign must not offer Denis Hacks');
  assert.equal(campS.mission.complications.length, 0, 'Campaign must have 0 COMPLICATIONS');

  // Jump to Stage 6 (Act 2, where Lena Caprice, Denis Hack, and mid-stage events used to activate)
  const { api: pracApi } = loadKernel();
  jumpV2Stage(pracApi, 1000, 5, { hideBadgesFromAct1: true });
  const st6 = pracApi.state();
  const vm6 = getViewModel(st6, 'ru');
  assert.equal(st6.mode, 'campaign');
  assert.equal(vm6.rank, null, 'Practice view.rank must be null');
  assert.equal(vm6.mission.caprice, null, 'Practice Act 2 must not have Lena Caprice');
  assert.equal(GAME_RULES.getAvailableDenisHack(st6), null, 'Practice Act 2 must not offer Denis Hack');
  assert.equal(st6.settings.hideBadgesFromAct1, false, 'Clean Run flag must not activate outside Boss mode');
  assert.equal(st6.score, 0, 'Practice score starts at 0');

  // Even after a bad move in ship_week_v2, repoHealth & stability stay strictly 100
  st6.hoursLeft = 9;
  pracApi.step({ id: 'clear' });
  assert.equal(pracApi.state().repoHealth, 100, 'ship_week_v2 repoHealth must remain frozen at 100');
  assert.equal(pracApi.state().stability, 100, 'ship_week_v2 stability must remain frozen at 100');
  assert.equal(pracApi.state().mission.midEventsFired.length, 0, 'ship_week_v2 must never trigger MID_STAGE_EVENTS');

  // 2. roguelite_v1 (Free Run, Daily, Boss) preserves all roguelite layers
  const { api: runApi } = loadKernel();
  startRun(runApi, 2025);
  runApi.step({ id: 'choose_node_0' });
  const runVm = getViewModel(runApi.state(), 'en');
  assert.equal(runVm.policy.id, 'roguelite_v1');
  assert.ok(runVm.rank && /^[SABC]$/.test(runVm.rank.rank), 'Free Run must keep S/A/B/C rank');
  assert.ok(runVm.mission.caprice, 'Free Run must keep Lena Caprices');
  assert.ok(GAME_RULES.getAvailableDenisHack(runApi.state()), 'Free Run must keep Denis Hacks');

  const bossS = GAME_RULES.makeBossState(77, { rand: () => 0.5 }, { hideBadgesFromAct1: true });
  assert.equal(bossS.mode, 'boss');
  assert.equal(bossS.settings.hideBadgesFromAct1, true, 'Boss mode must keep Clean Run (hideBadgesFromAct1)');
  assert.equal(bossS.hardcoreQualified, true, 'Boss mode must keep hardcoreQualified');
});

test('Ship Week v2 Ticket 02 (Slice 2): 10-stage 99h CAMPAIGN_STAGE_SLOTS, 4 token calibrations, Stage 2 contrast, 0k campaign jitter, VariedEnv bounded jitter & RL verify', () => {
  const expectedBudgets = [12, 7, 6, 13, 5, 9, 8, 8, 12, 19];
  const expectedStarts = [24, 26, 86, 96, 80, 76, 76, 78, 98, 96];

  // 1. Campaign & replays (campaignRunCount = 0..5): exact 99h budgets, strictly 0k tokenJitter, Stage 5 always offRepo
  for (let runCount = 0; runCount <= 5; runCount += 1) {
    const rng = makeRng(2000 + runCount);
    const q = buildCampaignQueue({ totalStages: 10, extraHours: 0, tokenJitter: 8 }, () => rng.rand(), { campaignRunCount: runCount });
    assert.equal(q.length, 10);
    assert.deepEqual(q.map((m) => m.hoursBudget), expectedBudgets, `runCount=${runCount} must use 99h CAMPAIGN_STAGE_SLOTS budgets`);
    assert.deepEqual(q.map((m) => m.startTokens), expectedStarts, `runCount=${runCount} must have strictly 0k tokenJitter`);
    assert.equal(q[4].offRepo, true, `runCount=${runCount} Stage 5 must be pinned to offRepo: true`);
    assert.equal(q[4].externalUnknown, false, `runCount=${runCount} Stage 5 must NOT have externalUnknown`);
    assert.equal(q[5].externalUnknown, true, `runCount=${runCount} Stage 6 must have externalUnknown: true`);
    assert.equal(q[5].startStack.every((b) => !b.noise), true, `runCount=${runCount} Stage 6 must start with non-noise work blocks`);
    assert.equal(q.every((m) => (m.complications || []).length === 0), true, `runCount=${runCount} must have 0 COMPLICATIONS`);
  }

  // 2. INTRODUCES: Stage 1 has 6 base commands (no implement-spec); Stage 9 introduces implement-spec
  assert.deepEqual(INTRODUCES[1], ['setup', 'grill', 'to-spec', 'to-tickets', 'implement', 'clear']);
  assert.equal(GAME_RULES.knownSkills(8).includes('implement-spec'), false, 'implement-spec must not unlock before Stage 9');
  assert.equal(GAME_RULES.knownSkills(9).includes('implement-spec'), true, 'implement-spec must debut on Stage 9');

  // 3. Calibration #3: Stage 1 start 24k -> both /setup <-> /grill starts end Day at 90..93k; skip /clear -> 105..108k
  for (const order of [['setup', 'grill'], ['grill', 'setup']]) {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    assert.equal(api.state().contextK, 24, 'Stage 1 must start at 24k');
    assert.equal(api.state().hoursLeft, 12, 'Stage 1 must start at 12h');
    api.step({ id: order[0] });
    api.step({ id: order[1] });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    const dayEndK = api.state().contextK;
    assert.ok(dayEndK >= 90 && dayEndK <= 93, `Stage 1 (${order.join('->')}) Day Shift must end in 90..93k, got ${dayEndK}`);
    assert.equal(api.state().mission.noisySpec, false, 'Clean Stage 1 Day Shift must not set noisySpec');
    const afterSkipClearK = dayEndK + GAME_RULES.tokenCost(api.state(), 'implement');
    assert.ok(afterSkipClearK >= 105 && afterSkipClearK <= 108, `Stage 1 skip /clear must enter Risk Zone 105..108k, got ${afterSkipClearK}`);
  }

  // 4. Stage 2 two-ticket contrast (preloadedOwnTicket + Denis Decoy)
  for (const startWith of ['triage', 'implement']) {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 1);
    const s2 = api.state();
    assert.equal(s2.hoursLimit, 7);
    assert.equal(s2.contextK, 26);
    assert.equal(s2.shelf.tickets, true, 'Stage 2 must start with preloaded own ticket in Repo Files');
    assert.equal(s2.mission.ticketsRemaining, 2);
    if (startWith === 'triage') {
      api.step({ id: 'triage' });
      assert.equal(api.state().ok, true);
      assert.equal(api.state().mission.triaged, true);
      api.step({ id: 'implement' });
      assert.equal(api.state().ok, true);
      assert.equal(api.state().mission.ticketsRemaining, 1);
      api.step({ id: 'clear' });
      api.step({ id: 'implement' });
    } else {
      api.step({ id: 'implement' });
      assert.equal(api.state().ok, true, 'Stage 2 must allow starting directly with own ready ticket via /implement');
      assert.equal(api.state().mission.ticketsRemaining, 1);
      api.step({ id: 'clear' });
      api.step({ id: 'triage' });
      assert.equal(api.state().ok, true);
      api.step({ id: 'implement' });
    }
    assert.equal((api.state().lastStageDebrief?.hoursLeft ?? api.state().hoursLeft), 3, `Stage 2 (${startWith}-first) clean route must finish in 4h (3h left)`);
  }
  // Denis Decoy on Stage 2: repeat /triage after triaged triggers triageOwnTickets
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 1);
    api.step({ id: 'triage' });
    assert.equal(api.state().ok, true);
    api.step({ id: 'triage' });
    assert.equal(api.state().ok, false);
    assert.equal(api.state().lastNotice, 'triageOwnTickets', 'Repeat /triage on Stage 2 must trigger Denis Decoy');
  }

  // 5. Calibration #4: Stage 3 two-step /diagnosing-bugs (1h / +14k x 2 with GLOSSARY.md; /clear mid-way resets Step 1)
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 2);
    assert.equal(api.state().hoursLimit, 6);
    assert.equal(api.state().contextK, 86);
    assert.equal(hourCost(api.state(), 'diagnose'), 1, 'Stage 3 2-step /diagnosing-bugs must cost 1h per step');
    assert.equal(GAME_RULES.tokenCost(api.state(), 'diagnose'), 14, 'Stage 3 2-step /diagnosing-bugs must cost +14k with GLOSSARY.md');
    api.step({ id: 'subagent' });
    assert.equal(api.state().contextK, 34);
    api.step({ id: 'diagnose' });
    assert.equal(api.state().ok, true);
    assert.equal(api.state().contextK, 48);
    assert.equal(api.state().mission.bugFixed, false, 'Step 1 must not close the bug yet');
    assert.equal(api.state().mission.diagnoseRedTestReady, true, 'Step 1 must place Red-test in window');
    api.step({ id: 'diagnose' });
    assert.equal(api.state().ok, true);
    assert.equal(api.state().contextK, 62);
    assert.equal(api.state().mission.bugFixed, true, 'Step 2 must close the bug');
    assert.equal(api.state().hoursLeft, 3, 'Stage 3 clean route with Subagent must spend 3h (3h left)');
  }
  // /clear between Step 1 and Step 2 wipes Red-test and resets Step 1
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 2);
    api.step({ id: 'subagent' });
    api.step({ id: 'diagnose' });
    assert.equal(api.state().mission.diagnoseRedTestReady, true);
    api.step({ id: 'clear' });
    assert.equal(api.state().mission.diagnoseRedTestReady, false, '/clear between Step 1 and Step 2 must reset Red-test');
    assert.equal(api.state().mission.bugFixed, false);
    api.step({ id: 'diagnose' });
    assert.equal(api.state().mission.bugFixed, false, 'After /clear reset, next /diagnosing-bugs must re-run Step 1');
    api.step({ id: 'diagnose' });
    assert.equal(api.state().mission.bugFixed, true);
    assert.equal(api.state().hoursLeft, 1, 'Stage 3 with accidental /clear between steps takes 5h (1h left)');
  }

  // 6. Calibration #1: /handoff 32k in ship_week_v2 (Stage 4 clean Day = 99k); roguelite_v1 keeps 42k
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 3);
    assert.equal(api.state().hoursLimit, 13);
    assert.equal(api.state().contextK, 96);
    api.step({ id: 'handoff' });
    assert.equal(api.state().contextK, 32, 'ship_week_v2 /handoff must cap Context Stack at 32k');
    api.step({ id: 'prototype' });
    api.step({ id: 'handoff' });
    api.step({ id: 'grill' });
    api.step({ id: 'glossary_precise' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    assert.equal(api.state().contextK, 99, 'Stage 4 clean Day Shift must finish at exactly 99k');
    assert.equal(api.state().mission.noisySpec, false);
    assert.equal(api.state().contextK + GAME_RULES.tokenCost(api.state(), 'implement'), 114, 'Skip /clear enters Risk Zone at 114k');
  }

  // 7. Calibration #2: Stage 6 stageMud drops to 0 immediately upon m.archPlanned === true
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 5);
    assert.equal(api.state().hoursLimit, 9);
    assert.equal(api.state().contextK, 76);
    assert.equal(getDebtTaxK(api.state()), 8, 'Stage 6 active mudDebt must apply +8k tax in ship_week_v2');
    api.step({ id: 'research' });
    assert.equal(api.state().contextK, 90, 'Stage 6 /research = 6k + 8k debt = 14k -> 90k');
    api.step({ id: 'arch' });
    assert.equal(api.state().contextK, 105, 'Stage 6 /arch has 0 debt tax (+15k) -> 105k');
    api.step({ id: 'compact' });
    assert.equal(api.state().contextK, 47, 'Stage 6 /compact 105k -> 47k');
    api.step({ id: 'grill' });
    assert.equal(api.state().contextK, 72, 'Stage 6 /grill (+17k + 8k debt = +25k) -> 72k');
    assert.equal(api.state().mission.archPlanned, true);
    assert.equal(getDebtTaxK(api.state()), 0, 'stageMud must zero immediately when m.archPlanned === true in ship_week_v2');
    api.step({ id: 'clear' });
    assert.equal(GAME_RULES.tokenCost(api.state(), 'implement'), 15, 'Final /implement after archPlanned must have 0 debt tax (15k)');
    assert.equal(getReviewRisk(api.state(), 'implement'), 0, 'Final /implement after archPlanned must have 0% debt risk');
  }

  // 8. VariedEnv bounded jitter & RL verify scalar without Rank or Repo Health
  {
    const { api } = loadKernel();
    for (let i = 0; i < 20; i += 1) {
      const task = { spec: GAME_RULES.env.task({ difficulty: 2 }, makeRng(400001 + i).rand) };
      const st = { seed: 400001 + i, turn: 0 };
      GAME_RULES.env.setup(st, task);
      assert.equal(st.mode, 'campaign');
      assert.equal(st.contextK, 24, 'VariedEnv Stage 1 has no noise block -> strictly 24k');
      const s6 = st.future[4]; // index 4 in future = Stage 6
      assert.ok(s6.startTokens >= 74 && s6.startTokens <= 78, `VariedEnv Stage 6 startTokens must be in [74, 78], got ${s6.startTokens}`);
      const s9 = st.future[7]; // Stage 9
      assert.equal(s9.startTokens,34);
      assert.ok(s9.sources[0].tokensK >= 60 && s9.sources[0].tokensK <= 64);
      const ver = GAME_RULES.env.verify(st);
      assert.equal(typeof ver.score, 'number');
      assert.equal('repoHealth' in ver.metrics, false, 'ship_week_v2 env.verify metrics must omit repoHealth');
      assert.equal('stability' in ver.metrics, false, 'ship_week_v2 env.verify metrics must omit stability');
    }
  }
});

test('Ship Week v2 Ticket 02 (Slice 3): 100/100 Stage 4 GLOSSARY non-inversion, combined 3h window, review_push ban, unified fix scale, D2 on Stage 1, Tornado 172k, D3 debt tax', () => {
  // 1. 100/100 paired Stage 4 seeds (1000..1099) with active Risk Zone / noisySpec (testing simultaneous + sequential circuits)
  let combinedSeen = 0;
  let preciseWithIndependentSeen = 0;
  let glossaryOnlySeen = 0;
  for (let seed = 1000; seed < 1100; seed += 1) {
    const runPair = (wordingChoice) => {
      const { kernel, api } = loadKernel();
      jumpV2Stage(api, seed, 3);
      api.step({ id: 'handoff' });
      api.step({ id: 'prototype' });
      api.step({ id: 'handoff' });
      api.step({ id: 'grill' });
      api.step({ id: wordingChoice });
      api.step({ id: 'to-spec' });
      api.step({ id: 'to-tickets' });
      kernel.S.mission.noisySpec = true;
      api.step({ id: 'clear' }); // arms glossaryWordingReadyForProof = true
      api.step({ id: 'implement' }); // Ticket 1: BOTH glossary circuit AND independent [Spec] circuit can fire!
      const afterT1 = api.state();
      const firstChoice = afterT1.mission.pendingReviewChoice ? { ...afterT1.mission.pendingReviewChoice } : null;
      const firstView = firstChoice ? getViewModel(afterT1, 'ru') : null;
      if (afterT1.mission.pendingReviewChoice) {
        const legal = legalActionIds(afterT1);
        assert.equal(legal.includes('review_push'), false, `seed ${seed}: review_push must never be legal in ship_week_v2`);
        assert.deepEqual(legal, ['review_fix']);
        api.step({ id: 'review_fix' });
      }
      if (GAME_RULES.status(api.state()) === 'playing') {
        api.step({ id: 'clear' });
        api.step({ id: 'implement' }); // Ticket 2
        if (api.state().mission.pendingReviewChoice) {
          assert.equal(legalActionIds(api.state()).includes('review_push'), false);
          api.step({ id: 'review_fix' });
        }
      }
      return { state: api.state(), firstChoice, firstView };
    };

    const resPrecise = runPair('glossary_precise');
    const resVague = runPair('glossary_vague');
    const preciseCleared = GAME_RULES.status(resPrecise.state) === 'won' || Boolean(resPrecise.state.mission.retroWindow);
    const vagueCleared = GAME_RULES.status(resVague.state) === 'won' || Boolean(resVague.state.mission.retroWindow);

    // Non-inversion invariant: vague ALWAYS costs strictly +1h more than precise (or misses deadline while precise clears!)
    assert.equal(preciseCleared, true, `seed ${seed}: precise must clear Stage 4`);
    if (vagueCleared) {
      assert.equal(
        resPrecise.state.hoursLeft - resVague.state.hoursLeft,
        1,
        `seed ${seed}: precise (${resPrecise.state.hoursLeft}h) must beat vague (${resVague.state.hoursLeft}h) by exactly +1h`,
      );
    } else {
      assert.equal(resPrecise.state.hoursLeft, 0, `seed ${seed}: vague may only fail deadline when precise finishes at 0h`);
      assert.equal(GAME_RULES.status(resVague.state), 'lost');
      assert.equal(resVague.state.lastCause, 'deadline');
    }

    if (resVague.firstChoice && resVague.firstChoice.fixHours === 3) {
      combinedSeen += 1;
      const txt = resVague.firstView.mission.pendingReviewChoice.text;
      assert.ok(txt.includes('cart.discount.test.ts'), 'Combined report must mention cart.discount.test.ts');
      assert.ok(txt.includes('cart.reload.test.ts'), 'Combined report must mention cart.reload.test.ts');
    } else if (resVague.firstChoice && resVague.firstChoice.fixHours === 1) {
      glossaryOnlySeen += 1;
      assert.equal(resVague.firstChoice.setsReviewBouncedOnce, false, 'Glossary-only bounce must not set reviewBouncedOnce');
    }
    if (resPrecise.firstChoice && resPrecise.firstChoice.fixHours === 2) {
      preciseWithIndependentSeen += 1;
      const txt = resPrecise.firstView.mission.pendingReviewChoice.text;
      assert.ok(txt.split('\n')[0].includes('cart.discount.test.ts'), `Precise + independent [Spec] must confirm cart.discount.test.ts in line 1, got: ${txt}`);
    }
  }
  assert.ok(combinedSeen > 0, `Expected combined 3h window across 100 seeds, got ${combinedSeen}`);
  assert.ok(glossaryOnlySeen > 0, `Expected glossary-only 1h bounce across 100 seeds, got ${glossaryOnlySeen}`);
  assert.ok(preciseWithIndependentSeen > 0, `Expected precise + independent [Spec] across 100 seeds, got ${preciseWithIndependentSeen}`);

  // 2. review_push ban & deadline loss when hoursLeft < fixHours (including 0h)
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 3);
    api.step({ id: 'handoff' });
    api.step({ id: 'prototype' });
    api.step({ id: 'handoff' });
    api.step({ id: 'grill' });
    api.step({ id: 'glossary_vague' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    api.step({ id: 'clear' });
    kernel.S.hoursLeft = 1; // /implement spends 1h -> 0h left when glossary_mismatch (fixHours=1) fires!
    api.step({ id: 'implement' });
    assert.equal(GAME_RULES.status(api.state()), 'lost', 'hoursLeft (0h) < fixHours (1h) must lose immediately by deadline');
    assert.equal(api.state().lastCause, 'deadline');
    assert.equal(api.state().mission.pendingReviewChoice, null, 'Must not hang on unfixable pendingReviewChoice');
  }

  // 3. D2 Risk Zone (~35% at 105k -> ~80% at 145k) active on Stage 1 tutorial too (no hidden tutorial zeroing!)
  {
    const { kernel, api } = loadKernel();
    startCampaign(api, 1000);
    api.step({ id: 'grill' });
    api.step({ id: 'setup' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    assert.equal(api.state().mission.tutorial, true);
    assert.equal(api.state().contextK, 90);
    const risk105 = getReviewRisk(api.state(), 'implement'); // 90 + 15 = 105k
    assert.ok(risk105 >= 34 && risk105 <= 38, `Stage 1 tutorial at 105k must have ~35% D2 risk (no tutorial zeroing), got ${risk105}`);
    kernel.S.stack.push({ id: 'pad', kind: 'logs', label: 'pad', tokensK: 40, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false });
    kernel.S.contextK = 130; // 130 + 15 = 145k
    const risk145 = getReviewRisk(kernel.S, 'implement');
    assert.equal(risk145, 80, `D2 risk at 145k must be 80%, got ${risk145}`);
  }

  // 4. Stage 3 Step 2 /diagnosing-bugs in Risk Zone (114k) has D2 risk (~46%) and 2h regression fix
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 2);
    api.step({ id: 'diagnose' }); // 86 -> 100k (Step 1)
    assert.equal(api.state().contextK, 100);
    const diagRisk = getReviewRisk(api.state(), 'diagnose'); // 100 + 14 = 114k
    assert.ok(diagRisk >= 42 && diagRisk <= 50, `Stage 3 Step 2 at 114k must have ~46% D2 risk, got ${diagRisk}`);
  }

  // 5. Tactical Tornado (>145k): action cancelled, burns hours, fills Stack to 172k, repoHealth stays 100
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 5);
    const st = kernel.S;
    st.stack = [{ id: 'big', kind: 'logs', label: 'Big', tokensK: 135, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    st.contextK = 135;
    const hBefore = st.hoursLeft;
    api.step({ id: 'research' }); // +14k -> 149k > 145k -> Tornado!
    assert.equal(api.state().lastNotice, 'tacticalTornado');
    assert.equal(api.state().mission.researched, false, 'Tornado must cancel the action');
    assert.equal(api.state().hoursLeft, hBefore - 1, 'Tornado must spend action hours');
    assert.equal(api.state().contextK, 172, 'ship_week_v2 Tornado must fill Stack to 172k');
    assert.equal(api.state().repoHealth, 100);
  }

  // 6. D3 Tech Debt Tax: +8k (except /arch, /wait-what, Subagent, boundaries), 30% 1h [Standards] on /implement, no debt-echo-bug on Stage 10
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 7); // Stage 8
    const st = kernel.S;
    st.trail.unresolvedDebt = 1;
    assert.equal(getDebtTaxK(st), 8);
    assert.equal(GAME_RULES.tokenCost(st, 'wait-what'), 6, '/wait-what must be exempt from debt tax');
    assert.equal(GAME_RULES.tokenCost(st, 'subagent'), 4, 'Subagent must be exempt from debt tax');
    assert.equal(GAME_RULES.tokenCost(st, 'clear'), 0, 'Boundaries must be exempt from debt tax');
    assert.equal(GAME_RULES.tokenCost(st, 'arch'), 15, '/arch must be exempt from debt tax');
    assert.equal(GAME_RULES.tokenCost(st, 'implement'), 23, '/implement with debt = 15 + 8 = 23k');
    // In Smart Zone on Stage 8 with debt, /implement has 30% [Standards] risk (1h fix)
    st.mission.stakeholderBlocked = false; st.mission.questionnaireDone = true;
    st.mission.humanWall = false; st.mission.wizardDone = true;
    st.mission.handoffExternal = false; st.mission.handoffExternalDone = true;
    st.mission.grilled = true; st.mission.grillSource = 'shelf';
    st.stack = []; st.contextK = 0;
    assert.equal(getReviewRisk(st, 'implement'), 30, 'Debt in Smart Zone must give 30% [Standards] risk');

    // Stage 10 with unresolvedDebt must NOT inject debt-echo-bug (bugActive stays false) and must NOT deduct start hours
    const s10 = GAME_RULES.makeLevelState(1000, 9, { rand: () => 0.5 });
    s10.trail.unresolvedDebt = 1;
    const m10Copy = JSON.parse(JSON.stringify(s10.mission));
    // Re-enter Stage 10 via campaign transition check: verify Stage 10 has hoursBudget=19 and bugActive=false
    assert.equal(m10Copy.hoursBudget, 19);
    assert.equal(m10Copy.bugActive, false);
  }
});

test('Ship Week v2 Ticket 02 (Slice 4): Honest D4 (4 factors, K7 parent Risk Zone, 4h/3h conflict), Night Shift Subagent isolation, D1 Stage 5, frozen R19, and no ×3 copy', () => {
  // 1. Stage 9 clean Day Shift in BOTH Subagent <-> /wait-what orders -> clean fan-out (7h, 0% risk in parent Risk Zone 117k) beats serial (10h)
  for (const firstOrder of [['subagent', 'wait-what'], ['wait-what', 'subagent']]) {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 8); // Stage 9
    assert.equal(api.state().hoursLimit, 12);
    assert.equal(api.state().contextK, 98);
    api.step({ id: firstOrder[0] });
    api.step({ id: firstOrder[1] });
    assert.equal(api.state().mission.nightSubagentChecked, false, `Daytime Subagent (${firstOrder.join('->')}) must NOT set nightSubagentChecked`);
    api.step({ id: 'grill' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    assert.equal(api.state().contextK, 96, `Stage 9 clean Day Shift (${firstOrder.join('->')}) must finish at 96k`);
    assert.equal(api.state().hoursLeft, 6, 'Stage 9 clean Day Shift must take 6h (6h left)');
    // K7 honesty: parent ends at 96 + 21 = 117k (Risk Zone), yet 0 compromise factors -> 0% risk!
    assert.equal(GAME_RULES.getD4CompromiseFactors(api.state()).length, 0);
    assert.equal(getReviewRisk(api.state(), 'implement-spec'), 0, 'K7: clean /implement-spec in parent Risk Zone (117k) must have 0% risk');
    api.step({ id: 'implement-spec' });
    assert.equal((api.state().lastStageDebrief?.hoursLeft ?? api.state().hoursLeft), 5, 'Clean Stage 9 fan-out must finish in 7h total (5h left)');
  }

  // Parent >145k on /implement-spec still triggers Tactical Tornado
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 8);
    api.step({ id: 'subagent' });
    api.step({ id: 'wait-what' });
    api.step({ id: 'grill' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    kernel.S.stack.push({ id: 'pad', kind: 'logs', label: 'pad', tokensK: 35, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false });
    kernel.S.contextK = 131; // 131 + 21 = 152k > 145k -> Tornado!
    api.step({ id: 'implement-spec' });
    assert.equal(api.state().lastNotice, 'tacticalTornado', '/implement-spec >145k must still trigger Tactical Tornado');
    assert.equal(api.state().contextK, 172);
  }

  // 2. Stage 9 compromised D4 via /compact (specCompacted = true): serial (10h) strictly beats fan-out (11h = 6 + 1 + 4), spec_fanout ties (10h)
  const setupStage9Compacted = (seed = 1000) => {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, seed, 8);
    api.step({ id: 'wait-what' }); // 98 + 6 = 104k
    api.step({ id: 'compact' });   // 47k, windowCompacted = true
    api.step({ id: 'grill' });     // 64k
    api.step({ id: 'to-spec' });   // 82k, specCompacted = true
    api.step({ id: 'to-tickets' }); // 99k
    return { kernel, api };
  };
  // Serial path
  {
    const { api } = setupStage9Compacted(1000);
    assert.equal(api.state().hoursLeft, 6);
    assert.equal(api.state().mission.specCompacted, true);
    api.step({ id: 'clear' });
    api.step({ id: 'implement' });
    api.step({ id: 'clear' });
    api.step({ id: 'implement' });
    assert.equal((api.state().lastStageDebrief?.hoursLeft ?? api.state().hoursLeft), 2, 'Compromised Stage 9 serial path must finish in 10h (2h left)');
  }
  // Fan-out path -> deterministic 100% 4h conflict (11h total, 1h left)
  {
    const { api } = setupStage9Compacted(1000);
    assert.equal(getReviewRisk(api.state(), 'implement-spec'), 100, 'Compromised D4 without nightSubagentChecked must be 100%');
    api.step({ id: 'implement-spec' });
    assert.ok(api.state().mission.pendingReviewChoice, 'Compromised D4 must open integration conflict');
    assert.equal(api.state().mission.pendingReviewChoice.fixHours, 4, 'D4 integration conflict must cost 4h');
    api.step({ id: 'review_fix' });
    assert.equal((api.state().lastStageDebrief?.hoursLeft ?? api.state().hoursLeft), 1, 'Compromised Stage 9 fan-out must cost 11h total (1h left, strictly worse than 10h serial)');
  }
  // With spec_fanout guardrail -> 3h conflict (10h total = tie with serial, no inversion)
  {
    const { kernel, api } = setupStage9Compacted(1000);
    kernel.S.shelf.retroChips.push('spec_fanout');
    api.step({ id: 'implement-spec' });
    assert.equal(api.state().mission.pendingReviewChoice.fixHours, 3, 'spec_fanout must cut D4 conflict from 4h to 3h');
    api.step({ id: 'review_fix' });
    assert.equal((api.state().lastStageDebrief?.hoursLeft ?? api.state().hoursLeft), 2, 'With spec_fanout, compromised fan-out ties serial at 10h (2h left)');
  }

  // All 4 observable D4 factors individually trigger 100% risk
  for (const factorName of ['noisySpec', 'specCompacted', 'noGlossary', 'oralGrill', 'debt']) {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 8);
    api.step({ id: 'subagent' });
    api.step({ id: 'wait-what' });
    api.step({ id: 'grill' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    if (factorName === 'noisySpec') kernel.S.mission.noisySpec = true;
    if (factorName === 'specCompacted') kernel.S.mission.specCompacted = true;
    if (factorName === 'noGlossary') kernel.S.shelf.glossary = false;
    if (factorName === 'oralGrill') kernel.S.mission.grillSource = 'stack';
    if (factorName === 'debt') kernel.S.trail.unresolvedDebt = 1;
    assert.equal(getReviewRisk(kernel.S, 'implement-spec'), 100, `D4 factor ${factorName} must trigger deterministic 100% conflict risk`);
  }

  // 3. Night Shift Subagent pre-check: isolated from daytime Subagent, legal at 0k noise, survives /clear, lowers D4 risk to 45%
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 8);
    // Daytime Subagent runs first to offload 64k noise
    api.step({ id: 'subagent' });
    assert.equal(api.state().mission.nightSubagentChecked, false, 'Daytime Subagent must NOT set nightSubagentChecked');
    api.step({ id: 'wait-what' });
    api.step({ id: 'grill' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    kernel.S.mission.noisySpec = true;
    assert.equal(getReviewRisk(kernel.S, 'implement-spec'), 100, 'Daytime Subagent must NOT reduce compromised D4 risk');
    api.step({ id: 'clear' }); // 0k stack, 0k noise!
    assert.equal(api.state().contextK, 0);
    // Night Shift Subagent pre-check at 0k noise
    api.step({ id: 'subagent' });
    assert.equal(api.state().ok, true, 'Night Shift Subagent pre-check must be legal even at 0k noise when D4 is compromised');
    assert.equal(api.state().contextK, 4, 'Night Shift Subagent pre-check adds +4k');
    assert.equal(api.state().mission.nightSubagentChecked, true, 'Night Shift Subagent must set nightSubagentChecked');
    assert.equal(getReviewRisk(api.state(), 'implement-spec'), 45, 'Night Shift Subagent must lower D4 conflict risk to 45%');
    // Survives /clear!
    api.step({ id: 'clear' });
    assert.equal(api.state().mission.nightSubagentChecked, true, 'nightSubagentChecked must survive /clear');
    assert.equal(getReviewRisk(api.state(), 'implement-spec'), 45, 'D4 risk must remain 45% after /clear');
    // Second Subagent at 0k noise after nightSubagentChecked is unneeded
    api.step({ id: 'subagent' });
    assert.equal(api.state().ok, false, 'Repeat Night Shift Subagent after nightSubagentChecked at 0k noise must be unneeded');
    assert.equal(api.state().lastNotice, 'subagentUnneeded');
  }

  // 4. D1 on Stage 5 (offRepo: true): /wait-what -> /grill-me = 2h vs /grill -> offRepoUseGrillMe
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 4);
    assert.equal(api.state().mission.offRepo, true);
    api.step({ id: 'wait-what' });
    api.step({ id: 'grill' });
    assert.equal(api.state().ok, false);
    assert.equal(api.state().lastNotice, 'offRepoUseGrillMe');
    api.step({ id: 'grill-me' });
    assert.ok(api.state().mission.num === 6, 'Stage 5 must complete after /grill-me');
    assert.equal(api.state().lastStageDebrief.hoursLeft, 1, 'D1 mistake (+2h) leaves 1h out of 5h');

    const { api: apiClean } = loadKernel();
    jumpV2Stage(apiClean, 1000, 4);
    apiClean.step({ id: 'wait-what' });
    apiClean.step({ id: 'grill-me' });
    assert.ok(apiClean.state().mission.num === 6, 'Clean Stage 5 must complete after /wait-what -> /grill-me');
    assert.equal(apiClean.state().lastStageDebrief.hoursLeft, 3, 'Clean D1 /wait-what -> /grill-me finishes in 2h (3h left)');
  }

  // 5. Frozen R19 (seed: 11): script ["to-spec", "clear"] -> stability === 100, repo.configured === false, rolledBack === true, tutorialShieldedNotices.length === 2
  {
    const { api } = loadKernel();
    startCampaign(api, 11);
    api.step({ id: 'to-spec' });
    assert.equal(api.state().stability, 100);
    assert.equal(api.state().rolledBack, true);
    api.step({ id: 'clear' });
    assert.equal(api.state().stability, 100);
    assert.equal(api.state().repo.configured, false);
    assert.equal(api.state().rolledBack, true);
    assert.equal(api.state().mission.tutorialShieldedNotices.length, 2);
  }

  // 6. No inaccurate ×3 / 3 subagents in implement-spec labels or Codex
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  assert.equal(/3×|×3/.test(SKILLS['implement-spec'].label), false, 'SKILLS.implement-spec.label must not contain ×3');
  assert.equal(/3×|×3/.test(ru.cardTag_implement_spec), false, 'ru cardTag_implement_spec must not contain 3×');
  assert.equal(/3×|×3|3x/i.test(en.cardTag_implement_spec), false, 'en cardTag_implement_spec must not contain 3×');
  assert.equal(/3\s+субагент/i.test(ru['learn_implement-spec_when']), false, 'ru learn_implement-spec_when must not claim 3 subagents');
  assert.equal(/3\s+subagent/i.test(en['learn_implement-spec_when']), false, 'en learn_implement-spec_when must not claim 3 subagents');
});

// =========================================================================
// Ticket 04 (Ship Week v2): Focused Table (B+C), Clean R14, Direct Wayfinder
// =========================================================================

test('Ship Week v2 T04 (Slice 1): pure pre-verdict selectFocusedTable(S), Layer A/B, R13 shuffle stability & More alternatives', () => {
  assert.equal(typeof GAME_RULES.selectFocusedTable, 'function', 'GAME_RULES.selectFocusedTable must be exported');

  // 1. Static purity check: selectFocusedTable source must NOT reference solver, actionTags, rolledBack, ok, or penalty verdict helpers
  const rulesSrc = readFileSync(new URL('../../public/play/rules.js', import.meta.url), 'utf8');
  const fnStart = rulesSrc.indexOf('export function selectFocusedTable(');
  assert.ok(fnStart >= 0, 'selectFocusedTable must be defined as export function in rules.js');
  const fnEnd = rulesSrc.indexOf('\n// --- END selectFocusedTable ---', fnStart);
  assert.ok(fnEnd > fnStart, 'selectFocusedTable block must be delimited by // --- END selectFocusedTable --- for static audit');
  const fnBody = rulesSrc.slice(fnStart, fnEnd);
  for (const forbidden of [/\bsolver\b/, /\bactionTags\b/, /\brolledBack\b/, /\b\.ok\b/, /\bchooseOptimalAction\b/, /\brecommendAction\b/, /\bforeignOnramps\b/]) {
    assert.equal(forbidden.test(fnBody), false, `selectFocusedTable must NOT reference ${forbidden}`);
  }

  // 2. Stage 1 Turn 0: 3 mixed contrasts (grill, setup, to-spec), no foreignOnramps, deterministic R13 shuffle across seeds
  const firstPosSet = new Set();
  for (const seed of [101, 102, 103, 104, 105, 106, 107, 108, 109, 110]) {
    const { api } = loadKernel();
    startCampaign(api, seed);
    const s = api.state();
    const res = GAME_RULES.selectFocusedTable(s);
    assert.equal(res.focusIds.length, 3, `Stage 1 focus must have 3 cards (seed ${seed})`);
    assert.deepEqual([...res.focusIds].sort(), ['grill', 'setup', 'to-spec']);
    firstPosSet.add(res.focusIds[0]);
    // Clear must be in moreBoundaries (accessible via More and C hotkey)
    assert.ok(res.moreBoundaries.includes('clear'), 'Stage 1 Turn 0 must keep /clear in moreBoundaries');
    // Slot stability within same phase: after /setup, still in opening phase -> exact same focusIds order
    api.step({ id: 'setup' });
    const resAfterSetup = GAME_RULES.selectFocusedTable(api.state());
    assert.equal(resAfterSetup.phaseKey, res.phaseKey, 'Stage 1 after /setup stays in opening phase');
    assert.deepEqual(resAfterSetup.focusIds, res.focusIds, 'R13: focusIds order must stay stable within same phase');
  }
  assert.ok(firstPosSet.size >= 2, 'R13: deterministic shuffle across seeds must not lock the same card into slot 0');

  // 3. Stage 4 opening: focus = [handoff, prototype, grill], Subagent (at 72k noise) is a real working alternative in More!
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 3);
    const s4 = api.state();
    const f4 = GAME_RULES.selectFocusedTable(s4);
    assert.equal(f4.focusIds.length, 3);
    assert.deepEqual([...f4.focusIds].sort(), ['grill', 'handoff', 'prototype']);
    assert.ok(f4.moreBoundaries.includes('subagent'), 'Stage 4 opening must keep Subagent in More as real working alternative');
    const legal4 = api.legalActions().map((a) => a.id);
    assert.ok(legal4.includes('subagent'), 'Stage 4 Subagent in More must stay legal');
  }

  // 4. Stage 8 opening: expands to 4 paths, Subagent & /grill-me are real working alternatives in More!
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 7);
    const s8 = api.state();
    const f8 = GAME_RULES.selectFocusedTable(s8);
    assert.equal(f8.cap, 4);
    assert.equal(f8.focusIds.length, 4);
    assert.deepEqual([...f8.focusIds].sort(), ['handoff', 'questionnaire', 'wayfinder', 'wizard']);
    assert.ok(f8.moreBoundaries.includes('subagent'), 'Stage 8 opening must keep Subagent in More');
    assert.ok(f8.moreSkills.includes('grill-me'), 'Stage 8 opening must keep /grill-me in More');
    const legal8 = api.legalActions().map((a) => a.id);
    assert.ok(legal8.includes('subagent') && legal8.includes('grill-me'), 'Stage 8 More alternatives must stay legal');
  }

  // 5. Layer A reactive triggers: >145k (Tornado) -> /clear (+ /compact if known); >100k -> /compact + /clear when planning open
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 5); // Stage 6 (compact known)
    const s6 = api.state();
    s6.contextK = 152;
    s6.tokens = 152;
    const fTorn = GAME_RULES.selectFocusedTable(s6);
    assert.ok(fTorn.focusIds.includes('clear') && fTorn.focusIds.includes('compact'), 'Tornado (>145k) must surface /clear and /compact');
    s6.contextK = 108;
    s6.tokens = 108;
    const fRisk = GAME_RULES.selectFocusedTable(s6);
    assert.ok(fRisk.focusIds.includes('compact') && fRisk.focusIds.includes('clear'), 'Risk Zone (>100k) during open planning must surface /compact and /clear');
  }

  // 6. Compromised Night Shift D4 (Stage 9): adds Subagent as 4th card in focus alongside implement-spec, implement, clear
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 8);
    api.step({ id: 'wait-what' });
    api.step({ id: 'compact' }); // compromises specCompacted
    api.step({ id: 'grill' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    const fNight = GAME_RULES.selectFocusedTable(api.state());
    assert.equal(fNight.cap, 4, 'Compromised D4 Night Shift must expand cap to 4');
    assert.deepEqual([...fNight.focusIds].sort(), ['clear', 'implement', 'implement-spec', 'subagent']);
  }

  // 7. The desk offers 2..4 cards until the meeting takes over with free scene targets.
  {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    for (let step = 0; step < 120 && api.status() === 'playing'; step += 1) {
      const s = api.state();
      if (!s.mission.retroWindow && !s.mission.pendingReviewChoice && !s.mission.pendingGlossaryChoice && !s.mission.pendingWayfinderChoice) {
        const f = GAME_RULES.selectFocusedTable(s);
        if (s.mission.release?.candidate) {
          assert.deepEqual(f.focusIds,['begin-demo']);
          assert.ok(api.legalActions()[0].targets.length);
        } else assert.ok(f.focusIds.length >= 2 && f.focusIds.length <= 4, `Step ${step} Stage ${s.stage + 1}: focus must have 2..4 cards, got ${f.focusIds.length} (${f.focusIds.join(',')})`);
        const legal = api.legalActions().map((a) => a.id);
        const rec = GAME_RULES.recommendAction(s, legal);
        const recId = typeof rec === 'string' ? rec : rec?.id;
        const allVisible = new Set([...f.focusIds, ...f.moreSkills, ...f.moreBoundaries]);
        assert.ok(allVisible.has(recId), `Step ${step} Stage ${s.stage + 1}: optimal action ${recId} must be in focus or More`);
      }
      const legal = api.legalActions();
      const rec = GAME_RULES.recommendAction(s, legal);
      const recId = typeof rec === 'string' ? rec : rec?.id;
      assert.equal(api.step({ id: recId }), true, `Step ${step} action ${recId} must succeed`);
    }
    assert.equal(api.status(), 'won', 'Full 10-stage focused-table campaign walk must win');
  }
});

test('Ship Week v2 T04 (Slice 2): focused ViewModel, direct /wayfinder branch cards after /clear, and Stage 10 3 milestones (R14-clean)', () => {
  const cyrillicRe = /[А-Яа-яЁё]/;

  // 1. ViewModel focused table shape in ship_week_v2 vs null in roguelite_v1
  {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    assert.ok(Array.isArray(vmRu.actions.focused) && vmRu.actions.focused.length === 3);
    assert.ok(Array.isArray(vmRu.actions.moreSkills));
    assert.ok(Array.isArray(vmRu.actions.moreBoundaries) && vmRu.actions.moreBoundaries.some((b) => b.id === 'clear'));
    for (const card of vmRu.actions.focused) {
      assert.ok(typeof card.focusLabel === 'string' && card.focusLabel.length > 0, `RU focusLabel missing for ${card.id}`);
    }
    for (const card of vmEn.actions.focused) {
      assert.ok(typeof card.focusLabel === 'string' && card.focusLabel.length > 0, `EN focusLabel missing for ${card.id}`);
      assert.equal(cyrillicRe.test(card.focusLabel), false, `EN focusLabel leaked Cyrillic: ${card.focusLabel}`);
    }

    const sRun = GAME_RULES.makeRunState(1, { rand: () => 0.5 });
    const vmRun = getViewModel(sRun, 'ru');
    assert.equal(vmRun.policy.focusedTable, false);
    assert.equal(vmRun.actions.focused, null);
  }

  // 2. Stage 7 direct /wayfinder branches after /clear (no #wayfinder-choice-modal!)
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 6); // Stage 7 (inplace)
    api.step({ id: 'wayfinder' }); // Session 1: chart map
    assert.equal(Boolean(api.state().mission.pendingWayfinderChoice), false);
    const vmAfterChart = getViewModel(api.state(), 'ru');
    assert.deepEqual(vmAfterChart.actions.focused.map((a) => a.id).sort(), ['clear', 'implement', 'wayfinder']);

    api.step({ id: 'clear' });
    assert.equal(api.state().contextK, 0);
    assert.equal(Boolean(api.state().mission.pendingWayfinderChoice), false, 'ship_week_v2 must NOT open modal pendingWayfinderChoice after /clear');
    const vmBranchesRu = getViewModel(api.state(), 'ru');
    const vmBranchesEn = getViewModel(api.state(), 'en');
    const branchFocusIds = vmBranchesRu.actions.focused.map((a) => a.id).sort();
    assert.deepEqual(branchFocusIds, ['implement', 'wayfinder_pick_wf-1', 'wayfinder_pick_wf-2']);

    const wfCardRu = vmBranchesRu.actions.focused.find((a) => a.id === 'wayfinder_pick_wf-1');
    const wfCardEn = vmBranchesEn.actions.focused.find((a) => a.id === 'wayfinder_pick_wf-1');
    assert.equal(wfCardRu.cmd, '/wayfinder');
    assert.equal(wfCardRu.hourCost, 1);
    assert.ok(wfCardRu.tokenCost > 0);
    assert.match(wfCardRu.focusLabel, /Разобрать ветку \(.+\): «.+»/);
    assert.equal(cyrillicRe.test(wfCardEn.focusLabel), false, `EN branch card leaked Cyrillic: ${wfCardEn.focusLabel}`);
    assert.match(wfCardEn.focusLabel, /Resolve branch \(.+\): /);

    // Direct click resolves branch wf-1 without modal and lifts Fog of War (+1h)
    const hoursBefore = api.state().hoursLeft;
    assert.equal(api.step({ id: 'wayfinder_pick_wf-1' }), true);
    assert.equal(api.state().ok, true);
    assert.equal(Boolean(api.state().mission.pendingWayfinderChoice), false);
    assert.equal(api.state().shelf.wayfinderMap.resolved, 2);
    assert.equal(api.state().hoursLeft, hoursBefore, '1h spent - 1h fog saved = net 0h');

    // Conscious /clear decision again
    const vmAfterB1 = getViewModel(api.state(), 'ru');
    assert.deepEqual(vmAfterB1.actions.focused.map((a) => a.id).sort(), ['clear', 'implement', 'wayfinder']);

    // /clear -> single remaining branch direct card + premature /implement contrast
    api.step({ id: 'clear' });
    const vmB2 = getViewModel(api.state(), 'ru');
    assert.deepEqual(vmB2.actions.focused.map((a) => a.id).sort(), ['implement', 'wayfinder_pick_wf-2']);
    assert.equal(api.step({ id: 'wayfinder_pick_wf-2' }), true);
    assert.equal(api.state().mission.wayfound, true);
  }

  // 3. Stage 10: 3 visible milestones without naming next command (R14) + direct wayfinder branches with /to-spec contrast
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 9); // Stage 10 (spec)
    const vm10Ru = getViewModel(api.state(), 'ru');
    const vm10En = getViewModel(api.state(), 'en');
    assert.ok(vm10Ru.mission.stage10Milestones, 'Stage 10 must expose stage10Milestones');
    assert.equal(vm10Ru.mission.stage10Milestones.steps.length, 3);
    assert.equal(vm10En.mission.stage10Milestones.steps.length, 3);
    const cmdLeakRe = /\/(wait-what|research|to-questionnaire|wayfinder|prototype|to-spec|to-tickets|wizard|implement|clear|handoff|compact)\b/i;
    for (const st of [...vm10Ru.mission.stage10Milestones.steps, ...vm10En.mission.stage10Milestones.steps]) {
      assert.equal(cmdLeakRe.test(st.label), false, `Stage 10 milestone must not leak /cmd (R14): ${st.label}`);
      assert.equal(st.done, false);
    }
    for (const st of vm10En.mission.stage10Milestones.steps) {
      assert.equal(cyrillicRe.test(st.label), false, `EN Stage 10 milestone leaked Cyrillic: ${st.label}`);
    }

    // Complete milestone 1 -> milestone 1 becomes done, focus shifts to milestone 2
    api.step({ id: 'subagent' });
    api.step({ id: 'wait-what' });
    api.step({ id: 'research' });
    api.step({ id: 'questionnaire' });
    const vmM2 = getViewModel(api.state(), 'ru');
    assert.equal(vmM2.mission.stage10Milestones.steps[0].done, true);
    assert.equal(vmM2.mission.stage10Milestones.steps[1].done, false);

    // Chart wayfinder -> /clear -> direct branch cards + premature /to-spec contrast
    api.step({ id: 'wayfinder' });
    api.step({ id: 'clear' });
    const vm10Wf = getViewModel(api.state(), 'ru');
    assert.deepEqual(vm10Wf.actions.focused.map((a) => a.id).sort(), ['to-spec', 'wayfinder_pick_wf-1', 'wayfinder_pick_wf-2']);
  }
});

test('Checkout feedback names only missing cards when the player drafts the spec too early', () => {
  for (const first of [null, 'setup', 'grill']) {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    if (first) api.step(first);
    for (const rolledBack of [true, false]) {
      api.step('to-spec');
      assert.equal(api.state().rolledBack, rolledBack);
      for (const loc of ['ru', 'en']) {
        const { consequence } = getViewModel(api.state(), loc).feedback;
        for (const card of ['setup', 'grill']) {
          const label = i18nT(loc, `act_${card}_focus`).split(' →')[0];
          assert.equal(consequence.includes(label), first !== card, consequence);
        }
      }
    }
  }
});

test('First move: both preparation orders unlock SPEC and name the remaining requirement', () => {
  for (const order of [['setup', 'grill'], ['grill', 'setup']]) {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    const view = (locale) => getViewModel(api.state(), locale);
    for (const locale of ['ru', 'en']) {
      const { prepItems } = view(locale).mission;
      assert.equal(prepItems.length, 2);
      assert.doesNotMatch(prepItems.map((item) => item.label).join(' '), /grill-me/);
    }
    api.step({ id: order[0] });
    assert.equal(view('ru').mission.prepProgress.done, 1);
    if (order[0] === 'setup') {
      assert.match(view('ru').feedback.consequence, /правила оплаты/);
      assert.match(view('en').feedback.consequence, /checkout rules/);
      assert.doesNotMatch(view('en').feedback.consequence, /to-spec|to-tickets/);
    } else {
      assert.match(view('ru').feedback.consequence, /настроить трекер/);
      assert.match(view('en').feedback.consequence, /tracker/);
    }
    api.step({ id: order[1] });
    assert.equal(view('en').mission.prepProgress.done, 2);
    assert.match(view('ru').feedback.consequence, /Собрать спеку/);
    assert.match(view('en').feedback.consequence, /Draft spec/);
    assert.equal(api.state().contextK, order[0] === 'setup' ? 58 : 55);
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    const preview = CODEX_MOD.predictActionContextPreview(GAME_RULES, api.state(), 'clear', 'en');
    assert.deepEqual(preview.preservedFiles, ['docs/agents', 'GLOSSARY.md', 'SPEC.md', 'TICKETS']);
    assert.doesNotMatch(preview.unsavedWorkingBlocks.map((b) => b.label).join(' '), /Interview notes|GLOSSARY|docs\/agents|SPEC|TICKETS/);
  }
});

test('First move: an early /clear loses interview notes but keeps repo files and updates the checklist', () => {
  const { api } = loadKernel();
  startCampaign(api, 1000);
  api.step({ id: 'setup' });
  api.step({ id: 'grill' });
  for (const locale of ['ru', 'en']) {
    const preview = CODEX_MOD.predictActionContextPreview(GAME_RULES, api.state(), 'clear', locale);
    const lost = preview.unsavedWorkingBlocks.map((b) => b.label);
    assert.ok(lost.includes(locale === 'ru' ? 'Детали интервью' : 'Interview notes'));
    assert.doesNotMatch(lost.join(' '), /GLOSSARY|docs\/agents/);
    assert.deepEqual(preview.preservedFiles, ['docs/agents', 'GLOSSARY.md']);
  }
  // The tutorial rolls the first mistake back.
  api.step({ id: 'clear' });
  assert.equal(getViewModel(api.state(), 'ru').mission.prepProgress.done, 2);
  api.step({ id: 'clear' });
  const { mission, shelf } = getViewModel(api.state(), 'ru');
  assert.equal(mission.prepProgress.done, 1);
  assert.deepEqual(mission.shelfTrack.steps.slice(0, 2).map((s) => s.done), [true, false]);
  assert.deepEqual(shelf.map((s) => s.id), ['docs-agents', 'glossary']);
});

test('Ship Week v2 T04 (Slice 3): declarative R14 forecast without rules.apply(clone) & 100% parity on valid Stages 1-10 moves', () => {
  // 1. Spy wrapper proves rulesApi.apply is NEVER called when policy.declarativeForecast === true
  let applyCalls = 0;
  const noApplyRules = {
    ...GAME_RULES,
    apply() {
      applyCalls += 1;
      throw new Error('declarativeForecast must NEVER call rulesApi.apply!');
    },
  };

  {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    const s1 = api.state();
    // Turn 0 Stage 1 hover /to-spec -> 24k -> 48k (+24k) -1h Smart Zone, NO rolledBack leak!
    const pSpec = CODEX_MOD.predictActionContextPreview(noApplyRules, s1, 'to-spec');
    assert.ok(pSpec);
    assert.equal(applyCalls, 0);
    assert.equal(pSpec.simulated, false);
    assert.equal(pSpec.rolledBack, false);
    assert.equal(pSpec.curK, 24);
    assert.equal(pSpec.nextK, 48);
    assert.equal(pSpec.deltaK, 24);
    assert.equal(pSpec.hourCost, 1);
    assert.equal(pSpec.zone, 'smart');

    // Hover /clear -> neutral 24k -> 0k -1h + unsavedWorkingBlocks list, NO clearStatus verdict!
    const pClear = CODEX_MOD.predictActionContextPreview(noApplyRules, s1, 'clear');
    assert.ok(pClear);
    assert.equal(applyCalls, 0);
    assert.equal(pClear.curK, 24);
    assert.equal(pClear.nextK, 0);
    assert.equal(pClear.hourCost, 1);
    assert.equal(pClear.clearStatus, null, 'Declarative /clear forecast must not emit clearUnneeded/clearLostThread verdict');
    assert.ok(Array.isArray(pClear.unsavedWorkingBlocks) && pClear.unsavedWorkingBlocks.length > 0, 'Declarative /clear must list unsaved working blocks');
  }

  // 2. Stage 4 after vague GLOSSARY.md + /clear -> /implement hover must NOT leak forecastReviewGlossaryMismatch!
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 3);
    api.step({ id: 'handoff' });
    api.step({ id: 'prototype' });
    api.step({ id: 'handoff' });
    api.step({ id: 'grill' });
    api.step({ id: 'glossary_vague' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    api.step({ id: 'clear' });
    const pImpl = CODEX_MOD.predictActionContextPreview(noApplyRules, api.state(), 'implement');
    assert.ok(pImpl);
    assert.equal(applyCalls, 0);
    assert.equal(pImpl.glossaryMismatchPending, false, 'Declarative forecast must NOT leak glossaryMismatchPending spoiler');
    assert.equal(pImpl.reviewRisk, 0, 'Clean Smart Zone /implement must report 0% reviewRisk without leaking vague GLOSSARY.md');
  }

  // 3. 100% numeric parity (nextK + hourCost) with rules.apply across valid moves on Stages 1..10
  {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    let checkedValidMoves = 0;
    for (let step = 0; step < 120 && api.status() === 'playing'; step += 1) {
      const s = api.state();
      const legal = api.legalActions();
      const rec = GAME_RULES.recommendAction(s, legal);
      const recId = typeof rec === 'string' ? rec : rec?.id;
      const isStageAction = !s.mission.retroWindow
        && !s.mission.pendingReviewChoice
        && !s.mission.pendingGlossaryChoice
        && !s.mission.pendingWayfinderChoice
        && recId !== 'wait';

      if (isStageAction) {
        const preview = CODEX_MOD.predictActionContextPreview(noApplyRules, s, recId);
        assert.ok(preview, `Declarative preview must exist for ${recId} on Stage ${s.stage + 1}`);
        assert.equal(applyCalls, 0);

        const clone = structuredClone(s);
        const legalAct = GAME_RULES.actions(clone).find((a) => a.id === recId);
        const prevHours = clone.hoursLeft;
        GAME_RULES.apply(clone, { ...legalAct });
        const stayedOnSameStage = clone.stage === s.stage
          && GAME_RULES.status(clone) === 'playing'
          && !clone.mission.retroWindow
          && !clone.mission.pendingReviewChoice;
        if (stayedOnSameStage && clone.ok) {
          assert.equal(preview.nextK, clone.contextK, `Stage ${s.stage + 1} step ${step} (${recId}): predicted nextK ${preview.nextK} !== actual ${clone.contextK}`);
          const fogSaved = (clone.shelf?.wayfinderMap?.hoursSavedTotal || 0) - (s.shelf?.wayfinderMap?.hoursSavedTotal || 0);
          const actualHoursSpent = (prevHours - clone.hoursLeft) + fogSaved;
          assert.equal(preview.hourCost, actualHoursSpent, `Stage ${s.stage + 1} step ${step} (${recId}): predicted hourCost ${preview.hourCost} !== actual ${actualHoursSpent}`);
          checkedValidMoves += 1;
        }
      }
      assert.equal(api.step({ id: recId }), true);
    }
    assert.equal(api.status(), 'won');
    assert.ok(checkedValidMoves >= 45, `Expected >=45 valid stage moves checked for 100% parity, checked ${checkedValidMoves}`);
  }
});

test('Ship Week v2 T04 (Slice 4): neutral Stage 4 GLOSSARY.md choice (Option A/B, comparable length, deterministic shuffle, no +10 score)', () => {
  const seenFirstIds = new Set();
  for (let seed = 101; seed <= 120; seed += 1) {
    const { api } = loadKernel();
    jumpV2Stage(api, seed, 3);
    api.step({ id: 'handoff' });
    api.step({ id: 'prototype' });
    api.step({ id: 'handoff' });
    api.step({ id: 'grill' });
    const s = api.state();
    assert.ok(s.mission.pendingGlossaryChoice, `Seed ${seed} Stage 4 must open pendingGlossaryChoice`);
    const vmRu = getViewModel(s, 'ru');
    const vmEn = getViewModel(s, 'en');
    const optsRu = vmRu.mission.pendingGlossaryChoice.options;
    const optsEn = vmEn.mission.pendingGlossaryChoice.options;
    assert.deepEqual(Array.from(optsRu, (o) => o.title), ['Вариант А', 'Вариант Б']);
    assert.deepEqual(Array.from(optsEn, (o) => o.title), ['Option A', 'Option B']);
    assert.ok(Math.abs(optsRu[0].line.length - optsRu[1].line.length) <= 35, `RU option lines must have comparable length (${optsRu[0].line.length} vs ${optsRu[1].line.length})`);
    assert.ok(Math.abs(optsEn[0].line.length - optsEn[1].line.length) <= 35, `EN option lines must have comparable length (${optsEn[0].line.length} vs ${optsEn[1].line.length})`);
    seenFirstIds.add(optsRu[0].id);
  }
  assert.ok(seenFirstIds.has('glossary_precise') && seenFirstIds.has('glossary_vague'), 'GLOSSARY.md choice order must deterministically shuffle across seeds');

  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  assert.equal(/\+10|очков/i.test(ru.glossaryChoiceHelpBodyV2), false, 'RU v2 glossary help must not mention +10 score');
  assert.equal(/\+10|score/i.test(en.glossaryChoiceHelpBodyV2), false, 'EN v2 glossary help must not mention +10 score');
});

test('Ship Week v2 Ticket 03 — Slice 1: contextual shouldOpenCampaignRetro, retroWindow (retro-a/b, retro-log, retro_skip), no -4k tookRetro, no salvage, Practice preview', () => {
  // 1. Exported shouldOpenCampaignRetro predicate exists on GAME_RULES
  assert.equal(typeof GAME_RULES.shouldOpenCampaignRetro, 'function', 'GAME_RULES.shouldOpenCampaignRetro must be exported');

  // 2. Stage 1 always passes WITHOUT /retro (even after mistakes)
  {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    api.step({ id: 'to-spec' }); // shielded mistake
    api.step({ id: 'to-spec' }); // real mistake
    api.step({ id: 'setup' });
    api.step({ id: 'grill' });
    api.step({ id: 'to-spec' });
    api.step({ id: 'to-tickets' });
    api.step({ id: 'clear' });
    api.step({ id: 'implement' });
    api.step({ id: 'clear' });
    api.step({ id: 'implement' });
    if (api.state().mission.pendingReviewChoice) api.step({ id: 'review_fix' });
    assert.equal(api.state().mission.num, 2, 'Stage 1 must advance directly to Stage 2 without /retro');
    assert.equal(api.state().mission.retroWindow, false, 'Stage 1 must never open /retro');
  }

  // 3. Stage 2 clean pass -> NO /retro; Stage 2 with mistake -> opens /retro with isNew on Stage 2
  {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    // Clear Stage 1 cleanly -> Stage 2
    for (const id of ['setup', 'grill', 'to-spec', 'to-tickets', 'clear', 'implement', 'clear', 'implement']) api.step({ id });
    assert.equal(api.state().mission.num, 2);
    // Clean Stage 2 -> advances directly to Stage 3 without /retro
    for (const id of ['triage', 'implement', 'clear', 'implement']) api.step({ id });
    assert.equal(api.state().mission.num, 3, 'Clean Stage 2 must advance to Stage 3 without /retro');
    assert.equal(api.state().mission.retroWindow, false);

    // Stage 2 with a mistake -> opens /retro early with isNew badge on Stage 2
    const { api: apiErr } = loadKernel();
    startCampaign(apiErr, 1000);
    for (const id of ['setup', 'grill', 'to-spec', 'to-tickets', 'clear', 'implement', 'clear', 'implement']) apiErr.step({ id });
    assert.equal(apiErr.state().mission.num, 2);
    assert.ok(apiErr.step({id:'to-spec'}));
    assert.equal(apiErr.state().lastNotice,'needTriage');
    apiErr.step({ id: 'triage' });
    apiErr.step({ id: 'implement' });
    apiErr.step({ id: 'clear' });
    apiErr.step({ id: 'implement' });
    assert.equal(apiErr.state().mission.num, 2);
    assert.equal(apiErr.state().mission.retroWindow, true, 'Stage 2 with mistake must open contextual /retro');
    const legal = legalActionIds(apiErr.state());
    assert.ok(legal.includes('retro-a') && legal.includes('retro-b'), `Before /clear must offer retro-a & retro-b, got ${legal}`);
    assert.ok(legal.includes('clear') && legal.includes('retro_skip'), `Before /clear must offer clear & retro_skip, got ${legal}`);
    assert.equal(legal.some((id) => id.startsWith('retro-salvage-')), false, 'Campaign /retro must never offer retro-salvage-*');
    assert.equal(legal.includes('retro-c'), false, 'Campaign /retro must offer at most 2 candidates');
    const vmEarly = getViewModel(apiErr.state(), 'ru');
    const retroA = vmEarly.actions.retro.find((a) => a.id === 'retro-a');
    assert.equal(retroA && retroA.isNew, true, 'Early Stage 2 /retro must carry isNew badge');
    // Skip via retro_skip -> advances to Stage 3 with 0 guardrails installed
    apiErr.step({ id: 'retro_skip' });
    assert.equal(apiErr.state().mission.num, 3, 'retro_skip must advance directly to Stage 3');
    assert.equal(apiErr.state().shelf.retroChips.length, 0, 'retro_skip must not install a guardrail');
  }

  // 4. Stage 3 mandatory teaching anchor opens /retro even on clean pass; /clear -> retro-log + retro_skip (no clear)
  {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    for (const id of ['setup', 'grill', 'to-spec', 'to-tickets', 'clear', 'implement', 'clear', 'implement']) api.step({ id });
    for (const id of ['triage', 'implement', 'clear', 'implement']) api.step({ id });
    assert.equal(api.state().mission.num, 3);
    for (const id of ['subagent', 'diagnose']) assert.ok(api.step({ id }));
    assert.equal(api.state().mission.retroWindow, true, 'Stage 3 anchor must open /retro even on clean pass');
    const vm3 = getViewModel(api.state(), 'ru');
    assert.equal(vm3.mission.retroChoices.length, 2);
    assert.equal(vm3.mission.retroChoices.some((c) => c.cursed), false, 'Campaign /retro must never offer Risky Guardrails');
    const retroA3 = vm3.actions.retro.find((a) => a.id === 'retro-a');
    assert.equal(retroA3 && retroA3.isNew, true, 'First campaign /retro on Stage 3 must carry isNew badge');

    // Test /clear -> retro-log + retro_skip (NO clear, NO retro-a/b, NO salvage)
    api.step({ id: 'clear' });
    assert.equal(api.state().contextK, 0, '/clear in /retro must reset Stack to 0k');
    assert.equal(api.state().mission.retroCleared, true);
    const legalAfterClear = legalActionIds(api.state());
    assert.deepEqual(legalAfterClear, ['retro-log', 'retro_skip'], `After /clear in campaign /retro legalIds must be ['retro-log', 'retro_skip'], got ${JSON.stringify(legalAfterClear)}`);
    api.step({ id: 'retro-log' });
    assert.equal(api.state().mission.num, 4, 'retro-log must install 1 guardrail and advance to Stage 4');
    assert.equal(api.state().shelf.retroChips.length, 1);
  }

  // 5. Off-repo Stage 5 never opens /retro even with mistakes
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 4); // Stage 5 (offRepo: true)
    assert.equal(api.state().mission.offRepo, true);
    api.step({ id: 'wait-what' });
    api.step({ id: 'grill' }); // mistake on off-repo!
    assert.equal(api.state().mission.stageMistakes, 1);
    assert.equal(GAME_RULES.shouldOpenCampaignRetro(kernel.S), false, 'Off-repo Stage 5 must return false from shouldOpenCampaignRetro');
    api.step({ id: 'grill-me' });
    assert.equal(api.state().mission.num, 6, 'Off-repo Stage 5 must finish without opening /retro');
    assert.equal(api.state().mission.retroWindow, false);
  }

  // 6. All 5 campaign guardrails installed -> shouldOpenCampaignRetro returns false & no 4-slot cap/salvage
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 2); // Stage 3 anchor
    kernel.S.shelf.retroChips = ['tdd_seams', 'double_review', 'spec_fanout', 'smart_compact'];
    kernel.S.shelf.collectedRetroChips = ['tdd_seams', 'double_review', 'spec_fanout', 'smart_compact'];
    assert.equal(GAME_RULES.shouldOpenCampaignRetro(kernel.S), true, 'With 4/5 installed, 5th campaign guardrail must still be offered without 4-slot cap');
    for (const id of ['subagent', 'diagnose', 'diagnose']) api.step({ id });
    assert.equal(api.state().mission.retroWindow, true);
    const legal4 = legalActionIds(api.state());
    assert.equal(legal4.some((id) => id.startsWith('retro-salvage-')), false, 'With 4 guardrails installed in ship_week_v2, NO salvage must appear');
    assert.ok(legal4.includes('retro-a') && !legal4.includes('retro-b'), 'With 1 remaining guardrail, only retro-a is offered');
    api.step({ id: 'retro-a' });
    assert.equal(api.state().shelf.retroChips.length, 5, 'All 5 campaign guardrails must fit without replacing any slot');

    // Now with 5/5 installed on Stage 6 with friction -> shouldOpenCampaignRetro is false
    const { kernel: k5, api: a5 } = loadKernel();
    jumpV2Stage(a5, 1000, 5); // Stage 6
    k5.S.shelf.retroChips = ['tdd_seams', 'double_review', 'spec_fanout', 'smart_compact', 'fresh_glossary'];
    k5.S.shelf.collectedRetroChips = ['tdd_seams', 'double_review', 'spec_fanout', 'smart_compact', 'fresh_glossary'];
    k5.S.mission.stageMistakes = 2;
    assert.equal(GAME_RULES.shouldOpenCampaignRetro(k5.S), false, 'When all 5 campaign guardrails are installed, /retro must not open');
  }

  // 7. No hidden -4k Stack reduction from tookRetro in ship_week_v2
  {
    const { api: aTake } = loadKernel();
    const { api: aSkip } = loadKernel();
    for (const api of [aTake, aSkip]) {
      startCampaign(api, 1000);
      for (const id of ['setup', 'grill', 'to-spec', 'to-tickets', 'clear', 'implement', 'clear', 'implement']) api.step({ id });
      for (const id of ['triage', 'implement', 'clear', 'implement']) api.step({ id });
      for (const id of ['subagent', 'diagnose', 'diagnose']) api.step({ id });
      assert.equal(api.state().mission.retroWindow, true);
    }
    aTake.step({ id: 'retro-a' });
    aSkip.step({ id: 'retro_skip' });
    assert.equal(aTake.state().mission.num, 4);
    assert.equal(aSkip.state().mission.num, 4);
    assert.equal(aTake.state().contextK, aSkip.state().contextK, 'ship_week_v2 must NOT apply hidden -4k tookRetro discount to Stage 4 startStack');
  }

  // 8. Picking Stage 3 starts the current campaign and carries real guardrails to Stage 4.
  for (const choice of ['retro_skip','retro-a']) {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 2, {campaignVersion:3});
    assert.equal(api.state().mode, 'campaign');
    assert.equal(api.state().shelf.retroChips.length,0);
    for (const id of ['subagent','diagnose']) assert.ok(api.step(id),id);
    const vm = getViewModel(api.state(),'ru');
    assert.equal(vm.mission.retroWindow,true);
    assert.match(vm.actions.retro.find(a=>a.id==='retro_skip').label,/Следующий этап/i);
    assert.ok(api.step(choice));
    assert.equal(api.state().mission.num,4);
    assert.equal(api.state().stagesCleared,1);
    assert.equal(api.state().shelf.retroChips.length,choice==='retro_skip'?0:1);
    assert.equal(GAME_RULES.status(api.state()),'playing');
  }
});

test('Ship Week v2 Ticket 03 — Slice 2: all 5 campaign Env Guardrails (no passive token/hour discounts, exact intercepts, R16 spec_fanout)', () => {
  // 1. No passive token/hour discounts in ship_week_v2
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 8); // Stage 9
    const st = kernel.S;
    const baseImpK = GAME_RULES.tokenCost(st, 'implement');
    const baseFanK = GAME_RULES.tokenCost(st, 'implement-spec');
    st.shelf.retroChips = ['tdd_seams', 'double_review', 'spec_fanout', 'smart_compact', 'fresh_glossary'];
    st.shelf.collectedRetroChips = st.shelf.retroChips.slice();
    assert.equal(GAME_RULES.tokenCost(st, 'implement'), baseImpK, 'tdd_seams must NOT cut implement tokens in ship_week_v2');
    assert.equal(GAME_RULES.tokenCost(st, 'implement-spec'), baseFanK, 'spec_fanout must NOT cut implement-spec tokens in ship_week_v2');
    assert.equal(GAME_RULES.hourCost(st, 'compact'), 1, 'smart_compact must NOT make /compact 0h in ship_week_v2');
    // /compact compresses at normal 45%, NOT 34%
    const prevK = st.contextK;
    api.step({ id: 'compact' });
    assert.equal(api.state().contextK, Math.max(8, Math.round(prevK * 0.45)), 'smart_compact must keep 45% compact ratio in ship_week_v2');
  }

  // 2. tdd_seams (pre-commit / CI): 1x/stage stops dirty-ticket build miss AND Dumb Zone (>145k) before 0h loss / Stack bloat
  {
    // 2a. Dirty ticket build miss on Stage 2
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 1); // Stage 2
    kernel.S.shelf.retroChips = ['tdd_seams'];
    kernel.S.shelf.retroChipMeta = { tdd_seams: { stageNum: 3, isRunDay: false } };
    api.step({ id: 'triage' });
    api.step({ id: 'implement' }); // Ticket 1 done -> implementDirtyInWindow = true
    const hoursBefore = api.state().hoursLeft;
    const stackBefore = api.state().contextK;
    api.step({ id: 'implement' }); // Ticket 2 WITHOUT /clear -> intercepted by tdd_seams!
    assert.equal(api.state().hoursLeft, hoursBefore, 'tdd_seams must stop mechanical build miss BEFORE losing hours (0h lost)');
    assert.equal(api.state().contextK, stackBefore, 'tdd_seams must stop mechanical build miss BEFORE bloating Stack');
    assert.equal(api.state().lastNotice, 'tddSeamsIntercepted');
    assert.ok(api.state().synergyState.triggeredThisStep.includes('tdd_seams'));
    const vmRu = getViewModel(api.state(), 'ru');
    assert.ok(vmRu.feedback.consequence.includes('3'), `tdd_seams intercept message must cite origin stage 3: ${vmRu.feedback.consequence}`);
    // 2nd violation on the SAME stage is NOT shielded
    api.step({ id: 'implement' });
    assert.equal(api.state().hoursLeft, hoursBefore - 1, '2nd build miss on same stage must spend hours');
    assert.ok(api.state().contextK > stackBefore, '2nd build miss on same stage must bloat Stack');

    // 2b. Dumb Zone launch (>145k) intercepted 1x/stage before losing hours or triggering Tornado
    const { kernel: kD, api: aD } = loadKernel();
    jumpV2Stage(aD, 1000, 5); // Stage 6
    kD.S.shelf.retroChips = ['tdd_seams'];
    kD.S.shelf.retroChipMeta = { tdd_seams: { stageNum: 3, isRunDay: false } };
    kD.S.stack = [{ id: 'pad', kind: 'logs', label: 'pad', tokensK: 136, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    kD.S.contextK = 136;
    const hDumb = kD.S.hoursLeft;
    aD.step({ id: 'research' }); // 136 + 14 = 150k > 145k -> intercepted!
    assert.equal(aD.state().hoursLeft, hDumb, 'tdd_seams must intercept Dumb Zone launch with 0h lost');
    assert.equal(aD.state().contextK, 136, 'tdd_seams must NOT bloat Stack to 172k');
    assert.equal(aD.state().trail.tornadoHits, 0, 'tdd_seams must prevent Tactical Tornado hit');
    assert.equal(aD.state().lastNotice, 'tddSeamsIntercepted');
    // 2nd Dumb Zone launch on the SAME stage triggers Tactical Tornado!
    aD.step({ id: 'research' });
    assert.equal(aD.state().lastNotice, 'tacticalTornado');
    assert.equal(aD.state().trail.tornadoHits, 1);
  }

  // 3. double_review (CODING_STANDARDS.md): -20pp independent review risk (floor 20% in Risk Zone, debt 30% -> 10%), preserves fix cost, explicit saved-hours intercept
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 5); // Stage 6 (mudDebt)
    api.step({ id: 'research' });
    api.step({ id: 'grill' });
    api.step({ id: 'clear' }); // Smart Zone, mudDebt still active -> 30% Standards debt risk
    assert.equal(getReviewRisk(kernel.S, 'implement'), 30, 'Base debt review risk must be 30%');
    kernel.S.shelf.retroChips = ['double_review'];
    kernel.S.shelf.retroChipMeta = { double_review: { stageNum: 3, isRunDay: false } };
    assert.equal(getReviewRisk(kernel.S, 'implement'), 10, 'double_review must reduce debt risk 30% -> 10%');

    // Risk Zone floor 20% (e.g. 105k -> 35% without, 20% with double_review)
    const { kernel: kR, api: aR } = loadKernel();
    jumpV2Stage(aR, 1000, 1); // Stage 2
    aR.step({ id: 'triage' });
    kR.S.stack = [{ id: 'p', kind: 'task', label: 'p', tokensK: 90, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
    kR.S.contextK = 90; // 90 + 15 = 105k -> 36% risk (Math.round(30 + 5/45 * 50))
    assert.equal(getReviewRisk(kR.S, 'implement'), 36);
    kR.S.shelf.retroChips = ['double_review'];
    kR.S.shelf.retroChipMeta = { double_review: { stageNum: 3, isRunDay: false } };
    assert.equal(getReviewRisk(kR.S, 'implement'), 20, 'double_review must enforce 20% Risk Zone floor (36% -> 20%)');

    // Find a seed where roll lands in [0.10, 0.30) on debt build so double_review intercepts and outputs saved hours!
    let caughtDoubleReview = false;
    for (let seed = 1; seed <= 120; seed++) {
      const { kernel: kW, api: aW } = loadKernel();
      jumpV2Stage(aW, seed, 5); // Stage 6
      aW.step({ id: 'research' });
      aW.step({ id: 'grill' });
      aW.step({ id: 'clear' });
      kW.S.shelf.retroChips = ['double_review'];
      kW.S.shelf.retroChipMeta = { double_review: { stageNum: 3, isRunDay: false } };
      aW.step({ id: 'implement' });
      if (aW.state().synergyState.triggeredThisStep.includes('double_review')) {
        const vmRu = getViewModel(aW.state(), 'ru');
        const vmEn = getViewModel(aW.state(), 'en');
        assert.ok(/1[\s\u00a0]ч/.test(vmRu.feedback.consequence), `RU double_review intercept must cite saved hours: ${vmRu.feedback.consequence}`);
        assert.ok(/1[\s\u00a0]h(our)?/i.test(vmEn.feedback.consequence), `EN double_review intercept must cite saved hours: ${vmEn.feedback.consequence}`);
        caughtDoubleReview = true;
        break;
      }
    }
    assert.equal(caughtDoubleReview, true, 'double_review must deterministically intercept in the saved risk band with saved-hours message');
  }

  // 4. spec_fanout (tests/contract.spec.ts): R16 non-spoiler before Stage 9, 1x/stage Noisy Spec [Spec] 2h->1h (not D2 Risk Zone), Stage 9 D4 4h->3h
  {
    // 4a. R16: Before Stage 9, card copy must NOT mention /implement-spec in RU or EN
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 3); // Stage 4
    kernel.S.mission.noisySpec = true;
    kernel.S.mission.retroWindow = true;
    kernel.S.mission.retroChoices = ['spec_fanout', 'double_review'];
    const vm4Ru = getViewModel(kernel.S, 'ru');
    const vm4En = getViewModel(kernel.S, 'en');
    const sf4Ru = vm4Ru.mission.retroChoices[0];
    const sf4En = vm4En.mission.retroChoices[0];
    assert.equal(/implement-spec/i.test(`${sf4Ru.name} ${sf4Ru.effect}`), false, `R16 RU Stage 4 spec_fanout must NOT spoil /implement-spec: ${sf4Ru.name} / ${sf4Ru.effect}`);
    assert.equal(/implement-spec/i.test(`${sf4En.name} ${sf4En.effect}`), false, `R16 EN Stage 4 spec_fanout must NOT spoil /implement-spec: ${sf4En.name} / ${sf4En.effect}`);

    // Stage 9+: mentions /implement-spec (4h -> 3h)
    const { kernel: k9, api: a9 } = loadKernel();
    jumpV2Stage(a9, 1000, 8); // Stage 9
    k9.S.mission.retroWindow = true;
    k9.S.mission.retroChoices = ['spec_fanout'];
    const sf9Ru = getViewModel(k9.S, 'ru').mission.retroChoices[0];
    const sf9En = getViewModel(k9.S, 'en').mission.retroChoices[0];
    assert.ok(sf9Ru.effect.includes('/implement-spec'), `Stage 9 RU spec_fanout must mention /implement-spec: ${sf9Ru.effect}`);
    assert.ok(sf9En.effect.includes('/implement-spec'), `Stage 9 EN spec_fanout must mention /implement-spec: ${sf9En.effect}`);

    // 4b. Noisy Spec [Spec] bounce in Smart Zone: 2h -> 1h with spec_fanout; Risk Zone D2 stays 2h!
    let verifiedNoisyCut = false;
    let verifiedRiskZoneUnchanged = false;
    for (let seed = 1; seed <= 120 && (!verifiedNoisyCut || !verifiedRiskZoneUnchanged); seed++) {
      if (!verifiedNoisyCut) {
        const { kernel: kN, api: aN } = loadKernel();
        jumpV2Stage(aN, seed, 1); // Stage 2
        aN.step({ id: 'triage' });
        kN.S.mission.noisySpec = true;
        kN.S.stack = [];
        kN.S.contextK = 0; // Smart Zone build!
        kN.S.shelf.retroChips = ['spec_fanout'];
        kN.S.shelf.retroChipMeta = { spec_fanout: { stageNum: 3, isRunDay: false } };
        aN.step({ id: 'implement' });
        if (aN.state().mission.pendingReviewChoice) {
          assert.equal(aN.state().mission.pendingReviewChoice.fixHours, 1, 'spec_fanout must cut Smart Zone Noisy Spec [Spec] fix 2h -> 1h');
          assert.ok(aN.state().synergyState.triggeredThisStep.includes('spec_fanout'));
          verifiedNoisyCut = true;
        }
      }
      if (!verifiedRiskZoneUnchanged) {
        const { kernel: kRZ, api: aRZ } = loadKernel();
        jumpV2Stage(aRZ, seed, 1); // Stage 2
        aRZ.step({ id: 'triage' });
        kRZ.S.mission.noisySpec = true;
        kRZ.S.stack = [{ id: 'p', kind: 'task', label: 'p', tokensK: 95, noise: false, jargon: false, ephemeral: true, compacted: false, clarified: false }];
        kRZ.S.contextK = 95; // 95 + 15 = 110k -> Risk Zone D2!
        kRZ.S.shelf.retroChips = ['spec_fanout'];
        aRZ.step({ id: 'implement' });
        if (aRZ.state().mission.pendingReviewChoice) {
          assert.equal(aRZ.state().mission.pendingReviewChoice.fixHours, 2, 'spec_fanout must NOT cut Night Shift Risk Zone (D2) fix below 2h');
          verifiedRiskZoneUnchanged = true;
        }
      }
    }
    assert.equal(verifiedNoisyCut, true, 'Must verify spec_fanout cutting Noisy Spec fix 2h -> 1h');
    assert.equal(verifiedRiskZoneUnchanged, true, 'Must verify spec_fanout preserving Risk Zone D2 2h fix');

    // 4c. Stage 9 D4 conflict on /implement-spec: 4h -> 3h
    const { kernel: kD4, api: aD4 } = loadKernel();
    jumpV2Stage(aD4, 1000, 8); // Stage 9
    kD4.S.shelf.retroChips = ['spec_fanout'];
    kD4.S.shelf.retroChipMeta = { spec_fanout: { stageNum: 4, isRunDay: false } };
    aD4.step({ id: 'wait-what' });
    aD4.step({ id: 'compact' }); // compromises specCompacted for D4!
    aD4.step({ id: 'grill' });
    aD4.step({ id: 'to-spec' });
    aD4.step({ id: 'to-tickets' });
    aD4.step({ id: 'implement-spec' });
    assert.ok(aD4.state().mission.pendingReviewChoice, 'Compromised D4 must bounce');
    assert.equal(aD4.state().mission.pendingReviewChoice.fixHours, 3, 'spec_fanout must cut D4 /implement-spec fix 4h -> 3h');
    assert.ok(aD4.state().synergyState.triggeredThisStep.includes('spec_fanout'));
  }

  // 5. smart_compact (AGENTS.md): proposed after /compact on Stages 6-9, intercepts windowCompacted review bounce (saves 2h), keeps specCompacted for D4
  {
    // Proposal check: Stage 6 with stageCompacted offers smart_compact #1
    const { kernel: kP, api: aP } = loadKernel();
    jumpV2Stage(aP, 1000, 5); // Stage 6
    aP.step({ id: 'research' });
    aP.step({ id: 'compact' });
    aP.step({ id: 'grill' });
    aP.step({ id: 'clear' });
    aP.step({ id: 'implement' });
    if (aP.state().mission.pendingReviewChoice) aP.step({ id: 'review_fix' });
    assert.equal(aP.state().mission.retroWindow, true);
    assert.equal(aP.state().mission.retroChoices[0], 'smart_compact', 'Stage 6 after /compact must offer smart_compact #1');

    // Interception check: windowCompacted review risk drops 30% -> 0% and intercepts deterministically, saving 2h
    let caughtSmartCompact = false;
    for (let seed = 1; seed <= 120; seed++) {
      const { kernel: kC, api: aC } = loadKernel();
      jumpV2Stage(aC, seed, 1); // Stage 2
      aC.step({ id: 'triage' });
      kC.S.mission.windowCompacted = true;
      kC.S.stack = [];
      kC.S.contextK = 0;
      assert.equal(getReviewRisk(kC.S, 'implement'), 30, 'Without smart_compact, windowCompacted adds +30% risk');
      kC.S.shelf.retroChips = ['smart_compact'];
      kC.S.shelf.retroChipMeta = { smart_compact: { stageNum: 6, isRunDay: false } };
      assert.equal(getReviewRisk(kC.S, 'implement'), 0, 'With smart_compact (1x/stage ready), windowCompacted risk drops 30% -> 0%');
      aC.step({ id: 'implement' });
      if (aC.state().synergyState.triggeredThisStep.includes('smart_compact')) {
        assert.equal(aC.state().synergyState.usesThisStage.smart_compact, 1, 'smart_compact must consume its 1x/stage charge on intercept');
        const vmRu = getViewModel(aC.state(), 'ru');
        assert.ok(/2[\s\u00a0]ч/.test(vmRu.feedback.consequence), `smart_compact intercept must cite 2h saved: ${vmRu.feedback.consequence}`);
        caughtSmartCompact = true;
        break;
      }
    }
    assert.equal(caughtSmartCompact, true, 'smart_compact must deterministically intercept windowCompacted bounce');

    // specCompacted for D4 is preserved even when smart_compact is installed
    const { kernel: kS9, api: aS9 } = loadKernel();
    jumpV2Stage(aS9, 1000, 8); // Stage 9
    kS9.S.shelf.retroChips = ['smart_compact'];
    aS9.step({ id: 'wait-what' });
    aS9.step({ id: 'compact' });
    aS9.step({ id: 'grill' });
    aS9.step({ id: 'to-spec' });
    aS9.step({ id: 'to-tickets' });
    assert.equal(aS9.state().mission.specCompacted, true, 'smart_compact must preserve m.specCompacted for D4');
    assert.equal(getReviewRisk(aS9.state(), 'implement-spec'), 100, 'D4 conflict risk must stay 100% with specCompacted despite smart_compact');
  }

  // 6. fresh_glossary (lint:glossary): proposed on Stage 4 glossary mismatch; auto-clarifies starting jargon on repo Stage 9-10, NOT off-repo Stage 5
  {
    // 6a. Proposal on Stage 4 after cart.discount.test.ts fail
    const { api: a4 } = loadKernel();
    jumpV2Stage(a4, 1000, 3); // Stage 4
    a4.step({ id: 'handoff' });
    a4.step({ id: 'prototype' });
    a4.step({ id: 'handoff' });
    a4.step({ id: 'grill' });
    a4.step({ id: 'glossary_vague' });
    a4.step({ id: 'to-spec' });
    a4.step({ id: 'to-tickets' });
    a4.step({ id: 'clear' });
    a4.step({ id: 'implement' });
    if (a4.state().mission.pendingReviewChoice) a4.step({ id: 'review_fix' });
    a4.step({ id: 'clear' });
    a4.step({ id: 'implement' });
    if (a4.state().mission.pendingReviewChoice) a4.step({ id: 'review_fix' });
    assert.equal(a4.state().mission.retroWindow, true);
    assert.equal(a4.state().mission.retroChoices[0], 'fresh_glossary', 'Stage 4 after glossary mismatch must offer fresh_glossary #1');

    // 6b. Auto-clarifies starting jargon on repo Stage 9 entry (with GLOSSARY.md), NOT on off-repo Stage 5
    const { kernel: kC, api: aC } = loadKernel();
    startCampaign(aC, 1000);
    // Advance to Stage 8 cleanly via solver, install fresh_glossary, then enter Stage 9
    const opt = makePolicy('optimal');
    let guard = 0;
    while (GAME_RULES.status(aC.state()) === 'playing' && aC.state().mission.num < 5 && guard++ < 80) {
      if (aC.state().mission.num === 4 && !kC.S.shelf.retroChips.includes('fresh_glossary')) {
        kC.S.shelf.retroChips.push('fresh_glossary');
        kC.S.shelf.collectedRetroChips.push('fresh_glossary');
        kC.S.shelf.retroChipMeta.fresh_glossary = { stageNum: 4, isRunDay: false };
      }
      const act = opt({ observation: GAME_RULES.env.observe(aC.state()), legal: legalActionIds(aC.state()) });
      aC.step({ id: act });
    }
    assert.equal(aC.state().mission.num, 5);
    assert.equal(aC.state().mission.offRepo, true);
    assert.equal(aC.state().mission.jargonFog, true, 'fresh_glossary must NOT clear starting jargon on off-repo Stage 5');
    assert.equal(aC.state().mission.jargonCleared, false);

    while (GAME_RULES.status(aC.state()) === 'playing' && aC.state().mission.num < 9 && guard++ < 200) {
      const act = opt({ observation: GAME_RULES.env.observe(aC.state()), legal: legalActionIds(aC.state()) });
      aC.step({ id: act });
    }
    assert.equal(aC.state().mission.num, 9);
    assert.equal(aC.state().mission.offRepo, false);
    assert.equal(aC.state().shelf.glossary, true);
    assert.equal(aC.state().mission.jargonFog, false, 'fresh_glossary must auto-clarify starting jargon on repo Stage 9');
    assert.equal(aC.state().mission.jargonCleared, true);
    assert.equal(aC.state().stack.some((b) => b.jargon), false, 'No unclarified jargon blocks may remain on Stage 9 with fresh_glossary');
    const vm9 = getViewModel(aC.state(), 'ru');
    assert.ok(
      (vm9.mission.trailEffects || []).some((tr) => tr.id === 'fresh-glossary-start'),
      `Stage 9 with fresh_glossary must show explicit intercept line in trailEffects: ${JSON.stringify(vm9.mission.trailEffects)}`,
    );
  }
});

test('Ship Week v2 Ticket 03 — Slice 3: Repo Files guardrail previews (buildShelfItemMeta), retroReason, R18 on-demand debrief, solver, and UI wiring', () => {
  // 1. Installed campaign guardrails appear in view.shelf with real env file names, buildShelfItemMeta role/preview, R16 safety, and active-stage trigger highlight
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 3); // Stage 4 (< 9 for R16 check!)
    kernel.S.shelf.retroChips = ['tdd_seams', 'double_review', 'spec_fanout', 'smart_compact', 'fresh_glossary'];
    kernel.S.shelf.retroChipMeta = {
      tdd_seams: { stageNum: 3, isRunDay: false },
      double_review: { stageNum: 3, isRunDay: false },
      spec_fanout: { stageNum: 4, isRunDay: false },
      smart_compact: { stageNum: 6, isRunDay: false },
      fresh_glossary: { stageNum: 4, isRunDay: false },
    };
    kernel.S.synergyState.triggeredThisStage = ['tdd_seams'];
    const expectedFiles = {
      'chip-tdd_seams': 'pre-commit / CI',
      'chip-double_review': 'CODING_STANDARDS.md',
      'chip-spec_fanout': 'tests/contract.spec.ts',
      'chip-smart_compact': 'AGENTS.md',
      'chip-fresh_glossary': 'lint:glossary',
    };
    for (const loc of ['ru', 'en']) {
      const vm = getViewModel(kernel.S, loc);
      for (const [id, fileCode] of Object.entries(expectedFiles)) {
        const item = vm.shelf.find((it) => it.id === id);
        assert.ok(item, `${loc}: installed guardrail ${id} must appear in view.shelf`);
        assert.equal(item.isGuardrailFile, true, `${loc}: ${id} must have isGuardrailFile=true`);
        assert.equal(item.code, fileCode, `${loc}: ${id} must display real env file "${fileCode}", got "${item.code}"`);
        assert.ok(item.role && item.role.length > 5, `${loc}: ${id} must include role from buildShelfItemMeta`);
        assert.ok(item.preview && item.preview.length > 10, `${loc}: ${id} must include preview snippet from buildShelfItemMeta`);
        if (loc === 'en') {
          assert.equal(/[А-Яа-яЁё]/.test(`${item.code} ${item.label} ${item.role} ${item.preview}`), false, `EN shelf guardrail ${id} leaked Cyrillic`);
        }
      }
      const tddItem = vm.shelf.find((it) => it.id === 'chip-tdd_seams');
      assert.equal(tddItem.triggeredThisStage, true, `${loc}: tdd_seams must report triggeredThisStage=true`);
      const specItem = vm.shelf.find((it) => it.id === 'chip-spec_fanout');
      assert.equal(/implement-spec/i.test(`${specItem.label} ${specItem.role} ${specItem.preview}`), false, `${loc}: Stage 4 spec_fanout shelf preview must not spoil /implement-spec (R16)`);
    }
  }

  // 2. Campaign retroWindow exposes 1-2 line mission.retroReason (RU + EN, 0 Cyrillic in EN) and debrief.count
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 2); // Stage 3 anchor
    for (const id of ['subagent', 'diagnose', 'diagnose']) api.step({ id });
    assert.equal(api.state().mission.retroWindow, true);
    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    assert.ok(vmRu.mission.retroReason && vmRu.mission.retroReason.length > 10, `RU retroReason must be populated: ${vmRu.mission.retroReason}`);
    assert.ok(vmEn.mission.retroReason && vmEn.mission.retroReason.length > 10, `EN retroReason must be populated: ${vmEn.mission.retroReason}`);
    assert.equal(/[А-Яа-яЁё]/.test(vmEn.mission.retroReason), false, `EN retroReason leaked Cyrillic: ${vmEn.mission.retroReason}`);
    assert.ok(vmRu.debrief.count >= 3, `Stage 3 debrief.count must include all stage moves, got ${vmRu.debrief.count}`);
  }

  // 3. Stage finishing WITHOUT /retro exposes observable 1-line transition summary AND lastStageDebrief (hadEvents true when mistake/L2 occurred)
  {
    const { api } = loadKernel();
    startCampaign(api, 1000);
    // Clean Stage 1 -> Stage 2 without /retro
    for (const id of ['setup', 'grill', 'to-spec', 'to-tickets', 'clear', 'implement', 'clear', 'implement']) api.step({ id });
    assert.equal(api.state().mission.num, 2);
    const vmClean = getViewModel(api.state(), 'ru');
    assert.ok(vmClean.feedback.consequence.includes('SPEC.md') && vmClean.feedback.consequence.includes('GLOSSARY.md'), `Stage 1 transition summary must show observable Repo Files handoff: ${vmClean.feedback.consequence}`);
    assert.ok(vmClean.lastStageDebrief && vmClean.lastStageDebrief.withoutRetro === true);
    assert.equal(vmClean.lastStageDebrief.hadEvents, false, 'Clean Stage 1 must set lastStageDebrief.hadEvents=false');
    assert.equal(vmClean.lastStageDebrief.count, 8, 'The final implementation counts toward the completed stage');
    assert.equal(vmClean.lastStageDebrief.hoursLimit, 12);
    assert.equal(vmClean.lastStageDebrief.hoursLeft, 3, 'Use the previous deadline, before the next task resets the budget');
    assert.match(vmClean.lastStageDebrief.result, /2\sтикета.*PR принят/);
    assert.match(getViewModel(api.state(), 'en').lastStageDebrief.result, /2\stickets.*PR.*merged/);

    // Stage 1 with mistake -> Stage 2 without /retro -> lastStageDebrief.hadEvents = true
    const { api: apiErr } = loadKernel();
    startCampaign(apiErr, 1000);
    apiErr.step({ id: 'to-spec' }); // shielded mistake (still recorded in levelLog as !ok)
    for (const id of ['setup', 'grill', 'to-spec', 'to-tickets', 'clear', 'implement', 'clear', 'implement']) apiErr.step({ id });
    assert.equal(apiErr.state().mission.num, 2);
    const vmErr = getViewModel(apiErr.state(), 'ru');
    assert.equal(vmErr.lastStageDebrief.withoutRetro, true);
    assert.equal(vmErr.lastStageDebrief.hadEvents, true, 'Stage 1 with mistake must set lastStageDebrief.hadEvents=true for on-demand R18 debrief button');
    assert.ok(vmErr.lastStageDebrief.count >= 9, `lastStageDebrief must preserve Stage 1 move log, got ${vmErr.lastStageDebrief.count}`);
  }

  // 4. Auto-solver (optimal, cautious, realistic) picks retro-a before /clear and retro-log after /clear in campaign retroWindow
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 2); // Stage 3 anchor
    for (const id of ['subagent', 'diagnose', 'diagnose']) api.step({ id });
    assert.equal(api.state().mission.retroWindow, true);
    const obsBefore = GAME_RULES.env.observe(api.state());
    const legalBefore = legalActionIds(api.state());
    for (const mode of ['optimal', 'cautious', 'realistic']) {
      const pick = makePolicy(mode)({ observation: obsBefore, legal: legalBefore });
      assert.equal(pick, 'retro-a', `${mode} must pick retro-a before /clear in campaign retroWindow, got ${pick}`);
    }
    api.step({ id: 'clear' });
    const obsAfter = GAME_RULES.env.observe(api.state());
    const legalAfter = legalActionIds(api.state());
    for (const mode of ['optimal', 'cautious', 'realistic']) {
      const pick = makePolicy(mode)({ observation: obsAfter, legal: legalAfter });
      assert.equal(pick, 'retro-log', `${mode} must pick retro-log after /clear in campaign retroWindow, got ${pick}`);
    }
  }

  // 5. UI static contract check: main.js & index.html wire on-demand debrief, hide auto-debrief/salvage/0-of-4 in campaign_interceptors, and render retro_skip
  {
    const mainJs = readFileSync(new URL('../../public/play/main.js', import.meta.url), 'utf8');
    const html = readFileSync(new URL('../../public/play/index.html', import.meta.url), 'utf8');
    assert.ok(mainJs.includes('retro-debrief-btn'), 'main.js must wire on-demand #retro-debrief-btn in /retro header');
    assert.ok(mainJs.includes('transition-debrief-btn'), 'main.js must wire on-demand #transition-debrief-btn in non-retro transition strip');
    assert.ok(mainJs.includes('retro_skip'), 'main.js must wire 1-click retro_skip button');
    assert.ok(mainJs.includes('isGuardrailFile'), 'main.js must render campaign Env Guardrail files inside #shelf-items');
    assert.ok(html.includes('retro-debrief-btn') || mainJs.includes('id="retro-debrief-btn"') || mainJs.includes("id = 'retro-debrief-btn'"), 'UI must expose #retro-debrief-btn');
  }
});

// =========================================================================
// Ship Week v2 — Ticket 05: Play-first onboarding, Tutorial Shield (stepSeq),
// stepped Act 2 badges, neutral L1/L2 hints, mode-aware Guide/Codex & Bridge
// =========================================================================

test('Ship Week v2 T05 (Slice 1): rolledBack freezes S.turn and RNG while incrementing monotonic stepSeq, and uses two-resource Tutorial Shield copy', () => {
  const { api } = loadKernel();
  startCampaign(api, 11);

  const s0 = api.state();
  assert.equal(s0.turn, 0);
  assert.equal(s0.stepSeq, 0);
  const rng0 = s0._rng;
  assert.equal(getViewModel(s0, 'ru').hud.moves, 0);

  // 1st shielded mistake: S.turn stays 0, _rng stays identical, stepSeq increments to 1
  api.step('to-spec');
  const s1 = api.state();
  assert.equal(s1.rolledBack, true);
  assert.equal(s1.turn, 0, 'Rolled-back move MUST NOT increment S.turn');
  assert.equal(s1.stepSeq, 1, 'Monotonic stepSeq MUST increment on rolled-back move');
  assert.equal(s1._rng, rng0, 'Rolled-back move MUST NOT shift RNG');
  assert.equal(getViewModel(s1, 'ru').hud.moves, 0, 'view.hud.moves MUST remain 0 after rollback');

  // Two-resource shield text in ship_week_v2 MUST NOT mention Repo Health / Здоровье репо
  const vm1Ru = getViewModel(s1, 'ru');
  const vm1En = getViewModel(s1, 'en');
  assert.equal(/Здоровь\w*\s+репо/i.test(vm1Ru.feedback.consequence), false, `RU shield feedback leaked Repo Health: ${vm1Ru.feedback.consequence}`);
  assert.equal(/Repo Health/i.test(vm1En.feedback.consequence), false, `EN shield feedback leaked Repo Health: ${vm1En.feedback.consequence}`);
  assert.match(vm1Ru.feedback.consequence, /Часы до релиза/i);
  assert.match(vm1En.feedback.consequence, /Hours to Ship/i);

  // 2nd distinct shielded mistake: S.turn STILL 0, stepSeq increments to 2
  api.step('clear');
  const s2 = api.state();
  assert.equal(s2.rolledBack, true);
  assert.equal(s2.turn, 0, '2nd rolled-back move MUST still keep S.turn === 0');
  assert.equal(s2.stepSeq, 2, 'stepSeq MUST increment monotonically to 2');
  assert.equal(s2._rng, rng0, '2nd rolled-back move MUST still preserve RNG');

  // First valid move: S.turn increments to 1, stepSeq increments to 3
  api.step('setup');
  const s3 = api.state();
  assert.equal(s3.rolledBack, false);
  assert.equal(s3.turn, 1, 'First non-rolled-back move increments S.turn to 1');
  assert.equal(s3.stepSeq, 3, 'stepSeq increments monotonically to 3');
  assert.equal(getViewModel(s3, 'ru').hud.moves, 1);
});

test('Ship Week v2 T05 (Slice 2): steppedAct2Badges — Stage 1 omits red docs/agents, Act 2 shows 1-time calm new-stage symptom only, Act 3 & replays show none, strip_act2_shift updated', () => {
  // 1. Stage 1 start (run 0): no red docs/agents symptom priority
  {
    const { api } = loadKernel();
    startCampaign(api, 1000, { campaignRunCount: 0 });
    const vm1 = getViewModel(api.state(), 'ru');
    assert.equal(vm1.campaign.showSymptomBadges, true);
    assert.equal(vm1.mission.activeSymptoms.some((s) => s.id === 'no-setup'), false, 'Stage 1 start must not show red docs/agents priority badge');
  }

  // 2. Act 1 Stages 2-3 (run 0): badges active (non-calm)
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 1, { campaignRunCount: 0 }); // Stage 2
    const vm2 = getViewModel(api.state(), 'ru');
    assert.ok(vm2.mission.activeSymptoms.some((s) => s.id === 'backlog' && !s.calm), 'Stage 2 must keep Act 1 backlog badge');

    jumpV2Stage(api, 1000, 2, { campaignRunCount: 0 }); // Stage 3
    const vm3 = getViewModel(api.state(), 'ru');
    assert.ok(vm3.mission.activeSymptoms.some((s) => s.id === 'bug' && !s.calm), 'Stage 3 must keep Act 1 bug badge');
  }

  // 3. Act 2 Stages 4-6 (run 0): ONLY the new stage symptom with calm: true; familiar Act 1 symptoms suppressed
  {
    // Stage 4: ui-fog only (even if Risk Zone is triggered)
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 3, { campaignRunCount: 0 }); // Stage 4
    const vm4 = getViewModel(api.state(), 'ru');
    assert.equal(vm4.campaign.showSymptomBadges, false);
    assert.deepEqual(vm4.mission.activeSymptoms.map((s) => ({ id: s.id, calm: Boolean(s.calm) })), [{ id: 'ui-fog', calm: true }]);
    // Resolve ui-fog -> disappears
    api.step('handoff');
    api.step('prototype');
    api.step('handoff');
    assert.deepEqual(getViewModel(api.state(), 'ru').mission.activeSymptoms, [], 'Stage 4 calm ui-fog badge must clear once resolved');
    // Familiar symptom (risk-zone) must NOT appear in Act 2
    kernel.S.stack.push({ id: 'extra', kind: 'logs', label: 'extra', tokensK: 90, noise: true, jargon: false, ephemeral: true, compacted: false, clarified: false });
    kernel.S.contextK += 90;
    kernel.S.zone = { id: 'risk' };
    assert.deepEqual(getViewModel(kernel.S, 'ru').mission.activeSymptoms, [], 'Act 2 must not re-show familiar Act 1 risk-zone badge');

    // Stage 5: jargon only (off-repo is not shown as a badge)
    jumpV2Stage(api, 1000, 4, { campaignRunCount: 0 }); // Stage 5
    const vm5 = getViewModel(api.state(), 'ru');
    assert.deepEqual(vm5.mission.activeSymptoms.map((s) => ({ id: s.id, calm: Boolean(s.calm) })), [{ id: 'jargon', calm: true }]);
    api.step('wait-what');
    assert.deepEqual(getViewModel(api.state(), 'ru').mission.activeSymptoms, [], 'Stage 5 calm jargon badge must clear once resolved');

    // Stage 6: api only (mud/tech-debt is NOT badged in Act 2, only new Chuжой API)
    jumpV2Stage(api, 1000, 5, { campaignRunCount: 0 }); // Stage 6
    const vm6 = getViewModel(api.state(), 'ru');
    assert.deepEqual(vm6.mission.activeSymptoms.map((s) => ({ id: s.id, calm: Boolean(s.calm) })), [{ id: 'api', calm: true }]);
    api.step('research');
    assert.deepEqual(getViewModel(api.state(), 'ru').mission.activeSymptoms, [], 'Stage 6 calm api badge must clear once resolved');
  }

  // 4. Act 3 (Stages 7-10, run 0): 0 symptom badges
  for (const idx of [6, 7, 8, 9]) {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, idx, { campaignRunCount: 0 });
    assert.deepEqual(getViewModel(api.state(), 'ru').mission.activeSymptoms, [], `Act 3 Stage ${idx + 1} must have 0 symptom badges`);
  }

  // 5. Replays (campaignRunCount >= 1): 0 symptom badges across Acts 1, 2, 3
  for (const idx of [0, 1, 2, 3, 4, 5, 6]) {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, idx, { campaignRunCount: 1 });
    const vmRep = getViewModel(api.state(), 'ru');
    assert.equal(vmRep.campaign.showSymptomBadges, false, `Replay Stage ${idx + 1} must turn off showSymptomBadges`);
    assert.deepEqual(vmRep.mission.activeSymptoms, [], `Replay Stage ${idx + 1} must have 0 symptom badges`);
  }

  // 6. strip_act2_shift Panel 2 Matt line updated for stepped Act 2 badges while preserving signature greeting
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  const ruP2 = ru.strips.strip_act2_shift.panels[1].bubbles[0].text;
  const enP2 = en.strips.strip_act2_shift.panels[1].bubbles[0].text;
  assert.ok(ruP2.includes('Ну что, волшебники?'), `RU strip_act2_shift P2 must preserve greeting: ${ruP2}`);
  assert.ok(/нов\w*\s+симптом|этап/i.test(ruP2), `RU strip_act2_shift P2 must explain calm new-stage symptom note: ${ruP2}`);
  assert.ok(enP2.includes("What's up, wizards?"), `EN strip_act2_shift P2 must preserve greeting: ${enP2}`);
  assert.ok(/new\s+symptom|each\s+stage/i.test(enP2), `EN strip_act2_shift P2 must explain calm new-stage symptom note: ${enP2}`);
});

test('Ship Week v2 T05 (Slice 3): neutral symptomHintsUsed (L1) & directHintsUsed (L2) without Rank, R18 usedDirectHint tag, and Stage 9 L1-only Check Shift', () => {
  // 1. Stage 1: L1 & L2 counters are neutral, zero Rank penalty, and L2 tags the executed move in R18 debrief
  {
    const { kernel, api } = loadKernel();
    startCampaign(api, 1000);
    assert.equal(kernel.S.symptomHintsUsed, 0);
    assert.equal(kernel.S.directHintsUsed, 0);
    assert.equal(getViewModel(kernel.S, 'ru').rank, null);

    const h1 = requestHint(kernel.S, 'ru', { level: 1, record: true });
    assert.equal(h1.level, 1);
    assert.equal(h1.actionId, null);
    assert.equal(h1.canRevealDirect, true);
    assert.equal(kernel.S.symptomHintsUsed, 1);
    assert.equal(kernel.S.mission.symptomHintsUsed, 1);
    assert.equal(kernel.S.directHintsUsed, 0);

    const h2 = requestHint(kernel.S, 'ru', { level: 2, record: true });
    assert.equal(h2.level, 2);
    assert.ok(h2.actionId);
    assert.equal(kernel.S.directHintsUsed, 1);
    assert.equal(kernel.S.mission.directHintsUsed, 1);
    assert.equal(getViewModel(kernel.S, 'ru').rank, null, 'ship_week_v2 must keep view.rank === null after L2 hint');

    const vmBeforeStep = getViewModel(kernel.S, 'ru');
    assert.equal(vmBeforeStep.campaign.symptomHintsUsed, 1);
    assert.equal(vmBeforeStep.campaign.directHintsUsed, 1);
    assert.equal(vmBeforeStep.mission.symptomHintsUsed, 1);
    assert.equal(vmBeforeStep.mission.directHintsUsed, 1);

    // Execute move after L2 -> tagged usedDirectHint: true; next move without L2 -> usedDirectHint: false
    api.step(h2.actionId);
    const deb1 = getViewModel(kernel.S, 'ru').debrief.entries;
    assert.equal(deb1[0].usedDirectHint, true, 'Move taken after L2 hint must carry usedDirectHint=true for R18 debrief');
    const nextRec = GAME_RULES.recommendAction(kernel.S, api.legalActions());
    api.step(nextRec);
    const deb2 = getViewModel(kernel.S, 'ru').debrief.entries;
    assert.equal(deb2[1].usedDirectHint, false, 'Subsequent move without L2 hint must carry usedDirectHint=false');

    // preserveMonotonicRunFlags preserves both symptomHintsUsed and directHintsUsed
    const freshTarget = GAME_RULES.makeCampaignState(1000, { rand: () => 0.5 });
    GAME_RULES.preserveMonotonicRunFlags(freshTarget, kernel.S);
    assert.equal(freshTarget.symptomHintsUsed, 1);
    assert.equal(freshTarget.directHintsUsed, 1);
  }

  // 2. Stage 9 (Check Shift): L1 works & records symptomHintsUsed, L2 is strictly blocked without spoiler or directHintsUsed increment
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 8); // Stage 9
    assert.equal(getViewModel(kernel.S, 'ru').mission.checkShift, true);

    const l1 = requestHint(kernel.S, 'ru', { level: 1, record: true });
    assert.equal(l1.level, 1);
    assert.equal(l1.actionId, null);
    assert.equal(l1.canRevealDirect, false);
    assert.equal(l1.checkShiftBlocked, false);
    assert.equal(kernel.S.symptomHintsUsed, 1);
    assert.equal(kernel.S.directHintsUsed, 0);

    const l2 = requestHint(kernel.S, 'ru', { level: 2, record: true });
    assert.equal(l2.blocked, true);
    assert.equal(l2.checkShiftBlocked, true);
    assert.equal(l2.actionId, null);
    assert.equal(kernel.S.directHintsUsed, 0, 'Blocked Stage 9 L2 must NOT increment directHintsUsed');
  }
});

test('Ship Week v2 T05 (Slice 4): mode-aware Skill Codex (32k vs 42k /handoff, 2-step /diagnosing-bugs, K7 /implement-spec, campaign vs roguelite /retro, ?codex=1 footnote) and dual-profile tourStepsV2', () => {
  const v2 = GAME_RULES.MODE_POLICIES.ship_week_v2;
  const rg = GAME_RULES.MODE_POLICIES.roguelite_v1;
  const cyrillicRe = /[А-Яа-яЁё]/;

  for (const loc of ['ru', 'en']) {
    const cDef = CODEX_MOD.getCodex(loc); // default for ?codex=1 -> ship_week_v2
    const cV2 = CODEX_MOD.getCodex(loc, v2);
    const cRg = CODEX_MOD.getCodex(loc, rg);

    const card = (c, id) => c.cards.find((x) => x.id === id);
    const bnd = (c, id) => c.boundaryTree.find((x) => x.id === id);

    // Default matches ship_week_v2
    assert.equal(card(cDef, 'handoff').shelfEffect, card(cV2, 'handoff').shelfEffect);
    assert.ok(cDef.labels.sideModeFootnote && cDef.labels.sideModeFootnote.length > 20, `${loc} codex must expose sideModeFootnote`);

    // /handoff 32k (ship_week_v2) vs 42k (roguelite_v1)
    assert.match(card(cV2, 'handoff').shelfEffect, /32k/);
    assert.equal(/42k/.test(card(cV2, 'handoff').shelfEffect), false);
    assert.match(card(cRg, 'handoff').shelfEffect, /42k/);
    assert.match(bnd(cV2, 'handoff').whenYes, /32k/);
    assert.match(bnd(cRg, 'handoff').whenYes, /42k/);

    // 2-step /diagnosing-bugs in ship_week_v2
    assert.match(card(cV2, 'diagnose').shelfEffect, /2[\s\u00a0]шаг|Шаг\s*1|2-step|Step\s*1/i);

    // K7 /implement-spec in ship_week_v2 (clean fan-out vs compromised spec, no Repo Health)
    const implV2 = `${card(cV2, 'implement-spec').shelfEffect} ${card(cV2, 'implement-spec').avoidWhen}`;
    assert.equal(/Здоровь\w*\s+репо|Repo Health/i.test(implV2), false, `${loc} v2 /implement-spec must not mention Repo Health`);
    assert.match(implV2, /1[\s\u00a0]ч|1h|4[\s\u00a0]ч|4h|конфликт|conflict/i);

    // /retro: 5 campaign guardrails without 4-slot cap/salvage in v2 vs 4 slots in roguelite_v1
    const retroV2 = `${card(cV2, 'retro').shelfEffect} ${card(cV2, 'retro').avoidWhen}`;
    const retroRg = `${card(cRg, 'retro').shelfEffect} ${card(cRg, 'retro').avoidWhen}`;
    assert.match(retroV2, /5[\s\u00a0](?:постоянн|защит|кампаний|permanent|campaign|guardrail)/i);
    assert.match(retroRg, /4[\s\u00a0](?:слот|Env Guardrail slot|slot)/i);

    if (loc === 'en') {
      assert.equal(cyrillicRe.test(JSON.stringify(cV2)), false, 'EN ship_week_v2 Codex leaked Cyrillic');
      assert.equal(cyrillicRe.test(JSON.stringify(cRg)), false, 'EN roguelite_v1 Codex leaked Cyrillic');
    }
  }

  // Dual-profile tourStepsV2 (2 resources + focused table) vs tourSteps (roguelite_v1 with Repo Health)
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));
  assert.equal(Array.isArray(ru.tourStepsV2) && ru.tourStepsV2.length, 4, 'RU tourStepsV2 must have 4 steps');
  assert.equal(Array.isArray(en.tourStepsV2) && en.tourStepsV2.length, 4, 'EN tourStepsV2 must have 4 steps');
  assert.equal(/Здоровь\w*\s+репо/i.test(JSON.stringify(ru.tourStepsV2)), false, 'RU tourStepsV2 must not mention Repo Health');
  assert.equal(/Repo Health/i.test(JSON.stringify(en.tourStepsV2)), false, 'EN tourStepsV2 must not mention Repo Health');
  assert.equal(cyrillicRe.test(JSON.stringify(en.tourStepsV2)), false, 'EN tourStepsV2 leaked Cyrillic');
});

test('Ship Week v2 T06 (Slice 1): riskZoneEntries edge counting, Tutorial Shield rollback isolation, R18 log metadata (300 cap), and preserveMonotonicRunFlags', () => {
  // 1. Tutorial Shield rollback on Stage 1 does NOT mutate peakTokens, peakContextStage, riskZoneEntries, or stageExceededSmart
  {
    const { kernel, api } = loadKernel();
    startCampaign(api, 1000);
    const S = kernel.S;
    assert.equal(S.trail.riskZoneEntries, 0);
    assert.equal(S.peakTokens, 24);
    assert.equal(S.peakContextStage, 1);

    // Push near 100k artificially before a shielded mistake so the failed move would cross >100k
    S.stack = [{ id: 'blk-1', kind: 'task', tokensK: 92, noise: false, jargon: false }];
    S.contextK = 92;
    S.tokens = 92;
    S.peakTokens = 92;
    S.peakContextStage = 1;
    S._wasAboveSmart = false;

    // Trigger shielded mistake on Stage 1 (to-spec before grill -> misalignment -> rolledBack=true)
    api.step('to-spec');
    assert.equal(S.rolledBack, true, 'First Stage 1 mistake must be rolled back by Tutorial Shield');
    assert.equal(S.peakTokens, 92, 'Tutorial Shield rollback must NOT raise peakTokens');
    assert.equal(S.peakContextStage, 1, 'Tutorial Shield rollback must keep peakContextStage intact');
    assert.equal(S.trail.riskZoneEntries, 0, 'Tutorial Shield rollback must NOT increment riskZoneEntries');
    assert.equal(Boolean(S.mission.stageExceededSmart), false, 'Tutorial Shield rollback must NOT set stageExceededSmart');
  }

  // 2. Edge-triggered riskZoneEntries: <=100k -> >100k = +1, staying >100k does not re-increment, /clear then >100k = +1, separate from riskBuilds
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 1000, 8); // Stage 9 starts at 98k (<= 100k)
    const S = kernel.S;
    assert.ok(S.contextK <= 100, `Stage 9 starts <=100k, got ${S.contextK}k`);
    assert.equal(S.trail.riskZoneEntries, 0);
    // Planning move without /clear crosses <=100k -> >100k
    api.step('wait-what');
    assert.ok(S.contextK > 100, `Expected >100k after /wait-what from 98k, got ${S.contextK}k`);
    assert.equal(S.trail.riskZoneEntries, 1, 'Crossing <=100k -> >100k must count exactly 1 riskZoneEntries');
    assert.equal(S.trail.riskBuilds, 0, 'Planning into Risk Zone must NOT increment riskBuilds');
    assert.equal(S.peakTokens, S.contextK);
    assert.equal(S.peakContextStage, 9);

    // Staying >100k on the next planning move must NOT re-increment riskZoneEntries
    api.step('grill');
    assert.ok(S.contextK > 100);
    assert.equal(S.trail.riskZoneEntries, 1, 'Remaining >100k must NOT double-count riskZoneEntries');

    // Clearing drops back <=100k; crossing >100k again counts as a 2nd entry
    api.step('clear');
    assert.equal(S.contextK, 0);
    assert.equal(S.trail.riskZoneEntries, 1, 'Dropping back <=100k keeps riskZoneEntries at 1');
    S.stack = [{ id: 'blk-ov', kind: 'task', tokensK: 108, noise: false, jargon: false }];
    api.step('wait-what');
    assert.equal(S.trail.riskZoneEntries, 2, 'Second crossing <=100k -> >100k must increment riskZoneEntries to 2');
  }

  // 3. R18 log entries carry stageNum, localized stageTitle, usedDirectHint; runLog retains up to 300 entries
  {
    const { kernel, api } = loadKernel();
    startCampaign(api, 1000);
    const S = kernel.S;
    const h2 = requestHint(S, 'ru', { level: 2, record: true });
    api.step(h2.actionId);

    const rawEntry = S.runLog[0];
    assert.equal(rawEntry.stageNum, 1, 'raw runLog entry must store stageNum');
    assert.ok(rawEntry.stageTitle, 'raw runLog entry must store stageTitle');
    assert.equal(rawEntry.usedDirectHint, true, 'raw runLog entry must store usedDirectHint');

    const vmRu = getViewModel(S, 'ru');
    const vmEn = getViewModel(S, 'en');
    assert.equal(vmRu.debrief.runEntries[0].stageNum, 1);
    assert.ok(typeof vmRu.debrief.runEntries[0].stageTitle === 'string' && vmRu.debrief.runEntries[0].stageTitle.length > 0);
    assert.ok(typeof vmEn.debrief.runEntries[0].stageTitle === 'string' && vmEn.debrief.runEntries[0].stageTitle.length > 0);
    assert.equal(/[А-Яа-яЁё]/.test(vmEn.debrief.runEntries[0].stageTitle), false, 'EN stageTitle must not contain Cyrillic');

    // Run log cap is 300 (not 200)
    S.runLog = Array.from({ length: 299 }, (_, i) => ({
      action: 'clear',
      ok: true,
      notice: 'cleared',
      rec: '',
      rolledBack: false,
      usedDirectHint: false,
      stageNum: 1,
      stageTitle: `S${i}`,
    }));
    const rec = GAME_RULES.recommendAction(S, api.legalActions());
    api.step(rec);
    assert.equal(S.runLog.length, 300, 'S.runLog must allow 300 entries');
    const rec2 = GAME_RULES.recommendAction(S, api.legalActions());
    api.step(rec2);
    assert.equal(S.runLog.length, 300, 'S.runLog must cap at 300 entries');
  }

  // 4. preserveMonotonicRunFlags rolls back stage metrics & runLog via snapshot, but monotonically carries stageRetries, retriedStages, symptomHintsUsed, directHintsUsed, failedAttemptPatterns
  {
    const { kernel, api } = loadKernel();
    startCampaign(api, 1000);
    const entrySnap = api.snapshot();
    const S = kernel.S;
    requestHint(S, 'ru', { level: 1, record: true });
    requestHint(S, 'ru', { level: 2, record: true });
    S.peakTokens = 132;
    S.peakContextStage = 4;
    S.trail.riskZoneEntries = 2;
    S.trail.riskBuilds = 1;
    S.trail.tornadoHits = 1;
    S.trail.reviewBounces = 1;
    S.trail.guardrailIntercepts = 2;
    S.levelLog = [{ action: 'to-spec', ok: false, notice: 'misalignment', rec: 'grill', stageNum: 1 }];
    S.runLog = [...S.runLog, ...S.levelLog];

    const restored = structuredClone(entrySnap);
    GAME_RULES.preserveMonotonicRunFlags(restored, S, { recordRetry: true, retryStageNum: 1 });
    // Stage metrics & runLog stay rolled back to entrySnap
    assert.equal(restored.peakTokens, entrySnap.peakTokens);
    assert.equal(restored.trail.riskZoneEntries, 0);
    assert.equal(restored.trail.riskBuilds, 0);
    assert.equal(restored.trail.tornadoHits, 0);
    assert.equal(restored.trail.reviewBounces, 0);
    assert.equal(restored.trail.guardrailIntercepts, 0);
    assert.equal(restored.runLog.length, entrySnap.runLog.length);
    // Monotonic flags are carried forward
    assert.equal(restored.stageRetries, 1);
    assert.deepEqual(restored.retriedStages, [1]);
    assert.equal(restored.symptomHintsUsed, 1);
    assert.equal(restored.directHintsUsed, 1);
    assert.ok(restored.failedAttemptPatterns.includes('misalignment'), 'failedAttemptPatterns must record failed attempt notice');
  }
});

test('Ship Week v2 T06 (Slice 2): 3 campaign epilogue archetypes (no king_of_duct_tape, no grillMeUsed trigger), honest architect summary, and all 12 trophies', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. 3 campaign archetypes in ship_week_v2
  assert.equal(
    computeEpilogueArchetype({
      mode: 'campaign',
      stageRetries: 0,
      shelf: { glossary: true },
      trail: { unresolvedDebt: 0, riskBuilds: 0, tornadoHits: 0, reviewBounces: 0, grillMeUsed: 3, denisHacksUsed: 0 },
    }).id,
    'architect',
    'Clean campaign with GLOSSARY.md, 0 debt, 0 riskBuilds, 0 tornadoHits, 0 reviewBounces, 0 stageRetries must be architect even with grillMeUsed >= 1',
  );
  assert.equal(
    computeEpilogueArchetype({
      mode: 'campaign',
      stageRetries: 1,
      shelf: { glossary: true },
      trail: { unresolvedDebt: 0, riskBuilds: 0, tornadoHits: 0, reviewBounces: 0 },
    }).id,
    'night_sprinter',
    'Campaign with 1 stage retry and 0 blowups must be night_sprinter',
  );
  assert.equal(
    computeEpilogueArchetype({
      mode: 'campaign',
      stageRetries: 0,
      shelf: { glossary: true },
      trail: { unresolvedDebt: 0, riskBuilds: 1, tornadoHits: 0, reviewBounces: 0 },
    }).id,
    'night_sprinter',
    'Campaign with riskBuilds >= 1 and 0 blowups must be night_sprinter',
  );
  assert.equal(
    computeEpilogueArchetype({
      mode: 'campaign',
      stageRetries: 0,
      shelf: { glossary: true },
      trail: { unresolvedDebt: 0, riskBuilds: 0, tornadoHits: 0, reviewBounces: 1 },
    }).id,
    'night_sprinter',
    'Campaign with 1 review bounce and 0 blowups must be night_sprinter',
  );
  assert.equal(
    computeEpilogueArchetype({
      mode: 'campaign',
      stageRetries: 2,
      shelf: { glossary: true },
      trail: { unresolvedDebt: 0, riskBuilds: 0, tornadoHits: 0, reviewBounces: 0 },
    }).id,
    'adrenaline_firefighter',
    'Campaign with stageRetries >= 2 must be adrenaline_firefighter',
  );
  assert.equal(
    computeEpilogueArchetype({
      mode: 'campaign',
      stageRetries: 0,
      shelf: { glossary: true },
      trail: { unresolvedDebt: 0, riskBuilds: 0, tornadoHits: 0, reviewBounces: 2 },
    }).id,
    'adrenaline_firefighter',
    'Campaign with reviewBounces >= 2 must be adrenaline_firefighter',
  );
  assert.equal(
    computeEpilogueArchetype({
      mode: 'campaign',
      stageRetries: 0,
      shelf: { glossary: true },
      trail: { unresolvedDebt: 0, riskBuilds: 0, tornadoHits: 1, reviewBounces: 0 },
    }).id,
    'adrenaline_firefighter',
    'Campaign with tornadoHits >= 1 must be adrenaline_firefighter',
  );
  // Campaign never emits king_of_duct_tape, while roguelite_v1 keeps 4-archetype branch & boss_archetype_king_of_duct_tape i18n
  assert.notEqual(
    computeEpilogueArchetype({
      mode: 'campaign',
      stageRetries: 0,
      shelf: { glossary: false },
      trail: { denisHacksUsed: 3, unresolvedDebt: 1, riskBuilds: 1, tornadoHits: 0, reviewBounces: 0 },
    }).id,
    'king_of_duct_tape',
    'Campaign must NOT emit king_of_duct_tape',
  );
  assert.equal(
    computeEpilogueArchetype({
      mode: 'run',
      run: { active: true },
      shelf: { glossary: false },
      repoHealth: 70,
      trail: { denisHacksUsed: 2, tornadoHits: 0, reviewBounces: 0, unresolvedDebt: 1 },
    }).id,
    'king_of_duct_tape',
    'roguelite_v1 keeps king_of_duct_tape when denisHacksUsed >= 2',
  );
  assert.ok(ru.boss_archetype_king_of_duct_tape && en.boss_archetype_king_of_duct_tape, 'boss_archetype_king_of_duct_tape must remain in i18n');

  // Honest architect summary: no false "всю неделю держал Умную зону" / "Smart Zone all week"
  assert.equal(/всю неделю/i.test(ru.epilogue_architect_summary), false, `RU epilogue_architect_summary must be honest: ${ru.epilogue_architect_summary}`);
  assert.equal(/all week/i.test(en.epilogue_architect_summary), false, `EN epilogue_architect_summary must be honest: ${en.epilogue_architect_summary}`);

  // 2. All 12 trophy IDs preserved + 5 updated trophy conditions
  assert.equal(TROPHIES.length, 12);
  const expectedIds = [
    'zen_master', 'run_winner', 'boss_ko', 'survived_vibecode', 'daily_streak_3',
    'clean_boundary', 's_rank', 'king_duct_tape', 'overtime_8', 'no_badges_clear',
    'architect_pure', 'duel_challenger',
  ];
  assert.deepEqual(TROPHIES.map((t) => t.id), expectedIds, 'All 12 trophy IDs must remain intact');

  // s_rank: Free Run & Daily Grill only — NOT Campaign
  const campWinWithSRank = {
    status: 'won',
    mode: 'campaign',
    campaign: { practiceMode: false, stageRetries: 0, epilogue: { id: 'architect' } },
    shelf: [{ id: 'glossary' }],
    trail: { tornadoHits: 0, unresolvedDebt: 0, riskBuilds: 0, reviewBounces: 0, maxCleanBoundaryStreak: 3 },
    rank: { rank: 'S' },
  };
  const campEarned = RULES_MOD.evaluateOutcomeTrophies(campWinWithSRank);
  assert.equal(campEarned.includes('s_rank'), false, 's_rank must NOT be awarded in Campaign');
  assert.equal(campEarned.includes('architect_pure'), true, 'Clean two-resource architect must earn architect_pure');
  assert.equal(campEarned.includes('zen_master'), true);
  assert.equal(campEarned.includes('clean_boundary'), true);

  // architect_pure: blocked by stageRetries >= 1 or reviewBounces >= 1, NOT dependent on repoHealth
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({ ...campWinWithSRank, campaign: { ...campWinWithSRank.campaign, stageRetries: 1 } }).includes('architect_pure'),
    false,
    'stageRetries >= 1 must block architect_pure',
  );
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({ ...campWinWithSRank, trail: { ...campWinWithSRank.trail, reviewBounces: 1 } }).includes('architect_pure'),
    false,
    'reviewBounces >= 1 must block architect_pure',
  );

  // king_duct_tape: Free Run 5 days locked + >= 2 Denis Shortcuts; NOT Campaign
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({
      status: 'won',
      mode: 'run',
      run: { active: true, bossDefeated: true, completedNodes: [{}, {}, {}, {}, {}] },
      trail: { denisHacksUsed: 2 },
      rank: { rank: 'B' },
    }).includes('king_duct_tape'),
    true,
    'Free Run 5 days + >= 2 Denis Shortcuts must award king_duct_tape',
  );
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({
      status: 'won',
      mode: 'run',
      run: { active: true, bossDefeated: true, completedNodes: [{}, {}, {}, {}, {}] },
      trail: { denisHacksUsed: 1 },
      rank: { rank: 'B' },
    }).includes('king_duct_tape'),
    false,
    'Free Run with < 2 Denis Shortcuts must NOT award king_duct_tape',
  );
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({
      status: 'won',
      mode: 'campaign',
      campaign: { practiceMode: false, epilogue: { id: 'king_of_duct_tape' } },
      trail: { denisHacksUsed: 3 },
    }).includes('king_duct_tape'),
    false,
    'Campaign must NOT award king_duct_tape',
  );

  // s_rank works in Daily Grill and Free Run
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({
      status: 'won',
      mode: 'daily',
      daily: { active: true },
      rank: { rank: 'S' },
    }).includes('s_rank'),
    true,
    'Daily Grill S rank must award s_rank',
  );

  // no_badges_clear: Dark Matt only
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({
      status: 'won',
      mode: 'boss',
      boss: { active: true, hardcoreQualified: true, vibecodeTriggered: false },
    }).includes('no_badges_clear'),
    true,
    'Dark Matt hardcoreQualified win must award no_badges_clear',
  );
  assert.equal(
    RULES_MOD.evaluateOutcomeTrophies({
      status: 'won',
      mode: 'campaign',
      campaign: { practiceMode: false, hardcoreQualified: true },
    }).includes('no_badges_clear'),
    false,
    'Campaign must NOT award no_badges_clear',
  );

  // Trophy RU/EN copy checks
  assert.equal(/Недел/i.test(ru.trophy_s_rank_desc), false, 'RU s_rank desc must exclude Ship Week');
  assert.equal(/Ship Week/i.test(en.trophy_s_rank_desc), false, 'EN s_rank desc must exclude Ship Week');
  assert.ok(/Свободн/i.test(ru.trophy_king_duct_tape_desc) && /Free Run/i.test(en.trophy_king_duct_tape_desc), 'king_duct_tape desc must target Free Run');
  assert.equal(/Недел/i.test(ru.trophy_no_badges_clear_desc), false, 'RU no_badges_clear desc must exclude Ship Week');
  assert.equal(/Ship Week/i.test(en.trophy_no_badges_clear_desc), false, 'EN no_badges_clear desc must exclude Ship Week');
  assert.equal(/Здоровь\w*\s+репо/i.test(ru.trophy_architect_pure_desc), false, 'RU architect_pure desc must not mention Repo Health');
  assert.equal(/Repo Health/i.test(en.trophy_architect_pure_desc), false, 'EN architect_pure desc must not mention Repo Health');
});

test('Ship Week v2 T06 (Slice 3): buildTomorrowPlan weights (2 for mistake/tornado, 1 for debt/glossary/L2/failedAttemptPatterns), 0-mistake + L2>0 focus, and defeat reads S.levelLog first', () => {
  // 1. Real mistake (weight 2) outranks a single weight-1 signal (unresolvedDebt = 1)
  const mistakeVsDebt = CODEX_MOD.buildTomorrowPlan({
    mode: 'campaign',
    stagesCleared: 10,
    totalStages: 10,
    hoursLeft: 3,
    trail: { unresolvedDebt: 1, tornadoHits: 0 },
    shelf: { glossary: true },
    runLog: [
      { action: 'to-spec', ok: false, notice: 'needWayfinder', stageNum: 7 },
    ],
    levelLog: [],
  }, 'ru');
  assert.equal(mistakeVsDebt.topPattern, 'wayfinder_map', 'Weight-2 mistake must outrank weight-1 unresolvedDebt');
  assert.equal(mistakeVsDebt.recommendations[0].id, 'wayfinder');

  // 2. 0 mistakes + L2 > 0: focuses on most frequent L2 skill with calm lead-in
  const zeroMistakeL2 = CODEX_MOD.buildTomorrowPlan({
    mode: 'campaign',
    stagesCleared: 10,
    totalStages: 10,
    hoursLeft: 4,
    directHintsUsed: 2,
    trail: { unresolvedDebt: 0, tornadoHits: 0 },
    shelf: { glossary: true },
    runLog: [
      { action: 'grill', ok: true, usedDirectHint: false, stageNum: 1 },
      { action: 'handoff', ok: true, usedDirectHint: true, stageNum: 4 },
      { action: 'handoff', ok: true, usedDirectHint: true, stageNum: 8 },
      { action: 'clear', ok: true, usedDirectHint: true, stageNum: 9 },
    ],
    levelLog: [],
  }, 'ru');
  assert.equal(zeroMistakeL2.mistakeCount, 0);
  assert.equal(zeroMistakeL2.isL2Focus, true, '0 mistakes + L2 > 0 must flag isL2Focus');
  assert.equal(zeroMistakeL2.recommendations[0].id, 'handoff', 'Primary recommendation must be the most frequent L2 skill');
  assert.ok(zeroMistakeL2.summary.includes('/handoff'), `RU L2 summary must mention /handoff: ${zeroMistakeL2.summary}`);

  const zeroMistakeL2En = CODEX_MOD.buildTomorrowPlan({
    mode: 'campaign',
    stagesCleared: 10,
    totalStages: 10,
    hoursLeft: 4,
    directHintsUsed: 2,
    trail: { unresolvedDebt: 0, tornadoHits: 0 },
    shelf: { glossary: true },
    runLog: [
      { action: 'handoff', ok: true, usedDirectHint: true, stageNum: 4 },
      { action: 'handoff', ok: true, usedDirectHint: true, stageNum: 8 },
    ],
    levelLog: [],
  }, 'en');
  assert.equal(zeroMistakeL2En.recommendations[0].id, 'handoff');
  assert.equal(/[А-Яа-яЁё]/.test(zeroMistakeL2En.summary), false, 'EN L2 summary must not contain Cyrillic');
  assert.ok(zeroMistakeL2En.summary.includes('/handoff'));

  // 3. failedAttemptPatterns (weight 1 each) influences Tomorrow's Plan after clean retry
  const afterRetry = CODEX_MOD.buildTomorrowPlan({
    mode: 'campaign',
    stagesCleared: 10,
    totalStages: 10,
    hoursLeft: 2,
    failedAttemptPatterns: ['needDiagnose', 'needDiagnose'],
    trail: { unresolvedDebt: 0, tornadoHits: 0 },
    shelf: { glossary: true },
    runLog: [{ action: 'diagnose', ok: true, usedDirectHint: false, stageNum: 3 }],
    levelLog: [],
  }, 'ru');
  assert.equal(afterRetry.topPattern, 'diagnose_cycle', 'failedAttemptPatterns must steer topPattern on clean retry');

  // 4. On defeat, S.levelLog of the failed stage takes priority over older S.runLog entries
  const defeatPlan = CODEX_MOD.buildTomorrowPlan({
    mode: 'campaign',
    stagesCleared: 4,
    totalStages: 10,
    hoursLeft: 0,
    lastCause: 'deadline',
    trail: { unresolvedDebt: 0, tornadoHits: 0 },
    shelf: { glossary: true },
    runLog: [
      { action: 'to-spec', ok: false, notice: 'misalignment', stageNum: 1 },
      { action: 'to-spec', ok: false, notice: 'misalignment', stageNum: 2 },
      { action: 'to-spec', ok: false, notice: 'misalignment', stageNum: 3 },
      { action: 'wizard', ok: false, notice: 'needWizard', stageNum: 5 },
    ],
    levelLog: [
      { action: 'implement', ok: false, notice: 'needWizard', stageNum: 5 },
    ],
  }, 'ru');
  assert.equal(defeatPlan.source, 'levelLog', 'Defeat must read S.levelLog first');
  assert.equal(defeatPlan.topPattern, 'human_blockers', 'Defeat topPattern must come from failed stage levelLog, not earlier runLog');
});

test('Ship Week v2 T06 (Slice 4): buildReleasePassData emits factual 10/10 · SHIPPED card in Campaign (no Rank/Score/Repo Health) while keeping roguelite_v1 Rank card intact', () => {
  const { kernel, api } = loadKernel();
  startCampaign(api, 1000);
  const S = kernel.S;
  S.stagesCleared = S.totalStages;
  S.peakTokens = 96;
  S.peakContextStage = 4;
  S.shelf.glossary = true;
  S.shelf.retroChips = ['double_review', 'tdd_seams'];
  S.trail.riskBuilds = 0;
  S.trail.tornadoHits = 0;
  S.trail.guardrailIntercepts = 2;
  S.trail.guardrailInterceptCounts = { double_review: 1, tdd_seams: 1 };
  S.symptomHintsUsed = 2;
  S.directHintsUsed = 0;
  S.stageRetries = 0;
  S.epilogue = computeEpilogueArchetype(S);

  const passRu = RULES_MOD.buildReleasePassData(S, 'ru');
  assert.equal(passRu.mode, 'campaign');
  assert.equal(passRu.stampValue, '10/10');
  assert.equal(passRu.stampLabel, 'В ПРОДЕ');
  assert.ok(passRu.title.includes('Архитектор чистого репо'), `RU title: ${passRu.title}`);
  assert.match(passRu.subtitle, /Пик Стека:\s*96k/);
  assert.match(passRu.subtitle, /Сборок в риске:\s*0/);
  assert.match(passRu.subtitle, /Торнадо:\s*0/);
  assert.equal(/Здоровь\w*\s+репо|Счёт|Ранг/i.test(`${passRu.subtitle} ${passRu.detailsLine1} ${passRu.detailsLine2}`), false);
  assert.ok(passRu.detailsLine1.includes('CODING_STANDARDS.md'), `RU detailsLine1: ${passRu.detailsLine1}`);
  assert.ok(passRu.detailsLine1.includes('pre-commit / CI'), `RU detailsLine1: ${passRu.detailsLine1}`);
  assert.match(passRu.detailsLine1, /перехватов:\s*2/);
  assert.match(passRu.detailsLine2, /Сам \(наводок:\s*2\)/);
  assert.match(passRu.detailsLine2, /10\/10 с 1-й попытки/);

  const passEn = RULES_MOD.buildReleasePassData(S, 'en');
  assert.equal(passEn.stampValue, '10/10');
  assert.equal(passEn.stampLabel, 'SHIPPED');
  assert.equal(/[А-Яа-яЁё]/.test(JSON.stringify(passEn)), false, 'EN Release Pass must not contain Cyrillic');
  assert.match(passEn.subtitle, /Peak Stack:\s*96k/);
  assert.ok(passEn.detailsLine1.includes('CODING_STANDARDS.md'));
  assert.match(passEn.detailsLine1, /intercepts:\s*2/);

  // Variant with 0 guardrails, L2 > 0, and retries > 0
  S.shelf.retroChips = [];
  S.trail.guardrailIntercepts = 0;
  S.directHintsUsed = 3;
  S.stageRetries = 2;
  const passRetryRu = RULES_MOD.buildReleasePassData(S, 'ru');
  assert.match(passRetryRu.detailsLine1, /Без защит \/retro/);
  assert.match(passRetryRu.detailsLine2, /Прямых ходов Мэтта:\s*3/);
  assert.match(passRetryRu.detailsLine2, /Переигровок:\s*2/);

  // roguelite_v1 Free Run keeps S/A/B/C Rank & Repo Health untouched
  const runS = GAME_RULES.makeRunState(42, { personaId: 'default' });
  runS.run.phase = 'finished';
  runS.run.bossDefeated = true;
  runS.run.completedNodes = [{}, {}, {}, {}, {}];
  const runPass = RULES_MOD.buildReleasePassData(runS, 'en');
  assert.equal(runPass.mode, 'run');
  assert.match(runPass.stampValue, /^[SABC]$/);
  assert.match(runPass.subtitle, /Repo Health:/);
});

test('Ship Week v2 T06 (Slice 5): v3/v4 -> v5 campaign save migrator rebuilds stage cleanly, preserves durable repo/guardrails/peakTokens, reconciles riskZoneEntries & legacy runLog, and silences notice on Stage 1 turn 0', () => {
  const { kernel, api } = loadKernel();
  startCampaign(api, 1000);
  const baseSnap = api.snapshot();

  // 1. Legacy v4 save mid-Stage 4 with peakTokens=128, mixed chips, old runLog without stageNum, open dialogs
  const legacyV4Mid = {
    version: 4,
    state: {
      ...structuredClone(baseSnap),
      stage: 3,
      stagesCleared: 3,
      turn: 7,
      seed: 1000,
      campaignRunCount: 1,
      peakTokens: 128,
      repoHealth: 74,
      stability: 74,
      score: 480,
      hardcoreQualified: true,
      settings: { hideBadgesFromAct1: true },
      mission: {
        ...structuredClone(baseSnap.mission),
        num: 4,
        kind: 'act2_tuesday_handoff',
        caprice: { id: 'no_compact' },
        retroWindow: true,
        pendingReviewChoice: { sourceAction: 'implement', fixHours: 2 },
        pendingGlossaryChoice: { id: 'legacy' },
        pendingWayfinderChoice: { options: [] },
      },
      shelf: {
        ...structuredClone(baseSnap.shelf),
        docsAgents: true,
        glossary: true,
        adrCount: 2,
        glossaryWording: 'precise',
        denisBombs: ['hack_ts_ignore'],
        retroChips: ['fan_out_implement', 'double_review', 'yolo_deploy', 'quick_clear'],
        collectedRetroChips: ['fan_out_implement', 'double_review', 'yolo_deploy'],
      },
      trail: {
        ...structuredClone(baseSnap.trail),
        unresolvedDebt: 1,
        riskBuilds: 0,
        tornadoHits: 1,
        denisHacksUsed: 2,
        reviewPushes: 1,
      },
      runLog: [
        { action: 'review_push', ok: false, notice: 'reviewPushFatal', rec: 'review_fix' },
        { action: 'denis_hack_ts_ignore', ok: true, notice: 'denisHack', usedDirectHint: true },
      ],
    },
  };

  const mig = GAME_RULES.migrateSavedCampaign(legacyV4Mid);
  assert.ok(mig && mig.state, 'v4 -> v5 migration must succeed');
  assert.equal(mig.version, 5);
  assert.equal(mig.stageRebuilt, true);
  assert.equal(mig.migratedFromLegacy, true);
  assert.equal(mig.showMigrationNotice, true, 'stage > 1 || turn > 0 must request 1-line migration notice');

  const st = mig.state;
  assert.equal(st.mode, 'campaign');
  assert.equal(st.mission.num, 4, 'Migrated campaign must restart cleanly at saved Stage 4');
  assert.equal(st.stage, 3);
  assert.equal(st.stagesCleared, 3);
  assert.equal(st.turn, 0);
  assert.equal(st.stepSeq, 0);
  assert.equal(st.repoHealth, 100);
  assert.equal(st.stability, 100);
  assert.equal(st.score, 0);
  assert.equal(st.hardcoreQualified, false);
  assert.equal(st.settings.hideBadgesFromAct1, false);
  assert.equal(st.symptomHintsUsed, 0);
  assert.equal(st.stageRetries, 0);
  assert.deepEqual(st.retriedStages, []);
  assert.deepEqual(st.failedAttemptPatterns, []);

  // Durable Repo Files & compatible 5 campaign guardrails preserved, old bombs/caprice/dialogs cleared
  assert.equal(st.shelf.docsAgents, true);
  assert.equal(st.shelf.glossary, true);
  assert.equal(st.shelf.adrCount, 2);
  assert.equal(st.shelf.glossaryWording, 'precise');
  assert.deepEqual(st.shelf.denisBombs, []);
  assert.deepEqual(st.shelf.retroChips, ['spec_fanout', 'double_review']);
  assert.equal(st.trail.unresolvedDebt, 1);
  assert.equal(st.mission.caprice, null);
  assert.equal(st.mission.retroWindow, false);
  assert.equal(st.mission.pendingReviewChoice, null);
  assert.equal(st.mission.pendingGlossaryChoice, null);
  assert.equal(st.mission.pendingWayfinderChoice, null);

  // peakTokens=128 reconciled with riskZoneEntries >= 1 and peakContextStage === null
  assert.equal(st.peakTokens, 128);
  assert.equal(st.peakContextStage, null, 'Migrated peakContextStage must be null (no fake Stage 0)');
  assert.ok(st.trail.riskZoneEntries >= 1, `peakTokens=128 must set riskZoneEntries >= 1, got ${st.trail.riskZoneEntries}`);

  // Legacy runLog normalized into archive group & renders safely in RU and EN
  const vmRu = getViewModel(st, 'ru');
  const vmEn = getViewModel(st, 'en');
  assert.equal(vmRu.debrief.runEntries.length, 2);
  assert.equal(vmRu.debrief.runEntries[0].stageNum, null);
  assert.equal(vmRu.debrief.runEntries[0].stageTitle, 'Этапы до обновления');
  assert.equal(vmEn.debrief.runEntries[0].stageTitle, 'Stages before update');
  assert.equal(vmRu.debrief.runEntries[1].usedDirectHint, true);
  assert.equal(/[А-Яа-яЁё]/.test(JSON.stringify(vmEn.debrief.runEntries)), false, 'EN migrated runLog must contain 0 Cyrillic');
  assert.ok(vmRu.debrief.runEntries[0].actionCmd && !vmRu.debrief.runEntries[0].actionCmd.includes('undefined'));
  assert.ok(vmRu.debrief.runEntries[1].actionCmd && !vmRu.debrief.runEntries[1].actionCmd.includes('undefined'));

  // 2. Quiet upgrade on Stage 1 / turn 0 (showMigrationNotice === false)
  const legacyQuiet = {
    version: 3,
    state: {
      ...structuredClone(baseSnap),
      stage: 0,
      stagesCleared: 0,
      turn: 0,
      peakTokens: 24,
    },
  };
  const migQuiet = GAME_RULES.migrateSavedCampaign(legacyQuiet);
  assert.ok(migQuiet && migQuiet.state);
  assert.equal(migQuiet.version, 5);
  assert.equal(migQuiet.stageRebuilt, true);
  assert.equal(migQuiet.migratedFromLegacy, true);
  assert.equal(migQuiet.showMigrationNotice, false, 'Stage 1 turn 0 upgrade must be quiet');
  assert.equal(migQuiet.state.trail.riskZoneEntries, 0);

  // 3. v5 save passes through without stage rebuild
  const v5Save = { version: 5, state: { ...structuredClone(st), turn: 3 }, levelEntrySnapshot: structuredClone(st) };
  const migV5 = GAME_RULES.migrateSavedCampaign(v5Save);
  assert.ok(migV5 && migV5.state);
  assert.equal(migV5.version, 5);
  assert.equal(migV5.stageRebuilt, false);
  assert.equal(migV5.showMigrationNotice, false);
  assert.equal(migV5.state.turn, 3);
});

test('Code-Review Fixes (Spec + Standards): compact smart_compact parity, Tomorrow Plan boundaryTree policy, declarative guardrails + D4 factor list, glossaryWording hygiene fact, INTRODUCES[3] retro, R5 default locale, zero duplicate JSON keys', () => {
  // 1. Spec #1: getCompactAfterK + predictActionContextPreview(..., 'compact') parity with rules.apply in ship_week_v2 vs roguelite_v1 when smart_compact is mounted
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 5); // Stage 6 (ship_week_v2), has /compact (starts at 76k)
    const sV2 = api.state();
    sV2.shelf.retroChips = ['smart_compact'];
    sV2.stack.push({ id: 'test-extra-work', kind: 'task', tokensK: 100 - sV2.contextK, noise: false, jargon: false, ephemeral: true });
    sV2.contextK = 100;
    const expectedV2 = Math.max(8, Math.round(100 * 0.45));
    assert.equal(GAME_RULES.getCompactAfterK(sV2), expectedV2, 'ship_week_v2 getCompactAfterK must use 0.45 even with smart_compact');
    const previewV2 = CODEX_MOD.predictActionContextPreview(GAME_RULES, sV2, 'compact', 'en');
    assert.ok(previewV2 && previewV2.declarative);
    assert.equal(previewV2.nextK, expectedV2, 'ship_week_v2 compact preview must match 0.45');
    const cloneV2 = structuredClone(sV2);
    GAME_RULES.apply(cloneV2, { id: 'compact' });
    assert.equal(previewV2.nextK, cloneV2.contextK, 'ship_week_v2 compact preview must match rules.apply exactly');

    // roguelite_v1 (Free Run) MUST keep 0.34 with smart_compact
    const { api: runApi } = loadKernel();
    startRun(runApi, 1000);
    const sRun = runApi.state();
    if (sRun.run && sRun.run.phase === 'map') {
      runApi.step({ id: 'choose_node_0' });
    }
    const runSt = runApi.state();
    runSt.shelf.retroChips = ['smart_compact'];
    runSt.stack = [{ id: 'test-run-work', kind: 'task', tokensK: 100, noise: false, jargon: false, ephemeral: true }];
    runSt.contextK = 100;
    const expectedRoguelite = Math.max(8, Math.round(100 * 0.34));
    assert.equal(GAME_RULES.getCompactAfterK(runSt), expectedRoguelite, 'roguelite_v1 getCompactAfterK must keep 0.34 with smart_compact');
    const cloneRun = structuredClone(runSt);
    GAME_RULES.apply(cloneRun, { id: 'compact' });
    assert.equal(cloneRun.contextK, expectedRoguelite, 'roguelite_v1 compact apply must keep 0.34');
  }

  // 2. Spec #2: buildTomorrowPlan respects mode policy for boundaryTree (42k in roguelite_v1 vs 32k in ship_week_v2)
  {
    const { api: campApi } = loadKernel();
    startCampaign(campApi, 1000);
    const campPlanRu = CODEX_MOD.buildTomorrowPlan(campApi.state(), 'ru');
    const campPlanEn = CODEX_MOD.buildTomorrowPlan(campApi.state(), 'en');
    const campHandoffRu = campPlanRu.boundaryTree.find((b) => b.id === 'handoff');
    const campHandoffEn = campPlanEn.boundaryTree.find((b) => b.id === 'handoff');
    assert.ok(campHandoffRu && campHandoffRu.whenYes.includes('32k'), `ship_week_v2 RU handoff tree must show 32k, got: ${campHandoffRu?.whenYes}`);
    assert.ok(campHandoffEn && campHandoffEn.whenYes.includes('32k'), `ship_week_v2 EN handoff tree must show 32k, got: ${campHandoffEn?.whenYes}`);

    const { api: runApi } = loadKernel();
    startRun(runApi, 1000);
    const runPlanRu = CODEX_MOD.buildTomorrowPlan(runApi.state(), 'ru');
    const runPlanEn = CODEX_MOD.buildTomorrowPlan(runApi.state(), 'en');
    const runHandoffRu = runPlanRu.boundaryTree.find((b) => b.id === 'handoff');
    const runHandoffEn = runPlanEn.boundaryTree.find((b) => b.id === 'handoff');
    assert.ok(runHandoffRu && runHandoffRu.whenYes.includes('42k') && !runHandoffRu.whenYes.includes('32k'), `roguelite_v1 RU handoff tree must show 42k, got: ${runHandoffRu?.whenYes}`);
    assert.ok(runHandoffEn && runHandoffEn.whenYes.includes('42k') && !runHandoffEn.whenYes.includes('32k'), `roguelite_v1 EN handoff tree must show 42k, got: ${runHandoffEn?.whenYes}`);

    const { api: dailyApi } = loadKernel();
    startDaily(dailyApi, '2026-06-15');
    const dailyPlan = CODEX_MOD.buildTomorrowPlan(dailyApi.state(), 'en', GAME_RULES.getModePolicy(dailyApi.state()));
    const dailyHandoff = dailyPlan.boundaryTree.find((b) => b.id === 'handoff');
    assert.ok(dailyHandoff && dailyHandoff.whenYes.includes('42k'), `daily roguelite_v1 handoff tree must show 42k, got: ${dailyHandoff?.whenYes}`);
  }

  // 3. Spec #3 & Standards #10: Declarative forecast previews active campaign guardrails & concrete D4 factor list (100% R14 clean, default locale = 'en')
  {
    let applyCalls = 0;
    const noApplyRules = {
      ...GAME_RULES,
      apply() {
        applyCalls += 1;
        throw new Error('declarativeForecast must NEVER call rulesApi.apply!');
      },
    };
    const { api } = loadKernel();
    jumpV2Stage(api, 1000, 8); // Stage 9: implement-spec + D4
    const s9 = api.state();
    s9.shelf.retroChips = ['tdd_seams', 'double_review', 'spec_fanout', 'smart_compact'];
    s9.shelf.glossary = false;
    s9.mission.noisySpec = true;
    s9.mission.windowCompacted = true;
    s9.trail.unresolvedDebt = 1;
    s9.contextK = 90;

    // Default locale (R5) must be 'en' (0 Cyrillic!)
    const pSpecDefault = CODEX_MOD.predictActionContextPreview(noApplyRules, s9, 'implement-spec');
    assert.ok(pSpecDefault && pSpecDefault.declarative);
    assert.equal(applyCalls, 0);
    assert.equal(pSpecDefault.rolledBack, false);
    assert.equal(pSpecDefault.locale, 'en', 'predictActionContextPreview default locale must be en (R5)');
    assert.ok(Array.isArray(pSpecDefault.d4Factors) && pSpecDefault.d4Factors.length >= 3);
    assert.ok(Array.isArray(pSpecDefault.d4FactorLabels) && pSpecDefault.d4FactorLabels.length === pSpecDefault.d4Factors.length);
    assert.equal(/[А-Яа-яЁё]/.test(pSpecDefault.d4FactorLabels.join(' ')), false, 'EN d4FactorLabels must have 0 Cyrillic');
    assert.ok(Array.isArray(pSpecDefault.guardrailPreviews));
    assert.ok(pSpecDefault.guardrailPreviews.some((g) => g.id === 'spec_fanout'), 'implement-spec with D4 factors must preview spec_fanout');
    assert.ok(pSpecDefault.guardrailPreviews.some((g) => g.id === 'tdd_seams'), 'implement-spec must preview tdd_seams');

    // RU locale labels
    const pSpecRu = CODEX_MOD.predictActionContextPreview(noApplyRules, s9, 'implement-spec', 'ru');
    assert.equal(pSpecRu.locale, 'ru');
    assert.ok(pSpecRu.d4FactorLabels.some((lbl) => /Шумная спека/i.test(lbl)), `RU d4FactorLabels must name noisy_spec: ${pSpecRu.d4FactorLabels.join(', ')}`);
    assert.ok(pSpecRu.d4FactorLabels.some((lbl) => /Налог техдолга/i.test(lbl)), `RU d4FactorLabels must name debt_tax: ${pSpecRu.d4FactorLabels.join(', ')}`);

    // /implement in Smart Zone with noisySpec + windowCompacted + double_review + spec_fanout + smart_compact + tdd_seams
    s9.contextK = 50;
    const pImpl = CODEX_MOD.predictActionContextPreview(noApplyRules, s9, 'implement', 'en');
    assert.equal(applyCalls, 0);
    assert.equal(pImpl.rolledBack, false);
    const implIds = new Set(pImpl.guardrailPreviews.map((g) => g.id));
    assert.ok(implIds.has('tdd_seams'), 'implement must preview tdd_seams');
    assert.ok(implIds.has('double_review'), 'implement with reviewRisk cut must preview double_review');
    assert.ok(implIds.has('smart_compact'), 'implement on compacted window must preview smart_compact');
    assert.ok(implIds.has('spec_fanout'), 'implement on Smart Zone noisySpec must preview spec_fanout');

    // Dumb Zone (>145k) hover previews tdd_seams kind='dumb'
    s9.contextK = 140;
    const pDumb = CODEX_MOD.predictActionContextPreview(noApplyRules, s9, 'to-spec', 'en');
    assert.equal(applyCalls, 0);
    assert.ok(pDumb.guardrailPreviews.some((g) => g.id === 'tdd_seams' && g.kind === 'dumb'), 'Dumb Zone hover must preview tdd_seams dumb intercept');

    // /compact hover with smart_compact installed previews smart_compact kind='compact_action'
    const pCompact = CODEX_MOD.predictActionContextPreview(noApplyRules, s9, 'compact', 'en');
    assert.equal(applyCalls, 0);
    assert.ok(pCompact.guardrailPreviews.some((g) => g.id === 'smart_compact' && g.kind === 'compact_action'), '/compact hover must preview smart_compact');
  }

  // 4. Spec #4: #end-facts hygiene fact reflects S.shelf.glossaryWording ('vague' vs 'precise' vs missing)
  {
    assert.equal(typeof GAME_RULES.getEndHygieneFactKey, 'function', 'getEndHygieneFactKey must be exported');
    assert.equal(
      GAME_RULES.getEndHygieneFactKey({ shelf: { glossary: true, glossaryWording: 'precise', archDebtCleared: true }, trail: { unresolvedDebt: 0 } }),
      'endFactHygieneGlossaryCleanDebtClean',
    );
    assert.equal(
      GAME_RULES.getEndHygieneFactKey({ shelf: { glossary: true, glossaryWording: 'vague', archDebtCleared: true }, trail: { unresolvedDebt: 0 } }),
      'endFactHygieneGlossaryVagueDebtClean',
    );
    assert.equal(
      GAME_RULES.getEndHygieneFactKey({ shelf: { glossary: true, glossaryWording: 'vague', archDebtCleared: false }, trail: { unresolvedDebt: 1 } }),
      'endFactHygieneGlossaryVagueDebtOpen',
    );
    assert.equal(
      GAME_RULES.getEndHygieneFactKey({ shelf: { glossary: false, glossaryWording: null, archDebtCleared: true }, trail: { unresolvedDebt: 0 } }),
      'endFactHygieneNoGlossaryDebtClean',
    );
  }

  // 5. Spec #5: INTRODUCES[3] includes 'retro', synced with design/levels.json
  {
    assert.deepEqual(INTRODUCES[3], ['diagnose', 'subagent', 'retro'], 'INTRODUCES[3] must include retro per §6.2 & levels.json');
    const levelsJson = JSON.parse(readFileSync(new URL('../fixtures/levels.json', import.meta.url), 'utf8'));
    const stage3Beat = levelsJson.beats.find((b) => b.stage === 3);
    assert.ok(stage3Beat && stage3Beat.unlocksSkills.includes('/retro'));
  }

  // 6. Standards #7 & #8: Zero duplicate top-level JSON keys in ru.json/en.json, no inline ru/en in CAMPAIGN_SCENARIO_TEXT_OVERRIDES
  {
    for (const rel of ['../../public/play/i18n/ru.json', '../../public/play/i18n/en.json']) {
      const raw = readFileSync(new URL(rel, import.meta.url), 'utf8');
      const seen = new Set();
      let depth = 0;
      for (const line of raw.split(/\r?\n/)) {
        if (depth === 1) {
          const m = line.match(/^\s*"([^"]+)"\s*:/);
          if (m) {
            assert.equal(seen.has(m[1]), false, `Duplicate JSON key "${m[1]}" in ${rel}`);
            seen.add(m[1]);
          }
        }
        for (const ch of line) {
          if (ch === '{') depth += 1;
          else if (ch === '}') depth -= 1;
        }
      }
    }
    const { CAMPAIGN_SCENARIO_TEXT_OVERRIDES } = SCENARIOS_MOD;
    for (const [scId, spec] of Object.entries(CAMPAIGN_SCENARIO_TEXT_OVERRIDES)) {
      for (const [idx, blk] of Object.entries(spec.blocks || {})) {
        assert.ok(typeof blk.msgKey === 'string' && blk.msgKey.length > 0, `${scId}.blocks[${idx}] must have msgKey`);
        assert.equal('ru' in blk, false, `${scId}.blocks[${idx}] must not keep inline ru copy (ADR 0001)`);
        assert.equal('en' in blk, false, `${scId}.blocks[${idx}] must not keep inline en copy (ADR 0001)`);
      }
    }
  }
});

test('The first campaign uses distinct stage reactions and saves the coffee callback for a verified coupon', () => {
  const { seed, trace } = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url)));
  const { api } = loadKernel();
  api.reset(seed);
  const reactions = new Set();
  let couponVerified = false;
  for (const action of trace) {
    assert.ok(api.step(action), action);
    const state = api.state();
    if (state.mission.glossaryProofResult === 'clean') couponVerified = true;
    if (state.lastBark?.msgKey === 'bark_coupon_done') {
      assert.ok(couponVerified);
      assert.equal(getViewModel(state, 'ru').lastStageDebrief.couponVerified, true);
    } else if (state.lastStageDebrief?.stageNum !== 4) {
      assert.ok(!state.lastStageDebrief?.couponVerified);
    }
    if (state.lastNotice === 'stageTransitionClean' || state.lastNotice === 'bugFixedRetro') {
      const line = state.lastBark?.msgKey;
      assert.ok(line && !reactions.has(line), line);
      reactions.add(line);
    }
  }
  assert.ok(reactions.has('bark_coupon_done'));
  assert.ok(reactions.has('bark_checkout_done'));
  assert.ok(reactions.has('billNoMove'));
});

test('Campaign feedback does not repeat file names, commands or amounts across lines', () => {
  const { seed, trace } = JSON.parse(readFileSync(new URL('../fixtures/path.json', import.meta.url)));
  const { api } = loadKernel();
  api.reset(seed);
  for (const action of trace) {
    assert.ok(api.step(action), action);
    const state = api.state();
    for (const loc of ['ru', 'en']) {
      const { stamp, bark, consequence } = getViewModel(state, loc).feedback;
      const lines = [stamp, bark?.text, consequence].filter(Boolean);
      const seen = new Set();
      for (const line of lines) {
        const facts = line.toLowerCase().match(/[\w.-]+\.(?:md|ts|sh)\b|(?<!\w)\/[a-z][a-z-]*|\b\d+(?:k\b|%|\s*п\.п\.|\s+pp\b)/g);
        for (const fact of new Set(facts)) {
          assert.ok(!seen.has(fact), `${loc} ${action} repeats ${fact} in ${lines.join(' | ')}`);
          seen.add(fact);
        }
      }
    }
  }
});

test('/retro feedback names each guardrail once and shows its effect once, including log picks', () => {
  for (const [id, file] of Object.entries(GAME_RULES.CAMPAIGN_RETRO_FILE_BY_ID)) {
    for (const fromLog of [false, true]) {
      const { kernel, api } = loadKernel();
      api.reset(7);
      const st = kernel.S;
      st.future.shift();
      st.mission = st.future.shift();
      st.stage = 2;
      st.mission.retroWindow = true;
      st.mission.retroCleared = fromLog;
      st.mission.retroChoices = [id];
      api.step(fromLog ? 'retro-log' : 'retro-a');
      for (const loc of ['ru', 'en']) {
        const { stamp, bark, consequence } = getViewModel(api.state(), loc).feedback;
        const label = [id, fromLog, loc].join(' ');
        const suffix = id === 'spec_fanout' ? '_pre9' : '';
        assert.ok(stamp.includes(file), label);
        assert.equal([stamp, bark?.text, consequence].join(' ').split(file).length, 2, label);
        assert.equal(bark?.text || '', '', label);
        assert.equal(consequence, i18nT(loc, `campaign_guardrail_${id}_toast${suffix}`), label);
      }
    }
  }
});

test('Ship Week v2 Tier-2 Copy Polish: /clear 38k & no Repo Health, Stage 4 glossary clean no +10 pts, campaign /retro toast & Stage 3 anchor reason, Stage 5 brief, /handoff 4-case consistency', () => {
  const ru = JSON.parse(readFileSync(new URL('../../public/play/i18n/ru.json', import.meta.url), 'utf8'));
  const en = JSON.parse(readFileSync(new URL('../../public/play/i18n/en.json', import.meta.url), 'utf8'));

  // 1. Unneeded /clear at 38k in ship_week_v2: no Repo Health mention, Bot bark reports 38k (not 0k); roguelite_v1 keeps -5% Repo Health
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 7, 1); // Stage 2 (ship_week_v2, no tutorial shield)
    const st = kernel.S;
    st.stack = [{ id: 'blk-38k', kind: 'task', msgKey: 'stack_setup_done', tokensK: 38, noise: false }];
    st.contextK = 38;
    st.hoursLeft = 6;
    st.mission.tutorial = false;
    st.mission.grilled = false;
    st.mission.specDone = false;
    st.mission.ticketsDone = false;
    api.step({ id: 'clear' });
    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    assert.equal(api.state().lastNotice, 'clearUnneeded');
    assert.equal(/Здоровья репо|−5%|-5%/i.test(vmRu.feedback.consequence), false, `RU v2 clearUnneeded must omit Repo Health: ${vmRu.feedback.consequence}`);
    assert.equal(/Repo Health|−5%|-5%/i.test(vmEn.feedback.consequence), false, `EN v2 clearUnneeded must omit Repo Health: ${vmEn.feedback.consequence}`);
    assert.match(vmRu.feedback.bark.text, /38k/, `RU clearUnneeded bark at 38k must report pre-clear 38k: ${vmRu.feedback.bark.text}`);
    assert.equal(/\b0k\b/i.test(vmRu.feedback.bark.text), false, `RU clearUnneeded bark at 38k must not report 0k: ${vmRu.feedback.bark.text}`);
    assert.match(vmEn.feedback.bark.text, /38k/, `EN clearUnneeded bark at 38k must report pre-clear 38k: ${vmEn.feedback.bark.text}`);
    assert.equal(/\b0k\b|zero/i.test(vmEn.feedback.bark.text), false, `EN clearUnneeded bark at 38k must not report 0k/zero: ${vmEn.feedback.bark.text}`);

    // Real 0k clear still uses the empty-stack bark
    api.step({ id: 'clear' });
    const vmRuZero = getViewModel(api.state(), 'ru');
    const vmEnZero = getViewModel(api.state(), 'en');
    assert.match(vmRuZero.feedback.bark.text, /0k/, `RU clearUnneeded bark at 0k should mention 0k: ${vmRuZero.feedback.bark.text}`);
    assert.match(vmEnZero.feedback.bark.text, /empty|zero/i, `EN clearUnneeded bark at 0k should mention empty/zero: ${vmEnZero.feedback.bark.text}`);

    // roguelite_v1 preserves -5% Repo Health copy
    const { kernel: kernelR, api: apiR } = loadKernel();
    jumpRogueliteStage(apiR, 7, 1);
    const stR = kernelR.S;
    stR.stack = [{ id: 'blk-r-38k', kind: 'task', msgKey: 'stack_setup_done', tokensK: 38, noise: false }];
    stR.contextK = 38;
    stR.hoursLeft = 6;
    stR.mission.tutorial = false;
    stR.mission.grilled = false;
    stR.mission.specDone = false;
    stR.mission.ticketsDone = false;
    apiR.step({ id: 'clear' });
    const vmRRu = getViewModel(apiR.state(), 'ru');
    const vmREn = getViewModel(apiR.state(), 'en');
    assert.match(vmRRu.feedback.consequence, /−5%.*Здоровья репо/i, `RU roguelite_v1 clearUnneeded must keep -5% Repo Health: ${vmRRu.feedback.consequence}`);
    assert.match(vmREn.feedback.consequence, /−5%.*Repo Health/i, `EN roguelite_v1 clearUnneeded must keep -5% Repo Health: ${vmREn.feedback.consequence}`);
  }

  // 2. Stage 4 precise GLOSSARY.md clean proof in ship_week_v2: no +10 pts / +10 очков
  {
    const { kernel, api } = loadKernel();
    jumpV2Stage(api, 42, 3); // Stage 4 (ship_week_v2)
    const st = kernel.S;
    st.shelf.setup = true;
    st.shelf.glossary = true;
    st.shelf.glossaryWording = 'precise';
    st.shelf.spec = true;
    st.shelf.tickets = true;
    st.mission.uiFog = false;
    st.mission.prototypeReturned = true;
    st.mission.grilled = true;
    st.mission.specDone = true;
    st.mission.ticketsDone = true;
    st.mission.ticketsRemaining = 1;
    st.mission.multiTicket = false;
    st.mission.glossaryWordingReadyForProof = true;
    st.stack = [];
    st.contextK = 0;
    st.hoursLeft = 6;
    api.step({ id: 'implement' });
    const vmRu = getViewModel(api.state(), 'ru');
    const vmEn = getViewModel(api.state(), 'en');
    assert.match(vmRu.feedback.consequence, /cart\.discount\.test\.ts/, `RU Stage 4 glossary proof must mention cart.discount.test.ts: ${vmRu.feedback.consequence}`);
    assert.equal(/\+10|очков/i.test(vmRu.feedback.consequence), false, `RU ship_week_v2 glossary proof must omit +10 очков: ${vmRu.feedback.consequence}`);
    assert.match(vmEn.feedback.consequence, /cart\.discount\.test\.ts/, `EN Stage 4 glossary proof must mention cart.discount.test.ts: ${vmEn.feedback.consequence}`);
    assert.equal(/\+10|pts/i.test(vmEn.feedback.consequence), false, `EN ship_week_v2 glossary proof must omit +10 pts: ${vmEn.feedback.consequence}`);
    // roguelite_v1 key remains intact
    assert.match(ru.notice_glossary_proof_clean, /\+10\u00a0очков/);
    assert.match(en.notice_glossary_proof_clean, /\+10 pts/);
  }

  // 3. Campaign /retro install toast & Stage 3 anchor reason when chips.length >= 1
  {
    const { kernel, api } = loadKernel();
    api.reset(7);
    const st = kernel.S;
    st.future.shift();
    st.mission = st.future.shift();
    st.stage = 2;
    st.mission.retroWindow = true;
    st.mission.retroCleared = false;
    st.mission.retroChoices = ['tdd_seams', 'double_review'];
    st.mission.stageMistakes = 0;
    st.mission.stageReviewBounced = false;
    st.mission.stageTornadoHits = 0;
    st.mission.stageCompacted = false;
    st.mission.stageRiskyBuild = false;
    st.mission.noisySpec = false;

    // With 0 chips installed, Stage 3 anchor says "первую" / "first"
    st.shelf.retroChips = [];
    const vm0Ru = getViewModel(st, 'ru');
    const vm0En = getViewModel(st, 'en');
    assert.match(vm0Ru.mission.retroReason, /первую/i, `Stage 3 anchor with 0 chips should say первую: ${vm0Ru.mission.retroReason}`);
    assert.match(vm0En.mission.retroReason, /first/i, `Stage 3 anchor with 0 chips should say first: ${vm0En.mission.retroReason}`);

    // With >=1 chip already installed (e.g. from Stage 2), Stage 3 anchor must NOT say "первую" / "first"
    st.shelf.retroChips = ['fresh_glossary'];
    const vm1Ru = getViewModel(st, 'ru');
    const vm1En = getViewModel(st, 'en');
    assert.equal(/первую/i.test(vm1Ru.mission.retroReason), false, `Stage 3 anchor with >=1 chip must not say первую: ${vm1Ru.mission.retroReason}`);
    assert.equal(/\bfirst\b/i.test(vm1En.mission.retroReason), false, `Stage 3 anchor with >=1 chip must not say first: ${vm1En.mission.retroReason}`);

    // Pick double_review (retro-b): the title identifies the file, the body states the campaign effect.
    api.step({ id: 'retro-b' });
    const vmPickRu = getViewModel(api.state(), 'ru');
    const vmPickEn = getViewModel(api.state(), 'en');
    assert.match(vmPickRu.feedback.stamp, /CODING_STANDARDS\.md/, `RU campaign retro stamp must include file name: ${vmPickRu.feedback.stamp}`);
    assert.match(vmPickEn.feedback.stamp, /CODING_STANDARDS\.md/, `EN campaign retro stamp must include file name: ${vmPickEn.feedback.stamp}`);
    assert.equal(/в слот|−15%|-15%/i.test(vmPickRu.feedback.consequence), false, `RU campaign retro toast must not leak roguelite text: ${vmPickRu.feedback.consequence}`);
    assert.equal(/slot|−15%|-15%/i.test(vmPickEn.feedback.consequence), false, `EN campaign retro toast must not leak roguelite text: ${vmPickEn.feedback.consequence}`);
    for (const { feedback } of [vmPickRu, vmPickEn]) {
      const text = [feedback.stamp, feedback.bark?.text, feedback.consequence].join(' ');
      assert.equal(text.match(/20\s*(?:п\.п\.|pp)/g)?.length, 1, text);
      assert.match(feedback.consequence, /\/code-review/);
      assert.doesNotMatch(text, /[−-]15%/);
    }

    // Pick tdd_seams (retro-a): stamp must use pre-commit / CI, never "ГРАНИЦЫ /TDD" / "TDD SEAMS"
    const { kernel: kernel2, api: api2 } = loadKernel();
    api2.reset(7);
    const st2 = kernel2.S;
    st2.future.shift();
    st2.mission = st2.future.shift();
    st2.stage = 2;
    st2.mission.retroWindow = true;
    st2.mission.retroCleared = false;
    st2.mission.retroChoices = ['tdd_seams', 'double_review'];
    api2.step({ id: 'retro-a' });
    const vmTddRu = getViewModel(api2.state(), 'ru');
    const vmTddEn = getViewModel(api2.state(), 'en');
    assert.match(vmTddRu.feedback.stamp, /pre-commit \/ CI/, `RU tdd_seams campaign stamp must show pre-commit / CI: ${vmTddRu.feedback.stamp}`);
    assert.equal(/ГРАНИЦЫ \/TDD/i.test(vmTddRu.feedback.stamp), false, `RU tdd_seams campaign stamp must not say ГРАНИЦЫ /TDD: ${vmTddRu.feedback.stamp}`);
    assert.equal(/в слот/i.test(vmTddRu.feedback.consequence), false, `RU tdd_seams campaign toast must not say в слот: ${vmTddRu.feedback.consequence}`);
    assert.match(vmTddEn.feedback.stamp, /pre-commit \/ CI/, `EN tdd_seams campaign stamp must show pre-commit / CI: ${vmTddEn.feedback.stamp}`);
  }

  // 4. Stage 5 (offRepo) brief must not mention researching the market (/research unlocks on Stage 6)
  {
    const { api } = loadKernel();
    jumpV2Stage(api, 7, 4); // Stage 5 (offRepo: true)
    const vm5Ru = getViewModel(api.state(), 'ru');
    const vm5En = getViewModel(api.state(), 'en');
    assert.equal(/разведай рынок|изучи рынок/i.test(vm5Ru.mission.intro.text), false, `RU Stage 5 brief must not mention researching market: ${vm5Ru.mission.intro.text}`);
    assert.equal(/research the market|check market/i.test(vm5En.mission.intro.text), false, `EN Stage 5 brief must not mention researching market: ${vm5En.mission.intro.text}`);
    assert.match(vm5Ru.mission.intro.text, /EBITDA/, `RU Stage 5 brief keeps EBITDA focus: ${vm5Ru.mission.intro.text}`);
    assert.match(vm5En.mission.intro.text, /EBITDA/, `EN Stage 5 brief keeps EBITDA focus: ${vm5En.mission.intro.text}`);
    assert.equal(/разведай рынок|изучи рынок/i.test(vm5Ru.mission.intro.bark), false);
    assert.equal(/research the market|check market/i.test(vm5En.mission.intro.bark), false);
  }

  // 5. /handoff trigger count consistency (4 cases across hover, guide, Codex, Tomorrow's Plan)
  {
    assert.match(ru.learn_handoff_when, /\b4\b/, `RU learn_handoff_when must align on 4 cases: ${ru.learn_handoff_when}`);
    assert.equal(/3[\s\u00a0]*(?:валидн|случа|повод)/i.test(ru.learn_handoff_when), false, `RU learn_handoff_when must not contradict 4 cases: ${ru.learn_handoff_when}`);
    assert.match(en.learn_handoff_when, /\b4\b/, `EN learn_handoff_when must align on 4 cases: ${en.learn_handoff_when}`);
    assert.equal(/3[\s\u00a0]*(?:valid|case)/i.test(en.learn_handoff_when), false, `EN learn_handoff_when must not contradict 4 cases: ${en.learn_handoff_when}`);
    assert.match(ru.guideRulesS5Li3, /\b4\b/);
    assert.match(ru.guideRulesS5Li3V2, /\b4\b/);
    assert.match(en.guideRulesS5Li3, /\b4\b/);
    assert.match(en.guideRulesS5Li3V2, /\b4\b/);
    assert.match(ru.codex_cards.handoff.flavor, /\b4\b/);
    assert.match(en.codex_cards.handoff.flavor, /\b4\b/);
    assert.match(ru.plan_patterns.handoff_proto.reasons.handoff, /\b4\b/);
    assert.match(en.plan_patterns.handoff_proto.reasons.handoff, /\b4\b/);
  }
});
