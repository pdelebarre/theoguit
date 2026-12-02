import type { Frame } from './detector';
import { buildFrame, inputLengthFor } from './frame';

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

export async function openMic(): Promise<MicInput> {
  const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
  if (!media?.getUserMedia) throw new MicOpenError('unavailable');
  let stream: MediaStream;
  try {
    stream = await media.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    throw new MicOpenError(errorCode(e));
  }
  const release = () => stream.getTracks().forEach((t) => t.stop());
  let ctx: AudioContext;
  let analyser: AnalyserNode;
  try {
    ctx = new AudioContext();
    await ctx.resume?.();
    analyser = ctx.createAnalyser();
    analyser.fftSize = RING; // used only as a ring buffer of the latest 16384 samples
    ctx.createMediaStreamSource(stream).connect(analyser);
  } catch {
    release();
    throw new MicOpenError('unknown');
  }

  const buf = new Float32Array(RING);
  const subs = new Set<(f: Frame) => void>();
  let timer: ReturnType<typeof setInterval> | null = null;
  const poll = () => {
    analyser.getFloatTimeDomainData(buf);
    const n = Math.min(RING, inputLengthFor(ctx.sampleRate));
    const f = buildFrame(buf.subarray(RING - n), ctx.sampleRate, performance.now());
    for (const cb of [...subs]) cb(f);
  };
  timer = setInterval(poll, POLL_MS);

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
      void ctx.close().catch(() => undefined);
    },
  };
}
