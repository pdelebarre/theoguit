import type { Frame } from './detector';
import { magnitudeSpectrum } from './fft';

/** Analysis rate, window and FFT size shared by the app and the fixture tests. */
export const FRAME_RATE = 16000;
export const FRAME_WINDOW = 4096;
export const FRAME_FFT_SIZE = 8192;

const CUTOFF_HZ = 7000; // anti-alias low-pass before decimating to 16 kHz
const HALF_WIDTH_OUT = 16; // kernel half-width, in output (16 kHz) samples
const TABLE_RES = 64; // kernel table points per input sample

interface Kernel { ratio: number; half: number; table: Float64Array }
const kernels = new Map<number, Kernel>();

/** Blackman-windowed sinc low-pass for `inputRate`, tabulated (x in input samples). */
function kernelFor(inputRate: number): Kernel {
  let k = kernels.get(inputRate);
  if (k) return k;
  const ratio = inputRate / FRAME_RATE;
  const half = Math.ceil(HALF_WIDTH_OUT * ratio);
  const fc = CUTOFF_HZ / inputRate; // cycles per input sample
  const table = new Float64Array(half * TABLE_RES + 2);
  for (let i = 0; i < table.length; i++) {
    const x = i / TABLE_RES;
    if (x >= half) continue;
    const sinc = x === 0 ? 1 : Math.sin(2 * Math.PI * fc * x) / (2 * Math.PI * fc * x);
    const t = x / half; // 0..1 → Blackman (centered)
    const w = 0.42 + 0.5 * Math.cos(Math.PI * t) + 0.08 * Math.cos(2 * Math.PI * t);
    table[i] = 2 * fc * sinc * w;
  }
  k = { ratio, half, table };
  kernels.set(inputRate, k);
  return k;
}

/** Input samples `buildFrame` reads at `inputRate` (older samples are ignored; fewer are zero-padded). */
export function inputLengthFor(inputRate: number): number {
  if (inputRate === FRAME_RATE) return FRAME_WINDOW;
  const { ratio, half } = kernelFor(inputRate);
  return Math.ceil((FRAME_WINDOW - 1) * ratio) + 2 * half + 1;
}

/** The latest FRAME_WINDOW samples of `samples`, low-passed and resampled to 16 kHz. */
function decimate(samples: Float32Array, inputRate: number): Float32Array {
  const out = new Float32Array(FRAME_WINDOW);
  const L = samples.length;
  if (inputRate === FRAME_RATE) {
    const n = Math.min(L, FRAME_WINDOW);
    out.set(samples.subarray(L - n), FRAME_WINDOW - n);
    return out;
  }
  const { ratio, half, table } = kernelFor(inputRate);
  const last = L - 1 - half; // keep the kernel inside the buffer on the newest side
  for (let j = 0; j < FRAME_WINDOW; j++) {
    const p = last - (FRAME_WINDOW - 1 - j) * ratio;
    const k0 = Math.max(0, Math.ceil(p - half));
    const k1 = Math.min(L - 1, Math.floor(p + half));
    let acc = 0;
    for (let k = k0; k <= k1; k++) {
      const pos = Math.abs(p - k) * TABLE_RES;
      const i = Math.floor(pos);
      const a = table[i]!;
      acc += samples[k]! * (a + (table[i + 1]! - a) * (pos - i));
    }
    out[j] = acc;
  }
  return out;
}

/**
 * Builds a detector frame from the newest time-domain samples at the device rate: resamples to
 * 16 kHz, keeps the latest 4096 samples, and computes rms plus the magnitudes of a Hann-windowed
 * FFT zero-padded to 8192. Tests build their frames with this same function.
 */
export function buildFrame(samples: Float32Array, inputRate: number, timeMs: number): Frame {
  const window = decimate(samples, inputRate);
  let sq = 0;
  for (let i = 0; i < window.length; i++) sq += window[i]! * window[i]!;
  return {
    time: timeMs,
    samples: window,
    spectrum: magnitudeSpectrum(window, FRAME_FFT_SIZE),
    sampleRate: FRAME_RATE,
    fftSize: FRAME_FFT_SIZE,
    rms: Math.sqrt(sq / window.length),
  };
}
