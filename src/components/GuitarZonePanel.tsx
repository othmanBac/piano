import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Circle,
  Disc,
  Download,
  FileAudio,
  FolderOpen,
  Guitar,
  Layers,
  Mic,
  MicOff,
  Pause,
  Piano,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { guitarEngine } from '../audio/guitarEngine';
import { DRUM_GENRE_PRESETS } from '../data/drumsData';
import {
  DEFAULT_GUITAR_EFFECTS,
  GUITAR_AMP_MODELS,
  GUITAR_CHORD_LIBRARY,
  GUITAR_EFFECT_PRESETS,
  GUITAR_LESSONS,
  GUITAR_PROGRESSIONS,
  GUITAR_SCALES,
  GUITAR_TUNINGS,
  GUITAR_TYPES,
  midiToGuitarNoteName,
  NOTE_NAMES_SHARP,
} from '../data/guitarTheory';
import { DrumGenreId } from '../types/drums';
import {
  ChordCategory,
  GuitarAmpModel,
  GuitarChordDef,
  GuitarEffectsSettings,
  GuitarLesson,
  GuitarRecordedEvent,
  GuitarSavedTake,
  GuitarStudioProject,
  GuitarType,
} from '../types/guitar';
import { DifficultyLevel } from '../types/piano';
import {
  exportGuitarEventsToWavBlob,
  exportGuitarTracksToWavBlob,
} from '../utils/guitarWavExporter';
import { ChordDiagramSvg } from './ChordDiagramSvg';
import { InteractiveGuitarDeck } from './InteractiveGuitarDeck';

interface GuitarZonePanelProps {
  guitarType: GuitarType;
  onGuitarTypeChange: (t: GuitarType) => void;
  guitarEffects: GuitarEffectsSettings;
  onGuitarEffectsChange: (next: GuitarEffectsSettings) => void;
  tuningId: string;
  onTuningChange: (id: string) => void;
  bpm: number;
  metronomeOn: boolean;
  metronomeBeat: number;
  onToggleMetronome: () => void;
  onBpmChange: (bpm: number) => void;

  // Connected Real Drums Groove Sync
  drumGenreId: DrumGenreId;
  isDrumBeatPlaying: boolean;
  onSelectDrumGenre: (id: DrumGenreId) => void;
  onToggleDrumBeatPlay: () => void;
  onSwitchToDrumsZone: () => void;

  // Connected Studio & Zone Switching
  onSwitchToPianoZone: () => void;
  onSwitchToMusicStudio: () => void;
  onNotify: (msg: string) => void;
  onRecordEventForCombined?: (ev: {
    stringIdx: number;
    fret: number;
    midi: number;
    velocity: number;
    guitarType: GuitarType;
  }) => void;
}

const GUITAR_SAVED_TAKES_KEY = 'nocturne_guitar_takes_v1';
const GUITAR_PROJECTS_KEY = 'nocturne_guitar_projects_v1';
const GUITAR_LEARN_KEY = 'nocturne_guitar_learn_v1';

const CHORD_CATEGORIES: Array<'All' | ChordCategory> = [
  'All',
  'Major',
  'Minor',
  '7th',
  'Maj7',
  'm7',
  'Suspended',
  'Power',
  'Add9',
];

function loadStorage<T>(key: string, fallback: T): T {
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

function createDefaultGuitarProject(): GuitarStudioProject {
  return {
    id: `gproj_${Date.now()}`,
    name: 'Guitar Session 01',
    bpm: 100,
    bars: 4,
    updatedAt: new Date().toISOString(),
    tracks: [
      { id: 'gtr_rhythm', name: 'Rhythm Guitar', guitarType: 'acoustic', volume: 0.9, muted: false, solo: false, armed: true, color: '#E5A93C', events: [] },
      { id: 'gtr_lead', name: 'Lead Electric', guitarType: 'electric', volume: 0.85, muted: false, solo: false, armed: false, color: '#60A5FA', events: [] },
      { id: 'gtr_bass', name: 'Bass Guitar', guitarType: 'bass', volume: 0.88, muted: false, solo: false, armed: false, color: '#34D399', events: [] },
      { id: 'gtr_12str', name: '12-String Harmony', guitarType: 'twelve_string', volume: 0.78, muted: false, solo: false, armed: false, color: '#F472B6', events: [] },
    ],
  };
}

// Autocorrelation pitch estimator for optional Live Microphone Tuner
function estimatePitchHz(buf: Float32Array, sampleRate: number): number | null {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.015) return null;

  const minLag = Math.floor(sampleRate / 420);
  const maxLag = Math.floor(sampleRate / 70);
  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < buf.length - lag; i++) {
      corr += buf[i] * buf[i + lag];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  return bestLag > 0 ? sampleRate / bestLag : null;
}

