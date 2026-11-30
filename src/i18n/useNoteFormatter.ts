import { createContext, createElement, useCallback, useContext, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatNote } from '../theory';
import type { Note } from '../theory';
import type { Text } from '../content/types';
import { renderText, type NoteContextValue } from './formatText';

export const NoteContext = createContext<NoteContextValue>({ naming: 'letter', locale: 'en' });

/** The app store feeds this provider with the user's naming + locale. */
export function NoteContextProvider({ value, children }: { value: NoteContextValue; children: ReactNode }) {
  return createElement(NoteContext.Provider, { value }, children);
}

export function useText(): (text: Text) => string {
  const { t } = useTranslation();
  const { naming, locale } = useContext(NoteContext);
  return useCallback((text: Text) => renderText(t, text, { naming, locale }), [t, naming, locale]);
}

export function useNoteFormatter(): (n: Note, opts?: { form?: 'short' | 'long'; octave?: boolean }) => string {
  const { naming, locale } = useContext(NoteContext);
  return useCallback((n, opts) => formatNote(n, { naming, locale, ...opts }), [naming, locale]);
}
