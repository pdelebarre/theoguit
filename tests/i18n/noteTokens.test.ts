import { describe, it, expect } from 'vitest';
import { noteTokens } from '../../src/i18n/noteTokens';
import { formatNote } from '../../src/theory';
import en from '../../src/locales/en.json';
import fr from '../../src/locales/fr.json';

describe('noteTokens', () => {
  it('formats in letter naming', () => {
    const t = noteTokens((n) => formatNote(n, { naming: 'letter', locale: 'en', form: 'short' }));
    expect(Object.keys(t).sort()).toEqual(['A', 'Ab', 'As', 'B', 'Bb', 'C', 'Cb', 'Cs', 'D', 'Db', 'Ds', 'E', 'Eb', 'Es', 'F', 'Fs', 'G', 'Gb', 'Gs'].sort());
    expect(t.C).toBe('C');
    expect(t.Cs).toBe('C♯');
    expect(t.Db).toBe('D♭');
  });
  it('formats in French solfege', () => {
    const t = noteTokens((n) => formatNote(n, { naming: 'solfege', locale: 'fr', form: 'short' }));
    expect(t.C).toBe('Do');
    expect(t.D).toBe('Ré');
    expect(t.B).toBe('Si');
    expect(t.Cs).toBe('Do♯');
  });
});

describe('theory L1 cards use tokens, not literal note names', () => {
  const ids = ['T1-1', 'T1-2', 'T1-3', 'T2-1', 'T2-2'];
  for (const [name, data] of [['en', en], ['fr', fr]] as const) {
    it(`${name}`, () => {
      for (const id of ids) {
        const text = (data.card as Record<string, string>)[id] as string;
        expect(text).toMatch(/\{\{[A-G][sb]?\}\}/);
        const stripped = text.replace(/\{\{[^}]*\}\}/g, '');
        expect(stripped).not.toMatch(/(?:^|\s)[A-G][♯♭#]? (?:to|and|vers|à|et)\s|(?:\s(?:to|and|vers|à|et|After|Après|de|from) )[A-G][♯♭#]?(?=[\s.,;:)]|$)|:\s[A-G]\s[A-G]/);
        expect(stripped).not.toMatch(/\b(do|ré|mi|fa|sol|la|si)\b(?= ré| mi| fa)/i);
      }
    });
  }
});
