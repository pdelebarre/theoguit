import { describe, expect, it } from 'vitest';
import {
  MUSICAL_ALPHABET,
  fromMidi,
  isEnharmonic,
  midi,
  nextLetter,
  noteToString,
  parseNote,
  pitchClass,
} from '../../src/theory';

describe('parseNote / noteToString', () => {
  it('parses pitch classes and octaves', () => {
    expect(parseNote('C')).toEqual({ letter: 'C', acc: 0 });
    expect(parseNote('F#')).toEqual({ letter: 'F', acc: 1 });
    expect(parseNote('Bb')).toEqual({ letter: 'B', acc: -1 });
    expect(parseNote('C##')).toEqual({ letter: 'C', acc: 2 });
    expect(parseNote('Ebb')).toEqual({ letter: 'E', acc: -2 });
    expect(parseNote('E2')).toEqual({ letter: 'E', acc: 0, octave: 2 });
    expect(parseNote('F#3')).toEqual({ letter: 'F', acc: 1, octave: 3 });
  });
  it('throws on invalid input', () => {
    for (const bad of ['H', '', 'c', 'C###', 'C#b', 'F#x', 'E 2', '4', 'Bbbb']) {
      expect(() => parseNote(bad)).toThrow();
    }
  });
  it('round-trips', () => {
    for (const s of ['C', 'F#', 'Bb', 'C##', 'Ebb', 'E2', 'F#3', 'Cb4']) {
      expect(noteToString(parseNote(s))).toBe(s);
    }
  });
});

describe('pitchClass / midi', () => {
  it('computes pitch classes with wrap-around', () => {
    expect(pitchClass(parseNote('B#'))).toBe(0);
    expect(pitchClass(parseNote('Cb'))).toBe(11);
    expect(pitchClass(parseNote('C'))).toBe(0);
    expect(pitchClass(parseNote('Dbb'))).toBe(0);
    expect(pitchClass(parseNote('B##'))).toBe(1);
  });
  it('computes midi numbers', () => {
    expect(midi(parseNote('C4'))).toBe(60);
    expect(midi(parseNote('E2'))).toBe(40);
    expect(midi(parseNote('E4'))).toBe(64);
    expect(midi(parseNote('Cb4'))).toBe(59);
    expect(midi(parseNote('B#3'))).toBe(60);
  });
  it('requires an octave for midi', () => {
    expect(() => midi(parseNote('C'))).toThrow();
  });
});

describe('fromMidi', () => {
  it('spells with sharps or flats', () => {
    expect(noteToString(fromMidi(61, 'sharp'))).toBe('C#4');
    expect(noteToString(fromMidi(61, 'flat'))).toBe('Db4');
    expect(noteToString(fromMidi(40, 'sharp'))).toBe('E2');
    expect(noteToString(fromMidi(59, 'flat'))).toBe('B3');
    expect(noteToString(fromMidi(70, 'flat'))).toBe('Bb4');
  });
});

describe('isEnharmonic', () => {
  it('compares pitch class', () => {
    expect(isEnharmonic(parseNote('F#'), parseNote('Gb'))).toBe(true);
    expect(isEnharmonic(parseNote('F'), parseNote('G'))).toBe(false);
  });
  it('uses octave only when both have one', () => {
    expect(isEnharmonic(parseNote('F#3'), parseNote('Gb'))).toBe(true);
    expect(isEnharmonic(parseNote('B#3'), parseNote('C4'))).toBe(true);
    expect(isEnharmonic(parseNote('F#3'), parseNote('Gb4'))).toBe(false);
  });
});

describe('letters', () => {
  it('has the musical alphabet', () => {
    expect(MUSICAL_ALPHABET).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  });
  it('steps with wrap-around', () => {
    expect(nextLetter('G', 2)).toBe('B');
    expect(nextLetter('B')).toBe('C');
    expect(nextLetter('C', 7)).toBe('C');
  });
});
