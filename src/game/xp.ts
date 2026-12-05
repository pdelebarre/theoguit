import type { DayKey, ProgressState } from './progress';
import { applyDay } from './streak';

export const XP_FIRST_TRY = 10;
export const XP_AFTER_RETRY = 5;
export const XP_PERFECT_BONUS = 10;
/** Added per answer verified by the microphone (first try or not); never for overrides or the tap fallback. */
export const XP_MIC_BONUS = 5;

/** Most XP the note games give per day, all games together (so lessons still drive the bigger goals). */
export const GAME_XP_PER_DAY = 20;

/** Daily goals: Casual 20 XP (~5 min), Regular 50 (~10 min), Serious 100 (~20 min). */
export const DAILY_GOALS = [20, 50, 100] as const;

export function lessonXp(results: { firstTry: boolean; mic?: boolean }[]): {
  base: number;
  bonus: number;
  micBonus: number;
  total: number;
} {
  const base = results.reduce((n, r) => n + (r.firstTry ? XP_FIRST_TRY : XP_AFTER_RETRY), 0);
  const bonus = results.length > 0 && results.every((r) => r.firstTry) ? XP_PERFECT_BONUS : 0;
  const micBonus = results.filter((r) => r.mic === true).length * XP_MIC_BONUS;
  return { base, bonus, micBonus, total: base + bonus + micBonus };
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
