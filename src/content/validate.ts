import { createRng } from './rng';
import type { Exercise, Option, Template, Text, Unit } from './types';

type Locales = Record<string, Record<string, unknown>>;

const SEEDS = 50;
const PLURAL = ['zero', 'one', 'two', 'few', 'many', 'other'];

const has = (set: Set<string>, key: string): boolean =>
  set.has(key) || PLURAL.some((p) => set.has(`${key}_${p}`));

function flatten(o: Record<string, unknown>, prefix = '', out: Set<string> = new Set()): Set<string> {
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object') flatten(v as Record<string, unknown>, key, out);
    else out.add(key);
  }
  return out;
}

function optionTexts(opts: Option[]): Text[] {
  return opts.flatMap((o) => ('text' in o ? [o.text] : []));
}

function textsOf(ex: Exercise): Text[] {
  const ts: Text[] = [ex.prompt.text];
  if (ex.type === 'play') ts.push(...textsOf(ex.fallback));
  if (ex.type === 'choice') ts.push(...optionTexts(ex.options));
  if (ex.type === 'order') ts.push(...optionTexts(ex.items));
  return ts;
}

/** Returns a list of human-readable content errors; empty means valid. */
export function validateContent(units: Unit[], templates: Record<string, Template>, locales: Locales): string[] {
  const errors: string[] = [];
  const keys = Object.fromEntries(Object.entries(locales).map(([l, o]) => [l, flatten(o)]));
  const unitIds = new Set(units.map((u) => u.id));
  const seenLessons = new Set<string>();
  const checkedTemplates = new Set<string>();

  const checkKey = (key: string, where: string): void => {
    for (const [loc, set] of Object.entries(keys)) {
      if (!has(set, key)) errors.push(`${where}: missing key ${key} in ${loc}`);
    }
  };

  for (const u of units) {
    for (const p of u.softPrereq ?? []) {
      if (!unitIds.has(p)) errors.push(`unit ${u.id}: softPrereq references unknown unit ${p}`);
    }
    for (const l of u.lessons) {
      if (seenLessons.has(l.id)) errors.push(`duplicate lesson id ${l.id}`);
      seenLessons.add(l.id);
      checkKey(`card.${l.id}`, `lesson ${l.id}`);
      const total = l.templates.reduce((n, t) => n + t.count, 0);
      if (total < 10 || total > 12) errors.push(`lesson ${l.id}: total ${total} exercises, expected 10-12`);
      for (const { templateId, share } of l.micTemplates ?? []) {
        if (!(share > 0 && share <= 1)) errors.push(`lesson ${l.id}: mic template ${templateId} share ${share} not in (0,1]`);
      }
      for (const { templateId } of [...l.templates, ...(l.micTemplates ?? [])]) {
        if (!templates[templateId]) {
          errors.push(`lesson ${l.id}: unknown template ${templateId}`);
          continue;
        }
        if (checkedTemplates.has(templateId)) continue;
        checkedTemplates.add(templateId);
        const missing = new Set<string>();
        for (let seed = 1; seed <= SEEDS; seed++) {
          try {
            for (const t of textsOf(templates[templateId].generate(createRng(seed)))) {
              for (const set of Object.values(keys)) if (!has(set, t.key)) missing.add(t.key);
            }
          } catch (e) {
            errors.push(`template ${templateId}: generate failed for seed ${seed}: ${(e as Error).message}`);
            break;
          }
        }
        for (const k of missing) errors.push(`template ${templateId}: key ${k} missing from a locale`);
      }
    }
  }
  return errors;
}
