import { beforeAll, describe, it, expect } from 'vitest';
import { createRng } from '../../../src/content/rng';
import { TEMPLATES, getTemplate } from '../../../src/content/templates';
import type { Exercise, Option, Param, Text } from '../../../src/content/types';
import { OPEN_CHORDS, type FretPos, type Note } from '../../../src/theory';
import en from '../../../src/locales/en.json';
import fr from '../../../src/locales/fr.json';
import { hintMarksFor } from '../../../src/content/help';
import type { Demo } from '../../../src/content/types';
import { checkDemoContract, checkFrench, checkGuitarDemoContract, checkHelpContract, checkTapHints, demoOf, initHelpI18n } from './helpTestUtil';

const SEEDS = 200;
const mod = (n: number, m: number) => ((n % m) + m) % m;
/** Independent tuning table: open-string pitch classes (C=0). */
const OPEN_PC: Record<number, number> = { 6: 4, 5: 9, 4: 2, 3: 7, 2: 11, 1: 4 };
const pcAt = (p: FretPos) => mod((OPEN_PC[p.string] as number) + p.fret, 12);
const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const notePc = (n: Note) => mod((LETTER_PC[n.letter] as number) + n.acc, 12);
const CHORD_PCS: Record<string, number[]> = {
  C: [0, 4, 7], A: [9, 1, 4], G: [7, 11, 2], E: [4, 8, 11], D: [2, 6, 9], Am: [9, 0, 4], Em: [4, 7, 11], Dm: [2, 5, 9],
};
const CHORD_ROOT: Record<string, string> = { C: 'C', A: 'A', G: 'G', E: 'E', D: 'D', Am: 'A', Em: 'E', Dm: 'D' };
const CHORD_Q: Record<string, string> = { C: 'maj', A: 'maj', G: 'maj', E: 'maj', D: 'maj', Am: 'min', Em: 'min', Dm: 'min' };
const PARALLEL: Record<string, string> = { A: 'Am', Am: 'A', E: 'Em', Em: 'E', D: 'Dm', Dm: 'D' };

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
const noteOf = (o: Option): Note => {
  if (!('text' in o)) throw new Error('text option expected');
  return (o.text.params?.note as { note: Note }).note;
};
const chordOf = (t: Text): { root: Note; q: string } => (t.params?.chord as { chord: { root: Note; q: string } }).chord;
const optText = (o: Option): Text => {
  if (!('text' in o)) throw new Error('text option expected');
  return o.text;
};
const correctText = (ex: Exercise): Text => {
  const c = choice(ex);
  return optText(c.options[c.correct] as Option);
};
const chordName = (c: { root: Note; q: string }) => `${c.root.letter}${c.q === 'min' ? 'm' : ''}`;
const voicingName = (v: { frets: (number | null)[] }): string => {
  const hit = Object.entries(OPEN_CHORDS).find(([, o]) => JSON.stringify(o.frets) === JSON.stringify(v.frets));
  if (!hit) throw new Error('unknown voicing');
  return hit[0];
};
function allTexts(ex: Exercise): Text[] {
  const out: Text[] = [ex.prompt.text];
  if (ex.type === 'choice') for (const o of ex.options) if ('text' in o) out.push(o.text);
  return out;
}

