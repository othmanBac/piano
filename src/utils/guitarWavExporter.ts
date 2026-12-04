import { synthesizeDrumSampleStereo } from '../audio/drumsEngine';
import { synthesizeGuitarPluckData } from '../audio/guitarEngine';
import { DrumPadId } from '../types/drums';
import { CombinedStudioEvent, GuitarMultiTrack, GuitarRecordedEvent, GuitarType } from '../types/guitar';
import { SoundEffectsSettings } from '../types/piano';

function encodeWavBlob(buffer: AudioBuffer): Blob {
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

function scheduleOfflineGuitarPluck(
  offline: OfflineAudioContext,
  dest: AudioNode,
  cache: Map<string, AudioBuffer>,
  midi: number,
  guitarType: GuitarType,
  startSec: number,
  velocity: number,
  panVal = 0
) {
  const bucket = velocity < 0.6 ? 0 : velocity < 0.86 ? 1 : 2;
  const key = `${guitarType}:${midi}:${bucket}`;
  let buf = cache.get(key);
  if (!buf) {
    const raw = synthesizeGuitarPluckData(offline.sampleRate, midi, guitarType, velocity);
    buf = offline.createBuffer(1, raw.length, offline.sampleRate);
    buf.copyToChannel(raw, 0);
    cache.set(key, buf);
  }
  const src = offline.createBufferSource();
  src.buffer = buf;
  const gain = offline.createGain();
  gain.gain.setValueAtTime(Math.max(0.1, Math.min(1, velocity)), Math.max(0, startSec));
  const pan = offline.createStereoPanner();
  pan.pan.setValueAtTime(Math.max(-1, Math.min(1, panVal)), Math.max(0, startSec));
  src.connect(gain);
  gain.connect(pan);
  pan.connect(dest);
  src.start(Math.max(0, startSec));
}

export async function exportGuitarEventsToWavBlob(
  events: GuitarRecordedEvent[],
  guitarVolume = 0.85
): Promise<Blob> {
  const maxMs = events.reduce((m, e) => Math.max(m, e.timestampMs), 1000);
  const totalSec = Math.max(2, maxMs / 1000 + 2.4);
  const sr = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);

  const comp = offline.createDynamicsCompressor();
  const master = offline.createGain();
  master.gain.value = Math.max(0.15, guitarVolume);
  comp.connect(master);
  master.connect(offline.destination);

  const cache = new Map<string, AudioBuffer>();
  for (const ev of events) {
    scheduleOfflineGuitarPluck(
      offline,
      comp,
      cache,
      ev.midi,
      ev.guitarType,
      ev.timestampMs / 1000,
      ev.velocity,
      ((ev.stringIdx - 2.5) / 3) * 0.25
    );
  }

  const rendered = await offline.startRendering();
  return encodeWavBlob(rendered);
}

export async function exportGuitarTracksToWavBlob(
  tracks: GuitarMultiTrack[],
  guitarVolume = 0.85
): Promise<Blob> {
  const anySolo = tracks.some((t) => t.solo);
  const audibleEvents: Array<GuitarRecordedEvent & { trackVol: number }> = [];
  for (const tr of tracks) {
    if (tr.muted || (anySolo && !tr.solo)) continue;
    for (const ev of tr.events) {
      audibleEvents.push({ ...ev, trackVol: tr.volume });
    }
  }

  const maxMs = audibleEvents.reduce((m, e) => Math.max(m, e.timestampMs), 1500);
  const totalSec = Math.max(2, maxMs / 1000 + 2.4);
  const sr = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);

  const comp = offline.createDynamicsCompressor();
  const master = offline.createGain();
  master.gain.value = Math.max(0.15, guitarVolume);
  comp.connect(master);
  master.connect(offline.destination);

  const cache = new Map<string, AudioBuffer>();
  for (const ev of audibleEvents) {
    scheduleOfflineGuitarPluck(
      offline,
      comp,
      cache,
      ev.midi,
      ev.guitarType,
      ev.timestampMs / 1000,
      ev.velocity * ev.trackVol,
      ((ev.stringIdx - 2.5) / 3) * 0.25
    );
  }

  const rendered = await offline.startRendering();
  return encodeWavBlob(rendered);
}

