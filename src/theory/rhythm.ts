export type NoteValue = 'whole' | 'half' | 'quarter' | 'eighth';

/** Beats per note value in 4/4. */
export const BEATS: Record<NoteValue, number> = { whole: 4, half: 2, quarter: 1, eighth: 0.5 };

export function barTotal(values: NoteValue[]): number {
  return values.reduce((sum, v) => sum + BEATS[v], 0);
}
