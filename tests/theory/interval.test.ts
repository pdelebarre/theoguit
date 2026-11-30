import { describe, expect, it } from 'vitest';
import {
  INTERVALS,
  intervalAbove,
  intervalBetween,
  noteToString,
  parseNote,
  semitonesBetween,
  type IntervalName,
} from '../../src/theory';

const above = (n: string, iv: IntervalName) => noteToString(intervalAbove(parseNote(n), iv));

describe('INTERVALS', () => {
  it('has semitones and degrees', () => {
    expect(INTERVALS.M3).toEqual({ semitones: 4, degree: 2 });
    expect(INTERVALS.TT).toEqual({ semitones: 6, degree: 3 });
    expect(INTERVALS.P8).toEqual({ semitones: 12, degree: 7 });
  });
});

describe('intervalAbove', () => {
  it('spells correctly', () => {
    expect(above('D', 'M3')).toBe('F#');
    expect(above('Eb', 'M3')).toBe('G');
    expect(above('B', 'P5')).toBe('F#');
    expect(above('F', 'TT')).toBe('B');
    expect(above('B', 'TT')).toBe('E#');
    expect(above('C', 'm7')).toBe('Bb');
    expect(above('F#', 'M3')).toBe('A#');
    expect(above('Gb', 'm3')).toBe('Bbb');
  });
  it('handles octaves', () => {
    expect(above('E4', 'm2')).toBe('F4');
    expect(above('B3', 'm2')).toBe('C4');
    expect(above('C4', 'P8')).toBe('C5');
    expect(above('A3', 'P5')).toBe('E4');
    expect(above('E2', 'P5')).toBe('B2');
    expect(above('G4', 'M3')).toBe('B4');
    expect(above('Ab3', 'M6')).toBe('F4');
  });
  it('keeps octave with the letter (Cb4 sounds as B3)', () => {
    expect(above('Ab3', 'P5')).toBe('Eb4');
    expect(above('Gb3', 'M3')).toBe('Bb3');
    expect(above('Fb3', 'M3')).toBe('Ab3');
    expect(above('Ab3', 'TT')).toBe('D4');
    expect(above('Ebb3', 'm2')).toBe('Fbb3');
    expect(above('Bb3', 'm2')).toBe('Cb4');
    expect(above('A3', 'm3')).toBe('C4');
  });
  it('omits octave when root has none', () => {
    expect(intervalAbove(parseNote('B'), 'm2')).toEqual({ letter: 'C', acc: 0 });
  });
  it('throws when spelling needs more than a double accidental', () => {
    expect(() => intervalAbove(parseNote('G##'), 'M7')).toThrow();
  });
});

describe('intervalBetween', () => {
  const between = (a: string, b: string) => intervalBetween(parseNote(a), parseNote(b));
  it('names intervals', () => {
    expect(between('C', 'E')).toBe('M3');
    expect(between('C', 'C')).toBe('P1');
    expect(between('B', 'C')).toBe('m2');
    expect(between('F', 'B')).toBe('TT');
    expect(between('G', 'D')).toBe('P5');
  });
  it('returns null on non-matching spelling', () => {
    expect(between('C', 'Fb')).toBeNull();
    expect(between('C', 'D#')).toBeNull();
    expect(between('C', 'Gb')).toBeNull();
  });
});

describe('semitonesBetween', () => {
  it('is upward 0-11', () => {
    expect(semitonesBetween(parseNote('C'), parseNote('E'))).toBe(4);
    expect(semitonesBetween(parseNote('E'), parseNote('C'))).toBe(8);
    expect(semitonesBetween(parseNote('B'), parseNote('Cb'))).toBe(0);
    expect(semitonesBetween(parseNote('B#'), parseNote('C'))).toBe(0);
  });
});
