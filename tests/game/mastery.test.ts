import { describe, expect, it } from 'vitest';
import {
  MAX_INTERVAL,
  applyReview,
  completeLesson,
  isDecayed,
  needsGoBack,
  recordItem,
  strength,
} from '../../src/game/mastery';
import type { SkillState } from '../../src/game/progress';

describe('completeLesson', () => {
  it('bronze lesson: level 1, interval 1, lastPracticed set', () => {
    expect(completeLesson(undefined, '2026-03-01')).toEqual({
      level: 1,
      lastPracticed: '2026-03-01',
      intervalDays: 1,
      lowReviews: 0,
    });
  });
  it('already completed skill keeps its level, updates lastPracticed', () => {
    const s: SkillState = { level: 2, lastPracticed: '2026-03-01', intervalDays: 3, lowReviews: 0 };
    expect(completeLesson(s, '2026-03-05')).toEqual({ ...s, lastPracticed: '2026-03-05' });
  });
});

describe('applyReview', () => {
  it('good reviews climb levels and double intervals up to the cap', () => {
    let s = completeLesson(undefined, '2026-03-01');
    const seen: [number, number][] = [];
    for (let i = 0; i < 7; i++) {
      s = applyReview(s, 0.9, '2026-03-02');
      seen.push([s.level, s.intervalDays]);
    }
    expect(seen).toEqual([
      [2, 3],
      [3, 7],
      [3, 14],
      [3, 28],
      [3, 56],
      [3, MAX_INTERVAL],
      [3, MAX_INTERVAL],
    ]);
  });
  it('0.6 from level 3 -> level 2, interval 1, lowReviews unchanged', () => {
    const s: SkillState = { level: 3, lastPracticed: '2026-03-01', intervalDays: 28, lowReviews: 1 };
    expect(applyReview(s, 0.6, '2026-03-10')).toEqual({
      level: 2,
      lastPracticed: '2026-03-10',
      intervalDays: 1,
      lowReviews: 1,
    });
  });
  it('never drops below level 1', () => {
    const s = completeLesson(undefined, '2026-03-01');
    expect(applyReview(s, 0.2, '2026-03-02').level).toBe(1);
  });
  it('passing resets lowReviews', () => {
    const s: SkillState = { level: 1, lastPracticed: '2026-03-01', intervalDays: 1, lowReviews: 2 };
    expect(applyReview(s, 0.8, '2026-03-02').lowReviews).toBe(0);
  });
});

describe('needsGoBack', () => {
  it('true after two reviews under 0.5', () => {
    let s = completeLesson(undefined, '2026-03-01');
    s = applyReview(s, 0.4, '2026-03-02');
    expect(needsGoBack(s)).toBe(false);
    s = applyReview(s, 0.1, '2026-03-03');
    expect(needsGoBack(s)).toBe(true);
  });
});

describe('isDecayed / strength', () => {
  const s = completeLesson(undefined, '2026-03-01');
  it('not decayed the day after, decayed two days later', () => {
    expect(isDecayed(s, '2026-03-02')).toBe(false);
    expect(isDecayed(s, '2026-03-03')).toBe(true);
  });
  it('level 0 / never practised is not decayed and has strength 0', () => {
    const z: SkillState = { level: 0, intervalDays: 1, lowReviews: 0 };
    expect(isDecayed(z, '2030-01-01')).toBe(false);
    expect(strength(z, '2030-01-01')).toBe(0);
  });
  it('strength 1 when fresh, fades linearly to 0.3 and clamps', () => {
    const w: SkillState = { level: 3, lastPracticed: '2026-03-01', intervalDays: 10, lowReviews: 0 };
    expect(strength(w, '2026-03-11')).toBe(1);
    expect(strength(w, '2026-03-16')).toBeCloseTo(0.65);
    expect(strength(w, '2026-03-21')).toBeCloseTo(0.3);
    expect(strength(w, '2027-01-01')).toBeCloseTo(0.3);
  });
});

describe('recordItem', () => {
  it('creates and updates stats without mutating input', () => {
    const a = recordItem({}, 'i1', true, '2026-03-01', 'sk');
    const b = recordItem(a, 'i1', false, '2026-03-02');
    expect(a['i1']).toEqual({ seen: 1, correct: 1, lastSeen: '2026-03-01', skillId: 'sk' });
    expect(b['i1']).toEqual({ seen: 2, correct: 1, lastSeen: '2026-03-02', skillId: 'sk' });
  });
});
