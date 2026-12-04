import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Note } from '../../src/theory';

const h = vi.hoisted(() => ({
  start: vi.fn(),
  sampler: { triggerAttackRelease: vi.fn(), toDestination: vi.fn() },
  synth: { triggerAttackRelease: vi.fn(), toDestination: vi.fn() },
  samplerCtor: vi.fn(),
  ctx: { state: 'suspended' as string },
}));

vi.mock('tone', () => ({
  start: h.start,
  getContext: () => h.ctx,
  now: () => 10,
  Sampler: function (opts: { onload?: () => void }) {
    h.samplerCtor(opts);
    queueMicrotask(() => opts.onload?.());
    return h.sampler;
  },
  Synth: function () {
    return h.synth;
  },
}));

import { createToneEngine, createSilentEngine } from '../../src/audio/engine';

const n = (letter: Note['letter'], acc: Note['acc'], octave: number): Note => ({ letter, acc, octave });

beforeEach(() => {
  vi.clearAllMocks();
  h.ctx.state = 'suspended';
  h.start.mockImplementation(() => {
    h.ctx.state = 'running';
    return Promise.resolve();
  });
  h.sampler.toDestination.mockReturnValue(h.sampler);
  h.synth.toDestination.mockReturnValue(h.synth);
});

describe('tone engine', () => {
  it('asks iOS to play through the silent switch: audio session "playback" on ensureStarted and play', async () => {
    const session = { type: 'auto' };
    Object.defineProperty(navigator, 'audioSession', { configurable: true, value: session });
    try {
      const e = createToneEngine();
      await e.ensureStarted();
      expect(session.type).toBe('playback');
      session.type = 'auto';
      await e.play({ type: 'note', note: n('C', 0, 4) });
      expect(session.type).toBe('playback');
    } finally {
      delete (navigator as Navigator & { audioSession?: unknown }).audioSession;
    }
  });

  it('ensureStarted resolves true and starts the context once', async () => {
    const e = createToneEngine();
    expect(await e.ensureStarted()).toBe(true);
    expect(await e.ensureStarted()).toBe(true);
    expect(h.start).toHaveBeenCalledTimes(1);
    expect(h.samplerCtor).toHaveBeenCalledTimes(1);
  });

  it('resolves false when Tone.start rejects, and play() then does not throw', async () => {
    h.start.mockRejectedValue(new Error('blocked'));
    const e = createToneEngine();
    expect(await e.ensureStarted()).toBe(false);
    await expect(e.play({ type: 'note', note: n('C', 0, 4) })).resolves.toBe(false);
    expect(h.sampler.triggerAttackRelease).not.toHaveBeenCalled();
  });

  it('retries starting after a failure', async () => {
    h.start.mockRejectedValueOnce(new Error('blocked'));
    const e = createToneEngine();
    expect(await e.ensureStarted()).toBe(false);
    expect(await e.ensureStarted()).toBe(true);
    expect(h.start).toHaveBeenCalledTimes(2);
  });

  it('plays a single note at the right frequency', async () => {
    const e = createToneEngine();
    await e.play({ type: 'note', note: n('A', 0, 4) });
    expect(h.sampler.triggerAttackRelease).toHaveBeenCalledTimes(1);
    expect(h.sampler.triggerAttackRelease.mock.calls[0]![0]).toBeCloseTo(440, 5);
  });

  it('handles double sharps via midi frequency', async () => {
    const e = createToneEngine();
    await e.play({ type: 'note', note: n('F', 2, 3) }); // = G3
    expect(h.sampler.triggerAttackRelease.mock.calls[0]![0]).toBeCloseTo(196, 0);
  });

  it('strums chords low to high at 30 ms per string', async () => {
    const e = createToneEngine();
    await e.play({ type: 'chord', notes: [n('E', 0, 2), n('A', 0, 2), n('D', 0, 3)] });
    const times = h.sampler.triggerAttackRelease.mock.calls.map((c) => c[2] as number);
    expect(times[0]).toBeCloseTo(10, 5);
    expect(times[1]).toBeCloseTo(10.03, 5);
    expect(times[2]).toBeCloseTo(10.06, 5);
  });

  it('plays sequences 500 ms apart', async () => {
    const e = createToneEngine();
    await e.play({ type: 'notes-seq', notes: [n('C', 0, 4), n('D', 0, 4)] });
    const times = h.sampler.triggerAttackRelease.mock.calls.map((c) => c[2] as number);
    expect(times[1]! - times[0]!).toBeCloseTo(0.5, 5);
  });

  it('mute silences sound effects only: an explicit play() still plays', async () => {
    const e = createToneEngine();
    await e.ensureStarted();
    e.setMuted(true);
    expect(await e.play({ type: 'note', note: n('C', 0, 4) })).toBe(true);
    e.sfx('correct');
    expect(h.sampler.triggerAttackRelease).toHaveBeenCalledTimes(1);
    expect(h.synth.triggerAttackRelease).not.toHaveBeenCalled();
  });

  it('play() resolves false when audio cannot start', async () => {
    h.start.mockRejectedValue(new Error('blocked'));
    const e = createToneEngine();
    expect(await e.play({ type: 'note', note: n('C', 0, 4) })).toBe(false);
  });

  it('suspended context: play() calls start() again, synchronously within the gesture', async () => {
    const e = createToneEngine();
    expect(await e.ensureStarted()).toBe(true);
    expect(h.start).toHaveBeenCalledTimes(1);
    h.ctx.state = 'suspended'; // e.g. iOS after the app was backgrounded
    const p = e.play({ type: 'note', note: n('C', 0, 4) });
    expect(h.start).toHaveBeenCalledTimes(2); // before any await
    expect(await p).toBe(true);
    expect(h.sampler.triggerAttackRelease).toHaveBeenCalledTimes(1);
  });

  it('a running context is not restarted', async () => {
    const e = createToneEngine();
    await e.ensureStarted();
    await e.play({ type: 'note', note: n('C', 0, 4) });
    await e.ensureStarted();
    expect(h.start).toHaveBeenCalledTimes(1);
  });

  it('loads Tone eagerly at creation, so the first gesture starts the context synchronously', async () => {
    const e = createToneEngine();
    await new Promise((r) => setTimeout(r, 0)); // let the eager import settle
    expect(h.start).not.toHaveBeenCalled();
    const p = e.ensureStarted();
    expect(h.start).toHaveBeenCalledTimes(1);
    expect(await p).toBe(true);
  });

  it('sfx uses the synth once started', async () => {
    const e = createToneEngine();
    await e.ensureStarted();
    e.sfx('wrong');
    expect(h.synth.triggerAttackRelease).toHaveBeenCalled();
  });

  it('sfx before start is a silent no-op', () => {
    const e = createToneEngine();
    expect(() => e.sfx('complete')).not.toThrow();
  });
});

describe('silent engine', () => {
  it('does nothing and never throws', async () => {
    const e = createSilentEngine();
    expect(await e.ensureStarted()).toBe(false);
    await expect(e.play({ type: 'note', note: n('C', 0, 4) })).resolves.toBe(false);
    expect(() => { e.sfx('correct'); e.setMuted(true); }).not.toThrow();
  });
});
