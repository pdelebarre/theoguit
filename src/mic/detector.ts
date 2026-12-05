import type { MicTarget } from '../content/types';
import type { PitchClass } from '../theory';
import { type ChordCheck, chromaFromSpectrum, verifyChord, verifyPower } from './chroma';
import { detectPitch, freqToMidi, periodicity } from './pitch';

// Tuning constants (tuned on tests/fixtures/audio; see tests/mic/detector.test.ts).
/** Minimum pitchy clarity for a note frame to count. */
export const NOTE_CLARITY = 0.95;
export { CHORD_LEAK, CHORD_PRESENCE, POWER_FIFTH, POWER_ODD } from './chroma';
/** Power chords: minimum pitchy clarity of the periodicity used to locate the root. */
export const POWER_CLARITY = 0.9;
export const NOTE_HOLD_MS = 300;
export const CHORD_HOLD_MS = 400;
/** Sustained non-silent, non-correct sound before `close` is reported. */
export const CLOSE_AFTER_MS = 1500;
export const TIMEOUT_MS = 10000;
/** A frame is silent when rms < max(SILENCE_FACTOR × min(calibrated noise rms, MAX_NOISE_RMS), SILENCE_MIN). */
export const SILENCE_FACTOR = 3;
export const SILENCE_MIN = 0.01;
/**
 * Highest room noise a calibration may claim. Mic setup rejects noisier rooms; older or bad saved
 * values are capped here so the silence floor (≤ 0.09) never hides a strummed guitar.
 */
export const MAX_NOISE_RMS = 0.03;

/** The rms below which a frame counts as silence, for a calibrated noise level. */
export function silenceFloor(noiseRms: number): number {
  return Math.max(SILENCE_FACTOR * Math.min(noiseRms, MAX_NOISE_RMS), SILENCE_MIN);
}

export type DetectState =
  | { state: 'listening' }
  | { state: 'correct' }
  /** Not right: expected tones heard / missing, and other tones too strong (never both empty). */
  | { state: 'close'; heard: PitchClass[]; missing: PitchClass[]; extra: PitchClass[] }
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
function judge(target: MicTarget, f: Frame): ChordCheck {
  if (target.kind === 'note') {
    const p = detectPitch(f.samples, f.sampleRate);
    const pc = p && p.clarity >= NOTE_CLARITY ? mod12(Math.round(freqToMidi(p.freq))) : null;
    const ok = pc === target.pc;
    return { ok, heard: ok ? [target.pc] : [], missing: ok ? [] : [target.pc], extra: pc === null || ok ? [] : [pc] };
  }
  const chroma = chromaFromSpectrum(f.spectrum, f.sampleRate, f.fftSize);
  if (target.kind === 'chord') return verifyChord(chroma, target.pcs);
  return verifyPower(chroma, f.spectrum, f.sampleRate, f.fftSize, target.pcs, () => {
    const p = periodicity(f.samples, f.sampleRate);
    return p && p.clarity >= POWER_CLARITY ? p.freq : null;
  });
}

/**
 * State machine over analyser frames: `correct` once the target matches continuously for the hold
 * time (latched); `close` once non-silent sound has lasted CLOSE_AFTER_MS without being correct
 * (`opts.closeAfterMs` / `opts.timeoutMs` override the times: the games use a shorter close time and no timeout) (heard/missing from the latest non-matching sounding frame; it then stays the answer, updated by later sounding frames, until
 * `correct` or `timeout`); `timeout` (latched) TIMEOUT_MS after the first frame without a correct answer.
 */
export function createDetector(
  target: MicTarget,
  calib: { noiseRms: number },
  opts: { closeAfterMs?: number; timeoutMs?: number } = {},
): { push(f: Frame): DetectState } {
  const closeAfter = opts.closeAfterMs ?? CLOSE_AFTER_MS;
  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;
  const silenceRms = silenceFloor(calib.noiseRms);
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
        matchSince = v.ok ? (matchSince ?? f.time) : null;
        if (matchSince !== null && f.time - matchSince >= holdMs) return (done = { state: 'correct' });
        if (f.time - start >= timeoutMs) return (done = { state: 'timeout' });
        if (!v.ok && (v.missing.length > 0 || v.extra.length > 0) && f.time - soundSince >= closeAfter) {
          close = { state: 'close', heard: v.heard, missing: v.missing, extra: v.extra };
        }
        return close ?? { state: 'listening' };
      }
      if (f.time - start >= timeoutMs) return (done = { state: 'timeout' });
      return close ?? { state: 'listening' };
    },
  };
}
