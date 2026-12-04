import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useModal } from '../useModal';
import { withReturn } from './links';
import { NoteIcon } from './NoteIcon';
import '../dialog.css';
import './tools.css';

/** Bottom sheet with the practice tools. Escape, the backdrop or Close dismiss it. */
export function ToolsSheet({ onClose, returnTo = null }: { onClose: () => void; returnTo?: string | null }) {
  const { t } = useTranslation();
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLAnchorElement>(null);
  useModal(ref, onClose);
  // autoFocus does not reach links: focus the first tool once the sheet is open.
  useEffect(() => first.current?.focus(), []);
  return (
    <div className="dialog-backdrop sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog sheet" ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <span className="sheet__grip" aria-hidden="true" />
        <h2 id={titleId}>{t('tools.title')}</h2>
        <Link className="sheet__tool" to={withReturn('/tuner', returnTo)} onClick={onClose} ref={first}>
          <span className="sheet__icon" aria-hidden="true">🎸</span>
          <span className="sheet__text">
            <span className="sheet__name">{t('tools.tuner')}</span>
            <span className="sheet__sub">{t('tools.tunerSub')}</span>
          </span>
        </Link>
        <Link className="sheet__tool" to={withReturn('/metronome', returnTo)} onClick={onClose}>
          <span className="sheet__icon" aria-hidden="true"><NoteIcon size={28} /></span>
          <span className="sheet__text">
            <span className="sheet__name">{t('tools.metronome')}</span>
            <span className="sheet__sub">{t('tools.metronomeSub')}</span>
          </span>
        </Link>
        <button type="button" className="sheet__close" onClick={onClose}>{t('tools.close')}</button>
      </div>
    </div>
  );
}
