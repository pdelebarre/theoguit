import { buildOptions } from '../options';
import type { Rng } from '../rng';
import type { Answer, DemoStep, Exercise, Media, Option, Param, Template, Text } from '../types';
import { boardDemo, fretPathScene, fretPoint, fretStep, nP, pointSounds, yoursOnBoard, type FretPoint } from './demo-util';
import { chordParam as chordOfText, chosenText, correctText, LANDMARK_FRETS, listP, noteAltP, noteP, notesP, fretWalk, promptInterval, promptNote, ruleP, signedSemitones, stripOctave as plain } from './help-util';
import { noteOnString } from './guitar-l1';
import {
  INTERVALS,
  chordNotes,
  intervalAbove,
  MAJOR_KEYS,
  fromMidi,
  majorScale,
  midi,
  noteAt,
  noteToString,
  pitchClass,
  positionsOf,
  samePos,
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
/** Lowest pitch first (string 6 first on a tie). */
const byPitch = (a: FretPos, b: FretPos): number => pitchOf(a) - pitchOf(b) || b.string - a.string;
const notIn = (accepted: FretPos[]) => (p: FretPos): boolean => !accepted.some((a) => samePos(a, p));
/** Hint marks never leak: the whole landmark set, or nothing when any landmark is an answer (a gap would point at it). */
const allOrNothing = (marks: FretPos[], accepted: FretPos[]): FretPos[] => (marks.every(notIn(accepted)) ? marks : []);
const inRange = (p: FretPos, [lo, hi]: [number, number]): boolean => p.fret >= lo && p.fret <= hi;

/** The learner's tapped spot when it is wrong (not one of `accept`). */
function wrongTap(accept: FretPos[], answer: Answer | undefined): FretPos | null {
  if (answer?.type !== 'fret-tap' || accept.some((p) => samePos(p, answer.pos))) return null;
  return answer.pos;
}

/** The first tapped spot of a fret-build answer whose pitch class is not in `pcs`. */
const extraOf = (answer: Answer | undefined, pcs: PitchClass[]): FretPos | undefined =>
  answer?.type === 'fret-build' ? answer.positions.find((p) => !pcs.includes(pcOf(p))) : undefined;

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
  demo(ex) {
    if (ex.type !== 'fret-build') return null;
    // The walk to the lowest spot (as explained), then every other spot lights up.
    const note = promptNote(ex);
    const exact = [...(ex.target.exactPositions ?? [])].sort((a, b) => b.string - a.string || a.fret - b.fret);
    const low = exact[0] as FretPos;
    const { points, steps } = low.fret === 0 || low.fret === 5
      ? { points: [fretPoint(low, note)], steps: [] as DemoStep[] }
      : fretPathScene(low.string, low.fret, note);
    if (low.fret === 0 || low.fret === 5) steps.push(fretStep(points, 0, low.fret === 0 ? { key: 'demo.fret.openFound', params: { string: low.string, note: nP(note) } } : { key: 'demo.fret.found', params: { fret: 5, note: nP(note) } }));
    const pathLen = points.length;
    points.push(...exact.slice(1).map((p) => fretPoint(p, note)));
    const answerFocus = [pathLen - 1, ...exact.slice(1).map((_, i) => pathLen + i)];
    steps.push({ focus: answerFocus, caption: { key: 'demo.anywhere.all', params: { note: nP(note) } }, sound: { type: 'notes-seq', notes: pointSounds(answerFocus.map((i) => points[i] as FretPoint)) } });
    return boardDemo({ points, steps, answerFocus, accepted: exact, fretRange: ex.fretRange });
  },
  // The open strings the hint starts from; all or nothing (an open string that is an answer would stand out unlit).
  hintMarks(ex) {
    if (ex.type !== 'fret-build') return [];
    return allOrNothing(ALL_STRINGS.map((string) => ({ string, fret: 0 })), ex.target.exactPositions ?? []);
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
      const target = shapeTarget(ex.accept, root);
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
    demo(ex, answer) {
      if (ex.type !== 'fret-tap' || ex.prompt.media?.kind !== 'fretboard') return null;
      // Root, then string by string at the same fret (+5, or +4 from string 3 to 2), then fret by fret to the target.
      const root = (ex.prompt.media.marks[0] as { pos: FretPos }).pos;
      const iv = promptInterval(ex);
      const target = shapeTarget(ex.accept, root);
      const [rootName, targetName] = spellInterval(root, iv);
      const walk: FretPos[] = [root];
      for (let st = root.string - 1; st >= target.string; st--) walk.push({ string: st as StringNum, fret: root.fret });
      const dir = target.fret >= root.fret ? 1 : -1;
      for (let f = root.fret + dir; dir * (target.fret - f) >= 0; f += dir) walk.push({ string: target.string, fret: f });
      const prefer = targetName.acc < 0 ? 'flat' : 'sharp';
      const last = walk.length - 1;
      const points = walk.map((p, i) => fretPoint(p, i === 0 ? rootName : i === last ? targetName : spell(pcOf(p), prefer)));
      const steps = points.map((p, i): DemoStep => {
        const total = pitchOf(p.pos) - pitchOf(root);
        if (i === 0) return fretStep(points, i, { key: 'demo.shape.root', params: { note: nP(p.note) } });
        if (i === last) return fretStep(points, i, { key: 'demo.intervalDone', params: { count: total, note: nP(p.note), interval: { interval: iv } } });
        const prev = (points[i - 1] as FretPoint).pos;
        if (prev.string !== p.pos.string) return fretStep(points, i, { key: 'demo.shape.string', params: { jump: pitchOf(p.pos) - pitchOf(prev), total } });
        return fretStep(points, i, { key: p.pos.fret > prev.fret ? 'demo.shape.fretUp' : 'demo.shape.fretDown', params: { count: total } });
      });
      const w = wrongTap(ex.accept, answer);
      return boardDemo({ points, steps, answerFocus: [last], yours: w ? yoursOnBoard(points, w, spell(pcOf(w), prefer)) : undefined, accepted: ex.accept, fretRange: ex.fretRange, strings: ex.strings });
    },
    // The root every move is counted from (already marked; the glow says "start here").
    hintMarks(ex) {
      if (ex.prompt.media?.kind !== 'fretboard') return [];
      const root = (ex.prompt.media.marks[0] as { pos: FretPos }).pos;
      return [{ string: root.string, fret: root.fret }];
    },
  };
}

