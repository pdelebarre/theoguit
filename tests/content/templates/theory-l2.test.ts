import { beforeAll, describe, it, expect } from 'vitest';
import { createRng } from '../../../src/content/rng';
import { TEMPLATES, getTemplate } from '../../../src/content/templates';
import type { Exercise, Option, Param, Text } from '../../../src/content/types';
import { INTERVALS, midi, noteToString, parseNote, pitchClass, type IntervalName, type Note } from '../../../src/theory';

const midiOf = (n: Note): number => midi(n);
import en from '../../../src/locales/en.json';
import fr from '../../../src/locales/fr.json';
import { EN, FR, checkDemoContract, checkFrench, checkHelpContract, demoOf, initHelpI18n, optText, mentions, orderSequence, render, stepMidis } from './helpTestUtil';

const SEEDS = 200;
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NATURAL_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mod = (n: number, m: number) => ((n % m) + m) % m;
const pcOf = (s: string) => pitchClass(parseNote(s));
const accOf = (s: string) => (s.endsWith('#') ? 1 : s.endsWith('b') ? -1 : 0);

/** Hand-counted semitones and letter distance of every interval (independent of the theory engine). */
const IV: Record<string, { semis: number; letters: number }> = {
  m2: { semis: 1, letters: 1 },
  M2: { semis: 2, letters: 1 },
  m3: { semis: 3, letters: 2 },
  M3: { semis: 4, letters: 2 },
  P4: { semis: 5, letters: 3 },
  TT: { semis: 6, letters: 3 },
  P5: { semis: 7, letters: 4 },
  m6: { semis: 8, letters: 5 },
  M6: { semis: 9, letters: 5 },
  m7: { semis: 10, letters: 6 },
  M7: { semis: 11, letters: 6 },
  P8: { semis: 12, letters: 7 },
};
const NAME_SET = ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'];
const EAR_SET = ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'P8'];

/** Hard-coded major scales (standard theory tables). */
const SCALES: Record<string, string[]> = {
  C: ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
  G: ['G', 'A', 'B', 'C', 'D', 'E', 'F#'],
  D: ['D', 'E', 'F#', 'G', 'A', 'B', 'C#'],
  A: ['A', 'B', 'C#', 'D', 'E', 'F#', 'G#'],
  E: ['E', 'F#', 'G#', 'A', 'B', 'C#', 'D#'],
  B: ['B', 'C#', 'D#', 'E', 'F#', 'G#', 'A#'],
  'F#': ['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#'],
  F: ['F', 'G', 'A', 'Bb', 'C', 'D', 'E'],
  Bb: ['Bb', 'C', 'D', 'Eb', 'F', 'G', 'A'],
  Eb: ['Eb', 'F', 'G', 'Ab', 'Bb', 'C', 'D'],
  Ab: ['Ab', 'Bb', 'C', 'Db', 'Eb', 'F', 'G'],
  Db: ['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C'],
  Gb: ['Gb', 'Ab', 'Bb', 'Cb', 'Db', 'Eb', 'F'],
};
/** Circle of fifths, flat side to sharp side: index 6 is C, index - 6 is the signed number of sharps. */
const CIRCLE = ['Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#'];
const sigOf = (key: string) => CIRCLE.indexOf(key) - 6; // + sharps, - flats
const ENHARMONIC_ODD = ['E#', 'Fb', 'B#', 'Cb'];

const lookup = (data: unknown, key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], data);
const hasKey = (data: unknown, key: string) => ['', '_one', '_other'].some((s) => typeof lookup(data, key + s) === 'string');

const run = (id: string, seed: number): Exercise => getTemplate(id).generate(createRng(seed));
function choice(ex: Exercise) {
  if (ex.type !== 'choice') throw new Error('expected choice');
  return ex;
}
function textOf(o: Option): Text {
  if (!('text' in o)) throw new Error('expected text option');
  return o.text;
}
const noteOf = (o: Option): Note => (textOf(o).params?.note as { note: Note }).note;
const ivOf = (o: Option): string => (textOf(o).params?.interval as { interval: string }).interval;
const correctOpt = (ex: Exercise): Option => {
  const c = choice(ex);
  return c.options[c.correct] as Option;
};
const promptNote = (ex: Exercise, name: string): Note => (ex.prompt.text.params?.[name] as { note: Note }).note;

function allTexts(ex: Exercise): Text[] {
  const out: Text[] = [ex.prompt.text];
  const opts = ex.type === 'choice' ? ex.options : ex.type === 'order' ? ex.items : [];
  for (const o of opts) if ('text' in o) out.push(o.text);
  return out;
}

