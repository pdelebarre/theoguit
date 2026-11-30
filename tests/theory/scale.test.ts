import { describe, expect, it } from 'vitest';
import { MAJOR_STEPS, majorScale, noteToString, parseNote } from '../../src/theory';

const scale = (n: string) => majorScale(parseNote(n)).map(noteToString);

describe('majorScale', () => {
  it('has the W W H W W W H pattern', () => {
    expect(MAJOR_STEPS).toEqual(['W', 'W', 'H', 'W', 'W', 'W', 'H']);
  });
  it('spells D major', () => {
    expect(scale('D')).toEqual(['D', 'E', 'F#', 'G', 'A', 'B', 'C#']);
  });
  it('spells F with Bb, not A#', () => {
    expect(scale('F')).toContain('Bb');
    expect(scale('F')).not.toContain('A#');
  });
  it('spells Gb with Cb', () => {
    expect(scale('Gb')).toContain('Cb');
  });
  it('uses each letter once', () => {
    for (const t of ['C', 'F#', 'Db', 'Eb']) {
      expect(new Set(scale(t).map((s) => s[0])).size).toBe(7);
    }
  });
});
