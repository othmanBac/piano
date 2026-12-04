import { pianoEngine } from './pianoEngine';
import { DEFAULT_GUITAR_EFFECTS, midiToFrequency } from '../data/guitarTheory';
import { GuitarAmpModel, GuitarEffectsSettings, GuitarType } from '../types/guitar';

function createTubeCurve(drive: number, asymmetric = false): Float32Array<ArrayBuffer> {
  const n = 512;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const k = 1 + drive * 28;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    if (asymmetric) {
      curve[i] = x >= 0 ? Math.tanh(x * k * 1.15) : Math.tanh(x * k * 0.85) * 0.92;
    } else {
      curve[i] = Math.tanh(x * k) / Math.tanh(k);
    }
  }
  return curve;
}

function createReverbImpulse(ctx: BaseAudioContext, sec: number, decay: number): AudioBuffer {
  const len = Math.max(1024, Math.floor(ctx.sampleRate * sec));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.getChannelData(1);
  let s0 = 0x13579bdf;
  let s1 = 0x2468ace1;
  const expStep = Math.exp((-decay * 2.4) / len);
  let env = 1.0;
  for (let i = 0; i < len; i++) {
    s0 ^= s0 << 13;
    s0 ^= s0 >>> 17;
    s0 ^= s0 << 5;
    s1 ^= s1 << 13;
    s1 ^= s1 >>> 17;
    s1 ^= s1 << 5;
    const damp = i < 320 ? i / 320 : 1;
    ch0[i] = (s0 / 2147483648) * env * damp;
    ch1[i] = (s1 / 2147483648) * env * damp;
    env *= expStep;
  }
  return buf;
}

/**
 * Physical Karplus-Strong plucked string synthesis with pick-position comb notch,
 * stiffness damping, and body/pickup tonal shaping. Runs in <1ms and caches per note/type.
 */
export function synthesizeGuitarPluckData(
  sampleRate: number,
  midi: number,
  guitarType: GuitarType,
  velocity: number
): Float32Array<ArrayBuffer> {
  const effectiveMidi =
    guitarType === 'bass' ? Math.max(24, midi - 12) : Math.max(28, Math.min(96, midi));
  const freq = midiToFrequency(effectiveMidi, 0);
  const durationSec =
    guitarType === 'bass'
      ? 2.4
      : guitarType === 'electric'
      ? 2.8
      : guitarType === 'classical'
      ? 2.2
      : 2.6;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(new ArrayBuffer(totalSamples * 4));

  const periodFloat = Math.max(8, sampleRate / freq);
  const N = Math.floor(periodFloat);
  const frac = periodFloat - N;

  const ring = new Float32Array(N + 2);
  let seed = (effectiveMidi * 73856093) ^ (guitarType.length * 19349663) ^ 0x5f3759df;

  // Pick position comb distance (fractional string position)
  const pickPos =
    guitarType === 'classical'
      ? 0.22
      : guitarType === 'electric'
      ? 0.14
      : guitarType === 'bass'
      ? 0.25
      : 0.16;
  const pickDelay = Math.max(1, Math.floor(N * pickPos));

  const rawNoise = new Float32Array(N + 2);
  let lpPrev = 0;
  const exciterWarmth =
    guitarType === 'classical'
      ? 0.42
      : guitarType === 'bass'
      ? 0.34
      : guitarType === 'electric'
      ? 0.78
      : 0.72;

  for (let i = 0; i < N + 2; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const white = seed / 2147483648;
    lpPrev = lpPrev + exciterWarmth * (white - lpPrev);
    rawNoise[i] = lpPrev;
  }

  for (let i = 0; i < N + 2; i++) {
    const delayed = i >= pickDelay ? rawNoise[i - pickDelay] : 0;
    // Subtract delayed excitation for natural pick-position harmonic comb
    ring[i] = (rawNoise[i] - 0.68 * delayed) * (0.62 + velocity * 0.45);
  }

  // Loop damping & brightness coefficient
  const damp =
    guitarType === 'classical'
      ? 0.9928 - Math.min(0.006, freq * 0.000011)
      : guitarType === 'bass'
      ? 0.9942 - Math.min(0.004, freq * 0.00001)
      : guitarType === 'electric'
      ? 0.9972 - Math.min(0.003, freq * 0.000005)
      : 0.9956 - Math.min(0.004, freq * 0.000008);

  const brightBlend =
    guitarType === 'classical'
      ? 0.36
      : guitarType === 'bass'
      ? 0.28
      : guitarType === 'electric'
      ? 0.56
      : 0.5;

  let idx = 0;
  let prevSample = 0;
  let dcX = 0;
  let dcY = 0;
  const attackSamples = Math.max(16, Math.floor(sampleRate * (guitarType === 'classical' ? 0.006 : 0.0025)));
  const fadeOutStart = Math.floor(totalSamples * 0.8);
  const fadeOutLen = Math.max(1, totalSamples - fadeOutStart);

  for (let i = 0; i < totalSamples; i++) {
    const nextIdx = idx + 1 >= N ? 0 : idx + 1;
    // Fractional delay linear interpolation + two-point lowpass string damping
    const cur = ring[idx] * (1 - frac) + ring[nextIdx] * frac;
    const filtered = damp * (brightBlend * cur + (1 - brightBlend) * prevSample);
    prevSample = cur;
    ring[idx] = filtered;
    idx = nextIdx;

    // DC blocker
    const dc = filtered - dcX + 0.995 * dcY;
    dcX = filtered;
    dcY = dc;

    let env = 1;
    if (i < attackSamples) env = i / attackSamples;
    else if (i > fadeOutStart) env = 1 - (i - fadeOutStart) / fadeOutLen;

    out[i] = Math.max(-0.98, Math.min(0.98, dc * env * 1.45));
  }

  return out;
}

