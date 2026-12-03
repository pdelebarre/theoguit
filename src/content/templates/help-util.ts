import { fromMidi, midi, noteAt, pitchClass, type Note, type StringNum } from '../../theory';
import type { Answer, Exercise, Option, Param, RuleName, Text } from '../types';

export const noteP = (note: Note): Param => ({ note });
export const notesP = (notes: Note[]): Param => ({ notes });
export const listP = (list: Note[]): Param => ({ list });
export const ruleP = (rule: RuleName): Param => ({ rule });
export const intervalP = (interval: Extract<Param, { interval: unknown }>['interval']): Param => ({ interval });

export const stripOctave = (n: Note): Note => ({ letter: n.letter, acc: n.acc });

/** Chromatic path from `from`, `semis` half steps in direction `dir`; `last` (when given) replaces the final note to fix its spelling. */
export function chromaticPath(from: Note, semis: number, dir: 1 | -1, prefer: 'sharp' | 'flat', last?: Note): Note[] {
  const out: Note[] = [stripOctave(from)];
  for (let i = 1; i <= semis; i++) out.push(stripOctave(fromMidi(midi({ ...from, octave: 4 }) + dir * i, prefer)));
  if (last) out[out.length - 1] = stripOctave(last);
  return out;
}

/** A note param of the prompt text. */
export function promptNote(ex: Exercise, name = 'note'): Note {
  const p = ex.prompt.text.params?.[name];
  if (!p || typeof p !== 'object' || !('note' in p)) throw new Error(`no note param ${name}`);
  return p.note;
}

export function promptNumber(ex: Exercise, name: string): number {
  const p = ex.prompt.text.params?.[name];
  if (typeof p !== 'number') throw new Error(`no number param ${name}`);
  return p;
}

export function promptInterval(ex: Exercise): Extract<Param, { interval: unknown }>['interval'] {
  const p = ex.prompt.text.params?.interval;
  if (!p || typeof p !== 'object' || !('interval' in p)) throw new Error('no interval param');
  return p.interval;
}

/** Text of an option (choice exercises only; media options have none). */
export function optionText(o: Option | undefined): Text | null {
  return o && 'text' in o ? o.text : null;
}

export function correctText(ex: Exercise): Text {
  if (ex.type !== 'choice') throw new Error('choice exercise expected');
  const t = optionText(ex.options[ex.correct]);
  if (!t) throw new Error('text option expected');
  return t;
}

/** Text of the option the learner picked, when the answer is a choice. */
export function chosenText(ex: Exercise, answer: Answer | undefined): Text | null {
  if (ex.type !== 'choice' || answer?.type !== 'choice' || answer.index === ex.correct) return null;
  return optionText(ex.options[answer.index]);
}

export function noteParam(t: Text, name = 'note'): Note {
  const p = t.params?.[name];
  if (!p || typeof p !== 'object' || !('note' in p)) throw new Error(`no note param ${name}`);
  return p.note;
}

export function numberParam(t: Text, name = 'count'): number {
  const p = t.params?.[name];
  if (typeof p !== 'number') throw new Error(`no number param ${name}`);
  return p;
}

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Signed distance in half steps from `from` to `to`, folded into -5..6. */
export function signedSemitones(from: Note, to: Note): number {
  const d = (pitchClass(to) - pitchClass(from) + 12) % 12;
  return d > 6 ? d - 12 : d;
}

/** "N is k half steps above/below X" (or "where you started") for a wrong note answer to a step question. */
export function yoursFromNote(chosen: Note, from: Note): Text {
  const d = signedSemitones(from, chosen);
  const params = { note: noteP(chosen), from: noteP(from), count: Math.abs(d) };
  if (d === 0) return { key: 'help.common.yoursSame', params };
  return { key: d > 0 ? 'help.common.yoursAbove' : 'help.common.yoursBelow', params };
}

/** Frets whose note a learner can find without counting: the open string, fret 5 (the next string's open note) and fret 12 (open again). */
export const LANDMARK_FRETS = [0, 5, 12] as const;
export const nearestLandmark = (fret: number): number =>
  LANDMARK_FRETS.reduce((best, l) => (Math.abs(l - fret) < Math.abs(best - fret) ? l : best), 0 as number);

/**
 * Why `answer` sits at `fret` of `string`: the chromatic walk from the nearest landmark (open string, fret 5 or fret 12),
 * or a plain statement when the fret itself is a landmark.
 */
export function fretPathWhy(string: number, fret: number, answer: Note): Text {
  const note = noteP(stripOctave(answer));
  if (fret === 0 || fret === 12) return { key: 'help.fretpath.whyAtOpen', params: { string, note } };
  if (fret === 5) return { key: 'help.fretpath.whyAtFive', params: { string, note } };
  const { from, path } = fretWalk(string, fret, answer);
  const key = from === 0 ? 'whyOpen' : from === 5 ? 'whyFive' : 'whyTwelve';
  return { key: `help.fretpath.${key}`, params: { string, fret, note, path: notesP(path) } };
}

/** The nearest landmark fret and the chromatic notes from it up/down to `fret`. */
export function fretWalk(string: number, fret: number, answer: Note): { from: number; path: Note[] } {
  const from = nearestLandmark(fret);
  const dir = fret >= from ? 1 : -1;
  const prefer = answer.acc < 0 ? 'flat' : answer.acc > 0 ? 'sharp' : dir === 1 ? 'sharp' : 'flat';
  const start = noteAt({ string: string as StringNum, fret: from });
  return { from, path: chromaticPath(start, Math.abs(fret - from), dir, prefer, answer) };
}

/** A note param that also shows its common name when spelled unusually (E♯ (= F), C♭ (= B)). */
export const noteAltP = (note: Note): Param => ({ note: stripOctave(note), alt: true });

/** Param `name` of an option text, as a number. */
export const optionNumber = (t: Text, name: string): number => {
  const p = t.params?.[name];
  if (typeof p !== 'number') throw new Error(`no number param ${name}`);
  return p;
};

/** The chord of a text's `chord` param. */
export function chordParam(t: Text): { root: Note; q: 'maj' | 'min' | '5' } {
  const p = t.params?.chord;
  if (!p || typeof p !== 'object' || !('chord' in p)) throw new Error('no chord param');
  return p.chord;
}
