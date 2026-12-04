/** The backing band's instruments, built from Tone.js (loaded only with the metronome engine). */
import type { BandEvent, Lane } from './styles';

export interface Band {
  /** Sound one event at audio time `time`; `beatLen` is the beat's length in seconds. */
  play(e: BandEvent, time: number, beatLen: number): void;
  /** Silence everything still sounding or scheduled from `time` on, then free the instruments. */
  dispose(time: number): void;
}

type Inst = {
  triggerAttackRelease(...args: unknown[]): unknown;
  releaseAll?(time?: number): unknown;
  triggerRelease?(time?: number): unknown;
  toDestination(): Inst;
  dispose(): unknown;
};
type Ctor = new (options?: Record<string, unknown>) => Inst;

/** The Tone module, as far as the band uses it. */
export interface BandTone {
  MembraneSynth: Ctor;
  NoiseSynth: Ctor;
  MetalSynth: Ctor;
  MonoSynth: Ctor;
  PolySynth: new (voice: Ctor, options?: Record<string, unknown>) => Inst;
  Synth: Ctor;
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export function createToneBand(t: BandTone): Band {
  const noise = (decay: number, type: 'white' | 'pink', volume: number) =>
    new t.NoiseSynth({ noise: { type }, envelope: { attack: 0.001, decay, sustain: 0, release: 0.01 }, volume }).toDestination();
  const cymbal = (frequency: number, decay: number, volume: number) => ({
    inst: new t.MetalSynth({ envelope: { attack: 0.001, decay, release: 0.01 }, harmonicity: 5.1, modulationIndex: 32, resonance: 4000, octaves: 1.5, volume }).toDestination(),
    frequency,
  });

  const kick = new t.MembraneSynth({ pitchDecay: 0.03, octaves: 6, envelope: { attack: 0.001, decay: 0.32, sustain: 0, release: 0.05 }, volume: -8 }).toDestination();
  const snare = noise(0.16, 'white', -15);
  const rim = noise(0.03, 'pink', -6);
  const clap = noise(0.11, 'pink', -13);
  const hat = cymbal(260, 0.05, -26);
  const open = cymbal(260, 0.28, -28);
  const ride = cymbal(420, 0.4, -30);
  const bass = new t.MonoSynth({
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.005, decay: 0.25, sustain: 0.6, release: 0.08 },
    filter: { type: 'lowpass', Q: 1 },
    filterEnvelope: { attack: 0.005, decay: 0.15, sustain: 0.4, release: 0.1, baseFrequency: 180, octaves: 2.5 },
    volume: -11,
  }).toDestination();
  const keys = new t.PolySynth(t.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.01, decay: 0.35, sustain: 0.35, release: 0.4 },
    volume: -20,
  }).toDestination();

  const all: Inst[] = [kick, snare, rim, clap, hat.inst, open.inst, ride.inst, bass, keys];
  const noiseLanes: Partial<Record<Lane, Inst>> = { snare, rim, clap };
  const metalLanes: Partial<Record<Lane, { inst: Inst; frequency: number }>> = { hat, open, ride };

  return {
    play(e, time, beatLen) {
      const dur = Math.max(0.03, e.len * beatLen);
      try {
        if (e.lane === 'kick') kick.triggerAttackRelease(48, 0.2, time, e.velocity);
        else if (e.lane === 'bass' && e.notes?.[0] !== undefined) bass.triggerAttackRelease(hz(e.notes[0]), dur, time, e.velocity);
        else if (e.lane === 'keys' && e.notes) keys.triggerAttackRelease(e.notes.map(hz), dur, time, e.velocity);
        else if (noiseLanes[e.lane]) noiseLanes[e.lane]!.triggerAttackRelease(dur, time, e.velocity);
        else if (metalLanes[e.lane]) {
          const m = metalLanes[e.lane]!;
          m.inst.triggerAttackRelease(m.frequency, dur, time, e.velocity);
        }
      } catch {
        /* a dropped hit must never stop the band */
      }
    },
    dispose(time) {
      for (const i of all) {
        try {
          i.releaseAll?.(time);
          i.triggerRelease?.(time);
        } catch {
          /* ignore */
        }
        try {
          i.dispose();
        } catch {
          /* ignore */
        }
      }
    },
  };
}
