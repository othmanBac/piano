import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pause, Play, Repeat, Search, Square, Star, Upload } from 'lucide-react';
import { noteStore } from '../audio/noteStore';
import { ALL_88_KEYS } from '../data/musicTheory';
import { DifficultyLevel, HandPart, SongItem } from '../types/piano';

interface SongLibraryPanelProps {
  songs: SongItem[];
  favoriteIds: string[];
  onToggleFavorite: (songId: string) => void;
  activeSong: SongItem | null;
  isPlaying: boolean;
  playbackSpeed: number;
  onSpeedChange: (speed: number) => void;
  loopEnabled: boolean;
  loopStartPct: number;
  loopEndPct: number;
  onLoopToggle: (enabled: boolean) => void;
  onLoopRangeChange: (startPct: number, endPct: number) => void;
  fallingNotesEnabled: boolean;
  onFallingNotesToggle: (enabled: boolean) => void;
  practiceHand: HandPart;
  onPracticeHandChange: (hand: HandPart) => void;
  onSelectSong: (song: SongItem, autoPlay: boolean) => void;
  onTogglePlayPause: () => void;
  onStopSong: () => void;
  onSeekSong: (timeSec: number) => void;
  onImportMidiFile: (file: File) => void;
  onExportSongMidi: (song: SongItem) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25];

