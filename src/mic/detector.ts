import type { MicTarget } from '../content/types';
import type { PitchClass } from '../theory';
import { chromaFromSpectrum, verifyChord, verifyPower } from './chroma';
import { detectPitch, freqToMidi, periodicity } from './pitch';

// Tuning constants (tuned on tests/fixtures/audio; see tests/mic/detector.test.ts).
/** Minimum pitchy clarity for a note frame to count. */
export const NOTE_CLARITY = 0.95;
export { CHORD_LEAK, CHORD_PRESENCE, POWER_FIFTH } from './chroma';
/** Power chords: minimum pitchy clarity of the periodicity used to locate the root. */
export const POWER_CLARITY = 0.9;
export const NOTE_HOLD_MS = 300;
export const CHORD_HOLD_MS = 400;
/** Sustained non-silent, non-correct sound before `close` is reported. */
export const CLOSE_AFTER_MS = 1500;
export const TIMEOUT_MS = 10000;
/** A frame is silent when rms < max(SILENCE_FACTOR × calibrated noise rms, SILENCE_MIN). */
export const SILENCE_FACTOR = 3;
export const SILENCE_MIN = 0.01;

export type DetectState =
  | { state: 'listening' }
  | { state: 'correct' }
  | { state: 'close'; heard: PitchClass[]; missing: PitchClass[] }
  | { state: 'timeout' };

/** One poll at 16 kHz, made by `buildFrame` (frame.ts): time-domain samples + linear FFT magnitudes (fftSize / 2 bins). `time` in ms. */
export interface Frame {
  time: number;
  samples: Float32Array;
  spectrum: Float32Array;
  sampleRate: number;
  fftSize: number;
  rms: number;
}

const mod12 = (n: number): number => ((n % 12) + 12) % 12;

/** Per-frame verdict: does this frame match the target, and what was heard/missing. */
function judge(target: MicTarget, f: Frame): { match: boolean; heard: PitchClass[]; missing: PitchClass[] } {
  if (target.kind === 'note') {
    const p = detectPitch(f.samples, f.sampleRate);
    const pc = p && p.clarity >= NOTE_CLARITY ? mod12(Math.round(freqToMidi(p.freq))) : null;
    const match = pc === target.pc;
    return { match, heard: pc === null ? [] : [pc], missing: match ? [] : [target.pc] };
  }
  const chroma = chromaFromSpectrum(f.spectrum, f.sampleRate, f.fftSize);
  let r;
  if (target.kind === 'power') {
    const p = periodicity(f.samples, f.sampleRate);
    const period = p && p.clarity >= POWER_CLARITY ? p.freq : null;
    r = verifyPower(chroma, f.spectrum, f.sampleRate, f.fftSize, target.pcs, period);
  } else {
    r = verifyChord(chroma, target.pcs);
  }
  return { match: r.ok, heard: r.heard, missing: r.missing };
}

/**
 * State machine over analyser frames: `correct` once the target matches continuously for the hold
 * time (latched); `close` once non-silent sound has lasted CLOSE_AFTER_MS without being correct
 * (heard/missing from the latest non-matching sounding frame; it then stays the answer, updated by later sounding frames, until
 * `correct` or `timeout`); `timeout` (latched) TIMEOUT_MS after the first frame without a correct answer.
 */
export function createDetector(target: MicTarget, calib: { noiseRms: number }): { push(f: Frame): DetectState } {
  const silenceRms = Math.max(SILENCE_FACTOR * calib.noiseRms, SILENCE_MIN);
  const holdMs = target.kind === 'note' ? NOTE_HOLD_MS : CHORD_HOLD_MS;
  let start: number | null = null;
  let done: DetectState | null = null;
  let soundSince: number | null = null;
  let matchSince: number | null = null;
  let close: DetectState | null = null;

  return {
    push(f) {
      if (done) return done;
      start ??= f.time;
      if (f.rms < silenceRms) {
        soundSince = null;
        matchSince = null;
      } else {
        soundSince ??= f.time;
        const v = judge(target, f);
        matchSince = v.match ? (matchSince ?? f.time) : null;
        if (matchSince !== null && f.time - matchSince >= holdMs) return (done = { state: 'correct' });
        if (f.time - start >= TIMEOUT_MS) return (done = { state: 'timeout' });
        if (!v.match && f.time - soundSince >= CLOSE_AFTER_MS) close = { state: 'close', heard: v.heard, missing: v.missing };
        return close ?? { state: 'listening' };
      }
      if (f.time - start >= TIMEOUT_MS) return (done = { state: 'timeout' });
      return close ?? { state: 'listening' };
    },
  };
}
