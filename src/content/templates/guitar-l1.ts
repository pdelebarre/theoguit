import { buildOptions } from '../options';
import type { Rng } from '../rng';
import type { Answer, Demo, DemoStep, Exercise, Option, Param, Template, Text } from '../types';
import { atPitch, boardDemo, fretPathScene, fretPoint, fretStep, nP, pointSounds, yoursOnBoard, type FretPoint } from './demo-util';
import {
  chordParam,
  chosenText,
  correctText,
  fretPathWhy,
  LANDMARK_FRETS,
  listP,
  nearestLandmark,
  noteP,
  noteParam,
  optionNumber,
  promptNote,
  promptNumber,
  ruleP,
  signedSemitones,
  yoursFromNote,
} from './help-util';
import {
  OPEN_CHORDS,
  STANDARD_TUNING,
  chordNotes,
  fromMidi,
  midi,
  noteAt,
  parseNote,
  pitchClass,
  positionsOf,
  samePos,
  voicingNotes,
  type ChordQuality,
  type FretPos,
  type Note,
  type StringNum,
} from '../../theory';

const exId = (templateId: string, itemId: string, rng: Rng): string => `${templateId}:${itemId}:${rng.int(0, 1e9)}`;

const stripOctave = (n: Note): Note => ({ letter: n.letter, acc: n.acc });
const noteOpt = (note: Note): Option => ({ text: { key: 'ex.common.note', params: { note: { note } } } });
const wordOpt = (key: string): Option => ({ text: { key } });
const stringOpt = (n: number): Option => ({ text: { key: 'ex.common.string', params: { n } } });
const fretOpt = (n: number): Option => ({ text: { key: 'ex.common.fret', params: { n } } });

const ALL_STRINGS: StringNum[] = [1, 2, 3, 4, 5, 6];
const isStringNum = (n: number): n is StringNum => n >= 1 && n <= 6;
const MAX = 12;

/** Note at a position without its octave. */
const plainNoteAt = (p: FretPos, prefer: 'sharp' | 'flat' = 'sharp'): Note => stripOctave(noteAt(p, prefer));
const isNatural = (p: FretPos): boolean => plainNoteAt(p).acc === 0;

/** Moves a note by `semis`, octave-free, with the given spelling preference. */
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

/** Every fret 0-12 on `string` that sounds pitch class `pc`. */
const acceptFor = (pc: ReturnType<typeof pitchClass>, string: StringNum): FretPos[] =>
  positionsOf(pc, { strings: [string], minFret: 0, maxFret: MAX });

/** The learner's tapped spot when it is wrong (not one of `accept`). */
function wrongTap(accept: FretPos[], answer: Answer | undefined): FretPos | null {
  if (answer?.type !== 'fret-tap' || accept.some((p) => samePos(p, answer.pos))) return null;
  return answer.pos;
}

/** A picked note shown on the answer's string: the fret `d` half steps away, when it is on the neck. */
function pickedOnString(pos: FretPos, answerNote: Note, picked: Note): FretPos | null {
  const fret = pos.fret + signedSemitones(answerNote, picked);
  return fret >= 0 && fret <= MAX ? { string: pos.string, fret } : null;
}

/** Show me for "name the note at this spot": the landmark walk to it; a wrong pick shows on the same string. */
function namedSpotDemo(ex: Exercise, pos: FretPos, answer: Answer | undefined): Demo {
  const answerNote = noteParam(correctText(ex));
  const { points, steps } = fretPathScene(pos.string, pos.fret, answerNote);
  const picked = chosenText(ex, answer);
  const at = picked ? pickedOnString(pos, answerNote, noteParam(picked)) : null;
  const yours = picked && at ? yoursOnBoard(points, at, noteParam(picked)) : undefined;
  return boardDemo({ points, steps, answerFocus: [points.length - 1], yours });
}

