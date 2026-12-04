import type { Frame } from './detector';
import { buildFrame, inputLengthFor } from './frame';
import { beginMicSession } from '../audio/session';

export type MicError = 'denied' | 'unavailable' | 'unknown';

export class MicOpenError extends Error {
  constructor(readonly code: MicError) {
    super(`Microphone ${code}`);
    this.name = 'MicOpenError';
  }
}

export interface MicInput {
  /** Subscribes to ~20 Hz frames; returns the unsubscribe function. */
  frames(cb: (f: Frame) => void): () => void;
  /** Releases the microphone and closes the audio context. */
  stop(): void;
}

const POLL_MS = 50;
/** Ring-buffer size: the analyser only buffers raw samples; frame.ts does all analysis. */
const RING = 16384;

function errorCode(e: unknown): MicError {
  const name = e instanceof Error || (typeof DOMException !== 'undefined' && e instanceof DOMException) ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied';
  if (name === 'NotFoundError' || name === 'NotReadableError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'unavailable';
  return 'unknown';
}

const RESUME_TIMEOUT_MS = 3000;
const MAX_FFT = 32768;

/**
 * Opens the microphone. `opts.ctx`: an AudioContext the caller already created and resumed inside the
 * user gesture (iOS), used when the caller had to await something first. Either way the context is
 * owned by this call from here on: closed on failure and by `stop()`.
 */
export async function openMic(opts: { ctx?: AudioContext } = {}): Promise<MicInput> {
  const given = opts.ctx;
  const closeGiven = () => void (given && Promise.resolve(given.close()).catch(() => undefined));
  const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  if (!media?.getUserMedia) {
    closeGiven();
    throw new MicOpenError('unavailable');
  }
  // iPhone: the mic needs a play-and-record session; playback (silent switch ignored) returns after.
  const endSession = beginMicSession();
  // iOS: create and resume the context synchronously, inside the user gesture, before any await.
  let ctx: AudioContext | undefined;
  let resumed: Promise<void>;
  try {
    ctx = given ?? new AudioContext();
    resumed = Promise.resolve(ctx.resume?.());
    resumed.catch(() => undefined);
  } catch {
    // Close whichever context exists: the caller's, or the one just created if resume() threw.
    const made = ctx;
    if (made) void Promise.resolve(made.close()).catch(() => undefined);
    else closeGiven();
    endSession();
    throw new MicOpenError('unknown');
  }
  // Every exit from here on (failure or stop) closes the context: the mic session ends with it.
  const closeCtx = () => {
    endSession();
    void Promise.resolve(ctx.close()).catch(() => undefined);
  };
  let stream: MediaStream;
  try {
    stream = await media.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    closeCtx();
    throw new MicOpenError(errorCode(e));
  }
  const release = () => stream.getTracks().forEach((t) => t.stop());
  let analyser: AnalyserNode;
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, rej) => {
      timer = setTimeout(() => rej(new Error('resume timeout')), RESUME_TIMEOUT_MS);
    });
    try {
      await Promise.race([resumed, timeout]);
    } finally {
      clearTimeout(timer);
    }
    analyser = ctx.createAnalyser();
    // Only a ring buffer of the latest samples; at least what buildFrame needs at this rate.
    analyser.fftSize = Math.min(MAX_FFT, Math.max(RING, 2 ** Math.ceil(Math.log2(inputLengthFor(ctx.sampleRate)))));
    ctx.createMediaStreamSource(stream).connect(analyser);
  } catch {
    release();
    closeCtx();
    throw new MicOpenError('unknown');
  }

  const size = Math.max(RING, 2 ** Math.ceil(Math.log2(inputLengthFor(ctx.sampleRate))));
  const buf = new Float32Array(Math.min(MAX_FFT, size));
  const subs = new Set<(f: Frame) => void>();
  const poll = () => {
    if (subs.size === 0) return; // nobody listening: skip the analysis work
    analyser.getFloatTimeDomainData(buf);
    const n = Math.min(buf.length, inputLengthFor(ctx.sampleRate));
    const f = buildFrame(buf.subarray(buf.length - n), ctx.sampleRate, performance.now());
    for (const cb of [...subs]) cb(f);
  };
  let timer: ReturnType<typeof setInterval> | null = setInterval(poll, POLL_MS);

  return {
    frames(cb) {
      subs.add(cb);
      return () => void subs.delete(cb);
    },
    stop() {
      if (timer !== null) clearInterval(timer);
      timer = null;
      subs.clear();
      release();
      closeCtx();
    },
  };
}
