// Adaptive procedural Web Audio music & SFX engine for «Скилл-Гриль» (Round 3A).
// Zero external audio files, zero kernel RNG usage, zero autoplay before first user gesture.
// Features: 8 distinct musical scenes (16-bar A-A'-B-C forms), bar-boundary transitions,
// swing/humanize/fills anti-fatigue, Rhodes + FM bass + stereo ping-pong delay, reading LPF,
// 2-stage master glue+limiter, micro-ducking under SFX, and iOS/Telegram WebView hardening.

export const AUDIO_STORAGE_KEY = 'skill-grill-audio-v1';
export const LEGACY_AUDIO_STORAGE_KEY = 'smart-zone-sprint-audio-v1';
export const AUDIO_MIX_STORAGE_KEY = 'skill-grill-audio-mix-v1';
export const VICTORY_FANFARE_CUES = new Set(['won', 'boss_ko', 'run_boss_clear', 'overtime_stopped']);

export function isRetroChipSelectionId(actId) {
  return actId === 'retro-a' || actId === 'retro-b' || actId === 'retro-c' || actId === 'retro-log';
}

export function midStageEventCueKind(eventId = '') {
  const key = String(eventId || '').trim().toLowerCase();
  if (key === 'oauth_wall') return 'mid_event_oauth';
  if (key === 'jargon_burst') return 'mid_event_jargon';
  if (key === 'debt_spike') return 'mid_event_debt';
  return 'mid_event';
}

export function cueKindForOutcome(view, actId) {
  if (view && view.boss && view.boss.active) {
    const ex = view.boss.lastExchange;
    if (view.status === 'won' || (ex && ex.kind === 'ko')) return 'boss_ko';
    if (view.status === 'lost') return 'lost';
    if (ex && ex.kind === 'super') return 'boss_super';
    if (ex && ex.kind === 'guard') return 'boss_guard';
    if (ex && (ex.kind === 'hit' || ex.kind === 'trap')) return 'boss_hurt';
    return 'boss_hit';
  }
  if (actId === 'enter_overtime') return 'overtime';
  if (view && view.status === 'won') return 'won';
  if (view && view.status === 'lost') {
    if (view.run && view.run.active && view.run.overtimeStopped) return 'overtime_stopped';
    return 'lost';
  }
  const fb = (view && view.feedback) || {};
  if (fb.notice === 'tacticalTornado') return 'tornado';
  if (fb.notice === 'reviewDefectChoice') return 'review_notice';
  if (fb.notice === 'runBossCleared') return 'run_boss_clear';
  if (fb.ok === false) return 'miss';
  if (actId === 'denis_hack' || actId === 'review_push') return 'shortcut_risk';
  if (actId === 'setup') return 'setup';
  if (actId === 'grill' || actId === 'grill-me' || actId === 'wayfinder') return 'glossary';
  if (actId === 'handoff' || actId === 'research') return 'handoff';
  if (actId === 'subagent') return 'subagent';
  if (actId === 'prototype' || actId === 'wizard') return 'prototype';
  if (actId === 'to-spec' || actId === 'to-tickets' || actId === 'questionnaire') return 'tickets';
  if (actId === 'clear' || actId === 'wait-what') return 'clear';
  if (actId === 'compact') return 'compact';
  if (actId === 'triage' || actId === 'diagnose' || actId === 'arch') return 'onramp';
  if (isRetroChipSelectionId(actId)) return 'retro';
  if (actId === 'retro-salvage-hours' || actId === 'retro-salvage-heal') return 'retro_salvage';
  if (actId === 'wait') return 'wait';
  if (actId === 'implement' || actId === 'implement-spec') {
    if (Array.isArray(fb.cascade) && fb.cascade.length >= 3) return 'cascade';
    return 'ship_step';
  }
  if (Array.isArray(fb.cascade) && fb.cascade.length >= 2) return 'cascade';
  return 'good';
}

export function planBossTurnCues({ primaryCue, enteredPhase2 = false, gainedSuperReady = false, status = 'playing' } = {}) {
  const plan = [{ kind: primaryCue, delayMs: 0 }];
  if (primaryCue === 'boss_ko' || primaryCue === 'lost' || status !== 'playing') {
    return plan;
  }
  if (primaryCue === 'boss_super') {
    if (enteredPhase2) {
      plan.push({ kind: 'boss_phase2', delayMs: 360 });
    }
    return plan;
  }
  if (enteredPhase2 && gainedSuperReady) {
    plan.push({ kind: 'boss_phase2', delayMs: 240 });
    plan.push({ kind: 'boss_super_ready', delayMs: 620 });
  } else if (enteredPhase2) {
    plan.push({ kind: 'boss_phase2', delayMs: 220 });
  } else if (gainedSuperReady) {
    plan.push({ kind: 'boss_super_ready', delayMs: 200 });
  }
  return plan;
}

const DEFAULT_STORE_KEY = {};
const storageFallbackMap = new WeakMap();

function getFallbackBucket(storageArg) {
  const key = (storageArg && typeof storageArg === 'object') ? storageArg : DEFAULT_STORE_KEY;
  let bucket = storageFallbackMap.get(key);
  if (!bucket) {
    bucket = {
      prefsDirty: false,
      prefsMem: { sfx: true, music: true },
      mixDirty: false,
      mixMem: { masterMuted: false, musicVolume: 1, sfxVolume: 1 },
    };
    storageFallbackMap.set(key, bucket);
  }
  return bucket;
}

function getSafeStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function clampUnit(value, fallback = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

export function computeDelayTimesForBpm(bpm = 114) {
  const safeBpm = Math.max(60, Math.min(220, Number(bpm) || 114));
  const eighth = 60 / safeBpm / 2;
  const dottedEighth = eighth * 1.5;
  return {
    left: Math.max(0.05, Math.min(0.65, Number(eighth.toFixed(4)))),
    right: Math.max(0.08, Math.min(0.75, Number(dottedEighth.toFixed(4)))),
  };
}

// Full chromatic pitch table C1..C6 (supports octave-1 bass, Dorian, Mixolydian, Lydian, Phrygian & Phase 2 modulation)
const CHROMATIC_ORDER = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_ALIASES = { Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb' };

export const NOTES = (() => {
  const map = {};
  for (let oct = 1; oct <= 6; oct++) {
    for (let i = 0; i < 12; i++) {
      const midi = (oct + 1) * 12 + i;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const key = `${CHROMATIC_ORDER[i]}${oct}`;
      map[key] = Number(freq.toFixed(2));
    }
  }
  for (const [alt, canon] of Object.entries(NOTE_ALIASES)) {
    for (let oct = 1; oct <= 6; oct++) {
      map[`${alt}${oct}`] = map[`${canon}${oct}`];
    }
  }
  return map;
})();

export function noteToMidi(note) {
  if (!note || typeof note !== 'string') return NaN;
  const m = /^([A-G][#b]?)(\d)$/.exec(note);
  if (!m) return NaN;
  const base = NOTE_ALIASES[m[1]] || m[1];
  const idx = CHROMATIC_ORDER.indexOf(base);
  if (idx < 0) return NaN;
  return (Number(m[2]) + 1) * 12 + idx;
}

export function transposeNote(note, semis) {
  if (!note || !semis) return note;
  const midi = noteToMidi(note);
  if (!Number.isFinite(midi)) return note;
  const nextMidi = midi + semis;
  const oct = Math.floor(nextMidi / 12) - 1;
  const nm = CHROMATIC_ORDER[((nextMidi % 12) + 12) % 12];
  return `${nm}${Math.max(1, Math.min(6, oct))}`;
}

export function loadAudioPrefs(storage = undefined) {
  if (storage === null) return { sfx: true, music: true };
  const useDefault = storage === undefined;
  const store = useDefault ? getSafeStorage() : storage;
  const bucket = getFallbackBucket(useDefault ? DEFAULT_STORE_KEY : storage);
  if (bucket.prefsDirty) return { ...bucket.prefsMem };
  if (!store) return { ...bucket.prefsMem };
  try {
    const raw = store.getItem(AUDIO_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const prefs = { sfx: p.sfx !== false, music: p.music !== false };
      bucket.prefsMem = { ...prefs };
      return prefs;
    }
  } catch {
    return { ...bucket.prefsMem };
  }
  try {
    const legacyRaw = store.getItem(LEGACY_AUDIO_STORAGE_KEY);
    if (legacyRaw) {
      const p = JSON.parse(legacyRaw);
      const prefs = { sfx: p.sfx !== false, music: p.music !== false };
      saveAudioPrefs(prefs.sfx, prefs.music, useDefault ? undefined : store);
      return prefs;
    }
  } catch {}
  return { sfx: true, music: true };
}

export function saveAudioPrefs(sfx, music, storage = undefined) {
  if (storage === null) return;
  const next = { sfx: Boolean(sfx), music: Boolean(music) };
  const useDefault = storage === undefined;
  const store = useDefault ? getSafeStorage() : storage;
  const bucket = getFallbackBucket(useDefault ? DEFAULT_STORE_KEY : storage);
  bucket.prefsMem = { ...next };
  if (!store) {
    bucket.prefsDirty = true;
    return;
  }
  try {
    store.setItem(AUDIO_STORAGE_KEY, JSON.stringify(next));
    bucket.prefsDirty = false;
  } catch {
    bucket.prefsDirty = true;
  }
}

export function loadAudioMix(storage = undefined) {
  if (storage === null) return { masterMuted: false, musicVolume: 1, sfxVolume: 1 };
  const useDefault = storage === undefined;
  const store = useDefault ? getSafeStorage() : storage;
  const bucket = getFallbackBucket(useDefault ? DEFAULT_STORE_KEY : storage);
  if (bucket.mixDirty) return { ...bucket.mixMem };
  if (!store) return { ...bucket.mixMem };
  try {
    const raw = store.getItem(AUDIO_MIX_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const mix = {
        masterMuted: Boolean(p.masterMuted),
        musicVolume: clampUnit(p.musicVolume, 1),
        sfxVolume: clampUnit(p.sfxVolume, 1),
      };
      bucket.mixMem = { ...mix };
      return mix;
    }
  } catch {
    return { ...bucket.mixMem };
  }
  return { masterMuted: false, musicVolume: 1, sfxVolume: 1 };
}

export function saveAudioMix(mix, storage = undefined) {
  if (storage === null) return;
  const next = {
    masterMuted: Boolean(mix && mix.masterMuted),
    musicVolume: clampUnit(mix && mix.musicVolume, 1),
    sfxVolume: clampUnit(mix && mix.sfxVolume, 1),
  };
  const useDefault = storage === undefined;
  const store = useDefault ? getSafeStorage() : storage;
  const bucket = getFallbackBucket(useDefault ? DEFAULT_STORE_KEY : storage);
  bucket.mixMem = { ...next };
  if (!store) {
    bucket.mixDirty = true;
    return;
  }
  try {
    store.setItem(AUDIO_MIX_STORAGE_KEY, JSON.stringify(next));
    bucket.mixDirty = false;
  } catch {
    bucket.mixDirty = true;
  }
}

// =========================================================================
// DECLARATIVE 16-BAR & 8-BAR MUSICAL SCENES
// =========================================================================

// 16-bar D Dorian comic-funk workshop (A-A'-B-C = 16 bars = 256 sixteenth steps, ~33s @ 116 BPM)
const WORKSHOP_CHORDS = [
  // A (bars 0..3)
  ['D3', 'F3', 'A3', 'C4', 'E4'],
  ['G3', 'B3', 'D4', 'F4'],
  ['D3', 'F3', 'A3', 'C4'],
  ['C3', 'E3', 'G3', 'B3', 'D4'],
  // A' (bars 4..7)
  ['D3', 'F3', 'A3', 'C4', 'E4'],
  ['G3', 'B3', 'D4', 'F4'],
  ['Bb2', 'D3', 'F3', 'A3'],
  ['A2', 'D3', 'E3', 'G3'],
  // B (bars 8..11) — bright chorus lift
  ['F3', 'A3', 'C4', 'E4'],
  ['E3', 'G3', 'B3', 'D4'],
  ['D3', 'F3', 'A3', 'C4'],
  ['G3', 'B3', 'D4', 'E4'],
  // C (bars 12..15) — funky turnaround
  ['Bb2', 'D3', 'F3', 'A3'],
  ['C3', 'E3', 'G3', 'A3'],
  ['D3', 'F3', 'A3', 'C4'],
  ['A2', 'C#3', 'G3', 'C4'],
];

const WORKSHOP_LEAD_SECTIONS = {
  A: [
    'D4', 0, 'F4', 'A4', 0, 'G4', 0, 'F4',   'E4', 0, 'C4', 'D4', 0, 0, 'A3', 0,
    'G4', 0, 'F4', 'E4', 0, 'D4', 0, 0,      'B3', 0, 'D4', 'F4', 'E4', 0, 'D4', 0,
    'D4', 0, 'F4', 'A4', 'C5', 0, 'A4', 0,   'G4', 0, 'F4', 'E4', 'D4', 0, 0, 0,
    'E4', 0, 'G4', 'B4', 0, 'A4', 'G4', 0,   'E4', 0, 'D4', 0, 'C4', 0, 0, 0,
  ],
  Ap: [
    'D4', 0, 'F4', 'A4', 0, 'C5', 0, 'A4',   'G4', 0, 'F4', 'D4', 0, 0, 'C4', 0,
    'G4', 0, 'A4', 'B4', 0, 'A4', 'G4', 0,   'F4', 0, 'E4', 'D4', 0, 0, 0, 0,
    'F4', 0, 'A4', 'Bb4', 0, 'A4', 0, 'F4',  'D4', 0, 'F4', 0, 'A4', 0, 0, 0,
    'A4', 0, 'G4', 'E4', 0, 'D4', 'E4', 0,   'G4', 0, 'E4', 0, 0, 0, 0, 0,
  ],
  B: [
    'C5', 0, 'A4', 'F4', 0, 'G4', 'A4', 0,   'C5', 0, 'E5', 0, 'D5', 0, 'C5', 0,
    'B4', 0, 'G4', 'E4', 0, 'G4', 'B4', 0,   'D5', 0, 'B4', 0, 'A4', 0, 'G4', 0,
    'A4', 0, 'F4', 'D4', 0, 'F4', 'A4', 0,   'C5', 0, 'A4', 0, 'G4', 0, 'F4', 0,
    'G4', 0, 'B4', 'D5', 0, 'B4', 'A4', 0,   'G4', 0, 'F4', 'E4', 'D4', 0, 0, 0,
  ],
  C: [
    'Bb4', 0, 'A4', 'F4', 0, 'D4', 'F4', 0,  'A4', 0, 'F4', 0, 'D4', 0, 0, 0,
    'C5', 0, 'A4', 'G4', 0, 'E4', 'G4', 0,   'A4', 0, 'C5', 0, 'B4', 0, 'A4', 0,
    'D5', 0, 'C5', 'A4', 0, 'F4', 'G4', 0,   'A4', 0, 'F4', 0, 'D4', 0, 0, 0,
    'E4', 0, 'G4', 'A4', 'C5', 0, 'A4', 0,   'G4', 0, 'E4', 'C#4', 'D4', 0, 0, 0,
  ],
};

// Daily Grill: dedicated 16-bar G Mixolydian upbeat arcade-funk lead (zero Bb4 vs B3 clash!)
const DAILY_LEAD_SECTIONS = {
  A: [
    'G4', 0, 0, 'B4', 'D5', 0, 'E5', 0,      'D5', 0, 0, 'B4', 'A4', 0, 'G4', 0,
    'C5', 0, 0, 'E5', 'G5', 0, 'E5', 0,      'D5', 0, 'C5', 0, 'Bb4', 0, 'G4', 0,
    'B4', 0, 0, 'D5', 'F5', 0, 'E5', 'D5',   0, 'B4', 0, 'A4', 'G4', 0, 0, 0,
    'A4', 0, 0, 'C5', 'E5', 0, 'D5', 0,      'C5', 0, 'A4', 0, 'F4', 0, 0, 0,
  ],
  Ap: [
    'G4', 0, 'A4', 'B4', 0, 'D5', 0, 'G5',   0, 'E5', 0, 'D5', 'B4', 0, 'A4', 0,
    'E5', 0, 0, 'G5', 'E5', 0, 'C5', 0,      'Bb4', 0, 'C5', 0, 'E5', 0, 0, 0,
    'G4', 0, 0, 'Bb4', 'D5', 0, 'F5', 0,     'D5', 0, 'Bb4', 0, 'G4', 0, 0, 0,
    'A4', 0, 'C5', 0, 'D5', 0, 'F#4', 0,     'A4', 0, 'D5', 0, 0, 0, 0, 0,
  ],
  B: [
    'D5', 0, 0, 'F5', 'A5', 0, 'G5', 0,      'F5', 0, 0, 'D5', 'Bb4', 0, 0, 0,
    'C5', 0, 0, 'E5', 'G5', 0, 'E5', 0,      'D5', 0, 0, 'C5', 'A4', 0, 0, 0,
    'Bb4', 0, 0, 'D5', 'F5', 0, 'D5', 0,     'C5', 0, 'Bb4', 0, 'G4', 0, 0, 0,
    'G4', 0, 'C5', 0, 'D5', 0, 'E5', 0,      'G5', 0, 'E5', 0, 'D5', 0, 0, 0,
  ],
  C: [
    'Bb4', 0, 0, 'G4', 'Bb4', 0, 'D5', 0,    'F5', 0, 'D5', 0, 'Bb4', 0, 0, 0,
    'A4', 0, 0, 'C5', 'D5', 0, 'F5', 0,      'D5', 0, 'C5', 0, 'A4', 0, 0, 0,
    'B4', 0, 0, 'D5', 'F5', 0, 'G5', 0,      'E5', 0, 'D5', 0, 'B4', 0, 0, 0,
    'F#4', 0, 'A4', 0, 'C5', 0, 'E5', 0,     'D5', 0, 'A4', 0, 'G4', 0, 0, 0,
  ],
};

// Overtime: dedicated 16-bar F Dorian tight late-night deadline synth-funk riff
const OVERTIME_LEAD_SECTIONS = {
  A: [
    'F4', 0, 'F4', 0, 0, 'Ab4', 'C5', 0,     'Eb5', 0, 'C5', 0, 0, 'Bb4', 'Ab4', 0,
    'Bb4', 0, 0, 'D5', 0, 'F5', 0, 'D5',     'C5', 0, 'Bb4', 0, 'Ab4', 0, 0, 0,
    'C5', 0, 'Eb5', 0, 0, 'F5', 'Eb5', 0,    'C5', 0, 0, 'Ab4', 'F4', 0, 0, 0,
    'G4', 0, 'Bb4', 0, 0, 'D5', 0, 'C5',     'Bb4', 0, 'G4', 0, 0, 0, 0, 0,
  ],
  Ap: [
    'F4', 0, 'Ab4', 0, 'C5', 0, 0, 'F5',     'Eb5', 0, 'C5', 0, 0, 'Ab4', 'F4', 0,
    'D5', 0, 'F5', 0, 0, 'Ab5', 0, 'F5',     'D5', 0, 0, 'Bb4', 0, 0, 0, 0,
    'F4', 0, 0, 'Ab4', 'C5', 0, 'F5', 0,     'C5', 0, 'Ab4', 0, 'F4', 0, 0, 0,
    'G4', 0, 'Bb4', 'C5', 0, 'E5', 0, 'C5',  'Bb4', 0, 'G4', 0, 0, 0, 0, 0,
  ],
  B: [
    'Ab4', 0, 0, 'C5', 'Eb5', 0, 'G5', 0,    'Eb5', 0, 'C5', 0, 'Ab4', 0, 0, 0,
    'G4', 0, 0, 'Bb4', 'D5', 0, 'F5', 0,     'D5', 0, 'Bb4', 0, 'G4', 0, 0, 0,
    'Ab4', 0, 'C5', 0, 0, 'Eb5', 'F5', 0,    'Eb5', 0, 'C5', 0, 'Ab4', 0, 0, 0,
    'Bb4', 0, 'D5', 0, 0, 'F5', 'G5', 0,     'F5', 0, 'D5', 0, 0, 0, 0, 0,
  ],
  C: [
    'Db5', 0, 0, 'F5', 'Ab5', 0, 'F5', 0,    'C5', 0, 'Ab4', 0, 0, 0, 0, 0,
    'Eb5', 0, 0, 'G5', 'Bb5', 0, 'G5', 0,    'Eb5', 0, 'C5', 0, 0, 0, 0, 0,
    'F5', 0, 'Eb5', 0, 0, 'C5', 'Ab4', 0,    'C5', 0, 'Eb5', 0, 'F5', 0, 0, 0,
    'E5', 0, 'Eb5', 0, 0, 'C5', 'Bb4', 0,    'G4', 0, 'E4', 0, 0, 0, 0, 0,
  ],
};

// Daily Grill: 16-bar G Dorian / Mixolydian upbeat arcade-funk
const DAILY_CHORDS = [
  ['G3', 'B3', 'D4', 'F4'],  ['C3', 'E3', 'G3', 'Bb3'], ['G3', 'B3', 'D4', 'F4'], ['F3', 'A3', 'C4', 'E4'],
  ['G3', 'B3', 'D4', 'F4'],  ['C3', 'E3', 'G3', 'Bb3'], ['Eb3', 'G3', 'Bb3', 'D4'], ['D3', 'F#3', 'A3', 'C4'],
  ['Bb3', 'D4', 'F4', 'A4'], ['A3', 'C4', 'E4', 'G4'],  ['G3', 'Bb3', 'D4', 'F4'], ['C3', 'E3', 'G3', 'D4'],
  ['Eb3', 'G3', 'Bb3', 'D4'],['F3', 'A3', 'C4', 'D4'],  ['G3', 'B3', 'D4', 'F4'],  ['D3', 'F#3', 'C4', 'E4'],
];

// Overtime: 16-bar F Dorian high-energy synth-funk
const OVERTIME_CHORDS = [
  ['F3', 'Ab3', 'C4', 'Eb4'], ['Bb2', 'D3', 'F3', 'Ab3'], ['F3', 'Ab3', 'C4', 'Eb4'], ['Eb3', 'G3', 'Bb3', 'D4'],
  ['F3', 'Ab3', 'C4', 'Eb4'], ['Bb2', 'D3', 'F3', 'Ab3'], ['Db3', 'F3', 'Ab3', 'C4'], ['C3', 'E3', 'G3', 'Bb3'],
  ['Ab3', 'C4', 'Eb4', 'G4'], ['G3', 'Bb3', 'D4', 'F4'],  ['F3', 'Ab3', 'C4', 'Eb4'], ['Bb2', 'D3', 'F3', 'G3'],
  ['Db3', 'F3', 'Ab3', 'C4'], ['Eb3', 'G3', 'Bb3', 'C4'], ['F3', 'Ab3', 'C4', 'Eb4'], ['C3', 'E3', 'Bb3', 'Eb4'],
];

// Map / Planning table: 8-bar calm D Dorian lounge
const MAP_CHORDS = [
  ['D3', 'F3', 'A3', 'C4'], ['G3', 'B3', 'D4', 'E4'], ['Bb2', 'D3', 'F3', 'A3'], ['A2', 'C3', 'E3', 'G3'],
  ['F3', 'A3', 'C4', 'E4'], ['E3', 'G3', 'B3', 'D4'], ['D3', 'F3', 'A3', 'C4'],  ['C3', 'E3', 'G3', 'B3'],
];

// /retro Reward Lounge: 8-bar warm D Major 9
const RETRO_CHORDS = [
  ['D3', 'F#3', 'A3', 'C#4', 'E4'], ['G3', 'B3', 'D4', 'F#4'], ['E3', 'G3', 'B3', 'D4'], ['A2', 'C#3', 'G3', 'B3'],
  ['B2', 'D3', 'F#3', 'A3'],        ['G3', 'B3', 'D4', 'F#4'], ['E3', 'G3', 'B3', 'D4'], ['A2', 'D3', 'E3', 'G3'],
];

// Boss Phase 1: 16-bar E Phrygian / Minor 16-bit Arcade Fighting (142 BPM!)
const BOSS_P1_CHORDS = [
  ['E3', 'B3', 'E4'], ['F3', 'C4', 'F4'], ['E3', 'B3', 'E4'], ['D3', 'A3', 'D4'],
  ['E3', 'B3', 'E4'], ['G3', 'D4', 'G4'], ['F3', 'C4', 'F4'], ['B2', 'F#3', 'B3'],
  ['C3', 'G3', 'C4'], ['D3', 'A3', 'D4'], ['E3', 'B3', 'E4'], ['G3', 'D4', 'G4'],
  ['C3', 'G3', 'C4'], ['F3', 'C4', 'F4'], ['E3', 'B3', 'E4'], ['B2', 'F#3', 'B3'],
];

const BOSS_P1_LEAD = {
  A: [
    'E4', 0, 'E4', 'G4', 'A4', 0, 'G4', 'F4',   'E4', 0, 'B4', 0, 'A4', 0, 'G4', 0,
    'F4', 0, 'F4', 'A4', 'C5', 0, 'B4', 'A4',   'G4', 0, 'F4', 0, 'E4', 0, 0, 0,
    'E4', 0, 'G4', 'B4', 'E5', 0, 'D5', 'C5',   'B4', 0, 'A4', 0, 'G4', 0, 'F4', 0,
    'D4', 0, 'F4', 'A4', 'D5', 0, 'C5', 'B4',   'A4', 0, 'G4', 0, 'F#4', 0, 0, 0,
  ],
  Ap: [
    'E4', 0, 'E4', 'G4', 'B4', 0, 'A4', 'G4',   'F4', 0, 'E4', 'F4', 'G4', 0, 'A4', 0,
    'G4', 0, 'B4', 'D5', 'G5', 0, 'F5', 'E5',   'D5', 0, 'C5', 0, 'B4', 0, 0, 0,
    'F4', 0, 'A4', 'C5', 'F5', 0, 'E5', 'D5',   'C5', 0, 'B4', 0, 'A4', 0, 'G4', 0,
    'B4', 0, 'A4', 'G4', 'F#4', 0, 'A4', 'B4',  'D#5' in NOTES ? 'Eb5' : 'Eb5', 0, 'B4', 0, 0, 0, 0, 0,
  ],
  B: [
    // Bar 8 (C5): aligned to C-G-E
    'C5', 0, 'G4', 'C5', 'E5', 0, 'D5', 'C5',   'G4', 0, 'E4', 'G4', 'C5', 0, 0, 0,
    // Bar 9 (D5): aligned to D-A-F
    'D5', 0, 'A4', 'D5', 'F5', 0, 'E5', 'D5',   'A4', 0, 'F4', 'A4', 'D5', 0, 0, 0,
    // Bar 10 (E5)
    'E5', 0, 'E5', 'D5', 'C5', 0, 'B4', 'A4',   'B4', 0, 'G4', 'A4', 'B4', 0, 'D5', 0,
    // Bar 11 (G5)
    'G5', 0, 'F5', 'E5', 'D5', 0, 'C5', 'B4',   'A4', 0, 'G4', 0, 'F4', 0, 0, 0,
  ],
  C: [
    // Bar 12 (C5): stays cleanly in C harmony
    'C5', 0, 'E5', 'G5', 0, 'E5', 'D5', 'C5',   'G4', 0, 'C5', 'E5', 0, 'D5', 'C5', 0,
    // Bar 13 (F5): aligned to F-A-C (no B4 clash!)
    'F5', 0, 'C5', 'A4', 'F4', 0, 'A4', 'C5',   'F5', 0, 'E5', 'C5', 'A4', 0, 0, 0,
    // Bar 14 (E5)
    'B4', 0, 'C5', 'B4', 'A4', 0, 'G4', 'F4',   'E4', 0, 'F4', 'G4', 'A4', 0, 'B4', 0,
    // Bar 15 (B5 dominant turnaround -> E)
    'B4', 0, 'D5', 'Eb5', 'F#5', 0, 'Eb5', 'B4','E5', 0, 0, 0, 0, 0, 0, 0,
  ],
};

// Boss Phase 2 («never»): +1 semitone modulation to F Phrygian (152 BPM!) with 2-beat breaths on bars 1, 5, 9, 13
const BOSS_P2_CHORDS = [
  ['F3', 'C4', 'F4'],  ['Gb3', 'Db4', 'Gb4'], ['F3', 'C4', 'F4'],  ['Eb3', 'Bb3', 'Eb4'],
  ['F3', 'C4', 'F4'],  ['Ab3', 'Eb4', 'Ab4'], ['Gb3', 'Db4', 'Gb4'],['C3', 'G3', 'C4'],
  ['Db3', 'Ab3', 'Db4'],['Eb3', 'Bb3', 'Eb4'],['F3', 'C4', 'F4'],  ['Ab3', 'Eb4', 'Ab4'],
  ['Db3', 'Ab3', 'Db4'],['Gb3', 'Db4', 'Gb4'],['F3', 'C4', 'F4'],  ['C3', 'G3', 'C4'],
];

const BOSS_P2_BREATH_BARS = new Set([1, 5, 9, 13]);
const F_PHRYGIAN_PCS = new Set([5, 6, 8, 10, 0, 1, 3]); // F, Gb, Ab, Bb, C, Db, Eb

export function selectFunkBassPassingNote(chord, bassRoot) {
  const rootMidi = noteToMidi(chord[0]);
  const intervals = new Set(chord.map((n) => ((noteToMidi(n) - rootMidi) % 12 + 12) % 12));
  if (intervals.has(10)) return transposeNote(bassRoot, 10);
  if (intervals.has(9)) return transposeNote(bassRoot, 9);
  if (intervals.has(11)) return transposeNote(bassRoot, 11);
  if (intervals.has(7)) return transposeNote(bassRoot, 7);
  return transposeNote(bassRoot, 12);
}

export function selectBossPhase2BassNote(bassRoot, inBar, bassFifth, bassOct) {
  if (inBar === 6 || inBar === 14) return bassOct;
  const b2 = transposeNote(bassRoot, 1);
  const b2InScale = F_PHRYGIAN_PCS.has(noteToMidi(b2) % 12);
  if (inBar === 10 || inBar === 11) {
    return b2InScale ? b2 : bassFifth;
  }
  if (inBar === 15) {
    if (b2InScale) return b2;
    const maj2 = transposeNote(bassRoot, 2);
    return F_PHRYGIAN_PCS.has(noteToMidi(maj2) % 12) ? maj2 : bassOct;
  }
  return bassRoot;
}

export function getThemeLeadNote(sceneId, bar, inBar) {
  const sectionIdx = Math.floor((bar % 16) / 4);
  const secKey = ['A', 'Ap', 'B', 'C'][sectionIdx] || 'A';
  const inSection = ((bar % 4) * 16) + (inBar % 16);
  if (sceneId === 'daily') {
    return DAILY_LEAD_SECTIONS[secKey]?.[inSection] || 0;
  }
  if (sceneId === 'overtime') {
    return OVERTIME_LEAD_SECTIONS[secKey]?.[inSection] || 0;
  }
  if (sceneId === 'boss_p1') {
    return BOSS_P1_LEAD[secKey]?.[inSection] || 0;
  }
  if (sceneId === 'boss_p2') {
    if (BOSS_P2_BREATH_BARS.has(bar % 16) && (inBar % 16) >= 8) return 0;
    const raw = BOSS_P1_LEAD[secKey]?.[inSection] || 0;
    return raw ? transposeNote(raw, 1) : 0;
  }
  if (sceneId === 'workshop') {
    return WORKSHOP_LEAD_SECTIONS[secKey]?.[inSection] || 0;
  }
  return 0;
}

export function getBossSuperShimmerNote(sceneId, bar, inBar, chord) {
  if (sceneId !== 'boss_p1' && sceneId !== 'boss_p2') return null;
  if (!chord || !chord.length) return null;
  if ((bar % 2) !== 0) return null;
  if (inBar === 12) return transposeNote(chord[0], 12);
  if (inBar === 14) return transposeNote(chord[Math.min(1, chord.length - 1)], 12);
  return null;
}

export function getStingerNotes(kind, { bossPhase = 1 } = {}) {
  switch (kind) {
    case 'glossary':
      return ['C5', 'E5', 'G5', 'C6'];
    case 'retro':
      // Warm D major upgrade motif (distinct in key and contour from glossary!)
      return ['D5', 'F#5', 'A5', 'B5', 'D6'];
    case 'boss_super_ready':
      return bossPhase >= 2
        ? ['F5', 'Ab5', 'C6', 'F6']
        : ['E5', 'G5', 'B5', 'E6'];
    case 'boss_super':
      return bossPhase >= 2
        ? ['F4', 'C5', 'F5', 'Ab5', 'C6']
        : ['E4', 'B4', 'E5', 'G5', 'B5'];
    case 'boss_ko':
      return ['C3', 'C4', 'E4', 'G4', 'C5', 'E5', 'C6'];
    default:
      return [];
  }
}

// Twist Comic: 8-bar A Lydian sci-fi synth-chill -> bright D Major on panel 3
const TWIST_CHORDS = [
  ['A3', 'C#4', 'E4', 'G#4' in NOTES ? 'Ab4' : 'Ab4'],
  ['B3', 'Eb4', 'F#4', 'A4'],
  ['A3', 'C#4', 'E4', 'B4'],
  ['E3', 'Ab3', 'B3', 'F#4'],
  ['D3', 'F#3', 'A3', 'C#4'],
  ['E3', 'Ab3', 'B3', 'D4'],
  ['F#3', 'A3', 'C#4', 'E4'],
  ['E3', 'Ab3', 'B3', 'E4'],
];

const TWIST_CROWN_CHORDS = [
  ['D3', 'F#3', 'A3', 'C#4'], ['G3', 'B3', 'D4', 'F#4'],
  ['A3', 'C#4', 'E4', 'G4'],  ['D3', 'F#3', 'A3', 'D4'],
  ['B2', 'D3', 'F#3', 'A3'],  ['G3', 'B3', 'D4', 'F#4'],
  ['E3', 'G3', 'B3', 'D4'],   ['A2', 'C#3', 'E3', 'A3'],
];

export const THEMES = {
  workshop: { id: 'workshop', bars: 16, bpm: 114, swing: 0.14, chords: WORKSHOP_CHORDS, transpose: 0, style: 'workshop' },
  daily:    { id: 'daily',    bars: 16, bpm: 120, swing: 0.12, chords: DAILY_CHORDS,    transpose: 0, style: 'daily' },
  overtime: { id: 'overtime', bars: 16, bpm: 126, swing: 0.04, chords: OVERTIME_CHORDS, transpose: 0, style: 'overtime' },
  map:      { id: 'map',      bars: 8,  bpm: 106, swing: 0.14, chords: MAP_CHORDS,      transpose: 0, style: 'map' },
  retro:    { id: 'retro',    bars: 8,  bpm: 102, swing: 0.16, chords: RETRO_CHORDS,    transpose: 0, style: 'retro' },
  boss_p1:  { id: 'boss_p1',  bars: 16, bpm: 142, swing: 0.0,  chords: BOSS_P1_CHORDS,  transpose: 0, style: 'boss_p1' },
  boss_p2:  { id: 'boss_p2',  bars: 16, bpm: 152, swing: 0.0,  chords: BOSS_P2_CHORDS,  transpose: 1, style: 'boss_p2' },
  twist:    { id: 'twist',    bars: 8,  bpm: 108, swing: 0.06, chords: TWIST_CHORDS,    transpose: 0, style: 'twist' },
};

const TENSION_STABS = [
  ['D4', 'F4', 'Ab4'],
  ['G4', 'Bb4', 'C#5'],
  ['F4', 'Ab4', 'B4'],
  ['A4', 'C5', 'Eb5'],
];

export function getTensionStabNotes(sceneId, bar, chord) {
  if (sceneId === 'daily' && Array.isArray(chord) && chord.length >= 3) {
    // Chord-safe high stab voicing in G Mixolydian (prevents Bb4 vs B3/B4 clash on G7!)
    return [
      transposeNote(chord[1], 12),
      transposeNote(chord[2], 12),
      transposeNote(chord[0], 12),
    ];
  }
  const stab = TENSION_STABS[bar % TENSION_STABS.length];
  const semis = sceneId === 'overtime' ? 3 : 0;
  return stab.map((n) => transposeNote(n, semis));
}

export class SoundEngine {
  constructor(options = {}) {
    this._storage = Object.prototype.hasOwnProperty.call(options, 'storage') ? options.storage : undefined;
    this._audioContextCtor = options.audioContextCtor || null;
    this._doc = Object.prototype.hasOwnProperty.call(options, 'doc')
      ? options.doc
      : (typeof document !== 'undefined' ? document : null);

    const prefs = loadAudioPrefs(this._storage);
    const mix = loadAudioMix(this._storage);
    this.sfxEnabled = prefs.sfx;
    this.musicEnabled = prefs.music;
    this.masterMuted = mix.masterMuted;
    this.musicVolume = mix.musicVolume;
    this.sfxVolume = mix.sfxVolume;
    this.unlocked = false;
    this.audioUnavailable = false;
    this.ctx = null;

    // Audio bus nodes
    this.master = null;
    this.musicDry = null;
    this.musicNonBassHp = null;
    this.musicDelaySend = null;
    this._delayChain = null;
    this.delayL = null;
    this.delayR = null;
    this.delayFb = null;
    this.delayReturnGain = null;
    this.musicFilter = null;
    this.musicBus = null;
    this.stingerDuckGain = null;
    this.sfxMicroDuckGain = null;
    this.sfxBus = null;
    this.sfxFilter = null;
    this.stingerBus = null;
    this.stingerFilter = null;
    this.noiseBuffer = null;

    // Sequencer state
    this.timer = null;
    this.stepIndex = 0;
    this.cycleCount = 0;
    this.nextNoteTime = 0;
    this.currentScene = 'workshop';
    this.pendingScene = null;
    this._scheduledTransition = null;
    this.tempo = 114;
    this.targetTempo = 114;
    this.activeVoices = 0;
    this._hardStopped = false;
    this._koHoldEndAudioTime = 0;
    this._koHoldToken = 0;
    this._koTwistTimer = null;
    this._recoveringFromSuspend = false;
    this._pendingRecoveryCue = null;
    this._paramState = new WeakMap();
    this._previewUntil = 0;
    this._previewTimer = null;
    this._lastSfxPreviewAt = 0;
    this._scheduleTicks = 0;
    this.lastCueKind = null;
    this._recentCues = [];
    this._scheduledCues = new Set();

    // Adaptive state driven by public game state
    this.mood = {
      mode: 'campaign', // 'campaign' | 'run' | 'daily' | 'boss'
      act: 1,
      stage: 0,
      shift: 'day',     // 'day' | 'night'
      zone: 'smart',    // 'smart' | 'risk' | 'dumb'
      tension: 0,       // 0..1
      active: false,
      glossary: false,
      retro: false,
      runPhase: 'stage',
      runDay: 0,
      overtimeDay: 0,
      bossPhase: 0,
      bossSuperReady: false,
      bossHpRatio: 1,
      twistComic: false,
      twistPanel: 0,
      reading: false,
      paused: false,
      ended: false,
      outcome: 'playing',
    };

    this._lastRecipeTime = new Map();
    this._voiceEndTimes = [];
    this._voiceTimers = new Set();
    this._unlockBound = false;
    this._unlockTarget = null;
    this._unlockHandler = null;
    this._unlockEvents = null;
    this._boundVisibility = () => this._onVisibility();
    this._boundStateChange = () => this._onContextStateChange();
    if (this._doc && typeof this._doc.addEventListener === 'function') {
      this._doc.addEventListener('visibilitychange', this._boundVisibility);
    }
  }

  destroy() {
    this._stopScheduler();
    this.cancelScheduledCues();
    this._clearKoTwistTimer();
    this._koHoldEndAudioTime = 0;
    this._koHoldToken += 1;
    this._pendingRecoveryCue = null;
    this._recoveringFromSuspend = false;
    this._scheduledTransition = null;
    if (this._previewTimer) {
      clearTimeout(this._previewTimer);
      this._previewTimer = null;
    }
    for (const tid of this._voiceTimers) clearTimeout(tid);
    this._voiceTimers.clear();
    if (this._unlockTarget && this._unlockHandler && this._unlockEvents) {
      for (const ev of this._unlockEvents) {
        this._unlockTarget.removeEventListener(ev, this._unlockHandler, true);
      }
      this._unlockBound = false;
      this._unlockTarget = null;
      this._unlockHandler = null;
      this._unlockEvents = null;
    }
    if (this._doc && typeof this._doc.removeEventListener === 'function') {
      this._doc.removeEventListener('visibilitychange', this._boundVisibility);
    }
    if (this.ctx && typeof this.ctx.removeEventListener === 'function') {
      this.ctx.removeEventListener('statechange', this._boundStateChange);
    }
  }

  _clearKoTwistTimer() {
    if (this._koTwistTimer) {
      clearTimeout(this._koTwistTimer);
      this._koTwistTimer = null;
    }
  }

  scheduleCue(kind, delayMs = 0, { tag = 'turn', guard = null } = {}) {
    if (!kind || this._isDocumentHidden() || this.audioUnavailable) return null;
    const ms = Math.max(0, Number(delayMs) || 0);
    const entry = { tag, kind, tid: null };
    entry.tid = setTimeout(() => {
      this._scheduledCues.delete(entry);
      if (this._isDocumentHidden() || this.audioUnavailable || this.masterMuted || !this.sfxEnabled) return;
      if (typeof guard === 'function') {
        try {
          if (!guard()) return;
        } catch {
          return;
        }
      }
      this.playCue(kind);
    }, ms);
    if (entry.tid && typeof entry.tid.unref === 'function') entry.tid.unref();
    this._scheduledCues.add(entry);
    return entry;
  }

  cancelScheduledCues(tag = null) {
    for (const entry of [...this._scheduledCues]) {
      if (tag === null || entry.tag === tag) {
        clearTimeout(entry.tid);
        this._scheduledCues.delete(entry);
      }
    }
  }

  _isDocumentHidden() {
    return Boolean(this._doc && this._doc.hidden);
  }

  _isPreviewActive() {
    return this._previewUntil > Date.now();
  }

  _evalParamAt(param, atTime) {
    if (!param) return 0;
    const segs = this._paramState.get(param);
    if (!segs || !segs.length) return Number(param.value) || 0;
    let chosen = null;
    for (let i = segs.length - 1; i >= 0; i -= 1) {
      if (segs[i].startTime <= atTime + 1e-7) {
        chosen = segs[i];
        break;
      }
    }
    if (!chosen) return segs[0].startValue;
    if (atTime >= chosen.endTime - 1e-7 || chosen.endTime <= chosen.startTime) {
      return chosen.endValue;
    }
    const frac = Math.max(0, Math.min(1, (atTime - chosen.startTime) / (chosen.endTime - chosen.startTime)));
    if (chosen.mode === 'exp' && chosen.startValue > 0 && chosen.endValue > 0) {
      return chosen.startValue * Math.pow(chosen.endValue / chosen.startValue, frac);
    }
    return chosen.startValue + (chosen.endValue - chosen.startValue) * frac;
  }

  _initParam(param, val, atTime = 0) {
    if (!param) return;
    param.value = val;
    if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(val, atTime);
    }
    this._paramState.set(param, [{
      startTime: atTime,
      endTime: atTime,
      startValue: val,
      endValue: val,
      mode: 'set',
    }]);
  }

  _anchorParam(param, atTime) {
    if (!param) return 0;
    const segs = this._paramState.get(param) || [];
    const anchorVal = this._evalParamAt(param, atTime);
    let spans = false;
    let endsAtExact = false;
    const nextSegs = [];
    for (let i = 0; i < segs.length; i += 1) {
      const seg = segs[i];
      if (seg.startTime >= atTime - 1e-7) {
        continue;
      }
      if (seg.endTime > atTime + 1e-6) {
        spans = true;
        nextSegs.push({
          ...seg,
          endTime: atTime,
          endValue: anchorVal,
        });
      } else {
        if (seg.startTime < atTime - 1e-7 && Math.abs(seg.endTime - atTime) <= 1e-6) {
          endsAtExact = true;
        }
        nextSegs.push(seg);
      }
    }
    if (nextSegs.length > 8) {
      nextSegs.splice(0, nextSegs.length - 8);
    }
    this._paramState.set(param, nextSegs);

    if (spans || endsAtExact) {
      if (typeof param.cancelAndHoldAtTime === 'function') {
        try {
          param.cancelAndHoldAtTime(atTime);
          return anchorVal;
        } catch {}
      }
    }
    if (typeof param.cancelScheduledValues === 'function') {
      param.cancelScheduledValues(atTime);
    }
    if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(anchorVal, atTime);
    }
    return anchorVal;
  }

  _setParam(param, val, atTime) {
    if (!param) return;
    this._anchorParam(param, atTime);
    if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(val, atTime);
    }
    const segs = this._paramState.get(param) || [];
    segs.push({ startTime: atTime, endTime: atTime, startValue: val, endValue: val, mode: 'set' });
    if (segs.length > 8) segs.splice(0, segs.length - 8);
    this._paramState.set(param, segs);
  }

  _rampLinear(param, val, atTime, endTime, { forceCancelFuture = false } = {}) {
    if (!param) return;
    const segsBefore = this._paramState.get(param) || [];
    const curAt = this._evalParamAt(param, atTime);
    const spansNow = segsBefore.some((s) => s.startTime < atTime - 1e-7 && s.endTime > atTime + 1e-6);
    if (!forceCancelFuture && !spansNow && Math.abs(val - curAt) < 1e-6) {
      return;
    }
    const startVal = this._anchorParam(param, atTime);
    const targetEnd = Math.max(atTime, endTime);
    if (targetEnd <= atTime + 1e-6 || Math.abs(val - startVal) < 1e-6) {
      if (typeof param.setValueAtTime === 'function') param.setValueAtTime(val, atTime);
      const segs = this._paramState.get(param) || [];
      segs.push({ startTime: atTime, endTime: atTime, startValue: val, endValue: val, mode: 'set' });
      if (segs.length > 8) segs.splice(0, segs.length - 8);
      this._paramState.set(param, segs);
      return;
    }
    if (typeof param.linearRampToValueAtTime === 'function') {
      param.linearRampToValueAtTime(val, targetEnd);
    }
    const segs = this._paramState.get(param) || [];
    segs.push({ startTime: atTime, endTime: targetEnd, startValue: startVal, endValue: val, mode: 'linear' });
    if (segs.length > 8) segs.splice(0, segs.length - 8);
    this._paramState.set(param, segs);
  }

  _rampLinearChain(param, legs, atTime) {
    if (!param || !legs || !legs.length) return;
    let prevTime = atTime;
    let prevVal = this._anchorParam(param, atTime);
    const segs = this._paramState.get(param) || [];
    for (const leg of legs) {
      const targetEnd = Math.max(prevTime, leg.endTime);
      if (targetEnd <= prevTime + 1e-6) {
        if (typeof param.setValueAtTime === 'function') param.setValueAtTime(leg.value, targetEnd);
      } else if (typeof param.linearRampToValueAtTime === 'function') {
        param.linearRampToValueAtTime(leg.value, targetEnd);
      }
      segs.push({ startTime: prevTime, endTime: targetEnd, startValue: prevVal, endValue: leg.value, mode: 'linear' });
      prevTime = targetEnd;
      prevVal = leg.value;
    }
    if (segs.length > 8) segs.splice(0, segs.length - 8);
    this._paramState.set(param, segs);
  }

  _rampExp(param, val, atTime, endTime, { forceCancelFuture = false } = {}) {
    if (!param) return;
    const segsBefore = this._paramState.get(param) || [];
    const curAt = this._evalParamAt(param, atTime);
    const spansNow = segsBefore.some((s) => s.startTime < atTime - 1e-7 && s.endTime > atTime + 1e-6);
    const safeVal = Math.max(0.0001, val);
    if (!forceCancelFuture && !spansNow && Math.abs(safeVal - Math.max(0.0001, curAt)) < 1e-5) {
      return;
    }
    const rawStart = this._anchorParam(param, atTime);
    const safeStart = Math.max(0.0001, rawStart);
    const targetEnd = Math.max(atTime, endTime);
    if (targetEnd <= atTime + 1e-6 || Math.abs(safeVal - safeStart) < 1e-5) {
      if (typeof param.setValueAtTime === 'function') param.setValueAtTime(safeVal, atTime);
      const segs = this._paramState.get(param) || [];
      segs.push({ startTime: atTime, endTime: atTime, startValue: safeVal, endValue: safeVal, mode: 'set' });
      if (segs.length > 8) segs.splice(0, segs.length - 8);
      this._paramState.set(param, segs);
      return;
    }
    if (rawStart <= 0 && typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(safeStart, atTime);
    }
    if (typeof param.exponentialRampToValueAtTime === 'function') {
      param.exponentialRampToValueAtTime(safeVal, targetEnd);
    }
    const segs = this._paramState.get(param) || [];
    segs.push({ startTime: atTime, endTime: targetEnd, startValue: safeStart, endValue: safeVal, mode: 'exp' });
    if (segs.length > 8) segs.splice(0, segs.length - 8);
    this._paramState.set(param, segs);
  }

  _computeBusTargets(sceneOverride = null) {
    const m = this.mood;
    const scene = sceneOverride || this.currentScene;
    const previewing = m.paused && this._isPreviewActive();
    const playMusic = !this.masterMuted
      && this.musicEnabled
      && this.musicVolume > 0
      && (!m.paused || previewing)
      && (!m.ended || m.twistComic)
      && !this._hardStopped;

    let baseMusic = 0;
    let targetCutoff = 18000;
    if (playMusic) {
      if (previewing) {
        baseMusic = 0.82;
        targetCutoff = 6800;
      } else if (m.reading) {
        baseMusic = 0.46;
        targetCutoff = 960;
      } else if (scene === 'map' || scene === 'retro') {
        baseMusic = 1.08;
        targetCutoff = 7200;
      } else if (scene === 'twist') {
        baseMusic = 1.12;
        targetCutoff = 7200;
      } else {
        baseMusic = 1.32;
        targetCutoff = 18000;
      }
    } else if (this.musicEnabled && !this.masterMuted && m.paused) {
      targetCutoff = 420;
    }

    const sfxActive = !this.masterMuted && this.sfxEnabled && this.sfxVolume > 0;
    return {
      playMusic,
      targetMusic: baseMusic * this.musicVolume,
      targetCutoff,
      targetSfx: sfxActive ? 1.85 * this.sfxVolume : 0,
      targetStinger: sfxActive ? 1.90 * this.sfxVolume : 0,
    };
  }

  _shouldRunScheduler() {
    if (!this.ctx || this.audioUnavailable || this.ctx.state !== 'running') return false;
    if (this._isDocumentHidden()) return false;
    const m = this.mood;
    if (this.masterMuted || !this.musicEnabled || this.musicVolume <= 0 || this._hardStopped) return false;
    if (m.ended && !m.twistComic) return false;
    if (m.paused && !this._isPreviewActive()) return false;
    return true;
  }

  _syncSchedulerState() {
    if (this._shouldRunScheduler()) {
      this._startScheduler();
    } else {
      this._stopScheduler();
    }
  }

  _stopScheduler() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  _onContextStateChange() {
    if (!this.ctx) return;
    if (this.ctx.state === 'running' && !this._isDocumentHidden()) {
      this._recoveringFromSuspend = false;
      this._commitElapsedTransition();
      this._syncBusGains(null, false);
      this._syncSchedulerState();
      this._armKoHoldCheck();
      const pending = this._pendingRecoveryCue;
      this._pendingRecoveryCue = null;
      if (pending && (Date.now() - pending.at) <= 250) {
        this.playCue(pending.kind);
      }
    } else {
      this._stopScheduler();
      this._clearKoTwistTimer();
      if (!this._recoveringFromSuspend) {
        this._pendingRecoveryCue = null;
      }
    }
  }

  _tryReleaseKoHold() {
    if (this._koHoldEndAudioTime <= 0) return;
    if (!this.ctx || this.ctx.state !== 'running' || this._isDocumentHidden()) {
      this._clearKoTwistTimer();
      return;
    }
    const remainingSec = this._koHoldEndAudioTime - this.ctx.currentTime;
    if (remainingSec > 0.015) {
      this._armKoHoldCheck();
      return;
    }
    this._clearKoTwistTimer();
    this._koHoldEndAudioTime = 0;
    if (this.mood.twistComic) {
      this._hardStopped = false;
      this.currentScene = 'twist';
      this.pendingScene = null;
      this._scheduledTransition = null;
      this.tempo = this._resolveTargetTempo('twist');
      this.stepIndex = 0;
      this.cycleCount = 0;
      this._syncDelayToTempo();
      this._syncBusGains();
      this._syncSchedulerState();
    }
  }

  _armKoHoldCheck() {
    this._clearKoTwistTimer();
    if (this._koHoldEndAudioTime <= 0) return;
    if (!this.ctx || this.ctx.state !== 'running' || this._isDocumentHidden()) return;
    const remainingMs = Math.max(20, Math.ceil((this._koHoldEndAudioTime - this.ctx.currentTime) * 1000) + 15);
    this._koTwistTimer = setTimeout(() => {
      this._koTwistTimer = null;
      this._tryReleaseKoHold();
    }, remainingMs);
    if (this._koTwistTimer && typeof this._koTwistTimer.unref === 'function') {
      this._koTwistTimer.unref();
    }
  }

  _commitElapsedTransition() {
    const trans = this._scheduledTransition;
    if (!trans || !this.ctx) return false;
    if (this.ctx.currentTime + 0.002 >= trans.atTime) {
      this.currentScene = trans.toScene;
      if (this.pendingScene === trans.toScene) this.pendingScene = null;
      this.tempo = trans.nextTempo;
      this.stepIndex = trans.schedStepIndex;
      this.cycleCount = trans.schedCycleCount;
      this._scheduledTransition = null;
      return true;
    }
    return false;
  }

  _cancelFutureTransition(atTime = null) {
    const trans = this._scheduledTransition;
    if (!trans) return;
    const ac = this.ctx;
    const now = typeof atTime === 'number' && Number.isFinite(atTime) ? atTime : (ac ? ac.currentTime : 0);
    for (const item of trans.voiceGains) {
      try {
        if (typeof item.gain.cancelScheduledValues === 'function') {
          item.gain.cancelScheduledValues(now);
        }
        if (typeof item.gain.setValueAtTime === 'function') {
          item.gain.setValueAtTime(0, now);
          if (item.start > now) item.gain.setValueAtTime(0, item.start);
        }
      } catch {}
    }
    this.currentScene = trans.fromScene;
    this.tempo = trans.prevTempo;
    this.stepIndex = trans.prevStepIndex;
    this.cycleCount = trans.prevCycleCount;
    this.nextNoteTime = Math.max(now + 0.005, trans.atTime);
    this._scheduledTransition = null;
    if (ac) {
      this._syncBusGains(now, false, this.currentScene, { forceCancelFuture: true });
      this._syncDelayToTempo(now, this.tempo, { forceCancelFuture: true });
    }
  }

  _registerScheduledGain(gainNode, start) {
    const trans = this._scheduledTransition;
    if (trans && gainNode && gainNode.gain && start >= trans.atTime - 0.002) {
      trans.voiceGains.push({ gain: gainNode.gain, start });
    }
  }

  _buildDelayChain(ac, bpm) {
    const initDelay = computeDelayTimesForBpm(bpm);
    const now = ac.currentTime || 0;
    const tap = ac.createGain();
    this._initParam(tap.gain, 1, now);
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 280;
    const delayL = ac.createDelay(0.8);
    this._initParam(delayL.delayTime, initDelay.left, now);
    const filt = ac.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 2600;
    const delayR = ac.createDelay(0.8);
    this._initParam(delayR.delayTime, initDelay.right, now);
    const fb = ac.createGain();
    this._initParam(fb.gain, 0.24, now);
    const ret = ac.createGain();
    this._initParam(ret.gain, 1, now);
    ret.connect(this.musicFilter);

    this.musicDelaySend.connect(tap);
    tap.connect(hp);
    hp.connect(delayL);
    delayL.connect(filt);
    filt.connect(delayR);
    delayR.connect(fb);
    fb.connect(delayL);

    let panL = null;
    let panR = null;
    if (typeof ac.createStereoPanner === 'function') {
      panL = ac.createStereoPanner();
      panL.pan.value = -0.45;
      panR = ac.createStereoPanner();
      panR.pan.value = 0.45;
      delayL.connect(panL);
      delayR.connect(panR);
      panL.connect(ret);
      panR.connect(ret);
    } else {
      delayL.connect(ret);
      delayR.connect(ret);
    }

    const chain = { tap, hp, delayL, filt, delayR, fb, ret, panL, panR };
    this._delayChain = chain;
    this.delayL = delayL;
    this.delayR = delayR;
    this.delayFb = fb;
    this.delayReturnGain = ret;
    return chain;
  }

  _ensureGraph() {
    if (this.ctx) return this.ctx;
    if (this.audioUnavailable) return null;
    const Ctor = this._audioContextCtor
      || ((typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext));
    if (!Ctor) {
      this.audioUnavailable = true;
      return null;
    }
    let ac;
    try {
      ac = new Ctor({ latencyHint: 'interactive' });
    } catch {
      this.audioUnavailable = true;
      this.ctx = null;
      return null;
    }
    try {
      this.ctx = ac;
      if (typeof ac.addEventListener === 'function') {
        ac.addEventListener('statechange', this._boundStateChange);
      }

      const initTargets = this._computeBusTargets();
      const t0 = ac.currentTime || 0;

      // 2-stage master dynamics: gentle glue compressor -> brick-wall limiter -> output trim (true-peak <= -1.0 dBTP)
      const outputTrim = ac.createGain();
      outputTrim.gain.value = 0.78;
      outputTrim.connect(ac.destination);

      const limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -3.0;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.08;
      limiter.connect(outputTrim);

      const glueComp = ac.createDynamicsCompressor();
      glueComp.threshold.value = -14;
      glueComp.knee.value = 6;
      glueComp.ratio.value = 3;
      glueComp.attack.value = 0.005;
      glueComp.release.value = 0.14;
      glueComp.connect(limiter);

      this.master = ac.createGain();
      this.master.gain.value = 0.95;
      this.master.connect(glueComp);

      // Dual ducking stages for music: stingers (-8 dB) & active SFX micro-duck (-3 dB)
      this.sfxMicroDuckGain = ac.createGain();
      this._initParam(this.sfxMicroDuckGain.gain, 1, t0);
      this.sfxMicroDuckGain.connect(this.master);

      this.stingerDuckGain = ac.createGain();
      this._initParam(this.stingerDuckGain.gain, 1, t0);
      this.stingerDuckGain.connect(this.sfxMicroDuckGain);

      this.musicBus = ac.createGain();
      this._initParam(this.musicBus.gain, initTargets.targetMusic, t0);
      this.musicBus.connect(this.stingerDuckGain);

      // Master music low-pass filter initialized directly to active mood target (no jump from 18kHz)
      this.musicFilter = ac.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.Q.value = 0.7;
      this._initParam(this.musicFilter.frequency, Math.max(200, initTargets.targetCutoff), t0);
      this.musicFilter.connect(this.musicBus);

      // Gentle 48 Hz sub-tightening HPF on full music dry bus to keep laptop/phone speakers clean
      const musicSubHp = ac.createBiquadFilter();
      musicSubHp.type = 'highpass';
      musicSubHp.Q.value = 0.7;
      musicSubHp.frequency.value = 48;
      musicSubHp.connect(this.musicFilter);

      this.musicDry = ac.createGain();
      this.musicDry.gain.value = 1;
      this.musicDry.connect(musicSubHp);

      // 145 Hz high-pass bus for non-bass melodic/percussive layers (unloads <200 Hz clutter!)
      this.musicNonBassHp = ac.createBiquadFilter();
      this.musicNonBassHp.type = 'highpass';
      this.musicNonBassHp.Q.value = 0.7;
      this.musicNonBassHp.frequency.value = 145;
      this.musicNonBassHp.connect(this.musicDry);

      // BPM-synced stereo ping-pong delay send for Rhodes, Lead & Twist chimes
      this.musicDelaySend = ac.createGain();
      this.musicDelaySend.gain.value = 0.22;
      this._buildDelayChain(ac, this.tempo);

      // Warm lowpass filters on SFX (5.2 kHz) and Stinger (5.6 kHz) buses to smooth raw square/saw harmonics
      this.sfxFilter = ac.createBiquadFilter();
      this.sfxFilter.type = 'lowpass';
      this.sfxFilter.Q.value = 0.7;
      this.sfxFilter.frequency.value = 5200;
      this.sfxFilter.connect(this.master);

      this.sfxBus = ac.createGain();
      this._initParam(this.sfxBus.gain, initTargets.targetSfx, t0);
      this.sfxBus.connect(this.sfxFilter);

      this.stingerFilter = ac.createBiquadFilter();
      this.stingerFilter.type = 'lowpass';
      this.stingerFilter.Q.value = 0.7;
      this.stingerFilter.frequency.value = 5600;
      this.stingerFilter.connect(this.master);

      this.stingerBus = ac.createGain();
      this._initParam(this.stingerBus.gain, initTargets.targetStinger, t0);
      this.stingerBus.connect(this.stingerFilter);

      // Pre-generate 2.0s white noise buffer for randomized-offset drums, brushes & whooshes
      const len = Math.floor(ac.sampleRate * 2.0);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      return ac;
    } catch {
      this.audioUnavailable = true;
      this.ctx = null;
      return null;
    }
  }

  unlock() {
    if (this.audioUnavailable || this._isDocumentHidden()) return;
    const ac = this._ensureGraph();
    if (!ac) return;
    const firstUnlock = !this.unlocked;
    this.unlocked = true;
    if (ac.state === 'suspended' || ac.state === 'interrupted') {
      this._recoveringFromSuspend = true;
      try {
        const p = ac.resume();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this._recoveringFromSuspend = false;
            if (this.ctx === ac && ac.state === 'running' && !this._isDocumentHidden()) {
              this._commitElapsedTransition();
              this._syncBusGains(null, firstUnlock);
              this._syncSchedulerState();
              this._armKoHoldCheck();
              const pending = this._pendingRecoveryCue;
              this._pendingRecoveryCue = null;
              if (pending && (Date.now() - pending.at) <= 250) {
                this.playCue(pending.kind);
              }
            } else {
              this._pendingRecoveryCue = null;
            }
          }).catch(() => {
            this._recoveringFromSuspend = false;
            this._pendingRecoveryCue = null;
          });
        } else {
          this._recoveringFromSuspend = false;
        }
      } catch {
        this._recoveringFromSuspend = false;
        this._pendingRecoveryCue = null;
      }
      return;
    }
    this._recoveringFromSuspend = false;
    if (ac.state === 'running') {
      this._commitElapsedTransition();
      this._syncBusGains(null, firstUnlock);
      this._syncSchedulerState();
      this._armKoHoldCheck();
    }
  }

  bindUnlock(target = this._doc) {
    if (this._unlockBound || !target || typeof target.addEventListener !== 'function') return;
    this._unlockBound = true;
    const events = ['pointerdown', 'touchstart', 'keydown', 'click'];
    const handler = (ev) => {
      if (ev && ev.isTrusted === false) return;
      if (this.audioUnavailable) {
        for (const e of events) target.removeEventListener(e, handler, true);
        this._unlockBound = false;
        this._unlockTarget = null;
        this._unlockHandler = null;
        this._unlockEvents = null;
        return;
      }
      if (this.ctx && this.ctx.state === 'running' && this.unlocked) return;
      this.unlock();
    };
    this._unlockTarget = target;
    this._unlockHandler = handler;
    this._unlockEvents = events;
    for (const ev of events) target.addEventListener(ev, handler, true);
  }

  _onVisibility() {
    if (this._isDocumentHidden()) {
      this._stopScheduler();
      this.cancelScheduledCues();
      this._clearKoTwistTimer();
      this._pendingRecoveryCue = null;
      this._recoveringFromSuspend = false;
      if (this.ctx && typeof this.ctx.suspend === 'function') {
        try {
          this.ctx.suspend().catch(() => {});
        } catch {}
      }
      return;
    }
    if (!this.ctx || this.audioUnavailable) return;
    if (this.unlocked && !this.masterMuted && (this.sfxEnabled || this.musicEnabled)) {
      try {
        const p = this.ctx.resume();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (this.ctx && this.ctx.state === 'running' && !this._isDocumentHidden()) {
              this._commitElapsedTransition();
              this._syncBusGains(null, false);
              this._syncSchedulerState();
              this._armKoHoldCheck();
            }
          }).catch(() => {});
        }
      } catch {}
    }
  }

  _resolveTargetScene() {
    const m = this.mood;
    if (m.twistComic) return 'twist';
    if (m.mode === 'boss') return m.bossPhase >= 2 ? 'boss_p2' : 'boss_p1';
    if (m.retro) return 'retro';
    if (m.mode === 'run') {
      if (m.runPhase && m.runPhase !== 'stage') return 'map';
      if (m.overtimeDay > 0) return 'overtime';
      return 'workshop';
    }
    if (m.mode === 'daily') return 'daily';
    return 'workshop';
  }

  _resolveTargetTempo(sceneId) {
    const m = this.mood;
    const base = (THEMES[sceneId] || THEMES.workshop).bpm;
    if (sceneId === 'boss_p1' || sceneId === 'boss_p2' || sceneId === 'retro' || sceneId === 'map' || sceneId === 'twist') {
      return base;
    }
    let bpm = base;
    if (sceneId === 'workshop') {
      const actLift = m.act >= 3 ? 8 : (m.act === 2 ? 4 : 0);
      const runLift = m.mode === 'run' ? Math.min(8, Math.max(0, (m.runDay - 1) * 2)) : 0;
      bpm += Math.max(actLift, runLift);
    }
    if (m.shift === 'night') bpm += 2;
    if (m.zone === 'dumb') bpm += 8;
    else if (m.zone === 'risk') bpm += 4;
    else bpm += Math.round(m.tension * 4);
    return Math.min(134, bpm);
  }

  _syncDelayToTempo(atTime = null, bpmOverride = null, opts = {}) {
    if (!this.ctx || !this.delayL || !this.delayR) return;
    const now = typeof atTime === 'number' && Number.isFinite(atTime) ? atTime : this.ctx.currentTime;
    const bpm = typeof bpmOverride === 'number' && Number.isFinite(bpmOverride) ? bpmOverride : this.tempo;
    const times = computeDelayTimesForBpm(bpm);
    this._rampLinear(this.delayL.delayTime, times.left, now, now + 0.06, opts);
    this._rampLinear(this.delayR.delayTime, times.right, now, now + 0.06, opts);
  }

  _flushDelayOnUrgentSwap() {
    const ac = this.ctx;
    if (!ac || !this.musicDelaySend || !this.musicFilter) return;
    const now = ac.currentTime;
    const old = this._delayChain;
    if (old) {
      try {
        if (typeof this.musicDelaySend.disconnect === 'function') {
          this.musicDelaySend.disconnect(old.tap);
        }
      } catch {}
      this._setParam(old.tap.gain, 0, now);
      this._setParam(old.fb.gain, 0, now);
      this._rampLinear(old.ret.gain, 0, now, now + 0.018);
      const tid = setTimeout(() => {
        this._voiceTimers.delete(tid);
        for (const node of [old.tap, old.hp, old.delayL, old.filt, old.delayR, old.fb, old.panL, old.panR, old.ret]) {
          if (node && typeof node.disconnect === 'function') {
            try { node.disconnect(); } catch {}
          }
        }
      }, 60);
      if (tid && typeof tid.unref === 'function') tid.unref();
      this._voiceTimers.add(tid);
    }
    this._buildDelayChain(ac, this.tempo);
  }

  _connectPanned(node, panValue, dest) {
    const ac = this.ctx;
    if (ac && typeof ac.createStereoPanner === 'function' && panValue) {
      const p = ac.createStereoPanner();
      p.pan.value = Math.max(-0.45, Math.min(0.45, panValue));
      node.connect(p);
      p.connect(dest);
    } else {
      node.connect(dest);
    }
  }

  _startNoise(src, start, dur) {
    const bufDur = this.noiseBuffer ? (this.noiseBuffer.duration || (this.noiseBuffer.length / (this.ctx ? this.ctx.sampleRate : 44100))) : 0;
    const maxOffset = Math.max(0, bufDur - dur - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(start, offset, dur + 0.02);
  }

  _syncBusGains(atTime = null, immediate = false, sceneOverride = null, opts = {}) {
    if (!this.ctx || this.audioUnavailable) return;
    const now = typeof atTime === 'number' && Number.isFinite(atTime) ? atTime : this.ctx.currentTime;
    const m = this.mood;
    const { playMusic, targetMusic, targetCutoff, targetSfx, targetStinger } = this._computeBusTargets(sceneOverride);

    const rampMusic = immediate ? 0 : (m.reading || playMusic ? 0.32 : 0.08);
    if (immediate) {
      this._setParam(this.musicBus.gain, targetMusic, now);
    } else {
      this._rampLinear(this.musicBus.gain, targetMusic, now, now + rampMusic, opts);
    }

    if (this.musicFilter) {
      const safeTarget = Math.max(200, targetCutoff);
      if (immediate) {
        this._setParam(this.musicFilter.frequency, safeTarget, now);
      } else {
        this._rampExp(this.musicFilter.frequency, safeTarget, now, now + 0.35, opts);
      }
    }

    if (immediate) {
      this._setParam(this.sfxBus.gain, targetSfx, now);
    } else {
      this._rampLinear(this.sfxBus.gain, targetSfx, now, now + 0.02, opts);
    }

    if (immediate) {
      this._setParam(this.stingerBus.gain, targetStinger, now);
    } else {
      this._rampLinear(this.stingerBus.gain, targetStinger, now, now + 0.02, opts);
    }
  }

  _clearMusicPreview() {
    this._previewUntil = 0;
    if (this._previewTimer) {
      clearTimeout(this._previewTimer);
      this._previewTimer = null;
    }
  }

  _persistMix() {
    saveAudioMix(
      {
        masterMuted: this.masterMuted,
        musicVolume: this.musicVolume,
        sfxVolume: this.sfxVolume,
      },
      this._storage,
    );
  }

  isEffectivelyMuted() {
    return Boolean(this.masterMuted || (!this.sfxEnabled && !this.musicEnabled));
  }

  toggleMasterMute() {
    if (this.masterMuted) {
      this.masterMuted = false;
      if (!this.sfxEnabled && !this.musicEnabled) {
        this.sfxEnabled = true;
        this.musicEnabled = true;
        saveAudioPrefs(this.sfxEnabled, this.musicEnabled, this._storage);
      }
      this._persistMix();
    } else if (!this.sfxEnabled && !this.musicEnabled) {
      this.sfxEnabled = true;
      this.musicEnabled = true;
      this.masterMuted = false;
      saveAudioPrefs(this.sfxEnabled, this.musicEnabled, this._storage);
      this._persistMix();
    } else {
      this.masterMuted = true;
      this._clearMusicPreview();
      this._persistMix();
    }
    this._syncBusGains();
    this._syncSchedulerState();
    if (!this.isEffectivelyMuted() && this.sfxEnabled && this.sfxVolume > 0) {
      this.playClick();
    }
    return this.isEffectivelyMuted();
  }

  triggerMusicPreview(durationMs = 2500) {
    if (this.audioUnavailable || this._isDocumentHidden()) return;
    if (!this.mood.paused || this.masterMuted || !this.musicEnabled || this.musicVolume <= 0) return;
    if (!this.ctx || !this.unlocked) return;
    const ms = Math.max(40, Number(durationMs) || 2500);
    this._clearMusicPreview();
    this._previewUntil = Date.now() + ms;
    this._syncBusGains();
    this._syncSchedulerState();
    this._previewTimer = setTimeout(() => {
      this._previewTimer = null;
      this._previewUntil = 0;
      this._syncBusGains();
      this._syncSchedulerState();
    }, ms + 20);
    if (this._previewTimer && typeof this._previewTimer.unref === 'function') {
      this._previewTimer.unref();
    }
  }

  setMusicVolume(value, { preview = false, previewDurationMs = 2500 } = {}) {
    this.musicVolume = clampUnit(value, 1);
    this._persistMix();
    if (this.musicVolume <= 0) {
      this._clearMusicPreview();
    }
    this._syncBusGains();
    if (preview && this.mood.paused && this.musicEnabled && !this.masterMuted && this.musicVolume > 0) {
      this.triggerMusicPreview(previewDurationMs);
    } else {
      this._syncSchedulerState();
    }
    return this.musicVolume;
  }

  setSfxVolume(value, { preview = false } = {}) {
    this.sfxVolume = clampUnit(value, 1);
    this._persistMix();
    this._syncBusGains();
    if (
      preview
      && !this.masterMuted
      && this.sfxEnabled
      && this.sfxVolume > 0
      && !this._isDocumentHidden()
      && this.ctx
      && this.ctx.state === 'running'
    ) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - this._lastSfxPreviewAt >= 120) {
        this._lastSfxPreviewAt = now;
        this._sfxTone(587.33, 0, 0.075, 'triangle', 0.11, 783.99, 'sfx', false);
      }
    }
    return this.sfxVolume;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    saveAudioPrefs(this.sfxEnabled, this.musicEnabled, this._storage);
    this._syncBusGains();
    this._syncSchedulerState();
    if (this.sfxEnabled && !this.masterMuted && this.sfxVolume > 0) this.playClick();
    return this.sfxEnabled;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    saveAudioPrefs(this.sfxEnabled, this.musicEnabled, this._storage);
    if (this.musicEnabled && this.mood.paused && !this.masterMuted && this.musicVolume > 0) {
      this.triggerMusicPreview(2500);
    } else {
      if (!this.musicEnabled) this._clearMusicPreview();
      this._syncBusGains();
      this._syncSchedulerState();
    }
    return this.musicEnabled;
  }

  syncFromStorage(key = null) {
    const resolvedKey = (key && typeof key === 'object' && 'key' in key) ? key.key : key;
    const syncPrefs = resolvedKey === null || resolvedKey === undefined
      || resolvedKey === AUDIO_STORAGE_KEY
      || resolvedKey === LEGACY_AUDIO_STORAGE_KEY;
    const syncMix = resolvedKey === null || resolvedKey === undefined
      || resolvedKey === AUDIO_MIX_STORAGE_KEY;

    if (!syncPrefs && !syncMix) {
      return {
        sfxEnabled: this.sfxEnabled,
        musicEnabled: this.musicEnabled,
        masterMuted: this.masterMuted,
        musicVolume: this.musicVolume,
        sfxVolume: this.sfxVolume,
        muted: this.isEffectivelyMuted(),
      };
    }

    const useDefault = this._storage === undefined;
    const store = useDefault ? getSafeStorage() : this._storage;
    const bucket = getFallbackBucket(useDefault ? DEFAULT_STORE_KEY : this._storage);

    if (syncPrefs) {
      if (store) bucket.prefsDirty = false;
      const prefs = loadAudioPrefs(this._storage);
      bucket.prefsMem = { ...prefs };
      this.sfxEnabled = prefs.sfx;
      this.musicEnabled = prefs.music;
      if (!this.musicEnabled) this._clearMusicPreview();
    }

    if (syncMix) {
      if (store) bucket.mixDirty = false;
      const mix = loadAudioMix(this._storage);
      bucket.mixMem = { ...mix };
      this.masterMuted = mix.masterMuted;
      this.musicVolume = mix.musicVolume;
      this.sfxVolume = mix.sfxVolume;
      if (this.masterMuted || this.musicVolume <= 0) this._clearMusicPreview();
    }

    if (this.ctx && !this.audioUnavailable) {
      this._syncBusGains();
      this._syncSchedulerState();
    }

    return {
      sfxEnabled: this.sfxEnabled,
      musicEnabled: this.musicEnabled,
      masterMuted: this.masterMuted,
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
      muted: this.isEffectivelyMuted(),
    };
  }

  setMood(patch = {}) {
    this._commitElapsedTransition();
    const prevMode = this.mood.mode;
    const prevTwist = this.mood.twistComic;
    Object.assign(this.mood, {
      mode: patch.mode || this.mood.mode || 'campaign',
      act: Number(patch.act ?? this.mood.act) || 1,
      stage: Number(patch.stage ?? this.mood.stage) || 0,
      shift: patch.shift || this.mood.shift || 'day',
      zone: patch.zone || this.mood.zone || 'smart',
      tension: Math.max(0, Math.min(1, Number(patch.tension ?? this.mood.tension) || 0)),
      active: Boolean(patch.active ?? this.mood.active),
      glossary: Boolean(patch.glossary ?? this.mood.glossary),
      retro: Boolean(patch.retro ?? this.mood.retro),
      runPhase: patch.runPhase || 'stage',
      runDay: Number(patch.runDay) || 0,
      overtimeDay: Number(patch.overtimeDay) || 0,
      bossPhase: Number(patch.bossPhase) || 0,
      bossSuperReady: Boolean(patch.bossSuperReady),
      bossHpRatio: Number(patch.bossHpRatio ?? 1),
      twistComic: Boolean(patch.twistComic),
      twistPanel: Number(patch.twistPanel) || 0,
      reading: Boolean(patch.reading),
      paused: Boolean(patch.paused),
      ended: Boolean(patch.ended),
      outcome: patch.outcome || 'playing',
    });

    if (!this.mood.paused) {
      this._clearMusicPreview();
    }

    if (this.mood.twistComic) {
      const hasAudioHold = this._koHoldEndAudioTime > 0
        && this.ctx
        && (this._koHoldEndAudioTime - this.ctx.currentTime) > 0.015;
      if (hasAudioHold) {
        this._hardStopped = true;
        this._armKoHoldCheck();
      } else {
        this._clearKoTwistTimer();
        this._koHoldEndAudioTime = 0;
        this._hardStopped = false;
      }
    } else {
      this._clearKoTwistTimer();
      if (!this.mood.ended) {
        this._koHoldEndAudioTime = 0;
        this._koHoldToken += 1;
        this._hardStopped = false;
      }
    }

    const nextScene = this._resolveTargetScene();
    this.targetTempo = this._resolveTargetTempo(nextScene);

    // Immediate reset when entering Boss Fight or Twist Comic; otherwise queue for clean bar boundary!
    const urgentSwap = (prevMode !== 'boss' && this.mood.mode === 'boss')
      || (!prevTwist && this.mood.twistComic)
      || (prevMode === 'boss' && this.mood.mode !== 'boss');

    if (this._scheduledTransition && (urgentSwap || nextScene !== this._scheduledTransition.toScene)) {
      this._cancelFutureTransition(this.ctx ? this.ctx.currentTime : 0);
    }

    if (nextScene === this.currentScene) {
      this.pendingScene = null;
    } else if (urgentSwap || !this.unlocked) {
      this.currentScene = nextScene;
      this.pendingScene = null;
      this._scheduledTransition = null;
      this.tempo = this.targetTempo;
      this.stepIndex = 0;
      this.cycleCount = 0;
      if (this.ctx) {
        if (urgentSwap) this._flushDelayOnUrgentSwap();
        else this._syncDelayToTempo();
      }
    } else {
      this.pendingScene = nextScene;
    }

    if (this.ctx) {
      this._syncBusGains();
      if (this._scheduledTransition) {
        const tr = this._scheduledTransition;
        this._syncBusGains(tr.atTime, false, tr.toScene);
        this._syncDelayToTempo(tr.atTime, tr.nextTempo);
      }
      this._syncSchedulerState();
    }
  }

  _duck(durSec = 0.55, level = 0.38) {
    if (!this.ctx || !this.stingerDuckGain) return;
    const now = this.ctx.currentTime;
    this._rampLinearChain(this.stingerDuckGain.gain, [
      { value: level, endTime: now + 0.03 },
      { value: 1.0, endTime: now + durSec },
    ], now);
  }

  _microDuck(durSec = 0.20, level = 0.72) {
    if (!this.ctx || !this.sfxMicroDuckGain) return;
    const now = this.ctx.currentTime;
    this._rampLinearChain(this.sfxMicroDuckGain.gain, [
      { value: level, endTime: now + 0.015 },
      { value: 1.0, endTime: now + durSec },
    ], now);
  }

  _startScheduler() {
    if (this.timer) return;
    const ac = this.ctx;
    if (!ac || !this._shouldRunScheduler()) return;
    this.nextNoteTime = ac.currentTime + 0.05;
    this.timer = setInterval(() => this._schedule(), 40);
    if (this.timer && typeof this.timer.unref === 'function') this.timer.unref();
  }

  _schedule() {
    const ac = this.ctx;
    if (!ac || this.audioUnavailable) {
      this._stopScheduler();
      return;
    }
    if (!this._shouldRunScheduler()) {
      this._stopScheduler();
      return;
    }
    this._scheduleTicks += 1;
    this._commitElapsedTransition();

    const lookahead = 0.16;
    const curScene = this._scheduledTransition ? this._scheduledTransition.toScene : this.currentScene;
    const curTempo = this._scheduledTransition ? this._scheduledTransition.nextTempo : this.tempo;
    const theme = THEMES[curScene] || THEMES.workshop;
    const totalSteps = theme.bars * 16;
    const sixteenth = 60 / curTempo / 4;

    // Skip expired backlog arithmetically after a stalled main thread
    if (this.nextNoteTime < ac.currentTime - 0.12) {
      const skipped = Math.floor((ac.currentTime - this.nextNoteTime) / sixteenth);
      if (this._scheduledTransition) {
        this._scheduledTransition.schedStepIndex = (this._scheduledTransition.schedStepIndex + skipped) % totalSteps;
      } else {
        this.stepIndex = (this.stepIndex + skipped) % totalSteps;
      }
      this.nextNoteTime = ac.currentTime + 0.04;
    }

    let guard = 0;
    while (this.nextNoteTime < ac.currentTime + lookahead && guard < 8) {
      this._commitElapsedTransition();
      let trans = this._scheduledTransition;
      const curStepIdx = trans ? trans.schedStepIndex : this.stepIndex;

      // Bar boundary: cleanly apply or stage pending scene, tempo, gain & cutoff synchronously
      if (curStepIdx % 16 === 0) {
        const activeSceneNow = trans ? trans.toScene : this.currentScene;
        const wantSwap = Boolean(this.pendingScene && THEMES[this.pendingScene] && this.pendingScene !== activeSceneNow);
        if (wantSwap) {
          const boundaryInFuture = this.nextNoteTime > ac.currentTime + 0.004;
          if (boundaryInFuture && !trans) {
            trans = {
              fromScene: this.currentScene,
              toScene: this.pendingScene,
              atTime: this.nextNoteTime,
              prevTempo: this.tempo,
              nextTempo: this.targetTempo,
              prevStepIndex: this.stepIndex,
              prevCycleCount: this.cycleCount,
              schedStepIndex: 0,
              schedCycleCount: 0,
              voiceGains: [],
            };
            this._scheduledTransition = trans;
            this._syncBusGains(this.nextNoteTime, false, trans.toScene);
            this._syncDelayToTempo(this.nextNoteTime, trans.nextTempo);
          } else {
            this.currentScene = this.pendingScene;
            this.pendingScene = null;
            this._scheduledTransition = null;
            trans = null;
            this.stepIndex = 0;
            this.cycleCount = 0;
            this.tempo = this.targetTempo;
            this._syncBusGains(this.nextNoteTime, false, this.currentScene);
            this._syncDelayToTempo(this.nextNoteTime, this.tempo);
          }
        } else if (!trans) {
          const prevTempo = this.tempo;
          this.tempo = this.targetTempo;
          if (this.tempo !== prevTempo) {
            this._syncDelayToTempo(this.nextNoteTime, this.tempo);
          }
        } else if (trans.nextTempo !== this.targetTempo) {
          trans.nextTempo = this.targetTempo;
          this._syncDelayToTempo(this.nextNoteTime, trans.nextTempo);
        }
      }

      const schedScene = trans ? trans.toScene : this.currentScene;
      const schedTempo = trans ? trans.nextTempo : this.tempo;
      const schedStep = trans ? trans.schedStepIndex : this.stepIndex;
      const activeTheme = THEMES[schedScene] || THEMES.workshop;
      const activeTotal = activeTheme.bars * 16;
      const activeSixteenth = 60 / schedTempo / 4;
      const useSwing = (this.mood.shift === 'night' && activeTheme.style === 'workshop') ? 0.02 : activeTheme.swing;
      const swingOffset = (schedStep % 2 === 1) ? useSwing * activeSixteenth : 0;

      this._scheduleStep(activeTheme, schedStep, this.nextNoteTime + swingOffset, activeSixteenth);

      this.nextNoteTime += activeSixteenth;
      if (trans) {
        trans.schedStepIndex = (trans.schedStepIndex + 1) % activeTotal;
        if (trans.schedStepIndex === 0) trans.schedCycleCount += 1;
      } else {
        this.stepIndex = (this.stepIndex + 1) % activeTotal;
        if (this.stepIndex === 0) this.cycleCount += 1;
      }
      guard += 1;
    }
  }

  _trackVoice(durSec, start = null) {
    const ac = this.ctx;
    const t0 = typeof start === 'number' && Number.isFinite(start) ? start : (ac ? ac.currentTime : 0);
    let keep = 0;
    for (let i = 0; i < this._voiceEndTimes.length; i++) {
      if (this._voiceEndTimes[i] > t0) {
        this._voiceEndTimes[keep++] = this._voiceEndTimes[i];
      }
    }
    this._voiceEndTimes.length = keep;
    if (this._voiceEndTimes.length >= 36) return false;
    this._voiceEndTimes.push(t0 + durSec + 0.04);
    this.activeVoices = this._voiceEndTimes.length;
    return true;
  }

  _hum(base, pct = 0.09) {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  _scheduleStep(theme, step, t, sixteenth) {
    const bar = Math.floor(step / 16);
    const inBar = step % 16;
    const sectionIdx = Math.floor(bar / 4); // 0=A, 1=A', 2=B, 3=C
    const inSection = step % 64;
    const isBoss = theme.style === 'boss_p1' || theme.style === 'boss_p2';
    const isChill = theme.style === 'retro' || theme.style === 'map' || theme.style === 'twist';
    const m = this.mood;

    // Select chord for this bar
    const chordList = (theme.style === 'twist' && m.twistPanel >= 2) ? TWIST_CROWN_CHORDS : theme.chords;
    const chord = chordList[bar % chordList.length] || WORKSHOP_CHORDS[0];
    const rootNote = chord[0];

    // -----------------------------------------------------------------
    // 1. HARMONY / PAD LAYER (Warm Rhodes with tine & gentle stereo spread or Boss Power-Chords)
    // -----------------------------------------------------------------
    if (isBoss) {
      // Rhythmic power-chord chugs on beats 1, 2.5, 4 with balanced stereo spread
      if (inBar === 0 || inBar === 6 || inBar === 12) {
        const dur = sixteenth * (inBar === 0 ? 3.5 : 2.2);
        const vol = this._hum(inBar === 0 ? 0.105 : 0.075);
        const pans = [-0.36, 0.36, -0.18];
        chord.forEach((n, idx) => {
          const f = NOTES[n];
          if (f) this._leadVoice(f, t, dur, vol, 'sawtooth', 2100, false, pans[idx % pans.length]);
        });
      }
    } else if (theme.style === 'twist') {
      if (inBar === 0 || inBar === 8) {
        const dur = sixteenth * 7.2;
        const pans = [-0.38, -0.14, 0.14, 0.38];
        chord.forEach((n, idx) => {
          const f = NOTES[n];
          if (f) this._rhodesVoice(f, t, dur, this._hum(0.11), 2400, pans[idx % pans.length]);
        });
      }
      // Subtle sci-fi matrix chimes in ping-pong delay (opens on shared pivot note E5 in bar 0 after boss_ko!)
      if (inBar === 2 || inBar === 6 || inBar === 10 || inBar === 14) {
        const chimeNote = (bar === 0 && inBar === 2 && m.twistPanel < 2)
          ? 'E4'
          : chord[(inBar / 2 + bar) % chord.length];
        const hi = transposeNote(chimeNote, 12);
        const f = NOTES[hi];
        if (f && (m.twistPanel < 2 || inBar % 4 === 2)) {
          const pan = (inBar % 8 === 2) ? -0.38 : 0.38;
          this._rhodesVoice(f, t, sixteenth * 2.1, this._hum(0.085), 3800, pan);
        }
      }
    } else {
      // Warm Rhodes chords on bar downbeat + light funky comping on step 10 in Act 2+ / Daily / Overtime
      if (inBar === 0) {
        const dur = sixteenth * (isChill ? 13.5 : 7.5);
        const baseVol = isChill ? 0.12 : 0.095;
        const pans = [-0.36, -0.12, 0.12, 0.36, -0.22];
        chord.forEach((n, idx) => {
          const f = NOTES[n];
          if (f) this._rhodesVoice(f, t, dur, this._hum(baseVol), isChill ? 2400 : 2600, pans[idx % pans.length]);
        });
      } else if (!isChill && !m.reading && (m.act >= 2 || theme.style === 'daily' || theme.style === 'overtime') && (inBar === 10 || (bar % 2 === 1 && inBar === 14))) {
        const dur = sixteenth * 1.4;
        chord.slice(1, 4).forEach((n, idx) => {
          const f = NOTES[n];
          if (f) this._rhodesVoice(f, t, dur, this._hum(0.072), 2800, 0.28 + (idx - 1) * 0.10);
        });
      }
    }

    // -----------------------------------------------------------------
    // 2. BASSLINE (Funk Pluck vs Arcade 2-op FM Bass, full C1..C6 register, strictly centered)
    // -----------------------------------------------------------------
    const bassRoot = transposeNote(rootNote, -12);
    const bassFifth = transposeNote(bassRoot, 7);
    const bassOct = transposeNote(bassRoot, 12);
    const bassPassing = selectFunkBassPassingNote(chord, bassRoot);

    if (isBoss) {
      // Driving 8th / 16th fighting game FM bass!
      const p2 = theme.style === 'boss_p2';
      const hits = p2
        ? [0, 2, 3, 4, 6, 8, 10, 11, 12, 14, 15]
        : [0, 2, 4, 6, 8, 10, 12, 14];
      if (hits.includes(inBar)) {
        let note = bassRoot;
        if (p2) {
          note = selectBossPhase2BassNote(bassRoot, inBar, bassFifth, bassOct);
        } else {
          if (inBar === 6 || inBar === 14) note = bassOct;
          else if (inBar === 10) note = bassFifth;
        }
        const f = NOTES[note] || NOTES[bassRoot];
        if (f) this._fmBassVoice(f, t, sixteenth * (p2 ? 1.05 : 1.45), this._hum(0.24), p2 ? 2300 : 1850);
      }
    } else if (isChill) {
      if (inBar === 0 || inBar === 6 || inBar === 10) {
        const note = inBar === 10 ? bassFifth : bassRoot;
        const f = NOTES[note];
        if (f) this._pluckBassVoice(f, t, sixteenth * (inBar === 0 ? 5.2 : 2.8), this._hum(0.19), 980);
      }
    } else {
      // Bouncy funk bass with chord-aware passing tone (zero false b7 on maj7/maj6!)
      const isTurn = (bar % 4 === 3);
      const pattern = (m.shift === 'night' || theme.style === 'overtime')
        ? [0, 3, 6, 8, 10, 12, 14]
        : [0, 3, 6, 8, 10, 12, isTurn ? 14 : 15];
      if (pattern.includes(inBar)) {
        let note = bassRoot;
        if (inBar === 6) note = bassFifth;
        else if (inBar === 10) note = (m.zone === 'risk' || theme.style === 'overtime') ? bassOct : bassPassing;
        else if (inBar === 12) note = bassFifth;
        else if (inBar >= 14) note = isTurn ? ((this.cycleCount % 2 === 0) ? transposeNote(bassRoot, 5) : bassPassing) : bassOct;
        const f = NOTES[note];
        if (f) this._pluckBassVoice(f, t, sixteenth * 1.45, this._hum(inBar === 0 ? 0.25 : 0.20), m.shift === 'night' ? 1650 : 1450);
      }
    }

    // -----------------------------------------------------------------
    // 3. PERCUSSION, GHOST-NOTES & 4/8/16-BAR FILLS (with stereo tom arc & air in lounge)
    // -----------------------------------------------------------------
    const playDrums = isBoss || theme.style === 'daily' || theme.style === 'overtime' || (theme.style === 'workshop' && (m.active || m.stage >= 1));
    const isSmallFill = (bar % 4 === 3 && bar % 8 !== 7 && inBar >= 12);
    const isBigFill = ((bar === 7 || bar === 15) && inBar >= 10);

    if (theme.style === 'map' || theme.style === 'retro' || theme.style === 'twist') {
      // Soft brushes / pulse with crisp high-end air so lounge feels alive without intruding
      if (inBar % 4 === 2 || (theme.style !== 'twist' && inBar % 4 === 0)) {
        this._brushHat(t, this._hum(inBar % 4 === 2 ? 0.22 : 0.12), inBar % 4 === 2 ? 0.34 : -0.24);
      }
      if (theme.style === 'map' && inBar === 0) this._kick(t, 0.17);
    } else if (playDrums && !m.reading) {
      // Crash on section starts (bars 0, 8)
      if ((bar === 0 || bar === 8) && inBar === 0) {
        this._crash(t, isBoss ? 0.15 : 0.10, -0.32);
      }

      if (isBoss) {
        const p2 = theme.style === 'boss_p2';
        if (isBigFill) {
          // Energetic arcade drum fill with tom pan arc (-0.35 -> 0 -> +0.35)
          if (inBar === 10 || inBar === 11) this._snare(t, 0.26);
          if (inBar === 12) this._tom(t, 240, 130, 0.26, -0.35);
          if (inBar === 13) this._tom(t, 185, 95, 0.26, 0.0);
          if (inBar === 14) this._tom(t, 140, 72, 0.28, 0.35);
          if (inBar === 15) { this._snare(t, 0.28); this._kick(t, 0.32); }
        } else {
          // Double kick in Phase 2, punchy rock kick in Phase 1 (centered)
          if (inBar === 0 || inBar === 8 || inBar === 10 || (p2 && (inBar === 2 || inBar === 14))) {
            this._kick(t, this._hum(0.32));
          }
          if (inBar === 4 || inBar === 12 || (isSmallFill && inBar === 15)) {
            this._snare(t, this._hum(0.30));
          }
          if (inBar % 2 === 0 || (p2 && inBar % 2 === 1 && inBar > 8)) {
            this._hat(t, inBar % 4 === 2 ? 0.13 : 0.085, inBar === 14, 0.34);
          }
        }
      } else {
        // Comic-funk drums (Workshop / Daily / Overtime)
        if (isBigFill) {
          const fillVariant = (this.cycleCount + bar) % 3;
          if (fillVariant === 0) {
            if (inBar === 12) this._tom(t, 230, 125, 0.22, -0.35);
            if (inBar === 13) this._tom(t, 175, 92, 0.23, 0.0);
            if (inBar === 14) this._snare(t, 0.24);
            if (inBar === 15) this._snare(t, 0.27);
          } else if (fillVariant === 1) {
            if (inBar === 10 || inBar === 12 || inBar === 14 || inBar === 15) this._snare(t, 0.20 + (inBar - 10) * 0.016);
          } else {
            if (inBar === 12 || inBar === 14) this._kick(t, 0.28);
            if (inBar === 13) this._tom(t, 180, 95, 0.22, -0.28);
            if (inBar === 15) this._tom(t, 135, 70, 0.24, 0.32);
          }
        } else {
          if (inBar === 0 || inBar === 10 || (m.shift === 'night' && inBar === 8)) {
            this._kick(t, this._hum(0.30));
          }
          if (inBar === 4 || inBar === 12) {
            this._snare(t, this._hum(0.28));
          } else if ((inBar === 7 || inBar === 15) && Math.random() < 0.35) {
            // Human ghost-note on snare!
            this._snare(t, 0.085);
          } else if (isSmallFill && (inBar === 14 || inBar === 15)) {
            this._tom(t, inBar === 14 ? 210 : 155, inBar === 14 ? 115 : 85, 0.20, inBar === 14 ? -0.30 : 0.30);
          }

          // Hi-hat density responds to zone & shift (panned right +0.34)
          const denseHat = m.zone === 'risk' || m.zone === 'dumb' || m.shift === 'night' || theme.style === 'daily' || theme.style === 'overtime';
          if (inBar % 2 === 0 || (denseHat && inBar % 4 === 3)) {
            this._hat(t, inBar % 4 === 2 ? 0.12 : 0.072, inBar === 14 && bar % 2 === 1, 0.34);
          }
        }
      }
    }

    // -----------------------------------------------------------------
    // 4. MELODIC LEAD WITH CYCLE BREATHING (Anti-Fatigue)
    // -----------------------------------------------------------------
    if (!isChill && !m.reading) {
      // Every odd cycle, let the lead rest during section A (bars 0..3) so the groove breathes!
      const leadResting = !isBoss && (this.cycleCount % 2 === 1) && sectionIdx === 0;
      const leadUnlocked = isBoss || theme.style === 'daily' || theme.style === 'overtime' || m.glossary || m.stage >= 1;

      if (leadUnlocked && !leadResting) {
        let leadNote = getThemeLeadNote(theme.style, bar, inBar);
        if (leadNote) {
          // Subtle octave lift on B-section during odd cycles for extra freshness
          if (!isBoss && sectionIdx === 2 && this.cycleCount % 2 === 1) {
            leadNote = transposeNote(leadNote, 12);
          }
          const f = NOTES[leadNote];
          if (f) {
            const wave = isBoss ? 'square' : (this.cycleCount % 2 === 0 ? 'square' : 'triangle');
            const cutoff = isBoss ? (theme.style === 'boss_p2' ? 3600 : 3000) : 2800;
            const vol = isBoss ? 0.13 : 0.115;
            this._leadVoice(f, t, sixteenth * (isBoss ? 1.35 : 1.25), this._hum(vol), wave, cutoff, true, -0.22);
          }
        }
      }
    }

    // -----------------------------------------------------------------
    // 5. OVERLAYS: NIGHT SUBAGENT PULSE, TORNADO STABS, BOSS SUPER SHIMMER
    // -----------------------------------------------------------------
    if (!m.reading) {
      // Night shift gentle electronic subagent pulse (panned gently left/right)
      if (!isBoss && !isChill && m.shift === 'night' && inBar % 2 === 1) {
        const pulseNote = transposeNote(chord[(inBar + bar) % chord.length], 12);
        const f = NOTES[pulseNote];
        if (f) this._leadVoice(f, t, sixteenth * 0.5, 0.044, 'triangle', 2600, true, (inBar % 4 === 1) ? -0.30 : 0.30);
      }

      // Risk / Tornado tension stabs (aligned to mode key & current chord!)
      if (!isBoss && !isChill && (m.zone === 'dumb' || m.tension > 0.55) && (inBar === 3 || inBar === 9 || inBar === 14)) {
        const stabNotes = getTensionStabNotes(theme.style, bar, chord);
        const vol = 0.036 + m.tension * 0.036;
        stabNotes.forEach((n, idx) => {
          const f = NOTES[n];
          if (f) this._leadVoice(f, t, sixteenth * 0.75, vol, 'triangle', 1750 + m.tension * 900, false, (idx - 1) * 0.24);
        });
      }

      // Boss Super Ready (100%): rare chord-adaptive 2-note shimmer accent once every 2 bars (zero semitone clusters!)
      if (isBoss && m.bossSuperReady) {
        const shimmerNote = getBossSuperShimmerNote(theme.style, bar, inBar, chord);
        const f = shimmerNote ? NOTES[shimmerNote] : 0;
        if (f) this._rhodesVoice(f, t, sixteenth * 1.1, 0.075, 4400, inBar === 12 ? -0.32 : 0.32);
      }
    }
  }

  // =========================================================================
  // EXPRESSIVE INSTRUMENT SYNTHESIS (0 BYTES SAMPLES, STUDIO FILTERING)
  // =========================================================================

  _rhodesVoice(freq, start, dur, peak, cutoff = 2100, pan = 0) {
    if (!this._trackVoice(dur, start)) return;
    const ac = this.ctx;
    const osc = ac.createOscillator();
    const tine = ac.createOscillator();
    const tineGain = ac.createGain();
    const filt = ac.createBiquadFilter();
    const g = ac.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    osc.detune.setValueAtTime((Math.random() * 6 - 3), start);

    // Authentic Rhodes bell tine (5th harmonic metallic bell transient, relative gain — NOT double-multiplied by peak!)
    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 5, start);
    tineGain.gain.setValueAtTime(0.45, start);
    tineGain.gain.exponentialRampToValueAtTime(0.06, start + Math.min(0.07, dur * 0.3));
    tineGain.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(0.16, dur * 0.6));

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(Math.min(7200, cutoff * 2.8), start);
    filt.frequency.exponentialRampToValueAtTime(Math.max(760, cutoff * 0.85), start + Math.min(0.45, dur));

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    this._registerScheduledGain(g, start);

    osc.connect(filt);
    tine.connect(tineGain);
    tineGain.connect(filt);
    filt.connect(g);
    this._connectPanned(g, pan, this.musicNonBassHp || this.musicDry);
    g.connect(this.musicDelaySend);

    osc.start(start);
    tine.start(start);
    osc.stop(start + dur + 0.03);
    tine.stop(start + Math.min(0.13, dur + 0.02));
  }

  _pluckBassVoice(freq, start, dur, peak, cutoff = 1450) {
    if (!this._trackVoice(dur, start)) return;
    const ac = this.ctx;
    const sub = ac.createOscillator();
    const body = ac.createOscillator();
    const upper = ac.createOscillator();
    const filt = ac.createBiquadFilter();
    const g = ac.createGain();

    // Phone-readable bass: lean sub fundamental + strong 150-400 Hz harmonics (2nd & 3rd partials)
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq, start);
    body.type = 'sawtooth';
    body.frequency.setValueAtTime(freq, start);
    upper.type = 'triangle';
    upper.frequency.setValueAtTime(freq * 2, start);

    const subMix = ac.createGain();
    subMix.gain.value = 0.34;
    const bodyMix = ac.createGain();
    bodyMix.gain.value = 0.62;
    const upperMix = ac.createGain();
    upperMix.gain.value = 0.78;

    filt.type = 'lowpass';
    filt.Q.value = 2.2;
    filt.frequency.setValueAtTime(cutoff, start);
    filt.frequency.exponentialRampToValueAtTime(460, start + Math.min(0.14, dur));

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    this._registerScheduledGain(g, start);

    sub.connect(subMix);
    subMix.connect(filt);
    body.connect(bodyMix);
    bodyMix.connect(filt);
    upper.connect(upperMix);
    upperMix.connect(filt);
    filt.connect(g);
    g.connect(this.musicDry); // Bass stays dry & strictly centered!

    sub.start(start);
    body.start(start);
    upper.start(start);
    sub.stop(start + dur + 0.02);
    body.stop(start + dur + 0.02);
    upper.stop(start + dur + 0.02);
  }

  _fmBassVoice(freq, start, dur, peak, cutoff = 1950) {
    if (!this._trackVoice(dur, start)) return;
    const ac = this.ctx;
    const carrier = ac.createOscillator();
    const mod = ac.createOscillator();
    const modGain = ac.createGain();
    const upper = ac.createOscillator();
    const upperMix = ac.createGain();
    const filt = ac.createBiquadFilter();
    const g = ac.createGain();

    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(freq, start);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2, start);
    modGain.gain.setValueAtTime(freq * 1.7, start);
    modGain.gain.exponentialRampToValueAtTime(0.1, start + Math.min(0.095, dur));

    upper.type = 'triangle';
    upper.frequency.setValueAtTime(freq * 2, start);
    upperMix.gain.value = 0.65;

    filt.type = 'lowpass';
    filt.Q.value = 2.0;
    filt.frequency.setValueAtTime(cutoff, start);
    filt.frequency.exponentialRampToValueAtTime(520, start + Math.min(0.14, dur));

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak * 0.85, start + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    this._registerScheduledGain(g, start);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filt);
    upper.connect(upperMix);
    upperMix.connect(filt);
    filt.connect(g);
    g.connect(this.musicDry); // Strictly centered!

    carrier.start(start);
    mod.start(start);
    upper.start(start);
    carrier.stop(start + dur + 0.02);
    mod.stop(start + dur + 0.02);
    upper.stop(start + dur + 0.02);
  }

  _leadVoice(freq, start, dur, peak, type = 'square', cutoff = 2400, withDelay = true, pan = 0) {
    if (!this._trackVoice(dur, start)) return;
    const ac = this.ctx;
    const osc = ac.createOscillator();
    const filt = ac.createBiquadFilter();
    const g = ac.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.detune.setValueAtTime((Math.random() * 8 - 4), start);

    filt.type = 'lowpass';
    filt.Q.value = 1.3;
    filt.frequency.setValueAtTime(Math.min(5400, cutoff * 1.45), start);
    filt.frequency.exponentialRampToValueAtTime(Math.max(540, cutoff * 0.58), start + Math.min(0.11, dur));

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    this._registerScheduledGain(g, start);

    osc.connect(filt);
    filt.connect(g);
    this._connectPanned(g, pan, this.musicNonBassHp || this.musicDry);
    if (withDelay) g.connect(this.musicDelaySend);

    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  // Phone-readable percussion (click-free 3ms attack, centered kick + audible 1.9 kHz beater click!)
  _kick(start, peak) {
    if (!this._trackVoice(0.13, start)) return;
    const ac = this.ctx;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, start);
    osc.frequency.exponentialRampToValueAtTime(56, start + 0.08);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak * 0.68, start + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.095);
    this._registerScheduledGain(g, start);
    osc.connect(g);
    g.connect(this.musicDry);
    osc.start(start);
    osc.stop(start + 0.105);

    // Audible 1.9 kHz beater click (short transient body + noise snap) so kick reads on smartphone & laptop speakers
    const snap = ac.createOscillator();
    const sg = ac.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(1950, start);
    snap.frequency.exponentialRampToValueAtTime(980, start + 0.018);
    sg.gain.setValueAtTime(0.0001, start);
    sg.gain.linearRampToValueAtTime(peak * 0.32, start + 0.002);
    sg.gain.exponentialRampToValueAtTime(0.0001, start + 0.022);
    this._registerScheduledGain(sg, start);
    snap.connect(sg);
    sg.connect(this.musicDry);
    snap.start(start);
    snap.stop(start + 0.026);

    if (this.noiseBuffer) {
      const click = ac.createBufferSource();
      click.buffer = this.noiseBuffer;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2050, start);
      bp.Q.value = 0.9;
      const cg = ac.createGain();
      cg.gain.setValueAtTime(0.0001, start);
      cg.gain.linearRampToValueAtTime(peak * 0.95, start + 0.002);
      cg.gain.exponentialRampToValueAtTime(0.012, start + 0.016);
      cg.gain.exponentialRampToValueAtTime(0.0001, start + 0.032);
      this._registerScheduledGain(cg, start);
      click.connect(bp);
      bp.connect(cg);
      cg.connect(this.musicDry);
      this._startNoise(click, start, 0.035);
    }
  }

  _snare(start, peak) {
    if (!this.noiseBuffer || !this._trackVoice(0.12, start)) return;
    const ac = this.ctx;
    const dest = this.musicNonBassHp || this.musicDry;
    // Tonal body (225 -> 145 Hz)
    const body = ac.createOscillator();
    const bg = ac.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(225, start);
    body.frequency.exponentialRampToValueAtTime(145, start + 0.055);
    bg.gain.setValueAtTime(0.0001, start);
    bg.gain.linearRampToValueAtTime(peak * 0.55, start + 0.003);
    bg.gain.exponentialRampToValueAtTime(0.0001, start + 0.068);
    this._registerScheduledGain(bg, start);
    body.connect(bg);
    bg.connect(dest);
    body.start(start);
    body.stop(start + 0.075);

    // Crisp snare wires with randomized noise offset
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ac.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2500, start);
    filt.Q.value = 1.0;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.105);
    this._registerScheduledGain(g, start);
    src.connect(filt);
    filt.connect(g);
    g.connect(dest);
    this._startNoise(src, start, 0.11);
  }

  _hat(start, peak, open = false, pan = 0.26) {
    if (!this.noiseBuffer || !this._trackVoice(open ? 0.14 : 0.05, start)) return;
    const ac = this.ctx;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ac.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.setValueAtTime(7000, start);
    const g = ac.createGain();
    const dur = open ? 0.115 : 0.036;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    this._registerScheduledGain(g, start);
    src.connect(filt);
    filt.connect(g);
    this._connectPanned(g, pan, this.musicNonBassHp || this.musicDry);
    this._startNoise(src, start, dur);
  }

  _brushHat(start, peak, pan = 0.26) {
    if (!this.noiseBuffer || !this._trackVoice(0.09, start)) return;
    const ac = this.ctx;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ac.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(5800, start);
    filt.Q.value = 0.65;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.082);
    this._registerScheduledGain(g, start);
    src.connect(filt);
    filt.connect(g);
    this._connectPanned(g, pan, this.musicNonBassHp || this.musicDry);
    this._startNoise(src, start, 0.085);
  }

  _tom(start, fromHz, toHz, peak, pan = 0) {
    if (!this._trackVoice(0.16, start)) return;
    const ac = this.ctx;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(fromHz, start);
    osc.frequency.exponentialRampToValueAtTime(toHz, start + 0.12);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
    this._registerScheduledGain(g, start);
    osc.connect(g);
    this._connectPanned(g, pan, this.musicDry);
    osc.start(start);
    osc.stop(start + 0.15);
  }

  _crash(start, peak, pan = -0.24) {
    if (!this.noiseBuffer || !this._trackVoice(0.45, start)) return;
    const ac = this.ctx;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ac.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.setValueAtTime(5000, start);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
    this._registerScheduledGain(g, start);
    src.connect(filt);
    filt.connect(g);
    this._connectPanned(g, pan, this.musicNonBassHp || this.musicDry);
    this._startNoise(src, start, 0.43);
  }

  // =========================================================================
  // SFX & STINGER RECIPES
  // =========================================================================

  _sfxTone(freq, delay, dur, type, peak, slideTo = null, bus = 'sfx', vary = true) {
    const ac = this.ctx;
    if (!ac || this.audioUnavailable || this.masterMuted || !this.sfxEnabled || this.sfxVolume <= 0) return null;
    if (ac.state !== 'running') return null;
    const start = ac.currentTime + delay;
    const pitchMult = vary ? Math.pow(2, ((Math.random() * 80 - 40) / 1200)) : 1;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * pitchMult, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo * pitchMult, start + dur);
    // Calibrate relative loudness across waveforms (square/saw have more harmonic energy than sine/triangle)
    const waveScale = (type === 'square' || type === 'sawtooth') ? 1.55 : 2.15;
    const scaledPeak = Math.min(0.46, peak * waveScale);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(scaledPeak, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(bus === 'stinger' ? this.stingerBus : this.sfxBus);
    osc.start(start);
    osc.stop(start + dur + 0.02);
    return osc;
  }

  _whoosh(delay, dur, fromHz, toHz, peak = 0.16) {
    const ac = this.ctx;
    if (!ac || this.audioUnavailable || this.masterMuted || !this.sfxEnabled || this.sfxVolume <= 0 || !this.noiseBuffer) return;
    if (ac.state !== 'running') return;
    const start = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ac.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = 2.0;
    filt.frequency.setValueAtTime(fromHz, start);
    filt.frequency.exponentialRampToValueAtTime(toHz, start + dur);
    const g = ac.createGain();
    const scaledPeak = Math.min(0.45, peak * 1.8);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(scaledPeak, start + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxBus);
    this._startNoise(src, start, dur);
  }

  playClick() {
    if (this._isDocumentHidden() || this.audioUnavailable) return;
    if (!this.unlocked || !this.ctx || this.ctx.state !== 'running') return;
    if (this.masterMuted || !this.sfxEnabled || this.sfxVolume <= 0) return;
    this._sfxTone(640, 0, 0.042, 'triangle', 0.095, 920);
  }

  playCue(kind) {
    if (!kind || this._isDocumentHidden() || this.audioUnavailable) return;
    if (!this.unlocked || !this.ctx) return;
    if (this.masterMuted || !this.sfxEnabled || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') {
      if (this._recoveringFromSuspend) {
        this._pendingRecoveryCue = { kind, at: Date.now() };
      }
      return;
    }
    this._commitElapsedTransition();
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - (this._lastRecipeTime.get(kind) || 0) < (kind === 'paper' ? 180 : 30)) return;
    this._lastRecipeTime.set(kind, now);
    this.lastCueKind = kind;
    this._recentCues.push({ kind, at: now });
    if (this._recentCues.length > 32) this._recentCues.shift();

    switch (kind) {
      case 'paper':
        this._whoosh(0, .065, 3300, 930, .26);
        this._sfxTone(330, .008, .04, 'triangle', .092, 165);
        break;
      case 'deal':
        for (let i = 0; i < 3; i++) this._whoosh(i * .038, .075, 1800 + 400 * i, 650, .11);
        break;
      case 'seal':
        this._whoosh(0, .065, 1050, 340, .225);
        this._sfxTone(215, 0, .095, 'triangle', .17, 81);
        this._sfxTone(520, .045, .05, 'triangle', .075, 340);
        break;
      case 'desk_tick':
        this._sfxTone(1340, 0, .035, 'triangle', .036, 920);
        this._sfxTone(960, .28, .05, 'triangle', .029, 640);
        break;
      case 'desk_cup':
        this._sfxTone(1318, 0, .19, 'sine', .043);
        this._sfxTone(2031, .01, .11, 'sine', .017);
        this._sfxTone(196, 0, .07, 'triangle', .044, 102);
        break;
      case 'desk_night':
        this._sfxTone(659.25, 0, .32, 'sine', .025);
        this._sfxTone(987.77, .145, .35, 'sine', .016);
        break;
      case 'setup':
        this._microDuck();
        this._sfxTone(330, 0, 0.09, 'square', 0.08, 440);
        this._sfxTone(554, 0.07, 0.14, 'triangle', 0.14, 659);
        break;
      case 'glossary':
        this._duck(0.45);
        getStingerNotes('glossary').forEach((n, i) =>
          this._sfxTone(NOTES[n], i * 0.055, 0.14, 'triangle', 0.13, null, 'stinger', false));
        break;
      case 'handoff':
        this._microDuck();
        this._whoosh(0, 0.18, 900, 2600, 0.18);
        this._sfxTone(490, 0.06, 0.1, 'triangle', 0.1, 740);
        break;
      case 'prototype':
        this._microDuck();
        this._sfxTone(260, 0, 0.13, 'triangle', 0.14, 580);
        this._sfxTone(620, 0.08, 0.14, 'square', 0.07, 880);
        break;
      case 'tickets':
        this._microDuck();
        [440, 523, 587, 698].forEach((f, i) =>
          this._sfxTone(f, i * 0.045, 0.08, 'triangle', 0.12));
        break;
      case 'clear':
        this._microDuck();
        this._whoosh(0, 0.22, 2400, 320, 0.17);
        this._sfxTone(880, 0.09, 0.14, 'sine', 0.11, 520);
        [660, 494, 330].forEach((f, i) =>
          this._sfxTone(f, .15 + i * .075, .08, 'sine', .053 - i * .01, f * 1.55));
        break;
      case 'compact':
        this._microDuck();
        this._sfxTone(620, 0, 0.12, 'sawtooth', 0.07, 260);
        this._sfxTone(420, 0.09, 0.1, 'triangle', 0.12, 540);
        this._whoosh(.25, .06, 2000, 450, .14);
        this._sfxTone(185, .26, .085, 'triangle', .095, 78);
        break;
      case 'subagent':
        this._microDuck();
        this._whoosh(0, 0.14, 1400, 3200, 0.14);
        this._sfxTone(587, 0.03, 0.09, 'triangle', 0.11, 880);
        this._sfxTone(880, 0.09, 0.11, 'sine', 0.09, 1046);
        break;
      case 'comic':
        this._whoosh(0, 0.11, 600, 1800, 0.09);
        this._sfxTone(523, 0.04, 0.08, 'triangle', 0.095, 659);
        break;
      case 'shift_night':
        this._microDuck(0.24);
        this._whoosh(0, .044, 3000, 600, .14);
        this._sfxTone(440, 0, 0.1, 'sine', 0.1, 587);
        this._sfxTone(659, 0.08, 0.16, 'triangle', 0.11, 880);
        break;
      case 'overtime':
        this._duck(0.65);
        [349.23, 440, 523.25, 698.46].forEach((f, i) =>
          this._sfxTone(f, i * 0.06, 0.2, 'square', 0.09, null, 'stinger', false));
        break;
      case 'tornado':
        this._duck(0.65);
        this._whoosh(0, 0.32, 320, 2200, 0.22);
        this._sfxTone(119, .09, .74, 'sine', .067, 58);
        this._sfxTone(196, 0, 0.18, 'sawtooth', 0.12, 92, 'stinger', false);
        this._sfxTone(146, 0.14, 0.24, 'sawtooth', 0.11, 78, 'stinger', false);
        break;
      case 'onramp':
        this._microDuck();
        this._sfxTone(392, 0, 0.09, 'triangle', 0.13, 523);
        this._sfxTone(587, 0.08, 0.15, 'triangle', 0.13, 784);
        break;
      case 'cascade':
        this._duck(0.75);
        this._whoosh(0, 0.18, 700, 2400, 0.14);
        [392, 523.25, 659.25, 783.99].forEach((f, i) =>
          this._sfxTone(f, 0.05 + i * 0.105, 0.2, i === 3 ? 'square' : 'triangle', i === 3 ? 0.085 : 0.14, null, 'stinger', false));
        break;
      case 'retro': {
        this._duck(0.7);
        const offsets = [0, 0.06, 0.13, 0.19, 0.28];
        getStingerNotes('retro').forEach((n, i) =>
          this._sfxTone(NOTES[n], offsets[i] ?? i * 0.07, i === 4 ? 0.3 : 0.2, 'triangle', i === 4 ? 0.15 : 0.13, null, 'stinger', false));
        break;
      }
      case 'review_notice':
        this._microDuck(0.28, 0.7);
        this._sfxTone(392, 0, 0.085, 'triangle', 0.11, 369.99, 'sfx', false);
        this._sfxTone(293.66, 0.09, 0.14, 'sine', 0.11, null, 'sfx', false);
        break;
      case 'shortcut_risk':
        this._microDuck(0.32, 0.68);
        this._sfxTone(233.08, 0, 0.12, 'sawtooth', 0.095, 174.61, 'sfx', false);
        this._sfxTone(185, 0.08, 0.16, 'triangle', 0.105, 138.59, 'sfx', false);
        break;
      case 'bad':
        // Short radio interference / glitch without spoiling the correct boss counter
        this._microDuck(0.26, 0.72);
        this._whoosh(0, 0.16, 2600, 950, 0.24);
        this._sfxTone(220, 0.02, 0.11, 'sawtooth', 0.15, 146.83, 'sfx', false);
        this._sfxTone(311.13, 0.06, 0.10, 'square', 0.12, 220, 'sfx', false);
        break;
      case 'ship_step':
        this._microDuck(0.30, 0.74);
        [293.66, 369.99, 440, 587.33].forEach((f, i) =>
          this._sfxTone(f, i * 0.032, 0.16, 'triangle', 0.105, null, 'sfx', false));
        break;
      case 'retro_salvage':
        this._microDuck(0.26, 0.76);
        this._sfxTone(440, 0, 0.11, 'triangle', 0.105, 369.99, 'sfx', false);
        this._sfxTone(587.33, 0.075, 0.16, 'sine', 0.11, null, 'sfx', false);
        break;
      case 'run_boss_clear':
        this._duck(0.95);
        [293.66, 369.99, 440, 587.33, 739.99, 880].forEach((f, i) =>
          this._sfxTone(f, i * 0.07, 0.28, i >= 4 ? 'triangle' : 'square', i >= 4 ? 0.13 : 0.08, null, 'stinger', false));
        break;
      case 'overtime_stopped':
        // Warm short victory cadence with gentle descending exhale (ADR-0007: 5-day win already locked)
        this._duck(0.85);
        [293.66, 369.99, 440, 554.37, 440, 369.99].forEach((f, i) =>
          this._sfxTone(f, i * 0.085, i === 5 ? 0.34 : 0.2, 'triangle', i === 5 ? 0.11 : 0.12, null, 'stinger', false));
        break;
      case 'trophy':
        this._microDuck(0.35, 0.7);
        [587.33, 880, 1174.66].forEach((f, i) =>
          this._sfxTone(f, i * 0.055, 0.22, 'sine', 0.115, null, 'stinger', false));
        break;
      case 'caprice_complete':
        this._duck(0.55);
        [587.33, 739.99, 880, 1174.66].forEach((f, i) =>
          this._sfxTone(f, i * 0.055, i === 3 ? 0.26 : 0.15, 'triangle', i === 3 ? 0.14 : 0.115, null, 'stinger', false));
        this._sfxTone(1479.98, 0.19, 0.24, 'sine', 0.085, null, 'stinger', false);
        break;
      case 'mid_event_oauth':
        this._microDuck(0.34, 0.65);
        this._whoosh(0, 0.14, 2400, 620, 0.15);
        this._sfxTone(523.25, 0, 0.09, 'square', 0.085, 392, 'sfx', false);
        this._sfxTone(293.66, 0.095, 0.15, 'triangle', 0.12, 220, 'sfx', false);
        break;
      case 'mid_event_jargon':
        this._microDuck(0.34, 0.65);
        this._whoosh(0, 0.2, 800, 2600, 0.14);
        this._sfxTone(440, 0, 0.075, 'triangle', 0.11, 659.25, 'sfx', false);
        this._sfxTone(587.33, 0.065, 0.075, 'triangle', 0.105, 369.99, 'sfx', false);
        this._sfxTone(493.88, 0.13, 0.12, 'sawtooth', 0.085, 739.99, 'sfx', false);
        break;
      case 'mid_event_debt':
        this._duck(0.42, 0.55);
        this._whoosh(0, 0.18, 920, 240, 0.18);
        this._sfxTone(164.81, 0, 0.18, 'sawtooth', 0.12, 98, 'stinger', false);
        this._sfxTone(246.94, 0.07, 0.16, 'triangle', 0.11, 185, 'sfx', false);
        break;
      case 'mid_event':
        this._microDuck(0.34, 0.65);
        this._whoosh(0, 0.16, 1500, 520, 0.16);
        this._sfxTone(440, 0, 0.09, 'triangle', 0.115, 587.33, 'sfx', false);
        this._sfxTone(392, 0.095, 0.16, 'sawtooth', 0.09, 311.13, 'sfx', false);
        break;
      case 'denis_bomb':
        this._duck(0.75, 0.35);
        this._whoosh(0, 0.08, 3200, 1400, 0.14);
        this._sfxTone(150, 0.04, 0.32, 'sine', 0.22, 42, 'stinger', false);
        this._sfxTone(112, 0.045, 0.26, 'triangle', 0.18, 48, 'stinger', false);
        this._sfxTone(240, 0.05, 0.18, 'sawtooth', 0.13, 78, 'stinger', false);
        this._whoosh(0.055, 0.28, 1900, 260, 0.24);
        break;
      case 'miss':
        this._duck(0.45);
        this._sfxTone(220, 0, 0.16, 'sawtooth', 0.11, 118, 'stinger', false);
        this._sfxTone(155, 0.11, 0.22, 'sawtooth', 0.1, 88, 'stinger', false);
        this._whoosh(0, 0.16, 1200, 320, 0.12);
        break;
      case 'won':
        this._duck(1.1);
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
          this._sfxTone(f, i * 0.085, 0.28, i >= 3 ? 'triangle' : 'square', i >= 3 ? 0.15 : 0.075, null, 'stinger', false));
        break;
      case 'lost':
        this._duck(0.9);
        [330, 293.66, 246.94, 185].forEach((f, i) =>
          this._sfxTone(f, i * 0.11, 0.24, 'sawtooth', 0.14, null, 'stinger', false));
        break;
      case 'boss_round':
        this._duck(0.5);
        this._sfxTone(196, 0, 0.25, 'sawtooth', 0.14, 146, 'stinger', false);
        this._sfxTone(392, 0.14, 0.28, 'square', 0.11, 523, 'stinger', false);
        break;
      case 'boss_phase2':
        this._duck(0.85, 0.25);
        this._whoosh(0, 0.3, 240, 2800, 0.22);
        [82.41, 87.31, 123.47, 174.61].forEach((f, i) =>
          this._sfxTone(f, i * 0.08, 0.24, 'sawtooth', 0.14, null, 'stinger', false));
        break;
      case 'boss_super_ready': {
        const phase = this.currentScene === 'boss_p2' ? 2 : 1;
        this._microDuck(0.32, 0.65);
        getStingerNotes('boss_super_ready', { bossPhase: phase }).forEach((n, i) =>
          this._sfxTone(NOTES[n], i * 0.045, 0.14, 'triangle', 0.12, null, 'stinger', false));
        break;
      }
      case 'boss_guard':
        this._microDuck();
        this._sfxTone(240, 0, 0.09, 'triangle', 0.14, 180);
        this._sfxTone(480, 0.03, 0.08, 'sine', 0.1, 420);
        break;
      case 'boss_hit':
        this._microDuck(0.22);
        this._whoosh(0, 0.12, 1800, 420, 0.24);
        this._sfxTone(185, 0, 0.13, 'sawtooth', 0.22, 82, 'stinger', false);
        this._sfxTone(620, 0.03, 0.11, 'square', 0.16, 880, 'stinger', false);
        break;
      case 'boss_super': {
        const phase = this.currentScene === 'boss_p2' ? 2 : 1;
        this._duck(0.85, 0.28);
        this._whoosh(0, 0.28, 300, 3200, 0.24);
        getStingerNotes('boss_super', { bossPhase: phase }).forEach((n, i) =>
          this._sfxTone(NOTES[n], i * 0.045, 0.24, 'square', 0.12, null, 'stinger', false));
        break;
      }
      case 'boss_hurt':
        this._duck(0.45);
        this._sfxTone(170, 0, 0.18, 'sawtooth', 0.16, 72, 'stinger', false);
        this._sfxTone(125, 0.08, 0.2, 'square', 0.11, 64, 'stinger', false);
        break;
      case 'boss_ko': {
        // Hard stop fighting beat immediately & hold clean ~800ms audio-clock tail before twist music enters!
        this.cancelScheduledCues('turn');
        this._hardStopped = true;
        this._koHoldToken += 1;
        const koToken = this._koHoldToken;
        this._koHoldEndAudioTime = this.ctx.currentTime + 0.80;
        this._syncBusGains();
        this._syncSchedulerState();
        this._whoosh(0, 0.35, 2200, 180, 0.26);
        let lastKoOsc = null;
        getStingerNotes('boss_ko').forEach((n, i) => {
          lastKoOsc = this._sfxTone(NOTES[n], 0.1 + i * 0.065, 0.32, i % 2 === 0 ? 'square' : 'triangle', 0.13, null, 'stinger', false);
        });
        if (lastKoOsc) {
          lastKoOsc.onended = () => {
            if (this._koHoldToken === koToken) this._tryReleaseKoHold();
          };
        }
        if (this.mood.twistComic) {
          this._armKoHoldCheck();
        }
        break;
      }
      case 'twist_crown':
        this._duck(0.8);
        [293.66, 369.99, 440, 587.33, 739.99, 880].forEach((f, i) =>
          this._sfxTone(f, i * 0.07, 0.28, 'triangle', 0.14, null, 'stinger', false));
        break;
      case 'wait':
        this._sfxTone(360, 0, 0.07, 'sine', 0.08, 320);
        break;
      case 'good':
      default:
        this._microDuck(0.16, 0.8);
        this._sfxTone(460, 0, 0.095, 'triangle', 0.16, 680);
        this._sfxTone(680, 0.055, 0.115, 'triangle', 0.14, 820);
    }
  }

  playCapriceComplete() {
    this.playCue('caprice_complete');
  }

  playMidStageEvent(eventId = '') {
    this.playCue(midStageEventCueKind(eventId));
  }

  playDenisBomb() {
    this.playCue('denis_bomb');
  }
}

export const soundEngine = new SoundEngine();
if (typeof window !== 'undefined') {
  window.__GA_SOUND__ = soundEngine;
}
export function syncAudioFromStorage(key = null) {
  return soundEngine.syncFromStorage(key);
}
export function playCue(kind) {
  soundEngine.playCue(kind);
}
export function playCapriceComplete() {
  soundEngine.playCapriceComplete();
}
export function playMidStageEvent(eventId = '') {
  soundEngine.playMidStageEvent(eventId);
}
export function playDenisBomb() {
  soundEngine.playDenisBomb();
}
