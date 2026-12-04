import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Music, Sparkles } from 'lucide-react';
import { guitarEngine } from '../audio/guitarEngine';
import {
  GUITAR_CHORD_LIBRARY,
  GUITAR_SCALES,
  GUITAR_TUNINGS,
  GUITAR_TYPES,
  midiToGuitarNoteName,
  midiToPitchClass,
  NOTE_NAMES_SHARP,
} from '../data/guitarTheory';
import { GuitarChordDef, GuitarType } from '../types/guitar';

export interface InteractiveGuitarDeckProps {
  guitarType: GuitarType;
  tuningId: string;
  selectedChord: GuitarChordDef | null;
  scaleRootIdx: number;
  scaleId: string;
  guidedTargets?: Array<{ stringIdx: number; fret: number }>;
  keyboardShortcutsEnabled?: boolean;
  compact?: boolean;
  onPluckNote: (stringIdx: number, fret: number, midi: number, velocity: number) => void;
  onStrumChord?: (chord: GuitarChordDef, direction: 'down' | 'up') => void;
  onSelectChord?: (chord: GuitarChordDef | null) => void;
}

const FRET_COUNT = 15;
const INLAY_FRETS = new Set([3, 5, 7, 9, 15]);

export const InteractiveGuitarDeck: React.FC<InteractiveGuitarDeckProps> = React.memo(({
  guitarType,
  tuningId,
  selectedChord,
  scaleRootIdx,
  scaleId,
  guidedTargets = [],
  keyboardShortcutsEnabled = true,
  compact = false,
  onPluckNote,
  onStrumChord,
  onSelectChord,
}) => {
  const tuning = useMemo(
    () => GUITAR_TUNINGS.find((t) => t.id === tuningId) ?? GUITAR_TUNINGS[0],
    [tuningId]
  );
  const guitarMeta = useMemo(
    () => GUITAR_TYPES.find((g) => g.id === guitarType) ?? GUITAR_TYPES[0],
    [guitarType]
  );

  // Per-string held fret (ordered low E [0] .. high E [5]); -1 means muted string
  const [heldFrets, setHeldFrets] = useState<[number, number, number, number, number, number]>([
    0, 0, 0, 0, 0, 0,
  ]);
  const [vibratingStrings, setVibratingStrings] = useState<boolean[]>([
    false, false, false, false, false, false,
  ]);
  const [flashFret, setFlashFret] = useState<{ stringIdx: number; fret: number } | null>(null);
  const [lastPlayedLabel, setLastPlayedLabel] = useState<string>('Open Standard Tuning');
  const [playMode, setPlayMode] = useState<'pluck' | 'hold'>('pluck');

  const stringTimersRef = useRef<number[]>([0, 0, 0, 0, 0, 0]);
  const flashTimerRef = useRef<number>(0);
  const isStrumPointerDownRef = useRef(false);
  const lastStrummedStringRef = useRef<number | null>(null);
  const strumStartYRef = useRef<number>(0);

  // Sync selected chord into held frets
  useEffect(() => {
    if (selectedChord) {
      setHeldFrets([...selectedChord.frets]);
      setLastPlayedLabel(selectedChord.name);
    }
  }, [selectedChord]);

  useEffect(() => {
    return () => {
      stringTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const scalePitchSet = useMemo(() => {
    const def = GUITAR_SCALES.find((s) => s.id === scaleId);
    if (!def || def.intervals.length === 0) return new Set<number>();
    return new Set(def.intervals.map((iv) => (scaleRootIdx + iv) % 12));
  }, [scaleId, scaleRootIdx]);

  const pulseStringVisual = useCallback((stringIdx: number, fret: number, midi: number) => {
    setVibratingStrings((prev) => {
      const next = [...prev];
      next[stringIdx] = true;
      return next;
    });
    if (stringTimersRef.current[stringIdx]) {
      window.clearTimeout(stringTimersRef.current[stringIdx]);
    }
    stringTimersRef.current[stringIdx] = window.setTimeout(() => {
      setVibratingStrings((prev) => {
        const next = [...prev];
        next[stringIdx] = false;
        return next;
      });
    }, 440);

    setFlashFret({ stringIdx, fret });
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashFret(null), 380);
    setLastPlayedLabel(`${midiToGuitarNoteName(midi)} · String ${6 - stringIdx}, Fret ${fret}`);
  }, []);

  const triggerStringFret = useCallback(
    (stringIdx: number, fret: number, velocity = 0.84) => {
      if (fret < 0) return;
      const openMidi = tuning.openMidis[stringIdx];
      const midi = openMidi + fret;
      const pan = ((stringIdx - 2.5) / 3) * 0.28;
      guitarEngine.pluckString(midi, velocity, guitarType, 0, pan);
      pulseStringVisual(stringIdx, fret, midi);
      onPluckNote(stringIdx, fret, midi, velocity);
    },
    [tuning.openMidis, guitarType, pulseStringVisual, onPluckNote]
  );

  const handleFretClick = useCallback(
    (stringIdx: number, fret: number) => {
      setHeldFrets((prev) => {
        const next: [number, number, number, number, number, number] = [...prev];
        next[stringIdx] = fret;
        return next;
      });
      if (playMode === 'pluck') {
        triggerStringFret(stringIdx, fret, 0.85);
      } else {
        setLastPlayedLabel(`Fretted String ${6 - stringIdx}, Fret ${fret}`);
      }
    },
    [playMode, triggerStringFret]
  );

  const handlePluckHeldString = useCallback(
    (stringIdx: number, vel = 0.86) => {
      const fret = heldFrets[stringIdx];
      if (fret < 0) return;
      triggerStringFret(stringIdx, fret, vel);
    },
    [heldFrets, triggerStringFret]
  );

  const handleStrumCurrent = useCallback(
    (direction: 'down' | 'up') => {
      if (selectedChord && onStrumChord) {
        onStrumChord(selectedChord, direction);
      }
      const notes: Array<{ midi: number; stringIdx: number; fret: number }> = [];
      for (let s = 0; s < 6; s++) {
        const fret = heldFrets[s];
        if (fret >= 0) {
          notes.push({ midi: tuning.openMidis[s] + fret, stringIdx: s, fret });
        }
      }
      if (notes.length === 0) return;
      const ordered =
        direction === 'down'
          ? notes.sort((a, b) => a.stringIdx - b.stringIdx)
          : notes.sort((a, b) => b.stringIdx - a.stringIdx);

      ordered.forEach((item, idx) => {
        const delayMs = idx * 22;
        guitarEngine.pluckString(
          item.midi,
          0.84,
          guitarType,
          delayMs / 1000,
          ((item.stringIdx - 2.5) / 3) * 0.25
        );
        window.setTimeout(() => {
          pulseStringVisual(item.stringIdx, item.fret, item.midi);
          onPluckNote(item.stringIdx, item.fret, item.midi, 0.84);
        }, delayMs);
      });

      setLastPlayedLabel(
        selectedChord ? `${selectedChord.name} (${direction === 'down' ? 'Down' : 'Up'} Strum)` : 'Strummed Neck'
      );
    },
    [selectedChord, onStrumChord, heldFrets, tuning.openMidis, guitarType, pulseStringVisual, onPluckNote]
  );

  const handleFingerpickRoll = useCallback(() => {
    // Classic P-I-M-A-M-I arpeggio order across playable strings
    const playable = [0, 1, 2, 3, 4, 5].filter((s) => heldFrets[s] >= 0);
    if (playable.length === 0) return;
    const bass = playable[0];
    const treble = playable.slice(-3);
    const pattern = [bass, treble[0] ?? bass, treble[1] ?? bass, treble[2] ?? bass, treble[1] ?? bass, treble[0] ?? bass];

    pattern.forEach((sIdx, step) => {
      const fret = heldFrets[sIdx];
      const midi = tuning.openMidis[sIdx] + fret;
      const delayMs = step * 115;
      guitarEngine.pluckString(midi, step === 0 ? 0.86 : 0.72, guitarType, delayMs / 1000, 0);
      window.setTimeout(() => {
        pulseStringVisual(sIdx, fret, midi);
        onPluckNote(sIdx, fret, midi, step === 0 ? 0.86 : 0.72);
      }, delayMs);
    });
    setLastPlayedLabel(selectedChord ? `${selectedChord.name} Fingerpick` : 'Fingerpick Pattern');
  }, [heldFrets, tuning.openMidis, guitarType, pulseStringVisual, onPluckNote, selectedChord]);

  // Computer keyboard shortcuts when Guitar Deck is active
  useEffect(() => {
    if (!keyboardShortcutsEnabled) return;
    const scaleNotes = ['z', 'x', 'c', 'v', 'b', 'n', 'm', ','];
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key >= '1' && key <= '6') {
        e.preventDefault();
        // Key 1 = High E (idx 5) or 6 = Low E (idx 0) — intuitive top-to-bottom 1..6 string numbers
        const stringIdx = 6 - Number(key);
        handlePluckHeldString(stringIdx, 0.86);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault();
        handleStrumCurrent('down');
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleStrumCurrent('up');
        return;
      }
      const scalePos = scaleNotes.indexOf(key);
      if (scalePos !== -1) {
        e.preventDefault();
        const def = GUITAR_SCALES.find((s) => s.id === scaleId);
        const intervals = def && def.intervals.length > 0 ? def.intervals : [0, 2, 4, 5, 7, 9, 11];
        const semi = intervals[scalePos % intervals.length] + Math.floor(scalePos / intervals.length) * 12;
        const targetMidi = 48 + scaleRootIdx + semi;
        // Map onto top treble strings neatly
        const stringIdx = targetMidi >= 64 ? 5 : targetMidi >= 59 ? 4 : 3;
        const fret = Math.max(0, Math.min(FRET_COUNT, targetMidi - tuning.openMidis[stringIdx]));
        triggerStringFret(stringIdx, fret, 0.82);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    keyboardShortcutsEnabled,
    handlePluckHeldString,
    handleStrumCurrent,
    scaleId,
    scaleRootIdx,
    tuning.openMidis,
    triggerStringFret,
  ]);

  // Display strings top-to-bottom as High E (idx 5) down to Low E (idx 0), standard tab & player view
  const displayStrings = [5, 4, 3, 2, 1, 0];
  const quickChords = useMemo(
    () =>
      ['C', 'G', 'D', 'Am', 'Em', 'F', 'E7', 'Dm7', 'E5']
        .map((id) => GUITAR_CHORD_LIBRARY.find((c) => c.id === id))
        .filter((c): c is GuitarChordDef => Boolean(c)),
    []
  );

  // Soundhole / Pickup swipe-strumming handlers
  const handleSoundholePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isStrumPointerDownRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = Math.max(0, Math.min(0.999, (e.clientY - rect.top) / rect.height));
    const displayIdx = Math.floor(relY * 6);
    const stringIdx = displayStrings[displayIdx];
    if (stringIdx !== undefined && lastStrummedStringRef.current !== stringIdx) {
      lastStrummedStringRef.current = stringIdx;
      handlePluckHeldString(stringIdx, 0.84);
    }
  };

  const fretboardBg =
    guitarType === 'classical'
      ? 'from-[#2A1B12] via-[#22150D] to-[#1A100A]'
      : guitarType === 'electric'
      ? 'from-[#171920] via-[#12141A] to-[#0D0E12]'
      : guitarType === 'bass'
      ? 'from-[#1C1917] via-[#151311] to-[#0F0D0C]'
      : 'from-[#261A14] via-[#1E140F] to-[#170F0B]';

  return (
    <section
      aria-label="Interactive Virtual Guitar"
      className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-[#111318] sm:p-4"
    >
      {/* Guitar Header & Quick Actions */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-[#9A9284]">
            <span>{guitarMeta.name}</span>
            <span aria-hidden="true">·</span>
            <span>{tuning.name}</span>
            {scaleId !== 'none' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-[#F5C76B]">
                  {NOTE_NAMES_SHARP[scaleRootIdx]} {GUITAR_SCALES.find((s) => s.id === scaleId)?.name}
                </span>
              </>
            )}
          </div>
          <h3
            className="truncate font-serif text-lg font-semibold text-stone-900 dark:text-[#F6F1E8] sm:text-2xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {lastPlayedLabel}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 dark:border-white/10 dark:bg-[#0B0C10]">
            <button
              type="button"
              onClick={() => setPlayMode('pluck')}
              className={`min-h-[34px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                playMode === 'pluck'
                  ? 'bg-white text-stone-900 shadow-sm dark:bg-[#E5A93C] dark:text-[#090A0D]'
                  : 'text-stone-600 dark:text-[#A89F91]'
              }`}
            >
              Tap to Pluck
            </button>
            <button
              type="button"
              onClick={() => setPlayMode('hold')}
              className={`min-h-[34px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                playMode === 'hold'
                  ? 'bg-white text-stone-900 shadow-sm dark:bg-[#E5A93C] dark:text-[#090A0D]'
                  : 'text-stone-600 dark:text-[#A89F91]'
              }`}
            >
              Hold Shapes
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleStrumCurrent('down')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-[#E5A93C] dark:text-[#090A0D] dark:hover:bg-[#f0b951] whitespace-nowrap"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            <span>Strum Down</span>
          </button>
          <button
            type="button"
            onClick={() => handleStrumCurrent('up')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3] whitespace-nowrap"
          >
            <ArrowUp className="h-3.5 w-3.5" />
            <span>Strum Up</span>
          </button>
          {!compact && (
            <button
              type="button"
              onClick={handleFingerpickRoll}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3] whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-[#E5A93C]" />
              <span>Fingerpick</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Chords Bar */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-medium text-stone-500 dark:text-[#9A9284]">
          Quick Chords:
        </span>
        <button
          type="button"
          onClick={() => {
            onSelectChord?.(null);
            setHeldFrets([0, 0, 0, 0, 0, 0]);
            setLastPlayedLabel('Open Strings');
          }}
          className={`min-h-[30px] rounded-md border px-2.5 text-xs font-medium transition-colors ${
            !selectedChord
              ? 'border-amber-600 bg-amber-50 text-amber-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F5C76B]'
              : 'border-stone-200 bg-stone-50 text-stone-700 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#C9C0B1]'
          }`}
        >
          Open
        </button>
        {quickChords.map((ch) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => {
              onSelectChord?.(ch);
              setHeldFrets([...ch.frets]);
              if (onStrumChord) onStrumChord(ch, 'down');
              else {
                const notes = ch.frets
                  .map((f, idx) => (f >= 0 ? { midi: tuning.openMidis[idx] + f, stringIdx: idx, fret: f } : null))
                  .filter((x): x is { midi: number; stringIdx: number; fret: number } => Boolean(x));
                notes.forEach((item, order) => {
                  const delayMs = order * 22;
                  guitarEngine.pluckString(item.midi, 0.84, guitarType, delayMs / 1000, 0);
                  window.setTimeout(() => {
                    pulseStringVisual(item.stringIdx, item.fret, item.midi);
                    onPluckNote(item.stringIdx, item.fret, item.midi, 0.84);
                  }, delayMs);
                });
                setLastPlayedLabel(`${ch.name} Strum`);
              }
            }}
            className={`min-h-[30px] rounded-md border px-2.5 text-xs font-semibold transition-colors ${
              selectedChord?.id === ch.id
                ? 'border-amber-600 bg-amber-600 text-white dark:border-[#E5A93C] dark:bg-[#E5A93C] dark:text-[#090A0D]'
                : 'border-stone-200 bg-stone-50 text-stone-800 hover:bg-stone-100 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
            }`}
          >
            {ch.id}
          </button>
        ))}
      </div>

      {/* Main Interactive Fretboard + Soundhole Strum Zone */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Neck & Fretboard (9 cols on desktop) */}
        <div className="overflow-x-auto rounded-xl border border-stone-300 bg-[#17120E] shadow-inner dark:border-white/12 lg:col-span-9">
          <div
            className={`min-w-[680px] bg-gradient-to-b ${fretboardBg} px-2 py-2.5 select-none`}
            style={{ touchAction: 'pan-x' }}
          >
            {/* Fret Numbers Header */}
            <div className="mb-1 grid grid-cols-[54px_repeat(15,minmax(0,1fr))] items-center text-center font-mono text-[10px] tabular-nums text-stone-400">
              <span>Nut (0)</span>
              {Array.from({ length: FRET_COUNT }, (_, f) => f + 1).map((fretNum) => (
                <span
                  key={fretNum}
                  className={
                    fretNum === 12 || INLAY_FRETS.has(fretNum)
                      ? 'font-semibold text-amber-400/90'
                      : ''
                  }
                >
                  {fretNum}
                </span>
              ))}
            </div>

            {/* 6 Interactive Strings */}
            <div className="relative rounded-lg border border-white/10 bg-black/25">
              {/* Fretboard Inlay Dots */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-[54px_repeat(15,minmax(0,1fr))]">
                <div className="border-r-4 border-[#EFE6D5]/80" />
                {Array.from({ length: FRET_COUNT }, (_, f) => f + 1).map((fretNum) => (
                  <div
                    key={fretNum}
                    className="relative flex flex-col items-center justify-center border-r border-stone-400/35"
                  >
                    {INLAY_FRETS.has(fretNum) && (
                      <div className="h-2.5 w-2.5 rounded-full bg-amber-100/20" />
                    )}
                    {fretNum === 12 && (
                      <div className="flex flex-col gap-10">
                        <div className="h-2.5 w-2.5 rounded-full bg-amber-100/25" />
                        <div className="h-2.5 w-2.5 rounded-full bg-amber-100/25" />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {displayStrings.map((stringIdx) => {
                const isVibrating = vibratingStrings[stringIdx];
                const heldFret = heldFrets[stringIdx];
                const isMuted = heldFret < 0;
                const thicknessPx = 1.4 + (5 - stringIdx) * 0.55;
                const openMidi = tuning.openMidis[stringIdx];

                return (
                  <div
                    key={stringIdx}
                    className="relative grid h-9 grid-cols-[54px_repeat(15,minmax(0,1fr))] items-center"
                  >
                    {/* Physical String Line */}
                    <div
                      className={`pointer-events-none absolute right-0 left-0 z-10 transition-transform duration-75 ${
                        isVibrating ? 'scale-y-[2.2] brightness-150' : ''
                      }`}
                      style={{
                        height: `${thicknessPx}px`,
                        backgroundColor: isVibrating
                          ? '#F5C76B'
                          : isMuted
                          ? 'rgba(148,163,184,0.28)'
                          : guitarMeta.stringColor,
                        boxShadow: isVibrating
                          ? '0 0 10px rgba(245, 199, 107, 0.85)'
                          : '0 1px 2px rgba(0,0,0,0.65)',
                      }}
                    />

                    {/* Open String Nut Button (Fret 0) */}
                    <button
                      type="button"
                      onClick={() => handleFretClick(stringIdx, 0)}
                      aria-label={`String ${6 - stringIdx} open (${tuning.labels[stringIdx]})`}
                      className="relative z-20 flex h-full items-center justify-center border-r-2 border-stone-200/40 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
                    >
                      <span
                        className={`flex h-6 min-w-[30px] items-center justify-center rounded-md px-1 font-mono text-[10px] tabular-nums transition-colors ${
                          isMuted
                            ? 'bg-red-950/80 text-red-300 border border-red-500/40'
                            : heldFret === 0
                            ? 'bg-amber-500 text-[#090A0D] font-bold shadow'
                            : 'bg-black/60 text-stone-200 hover:bg-black/85'
                        }`}
                      >
                        {isMuted ? 'X' : tuning.labels[stringIdx]}
                      </span>
                    </button>

                    {/* Frets 1..15 */}
                    {Array.from({ length: FRET_COUNT }, (_, f) => f + 1).map((fretNum) => {
                      const midi = openMidi + fretNum;
                      const pc = ((midi % 12) + 12) % 12;
                      const isHeld = heldFret === fretNum;
                      const isFlashed =
                        flashFret?.stringIdx === stringIdx && flashFret?.fret === fretNum;
                      const isGuided = guidedTargets.some(
                        (g) => g.stringIdx === stringIdx && g.fret === fretNum
                      );
                      const inScale = scalePitchSet.has(pc);
                      const isRoot = scaleId !== 'none' && pc === scaleRootIdx;

                      return (
                        <button
                          key={fretNum}
                          type="button"
                          onClick={() => handleFretClick(stringIdx, fretNum)}
                          aria-label={`String ${6 - stringIdx} fret ${fretNum} (${midiToGuitarNoteName(midi)})`}
                          className="group relative z-20 flex h-full items-center justify-center focus-visible:outline-none"
                        >
                          {isGuided ? (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white shadow-md ring-2 ring-emerald-300">
                              {midiToPitchClass(midi)}
                            </span>
                          ) : isFlashed ? (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-[10px] font-bold text-[#090A0D] shadow-lg ring-2 ring-amber-200">
                              {midiToPitchClass(midi)}
                            </span>
                          ) : isHeld ? (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-600 text-[10px] font-bold text-white shadow dark:bg-[#E5A93C] dark:text-[#090A0D]">
                              {midiToPitchClass(midi)}
                            </span>
                          ) : inScale ? (
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-mono ${
                                isRoot
                                  ? 'bg-amber-500/85 text-[#090A0D] font-bold'
                                  : 'border border-amber-300/60 bg-black/65 text-amber-200'
                              }`}
                            >
                              {midiToPitchClass(midi)}
                            </span>
                          ) : (
                            <span className="h-5 w-5 rounded-full text-[9px] font-mono leading-5 text-transparent transition-colors group-hover:bg-white/20 group-hover:text-white">
                              {midiToPitchClass(midi)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right-Hand Soundhole / Pickup Pluck & Swipe-Strum Zone (3 cols on desktop) */}
        <div className="flex flex-col justify-between rounded-xl border border-stone-300 bg-[#14110E] p-3 text-stone-100 dark:border-white/12 lg:col-span-3">
          <div className="mb-2 flex items-center justify-between text-[11px] text-stone-300">
            <span className="flex items-center gap-1.5 font-semibold">
              <Music className="h-3.5 w-3.5 text-amber-400" />
              <span>Pluck & Swipe Strum</span>
            </span>
            <span className="font-mono text-[10px] text-stone-400">Keys 1–6</span>
          </div>

          <div
            onPointerDown={(e) => {
              isStrumPointerDownRef.current = true;
              lastStrummedStringRef.current = null;
              strumStartYRef.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
              handleSoundholePointerMove(e);
            }}
            onPointerMove={handleSoundholePointerMove}
            onPointerUp={(e) => {
              isStrumPointerDownRef.current = false;
              lastStrummedStringRef.current = null;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            }}
            onPointerCancel={() => {
              isStrumPointerDownRef.current = false;
              lastStrummedStringRef.current = null;
            }}
            className="relative flex flex-1 flex-col justify-between rounded-lg border border-amber-500/25 bg-[radial-gradient(circle_at_center,rgba(229,169,60,0.16),rgba(10,9,8,0.95)_70%)] px-2.5 py-2 select-none"
            style={{ touchAction: 'none' }}
          >
            {displayStrings.map((stringIdx, rowIdx) => {
              const fret = heldFrets[stringIdx];
              const isMuted = fret < 0;
              const midi = tuning.openMidis[stringIdx] + Math.max(0, fret);
              const isVib = vibratingStrings[stringIdx];
              return (
                <button
                  key={stringIdx}
                  type="button"
                  onClick={() => handlePluckHeldString(stringIdx, 0.86)}
                  disabled={isMuted}
                  aria-label={`Pluck string ${rowIdx + 1} (${isMuted ? 'Muted' : midiToGuitarNoteName(midi)})`}
                  className={`group relative flex min-h-[34px] items-center justify-between gap-2 rounded px-2 text-xs transition-colors ${
                    isMuted
                      ? 'opacity-35 cursor-not-allowed'
                      : isVib
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'hover:bg-white/5'
                  }`}
                >
                  <span className="font-mono text-[10px] text-stone-400">#{rowIdx + 1}</span>
                  <div
                    className={`h-[2px] flex-1 transition-all ${
                      isVib ? 'scale-y-150 bg-[#F5C76B] shadow-[0_0_8px_#F5C76B]' : 'bg-stone-400/70'
                    }`}
                  />
                  <span className="w-9 text-right font-mono text-[11px] font-semibold tabular-nums text-amber-300">
                    {isMuted ? 'X' : midiToGuitarNoteName(midi)}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-2 text-[11px] text-stone-400">
            Drag vertically to strum across strings, tap any string to pluck, or use keys 1–6 & Arrows.
          </p>
        </div>
      </div>
    </section>
  );
});
