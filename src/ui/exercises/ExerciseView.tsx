import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Answer, Exercise } from '../../content/types';
import { Button } from '../Button';
import { E2E, correctAnswerFor } from '../e2eHook';
import { PlayExercise } from '../mic/PlayExercise';
import { useMicSession } from '../mic/micSession';
import { ChoiceExercise } from './ChoiceExercise';
import { FeedbackPanel, type Feedback } from './FeedbackPanel';
import { FretBuildExercise } from './FretBuildExercise';
import { FretTapExercise } from './FretTapExercise';
import { OrderExercise } from './OrderExercise';
import { PromptView } from './PromptView';
import { inlinePromptBoard } from './fretMarks';
import './exercises.css';

export interface ExerciseViewProps {
  exercise: Exercise;
  onSubmit: (a: Answer) => void;
  feedback?: Feedback;
  onContinue: () => void;
  /** With feedback: the answer that was given (a 'play' answer keeps the mic view instead of revealing the fallback). */
  answered?: Answer;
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
    case 'play':
      return <Body exercise={exercise.fallback} onChange={onChange} revealed={revealed} />;
  }
}

function Inner({ exercise, onSubmit, feedback, onContinue, answered }: ExerciseViewProps) {
  const { t } = useTranslation();
  const session = useMicSession();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [useScreen, setUseScreen] = useState(false);
  // A play exercise listens only if the lesson's mic was open when it appeared (turning the mic on later
  // does not swap out a fallback already on screen) and while it stays open; otherwise it is its tap fallback.
  const [micAtMount] = useState(() => !!session?.mic && !!session.lib);
  const listening = exercise.type === 'play' && micAtMount && !feedback && !useScreen && !!session?.mic && !!session.lib;
  const playView = exercise.type === 'play' && (listening || answered?.type === 'play');
  const live = useRef({ exercise, onSubmit, feedback, listening });
  live.current = { exercise, onSubmit, feedback, listening };
  useEffect(() => {
    if (!E2E) return;
    window.__theoguitAnswer = () => correctAnswerFor(live.current.exercise, { listening: live.current.listening });
    window.__theoguitSubmit = (a) => {
      if (!live.current.feedback) live.current.onSubmit(a);
    };
    return () => {
      delete window.__theoguitAnswer;
      delete window.__theoguitSubmit;
    };
  }, []);
  const shown = exercise.type === 'play' && !playView ? exercise.fallback : exercise;
  return (
    <section className="exercise">
      <PromptView prompt={shown.prompt} hideMedia={!!inlinePromptBoard(shown)} />
      {listening && exercise.type === 'play' && session?.mic && session.lib ? (
        <PlayExercise
          exercise={exercise}
          mic={session.mic}
          lib={session.lib}
          onResult={(result) => onSubmit({ type: 'play', result })}
          onUseScreen={() => setUseScreen(true)}
        />
      ) : (
        !playView && <Body exercise={exercise} onChange={setAnswer} revealed={!!feedback} />
      )}
      {feedback && <FeedbackPanel exerciseId={exercise.id} feedback={feedback} />}
      {feedback ? (
        <Button size="lg" onClick={onContinue}>{t('lesson.continue')}</Button>
      ) : (
        !listening && <Button size="lg" disabled={!answer} onClick={() => answer && onSubmit(answer)}>{t('lesson.check')}</Button>
      )}
    </section>
  );
}

/** Controlled by the parent; the answer state resets whenever the exercise id changes. */
export function ExerciseView(props: ExerciseViewProps) {
  return <Inner key={props.exercise.id} {...props} />;
}
