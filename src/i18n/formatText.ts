import type { TFunction } from 'i18next';
import { chordSymbol, formatNote, type Locale, type NoteNaming } from '../theory';
import type { Param, Text } from '../content/types';

export interface NoteContextValue {
  naming: NoteNaming;
  locale: Locale;
}

function renderParam(t: TFunction, p: Param, ctx: NoteContextValue): string | number {
  if (typeof p === 'string' || typeof p === 'number') return p;
  if ('note' in p) return formatNote(p.note, { ...ctx, form: 'short' });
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
