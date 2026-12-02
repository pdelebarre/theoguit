import { positionsOf } from '../theory';
import type { FretPos } from '../theory';
import type { Answer, Exercise } from '../content/types';

declare global {
  interface Window {
    __theoguitAnswer?: () => Answer | null;
    __theoguitSubmit?: (a: Answer) => void;
  }
}

/** True only in builds made with VITE_E2E=1 (the Playwright build). */
export const E2E = import.meta.env.VITE_E2E === '1';

/**
 * The correct answer for an exercise (test hook only). A play exercise is answered by the mic
 * (`{type:'play', result:'correct'}`) only while its listening UI is showing, else via its tap fallback.
 */
export function correctAnswerFor(ex: Exercise, opts: { listening?: boolean } = {}): Answer {
  switch (ex.type) {
    case 'play':
      return opts.listening ? { type: 'play', result: 'correct' } : correctAnswerFor(ex.fallback);
    case 'choice':
      return { type: 'choice', index: ex.correct };
    case 'fret-tap':
      return { type: 'fret-tap', pos: ex.accept[0] as FretPos };
    case 'order':
      return { type: 'order', order: [...ex.correctOrder] };
    case 'fret-build': {
      if (ex.target.exactPositions) return { type: 'fret-build', positions: [...ex.target.exactPositions] };
      const [minFret, maxFret] = ex.fretRange;
      const positions = ex.target.pitchClasses.map((pc) => positionsOf(pc, { strings: ex.strings, minFret, maxFret })[0] as FretPos);
      return { type: 'fret-build', positions };
    }
  }
}
