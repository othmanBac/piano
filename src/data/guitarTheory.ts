import {
  GuitarAmpModel,
  GuitarChordDef,
  GuitarEffectPreset,
  GuitarEffectsSettings,
  GuitarLesson,
  GuitarProgression,
  GuitarScaleDef,
  GuitarTuning,
  GuitarTypeMeta,
} from '../types/guitar';

export const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToGuitarNoteName(midi: number): string {
  const name = NOTE_NAMES_SHARP[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

export function midiToPitchClass(midi: number): string {
  return NOTE_NAMES_SHARP[((midi % 12) + 12) % 12];
}

export function midiToFrequency(midi: number, cents = 0): number {
  return 440 * Math.pow(2, (midi - 69 + cents / 100) / 12);
}

export const GUITAR_TYPES: GuitarTypeMeta[] = [
  {
    id: 'acoustic',
    name: 'Acoustic Guitar',
    tagline: 'Steel-string dreadnought warmth & crisp pick transient',
    bodyFinish: 'Warm Spruce & Mahogany',
    stringColor: '#D6A656',
  },
  {
    id: 'classical',
    name: 'Classical Guitar',
    tagline: 'Nylon concert strings with round cedar resonance',
    bodyFinish: 'Spanish Cedar & Rosewood',
    stringColor: '#E5DEC9',
  },
  {
    id: 'electric',
    name: 'Electric Guitar',
    tagline: 'Magnetic pickup presence, singing sustain & pedal headroom',
    bodyFinish: 'Obsidian Sunburst',
    stringColor: '#CBD5E1',
  },
  {
    id: 'bass',
    name: 'Bass Guitar',
    tagline: 'Deep low-octave finger & slap groove foundation',
    bodyFinish: 'Midnight Ash Jazz Bass',
    stringColor: '#94A3B8',
  },
  {
    id: 'twelve_string',
    name: '12-String Guitar',
    tagline: 'Coupled octave & unison string courses with lush chime',
    bodyFinish: 'Amber Burst 12-String',
    stringColor: '#EAB308',
  },
];

export const DEFAULT_GUITAR_EFFECTS: GuitarEffectsSettings = {
  volume: 0.85,
  muted: false,
  driveMode: 'clean',
  distortion: 0,
  overdrive: 0.12,
  chorus: 0.15,
  reverb: 0.24,
  delay: 0.08,
  phaser: 0,
  wah: 0.45,
  autoWah: false,
  ampEnabled: true,
  ampModel: 'twin_clean',
  ampIntensity: 0.55,
};

export const GUITAR_AMP_MODELS: Array<{ id: GuitarAmpModel; name: string; character: string }> = [
  { id: 'twin_clean', name: 'Twin Clean 2x12', character: 'Glassy American clean headroom' },
  { id: 'british_crunch', name: 'British Plexi', character: 'Warm midrange rock crunch' },
  { id: 'high_gain', name: 'Modern 4x12 Stack', character: 'Tight high-gain metal cabinet' },
  { id: 'acoustic_preamp', name: 'Acoustic Preamp', character: 'Transparent piezo body DI' },
  { id: 'bass_rig', name: 'SVT Bass Cabinet', character: 'Deep sub & roundwound punch' },
];

export const GUITAR_EFFECT_PRESETS: GuitarEffectPreset[] = [
  {
    id: 'preset_clean_studio',
    name: 'Studio Clean',
    guitarType: 'electric',
    effects: {
      driveMode: 'clean',
      distortion: 0,
      overdrive: 0,
      chorus: 0.18,
      reverb: 0.25,
      delay: 0.1,
      phaser: 0,
      wah: 0.45,
      autoWah: false,
      ampEnabled: true,
      ampModel: 'twin_clean',
      ampIntensity: 0.55,
    },
  },
  {
    id: 'preset_acoustic_hall',
    name: 'Acoustic Hall',
    guitarType: 'acoustic',
    effects: {
      driveMode: 'clean',
      distortion: 0,
      overdrive: 0,
      chorus: 0.08,
      reverb: 0.34,
      delay: 0.06,
      phaser: 0,
      autoWah: false,
      ampEnabled: true,
      ampModel: 'acoustic_preamp',
      ampIntensity: 0.5,
    },
  },
  {
    id: 'preset_blues_overdrive',
    name: 'Blues Overdrive',
    guitarType: 'electric',
    effects: {
      driveMode: 'overdrive',
      overdrive: 0.58,
      distortion: 0.1,
      chorus: 0.08,
      reverb: 0.28,
      delay: 0.14,
      phaser: 0,
      autoWah: false,
      ampEnabled: true,
      ampModel: 'british_crunch',
      ampIntensity: 0.68,
    },
  },
  {
    id: 'preset_metal_stack',
    name: 'High-Gain Metal',
    guitarType: 'electric',
    effects: {
      driveMode: 'distortion',
      distortion: 0.82,
      overdrive: 0.42,
      chorus: 0.06,
      reverb: 0.18,
      delay: 0.12,
      phaser: 0,
      autoWah: false,
      ampEnabled: true,
      ampModel: 'high_gain',
      ampIntensity: 0.85,
    },
  },
  {
    id: 'preset_funk_wah',
    name: 'Phaser & Auto-Wah',
    guitarType: 'electric',
    effects: {
      driveMode: 'overdrive',
      overdrive: 0.24,
      distortion: 0,
      chorus: 0.22,
      reverb: 0.2,
      delay: 0.18,
      phaser: 0.65,
      wah: 0.72,
      autoWah: true,
      ampEnabled: true,
      ampModel: 'twin_clean',
      ampIntensity: 0.6,
    },
  },
  {
    id: 'preset_moroccan_flamenco',
    name: 'Andalusian Flamenco',
    guitarType: 'classical',
    effects: {
      driveMode: 'clean',
      overdrive: 0,
      distortion: 0,
      chorus: 0.06,
      reverb: 0.36,
      delay: 0.12,
      phaser: 0,
      autoWah: false,
      ampEnabled: true,
      ampModel: 'acoustic_preamp',
      ampIntensity: 0.55,
    },
  },
];

export const GUITAR_TUNINGS: GuitarTuning[] = [
  {
    id: 'standard',
    name: 'Standard (E A D G B E)',
    description: 'Universal 6-string guitar tuning',
    openMidis: [40, 45, 50, 55, 59, 64], // E2 A2 D3 G3 B3 E4
    labels: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  },
  {
    id: 'drop_d',
    name: 'Drop D (D A D G B E)',
    description: 'Rock & metal heavy low-D power chords',
    openMidis: [38, 45, 50, 55, 59, 64],
    labels: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  },
  {
    id: 'open_g',
    name: 'Open G (D G D G B D)',
    description: 'Blues & slide open major tuning',
    openMidis: [38, 43, 50, 55, 59, 62],
    labels: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'],
  },
  {
    id: 'dadgad',
    name: 'DADGAD (Celtic / Maghreb)',
    description: 'Modal folk, Moroccan & fingerstyle tuning',
    openMidis: [38, 45, 50, 55, 57, 62],
    labels: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'],
  },
  {
    id: 'half_step_down',
    name: 'Eb Standard (Eb Ab Db Gb Bb Eb)',
    description: 'Warm lower tension rock & blues tuning',
    openMidis: [39, 44, 49, 54, 58, 63],
    labels: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'],
  },
];

export const GUITAR_CHORD_LIBRARY: GuitarChordDef[] = [
  // Major
  { id: 'C', name: 'C Major', root: 'C', category: 'Major', frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  { id: 'G', name: 'G Major', root: 'G', category: 'Major', frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  { id: 'D', name: 'D Major', root: 'D', category: 'Major', frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  { id: 'A', name: 'A Major', root: 'A', category: 'Major', frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  { id: 'E', name: 'E Major', root: 'E', category: 'Major', frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  { id: 'F', name: 'F Major (Barre)', root: 'F', category: 'Major', frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  { id: 'Bb', name: 'Bb Major', root: 'Bb', category: 'Major', frets: [-1, 1, 3, 3, 3, 1], fingers: [0, 1, 2, 3, 4, 1], barre: { fret: 1, fromString: 1, toString: 5 } },

  // Minor
  { id: 'Am', name: 'A Minor', root: 'A', category: 'Minor', frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  { id: 'Em', name: 'E Minor', root: 'E', category: 'Minor', frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  { id: 'Dm', name: 'D Minor', root: 'D', category: 'Minor', frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
  { id: 'Bm', name: 'B Minor', root: 'B', category: 'Minor', frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], barre: { fret: 2, fromString: 1, toString: 5 } },
  { id: 'F#m', name: 'F# Minor', root: 'F#', category: 'Minor', frets: [2, 4, 4, 2, 2, 2], fingers: [1, 3, 4, 1, 1, 1], barre: { fret: 2, fromString: 0, toString: 5 } },
  { id: 'Cm', name: 'C Minor', root: 'C', category: 'Minor', frets: [-1, 3, 5, 5, 4, 3], fingers: [0, 1, 3, 4, 2, 1], baseFret: 3, barre: { fret: 3, fromString: 1, toString: 5 } },

  // Dominant 7th
  { id: 'E7', name: 'E7', root: 'E', category: '7th', frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
  { id: 'A7', name: 'A7', root: 'A', category: '7th', frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0] },
  { id: 'D7', name: 'D7', root: 'D', category: '7th', frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] },
  { id: 'G7', name: 'G7', root: 'G', category: '7th', frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] },
  { id: 'B7', name: 'B7', root: 'B', category: '7th', frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4] },
  { id: 'C7', name: 'C7', root: 'C', category: '7th', frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0] },

  // Maj7 & m7
  { id: 'Cmaj7', name: 'Cmaj7', root: 'C', category: 'Maj7', frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0] },
  { id: 'Fmaj7', name: 'Fmaj7', root: 'F', category: 'Maj7', frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0] },
  { id: 'Am7', name: 'Am7', root: 'A', category: 'm7', frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0] },
  { id: 'Dm7', name: 'Dm7', root: 'D', category: 'm7', frets: [-1, -1, 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1] },

  // Suspended
  { id: 'Dsus2', name: 'Dsus2', root: 'D', category: 'Suspended', frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 3, 0] },
  { id: 'Dsus4', name: 'Dsus4', root: 'D', category: 'Suspended', frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 2, 3] },
  { id: 'Asus2', name: 'Asus2', root: 'A', category: 'Suspended', frets: [-1, 0, 2, 2, 0, 0], fingers: [0, 0, 1, 2, 0, 0] },
  { id: 'Asus4', name: 'Asus4', root: 'A', category: 'Suspended', frets: [-1, 0, 2, 2, 3, 0], fingers: [0, 0, 1, 2, 3, 0] },

  // Power & Add9
  { id: 'E5', name: 'E5 (Power)', root: 'E', category: 'Power', frets: [0, 2, 2, -1, -1, -1], fingers: [0, 1, 2, 0, 0, 0] },
  { id: 'A5', name: 'A5 (Power)', root: 'A', category: 'Power', frets: [-1, 0, 2, 2, -1, -1], fingers: [0, 0, 1, 2, 0, 0] },
  { id: 'Cadd9', name: 'Cadd9', root: 'C', category: 'Add9', frets: [-1, 3, 2, 0, 3, 0], fingers: [0, 2, 1, 0, 3, 0] },
];

export const GUITAR_SCALES: GuitarScaleDef[] = [
  { id: 'none', name: 'Free Play (No Overlay)', intervals: [], styleHint: 'Play freely across the entire neck' },
  { id: 'minor_pentatonic', name: 'Minor Pentatonic', intervals: [0, 3, 5, 7, 10], styleHint: 'Rock, Blues & Pop solo box' },
  { id: 'major_pentatonic', name: 'Major Pentatonic', intervals: [0, 2, 4, 7, 9], styleHint: 'Bright acoustic & country leads' },
  { id: 'blues', name: 'Blues Scale', intervals: [0, 3, 5, 6, 7, 10], styleHint: 'b5 blue note turnaround phrasing' },
  { id: 'major', name: 'Major (Ionian)', intervals: [0, 2, 4, 5, 7, 9, 11], styleHint: 'Bright diatonic melodies & pop' },
  { id: 'minor', name: 'Natural Minor (Aeolian)', intervals: [0, 2, 3, 5, 7, 8, 10], styleHint: 'Melodic rock, metal & ballads' },
  { id: 'dorian', name: 'Dorian Mode', intervals: [0, 2, 3, 5, 7, 9, 10], styleHint: 'Soul, jazz-rock & Santana grooves' },
  { id: 'harmonic_minor', name: 'Harmonic Minor', intervals: [0, 2, 3, 5, 7, 8, 11], styleHint: 'Neo-classical & Chaabi drama' },
  { id: 'hijaz', name: 'Hijaz / Phrygian Dominant', intervals: [0, 1, 4, 5, 7, 8, 10], styleHint: 'Moroccan Chaabi, Andalusian & Flamenco' },
];

export const GUITAR_PROGRESSIONS: GuitarProgression[] = [
  { id: 'prog_pop', name: 'Modern Pop Anthem (I–V–vi–IV)', style: 'Pop / Acoustic', bpm: 96, chordIds: ['G', 'D', 'Em', 'C'] },
  { id: 'prog_blues', name: '12-Bar Blues in A', style: 'Blues Shuffle', bpm: 88, chordIds: ['A7', 'D7', 'A7', 'E7'] },
  { id: 'prog_flamenco', name: 'Andalusian / Moroccan Cadence', style: 'Flamenco / Chaabi', bpm: 108, chordIds: ['Am', 'G', 'Fmaj7', 'E'] },
  { id: 'prog_jazz', name: 'Smooth Jazz ii–V–I', style: 'Jazz', bpm: 104, chordIds: ['Dm7', 'G7', 'Cmaj7', 'Am7'] },
  { id: 'prog_rock', name: 'Classic Rock Drive', style: 'Rock', bpm: 118, chordIds: ['E5', 'A5', 'D', 'A'] },
  { id: 'prog_folk', name: 'Suspended Ballad Cycle', style: 'Acoustic Fingerstyle', bpm: 84, chordIds: ['Cadd9', 'G', 'Dsus4', 'Em'] },
];

export const GUITAR_LESSONS: GuitarLesson[] = [
  {
    id: 'gles_open_strings',
    title: '01. Open Strings E–A–D–G–B–E',
    level: 'Beginner',
    category: 'Notes',
    description: 'Pluck each open string from lowest bass (6th string E) to highest treble (1st string E).',
    hintText: 'Click or press keys 1 through 6 with open strings selected.',
    steps: [
      [{ stringIdx: 0, fret: 0 }],
      [{ stringIdx: 1, fret: 0 }],
      [{ stringIdx: 2, fret: 0 }],
      [{ stringIdx: 3, fret: 0 }],
      [{ stringIdx: 4, fret: 0 }],
      [{ stringIdx: 5, fret: 0 }],
    ],
  },
  {
    id: 'gles_em_am_switch',
    title: '02. First Chord Switch: Em to Am',
    level: 'Beginner',
    category: 'Chords',
    description: 'Master the most essential beginner chord transition by outlining Em then Am chord tones.',
    hintText: 'Follow the highlighted frets on strings 5, 4, and 2.',
    steps: [
      [{ stringIdx: 0, fret: 0 }],
      [{ stringIdx: 1, fret: 2 }],
      [{ stringIdx: 2, fret: 2 }],
      [{ stringIdx: 1, fret: 0 }],
      [{ stringIdx: 2, fret: 2 }],
      [{ stringIdx: 4, fret: 1 }],
    ],
  },
  {
    id: 'gles_a_minor_pent',
    title: '03. A Minor Pentatonic Position 1',
    level: 'Intermediate',
    category: 'Scales',
    description: 'Climb the iconic 5th-fret A Minor Pentatonic box used across rock, blues, and pop.',
    hintText: 'Play frets 5 and 8 on the low E string, then 5 and 7 on A and D.',
    steps: [
      [{ stringIdx: 0, fret: 5 }],
      [{ stringIdx: 0, fret: 8 }],
      [{ stringIdx: 1, fret: 5 }],
      [{ stringIdx: 1, fret: 7 }],
      [{ stringIdx: 2, fret: 5 }],
      [{ stringIdx: 2, fret: 7 }],
    ],
  },
  {
    id: 'gles_andalusian',
    title: '04. Flamenco & Hijaz Phrygian Run',
    level: 'Intermediate',
    category: 'Progressions',
    description: 'Play an expressive Spanish & Maghreb E Phrygian Dominant phrase up the 1st and 2nd strings.',
    hintText: 'Trace frets 0-1-4-5 on the top E string.',
    steps: [
      [{ stringIdx: 5, fret: 0 }],
      [{ stringIdx: 5, fret: 1 }],
      [{ stringIdx: 5, fret: 4 }],
      [{ stringIdx: 5, fret: 5 }],
      [{ stringIdx: 5, fret: 4 }],
      [{ stringIdx: 5, fret: 1 }],
      [{ stringIdx: 5, fret: 0 }],
    ],
  },
  {
    id: 'gles_jazz_arpeggio',
    title: '05. Jazz Dm7–G7–Cmaj7 Voice Leading',
    level: 'Advanced',
    category: 'Chords',
    description: 'Outline smooth 7th-chord guide tones across the middle strings.',
    hintText: 'Pluck the highlighted 3rd and 7th guide tones on strings 4, 3, and 2.',
    steps: [
      [{ stringIdx: 2, fret: 0 }],
      [{ stringIdx: 3, fret: 2 }],
      [{ stringIdx: 4, fret: 1 }],
      [{ stringIdx: 0, fret: 3 }],
      [{ stringIdx: 5, fret: 1 }],
      [{ stringIdx: 1, fret: 3 }],
      [{ stringIdx: 2, fret: 2 }],
      [{ stringIdx: 4, fret: 0 }],
    ],
  },
];
