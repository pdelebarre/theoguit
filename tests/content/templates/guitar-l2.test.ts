import { beforeAll, describe, it, expect } from 'vitest';
import { createRng } from '../../../src/content/rng';
import { TEMPLATES, getTemplate } from '../../../src/content/templates';
import { noteOnString } from '../../../src/content/templates/guitar-l1';
import { checkAnswer } from '../../../src/content/check';
import type { Exercise, Option, Param, Text } from '../../../src/content/types';
import type { FretPos, Note } from '../../../src/theory';
import en from '../../../src/locales/en.json';
import fr from '../../../src/locales/fr.json';
import { hintMarksFor } from '../../../src/content/help';
import type { Demo } from '../../../src/content/types';
import type { Answer } from '../../../src/content/types';
import { pitchClass } from '../../../src/theory';
import { EN, FR, acceptedPositions, checkDemoContract, checkFrench, checkGuitarDemoContract, checkHelpContract, checkTapHints, demoOf, initHelpI18n, render, stepMidis } from './helpTestUtil';

const SEEDS = 200;
const mod = (n: number, m: number) => ((n % m) + m) % m;
/** Independent tuning table: open-string MIDI numbers (E2 A2 D3 G3 B3 E4). */
const OPEN_MIDI: Record<number, number> = { 6: 40, 5: 45, 4: 50, 3: 55, 2: 59, 1: 64 };
const midiAt = (p: FretPos) => (OPEN_MIDI[p.string] as number) + p.fret;
const pcAt = (p: FretPos) => mod(midiAt(p), 12);
const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const notePc = (n: Note) => mod((LETTER_PC[n.letter] as number) + n.acc, 12);
const noteName = (n: Note) => `${n.letter}${n.acc > 0 ? '#' : n.acc < 0 ? 'b' : ''}`;
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SEMIS: Record<string, number> = { P4: 5, P5: 7, P8: 12, M2: 2, m3: 3, M3: 4 };
/** Hand-coded major scales (pitch classes) for the keys that have their root on string 6, frets 1-8. */
const HAND: Record<string, number[]> = {
  C: [0, 2, 4, 5, 7, 9, 11],
  G: [7, 9, 11, 0, 2, 4, 6],
  A: [9, 11, 1, 2, 4, 6, 8],
  B: [11, 1, 3, 4, 6, 8, 10],
  'F#': [6, 8, 10, 11, 1, 3, 5],
  Gb: [6, 8, 10, 11, 1, 3, 5],
  F: [5, 7, 9, 10, 0, 2, 4],
  Bb: [10, 0, 2, 3, 5, 7, 9],
  Ab: [8, 10, 0, 1, 3, 5, 7],
};
const posKey = (p: FretPos) => `${p.string}:${p.fret}`;
const keys = (ps: FretPos[]) => ps.map(posKey).sort();

const lookup = (data: unknown, key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], data);
const hasKey = (data: unknown, key: string) => ['', '_one', '_other'].some((s) => typeof lookup(data, key + s) === 'string');
const run = (id: string, seed: number): Exercise => getTemplate(id).generate(createRng(seed));

function choice(ex: Exercise) {
  if (ex.type !== 'choice') throw new Error('expected choice');
  return ex;
}
function tap(ex: Exercise) {
  if (ex.type !== 'fret-tap') throw new Error('expected fret-tap');
  return ex;
}
function build(ex: Exercise) {
  if (ex.type !== 'fret-build') throw new Error('expected fret-build');
  return ex;
}
function fretboard(ex: Exercise) {
  const m = ex.prompt.media;
  if (m?.kind !== 'fretboard') throw new Error('expected fretboard media');
  return m;
}
const optText = (o: Option): Text => {
  if (!('text' in o)) throw new Error('text option expected');
  return o.text;
};
const chordOf = (t: Text): { root: Note; q: string } => (t.params?.chord as { chord: { root: Note; q: string } }).chord;
const noteParam = (t: Text, name: string): Note => (t.params?.[name] as { note: Note }).note;
function allTexts(ex: Exercise): Text[] {
  const out: Text[] = [ex.prompt.text];
  if (ex.type === 'choice') for (const o of ex.options) if ('text' in o) out.push(o.text);
  return out;
}

const IDS = [
  'note-on-string-upper', 'note-anywhere', 'interval-shape', 'interval-shape-thirds',
  'scale-position', 'scale-position-missing', 'power-build', 'power-name', 'root-find',
];
const SKILLS: Record<string, string> = {
  'note-on-string-upper': 'G5-1',
  'note-anywhere': 'G5-2',
  'interval-shape': 'G6-1',
  'interval-shape-thirds': 'G6-2',
  'scale-position': 'G7-1',
  'scale-position-missing': 'G7-2',
  'power-build': 'G8-1',
  'power-name': 'G8-2',
  'root-find': 'G8-3',
};
const KEY_RE = '(?:C|G|A|B|F#|Gb|F|Bb|Ab)';
const ROOT_RE = '[A-G]#?';
const ITEM_RE: Record<string, RegExp> = {
  'note-on-string-upper': /^note-on-string:[1-4]:(?:\d|1[0-2])$/,
  'note-anywhere': /^note-anywhere:(?:\d|1[01])$/,
  'interval-shape': /^interval-shape:[456]:(?:P4|P5|P8)$/,
  'interval-shape-thirds': /^interval-shape:[456]:(?:M2|m3|M3)$/,
  'scale-position': new RegExp(`^scale-position:${KEY_RE}$`),
  'scale-position-missing': new RegExp(`^scale-position-missing:${KEY_RE}:[2-7]$`),
  'power-build': new RegExp(`^power:${ROOT_RE}:[56]$`),
  'power-name': new RegExp(`^power-name:${ROOT_RE}:[56]$`),
  'root-find': new RegExp(`^root-find:${ROOT_RE}:[56]$`),
};

