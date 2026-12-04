import { pianoEngine } from './pianoEngine';
import {
  DEFAULT_DRUM_MASTER_EFFECTS,
  DEFAULT_PAD_OVERRIDE_EFFECTS,
  DRUM_PAD_CATALOG,
} from '../data/drumsData';
import {
  DrumMasterEffects,
  DrumPadId,
  DrumPadOverrideEffects,
} from '../types/drums';

const DRUMS_WORKLET_CODE = `
class RealDrumsMasterProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.lofi = 0;
    this.bitCrusher = 0;
    this.stereoWidth = 0.56;
    this.holdStep = 1;
    this.holdL = 0;
    this.holdR = 0;
    this.holdCounter = 0;
    this.port.onmessage = (e) => {
      const d = e.data || {};
      if (typeof d.lofi === 'number') this.lofi = Math.max(0, Math.min(1, d.lofi));
      if (typeof d.bitCrusher === 'number') this.bitCrusher = Math.max(0, Math.min(1, d.bitCrusher));
      if (typeof d.stereoWidth === 'number') this.stereoWidth = Math.max(0, Math.min(1, d.stereoWidth));
      this.holdStep = Math.max(1, Math.round(1 + this.lofi * 22));
    };
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !output || output.length === 0) return true;
    const inL = input[0];
    const inR = input[1] || input[0];
    const outL = output[0];
    const outR = output[1] || output[0];
    if (!inL) return true;

    const quantLevels = this.bitCrusher > 0.02
      ? Math.max(4, Math.round(Math.pow(2, 14 - this.bitCrusher * 11)))
      : 0;
    const widthGain = this.stereoWidth * 1.65;

    for (let i = 0; i < inL.length; i++) {
      let sL = inL[i];
      let sR = inR ? inR[i] : sL;

      if (this.holdStep > 1) {
        if (this.holdCounter === 0) {
          this.holdL = sL;
          this.holdR = sR;
        }
        this.holdCounter = (this.holdCounter + 1) % this.holdStep;
        sL = this.holdL;
        sR = this.holdR;
      }

      if (quantLevels > 0) {
        sL = Math.round(sL * quantLevels) / quantLevels;
        sR = Math.round(sR * quantLevels) / quantLevels;
      }

      const mid = 0.5 * (sL + sR);
      const side = 0.5 * (sL - sR) * widthGain;
      outL[i] = Math.max(-1, Math.min(1, mid + side));
      if (outR && outR !== outL) {
        outR[i] = Math.max(-1, Math.min(1, mid - side));
      }
    }
    return true;
  }
}
registerProcessor('real-drums-master-processor', RealDrumsMasterProcessor);
`;

function createTubeCurve(drive: number, asymmetric = false): Float32Array<ArrayBuffer> {
  const n = 512;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const k = 1 + drive * 26;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = asymmetric
      ? x >= 0
        ? Math.tanh(x * k * 1.15)
        : Math.tanh(x * k * 0.85) * 0.92
      : Math.tanh(x * k) / Math.tanh(k);
  }
  return curve;
}

function createDrumImpulse(ctx: BaseAudioContext, sec: number, decay: number): AudioBuffer {
  const len = Math.max(1024, Math.floor(ctx.sampleRate * sec));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.getChannelData(1);
  let s0 = 0x51a7b3c9;
  let s1 = 0x7291f3a5;
  const expStep = Math.exp((-decay * 2.5) / len);
  let env = 1.0;
  for (let i = 0; i < len; i++) {
    s0 ^= s0 << 13;
    s0 ^= s0 >>> 17;
    s0 ^= s0 << 5;
    s1 ^= s1 << 13;
    s1 ^= s1 >>> 17;
    s1 ^= s1 << 5;
    const damp = i < 200 ? i / 200 : 1;
    ch0[i] = (s0 / 2147483648) * env * damp;
    ch1[i] = (s1 / 2147483648) * env * damp;
    env *= expStep;
  }
  return buf;
}

function makeStereoData(sr: number, sec: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>, number] {
  const frames = Math.max(256, Math.floor(sr * sec));
  const l = new Float32Array(new ArrayBuffer(frames * 4));
  const r = new Float32Array(new ArrayBuffer(frames * 4));
  return [l, r, frames];
}

function nextRand(state: { seed: number }): number {
  state.seed ^= state.seed << 13;
  state.seed ^= state.seed >>> 17;
  state.seed ^= state.seed << 5;
  return state.seed / 2147483648;
}

/**
 * Physical multi-modal acoustic, Moroccan world percussion, & original anime SFX buffer generator.
 * Renders crisp 44.1kHz stereo buffers once and caches them for zero-latency polyphonic playback.
 */
