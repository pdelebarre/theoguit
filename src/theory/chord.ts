import { intervalAbove, type IntervalName } from './interval';
import type { Note } from './note';

export type ChordQuality = 'maj' | 'min' | '5';

const CHORD_INTERVALS: Record<ChordQuality, IntervalName[]> = {
  maj: ['P1', 'M3', 'P5'],
  min: ['P1', 'm3', 'P5'],
  '5': ['P1', 'P5'],
};

export function chordNotes(root: Note, q: ChordQuality): Note[] {
  return CHORD_INTERVALS[q].map((iv) => intervalAbove(root, iv));
}

const SUFFIX: Record<ChordQuality, '' | 'm' | '5'> = { maj: '', min: 'm', '5': '5' };

export function chordSymbol(root: Note, q: ChordQuality): { root: Note; suffix: '' | 'm' | '5' } {
  return { root, suffix: SUFFIX[q] };
}

/** index 0 = string 6 (low E) ... index 5 = string 1; null = muted. */
export interface Voicing {
  frets: (number | null)[];
  fingers?: (number | null)[];
}

export const OPEN_CHORDS: Record<'C' | 'A' | 'G' | 'E' | 'D' | 'Am' | 'Em' | 'Dm', Voicing> = {
  C: { frets: [null, 3, 2, 0, 1, 0] },
  A: { frets: [null, 0, 2, 2, 2, 0] },
  G: { frets: [3, 2, 0, 0, 0, 3] },
  E: { frets: [0, 2, 2, 1, 0, 0] },
  D: { frets: [null, null, 0, 2, 3, 2] },
  Am: { frets: [null, 0, 2, 2, 1, 0] },
  Em: { frets: [0, 2, 2, 0, 0, 0] },
  Dm: { frets: [null, null, 0, 2, 3, 1] },
};