export const SongLibraryPanel: React.FC<SongLibraryPanelProps> = React.memo(({
  songs,
  favoriteIds,
  onToggleFavorite,
  activeSong,
  isPlaying,
  playbackSpeed,
  onSpeedChange,
  loopEnabled,
  loopStartPct,
  loopEndPct,
  onLoopToggle,
  onLoopRangeChange,
  fallingNotesEnabled,
  onFallingNotesToggle,
  practiceHand,
  onPracticeHandChange,
  onSelectSong,
  onTogglePlayPause,
  onStopSong,
  onSeekSong,
  onImportMidiFile,
  onExportSongMidi,
}) => {
  const [query, setQuery] = useState('');
  const [diffFilter, setDiffFilter] = useState<'All' | DifficultyLevel | 'Favorites'>('All');
  const [songTime, setSongTime] = useState(() => noteStore.getSongTime());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let last = 0;
    return noteStore.subscribeSongTime((t) => {
      const now = performance.now();
      if (t === 0 || now - last >= 110) {
        last = now;
        setSongTime(t);
      }
    });
  }, []);

  const filteredSongs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return songs.filter((s) => {
      if (diffFilter === 'Favorites' && !favoriteIds.includes(s.id)) return false;
      if (diffFilter !== 'All' && diffFilter !== 'Favorites' && s.difficulty !== diffFilter) {
        return false;
      }
      if (!q) return true;
      return s.title.toLowerCase().includes(q) || s.composer.toLowerCase().includes(q);
    });
  }, [songs, query, diffFilter, favoriteIds]);

  const upcomingNotesStrip = useMemo(() => {
    if (!activeSong) return [];
    return activeSong.events
      .filter((ev) => ev.time + ev.duration >= songTime - 0.05 && ev.time <= songTime + 4.5)
      .slice(0, 12)
      .map((ev) => {
        const k = ALL_88_KEYS.find((key) => key.midi === ev.midi);
        return {
          note: k?.note ?? String(ev.midi),
          hand: ev.hand,
          isNow: ev.time <= songTime + 0.08 && ev.time + ev.duration >= songTime,
        };
      });
  }, [activeSong, songTime]);

  const progressPct =
    activeSong && activeSong.durationSec > 0
      ? Math.min(100, (songTime / activeSong.durationSec) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 7 cols: Song Search, Filters, MIDI Upload & List */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] lg:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
              Song Library & MIDI Player
            </h3>
            <p className="text-xs text-stone-500 dark:text-[#9A9284]">
              Auto-play, slow down, loop sections, or import your own .mid files
            </p>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mid,.midi"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportMidiFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3.5 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6] dark:hover:bg-white/[0.06]"
            >
              <Upload className="h-3.5 w-3.5" />
              Import MIDI
            </button>
          </div>
        </div>

        {/* Search & Difficulty Filters */}
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search songs or composers…"
              className="min-h-[40px] w-full rounded-lg border border-stone-300 bg-stone-50 pl-9 pr-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
            />
          </div>

          <div className="flex flex-wrap gap-1 rounded-lg bg-stone-100 p-1 dark:bg-[#0B0C10]">
            {(['All', 'Beginner', 'Intermediate', 'Advanced', 'Favorites'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDiffFilter(d)}
                className={`min-h-[32px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  diffFilter === d
                    ? 'bg-white text-stone-900 shadow-sm dark:bg-[#E5A93C] dark:text-[#090A0D]'
                    : 'text-stone-600 hover:text-stone-900 dark:text-[#A89F91]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        {/* Songs Table / List */}
        <div className="max-h-80 divide-y divide-stone-200 overflow-y-auto rounded-lg border border-stone-200 bg-stone-50 dark:divide-white/8 dark:border-white/10 dark:bg-[#0B0C10]">
          {filteredSongs.length === 0 ? (
            <div className="p-6 text-center text-xs text-stone-500 dark:text-[#8E867A]">
              No matching songs found. Try another search or import a MIDI file.
            </div>
          ) : (
            filteredSongs.map((song) => {
              const isSelected = activeSong?.id === song.id;
              const isFav = favoriteIds.includes(song.id);
              return (
                <div
                  key={song.id}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                    isSelected ? 'bg-amber-50 dark:bg-[#E5A93C]/12' : 'hover:bg-stone-100 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSong(song, true)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-sm font-semibold text-stone-900 dark:text-[#F4EFE6]">
                      {song.title}
                    </div>
                    <div className="truncate text-xs text-stone-500 dark:text-[#9A9284]">
                      {song.composer} · {song.difficulty} · {song.bpm} BPM
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(song.id)}
                      aria-label="Favorite song"
                      className="flex h-9 w-9 items-center justify-center rounded-md text-stone-400 hover:bg-stone-200 dark:hover:bg-white/10"
                    >
                      <Star className={`h-4 w-4 ${isFav ? 'fill-amber-500 text-amber-500' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onExportSongMidi(song)}
                      aria-label={`Download ${song.title} as MIDI`}
                      className="flex h-9 w-9 items-center justify-center rounded-md text-stone-500 hover:bg-stone-200 dark:text-[#A89F91] dark:hover:bg-white/10"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isSelected) onTogglePlayPause();
                        else onSelectSong(song, true);
                      }}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                        isSelected && isPlaying
                          ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                          : 'bg-stone-200 text-stone-900 hover:bg-stone-300 dark:bg-white/10 dark:text-[#F4EFE6]'
                      }`}
                    >
                      {isSelected && isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Play</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right 5 cols: Active Song Practice Deck, Speed, Loop, Hand Isolation & Notes Display */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] lg:col-span-5">
        <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
          Practice & Playback Controls
        </h3>
        <p className="mb-4 text-xs text-stone-500 dark:text-[#9A9284]">
          {activeSong ? `${activeSong.title} · ${activeSong.composer}` : 'Select any song to activate falling notes and looping'}
        </p>

        {/* Transport & Progress */}
        <div className="mb-4 rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!activeSong}
                onClick={onTogglePlayPause}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white disabled:opacity-40 dark:bg-[#E5A93C] dark:text-[#090A0D]"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                disabled={!activeSong}
                onClick={onStopSong}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-700 disabled:opacity-40 dark:border-white/10 dark:text-[#E6DFD3]"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </button>
            </div>
            <span className="font-mono text-xs tabular-nums text-stone-600 dark:text-[#A89F91]">
              {songTime.toFixed(1)}s / {(activeSong?.durationSec ?? 0).toFixed(1)}s
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={activeSong?.durationSec ?? 10}
            step={0.1}
            disabled={!activeSong}
            value={songTime}
            onChange={(e) => onSeekSong(Number(e.target.value))}
            aria-label="Song playback position"
            className="concert-slider w-full"
          />

          <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-stone-500">
            <span>{Math.round(progressPct)}%</span>
            {loopEnabled && <span>Looping {loopStartPct}% – {loopEndPct}%</span>}
          </div>
        </div>

        {/* Speed & Hand Practice */}
        <div className="space-y-3">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-[#A89F91]">
              Playback Speed (Slow-Down Practice)
            </span>
            <div className="grid grid-cols-5 gap-1 rounded-lg bg-stone-100 p-1 dark:bg-[#0B0C10]">
              {SPEED_OPTIONS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onSpeedChange(sp)}
                  className={`min-h-[34px] rounded-md font-mono text-xs tabular-nums transition-colors ${
                    playbackSpeed === sp
                      ? 'bg-white font-semibold text-stone-900 shadow-sm dark:bg-[#E5A93C] dark:text-[#090A0D]'
                      : 'text-stone-600 dark:text-[#A89F91]'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-[#A89F91]">
                Practice Hand
              </span>
              <select
                value={practiceHand}
                onChange={(e) => onPracticeHandChange(e.target.value as HandPart)}
                className="min-h-[38px] w-full rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              >
                <option value="both">Both Hands</option>
                <option value="right">Right Hand Only</option>
                <option value="left">Left Hand Only</option>
              </select>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-[#A89F91]">
                Visual Guidance
              </span>
              <button
                type="button"
                onClick={() => onFallingNotesToggle(!fallingNotesEnabled)}
                className={`min-h-[38px] w-full rounded-lg border px-3 text-xs font-medium transition-colors ${
                  fallingNotesEnabled
                    ? 'border-amber-600 bg-amber-50 text-amber-900 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15 dark:text-[#F5C76B]'
                    : 'border-stone-300 bg-stone-50 text-stone-700 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#C9C0B1]'
                }`}
              >
                {fallingNotesEnabled ? 'Falling Notes On' : 'Falling Notes Off'}
              </button>
            </div>
          </div>

          {/* Section Loop Controls */}
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 dark:text-[#E6DFD3]">
                <Repeat className="h-3.5 w-3.5" />
                Loop Selected Section
              </span>
              <button
                type="button"
                onClick={() => onLoopToggle(!loopEnabled)}
                className={`min-h-[28px] rounded px-2.5 text-xs font-medium ${
                  loopEnabled
                    ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                    : 'bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-[#A89F91]'
                }`}
              >
                {loopEnabled ? 'Loop On' : 'Off'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-stone-500">
                  <span>Start A</span>
                  <span className="font-mono tabular-nums">{loopStartPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, loopEndPct - 10)}
                  value={loopStartPct}
                  onChange={(e) => onLoopRangeChange(Number(e.target.value), loopEndPct)}
                  className="concert-slider w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-stone-500">
                  <span>End B</span>
                  <span className="font-mono tabular-nums">{loopEndPct}%</span>
                </div>
                <input
                  type="range"
                  min={Math.min(100, loopStartPct + 10)}
                  max={100}
                  value={loopEndPct}
                  onChange={(e) => onLoopRangeChange(loopStartPct, Number(e.target.value))}
                  className="concert-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Musical Notes Strip */}
          {activeSong && (
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="mb-1.5 text-[11px] font-medium text-stone-500 dark:text-[#9A9284]">
                Live Musical Notes Score
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                {upcomingNotesStrip.length === 0 ? (
                  <span className="text-stone-400">End of section</span>
                ) : (
                  upcomingNotesStrip.map((n, idx) => (
                    <span
                      key={`${n.note}-${idx}`}
                      className={`rounded px-2 py-0.5 tabular-nums ${
                        n.isNow
                          ? 'bg-amber-600 font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                          : n.hand === 'left'
                          ? 'bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-200'
                          : 'bg-stone-200 text-stone-800 dark:bg-white/10 dark:text-[#E6DFD3]'
                      }`}
                    >
                      {n.note}
                    </span>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
