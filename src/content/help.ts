import type { FretPos } from '../theory';
import type { Answer, Demo, Exercise, Text } from './types';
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

/**
 * "Show me" demo for an exercise, or null when its template has none.
 * A play exercise uses its own template's demo when it has one, otherwise its fallback's (also when answered by mic).
 */
export function demoFor(ex: Exercise, answer?: Answer): Demo | null {
  const own = TEMPLATES[ex.templateId]?.demo?.(ex, answer) ?? null;
  if (own || ex.type !== 'play') return own;
  return demoFor(ex.fallback, answer?.type === 'play' ? undefined : answer);
}

/** Landmark positions the hint glows on the answer fretboard; a play exercise falls back like `hintFor`. */
export function hintMarksFor(ex: Exercise): FretPos[] {
  const own = TEMPLATES[ex.templateId]?.hintMarks?.(ex);
  if (own) return own;
  return ex.type === 'play' ? hintMarksFor(ex.fallback) : [];
}
