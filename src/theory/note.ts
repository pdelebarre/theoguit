export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
export type Accidental = -2 | -1 | 0 | 1 | 2;
export type PitchClass = number;

/** Octave is optional: absent means pitch class only. Octave follows the letter (scientific pitch notation). */
export interface Note {
  letter: Letter;
  acc: Accidental;
  octave?: number;
}

export const MUSICAL_ALPHABET: Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

/** Semitones above C for each natural letter. */
export const NATURAL_SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const mod = (n: number, m: number): number => ((n % m) + m) % m;

export function nextLetter(l: Letter, steps = 1): Letter {
  const i = MUSICAL_ALPHABET.indexOf(l);
  return MUSICAL_ALPHABET[mod(i + steps, 7)] as Letter;
}

const NOTE_RE = /^([A-G])(#{1,2}|b{1,2})?(-?\d+)?$/;

export function parseNote(s: string): Note {
  const m = NOTE_RE.exec(s);
  if (!m) throw new Error(`Invalid note: "${s}"`);
  const letter = m[1] as Letter;
  const accStr = m[2] ?? '';
  const acc = ((accStr.startsWith('#') ? 1 : -1) * accStr.length) as Accidental;
  const note: Note = { letter, acc: accStr ? acc : 0 };
  if (m[3] !== undefined) note.octave = Number(m[3]);
  return note;
}

export function noteToString(n: Note): string {
  const accStr = n.acc > 0 ? '#'.repeat(n.acc) : 'b'.repeat(-n.acc);
  return `${n.letter}${accStr}${n.octave ?? ''}`;
}

export function pitchClass(n: Note): PitchClass {
  return mod(NATURAL_SEMITONES[n.letter] + n.acc, 12);
}

export function midi(n: Note): number {
  if (n.octave === undefined) throw new Error('midi() requires a note with an octave');
  return 12 * (n.octave + 1) + NATURAL_SEMITONES[n.letter] + n.acc;
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export function fromMidi(m: number, prefer: 'sharp' | 'flat'): Note {
  const name = (prefer === 'sharp' ? SHARP_NAMES : FLAT_NAMES)[mod(m, 12)] as string;
  return { ...parseNote(name), octave: Math.floor(m / 12) - 1 };
}

export function isEnharmonic(a: Note, b: Note): boolean {
  if (a.octave !== undefined && b.octave !== undefined) return midi(a) === midi(b);
  return pitchClass(a) === pitchClass(b);
}
