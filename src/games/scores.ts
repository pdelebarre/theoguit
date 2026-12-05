/** Best scores and the daily game-XP allowance, kept on this device only. */
import type { DayKey } from '../game/progress';
import { GAME_XP_PER_DAY } from '../game/xp';
import type { Input, Mode, Range } from './pools';

export type ScoreKey = `${Mode}:${Range}:${Input}`;
export interface Best {
  score: number;
  day: DayKey;
}
interface Saved {
  v: 1;
  best: Record<string, Best>;
  xpDay: DayKey;
  xpToday: number;
}

const KEY = 'theoguit.games';
const empty = (): Saved => ({ v: 1, best: {}, xpDay: '', xpToday: 0 });

const isBest = (b: unknown): b is Best =>
  typeof b === 'object' &&
  b !== null &&
  Number.isInteger((b as Best).score) &&
  (b as Best).score > 0 &&
  typeof (b as Best).day === 'string';

/** Whatever is stored, cleaned: bad entries are dropped, bad data reads as empty. */
function read(): Saved {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (typeof raw !== 'object' || raw === null || (raw as Saved).v !== 1) return empty();
    const r = raw as Partial<Saved>;
    const best: Record<string, Best> = {};
    if (typeof r.best === 'object' && r.best !== null) {
      for (const [k, b] of Object.entries(r.best)) if (isBest(b)) best[k] = { score: b.score, day: b.day };
    }
    const xpToday = typeof r.xpToday === 'number' && r.xpToday >= 0 ? r.xpToday : 0;
    return { v: 1, best, xpDay: typeof r.xpDay === 'string' ? r.xpDay : '', xpToday };
  } catch {
    return empty();
  }
}

function write(s: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked: the game still ends normally */
  }
}

export function readBest(key: ScoreKey): Best | null {
  return read().best[key] ?? null;
}

/** Saves `score` if it beats the best for `key`; true when it is a new best. */
export function saveIfBest(key: ScoreKey, score: number, day: DayKey): boolean {
  if (!Number.isInteger(score) || score <= 0) return false;
  const s = read();
  if ((s.best[key]?.score ?? 0) >= score) return false;
  write({ ...s, best: { ...s.best, [key]: { score, day } } });
  return true;
}

/** How much of `wanted` XP fits under the day's game allowance; records what was granted. */
export function grantGameXp(wanted: number, day: DayKey): number {
  const s = read();
  const used = s.xpDay === day ? s.xpToday : 0;
  const granted = Math.max(0, Math.min(Math.floor(wanted), GAME_XP_PER_DAY - used));
  write({ ...s, xpDay: day, xpToday: used + granted });
  return granted;
}
