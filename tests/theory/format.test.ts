import { describe, expect, it } from 'vitest';
import { defaultNaming, formatNote, parseNote } from '../../src/theory';
import type { Locale, NoteNaming } from '../../src/theory';

type Row = [string, string, NoteNaming, Locale, 'short' | 'long' | undefined, string];

const rows: Row[] = [
  ['Bb', 'german B-flat', 'german', 'de', undefined, 'B'],
  ['B', 'german B', 'german', 'de', undefined, 'H'],
  ['B', 'dutch B', 'dutch', 'nl', undefined, 'B'],
  ['Bb', 'dutch Bb', 'dutch', 'nl', undefined, 'Bes'],
  ['F#', 'german F#', 'german', 'de', undefined, 'Fis'],
  ['Eb', 'german Eb', 'german', 'de', undefined, 'Es'],
  ['Ab', 'german Ab', 'german', 'de', undefined, 'As'],
  ['Cb', 'german Cb', 'german', 'de', undefined, 'Ces'],
  ['Db', 'german Db', 'german', 'de', undefined, 'Des'],
  ['Gb', 'german Gb', 'german', 'de', undefined, 'Ges'],
  ['F##', 'german F##', 'german', 'de', undefined, 'Fisis'],
  ['A##', 'german A##', 'german', 'de', undefined, 'Aisis'],
  ['B#', 'german B#', 'german', 'de', undefined, 'His'],
  ['B##', 'german B##', 'german', 'de', undefined, 'Hisis'],
  ['Bbb', 'german Bbb', 'german', 'de', undefined, 'Heses'],
  ['Ebb', 'german Ebb', 'german', 'de', undefined, 'Eses'],
  ['Abb', 'german Abb', 'german', 'de', undefined, 'Asas'],
  ['Ab', 'dutch Ab', 'dutch', 'nl', undefined, 'As'],
  ['Eb', 'dutch Eb', 'dutch', 'nl', undefined, 'Es'],
  ['Bbb', 'dutch Bbb', 'dutch', 'nl', undefined, 'Beses'],
  ['C#', 'dutch C#', 'dutch', 'nl', 'long', 'Cis'],
  ['D', 'solfege fr', 'solfege', 'fr', undefined, 'Ré'],
  ['D', 'solfege es', 'solfege', 'es', undefined, 'Re'],
  ['D', 'solfege pt', 'solfege', 'pt', undefined, 'Ré'],
  ['C', 'solfege pt', 'solfege', 'pt', undefined, 'Dó'],
  ['A', 'solfege pt', 'solfege', 'pt', undefined, 'Lá'],
  ['F', 'solfege pt', 'solfege', 'pt', undefined, 'Fá'],
  ['B', 'solfege it', 'solfege', 'it', undefined, 'Si'],
  ['C#', 'solfege fr long', 'solfege', 'fr', 'long', 'Do dièse'],
  ['Bb', 'solfege fr long', 'solfege', 'fr', 'long', 'Si bémol'],
  ['C##', 'solfege fr long', 'solfege', 'fr', 'long', 'Do double dièse'],
  ['Ebb', 'solfege fr long', 'solfege', 'fr', 'long', 'Mi double bémol'],
  ['C#', 'solfege es long', 'solfege', 'es', 'long', 'Do sostenido'],
  ['C##', 'solfege es long', 'solfege', 'es', 'long', 'Do doble sostenido'],
  ['Db', 'solfege it long', 'solfege', 'it', 'long', 'Re bemolle'],
  ['C##', 'solfege it long', 'solfege', 'it', 'long', 'Do doppio diesis'],
  ['C##', 'solfege pt long', 'solfege', 'pt', 'long', 'Dó dobrado sustenido'],
  ['Dbb', 'solfege pt long', 'solfege', 'pt', 'long', 'Ré dobrado bemol'],
  ['C#', 'solfege short', 'solfege', 'fr', 'short', 'Do♯'],
  ['Bbb', 'solfege short', 'solfege', 'fr', undefined, 'Si𝄫'],
  ['C#', 'letter short', 'letter', 'en', undefined, 'C♯'],
  ['Eb', 'letter short', 'letter', 'en', undefined, 'E♭'],
  ['F##', 'letter short', 'letter', 'en', undefined, 'F𝄪'],
  ['Bbb', 'letter short', 'letter', 'en', undefined, 'B𝄫'],
  ['Eb', 'letter long', 'letter', 'en', 'long', 'E flat'],
  ['C#', 'letter long', 'letter', 'en', 'long', 'C sharp'],
  ['F##', 'letter long', 'letter', 'en', 'long', 'F double sharp'],
  ['Bbb', 'letter long', 'letter', 'en', 'long', 'B double flat'],
  ['Eb', 'letter long non-en falls back', 'letter', 'fr', 'long', 'E♭'],
  ['G', 'german natural', 'german', 'de', 'long', 'G'],
];

describe('formatNote', () => {
  it.each(rows)('%s (%s, %s/%s, %s) -> %s', (note, _label, naming, locale, form, expected) => {
    expect(formatNote(parseNote(note), { naming, locale, form })).toBe(expected);
  });

  it('appends the octave when asked', () => {
    expect(formatNote(parseNote('E2'), { naming: 'letter', locale: 'en', octave: true })).toBe('E2');
    expect(formatNote(parseNote('E2'), { naming: 'solfege', locale: 'fr', octave: true })).toBe('Mi2');
    expect(formatNote(parseNote('F#3'), { naming: 'letter', locale: 'en', octave: true })).toBe('F♯3');
    expect(formatNote(parseNote('B3'), { naming: 'german', locale: 'de', octave: true })).toBe('H3');
  });

  it('omits the octave by default or when the note has none', () => {
    expect(formatNote(parseNote('E2'), { naming: 'letter', locale: 'en' })).toBe('E');
    expect(formatNote(parseNote('E'), { naming: 'letter', locale: 'en', octave: true })).toBe('E');
  });
});

describe('defaultNaming', () => {
  it('maps locales to conventions', () => {
    expect(defaultNaming('en')).toBe('letter');
    expect(defaultNaming('nl')).toBe('dutch');
    expect(defaultNaming('de')).toBe('german');
    for (const l of ['fr', 'es', 'it', 'pt'] as const) expect(defaultNaming(l)).toBe('solfege');
  });
});
