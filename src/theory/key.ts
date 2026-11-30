import { intervalAbove } from './interval';
import { majorScale } from './scale';
import { parseNote, type Letter, type Note } from './note';

/** Stage 1 major keys (no C#/Cb). */
export const MAJOR_KEYS: Note[] = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'].map(
  parseNote,
);

const SHARP_ORDER: Letter[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER: Letter[] = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

export function keySignature(tonic: Note): { sharps: number; flats: number; accidentals: Note[] } {
  const scale = majorScale({ letter: tonic.letter, acc: tonic.acc });
  const sharps = scale.filter((n) => n.acc > 0).length;
  const flats = scale.filter((n) => n.acc < 0).length;
  const accidentals: Note[] =
    sharps > 0
      ? SHARP_ORDER.slice(0, sharps).map((letter) => ({ letter, acc: 1 }))
      : FLAT_ORDER.slice(0, flats).map((letter) => ({ letter, acc: -1 }));
  return { sharps, flats, accidentals };
}

/** Major key with `count` sharps or flats (0-6; 0 is C). */
export function keyForSignature(count: number, kind: 'sharp' | 'flat'): Note {
  if (!Number.isInteger(count) || count < 0 || count > 6) {
    throw new Error(`Unsupported key signature: ${count} ${kind}s`);
  }
  let key: Note = { letter: 'C', acc: 0 };
  for (let i = 0; i < count; i++) key = intervalAbove(key, kind === 'sharp' ? 'P5' : 'P4');
  return key;
}