const IDS = [
  'interval-semitones',
  'interval-name',
  'interval-above',
  'interval-ear',
  'scale-step-pattern',
  'scale-degree',
  'scale-order',
  'key-sig-count',
  'key-from-sig',
];
const SKILLS: Record<string, string> = {
  'interval-semitones': 'T4-1',
  'interval-name': 'T4-2',
  'interval-above': 'T4-2',
  'interval-ear': 'T4-3',
  'scale-step-pattern': 'T5-1',
  'scale-degree': 'T5-2',
  'scale-order': 'T5-3',
  'key-sig-count': 'T6-1',
  'key-from-sig': 'T6-2',
};

describe('theory level 2 templates: common contract', () => {
  for (const id of IDS) {
    describe(id, () => {
      it('is registered with the right skillId, type and ids', () => {
        expect(TEMPLATES[id]).toBeDefined();
        expect(TEMPLATES[id]?.skillId).toBe(SKILLS[id]);
        for (let s = 0; s < SEEDS; s++) {
          const ex = run(id, s);
          expect(ex.skillId).toBe(SKILLS[id]);
          expect(ex.type).toBe(id === 'scale-order' ? 'order' : 'choice');
          expect(ex.id.startsWith(`${id === 'scale-step-pattern' ? 'scale-step-pattern' : id}:${ex.itemId}:`)).toBe(true);
        }
      });
      it('has unique options, a valid correct index, existing keys and octave-free note params', () => {
        for (let s = 0; s < SEEDS; s++) {
          const ex = run(id, s);
          const opts = ex.type === 'choice' ? ex.options : ex.type === 'order' ? ex.items : [];
          const json = opts.map((o) => JSON.stringify(o));
          expect(new Set(json).size).toBe(json.length);
          expect(json.length).toBeGreaterThanOrEqual(id === 'scale-step-pattern' ? 2 : 3);
          if (ex.type === 'choice') {
            expect(ex.correct).toBeGreaterThanOrEqual(0);
            expect(ex.correct).toBeLessThan(ex.options.length);
          }
          for (const t of allTexts(ex)) {
            expect(hasKey(en, t.key), `en ${t.key}`).toBe(true);
            expect(hasKey(fr, t.key), `fr ${t.key}`).toBe(true);
            for (const v of Object.values(t.params ?? {}) as Param[]) {
              if (typeof v === 'object' && 'note' in v) expect(v.note.octave).toBeUndefined();
            }
          }
        }
      });
    });
  }
});

describe('interval-semitones', () => {
  it('counts half steps, with distractors next to the answer', () => {
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('interval-semitones', s);
      const m = /^interval-semitones:(m2|M2|m3|M3|P4|TT|P5|m6|M6|m7|M7|P8)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const iv = (m as RegExpExecArray)[1] as string;
      seen.add(iv);
      expect((ex.prompt.text.params?.interval as { interval: string }).interval).toBe(iv);
      const c = choice(ex);
      const counts = c.options.map((o) => textOf(o).params?.count as number);
      const answer = IV[iv]?.semis as number;
      expect(counts[c.correct]).toBe(answer);
      expect(c.options.length).toBe(4);
      for (const o of c.options) expect(textOf(o).key).toBe('ex.common.semitones');
      for (const n of counts) {
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(12);
        expect(Math.abs(n - answer)).toBeLessThanOrEqual(3);
      }
      for (const d of [-1, 1]) if (answer + d >= 1 && answer + d <= 12) expect(counts).toContain(answer + d);
    }
    expect([...seen].sort()).toEqual(Object.keys(IV).sort());
  });
});

