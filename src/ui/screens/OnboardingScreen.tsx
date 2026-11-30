import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { SUPPORTED_LOCALES } from '../../i18n';
import type { SupportedLocale } from '../../i18n';
import { MUSICAL_ALPHABET, defaultNaming, formatNote } from '../../theory';
import type { NoteNaming } from '../../theory';
import { useAppStore } from '../../store/appStore';
import { appStore } from '../../store/appStore';
import { Button } from '../Button';
import { Mascot } from '../Mascot';
import './onboarding.css';

const NAMINGS: NoteNaming[] = ['letter', 'solfege', 'german', 'dutch'];
const GOALS = [
  { key: 'casual', xp: 20 },
  { key: 'regular', xp: 50 },
  { key: 'serious', xp: 100 },
] as const;

function Choice({ checked, onSelect, children }: { checked: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={checked} className={`choice${checked ? ' choice--on' : ''}`} onClick={onSelect}>
      <span aria-hidden="true" className="choice__mark">{checked ? '●' : '○'}</span>
      <span className="choice__body">{children}</span>
    </button>
  );
}

export function OnboardingScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const settings = useAppStore((s) => s.progress.settings);
  const [step, setStep] = useState(1);

  const pickLocale = (locale: SupportedLocale) => {
    appStore.getState().setSettings({ locale, naming: defaultNaming(locale) });
    void i18n.changeLanguage(locale);
  };

  const finish = (placement: boolean) => {
    if (placement) {
      navigate('/placement/theory');
    } else {
      appStore.getState().setSettings({ onboarded: true });
      navigate('/');
    }
  };

  const greeting = [
    '',
    t('onboarding.language.greeting'),
    t('onboarding.naming.greeting'),
    t('onboarding.goal.greeting'),
    t('onboarding.level.greeting'),
  ][step];

  return (
    <section className="onboarding">
      <Mascot mood="happy" size={96} />
      <h1>{greeting}</h1>
      {step === 1 && (
        <div role="radiogroup" aria-label={t('onboarding.language.greeting')} className="onboarding__choices">
          {SUPPORTED_LOCALES.map((l) => (
            <Choice key={l} checked={settings.locale === l} onSelect={() => pickLocale(l)}>
              {t(`onboarding.language.${l}`, { lng: l })}
            </Choice>
          ))}
        </div>
      )}
      {step === 2 && (
        <div role="radiogroup" aria-label={t('onboarding.naming.greeting')} className="onboarding__choices">
          {NAMINGS.map((n) => (
            <Choice key={n} checked={settings.naming === n} onSelect={() => appStore.getState().setSettings({ naming: n })}>
              <strong>{t(`onboarding.naming.${n}`)}</strong>
              <span className="onboarding__preview">
                {MUSICAL_ALPHABET.map((letter) => formatNote({ letter, acc: 0 }, { naming: n, locale: settings.locale })).join(' ')}
              </span>
            </Choice>
          ))}
        </div>
      )}
      {step === 3 && (
        <div role="radiogroup" aria-label={t('onboarding.goal.greeting')} className="onboarding__choices">
          {GOALS.map((g) => (
            <Choice key={g.key} checked={settings.dailyGoalXp === g.xp} onSelect={() => appStore.getState().setSettings({ dailyGoalXp: g.xp })}>
              <strong>{t(`onboarding.goal.${g.key}`)}</strong>
              <span>{t('onboarding.goal.xp', { xp: g.xp })}</span>
            </Choice>
          ))}
        </div>
      )}
      {step === 4 ? (
        <div className="onboarding__choices">
          <Button size="lg" onClick={() => finish(false)}>{t('onboarding.level.new')}</Button>
          <p>{t('onboarding.level.newHint')}</p>
          <Button size="lg" variant="secondary" onClick={() => finish(true)}>{t('onboarding.level.some')}</Button>
          <p>{t('onboarding.level.someHint')}</p>
        </div>
      ) : (
        <Button size="lg" onClick={() => setStep(step + 1)}>{t('onboarding.next')}</Button>
      )}
    </section>
  );
}
