import { beforeEach, describe, expect, it } from 'vitest';
import { grantGameXp, readBest, saveIfBest } from '../../src/games/scores';
import { GAME_XP_PER_DAY } from '../../src/game/xp';

const KEY = 'theoguit.games';
beforeEach(() => localStorage.clear());

describe('best scores', () => {
  it('kept per key and only raised', () => {
    expect(readBest('race:low:tap')).toBeNull();
    expect(saveIfBest('race:low:tap', 5, '2026-12-05')).toBe(true);
    expect(saveIfBest('race:low:tap', 3, '2026-12-06')).toBe(false);
    expect(saveIfBest('race:low:tap', 5, '2026-12-06')).toBe(false);
    expect(readBest('race:low:tap')).toEqual({ score: 5, day: '2026-12-05' });
    expect(readBest('race:low:mic')).toBeNull();
    expect(saveIfBest('race:low:tap', 8, '2026-12-07')).toBe(true);
    expect(readBest('race:low:tap')?.score).toBe(8);
  });

  it('a score of 0 is not a best', () => {
    expect(saveIfBest('score:neck:tap', 0, '2026-12-05')).toBe(false);
    expect(readBest('score:neck:tap')).toBeNull();
  });

  it.each([
    ['not json', '{oops'],
    ['wrong version', JSON.stringify({ v: 2, best: { 'race:low:tap': { score: 9, day: 'x' } } })],
    ['negative', JSON.stringify({ v: 1, best: { 'race:low:tap': { score: -3, day: '2026-12-05' } }, xpDay: '', xpToday: 0 })],
    ['wrong shape', JSON.stringify({ v: 1, best: 'nope' })],
  ])('bad data (%s) reads as empty and can be written over', (_n, raw) => {
    localStorage.setItem(KEY, raw);
    expect(readBest('race:low:tap')).toBeNull();
    expect(() => saveIfBest('race:low:tap', 2, '2026-12-05')).not.toThrow();
    expect(readBest('race:low:tap')?.score).toBe(2);
  });
});

describe('daily game XP cap', () => {
  it('grants up to 20 a day across games, and resets the next day', () => {
    expect(GAME_XP_PER_DAY).toBe(20);
    expect(grantGameXp(15, '2026-12-05')).toBe(15);
    expect(grantGameXp(10, '2026-12-05')).toBe(5);
    expect(grantGameXp(4, '2026-12-05')).toBe(0);
    expect(grantGameXp(4, '2026-12-06')).toBe(4);
  });

  it('keeps best scores when granting XP', () => {
    saveIfBest('coach:low:tap', 12, '2026-12-05');
    grantGameXp(3, '2026-12-05');
    expect(readBest('coach:low:tap')?.score).toBe(12);
  });
});
