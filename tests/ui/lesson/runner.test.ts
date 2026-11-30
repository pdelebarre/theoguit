import { afterEach, describe, expect, it } from 'vitest';
import { createRng } from '../../../src/content/rng';
import { TEMPLATES, registerTemplates } from '../../../src/content/templates';
import type { Exercise, Lesson, Template, Unit } from '../../../src/content/types';
import {
  TESTOUT_PASS,
  buildLessonExercises,
  buildReviewExercises,
  buildTestOutExercises,
  runnerReducer,
  type RunnerState,
} from '../../../src/ui/lesson/runner';

const mk = (id: string, itemId = id, skillId = 'L1'): Exercise => ({
  id,
  itemId,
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
    generate: (rng) => {
      const k = rng.int(0, n - 1);
      return mk(`${id}:${k}:${rng.int(0, 1e6)}`, `${id}:${k}`, skillId);
    },
  };
}

afterEach(() => {
  for (const k of Object.keys(TEMPLATES)) delete TEMPLATES[k];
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
