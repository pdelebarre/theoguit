/** Pure metronome logic: tempo, meters, tap tempo and saved settings. */

export type Meter = '2/4' | '3/4' | '4/4' | '6/8';
export type Accent = 'strong' | 'medium' | 'weak';

export const BPM_MIN = 40;
export const BPM_MAX = 240;
export const DEFAULT_BPM = 96;
export const DEFAULT_METER: Meter = '4/4';
export const METERS: readonly Meter[] = ['2/4', '3/4', '4/4', '6/8'];

/** Rounds to a whole BPM within 40..240 (NaN → the default). */
export function clampBpm(n: number): number {
  if (Number.isNaN(n)) return DEFAULT_BPM;
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(n)));
}

/** Lower bound (inclusive) of each tempo name, slowest first. */
const TEMPO_NAMES: readonly [number, string][] = [
  [0, 'largo'],
  [60, 'adagio'],
  [76, 'andante'],
  [108, 'moderato'],
  [120, 'allegro'],
  [168, 'presto'],
];

/** The Italian tempo name for a BPM, as an i18n key suffix (e.g. 'andante'). */
export function tempoName(bpm: number): string {
  let name = TEMPO_NAMES[0]![1];
  for (const [from, n] of TEMPO_NAMES) if (bpm >= from) name = n;
  return name;
}

export function beatsPerBar(m: Meter): number {
  return Number(m.split('/')[0]);
}

/** Beat 0 is strong; in 6/8 the second pulse (beat 3) gets a lighter accent. */
export function accentOf(m: Meter, beat: number): Accent {
  if (beat === 0) return 'strong';
  if (m === '6/8' && beat === 3) return 'medium';
  return 'weak';
}

const TAP_RESET_MS = 2000;
const TAP_WINDOW = 4; // intervals averaged
const TAP_ERRATIC = 0.4; // relative change from the running average that starts a new run

/**
 * Tap tempo: from the second tap on, returns the BPM of the recent taps.
 * A pause over 2 s, or a tap far off the current run's tempo, starts a new run.
 */
export function createTapTempo(now: () => number = () => performance.now()): {
  tap(): number | null;
  reset(): void;
} {
  let last: number | null = null;
  let intervals: number[] = [];
  return {
    tap() {
      const t = now();
      const prev = last;
      last = t;
      if (prev === null) return null;
      const d = t - prev;
      if (d <= 0 || d > TAP_RESET_MS) {
        intervals = [];
        return null;
      }
      if (intervals.length > 0) {
        const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        if (Math.abs(d - avg) / avg > TAP_ERRATIC) intervals = [];
      }
      intervals.push(d);
      if (intervals.length > TAP_WINDOW) intervals = intervals.slice(-TAP_WINDOW);
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      return clampBpm(60000 / avg);
    },
    reset() {
      last = null;
      intervals = [];
    },
  };
}

export interface MetronomeSettings {
  bpm: number;
  meter: Meter;
  /** A backing-track style id, or null for the click. Unknown ids are dropped by the screen. */
  style: string | null;
}

const KEY = 'theoguit.metronome';

function defaultStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** Last BPM and meter on this device; defaults when missing, corrupt or unreadable. */
export function loadSettings(storage: Storage | undefined = defaultStorage()): MetronomeSettings {
  const fallback: MetronomeSettings = { bpm: DEFAULT_BPM, meter: DEFAULT_METER, style: null };
  let raw: unknown;
  try {
    const text = storage?.getItem(KEY);
    if (text == null) return fallback;
    raw = JSON.parse(text);
  } catch {
    return fallback;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return fallback;
  const r = raw as { bpm?: unknown; meter?: unknown; style?: unknown };
  return {
    bpm: typeof r.bpm === 'number' && Number.isFinite(r.bpm) ? clampBpm(r.bpm) : DEFAULT_BPM,
    meter: METERS.includes(r.meter as Meter) ? (r.meter as Meter) : DEFAULT_METER,
    style: typeof r.style === 'string' && /^[a-z]{1,24}$/.test(r.style) ? r.style : null,
  };
}

/** Never throws (private mode, quota, blocked storage). */
export function saveSettings(s: MetronomeSettings, storage: Storage | undefined = defaultStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify({ bpm: clampBpm(s.bpm), meter: s.meter, style: s.style }));
  } catch {
    /* settings stay in memory only */
  }
}
