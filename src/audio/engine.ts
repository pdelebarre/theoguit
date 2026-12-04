import { createContext, createElement, useContext, type ReactNode } from 'react';
import type { AudioCue } from '../content/types';
import { midi } from '../theory';
import { preferPlayback } from './session';

export interface AudioEngine {
  /** Call from a user gesture: unlocks (or re-resumes) the audio context. */
  ensureStarted(): Promise<boolean>;
  /** Explicit playback (e.g. a Play button): plays even when sound effects are muted. Resolves false if audio is unavailable. */
  play(cue: AudioCue): Promise<boolean>;
  sfx(kind: 'correct' | 'wrong' | 'complete'): void;
  /** Mutes sound effects only. */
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
  let tone: ToneModule | null = null;
  let loading: Promise<ToneModule> | null = null;

  function load(): Promise<ToneModule> {
    loading ??= import('tone').then(
      (m) => (tone = m),
      (err: unknown) => {
        loading = null; // allow a retry (e.g. the chunk was not cached yet)
        throw err;
      },
    );
    return loading;
  }
  // Load Tone as soon as the engine exists, so a later gesture can resume the context synchronously (iOS).
  load().catch(() => undefined);

  /** Resume a suspended/interrupted context synchronously, inside the user gesture, once Tone is loaded. */
  function kick(): Promise<void> | undefined {
    if (!tone) return undefined;
    try {
      if (tone.getContext().state !== 'running') return tone.start();
    } catch {
      /* fall through to the async path */
    }
    return undefined;
  }

  async function boot(): Promise<Started | null> {
    try {
      const t = await load();
      if (t.getContext().state !== 'running') await t.start();
      const sampler = await new Promise<InstanceType<ToneModule['Sampler']>>((resolve, reject) => {
        const s: InstanceType<ToneModule['Sampler']> = new t.Sampler({
          urls: SAMPLE_URLS,
          baseUrl: `${import.meta.env.BASE_URL}samples/guitar-acoustic/`,
          onload: () => resolve(s),
          onerror: reject,
        });
        s.toDestination();
      });
      const synth = new t.Synth({
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.005, decay: 0.1, sustain: 0.2, release: 0.2 },
      }).toDestination();
      started = { tone: t, sampler, synth };
      return started;
    } catch {
      return null;
    }
  }

  /** Synchronous part first (gesture), then boot or wait for the resume. */
  async function ensure(): Promise<Started | null> {
    preferPlayback(); // iPhone: play through the silent switch, like the speaker in AirPods mode
    const resumed = kick();
    starting ??= boot().then((r) => {
      if (!r) starting = null; // allow a retry on the next user gesture
      return r;
    });
    const s = await starting;
    if (s && resumed) {
      try {
        await resumed;
      } catch {
        return null;
      }
    }
    return s;
  }

  return {
    async ensureStarted() {
      return (await ensure()) !== null;
    },
    async play(cue) {
      const s = await ensure();
      if (!s) return false;
      try {
        const t0 = s.tone.now();
        const gap = cue.type === 'chord' ? STRUM_GAP_S : cue.type === 'notes-seq' ? SEQ_GAP_S : 0;
        const notes = cue.type === 'note' ? [cue.note] : cue.notes;
        const sorted = cue.type === 'chord' ? [...notes].sort((a, b) => midi(a) - midi(b)) : notes;
        sorted.forEach((note, i) => s.sampler.triggerAttackRelease(freq(note), NOTE_LEN_S, t0 + i * gap));
        return true;
      } catch {
        /* audio failure must never break a lesson */
        return false;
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
    play: () => Promise.resolve(false),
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