// G1-1 -------------------------------------------------------------------------------------------
const stringName: Template = {
  id: 'string-name',
  skillId: 'G1-1',
  generate(rng): Exercise {
    const base = { skillId: 'G1-1' as const };
    if (rng.next() < 0.5) {
      // Which string is marked? Answer with its number (1 = thinnest, 6 = thickest).
      const s = rng.pick(ALL_STRINGS);
      const itemId = `string-name:${s}`;
      const { options, correct } = buildOptions(rng, stringOpt(s), ALL_STRINGS.filter((x) => x !== s).map(stringOpt));
      return {
        ...base,
        id: exId('string-name', itemId, rng), templateId: 'string-name',
        itemId,
        prompt: {
          text: { key: 'ex.string-name.which' },
          media: { kind: 'fretboard', marks: [{ pos: { string: s, fret: 0 }, label: 'dot' }], fretRange: [0, 5] },
        },
        type: 'choice',
        options,
        correct,
      };
    }
    // Tap the open string named X. Only strings 5-2 have a note name no other string shares.
    const s = rng.pick([2, 3, 4, 5] as StringNum[]);
    const itemId = `string-name:${s}`;
    return {
      ...base,
      id: exId('string-name', itemId, rng), templateId: 'string-name',
      itemId,
      prompt: { text: { key: 'ex.string-name.tap', params: { note: { note: stripOctave(STANDARD_TUNING[s]) } } } },
      type: 'fret-tap',
      fretRange: [0, 5],
      accept: [{ string: s, fret: 0 }],
    };
  },
  hint(ex): Text {
    if (ex.type === 'choice') return { key: 'help.string-name.hintWhich', params: { lines: ruleP('stringLines') } };
    return { key: 'help.string-name.hintTap', params: { note: noteP(promptNote(ex)), tuning: ruleP('tuning'), e: noteP(stripOctave(STANDARD_TUNING[6])) } };
  },
  explain(ex, answer): Text[] {
    const open = (n: number): Text['params'] => ({ note: noteP(stripOctave(STANDARD_TUNING[n as StringNum])) });
    if (ex.type === 'choice') {
      const n = optionNumber(correctText(ex), 'n');
      const lines: Text[] = [{ key: 'help.string-name.whyWhich', params: { n, ...open(n) } }];
      const picked = chosenText(ex, answer);
      if (picked) {
        const m = optionNumber(picked, 'n');
        lines.push({ key: 'help.string-name.yoursWhich', params: { m, ...open(m) } });
      }
      return lines;
    }
    if (ex.type !== 'fret-tap') return [];
    const target = ex.accept[0] as FretPos;
    const lines: Text[] = [{ key: 'help.string-name.whyTap', params: { note: noteP(promptNote(ex)), n: target.string, tuning: ruleP('tuning') } }];
    if (answer?.type === 'fret-tap') {
      const { string, fret } = answer.pos;
      if (string !== target.string) lines.push({ key: 'help.string-name.yoursTap', params: { m: string, ...open(string) } });
      else if (fret !== 0) lines.push({ key: 'help.string-name.yoursTapFretted' });
    }
    return lines;
  },
  demo(ex, answer) {
    const open = (string: number): FretPoint => fretPoint({ string: string as StringNum, fret: 0 });
    if (ex.type === 'choice') {
      // Count from string 1 (the thinnest) up to the marked one.
      const n = optionNumber(correctText(ex), 'n');
      const points = Array.from({ length: n }, (_, i) => open(i + 1));
      const steps = points.map((p, i) => fretStep(points, i, i === n - 1
        ? { key: 'demo.string.marked', params: { n } }
        : { key: 'demo.string.count', params: { n: i + 1, note: nP(p.note) } }));
      const picked = chosenText(ex, answer);
      const yours = picked ? yoursOnBoard(points, open(optionNumber(picked, 'n')).pos) : undefined;
      return boardDemo({ points, steps, answerFocus: [n - 1], yours, fretRange: [0, 5] });
    }
    if (ex.type !== 'fret-tap') return null;
    // Walk the tuning from string 6 to the asked open string.
    const target = ex.accept[0] as FretPos;
    const points = Array.from({ length: 7 - target.string }, (_, i) => open(6 - i));
    const steps = points.map((p, i) => fretStep(points, i, i === points.length - 1
      ? { key: 'demo.string.found', params: { n: p.pos.string, note: nP(p.note) } }
      : { key: 'demo.string.count', params: { n: p.pos.string, note: nP(p.note) } }));
    const w = wrongTap(ex.accept, answer);
    return boardDemo({ points, steps, answerFocus: [points.length - 1], yours: w ? yoursOnBoard(points, w) : undefined, accepted: ex.accept, fretRange: ex.fretRange });
  },
  // The two E strings frame the tuning the hint recites; the asked string is always one of 2-5.
  hintMarks: (ex) => (ex.type === 'fret-tap' ? [{ string: 6, fret: 0 }, { string: 1, fret: 0 }] : []),
};

