import { useTranslation } from 'react-i18next';
import type { CSSProperties } from 'react';

export interface ChipProps {
  label: string;
  lit: boolean;
  answer?: boolean;
  yours?: boolean;
  /** Pulse the chip ("look here"); a new value restarts the pulse. */
  pulse?: number;
  onTap?: () => void;
  style?: CSSProperties;
}

/** A note chip: pops in when lit; ✓ marks the answer and × the learner's pick (never colour alone). */
export function Chip({ label, lit, answer, yours, pulse, onTap, style }: ChipProps) {
  const { t } = useTranslation();
  const cls = [
    'demo-chip',
    lit ? 'demo-chip--lit' : 'demo-chip--off',
    answer ? 'demo-chip--answer' : '',
    yours ? 'demo-chip--yours' : '',
    pulse ? `demo-chip--pulse demo-chip--pulse-${pulse % 2 ? 'a' : 'b'}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const body = (
    <>
      <span className="demo-chip__name">{label}</span>
      {answer && (
        <>
          <span className="demo-chip__mark" aria-hidden="true">✓</span>
          <span className="sr-only">{` (${t('demo.player.answer')})`}</span>
        </>
      )}
      {yours && !answer && (
        <>
          <span className="demo-chip__mark" aria-hidden="true">×</span>
          <span className="sr-only">{` (${t('demo.player.yourPick')})`}</span>
        </>
      )}
    </>
  );
  return onTap ? (
    <button type="button" className={cls} style={style} onClick={onTap}>
      {body}
    </button>
  ) : (
    <span className={cls} style={style}>
      {body}
    </span>
  );
}
