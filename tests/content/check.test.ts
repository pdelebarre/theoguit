import { describe, it, expect } from 'vitest';
import { checkAnswer } from '../../src/content/check';
import { buildOptions } from '../../src/content/options';
import { createRng } from '../../src/content/rng';
import { getTemplate, registerTemplates, TEMPLATES } from '../../src/content/templates';
import type { Exercise, Option } from '../../src/content/types';

const base = { id: 'x', templateId: 't', itemId: 'i', skillId: 's', prompt: { text: { key: 'k' } } };

describe('checkAnswer', () => {
  it('choice', () => {
    const ex: Exercise = { ...base, type: 'choice', options: [{ text: { key: 'a' } }, { text: { key: 'b' } }], correct: 1 };
    expect(checkAnswer(ex, { type: 'choice', index: 1 }).correct).toBe(true);
    expect(checkAnswer(ex, { type: 'choice', index: 0 }).correct).toBe(false);
  });
  it('fret-tap accepts G at {6,3} and rejects {6,4}', () => {
    const ex: Exercise = { ...base, type: 'fret-tap', fretRange: [0, 5], accept: [{ string: 6, fret: 3 }, { string: 1, fret: 3 }] };
    expect(checkAnswer(ex, { type: 'fret-tap', pos: { string: 6, fret: 3 } }).correct).toBe(true);
    expect(checkAnswer(ex, { type: 'fret-tap', pos: { string: 6, fret: 4 } }).correct).toBe(false);
  });
  const e5: Exercise = { ...base, type: 'fret-build', fretRange: [0, 5], target: { pitchClasses: [4, 11] } };
  it('fret-build E5 power chord', () => {
    expect(checkAnswer(e5, { type: 'fret-build', positions: [{ string: 6, fret: 0 }, { string: 5, fret: 2 }] }).correct).toBe(true);
    expect(checkAnswer(e5, { type: 'fret-build', positions: [{ string: 6, fret: 0 }, { string: 5, fret: 2 }, { string: 4, fret: 2 }] }).correct).toBe(true);
    const bad = checkAnswer(e5, { type: 'fret-build', positions: [{ string: 6, fret: 0 }, { string: 5, fret: 3 }] });
    expect(bad.correct).toBe(false);
    expect(bad.detail?.missing).toEqual([11]);
    expect(bad.detail?.extra).toEqual([{ string: 5, fret: 3 }]);
  });
  it('fret-build with exactPositions requires the position set', () => {
    const ex: Exercise = { ...base, type: 'fret-build', fretRange: [0, 5], target: { pitchClasses: [4, 11], exactPositions: [{ string: 6, fret: 0 }, { string: 5, fret: 2 }] } };
    expect(checkAnswer(ex, { type: 'fret-build', positions: [{ string: 5, fret: 2 }, { string: 6, fret: 0 }] }).correct).toBe(true);
    expect(checkAnswer(ex, { type: 'fret-build', positions: [{ string: 6, fret: 0 }, { string: 5, fret: 2 }, { string: 4, fret: 2 }] }).correct).toBe(false);
  });
  it('order requires exact equality', () => {
    const ex: Exercise = { ...base, type: 'order', items: [], correctOrder: [2, 0, 1] };
    expect(checkAnswer(ex, { type: 'order', order: [2, 0, 1] }).correct).toBe(true);
    expect(checkAnswer(ex, { type: 'order', order: [0, 2, 1] }).correct).toBe(false);
    expect(checkAnswer(ex, { type: 'order', order: [2, 0] }).correct).toBe(false);
  });
  it('mismatched answer type is incorrect', () => {
    const ex: Exercise = { ...base, type: 'choice', options: [], correct: 0 };
    expect(checkAnswer(ex, { type: 'order', order: [0] }).correct).toBe(false);
  });
});

describe('buildOptions', () => {
  const o = (k: string): Option => ({ text: { key: k } });
  it('includes correct, dedupes, caps at n', () => {
    const r = buildOptions(createRng(1), o('a'), [o('a'), o('b'), o('b'), o('c'), o('d'), o('e')], 4);
    expect(r.options).toHaveLength(4);
    expect(r.options[r.correct]).toEqual(o('a'));
    expect(new Set(r.options.map((x) => JSON.stringify(x))).size).toBe(4);
  });
  it('fewer distractors than n', () => {
    const r = buildOptions(createRng(2), o('a'), [o('b')]);
    expect(r.options).toHaveLength(2);
    expect(r.options[r.correct]).toEqual(o('a'));
  });
});

describe('templates registry', () => {
  it('throws on unknown id', () => {
    expect(() => getTemplate('nope')).toThrow('Unknown template: nope');
  });
  it('registers and rejects duplicates', () => {
    const t = { id: 'test.t', skillId: 's', hint: () => ({ key: 'h' }), explain: () => [], demo: () => null, generate: () => ({ ...base, type: 'choice' as const, options: [], correct: 0 }) };
    registerTemplates([t]);
    expect(getTemplate('test.t')).toBe(t);
    expect(() => registerTemplates([t])).toThrow();
    delete TEMPLATES['test.t'];
  });
});