// G1-2 -------------------------------------------------------------------------------------------
const fretCount: Template = {
  id: 'fret-count',
  skillId: 'G1-2',
  generate(rng): Exercise {
    const f = rng.int(1, MAX);
    const s = rng.pick(ALL_STRINGS);
    const itemId = `fret-count:${f}`;
    const distractors = [-3, -2, -1, 1, 2, 3].map((d) => f + d).filter((n) => n >= 1 && n <= MAX).map(fretOpt);
    const { options, correct } = buildOptions(rng, fretOpt(f), distractors);
    return {
      id: exId('fret-count', itemId, rng), templateId: 'fret-count',
      itemId,
      skillId: 'G1-2',
      prompt: {
        text: { key: 'ex.fret-count.prompt' },
        media: { kind: 'fretboard', marks: [{ pos: { string: s, fret: f }, label: 'dot' }], fretRange: [0, MAX] },
      },
      type: 'choice',
      options,
      correct,
    };
  },
  hint: () => ({ key: 'help.fret-count.hint' }),
  explain(ex, answer): Text[] {
    const n = optionNumber(correctText(ex), 'n');
    const lines: Text[] = [{ key: 'help.fret-count.why', params: { n } }];
    const picked = chosenText(ex, answer);
    if (picked) {
      const m = optionNumber(picked, 'n');
      lines.push({ key: m < n ? 'help.fret-count.yoursLower' : 'help.fret-count.yoursHigher', params: { m, count: Math.abs(m - n) } });
    }
    return lines;
  },
  demo(ex, answer) {
    if (ex.prompt.media?.kind !== 'fretboard') return null;
    // Count from the nut: one fret at a time, each sounding its note.
    const mark = (ex.prompt.media.marks[0] as { pos: FretPos }).pos;
    const points = Array.from({ length: mark.fret }, (_, i) => fretPoint({ string: mark.string, fret: i + 1 }));
    const steps = points.map((_, i) => fretStep(points, i, { key: i === mark.fret - 1 ? 'demo.fretCount.found' : 'demo.fretCount.step', params: { n: i + 1 } }));
    const picked = chosenText(ex, answer);
    const yours = picked ? yoursOnBoard(points, { string: mark.string, fret: optionNumber(picked, 'n') }) : undefined;
    return boardDemo({ points, steps, answerFocus: [mark.fret - 1], yours });
  },
};

// G2 / G5 shared pools ----------------------------------------------------------------------------
/** Natural-note positions (frets 0-12) on the given strings. */
function naturalPositions(strings: StringNum[]): FretPos[] {
  return strings.flatMap((string) => Array.from({ length: MAX + 1 }, (_, fret) => ({ string, fret }))).filter(isNatural);
}

/** Every position (frets 0-12) on the given strings, sharps and flats included. */
const allPositions = (strings: StringNum[]): FretPos[] =>
  strings.flatMap((string) => Array.from({ length: MAX + 1 }, (_, fret) => ({ string, fret })));

/**
 * "Tap X on string s": every fret 0-12 of that string with the right pitch class is accepted.
 * With `withAccidentals`, sharps and flats are asked too (spelled either way at random).
 * `maxFret` limits the frets asked (games); the accepted answers still span frets 0-12.
 */
