import { buildOptions } from '../options';
import type { Rng } from '../rng';
import type { Exercise, Media, Option, Param, Template, Text } from '../types';
import { chordParam as chordOfText, chosenText, correctText, listP, noteAltP, noteP, notesP, fretWalk, promptInterval, promptNote, ruleP, stripOctave as plain } from './help-util';
import { noteOnString } from './guitar-l1';
import {
  INTERVALS,
  chordNotes,
  MAJOR_KEYS,
  fromMidi,
  majorScale,
  midi,
  noteAt,
  noteToString,
  pitchClass,
  positionsOf,
  type FretPos,
  type IntervalName,
  type Note,
  type PitchClass,
  type StringNum,
} from '../../theory';

const exId = (templateId: string, itemId: string, rng: Rng): string => `${templateId}:${itemId}:${rng.int(0, 1e9)}`;

const stripOctave = (n: Note): Note => ({ letter: n.letter, acc: n.acc });
const mod = (n: number, m: number): number => ((n % m) + m) % m;
const ALL_STRINGS: StringNum[] = [1, 2, 3, 4, 5, 6];
const MAX = 12;
const SPELLINGS = ['sharp', 'flat'] as const;

const pitchOf = (p: FretPos): number => midi(noteAt(p));
const pcOf = (p: FretPos): PitchClass => pitchClass(noteAt(p));
/** Pitch class `pc` as an octave-free note, spelled with sharps or flats. */
const spell = (pc: PitchClass, prefer: 'sharp' | 'flat'): Note => stripOctave(fromMidi(60 + pc, prefer));
/** Canonical (sharp) spelling used in item ids, so enharmonic spellings share one item. */
const idName = (pc: PitchClass): string => noteToString(spell(pc, 'sharp'));
const chordParam = (root: Note) => ({ chord: { root, q: '5' as const } });
const chordOpt = (root: Note): Option => ({ text: { key: 'ex.common.chord', params: { chord: chordParam(root) } } });
const strip = (p: FretPos): FretPos => ({ string: p.string, fret: p.fret });

/** Every position within frets [lo, hi] of `strings` whose pitch class is in `pcs`. */
function positionsIn(pcs: PitchClass[], strings: StringNum[], lo: number, hi: number): FretPos[] {
  return pcs.flatMap((pc) => positionsOf(pc, { strings, minFret: lo, maxFret: hi }));
}
const byBoard = (a: FretPos, b: FretPos): number => a.string - b.string || a.fret - b.fret;

// G5 ----------------------------------------------------------------------------------------------
/** G5-1: strings 1-4, all twelve pitch classes (the answer is a position, so spelling never matters). */
export const noteOnStringUpper = noteOnString([1, 2, 3, 4], 'G5-1', 'note-on-string-upper', true);

/** G5-2: tap every X in the first five frets, strings 1-6. */
const noteAnywhere: Template = {
  id: 'note-anywhere',
  skillId: 'G5-2',
  generate(rng): Exercise {
    const pc = rng.int(0, 11);
    const note = spell(pc, rng.pick(SPELLINGS));
    const itemId = `note-anywhere:${pc}`;
    return {
      id: exId('note-anywhere', itemId, rng), templateId: 'note-anywhere',
      itemId,
      skillId: 'G5-2',
      prompt: { text: { key: 'ex.note-anywhere.prompt', params: { note: { note } } } },
      type: 'fret-build',
      fretRange: [0, 5],
      strings: ALL_STRINGS,
      target: { pitchClasses: [pc], exactPositions: positionsOf(pc, { strings: ALL_STRINGS, minFret: 0, maxFret: 5 }) },
    };
  },
  hint: (ex): Text => ({
    key: 'help.note-anywhere.hint',
    params: { note: noteP(promptNote(ex)), tuning: ruleP('tuning'), adjacent: ruleP('adjacentStrings'), gaps: ruleP('naturalGaps') },
  }),
  explain(ex): Text[] {
    if (ex.type !== 'fret-build') return [];
    const where = (ex.target.exactPositions ?? []).map((p) => `${p.string}:${p.fret}`).join(', ');
    const note = promptNote(ex);
    // The lowest-sounding accepted spot (string 6 first), explained from its nearest landmark.
    const low = [...(ex.target.exactPositions ?? [])].sort((a, b) => b.string - a.string || a.fret - b.fret)[0] as FretPos;
    const params = { note: noteP(note), where, string: low.string };
    if (low.fret === 0 || low.fret === 5) return [{ key: 'help.note-anywhere.whyLandmark', params: { ...params, fret: low.fret } }];
    const { from, path } = fretWalk(low.string, low.fret, note);
    return [{ key: from === 0 ? 'help.note-anywhere.whyOpen' : 'help.note-anywhere.whyFive', params: { ...params, fret: low.fret, path: notesP(path) } }];
  },
};

