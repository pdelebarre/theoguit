import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ACHIEVEMENTS } from '../../game/achievements';
import { useAppStore } from '../../store/appStore';
import './settings.css';

function formatDay(day: string, locale: string): string {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function AchievementsScreen() {
  const { t } = useTranslation();
  const earned = useAppStore((s) => s.progress.achievements);
  const locale = useAppStore((s) => s.progress.settings.locale);
  return (
    <section className="achievements">
      <h1>{t('screens.achievements')}</h1>
      <ul className="achievements__grid">
        {ACHIEVEMENTS.map((a) => {
          const day = earned[a.id];
          return (
            <li key={a.id} className={`badge ${day ? 'badge--earned' : 'badge--locked'}`}>
              <span className="badge__icon" aria-hidden="true">{day ? '★' : '🔒'}</span>
              <span className="badge__title">{t(a.titleKey)}</span>
              {day ? (
                <span className="badge__meta">{t('achievements.earnedOn', { date: formatDay(day, locale) })}</span>
              ) : (
                <>
                  <span className="badge__meta">{t('achievements.locked')}</span>
                  <span className="badge__meta">{t(a.descKey)}</span>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <Link to="/">{t('screens.backHome')}</Link>
    </section>
  );
}
