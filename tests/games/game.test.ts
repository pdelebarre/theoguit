import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/content/rng';
import {
  COACH_LEN,
  RACE_MS,
  answer,
  comboOf,
  createGame,
  fix,
  pause,
  resume,
  tick,
  timeLeft,
  type GameState,
} from '../../src/games/game';
import type { Mode } from '../../src/games/pools';

const rng = createRng(11);
const start = (mode: Mode, input: 'tap' | 'mic' = 'tap', range: 'low' | 'neck' = 'low') =>
  createGame({ mode, range, input, kinds: ['find', 'name'] }, rng, 0);

describe('any mode', () => {
  it('never asks the same spot twice in a row', () => {
    let s = start('race');
    let prev = s.question.itemId;
    for (let i = 0; i < 200; i++) {
      s = answer(s, true, 10, rng);
      expect(s.question.itemId).not.toBe(prev);
      prev = s.question.itemId;
    }
  });

  it('an answer after the end changes nothing', () => {
    let s = start('race');
    s = tick(s, RACE_MS, rng);
    expect(s.over).toBe(true);
    expect(answer(s, true, RACE_MS + 1, rng)).toBe(s);
  });

  it('pausing keeps the time left', () => {
    let s = start('race');
    s = pause(s, 10_000);
    const left = timeLeft(s, 10_000);
    expect(answer(s, true, 12_000, rng)).toBe(s);
    s = resume(s, 25_000);
    expect(timeLeft(s, 25_000)).toBe(left);
    expect(tick(s, 59_000, rng).over).toBe(false);
  });

  it('combo steps', () => {
    expect([1, 4, 5, 9, 10, 19, 20, 50].map(comboOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe('race', () => {
  it('counts right answers for 60 s', () => {
    let s = start('race');
    for (let i = 0; i < 10; i++) s = answer(s, true, 1000 * i, rng);
    s = tick(s, 59_999, rng);
    expect(s.over).toBe(false);
    s = tick(s, 60_000, rng);
    expect(s.over).toBe(true);
    expect(s.right).toBe(10);
  });

  it('a wrong answer costs 2 s', () => {
    let s = start('race');
    s = answer(s, false, 1000, rng);
    expect(s.endsAt).toBe(58_000);
    expect(s.fixing).toBe(false);
  });
});

describe('high score', () => {
  it('scores speed and combo', () => {
    let s = start('score');
    s = answer(s, true, 1000, rng);
    expect(s.score).toBe(183); // 100 + round(100 * 5000 / 6000)
    for (let i = 0; i < 3; i++) s = answer(s, true, 1000, rng); // answered at once: full speed bonus
    const before = s.score;
    s = answer(s, true, 1000, rng); // 5th right in a row: x2
    expect(s.score - before).toBe(400);
  });

  it('the time limit shrinks by 0.2 s per right answer, down to its floor', () => {
    let s = start('score');
    for (let i = 0; i < 3; i++) s = answer(s, true, 0, rng);
    expect(s.limitMs).toBe(5400);
    for (let i = 0; i < 40; i++) s = answer(s, true, 0, rng);
    expect(s.limitMs).toBe(2500);
    let m = start('score', 'mic');
    expect(m.limitMs).toBe(8000);
    for (let i = 0; i < 40; i++) m = answer(m, true, 0, rng);
    expect(m.limitMs).toBe(4000);
  });

  it('a timeout costs a life and the combo; three misses end it', () => {
    let s = start('score');
    for (let i = 0; i < 5; i++) s = answer(s, true, 0, rng);
    const limit = s.limitMs;
    s = tick(s, limit - 1, rng);
    expect(s.lives).toBe(3);
    s = tick(s, limit, rng);
    expect(s.lives).toBe(2);
    expect(s.streak).toBe(0);
    s = answer(s, false, limit + 10, rng);
    s = answer(s, false, limit + 20, rng);
    expect(s.over).toBe(true);
  });

  it('the answer delay is not counted against the next question', () => {
    let s = start('score');
    s = answer(s, true, 1000, rng, 1400);
    expect(timeLeft(s, 1200)).toBe(s.limitMs);
    expect(tick(s, 1400 + s.limitMs - 1, rng).lives).toBe(3);
  });

  it('gets harder every 8 right answers, up to the last step', () => {
    let s = start('score', 'tap', 'neck');
    for (let i = 0; i < 7; i++) s = answer(s, true, 0, rng);
    expect(s.level).toBe(0);
    s = answer(s, true, 0, rng);
    expect(s.level).toBe(1);
    for (let i = 0; i < 80; i++) s = answer(s, true, 0, rng);
    expect(s.level).toBe(4);
  });
});

describe('coaching', () => {
  const coach = () => start('coach');

  it('a miss waits for the fix, then the note comes back 3 questions later', () => {
    let s: GameState = coach();
    const missed = s.question;
    s = answer(s, false, 0, rng);
    expect(s.fixing).toBe(true);
    expect(answer(s, true, 0, rng)).toBe(s);
    s = fix(s, rng);
    expect(s.fixing).toBe(false);
    expect(s.asked).toBe(1);
    s = answer(s, true, 0, rng); // q1
    s = answer(s, true, 0, rng); // q2
    expect(s.question.itemId).toBe(missed.itemId); // q3
    s = answer(s, true, 0, rng);
    expect(s.comeback).toHaveLength(1); // once more near the end
    while (s.asked < COACH_LEN - 2) s = answer(s, true, 0, rng);
    expect(s.question.itemId).toBe(missed.itemId);
    s = answer(s, true, 0, rng);
    expect(s.comeback).toHaveLength(0);
  });

  it('ends after exactly 15 questions; right counts first-try rights only', () => {
    let s = coach();
    s = answer(s, false, 0, rng);
    s = fix(s, rng);
    while (!s.over) {
      s = answer(s, true, 0, rng);
      if (s.fixing) s = fix(s, rng);
    }
    expect(s.asked).toBe(15);
    expect(s.results).toHaveLength(15);
    expect(s.right).toBe(14);
    expect(s.endsAt).toBeNull();
  });

  it('a last-question miss ends the game after the fix', () => {
    let s = coach();
    while (s.asked < COACH_LEN - 1) s = answer(s, true, 0, rng);
    s = answer(s, false, 0, rng);
    expect(s.over).toBe(false);
    s = fix(s, rng);
    expect(s.over).toBe(true);
  });
});