/** The accepted spot needing the smallest fret move from the root: the familiar shape (what `explain` describes). */
const shapeTarget = (accept: FretPos[], root: FretPos): FretPos =>
  [...accept].sort((a, b) => Math.abs(a.fret - root.fret) - Math.abs(b.fret - root.fret) || root.string - a.string - (root.string - b.string))[0] as FretPos;

/** Root and interval note spelled so the interval reads right with at most one accidental (C to E♭, B to D♯). */
function spellInterval(root: FretPos, iv: IntervalName): [Note, Note] {
  for (const prefer of SPELLINGS) {
    const r = spell(pcOf(root), prefer);
    const t = intervalAbove(r, iv);
    if (Math.abs(t.acc) <= 1) return [r, plain(t)];
  }
  return [spell(pcOf(root), 'sharp'), spell(mod(pcOf(root) + INTERVALS[iv].semitones, 12), 'sharp')];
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
  demo(ex, answer) {
    if (ex.type !== 'fret-build') return null;
    // Every scale spot of the window from low to high, by degree; the degrees you missed come last.
    const scale = spelledScale(ex);
    const tapped = new Set(answer?.type === 'fret-build' ? answer.positions.map(pcOf) : scale.map(pitchClass));
    // Climb from the marked root (string 6); the spots below it come after the top of the window.
    const rootPitch = pitchOf({ string: 6, fret: rootFret6(scale[0] as Note) });
    const sorted = positionsIn(scale.map(pitchClass), ALL_STRINGS, ex.fretRange[0], ex.fretRange[1]).sort(byPitch);
    const all = [...sorted.filter((p) => pitchOf(p) >= rootPitch), ...sorted.filter((p) => pitchOf(p) < rootPitch)];
    const order = [...all.filter((p) => tapped.has(pcOf(p))), ...all.filter((p) => !tapped.has(pcOf(p)))];
    const points = order.map((p) => fretPoint(p, spellInKey(p, scale)));
    const degreeOf = (n: Note): number => scale.findIndex((x) => pitchClass(x) === pitchClass(n)) + 1;
    const steps = points.map((p, i) => fretStep(points, i, { key: 'demo.degree', params: { n: degreeOf(p.note), note: nP(p.note) } }));
    const allIdx = points.map((_, i) => i);
    steps.push({ focus: allIdx, caption: { key: 'demo.scaleDone', params: { note: nP(scale[0] as Note) } } });
    const extra = extraOf(answer, scale.map(pitchClass));
    return boardDemo({ points, steps, answerFocus: allIdx, yours: extra ? fretPoint(extra, spellInKey(extra, scale)) : undefined, accepted: order, fretRange: ex.fretRange });
  },
  // Every landmark here is a scale note, so an answer: nothing glows (the root is already marked).
  hintMarks: () => [],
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
  demo(ex, answer) {
    if (ex.type !== 'fret-tap') return null;
    // One step per degree, its spots lighting together; the missing degree comes last. The spot heard (last in focus)
    // is the lowest one above the previous degree's, so the scale is heard climbing.
    const scale = spelledScale(ex);
    const deg = Number(ex.itemId.split(':')[2]);
    const degrees = [...[1, 2, 3, 4, 5, 6, 7].filter((d) => d !== deg), deg];
    const points: FretPoint[] = [];
    let prev = -Infinity;
    const steps = degrees.map((d): DemoStep => {
      const note = scale[d - 1] as Note;
      const spots = positionsOf(pitchClass(note), { minFret: ex.fretRange[0], maxFret: ex.fretRange[1] }).sort(byPitch);
      const heard = spots.find((p) => pitchOf(p) > prev) ?? (spots[0] as FretPos);
      prev = pitchOf(heard);
      const focus = [...spots.filter((p) => p !== heard), heard].map((p) => points.push(fretPoint(p, note)) - 1);
      return fretStep(points, focus, { key: d === deg ? 'demo.missing.found' : 'demo.degree', params: { n: d, note: nP(note) } });
    });
    const answerFocus = (steps[steps.length - 1] as DemoStep).focus;
    const w = wrongTap(ex.accept, answer);
    return boardDemo({ points, steps, answerFocus, yours: w ? yoursOnBoard(points, w, spellInKey(w, scale)) : undefined, accepted: ex.accept, fretRange: ex.fretRange });
  },
  // The marked roots the hint climbs from (never the missing degree, which is 2-7).
  hintMarks: (ex) => (ex.prompt.media?.kind === 'fretboard' ? ex.prompt.media.marks.filter((m) => m.label === 'root').map((m) => strip(m.pos)) : []),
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

/** Show me for a power chord: root, then the fifth on the next string two frets up, then both (or the octave, for root-find). */
function powerSteps(points: FretPoint[], chord: { root: Note; q: '5' | 'maj' | 'min' }, rootKey: string, withOctave: boolean): DemoStep[] {
  const [r, f] = points as [FretPoint, FretPoint];
  const steps: DemoStep[] = [
    fretStep(points, 0, { key: rootKey, params: { note: nP(r.note) } }),
    fretStep(points, 1, { key: 'demo.power.fifth', params: { note: nP(f.note) } }),
  ];
  if (withOctave) steps.push(fretStep(points, 2, { key: 'demo.power.octave', params: { note: nP(r.note) } }));
  else steps.push({ focus: [0, 1], caption: { key: 'demo.power.done', params: { root: nP(r.note), fifth: nP(f.note), chord: { chord } } }, sound: { type: 'chord', notes: pointSounds([r, f]) } });
  return steps;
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
  demo(ex, answer) {
    if (ex.type !== 'fret-build') return null;
    const chord = chordOfText(ex.prompt.text);
    const [root, fifth] = chordNotes(chord.root, '5').map(plain) as [Note, Note];
    const string = (ex.strings ?? [])[0] as StringNum;
    const rootPos = positionsOf(pitchClass(root), { strings: [string], minFret: ex.fretRange[0], maxFret: ex.fretRange[1] })[0] as FretPos;
    const points = [fretPoint(rootPos, root), fretPoint({ string: (string - 1) as StringNum, fret: rootPos.fret + 2 }, fifth)];
    const extra = extraOf(answer, [pitchClass(root), pitchClass(fifth)]);
    const yours = extra ? fretPoint(extra, spell(pcOf(extra), root.acc < 0 ? 'flat' : 'sharp')) : undefined;
    return boardDemo({ points, steps: powerSteps(points, chord, 'demo.power.root', false), answerFocus: [0, 1], yours, fretRange: ex.fretRange, strings: ex.strings });
  },
  // Landmarks (open string, fret 5, fret 12) of the lowest string, where the hint finds the root, when on this board;
  // all or nothing.
  hintMarks(ex) {
    if (ex.type !== 'fret-build') return [];
    const string = (ex.strings ?? [])[0] as StringNum;
    const accepted = positionsIn(ex.target.pitchClasses, ex.strings ?? ALL_STRINGS, ex.fretRange[0], ex.fretRange[1]);
    return allOrNothing(LANDMARK_FRETS.map((fret) => ({ string, fret })).filter((p) => inRange(p, ex.fretRange)), accepted);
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
  demo(ex, answer) {
    if (ex.prompt.media?.kind !== 'fretboard') return null;
    const [rootPos, fifthPos] = ex.prompt.media.marks.map((m) => m.pos) as [FretPos, FretPos];
    const chord = chordOfText(correctText(ex));
    const [root, fifth] = chordNotes(chord.root, '5').map(plain) as [Note, Note];
    const points = [fretPoint(rootPos, root), fretPoint(fifthPos, fifth)];
    // A wrong root name shows where that note sits on the root's string.
    const picked = chosenText(ex, answer);
    const p = picked ? chordOfText(picked) : null;
    const fret = p ? rootPos.fret + signedSemitones(root, p.root) : -1;
    const yours = p && fret >= 0 && fret <= MAX ? yoursOnBoard(points, { string: rootPos.string, fret }, p.root) : undefined;
    return boardDemo({ points, steps: powerSteps(points, chord, 'demo.power.lowest', false), answerFocus: [0, 1], yours, accepted: [rootPos] });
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
  demo(ex, answer) {
    if (ex.type !== 'fret-tap' || ex.prompt.media?.kind !== 'fretboard') return null;
    const [rootPos, fifthPos, octavePos] = ex.prompt.media.marks.map((m) => m.pos) as [FretPos, FretPos, FretPos];
    const chord = chordOfText(ex.prompt.text);
    const [root, fifth] = chordNotes(chord.root, '5').map(plain) as [Note, Note];
    const points = [fretPoint(rootPos, root), fretPoint(fifthPos, fifth), fretPoint(octavePos, root)];
    const w = wrongTap(ex.accept, answer);
    const yours = w ? yoursOnBoard(points, w, spell(pcOf(w), root.acc < 0 ? 'flat' : 'sharp')) : undefined;
    return boardDemo({ points, steps: powerSteps(points, chord, 'demo.power.lowest', true), answerFocus: [0, 2], yours, accepted: ex.accept, strings: ex.strings });
  },
  // Every dot here is either an answer or the fifth (marking it would give the answer away): nothing glows.
  hintMarks: () => [],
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