export function noteOnString(strings: StringNum[], skillId: string, id: string, withAccidentals = false, maxFret = MAX): Template {
  const pool = (withAccidentals ? allPositions(strings) : naturalPositions(strings)).filter((p) => p.fret <= maxFret);
  return {
    id,
    skillId,
    generate(rng): Exercise {
      const pos = rng.pick(pool);
      const note = plainNoteAt(pos, withAccidentals ? rng.pick(['sharp', 'flat'] as const) : 'sharp');
      const itemId = `note-on-string:${pos.string}:${pos.fret}`;
      return {
        id: exId(id, itemId, rng), templateId: id,
        itemId,
        skillId,
        prompt: { text: { key: 'ex.note-on-string.prompt', params: { note: { note }, string: pos.string } } },
        type: 'fret-tap',
        fretRange: [0, MAX],
        strings: [pos.string],
        accept: acceptFor(pitchClass(note), pos.string),
      };
    },
    hint: (ex): Text => ({
      key: 'help.note-on-string.hint',
      params: { string: promptNumber(ex, 'string'), tuning: ruleP('tuning'), adjacent: ruleP('adjacentStrings'), octave: ruleP('octaveFret'), gaps: ruleP('naturalGaps') },
    }),
    explain(ex, answer): Text[] {
      if (ex.type !== 'fret-tap') return [];
      const note = promptNote(ex);
      const pos = shortestWalk(ex.accept);
      const lines: Text[] = [fretPathWhy(pos.string, pos.fret, note)];
      if (answer?.type === 'fret-tap') {
        const tapped = plainNoteAt(answer.pos, note.acc < 0 ? 'flat' : 'sharp');
        lines.push({ key: 'help.note-on-string.yours', params: { note: noteP(tapped), fret: answer.pos.fret, target: noteP(note) } });
      }
      return lines;
    },
    demo(ex, answer) {
      if (ex.type !== 'fret-tap') return null;
      const note = promptNote(ex);
      const pos = shortestWalk(ex.accept);
      const { points, steps } = fretPathScene(pos.string, pos.fret, note);
      const w = wrongTap(ex.accept, answer);
      const yours = w ? yoursOnBoard(points, w, plainNoteAt(w, note.acc < 0 ? 'flat' : 'sharp')) : undefined;
      return boardDemo({ points, steps, answerFocus: [points.length - 1], yours, accepted: ex.accept, strings: ex.strings });
    },
    // The landmarks the hint starts from: open string, fret 5, fret 12. All or nothing: when one of them is an answer,
    // leaving it out would point at it, so nothing glows.
    hintMarks(ex) {
      if (ex.type !== 'fret-tap') return [];
      const string = ex.accept[0]?.string as StringNum;
      const marks = LANDMARK_FRETS.map((fret) => ({ string, fret }));
      return marks.some((p) => ex.accept.some((a) => samePos(a, p))) ? [] : marks;
    },
  };
}

/** The accepted fret closest to a landmark: the shortest walk (what `explain` describes). */
const shortestWalk = (accept: FretPos[]): FretPos =>
  [...accept].sort((a, b) => Math.abs(a.fret - nearestLandmark(a.fret)) - Math.abs(b.fret - nearestLandmark(b.fret)) || a.fret - b.fret)[0] as FretPos;

/** "Name the marked note": same items as note-on-string, answered by choosing the note name. */
export function nameMarkedNote(strings: StringNum[], skillId: string, id: string, maxFret = MAX): Template {
  const pool = naturalPositions(strings).filter((p) => p.fret <= maxFret);
  return {
    id,
    skillId,
    generate(rng): Exercise {
      const pos = rng.pick(pool);
      const answer = plainNoteAt(pos);
      const itemId = `note-on-string:${pos.string}:${pos.fret}`;
      const { options, correct } = buildOptions(rng, noteOpt(answer), noteDistractors(answer, 'sharp'));
      return {
        id: exId(id, itemId, rng), templateId: id,
        itemId,
        skillId,
        prompt: {
          text: { key: 'ex.name-marked-note.prompt', params: { string: pos.string, fret: pos.fret } },
          media: { kind: 'fretboard', marks: [{ pos, label: 'dot' }], fretRange: [0, MAX] },
        },
        type: 'choice',
        options,
        correct,
      };
    },
    hint: (ex): Text => ({
      key: 'help.name-marked-note.hint',
      params: { string: promptNumber(ex, 'string'), fret: promptNumber(ex, 'fret'), tuning: ruleP('tuning'), adjacent: ruleP('adjacentStrings'), octave: ruleP('octaveFret'), gaps: ruleP('naturalGaps') },
    }),
    explain(ex, answer): Text[] {
      const answerNote = noteParam(correctText(ex));
      const lines: Text[] = [fretPathWhy(promptNumber(ex, 'string'), promptNumber(ex, 'fret'), answerNote)];
      const picked = chosenText(ex, answer);
      if (picked) lines.push(yoursFromNote(noteParam(picked), answerNote));
      return lines;
    },
    demo(ex, answer) {
      return namedSpotDemo(ex, { string: promptNumber(ex, 'string') as StringNum, fret: promptNumber(ex, 'fret') }, answer);
    },
  };
}

