import { describe, expect, it } from 'vitest';
import { mergeProgress } from '../../src/game/merge';
import { initialState } from '../../src/game/progress';
import type { MicReport, ProgressState } from '../../src/game/progress';
import { createRng } from '../../src/content/rng';
import type { Rng } from '../../src/content/rng';

const base = (over: Partial<ProgressState> = {}): ProgressState => ({ ...initialState('en'), ...over });
const sk = (level: 0 | 1 | 2 | 3, lastPracticed?: string, intervalDays = 1, lowReviews = 0) =>
  ({ level, intervalDays, lowReviews, ...(lastPracticed ? { lastPracticed } : {}) });
const rep = (id: string, at: string): MicReport => ({ id, itemId: 'i', kind: 'note', at });

describe('mergeProgress rules', () => {
  it('xpByDay per-day max, xpTotal max', () => {
    const a = base({ xpTotal: 100, xpByDay: { '2026-01-01': 30, '2026-01-02': 5 } });
    const b = base({ xpTotal: 80, xpByDay: { '2026-01-01': 10, '2026-01-03': 20 } });
    const m = mergeProgress(a, b);
    expect(m.xpTotal).toBe(100);
    expect(m.xpByDay).toEqual({ '2026-01-01': 30, '2026-01-02': 5, '2026-01-03': 20 });
  });

  it('streak: later lastDay wins, best/freezes max', () => {
    const a = base({ streak: { current: 9, best: 9, lastDay: '2026-01-01', freezes: 0, daysSinceFreezeEarned: 3 } });
    const b = base({ streak: { current: 2, best: 4, lastDay: '2026-01-05', freezes: 2, daysSinceFreezeEarned: 1 } });
    expect(mergeProgress(a, b).streak).toEqual({
      current: 2, best: 9, lastDay: '2026-01-05', freezes: 2, daysSinceFreezeEarned: 1,
    });
  });

  it('streak: same lastDay -> higher current; neither lastDay -> a', () => {
    const mk = (current: number, d: number, lastDay?: string) =>
      base({ streak: { current, best: current, freezes: 0, daysSinceFreezeEarned: d, ...(lastDay ? { lastDay } : {}) } });
    expect(mergeProgress(mk(2, 1, '2026-01-05'), mk(5, 4, '2026-01-05')).streak.daysSinceFreezeEarned).toBe(4);
    expect(mergeProgress(mk(5, 4, '2026-01-05'), mk(2, 1, '2026-01-05')).streak.current).toBe(5);
    const m = mergeProgress(mk(1, 7), mk(3, 2));
    expect(m.streak.current).toBe(1);
    expect(m.streak.daysSinceFreezeEarned).toBe(7);
    expect(m.streak.best).toBe(3);
  });

  it('one side with lastDay beats one without', () => {
    const a = base();
    const b = base({ streak: { current: 3, best: 3, lastDay: '2026-01-05', freezes: 0, daysSinceFreezeEarned: 0 } });
    expect(mergeProgress(a, b).streak.current).toBe(3);
    expect(mergeProgress(b, a).streak.current).toBe(3);
  });

  it('skills: higher level wins; tie -> later lastPracticed, whole state; tie -> a', () => {
    const a = base({ skills: { x: sk(2, '2026-01-09', 4, 1), y: sk(1, '2026-01-01', 2, 0), z: sk(1, undefined, 7, 7), only: sk(1) } });
    const b = base({ skills: { x: sk(3, '2026-01-02', 8, 0), y: sk(1, '2026-01-04', 3, 2), z: sk(1, undefined, 1, 1) } });
    const m = mergeProgress(a, b).skills;
    expect(m['x']).toEqual(sk(3, '2026-01-02', 8, 0));
    expect(m['y']).toEqual(sk(1, '2026-01-04', 3, 2));
    expect(m['z']).toEqual(sk(1, undefined, 7, 7));
    expect(m['only']).toEqual(sk(1));
  });

  it('items: max seen/correct, later lastSeen, skillId from later side', () => {
    const a = base({ items: { k: { seen: 5, correct: 2, lastSeen: '2026-01-02', skillId: 'sa' } } });
    const b = base({ items: { k: { seen: 3, correct: 3, lastSeen: '2026-01-05', skillId: 'sb' }, n: { seen: 1, correct: 1, lastSeen: '2026-01-01' } } });
    const m = mergeProgress(a, b).items;
    expect(m['k']).toEqual({ seen: 5, correct: 3, lastSeen: '2026-01-05', skillId: 'sb' });
    expect(m['n']).toEqual({ seen: 1, correct: 1, lastSeen: '2026-01-01' });
  });

  it('achievements: union, earliest date', () => {
    const a = base({ achievements: { a: '2026-01-03' } });
    const b = base({ achievements: { a: '2026-01-01', b: '2026-01-02' } });
    expect(mergeProgress(a, b).achievements).toEqual({ a: '2026-01-01', b: '2026-01-02' });
  });

  it('placement per track max', () => {
    const a = base({ placement: { theory: 3 } });
    const b = base({ placement: { theory: 1, guitar: 2 } });
    expect(mergeProgress(a, b).placement).toEqual({ theory: 3, guitar: 2 });
    expect(mergeProgress(base(), base()).placement).toEqual({});
  });

  it('settings and settingsUpdatedAt from later settingsUpdatedAt; tie -> a', () => {
    const a = base({ settingsUpdatedAt: '2026-01-01T00:00:00.000Z', settings: { ...initialState('en').settings, locale: 'en' } });
    const b = base({ settingsUpdatedAt: '2026-01-02T00:00:00.000Z', settings: { ...initialState('fr').settings, locale: 'fr' } });
    const m = mergeProgress(a, b);
    expect(m.settings.locale).toBe('fr');
    expect(m.settingsUpdatedAt).toBe(b.settingsUpdatedAt);
    expect(mergeProgress(a, { ...b, settingsUpdatedAt: a.settingsUpdatedAt }).settings.locale).toBe('en');
  });

  it('micReports: union by id, newest 50 kept', () => {
    const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString();
    const a = base({ micReports: Array.from({ length: 40 }, (_, i) => rep(`a${i}`, at(i * 2))) });
    const b = base({ micReports: [rep('a3', at(6)), ...Array.from({ length: 30 }, (_, i) => rep(`b${i}`, at(i * 2 + 1)))] });
    const m = mergeProgress(a, b).micReports;
    expect(m).toHaveLength(50);
    expect(new Set(m.map((r) => r.id)).size).toBe(50);
    const ats = m.map((r) => r.at);
    expect(ats).toEqual([...ats].sort());
    expect(ats[ats.length - 1]).toBe(at(78));
    expect(m.map((r) => r.id)).not.toContain('a0');
  });

  it('updatedAt max, ownerId a ?? b, version 1', () => {
    const a = base({ updatedAt: '2026-01-01T00:00:00.000Z', ownerId: null });
    const b = base({ updatedAt: '2026-01-02T00:00:00.000Z', ownerId: 'u-b' });
    const m = mergeProgress(a, b);
    expect(m.updatedAt).toBe(b.updatedAt);
    expect(m.ownerId).toBe('u-b');
    expect(mergeProgress({ ...a, ownerId: 'u-a' }, b).ownerId).toBe('u-a');
    expect(m.version).toBe(1);
  });

  it('resetAt: max of both; a side last changed before the other side\'s reset loses its progress, keeps settings rules', () => {
    // Device B: old progress, never saw the reset. Remote: A's reset (and nothing since).
    const deviceB = base({
      xpTotal: 900,
      xpByDay: { '2026-01-01': 900 },
      skills: { x: sk(3, '2026-01-01') },
      items: { i: { seen: 4, correct: 4, lastSeen: '2026-01-01' } },
      achievements: { 'first-lesson': '2026-01-01' },
      placement: { theory: 3 },
      streak: { current: 5, best: 9, freezes: 2, daysSinceFreezeEarned: 1, lastDay: '2026-01-01' },
      micReports: [rep('r1', '2026-01-01T00:00:00.000Z')],
      updatedAt: '2026-01-01T10:00:00.000Z',
      settings: { ...base().settings, dailyGoalXp: 100 },
      settingsUpdatedAt: '2026-01-01T09:00:00.000Z',
    });
    const resetRemote = base({ resetAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' });
    const expected = { ...resetRemote, settings: deviceB.settings, settingsUpdatedAt: deviceB.settingsUpdatedAt };
    expect(mergeProgress(deviceB, resetRemote)).toEqual(expected);
    expect(mergeProgress(resetRemote, deviceB)).toEqual(expected);
  });

  it('resetAt: progress made after the reset is kept', () => {
    const reset = base({ resetAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' });
    const later = base({ xpTotal: 30, xpByDay: { '2026-01-03': 30 }, updatedAt: '2026-01-03T00:00:00.000Z' });
    const m = mergeProgress(reset, later);
    expect(m.xpTotal).toBe(30);
    expect(m.resetAt).toBe(reset.resetAt);
    expect(m.updatedAt).toBe(later.updatedAt);
  });

  it('does not mutate inputs', () => {
    const a = base({ xpByDay: { '2026-01-01': 1 }, skills: { x: sk(1) } });
    const b = base({ xpByDay: { '2026-01-01': 9 }, skills: { x: sk(2) } });
    const sa = JSON.stringify(a);
    const sb = JSON.stringify(b);
    mergeProgress(a, b);
    expect(JSON.stringify(a)).toBe(sa);
    expect(JSON.stringify(b)).toBe(sb);
  });
});

// ---- property tests ----
const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
const ts = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString();
const IDS = ['s1', 's2', 's3', 's4', 's5'];
const ITEMS = ['i1', 'i2', 'i3', 'i4'];
const ACH = ['first-lesson', 'streak-3', 'xp-500'];

/** Distinct values per side: `side` (0|1) keeps tie-able fields (days/timestamps) disjoint between the two states. */
function gen(r: Rng, side: 0 | 1, shared: { owner: string | null; reportIds: string[] }): ProgressState {
  const u = (n: number) => n * 2 + side; // unique across sides
  const s = initialState(r.pick(['en', 'fr'] as const));
  s.settings = { ...s.settings, theme: r.pick(['system', 'light', 'dark'] as const), dailyGoalXp: r.pick([20, 50, 100] as const), soundOn: r.next() > 0.5 };
  s.settingsUpdatedAt = ts(u(r.int(0, 500)));
  const updated = u(r.int(0, 500));
  s.updatedAt = ts(updated);
  // A reset always stamps updatedAt too, so resetAt <= updatedAt within a state.
  if (r.next() > 0.6) s.resetAt = ts(u(r.int(0, (updated - side) / 2)));
  s.ownerId = r.next() > 0.5 ? shared.owner : null;
  s.xpTotal = r.int(0, 2000);
  for (let i = 0; i < r.int(0, 6); i++) s.xpByDay[day(r.int(0, 20))] = r.int(0, 200);
  s.streak = {
    current: r.int(0, 30), best: r.int(0, 40), freezes: r.int(0, 3), daysSinceFreezeEarned: r.int(0, 6),
    lastDay: day(u(r.int(0, 30))), // distinct per side: a lastDay tie would pick by `current`/`a`
  };
  for (const id of IDS) {
    if (r.next() > 0.6) continue;
    const level = r.pick([0, 1, 2, 3] as const);
    s.skills[id] = { level, intervalDays: r.int(1, 30), lowReviews: r.int(0, 3), lastPracticed: day(u(r.int(0, 30))) };
  }
  for (const id of ITEMS) {
    if (r.next() > 0.6) continue;
    s.items[id] = { seen: r.int(1, 20), correct: r.int(0, 20), lastSeen: day(u(r.int(0, 30))), ...(r.next() > 0.3 ? { skillId: r.pick(IDS) } : {}) };
  }
  for (const id of ACH) if (r.next() > 0.5) s.achievements[id] = day(r.int(0, 30));
  if (r.next() > 0.5) s.placement.theory = r.int(0, 5);
  if (r.next() > 0.5) s.placement.guitar = r.int(0, 5);
  const n = r.int(0, 60);
  const reports: MicReport[] = [];
  for (let i = 0; i < n; i++) {
    const id = r.next() > 0.7 ? r.pick(shared.reportIds) : `r${side}-${i}`;
    if (reports.some((x) => x.id === id)) continue;
    // a shared id always carries identical content (timestamp derived from the id)
    const at = id.startsWith('sh') ? ts(1000 + Number(id.slice(2)) * 2) : ts(u(r.int(0, 400)));
    reports.push({ id, itemId: 'i1', kind: r.pick(['note', 'chord', 'power'] as const), at });
  }
  // distinct `at` within a state, sorted ascending, capped like the app (newest 50)
  const seen = new Set<string>();
  s.micReports = reports
    .filter((x) => (seen.has(x.at) ? false : (seen.add(x.at), true)))
    .sort((x, y) => (x.at < y.at ? -1 : 1))
    .slice(-50);
  // shared ids keep identical content (kind) across sides
  s.micReports = s.micReports.map((x) => (x.id.startsWith('sh') ? { ...x, kind: 'note' as const } : x));
  return s;
}

describe('mergeProgress properties (seeded)', () => {
  const shared = { owner: 'user-1', reportIds: ['sh1', 'sh2', 'sh3'] };
  const rng = createRng(20261202);
  const pairs = Array.from({ length: 100 }, () => [gen(rng, 0, shared), gen(rng, 1, shared)] as const);

  it('commutative: merge(a,b) equals merge(b,a)', () => {
    for (const [a, b] of pairs) expect(mergeProgress(a, b)).toEqual(mergeProgress(b, a));
  });

  it('idempotent: merge(a,a) equals a', () => {
    for (const [a, b] of pairs) {
      expect(mergeProgress(a, a)).toEqual(a);
      expect(mergeProgress(b, b)).toEqual(b);
    }
  });

  it('the generator exercises resets on both sides', () => {
    expect(pairs.some(([a, b]) => a.updatedAt < b.resetAt && a.resetAt < b.resetAt)).toBe(true);
    expect(pairs.some(([a, b]) => b.updatedAt < a.resetAt && b.resetAt < a.resetAt)).toBe(true);
  });

  it('monotonic: merged never loses earned progress (except progress superseded by a later reset)', () => {
    const stale = (x: ProgressState, y: ProgressState) => x.resetAt < y.resetAt && x.updatedAt < y.resetAt;
    for (const [a, b] of pairs) {
      const m = mergeProgress(a, b);
      expect(m.resetAt).toBe(a.resetAt > b.resetAt ? a.resetAt : b.resetAt);
      const kept = [a, b].filter((x) => !stale(x, x === a ? b : a));
      expect(m.xpTotal).toBeGreaterThanOrEqual(Math.max(0, ...kept.map((x) => x.xpTotal)));
      expect(m.streak.best).toBeGreaterThanOrEqual(Math.max(0, ...kept.map((x) => x.streak.best)));
      for (const side of kept) {
        for (const [id, v] of Object.entries(side.skills)) expect(m.skills[id]?.level ?? -1).toBeGreaterThanOrEqual(v.level);
        for (const [id, v] of Object.entries(side.items)) {
          expect(m.items[id]?.seen ?? -1).toBeGreaterThanOrEqual(v.seen);
          expect(m.items[id]?.correct ?? -1).toBeGreaterThanOrEqual(v.correct);
        }
        for (const id of Object.keys(side.achievements)) expect(m.achievements[id]).toBeDefined();
        for (const [d, xp] of Object.entries(side.xpByDay)) expect(m.xpByDay[d] ?? -1).toBeGreaterThanOrEqual(xp);
      }
    }
  });
});
