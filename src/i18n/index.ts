import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json';
import fr from '../locales/fr.json';

export const SUPPORTED_LOCALES = ['en', 'fr'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/** First navigator language whose prefix is supported, else `en`. */
export function detectLocale(navigatorLanguages: readonly string[]): SupportedLocale {
  for (const lang of navigatorLanguages) {
    const prefix = lang.toLowerCase().split('-')[0];
    const hit = SUPPORTED_LOCALES.find((l) => l === prefix);
    if (hit) return hit;
  }
  return 'en';
}

i18n.on('languageChanged', (lng) => {
  if (typeof document !== 'undefined') document.documentElement.lang = lng;
});

export async function initI18n(locale: SupportedLocale): Promise<void> {
  if (i18n.isInitialized) {
    await i18n.changeLanguage(locale);
    return;
  }
  await i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, fr: { translation: fr } },
    lng: locale,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  });
}

export { renderText, type NoteContextValue } from './formatText';
export { NoteContext, NoteContextProvider, useText, useNoteFormatter } from './useNoteFormatter';
