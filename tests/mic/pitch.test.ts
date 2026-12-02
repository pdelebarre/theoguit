// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { detectPitch, freqToMidi } from '../../src/mic/pitch';
import { framesOf } from './frames';
import { fixture } from './wav';

const sine = (f: number, sr: number, n = 4096, amp = 0.5): Float32Array =>
  Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / sr));

describe('freqToMidi', () => {
  it('maps A4 = 440 Hz to 69 and C4 to ~60', () => {
    expect(freqToMidi(440)).toBeCloseTo(69, 6);
    expect(freqToMidi(261.6256)).toBeCloseTo(60, 3);
    expect(freqToMidi(82.4069)).toBeCloseTo(40, 3);
  });
});

describe('detectPitch', () => {
  it('finds a pure tone with high clarity', () => {
    const r = detectPitch(sine(196, 16000), 16000);
    expect(r).not.toBeNull();
    expect(r!.freq).toBeCloseTo(196, 0);
    expect(r!.clarity).toBeGreaterThan(0.95);
  });

  it('rejects pitches outside 75–1400 Hz', () => {
    expect(detectPitch(sine(60, 16000), 16000)).toBeNull();
    expect(detectPitch(sine(1600, 16000), 16000)).toBeNull();
    expect(detectPitch(sine(80, 16000), 16000)).not.toBeNull();
  });

  it('returns null for an all-zero buffer', () => {
    expect(detectPitch(new Float32Array(4096), 16000)).toBeNull();
  });

  it.each([
    ['E2', 40],
    ['A2', 45],
    ['G3', 55],
    ['B3', 59],
    ['C4', 60],
    ['E4', 64],
  ])('detects the pitch class of the %s fixture', (name, m) => {
    const frames = framesOf(fixture(`note-${name}`));
    const f = frames[Math.floor(frames.length / 3)]!; // ~0.8 s in, well into the note
    const r = detectPitch(f.samples, f.sampleRate);
    expect(r).not.toBeNull();
    expect((((Math.round(freqToMidi(r!.freq)) - m) % 12) + 12) % 12).toBe(0);
  });
});
