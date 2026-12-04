import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileAudio,
  FolderPlus,
  Layers,
  Play,
  Plus,
  Redo2,
  Repeat,
  Save,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import { noteStore } from '../audio/noteStore';
import { INSTRUMENT_CATALOG } from '../audio/pianoEngine';
import { ALL_88_KEYS } from '../data/musicTheory';
import { DawNote, DawProject, DawTrack, InstrumentVoice } from '../types/piano';

interface DawStudioPanelProps {
  project: DawProject;
  savedProjects: DawProject[];
  selectedTrackId: string;
  onSelectTrack: (trackId: string) => void;
  onUpdateProject: (next: DawProject, pushUndo?: boolean) => void;
  onSaveProject: () => void;
  onNewProject: () => void;
  onLoadProject: (proj: DawProject) => void;
  onDeleteProject: (id: string) => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
  isPlaying: boolean;
  isLoopRecording: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleLoopRecord: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onQuantize: (gridBeats: number) => void;
  onAuditionNote: (midi: number, velocity: number, voice: InstrumentVoice) => void;
  onExportWav: () => void;
  onExportMidi: () => void;
  onExportCompressed: () => void;
  compressedFormatLabel: string | null;
  exportingAudio: boolean;
}

const TRACK_COLORS = ['#E5A93C', '#4A89E8', '#52B788', '#D96B84', '#A78BFA', '#F97316'];

