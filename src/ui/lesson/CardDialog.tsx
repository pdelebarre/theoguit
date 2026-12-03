import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { noteTokens } from '../../i18n/noteTokens';
import { useNoteFormatter } from '../../i18n/useNoteFormatter';
import { Button } from '../Button';
import { useModal } from '../useModal';
import '../dialog.css';

/** Modal showing the lesson's explanation card again (after a wrong answer). Escape or Close dismisses. */
export function CardDialog({ cardKey, onClose }: { cardKey: string; onClose: () => void }) {
  const { t } = useTranslation();
  const fmtNote = useNoteFormatter();
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, onClose);
  return (
    <div className="dialog-backdrop">
      <div className="dialog" ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{t('lesson.cardTitle')}</h2>
        <p>{t(cardKey, noteTokens((n) => fmtNote(n)))}</p>
        <Button size="lg" onClick={onClose} autoFocus>{t('lesson.closeCard')}</Button>
      </div>
    </div>
  );
}
