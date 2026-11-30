import { intervalAbove, type IntervalName } from './interval';
import type { Note } from './note';

export const MAJOR_STEPS = ['W', 'W', 'H', 'W', 'W', 'W', 'H'] as const;

const MAJOR_DEGREES: IntervalName[] = ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'];

/** 7 spelled notes, one per letter. Any octave on the tonic is carried through. */
export function majorScale(tonic: Note): Note[] {
  return MAJOR_DEGREES.map((iv) => intervalAbove(tonic, iv));
}