export function synthesizeDrumSampleStereo(
  sr: number,
  padId: DrumPadId
): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const rng = { seed: 0x3a7f19c1 ^ (padId.length * 2654435761) };

  // Helper to synthesize stereo metallic cymbals (crash/ride/china/splash/hihats)
  const makeCymbal = (sec: number, baseFreq: number, decay: number, stickClick: number) => {
    const [l, r, frames] = makeStereoData(sr, sec);
    const ratios = [1.0, 1.47, 1.96, 2.68, 3.63, 4.92];
    const phasesL = ratios.map(() => 0);
    const phasesR = ratios.map((_, idx) => idx * 0.4);
    let hpPrevL = 0;
    let hpPrevR = 0;
    for (let i = 0; i < frames; i++) {
      const t = i / sr;
      const env = Math.exp(-t * decay);
      const click = stickClick * Math.exp(-t * 220) * Math.sin(2 * Math.PI * 3100 * t);
      let modL = 0;
      let modR = 0;
      for (let k = 0; k < ratios.length; k++) {
        const f = baseFreq * ratios[k];
        phasesL[k] += (2 * Math.PI * f) / sr;
        phasesR[k] += (2 * Math.PI * f * 1.006) / sr;
        modL += (phasesL[k] % (2 * Math.PI) < Math.PI ? 1 : -1) * (1 / ratios.length);
        modR += (phasesR[k] % (2 * Math.PI) < Math.PI ? 1 : -1) * (1 / ratios.length);
      }
      const white = nextRand(rng);
      const rawL = modL * 0.45 + white * 0.55;
      const rawR = modR * 0.45 + nextRand(rng) * 0.55;
      // Highpass sheen
      hpPrevL = hpPrevL * 0.72 + rawL * 0.28;
      hpPrevR = hpPrevR * 0.72 + rawR * 0.28;
      const brightL = rawL - hpPrevL * 0.65;
      const brightR = rawR - hpPrevR * 0.65;
      l[i] = Math.tanh((brightL * env + click) * 1.35) * 0.75;
      r[i] = Math.tanh((brightR * env + click * 0.9) * 1.35) * 0.75;
    }
    return [l, r] as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
  };

  // Helper for acoustic shell drums (kicks & toms)
  const makeShellDrum = (sec: number, fStart: number, fEnd: number, bodyDecay: number, clickGain: number, roomTail = 0.08) => {
    const [l, r, frames] = makeStereoData(sr, sec);
    let phase = 0;
    let lpNoise = 0;
    for (let i = 0; i < frames; i++) {
      const t = i / sr;
      const f = fEnd + (fStart - fEnd) * Math.exp(-t * 34);
      phase += (2 * Math.PI * f) / sr;
      const body = Math.sin(phase) * Math.exp(-t * bodyDecay) + 0.22 * Math.sin(phase * 1.54) * Math.exp(-t * bodyDecay * 1.8);
      const beater = clickGain * Math.exp(-t * 165) * (Math.sin(2 * Math.PI * 2200 * t) * 0.6 + nextRand(rng) * 0.4);
      const n = nextRand(rng);
      lpNoise = lpNoise * 0.8 + n * 0.2;
      const room = roomTail * lpNoise * Math.exp(-t * (bodyDecay * 1.4));
      const s = Math.tanh((body + beater + room) * 1.35) * 0.86;
      l[i] = s;
      r[i] = s * 0.96 + room * 0.25;
    }
    return [l, r] as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
  };

  switch (padId) {
    case 'kick':
      return makeShellDrum(0.55, 138, 44, 7.2, 0.48, 0.05);
    case 'kick2':
      return makeShellDrum(0.48, 148, 47, 8.6, 0.56, 0.04);
    case 'tom1':
      return makeShellDrum(0.45, 240, 136, 7.4, 0.34, 0.1);
    case 'tom2':
      return makeShellDrum(0.52, 185, 98, 6.2, 0.32, 0.1);
    case 'floortom':
      return makeShellDrum(0.68, 125, 62, 4.6, 0.28, 0.12);

    case 'snare': {
      const [l, r, frames] = makeStereoData(sr, 0.42);
      let p1 = 0;
      let p2 = 0;
      let lp = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f1 = 175 + 75 * Math.exp(-t * 50);
        p1 += (2 * Math.PI * f1) / sr;
        p2 += (2 * Math.PI * 332) / sr;
        const shell = (Math.sin(p1) * 0.65 + Math.sin(p2) * 0.25) * Math.exp(-t * 16);
        const rawN = nextRand(rng);
        lp = lp * 0.42 + rawN * 0.58;
        const wires = (rawN - lp * 0.35) * Math.exp(-t * 11.5) * 0.78;
        const snap = 0.36 * Math.exp(-t * 210) * Math.sin(2 * Math.PI * 1900 * t);
        const v = Math.tanh((shell + wires + snap) * 1.4) * 0.8;
        l[i] = v;
        r[i] = Math.tanh((shell + wires * 0.94 + nextRand(rng) * 0.08 * Math.exp(-t * 12) + snap) * 1.38) * 0.8;
      }
      return [l, r];
    }

    case 'hihat_closed':
      return makeCymbal(0.11, 315, 36, 0.18);
    case 'hihat_open':
      return makeCymbal(0.75, 296, 4.4, 0.22);
    case 'crash':
      return makeCymbal(1.65, 224, 2.3, 0.35);
    case 'ride':
      return makeCymbal(1.25, 392, 3.1, 0.58);
    case 'china':
      return makeCymbal(0.98, 178, 3.4, 0.44);
    case 'splash':
      return makeCymbal(0.55, 455, 6.2, 0.3);

    case 'epad_808':
      return makeShellDrum(0.85, 118, 36, 3.3, 0.25, 0.02);

    case 'epad_clap': {
      const [l, r, frames] = makeStereoData(sr, 0.34);
      const bursts = [0, 0.011, 0.023, 0.036];
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        let sum = 0;
        for (const b of bursts) {
          if (t >= b) {
            const bt = t - b;
            sum += nextRand(rng) * Math.exp(-bt * (b > 0.03 ? 11 : 85));
          }
        }
        const s = Math.tanh(sum * 0.65) * 0.78;
        l[i] = s;
        r[i] = Math.tanh((sum * 0.62 + nextRand(rng) * Math.exp(-t * 16) * 0.14)) * 0.78;
      }
      return [l, r];
    }

    case 'epad_zap': {
      const [l, r, frames] = makeStereoData(sr, 0.32);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 95 + 1150 * Math.exp(-t * 24);
        phase += (2 * Math.PI * f) / sr;
        const v = Math.tanh(Math.sin(phase) * 1.45) * Math.exp(-t * 11) * 0.75;
        l[i] = v;
        r[i] = v;
      }
      return [l, r];
    }

    case 'epad_cowbell': {
      const [l, r, frames] = makeStereoData(sr, 0.36);
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const sq1 = Math.sin(2 * Math.PI * 545 * t) > 0 ? 1 : -1;
        const sq2 = Math.sin(2 * Math.PI * 818 * t) > 0 ? 1 : -1;
        const env = Math.exp(-t * 9.5);
        const v = Math.tanh((sq1 * 0.5 + sq2 * 0.5) * env * 1.1) * 0.56;
        l[i] = v;
        r[i] = v;
      }
      return [l, r];
    }

    // 4. MOROCCAN & WORLD DRUMS
    case 'bendir': {
      const [l, r, frames] = makeStereoData(sr, 0.62);
      let p1 = 0;
      let pBuzz = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 92 + 52 * Math.exp(-t * 28);
        p1 += (2 * Math.PI * f) / sr;
        pBuzz += (2 * Math.PI * 245) / sr;
        const skin = Math.sin(p1) * Math.exp(-t * 5.8);
        // Characteristic Bendir gut-snare vibration across skin surface
        const snareBuzz = (Math.sin(pBuzz) * 0.5 + nextRand(rng) * 0.5) * Math.exp(-t * 8.2) * (0.28 + 0.25 * Math.sin(2 * Math.PI * 34 * t));
        const rim = 0.24 * Math.sin(2 * Math.PI * 520 * t) * Math.exp(-t * 45);
        const s = Math.tanh((skin * 0.8 + snareBuzz + rim) * 1.3) * 0.8;
        l[i] = s;
        r[i] = s * 0.94 + rim * 0.2;
      }
      return [l, r];
    }

    case 'derbouka': {
      const [l, r, frames] = makeStereoData(sr, 0.44);
      let p1 = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 104 + 130 * Math.exp(-t * 42);
        p1 += (2 * Math.PI * f) / sr;
        const doum = Math.sin(p1) * Math.exp(-t * 8.5);
        const tek = 0.46 * (Math.sin(2 * Math.PI * 845 * t) + 0.5 * Math.sin(2 * Math.PI * 1380 * t)) * Math.exp(-t * 38);
        const snap = 0.25 * nextRand(rng) * Math.exp(-t * 140);
        const v = Math.tanh((doum * 0.72 + tek + snap) * 1.35) * 0.78;
        l[i] = v;
        r[i] = v;
      }
      return [l, r];
    }

    case 'taarija': {
      const [l, r, frames] = makeStereoData(sr, 0.28);
      let p = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 265 + 210 * Math.exp(-t * 48);
        p += (2 * Math.PI * f) / sr;
        const clay = (Math.sin(p) * 0.65 + Math.sin(2 * Math.PI * 690 * t) * 0.35) * Math.exp(-t * 16);
        const crack = 0.45 * nextRand(rng) * Math.exp(-t * 95);
        const s = Math.tanh((clay + crack) * 1.45) * 0.76;
        l[i] = s;
        r[i] = s;
      }
      return [l, r];
    }

    case 'tbel':
      return makeShellDrum(0.78, 128, 52, 4.1, 0.42, 0.14);

    case 'djembe': {
      const [l, r, frames] = makeStereoData(sr, 0.48);
      let p = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 112 + 170 * Math.exp(-t * 36);
        p += (2 * Math.PI * f) / sr;
        const bass = Math.sin(p) * Math.exp(-t * 7.8);
        const slap = 0.42 * Math.sin(2 * Math.PI * 465 * t) * Math.exp(-t * 28) + 0.28 * nextRand(rng) * Math.exp(-t * 90);
        const s = Math.tanh((bass * 0.75 + slap) * 1.35) * 0.78;
        l[i] = s;
        r[i] = s;
      }
      return [l, r];
    }

    case 'conga':
      return makeShellDrum(0.42, 315, 205, 8.2, 0.35, 0.08);

    case 'bongo':
      return makeShellDrum(0.3, 495, 345, 11.5, 0.38, 0.06);

    case 'tabla': {
      const [l, r, frames] = makeStereoData(sr, 0.56);
      let p = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        // Characteristic tabla pitch dip & upward bloom
        const f = 148 + 75 * Math.sin(Math.min(1, t * 7) * Math.PI * 0.85) * Math.exp(-t * 4);
        p += (2 * Math.PI * f) / sr;
        const bayan = (Math.sin(p) * 0.8 + Math.sin(p * 2) * 0.22) * Math.exp(-t * 5.2);
        const na = 0.28 * Math.sin(2 * Math.PI * 412 * t) * Math.exp(-t * 14);
        const s = Math.tanh((bayan + na) * 1.3) * 0.78;
        l[i] = s;
        r[i] = s;
      }
      return [l, r];
    }

    case 'cajon': {
      const [l, r, frames] = makeStereoData(sr, 0.4);
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const box = Math.sin(2 * Math.PI * (96 + 60 * Math.exp(-t * 35)) * t) * Math.exp(-t * 10);
        const frontWire = nextRand(rng) * 0.52 * Math.exp(-t * 19);
        const s = Math.tanh((box * 0.78 + frontWire) * 1.35) * 0.78;
        l[i] = s;
        r[i] = s * 0.95 + frontWire * 0.1;
      }
      return [l, r];
    }

    case 'taiko':
      return makeShellDrum(1.05, 108, 38, 2.7, 0.45, 0.2);

    case 'epad_world': {
      const [l, r, frames] = makeStereoData(sr, 0.36);
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const fm = Math.sin(2 * Math.PI * 260 * t + 2.4 * Math.sin(2 * Math.PI * 390 * t) * Math.exp(-t * 18));
        const v = Math.tanh(fm * 1.2) * Math.exp(-t * 9.5) * 0.74;
        l[i] = v;
        r[i] = v * 0.95;
      }
      return [l, r];
    }

    // 3. ANIME & SPECIAL SOUND EFFECTS (100% original synthesized sounds)
    case 'sfx_anime_impact': {
      const [l, r, frames] = makeStereoData(sr, 0.85);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 42 + 165 * Math.exp(-t * 26);
        phase += (2 * Math.PI * f) / sr;
        const sub = Math.sin(phase) * Math.exp(-t * 4.2);
        const crunch = nextRand(rng) * Math.exp(-t * 14) * 0.65;
        const ring = Math.sin(2 * Math.PI * 1120 * t) * Math.exp(-t * 12) * 0.25;
        l[i] = Math.tanh((sub + crunch + ring) * 1.65) * 0.82;
        r[i] = Math.tanh((sub + nextRand(rng) * Math.exp(-t * 14) * 0.65 - ring) * 1.65) * 0.82;
      }
      return [l, r];
    }

    case 'sfx_anime_punch': {
      const [l, r, frames] = makeStereoData(sr, 0.55);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 54 + 240 * Math.exp(-t * 40);
        phase += (2 * Math.PI * f) / sr;
        const crack = nextRand(rng) * Math.exp(-t * 28) * 0.85;
        const thud = Math.sin(phase) * Math.exp(-t * 8.5);
        const s = Math.tanh((crack + thud) * 1.7) * 0.82;
        l[i] = s;
        r[i] = s * 0.95;
      }
      return [l, r];
    }

    case 'sfx_anime_fight': {
      const [l, r, frames] = makeStereoData(sr, 0.78);
      const hits = [0, 0.14, 0.29];
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        let outL = 0;
        let outR = 0;
        hits.forEach((ht, idx) => {
          if (t >= ht) {
            const dt = t - ht;
            const pitch = idx === 2 ? 120 : 185 - idx * 25;
            const punch = Math.sin(2 * Math.PI * (pitch + 200 * Math.exp(-dt * 45)) * dt) * Math.exp(-dt * 12);
            const whip = nextRand(rng) * Math.exp(-dt * 26) * 0.65;
            const pan = idx === 0 ? 0.8 : idx === 1 ? 0.35 : 0.6;
            outL += (punch + whip) * (1 - pan * 0.4);
            outR += (punch + whip) * (0.6 + pan * 0.4);
          }
        });
        l[i] = Math.tanh(outL * 1.45) * 0.8;
        r[i] = Math.tanh(outR * 1.45) * 0.8;
      }
      return [l, r];
    }

    case 'sfx_anime_sword': {
      const [l, r, frames] = makeStereoData(sr, 0.95);
      const partials = [1640, 2480, 3310, 4890];
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const env = (t < 0.03 ? t / 0.03 : 1) * Math.exp(-t * 3.8);
        let ringL = 0;
        let ringR = 0;
        partials.forEach((f, idx) => {
          ringL += Math.sin(2 * Math.PI * f * t) * (1 / (idx + 1.4));
          ringR += Math.sin(2 * Math.PI * (f * 1.008) * t) * (1 / (idx + 1.4));
        });
        const slashAir = nextRand(rng) * Math.exp(-t * 28) * 0.55;
        l[i] = Math.tanh((ringL * env * 0.75 + slashAir) * 1.35) * 0.78;
        r[i] = Math.tanh((ringR * env * 0.75 - slashAir * 0.6) * 1.35) * 0.78;
      }
      return [l, r];
    }

    case 'sfx_anime_magic': {
      const [l, r, frames] = makeStereoData(sr, 1.15);
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        let outL = 0;
        let outR = 0;
        notes.forEach((f, idx) => {
          const st = idx * 0.065;
          if (t >= st) {
            const dt = t - st;
            const vibrato = 1 + 0.008 * Math.sin(2 * Math.PI * 6.5 * dt);
            const chime = Math.sin(2 * Math.PI * f * vibrato * dt) * Math.exp(-dt * 4.5);
            if (idx % 2 === 0) outL += chime * 0.45;
            else outR += chime * 0.45;
            outL += chime * 0.2;
            outR += chime * 0.2;
          }
        });
        l[i] = Math.tanh(outL * 1.2) * 0.74;
        r[i] = Math.tanh(outR * 1.2) * 0.74;
      }
      return [l, r];
    }

    case 'sfx_anime_blast': {
      const [l, r, frames] = makeStereoData(sr, 1.25);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        if (t < 0.35) {
          // Plasma charge upward sweep
          const f = 180 + (t / 0.35) * 920;
          phase += (2 * Math.PI * f) / sr;
          const v = Math.sin(phase) * (0.2 + (t / 0.35) * 0.55);
          l[i] = v;
          r[i] = v;
        } else {
          // Roaring energy discharge
          const dt = t - 0.35;
          const f = 140 * Math.exp(-dt * 2) + 55;
          phase += (2 * Math.PI * f) / sr;
          const beam = Math.tanh(Math.sin(phase) * 2.2) * Math.exp(-dt * 2.4);
          const plasmaNoise = nextRand(rng) * Math.exp(-dt * 2.8) * 0.5;
          l[i] = Math.tanh(beam * 0.7 + plasmaNoise) * 0.8;
          r[i] = Math.tanh(beam * 0.7 + nextRand(rng) * Math.exp(-dt * 2.8) * 0.5) * 0.8;
        }
      }
      return [l, r];
    }

    case 'sfx_anime_explosion': {
      const [l, r, frames] = makeStereoData(sr, 1.45);
      let lpL = 0;
      let lpR = 0;
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 32 + 120 * Math.exp(-t * 12);
        phase += (2 * Math.PI * f) / sr;
        const sub = Math.sin(phase) * Math.exp(-t * 2.5);
        lpL = lpL * 0.86 + nextRand(rng) * 0.14;
        lpR = lpR * 0.86 + nextRand(rng) * 0.14;
        const roarL = lpL * Math.exp(-t * 2.2) * 1.4;
        const roarR = lpR * Math.exp(-t * 2.2) * 1.4;
        const crackle = (Math.abs(nextRand(rng)) > 0.92 ? nextRand(rng) : 0) * Math.exp(-t * 3.8) * 0.4;
        l[i] = Math.tanh((sub * 0.7 + roarL + crackle) * 1.4) * 0.82;
        r[i] = Math.tanh((sub * 0.7 + roarR - crackle * 0.7) * 1.4) * 0.82;
      }
      return [l, r];
    }

    case 'sfx_anime_whoosh': {
      const [l, r, frames] = makeStereoData(sr, 0.52);
      let lp = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const u = t / 0.52;
        const env = Math.sin(u * Math.PI);
        const n = nextRand(rng);
        lp = lp * (0.4 + 0.45 * (1 - env)) + n * (0.6 - 0.45 * (1 - env));
        const panL = Math.max(0.1, 1 - u * 0.85);
        const panR = Math.max(0.1, 0.15 + u * 0.85);
        l[i] = (n - lp * 0.55) * env * panL * 0.8;
        r[i] = (n - lp * 0.55) * env * panR * 0.8;
      }
      return [l, r];
    }

    case 'sfx_anime_transition': {
      const [l, r, frames] = makeStereoData(sr, 0.85);
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        if (t < 0.48) {
          const u = t / 0.48;
          const swell = nextRand(rng) * u * u * 0.55 + Math.sin(2 * Math.PI * (220 + u * 660) * t) * u * 0.35;
          l[i] = swell;
          r[i] = swell;
        } else {
          const dt = t - 0.48;
          const chime = (Math.sin(2 * Math.PI * 880 * dt) + 0.5 * Math.sin(2 * Math.PI * 1320 * dt)) * Math.exp(-dt * 7.5);
          l[i] = chime * 0.65;
          r[i] = chime * 0.65;
        }
      }
      return [l, r];
    }

    case 'sfx_cartoon_boing': {
      const [l, r, frames] = makeStereoData(sr, 0.72);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 190 + t * 240 + 65 * Math.sin(2 * Math.PI * 16 * t) * Math.exp(-t * 2.5);
        phase += (2 * Math.PI * f) / sr;
        const v = Math.tanh(Math.sin(phase) * 1.25) * Math.exp(-t * 3.4) * 0.76;
        l[i] = v;
        r[i] = v;
      }
      return [l, r];
    }

    case 'sfx_cartoon_punch': {
      const [l, r, frames] = makeStereoData(sr, 0.42);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 460 * Math.exp(-t * 14) + 130 + 90 * Math.sin(2 * Math.PI * 45 * t);
        phase += (2 * Math.PI * f) / sr;
        const pop = Math.sin(phase) * Math.exp(-t * 9.5);
        const snap = nextRand(rng) * Math.exp(-t * 48) * 0.5;
        const v = Math.tanh((pop + snap) * 1.4) * 0.78;
        l[i] = v;
        r[i] = v;
      }
      return [l, r];
    }

    case 'sfx_funny': {
      const [l, r, frames] = makeStereoData(sr, 0.65);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 680 - t * 620 + 85 * Math.sin(2 * Math.PI * 22 * t);
        phase += (2 * Math.PI * Math.max(90, f)) / sr;
        const v = Math.sin(phase) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 14 * t)) * Math.exp(-t * 2.8) * 0.72;
        l[i] = v;
        r[i] = v;
      }
      return [l, r];
    }

    case 'sfx_cinematic_hit': {
      const [l, r, frames] = makeStereoData(sr, 1.5);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 46 + 90 * Math.exp(-t * 18);
        phase += (2 * Math.PI * f) / sr;
        const anvil = (Math.sin(2 * Math.PI * 440 * t) + 0.6 * Math.sin(2 * Math.PI * 673 * t)) * Math.exp(-t * 8);
        const braam = (Math.sin(phase) + 0.35 * Math.sin(phase * 1.5)) * Math.exp(-t * 1.9);
        const burst = nextRand(rng) * Math.exp(-t * 12) * 0.55;
        l[i] = Math.tanh((braam * 0.7 + anvil * 0.35 + burst) * 1.45) * 0.82;
        r[i] = Math.tanh((braam * 0.7 + anvil * 0.35 - burst * 0.7) * 1.45) * 0.82;
      }
      return [l, r];
    }

    case 'sfx_riser_drop': {
      const [l, r, frames] = makeStereoData(sr, 1.45);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        if (t < 0.82) {
          const u = t / 0.82;
          const f = 140 * Math.pow(6, u);
          phase += (2 * Math.PI * f) / sr;
          const v = (Math.sin(phase) * 0.55 + nextRand(rng) * 0.25) * u;
          l[i] = v;
          r[i] = v;
        } else {
          const dt = t - 0.82;
          const f = 42 + 88 * Math.exp(-dt * 22);
          phase += (2 * Math.PI * f) / sr;
          const drop = Math.sin(phase) * Math.exp(-dt * 3.4);
          l[i] = Math.tanh(drop * 1.5) * 0.84;
          r[i] = Math.tanh(drop * 1.5) * 0.84;
        }
      }
      return [l, r];
    }

    case 'sfx_glitch': {
      const [l, r, frames] = makeStereoData(sr, 0.58);
      const stepSamples = Math.floor(sr * 0.025);
      let heldF = 440;
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        if (i % stepSamples === 0) {
          heldF = 180 + Math.abs(nextRand(rng)) * 1850;
        }
        phase += (2 * Math.PI * heldF) / sr;
        const env = Math.exp(-(i / sr) * 4.2);
        const sq = Math.sin(phase) > 0 ? 0.6 : -0.6;
        l[i] = Math.round(sq * env * 6) / 6;
        r[i] = Math.round((sq * 0.85 + nextRand(rng) * 0.25) * env * 6) / 6;
      }
      return [l, r];
    }

    case 'sfx_bass_drop':
      return makeShellDrum(1.4, 128, 32, 2.0, 0.2, 0.03);

    case 'sfx_scifi': {
      const [l, r, frames] = makeStereoData(sr, 0.88);
      let phase = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / sr;
        const f = 320 + 1600 * Math.exp(-t * 9) + 120 * Math.sin(2 * Math.PI * 18 * t);
        phase += (2 * Math.PI * f) / sr;
        const mod = Math.sin(2 * Math.PI * 145 * t);
        const v = Math.sin(phase + mod * 2.2) * Math.exp(-t * 3.8) * 0.72;
        l[i] = v;
        r[i] = Math.sin(phase * 1.01 - mod * 2.2) * Math.exp(-t * 3.8) * 0.72;
      }
      return [l, r];
    }
  }
}

