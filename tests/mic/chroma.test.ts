// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { chromaFromSpectrum, fifthStrength, verifyChord, verifyPower } from '../../src/mic/chroma';
import { CHORD_LEAK, CHORD_PRESENCE } from '../../src/mic/detector';
import { framesOf } from './frames';
import { fixture } from './wav';

const SR = 16000;
const FFT = 8192;
const binOf = (hz: number): number => Math.round((hz * FFT) / SR);

function spectrumWith(peaks: [number, number][]): Float32Array {
  const s = new Float32Array(FFT / 2);
  for (const [hz, mag] of peaks) s[binOf(hz)] = mag;
  return s;
}

describe('chromaFromSpectrum', () => {
  it('folds bins to pitch classes (C = 0) and max-normalizes', () => {
    const c = chromaFromSpectrum(spectrumWith([[261.63, 2], [329.63, 1], [110, 0.5]]), SR, FFT);
    expect(c).toHaveLength(12);
    expect(c[0]).toBeCloseTo(1, 6); // C
    expect(c[4]).toBeCloseTo(0.5, 6); // E
    expect(c[9]).toBeCloseTo(0.25, 6); // A
    expect(c[7]).toBe(0);
  });

  it('ignores energy outside E2..E6 (82–1319 Hz)', () => {
    const c = chromaFromSpectrum(spectrumWith([[55, 10], [2093, 10], [196, 1]]), SR, FFT);
    expect(c[9]).toBe(0); // A1 ignored
    expect(c[0]).toBe(0); // C7 ignored
    expect(c[7]).toBeCloseTo(1, 6); // G3 kept
  });

  it('returns all zeros for an empty spectrum', () => {
    expect(chromaFromSpectrum(new Float32Array(FFT / 2), SR, FFT)).toEqual(new Array(12).fill(0));
  });

  it('puts the C chord tones on top for the rendered C fixture', () => {
    const frames = framesOf(fixture('chord-C'));
    const f = frames[20]!;
    const c = chromaFromSpectrum(f.spectrum, f.sampleRate, f.fftSize);
    const top3 = c.map((v, pc) => [v, pc] as const).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, pc]) => pc);
    expect(top3.sort((a, b) => a - b)).toEqual([0, 4, 7]);
  });
});

describe('verifyChord', () => {
  const chroma = (vals: Partial<Record<number, number>>): number[] =>
    Array.from({ length: 12 }, (_, pc) => vals[pc] ?? 0);

  it('is ok when every chord tone is present and nothing else leaks', () => {
    expect(verifyChord(chroma({ 0: 1, 4: 0.6, 7: 0.8, 11: 0.2 }), [0, 4, 7])).toEqual({ ok: true, heard: [0, 4, 7], missing: [], extra: [] });
  });

  it('reports missing chord tones', () => {
    expect(verifyChord(chroma({ 0: 1, 7: 0.8 }), [0, 4, 7])).toEqual({ ok: false, heard: [0, 7], missing: [4], extra: [] });
  });

  it('fails when a non-chord tone leaks above the leak threshold', () => {
    const r = verifyChord(chroma({ 0: 1, 4: 0.6, 7: 0.8, 2: 0.7 }), [0, 4, 7]);
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual([]);
  });

  it('defaults to the detector constants', () => {
    const c = chroma({ 0: 1, 4: CHORD_PRESENCE, 7: 0.8, 2: CHORD_LEAK });
    expect(verifyChord(c, [0, 4, 7]).ok).toBe(true);
    expect(verifyChord(chroma({ 0: 1, 4: CHORD_PRESENCE - 0.01, 7: 0.8 }), [0, 4, 7]).ok).toBe(false);
    expect(verifyChord(chroma({ 0: 1, 4: 0.5, 7: 0.8, 2: CHORD_LEAK + 0.01 }), [0, 4, 7]).ok).toBe(false);
  });

  it('honours custom thresholds', () => {
    const c = chroma({ 0: 1, 4: 0.2, 7: 0.8 });
    expect(verifyChord(c, [0, 4, 7], { presence: 0.25 }).ok).toBe(false);
    expect(verifyChord(c, [0, 4, 7], { presence: 0.15 }).ok).toBe(true);
    expect(verifyChord(chroma({ 0: 1, 7: 0.8, 2: 0.3 }), [0, 7], { leak: 0.2 }).ok).toBe(false);
  });

  it('is never ok for a silent (all-zero) chroma', () => {
    expect(verifyChord(new Array(12).fill(0), [0, 4, 7]).ok).toBe(false);
  });
});

describe('fifthStrength', () => {
  const E2 = 82.41;
  const B2 = 123.47;
  it('sees a fifth at 1.5 × the root located from the periodicity', () => {
    const s = spectrumWith([[E2, 0.5], [B2, 0.4], [2 * E2, 1]]);
    expect(fifthStrength(s, SR, FFT, 4, E2 / 2)).toBeCloseTo(0.4, 6); // root + fifth repeat at E1
  });

  it('is ~0 for a lone string whose 3rd harmonic has the fifth pitch class', () => {
    const s = spectrumWith([[E2, 0.3], [2 * E2, 1], [3 * E2, 0.6], [4 * E2, 0.4]]);
    expect(fifthStrength(s, SR, FFT, 4, E2)).toBe(0);
  });

  it('takes root = 2P when the period P has no odd partials (high-root power chord)', () => {
    const E3 = 2 * E2;
    const B3 = 1.5 * E3;
    const chordSpec = spectrumWith([[E3, 1], [B3, 0.5], [2 * E3, 0.6], [2 * B3, 0.3]]); // E3 + B3 repeat at E2
    expect(fifthStrength(chordSpec, SR, FFT, 4, E2)).toBeCloseTo(0.5, 6);
    const loneSpec = spectrumWith([[E2, 0.3], [E3, 1], [3 * E2, 0.6], [4 * E2, 0.4], [5 * E2, 0.3], [7 * E2, 0.15]]);
    expect(fifthStrength(loneSpec, SR, FFT, 4, E2)).toBe(0); // odd partials → root = E2, nothing at 1.5 × E2
  });

  it('is 0 when the periodicity is not the root pitch class', () => {
    const s = spectrumWith([[E2, 0.5], [B2, 0.4]]);
    expect(fifthStrength(s, SR, FFT, 9, E2 / 2)).toBe(0);
  });
});

describe('verifyPower', () => {
  const chroma = (vals: Partial<Record<number, number>>): number[] => Array.from({ length: 12 }, (_, pc) => vals[pc] ?? 0);
  const fifth = spectrumWith([[82.41, 0.5], [123.47, 0.4], [164.81, 1]]);

  it('tolerates the ninth (3rd harmonic of the fifth string) but reports other strong tones as extra', () => {
    expect(verifyPower(chroma({ 4: 1, 11: 0.8, 6: 0.6 }), fifth, SR, FFT, [4, 11], () => 41.2).ok).toBe(true);
    expect(verifyPower(chroma({ 4: 1, 11: 0.8, 8: 0.6 }), fifth, SR, FFT, [4, 11], () => 41.2)).toEqual({ ok: false, heard: [4, 11], missing: [], extra: [8] });
  });

  it('reports the fifth missing when it is not really played, and only asks for the period when the chroma passes', () => {
    expect(verifyPower(chroma({ 4: 1, 11: 0.8 }), fifth, SR, FFT, [4, 11], () => null)).toEqual({ ok: false, heard: [4], missing: [11], extra: [] });
    let asked = false;
    verifyPower(chroma({ 4: 1 }), fifth, SR, FFT, [4, 11], () => ((asked = true), 41.2));
    expect(asked).toBe(false);
  });
});