const IDS = ['string-name', 'fret-count', 'note-on-string', 'name-marked-note', 'open-chord-name', 'open-chord-ear', 'tab-read', 'diagram-read'];
const SKILLS: Record<string, string> = {
  'string-name': 'G1-1',
  'fret-count': 'G1-2',
  'note-on-string': 'G2-1',
  'name-marked-note': 'G2-2',
  'open-chord-name': 'G3-1',
  'open-chord-ear': 'G3-2',
  'tab-read': 'G4-1',
  'diagram-read': 'G4-2',
};
const ITEM_RE: Record<string, RegExp> = {
  'string-name': /^string-name:[1-6]$/,
  'fret-count': /^fret-count:(?:[1-9]|1[0-2])$/,
  'note-on-string': /^note-on-string:[56]:(?:\d|1[0-2])$/,
  'name-marked-note': /^note-on-string:[56]:(?:\d|1[0-2])$/,
  'open-chord-name': /^open-chord:(?:C|A|G|E|D|Am|Em|Dm)$/,
  'open-chord-ear': /^open-chord-ear:(?:C|A|G|E|D|Am|Em|Dm)$/,
  'tab-read': /^tab-read:[1-6]:(?:\d|1[0-2])$/,
  'diagram-read': /^diagram-read:(?:C|A|G|E|D|Am|Em|Dm):[1-6]$/,
};

describe('guitar level 1 templates: common contract', () => {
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
            expect(json.length).toBeGreaterThanOrEqual(ex.prompt.text.key === 'ex.open-chord-ear.quality' ? 2 : 3);
            expect(ex.correct).toBeGreaterThanOrEqual(0);
            expect(ex.correct).toBeLessThan(json.length);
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

describe('string-name', () => {
  it('names the marked string, or taps the open string by its note', () => {
    const styles = new Set<string>();
    const strings = new Set<number>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('string-name', s);
      const str = Number(ex.itemId.split(':')[1]);
      strings.add(str);
      if (ex.type === 'choice') {
        styles.add('which');
        expect(ex.prompt.media).toEqual({ kind: 'fretboard', marks: [{ pos: { string: str, fret: 0 }, label: 'dot' }], fretRange: [0, 5] });
        expect(correctText(ex).params?.n).toBe(str);
      } else {
        styles.add('tap');
        const t = tap(ex);
        // only strings with a unique open note: 5, 4, 3, 2
        expect([2, 3, 4, 5]).toContain(str);
        expect(notePc((ex.prompt.text.params?.note as { note: Note }).note)).toBe(OPEN_PC[str]);
        expect(t.accept).toEqual([{ string: str, fret: 0 }]);
        expect(t.fretRange[0]).toBe(0);
      }
    }
    expect(styles.size).toBe(2);
    expect(strings.size).toBe(6);
  });
});

describe('fret-count', () => {
  it('names the fret of the marked position', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('fret-count', s);
      const f = Number(ex.itemId.split(':')[1]);
      const m = ex.prompt.media;
      expect(m?.kind).toBe('fretboard');
      if (m?.kind !== 'fretboard') continue;
      expect(m.marks).toHaveLength(1);
      expect(m.marks[0]?.pos.fret).toBe(f);
      expect(m.marks[0]?.label).toBe('dot');
      expect(m.fretRange).toEqual([0, 12]);
      expect(correctText(ex).params?.n).toBe(f);
      const c = choice(ex);
      c.options.forEach((o, i) => {
        const n = optText(o).params?.n as number;
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(12);
        if (i !== c.correct) expect(n).not.toBe(f);
      });
    }
  });
});

