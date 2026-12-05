import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initialState, type ProgressState } from '../../../src/game/progress';
import { saveIfBest } from '../../../src/games/scores';
import { initI18n } from '../../../src/i18n';
import { appStore } from '../../../src/store/appStore';
import { GameRoute } from '../../../src/ui/games/GameRoute';
import { GamesHub } from '../../../src/ui/games/GamesHub';

const lvl = { level: 1, lastPracticed: '2026-12-01', intervalDays: 1, lowReviews: 0 };
function setSkills(...ids: string[]) {
  const skills = Object.fromEntries(ids.map((id) => [id, lvl])) as ProgressState['skills'];
  act(() => appStore.setState({ progress: { ...initialState('en'), skills }, micMode: false }));
}
function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
const hub = () =>
  render(
    <MemoryRouter initialEntries={['/games']}>
      <GamesHub />
    </MemoryRouter>,
  );

describe('GamesHub', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => localStorage.clear());

  it('with strings 6 & 5 only: whole neck is locked with its reason; three games link to the low range', () => {
    setSkills('G2-1');
    hub();
    const neck = screen.getByRole('button', { name: /Whole neck/ });
    expect(neck).toBeDisabled();
    expect(screen.getByText(/Unlocks with All notes on the neck/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Coaching/ })).toHaveAttribute('href', '/games/coach?range=low');
    expect(screen.getByRole('link', { name: /Race against the clock/ })).toHaveAttribute('href', '/games/race?range=low');
    expect(screen.getByRole('link', { name: /High score/ })).toHaveAttribute('href', '/games/score?range=low');
    expect(screen.getAllByText('No best yet')).toHaveLength(3);
    expect(screen.getByRole('link', { name: /Back/ })).toHaveAttribute('href', '/');
  });

  it('shows the best for the range and the input, and remembers the range', () => {
    setSkills('G2-1', 'G5-1');
    saveIfBest('race:neck:tap', 12, '2026-12-05');
    saveIfBest('race:neck:mic', 4, '2026-12-05');
    const { unmount } = hub();
    fireEvent.click(screen.getByRole('button', { name: /Whole neck/ }));
    expect(screen.getByRole('button', { name: /Whole neck/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: /Race against the clock/ })).toHaveTextContent('Best: 12');
    unmount();
    act(() => appStore.setState({ micMode: true }));
    hub();
    expect(screen.getByRole('link', { name: /Race against the clock/ })).toHaveTextContent('Best: 4');
    expect(screen.getByText('Played on the guitar')).toBeInTheDocument();
  });
});

describe('GameRoute', () => {
  beforeAll(() => initI18n('en'));
  const at = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/games" element={<Where />} />
          <Route path="/games/:mode" element={<GameRoute />} />
        </Routes>
      </MemoryRouter>,
    );

  it.each(['/games/race?range=neck', '/games/dance?range=low', '/games/race?range=moon', '/games/race'])(
    '%s with only G2-1 goes back to the hub',
    (path) => {
      setSkills('G2-1');
      at(path);
      expect(screen.getByTestId('where')).toHaveTextContent(/^\/games$/);
    },
  );
});
