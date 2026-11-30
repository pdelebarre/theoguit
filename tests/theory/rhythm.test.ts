import { describe, expect, it } from 'vitest';
import { BEATS, barTotal } from '../../src/theory';

describe('rhythm', () => {
  it('has 4/4 beat values', () => {
    expect(BEATS).toEqual({ whole: 4, half: 2, quarter: 1, eighth: 0.5 });
  });
  it('totals a bar', () => {
    expect(barTotal(['half', 'quarter', 'eighth', 'eighth'])).toBe(4);
    expect(barTotal([])).toBe(0);
  });
});