export const noteOnStringLow = noteOnString([6, 5], 'G2-1', 'note-on-string');
export const nameMarkedNoteLow = nameMarkedNote([6, 5], 'G2-2', 'name-marked-note');

// G3 ---------------------------------------------------------------------------------------------
type ChordName = keyof typeof OPEN_CHORDS;
const CHORD_NAMES = Object.keys(OPEN_CHORDS) as ChordName[];
const PARALLEL: Partial<Record<ChordName, ChordName>> = { A: 'Am', Am: 'A', E: 'Em', Em: 'E', D: 'Dm', Dm: 'D' };

const chordParts = (name: ChordName): { root: Note; q: ChordQuality } => ({
  root: parseNote(name.slice(0, 1)),
  q: name.endsWith('m') ? 'min' : 'maj',
});
const chordOpt = (name: ChordName): Option => ({ text: { key: 'ex.common.chord', params: { chord: { chord: chordParts(name) } } } });

/** The chord named by an open-chord item id (`open-chord:Am`, `open-chord-ear:Am`). */
function itemChord(ex: Exercise): { root: Note; q: ChordQuality } {
  return chordParts(ex.itemId.replace(/^[a-z-]+:/, '') as ChordName);
}
const toneList = (c: { root: Note; q: ChordQuality }) => listP(chordNotes(c.root, c.q).map(stripOctave));

/** Four chord-name options: the answer, its major/minor twin when it exists, then other open chords. */
function chordOptions(rng: Rng, name: ChordName): { options: Option[]; correct: number } {
  const twin = PARALLEL[name];
  const others = rng.shuffle(CHORD_NAMES.filter((c) => c !== name && c !== twin));
  const picks = [...(twin ? [twin] : []), ...others].slice(0, 3);
  return buildOptions(rng, chordOpt(name), picks.map(chordOpt), 4);
}

const chordNameOf = (c: { root: Note; q: ChordQuality }): ChordName => `${c.root.letter}${c.q === 'min' ? 'm' : ''}` as ChordName;
const chordLabel = (c: { root: Note; q: ChordQuality }): Text => ({ key: 'demo.chord.name', params: { chord: { chord: c } } });

/**
 * Show me for an open chord: its diagram, then root, third (bright or dark) and fifth, each at its lowest pitch in the
 * voicing, then a strum. `picked` (another open chord) is shown beside it.
 */
export function openChordDemo(name: ChordName, picked?: { root: Note; q: ChordQuality }): Demo {
  const c = chordParts(name);
  const voicing = OPEN_CHORDS[name];
  const sounding = voicingNotes(voicing);
  const tones = chordNotes(c.root, c.q).map(stripOctave);
  const toneSound = (t: Note): Note => atPitch(t, midi(sounding.find((n) => pitchClass(n) === pitchClass(t)) as Note));
  const keys = ['demo.chord.root', c.q === 'min' ? 'demo.chord.thirdMinor' : 'demo.chord.thirdMajor', 'demo.chord.fifth'];
  const steps: DemoStep[] = tones.map((t, i) => ({ focus: [i], caption: { key: keys[i] as string, params: { note: nP(t) } }, sound: { type: 'note', note: toneSound(t) } }));
  steps.push({ focus: tones.map((_, i) => i), caption: { key: 'demo.chord.done', params: { chord: { chord: c } } }, sound: { type: 'chord', notes: sounding } });
  const yours = picked && chordNameOf(picked) !== name ? { voicing: OPEN_CHORDS[chordNameOf(picked)], name: chordLabel(picked) } : undefined;
  return {
    scene: { kind: 'chord', correct: { voicing, name: chordLabel(c), tones }, ...(yours ? { yours } : {}) },
    steps,
    answerFocus: tones.map((_, i) => i),
  };
}

