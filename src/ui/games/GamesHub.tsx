import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { MODES, RANGES, rangeUnlocked, type Mode, type Range } from '../../games/pools';
import { readBest } from '../../games/scores';
import { useAppStore } from '../../store/appStore';
import '../tools/tools.css';
import './games.css';
import { unitOf } from './unitOf';

const RANGE_KEY = 'theoguit.gamesRange';
export const MODE_EMOJI: Record<Mode, string> = { coach: '🧭', race: '⏱️', score: '🏆' };

function savedRange(): Range | null {
  try {
    const r = localStorage.getItem(RANGE_KEY);
    return r === 'low' || r === 'neck' ? r : null;
  } catch {
    return null;
  }
}

/** Game hub: choose where on the neck, then the game; each game shows its best on this device. */
export function GamesHub() {
  const { t } = useTranslation();
  const skills = useAppStore((s) => s.progress.skills);
  const input = useAppStore((s) => (s.micMode ? 'mic' : 'tap'));
  const open = RANGES.filter((r) => rangeUnlocked(r, skills));
  const [range, setRange] = useState<Range | null>(() => {
    const saved = savedRange();
    return saved && open.includes(saved) ? saved : (open[open.length - 1] ?? null);
  });
  const choose = (r: Range) => {
    setRange(r);
    try {
      localStorage.setItem(RANGE_KEY, r);
    } catch {
      /* not remembered: fine */
    }
  };

  return (
    <section className="games" aria-labelledby="games-title">
      <nav className="toolnav">
        <Link to="/"><span aria-hidden="true">←{' '}</span>{t('games.back')}</Link>
      </nav>
      <h1 id="games-title">{t('games.title')}</h1>
      <h2>{t('games.chooseRange')}</h2>
      <div className="games__ranges">
        {RANGES.map((r) => {
          const locked = !open.includes(r);
          return (
            <div key={r} className="games__range">
              <button type="button" className="chip" aria-pressed={range === r} disabled={locked} onClick={() => choose(r)}>
                {t(`games.range.${r}`)}
              </button>
              {locked && <span className="games__lock">{t('games.rangeLocked', { unit: t(unitOf(r)) })}</span>}
            </div>
          );
        })}
      </div>
      {range && (
        <>
          <h2>{t('games.chooseMode')}</h2>
          {input === 'mic' && <p className="games__input"><span aria-hidden="true">🎸 </span>{t('games.withGuitar')}</p>}
          <ul className="games__modes">
            {MODES.map((m) => {
              const best = readBest(`${m}:${range}:${input}`);
              return (
                <li key={m}>
                  <Link className="sheet__tool games__mode" to={`/games/${m}?range=${range}`}>
                    <span className="sheet__icon" aria-hidden="true">{MODE_EMOJI[m]}</span>
                    <span className="sheet__text">
                      <span className="sheet__name">{t(`games.mode.${m}`)}</span>
                      <span className="sheet__sub">{t(`games.mode.${m}Desc`)}</span>
                      <span className="games__best">{best ? t('games.best', { score: best.score }) : t('games.noBest')}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
