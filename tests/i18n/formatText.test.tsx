import { describe, it, expect, beforeAll } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import i18n from 'i18next';
import { detectLocale, initI18n, renderText, useText, useNoteFormatter, NoteContextProvider, SUPPORTED_LOCALES } from '../../src/i18n';

const G = { letter: 'G', acc: 0 } as const;

describe('detectLocale', () => {
  it('matches by language prefix', () => {
    expect(detectLocale(['fr-BE', 'en'])).toBe('fr');
    expect(detectLocale(['de'])).toBe('en');
    expect(detectLocale([])).toBe('en');
    expect(SUPPORTED_LOCALES).toEqual(['en', 'fr']);
  });
});

describe('renderText', () => {
  beforeAll(async () => {
    await initI18n('fr');
  });
  const fr = { naming: 'solfege', locale: 'fr' } as const;
  it('formats note params with the fr string', () => {
    const t = i18n.getFixedT('fr');
    expect(renderText(t, { key: 'ex.findNote', params: { note: { note: G }, string: 6 } }, fr)).toBe('Trouve Sol sur la corde 6');
  });
  it('uses letter naming in en', () => {
    const t = i18n.getFixedT('en');
    expect(renderText(t, { key: 'ex.findNote', params: { note: { note: G }, string: 6 } }, { naming: 'letter', locale: 'en' })).toBe('Find G on string 6');
  });
  it('joins a notes list with arrows in the chosen naming', () => {
    const t = i18n.getFixedT('fr');
    const path = [{ letter: 'C', acc: 0 }, { letter: 'C', acc: 1 }, { letter: 'D', acc: 0 }] as const;
    expect(renderText(t, { key: 'help.step-apply.whyWholeUp', params: { path: { notes: [...path] }, note: { note: path[0] }, answer: { note: path[2] } } }, fr)).toBe('Do → Do♯ → Ré : un ton au-dessus de Do, c\'est deux cases plus haut, donc Ré.');
    expect(renderText(i18n.getFixedT('en'), { key: 'help.step-apply.whyWholeUp', params: { path: { notes: [...path] }, note: { note: path[0] }, answer: { note: path[2] } } }, { naming: 'letter', locale: 'en' })).toBe('C → C♯ → D: a whole step up from C is two frets, so D.');
  });
  it('translates intervals and chords', () => {
    const t = i18n.getFixedT('fr');
    expect(renderText(t, { key: 'x.k', params: {} }, fr)).toBe('x.k');
    expect(renderText(t, { key: 'ex.findNote', params: { note: { interval: 'P5' }, string: 1 } }, fr)).toBe('Trouve quinte juste sur la corde 1');
    const C = { letter: 'C', acc: 0 } as const;
    expect(renderText(t, { key: 'ex.findNote', params: { note: { chord: { root: C, q: 'min' } }, string: 1 } }, fr)).toBe('Trouve Dom sur la corde 1');
    expect(renderText(t, { key: 'ex.findNote', params: { note: { chord: { root: C, q: 'maj' } }, string: 1 } }, fr)).toBe('Trouve Do sur la corde 1');
  });
});

describe('hooks and language side effects', () => {
  it('useText reads NoteContext', async () => {
    await initI18n('en');
    const wrapper = ({ children }: { children: ReactNode }) => (
      <NoteContextProvider value={{ naming: 'solfege', locale: 'en' }}>{children}</NoteContextProvider>
    );
    const { result } = renderHook(() => useText(), { wrapper });
    expect(result.current({ key: 'ex.findNote', params: { note: { note: G }, string: 2 } })).toBe('Find Sol on string 2');
    const f = renderHook(() => useNoteFormatter(), { wrapper });
    expect(f.result.current({ letter: 'F', acc: 1 })).toBe('Fa♯');
  });
  it('defaults to letter/en and sets document lang on change', async () => {
    const { result } = renderHook(() => useNoteFormatter());
    expect(result.current({ letter: 'F', acc: 1 })).toBe('F♯');
    await i18n.changeLanguage('fr');
    expect(document.documentElement.lang).toBe('fr');
    await i18n.changeLanguage('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
