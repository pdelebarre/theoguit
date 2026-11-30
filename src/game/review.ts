import { overdueDays } from './mastery';
import type { DayKey, ItemStat, ProgressState } from './progress';

export interface ReviewSlot {
  skillId: string;
  itemId?: string;
}

const accuracy = (s: ItemStat) => (s.seen === 0 ? 0 : s.correct / s.seen);

/** Items from decayed skills (most overdue skill first, weakest items first); topped up with fresh `{ skillId }` slots. */
export function selectReviewItems(state: ProgressState, today: DayKey, n = 10): ReviewSlot[] {
  const decayed = Object.entries(state.skills)
    .map(([skillId, sk]) => ({ skillId, overdue: overdueDays(sk, today) ?? 0 }))
    .filter((s) => s.overdue > 0)
    .sort((a, b) => b.overdue - a.overdue || a.skillId.localeCompare(b.skillId));
  if (decayed.length === 0) return [];

  const out: ReviewSlot[] = [];
  for (const { skillId } of decayed) {
    const items = Object.entries(state.items)
      .filter(([, st]) => st.skillId === skillId)
      .sort(
        ([, a], [, b]) =>
          accuracy(a) - accuracy(b) || (a.lastSeen < b.lastSeen ? -1 : a.lastSeen > b.lastSeen ? 1 : 0),
      );
    for (const [itemId] of items) out.push({ skillId, itemId });
  }
  const picked = out.slice(0, n);
  for (let i = 0; picked.length < n; i++) {
    picked.push({ skillId: decayed[i % decayed.length]!.skillId });
  }
  return picked;
}
