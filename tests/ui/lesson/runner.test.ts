import { afterEach, describe, expect, it } from 'vitest';
import { createRng } from '../../../src/content/rng';
import { TEMPLATES, registerTemplates } from '../../../src/content/templates';
import type { Exercise, Lesson, Template, Unit } from '../../../src/content/types';
import {
  TESTOUT_PASS,
  buildLessonExercises,
  buildReviewExercises,
  buildTestOutExercises,
  initRunner,
  runnerReducer,
  type RunnerState,
} from '../../../src/ui/lesson/runner';
import { createAppStore } from '../../../src/store/appStore';
import { initialState, localDay } from '../../../src/game/progress';
import type { ProgressState } from '../../../src/game/progress';
import { isDecayed } from '../../../src/game/mastery';
import { selectReviewItems } from '../../../src/game/review';

const mk = (id: string, itemId = id, skillId = 'L1'): Exercise => ({
  id,
  templateId: 't1', itemId,
  skillId,
  prompt: { text: { key: 'x' } },
  type: 'choice',
  options: [{ text: { key: 'a' } }, { text: { key: 'b' } }],
  correct: 0,
});

function fixtureTemplate(id: string, skillId: string, n: number): Template {
  return {
    id,
    skillId,
    hint: () => ({ key: 'h' }),
    explain: () => [],
    demo: () => null,
    generate: (rng) => {
      const k = rng.int(0, n - 1);
      return { ...mk(`${id}:${k}:${rng.int(0, 1e6)}`, `${id}:${k}`, skillId), templateId: id };
    },
  };
}

afterEach(() => {
  for (const k of Object.keys(TEMPLATES)) delete TEMPLATES[k];
});

describe('runnerReducer hint', () => {
  const start = (): RunnerState => ({ queue: [mk('a'), mk('b')], index: 0, results: new Map(), done: false });
  it('marks the current exercise as not first-try, without advancing', () => {
    const s = runnerReducer(start(), { type: 'hint' });
    expect(s.index).toBe(0);
    expect(s.results.get('a')).toEqual({ itemId: 'a', firstTry: false });
  });
  it('a later correct answer keeps firstTry false', () => {
    let s = runnerReducer(start(), { type: 'hint' });
    s = runnerReducer(s, { type: 'answer', correct: true });
    expect(s.results.get('a')!.firstTry).toBe(false);
    expect(s.index).toBe(1);
  });
  it('hint on a later exercise leaves earlier results alone', () => {
    let s = runnerReducer(start(), { type: 'answer', correct: true });
    s = runnerReducer(s, { type: 'hint' });
    expect(s.results.get('a')?.firstTry).toBe(true);
    expect(s.results.get('b')?.firstTry).toBe(false);
  });
});

describe('runnerReducer', () => {
  it('re-queues a wrong exercise and tracks firstTry', () => {
    let s: RunnerState = {
      queue: [mk('a'), mk('b'), mk('c')],
      index: 0,
      results: new Map(),
      done: false,
    };
    for (const correct of [false, true, true, true]) {
      expect(s.done).toBe(false);
      s = runnerReducer(s, { type: 'answer', correct });
    }
    expect(s.queue).toHaveLength(4);
    expect(s.queue[3]!.id).toBe('a');
    expect(s.done).toBe(true);
    expect([...s.results.values()].map((r) => r.firstTry)).toEqual([false, true, true]);
    expect([...s.results.keys()]).toEqual(['a', 'b', 'c']);
  });

  it('records the itemId given with the answer (a play exercise answered on its fallback), else the exercise item', () => {
    let s = initRunner([mk('p', 'play-chord:C'), mk('q', 'q')]);
    s = runnerReducer(s, { type: 'answer', correct: true, itemId: 'open-chord:C' });
    s = runnerReducer(s, { type: 'answer', correct: true });
    expect(s.results.get('p')).toEqual({ itemId: 'open-chord:C', firstTry: true });
    expect(s.results.get('q')).toEqual({ itemId: 'q', firstTry: true });
  });

  it('continue does not change state', () => {
    const s: RunnerState = { queue: [mk('a')], index: 0, results: new Map(), done: false };
    expect(runnerReducer(s, { type: 'continue' })).toBe(s);
  });
});