describe('interval-name', () => {
  it('names the interval between two notes (at most single accidentals)', () => {
    const seen = new Set<string>();
    let withAcc = 0;
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('interval-name', s);
      const m = /^interval-name:([A-G][#b]?):(m2|M2|m3|M3|P4|P5|m6|M6|m7|M7|P8)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const [, root, iv] = m as RegExpExecArray;
      seen.add(iv as string);
      const a = noteToString(promptNote(ex, 'a'));
      const b = noteToString(promptNote(ex, 'b'));
      expect(a).toBe(root);
      expect(ENHARMONIC_ODD).not.toContain(b);
      expect(Math.abs(accOf(b))).toBeLessThanOrEqual(1);
      if (accOf(a) !== 0 || accOf(b) !== 0) withAcc++;
      // independent check: letter distance and semitone count
      const letterDist = mod(LETTERS.indexOf(b[0] as string) - LETTERS.indexOf((root as string)[0] as string), 7);
      const info = IV[iv as string] as { semis: number; letters: number };
      expect(letterDist).toBe(info.letters % 7);
      expect(mod(pcOf(b) - pcOf(a), 12)).toBe(info.semis % 12);
      expect(ivOf(correctOpt(ex))).toBe(iv);
      const c = choice(ex);
      const names = c.options.map(ivOf);
      expect(names.length).toBe(4);
      for (const n of names) expect(NAME_SET).toContain(n);
      for (const d of [-1, 1]) {
        const near = NAME_SET.find((n) => IV[n]?.semis === info.semis + d);
        if (near) expect(names, `${root} ${iv}`).toContain(near);
      }
    }
    expect([...seen].sort()).toEqual([...NAME_SET].sort());
    expect(withAcc).toBeGreaterThan(30);
  });
});

describe('interval-above', () => {
  it('spells the note above with the right letter and accidental', () => {
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('interval-above', s);
      const m = /^interval-above:([A-G][#b]?):(m2|M2|m3|M3|P4|P5|m6|M6|m7|M7|P8)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const [, root, iv] = m as RegExpExecArray;
      seen.add(iv as string);
      expect(noteToString(promptNote(ex, 'note'))).toBe(root);
      expect((ex.prompt.text.params?.interval as { interval: string }).interval).toBe(iv);
      const info = IV[iv as string] as { semis: number; letters: number };
      // by hand: target letter, target pitch class, accidental = difference
      const letter = LETTERS[(LETTERS.indexOf((root as string)[0] as string) + info.letters) % 7] as string;
      const targetPc = mod(pcOf(root as string) + info.semis, 12);
      const acc = mod(targetPc - (NATURAL_PC[letter] as number) + 6, 12) - 6;
      expect(Math.abs(acc)).toBeLessThanOrEqual(1); // generator must skip double accidentals
      const expected = letter + (acc === 1 ? '#' : acc === -1 ? 'b' : '');
      expect(ENHARMONIC_ODD).not.toContain(expected);
      expect(noteToString(noteOf(correctOpt(ex)))).toBe(expected);
      const c = choice(ex);
      c.options.forEach((o, i) => {
        if (i === c.correct) return;
        const d = mod(pitchClass(noteOf(o)) - targetPc + 6, 12) - 6;
        expect(d).not.toBe(0); // never an enharmonic of the answer
        expect(Math.abs(d)).toBeLessThanOrEqual(2);
      });
    }
    expect([...seen].sort()).toEqual([...NAME_SET].sort());
  });
});

describe('interval-ear', () => {
  it('plays two notes (octave 3-4 root) and names the interval', () => {
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('interval-ear', s);
      const m = /^interval-ear:(m2|M2|m3|M3|P4|P5|P8)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const iv = (m as RegExpExecArray)[1] as string;
      seen.add(iv);
      const media = ex.prompt.media;
      expect(media?.kind).toBe('audio');
      if (!media || media.kind !== 'audio' || media.cue.type !== 'notes-seq') throw new Error('expected notes-seq cue');
      const [lo, hi] = media.cue.notes as [Note, Note];
      expect(media.cue.notes.length).toBe(2);
      expect([3, 4]).toContain(lo.octave);
      const abs = (n: Note) => (n.octave as number) * 12 + (NATURAL_PC[n.letter] as number) + n.acc;
      expect(abs(hi) - abs(lo)).toBe((IV[iv] as { semis: number }).semis);
      expect(ivOf(correctOpt(ex))).toBe(iv);
      const names = choice(ex).options.map(ivOf);
      expect(names.length).toBe(4);
      for (const n of names) expect(EAR_SET).toContain(n);
      for (const d of [-1, 1]) {
        const near = EAR_SET.find((n) => IV[n]?.semis === (IV[iv] as { semis: number }).semis + d);
        if (near) expect(names).toContain(near);
      }
    }
    expect([...seen].sort()).toEqual([...EAR_SET].sort());
  });
});

describe('scale-step-pattern', () => {
  it('knows W W H W W W H', () => {
    const PATTERN = 'WWHWWWH';
    const seen = new Set<number>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('scale-step-pattern', s);
      const m = /^scale-step:([1-7])$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const n = Number((m as RegExpExecArray)[1]);
      seen.add(n);
      expect(ex.prompt.text.params?.from).toBe(n);
      expect(ex.prompt.text.params?.to).toBe(n + 1);
      const c = choice(ex);
      expect(c.options.map((o) => textOf(o).key).sort()).toEqual(['ex.common.halfStep', 'ex.common.wholeStep']);
      expect(textOf(correctOpt(ex)).key).toBe(PATTERN[n - 1] === 'W' ? 'ex.common.wholeStep' : 'ex.common.halfStep');
    }
    expect(seen.size).toBe(7);
  });
});

