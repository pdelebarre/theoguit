import { beforeAll, describe, it, expect } from 'vitest';
import { createRng } from '../../../src/content/rng';
import { getTemplate } from '../../../src/content/templates';
import { checkAnswer } from '../../../src/content/check';
import type { Exercise } from '../../../src/content/types';
import { chordNotes, noteAt, pitchClass } from '../../../src/theory';
import { correctAnswerFor } from '../../../src/ui/e2eHook';
import { validateContent } from '../../../src/content/validate';
import { UNITS } from '../../../src/content/curriculum';
import { TEMPLATES } from '../../../src/content/templates';
import en from '../../../src/locales/en.json';
import fr from '../../../src/locales/fr.json';
import { explainFor, hintFor } from '../../../src/content/help';
import type { Note } from '../../../src/theory';
import { EN, FR, checkDemoContract, checkFrench, checkGuitarDemoContract, checkHelpContract, demoOf, initHelpI18n, mentions, render, withoutRules } from './helpTestUtil';
import { demoFor, hintMarksFor } from '../../../src/content/help';

const SEEDS = 200;
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
const gen = (id: string, seed: number): Extract<Exercise, { type: 'play' }> => {
  const ex = getTemplate(id).generate(createRng(seed));
  if (ex.type !== 'play') throw new Error('not play');
  return ex;
};
const lookup = (d: unknown, k: string) => k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown> | undefined)?.[p], d);

