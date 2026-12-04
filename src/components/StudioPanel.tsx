import React, { useState } from 'react';
import {
  Cable,
  Circle,
  Download,
  FileAudio,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Share2,
  Sliders,
  Square,
  Star,
  Trash2,
} from 'lucide-react';
import { INSTRUMENT_CATALOG } from '../audio/pianoEngine';
import { SOUND_PRESETS } from '../data/musicTheory';
import {
  EffectChainPreset,
  InstrumentVoice,
  MidiCcMapping,
  MidiCcTarget,
  MidiDeviceInfo,
  PedalState,
  SavedRecording,
  SoundEffectsSettings,
  SoundPreset,
  TouchCurve,
} from '../types/piano';

interface StudioPanelProps {
  voice: InstrumentVoice;
  onVoiceChange: (v: InstrumentVoice) => void;
  favoriteVoices: InstrumentVoice[];
  onToggleFavoriteVoice: (v: InstrumentVoice) => void;
  dualEnabled: boolean;
  onDualToggle: (enabled: boolean) => void;
  dualVoice: InstrumentVoice;
  onDualVoiceChange: (v: InstrumentVoice) => void;
  splitEnabled: boolean;
  onSplitToggle: (enabled: boolean) => void;
  splitLeftVoice: InstrumentVoice;
  onSplitLeftVoiceChange: (v: InstrumentVoice) => void;
  splitMidi: number;
  onSplitMidiChange: (midi: number) => void;
  pedals: PedalState;
  onPedalsChange: (next: PedalState) => void;
  touchCurve: TouchCurve;
  onTouchCurveChange: (curve: TouchCurve) => void;
  effects: SoundEffectsSettings;
  onEffectsChange: (next: SoundEffectsSettings) => void;
  onApplyPreset: (preset: SoundPreset) => void;
  onResetEffects: () => void;
  customEffectPresets: EffectChainPreset[];
  onSaveEffectPreset: (name: string) => void;
  onLoadEffectPreset: (preset: EffectChainPreset) => void;
  onDeleteEffectPreset: (id: string) => void;
  metronomeOn: boolean;
  bpm: number;
  metronomeBeat: number;
  onToggleMetronome: () => void;
  onBpmChange: (bpm: number) => void;
  // Recording Studio
  isRecording: boolean;
  isRecordingPaused: boolean;
  hasUnsavedTake: boolean;
  isPlayingTake: boolean;
  onStartOrStopRecording: () => void;
  onPauseOrResumeRecording: () => void;
  onPlayTake: () => void;
  onSaveTake: (name: string) => void;
  savedRecordings: SavedRecording[];
  playingSavedId: string | null;
  onPlaySaved: (rec: SavedRecording) => void;
  onRenameSaved: (id: string, name: string) => void;
  onToggleFavoriteSaved: (id: string) => void;
  onDeleteSaved: (id: string) => void;
  onExportWav: (rec?: SavedRecording) => void;
  onExportMidi: (rec?: SavedRecording) => void;
  onShareRecording: (rec: SavedRecording) => void;
  exportingWav: boolean;
  // MIDI + CC Mapping
  midiSupported: boolean;
  midiStatus: string;
  midiInputs: MidiDeviceInfo[];
  midiOutputs: MidiDeviceInfo[];
  selectedMidiInput: string;
  selectedMidiOutput: string;
  onConnectMidi: () => void;
  onSelectMidiInput: (id: string) => void;
  onSelectMidiOutput: (id: string) => void;
  ccMappings: MidiCcMapping[];
  learningCcTarget: MidiCcTarget | null;
  onStartLearnCc: (target: MidiCcTarget | null) => void;
  onClearCcMapping: (target: MidiCcTarget) => void;
}

const CATEGORIES = ['All', 'Favorites', 'Piano', 'Keys', 'Orchestral', 'Band & World', 'Texture'] as const;

const CC_TARGETS: Array<{ target: MidiCcTarget; label: string }> = [
  { target: 'damper', label: 'Damper Pedal' },
  { target: 'soft', label: 'Soft Pedal' },
  { target: 'sostenuto', label: 'Sostenuto' },
  { target: 'volume', label: 'Master Vol' },
  { target: 'hallReverb', label: 'Hall Reverb' },
  { target: 'filterCutoff', label: 'Filter Cutoff' },
  { target: 'chorus', label: 'Chorus' },
];

