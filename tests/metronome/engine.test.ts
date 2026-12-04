import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createMetronomeEngine, type ToneLike } from '../../src/metronome/engine';
import type { Band } from '../../src/metronome/band';
import { findStyle } from '../../src/metronome/styles';
import type { Meter } from '../../src/metronome/logic';

interface Click {
  freq: number;
  time: number;
  velocity: number;
  /** Still waiting to sound when its synth was disposed (so it never played). */
  cancelled: boolean;
}

/** Tone.now() runs ahead of the context's currentTime by Tone's own lookAhead (0.1 s by default). */
const TONE_LOOKAHEAD = 0.1;

/**
 * A fake Tone: an audio clock we move by hand (`immediate()` = currentTime, `now()` = currentTime +
 * Tone's lookAhead, like the real one), and synths that record what they were asked to play.
 */
function fakeTone(opts: { startRejects?: boolean } = {}) {
  let t = 5;
  const clicks: Click[] = [];
  const synths: { disposed: boolean; releases: number[]; releasedBeforeDispose: boolean }[] = [];
  const ctx = { state: 'suspended' };
  const start = vi.fn(() => {
    if (opts.startRejects) return Promise.reject(new Error('blocked'));
    ctx.state = 'running';
    return Promise.resolve();
  });
  class Synth {
    disposed = false;
    releases: number[] = [];
    releasedBeforeDispose = false;
    mine: Click[] = [];
    constructor() {
      synths.push(this);
    }
    toDestination() {
      return this;
    }
    triggerAttackRelease(freq: number, _dur: number, time: number, velocity: number) {
      if (this.disposed) throw new Error('used after dispose');
      const c = { freq, time, velocity, cancelled: false };
      clicks.push(c);
      this.mine.push(c);
      return this;
    }
    triggerRelease(time: number) {
      this.releases.push(time);
      return this;
    }
    dispose() {
      this.releasedBeforeDispose = this.releases.length > 0;
      // anything not yet sounding is dropped with the synth
      for (const c of this.mine) if (c.time > t) c.cancelled = true;
      this.disposed = true;
      return this;
    }
  }
  const tone: ToneLike = {
    now: () => t + TONE_LOOKAHEAD,
    immediate: () => t,
    start,
    getContext: () => ctx,
    Synth: Synth as unknown as ToneLike['Synth'],
  };
  return {
    tone,
    clicks,
    synths,
    start,
    ctx,
    /** Tone.now(): the earliest time Tone itself would schedule at. */
    get now() {
      return t + TONE_LOOKAHEAD;
    },
    /** The context's currentTime: what is being heard right now. */
    get heard() {
      return t;
    },
    /** Moves only the audio clock, as when the main thread is frozen. */
    jump(seconds: number) {
      t += seconds;
    },
    /** Moves the audio clock and the JS timers together, in small steps like a real browser. */
    advance(seconds: number) {
      const steps = Math.round(seconds / 0.005);
      for (let i = 0; i < steps; i++) {
        t += 0.005;
        vi.advanceTimersByTime(5);
      }
    },
  };
}