export const GuitarZonePanel: React.FC<GuitarZonePanelProps> = React.memo(({
  guitarType,
  onGuitarTypeChange,
  guitarEffects,
  onGuitarEffectsChange,
  tuningId,
  onTuningChange,
  bpm,
  metronomeOn,
  metronomeBeat,
  onToggleMetronome,
  onBpmChange,
  drumGenreId,
  isDrumBeatPlaying,
  onSelectDrumGenre,
  onToggleDrumBeatPlay,
  onSwitchToDrumsZone,
  onSwitchToPianoZone,
  onSwitchToMusicStudio,
  onNotify,
  onRecordEventForCombined,
}) => {
  const [subTab, setSubTab] = useState<'fx' | 'learn' | 'studio' | 'jam'>('fx');
  const [selectedChord, setSelectedChord] = useState<GuitarChordDef | null>(GUITAR_CHORD_LIBRARY[0]);
  const [chordCat, setChordCat] = useState<'All' | ChordCategory>('All');
  const [scaleRootIdx, setScaleRootIdx] = useState(4); // E
  const [scaleId, setScaleId] = useState('minor_pentatonic');

  // Guitar Lessons & Progress
  const [lessonFilter, setLessonFilter] = useState<'All' | DifficultyLevel>('All');
  const [activeLesson, setActiveLesson] = useState<GuitarLesson | null>(null);
  const [lessonStep, setLessonStep] = useState(0);
  const [completedLessons, setCompletedLessons] = useState<string[]>(() =>
    loadStorage<string[]>(GUITAR_LEARN_KEY, [])
  );

  // Chord Progression Practice
  const [activeProgId, setActiveProgId] = useState<string | null>(null);
  const [progChordIdx, setProgChordIdx] = useState(0);

  // Virtual Tuner
  const [tunerTargetMidi, setTunerTargetMidi] = useState(40);
  const [tunerDetectedLabel, setTunerDetectedLabel] = useState('E2 · Ready');
  const [tunerCents, setTunerCents] = useState(0);
  const [micTunerActive, setMicTunerActive] = useState(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRafRef = useRef<number>(0);

  // Guitar Solo Recorder + Multi-Track Studio
  const [isRec, setIsRec] = useState(false);
  const [isRecPaused, setIsRecPaused] = useState(false);
  const [isPlayingTake, setIsPlayingTake] = useState(false);
  const [takeName, setTakeName] = useState('Acoustic Take');
  const [savedTakes, setSavedTakes] = useState<GuitarSavedTake[]>(() =>
    loadStorage<GuitarSavedTake[]>(GUITAR_SAVED_TAKES_KEY, [])
  );
  const [exportingWav, setExportingWav] = useState(false);

  const recEventsRef = useRef<GuitarRecordedEvent[]>([]);
  const [recCount, setRecCount] = useState(0);
  const recStartRef = useRef(0);
  const recAccumMsRef = useRef(0);
  const playTimersRef = useRef<number[]>([]);

  // Multi-track Guitar Project
  const [studioProject, setStudioProject] = useState<GuitarStudioProject>(() =>
    createDefaultGuitarProject()
  );
  const [savedProjects, setSavedProjects] = useState<GuitarStudioProject[]>(() =>
    loadStorage<GuitarStudioProject[]>(GUITAR_PROJECTS_KEY, [])
  );
  const [selectedTrackId, setSelectedTrackId] = useState('gtr_rhythm');
  const [isMultiLoopRec, setIsMultiLoopRec] = useState(false);
  const [isMultiPlaying, setIsMultiPlaying] = useState(false);
  const multiLoopStartRef = useRef(0);

  // Persist storage
  useEffect(() => {
    try {
      localStorage.setItem(GUITAR_SAVED_TAKES_KEY, JSON.stringify(savedTakes));
    } catch {
      // ignore
    }
  }, [savedTakes]);

  useEffect(() => {
    try {
      localStorage.setItem(GUITAR_PROJECTS_KEY, JSON.stringify(savedProjects));
    } catch {
      // ignore
    }
  }, [savedProjects]);

  useEffect(() => {
    try {
      localStorage.setItem(GUITAR_LEARN_KEY, JSON.stringify(completedLessons));
    } catch {
      // ignore
    }
  }, [completedLessons]);

  const tuning = useMemo(
    () => GUITAR_TUNINGS.find((t) => t.id === tuningId) ?? GUITAR_TUNINGS[0],
    [tuningId]
  );

  // Stop timers & mic on unmount
  useEffect(() => {
    return () => {
      playTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
      micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  // Chord Progression Loop synced to BPM
  useEffect(() => {
    if (!activeProgId) return;
    const prog = GUITAR_PROGRESSIONS.find((p) => p.id === activeProgId);
    if (!prog) return;

    let step = 0;
    const playStep = () => {
      const cid = prog.chordIds[step % prog.chordIds.length];
      const chord = GUITAR_CHORD_LIBRARY.find((c) => c.id === cid);
      if (chord) {
        setSelectedChord(chord);
        setProgChordIdx(step % prog.chordIds.length);
        const notes = chord.frets
          .map((f, sIdx) => (f >= 0 ? { midi: tuning.openMidis[sIdx] + f, stringIdx: sIdx } : null))
          .filter((x): x is { midi: number; stringIdx: number } => Boolean(x));
        guitarEngine.strumChord(notes, 'down', 0.022, 0.8, guitarType);
      }
      step += 1;
    };

    playStep();
    const barMs = Math.round((60 / bpm) * 4 * 1000);
    const id = window.setInterval(playStep, barMs);
    return () => window.clearInterval(id);
  }, [activeProgId, bpm, tuning.openMidis, guitarType]);

  // Multi-Track Loop Sequencer Playback
  useEffect(() => {
    if (!isMultiPlaying && !isMultiLoopRec) return;
    const loopDurationMs = Math.round((60 / bpm) * 4 * studioProject.bars * 1000);
    multiLoopStartRef.current = performance.now();
    const timers: number[] = [];

    const scheduleCycle = () => {
      const anySolo = studioProject.tracks.some((t) => t.solo);
      studioProject.tracks.forEach((tr) => {
        if (tr.muted || (anySolo && !tr.solo)) return;
        tr.events.forEach((ev) => {
          const id = window.setTimeout(() => {
            guitarEngine.pluckString(ev.midi, ev.velocity * tr.volume, tr.guitarType, 0, 0);
          }, ev.timestampMs % loopDurationMs);
          timers.push(id);
        });
      });
    };

    scheduleCycle();
    const cycleId = window.setInterval(() => {
      multiLoopStartRef.current = performance.now();
      scheduleCycle();
    }, loopDurationMs);

    return () => {
      window.clearInterval(cycleId);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [isMultiPlaying, isMultiLoopRec, bpm, studioProject]);

  // Handle every live pluck/strum note on the guitar neck
  const handlePluckNote = useCallback(
    (stringIdx: number, fret: number, midi: number, velocity: number) => {
      // Update tuner readout
      setTunerTargetMidi(midi);
      setTunerDetectedLabel(`${midiToGuitarNoteName(midi)} · In Tune`);
      setTunerCents(0);

      // Forward to Connected Piano + Guitar Music Studio if recording together
      onRecordEventForCombined?.({ stringIdx, fret, midi, velocity, guitarType });

      // Check active lesson progress
      if (activeLesson && lessonStep < activeLesson.steps.length) {
        const targets = activeLesson.steps[lessonStep];
        const hit = targets.some((t) => t.stringIdx === stringIdx && t.fret === fret);
        if (hit) {
          const nextIdx = lessonStep + 1;
          if (nextIdx >= activeLesson.steps.length) {
            setCompletedLessons((prev) =>
              prev.includes(activeLesson.id) ? prev : [...prev, activeLesson.id]
            );
            onNotify(`Guitar lesson completed: ${activeLesson.title}`);
            setActiveLesson(null);
            setLessonStep(0);
          } else {
            setLessonStep(nextIdx);
          }
        }
      }

      // Solo recording capture
      if (isRec && !isRecPaused) {
        const ts = recAccumMsRef.current + (performance.now() - recStartRef.current);
        recEventsRef.current.push({
          id: `gev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestampMs: ts,
          stringIdx,
          fret,
          midi,
          velocity,
          guitarType,
        });
        setRecCount(recEventsRef.current.length);
      }

      // Multi-track loop recording capture
      if (isMultiLoopRec) {
        const loopMs = Math.round((60 / bpm) * 4 * studioProject.bars * 1000);
        const relMs = (performance.now() - multiLoopStartRef.current) % loopMs;
        const armedTrack =
          studioProject.tracks.find((t) => t.armed) ??
          studioProject.tracks.find((t) => t.id === selectedTrackId);
        if (armedTrack) {
          const ev: GuitarRecordedEvent = {
            id: `mgev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestampMs: relMs,
            stringIdx,
            fret,
            midi,
            velocity,
            guitarType: armedTrack.guitarType,
          };
          setStudioProject((prev) => ({
            ...prev,
            updatedAt: new Date().toISOString(),
            tracks: prev.tracks.map((tr) =>
              tr.id === armedTrack.id ? { ...tr, events: [...tr.events, ev] } : tr
            ),
          }));
        }
      }
    },
    [
      guitarType,
      onRecordEventForCombined,
      activeLesson,
      lessonStep,
      onNotify,
      isRec,
      isRecPaused,
      isMultiLoopRec,
      bpm,
      studioProject.bars,
      studioProject.tracks,
      selectedTrackId,
    ]
  );

  // Mic Tuner toggle
  const handleToggleMicTuner = async () => {
    if (micTunerActive) {
      if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
      micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
      setMicTunerActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const { pianoEngine } = await import('../audio/pianoEngine');
      const ctx = pianoEngine.getAudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      setMicTunerActive(true);

      const loop = () => {
        analyser.getFloatTimeDomainData(buf);
        const hz = estimatePitchHz(buf, ctx.sampleRate);
        if (hz) {
          const midiFloat = 69 + 12 * Math.log2(hz / 440);
          const nearest = Math.round(midiFloat);
          const cents = Math.round((midiFloat - nearest) * 100);
          setTunerTargetMidi(nearest);
          setTunerCents(cents);
          setTunerDetectedLabel(
            `${midiToGuitarNoteName(nearest)} · ${cents === 0 ? 'In Tune' : `${cents > 0 ? '+' : ''}${cents} cents`}`
          );
        }
        micRafRef.current = requestAnimationFrame(loop);
      };
      micRafRef.current = requestAnimationFrame(loop);
    } catch {
      onNotify('Microphone access unavailable — click any tuning peg to tune by ear.');
    }
  };

  // Solo Take Controls
  const playTakeEvents = (events: GuitarRecordedEvent[]) => {
    playTimersRef.current.forEach((id) => window.clearTimeout(id));
    playTimersRef.current = [];
    if (events.length === 0) return;

    setIsPlayingTake(true);
    let maxMs = 0;
    events.forEach((ev) => {
      if (ev.timestampMs > maxMs) maxMs = ev.timestampMs;
      playTimersRef.current.push(
        window.setTimeout(() => {
          guitarEngine.pluckString(ev.midi, ev.velocity, ev.guitarType, 0, 0);
        }, ev.timestampMs)
      );
    });
    playTimersRef.current.push(
      window.setTimeout(() => setIsPlayingTake(false), maxMs + 1400)
    );
  };

  const handleToggleRec = () => {
    if (isRec) {
      setIsRec(false);
      setIsRecPaused(false);
      onNotify(`Guitar recording stopped (${recEventsRef.current.length} notes)`);
      return;
    }
    recEventsRef.current = [];
    setRecCount(0);
    recAccumMsRef.current = 0;
    recStartRef.current = performance.now();
    setIsRecPaused(false);
    setIsRec(true);
  };

  const handlePauseResumeRec = () => {
    if (!isRec) return;
    if (!isRecPaused) {
      recAccumMsRef.current += performance.now() - recStartRef.current;
      setIsRecPaused(true);
    } else {
      recStartRef.current = performance.now();
      setIsRecPaused(false);
    }
  };

  const handleSaveTake = () => {
    if (recEventsRef.current.length === 0) return;
    const events = [...recEventsRef.current];
    const durationMs = events.reduce((m, e) => Math.max(m, e.timestampMs), 0) + 1200;
    const take: GuitarSavedTake = {
      id: `gtake_${Date.now()}`,
      name: takeName.trim() || `Guitar Take ${savedTakes.length + 1}`,
      createdAt: new Date().toISOString(),
      durationMs,
      guitarType,
      events,
    };
    setSavedTakes((prev) => [take, ...prev]);
    onNotify(`Saved "${take.name}"`);
  };

  const handleExportTakeWav = async (events: GuitarRecordedEvent[], label: string) => {
    if (events.length === 0) return;
    setExportingWav(true);
    try {
      const blob = await exportGuitarEventsToWavBlob(events, guitarEffects.volume);
      downloadBlob(blob, `${label.replace(/\s+/g, '_')}.wav`);
      onNotify(`Exported "${label}.wav"`);
    } finally {
      setExportingWav(false);
    }
  };

  const handleExportMultiWav = async () => {
    setExportingWav(true);
    try {
      const blob = await exportGuitarTracksToWavBlob(studioProject.tracks, guitarEffects.volume);
      downloadBlob(blob, `${studioProject.name.replace(/\s+/g, '_')}.wav`);
      onNotify(`Exported multi-track "${studioProject.name}.wav"`);
    } finally {
      setExportingWav(false);
    }
  };

  const filteredChords = useMemo(() => {
    if (chordCat === 'All') return GUITAR_CHORD_LIBRARY;
    return GUITAR_CHORD_LIBRARY.filter((c) => c.category === chordCat);
  }, [chordCat]);

  const filteredLessons = useMemo(() => {
    if (lessonFilter === 'All') return GUITAR_LESSONS;
    return GUITAR_LESSONS.filter((l) => l.level === lessonFilter);
  }, [lessonFilter]);

  const guidedTargets =
    activeLesson && lessonStep < activeLesson.steps.length ? activeLesson.steps[lessonStep] : [];

  return (
    <div className="space-y-5">
      {/* Top Guitar Zone Hero Bar: 5 Guitar Types + Instant Piano / Music Studio Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm dark:border-white/10 dark:bg-[#111318] sm:p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-[#9A9284]">
            <Guitar className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
            <span>Guitar Zone</span>
            <span aria-hidden="true">·</span>
            <span>6-String Studio & Effects Rig</span>
          </div>
          <h2
            className="font-serif text-2xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Interactive Guitar Workstation
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSwitchToPianoZone}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3] whitespace-nowrap"
          >
            <Piano className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
            <span>Switch to Piano Zone</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToMusicStudio}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-[#E5A93C] dark:text-[#090A0D] dark:hover:bg-[#f0b951] whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Connect Piano + Guitar</span>
          </button>
        </div>
      </div>

      {/* 5 Guitar Types Selector */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {GUITAR_TYPES.map((gt) => {
          const active = guitarType === gt.id;
          return (
            <button
              key={gt.id}
              type="button"
              onClick={() => onGuitarTypeChange(gt.id)}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-amber-600 bg-amber-50 dark:border-[#E5A93C] dark:bg-[#E5A93C]/12'
                  : 'border-stone-200 bg-white hover:bg-stone-50 dark:border-white/10 dark:bg-[#111318] dark:hover:bg-white/5'
              }`}
            >
              <span
                className={`text-xs font-semibold ${
                  active ? 'text-amber-900 dark:text-[#F5C76B]' : 'text-stone-900 dark:text-[#F4EFE6]'
                }`}
              >
                {gt.name}
              </span>
              <span className="mt-0.5 line-clamp-2 text-[11px] text-stone-500 dark:text-[#9A9284]">
                {gt.tagline}
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive Virtual 6-String Guitar Deck */}
      <InteractiveGuitarDeck
        guitarType={guitarType}
        tuningId={tuningId}
        selectedChord={selectedChord}
        scaleRootIdx={scaleRootIdx}
        scaleId={scaleId}
        guidedTargets={guidedTargets}
        onPluckNote={handlePluckNote}
        onSelectChord={setSelectedChord}
      />

      {/* Guitar Zone Sub-Workspace Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white p-2 dark:border-white/10 dark:bg-[#111318]">
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'fx', label: 'Effects & Amp Rack', icon: Sliders },
              { id: 'learn', label: 'Learn, Chords & Tuner', icon: BookOpen },
              { id: 'studio', label: 'Guitar Studio & WAV', icon: FileAudio },
              { id: 'jam', label: 'Guitar & Drum Jam', icon: Disc },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  subTab === item.id
                    ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                    : 'text-stone-700 hover:bg-stone-100 dark:text-[#C9C0B1] dark:hover:bg-white/5'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Independent Quick Guitar Volume & Metronome Sync */}
        <div className="flex flex-wrap items-center gap-3 px-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onGuitarEffectsChange({ ...guitarEffects, muted: !guitarEffects.muted })
              }
              aria-label={guitarEffects.muted ? 'Unmute guitar' : 'Mute guitar'}
              className="text-stone-700 dark:text-[#C9C0B1]"
            >
              {guitarEffects.muted ? (
                <VolumeX className="h-4 w-4 text-red-500" />
              ) : (
                <Volume2 className="h-4 w-4 text-amber-600 dark:text-[#E5A93C]" />
              )}
            </button>
            <span className="text-xs font-medium text-stone-600 dark:text-[#A89F91]">Guitar Vol</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={guitarEffects.volume}
              aria-label="Guitar Master Volume"
              onChange={(e) =>
                onGuitarEffectsChange({ ...guitarEffects, volume: Number(e.target.value) })
              }
              className="concert-slider w-24"
            />
            <span className="w-8 font-mono text-[11px] tabular-nums text-stone-500 dark:text-[#9A9284]">
              {guitarEffects.muted ? '0%' : `${Math.round(guitarEffects.volume * 100)}%`}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleMetronome}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap ${
              metronomeOn
                ? 'border-amber-600 bg-amber-600 text-white dark:border-[#E5A93C] dark:bg-[#E5A93C] dark:text-[#090A0D]'
                : 'border-stone-300 bg-stone-50 text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Metronome {bpm} BPM</span>
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: GUITAR EFFECTS PEDALBOARD & AMP SIMULATOR */}
      {subTab === 'fx' && (
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3 dark:border-white/8">
            <div>
              <h3
                className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Guitar Effects Pedalboard & Amp Simulator
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                Clean, Distortion, Overdrive, Chorus, Reverb, Delay, Phaser, Wah & Amp Cabinet Simulation
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['clean', 'overdrive', 'distortion'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    if (mode === 'clean') {
                      onGuitarEffectsChange({
                        ...guitarEffects,
                        driveMode: 'clean',
                        overdrive: 0,
                        distortion: 0,
                      });
                    } else if (mode === 'overdrive') {
                      onGuitarEffectsChange({
                        ...guitarEffects,
                        driveMode: 'overdrive',
                        overdrive: Math.max(0.45, guitarEffects.overdrive),
                      });
                    } else {
                      onGuitarEffectsChange({
                        ...guitarEffects,
                        driveMode: 'distortion',
                        distortion: Math.max(0.65, guitarEffects.distortion),
                      });
                    }
                  }}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold capitalize transition-colors ${
                    guitarEffects.driveMode === mode
                      ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : 'border border-stone-300 bg-stone-50 text-stone-700 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#C9C0B1]'
                  }`}
                >
                  {mode}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onGuitarEffectsChange(DEFAULT_GUITAR_EFFECTS)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Clean</span>
              </button>
            </div>
          </div>

          {/* Tone Presets */}
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-stone-500 dark:text-[#9A9284]">
              Tone Presets:
            </span>
            {GUITAR_EFFECT_PRESETS.map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() => {
                  if (pr.guitarType) onGuitarTypeChange(pr.guitarType);
                  onGuitarEffectsChange({ ...guitarEffects, ...pr.effects });
                  onNotify(`Loaded guitar tone: ${pr.name}`);
                }}
                className="min-h-[32px] rounded-md border border-stone-200 bg-stone-50 px-2.5 text-xs font-medium text-stone-800 hover:bg-amber-50 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#E6DFD3] dark:hover:bg-[#E5A93C]/15"
              >
                {pr.name}
              </button>
            ))}
          </div>

          {/* Pedal Sliders Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                { key: 'overdrive', label: 'Overdrive', modeOn: 'overdrive' as const },
                { key: 'distortion', label: 'Distortion', modeOn: 'distortion' as const },
                { key: 'chorus', label: 'Chorus' },
                { key: 'reverb', label: 'Reverb' },
                { key: 'delay', label: 'Delay' },
                { key: 'phaser', label: 'Phaser' },
              ] as const
            ).map((fx) => {
              const val = guitarEffects[fx.key];
              return (
                <div
                  key={fx.key}
                  className="rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                      {fx.label}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-[#E5A93C]">
                      {Math.round(val * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={val}
                    aria-label={`Guitar ${fx.label} intensity`}
                    onChange={(e) => {
                      const num = Number(e.target.value);
                      onGuitarEffectsChange({
                        ...guitarEffects,
                        [fx.key]: num,
                        ...('modeOn' in fx && num > 0.02 ? { driveMode: fx.modeOn } : {}),
                      });
                    }}
                    className="concert-slider w-full"
                  />
                </div>
              );
            })}

            {/* Wah Pedal Control */}
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                  Wah Pedal
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onGuitarEffectsChange({ ...guitarEffects, autoWah: !guitarEffects.autoWah })
                  }
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    guitarEffects.autoWah
                      ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : 'border border-stone-300 text-stone-600 dark:border-white/15 dark:text-[#A89F91]'
                  }`}
                >
                  {guitarEffects.autoWah ? 'Auto-Wah On' : 'Manual'}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={guitarEffects.wah}
                aria-label="Guitar Wah sweep"
                onChange={(e) =>
                  onGuitarEffectsChange({ ...guitarEffects, wah: Number(e.target.value) })
                }
                className="concert-slider w-full"
              />
            </div>

            {/* Amp Simulator */}
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                  Amp Simulator
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onGuitarEffectsChange({
                      ...guitarEffects,
                      ampEnabled: !guitarEffects.ampEnabled,
                    })
                  }
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    guitarEffects.ampEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'border border-stone-300 text-stone-600 dark:border-white/15 dark:text-[#A89F91]'
                  }`}
                >
                  {guitarEffects.ampEnabled ? 'Active' : 'Bypassed'}
                </button>
              </div>
              <select
                value={guitarEffects.ampModel}
                onChange={(e) =>
                  onGuitarEffectsChange({
                    ...guitarEffects,
                    ampModel: e.target.value as GuitarAmpModel,
                  })
                }
                aria-label="Guitar Amp Simulator Model"
                className="mb-2 min-h-[32px] w-full rounded border border-stone-300 bg-white px-2 text-xs text-stone-900 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]"
              >
                {GUITAR_AMP_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={guitarEffects.ampIntensity}
                aria-label="Guitar Amp Simulator Intensity"
                onChange={(e) =>
                  onGuitarEffectsChange({
                    ...guitarEffects,
                    ampIntensity: Number(e.target.value),
                  })
                }
                className="concert-slider w-full"
              />
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: GUITAR LEARNING, CHORD DIAGRAMS, SCALES, PROGRESSIONS & VIRTUAL TUNER */}
      {subTab === 'learn' && (
        <div className="space-y-5">
          {/* Interactive Chord Library & Diagrams */}
          <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3
                  className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Interactive Chord Library & Diagrams
                </h3>
                <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                  Click any chord diagram to load the shape onto the fretboard and hear it strummed
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {CHORD_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setChordCat(cat)}
                    className={`min-h-[30px] rounded-md px-2.5 text-xs font-medium ${
                      chordCat === cat
                        ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                        : 'bg-stone-100 text-stone-700 dark:bg-[#0B0C10] dark:text-[#C9C0B1]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
              {filteredChords.map((ch) => {
                const isSel = selectedChord?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setSelectedChord(ch);
                      const notes = ch.frets
                        .map((f, sIdx) =>
                          f >= 0 ? { midi: tuning.openMidis[sIdx] + f, stringIdx: sIdx } : null
                        )
                        .filter((x): x is { midi: number; stringIdx: number } => Boolean(x));
                      guitarEngine.strumChord(notes, 'down', 0.024, 0.84, guitarType);
                    }}
                    className={`flex flex-col items-center rounded-lg border p-2.5 transition-colors ${
                      isSel
                        ? 'border-amber-600 bg-amber-50 text-stone-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/12 dark:text-[#F6F1E8]'
                        : 'border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100 dark:border-white/8 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
                    }`}
                  >
                    <span className="text-xs font-bold">{ch.id}</span>
                    <ChordDiagramSvg chord={ch} active={isSel} />
                    <span className="text-[10px] text-stone-500 dark:text-[#9A9284]">
                      {ch.category}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Guitar Scales + Chord Progressions */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Scales & Exercises */}
            <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
              <h3
                className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F6F1E8]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Guitar Scales & Fretboard Overlay
              </h3>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-[#9A9284]">
                Highlight any scale across all 15 frets and audition the scale ascending
              </p>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={scaleRootIdx}
                  onChange={(e) => setScaleRootIdx(Number(e.target.value))}
                  aria-label="Guitar scale root note"
                  className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
                >
                  {NOTE_NAMES_SHARP.map((n, idx) => (
                    <option key={n} value={idx}>
                      Root: {n}
                    </option>
                  ))}
                </select>
                <select
                  value={scaleId}
                  onChange={(e) => setScaleId(e.target.value)}
                  aria-label="Guitar scale formula"
                  className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
                >
                  {GUITAR_SCALES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs text-stone-600 dark:text-[#A89F91]">
                  {GUITAR_SCALES.find((s) => s.id === scaleId)?.styleHint}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const def = GUITAR_SCALES.find((s) => s.id === scaleId);
                    if (!def || def.intervals.length === 0) return;
                    const seq = [...def.intervals, 12];
                    seq.forEach((iv, i) => {
                      guitarEngine.pluckString(
                        48 + scaleRootIdx + iv,
                        0.82,
                        guitarType,
                        i * 0.24,
                        0
                      );
                    });
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-[#E5A93C] dark:text-[#090A0D]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Play Scale</span>
                </button>
              </div>
            </div>

            {/* Chord Progression Practice */}
            <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3
                    className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F6F1E8]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Chord Progression Practice
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                    Auto-strums each bar at {bpm} BPM so you can jam along
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs tabular-nums text-stone-600 dark:text-[#C9C0B1]">
                    {bpm} BPM
                  </span>
                  <input
                    type="range"
                    min={50}
                    max={180}
                    value={bpm}
                    aria-label="Practice BPM"
                    onChange={(e) => onBpmChange(Number(e.target.value))}
                    className="concert-slider w-20"
                  />
                </div>
              </div>

              <div className="mt-3 space-y-2 max-h-48 overflow-y-auto pr-1">
                {GUITAR_PROGRESSIONS.map((pr) => {
                  const running = activeProgId === pr.id;
                  return (
                    <div
                      key={pr.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 ${
                        running
                          ? 'border-amber-600 bg-amber-50 dark:border-[#E5A93C] dark:bg-[#E5A93C]/12'
                          : 'border-stone-200 bg-stone-50 dark:border-white/8 dark:bg-[#0B0C10]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                          {pr.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[11px] text-stone-500 dark:text-[#9A9284]">
                          {pr.chordIds.map((cid, idx) => (
                            <span
                              key={`${cid}_${idx}`}
                              className={
                                running && progChordIdx === idx
                                  ? 'font-bold text-amber-700 dark:text-[#F5C76B]'
                                  : ''
                              }
                            >
                              {idx > 0 ? '→ ' : ''}
                              {cid}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (running) setActiveProgId(null);
                          else {
                            onBpmChange(pr.bpm);
                            setActiveProgId(pr.id);
                          }
                        }}
                        className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-3 text-xs font-semibold ${
                          running
                            ? 'bg-red-600 text-white'
                            : 'bg-stone-900 text-white dark:bg-white/12 dark:hover:bg-white/20'
                        }`}
                      >
                        {running ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
                        <span>{running ? 'Stop' : 'Loop'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interactive Lessons + Virtual Tuner & Tuning Guide */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Guitar Lessons */}
            <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3
                    className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F6F1E8]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Interactive Guitar Lessons ({completedLessons.length}/{GUITAR_LESSONS.length})
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                    Follow emerald targets on the neck above to complete each exercise
                  </p>
                </div>
                <div className="flex gap-1">
                  {(['All', 'Beginner', 'Intermediate', 'Advanced'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLessonFilter(lvl)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                        lessonFilter === lvl
                          ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                          : 'bg-stone-100 text-stone-700 dark:bg-[#0B0C10] dark:text-[#C9C0B1]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              {activeLesson && (
                <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-50 p-3 text-xs dark:bg-emerald-500/10">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-emerald-950 dark:text-emerald-200">
                      Active: {activeLesson.title} (Step {lessonStep + 1}/{activeLesson.steps.length})
                    </strong>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveLesson(null);
                        setLessonStep(0);
                      }}
                      className="rounded border border-emerald-600/30 px-2 py-0.5 text-[11px] font-medium text-emerald-900 dark:text-emerald-200"
                    >
                      Exit
                    </button>
                  </div>
                  <p className="mt-1 text-emerald-900/80 dark:text-emerald-200/80">
                    {activeLesson.hintText}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                {filteredLessons.map((les) => {
                  const done = completedLessons.includes(les.id);
                  const isCurr = activeLesson?.id === les.id;
                  return (
                    <div
                      key={les.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50 p-2.5 dark:border-white/8 dark:bg-[#0B0C10]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                          {done && <Award className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                          <span className="truncate">{les.title}</span>
                        </div>
                        <div className="truncate text-[11px] text-stone-500 dark:text-[#8E867A]">
                          {les.level} · {les.category} · {les.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveLesson(les);
                          setLessonStep(0);
                        }}
                        className="shrink-0 rounded-md bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 dark:bg-white/12 dark:hover:bg-white/20"
                      >
                        {isCurr ? 'Restart' : 'Start'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Virtual Tuner & Tuning Guide */}
            <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3
                    className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F6F1E8]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Virtual Tuner & Tuning Guide
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                    Switch alternate tunings, play reference pitches, or tune with microphone
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleToggleMicTuner()}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                    micTunerActive
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-stone-300 bg-stone-50 text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
                  }`}
                >
                  {micTunerActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                  <span>{micTunerActive ? 'Mic Listening' : 'Mic Tuner'}</span>
                </button>
              </div>

              <select
                value={tuningId}
                onChange={(e) => onTuningChange(e.target.value)}
                aria-label="Select guitar tuning"
                className="mb-3 min-h-[38px] w-full rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              >
                {GUITAR_TUNINGS.map((tu) => (
                  <option key={tu.id} value={tu.id}>
                    {tu.name} — {tu.description}
                  </option>
                ))}
              </select>

              {/* Precision Cents Needle Gauge */}
              <div className="mb-3 rounded-lg border border-stone-200 bg-stone-950 p-3 text-center text-white dark:border-white/10">
                <div className="font-mono text-lg font-bold text-amber-400 tabular-nums">
                  {tunerDetectedLabel}
                </div>
                <div className="relative mx-auto mt-2 h-2 w-full max-w-xs rounded-full bg-white/15">
                  <div className="absolute top-0 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-emerald-400" />
                  <div
                    className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400 transition-transform"
                    style={{ left: `${Math.max(5, Math.min(95, 50 + tunerCents))}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between px-4 font-mono text-[10px] text-stone-400">
                  <span>-50c Flat</span>
                  <span>0c</span>
                  <span>+50c Sharp</span>
                </div>
              </div>

              {/* 6 Tuning Pegs */}
              <div className="grid grid-cols-6 gap-1.5">
                {tuning.openMidis.map((midi, idx) => (
                  <button
                    key={`${idx}_${midi}`}
                    type="button"
                    onClick={() => {
                      guitarEngine.playTunerReference(midi);
                      setTunerTargetMidi(midi);
                      setTunerCents(0);
                      setTunerDetectedLabel(`${tuning.labels[idx]} · Reference Tone`);
                    }}
                    className={`flex min-h-[46px] flex-col items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                      tunerTargetMidi === midi
                        ? 'border-amber-600 bg-amber-50 text-amber-950 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F5C76B]'
                        : 'border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100 dark:border-white/8 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
                    }`}
                  >
                    <span className="font-mono text-[10px] text-stone-400">Str {6 - idx}</span>
                    <span>{tuning.labels[idx]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: GUITAR RECORDING STUDIO, MULTI-TRACK LOOP REC & WAV EXPORT */}
      {subTab === 'studio' && (
        <div className="space-y-5">
          {/* Solo Guitar Recorder + Saved Takes */}
          <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3 dark:border-white/8">
              <div>
                <h3
                  className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Guitar Performance Recorder & WAV Export
                </h3>
                <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                  Record riffs, fingerpicking, and strums with instant playback and 44.1kHz WAV export
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-stone-500 dark:text-[#9A9284]">
                {recCount} events captured
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleRec}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                  isRec
                    ? 'bg-red-600 text-white'
                    : 'bg-stone-900 text-white dark:bg-white/15 dark:hover:bg-white/25'
                }`}
              >
                {isRec ? <Square className="h-3.5 w-3.5 fill-current" /> : <Circle className="h-3.5 w-3.5 fill-red-500 text-red-500" />}
                <span>{isRec ? 'Stop Recording' : 'Start Recording'}</span>
              </button>

              {isRec && (
                <button
                  type="button"
                  onClick={handlePauseResumeRec}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  {isRecPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  <span>{isRecPaused ? 'Resume' : 'Pause'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => playTakeEvents(recEventsRef.current)}
                disabled={recCount === 0 || isPlayingTake}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 disabled:opacity-40 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{isPlayingTake ? 'Playing...' : 'Play Take'}</span>
              </button>

              <input
                type="text"
                value={takeName}
                onChange={(e) => setTakeName(e.target.value)}
                aria-label="Recording name"
                className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              />

              <button
                type="button"
                onClick={handleSaveTake}
                disabled={recCount === 0}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white disabled:opacity-40 dark:bg-[#E5A93C] dark:text-[#090A0D]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Take</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExportTakeWav(recEventsRef.current, takeName)}
                disabled={recCount === 0 || exportingWav}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 disabled:opacity-40 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exportingWav ? 'Rendering...' : 'Export WAV'}</span>
              </button>
            </div>

            {savedTakes.length > 0 && (
              <div className="mt-4 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-stone-50 px-3 dark:divide-white/8 dark:border-white/8 dark:bg-[#0B0C10]">
                {savedTakes.map((tk) => (
                  <div key={tk.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <div className="text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                        {tk.name}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-stone-500 dark:text-[#8E867A]">
                        {tk.guitarType} · {tk.events.length} notes · {(tk.durationMs / 1000).toFixed(1)}s
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => playTakeEvents(tk.events)}
                        className="rounded-md bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white dark:bg-white/12"
                      >
                        Play
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExportTakeWav(tk.events, tk.name)}
                        className="rounded-md border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 dark:border-white/12 dark:text-[#E6DFD3]"
                      >
                        WAV
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSavedTakes((prev) => prev.filter((x) => x.id !== tk.id))
                        }
                        aria-label={`Delete ${tk.name}`}
                        className="p-1 text-stone-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Multi-Track Guitar Loop Studio + Save/Load Projects */}
          <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3 dark:border-white/8">
              <div>
                <h3
                  className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Multi-Track Guitar Loop Studio
                </h3>
                <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                  Overdub Rhythm, Lead, Bass & 12-String layers in sync with Metronome ({bpm} BPM · Beat {metronomeBeat + 1}/4)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  value={studioProject.name}
                  onChange={(e) =>
                    setStudioProject((p) => ({ ...p, name: e.target.value }))
                  }
                  aria-label="Guitar project name"
                  className="min-h-[34px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs font-semibold text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSavedProjects((prev) => [
                      { ...studioProject, updatedAt: new Date().toISOString() },
                      ...prev.filter((p) => p.id !== studioProject.id),
                    ]);
                    onNotify(`Saved guitar project "${studioProject.name}"`);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportMultiWav()}
                  disabled={exportingWav}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export Multi-WAV</span>
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMultiPlaying((p) => !p)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                  isMultiPlaying
                    ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                    : 'bg-stone-900 text-white dark:bg-white/15'
                }`}
              >
                {isMultiPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                <span>{isMultiPlaying ? 'Stop Loop' : 'Play Loop'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMultiLoopRec((r) => {
                    const next = !r;
                    if (next && !isMultiPlaying) setIsMultiPlaying(true);
                    return next;
                  });
                }}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold ${
                  isMultiLoopRec
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-stone-300 bg-stone-50 text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
                }`}
              >
                <Circle className="h-3 w-3 fill-current" />
                <span>{isMultiLoopRec ? 'Loop Recording On' : 'Loop Overdub'}</span>
              </button>

              <select
                value={studioProject.bars}
                onChange={(e) =>
                  setStudioProject((p) => ({ ...p, bars: Number(e.target.value) }))
                }
                aria-label="Loop bar length"
                className="min-h-[36px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              >
                <option value={2}>2 Bars Loop</option>
                <option value={4}>4 Bars Loop</option>
                <option value={8}>8 Bars Loop</option>
              </select>
            </div>

            <div className="mt-3 space-y-2">
              {studioProject.tracks.map((tr) => (
                <div
                  key={tr.id}
                  onClick={() => setSelectedTrackId(tr.id)}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-2.5 ${
                    selectedTrackId === tr.id
                      ? 'border-amber-600 bg-amber-50/70 dark:border-[#E5A93C] dark:bg-[#E5A93C]/10'
                      : 'border-stone-200 bg-stone-50 dark:border-white/8 dark:bg-[#0B0C10]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: tr.color }}
                    />
                    <div>
                      <div className="text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                        {tr.name}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-stone-500 dark:text-[#8E867A]">
                        {tr.guitarType} · {tr.events.length} plucks
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setStudioProject((p) => ({
                          ...p,
                          tracks: p.tracks.map((x) =>
                            x.id === tr.id ? { ...x, armed: !x.armed } : { ...x, armed: false }
                          ),
                        }));
                      }}
                      className={`rounded px-2 py-1 text-[11px] font-semibold ${
                        tr.armed
                          ? 'bg-red-600 text-white'
                          : 'border border-stone-300 text-stone-600 dark:border-white/12 dark:text-[#A89F91]'
                      }`}
                    >
                      Arm
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setStudioProject((p) => ({
                          ...p,
                          tracks: p.tracks.map((x) =>
                            x.id === tr.id ? { ...x, muted: !x.muted } : x
                          ),
                        }));
                      }}
                      className={`rounded px-2 py-1 text-[11px] font-semibold ${
                        tr.muted
                          ? 'bg-amber-600 text-white'
                          : 'border border-stone-300 text-stone-600 dark:border-white/12 dark:text-[#A89F91]'
                      }`}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setStudioProject((p) => ({
                          ...p,
                          tracks: p.tracks.map((x) =>
                            x.id === tr.id ? { ...x, solo: !x.solo } : x
                          ),
                        }));
                      }}
                      className={`rounded px-2 py-1 text-[11px] font-semibold ${
                        tr.solo
                          ? 'bg-emerald-600 text-white'
                          : 'border border-stone-300 text-stone-600 dark:border-white/12 dark:text-[#A89F91]'
                      }`}
                    >
                      S
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={tr.volume}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setStudioProject((p) => ({
                          ...p,
                          tracks: p.tracks.map((x) => (x.id === tr.id ? { ...x, volume: v } : x)),
                        }));
                      }}
                      aria-label={`${tr.name} volume`}
                      className="concert-slider w-20"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setStudioProject((p) => ({
                          ...p,
                          tracks: p.tracks.map((x) =>
                            x.id === tr.id ? { ...x, events: [] } : x
                          ),
                        }));
                      }}
                      className="rounded border border-stone-300 px-2 py-1 text-[11px] text-stone-600 hover:text-red-500 dark:border-white/12 dark:text-[#A89F91]"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {savedProjects.length > 0 && (
              <div className="mt-4 border-t border-stone-200 pt-3 dark:border-white/8">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-stone-700 dark:text-[#C9C0B1]">
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Saved Guitar Studio Projects</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {savedProjects.map((proj) => (
                    <div
                      key={proj.id}
                      className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs dark:border-white/8 dark:bg-[#0B0C10]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setIsMultiPlaying(false);
                          setIsMultiLoopRec(false);
                          setStudioProject(proj);
                          onNotify(`Loaded "${proj.name}"`);
                        }}
                        className="font-semibold text-stone-900 hover:underline dark:text-[#F4EFE6]"
                      >
                        {proj.name}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSavedProjects((prev) => prev.filter((x) => x.id !== proj.id))
                        }
                        aria-label={`Delete project ${proj.name}`}
                        className="text-stone-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: GUITAR & REAL DRUMS GROOVE JAM */}
      {subTab === 'jam' && (
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4 dark:border-white/8">
            <div>
              <h3
                className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Guitar & Real Drums Live Jam
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                Trigger any of the 20 Real Drum Genres directly inside Guitar Zone and practice chords or solos over live percussion
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleDrumBeatPlay}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                  isDrumBeatPlaying
                    ? 'bg-red-600 text-white'
                    : 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                }`}
              >
                {isDrumBeatPlaying ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Stop Drum Beat</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play Drum Beat</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onSwitchToDrumsZone}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
              >
                <Disc className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
                <span>Open Real Drums Zone</span>
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
            {DRUM_GENRE_PRESETS.map((g) => {
              const active = g.id === drumGenreId;
              const playingHere = active && isDrumBeatPlaying;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    if (active) {
                      onToggleDrumBeatPlay();
                    } else {
                      onSelectDrumGenre(g.id);
                      if (!isDrumBeatPlaying) onToggleDrumBeatPlay();
                    }
                  }}
                  className={`flex flex-col justify-between rounded-lg border p-3 text-left transition-colors ${
                    playingHere
                      ? 'border-amber-600 bg-amber-600 text-white dark:border-[#E5A93C] dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : active
                      ? 'border-amber-600 bg-amber-50 text-stone-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F6F1E8]'
                      : 'border-stone-200 bg-stone-50 text-stone-900 hover:bg-stone-100 dark:border-white/8 dark:bg-[#0B0C10] dark:text-[#F4EFE6]'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">{g.name}</div>
                    <div className="mt-0.5 font-mono text-[10px] opacity-80">
                      {g.regionTag} · {g.bpm} BPM
                    </div>
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold">
                    {playingHere ? (
                      <>
                        <Pause className="h-3 w-3 fill-current" />
                        <span>Playing</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 fill-current" />
                        <span>Jam Groove</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
