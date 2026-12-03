import { buildOptions } from '../options';
import type { Rng } from '../rng';
import type { Exercise, Option, Template } from '../types';
import {
  MAJOR_KEYS,
  MAJOR_STEPS,
  MUSICAL_ALPHABET,
  fromMidi,
  intervalAbove,
  keyForSignature,
  keySignature,
  majorScale,
  midi,
  noteToString,
  parseNote,
  pitchClass,
  INTERVALS,
  type IntervalName,
  type Note,
} from '../../theory';

const exId = (templateId: string, itemId: string, rng: Rng): string => `${templateId}:${itemId}:${rng.int(0, 1e9)}`;

const stripOctave = (n: Note): Note => ({ letter: n.letter, acc: n.acc });
const noteOpt = (note: Note): Option => ({ text: { key: 'ex.common.note', params: { note: { note } } } });
const wordOpt = (key: string): Option => ({ text: { key } });
const intervalOpt = (interval: IntervalName): Option => ({ text: { key: 'ex.common.interval', params: { interval: { interval } } } });
const semitonesOpt = (count: number): Option => ({ text: { key: 'ex.common.semitones', params: { count } } });

/** Moves a pitch-class note by `semis` (octave-free), spelling the result with the given preference. */
function shift(n: Note, semis: number, prefer: 'sharp' | 'flat'): Note {
  return stripOctave(fromMidi(midi({ ...n, octave: 4 }) + semis, prefer));
}

/** Note answers: neighbours at +-1 and +-2 semitones, never an enharmonic of the correct note. */
function noteDistractors(correct: Note, prefer: 'sharp' | 'flat'): Option[] {
  return [-2, -1, 1, 2]
    .map((d) => shift(correct, d, prefer))
    .filter((n) => pitchClass(n) !== pitchClass(correct))
    .map(noteOpt);
}

/** The `count` candidates closest to the answer: all at distance 1 first, then 2, and so on (random within a distance). */
function nearest<T>(rng: Rng, candidates: T[], distance: (c: T) => number, count = 3): T[] {
  const out: T[] = [];
  const dists = [...new Set(candidates.map(distance))].sort((a, b) => a - b);
  for (const d of dists) {
    out.push(...rng.shuffle(candidates.filter((c) => distance(c) === d)));
    if (out.length >= count) break;
  }
  return out.slice(0, count);
}

const NATURALS: Note[] = MUSICAL_ALPHABET.map((letter) => ({ letter, acc: 0 }));
const SINGLE_ACCIDENTALS = ['C#', 'D#', 'F#', 'G#', 'A#', 'Db', 'Eb', 'Gb', 'Ab', 'Bb'].map(parseNote);
/** Naturals plus the ten single-accidental notes. */
const POOL: Note[] = [...NATURALS, ...SINGLE_ACCIDENTALS];
const ODD_NOTES = ['E#', 'Fb', 'B#', 'Cb'];

const NAME_SET: IntervalName[] = ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'];
const EAR_SET: IntervalName[] = ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'P8'];
const SEMI_SET: IntervalName[] = [...NAME_SET.slice(0, 5), 'TT', ...NAME_SET.slice(5)];

/** The note above `root`, only when it needs at most a single accidental and is not E#/B#/Fb/Cb. */
function spellAbove(root: Note, iv: IntervalName): Note | null {
  try {
    const n = intervalAbove(root, iv);
    return Math.abs(n.acc) <= 1 && !ODD_NOTES.includes(noteToString(n)) ? n : null;
  } catch {
    return null;
  }
}

/** Picks a root and interval whose upper note is easy to spell. */
function pickPair(rng: Rng, set: IntervalName[]): { root: Note; iv: IntervalName; top: Note } {
  for (;;) {
    const root = rng.pick(POOL);
    const iv = rng.pick(set);
    const top = spellAbove(root, iv);
    if (top) return { root, iv, top };
  }
}

/** Interval answers: intervals +-1 semitone from the answer first, then +-2 and so on. */
function intervalDistractors(rng: Rng, answer: IntervalName, set: IntervalName[]): Option[] {
  const semis = INTERVALS[answer].semitones;
  const pool = set.filter((n) => n !== answer);
  return nearest(rng, pool, (n) => Math.abs(INTERVALS[n].semitones - semis)).map(intervalOpt);
}