describe('guitar level 2 templates: common contract', () => {
  for (const id of IDS) {
    describe(id, () => {
      it('is registered with the right skillId, item id and exercise id', () => {
        expect(TEMPLATES[id]).toBeDefined();
        for (let s = 0; s < SEEDS; s++) {
          const ex = run(id, s);
          expect(ex.skillId).toBe(SKILLS[id]);
          expect(ex.itemId).toMatch(ITEM_RE[id] as RegExp);
          expect(ex.id.startsWith(`${id}:${ex.itemId}:`)).toBe(true);
        }
      });
      it('has valid options and existing text keys in en and fr', () => {
        for (let s = 0; s < SEEDS; s++) {
          const ex = run(id, s);
          if (ex.type === 'choice') {
            const json = ex.options.map((o) => JSON.stringify(o));
            expect(new Set(json).size).toBe(json.length);
            expect(json.length).toBeGreaterThanOrEqual(3);
            expect(ex.correct).toBeGreaterThanOrEqual(0);
            expect(ex.correct).toBeLessThan(json.length);
          }
          for (const t of allTexts(ex)) {
            expect(hasKey(en, t.key), `en ${t.key}`).toBe(true);
            expect(hasKey(fr, t.key), `fr ${t.key}`).toBe(true);
            for (const v of Object.values(t.params ?? {}) as Param[]) {
              if (typeof v === 'object' && 'note' in v) expect(v.note.octave).toBeUndefined();
              if (typeof v === 'object' && 'chord' in v) expect(v.chord.root.octave).toBeUndefined();
            }
          }
        }
      });
    });
  }
});

describe('note-on-string-upper (G5-1)', () => {
  it('accepts exactly every fret 0-12 of strings 1-4 with the asked pitch class, accidentals included', () => {
    const accs = new Set<number>();
    const strs = new Set<number>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = tap(run('note-on-string-upper', s));
      const [, str, fret] = ex.itemId.split(':').map(Number) as [number, number, number];
      strs.add(str);
      const note = noteParam(ex.prompt.text, 'note');
      accs.add(note.acc);
      expect(ex.prompt.text.params?.string).toBe(str);
      const pc = notePc(note);
      expect(pcAt({ string: str as 1, fret })).toBe(pc);
      const expected: FretPos[] = [];
      for (let f = 0; f <= 12; f++) if (pcAt({ string: str as 1, fret: f }) === pc) expected.push({ string: str as 1, fret: f });
      expect(ex.accept).toEqual(expected);
      expect(ex.fretRange).toEqual([0, 12]);
      expect(ex.strings).toEqual([str]);
    }
    expect([...strs].sort()).toEqual([1, 2, 3, 4]);
    expect(accs.has(1)).toBe(true);
    expect(accs.has(-1)).toBe(true);
    expect(accs.has(0)).toBe(true);
  });
  it('the shared factory still defaults to natural notes only', () => {
    const t = noteOnString([1, 2, 3, 4], 'G5-1', 'x');
    for (let s = 0; s < SEEDS; s++) expect(noteParam(tap(t.generate(createRng(s))).prompt.text, 'note').acc).toBe(0);
  });
});

describe('note-anywhere (G5-2)', () => {
  it('targets every position of the pitch class on strings 1-6, frets 0-5', () => {
    const pcs = new Set<number>();
    const accs = new Set<number>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = build(run('note-anywhere', s));
      const pc = Number(ex.itemId.split(':')[1]);
      pcs.add(pc);
      const note = noteParam(ex.prompt.text, 'note');
      accs.add(note.acc);
      expect(notePc(note)).toBe(pc);
      expect(ex.target.pitchClasses).toEqual([pc]);
      const expected: FretPos[] = [];
      for (const string of [1, 2, 3, 4, 5, 6] as const) for (let fret = 0; fret <= 5; fret++) if (pcAt({ string, fret }) === pc) expected.push({ string, fret });
      expect(keys(ex.target.exactPositions as FretPos[])).toEqual(keys(expected));
      expect(expected.length).toBeGreaterThanOrEqual(1);
      expect(ex.fretRange).toEqual([0, 5]);
      expect(ex.strings).toEqual([1, 2, 3, 4, 5, 6]);
      expect(checkAnswer(ex, { type: 'fret-build', positions: expected }).correct).toBe(true);
      expect(checkAnswer(ex, { type: 'fret-build', positions: expected.slice(1) }).correct).toBe(expected.length === 1);
    }
    expect(pcs.size).toBe(12);
    expect(accs.has(1) && accs.has(-1) && accs.has(0)).toBe(true);
  });
  it('E in the first five frets is on string 6 fret 0, string 4 fret 2, string 2 fret 5 and string 1 fret 0', () => {
    for (let s = 0; s < 400; s++) {
      const ex = build(run('note-anywhere', s));
      if (ex.itemId === 'note-anywhere:4') {
        expect(keys(ex.target.exactPositions as FretPos[])).toEqual(keys([{ string: 6, fret: 0 }, { string: 4, fret: 2 }, { string: 2, fret: 5 }, { string: 1, fret: 0 }]));
        return;
      }
    }
    throw new Error('E never generated');
  });
});

describe.each([
  ['interval-shape', ['P4', 'P5', 'P8']],
  ['interval-shape-thirds', ['M2', 'm3', 'M3']],
] as const)('%s', (id, ivs) => {
  it('accepts exactly the positions on the root string and the next two strings that sound the interval above the root', () => {
    const seenIv = new Set<string>();
    const seenStr = new Set<number>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = tap(run(id, s));
      const [, str, iv] = ex.itemId.split(':') as [string, string, string];
      const rs = Number(str) as 4 | 5 | 6;
      expect(ivs).toContain(iv);
      seenIv.add(iv);
      seenStr.add(rs);
      expect(ex.prompt.text.params?.interval).toEqual({ interval: iv });
      const media = fretboard(ex);
      expect(media.marks).toHaveLength(1);
      const root = (media.marks[0] as { pos: FretPos; label?: string });
      expect(root.label).toBe('root');
      expect(root.pos.string).toBe(rs);
      expect(root.pos.fret).toBeGreaterThanOrEqual(1);
      expect(root.pos.fret).toBeLessThanOrEqual(7);
      const lo = Math.max(0, root.pos.fret - 4);
      const hi = Math.min(12, root.pos.fret + 5);
      expect(ex.fretRange).toEqual([lo, hi]);
      expect(media.fretRange).toEqual([lo, hi]);
      const strings = [rs, rs - 1, rs - 2];
      expect(ex.strings).toEqual(strings);
      const expected: FretPos[] = [];
      for (const string of strings) {
        for (let fret = lo; fret <= hi; fret++) {
          const p = { string: string as 4, fret };
          // above the root, same pitch class, within the interval's span (P8 is exactly 12)
          if (midiAt(p) - midiAt(root.pos) === SEMIS[iv]) expected.push(p);
        }
      }
      expect(expected.length).toBeGreaterThanOrEqual(1);
      expect(keys(ex.accept)).toEqual(keys(expected));
      for (const p of ex.accept) {
        expect(pcAt(p)).toBe(mod(pcAt(root.pos) + (SEMIS[iv] as number), 12));
        expect(midiAt(p)).toBeGreaterThan(midiAt(root.pos));
      }
    }
    expect([...seenIv].sort()).toEqual([...ivs].sort());
    expect([...seenStr].sort()).toEqual([4, 5, 6]);
  });
});