const MAX_BUFFER_CACHE = 180;

class StudioGuitarEngine {
  private graphReady = false;
  private bufferCache = new Map<string, AudioBuffer>();
  private settings: GuitarEffectsSettings = { ...DEFAULT_GUITAR_EFFECTS };

  // Dedicated Guitar DSP Signal Chain (reuses pianoEngine's single AudioContext!)
  private inputBus: GainNode | null = null;
  private wahFilter: BiquadFilterNode | null = null;
  private wahLfo: OscillatorNode | null = null;
  private wahLfoGain: GainNode | null = null;

  private cleanBypassGain: GainNode | null = null;
  private overdriveShaper: WaveShaperNode | null = null;
  private overdriveGain: GainNode | null = null;
  private distPreBoost: BiquadFilterNode | null = null;
  private distShaper: WaveShaperNode | null = null;
  private distGain: GainNode | null = null;

  private ampLowFilter: BiquadFilterNode | null = null;
  private ampMidFilter: BiquadFilterNode | null = null;
  private ampCabFilter: BiquadFilterNode | null = null;

  private dryBus: GainNode | null = null;
  private phaserFilters: BiquadFilterNode[] = [];
  private phaserWet: GainNode | null = null;
  private phaserLfo: OscillatorNode | null = null;

  private chorusDelay: DelayNode | null = null;
  private chorusWet: GainNode | null = null;
  private chorusLfo: OscillatorNode | null = null;

  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWet: GainNode | null = null;

  private reverbConvolver: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;

  private limiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private waveArray: Float32Array<ArrayBuffer> | null = null;