export async function exportCombinedPianoGuitarToWavBlob(
  events: CombinedStudioEvent[],
  pianoVolume: number,
  guitarVolume: number,
  pianoEffects: SoundEffectsSettings,
  drumVolume = 0.88
): Promise<Blob> {
  const maxMs = events.reduce((m, e) => Math.max(m, e.timestampMs), 1500);
  const totalSec = Math.max(2.5, maxMs / 1000 + 2.6);
  const sr = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);

  const comp = offline.createDynamicsCompressor();
  comp.connect(offline.destination);

  const pianoBus = offline.createGain();
  pianoBus.gain.value = Math.max(0.05, pianoVolume);
  pianoBus.connect(comp);

  const guitarBus = offline.createGain();
  guitarBus.gain.value = Math.max(0.05, guitarVolume);
  guitarBus.connect(comp);

  const drumBus = offline.createGain();
  drumBus.gain.value = Math.max(0.0, drumVolume);
  drumBus.connect(comp);

  // Pair piano note on/off events
  const openPiano = new Map<number, { startSec: number; vel: number }>();
  const pianoNotes: Array<{ midi: number; startSec: number; durSec: number; vel: number }> = [];
  for (const ev of events) {
    if (ev.instrument !== 'piano') continue;
    if (ev.kind === 'on') {
      openPiano.set(ev.midi, { startSec: ev.timestampMs / 1000, vel: ev.velocity });
    } else if (ev.kind === 'off') {
      const st = openPiano.get(ev.midi);
      if (st) {
        pianoNotes.push({
          midi: ev.midi,
          startSec: st.startSec,
          durSec: Math.max(0.1, ev.timestampMs / 1000 - st.startSec),
          vel: st.vel,
        });
        openPiano.delete(ev.midi);
      }
    }
  }
  for (const [midi, st] of openPiano.entries()) {
    pianoNotes.push({ midi, startSec: st.startSec, durSec: 0.7, vel: st.vel });
  }

  for (const n of pianoNotes) {
    const shifted = Math.max(21, Math.min(108, n.midi + pianoEffects.transpose + pianoEffects.octaveShift * 12));
    const freq = 440 * Math.pow(2, (shifted - 69 + pianoEffects.pitchCents / 100) / 12);
    const t = n.startSec;
    const end = t + n.durSec;

    const o1 = offline.createOscillator();
    const o2 = offline.createOscillator();
    o1.type = 'triangle';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 2, t);
    const g = offline.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5 * n.vel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.22 * n.vel, Math.min(end, t + 0.35));
    g.gain.setValueAtTime(0.2 * n.vel, end);
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.35);

    o1.connect(g);
    o2.connect(g);
    g.connect(pianoBus);
    o1.start(t);
    o2.start(t);
    o1.stop(end + 0.38);
    o2.stop(end + 0.38);
  }

  const cache = new Map<string, AudioBuffer>();
  const drumCache = new Map<DrumPadId, AudioBuffer>();
  for (const ev of events) {
    if (ev.instrument === 'guitar') {
      scheduleOfflineGuitarPluck(
        offline,
        guitarBus,
        cache,
        ev.midi,
        ev.guitarType || 'acoustic',
        ev.timestampMs / 1000,
        ev.velocity,
        (((ev.stringIdx ?? 2) - 2.5) / 3) * 0.25
      );
    } else if (ev.instrument === 'drums' && ev.drumPadId) {
      const padId = ev.drumPadId as DrumPadId;
      let dbuf = drumCache.get(padId);
      if (!dbuf) {
        const [l, r] = synthesizeDrumSampleStereo(offline.sampleRate, padId);
        dbuf = offline.createBuffer(2, l.length, offline.sampleRate);
        dbuf.copyToChannel(l, 0);
        dbuf.copyToChannel(r, 1);
        drumCache.set(padId, dbuf);
      }
      const src = offline.createBufferSource();
      src.buffer = dbuf;
      const g = offline.createGain();
      g.gain.setValueAtTime(Math.max(0.1, Math.min(1.1, ev.velocity)), Math.max(0, ev.timestampMs / 1000));
      src.connect(g);
      g.connect(drumBus);
      src.start(Math.max(0, ev.timestampMs / 1000));
    }
  }

  const rendered = await offline.startRendering();
  return encodeWavBlob(rendered);
}
