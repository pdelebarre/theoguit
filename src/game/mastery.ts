import { daysBetween } from './progress';
import type { DayKey, ItemStat, SkillState } from './progress';

export const INTERVAL_BY_LEVEL = { 1: 1, 2: 3, 3: 7 } as const;
export const MAX_INTERVAL = 60;

const PASS = 0.8;
const LOW = 0.5;
const MIN_STRENGTH = 0.3;

/** First completion = bronze (level 1). A completed skill keeps its level; only lastPracticed moves. */
export function completeLesson(skill: SkillState | undefined, today: DayKey): SkillState {
  if (!skill || skill.level === 0) {
    return { level: 1, lastPracticed: today, intervalDays: 1, lowReviews: 0 };
  }
  return { ...skill, lastPracticed: today };
}

export function applyReview(skill: SkillState, accuracy: number, today: DayKey): SkillState {
  if (accuracy >= PASS) {
    const level = Math.min(3, skill.level + 1) as 1 | 2 | 3;
    const intervalDays = Math.min(
      MAX_INTERVAL,
      Math.max(INTERVAL_BY_LEVEL[level], skill.intervalDays * 2),
    );
    return { level, lastPracticed: today, intervalDays, lowReviews: 0 };
  }
  const level = Math.max(1, skill.level - 1) as 1 | 2;
  return {
    level,
    lastPracticed: today,
    intervalDays: 1,
    lowReviews: accuracy < LOW ? skill.lowReviews + 1 : skill.lowReviews,
  };
}

/** Days past the due date (<= 0 when still fresh); undefined if never practised. */
export function overdueDays(skill: SkillState, today: DayKey): number | undefined {
  if (skill.level === 0 || !skill.lastPracticed) return undefined;
  return daysBetween(skill.lastPracticed, today) - skill.intervalDays;
}

export function isDecayed(skill: SkillState, today: DayKey): boolean {
  const o = overdueDays(skill, today);
  return o !== undefined && o > 0;
}

/** 1 when fresh, linearly down to 0.3 once overdue by a full interval; 0 for unlearned skills. */
export function strength(skill: SkillState, today: DayKey): number {
  const o = overdueDays(skill, today);
  if (o === undefined) return 0;
  if (o <= 0) return 1;
  const t = Math.min(1, o / skill.intervalDays);
  return 1 - t * (1 - MIN_STRENGTH);
}

export function needsGoBack(skill: SkillState): boolean {
  return skill.lowReviews >= 2;
}

export function recordItem(
  items: Record<string, ItemStat>,
  itemId: string,
  correct: boolean,
  today: DayKey,
  skillId?: string,
): Record<string, ItemStat> {
  const prev = items[itemId];
  const next: ItemStat = {
    seen: (prev?.seen ?? 0) + 1,
    correct: (prev?.correct ?? 0) + (correct ? 1 : 0),
    lastSeen: today,
  };
  const sid = skillId ?? prev?.skillId;
  if (sid !== undefined) next.skillId = sid;
  return { ...items, [itemId]: next };
}
