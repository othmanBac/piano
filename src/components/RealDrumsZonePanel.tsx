import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle,
  Copy,
  Disc,
  Download,
  Edit3,
  FileAudio,
  Flame,
  FolderOpen,
  Globe,
  Guitar,
  Layers,
  Pause,
  Piano,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { drumsEngine } from '../audio/drumsEngine';
import {
  DEFAULT_DRUM_MASTER_EFFECTS,
  DEFAULT_PAD_OVERRIDE_EFFECTS,
  DRUM_EFFECT_PRESETS,
  DRUM_GENRE_PRESETS,
  DRUM_PAD_CATALOG,
  padShortcutLookup,
} from '../data/drumsData';
import {
  DrumFilterType,
  DrumGenreId,
  DrumMasterEffects,
  DrumPadId,
  DrumPadOverrideEffects,
  DrumRecordedEvent,
  DrumSequencerTrack,
  SavedDrumPatternProject,
  SavedDrumTake,
} from '../types/drums';
import {
  exportDrumPatternToWavBlob,
  exportDrumsEventsToWavBlob,
} from '../utils/drumsWavExporter';
import { DrumKitStage3D } from './DrumKitStage3D';

interface RealDrumsZonePanelProps {
  masterEffects: DrumMasterEffects;
  onMasterEffectsChange: (next: DrumMasterEffects) => void;
  genreId: DrumGenreId;
  tracks: DrumSequencerTrack[];
  stepCount: 16 | 32;
  bpm: number;
  swing: number;
  isBeatPlaying: boolean;
  currentStep: number;
  onSelectGenre: (genreId: DrumGenreId) => void;
  onTracksChange: (tracks: DrumSequencerTrack[]) => void;
  onStepCountChange: (count: 16 | 32) => void;
  onBpmChange: (bpm: number) => void;
  onSwingChange: (swing: number) => void;
  onToggleBeatPlay: () => void;
  onRecordDrumForCombined?: (padId: DrumPadId, velocity: number) => void;
  onSwitchToPianoZone: () => void;
  onSwitchToGuitarZone: () => void;
  onSwitchToMusicStudio: () => void;
  onNotify: (msg: string) => void;
}

const DRUM_TAKES_KEY = 'nocturne_drum_takes_v1';
const DRUM_PATTERNS_KEY = 'nocturne_drum_patterns_v1';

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

