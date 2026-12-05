/**
 * The note games' rules as a pure state machine. Times are in ms and always passed in by the caller,
 * so the same code runs on a real clock, a fake one, and in tests.
 */
import type { Rng } from '../content/rng';
import type { Exercise } from '../content/types';
import { makeQuestion, steps, type Input, type Mode, type Range, type RoundKind } from './pools';

export const RACE_MS = 60_000;
export const RACE_PENALTY_MS = 2_000;
export const COACH_LEN = 15;
export const LIVES = 3;
export const LEVEL_EVERY = 8;
export const LIMIT: Record<Input, { start: number; min: number }> = {
  tap: { start: 6000, min: 2500 },
  mic: { start: 8000, min: 4000 },
};
export const LIMIT_STEP = 200;
export const POINTS = 100;
export const SPEED_MAX = 100;
/** [streak reached, multiplier], highest first. */
export const COMBO: readonly (readonly [number, 2 | 3 | 4])[] = [
  [20, 4],
  [10, 3],
  [5, 2],
];
/** A missed Coaching question comes back this many questions later. */
const COMEBACK_GAP = 3;

export interface GameConfig {
  mode: Mode;
  range: Range;
  input: Input;
  kinds: RoundKind[];
}

export interface Comeback {
  ex: Exercise;
  /** Index of the question it is asked as. */
  due: number;
  rightInRow: number;
}

export interface GameResult {
  itemId: string;
  skillId: string;
  firstTry: boolean;
  /** How it was answered (a game can switch from the guitar to taps). */
  input: Input;
}

export interface GameState extends GameConfig {
  question: Exercise;
  /** Questions answered so far (a Coaching fix tap is not an answer). */
  asked: number;
  right: number;
  streak: number;
  score: number;
  lives: number;
  level: number;
  limitMs: number;
  /** When the current question was (or will be) shown. */
  questionAt: number;
  /** Race only: when the clock runs out. */
  endsAt: number | null;
  pausedAt: number | null;
  /** Coaching: after a miss, waiting for the learner to tap the right fret. */
  fixing: boolean;
  over: boolean;
  comeback: Comeback[];
  results: GameResult[];
  /** Misses per item id. */
  missed: Record<string, number>;
}

export function comboOf(streak: number): 1 | 2 | 3 | 4 {
  for (const [n, x] of COMBO) if (streak >= n) return x;
  return 1;
}

function stepFor(s: Pick<GameState, 'mode' | 'range' | 'level'>) {
  const all = steps(s.range);
  return s.mode === 'score' ? all[Math.min(s.level, all.length - 1)]! : all[all.length - 1]!;
}

/** A new question: never the same spot twice in a row. */
function fresh(s: Pick<GameState, 'mode' | 'range' | 'level' | 'kinds'>, prev: string | null, rng: Rng): Exercise {
  let ex = makeQuestion(s.range, stepFor(s), rng.pick(s.kinds), rng);
  for (let i = 0; i < 20 && ex.itemId === prev; i++) ex = makeQuestion(s.range, stepFor(s), rng.pick(s.kinds), rng);
  return ex;
}

/** The next question: a due Coaching comeback first, else a fresh one. */
function nextQuestion(s: GameState, rng: Rng): Exercise {
  if (s.mode === 'coach') {
    const due = s.comeback.filter((c) => c.due <= s.asked && c.ex.itemId !== s.question.itemId).sort((a, b) => a.due - b.due)[0];
    if (due) return due.ex;
  }
  return fresh(s, s.question.itemId, rng);
}

export function createGame(cfg: GameConfig, rng: Rng, now: number): GameState {
  const base = { ...cfg, level: 0 };
  return {
    ...base,
    question: fresh(base, null, rng),
    asked: 0,
    right: 0,
    streak: 0,
    score: 0,
    lives: LIVES,
    limitMs: cfg.mode === 'score' ? LIMIT[cfg.input].start : 0,
    questionAt: now,
    endsAt: cfg.mode === 'race' ? now + RACE_MS : null,
    pausedAt: null,
    fixing: false,
    over: false,
    comeback: [],
    results: [],
    missed: {},
  };
}

