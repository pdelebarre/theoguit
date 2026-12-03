import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../../src/content/templates';

describe('template registry help', () => {
  it('every registered template has a hint and an explain', () => {
    const ids = Object.keys(TEMPLATES);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(typeof TEMPLATES[id]!.hint, `${id}.hint`).toBe('function');
      expect(typeof TEMPLATES[id]!.explain, `${id}.explain`).toBe('function');
    }
  });
});
