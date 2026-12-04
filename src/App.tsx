import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Circle,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  Square,
  Sun,
} from 'lucide-react';
import { drumsEngine } from './audio/drumsEngine';
import { guitarEngine } from './audio/guitarEngine';
import { noteStore } from './audio/noteStore';
import {
  applyTouchCurve,
  DEFAULT_EFFECTS,
  INSTRUMENT_CATALOG,
  pianoEngine,
} from './audio/pianoEngine';
import { DawStudioPanel } from './components/DawStudioPanel';
import { GuitarZonePanel } from './components/GuitarZonePanel';
import { LearnModePanel } from './components/LearnModePanel';
import { MusicAiPanel } from './components/MusicAiPanel';
import { MusicHubPanel } from './components/MusicHubPanel';
import { PianoKeyboard } from './components/PianoKeyboard';
import { RealDrumsZonePanel } from './components/RealDrumsZonePanel';
import { SongLibraryPanel } from './components/SongLibraryPanel';
import { StageAndFallingNotes } from './components/StageAndFallingNotes';
import { StudioPanel } from './components/StudioPanel';
import { ToolsPanel } from './components/ToolsPanel';
import { DEFAULT_DRUM_MASTER_EFFECTS, DRUM_GENRE_PRESETS } from './data/drumsData';
import { DEFAULT_GUITAR_EFFECTS } from './data/guitarTheory';
import {
  ALL_88_KEYS,
  KEYBOARD_SHORTCUT_OFFSETS,
  SCALE_FORMULAS,
} from './data/musicTheory';
import { BUILTIN_SONGS } from './data/songs';
import {
  DrumGenreId,
  DrumMasterEffects,
  DrumPadId,
  DrumSequencerTrack,
} from './types/drums';
import {
  CombinedArrangement,
  CombinedStudioEvent,
  GuitarEffectsSettings,
  GuitarType,
} from './types/guitar';
import {
  AiCompositionResult,
  ArpeggiatorPattern,
  DawNote,
  DawProject,
  EffectChainPreset,
  HandPart,
  InstrumentVoice,
  KeyboardLayoutMode,
  LearnProgress,
  LessonExercise,
  MidiCcMapping,
  MidiCcTarget,
  MidiDeviceInfo,
  NoteLabelMode,
  PedalState,
  RecordedNoteEvent,
  SavedRecording,
  SongItem,
  SoundEffectsSettings,
  SoundPreset,
  TouchCurve,
  UserPreferences,
  WorkspaceTab,
} from './types/piano';
import { exportCombinedPianoGuitarToWavBlob } from './utils/guitarWavExporter';
import {
  exportDawProjectToMidiBlob,
  exportRecordingToMidiBlob,
  exportSongToMidiBlob,
  parseMidiArrayBufferToSong,
} from './utils/midiFile';
import { midiService } from './utils/midiService';
import {
  exportBufferToCompressedAudio,
  exportDawProjectToWavBlob,
  exportRecordingToWavBlob,
  getSupportedCompressedAudioMime,
  renderDawProjectAudioBuffer,
} from './utils/wavExporter';

const PREFS_KEY = 'nocturne_grand_prefs_v2';
const GUITAR_PREFS_KEY = 'nocturne_guitar_prefs_v1';
const DRUM_PREFS_KEY = 'nocturne_drums_prefs_v1';
const COMBINED_ARR_KEY = 'nocturne_combined_arrangements_v1';
const RECORDINGS_KEY = 'nocturne_grand_recordings_v2';
const LEARN_PROGRESS_KEY = 'nocturne_grand_learn_v2';
const CUSTOM_SONGS_KEY = 'nocturne_grand_custom_songs_v2';
const FX_PRESETS_KEY = 'nocturne_fx_presets_v1';
const MIDI_CC_KEY = 'nocturne_midi_cc_v1';
const DAW_PROJECTS_KEY = 'nocturne_daw_projects_v1';

