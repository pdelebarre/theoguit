import type { Lesson, Unit } from './types';

/** Filled in by Task 21. */
export const UNITS: Unit[] = [];

export function findUnit(id: string): Unit | undefined {
  return UNITS.find((u) => u.id === id);
}

export function findLesson(id: string): Lesson | undefined {
  for (const u of UNITS) {
    const l = u.lessons.find((x) => x.id === id);
    if (l) return l;
  }
  return undefined;
}