describe('play templates', () => {
  it.each(['play-note-low', 'play-note-upper'])('%s target matches fallback answer', (id) => {
    for (let s = 1; s <= SEEDS; s++) {
      const ex = gen(id, s);
      expect(ex.fallback.type).toBe('fret-tap');
      if (ex.fallback.type !== 'fret-tap') continue;
      const pcs = new Set(ex.fallback.accept.map((p) => pitchClass(noteAt(p))));
      expect(pcs.size).toBe(1);
      expect(ex.target).toEqual({ kind: 'note', pc: [...pcs][0] });
      expect(ex.itemId).toBe(`play-note:${(ex.target as { pc: number }).pc}`);
      expect(ex.prompt.text.key).toBe('ex.play-note.prompt');
    }
  });
  it('play-chord target = chord notes of the chord shown', () => {
    for (let s = 1; s <= SEEDS; s++) {
      const ex = gen('play-chord', s);
      expect(ex.fallback.type).toBe('choice');
      const chord = (ex.prompt.text.params as unknown as { chord: { chord: { root: never; q: never } } }).chord.chord;
      expect(ex.target).toEqual({ kind: 'chord', pcs: chordNotes(chord.root, chord.q).map(pitchClass) });
      expect(ex.itemId).toMatch(/^play-chord:[A-G]m?$/);
      expect(ex.prompt.media?.kind).toBe('chord-diagram');
    }
  });
  it('play-power target = root + fifth', () => {
    for (let s = 1; s <= SEEDS; s++) {
      const ex = gen('play-power', s);
      expect(ex.fallback.type).toBe('choice');
      const chord = (ex.prompt.text.params as unknown as { chord: { chord: { root: never } } }).chord.chord;
      const root = pitchClass(chord.root);
      expect(ex.target.kind).toBe('power');
      expect(sorted([...(ex.target as { pcs: number[] }).pcs])).toEqual(sorted([root, (root + 7) % 12]));
      expect(ex.itemId).toMatch(/^play-power:[A-G]#?$/);
    }
  });
  it('fallback is never play; check delegates; e2e hook answers the fallback', () => {
    for (const id of ['play-note-low', 'play-note-upper', 'play-chord', 'play-power']) {
      for (let s = 1; s <= 20; s++) {
        const ex = gen(id, s);
        expect(ex.fallback.type).not.toBe('play');
        expect(checkAnswer(ex, correctAnswerFor(ex)).correct).toBe(true);
        expect(checkAnswer(ex, { type: 'play', result: 'correct' }).correct).toBe(true);
        expect(checkAnswer(ex, { type: 'play', result: 'override' }).correct).toBe(true);
      }
    }
    const ex = gen('play-chord', 1);
    const wrong = ex.fallback.type === 'choice' ? (ex.fallback.correct + 1) % ex.fallback.options.length : 0;
    expect(checkAnswer(ex, { type: 'choice', index: wrong }).correct).toBe(false);
  });
  it('strings exist in en and fr, and the curriculum validates', () => {
    for (const k of ['ex.play-note.prompt', 'ex.play-chord.prompt', 'ex.play-power.prompt']) {
      expect(typeof lookup(en, k)).toBe('string');
      expect(typeof lookup(fr, k)).toBe('string');
    }
    expect(validateContent(UNITS, TEMPLATES, { en, fr })).toEqual([]);
  });
  it('validateContent checks micTemplates', () => {
    const bad = [{ id: 'X', track: 'guitar' as const, level: 1 as const, titleKey: 'unit.G2', lessons: [
      { id: 'G2-1', unitId: 'X', cardKey: 'card.G2-1', templates: [{ templateId: 'note-on-string', count: 10 }], micTemplates: [{ templateId: 'nope', share: 0.3 }, { templateId: 'play-chord', share: 0 }] },
    ] }];
    const errs = validateContent(bad, TEMPLATES, { en, fr }).join('\n');
    expect(errs).toMatch(/unknown template nope/);
    expect(errs).toMatch(/share 0/);
  });
});

describe('play hints and explanations', () => {
  const IDS = ['play-note-low', 'play-note-upper', 'play-chord', 'play-power'];
  beforeAll(initHelpI18n);
  it('have their own hint and explanation that never leak (en/letter and fr/solfege, 200 seeds)', () => {
    checkHelpContract(IDS);
    for (const id of IDS) expect(getTemplate(id).hint, id).toBeTypeOf('function');
  });
  it('hints name no target note that the prompt does not already show', () => {
    for (const id of IDS) {
      for (let s = 1; s <= SEEDS; s++) {
        const ex = gen(id, s);
        const hint = getTemplate(id).hint?.(ex);
        expect(hint, id).toBeDefined();
        const shown = new Set<number>();
        for (const p of Object.values(ex.prompt.text.params ?? {})) {
          if (typeof p !== 'object') continue;
          if ('note' in p) shown.add(pitchClass(p.note));
          if ('chord' in p) shown.add(pitchClass(p.chord.root));
        }
        const pcs = ex.target.kind === 'note' ? [ex.target.pc] : ex.target.pcs;
        for (const ctx of [EN, FR]) {
          const h = render(withoutRules(hint as never), ctx);
          for (const pc of pcs) {
            if (shown.has(pc)) continue;
            for (const spell of [{ letter: 'C', acc: 0 }, { letter: 'D', acc: 0 }, { letter: 'E', acc: 0 }, { letter: 'F', acc: 0 }, { letter: 'G', acc: 0 }, { letter: 'A', acc: 0 }, { letter: 'B', acc: 0 }, { letter: 'C', acc: 1 }, { letter: 'E', acc: -1 }, { letter: 'F', acc: 1 }, { letter: 'A', acc: -1 }, { letter: 'B', acc: -1 }] as Note[]) {
              if (pitchClass(spell) !== pc) continue;
              const name = { key: 'ex.common.note', params: { note: { note: spell } } };
              expect(mentions(h, name, ctx), `${id}#${s} ${ctx.locale}: ${h}`).toBe(false);
            }
          }
        }
      }
    }
  });
  it('hintFor / explainFor use the play template for the mic path and the fallback otherwise', () => {
    for (const id of IDS) {
      const ex = gen(id, 3);
      expect(hintFor(ex)?.key.startsWith('help.play')).toBe(true);
      const mic = explainFor(ex, { type: 'play', result: 'correct' });
      expect(mic).toHaveLength(1);
      const tapped = explainFor(ex);
      expect(tapped.length).toBeGreaterThan(0);
    }
  });
  it('mic explanation lists exactly the notes the target listens for', () => {
    for (const id of ['play-chord', 'play-power']) {
      for (let s = 1; s <= SEEDS; s++) {
        const ex = gen(id, s);
        const t = (getTemplate(id).explain as NonNullable<ReturnType<typeof getTemplate>['explain']>)(ex, { type: 'play', result: 'correct' })[0]!;
        const p = t.params as Record<string, { list?: Note[]; note?: Note }>;
        const pcs = id === 'play-chord' ? (p.list?.list ?? []).map(pitchClass) : [pitchClass(p.root?.note as Note), pitchClass(p.fifth?.note as Note)];
        expect(sorted(pcs), `${id}#${s}`).toEqual(sorted([...(ex.target as { pcs: number[] }).pcs]));
      }
    }
  });
  it('renders in French with solfège names and no raw placeholders', () => {
    checkFrench(IDS, ['Do', 'Mi', 'La']);
  });
});

describe('play show me', () => {
  const IDS = ['play-note-low', 'play-note-upper', 'play-chord', 'play-power'];
  beforeAll(initHelpI18n);
  it('contract on the fallback exercise (200 seeds)', () => {
    checkDemoContract(IDS);
    checkGuitarDemoContract(IDS);
  });
  it('own demo replays the fallback demo, for a screen answer and for the mic', () => {
    for (const id of IDS) {
      expect(getTemplate(id).demo, id).toBeTypeOf('function');
      for (let s = 1; s <= 40; s++) {
        const ex = gen(id, s);
        const fb = getTemplate(ex.fallback.templateId);
        expect(demoOf(ex)).toEqual(fb.demo?.(ex.fallback));
        expect(demoFor(ex, { type: 'play', result: 'correct' })).toEqual(fb.demo?.(ex.fallback));
        const wrong = ex.fallback.type === 'choice' ? { type: 'choice' as const, index: (ex.fallback.correct + 1) % ex.fallback.options.length } : undefined;
        if (wrong) expect(demoFor(ex, wrong)).toEqual(fb.demo?.(ex.fallback, wrong));
        expect(hintMarksFor(ex)).toEqual(fb.hintMarks?.(ex.fallback) ?? []);
      }
    }
  });
});
