import { daysBetween } from './progress';
import type { DayKey, ProgressState } from './progress';

export type Streak = ProgressState['streak'];

const FREEZE_EVERY_DAYS = 7;
const MAX_FREEZES = 2;

/** Update the streak for `today`. `lastDay` is the last day the goal was met. */
export function applyDay(streak: Streak, today: DayKey, goalMetToday: boolean): Streak {
  if (!goalMetToday || streak.lastDay === today) return streak;
  let { current, best, freezes, daysSinceFreezeEarned } = streak;
  if (streak.lastDay) {
    const missed = daysBetween(streak.lastDay, today) - 1;
    if (missed > 0) {
      if (missed <= freezes) {
        freezes -= missed;
      } else {
        current = 0;
        daysSinceFreezeEarned = 0;
      }
    }
  }
  current += 1;
  best = Math.max(best, current);
  daysSinceFreezeEarned += 1;
  if (daysSinceFreezeEarned >= FREEZE_EVERY_DAYS) {
    freezes = Math.min(MAX_FREEZES, freezes + 1);
    daysSinceFreezeEarned = 0;
  }
  return { current, best, lastDay: today, freezes, daysSinceFreezeEarned };
}

export function streakStatus(
  s: Streak,
  today: DayKey,
): { current: number; atRisk: boolean; goalMet: boolean } {
  const goalMet = s.lastDay === today;
  const broken = s.lastDay !== undefined && daysBetween(s.lastDay, today) - 1 > s.freezes;
  const current = broken ? 0 : s.current;
  return { current, atRisk: !goalMet && current > 0, goalMet };
}
