import type { Accidental, Note } from './note';

export type NoteNaming = 'letter' | 'german' | 'dutch' | 'solfege';
export type Locale = 'en' | 'fr' | 'nl' | 'de' | 'es' | 'it' | 'pt';

export function defaultNaming(locale: Locale): NoteNaming {
  switch (locale) {
    case 'en':
      return 'letter';
    case 'nl':
      return 'dutch';
    case 'de':
      return 'german';
    default:
      return 'solfege';
  }
}

export interface FormatOptions {
  naming: NoteNaming;
  locale: Locale;
  form?: 'short' | 'long';
  octave?: boolean;
}

const SYMBOL: Record<Accidental, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' };

const LETTER_LONG: Record<Accidental, string> = {
  [-2]: ' double flat',
  [-1]: ' flat',
  0: '',
  1: ' sharp',
  2: ' double sharp',
};

/** Suffix style shared by German and Dutch. */
const SUFFIX: Record<Accidental, string> = { [-2]: 'eses', [-1]: 'es', 0: '', 1: 'is', 2: 'isis' };

/** Full-name overrides where simple suffixing is wrong. Keyed by `${letter}${acc}`. */
const GERMAN_EXCEPTIONS: Record<string, string> = {
  E_1: 'Es',
  A_1: 'As',
  B_1: 'B',
  B0: 'H',
  B1: 'His',
  B2: 'Hisis',
  B_2: 'Heses',
  E_2: 'Eses',
  A_2: 'Asas',
};

const DUTCH_EXCEPTIONS: Record<string, string> = {
  E_1: 'Es',
  A_1: 'As',
  B_1: 'Bes',
  B0: 'B',
  B_2: 'Beses',
  E_2: 'Eses',
  A_2: 'Asas',
};

const key = (n: Note): string => `${n.letter}${n.acc < 0 ? `_${-n.acc}` : n.acc}`;

const SYLLABLES: Record<'fr' | 'es' | 'pt', Record<Note['letter'], string>> = {
  fr: { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' },
  es: { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' },
  pt: { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' },
};

/** Long accidental words per locale: [sharp, flat, double prefix]. */
const SOLFEGE_LONG: Partial<Record<Locale, [string, string, string]>> = {
  fr: ['dièse', 'bémol', 'double'],
  es: ['sostenido', 'bemol', 'doble'],
  it: ['diesis', 'bemolle', 'doppio'],
  pt: ['sustenido', 'bemol', 'dobrado'],
};

function syllable(letter: Note['letter'], locale: Locale): string {
  // it shares es spelling; locales without their own solfège (en, nl, de) use the unaccented set.
  const set = locale === 'fr' ? 'fr' : locale === 'pt' ? 'pt' : 'es';
  return SYLLABLES[set][letter];
}

function germanic(n: Note, exceptions: Record<string, string>): string {
  return exceptions[key(n)] ?? `${n.letter}${SUFFIX[n.acc]}`;
}

export function formatNote(n: Note, opts: FormatOptions): string {
  const { naming, locale, form = 'short', octave = false } = opts;
  const oct = octave && n.octave !== undefined ? String(n.octave) : '';
  let base: string;
  let long = false;

  switch (naming) {
    case 'german':
      base = germanic(n, GERMAN_EXCEPTIONS);
      break;
    case 'dutch':
      base = germanic(n, DUTCH_EXCEPTIONS);
      break;
    case 'solfege': {
      const name = syllable(n.letter, locale);
      const words = SOLFEGE_LONG[locale];
      if (form === 'long' && words && n.acc !== 0) {
        const [sharp, flat, dbl] = words;
        const word = n.acc > 0 ? sharp : flat;
        base = `${name} ${Math.abs(n.acc) === 2 ? `${dbl} ` : ''}${word}`;
        long = true;
      } else {
        base = `${name}${SYMBOL[n.acc]}`;
      }
      break;
    }
    default:
      if (form === 'long' && locale === 'en') {
        base = `${n.letter}${LETTER_LONG[n.acc]}`;
        long = n.acc !== 0;
      } else {
        base = `${n.letter}${SYMBOL[n.acc]}`;
      }
  }
  return long && oct ? `${base} ${oct}` : `${base}${oct}`;
}
