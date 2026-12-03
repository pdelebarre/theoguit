import { useEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { checkAnswer } from '../../content/check';
import type { Answer, Exercise } from '../../content/types';
import { useAudio } from '../../audio/engine';
import { noteTokens } from '../../i18n/noteTokens';
import { useNoteFormatter } from '../../i18n/useNoteFormatter';
import { XP_MIC_BONUS } from '../../game/xp';
import { appStore } from '../../store/appStore';
import { Button } from '../Button';
import { ConfirmDialog } from '../ConfirmDialog';
import { CardDialog } from './CardDialog';
import { ExerciseView } from '../exercises/ExerciseView';
import type { Feedback } from '../exercises/FeedbackPanel';
import { Mascot, type MascotMood } from '../Mascot';
import { ProgressBar } from '../ProgressBar';
import { MicToggle } from '../mic/MicToggle';
import { MicProvider, type MicProviderProps, useMicSession } from '../mic/micSession';
import type { DoneState } from './EndScreen';
import { initRunner, runnerReducer } from './runner';
import './lesson.css';

export interface LessonScreenProps {
  lessonId: string;
  exercises: Exercise[];
  mode: 'lesson' | 'review' | 'testout';
  unitId?: string;
  /** i18n key of the explanation card shown before the first exercise. */
  cardKey?: string;
  /** The lesson has "play it" variants (Lesson.micTemplates): show the "Guitar in hand" toggle. */
  micCapable?: boolean;
  /** Test seams for the mic session (fake engine / pre-opened mic). */
  mic?: Omit<MicProviderProps, 'children'>;
}

export function LessonScreen({ mic, ...props }: LessonScreenProps) {
  return (
    <MicProvider {...mic}>
      <LessonBody {...props} />
    </MicProvider>
  );
}

function LessonBody({ lessonId, exercises, mode, unitId, cardKey, micCapable = false }: Omit<LessonScreenProps, 'mic'>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const fmtNote = useNoteFormatter();
  const audio = useAudio();
  const [state, dispatch] = useReducer(runnerReducer, exercises, initRunner);
  const [showCard, setShowCard] = useState(!!cardKey);
  const [confirming, setConfirming] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [shown, setShown] = useState<{ exercise: Exercise; feedback: Feedback; answer: Answer; key: string } | null>(null);
  const [solved, setSolved] = useState<ReadonlySet<string>>(new Set());
  const unlocked = useRef(false);
  const finished = useRef(false);
  const session = useMicSession();
  const preloadMic = session?.preload;
  // Fetch the mic engine up front in a mic-capable lesson, so the toggle's tap opens the mic inside the gesture (iOS).
  useEffect(() => {
    if (micCapable) preloadMic?.();
  }, [micCapable, preloadMic]);

  const unlockAudio = () => {
    if (unlocked.current) return;
    unlocked.current = true;
    void audio.ensureStarted();
  };

  const current = shown?.exercise ?? state.queue[state.index];
  const totalUnique = new Set(exercises.map((e) => e.id)).size;
  const hasPlay = exercises.some((e) => e.type === 'play');

  const submit = (a: Answer) => {
    if (!current || shown) return;
    unlockAudio();
    const result = checkAnswer(current, a);
    // Only a mic-verified answer earns the bonus (not "The app was wrong", not the tap fallback).
    const mic = result.correct && a.type === 'play' && a.result === 'correct';
    audio.sfx(result.correct ? 'correct' : 'wrong');
    if (result.correct) setSolved((s) => new Set(s).add(current.id));
    setShown({
      exercise: current,
      feedback: mic ? { ...result, micBonus: XP_MIC_BONUS } : { ...result },
      answer: a,
      key: `${current.id}:${state.index}`,
    });
    // A play exercise answered on its tap fallback practised the fallback's item, not the played one.
    const itemId = current.type === 'play' && a.type !== 'play' ? current.fallback.itemId : undefined;
    dispatch({ type: 'answer', correct: result.correct, mic, ...(itemId ? { itemId } : {}) });
  };

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    const skillOf = new Map(state.queue.map((e) => [e.id, e.skillId]));
    const results = [...state.results.entries()].map(([id, r]) => ({
      itemId: r.itemId,
      skillId: skillOf.get(id) ?? lessonId,
      firstTry: r.firstTry,
      ...(r.mic ? { mic: true } : {}),
    }));
    const out = appStore.getState().finishLesson({ lessonId, results, mode, unitId });
    audio.sfx('complete');
    const doneState: DoneState = {
      mode,
      lessonId,
      unitId,
      skillIds: [...new Set(results.map((r) => r.skillId))],
      total: results.length,
      firstTry: results.filter((r) => r.firstTry).length,
      ...out,
    };
    navigate('/done', { state: doneState, replace: true });
  };

  const next = () => {
    dispatch({ type: 'continue' });
    setShown(null);
    if (state.done) finish();
  };

  const mood: MascotMood = shown ? (shown.feedback.correct ? 'happy' : 'encourage') : 'thinking';

  return (
    <div className="lesson">
      <div className="lesson__top">
        <button type="button" className="lesson__close" aria-label={t('lesson.close')} onClick={() => setConfirming(true)}>
          <span aria-hidden="true">✕</span>
        </button>
        <ProgressBar value={totalUnique === 0 ? 0 : solved.size / totalUnique} label={t('lesson.progress')} />
        {micCapable && (
          <MicToggle
            answered={state.results.size > 0 || shown !== null}
            playOnScreen={!showCard && !shown && current?.type === 'play'}
            hasPlay={hasPlay}
          />
        )}
      </div>
      {showCard && cardKey ? (
        <div className="lesson__card">
          <Mascot mood="idle" size={96} />
          <p>{t(cardKey, noteTokens((n) => fmtNote(n)))}</p>
          <Button size="lg" onClick={() => { unlockAudio(); setShowCard(false); }}>{t('lesson.start')}</Button>
        </div>
      ) : current ? (
        <>
          <div className="lesson__mascot"><Mascot mood={mood} size={72} /></div>
          <ExerciseView
            key={shown ? shown.key : `${current.id}:${state.index}`}
            exercise={current}
            onSubmit={submit}
            feedback={shown?.feedback}
            answered={shown?.answer}
            onContinue={next}
            showHint
            onHint={() => dispatch({ type: 'hint' })}
            {...(cardKey && mode === 'lesson' ? { onReviewCard: () => setReviewing(true) } : {})}
          />
        </>
      ) : (
        <Button size="lg" onClick={finish}>{t('lesson.continue')}</Button>
      )}
      {reviewing && cardKey && <CardDialog cardKey={cardKey} onClose={() => setReviewing(false)} />}
      {confirming && (
        <ConfirmDialog
          title={t('lesson.quitTitle')}
          body={t('lesson.quitBody')}
          cancelLabel={t('lesson.keepGoing')}
          confirmLabel={t('lesson.quit')}
          onCancel={() => setConfirming(false)}
          onConfirm={() => navigate('/')}
        />
      )}
    </div>
  );
}