describe('interval-shape guitar facts (including the G-B third)', () => {
  const find = (id: string, str: number, fret: number, iv: string) => {
    for (let s = 0; s < 5000; s++) {
      const ex = tap(run(id, s));
      const m = fretboard(ex).marks[0] as { pos: FretPos };
      if (ex.itemId === `interval-shape:${str}:${iv}` && m.pos.fret === fret) return ex;
    }
    throw new Error(`no exercise ${id} ${str} ${fret} ${iv}`);
  };
  it('from A (string 6, fret 5): P4 same fret one string up, P5 two frets higher, P8 two strings up two frets higher', () => {
    expect(keys(find('interval-shape', 6, 5, 'P4').accept)).toEqual(keys([{ string: 5, fret: 5 }, { string: 6, fret: 10 }]));
    expect(keys(find('interval-shape', 6, 5, 'P5').accept)).toEqual(keys([{ string: 5, fret: 7 }, { string: 4, fret: 2 }]));
    expect(keys(find('interval-shape', 6, 5, 'P8').accept)).toEqual(keys([{ string: 4, fret: 7 }]));
  });
  it('thirds: one string up M3 is a fret lower, m3 two lower; M2 three lower', () => {
    expect(keys(find('interval-shape-thirds', 6, 5, 'M3').accept)).toEqual(keys([{ string: 5, fret: 4 }, { string: 6, fret: 9 }]));
    expect(keys(find('interval-shape-thirds', 6, 5, 'm3').accept)).toEqual(keys([{ string: 5, fret: 3 }, { string: 6, fret: 8 }]));
    expect(keys(find('interval-shape-thirds', 6, 5, 'M2').accept)).toEqual(keys([{ string: 5, fret: 2 }, { string: 6, fret: 7 }]));
  });
  it('from G (string 4, fret 5) the G-B pair is a major third: D string fret 5 -> B on G string fret 4, octave on B string fret 8', () => {
    const m3 = find('interval-shape-thirds', 4, 5, 'M3');
    expect(m3.accept).toContainEqual({ string: 3, fret: 4 });
    expect(m3.accept).toContainEqual({ string: 4, fret: 9 });
    const p4 = find('interval-shape', 4, 5, 'P4');
    expect(p4.accept).toContainEqual({ string: 3, fret: 5 });
    expect(p4.accept).toContainEqual({ string: 2, fret: 1 });
    const p8 = find('interval-shape', 4, 5, 'P8');
    expect(keys(p8.accept)).toEqual(keys([{ string: 2, fret: 8 }]));
  });
});

describe('scale-position (G7-1)', () => {
  it('builds the major scale from pitch classes in frets root-1..root+3 with the root on string 6', () => {
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = build(run('scale-position', s));
      const key = ex.itemId.split(':')[1] as string;
      seen.add(key);
      expect(noteName(noteParam(ex.prompt.text, 'tonic'))).toBe(key);
      const hand = HAND[key] as number[];
      expect(ex.target.pitchClasses).toHaveLength(7);
      expect([...ex.target.pitchClasses].sort((a, b) => a - b)).toEqual([...hand].sort((a, b) => a - b));
      expect(ex.target.exactPositions).toBeUndefined();
      const media = fretboard(ex);
      const root = media.marks[0] as { pos: FretPos; label?: string };
      expect(media.marks).toHaveLength(1);
      expect(root.label).toBe('root');
      expect(root.pos.string).toBe(6);
      expect(pcAt(root.pos)).toBe(hand[0]);
      expect(root.pos.fret).toBeGreaterThanOrEqual(1);
      expect(root.pos.fret).toBeLessThanOrEqual(8);
      expect(ex.fretRange).toEqual([root.pos.fret - 1, root.pos.fret + 3]);
      expect(media.fretRange).toEqual(ex.fretRange);
      // every degree is reachable in the span, so the exercise can be solved
      const inRange: FretPos[] = [];
      for (const string of [1, 2, 3, 4, 5, 6] as const) for (let fret = ex.fretRange[0]; fret <= ex.fretRange[1]; fret++) inRange.push({ string, fret });
      const pickOne = hand.map((pc) => inRange.find((p) => pcAt(p) === pc) as FretPos);
      expect(pickOne.every(Boolean)).toBe(true);
      expect(checkAnswer(ex, { type: 'fret-build', positions: pickOne }).correct).toBe(true);
      expect(checkAnswer(ex, { type: 'fret-build', positions: pickOne.slice(1) }).correct).toBe(false);
      const stray = inRange.find((p) => !hand.includes(pcAt(p))) as FretPos;
      expect(checkAnswer(ex, { type: 'fret-build', positions: [...pickOne, stray] }).correct).toBe(false);
    }
    expect([...seen].sort()).toEqual(Object.keys(HAND).sort());
  });
});