describe('note-on-string', () => {
  it('accepts exactly every fret of the string with the asked pitch class', () => {
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = tap(run('note-on-string', s));
      const [, str, fret] = ex.itemId.split(':').map(Number) as [number, number, number];
      expect([5, 6]).toContain(str);
      const note = (ex.prompt.text.params?.note as { note: Note }).note;
      expect(note.acc).toBe(0); // naturals only
      expect(ex.prompt.text.params?.string).toBe(str);
      const pc = notePc(note);
      expect(pcAt({ string: str as 5, fret })).toBe(pc);
      const expected: FretPos[] = [];
      for (let f = 0; f <= 12; f++) if (pcAt({ string: str as 5, fret: f }) === pc) expected.push({ string: str as 5, fret: f });
      expect(ex.accept).toEqual(expected);
      expect(ex.accept.length).toBeGreaterThanOrEqual(1);
      expect(ex.fretRange).toEqual([0, 12]);
      expect(ex.strings).toEqual([str]);
      if (note.letter === 'E' && str === 6) {
        expect(ex.accept.map((p) => p.fret)).toEqual([0, 12]);
        seen.add('E6');
      }
      if (note.letter === 'A' && str === 5) seen.add('A5');
    }
    expect(seen.size).toBe(2);
  });
  it('factory builds instances for the upper strings with their own id and skill', async () => {
    const { noteOnString } = await import('../../../src/content/templates/guitar-l1');
    const t = noteOnString([1, 2, 3, 4], 'G5-1', 'note-on-string-upper');
    for (let s = 0; s < SEEDS; s++) {
      const ex = t.generate(createRng(s));
      expect(ex.skillId).toBe('G5-1');
      expect(ex.itemId).toMatch(/^note-on-string:[1-4]:(?:\d|1[0-2])$/);
      expect(ex.id.startsWith(`note-on-string-upper:${ex.itemId}:`)).toBe(true);
      const e = tap(ex);
      const str = Number(ex.itemId.split(':')[1]);
      const pc = notePc((ex.prompt.text.params?.note as { note: Note }).note);
      expect(e.accept.every((p) => p.string === str && pcAt(p) === pc)).toBe(true);
      expect(e.accept.length).toBe(Array.from({ length: 13 }, (_, f) => pcAt({ string: str as 1, fret: f })).filter((x) => x === pc).length);
    }
  });
});

describe('name-marked-note', () => {
  it('names the marked natural note with neighbouring distractors', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('name-marked-note', s);
      const [, str, fret] = ex.itemId.split(':').map(Number) as [number, number, number];
      const m = ex.prompt.media;
      expect(m).toEqual({ kind: 'fretboard', marks: [{ pos: { string: str, fret }, label: 'dot' }], fretRange: [0, 12] });
      const pc = pcAt({ string: str as 5, fret });
      const c = choice(ex);
      const answer = noteOf(c.options[c.correct] as Option);
      expect(notePc(answer)).toBe(pc);
      expect(answer.acc).toBe(0);
      expect(ex.prompt.text.params).toMatchObject({ string: str, fret });
      const dists = c.options.filter((_, i) => i !== c.correct).map((o) => mod(notePc(noteOf(o)) - pc, 12));
      for (const d of dists) expect([1, 2, 10, 11]).toContain(d);
    }
  });
});

describe('open-chord-name', () => {
  it('shows a voicing and names its chord among four, with the parallel chord when it exists', () => {
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('open-chord-name', s);
      const name = ex.itemId.split(':')[1] as string;
      seen.add(name);
      const m = ex.prompt.media;
      expect(m?.kind).toBe('chord-diagram');
      if (m?.kind !== 'chord-diagram') continue;
      expect(voicingName(m.voicing)).toBe(name);
      const c = choice(ex);
      expect(c.options).toHaveLength(4);
      const ct = chordOf(correctText(ex));
      expect(chordName(ct)).toBe(name);
      expect(ct.root.letter).toBe(CHORD_ROOT[name]);
      expect(ct.q).toBe(CHORD_Q[name]);
      const names = c.options.map((o) => chordName(chordOf(optText(o))));
      if (PARALLEL[name]) expect(names).toContain(PARALLEL[name]);
      // the shown shape really sounds the correct chord: every sounding pitch class belongs to it
      const sounding = m.voicing.frets.flatMap((f, i) => (f === null ? [] : [pcAt({ string: (6 - i) as 1, fret: f })]));
      for (const p of sounding) expect(CHORD_PCS[name]).toContain(p);
    }
    expect(seen.size).toBe(8);
  });
});

