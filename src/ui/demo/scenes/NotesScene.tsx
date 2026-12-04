import { Fragment } from 'react';
import { useNoteFormatter, useText } from '../../../i18n';
import { Chip } from './Chip';
import { isChipTargets, type SceneProps } from './types';

/** A row of note chips with gap labels between them, or (the musical alphabet) a circle of chips. */
export function NotesScene({ scene, lit, final, answerFocus, yours, tapTarget, turn }: SceneProps<'notes'>) {
  const fmt = useNoteFormatter();
  const text = useText();
  const mine = Array.isArray(yours) ? yours : [];
  const targets = isChipTargets(tapTarget) ? tapTarget : [];
  const chip = (i: number, style?: React.CSSProperties) => {
    const note = scene.notes[i];
    if (!note) return null;
    return (
      <Chip
        key={i}
        label={fmt(note)}
        lit={lit.has(i) || mine.includes(i)}
        answer={final && answerFocus.includes(i)}
        yours={mine.includes(i)}
        pulse={turn?.status === 'wrong' && targets.includes(i) ? turn.tries : undefined}
        onTap={turn ? () => turn.onChip(i) : undefined}
        style={style}
      />
    );
  };

  if (scene.layout === 'circle') {
    const n = scene.notes.length;
    return (
      <div className="demo-notes demo-notes--circle">
        <div className="demo-notes__ring" aria-hidden="true" />
        {scene.notes.map((_, i) => {
          const a = (i / n) * 2 * Math.PI - Math.PI / 2;
          return chip(i, { left: `${50 + 40 * Math.cos(a)}%`, top: `${50 + 40 * Math.sin(a)}%` });
        })}
      </div>
    );
  }

  const gaps = scene.gaps ?? [];
  return (
    <div className="demo-notes demo-notes--line">
      {scene.notes.map((_, i) => {
        const gap = gaps[i];
        return (
          <Fragment key={i}>
            {chip(i)}
            {gap && i < scene.notes.length - 1 && (
              <span className={`demo-gap${lit.has(i + 1) ? ' demo-gap--lit' : ''}`}>
                <span aria-hidden="true" className="demo-gap__arc">⌒</span>
                <span className="demo-gap__label">{text(gap)}</span>
              </span>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
