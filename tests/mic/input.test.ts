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
