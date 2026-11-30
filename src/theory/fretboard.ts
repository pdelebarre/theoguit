import { type Note, type PitchClass, fromMidi, midi, parseNote, pitchClass } from './note';
import type { Voicing } from './chord';

export type StringNum = 1 | 2 | 3 | 4 | 5 | 6;

export interface FretPos {
  string: StringNum;
  fret: number;
}

export const STANDARD_TUNING: Record<StringNum, Note> = {
  1: parseNote('E4'),
  2: parseNote('B3'),
  3: parseNote('G3'),
  4: parseNote('D3'),
  5: parseNote('A2'),
  6: parseNote('E2'),
};

/** Highest fret used by exercises. */
export const MAX_FRET = 12;
export const DISPLAY_FRETS = 12;

const ALL_STRINGS: StringNum[] = [1, 2, 3, 4, 5, 6];

export function noteAt(p: FretPos, prefer: 'sharp' | 'flat' = 'sharp'): Note {
  return fromMidi(midi(STANDARD_TUNING[p.string]) + p.fret, prefer);
}

export function positionsOf(
  pc: PitchClass,
  range: { strings?: StringNum[]; minFret?: number; maxFret?: number } = {},
): FretPos[] {
  const { strings = ALL_STRINGS, minFret = 0, maxFret = MAX_FRET } = range;
  const out: FretPos[] = [];
  for (const string of strings) {
    for (let fret = minFret; fret <= maxFret; fret++) {
      if (pitchClass(noteAt({ string, fret })) === pc) out.push({ string, fret });
    }
  }
  return out;
}

/** Sounding notes of a voicing (index 0 = string 6); muted strings (null) are skipped. */
export function voicingNotes(v: Voicing): Note[] {
  const out: Note[] = [];
  v.frets.forEach((fret, i) => {
    if (fret !== null) out.push(noteAt({ string: (6 - i) as StringNum, fret }));
  });
  return out;
}

export function samePos(a: FretPos, b: FretPos): boolean {
  return a.string === b.string && a.fret === b.fret;
}
