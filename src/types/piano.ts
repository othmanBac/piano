export type InstrumentVoice =
  | 'grand'
  | 'concert_grand'
  | 'upright'
  | 'electric'
  | 'rhodes'
  | 'wurlitzer'
  | 'synth'
  | 'organ'
  | 'harpsichord'
  | 'strings'
  | 'violin'
  | 'cello'
  | 'brass'
  | 'guitar'
  | 'bass'
  | 'flute'
  | 'drums'
  | 'ambient';

export interface InstrumentMeta {
  id: InstrumentVoice;
  name: string;
  category: 'Piano' | 'Keys' | 'Orchestral' | 'Band & World' | 'Texture';
  description: string;
}

export type TouchCurve = 'soft' | 'medium' | 'hard' | 'fixed';

export interface PedalState {
  damper: number;     // 0..1 (supports half-pedaling 0.5)
  soft: boolean;      // Una Corda
  sostenuto: boolean; // Holds only notes depressed when engaged
}

export type NoteLabelMode = 'notes' | 'solfege' | 'keys' | 'off';

export type KeyboardLayoutMode = 'panorama88' | 'performance37' | 'compact25' | 'mobile_fit' | 'mobile_stacked';

export type WorkspaceTab = 'studio' | 'guitar' | 'drums' | 'music' | 'daw' | 'ai' | 'songs' | 'learn' | 'tools';

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type HandPart = 'right' | 'left' | 'both';

export interface PianoKeyDef {
  midi: number;
  note: string;
  pitchClass: string;
  solfege: string;
  octave: number;
  isBlack: boolean;
  frequency: number;
}

export interface SoundEffectsSettings {
  volume: number;          // 0..1
  studioReverb: number;    // 0..1
  hallReverb: number;      // 0..1
  delay: number;           // 0..1
  chorus: number;          // 0..1
  phaser: number;          // 0..1
  flanger: number;         // 0..1
  distortion: number;      // 0..1
  filterCutoff: number;    // 300..18000 Hz
  filterResonance: number; // 0.5..10 Q
  stereoWidth: number;     // 0..1
  compThreshold: number;   // -40..0 dB
  bassDb: number;          // -12..+12 dB
  midDb: number;           // -12..+12 dB
  trebleDb: number;        // -12..+12 dB
  transpose: number;       // -12..+12 semitones
  octaveShift: number;     // -2..+2 octaves
  pitchCents: number;      // -50..+50 cents
}

export interface SoundPreset {
  id: string;
  name: string;
  voice: InstrumentVoice;
  effects: Partial<SoundEffectsSettings>;
}

export interface EffectChainPreset {
  id: string;
  name: string;
  effects: SoundEffectsSettings;
}

export interface SongNoteEvent {
  midi: number;
  time: number;
  duration: number;
  velocity: number;
  hand: 'left' | 'right';
}

export interface SongItem {
  id: string;
  title: string;
  composer: string;
  difficulty: DifficultyLevel;
  bpm: number;
  recommendedVoice: InstrumentVoice;
  durationSec: number;
  events: SongNoteEvent[];
  isCustomMidi?: boolean;
}

export interface RecordedNoteEvent {
  type: 'on' | 'off';
  midi: number;
  velocity: number;
  timestamp: number;
  voice?: InstrumentVoice;
}

export interface SavedRecording {
  id: string;
  name: string;
  createdAt: string;
  durationMs: number;
  voice: InstrumentVoice;
  favorite: boolean;
  events: RecordedNoteEvent[];
}

export interface DawNote {
  id: string;
  midi: number;
  startBeat: number;
  durationBeats: number;
  velocity: number;
}

export interface DawTrack {
  id: string;
  name: string;
  voice: InstrumentVoice;
  volume: number; // 0..1
  pan: number;    // -1..+1
  muted: boolean;
  solo: boolean;
  armed: boolean;
  color: string;
  notes: DawNote[];
}

export interface DawProject {
  id: string;
  name: string;
  bpm: number;
  timeSigNumerator: number;
  timeSigDenominator: number;
  bars: number;
  tracks: DawTrack[];
  updatedAt: string;
}

export interface LessonExercise {
  id: string;
  title: string;
  level: DifficultyLevel;
  category: 'Notes' | 'Chords' | 'Scales' | 'Technique';
  description: string;
  targetSequence: number[][];
  hintText: string;
}

export interface PracticeHistoryEntry {
  id: string;
  title: string;
  date: string;
  accuracyPct: number;
  speed: number;
  notesHit: number;
}

export interface LearnProgress {
  completedLessonIds: string[];
  totalNotesHit: number;
  bestStreak: number;
  history: PracticeHistoryEntry[];
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export type MidiCcTarget = 'damper' | 'soft' | 'sostenuto' | 'volume' | 'hallReverb' | 'filterCutoff' | 'chorus';

export interface MidiCcMapping {
  cc: number;
  target: MidiCcTarget;
}

export type ArpeggiatorPattern = 'up' | 'down' | 'updown' | 'random';

export interface AiCompositionResult {
  title: string;
  explanation: string;
  recommendedVoice: string;
  chords: string[];
  nextSuggestions: string[];
  events: Array<{
    midi: number;
    startBeat: number;
    durationBeats: number;
    velocity: number;
    hand: 'left' | 'right';
  }>;
}

export interface UserPreferences {
  theme: 'dark' | 'light';
  voice: InstrumentVoice;
  dualEnabled: boolean;
  dualVoice: InstrumentVoice;
  splitEnabled: boolean;
  splitMidi: number;
  splitLeftVoice: InstrumentVoice;
  labelMode: NoteLabelMode;
  layoutMode: KeyboardLayoutMode;
  keyZoom: number;
  touchCurve: TouchCurve;
  effects: SoundEffectsSettings;
  favorites: string[];
  favoriteVoices: InstrumentVoice[];
}
