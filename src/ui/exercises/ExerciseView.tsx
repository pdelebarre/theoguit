import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { hintFor, hintMarksFor } from '../../content/help';
import type { FretPos } from '../../theory';
import type { Answer, Exercise } from '../../content/types';
import { useText } from '../../i18n';
import { appStore, useAppStore } from '../../store/appStore';
import { Button } from '../Button';
import { E2E, correctAnswerFor } from '../e2eHook';
import { PlayExercise } from '../mic/PlayExercise';
import { useMicSession } from '../mic/micSession';
import { ChoiceExercise } from './ChoiceExercise';
import { FeedbackPanel, type Feedback } from './FeedbackPanel';
import { HintButton } from './HintButton';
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
  /** Show the 💡 Hint button (lessons, review, test-out; not placement). */
  showHint?: boolean;
  /** Called once when the hint is revealed (the lesson counts the exercise as not first-try). */
  onHint?: () => void;
  /** Wrong-answer feedback offers "Review the lesson card" (lessons with a card). */
  onReviewCard?: () => void;
}

function Body({ exercise, onChange, revealed, glow }: { exercise: Exercise; onChange: (a: Answer | null) => void; revealed: boolean; glow: FretPos[] }) {
  switch (exercise.type) {
    case 'choice':
      return <ChoiceExercise exercise={exercise} onChange={onChange} revealed={revealed} />;
    case 'fret-tap':
      return <FretTapExercise exercise={exercise} onChange={onChange} revealed={revealed} glow={glow} />;
    case 'fret-build':
      return <FretBuildExercise exercise={exercise} onChange={onChange} revealed={revealed} glow={glow} />;
    case 'order':
      return <OrderExercise exercise={exercise} onChange={onChange} revealed={revealed} />;
    case 'play':
      return <Body exercise={exercise.fallback} onChange={onChange} revealed={revealed} glow={glow} />;
  }
}

function Inner({ exercise, onSubmit, feedback, onContinue, answered, showHint, onHint, onReviewCard }: ExerciseViewProps) {
  const { t } = useTranslation();
  const text = useText();
  const [hintUsed, setHintUsed] = useState(false);
  const session = useMicSession();
  const micMode = useAppStore((s) => s.micMode);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [useScreen, setUseScreen] = useState(false);
  // Mic mode on (Ruling R9): a play exercise is answered by playing — listening when the lesson's mic is
  // open, else a "Start listening" tap that opens it (iOS needs the tap). Never silently the fallback;
  // "Use the screen instead" switches to it for this exercise.
  const micWanted = exercise.type === 'play' && micMode && !!session && !feedback && !useScreen;
  const listening = micWanted && !!session?.mic && !!session.lib;
  const playView = exercise.type === 'play' && (micWanted || answered?.type === 'play');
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

  const startListening = async () => {
    if (!session) return;
    const r = await session.open();
    // Denied/failed (or no calibration any more): back to the screen; the toggle shows the reason.
    if (r === 'error' || r === 'setup') appStore.getState().setMicMode(false);
  };

  const shown = exercise.type === 'play' && !playView ? exercise.fallback : exercise;
  // The hint follows the displayed form: the play template's own hint names the chord, so it is for the mic view only.
  const hint = showHint ? hintFor(shown) : null;
  // Once used, the hint also glows its landmarks on the answer board (never an accepted spot; see hintMarks).
  const glow = useMemo(() => (hint && hintUsed ? hintMarksFor(shown) : []), [hint, hintUsed, shown]);
  let body;
  if (listening && exercise.type === 'play' && session?.mic && session.lib) {
    body = (
      <PlayExercise
        exercise={exercise}
        mic={session.mic}
        lib={session.lib}
        onResult={(result) => onSubmit({ type: 'play', result })}
        onUseScreen={() => setUseScreen(true)}
      />
    );
  } else if (micWanted) {
    body = (
      <div className="play play__start">
        <Button size="lg" disabled={session?.opening} aria-busy={session?.opening || undefined} onClick={() => void startListening()}>
          <span aria-hidden="true">🎸 </span>
          {t('mic.play.start')}
        </Button>
        <Button variant="secondary" onClick={() => setUseScreen(true)}>{t('mic.play.useScreen')}</Button>
      </div>
    );
  } else if (!playView) {
    body = <Body exercise={exercise} onChange={setAnswer} revealed={!!feedback} glow={glow} />;
  }
  return (
    <section className="exercise">
      <PromptView prompt={shown.prompt} hideMedia={!!inlinePromptBoard(shown)} />
      {hint && !feedback && (
        <HintButton
          used={hintUsed}
          onClick={() => {
            setHintUsed(true);
            onHint?.();
          }}
        />
      )}
      {hint && (
        <div className="hint" aria-live="polite" aria-atomic="true">
          {hintUsed && <p className="hint__text"><span aria-hidden="true">💡 </span>{text(hint)}</p>}
        </div>
      )}
      {body}
      {feedback && (
        <FeedbackPanel
          exerciseId={exercise.id}
          feedback={feedback}
          exercise={exercise}
          answer={answered}
          showMe={!!showHint}
          {...(onReviewCard ? { onReviewCard } : {})}
        />
      )}
      {feedback ? (
        <Button size="lg" onClick={onContinue}>{t('lesson.continue')}</Button>
      ) : (
        !micWanted && <Button size="lg" disabled={!answer} onClick={() => answer && onSubmit(answer)}>{t('lesson.check')}</Button>
      )}
    </section>
  );
}

/** Controlled by the parent; the answer state resets whenever the exercise id changes. */
export function ExerciseView(props: ExerciseViewProps) {
  return <Inner key={props.exercise.id} {...props} />;
}
