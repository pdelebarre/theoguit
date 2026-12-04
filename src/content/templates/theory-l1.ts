import { buildOptions } from '../options';
import {
  cap,
  chosenText,
  chromaticPath,
  correctText,
  noteP,
  noteParam,
  notesP,
  numberParam,
  promptNote,
  ruleP,
  signedSemitones,
  yoursFromNote,
} from './help-util';
import { chromaticOffsets, noteStep, notesDemo, voiced, yoursAmong } from './demo-util';
import type { Rng } from '../rng';
import type { Answer, Demo, DemoStep, Exercise, Option, Template, Text } from '../types';
import {
  BEATS,
  MUSICAL_ALPHABET,
  NATURAL_SEMITONES,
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

/** Suffix of the step-apply prompt key: WholeUp, WholeDown, HalfUp or HalfDown. */
const stepSuffix = (ex: Exercise): string => cap(ex.prompt.text.key.split('.').pop() as string);

/** Beats as text: whole numbers plain, halves as a vulgar fraction. */
const fmtBeats = (b: number): string => (Number.isInteger(b) ? String(b) : `${Math.floor(b) || ''}½`);

const HALF_GAP: Text = { key: 'demo.gap.half' };
const nP = (note: Note) => ({ note: stripOctave(note) });

/** Show me for a chromatic walk of `semis` half steps from `x` to `right` (sharp-flat, step-apply). */
function walkDemo(ex: Exercise, answer: Answer | undefined, dir: 1 | -1, semis: number): Demo {
  const x = promptNote(ex);
  const right = noteParam(correctText(ex));
  const prefer = x.acc > 0 ? 'sharp' : x.acc < 0 ? 'flat' : dir === 1 ? 'sharp' : 'flat';
  const notes = chromaticPath(x, semis, dir, prefer, right);
  const voices = voiced(notes, chromaticOffsets(notes.length, dir));
  const half = dir === 1 ? 'demo.halfUp' : 'demo.halfDown';
  const steps: DemoStep[] = notes.map((n, i) =>
    noteStep(voices, i, i === 0
      ? { key: 'demo.start', params: { note: nP(n) } }
      : i === semis && semis === 2
        ? { key: dir === 1 ? 'demo.wholeUp' : 'demo.wholeDown', params: { note: nP(n) } }
        : { key: half, params: { note: nP(n) } }),
  );
  return notesDemo({ kind: 'notes', layout: 'line', notes, gaps: Array<Text>(semis).fill(HALF_GAP) }, steps, [semis], yoursAmong(notes, ex, answer));
}

/** Show me for a bar of note values: beats add up value by value, the last step states the result. */
function rhythmDemo(values: NoteValue[], last: Text): Demo {
  let run = 0;
  const steps: DemoStep[] = values.map((v, i) => {
    run += BEATS[v];
    return { focus: [i], caption: i === values.length - 1 ? last : { key: 'demo.beats', params: { total: fmtBeats(run), count: Math.max(1, run) } } };
  });
  return { scene: { kind: 'rhythm', values, beatsPerBar: 4 }, steps, answerFocus: values.map((_, i) => i) };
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
  hint(ex) {
    const n = ex.itemId.split(':')[2];
    return { key: 'help.alphabet-next.hint', params: { note: noteP(promptNote(ex)), count: Number(n) } };
  },
  explain(ex, answer) {
    const [, letter, n] = ex.itemId.split(':') as [string, Letter, string];
    const path = Array.from({ length: Number(n) + 1 }, (_, i): Note => ({ letter: nextLetter(letter, i), acc: 0 }));
    const lines: Text[] = [
      { key: 'help.alphabet-next.why', params: { path: notesP(path), count: Number(n), note: noteP(path[0] as Note), answer: noteP(path[path.length - 1] as Note) } },
    ];
    const c = chosenText(ex, answer);
    if (c) {
      const chosen = noteParam(c);
      const d = (MUSICAL_ALPHABET.indexOf(chosen.letter) - MUSICAL_ALPHABET.indexOf(letter) + 7) % 7;
      const params = { note: noteP(chosen), start: noteP(path[0] as Note), count: Math.min(d, 7 - d) };
      // Signed shortest distance: 1-3 names after the start, or 1-3 names before it.
      lines.push(d === 0
        ? { key: 'help.alphabet-next.yoursSame', params: { note: noteP(chosen) } }
        : { key: d <= 3 ? 'help.alphabet-next.yours' : 'help.alphabet-next.yoursBefore', params });
    }
    return lines;
  },
  demo(ex, answer) {
    const [, letter, n] = ex.itemId.split(':') as [string, Letter, string];
    const count = Number(n);
    const notes = Array.from({ length: 7 }, (_, i): Note => ({ letter: nextLetter(letter, i), acc: 0 }));
    const voices = voiced(notes, notes.map((x) => (NATURAL_SEMITONES[x.letter] - NATURAL_SEMITONES[letter] + 12) % 12));
    const steps = Array.from({ length: count + 1 }, (_, i): DemoStep => {
      const note = nP(notes[i] as Note);
      if (i === 0) return noteStep(voices, i, { key: 'demo.start', params: { note } });
      if (i === count) return noteStep(voices, i, { key: 'demo.land', params: { count, note } });
      // G is followed by A again: the alphabet loops.
      if ((notes[i - 1] as Note).letter === 'G') return noteStep(voices, i, { key: 'demo.wrap', params: { from: nP(notes[i - 1] as Note), note } });
      return noteStep(voices, i, { key: 'demo.count', params: { count: i, note } });
    });
    return notesDemo({ kind: 'notes', layout: 'circle', notes }, steps, [count], yoursAmong(notes, ex, answer));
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
  hint(ex) {
    const x = promptNote(ex);
    const up = ex.prompt.text.key.endsWith('.up');
    // E-F and B-C (going up), F-E and C-B (going down) have no note between them.
    const gap = x.acc === 0 && (up ? x.letter === 'E' || x.letter === 'B' : x.letter === 'F' || x.letter === 'C');
    return { key: `help.sharp-flat.hint${up ? 'Up' : 'Down'}${gap ? 'Gap' : ''}`, params: { note: noteP(x), gaps: ruleP('naturalGaps') } };
  },
  explain(ex, answer) {
    const x = promptNote(ex);
    const up = ex.prompt.text.key.endsWith('.up');
    const right = noteParam(correctText(ex));
    const lines: Text[] = [
      { key: `help.sharp-flat.why${up ? 'Up' : 'Down'}`, params: { note: noteP(x), answer: noteP(right), path: notesP([x, right]) } },
    ];
    const c = chosenText(ex, answer);
    if (c) lines.push(yoursFromNote(noteParam(c), x));
    return lines;
  },
  demo(ex, answer) {
    return walkDemo(ex, answer, ex.prompt.text.key.endsWith('.up') ? 1 : -1, 1);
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
  hint(ex) {
    const x = promptNote(ex);
    return { key: x.acc > 0 ? 'help.enharmonic.hintSharp' : 'help.enharmonic.hintFlat', params: { note: noteP(x) } };
  },
  explain(ex, answer) {
    const x = promptNote(ex);
    const right = noteParam(correctText(ex));
    const low: Note = x.acc > 0 ? { letter: x.letter, acc: 0 } : { letter: nextLetter(x.letter, -1), acc: 0 };
    const high: Note = x.acc > 0 ? { letter: nextLetter(x.letter, 1), acc: 0 } : { letter: x.letter, acc: 0 };
    const lines: Text[] = [{ key: 'help.enharmonic.why', params: { a: noteP(x), b: noteP(right), low: noteP(low), high: noteP(high) } }];
    const c = chosenText(ex, answer);
    if (c) {
      const chosen = noteParam(c);
      lines.push({ key: 'help.enharmonic.yours', params: { note: noteP(chosen), from: noteP(x), count: Math.abs(signedSemitones(x, chosen)) } });
    }
    return lines;
  },
  demo(ex, answer) {
    const x = promptNote(ex);
    const right = noteParam(correctText(ex));
    const low: Note = x.acc > 0 ? { letter: x.letter, acc: 0 } : { letter: nextLetter(x.letter, -1), acc: 0 };
    const high: Note = x.acc > 0 ? { letter: nextLetter(x.letter, 1), acc: 0 } : { letter: x.letter, acc: 0 };
    const notes = [low, stripOctave(x), right, high];
    const voices = voiced(notes, [0, 1, 1, 2]);
    const steps: DemoStep[] = [
      noteStep(voices, 0, { key: 'demo.start', params: { note: nP(low) } }),
      noteStep(voices, 1, { key: 'demo.halfUp', params: { note: nP(x) } }),
      noteStep(voices, 3, { key: 'demo.halfUp', params: { note: nP(high) } }),
      noteStep(voices, 2, { key: 'demo.sameSound', params: { a: nP(x), b: nP(right) } }),
    ];
    const gaps = [HALF_GAP, { key: 'demo.gap.same' }, HALF_GAP];
    return notesDemo({ kind: 'notes', layout: 'line', notes, gaps }, steps, [2], yoursAmong(notes, ex, answer));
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
  hint(ex) {
    return { key: 'help.step-identify.hint', params: { a: noteP(promptNote(ex, 'a')), b: noteP(promptNote(ex, 'b')), frets: ruleP('stepFrets'), gaps: ruleP('naturalGaps') } };
  },
  explain(ex, answer) {
    const a = promptNote(ex, 'a');
    const b = promptNote(ex, 'b');
    const semis = (pitchClass(b) - pitchClass(a) + 12) % 12;
    const kind = correctText(ex).key.replace('ex.common.', '');
    const path = chromaticPath(a, semis, 1, a.acc < 0 ? 'flat' : 'sharp', b);
    const lines: Text[] = [
      { key: `help.step-identify.why${kind === 'halfStep' ? 'Half' : kind === 'wholeStep' ? 'Whole' : 'Neither'}`, params: { a: noteP(a), b: noteP(b), path: notesP(path), count: semis } },
    ];
    const c = chosenText(ex, answer);
    if (c) {
      const chosen = c.key === 'ex.common.halfStep' ? 'Half' : c.key === 'ex.common.wholeStep' ? 'Whole' : 'Neither';
      lines.push({ key: `help.step-identify.yours${chosen}`, params: { a: noteP(a), b: noteP(b), count: semis } });
    }
    return lines;
  },
  demo(ex) {
    const a = promptNote(ex, 'a');
    const b = promptNote(ex, 'b');
    const semis = (pitchClass(b) - pitchClass(a) + 12) % 12;
    const notes = chromaticPath(a, semis, 1, a.acc < 0 ? 'flat' : 'sharp', b);
    const voices = voiced(notes, chromaticOffsets(notes.length));
    const kind = correctText(ex).key === 'ex.common.halfStep' ? 'half' : correctText(ex).key === 'ex.common.wholeStep' ? 'whole' : 'neither';
    const steps = notes.map((n, i): DemoStep => noteStep(voices, i, i === 0
      ? { key: 'demo.start', params: { note: nP(n) } }
      : i === semis
        ? { key: `demo.stepKind.${kind}`, params: { count: semis } }
        : { key: 'demo.halfCount', params: { note: nP(n), count: i } }));
    return notesDemo({ kind: 'notes', layout: 'line', notes, gaps: Array<Text>(semis).fill(HALF_GAP) }, steps, [0, semis], undefined, false);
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
  hint(ex) {
    return { key: `help.step-apply.hint${stepSuffix(ex)}`, params: { note: noteP(promptNote(ex)), gaps: ruleP('naturalGaps') } };
  },
  explain(ex, answer) {
    const x = promptNote(ex);
    const suffix = stepSuffix(ex);
    const dir = suffix.endsWith('Up') ? 1 : -1;
    const semis = suffix.startsWith('Whole') ? 2 : 1;
    const right = noteParam(correctText(ex));
    const prefer = x.acc > 0 ? 'sharp' : x.acc < 0 ? 'flat' : dir === 1 ? 'sharp' : 'flat';
    const lines: Text[] = [
      { key: `help.step-apply.why${suffix}`, params: { note: noteP(x), answer: noteP(right), path: notesP(chromaticPath(x, semis, dir, prefer, right)) } },
    ];
    const c = chosenText(ex, answer);
    if (c) lines.push(yoursFromNote(noteParam(c), x));
    return lines;
  },
  demo(ex, answer) {
    const suffix = stepSuffix(ex);
    return walkDemo(ex, answer, suffix.endsWith('Up') ? 1 : -1, suffix.startsWith('Whole') ? 2 : 1);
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
  hint() {
    return { key: 'help.rhythm-beats.hint' };
  },
  explain(ex, answer) {
    const v = ex.itemId.split(':')[1] as NoteValue;
    const lines: Text[] = [{ key: `help.rhythm-beats.why${cap(v)}` }];
    const c = chosenText(ex, answer);
    if (c) {
      const beats = c.key === 'ex.common.halfBeat' ? 0.5 : numberParam(c);
      const name = (Object.keys(BEATS) as NoteValue[]).find((k) => BEATS[k] === beats);
      lines.push(name ? { key: `help.rhythm-beats.yours${cap(name)}` } : { key: 'help.rhythm-beats.yoursOther', params: { count: beats } });
    }
    return lines;
  },
  demo(ex) {
    const v = ex.itemId.split(':')[1] as NoteValue;
    const b = BEATS[v];
    const last: Text = v === 'whole' ? { key: 'demo.wholeBar' } : b < 1 ? { key: 'demo.eachHalf' } : { key: 'demo.eachLasts', params: { total: fmtBeats(b), count: b } };
    return rhythmDemo(Array<NoteValue>(4 / b).fill(v), last);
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
  hint(ex) {
    return { key: ex.prompt.text.key.endsWith('.complete') ? 'help.rhythm-bar.hintComplete' : 'help.rhythm-bar.hintCount', params: { values: ruleP('beatValues') } };
  },
  explain(ex, answer) {
    const values = ex.prompt.media?.kind === 'rhythm' ? ex.prompt.media.values : [];
    const sum = values.map((v) => fmtBeats(BEATS[v])).join(' + ');
    const t = total(values);
    const complete = ex.prompt.text.key.endsWith('.complete');
    const lines: Text[] = [
      complete
        ? t === 4
          ? { key: 'help.rhythm-bar.whyYes', params: { sum } }
          : { key: 'help.rhythm-bar.whyNo', params: { sum, total: fmtBeats(t), count: t } }
        : { key: 'help.rhythm-bar.whyCount', params: { sum, count: t } },
    ];
    const c = chosenText(ex, answer);
    if (c) {
      if (c.key === 'ex.common.yes') lines.push({ key: 'help.rhythm-bar.yoursYes', params: { total: fmtBeats(t), count: t } });
      else if (c.key === 'ex.common.no') lines.push({ key: 'help.rhythm-bar.yoursNo' });
      else {
        const n = numberParam(c);
        lines.push({ key: `help.rhythm-bar.yours${n > t ? 'Over' : 'Under'}`, params: { count: n, diff: fmtBeats(Math.abs(n - t)) } });
      }
    }
    return lines;
  },
  demo(ex) {
    const values = ex.prompt.media?.kind === 'rhythm' ? ex.prompt.media.values : [];
    const t = total(values);
    const params = { total: fmtBeats(t), count: t };
    const last: Text = !ex.prompt.text.key.endsWith('.complete')
      ? { key: 'demo.barSum', params }
      : t === 4 ? { key: 'demo.fullBar', params } : { key: 'demo.notFullBar', params };
    return rhythmDemo(values, last);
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
