import { describe, expect, it } from 'vitest';
import { MAJOR_KEYS, keyForSignature, keySignature, noteToString, parseNote } from '../../src/theory';

const sig = (n: string) => keySignature(parseNote(n));

describe('keys', () => {
  it('lists the Stage 1 major keys', () => {
    expect(MAJOR_KEYS.map(noteToString)).toEqual([
      'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb',
    ]);
  });
  it('A major has F# C# G#', () => {
    const s = sig('A');
    expect(s.sharps).toBe(3);
    expect(s.flats).toBe(0);
    expect(s.accidentals.map(noteToString)).toEqual(['F#', 'C#', 'G#']);
  });
  it('Eb major has Bb Eb Ab', () => {
    const s = sig('Eb');
    expect(s.flats).toBe(3);
    expect(s.accidentals.map(noteToString)).toEqual(['Bb', 'Eb', 'Ab']);
  });
  it('C has none; F# has 6 sharps; Gb has 6 flats', () => {
    expect(sig('C')).toEqual({ sharps: 0, flats: 0, accidentals: [] });
    expect(sig('F#').sharps).toBe(6);
    expect(sig('Gb').flats).toBe(6);
  });
  it('keyForSignature inverts keySignature for all Stage 1 keys', () => {
    for (const k of MAJOR_KEYS) {
      const s = keySignature(k);
      const back = s.flats > 0 ? keyForSignature(s.flats, 'flat') : keyForSignature(s.sharps, 'sharp');
      expect(noteToString(back)).toBe(noteToString(k));
    }
    expect(noteToString(keyForSignature(2, 'flat'))).toBe('Bb');
  });
  it('rejects out-of-range counts', () => {
    expect(() => keyForSignature(7, 'sharp')).toThrow();
  });
});
