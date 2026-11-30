import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { initI18n } from '../../../src/i18n';
import { HomeScreen } from '../../../src/ui/screens/HomeScreen';
import { appStore } from '../../../src/store/appStore';
import { initialState, localDay } from '../../../src/game/progress';
import type { ProgressState } from '../../../src/game/progress';

const today = localDay(new Date());
const longAgo = '2020-01-01';

function setProgress(patch: Partial<ProgressState>) {
  act(() => appStore.setState({ progress: { ...initialState('en'), ...patch } }));
}
function renderHome() {
  return render(
    <MemoryRouter>
      <HomeScreen />
    </MemoryRouter>,
  );
}

describe('HomeScreen', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(() => {
    sessionStorage.clear();
    setProgress({});
  });

  it('fresh state: T1-1 available, T1-2 locked', () => {
    renderHome();
    const first = screen.getByRole('link', { name: /The musical alphabet/ });
    expect(first).toHaveAttribute('href', '/lesson/T1-1');
    expect(within(first).getByText('Start')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Sharps and flats/ })).toBeNull();
    expect(screen.getByText('Sharps and flats').closest('[data-status]')).toHaveAttribute('data-status', 'locked');
    expect(screen.getAllByText('Start')).toHaveLength(1);
  });

  it('shows medal with text label for done lessons', () => {
    setProgress({ skills: { 'T1-1': { level: 3, lastPracticed: today, intervalDays: 7, lowReviews: 0 } } });
    renderHome();
    expect(screen.getByLabelText('Gold')).toBeInTheDocument();
  });

  it('a decayed lesson fades its disc only; the title keeps full contrast', () => {
    setProgress({ skills: { 'T1-1': { level: 1, lastPracticed: longAgo, intervalDays: 1, lowReviews: 0 } } });
    renderHome();
    const link = screen.getByRole('link', { name: /The musical alphabet/ });
    expect(link.style.opacity).toBe('');
    expect((link.querySelector('.node__title') as HTMLElement).style.opacity).toBe('');
    expect(Number((link.querySelector('.node__disc') as HTMLElement).style.opacity)).toBeCloseTo(0.3, 5);
  });

  it('review button disabled with message when nothing decayed', () => {
    renderHome();
    expect(screen.getByText('Nothing to review — nice!')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Review/ })).toBeNull();
  });

  it('review shows count of decayed skills and links to /review', () => {
    setProgress({ skills: { 'T1-1': { level: 1, lastPracticed: longAgo, intervalDays: 1, lowReviews: 0 } } });
    renderHome();
    const link = screen.getByRole('link', { name: /Review/ });
    expect(link).toHaveAttribute('href', '/review');
    expect(link).toHaveTextContent('1');
  });

  it('go-back banner lists skills needing it', () => {
    setProgress({ skills: { 'T1-1': { level: 1, lastPracticed: today, intervalDays: 1, lowReviews: 2 } } });
    renderHome();
    const banner = screen.getByRole('region', { name: 'Worth another look' });
    expect(within(banner).getByRole('link', { name: /The musical alphabet/ })).toHaveAttribute('href', '/lesson/T1-1');
  });

  it('tab switch shows G1 and is remembered', () => {
    renderHome();
    expect(screen.queryByText('Strings & frets')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Guitar' }));
    expect(screen.getByText('Strings & frets')).toBeInTheDocument();
    expect(sessionStorage.getItem('theoguit.homeTab')).toBe('guitar');
  });

  it('restores tab from sessionStorage', () => {
    sessionStorage.setItem('theoguit.homeTab', 'guitar');
    renderHome();
    expect(screen.getByRole('tab', { name: 'Guitar' })).toHaveAttribute('aria-selected', 'true');
  });

  it('unit header has a test-out link', () => {
    renderHome();
    expect(screen.getAllByRole('link', { name: /Test out/ })[0]).toHaveAttribute('href', '/testout/T1');
  });

  it('soft prereq badge links to the missing unit', () => {
    renderHome();
    fireEvent.click(screen.getByRole('tab', { name: 'Guitar' }));
    const badge = screen.getAllByRole('link', { name: /Learn the idea first/ })[0]!;
    expect(badge).toHaveAttribute('href', '/#unit-T1');
  });

  it('daily goal ring exposes progress', () => {
    setProgress({ xpByDay: { [today]: 20 } });
    renderHome();
    expect(screen.getByRole('progressbar', { name: /20 \/ 50 XP/ })).toBeInTheDocument();
  });
});
