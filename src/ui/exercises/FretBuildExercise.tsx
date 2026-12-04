import { useState } from 'react';
import { noteAt, pitchClass, samePos, type FretPos } from '../../theory';
import type { Exercise } from '../../content/types';
import { Fretboard, type FretMark } from '../fretboard/Fretboard';
import type { ExerciseProps } from './ChoiceExercise';
import { onBoard, useAnswerBoard } from './fretMarks';

type Build = Extract<Exercise, { type: 'fret-build' }>;

export function FretBuildExercise({ exercise, onChange, revealed, glow = [] }: ExerciseProps<Build> & { glow?: FretPos[] }) {
  const [positions, setPositions] = useState<FretPos[]>([]);
  const { fixed, fretRange } = useAnswerBoard(exercise);

  const tap = (p: FretPos) => {
    const next = positions.some((q) => samePos(q, p))
      ? positions.filter((q) => !samePos(q, p))
      : [...positions.filter((q) => q.string !== p.string), p];
    setPositions(next);
    onChange(next.length ? { type: 'fret-build', positions: next } : null);
  };

  let marks: FretMark[] = [];
  if (revealed) {
    const exact = exercise.target.exactPositions;
    if (exact) {
      marks = exact.map((p) => ({ pos: p, label: '', style: 'correct' }));
    } else {
      const wanted = new Set(exercise.target.pitchClasses);
      marks = positions.map((p) => ({ pos: p, label: '', style: wanted.has(pitchClass(noteAt(p))) ? 'correct' : 'wrong' }));
    }
  }

  return (
    <Fretboard
      fretRange={fretRange}
      strings={exercise.strings}
      marks={[...fixed, ...marks]}
      glow={revealed ? [] : onBoard(glow, fretRange, exercise.strings)}
      selected={revealed ? [] : positions}
      onTap={revealed ? undefined : tap}
    />
  );
}
