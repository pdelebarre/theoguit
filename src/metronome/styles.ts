/**
 * Backing-track styles: pure data plus the function that turns one beat of a style into hits.
 *
 * Patterns are one bar of step strings, `stepsPerBeat` steps per metronome beat:
 *   drums and keys: `x` accent, `o` normal, `-` ghost, `.` rest (keys: `.` lets the chord ring on);
 *   bass (E2–D#3 roots): `R` root, `3` third, `5` fifth, `6` sixth, `7` seventh, `8` octave,
 *         `A` a semitone below the next bar's root (a walking approach), `.` lets the note ring.
 * Progressions have one chord per bar.
 */
import { beatsPerBar, type Meter } from './logic';

export type DrumLane = 'kick' | 'snare' | 'rim' | 'clap' | 'hat' | 'open' | 'ride';
export type Lane = DrumLane | 'bass' | 'keys';

export interface Style {
  id: string;
  emoji: string;
  meter: Meter;
  bpm: number;
  stepsPerBeat: 2 | 4;
  /** Swung eighths: the off-beat eighth lands on the last third of the beat. */
  swing: boolean;
  drums: Partial<Record<DrumLane, string>>;
  bass: string;
  keys: string;
  progression: string[];
}

export interface BandEvent {
  lane: Lane;
  /** Where in the beat it sounds: 0 = on the beat, 0.5 = halfway to the next. */
  at: number;
  /** Length in beats. */
  len: number;
  velocity: number;
  /** MIDI notes (bass and keys only). */
  notes?: number[];
}

export const DRUM_LANES: readonly DrumLane[] = ['kick', 'snare', 'rim', 'clap', 'hat', 'open', 'ride'];

