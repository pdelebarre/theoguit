import { PitchDetector } from 'pitchy';

/** Frequencies outside this range (below low E, above the guitar's useful range) are rejected. */
export const PITCH_MIN_HZ = 75;
export const PITCH_MAX_HZ = 1400;

const detectors = new Map<number, PitchDetector<Float32Array>>();

/**
 * Raw McLeod periodicity (via pitchy) of a time-domain buffer, any frequency; null when none.
 * For root + fifth (frequency ratio 3:2) this is the common period, an octave below the root.
 */
export function periodicity(buf: Float32Array, sampleRate: number): { freq: number; clarity: number } | null {
  let d = detectors.get(buf.length);
  if (!d) {
    d = PitchDetector.forFloat32Array(buf.length);
    detectors.set(buf.length, d);
  }
  const [freq, clarity] = d.findPitch(buf, sampleRate);
  return freq > 0 && Number.isFinite(freq) && Number.isFinite(clarity) ? { freq, clarity } : null;
}

/** McLeod pitch of a time-domain buffer; null when no pitch in 75–1400 Hz is found. */
export function detectPitch(buf: Float32Array, sampleRate: number): { freq: number; clarity: number } | null {
  const p = periodicity(buf, sampleRate);
  return p && p.freq >= PITCH_MIN_HZ && p.freq <= PITCH_MAX_HZ ? p : null;
}

/** Fractional MIDI number of a frequency (A4 = 440 Hz = 69). */
export function freqToMidi(f: number): number {
  return 69 + 12 * Math.log2(f / 440);
}