describe('builders', () => {
  it('buildLessonExercises expands counts, gives unique ids and avoids adjacent identical items', () => {
    registerTemplates([fixtureTemplate('t1', 'L1', 3), fixtureTemplate('t2', 'L1', 3)]);
    const lesson: Lesson = { id: 'L1', unitId: 'U', templates: [{ templateId: 't1', count: 4 }, { templateId: 't2', count: 3 }] };
    for (let seed = 0; seed < 30; seed++) {
      const ex = buildLessonExercises(lesson, createRng(seed));
      expect(ex).toHaveLength(7);
      expect(new Set(ex.map((e) => e.id)).size).toBe(7);
      for (let i = 1; i < ex.length; i++) expect(ex[i]!.itemId).not.toBe(ex[i - 1]!.itemId);
    }
  });

  it('buildReviewExercises matches the requested itemId when possible', () => {
    registerTemplates([fixtureTemplate('t1', 'L1', 3)]);
    const lesson: Lesson = { id: 'L1', unitId: 'U', templates: [{ templateId: 't1', count: 1 }] };
    const ex = buildReviewExercises(
      [{ skillId: 'L1', itemId: 't1:2' }, { skillId: 'L1' }],
      createRng(1),
      (id) => (id === 'L1' ? lesson : undefined),
    );
    expect(ex).toHaveLength(2);
    expect(ex[0]!.itemId).toBe('t1:2');
    expect(ex[1]!.skillId).toBe('L1');
  });

  it('buildReviewExercises falls back to any exercise of the skill', () => {
    registerTemplates([fixtureTemplate('t1', 'L1', 2)]);
    const lesson: Lesson = { id: 'L1', unitId: 'U', templates: [{ templateId: 't1', count: 1 }] };
    const ex = buildReviewExercises([{ skillId: 'L1', itemId: 'nope' }], createRng(1), () => lesson);
    expect(ex).toHaveLength(1);
    expect(ex[0]!.skillId).toBe('L1');
  });

  it('buildTestOutExercises returns n exercises across the unit', () => {
    registerTemplates([fixtureTemplate('t1', 'L1', 5), fixtureTemplate('t2', 'L2', 5)]);
    const unit: Unit = {
      id: 'U', track: 'theory', level: 1, titleKey: 'unit.U',
      lessons: [
        { id: 'L1', unitId: 'U', templates: [{ templateId: 't1', count: 2 }] },
        { id: 'L2', unitId: 'U', templates: [{ templateId: 't2', count: 2 }] },
      ],
    };
    const ex = buildTestOutExercises(unit, createRng(3));
    expect(ex).toHaveLength(8);
    expect(new Set(ex.map((e) => e.skillId))).toEqual(new Set(['L1', 'L2']));
    expect(new Set(ex.map((e) => e.id)).size).toBe(8);
    expect(TESTOUT_PASS).toBe(7);
  });
});

describe('skill stamping (C1)', () => {
  // A "mixed" lesson reuses templates whose own skillId is another lesson's.
  const mixed: Lesson = { id: 'X-3', unitId: 'X', templates: [{ templateId: 'ta', count: 3 }, { templateId: 'tb', count: 3 }] };

  it('lesson exercises carry the lesson id, not the template skill id', () => {
    registerTemplates([fixtureTemplate('ta', 'X-1', 4), fixtureTemplate('tb', 'X-2', 4)]);
    const ex = buildLessonExercises(mixed, createRng(5));
    expect(ex.every((e) => e.skillId === 'X-3')).toBe(true);
  });

  it('review exercises carry the slot skill id', () => {
    registerTemplates([fixtureTemplate('ta', 'X-1', 4), fixtureTemplate('tb', 'X-2', 4)]);
    const ex = buildReviewExercises([{ skillId: 'X-3' }, { skillId: 'X-3', itemId: 'ta:1' }], createRng(2), () => mixed);
    expect(ex.map((e) => e.skillId)).toEqual(['X-3', 'X-3']);
  });

  it('test-out exercises carry the id of the lesson they were drawn from', () => {
    registerTemplates([fixtureTemplate('ta', 'other', 5), fixtureTemplate('tb', 'other', 5)]);
    const unit: Unit = {
      id: 'X', track: 'theory', level: 1, titleKey: 'unit.X',
      lessons: [
        { id: 'X-1', unitId: 'X', templates: [{ templateId: 'ta', count: 2 }] },
        { id: 'X-2', unitId: 'X', templates: [{ templateId: 'tb', count: 2 }] },
      ],
    };
    const ex = buildTestOutExercises(unit, createRng(3));
    for (const e of ex) expect(e.skillId).toBe(e.itemId.startsWith('ta') ? 'X-1' : 'X-2');
  });

  it('a perfect review of a decayed X-3 skill makes it fresh (lastPracticed=today, not decayed)', () => {
    registerTemplates([fixtureTemplate('ta', 'X-1', 4), fixtureTemplate('tb', 'X-2', 4)]);
    const units: Unit[] = [{ id: 'X', track: 'theory', level: 1, titleKey: 'unit.X', lessons: [mixed] }];
    const now = new Date(2026, 5, 20, 12);
    const today = localDay(now);
    const start: ProgressState = {
      ...initialState('en'),
      skills: { 'X-3': { level: 1, lastPracticed: '2026-06-10', intervalDays: 1, lowReviews: 0 } },
    };
    expect(isDecayed(start.skills['X-3']!, today)).toBe(true);
    const store = createAppStore({ load: () => start, save: () => {}, clear: () => {} }, () => now, () => units);
    const slots = selectReviewItems(start, today);
    const ex = buildReviewExercises(slots, createRng(9), (id) => (id === 'X-3' ? mixed : undefined));
    expect(ex.length).toBeGreaterThan(0);
    store.getState().finishLesson({
      lessonId: 'review',
      mode: 'review',
      results: ex.map((e) => ({ itemId: e.itemId, skillId: e.skillId, firstTry: true })),
    });
    const sk = store.getState().progress.skills['X-3']!;
    expect(sk.lastPracticed).toBe(today);
    expect(isDecayed(sk, today)).toBe(false);
  });
});

describe('templateId through the runner', () => {
  it('lesson and review exercises keep the generating template id', () => {
    registerTemplates([fixtureTemplate('ta', 'L1', 5)]);
    const lesson: Lesson = { id: 'L1', unitId: 'u', templates: [{ templateId: 'ta', count: 3 }] };
    for (const e of buildLessonExercises(lesson, createRng(3))) expect(e.templateId).toBe('ta');
    for (const e of buildReviewExercises([{ skillId: 'L1' }], createRng(3), () => lesson)) expect(e.templateId).toBe('ta');
  });
});
