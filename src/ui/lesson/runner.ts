import { getTemplate } from '../../content/templates';
import type { Rng } from '../../content/rng';
import type { Exercise, Lesson, Unit } from '../../content/types';
import type { ReviewSlot } from '../../game/review';

/** First-try correct answers needed (out of TESTOUT_TOTAL) to pass a unit test-out. */
export const TESTOUT_PASS = 7;
export const TESTOUT_TOTAL = 8;

export interface RunnerState {
  queue: Exercise[];
  index: number;
  /** Keyed by exercise id. */
  results: Map<string, { itemId: string; firstTry: boolean; mic?: boolean }>;
  done: boolean;
}

/**
 * `mic`: the answer was verified by the microphone (only meaningful when correct).
 * `itemId`: the item actually practised, when not the exercise's own (a play exercise answered on its tap fallback).
 */
export type RunnerAction = { type: 'answer'; correct: boolean; mic?: boolean; itemId?: string } | { type: 'hint' }
  | { type: 'continue' };

export function initRunner(queue: Exercise[]): RunnerState {
  return { queue, index: 0, results: new Map(), done: queue.length === 0 };
}

/**
 * `answer` consumes the current exercise: a wrong one is appended to the end of
 * the queue. `hint` marks the current exercise as not first-try (hint cost: 5 XP, no perfect bonus).
 * `continue` is a UI acknowledgement and leaves the state untouched.
 */
export function runnerReducer(state: RunnerState, action: RunnerAction): RunnerState {
  if (action.type === 'continue' || state.done) return state;
  const ex = state.queue[state.index];
  if (!ex) return { ...state, done: true };
  const results = new Map(state.results);
  const prev = results.get(ex.id);
  if (action.type === 'hint') {
    results.set(ex.id, { ...(prev ?? { itemId: ex.itemId }), firstTry: false });
    return { ...state, results };
  }
  const firstTry = (prev ? prev.firstTry : true) && action.correct;
  const itemId = action.itemId ?? ex.itemId;
  results.set(ex.id, action.correct && action.mic ? { itemId, firstTry, mic: true } : { itemId, firstTry });
  const queue = action.correct ? state.queue : [...state.queue, ex];
  const index = state.index + 1;
  return { queue, index, results, done: index >= queue.length };
}

/** Make ids unique (same template can repeat an item) so results can be keyed by id. */
function uniqueIds(list: Exercise[]): Exercise[] {
  const seen = new Map<string, number>();
  return list.map((ex) => {
    const n = seen.get(ex.id) ?? 0;
    seen.set(ex.id, n + 1);
    return n === 0 ? ex : { ...ex, id: `${ex.id}#${n}` };
  });
}

/** Reorder so no two neighbours share an itemId (best effort): always place the most frequent remaining item that differs from the previous one. */
function spreadItems(list: Exercise[]): Exercise[] {
  const rest = [...list];
  const out: Exercise[] = [];
  while (rest.length > 0) {
    const prev = out[out.length - 1]?.itemId;
    const count = (id: string) => rest.filter((e) => e.itemId === id).length;
    let best = -1;
    let bestCount = -1;
    rest.forEach((e, i) => {
      if (e.itemId === prev) return;
      const c = count(e.itemId);
      if (c > bestCount) {
        best = i;
        bestCount = c;
      }
    });
    out.push(...rest.splice(best === -1 ? 0 : best, 1));
  }
  return out;
}

export function buildLessonExercises(lesson: Lesson, rng: Rng, opts: { mic?: boolean } = {}): Exercise[] {
  const all: Exercise[] = [];
  for (const { templateId, count } of lesson.templates) {
    const t = getTemplate(templateId);
    for (let i = 0; i < count; i++) all.push({ ...t.generate(rng), skillId: lesson.id });
  }
  const list = spreadItems(rng.shuffle(all));
  if (opts.mic) {
    for (const { templateId, share } of lesson.micTemplates ?? []) {
      const t = getTemplate(templateId);
      const n = Math.min(list.length, Math.round(share * all.length));
      for (const i of rng.shuffle(list.map((_, k) => k)).filter((k) => list[k]!.type !== 'play').slice(0, n)) {
        const ex = t.generate(rng);
        if (ex.type === 'play') list[i] = { ...ex, skillId: lesson.id, fallback: { ...ex.fallback, skillId: lesson.id } };
      }
    }
  }
  return uniqueIds(list);
}

export function buildReviewExercises(
  slots: ReviewSlot[],
  rng: Rng,
  lookup: (skillId: string) => Lesson | undefined,
): Exercise[] {
  const out: Exercise[] = [];
  for (const slot of slots) {
    const lesson = lookup(slot.skillId);
    if (!lesson || lesson.templates.length === 0) continue;
    const ids = lesson.templates.map((t) => t.templateId);
    let found: Exercise | undefined;
    let last: Exercise | undefined;
    for (let i = 0; i < 20; i++) {
      last = getTemplate(rng.pick(ids)).generate(rng);
      if (!slot.itemId || last.itemId === slot.itemId) {
        found = last;
        break;
      }
    }
    const ex = found ?? last;
    if (ex) out.push({ ...ex, skillId: slot.skillId });
  }
  return uniqueIds(spreadItems(out));
}

export function buildTestOutExercises(unit: Unit, rng: Rng, n: number = TESTOUT_TOTAL): Exercise[] {
  // Each template is credited to the first lesson of the unit that uses it.
  const lessonOf = new Map<string, string>();
  for (const l of unit.lessons) for (const t of l.templates) if (!lessonOf.has(t.templateId)) lessonOf.set(t.templateId, l.id);
  const ids = rng.shuffle([...lessonOf.keys()]);
  if (ids.length === 0) return [];
  const out: Exercise[] = [];
  const used = new Set<string>();
  for (let i = 0; i < n; i++) {
    const id = ids[i % ids.length]!;
    const t = getTemplate(id);
    let ex = t.generate(rng);
    for (let tries = 0; tries < 10 && used.has(ex.itemId); tries++) ex = t.generate(rng);
    used.add(ex.itemId);
    out.push({ ...ex, skillId: lessonOf.get(id)! });
  }
  return uniqueIds(spreadItems(rng.shuffle(out)));
}
