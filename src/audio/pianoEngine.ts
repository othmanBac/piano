import {
  InstrumentMeta,
  InstrumentVoice,
  PedalState,
  SoundEffectsSettings,
  TouchCurve,
} from '../types/piano';

export const INSTRUMENT_CATALOG: InstrumentMeta[] = [
  { id: 'grand', name: 'Grand Piano', category: 'Piano', description: 'Acoustic Salamander grand with dynamic multi-velocity voicing' },
  { id: 'concert_grand', name: 'Concert Grand', category: 'Piano', description: 'Bright solo recital grand with wide stereo harmonic presence' },
  { id: 'upright', name: 'Upright Piano', category: 'Piano', description: 'Intimate felt-warmed parlor upright' },
  { id: 'electric', name: 'Electric Piano', category: 'Keys', description: 'Crisp studio FM tines and clarity' },
  { id: 'rhodes', name: 'Vintage Rhodes', category: 'Keys', description: 'Warm bell tine with stereo tremolo' },
  { id: 'wurlitzer', name: 'Wurlitzer 200A', category: 'Keys', description: 'Classic soulful reedy electric piano bite' },
  { id: 'synth', name: 'Synth Piano', category: 'Keys', description: 'Rich analog poly-synth with resonant filter' },
  { id: 'organ', name: 'Organ', category: 'Keys', description: 'Cathedral & tonewheel drawbar harmonics' },
  { id: 'harpsichord', name: 'Harpsichord', category: 'Keys', description: 'Plucked baroque quill resonance' },
  { id: 'strings', name: 'Strings', category: 'Orchestral', description: 'Lush sweeping orchestral ensemble' },
  { id: 'violin', name: 'Violin', category: 'Orchestral', description: 'Expressive solo bowed string with vibrato' },
  { id: 'cello', name: 'Cello', category: 'Orchestral', description: 'Deep resonant concert cello' },
  { id: 'brass', name: 'Brass Ensemble', category: 'Orchestral', description: 'Warm French horns and orchestral brass swell' },
  { id: 'guitar', name: 'Guitar', category: 'Band & World', description: 'Warm nylon acoustic fingerstyle pluck' },
  { id: 'bass', name: 'Bass', category: 'Band & World', description: 'Deep fingered acoustic & studio bass' },
  { id: 'flute', name: 'Flute', category: 'Orchestral', description: 'Breathy silver concert flute' },
  { id: 'drums', name: 'Drums', category: 'Band & World', description: 'Full percussion kit mapped across keys' },
  { id: 'ambient', name: 'Ambient Sounds', category: 'Texture', description: 'Cinematic evolving harmonic shimmer pad' },
];

export const DEFAULT_EFFECTS: SoundEffectsSettings = {
  volume: 0.86,
  studioReverb: 0.16,
  hallReverb: 0.28,
  delay: 0.06,
  chorus: 0.1,
  phaser: 0,
  flanger: 0,
  distortion: 0,
  filterCutoff: 14500,
  filterResonance: 0.9,
  stereoWidth: 0.58,
  compThreshold: -16,
  bassDb: 1,
  midDb: 0,
  trebleDb: 1,
  transpose: 0,
  octaveShift: 0,
  pitchCents: 0,
};

interface ActiveNoteSlot {
  midi: number;
  playedMidi: number;
  voice: InstrumentVoice;
  isHeld: boolean;
  releaseFn: (customReleaseSec?: number) => void;
}

export interface EnginePerformanceMetrics {
  audioState: AudioContextState | 'uninitialized';
  sampleRate: number;
  baseLatencyMs: number;
  outputLatencyMs: number;
  activeVoices: number;
  cachedSampleCount: number;
  workletActive: boolean;
  peakOutputLevel: number;
  droppedAudioCallbacks: number;
}

const SALAMANDER_BASE_URL = 'https://tonejs.github.io/audio/salamander/';
const SALAMANDER_SAMPLES: Array<{ midi: number; file: string; priority: 1 | 2 }> = [
  { midi: 60, file: 'C4.mp3', priority: 1 },
  { midi: 66, file: 'Fs4.mp3', priority: 1 },
  { midi: 48, file: 'C3.mp3', priority: 1 },
  { midi: 72, file: 'C5.mp3', priority: 1 },
  { midi: 54, file: 'Fs3.mp3', priority: 1 },
  { midi: 36, file: 'C2.mp3', priority: 1 },
  { midi: 84, file: 'C6.mp3', priority: 1 },
  { midi: 21, file: 'A0.mp3', priority: 2 },
  { midi: 24, file: 'C1.mp3', priority: 2 },
  { midi: 27, file: 'Ds1.mp3', priority: 2 },
  { midi: 30, file: 'Fs1.mp3', priority: 2 },
  { midi: 33, file: 'A1.mp3', priority: 2 },
  { midi: 39, file: 'Ds2.mp3', priority: 2 },
  { midi: 42, file: 'Fs2.mp3', priority: 2 },
  { midi: 45, file: 'A2.mp3', priority: 2 },
  { midi: 51, file: 'Ds3.mp3', priority: 2 },
  { midi: 57, file: 'A3.mp3', priority: 2 },
  { midi: 63, file: 'Ds4.mp3', priority: 2 },
  { midi: 69, file: 'A4.mp3', priority: 2 },
  { midi: 75, file: 'Ds5.mp3', priority: 2 },
  { midi: 78, file: 'Fs5.mp3', priority: 2 },
  { midi: 81, file: 'A5.mp3', priority: 2 },
  { midi: 87, file: 'Ds6.mp3', priority: 2 },
  { midi: 90, file: 'Fs6.mp3', priority: 2 },
  { midi: 93, file: 'A6.mp3', priority: 2 },
  { midi: 96, file: 'C7.mp3', priority: 2 },
  { midi: 99, file: 'Ds7.mp3', priority: 2 },
  { midi: 102, file: 'Fs7.mp3', priority: 2 },
  { midi: 105, file: 'A7.mp3', priority: 2 },
  { midi: 108, file: 'C8.mp3', priority: 2 },
];

