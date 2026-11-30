import type { Unit } from '../content/types';
import type { ProgressState } from './progress';

export type LessonStatus = 'done' | 'available' | 'locked';

const isDone = (s: ProgressState, lessonId: string): boolean => (s.skills[lessonId]?.level ?? 0) >= 1;

/**
 * Within a unit, lesson k is available when k-1 is done. The first lesson of a unit is
 * available when the last lesson of the previous unit in the same track is done (or it is
 * the track's first unit). Cross-track never locks.
 */
export function lessonStatus(state: ProgressState, units: Unit[], lessonId: string): LessonStatus {
  if (isDone(state, lessonId)) return 'done';
  const unit = units.find((u) => u.lessons.some((l) => l.id === lessonId));
  if (!unit) return 'locked';
  const k = unit.lessons.findIndex((l) => l.id === lessonId);
  if (k > 0) return isDone(state, unit.lessons[k - 1]!.id) ? 'available' : 'locked';
  const trackUnits = units.filter((u) => u.track === unit.track);
  const prev = trackUnits[trackUnits.indexOf(unit) - 1];
  if (!prev) return 'available';
  const last = prev.lessons[prev.lessons.length - 1];
  return !last || isDone(state, last.id) ? 'available' : 'locked';
}

/** Soft prerequisite unit ids whose lessons are not all done. Never blocks. Needs `units` to resolve prereq ids. */
export function softPrereqMissing(state: ProgressState, unit: Unit, units: Unit[]): string[] {
  return (unit.softPrereq ?? []).filter((id) => {
    const u = units.find((x) => x.id === id);
    return !u || !u.lessons.every((l) => isDone(state, l.id));
  });
}
