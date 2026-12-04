import { NATURAL_SEMITONES, midi, type Note } from '../../theory';
import { chosenText, noteParam } from './help-util';
import type { Answer, Demo, DemoStep, Exercise, Text } from '../types';

/**
 * Gives each note the octave that puts it `offsets[i]` half steps from the first note (sounding at `startOctave`),
 * so a rising path keeps rising across B→C instead of wrapping down, and an enharmonic pair sounds the same.
 */
export function voiced(notes: Note[], offsets: number[], startOctave = 4): Note[] {
  const first = notes[0];
  if (!first) return [];
  const m0 = midi({ letter: first.letter, acc: first.acc, octave: startOctave });
  return notes.map((n, i) => {
    const target = m0 + (offsets[i] ?? 0);
    return { letter: n.letter, acc: n.acc, octave: (target - NATURAL_SEMITONES[n.letter] - n.acc) / 12 - 1 };
  });
}

/** Offsets of a chromatic path: one half step per note in direction `dir`. */
export const chromaticOffsets = (length: number, dir: 1 | -1 = 1): number[] => Array.from({ length }, (_, i) => i * dir);

/** Running sums of step sizes, starting at 0 (e.g. the major scale's W W H … pattern). */
export const runningOffsets = (sizes: number[]): number[] => sizes.reduce<number[]>((acc, s) => [...acc, (acc[acc.length - 1] ?? 0) + s], [0]);

/** A step lighting `index`, sounding the voiced note at that index. */
export const noteStep = (voices: Note[], index: number, caption?: Text): DemoStep => {
  const v = voices[index];
  return { focus: [index], ...(caption ? { caption } : {}), ...(v ? { sound: { type: 'note' as const, note: v } } : {}) };
};

const sameSpelling = (a: Note, b: Note): boolean => a.letter === b.letter && a.acc === b.acc;

/** Indices of scene notes spelled like the learner's wrong note pick (undefined when the pick is not a note in the scene). */
export function yoursAmong(notes: Note[], ex: Exercise, answer: Answer | undefined): number[] | undefined {
  const c = chosenText(ex, answer);
  if (!c || c.key !== 'ex.common.note') return undefined;
  const chosen = noteParam(c);
  const at = notes.flatMap((n, i) => (sameSpelling(n, chosen) ? [i] : []));
  return at.length ? at : undefined;
}

/** A notes demo whose answer is the chip(s) in `answer`, also the Your-turn target. */
export function notesDemo(
  scene: Extract<Demo['scene'], { kind: 'notes' }>,
  steps: DemoStep[],
  answerFocus: number[],
  yours: number[] | undefined,
  tappable = true,
): Demo {
  return { scene, steps, answerFocus, ...(yours ? { yours } : {}), ...(tappable ? { tapTarget: answerFocus } : {}) };
}
