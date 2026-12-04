import React, { useEffect, useState } from 'react';
import { noteStore } from '../audio/noteStore';
import { ALL_88_KEYS } from '../data/musicTheory';

interface SheetMusicStripProps {
  targetMidis: number[];
}

// Diatonic step index from C0 (0=C, 1=D, 2=E, 3=F, 4=G, 5=A, 6=B)
const DIATONIC_MAP: Record<number, { step: number; sharp: boolean }> = {
  0: { step: 0, sharp: false },
  1: { step: 0, sharp: true },
  2: { step: 1, sharp: false },
  3: { step: 1, sharp: true },
  4: { step: 2, sharp: false },
  5: { step: 3, sharp: false },
  6: { step: 3, sharp: true },
  7: { step: 4, sharp: false },
  8: { step: 4, sharp: true },
  9: { step: 5, sharp: false },
  10: { step: 5, sharp: true },
  11: { step: 6, sharp: false },
};

function midiToStaffY(midi: number): { y: number; sharp: boolean; clef: 'treble' | 'bass' } {
  const oct = Math.floor(midi / 12) - 1;
  const info = DIATONIC_MAP[midi % 12];
  const diatonic = oct * 7 + info.step;

  if (midi >= 60) {
    const y = 44 - (diatonic - 30) * 3.5;
    return { y, sharp: info.sharp, clef: 'treble' };
  }
  const y = 100 - (diatonic - 18) * 3.5;
  return { y, sharp: info.sharp, clef: 'bass' };
}

export const SheetMusicStrip: React.FC<SheetMusicStripProps> = React.memo(({ targetMidis }) => {
  const [activeMidis, setActiveMidis] = useState<number[]>(() =>
    Array.from(noteStore.activeNotes.keys())
  );

  useEffect(() => {
    let rafId = 0;
    const unsub = noteStore.subscribeAllNotes(() => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          setActiveMidis(Array.from(noteStore.activeNotes.keys()));
        });
      }
    });
    return () => {
      unsub();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const notesToRender = [
    ...targetMidis.map((m) => ({ midi: m, kind: 'target' as const })),
    ...activeMidis.map((m) => ({ midi: m, kind: 'active' as const })),
  ];

  const trebleLines = [16, 23, 30, 37, 44];
  const bassLines = [72, 79, 86, 93, 100];

  return (
    <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
      <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-stone-500 dark:text-[#9A9284]">
        <span>Live Grand Staff (Treble & Bass Clef)</span>
        <span className="font-mono">
          {notesToRender
            .slice(0, 6)
            .map((n) => ALL_88_KEYS.find((k) => k.midi === n.midi)?.note)
            .filter(Boolean)
            .join(' · ') || 'Waiting for notes'}
        </span>
      </div>

      <svg
        viewBox="0 0 360 116"
        className="h-28 w-full text-stone-700 dark:text-[#C9C0B1]"
        role="img"
        aria-label="Live musical grand staff notation"
      >
        <line x1="16" y1="16" x2="16" y2="100" stroke="currentColor" strokeWidth="2" opacity="0.5" />

        <text x="22" y="42" fontSize="34" fill="currentColor" opacity="0.78">
          𝄞
        </text>
        {trebleLines.map((y) => (
          <line key={`t-${y}`} x1="16" y1={y} x2="348" y2={y} stroke="currentColor" strokeWidth="1" opacity="0.32" />
        ))}

        <text x="22" y="96" fontSize="28" fill="currentColor" opacity="0.78">
          𝄢
        </text>
        {bassLines.map((y) => (
          <line key={`b-${y}`} x1="16" y1={y} x2="348" y2={y} stroke="currentColor" strokeWidth="1" opacity="0.32" />
        ))}

        {notesToRender.slice(0, 10).map((item, idx) => {
          const { y, sharp } = midiToStaffY(item.midi);
          const x = 92 + idx * 24;
          const color = item.kind === 'active' ? '#E5A93C' : '#4A89E8';
          const needsMiddleCLedger = item.midi === 60 || item.midi === 61;

          return (
            <g key={`${item.kind}-${item.midi}-${idx}`}>
              {needsMiddleCLedger && (
                <line x1={x - 10} y1={51} x2={x + 10} y2={51} stroke={color} strokeWidth="1.4" />
              )}
              {sharp && (
                <text x={x - 13} y={y + 4} fontSize="13" fill={color} fontWeight="bold">
                  ♯
                </text>
              )}
              <ellipse
                cx={x}
                cy={y}
                rx="6.2"
                ry="4.4"
                transform={`rotate(-18 ${x} ${y})`}
                fill={color}
              />
              <line
                x1={x + 5.5}
                y1={y}
                x2={x + 5.5}
                y2={y - 22}
                stroke={color}
                strokeWidth="1.5"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
});
