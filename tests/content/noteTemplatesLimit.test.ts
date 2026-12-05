import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/content/rng';
import { nameMarkedNote, nameMarkedNoteLow, noteOnString } from '../../src/content/templates/guitar-l1';
import type { Exercise } from '../../src/content/types';
import { noteAt, pitchClass, type Note } from '../../src/theory';

const posOf = (ex: Exercise) => {
  const [, s, f] = ex.itemId.split(':');
  return { string: Number(s), fret: Number(f) };
};

describe('note templates limited by fret', () => {
  it('noteOnString asks only frets <= maxFret, but still accepts every matching fret 0-12', () => {
    const t = noteOnString([6, 5], 'G2-1', 'x', false, 5);
    let sawTwin = false;
    for (let seed = 1; seed <= 200; seed++) {
      const ex = t.generate(createRng(seed));
      const pos = posOf(ex);
      expect(pos.fret).toBeLessThanOrEqual(5);
      if (ex.type !== 'fret-tap') throw new Error('fret-tap expected');
      expect(ex.accept.some((p) => p.fret === pos.fret)).toBe(true);
      if (ex.accept.some((p) => p.fret === pos.fret + 12)) sawTwin = true;
    }
    expect(sawTwin).toBe(true);
  });

  it('nameMarkedNote on strings 1-4 asks naturals only, with no enharmonic option', () => {
    const t = nameMarkedNote([1, 2, 3, 4], 'G5-1', 'x');
    for (let seed = 1; seed <= 200; seed++) {
      const ex = t.generate(createRng(seed));
      if (ex.type !== 'choice') throw new Error('choice expected');
      const pos = posOf(ex);
      expect(noteAt(pos as never).acc).toBe(0);
      const pcs = ex.options.map((o) => ('text' in o ? pitchClass((o.text.params!.note as unknown as { note: Note }).note) : -1));
      const right = pcs[ex.correct];
      expect(pcs.filter((p) => p === right)).toHaveLength(1);
    }
  });

  it('nameMarkedNote respects maxFret, and the low one is exported', () => {
    const t = nameMarkedNote([6, 5], 'G2-2', 'x', 4);
    for (let seed = 1; seed <= 100; seed++) expect(posOf(t.generate(createRng(seed))).fret).toBeLessThanOrEqual(4);
    expect(nameMarkedNoteLow.id).toBe('name-marked-note');
  });
});
