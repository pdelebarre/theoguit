// @vitest-environment node
import { describe, expect, it } from 'vitest';
import voicings from '../../scripts/fixture-voicings.json';
import { chordNotes, OPEN_CHORDS, parseNote, pitchClass, voicingNotes } from '../../src/theory';

describe('fixture voicings (scripts/fixture-voicings.json)', () => {
  it('open chords match OPEN_CHORDS', () => {
    for (const [name, frets] of Object.entries(voicings.open)) {
      expect(OPEN_CHORDS[name as keyof typeof OPEN_CHORDS].frets, name).toEqual(frets);
    }
  });

  it.each([
    ['A5', 'A'],
    ['E5', 'E'],
  ] as const)('power chord %s sounds only its root and fifth, root lowest', (name, root) => {
    const notes = voicingNotes({ frets: voicings.power[name] });
    const pcs = chordNotes(parseNote(root), '5').map(pitchClass);
    expect(new Set(notes.map(pitchClass))).toEqual(new Set(pcs));
    expect(pitchClass(notes[0]!)).toBe(pcs[0]);
  });
});