export const DawStudioPanel: React.FC<DawStudioPanelProps> = React.memo(({
  project,
  savedProjects,
  selectedTrackId,
  onSelectTrack,
  onUpdateProject,
  onSaveProject,
  onNewProject,
  onLoadProject,
  onDeleteProject,
  onExportProjectJson,
  onImportProjectJson,
  isPlaying,
  isLoopRecording,
  onTogglePlay,
  onStop,
  onToggleLoopRecord,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onQuantize,
  onAuditionNote,
  onExportWav,
  onExportMidi,
  onExportCompressed,
  compressedFormatLabel,
  exportingAudio,
}) => {
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [rollOctave, setRollOctave] = useState<number>(3);
  const [quantizeStep, setQuantizeStep] = useState<number>(0.5);
  const playheadElRef = useRef<HTMLDivElement | null>(null);

  const selectedTrack =
    project.tracks.find((t) => t.id === selectedTrackId) ?? project.tracks[0];

  const selectedNote =
    selectedTrack?.notes.find((n) => n.id === selectedNoteId) ?? null;

  const totalBeats = project.bars * project.timeSigNumerator;
  const gridCols = Math.round(totalBeats / quantizeStep);

  useEffect(() => {
    const syncPlayhead = (beat: number) => {
      const el = playheadElRef.current;
      if (!el || totalBeats <= 0) return;
      el.style.left = `calc(48px + ${(beat / totalBeats) * 100}% * 0.92)`;
    };
    syncPlayhead(noteStore.getPlayheadBeat());
    return noteStore.subscribePlayheadBeat(syncPlayhead);
  }, [totalBeats]);

  // Pitch rows descending (top = high pitch, bottom = low pitch)
  const pitchRows = useMemo(() => {
    const startMidi = (rollOctave + 1) * 12; // e.g., C3 = 48
    const rows: Array<{ midi: number; note: string; isBlack: boolean }> = [];
    for (let m = Math.min(108, startMidi + 24); m >= Math.max(21, startMidi); m--) {
      const k = ALL_88_KEYS.find((key) => key.midi === m);
      if (k) rows.push({ midi: k.midi, note: k.note, isBlack: k.isBlack });
    }
    return rows;
  }, [rollOctave]);

  const updateTrack = (trackId: string, patch: Partial<DawTrack>, pushUndo = false) => {
    onUpdateProject(
      {
        ...project,
        tracks: project.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
      },
      pushUndo
    );
  };

  const handleAddTrack = () => {
    const idx = project.tracks.length;
    const newTrack: DawTrack = {
      id: `tr_${Date.now()}_${idx}`,
      name: `Track ${idx + 1}`,
      voice: idx % 2 === 0 ? 'strings' : 'synth',
      volume: 0.8,
      pan: 0,
      muted: false,
      solo: false,
      armed: false,
      color: TRACK_COLORS[idx % TRACK_COLORS.length],
      notes: [],
    };
    onUpdateProject({ ...project, tracks: [...project.tracks, newTrack] }, true);
    onSelectTrack(newTrack.id);
  };

  const handleDeleteTrack = (trackId: string) => {
    if (project.tracks.length <= 1) return;
    const remaining = project.tracks.filter((t) => t.id !== trackId);
    onUpdateProject({ ...project, tracks: remaining }, true);
    if (selectedTrackId === trackId) onSelectTrack(remaining[0].id);
  };

  const handleCellClick = (midi: number, beat: number) => {
    if (!selectedTrack) return;
    // Check if an existing note sits at this midi & beat
    const existing = selectedTrack.notes.find(
      (n) => n.midi === midi && beat >= n.startBeat && beat < n.startBeat + n.durationBeats
    );

    if (existing) {
      setSelectedNoteId(existing.id);
      onAuditionNote(existing.midi, existing.velocity, selectedTrack.voice);
      return;
    }

    const newNote: DawNote = {
      id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      midi,
      startBeat: beat,
      durationBeats: quantizeStep,
      velocity: 0.8,
    };

    updateTrack(selectedTrack.id, { notes: [...selectedTrack.notes, newNote] }, true);
    setSelectedNoteId(newNote.id);
    onAuditionNote(midi, 0.8, selectedTrack.voice);
  };

  const updateSelectedNote = (patch: Partial<DawNote>) => {
    if (!selectedTrack || !selectedNote) return;
    updateTrack(
      selectedTrack.id,
      {
        notes: selectedTrack.notes.map((n) => (n.id === selectedNote.id ? { ...n, ...patch } : n)),
      },
      true
    );
  };

  const deleteSelectedNote = () => {
    if (!selectedTrack || !selectedNote) return;
    updateTrack(
      selectedTrack.id,
      { notes: selectedTrack.notes.filter((n) => n.id !== selectedNote.id) },
      true
    );
    setSelectedNoteId(null);
  };

  return (
    <div className="space-y-4">
      {/* Top DAW Transport & Project Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3.5 dark:border-white/10 dark:bg-[#111318]">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={project.name}
            onChange={(e) => onUpdateProject({ ...project, name: e.target.value })}
            aria-label="Project name"
            className="min-h-[38px] w-44 rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
          />

          <button
            type="button"
            onClick={onTogglePlay}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
              isPlaying
                ? 'bg-amber-600 text-white dark:bg-[#E5A93C] dark:text-[#090A0D]'
                : 'bg-stone-900 text-white dark:bg-white/15 dark:text-[#F4EFE6]'
            }`}
          >
            {isPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
            <span>{isPlaying ? 'Pause' : 'Play DAW'}</span>
          </button>

          <button
            type="button"
            onClick={onStop}
            className="min-h-[38px] rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-700 dark:border-white/12 dark:text-[#E6DFD3]"
          >
            Stop
          </button>

          <button
            type="button"
            onClick={onToggleLoopRecord}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
              isLoopRecording
                ? 'border-red-600 bg-red-600 text-white'
                : 'border-stone-300 bg-stone-50 text-stone-800 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#E6DFD3]'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            <span>{isLoopRecording ? 'Loop Rec On' : 'Loop Record'}</span>
          </button>

          <div className="flex items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-2 py-1 dark:border-white/12 dark:bg-[#0B0C10]">
            <span className="text-[11px] text-stone-500">BPM</span>
            <input
              type="number"
              min={40}
              max={220}
              value={project.bpm}
              onChange={(e) =>
                onUpdateProject({ ...project, bpm: Math.max(40, Math.min(220, Number(e.target.value) || 100)) })
              }
              className="w-12 bg-transparent font-mono text-xs font-semibold tabular-nums text-stone-900 focus:outline-none dark:text-[#F5C76B]"
            />
          </div>

          <select
            value={`${project.timeSigNumerator}/${project.timeSigDenominator}`}
            onChange={(e) => {
              const [num, den] = e.target.value.split('/').map(Number);
              onUpdateProject({ ...project, timeSigNumerator: num, timeSigDenominator: den }, true);
            }}
            aria-label="Time Signature"
            className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 font-mono text-xs text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
          >
            <option value="4/4">4/4</option>
            <option value="3/4">3/4</option>
            <option value="6/8">6/8</option>
          </select>

          <select
            value={project.bars}
            onChange={(e) => onUpdateProject({ ...project, bars: Number(e.target.value) }, true)}
            aria-label="Project Bars"
            className="min-h-[38px] rounded-lg border border-stone-300 bg-stone-50 px-2.5 font-mono text-xs text-stone-900 dark:border-white/12 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
          >
            <option value={2}>2 Bars</option>
            <option value={4}>4 Bars</option>
            <option value={8}>8 Bars</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-stone-300 text-stone-700 disabled:opacity-35 dark:border-white/12 dark:text-[#E6DFD3]"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-stone-300 text-stone-700 disabled:opacity-35 dark:border-white/12 dark:text-[#E6DFD3]"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onQuantize(quantizeStep)}
            className="min-h-[38px] rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:text-[#E6DFD3] dark:hover:bg-white/[0.06]"
          >
            Quantize
          </button>

          <button
            type="button"
            onClick={onSaveProject}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
          <button
            type="button"
            onClick={onNewProject}
            aria-label="New project"
            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-stone-300 text-stone-700 dark:border-white/12 dark:text-[#E6DFD3]"
          >
            <FolderPlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onExportWav}
            disabled={exportingAudio}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-stone-300 px-2.5 text-xs font-medium text-stone-800 dark:border-white/12 dark:text-[#E6DFD3]"
          >
            <FileAudio className="h-3.5 w-3.5" />
            {exportingAudio ? 'Rendering…' : 'WAV'}
          </button>
          <button
            type="button"
            onClick={onExportMidi}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-stone-300 px-2.5 text-xs font-medium text-stone-800 dark:border-white/12 dark:text-[#E6DFD3]"
          >
            <Download className="h-3.5 w-3.5" />
            MIDI
          </button>
          {compressedFormatLabel && (
            <button
              type="button"
              onClick={onExportCompressed}
              disabled={exportingAudio}
              className="min-h-[38px] rounded-lg border border-stone-300 px-2.5 text-xs font-medium text-stone-800 dark:border-white/12 dark:text-[#E6DFD3]"
            >
              {compressedFormatLabel}
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Track Mixer Rack (4 cols) + Piano Roll MIDI Editor (8 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Track Mixer Rack */}
        <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-3.5 dark:border-white/10 dark:bg-[#111318] lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-[#F4EFE6]">
              <Layers className="h-4 w-4 text-amber-600 dark:text-[#E5A93C]" />
              Multi-Track Mixer ({project.tracks.length})
            </span>
            <button
              type="button"
              onClick={handleAddTrack}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-stone-100 px-2.5 text-xs font-medium text-stone-800 hover:bg-stone-200 dark:bg-white/10 dark:text-[#F4EFE6]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Track
            </button>
          </div>

          <div className="space-y-2">
            {project.tracks.map((tr) => {
              const isSelected = tr.id === selectedTrack?.id;
              return (
                <div
                  key={tr.id}
                  onClick={() => onSelectTrack(tr.id)}
                  className={`cursor-pointer rounded-lg border p-2.5 transition-colors ${
                    isSelected
                      ? 'border-amber-600 bg-amber-50/70 dark:border-[#E5A93C] dark:bg-[#E5A93C]/12'
                      : 'border-stone-200 bg-stone-50 dark:border-white/8 dark:bg-[#0B0C10]'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 rounded-sm shrink-0"
                        style={{ backgroundColor: tr.color }}
                      />
                      <input
                        type="text"
                        value={tr.name}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateTrack(tr.id, { name: e.target.value })}
                        className="w-24 truncate bg-transparent text-xs font-semibold text-stone-900 focus:outline-none dark:text-[#F4EFE6]"
                      />
                    </div>

                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => updateTrack(tr.id, { armed: !tr.armed })}
                        className={`h-6 w-6 rounded text-[10px] font-bold ${
                          tr.armed
                            ? 'bg-red-600 text-white'
                            : 'bg-stone-200 text-stone-600 dark:bg-white/10 dark:text-[#A89F91]'
                        }`}
                        title="Arm track for MIDI/Piano recording"
                      >
                        R
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTrack(tr.id, { muted: !tr.muted })}
                        className={`h-6 w-6 rounded text-[10px] font-bold ${
                          tr.muted
                            ? 'bg-amber-600 text-white'
                            : 'bg-stone-200 text-stone-600 dark:bg-white/10 dark:text-[#A89F91]'
                        }`}
                        title="Mute track"
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTrack(tr.id, { solo: !tr.solo })}
                        className={`h-6 w-6 rounded text-[10px] font-bold ${
                          tr.solo
                            ? 'bg-blue-600 text-white'
                            : 'bg-stone-200 text-stone-600 dark:bg-white/10 dark:text-[#A89F91]'
                        }`}
                        title="Solo track"
                      >
                        S
                      </button>
                      {project.tracks.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTrack(tr.id)}
                          aria-label="Delete track"
                          className="ml-0.5 rounded p-1 text-stone-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={tr.voice}
                      onChange={(e) => updateTrack(tr.id, { voice: e.target.value as InstrumentVoice }, true)}
                      aria-label={`${tr.name} instrument`}
                      className="h-7 rounded border border-stone-300 bg-white px-1.5 text-[11px] text-stone-900 dark:border-white/10 dark:bg-[#14161D] dark:text-[#F4EFE6]"
                    >
                      {INSTRUMENT_CATALOG.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-stone-500">Vol</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={tr.volume}
                        onChange={(e) => updateTrack(tr.id, { volume: Number(e.target.value) })}
                        className="concert-slider w-full"
                      />
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-stone-500">Pan</span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.1}
                        value={tr.pan}
                        onChange={(e) => updateTrack(tr.id, { pan: Number(e.target.value) })}
                        className="concert-slider w-full"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Saved Projects Library */}
          <div className="border-t border-stone-200 pt-3 dark:border-white/8">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-stone-600 dark:text-[#A89F91]">
              <span>Saved DAW Projects ({savedProjects.length})</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onExportProjectJson}
                  className="text-[11px] underline hover:text-amber-600"
                >
                  Export JSON
                </button>
                <label className="cursor-pointer text-[11px] underline hover:text-amber-600">
                  Import
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onImportProjectJson(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            {savedProjects.length > 0 && (
              <div className="max-h-32 space-y-1 overflow-y-auto">
                {savedProjects.map((sp) => (
                  <div
                    key={sp.id}
                    className="flex items-center justify-between rounded border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs dark:border-white/8 dark:bg-[#0B0C10]"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadProject(sp)}
                      className="truncate font-medium text-stone-900 hover:text-amber-600 dark:text-[#F4EFE6]"
                    >
                      {sp.name} · {sp.bpm} BPM
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(sp.id)}
                      aria-label="Delete saved project"
                      className="text-stone-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Interactive Piano Roll & MIDI Velocity Editor */}
        <div className="flex flex-col rounded-xl border border-stone-200 bg-white p-3.5 dark:border-white/10 dark:bg-[#111318] lg:col-span-8">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
                Piano Roll — {selectedTrack?.name}
              </h4>
              <p className="text-[11px] text-stone-500 dark:text-[#9A9284]">
                Tap cells to add notes, tap notes to inspect velocity & duration
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={quantizeStep}
                onChange={(e) => setQuantizeStep(Number(e.target.value))}
                aria-label="Piano roll grid step"
                className="min-h-[34px] rounded-md border border-stone-300 bg-stone-50 px-2 font-mono text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              >
                <option value={1}>Grid: 1/4 Beat</option>
                <option value={0.5}>Grid: 1/8 Beat</option>
                <option value={0.25}>Grid: 1/16 Beat</option>
              </select>

              <select
                value={rollOctave}
                onChange={(e) => setRollOctave(Number(e.target.value))}
                aria-label="Piano roll octave range"
                className="min-h-[34px] rounded-md border border-stone-300 bg-stone-50 px-2 font-mono text-xs text-stone-900 dark:border-white/10 dark:bg-[#0B0C10] dark:text-[#F4EFE6]"
              >
                <option value={1}>C1 – C3</option>
                <option value={2}>C2 – C4</option>
                <option value={3}>C3 – C5</option>
                <option value={4}>C4 – C6</option>
              </select>
            </div>
          </div>

          {/* Note Inspector Bar */}
          {selectedNote && (
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-50/70 px-3 py-2 text-xs dark:border-[#E5A93C]/40 dark:bg-[#E5A93C]/10">
              <span className="font-mono font-semibold text-stone-900 dark:text-[#F5C76B]">
                {ALL_88_KEYS.find((k) => k.midi === selectedNote.midi)?.note} @ Beat{' '}
                {selectedNote.startBeat}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5">
                  <span className="text-stone-600 dark:text-[#C9C0B1]">Velocity</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selectedNote.velocity}
                    onChange={(e) => updateSelectedNote({ velocity: Number(e.target.value) })}
                    className="concert-slider w-20"
                  />
                  <span className="font-mono tabular-nums">
                    {Math.round(selectedNote.velocity * 127)}
                  </span>
                </label>

                <label className="flex items-center gap-1.5">
                  <span className="text-stone-600 dark:text-[#C9C0B1]">Length</span>
                  <select
                    value={selectedNote.durationBeats}
                    onChange={(e) => updateSelectedNote({ durationBeats: Number(e.target.value) })}
                    className="rounded border border-stone-300 bg-white px-1.5 py-0.5 font-mono text-xs dark:border-white/10 dark:bg-[#0B0C10]"
                  >
                    <option value={0.25}>0.25b</option>
                    <option value={0.5}>0.5b</option>
                    <option value={1}>1b</option>
                    <option value={2}>2b</option>
                    <option value={4}>4b</option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={deleteSelectedNote}
                  className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
            </div>
          )}

          {/* Piano Roll Matrix */}
          <div className="relative max-h-80 overflow-auto rounded-lg border border-stone-300 bg-stone-100 dark:border-white/12 dark:bg-[#0B0C10]">
            {/* Playhead indicator (imperative rAF updates with 0 React re-renders) */}
            <div
              ref={playheadElRef}
              style={{ left: '48px' }}
              className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-amber-500/85"
            />

            <div className="min-w-[640px]">
              {pitchRows.map((row) => {
                const rowNotes = selectedTrack?.notes.filter((n) => n.midi === row.midi) ?? [];
                return (
                  <div
                    key={row.midi}
                    className={`flex h-5 border-b border-stone-200/80 dark:border-white/[0.04] ${
                      row.isBlack ? 'bg-stone-200/45 dark:bg-black/30' : ''
                    }`}
                  >
                    <div
                      className={`sticky left-0 z-10 flex w-12 shrink-0 items-center justify-end border-r border-stone-300 px-1.5 font-mono text-[10px] dark:border-white/10 ${
                        row.isBlack
                          ? 'bg-stone-800 text-stone-200'
                          : 'bg-stone-50 text-stone-700 dark:bg-[#14161D] dark:text-[#C9C0B1]'
                      }`}
                    >
                      {row.note}
                    </div>

                    <div
                      className="relative grid flex-1"
                      style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}
                    >
                      {Array.from({ length: gridCols }, (_, colIdx) => {
                        const beat = colIdx * quantizeStep;
                        const isBarLine = beat % project.timeSigNumerator === 0;
                        return (
                          <button
                            key={colIdx}
                            type="button"
                            onClick={() => handleCellClick(row.midi, beat)}
                            aria-label={`${row.note} beat ${beat}`}
                            className={`h-full border-r ${
                              isBarLine
                                ? 'border-stone-400/60 dark:border-white/15'
                                : 'border-stone-200/60 dark:border-white/[0.04]'
                            } hover:bg-amber-500/20`}
                          />
                        );
                      })}

                      {/* Render Note Blocks */}
                      {rowNotes.map((note) => {
                        const leftPct = (note.startBeat / totalBeats) * 100;
                        const widthPct = Math.max(1.5, (note.durationBeats / totalBeats) * 100);
                        const isSel = note.id === selectedNoteId;
                        return (
                          <button
                            key={note.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedNoteId(note.id);
                              onAuditionNote(note.midi, note.velocity, selectedTrack.voice);
                            }}
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                              backgroundColor: selectedTrack.color,
                              opacity: 0.45 + note.velocity * 0.55,
                            }}
                            className={`absolute top-0.5 bottom-0.5 z-10 rounded-sm ${
                              isSel ? 'ring-2 ring-white' : ''
                            }`}
                            title={`${row.note} · Vel ${Math.round(note.velocity * 127)}`}
                          />
                        );
                      })}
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
