export type DrumCategory = 'kit' | 'electronic' | 'world' | 'anime_sfx';

export type DrumPadId =
  // 1. Real Drum Kit + Double Bass Pedal
  | 'kick'
  | 'kick2'
  | 'snare'
  | 'hihat_closed'
  | 'hihat_open'
  | 'crash'
  | 'ride'
  | 'china'
  | 'splash'
  | 'tom1'
  | 'tom2'
  | 'floortom'
  // Electronic Pads
  | 'epad_808'
  | 'epad_clap'
  | 'epad_zap'
  | 'epad_cowbell'
  // 4. Moroccan & World Drums
  | 'bendir'
  | 'derbouka'
  | 'taarija'
  | 'tbel'
  | 'djembe'
  | 'conga'
  | 'bongo'
  | 'tabla'
  | 'cajon'
  | 'taiko'
  | 'epad_world'
  // 3. Anime & Special Sound Effects
  | 'sfx_anime_impact'
  | 'sfx_anime_punch'
  | 'sfx_anime_fight'
  | 'sfx_anime_sword'
  | 'sfx_anime_magic'
  | 'sfx_anime_blast'
  | 'sfx_anime_explosion'
  | 'sfx_anime_whoosh'
  | 'sfx_anime_transition'
  | 'sfx_cartoon_boing'
  | 'sfx_cartoon_punch'
  | 'sfx_funny'
  | 'sfx_cinematic_hit'
  | 'sfx_riser_drop'
  | 'sfx_glitch'
  | 'sfx_bass_drop'
  | 'sfx_scifi';

export interface DrumPadMeta {
  id: DrumPadId;
  name: string;
  shortLabel: string;
  category: DrumCategory;
  shortcut?: string;
  accentColor: string;
  description: string;
}

export type DrumFilterType = 'lowpass' | 'bandpass' | 'highpass';
export type DrumRoomHallMode = 'room' | 'hall';

export interface DrumMasterEffects {
  volume: number;        // 0..1
  muted: boolean;
  reverb: number;        // 0..1
  roomHallMode: DrumRoomHallMode;
  delay: number;         // 0..1
  echo: number;          // 0..1
  distortion: number;    // 0..1
  overdrive: number;     // 0..1
  chorus: number;        // 0..1
  flanger: number;       // 0..1
  phaser: number;        // 0..1
  compThreshold: number; // -40..0 dB
  eqLowDb: number;       // -12..+12 dB
  eqMidDb: number;       // -12..+12 dB
  eqHighDb: number;      // -12..+12 dB
  pitchShiftSemis: number; // -12..+12 semitones
  reverse: boolean;
  filterType: DrumFilterType;
  filterCutoff: number;  // 250..18000 Hz
  filterResonance: number; // 0.5..10
  lofi: number;          // 0..1 (Worklet sample-rate hold)
  bitCrusher: number;    // 0..1 (Worklet bit quantization)
  stereoWidth: number;   // 0..1 (Worklet M/S width)
}

export interface DrumPadOverrideEffects {
  volume: number;        // 0..1.4
  pan: number;           // -1..+1
  pitchSemis: number;    // -12..+12
  reverse: boolean;
  reverbSend: number;    // 0..1.5
  delaySend: number;     // 0..1.5
  distortion: number;    // 0..1
  filterCutoff: number;  // 250..18000 Hz
  lofi: number;          // 0..1
  bitCrush: number;      // 0..1
}

export interface DrumEffectPreset {
  id: string;
  name: string;
  effects: Partial<DrumMasterEffects>;
}

export type DrumGenreId =
  | 'moroccan_chaabi'
  | 'moroccan_aita'
  | 'gnawa'
  | 'rai'
  | 'reggaeton'
  | 'brazilian_funk'
  | 'phonk'
  | 'drift_phonk'
  | 'trap'
  | 'drill'
  | 'hip_hop'
  | 'rock'
  | 'metal'
  | 'jazz'
  | 'funk'
  | 'edm'
  | 'techno'
  | 'house'
  | 'afrobeat'
  | 'dnb';

export interface DrumSequencerTrack {
  padId: DrumPadId;
  label: string;
  muted: boolean;
  solo: boolean;
  volume: number; // 0..1
  // 0 = off, 1 = normal velocity (0.76), 2 = accent velocity (1.0)
  steps: number[];
}

export interface DrumGenrePreset {
  id: DrumGenreId;
  name: string;
  regionTag: string;
  bpm: number;
  swing: number; // 0..0.75
  stepCount: 16 | 32;
  description: string;
  tracks: Array<{
    padId: DrumPadId;
    label: string;
    steps: number[];
  }>;
}

export interface SavedDrumPatternProject {
  id: string;
  name: string;
  genreId: DrumGenreId;
  bpm: number;
  swing: number;
  stepCount: 16 | 32;
  updatedAt: string;
  tracks: DrumSequencerTrack[];
  masterEffects: DrumMasterEffects;
}

export interface DrumRecordedEvent {
  id: string;
  timestampMs: number;
  padId: DrumPadId;
  velocity: number;
}

export interface SavedDrumTake {
  id: string;
  name: string;
  createdAt: string;
  durationMs: number;
  bpm: number;
  events: DrumRecordedEvent[];
}
