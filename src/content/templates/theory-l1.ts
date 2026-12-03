import { buildOptions } from '../options';
import type { Rng } from '../rng';
import type { Exercise, Option, Template, Text } from '../types';
import {
  BEATS,
  MUSICAL_ALPHABET,
  fromMidi,
  midi,
  nextLetter,
  noteToString,
  parseNote,
  pitchClass,
  type Letter,
  type Note,
  type NoteValue,
} from '../../theory';

const exId = (templateId: string, itemId: string, rng: Rng): string => `${templateId}:${itemId}:${rng.int(0, 1e9)}`;

const stripOctave = (n: Note): Note => ({ letter: n.letter, acc: n.acc });
const noteOpt = (note: Note): Option => ({ text: { key: 'ex.common.note', params: { note: { note } } } });
const wordOpt = (key: string): Option => ({ text: { key } });

/** Moves a pitch-class note by `semis` (octave-free), spelling the result with the given preference. */
function shift(n: Note, semis: number, prefer: 'sharp' | 'flat'): Note {
  return stripOctave(fromMidi(midi({ ...n, octave: 4 }) + semis, prefer));
}

/** Note answers: distractors are the correct note's neighbours at +-1 and +-2 semitones, same spelling preference. */
function noteDistractors(correct: Note, prefer: 'sharp' | 'flat'): Option[] {
  return [-2, -1, 1, 2]
    .map((d) => shift(correct, d, prefer))
    .filter((n) => pitchClass(n) !== pitchClass(correct))
    .map(noteOpt);
}

const NATURALS: Note[] = MUSICAL_ALPHABET.map((letter) => ({ letter, acc: 0 }));
const SINGLE_ACCIDENTALS = ['C#', 'D#', 'F#', 'G#', 'A#', 'Db', 'Eb', 'Gb', 'Ab', 'Bb'].map(parseNote);
/** Naturals plus the ten single-accidental notes; no E#/Fb/B#/Cb or double accidentals in level 1. */
const POOL: Note[] = [...NATURALS, ...SINGLE_ACCIDENTALS];

// T1-1 -------------------------------------------------------------------------------------------
const alphabetNext: Template = {
  id: 'alphabet-next',
  skillId: 'T1-1',
  generate(rng) {
    const letter = rng.pick(MUSICAL_ALPHABET);
    const n = rng.pick([1, 1, 2, 3, 4]);
    const answer: Letter = nextLetter(letter, n);
    const itemId = `alphabet-next:${letter}:${n}`;
    // Letter answers: neighbouring letters of the correct one (naturals only here).
    const distractors = [-2, -1, 1, 2].map((d) => noteOpt({ letter: nextLetter(answer, d), acc: 0 }));
    const { options, correct } = buildOptions(rng, noteOpt({ letter: answer, acc: 0 }), distractors);
    const note = { note: { letter, acc: 0 as const } };
    const text: Text = n === 1 ? { key: 'ex.alphabet-next.one', params: { note } } : { key: 'ex.alphabet-next.many', params: { note, n } };
    return { id: exId('alphabet-next', itemId, rng), templateId: 'alphabet-next', itemId, skillId: 'T1-1', prompt: { text }, type: 'choice', options, correct };
  },
};