class RealDrumsAudioEngine {
  private inputBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private delayBus: GainNode | null = null;
  private dryGain: GainNode | null = null;

  private distortionShaper: WaveShaperNode | null = null;
  private overdriveShaper: WaveShaperNode | null = null;
  private driveMixGain: GainNode | null = null;
  private cleanMixGain: GainNode | null = null;

  private filterNode: BiquadFilterNode | null = null;
  private eqLow: BiquadFilterNode | null = null;
  private eqMid: BiquadFilterNode | null = null;
  private eqHigh: BiquadFilterNode | null = null;

  // Modulation FX
  private chorusDelay: DelayNode | null = null;
  private chorusLfo: OscillatorNode | null = null;
  private chorusLfoGain: GainNode | null = null;
  private chorusWet: GainNode | null = null;

  private flangerDelay: DelayNode | null = null;
  private flangerLfo: OscillatorNode | null = null;
  private flangerLfoGain: GainNode | null = null;
  private flangerWet: GainNode | null = null;

  private phaserFilters: BiquadFilterNode[] = [];
  private phaserLfo: OscillatorNode | null = null;
  private phaserLfoGain: GainNode | null = null;
  private phaserWet: GainNode | null = null;

  // Delay & Echo + Room/Hall Reverb
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWet: GainNode | null = null;

