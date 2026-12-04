import { act, fireEvent, render, screen, within } from '@testing-library/react';
import i18n from 'i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initI18n } from '../../../src/i18n';
import { initialState } from '../../../src/game/progress';
import { appStore } from '../../../src/store/appStore';
import { ACHIEVEMENTS } from '../../../src/game/achievements';
import { AppShell } from '../../../src/ui/AppShell';
import { AboutScreen } from '../../../src/ui/screens/AboutScreen';
import { AchievementsScreen } from '../../../src/ui/screens/AchievementsScreen';
import { SettingsScreen } from '../../../src/ui/screens/SettingsScreen';
import { AudioProvider, createSilentEngine } from '../../../src/audio/engine';

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="/achievements" element={<AchievementsScreen />} />
        <Route path="/about" element={<AboutScreen />} />
        <Route path="*" element={<h1>OTHER</h1>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
}
const reset = () => act(() => appStore.setState({ progress: initialState('en') }));

describe('Settings', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(async () => {
    reset();
    await act(() => i18n.changeLanguage('en'));
  });

  it('changing naming to german shows the preview C D E F G A H', () => {
    renderAt('/settings');
    const german = screen.getByRole('radio', { name: /German/ });
    expect(within(german).getByText('C D E F G A H')).toBeInTheDocument();
    fireEvent.click(german);
    expect(appStore.getState().progress.settings.naming).toBe('german');
    expect(german).toHaveAttribute('aria-checked', 'true');
  });

  it('changes language, goal, theme and sound', async () => {
    renderAt('/settings');
    fireEvent.click(screen.getByRole('radio', { name: /100 XP a day/ }));
    expect(appStore.getState().progress.settings.dailyGoalXp).toBe(100);
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(appStore.getState().progress.settings.theme).toBe('dark');
    fireEvent.click(screen.getByRole('switch', { name: 'Sound effects' }));
    expect(appStore.getState().progress.settings.soundOn).toBe(false);
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: 'Français' }));
    });
    expect(appStore.getState().progress.settings.locale).toBe('fr');
    await act(() => i18n.changeLanguage('en'));
  });

  it('retake placement navigates to /placement/theory', () => {
    renderAt('/settings');
    fireEvent.click(screen.getByRole('button', { name: 'Retake placement test' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/placement/theory');
  });

  it('reset asks for confirmation (Escape cancels), then restores initialState', () => {
    act(() => appStore.getState().setSettings({ naming: 'german', dailyGoalXp: 100 }));
    act(() => appStore.setState({ progress: { ...appStore.getState().progress, xpTotal: 300 } }));
    renderAt('/settings');
    fireEvent.click(screen.getByRole('button', { name: 'Reset progress' }));
    const dlg = screen.getByRole('dialog');
    expect(dlg).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(appStore.getState().progress.xpTotal).toBe(300);

    fireEvent.click(screen.getByRole('button', { name: 'Reset progress' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Yes, reset everything' }));
    const { resetAt, updatedAt, ...rest } = appStore.getState().progress;
    const { resetAt: _r, updatedAt: _u, ...fresh } = initialState('en');
    void [_r, _u];
    expect(rest).toEqual(fresh);
    expect(updatedAt).toBe(resetAt);
    expect(resetAt).not.toBe(new Date(0).toISOString());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('links to achievements and about', () => {
    renderAt('/settings');
    expect(screen.getByRole('link', { name: 'Achievements' })).toHaveAttribute('href', '/achievements');
    expect(screen.getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
    expect(screen.getByRole('link', { name: 'Set up the microphone again' })).toHaveAttribute('href', '/mic-setup?return=/settings');
  });
});

describe('Achievements', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  it('lists all achievements; earned show a date, unearned show the description', () => {
    act(() => appStore.setState({ progress: { ...initialState('en'), achievements: { 'first-lesson': '2026-03-04' } } }));
    renderAt('/achievements');
    expect(screen.getAllByRole('listitem')).toHaveLength(ACHIEVEMENTS.length);
    expect(screen.getByText('First steps')).toBeInTheDocument();
    expect(screen.getByText(/2026/)).toBeInTheDocument();
    expect(screen.getByText('Reach a 3-day streak.')).toBeInTheDocument();
    expect(screen.getAllByText('Locked')).toHaveLength(ACHIEVEMENTS.length - 1);
  });
});

describe('About', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  it('credits the sample set with a license link and shows the version', () => {
    renderAt('/about');
    expect(screen.getByText(/Nicholas Brosowsky/)).toBeInTheDocument();
    const lic = screen.getByRole('link', { name: /CC BY 3\.0/ });
    expect(lic).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/3.0/');
    expect(screen.getByText(/Version 0\.1\.0/)).toBeInTheDocument();
  });
});

describe('AppShell sound + link', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  it('applies setMuted from settings.soundOn and links without reload', () => {
    reset();
    const calls: boolean[] = [];
    const engine = { ...createSilentEngine(), setMuted: (m: boolean) => void calls.push(m) };
    render(
      <MemoryRouter>
        <AudioProvider engine={engine}>
          <AppShell>x</AppShell>
        </AudioProvider>
      </MemoryRouter>,
    );
    expect(calls.at(-1)).toBe(false);
    act(() => appStore.getState().setSettings({ soundOn: false }));
    expect(calls.at(-1)).toBe(true);
  });

  it('no tuner or metronome links: they live under Tools now; mic setup stays', () => {
    renderAt('/settings');
    expect(screen.queryByRole('link', { name: /tuner/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /metronome/i })).toBeNull();
    expect(screen.getByRole('link', { name: 'Set up the microphone again' })).toBeInTheDocument();
  });
});

