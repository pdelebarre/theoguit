import { describe, it, expect } from 'vitest';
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
