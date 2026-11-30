import { describe, expect, it } from 'vitest';
import { createAppStore } from '../../src/store/appStore';
import type { ProgressStore } from '../../src/store/progressStore';
import type { ProgressState } from '../../src/game/progress';
import type { Unit } from '../../src/content/types';
import { FEATURES } from '../../src/features';

class MemStore implements ProgressStore {
  saved: ProgressState | null = null;
  saves = 0;
  constructor(public initial: ProgressState | null = null) {}
  load() { return this.initial; }
  save(s: ProgressState) { this.saved = s; this.saves++; }
  clear() { this.saved = null; }
}

const lesson = (id: string, unitId: string) => ({ id, unitId, templates: [] });
const UNITS: Unit[] = [
  { id: 'u1', track: 'theory', level: 1, titleKey: 'u1', lessons: [lesson('u1-a', 'u1'), lesson('u1-b', 'u1')] },
  { id: 'u2', track: 'theory', level: 1, titleKey: 'u2', lessons: [lesson('u2-a', 'u2')] },
  { id: 'g1', track: 'guitar', level: 1, titleKey: 'g1', lessons: [lesson('g1-a', 'g1')] },
];
const NOW = new Date(2026, 5, 10, 12);
const DAY = '2026-06-10';
const mk = (st: ProgressState | null = null) => {
  const mem = new MemStore(st);
  const store = createAppStore(mem, () => NOW, () => UNITS);
  return { mem, store };
};
const res = (n: number, firstTry: number, skillId = 'u1-a') =>
  Array.from({ length: n }, (_, i) => ({ itemId: `i${i}`, skillId, firstTry: i < firstTry }));

