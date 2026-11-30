/** Questions asked at each probe unit. */
export const QUESTIONS_PER_PROBE = 2;
/** Hard cap on questions per track. */
export const MAX_QUESTIONS = 12;

export interface PlacementState {
  units: string[];
  /** Units known so far (a prefix of `units`). */
  lo: number;
  /** Units at index >= hi are not known. */
  hi: number;
  probe: number;
  asked: number;
  correctAtProbe: number;
  askedAtProbe: number;
}

export function startPlacement(trackUnits: string[]): PlacementState {
  const hi = trackUnits.length;
  return { units: trackUnits, lo: 0, hi, probe: Math.floor(hi / 2), asked: 0, correctAtProbe: 0, askedAtProbe: 0 };
}

/** Binary search for the first unit the user does not know. Result `unitsPassed = lo`. */
export function placementNext(s: PlacementState, correct: boolean): PlacementState | { done: true; unitsPassed: number } {
  const asked = s.asked + 1;
  const askedAtProbe = s.askedAtProbe + 1;
  const correctAtProbe = s.correctAtProbe + (correct ? 1 : 0);
  if (askedAtProbe < QUESTIONS_PER_PROBE) return { ...s, asked, askedAtProbe, correctAtProbe };

  let { lo, hi } = s;
  if (correctAtProbe === QUESTIONS_PER_PROBE) lo = s.probe + 1;
  else hi = s.probe;
  if (lo >= hi || asked >= MAX_QUESTIONS) return { done: true, unitsPassed: lo };
  return { ...s, lo, hi, probe: Math.floor((lo + hi) / 2), asked, askedAtProbe: 0, correctAtProbe: 0 };
}