describe('open-chord-ear', () => {
  it('plays the voicing notes and asks the chord name or its quality', () => {
    const styles = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('open-chord-ear', s);
      const name = ex.itemId.split(':')[1] as string;
      const m = ex.prompt.media;
      expect(m?.kind).toBe('audio');
      if (m?.kind !== 'audio') continue;
      expect(m.cue.type).toBe('chord');
      if (m.cue.type !== 'chord') continue;
      const pcs = m.cue.notes.map(notePc);
      const sounding = OPEN_CHORDS[name as 'C'].frets.flatMap((f, i) => (f === null ? [] : [pcAt({ string: (6 - i) as 1, fret: f })]));
      expect(pcs).toEqual(sounding);
      const c = choice(ex);
      styles.add(ex.prompt.text.key);
      if (ex.prompt.text.key === 'ex.open-chord-ear.name') {
        expect(c.options).toHaveLength(4);
        expect(chordName(chordOf(correctText(ex)))).toBe(name);
        const names = c.options.map((o) => chordName(chordOf(optText(o))));
        if (PARALLEL[name]) expect(names).toContain(PARALLEL[name]);
      } else {
        expect(ex.prompt.text.key).toBe('ex.open-chord-ear.quality');
        expect(correctText(ex).key).toBe(CHORD_Q[name] === 'min' ? 'ex.common.minor' : 'ex.common.major');
        expect(c.options.map((o) => optText(o).key).sort()).toEqual(['ex.common.major', 'ex.common.minor']);
      }
    }
    expect(styles.size).toBe(2);
  });
});

describe('tab-read', () => {
  it('reads string and fret, or the note, from a one-note tab', () => {
    const styles = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('tab-read', s);
      const [, str, fret] = ex.itemId.split(':').map(Number) as [number, number, number];
      expect(ex.prompt.media).toEqual({ kind: 'tab', positions: [{ string: str, fret }] });
      const c = choice(ex);
      styles.add(ex.prompt.text.key);
      if (ex.prompt.text.key === 'ex.tab-read.where') {
        expect(correctText(ex).params).toEqual({ string: str, fret });
      } else {
        expect(ex.prompt.text.key).toBe('ex.tab-read.note');
        expect([5, 6]).toContain(str);
        const answer = noteOf(c.options[c.correct] as Option);
        expect(notePc(answer)).toBe(pcAt({ string: str as 5, fret }));
        expect(answer.acc).toBe(0);
        c.options.forEach((o, i) => {
          if (i !== c.correct) expect(notePc(noteOf(o))).not.toBe(notePc(answer));
        });
      }
    }
    expect(styles.size).toBe(2);
  });
});

describe('diagram-read', () => {
  it('reads the fret (open or muted) for one string of a chord diagram', () => {
    const answers = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('diagram-read', s);
      const [, name, str] = ex.itemId.split(':') as [string, keyof typeof OPEN_CHORDS, string];
      const m = ex.prompt.media;
      expect(m?.kind).toBe('chord-diagram');
      if (m?.kind !== 'chord-diagram') continue;
      expect(m.voicing).toEqual(OPEN_CHORDS[name]);
      expect(chordName(chordOf(ex.prompt.text))).toBe(name);
      expect(ex.prompt.text.params?.string).toBe(Number(str));
      const fret = OPEN_CHORDS[name].frets[6 - Number(str)];
      const t = correctText(ex);
      if (fret === null) expect(t.key).toBe('ex.common.muted');
      else if (fret === 0) expect(t.key).toBe('ex.common.open');
      else {
        expect(t.key).toBe('ex.common.fret');
        expect(t.params?.n).toBe(fret);
      }
      answers.add(t.key);
    }
    expect(answers.size).toBe(3);
  });
});

