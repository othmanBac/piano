import React, { useState } from 'react';
import { Loader2, Music, Play, Sparkles, Wand2 } from 'lucide-react';
import { ALL_88_KEYS, NOTE_NAMES } from '../data/musicTheory';
import { AiCompositionResult, InstrumentVoice } from '../types/piano';

interface MusicAiPanelProps {
  recentPlayedNotes: number[];
  bpm: number;
  onAuditionAiResult: (result: AiCompositionResult) => void;
  onSendAiToDaw: (result: AiCompositionResult) => void;
  onLoadAiAsSong: (result: AiCompositionResult) => void;
}

const AI_MODES = [
  { id: 'melody', label: 'AI Melody Generator', desc: 'Compose an expressive right-hand lead melody' },
  { id: 'progression', label: 'AI Chord Progression', desc: 'Generate rich harmonic voicings and progressions' },
  { id: 'accompaniment', label: 'AI Accompaniment', desc: 'Create bass & arpeggiated piano backing' },
  { id: 'harmonize', label: 'Smart Harmonizer', desc: 'Harmonize your recently played piano notes' },
  { id: 'rhythm', label: 'AI Drum Rhythm', desc: 'Generate a studio percussion groove pattern' },
  { id: 'arrange_midi', label: 'MIDI-to-Piano Arranger', desc: 'Transform a raw melody into a two-hand piano score' },
  { id: 'suggest', label: 'Composition Assistant', desc: 'Suggest next chords & melody ideas from what you played' },
] as const;

