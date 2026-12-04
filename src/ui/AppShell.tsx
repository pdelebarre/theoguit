import { useEffect, useState, type ReactNode } from 'react';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { useAudio } from '../audio/engine';
import { NoteContextProvider } from '../i18n';
import { localDay } from '../game/progress';
import { streakStatus } from '../game/streak';
import { useAppStore } from '../store/appStore';
import { isLessonPath, safePath } from './tools/links';
import { ToolsSheet } from './tools/ToolsSheet';

function Flame() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 4-5z" fill="var(--c-primary)" stroke="var(--c-primary-dark)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M12 21a3 3 0 0 1-3-3c0-2 2-3 3-5 1 2 3 3 3 5a3 3 0 0 1-3 3z" fill="var(--c-gold)" />
    </svg>
  );
}

function Gear() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** A tuning fork: the practice tools. */
function Fork() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M8 2v8a4 4 0 0 0 8 0V2" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 14v8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const settings = useAppStore((s) => s.progress.settings);
  const xpTotal = useAppStore((s) => s.progress.xpTotal);
  const streak = useAppStore((s) => s.progress.streak);
  const { locale, naming, theme, soundOn } = settings;
  const audio = useAudio();
  const streakNow = streakStatus(streak, localDay(new Date())).current;
  const { pathname, search } = useLocation();
  const [tools, setTools] = useState(false);
  const showTools = !isLessonPath(pathname);
  // Any navigation (the phone's Back included) closes the sheet.
  useEffect(() => setTools(false), [pathname]);
  // From one tool to the other, keep the way back to the lesson.
  const toolReturn = pathname === '/tuner' || pathname === '/metronome' ? safePath(new URLSearchParams(search).get('return')) : null;

  useEffect(() => {
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
  }, [locale]);

  useEffect(() => {
    audio.setMuted(!soundOn);
  }, [audio, soundOn]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <NoteContextProvider value={{ naming, locale }}>
      <div className="shell">
        <header className="topbar">
          <span className="topbar__stat">
            <Flame />
            <span aria-hidden="true">{streakNow}</span>
            <span className="sr-only">{t('shell.streak', { count: streakNow })}</span>
          </span>
          <span className="topbar__stat">
            <span aria-hidden="true">{xpTotal} {t('shell.xpUnit')}</span>
            <span className="sr-only">{t('shell.xp', { count: xpTotal })}</span>
          </span>
          <span className="topbar__spacer" />
          {showTools && (
            <button type="button" className="topbar__link topbar__tools" aria-label={t('tools.open')} aria-haspopup="dialog" aria-expanded={tools} onClick={() => setTools(true)}>
              <Fork />
            </button>
          )}
          <Link className="topbar__link" to="/settings" aria-label={t('shell.settings')}>
            <Gear />
          </Link>
        </header>
        <main className="shell__main">{children}</main>
        {tools && showTools && <ToolsSheet returnTo={toolReturn} onClose={() => setTools(false)} />}
      </div>
    </NoteContextProvider>
  );
}
