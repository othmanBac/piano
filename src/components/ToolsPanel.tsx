import React, { useEffect, useMemo, useState } from 'react';
import { Cloud, Maximize2, Minimize2, Moon, Play, RotateCcw, Sun } from 'lucide-react';
import {
  buildChordNotes,
  CHORD_PROGRESSIONS,
  NOTE_NAMES,
  SCALE_FORMULAS,
} from '../data/musicTheory';
import {
  ArpeggiatorPattern,
  KeyboardLayoutMode,
  NoteLabelMode,
} from '../types/piano';

interface ToolsPanelProps {
  scaleRootIdx: number;
  scaleFormulaId: string;
  onScaleChange: (rootIdx: number, formulaId: string) => void;
  onAuditionNotesSeq: (groups: number[][], stepMs?: number) => void;
  arpEnabled: boolean;
  arpPattern: ArpeggiatorPattern;
  arpOctaves: number;
  onArpChange: (enabled: boolean, pattern: ArpeggiatorPattern, octaves: number) => void;
  layoutMode: KeyboardLayoutMode;
  onLayoutModeChange: (mode: KeyboardLayoutMode) => void;
  labelMode: NoteLabelMode;
  onLabelModeChange: (mode: NoteLabelMode) => void;
  keyZoom: number;
  onKeyZoomChange: (zoom: number) => void;
  theme: 'dark' | 'light';
  onThemeToggle: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onResetPreferences: () => void;
}

