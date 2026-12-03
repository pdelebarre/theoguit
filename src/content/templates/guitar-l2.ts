import { buildOptions } from '../options';
import type { Rng } from '../rng';
import type { Exercise, Media, Option, Template } from '../types';
import { noteOnString } from './guitar-l1';
import {
  INTERVALS,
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
