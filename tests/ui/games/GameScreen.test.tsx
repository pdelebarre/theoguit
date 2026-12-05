import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioProvider, type AudioEngine } from '../../../src/audio/engine';
import type { Answer } from '../../../src/content/types';
import { initialState, localDay, type ProgressState } from '../../../src/game/progress';
import { readBest } from '../../../src/games/scores';
import type { Mode } from '../../../src/games/pools';
import { initI18n } from '../../../src/i18n';
import { appStore } from '../../../src/store/appStore';
import { GameScreen } from '../../../src/ui/games/GameScreen';

// The Playwright build sets VITE_E2E; here the hook is switched on so tests can ask for the right answer.
vi.mock('../../../src/ui/e2eHook', async (orig) => ({ ...(await orig<typeof import('../../../src/ui/e2eHook')>()), E2E: true }));

const lvl = { level: 1 as const, lastPracticed: '2026-12-01', intervalDays: 1, lowReviews: 0 };
function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname}</p>;
}

let engine: AudioEngine & { played: unknown[] };
function renderGame(mode: Mode) {
  return render(
    <AudioProvider engine={engine}>
      <MemoryRouter initialEntries={[`/games/${mode}`]}>
        <Routes>
          <Route path="/games/:mode" element={<GameScreen mode={mode} range="low" />} />
          <Route path="/games" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AudioProvider>,
  );
}

const right = (): Answer => window.__theoguitAnswer!()!;
function tapAnswer(a: Answer) {
  if (a.type === 'fret-tap') fireEvent.click(screen.getByRole('button', { name: new RegExp(`^String ${a.pos.string}, fret ${a.pos.fret}(,|$)`) }));
  else if (a.type === 'choice') fireEvent.click(within(screen.getByRole('group', { name: /answers/i })).getAllByRole('button')[a.index]!);
  else throw new Error(`unexpected ${a.type}`);
}
function wrongOf(a: Answer): Answer {
  if (a.type === 'fret-tap') return { type: 'fret-tap', pos: { string: a.pos.string, fret: (a.pos.fret + 1) % 13 } };
  if (a.type === 'choice') return { type: 'choice', index: (a.index + 1) % 4 };
  throw new Error('unexpected');
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const start = () => act(() => void fireEvent.click(screen.getByRole('button', { name: 'Start' })));
const board = () => document.querySelector('[data-result]');

beforeAll(() => initI18n('en'));
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 5, 12) });
  localStorage.clear();
  const played: unknown[] = [];
  engine = { played, ensureStarted: vi.fn(() => Promise.resolve(true)), play: (c) => (played.push(c), Promise.resolve(true)), sfx: () => undefined, setMuted: () => undefined };
  const skills = { 'G2-1': lvl, 'G2-2': lvl } as ProgressState['skills'];
  act(() => appStore.setState({ progress: { ...initialState('en'), skills }, micMode: false }));
});
afterEach(() => vi.useRealTimers());

