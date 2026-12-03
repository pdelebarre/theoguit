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

export interface MicReport {
  id: string;
  itemId: string;
  kind: 'note' | 'chord' | 'power';
  /** ISO timestamp. */
  at: string;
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
  /** ISO timestamp of the last change to any progress. */
  updatedAt: string;
  /** ISO timestamp of the last change to `settings` only. */
  settingsUpdatedAt: string;
  /** Account that owns this progress; null for guests. */
  ownerId: string | null;
  micReports: MicReport[];
  /**
   * ISO timestamp of the last "Reset progress" (epoch if never). A tombstone for sync: progress last
   * changed before another copy's reset is dropped when the two are merged.
   */
  resetAt: string;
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
    updatedAt: new Date(0).toISOString(),
    settingsUpdatedAt: new Date(0).toISOString(),
    ownerId: null,
    micReports: [],
    resetAt: new Date(0).toISOString(),
  };
}
