import type { Template } from '../types';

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