function getDefaultLayoutForWidth(w: number): KeyboardLayoutMode {
  if (w < 640) return 'mobile_fit';
  if (w < 1024) return 'compact25';
  return 'performance37';
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createDefaultDawProject(seedDemo = true): DawProject {
  const demoPianoNotes: DawNote[] = seedDemo
    ? [
        { id: 'dp1', midi: 60, startBeat: 0, durationBeats: 1, velocity: 0.78 },
        { id: 'dp2', midi: 64, startBeat: 0, durationBeats: 1, velocity: 0.72 },
        { id: 'dp3', midi: 67, startBeat: 1, durationBeats: 1, velocity: 0.75 },
        { id: 'dp4', midi: 72, startBeat: 2, durationBeats: 2, velocity: 0.84 },
        { id: 'dp5', midi: 57, startBeat: 4, durationBeats: 1, velocity: 0.76 },
        { id: 'dp6', midi: 60, startBeat: 4, durationBeats: 1, velocity: 0.72 },
        { id: 'dp7', midi: 64, startBeat: 5, durationBeats: 1, velocity: 0.76 },
        { id: 'dp8', midi: 69, startBeat: 6, durationBeats: 2, velocity: 0.82 },
        { id: 'dp9', midi: 53, startBeat: 8, durationBeats: 1, velocity: 0.76 },
        { id: 'dp10', midi: 60, startBeat: 9, durationBeats: 1, velocity: 0.74 },
        { id: 'dp11', midi: 65, startBeat: 10, durationBeats: 2, velocity: 0.82 },
        { id: 'dp12', midi: 55, startBeat: 12, durationBeats: 1, velocity: 0.78 },
        { id: 'dp13', midi: 62, startBeat: 13, durationBeats: 1, velocity: 0.76 },
        { id: 'dp14', midi: 67, startBeat: 14, durationBeats: 2, velocity: 0.84 },
      ]
    : [];

  const demoBassNotes: DawNote[] = seedDemo
    ? [
        { id: 'db1', midi: 36, startBeat: 0, durationBeats: 2, velocity: 0.84 },
        { id: 'db2', midi: 45, startBeat: 4, durationBeats: 2, velocity: 0.82 },
        { id: 'db3', midi: 41, startBeat: 8, durationBeats: 2, velocity: 0.82 },
        { id: 'db4', midi: 43, startBeat: 12, durationBeats: 2, velocity: 0.84 },
      ]
    : [];

  return {
    id: `proj_${Date.now()}`,
    name: seedDemo ? 'Nocturne Session 01' : 'Untitled Studio Project',
    bpm: 100,
    timeSigNumerator: 4,
    timeSigDenominator: 4,
    bars: 4,
    updatedAt: new Date().toISOString(),
    tracks: [
      {
        id: 'tr_piano',
        name: 'Grand Piano',
        voice: 'grand',
        volume: 0.88,
        pan: 0,
        muted: false,
        solo: false,
        armed: true,
        color: '#E5A93C',
        notes: demoPianoNotes,
      },
      {
        id: 'tr_bass',
        name: 'Studio Bass',
        voice: 'bass',
        volume: 0.8,
        pan: -0.1,
        muted: false,
        solo: false,
        armed: false,
        color: '#4A89E8',
        notes: demoBassNotes,
      },
      {
        id: 'tr_strings',
        name: 'Strings',
        voice: 'strings',
        volume: 0.7,
        pan: 0.15,
        muted: false,
        solo: false,
        armed: false,
        color: '#52B788',
        notes: [],
      },
      {
        id: 'tr_drums',
        name: 'Drums',
        voice: 'drums',
        volume: 0.85,
        pan: 0,
        muted: false,
        solo: false,
        armed: false,
        color: '#D96B84',
        notes: [],
      },
    ],
  };
}

function resolveAiVoice(rawVoice: string, fallback: InstrumentVoice): InstrumentVoice {
  const match = INSTRUMENT_CATALOG.find((item) => item.id === rawVoice);
  return match ? match.id : fallback;
}

export default function App() {
  const initialPrefs = useMemo<UserPreferences>(() => {
    const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const saved = loadJson<Partial<UserPreferences>>(PREFS_KEY, {});
    return {
      theme: saved.theme ?? 'dark',
      voice: saved.voice ?? 'grand',
      dualEnabled: saved.dualEnabled ?? false,
      dualVoice: saved.dualVoice ?? 'strings',
      splitEnabled: saved.splitEnabled ?? false,
      splitMidi: saved.splitMidi ?? 60,
      splitLeftVoice: saved.splitLeftVoice ?? 'bass',
      labelMode: saved.labelMode ?? 'notes',
      layoutMode: saved.layoutMode ?? getDefaultLayoutForWidth(width),
      keyZoom: saved.keyZoom ?? 1.2,
      touchCurve: saved.touchCurve ?? 'medium',
      effects: { ...DEFAULT_EFFECTS, ...(saved.effects ?? {}) },
      favorites: saved.favorites ?? [],
      favoriteVoices: saved.favoriteVoices ?? ['grand', 'rhodes'],
    };
  }, []);

  // Core Workspace & Preferences
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [theme, setTheme] = useState<'dark' | 'light'>(initialPrefs.theme);
  const [voice, setVoice] = useState<InstrumentVoice>(initialPrefs.voice);
  const [favoriteVoices, setFavoriteVoices] = useState<InstrumentVoice[]>(initialPrefs.favoriteVoices);
  const [dualEnabled, setDualEnabled] = useState(initialPrefs.dualEnabled);
  const [dualVoice, setDualVoice] = useState<InstrumentVoice>(initialPrefs.dualVoice);
  const [splitEnabled, setSplitEnabled] = useState(initialPrefs.splitEnabled);
  const [splitMidi, setSplitMidi] = useState(initialPrefs.splitMidi);
  const [splitLeftVoice, setSplitLeftVoice] = useState<InstrumentVoice>(initialPrefs.splitLeftVoice);
  const [labelMode, setLabelMode] = useState<NoteLabelMode>(initialPrefs.labelMode);
  const [layoutMode, setLayoutMode] = useState<KeyboardLayoutMode>(initialPrefs.layoutMode);
  const [keyZoom, setKeyZoom] = useState(initialPrefs.keyZoom);
  const [touchCurve, setTouchCurve] = useState<TouchCurve>(initialPrefs.touchCurve);
  const [effects, setEffects] = useState<SoundEffectsSettings>(initialPrefs.effects);
  const [favorites, setFavorites] = useState<string[]>(initialPrefs.favorites);
  const [baseOctave, setBaseOctave] = useState(3);
  const [pedals, setPedals] = useState<PedalState>({ damper: 0, soft: false, sostenuto: false });
  const [sampleStatus, setSampleStatus] = useState<'loading' | 'loaded' | 'synth'>('loading');
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [customEffectPresets, setCustomEffectPresets] = useState<EffectChainPreset[]>(() =>
    loadJson<EffectChainPreset[]>(FX_PRESETS_KEY, [])
  );

  // Channel 3: Real Drums Zone & Lookahead Beat Sequencer State
  const initialDrumPrefs = useMemo(() => {
    return loadJson<{
      effects?: Partial<DrumMasterEffects>;
      genreId?: DrumGenreId;
    }>(DRUM_PREFS_KEY, {});
  }, []);
  const initialDrumGenre = useMemo(() => {
    const id = initialDrumPrefs.genreId ?? 'moroccan_chaabi';
    return DRUM_GENRE_PRESETS.find((g) => g.id === id) ?? DRUM_GENRE_PRESETS[0];
  }, [initialDrumPrefs.genreId]);
  const [drumEffects, setDrumEffects] = useState<DrumMasterEffects>({
    ...DEFAULT_DRUM_MASTER_EFFECTS,
    ...(initialDrumPrefs.effects ?? {}),
  });
  const [drumGenreId, setDrumGenreId] = useState<DrumGenreId>(initialDrumGenre.id);
  const [drumTracks, setDrumTracks] = useState<DrumSequencerTrack[]>(() =>
    initialDrumGenre.tracks.map((tr) => ({
      padId: tr.padId,
      label: tr.label,
      muted: false,
      solo: false,
      volume: 0.92,
      steps: [...tr.steps],
    }))
  );
  const [drumStepCount, setDrumStepCount] = useState<16 | 32>(initialDrumGenre.stepCount);
  const [drumBpm, setDrumBpm] = useState<number>(initialDrumGenre.bpm);
  const [drumSwing, setDrumSwing] = useState<number>(initialDrumGenre.swing);
  const [isDrumBeatPlaying, setIsDrumBeatPlaying] = useState(false);
  const [drumCurrentStep, setDrumCurrentStep] = useState(0);

  const drumTracksRef = useRef(drumTracks);
  drumTracksRef.current = drumTracks;
  const drumBpmRef = useRef(drumBpm);
  drumBpmRef.current = drumBpm;
  const drumSwingRef = useRef(drumSwing);
  drumSwingRef.current = drumSwing;
  const drumStepCountRef = useRef(drumStepCount);
  drumStepCountRef.current = drumStepCount;

  // Channel 2: Guitar Zone & Combined Piano + Guitar + Drums Studio State
  const initialGuitarPrefs = useMemo(() => {
    return loadJson<{
      guitarType?: GuitarType;
      tuningId?: string;
      effects?: Partial<GuitarEffectsSettings>;
    }>(GUITAR_PREFS_KEY, {});
  }, []);
  const [guitarType, setGuitarType] = useState<GuitarType>(initialGuitarPrefs.guitarType ?? 'acoustic');
  const [guitarTuningId, setGuitarTuningId] = useState<string>(initialGuitarPrefs.tuningId ?? 'standard');
  const [guitarEffects, setGuitarEffects] = useState<GuitarEffectsSettings>({
    ...DEFAULT_GUITAR_EFFECTS,
    ...(initialGuitarPrefs.effects ?? {}),
  });

  // Combined Piano + Guitar Session Recorder
  const [isCombinedRec, setIsCombinedRec] = useState(false);
  const [isCombinedPlaying, setIsCombinedPlaying] = useState(false);
  const [playingCombinedId, setPlayingCombinedId] = useState<string | null>(null);
  const [combinedCount, setCombinedCount] = useState(0);
  const [exportingCombinedWav, setExportingCombinedWav] = useState(false);
  const [savedArrangements, setSavedArrangements] = useState<CombinedArrangement[]>(() =>
    loadJson<CombinedArrangement[]>(COMBINED_ARR_KEY, [])
  );
  const combinedEventsRef = useRef<CombinedStudioEvent[]>([]);
  const combinedRecStartRef = useRef<number>(0);
  const isCombinedRecRef = useRef(isCombinedRec);
  isCombinedRecRef.current = isCombinedRec;

  // Ref-backed AI harmonic context (synced only when on AI tab to avoid React churn)
  const [recentPlayedNotes, setRecentPlayedNotes] = useState<number[]>([]);
  const recentPlayedRef = useRef<number[]>([]);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  // Scale Spotlight & Arpeggiator
  const [scaleRootIdx, setScaleRootIdx] = useState(0);
  const [scaleFormulaId, setScaleFormulaId] = useState('none');
  const [arpEnabled, setArpEnabled] = useState(false);
  const [arpPattern, setArpPattern] = useState<ArpeggiatorPattern>('up');
  const [arpOctaves, setArpOctaves] = useState(1);
  const arpHeldNotesRef = useRef<Set<number>>(new Set());
  const arpStepRef = useRef<number>(0);
  const arpDirRef = useRef<1 | -1>(1);
  const arpActiveNoteRef = useRef<number | null>(null);

  // Metronome
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [bpm, setBpm] = useState(96);
  const [metronomeBeat, setMetronomeBeat] = useState(0);

  // Recording Studio (uses mutable ref buffer during capture so long sessions have O(1) push cost and 0 re-renders)
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [hasUnsavedTake, setHasUnsavedTake] = useState(false);
  const [isPlayingTake, setIsPlayingTake] = useState(false);
  const [savedRecordings, setSavedRecordings] = useState<SavedRecording[]>(() =>
    loadJson<SavedRecording[]>(RECORDINGS_KEY, [])
  );
  const [playingSavedId, setPlayingSavedId] = useState<string | null>(null);
  const [exportingWav, setExportingWav] = useState(false);

  const recordedEventsRef = useRef<RecordedNoteEvent[]>([]);
  const recStartRef = useRef<number>(0);
  const recAccumMsRef = useRef<number>(0);
  const playbackTimersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  // DAW Multi-Track Workstation
  const [savedDawProjects, setSavedDawProjects] = useState<DawProject[]>(() =>
    loadJson<DawProject[]>(DAW_PROJECTS_KEY, [])
  );
  const [dawProject, setDawProject] = useState<DawProject>(() => createDefaultDawProject(true));
  const [selectedTrackId, setSelectedTrackId] = useState<string>('tr_piano');
  const [isDawPlaying, setIsDawPlaying] = useState(false);
  const [isDawLoopRecording, setIsDawLoopRecording] = useState(false);
  const [exportingDawAudio, setExportingDawAudio] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const dawProjectRef = useRef(dawProject);
  dawProjectRef.current = dawProject;
  const isDawPlayingRef = useRef(isDawPlaying);
  isDawPlayingRef.current = isDawPlaying;
  const isDawLoopRecRef = useRef(isDawLoopRecording);
  isDawLoopRecRef.current = isDawLoopRecording;
  const undoStackRef = useRef<DawProject[]>([]);
  const redoStackRef = useRef<DawProject[]>([]);
  const dawActiveTriggersRef = useRef<Map<string, { midi: number; voice: InstrumentVoice; prefix: string }>>(
    new Map()
  );
  const dawLoopCapRef = useRef<Map<number, { startBeat: number; velocity: number }>>(new Map());
  const compressedFormat = useMemo(() => getSupportedCompressedAudioMime(), []);

  // Song Library & Falling Notes Sequencer
  const [customSongs, setCustomSongs] = useState<SongItem[]>(() =>
    loadJson<SongItem[]>(CUSTOM_SONGS_KEY, [])
  );
  const allSongs = useMemo(() => [...customSongs, ...BUILTIN_SONGS], [customSongs]);
  const [activeSong, setActiveSong] = useState<SongItem | null>(null);
  const [isSongPlaying, setIsSongPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopStartPct, setLoopStartPct] = useState(0);
  const [loopEndPct, setLoopEndPct] = useState(100);
  const [fallingNotesEnabled, setFallingNotesEnabled] = useState(true);
  const [practiceHand, setPracticeHand] = useState<HandPart>('both');

  const songTriggeredRef = useRef<Set<number>>(new Set());
  const songReleasedRef = useRef<Set<number>>(new Set());

  // Learn Mode
  const [learnProgress, setLearnProgress] = useState<LearnProgress>(() => {
    const saved = loadJson<Partial<LearnProgress>>(LEARN_PROGRESS_KEY, {});
    return {
      completedLessonIds: saved.completedLessonIds ?? [],
      totalNotesHit: saved.totalNotesHit ?? 0,
      bestStreak: saved.bestStreak ?? 0,
      history: saved.history ?? [],
    };
  });
  const [activeLesson, setActiveLesson] = useState<LessonExercise | null>(null);
  const [lessonStep, setLessonStep] = useState(0);
  const [quizTargetMidi, setQuizTargetMidi] = useState<number | null>(null);
  const [quizStreak, setQuizStreak] = useState(0);
  const [sessionAccuracyPct, setSessionAccuracyPct] = useState(100);
  const learnStatsRef = useRef({ attempts: 0, hits: 0 });
  const activeLessonRef = useRef(activeLesson);
  activeLessonRef.current = activeLesson;
  const lessonStepRef = useRef(lessonStep);
  lessonStepRef.current = lessonStep;
  const quizTargetMidiRef = useRef(quizTargetMidi);
  quizTargetMidiRef.current = quizTargetMidi;

  // MIDI Hardware & CC Mapping
  const [midiInputs, setMidiInputs] = useState<MidiDeviceInfo[]>([]);
  const [midiOutputs, setMidiOutputs] = useState<MidiDeviceInfo[]>([]);
  const [selectedMidiInput, setSelectedMidiInput] = useState('all');
  const [selectedMidiOutput, setSelectedMidiOutput] = useState('none');
  const [ccMappings, setCcMappings] = useState<MidiCcMapping[]>(() =>
    loadJson<MidiCcMapping[]>(MIDI_CC_KEY, [
      { cc: 7, target: 'volume' },
      { cc: 91, target: 'hallReverb' },
      { cc: 74, target: 'filterCutoff' },
    ])
  );
  const [learningCcTarget, setLearningCcTarget] = useState<MidiCcTarget | null>(null);
  const ccMappingsRef = useRef(ccMappings);
  ccMappingsRef.current = ccMappings;
  const learningCcRef = useRef(learningCcTarget);
  learningCcRef.current = learningCcTarget;

  const [midiStatus, setMidiStatus] = useState(
    midiService.isSupported()
      ? 'Ready to connect external MIDI keyboard'
      : 'Web MIDI unavailable in this browser (use Chrome/Edge for hardware MIDI)'
  );

  // Refs for fresh state inside callbacks
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const dualEnabledRef = useRef(dualEnabled);
  dualEnabledRef.current = dualEnabled;
  const dualVoiceRef = useRef(dualVoice);
  dualVoiceRef.current = dualVoice;
  const splitEnabledRef = useRef(splitEnabled);
  splitEnabledRef.current = splitEnabled;
  const splitMidiRef = useRef(splitMidi);
  splitMidiRef.current = splitMidi;
  const splitLeftVoiceRef = useRef(splitLeftVoice);
  splitLeftVoiceRef.current = splitLeftVoice;
  const touchCurveRef = useRef(touchCurve);
  touchCurveRef.current = touchCurve;
  const isRecRef = useRef(isRecording);
  isRecRef.current = isRecording;
  const isRecPausedRef = useRef(isRecordingPaused);
  isRecPausedRef.current = isRecordingPaused;
  const arpEnabledRef = useRef(arpEnabled);
  arpEnabledRef.current = arpEnabled;

  const heldQwertyRef = useRef<Map<string, number>>(new Map());

  const showToast = useCallback((msg: string) => {
    setNoticeText(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setNoticeText((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  // Theme class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [theme]);

  // Persist Preferences
  useEffect(() => {
    const prefs: UserPreferences = {
      theme,
      voice,
      dualEnabled,
      dualVoice,
      splitEnabled,
      splitMidi,
      splitLeftVoice,
      labelMode,
      layoutMode,
      keyZoom,
      touchCurve,
      effects,
      favorites,
      favoriteVoices,
    };
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [
    theme,
    voice,
    dualEnabled,
    dualVoice,
    splitEnabled,
    splitMidi,
    splitLeftVoice,
    labelMode,
    layoutMode,
    keyZoom,
    touchCurve,
    effects,
    favorites,
    favoriteVoices,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(RECORDINGS_KEY, JSON.stringify(savedRecordings));
    } catch {
      // ignore
    }
  }, [savedRecordings]);

  useEffect(() => {
    try {
      localStorage.setItem(LEARN_PROGRESS_KEY, JSON.stringify(learnProgress));
    } catch {
      // ignore
    }
  }, [learnProgress]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_SONGS_KEY, JSON.stringify(customSongs));
    } catch {
      // ignore
    }
  }, [customSongs]);

  useEffect(() => {
    try {
      localStorage.setItem(FX_PRESETS_KEY, JSON.stringify(customEffectPresets));
    } catch {
      // ignore
    }
  }, [customEffectPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(MIDI_CC_KEY, JSON.stringify(ccMappings));
    } catch {
      // ignore
    }
  }, [ccMappings]);

  useEffect(() => {
    try {
      localStorage.setItem(DAW_PROJECTS_KEY, JSON.stringify(savedDawProjects));
    } catch {
      // ignore
    }
  }, [savedDawProjects]);

  useEffect(() => {
    try {
      localStorage.setItem(
        GUITAR_PREFS_KEY,
        JSON.stringify({
          guitarType,
          tuningId: guitarTuningId,
          effects: guitarEffects,
        })
      );
    } catch {
      // ignore
    }
  }, [guitarType, guitarTuningId, guitarEffects]);

  useEffect(() => {
    try {
      localStorage.setItem(COMBINED_ARR_KEY, JSON.stringify(savedArrangements));
    } catch {
      // ignore
    }
  }, [savedArrangements]);

  useEffect(() => {
    try {
      localStorage.setItem(
        DRUM_PREFS_KEY,
        JSON.stringify({ effects: drumEffects, genreId: drumGenreId })
      );
    } catch {
      // ignore
    }
  }, [drumEffects, drumGenreId]);

  // Audio DSP, Pedals & Sample Status
  useEffect(() => {
    pianoEngine.updateEffects(effects);
  }, [effects]);

  useEffect(() => {
    guitarEngine.updateEffects(guitarEffects);
  }, [guitarEffects]);

  useEffect(() => {
    drumsEngine.updateMasterEffects(drumEffects);
  }, [drumEffects]);

  useEffect(() => {
    pianoEngine.setPedals(pedals);
    noteStore.setPedals(pedals);
  }, [pedals]);

  useEffect(() => {
    return pianoEngine.onSampleStatusChange(setSampleStatus);
  }, []);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Visible keys window across 88 keys
  const { visibleKeys, minOctave, maxOctave } = useMemo(() => {
    if (layoutMode === 'panorama88') {
      return { visibleKeys: ALL_88_KEYS, minOctave: 0, maxOctave: 7 };
    }
    const count =
      layoutMode === 'performance37'
        ? 37
        : layoutMode === 'compact25' || layoutMode === 'mobile_stacked'
        ? 25
        : 13;

    const maxOct =
      layoutMode === 'performance37'
        ? 5
        : layoutMode === 'compact25' || layoutMode === 'mobile_stacked'
        ? 6
        : 7;
    const safeOct = Math.max(1, Math.min(maxOct, baseOctave));
    const startMidi = (safeOct + 1) * 12;
    const idx = Math.max(0, ALL_88_KEYS.findIndex((k) => k.midi === startMidi));
    return {
      visibleKeys: ALL_88_KEYS.slice(idx, idx + count),
      minOctave: 1,
      maxOctave: maxOct,
    };
  }, [layoutMode, baseOctave]);

  const baseMidi = visibleKeys[0]?.midi ?? 48;

  const scalePitchClasses = useMemo(() => {
    const formula = SCALE_FORMULAS.find((f) => f.id === scaleFormulaId);
    if (!formula || formula.intervals.length === 0) return new Set<number>();
    return new Set(formula.intervals.map((iv) => (scaleRootIdx + iv) % 12));
  }, [scaleRootIdx, scaleFormulaId]);

  // Update guided keys in noteStore cleanly on lesson changes (or stop)
  useEffect(() => {
    if (activeLesson && lessonStep < activeLesson.targetSequence.length) {
      noteStore.setGuidedNotes(new Set(activeLesson.targetSequence[lessonStep]));
    } else if (!isSongPlaying) {
      noteStore.setGuidedNotes(new Set());
    }
  }, [activeLesson, lessonStep, isSongPlaying]);

  // Core sound engine dispatch
  const playEngineNoteOn = useCallback((midi: number, velocity: number) => {
    const mainVoice =
      splitEnabledRef.current && midi < splitMidiRef.current
        ? splitLeftVoiceRef.current
        : voiceRef.current;

    pianoEngine.noteOn(midi, velocity, mainVoice, 'main');
    if (dualEnabledRef.current && !splitEnabledRef.current) {
      pianoEngine.noteOn(midi, velocity * 0.72, dualVoiceRef.current, 'dual');
    }
    midiService.sendNoteOn(midi, velocity);
  }, []);

  const playEngineNoteOff = useCallback((midi: number) => {
    const mainVoice =
      splitEnabledRef.current && midi < splitMidiRef.current
        ? splitLeftVoiceRef.current
        : voiceRef.current;

    pianoEngine.noteOff(midi, mainVoice, 'main');
    pianoEngine.noteOff(midi, dualVoiceRef.current, 'dual');
    midiService.sendNoteOff(midi);
  }, []);

  // DAW Project updater with Undo/Redo
  const updateDawProject = useCallback((next: DawProject, pushUndo = false) => {
    if (pushUndo) {
      undoStackRef.current = [...undoStackRef.current.slice(-29), dawProjectRef.current];
      redoStackRef.current = [];
      setCanUndo(true);
      setCanRedo(false);
    }
    setDawProject({ ...next, updatedAt: new Date().toISOString() });
  }, []);

  const handleDawUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current = [...redoStackRef.current, dawProjectRef.current];
    setDawProject(prev);
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(true);
  }, []);

  const handleDawRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current = [...undoStackRef.current, dawProjectRef.current];
    setDawProject(next);
    setCanUndo(true);
    setCanRedo(redoStackRef.current.length > 0);
  }, []);

  const commitDawLoopNote = useCallback(
    (midi: number, startBeat: number, rawEndBeat: number, velocity: number) => {
      const proj = dawProjectRef.current;
      const totalBeats = proj.bars * proj.timeSigNumerator;
      const qStart = Math.round(startBeat * 4) / 4;
      const clampedStart = ((qStart % totalBeats) + totalBeats) % totalBeats;
      const dur = Math.max(0.25, Math.round(Math.max(0.25, rawEndBeat - startBeat) * 4) / 4);

      const hasArmed = proj.tracks.some((t) => t.armed);
      const nextTracks = proj.tracks.map((tr) => {
        if (!tr.armed && (hasArmed || tr.id !== selectedTrackId)) return tr;
        const newNote: DawNote = {
          id: `recn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          midi,
          startBeat: clampedStart,
          durationBeats: Math.min(dur, totalBeats - clampedStart || 0.25),
          velocity,
        };
        return { ...tr, notes: [...tr.notes, newNote] };
      });
      updateDawProject({ ...proj, tracks: nextTracks }, true);
    },
    [selectedTrackId, updateDawProject]
  );

  // Learn Mode evaluator
  const evaluateLearnStep = useCallback(
    (struckMidi: number) => {
      const quizTarget = quizTargetMidiRef.current;
      if (quizTarget !== null) {
        learnStatsRef.current.attempts += 1;
        if (struckMidi === quizTarget) {
          learnStatsRef.current.hits += 1;
          setQuizStreak((s) => {
            const nextStreak = s + 1;
            setLearnProgress((p) => ({
              ...p,
              totalNotesHit: p.totalNotesHit + 1,
              bestStreak: Math.max(p.bestStreak, nextStreak),
            }));
            return nextStreak;
          });
          const pool = ALL_88_KEYS.filter(
            (k) => k.midi >= 48 && k.midi <= 72 && k.midi !== struckMidi
          );
          const nextTarget = pool[Math.floor(Math.random() * pool.length)];
          window.setTimeout(() => setQuizTargetMidi(nextTarget.midi), 260);
        } else {
          setQuizStreak(0);
        }
        setSessionAccuracyPct(
          Math.round((learnStatsRef.current.hits / Math.max(1, learnStatsRef.current.attempts)) * 100)
        );
      }

      const lesson = activeLessonRef.current;
      const step = lessonStepRef.current;
      if (lesson && step < lesson.targetSequence.length) {
        const targets = lesson.targetSequence[step];
        learnStatsRef.current.attempts += 1;
        if (targets.includes(struckMidi)) {
          learnStatsRef.current.hits += 1;
        }
        const pct = Math.round(
          (learnStatsRef.current.hits / Math.max(1, learnStatsRef.current.attempts)) * 100
        );
        setSessionAccuracyPct(pct);

        const allMatched = targets.every((t) => noteStore.activeNotes.has(t));
        if (allMatched) {
          const nextIdx = step + 1;
          const isComplete = nextIdx >= lesson.targetSequence.length;

          setLearnProgress((p) => {
            const completed =
              isComplete && !p.completedLessonIds.includes(lesson.id)
                ? [...p.completedLessonIds, lesson.id]
                : p.completedLessonIds;
            const history = isComplete
              ? [
                  {
                    id: `hist_${Date.now()}`,
                    title: lesson.title,
                    date: new Date().toISOString(),
                    accuracyPct: pct,
                    speed: 1,
                    notesHit: lesson.targetSequence.length,
                  },
                  ...p.history,
                ].slice(0, 30)
              : p.history;

            return {
              completedLessonIds: completed,
              totalNotesHit: p.totalNotesHit + targets.length,
              bestStreak: isComplete
                ? Math.max(p.bestStreak, lesson.targetSequence.length)
                : p.bestStreak,
              history,
            };
          });

          if (isComplete) {
            showToast(`Lesson completed (${pct}% accuracy): ${lesson.title}`);
            window.setTimeout(() => {
              setActiveLesson(null);
              setLessonStep(0);
            }, 650);
          } else {
            window.setTimeout(() => setLessonStep(nextIdx), 180);
          }
        }
      }
    },
    [showToast]
  );

  // Zero-React-re-render key press handler! Audio fires synchronously FIRST.
  const handleNoteOn = useCallback(
    (midi: number, velocity = 0.8, fromUser = true) => {
      if (midi < 21 || midi > 108) return;
      const scaledVel = fromUser ? applyTouchCurve(velocity, touchCurveRef.current) : velocity;

      if (fromUser && arpEnabledRef.current) {
        arpHeldNotesRef.current.add(midi);
      } else {
        playEngineNoteOn(midi, scaledVel);
      }

      noteStore.setNoteOn(midi, scaledVel);

      if (fromUser) {
        recentPlayedRef.current = [...recentPlayedRef.current.slice(-15), midi];
        if (activeTabRef.current === 'ai') {
          setRecentPlayedNotes(recentPlayedRef.current);
        }
        if (activeLessonRef.current || quizTargetMidiRef.current !== null) {
          evaluateLearnStep(midi);
        }
        if (isRecRef.current && !isRecPausedRef.current) {
          const ts = recAccumMsRef.current + (performance.now() - recStartRef.current);
          recordedEventsRef.current.push({
            type: 'on',
            midi,
            velocity: scaledVel,
            timestamp: ts,
            voice: voiceRef.current,
          });
        }
        if (isCombinedRecRef.current) {
          combinedEventsRef.current.push({
            id: `cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestampMs: Math.max(0, performance.now() - combinedRecStartRef.current),
            instrument: 'piano',
            kind: 'on',
            midi,
            velocity: scaledVel,
            voice: voiceRef.current,
          });
          setCombinedCount(combinedEventsRef.current.length);
        }
        if (isDawPlayingRef.current && isDawLoopRecRef.current) {
          dawLoopCapRef.current.set(midi, {
            startBeat: noteStore.getPlayheadBeat(),
            velocity: scaledVel,
          });
        }
      }
    },
    [playEngineNoteOn, evaluateLearnStep]
  );

  const handleNoteOff = useCallback(
    (midi: number, fromUser = true) => {
      if (midi < 21 || midi > 108) return;
      if (fromUser && arpEnabledRef.current) {
        arpHeldNotesRef.current.delete(midi);
      } else {
        playEngineNoteOff(midi);
      }

      noteStore.setNoteOff(midi);

      if (fromUser) {
        if (isRecRef.current && !isRecPausedRef.current) {
          const ts = recAccumMsRef.current + (performance.now() - recStartRef.current);
          recordedEventsRef.current.push({
            type: 'off',
            midi,
            velocity: 0,
            timestamp: ts,
            voice: voiceRef.current,
          });
        }
        if (isCombinedRecRef.current) {
          combinedEventsRef.current.push({
            id: `cpo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestampMs: Math.max(0, performance.now() - combinedRecStartRef.current),
            instrument: 'piano',
            kind: 'off',
            midi,
            velocity: 0,
            voice: voiceRef.current,
          });
        }
        if (isDawPlayingRef.current && isDawLoopRecRef.current) {
          const cap = dawLoopCapRef.current.get(midi);
          if (cap) {
            dawLoopCapRef.current.delete(midi);
            commitDawLoopNote(midi, cap.startBeat, noteStore.getPlayheadBeat(), cap.velocity);
          }
        }
      }
    },
    [playEngineNoteOff, commitDawLoopNote]
  );

  // Sync AI recent-played notes when switching to AI tab
  useEffect(() => {
    if (activeTab === 'ai') {
      setRecentPlayedNotes([...recentPlayedRef.current]);
    }
  }, [activeTab]);

  // Expose live engine diagnostics & stress-test API for automated latency/polyphony verification
  useEffect(() => {
    (window as unknown as { __NOCTURNE_PERF__?: unknown }).__NOCTURNE_PERF__ = {
      getMetrics: () => pianoEngine.getPerformanceMetrics(),
      getGuitarMetrics: () => guitarEngine.getDiagnostics(),
      getDrumsMetrics: () => drumsEngine.getDiagnostics(),
      noteOn: (m: number, v = 0.8) => handleNoteOn(m, v, true),
      noteOff: (m: number) => handleNoteOff(m, true),
      setDamper: (val: number) => setPedals((p) => ({ ...p, damper: val })),
      setVoice: (v: InstrumentVoice) => setVoice(v),
    };
  }, [handleNoteOn, handleNoteOff]);

  // Real-time Arpeggiator clock
  useEffect(() => {
    if (!arpEnabled) {
      if (arpActiveNoteRef.current !== null) {
        playEngineNoteOff(arpActiveNoteRef.current);
        arpActiveNoteRef.current = null;
      }
      arpHeldNotesRef.current.clear();
      return;
    }

    const stepMs = Math.max(90, Math.round((60 / bpm / 2) * 1000));
    const id = window.setInterval(() => {
      const held = Array.from(arpHeldNotesRef.current).sort((a, b) => a - b);
      if (held.length === 0) {
        if (arpActiveNoteRef.current !== null) {
          playEngineNoteOff(arpActiveNoteRef.current);
          arpActiveNoteRef.current = null;
        }
        return;
      }

      const pool: number[] = [...held];
      if (arpOctaves === 2) {
        held.forEach((m) => {
          if (m + 12 <= 108) pool.push(m + 12);
        });
      }

      let nextMidi = pool[0];
      if (arpPattern === 'up') {
        nextMidi = pool[arpStepRef.current % pool.length];
        arpStepRef.current += 1;
      } else if (arpPattern === 'down') {
        const rev = [...pool].reverse();
        nextMidi = rev[arpStepRef.current % rev.length];
        arpStepRef.current += 1;
      } else if (arpPattern === 'updown') {
        const idx = arpStepRef.current % pool.length;
        nextMidi = pool[idx];
        if (pool.length > 1) {
          if (idx === pool.length - 1) arpDirRef.current = -1;
          else if (idx === 0) arpDirRef.current = 1;
          arpStepRef.current = Math.max(0, arpStepRef.current + arpDirRef.current);
        }
      } else {
        nextMidi = pool[Math.floor(Math.random() * pool.length)];
      }

      if (arpActiveNoteRef.current !== null) {
        playEngineNoteOff(arpActiveNoteRef.current);
      }
      playEngineNoteOn(nextMidi, 0.78);
      arpActiveNoteRef.current = nextMidi;
    }, stepMs);

    return () => {
      window.clearInterval(id);
      if (arpActiveNoteRef.current !== null) {
        playEngineNoteOff(arpActiveNoteRef.current);
        arpActiveNoteRef.current = null;
      }
    };
  }, [arpEnabled, arpPattern, arpOctaves, bpm, playEngineNoteOn, playEngineNoteOff]);

  // Metronome Loop
  useEffect(() => {
    if (!metronomeOn) {
      setMetronomeBeat(0);
      return;
    }
    let beat = 0;
    pianoEngine.playMetronomeClick(true);
    setMetronomeBeat(0);

    const intervalMs = Math.round((60 / bpm) * 1000);
    const id = window.setInterval(() => {
      beat = (beat + 1) % 4;
      setMetronomeBeat(beat);
      pianoEngine.playMetronomeClick(beat === 0);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [metronomeOn, bpm]);

  // DAW Multi-Track Sequencer Loop (0 React re-renders per frame!)
  const releaseAllDawPlaybackNotes = useCallback(() => {
    for (const active of dawActiveTriggersRef.current.values()) {
      pianoEngine.noteOff(active.midi, active.voice, active.prefix);
      noteStore.setNoteOff(active.midi);
    }
    dawActiveTriggersRef.current.clear();
  }, []);

  useEffect(() => {
    if (!isDawPlaying) return;

    void pianoEngine.ensureStarted();
    let lastFrame = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const proj = dawProjectRef.current;
      const totalBeats = proj.bars * proj.timeSigNumerator;
      const dtSec = (now - lastFrame) / 1000;
      lastFrame = now;

      const prevBeat = noteStore.getPlayheadBeat();
      let nextBeat = prevBeat + (dtSec * proj.bpm) / 60;

      if (nextBeat >= totalBeats) {
        releaseAllDawPlaybackNotes();
        for (const [m, cap] of dawLoopCapRef.current.entries()) {
          commitDawLoopNote(m, cap.startBeat, totalBeats, cap.velocity);
          dawLoopCapRef.current.set(m, { startBeat: 0, velocity: cap.velocity });
        }
        nextBeat = nextBeat % totalBeats;
      }

      const anySolo = proj.tracks.some((t) => t.solo);
      for (const tr of proj.tracks) {
        const audible = !tr.muted && (!anySolo || tr.solo);
        const prefix = `daw_${tr.id}`;

        for (const note of tr.notes) {
          const trigKey = `${tr.id}:${note.id}`;
          const noteEnd = note.startBeat + note.durationBeats;
          const isInside = nextBeat >= note.startBeat && nextBeat < noteEnd;
          const isTriggered = dawActiveTriggersRef.current.has(trigKey);

          if (audible && isInside && !isTriggered && nextBeat - note.startBeat < 0.35) {
            pianoEngine.noteOn(note.midi, note.velocity, tr.voice, prefix, tr.pan, tr.volume);
            dawActiveTriggersRef.current.set(trigKey, {
              midi: note.midi,
              voice: tr.voice,
              prefix,
            });
            noteStore.setNoteOn(note.midi, note.velocity * tr.volume);
          } else if (isTriggered && (!isInside || !audible)) {
            const active = dawActiveTriggersRef.current.get(trigKey)!;
            pianoEngine.noteOff(active.midi, active.voice, active.prefix);
            dawActiveTriggersRef.current.delete(trigKey);
            noteStore.setNoteOff(active.midi);
          }
        }
      }

      noteStore.setPlayheadBeat(nextBeat);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isDawPlaying, releaseAllDawPlaybackNotes, commitDawLoopNote]);

  // Song Library & Falling Notes Sequencer Loop (0 React re-renders per frame!)
  useEffect(() => {
    if (!isSongPlaying || !activeSong) return;

    void pianoEngine.ensureStarted();
    let lastFrame = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dtSec = ((now - lastFrame) / 1000) * playbackSpeed;
      lastFrame = now;

      let nextTime = noteStore.getSongTime() + dtSec;
      const loopStartSec = (loopStartPct / 100) * activeSong.durationSec;
      const loopEndSec = (loopEndPct / 100) * activeSong.durationSec;

      if (loopEnabled && nextTime >= loopEndSec) {
        for (const idx of songTriggeredRef.current) {
          if (!songReleasedRef.current.has(idx)) {
            handleNoteOff(activeSong.events[idx].midi, false);
          }
        }
        songTriggeredRef.current.clear();
        songReleasedRef.current.clear();
        nextTime = loopStartSec;
      } else if (nextTime >= activeSong.durationSec) {
        for (const idx of songTriggeredRef.current) {
          if (!songReleasedRef.current.has(idx)) {
            handleNoteOff(activeSong.events[idx].midi, false);
          }
        }
        songTriggeredRef.current.clear();
        songReleasedRef.current.clear();
        noteStore.setGuidedNotes(new Set());
        noteStore.setSongTime(0);
        setIsSongPlaying(false);
        return;
      }

      const nextGuided = new Set<number>();
      activeSong.events.forEach((ev, idx) => {
        if (practiceHand !== 'both' && ev.hand !== practiceHand) return;

        if (!songTriggeredRef.current.has(idx) && nextTime >= ev.time && ev.time >= nextTime - 0.25) {
          songTriggeredRef.current.add(idx);
          handleNoteOn(ev.midi, ev.velocity, false);
        }
        if (
          songTriggeredRef.current.has(idx) &&
          !songReleasedRef.current.has(idx) &&
          nextTime >= ev.time + ev.duration
        ) {
          songReleasedRef.current.add(idx);
          handleNoteOff(ev.midi, false);
        }
        if (ev.time <= nextTime + 0.08 && ev.time + ev.duration >= nextTime) {
          nextGuided.add(ev.midi);
        }
      });

      noteStore.setGuidedNotes(nextGuided);
      noteStore.setSongTime(nextTime);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isSongPlaying,
    activeSong,
    playbackSpeed,
    loopEnabled,
    loopStartPct,
    loopEndPct,
    practiceHand,
    handleNoteOn,
    handleNoteOff,
  ]);

  // Computer Keyboard Shortcuts (yields cleanly to Guitar Zone & Real Drums Zone when active)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTabRef.current === 'guitar' || activeTabRef.current === 'drums') return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) setPedals((p) => ({ ...p, damper: 1 }));
        return;
      }
      if (e.key === 'ArrowLeft' && !e.repeat) {
        setBaseOctave((o) => Math.max(minOctave, o - 1));
        return;
      }
      if (e.key === 'ArrowRight' && !e.repeat) {
        setBaseOctave((o) => Math.min(maxOctave, o + 1));
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;

      const ch = e.key.toLowerCase();
      const offset = KEYBOARD_SHORTCUT_OFFSETS[ch];
      if (offset === undefined) return;

      e.preventDefault();
      const targetMidi = baseMidi + offset;
      if (targetMidi >= 21 && targetMidi <= 108 && !heldQwertyRef.current.has(ch)) {
        heldQwertyRef.current.set(ch, targetMidi);
        handleNoteOn(targetMidi, 0.82, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setPedals((p) => ({ ...p, damper: 0 }));
        return;
      }
      const ch = e.key.toLowerCase();
      const midi = heldQwertyRef.current.get(ch);
      if (midi !== undefined) {
        heldQwertyRef.current.delete(ch);
        handleNoteOff(midi, true);
      }
    };

    const onBlur = () => {
      for (const midi of heldQwertyRef.current.values()) {
        handleNoteOff(midi, true);
      }
      heldQwertyRef.current.clear();
      setPedals((p) => ({ ...p, damper: 0 }));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [baseMidi, minOctave, maxOctave, handleNoteOn, handleNoteOff]);

  const applyMidiCcTarget = useCallback((target: MidiCcTarget, val: number) => {
    switch (target) {
      case 'damper':
        setPedals((p) => ({ ...p, damper: val }));
        break;
      case 'soft':
        setPedals((p) => ({ ...p, soft: val >= 0.5 }));
        break;
      case 'sostenuto':
        setPedals((p) => ({ ...p, sostenuto: val >= 0.5 }));
        break;
      case 'volume':
        setEffects((e) => ({ ...e, volume: Number(val.toFixed(2)) }));
        break;
      case 'hallReverb':
        setEffects((e) => ({ ...e, hallReverb: Number(val.toFixed(2)) }));
        break;
      case 'filterCutoff':
        setEffects((e) => ({ ...e, filterCutoff: Math.round(300 + val * (18000 - 300)) }));
        break;
      case 'chorus':
        setEffects((e) => ({ ...e, chorus: Number(val.toFixed(2)) }));
        break;
    }
  }, []);

  const handleConnectMidi = useCallback(async () => {
    const res = await midiService.connect({
      onNoteOn: (midi, vel) => handleNoteOn(midi, vel, true),
      onNoteOff: (midi) => handleNoteOff(midi, true),
      onControlChange: (cc, val) => {
        if (learningCcRef.current) {
          const target = learningCcRef.current;
          setCcMappings((prev) => [
            ...prev.filter((m) => m.target !== target && m.cc !== cc),
            { cc, target },
          ]);
          setLearningCcTarget(null);
          showToast(`Mapped MIDI CC ${cc} to ${target}`);
          return;
        }

        if (cc === 64) {
          setPedals((p) => ({ ...p, damper: val }));
        } else if (cc === 66) {
          setPedals((p) => ({ ...p, sostenuto: val >= 0.5 }));
        } else if (cc === 67) {
          setPedals((p) => ({ ...p, soft: val >= 0.5 }));
        }

        const customMap = ccMappingsRef.current.find((m) => m.cc === cc);
        if (customMap) {
          applyMidiCcTarget(customMap.target, val);
        }
      },
      onDevicesChanged: (inputs, outputs) => {
        setMidiInputs(inputs);
        setMidiOutputs(outputs);
        setMidiStatus(
          inputs.length > 0
            ? `${inputs.length} MIDI input device(s) connected`
            : 'MIDI ready — plug in a USB/Bluetooth MIDI keyboard'
        );
      },
    });
    if (!res.ok && res.reason) {
      setMidiStatus(res.reason);
      showToast(res.reason);
    }
  }, [handleNoteOn, handleNoteOff, applyMidiCcTarget, showToast]);

  // Recording Studio Controls
  const stopPlaybackTimers = useCallback(() => {
    playbackTimersRef.current.forEach((id) => window.clearTimeout(id));
    playbackTimersRef.current = [];
    setIsPlayingTake(false);
    setPlayingSavedId(null);
    pianoEngine.panicStopAll();
    noteStore.clearAllActiveAndSustained();
  }, []);

  const handleStartOrStopRecording = useCallback(() => {
    if (isRecRef.current) {
      setIsRecording(false);
      setIsRecordingPaused(false);
      setHasUnsavedTake(recordedEventsRef.current.length > 0);
      showToast('Recording stopped — ready to play, save, or export.');
      return;
    }
    stopPlaybackTimers();
    setIsSongPlaying(false);
    setIsDawPlaying(false);
    recordedEventsRef.current = [];
    setHasUnsavedTake(false);
    recAccumMsRef.current = 0;
    recStartRef.current = performance.now();
    setIsRecordingPaused(false);
    setIsRecording(true);
  }, [stopPlaybackTimers, showToast]);

  const handlePauseOrResumeRecording = useCallback(() => {
    if (!isRecRef.current) return;
    if (!isRecPausedRef.current) {
      recAccumMsRef.current += performance.now() - recStartRef.current;
      setIsRecordingPaused(true);
    } else {
      recStartRef.current = performance.now();
      setIsRecordingPaused(false);
    }
  }, []);

  const playEventsList = useCallback(
    (events: RecordedNoteEvent[], savedId: string | null) => {
      if (events.length === 0) return;
      stopPlaybackTimers();
      setIsSongPlaying(false);
      setIsDawPlaying(false);
      void pianoEngine.ensureStarted();

      if (savedId) setPlayingSavedId(savedId);
      else setIsPlayingTake(true);

      const timers: number[] = [];
      let maxTs = 0;
      events.forEach((ev) => {
        maxTs = Math.max(maxTs, ev.timestamp);
        timers.push(
          window.setTimeout(() => {
            if (ev.type === 'on') handleNoteOn(ev.midi, ev.velocity, false);
            else handleNoteOff(ev.midi, false);
          }, ev.timestamp)
        );
      });
      timers.push(
        window.setTimeout(() => {
          setIsPlayingTake(false);
          setPlayingSavedId(null);
        }, maxTs + 400)
      );
      playbackTimersRef.current = timers;
    },
    [stopPlaybackTimers, handleNoteOn, handleNoteOff]
  );

  const handleSaveTake = useCallback(
    (name: string) => {
      const events = recordedEventsRef.current;
      if (events.length === 0) return;
      const durationMs = events.reduce((m, e) => Math.max(m, e.timestamp), 0) + 300;
      const rec: SavedRecording = {
        id: `rec_${Date.now()}`,
        name,
        createdAt: new Date().toISOString(),
        durationMs,
        voice: voiceRef.current,
        favorite: false,
        events: [...events],
      };
      setSavedRecordings((prev) => [rec, ...prev]);
      recordedEventsRef.current = [];
      setHasUnsavedTake(false);
      showToast(`Saved "${name}" to Personal Library`);
    },
    [showToast]
  );

  const handleExportWav = useCallback(
    async (rec?: SavedRecording) => {
      const events = rec ? rec.events : recordedEventsRef.current;
      if (events.length === 0) return;
      setExportingWav(true);
      try {
        const blob = await exportRecordingToWavBlob(events, rec?.voice ?? voice, effects);
        downloadBlob(blob, `${(rec?.name ?? 'piano-recording').replace(/\s+/g, '_')}.wav`);
        showToast('Exported stereo 16-bit WAV file');
      } catch {
        showToast('Could not render WAV audio');
      } finally {
        setExportingWav(false);
      }
    },
    [voice, effects, showToast]
  );

  const handleExportMidi = useCallback(
    (rec?: SavedRecording) => {
      const events = rec ? rec.events : recordedEventsRef.current;
      if (events.length === 0) return;
      const blob = exportRecordingToMidiBlob(events, rec?.name ?? 'Piano Composition', bpm);
      downloadBlob(blob, `${(rec?.name ?? 'piano-recording').replace(/\s+/g, '_')}.mid`);
      showToast('Exported Standard MIDI (.mid) file');
    },
    [bpm, showToast]
  );

  const handleShareRecording = useCallback(
    async (rec: SavedRecording) => {
      const summary = `Nocturne Grand Composition: "${rec.name}" (${(rec.durationMs / 1000).toFixed(
        1
      )}s · ${rec.events.length} MIDI events · Voice: ${rec.voice})`;
      if (navigator.share) {
        try {
          await navigator.share({ title: rec.name, text: summary });
          return;
        } catch {
          // fallback
        }
      }
      try {
        await navigator.clipboard.writeText(summary);
        showToast('Composition details copied to clipboard');
      } catch {
        showToast('Export WAV or MIDI to share your composition');
      }
    },
    [showToast]
  );

  // DAW Export & Project Handlers
  const handleDawExportWav = useCallback(async () => {
    setExportingDawAudio(true);
    try {
      const blob = await exportDawProjectToWavBlob(dawProject, effects);
      downloadBlob(blob, `${dawProject.name.replace(/\s+/g, '_')}.wav`);
      showToast('Exported DAW mixdown as stereo WAV');
    } catch {
      showToast('Could not render DAW mixdown WAV');
    } finally {
      setExportingDawAudio(false);
    }
  }, [dawProject, effects, showToast]);

  const handleDawExportMidi = useCallback(() => {
    const blob = exportDawProjectToMidiBlob(dawProject);
    downloadBlob(blob, `${dawProject.name.replace(/\s+/g, '_')}.mid`);
    showToast('Exported DAW multi-track Standard MIDI (.mid)');
  }, [dawProject, showToast]);

  const handleDawExportCompressed = useCallback(async () => {
    setExportingDawAudio(true);
    try {
      const buffer = await renderDawProjectAudioBuffer(dawProject, effects);
      const result = await exportBufferToCompressedAudio(buffer);
      if (!result) {
        showToast('Compressed audio encoding is unsupported in this browser; use WAV export.');
        return;
      }
      downloadBlob(result.blob, `${dawProject.name.replace(/\s+/g, '_')}.${result.ext}`);
      showToast(`Exported DAW audio as .${result.ext.toUpperCase()}`);
    } catch {
      showToast('Could not encode compressed audio');
    } finally {
      setExportingDawAudio(false);
    }
  }, [dawProject, effects, showToast]);

  // AI Integration Handlers
  const handleAuditionAiResult = useCallback(
    (result: AiCompositionResult) => {
      stopPlaybackTimers();
      setIsSongPlaying(false);
      setIsDawPlaying(false);
      void pianoEngine.ensureStarted();

      const aiVoice = resolveAiVoice(result.recommendedVoice, voice);
      setVoice(aiVoice);

      const secPerBeat = 60 / bpm;
      const timers: number[] = [];
      let maxMs = 0;

      result.events.forEach((ev) => {
        const startMs = Math.max(0, ev.startBeat * secPerBeat * 1000);
        const endMs = startMs + Math.max(120, ev.durationBeats * secPerBeat * 1000);
        maxMs = Math.max(maxMs, endMs);

        timers.push(
          window.setTimeout(() => {
            pianoEngine.noteOn(ev.midi, ev.velocity, aiVoice, 'ai_audition');
            noteStore.setNoteOn(ev.midi, ev.velocity);
          }, startMs)
        );
        timers.push(
          window.setTimeout(() => {
            pianoEngine.noteOff(ev.midi, aiVoice, 'ai_audition');
            noteStore.setNoteOff(ev.midi);
          }, endMs)
        );
      });

      timers.push(
        window.setTimeout(() => {
          noteStore.clearAllActiveAndSustained();
        }, maxMs + 250)
      );
      playbackTimersRef.current = timers;
    },
    [stopPlaybackTimers, voice, bpm]
  );

  const handleSendAiToDaw = useCallback(
    (result: AiCompositionResult) => {
      const aiVoice = resolveAiVoice(result.recommendedVoice, 'grand');
      const rightEvents = result.events.filter((e) => e.hand !== 'left');
      const leftEvents = result.events.filter((e) => e.hand === 'left');

      const newTracks = [...dawProject.tracks];
      const stamp = Date.now();
      if (rightEvents.length > 0) {
        newTracks.push({
          id: `ai_rh_${stamp}`,
          name: `${result.title.slice(0, 14)} (RH)`,
          voice: aiVoice,
          volume: 0.85,
          pan: 0.1,
          muted: false,
          solo: false,
          armed: false,
          color: '#E5A93C',
          notes: rightEvents.map((e, i) => ({
            id: `ain_${stamp}_${i}`,
            midi: Math.max(21, Math.min(108, e.midi)),
            startBeat: Math.max(0, e.startBeat),
            durationBeats: Math.max(0.25, e.durationBeats),
            velocity: Math.max(0.2, Math.min(1, e.velocity)),
          })),
        });
      }
      if (leftEvents.length > 0) {
        newTracks.push({
          id: `ai_lh_${stamp}`,
          name: `${result.title.slice(0, 14)} (LH)`,
          voice: aiVoice === 'drums' ? 'drums' : 'grand',
          volume: 0.8,
          pan: -0.15,
          muted: false,
          solo: false,
          armed: false,
          color: '#4A89E8',
          notes: leftEvents.map((e, i) => ({
            id: `ail_${stamp}_${i}`,
            midi: Math.max(21, Math.min(108, e.midi)),
            startBeat: Math.max(0, e.startBeat),
            durationBeats: Math.max(0.25, e.durationBeats),
            velocity: Math.max(0.2, Math.min(1, e.velocity)),
          })),
        });
      }

      const maxBeat = result.events.reduce((m, e) => Math.max(m, e.startBeat + e.durationBeats), 16);
      const neededBars = Math.max(dawProject.bars, Math.ceil(maxBeat / dawProject.timeSigNumerator));

      updateDawProject(
        { ...dawProject, bpm, bars: Math.min(8, neededBars), tracks: newTracks },
        true
      );
      const lastTrack = newTracks[newTracks.length - 1];
      if (lastTrack) setSelectedTrackId(lastTrack.id);
      setActiveTab('daw');
      showToast(`Added "${result.title}" to Multi-Track DAW`);
    },
    [dawProject, bpm, updateDawProject, showToast]
  );

  // Song Selection & MIDI Import
  const handleSelectSong = useCallback(
    (song: SongItem, autoPlay: boolean) => {
      stopPlaybackTimers();
      setIsDawPlaying(false);
      releaseAllDawPlaybackNotes();
      pianoEngine.panicStopAll();
      noteStore.clearAllActiveAndSustained();
      noteStore.setGuidedNotes(new Set());
      songTriggeredRef.current.clear();
      songReleasedRef.current.clear();

      setActiveSong(song);
      noteStore.setSongTime(0);
      setVoice(song.recommendedVoice);
      setBpm(song.bpm);
      setLoopStartPct(0);
      setLoopEndPct(100);
      setIsSongPlaying(autoPlay);
    },
    [stopPlaybackTimers, releaseAllDawPlaybackNotes]
  );

  const handleLoadAiAsSong = useCallback(
    (result: AiCompositionResult) => {
      const secPerBeat = 60 / bpm;
      const aiVoice = resolveAiVoice(result.recommendedVoice, 'grand');
      const songEvents = result.events
        .map((e) => ({
          midi: Math.max(21, Math.min(108, e.midi)),
          time: Math.max(0, e.startBeat * secPerBeat),
          duration: Math.max(0.12, e.durationBeats * secPerBeat),
          velocity: Math.max(0.2, Math.min(1, e.velocity)),
          hand: e.hand === 'left' ? ('left' as const) : ('right' as const),
        }))
        .sort((a, b) => a.time - b.time);

      const durationSec = songEvents.reduce((m, ev) => Math.max(m, ev.time + ev.duration), 4) + 0.5;
      const aiSong: SongItem = {
        id: `ai_song_${Date.now()}`,
        title: result.title || 'AI Composition',
        composer: 'Gemini Music AI',
        difficulty: 'Intermediate',
        bpm,
        recommendedVoice: aiVoice,
        durationSec,
        events: songEvents,
        isCustomMidi: true,
      };

      setCustomSongs((prev) => [aiSong, ...prev]);
      setFallingNotesEnabled(true);
      setActiveTab('songs');
      handleSelectSong(aiSong, true);
      showToast(`Loaded "${aiSong.title}" into Falling Notes Practice`);
    },
    [bpm, handleSelectSong, showToast]
  );

  const handleStopSong = useCallback(() => {
    setIsSongPlaying(false);
    noteStore.setSongTime(0);
    songTriggeredRef.current.clear();
    songReleasedRef.current.clear();
    pianoEngine.panicStopAll();
    noteStore.clearAllActiveAndSustained();
    noteStore.setGuidedNotes(new Set());
  }, []);

  const handleSeekSong = useCallback(
    (timeSec: number) => {
      pianoEngine.panicStopAll();
      noteStore.clearAllActiveAndSustained();
      songTriggeredRef.current.clear();
      songReleasedRef.current.clear();
      if (activeSong) {
        activeSong.events.forEach((ev, idx) => {
          if (ev.time < timeSec) {
            songTriggeredRef.current.add(idx);
            songReleasedRef.current.add(idx);
          }
        });
      }
      noteStore.setSongTime(timeSec);
    },
    [activeSong]
  );

  const handleImportMidiFile = useCallback(
    async (file: File) => {
      try {
        const buf = await file.arrayBuffer();
        const parsed = parseMidiArrayBufferToSong(buf, file.name);
        if (parsed.events.length === 0) {
          showToast('No playable notes found in this MIDI file');
          return;
        }
        setCustomSongs((prev) => [parsed, ...prev]);
        handleSelectSong(parsed, true);
        showToast(`Imported "${parsed.title}" (${parsed.events.length} notes)`);
      } catch {
        showToast('Invalid or corrupted MIDI file');
      }
    },
    [handleSelectSong, showToast]
  );

  const handleAuditionNotesSeq = useCallback(
    (groups: number[][], stepMs = 700) => {
      stopPlaybackTimers();
      void pianoEngine.ensureStarted();
      const timers: number[] = [];
      groups.forEach((group, idx) => {
        const start = idx * stepMs;
        const end = start + stepMs * 0.88;
        timers.push(
          window.setTimeout(() => {
            group.forEach((m) => handleNoteOn(m, 0.78, false));
          }, start)
        );
        timers.push(
          window.setTimeout(() => {
            group.forEach((m) => handleNoteOff(m, false));
          }, end)
        );
      });
      playbackTimersRef.current = timers;
    },
    [stopPlaybackTimers, handleNoteOn, handleNoteOff]
  );

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Fullscreen is restricted by the current embed frame');
    }
  }, [showToast]);

  const handleJumpToMidi = useCallback(
    (midi: number) => {
      const oct = Math.max(minOctave, Math.min(maxOctave, Math.floor(midi / 12) - 2));
      setBaseOctave(oct);
    },
    [minOctave, maxOctave]
  );

  const handleKeyNoteOn = useCallback((m: number, vel: number) => handleNoteOn(m, vel, true), [handleNoteOn]);
  const handleKeyNoteOff = useCallback((m: number) => handleNoteOff(m, true), [handleNoteOff]);

  // Channel 3: Real Drums Lookahead Web Audio Beat Sequencer & Genre Switching
  const handleSelectDrumGenre = useCallback((id: DrumGenreId) => {
    const preset = DRUM_GENRE_PRESETS.find((g) => g.id === id);
    if (!preset) return;
    setDrumGenreId(preset.id);
    setDrumBpm(preset.bpm);
    setDrumSwing(preset.swing);
    setDrumStepCount(preset.stepCount);
    setDrumTracks(
      preset.tracks.map((tr) => ({
        padId: tr.padId,
        label: tr.label,
        muted: false,
        solo: false,
        volume: 0.92,
        steps: [...tr.steps],
      }))
    );
    setDrumCurrentStep(0);
  }, []);

  useEffect(() => {
    if (!isDrumBeatPlaying) {
      setDrumCurrentStep(0);
      return;
    }

    const ctx = pianoEngine.getAudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    drumsEngine.prewarmAllSamples();

    let step = 0;
    let nextStepTime = ctx.currentTime + 0.03;

    const timerId = window.setInterval(() => {
      const lookaheadSec = 0.085;
      while (nextStepTime < ctx.currentTime + lookaheadSec) {
        const count = drumStepCountRef.current;
        const stepIdx = step % count;
        const curTracks = drumTracksRef.current;
        const anySolo = curTracks.some((t) => t.solo);
        const offsetSec = Math.max(0, nextStepTime - ctx.currentTime);

        curTracks.forEach((tr) => {
          if (tr.muted || (anySolo && !tr.solo)) return;
          const val = tr.steps[stepIdx] ?? 0;
          if (val <= 0) return;
          const vel = (val >= 2 ? 1.0 : 0.74) * tr.volume;
          drumsEngine.triggerPad(tr.padId, vel, offsetSec);

          if (isCombinedRecRef.current) {
            combinedEventsRef.current.push({
              id: `cdseq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              timestampMs: Math.max(
                0,
                performance.now() - combinedRecStartRef.current + offsetSec * 1000
              ),
              instrument: 'drums',
              kind: 'drum',
              midi: 36,
              velocity: vel,
              drumPadId: tr.padId,
            });
            setCombinedCount(combinedEventsRef.current.length);
          }
        });

        setDrumCurrentStep(stepIdx);

        const baseStepSec = 60 / drumBpmRef.current / 4;
        const swingRatio = drumSwingRef.current * 0.42;
        const durSec =
          stepIdx % 2 === 0
            ? baseStepSec * (1 + swingRatio)
            : baseStepSec * (1 - swingRatio);

        nextStepTime += Math.max(0.04, durSec);
        step = (step + 1) % count;
      }
    }, 25);

    return () => window.clearInterval(timerId);
  }, [isDrumBeatPlaying]);

  const handlePianoChannelAVolume = useCallback((vol: number) => {
    setEffects((prev) => ({ ...prev, volume: Math.max(0, Math.min(1, vol)) }));
  }, []);

  // Combined Piano + Guitar + Real Drums Session Recording & Playback
  const handleRecordGuitarForCombined = useCallback(
    (ev: {
      stringIdx: number;
      fret: number;
      midi: number;
      velocity: number;
      guitarType: GuitarType;
    }) => {
      if (!isCombinedRecRef.current) return;
      combinedEventsRef.current.push({
        id: `cg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestampMs: Math.max(0, performance.now() - combinedRecStartRef.current),
        instrument: 'guitar',
        kind: 'pluck',
        midi: ev.midi,
        velocity: ev.velocity,
        stringIdx: ev.stringIdx,
        fret: ev.fret,
        guitarType: ev.guitarType,
      });
      setCombinedCount(combinedEventsRef.current.length);
    },
    []
  );

  const handleRecordDrumForCombined = useCallback(
    (padId: DrumPadId, velocity = 0.9) => {
      if (!isCombinedRecRef.current) return;
      combinedEventsRef.current.push({
        id: `cd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestampMs: Math.max(0, performance.now() - combinedRecStartRef.current),
        instrument: 'drums',
        kind: 'drum',
        midi: 36,
        velocity,
        drumPadId: padId,
      });
      setCombinedCount(combinedEventsRef.current.length);
    },
    []
  );

  const handleHitDrumPadInHub = useCallback(
    (padId: DrumPadId, velocity = 0.92) => {
      drumsEngine.triggerPad(padId, velocity);
      handleRecordDrumForCombined(padId, velocity);
    },
    [handleRecordDrumForCombined]
  );

  const stopCombinedPlayback = useCallback(() => {
    playbackTimersRef.current.forEach((id) => window.clearTimeout(id));
    playbackTimersRef.current = [];
    setIsCombinedPlaying(false);
    setPlayingCombinedId(null);
    pianoEngine.panicStopAll();
    noteStore.clearAllActiveAndSustained();
  }, []);

  const handleToggleCombinedRec = useCallback(() => {
    if (isCombinedRecRef.current) {
      setIsCombinedRec(false);
      showToast(`Captured ${combinedEventsRef.current.length} Piano + Guitar + Drums events`);
      return;
    }
    stopCombinedPlayback();
    combinedEventsRef.current = [];
    setCombinedCount(0);
    combinedRecStartRef.current = performance.now();
    setIsCombinedRec(true);
    showToast('Recording Piano, Guitar & Real Drums together — play all three instruments!');
  }, [stopCombinedPlayback, showToast]);

  const playCombinedEventsList = useCallback(
    (events: CombinedStudioEvent[], savedId: string | null) => {
      if (events.length === 0) return;
      stopCombinedPlayback();
      void pianoEngine.ensureStarted();
      if (savedId) setPlayingCombinedId(savedId);
      else setIsCombinedPlaying(true);

      const timers: number[] = [];
      let maxTs = 0;
      events.forEach((ev) => {
        maxTs = Math.max(maxTs, ev.timestampMs);
        timers.push(
          window.setTimeout(() => {
            if (ev.instrument === 'piano') {
              if (ev.kind === 'on') {
                pianoEngine.noteOn(ev.midi, ev.velocity, ev.voice ?? voiceRef.current, 'combined');
                noteStore.setNoteOn(ev.midi, ev.velocity);
              } else {
                pianoEngine.noteOff(ev.midi, ev.voice ?? voiceRef.current, 'combined');
                noteStore.setNoteOff(ev.midi);
              }
            } else if (ev.instrument === 'guitar') {
              guitarEngine.pluckString(
                ev.midi,
                ev.velocity,
                ev.guitarType ?? guitarType,
                0,
                ((ev.stringIdx ?? 2) - 2.5) * 0.1
              );
            } else if (ev.instrument === 'drums' && ev.drumPadId) {
              drumsEngine.triggerPad(ev.drumPadId as DrumPadId, ev.velocity);
            }
          }, ev.timestampMs)
        );
      });
      timers.push(
        window.setTimeout(() => {
          setIsCombinedPlaying(false);
          setPlayingCombinedId(null);
        }, maxTs + 600)
      );
      playbackTimersRef.current = timers;
    },
    [stopCombinedPlayback, guitarType]
  );

  const handleSaveCombinedArrangement = useCallback(
    (name: string) => {
      const events = combinedEventsRef.current;
      if (events.length === 0) return;
      const durationMs = events.reduce((m, e) => Math.max(m, e.timestampMs), 0) + 500;
      const item: CombinedArrangement = {
        id: `comb_${Date.now()}`,
        name,
        createdAt: new Date().toISOString(),
        durationMs,
        bpm: drumBpm,
        pianoVoice: voice,
        guitarType,
        drumGenreId,
        events: [...events],
      };
      setSavedArrangements((prev) => [item, ...prev]);
      showToast(`Saved combined arrangement "${name}"`);
    },
    [drumBpm, voice, guitarType, drumGenreId, showToast]
  );

  const handleExportCombinedWav = useCallback(
    async (arr?: CombinedArrangement) => {
      const events = arr ? arr.events : combinedEventsRef.current;
      if (events.length === 0) return;
      setExportingCombinedWav(true);
      try {
        const blob = await exportCombinedPianoGuitarToWavBlob(
          events,
          effects.volume,
          guitarEffects.muted ? 0 : guitarEffects.volume,
          effects,
          drumEffects.muted ? 0 : drumEffects.volume
        );
        downloadBlob(blob, `${(arr?.name ?? 'piano-guitar-drums').replace(/\s+/g, '_')}.wav`);
        showToast('Exported combined Piano + Guitar + Drums stereo WAV');
      } catch {
        showToast('Could not render combined WAV');
      } finally {
        setExportingCombinedWav(false);
      }
    },
    [effects, guitarEffects.muted, guitarEffects.volume, drumEffects.muted, drumEffects.volume, showToast]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      playbackTimersRef.current.forEach((id) => window.clearTimeout(id));
      pianoEngine.panicStopAll();
    };
  }, []);

  const navItems: Array<{ id: WorkspaceTab; label: string; shortLabel: string }> = [
    { id: 'studio', label: 'Studio & FX', shortLabel: 'Studio' },
    { id: 'guitar', label: 'Guitar Zone', shortLabel: 'Guitar' },
    { id: 'drums', label: 'Real Drums', shortLabel: 'Drums' },
    { id: 'music', label: 'Music Studio', shortLabel: 'Mix' },
    { id: 'daw', label: 'DAW Studio', shortLabel: 'DAW' },
    { id: 'ai', label: 'Music AI', shortLabel: 'AI' },
    { id: 'songs', label: 'Song Library', shortLabel: 'Songs' },
    { id: 'learn', label: 'Learn Piano', shortLabel: 'Learn' },
    { id: 'tools', label: 'Theory & Sync', shortLabel: 'Tools' },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-stone-100 text-stone-900 transition-colors dark:bg-[#090A0D] dark:text-[#F4EFE6]">
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            theme === 'dark'
              ? 'radial-gradient(ellipse 80% 45% at 50% 0%, rgba(229, 169, 60, 0.08), transparent 65%)'
              : 'radial-gradient(ellipse 80% 45% at 50% 0%, rgba(217, 148, 34, 0.07), transparent 65%)',
        }}
      />

      {/* Clean 3-Zone Top Bar */}
      <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 border-b border-stone-200 px-3 py-2.5 dark:border-white/8 sm:gap-6 sm:px-6 sm:py-3">
        <a
          href="#piano-stage"
          className="font-serif text-xl font-semibold tracking-tight text-stone-900 dark:text-[#F6F1E8] whitespace-nowrap shrink-0 sm:text-2xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Nocturne Grand
        </a>

        <nav aria-label="Workspace sections" className="hidden items-center gap-3 xl:gap-4 lg:flex">
          {navItems.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`border-b-2 py-1 text-xs xl:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === t.id
                  ? 'border-amber-600 text-stone-950 dark:border-[#E5A93C] dark:text-[#F6F1E8]'
                  : 'border-transparent text-stone-600 hover:text-stone-900 dark:text-[#A89F91] dark:hover:text-[#F4EFE6]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              if (isSongPlaying) {
                handleStopSong();
              } else if (activeSong) {
                setIsSongPlaying(true);
              } else {
                handleSelectSong(BUILTIN_SONGS[2], true);
              }
            }}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
              isSongPlaying
                ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                : 'border border-amber-600/40 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-[#E5A93C]/40 dark:bg-[#E5A93C]/12 dark:text-[#F5C76B] dark:hover:bg-[#E5A93C]/22'
            }`}
          >
            {isSongPlaying ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop Recital</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Play Recital</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="piano-stage" className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-2 py-3 sm:px-6 sm:py-5">
        {noticeText && (
          <div
            role="status"
            className="mb-3 rounded-lg border border-amber-500/35 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-950 dark:bg-[#E5A93C]/15 dark:text-[#F5C76B]"
          >
            {noticeText}
          </div>
        )}

        {/* Stage, Spectrum Analyzer, 88-Key Piano & Pedal Bar (shown on Piano tabs + Connected Music Studio; hidden in dedicated Guitar & Real Drums Zones) */}
        {activeTab !== 'guitar' && activeTab !== 'drums' && (
          <>
            <StageAndFallingNotes
              visibleKeys={visibleKeys}
              voice={voice}
              pedals={pedals}
              activeSong={activeSong}
              isSongPlaying={isSongPlaying}
              fallingNotesEnabled={fallingNotesEnabled}
              practiceHand={practiceHand}
              theme={theme}
              midiConnectedCount={midiInputs.length}
              sampleStatus={sampleStatus}
            />

            {/* 88-Key Interactive Piano Bed (zero React re-render per keypress) */}
            <PianoKeyboard
              visibleKeys={visibleKeys}
              scalePitchClasses={scalePitchClasses}
              labelMode={labelMode}
              layoutMode={layoutMode}
              baseMidi={baseMidi}
              splitEnabled={splitEnabled}
              splitMidi={splitMidi}
              keyZoom={keyZoom}
              onJumpToMidi={handleJumpToMidi}
              onNoteOn={handleKeyNoteOn}
              onNoteOff={handleKeyNoteOff}
            />

            {/* Quick Thumb-Friendly Performance Bar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 shadow-sm dark:border-white/10 dark:bg-[#111318] sm:px-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPedals((p) => ({ ...p, damper: p.damper >= 0.7 ? 0 : 1 }))
                  }
                  aria-pressed={pedals.damper >= 0.25}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-all whitespace-nowrap shrink-0 sm:text-sm ${
                    pedals.damper >= 0.7
                      ? 'border-amber-600 bg-amber-600 text-white dark:border-[#E5A93C] dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : pedals.damper >= 0.25
                      ? 'border-amber-500 bg-amber-100 text-amber-950 dark:bg-[#E5A93C]/30 dark:text-[#F5C76B]'
                      : 'border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
                  }`}
                >
                  <span>
                    {pedals.damper >= 0.7
                      ? 'Damper On'
                      : pedals.damper >= 0.25
                      ? 'Half-Pedal'
                      : 'Damper Pedal'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPedals((p) => ({ ...p, soft: !p.soft }))}
                  aria-pressed={pedals.soft}
                  className={`hidden min-h-[42px] items-center rounded-lg border px-2.5 text-xs font-medium transition-colors sm:inline-flex ${
                    pedals.soft
                      ? 'border-amber-600 bg-amber-50 text-amber-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F5C76B]'
                      : 'border-stone-300 bg-stone-50 text-stone-700 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#C9C0B1]'
                  }`}
                >
                  Soft
                </button>

                <button
                  type="button"
                  onClick={() => setPedals((p) => ({ ...p, sostenuto: !p.sostenuto }))}
                  aria-pressed={pedals.sostenuto}
                  className={`hidden min-h-[42px] items-center rounded-lg border px-2.5 text-xs font-medium transition-colors sm:inline-flex ${
                    pedals.sostenuto
                      ? 'border-amber-600 bg-amber-50 text-amber-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F5C76B]'
                      : 'border-stone-300 bg-stone-50 text-stone-700 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#C9C0B1]'
                  }`}
                >
                  Sostenuto
                </button>

                <select
                  value={voice}
                  onChange={(e) => setVoice(e.target.value as InstrumentVoice)}
                  aria-label="Quick instrument switcher"
                  className="min-h-[42px] rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6] sm:text-sm"
                >
                  {INSTRUMENT_CATALOG.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setLayoutMode((m) =>
                      m === 'panorama88' ? getDefaultLayoutForWidth(window.innerWidth) : 'panorama88'
                    )
                  }
                  className={`min-h-[42px] rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    layoutMode === 'panorama88'
                      ? 'border-amber-600 bg-amber-50 text-amber-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F5C76B]'
                      : 'border-stone-300 bg-stone-50 text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
                  }`}
                >
                  {layoutMode === 'panorama88' ? '88-Key View' : 'Show 88 Keys'}
                </button>

                {layoutMode !== 'panorama88' && (
                  <div className="flex items-center rounded-lg border border-stone-300 bg-stone-50 p-0.5 dark:border-white/12 dark:bg-[#0B0C10]">
                    <button
                      type="button"
                      onClick={() => setBaseOctave((o) => Math.max(minOctave, o - 1))}
                      disabled={baseOctave <= minOctave}
                      aria-label="Octave down"
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md text-stone-700 hover:bg-stone-200 disabled:opacity-30 dark:text-[#E6DFD3] dark:hover:bg-white/10"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="px-2 font-mono text-xs tabular-nums text-stone-700 dark:text-[#C9C0B1] whitespace-nowrap">
                      {visibleKeys[0]?.note}–{visibleKeys[visibleKeys.length - 1]?.note}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBaseOctave((o) => Math.min(maxOctave, o + 1))}
                      disabled={baseOctave >= maxOctave}
                      aria-label="Octave up"
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md text-stone-700 hover:bg-stone-200 disabled:opacity-30 dark:text-[#E6DFD3] dark:hover:bg-white/10"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartOrStopRecording}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isRecording
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Stop Rec</span>
                    </>
                  ) : (
                    <>
                      <Circle className="h-3.5 w-3.5 fill-red-500 text-red-500" />
                      <span>Record</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  aria-label="Toggle dark or light theme"
                  className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label="Toggle fullscreen"
                  className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </>
        )}

        {/* Mobile / Tablet Workspace Tab Strip */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl border border-stone-200 bg-white p-1 dark:border-white/10 dark:bg-[#111318] sm:grid-cols-9 lg:hidden">
          {navItems.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                  : 'text-stone-600 dark:text-[#A89F91]'
              }`}
            >
              {t.shortLabel}
            </button>
          ))}
        </div>

        {/* Active Workspace Panel */}
        <div className="mt-4">
          {activeTab === 'studio' && (
            <StudioPanel
              voice={voice}
              onVoiceChange={setVoice}
              favoriteVoices={favoriteVoices}
              onToggleFavoriteVoice={(v) =>
                setFavoriteVoices((prev) =>
                  prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]
                )
              }
              dualEnabled={dualEnabled}
              onDualToggle={setDualEnabled}
              dualVoice={dualVoice}
              onDualVoiceChange={setDualVoice}
              splitEnabled={splitEnabled}
              onSplitToggle={setSplitEnabled}
              splitLeftVoice={splitLeftVoice}
              onSplitLeftVoiceChange={setSplitLeftVoice}
              splitMidi={splitMidi}
              onSplitMidiChange={setSplitMidi}
              pedals={pedals}
              onPedalsChange={setPedals}
              touchCurve={touchCurve}
              onTouchCurveChange={setTouchCurve}
              effects={effects}
              onEffectsChange={setEffects}
              onApplyPreset={(preset: SoundPreset) => {
                setVoice(preset.voice);
                setEffects((prev) => ({ ...prev, ...preset.effects }));
                showToast(`Preset loaded: ${preset.name}`);
              }}
              onResetEffects={() => setEffects(DEFAULT_EFFECTS)}
              customEffectPresets={customEffectPresets}
              onSaveEffectPreset={(name) => {
                const next: EffectChainPreset = {
                  id: `fx_${Date.now()}`,
                  name,
                  effects: { ...effects },
                };
                setCustomEffectPresets((prev) => [next, ...prev]);
                showToast(`Saved effect chain "${name}"`);
              }}
              onLoadEffectPreset={(preset) => {
                setEffects({ ...DEFAULT_EFFECTS, ...preset.effects });
                showToast(`Loaded effect chain "${preset.name}"`);
              }}
              onDeleteEffectPreset={(id) =>
                setCustomEffectPresets((prev) => prev.filter((p) => p.id !== id))
              }
              metronomeOn={metronomeOn}
              bpm={bpm}
              metronomeBeat={metronomeBeat}
              onToggleMetronome={() => setMetronomeOn((m) => !m)}
              onBpmChange={setBpm}
              isRecording={isRecording}
              isRecordingPaused={isRecordingPaused}
              hasUnsavedTake={hasUnsavedTake}
              isPlayingTake={isPlayingTake}
              onStartOrStopRecording={handleStartOrStopRecording}
              onPauseOrResumeRecording={handlePauseOrResumeRecording}
              onPlayTake={() => {
                if (isPlayingTake) stopPlaybackTimers();
                else playEventsList(recordedEventsRef.current, null);
              }}
              onSaveTake={handleSaveTake}
              savedRecordings={savedRecordings}
              playingSavedId={playingSavedId}
              onPlaySaved={(rec) => {
                if (playingSavedId === rec.id) stopPlaybackTimers();
                else {
                  setVoice(rec.voice);
                  playEventsList(rec.events, rec.id);
                }
              }}
              onRenameSaved={(id, name) =>
                setSavedRecordings((prev) => prev.map((r) => (r.id === id ? { ...r, name } : r)))
              }
              onToggleFavoriteSaved={(id) =>
                setSavedRecordings((prev) =>
                  prev.map((r) => (r.id === id ? { ...r, favorite: !r.favorite } : r))
                )
              }
              onDeleteSaved={(id) =>
                setSavedRecordings((prev) => prev.filter((r) => r.id !== id))
              }
              onExportWav={handleExportWav}
              onExportMidi={handleExportMidi}
              onShareRecording={handleShareRecording}
              exportingWav={exportingWav}
              midiSupported={midiService.isSupported()}
              midiStatus={midiStatus}
              midiInputs={midiInputs}
              midiOutputs={midiOutputs}
              selectedMidiInput={selectedMidiInput}
              selectedMidiOutput={selectedMidiOutput}
              onConnectMidi={handleConnectMidi}
              onSelectMidiInput={(id) => {
                setSelectedMidiInput(id);
                midiService.setSelectedInput(id);
              }}
              onSelectMidiOutput={(id) => {
                setSelectedMidiOutput(id);
                midiService.setSelectedOutput(id);
              }}
              ccMappings={ccMappings}
              learningCcTarget={learningCcTarget}
              onStartLearnCc={setLearningCcTarget}
              onClearCcMapping={(target) =>
                setCcMappings((prev) => prev.filter((m) => m.target !== target))
              }
            />
          )}

          {activeTab === 'guitar' && (
            <GuitarZonePanel
              guitarType={guitarType}
              onGuitarTypeChange={setGuitarType}
              guitarEffects={guitarEffects}
              onGuitarEffectsChange={setGuitarEffects}
              tuningId={guitarTuningId}
              onTuningChange={setGuitarTuningId}
              bpm={bpm}
              metronomeOn={metronomeOn}
              metronomeBeat={metronomeBeat}
              onToggleMetronome={() => setMetronomeOn((m) => !m)}
              onBpmChange={setBpm}
              drumGenreId={drumGenreId}
              isDrumBeatPlaying={isDrumBeatPlaying}
              onSelectDrumGenre={handleSelectDrumGenre}
              onToggleDrumBeatPlay={() => setIsDrumBeatPlaying((p) => !p)}
              onSwitchToDrumsZone={() => setActiveTab('drums')}
              onSwitchToPianoZone={() => setActiveTab('studio')}
              onSwitchToMusicStudio={() => setActiveTab('music')}
              onNotify={showToast}
              onRecordEventForCombined={handleRecordGuitarForCombined}
            />
          )}

          {activeTab === 'drums' && (
            <RealDrumsZonePanel
              masterEffects={drumEffects}
              onMasterEffectsChange={setDrumEffects}
              genreId={drumGenreId}
              tracks={drumTracks}
              stepCount={drumStepCount}
              bpm={drumBpm}
              swing={drumSwing}
              isBeatPlaying={isDrumBeatPlaying}
              currentStep={drumCurrentStep}
              onSelectGenre={handleSelectDrumGenre}
              onTracksChange={setDrumTracks}
              onStepCountChange={setDrumStepCount}
              onBpmChange={setDrumBpm}
              onSwingChange={setDrumSwing}
              onToggleBeatPlay={() => setIsDrumBeatPlaying((p) => !p)}
              onRecordDrumForCombined={handleRecordDrumForCombined}
              onSwitchToPianoZone={() => setActiveTab('studio')}
              onSwitchToGuitarZone={() => setActiveTab('guitar')}
              onSwitchToMusicStudio={() => setActiveTab('music')}
              onNotify={showToast}
            />
          )}

          {activeTab === 'music' && (
            <MusicHubPanel
              voice={voice}
              onVoiceChange={setVoice}
              pedals={pedals}
              onPedalsChange={setPedals}
              effects={effects}
              onPianoVolumeChange={handlePianoChannelAVolume}
              onOpenStudioFx={() => setActiveTab('studio')}
              guitarType={guitarType}
              onGuitarTypeChange={setGuitarType}
              guitarEffects={guitarEffects}
              onGuitarEffectsChange={setGuitarEffects}
              guitarTuningId={guitarTuningId}
              onGuitarTuningChange={setGuitarTuningId}
              onGuitarPluckCombined={handleRecordGuitarForCombined}
              onOpenGuitarZone={() => setActiveTab('guitar')}
              drumEffects={drumEffects}
              drumGenreId={drumGenreId}
              drumBpm={drumBpm}
              isDrumBeatPlaying={isDrumBeatPlaying}
              onDrumEffectsChange={setDrumEffects}
              onSelectDrumGenre={handleSelectDrumGenre}
              onToggleDrumBeatPlay={() => setIsDrumBeatPlaying((p) => !p)}
              onHitDrumPadCombined={handleHitDrumPadInHub}
              onOpenDrumsZone={() => setActiveTab('drums')}
              isCombinedRec={isCombinedRec}
              isCombinedPlaying={isCombinedPlaying}
              playingCombinedId={playingCombinedId}
              combinedCount={combinedCount}
              savedArrangements={savedArrangements}
              exportingCombinedWav={exportingCombinedWav}
              onToggleCombinedRec={handleToggleCombinedRec}
              onPlayCombinedTake={() => {
                if (isCombinedPlaying) stopCombinedPlayback();
                else playCombinedEventsList(combinedEventsRef.current, null);
              }}
              onSaveCombinedArrangement={handleSaveCombinedArrangement}
              onPlaySavedArrangement={(arr) => {
                if (playingCombinedId === arr.id) stopCombinedPlayback();
                else playCombinedEventsList(arr.events, arr.id);
              }}
              onDeleteSavedArrangement={(id) =>
                setSavedArrangements((prev) => prev.filter((a) => a.id !== id))
              }
              onExportCombinedWav={(arr) => void handleExportCombinedWav(arr)}
            />
          )}

          {activeTab === 'daw' && (
            <DawStudioPanel
              project={dawProject}
              savedProjects={savedDawProjects}
              selectedTrackId={selectedTrackId}
              onSelectTrack={setSelectedTrackId}
              onUpdateProject={updateDawProject}
              onSaveProject={() => {
                setSavedDawProjects((prev) => [
                  { ...dawProject, updatedAt: new Date().toISOString() },
                  ...prev.filter((p) => p.id !== dawProject.id),
                ]);
                showToast(`Saved DAW project "${dawProject.name}"`);
              }}
              onNewProject={() => {
                setIsDawPlaying(false);
                releaseAllDawPlaybackNotes();
                noteStore.setPlayheadBeat(0);
                const fresh = createDefaultDawProject(false);
                undoStackRef.current = [];
                redoStackRef.current = [];
                setCanUndo(false);
                setCanRedo(false);
                setDawProject(fresh);
                setSelectedTrackId(fresh.tracks[0].id);
              }}
              onLoadProject={(proj) => {
                setIsDawPlaying(false);
                releaseAllDawPlaybackNotes();
                noteStore.setPlayheadBeat(0);
                undoStackRef.current = [];
                redoStackRef.current = [];
                setCanUndo(false);
                setCanRedo(false);
                setDawProject(proj);
                setSelectedTrackId(proj.tracks[0]?.id ?? 'tr_piano');
                showToast(`Loaded "${proj.name}"`);
              }}
              onDeleteProject={(id) =>
                setSavedDawProjects((prev) => prev.filter((p) => p.id !== id))
              }
              onExportProjectJson={() => {
                const blob = new Blob([JSON.stringify(dawProject, null, 2)], {
                  type: 'application/json',
                });
                downloadBlob(blob, `${dawProject.name.replace(/\s+/g, '_')}.nocturne.json`);
                showToast('Exported DAW project JSON');
              }}
              onImportProjectJson={async (file) => {
                try {
                  const text = await file.text();
                  const parsed = JSON.parse(text) as DawProject;
                  if (!parsed.tracks || !Array.isArray(parsed.tracks) || parsed.tracks.length === 0) {
                    showToast('Invalid DAW project JSON file');
                    return;
                  }
                  setDawProject(parsed);
                  setSelectedTrackId(parsed.tracks[0].id);
                  showToast(`Imported "${parsed.name}"`);
                } catch {
                  showToast('Could not parse project JSON file');
                }
              }}
              isPlaying={isDawPlaying}
              isLoopRecording={isDawLoopRecording}
              onTogglePlay={() => {
                if (isDawPlaying) {
                  setIsDawPlaying(false);
                  releaseAllDawPlaybackNotes();
                } else {
                  setIsSongPlaying(false);
                  stopPlaybackTimers();
                  setIsDawPlaying(true);
                }
              }}
              onStop={() => {
                setIsDawPlaying(false);
                setIsDawLoopRecording(false);
                releaseAllDawPlaybackNotes();
                noteStore.setPlayheadBeat(0);
              }}
              onToggleLoopRecord={() => {
                setIsDawLoopRecording((prev) => {
                  const next = !prev;
                  if (next && !isDawPlaying) {
                    setIsSongPlaying(false);
                    setIsDawPlaying(true);
                  }
                  return next;
                });
              }}
              canUndo={canUndo}
              canRedo={canRedo}
              onUndo={handleDawUndo}
              onRedo={handleDawRedo}
              onQuantize={(gridBeats) => {
                const tr = dawProject.tracks.find((t) => t.id === selectedTrackId);
                if (!tr || tr.notes.length === 0) return;
                const totalBeats = dawProject.bars * dawProject.timeSigNumerator;
                const quantized = tr.notes.map((n) => ({
                  ...n,
                  startBeat: Math.min(
                    totalBeats - gridBeats,
                    Math.max(0, Math.round(n.startBeat / gridBeats) * gridBeats)
                  ),
                  durationBeats: Math.max(
                    gridBeats,
                    Math.round(n.durationBeats / gridBeats) * gridBeats
                  ),
                }));
                updateDawProject(
                  {
                    ...dawProject,
                    tracks: dawProject.tracks.map((t) =>
                      t.id === tr.id ? { ...t, notes: quantized } : t
                    ),
                  },
                  true
                );
                showToast(`Quantized ${tr.name} to ${gridBeats} beat grid`);
              }}
              onAuditionNote={(midi, vel, trVoice) => {
                void pianoEngine.ensureStarted();
                pianoEngine.noteOn(midi, vel, trVoice, 'daw_audition');
                window.setTimeout(() => {
                  pianoEngine.noteOff(midi, trVoice, 'daw_audition');
                }, 320);
              }}
              onExportWav={handleDawExportWav}
              onExportMidi={handleDawExportMidi}
              onExportCompressed={handleDawExportCompressed}
              compressedFormatLabel={compressedFormat ? compressedFormat.ext.toUpperCase() : null}
              exportingAudio={exportingDawAudio}
            />
          )}

          {activeTab === 'ai' && (
            <MusicAiPanel
              recentPlayedNotes={recentPlayedNotes}
              bpm={bpm}
              onAuditionAiResult={handleAuditionAiResult}
              onSendAiToDaw={handleSendAiToDaw}
              onLoadAiAsSong={handleLoadAiAsSong}
            />
          )}

          {activeTab === 'songs' && (
            <SongLibraryPanel
              songs={allSongs}
              favoriteIds={favorites}
              onToggleFavorite={(id) =>
                setFavorites((prev) =>
                  prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                )
              }
              activeSong={activeSong}
              isPlaying={isSongPlaying}
              playbackSpeed={playbackSpeed}
              onSpeedChange={setPlaybackSpeed}
              loopEnabled={loopEnabled}
              loopStartPct={loopStartPct}
              loopEndPct={loopEndPct}
              onLoopToggle={setLoopEnabled}
              onLoopRangeChange={(s, e) => {
                setLoopStartPct(s);
                setLoopEndPct(e);
              }}
              fallingNotesEnabled={fallingNotesEnabled}
              onFallingNotesToggle={setFallingNotesEnabled}
              practiceHand={practiceHand}
              onPracticeHandChange={setPracticeHand}
              onSelectSong={handleSelectSong}
              onTogglePlayPause={() => {
                setIsSongPlaying((p) => {
                  if (p) {
                    pianoEngine.panicStopAll();
                    noteStore.clearAllActiveAndSustained();
                  }
                  return !p;
                });
              }}
              onStopSong={handleStopSong}
              onSeekSong={handleSeekSong}
              onImportMidiFile={handleImportMidiFile}
              onExportSongMidi={(song) => {
                const blob = exportSongToMidiBlob(song);
                downloadBlob(blob, `${song.title.replace(/\s+/g, '_')}.mid`);
                showToast(`Exported "${song.title}" as MIDI`);
              }}
            />
          )}

          {activeTab === 'learn' && (
            <LearnModePanel
              activeLesson={activeLesson}
              lessonStep={lessonStep}
              progress={learnProgress}
              quizTargetMidi={quizTargetMidi}
              quizStreak={quizStreak}
              sessionAccuracyPct={sessionAccuracyPct}
              onStartLesson={(lesson) => {
                learnStatsRef.current = { attempts: 0, hits: 0 };
                setSessionAccuracyPct(100);
                setActiveLesson(lesson);
                setLessonStep(0);
                setQuizTargetMidi(null);
                setBaseOctave(3);
              }}
              onStopLesson={() => {
                setActiveLesson(null);
                setLessonStep(0);
              }}
              onResetProgress={() => {
                learnStatsRef.current = { attempts: 0, hits: 0 };
                setSessionAccuracyPct(100);
                setLearnProgress({
                  completedLessonIds: [],
                  totalNotesHit: 0,
                  bestStreak: 0,
                  history: [],
                });
              }}
              onStartNoteQuiz={() => {
                learnStatsRef.current = { attempts: 0, hits: 0 };
                setSessionAccuracyPct(100);
                setActiveLesson(null);
                const pool = ALL_88_KEYS.filter((k) => k.midi >= 48 && k.midi <= 72);
                setQuizTargetMidi(pool[Math.floor(Math.random() * pool.length)].midi);
                setQuizStreak(0);
              }}
              onStopNoteQuiz={() => setQuizTargetMidi(null)}
              onPlayReferenceNotes={(midis) => handleAuditionNotesSeq([midis], 650)}
              onOpenFallingNotesPractice={() => {
                setActiveTab('songs');
                setFallingNotesEnabled(true);
                handleSelectSong(BUILTIN_SONGS[0], true);
              }}
            />
          )}

          {activeTab === 'tools' && (
            <ToolsPanel
              scaleRootIdx={scaleRootIdx}
              scaleFormulaId={scaleFormulaId}
              onScaleChange={(rootIdx, formulaId) => {
                setScaleRootIdx(rootIdx);
                setScaleFormulaId(formulaId);
              }}
              onAuditionNotesSeq={handleAuditionNotesSeq}
              arpEnabled={arpEnabled}
              arpPattern={arpPattern}
              arpOctaves={arpOctaves}
              onArpChange={(enabled, pattern, octaves) => {
                setArpEnabled(enabled);
                setArpPattern(pattern);
                setArpOctaves(octaves);
              }}
              layoutMode={layoutMode}
              onLayoutModeChange={setLayoutMode}
              labelMode={labelMode}
              onLabelModeChange={setLabelMode}
              keyZoom={keyZoom}
              onKeyZoomChange={setKeyZoom}
              theme={theme}
              onThemeToggle={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleFullscreen}
              onResetPreferences={() => {
                setTheme('dark');
                setVoice('grand');
                setDualEnabled(false);
                setSplitEnabled(false);
                setLabelMode('notes');
                setTouchCurve('medium');
                setLayoutMode(getDefaultLayoutForWidth(window.innerWidth));
                setEffects(DEFAULT_EFFECTS);
                showToast('Restored default studio preferences');
              }}
            />
          )}
        </div>
      </main>

      {/* Clean Footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-10 text-xs text-stone-500 dark:text-[#7D766B] sm:px-6">
        <span>
          88-Key Piano · Guitar Zone · Real Drums Studio · Connected 3-Channel Mixer · Multi-Track DAW · Gemini AI
        </span>
        <span className="font-mono tabular-nums">Nocturne Grand Studio</span>
      </footer>
    </div>
  );
}
