import type { Frame } from '../../src/mic/detector';
import { buildFrame, inputLengthFor } from '../../src/mic/frame';
import type { Wav } from './wav';

export const HOP_MS = 50; // ~20 Hz polling like the app

/**
 * Slices a WAV (any rate) into frames the way the app does: every 50 ms, the newest input samples
 * (zero-padded before the start) go through `buildFrame`. `durationMs` loops the audio.
 */
export function framesOf(wav: Wav, durationMs?: number): Frame[] {
  const { samples: src, sampleRate } = wav;
  const totalMs = durationMs ?? (src.length / sampleRate) * 1000;
  const len = inputLengthFor(sampleRate);
  const at = (i: number): number => (i < 0 ? 0 : src[i % src.length]!);
  const frames: Frame[] = [];
  for (let t = HOP_MS; t <= totalMs + 1e-9; t += HOP_MS) {
    const end = Math.round((t / 1000) * sampleRate);
    const buf = new Float32Array(len);
    for (let i = 0; i < len; i++) buf[i] = at(end - len + i);
    frames.push(buildFrame(buf, sampleRate, t));
  }
  return frames;
}

/** Linear-interpolation upsampling (test helper standing in for a device capture rate). */
export function resample(wav: Wav, rate: number): Wav {
  const r = wav.sampleRate / rate;
  const n = Math.floor((wav.samples.length - 1) / r) + 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * r;
    const k = Math.floor(p);
    const a = wav.samples[k]!;
    out[i] = a + ((wav.samples[k + 1] ?? a) - a) * (p - k);
  }
  return { sampleRate: rate, samples: out };
}

/** Pitch-shifts by resampling (like the app's sampler: playbackRate = 2^(semitones/12)), same length. */
export function shift(wav: Wav, semitones: number): Wav {
  const step = 2 ** (semitones / 12);
  const src = wav.samples;
  const out = new Float32Array(src.length);
  for (let i = 0; i < out.length; i++) {
    const p = i * step;
    const k = Math.floor(p);
    if (k + 1 >= src.length) break;
    out[i] = src[k]! + (src[k + 1]! - src[k]!) * (p - k);
  }
  return { sampleRate: wav.sampleRate, samples: out };
}

/** Mixes WAVs of one rate, each delayed by its offset in ms, normalized to -6 dBFS peak. */
export function mix(parts: [Wav, number][]): Wav {
  const sampleRate = parts[0]![0].sampleRate;
  const out = new Float32Array(parts[0]![0].samples.length);
  for (const [w, ms] of parts) {
    const d = Math.round((ms / 1000) * sampleRate);
    for (let i = d; i < out.length; i++) out[i]! += w.samples[i - d] ?? 0;
  }
  const peak = out.reduce((p, s) => Math.max(p, Math.abs(s)), 0) || 1;
  return { sampleRate, samples: out.map((s) => (s / peak) * 0.5) };
}
