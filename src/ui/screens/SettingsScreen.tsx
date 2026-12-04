import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAccount } from '../../account/useAccount';
import type { SyncService } from '../../account/sync';
import { AccountSection } from '../account/AccountSection';
import { SUPPORTED_LOCALES } from '../../i18n';
import { MUSICAL_ALPHABET, defaultNaming, formatNote } from '../../theory';
import type { NoteNaming } from '../../theory';
import { appStore, useAppStore } from '../../store/appStore';
import { Button } from '../Button';
import { Choice } from '../Choice';
import { ConfirmDialog } from '../ConfirmDialog';
import './settings.css';

const NAMINGS: NoteNaming[] = ['letter', 'solfege', 'german', 'dutch'];
const GOALS = [
  { key: 'casual', xp: 20 },
  { key: 'regular', xp: 50 },
  { key: 'serious', xp: 100 },
] as const;
const THEMES = ['system', 'light', 'dark'] as const;

const set = (p: Parameters<ReturnType<typeof appStore.getState>['setSettings']>[0]) => appStore.getState().setSettings(p);

export function SettingsScreen({ load, configured }: { load?: () => Promise<SyncService | null>; configured?: boolean } = {}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const settings = useAppStore((s) => s.progress.settings);
  const [confirming, setConfirming] = useState(false);
  const { service, user } = useAccount(load, configured);
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash]);

  return (
    <section className="settings">
      <h1>{t('screens.settings')}</h1>

      <AccountSection load={load} configured={configured} />

      <div role="radiogroup" aria-labelledby="set-language" className="settings__group">
        <h2 id="set-language">{t('settings.language')}</h2>
        <div className="settings__options">
          {SUPPORTED_LOCALES.map((l) => (
            <Choice key={l} checked={settings.locale === l} onSelect={() => set({ locale: l, naming: defaultNaming(l) })}>
              {t(`onboarding.language.${l}`, { lng: l })}
            </Choice>
          ))}
        </div>
      </div>

      <div role="radiogroup" aria-labelledby="set-naming" className="settings__group">
        <h2 id="set-naming">{t('settings.naming')}</h2>
        <div className="settings__options">
          {NAMINGS.map((n) => (
            <Choice key={n} checked={settings.naming === n} onSelect={() => set({ naming: n })}>
              <strong>{t(`onboarding.naming.${n}`)}</strong>
              <span className="choice__preview">
                {MUSICAL_ALPHABET.map((letter) => formatNote({ letter, acc: 0 }, { naming: n, locale: settings.locale })).join(' ')}
              </span>
            </Choice>
          ))}
        </div>
      </div>

      <div role="radiogroup" aria-labelledby="set-goal" className="settings__group">
        <h2 id="set-goal">{t('settings.goal')}</h2>
        <div className="settings__options">
          {GOALS.map((g) => (
            <Choice key={g.key} checked={settings.dailyGoalXp === g.xp} onSelect={() => set({ dailyGoalXp: g.xp })}>
              <strong>{t(`onboarding.goal.${g.key}`)}</strong>
              <span className="choice__preview">{t('onboarding.goal.xp', { xp: g.xp })}</span>
            </Choice>
          ))}
        </div>
      </div>

      <div role="radiogroup" aria-labelledby="set-theme" className="settings__group">
        <h2 id="set-theme">{t('settings.theme')}</h2>
        <div className="settings__options">
          {THEMES.map((th) => (
            <Choice key={th} checked={settings.theme === th} onSelect={() => set({ theme: th })}>
              {t(`settings.themes.${th}`)}
            </Choice>
          ))}
        </div>
      </div>

      <div className="settings__group">
        <h2 id="set-sound">{t('settings.soundTitle')}</h2>
        <p className="settings__hint" id="set-sound-hint">{t('settings.soundHint')}</p>
        <button
          type="button"
          role="switch"
          aria-checked={settings.soundOn}
          aria-labelledby="set-sound"
          aria-describedby="set-sound-hint"
          className="settings__switch"
          onClick={() => set({ soundOn: !settings.soundOn })}
        >
          <span aria-hidden="true">{settings.soundOn ? '🔊' : '🔇'}</span>
          <span>{settings.soundOn ? t('settings.on') : t('settings.off')}</span>
        </button>
      </div>

      <div className="settings__group">
        <h2>{t('settings.placementTitle')}</h2>
        <p className="settings__hint">{t('settings.placementHint')}</p>
        <Button variant="secondary" size="lg" onClick={() => navigate('/placement/theory')}>{t('settings.placement')}</Button>
      </div>

      <div className="settings__group">
        <h2>{t('settings.resetTitle')}</h2>
        <p className="settings__hint">{t('settings.resetHint')}</p>
        <Button variant="secondary" size="lg" onClick={() => setConfirming(true)}>{t('settings.reset')}</Button>
      </div>

      <nav className="settings__links">
        <Link to="/achievements">{t('screens.achievements')}</Link>
        <Link to="/tuner">{t('settings.tuner')}</Link>
        <Link to="/metronome">{t('settings.metronome')}</Link>
        <Link to="/mic-setup?return=/settings">{t('settings.micSetup')}</Link>
        <Link to="/about">{t('screens.about')}</Link>
        <Link to="/">{t('screens.backHome')}</Link>
      </nav>

      {confirming && (
        <ConfirmDialog
          title={t('settings.resetConfirmTitle')}
          body={t('settings.resetConfirmBody')}
          cancelLabel={t('settings.resetCancel')}
          confirmLabel={t('settings.resetConfirm')}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            appStore.getState().resetProgress();
            // Same tick: make the reset the account's state so the old progress is not merged back.
            if (user && service) void service.replaceRemoteWithLocal();
            setConfirming(false);
          }}
        />
      )}
    </section>
  );
}
