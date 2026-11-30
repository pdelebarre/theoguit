import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import pkg from '../../../package.json';
import './settings.css';

const LICENSE_URL = 'https://creativecommons.org/licenses/by/3.0/';
const SOURCE_URL = 'https://github.com/nbrosowsky/tonejs-instruments';

export function AboutScreen() {
  const { t } = useTranslation();
  return (
    <section className="about">
      <h1>{t('screens.about')}</h1>
      <p>{t('about.purpose')}</p>
      <h2>{t('about.creditsTitle')}</h2>
      <p>
        <Trans
          i18nKey="about.samples"
          components={{
            src: <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" />,
            lic: <a href={LICENSE_URL} target="_blank" rel="noopener noreferrer" />,
          }}
        />
      </p>
      <p>{t('about.modified')}</p>
      <p>{t('about.madeWith')}</p>
      <p>{t('about.version', { version: pkg.version })}</p>
      <Link to="/">{t('screens.backHome')}</Link>
    </section>
  );
}
