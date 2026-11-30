import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Answer, Exercise } from '../../content/types';
import { Button } from '../Button';
import { ChoiceExercise } from './ChoiceExercise';
import { FeedbackPanel, type Feedback } from './FeedbackPanel';
import { FretBuildExercise } from './FretBuildExercise';
import { FretTapExercise } from './FretTapExercise';
import { OrderExercise } from './OrderExercise';
import { PromptView } from './PromptView';
import './exercises.css';

export interface ExerciseViewProps {
  exercise: Exercise;
  onSubmit: (a: Answer) => void;
  feedback?: Feedback;
  onContinue: () => void;
}

function Body({ exercise, onChange, revealed }: { exercise: Exercise; onChange: (a: Answer | null) => void; revealed: boolean }) {
  switch (exercise.type) {
    case 'choice':
      return <ChoiceExercise exercise={exercise} onChange={onChange} revealed={revealed} />;
    case 'fret-tap':
      return <FretTapExercise exercise={exercise} onChange={onChange} revealed={revealed} />;
    case 'fret-build':
      return <FretBuildExercise exercise={exercise} onChange={onChange} revealed={revealed} />;
    case 'order':
      return <OrderExercise exercise={exercise} onChange={onChange} revealed={revealed} />;
  }
}

function Inner({ exercise, onSubmit, feedback, onContinue }: ExerciseViewProps) {
  const { t } = useTranslation();
  const [answer, setAnswer] = useState<Answer | null>(null);
  return (
    <section className="exercise">
      <PromptView prompt={exercise.prompt} />
      <Body exercise={exercise} onChange={setAnswer} revealed={!!feedback} />
      {feedback && <FeedbackPanel exerciseId={exercise.id} feedback={feedback} />}
      {feedback ? (
        <Button size="lg" onClick={onContinue}>{t('lesson.continue')}</Button>
      ) : (
        <Button size="lg" disabled={!answer} onClick={() => answer && onSubmit(answer)}>{t('lesson.check')}</Button>
      )}
    </section>
  );
}

/** Controlled by the parent; the answer state resets whenever the exercise id changes. */
export function ExerciseView(props: ExerciseViewProps) {
  return <Inner key={props.exercise.id} {...props} />;
}
