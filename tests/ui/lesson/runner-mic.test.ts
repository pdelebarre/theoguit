import { describe, expect, it } from 'vitest';
import { findLesson } from '../../../src/content/curriculum';
import { createRng } from '../../../src/content/rng';
import { buildLessonExercises } from '../../../src/ui/lesson/runner';

// Separate from runner.test.ts, whose afterEach empties the template registry.
describe('buildLessonExercises mic mode', () => {
  it('replaces round(share x count) exercises with play exercises stamped with the lesson id', () => {
    const lesson = findLesson('G3-1')!;
    const out = buildLessonExercises(lesson, createRng(5), { mic: true });
    expect(out).toHaveLength(10);
    const plays = out.filter((e) => e.type === 'play');
    expect(plays).toHaveLength(3);
    for (const e of out) expect(e.skillId).toBe('G3-1');
    for (const e of plays) if (e.type === 'play') expect(e.fallback.skillId).toBe('G3-1');
    expect(new Set(out.map((e) => e.id)).size).toBe(10);
  });
  it('mic off: no play exercises, same output as the default', () => {
    const lesson = findLesson('G3-1')!;
    const a = buildLessonExercises(lesson, createRng(5));
    const b = buildLessonExercises(lesson, createRng(5), { mic: false });
    expect(a.some((e) => e.type === 'play')).toBe(false);
    expect(b).toEqual(a);
  });
});
