// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildFrame, FRAME_FFT_SIZE, FRAME_RATE, FRAME_WINDOW, inputLengthFor } from '../../src/mic/frame';

const sine = (hz: number, rate: number, n: number): Float32Array =>
  Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));
const peakHz = (spectrum: Float32Array): number => {
  let k = 0;
  for (let i = 1; i < spectrum.length; i++) if (spectrum[i]! > spectrum[k]!) k = i;
  return (k * FRAME_RATE) / FRAME_FFT_SIZE;
};

describe('buildFrame', () => {
  it('passes 16 kHz input through: latest 4096 samples, 8192-point spectrum, rms', () => {
    const f = buildFrame(sine(440, 16000, 6000), 16000, 1234);
    expect(f).toMatchObject({ time: 1234, sampleRate: FRAME_RATE, fftSize: FRAME_FFT_SIZE });
    expect(f.samples).toHaveLength(FRAME_WINDOW);
    expect(f.spectrum).toHaveLength(FRAME_FFT_SIZE / 2);
    expect(f.rms).toBeCloseTo(0.5 / Math.SQRT2, 2);
    expect(Math.abs(peakHz(f.spectrum) - 440)).toBeLessThan(2);
  });

  it('zero-pads short input at the start', () => {
    const f = buildFrame(new Float32Array(100).fill(1), 16000, 0);
    expect(f.samples[0]).toBe(0);
    expect(f.samples[FRAME_WINDOW - 1]).toBe(1);
  });

  it.each([48000, 44100])('resamples %i Hz input to 16 kHz', (rate) => {
    const len = inputLengthFor(rate);
    expect(len).toBeGreaterThan(FRAME_WINDOW * (rate / FRAME_RATE));
    for (const hz of [82.41, 440, 1318.5]) {
      const f = buildFrame(sine(hz, rate, len), rate, 0);
      expect(Math.abs(peakHz(f.spectrum) - hz)).toBeLessThan(2);
      expect(f.rms).toBeCloseTo(0.5 / Math.SQRT2, 2);
    }
  });

  it.each([48000, 44100])('removes content above 8 kHz at %i Hz instead of aliasing it', (rate) => {
    const len = inputLengthFor(rate);
    const f = buildFrame(sine(12000, rate, len), rate, 0); // would alias to 4 kHz
    expect(f.rms).toBeLessThan(0.01);
  });
});
