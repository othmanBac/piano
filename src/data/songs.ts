import { LessonExercise, SongItem, SongNoteEvent } from '../types/piano';

function seqToEvents(
  items: Array<{ rh?: number[]; lh?: number[]; beats: number; vel?: number }>,
  bpm: number
): { events: SongNoteEvent[]; durationSec: number } {
  const secPerBeat = 60 / bpm;
  const events: SongNoteEvent[] = [];
  let cursor = 0.25;

  for (const item of items) {
    const dur = item.beats * secPerBeat;
    const vel = item.vel ?? 0.72;
    (item.rh ?? []).forEach((midi) => {
      events.push({ midi, time: cursor, duration: Math.max(0.12, dur * 0.92), velocity: vel, hand: 'right' });
    });
    (item.lh ?? []).forEach((midi) => {
      events.push({ midi, time: cursor, duration: Math.max(0.12, dur * 0.92), velocity: vel * 0.82, hand: 'left' });
    });
    cursor += dur;
  }

  return { events, durationSec: cursor + 0.6 };
}

export const BUILTIN_SONGS: SongItem[] = [
  (() => {
    const bpm = 104;
    const { events, durationSec } = seqToEvents(
      [
        { rh: [64], lh: [48, 55], beats: 1 },
        { rh: [64], beats: 1 },
        { rh: [65], beats: 1 },
        { rh: [67], beats: 1 },
        { rh: [67], lh: [43, 55], beats: 1 },
        { rh: [65], beats: 1 },
        { rh: [64], beats: 1 },
        { rh: [62], beats: 1 },
        { rh: [60], lh: [48, 52], beats: 1 },
        { rh: [60], beats: 1 },
        { rh: [62], beats: 1 },
        { rh: [64], beats: 1 },
        { rh: [64], lh: [43, 55], beats: 1.5 },
        { rh: [62], beats: 0.5 },
        { rh: [62], beats: 2 },

        { rh: [64], lh: [48, 55], beats: 1 },
        { rh: [64], beats: 1 },
        { rh: [65], beats: 1 },
        { rh: [67], beats: 1 },
        { rh: [67], lh: [43, 55], beats: 1 },
        { rh: [65], beats: 1 },
        { rh: [64], beats: 1 },
        { rh: [62], beats: 1 },
        { rh: [60], lh: [48, 52], beats: 1 },
        { rh: [60], beats: 1 },
        { rh: [62], lh: [43, 55], beats: 1 },
        { rh: [64], beats: 1 },
        { rh: [62], lh: [43, 55], beats: 1.5 },
        { rh: [60], beats: 0.5 },
        { rh: [60], lh: [48], beats: 2 },
      ],
      bpm
    );
    return {
      id: 'ode_to_joy',
      title: 'Ode to Joy',
      composer: 'Ludwig van Beethoven',
      difficulty: 'Beginner',
      bpm,
      recommendedVoice: 'grand',
      durationSec,
      events,
    };
  })(),
  (() => {
    const bpm = 96;
    const { events, durationSec } = seqToEvents(
      [
        { rh: [60], lh: [48], beats: 1 },
        { rh: [60], lh: [55], beats: 1 },
        { rh: [67], lh: [52], beats: 1 },
        { rh: [67], lh: [55], beats: 1 },
        { rh: [69], lh: [53], beats: 1 },
        { rh: [69], lh: [57], beats: 1 },
        { rh: [67], lh: [52], beats: 2 },
        { rh: [65], lh: [50], beats: 1 },
        { rh: [65], lh: [55], beats: 1 },
        { rh: [64], lh: [48], beats: 1 },
        { rh: [64], lh: [52], beats: 1 },
        { rh: [62], lh: [43], beats: 1 },
        { rh: [62], lh: [55], beats: 1 },
        { rh: [60], lh: [48], beats: 2 },
      ],
      bpm
    );
    return {
      id: 'twinkle_mozart',
      title: 'Twinkle Variations Theme',
      composer: 'W.A. Mozart',
      difficulty: 'Beginner',
      bpm,
      recommendedVoice: 'upright',
      durationSec,
      events,
    };
  })(),
  (() => {
    const bpm = 112;
    const { events, durationSec } = seqToEvents(
      [
        { rh: [76], beats: 0.5 },
        { rh: [75], beats: 0.5 },
        { rh: [76], beats: 0.5 },
        { rh: [75], beats: 0.5 },
        { rh: [76], beats: 0.5 },
        { rh: [71], beats: 0.5 },
        { rh: [74], beats: 0.5 },
        { rh: [72], beats: 0.5 },
        { rh: [69], lh: [45], beats: 1 },
        { lh: [52], beats: 0.5 },
        { lh: [57], beats: 0.5 },
        { rh: [60], beats: 0.5 },
        { rh: [64], beats: 0.5 },
        { rh: [69], beats: 0.5 },
        { rh: [71], lh: [40], beats: 1 },
        { lh: [52], beats: 0.5 },
        { lh: [56], beats: 0.5 },
        { rh: [64], beats: 0.5 },
        { rh: [68], beats: 0.5 },
        { rh: [71], beats: 0.5 },
        { rh: [72], lh: [45], beats: 1 },
        { lh: [52], beats: 0.5 },
        { lh: [57], beats: 0.5 },
        { rh: [64], beats: 0.5 },
        { rh: [76], beats: 0.5 },
        { rh: [75], beats: 0.5 },
        { rh: [76], beats: 0.5 },
        { rh: [75], beats: 0.5 },
        { rh: [76], beats: 0.5 },
        { rh: [71], beats: 0.5 },
        { rh: [74], beats: 0.5 },
        { rh: [72], beats: 0.5 },
        { rh: [69], lh: [45, 52, 57], beats: 2 },
      ],
      bpm
    );
    return {
      id: 'fur_elise',
      title: 'Für Elise (Opening Theme)',
      composer: 'Ludwig van Beethoven',
      difficulty: 'Intermediate',
      bpm,
      recommendedVoice: 'grand',
      durationSec,
      events,
    };
  })(),
  (() => {
    const bpm = 92;
    const bars: Array<[number, number, number, number, number]> = [
      [48, 52, 55, 60, 64],
      [48, 50, 57, 62, 65],
      [47, 50, 55, 62, 65],
      [48, 52, 55, 60, 64],
    ];
    const events: SongNoteEvent[] = [];
    const step = 60 / bpm / 2;
    let t = 0.25;
    bars.forEach(([b1, b2, r1, r2, r3]) => {
      for (let rep = 0; rep < 2; rep++) {
        events.push({ midi: b1, time: t, duration: step * 7.5, velocity: 0.62, hand: 'left' });
        events.push({ midi: b2, time: t + step, duration: step * 6.5, velocity: 0.58, hand: 'left' });
        events.push({ midi: r1, time: t + step * 2, duration: step * 1.4, velocity: 0.66, hand: 'right' });
        events.push({ midi: r2, time: t + step * 3, duration: step * 1.4, velocity: 0.68, hand: 'right' });
        events.push({ midi: r3, time: t + step * 4, duration: step * 1.4, velocity: 0.72, hand: 'right' });
        events.push({ midi: r1, time: t + step * 5, duration: step * 1.4, velocity: 0.64, hand: 'right' });
        events.push({ midi: r2, time: t + step * 6, duration: step * 1.4, velocity: 0.66, hand: 'right' });
        events.push({ midi: r3, time: t + step * 7, duration: step * 1.4, velocity: 0.7, hand: 'right' });
        t += step * 8;
      }
    });
    return {
      id: 'bach_prelude_c',
      title: 'Prelude in C Major (BWV 846)',
      composer: 'Johann Sebastian Bach',
      difficulty: 'Intermediate',
      bpm,
      recommendedVoice: 'harpsichord',
      durationSec: t + 0.8,
      events,
    };
  })(),
  (() => {
    const bpm = 76;
    const { events, durationSec } = seqToEvents(
      [
        { lh: [43, 54, 59, 62], beats: 3, vel: 0.55 },
        { lh: [38, 52, 57, 61], rh: [66], beats: 1, vel: 0.68 },
        { rh: [69], beats: 1 },
        { rh: [67], beats: 1 },
        { lh: [43, 54, 59, 62], rh: [66], beats: 1 },
        { rh: [61], beats: 1 },
        { rh: [59], beats: 1 },
        { lh: [38, 52, 57, 61], rh: [61], beats: 1 },
        { rh: [62], beats: 1 },
        { rh: [57], beats: 1 },
        { lh: [43, 54, 59, 62], rh: [66], beats: 3 },
      ],
      bpm
    );
    return {
      id: 'gymnopedie_1',
      title: 'Gymnopédie No. 1',
      composer: 'Erik Satie',
      difficulty: 'Intermediate',
      bpm,
      recommendedVoice: 'upright',
      durationSec,
      events,
    };
  })(),
  (() => {
    const bpm = 80;
    const { events, durationSec } = seqToEvents(
      [
        { rh: [66], lh: [38, 50], beats: 1 },
        { rh: [64], lh: [45, 57], beats: 1 },
        { rh: [62], lh: [47, 54], beats: 1 },
        { rh: [61], lh: [42, 54], beats: 1 },
        { rh: [59], lh: [43, 55], beats: 1 },
        { rh: [57], lh: [38, 50], beats: 1 },
        { rh: [59], lh: [43, 55], beats: 1 },
        { rh: [61], lh: [45, 57], beats: 1 },
        { rh: [62, 66], lh: [38, 50], beats: 2 },
      ],
      bpm
    );
    return {
      id: 'canon_in_d',
      title: 'Canon in D (Pachelbel)',
      composer: 'Johann Pachelbel',
      difficulty: 'Intermediate',
      bpm,
      recommendedVoice: 'strings',
      durationSec,
      events,
    };
  })(),
  (() => {
    const bpm = 64;
    const events: SongNoteEvent[] = [];
    const patterns = [
      { bass: [37, 49], arp: [56, 61, 64] },
      { bass: [37, 49], arp: [56, 61, 64] },
      { bass: [35, 47], arp: [56, 61, 64], mel: 68 },
      { bass: [33, 45], arp: [57, 61, 64], mel: 68 },
      { bass: [30, 42], arp: [57, 62, 66], mel: 69 },
      { bass: [32, 44], arp: [56, 60, 66], mel: 68 },
      { bass: [32, 44], arp: [56, 61, 64], mel: 66 },
      { bass: [37, 49], arp: [56, 61, 64], mel: 64 },
    ];
    let t = 0.25;
    const step = 0.28;
    patterns.forEach((p) => {
      p.bass.forEach((b) =>
        events.push({ midi: b, time: t, duration: step * 5.6, velocity: 0.58, hand: 'left' })
      );
      if (p.mel) {
        events.push({ midi: p.mel, time: t, duration: step * 2.9, velocity: 0.78, hand: 'right' });
      }
      for (let rep = 0; rep < 2; rep++) {
        p.arp.forEach((n, idx) => {
          events.push({
            midi: n,
            time: t + (rep * 3 + idx) * step,
            duration: step * 1.4,
            velocity: 0.45 + idx * 0.05,
            hand: 'right',
          });
        });
      }
      t += step * 6;
    });
    return {
      id: 'moonlight_sonata',
      title: 'Moonlight Sonata (1st Mvt)',
      composer: 'Ludwig van Beethoven',
      difficulty: 'Advanced',
      bpm,
      recommendedVoice: 'grand',
      durationSec: t + 0.9,
      events,
    };
  })(),
  (() => {
    const bpm = 76;
    const { events, durationSec } = seqToEvents(
      [
        { lh: [36, 48, 55, 60], rh: [67], beats: 1.5, vel: 0.74 },
        { rh: [68], beats: 0.5 },
        { rh: [67], beats: 1 },
        { lh: [32, 44, 51, 56], rh: [63], beats: 1.5, vel: 0.72 },
        { rh: [65], beats: 0.5 },
        { rh: [63], beats: 1 },
        { lh: [31, 43, 50, 55], rh: [62], beats: 1.5, vel: 0.76 },
        { rh: [60], beats: 0.5 },
        { rh: [59], beats: 1 },
        { lh: [36, 48, 55], rh: [60, 63, 67, 72], beats: 3, vel: 0.8 },
      ],
      bpm
    );
    return {
      id: 'nocturne_cm',
      title: 'Nocturne in C Minor',
      composer: 'Concert Etude',
      difficulty: 'Advanced',
      bpm,
      recommendedVoice: 'grand',
      durationSec,
      events,
    };
  })(),
];

