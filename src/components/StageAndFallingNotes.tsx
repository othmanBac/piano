import React, { useEffect, useMemo, useRef, useState } from 'react';
import { noteStore } from '../audio/noteStore';
import { pianoEngine } from '../audio/pianoEngine';
import { ALL_88_KEYS, detectChord } from '../data/musicTheory';
import { HandPart, InstrumentVoice, PedalState, PianoKeyDef, SongItem } from '../types/piano';

interface StageAndFallingNotesProps {
  visibleKeys: PianoKeyDef[];
  voice: InstrumentVoice;
  pedals: PedalState;
  activeSong: SongItem | null;
  isSongPlaying: boolean;
  fallingNotesEnabled: boolean;
  practiceHand: HandPart;
  theme: 'dark' | 'light';
  midiConnectedCount: number;
  sampleStatus: 'loading' | 'loaded' | 'synth';
}

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

const VOICE_RGB: Record<InstrumentVoice, string> = {
  grand: '229, 169, 60',
  concert_grand: '245, 199, 107',
  upright: '214, 152, 92',
  electric: '108, 178, 240',
  rhodes: '132, 198, 232',
  wurlitzer: '234, 152, 98',
  synth: '224, 128, 176',
  organ: '216, 122, 92',
  harpsichord: '234, 196, 98',
  strings: '188, 148, 230',
  violin: '216, 144, 188',
  cello: '196, 112, 92',
  brass: '240, 176, 86',
  guitar: '214, 168, 108',
  bass: '112, 184, 156',
  flute: '134, 212, 212',
  drums: '236, 116, 96',
  ambient: '154, 168, 242',
};

const StageChordReadout: React.FC<{
  activeSong: SongItem | null;
  pedals: PedalState;
  midiConnectedCount: number;
  sampleStatus: 'loading' | 'loaded' | 'synth';
}> = React.memo(({ activeSong, pedals, midiConnectedCount, sampleStatus }) => {
  const [, setTick] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const unsub = noteStore.subscribeAllNotes(() => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          setTick((t) => (t + 1) & 1023);
        });
      }
    });
    return () => {
      unsub();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const soundingMidis = Array.from(
    new Set([...noteStore.activeNotes.keys(), ...noteStore.sustainedNotes.values()])
  );
  const chordName = detectChord(soundingMidis);
  const highestMidi = soundingMidis.length > 0 ? Math.max(...soundingMidis) : null;
  const highestKey = highestMidi !== null ? ALL_88_KEYS.find((k) => k.midi === highestMidi) : null;
  const noteList = soundingMidis
    .sort((a, b) => a - b)
    .slice(0, 6)
    .map((m) => ALL_88_KEYS.find((k) => k.midi === m)?.note)
    .filter(Boolean);

  const pedalStatus = [
    pedals.damper >= 0.7 ? 'Damper' : pedals.damper >= 0.25 ? 'Half-Pedal' : null,
    pedals.soft ? 'Una Corda' : null,
    pedals.sostenuto ? 'Sostenuto' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-stone-600 dark:text-[#B6AEA0]">
          {activeSong ? `${activeSong.title} · ${activeSong.composer}` : '88-Key Concert Workstation'}
          {pedalStatus ? ` · ${pedalStatus}` : ''}
          {midiConnectedCount > 0 ? ` · ${midiConnectedCount} MIDI` : ''}
        </p>
        <h2
          className="mt-0.5 truncate font-serif text-xl font-semibold tracking-tight text-stone-900 dark:text-[#F6F1E8] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {chordName || (activeSong ? 'Follow the falling notes' : 'Play any key or chord')}
        </h2>
      </div>

      <div className="shrink-0 text-right font-mono text-xs tabular-nums">
        {highestKey ? (
          <>
            <div className="font-semibold text-amber-700 dark:text-[#F5C76B]">
              {highestKey.frequency.toFixed(1)} Hz
            </div>
            <div className="mt-0.5 text-[11px] text-stone-600 dark:text-[#A89F91]">
              {noteList.join(' · ')}
            </div>
          </>
        ) : (
          <div className="text-[11px] text-stone-500 dark:text-[#8E867A]">
            {sampleStatus === 'loaded' ? 'Salamander Acoustic Samples' : 'Low-Latency Studio Engine'}
          </div>
        )}
      </div>
    </div>
  );
});

