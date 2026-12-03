import type { Answer, Exercise, Text } from './types';
import { TEMPLATES } from './templates';

/** Hint for an exercise (never reveals the answer), or null when its template has none. */
export function hintFor(ex: Exercise): Text | null {
  const t = TEMPLATES[ex.templateId];
  if (ex.type === 'play') return t?.hint?.(ex) ?? hintFor(ex.fallback);
  return t?.hint?.(ex) ?? null;
}

/**
 * Explanation lines for an exercise: line 1 derives the answer, optional line 2 comments on the learner's answer.
 * A play exercise answered on its fallback (or not yet answered) is explained by the fallback.
 */
export function explainFor(ex: Exercise, answer?: Answer): Text[] {
  if (ex.type === 'play' && answer?.type !== 'play') return explainFor(ex.fallback, answer);
  return TEMPLATES[ex.templateId]?.explain?.(ex, answer) ?? [];
}
