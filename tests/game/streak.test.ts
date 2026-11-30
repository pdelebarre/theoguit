import { describe, expect, it } from 'vitest';
import { applyDay, streakStatus } from '../../src/game/streak';
import { initialState } from '../../src/game/progress';
import type { Streak } from '../../src/game/streak';

const base = (): Streak => initialState('en').streak;
const days = (s: Streak, list: string[]) => list.reduce((acc, d) => applyDay(acc, d, true), s);
const consecutive = (n: number) =>
  Array.from({ length: n }, (_, i) => `2026-02-${String(i + 1).padStart(2, '0')}`);

describe('applyDay', () => {
  it('two consecutive days -> 2', () => {
    expect(days(base(), ['2026-02-01', '2026-02-02']).current).toBe(2);
  });
  it('gap with 0 freezes resets to 1', () => {
    expect(days(base(), ['2026-02-01', '2026-02-03']).current).toBe(1);
  });
  it('gap with 1 freeze keeps streak (frozen day not counted) and consumes it', () => {
    const s = days({ ...base(), freezes: 1 }, ['2026-02-01', '2026-02-03']);
    expect(s.current).toBe(2);
    expect(s.freezes).toBe(0);
  });
  it('7 days earns a freeze', () => {
    expect(days(base(), consecutive(7)).freezes).toBe(1);
  });
  it('21 days caps freezes at 2', () => {
    const s = days(base(), consecutive(21));
    expect(s.freezes).toBe(2);
    expect(s.current).toBe(21);
  });
  it('same day twice counts once', () => {
    expect(days(base(), ['2026-02-01', '2026-02-01']).current).toBe(1);
  });
  it('goal not met leaves state unchanged', () => {
    const s = days(base(), ['2026-02-01']);
    expect(applyDay(s, '2026-02-02', false)).toEqual(s);
  });
  it('tracks best', () => {
    const s = days(base(), ['2026-02-01', '2026-02-02', '2026-02-03', '2026-02-10']);
    expect(s.current).toBe(1);
    expect(s.best).toBe(3);
  });
});

describe('streakStatus', () => {
  const s = days(base(), ['2026-02-01', '2026-02-02']);
  it('met today', () => {
    expect(streakStatus(s, '2026-02-02')).toEqual({ current: 2, atRisk: false, goalMet: true });
  });
  it('at risk next day', () => {
    expect(streakStatus(s, '2026-02-03')).toEqual({ current: 2, atRisk: true, goalMet: false });
  });
  it('broken after gap beyond freezes', () => {
    expect(streakStatus(s, '2026-02-05')).toEqual({ current: 0, atRisk: false, goalMet: false });
  });
  it('freeze covers gap in display', () => {
    const f = { ...s, freezes: 1 };
    expect(streakStatus(f, '2026-02-04').current).toBe(2);
  });
});