/** The open chord a wrong chord-name pick names, if any. */
function pickedChord(ex: Exercise, answer: Answer | undefined): { root: Note; q: ChordQuality } | undefined {
  const p = chosenText(ex, answer);
  return p?.params?.chord ? (chordParam(p) as { root: Note; q: ChordQuality }) : undefined;
}

export const openChordName: Template = {
  id: 'open-chord-name',
  skillId: 'G3-1',
  generate(rng) {
    const name = rng.pick(CHORD_NAMES);
    const itemId = `open-chord:${name}`;
    return {
      id: exId('open-chord-name', itemId, rng), templateId: 'open-chord-name',
      itemId,
      skillId: 'G3-1',
      prompt: { text: { key: 'ex.open-chord-name.prompt' }, media: { kind: 'chord-diagram', voicing: OPEN_CHORDS[name] } },
      type: 'choice',
      ...chordOptions(rng, name),
    };
  },
  hint: () => ({ key: 'help.open-chord-name.hint', params: { tuning: ruleP('tuning'), gaps: ruleP('naturalGaps') } }),
  explain(ex, answer): Text[] {
    const c = itemChord(ex);
    const lines: Text[] = [{ key: 'help.open-chord-name.why', params: { chord: { chord: c }, list: toneList(c), root: noteP(c.root) } }];
    const picked = chosenText(ex, answer);
    if (picked) {
      const p = chordParam(picked);
      lines.push({ key: 'help.open-chord-name.yours', params: { chord: { chord: p }, list: toneList(p) } });
    }
    return lines;
  },
  demo: (ex, answer) => openChordDemo(chordNameOf(itemChord(ex)), pickedChord(ex, answer)),
};

const openChordEar: Template = {
  id: 'open-chord-ear',
  skillId: 'G3-2',
  generate(rng) {
    const name = rng.pick(CHORD_NAMES);
    const itemId = `open-chord-ear:${name}`;
    const media = { kind: 'audio' as const, cue: { type: 'chord' as const, notes: voicingNotes(OPEN_CHORDS[name]) } };
    const base = { id: exId('open-chord-ear', itemId, rng), templateId: 'open-chord-ear', itemId, skillId: 'G3-2' };
    if (rng.next() < 0.4) {
      const answer = wordOpt(chordParts(name).q === 'min' ? 'ex.common.minor' : 'ex.common.major');
      const { options, correct } = buildOptions(rng, answer, ['ex.common.major', 'ex.common.minor'].map(wordOpt), 2);
      return { ...base, prompt: { text: { key: 'ex.open-chord-ear.quality' }, media }, type: 'choice', options, correct };
    }
    return { ...base, prompt: { text: { key: 'ex.open-chord-ear.name' }, media }, type: 'choice', ...chordOptions(rng, name) };
  },
  hint: (ex): Text => ({ key: ex.prompt.text.key === 'ex.open-chord-ear.quality' ? 'help.open-chord-ear.hintQuality' : 'help.open-chord-ear.hintName' }),
  explain(ex, answer): Text[] {
    const c = itemChord(ex);
    const params = { chord: { chord: c }, list: toneList(c) };
    const picked = chosenText(ex, answer);
    if (ex.prompt.text.key === 'ex.open-chord-ear.quality') {
      const lines: Text[] = [{ key: c.q === 'min' ? 'help.open-chord-ear.whyMinor' : 'help.open-chord-ear.whyMajor', params }];
      if (picked) lines.push({ key: picked.key === 'ex.common.major' ? 'help.open-chord-ear.yoursMajor' : 'help.open-chord-ear.yoursMinor' });
      return lines;
    }
    const lines: Text[] = [{ key: 'help.open-chord-ear.why', params }];
    if (picked) {
      const p = chordParam(picked);
      lines.push({ key: 'help.open-chord-ear.yours', params: { chord: { chord: p }, list: toneList(p) } });
    }
    return lines;
  },
  demo: (ex, answer) => openChordDemo(chordNameOf(itemChord(ex)), pickedChord(ex, answer)),
};

// G4 ---------------------------------------------------------------------------------------------
const stringFretOpt = (string: number, fret: number): Option => ({ text: { key: 'ex.common.stringFret', params: { string, fret } } });

