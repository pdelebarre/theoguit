import { describe, it, expect } from 'vitest';
import { lessonStatus, softPrereqMissing } from '../../src/game/unlock';
import { initialState } from '../../src/game/progress';
import type { ProgressState } from '../../src/game/progress';
import type { Unit } from '../../src/content/types';

const unit = (id: string, track: 'theory' | 'guitar', extra: Partial<Unit> = {}): Unit => ({
  id,
  track,
  level: 1,
  titleKey: `unit.${id}`,
  lessons: [1, 2].map((i) => ({ id: `${id}-${i}`, unitId: id, templates: [] })),
  ...extra,
});
const ids = ['T1', 'T2', 'T3', 'T4'];
const units: Unit[] = [
  ...ids.map((id) => unit(id, 'theory')),
  unit('G1', 'guitar'),
  unit('G5', 'guitar'),
  unit('G6', 'guitar', { softPrereq: ['T4'] }),
];
const done = (s: ProgressState, ...lessons: string[]) => {
  for (const id of lessons) s.skills[id] = { level: 1, intervalDays: 1, lowReviews: 0 };
  return s;
};
const available = (s: ProgressState) =>
  units.flatMap((u) => u.lessons).filter((l) => lessonStatus(s, units, l.id) === 'available').map((l) => l.id);

describe('lessonStatus', () => {
  it('fresh state: only T1 and G1 first lessons available', () => {
    expect(available(initialState('en'))).toEqual(['T1-1', 'G1-1']);
    expect(lessonStatus(initialState('en'), units, 'T1-2')).toBe('locked');
  });

  it('placement marking T1-T3 done unlocks T4 only in theory; guitar unchanged', () => {
    const s = done(initialState('en'), ...['T1', 'T2', 'T3'].flatMap((u) => [`${u}-1`, `${u}-2`]));
    expect(lessonStatus(s, units, 'T3-2')).toBe('done');
    expect(available(s)).toEqual(['T4-1', 'G1-1']);
  });

  it('next unit in same track unlocks after the last lesson of previous unit', () => {
    const s = done(initialState('en'), 'G1-1');
    expect(lessonStatus(s, units, 'G1-2')).toBe('available');
    expect(lessonStatus(s, units, 'G5-1')).toBe('locked');
    done(s, 'G1-2');
    expect(lessonStatus(s, units, 'G5-1')).toBe('available');
  });

  it('unknown lesson is locked', () => {
    expect(lessonStatus(initialState('en'), units, 'nope')).toBe('locked');
  });
});

describe('softPrereqMissing', () => {
  it('reports missing prereq units but never locks', () => {
    const s = done(initialState('en'), 'G1-1', 'G1-2', 'G5-1', 'G5-2');
    const g6 = units.find((u) => u.id === 'G6')!;
    expect(softPrereqMissing(s, g6, units)).toEqual(['T4']);
    expect(lessonStatus(s, units, 'G6-1')).toBe('available');
    done(s, 'T4-1');
    expect(softPrereqMissing(s, g6, units)).toEqual(['T4']);
    done(s, 'T4-2');
    expect(softPrereqMissing(s, g6, units)).toEqual([]);
  });

  it('is empty without softPrereq', () => {
    expect(softPrereqMissing(initialState('en'), units[0]!, units)).toEqual([]);
  });
});
