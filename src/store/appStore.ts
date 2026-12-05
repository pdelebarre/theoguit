import { createStore, useStore } from 'zustand';
import type { StoreApi } from 'zustand';
import { UNITS } from '../content/curriculum';
import type { Unit } from '../content/types';
import { newAchievements } from '../game/achievements';
import { applyReview, completeLesson, recordItem } from '../game/mastery';
import { initialState, localDay } from '../game/progress';
import type { DayKey, MicReport, ProgressState } from '../game/progress';
import { detectLocale } from '../i18n';
import { addXp, lessonXp } from '../game/xp';
import { TESTOUT_PASS } from '../ui/lesson/runner';
import { LocalProgressStore } from './progressStore';
import type { ProgressStore } from './progressStore';

export interface FinishInput {
  lessonId: string;
  /** `mic`: answered correctly through the microphone (earns XP_MIC_BONUS). */
  results: { itemId: string; skillId: string; firstTry: boolean; mic?: boolean }[];
  mode: 'lesson' | 'review' | 'testout';
  unitId?: string;
}

export interface FinishOutput {
  xp: ReturnType<typeof lessonXp>;
  newAchievements: string[];
  streakIncreased: boolean;
}

export interface GameFinishInput {
  /** Answers to record into note memory (Coaching tap answers only). */
  records: { itemId: string; skillId: string; firstTry: boolean }[];
  /** XP already capped by the daily game allowance. */
  xp: number;
}

export interface AppState {
  progress: ProgressState;
  /** "Guitar in hand" mode for this session only (never saved or synced). */
  micMode: boolean;
  setMicMode(on: boolean): void;
  setSettings(p: Partial<ProgressState['settings']>): void;
  finishLesson(r: FinishInput, now?: Date): FinishOutput;
  /** A note game ended: record its answers and add its XP. Never touches lesson levels or achievements. */
  finishGame(r: GameFinishInput, now?: Date): void;
  applyPlacement(track: 'theory' | 'guitar', unitsPassed: number): void;
  markTestOut(unitId: string): void;
  resetProgress(): void;
  /** Replace progress wholesale (e.g. after a cloud merge); saved as-is. */
  replaceProgress(p: ProgressState): void;
  recordMicReport(r: Omit<MicReport, 'id' | 'at'>): void;
}

const MIC_REPORTS_KEPT = 50;

function completeLessons(p: ProgressState, lessonIds: string[], today: DayKey): ProgressState {
  const skills = { ...p.skills };
  for (const id of lessonIds) {
    if ((skills[id]?.level ?? 0) === 0) skills[id] = completeLesson(skills[id], today);
  }
  return { ...p, skills };
}

/** Record achievements newly earned by `next` (relative to `prev`). */
function withAchievements(prev: ProgressState, next: ProgressState, all: Unit[], today: DayKey): ProgressState {
  const earned = newAchievements(prev, next, all, today);
  if (earned.length === 0) return next;
  const achievements = { ...next.achievements };
  for (const id of earned) achievements[id] = today;
  return { ...next, achievements };
}

function initialLocale(): 'en' | 'fr' {
  try {
    return detectLocale(navigator.languages?.length ? navigator.languages : [navigator.language]);
  } catch {
    return 'en';
  }
}

