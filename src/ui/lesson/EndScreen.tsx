import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAccount } from '../../account/useAccount';
import type { SyncService } from '../../account/sync';
import type { FinishOutput } from '../../store/appStore';
import { useAppStore } from '../../store/appStore';
import { Mascot } from '../Mascot';
import { TESTOUT_PASS } from './runner';
import '../account/account.css';
import './lesson.css';

export interface DoneState extends FinishOutput {
  mode: 'lesson' | 'review' | 'testout';
  lessonId: string;
  unitId?: string;
  skillIds: string[];
  total: number;
  firstTry: number;
}

const MEDAL_ICON = ['', '●', '◆', '★'] as const;

const HINT_KEY = 'theoguit.hint.account';
const hintSeen = () => {
  try {
    return localStorage.getItem(HINT_KEY) !== null;
  } catch {
    return false;
  }
};

export function EndScreen({ load, configured }: { load?: () => Promise<SyncService | null>; configured?: boolean } = {}) {
  const { t } = useTranslation();
  const location = useLocation();
  const skills = useAppStore((s) => s.progress.skills);
  const streak = useAppStore((s) => s.progress.streak.current);
  const account = useAccount(load, configured);
  const [dismissed, setDismissed] = useState(false);
  const done = location.state as DoneState | null;
  if (!done || typeof done !== 'object' || !('mode' in done)) return <Navigate to="/" replace />;

  const accuracy = done.total === 0 ? 100 : Math.round((done.firstTry / done.total) * 100);
  const passed = done.mode === 'testout' ? done.firstTry >= TESTOUT_PASS : undefined;
  const title = (id: string) => t(`skill.${id}`, { defaultValue: id });
  const finished = Object.values(skills).filter((sk) => sk.level >= 1).length;
  const showHint = account.configured && account.service !== null && !account.user && finished >= 3 && !dismissed && !hintSeen();
  const markHint = () => {
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* ignore */
    }
    setDismissed(true);
  };
  const level = (id: string) => skills[id]?.level ?? 0;

  return (
    <div className="end">
      <Mascot mood={passed === false ? 'encourage' : 'celebrate'} size={120} />
      <h1>
        {done.mode === 'testout'
          ? passed ? t('end.testoutPassed') : t('end.testoutFailed')
          : t('end.title')}
      </h1>
      {passed === false && <p>{t('end.testoutFailedHint')}</p>}
      <ul className="end__stats">
        {done.mode !== 'testout' && (
          <li>
            <span>{t('end.xp')}</span>
            <span>
              {done.xp.total} XP
              {done.xp.bonus > 0 && <> ({t('end.xpBreakdown', { base: done.xp.base, bonus: done.xp.bonus })})</>}
              {(done.xp.micBonus ?? 0) > 0 && <> · {t('mic.play.bonus', { n: done.xp.micBonus })}</>}
            </span>
          </li>
        )}
        <li><span>{t('end.accuracy')}</span><span>{accuracy}%</span></li>
        <li>
          <span>{t('end.streak')}</span>
          <span>
            {t('end.streakDays', { count: streak })}
            {done.streakIncreased && <> <span className="end__bump">+1</span></>}
          </span>
        </li>
      </ul>
      {done.newAchievements.length > 0 && (
        <section aria-labelledby="end-ach">
          <h2 id="end-ach">{t('end.newAchievements')}</h2>
          <ul className="end__learned">
            {done.newAchievements.map((id) => (
              <li key={id}><span aria-hidden="true">🏅</span> {t(`achievement.${id}.title`)}</li>
            ))}
          </ul>
        </section>
      )}
      {done.mode !== 'testout' && (
        <section aria-labelledby="end-learned">
          <h2 id="end-learned">{done.mode === 'review' ? t('end.strengthened') : t('end.learned')}</h2>
          <ul className="end__learned">
            {(done.mode === 'review' ? done.skillIds : [done.lessonId]).map((id) => (
              <li key={id}>
                {title(id)}
                {done.mode === 'lesson' && level(id) > 0 && (
                  <> <span aria-hidden="true">{MEDAL_ICON[level(id)]}</span> {t(`end.medal.${level(id)}`)}</>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {showHint && (
        <aside className="account-hint" aria-label={t('account.hint.label')}>
          <Link to="/settings#account" onClick={markHint}>{t('account.hint.text')}</Link>
          <button type="button" aria-label={t('account.hint.dismiss')} onClick={markHint}>✕</button>
        </aside>
      )}
      <Link to="/" className="btn btn--primary btn--lg">{t('end.home')}</Link>
    </div>
  );
}