describe('scale-position-missing (G7-2)', () => {
  it('leaves out every position of one degree and accepts exactly those positions', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = tap(run('scale-position-missing', s));
      const [, key, degStr] = ex.itemId.split(':') as [string, string, string];
      const deg = Number(degStr);
      expect(noteName(noteParam(ex.prompt.text, 'tonic'))).toBe(key);
      const hand = HAND[key] as number[];
      const missingPc = hand[deg - 1] as number;
      const media = fretboard(ex);
      const [lo, hi] = ex.fretRange;
      expect(media.fretRange).toEqual([lo, hi]);
      expect(hi - lo).toBe(4);
      const expectedMarks: FretPos[] = [];
      const expectedAccept: FretPos[] = [];
      for (const string of [1, 2, 3, 4, 5, 6] as const) {
        for (let fret = lo; fret <= hi; fret++) {
          const pc = pcAt({ string, fret });
          if (pc === missingPc) expectedAccept.push({ string, fret });
          else if (hand.includes(pc)) expectedMarks.push({ string, fret });
        }
      }
      expect(expectedAccept.length).toBeGreaterThanOrEqual(1);
      expect(keys(media.marks.map((m) => m.pos))).toEqual(keys(expectedMarks));
      expect(keys(ex.accept)).toEqual(keys(expectedAccept));
      // the pattern's root sits on string 6 at fret lo+1
      expect(pcAt({ string: 6, fret: lo + 1 })).toBe(hand[0]);
      for (const m of media.marks) expect(m.label).toBe(pcAt(m.pos) === hand[0] ? 'root' : 'dot');
    }
  });
});

describe('power-build (G8-1)', () => {
  it('asks for root + fifth (root + 7 half steps) on strings s, s-1, s-2 by pitch class, with no exact positions', () => {
    const seen = new Set<string>();
    const accs = new Set<number>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = build(run('power-build', s));
      const [, rootName, str] = ex.itemId.split(':') as [string, string, string];
      const rs = Number(str) as 5 | 6;
      seen.add(`${rs}`);
      const chord = chordOf(ex.prompt.text);
      expect(chord.q).toBe('5');
      accs.add(chord.root.acc);
      const rootPc = notePc(chord.root);
      expect(rootName).toBe(SHARP_NAMES[rootPc]);
      const fret = mod(rootPc - mod(OPEN_MIDI[rs] as number, 12), 12);
      expect(fret).toBeLessThanOrEqual(10);
      expect(ex.target.exactPositions).toBeUndefined();
      expect([...ex.target.pitchClasses].sort((a, b) => a - b)).toEqual([rootPc, mod(rootPc + 7, 12)].sort((a, b) => a - b));
      expect(ex.strings).toEqual([rs, rs - 1, rs - 2]);
      expect(ex.fretRange[0]).toBe(Math.max(0, fret - 1));
      expect(ex.fretRange[1]).toBe(Math.min(12, fret + 3));
      // the standard shape is a correct answer: root, fifth one string up and two frets higher
      const root = { string: rs, fret };
      const fifth = { string: (rs - 1) as 4 | 5, fret: fret + 2 };
      expect(midiAt(fifth) - midiAt(root)).toBe(7);
      const octave = { string: (rs - 2) as 3 | 4, fret: fret + 2 };
      expect(midiAt(octave) - midiAt(root)).toBe(12);
      expect(ex.fretRange[1]).toBeGreaterThanOrEqual(fifth.fret);
      expect(checkAnswer(ex, { type: 'fret-build', positions: [root, fifth] }).correct).toBe(true);
      expect(checkAnswer(ex, { type: 'fret-build', positions: [root, fifth, octave] }).correct).toBe(true);
      expect(checkAnswer(ex, { type: 'fret-build', positions: [root] }).correct).toBe(false);
      expect(checkAnswer(ex, { type: 'fret-build', positions: [root, { string: fifth.string, fret: fifth.fret + 1 }] }).correct).toBe(false);
    }
    expect([...seen].sort()).toEqual(['5', '6']);
    expect(accs.has(0) && accs.has(1) && accs.has(-1)).toBe(true);
  });
});

describe('power-name (G8-2)', () => {
  it('shows root and fifth dots and names the power chord by its root with neighbouring distractors', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('power-name', s);
      const [, , str] = ex.itemId.split(':') as [string, string, string];
      const rs = Number(str) as 5 | 6;
      const media = fretboard(ex);
      expect(media.fretRange).toEqual([0, 12]);
      expect(media.marks).toHaveLength(2);
      expect(media.marks.every((m) => m.label === 'dot')).toBe(true);
      const [root, fifth] = media.marks.map((m) => m.pos) as [FretPos, FretPos];
      expect(root.string).toBe(rs);
      expect(root.fret).toBeGreaterThanOrEqual(0);
      expect(root.fret).toBeLessThanOrEqual(10);
      expect(fifth).toEqual({ string: rs - 1, fret: root.fret + 2 });
      expect(midiAt(fifth) - midiAt(root)).toBe(7);
      const c = choice(ex);
      const answer = chordOf(optText(c.options[c.correct] as Option));
      expect(answer.q).toBe('5');
      expect(notePc(answer.root)).toBe(pcAt(root));
      const dists = c.options.filter((_, i) => i !== c.correct).map((o) => mod(notePc(chordOf(optText(o)).root) - pcAt(root), 12));
      for (const d of dists) expect([1, 2, 10, 11]).toContain(d);
      for (const o of c.options) expect(chordOf(optText(o)).q).toBe('5');
    }
  });
});

describe('root-find (G8-3)', () => {
  it('shows root, fifth and octave dots and accepts both roots', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = tap(run('root-find', s));
      const [, , str] = ex.itemId.split(':') as [string, string, string];
      const rs = Number(str) as 5 | 6;
      const media = fretboard(ex);
      expect(media.marks.every((m) => m.label === 'dot')).toBe(true);
      expect(media.marks).toHaveLength(3);
      const chord = chordOf(ex.prompt.text);
      expect(chord.q).toBe('5');
      const rootPc = notePc(chord.root);
      expect(ex.accept).toHaveLength(2);
      for (const p of ex.accept) expect(pcAt(p)).toBe(rootPc);
      const [low, high] = ex.accept as [FretPos, FretPos];
      expect(low.string).toBe(rs);
      expect(midiAt(high) - midiAt(low)).toBe(12);
      const fifth = media.marks.map((m) => m.pos).find((p) => !ex.accept.some((a) => posKey(a) === posKey(p))) as FretPos;
      expect(midiAt(fifth) - midiAt(low)).toBe(7);
      expect(keys(media.marks.map((m) => m.pos))).toEqual(keys([low, high, fifth]));
      expect(ex.strings).toEqual([rs, rs - 1, rs - 2]);
      expect(ex.fretRange).toEqual([0, 12]);
      expect(checkAnswer(ex, { type: 'fret-tap', pos: fifth }).correct).toBe(false);
      expect(checkAnswer(ex, { type: 'fret-tap', pos: low }).correct).toBe(true);
    }
  });
});