describe('cards, titles and units', () => {
  const lessons = ['G1', 'G2', 'G3', 'G4'].flatMap((u) => [1, 2, 3].map((n) => `${u}-${n}`));
  it('exist in en and fr', () => {
    for (const l of lessons) {
      for (const data of [en, fr]) {
        expect(typeof lookup(data, `skill.${l}`), `skill.${l}`).toBe('string');
        expect(typeof lookup(data, `card.${l}`), `card.${l}`).toBe('string');
      }
    }
    for (const u of ['G1', 'G2', 'G3', 'G4']) {
      expect(typeof lookup(en, `unit.${u}`)).toBe('string');
      expect(typeof lookup(fr, `unit.${u}`)).toBe('string');
    }
  });
  it('the French strings use the guitar vocabulary', () => {
    const values: string[] = [];
    const walk = (o: unknown): void => {
      if (typeof o === 'string') values.push(o);
      else if (o && typeof o === 'object') Object.values(o).forEach(walk);
    };
    walk(fr);
    for (let i = 0; i < values.length; i++) values[i] = (values[i] as string).replace(/\{\{[^}]*\}\}/g, '');
    const all = values.join('\n');
    for (const w of ['corde', 'case', 'sillet', 'accord ouvert', 'tablature', "diagramme d'accord", 'majeur', 'mineur']) {
      expect(all.toLowerCase(), w).toContain(w);
    }
    expect(all).not.toMatch(/\bfret\b|\bstring\b/i);
  });
});

describe('card G2-1 lists the real natural notes of strings 6 and 5', () => {
  for (const [name, data] of [['en', en], ['fr', fr]] as const) {
    it(name, () => {
      const text = (data.card as Record<string, string>)['G2-1'] as string;
      expect(text).not.toMatch(/same pattern|même schéma/);
      const tokens = (text.match(/\{\{[A-G]\}\}/g) ?? []).join('');
      const s6 = '{{E}}{{F}}{{G}}{{A}}{{B}}{{C}}{{D}}{{E}}';
      const s5 = '{{A}}{{B}}{{C}}{{D}}{{E}}{{F}}{{G}}{{A}}';
      expect(tokens).toBe(s6 + s5);
      expect(text).toContain('{{B}} (2), {{C}} (3), {{D}} (5), {{E}} (7), {{F}} (8), {{G}} (10)');
    });
  }
});