function intervals(times: number[]): number[] {
  return times.slice(1).map((x, i) => x - times[i]!);
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('metronome engine', () => {
  it('asks iOS to play through the silent switch: audio session "playback" on start', async () => {
    const session = { type: 'auto' };
    Object.defineProperty(navigator, 'audioSession', { configurable: true, value: session });
    try {
      const f = fakeTone();
      const e = createMetronomeEngine({ tone: f.tone });
      await e.start();
      expect(session.type).toBe('playback');
      e.dispose();
    } finally {
      delete (navigator as Navigator & { audioSession?: unknown }).audioSession;
    }
  });

  it('starts the audio context and resolves true', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    expect(await e.start()).toBe(true);
    expect(f.start).toHaveBeenCalledTimes(1);
    expect(f.ctx.state).toBe('running');
    e.dispose();
  });

  it('resolves false when audio cannot start, and schedules nothing', async () => {
    const f = fakeTone({ startRejects: true });
    const e = createMetronomeEngine({ tone: f.tone });
    expect(await e.start()).toBe(false);
    f.advance(2);
    expect(f.clicks).toHaveLength(0);
    e.dispose();
  });

  it('schedules clicks on the audio clock ahead of time, evenly spaced at the tempo', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    e.setBpm(120);
    await e.start();
    const t0 = f.now;
    f.advance(3);
    const times = f.clicks.map((c) => c.time);
    expect(times.length).toBeGreaterThanOrEqual(6);
    expect(times[0]!).toBeGreaterThan(t0); // never in the past
    for (const d of intervals(times)) expect(d).toBeCloseTo(0.5, 9);
    // scheduled ahead (lookahead), but not too far ahead
    const last = times[times.length - 1]!;
    expect(last).toBeGreaterThan(f.now);
    expect(last - f.now).toBeLessThan(0.5);
    e.dispose();
  });

  it.each<[Meter, string[]]>([
    ['2/4', ['strong', 'weak', 'strong', 'weak']],
    ['3/4', ['strong', 'weak', 'weak', 'strong', 'weak', 'weak']],
    ['4/4', ['strong', 'weak', 'weak', 'weak', 'strong', 'weak', 'weak', 'weak']],
    ['6/8', ['strong', 'weak', 'weak', 'medium', 'weak', 'weak', 'strong', 'weak']],
  ])('%s beat sequence and accents', async (meter, expected) => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    e.setMeter(meter);
    e.setBpm(240);
    const beats: [number, string][] = [];
    e.onBeat((b, a) => beats.push([b, a]));
    await e.start();
    f.advance(2.2);
    expect(beats.slice(0, expected.length).map(([, a]) => a)).toEqual(expected);
    const per = Number(meter[0]);
    expect(beats.slice(0, expected.length).map(([b]) => b)).toEqual(expected.map((_, i) => i % per));
    // one click per beat; the strong click is higher and louder than the others
    expect(f.clicks).toHaveLength(beats.length);
    const strong = f.clicks[0]!;
    const weak = f.clicks[1]!;
    expect(strong.freq).toBeGreaterThan(weak.freq);
    expect(strong.velocity).toBeGreaterThan(weak.velocity);
    if (meter === '6/8') {
      const medium = f.clicks[3]!;
      expect(medium.freq).toBeGreaterThan(weak.freq);
      expect(medium.freq).toBeLessThan(strong.freq);
    }
    e.dispose();
  });

  it('onBeat gets the delay until the click is heard', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    const got: { delayMs: number; at: number }[] = [];
    e.onBeat((_b, _a, delayMs) => got.push({ delayMs, at: f.heard }));
    await e.start();
    f.advance(2);
    expect(got).toHaveLength(f.clicks.length);
    got.forEach((g, i) => {
      expect(g.delayMs).toBeGreaterThanOrEqual(0);
      // measured from what is heard now (currentTime), not from Tone.now() which runs 100 ms ahead
      expect(g.at + g.delayMs / 1000).toBeCloseTo(f.clicks[i]!.time, 9);
      expect(g.delayMs).toBeGreaterThanOrEqual(TONE_LOOKAHEAD * 1000 - 1e-6);
    });
    e.dispose();
  });

  it('unsubscribe stops callbacks; a throwing listener does not stop the clicks', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    const cb = vi.fn();
    const off = e.onBeat(cb);
    e.onBeat(() => {
      throw new Error('ui bug');
    });
    await e.start();
    f.advance(1);
    const n = cb.mock.calls.length;
    expect(n).toBeGreaterThan(0);
    off();
    f.advance(1);
    expect(cb).toHaveBeenCalledTimes(n);
    expect(f.clicks.length).toBeGreaterThan(n);
    e.dispose();
  });

  it('a tempo change while running applies from the next beat, with no gap, double or skip', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    e.setBpm(60);
    const beats: number[] = [];
    e.onBeat((b) => beats.push(b));
    await e.start();
    f.advance(2.3); // mid-beat
    const before = f.clicks.length;
    e.setBpm(120);
    f.advance(3);
    const times = f.clicks.map((c) => c.time);
    const d = intervals(times);
    // old interval up to the change, new interval from the first beat after it
    d.slice(0, before - 1).forEach((x) => expect(x).toBeCloseTo(1, 9));
    d.slice(before - 1).forEach((x) => expect(x).toBeCloseTo(0.5, 9));
    // no restart: the bar count just continues
    expect(beats).toEqual(beats.map((_, i) => i % 4));
    // no two clicks at the same time
    expect(new Set(times).size).toBe(times.length);
    e.dispose();
  });

  it('setBpm clamps', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    e.setBpm(1000);
    await e.start();
    f.advance(2);
    intervals(f.clicks.map((c) => c.time)).forEach((x) => expect(x).toBeCloseTo(0.25, 9));
    e.dispose();
  });

  it('a meter change while running restarts the bar at beat 0 on the next beat', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    e.setBpm(60);
    const beats: [number, string][] = [];
    e.onBeat((b, a) => beats.push([b, a]));
    await e.start();
    f.advance(1.5);
    const before = beats.length;
    expect(beats.at(-1)![0]).not.toBe(0);
    e.setMeter('3/4');
    f.advance(4);
    expect(beats.slice(before, before + 4)).toEqual([
      [0, 'strong'],
      [1, 'weak'],
      [2, 'weak'],
      [0, 'strong'],
    ]);
    intervals(f.clicks.map((c) => c.time)).forEach((x) => expect(x).toBeCloseTo(1, 9));
    e.dispose();
  });

  it('stop cancels pending beats and silences clicks already handed to the audio clock', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    const cb = vi.fn();
    e.onBeat(cb);
    await e.start();
    f.advance(1.3);
    const n = f.clicks.length;
    e.stop();
    // the clicks already handed to the audio clock are released, then dropped with the synth
    const pending = f.clicks.filter((c) => c.time > f.heard);
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.every((c) => c.cancelled)).toBe(true);
    expect(f.synths.every((s) => s.disposed && s.releasedBeforeDispose)).toBe(true);
    expect(f.synths[0]!.releases[0]).toBeCloseTo(f.heard, 9);
    f.advance(3);
    expect(f.clicks).toHaveLength(n);
    expect(cb).toHaveBeenCalledTimes(n);
    expect(vi.getTimerCount()).toBe(0);
    e.dispose();
  });

  it('can start again after stop, from beat 0', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    const beats: number[] = [];
    e.onBeat((b) => beats.push(b));
    await e.start();
    f.advance(1.3);
    e.stop();
    beats.length = 0;
    f.advance(1);
    const restartAt = f.now;
    expect(await e.start()).toBe(true);
    f.advance(1);
    expect(beats[0]).toBe(0);
    expect(f.clicks.at(-1)!.time).toBeGreaterThan(restartAt);
    expect(f.start).toHaveBeenCalledTimes(1); // context already running
    e.dispose();
  });

  it('a listener that stops on the first beat leaves no timer and no further beats', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    e.setBpm(240);
    const cb = vi.fn(() => e.stop());
    e.onBeat(cb);
    expect(await e.start()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    f.advance(2);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(f.clicks.filter((c) => !c.cancelled)).toHaveLength(0);
    e.dispose();
  });

  it('a listener that stops mid-run ends the scheduling loop at once', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    e.setBpm(240);
    let n = 0;
    e.onBeat(() => {
      if (++n === 3) e.stop();
    });
    await e.start();
    f.advance(2);
    expect(n).toBe(3);
    expect(f.clicks).toHaveLength(3);
    expect(vi.getTimerCount()).toBe(0);
    e.dispose();
  });

  it('start twice does not double the clicks', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    e.setBpm(120);
    await Promise.all([e.start(), e.start()]);
    await e.start();
    f.advance(3);
    intervals(f.clicks.map((c) => c.time)).forEach((x) => expect(x).toBeCloseTo(0.5, 9));
    e.dispose();
  });

  it('stop during a pending start wins', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    const p = e.start();
    e.stop();
    await p;
    f.advance(2);
    expect(f.clicks).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    e.dispose();
  });

  it('after a long main-thread stall it skips ahead instead of bursting missed clicks', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    e.setBpm(120);
    await e.start();
    f.advance(1);
    const n = f.clicks.length;
    // the audio clock runs on while timers do not fire (e.g. a frozen tab)
    f.jump(5);
    const stalledFrom = f.now;
    f.advance(0.1);
    const late = f.clicks.slice(n);
    expect(late.length).toBeLessThanOrEqual(2);
    late.forEach((c) => expect(c.time).toBeGreaterThanOrEqual(stalledFrom));
    e.dispose();
  });

  it('dispose stops, releases the synth and timers, and ignores later calls', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone });
    const cb = vi.fn();
    e.onBeat(cb);
    await e.start();
    f.advance(1);
    e.dispose();
    expect(f.synths.length).toBeGreaterThan(0);
    expect(f.synths.every((s) => s.disposed && s.releasedBeforeDispose)).toBe(true);
    expect(f.clicks.filter((c) => c.time > f.heard).every((c) => c.cancelled)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    const n = f.clicks.length;
    expect(await e.start()).toBe(false);
    expect(() => {
      e.setBpm(100);
      e.setMeter('3/4');
      e.stop();
      e.dispose();
    }).not.toThrow();
    f.advance(2);
    expect(f.clicks).toHaveLength(n);
    expect(cb).toHaveBeenCalledTimes(n);
  });

  it('module never imports tone statically', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const src = readFileSync(resolve(process.cwd(), 'src/metronome/engine.ts'), 'utf8');
    expect(src).not.toMatch(/^\s*import\s+(?!type\b)[^;]*from\s+['"]tone['"]/m);
    expect(src).toMatch(/import\(\s*['"]tone['"]\s*\)/);
  });
});

describe('backing tracks', () => {
  function fakeBand() {
    const played: { lane: string; time: number; at: number; notes?: number[] }[] = [];
    const disposed: number[] = [];
    const band: Band = {
      play: (e, time) => void played.push({ lane: e.lane, time, at: e.at, notes: e.notes }),
      dispose: (time) => void disposed.push(time),
    };
    return { band, played, disposed };
  }
  const rock = findStyle('rock')!;
  const waltz = findStyle('waltz')!;

  it('a style plays the band, not the click, on the same clock', async () => {
    const f = fakeTone();
    const b = fakeBand();
    const e = createMetronomeEngine({ tone: f.tone, band: () => b.band });
    e.setBpm(120);
    e.setStyle(rock);
    await e.start();
    f.advance(2.1);
    expect(f.clicks).toHaveLength(0);
    const kicks = b.played.filter((p) => p.lane === 'kick').map((p) => p.time);
    // Rock kicks: beat 1, beat 3 and the "and" of 3 — 0.5 s beats.
    expect(intervals(kicks.slice(0, 3)).map((x) => +x.toFixed(3))).toEqual([1, 0.25]);
    // Hats on every eighth.
    const hats = b.played.filter((p) => p.lane === 'hat').map((p) => p.time);
    expect(intervals(hats.slice(0, 4)).every((x) => Math.abs(x - 0.25) < 1e-9)).toBe(true);
    e.dispose();
  });

  it('listeners get the bar number; bars count across the meter', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone, band: () => fakeBand().band });
    const seen: [number, number][] = [];
    e.onBeat((beat, _a, _d, bar) => void seen.push([beat, bar]));
    e.setBpm(240);
    e.setStyle(waltz);
    await e.start();
    f.advance(1.6);
    expect(seen.slice(0, 7)).toEqual([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2]]);
    e.dispose();
  });

  it('a style keeps its own meter: setMeter is ignored until back to the click', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone, band: () => fakeBand().band });
    const beats: number[] = [];
    e.onBeat((beat) => void beats.push(beat));
    e.setBpm(240);
    e.setStyle(waltz);
    e.setMeter('4/4');
    await e.start();
    f.advance(1.1);
    expect(Math.max(...beats)).toBe(2);
    e.setStyle(null);
    e.setMeter('4/4');
    beats.length = 0;
    f.advance(1.1);
    expect(Math.max(...beats)).toBe(3);
    expect(f.clicks.length).toBeGreaterThan(0);
    e.dispose();
  });

  it('changing style starts a new bar from the top of the progression', async () => {
    const f = fakeTone();
    const e = createMetronomeEngine({ tone: f.tone, band: () => fakeBand().band });
    const seen: [number, number][] = [];
    e.onBeat((beat, _a, _d, bar) => void seen.push([beat, bar]));
    e.setBpm(240);
    e.setStyle(rock);
    await e.start();
    f.advance(1.3);
    seen.length = 0;
    e.setStyle(findStyle('pop'));
    f.advance(0.3);
    expect(seen[0]).toEqual([0, 0]);
    e.dispose();
  });

  it('stop releases and frees the band; the next start builds a fresh one', async () => {
    const f = fakeTone();
    const bands: ReturnType<typeof fakeBand>[] = [];
    const e = createMetronomeEngine({ tone: f.tone, band: () => (bands.push(fakeBand()), bands.at(-1)!.band) });
    e.setStyle(rock);
    await e.start();
    f.advance(0.5);
    e.stop();
    expect(bands).toHaveLength(1);
    expect(bands[0]!.disposed).toEqual([f.heard]);
    const before = bands[0]!.played.length;
    f.advance(1);
    expect(bands[0]!.played.length).toBe(before);
    await e.start();
    f.advance(0.5);
    expect(bands).toHaveLength(2);
    e.dispose();
  });

  it('if the band cannot be built, the click plays instead (tried once per start)', async () => {
    const f = fakeTone();
    const make = vi.fn((): Band => {
      throw new Error('no synths');
    });
    const e = createMetronomeEngine({ tone: f.tone, band: make });
    e.setStyle(rock);
    await e.start();
    f.advance(1);
    expect(f.clicks.length).toBeGreaterThan(0);
    expect(make).toHaveBeenCalledTimes(1);
    e.dispose();
  });

  it('back to the click while playing fades the band out at once', async () => {
    const f = fakeTone();
    const b = fakeBand();
    const e = createMetronomeEngine({ tone: f.tone, band: () => b.band });
    e.setStyle(rock);
    await e.start();
    f.advance(0.5);
    e.setStyle(null);
    expect(b.disposed).toEqual([f.heard]);
    const before = b.played.length;
    f.advance(1);
    expect(b.played.length).toBe(before);
    expect(f.clicks.length).toBeGreaterThan(0);
    e.dispose();
  });
});

