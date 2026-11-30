import { useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { checkAnswer } from '../../content/check';
import type { Answer, Exercise } from '../../content/types';
import { useAudio } from '../../audio/engine';
import { noteTokens } from '../../i18n/noteTokens';
import { useNoteFormatter } from '../../i18n/useNoteFormatter';
import { appStore } from '../../store/appStore';
import { Button } from '../Button';
import { ExerciseView } from '../exercises/ExerciseView';
import type { Feedback } from '../exercises/FeedbackPanel';
import { Mascot, type MascotMood } from '../Mascot';
import { ProgressBar } from '../ProgressBar';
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
}

function ConfirmQuit({ onKeep, onQuit }: { onKeep: () => void; onQuit: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="dialog-backdrop">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="quit-title">
        <h2 id="quit-title">{t('lesson.quitTitle')}</h2>
        <p>{t('lesson.quitBody')}</p>
        <Button size="lg" onClick={onKeep} autoFocus>{t('lesson.keepGoing')}</Button>
        <Button size="lg" variant="secondary" onClick={onQuit}>{t('lesson.quit')}</Button>
      </div>
    </div>
  );
}

export function LessonScreen({ lessonId, exercises, mode, unitId, cardKey }: LessonScreenProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const fmtNote = useNoteFormatter();
  const audio = useAudio();
  const [state, dispatch] = useReducer(runnerReducer, exercises, initRunner);
  const [showCard, setShowCard] = useState(!!cardKey);
  const [confirming, setConfirming] = useState(false);
  const [shown, setShown] = useState<{ exercise: Exercise; feedback: Feedback; key: string } | null>(null);
  const [solved, setSolved] = useState<ReadonlySet<string>>(new Set());
  const unlocked = useRef(false);
  const finished = useRef(false);

  const unlockAudio = () => {
    if (unlocked.current) return;
    unlocked.current = true;
    void audio.ensureStarted();
  };

  const current = shown?.exercise ?? state.queue[state.index];
  const totalUnique = new Set(exercises.map((e) => e.id)).size;

  const submit = (a: Answer) => {
    if (!current || shown) return;
    unlockAudio();
    const result = checkAnswer(current, a);
    audio.sfx(result.correct ? 'correct' : 'wrong');
    if (result.correct) setSolved((s) => new Set(s).add(current.id));
    setShown({ exercise: current, feedback: { ...result }, key: `${current.id}:${state.index}` });
    dispatch({ type: 'answer', correct: result.correct });
  };

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    const skillOf = new Map(state.queue.map((e) => [e.id, e.skillId]));
    const results = [...state.results.entries()].map(([id, r]) => ({
      itemId: r.itemId,
      skillId: skillOf.get(id) ?? lessonId,
      firstTry: r.firstTry,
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
            onContinue={next}
          />
        </>
      ) : (
        <Button size="lg" onClick={finish}>{t('lesson.continue')}</Button>
      )}
      {confirming && <ConfirmQuit onKeep={() => setConfirming(false)} onQuit={() => navigate('/')} />}
    </div>
  );
}
