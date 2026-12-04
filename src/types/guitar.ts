import { DifficultyLevel, InstrumentVoice } from './piano';

export type GuitarType = 'acoustic' | 'classical' | 'electric' | 'bass' | 'twelve_string';

export type GuitarDriveMode = 'clean' | 'overdrive' | 'distortion';

export type GuitarAmpModel =
  | 'twin_clean'
  | 'british_crunch'
  | 'high_gain'
  | 'acoustic_preamp'
  | 'bass_rig';

export interface GuitarTypeMeta {
  id: GuitarType;
  name: string;
  tagline: string;
  bodyFinish: string;
  stringColor: string;
}

export interface GuitarEffectsSettings {
  volume: number;       // 0..1
  muted: boolean;
  driveMode: GuitarDriveMode;
  distortion: number;   // 0..1
  overdrive: number;    // 0..1
  chorus: number;       // 0..1
  reverb: number;       // 0..1
  delay: number;        // 0..1
  phaser: number;       // 0..1
  wah: number;          // 0..1 (frequency sweep position / depth)
  autoWah: boolean;
  ampEnabled: boolean;
  ampModel: GuitarAmpModel;
  ampIntensity: number; // 0..1
}

export interface GuitarEffectPreset {
  id: string;
  name: string;
  guitarType?: GuitarType;
  effects: Partial<GuitarEffectsSettings>;
}

export interface GuitarTuning {
  id: string;
  name: string;
  description: string;
  // Ordered low string (6th) to high string (1st)
  openMidis: [number, number, number, number, number, number];
  labels: [string, string, string, string, string, string];
}

export type ChordCategory =
  | 'Major'
  | 'Minor'
  | '7th'
  | 'Maj7'
  | 'm7'
  | 'Suspended'
  | 'Power'
  | 'Add9';

export interface GuitarChordDef {
  id: string;
  name: string;
  root: string;
  category: ChordCategory;
  // 6 strings from Low E (idx 0) to High E (idx 5): -1 = mute, 0 = open, 1..15 = fret
  frets: [number, number, number, number, number, number];
  fingers: [number, number, number, number, number, number];
  baseFret?: number;
  barre?: { fret: number; fromString: number; toString: number };
}

export interface GuitarScaleDef {
  id: string;
  name: string;
  intervals: number[];
  styleHint: string;
}

export interface GuitarLesson {
  id: string;
  title: string;
  level: DifficultyLevel;
  category: 'Notes' | 'Chords' | 'Scales' | 'Progressions' | 'Technique';
  description: string;
  hintText: string;
  steps: Array<Array<{ stringIdx: number; fret: number }>>;
}

export interface GuitarProgression {
  id: string;
  name: string;
  style: string;
  bpm: number;
  chordIds: string[];
}

export interface GuitarRecordedEvent {
  id: string;
  timestampMs: number;
  stringIdx: number;
  fret: number;
  midi: number;
  velocity: number;
  guitarType: GuitarType;
}

export interface GuitarMultiTrack {
  id: string;
  name: string;
  guitarType: GuitarType;
  volume: number;
  muted: boolean;
  solo: boolean;
  armed: boolean;
  color: string;
  events: GuitarRecordedEvent[];
}

export interface GuitarStudioProject {
  id: string;
  name: string;
  bpm: number;
  bars: number;
  updatedAt: string;
  tracks: GuitarMultiTrack[];
}

export interface GuitarSavedTake {
  id: string;
  name: string;
  createdAt: string;
  durationMs: number;
  guitarType: GuitarType;
  events: GuitarRecordedEvent[];
}

export interface CombinedStudioEvent {
  id: string;
  timestampMs: number;
  instrument: 'piano' | 'guitar' | 'drums';
  kind: 'on' | 'off' | 'pluck' | 'drum';
  midi: number;
  velocity: number;
  voice?: InstrumentVoice;
  stringIdx?: number;
  fret?: number;
  guitarType?: GuitarType;
  drumPadId?: string;
}

export interface CombinedArrangement {
  id: string;
  name: string;
  createdAt: string;
  durationMs: number;
  bpm: number;
  pianoVoice: InstrumentVoice;
  guitarType: GuitarType;
  drumGenreId?: string;
  events: CombinedStudioEvent[];
}
