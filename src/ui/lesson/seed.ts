/**
 * Seed for exercise generation. `?seed=` is honoured only in E2E builds
 * (VITE_E2E=1) so Playwright can get deterministic lessons.
 */
export function lessonSeed(search: string, now: number = Date.now()): number {
  if (import.meta.env.VITE_E2E === '1') {
    const raw = new URLSearchParams(search).get('seed');
    const n = raw === null ? NaN : Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return now;
}
