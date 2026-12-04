import React from 'react';
import {
  Disc,
  Guitar,
  Piano,
  Play,
  ShieldCheck,
  Sliders,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { INSTRUMENT_CATALOG } from '../audio/pianoEngine';
import { DRUM_GENRE_PRESETS } from '../data/drumsData';
import { GUITAR_TYPES } from '../data/guitarTheory';
import { DrumGenreId, DrumMasterEffects } from '../types/drums';
import { GuitarEffectsSettings, GuitarType } from '../types/guitar';
import { InstrumentVoice, PedalState, SoundEffectsSettings } from '../types/piano';

interface DualMixerPanelProps {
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
  onGuitarVolumeChange: (vol: number) => void;
  onGuitarToggleMute: () => void;
  onOpenGuitarZoneFx: () => void;

  // Channel 3: Real Drums
  drumEffects: DrumMasterEffects;
  drumGenreId: DrumGenreId;
  drumBpm: number;
  isDrumBeatPlaying: boolean;
  onSelectDrumGenre: (id: DrumGenreId) => void;
  onToggleDrumBeatPlay: () => void;
  onDrumVolumeChange: (vol: number) => void;
  onDrumToggleMute: () => void;
  onOpenDrumsZoneFx: () => void;
}

export const DualMixerPanel: React.FC<DualMixerPanelProps> = React.memo(({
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
  onGuitarVolumeChange,
  onGuitarToggleMute,
  onOpenGuitarZoneFx,
  drumEffects,
  drumGenreId,
  drumBpm,
  isDrumBeatPlaying,
  onSelectDrumGenre,
  onToggleDrumBeatPlay,
  onDrumVolumeChange,
  onDrumToggleMute,
  onOpenDrumsZoneFx,
}) => {
  return (
    <section
      aria-label="3-Channel Studio Audio Mixer"
      className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F6F1E8]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            3-Channel Studio Audio Mixer
          </h2>
          <p className="text-xs text-stone-500 dark:text-[#9A9284]">
            Play Piano, Virtual Guitar, and Real Drums simultaneously with independent volume & zero latency conflict
          </p>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-stone-500 dark:text-[#9A9284]">
          CH 1 Piano · CH 2 Guitar · CH 3 Real Drums
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* CHANNEL 1: VIRTUAL PIANO */}
        <div className="flex flex-col justify-between rounded-lg border border-stone-200 bg-stone-50 p-4 dark:border-white/8 dark:bg-[#0B0C10]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Piano className="h-4 w-4 text-amber-600 dark:text-[#E5A93C]" />
                <span className="text-xs font-semibold tracking-wide text-stone-900 dark:text-[#F4EFE6]">
                  Channel 1 · Piano
                </span>
              </div>
              <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-[#E5A93C]">
                {Math.round(effects.volume * 100)}%
              </span>
            </div>

            <div className="mt-3">
              <label className="mb-1 flex items-center justify-between text-[11px] text-stone-600 dark:text-[#A89F91]">
                <span>Piano Volume</span>
                <span className="font-mono tabular-nums">{Math.round(effects.volume * 100)}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={effects.volume}
                aria-label="Channel 1 Piano Volume"
                onChange={(e) => onPianoVolumeChange(Number(e.target.value))}
                className="concert-slider w-full"
              />
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-stone-600 dark:text-[#A89F91]">
                  Piano Instrument
                </label>
                <select
                  value={voice}
                  onChange={(e) => onVoiceChange(e.target.value as InstrumentVoice)}
                  aria-label="Channel 1 Piano Instrument"
                  className="min-h-[38px] w-full rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                >
                  {INSTRUMENT_CATALOG.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col justify-end">
                <button
                  type="button"
                  onClick={onOpenStudioFx}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#14161D] dark:text-[#E6DFD3] dark:hover:bg-white/10"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>Piano FX ({Math.round((effects.studioReverb + effects.hallReverb) * 50)}% Rev)</span>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-stone-200 pt-3 dark:border-white/8">
            <button
              type="button"
              onClick={() => onPedalsChange({ ...pedals, damper: pedals.damper >= 0.7 ? 0 : 1 })}
              aria-pressed={pedals.damper >= 0.25}
              className={`min-h-[34px] rounded-md border px-2.5 text-xs font-medium transition-colors ${
                pedals.damper >= 0.25
                  ? 'border-amber-600 bg-amber-600 text-white dark:border-[#E5A93C] dark:bg-[#E5A93C] dark:text-[#090A0D]'
                  : 'border-stone-300 bg-white text-stone-700 dark:border-white/12 dark:bg-[#14161D] dark:text-[#C9C0B1]'
              }`}
            >
              Sustain {pedals.damper >= 0.7 ? 'On' : pedals.damper >= 0.25 ? 'Half' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => onPedalsChange({ ...pedals, soft: !pedals.soft })}
              aria-pressed={pedals.soft}
              className={`min-h-[34px] rounded-md border px-2.5 text-xs font-medium transition-colors ${
                pedals.soft
                  ? 'border-amber-600 bg-amber-50 text-amber-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/20 dark:text-[#F5C76B]'
                  : 'border-stone-300 bg-white text-stone-700 dark:border-white/12 dark:bg-[#14161D] dark:text-[#C9C0B1]'
              }`}
            >
              Soft
            </button>
            <button
              type="button"
              onClick={() => onPedalsChange({ ...pedals, sostenuto: !pedals.sostenuto })}
              aria-pressed={pedals.sostenuto}
              className={`min-h-[34px] rounded-md border px-2.5 text-xs font-medium transition-colors ${
                pedals.sostenuto
                  ? 'border-amber-600 bg-amber-50 text-amber-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/20 dark:text-[#F5C76B]'
                  : 'border-stone-300 bg-white text-stone-700 dark:border-white/12 dark:bg-[#14161D] dark:text-[#C9C0B1]'
              }`}
            >
              Sostenuto
            </button>
          </div>
        </div>

        {/* CHANNEL 2: VIRTUAL GUITAR */}
        <div className="flex flex-col justify-between rounded-lg border border-stone-200 bg-stone-50 p-4 dark:border-white/8 dark:bg-[#0B0C10]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Guitar className="h-4 w-4 text-amber-600 dark:text-[#E5A93C]" />
                <span className="text-xs font-semibold tracking-wide text-stone-900 dark:text-[#F4EFE6]">
                  Channel 2 · Guitar
                </span>
              </div>
              <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-[#E5A93C]">
                {guitarEffects.muted ? 'Muted' : `${Math.round(guitarEffects.volume * 100)}%`}
              </span>
            </div>

            <div className="mt-3">
              <label className="mb-1 flex items-center justify-between text-[11px] text-stone-600 dark:text-[#A89F91]">
                <span>Guitar Volume</span>
                <span className="font-mono tabular-nums">
                  {guitarEffects.muted ? 'Muted' : `${Math.round(guitarEffects.volume * 100)}%`}
                </span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onGuitarToggleMute}
                  aria-label={guitarEffects.muted ? 'Unmute virtual guitar' : 'Mute virtual guitar'}
                  className={`flex min-h-[34px] min-w-[34px] items-center justify-center rounded-md border transition-colors ${
                    guitarEffects.muted
                      ? 'border-red-500/50 bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                      : 'border-stone-300 bg-white text-stone-700 dark:border-white/12 dark:bg-[#14161D] dark:text-[#E6DFD3]'
                  }`}
                >
                  {guitarEffects.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={guitarEffects.volume}
                  aria-label="Channel 2 Guitar Volume"
                  onChange={(e) => onGuitarVolumeChange(Number(e.target.value))}
                  className="concert-slider flex-1"
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-stone-600 dark:text-[#A89F91]">
                  Guitar Model
                </label>
                <select
                  value={guitarType}
                  onChange={(e) => onGuitarTypeChange(e.target.value as GuitarType)}
                  aria-label="Channel 2 Guitar Model"
                  className="min-h-[38px] w-full rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                >
                  {GUITAR_TYPES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col justify-end">
                <button
                  type="button"
                  onClick={onOpenGuitarZoneFx}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#14161D] dark:text-[#E6DFD3] dark:hover:bg-white/10"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>Guitar FX ({guitarEffects.driveMode})</span>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-stone-200 pt-2.5 text-[11px] text-stone-500 dark:border-white/8 dark:text-[#9A9284]">
            <span>Amp: {guitarEffects.ampEnabled ? guitarEffects.ampModel.replace('_', ' ') : 'Bypass'}</span>
            <span className="font-mono tabular-nums">
              Rev {Math.round(guitarEffects.reverb * 100)}% · Dly {Math.round(guitarEffects.delay * 100)}%
            </span>
          </div>
        </div>

        {/* CHANNEL 3: REAL DRUMS & BEAT ENGINE */}
        <div className="flex flex-col justify-between rounded-lg border border-stone-200 bg-stone-50 p-4 dark:border-white/8 dark:bg-[#0B0C10]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Disc className="h-4 w-4 shrink-0 text-amber-600 dark:text-[#E5A93C]" />
                <span className="truncate text-xs font-semibold tracking-wide text-stone-900 dark:text-[#F4EFE6]">
                  Channel 3 · Real Drums
                </span>
              </div>
              <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-[#E5A93C]">
                {drumEffects.muted ? 'Muted' : `${Math.round(drumEffects.volume * 100)}%`}
              </span>
            </div>

            <div className="mt-3">
              <label className="mb-1 flex items-center justify-between text-[11px] text-stone-600 dark:text-[#A89F91]">
                <span>Drums Volume</span>
                <span className="font-mono tabular-nums">
                  {drumEffects.muted ? 'Muted' : `${Math.round(drumEffects.volume * 100)}%`}
                </span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onDrumToggleMute}
                  aria-label={drumEffects.muted ? 'Unmute real drums' : 'Mute real drums'}
                  className={`flex min-h-[34px] min-w-[34px] items-center justify-center rounded-md border transition-colors ${
                    drumEffects.muted
                      ? 'border-red-500/50 bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                      : 'border-stone-300 bg-white text-stone-700 dark:border-white/12 dark:bg-[#14161D] dark:text-[#E6DFD3]'
                  }`}
                >
                  {drumEffects.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={drumEffects.volume}
                  aria-label="Channel 3 Real Drums Volume"
                  onChange={(e) => onDrumVolumeChange(Number(e.target.value))}
                  className="concert-slider flex-1"
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-stone-600 dark:text-[#A89F91]">
                  Drum Groove ({drumBpm} BPM)
                </label>
                <select
                  value={drumGenreId}
                  onChange={(e) => onSelectDrumGenre(e.target.value as DrumGenreId)}
                  aria-label="Channel 3 Drum Genre"
                  className="min-h-[38px] w-full rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                >
                  {DRUM_GENRE_PRESETS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.bpm} BPM)
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end gap-1.5">
                <button
                  type="button"
                  onClick={onToggleDrumBeatPlay}
                  className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ${
                    isDrumBeatPlaying
                      ? 'bg-red-600 text-white'
                      : 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                  }`}
                >
                  {isDrumBeatPlaying ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Beat</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenDrumsZoneFx}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#14161D] dark:text-[#E6DFD3]"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>FX</span>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-1.5 border-t border-stone-200 pt-2.5 text-[11px] text-stone-500 dark:border-white/8 dark:text-[#9A9284]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="truncate">
              AudioWorklet Lo-Fi {Math.round(drumEffects.lofi * 100)}% · Rev {Math.round(drumEffects.reverb * 100)}%
            </span>
          </div>
        </div>
      </div>
    </section>
  );
});