const tabRead: Template = {
  id: 'tab-read',
  skillId: 'G4-1',
  generate(rng): Exercise {
    const asNote = rng.next() < 0.5;
    // Note-reading stays on strings 6/5 and natural notes (what level 1 teaches).
    const pos = asNote ? rng.pick(naturalPositions([6, 5])) : { string: rng.pick(ALL_STRINGS), fret: rng.int(0, MAX) };
    const itemId = `tab-read:${pos.string}:${pos.fret}`;
    const base = { id: exId('tab-read', itemId, rng), templateId: 'tab-read', itemId, skillId: 'G4-1' };
    const media = { kind: 'tab' as const, positions: [pos] };
    if (asNote) {
      const answer = plainNoteAt(pos);
      const { options, correct } = buildOptions(rng, noteOpt(answer), noteDistractors(answer, 'sharp'));
      return { ...base, prompt: { text: { key: 'ex.tab-read.note' }, media }, type: 'choice', options, correct };
    }
    const cand: Option[] = [];
    for (const [ds, df] of [[0, -2], [0, -1], [0, 1], [0, 2], [-1, 0], [1, 0], [-1, 1], [1, -1]] as const) {
      const s = pos.string + ds;
      const f = pos.fret + df;
      if (isStringNum(s) && f >= 0 && f <= MAX) cand.push(stringFretOpt(s, f));
    }
    const { options, correct } = buildOptions(rng, stringFretOpt(pos.string, pos.fret), cand);
    return { ...base, prompt: { text: { key: 'ex.tab-read.where' }, media }, type: 'choice', options, correct };
  },
  hint(ex): Text {
    if (ex.prompt.text.key === 'ex.tab-read.note') {
      return { key: 'help.tab-read.hintNote', params: { tuning: ruleP('tuning'), adjacent: ruleP('adjacentStrings'), octave: ruleP('octaveFret'), gaps: ruleP('naturalGaps') } };
    }
    return { key: 'help.tab-read.hintWhere' };
  },
  explain(ex, answer): Text[] {
    const media = ex.prompt.media;
    if (media?.kind !== 'tab') return [];
    const pos = media.positions[0] as FretPos;
    const picked = chosenText(ex, answer);
    if (ex.prompt.text.key === 'ex.tab-read.note') {
      const answerNote = noteParam(correctText(ex));
      const lines: Text[] = [fretPathWhy(pos.string, pos.fret, answerNote)];
      if (picked) lines.push(yoursFromNote(noteParam(picked), answerNote));
      return lines;
    }
    const lines: Text[] = [{ key: 'help.tab-read.whyWhere', params: { string: pos.string, fret: pos.fret } }];
    if (picked) {
      const ps = optionNumber(picked, 'string');
      const pf = optionNumber(picked, 'fret');
      const kind = ps === pos.string ? 'yoursFret' : pf === pos.fret ? 'yoursString' : 'yoursBoth';
      lines.push({ key: `help.tab-read.${kind}`, params: { ps, pf, string: pos.string, fret: pos.fret } });
    }
    return lines;
  },
  demo(ex, answer) {
    if (ex.prompt.media?.kind !== 'tab') return null;
    const pos = ex.prompt.media.positions[0] as FretPos;
    if (ex.prompt.text.key === 'ex.tab-read.note') return namedSpotDemo(ex, pos, answer);
    // Count the lines from the top (string 1) down to the string, then press the fret.
    const points = Array.from({ length: pos.string }, (_, i) => fretPoint({ string: (i + 1) as StringNum, fret: 0 }));
    if (pos.fret > 0) points.push(fretPoint(pos));
    const last = points.length - 1;
    const steps = points.map((p, i) => fretStep(points, i, i < last
      ? { key: 'demo.tab.line', params: { n: p.pos.string } }
      : pos.fret === 0 ? { key: 'demo.tab.foundOpen', params: { string: pos.string } } : { key: 'demo.tab.found', params: { string: pos.string, fret: pos.fret } }));
    const picked = chosenText(ex, answer);
    const yours = picked ? yoursOnBoard(points, { string: optionNumber(picked, 'string') as StringNum, fret: optionNumber(picked, 'fret') }) : undefined;
    return boardDemo({ points, steps, answerFocus: [last], yours });
  },
};

