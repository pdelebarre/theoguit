import { useTranslation } from 'react-i18next';
import { fromMidi, type PitchClass } from '../../theory';
import type { Answer, Exercise } from '../../content/types';
import { explainFor } from '../../content/help';
import { Button } from '../Button';
import type { CheckResult } from '../../content/check';
import { useNoteFormatter, useText } from '../../i18n';
import './exercises.css';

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
}

export function FeedbackPanel({ exerciseId, feedback, exercise, answer, onReviewCard }: FeedbackPanelProps) {
  const { t } = useTranslation();
  const text = useText();
  const fmt = useNoteFormatter();
  const missing = feedback.detail?.missing ?? [];
  const why = !feedback.correct && exercise ? explainFor(exercise, answer) : [];
  const names = missing.map((pc: PitchClass) => fmt(fromMidi(60 + pc, 'sharp'))).join(', ');

  return (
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
      {!feedback.correct && onReviewCard && <Button variant="secondary" onClick={onReviewCard}>{t('lesson.reviewCard')}</Button>}
    </div>
  );
}