describe('cards, titles and units', () => {
  const units = ['G5', 'G6', 'G7', 'G8'];
  const lessons = units.flatMap((u) => [1, 2, 3].map((n) => `${u}-${n}`));
  it('exist in en and fr', () => {
    for (const l of lessons) {
      for (const data of [en, fr]) {
        expect(typeof lookup(data, `skill.${l}`), `skill.${l}`).toBe('string');
        expect(typeof lookup(data, `card.${l}`), `card.${l}`).toBe('string');
      }
    }
    for (const u of units) {
      expect(typeof lookup(en, `unit.${u}`)).toBe('string');
      expect(typeof lookup(fr, `unit.${u}`)).toBe('string');
    }
  });
  it('the French strings use the guitar vocabulary', () => {
    const text = lessons.map((l) => (fr.card as Record<string, string>)[l]).join('\n').toLowerCase();
    for (const w of ['case', 'corde', 'octave', 'quinte', 'quarte', 'tierce', 'accord de puissance', 'fondamentale', 'position', 'gamme majeure']) {
      expect(text, w).toContain(w);
    }
    const all = JSON.stringify([fr.unit, fr.skill, fr.card]).toLowerCase();
    expect(all).toContain('doigté');
    expect(text).not.toMatch(/\bfret\b|\bstring\b/);
  });
  for (const [name, data] of [['en', en], ['fr', fr]] as const) {
    it(`${name}: cards use note tokens, never literal note names`, () => {
      for (const id of lessons) {
        const text = (data.card as Record<string, string>)[id] as string;
        const stripped = text.replace(/\{\{[^}]*\}\}/g, '');
        expect(stripped, id).not.toMatch(/(?<![\p{L}\d'])[A-G][♯♭#]?(?![\p{L}\d])/u);
        expect(stripped, id).not.toMatch(/(?<![\p{L}\d'])(?:Do|Ré|Mi|Fa|Sol|La|Si)[♯♭#]?(?![\p{L}\d])/u);
        for (const tok of text.match(/\{\{[^}]*\}\}/g) ?? []) expect(tok).toMatch(/^\{\{[A-G][sb]?\}\}$/);
        const sentences = text.split(/(?<=[.!?])\s+/).length;
        expect(sentences, id).toBeGreaterThanOrEqual(2);
        expect(sentences, id).toBeLessThanOrEqual(5);
      }
    });
  }
});

describe('card facts are physically true', () => {
  const tokens = (id: string) => ((en.card as Record<string, string>)[id] as string).match(/\{\{[A-G][sb]?\}\}/g)?.map((t) => t.slice(2, -2));
  const tokPc = (t: string) => notePc({ letter: t[0] as Note['letter'], acc: t[1] === 's' ? 1 : t[1] === 'b' ? -1 : 0 });
  it('G5-1 names the open strings 4-1 as D G B E and fret 2 on string 1 as F#/Gb', () => {
    const t = tokens('G5-1') as string[];
    expect(t.slice(0, 4)).toEqual(['D', 'G', 'B', 'E']);
    expect([pcAt({ string: 4, fret: 0 }), pcAt({ string: 3, fret: 0 }), pcAt({ string: 2, fret: 0 }), pcAt({ string: 1, fret: 0 })]).toEqual(t.slice(0, 4).map(tokPc));
    expect(pcAt({ string: 4, fret: 2 })).toBe(tokPc('E'));
    expect(pcAt({ string: 4, fret: 3 })).toBe(tokPc('F'));
    expect(pcAt({ string: 1, fret: 2 })).toBe(tokPc('Fs'));
    expect(tokPc('Fs')).toBe(tokPc('Gb'));
    expect(midiAt({ string: 1, fret: 0 }) - midiAt({ string: 6, fret: 0 })).toBe(24);
  });
  it('G5-2: the same note is 5 frets lower on the next thinner string, 4 between strings 3 and 2', () => {
    for (let s = 6; s >= 2; s--) {
      const diff = midiAt({ string: s as 6, fret: 0 }) - midiAt({ string: (s - 1) as 5, fret: 0 });
      expect(diff).toBe(s === 3 ? -4 : -5);
    }
    const e = [{ string: 6, fret: 0 }, { string: 4, fret: 2 }, { string: 2, fret: 5 }, { string: 1, fret: 0 }] as const;
    for (const p of e) expect(pcAt(p)).toBe(tokPc('E'));
  });
  it('G7 and G8 card examples', () => {
    expect(pcAt({ string: 6, fret: 3 })).toBe(tokPc('G'));
    expect(pcAt({ string: 6, fret: 1 })).toBe(tokPc('F'));
    expect(pcAt({ string: 6, fret: 5 })).toBe(tokPc('A'));
    expect(pcAt({ string: 6, fret: 8 })).toBe(tokPc('C'));
    expect(pcAt({ string: 6, fret: 7 })).toBe(tokPc('B'));
    expect(pcAt({ string: 5, fret: 3 })).toBe(tokPc('C'));
    expect(midiAt({ string: 5, fret: 7 }) - midiAt({ string: 6, fret: 5 })).toBe(7);
  });
});

describe('hints and explanations', () => {
  beforeAll(initHelpI18n);
  it('every template has a hint and why line that never leak, plus a comment on a wrong answer (en/letter and fr/solfege, 200 seeds)', () => {
    checkHelpContract(IDS);
  });
  it('tap/build hints never state an accepted fret nor name a target note the prompt does not show', () => {
    checkTapHints(IDS);
  });
  it('renders in French with solfège names and no raw placeholders', () => {
    checkFrench(IDS, ['Do', 'Ré', 'Mi', 'La', 'Sol']);
  });
});

describe('explanation correctness (independent tables)', () => {
  const why = (ex: Exercise): Text => (getTemplate(ex.templateId).explain?.(ex) as Text[])[0] as Text;
  const pcsOf = (t: Text, name: string): number[] => ((t.params?.[name] as { notes: Note[] }).notes).map(notePc);

  it('interval-shape: the shown string/fret move adds exactly the interval, and the target is accepted', () => {
    for (const id of ['interval-shape', 'interval-shape-thirds']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = tap(run(id, s));
        const root = (fretboard(ex).marks[0] as { pos: FretPos }).pos;
        const iv = (ex.prompt.text.params?.interval as { interval: string }).interval;
        const t = why(ex);
        const target = { string: t.params?.string as number, fret: t.params?.fret as number } as FretPos;
        expect(ex.accept.map(posKey), `${id}#${s}`).toContain(posKey(target));
        expect(midiAt(target) - midiAt(root), `${id}#${s}`).toBe(SEMIS[iv]);
        expect(t.params?.count).toBe(SEMIS[iv]);
        expect(t.params?.rs).toBe(root.string);
        expect(t.params?.rf).toBe(root.fret);
        const delta = target.fret - root.fret;
        const terms: number[] = [];
        for (let st = root.string; st > target.string; st--) terms.push((OPEN_MIDI[st - 1] as number) - (OPEN_MIDI[st] as number));
        const expected = `${terms.join(' + ') || '0'} ${delta < 0 ? '\u2212' : '+'} ${Math.abs(delta)}`; // both terms always shown
        expect(t.params?.sum, `${id}#${s}`).toBe(expected);
        expect(terms.reduce((a, b) => a + b, 0) + delta).toBe(SEMIS[iv]);
      }
    }
  });

  it('scale-position: the spelled scale is the hand-coded major scale and equals the target pitch classes', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('scale-position', s);
      if (ex.type !== 'fret-build') throw new Error('fret-build expected');
      const t = why(ex);
      const key = noteName((ex.prompt.text.params?.tonic as { note: Note }).note);
      const pcs = pcsOf(t, 'scale');
      expect(pcs, `#${s} ${key}`).toEqual(HAND[key]);
      expect([...pcs].sort((a, b) => a - b)).toEqual(ex.target.pitchClasses);
    }
  });

  it('scale-position-missing: names the missing degree and its note, which is what the accepted frets sound', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = tap(run('scale-position-missing', s));
      const t = why(ex);
      const key = noteName((ex.prompt.text.params?.tonic as { note: Note }).note);
      const deg = Number(ex.itemId.split(':')[2]);
      expect(pcsOf(t, 'scale'), `#${s}`).toEqual(HAND[key]);
      expect(t.params?.deg).toBe(deg);
      const answer = notePc((t.params?.note as { note: Note }).note);
      expect(answer).toBe((HAND[key] as number[])[deg - 1]);
      for (const p of ex.accept) expect(pcAt(p)).toBe(answer);
    }
  });

  it('power chords: root + fifth (7 half steps), consistent with the shown dots and accepted taps', () => {
    for (let s = 0; s < SEEDS; s++) {
      const b = run('power-build', s);
      if (b.type !== 'fret-build') throw new Error('fret-build expected');
      const tb = why(b);
      const rootPc = notePc((tb.params?.root as { note: Note }).note);
      expect(notePc((tb.params?.fifth as { note: Note }).note)).toBe(mod(rootPc + 7, 12));
      expect([...b.target.pitchClasses].sort((x, y) => x - y)).toEqual([rootPc, mod(rootPc + 7, 12)].sort((x, y) => x - y));

      const n = choice(run('power-name', s));
      const tn = why(n);
      const marks = (fretboard(n).marks as { pos: FretPos }[]).map((m) => m.pos);
      expect(notePc((tn.params?.root as { note: Note }).note)).toBe(pcAt(marks[0] as FretPos));
      expect(notePc((tn.params?.fifth as { note: Note }).note)).toBe(pcAt(marks[1] as FretPos));
      expect(tn.params?.s).toBe((marks[0] as FretPos).string);
      expect(tn.params?.f).toBe((marks[0] as FretPos).fret);

      const r = tap(run('root-find', s));
      const tr = why(r);
      expect(notePc((tr.params?.root as { note: Note }).note)).toBe(pcAt(r.accept[0] as FretPos));
      expect(notePc((tr.params?.fifth as { note: Note }).note)).toBe(mod(pcAt(r.accept[0] as FretPos) + 7, 12));
    }
  });

  it('note-anywhere adds a landmark path for the lowest accepted spot', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('note-anywhere', s);
      if (ex.type !== 'fret-build') throw new Error('fret-build expected');
      const t = why(ex);
      const low = [...(ex.target.exactPositions as FretPos[])].sort((a, b) => b.string - a.string || a.fret - b.fret)[0] as FretPos;
      expect(t.params?.string).toBe(low.string);
      const suffix = t.key.split('.').pop();
      if (suffix === 'whyLandmark') {
        expect([0, 5]).toContain(low.fret);
        continue;
      }
      const L = suffix === 'whyOpen' ? 0 : 5;
      const path = pcsOf(t, 'path');
      expect(path.length - 1, `#${s}`).toBe(Math.abs(low.fret - L));
      expect(path[0]).toBe(pcAt({ string: low.string, fret: L }));
      expect(path[path.length - 1]).toBe(pcAt(low));
    }
  });

  it('power chord why lines show E#/B#/Cb/Fb with their common name', () => {
    let seen = 0;
    for (let s = 0; s < 400; s++) {
      const ex = run('power-build', s);
      const t = why(ex);
      for (const k of ['root', 'fifth']) {
        const n = (t.params?.[k] as { note: Note; alt?: true });
        expect(n.alt).toBe(true);
        const odd = ['E#', 'B#', 'Cb', 'Fb'].includes(noteName(n.note));
        if (odd) {
          seen++;
          expect(render(t, EN)).toContain(`${noteName(n.note).replace('#', '\u266f').replace('b', '\u266d')} (= ${SHARP_NAMES[notePc(n.note)]})`);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('note-anywhere lists every accepted position as string:fret', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('note-anywhere', s);
      if (ex.type !== 'fret-build') throw new Error('fret-build expected');
      const where = (why(ex).params?.where as string).split(', ');
      expect(where.sort()).toEqual((ex.target.exactPositions as FretPos[]).map(posKey).sort());
    }
  });
});

describe('show me demos', () => {
  beforeAll(initHelpI18n);
  const board = (d: Demo) => {
    if (d.scene.kind !== 'fretboard') throw new Error('fretboard scene expected');
    return d.scene;
  };
  const marksOf = (ex: Exercise) => (ex.prompt.media as { marks: { pos: FretPos; label?: string }[] }).marks;

  it('contract: valid steps, answer last, real pitches, tap targets accepted, hint marks never an answer (200 seeds)', () => {
    checkDemoContract(IDS);
    checkGuitarDemoContract(IDS);
  });

  it('interval shapes: start on the root, cross strings then frets, and the last step sounds the interval above it', () => {
    for (const id of ['interval-shape', 'interval-shape-thirds']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = run(id, s);
        const root = marksOf(ex)[0]!.pos;
        const iv = (ex.prompt.text.params?.interval as { interval: string }).interval;
        const d = demoOf(ex);
        expect(posKey(board(d).points[0]!.pos)).toBe(posKey(root));
        const m = stepMidis(d);
        expect(m[0]).toBe(midiAt(root));
        expect((m.at(-1) as number) - midiAt(root), `${id}#${s}`).toBe(SEMIS[iv]);
        const marks = hintMarksFor(ex);
        expect(marks.map(posKey)).toContain(posKey(root));
        const up = d.steps.find((st) => st.caption?.key === 'demo.shape.string');
        if (up) for (const ctx of [EN]) expect(render(up.caption!, ctx)).toMatch(/^Next string, same fret: \+\d, \d+ half steps in all$/);
        for (const mk of marks) expect(mk.fret).toBe(root.fret);
      }
    }
  });

  it('note-anywhere: walks to one spot from a landmark, then lights every accepted spot; hint marks are open strings', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('note-anywhere', s);
      if (ex.type !== 'fret-build') throw new Error('fret-build');
      const d = demoOf(ex);
      const sc = board(d);
      expect(keys(d.answerFocus.map((i) => sc.points[i]!.pos))).toEqual(keys(ex.target.exactPositions ?? []));
      expect(keys(d.tapTarget as FretPos[])).toEqual(keys(ex.target.exactPositions ?? []));
      for (const m of hintMarksFor(ex)) expect(m.fret).toBe(0);
    }
  });

  it('scale-position: lights every scale spot of the window by degree; the degrees you missed come last', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('scale-position', s);
      if (ex.type !== 'fret-build') throw new Error('fret-build');
      const all = ex.target.pitchClasses.flatMap((pc) => {
        const out: FretPos[] = [];
        for (const st of [1, 2, 3, 4, 5, 6] as FretPos['string'][]) for (let f = ex.fretRange[0]; f <= ex.fretRange[1]; f++) if (pcAt({ string: st, fret: f }) === pc) out.push({ string: st, fret: f });
        return out;
      });
      const d = demoOf(ex);
      const sc = board(d);
      expect(keys(sc.points.map((p) => p.pos))).toEqual(keys(all));
      expect(d.answerFocus).toHaveLength(all.length);
      // One step per degree (all its spots together, degree 1 to 7), then the whole scale.
      const scalePcs = (ex.prompt.text.params?.tonic as { note: Note }).note;
      const degPcs = [0, 2, 4, 5, 7, 9, 11].map((x) => mod(notePc(scalePcs) + x, 12));
      const stepPcs = (dd: Demo) => dd.steps.slice(0, 7).map((st) => [...new Set(st.focus.map((i) => pcAt(board(dd).points[i]!.pos)))]);
      expect(d.steps, `#${s}`).toHaveLength(8);
      expect(stepPcs(d), `#${s}`).toEqual(degPcs.map((pc) => [pc]));
      for (const [k, st] of d.steps.slice(0, 7).entries()) expect(keys(st.focus.map((i) => sc.points[i]!.pos))).toEqual(keys(all.filter((p) => pcAt(p) === degPcs[k])));
      expect(d.steps[7]!.focus).toHaveLength(all.length);
      // Always starts on the tonic, even when missed; the other missed degrees come last.
      const tonicPc = degPcs[0] as number;
      const dm = demoOf(ex, { type: 'fret-build', positions: all.filter((p) => pcAt(p) !== tonicPc) });
      expect(stepPcs(dm), `#${s}`).toEqual(degPcs.map((pc) => [pc]));
      const dm3 = demoOf(ex, { type: 'fret-build', positions: all.filter((p) => pcAt(p) !== degPcs[2]) });
      expect(stepPcs(dm3), `#${s}`).toEqual([0, 1, 3, 4, 5, 6, 2].map((k) => [degPcs[k] as number]));
      expect(hintMarksFor(ex)).toEqual([]);
    }
  });

  it('scale-position-missing: one step per degree, the missing degree last; hint marks are the shown roots', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('scale-position-missing', s);
      if (ex.type !== 'fret-tap') throw new Error('fret-tap');
      const d = demoOf(ex);
      expect(d.steps).toHaveLength(7);
      const sc = board(d);
      expect(keys(d.answerFocus.map((i) => sc.points[i]!.pos))).toEqual(keys(ex.accept));
      expect(keys(d.steps.at(-1)!.focus.map((i) => sc.points[i]!.pos))).toEqual(keys(ex.accept));
      const roots = marksOf(ex).filter((m) => m.label === 'root').map((m) => m.pos);
      expect(keys(hintMarksFor(ex))).toEqual(keys(roots));
    }
  });

  it('power chords: root then the fifth two frets up on the next string, seven half steps apart', () => {
    for (const id of ['power-build', 'power-name', 'root-find']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = run(id, s);
        const sc = board(demoOf(ex));
        const [r, f] = sc.points as unknown as [{ pos: FretPos }, { pos: FretPos }];
        expect(f.pos.string).toBe(r.pos.string - 1);
        expect(f.pos.fret).toBe(r.pos.fret + 2);
        expect(midiAt(f.pos) - midiAt(r.pos)).toBe(7);
        if (id !== 'power-build') expect(posKey(r.pos)).toBe(posKey(marksOf(ex)[0]!.pos));
        if (id === 'root-find') expect(hintMarksFor(ex)).toEqual([]);
      }
    }
  });
});