const diagramRead: Template = {
  id: 'diagram-read',
  skillId: 'G4-2',
  generate(rng) {
    const name = rng.pick(CHORD_NAMES);
    const s = rng.pick(ALL_STRINGS);
    const voicing = OPEN_CHORDS[name];
    const fret = voicing.frets[6 - s] ?? null;
    const opt = (f: number | null): Option => (f === null ? wordOpt('ex.common.muted') : f === 0 ? wordOpt('ex.common.open') : fretOpt(f));
    const candidates = [null, 0, 1, 2, 3, 4].filter((f) => f !== fret).map(opt);
    const { options, correct } = buildOptions(rng, opt(fret), candidates);
    const itemId = `diagram-read:${name}:${s}`;
    return {
      id: exId('diagram-read', itemId, rng), templateId: 'diagram-read',
      itemId,
      skillId: 'G4-2',
      prompt: {
        text: { key: 'ex.diagram-read.prompt', params: { chord: { chord: chordParts(name) }, string: s } },
        media: { kind: 'chord-diagram', voicing },
      },
      type: 'choice',
      options,
      correct,
    };
  },
  hint: (ex): Text => ({ key: 'help.diagram-read.hint', params: { string: promptNumber(ex, 'string') } }),
  explain(ex, answer): Text[] {
    const string = promptNumber(ex, 'string');
    const chord = ex.prompt.text.params?.chord as Param;
    const right = correctText(ex);
    const lines: Text[] = [];
    if (right.key === 'ex.common.muted') lines.push({ key: 'help.diagram-read.whyMuted', params: { chord, string } });
    else if (right.key === 'ex.common.open') lines.push({ key: 'help.diagram-read.whyOpen', params: { chord, string } });
    else lines.push({ key: 'help.diagram-read.whyFret', params: { chord, string, n: optionNumber(right, 'n') } });
    const picked = chosenText(ex, answer);
    if (picked) {
      if (picked.key === 'ex.common.muted') lines.push({ key: 'help.diagram-read.yoursMuted', params: { string } });
      else if (picked.key === 'ex.common.open') lines.push({ key: 'help.diagram-read.yoursOpen', params: { string } });
      else lines.push({ key: 'help.diagram-read.yoursFret', params: { string, m: optionNumber(picked, 'n') } });
    }
    return lines;
  },
  demo(ex, answer) {
    if (ex.prompt.media?.kind !== 'chord-diagram') return null;
    // Strum the diagram string by string (6 to 1), the asked string last; a muted one ends on the whole chord without it.
    const string = promptNumber(ex, 'string') as StringNum;
    const frets = ex.prompt.media.voicing.frets;
    const asked = frets[6 - string] ?? null;
    const others = frets.flatMap((f, i) => (f === null || 6 - i === string ? [] : [fretPoint({ string: (6 - i) as StringNum, fret: f })]));
    const points = asked === null ? others : [...others, fretPoint({ string, fret: asked })];
    const steps: DemoStep[] = others.map((p, i) =>
      fretStep(points, i, p.pos.fret === 0 ? { key: 'demo.diagram.open', params: { string: p.pos.string } } : { key: 'demo.diagram.fret', params: { string: p.pos.string, fret: p.pos.fret } }));
    const all = points.map((_, i) => i);
    if (asked === null) steps.push({ focus: all, caption: { key: 'demo.diagram.foundMuted', params: { string } }, sound: { type: 'chord', notes: pointSounds(points) } });
    else steps.push(fretStep(points, points.length - 1, asked === 0 ? { key: 'demo.diagram.foundOpen', params: { string } } : { key: 'demo.diagram.foundFret', params: { string, fret: asked } }));
    const picked = chosenText(ex, answer);
    const pf = !picked || picked.key === 'ex.common.muted' ? null : picked.key === 'ex.common.open' ? 0 : optionNumber(picked, 'n');
    const yours = pf === null ? undefined : yoursOnBoard(points, { string, fret: pf });
    return boardDemo({ points, steps, answerFocus: asked === null ? all : [points.length - 1], yours, fretRange: [0, 4], noTap: asked === null });
  },
};

export const GUITAR_L1_TEMPLATES: Template[] = [
  stringName,
  fretCount,
  noteOnStringLow,
  nameMarkedNoteLow,
  openChordName,
  openChordEar,
  tabRead,
  diagramRead,
];