  private ensureGraph(): AudioContext {
    const ctx = pianoEngine.getAudioContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (this.graphReady) return ctx;
    this.graphReady = true;

    this.inputBus = ctx.createGain();
    this.inputBus.gain.value = 1;

    // 1. Wah Filter (resonant sweepable bandpass blended cleanly)
    this.wahFilter = ctx.createBiquadFilter();
    this.wahFilter.type = 'peaking';
    this.wahFilter.frequency.value = 900;
    this.wahFilter.Q.value = 2.8;
    this.wahFilter.gain.value = 0;

    this.wahLfo = ctx.createOscillator();
    this.wahLfo.frequency.value = 2.4;
    this.wahLfoGain = ctx.createGain();
    this.wahLfoGain.gain.value = 0;
    this.wahLfo.connect(this.wahLfoGain);
    this.wahLfoGain.connect(this.wahFilter.frequency);
    this.wahLfo.start();

    // 2. Drive Stage (Clean / Overdrive / Distortion parallel split into Amp)
    this.cleanBypassGain = ctx.createGain();
    this.overdriveShaper = ctx.createWaveShaper();
    this.overdriveShaper.curve = createTubeCurve(0.45, true);
    this.overdriveShaper.oversample = '2x';
    this.overdriveGain = ctx.createGain();

    this.distPreBoost = ctx.createBiquadFilter();
    this.distPreBoost.type = 'peaking';
    this.distPreBoost.frequency.value = 1200;
    this.distPreBoost.Q.value = 0.9;
    this.distPreBoost.gain.value = 6;
    this.distShaper = ctx.createWaveShaper();
    this.distShaper.curve = createTubeCurve(0.88, false);
    this.distShaper.oversample = '2x';
    this.distGain = ctx.createGain();

    // 3. Amp Cabinet Simulator
    this.ampLowFilter = ctx.createBiquadFilter();
    this.ampLowFilter.type = 'lowshelf';
    this.ampLowFilter.frequency.value = 180;

    this.ampMidFilter = ctx.createBiquadFilter();
    this.ampMidFilter.type = 'peaking';
    this.ampMidFilter.frequency.value = 1100;
    this.ampMidFilter.Q.value = 0.85;

    this.ampCabFilter = ctx.createBiquadFilter();
    this.ampCabFilter.type = 'lowpass';
    this.ampCabFilter.frequency.value = 6200;
    this.ampCabFilter.Q.value = 0.7;

    // 4. Modulation + Time FX Buses
    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 1;

    // Phaser (4 cascaded allpass)
    this.phaserLfo = ctx.createOscillator();
    this.phaserLfo.frequency.value = 0.65;
    this.phaserLfo.start();
    const phaserLfoGain = ctx.createGain();
    phaserLfoGain.gain.value = 480;
    this.phaserLfo.connect(phaserLfoGain);

    this.phaserFilters = [0, 1, 2, 3].map((i) => {
      const f = ctx.createBiquadFilter();
      f.type = 'allpass';
      f.frequency.value = 450 + i * 320;
      phaserLfoGain.connect(f.frequency);
      return f;
    });
    for (let i = 0; i < this.phaserFilters.length - 1; i++) {
      this.phaserFilters[i].connect(this.phaserFilters[i + 1]);
    }
    this.phaserWet = ctx.createGain();

    // Chorus
    this.chorusDelay = ctx.createDelay(0.05);
    this.chorusDelay.delayTime.value = 0.017;
    this.chorusLfo = ctx.createOscillator();
    this.chorusLfo.frequency.value = 1.4;
    const chorusMod = ctx.createGain();
    chorusMod.gain.value = 0.0045;
    this.chorusLfo.connect(chorusMod);
    chorusMod.connect(this.chorusDelay.delayTime);
    this.chorusLfo.start();
    this.chorusWet = ctx.createGain();

    // Delay
    this.delayNode = ctx.createDelay(1.2);
    this.delayNode.delayTime.value = 0.29;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.32;
    const delayDamp = ctx.createBiquadFilter();
    delayDamp.type = 'lowpass';
    delayDamp.frequency.value = 3200;
    this.delayWet = ctx.createGain();

    // Reverb
    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = createReverbImpulse(ctx, 2.2, 2.6);
    this.reverbWet = ctx.createGain();

    // Output Stage
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -10;
    this.limiter.ratio.value = 4;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.14;

    this.masterGain = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.waveArray = new Float32Array(new ArrayBuffer(this.analyser.frequencyBinCount * 4));

    // Wire graph
    this.inputBus.connect(this.wahFilter);

    this.wahFilter.connect(this.cleanBypassGain);
    this.cleanBypassGain.connect(this.ampLowFilter);

    this.wahFilter.connect(this.overdriveShaper);
    this.overdriveShaper.connect(this.overdriveGain);
    this.overdriveGain.connect(this.ampLowFilter);

    this.wahFilter.connect(this.distPreBoost);
    this.distPreBoost.connect(this.distShaper);
    this.distShaper.connect(this.distGain);
    this.distGain.connect(this.ampLowFilter);

    this.ampLowFilter.connect(this.ampMidFilter);
    this.ampMidFilter.connect(this.ampCabFilter);

    this.ampCabFilter.connect(this.dryBus);
    this.dryBus.connect(this.limiter);

    this.ampCabFilter.connect(this.phaserFilters[0]);
    this.phaserFilters[this.phaserFilters.length - 1].connect(this.phaserWet);
    this.phaserWet.connect(this.limiter);

    this.ampCabFilter.connect(this.chorusDelay);
    this.chorusDelay.connect(this.chorusWet);
    this.chorusWet.connect(this.limiter);

    this.ampCabFilter.connect(this.delayNode);
    this.delayNode.connect(delayDamp);
    delayDamp.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayNode.connect(this.delayWet);
    this.delayWet.connect(this.limiter);

    this.ampCabFilter.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbWet);
    this.reverbWet.connect(this.limiter);

