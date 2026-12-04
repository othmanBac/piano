import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { noteStore } from '../audio/noteStore';
import { ALL_88_KEYS, OFFSET_TO_SHORTCUT } from '../data/musicTheory';
import { KeyboardLayoutMode, NoteLabelMode, PianoKeyDef } from '../types/piano';

interface PianoKeyboardProps {
  visibleKeys: PianoKeyDef[];
  scalePitchClasses: Set<number>;
  labelMode: NoteLabelMode;
  layoutMode: KeyboardLayoutMode;
  baseMidi: number;
  splitEnabled: boolean;
  splitMidi: number;
  keyZoom: number;
  onJumpToMidi: (midi: number) => void;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
}

interface KeyboardRowProps {
  rowKeys: PianoKeyDef[];
  scalePitchClasses: Set<number>;
  labelMode: NoteLabelMode;
  baseMidi: number;
  splitEnabled: boolean;
  splitMidi: number;
  compactHeight?: boolean;
  minWhiteWidthPx?: number;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
}

const KeyboardRow: React.FC<KeyboardRowProps> = React.memo(({
  rowKeys,
  scalePitchClasses,
  labelMode,
  baseMidi,
  splitEnabled,
  splitMidi,
  compactHeight = false,
  minWhiteWidthPx,
  onNoteOn,
  onNoteOff,
}) => {
  const pointerMapRef = useRef<Map<number, number>>(new Map());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerRectRef = useRef<DOMRect | null>(null);

  // Imperative DOM refs per MIDI key for zero-React-render instant visual response
  const keyNodesRef = useRef<Map<number, { el: HTMLDivElement; isBlack: boolean }>>(new Map());
  const sustainBarRefs = useRef<Map<number, HTMLSpanElement>>(new Map());
  const guideBoxRefs = useRef<Map<number, HTMLSpanElement>>(new Map());

  const whiteKeys = useMemo(() => rowKeys.filter((k) => !k.isBlack), [rowKeys]);
  const whiteIndexByMidi = useMemo(() => {
    const map = new Map<number, number>();
    whiteKeys.forEach((wk, idx) => map.set(wk.midi, idx));
    return map;
  }, [whiteKeys]);

  const blackKeysPositioned = useMemo(() => {
    const totalWhite = whiteKeys.length;
    if (totalWhite === 0) return [];
    const whiteWidthPct = 100 / totalWhite;
    const blackWidthPct = whiteWidthPct * 0.62;

    return rowKeys
      .filter((k) => k.isBlack)
      .map((bk) => {
        const leftWhiteIdx = whiteIndexByMidi.get(bk.midi - 1);
        if (leftWhiteIdx === undefined) return null;
        const pitch = bk.midi % 12;
        const shift = pitch === 1 || pitch === 6 ? -0.05 : pitch === 3 || pitch === 10 ? 0.05 : 0;
        const leftPct = (leftWhiteIdx + 1 + shift) * whiteWidthPct - blackWidthPct / 2;
        return { keyDef: bk, leftPct, widthPct: blackWidthPct };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [rowKeys, whiteKeys.length, whiteIndexByMidi]);

  const splitLeftPct = useMemo(() => {
    if (!splitEnabled || whiteKeys.length === 0) return null;
    const splitWhiteIdx = whiteKeys.findIndex((wk) => wk.midi >= splitMidi);
    if (splitWhiteIdx <= 0) return null;
    return (splitWhiteIdx / whiteKeys.length) * 100;
  }, [splitEnabled, splitMidi, whiteKeys]);

  // Sync key DOM classes directly from noteStore without re-rendering React
  const syncKeyVisual = useCallback((midi: number) => {
    const entry = keyNodesRef.current.get(midi);
    if (!entry) return;
    const isHeld = noteStore.activeNotes.has(midi);
    const isSustained = noteStore.sustainedNotes.has(midi);
    const isGuided = noteStore.guidedNotes.has(midi);

    const { el, isBlack } = entry;
    if (isBlack) {
      el.classList.toggle('key-black-pressed', isHeld);
      el.classList.toggle('key-black-surface', !isHeld);
    } else {
      el.classList.toggle('key-white-pressed', isHeld);
      el.classList.toggle('key-white-surface', !isHeld);
    }
    el.setAttribute('aria-pressed', isHeld ? 'true' : 'false');

    const bar = sustainBarRefs.current.get(midi);
    if (bar) {
      if (isHeld || isSustained) {
        bar.style.opacity = '1';
        bar.style.background = isHeld
          ? isBlack
            ? '#F5C76B'
            : 'linear-gradient(90deg, rgba(229,169,60,0.3), #E5A93C, rgba(229,169,60,0.3))'
          : 'rgba(229,169,60,0.45)';
      } else {
        bar.style.opacity = '0';
      }
    }

    const guide = guideBoxRefs.current.get(midi);
    if (guide) {
      guide.style.opacity = isGuided && !isHeld ? '1' : '0';
    }
  }, []);

  useEffect(() => {
    const unsubs: Array<() => void> = [];
    for (const k of rowKeys) {
      syncKeyVisual(k.midi);
      unsubs.push(noteStore.subscribeKey(k.midi, () => syncKeyVisual(k.midi)));
    }
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [rowKeys, syncKeyVisual]);

  // Cache container bounding box for zero-reflow pointer glissando
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateRect = () => {
      containerRectRef.current = el.getBoundingClientRect();
    };
    updateRect();
    const obs = new ResizeObserver(updateRect);
    obs.observe(el);
    window.addEventListener('scroll', updateRect, { passive: true });
    return () => {
      obs.disconnect();
      window.removeEventListener('scroll', updateRect);
    };
  }, []);

  // Pure math hit-testing (zero document.elementFromPoint reflows!)
  const hitTestPoint = useCallback(
    (clientX: number, clientY: number): { midi: number; velocity: number } | null => {
      const rect = containerRectRef.current ?? containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0 || whiteKeys.length === 0) return null;

      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || x > rect.width || y < 0 || y > rect.height) return null;

      const xPct = (x / rect.width) * 100;
      const yRel = y / rect.height;

      // Upper 61% region can hit black keys
      if (yRel <= 0.615) {
        for (let i = 0; i < blackKeysPositioned.length; i++) {
          const bk = blackKeysPositioned[i];
          if (xPct >= bk.leftPct && xPct <= bk.leftPct + bk.widthPct) {
            const bkRel = Math.max(0, Math.min(1, yRel / 0.615));
            const vel = Math.round((0.46 + bkRel * 0.52) * 100) / 100;
            return { midi: bk.keyDef.midi, velocity: vel };
          }
        }
      }

      const whiteIdx = Math.min(
        whiteKeys.length - 1,
        Math.max(0, Math.floor((x / rect.width) * whiteKeys.length))
      );
      const wk = whiteKeys[whiteIdx];
      if (!wk) return null;
      const vel = Math.round((0.42 + yRel * 0.56) * 100) / 100;
      return { midi: wk.midi, velocity: vel };
    },
    [whiteKeys, blackKeysPositioned]
  );

  const releasePointer = useCallback(
    (pointerId: number) => {
      const prevMidi = pointerMapRef.current.get(pointerId);
      if (prevMidi !== undefined) {
        pointerMapRef.current.delete(pointerId);
        let stillHeld = false;
        for (const m of pointerMapRef.current.values()) {
          if (m === prevMidi) {
            stillHeld = true;
            break;
          }
        }
        if (!stillHeld) onNoteOff(prevMidi);
      }
    },
    [onNoteOff]
  );

  useEffect(() => {
    const onBlur = () => {
      for (const pid of Array.from(pointerMapRef.current.keys())) {
        releasePointer(pid);
      }
    };
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      onBlur();
    };
  }, [releasePointer]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (containerRef.current) {
      containerRectRef.current = containerRef.current.getBoundingClientRect();
    }
    const hit = hitTestPoint(e.clientX, e.clientY);
    if (!hit) return;

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const prevMidi = pointerMapRef.current.get(e.pointerId);
    if (prevMidi !== undefined && prevMidi !== hit.midi) {
      releasePointer(e.pointerId);
    }
    pointerMapRef.current.set(e.pointerId, hit.midi);
    onNoteOn(hit.midi, hit.velocity);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerMapRef.current.has(e.pointerId)) return;
    const prevMidi = pointerMapRef.current.get(e.pointerId);
    const hit = hitTestPoint(e.clientX, e.clientY);

    if (!hit) {
      if (prevMidi !== undefined) releasePointer(e.pointerId);
      return;
    }

    if (hit.midi !== prevMidi) {
      if (prevMidi !== undefined) {
        let stillHeld = false;
        for (const [pid, m] of pointerMapRef.current.entries()) {
          if (pid !== e.pointerId && m === prevMidi) {
            stillHeld = true;
            break;
          }
        }
        if (!stillHeld) onNoteOff(prevMidi);
      }
      pointerMapRef.current.set(e.pointerId, hit.midi);
      onNoteOn(hit.midi, hit.velocity);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    releasePointer(e.pointerId);
  };

  const getLabel = (k: PianoKeyDef): string => {
    if (labelMode === 'off') return '';
    if (labelMode === 'notes') return k.note;
    if (labelMode === 'solfege') return k.solfege;
    if (labelMode === 'keys') {
      return OFFSET_TO_SHORTCUT[k.midi - baseMidi] ?? '';
    }
    return '';
  };

  const heightClass = compactHeight ? 'h-32 sm:h-40' : 'h-44 sm:h-52 md:h-60 lg:h-64';
  const isDense88 = whiteKeys.length > 36;
  const styleWidth = minWhiteWidthPx ? { minWidth: `${whiteKeys.length * minWhiteWidthPx}px` } : undefined;

  return (
    <div
      ref={containerRef}
      style={styleWidth}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`piano-surface relative flex w-full select-none ${heightClass}`}
      role="group"
      aria-label="88-Key Piano Keyboard"
    >
      {splitLeftPct !== null && (
        <div
          style={{ left: `${splitLeftPct}%` }}
          className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2px] bg-[#E5A93C] shadow-[0_0_8px_rgba(229,169,60,0.8)]"
        />
      )}

      {/* White Keys */}
      {whiteKeys.map((k) => {
        const inScale = scalePitchClasses.size > 0 && scalePitchClasses.has(k.midi % 12);
        const label = getLabel(k);
        const showLabel = label && (!isDense88 || k.pitchClass === 'C');

        return (
          <div
            key={k.midi}
            ref={(el) => {
              if (el) keyNodesRef.current.set(k.midi, { el, isBlack: false });
              else keyNodesRef.current.delete(k.midi);
            }}
            data-piano-midi={k.midi}
            role="button"
            tabIndex={0}
            aria-label={`Piano key ${k.note}`}
            aria-pressed="false"
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                e.preventDefault();
                onNoteOn(k.midi, 0.8);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNoteOff(k.midi);
              }
            }}
            className="key-white-surface relative mx-[0.5px] flex h-full flex-1 flex-col items-center justify-end rounded-b-md border border-black/35 pb-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E5A93C]"
          >
            <span
              ref={(el) => {
                if (el) guideBoxRefs.current.set(k.midi, el);
                else guideBoxRefs.current.delete(k.midi);
              }}
              style={{ opacity: 0 }}
              className="pointer-events-none absolute inset-x-1 bottom-6 top-2 rounded bg-[#4A89E8]/22 ring-2 ring-[#4A89E8]/70 transition-opacity duration-75"
            />

            <span
              ref={(el) => {
                if (el) sustainBarRefs.current.set(k.midi, el);
                else sustainBarRefs.current.delete(k.midi);
              }}
              style={{ opacity: 0 }}
              className="pointer-events-none absolute inset-x-0.5 bottom-1 h-1.5 rounded-full"
            />

            {inScale && (
              <span className="pointer-events-none mb-1 h-1.5 w-1.5 rounded-full bg-amber-700/75" />
            )}

            {showLabel && (
              <span
                className={`pointer-events-none font-mono font-semibold tracking-tight ${
                  isDense88 ? 'text-[8px]' : 'text-[10px] sm:text-[11px]'
                } ${k.pitchClass === 'C' ? 'text-stone-900' : 'text-stone-500'}`}
              >
                {label}
              </span>
            )}
          </div>
        );
      })}

      {/* Black Keys */}
      {blackKeysPositioned.map(({ keyDef: k, leftPct, widthPct }) => {
        const inScale = scalePitchClasses.size > 0 && scalePitchClasses.has(k.midi % 12);
        const label = getLabel(k);

        return (
          <div
            key={k.midi}
            ref={(el) => {
              if (el) keyNodesRef.current.set(k.midi, { el, isBlack: true });
              else keyNodesRef.current.delete(k.midi);
            }}
            data-piano-midi={k.midi}
            role="button"
            tabIndex={0}
            aria-label={`Piano key ${k.note}`}
            aria-pressed="false"
            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                e.preventDefault();
                onNoteOn(k.midi, 0.8);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNoteOff(k.midi);
              }
            }}
            className="key-black-surface absolute top-0 z-20 flex h-[61%] flex-col items-center justify-end rounded-b-[5px] border border-black/80 pb-1.5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E5A93C]"
          >
            <span
              ref={(el) => {
                if (el) guideBoxRefs.current.set(k.midi, el);
                else guideBoxRefs.current.delete(k.midi);
              }}
              style={{ opacity: 0 }}
              className="pointer-events-none absolute inset-0.5 rounded-b bg-[#4A89E8]/35 ring-1 ring-[#7CB3FF]"
            />

            <span
              ref={(el) => {
                if (el) sustainBarRefs.current.set(k.midi, el);
                else sustainBarRefs.current.delete(k.midi);
              }}
              style={{ opacity: 0 }}
              className="pointer-events-none absolute inset-x-0.5 bottom-1 h-1 rounded-full"
            />

            {inScale && (
              <span className="pointer-events-none mb-0.5 h-1.5 w-1.5 rounded-full bg-[#E5A93C]" />
            )}

            {label && !isDense88 && (
              <span className="pointer-events-none font-mono text-[9px] font-medium text-[#A89F91]">
                {label}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
});

const MinimapNavigator: React.FC<{
  visibleKeys: PianoKeyDef[];
  onJumpToMidi: (midi: number) => void;
}> = React.memo(({ visibleKeys, onJumpToMidi }) => {
  const minVisible = visibleKeys[0]?.midi ?? 21;
  const maxVisible = visibleKeys[visibleKeys.length - 1]?.midi ?? 108;
  const white88 = useMemo(() => ALL_88_KEYS.filter((k) => !k.isBlack), []);
  const cellRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const syncCells = useCallback(() => {
    for (const wk of white88) {
      const el = cellRefs.current.get(wk.midi);
      if (!el) continue;
      const inWindow = wk.midi >= minVisible && wk.midi <= maxVisible;
      const isActive = noteStore.activeNotes.has(wk.midi);
      const isGuided = noteStore.guidedNotes.has(wk.midi);
      el.style.backgroundColor = isActive
        ? '#E5A93C'
        : isGuided
        ? '#4A89E8'
        : inWindow
        ? 'rgba(168,162,158,0.45)'
        : 'transparent';
    }
  }, [white88, minVisible, maxVisible]);

  useEffect(() => {
    syncCells();
    return noteStore.subscribeAllNotes(syncCells);
  }, [syncCells]);

  return (
    <div className="flex items-center gap-2 border-b border-stone-300 bg-stone-200/80 px-2 py-1.5 dark:border-white/8 dark:bg-[#14151B]">
      <span className="hidden text-[10px] font-medium text-stone-600 dark:text-[#9A9284] sm:inline whitespace-nowrap">
        88-Key Map
      </span>
      <div
        className="relative flex h-5 flex-1 cursor-pointer overflow-hidden rounded border border-stone-300 bg-stone-100 dark:border-white/10 dark:bg-[#0B0C10]"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          const targetMidi = Math.round(21 + ratio * 87);
          onJumpToMidi(targetMidi);
        }}
        title="Click anywhere on the 88-key map to jump octaves"
      >
        {white88.map((wk) => (
          <div
            key={wk.midi}
            ref={(el) => {
              if (el) cellRefs.current.set(wk.midi, el);
              else cellRefs.current.delete(wk.midi);
            }}
            className="h-full flex-1 border-r border-black/10"
          />
        ))}
      </div>
      <span className="font-mono text-[10px] tabular-nums text-stone-700 dark:text-[#C9C0B1] whitespace-nowrap">
        {visibleKeys[0]?.note}–{visibleKeys[visibleKeys.length - 1]?.note}
      </span>
    </div>
  );
});

