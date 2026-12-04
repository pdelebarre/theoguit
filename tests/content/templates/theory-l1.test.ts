import { beforeAll, describe, it, expect } from 'vitest';
import { createRng } from '../../../src/content/rng';
import { TEMPLATES, getTemplate } from '../../../src/content/templates';
import type { Exercise, Media, Option, Param, Text } from '../../../src/content/types';
import { BEATS, midi, noteToString, parseNote, pitchClass, type Note, type NoteValue } from '../../../src/theory';
import en from '../../../src/locales/en.json';
import fr from '../../../src/locales/fr.json';
import { checkDemoContract, checkFrench, checkHelpContract, demoOf, initHelpI18n, stepMidis } from './helpTestUtil';

const SEEDS = 200;
const NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const PC_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PC_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const mod = (n: number, m: number) => ((n % m) + m) % m;

/** Independent spelling of a pitch class (no theory-engine helpers). */
const spell = (pc: number, prefer: 'sharp' | 'flat') => (prefer === 'sharp' ? PC_NAMES_SHARP : PC_NAMES_FLAT)[mod(pc, 12)] as string;
const pcOf = (s: string) => pitchClass(parseNote(s));

const lookup = (data: unknown, key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], data);
const hasKey = (data: unknown, key: string) => ['', '_one', '_other'].some((s) => typeof lookup(data, key + s) === 'string');

function run(id: string, seed: number): Exercise {
  return getTemplate(id).generate(createRng(seed));
}
function choice(ex: Exercise) {
  if (ex.type !== 'choice') throw new Error('expected choice');
  return ex;
}
function noteOf(o: Option): Note {
  if (!('text' in o)) throw new Error('expected text option');
  const p = o.text.params?.note as { note: Note } | undefined;
  if (!p) throw new Error('no note param');
  return p.note;
}
function correctNote(ex: Exercise): Note {
  const c = choice(ex);
  return noteOf(c.options[c.correct] as Option);
}
const promptNote = (ex: Exercise, name = 'note'): Note => (ex.prompt.text.params?.[name] as { note: Note }).note;
const textKeyOf = (o: Option): string => ('text' in o ? o.text.key : '');

function allTexts(ex: Exercise): Text[] {
  const out: Text[] = [ex.prompt.text];
  if (ex.type === 'choice') for (const o of ex.options) if ('text' in o) out.push(o.text);
  return out;
}

const IDS = ['alphabet-next', 'sharp-flat', 'enharmonic', 'step-identify', 'step-apply', 'rhythm-beats', 'rhythm-bar'];
const SKILLS: Record<string, string> = {
  'alphabet-next': 'T1-1',
  'sharp-flat': 'T1-2',
  enharmonic: 'T1-3',
  'step-identify': 'T2-1',
  'step-apply': 'T2-2',
  'rhythm-beats': 'T3-1',
  'rhythm-bar': 'T3-2',
};

