import { PitchDetector } from 'pitchy';

const detectors = new Map<number, PitchDetector<Float32Array>>();

/** McLeod pitch (via pitchy) of a time-domain buffer; null when no periodic pitch is found. */
export function detectPitch(buf: Float32Array, sampleRate: number): { freq: number; clarity: number } | null {
  let d = detectors.get(buf.length);
  if (!d) {
    d = PitchDetector.forFloat32Array(buf.length);
    detectors.set(buf.length, d);
  }
  const [freq, clarity] = d.findPitch(buf, sampleRate);
  if (!Number.isFinite(freq) || freq <= 0 || !Number.isFinite(clarity)) return null;
  return { freq, clarity };
}

/** Fractional MIDI number of a frequency (A4 = 440 Hz = 69). */
export function freqToMidi(f: number): number {
  return 69 + 12 * Math.log2(f / 440);
}
