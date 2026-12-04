import { useEffect, useRef, useState } from 'react';
import type { FretPos } from '../../../theory';
import { useNoteFormatter } from '../../../i18n';
import { Fretboard, type FretMark } from '../../fretboard/Fretboard';
import type { SceneProps } from './types';

const same = (a: FretPos, b: FretPos) => a.string === b.string && a.fret === b.fret;

/** A mini fretboard: points light up cumulatively, the answer glows, the learner's pick shows ×. */
export function FretboardScene({ scene, lit, final, answerFocus, yours, turn }: SceneProps<'fretboard'>) {
  const fmt = useNoteFormatter();
  const [tapped, setTapped] = useState<FretPos | null>(null);
  // Outside Your turn the board is a picture: not tabbable, not announced as buttons.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (turn) el.removeAttribute('inert');
    else el.setAttribute('inert', '');
  }, [turn]);
  const mineIdx = Array.isArray(yours) ? yours : [];
  const wrong: FretMark[] = Array.isArray(yours)
    ? yours.flatMap((i) => {
        const p = scene.points[i];
        return p ? [{ pos: p.pos, label: fmt(p.note), style: 'wrong' as const }] : [];
      })
    : yours
      ? [{ pos: yours.pos, label: fmt(yours.note), style: 'wrong' }]
      : [];
  // Wrong marks first: lit points are appended, so each new point mounts (and pops) on its own.
  const marks: FretMark[] = [
    ...wrong,
    ...scene.points.flatMap((p, i): FretMark[] =>
      lit.has(i) && !mineIdx.includes(i) && !wrong.some((w) => same(w.pos, p.pos))
        ? [{ pos: p.pos, label: fmt(p.note), style: final && answerFocus.includes(i) ? 'correct' : 'note' }]
        : [],
    ),
  ];
  const cls = ['demo-board', final ? 'demo-board--glow' : '', turn?.status === 'wrong' ? `demo-board--pulse demo-board--pulse-${turn.tries % 2 ? 'a' : 'b'}` : ''].filter(Boolean).join(' ');
  return (
    <div ref={ref} className={cls} aria-hidden={turn ? undefined : true}>
      <Fretboard
        fretRange={scene.fretRange}
        strings={scene.strings}
        marks={marks}
        selected={turn && tapped ? [tapped] : []}
        onTap={
          turn
            ? (p) => {
                setTapped(p);
                turn.onFret(p);
              }
            : undefined
        }
      />
    </div>
  );
}