const SongClockBadge: React.FC<{ durationSec: number }> = React.memo(({ durationSec }) => {
  const [time, setTime] = useState(() => noteStore.getSongTime());

  useEffect(() => {
    let lastUpdate = 0;
    return noteStore.subscribeSongTime((t) => {
      const now = performance.now();
      if (t === 0 || now - lastUpdate >= 100) {
        lastUpdate = now;
        setTime(t);
      }
    });
  }, []);

  return (
    <span className="font-mono tabular-nums text-stone-600 dark:text-[#A89F91]">
      {time.toFixed(1)}s / {durationSec.toFixed(1)}s
    </span>
  );
});

export const StageAndFallingNotes: React.FC<StageAndFallingNotesProps> = React.memo(({
  visibleKeys,
  voice,
  pedals,
  activeSong,
  isSongPlaying,
  fallingNotesEnabled,
  practiceHand,
  theme,
  midiConnectedCount,
  sampleStatus,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<EmberParticle[]>([]);
  const prevActiveRef = useRef<Set<number>>(new Set());
  const wakeLoopRef = useRef<() => void>(() => {});

  const keyLayoutByMidi = useMemo(() => {
    const map = new Map<number, { xNorm: number; wNorm: number; isBlack: boolean }>();
    const whiteKeys = visibleKeys.filter((k) => !k.isBlack);
    const totalWhite = whiteKeys.length;
    if (totalWhite === 0) return map;

    const whiteW = 1 / totalWhite;
    const whiteIndex = new Map<number, number>();
    whiteKeys.forEach((wk, i) => {
      whiteIndex.set(wk.midi, i);
      map.set(wk.midi, { xNorm: (i + 0.5) * whiteW, wNorm: whiteW * 0.88, isBlack: false });
    });

    visibleKeys
      .filter((k) => k.isBlack)
      .forEach((bk) => {
        const leftIdx = whiteIndex.get(bk.midi - 1);
        if (leftIdx !== undefined) {
          const pitch = bk.midi % 12;
          const shift = pitch === 1 || pitch === 6 ? -0.05 : pitch === 3 || pitch === 10 ? 0.05 : 0;
          map.set(bk.midi, {
            xNorm: (leftIdx + 1 + shift) * whiteW,
            wNorm: whiteW * 0.56,
            isBlack: true,
          });
        }
      });

    return map;
  }, [visibleKeys]);

  const primaryRgb = VOICE_RGB[voice] ?? '229, 169, 60';

  // Store live props in refs so the canvas rAF + ResizeObserver NEVER tear down on keypresses!
  const stateRef = useRef({
    visibleKeys,
    keyLayoutByMidi,
    activeSong,
    isSongPlaying,
    fallingNotesEnabled,
    practiceHand,
    primaryRgb,
    theme,
  });
  stateRef.current = {
    visibleKeys,
    keyLayoutByMidi,
    activeSong,
    isSongPlaying,
    fallingNotesEnabled,
    practiceHand,
    primaryRgb,
    theme,
  };

  // Wake canvas whenever props change
  useEffect(() => {
    wakeLoopRef.current();
  }, [visibleKeys, activeSong, isSongPlaying, fallingNotesEnabled, practiceHand, primaryRgb, theme]);

  // Spawn rising ember particles & wake canvas from noteStore without React re-renders
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    return noteStore.subscribeAllNotes(() => {
      wakeLoopRef.current();
      if (reduced) return;

      const layout = stateRef.current.keyLayoutByMidi;
      const cur = new Set<number>(noteStore.activeNotes.keys());
      for (const [midi, vel] of noteStore.activeNotes.entries()) {
        if (!prevActiveRef.current.has(midi)) {
          const pos = layout.get(midi);
          if (pos) {
            const count = Math.min(6, Math.round(3 + vel * 4));
            if (particlesRef.current.length < 90) {
              for (let i = 0; i < count; i++) {
                particlesRef.current.push({
                  x: pos.xNorm,
                  y: 0.96,
                  vx: (Math.random() - 0.5) * 0.0012,
                  vy: -(0.003 + Math.random() * 0.0045),
                  life: 0,
                  maxLife: 36 + Math.random() * 28,
                  size: 1.2 + Math.random() * 2,
                });
              }
            }
          }
        }
      }
      prevActiveRef.current = cur;
    });
  }, []);

  // Single persistent Canvas loop with smart idle sleep
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let running = false;
    let idleFrames = 0;
    let cachedW = 0;
    let cachedH = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      cachedW = rect.width;
      cachedH = rect.height;
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      wake();
    };

    const draw = (now: number) => {
      const w = cachedW;
      const h = cachedH;
      const s = stateRef.current;
      let hasAudioEnergy = false;

      if (w > 0 && h > 0) {
        ctx.clearRect(0, 0, w, h);

        // 1. Key-aligned guide strings
        ctx.lineWidth = 1;
        for (const wk of s.visibleKeys) {
          if (wk.isBlack) continue;
          const pos = s.keyLayoutByMidi.get(wk.midi);
          if (!pos) continue;
          const x = pos.xNorm * w;
          const isC = wk.pitchClass === 'C';
          ctx.strokeStyle =
            s.theme === 'dark'
              ? isC
                ? 'rgba(229, 169, 60, 0.14)'
                : 'rgba(255, 255, 255, 0.035)'
              : isC
              ? 'rgba(180, 118, 22, 0.18)'
              : 'rgba(20, 22, 28, 0.05)';
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }

        // 2. Real-time FFT Spectrum Analyzer bars + Waveform horizon
        const { wave, fft } = pianoEngine.getVisualizers();
        if (fft && fft.length > 0) {
          const bins = Math.min(40, fft.length);
          const barW = w / bins;
          for (let i = 0; i < bins; i++) {
            const norm = Math.max(0, Math.min(1, (fft[i] + 95) / 80));
            if (norm <= 0.025) continue;
            hasAudioEnergy = true;
            const barH = norm * h * 0.48;
            ctx.fillStyle = `rgba(${s.primaryRgb}, ${s.theme === 'dark' ? 0.14 + norm * 0.18 : 0.1 + norm * 0.18})`;
            ctx.fillRect(i * barW + 1, h - barH, Math.max(2, barW - 2), barH);
          }
        }

        if (wave && wave.length > 0) {
          ctx.beginPath();
          const midY = h * 0.68;
          const amp = h * 0.28;
          for (let i = 0; i < wave.length; i++) {
            const v = wave[i];
            if (Math.abs(v) > 0.004) hasAudioEnergy = true;
            const x = (i / (wave.length - 1)) * w;
            const y = midY + v * amp;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = `rgba(${s.primaryRgb}, ${s.theme === 'dark' ? 0.46 : 0.62})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // 3. Falling Notes Waterfall
        if (s.activeSong && s.fallingNotesEnabled) {
          const songTime = noteStore.getSongTime();
          const lookAheadSec = 2.6;
          const pxPerSec = h / lookAheadSec;

          for (const ev of s.activeSong.events) {
            if (s.practiceHand !== 'both' && ev.hand !== s.practiceHand) continue;
            const timeUntilHit = ev.time - songTime;
            const noteEndUntilHit = ev.time + ev.duration - songTime;
            if (noteEndUntilHit < -0.15 || timeUntilHit > lookAheadSec) continue;

            const pos = s.keyLayoutByMidi.get(ev.midi);
            if (!pos) continue;

            const noteW = Math.max(6, pos.wNorm * w);
            const noteX = pos.xNorm * w - noteW / 2;
            const bottomY = h - timeUntilHit * pxPerSec;
            const barH = Math.max(10, ev.duration * pxPerSec);
            const topY = bottomY - barH;

            const isRight = ev.hand === 'right';
            const fill = isRight
              ? pos.isBlack
                ? '#F5C76B'
                : '#E5A93C'
              : pos.isBlack
              ? '#7CB3FF'
              : '#4A89E8';

            const isHitting = timeUntilHit <= 0.06 && noteEndUntilHit >= 0;

            ctx.fillStyle = fill;
            ctx.globalAlpha = isHitting ? 1 : 0.88;
            ctx.beginPath();
            ctx.roundRect(noteX, topY, noteW, barH, Math.min(5, noteW / 2));
            ctx.fill();

            if (isHitting) {
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          }
        }

        // 4. Active Spotlight Beams & Vibrating Strings
        const glowing = new Set<number>([
          ...noteStore.activeNotes.keys(),
          ...noteStore.sustainedNotes.values(),
          ...noteStore.guidedNotes.values(),
        ]);

        for (const midi of glowing) {
          const pos = s.keyLayoutByMidi.get(midi);
          if (!pos) continue;
          const x = pos.xNorm * w;
          const isHeld = noteStore.activeNotes.has(midi);
          const isGuided = noteStore.guidedNotes.has(midi) && !isHeld;
          const alpha = isHeld ? 0.88 : isGuided ? 0.45 : 0.35;
          const beamW = Math.max(18, pos.wNorm * w * 1.4);

          const grad = ctx.createLinearGradient(x, h, x, 0);
          const beamRgb = isGuided ? '91, 155, 248' : s.primaryRgb;
          grad.addColorStop(0, `rgba(${beamRgb}, ${0.38 * alpha})`);
          grad.addColorStop(0.6, `rgba(${beamRgb}, ${0.1 * alpha})`);
          grad.addColorStop(1, `rgba(${beamRgb}, 0)`);

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(x - beamW * 0.4, h);
          ctx.lineTo(x + beamW * 0.4, h);
          ctx.lineTo(x + beamW * 1.1, 0);
          ctx.lineTo(x - beamW * 1.1, 0);
          ctx.closePath();
          ctx.fill();

          if (isHeld) {
            ctx.strokeStyle =
              s.theme === 'dark' ? 'rgba(255, 245, 224, 0.85)' : 'rgba(180, 114, 16, 0.85)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            const amp = reduced ? 0 : 2.8;
            for (let step = 0; step <= 10; step++) {
              const sy = (step / 10) * h;
              const env = Math.sin((step / 10) * Math.PI);
              const dx = Math.sin(now * 0.05 + step) * amp * env;
              if (step === 0) ctx.moveTo(x + dx, sy);
              else ctx.lineTo(x + dx, sy);
            }
            ctx.stroke();
          }
        }

        // 5. Rising Resonance Embers
        if (!reduced && particlesRef.current.length > 0) {
          const nextP: EmberParticle[] = [];
          for (const p of particlesRef.current) {
            p.life += 1;
            if (p.life >= p.maxLife) continue;
            p.x += p.vx;
            p.y += p.vy;
            const fade = 1 - p.life / p.maxLife;
            ctx.fillStyle = `rgba(${s.primaryRgb}, ${fade * 0.72})`;
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, p.size * (0.6 + fade * 0.4), 0, Math.PI * 2);
            ctx.fill();
            nextP.push(p);
          }
          particlesRef.current = nextP;
        }
      }

      const activeWork =
        noteStore.activeNotes.size > 0 ||
        noteStore.sustainedNotes.size > 0 ||
        noteStore.guidedNotes.size > 0 ||
        particlesRef.current.length > 0 ||
        s.isSongPlaying ||
        hasAudioEnergy;

      if (activeWork) {
        idleFrames = 0;
        rafId = requestAnimationFrame(draw);
      } else if (idleFrames < 18) {
        idleFrames += 1;
        rafId = requestAnimationFrame(draw);
      } else {
        running = false;
      }
    };

    const wake = () => {
      idleFrames = 0;
      if (!running) {
        running = true;
        rafId = requestAnimationFrame(draw);
      }
    };

    wakeLoopRef.current = wake;
    resize();
    const obs = new ResizeObserver(resize);
    obs.observe(canvas);

    const unsubSong = noteStore.subscribeSongTime(() => wake());

    return () => {
      cancelAnimationFrame(rafId);
      obs.disconnect();
      unsubSong();
      running = false;
    };
  }, []);

  return (
    <div className="relative w-full overflow-hidden rounded-t-2xl border border-b-0 border-stone-300 bg-gradient-to-b from-stone-100 via-stone-50 to-stone-200/80 dark:border-white/10 dark:from-[#0C0D12] dark:via-[#101219] dark:to-[#16130F]">
      <canvas
        ref={canvasRef}
        className={`block w-full ${
          activeSong && fallingNotesEnabled ? 'h-40 sm:h-52 lg:h-60' : 'h-24 sm:h-32 lg:h-36'
        }`}
        aria-hidden="true"
      />

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-4 py-2.5 sm:px-6 sm:py-3.5">
        <StageChordReadout
          activeSong={activeSong}
          pedals={pedals}
          midiConnectedCount={midiConnectedCount}
          sampleStatus={sampleStatus}
        />

        {activeSong && fallingNotesEnabled && (
          <div className="flex items-center justify-between text-[11px] font-medium">
            <div className="flex items-center gap-3 text-stone-700 dark:text-[#C9C0B1]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-[#4A89E8]" />
                Left Hand
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-[#E5A93C]" />
                Right Hand
              </span>
            </div>
            <SongClockBadge durationSec={activeSong.durationSec} />
          </div>
        )}
      </div>

      <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#D99422]/65 to-transparent" />
    </div>
  );
});