const MASTER_WORKLET_CODE = `
class NocturneMasterProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.prevInL = 0;
    this.prevOutL = 0;
    this.prevInR = 0;
    this.prevOutR = 0;
    this.peak = 0;
    this.frameCounter = 0;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !output || input.length === 0) return true;

    const chCount = Math.min(input.length, output.length);
    for (let c = 0; c < chCount; c++) {
      const inp = input[c];
      const out = output[c];
      let prevIn = c === 0 ? this.prevInL : this.prevInR;
      let prevOut = c === 0 ? this.prevOutL : this.prevOutR;

      for (let i = 0; i < inp.length; i++) {
        const x = inp[i];
        // DC-blocking high-pass filter (~20Hz)
        const dc = x - prevIn + 0.996 * prevOut;
        prevIn = x;
        prevOut = dc;

        // Transparent analog soft-knee limiter above 0.72 -> never clips/crackles
        const abs = Math.abs(dc);
        let y = dc;
        if (abs > 0.72) {
          const excess = abs - 0.72;
          const compressed = 0.72 + 0.24 * Math.tanh(excess / 0.28);
          y = dc > 0 ? compressed : -compressed;
        }
        if (abs > this.peak) this.peak = Math.min(1, abs);
        out[i] = y;
      }

      if (c === 0) {
        this.prevInL = prevIn;
        this.prevOutL = prevOut;
      } else {
        this.prevInR = prevIn;
        this.prevOutR = prevOut;
      }
    }

    this.frameCounter++;
    if (this.frameCounter >= 24) {
      this.port.postMessage({ peak: this.peak });
      this.peak = 0;
      this.frameCounter = 0;
    }
    return true;
  }
}
registerProcessor('nocturne-master-processor', NocturneMasterProcessor);
`;

function midiToFreqWithCents(midi: number, cents: number): number {
  return 440 * Math.pow(2, (midi - 69 + cents / 100) / 12);
}

export function applyTouchCurve(velocity: number, curve: TouchCurve): number {
  const v = Math.max(0.05, Math.min(1, velocity));
  if (curve === 'fixed') return 0.82;
  if (curve === 'soft') return Math.pow(v, 0.65);
  if (curve === 'hard') return Math.pow(v, 1.55);
  return v;
}

function createSoftClipCurve(amount = 0.4): Float32Array<ArrayBuffer> {
  const n = 256;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const k = 1 + amount * 16;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * k) / Math.tanh(k);
  }
  return curve;
}

