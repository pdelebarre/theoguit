import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { UNITS } from '../../content/curriculum';
import type { Unit } from '../../content/types';
import { isDecayed, needsGoBack, strength } from '../../game/mastery';
import { localDay } from '../../game/progress';
import { lessonStatus, softPrereqMissing } from '../../game/unlock';
import { useAppStore } from '../../store/appStore';
import { Button } from '../Button';
import { Mascot } from '../Mascot';
import { NoteIcon } from '../tools/NoteIcon';
import '../tools/tools.css';
import { rangeUnlocked } from '../../games/pools';
import { GamesCard } from '../games/GamesCard';

type Track = Unit['track'];
const TAB_KEY = 'theoguit.homeTab';
const TRACKS: Track[] = ['theory', 'guitar'];
/** The rhythm unit: where the metronome helps. */
const RHYTHM_UNIT = 'T3';

function readTab(): Track {
  try {
    const v = sessionStorage.getItem(TAB_KEY);
    return v === 'guitar' ? 'guitar' : 'theory';
  } catch {
    return 'theory';
  }
}

function saveTab(tab: Track) {
  try {
    sessionStorage.setItem(TAB_KEY, tab);
  } catch {
    /* storage unavailable: tab simply is not remembered */
  }
}

const MEDAL_COLOR = { 1: 'var(--c-bronze)', 2: 'var(--c-silver)', 3: 'var(--c-gold)' } as const;
const MEDAL_KEY = { 1: 'home.medal.bronze', 2: 'home.medal.silver', 3: 'home.medal.gold' } as const;

function Medal({ level }: { level: 1 | 2 | 3 }) {
  const { t } = useTranslation();
  return (
    <svg className="node__icon" width="30" height="30" viewBox="0 0 24 24" role="img" aria-label={t(MEDAL_KEY[level])}>
      <path d="M7 2h4l1 5H8zM13 2h4l-3 5h-2z" fill="var(--c-secondary)" />
      <circle cx="12" cy="15" r="7" fill={MEDAL_COLOR[level]} stroke="var(--c-text)" strokeWidth="1.5" />
      <text x="12" y="18.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--c-text)">
        {level}
      </text>
    </svg>
  );
}