describe('guitar L1 cards use tokens, not literal note names', () => {
  const ids = ['G1-1', 'G1-2', 'G1-3', 'G2-1', 'G2-2', 'G2-3', 'G3-1', 'G3-2', 'G3-3', 'G4-1', 'G4-2', 'G4-3'];
  const tokenCards = ['G1-1', 'G2-1', 'G2-2', 'G2-3', 'G3-1', 'G3-2'];
  for (const [name, data] of [['en', en], ['fr', fr]] as const) {
    it(`${name}`, () => {
      for (const id of ids) {
        const text = (data.card as Record<string, string>)[id] as string;
        if (tokenCards.includes(id)) expect(text, id).toMatch(/\{\{[A-G][sb]?\}\}/);
        const stripped = text.replace(/\{\{[^}]*\}\}/g, '');
        // no standalone letter names (A-G, with optional accidental) and no solfege names
        expect(stripped, id).not.toMatch(/(?<![\p{L}\d'])[A-G][♯♭#]?(?![\p{L}\d])/u);
        expect(stripped, id).not.toMatch(/(?<![\p{L}\d'])(?:Do|Ré|Mi|Fa|Sol|La|Si)[♯♭#]?(?![\p{L}\d])/u);
        // every token written is a real one
        for (const tok of text.match(/\{\{[^}]*\}\}/g) ?? []) expect(tok).toMatch(/^\{\{[A-G][sb]?\}\}$/);
      }
    });
  }
  it('mention standard tuning with tokens', () => {
    for (const data of [en, fr]) {
      expect((data.card as Record<string, string>)['G1-1']).toContain('{{E}} {{A}} {{D}} {{G}} {{B}} {{E}}');
    }
  });
});

describe('hints and explanations', () => {
  beforeAll(initHelpI18n);
  it('every template has a hint and why line that never leak, plus a comment on a wrong answer (en/letter and fr/solfege, 200 seeds)', () => {
    checkHelpContract(IDS);
  });
  it('tap hints never state an accepted fret nor name a target note the prompt does not show', () => {
    checkTapHints(['string-name', 'note-on-string']);
  });
  it('renders in French with solfège names and no raw placeholders', () => {
    checkFrench(IDS, ['Do', 'Ré', 'Mi', 'La', 'Sol']);
  });
});

describe('explanation correctness (independent tables)', () => {
  const why = (ex: Exercise): Text => (getTemplate(ex.templateId).explain?.(ex) as Text[])[0] as Text;
  const LANDMARK: Record<string, number> = { whyOpen: 0, whyFive: 5, whyTwelve: 12 };
  const nearest = (f: number) => [0, 5, 12].reduce((a, b) => (Math.abs(b - f) < Math.abs(a - f) ? b : a));

  it('fret paths start on the nearest landmark (open, 5, 12), move one half step per fret, and end on the answer', () => {
    for (const id of ['note-on-string', 'note-on-string-upper', 'name-marked-note', 'tab-read']) {
      let seen = 0;
      for (let s = 0; s < SEEDS; s++) {
        const ex = run(id, s);
        if (id === 'tab-read' && ex.prompt.text.key !== 'ex.tab-read.note') continue;
        seen++;
        const t = why(ex);
        const suffix = t.key.split('.').pop() as string;
        let positions: FretPos[];
        let answerPc: number;
        if (ex.type === 'fret-tap') {
          positions = ex.accept;
          answerPc = notePc((ex.prompt.text.params?.note as { note: Note }).note);
        } else {
          positions = id === 'tab-read' ? (ex.prompt.media as { positions: FretPos[] }).positions : [(ex.prompt.media as { marks: { pos: FretPos }[] }).marks[0]!.pos];
          answerPc = notePc((correctText(ex).params?.note as { note: Note }).note);
        }
        for (const p of positions) expect(pcAt(p), `${id}#${s}`).toBe(answerPc);
        const note = t.params?.note as { note: Note } | undefined;
        if (suffix === 'whyAtOpen' || suffix === 'whyAtFive') {
          expect(positions.some((p) => (suffix === 'whyAtOpen' ? p.fret === 0 || p.fret === 12 : p.fret === 5)), `${id}#${s}`).toBe(true);
          expect(notePc((note as { note: Note }).note)).toBe(answerPc);
          continue;
        }
        const L = LANDMARK[suffix] as number;
        const path = (t.params?.path as { notes: Note[] }).notes;
        const target = positions.find((p) => Math.abs(p.fret - L) === path.length - 1 && nearest(p.fret) === L);
        expect(target, `${id}#${s} ${suffix} path ${path.length}`).toBeDefined();
        expect(notePc(path[0] as Note), `${id}#${s} start`).toBe(pcAt({ string: (target as FretPos).string, fret: L }));
        expect(notePc(path[path.length - 1] as Note), `${id}#${s} end`).toBe(answerPc);
        for (let i = 1; i < path.length; i++) expect(Math.abs(mod(notePc(path[i] as Note) - notePc(path[i - 1] as Note) + 6, 12) - 6)).toBe(1);
        expect(t.params?.fret).toBe((target as FretPos).fret);
        expect(t.params?.string).toBe((target as FretPos).string);
      }
      expect(seen, id).toBeGreaterThan(0);
    }
  });

  it('chord explanations list exactly the chord tones of the diagram', () => {
    for (const id of ['open-chord-name', 'open-chord-ear']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = run(id, s);
        const t = why(ex);
        const list = (t.params?.list as { list: Note[] }).list.map(notePc);
        const name = ex.itemId.replace(/^open-chord(-ear)?:/, '');
        expect([...list].sort((a, b) => a - b), `${id}#${s} ${name}`).toEqual([...(CHORD_PCS[name] as number[])].sort((a, b) => a - b));
        expect(list[0], 'root first').toBe(notePc({ letter: CHORD_ROOT[name] as Note['letter'], acc: 0 }));
        if (ex.prompt.text.key === 'ex.open-chord-ear.quality') expect(t.key.endsWith(CHORD_Q[name] === 'min' ? 'whyMinor' : 'whyMajor')).toBe(true);
      }
    }
  });

  it('diagram-read explanation matches the voicing fret on the asked string', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('diagram-read', s);
      const [, name, str] = ex.itemId.split(':') as [string, string, string];
      const fret = (OPEN_CHORDS[name as keyof typeof OPEN_CHORDS].frets[6 - Number(str)] ?? null) as number | null;
      const t = why(ex);
      expect(t.key.split('.').pop(), `#${s}`).toBe(fret === null ? 'whyMuted' : fret === 0 ? 'whyOpen' : 'whyFret');
      if (fret) expect(t.params?.n).toBe(fret);
      expect(t.params?.string).toBe(Number(str));
    }
  });

  it('string-name explanation names the right string and its open note', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('string-name', s);
      const t = why(ex);
      const n = ex.type === 'choice' ? (ex.prompt.media as { marks: { pos: FretPos }[] }).marks[0]!.pos.string : (ex.type === 'fret-tap' ? ex.accept[0]!.string : 0);
      expect(t.params?.n, `#${s}`).toBe(n);
      expect(notePc((t.params?.note as { note: Note }).note)).toBe(OPEN_PC[n] as number);
    }
  });
});

