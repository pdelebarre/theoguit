import { describe, expect, it } from 'vitest';
import { placementNext, startPlacement } from '../../src/game/placement';
import type { PlacementState } from '../../src/game/placement';

const units = Array.from({ length: 8 }, (_, i) => `U${i}`);

/** Simulate a user who knows exactly the first `known` units. */
function run(known: number, list = units) {
  let s: PlacementState = startPlacement(list);
  let asked = 0;
  for (let guard = 0; guard < 50; guard++) {
    if (s.lo >= s.hi) return { unitsPassed: s.lo, asked };
    const correct = s.probe < known;
    asked++;
    const r = placementNext(s, correct);
    if ('done' in r) return { unitsPassed: r.unitsPassed, asked };
    s = r;
  }
  throw new Error('did not terminate');
}

describe('placement', () => {
  it('starts with lo 0, hi n, probe in the middle', () => {
    expect(startPlacement(units)).toMatchObject({ lo: 0, hi: 8, probe: 4, asked: 0, correctAtProbe: 0, askedAtProbe: 0 });
  });

  it('asks 2 questions per probe; both right moves lo up, otherwise hi down', () => {
    let s = startPlacement(units);
    const r = placementNext(s, true);
    expect('done' in r).toBe(false);
    s = r as PlacementState;
    expect(s).toMatchObject({ probe: 4, askedAtProbe: 1, correctAtProbe: 1, asked: 1 });
    s = placementNext(s, true) as PlacementState;
    expect(s).toMatchObject({ lo: 5, hi: 8, probe: 6, askedAtProbe: 0, correctAtProbe: 0, asked: 2 });
    s = placementNext(s, true) as PlacementState;
    s = placementNext(s, false) as PlacementState;
    expect(s).toMatchObject({ lo: 5, hi: 6, probe: 5 });
  });

  it('knows exactly 5 of 8 -> 5 within 12 questions', () => {
    const r = run(5);
    expect(r.unitsPassed).toBe(5);
    expect(r.asked).toBeLessThanOrEqual(12);
  });

  it('knows none -> 0, knows all -> 8', () => {
    expect(run(0).unitsPassed).toBe(0);
    expect(run(8).unitsPassed).toBe(8);
  });

  it('every known count 0..8 is found exactly, for 6 and 8 unit tracks', () => {
    for (const n of [6, 8]) {
      const list = Array.from({ length: n }, (_, i) => `U${i}`);
      for (let k = 0; k <= n; k++) {
        const r = run(k, list);
        expect(r.unitsPassed).toBe(k);
        expect(r.asked).toBeLessThanOrEqual(12);
      }
    }
  });

  it('stops after 12 questions with unitsPassed = lo', () => {
    const many = Array.from({ length: 200 }, (_, i) => `U${i}`);
    let s: PlacementState = startPlacement(many);
    let out: ReturnType<typeof placementNext> = s;
    for (let i = 0; i < 12; i++) {
      out = placementNext(s, true);
      if ('done' in out) break;
      s = out;
    }
    expect('done' in out).toBe(true);
    expect((out as { unitsPassed: number }).unitsPassed).toBe(s.probe + 1);
  });
});
