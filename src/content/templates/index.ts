import type { Template } from '../types';
import { GUITAR_L1_TEMPLATES } from './guitar-l1';
import { GUITAR_L2_TEMPLATES } from './guitar-l2';
import { PLAY_TEMPLATES } from './play';
import { THEORY_L1_TEMPLATES } from './theory-l1';
import { THEORY_L2_TEMPLATES } from './theory-l2';

/** Registry of exercise templates; content tasks add to it via registerTemplates. */
export const TEMPLATES: Record<string, Template> = {};

export function registerTemplates(ts: Template[]): void {
  for (const t of ts) {
    if (t.id in TEMPLATES) throw new Error(`Duplicate template: ${t.id}`);
    TEMPLATES[t.id] = t;
  }
}

export function getTemplate(id: string): Template {
  const t = TEMPLATES[id];
  if (!t) throw new Error(`Unknown template: ${id}`);
  return t;
}

// Content tasks append their template sets here.
registerTemplates(THEORY_L1_TEMPLATES);
registerTemplates(GUITAR_L1_TEMPLATES);
registerTemplates(THEORY_L2_TEMPLATES);
registerTemplates(GUITAR_L2_TEMPLATES);
registerTemplates(PLAY_TEMPLATES);