// G6 ----------------------------------------------------------------------------------------------
/**
 * "Tap the interval above the marked root": the root is on string 6, 5 or 4 (frets 1-7). Accepted are all
 * positions within root-4 .. root+5 (clamped to 0-12) on the root string and the next two strings toward
 * string 1 that sound exactly that many half steps above the root. Computed from the tuning, so the
 * major third between strings 3 and 2 is handled naturally.
 */
export function intervalShape(ivs: IntervalName[], skillId: string, id: string): Template {
  return {
    id,
    skillId,
    generate(rng): Exercise {
      const iv = rng.pick(ivs);
      const string = rng.pick([6, 5, 4] as StringNum[]);
      const root: FretPos = { string, fret: rng.int(1, 7) };
      const lo = Math.max(0, root.fret - 4);
      const hi = Math.min(MAX, root.fret + 5);
      const strings = [string, string - 1, string - 2] as StringNum[];
      const semis = INTERVALS[iv].semitones;
      const accept: FretPos[] = [];
      for (const s of strings) {
        for (let fret = lo; fret <= hi; fret++) {
          const p = { string: s, fret };
          if (pitchOf(p) - pitchOf(root) === semis) accept.push(p);
        }
      }
      const itemId = `interval-shape:${string}:${iv}`;
      return {
        id: exId(id, itemId, rng), templateId: id,
        itemId,
        skillId,
        prompt: {
          text: { key: 'ex.interval-shape.prompt', params: { interval: { interval: iv } } },
          media: { kind: 'fretboard', marks: [{ pos: root, label: 'root' }], fretRange: [lo, hi] },
        },
        type: 'fret-tap',
        fretRange: [lo, hi],
        strings,
        accept,
      };
    },
    hint(ex): Text {
      const iv = promptInterval(ex);
      return { key: 'help.interval-shape.hint', params: { interval: { interval: iv }, count: INTERVALS[iv].semitones, jump: ruleP('stringJump') } };
    },
    explain(ex, answer): Text[] {
      if (ex.type !== 'fret-tap' || ex.prompt.media?.kind !== 'fretboard') return [];
      const root = (ex.prompt.media.marks[0] as { pos: FretPos }).pos;
      const iv = promptInterval(ex);
      const semis = INTERVALS[iv].semitones;
      // The accepted spot needing the smallest fret move: the familiar shape.
      const target = [...ex.accept].sort((a, b) => Math.abs(a.fret - root.fret) - Math.abs(b.fret - root.fret) || root.string - a.string - (root.string - b.string))[0] as FretPos;
      const delta = target.fret - root.fret;
      // One term per string crossed (5, or 4 from string 3 to string 2), then the fret move.
      const terms: string[] = [];
      for (let st = root.string; st > target.string; st--) terms.push(String(pitchOf({ string: (st - 1) as StringNum, fret: 0 }) - pitchOf({ string: st as StringNum, fret: 0 })));
      // Always both terms, the string part first ("0" on the same string), so the line matches its wording.
      const sum = `${terms.join(' + ') || '0'} ${delta < 0 ? '\u2212' : '+'} ${Math.abs(delta)}`;
      const lines: Text[] = [
        { key: 'help.interval-shape.why', params: { interval: { interval: iv }, count: semis, rs: root.string, rf: root.fret, string: target.string, fret: target.fret, sum } },
      ];
      if (answer?.type === 'fret-tap') {
        const d = pitchOf(answer.pos) - pitchOf(root);
        const params = { count: Math.abs(d), interval: { interval: iv }, want: semis };
        lines.push(d === 0 ? { key: 'help.interval-shape.yoursRoot' } : { key: d > 0 ? 'help.interval-shape.yoursAbove' : 'help.interval-shape.yoursBelow', params });
      }
      return lines;
    },
  };
}

const intervalShapeBasic = intervalShape(['P4', 'P5', 'P8'], 'G6-1', 'interval-shape');
const intervalShapeThirds = intervalShape(['M2', 'm3', 'M3'], 'G6-2', 'interval-shape-thirds');