export const STYLES: readonly Style[] = [
  {
    id: 'rock', emoji: '🎸', meter: '4/4', bpm: 112, stepsPerBeat: 4, swing: false,
    drums: { kick: 'x.......x.o.....', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' },
    bass: 'R.R.R.R.R.R.R.R.', keys: 'x.......o.......',
    progression: ['A', 'G', 'D', 'A'],
  },
  {
    id: 'pop', emoji: '🎤', meter: '4/4', bpm: 100, stepsPerBeat: 4, swing: false,
    drums: { kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' },
    bass: 'R.....R.R...5...', keys: 'x..o..x...o.x...',
    progression: ['C', 'G', 'Am', 'F'],
  },
  {
    id: 'country', emoji: '🤠', meter: '4/4', bpm: 120, stepsPerBeat: 4, swing: false,
    drums: { kick: 'x.......x.......', snare: '-.-.x.-.-.-.x.-.' },
    bass: 'R.......5.......', keys: '....x.......x...',
    progression: ['G', 'G', 'C', 'D'],
  },
  {
    id: 'folk', emoji: '🪕', meter: '4/4', bpm: 96, stepsPerBeat: 4, swing: false,
    drums: { kick: 'x.......x.......', rim: '....o.......o...', hat: '-...-...-...-...' },
    bass: 'R.......5.......', keys: 'x..o..o.x..o..o.',
    progression: ['D', 'G', 'D', 'A'],
  },
  {
    id: 'blues', emoji: '🎷', meter: '4/4', bpm: 92, stepsPerBeat: 4, swing: true,
    drums: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' },
    bass: 'R.3.5.6.7.6.5.3.', keys: '....x.......x...',
    progression: ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'],
  },
  {
    id: 'jazz', emoji: '🎺', meter: '4/4', bpm: 140, stepsPerBeat: 4, swing: true,
    drums: { ride: 'o...o.o.o...o.o.', hat: '....o.......o...', kick: '-...-...-...-...' },
    bass: 'R...3...5...A...', keys: 'x.....o.........',
    progression: ['Dm7', 'G7', 'Cmaj7', 'A7'],
  },
  {
    id: 'funk', emoji: '🕺', meter: '4/4', bpm: 100, stepsPerBeat: 4, swing: false,
    drums: { kick: 'x.....x...x..x..', snare: '....x.....-.x...', hat: 'xoxoxoxoxoxoxoxo' },
    bass: 'R..R..8.R.7.R.5.', keys: '..x..x....x..x..',
    progression: ['Em7', 'Em7', 'A7', 'A7'],
  },
  {
    id: 'reggae', emoji: '🌴', meter: '4/4', bpm: 76, stepsPerBeat: 4, swing: false,
    drums: { kick: '........x.......', rim: '........x.......', hat: 'o.o.o.o.o.o.o.o.' },
    bass: 'R.....5.R...3...', keys: '..x...x...x...x.',
    progression: ['C', 'F', 'G', 'F'],
  },
  {
    id: 'bossa', emoji: '🌊', meter: '4/4', bpm: 130, stepsPerBeat: 4, swing: false,
    drums: { kick: 'x..ox..ox..ox..o', rim: 'x..x..x...x..x..', hat: 'o.o.o.o.o.o.o.o.' },
    bass: 'R.....5.R.....5.', keys: 'x..x..x...x..x..',
    progression: ['Dm7', 'G7', 'Cmaj7', 'Cmaj7'],
  },
  {
    id: 'disco', emoji: '🪩', meter: '4/4', bpm: 118, stepsPerBeat: 4, swing: false,
    drums: { kick: 'x...x...x...x...', clap: '....x.......x...', open: '..o...o...o...o.', hat: 'o...o...o...o...' },
    bass: 'R.8.R.8.R.8.R.8.', keys: '..x...x...x...x.',
    progression: ['Am7', 'D7', 'Am7', 'D7'],
  },
  {
    id: 'punk', emoji: '⚡', meter: '4/4', bpm: 176, stepsPerBeat: 4, swing: false,
    drums: { kick: 'x...x...x...x...', snare: '..x...x...x...x.', hat: 'o.o.o.o.o.o.o.o.' },
    bass: 'R.R.R.R.R.R.R.R.', keys: 'x.......x.......',
    progression: ['A', 'D', 'E', 'D'],
  },
  {
    id: 'metal', emoji: '🤘', meter: '4/4', bpm: 100, stepsPerBeat: 4, swing: false,
    drums: { kick: 'xoxoxoxoxoxoxoxo', snare: '....x.......x...', ride: 'o...o...o...o...' },
    bass: 'R.R.R.R.R.R.R.R.', keys: 'x...............',
    progression: ['Em', 'Em', 'C', 'D'],
  },
  {
    id: 'hiphop', emoji: '🎧', meter: '4/4', bpm: 88, stepsPerBeat: 4, swing: true,
    drums: { kick: 'x......x..x.....', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' },
    bass: 'R......R..R.....', keys: 'x.......o.......',
    progression: ['Am7', 'Am7', 'Fmaj7', 'E7'],
  },
  {
    id: 'waltz', emoji: '💃', meter: '3/4', bpm: 132, stepsPerBeat: 2, swing: false,
    drums: { kick: 'x.....', hat: '..o.o.' },
    bass: 'R.....', keys: '..x.x.',
    progression: ['G', 'G', 'D7', 'D7', 'D7', 'D7', 'G', 'G'],
  },
  {
    id: 'ballad', emoji: '🌙', meter: '6/8', bpm: 144, stepsPerBeat: 2, swing: false,
    drums: { kick: 'x...........', snare: '......x.....', hat: 'o.o.o.o.o.o.' },
    bass: 'R.....5.....', keys: 'x.....o.....',
    progression: ['C', 'Am', 'F', 'G'],
  },
  {
    id: 'polka', emoji: '🍺', meter: '2/4', bpm: 120, stepsPerBeat: 4, swing: false,
    drums: { kick: 'x...x...', snare: '..o...o.' },
    bass: 'R...5...', keys: '..x...x.',
    progression: ['C', 'C', 'G7', 'G7', 'G7', 'G7', 'C', 'C'],
  },
];

export function findStyle(id: string | null | undefined): Style | null {
  return STYLES.find((s) => s.id === id) ?? null;
}

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  '6': [0, 4, 7, 9],
};
const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export interface Chord {
  /** The root as written, e.g. 'F#' (for the note formatter). */
  root: string;
  /** What follows the root, e.g. 'm7'. */
  suffix: string;
  pc: number;
  intervals: number[];
}

/** Parses 'A', 'F#m', 'Bb7', 'Dm7', 'Cmaj7', 'C6'. Throws on anything else (style data is checked by tests). */
export function parseChord(symbol: string): Chord {
  const m = /^([A-G])([#b]?)(.*)$/.exec(symbol);
  const intervals = m ? QUALITIES[m[3]!] : undefined;
  if (!m || !intervals) throw new Error(`Unknown chord: ${symbol}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return { root: m[1]! + m[2]!, suffix: m[3]!, pc: (PC[m[1]!]! + acc + 12) % 12, intervals };
}

/** Bass root between E2 (40) and D#3 (51): an octave above a real bass, so phone speakers play it. */
function bassRoot(c: Chord): number {
  return 40 + ((c.pc - 4 + 12) % 12);
}

/** A close keyboard voicing between G3 (55) and about E5: root in C3..B3, low notes lifted an octave. */
export function keysVoicing(c: Chord): number[] {
  const root = 48 + c.pc;
  return c.intervals.map((i) => root + i).map((n) => (n < 55 ? n + 12 : n)).sort((a, b) => a - b);
}

function bassNote(ch: string, chord: Chord, next: Chord): number | null {
  const root = bassRoot(chord);
  const third = chord.intervals[1] ?? 4;
  switch (ch) {
    case 'R': return root;
    case '3': return root + third;
    case '5': return root + 7;
    case '6': return root + 9;
    case '7': return root + (chord.intervals[3] ?? 10);
    case '8': return root + 12;
    case 'A': {
      const target = bassRoot(next);
      return target - 1 < 40 ? target + 11 : target - 1;
    }
    default: return null;
  }
}

const VELOCITY: Record<string, number> = { x: 1, o: 0.7, '-': 0.35 };

/** Offset within the beat of sub-step k (of n), with swung eighths if asked. */
function stepOffset(k: number, n: number, swing: boolean): number {
  if (!swing || n !== 4) return k / n;
  return [0, 1 / 3, 2 / 3, 5 / 6][k]!;
}

/** Steps a note at `step` lasts: until the next non-`.` character in the bar (at least one). */
function ringSteps(pattern: string, step: number): number {
  let n = 1;
  while (step + n < pattern.length && pattern[step + n] === '.') n++;
  return n;
}

/** The chord of bar `bar` (bars count from 0 and loop over the progression). */
export function chordAt(style: Style, bar: number): string {
  const p = style.progression;
  return p[((bar % p.length) + p.length) % p.length]!;
}

/** Every hit of one beat of `style`, in bar `bar` (0-based, loops over the progression). */
export function eventsForBeat(style: Style, bar: number, beat: number): BandEvent[] {
  const n = style.stepsPerBeat;
  const chord = parseChord(chordAt(style, bar));
  const next = parseChord(chordAt(style, bar + 1));
  const out: BandEvent[] = [];
  for (let k = 0; k < n; k++) {
    const step = beat * n + k;
    const at = stepOffset(k, n, style.swing);
    for (const lane of DRUM_LANES) {
      const v = VELOCITY[style.drums[lane]?.[step] ?? '.'];
      if (v) out.push({ lane, at, len: 1 / n, velocity: v });
    }
    const b = bassNote(style.bass[step] ?? '.', chord, next);
    if (b !== null) out.push({ lane: 'bass', at, len: (ringSteps(style.bass, step) / n) * 0.9, velocity: 0.8, notes: [b] });
    const kv = VELOCITY[style.keys[step] ?? '.'];
    if (kv) out.push({ lane: 'keys', at, len: (ringSteps(style.keys, step) / n) * 0.9, velocity: kv * 0.8, notes: keysVoicing(chord) });
  }
  return out;
}

/** Steps in one bar of the style's meter. */
export function stepsPerBar(style: Style): number {
  return beatsPerBar(style.meter) * style.stepsPerBeat;
}