describe('hint marks are all or nothing', () => {
  /** Independent landmark sets: what each hint tells the learner to start from. */
  const landmarks = (ex: Exercise): FretPos[] => {
    const marks = (ex.prompt.media as { marks?: { pos: FretPos; label?: string }[] } | undefined)?.marks ?? [];
    const strings = (ex as { strings?: number[] }).strings ?? [];
    const range = (ex as { fretRange?: [number, number] }).fretRange ?? [0, 12];
    const on = (st: number, frets: number[]): FretPos[] => frets.map((fret) => ({ string: st as FretPos['string'], fret }));
    switch (ex.templateId) {
      case 'string-name': return on(6, [0]).concat(on(1, [0]));
      case 'note-on-string':
      case 'note-on-string-upper': return on(strings[0] as number, [0, 5, 12]);
      case 'note-anywhere': return [1, 2, 3, 4, 5, 6].flatMap((st) => on(st, [0]));
      case 'interval-shape':
      case 'interval-shape-thirds': return [marks[0]!.pos];
      case 'scale-position-missing': return marks.filter((m) => m.label === 'root').map((m) => m.pos);
      case 'power-build': return on(strings[0] as number, [0, 5, 12]).filter((p) => p.fret >= range[0] && p.fret <= range[1]);
      default: return [];
    }
  };
  it('every fret exercise glows its whole landmark set, or nothing when any landmark is an answer (200 seeds)', () => {
    const ids = ['string-name', 'note-on-string', 'note-on-string-upper', 'note-anywhere', 'interval-shape', 'interval-shape-thirds', 'scale-position', 'scale-position-missing', 'power-build', 'root-find', 'play-note-low', 'play-note-upper'];
    for (const id of ids) {
      let full = 0;
      for (let s = 0; s < SEEDS; s++) {
        const top = run(id, s);
        const ex = top.type === 'play' ? top.fallback : top;
        if (ex.type !== 'fret-tap' && ex.type !== 'fret-build') continue;
        const set = landmarks(ex);
        const ok = new Set(acceptedPositions(ex).map(posKey));
        const leaks = set.some((p) => ok.has(posKey(p)));
        const got = keys(hintMarksFor(top));
        expect(got, `${id}#${s}`).toEqual(leaks ? [] : keys(set));
        if (got.length) full++;
      }
      if (!['scale-position', 'root-find'].includes(id)) expect(full, `${id} glows sometimes`).toBeGreaterThan(0);
    }
  });
});