describe('GameScreen', () => {
  it('Start unlocks audio and shows the first question', () => {
    renderGame('race');
    start();
    expect(engine.ensureStarted).toHaveBeenCalled();
    expect(right()).toBeTruthy();
  });

  it('a right answer flashes, plays the note, and moves on after 400 ms; a second tap is ignored', () => {
    renderGame('race');
    start();
    const a = right();
    tapAnswer(a);
    expect(board()?.getAttribute('data-result')).toBe('right');
    expect(engine.played).toHaveLength(1);
    expect(engine.played[0]).toMatchObject({ type: 'note' });
    tapAnswer(a);
    expect(engine.played).toHaveLength(1);
    wait(399);
    expect(board()?.getAttribute('data-result')).toBe('right');
    wait(1);
    expect(board()?.getAttribute('data-result')).toBe('');
  });

  it('a wrong answer shows the right one and moves on after 900 ms; Race shows −2 s', () => {
    renderGame('race');
    start();
    tapAnswer(wrongOf(right()));
    expect(board()?.getAttribute('data-result')).toBe('wrong');
    expect(screen.getByText('−2 s')).toBeInTheDocument();
    wait(899);
    expect(board()?.getAttribute('data-result')).toBe('wrong');
    wait(1);
    expect(board()?.getAttribute('data-result')).toBe('');
  });

  it('keys 1-4 answer Name it', () => {
    renderGame('race');
    start();
    for (let i = 0; i < 30; i++) {
      const a = right();
      if (a.type === 'choice') {
        act(() => void fireEvent.keyDown(window, { key: String(a.index + 1) }));
        expect(board()?.getAttribute('data-result')).toBe('right');
        return;
      }
      tapAnswer(a);
      wait(400);
    }
    throw new Error('no Name it question in 30');
  });

  it('Race: the clock runs out at 1:00; end screen, new best, XP and no note memory', () => {
    renderGame('race');
    start();
    expect(screen.getByText('1:00')).toBeInTheDocument();
    for (let i = 0; i < 3; i++) {
      tapAnswer(right());
      wait(400);
    }
    wait(60_000);
    expect(screen.getByText('New best!')).toBeInTheDocument();
    expect(readBest('race:low:tap')?.score).toBe(3);
    const p = appStore.getState().progress;
    expect(p.xpByDay[localDay(new Date())]).toBe(3);
    expect(Object.keys(p.items)).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Games' })).toHaveAttribute('href', '/games');
  });

  it('High score: hearts, a time bar, three timeouts end it and the best is saved', () => {
    renderGame('score');
    start();
    expect(screen.getByLabelText('3 lives left')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    tapAnswer(right());
    wait(400);
    wait(6_000);
    expect(screen.getByLabelText('2 lives left')).toBeInTheDocument();
    wait(20_000);
    expect(screen.getByText('Game over')).toBeInTheDocument();
    expect(readBest('score:low:tap')?.score).toBeGreaterThan(100);
  });

  it('Coaching: a miss waits for the glowing fret, then the game ends after 15 with n / 15 and notes to work on', () => {
    renderGame('coach');
    start();
    expect(screen.getByText('Question 1 of 15')).toBeInTheDocument();
    const first = right();
    tapAnswer(wrongOf(first));
    expect(screen.getByText('Tap the glowing fret to go on')).toBeInTheDocument();
    wait(2000);
    expect(screen.getByText('Question 1 of 15')).toBeInTheDocument();
    tapAnswer(first);
    wait(400);
    expect(screen.getByText('Question 2 of 15')).toBeInTheDocument();
    for (let i = 1; i < 15; i++) {
      tapAnswer(right());
      wait(400);
    }
    expect(screen.getByText('14 / 15')).toBeInTheDocument();
    expect(screen.getByText('Notes to work on')).toBeInTheDocument();
    const p = appStore.getState().progress;
    expect(Object.values(p.items).reduce((n, x) => n + x.seen, 0)).toBe(15);
  });

  it('Coaching cheers 5 in a row', () => {
    renderGame('coach');
    start();
    for (let i = 0; i < 5; i++) {
      tapAnswer(right());
      if (i < 4) wait(400);
    }
    expect(screen.getByText('5 in a row!')).toBeInTheDocument();
  });

  it('hiding the page pauses Race; the clock does not run; Resume continues', () => {
    renderGame('race');
    start();
    wait(10_000);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.getByText('Paused')).toBeInTheDocument();
    wait(120_000);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Resume' })));
    expect(screen.getByText('0:50')).toBeInTheDocument();
  });

  it('Quit in Race asks first, then leaves without saving', () => {
    renderGame('race');
    start();
    tapAnswer(right());
    wait(400);
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Quit' })));
    expect(screen.getByRole('dialog', { name: 'Leave the game?' })).toBeInTheDocument();
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Leave' })));
    expect(screen.getByTestId('where')).toHaveTextContent('/games');
    expect(readBest('race:low:tap')).toBeNull();
    expect(appStore.getState().progress.xpTotal).toBe(0);
  });

  it('Quit in Coaching leaves at once and keeps what was answered', () => {
    renderGame('coach');
    start();
    tapAnswer(right());
    wait(400);
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Quit' })));
    expect(screen.getByTestId('where')).toHaveTextContent('/games');
    expect(appStore.getState().progress.xpTotal).toBe(1);
  });

  it('the question is announced; the clock is not in the live region', () => {
    renderGame('race');
    start();
    const live = document.querySelector('[aria-live="polite"]')!;
    expect(live.textContent).toMatch(/Find|Which note|string/i);
    expect(live.textContent).not.toMatch(/\d:\d\d/);
  });

  it('the Quit dialog pauses the clock; Keep playing resumes it', () => {
    renderGame('race');
    start();
    wait(10_000);
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Quit' })));
    wait(120_000);
    expect(screen.queryByText('Game over')).toBeNull();
    act(() => void fireEvent.click(screen.getByRole('button', { name: 'Keep playing' })));
    expect(screen.getByText('0:50')).toBeInTheDocument();
  });

  it('Coaching: the hint during a fix is announced', () => {
    renderGame('coach');
    start();
    const first = right();
    tapAnswer(wrongOf(first));
    const live = document.querySelector('[aria-live="polite"]')!;
    const hint = document.querySelector('.game__hint');
    expect(hint).not.toBeNull();
    expect(live.textContent).toContain(hint!.textContent);
  });
});