describe('theory level 1 templates: common contract', () => {
  for (const id of IDS) {
    describe(id, () => {
      it('is registered with the right skillId and ids', () => {
        expect(TEMPLATES[id]).toBeDefined();
        for (let s = 0; s < SEEDS; s++) {
          const ex = run(id, s);
          expect(ex.skillId).toBe(SKILLS[id]);
          expect(ex.type).toBe('choice');
          expect(ex.id.startsWith(`${id}:${ex.itemId}:`)).toBe(true);
        }
      });
      it('has unique options, a valid correct index and existing text keys', () => {
        for (let s = 0; s < SEEDS; s++) {
          const ex = choice(run(id, s));
          const json = ex.options.map((o) => JSON.stringify(o));
          expect(new Set(json).size).toBe(json.length);
          expect(json.length).toBeGreaterThanOrEqual(ex.prompt.text.key === 'ex.rhythm-bar.complete' ? 2 : 3);
          expect(ex.correct).toBeGreaterThanOrEqual(0);
          expect(ex.correct).toBeLessThan(ex.options.length);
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

describe('alphabet-next', () => {
  it('answers by counting letters, wrapping G to A', () => {
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('alphabet-next', s);
      const m = /^alphabet-next:([A-G]):([1-4])$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const [, L, n] = m as RegExpExecArray;
      expect(noteToString(promptNote(ex))).toBe(L);
      const expected = NAMES[(NAMES.indexOf(L as string) + Number(n)) % 7];
      expect(noteToString(correctNote(ex))).toBe(expected);
      for (const o of choice(ex).options) expect(noteOf(o).acc).toBe(0);
      if (L === 'G') seen.add('wrap');
    }
    expect(seen.has('wrap')).toBe(true);
  });
});

describe('sharp-flat', () => {
  it('answers a half step above/below with sensible spelling', () => {
    const ups = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('sharp-flat', s);
      const m = /^sharp-flat:([A-G](?:#|b)?):(up|down)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const [, x, dir] = m as RegExpExecArray;
      const target = mod(pcOf(x as string) + (dir === 'up' ? 1 : -1), 12);
      const xAcc = (x as string).length > 1 ? ((x as string)[1] === '#' ? 'sharp' : 'flat') : null;
      const prefer = xAcc ?? (dir === 'up' ? 'sharp' : 'flat');
      expect(noteToString(correctNote(ex))).toBe(spell(target, prefer));
      expect(pcOf(noteToString(correctNote(ex)))).toBe(target);
      expect(noteToString(promptNote(ex))).toBe(x);
      // distractors never share the correct pitch class
      const c = choice(ex);
      c.options.forEach((o, i) => {
        if (i !== c.correct) expect(pitchClass(noteOf(o))).not.toBe(target);
      });
      ups.add(`${dir}`);
      if (x === 'E' && dir === 'up') expect(noteToString(correctNote(ex))).toBe('F');
      if (x === 'C' && dir === 'down') expect(noteToString(correctNote(ex))).toBe('B');
    }
    expect(ups.size).toBe(2);
  });
});

describe('enharmonic', () => {
  it('gives the other name of a single-accidental note, no E#/Fb/B#/Cb', () => {
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('enharmonic', s);
      const m = /^enharmonic:([A-G])(#|b)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const x = (m as RegExpExecArray)[0].slice('enharmonic:'.length);
      seen.add(x);
      expect(['E#', 'Fb', 'B#', 'Cb']).not.toContain(x);
      const pc = pcOf(x);
      const other = x.endsWith('#') ? spell(pc, 'flat') : spell(pc, 'sharp');
      expect(noteToString(correctNote(ex))).toBe(other);
      expect(other.length).toBe(2);
      const c = choice(ex);
      c.options.forEach((o, i) => {
        const n = noteOf(o);
        expect(n.octave).toBeUndefined();
        if (i !== c.correct) expect(pitchClass(n)).not.toBe(pc); // never an enharmonic (incl. the prompt note)
      });
    }
    expect(seen.size).toBe(10);
  });
});

describe('step-identify', () => {
  it('classifies the distance as half, whole or neither', () => {
    const answers = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('step-identify', s);
      const m = /^step-identify:([A-G][#b]?):([A-G][#b]?)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const [, a, b] = m as RegExpExecArray;
      expect(noteToString(promptNote(ex, 'a'))).toBe(a);
      expect(noteToString(promptNote(ex, 'b'))).toBe(b);
      const d = mod(pcOf(b as string) - pcOf(a as string), 12);
      const expected = d === 1 ? 'ex.common.halfStep' : d === 2 ? 'ex.common.wholeStep' : 'ex.common.neither';
      const c = choice(ex);
      expect(textKeyOf(c.options[c.correct] as Option)).toBe(expected);
      answers.add(expected);
      expect(c.options.map(textKeyOf).sort()).toEqual(['ex.common.halfStep', 'ex.common.neither', 'ex.common.wholeStep']);
    }
    expect(answers.size).toBe(3);
  });
});

describe('step-apply', () => {
  it('moves a half or whole step up or down', () => {
    const combos = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('step-apply', s);
      const m = /^step-apply:([A-G][#b]?):(W|H):(up|down)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const [, x, size, dir] = m as RegExpExecArray;
      combos.add(`${size}${dir}`);
      const delta = (size === 'W' ? 2 : 1) * (dir === 'up' ? 1 : -1);
      const target = mod(pcOf(x as string) + delta, 12);
      const prefer = (x as string).endsWith('#') ? 'sharp' : (x as string).endsWith('b') ? 'flat' : dir === 'up' ? 'sharp' : 'flat';
      expect(noteToString(correctNote(ex))).toBe(spell(target, prefer));
      const c = choice(ex);
      c.options.forEach((o, i) => {
        if (i !== c.correct) expect(pitchClass(noteOf(o))).not.toBe(target);
      });
      if (x === 'B' && size === 'H' && dir === 'up') expect(noteToString(correctNote(ex))).toBe('C');
      if (x === 'D' && size === 'W' && dir === 'up') expect(noteToString(correctNote(ex))).toBe('E');
    }
    expect(combos.size).toBe(4);
  });
});

function mediaValues(m: Media | undefined): NoteValue[] {
  if (!m || m.kind !== 'rhythm') throw new Error('expected rhythm media');
  return m.values;
}

describe('rhythm-beats', () => {
  it('asks the beats of each value', () => {
    const seen = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('rhythm-beats', s);
      const m = /^rhythm-beats:(whole|half|quarter|eighth)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const v = (m as RegExpExecArray)[1] as NoteValue;
      seen.add(v);
      expect(mediaValues(ex.prompt.media)).toEqual([v]);
      const c = choice(ex);
      const o = c.options[c.correct] as { text: Text };
      const beats = o.text.key === 'ex.common.halfBeat' ? 0.5 : (o.text.params?.count as number);
      expect(beats).toBe(BEATS[v]);
    }
    expect(seen.size).toBe(4);
  });
});

describe('rhythm-bar', () => {
  it('judges completeness or counts beats of a bar', () => {
    const styles = new Set<string>();
    const completeAnswers = new Set<string>();
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('rhythm-bar', s);
      const m = /^rhythm-bar:((?:whole|half|quarter|eighth)(?:-(?:whole|half|quarter|eighth))*)$/.exec(ex.itemId);
      expect(m).not.toBeNull();
      const values = (m as RegExpExecArray)[1]?.split('-') as NoteValue[];
      expect(mediaValues(ex.prompt.media)).toEqual(values);
      expect(values.length).toBeLessThanOrEqual(8);
      const total = values.reduce((a, v) => a + BEATS[v], 0);
      const c = choice(ex);
      const o = c.options[c.correct] as { text: Text };
      styles.add(ex.prompt.text.key);
      if (ex.prompt.text.key === 'ex.rhythm-bar.complete') {
        expect(o.text.key).toBe(total === 4 ? 'ex.common.yes' : 'ex.common.no');
        completeAnswers.add(o.text.key);
        expect(c.options.length).toBe(2);
      } else {
        expect(ex.prompt.text.key).toBe('ex.rhythm-bar.count');
        expect(Number.isInteger(total)).toBe(true);
        expect(o.text.params?.count).toBe(total);
      }
    }
    expect(styles.size).toBe(2);
    expect(completeAnswers.size).toBe(2);
  });
});

describe('cards and titles', () => {
  const lessons = ['T1', 'T2', 'T3'].flatMap((u) => [1, 2, 3].map((n) => `${u}-${n}`));
  it('exist in en and fr', () => {
    for (const l of lessons) {
      for (const data of [en, fr]) {
        expect(typeof lookup(data, `skill.${l}`)).toBe('string');
        expect(typeof lookup(data, `card.${l}`)).toBe('string');
      }
    }
    for (const u of ['T1', 'T2', 'T3']) {
      expect(typeof lookup(en, `unit.${u}`)).toBe('string');
      expect(typeof lookup(fr, `unit.${u}`)).toBe('string');
    }
  });
});

describe('hints and explanations', () => {
  const HELP_IDS = ['alphabet-next', 'sharp-flat', 'enharmonic', 'step-identify', 'step-apply', 'rhythm-beats', 'rhythm-bar'];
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
  const FRAC: Record<string, number> = { '½': 0.5 };
  const parseSum = (s: string): number => s.split(' + ').reduce((a, p) => a + (FRAC[p] ?? Number(p)), 0);

  it('rhythm-bar: the written sum matches the bar and the stated total', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('rhythm-bar', s);
      const values = (ex.prompt.media as { values: NoteValue[] }).values;
      const expected = values.reduce((a, v) => a + (BEATS[v] as number), 0);
      const t = why(ex);
      expect(parseSum(t.params?.sum as string), `#${s}`).toBe(expected);
      if (t.params?.count !== undefined) expect(t.params.count).toBe(expected);
    }
  });

  it('chromatic paths (sharp-flat, step-apply, step-identify) have one semitone per step and end on the answer', () => {
    for (const id of ['sharp-flat', 'step-apply', 'step-identify']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = run(id, s);
        const path = (why(ex).params?.path as { notes: Note[] }).notes;
        for (let i = 1; i < path.length; i++) expect(Math.abs(mod(pitchClass(path[i] as Note) - pitchClass(path[i - 1] as Note) + 6, 12) - 6), `${id}#${s}`).toBe(1);
        const last = path[path.length - 1] as Note;
        if (id !== 'step-identify') expect(noteToString(last), `${id}#${s}`).toBe(noteToString(correctNote(ex)));
        else expect(noteToString(last)).toBe(noteToString(promptNote(ex, 'b')));
      }
    }
  });
});

describe('show me demos', () => {
  beforeAll(initHelpI18n);
  const notesScene = (ex: Exercise) => {
    const d = demoOf(ex);
    if (d.scene.kind !== 'notes') throw new Error('notes scene expected');
    return { d, scene: d.scene };
  };
  const diffs = (xs: number[]): number[] => xs.slice(1).map((x, i) => x - (xs[i] as number));
  const lastCaption = (ex: Exercise) => demoOf(ex).steps.at(-1)?.caption;

  it('contract: valid steps, answer last, captions in en+fr, yours marks the pick (200 seeds)', () => {
    checkDemoContract(IDS);
  });

  it('alphabet-next: a circle of the 7 letters from the start, counting up to the answer, always rising in pitch', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('alphabet-next', s);
      const { d, scene } = notesScene(ex);
      const [, letter, n] = ex.itemId.split(':');
      expect(scene.layout).toBe('circle');
      expect(scene.notes.map((x) => x.letter).join('')).toBe([...'CDEFGABCDEFGAB'].join('').slice(NAMES.indexOf(letter as string), NAMES.indexOf(letter as string) + 7));
      expect(d.steps).toHaveLength(Number(n) + 1);
      expect(d.answerFocus).toEqual([Number(n)]);
      expect(diffs(stepMidis(d)).every((x) => x > 0), `#${s}`).toBe(true);
      for (let k = 0; k < choice(ex).options.length; k++) if (k !== choice(ex).correct) expect(demoOf(ex, { type: 'choice', index: k }).yours).toHaveLength(1);
    }
  });

  it('sharp-flat and step-apply: one half step per step in the asked direction, ending on the answer', () => {
    for (const id of ['sharp-flat', 'step-apply']) {
      for (let s = 0; s < SEEDS; s++) {
        const ex = run(id, s);
        const { d, scene } = notesScene(ex);
        const down = /down$/i.test(ex.prompt.text.key);
        const semis = /whole/i.test(ex.prompt.text.key) ? 2 : 1;
        expect(scene.notes).toHaveLength(semis + 1);
        expect(diffs(stepMidis(d)), `${id}#${s}`).toEqual(Array(semis).fill(down ? -1 : 1));
        expect(pcOf(noteToString(scene.notes[semis] as Note))).toBe(mod(pitchClass(promptNote(ex)) + (down ? -semis : semis), 12));
        expect(d.tapTarget).toEqual([semis]);
      }
    }
  });

  it('enharmonic: the answer chip sounds exactly like the prompt note', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('enharmonic', s);
      const { d, scene } = notesScene(ex);
      const x = scene.notes.findIndex((n) => noteToString(n) === noteToString(promptNote(ex)));
      const sounds = new Map(d.steps.map((st) => [st.focus.at(-1), st.sound?.type === 'note' ? midi(st.sound.note) : NaN]));
      expect(x).toBeGreaterThanOrEqual(0);
      expect(sounds.get(d.answerFocus[0])).toBe(sounds.get(x));
      expect(pcOf(noteToString(scene.notes[d.answerFocus[0] as number] as Note))).toBe(pitchClass(promptNote(ex)));
    }
  });

  it('step-identify: walks every half step from a to b and names the right kind last', () => {
    for (let s = 0; s < SEEDS; s++) {
      const ex = run('step-identify', s);
      const { d, scene } = notesScene(ex);
      const semis = mod(pitchClass(promptNote(ex, 'b')) - pitchClass(promptNote(ex, 'a')), 12);
      expect(scene.notes).toHaveLength(semis + 1);
      expect(noteToString(scene.notes.at(-1) as Note)).toBe(noteToString(promptNote(ex, 'b')));
      expect(diffs(stepMidis(d))).toEqual(Array(semis).fill(1));
      const kind = textKeyOf(choice(ex).options[choice(ex).correct] as Option);
      expect(lastCaption(ex)?.key).toBe(`demo.stepKind.${kind === 'ex.common.halfStep' ? 'half' : kind === 'ex.common.wholeStep' ? 'whole' : 'neither'}`);
    }
  });

  it('rhythm: the bar shown adds up to the explained total', () => {
    for (let s = 0; s < SEEDS; s++) {
      const beats = run('rhythm-beats', s);
      const db = demoOf(beats);
      const v = beats.itemId.split(':')[1] as NoteValue;
      if (db.scene.kind !== 'rhythm') throw new Error('rhythm scene expected');
      expect(db.scene.values.every((x) => x === v)).toBe(true);
      expect(db.scene.values.reduce((a, x) => a + BEATS[x], 0)).toBe(4);
      expect(db.scene.beatsPerBar).toBe(4);

      const bar = run('rhythm-bar', s);
      const d = demoOf(bar);
      if (d.scene.kind !== 'rhythm') throw new Error('rhythm scene expected');
      const values = (bar.prompt.media as { values: NoteValue[] }).values;
      expect(d.scene.values).toEqual(values);
      const sum = values.reduce((a, x) => a + BEATS[x], 0);
      expect(lastCaption(bar)?.params?.count, `#${s}`).toBe(sum);
      expect(lastCaption(bar)?.key, `#${s}`).toBe(bar.prompt.text.key !== 'ex.rhythm-bar.complete' ? 'demo.barSum' : sum === 4 ? 'demo.fullBar' : 'demo.notFullBar');
      expect(d.steps).toHaveLength(values.length);
    }
  });
});
