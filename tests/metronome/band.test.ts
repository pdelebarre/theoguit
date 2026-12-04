import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createToneBand, type BandTone } from '../../src/metronome/band';
import type { BandEvent } from '../../src/metronome/styles';

/** Fake Tone: every instrument records its class, options, calls and whether it was freed. */
function fakeTone(opts: { failing?: string } = {}) {
  const made: { kind: string; options: Record<string, unknown>; calls: unknown[][]; connected: unknown; disposed: boolean }[] = [];
  const out = { ramps: [] as unknown[][], disposed: false };
  const ctor = (kind: string) =>
    class {
      rec = { kind, options: {} as Record<string, unknown>, calls: [] as unknown[][], connected: null as unknown, disposed: false };
      constructor(a?: unknown, b?: unknown) {
        if (opts.failing === kind) throw new Error('cannot build');
        this.rec.options = ((kind === 'PolySynth' ? b : a) ?? {}) as Record<string, unknown>;
        made.push(this.rec);
      }
      triggerAttackRelease(...args: unknown[]) {
        this.rec.calls.push(args);
        return this;
      }
      connect(d: unknown) {
        this.rec.connected = d;
        return this;
      }
      dispose() {
        this.rec.disposed = true;
      }
    };
  class Gain {
    gain = { rampTo: (...a: unknown[]) => void out.ramps.push(a) };
    toDestination() {
      return this;
    }
    dispose() {
      out.disposed = true;
    }
  }
  const t = {
    MembraneSynth: ctor('MembraneSynth'),
    NoiseSynth: ctor('NoiseSynth'),
    MetalSynth: ctor('MetalSynth'),
    MonoSynth: ctor('MonoSynth'),
    PolySynth: ctor('PolySynth'),
    Synth: ctor('Synth'),
    Gain,
  } as unknown as BandTone;
  return { t, made, out };
}

const ev = (lane: BandEvent['lane'], notes?: number[]): BandEvent => ({ lane, at: 0, len: 1, velocity: 0.7, notes });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the band (Tone instruments)', () => {
  it('builds nothing until a lane plays, then each lane once', () => {
    const f = fakeTone();
    const band = createToneBand(f.t);
    expect(f.made).toHaveLength(0);
    band.play(ev('kick'), 1, 0.5);
    band.play(ev('kick'), 1.5, 0.5);
    expect(f.made.map((m) => m.kind)).toEqual(['MembraneSynth']);
    expect(f.made[0]!.calls).toEqual([[70, 0.2, 1, 0.7], [70, 0.2, 1.5, 0.7]]);
  });

  it('each lane calls its synth with the right arguments', () => {
    const f = fakeTone();
    const band = createToneBand(f.t);
    band.play(ev('snare'), 2, 0.5);
    band.play(ev('hat'), 2, 0.5);
    band.play(ev('bass', [45]), 2, 0.5); // A2 = 110 Hz
    band.play(ev('keys', [57, 61, 64]), 2, 0.5);
    const by = (k: string) => f.made.find((m) => m.kind === k)!;
    expect(by('NoiseSynth').calls[0]).toEqual([0.5, 2, 0.7]);
    expect(by('MetalSynth').calls[0]).toEqual([260, 0.5, 2, 0.7]);
    expect(by('MonoSynth').calls[0]![0]).toBeCloseTo(110);
    const chord = by('PolySynth').calls[0]![0] as number[];
    expect(chord.map((x) => Math.round(x))).toEqual([220, 277, 330]);
    for (const m of f.made) expect(m.connected).not.toBeNull();
  });

  it('kick and bass are pitched for phone speakers: kick at 70 Hz, bass roots from E2', () => {
    const f = fakeTone();
    const band = createToneBand(f.t);
    band.play(ev('kick'), 0, 0.5);
    band.play(ev('bass', [40]), 0, 0.5);
    expect(f.made[0]!.calls[0]![0]).toBe(70);
    expect(f.made[1]!.calls[0]![0]).toBeCloseTo(82.4, 1);
  });

  it('a lane that cannot be built is left out; the others play', () => {
    const f = fakeTone({ failing: 'MetalSynth' });
    const band = createToneBand(f.t);
    expect(() => band.play(ev('hat'), 0, 0.5)).not.toThrow();
    band.play(ev('kick'), 0, 0.5);
    expect(f.made.map((m) => m.kind)).toEqual(['MembraneSynth']);
  });

  it('dispose fades out from the given time, frees everything after the fade, and plays nothing more', () => {
    const f = fakeTone();
    const band = createToneBand(f.t);
    band.play(ev('kick'), 0, 0.5);
    band.play(ev('keys', [60]), 0, 0.5);
    band.dispose(3);
    expect(f.out.ramps).toEqual([[0, 0.04, 3]]);
    expect(f.made.every((m) => !m.disposed)).toBe(true); // not cut at once: no pop
    band.play(ev('kick'), 4, 0.5);
    expect(f.made[0]!.calls).toHaveLength(1);
    vi.advanceTimersByTime(250);
    expect(f.made.every((m) => m.disposed)).toBe(true);
    expect(f.out.disposed).toBe(true);
  });
});
