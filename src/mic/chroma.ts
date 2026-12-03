import type { PitchClass } from '../theory';

/** Guitar range considered by the chroma: E2..E6. */
export const CHROMA_MIN_HZ = 82;
export const CHROMA_MAX_HZ = 1319;

// Tuning constants (re-exported by detector.ts; tuned on tests/fixtures/audio).
/** Chord tone must reach this share of the strongest chroma bin. */
export const CHORD_PRESENCE = 0.2;
/** Non-chord pitch classes must stay at or below this share of the strongest bin. */
export const CHORD_LEAK = 0.35;
/** Power chords: the band at 1.5 × the root must reach this share of the spectrum peak. */
export const POWER_FIFTH = 0.1;
/** Power chords: odd partials (P, 5P, 7P) of the period P below this share of 2P/3P mean root = 2P. */
export const POWER_ODD = 0.02;

const SEMITONE = 2 ** (1 / 12);
const HALF_SEMITONE = 2 ** (1 / 24);
/** Lowest guitar root considered (E2 minus a semitone). */
const LOWEST_ROOT_HZ = 82.41 / SEMITONE;
const pcOfHz = (hz: number): PitchClass => ((Math.round(69 + 12 * Math.log2(hz / 440)) % 12) + 12) % 12;

/**
 * 12-bin chroma (C = 0) from linear FFT magnitudes: each spectral peak (local maximum, frequency
 * refined by parabolic interpolation) between E2 and E6 (± half a semitone) adds its magnitude to its
 * nearest pitch class; harmonics fold onto their own pitch class. Counting peaks rather than every
 * bin keeps a low partial's window main lobe from spilling into the neighbouring pitch class when
 * the guitar is slightly out of tune. Max-normalized; all zeros when there is no energy in range.
 */
export function chromaFromSpectrum(mags: Float32Array, sampleRate: number, fftSize: number): number[] {
  const chroma = new Array<number>(12).fill(0);
  const hzPerBin = sampleRate / fftSize;
  const lo = CHROMA_MIN_HZ / HALF_SEMITONE;
  const hi = CHROMA_MAX_HZ * HALF_SEMITONE;
  const k0 = Math.max(1, Math.floor(lo / hzPerBin) - 1);
  const k1 = Math.min(mags.length - 2, Math.ceil(hi / hzPerBin) + 1);
  for (let k = k0; k <= k1; k++) {
    const m = mags[k]!;
    const a = mags[k - 1]!;
    const b = mags[k + 1]!;
    if (!(m > 0) || m <= a || m < b) continue; // spectral peaks only
    const den = a - 2 * m + b;
    const hz = (k + (den < 0 ? (0.5 * (a - b)) / den : 0)) * hzPerBin; // parabolic refinement
    if (hz < lo || hz > hi) continue;
    chroma[pcOfHz(hz)]! += m;
  }
  const max = Math.max(...chroma);
  return max > 0 ? chroma.map((v) => v / max) : chroma;
}

export interface ChordCheck {
  ok: boolean;
  /** Expected pitch classes that are present. */
  heard: PitchClass[];
  /** Expected pitch classes that are absent. */
  missing: PitchClass[];
  /** Non-chord pitch classes that are too strong. */
  extra: PitchClass[];
}

/**
 * Chord check on a normalized chroma: every expected pitch class must reach `presence` and every
 * other pitch class must stay at or below `leak`. `heard`/`missing` split the expected pitch classes;
 * `extra` lists the other pitch classes above `leak`.
 */
export function verifyChord(chroma: number[], expected: PitchClass[], o: { presence?: number; leak?: number } = {}): ChordCheck {
  const { presence = CHORD_PRESENCE, leak = CHORD_LEAK } = o;
  const heard = expected.filter((pc) => (chroma[pc] ?? 0) >= presence);
  const missing = expected.filter((pc) => (chroma[pc] ?? 0) < presence);
  const extra: PitchClass[] = [];
  chroma.forEach((v, pc) => {
    if (!expected.includes(pc) && v > leak) extra.push(pc);
  });
  return { ok: heard.length > 0 && missing.length === 0 && extra.length === 0, heard, missing, extra };
}