  private echoNode: DelayNode | null = null;
  private echoFilter: BiquadFilterNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;

  private reverbConvolver: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;
  private roomImpulse: AudioBuffer | null = null;
  private hallImpulse: AudioBuffer | null = null;

  private compressor: DynamicsCompressorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private waveArray: Float32Array<ArrayBuffer> | null = null;

  private workletReady = false;
  private workletFailed = false;
  private graphReady = false;

  private masterSettings: DrumMasterEffects = { ...DEFAULT_DRUM_MASTER_EFFECTS };
  private padOverrides: Map<DrumPadId, DrumPadOverrideEffects> = new Map();
  private bufferCache: Map<string, AudioBuffer> = new Map();
  private reversedBufferCache: Map<string, AudioBuffer> = new Map();
  private activeVoiceCount = 0;

  // Choke groups (e.g. closed hat chokes open hat)
  private activePadVoices: Map<DrumPadId, Array<{ stopNow: () => void }>> = new Map();

  private ensureGraph(): AudioContext {
    const ctx = pianoEngine.getAudioContext();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (this.graphReady) return ctx;

    this.inputBus = ctx.createGain();
    this.reverbBus = ctx.createGain();
    this.delayBus = ctx.createGain();

    this.cleanMixGain = ctx.createGain();
    this.driveMixGain = ctx.createGain();
    this.overdriveShaper = ctx.createWaveShaper();
    this.distortionShaper = ctx.createWaveShaper();
    this.overdriveShaper.oversample = '2x';
    this.distortionShaper.oversample = '2x';

    this.filterNode = ctx.createBiquadFilter();
    this.eqLow = ctx.createBiquadFilter();
    this.eqLow.type = 'lowshelf';
    this.eqLow.frequency.value = 110;
    this.eqMid = ctx.createBiquadFilter();
    this.eqMid.type = 'peaking';
    this.eqMid.frequency.value = 1000;
    this.eqHigh = ctx.createBiquadFilter();
    this.eqHigh.type = 'highshelf';
    this.eqHigh.frequency.value = 6500;

    const postEqBus = ctx.createGain();
    this.dryGain = ctx.createGain();

    // Chorus
    this.chorusDelay = ctx.createDelay(0.1);
    this.chorusDelay.delayTime.value = 0.018;
    this.chorusLfo = ctx.createOscillator();
    this.chorusLfo.frequency.value = 0.65;
    this.chorusLfoGain = ctx.createGain();
    this.chorusLfoGain.gain.value = 0.005;
    this.chorusWet = ctx.createGain();
    this.chorusLfo.connect(this.chorusLfoGain);
    this.chorusLfoGain.connect(this.chorusDelay.delayTime);
    this.chorusLfo.start();

    // Flanger
    this.flangerDelay = ctx.createDelay(0.05);
    this.flangerDelay.delayTime.value = 0.004;
    this.flangerLfo = ctx.createOscillator();
    this.flangerLfo.frequency.value = 0.35;
    this.flangerLfoGain = ctx.createGain();
    this.flangerLfoGain.gain.value = 0.0028;
    this.flangerWet = ctx.createGain();
    this.flangerLfo.connect(this.flangerLfoGain);
    this.flangerLfoGain.connect(this.flangerDelay.delayTime);
    this.flangerLfo.start();

    // Phaser
    this.phaserFilters = [420, 950, 2100].map((freq) => {
      const f = ctx.createBiquadFilter();
      f.type = 'allpass';
      f.frequency.value = freq;
      return f;
    });
    this.phaserFilters[0].connect(this.phaserFilters[1]);
    this.phaserFilters[1].connect(this.phaserFilters[2]);
    this.phaserLfo = ctx.createOscillator();
    this.phaserLfo.frequency.value = 0.45;
    this.phaserLfoGain = ctx.createGain();
    this.phaserLfoGain.gain.value = 720;
    this.phaserWet = ctx.createGain();
    this.phaserLfo.connect(this.phaserLfoGain);
    this.phaserFilters.forEach((f) => this.phaserLfoGain!.connect(f.frequency));
    this.phaserLfo.start();

    // Delay & Tape Echo
    this.delayNode = ctx.createDelay(1.5);
    this.delayNode.delayTime.value = 0.28;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.28;
    this.delayWet = ctx.createGain();
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);

