import { MAX_FRET, NATURAL_SEMITONES, midi, noteAt, type FretPos, type Note, type StringNum } from '../../theory';
import { chosenText, fretWalk, noteParam } from './help-util';
import type { Answer, Demo, DemoStep, Exercise, Param, Text } from '../types';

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

// ---- Fretboard scenes ------------------------------------------------------------------------

export type FretPoint = { pos: FretPos; note: Note };

/** A fretboard point: the position and the (octave-free) note it shows, spelled like `note` (default: sharps). */
export const fretPoint = (pos: FretPos, note?: Note): FretPoint => {
  const n = note ?? noteAt(pos);
  return { pos: { string: pos.string, fret: pos.fret }, note: { letter: n.letter, acc: n.acc } };
};

/** The note a point sounds on a guitar in standard tuning, keeping the point's spelling (E♯ stays E♯, at F's pitch). */
export const soundOf = (p: FretPoint): Note => atPitch(p.note, midi(noteAt(p.pos)));

/** `n` spelled as given, in the octave that makes it sound at MIDI pitch `m` (same pitch class). */
export function atPitch(n: Note, m: number): Note {
  return { letter: n.letter, acc: n.acc, octave: (m - NATURAL_SEMITONES[n.letter] - n.acc) / 12 - 1 };
}

/** A step lighting `focus` (the last index is the one heard). */
export function fretStep(points: FretPoint[], focus: number | number[], caption?: Text): DemoStep {
  const f = Array.isArray(focus) ? focus : [focus];
  const p = points[f[f.length - 1] as number];
  return { focus: f, ...(caption ? { caption } : {}), ...(p ? { sound: { type: 'note' as const, note: soundOf(p) } } : {}) };
}

/** Real pitches of several points, lowest first: a chord or run cue. */
export const pointSounds = (points: FretPoint[]): Note[] =>
  points.map(soundOf).sort((a, b) => midi(a) - midi(b));

const posKey = (p: FretPos): string => `${p.string}:${p.fret}`;

/** The learner's pick on the board: the index of a scene point at that spot, else the spot and its note. */
export function yoursOnBoard(points: FretPoint[], pos: FretPos, note?: Note): Demo['yours'] {
  const at = points.findIndex((p) => posKey(p.pos) === posKey(pos));
  return at >= 0 ? [at] : fretPoint(pos, note);
}

/** Frets around a set of positions: one fret of margin each side, at least `min` frets wide, within 0-12. */
export function fretWindow(positions: FretPos[], min = 4): [number, number] {
  const frets = positions.map((p) => p.fret);
  let lo = Math.max(0, Math.min(...frets) - 1);
  let hi = Math.min(MAX_FRET, Math.max(...frets) + 1);
  while (hi - lo < min) {
    if (hi < MAX_FRET) hi++;
    else if (lo > 0) lo--;
    else break;
  }
  return [lo, hi];
}

const within = (p: FretPos, range: [number, number], strings?: StringNum[]): boolean =>
  p.fret >= range[0] && p.fret <= range[1] && (!strings || strings.includes(p.string));

/**
 * A fretboard demo. The Your-turn target is the accepted positions visible in the scene (default: the answer points);
 * `yours` (the learner's wrong spot) widens the window so it can be shown.
 */
export function boardDemo(o: {
  points: FretPoint[];
  steps: DemoStep[];
  answerFocus: number[];
  yours?: Demo['yours'];
  accepted?: FretPos[];
  /** No Your-turn target (the answer is not a spot to tap). */
  noTap?: boolean;
  strings?: StringNum[];
  fretRange?: [number, number];
}): Demo {
  const extra = o.yours && !Array.isArray(o.yours) ? [o.yours.pos] : [];
  const fretRange = o.fretRange ?? fretWindow([...o.points.map((p) => p.pos), ...extra]);
  const answerPos = o.answerFocus.map((i) => (o.points[i] as FretPoint).pos);
  const tapTarget = (o.accepted ?? answerPos).filter((p) => within(p, fretRange, o.strings)).map((p) => ({ string: p.string, fret: p.fret }));
  return {
    scene: { kind: 'fretboard', fretRange, ...(o.strings ? { strings: o.strings } : {}), points: o.points },
    steps: o.steps,
    answerFocus: o.answerFocus,
    ...(o.yours ? { yours: o.yours } : {}),
    ...(o.noTap ? {} : { tapTarget }),
  };
}

/** The learner's tapped spot on a fret-tap exercise, when the answer is one. */
export const tappedPos = (answer: Answer | undefined): FretPos | null => (answer?.type === 'fret-tap' ? answer.pos : null);

/** A note param (octave-free). */
export const nP = (note: Note): Param => ({ note: { letter: note.letter, acc: note.acc } });

/**
 * The walk `explain` describes for `note` at `fret` of `string`: from the nearest landmark (open string, fret 5 or fret 12)
 * one fret at a time. A landmark answer shows the open string first (then fret 5 or 12) so the learner sees where it comes from.
 */
export function fretPathScene(string: StringNum, fret: number, note: Note): { points: FretPoint[]; steps: DemoStep[] } {
  const at = (f: number, n?: Note): FretPoint => fretPoint({ string, fret: f }, n);
  let points: FretPoint[];
  if (fret === 0) points = [at(0, note)];
  else if (fret === 5 || fret === 12) points = [at(0), at(fret, note)];
  else {
    const { from, path } = fretWalk(string, fret, note);
    const dir = fret >= from ? 1 : -1;
    points = path.map((n, i) => at(from + dir * i, n));
  }
  const last = points.length - 1;
  const steps = points.map((p, i): DemoStep => {
    const f = p.pos.fret;
    if (i === last) {
      const caption: Text = f === 0
        ? { key: 'demo.fret.openFound', params: { string, note: nP(p.note) } }
        : f === 12 ? { key: 'demo.fret.twelveFound', params: { note: nP(p.note) } } : { key: 'demo.fret.found', params: { fret: f, note: nP(p.note) } };
      return fretStep(points, i, caption);
    }
    if (i === 0 && f === 0) return fretStep(points, i, { key: 'demo.fret.open', params: { string, note: nP(p.note) } });
    if (i === 0 && f === 12) return fretStep(points, i, { key: 'demo.fret.twelve', params: { note: nP(p.note) } });
    return fretStep(points, i, { key: 'demo.fret.at', params: { fret: f, note: nP(p.note) } });
  });
  return { points, steps };
}
