import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../../src/content/templates';
import { createRng } from '../../src/content/rng';

describe('template registry help', () => {
  it('every registered template has a hint and an explain', () => {
    const ids = Object.keys(TEMPLATES);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(typeof TEMPLATES[id]!.hint, `${id}.hint`).toBe('function');
      expect(typeof TEMPLATES[id]!.explain, `${id}.explain`).toBe('function');
    }
  });

  it('every registered template has a Show me demo', () => {
    for (const id of Object.keys(TEMPLATES)) expect(typeof TEMPLATES[id]!.demo, `${id}.demo`).toBe('function');
  });

  it('every template answered on a fretboard (directly or via its play fallback) has hint marks', () => {
    for (const [id, t] of Object.entries(TEMPLATES)) {
      for (let s = 0; s < 30; s++) {
        const ex = t.generate(createRng(s));
        const scr = ex.type === 'play' ? ex.fallback : ex;
        if (scr.type !== 'fret-tap' && scr.type !== 'fret-build') continue;
        expect(typeof TEMPLATES[scr.templateId]!.hintMarks, `${id} -> ${scr.templateId}.hintMarks`).toBe('function');
      }
    }
  });
});
