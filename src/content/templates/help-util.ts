import { fromMidi, midi, type Note } from '../../theory';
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
