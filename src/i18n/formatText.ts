import type { TFunction } from 'i18next';
import { chordSymbol, formatNote, pitchClass, type Letter, type Locale, type NoteNaming } from '../theory';
import type { Param, RuleName, Text } from '../content/types';

export interface NoteContextValue {
  naming: NoteNaming;
  locale: Locale;
}

/** Interpolation values for a rule string: note names follow the user's naming. */
function ruleParams(rule: RuleName, ctx: NoteContextValue): Record<string, string> {
  const name = (l: string): string => formatNote({ letter: l as Letter, acc: 0 }, { ...ctx, form: 'short' });
  const names = (s: string): string => s.split(' ').map(name).join(', ');
  switch (rule) {
    case 'sharpsOrder': return { order: names('F C G D A E B') };
    case 'flatsOrder': return { order: names('B E A D G C F') };
    case 'noteNames': return { names: names('C D E F G A B') };
    case 'tuning': return { order: names('E A D G B E') };
    case 'flatsKey': return { f: name('F') };
    case 'naturalGaps': return { a: name('E'), b: name('F'), c: name('B'), d: name('C') };
    default: return {};
  }
}

function renderParam(t: TFunction, p: Param, ctx: NoteContextValue): string | number {
  if (typeof p === 'string' || typeof p === 'number') return p;
  if ('note' in p) {
    const name = formatNote(p.note, { ...ctx, form: 'short' });
    if (!p.alt || p.note.acc === 0) return name;
    const plain = (['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const).find((l) => pitchClass({ letter: l, acc: 0 }) === pitchClass(p.note));
    return plain ? `${name} (= ${formatNote({ letter: plain, acc: 0 }, { ...ctx, form: 'short' })})` : name;
  }
  if ('rule' in p) return t(`help.rule.${p.rule}`, ruleParams(p.rule, ctx));
  if ('list' in p) return p.list.map((n) => formatNote(n, { ...ctx, form: 'short' })).join(', ');
  if ('notes' in p) return p.notes.map((n) => formatNote(n, { ...ctx, form: 'short' })).join(' → ');
  if ('interval' in p) return t(`interval.${p.interval}`);
  const { root } = chordSymbol(p.chord.root, p.chord.q);
  return `${formatNote(root, { ...ctx, form: 'short' })}${t(`chord.suffix.${p.chord.q}`)}`;
}

/** Formats note/interval/chord params for the given naming, then interpolates the i18n key. */
export function renderText(t: TFunction, text: Text, ctx: NoteContextValue): string {
  const params: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(text.params ?? {})) params[k] = renderParam(t, v, ctx);
  return t(text.key, params);
}