/**
 * Strength of a played fifth above `root`, as a share of the spectrum peak in E2..E6 (0 when the
 * period does not match the root). `periodHz` (P) is the waveform's periodicity from pitchy.
 * - A lone string at P has partials at every multiple of P, including the odd ones P, 5P, 7P.
 * - Root + fifth (3:2) with root 2P also repeats at P, but has partials only at multiples of 2P and
 *   3P: nothing at P, 5P, 7P.
 * So when P is below the guitar's range, or the odd partials are weak (< POWER_ODD × the stronger of
 * 2P and 3P), the root is 2P and the fifth is the band around 3P; otherwise the root is P itself and
 * the fifth is the band around 1.5P (empty for a lone string, whose 3rd harmonic lies at 3P).
 * Bands are ±1 semitone wide.
 */
export function fifthStrength(
  mags: Float32Array,
  sampleRate: number,
  fftSize: number,
  root: PitchClass,
  periodHz: number,
  o: { odd?: number } = {},
): number {
  if (!(periodHz > 0) || pcOfHz(periodHz) !== root) return 0;
  const hzPerBin = sampleRate / fftSize;
  const band = (hz: number): number => {
    let b = 0;
    const k1 = Math.min(mags.length - 1, Math.floor((hz * SEMITONE) / hzPerBin));
    for (let k = Math.max(1, Math.ceil(hz / SEMITONE / hzPerBin)); k <= k1; k++) b = Math.max(b, mags[k]!);
    return b;
  };
  let peak = 0;
  const hi = Math.min(mags.length - 1, Math.floor(CHROMA_MAX_HZ / hzPerBin));
  for (let k = Math.ceil(CHROMA_MIN_HZ / hzPerBin); k <= hi; k++) peak = Math.max(peak, mags[k]!);
  if (!(peak > 0)) return 0;
  let p = periodHz;
  while (2 * p < LOWEST_ROOT_HZ) p *= 2; // pitchy reported a sub-octave of the chord period
  const odd = Math.max(band(p), band(5 * p), band(7 * p));
  const even = Math.max(band(2 * p), band(3 * p));
  const chordLike = p < LOWEST_ROOT_HZ || odd < (o.odd ?? POWER_ODD) * even;
  return band(chordLike ? 3 * p : 1.5 * p) / peak;
}

/**
 * Power-chord check on [root, fifth]:
 * - chroma: both present; other pitch classes at most `leak`, except root + 2 semitones (the 3rd
 *   harmonic of the fifth string, always strong in a real power chord);
 * - then a fifth actually sounding above the root found from the periodicity, so a lone root
 *   string (whose 3rd harmonic has the fifth's pitch class) fails and reports the fifth missing.
 * `period` (pitchy periodicity in Hz, null when unclear) is only called when the chroma passes.
 */
export function verifyPower(
  chroma: number[],
  mags: Float32Array,
  sampleRate: number,
  fftSize: number,
  pcs: [PitchClass, PitchClass],
  period: () => number | null,
  o: { presence?: number; leak?: number; fifth?: number; odd?: number } = {},
): ChordCheck {
  const [root, fifth] = pcs;
  const ninth = (root + 2) % 12;
  const c = verifyChord(chroma.map((v, pc) => (pc === ninth ? Math.min(v, o.leak ?? CHORD_LEAK) : v)), pcs, o);
  if (!c.ok) return c;
  const p = period();
  if (p !== null && fifthStrength(mags, sampleRate, fftSize, root, p, o) >= (o.fifth ?? POWER_FIFTH)) return c;
  return { ok: false, heard: [root], missing: [fifth], extra: [] };
}