export const StudioPanel: React.FC<StudioPanelProps> = React.memo(({
  voice,
  onVoiceChange,
  favoriteVoices,
  onToggleFavoriteVoice,
  dualEnabled,
  onDualToggle,
  dualVoice,
  onDualVoiceChange,
  splitEnabled,
  onSplitToggle,
  splitLeftVoice,
  onSplitLeftVoiceChange,
  splitMidi,
  onSplitMidiChange,
  pedals,
  onPedalsChange,
  touchCurve,
  onTouchCurveChange,
  effects,
  onEffectsChange,
  onApplyPreset,
  onResetEffects,
  customEffectPresets,
  onSaveEffectPreset,
  onLoadEffectPreset,
  onDeleteEffectPreset,
  metronomeOn,
  bpm,
  metronomeBeat,
  onToggleMetronome,
  onBpmChange,
  isRecording,
  isRecordingPaused,
  hasUnsavedTake,
  isPlayingTake,
  onStartOrStopRecording,
  onPauseOrResumeRecording,
  onPlayTake,
  onSaveTake,
  savedRecordings,
  playingSavedId,
  onPlaySaved,
  onRenameSaved,
  onToggleFavoriteSaved,
  onDeleteSaved,
  onExportWav,
  onExportMidi,
  onShareRecording,
  exportingWav,
  midiSupported,
  midiStatus,
  midiInputs,
  midiOutputs,
  selectedMidiInput,
  selectedMidiOutput,
  onConnectMidi,
  onSelectMidiInput,
  onSelectMidiOutput,
  ccMappings,
  learningCcTarget,
  onStartLearnCc,
  onClearCcMapping,
}) => {
  const [catFilter, setCatFilter] = useState<(typeof CATEGORIES)[number]>('All');
  const [newTakeName, setNewTakeName] = useState('');
  const [newFxPresetName, setNewFxPresetName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const filteredInstruments =
    catFilter === 'All'
      ? INSTRUMENT_CATALOG
      : catFilter === 'Favorites'
      ? INSTRUMENT_CATALOG.filter((i) => favoriteVoices.includes(i.id))
      : INSTRUMENT_CATALOG.filter((i) => i.category === catFilter);

  const updateFx = <K extends keyof SoundEffectsSettings>(key: K, val: SoundEffectsSettings[K]) => {
    onEffectsChange({ ...effects, [key]: val });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 7 cols: 18-Instrument Library + 3 Pedals + Layer/Split + Full DSP Chain */}
      <div className="space-y-5 lg:col-span-7">
        {/* Instrument Library */}
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
                Studio Instrument Library
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                18 acoustic, vintage electric, orchestral, and synth instruments
              </p>
            </div>
            <div className="flex flex-wrap gap-1 rounded-lg bg-stone-100 p-1 dark:bg-[#0B0C10]">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatFilter(c)}
                  className={`min-h-[30px] rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    catFilter === c
                      ? 'bg-white text-stone-900 shadow-sm dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : 'text-stone-600 hover:text-stone-900 dark:text-[#A89F91] dark:hover:text-[#F4EFE6]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {filteredInstruments.map((inst) => {
              const active = voice === inst.id;
              const isFav = favoriteVoices.includes(inst.id);
              return (
                <div
                  key={inst.id}
                  className={`flex min-h-[58px] items-start justify-between gap-1 rounded-lg border p-2.5 transition-colors ${
                    active
                      ? 'border-amber-600 bg-amber-50 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15'
                      : 'border-stone-200 bg-stone-50 hover:bg-stone-100 dark:border-white/8 dark:bg-[#0B0C10] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onVoiceChange(inst.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                      {inst.name}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-stone-500 dark:text-[#8E867A]">
                      {inst.category}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavoriteVoice(inst.id)}
                    aria-label={`Favorite ${inst.name}`}
                    className="rounded p-1 text-stone-400 hover:text-amber-500"
                  >
                    <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-500 text-amber-500' : ''}`} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Concert Pedals (Damper / Half-Pedal, Soft, Sostenuto) & Touch Curve */}
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-stone-200 pt-4 dark:border-white/8 sm:grid-cols-2">
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-stone-800 dark:text-[#E6DFD3]">
                <span>Concert Pedals (Half-Pedaling)</span>
                <span className="font-mono text-[11px] text-amber-600 dark:text-[#F5C76B]">
                  {Math.round(pedals.damper * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={pedals.damper}
                onChange={(e) => onPedalsChange({ ...pedals, damper: Number(e.target.value) })}
                aria-label="Damper Pedal Depth"
                className="concert-slider mb-2.5 w-full"
              />
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onPedalsChange({ ...pedals, damper: pedals.damper >= 0.7 ? 0 : 1 })
                  }
                  className={`min-h-[34px] rounded text-[11px] font-medium ${
                    pedals.damper >= 0.7
                      ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : pedals.damper >= 0.25
                      ? 'bg-amber-200 text-amber-950'
                      : 'bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-[#C9C0B1]'
                  }`}
                >
                  Damper
                </button>
                <button
                  type="button"
                  onClick={() => onPedalsChange({ ...pedals, soft: !pedals.soft })}
                  className={`min-h-[34px] rounded text-[11px] font-medium ${
                    pedals.soft
                      ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : 'bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-[#C9C0B1]'
                  }`}
                >
                  Soft (Una Corda)
                </button>
                <button
                  type="button"
                  onClick={() => onPedalsChange({ ...pedals, sostenuto: !pedals.sostenuto })}
                  className={`min-h-[34px] rounded text-[11px] font-medium ${
                    pedals.sostenuto
                      ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : 'bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-[#C9C0B1]'
                  }`}
                >
                  Sostenuto
                </button>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="flex items-center justify-between text-xs font-semibold text-stone-800 dark:text-[#E6DFD3]">
                <span>Touch Sensitivity</span>
                <select
                  value={touchCurve}
                  onChange={(e) => onTouchCurveChange(e.target.value as TouchCurve)}
                  aria-label="Touch Sensitivity Curve"
                  className="h-7 rounded border border-stone-300 bg-white px-2 text-xs text-stone-900 dark:border-white/10 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                >
                  <option value="soft">Soft Touch</option>
                  <option value="medium">Medium (Grand)</option>
                  <option value="hard">Hard (Heavy Action)</option>
                  <option value="fixed">Fixed Velocity</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="text-stone-600 dark:text-[#A89F91]">Dual Layer</span>
                    <button
                      type="button"
                      onClick={() => onDualToggle(!dualEnabled)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        dualEnabled ? 'bg-amber-600 text-white' : 'bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-[#A89F91]'
                      }`}
                    >
                      {dualEnabled ? 'On' : 'Off'}
                    </button>
                  </div>
                  <select
                    value={dualVoice}
                    onChange={(e) => onDualVoiceChange(e.target.value as InstrumentVoice)}
                    disabled={!dualEnabled}
                    className="h-8 w-full rounded border border-stone-300 bg-white px-1.5 text-[11px] disabled:opacity-45 dark:border-white/10 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                  >
                    {INSTRUMENT_CATALOG.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="text-stone-600 dark:text-[#A89F91]">Split Key</span>
                    <button
                      type="button"
                      onClick={() => onSplitToggle(!splitEnabled)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        splitEnabled ? 'bg-amber-600 text-white' : 'bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-[#A89F91]'
                      }`}
                    >
                      {splitEnabled ? 'On' : 'Off'}
                    </button>
                  </div>
                  <div className="flex gap-1">
                    <select
                      value={splitLeftVoice}
                      onChange={(e) => onSplitLeftVoiceChange(e.target.value as InstrumentVoice)}
                      disabled={!splitEnabled}
                      className="h-8 flex-1 rounded border border-stone-300 bg-white px-1 text-[11px] disabled:opacity-45 dark:border-white/10 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                    >
                      {INSTRUMENT_CATALOG.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={splitMidi}
                      onChange={(e) => onSplitMidiChange(Number(e.target.value))}
                      disabled={!splitEnabled}
                      className="h-8 w-14 rounded border border-stone-300 bg-white px-1 font-mono text-[10px] disabled:opacity-45 dark:border-white/10 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                    >
                      <option value={48}>C3</option>
                      <option value={55}>G3</option>
                      <option value={60}>C4</option>
                      <option value={67}>G4</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full Pro DSP Effects & Mastering Chain */}
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
                Effects Rack & Mastering Chain
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                Studio/Hall Reverb, Delay, Chorus, Phaser, Flanger, Distortion, Filter, Stereo Width, EQ, Compressor
              </p>
            </div>
            <button
              type="button"
              onClick={onResetEffects}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-white/12 dark:text-[#C9C0B1]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset DSP
            </button>
          </div>

          <div className="mb-4 flex flex-wrap gap-1.5">
            {SOUND_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset)}
                className="min-h-[34px] rounded-lg border border-stone-200 bg-stone-50 px-3 text-xs font-medium text-stone-800 hover:border-amber-500 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
              >
                {preset.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-x-5 gap-y-3.5 sm:grid-cols-3">
            {[
              { label: 'Master Vol', key: 'volume' as const, min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Studio Reverb', key: 'studioReverb' as const, min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Hall Reverb', key: 'hallReverb' as const, min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Echo Delay', key: 'delay' as const, min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Chorus', key: 'chorus' as const, min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Phaser', key: 'phaser' as const, min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Flanger', key: 'flanger' as const, min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Distortion', key: 'distortion' as const, min: 0, max: 0.85, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Filter Cutoff', key: 'filterCutoff' as const, min: 300, max: 18000, step: 50, fmt: (v: number) => `${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}Hz` },
              { label: 'Filter Q', key: 'filterResonance' as const, min: 0.5, max: 10, step: 0.1, fmt: (v: number) => `${v.toFixed(1)}` },
              { label: 'Stereo Width', key: 'stereoWidth' as const, min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { label: 'Comp Thresh', key: 'compThreshold' as const, min: -40, max: 0, step: 1, fmt: (v: number) => `${v} dB` },
              { label: 'Bass EQ', key: 'bassDb' as const, min: -12, max: 12, step: 1, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} dB` },
              { label: 'Mid EQ', key: 'midDb' as const, min: -12, max: 12, step: 1, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} dB` },
              { label: 'Treble EQ', key: 'trebleDb' as const, min: -12, max: 12, step: 1, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} dB` },
              { label: 'Transpose', key: 'transpose' as const, min: -12, max: 12, step: 1, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} st` },
              { label: 'Octave Shift', key: 'octaveShift' as const, min: -2, max: 2, step: 1, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} oct` },
              { label: 'Pitch Fine', key: 'pitchCents' as const, min: -50, max: 50, step: 1, fmt: (v: number) => `${v > 0 ? '+' : ''}${v} ct` },
            ].map((item) => (
              <div key={item.key}>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-stone-600 dark:text-[#A89F91]">{item.label}</span>
                  <span className="font-mono tabular-nums text-stone-900 dark:text-[#F4EFE6]">
                    {item.fmt(effects[item.key])}
                  </span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={effects[item.key]}
                  onChange={(e) => updateFx(item.key, Number(e.target.value))}
                  aria-label={item.label}
                  className="concert-slider w-full"
                />
              </div>
            ))}
          </div>

          {/* Save & Load Custom Effect Chain Presets */}
          <div className="mt-4 border-t border-stone-200 pt-3 dark:border-white/8">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newFxPresetName.trim()) return;
                onSaveEffectPreset(newFxPresetName.trim());
                setNewFxPresetName('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newFxPresetName}
                onChange={(e) => setNewFxPresetName(e.target.value)}
                placeholder="Save custom effect chain name…"
                className="min-h-[36px] flex-1 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              />
              <button
                type="submit"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-stone-900 px-3 text-xs font-medium text-white dark:bg-white/15 dark:text-[#F4EFE6]"
              >
                <Save className="h-3.5 w-3.5" />
                Save FX
              </button>
            </form>

            {customEffectPresets.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {customEffectPresets.map((fxp) => (
                  <div
                    key={fxp.id}
                    className="inline-flex items-center rounded-md border border-stone-300 bg-stone-50 text-xs dark:border-white/12 dark:bg-[#0B0C10]"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadEffectPreset(fxp)}
                      className="px-2.5 py-1 font-medium text-stone-800 hover:text-amber-600 dark:text-[#F5C76B]"
                    >
                      {fxp.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEffectPreset(fxp.id)}
                      aria-label={`Delete ${fxp.name}`}
                      className="border-l border-stone-300 px-1.5 py-1 text-stone-400 hover:text-red-500 dark:border-white/10"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Metronome */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-3 dark:border-white/8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onToggleMetronome}
                className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium whitespace-nowrap ${
                  metronomeOn
                    ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                    : 'bg-stone-100 text-stone-800 dark:bg-white/[0.08] dark:text-[#E6DFD3]'
                }`}
              >
                {metronomeOn ? 'Stop Metronome' : 'Metronome'}
              </button>
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3].map((b) => (
                  <span
                    key={b}
                    className={`h-2 w-2 rounded-full transition-transform ${
                      metronomeOn && metronomeBeat === b
                        ? b === 0
                          ? 'scale-125 bg-amber-500'
                          : 'scale-110 bg-stone-500 dark:bg-stone-300'
                        : 'bg-stone-300 dark:bg-white/15'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                type="range"
                min={40}
                max={220}
                step={1}
                value={bpm}
                onChange={(e) => onBpmChange(Number(e.target.value))}
                aria-label="Metronome Tempo BPM"
                className="concert-slider w-24"
              />
              <span className="w-16 font-mono text-xs tabular-nums text-stone-800 dark:text-[#E6DFD3]">
                {bpm} BPM
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right 5 cols: Recording Studio & Hardware MIDI + CC Controller Mapping */}
      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
          <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
            Recording & Export Library
          </h3>
          <p className="mb-3 text-xs text-stone-500 dark:text-[#9A9284]">
            Record, pause/resume, save history, and export WAV or MIDI
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onStartOrStopRecording}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-semibold ${
                isRecording
                  ? 'bg-red-600 text-white'
                  : 'border border-stone-300 bg-stone-50 text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]'
              }`}
            >
              {isRecording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Circle className="h-3.5 w-3.5 fill-red-500 text-red-500" />}
              <span>{isRecording ? 'Stop' : 'Record'}</span>
            </button>

            {isRecording && (
              <button
                type="button"
                onClick={onPauseOrResumeRecording}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-medium text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]"
              >
                {isRecordingPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span>{isRecordingPaused ? 'Resume' : 'Pause'}</span>
              </button>
            )}

            {hasUnsavedTake && !isRecording && (
              <>
                <button
                  type="button"
                  onClick={onPlayTake}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
                >
                  {isPlayingTake ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  <span>{isPlayingTake ? 'Stop' : 'Play Take'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onExportWav()}
                  disabled={exportingWav}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-800 dark:border-white/12 dark:text-[#E6DFD3]"
                >
                  <FileAudio className="h-3.5 w-3.5" />
                  WAV
                </button>
                <button
                  type="button"
                  onClick={() => onExportMidi()}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-800 dark:border-white/12 dark:text-[#E6DFD3]"
                >
                  <Download className="h-3.5 w-3.5" />
                  MIDI
                </button>
              </>
            )}
          </div>

          {hasUnsavedTake && !isRecording && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveTake(newTakeName.trim() || `Composition ${savedRecordings.length + 1}`);
                setNewTakeName('');
              }}
              className="mt-3 flex gap-2"
            >
              <input
                type="text"
                value={newTakeName}
                onChange={(e) => setNewTakeName(e.target.value)}
                placeholder="Name this composition…"
                className="min-h-[38px] flex-1 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              />
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-stone-900 px-3.5 text-xs font-semibold text-white dark:bg-white/15 dark:text-[#F4EFE6]"
              >
                Save
              </button>
            </form>
          )}

          <div className="mt-4 border-t border-stone-200 pt-3 dark:border-white/8">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-stone-600 dark:text-[#A89F91]">
              <span>Recording History</span>
              <span className="font-mono tabular-nums">{savedRecordings.length}</span>
            </div>

            {savedRecordings.length === 0 ? (
              <p className="rounded-lg border border-dashed border-stone-300 px-3 py-4 text-center text-xs text-stone-500 dark:border-white/10 dark:text-[#8E867A]">
                Save takes here to replay, export WAV/MIDI, or share.
              </p>
            ) : (
              <div className="max-h-56 divide-y divide-stone-200 overflow-y-auto rounded-lg border border-stone-200 bg-stone-50 dark:divide-white/8 dark:border-white/10 dark:bg-[#0B0C10]">
                {savedRecordings.map((rec) => (
                  <div key={rec.id} className="flex flex-col gap-2 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      {editingId === rec.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (editingName.trim()) onRenameSaved(rec.id, editingName.trim());
                            setEditingId(null);
                          }}
                          className="flex flex-1 gap-1.5"
                        >
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            autoFocus
                            className="h-7 flex-1 rounded border border-amber-500 bg-white px-2 text-xs text-stone-900 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                          />
                          <button type="submit" className="rounded bg-amber-600 px-2 text-xs text-white">
                            Save
                          </button>
                        </form>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-stone-900 dark:text-[#F4EFE6]">
                            {rec.name}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-stone-500 dark:text-[#8E867A]">
                            {(rec.durationMs / 1000).toFixed(1)}s · {rec.voice}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleFavoriteSaved(rec.id)}
                          className="flex h-7 w-7 items-center justify-center rounded text-stone-400 hover:bg-stone-200 dark:hover:bg-white/10"
                        >
                          <Star className={`h-3.5 w-3.5 ${rec.favorite ? 'fill-amber-500 text-amber-500' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPlaySaved(rec)}
                          className={`flex h-7 items-center rounded px-2 text-xs font-medium ${
                            playingSavedId === rec.id
                              ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                              : 'bg-stone-200 text-stone-800 dark:bg-white/10 dark:text-[#F4EFE6]'
                          }`}
                        >
                          {playingSavedId === rec.id ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onExportWav(rec)}
                        className="rounded border border-stone-300 px-2 py-0.5 text-[11px] font-medium text-stone-700 dark:border-white/10 dark:text-[#C9C0B1]"
                      >
                        WAV
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportMidi(rec)}
                        className="rounded border border-stone-300 px-2 py-0.5 text-[11px] font-medium text-stone-700 dark:border-white/10 dark:text-[#C9C0B1]"
                      >
                        MIDI
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareRecording(rec)}
                        className="inline-flex items-center gap-1 rounded border border-stone-300 px-2 py-0.5 text-[11px] font-medium text-stone-700 dark:border-white/10 dark:text-[#C9C0B1]"
                      >
                        <Share2 className="h-3 w-3" />
                        Share
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(rec.id);
                          setEditingName(rec.name);
                        }}
                        className="ml-auto rounded p-1 text-stone-500 hover:bg-stone-200 dark:hover:bg-white/10"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSaved(rec.id)}
                        className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Hardware MIDI + External Controller CC Mapping */}
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
                MIDI Hardware & Controller Map
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">{midiStatus}</p>
            </div>
            <button
              type="button"
              onClick={onConnectMidi}
              disabled={!midiSupported}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-stone-900 px-3 text-xs font-medium text-white disabled:opacity-40 dark:bg-[#E5A93C] dark:text-[#090A0D]"
            >
              <Cable className="h-3.5 w-3.5" />
              Connect
            </button>
          </div>

          <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={selectedMidiInput}
              onChange={(e) => onSelectMidiInput(e.target.value)}
              aria-label="MIDI Input"
              className="min-h-[36px] w-full rounded-lg border border-stone-300 bg-stone-50 px-2 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              <option value="all">All Inputs ({midiInputs.length})</option>
              {midiInputs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={selectedMidiOutput}
              onChange={(e) => onSelectMidiOutput(e.target.value)}
              aria-label="MIDI Output"
              className="min-h-[36px] w-full rounded-lg border border-stone-300 bg-stone-50 px-2 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              <option value="none">No Output ({midiOutputs.length})</option>
              {midiOutputs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* MIDI CC Learn Mapping */}
          <div className="border-t border-stone-200 pt-3 dark:border-white/8">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-stone-600 dark:text-[#A89F91]">
              <Sliders className="h-3.5 w-3.5" />
              <span>External Controller CC Mapping</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {CC_TARGETS.map((item) => {
                const mapped = ccMappings.find((m) => m.target === item.target);
                const isLearning = learningCcTarget === item.target;
                return (
                  <div
                    key={item.target}
                    className="flex items-center justify-between rounded border border-stone-200 bg-stone-50 px-2 py-1.5 text-[11px] dark:border-white/8 dark:bg-[#0B0C10]"
                  >
                    <span className="truncate font-medium text-stone-800 dark:text-[#E6DFD3]">
                      {item.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onStartLearnCc(isLearning ? null : item.target)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                          isLearning
                            ? 'bg-amber-600 text-white'
                            : 'bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-[#F5C76B]'
                        }`}
                      >
                        {isLearning ? 'Move Knob…' : mapped ? `CC ${mapped.cc}` : 'Learn'}
                      </button>
                      {mapped && (
                        <button
                          type="button"
                          onClick={() => onClearCcMapping(item.target)}
                          className="text-stone-400 hover:text-red-500"
                          title="Clear mapping"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