export const MusicAiPanel: React.FC<MusicAiPanelProps> = React.memo(({
  recentPlayedNotes,
  bpm,
  onAuditionAiResult,
  onSendAiToDaw,
  onLoadAiAsSong,
}) => {
  const [mode, setMode] = useState<(typeof AI_MODES)[number]['id']>('melody');
  const [keyName, setKeyName] = useState('C');
  const [scaleName, setScaleName] = useState('Natural Minor');
  const [styleName, setStyleName] = useState('Cinematic Piano');
  const [bars, setBars] = useState(4);
  const [customPrompt, setCustomPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AiCompositionResult | null>(null);

  const recentLabels = recentPlayedNotes
    .slice(-8)
    .map((m) => ALL_88_KEYS.find((k) => k.midi === m)?.note ?? String(m));

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const resp = await fetch('/api/ai/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          key: keyName,
          scale: scaleName,
          style: styleName,
          tempo: bpm,
          bars,
          playedNotes: recentPlayedNotes.slice(-16),
          prompt: customPrompt,
        }),
      });

      const data = (await resp.json()) as AiCompositionResult & { error?: string };
      if (!resp.ok || data.error) {
        setErrorMsg(data.error || `Request failed (${resp.status})`);
        return;
      }

      setResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error reaching Music AI service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 6 cols: AI Composer Controls */}
      <form
        onSubmit={handleGenerate}
        className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] lg:col-span-6"
      >
        <div>
          <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
            Gemini Music AI Studio
          </h3>
          <p className="text-xs text-stone-500 dark:text-[#9A9284]">
            Real server-side composition, harmonization, accompaniment, and arrangement
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {AI_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`min-h-[42px] rounded-lg border p-2 text-left text-xs font-medium transition-colors ${
                mode === m.id
                  ? 'border-amber-600 bg-amber-50 text-amber-950 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F5C76B]'
                  : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-white/8 dark:bg-[#0B0C10] dark:text-[#C9C0B1]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] text-stone-500 dark:text-[#9A9284]">Key</label>
            <select
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-stone-300 bg-stone-50 px-2 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              {NOTE_NAMES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-stone-500 dark:text-[#9A9284]">Scale</label>
            <select
              value={scaleName}
              onChange={(e) => setScaleName(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-stone-300 bg-stone-50 px-2 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              <option value="Major">Major</option>
              <option value="Natural Minor">Natural Minor</option>
              <option value="Harmonic Minor">Harmonic Minor</option>
              <option value="Dorian">Dorian</option>
              <option value="Blues">Blues</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-stone-500 dark:text-[#9A9284]">Style</label>
            <select
              value={styleName}
              onChange={(e) => setStyleName(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-stone-300 bg-stone-50 px-2 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              <option value="Cinematic Piano">Cinematic Piano</option>
              <option value="Classical Nocturne">Classical Nocturne</option>
              <option value="Neo-Soul Jazz">Neo-Soul Jazz</option>
              <option value="Lo-Fi Ambient">Lo-Fi Ambient</option>
              <option value="Pop Ballad">Pop Ballad</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-stone-500 dark:text-[#9A9284]">Bars</label>
            <select
              value={bars}
              onChange={(e) => setBars(Number(e.target.value))}
              className="min-h-[38px] w-full rounded-lg border border-stone-300 bg-stone-50 px-2 font-mono text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            >
              <option value={2}>2 Bars</option>
              <option value={4}>4 Bars</option>
              <option value={8}>8 Bars</option>
            </select>
          </div>
        </div>

        {/* Context from user's live played keys */}
        <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs dark:border-white/8 dark:bg-[#0B0C10]">
          <span className="text-stone-500 dark:text-[#9A9284]">Recently Played Context: </span>
          <span className="font-mono text-stone-800 dark:text-[#F5C76B]">
            {recentLabels.length > 0 ? recentLabels.join(' · ') : 'Play keys on the piano to feed live harmonic context'}
          </span>
        </div>

        <textarea
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          rows={2}
          placeholder="Optional musical direction (e.g. 'expressive rising arpeggio in left hand with lyrical melody')…"
          className="w-full rounded-lg border border-stone-300 bg-stone-50 p-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
        />

        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-60 dark:bg-[#E5A93C] dark:text-[#090A0D]"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Composing with Gemini AI…</span>
            </>
          ) : (
            <>
              <Wand2 className="h-4 w-4" />
              <span>Generate Music</span>
            </>
          )}
        </button>
      </form>

      {/* Right 6 cols: AI Output, Chords, Suggestions & DAW Integration */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] lg:col-span-6">
        <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
          Generated Composition & Suggestions
        </h3>

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-red-400/50 bg-red-50 p-3 text-xs text-red-900 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {!result && !errorMsg && (
          <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 p-8 text-center dark:border-white/12">
            <Sparkles className="mb-2 h-6 w-6 text-amber-600 dark:text-[#E5A93C]" />
            <p className="text-sm font-medium text-stone-800 dark:text-[#E6DFD3]">
              Ready to compose
            </p>
            <p className="mt-1 max-w-sm text-xs text-stone-500 dark:text-[#9A9284]">
              Choose a mode on the left and click Generate Music to create playable melodies, chord progressions, or full two-hand arrangements.
            </p>
          </div>
        )}

        {result && (
          <div className="mt-3 space-y-4">
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-3.5 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F5C76B]" style={{ fontFamily: 'var(--font-display)' }}>
                    {result.title}
                  </h4>
                  <p className="mt-1 text-xs text-stone-600 dark:text-[#C9C0B1]">
                    {result.explanation}
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums text-stone-500 dark:text-[#9A9284] whitespace-nowrap">
                  {result.events.length} notes
                </span>
              </div>

              {result.chords.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {result.chords.map((c, idx) => (
                    <span
                      key={`${c}-${idx}`}
                      className="rounded bg-stone-200 px-2 py-0.5 font-mono text-xs font-semibold text-stone-900 dark:bg-white/10 dark:text-[#F4EFE6]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {result.nextSuggestions.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-medium text-stone-500 dark:text-[#9A9284]">
                  Musical Suggestions
                </div>
                <ul className="space-y-1 text-xs text-stone-700 dark:text-[#C9C0B1]">
                  {result.nextSuggestions.map((s, idx) => (
                    <li key={idx} className="rounded border border-stone-200 bg-stone-50 px-2.5 py-1.5 dark:border-white/8 dark:bg-[#0B0C10]">
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onAuditionAiResult(result)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Audition on Piano
              </button>

              <button
                type="button"
                onClick={() => onSendAiToDaw(result)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-4 text-xs font-medium text-stone-900 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              >
                <Music className="h-3.5 w-3.5" />
                Send to DAW Track
              </button>

              <button
                type="button"
                onClick={() => onLoadAiAsSong(result)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-4 text-xs font-medium text-stone-900 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              >
                Practice in Falling Notes
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
