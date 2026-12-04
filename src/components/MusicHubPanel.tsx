import React, { useState } from 'react';
import {
  Circle,
  Disc,
  Download,
  Guitar,
  Piano,
  Play,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import { DRUM_GENRE_PRESETS, DRUM_PAD_CATALOG } from '../data/drumsData';
import { GUITAR_CHORD_LIBRARY, GUITAR_TUNINGS, GUITAR_TYPES } from '../data/guitarTheory';
import { DrumGenreId, DrumMasterEffects, DrumPadId } from '../types/drums';
import {
  CombinedArrangement,
  GuitarChordDef,
  GuitarDriveMode,
  GuitarEffectsSettings,
  GuitarType,
} from '../types/guitar';
import { InstrumentVoice, PedalState, SoundEffectsSettings } from '../types/piano';
import { DualMixerPanel } from './DualMixerPanel';
import { InteractiveGuitarDeck } from './InteractiveGuitarDeck';

interface MusicHubPanelProps {
  // Channel 1: Virtual Piano
  voice: InstrumentVoice;
  onVoiceChange: (v: InstrumentVoice) => void;
  pedals: PedalState;
  onPedalsChange: (next: PedalState) => void;
  effects: SoundEffectsSettings;
  onPianoVolumeChange: (vol: number) => void;
  onOpenStudioFx: () => void;

  // Channel 2: Virtual Guitar
  guitarType: GuitarType;
  onGuitarTypeChange: (t: GuitarType) => void;
  guitarEffects: GuitarEffectsSettings;
  onGuitarEffectsChange: (next: GuitarEffectsSettings) => void;
  guitarTuningId: string;
  onGuitarTuningChange: (id: string) => void;
  onGuitarPluckCombined: (ev: {
    stringIdx: number;
    fret: number;
    midi: number;
    velocity: number;
    guitarType: GuitarType;
  }) => void;
  onOpenGuitarZone: () => void;

  // Channel 3: Real Drums
  drumEffects: DrumMasterEffects;
  drumGenreId: DrumGenreId;
  drumBpm: number;
  isDrumBeatPlaying: boolean;
  onDrumEffectsChange: (next: DrumMasterEffects) => void;
  onSelectDrumGenre: (id: DrumGenreId) => void;
  onToggleDrumBeatPlay: () => void;
  onHitDrumPadCombined: (padId: DrumPadId, velocity?: number) => void;
  onOpenDrumsZone: () => void;

  // Combined Piano + Guitar + Drums Recording Studio
  isCombinedRec: boolean;
  isCombinedPlaying: boolean;
  playingCombinedId: string | null;
  combinedCount: number;
  savedArrangements: CombinedArrangement[];
  exportingCombinedWav: boolean;
  onToggleCombinedRec: () => void;
  onPlayCombinedTake: () => void;
  onSaveCombinedArrangement: (name: string) => void;
  onPlaySavedArrangement: (arr: CombinedArrangement) => void;
  onDeleteSavedArrangement: (id: string) => void;
  onExportCombinedWav: (arr?: CombinedArrangement) => void;
}

const STUDIO_QUICK_PADS: DrumPadId[] = [
  'kick',
  'kick2',
  'snare',
  'hihat_closed',
  'hihat_open',
  'crash',
  'tom1',
  'floortom',
  'bendir',
  'derbouka',
  'taarija',
  'sfx_anime_impact',
];

export const MusicHubPanel: React.FC<MusicHubPanelProps> = React.memo(({
  voice,
  onVoiceChange,
  pedals,
  onPedalsChange,
  effects,
  onPianoVolumeChange,
  onOpenStudioFx,
  guitarType,
  onGuitarTypeChange,
  guitarEffects,
  onGuitarEffectsChange,
  guitarTuningId,
  onGuitarTuningChange,
  onGuitarPluckCombined,
  onOpenGuitarZone,
  drumEffects,
  drumGenreId,
  drumBpm,
  isDrumBeatPlaying,
  onDrumEffectsChange,
  onSelectDrumGenre,
  onToggleDrumBeatPlay,
  onHitDrumPadCombined,
  onOpenDrumsZone,
  isCombinedRec,
  isCombinedPlaying,
  playingCombinedId,
  combinedCount,
  savedArrangements,
  exportingCombinedWav,
  onToggleCombinedRec,
  onPlayCombinedTake,
  onSaveCombinedArrangement,
  onPlaySavedArrangement,
  onDeleteSavedArrangement,
  onExportCombinedWav,
}) => {
  const [selectedChord, setSelectedChord] = useState<GuitarChordDef | null>(GUITAR_CHORD_LIBRARY[0]);
  const [arrName, setArrName] = useState('Piano, Guitar & Drums Session');

  const setDriveMode = (mode: GuitarDriveMode) => {
    onGuitarEffectsChange({
      ...guitarEffects,
      driveMode: mode,
      distortion: mode === 'distortion' ? Math.max(0.45, guitarEffects.distortion) : guitarEffects.distortion,
      overdrive: mode === 'overdrive' ? Math.max(0.45, guitarEffects.overdrive) : guitarEffects.overdrive,
    });
  };

  return (
    <div className="space-y-6">
      {/* Studio Mode Switcher Banner */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-[#111318] sm:px-5">
        <div>
          <h2
            className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Connected Piano + Guitar + Real Drums Studio
          </h2>
          <p className="text-xs text-stone-500 dark:text-[#9A9284]">
            Play the 88-key Piano above, 6-string Guitar, and Real Drums pads or beat loops simultaneously and record all three together
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenStudioFx}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
          >
            <Piano className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
            <span>Piano FX</span>
          </button>
          <button
            type="button"
            onClick={onOpenGuitarZone}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
          >
            <Guitar className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
            <span>Guitar Zone</span>
          </button>
          <button
            type="button"
            onClick={onOpenDrumsZone}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-[#E5A93C] dark:text-[#090A0D]"
          >
            <Disc className="h-3.5 w-3.5" />
            <span>Open Full Real Drums Zone</span>
          </button>
        </div>
      </section>

      {/* 1. 3-Channel Independent Studio Audio Mixer (Piano / Guitar / Real Drums) */}
      <DualMixerPanel
        voice={voice}
        onVoiceChange={onVoiceChange}
        pedals={pedals}
        onPedalsChange={onPedalsChange}
        effects={effects}
        onPianoVolumeChange={onPianoVolumeChange}
        onOpenStudioFx={onOpenStudioFx}
        guitarType={guitarType}
        onGuitarTypeChange={onGuitarTypeChange}
        guitarEffects={guitarEffects}
        onGuitarVolumeChange={(v) => onGuitarEffectsChange({ ...guitarEffects, volume: v })}
        onGuitarToggleMute={() => onGuitarEffectsChange({ ...guitarEffects, muted: !guitarEffects.muted })}
        onOpenGuitarZoneFx={onOpenGuitarZone}
        drumEffects={drumEffects}
        drumGenreId={drumGenreId}
        drumBpm={drumBpm}
        isDrumBeatPlaying={isDrumBeatPlaying}
        onSelectDrumGenre={onSelectDrumGenre}
        onToggleDrumBeatPlay={onToggleDrumBeatPlay}
        onDrumVolumeChange={(v) => onDrumEffectsChange({ ...drumEffects, volume: v })}
        onDrumToggleMute={() => onDrumEffectsChange({ ...drumEffects, muted: !drumEffects.muted })}
        onOpenDrumsZoneFx={onOpenDrumsZone}
      />

      {/* 2. Simultaneous Real Drums Quick Trigger Deck & Beat Bar */}
      <section
        aria-label="Simultaneous Real Drums Quick Deck"
        className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3 dark:border-white/8">
          <div>
            <h3
              className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F6F1E8]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Real Drums Live Trigger Deck & Rhythm Groove
            </h3>
            <p className="text-xs text-stone-500 dark:text-[#9A9284]">
              Tap acoustic kit drums, Moroccan Bendir/Derbouka/Ta&apos;arija, or start a 20-genre groove while playing Piano & Guitar
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={drumGenreId}
              onChange={(e) => onSelectDrumGenre(e.target.value as DrumGenreId)}
              aria-label="Select Real Drums studio beat genre"
              className="min-h-[36px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              {DRUM_GENRE_PRESETS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.bpm} BPM)
                </option>
              ))}
            </select>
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
                  <span>Stop Beat</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Play Beat Groove</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
          {STUDIO_QUICK_PADS.map((padId) => {
            const meta = DRUM_PAD_CATALOG.find((p) => p.id === padId);
            if (!meta) return null;
            return (
              <button
                key={meta.id}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onHitDrumPadCombined(meta.id, 0.92);
                }}
                className="flex min-h-[58px] flex-col items-start justify-between rounded-lg border border-stone-200 bg-stone-50 p-2 text-left transition-transform active:scale-95 hover:bg-amber-50 dark:border-white/10 dark:bg-[#0B0C10] dark:hover:bg-white/10"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: meta.accentColor }}
                />
                <span className="text-[11px] font-bold leading-tight text-stone-900 dark:text-[#F4EFE6]">
                  {meta.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Simultaneous Guitar Deck + Combined Piano, Guitar & Drums Recorder */}
      <section
        aria-label="Simultaneous Guitar Deck and Combined 3-Instrument Recorder"
        className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3 dark:border-white/8">
          <div className="flex flex-wrap items-center gap-1.5">
            {GUITAR_TYPES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onGuitarTypeChange(g.id)}
                className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                  guitarType === g.id
                    ? 'border-amber-600 bg-amber-600 text-white dark:border-[#E5A93C] dark:bg-[#E5A93C] dark:text-[#090A0D]'
                    : 'border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#C9C0B1]'
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['clean', 'overdrive', 'distortion'] as GuitarDriveMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setDriveMode(mode)}
                className={`min-h-[32px] rounded-md border px-2.5 text-[11px] font-semibold capitalize ${
                  guitarEffects.driveMode === mode
                    ? 'border-amber-600 bg-amber-50 text-amber-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/20 dark:text-[#F5C76B]'
                    : 'border-stone-300 bg-stone-50 text-stone-600 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#9A9284]'
                }`}
              >
                {mode}
              </button>
            ))}

            <select
              value={guitarTuningId}
              onChange={(e) => onGuitarTuningChange(e.target.value)}
              aria-label="Simultaneous guitar tuning"
              className="min-h-[32px] rounded-md border border-stone-300 bg-stone-50 px-2 text-xs text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              {GUITAR_TUNINGS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <InteractiveGuitarDeck
          guitarType={guitarType}
          tuningId={guitarTuningId}
          selectedChord={selectedChord}
          scaleRootIdx={4}
          scaleId="minor_pent"
          keyboardShortcutsEnabled={false}
          compact
          onPluckNote={(stringIdx, fret, midi, velocity) => {
            onGuitarPluckCombined({ stringIdx, fret, midi, velocity, guitarType });
          }}
          onStrumChord={(chord) => {
            const tuning = GUITAR_TUNINGS.find((t) => t.id === guitarTuningId) ?? GUITAR_TUNINGS[0];
            chord.frets.forEach((f, sIdx) => {
              if (f >= 0) {
                onGuitarPluckCombined({
                  stringIdx: sIdx,
                  fret: f,
                  midi: tuning.openMidis[sIdx] + f,
                  velocity: 0.82,
                  guitarType,
                });
              }
            });
          }}
          onSelectChord={setSelectedChord}
        />

        {/* Combined Piano + Guitar + Real Drums Session Recorder & WAV Export */}
        <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4 dark:border-white/8 dark:bg-[#0B0C10]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-stone-900 dark:text-[#F4EFE6]">
                Combined Piano + Guitar + Real Drums Arrangement Recorder
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-[#9A9284]">
                Arm recording, play Piano keys, Guitar strings & Drum pads/grooves together, then audition or export a stereo mixed WAV
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-[#E5A93C]">
              {combinedCount} captured events
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleCombinedRec}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
                isCombinedRec
                  ? 'bg-red-600 text-white'
                  : 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]'
              }`}
            >
              {isCombinedRec ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop Rec</span>
                </>
              ) : (
                <>
                  <Circle className="h-3.5 w-3.5 fill-red-500 text-red-500" />
                  <span>Record All 3</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onPlayCombinedTake}
              disabled={combinedCount === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-40 dark:bg-[#E5A93C] dark:text-[#090A0D]"
            >
              {isCombinedPlaying ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Play Take</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onExportCombinedWav()}
              disabled={combinedCount === 0 || exportingCombinedWav}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-40 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exportingCombinedWav ? 'Rendering WAV...' : 'Export Combined WAV'}</span>
            </button>

            <div className="flex flex-1 items-center gap-2 sm:max-w-xs">
              <input
                type="text"
                value={arrName}
                onChange={(e) => setArrName(e.target.value)}
                aria-label="Combined arrangement name"
                placeholder="Arrangement title"
                className="min-h-[38px] flex-1 rounded-lg border border-stone-300 bg-white px-2.5 text-xs text-stone-900 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]"
              />
              <button
                type="button"
                onClick={() => onSaveCombinedArrangement(arrName.trim() || 'Piano, Guitar & Drums')}
                disabled={combinedCount === 0}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-40 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </div>
          </div>

          {savedArrangements.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-stone-200 pt-3 dark:border-white/8">
              {savedArrangements.map((arr) => {
                const isThisPlaying = playingCombinedId === arr.id;
                return (
                  <div
                    key={arr.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-[#14161D]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-stone-900 dark:text-[#F4EFE6]">
                        {arr.name}
                      </span>
                      <span className="ml-2 font-mono text-[11px] tabular-nums text-stone-500 dark:text-[#8E867A]">
                        {(arr.durationMs / 1000).toFixed(1)}s · {arr.events.length} events
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPlaySavedArrangement(arr)}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-amber-600 px-2.5 text-[11px] font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
                      >
                        {isThisPlaying ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
                        <span>{isThisPlaying ? 'Stop' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportCombinedWav(arr)}
                        disabled={exportingCombinedWav}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-stone-300 bg-stone-50 px-2 text-[11px] font-medium text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
                      >
                        <Download className="h-3 w-3" />
                        <span>WAV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSavedArrangement(arr.id)}
                        aria-label={`Delete ${arr.name}`}
                        className="p-1.5 text-stone-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
});