export const ToolsPanel: React.FC<ToolsPanelProps> = React.memo(({
  scaleRootIdx,
  scaleFormulaId,
  onScaleChange,
  onAuditionNotesSeq,
  arpEnabled,
  arpPattern,
  arpOctaves,
  onArpChange,
  layoutMode,
  onLayoutModeChange,
  labelMode,
  onLabelModeChange,
  keyZoom,
  onKeyZoomChange,
  theme,
  onThemeToggle,
  isFullscreen,
  onToggleFullscreen,
  onResetPreferences,
}) => {
  const [progRootIdx, setProgRootIdx] = useState(0);
  const [progId, setProgId] = useState(CHORD_PROGRESSIONS[0].id);
  const [cloudInfo, setCloudInfo] = useState<{
    configured: boolean;
    provider: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/cloud/status')
      .then((r) => r.json())
      .then((d) => setCloudInfo(d))
      .catch(() =>
        setCloudInfo({
          configured: false,
          provider: 'Local Studio Storage',
          message: 'Saved locally in your browser.',
        })
      );
  }, []);

  const selectedProg = useMemo(
    () => CHORD_PROGRESSIONS.find((p) => p.id === progId) ?? CHORD_PROGRESSIONS[0],
    [progId]
  );

  const generatedChords = useMemo(() => {
    const baseC4 = 60 + progRootIdx;
    return selectedProg.chords.map((c) => {
      const rootMidi = baseC4 + c.semitoneOffset;
      const rootName = NOTE_NAMES[(progRootIdx + c.semitoneOffset) % 12];
      const suffix =
        c.quality === 'maj'
          ? ''
          : c.quality === 'min'
          ? 'm'
          : c.quality === 'dom7'
          ? '7'
          : c.quality;
      return {
        label: `${rootName}${suffix}`,
        numeral: c.numeral,
        midis: buildChordNotes(rootMidi, c.quality),
      };
    });
  }, [progRootIdx, selectedProg]);

  const activeScaleFormula =
    SCALE_FORMULAS.find((s) => s.id === scaleFormulaId) ?? SCALE_FORMULAS[0];

  const generatedScaleNotes = useMemo(() => {
    if (activeScaleFormula.intervals.length === 0) return [];
    const base = 60 + scaleRootIdx;
    return [...activeScaleFormula.intervals.map((iv) => base + iv), base + 12];
  }, [scaleRootIdx, activeScaleFormula]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-6">
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
                Chord Progression Generator
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                Tap any chord to audition or play the full progression
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onAuditionNotesSeq(
                  generatedChords.map((c) => c.midis),
                  900
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Play All
            </button>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-2">
            <select
              value={progRootIdx}
              onChange={(e) => setProgRootIdx(Number(e.target.value))}
              aria-label="Progression Key"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              {NOTE_NAMES.map((n, i) => (
                <option key={n} value={i}>
                  Key of {n}
                </option>
              ))}
            </select>

            <select
              value={progId}
              onChange={(e) => setProgId(e.target.value)}
              aria-label="Progression Style"
              className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              {CHORD_PROGRESSIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.style}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {generatedChords.map((chord, idx) => (
              <button
                key={`${chord.label}-${idx}`}
                type="button"
                onClick={() => onAuditionNotesSeq([chord.midis], 750)}
                className="flex min-h-[60px] flex-col items-center justify-center rounded-lg border border-stone-200 bg-stone-50 p-2 transition-colors hover:border-amber-500 dark:border-white/10 dark:bg-[#0B0C10]"
              >
                <span className="font-mono text-sm font-bold text-stone-900 dark:text-[#F5C76B]">
                  {chord.label}
                </span>
                <span className="text-[11px] text-stone-500 dark:text-[#9A9284]">
                  {chord.numeral}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
                Scale Generator & Spotlight
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                Illuminate any scale across all 88 keys
              </p>
            </div>
            {generatedScaleNotes.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onAuditionNotesSeq(
                    generatedScaleNotes.map((m) => [m]),
                    260
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-800 dark:border-white/12 dark:text-[#E6DFD3]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Audition
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={scaleRootIdx}
              onChange={(e) => onScaleChange(Number(e.target.value), scaleFormulaId)}
              className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              {NOTE_NAMES.map((n, i) => (
                <option key={n} value={i}>
                  Root: {n}
                </option>
              ))}
            </select>

            <select
              value={scaleFormulaId}
              onChange={(e) => onScaleChange(scaleRootIdx, e.target.value)}
              className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              {SCALE_FORMULAS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {activeScaleFormula.intervals.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-xs">
              {activeScaleFormula.intervals.map((iv) => (
                <span
                  key={iv}
                  className="rounded bg-stone-100 px-2 py-1 text-stone-800 dark:bg-white/10 dark:text-[#F5C76B]"
                >
                  {NOTE_NAMES[(scaleRootIdx + iv) % 12]}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-5 lg:col-span-6">
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
                Real-Time Arpeggiator
              </h3>
              <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                Hold any chord to trigger rhythmic patterns synced to tempo
              </p>
            </div>
            <button
              type="button"
              onClick={() => onArpChange(!arpEnabled, arpPattern, arpOctaves)}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold ${
                arpEnabled
                  ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                  : 'bg-stone-100 text-stone-700 dark:bg-white/10 dark:text-[#C9C0B1]'
              }`}
            >
              {arpEnabled ? 'Arp Active' : 'Enable Arp'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={arpPattern}
              onChange={(e) =>
                onArpChange(arpEnabled, e.target.value as ArpeggiatorPattern, arpOctaves)
              }
              className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              <option value="up">Pattern: Up</option>
              <option value="down">Pattern: Down</option>
              <option value="updown">Pattern: Up & Down</option>
              <option value="random">Pattern: Random</option>
            </select>

            <select
              value={arpOctaves}
              onChange={(e) => onArpChange(arpEnabled, arpPattern, Number(e.target.value))}
              className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              <option value={1}>Span: 1 Octave</option>
              <option value={2}>Span: 2 Octaves</option>
            </select>
          </div>
        </div>

        {/* Layout, Theme & Cloud Synchronization Status */}
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
              Workspace & Sync
            </h3>
            <button
              type="button"
              onClick={onResetPreferences}
              className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 dark:text-[#9A9284] dark:hover:text-[#F4EFE6]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-stone-500 dark:text-[#9A9284]">
                Keyboard View
              </label>
              <select
                value={layoutMode}
                onChange={(e) => onLayoutModeChange(e.target.value as KeyboardLayoutMode)}
                className="min-h-[40px] w-full rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              >
                <option value="panorama88">Full 88 Keys (A0–C8)</option>
                <option value="performance37">3-Octave Concert (37 Keys)</option>
                <option value="compact25">2-Octave Compact (25 Keys)</option>
                <option value="mobile_fit">Mobile Fit (1 Octave Large)</option>
                <option value="mobile_stacked">Mobile Dual-Row (2 Octaves)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-stone-500 dark:text-[#9A9284]">
                Key Labels
              </label>
              <select
                value={labelMode}
                onChange={(e) => onLabelModeChange(e.target.value as NoteLabelMode)}
                className="min-h-[40px] w-full rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              >
                <option value="notes">Note Names (C4, D4...)</option>
                <option value="solfege">Solfege (Do, Re, Mi...)</option>
                <option value="keys">Computer Keyboard (A, W, S...)</option>
                <option value="off">Clean Ivory (No Labels)</option>
              </select>
            </div>
          </div>

          {layoutMode === 'panorama88' && (
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-stone-600 dark:text-[#A89F91]">88-Key Zoom</span>
                <span className="font-mono tabular-nums text-stone-900 dark:text-[#F4EFE6]">
                  {keyZoom.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={2}
                step={0.1}
                value={keyZoom}
                onChange={(e) => onKeyZoomChange(Number(e.target.value))}
                className="concert-slider w-full"
              />
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onThemeToggle}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-stone-300 bg-stone-50 px-4 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-stone-700" />}
              <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-stone-300 bg-stone-50 px-4 text-xs font-medium text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
          </div>

          {/* Honest Cloud Sync Status */}
          <div className="mt-4 rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs dark:border-white/8 dark:bg-[#0B0C10]">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-stone-800 dark:text-[#E6DFD3]">
              <Cloud className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
              <span>Storage & Cloud Sync · {cloudInfo?.provider ?? 'Checking…'}</span>
            </div>
            <p className="text-[11px] text-stone-500 dark:text-[#9A9284]">
              {cloudInfo?.message ?? 'Verifying storage provider…'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});
