import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { unitOf } from './unitOf';
import '../tools/tools.css';
import './games.css';

/** Home, Guitar tab: the way into the note games, locked until strings 6 & 5 start. */
export function GamesCard({ unlocked }: { unlocked: boolean }) {
  const { t } = useTranslation();
  const body = (
    <>
      <span className="sheet__icon" aria-hidden="true">🎯</span>
      <span className="sheet__text">
        <span className="sheet__name">{t('games.card')}</span>
        <span className="sheet__sub">{unlocked ? t('games.cardSub') : t('games.locked', { unit: t(unitOf('low')) })}</span>
      </span>
    </>
  );
  return unlocked ? (
    <Link className="sheet__tool gamescard" to="/games">{body}</Link>
  ) : (
    <div className="sheet__tool gamescard gamescard--locked">{body}</div>
  );
}