// G7 ----------------------------------------------------------------------------------------------
/** Fret on string 6 of a key's root (open E = 0). */
const rootFret6 = (key: Note): number => mod(pitchClass(key) - pitchClass({ letter: 'E', acc: 0 }), 12);
/** Stage 1 keys whose root sits on string 6 between frets 1 and 8: the scale position then spans frets 0-11. */
const SCALE_KEYS = MAJOR_KEYS.filter((k) => rootFret6(k) >= 1 && rootFret6(k) <= 8).map(stripOctave);

function scalePositionSetup(rng: Rng) {
  const tonic = rng.pick(SCALE_KEYS);
  const fret = rootFret6(tonic);
  const scale = majorScale(tonic).map(pitchClass);
  const range: [number, number] = [fret - 1, fret + 3];
  return { tonic, root: { string: 6, fret } as FretPos, scale, range, key: noteToString(tonic) };
}

/** The spelled major scale of the prompt's tonic. */
const spelledScale = (ex: Exercise): Note[] => majorScale(promptNote(ex, 'tonic')).map(stripOctave);

/** A scale or chromatic note of a tapped position, spelled to match the key (scale spelling, else sharps/flats by key). */
function spellInKey(pos: FretPos, scale: Note[]): Note {
  const pc = pcOf(pos);
  const inScale = scale.find((n) => pitchClass(n) === pc);
  if (inScale) return inScale;
  const flats = scale.some((n) => n.acc < 0);
  return spell(pc, flats ? 'flat' : 'sharp');
}

const scalePosition: Template = {
  id: 'scale-position',
  skillId: 'G7-1',
  generate(rng): Exercise {
    const { tonic, root, scale, range, key } = scalePositionSetup(rng);
    const itemId = `scale-position:${key}`;
    return {
      id: exId('scale-position', itemId, rng), templateId: 'scale-position',
      itemId,
      skillId: 'G7-1',
      prompt: {
        text: { key: 'ex.scale-position.prompt', params: { tonic: { note: tonic } } },
        media: { kind: 'fretboard', marks: [{ pos: root, label: 'root', note: tonic }], fretRange: range },
      },
      type: 'fret-build',
      fretRange: range,
      target: { pitchClasses: [...scale].sort((a, b) => a - b) },
    };
  },
  hint: (ex): Text => ({ key: 'help.scale-position.hint', params: { tonic: noteP(promptNote(ex, 'tonic')), pattern: ruleP('majorSteps'), frets: ruleP('stepFrets') } }),
  explain(ex, answer): Text[] {
    if (ex.type !== 'fret-build') return [];
    const scale = spelledScale(ex);
    const tonic = noteP(promptNote(ex, 'tonic'));
    const lines: Text[] = [{ key: 'help.scale-position.why', params: { tonic, scale: notesP(scale), pattern: ruleP('majorSteps') } }];
    if (answer?.type === 'fret-build') {
      const pcs = new Set(scale.map(pitchClass));
      const extra = answer.positions.find((p) => !pcs.has(pcOf(p)));
      if (extra) {
        lines.push({ key: 'help.scale-position.yoursExtra', params: { note: noteP(spellInKey(extra, scale)), string: extra.string, fret: extra.fret, tonic } });
      } else {
        const tapped = new Set(answer.positions.map(pcOf));
        const missing = scale.filter((n) => !tapped.has(pitchClass(n)));
        if (missing.length) lines.push({ key: 'help.scale-position.yoursMissing', params: { list: listP(missing) } });
      }
    }
    return lines;
  },
};

