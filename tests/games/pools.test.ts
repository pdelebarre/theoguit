import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/content/rng';
import { makeQuestion, rangeUnlocked, roundKinds, steps } from '../../src/games/pools';
import { noteAt } from '../../src/theory';

const done = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { level: 1 }]));
const posOf = (itemId: string) => {
  const [, s, f] = itemId.split(':');
  return { string: Number(s) as 1, fret: Number(f) };
};

describe('game pools', () => {
  it('ranges unlock with G2-1 and G5-1', () => {
    expect(rangeUnlocked('low', {})).toBe(false);
    expect(rangeUnlocked('low', done('G2-1'))).toBe(true);
    expect(rangeUnlocked('neck', done('G2-1'))).toBe(false);
    expect(rangeUnlocked('neck', done('G5-1'))).toBe(true);
    expect(rangeUnlocked('low', { 'G2-1': { level: 0 } })).toBe(false);
  });

  it('round kinds follow the lessons met and the input', () => {
    expect(roundKinds('low', 'tap', done('G2-1'))).toEqual(['find']);
    expect(roundKinds('low', 'tap', done('G2-1', 'G2-2'))).toEqual(['find', 'name']);
    expect(roundKinds('neck', 'tap', done('G5-1'))).toEqual(['find', 'name']);
    expect(roundKinds('neck', 'mic', done('G5-1'))).toEqual(['find']);
    expect(roundKinds('low', 'mic', done('G2-1', 'G2-2'))).toEqual(['find']);
  });

  it('difficulty steps per range', () => {
    expect(steps('low')).toEqual([
      { strings: [6, 5], maxFret: 5, accidentals: false },
      { strings: [6, 5], maxFret: 12, accidentals: false },
    ]);
    const neck = steps('neck');
    expect(neck).toHaveLength(5);
    expect(neck[0]).toEqual({ strings: [6, 5], maxFret: 12, accidentals: false });
    expect(neck[4]).toEqual({ strings: [6, 5, 4, 3, 2, 1], maxFret: 12, accidentals: true });
  });

  it('questions stay in their step', () => {
    const rng = createRng(7);
    for (let i = 0; i < 300; i++) {
      const ex = makeQuestion('low', steps('low')[0]!, i % 2 ? 'find' : 'name', rng);
      expect(posOf(ex.itemId).fret).toBeLessThanOrEqual(5);
      expect([5, 6]).toContain(posOf(ex.itemId).string);
    }
  });

  it('whole-neck Name it is natural only; Find it asks sharps and flats; skill ids', () => {
    const rng = createRng(3);
    const last = steps('neck')[4]!;
    let sawAccidental = false;
    for (let i = 0; i < 300; i++) {
      const name = makeQuestion('neck', last, 'name', rng);
      expect(noteAt(posOf(name.itemId)).acc).toBe(0);
      expect(name.skillId).toBe('G5-1');
      const find = makeQuestion('neck', last, 'find', rng);
      if (noteAt(posOf(find.itemId)).acc !== 0) sawAccidental = true;
    }
    expect(sawAccidental).toBe(true);
    expect(makeQuestion('low', steps('low')[1]!, 'find', rng).skillId).toBe('G2-1');
    expect(makeQuestion('low', steps('low')[1]!, 'name', rng).skillId).toBe('G2-2');
  });
});
