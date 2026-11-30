import { createContext, createElement, useContext, type ReactNode } from 'react';
import type { AudioCue } from '../content/types';
import { midi } from '../theory';

export interface AudioEngine {
  ensureStarted(): Promise<boolean>;
  play(cue: AudioCue): Promise<void>;
  sfx(kind: 'correct' | 'wrong' | 'complete'): void;
  setMuted(m: boolean): void;
}

const STRUM_GAP_S = 0.03;
const SEQ_GAP_S = 0.5;
const NOTE_LEN_S = 1.6;

/** One sample every 3 semitones, E2..C#5 (see public/samples/guitar-acoustic/SOURCE.md). */
const SAMPLE_URLS: Record<string, string> = Object.fromEntries(
  ['E2', 'G2', 'A#2', 'C#3', 'E3', 'G3', 'A#3', 'C#4', 'E4', 'G4', 'A#4', 'C#5'].map((n) => [
    n,
    `${n.replace('#', 's')}.mp3`,
  ]),
);

const SFX: Record<'correct' | 'wrong' | 'complete', { f: number; at: number; d: number }[]> = {
  correct: [{ f: 659.25, at: 0, d: 0.12 }, { f: 880, at: 0.1, d: 0.2 }],
  wrong: [{ f: 220, at: 0, d: 0.15 }, { f: 165, at: 0.14, d: 0.25 }],
  complete: [
    { f: 523.25, at: 0, d: 0.15 }, { f: 659.25, at: 0.14, d: 0.15 },
    { f: 783.99, at: 0.28, d: 0.15 }, { f: 1046.5, at: 0.42, d: 0.4 },
  ],
};

function freq(note: Parameters<typeof midi>[0]): number {
  return 440 * Math.pow(2, (midi(note) - 69) / 12);
}

type ToneModule = typeof import('tone');
interface Started {
  tone: ToneModule;
  sampler: InstanceType<ToneModule['Sampler']>;
  synth: InstanceType<ToneModule['Synth']>;
}

export function createToneEngine(): AudioEngine {
  let muted = false;
  let starting: Promise<Started | null> | null = null;
  let started: Started | null = null;

  async function boot(): Promise<Started | null> {
    try {
      const tone = await import('tone');
      await tone.start();
      const sampler = await new Promise<InstanceType<ToneModule['Sampler']>>((resolve, reject) => {
        const s: InstanceType<ToneModule['Sampler']> = new tone.Sampler({
          urls: SAMPLE_URLS,
          baseUrl: `${import.meta.env.BASE_URL}samples/guitar-acoustic/`,
          onload: () => resolve(s),
          onerror: reject,
        });
        s.toDestination();
      });
      const synth = new tone.Synth({
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.005, decay: 0.1, sustain: 0.2, release: 0.2 },
      }).toDestination();
      started = { tone, sampler, synth };
      return started;
    } catch {
      return null;
    }
  }

  function ensure(): Promise<Started | null> {
    starting ??= boot().then((r) => {
      if (!r) starting = null; // allow a retry on the next user gesture
      return r;
    });
    return starting;
  }

  return {
    async ensureStarted() {
      return (await ensure()) !== null;
    },
    async play(cue) {
      if (muted) return;
      const s = await ensure();
      if (!s || muted) return;
      try {
        const t0 = s.tone.now();
        const gap = cue.type === 'chord' ? STRUM_GAP_S : cue.type === 'notes-seq' ? SEQ_GAP_S : 0;
        const notes = cue.type === 'note' ? [cue.note] : cue.notes;
        const sorted = cue.type === 'chord' ? [...notes].sort((a, b) => midi(a) - midi(b)) : notes;
        sorted.forEach((note, i) => s.sampler.triggerAttackRelease(freq(note), NOTE_LEN_S, t0 + i * gap));
      } catch {
        /* audio failure must never break a lesson */
      }
    },
    sfx(kind) {
      if (muted || !started) return;
      try {
        const t0 = started.tone.now();
        for (const { f, at, d } of SFX[kind]) started.synth.triggerAttackRelease(f, d, t0 + at);
      } catch {
        /* ignore */
      }
    },
    setMuted(m) {
      muted = m;
    },
  };
}

export function createSilentEngine(): AudioEngine {
  return {
    ensureStarted: () => Promise.resolve(false),
    play: () => Promise.resolve(),
    sfx: () => undefined,
    setMuted: () => undefined,
  };
}

const AudioContext = createContext<AudioEngine>(createSilentEngine());

export function AudioProvider({ engine, children }: { engine: AudioEngine; children: ReactNode }) {
  return createElement(AudioContext.Provider, { value: engine }, children);
}

export function useAudio(): AudioEngine {
  return useContext(AudioContext);
}
