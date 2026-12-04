/** The backing band's instruments, built from Tone.js (loaded only with the metronome engine). */
import type { BandEvent, Lane } from './styles';

export interface Band {
  /** Sound one event at audio time `time`; `beatLen` is the beat's length in seconds. */
  play(e: BandEvent, time: number, beatLen: number): void;
  /** Fade out from `time` (no click), then free the instruments. */
  dispose(time: number): void;
}

export type Inst = {
  triggerAttackRelease(...args: unknown[]): unknown;
  connect(dest: unknown): Inst;
  dispose(): unknown;
};
type Ctor = new (options?: Record<string, unknown>) => Inst;
export interface BandOut {
  gain: { rampTo(value: number, rampTime: number, startTime?: number): unknown };
  toDestination(): BandOut;
  dispose(): unknown;
}

/** The Tone module, as far as the band uses it. */
export interface BandTone {
  MembraneSynth: Ctor;
  NoiseSynth: Ctor;
  MetalSynth: Ctor;
  MonoSynth: Ctor;
  PolySynth: new (voice: Ctor, options?: Record<string, unknown>) => Inst;
  Synth: Ctor;
  Gain: new (gain?: number) => BandOut;
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
/** How long the fade on stop lasts, and when the instruments are freed after it. */
const FADE_S = 0.04;
const FREE_AFTER_MS = 200;

type Recipe = { make: () => Inst; hit: (i: Inst, e: BandEvent, time: number, dur: number) => void };

/** How each lane is built and played. Kick and bass sit high enough for a phone speaker. */
function recipes(t: BandTone): Record<Lane, Recipe> {
  const noise = (decay: number, type: 'white' | 'pink', volume: number): Recipe => ({
    make: () => new t.NoiseSynth({ noise: { type }, envelope: { attack: 0.001, decay, sustain: 0, release: 0.01 }, volume }),
    hit: (i, e, time, dur) => i.triggerAttackRelease(dur, time, e.velocity),
  });
  const metal = (frequency: number, decay: number, volume: number): Recipe => ({
    make: () => new t.MetalSynth({ envelope: { attack: 0.001, decay, release: 0.01 }, harmonicity: 5.1, modulationIndex: 32, resonance: 4000, octaves: 1.5, volume }),
    hit: (i, e, time, dur) => i.triggerAttackRelease(frequency, dur, time, e.velocity),
  });
  return {
    kick: {
      make: () => new t.MembraneSynth({ pitchDecay: 0.03, octaves: 4, envelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.05 }, volume: -8 }),
      hit: (i, e, time) => i.triggerAttackRelease(70, 0.2, time, e.velocity),
    },
    snare: noise(0.16, 'white', -15),
    rim: noise(0.03, 'pink', -6),
    clap: noise(0.11, 'pink', -13),
    hat: metal(260, 0.05, -26),
    open: metal(260, 0.28, -28),
    ride: metal(420, 0.4, -30),
    bass: {
      make: () =>
        new t.MonoSynth({
          oscillator: { type: 'sawtooth' },
          envelope: { attack: 0.005, decay: 0.25, sustain: 0.6, release: 0.08 },
          filter: { type: 'lowpass', Q: 1 },
          filterEnvelope: { attack: 0.005, decay: 0.15, sustain: 0.4, release: 0.1, baseFrequency: 320, octaves: 2.5 },
          volume: -15,
        }),
      hit: (i, e, time, dur) => i.triggerAttackRelease(hz(e.notes![0]!), dur, time, e.velocity),
    },
    keys: {
      make: () =>
        new t.PolySynth(t.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.01, decay: 0.35, sustain: 0.35, release: 0.4 },
          volume: -20,
        }),
      hit: (i, e, time, dur) => i.triggerAttackRelease(e.notes!.map(hz), dur, time, e.velocity),
    },
  };
}

/**
 * Instruments are built on first use, so a style pays only for the lanes it plays (phones), and a
 * lane that cannot be built is simply left out. Everything goes through one output, faded on stop.
 */
export function createToneBand(t: BandTone): Band {
  const out = new t.Gain(1).toDestination();
  const how = recipes(t);
  const built = new Map<Lane, Inst | null>();
  const inst = (lane: Lane): Inst | null => {
    if (!built.has(lane)) {
      let i: Inst | null = null;
      try {
        i = how[lane].make();
        i.connect(out);
      } catch {
        try {
          i?.dispose();
        } catch {
          /* ignore */
        }
        i = null;
      }
      built.set(lane, i);
    }
    return built.get(lane) ?? null;
  };
  let disposed = false;

  return {
    play(e, time, beatLen) {
      if (disposed) return;
      if ((e.lane === 'bass' || e.lane === 'keys') && !e.notes?.length) return;
      const i = inst(e.lane);
      if (!i) return;
      try {
        how[e.lane].hit(i, e, time, Math.max(0.03, e.len * beatLen));
      } catch {
        /* a dropped hit must never stop the band */
      }
    },
    dispose(time) {
      if (disposed) return;
      disposed = true;
      try {
        out.gain.rampTo(0, FADE_S, time);
      } catch {
        /* ignore */
      }
      // Free once the fade is over: disposing at once would cut the sound with a pop.
      setTimeout(() => {
        for (const i of built.values()) {
          try {
            i?.dispose();
          } catch {
            /* ignore */
          }
        }
        try {
          out.dispose();
        } catch {
          /* ignore */
        }
      }, FREE_AFTER_MS);
    },
  };
}
