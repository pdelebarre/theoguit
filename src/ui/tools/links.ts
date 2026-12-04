/** A same-app path from `?return=` (no protocol-relative or control characters), else null. */
export function safePath(r: string | null | undefined): string | null {
  // eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
  return r && /^\/(?![/\\])[^\\\u0000-\u001f]*$/.test(r) ? r : null;
}

/** `path`, carrying the return target on if there is one. */
export function withReturn(path: '/tuner' | '/metronome', ret: string | null): string {
  return ret ? `${path}?return=${encodeURIComponent(ret)}` : path;
}

/** Where the lesson-like screens live: leaving them loses the lesson, so the Tools button hides there. */
export function isLessonPath(pathname: string): boolean {
  return /^\/(lesson|review|testout|placement|onboarding)(\/|$)/.test(pathname);
}

const NUDGE_KEY = 'theoguit.tuneNudge';

/** True at most once per local day: the "Tuned up?" nudge in mic mode. Storage failures mean no nudge. */
export function takeTuneNudge(day: string): boolean {
  try {
    if (localStorage.getItem(NUDGE_KEY) === day) return false;
    localStorage.setItem(NUDGE_KEY, day);
    return true;
  } catch {
    return false;
  }
}