export const RealDrumsZonePanel: React.FC<RealDrumsZonePanelProps> = React.memo(({
  masterEffects,
  onMasterEffectsChange,
  genreId,
  tracks,
  stepCount,
  bpm,
  swing,
  isBeatPlaying,
  currentStep,
  onSelectGenre,
  onTracksChange,
  onStepCountChange,
  onBpmChange,
  onSwingChange,
  onToggleBeatPlay,
  onRecordDrumForCombined,
  onSwitchToPianoZone,
  onSwitchToGuitarZone,
  onSwitchToMusicStudio,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'kit' | 'beatmaker' | 'fx' | 'studio'>('kit');
  const [activePads, setActivePads] = useState<Set<DrumPadId>>(new Set());
  const [selectedPadId, setSelectedPadId] = useState<DrumPadId>('kick');
  const [fxScope, setFxScope] = useState<'master' | 'pad'>('master');
  const [padOverrideState, setPadOverrideState] = useState<DrumPadOverrideEffects>(() =>
    drumsEngine.getPadOverride('kick')
  );

  // Beat Maker controls
  const [copiedTracks, setCopiedTracks] = useState<DrumSequencerTrack[] | null>(null);
  const [addTrackPadId, setAddTrackPadId] = useState<DrumPadId>('bendir');
  const [quantizeMode, setQuantizeMode] = useState<'1/16' | '1/8' | 'triplet'>('1/16');
  const [patternName, setPatternName] = useState('Moroccan Fusion Beat');
  const [savedPatterns, setSavedPatterns] = useState<SavedDrumPatternProject[]>(() =>
    loadStorage<SavedDrumPatternProject[]>(DRUM_PATTERNS_KEY, [])
  );

  // Live Drum Recording Studio
  const [isRec, setIsRec] = useState(false);
  const [isRecPaused, setIsRecPaused] = useState(false);
  const [isPlayingTake, setIsPlayingTake] = useState(false);
  const [recCount, setRecCount] = useState(0);
  const [takeName, setTakeName] = useState('Drum Groove Take');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [savedTakes, setSavedTakes] = useState<SavedDrumTake[]>(() =>
    loadStorage<SavedDrumTake[]>(DRUM_TAKES_KEY, [])
  );
  const [exportingWav, setExportingWav] = useState(false);

  const recEventsRef = useRef<DrumRecordedEvent[]>([]);
  const recStartRef = useRef(0);
  const recAccumMsRef = useRef(0);
  const playTimersRef = useRef<number[]>([]);
  const padTimersRef = useRef<Map<DrumPadId, number>>(new Map());
  const isRecRef = useRef(isRec);
  isRecRef.current = isRec;
  const isRecPausedRef = useRef(isRecPaused);
  isRecPausedRef.current = isRecPaused;

  useEffect(() => {
    drumsEngine.prewarmAllSamples();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DRUM_TAKES_KEY, JSON.stringify(savedTakes));
    } catch {
      // ignore
    }
  }, [savedTakes]);

  useEffect(() => {
    try {
      localStorage.setItem(DRUM_PATTERNS_KEY, JSON.stringify(savedPatterns));
    } catch {
      // ignore
    }
  }, [savedPatterns]);

  useEffect(() => {
    return () => {
      playTimersRef.current.forEach((id) => window.clearTimeout(id));
      padTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    setPadOverrideState(drumsEngine.getPadOverride(selectedPadId));
  }, [selectedPadId]);

  const flashPad = useCallback((padId: DrumPadId) => {
    setActivePads((prev) => {
      const next = new Set(prev);
      next.add(padId);
      return next;
    });
    const oldTimer = padTimersRef.current.get(padId);
    if (oldTimer) window.clearTimeout(oldTimer);
    const tid = window.setTimeout(() => {
      setActivePads((prev) => {
        const next = new Set(prev);
        next.delete(padId);
        return next;
      });
    }, 125);
    padTimersRef.current.set(padId, tid);
  }, []);

  const handleHitPad = useCallback(
    (padId: DrumPadId, velocity = 0.9) => {
      drumsEngine.triggerPad(padId, velocity);
      flashPad(padId);
      setSelectedPadId(padId);
      onRecordDrumForCombined?.(padId, velocity);

      if (isRecRef.current && !isRecPausedRef.current) {
        const ts = recAccumMsRef.current + (performance.now() - recStartRef.current);
        recEventsRef.current.push({
          id: `dev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestampMs: ts,
          padId,
          velocity,
        });
        setRecCount(recEventsRef.current.length);
      }
    },
    [flashPad, onRecordDrumForCombined]
  );

  const handleTriggerDoubleBassRoll = useCallback(() => {
    const offsets = [0, 0.08, 0.16, 0.24, 0.32, 0.4];
    offsets.forEach((off, idx) => {
      const pad: DrumPadId = idx % 2 === 0 ? 'kick' : 'kick2';
      drumsEngine.triggerPad(pad, 0.94, off);
      window.setTimeout(() => flashPad(pad), Math.round(off * 1000));
    });
  }, [flashPad]);

  // Computer Keyboard Drum Shortcuts
  const shortcutMap = useMemo(() => padShortcutLookup(), []);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      const padId = shortcutMap.get(key);
      if (padId) {
        e.preventDefault();
        handleHitPad(padId, 0.92);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutMap, handleHitPad]);

  const worldPads = useMemo(
    () => DRUM_PAD_CATALOG.filter((p) => p.category === 'world'),
    []
  );
  const animeSfxPads = useMemo(
    () => DRUM_PAD_CATALOG.filter((p) => p.category === 'anime_sfx'),
    []
  );
  const activeGenreMeta = useMemo(
    () => DRUM_GENRE_PRESETS.find((g) => g.id === genreId) ?? DRUM_GENRE_PRESETS[0],
    [genreId]
  );
  const selectedPadMeta = useMemo(
    () => DRUM_PAD_CATALOG.find((p) => p.id === selectedPadId) ?? DRUM_PAD_CATALOG[0],
    [selectedPadId]
  );

  // Beat Maker Matrix Handlers
  const toggleStepCell = (trackIdx: number, stepIdx: number) => {
    const next = tracks.map((tr, i) => {
      if (i !== trackIdx) return tr;
      const steps = [...tr.steps];
      while (steps.length < stepCount) steps.push(0);
      const cur = steps[stepIdx] ?? 0;
      steps[stepIdx] = cur === 0 ? 1 : cur === 1 ? 2 : 0;
      return { ...tr, steps };
    });
    onTracksChange(next);
  };

  const handleDuplicate16To32 = () => {
    onStepCountChange(32);
    const next = tracks.map((tr) => {
      const first16 = Array.from({ length: 16 }, (_, i) => tr.steps[i] ?? 0);
      return { ...tr, steps: [...first16, ...first16] };
    });
    onTracksChange(next);
    onNotify('Expanded beat pattern from 16 to 32 steps');
  };

  const handleQuantizePattern = () => {
    const next = tracks.map((tr) => {
      const steps = Array.from({ length: stepCount }, (_, i) => tr.steps[i] ?? 0);
      if (quantizeMode === '1/8') {
        for (let i = 0; i < stepCount; i++) {
          if (i % 2 === 1 && steps[i] > 0) {
            steps[i - 1] = Math.max(steps[i - 1], steps[i]);
            steps[i] = 0;
          }
        }
      } else if (quantizeMode === 'triplet') {
        for (let i = 0; i < stepCount; i++) {
          if (i % 3 === 2 && steps[i] > 0) {
            steps[i - 1] = Math.max(steps[i - 1], steps[i]);
            steps[i] = 0;
          }
        }
      }
      return { ...tr, steps };
    });
    onTracksChange(next);
    onNotify(`Quantized drum pattern to ${quantizeMode} grid`);
  };

  const handleAddTrack = () => {
    const meta = DRUM_PAD_CATALOG.find((p) => p.id === addTrackPadId);
    if (!meta) return;
    onTracksChange([
      ...tracks,
      {
        padId: meta.id,
        label: meta.shortLabel,
        muted: false,
        solo: false,
        volume: 0.9,
        steps: Array.from({ length: stepCount }, () => 0),
      },
    ]);
    onNotify(`Added ${meta.name} track to sequencer`);
  };

  const handleSavePatternProject = () => {
    const item: SavedDrumPatternProject = {
      id: `dpat_${Date.now()}`,
      name: patternName.trim() || `${activeGenreMeta.name} Pattern`,
      genreId,
      bpm,
      swing,
      stepCount,
      updatedAt: new Date().toISOString(),
      tracks: tracks.map((t) => ({ ...t, steps: [...t.steps] })),
      masterEffects: { ...masterEffects },
    };
    setSavedPatterns((prev) => [item, ...prev]);
    onNotify(`Saved drum pattern "${item.name}"`);
  };

  const handleExportPatternWav = async () => {
    setExportingWav(true);
    try {
      const blob = await exportDrumPatternToWavBlob(
        tracks,
        bpm,
        swing,
        stepCount,
        2,
        masterEffects.muted ? 0 : masterEffects.volume
      );
      downloadBlob(blob, `${activeGenreMeta.name.replace(/\s+/g, '_')}_Beat_${bpm}BPM.wav`);
      onNotify(`Exported 2-cycle Beat WAV (${bpm} BPM)`);
    } finally {
      setExportingWav(false);
    }
  };

  // Live Drum Recorder Controls
  const handleToggleRec = () => {
    if (isRec) {
      setIsRec(false);
      setIsRecPaused(false);
      onNotify(`Drum recording stopped (${recEventsRef.current.length} hits)`);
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

  const playRecordedTake = (events: DrumRecordedEvent[]) => {
    playTimersRef.current.forEach((id) => window.clearTimeout(id));
    playTimersRef.current = [];
    if (events.length === 0) return;

    setIsPlayingTake(true);
    let maxMs = 0;
    events.forEach((ev) => {
      if (ev.timestampMs > maxMs) maxMs = ev.timestampMs;
      playTimersRef.current.push(
        window.setTimeout(() => {
          drumsEngine.triggerPad(ev.padId, ev.velocity);
          flashPad(ev.padId);
        }, ev.timestampMs)
      );
    });
    playTimersRef.current.push(
      window.setTimeout(() => setIsPlayingTake(false), maxMs + 1000)
    );
  };

  const handleSaveTake = () => {
    if (recEventsRef.current.length === 0) return;
    const events = [...recEventsRef.current];
    const durationMs = events.reduce((m, e) => Math.max(m, e.timestampMs), 0) + 900;
    const take: SavedDrumTake = {
      id: `dtake_${Date.now()}`,
      name: takeName.trim() || `Drum Take ${savedTakes.length + 1}`,
      createdAt: new Date().toISOString(),
      durationMs,
      bpm,
      events,
    };
    setSavedTakes((prev) => [take, ...prev]);
    onNotify(`Saved drum take "${take.name}"`);
  };

  const handleExportTakeWav = async (events: DrumRecordedEvent[], label: string) => {
    if (events.length === 0) return;
    setExportingWav(true);
    try {
      const blob = await exportDrumsEventsToWavBlob(
        events,
        masterEffects.muted ? 0 : masterEffects.volume
      );
      downloadBlob(blob, `${label.replace(/\s+/g, '_')}.wav`);
      onNotify(`Exported "${label}.wav"`);
    } finally {
      setExportingWav(false);
    }
  };

  const updatePadOverrideField = <K extends keyof DrumPadOverrideEffects>(
    field: K,
    val: DrumPadOverrideEffects[K]
  ) => {
    const next = { ...padOverrideState, [field]: val };
    setPadOverrideState(next);
    drumsEngine.setPadOverride(selectedPadId, next);
  };

  const diagnostics = drumsEngine.getDiagnostics();

  return (
    <div className="space-y-5">
      {/* Top Real Drums Hero & Zone Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3.5 shadow-sm dark:border-white/10 dark:bg-[#111318] sm:p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-[#9A9284]">
            <Disc className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
            <span>REAL DRUMS ZONE</span>
            <span aria-hidden="true">·</span>
            <span>3D Acoustic Kit · Moroccan & World Percussion · 20 Genres · Anime SFX</span>
          </div>
          <h2
            className="font-serif text-2xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Real Drums & Beat Production Studio
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSwitchToPianoZone}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3] whitespace-nowrap"
          >
            <Piano className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
            <span>Piano Zone</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToGuitarZone}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3] whitespace-nowrap"
          >
            <Guitar className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
            <span>Guitar Zone</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToMusicStudio}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-[#E5A93C] dark:text-[#090A0D] whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Piano + Guitar + Drums</span>
          </button>
        </div>
      </div>

      {/* Persistent 3D Interactive Drum Kit Stage */}
      <DrumKitStage3D
        activePads={activePads}
        selectedPadId={selectedPadId}
        onHitPad={handleHitPad}
        onTriggerDoubleBassRoll={handleTriggerDoubleBassRoll}
      />

      {/* Sub-Tabs & Quick Master Drum Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white p-2 dark:border-white/10 dark:bg-[#111318]">
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'kit', label: 'World Drums & Anime SFX', icon: Globe },
              { id: 'beatmaker', label: 'Beat Maker & 20 Genres', icon: Flame },
              { id: 'fx', label: 'Per-Pad & Master FX', icon: Sliders },
              { id: 'studio', label: 'Drums Studio & WAV', icon: FileAudio },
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

        <div className="flex flex-wrap items-center gap-3 px-2">
          <button
            type="button"
            onClick={onToggleBeatPlay}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap ${
              isBeatPlaying
                ? 'bg-red-600 text-white'
                : 'bg-stone-900 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
            }`}
          >
            {isBeatPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
            <span>{isBeatPlaying ? `Stop Beat (${activeGenreMeta.name})` : `Play ${activeGenreMeta.name}`}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onMasterEffectsChange({ ...masterEffects, muted: !masterEffects.muted })
              }
              aria-label={masterEffects.muted ? 'Unmute drums' : 'Mute drums'}
              className="text-stone-700 dark:text-[#C9C0B1]"
            >
              {masterEffects.muted ? (
                <VolumeX className="h-4 w-4 text-red-500" />
              ) : (
                <Volume2 className="h-4 w-4 text-amber-600 dark:text-[#E5A93C]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={masterEffects.volume}
              aria-label="Real Drums Master Volume"
              onChange={(e) =>
                onMasterEffectsChange({ ...masterEffects, volume: Number(e.target.value) })
              }
              className="concert-slider w-24"
            />
            <span className="w-8 font-mono text-[11px] tabular-nums text-stone-500 dark:text-[#9A9284]">
              {masterEffects.muted ? '0%' : `${Math.round(masterEffects.volume * 100)}%`}
            </span>
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: MOROCCAN & WORLD DRUMS + ANIME & SPECIAL SFX */}
      {subTab === 'kit' && (
        <div className="space-y-5">
          {/* Moroccan & World Percussion Bank */}
          <section className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3 dark:border-white/8">
              <div>
                <h3
                  className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Moroccan & World Drums
                </h3>
                <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                  Authentic Bendir, Derbouka, Ta&apos;arija, Tbel, Djembe, Congas, Bongos, Tabla, Cajon, Japanese Taiko & Electronic World Pad
                </p>
              </div>
              <span className="font-mono text-[11px] text-amber-700 dark:text-[#E5A93C]">
                Keys [5–0] supported
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {worldPads.map((pad) => {
                const hit = activePads.has(pad.id);
                const sel = selectedPadId === pad.id;
                return (
                  <button
                    key={pad.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleHitPad(pad.id, 0.92);
                    }}
                    className={`flex min-h-[82px] flex-col justify-between rounded-xl border p-3 text-left transition-transform ${
                      hit
                        ? 'scale-95 border-amber-500 bg-amber-500 text-stone-950'
                        : sel
                        ? 'border-amber-600 bg-amber-50/80 text-stone-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F6F1E8]'
                        : 'border-stone-200 bg-stone-50 text-stone-900 hover:bg-stone-100 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6] dark:hover:bg-white/8'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: pad.accentColor }}
                      />
                      {pad.shortcut && (
                        <span className="font-mono text-[10px] opacity-75">[{pad.shortcut}]</span>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-snug">{pad.name}</div>
                      <div className="mt-0.5 line-clamp-1 text-[10px] opacity-75">
                        {pad.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Anime & Special Sound Effects Library */}
          <section className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3 dark:border-white/8">
              <div>
                <h3
                  className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Anime & Special Sound Effects (Original Synth Bank)
                </h3>
                <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                  17 custom-synthesized Anime Impacts, Sword Slashes, Magic Sweeps, Explosions, Risers, Bass Drops, Glitches & Sci-Fi triggers
                </p>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-700 dark:text-[#E5A93C]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>17 Original SFX Pads</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {animeSfxPads.map((pad) => {
                const hit = activePads.has(pad.id);
                const sel = selectedPadId === pad.id;
                return (
                  <button
                    key={pad.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleHitPad(pad.id, 0.94);
                    }}
                    className={`flex min-h-[78px] flex-col justify-between rounded-xl border p-2.5 text-left transition-transform ${
                      hit
                        ? 'scale-95 border-amber-500 bg-amber-500 text-stone-950'
                        : sel
                        ? 'border-amber-600 bg-amber-50/80 text-stone-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F6F1E8]'
                        : 'border-stone-200 bg-stone-50 text-stone-900 hover:bg-stone-100 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6] dark:hover:bg-white/8'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: pad.accentColor }}
                      />
                      <span className="font-mono text-[10px] opacity-65">SFX</span>
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-snug">{pad.name}</div>
                      <div className="mt-0.5 line-clamp-1 text-[10px] opacity-75">
                        {pad.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: BEAT MAKER (16/32 STEPS) & 20 DRUM GENRES */}
      {subTab === 'beatmaker' && (
        <div className="space-y-5">
          {/* 20 Drum Genres & Rhythms Selector */}
          <section className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3 dark:border-white/8">
              <div>
                <h3
                  className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  20 Drum Genres & Authentic Rhythm Presets
                </h3>
                <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                  Switch instantly between Moroccan Chaabi, Aita, Gnawa, Rai, Brazilian Funk, Drift Phonk, Trap, Drill, Metal, Jazz & EDM
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-[#E5A93C]">
                Active: {activeGenreMeta.name} ({bpm} BPM)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5">
              {DRUM_GENRE_PRESETS.map((g) => {
                const active = g.id === genreId;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectGenre(g.id)}
                    className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-amber-600 bg-amber-600 text-white dark:border-[#E5A93C] dark:bg-[#E5A93C] dark:text-[#090A0D]'
                        : 'border-stone-200 bg-stone-50 text-stone-900 hover:bg-stone-100 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6] dark:hover:bg-white/8'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{g.name}</div>
                    <div
                      className={`mt-0.5 font-mono text-[10px] ${
                        active ? 'opacity-90' : 'text-stone-500 dark:text-[#9A9284]'
                      }`}
                    >
                      {g.regionTag} · {g.bpm} BPM
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 16/32 Step Sequencer Matrix */}
          <section className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3 dark:border-white/8">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleBeatPlay}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 text-xs font-semibold ${
                    isBeatPlaying
                      ? 'bg-red-600 text-white'
                      : 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                  }`}
                >
                  {isBeatPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  <span>{isBeatPlaying ? 'Stop Loop' : 'Play Loop'}</span>
                </button>

                <div className="flex rounded-lg border border-stone-300 bg-stone-50 p-0.5 dark:border-white/12 dark:bg-[#0B0C10]">
                  {([16, 32] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => onStepCountChange(cnt)}
                      className={`min-h-[32px] rounded-md px-2.5 text-xs font-semibold ${
                        stepCount === cnt
                          ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                          : 'text-stone-700 dark:text-[#C9C0B1]'
                      }`}
                    >
                      {cnt} Steps
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 dark:border-white/10 dark:bg-[#0B0C10]">
                  <span className="text-[11px] font-medium text-stone-600 dark:text-[#A89F91]">
                    BPM
                  </span>
                  <input
                    type="range"
                    min={45}
                    max={210}
                    value={bpm}
                    aria-label="Drum sequencer BPM"
                    onChange={(e) => onBpmChange(Number(e.target.value))}
                    className="concert-slider w-20"
                  />
                  <span className="w-8 font-mono text-xs tabular-nums text-stone-900 dark:text-[#F4EFE6]">
                    {bpm}
                  </span>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 dark:border-white/10 dark:bg-[#0B0C10]">
                  <span className="text-[11px] font-medium text-stone-600 dark:text-[#A89F91]">
                    Swing
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={0.75}
                    step={0.01}
                    value={swing}
                    aria-label="Drum sequencer swing"
                    onChange={(e) => onSwingChange(Number(e.target.value))}
                    className="concert-slider w-16"
                  />
                  <span className="w-8 font-mono text-xs tabular-nums text-stone-900 dark:text-[#F4EFE6]">
                    {Math.round(swing * 100)}%
                  </span>
                </div>
              </div>

              {/* Pattern Tools: Copy, Paste, Duplicate 16->32, Quantize, Clear */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCopiedTracks(tracks.map((t) => ({ ...t, steps: [...t.steps] })));
                    onNotify('Pattern copied to clipboard');
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  disabled={!copiedTracks}
                  onClick={() => {
                    if (!copiedTracks) return;
                    onTracksChange(copiedTracks.map((t) => ({ ...t, steps: [...t.steps] })));
                    onNotify('Pasted copied pattern');
                  }}
                  className="min-h-[34px] rounded-md border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-stone-800 disabled:opacity-40 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  Paste
                </button>
                <button
                  type="button"
                  onClick={handleDuplicate16To32}
                  className="min-h-[34px] rounded-md border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  Dup 16→32
                </button>

                <select
                  value={quantizeMode}
                  onChange={(e) => setQuantizeMode(e.target.value as '1/16' | '1/8' | 'triplet')}
                  aria-label="Quantize grid"
                  className="min-h-[34px] rounded-md border border-stone-300 bg-stone-50 px-2 text-xs text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
                >
                  <option value="1/16">1/16 Grid</option>
                  <option value="1/8">1/8 Grid</option>
                  <option value="triplet">Triplet</option>
                </select>
                <button
                  type="button"
                  onClick={handleQuantizePattern}
                  className="min-h-[34px] rounded-md border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  Quantize
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onTracksChange(
                      tracks.map((tr) => ({
                        ...tr,
                        steps: Array.from({ length: stepCount }, () => 0),
                      }))
                    )
                  }
                  className="min-h-[34px] rounded-md border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-red-600 dark:border-white/12 dark:bg-[#0B0C10] dark:text-red-400"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Step Grid */}
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[760px] space-y-2">
                {tracks.map((tr, tIdx) => (
                  <div
                    key={`${tr.padId}_${tIdx}`}
                    className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 p-2 dark:border-white/8 dark:bg-[#0B0C10]"
                  >
                    <div className="flex w-44 shrink-0 items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleHitPad(tr.padId, 0.9)}
                        className="truncate text-left text-xs font-semibold text-stone-900 hover:underline dark:text-[#F4EFE6]"
                      >
                        {tr.label}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onTracksChange(
                              tracks.map((x, i) =>
                                i === tIdx ? { ...x, muted: !x.muted } : x
                              )
                            )
                          }
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            tr.muted
                              ? 'bg-amber-600 text-white'
                              : 'border border-stone-300 text-stone-600 dark:border-white/15 dark:text-[#A89F91]'
                          }`}
                        >
                          M
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onTracksChange(
                              tracks.map((x, i) =>
                                i === tIdx ? { ...x, solo: !x.solo } : x
                              )
                            )
                          }
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            tr.solo
                              ? 'bg-emerald-600 text-white'
                              : 'border border-stone-300 text-stone-600 dark:border-white/15 dark:text-[#A89F91]'
                          }`}
                        >
                          S
                        </button>
                        {tracks.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onTracksChange(tracks.filter((_, i) => i !== tIdx))
                            }
                            aria-label={`Remove track ${tr.label}`}
                            className="p-0.5 text-stone-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Steps Row */}
                    <div
                      className="grid flex-1 gap-1"
                      style={{
                        gridTemplateColumns: `repeat(${stepCount}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({ length: stepCount }, (_, sIdx) => {
                        const val = tr.steps[sIdx] ?? 0;
                        const isHead = isBeatPlaying && currentStep === sIdx;
                        const beatGroupAlt = Math.floor(sIdx / 4) % 2 === 1;
                        return (
                          <button
                            key={sIdx}
                            type="button"
                            aria-label={`${tr.label} step ${sIdx + 1}`}
                            onClick={() => toggleStepCell(tIdx, sIdx)}
                            className={`h-8 rounded border text-[10px] font-bold transition-colors ${
                              val === 2
                                ? 'border-amber-400 bg-amber-500 text-stone-950'
                                : val === 1
                                ? 'border-amber-600/60 bg-amber-600/35 text-stone-900 dark:text-amber-100'
                                : beatGroupAlt
                                ? 'border-stone-300 bg-stone-200/70 dark:border-white/10 dark:bg-white/6'
                                : 'border-stone-200 bg-white dark:border-white/8 dark:bg-[#14161D]'
                            } ${isHead ? 'ring-2 ring-sky-400' : ''}`}
                          >
                            {val === 2 ? 'A' : val === 1 ? '•' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Add Track + Save/Load Pattern + Export Beat WAV */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-3 dark:border-white/8">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={addTrackPadId}
                  onChange={(e) => setAddTrackPadId(e.target.value as DrumPadId)}
                  aria-label="Choose drum pad to add as sequencer track"
                  className="min-h-[36px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
                >
                  {DRUM_PAD_CATALOG.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddTrack}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Track</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={patternName}
                  onChange={(e) => setPatternName(e.target.value)}
                  aria-label="Drum pattern name"
                  className="min-h-[36px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
                />
                <button
                  type="button"
                  onClick={handleSavePatternProject}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Pattern</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPatternWav()}
                  disabled={exportingWav}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 disabled:opacity-40 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{exportingWav ? 'Rendering...' : 'Export Beat WAV'}</span>
                </button>
              </div>
            </div>

            {savedPatterns.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-200 pt-3 dark:border-white/8">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 dark:text-[#A89F91]">
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Saved Patterns:</span>
                </span>
                {savedPatterns.map((pat) => (
                  <div
                    key={pat.id}
                    className="flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs dark:border-white/10 dark:bg-[#0B0C10]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onStepCountChange(pat.stepCount);
                        onBpmChange(pat.bpm);
                        onSwingChange(pat.swing);
                        onTracksChange(pat.tracks);
                        onMasterEffectsChange(pat.masterEffects);
                        onNotify(`Loaded pattern "${pat.name}"`);
                      }}
                      className="font-semibold text-stone-900 hover:underline dark:text-[#F4EFE6]"
                    >
                      {pat.name} ({pat.bpm} BPM)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSavedPatterns((prev) => prev.filter((x) => x.id !== pat.id))
                      }
                      aria-label={`Delete pattern ${pat.name}`}
                      className="text-stone-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 3: PROFESSIONAL DRUM EFFECTS (MASTER BUS & PER-PAD) */}
      {subTab === 'fx' && (
        <section className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3 dark:border-white/8">
            <div>
              <h3
                className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Professional Drum Effects Rack
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                Reverb (Room/Hall), Delay, Echo, Distortion, Overdrive, Chorus, Flanger, Phaser, Compressor, EQ, Pitch Shifter, Reverse, Lo-Fi & Bit Crusher
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg border border-stone-300 bg-stone-50 p-0.5 dark:border-white/12 dark:bg-[#0B0C10]">
                <button
                  type="button"
                  onClick={() => setFxScope('master')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold ${
                    fxScope === 'master'
                      ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : 'text-stone-700 dark:text-[#C9C0B1]'
                  }`}
                >
                  Master Bus FX
                </button>
                <button
                  type="button"
                  onClick={() => setFxScope('pad')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold ${
                    fxScope === 'pad'
                      ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : 'text-stone-700 dark:text-[#C9C0B1]'
                  }`}
                >
                  Per-Pad FX
                </button>
              </div>

              {fxScope === 'master' && (
                <button
                  type="button"
                  onClick={() => {
                    onMasterEffectsChange(DEFAULT_DRUM_MASTER_EFFECTS);
                    onNotify('Reset master drum effects');
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-stone-700 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Master</span>
                </button>
              )}
            </div>
          </div>

          {fxScope === 'master' ? (
            <>
              {/* Effect Presets */}
              <div className="mb-4 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-stone-500 dark:text-[#9A9284]">
                  FX Presets:
                </span>
                {DRUM_EFFECT_PRESETS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => {
                      onMasterEffectsChange({ ...masterEffects, ...pr.effects });
                      onNotify(`Loaded drum FX preset: ${pr.name}`);
                    }}
                    className="min-h-[32px] rounded-md border border-stone-200 bg-stone-50 px-2.5 text-xs font-medium text-stone-800 hover:bg-amber-50 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                  >
                    {pr.name}
                  </button>
                ))}
              </div>

              {/* Room/Hall + Filter Type + Reverse Switches */}
              <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
                <span className="text-xs font-semibold text-stone-700 dark:text-[#C9C0B1]">
                  Acoustic Space:
                </span>
                {(['room', 'hall'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() =>
                      onMasterEffectsChange({ ...masterEffects, roomHallMode: mode })
                    }
                    className={`rounded-md px-3 py-1 text-xs font-semibold capitalize ${
                      masterEffects.roomHallMode === mode
                        ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                        : 'border border-stone-300 bg-white text-stone-700 dark:border-white/12 dark:bg-[#14161D] dark:text-[#C9C0B1]'
                    }`}
                  >
                    {mode} Reverb
                  </button>
                ))}

                <span className="ml-2 text-xs font-semibold text-stone-700 dark:text-[#C9C0B1]">
                  Filter:
                </span>
                <select
                  value={masterEffects.filterType}
                  onChange={(e) =>
                    onMasterEffectsChange({
                      ...masterEffects,
                      filterType: e.target.value as DrumFilterType,
                    })
                  }
                  aria-label="Master Drum Filter Type"
                  className="min-h-[30px] rounded border border-stone-300 bg-white px-2 text-xs text-stone-900 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                >
                  <option value="lowpass">Lowpass</option>
                  <option value="bandpass">Bandpass</option>
                  <option value="highpass">Highpass</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    onMasterEffectsChange({
                      ...masterEffects,
                      reverse: !masterEffects.reverse,
                    })
                  }
                  className={`ml-auto min-h-[32px] rounded-md border px-3 text-xs font-semibold ${
                    masterEffects.reverse
                      ? 'border-amber-600 bg-amber-600 text-white dark:border-[#E5A93C] dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : 'border-stone-300 bg-white text-stone-800 dark:border-white/12 dark:bg-[#14161D] dark:text-[#E6DFD3]'
                  }`}
                >
                  Master Reverse: {masterEffects.reverse ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* All Master DSP Parameter Sliders */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    { key: 'reverb', label: `Reverb (${masterEffects.roomHallMode})`, min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'delay', label: 'Delay', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'echo', label: 'Tape Echo', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'overdrive', label: 'Overdrive', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'distortion', label: 'Distortion', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'chorus', label: 'Chorus', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'flanger', label: 'Flanger', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'phaser', label: 'Phaser', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'compThreshold', label: 'Compressor', min: -40, max: 0, step: 1, fmt: (v: number) => `${v} dB` },
                    { key: 'eqLowDb', label: 'EQ Low (120Hz)', min: -12, max: 12, step: 0.5, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} dB` },
                    { key: 'eqMidDb', label: 'EQ Mid (1.2kHz)', min: -12, max: 12, step: 0.5, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} dB` },
                    { key: 'eqHighDb', label: 'EQ High (6.5kHz)', min: -12, max: 12, step: 0.5, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} dB` },
                    { key: 'pitchShiftSemis', label: 'Pitch Shifter', min: -12, max: 12, step: 1, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} st` },
                    { key: 'filterCutoff', label: 'Filter Cutoff', min: 250, max: 18000, step: 50, fmt: (v: number) => `${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v} Hz` },
                    { key: 'lofi', label: 'Lo-Fi Sample Hold', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'bitCrusher', label: 'Bit Crusher', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'stereoWidth', label: 'Stereo Width', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                  ] as const
                ).map((item) => {
                  const val = masterEffects[item.key];
                  return (
                    <div
                      key={item.key}
                      className="rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]"
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                          {item.label}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-[#E5A93C]">
                          {item.fmt(val)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={item.min}
                        max={item.max}
                        step={item.step}
                        value={val}
                        aria-label={`Drum Master ${item.label}`}
                        onChange={(e) =>
                          onMasterEffectsChange({
                            ...masterEffects,
                            [item.key]: Number(e.target.value),
                          })
                        }
                        className="concert-slider w-full"
                      />
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* PER-PAD INDIVIDUAL EFFECTS EDITOR */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-stone-700 dark:text-[#C9C0B1]">
                    Target Pad:
                  </span>
                  <select
                    value={selectedPadId}
                    onChange={(e) => setSelectedPadId(e.target.value as DrumPadId)}
                    aria-label="Select individual drum pad for custom effects"
                    className="min-h-[36px] rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                  >
                    {DRUM_PAD_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.category.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleHitPad(selectedPadId, 0.92)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Audition {selectedPadMeta.shortLabel}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updatePadOverrideField('reverse', !padOverrideState.reverse)
                    }
                    className={`min-h-[34px] rounded-md border px-3 text-xs font-semibold ${
                      padOverrideState.reverse
                        ? 'border-amber-600 bg-amber-600 text-white dark:border-[#E5A93C] dark:bg-[#E5A93C] dark:text-[#090A0D]'
                        : 'border-stone-300 bg-white text-stone-800 dark:border-white/12 dark:bg-[#14161D] dark:text-[#E6DFD3]'
                    }`}
                  >
                    Pad Reverse: {padOverrideState.reverse ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const clean = { ...DEFAULT_PAD_OVERRIDE_EFFECTS };
                      setPadOverrideState(clean);
                      drumsEngine.setPadOverride(selectedPadId, clean);
                      onNotify(`Reset FX for ${selectedPadMeta.name}`);
                    }}
                    className="min-h-[34px] rounded-md border border-stone-300 bg-white px-3 text-xs font-medium text-stone-700 dark:border-white/12 dark:bg-[#14161D] dark:text-[#E6DFD3]"
                  >
                    Reset Pad
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    { key: 'volume', label: 'Pad Gain', min: 0.1, max: 1.4, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'pan', label: 'Stereo Pan', min: -1, max: 1, step: 0.05, fmt: (v: number) => (v === 0 ? 'Center' : v < 0 ? `L ${Math.round(Math.abs(v) * 100)}` : `R ${Math.round(v * 100)}`) },
                    { key: 'pitchSemis', label: 'Pad Pitch', min: -12, max: 12, step: 1, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} st` },
                    { key: 'reverbSend', label: 'Reverb Send Boost', min: 0.5, max: 1.5, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'delaySend', label: 'Delay Send Boost', min: 0, max: 1.5, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'distortion', label: 'Pad Distortion', min: 0, max: 1, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
                    { key: 'filterCutoff', label: 'Pad Filter Cutoff', min: 250, max: 18000, step: 50, fmt: (v: number) => `${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v} Hz` },
                  ] as const
                ).map((item) => {
                  const val = padOverrideState[item.key];
                  return (
                    <div
                      key={item.key}
                      className="rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]"
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                          {item.label}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-[#E5A93C]">
                          {item.fmt(val)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={item.min}
                        max={item.max}
                        step={item.step}
                        value={val}
                        aria-label={`${selectedPadMeta.name} ${item.label}`}
                        onChange={(e) =>
                          updatePadOverrideField(item.key, Number(e.target.value))
                        }
                        className="concert-slider w-full"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 4: LIVE DRUMS RECORDING STUDIO & WAV EXPORT */}
      {subTab === 'studio' && (
        <section className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3 dark:border-white/8">
            <div>
              <h3
                className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Real Drums Recorder & WAV Studio
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                Record live kit grooves, Moroccan percussion & anime SFX hits, rename takes, and export 44.1kHz stereo WAV
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-stone-500 dark:text-[#9A9284]">
              <span>Worklet: {diagnostics.workletActive ? 'Active' : 'Main'}</span>
              <span>Buffers: {diagnostics.cachedBuffers}</span>
              <span className="font-semibold text-amber-700 dark:text-[#E5A93C]">
                {recCount} hits captured
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleRec}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                isRec
                  ? 'bg-red-600 text-white'
                  : 'bg-stone-900 text-white dark:bg-white/15'
              }`}
            >
              {isRec ? <Square className="h-3.5 w-3.5 fill-current" /> : <Circle className="h-3.5 w-3.5 fill-red-500 text-red-500" />}
              <span>{isRec ? 'Stop Recording' : 'Start Drum Recording'}</span>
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
              onClick={() => playRecordedTake(recEventsRef.current)}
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
              aria-label="Drum take title"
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
                    {renamingId === tk.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          className="rounded border border-stone-300 bg-white px-2 py-0.5 text-xs text-stone-900 dark:border-white/15 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (renameDraft.trim()) {
                              setSavedTakes((prev) =>
                                prev.map((x) =>
                                  x.id === tk.id ? { ...x, name: renameDraft.trim() } : x
                                )
                              );
                            }
                            setRenamingId(null);
                          }}
                          className="rounded bg-amber-600 px-2 py-0.5 text-[11px] font-semibold text-white"
                        >
                          OK
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                        {tk.name}
                      </div>
                    )}
                    <div className="font-mono text-[11px] tabular-nums text-stone-500 dark:text-[#8E867A]">
                      {tk.events.length} drum hits · {(tk.durationMs / 1000).toFixed(1)}s · {tk.bpm} BPM
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => playRecordedTake(tk.events)}
                      className="rounded-md bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white dark:bg-white/12"
                    >
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(tk.id);
                        setRenameDraft(tk.name);
                      }}
                      aria-label={`Rename ${tk.name}`}
                      className="rounded-md border border-stone-300 p-1.5 text-stone-600 dark:border-white/12 dark:text-[#C9C0B1]"
                    >
                      <Edit3 className="h-3 w-3" />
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
        </section>
      )}
    </div>
  );
});
