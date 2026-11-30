import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Note } from '../../src/theory';

const h = vi.hoisted(() => ({
  start: vi.fn(),
  sampler: { triggerAttackRelease: vi.fn(), toDestination: vi.fn() },
  synth: { triggerAttackRelease: vi.fn(), toDestination: vi.fn() },
  samplerCtor: vi.fn(),
}));

vi.mock('tone', () => ({
  start: h.start,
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
  h.start.mockResolvedValue(undefined);
  h.sampler.toDestination.mockReturnValue(h.sampler);
  h.synth.toDestination.mockReturnValue(h.synth);
});

describe('tone engine', () => {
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
    await expect(e.play({ type: 'note', note: n('C', 0, 4) })).resolves.toBeUndefined();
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

  it('muted engine does not call the sampler or sfx synth', async () => {
    const e = createToneEngine();
    await e.ensureStarted();
    e.setMuted(true);
    await e.play({ type: 'note', note: n('C', 0, 4) });
    e.sfx('correct');
    expect(h.sampler.triggerAttackRelease).not.toHaveBeenCalled();
    expect(h.synth.triggerAttackRelease).not.toHaveBeenCalled();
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
    await expect(e.play({ type: 'note', note: n('C', 0, 4) })).resolves.toBeUndefined();
    expect(() => { e.sfx('correct'); e.setMuted(true); }).not.toThrow();
  });
});