export const PIANO_LESSONS: LessonExercise[] = [
  {
    id: 'lesson_c_pos',
    title: 'Middle C Five-Finger Walk',
    level: 'Beginner',
    category: 'Notes',
    description: 'Locate Middle C (C4) and play the first five white keys ascending cleanly.',
    targetSequence: [[60], [62], [64], [65], [67]],
    hintText: 'Play C4 → D4 → E4 → F4 → G4 one note at a time.',
  },
  {
    id: 'lesson_major_triads',
    title: 'Primary Major Chords (C, F, G)',
    level: 'Beginner',
    category: 'Chords',
    description: 'Build the three foundational major triads simultaneously using 3 fingers.',
    targetSequence: [
      [60, 64, 67],
      [65, 69, 72],
      [67, 71, 74],
      [60, 64, 67],
    ],
    hintText: 'Hold C Major (C4-E4-G4), F Major (F4-A4-C5), G Major (G4-B4-D5), then resolve to C.',
  },
  {
    id: 'lesson_c_scale',
    title: 'C Major Full Octave Scale',
    level: 'Beginner',
    category: 'Scales',
    description: 'Play the complete C Major scale from C4 up to C5.',
    targetSequence: [[60], [62], [64], [65], [67], [69], [71], [72]],
    hintText: 'Follow the illuminated notes from C4 through B4 to C5.',
  },
  {
    id: 'lesson_harmonic_minor',
    title: 'A Harmonic Minor Drama',
    level: 'Intermediate',
    category: 'Scales',
    description: 'Master the raised 7th (G#) that creates classical tension in minor keys.',
    targetSequence: [[57], [59], [60], [62], [64], [65], [68], [69]],
    hintText: 'A3 → B3 → C4 → D4 → E4 → F4 → G#4 → A4.',
  },
  {
    id: 'lesson_two_hand_cadence',
    title: 'Left-Right Hand Harmony',
    level: 'Intermediate',
    category: 'Technique',
    description: 'Coordinate deep left-hand bass roots with bright right-hand minor chords.',
    targetSequence: [
      [45, 60, 64, 69],
      [41, 57, 60, 65],
      [43, 59, 62, 67],
      [45, 60, 64, 69],
    ],
    hintText: 'Strike bass root + right-hand triad together on each step.',
  },
  {
    id: 'lesson_jazz_voicings',
    title: 'Jazz ii7 – V7 – Imaj7 Voicings',
    level: 'Advanced',
    category: 'Chords',
    description: 'Play lush four-note seventh chords in the key of C Major.',
    targetSequence: [
      [50, 60, 64, 65, 69],
      [43, 59, 62, 65, 69],
      [48, 59, 62, 64, 67],
    ],
    hintText: 'Dm9 → G13 → Cmaj9: listen to the smooth top-voice resolution.',
  },
];
