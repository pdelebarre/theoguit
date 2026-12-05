import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { COACH_LEN } from '../../games/game';
import type { Mode } from '../../games/pools';
import { useNoteFormatter } from '../../i18n';
import { noteAt, type FretPos, type StringNum } from '../../theory';
import { Button } from '../Button';
import { Mascot } from '../Mascot';
import { Fretboard } from '../fretboard/Fretboard';

export interface GameOutcome {
  /** Coaching and Race: right answers. High score: points. */
  value: number;
  best: number;
  newBest: boolean;
  xp: number;
  capped: boolean;
  /** Misses per item id (`note-on-string:<string>:<fret>`). */
  missed: Record<string, number>;
}

const posOf = (itemId: string): FretPos => {
  const [, s, f] = itemId.split(':');
  return { string: Number(s) as StringNum, fret: Number(f) };
};

/** End of a game: the score, the best, what to work on, and the way on. */
export function GameEnd({ mode, outcome, onAgain }: { mode: Mode; outcome: GameOutcome; onAgain: () => void }) {
  const { t } = useTranslation();
  const fmt = useNoteFormatter();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const missed = Object.entries(outcome.missed)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => posOf(id));
  const name = (p: FretPos) => fmt(noteAt(p), { octave: false });

  return (
    <section className="game game--end" aria-labelledby="game-end-title">
      <h1 id="game-end-title" ref={heading} tabIndex={-1}>{mode === 'coach' ? t('games.scoreOf', { n: outcome.value }) : t('games.over')}</h1>
      <Mascot mood={outcome.newBest || missed.length === 0 ? 'celebrate' : 'encourage'} size={96} />
      {mode !== 'coach' && <p className="game__final">{t('games.finalScore', { score: outcome.value })}</p>}
      {outcome.newBest ? (
        <p className="game__newbest">{t('games.newBest')}</p>
      ) : (
        outcome.best > 0 && <p className="games__best">{t('games.best', { score: outcome.best })}</p>
      )}
      {outcome.xp > 0 && <p className="game__xp">{t('games.xp', { n: outcome.xp })}</p>}
      {outcome.capped && <p className="game__capped">{t('games.xpCapped')}</p>}
      {missed.length === 0 ? (
        mode === 'coach' && outcome.value === COACH_LEN && <p>{t('games.allRight')}</p>
      ) : mode === 'coach' ? (
        <>
          <h2>{t('games.workOn')}</h2>
          <Fretboard fretRange={[0, 12]} marks={missed.map((p) => ({ pos: p, label: name(p), style: 'note' as const }))} />
        </>
      ) : (
        <>
          <h2>{t('games.mostMissed')}</h2>
          <ul className="game__missed">
            {missed.slice(0, 3).map((p) => (
              <li key={`${p.string}:${p.fret}`}>{t('fretboard.cell', { string: p.string, fret: p.fret })}: {name(p)}</li>
            ))}
          </ul>
        </>
      )}
      <Button size="lg" onClick={onAgain}>{t('games.playAgain')}</Button>
      <Link className="game__back" to="/games">{t('games.backToGames')}</Link>
    </section>
  );
}
