import type { ItemStat, MicReport, ProgressState, SkillState } from './progress';

const MIC_REPORTS_KEPT = 50;

const maxStr = (x: string, y: string) => (y > x ? y : x);
const minStr = (x: string, y: string) => (y < x ? y : x);

/** Union of two records; `pick` resolves keys present on both sides. */
function mergeRecords<T>(
  a: Record<string, T>,
  b: Record<string, T>,
  pick: (x: T, y: T) => T,
): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const cur = out[k];
    out[k] = cur === undefined ? v : pick(cur, v);
  }
  return out;
}

/** Later of two optional day keys is "greater"; undefined sorts before any day. */
const later = (x?: string, y?: string): boolean => (y ?? '') > (x ?? '');

function pickSkill(a: SkillState, b: SkillState): SkillState {
  if (b.level !== a.level) return b.level > a.level ? b : a;
  return later(a.lastPracticed, b.lastPracticed) ? b : a;
}

function pickItem(a: ItemStat, b: ItemStat): ItemStat {
  const newer = b.lastSeen > a.lastSeen ? b : a; // tie: a
  const out: ItemStat = {
    seen: Math.max(a.seen, b.seen),
    correct: Math.max(a.correct, b.correct),
    lastSeen: newer.lastSeen,
  };
  if (newer.skillId !== undefined) out.skillId = newer.skillId;
  return out;
}

function mergeStreak(a: ProgressState['streak'], b: ProgressState['streak']): ProgressState['streak'] {
  let chosen = a;
  if (a.lastDay !== b.lastDay) {
    chosen = later(a.lastDay, b.lastDay) ? b : a;
  } else if (a.lastDay !== undefined && b.current > a.current) {
    chosen = b;
  }
  const out: ProgressState['streak'] = {
    current: chosen.current,
    best: Math.max(a.best, b.best),
    freezes: Math.max(a.freezes, b.freezes),
    daysSinceFreezeEarned: chosen.daysSinceFreezeEarned,
  };
  if (chosen.lastDay !== undefined) out.lastDay = chosen.lastDay;
  return out;
}

function mergeReports(a: MicReport[], b: MicReport[]): MicReport[] {
  const byId = new Map<string, MicReport>();
  for (const r of [...a, ...b]) if (!byId.has(r.id)) byId.set(r.id, r);
  return [...byId.values()]
    .sort((x, y) => (x.at === y.at ? (x.id < y.id ? -1 : x.id > y.id ? 1 : 0) : x.at < y.at ? -1 : 1))
    .slice(-MIC_REPORTS_KEPT);
}

function mergePlacement(a: ProgressState['placement'], b: ProgressState['placement']): ProgressState['placement'] {
  const out: ProgressState['placement'] = {};
  for (const t of ['theory', 'guitar'] as const) {
    const x = a[t];
    const y = b[t];
    if (x !== undefined || y !== undefined) out[t] = Math.max(x ?? 0, y ?? 0);
  }
  return out;
}

const EPOCH = new Date(0).toISOString();

/**
 * `x` without its progress if it predates `y`'s reset: `y` saw a reset that `x` has not, and `x` has
 * not changed since. Settings, timestamps and owner are kept (settings merge by settingsUpdatedAt).
 */
function afterReset(x: ProgressState, y: ProgressState): ProgressState {
  const xReset = x.resetAt ?? EPOCH;
  const yReset = y.resetAt ?? EPOCH;
  if (!(xReset < yReset && x.updatedAt < yReset)) return x;
  return {
    ...x,
    xpTotal: 0,
    xpByDay: {},
    streak: { current: 0, best: 0, freezes: 0, daysSinceFreezeEarned: 0 },
    skills: {},
    items: {},
    achievements: {},
    placement: {},
    micReports: [],
  };
}

/**
 * Merge two users' progress keeping the best of both; never loses earned
 * progress, except progress superseded by a later "Reset progress" on the
 * other side (resetAt tombstone, Ruling R11). Pure, commutative (barring exact
 * timestamp ties, which pick `a`) and idempotent. Spec section 5.4.
 */
export function mergeProgress(a0: ProgressState, b0: ProgressState): ProgressState {
  const a = afterReset(a0, b0);
  const b = afterReset(b0, a0);
  const settingsSide = b.settingsUpdatedAt > a.settingsUpdatedAt ? b : a;
  return {
    version: 1,
    settings: { ...settingsSide.settings },
    settingsUpdatedAt: settingsSide.settingsUpdatedAt,
    xpTotal: Math.max(a.xpTotal, b.xpTotal),
    xpByDay: mergeRecords(a.xpByDay, b.xpByDay, Math.max),
    streak: mergeStreak(a.streak, b.streak),
    skills: mergeRecords(a.skills, b.skills, pickSkill),
    items: mergeRecords(a.items, b.items, pickItem),
    achievements: mergeRecords(a.achievements, b.achievements, minStr),
    placement: mergePlacement(a.placement, b.placement),
    updatedAt: maxStr(a.updatedAt, b.updatedAt),
    ownerId: a.ownerId ?? b.ownerId,
    micReports: mergeReports(a.micReports, b.micReports),
    resetAt: maxStr(a.resetAt ?? EPOCH, b.resetAt ?? EPOCH),
  };
}
