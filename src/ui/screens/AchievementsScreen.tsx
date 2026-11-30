import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

/** Placeholder; the real screen replaces this body in a later task. */
export function AchievementsScreen() {
  const { t } = useTranslation();
  return (
    <section>
      <h1>{t('screens.achievements')}</h1>
      <Link to="/">{t('screens.backHome')}</Link>
    </section>
  );
}
