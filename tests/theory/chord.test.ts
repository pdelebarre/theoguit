import { describe, expect, it } from 'vitest';
import { OPEN_CHORDS, chordNotes, chordSymbol, noteToString, parseNote } from '../../src/theory';

const notes = (r: string, q: 'maj' | 'min' | '5') => chordNotes(parseNote(r), q).map(noteToString);

describe('chords', () => {
  it('builds triads and power chords', () => {
    expect(notes('A', 'min')).toEqual(['A', 'C', 'E']);
    expect(notes('E', '5')).toEqual(['E', 'B']);
    expect(notes('D', 'maj')).toEqual(['D', 'F#', 'A']);
    expect(notes('Bb', 'maj')).toEqual(['Bb', 'D', 'F']);
  });
  it('gives symbol suffixes', () => {
    const root = parseNote('A');
    expect(chordSymbol(root, 'maj')).toEqual({ root, suffix: '' });
    expect(chordSymbol(root, 'min').suffix).toBe('m');
    expect(chordSymbol(root, '5').suffix).toBe('5');
  });
  it('defines the open chord shapes', () => {
    expect(Object.keys(OPEN_CHORDS)).toEqual(['C', 'A', 'G', 'E', 'D', 'Am', 'Em', 'Dm']);
    expect(OPEN_CHORDS.G.frets).toEqual([3, 2, 0, 0, 0, 3]);
    expect(OPEN_CHORDS.Dm.frets).toEqual([null, null, 0, 2, 3, 1]);
    for (const v of Object.values(OPEN_CHORDS)) expect(v.frets).toHaveLength(6);
  });
});
