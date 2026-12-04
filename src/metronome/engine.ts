import { accentOf, beatsPerBar, clampBpm, DEFAULT_BPM, DEFAULT_METER, type Accent, type Meter } from './logic';

/** The slice of Tone.js the metronome uses (the real module is cast to it; tests pass a fake clock). */
export interface ClickSynth {
  toDestination(): ClickSynth;
  triggerAttackRelease(freq: number, duration: number, time: number, velocity: number): unknown;
  dispose(): unknown;
}
export interface ToneLike {
  now(): number;
  start(): Promise<void>;
  getContext(): { state: string };
  Synth: new (options: {
    oscillator: { type: 'square' | 'sine' | 'triangle' };
    envelope: { attack: number; decay: number; sustain: number; release: number };
    volume?: number;
  }) => ClickSynth;
}

export interface MetronomeEngine {
  /** Call from a user gesture. Resolves false if audio is unavailable (or after dispose). */
  start(): Promise<boolean>;
  stop(): void;
  setBpm(bpm: number): void;
  setMeter(m: Meter): void;
  /** Called when a beat is scheduled; delayMs = time until its click is heard. Returns an unsubscribe. */
  onBeat(cb: (beat: number, accent: Accent, delayMs: number) => void): () => void;
  dispose(): void;
}

/** How often the scheduler wakes up, and how far ahead of the audio clock it schedules clicks. */
const TICK_MS = 25;
const LOOKAHEAD_S = 0.1;
/** First click a little after Start, so it is never scheduled in the past. */
const START_DELAY_S = 0.05;
const CLICK_LEN_S = 0.05;
const CLICK: Record<Accent, { freq: number; velocity: number }> = {
  strong: { freq: 1760, velocity: 1 },
  medium: { freq: 1320, velocity: 0.75 },
  weak: { freq: 880, velocity: 0.55 },
};

function loadTone(): Promise<ToneLike> {
  // Dynamic import only: Tone must stay out of the entry chunk.
  return import('tone').then((m) => m as unknown as ToneLike);
}

/**
 * A lookahead scheduler on the audio clock: a JS timer wakes every 25 ms and hands the audio
 * clock every click due in the next 100 ms, at exact times. Each beat's time is the previous
 * beat's time plus the current interval, so tempo and meter changes apply from the next beat.
 */
export function createMetronomeEngine(deps: { tone?: ToneLike } = {}): MetronomeEngine {
  let bpm = DEFAULT_BPM;
  let meter: Meter = DEFAULT_METER;
  let tone: ToneLike | null = deps.tone ?? null;
  let synth: ClickSynth | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let running = false;
  let disposed = false;
  /** Bumped by stop/dispose so a start still awaiting the audio context gives up. */
  let generation = 0;
  let starting: Promise<boolean> | null = null;
  /** Audio time of the last scheduled click (null before the first one) and the next beat index. */
  let lastTime: number | null = null;
  let beat = 0;
  const listeners = new Set<(beat: number, accent: Accent, delayMs: number) => void>();

  function tick(): void {
    if (!running || !tone || !synth) return;
    const now = tone.now();
    for (;;) {
      let time = lastTime === null ? now + START_DELAY_S : lastTime + 60 / bpm;
      // After a stall (frozen tab) do not burst the missed clicks: pick up from now.
      if (time < now) time = now + START_DELAY_S / 5;
      if (time >= now + LOOKAHEAD_S) break;
      if (beat >= beatsPerBar(meter)) beat = 0;
      const accent = accentOf(meter, beat);
      const { freq, velocity } = CLICK[accent];
      try {
        synth.triggerAttackRelease(freq, CLICK_LEN_S, time, velocity);
      } catch {
        /* audio failure must never break the screen */
      }
      const delayMs = Math.max(0, (time - now) * 1000);
      for (const cb of [...listeners]) {
        try {
          cb(beat, accent, delayMs);
        } catch {
          /* a UI bug must not stop the clicks */
        }
      }
      lastTime = time;
      beat = (beat + 1) % beatsPerBar(meter);
    }
  }

  function halt(): void {
    generation++;
    running = false;
    starting = null;
    if (timer !== null) clearInterval(timer);
    timer = null;
    lastTime = null;
    beat = 0;
    // Clicks already handed to the audio clock die with their synth.
    try {
      synth?.dispose();
    } catch {
      /* ignore */
    }
    synth = null;
  }

  async function boot(gen: number): Promise<boolean> {
    try {
      const t = (tone ??= await loadTone());
      if (t.getContext().state !== 'running') await t.start();
      if (gen !== generation || disposed) return false;
      synth = new t.Synth({
        oscillator: { type: 'square' },
        envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.01 },
        volume: -6,
      }).toDestination();
      running = true;
      lastTime = null;
      beat = 0;
      tick();
      timer = setInterval(tick, TICK_MS);
      return true;
    } catch {
      return false;
    }
  }

  return {
    start() {
      if (disposed) return Promise.resolve(false);
      if (running) return Promise.resolve(true);
      const gen = generation;
      starting ??= boot(gen).then((ok) => {
        if (gen === generation) starting = null;
        return ok;
      });
      return starting;
    },
    stop() {
      halt();
    },
    setBpm(n) {
      bpm = clampBpm(n);
    },
    setMeter(m) {
      if (m === meter) return;
      meter = m;
      beat = 0; // the next scheduled beat starts a new bar
    },
    onBeat(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    dispose() {
      if (disposed) return;
      halt();
      disposed = true;
      listeners.clear();
    },
  };
}

export default createMetronomeEngine;
