import { PianoKeyDef, SoundPreset } from '../types/piano';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const SOLFEGE_NAMES = ['Do', 'Di', 'Re', 'Ri', 'Mi', 'Fa', 'Fi', 'Sol', 'Si', 'La', 'Li', 'Ti'] as const;
const BLACK_PITCHES = new Set([1, 3, 6, 8, 10]);

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Full-size 88-key concert piano: A0 (MIDI 21) to C8 (MIDI 108) -> 52 white keys + 36 black keys
export const ALL_88_KEYS: PianoKeyDef[] = Array.from({ length: 88 }, (_, i) => {
  const midi = 21 + i;
  const semitone = midi % 12;
  const octave = Math.floor(midi / 12) - 1;
  const pitchClass = NOTE_NAMES[semitone];
  return {
    midi,
    note: `${pitchClass}${octave}`,
    pitchClass,
    solfege: SOLFEGE_NAMES[semitone],
    octave,
    isBlack: BLACK_PITCHES.has(semitone),
    frequency: midiToFreq(midi),
  };
});

// Extended 2-tier computer keyboard mapping relative to baseMidi (C of focused octave)
// Lower tier: Z-M (octave -1 below middle) | Primary tier: A-' & W E T Y U O P
export const KEYBOARD_SHORTCUT_OFFSETS: Record<string, number> = {
  z: -12,
  x: -10,
  c: -8,
  v: -7,
  b: -5,
  n: -3,
  m: -1,
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
  o: 13,
  l: 14,
  p: 15,
  ';': 16,
  "'": 17,
};

export const OFFSET_TO_SHORTCUT: Record<number, string> = Object.fromEntries(
  Object.entries(KEYBOARD_SHORTCUT_OFFSETS).map(([k, v]) => [v, k.toUpperCase()])
);

export const SCALE_FORMULAS: Array<{ id: string; name: string; intervals: number[] }> = [
  { id: 'none', name: 'None (Free Play)', intervals: [] },
  { id: 'major', name: 'Major (Ionian)', intervals: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'minor', name: 'Natural Minor (Aeolian)', intervals: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'harmonic_minor', name: 'Harmonic Minor', intervals: [0, 2, 3, 5, 7, 8, 11] },
  { id: 'dorian', name: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10] },
  { id: 'pentatonic_major', name: 'Major Pentatonic', intervals: [0, 2, 4, 7, 9] },
  { id: 'pentatonic_minor', name: 'Minor Pentatonic', intervals: [0, 3, 5, 7, 10] },
  { id: 'blues', name: 'Blues Scale', intervals: [0, 3, 5, 6, 7, 10] },
];

export interface ProgressionTemplate {
  id: string;
  name: string;
  style: string;
  chords: Array<{ numeral: string; semitoneOffset: number; quality: 'maj' | 'min' | 'dom7' | 'maj7' | 'min7' | 'dim' }>;
}

export const CHORD_PROGRESSIONS: ProgressionTemplate[] = [
  {
    id: 'pop_anthem',
    name: 'I – V – vi – IV',
    style: 'Modern Pop & Ballad',
    chords: [
      { numeral: 'I', semitoneOffset: 0, quality: 'maj' },
      { numeral: 'V', semitoneOffset: 7, quality: 'maj' },
      { numeral: 'vi', semitoneOffset: 9, quality: 'min' },
      { numeral: 'IV', semitoneOffset: 5, quality: 'maj' },
    ],
  },
  {
    id: 'cinematic_minor',
    name: 'i – VI – III – VII',
    style: 'Cinematic Epic',
    chords: [
      { numeral: 'i', semitoneOffset: 0, quality: 'min' },
      { numeral: 'VI', semitoneOffset: 8, quality: 'maj' },
      { numeral: 'III', semitoneOffset: 3, quality: 'maj' },
      { numeral: 'VII', semitoneOffset: 10, quality: 'maj' },
    ],
  },
  {
    id: 'jazz_251',
    name: 'ii7 – V7 – Imaj7 – vi7',
    style: 'Neo-Soul & Jazz',
    chords: [
      { numeral: 'ii7', semitoneOffset: 2, quality: 'min7' },
      { numeral: 'V7', semitoneOffset: 7, quality: 'dom7' },
      { numeral: 'Imaj7', semitoneOffset: 0, quality: 'maj7' },
      { numeral: 'vi7', semitoneOffset: 9, quality: 'min7' },
    ],
  },
  {
    id: 'andalusian',
    name: 'i – VII – VI – V',
    style: 'Dramatic Classical',
    chords: [
      { numeral: 'i', semitoneOffset: 0, quality: 'min' },
      { numeral: 'VII', semitoneOffset: 10, quality: 'maj' },
      { numeral: 'VI', semitoneOffset: 8, quality: 'maj' },
      { numeral: 'V', semitoneOffset: 7, quality: 'maj' },
    ],
  },
];

