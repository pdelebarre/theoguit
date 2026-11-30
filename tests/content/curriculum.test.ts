import { describe, it, expect } from 'vitest';
import en from '../../src/locales/en.json';
import fr from '../../src/locales/fr.json';
import { UNITS, PLACEMENT_TEMPLATES, findLesson } from '../../src/content/curriculum';
import { validateContent } from '../../src/content/validate';
import { TEMPLATES } from '../../src/content/templates';
import type { Unit } from '../../src/content/types';

describe('curriculum', () => {
  it('validates with no errors', () => {
    expect(validateContent(UNITS, TEMPLATES, { en, fr })).toEqual([]);
  });
  it('has 6 theory and 8 guitar units and 42 lessons', () => {
    expect(UNITS.filter((u) => u.track === 'theory')).toHaveLength(6);
    expect(UNITS.filter((u) => u.track === 'guitar')).toHaveLength(8);
    expect(UNITS.flatMap((u) => u.lessons)).toHaveLength(42);
  });
  it('wires soft prereqs, card keys and placement templates', () => {
    const by = Object.fromEntries(UNITS.map((u) => [u.id, u]));
    expect(by.G2?.softPrereq).toEqual(['T1']);
    expect(by.G8?.softPrereq).toEqual(['T4']);
    expect(findLesson('G7-3')?.cardKey).toBe('card.G7-3');
    expect(PLACEMENT_TEMPLATES.G7).toEqual(['scale-position', 'scale-position-missing']);
    expect(Object.keys(PLACEMENT_TEMPLATES)).toHaveLength(14);
  });
  it('validateContent reports problems', () => {
    const bad: Unit[] = [
      { id: 'X', track: 'theory', level: 1, titleKey: 'unit.X', softPrereq: ['Nope'], lessons: [
        { id: 'X-1', unitId: 'X', templates: [{ templateId: 'nope', count: 3 }] },
        { id: 'X-1', unitId: 'X', cardKey: 'card.X-1', templates: [{ templateId: 'alphabet-next', count: 10 }] },
      ] },
    ];
    const errs = validateContent(bad, TEMPLATES, { en, fr }).join('\n');
    expect(errs).toMatch(/unknown template nope/);
    expect(errs).toMatch(/duplicate lesson id X-1/);
    expect(errs).toMatch(/unknown unit Nope/);
    expect(errs).toMatch(/card\.X-1/);
    expect(errs).toMatch(/10-12|total/);
  });
});