function Padlock() {
  return (
    <svg className="node__icon" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function GoalRing({ xp, goal }: { xp: number; goal: number }) {
  const { t } = useTranslation();
  const r = 20;
  const c = 2 * Math.PI * r;
  const frac = Math.min(1, xp / goal);
  const met = xp >= goal;
  return (
    <div
      className="goal"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={goal}
      aria-valuenow={Math.min(xp, goal)}
      aria-label={t('home.goal', { xp, goal })}
    >
      <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true" focusable="false">
        <circle cx="26" cy="26" r={r} fill="none" stroke="var(--c-border)" strokeWidth="6" />
        <circle
          cx="26" cy="26" r={r} fill="none" stroke="var(--c-success)" strokeWidth="6" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 26 26)"
        />
        {met && <path d="M17 26l6 6 12-12" fill="none" stroke="var(--c-text)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <span className="goal__text" aria-hidden="true">{xp}/{goal} {t('shell.xpUnit')}</span>
    </div>
  );
}

export function HomeScreen() {
  const { t } = useTranslation();
  const progress = useAppStore((s) => s.progress);
  const [tab, setTab] = useState<Track>(readTab);
  const today = localDay(new Date());

  const decayedCount = Object.values(progress.skills).filter((s) => isDecayed(s, today)).length;
  const goBack = Object.entries(progress.skills).filter(([, s]) => needsGoBack(s)).map(([id]) => id);
  const xp = progress.xpByDay[today] ?? 0;
  const goal = progress.settings.dailyGoalXp;

  const units = UNITS.filter((u) => u.track === tab);
  const nextId = units.flatMap((u) => u.lessons).find((l) => lessonStatus(progress, UNITS, l.id) === 'available')?.id;

  const nextUnit = nextId ? units.find((u) => u.lessons.some((l) => l.id === nextId))?.id : undefined;
  const warmUp = tab === 'guitar' || nextUnit === RHYTHM_UNIT;

  const chooseTab = (next: Track) => {
    setTab(next);
    saveTab(next);
  };
  const jumpToUnit = (unit: Unit) => {
    chooseTab(unit.track);
    setTimeout(() => document.getElementById(`unit-${unit.id}`)?.scrollIntoView?.({ block: 'start' }), 0);
  };

  let nodeIndex = 0;
  return (
    <section className="home">
      <h1 className="sr-only">{t('screens.home')}</h1>
      <div className="home__head">
        <Mascot size={64} mood={xp >= goal ? 'celebrate' : 'idle'} />
        <GoalRing xp={xp} goal={goal} />
        {decayedCount > 0 ? (
          <Link className="btn btn--secondary btn--md home__review" to="/review">
            {t('home.review')} <span className="home__count">{decayedCount}</span>
            <span className="sr-only">{t('home.reviewCount', { count: decayedCount })}</span>
          </Link>
        ) : (
          <div className="home__review-empty">
            <Button variant="ghost" disabled>{t('home.review')}</Button>
            <span>{t('home.nothingToReview')}</span>
          </div>
        )}
      </div>

      {goBack.length > 0 && (
        <section className="home__goback" aria-labelledby="goback-title">
          <h2 id="goback-title">{t('home.goBackTitle')}</h2>
          <p>{t('home.goBackHint')}</p>
          <ul>
            {goBack.map((id) => (
              <li key={id}>
                <Link to={`/lesson/${id}`}>{t(`skill.${id}`)}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div role="tablist" className="home__tabs" aria-label={t('home.tracks')}>
        {TRACKS.map((tr) => (
          <button
            key={tr}
            type="button"
            role="tab"
            id={`tab-${tr}`}
            aria-selected={tab === tr}
            aria-controls="home-path"
            className={`home__tab${tab === tr ? ' home__tab--on' : ''}`}
            onClick={() => chooseTab(tr)}
          >
            {t(`home.track.${tr}`)}
          </button>
        ))}
      </div>

      {warmUp && (
        <nav className="warmup" aria-label={t('tools.warmUp')}>
          <span className="warmup__label" aria-hidden="true">{t('tools.warmUp')}</span>
          <Link className="chip" to="/tuner"><span aria-hidden="true">🎸</span>{t('tools.tune')}</Link>
          <Link className="chip" to="/metronome"><NoteIcon />{t('tools.metronome')}</Link>
        </nav>
      )}

      {tab === 'guitar' && <GamesCard unlocked={rangeUnlocked('low', progress.skills)} />}

      <div id="home-path" role="tabpanel" aria-labelledby={`tab-${tab}`} className="path">
        {units.map((unit) => {
          const missing = softPrereqMissing(progress, unit, UNITS);
          return (
            <section key={unit.id} id={`unit-${unit.id}`} className="unit" aria-labelledby={`unit-title-${unit.id}`}>
              <header className="unit__head">
                <h2 id={`unit-title-${unit.id}`}>{t(unit.titleKey)}</h2>
                <Link className="unit__testout" to={`/testout/${unit.id}`}>
                  {t('home.testOut')}<span className="sr-only"> — {t(unit.titleKey)}</span>
                </Link>
                {unit.id === RHYTHM_UNIT && (
                  <Link className="unit__testout" to="/metronome">
                    <NoteIcon size={14} /> {t('tools.practiseMetronome')}
                  </Link>
                )}
                {missing.map((id) => {
                  const pre = UNITS.find((u) => u.id === id);
                  if (!pre) return null;
                  return (
                    <Link key={id} className="unit__prereq" to={{ hash: `unit-${id}` }} onClick={() => jumpToUnit(pre)}>
                      {t('home.learnFirst', { unit: t(pre.titleKey) })}
                    </Link>
                  );
                })}
              </header>
              <ol className="unit__nodes">
                {unit.lessons.map((lesson) => {
                  const status = lessonStatus(progress, UNITS, lesson.id);
                  const skill = progress.skills[lesson.id];
                  const pos = nodeIndex++ % 8;
                  const title = t(`skill.${lesson.id}`);
                  const level = skill && skill.level >= 1 ? (skill.level as 1 | 2 | 3) : undefined;
                  const isNext = lesson.id === nextId;
                  const cls = `node node--${status} node--p${pos}${isNext ? ' node--next' : ''}`;
                  if (status === 'locked') {
                    return (
                      <li key={lesson.id} className={cls} data-status={status}>
                        <span className="node__disc" aria-hidden="true"><Padlock /></span>
                        <span className="node__title">{title}</span>
                        <span className="sr-only">{t('home.locked')}</span>
                      </li>
                    );
                  }
                  return (
                    <li key={lesson.id} className={cls} data-status={status}>
                      <Link to={`/lesson/${lesson.id}`} className="node__link">
                        {/* Fade only the disc: the title must keep its text contrast. */}
                        <span
                          className="node__disc"
                          style={status === 'done' && skill ? { opacity: strength(skill, today) } : undefined}
                        >{level ? <Medal level={level} /> : <span className="node__star" aria-hidden="true">★</span>}</span>
                        <span className="node__title">{title}</span>
                        {isNext && <span className="node__start">{t('home.start')}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </section>
  );
}
