import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { STYLES } from '../../metronome/styles';
import { useModal } from '../useModal';
import '../dialog.css';
import '../tools/tools.css';

/** Bottom sheet: the click or one of the backing-track styles. */
export function SoundSheet({ current, onPick, onClose }: { current: string | null; onPick: (id: string | null) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const chosen = useRef<HTMLButtonElement>(null);
  useModal(ref, onClose);
  useEffect(() => chosen.current?.focus(), []);
  const pick = (id: string | null) => {
    onPick(id);
    onClose();
  };
  return (
    <div className="dialog-backdrop sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog sheet sound" ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <span className="sheet__grip" aria-hidden="true" />
        <h2 id={titleId}>{t('metronome.soundTitle')}</h2>
        <p className="sound__hint">{t('metronome.bandHint')}</p>
        <div className="sound__grid">
          <button type="button" className="sound__opt" aria-pressed={current === null} ref={current === null ? chosen : undefined} onClick={() => pick(null)}>
            <span className="sound__emoji" aria-hidden="true">🔔</span>
            <span className="sound__name">{t('metronome.click')}</span>
          </button>
          {STYLES.map((s) => (
            <button
              key={s.id}
              type="button"
              className="sound__opt"
              aria-pressed={current === s.id}
              ref={current === s.id ? chosen : undefined}
              onClick={() => pick(s.id)}
            >
              <span className="sound__emoji" aria-hidden="true">{s.emoji}</span>
              <span className="sound__name">{t(`metronome.styles.${s.id}`)}</span>
              <span className="sound__meter">{s.meter}</span>
            </button>
          ))}
        </div>
        <button type="button" className="sheet__close" onClick={onClose}>{t('tools.close')}</button>
      </div>
    </div>
  );
}
