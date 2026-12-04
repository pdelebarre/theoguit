import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLessonPath, safePath, takeTuneNudge, withReturn } from '../../../src/ui/tools/links';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('tool links', () => {
  it('safePath keeps same-app paths only', () => {
    expect(safePath('/lesson/T3-1?seed=2')).toBe('/lesson/T3-1?seed=2');
    for (const bad of [null, undefined, '', 'lesson', '//evil.example', '/\\evil', 'https://x.y/', '/a\nb']) expect(safePath(bad)).toBeNull();
  });

  it('withReturn passes the return target on, encoded', () => {
    expect(withReturn('/tuner', null)).toBe('/tuner');
    expect(withReturn('/metronome', '/lesson/T3-1?seed=2')).toBe('/metronome?return=%2Flesson%2FT3-1%3Fseed%3D2');
  });

  it('isLessonPath: lessons, reviews, test-outs, placement, onboarding', () => {
    for (const p of ['/lesson/T1-1', '/review', '/testout/T1', '/placement/theory', '/onboarding']) expect(isLessonPath(p)).toBe(true);
    for (const p of ['/', '/settings', '/tuner', '/metronome', '/done', '/reviewer', '/lessons']) expect(isLessonPath(p)).toBe(false);
  });

  it('takeTuneNudge: once per day; a new day nudges again', () => {
    expect(takeTuneNudge('2026-12-04')).toBe(true);
    expect(takeTuneNudge('2026-12-04')).toBe(false);
    expect(takeTuneNudge('2026-12-05')).toBe(true);
  });

  it('takeTuneNudge: no storage, no nudge (never throws)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(takeTuneNudge('2026-12-04')).toBe(false);
  });
});
