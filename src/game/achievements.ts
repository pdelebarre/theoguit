import type { Unit } from '../content/types';
import type { DayKey, ProgressState } from './progress';

export interface Achievement {
  id: string;
  titleKey: string;
  descKey: string;
  test(s: ProgressState, units: Unit[]): boolean;
}

const done = (s: ProgressState, lessonId: string): boolean => (s.skills[lessonId]?.level ?? 0) >= 1;

const def = (id: string, test: Achievement['test']): Achievement => ({
  id,
  titleKey: `achievement.${id}.title`,
  descKey: `achievement.${id}.desc`,
  test,
});

/** Frets 0-12 of string 6 (low E) that sound a natural note: E F G A B C D E. */
const STRING_6_NATURAL_FRETS = [0, 1, 3, 5, 7, 8, 10, 12];

export const ACHIEVEMENTS: Achievement[] = [
  def('first-lesson', (s) => Object.values(s.skills).some((k) => k.level >= 1)),
  def('streak-3', (s) => s.streak.best >= 3),
  def('streak-7', (s) => s.streak.best >= 7),
  def('xp-100', (s) => s.xpTotal >= 100),
  def('xp-1000', (s) => s.xpTotal >= 1000),
  // String 6 is only drilled on natural notes (G2), so only its natural frets count.
  def('string-6-master', (s) =>
    STRING_6_NATURAL_FRETS.map((fret) => s.items[`note-on-string:6:${fret}`]).every(
      (it) => it !== undefined && it.seen > 0 && it.correct >= 1 && it.correct / it.seen >= 0.8,
    ),
  ),
  def('first-interval-ear', (s) =>
    Object.entries(s.items).some(([id, it]) => id.startsWith('interval-ear:') && it.correct >= 1),
  ),
  def('level-1-complete', (s, units) => {
    const lessons = units.filter((u) => u.level === 1).flatMap((u) => u.lessons);
    return lessons.length > 0 && lessons.every((l) => done(s, l.id));
  }),
  def('placement-done', (s) => s.placement.theory !== undefined || s.placement.guitar !== undefined),
];

/** Ids whose test passes on `next` and that are not yet recorded in `next.achievements`. */
export function newAchievements(_prev: ProgressState, next: ProgressState, units: Unit[], _today: DayKey): string[] {
  void _prev; // accepted for API symmetry
  void _today;
  return ACHIEVEMENTS.filter((a) => !(a.id in next.achievements) && a.test(next, units)).map((a) => a.id);
}