function createStereoImpulseBuffer(
  ctx: AudioContext,
  durationSec: number,
  decayRate: number
): AudioBuffer {
  const length = Math.max(1024, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.getChannelData(1);

  // Fast xorshift32 + multiplicative exponential decay avoids 250k+ Math.pow calls
  let s0 = 0x12345678;
  let s1 = 0x9abcdef1;
  const invLen = 1 / length;
  const expStep = Math.exp((-decayRate * 2.2) / length);
  let expEnv = 1.0;
  const inv232 = 1 / 2147483648;

  for (let i = 0; i < length; i++) {
    s0 ^= s0 << 13;
    s0 ^= s0 >>> 17;
    s0 ^= s0 << 5;
    s1 ^= s1 << 13;
    s1 ^= s1 >>> 17;
    s1 ^= s1 << 5;

    const lin = 1 - i * invLen;
    const env = expEnv * lin;
    expEnv *= expStep;
    const damp = i < 400 ? i * 0.0025 : 1;
    ch0[i] = (s0 * inv232) * env * damp;
    ch1[i] = (s1 * inv232) * env * damp;
  }
  return buffer;
}

const MAX_POLYPHONY = 64;

class StudioPianoEngine {
  private ctx: AudioContext | null = null;
  private graphReady = false;
  private workletLoaded = false;
  private workletLoading = false;
  private preloadingStarted = false;
  private samplerLoaded = false;
  private samplerFailed = false;

  // Single native low-latency Web Audio mastering & parallel FX graph
  private inputBus: GainNode | null = null;
  private mainFilter: BiquadFilterNode | null = null;
  private eqLow: BiquadFilterNode | null = null;
  private eqMid: BiquadFilterNode | null = null;
  private eqHigh: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private polyCompressor: DynamicsCompressorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private fallbackShaper: WaveShaperNode | null = null;
  private masterGain: GainNode | null = null;
  private waveAnalyser: AnalyserNode | null = null;
  private fftAnalyser: AnalyserNode | null = null;
  private waveArray: Float32Array<ArrayBuffer> | null = null;
  private fftArray: Float32Array<ArrayBuffer> | null = null;

  // Parallel FX buses (0% CPU when wet === 0)
  private distShaper: WaveShaperNode | null = null;
  private distWetGain: GainNode | null = null;
  private chorusDelay: DelayNode | null = null;
  private chorusWetGain: GainNode | null = null;
  private flangerDelay: DelayNode | null = null;
  private flangerFeedback: GainNode | null = null;
  private flangerWetGain: GainNode | null = null;
  private phaserFilters: BiquadFilterNode[] = [];
  private phaserWetGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWetGain: GainNode | null = null;
  private studioConvolver: ConvolverNode | null = null;
  private studioRevWetGain: GainNode | null = null;
  private hallConvolver: ConvolverNode | null = null;
  private hallRevWetGain: GainNode | null = null;

  // Shared LFOs (reused across all instruments & mod effects)
  private vibratoLfo: OscillatorNode | null = null;
  private tremoloLfo: OscillatorNode | null = null;
  private modLfo: OscillatorNode | null = null;

  // Cached decoded Salamander AudioBuffers keyed by MIDI note
  private sampleCache = new Map<number, AudioBuffer>();
  private sampleInflight = new Map<number, Promise<AudioBuffer | null>>();

  private activeSlots = new Map<string, ActiveNoteSlot>();
  private pedals: PedalState = { damper: 0, soft: false, sostenuto: false };
  private sostenutoCapturedKeys = new Set<string>();
  private settings: SoundEffectsSettings = { ...DEFAULT_EFFECTS };
  private sampleStatusCallbacks = new Set<(status: 'loading' | 'loaded' | 'synth') => void>();

  private peakOutputLevel = 0;
  private droppedAudioCallbacks = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.ensureAudioSync();
        if (this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume();
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('touchstart', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.ctx?.state === 'suspended') {
          void this.ctx.resume();
        }
      });
    }
  }

  public getAudioContext(): AudioContext {
    this.ensureAudioSync();
    return this.ctx!;
  }

  public onSampleStatusChange(cb: (status: 'loading' | 'loaded' | 'synth') => void): () => void {
    this.sampleStatusCallbacks.add(cb);
    cb(this.samplerLoaded ? 'loaded' : this.samplerFailed ? 'synth' : 'loading');
    return () => this.sampleStatusCallbacks.delete(cb);
  }

  private notifySampleStatus(status: 'loading' | 'loaded' | 'synth') {
    this.sampleStatusCallbacks.forEach((cb) => cb(status));
  }

  /**
   * Synchronous single-AudioContext initialization so the VERY FIRST keypress never drops!
   */
  private ensureAudioSync() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (this.graphReady) return;
    this.graphReady = true;

    const ctx = this.ctx;
    this.inputBus = ctx.createGain();
    this.inputBus.gain.value = 1;

    this.mainFilter = ctx.createBiquadFilter();
    this.mainFilter.type = 'lowpass';
    this.mainFilter.frequency.value = this.settings.filterCutoff;
    this.mainFilter.Q.value = this.settings.filterResonance;

    this.eqLow = ctx.createBiquadFilter();
    this.eqLow.type = 'lowshelf';
    this.eqLow.frequency.value = 240;
    this.eqLow.gain.value = this.settings.bassDb;

    this.eqMid = ctx.createBiquadFilter();
    this.eqMid.type = 'peaking';
    this.eqMid.frequency.value = 1100;
    this.eqMid.Q.value = 0.8;
    this.eqMid.gain.value = this.settings.midDb;

    this.eqHigh = ctx.createBiquadFilter();
    this.eqHigh.type = 'highshelf';
    this.eqHigh.frequency.value = 4200;
    this.eqHigh.gain.value = this.settings.trebleDb;

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;

    this.polyCompressor = ctx.createDynamicsCompressor();
    this.polyCompressor.threshold.value = this.settings.compThreshold;
    this.polyCompressor.ratio.value = 3.2;
    this.polyCompressor.knee.value = 12;
    this.polyCompressor.attack.value = 0.003;
    this.polyCompressor.release.value = 0.16;

    this.fallbackShaper = ctx.createWaveShaper();
    this.fallbackShaper.curve = createSoftClipCurve(0.18);
    this.fallbackShaper.oversample = 'none';

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.settings.volume;

    this.waveAnalyser = ctx.createAnalyser();
    this.waveAnalyser.fftSize = 128;
    this.waveArray = new Float32Array(new ArrayBuffer(this.waveAnalyser.frequencyBinCount * 4));

    this.fftAnalyser = ctx.createAnalyser();
    this.fftAnalyser.fftSize = 128;
    this.fftAnalyser.smoothingTimeConstant = 0.72;
    this.fftArray = new Float32Array(new ArrayBuffer(this.fftAnalyser.frequencyBinCount * 4));

    // Shared global LFOs (zero per-note oscillator allocations for vibrato/tremolo)
    this.vibratoLfo = ctx.createOscillator();
    this.vibratoLfo.frequency.value = 5.2;
    this.vibratoLfo.start();

    this.tremoloLfo = ctx.createOscillator();
    this.tremoloLfo.frequency.value = 4.4;
    this.tremoloLfo.start();

    this.modLfo = ctx.createOscillator();
    this.modLfo.frequency.value = 1.25;
    this.modLfo.start();

    // Primary dry signal chain
    this.inputBus.connect(this.mainFilter);
    this.mainFilter.connect(this.eqLow);
    this.eqLow.connect(this.eqMid);
    this.eqMid.connect(this.eqHigh);

    this.eqHigh.connect(this.dryGain);
    this.dryGain.connect(this.polyCompressor);

    this.polyCompressor.connect(this.fallbackShaper);
    this.fallbackShaper.connect(this.masterGain);
    this.masterGain.connect(this.waveAnalyser);
    this.waveAnalyser.connect(this.fftAnalyser);
    this.fftAnalyser.connect(ctx.destination);

    // Parallel FX send buses
    this.setupParallelEffects(ctx);

    // Attach AudioWorklet processor asynchronously (hot-swaps seamlessly when ready)
    void this.attachMasterWorklet();

    // Staggered non-blocking Salamander sample preloader
    this.startProgressivePreload();
  }

  private setupParallelEffects(ctx: AudioContext) {
    if (!this.eqHigh || !this.polyCompressor || !this.modLfo) return;

    // 1. Warm Tube Distortion
    this.distShaper = ctx.createWaveShaper();
    this.distShaper.curve = createSoftClipCurve(0.65);
    this.distWetGain = ctx.createGain();
    this.distWetGain.gain.value = this.settings.distortion * 0.45;
    this.eqHigh.connect(this.distShaper);
    this.distShaper.connect(this.distWetGain);
    this.distWetGain.connect(this.polyCompressor);

    // 2. Stereo Chorus (single modulated delay)
    this.chorusDelay = ctx.createDelay(0.05);
    this.chorusDelay.delayTime.value = 0.018;
    const chorusModDepth = ctx.createGain();
    chorusModDepth.gain.value = 0.004;
    this.modLfo.connect(chorusModDepth);
    chorusModDepth.connect(this.chorusDelay.delayTime);
    this.chorusWetGain = ctx.createGain();
    this.chorusWetGain.gain.value = this.settings.chorus * 0.55;
    this.eqHigh.connect(this.chorusDelay);
    this.chorusDelay.connect(this.chorusWetGain);
    this.chorusWetGain.connect(this.polyCompressor);

    // 3. Flanger (short swept comb delay with feedback)
    this.flangerDelay = ctx.createDelay(0.02);
    this.flangerDelay.delayTime.value = 0.004;
    const flangerDepth = ctx.createGain();
    flangerDepth.gain.value = 0.0025;
    this.modLfo.connect(flangerDepth);
    flangerDepth.connect(this.flangerDelay.delayTime);
    this.flangerFeedback = ctx.createGain();
    this.flangerFeedback.gain.value = 0.42;
    this.flangerDelay.connect(this.flangerFeedback);
    this.flangerFeedback.connect(this.flangerDelay);
    this.flangerWetGain = ctx.createGain();
    this.flangerWetGain.gain.value = this.settings.flanger * 0.5;
    this.eqHigh.connect(this.flangerDelay);
    this.flangerDelay.connect(this.flangerWetGain);
    this.flangerWetGain.connect(this.polyCompressor);

    // 4. 3-Stage Phaser
    const p1 = ctx.createBiquadFilter();
    const p2 = ctx.createBiquadFilter();
    const p3 = ctx.createBiquadFilter();
    [p1, p2, p3].forEach((p, idx) => {
      p.type = 'allpass';
      p.frequency.value = 400 + idx * 450;
      p.Q.value = 0.8;
    });
    const phaserDepth = ctx.createGain();
    phaserDepth.gain.value = 650;
    this.modLfo.connect(phaserDepth);
    phaserDepth.connect(p1.frequency);
    phaserDepth.connect(p2.frequency);
    phaserDepth.connect(p3.frequency);
    this.phaserFilters = [p1, p2, p3];
    this.phaserWetGain = ctx.createGain();
    this.phaserWetGain.gain.value = this.settings.phaser * 0.55;
    this.eqHigh.connect(p1);
    p1.connect(p2);
    p2.connect(p3);
    p3.connect(this.phaserWetGain);
    this.phaserWetGain.connect(this.polyCompressor);

    // 5. Dotted-Eighth Echo Delay
    this.delayNode = ctx.createDelay(1.2);
    this.delayNode.delayTime.value = 0.34;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.28;
    const delayTone = ctx.createBiquadFilter();
    delayTone.type = 'lowpass';
    delayTone.frequency.value = 3400;
    this.delayNode.connect(delayTone);
    delayTone.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayWetGain = ctx.createGain();
    this.delayWetGain.gain.value = this.settings.delay * 0.55;
    this.eqHigh.connect(this.delayNode);
    delayTone.connect(this.delayWetGain);
    this.delayWetGain.connect(this.polyCompressor);

    // 6. Studio & Concert Hall Convolver Reverbs (staggered creation to avoid frame stalls)
    this.studioRevWetGain = ctx.createGain();
    this.studioRevWetGain.gain.value = this.settings.studioReverb * 0.45;
    this.hallRevWetGain = ctx.createGain();
    this.hallRevWetGain.gain.value = this.settings.hallReverb * 0.55;

    window.setTimeout(() => {
      if (!this.ctx || !this.eqHigh || !this.polyCompressor || !this.studioRevWetGain) return;
      this.studioConvolver = this.ctx.createConvolver();
      this.studioConvolver.buffer = createStereoImpulseBuffer(this.ctx, 1.05, 3.2);
      this.eqHigh.connect(this.studioConvolver);
      this.studioConvolver.connect(this.studioRevWetGain);
      this.studioRevWetGain.connect(this.polyCompressor);
    }, 90);

    window.setTimeout(() => {
      if (!this.ctx || !this.eqHigh || !this.polyCompressor || !this.hallRevWetGain) return;
      this.hallConvolver = this.ctx.createConvolver();
      this.hallConvolver.buffer = createStereoImpulseBuffer(this.ctx, 2.75, 2.4);
      this.eqHigh.connect(this.hallConvolver);
      this.hallConvolver.connect(this.hallRevWetGain);
      this.hallRevWetGain.connect(this.polyCompressor);
    }, 260);
  }

  private async attachMasterWorklet() {
    if (!this.ctx || !this.ctx.audioWorklet || this.workletLoaded || this.workletLoading) return;
    this.workletLoading = true;
    try {
      const blob = new Blob([MASTER_WORKLET_CODE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      await this.ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);

      if (!this.polyCompressor || !this.masterGain) return;
      const node = new AudioWorkletNode(this.ctx, 'nocturne-master-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      node.port.onmessage = (ev: MessageEvent<{ peak?: number }>) => {
        if (typeof ev.data?.peak === 'number') {
          this.peakOutputLevel = ev.data.peak;
        }
      };

      // Hot-swap worklet in place of WaveShaper without clicking
      this.polyCompressor.connect(node);
      node.connect(this.masterGain);
      if (this.fallbackShaper) {
        try {
          this.polyCompressor.disconnect(this.fallbackShaper);
          this.fallbackShaper.disconnect();
        } catch {
          // ignore
        }
      }
      this.workletNode = node;
      this.workletLoaded = true;
    } catch {
      this.workletLoaded = false;
    } finally {
      this.workletLoading = false;
    }
  }

  private async fetchAndCacheSample(entry: { midi: number; file: string }): Promise<AudioBuffer | null> {
    if (this.sampleCache.has(entry.midi)) {
      return this.sampleCache.get(entry.midi)!;
    }
    if (this.sampleInflight.has(entry.midi)) {
      return this.sampleInflight.get(entry.midi)!;
    }
    if (!this.ctx) return null;

    const task = (async () => {
      try {
        const resp = await fetch(`${SALAMANDER_BASE_URL}${entry.file}`);
        if (!resp.ok) return null;
        const ab = await resp.arrayBuffer();
        const decoded = await this.ctx!.decodeAudioData(ab);
        this.sampleCache.set(entry.midi, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.sampleInflight.delete(entry.midi);
      }
    })();

    this.sampleInflight.set(entry.midi, task);
    return task;
  }

  private startProgressivePreload() {
    if (this.preloadingStarted) return;
    this.preloadingStarted = true;
    this.notifySampleStatus('loading');

    const tier1 = SALAMANDER_SAMPLES.filter((s) => s.priority === 1);
    const tier2 = SALAMANDER_SAMPLES.filter((s) => s.priority === 2);

    const run = async () => {
      // Load Tier 1 anchor samples 1-by-1 so audio/UI thread never spikes
      for (let i = 0; i < tier1.length; i++) {
        await this.fetchAndCacheSample(tier1[i]);
        if (i === 0 && this.sampleCache.size > 0 && !this.samplerLoaded) {
          this.samplerLoaded = true;
          this.notifySampleStatus('loaded');
        }
        await new Promise((r) => setTimeout(r, 16));
      }
      if (this.sampleCache.size > 0) {
        this.samplerLoaded = true;
        this.notifySampleStatus('loaded');
      } else {
        this.samplerFailed = true;
        this.notifySampleStatus('synth');
      }

      // Gently preload Tier 2 full 88-key multisamples 1-by-1 spaced 110ms apart
      for (let i = 0; i < tier2.length; i++) {
        await new Promise((r) => setTimeout(r, 110));
        await this.fetchAndCacheSample(tier2[i]);
      }
    };

    void run();
  }

  public async ensureStarted(): Promise<void> {
    this.ensureAudioSync();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public updateEffects(next: SoundEffectsSettings) {
    this.settings = { ...next };
    if (!this.ctx || !this.graphReady) return;
    const t = this.ctx.currentTime;

    this.masterGain?.gain.setTargetAtTime(next.volume, t, 0.015);
    this.mainFilter?.frequency.setTargetAtTime(next.filterCutoff, t, 0.02);
    this.mainFilter?.Q.setTargetAtTime(next.filterResonance, t, 0.02);
    this.eqLow?.gain.setTargetAtTime(next.bassDb, t, 0.02);
    this.eqMid?.gain.setTargetAtTime(next.midDb, t, 0.02);
    this.eqHigh?.gain.setTargetAtTime(next.trebleDb, t, 0.02);
    this.polyCompressor?.threshold.setTargetAtTime(next.compThreshold, t, 0.02);

    this.distWetGain?.gain.setTargetAtTime(next.distortion * 0.45, t, 0.02);
    this.chorusWetGain?.gain.setTargetAtTime(next.chorus * 0.55, t, 0.02);
    this.flangerWetGain?.gain.setTargetAtTime(next.flanger * 0.5, t, 0.02);
    this.phaserWetGain?.gain.setTargetAtTime(next.phaser * 0.55, t, 0.02);
    this.delayWetGain?.gain.setTargetAtTime(next.delay * 0.55, t, 0.02);
    this.studioRevWetGain?.gain.setTargetAtTime(next.studioReverb * 0.45, t, 0.025);
    this.hallRevWetGain?.gain.setTargetAtTime(next.hallReverb * 0.55, t, 0.025);
  }

  public setPedals(next: PedalState) {
    const prev = this.pedals;
    this.pedals = { ...next };

    if (!prev.sostenuto && next.sostenuto) {
      this.sostenutoCapturedKeys.clear();
      for (const [slotKey, slot] of this.activeSlots.entries()) {
        if (slot.isHeld) {
          this.sostenutoCapturedKeys.add(slotKey);
        }
      }
    }

    if (prev.sostenuto && !next.sostenuto) {
      for (const slotKey of Array.from(this.sostenutoCapturedKeys)) {
        const slot = this.activeSlots.get(slotKey);
        if (slot && !slot.isHeld && next.damper < 0.25) {
          slot.releaseFn();
          this.activeSlots.delete(slotKey);
        }
      }
      this.sostenutoCapturedKeys.clear();
    }

    if (prev.damper >= 0.25 && next.damper < 0.25) {
      for (const [slotKey, slot] of this.activeSlots.entries()) {
        const keptBySostenuto = next.sostenuto && this.sostenutoCapturedKeys.has(slotKey);
        if (!slot.isHeld && !keptBySostenuto) {
          slot.releaseFn();
          this.activeSlots.delete(slotKey);
        }
      }
    }
  }

  private findNearestCachedSample(targetMidi: number): { baseMidi: number; buffer: AudioBuffer } | null {
    if (this.sampleCache.size === 0) return null;
    let bestMidi = -1;
    let bestDist = Infinity;
    for (const cachedMidi of this.sampleCache.keys()) {
      const dist = Math.abs(cachedMidi - targetMidi);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = cachedMidi;
      }
    }
    if (bestMidi === -1) return null;
    return { baseMidi: bestMidi, buffer: this.sampleCache.get(bestMidi)! };
  }

  public noteOn(
    rawMidi: number,
    velocity = 0.8,
    voice: InstrumentVoice = 'grand',
    slotPrefix = 'main',
    panOverride?: number,
    trackGainScale = 1
  ) {
    this.ensureAudioSync();
    if (!this.ctx || !this.inputBus) {
      this.droppedAudioCallbacks += 1;
      return;
    }

    const shiftedMidi = Math.max(
      21,
      Math.min(108, rawMidi + this.settings.transpose + this.settings.octaveShift * 12)
    );
    const slotKey = `${slotPrefix}:${rawMidi}:${voice}`;

    const existing = this.activeSlots.get(slotKey);
    if (existing) {
      existing.releaseFn(0.025);
      this.activeSlots.delete(slotKey);
    }

    if (this.activeSlots.size >= MAX_POLYPHONY) {
      const firstKey = this.activeSlots.keys().next().value;
      if (firstKey) {
        this.activeSlots.get(firstKey)?.releaseFn(0.04);
        this.activeSlots.delete(firstKey);
      }
    }

    // Dynamic polyphony headroom scaling prevents summing distortion on 10–20 note chords
    const polyScale = 1 / Math.sqrt(Math.max(1, (this.activeSlots.size + 1) / 4.5));
    const softFactor = this.pedals.soft ? 0.68 : 1.0;
    const vel = Math.max(0.07, Math.min(1, velocity * softFactor * trackGainScale * polyScale));
    const freq = midiToFreqWithCents(shiftedMidi, this.settings.pitchCents);

    if ((voice === 'grand' || voice === 'concert_grand') && this.sampleCache.size > 0) {
      const nearest = this.findNearestCachedSample(shiftedMidi);
      if (nearest) {
        const releaseFn = this.triggerSampledPiano(
          shiftedMidi,
          nearest.baseMidi,
          nearest.buffer,
          vel,
          voice === 'concert_grand',
          panOverride
        );
        this.activeSlots.set(slotKey, {
          midi: rawMidi,
          playedMidi: shiftedMidi,
          voice,
          isHeld: true,
          releaseFn,
        });
        return;
      }
    }

    const releaseFn = this.triggerNativeInstrument(shiftedMidi, freq, vel, voice, panOverride);
    this.activeSlots.set(slotKey, {
      midi: rawMidi,
      playedMidi: shiftedMidi,
      voice,
      isHeld: true,
      releaseFn,
    });
  }

  public noteOff(rawMidi: number, voice: InstrumentVoice = 'grand', slotPrefix = 'main') {
    const slotKey = `${slotPrefix}:${rawMidi}:${voice}`;
    const slot = this.activeSlots.get(slotKey);
    if (!slot) return;
    slot.isHeld = false;

    if (voice === 'drums') {
      this.activeSlots.delete(slotKey);
      return;
    }

    if (this.pedals.sostenuto && this.sostenutoCapturedKeys.has(slotKey)) {
      return;
    }

    if (this.pedals.damper >= 0.7) {
      return;
    }

    if (this.pedals.damper >= 0.25) {
      slot.releaseFn(1.3);
      this.activeSlots.delete(slotKey);
      return;
    }

    slot.releaseFn();
    this.activeSlots.delete(slotKey);
  }

  public panicStopAll() {
    for (const [, slot] of this.activeSlots.entries()) {
      slot.releaseFn(0.04);
    }
    this.activeSlots.clear();
    this.sostenutoCapturedKeys.clear();
  }

  public playMetronomeClick(accent: boolean) {
    this.ensureAudioSync();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1560 : 1020, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 780 : 510, now + 0.026);
    g.gain.setValueAtTime(accent ? 0.24 : 0.13, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.onended = () => {
      g.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public getVisualizers(): { wave: Float32Array | null; fft: Float32Array | null } {
    if (!this.waveAnalyser || !this.fftAnalyser || !this.waveArray || !this.fftArray) {
      return { wave: null, fft: null };
    }
    this.waveAnalyser.getFloatTimeDomainData(this.waveArray);
    this.fftAnalyser.getFloatFrequencyData(this.fftArray);
    return { wave: this.waveArray, fft: this.fftArray };
  }

  public getPerformanceMetrics(): EnginePerformanceMetrics {
    const baseMs = this.ctx && typeof this.ctx.baseLatency === 'number'
      ? Math.round(this.ctx.baseLatency * 10000) / 10
      : 0;
    const outMs =
      this.ctx && typeof (this.ctx as AudioContext & { outputLatency?: number }).outputLatency === 'number'
        ? Math.round(((this.ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0) * 10000) / 10
        : 0;

    return {
      audioState: this.ctx?.state ?? 'uninitialized',
      sampleRate: this.ctx?.sampleRate ?? 0,
      baseLatencyMs: baseMs,
      outputLatencyMs: outMs,
      activeVoices: this.activeSlots.size,
      cachedSampleCount: this.sampleCache.size,
      workletActive: this.workletLoaded,
      peakOutputLevel: Math.round(this.peakOutputLevel * 1000) / 1000,
      droppedAudioCallbacks: this.droppedAudioCallbacks,
    };
  }

  private triggerSampledPiano(
    targetMidi: number,
    baseMidi: number,
    buffer: AudioBuffer,
    vel: number,
    isConcert: boolean,
    panOverride?: number
  ): (customReleaseSec?: number) => void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const semitoneDiff = targetMidi - baseMidi + this.settings.pitchCents / 100;
    src.playbackRate.setValueAtTime(Math.pow(2, semitoneDiff / 12), now);

    // Velocity-layered tone filter (simulates soft felt vs bright fortissimo hammer)
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    const softScale = this.pedals.soft ? 0.65 : 1.0;
    const cutoff = Math.min(16000, (1200 + vel * (isConcert ? 11500 : 8800)) * softScale);
    toneFilter.frequency.setValueAtTime(cutoff, now);

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(Math.min(1.05, vel * (isConcert ? 1.06 : 0.96)), now + 0.004);

    const panner = ctx.createStereoPanner();
    const stereoAmt = this.settings.stereoWidth;
    const autoPan = Math.max(-0.55, Math.min(0.55, ((targetMidi - 60) / 42) * 0.5 * stereoAmt));
    panner.pan.setValueAtTime(panOverride !== undefined ? panOverride : autoPan, now);

    src.connect(toneFilter);
    toneFilter.connect(voiceGain);
    voiceGain.connect(panner);
    panner.connect(this.inputBus!);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      try {
        src.disconnect();
        toneFilter.disconnect();
        voiceGain.disconnect();
        panner.disconnect();
      } catch {
        // ignore
      }
    };

    src.onended = cleanup;
    src.start(now);

    let released = false;
    return (customReleaseSec?: number) => {
      if (released) return;
      released = true;
      const rel = customReleaseSec ?? 0.28;
      const t = ctx.currentTime;
      try {
        voiceGain.gain.cancelScheduledValues(t);
        const cur = Math.max(0.0001, voiceGain.gain.value);
        voiceGain.gain.setValueAtTime(cur, t);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
        src.stop(t + rel + 0.03);
      } catch {
        cleanup();
      }
    };
  }

  private triggerNativeInstrument(
    midi: number,
    freq: number,
    vel: number,
    voice: InstrumentVoice,
    panOverride?: number
  ): (customReleaseSec?: number) => void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    if (voice === 'drums') {
      return this.triggerDrumHit(ctx, now, midi, vel);
    }

    const voiceGain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    const autoPan = Math.max(-0.55, Math.min(0.55, ((midi - 60) / 42) * 0.5 * this.settings.stereoWidth));
    panner.pan.setValueAtTime(panOverride !== undefined ? panOverride : autoPan, now);

    voiceGain.connect(panner);
    panner.connect(this.inputBus!);

    const oscs: OscillatorNode[] = [];
    const nodes: AudioNode[] = [voiceGain, panner];
    const sharedDisconnects: Array<() => void> = [];
    let released = false;
    const pitchDecay = Math.max(0.32, Math.min(1.65, 60 / Math.max(22, midi)));
    let defaultRelease = 0.24;

    if (voice === 'grand' || voice === 'concert_grand' || voice === 'upright') {
      const isUpright = voice === 'upright';
      const isConcert = voice === 'concert_grand';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const softCut = this.pedals.soft ? 0.7 : 1.0;
      const brightMult = (isUpright ? 2.4 + vel * 3.2 : isConcert ? 4.2 + vel * 6.8 : 3.4 + vel * 5.8) * softCut;
      filter.frequency.setValueAtTime(Math.min(14000, freq * brightMult), now);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(220, freq * (isUpright ? 1.25 : 1.55)),
        now + 1.8 * pitchDecay
      );
      filter.connect(voiceGain);
      nodes.push(filter);

      const partials: Array<{ ratio: number; type: OscillatorType; amp: number; detune?: number }> = [
        { ratio: 1, type: 'triangle', amp: 0.58 },
        { ratio: 1, type: 'sawtooth', amp: isUpright ? 0.12 : 0.18, detune: isUpright ? -4.2 : -1.6 },
        { ratio: 2, type: 'sine', amp: isUpright ? 0.19 : 0.27, detune: 1.4 },
        { ratio: 3, type: 'sine', amp: isConcert ? 0.14 : 0.1 },
      ];
      partials.forEach((p) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = p.type;
        osc.frequency.setValueAtTime(freq * p.ratio, now);
        if (p.detune) osc.detune.setValueAtTime(p.detune, now);
        g.gain.setValueAtTime(p.amp * vel * 0.44, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscs.push(osc);
        nodes.push(g);
      });

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.86 * vel, now + 0.005);
      voiceGain.gain.exponentialRampToValueAtTime(0.28 * vel, now + 0.34 * pitchDecay);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + 4.4 * pitchDecay);
      defaultRelease = isUpright ? 0.28 : 0.24;
    } else if (voice === 'electric' || voice === 'rhodes' || voice === 'wurlitzer') {
      const isRhodes = voice === 'rhodes';
      const isWurli = voice === 'wurlitzer';
      const carrier = ctx.createOscillator();
      const modulator = ctx.createOscillator();
      const modGain = ctx.createGain();

      carrier.type = isWurli ? 'triangle' : 'sine';
      carrier.frequency.setValueAtTime(freq, now);
      modulator.type = 'sine';
      modulator.frequency.setValueAtTime(freq * (isWurli ? 5.5 : isRhodes ? 4 : 7), now);
      modGain.gain.setValueAtTime(freq * (isWurli ? 1.5 : isRhodes ? 0.85 : 2.1) * vel, now);
      modGain.gain.exponentialRampToValueAtTime(1, now + (isRhodes ? 0.32 : 0.22));
      modulator.connect(modGain);
      modGain.connect(carrier.frequency);

      const coreGain = ctx.createGain();
      coreGain.gain.setValueAtTime(0.45 * vel, now);
      carrier.connect(coreGain);

      if ((isRhodes || isWurli) && this.tremoloLfo) {
        const tremGain = ctx.createGain();
        tremGain.gain.value = 1;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = isWurli ? 0.18 : 0.14;
        this.tremoloLfo.connect(lfoDepth);
        lfoDepth.connect(tremGain.gain);
        sharedDisconnects.push(() => {
          try {
            this.tremoloLfo?.disconnect(lfoDepth);
          } catch {
            // ignore
          }
        });
        coreGain.connect(tremGain);
        tremGain.connect(voiceGain);
        nodes.push(tremGain, lfoDepth);
      } else {
        coreGain.connect(voiceGain);
      }

      carrier.start(now);
      modulator.start(now);
      oscs.push(carrier, modulator);
      nodes.push(modGain, coreGain);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.8 * vel, now + 0.007);
      voiceGain.gain.exponentialRampToValueAtTime(0.001, now + (isWurli ? 2.6 : 3.5) * pitchDecay);
      defaultRelease = 0.3;
    } else if (voice === 'synth') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(Math.min(10000, freq * 7.5), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(300, freq * 1.8), now + 0.55);
      filter.connect(voiceGain);
      nodes.push(filter);

      [-7, 0, 7].forEach((det) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(det, now);
        g.gain.setValueAtTime(0.14 * vel, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscs.push(osc);
        nodes.push(g);
      });

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.75 * vel, now + 0.012);
      voiceGain.gain.exponentialRampToValueAtTime(0.32 * vel, now + 0.45);
      defaultRelease = 0.34;
    } else if (voice === 'brass') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(320, freq * 1.3), now);
      filter.frequency.linearRampToValueAtTime(Math.min(7200, freq * 5.2), now + 0.14);
      filter.connect(voiceGain);
      nodes.push(filter);

      [-6, 0, 6].forEach((det) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(det, now);
        g.gain.setValueAtTime(0.16 * vel, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscs.push(osc);
        nodes.push(g);
      });

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.78 * vel, now + 0.08);
      defaultRelease = 0.22;
    } else if (voice === 'organ') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(9200, freq * 6.5), now);
      filter.connect(voiceGain);
      nodes.push(filter);

      [
        { r: 0.5, a: 0.24, t: 'sine' as OscillatorType },
        { r: 1, a: 0.34, t: 'triangle' as OscillatorType },
        { r: 2, a: 0.22, t: 'sine' as OscillatorType },
        { r: 3, a: 0.12, t: 'sine' as OscillatorType },
      ].forEach((d) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = d.t;
        osc.frequency.setValueAtTime(freq * d.r, now);
        g.gain.setValueAtTime(d.a * vel * 0.42, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscs.push(osc);
        nodes.push(g);
      });

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.74 * vel, now + 0.025);
      defaultRelease = 0.14;
    } else if (voice === 'harpsichord') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(Math.min(9500, freq * 3.8), now);
      filter.Q.value = 0.9;
      filter.connect(voiceGain);
      nodes.push(filter);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(freq * 2, now);
      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      g1.gain.setValueAtTime(0.34 * vel, now);
      g2.gain.setValueAtTime(0.14 * vel, now);
      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(filter);
      g2.connect(filter);
      osc1.start(now);
      osc2.start(now);
      oscs.push(osc1, osc2);
      nodes.push(g1, g2);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.8 * vel, now + 0.004);
      voiceGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8 * pitchDecay);
      defaultRelease = 0.18;
    } else if (voice === 'strings' || voice === 'violin' || voice === 'cello') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(280, freq * (voice === 'cello' ? 1.6 : 1.9)), now);
      filter.frequency.linearRampToValueAtTime(Math.min(7800, freq * (voice === 'cello' ? 3.4 : 5.2)), now + 0.35);
      filter.connect(voiceGain);
      nodes.push(filter);

      const detunes = voice === 'strings' ? [-9, 0, 9] : [-3, 3];
      const vibGain = ctx.createGain();
      vibGain.gain.value = voice === 'strings' ? 3.5 : 7.5;
      if (this.vibratoLfo) {
        this.vibratoLfo.connect(vibGain);
        sharedDisconnects.push(() => {
          try {
            this.vibratoLfo?.disconnect(vibGain);
          } catch {
            // ignore
          }
        });
      }
      nodes.push(vibGain);

      detunes.forEach((d, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(voice === 'cello' ? freq * 0.5 : freq, now);
        osc.detune.setValueAtTime(d, now);
        vibGain.connect(osc.detune);
        g.gain.setValueAtTime((voice === 'strings' ? 0.13 : 0.18) * vel, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscs.push(osc);
        nodes.push(g);
      });

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.75 * vel, now + (voice === 'strings' ? 0.2 : 0.12));
      defaultRelease = voice === 'strings' ? 0.55 : 0.38;
    } else if (voice === 'guitar') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(8200, freq * 5.8), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(250, freq * 1.3), now + 0.9);
      filter.connect(voiceGain);
      nodes.push(filter);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, now);
      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      g1.gain.setValueAtTime(0.42 * vel, now);
      g2.gain.setValueAtTime(0.18 * vel, now);
      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(filter);
      g2.connect(filter);
      osc1.start(now);
      osc2.start(now);
      oscs.push(osc1, osc2);
      nodes.push(g1, g2);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.82 * vel, now + 0.005);
      voiceGain.gain.exponentialRampToValueAtTime(0.001, now + 2.4 * pitchDecay);
      defaultRelease = 0.25;
    } else if (voice === 'bass') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(2800, freq * 4.5), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 1.4), now + 0.45);
      filter.connect(voiceGain);
      nodes.push(filter);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, now);
      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      g1.gain.setValueAtTime(0.55 * vel, now);
      g2.gain.setValueAtTime(0.22 * vel, now);
      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(filter);
      g2.connect(filter);
      osc1.start(now);
      osc2.start(now);
      oscs.push(osc1, osc2);
      nodes.push(g1, g2);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.88 * vel, now + 0.007);
      voiceGain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
      defaultRelease = 0.2;
    } else if (voice === 'flute') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, now);
      const vibG = ctx.createGain();
      vibG.gain.value = 6.0;
      if (this.vibratoLfo) {
        this.vibratoLfo.connect(vibG);
        sharedDisconnects.push(() => {
          try {
            this.vibratoLfo?.disconnect(vibG);
          } catch {
            // ignore
          }
        });
      }
      vibG.connect(osc.detune);
      vibG.connect(overtone.detune);
      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      g1.gain.setValueAtTime(0.45 * vel, now);
      g2.gain.setValueAtTime(0.11 * vel, now);
      osc.connect(g1);
      overtone.connect(g2);
      g1.connect(voiceGain);
      g2.connect(voiceGain);
      osc.start(now);
      overtone.start(now);
      oscs.push(osc, overtone);
      nodes.push(vibG, g1, g2);

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.76 * vel, now + 0.07);
      defaultRelease = 0.24;
    } else {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(450, freq * 2.2), now);
      filter.frequency.linearRampToValueAtTime(Math.min(8200, freq * 6.0), now + 1.2);
      filter.connect(voiceGain);
      nodes.push(filter);

      [
        { ratio: 1, det: -8, amp: 0.22 },
        { ratio: 1, det: 8, amp: 0.22 },
        { ratio: 2, det: 4, amp: 0.14 },
      ].forEach((p) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * p.ratio, now);
        osc.detune.setValueAtTime(p.det, now);
        g.gain.setValueAtTime(p.amp * vel, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscs.push(osc);
        nodes.push(g);
      });

      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.72 * vel, now + 0.35);
      defaultRelease = 0.9;
    }

    let disposed = false;
    const disposeVoice = () => {
      if (disposed) return;
      disposed = true;
      sharedDisconnects.forEach((fn) => fn());
      nodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      });
    };

    if (oscs[0]) {
      oscs[0].onended = disposeVoice;
    }

    return (customReleaseSec?: number) => {
      if (released) return;
      released = true;
      const rel = customReleaseSec ?? defaultRelease;
      const t = ctx.currentTime;
      try {
        voiceGain.gain.cancelScheduledValues(t);
        const cur = Math.max(0.0001, voiceGain.gain.value);
        voiceGain.gain.setValueAtTime(cur, t);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
        oscs.forEach((o) => {
          try {
            o.stop(t + rel + 0.03);
          } catch {
            // ignore
          }
        });
      } catch {
        disposeVoice();
      }
    };
  }

  private triggerDrumHit(ctx: AudioContext, now: number, midi: number, vel: number): () => void {
    const piece = midi % 12;
    const out = ctx.createGain();
    out.gain.value = 0.85 * vel;
    out.connect(this.inputBus!);

    const cleanOut = () => {
      try {
        out.disconnect();
      } catch {
        // ignore
      }
    };

    if (piece === 0 || piece === 1) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(piece === 0 ? 145 : 170, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
      g.gain.setValueAtTime(1.0, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g);
      g.connect(out);
      osc.onended = () => {
        g.disconnect();
        cleanOut();
      };
      osc.start(now);
      osc.stop(now + 0.38);
    } else if (piece === 2 || piece === 3 || piece === 4) {
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.22), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.055));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = piece === 3 ? 1200 : 750;
      src.connect(filter);
      filter.connect(out);
      src.onended = () => {
        filter.disconnect();
        cleanOut();
      };
      src.start(now);

      if (piece === 2) {
        const body = ctx.createOscillator();
        const bg = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(195, now);
        body.frequency.exponentialRampToValueAtTime(95, now + 0.08);
        bg.gain.setValueAtTime(0.6, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        body.connect(bg);
        bg.connect(out);
        body.onended = () => bg.disconnect();
        body.start(now);
        body.stop(now + 0.16);
      }
    } else if (piece === 6 || piece === 8 || piece === 10) {
      const dur = piece === 10 ? 0.45 : 0.08;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * (dur * 0.35)));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = piece === 10 ? 4500 : 6800;
      src.connect(hp);
      hp.connect(out);
      src.onended = () => {
        hp.disconnect();
        cleanOut();
      };
      src.start(now);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const baseFreq = piece === 5 ? 110 : piece === 7 ? 145 : piece === 9 ? 190 : 320;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * 1.4, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.11);
      g.gain.setValueAtTime(0.75, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(out);
      osc.onended = () => {
        g.disconnect();
        cleanOut();
      };
      osc.start(now);
      osc.stop(now + 0.3);
    }

    return () => {
      // auto-cleaned via onended
    };
  }
}

export const pianoEngine = new StudioPianoEngine();
