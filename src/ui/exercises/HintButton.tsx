import { useTranslation } from 'react-i18next';
import { Button } from '../Button';

/** "💡 Hint" button; after use it stays as a disabled "Hint used". */
export function HintButton({ used, onClick }: { used: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <Button variant="secondary" className="hint__btn" aria-disabled={used || undefined} onClick={() => !used && onClick()}>
      <span aria-hidden="true">💡 </span>
      {used ? t('lesson.hintUsed') : t('lesson.hint')}
    </Button>
  );
}
