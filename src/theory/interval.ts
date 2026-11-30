import { MUSICAL_ALPHABET, NATURAL_SEMITONES, nextLetter, noteToString, pitchClass } from './note';
import type { Accidental, Note } from './note';

export type IntervalName =
  | 'P1' | 'm2' | 'M2' | 'm3' | 'M3' | 'P4' | 'TT' | 'P5' | 'm6' | 'M6' | 'm7' | 'M7' | 'P8';

/** degree = letter distance (0-7). TT is spelled as an augmented 4th (degree 3). */
export const INTERVALS: Record<IntervalName, { semitones: number; degree: number }> = {
  P1: { semitones: 0, degree: 0 },
  m2: { semitones: 1, degree: 1 },
  M2: { semitones: 2, degree: 1 },
  m3: { semitones: 3, degree: 2 },
  M3: { semitones: 4, degree: 2 },
  P4: { semitones: 5, degree: 3 },
  TT: { semitones: 6, degree: 3 },
  P5: { semitones: 7, degree: 4 },
  m6: { semitones: 8, degree: 5 },
  M6: { semitones: 9, degree: 5 },
  m7: { semitones: 10, degree: 6 },
  M7: { semitones: 11, degree: 6 },
  P8: { semitones: 12, degree: 7 },
};

const NAMES = Object.keys(INTERVALS) as IntervalName[];

export function intervalAbove(root: Note, iv: IntervalName): Note {
  const { semitones, degree } = INTERVALS[iv];
  const letter = nextLetter(root.letter, degree);
  const carry = Math.floor((MUSICAL_ALPHABET.indexOf(root.letter) + degree) / 7);
  const acc =
    NATURAL_SEMITONES[root.letter] + root.acc + semitones - NATURAL_SEMITONES[letter] - 12 * carry;
  if (acc < -2 || acc > 2) {
    throw new Error(`Cannot spell ${iv} above ${noteToString(root)}`);
  }
  const note: Note = { letter, acc: acc as Accidental };
  if (root.octave !== undefined) note.octave = root.octave + carry;
  return note;
}

export function semitonesBetween(a: Note, b: Note): number {
  return (((pitchClass(b) - pitchClass(a)) % 12) + 12) % 12;
}

export function intervalBetween(a: Note, b: Note): IntervalName | null {
  const semis = semitonesBetween(a, b);
  const name = NAMES.find((n) => n !== 'P8' && INTERVALS[n].semitones === semis);
  if (!name) return null;
  try {
    const above = intervalAbove({ letter: a.letter, acc: a.acc }, name);
    return above.letter === b.letter && above.acc === b.acc ? name : null;
  } catch {
    return null;
  }
}