describe('show me demos', () => {
  beforeAll(initHelpI18n);
  const board = (d: Demo) => {
    if (d.scene.kind !== 'fretboard') throw new Error('fretboard scene expected');
    return d.scene;
  };
  const lastPoint = (d: Demo) => board(d).points[d.steps.at(-1)?.focus.at(-1) as number] as { pos: FretPos; note: Note };
  const key = (p: FretPos) => `${p.string}:${p.fret}`;

  it('contract: valid steps, answer last, real pitches, tap targets accepted, hint marks never an answer (200 seeds)', () => {
    checkDemoContract(IDS);
    checkGuitarDemoContract(IDS);
  });

  it('string-name: counts strings from 1 up to the marked one, or walks the tuning from string 6 to the asked open string', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('string-name', s);
      const d = demoOf(ex);
      const pts = board(d).points.map((p) => p.pos);
      if (ex.type === 'choice') {
        const n = (correctText(ex).params?.n as number);
        expect(pts.map(key)).toEqual(Array.from({ length: n }, (_, i) => `${i + 1}:0`));
        expect(d.tapTarget).toEqual([{ string: n, fret: 0 }]);
      } else {
        const t = tap(ex).accept[0] as FretPos;
        expect(pts.map(key)).toEqual(Array.from({ length: 7 - t.string }, (_, i) => `${6 - i}:0`));
        expect(hintMarksFor(ex).map(key)).toEqual(['6:0', '1:0']);
      }
    }
  });

  it('fret-count: counts every fret from the nut up to the marked dot', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('fret-count', s);
      const mark = (ex.prompt.media as { marks: { pos: FretPos }[] }).marks[0]!.pos;
      const d = demoOf(ex);
      expect(board(d).points.map((p) => key(p.pos))).toEqual(Array.from({ length: mark.fret }, (_, i) => `${mark.string}:${i + 1}`));
      expect(key(lastPoint(d).pos)).toBe(key(mark));
    }
  });

  it('note paths: the points walk fret by fret from the landmark of the explanation to the answer', () => {
    for (const id of ['note-on-string', 'name-marked-note', 'tab-read']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = run(id, s);
        if (id === 'tab-read' && ex.prompt.text.key !== 'ex.tab-read.note') continue;
        const why = (getTemplate(id).explain?.(ex) as Text[])[0] as Text;
        const pts = board(demoOf(ex)).points;
        const path = (why.params?.path as { notes: Note[] } | undefined)?.notes;
        if (path) expect(pts.map((p) => notePc(p.note)), `${id}#${s}`).toEqual(path.map(notePc));
        const frets = pts.map((p) => p.pos.fret);
        for (let i = 1; i < frets.length; i++) expect([1, 5, 12].includes(Math.abs((frets[i] as number) - (frets[i - 1] as number))), `${id}#${s} ${frets}`).toBe(true);
        expect(new Set(pts.map((p) => p.pos.string)).size).toBe(1);
        expect(pts[0]?.pos.fret === 0 || pts[0]?.pos.fret === 5 || pts[0]?.pos.fret === 12, `${id}#${s} landmark start`).toBe(true);
      }
    }
  });

  it('note-on-string: hint marks are the three landmarks (open, 5, 12) of the asked string, or none when one is the answer', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = tap(run('note-on-string', s));
      const atLandmark = ex.accept.some((p) => [0, 5, 12].includes(p.fret));
      const want = atLandmark ? [] : [0, 5, 12].map((fret) => `${ex.strings?.[0]}:${fret}`);
      expect(hintMarksFor(ex).map(key), `#${s}`).toEqual(want);
    }
  });

  it('tab-read where: counts the lines down to the string, then lands on the fret', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('tab-read', s);
      if (ex.prompt.text.key !== 'ex.tab-read.where') continue;
      const pos = (ex.prompt.media as { positions: FretPos[] }).positions[0]!;
      expect(key(lastPoint(demoOf(ex)).pos)).toBe(key(pos));
    }
  });

  it('diagram-read: strums the voicing string by string and ends on the asked string (all of it when muted)', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = choice(run('diagram-read', s));
      const string = ex.prompt.text.params?.string as number;
      const v = (ex.prompt.media as { voicing: { frets: (number | null)[] } }).voicing;
      const d = demoOf(ex);
      const pts = board(d).points;
      expect(pts.map((p) => key(p.pos)).sort()).toEqual(v.frets.flatMap((f, i) => (f === null ? [] : [`${6 - i}:${f}`])).sort());
      const fret = v.frets[6 - string];
      if (fret === null || fret === undefined) expect(d.answerFocus).toHaveLength(pts.length);
      else expect(key(lastPoint(d).pos)).toBe(`${string}:${fret}`);
    }
  });

  it('chord scenes: the shown voicing, its tones from the root, and your chord when you picked another', () => {
    for (const id of ['open-chord-name', 'open-chord-ear']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = choice(run(id, s));
        const name = ex.itemId.split(':')[1] as keyof typeof OPEN_CHORDS;
        const d = demoOf(ex);
        if (d.scene.kind !== 'chord') throw new Error('chord scene expected');
        expect(d.scene.correct.voicing).toEqual(OPEN_CHORDS[name]);
        expect(d.scene.correct.tones.map(notePc)).toEqual(CHORD_PCS[name]);
        ex.options.forEach((o, k) => {
          if (k === ex.correct || !('text' in o) || !o.text.params?.chord) return;
          const dw = demoOf(ex, { type: 'choice', index: k });
          if (dw.scene.kind !== 'chord') throw new Error('chord scene expected');
          expect(dw.scene.yours?.voicing).toEqual(OPEN_CHORDS[chordName(chordOf(o.text)) as keyof typeof OPEN_CHORDS]);
        });
      }
    }
  });
});

describe('string-name tap hint explains its glow', () => {
  beforeAll(initHelpI18n);
  it('mentions the two E strings (6 and 1) that glow, as a note param', () => {
    for (let s = 0; s < 40; s++) {
      const ex = run('string-name', s);
      if (ex.type !== 'fret-tap') continue;
      const h = getTemplate('string-name').hint(ex);
      expect(h.params?.e).toEqual({ note: { letter: 'E', acc: 0 } });
      expect(hintMarksFor(ex).map((p) => `${p.string}:${p.fret}`)).toEqual(['6:0', '1:0']);
    }
  });
});
