import { synthesizeDrumSampleStereo } from '../audio/drumsEngine';
import { DrumPadId, DrumRecordedEvent, DrumSequencerTrack } from '../types/drums';

function encodeStereoWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) channels.push(buffer.getChannelData(c));

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

function getOrCreateOfflineDrumBuffer(
  offline: OfflineAudioContext,
  cache: Map<DrumPadId, AudioBuffer>,
  padId: DrumPadId
): AudioBuffer {
  const hit = cache.get(padId);
  if (hit) return hit;
  const [l, r] = synthesizeDrumSampleStereo(offline.sampleRate, padId);
  const buf = offline.createBuffer(2, l.length, offline.sampleRate);
  buf.copyToChannel(l, 0);
  buf.copyToChannel(r, 1);
  cache.set(padId, buf);
  return buf;
}

export async function exportDrumsEventsToWavBlob(
  events: DrumRecordedEvent[],
  masterVolume = 0.88
): Promise<Blob> {
  const maxMs = events.reduce((m, e) => Math.max(m, e.timestampMs), 1000);
  const totalSec = Math.max(2, maxMs / 1000 + 2.2);
  const sr = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);

  const comp = offline.createDynamicsCompressor();
  const master = offline.createGain();
  master.gain.value = Math.max(0.1, masterVolume);
  comp.connect(master);
  master.connect(offline.destination);

  const cache = new Map<DrumPadId, AudioBuffer>();
  for (const ev of events) {
    const src = offline.createBufferSource();
    src.buffer = getOrCreateOfflineDrumBuffer(offline, cache, ev.padId);
    const g = offline.createGain();
    g.gain.setValueAtTime(Math.max(0.1, Math.min(1.1, ev.velocity)), Math.max(0, ev.timestampMs / 1000));
    src.connect(g);
    g.connect(comp);
    src.start(Math.max(0, ev.timestampMs / 1000));
  }

  const rendered = await offline.startRendering();
  return encodeStereoWavBlob(rendered);
}

export async function exportDrumPatternToWavBlob(
  tracks: DrumSequencerTrack[],
  bpm: number,
  swing: number,
  stepCount: 16 | 32,
  repeats = 2,
  masterVolume = 0.88
): Promise<Blob> {
  const stepDurSec = 60 / bpm / 4;
  const patternSec = stepCount * stepDurSec;
  const totalSec = Math.max(2.5, patternSec * repeats + 2.0);
  const sr = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);

  const comp = offline.createDynamicsCompressor();
  const master = offline.createGain();
  master.gain.value = Math.max(0.1, masterVolume);
  comp.connect(master);
  master.connect(offline.destination);

  const anySolo = tracks.some((t) => t.solo);
  const cache = new Map<DrumPadId, AudioBuffer>();

  for (let rep = 0; rep < repeats; rep++) {
    for (let step = 0; step < stepCount; step++) {
      const swingOffset = step % 2 === 1 ? swing * stepDurSec * 0.45 : 0;
      const tSec = rep * patternSec + step * stepDurSec + swingOffset;

      for (const tr of tracks) {
        if (tr.muted || (anySolo && !tr.solo)) continue;
        const val = tr.steps[step] ?? 0;
        if (val <= 0) continue;

        const vel = (val >= 2 ? 1.0 : 0.74) * tr.volume;
        const src = offline.createBufferSource();
        src.buffer = getOrCreateOfflineDrumBuffer(offline, cache, tr.padId);
        const g = offline.createGain();
        g.gain.setValueAtTime(Math.max(0.1, Math.min(1.1, vel)), tSec);
        src.connect(g);
        g.connect(comp);
        src.start(tSec);
      }
    }
  }

  const rendered = await offline.startRendering();
  return encodeStereoWavBlob(rendered);
}
