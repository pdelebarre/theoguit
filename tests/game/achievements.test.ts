import { describe, it, expect } from 'vitest';
import { ACHIEVEMENTS, newAchievements } from '../../src/game/achievements';
import { initialState } from '../../src/game/progress';
import type { ProgressState } from '../../src/game/progress';
import type { Unit } from '../../src/content/types';
import { TEMPLATES } from '../../src/content/templates';
import { createRng } from '../../src/content/rng';

const unit = (id: string, track: 'theory' | 'guitar', level: 1 | 2, n = 2): Unit => ({
  id,
  track,
  level,
  titleKey: `unit.${id}`,
  lessons: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i + 1}`, unitId: id, templates: [] })),
});
const units: Unit[] = [unit('T1', 'theory', 1), unit('G1', 'guitar', 1), unit('T2', 'theory', 2)];

const done = (s: ProgressState, ...ids: string[]) => {
  for (const id of ids) s.skills[id] = { level: 1, intervalDays: 1, lowReviews: 0 };
  return s;
};
const ach = (id: string) => ACHIEVEMENTS.find((a) => a.id === id)!;
const fresh = () => initialState('en');

describe('achievements', () => {
  it('has all ids with i18n keys', () => {
    expect(ACHIEVEMENTS.map((a) => a.id)).toEqual([
      'first-lesson', 'streak-3', 'streak-7', 'xp-100', 'xp-1000',
      'string-6-master', 'first-interval-ear', 'level-1-complete', 'placement-done',
    ]);
    for (const a of ACHIEVEMENTS) {
      expect(a.titleKey).toBe(`achievement.${a.id}.title`);
      expect(a.descKey).toBe(`achievement.${a.id}.desc`);
    }
  });

  it('nothing is true on a fresh state', () => {
    for (const a of ACHIEVEMENTS) expect(a.test(fresh(), units)).toBe(false);
  });

  it('first-lesson, xp and streak thresholds', () => {
    expect(ach('first-lesson').test(done(fresh(), 'T1-1'), units)).toBe(true);
    const s = fresh();
    s.xpTotal = 100;
    expect(ach('xp-100').test(s, units)).toBe(true);
    expect(ach('xp-1000').test(s, units)).toBe(false);
    s.xpTotal = 1000;
    expect(ach('xp-1000').test(s, units)).toBe(true);
    s.streak.best = 3;
    expect(ach('streak-3').test(s, units)).toBe(true);
    expect(ach('streak-7').test(s, units)).toBe(false);
    s.streak.best = 7;
    expect(ach('streak-7').test(s, units)).toBe(true);
  });

  it('string-6-master needs the natural frets 0,1,3,5,7,8,10,12 each correct with accuracy >= 0.8', () => {
    const s = fresh();
    for (const f of [0, 1, 3, 5, 7, 8, 10, 12]) s.items[`note-on-string:6:${f}`] = { seen: 5, correct: 4, lastSeen: '2026-01-01' };
    expect(ach('string-6-master').test(s, units)).toBe(true);
    s.items['note-on-string:6:7'] = { seen: 5, correct: 3, lastSeen: '2026-01-01' };
    expect(ach('string-6-master').test(s, units)).toBe(false);
    s.items['note-on-string:6:7'] = { seen: 0, correct: 0, lastSeen: '2026-01-01' };
    expect(ach('string-6-master').test(s, units)).toBe(false);
    delete s.items['note-on-string:6:7'];
    expect(ach('string-6-master').test(s, units)).toBe(false);
  });

  it('item-based achievements are reachable from the item ids the templates actually generate', () => {
    const generated = new Set<string>();
    const rng = createRng(42);
    for (const t of Object.values(TEMPLATES)) for (let i = 0; i < 400; i++) generated.add(t.generate(rng).itemId);
    const s = fresh();
    for (const id of generated) s.items[id] = { seen: 1, correct: 1, lastSeen: '2026-01-01' };
    expect(ach('string-6-master').test(s, units)).toBe(true);
    expect(ach('first-interval-ear').test(s, units)).toBe(true);
  });

  it('first-interval-ear needs a correct interval-ear item', () => {
    const s = fresh();
    s.items['interval-ear:M3'] = { seen: 2, correct: 0, lastSeen: '2026-01-01' };
    expect(ach('first-interval-ear').test(s, units)).toBe(false);
    s.items['interval-ear:P5'] = { seen: 1, correct: 1, lastSeen: '2026-01-01' };
    expect(ach('first-interval-ear').test(s, units)).toBe(true);
  });

  it('level-1-complete needs all level-1 lessons of both tracks', () => {
    const s = done(fresh(), 'T1-1', 'T1-2', 'G1-1');
    expect(ach('level-1-complete').test(s, units)).toBe(false);
    done(s, 'G1-2');
    expect(ach('level-1-complete').test(s, units)).toBe(true);
    expect(ach('level-1-complete').test(fresh(), [])).toBe(false);
  });

  it('placement-done when either placement exists', () => {
    const s = fresh();
    expect(ach('placement-done').test(s, units)).toBe(false);
    s.placement.guitar = 0;
    expect(ach('placement-done').test(s, units)).toBe(true);
  });
});

describe('newAchievements', () => {
  it('returns first-lesson once, not on the next call', () => {
    const prev = fresh();
    const next = done(fresh(), 'T1-1');
    const first = newAchievements(prev, next, units, '2026-02-01');
    expect(first).toEqual(['first-lesson']);
    next.achievements['first-lesson'] = '2026-02-01';
    expect(newAchievements(prev, next, units, '2026-02-02')).toEqual([]);
  });
});
