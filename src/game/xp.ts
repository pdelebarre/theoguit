import type { DayKey, ProgressState } from './progress';
import { applyDay } from './streak';

export const XP_FIRST_TRY = 10;
export const XP_AFTER_RETRY = 5;
export const XP_PERFECT_BONUS = 10;

/** Daily goals: Casual 20 XP (~5 min), Regular 50 (~10 min), Serious 100 (~20 min). */
export const DAILY_GOALS = [20, 50, 100] as const;

export function lessonXp(results: { firstTry: boolean }[]): {
  base: number;
  bonus: number;
  total: number;
} {
  const base = results.reduce((n, r) => n + (r.firstTry ? XP_FIRST_TRY : XP_AFTER_RETRY), 0);
  const bonus = results.length > 0 && results.every((r) => r.firstTry) ? XP_PERFECT_BONUS : 0;
  return { base, bonus, total: base + bonus };
}

export function addXp(s: ProgressState, xp: number, today: DayKey): ProgressState {
  const dayXp = (s.xpByDay[today] ?? 0) + xp;
  return {
    ...s,
    xpTotal: s.xpTotal + xp,
    xpByDay: { ...s.xpByDay, [today]: dayXp },
    streak: applyDay(s.streak, today, dayXp >= s.settings.dailyGoalXp),
  };
}
