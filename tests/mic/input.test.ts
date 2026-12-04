import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MicOpenError, openMic } from '../../src/mic/input';
import { loadCalibration, saveCalibration } from '../../src/mic/calibration';

const setMedia = (v: unknown) => Object.defineProperty(navigator, 'mediaDevices', { value: v, configurable: true });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setMedia(undefined);
});

describe('openMic', () => {
  beforeEach(() => {
    vi.stubGlobal('AudioContext', class { sampleRate = 48000; resume = () => Promise.resolve(); close = vi.fn().mockResolvedValue(undefined); });
  });
  it('maps NotAllowedError to denied', async () => {
    setMedia({ getUserMedia: vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError')) });
    await expect(openMic()).rejects.toMatchObject({ name: 'MicOpenError', code: 'denied' });
    await expect(openMic()).rejects.toBeInstanceOf(MicOpenError);
  });
  it('maps NotFoundError and a missing mediaDevices to unavailable, others to unknown', async () => {
    setMedia({ getUserMedia: vi.fn().mockRejectedValue(new DOMException('x', 'NotFoundError')) });
    await expect(openMic()).rejects.toMatchObject({ code: 'unavailable' });
    setMedia(undefined);
    await expect(openMic()).rejects.toMatchObject({ code: 'unavailable' });
    setMedia({ getUserMedia: vi.fn().mockRejectedValue(new Error('boom')) });
    await expect(openMic()).rejects.toMatchObject({ code: 'unknown' });
  });

  it('closes the already-created audio context when getUserMedia fails', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    const resume = vi.fn().mockResolvedValue(undefined);
    let order = '';
    class Ctx { sampleRate = 48000; constructor() { order += 'ctx,'; } resume = () => { order += 'resume,'; return resume(); }; close = close; }
    vi.stubGlobal('AudioContext', Ctx);
    setMedia({ getUserMedia: vi.fn().mockImplementation(() => { order += 'gum'; return Promise.reject(new DOMException('no', 'NotAllowedError')); }) });
    await expect(openMic()).rejects.toMatchObject({ code: 'denied' });
    expect(order).toBe('ctx,resume,gum'); // created and resumed synchronously, before getUserMedia
    expect(close).toHaveBeenCalled();
  });

  it('closes the context it just created when resume() throws synchronously', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    class Ctx { sampleRate = 48000; resume = () => { throw new Error('InvalidStateError'); }; close = close; }
    vi.stubGlobal('AudioContext', Ctx);
    const gum = vi.fn();
    setMedia({ getUserMedia: gum });
    await expect(openMic()).rejects.toMatchObject({ code: 'unknown' });
    expect(close).toHaveBeenCalledTimes(1);
    expect(gum).not.toHaveBeenCalled();
  });

  it('gives up with unknown when the context never resumes, releasing everything', async () => {
    vi.useFakeTimers();
    const track = { stop: vi.fn() };
    const close = vi.fn().mockResolvedValue(undefined);
    class Ctx { sampleRate = 48000; resume = () => new Promise<void>(() => undefined); close = close; }
    vi.stubGlobal('AudioContext', Ctx);
    setMedia({ getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }) });
    const p = openMic();
    const assertion = expect(p).rejects.toMatchObject({ code: 'unknown' });
    await vi.advanceTimersByTimeAsync(3100);
    await assertion;
    expect(track.stop).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('sizes the analyser ring to the next power of two when the rate needs more than 16384 samples', async () => {
    vi.useFakeTimers();
    const an = { fftSize: 0, getFloatTimeDomainData: vi.fn() };
    class Ctx {
      sampleRate = 96000;
      resume = () => Promise.resolve();
      close = vi.fn().mockResolvedValue(undefined);
      createMediaStreamSource() { return { connect: vi.fn() }; }
      createAnalyser() { return an; }
    }
    vi.stubGlobal('AudioContext', Ctx);
    setMedia({ getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }) });
    const mic = await openMic();
    expect(an.fftSize).toBe(32768);
    mic.stop();
  });

  describe('with a fake audio graph', () => {
    const track = { stop: vi.fn() };
    const close = vi.fn().mockResolvedValue(undefined);
    let constraints: unknown;
    beforeEach(() => {
      vi.useFakeTimers();
      track.stop.mockClear();
      close.mockClear();
      setMedia({
        getUserMedia: vi.fn().mockImplementation((c: unknown) => {
          constraints = c;
          return Promise.resolve({ getTracks: () => [track] });
        }),
      });
      class FakeCtx {
        sampleRate = 16000;
        resume = vi.fn().mockResolvedValue(undefined);
        close = close;
        createMediaStreamSource() { return { connect: vi.fn() }; }
        createAnalyser() {
          return {
            fftSize: 0,
            getFloatTimeDomainData(a: Float32Array) { a.fill(0.1); },
          };
        }
      }
      vi.stubGlobal('AudioContext', FakeCtx);
    });

    it('uses a context the caller created in the gesture, and skips analysis while nobody subscribes', async () => {
      const given = new (globalThis as unknown as { AudioContext: new () => AudioContext }).AudioContext();
      const read = vi.fn();
      (given as unknown as { createAnalyser: () => unknown }).createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: read });
      const mic = await openMic({ ctx: given });
      vi.advanceTimersByTime(500);
      expect(read).not.toHaveBeenCalled();
      const off = mic.frames(() => undefined);
      vi.advanceTimersByTime(200);
      expect(read).toHaveBeenCalled();
      off();
      mic.stop();
      expect(close).toHaveBeenCalled();
    });

    it('closes a caller-given context when getUserMedia fails', async () => {
      const given = new (globalThis as unknown as { AudioContext: new () => AudioContext }).AudioContext();
      setMedia({ getUserMedia: vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError')) });
      await expect(openMic({ ctx: given })).rejects.toMatchObject({ code: 'denied' });
      expect(close).toHaveBeenCalled();
    });

    it('audio session: play-and-record while the mic is open, playback after stop', async () => {
      const session = { type: 'auto' };
      Object.defineProperty(navigator, 'audioSession', { configurable: true, value: session });
      try {
        const mic = await openMic();
        expect(session.type).toBe('play-and-record');
        mic.stop();
        expect(session.type).toBe('playback');
      } finally {
        delete (navigator as Navigator & { audioSession?: unknown }).audioSession;
      }
    });

    it('audio session: back to playback when opening the mic fails', async () => {
      const session = { type: 'auto' };
      Object.defineProperty(navigator, 'audioSession', { configurable: true, value: session });
      setMedia({ getUserMedia: vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError')) });
      try {
        await expect(openMic()).rejects.toMatchObject({ code: 'denied' });
        expect(session.type).toBe('playback');
      } finally {
        delete (navigator as Navigator & { audioSession?: unknown }).audioSession;
      }
    });

    it('polls ~20 Hz with a 16 kHz frame, and stop releases the tracks and closes the context', async () => {
      const mic = await openMic();
      expect(constraints).toEqual({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const got: number[] = [];
      const off = mic.frames((f) => got.push(f.rms));
      vi.advanceTimersByTime(500);
      expect(got.length).toBeGreaterThanOrEqual(9);
      expect(got.length).toBeLessThanOrEqual(11);
      expect(got[0]).toBeCloseTo(0.1, 2);
      off();
      const n = got.length;
      vi.advanceTimersByTime(200);
      expect(got.length).toBe(n);
      mic.stop();
      expect(track.stop).toHaveBeenCalled();
      expect(close).toHaveBeenCalled();
    });
  });
});

describe('calibration storage', () => {
  beforeEach(() => localStorage.clear());
  it('round-trips', () => {
    expect(loadCalibration()).toBeNull();
    saveCalibration({ noiseRms: 0.004, at: '2026-12-02T10:00:00.000Z' });
    expect(loadCalibration()).toEqual({ noiseRms: 0.004, at: '2026-12-02T10:00:00.000Z' });
  });
  it('treats corrupt or malformed values as absent', () => {
    localStorage.setItem('theoguit.mic', '{nope');
    expect(loadCalibration()).toBeNull();
    localStorage.setItem('theoguit.mic', JSON.stringify({ noiseRms: 'x', at: 1 }));
    expect(loadCalibration()).toBeNull();
    localStorage.setItem('theoguit.mic', JSON.stringify({ noiseRms: -1, at: 'x' }));
    expect(loadCalibration()).toBeNull();
  });
  it('does not throw when storage fails', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    expect(() => saveCalibration({ noiseRms: 0.01, at: 'x' })).not.toThrow();
    spy.mockRestore();
  });
});
