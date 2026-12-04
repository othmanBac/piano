import {
  DawProject,
  InstrumentVoice,
  RecordedNoteEvent,
  SoundEffectsSettings,
} from '../types/piano';

function midiToFreq(midi: number, cents: number): number {
  return 440 * Math.pow(2, (midi - 69 + cents / 100) / 12);
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function scheduleOfflineNote(
  offline: OfflineAudioContext,
  dest: AudioNode,
  midi: number,
  startSec: number,
  durSec: number,
  vel: number,
  voice: InstrumentVoice,
  panValue: number,
  effects: SoundEffectsSettings
) {
  const shifted = Math.max(21, Math.min(108, midi + effects.transpose + effects.octaveShift * 12));
  const freq = midiToFreq(shifted, effects.pitchCents);
  const t = Math.max(0, startSec);
  const end = t + Math.max(0.08, durSec);

  const noteGain = offline.createGain();
  const pan = offline.createStereoPanner();
  pan.pan.setValueAtTime(Math.max(-1, Math.min(1, panValue)), t);
  noteGain.connect(pan);
  pan.connect(dest);

  const osc1 = offline.createOscillator();
  const osc2 = offline.createOscillator();
  osc1.type =
    voice === 'organ' || voice === 'synth' || voice === 'strings' || voice === 'brass'
      ? 'sawtooth'
      : 'triangle';
  osc2.type = 'sine';
  osc1.frequency.setValueAtTime(freq, t);
  osc2.frequency.setValueAtTime(freq * 2, t);

  const filter = offline.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(effects.filterCutoff, freq * 5.2), t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.4), end + 0.25);

  const g1 = offline.createGain();
  const g2 = offline.createGain();
  g1.gain.value = 0.44 * vel;
  g2.gain.value = 0.2 * vel;

  osc1.connect(g1);
  osc2.connect(g2);
  g1.connect(filter);
  g2.connect(filter);
  filter.connect(noteGain);

  noteGain.gain.setValueAtTime(0.0001, t);
  noteGain.gain.linearRampToValueAtTime(0.8 * vel, t + 0.008);
  noteGain.gain.exponentialRampToValueAtTime(0.28 * vel, Math.min(end, t + 0.35));
  noteGain.gain.setValueAtTime(0.24 * vel, end);
  noteGain.gain.exponentialRampToValueAtTime(0.0001, end + 0.38);

  osc1.start(t);
  osc2.start(t);
  osc1.stop(end + 0.42);
  osc2.stop(end + 0.42);
}

export async function renderRecordingAudioBuffer(
  events: RecordedNoteEvent[],
  voice: InstrumentVoice,
  effects: SoundEffectsSettings
): Promise<AudioBuffer> {
  const paired: Array<{ midi: number; startSec: number; durSec: number; vel: number }> = [];
  const open = new Map<number, { startMs: number; vel: number }>();

  for (const ev of events) {
    if (ev.type === 'on') {
      open.set(ev.midi, { startMs: ev.timestamp, vel: ev.velocity });
    } else {
      const start = open.get(ev.midi);
      if (start) {
        paired.push({
          midi: ev.midi,
          startSec: start.startMs / 1000,
          durSec: Math.max(0.08, (ev.timestamp - start.startMs) / 1000),
          vel: start.vel,
        });
        open.delete(ev.midi);
      }
    }
  }

  const lastMs = events.length > 0 ? events[events.length - 1].timestamp : 1000;
  for (const [midi, start] of open.entries()) {
    paired.push({
      midi,
      startSec: start.startMs / 1000,
      durSec: Math.max(0.3, (lastMs - start.startMs) / 1000 + 0.3),
      vel: start.vel,
    });
  }

  const totalDur = Math.max(
    1.5,
    paired.reduce((m, n) => Math.max(m, n.startSec + n.durSec), 0) + 1.6
  );
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalDur * sampleRate), sampleRate);

  const master = offline.createGain();
  master.gain.value = Math.max(0.15, effects.volume);
  const compressor = offline.createDynamicsCompressor();
  compressor.connect(master);
  master.connect(offline.destination);

  for (const n of paired) {
    scheduleOfflineNote(
      offline,
      compressor,
      n.midi,
      n.startSec,
      n.durSec,
      n.vel,
      voice,
      ((n.midi - 60) / 42) * 0.45,
      effects
    );
  }

  return offline.startRendering();
}

export async function exportRecordingToWavBlob(
  events: RecordedNoteEvent[],
  voice: InstrumentVoice,
  effects: SoundEffectsSettings
): Promise<Blob> {
  const rendered = await renderRecordingAudioBuffer(events, voice, effects);
  return encodeWavFromAudioBuffer(rendered);
}

export async function renderDawProjectAudioBuffer(
  project: DawProject,
  effects: SoundEffectsSettings
): Promise<AudioBuffer> {
  const secPerBeat = 60 / project.bpm;
  const totalSec = Math.max(2, project.bars * project.timeSigNumerator * secPerBeat + 1.5);
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sampleRate), sampleRate);

  const master = offline.createGain();
  master.gain.value = Math.max(0.15, effects.volume);
  const compressor = offline.createDynamicsCompressor();
  compressor.connect(master);
  master.connect(offline.destination);

  const anySolo = project.tracks.some((t) => t.solo);
  for (const tr of project.tracks) {
    if (tr.muted || (anySolo && !tr.solo)) continue;
    for (const note of tr.notes) {
      scheduleOfflineNote(
        offline,
        compressor,
        note.midi,
        note.startBeat * secPerBeat,
        note.durationBeats * secPerBeat,
        note.velocity * tr.volume,
        tr.voice,
        tr.pan,
        effects
      );
    }
  }

  return offline.startRendering();
}

export async function exportDawProjectToWavBlob(
  project: DawProject,
  effects: SoundEffectsSettings
): Promise<Blob> {
  const rendered = await renderDawProjectAudioBuffer(project, effects);
  return encodeWavFromAudioBuffer(rendered);
}

export function getSupportedCompressedAudioMime(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { mime: 'audio/mpeg', ext: 'mp3' },
    { mime: 'audio/mp4', ext: 'm4a' },
    { mime: 'audio/webm;codecs=opus', ext: 'webm' },
    { mime: 'audio/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  return null;
}

export async function exportBufferToCompressedAudio(
  buffer: AudioBuffer
): Promise<{ blob: Blob; ext: string } | null> {
  const format = getSupportedCompressedAudioMime();
  if (!format) return null;

  const { pianoEngine } = await import('../audio/pianoEngine');
  const ctx = pianoEngine.getAudioContext();
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const dest = ctx.createMediaStreamDestination();
  src.connect(dest);

  const recorder = new MediaRecorder(dest.stream, { mimeType: format.mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise((resolve) => {
    recorder.onstop = () => {
      try {
        src.disconnect();
      } catch {
        // ignore
      }
      resolve({ blob: new Blob(chunks, { type: format.mime }), ext: format.ext });
    };
    recorder.start();
    src.start();
    src.onended = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };
  });
}
