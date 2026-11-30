import { useState } from 'react';
import type { Answer, Exercise } from '../../content/types';
import { OptionContent } from './PromptView';
import './exercises.css';

type Choice = Extract<Exercise, { type: 'choice' }>;

export interface ExerciseProps<E extends Exercise> {
  exercise: E;
  onChange: (a: Answer | null) => void;
  /** Set once the answer was checked: the exercise becomes read-only and reveals the solution. */
  revealed: boolean;
}

export function ChoiceExercise({ exercise, onChange, revealed }: ExerciseProps<Choice>) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="options">
      {exercise.options.map((o, i) => {
        const isCorrect = revealed && i === exercise.correct;
        const isWrong = revealed && i === picked && i !== exercise.correct;
        return (
          <button
            key={i}
            type="button"
            className="option"
            aria-pressed={picked === i}
            disabled={revealed}
            data-correct={isCorrect ? 'true' : undefined}
            data-wrong={isWrong ? 'true' : undefined}
            onClick={() => {
              setPicked(i);
              onChange({ type: 'choice', index: i });
            }}
          >
            <OptionContent option={o} />
            {isCorrect && <span aria-hidden="true" className="option__icon">✓</span>}
            {isWrong && <span aria-hidden="true" className="option__icon">×</span>}
          </button>
        );
      })}
    </div>
  );
}
