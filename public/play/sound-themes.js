// Declarative musical themes, chord progressions, melodic lead patterns, and pitch helpers
// for Skill Grill's procedural Web Audio synthesizer.
// Zero DOM dependencies — loads cleanly in Node and browser.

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

// =========================================================================
// DECLARATIVE 16-BAR & 8-BAR MUSICAL SCENES
// =========================================================================

// 16-bar D Dorian comic-funk workshop (A-A'-B-C = 16 bars = 256 sixteenth steps, ~33s @ 116 BPM)
export const WORKSHOP_CHORDS = [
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
    'B4', 0, 'A4', 'G4', 'F#4', 0, 'A4', 'B4',  'Eb5', 0, 'B4', 0, 0, 0, 0, 0,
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
  ['A3', 'C#4', 'E4', 'Ab4'],
  ['B3', 'Eb4', 'F#4', 'A4'],
  ['A3', 'C#4', 'E4', 'B4'],
  ['E3', 'Ab3', 'B3', 'F#4'],
  ['D3', 'F#3', 'A3', 'C#4'],
  ['E3', 'Ab3', 'B3', 'D4'],
  ['F#3', 'A3', 'C#4', 'E4'],
  ['E3', 'Ab3', 'B3', 'E4'],
];

export const TWIST_CROWN_CHORDS = [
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
