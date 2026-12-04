import { Midi } from '@tonejs/midi';
import { DawProject, RecordedNoteEvent, SongItem, SongNoteEvent } from '../types/piano';

export function exportRecordingToMidiBlob(
  events: RecordedNoteEvent[],
  name = 'Piano Composition',
  bpm = 120
): Blob {
  const midi = new Midi();
  midi.header.setTempo(bpm);
  const track = midi.addTrack();
  track.name = name;

  const openNotes = new Map<number, { startMs: number; velocity: number }>();

  for (const ev of events) {
    if (ev.type === 'on') {
      openNotes.set(ev.midi, { startMs: ev.timestamp, velocity: ev.velocity });
    } else if (ev.type === 'off') {
      const start = openNotes.get(ev.midi);
      if (start) {
        const durSec = Math.max(0.06, (ev.timestamp - start.startMs) / 1000);
        track.addNote({
          midi: ev.midi,
          time: start.startMs / 1000,
          duration: durSec,
          velocity: Math.max(0.1, Math.min(1, start.velocity)),
        });
        openNotes.delete(ev.midi);
      }
    }
  }

  const lastTs = events.length > 0 ? events[events.length - 1].timestamp : 500;
  for (const [noteMidi, start] of openNotes.entries()) {
    track.addNote({
      midi: noteMidi,
      time: start.startMs / 1000,
      duration: Math.max(0.25, (lastTs - start.startMs) / 1000 + 0.25),
      velocity: start.velocity,
    });
  }

  const bytes = midi.toArray();
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  return new Blob([safeCopy], { type: 'audio/midi' });
}

export function exportDawProjectToMidiBlob(project: DawProject): Blob {
  const midi = new Midi();
  midi.header.setTempo(project.bpm);
  const secPerBeat = 60 / project.bpm;

  const anySolo = project.tracks.some((t) => t.solo);

  for (const dawTrack of project.tracks) {
    if (dawTrack.muted || (anySolo && !dawTrack.solo)) continue;
    const tr = midi.addTrack();
    tr.name = dawTrack.name;
    for (const note of dawTrack.notes) {
      tr.addNote({
        midi: note.midi,
        time: note.startBeat * secPerBeat,
        duration: Math.max(0.05, note.durationBeats * secPerBeat),
        velocity: Math.max(0.08, Math.min(1, note.velocity * dawTrack.volume)),
      });
    }
  }

  const bytes = midi.toArray();
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  return new Blob([safeCopy], { type: 'audio/midi' });
}

export function exportSongToMidiBlob(song: SongItem): Blob {
  const midi = new Midi();
  midi.header.setTempo(song.bpm);
  const rightTrack = midi.addTrack();
  rightTrack.name = `${song.title} (Right Hand)`;
  const leftTrack = midi.addTrack();
  leftTrack.name = `${song.title} (Left Hand)`;

  for (const ev of song.events) {
    const targetTrack = ev.hand === 'left' ? leftTrack : rightTrack;
    targetTrack.addNote({
      midi: ev.midi,
      time: ev.time,
      duration: ev.duration,
      velocity: ev.velocity,
    });
  }

  const bytes = midi.toArray();
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  return new Blob([safeCopy], { type: 'audio/midi' });
}

export function parseMidiArrayBufferToSong(buffer: ArrayBuffer, fileName: string): SongItem {
  const midi = new Midi(buffer);
  const bpm = Math.round(midi.header.tempos[0]?.bpm ?? 100);
  const events: SongNoteEvent[] = [];

  midi.tracks.forEach((track, trackIdx) => {
    track.notes.forEach((note) => {
      if (note.midi < 21 || note.midi > 108) return;
      const hand: 'left' | 'right' =
        trackIdx > 0 && midi.tracks.length > 1 ? 'left' : note.midi < 60 ? 'left' : 'right';
      events.push({
        midi: note.midi,
        time: note.time,
        duration: Math.max(0.08, note.duration),
        velocity: note.velocity,
        hand,
      });
    });
  });

  events.sort((a, b) => a.time - b.time);
  const durationSec = events.reduce((max, ev) => Math.max(max, ev.time + ev.duration), 2);
  const cleanTitle = fileName.replace(/\.(mid|midi)$/i, '').replace(/[_-]+/g, ' ').trim();

  return {
    id: `midi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle || 'Imported MIDI',
    composer: 'Imported MIDI File',
    difficulty: events.length > 180 ? 'Advanced' : events.length > 60 ? 'Intermediate' : 'Beginner',
    bpm,
    recommendedVoice: 'grand',
    durationSec,
    events,
    isCustomMidi: true,
  };
}
