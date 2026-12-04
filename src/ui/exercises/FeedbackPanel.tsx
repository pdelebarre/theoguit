import { Suspense, lazy, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { fromMidi, type PitchClass } from '../../theory';
import type { Answer, Exercise } from '../../content/types';
import { demoFor, explainFor } from '../../content/help';
import { useAudio } from '../../audio/engine';
import { Button } from '../Button';
import type { CheckResult } from '../../content/check';
import { useNoteFormatter, useText } from '../../i18n';
import './exercises.css';

// Lazy: the player (and its scenes) load on the first Show me tap, outside the entry chunk.
const DemoPlayer = lazy(() => import('../demo/DemoPlayer'));

/** Moves focus to the player's heading once the lazy player has mounted (rendered after it, in the same Suspense). */
function FocusHeading({ root }: { root: RefObject<HTMLElement> }) {
  useEffect(() => {
    root.current?.querySelector<HTMLElement>('.demo__title')?.focus();
  }, [root]);
  return null;
}

export interface Feedback extends CheckResult {
  /** XP bonus earned by answering with the guitar (mic mode). */
  micBonus?: number;
}

const PRAISE_COUNT = 6;

/** Stable pick so renders (and tests) are deterministic. */
export function praiseIndex(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % PRAISE_COUNT;
}

export interface FeedbackPanelProps {
  exerciseId: string;
  feedback: Feedback;
  /** With these, a wrong answer shows the "Why:" explanation. */
  exercise?: Exercise;
  answer?: Answer;
  /** Lessons with a card: shows "Review the lesson card" after a wrong answer. */
  onReviewCard?: () => void;
  /** Offer "▶ Show me" after a wrong answer when the exercise has a demo (lessons, review, test-out; not placement). */
  showMe?: boolean;
}

export function FeedbackPanel({ exerciseId, feedback, exercise, answer, onReviewCard, showMe = false }: FeedbackPanelProps) {
  const { t } = useTranslation();
  const audio = useAudio();
  const demo = useMemo(
    () => (showMe && !feedback.correct && exercise ? demoFor(exercise, answer) : null),
    [showMe, feedback.correct, exercise, answer],
  );
  const [open, setOpen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const text = useText();
  const fmt = useNoteFormatter();
  const missing = feedback.detail?.missing ?? [];
  const why = !feedback.correct && exercise ? explainFor(exercise, answer) : [];
  const names = missing.map((pc: PitchClass) => fmt(fromMidi(60 + pc, 'sharp'))).join(', ');

  const openDemo = () => {
    void audio.ensureStarted(); // inside the tap: the player sounds its first step on mount
    setOpen(true);
  };

  return (
    <>
      <div className="feedback" role="status" data-correct={feedback.correct ? 'true' : 'false'}>
        <p className="feedback__title">
          <span aria-hidden="true">{feedback.correct ? '✓' : '×'}</span>{' '}
          {feedback.correct ? t(`lesson.praise.${praiseIndex(exerciseId)}`) : t('lesson.wrong')}
        </p>
        {feedback.correct && feedback.micBonus ? <p className="feedback__mic"><span aria-hidden="true">🎸 </span>{t('mic.play.bonus', { n: feedback.micBonus })}</p> : null}
        {!feedback.correct && missing.length > 0 && why.length <= 1 && <p>{t('lesson.missing', { notes: names })}</p>}
        {why.length > 0 && (
          <div className="feedback__why">
            <p><strong>{t('lesson.why')}</strong></p>
            {why.map((line, i) => <p key={i}>{text(line)}</p>)}
          </div>
        )}
        {((demo && !open) || (!feedback.correct && onReviewCard)) && (
          <div className="feedback__actions">
            {demo && !open && (
              <Button variant="secondary" className="feedback__showme" onClick={openDemo}>
                <span className="feedback__showme-icon" aria-hidden="true">▶</span>
                {t('demo.showMe')}
              </Button>
            )}
            {!feedback.correct && onReviewCard && <Button variant="ghost" onClick={onReviewCard}>{t('lesson.reviewCard')}</Button>}
          </div>
        )}
      </div>
      {demo && open && (
        <div className="feedback__demo" ref={stage}>
          <Suspense fallback={<p className="feedback__loading">{t('demo.loading')}</p>}>
            <DemoPlayer key={exerciseId} demo={demo} />
            <FocusHeading root={stage} />
          </Suspense>
        </div>
      )}
    </>
  );
}