    this.limiter.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.applySettings();
    return ctx;
  }

  public updateEffects(next: GuitarEffectsSettings) {
    this.settings = { ...next };
    if (this.graphReady) {
      this.applySettings();
    }
  }

  private applyAmpProfile(model: GuitarAmpModel, enabled: boolean, intensity: number, t: number) {
    if (!this.ampLowFilter || !this.ampMidFilter || !this.ampCabFilter) return;
    if (!enabled) {
      this.ampLowFilter.gain.setTargetAtTime(0, t, 0.02);
      this.ampMidFilter.gain.setTargetAtTime(0, t, 0.02);
      this.ampCabFilter.frequency.setTargetAtTime(14000, t, 0.02);
      return;
    }

    const amt = 0.4 + intensity * 0.8;
    switch (model) {
      case 'twin_clean':
        this.ampLowFilter.gain.setTargetAtTime(2.5 * amt, t, 0.02);
        this.ampMidFilter.gain.setTargetAtTime(-1.5 * amt, t, 0.02);
        this.ampCabFilter.frequency.setTargetAtTime(7800, t, 0.02);
        break;
      case 'british_crunch':
        this.ampLowFilter.gain.setTargetAtTime(1.5 * amt, t, 0.02);
        this.ampMidFilter.gain.setTargetAtTime(4.2 * amt, t, 0.02);
        this.ampCabFilter.frequency.setTargetAtTime(5200, t, 0.02);
        break;
      case 'high_gain':
        this.ampLowFilter.gain.setTargetAtTime(4.5 * amt, t, 0.02);
        this.ampMidFilter.gain.setTargetAtTime(2.4 * amt, t, 0.02);
        this.ampCabFilter.frequency.setTargetAtTime(4200, t, 0.02);
        break;
      case 'acoustic_preamp':
        this.ampLowFilter.gain.setTargetAtTime(2.0 * amt, t, 0.02);
        this.ampMidFilter.gain.setTargetAtTime(0.8 * amt, t, 0.02);
        this.ampCabFilter.frequency.setTargetAtTime(11500, t, 0.02);
        break;
      case 'bass_rig':
        this.ampLowFilter.gain.setTargetAtTime(6.5 * amt, t, 0.02);
        this.ampMidFilter.gain.setTargetAtTime(1.8 * amt, t, 0.02);
        this.ampCabFilter.frequency.setTargetAtTime(3400, t, 0.02);
        break;
    }
  }

  private applySettings() {
    if (!this.graphReady) return;
    const ctx = pianoEngine.getAudioContext();
    const t = ctx.currentTime;
    const s = this.settings;

    if (this.masterGain) {
      const targetVol = s.muted ? 0 : s.volume;
      this.masterGain.gain.setTargetAtTime(targetVol, t, 0.015);
    }

    // Drive routing (Clean vs Overdrive vs Distortion + independent blend)
    const isClean = s.driveMode === 'clean' && s.overdrive <= 0.01 && s.distortion <= 0.01;
    const odLevel = s.driveMode === 'clean' ? s.overdrive * 0.45 : s.overdrive;
    const distLevel = s.driveMode === 'clean' ? s.distortion * 0.45 : s.distortion;

    if (this.cleanBypassGain && this.overdriveGain && this.distGain) {
      if (isClean) {
        this.cleanBypassGain.gain.setTargetAtTime(1, t, 0.015);
        this.overdriveGain.gain.setTargetAtTime(0, t, 0.015);
        this.distGain.gain.setTargetAtTime(0, t, 0.015);
      } else {
        const cleanShare = Math.max(0.18, 1 - Math.max(odLevel, distLevel) * 0.85);
        this.cleanBypassGain.gain.setTargetAtTime(cleanShare, t, 0.015);
        this.overdriveGain.gain.setTargetAtTime(odLevel * 0.85, t, 0.015);
        this.distGain.gain.setTargetAtTime(distLevel * 0.95, t, 0.015);
      }
    }

    // Wah
    if (this.wahFilter && this.wahLfoGain) {
      const wahCenter = 380 + s.wah * 2200;
      this.wahFilter.frequency.setTargetAtTime(wahCenter, t, 0.02);
      const wahActive = s.autoWah || Math.abs(s.wah - 0.45) > 0.03;
      this.wahFilter.gain.setTargetAtTime(wahActive ? 8.5 : 0, t, 0.02);
      this.wahLfoGain.gain.setTargetAtTime(s.autoWah ? 680 * Math.max(0.25, s.wah) : 0, t, 0.02);
    }

    // Amp Simulator
    this.applyAmpProfile(s.ampModel, s.ampEnabled, s.ampIntensity, t);

    // Modulation + Delay + Reverb
    this.phaserWet?.gain.setTargetAtTime(s.phaser * 0.65, t, 0.02);
    this.chorusWet?.gain.setTargetAtTime(s.chorus * 0.55, t, 0.02);
    this.delayWet?.gain.setTargetAtTime(s.delay * 0.48, t, 0.02);
    this.delayFeedback?.gain.setTargetAtTime(Math.min(0.65, 0.18 + s.delay * 0.36), t, 0.02);
    this.reverbWet?.gain.setTargetAtTime(s.reverb * 0.68, t, 0.02);
  }

  private getOrCreateBuffer(ctx: AudioContext, midi: number, guitarType: GuitarType, velBucket: number): AudioBuffer {
    const key = `${guitarType}:${midi}:${velBucket}`;
    const cached = this.bufferCache.get(key);
    if (cached) return cached;

    if (this.bufferCache.size >= MAX_BUFFER_CACHE) {
      const oldestKey = this.bufferCache.keys().next().value;
      if (oldestKey) this.bufferCache.delete(oldestKey);
    }

    const vel = velBucket === 0 ? 0.52 : velBucket === 1 ? 0.78 : 0.96;
    const raw = synthesizeGuitarPluckData(ctx.sampleRate, midi, guitarType, vel);
    const buf = ctx.createBuffer(1, raw.length, ctx.sampleRate);
    buf.copyToChannel(raw, 0);
    this.bufferCache.set(key, buf);
    return buf;
  }

  public pluckString(
    midi: number,
    velocity = 0.82,
    guitarType: GuitarType = 'acoustic',
    delayOffsetSec = 0,
    panValue = 0
  ) {
    const ctx = this.ensureGraph();
    if (!this.inputBus) return;

    const vel = Math.max(0.15, Math.min(1, velocity));
    const bucket = vel < 0.6 ? 0 : vel < 0.86 ? 1 : 2;
    const now = ctx.currentTime + Math.max(0, delayOffsetSec);

    const triggerCourse = (targetMidi: number, gainMult: number, detuneCents = 0) => {
      const buf = this.getOrCreateBuffer(ctx, targetMidi, guitarType, bucket);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      if (detuneCents !== 0) src.detune.value = detuneCents;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vel * gainMult, now);

      if (panValue !== 0 && typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(Math.max(-0.6, Math.min(0.6, panValue)), now);
        src.connect(gain);
        gain.connect(pan);
        pan.connect(this.inputBus!);
      } else {
        src.connect(gain);
        gain.connect(this.inputBus!);
      }

      src.start(now);
    };

    triggerCourse(midi, guitarType === 'twelve_string' ? 0.68 : 0.92, 0);

    // 12-String coupled octave/unison course
    if (guitarType === 'twelve_string') {
      const octaveMidi = midi < 58 ? midi + 12 : midi;
      triggerCourse(octaveMidi, 0.48, midi < 58 ? 4 : 6);
    }
  }

  public strumChord(
    notes: Array<{ midi: number; stringIdx: number }>,
    direction: 'down' | 'up' = 'down',
    strumStepSec = 0.022,
    velocity = 0.82,
    guitarType: GuitarType = 'acoustic'
  ) {
    const ordered =
      direction === 'down'
        ? [...notes].sort((a, b) => a.stringIdx - b.stringIdx)
        : [...notes].sort((a, b) => b.stringIdx - a.stringIdx);

    ordered.forEach((n, idx) => {
      const pan = ((n.stringIdx - 2.5) / 3) * 0.28;
      this.pluckString(n.midi, velocity * (0.94 + Math.random() * 0.08), guitarType, idx * strumStepSec, pan);
    });
  }

  public playTunerReference(midi: number) {
    const ctx = this.ensureGraph();
    if (!this.inputBus) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFrequency(midi), now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    osc.connect(g);
    g.connect(this.inputBus);
    osc.start(now);
    osc.stop(now + 1.65);
  }

  public getOutputLevel(): number {
    if (!this.analyser || !this.waveArray) return 0;
    this.analyser.getFloatTimeDomainData(this.waveArray);
    let peak = 0;
    for (let i = 0; i < this.waveArray.length; i++) {
      const abs = Math.abs(this.waveArray[i]);
      if (abs > peak) peak = abs;
    }
    return Math.min(1, peak * 1.4);
  }

  public getWaveform(out: Float32Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getFloatTimeDomainData(out);
    return true;
  }

  public getDiagnostics() {
    const ctx = pianoEngine.getAudioContext();
    return {
      audioState: ctx.state,
      sampleRate: ctx.sampleRate,
      cachedBuffers: this.bufferCache.size,
      volume: this.settings.muted ? 0 : this.settings.volume,
    };
  }
}

export const guitarEngine = new StudioGuitarEngine();