describe('appStore', () => {
  it('starts fresh when nothing is stored', () => {
    expect(mk().store.getState().progress.xpTotal).toBe(0);
  });

  it('finishLesson: 10 first-try, goal 50 -> 110 xp, streak 1, first-lesson, level 1', () => {
    const { store, mem } = mk();
    const out = store.getState().finishLesson({ lessonId: 'u1-a', results: res(10, 10), mode: 'lesson' });
    const p = store.getState().progress;
    expect(out.xp.total).toBe(110);
    expect(out.streakIncreased).toBe(true);
    expect(out.newAchievements).toContain('first-lesson');
    expect(p.xpTotal).toBe(110);
    expect(p.streak.current).toBe(1);
    expect(p.skills['u1-a']?.level).toBe(1);
    expect(p.achievements['first-lesson']).toBe(DAY);
    expect(p.items['i0']?.skillId).toBe('u1-a');
    expect(mem.saved).toEqual(p);
  });

  it('lesson on an already-learned skill applies review accuracy', () => {
    const { store } = mk();
    store.getState().finishLesson({ lessonId: 'u1-a', results: res(10, 10), mode: 'lesson' });
    store.getState().finishLesson({ lessonId: 'u1-a', results: res(10, 10), mode: 'lesson' });
    expect(store.getState().progress.skills['u1-a']?.level).toBe(2);
  });

  it('review with 6/10 first-try applies accuracy 0.6 (level drops, floor 1)', () => {
    const { store } = mk();
    store.getState().finishLesson({ lessonId: 'u1-a', results: res(10, 10), mode: 'lesson' });
    store.getState().finishLesson({ lessonId: 'u1-a', results: res(10, 10), mode: 'lesson' });
    expect(store.getState().progress.skills['u1-a']?.level).toBe(2);
    store.getState().finishLesson({ lessonId: 'review', results: res(10, 6), mode: 'review' });
    const k = store.getState().progress.skills['u1-a']!;
    expect(k.level).toBe(1);
    expect(k.intervalDays).toBe(1);
    expect(k.lowReviews).toBe(0);
  });

  it('review groups results per skill', () => {
    const { store } = mk();
    for (const id of ['u1-a', 'u1-b'])
      store.getState().finishLesson({ lessonId: id, results: res(2, 2, id), mode: 'lesson' });
    store.getState().finishLesson({
      lessonId: 'review',
      mode: 'review',
      results: [...res(5, 5, 'u1-a'), ...res(5, 0, 'u1-b').map((r) => ({ ...r, itemId: `b${r.itemId}` }))],
    });
    const s = store.getState().progress.skills;
    expect(s['u1-a']?.level).toBe(2);
    expect(s['u1-b']?.level).toBe(1);
    expect(s['u1-b']?.lowReviews).toBe(1);
  });

  it('testout pass (7/8) sets every level-0 lesson of the unit to 1, no XP', () => {
    const { store } = mk();
    const out = store.getState().finishLesson({
      lessonId: 'test-out:u1', unitId: 'u1', mode: 'testout', results: res(8, 7),
    });
    const p = store.getState().progress;
    expect(out.xp.total).toBe(0);
    expect(p.xpTotal).toBe(0);
    expect(p.skills['u1-a']?.level).toBe(1);
    expect(p.skills['u1-b']?.level).toBe(1);
    expect(p.skills['u2-a']).toBeUndefined();
  });

  it('testout fail changes no skills', () => {
    const { store } = mk();
    store.getState().finishLesson({ lessonId: 't', unitId: 'u1', mode: 'testout', results: res(8, 6) });
    expect(store.getState().progress.skills).toEqual({});
  });

  it('markTestOut does not lower existing levels', () => {
    const { store } = mk();
    store.getState().finishLesson({ lessonId: 'u1-a', results: res(10, 10), mode: 'lesson' });
    store.getState().finishLesson({ lessonId: 'u1-a', results: res(10, 10), mode: 'lesson' });
    store.getState().markTestOut('u1');
    expect(store.getState().progress.skills['u1-a']?.level).toBe(2);
    expect(store.getState().progress.skills['u1-b']?.level).toBe(1);
  });

  it('applyPlacement completes the first N units of the track only', () => {
    const { store } = mk();
    store.getState().applyPlacement('theory', 1);
    const p = store.getState().progress;
    expect(p.placement.theory).toBe(1);
    expect(p.skills['u1-a']?.level).toBe(1);
    expect(p.skills['u1-b']?.level).toBe(1);
    expect(p.skills['u2-a']).toBeUndefined();
    expect(p.skills['g1-a']).toBeUndefined();
  });

  it('setSettings merges and saves; resetProgress restores initial and clears', () => {
    const { store, mem } = mk();
    store.getState().setSettings({ dailyGoalXp: 100 });
    expect(store.getState().progress.settings.dailyGoalXp).toBe(100);
    expect(mem.saved?.settings.dailyGoalXp).toBe(100);
    store.getState().resetProgress();
    expect(store.getState().progress.settings.dailyGoalXp).toBe(50);
    expect(store.getState().progress.xpTotal).toBe(0);
  });
});

describe('features', () => {
  it('all free', () => {
    expect(Object.values(FEATURES).every((t) => t === 'free')).toBe(true);
  });
});

describe('appStore placement and test-out (Task 23)', () => {
  it('applyPlacement keeps the higher of previous and new result, never lowers', () => {
    const { store } = mk();
    store.getState().applyPlacement('theory', 2);
    expect(store.getState().progress.placement.theory).toBe(2);
    store.getState().applyPlacement('theory', 1);
    expect(store.getState().progress.placement.theory).toBe(2);
    store.getState().applyPlacement('theory', 5);
    expect(store.getState().progress.placement.theory).toBe(5);
    store.getState().applyPlacement('guitar', -3);
    expect(store.getState().progress.placement.guitar).toBe(0);
  });

  it('applyPlacement marks passed units learned and awards placement-done', () => {
    const { store, mem } = mk();
    store.getState().applyPlacement('theory', 1);
    const p = store.getState().progress;
    expect(p.skills['u1-a']?.level).toBe(1);
    expect(p.skills['u1-b']?.level).toBe(1);
    expect(p.skills['u2-a']).toBeUndefined();
    expect(p.achievements['placement-done']).toBe(DAY);
    expect(mem.saved).toEqual(p);
  });

  it('markTestOut records achievements', () => {
    const { store } = mk();
    store.getState().markTestOut('u1');
    const p = store.getState().progress;
    expect(p.skills['u1-a']?.level).toBe(1);
    expect(p.achievements['first-lesson']).toBe(DAY);
  });
});