describe('show me polish', () => {
  beforeAll(initHelpI18n);
  it('power-build: the hint names the landmarks it glows (fret 5 and fret 12 rules, open notes)', () => {
    const ex = run('power-build', 1);
    const h = getTemplate('power-build').hint(ex);
    const ps = Object.values(h.params ?? {}).flatMap((p) => (typeof p === 'object' && 'rule' in p ? [p.rule] : []));
    expect(ps).toEqual(expect.arrayContaining(['adjacentStrings', 'octaveFret', 'tuning']));
  });
  it('captions: fret moves give the running total in all', () => {
    expect(render({ key: 'demo.shape.fretUp', params: { count: 6 } }, EN)).toBe('One fret up: 6 half steps in all');
    expect(render({ key: 'demo.shape.fretDown', params: { count: 6 } }, FR)).toBe('Une case plus bas\u00a0: 6 demi-tons en tout');
    expect(render({ key: 'demo.shape.string', params: { jump: 5, total: 5 } }, FR)).toBe('Corde suivante, même case\u00a0: +5, soit 5 demi-tons en tout');
    expect(render({ key: 'demo.fret.twelve', params: { note: { note: { letter: 'E', acc: 0 } } } }, FR)).toBe('Case 12\u00a0: Mi, comme la corde à vide');
  });
});