describe('scale-degree', () => {
  it('finds the degree of a major scale against hard-coded scales', () => {
    const keys = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('scale-degree', s);
      const m = /^scale-degree:([A-G][#b]?):([2-7])$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const [, key, deg] = m as RegExpExecArray;
      keys.add(key as string);
      expect(Object.keys(SCALES)).toContain(key);
      expect(noteToString(promptNote(ex, 'tonic'))).toBe(key);
      expect(ex.prompt.text.params?.deg).toBe(Number(deg));
      const answer = (SCALES[key as string] as string[])[Number(deg) - 1] as string;
      expect(noteToString(noteOf(correctOpt(ex)))).toBe(answer);
      const c = choice(ex);
      expect(c.options.length).toBe(4);
      c.options.forEach((o, i) => {
        if (i === c.correct) return;
        const d = mod(pitchClass(noteOf(o)) - pcOf(answer) + 6, 12) - 6;
        expect(d).not.toBe(0);
        expect(Math.abs(d)).toBeLessThanOrEqual(2);
      });
    }
    expect(keys.size).toBe(13);
  });
});

describe('scale-order', () => {
  it('orders the seven notes from the tonic up', () => {
    const keys = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('scale-order', s);
      if (ex.type !== 'order') throw new Error('expected order');
      const m = /^scale-order:([A-G][#b]?)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const key = (m as RegExpExecArray)[1] as string;
      keys.add(key);
      expect(noteToString(promptNote(ex, 'tonic'))).toBe(key);
      expect(ex.items.length).toBe(7);
      expect([...ex.correctOrder].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
      expect(ex.correctOrder.map((i) => noteToString(noteOf(ex.items[i] as Option)))).toEqual(SCALES[key]);
      expect(ex.correctOrder).not.toEqual([0, 1, 2, 3, 4, 5, 6]); // shuffled
    }
    expect(keys.size).toBe(13);
  });
});

/** Option -> signed signature (+ sharps, - flats). */
function sigFromOption(o: Option): number {
  const t = textOf(o);
  if (t.key === 'ex.common.noAccidentals') return 0;
  const n = t.params?.count as number;
  if (t.key === 'ex.common.sharps') return n;
  if (t.key === 'ex.common.flats') return -n;
  throw new Error(`unexpected option ${t.key}`);
}

describe('key-sig-count', () => {
  it('counts sharps/flats of every key; distractors are neighbours on the circle of fifths', () => {
    const keys = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('key-sig-count', s);
      const m = /^key-sig-count:([A-G][#b]?)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const key = (m as RegExpExecArray)[1] as string;
      keys.add(key);
      expect(noteToString(promptNote(ex, 'tonic'))).toBe(key);
      const c = choice(ex);
      const sigs = c.options.map(sigFromOption);
      expect(sigs[c.correct]).toBe(sigOf(key));
      expect(c.options.length).toBe(4);
      // derive the pos of each distractor in the circle: never beyond 3 away, never the enharmonic twin
      for (const sg of sigs) expect(Math.abs(sg - sigOf(key))).toBeLessThanOrEqual(3);
      for (const d of [-1, 1]) if (CIRCLE[sigOf(key) + 6 + d]) expect(sigs).toContain(sigOf(key) + d);
      if (key === 'F#') expect(sigs.every((x) => x > 0)).toBe(true);
      if (key === 'Gb') expect(sigs.every((x) => x < 0)).toBe(true);
      if (key === 'C') expect(textOf(correctOpt(ex)).key).toBe('ex.common.noAccidentals');
    }
    expect(keys.size).toBe(13);
  });
});

describe('key-from-sig', () => {
  it('finds the key of a signature; distractors are neighbouring keys, never the enharmonic twin', () => {
    const items = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('key-from-sig', s);
      const m = /^key-from-sig:([0-6])([sf])$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const [, n, kind] = m as RegExpExecArray;
      items.add(ex.itemId);
      const signed = kind === 's' ? Number(n) : -Number(n);
      const answer = CIRCLE[signed + 6] as string;
      expect(ex.prompt.text.params?.count).toBe(Number(n));
      expect(ex.prompt.text.key).toBe(Number(n) === 0 ? 'ex.key-from-sig.none' : kind === 's' ? 'ex.key-from-sig.sharps' : 'ex.key-from-sig.flats');
      expect(noteToString(noteOf(correctOpt(ex)))).toBe(answer);
      const c = choice(ex);
      expect(c.options.length).toBe(4);
      const names = c.options.map((o) => noteToString(noteOf(o)));
      c.options.forEach((o, i) => {
        if (i === c.correct) return;
        const k = noteToString(noteOf(o));
        expect(Object.keys(SCALES)).toContain(k);
        expect(pcOf(k)).not.toBe(pcOf(answer)); // not the enharmonic twin
        expect(Math.abs(sigOf(k) - signed)).toBeLessThanOrEqual(3);
      });
      for (const d of [-1, 1]) if (CIRCLE[signed + 6 + d]) expect(names).toContain(CIRCLE[signed + 6 + d]);
    }
    expect(items.size).toBe(13); // 0s, 1s-6s, 1f-6f
  });
  it('the shortcuts taught on card T6-2 really work', () => {
    const SHARP_ORDER = ['F#', 'C#', 'G#', 'D#', 'A#', 'E#', 'B#'];
    const FLAT_ORDER = ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Fb'];
    for (let n = 1; n <= 6; n++) {
      // sharps: the key is a half step above the last sharp
      const last = SHARP_ORDER[n - 1] as string;
      const key = CIRCLE[6 + n] as string;
      expect(mod(pcOf(key) - pcOf(last), 12)).toBe(1);
      expect((SCALES[key] as string[]).filter((x) => x.endsWith('#')).length).toBe(n);
    }
    for (let n = 2; n <= 6; n++) {
      // flats: the key is the second-to-last flat
      expect(CIRCLE[6 - n]).toBe(FLAT_ORDER[n - 2]);
      expect((SCALES[CIRCLE[6 - n] as string] as string[]).filter((x) => x.endsWith('b')).length).toBe(n);
    }
    expect(SCALES.F?.filter((x) => x.endsWith('b'))).toEqual(['Bb']);
  });
});

describe('cards, titles and units', () => {
  const lessons = ['T4', 'T5', 'T6'].flatMap((u) => [1, 2, 3].map((n) => `${u}-${n}`));
  it('exist in en and fr', () => {
    for (const l of lessons) {
      for (const data of [en, fr]) {
        expect(typeof lookup(data, `skill.${l}`), `skill.${l}`).toBe('string');
        expect(typeof lookup(data, `card.${l}`), `card.${l}`).toBe('string');
      }
    }
    for (const u of ['T4', 'T5', 'T6']) {
      expect(typeof lookup(en, `unit.${u}`)).toBe('string');
      expect(typeof lookup(fr, `unit.${u}`)).toBe('string');
    }
  });
  for (const [name, data] of [['en', en], ['fr', fr]] as const) {
    it(`${name} cards use tokens, not literal note names`, () => {
      for (const id of lessons) {
        const text = (data.card as Record<string, string>)[id] as string;
        const stripped = text.replace(/\{\{[^}]*\}\}/g, '');
        expect(stripped, id).not.toMatch(/(?<![\p{L}\d'])[A-G][♯♭#]?(?![\p{L}\d])/u);
        expect(stripped, id).not.toMatch(/(?<![\p{L}\d'])(?:Do|Ré|Mi|Fa|Sol|La|Si)[♯♭#]?(?![\p{L}\d])/u);
        for (const tok of text.match(/\{\{[^}]*\}\}/g) ?? []) expect(tok).toMatch(/^\{\{(?:[A-G][sb]?)\}\}$/);
      }
    });
  }
  it('French uses the music vocabulary, no English leftovers', () => {
    const cards = lessons.map((l) => (fr.card as Record<string, string>)[l] as string).join('\n').toLowerCase();
    for (const w of ['intervalle', 'demi-ton', 'ton', 'tierce', 'quarte juste', 'quinte juste', 'gamme majeure', 'degré', 'tonique', 'armure', 'dièse', 'bémol', 'cycle des quintes']) {
      expect(cards, w).toContain(w);
    }
    expect(cards).not.toMatch(/half step|whole step|semitone|sharp|flat|scale|\bkey\b/);
  });
  it('sharp and flat orders are written out on card T6-2', () => {
    for (const data of [en, fr]) {
      const text = (data.card as Record<string, string>)['T6-2'] as string;
      expect(text).toContain('{{F}} {{C}} {{G}} {{D}} {{A}} {{E}} {{B}}');
      expect(text).toContain('{{B}} {{E}} {{A}} {{D}} {{G}} {{C}} {{F}}');
    }
  });
  it('T5 cards quote the pattern and the C major scale', () => {
    expect((en.card as Record<string, string>)['T5-1']).toContain('{{C}} {{D}} {{E}} {{F}} {{G}} {{A}} {{B}} {{C}}');
    expect((fr.card as Record<string, string>)['T5-1']).toContain('{{C}} {{D}} {{E}} {{F}} {{G}} {{A}} {{B}} {{C}}');
  });
});

describe('scale-order hint', () => {
  beforeAll(initHelpI18n);
  it('never spells the correct sequence in order, even with rule params rendered (200 seeds)', () => {
    const t = getTemplate('scale-order');
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('scale-order', s);
      if (ex.type !== 'order') throw new Error('expected order');
      for (const ctx of [EN, FR]) {
        const hint = render(t.hint?.(ex) as Text, ctx);
        const names = ex.correctOrder.map((i) => render(optText(ex.items[i]), ctx));
        const letters = (x: string) => x.replace(/[\s,;:→.()-]+/g, '');
        expect(letters(hint), `#${s} ${ctx.locale}: ${hint}`).not.toContain(letters(names.slice(0, 4).join('')));
      }
    }
  });
});

describe('hints and explanations', () => {
  const HELP_IDS = ['interval-semitones', 'interval-name', 'interval-above', 'interval-ear', 'scale-step-pattern', 'scale-degree', 'scale-order', 'key-sig-count', 'key-from-sig'];
  beforeAll(initHelpI18n);
  it('every template has a hint and a why line that never leak, plus a comment on a wrong answer (en/letter and fr/solfege, 200 seeds)', () => {
    checkHelpContract(HELP_IDS);
  });
  it('renders in French with solfège names and no raw placeholders', () => {
    checkFrench(HELP_IDS, ['Do', 'Ré', 'Sol']);
  });
});

describe('explanation correctness (independent tables)', () => {
  const why = (ex: Exercise): Text => (getTemplate(ex.templateId).explain?.(ex) as Text[])[0] as Text;
  const pathOf = (t: Text): Note[] | undefined => (t.params?.path as { notes: Note[] } | undefined)?.notes;

  it('interval why lines: half-step count and a one-semitone-per-step path ending on the answer', () => {
    for (const id of ['interval-semitones', 'interval-name', 'interval-above', 'interval-ear']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = run(id, s);
        const iv = id === 'interval-semitones' || id === 'interval-above' ? (ex.prompt.text.params?.interval as { interval: string }).interval : ivOf(correctOpt(ex));
        const t = why(ex);
        const count = t.params?.count;
        expect(count, `${id}#${s}`).toBe((IV[iv] as { semis: number }).semis);
        const path = pathOf(t);
        if ((count as number) < 2 || (count as number) > 7) {
          expect(path, `${id}#${s} no path outside 2-7`).toBeUndefined();
          continue;
        }
        expect(path, `${id}#${s}`).toHaveLength((count as number) + 1);
        for (let i = 1; i < (path as Note[]).length; i++) expect(mod(pitchClass((path as Note[])[i] as Note) - pitchClass((path as Note[])[i - 1] as Note), 12)).toBe(1);
        const first = (path as Note[])[0] as Note;
        const last = (path as Note[])[(path as Note[]).length - 1] as Note;
        if (id === 'interval-semitones') expect(noteToString(first)).toBe('C');
        if (id === 'interval-name') {
          expect(noteToString(first)).toBe(noteToString(promptNote(ex, 'a')));
          expect(noteToString(last)).toBe(noteToString(promptNote(ex, 'b')));
        }
        if (id === 'interval-above') {
          expect(noteToString(first)).toBe(noteToString(promptNote(ex, 'note')));
          expect(noteToString(last)).toBe(noteToString(noteOf(correctOpt(ex))));
        }
        if (id === 'interval-ear') {
          const cue = (ex.prompt.media as { cue: { notes: Note[] } }).cue.notes;
          expect(pitchClass(first)).toBe(pitchClass(cue[0] as Note));
          expect(pitchClass(last)).toBe(pitchClass(cue[1] as Note));
        }
      }
    }
  });

  it('key-signature accidental lists follow the order of sharps/flats for the key', () => {
    const SHARPS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
    const FLATS = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
    for (const id of ['key-sig-count', 'key-from-sig']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = run(id, s);
        const key = noteToString(id === 'key-sig-count' ? promptNote(ex, 'tonic') : noteOf(correctOpt(ex)));
        const sig = sigOf(key);
        const expected = sig > 0 ? SHARPS.slice(0, sig).map((l) => `${l}#`) : FLATS.slice(0, -sig).map((l) => `${l}b`);
        const t = why(ex);
        const list = (t.params?.list as { list: Note[] }).list.map(noteToString);
        expect(list, `${id}#${s} ${key}`).toEqual(expected);
        expect(t.params?.count).toBe(Math.abs(sig));
      }
    }
  });
});

describe('key-from-sig one-flat hint', () => {
  it('never contains the answer, even with the general rules rendered', () => {
    let seen = 0;
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('key-from-sig', s);
      if (ex.prompt.text.key !== 'ex.key-from-sig.flats' || ex.prompt.text.params?.count !== 1) continue;
      seen++;
      const hint = getTemplate('key-from-sig').hint?.(ex) as Text;
      for (const ctx of [{ naming: 'letter', locale: 'en' }, { naming: 'solfege', locale: 'fr' }] as const) {
        expect(mentions(render(hint, ctx), textOf(correctOpt(ex)), ctx), `${ctx.locale} ${render(hint, ctx)}`).toBe(false);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('show me demos', () => {
  beforeAll(initHelpI18n);
  const IDS2 = ['interval-semitones', 'interval-name', 'interval-above', 'interval-ear', 'scale-step-pattern', 'scale-degree', 'scale-order', 'key-sig-count', 'key-from-sig'];
  const notesScene = (ex: Exercise) => {
    const d = demoOf(ex);
    if (d.scene.kind !== 'notes') throw new Error('notes scene expected');
    return { d, scene: d.scene };
  };
  const rising = (xs: number[]): boolean => xs.every((x, i) => i === 0 || x > (xs[i - 1] as number));
  const runL2 = (id: string, s: number): Exercise => getTemplate(id).generate(createRng(s));
  const correctOf = (ex: Exercise): Text => {
    if (ex.type !== 'choice') throw new Error('choice expected');
    return optText(ex.options[ex.correct]);
  };

  it('contract: valid steps, answer last, captions in en+fr, yours marks the pick (200 seeds)', () => {
    checkDemoContract(IDS2);
  });

  it('intervals: rising notes spanning exactly the interval, the last caption names its size', () => {
    for (const id of ['interval-semitones', 'interval-name', 'interval-above', 'interval-ear']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = runL2(id, s);
        const { d, scene } = notesScene(ex);
        const c = correctOf(ex);
        const iv = (id === 'interval-semitones' || id === 'interval-above'
          ? (ex.prompt.text.params?.interval as { interval: IntervalName }).interval
          : (c.params?.interval as { interval: IntervalName }).interval);
        const semis = INTERVALS[iv].semitones;
        const m = stepMidis(d);
        expect(rising(m), `${id}#${s}`).toBe(true);
        expect((m.at(-1) as number) - (m[0] as number), `${id}#${s}`).toBe(semis);
        const last = d.steps.at(-1)?.caption;
        expect(last?.params?.count).toBe(semis);
        expect(last?.params?.interval).toEqual({ interval: iv });
        expect(d.answerFocus).toEqual([scene.notes.length - 1]);
        if (id === 'interval-ear') {
          const cue = ex.prompt.media?.kind === 'audio' && ex.prompt.media.cue.type === 'notes-seq' ? ex.prompt.media.cue.notes : [];
          expect(m[0]).toBe(midiOf(cue[0] as Note));
        }
      }
    }
  });

  it('scale-degree and scale-order: the major scale, rising, from the tonic', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = runL2('scale-degree', s);
      const { d } = notesScene(ex);
      expect(rising(stepMidis(d))).toBe(true);
      expect(d.steps).toHaveLength(ex.prompt.text.params?.deg as number);

      const o = runL2('scale-order', s);
      const od = notesScene(o);
      for (const ctx of [EN, FR]) {
        const shown = od.scene.notes.map((n) => render({ key: 'ex.common.note', params: { note: { note: n } } }, ctx)).join(' → ');
        expect(shown).toBe(orderSequence(o, ctx));
      }
      expect(od.d.answerFocus).toEqual([0, 1, 2, 3, 4, 5, 6]);
      expect(rising(stepMidis(od.d))).toBe(true);
    }
  });

  it('scale-step-pattern: the two answer notes are one or two half steps apart, as the right answer says', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = runL2('scale-step-pattern', s);
      const { d } = notesScene(ex);
      const sound = new Map(d.steps.map((st) => [st.focus.at(-1), st.sound?.type === 'note' ? midiOf(st.sound.note) : NaN]));
      const [a, b] = d.answerFocus.map((i) => sound.get(i) as number);
      const gap = (b as number) - (a as number);
      expect(gap).toBe(correctOf(ex).key === 'ex.common.wholeStep' ? 2 : 1);
      expect(rising(stepMidis(d))).toBe(true);
    }
  });

  const letters = (notes: Note[]): string => notes.map((n) => n.letter).join('');
  const captionKeys = (ex: Exercise): string[] => demoOf(ex).steps.map((st) => st.caption?.key ?? '');

  it('interval-semitones: the full chromatic path, one chip per half step, even past a fifth', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = runL2('interval-semitones', s);
      const iv = (ex.prompt.text.params?.interval as { interval: IntervalName }).interval;
      const { d, scene } = notesScene(ex);
      expect(scene.notes, `#${s} ${iv}`).toHaveLength(INTERVALS[iv].semitones + 1);
      expect(stepMidis(d).slice(1).map((m, i) => m - (stepMidis(d)[i] as number))).toEqual(Array(INTERVALS[iv].semitones).fill(1));
    }
    for (const id of ['interval-name', 'interval-above']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = runL2(id, s);
        const iv = (id === 'interval-above' ? ex.prompt.text.params?.interval : correctOf(ex).params?.interval) as { interval: IntervalName };
        if (INTERVALS[iv.interval].semitones > 7) expect(notesScene(ex).scene.notes, `${id}#${s}`).toHaveLength(2);
      }
    }
  });

  it('key-sig-count: names every accidental in the literal order, then counts them in a final step', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = runL2('key-sig-count', s);
      const { d, scene } = notesScene(ex);
      const c = correctOf(ex);
      const count = c.key === 'ex.common.noAccidentals' ? 0 : (c.params?.count as number);
      const keys = captionKeys(ex);
      if (!count) {
        expect(keys).toEqual(['demo.keyHasNone']);
        continue;
      }
      const flat = c.key === 'ex.common.flats';
      expect(letters(scene.notes)).toBe((flat ? 'BEADGCF' : 'FCGDAEB').slice(0, count));
      expect(keys).toEqual([...Array(count).fill(flat ? 'demo.flatN' : 'demo.sharpN'), flat ? 'demo.keyHasFlats' : 'demo.keyHasSharps']);
      d.steps.slice(0, count).forEach((st, i) => {
        expect(st.caption?.params?.n).toBe(i + 1);
        expect(st.focus).toEqual([i]);
      });
      expect(d.steps.at(-1)?.caption?.params?.count).toBe(count);
      expect(d.steps.at(-1)?.focus).toEqual(scene.notes.map((_, i) => i));
    }
  });

  it('key-from-sig: sharps in order then a half step up; flats in order then the second-to-last; one flat is F', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = runL2('key-from-sig', s);
      const { d, scene } = notesScene(ex);
      const key = noteOf(correctOpt(ex));
      const [, n, kind] = /^key-from-sig:([0-6])([sf])$/.exec(ex.itemId) as unknown as [string, string, string];
      const count = Number(n);
      const answer = scene.notes[d.answerFocus[0] as number] as Note;
      expect(noteToString(answer), `#${s}`).toBe(noteToString(key));
      const m = stepMidis(d);
      if (count === 0) {
        expect(noteToString(key)).toBe('C');
      } else if (kind === 's') {
        expect(letters(scene.notes.slice(0, count))).toBe('FCGDAEB'.slice(0, count));
        expect(d.answerFocus).toEqual([count]);
        expect((m.at(-1) as number) - (m[count - 1] as number), `#${s} half step above the last sharp`).toBe(1);
      } else if (count === 1) {
        expect(noteToString(key)).toBe('F');
        expect(letters(scene.notes)).toBe('BF');
      } else {
        expect(letters(scene.notes)).toBe('BEADGCF'.slice(0, count));
        expect(d.answerFocus).toEqual([count - 2]);
        expect(m.at(-1), `#${s} second-to-last flat sounds last`).toBe(m[count - 2]);
      }
      // Accidentals are heard in their written order before the answer.
      expect(d.steps.slice(0, count).map((st) => st.focus[0])).toEqual(Array.from({ length: count }, (_, i) => i));
    }
  });

  it('key-sig-count: the accidentals shown are exactly the counted ones', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = runL2('key-sig-count', s);
      const { scene } = notesScene(ex);
      const c = correctOf(ex);
      const count = c.key === 'ex.common.noAccidentals' ? 0 : (c.params?.count as number);
      const sign = c.key === 'ex.common.flats' ? -1 : 1;
      expect(scene.notes.filter((n) => n.acc === sign).length, `#${s}`).toBe(count);
      expect(scene.notes.filter((n) => n.acc !== 0 && n.acc !== sign)).toHaveLength(0);
    }
  });
});
