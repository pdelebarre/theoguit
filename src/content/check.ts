import { noteAt, pitchClass, samePos } from '../theory';
import type { FretPos, PitchClass } from '../theory';
import type { Answer, Exercise } from './types';

export interface CheckResult { correct: boolean; detail?: { missing?: PitchClass[]; extra?: FretPos[] } }

const posKey = (p: FretPos) => `${p.string}:${p.fret}`;

function samePosSet(a: FretPos[], b: FretPos[]): boolean {
  const ka = new Set(a.map(posKey)), kb = new Set(b.map(posKey));
  return ka.size === kb.size && [...ka].every((k) => kb.has(k));
}

export function checkAnswer(ex: Exercise, a: Answer): CheckResult {
  switch (ex.type) {
    case 'play':
      return a.type === 'play' ? { correct: true } : checkAnswer(ex.fallback, a);
    case 'choice':
      return { correct: a.type === 'choice' && a.index === ex.correct };
    case 'fret-tap':
      return { correct: a.type === 'fret-tap' && ex.accept.some((p) => samePos(p, a.pos)) };
    case 'order':
      return {
        correct: a.type === 'order' && a.order.length === ex.correctOrder.length && a.order.every((v, i) => v === ex.correctOrder[i]),
      };
    case 'fret-build': {
      if (a.type !== 'fret-build') return { correct: false };
      const target = new Set(ex.target.pitchClasses);
      const have = new Set(a.positions.map((p) => pitchClass(noteAt(p))));
      const missing = [...target].filter((pc) => !have.has(pc));
      const extra = a.positions.filter((p) => !target.has(pitchClass(noteAt(p))));
      const exact = ex.target.exactPositions ? samePosSet(a.positions, ex.target.exactPositions) : true;
      const correct = missing.length === 0 && extra.length === 0 && exact;
      if (correct) return { correct };
      return { correct, detail: { missing, extra } };
    }
  }
}