    this.echoNode = ctx.createDelay(1.5);
    this.echoNode.delayTime.value = 0.44;
    this.echoFilter = ctx.createBiquadFilter();
    this.echoFilter.type = 'lowpass';
    this.echoFilter.frequency.value = 2400;
    this.echoFeedback = ctx.createGain();
    this.echoFeedback.gain.value = 0.38;
    this.echoWet = ctx.createGain();
    this.echoNode.connect(this.echoFilter);
    this.echoFilter.connect(this.echoFeedback);
    this.echoFeedback.connect(this.echoNode);

    // Room / Hall Reverb
    this.roomImpulse = createDrumImpulse(ctx, 0.72, 3.6);
    this.hallImpulse = createDrumImpulse(ctx, 2.35, 2.1);
    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = this.roomImpulse;
    this.reverbWet = ctx.createGain();

    // Master Compressor -> AudioWorklet -> Master Gain -> Safety Limiter -> Analyser
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.ratio.value = 3.6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.14;

    this.masterGain = ctx.createGain();
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -1.5;
    this.limiter.ratio.value = 18;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.waveArray = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));

    // Wire graph
    this.inputBus.connect(this.cleanMixGain);
    this.inputBus.connect(this.overdriveShaper);
    this.overdriveShaper.connect(this.distortionShaper);
    this.distortionShaper.connect(this.driveMixGain);

    this.cleanMixGain.connect(this.filterNode);
    this.driveMixGain.connect(this.filterNode);
    this.filterNode.connect(this.eqLow);
    this.eqLow.connect(this.eqMid);
    this.eqMid.connect(this.eqHigh);
    this.eqHigh.connect(postEqBus);

    postEqBus.connect(this.dryGain);
    this.dryGain.connect(this.compressor);

    postEqBus.connect(this.chorusDelay);
    this.chorusDelay.connect(this.chorusWet);
    this.chorusWet.connect(this.compressor);

    postEqBus.connect(this.flangerDelay);
    this.flangerDelay.connect(this.flangerWet);
    this.flangerWet.connect(this.compressor);

    postEqBus.connect(this.phaserFilters[0]);
    this.phaserFilters[2].connect(this.phaserWet);
    this.phaserWet.connect(this.compressor);

    // Delay & Reverb Sends (master + individual pad sends)
    postEqBus.connect(this.delayBus);
    postEqBus.connect(this.reverbBus);

    this.delayBus.connect(this.delayNode);
    this.delayNode.connect(this.delayWet);
    this.delayWet.connect(this.compressor);

    this.delayBus.connect(this.echoNode);
    this.echoFilter.connect(this.echoWet);
    this.echoWet.connect(this.compressor);

    this.reverbBus.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbWet);
    this.reverbWet.connect(this.compressor);

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.limiter);
    this.limiter.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.graphReady = true;
    this.applyMasterEffectsToGraph();
    void this.initAudioWorklet(ctx);
    this.prewarmCoreSamples();
    return ctx;
  }

  private async initAudioWorklet(ctx: AudioContext) {
    if (this.workletReady || this.workletFailed || typeof ctx.audioWorklet === 'undefined') return;
    try {
      const blob = new Blob([DRUMS_WORKLET_CODE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);

      if (!this.compressor || !this.masterGain) return;
      this.workletNode = new AudioWorkletNode(ctx, 'real-drums-master-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      this.compressor.disconnect(this.masterGain);
      this.compressor.connect(this.workletNode);
      this.workletNode.connect(this.masterGain);
      this.workletReady = true;
      this.workletNode.port.postMessage({
        lofi: this.masterSettings.lofi,
        bitCrusher: this.masterSettings.bitCrusher,
        stereoWidth: this.masterSettings.stereoWidth,
      });
    } catch {
      this.workletFailed = true;
    }
  }

  private prewarmCoreSamples() {
    const ctx = pianoEngine.getAudioContext();
    const coreIds: DrumPadId[] = ['kick', 'kick2', 'snare', 'hihat_closed', 'hihat_open', 'crash', 'ride', 'tom1', 'tom2', 'floortom', 'bendir', 'derbouka', 'taarija'];
    for (const id of coreIds) {
      this.getBufferForPad(ctx, id, false);
    }
  }

  public prewarmAllSamples() {
    const ctx = this.ensureGraph();
    for (const p of DRUM_PAD_CATALOG) {
      this.getBufferForPad(ctx, p.id, false);
    }
  }

  private getBufferForPad(ctx: AudioContext, padId: DrumPadId, reversed: boolean): AudioBuffer {
    const cacheMap = reversed ? this.reversedBufferCache : this.bufferCache;
    const hit = cacheMap.get(padId);
    if (hit) return hit;

    let fwd = this.bufferCache.get(padId);
    if (!fwd) {
      const [l, r] = synthesizeDrumSampleStereo(ctx.sampleRate, padId);
      fwd = ctx.createBuffer(2, l.length, ctx.sampleRate);
      fwd.copyToChannel(l, 0);
      fwd.copyToChannel(r, 1);
      this.bufferCache.set(padId, fwd);
    }

    if (!reversed) return fwd;

    const rev = ctx.createBuffer(2, fwd.length, fwd.sampleRate);
    for (let c = 0; c < 2; c++) {
      const src = fwd.getChannelData(c);
      const dst = rev.getChannelData(c);
      for (let i = 0; i < src.length; i++) {
        dst[i] = src[src.length - 1 - i];
      }
    }
    this.reversedBufferCache.set(padId, rev);
    return rev;
  }

  public getPadOverride(padId: DrumPadId): DrumPadOverrideEffects {
    return this.padOverrides.get(padId) ?? { ...DEFAULT_PAD_OVERRIDE_EFFECTS };
  }

  public setPadOverride(padId: DrumPadId, next: DrumPadOverrideEffects) {
    this.padOverrides.set(padId, { ...next });
  }

  public updateMasterEffects(next: DrumMasterEffects) {
    this.masterSettings = { ...next };
    if (this.graphReady) this.applyMasterEffectsToGraph();
  }

  private applyMasterEffectsToGraph() {
    const ctx = pianoEngine.getAudioContext();
    const s = this.masterSettings;
    const t = ctx.currentTime;

    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(s.muted ? 0 : s.volume, t, 0.015);
    }

    const totalDrive = Math.max(s.distortion, s.overdrive);
    if (this.cleanMixGain && this.driveMixGain && this.overdriveShaper && this.distortionShaper) {
      this.overdriveShaper.curve = createTubeCurve(s.overdrive * 0.85, false);
      this.distortionShaper.curve = createTubeCurve(s.distortion * 1.4, true);
      this.cleanMixGain.gain.setTargetAtTime(Math.max(0.15, 1 - totalDrive * 0.7), t, 0.02);
      this.driveMixGain.gain.setTargetAtTime(totalDrive * 0.85, t, 0.02);
    }

    if (this.filterNode) {
      this.filterNode.type = s.filterType;
      this.filterNode.frequency.setTargetAtTime(Math.max(250, Math.min(18000, s.filterCutoff)), t, 0.02);
      this.filterNode.Q.setTargetAtTime(Math.max(0.5, Math.min(10, s.filterResonance)), t, 0.02);
    }

    if (this.eqLow && this.eqMid && this.eqHigh) {
      this.eqLow.gain.setTargetAtTime(s.eqLowDb, t, 0.02);
      this.eqMid.gain.setTargetAtTime(s.eqMidDb, t, 0.02);
      this.eqHigh.gain.setTargetAtTime(s.eqHighDb, t, 0.02);
    }

    if (this.chorusWet) this.chorusWet.gain.setTargetAtTime(s.chorus * 0.55, t, 0.02);
    if (this.flangerWet) this.flangerWet.gain.setTargetAtTime(s.flanger * 0.55, t, 0.02);
    if (this.phaserWet) this.phaserWet.gain.setTargetAtTime(s.phaser * 0.6, t, 0.02);

    if (this.delayWet) this.delayWet.gain.setTargetAtTime(s.delay * 0.52, t, 0.02);
    if (this.echoWet) this.echoWet.gain.setTargetAtTime(s.echo * 0.55, t, 0.02);

    if (this.reverbConvolver && this.reverbWet) {
      const targetImp = s.roomHallMode === 'hall' ? this.hallImpulse : this.roomImpulse;
      if (targetImp && this.reverbConvolver.buffer !== targetImp) {
        this.reverbConvolver.buffer = targetImp;
      }
      this.reverbWet.gain.setTargetAtTime(s.reverb * 0.65, t, 0.02);
    }

    if (this.compressor) {
      this.compressor.threshold.setTargetAtTime(s.compThreshold, t, 0.02);
    }

    if (this.workletNode && this.workletReady) {
      this.workletNode.port.postMessage({
        lofi: s.lofi,
        bitCrusher: s.bitCrusher,
        stereoWidth: s.stereoWidth,
      });
    }
  }

  public triggerPad(padId: DrumPadId, velocity = 0.85, whenOffsetSec = 0) {
    const ctx = this.ensureGraph();
    if (!this.inputBus || !this.reverbBus || !this.delayBus) return;

    const ov = this.padOverrides.get(padId);
    const useReverse = ov ? ov.reverse || this.masterSettings.reverse : this.masterSettings.reverse;
    const buf = this.getBufferForPad(ctx, padId, useReverse);

    const startTime = ctx.currentTime + Math.max(0, whenOffsetSec);

    // Choke open hi-hat cleanly when closed hi-hat strikes
    if (padId === 'hihat_closed') {
      const openVoices = this.activePadVoices.get('hihat_open');
      if (openVoices && openVoices.length > 0) {
        openVoices.forEach((v) => v.stopNow());
        this.activePadVoices.set('hihat_open', []);
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const totalSemis = this.masterSettings.pitchShiftSemis + (ov?.pitchSemis ?? 0);
    if (totalSemis !== 0) {
      src.playbackRate.setValueAtTime(Math.pow(2, totalSemis / 12), startTime);
    }

    const padGain = ctx.createGain();
    const vel = Math.max(0.15, Math.min(1.15, velocity * (ov?.volume ?? 1)));
    padGain.gain.setValueAtTime(vel, startTime);

    let lastNode: AudioNode = src;

    // Optional per-pad distortion
    if (ov && ov.distortion > 0.04) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = createTubeCurve(ov.distortion * 1.4, true);
      lastNode.connect(shaper);
      lastNode = shaper;
    }

    // Optional per-pad filter
    if (ov && ov.filterCutoff < 16500) {
      const pf = ctx.createBiquadFilter();
      pf.type = 'lowpass';
      pf.frequency.setValueAtTime(Math.max(250, ov.filterCutoff), startTime);
      lastNode.connect(pf);
      lastNode = pf;
    }

    lastNode.connect(padGain);

    // Per-pad stereo pan
    const panVal = ov?.pan ?? this.getDefaultPanForPad(padId);
    let outNode: AudioNode = padGain;
    if (Math.abs(panVal) > 0.02 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, panVal)), startTime);
      padGain.connect(panner);
      outNode = panner;
    }

    outNode.connect(this.inputBus);

    // Individual pad sends to Reverb & Delay if boosted above default
    if (ov && ov.reverbSend > 1.02) {
      const revSendGain = ctx.createGain();
      revSendGain.gain.setValueAtTime((ov.reverbSend - 1) * 0.45, startTime);
      outNode.connect(revSendGain);
      revSendGain.connect(this.reverbBus);
    }
    if (ov && ov.delaySend > 0.55) {
      const dlySendGain = ctx.createGain();
      dlySendGain.gain.setValueAtTime((ov.delaySend - 0.5) * 0.45, startTime);
      outNode.connect(dlySendGain);
      dlySendGain.connect(this.delayBus);
    }

    this.activeVoiceCount += 1;
    const stopNow = () => {
      try {
        padGain.gain.cancelScheduledValues(ctx.currentTime);
        padGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.015);
        src.stop(ctx.currentTime + 0.06);
      } catch {
        // already stopped
      }
    };

    const list = this.activePadVoices.get(padId) ?? [];
    list.push({ stopNow });
    if (list.length > 8) list.shift();
    this.activePadVoices.set(padId, list);

    src.onended = () => {
      this.activeVoiceCount = Math.max(0, this.activeVoiceCount - 1);
    };

    src.start(startTime);
  }

  private getDefaultPanForPad(padId: DrumPadId): number {
    switch (padId) {
      case 'hihat_closed':
      case 'hihat_open':
      case 'crash':
        return -0.28;
      case 'tom1':
        return -0.14;
      case 'tom2':
        return 0.14;
      case 'floortom':
      case 'ride':
      case 'china':
        return 0.3;
      case 'splash':
        return -0.18;
      default:
        return 0;
    }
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

  public getDiagnostics() {
    const ctx = pianoEngine.getAudioContext();
    return {
      audioState: ctx.state,
      sampleRate: ctx.sampleRate,
      cachedBuffers: this.bufferCache.size,
      reversedCachedBuffers: this.reversedBufferCache.size,
      activeVoices: this.activeVoiceCount,
      workletActive: this.workletReady,
      volume: this.masterSettings.muted ? 0 : this.masterSettings.volume,
    };
  }
}

export const drumsEngine = new RealDrumsAudioEngine();