export function buildChordNotes(
  rootMidi: number,
  quality: 'maj' | 'min' | 'dom7' | 'maj7' | 'min7' | 'dim'
): number[] {
  const map: Record<typeof quality, number[]> = {
    maj: [0, 4, 7],
    min: [0, 3, 7],
    dom7: [0, 4, 7, 10],
    maj7: [0, 4, 7, 11],
    min7: [0, 3, 7, 10],
    dim: [0, 3, 6],
  };
  return map[quality].map((offset) => rootMidi + offset);
}

const CHORD_PATTERNS: Array<{ intervals: number[]; suffix: string }> = [
  { intervals: [0, 4, 7], suffix: 'Major' },
  { intervals: [0, 3, 7], suffix: 'Minor' },
  { intervals: [0, 3, 6], suffix: 'Dim' },
  { intervals: [0, 4, 8], suffix: 'Aug' },
  { intervals: [0, 5, 7], suffix: 'sus4' },
  { intervals: [0, 2, 7], suffix: 'sus2' },
  { intervals: [0, 4, 7, 11], suffix: 'Maj7' },
  { intervals: [0, 4, 7, 10], suffix: '7' },
  { intervals: [0, 3, 7, 10], suffix: 'm7' },
  { intervals: [0, 3, 7, 11], suffix: 'm(Maj7)' },
  { intervals: [0, 3, 6, 9], suffix: 'dim7' },
  { intervals: [0, 4, 7, 9], suffix: '6' },
  { intervals: [0, 3, 7, 9], suffix: 'm6' },
  { intervals: [0, 2, 4, 7], suffix: 'add9' },
  { intervals: [0, 2, 3, 7], suffix: 'm(add9)' },
];

export function detectChord(midis: number[]): string {
  if (midis.length === 0) return '';
  if (midis.length === 1) {
    const k = ALL_88_KEYS.find((p) => p.midi === midis[0]);
    return k ? k.note : '';
  }

  const sorted = [...midis].sort((a, b) => a - b);
  const uniquePitches = Array.from(new Set(sorted.map((m) => m % 12)));

  if (uniquePitches.length === 2) {
    const diff = (uniquePitches[1] - uniquePitches[0] + 12) % 12;
    const bassName = NOTE_NAMES[sorted[0] % 12];
    if (diff === 7) return `${bassName}5 Power`;
    return `${NOTE_NAMES[sorted[0] % 12]} · ${NOTE_NAMES[sorted[1] % 12]}`;
  }

  for (const root of uniquePitches) {
    const normalized = uniquePitches
      .map((p) => (p - root + 12) % 12)
      .sort((a, b) => a - b);

    for (const pattern of CHORD_PATTERNS) {
      if (
        pattern.intervals.length === normalized.length &&
        pattern.intervals.every((val, idx) => val === normalized[idx])
      ) {
        const bassPitch = sorted[0] % 12;
        const rootName = NOTE_NAMES[root];
        const slash = bassPitch !== root ? `/${NOTE_NAMES[bassPitch]}` : '';
        return `${rootName} ${pattern.suffix}${slash}`;
      }
    }
  }

  return uniquePitches.map((p) => NOTE_NAMES[p]).join(' · ');
}

export const SOUND_PRESETS: SoundPreset[] = [
  {
    id: 'concert_hall',
    name: 'Concert Hall Grand',
    voice: 'concert_grand',
    effects: { studioReverb: 0.14, hallReverb: 0.44, chorus: 0.06, delay: 0.04, stereoWidth: 0.68, bassDb: 2, midDb: 0, trebleDb: 2 },
  },
  {
    id: 'intimate_studio',
    name: 'Intimate Felt Upright',
    voice: 'upright',
    effects: { studioReverb: 0.24, hallReverb: 0.08, chorus: 0.04, delay: 0.0, filterCutoff: 6800, bassDb: 3, midDb: 1, trebleDb: -3 },
  },
  {
    id: 'neo_soul_rhodes',
    name: 'Neo-Soul Rhodes',
    voice: 'rhodes',
    effects: { studioReverb: 0.22, hallReverb: 0.24, chorus: 0.34, phaser: 0.18, delay: 0.22, bassDb: 2, midDb: 1, trebleDb: 1 },
  },
  {
    id: 'cathedral_echo',
    name: 'Cathedral Pipe Organ',
    voice: 'organ',
    effects: { studioReverb: 0.2, hallReverb: 0.72, chorus: 0.16, delay: 0.14, stereoWidth: 0.76, bassDb: 4, midDb: 0, trebleDb: 1 },
  },
  {
    id: 'cinematic_pad',
    name: 'Cinematic Strings & Mist',
    voice: 'strings',
    effects: { studioReverb: 0.25, hallReverb: 0.64, chorus: 0.38, delay: 0.26, stereoWidth: 0.82, bassDb: 2, midDb: -1, trebleDb: 2 },
  },
  {
    id: 'dream_ambient',
    name: 'Midnight Ambient Shimmer',
    voice: 'ambient',
    effects: { studioReverb: 0.3, hallReverb: 0.82, chorus: 0.45, flanger: 0.16, delay: 0.42, stereoWidth: 0.88, bassDb: 1, midDb: -2, trebleDb: 3 },
  },
];