describe('one spelling per fret per exercise', () => {
  beforeAll(initHelpI18n);
  const notesIn = (t: Text): Note[] => Object.values(t.params ?? {}).flatMap((p) => (typeof p !== 'object' ? [] : 'note' in p ? [p.note] : 'notes' in p ? p.notes : 'list' in p ? p.list : []));
  /** Every note spelled in the Why/yours lines, the demo captions, points and yours chip. */
  function spelled(ex: Exercise, answer: Answer): Note[] {
    const t = getTemplate(ex.templateId);
    const out = (t.explain?.(ex, answer) ?? []).flatMap(notesIn);
    const d = demoOf(ex, answer);
    for (const st of d.steps) if (st.caption) out.push(...notesIn(st.caption));
    if (d.scene.kind === 'fretboard') {
      out.push(...d.scene.points.map((p) => p.note));
      const y = d.yours;
      if (y && !Array.isArray(y)) out.push(y.note);
    }
    if (d.scene.kind === 'notes') out.push(...d.scene.notes);
    return out;
  }
  const wrongAnswers = (ex: Exercise): Answer[] => {
    const scr = ex.type === 'play' ? ex.fallback : ex;
    if (scr.type === 'choice') return scr.options.map((_, index) => ({ type: 'choice' as const, index })).filter((a) => a.index !== scr.correct);
    if (scr.type !== 'fret-tap') return [];
    const ok = new Set(scr.accept.map((p) => `${p.string}:${p.fret}`));
    const out: Answer[] = [];
    for (const string of (scr.strings ?? [6, 5, 4, 3, 2, 1]) as FretPos['string'][]) {
      for (let fret = scr.fretRange[0]; fret <= scr.fretRange[1]; fret += 2) if (!ok.has(`${string}:${fret}`)) out.push({ type: 'fret-tap', pos: { string, fret } });
    }
    return out.filter((_, i) => i % 5 === 0);
  };

  it.each(['note-on-string', 'note-on-string-upper', 'name-marked-note', 'tab-read', 'play-note-low', 'play-note-upper', 'note-anywhere'])('%s: a pitch class has one spelling', (id) => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run(id, s);
      const answers: Array<Answer | undefined> = [undefined, ...wrongAnswers(ex)];
      for (const a of answers) {
        const seen = new Map<number, string>();
        for (const n of spelled(ex, a as Answer)) {
          const k = `${n.letter}${n.acc}`;
          const prev = seen.get(pitchClass(n));
          expect(prev === undefined || prev === k, `${id}#${s} ${JSON.stringify(a)}: ${prev} vs ${k}`).toBe(true);
          seen.set(pitchClass(n), k);
        }
      }
    }
  });
});