export const PianoKeyboard: React.FC<PianoKeyboardProps> = React.memo(({
  visibleKeys,
  scalePitchClasses,
  labelMode,
  layoutMode,
  baseMidi,
  splitEnabled,
  splitMidi,
  keyZoom,
  onJumpToMidi,
  onNoteOn,
  onNoteOff,
}) => {
  if (layoutMode === 'mobile_stacked') {
    const splitC = visibleKeys.findIndex((k, idx) => idx >= 10 && k.pitchClass === 'C');
    const splitAt = splitC > 0 ? splitC : Math.ceil(visibleKeys.length / 2);
    const upper = visibleKeys.slice(splitAt);
    const lower = visibleKeys.slice(0, splitAt);

    return (
      <div className="overflow-hidden rounded-b-2xl border border-t-0 border-stone-300 bg-stone-100 shadow-xl dark:border-white/10 dark:bg-[#0B0C10]">
        <MinimapNavigator visibleKeys={visibleKeys} onJumpToMidi={onJumpToMidi} />
        <div className="space-y-2 p-2">
          <div>
            <div className="mb-1 flex justify-between text-[11px] font-medium text-stone-600 dark:text-[#9A9284]">
              <span>Upper Manual</span>
              <span className="font-mono tabular-nums">
                {upper[0]?.note}–{upper[upper.length - 1]?.note}
              </span>
            </div>
            <div className="overflow-hidden rounded-b-xl border border-black/70 bg-[#1B1510] p-1 pt-0">
              <KeyboardRow
                rowKeys={upper}
                scalePitchClasses={scalePitchClasses}
                labelMode={labelMode}
                baseMidi={baseMidi}
                splitEnabled={splitEnabled}
                splitMidi={splitMidi}
                compactHeight
                onNoteOn={onNoteOn}
                onNoteOff={onNoteOff}
              />
            </div>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[11px] font-medium text-stone-600 dark:text-[#9A9284]">
              <span>Lower Manual</span>
              <span className="font-mono tabular-nums">
                {lower[0]?.note}–{lower[lower.length - 1]?.note}
              </span>
            </div>
            <div className="overflow-hidden rounded-b-xl border border-black/70 bg-[#1B1510] p-1 pt-0">
              <KeyboardRow
                rowKeys={lower}
                scalePitchClasses={scalePitchClasses}
                labelMode={labelMode}
                baseMidi={baseMidi}
                splitEnabled={splitEnabled}
                splitMidi={splitMidi}
                compactHeight
                onNoteOn={onNoteOn}
                onNoteOff={onNoteOff}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const needsHorizontalScroll = layoutMode === 'panorama88' && keyZoom > 1.05;
  const minWhiteWidthPx = needsHorizontalScroll ? Math.round(24 * keyZoom) : undefined;

  return (
    <div className="overflow-hidden rounded-b-2xl border border-t-0 border-stone-300 bg-gradient-to-b from-[#2A1D13] via-[#171310] to-[#0B0C10] shadow-2xl dark:border-white/10">
      <MinimapNavigator visibleKeys={visibleKeys} onJumpToMidi={onJumpToMidi} />
      <div className="h-1.5 w-full bg-gradient-to-r from-[#451416] via-[#7A2126] to-[#451416]" />
      <div className={needsHorizontalScroll ? 'overflow-x-auto p-1.5 pt-0 sm:p-2 sm:pt-0' : 'p-1.5 pt-0 sm:p-2.5 sm:pt-0'}>
        <KeyboardRow
          rowKeys={visibleKeys}
          scalePitchClasses={scalePitchClasses}
          labelMode={labelMode}
          baseMidi={baseMidi}
          splitEnabled={splitEnabled}
          splitMidi={splitMidi}
          minWhiteWidthPx={minWhiteWidthPx}
          onNoteOn={onNoteOn}
          onNoteOff={onNoteOff}
        />
      </div>
    </div>
  );
});
