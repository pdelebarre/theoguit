import { describe, expect, it } from 'vitest';
import { addXp } from '../../src/game/xp';
import { lessonXp } from '../../src/game/xp';
import { daysBetween, initialState, localDay } from '../../src/game/progress';

describe('lessonXp', () => {
  it('perfect 10 first-try gives 110', () => {
    const r = lessonXp(Array.from({ length: 10 }, () => ({ firstTry: true })));
    expect(r).toEqual({ base: 100, bonus: 10, total: 110 });
  });
  it('one retry gives 95 and no bonus', () => {
    const rs = Array.from({ length: 10 }, (_, i) => ({ firstTry: i !== 0 }));
    expect(lessonXp(rs)).toEqual({ base: 95, bonus: 0, total: 95 });
  });
});

describe('day helpers', () => {
  it('localDay formats local date', () => {
    expect(localDay(new Date(2026, 0, 1, 23, 59))).toBe('2026-01-01');
  });
  it('daysBetween is DST-safe', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
  });
});

describe('initialState / addXp', () => {
  it('uses locale defaults', () => {
    const s = initialState('de');
    expect(s.settings).toMatchObject({ naming: 'german', dailyGoalXp: 50, theme: 'system', onboarded: false });
    expect(s.version).toBe(1);
  });
  it('accumulates xp and marks streak when goal reached', () => {
    let s = initialState('en');
    s = addXp(s, 30, '2026-01-01');
    expect(s.streak.current).toBe(0);
    s = addXp(s, 20, '2026-01-01');
    expect(s.xpTotal).toBe(50);
    expect(s.xpByDay['2026-01-01']).toBe(50);
    expect(s.streak.current).toBe(1);
    s = addXp(s, 20, '2026-01-01');
    expect(s.streak.current).toBe(1);
  });
});
