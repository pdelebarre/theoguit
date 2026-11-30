import { describe, it, expect } from 'vitest';
import {
  noteAt, positionsOf, voicingNotes, samePos, STANDARD_TUNING, MAX_FRET, DISPLAY_FRETS,
  parseNote, pitchClass, midi, chordNotes, OPEN_CHORDS,
} from '../../src/theory';
import type { ChordQuality } from '../../src/theory';

describe('fretboard', () => {
  it('tuning and constants', () => {
    expect(STANDARD_TUNING[6]).toEqual(parseNote('E2'));
    expect(STANDARD_TUNING[1]).toEqual(parseNote('E4'));
    expect(MAX_FRET).toBe(12);
    expect(DISPLAY_FRETS).toBe(12);
  });
  it('noteAt', () => {
    expect(noteAt({ string: 6, fret: 3 })).toEqual(parseNote('G2'));
    expect(noteAt({ string: 2, fret: 1 })).toEqual(parseNote('C4'));
    expect(noteAt({ string: 6, fret: 1 })).toEqual(parseNote('F2'));
    expect(noteAt({ string: 6, fret: 2 })).toEqual(parseNote('F#2'));
    expect(noteAt({ string: 6, fret: 2 }, 'flat')).toEqual(parseNote('Gb2'));
  });
  it('positionsOf', () => {
    expect(positionsOf(pitchClass(parseNote('G')), { strings: [6], maxFret: 12 })).toEqual([{ string: 6, fret: 3 }]);
    expect(positionsOf(pitchClass(parseNote('E')), { strings: [1] }).map((p) => p.fret)).toEqual([0, 12]);
    expect(positionsOf(pitchClass(parseNote('E')), { strings: [1], minFret: 1 }).map((p) => p.fret)).toEqual([12]);
  });
  it('samePos', () => {
    expect(samePos({ string: 1, fret: 2 }, { string: 1, fret: 2 })).toBe(true);
    expect(samePos({ string: 1, fret: 2 }, { string: 2, fret: 2 })).toBe(false);
  });
  it('voicingNotes skips muted strings', () => {
    expect(voicingNotes({ frets: [null, 3, 2, 0, 1, 0] }).map((n) => midi(n))).toEqual([48, 52, 55, 60, 64]);
  });
});

describe('OPEN_CHORDS correctness', () => {
  const spec: Record<string, [string, ChordQuality]> = {
    C: ['C', 'maj'], A: ['A', 'maj'], G: ['G', 'maj'], E: ['E', 'maj'], D: ['D', 'maj'],
    Am: ['A', 'min'], Em: ['E', 'min'], Dm: ['D', 'min'],
  };
  for (const [name, v] of Object.entries(OPEN_CHORDS)) {
    it(`${name} voicing matches chord`, () => {
      const [r, q] = spec[name] as [string, ChordQuality];
      const root = parseNote(r);
      const chordPcs = chordNotes(root, q).map(pitchClass);
      const notes = voicingNotes(v);
      const pcs = notes.map(pitchClass);
      pcs.forEach((pc) => expect(chordPcs).toContain(pc));
      expect(pcs).toContain(pitchClass(root));
      const lowest = notes.reduce((a, b) => (midi(b) < midi(a) ? b : a));
      expect(pitchClass(lowest)).toBe(pitchClass(root));
    });
  }
});