export function createAppStore(
  store: ProgressStore,
  now: () => Date,
  units: () => Unit[],
): StoreApi<AppState> {
  const initial = store.load() ?? initialState(initialLocale());

  return createStore<AppState>((set, get) => {
    const commit = (progress: ProgressState) => {
      set({ progress });
      store.save(progress);
    };
    /** Commit a progress change, stamping `updatedAt` from the injected clock. */
    const commitChange = (progress: ProgressState, at: Date = now()) =>
      commit({ ...progress, updatedAt: at.toISOString() });

    return {
      progress: initial,
      micMode: false,

      setMicMode(on) {
        set({ micMode: on });
      },

      setSettings(p) {
        const cur = get().progress;
        const stamp = now().toISOString();
        commit({ ...cur, settings: { ...cur.settings, ...p }, updatedAt: stamp, settingsUpdatedAt: stamp });
      },

      finishLesson(r, at) {
        const today = localDay(at ?? now());
        const prev = get().progress;
        let next = prev;

        let items = next.items;
        for (const x of r.results) items = recordItem(items, x.itemId, x.firstTry, today, x.skillId);
        next = { ...next, items };

        let xp = { base: 0, bonus: 0, micBonus: 0, total: 0 };
        if (r.mode === 'testout') {
          const passed = r.results.filter((x) => x.firstTry).length;
          if (r.unitId && passed >= TESTOUT_PASS) {
            const unit = units().find((u) => u.id === r.unitId);
            if (unit) {
              next = completeLessons(next, unit.lessons.map((l) => l.id), today);
            }
          }
        } else {
          const skills = { ...next.skills };
          if (r.mode === 'lesson') {
            const cur = skills[r.lessonId];
            if (!cur || cur.level === 0) {
              skills[r.lessonId] = completeLesson(cur, today);
            } else {
              const acc = r.results.length
                ? r.results.filter((x) => x.firstTry).length / r.results.length
                : 1;
              skills[r.lessonId] = applyReview(cur, acc, today);
            }
          } else {
            const bySkill = new Map<string, { n: number; ok: number }>();
            for (const x of r.results) {
              const g = bySkill.get(x.skillId) ?? { n: 0, ok: 0 };
              g.n++;
              if (x.firstTry) g.ok++;
              bySkill.set(x.skillId, g);
            }
            for (const [id, g] of bySkill) {
              const cur = skills[id];
              if (cur && cur.level > 0) skills[id] = applyReview(cur, g.ok / g.n, today);
            }
          }
          next = { ...next, skills };
          xp = lessonXp(r.results);
          next = addXp(next, xp.total, today);
        }

        const earned = newAchievements(prev, next, units(), today);
        if (earned.length > 0) {
          const achievements = { ...next.achievements };
          for (const id of earned) achievements[id] = today;
          next = { ...next, achievements };
        }

        commitChange(next, at ?? now());
        return {
          xp,
          newAchievements: earned,
          streakIncreased: next.streak.current > prev.streak.current,
        };
      },

      finishGame(r, at) {
        const today = localDay(at ?? now());
        let next = get().progress;
        let items = next.items;
        for (const x of r.records) items = recordItem(items, x.itemId, x.firstTry, today, x.skillId);
        next = { ...next, items };
        if (r.xp > 0) next = addXp(next, r.xp, today);
        commitChange(next, at ?? now());
      },

      applyPlacement(track, unitsPassed) {
        const today = localDay(now());
        const prev = get().progress;
        const passed = Math.max(0, unitsPassed);
        const ids = units()
          .filter((u) => u.track === track)
          .slice(0, passed)
          .flatMap((u) => u.lessons.map((l) => l.id));
        const done = completeLessons(prev, ids, today);
        const placement = { ...done.placement, [track]: Math.max(prev.placement[track] ?? 0, passed) };
        commitChange(withAchievements(prev, { ...done, placement }, units(), today));
      },

      markTestOut(unitId) {
        const today = localDay(now());
        const unit = units().find((u) => u.id === unitId);
        if (!unit) return;
        const prev = get().progress;
        commitChange(withAchievements(prev, completeLessons(prev, unit.lessons.map((l) => l.id), today), units(), today));
      },

      resetProgress() {
        store.clear();
        // resetAt is the sync tombstone: copies of the old progress (other devices, the cloud) lose to it.
        const stamp = now().toISOString();
        commit({ ...initialState(get().progress.settings.locale), resetAt: stamp, updatedAt: stamp });
      },

      replaceProgress(p) {
        commit(p);
      },

      recordMicReport(r) {
        const cur = get().progress;
        const at = now().toISOString();
        const report: MicReport = { ...r, id: crypto.randomUUID(), at };
        commit({ ...cur, micReports: [...cur.micReports, report].slice(-MIC_REPORTS_KEPT), updatedAt: at });
      },
    };
  });
}

export const appStore = createAppStore(new LocalProgressStore(), () => new Date(), () => UNITS);

export function useAppStore<T>(selector: (s: AppState) => T): T {
  return useStore(appStore, selector);
}
