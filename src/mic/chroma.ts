import type { PitchClass } from '../theory';

/** Guitar range considered by the chroma: E2..E6. */
export const CHROMA_MIN_HZ = 82;
export const CHROMA_MAX_HZ = 1319;

// Tuning constants (re-exported by detector.ts; tuned on tests/fixtures/audio).
/** Chord tone must reach this share of the strongest chroma bin. */
export const CHORD_PRESENCE = 0.22;
/** Non-chord pitch classes must stay at or below this share of the strongest bin. */
export const CHORD_LEAK = 0.35;
/** Power chords: the band at 1.5 × the root must reach this share of the spectrum peak. */
export const POWER_FIFTH = 0.1;

const SEMITONE = 2 ** (1 / 12);
/** Lowest guitar root considered (E2 minus a semitone). */
const LOWEST_ROOT_HZ = 82.41 / SEMITONE;
const pcOfHz = (hz: number): PitchClass => ((Math.round(69 + 12 * Math.log2(hz / 440)) % 12) + 12) % 12;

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
  const { presence = CHORD_PRESENCE, leak = CHORD_LEAK } = o;
  const heard = expected.filter((pc) => (chroma[pc] ?? 0) >= presence);
  const missing = expected.filter((pc) => (chroma[pc] ?? 0) < presence);
  const leaks = chroma.some((v, pc) => !expected.includes(pc) && v > leak);
  return { ok: heard.length > 0 && missing.length === 0 && !leaks, heard, missing };
}

/**
 * Strength of a played fifth above `root`, as a share of the spectrum peak in E2..E6 (0 when the
 * period does not match the root). `periodHz` is the waveform's periodicity (pitchy): a lone string
 * repeats at its own frequency R, while root + fifth (3:2) repeats at R / 2. The root is the lowest
 * octave of `periodHz` at or above E2, and the fifth is the ±1-semitone band around 1.5 × that root.
 * A lone root string has nothing there (its harmonics sit at integer multiples of R; the 3rd one
 * has the fifth's pitch class but lies at 3 ×), so it fails even though its chroma shows a fifth.
 */
export function fifthStrength(
  mags: Float32Array,
  sampleRate: number,
  fftSize: number,
  root: PitchClass,
  periodHz: number,
): number {
  if (!(periodHz > 0) || pcOfHz(periodHz) !== root) return 0;
  const hzPerBin = sampleRate / fftSize;
  let peak = 0;
  const hi = Math.min(mags.length - 1, Math.floor(CHROMA_MAX_HZ / hzPerBin));
  for (let k = Math.ceil(CHROMA_MIN_HZ / hzPerBin); k <= hi; k++) peak = Math.max(peak, mags[k]!);
  if (!(peak > 0)) return 0;
  let r = periodHz;
  while (r < LOWEST_ROOT_HZ) r *= 2;
  const fifth = 1.5 * r;
  let band = 0;
  const k1 = Math.min(mags.length - 1, Math.floor((fifth * SEMITONE) / hzPerBin));
  for (let k = Math.ceil(fifth / SEMITONE / hzPerBin); k <= k1; k++) band = Math.max(band, mags[k]!);
  return band / peak;
}

/**
 * Power-chord check: the chroma check on [root, fifth] plus a fifth actually sounding at 1.5 × the
 * root found from the periodicity (`periodHz`, null when none is clear), so a lone root string
 * (whose 3rd harmonic has the fifth's pitch class) fails.
 */
export function verifyPower(
  chroma: number[],
  mags: Float32Array,
  sampleRate: number,
  fftSize: number,
  pcs: [PitchClass, PitchClass],
  periodHz: number | null,
  o: { presence?: number; leak?: number; fifth?: number } = {},
): { ok: boolean; heard: PitchClass[]; missing: PitchClass[] } {
  const r = verifyChord(chroma, pcs, o);
  const [root, fifth] = pcs;
  if (periodHz !== null && fifthStrength(mags, sampleRate, fftSize, root, periodHz) >= (o.fifth ?? POWER_FIFTH)) return r;
  return {
    ok: false,
    heard: r.heard.filter((pc) => pc !== fifth),
    missing: r.missing.includes(fifth) ? r.missing : [...r.missing, fifth],
  };
}
