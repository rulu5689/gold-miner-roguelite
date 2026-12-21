/**
 * Background music, as data: a seeded groove in A minor pentatonic. Each bar is 16 steps (16th
 * notes); the sound engine schedules these notes with Web Audio. Pure, so it can be tested.
 */

export interface Note {
  /** Step within the bar (0-15). */
  step: number;
  /** MIDI note number. */
  midi: number;
  /** Length in steps. */
  len: number;
}

export interface Bar {
  bass: Note[];
  lead: Note[];
  /** Steps with a hi-hat tick. */
  hats: number[];
}

export const BPM = 100;
export const STEPS_PER_BAR = 16;
/** Seconds per step (16th note). */
export const STEP_SECONDS = 60 / BPM / 4;

/** Chord roots for a 4-bar loop (A minor, F, C, G), as MIDI notes in the bass register. */
const PROGRESSION = [45, 41, 48, 43];
/** A minor pentatonic over two octaves around middle C, for the lead. */
const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79];

/** Small deterministic random generator (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The notes of bar `bar` for a song seeded with `seed`. `intensity` 0 = calm (sparse lead, off-beat
 * hats), 1 = hurry (busier lead, hats on every 8th: the last seconds of a level).
 */
export function barNotes(seed: number, bar: number, intensity: 0 | 1 = 0): Bar {
  const rand = seeded(seed * 7919 + bar * 104729 + intensity);
  const root = PROGRESSION[bar % PROGRESSION.length];
  const bass: Note[] = [
    { step: 0, midi: root, len: 3 },
    { step: 6, midi: root + 12, len: 1 },
    { step: 8, midi: root + 7, len: 3 },
  ];
  if (rand() < 0.5) bass.push({ step: 14, midi: root + 10, len: 1 });

  // Lead: a little melody walking around the scale, starting near the chord.
  const lead: Note[] = [];
  let idx = Math.min(SCALE.length - 1, SCALE.findIndex((n) => n % 12 === root % 12) + 2);
  const rest = intensity ? 0.25 : 0.5;
  for (let step = 0; step < STEPS_PER_BAR; step += 2) {
    if (rand() < rest) continue;
    idx = Math.max(0, Math.min(SCALE.length - 1, idx + Math.floor(rand() * 5) - 2));
    lead.push({ step, midi: SCALE[idx], len: rand() < 0.3 ? 2 : 1 });
  }
  const hats = intensity ? [0, 2, 4, 6, 8, 10, 12, 14] : [2, 6, 10, 14];
  return { bass, lead, hats };
}

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
