/** What the note games may ask: ranges, unlocks, round kinds and difficulty steps (pure). */
import type { Rng } from '../content/rng';
import { nameMarkedNote, noteOnString } from '../content/templates/guitar-l1';
import type { Exercise, Template } from '../content/types';
import type { StringNum } from '../theory';

export type Range = 'low' | 'neck';
export type Mode = 'coach' | 'race' | 'score';
export type Input = 'tap' | 'mic';
export type RoundKind = 'find' | 'name';

export const RANGES: readonly Range[] = ['low', 'neck'];
export const MODES: readonly Mode[] = ['coach', 'race', 'score'];

type Skills = Record<string, { level: number } | undefined>;
const met = (skills: Skills, id: string): boolean => (skills[id]?.level ?? 0) > 0;

/** The lesson that unlocks each range. */
export const UNLOCKED_BY: Record<Range, string> = { low: 'G2-1', neck: 'G5-1' };

export function rangeUnlocked(range: Range, skills: Skills): boolean {
  return met(skills, UNLOCKED_BY[range]);
}

/** Round kinds allowed: only what the lessons taught. The guitar can only answer Find it. */
export function roundKinds(range: Range, input: Input, skills: Skills): RoundKind[] {
  if (input === 'mic') return ['find'];
  if (range === 'neck') return ['find', 'name'];
  return met(skills, 'G2-2') ? ['find', 'name'] : ['find'];
}

export interface Step {
  strings: StringNum[];
  maxFret: number;
  accidentals: boolean;
}

const LOW: Step[] = [
  { strings: [6, 5], maxFret: 5, accidentals: false },
  { strings: [6, 5], maxFret: 12, accidentals: false },
];
const NECK: Step[] = [
  { strings: [6, 5], maxFret: 12, accidentals: false },
  { strings: [6, 5, 4], maxFret: 12, accidentals: false },
  { strings: [6, 5, 4, 3], maxFret: 12, accidentals: false },
  { strings: [6, 5, 4, 3, 2, 1], maxFret: 12, accidentals: false },
  { strings: [6, 5, 4, 3, 2, 1], maxFret: 12, accidentals: true },
];

/** Difficulty steps; Coaching and Race always play the last one. */
export function steps(range: Range): Step[] {
  return range === 'low' ? LOW : NECK;
}

const cache = new Map<string, Template>();

/**
 * One question from the lessons' own templates (same spelling, accepted frets and hints; the
 * template ids are the lessons' so hints and "Show me" resolve). Name it is natural only.
 */
export function makeQuestion(range: Range, step: Step, kind: RoundKind, rng: Rng): Exercise {
  const key = `${range}:${kind}:${step.strings.join('')}:${step.maxFret}:${step.accidentals}`;
  let t = cache.get(key);
  if (!t) {
    const low = range === 'low';
    if (kind === 'find') {
      t = low
        ? noteOnString(step.strings, 'G2-1', 'note-on-string', false, step.maxFret)
        : noteOnString(step.strings, 'G5-1', 'note-on-string-upper', step.accidentals, step.maxFret);
    } else {
      t = nameMarkedNote(step.strings, low ? 'G2-2' : 'G5-1', 'name-marked-note', step.maxFret);
    }
    cache.set(key, t);
  }
  return t.generate(rng);
}
