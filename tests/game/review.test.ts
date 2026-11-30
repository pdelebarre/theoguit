import { describe, expect, it } from 'vitest';
import { selectReviewItems } from '../../src/game/review';
import { initialState } from '../../src/game/progress';
import type { ProgressState } from '../../src/game/progress';

function state(): ProgressState {
  const s = initialState('en');
  s.skills['a'] = { level: 2, lastPracticed: '2026-03-01', intervalDays: 3, lowReviews: 0 };
  s.items = {
    good: { seen: 4, correct: 4, lastSeen: '2026-03-01', skillId: 'a' },
    bad: { seen: 5, correct: 1, lastSeen: '2026-03-01', skillId: 'a' },
    mid: { seen: 2, correct: 1, lastSeen: '2026-03-01', skillId: 'a' },
  };
  return s;
}

describe('selectReviewItems', () => {
  it('returns [] when nothing is decayed', () => {
    expect(selectReviewItems(state(), '2026-03-03')).toEqual([]);
  });
  it('weakest items first, then fills with fresh slots up to n', () => {
    const r = selectReviewItems(state(), '2026-03-10', 5);
    expect(r).toEqual([
      { skillId: 'a', itemId: 'bad' },
      { skillId: 'a', itemId: 'mid' },
      { skillId: 'a', itemId: 'good' },
      { skillId: 'a' },
      { skillId: 'a' },
    ]);
  });
  it('ties on accuracy break by oldest lastSeen', () => {
    const s = state();
    s.items = {
      new: { seen: 1, correct: 0, lastSeen: '2026-03-05', skillId: 'a' },
      old: { seen: 1, correct: 0, lastSeen: '2026-03-02', skillId: 'a' },
    };
    expect(selectReviewItems(s, '2026-03-10', 2).map((x) => x.itemId)).toEqual(['old', 'new']);
  });
  it('most overdue skill first; ignores items of non-decayed skills', () => {
    const s = state();
    s.skills['b'] = { level: 1, lastPracticed: '2026-02-01', intervalDays: 1, lowReviews: 0 };
    s.skills['c'] = { level: 1, lastPracticed: '2026-03-09', intervalDays: 7, lowReviews: 0 };
    s.items['bi'] = { seen: 1, correct: 1, lastSeen: '2026-03-01', skillId: 'b' };
    s.items['cb'] = { seen: 1, correct: 0, lastSeen: '2026-03-01', skillId: 'c' };
    const r = selectReviewItems(s, '2026-03-10', 4);
    expect(r[0]).toEqual({ skillId: 'b', itemId: 'bi' });
    expect(r.some((x) => x.skillId === 'c')).toBe(false);
    expect(r.length).toBe(4);
  });
  it('truncates to n', () => {
    expect(selectReviewItems(state(), '2026-03-10', 2)).toHaveLength(2);
  });
});
