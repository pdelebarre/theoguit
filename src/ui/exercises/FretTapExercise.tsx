import { useState } from 'react';
import type { FretPos } from '../../theory';
import type { Exercise } from '../../content/types';
import { Fretboard, type FretMark } from '../fretboard/Fretboard';
import type { ExerciseProps } from './ChoiceExercise';
import { useAnswerBoard } from './fretMarks';

type Tap = Extract<Exercise, { type: 'fret-tap' }>;

export function FretTapExercise({ exercise, onChange, revealed }: ExerciseProps<Tap>) {
  const [pos, setPos] = useState<FretPos | null>(null);
  const { fixed, fretRange } = useAnswerBoard(exercise);
  const marks: FretMark[] = [
    ...fixed,
    ...(revealed ? exercise.accept.map((p): FretMark => ({ pos: p, label: '', style: 'correct' })) : []),
  ];
  return (
    <Fretboard
      fretRange={fretRange}
      strings={exercise.strings}
      marks={marks}
      selected={pos ? [pos] : []}
      onTap={
        revealed
          ? undefined
          : (p) => {
              setPos(p);
              onChange({ type: 'fret-tap', pos: p });
            }
      }
    />
  );
}
