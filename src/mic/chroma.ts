import type { PitchClass } from '../theory';

/** Guitar range considered by the chroma: E2..E6. */
export const CHROMA_MIN_HZ = 82;
export const CHROMA_MAX_HZ = 1319;

/**
 * 12-bin chroma (C = 0) from linear FFT magnitudes: each bin between E2 and E6 adds its magnitude
 * to its nearest pitch class (harmonics fold onto their own pitch class). Max-normalized; all zeros
 * when there is no energy in range.
 */
export function chromaFromSpectrum(mags: Float32Array, sampleRate: number, fftSize: number): number[] {
  const chroma = new Array<number>(12).fill(0);
  const hzPerBin = sampleRate / fftSize;
  const lo = Math.max(1, Math.ceil(CHROMA_MIN_HZ / hzPerBin));
  const hi = Math.min(mags.length - 1, Math.floor(CHROMA_MAX_HZ / hzPerBin));
  for (let k = lo; k <= hi; k++) {
    const m = mags[k]!;
    if (!(m > 0)) continue;
    const pc = ((Math.round(69 + 12 * Math.log2((k * hzPerBin) / 440)) % 12) + 12) % 12;
    chroma[pc]! += m;
  }
  const max = Math.max(...chroma);
  return max > 0 ? chroma.map((v) => v / max) : chroma;
}

/**
 * Chord check on a normalized chroma: every expected pitch class must reach `presence` and every
 * other pitch class must stay at or below `leak`. `heard`/`missing` split the expected pitch classes.
 */
export function verifyChord(
  chroma: number[],
  expected: PitchClass[],
  o: { presence?: number; leak?: number } = {},
): { ok: boolean; heard: PitchClass[]; missing: PitchClass[] } {
  const { presence = 0.25, leak = 0.35 } = o;
  const heard = expected.filter((pc) => (chroma[pc] ?? 0) >= presence);
  const missing = expected.filter((pc) => (chroma[pc] ?? 0) < presence);
  const leaks = chroma.some((v, pc) => !expected.includes(pc) && v > leak);
  return { ok: heard.length > 0 && missing.length === 0 && !leaks, heard, missing };
}
