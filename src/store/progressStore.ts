import { z } from 'zod';
import type { ProgressState } from '../game/progress';

export interface ProgressStore {
  load(): ProgressState | null;
  save(s: ProgressState): void;
  clear(): void;
}

const KEY = 'theoguit.progress';

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const skillSchema = z.object({
  level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  lastPracticed: dayKey.optional(),
  intervalDays: z.number(),
  lowReviews: z.number(),
});

const itemSchema = z.object({
  seen: z.number(),
  correct: z.number(),
  lastSeen: dayKey,
  skillId: z.string().optional(),
});

const EPOCH = '1970-01-01T00:00:00.000Z';

const micReportSchema = z.object({
  id: z.string(),
  itemId: z.string(),
  kind: z.enum(['note', 'chord', 'power']),
  at: z.string(),
});

const progressSchema = z.object({
  version: z.literal(1),
  settings: z.object({
    locale: z.enum(['en', 'fr', 'nl', 'de', 'es', 'it', 'pt']),
    naming: z.enum(['letter', 'german', 'dutch', 'solfege']),
    dailyGoalXp: z.union([z.literal(20), z.literal(50), z.literal(100)]),
    theme: z.enum(['system', 'light', 'dark']),
    onboarded: z.boolean(),
    soundOn: z.boolean().default(true),
  }),
  xpTotal: z.number(),
  xpByDay: z.record(dayKey, z.number()),
  streak: z.object({
    current: z.number(),
    best: z.number(),
    lastDay: dayKey.optional(),
    freezes: z.number(),
    daysSinceFreezeEarned: z.number(),
  }),
  skills: z.record(skillSchema),
  items: z.record(itemSchema),
  achievements: z.record(dayKey),
  placement: z.object({ theory: z.number().optional(), guitar: z.number().optional() }),
  updatedAt: z.string().default(EPOCH),
  settingsUpdatedAt: z.string().default(EPOCH),
  ownerId: z.string().nullable().default(null),
  micReports: z.array(micReportSchema).default([]),
  resetAt: z.string().default(EPOCH),
});

export class LocalProgressStore implements ProgressStore {
  /** Validates a parsed value; null when it is not a known, valid state. */
  migrate(raw: unknown): ProgressState | null {
    const r = progressSchema.safeParse(raw);
    return r.success ? (r.data as ProgressState) : null;
  }

  load(): ProgressState | null {
    let text: string | null;
    try {
      text = localStorage.getItem(KEY);
    } catch {
      return null;
    }
    if (text === null) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      this.keepCorrupt(text);
      return null;
    }
    const state = this.migrate(parsed);
    if (!state) this.keepCorrupt(text);
    return state;
  }

  save(s: ProgressState): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* private mode or quota: progress stays in memory only */
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }

  private keepCorrupt(text: string): void {
    try {
      localStorage.setItem(`${KEY}.corrupt-${Date.now()}`, text);
    } catch {
      /* ignore */
    }
  }
}
