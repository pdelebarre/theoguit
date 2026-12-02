import type { Frame } from '../../src/mic/detector';
import { magnitudeSpectrum } from './fft';
import type { Wav } from './wav';

export const WINDOW = 4096;
export const HOP = 800; // 50 ms at 16 kHz, ~20 Hz polling like the app
export const FFT_SIZE = 8192;

/**
 * Slices a WAV into analyser-like frames: each frame is the WINDOW samples ending at its hop
 * (zero-padded before the start). `durationMs` loops the audio to cover a longer span.
 */
export function framesOf(wav: Wav, durationMs?: number): Frame[] {
  const { samples: src, sampleRate } = wav;
  const total = durationMs === undefined ? src.length : Math.ceil((durationMs / 1000) * sampleRate);
  const at = (i: number): number => (i < 0 ? 0 : src[i % src.length]!);
  const frames: Frame[] = [];
  for (let end = HOP; end <= total; end += HOP) {
    const samples = new Float32Array(WINDOW);
    let sq = 0;
    for (let i = 0; i < WINDOW; i++) {
      const s = at(end - WINDOW + i);
      samples[i] = s;
      sq += s * s;
    }
    frames.push({
      time: (end / sampleRate) * 1000,
      samples,
      spectrum: magnitudeSpectrum(samples, FFT_SIZE),
      sampleRate,
      fftSize: FFT_SIZE,
      rms: Math.sqrt(sq / WINDOW),
    });
  }
  return frames;
}
