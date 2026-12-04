import { accentOf, beatsPerBar, clampBpm, DEFAULT_BPM, DEFAULT_METER, type Accent, type Meter } from './logic';
import { preferPlayback } from '../audio/session';
import { createToneBand, type Band, type BandTone } from './band';
import { eventsForBeat, type Style } from './styles';

/** The slice of Tone.js the metronome uses (the real module is cast to it; tests pass a fake clock). */
export interface ClickSynth {
  toDestination(): ClickSynth;
  triggerAttackRelease(freq: number, duration: number, time: number, velocity: number): unknown;
  triggerRelease(time: number): unknown;
  dispose(): unknown;
}
export interface ToneLike {
  /** The earliest time Tone schedules at: the context's currentTime plus Tone's lookAhead (0.1 s). */
  now(): number;
  /** The context's currentTime: what is being heard right now. */
  immediate(): number;
  start(): Promise<void>;
  getContext(): { state: string };
  Synth: new (options: {
    oscillator: { type: 'sine' | 'triangle' };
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
  /** A backing track instead of the click (null: the click). Sets the style's meter; a new bar starts on the next beat. */
  setStyle(style: Style | null): void;
  /** Called when a beat is scheduled; delayMs = time from now until it is heard; bar counts from 0. Returns an unsubscribe. */
  onBeat(cb: (beat: number, accent: Accent, delayMs: number, bar: number) => void): () => void;
  dispose(): void;
}

/** How often the scheduler wakes up, and how far ahead of the audio clock it schedules clicks. */
const TICK_MS = 25;
const LOOKAHEAD_S = 0.1;
/** First click a little after Start, so it is never scheduled in the past. */
const START_DELAY_S = 0.05;
const CLICK_LEN_S = 0.06;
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
export function createMetronomeEngine(deps: { tone?: ToneLike; band?: (tone: ToneLike) => Band } = {}): MetronomeEngine {
  let bpm = DEFAULT_BPM;
  let meter: Meter = DEFAULT_METER;
  let style: Style | null = null;
  let band: Band | null = null;
  let bar = 0;
  /** Building the band failed this run: the click plays, without retrying on every beat. */
  let bandFailed = false;
  const makeBand = deps.band ?? ((t: ToneLike) => createToneBand(t as unknown as BandTone));
  /** The band, built on first need; null (the click plays) if it cannot be built. */
  const ensureBand = (): Band | null => {
    if (!band && tone && !bandFailed) {
      try {
        band = makeBand(tone);
      } catch {
        band = null;
        bandFailed = true;
      }
    }
    return band;
  };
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
  const listeners = new Set<(beat: number, accent: Accent, delayMs: number, bar: number) => void>();

  function tick(): void {
    if (!running || !tone || !synth) return;
    const now = tone.now();
    const heard = tone.immediate();
    while (running && synth) {
      let time = lastTime === null ? now + START_DELAY_S : lastTime + 60 / bpm;
      // After a stall (frozen tab) do not burst the missed clicks: pick up from now.
      if (time < now) time = now + START_DELAY_S / 5;
      if (time >= now + LOOKAHEAD_S) break;
      const accent = accentOf(meter, beat);
      const b = style ? ensureBand() : null;
      if (style && b) {
        const beatLen = 60 / bpm;
        for (const e of eventsForBeat(style, bar, beat)) b.play(e, time + e.at * beatLen, beatLen);
      } else {
        const { freq, velocity } = CLICK[accent];
        try {
          synth.triggerAttackRelease(freq, CLICK_LEN_S, time, velocity);
        } catch {
          /* audio failure must never break the screen */
        }
      }
      const delayMs = Math.max(0, (time - heard) * 1000);
      lastTime = time;
      const current = beat;
      const currentBar = bar;
      beat = (beat + 1) % beatsPerBar(meter);
      if (beat === 0) bar++;
      // A listener may stop() or dispose(): the loop condition then ends scheduling at once.
      for (const cb of [...listeners]) {
        try {
          cb(current, accent, delayMs, currentBar);
        } catch {
          /* a UI bug must not stop the clicks */
        }
      }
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
    bar = 0;
    bandFailed = false;
    const playing = band;
    band = null;
    try {
      playing?.dispose(tone?.immediate() ?? 0);
    } catch {
      /* ignore */
    }
    // Silence clicks already handed to the audio clock: release now, then drop the synth with them.
    const s = synth;
    synth = null;
    if (s) {
      try {
        s.triggerRelease(tone?.immediate() ?? 0);
      } catch {
        /* ignore */
      }
      try {
        s.dispose();
      } catch {
        /* ignore */
      }
    }
  }

  async function boot(gen: number): Promise<boolean> {
    preferPlayback(); // iPhone: the click must not be muted by the silent switch
    try {
      const t = (tone ??= await loadTone());
      if (t.getContext().state !== 'running') await t.start();
      if (gen !== generation || disposed) return false;
      // A soft woodblock-like tick; accents differ by pitch and velocity.
      synth = new t.Synth({
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.004, decay: 0.05, sustain: 0, release: 0.02 },
        volume: -10,
      }).toDestination();
      running = true;
      lastTime = null;
      beat = 0;
      tick();
      // A listener may have stopped us during the first beat: then no timer at all.
      if (!running || gen !== generation) return false;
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
      if (m === meter || style) return; // a style keeps its own meter
      meter = m;
      beat = 0; // the next scheduled beat starts a new bar
    },
    setStyle(next) {
      if (next === style) return;
      style = next;
      if (!next && band) {
        // Back to the click: fade the band out now rather than keeping its synths until Stop.
        const playing = band;
        band = null;
        try {
          playing.dispose(tone?.immediate() ?? 0);
        } catch {
          /* ignore */
        }
      }
      if (next) meter = next.meter;
      beat = 0; // the next scheduled beat starts a new bar, from the top of the progression
      bar = 0;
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
