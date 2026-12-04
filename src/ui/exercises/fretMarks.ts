import { noteAt, type FretPos, type StringNum } from '../../theory';
import type { Exercise, Media } from '../../content/types';
import { useNoteFormatter } from '../../i18n';
import type { FretMark } from '../fretboard/Fretboard';

type FretboardMedia = Extract<Media, { kind: 'fretboard' }>;

/** Prompt fretboard marks as drawable marks; a mark's own `note` wins over the sharp spelling of its position. */
export function useMediaMarks(media: FretboardMedia | undefined): FretMark[] {
  const fmt = useNoteFormatter();
  if (!media) return [];
  return media.marks.map((m) => {
    const style = m.label ?? 'note';
    return { pos: m.pos, style, label: style === 'dot' ? '' : fmt(m.note ?? noteAt(m.pos)) };
  });
}

/** Fret answers draw their prompt's fretboard marks on the answer board itself (one board, not two). */
export function inlinePromptBoard(ex: Exercise): FretboardMedia | undefined {
  if (ex.type !== 'fret-tap' && ex.type !== 'fret-build') return undefined;
  return ex.prompt.media?.kind === 'fretboard' ? ex.prompt.media : undefined;
}

/** Answer board range and fixed (non-selectable) marks for a fret exercise. */
export function useAnswerBoard(ex: Extract<Exercise, { type: 'fret-tap' | 'fret-build' }>) {
  const media = inlinePromptBoard(ex);
  const fixed = useMediaMarks(media).filter((m) => !ex.strings || ex.strings.includes(m.pos.string));
  const fretRange: [number, number] = media
    ? [Math.min(ex.fretRange[0], media.fretRange[0]), Math.max(ex.fretRange[1], media.fretRange[1])]
    : ex.fretRange;
  return { fixed, fretRange };
}

/** Positions that are drawn on a board with this fret range and strings. */
export const onBoard = (ps: FretPos[], [min, max]: [number, number], strings?: StringNum[]): FretPos[] =>
  ps.filter((p) => p.fret >= min && p.fret <= max && (!strings || strings.includes(p.string)));
