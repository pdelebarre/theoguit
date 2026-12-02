import type { Frame } from '../../../src/mic/detector';
import type { MicInput } from '../../../src/mic/input';

export interface FakeMic extends MicInput {
  emit(f: Frame): void;
  stopped: boolean;
}

export function createFakeMic(): FakeMic {
  const subs = new Set<(f: Frame) => void>();
  return {
    stopped: false,
    frames(cb) {
      subs.add(cb);
      return () => void subs.delete(cb);
    },
    stop() {
      this.stopped = true;
    },
    emit(f) {
      for (const cb of [...subs]) cb(f);
    },
  };
}

export function silentFrame(time: number, rms: number): Frame {
  return { time, samples: new Float32Array(4096), spectrum: new Float32Array(4096), sampleRate: 16000, fftSize: 8192, rms };
}

/** A pure-tone frame at 16 kHz (what buildFrame would hand over for a clean sine). */
export function sineFrame(time: number, hz: number, amp = 0.3): Frame {
  const samples = new Float32Array(4096);
  for (let i = 0; i < samples.length; i++) samples[i] = amp * Math.sin((2 * Math.PI * hz * i) / 16000);
  return { ...silentFrame(time, amp / Math.SQRT2), samples };
}