/** Coaching comeback bookkeeping for the question just answered (index `i`). */
function updateComebacks(list: Comeback[], ex: Exercise, correct: boolean, i: number): Comeback[] {
  const cur = list.find((c) => c.ex === ex);
  const rest = list.filter((c) => c !== cur);
  if (!correct) return [...rest, { ex, due: i + COMEBACK_GAP, rightInRow: 0 }];
  if (!cur) return rest;
  const rightInRow = cur.rightInRow + 1;
  const due = Math.max(i + COMEBACK_GAP, COACH_LEN - 2);
  if (rightInRow >= 2 || due >= COACH_LEN) return rest;
  return [...rest, { ex, due, rightInRow }];
}

/**
 * Answer the current question at `now`. `nextAt` is when the next question will be shown (after the
 * right/wrong flash); High score's timer starts from it. Ignored when over, paused or fixing.
 */
export function answer(s: GameState, correct: boolean, now: number, rng: Rng, nextAt = now): GameState {
  if (s.over || s.pausedAt !== null || s.fixing) return s;
  const i = s.asked;
  const n: GameState = {
    ...s,
    asked: i + 1,
    results: [...s.results, { itemId: s.question.itemId, skillId: s.question.skillId, firstTry: correct, input: s.input }],
  };
  if (correct) {
    n.right = s.right + 1;
    n.streak = s.streak + 1;
    if (s.mode === 'score') {
      const left = Math.max(0, s.limitMs - Math.max(0, now - s.questionAt));
      n.score = s.score + (POINTS + Math.round((SPEED_MAX * left) / s.limitMs)) * comboOf(n.streak);
      n.limitMs = Math.max(LIMIT[s.input].min, s.limitMs - LIMIT_STEP);
      n.level = Math.min(steps(s.range).length - 1, Math.floor(n.right / LEVEL_EVERY));
    }
  } else {
    n.streak = 0;
    n.missed = { ...s.missed, [s.question.itemId]: (s.missed[s.question.itemId] ?? 0) + 1 };
    if (s.mode === 'race' && s.endsAt !== null) n.endsAt = s.endsAt - RACE_PENALTY_MS;
    if (s.mode === 'score') {
      n.lives = s.lives - 1;
      if (n.lives <= 0) n.over = true;
    }
    if (s.mode === 'coach') n.fixing = true;
  }
  if (s.mode === 'coach') {
    n.comeback = updateComebacks(s.comeback, s.question, correct, i);
    if (n.fixing) return n;
    if (n.asked >= COACH_LEN) return { ...n, over: true };
  }
  if (s.mode === 'race' && n.endsAt !== null && now >= n.endsAt) return { ...n, over: true };
  if (n.over) return n;
  return { ...n, question: nextQuestion(n, rng), questionAt: nextAt };
}

/** Coaching: the learner tapped the right fret after a miss; move on. */
export function fix(s: GameState, rng: Rng, nextAt?: number): GameState {
  if (!s.fixing) return s;
  const n = { ...s, fixing: false };
  if (n.asked >= COACH_LEN) return { ...n, over: true };
  return { ...n, question: nextQuestion(n, rng), questionAt: nextAt ?? s.questionAt };
}

/** Clock step: Race ends at `endsAt`; a High score question that runs out is a miss. */
export function tick(s: GameState, now: number, rng: Rng, nextAt = now): GameState {
  if (s.over || s.pausedAt !== null) return s;
  if (s.mode === 'race' && s.endsAt !== null && now >= s.endsAt) return { ...s, over: true };
  if (s.mode === 'score' && now - s.questionAt >= s.limitMs) return answer(s, false, now, rng, nextAt);
  return s;
}

export function pause(s: GameState, now: number): GameState {
  if (s.over || s.pausedAt !== null) return s;
  return { ...s, pausedAt: now };
}

export function resume(s: GameState, now: number): GameState {
  if (s.pausedAt === null) return s;
  const d = now - s.pausedAt;
  return { ...s, pausedAt: null, questionAt: s.questionAt + d, endsAt: s.endsAt === null ? null : s.endsAt + d };
}

/** Race: ms left on the clock. High score: ms left for this question. Coaching: 0. */
export function timeLeft(s: GameState, now: number): number {
  const at = s.pausedAt ?? now;
  if (s.mode === 'race' && s.endsAt !== null) return Math.max(0, s.endsAt - at);
  if (s.mode === 'score') return Math.min(s.limitMs, Math.max(0, s.limitMs - (at - s.questionAt)));
  return 0;
}