const scalePositionMissing: Template = {
  id: 'scale-position-missing',
  skillId: 'G7-2',
  generate(rng): Exercise {
    const { tonic, scale, range, key } = scalePositionSetup(rng);
    const deg = rng.int(2, 7);
    const missing = scale[deg - 1] as PitchClass;
    const shown = positionsIn(scale.filter((pc) => pc !== missing), ALL_STRINGS, range[0], range[1]).sort(byBoard);
    const accept = positionsIn([missing], ALL_STRINGS, range[0], range[1]).sort(byBoard);
    const rootPc = scale[0] as PitchClass;
    const media: Media = {
      kind: 'fretboard',
      marks: shown.map((pos) => (pcOf(pos) === rootPc ? { pos, label: 'root' as const, note: tonic } : { pos, label: 'dot' as const })),
      fretRange: range,
    };
    const itemId = `scale-position-missing:${key}:${deg}`;
    return {
      id: exId('scale-position-missing', itemId, rng), templateId: 'scale-position-missing',
      itemId,
      skillId: 'G7-2',
      prompt: { text: { key: 'ex.scale-position-missing.prompt', params: { tonic: { note: tonic } } }, media },
      type: 'fret-tap',
      fretRange: range,
      accept,
    };
  },
  hint: (ex): Text => ({ key: 'help.scale-position-missing.hint', params: { tonic: noteP(promptNote(ex, 'tonic')), pattern: ruleP('majorSteps') } }),
  explain(ex, answer): Text[] {
    const scale = spelledScale(ex);
    const deg = Number(ex.itemId.split(':')[2]);
    const tonic = noteP(promptNote(ex, 'tonic'));
    const lines: Text[] = [{ key: 'help.scale-position-missing.why', params: { tonic, scale: notesP(scale), deg, note: noteP(scale[deg - 1] as Note) } }];
    if (answer?.type === 'fret-tap') {
      const note = spellInKey(answer.pos, scale);
      const k = scale.findIndex((n) => pitchClass(n) === pitchClass(note)) + 1;
      lines.push(k > 0
        ? { key: 'help.scale-position-missing.yoursShown', params: { note: noteP(note), k, tonic } }
        : { key: 'help.scale-position-missing.yoursOut', params: { note: noteP(note), tonic } });
    }
    return lines;
  },
};

// G8 ----------------------------------------------------------------------------------------------
/** A two-string power chord: root on string 6 or 5 (frets 0-10), fifth one string up and two frets higher. */
function powerSetup(rng: Rng) {
  const string = rng.pick([6, 5] as StringNum[]);
  const root: FretPos = { string, fret: rng.int(0, 10) };
  const fifth: FretPos = { string: (string - 1) as StringNum, fret: root.fret + 2 };
  const octave: FretPos = { string: (string - 2) as StringNum, fret: root.fret + 2 };
  const rootPc = pcOf(root);
  const name = spell(rootPc, rng.pick(SPELLINGS));
  return { string, root, fifth, octave, rootPc, name, key: `${idName(rootPc)}:${string}` };
}

const powerBuild: Template = {
  id: 'power-build',
  skillId: 'G8-1',
  generate(rng): Exercise {
    const { string, root, rootPc, name, key } = powerSetup(rng);
    const itemId = `power:${key}`;
    // No exactPositions: root + fifth, and an added octave root, all pass the pitch-class check.
    return {
      id: exId('power-build', itemId, rng), templateId: 'power-build',
      itemId,
      skillId: 'G8-1',
      prompt: { text: { key: 'ex.power-build.prompt', params: { chord: chordParam(name) } } },
      type: 'fret-build',
      fretRange: [Math.max(0, root.fret - 1), Math.min(MAX, root.fret + 3)],
      strings: [string, string - 1, string - 2] as StringNum[],
      target: { pitchClasses: [rootPc, mod(rootPc + 7, 12)].sort((a, b) => a - b) },
    };
  },
  hint: (ex): Text => ({ key: 'help.power-build.hint', params: { chord: ex.prompt.text.params?.chord as Param, shape: ruleP('powerShape'), tuning: ruleP('tuning') } }),
  explain(ex, answer): Text[] {
    const chord = chordOfText(ex.prompt.text);
    const [root, fifth] = chordNotes(chord.root, '5').map(plain) as [Note, Note];
    const lines: Text[] = [{ key: 'help.power-build.why', params: { chord: { chord }, root: noteAltP(root), fifth: noteAltP(fifth) } }];
    if (answer?.type === 'fret-build') {
      const tapped = new Set(answer.positions.map(pcOf));
      const extra = answer.positions.find((p) => pcOf(p) !== pitchClass(root) && pcOf(p) !== pitchClass(fifth));
      if (extra) {
        lines.push({ key: 'help.power-build.yoursExtra', params: { note: noteP(spell(pcOf(extra), root.acc < 0 ? 'flat' : 'sharp')), chord: { chord }, root: noteP(root), fifth: noteP(fifth) } });
      } else if (!tapped.has(pitchClass(root))) lines.push({ key: 'help.power-build.yoursMissing', params: { note: noteP(root) } });
      else if (!tapped.has(pitchClass(fifth))) lines.push({ key: 'help.power-build.yoursMissing', params: { note: noteP(fifth) } });
    }
    return lines;
  },
};

