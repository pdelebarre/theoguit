import { describe, expect, it } from 'vitest';
import en from '../../src/locales/en.json';
import fr from '../../src/locales/fr.json';
import { beatsPerBar } from '../../src/metronome/logic';
import { DRUM_LANES, STYLES, chordAt, eventsForBeat, findStyle, keysVoicing, parseChord, stepsPerBar } from '../../src/metronome/styles';

describe('backing-track styles', () => {
  it('at least 15 styles, unique ids, named in English and French', () => {
    expect(STYLES.length).toBeGreaterThanOrEqual(15);
    expect(new Set(STYLES.map((s) => s.id)).size).toBe(STYLES.length);
    for (const s of STYLES) {
      expect((en.metronome.styles as Record<string, string>)[s.id], s.id).toBeTruthy();
      expect((fr.metronome.styles as Record<string, string>)[s.id], s.id).toBeTruthy();
    }
  });

  it('includes the asked-for kinds: rock, country, waltz, jazz', () => {
    for (const id of ['rock', 'country', 'waltz', 'jazz']) expect(findStyle(id)).not.toBeNull();
    expect(findStyle('waltz')!.meter).toBe('3/4');
    expect(findStyle('nope')).toBeNull();
    expect(findStyle(null)).toBeNull();
  });

  it('every pattern is exactly one bar long and uses only known characters', () => {
    for (const s of STYLES) {
      const n = stepsPerBar(s);
      for (const lane of DRUM_LANES) {
        const p = s.drums[lane];
        if (p === undefined) continue;
        expect(p, `${s.id} ${lane}`).toHaveLength(n);
        expect(p, `${s.id} ${lane}`).toMatch(/^[xo.-]+$/);
      }
      expect(s.bass, `${s.id} bass`).toHaveLength(n);
      expect(s.bass, `${s.id} bass`).toMatch(/^[R35678A.]+$/);
      expect(s.keys, `${s.id} keys`).toHaveLength(n);
      expect(s.keys, `${s.id} keys`).toMatch(/^[xo.-]+$/);
      expect(s.bpm).toBeGreaterThanOrEqual(40);
      expect(s.bpm).toBeLessThanOrEqual(240);
      // Every style has a pulse: something on the downbeat.
      expect(eventsForBeat(s, 0, 0).some((e) => e.at === 0), s.id).toBe(true);
    }
  });

  it('every chord parses; bass and keys stay in their ranges with the right notes', () => {
    for (const s of STYLES) {
      expect(s.progression.length).toBeGreaterThan(0);
      for (let bar = 0; bar < s.progression.length; bar++) {
        const chord = parseChord(chordAt(s, bar));
        for (let beat = 0; beat < beatsPerBar(s.meter); beat++) {
          for (const e of eventsForBeat(s, bar, beat)) {
            expect(e.at).toBeGreaterThanOrEqual(0);
            expect(e.at).toBeLessThan(1);
            expect(e.len).toBeGreaterThan(0);
            expect(e.velocity).toBeGreaterThan(0);
            expect(e.velocity).toBeLessThanOrEqual(1);
            if (e.lane === 'bass') {
              for (const n of e.notes!) {
                expect(n, s.id).toBeGreaterThanOrEqual(27);
                expect(n, s.id).toBeLessThanOrEqual(52);
              }
            }
            if (e.lane === 'keys') {
              for (const n of e.notes!) {
                expect(n, s.id).toBeGreaterThanOrEqual(55);
                expect(n, s.id).toBeLessThanOrEqual(78);
              }
              expect(new Set(e.notes!.map((n) => n % 12))).toEqual(new Set(chord.intervals.map((i) => (chord.pc + i) % 12)));
            }
          }
        }
      }
    }
  });

  it('parses chord symbols', () => {
    expect(parseChord('F#m7')).toMatchObject({ root: 'F#', suffix: 'm7', pc: 6, intervals: [0, 3, 7, 10] });
    expect(parseChord('Bb')).toMatchObject({ root: 'Bb', pc: 10, intervals: [0, 4, 7] });
    expect(parseChord('Cmaj7').intervals).toEqual([0, 4, 7, 11]);
    expect(() => parseChord('H7')).toThrow();
    expect(() => parseChord('Csus4')).toThrow();
  });

  it('keys voicing is a sorted close chord from G3 up', () => {
    expect(keysVoicing(parseChord('C'))).toEqual([55, 60, 64]);
    expect(keysVoicing(parseChord('A7'))).toEqual([57, 61, 64, 67]);
  });

  it('chordAt loops over the progression', () => {
    const blues = findStyle('blues')!;
    expect(chordAt(blues, 0)).toBe('A7');
    expect(chordAt(blues, 4)).toBe('D7');
    expect(chordAt(blues, 12)).toBe('A7');
    expect(chordAt(blues, 23)).toBe('E7');
  });

  it('rock, bar 1, beat 1: kick, hat, A bass and an A chord, all on the beat', () => {
    const ev = eventsForBeat(findStyle('rock')!, 0, 0);
    expect(ev.filter((e) => e.at === 0).map((e) => e.lane).sort()).toEqual(['bass', 'hat', 'keys', 'kick']);
    expect(ev.find((e) => e.lane === 'bass')!.notes).toEqual([33]); // A1
  });

  it('swing: the off-beat eighth lands two thirds into the beat', () => {
    const hats = eventsForBeat(findStyle('blues')!, 0, 0).filter((e) => e.lane === 'hat').map((e) => e.at);
    expect(hats).toEqual([0, 2 / 3]);
    const straight = eventsForBeat(findStyle('rock')!, 0, 0).filter((e) => e.lane === 'hat').map((e) => e.at);
    expect(straight).toEqual([0, 0.5]);
  });

  it('jazz walks into the next chord a semitone below its root', () => {
    const jazz = findStyle('jazz')!; // Dm7 → G7
    const walk = eventsForBeat(jazz, 0, 3).find((e) => e.lane === 'bass')!;
    expect(walk.notes).toEqual([30]); // F#1, just under G1 (31)
  });

  it('a note rings until the next one: the waltz bass lasts the whole bar', () => {
    const bass = eventsForBeat(findStyle('waltz')!, 0, 0).find((e) => e.lane === 'bass')!;
    expect(bass.len).toBeCloseTo(3 * 0.9);
  });
});