// T1-2 -------------------------------------------------------------------------------------------
const sharpFlat: Template = {
  id: 'sharp-flat',
  skillId: 'T1-2',
  generate(rng) {
    const x = rng.pick(POOL);
    const dir = rng.pick(['up', 'down'] as const);
    // Going up we write sharps, going down we write flats; accidental notes keep their own kind.
    const prefer = x.acc > 0 ? 'sharp' : x.acc < 0 ? 'flat' : dir === 'up' ? 'sharp' : 'flat';
    const answer = shift(x, dir === 'up' ? 1 : -1, prefer);
    const itemId = `sharp-flat:${noteToString(x)}:${dir}`;
    const { options, correct } = buildOptions(rng, noteOpt(answer), noteDistractors(answer, prefer));
    return {
      id: exId('sharp-flat', itemId, rng), templateId: 'sharp-flat',
      itemId,
      skillId: 'T1-2',
      prompt: { text: { key: `ex.sharp-flat.${dir}`, params: { note: { note: x } } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T1-3 -------------------------------------------------------------------------------------------
const enharmonic: Template = {
  id: 'enharmonic',
  skillId: 'T1-3',
  generate(rng) {
    const x = rng.pick(SINGLE_ACCIDENTALS);
    const prefer = x.acc > 0 ? 'flat' : 'sharp';
    const answer = shift(x, 0, prefer);
    const itemId = `enharmonic:${noteToString(x)}`;
    // Distractors never share the correct pitch class, so the prompt note (an enharmonic of the answer) is excluded.
    const { options, correct } = buildOptions(rng, noteOpt(answer), noteDistractors(answer, prefer));
    return {
      id: exId('enharmonic', itemId, rng), templateId: 'enharmonic',
      itemId,
      skillId: 'T1-3',
      prompt: { text: { key: 'ex.enharmonic.prompt', params: { note: { note: x } } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T2-1 -------------------------------------------------------------------------------------------
const stepIdentify: Template = {
  id: 'step-identify',
  skillId: 'T2-1',
  generate(rng) {
    const a = rng.pick(POOL);
    const kind = rng.pick(['half', 'whole', 'neither'] as const);
    const semis = kind === 'half' ? 1 : kind === 'whole' ? 2 : rng.pick([3, 4, 5]);
    const b = shift(a, semis, a.acc < 0 ? 'flat' : 'sharp');
    const itemId = `step-identify:${noteToString(a)}:${noteToString(b)}`;
    const key = kind === 'half' ? 'ex.common.halfStep' : kind === 'whole' ? 'ex.common.wholeStep' : 'ex.common.neither';
    const all = ['ex.common.halfStep', 'ex.common.wholeStep', 'ex.common.neither'].map(wordOpt);
    const { options, correct } = buildOptions(rng, wordOpt(key), all, 3);
    return {
      id: exId('step-identify', itemId, rng), templateId: 'step-identify',
      itemId,
      skillId: 'T2-1',
      prompt: { text: { key: 'ex.step-identify.prompt', params: { a: { note: a }, b: { note: b } } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T2-2 / T2-3 ------------------------------------------------------------------------------------
const stepApply: Template = {
  id: 'step-apply',
  skillId: 'T2-2',
  generate(rng) {
    const x = rng.pick(POOL);
    const size = rng.pick(['W', 'H'] as const);
    const dir = rng.pick(['up', 'down'] as const);
    const prefer = x.acc > 0 ? 'sharp' : x.acc < 0 ? 'flat' : dir === 'up' ? 'sharp' : 'flat';
    const answer = shift(x, (size === 'W' ? 2 : 1) * (dir === 'up' ? 1 : -1), prefer);
    const itemId = `step-apply:${noteToString(x)}:${size}:${dir}`;
    const { options, correct } = buildOptions(rng, noteOpt(answer), noteDistractors(answer, prefer));
    const key = `ex.step-apply.${size === 'W' ? 'whole' : 'half'}${dir === 'up' ? 'Up' : 'Down'}`;
    return {
      id: exId('step-apply', itemId, rng), templateId: 'step-apply',
      itemId,
      skillId: 'T2-2',
      prompt: { text: { key, params: { note: { note: x } } } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T3-1 -------------------------------------------------------------------------------------------
const VALUES: NoteValue[] = ['whole', 'half', 'quarter', 'eighth'];
const beatsOpt = (beats: number): Option =>
  beats === 0.5 ? wordOpt('ex.common.halfBeat') : { text: { key: 'ex.common.beats', params: { count: beats } } };

const rhythmBeats: Template = {
  id: 'rhythm-beats',
  skillId: 'T3-1',
  generate(rng) {
    const v = rng.pick(VALUES);
    const itemId = `rhythm-beats:${v}`;
    const distractors = [0.5, 1, 2, 3, 4].map(beatsOpt);
    const { options, correct } = buildOptions(rng, beatsOpt(BEATS[v]), distractors);
    return {
      id: exId('rhythm-beats', itemId, rng), templateId: 'rhythm-beats',
      itemId,
      skillId: 'T3-1',
      prompt: { text: { key: `ex.rhythm-beats.${v}` }, media: { kind: 'rhythm', values: [v] } },
      type: 'choice',
      options,
      correct,
    };
  },
};

// T3-2 / T3-3 ------------------------------------------------------------------------------------
const MAX_NOTES = 8;
const total = (vs: NoteValue[]): number => vs.reduce((s, v) => s + BEATS[v], 0);

/** A random bar that adds up to exactly 4 beats. */
function completeBar(rng: Rng): NoteValue[] {
  const bar: NoteValue[] = [];
  let left = 4;
  while (left > 0) {
    const v = rng.pick(VALUES.filter((x) => BEATS[x] <= left));
    bar.push(v);
    left -= BEATS[v];
  }
  return bar;
}

/** A random bar that does not add up to 4 (one value too few or too many). */
function brokenBar(rng: Rng): NoteValue[] {
  for (;;) {
    const bar = completeBar(rng);
    if (rng.next() < 0.5 && bar.length > 1) bar.pop();
    else bar.push(rng.pick(VALUES));
    if (total(bar) !== 4 && bar.length <= MAX_NOTES) return bar;
  }
}

/** A random bar whose total is a whole number of beats (for "how many beats?"). */
function wholeBeatBar(rng: Rng): NoteValue[] {
  for (;;) {
    const bar = Array.from({ length: rng.int(2, 5) }, () => rng.pick(VALUES));
    if (Number.isInteger(total(bar)) && total(bar) <= 8) return bar;
  }
}

const rhythmBar: Template = {
  id: 'rhythm-bar',
  skillId: 'T3-2',
  generate(rng): Exercise {
    const style = rng.pick(['complete', 'count'] as const);
    let bar: NoteValue[];
    let built: { options: Option[]; correct: number };
    if (style === 'complete') {
      bar = rng.next() < 0.5 ? completeBar(rng) : brokenBar(rng);
      const answer = total(bar) === 4 ? 'ex.common.yes' : 'ex.common.no';
      built = buildOptions(rng, wordOpt(answer), ['ex.common.yes', 'ex.common.no'].map(wordOpt), 2);
    } else {
      bar = wholeBeatBar(rng);
      const t = total(bar);
      const distractors = [-2, -1, 1, 2, 3].map((d) => t + d).filter((n) => n >= 1).map(beatsOpt);
      built = buildOptions(rng, beatsOpt(t), distractors);
    }
    const itemId = `rhythm-bar:${bar.join('-')}`;
    return {
      id: exId('rhythm-bar', itemId, rng), templateId: 'rhythm-bar',
      itemId,
      skillId: 'T3-2',
      prompt: { text: { key: `ex.rhythm-bar.${style}` }, media: { kind: 'rhythm', values: bar } },
      type: 'choice',
      ...built,
    };
  },
};

export const THEORY_L1_TEMPLATES: Template[] = [
  alphabetNext,
  sharpFlat,
  enharmonic,
  stepIdentify,
  stepApply,
  rhythmBeats,
  rhythmBar,
];