/** Root names one step or two away from the answer, never an enharmonic of it. */
function rootDistractors(rootPc: PitchClass, name: Note): Option[] {
  const prefer = name.acc < 0 ? 'flat' : 'sharp';
  return [-2, -1, 1, 2].map((d) => chordOpt(spell(mod(rootPc + d, 12), prefer)));
}

export const powerName: Template = {
  id: 'power-name',
  skillId: 'G8-2',
  generate(rng): Exercise {
    const { root, fifth, rootPc, name, key } = powerSetup(rng);
    const { options, correct } = buildOptions(rng, chordOpt(name), rootDistractors(rootPc, name));
    const itemId = `power-name:${key}`;
    return {
      id: exId('power-name', itemId, rng), templateId: 'power-name',
      itemId,
      skillId: 'G8-2',
      prompt: {
        text: { key: 'ex.power-name.prompt' },
        media: { kind: 'fretboard', marks: [{ pos: root, label: 'dot' }, { pos: fifth, label: 'dot' }], fretRange: [0, MAX] },
      },
      type: 'choice',
      options,
      correct,
    };
  },
  hint: () => ({ key: 'help.power-name.hint', params: { shape: ruleP('powerShape'), tuning: ruleP('tuning') } }),
  explain(ex, answer): Text[] {
    if (ex.prompt.media?.kind !== 'fretboard') return [];
    const rootPos = (ex.prompt.media.marks[0] as { pos: FretPos }).pos;
    const chord = chordOfText(correctText(ex));
    const [root, fifth] = chordNotes(chord.root, '5').map(plain) as [Note, Note];
    const lines: Text[] = [{ key: 'help.power-name.why', params: { chord: { chord }, s: rootPos.string, f: rootPos.fret, root: noteAltP(root), fifth: noteAltP(fifth) } }];
    const picked = chosenText(ex, answer);
    if (picked) {
      const p = chordOfText(picked);
      lines.push({ key: 'help.power-name.yours', params: { chord: { chord: p }, root: noteP(p.root) } });
    }
    return lines;
  },
};

const rootFind: Template = {
  id: 'root-find',
  skillId: 'G8-3',
  generate(rng): Exercise {
    const { string, root, fifth, octave, name, key } = powerSetup(rng);
    const itemId = `root-find:${key}`;
    return {
      id: exId('root-find', itemId, rng), templateId: 'root-find',
      itemId,
      skillId: 'G8-3',
      prompt: {
        text: { key: 'ex.root-find.prompt', params: { chord: chordParam(name) } },
        media: {
          kind: 'fretboard',
          marks: [root, fifth, octave].map((pos) => ({ pos, label: 'dot' as const })),
          fretRange: [0, MAX],
        },
      },
      type: 'fret-tap',
      fretRange: [0, MAX],
      strings: [string, string - 1, string - 2] as StringNum[],
      accept: [strip(root), strip(octave)],
    };
  },
  hint: () => ({ key: 'help.root-find.hint', params: { shape: ruleP('powerShape') } }),
  explain(ex, answer): Text[] {
    if (ex.type !== 'fret-tap') return [];
    const rootPos = ex.accept[0] as FretPos;
    const chord = chordOfText(ex.prompt.text);
    const [root, fifth] = chordNotes(chord.root, '5').map(plain) as [Note, Note];
    const lines: Text[] = [{ key: 'help.root-find.why', params: { chord: { chord }, s: rootPos.string, f: rootPos.fret, root: noteAltP(root), fifth: noteAltP(fifth) } }];
    if (answer?.type === 'fret-tap') {
      const pc = pcOf(answer.pos);
      lines.push(pc === pitchClass(fifth)
        ? { key: 'help.root-find.yoursFifth', params: { note: noteP(fifth) } }
        : { key: 'help.root-find.yoursOther', params: { note: noteP(spell(pc, root.acc < 0 ? 'flat' : 'sharp')), chord: { chord } } });
    }
    return lines;
  },
};

export const GUITAR_L2_TEMPLATES: Template[] = [
  noteOnStringUpper,
  noteAnywhere,
  intervalShapeBasic,
  intervalShapeThirds,
  scalePosition,
  scalePositionMissing,
  powerBuild,
  powerName,
  rootFind,
];
