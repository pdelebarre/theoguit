import { useTranslation } from 'react-i18next';
import { fromMidi, type PitchClass } from '../../theory';
import type { Text } from '../../content/types';
import type { CheckResult } from '../../content/check';
import { useNoteFormatter, useText } from '../../i18n';
import './exercises.css';

export interface Feedback extends CheckResult {
  explanation?: Text;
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

export function FeedbackPanel({ exerciseId, feedback }: { exerciseId: string; feedback: Feedback }) {
  const { t } = useTranslation();
  const text = useText();
  const fmt = useNoteFormatter();
  const missing = feedback.detail?.missing ?? [];
  const names = missing.map((pc: PitchClass) => fmt(fromMidi(60 + pc, 'sharp'))).join(', ');

  return (
    <div className="feedback" role="status" data-correct={feedback.correct ? 'true' : 'false'}>
      <p className="feedback__title">
        <span aria-hidden="true">{feedback.correct ? '✓' : '×'}</span>{' '}
        {feedback.correct ? t(`lesson.praise.${praiseIndex(exerciseId)}`) : t('lesson.wrong')}
      </p>
      {feedback.correct && feedback.micBonus ? <p className="feedback__mic"><span aria-hidden="true">🎸 </span>{t('mic.play.bonus', { n: feedback.micBonus })}</p> : null}
      {!feedback.correct && missing.length > 0 && <p>{t('lesson.missing', { notes: names })}</p>}
      {feedback.explanation && <p>{text(feedback.explanation)}</p>}
    </div>
  );
}
