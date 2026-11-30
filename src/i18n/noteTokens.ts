import { parseNote, type Note } from '../theory';

const TOKENS: Record<string, string> = {
  C: 'C', D: 'D', E: 'E', F: 'F', G: 'G', A: 'A', B: 'B',
  Cs: 'C#', Ds: 'D#', Fs: 'F#', Gs: 'G#', As: 'A#',
  Db: 'Db', Eb: 'Eb', Gb: 'Gb', Ab: 'Ab', Bb: 'Bb',
  Es: 'E#', Cb: 'Cb',
};

/** Interpolation tokens ({{C}}, {{Cs}}, {{Db}}...) so card text shows notes in the user's naming. */
export function noteTokens(fmt: (n: Note) => string): Record<string, string> {
  return Object.fromEntries(Object.entries(TOKENS).map(([k, v]) => [k, fmt(parseNote(v))]));
}
