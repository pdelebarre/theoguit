import { defaultNaming } from '../theory';
import type { Locale, NoteNaming } from '../theory';

/** Local calendar day, `YYYY-MM-DD`. */
export type DayKey = string;

export function localDay(d: Date): DayKey {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Calendar days from a to b, computed from Y/M/D (DST-safe). */
export function daysBetween(a: DayKey, b: DayKey): number {
  const utc = (k: DayKey) => {
    const [y = 0, m = 1, d = 1] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

export interface SkillState {
  level: 0 | 1 | 2 | 3;
  lastPracticed?: DayKey;
  intervalDays: number;
  lowReviews: number;
}

export interface ItemStat {
  seen: number;
  correct: number;
  lastSeen: DayKey;
  /** Skill the item was practised in (set by recordItem). */
  skillId?: string;
}

export interface ProgressState {
  version: 1;
  settings: {
    locale: Locale;
    naming: NoteNaming;
    dailyGoalXp: 20 | 50 | 100;
    theme: 'system' | 'light' | 'dark';
    onboarded: boolean;
    soundOn: boolean;
  };
  xpTotal: number;
  xpByDay: Record<DayKey, number>;
  streak: {
    current: number;
    best: number;
    lastDay?: DayKey;
    freezes: number;
    daysSinceFreezeEarned: number;
  };
  skills: Record<string, SkillState>;
  items: Record<string, ItemStat>;
  achievements: Record<string, DayKey>;
  placement: { theory?: number; guitar?: number };
}

export function initialState(locale: Locale): ProgressState {
  return {
    version: 1,
    settings: {
      locale,
      naming: defaultNaming(locale),
      dailyGoalXp: 50,
      theme: 'system',
      onboarded: false,
      soundOn: true,
    },
    xpTotal: 0,
    xpByDay: {},
    streak: { current: 0, best: 0, freezes: 0, daysSinceFreezeEarned: 0 },
    skills: {},
    items: {},
    achievements: {},
    placement: {},
  };
}
