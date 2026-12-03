import type { Lesson, Unit } from './types';

export const UNITS: Unit[] = [
  {
    id: 'T1', track: 'theory', level: 1, titleKey: 'unit.T1',
    lessons: [
      { id: 'T1-1', unitId: 'T1', cardKey: 'card.T1-1', templates: [{ templateId: 'alphabet-next', count: 10 }] },
      { id: 'T1-2', unitId: 'T1', cardKey: 'card.T1-2', templates: [{ templateId: 'sharp-flat', count: 8 }, { templateId: 'alphabet-next', count: 2 }] },
      { id: 'T1-3', unitId: 'T1', cardKey: 'card.T1-3', templates: [{ templateId: 'enharmonic', count: 8 }, { templateId: 'sharp-flat', count: 3 }] },
    ],
  },
  {
    id: 'T2', track: 'theory', level: 1, titleKey: 'unit.T2',
    lessons: [
      { id: 'T2-1', unitId: 'T2', cardKey: 'card.T2-1', templates: [{ templateId: 'step-identify', count: 10 }] },
      { id: 'T2-2', unitId: 'T2', cardKey: 'card.T2-2', templates: [{ templateId: 'step-apply', count: 10 }] },
      { id: 'T2-3', unitId: 'T2', cardKey: 'card.T2-3', templates: [{ templateId: 'step-apply', count: 6 }, { templateId: 'step-identify', count: 5 }] },
    ],
  },
  {
    id: 'T3', track: 'theory', level: 1, titleKey: 'unit.T3',
    lessons: [
      { id: 'T3-1', unitId: 'T3', cardKey: 'card.T3-1', templates: [{ templateId: 'rhythm-beats', count: 10 }] },
      { id: 'T3-2', unitId: 'T3', cardKey: 'card.T3-2', templates: [{ templateId: 'rhythm-bar', count: 10 }] },
      { id: 'T3-3', unitId: 'T3', cardKey: 'card.T3-3', templates: [{ templateId: 'rhythm-bar', count: 7 }, { templateId: 'rhythm-beats', count: 4 }] },
    ],
  },
  {
    id: 'T4', track: 'theory', level: 2, titleKey: 'unit.T4',
    lessons: [
      { id: 'T4-1', unitId: 'T4', cardKey: 'card.T4-1', templates: [{ templateId: 'interval-semitones', count: 10 }] },
      { id: 'T4-2', unitId: 'T4', cardKey: 'card.T4-2', templates: [{ templateId: 'interval-name', count: 6 }, { templateId: 'interval-above', count: 6 }] },
      { id: 'T4-3', unitId: 'T4', cardKey: 'card.T4-3', templates: [{ templateId: 'interval-ear', count: 10 }] },
    ],
  },
  {
    id: 'T5', track: 'theory', level: 2, titleKey: 'unit.T5',
    lessons: [
      { id: 'T5-1', unitId: 'T5', cardKey: 'card.T5-1', templates: [{ templateId: 'scale-step-pattern', count: 10 }] },
      { id: 'T5-2', unitId: 'T5', cardKey: 'card.T5-2', templates: [{ templateId: 'scale-degree', count: 10 }] },
      { id: 'T5-3', unitId: 'T5', cardKey: 'card.T5-3', templates: [{ templateId: 'scale-order', count: 4 }, { templateId: 'scale-degree', count: 6 }] },
    ],
  },
  {
    id: 'T6', track: 'theory', level: 2, titleKey: 'unit.T6',
    lessons: [
      { id: 'T6-1', unitId: 'T6', cardKey: 'card.T6-1', templates: [{ templateId: 'key-sig-count', count: 10 }] },
      { id: 'T6-2', unitId: 'T6', cardKey: 'card.T6-2', templates: [{ templateId: 'key-from-sig', count: 10 }] },
      { id: 'T6-3', unitId: 'T6', cardKey: 'card.T6-3', templates: [{ templateId: 'key-sig-count', count: 5 }, { templateId: 'key-from-sig', count: 6 }] },
    ],
  },
  {
    id: 'G1', track: 'guitar', level: 1, titleKey: 'unit.G1',
    lessons: [
      { id: 'G1-1', unitId: 'G1', cardKey: 'card.G1-1', templates: [{ templateId: 'string-name', count: 10 }] },
      { id: 'G1-2', unitId: 'G1', cardKey: 'card.G1-2', templates: [{ templateId: 'fret-count', count: 10 }] },
      { id: 'G1-3', unitId: 'G1', cardKey: 'card.G1-3', templates: [{ templateId: 'string-name', count: 5 }, { templateId: 'fret-count', count: 5 }] },
    ],
  },
  {
    id: 'G2', track: 'guitar', level: 1, titleKey: 'unit.G2', softPrereq: ['T1'],
    lessons: [
      { id: 'G2-1', unitId: 'G2', cardKey: 'card.G2-1', templates: [{ templateId: 'note-on-string', count: 10 }], micTemplates: [{ templateId: 'play-note-low', share: 0.3 }] },
      { id: 'G2-2', unitId: 'G2', cardKey: 'card.G2-2', templates: [{ templateId: 'name-marked-note', count: 10 }] },
      { id: 'G2-3', unitId: 'G2', cardKey: 'card.G2-3', templates: [{ templateId: 'note-on-string', count: 6 }, { templateId: 'name-marked-note', count: 6 }] },
    ],
  },
  {
    id: 'G3', track: 'guitar', level: 1, titleKey: 'unit.G3',
    lessons: [
      { id: 'G3-1', unitId: 'G3', cardKey: 'card.G3-1', templates: [{ templateId: 'open-chord-name', count: 10 }], micTemplates: [{ templateId: 'play-chord', share: 0.3 }] },
      { id: 'G3-2', unitId: 'G3', cardKey: 'card.G3-2', templates: [{ templateId: 'open-chord-ear', count: 10 }] },
      { id: 'G3-3', unitId: 'G3', cardKey: 'card.G3-3', templates: [{ templateId: 'open-chord-name', count: 5 }, { templateId: 'open-chord-ear', count: 6 }] },
    ],
  },
  {
    id: 'G4', track: 'guitar', level: 1, titleKey: 'unit.G4',
    lessons: [
      { id: 'G4-1', unitId: 'G4', cardKey: 'card.G4-1', templates: [{ templateId: 'tab-read', count: 10 }] },
      { id: 'G4-2', unitId: 'G4', cardKey: 'card.G4-2', templates: [{ templateId: 'diagram-read', count: 10 }] },
      { id: 'G4-3', unitId: 'G4', cardKey: 'card.G4-3', templates: [{ templateId: 'tab-read', count: 5 }, { templateId: 'diagram-read', count: 6 }] },
    ],
  },
  {
    id: 'G5', track: 'guitar', level: 2, titleKey: 'unit.G5', softPrereq: ['T1'],
    lessons: [
      { id: 'G5-1', unitId: 'G5', cardKey: 'card.G5-1', templates: [{ templateId: 'note-on-string-upper', count: 10 }], micTemplates: [{ templateId: 'play-note-upper', share: 0.3 }] },
      { id: 'G5-2', unitId: 'G5', cardKey: 'card.G5-2', templates: [{ templateId: 'note-anywhere', count: 6 }, { templateId: 'note-on-string-upper', count: 4 }] },
      { id: 'G5-3', unitId: 'G5', cardKey: 'card.G5-3', templates: [{ templateId: 'note-on-string-upper', count: 6 }, { templateId: 'note-anywhere', count: 5 }] },
    ],
  },
  {
    id: 'G6', track: 'guitar', level: 2, titleKey: 'unit.G6', softPrereq: ['T4'],
    lessons: [
      { id: 'G6-1', unitId: 'G6', cardKey: 'card.G6-1', templates: [{ templateId: 'interval-shape', count: 10 }] },
      { id: 'G6-2', unitId: 'G6', cardKey: 'card.G6-2', templates: [{ templateId: 'interval-shape-thirds', count: 10 }] },
      { id: 'G6-3', unitId: 'G6', cardKey: 'card.G6-3', templates: [{ templateId: 'interval-shape', count: 5 }, { templateId: 'interval-shape-thirds', count: 6 }] },
    ],
  },
  {
    id: 'G7', track: 'guitar', level: 2, titleKey: 'unit.G7', softPrereq: ['T5'],
    lessons: [
      { id: 'G7-1', unitId: 'G7', cardKey: 'card.G7-1', templates: [{ templateId: 'scale-position', count: 6 }, { templateId: 'scale-position-missing', count: 4 }] },
      { id: 'G7-2', unitId: 'G7', cardKey: 'card.G7-2', templates: [{ templateId: 'scale-position-missing', count: 10 }] },
      { id: 'G7-3', unitId: 'G7', cardKey: 'card.G7-3', templates: [{ templateId: 'scale-position', count: 5 }, { templateId: 'scale-position-missing', count: 6 }] },
    ],
  },
  {
    id: 'G8', track: 'guitar', level: 2, titleKey: 'unit.G8', softPrereq: ['T4'],
    lessons: [
      { id: 'G8-1', unitId: 'G8', cardKey: 'card.G8-1', templates: [{ templateId: 'power-build', count: 10 }], micTemplates: [{ templateId: 'play-power', share: 0.3 }] },
      { id: 'G8-2', unitId: 'G8', cardKey: 'card.G8-2', templates: [{ templateId: 'power-name', count: 10 }] },
      { id: 'G8-3', unitId: 'G8', cardKey: 'card.G8-3', templates: [{ templateId: 'root-find', count: 6 }, { templateId: 'power-name', count: 5 }] },
    ],
  },
];

/** Templates used to probe each unit in placement: its lesson 3 (mixed review). */
export const PLACEMENT_TEMPLATES: Record<string, string[]> = {
  T1: ['enharmonic', 'sharp-flat'],
  T2: ['step-apply', 'step-identify'],
  T3: ['rhythm-bar', 'rhythm-beats'],
  T4: ['interval-ear'],
  T5: ['scale-order', 'scale-degree'],
  T6: ['key-sig-count', 'key-from-sig'],
  G1: ['string-name', 'fret-count'],
  G2: ['note-on-string', 'name-marked-note'],
  G3: ['open-chord-name', 'open-chord-ear'],
  G4: ['tab-read', 'diagram-read'],
  G5: ['note-on-string-upper', 'note-anywhere'],
  G6: ['interval-shape', 'interval-shape-thirds'],
  G7: ['scale-position', 'scale-position-missing'],
  G8: ['root-find', 'power-name'],
};

export function findUnit(id: string): Unit | undefined {
  return UNITS.find((u) => u.id === id);
}

export function findLesson(id: string): Lesson | undefined {
  for (const u of UNITS) {
    const l = u.lessons.find((x) => x.id === id);
    if (l) return l;
  }
  return undefined;
}