// T4-1 -------------------------------------------------------------------------------------------
const intervalSemitones: Template = {
  id: 'interval-semitones',
  skillId: 'T4-1',
  generate(rng): Exercise {
    const iv = rng.pick(SEMI_SET);
    const answer = INTERVALS[iv].semitones;
    const itemId = `interval-semitones:${iv}`;
    const pool = Array.from({ length: 12 }, (_, i) => i + 1).filter((n) => n !== answer);
    const distractors = nearest(rng, pool, (n) => Math.abs(n - answer)).map(semitonesOpt);
    const { options, correct } = buildOptions(rng, semitonesOpt(answer), distractors);
    return {
      id: exId('interval-semitones', itemId, rng), templateId: 'interval-semitones',
      itemId,
      skillId: 'T4-1',
      prompt: { text: { key: 'ex.interval-semitones.prompt', params: { interval: { interval: iv } } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T4-2 -------------------------------------------------------------------------------------------
const intervalName: Template = {
  id: 'interval-name',
  skillId: 'T4-2',
  generate(rng): Exercise {
    const { root, iv, top } = pickPair(rng, NAME_SET);
    const itemId = `interval-name:${noteToString(root)}:${iv}`;
    const { options, correct } = buildOptions(rng, intervalOpt(iv), intervalDistractors(rng, iv, NAME_SET));
    return {
      id: exId('interval-name', itemId, rng), templateId: 'interval-name',
      itemId,
      skillId: 'T4-2',
      prompt: { text: { key: 'ex.interval-name.prompt', params: { a: { note: root }, b: { note: top } } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

const intervalAboveTemplate: Template = {
  id: 'interval-above',
  skillId: 'T4-2',
  generate(rng): Exercise {
    const { root, iv, top } = pickPair(rng, NAME_SET);
    const itemId = `interval-above:${noteToString(root)}:${iv}`;
    const prefer = top.acc > 0 ? 'sharp' : top.acc < 0 ? 'flat' : root.acc < 0 ? 'flat' : 'sharp';
    const { options, correct } = buildOptions(rng, noteOpt(top), noteDistractors(top, prefer));
    return {
      id: exId('interval-above', itemId, rng), templateId: 'interval-above',
      itemId,
      skillId: 'T4-2',
      prompt: { text: { key: 'ex.interval-above.prompt', params: { interval: { interval: iv }, note: { note: root } } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T4-3 -------------------------------------------------------------------------------------------
const intervalEar: Template = {
  id: 'interval-ear',
  skillId: 'T4-3',
  generate(rng): Exercise {
    const { root, iv } = pickPair(rng, EAR_SET);
    const octave = rng.pick([3, 4]);
    const lo: Note = { ...root, octave };
    const high = intervalAbove(lo, iv);
    const itemId = `interval-ear:${iv}`;
    const { options, correct } = buildOptions(rng, intervalOpt(iv), intervalDistractors(rng, iv, EAR_SET));
    return {
      id: exId('interval-ear', itemId, rng), templateId: 'interval-ear',
      itemId,
      skillId: 'T4-3',
      prompt: { text: { key: 'ex.interval-ear.prompt' }, media: { kind: 'audio', cue: { type: 'notes-seq', notes: [lo, high] } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T5-1 -------------------------------------------------------------------------------------------
const scaleStepPattern: Template = {
  id: 'scale-step-pattern',
  skillId: 'T5-1',
  generate(rng): Exercise {
    const n = rng.int(1, 7);
    const itemId = `scale-step:${n}`;
    const key = MAJOR_STEPS[n - 1] === 'W' ? 'ex.common.wholeStep' : 'ex.common.halfStep';
    const { options, correct } = buildOptions(rng, wordOpt(key), ['ex.common.wholeStep', 'ex.common.halfStep'].map(wordOpt), 2);
    return {
      id: exId('scale-step-pattern', itemId, rng), templateId: 'scale-step-pattern',
      itemId,
      skillId: 'T5-1',
      prompt: { text: { key: 'ex.scale-step.prompt', params: { from: n, to: n + 1 } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T5-2 -------------------------------------------------------------------------------------------
const scaleDegree: Template = {
  id: 'scale-degree',
  skillId: 'T5-2',
  generate(rng): Exercise {
    const tonic = rng.pick(MAJOR_KEYS);
    const deg = rng.int(2, 7);
    const answer = majorScale(tonic)[deg - 1] as Note;
    const prefer = keySignature(tonic).flats > 0 ? 'flat' : 'sharp';
    const itemId = `scale-degree:${noteToString(tonic)}:${deg}`;
    const { options, correct } = buildOptions(rng, noteOpt(answer), noteDistractors(answer, prefer));
    return {
      id: exId('scale-degree', itemId, rng), templateId: 'scale-degree',
      itemId,
      skillId: 'T5-2',
      prompt: { text: { key: 'ex.scale-degree.prompt', params: { deg, tonic: { note: tonic } } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T5-3 -------------------------------------------------------------------------------------------
const scaleOrder: Template = {
  id: 'scale-order',
  skillId: 'T5-3',
  generate(rng): Exercise {
    const tonic = rng.pick(MAJOR_KEYS);
    const scale = majorScale(tonic);
    const itemId = `scale-order:${noteToString(tonic)}`;
    let perm: number[];
    do perm = rng.shuffle([0, 1, 2, 3, 4, 5, 6]);
    while (perm.every((v, i) => v === i));
    // perm[j] = which scale degree sits at display position j; correctOrder lists positions in scale order.
    const items = perm.map((d) => noteOpt(scale[d] as Note));
    const correctOrder = scale.map((_, d) => perm.indexOf(d));
    return {
      id: exId('scale-order', itemId, rng), templateId: 'scale-order',
      itemId,
      skillId: 'T5-3',
      prompt: { text: { key: 'ex.scale-order.prompt', params: { tonic: { note: tonic } } } },
      type: 'order',
      items,
      correctOrder,
    };
  },
};

// T6-1 / T6-2 ------------------------------------------------------------------------------------
/** Signed place on the circle of fifths: +n for n sharps, -n for n flats. */
const sigOfKey = (key: Note): number => {
  const { sharps, flats } = keySignature(key);
  return sharps - flats;
};
const keyOfSig = (p: number): Note => keyForSignature(Math.abs(p), p >= 0 ? 'sharp' : 'flat');
const SIGS = Array.from({ length: 13 }, (_, i) => i - 6);

const sigOpt = (p: number): Option =>
  p === 0
    ? wordOpt('ex.common.noAccidentals')
    : { text: { key: p > 0 ? 'ex.common.sharps' : 'ex.common.flats', params: { count: Math.abs(p) } } };

/** Neighbouring signatures on the circle of fifths. The 6-sharp and 6-flat keys are enharmonic twins, so they are 12 apart. */
const circleNeighbours = (rng: Rng, p: number): number[] => nearest(rng, SIGS.filter((q) => q !== p), (q) => Math.abs(q - p));

const keySigCount: Template = {
  id: 'key-sig-count',
  skillId: 'T6-1',
  generate(rng): Exercise {
    const key = rng.pick(MAJOR_KEYS);
    const p = sigOfKey(key);
    const itemId = `key-sig-count:${noteToString(key)}`;
    const { options, correct } = buildOptions(rng, sigOpt(p), circleNeighbours(rng, p).map(sigOpt));
    return {
      id: exId('key-sig-count', itemId, rng), templateId: 'key-sig-count',
      itemId,
      skillId: 'T6-1',
      prompt: { text: { key: 'ex.key-sig-count.prompt', params: { tonic: { note: key } } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

const keyFromSig: Template = {
  id: 'key-from-sig',
  skillId: 'T6-2',
  generate(rng): Exercise {
    const p = rng.pick(SIGS);
    const key = keyOfSig(p);
    const itemId = `key-from-sig:${Math.abs(p)}${p >= 0 ? 's' : 'f'}`;
    const promptKey = p === 0 ? 'ex.key-from-sig.none' : p > 0 ? 'ex.key-from-sig.sharps' : 'ex.key-from-sig.flats';
    const { options, correct } = buildOptions(rng, noteOpt(key), circleNeighbours(rng, p).map((q) => noteOpt(keyOfSig(q))));
    return {
      id: exId('key-from-sig', itemId, rng), templateId: 'key-from-sig',
      itemId,
      skillId: 'T6-2',
      prompt: { text: { key: promptKey, params: { count: Math.abs(p) } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

export const THEORY_L2_TEMPLATES: Template[] = [
  intervalSemitones,
  intervalName,
  intervalAboveTemplate,
  intervalEar,
  scaleStepPattern,
  scaleDegree,
  scaleOrder,
  keySigCount,
  keyFromSig,
];
