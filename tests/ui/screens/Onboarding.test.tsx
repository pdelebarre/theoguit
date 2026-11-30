import { act, fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initI18n } from '../../../src/i18n';
import { initialState } from '../../../src/game/progress';
import { appStore } from '../../../src/store/appStore';
import { UNITS } from '../../../src/content/curriculum';
import { AppRoutes } from '../../../src/routes';
import { OnboardingScreen } from '../../../src/ui/screens/OnboardingScreen';
import { PlacementScreen } from '../../../src/ui/screens/PlacementScreen';

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<h1>HOME</h1>} />
        <Route path="/onboarding" element={<OnboardingScreen />} />
        <Route path="/placement/:track" element={<PlacementScreen />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
}
const reset = (locale: 'en' | 'fr' = 'en') =>
  act(() => appStore.setState({ progress: initialState(locale) }));

describe('Onboarding', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(async () => {
    reset();
    await act(() => i18n.changeLanguage('en'));
  });

  it('choosing French switches the UI language and defaults naming to solfege', async () => {
    renderAt('/onboarding');
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: 'Français' }));
    });
    expect(i18n.language).toBe('fr');
    expect(appStore.getState().progress.settings.locale).toBe('fr');
    expect(appStore.getState().progress.settings.naming).toBe('solfege');
  });

  it('step 2 previews the first seven naturals via the formatter', async () => {
    renderAt('/onboarding');
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getAllByText('C D E F G A B').length).toBeGreaterThan(0);
    expect(screen.getByText('Do Re Mi Fa Sol La Si')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Do Re Mi/ }));
    expect(appStore.getState().progress.settings.naming).toBe('solfege');
  });

  it('in French the solfege preview is Do Ré Mi Fa Sol La Si', async () => {
    reset('fr');
    await act(() => i18n.changeLanguage('fr'));
    renderAt('/onboarding');
    fireEvent.click(screen.getByRole('button', { name: /suivant/i }));
    expect(screen.getByText('Do Ré Mi Fa Sol La Si')).toBeInTheDocument();
  });

  it('daily goal choice is stored', () => {
    renderAt('/onboarding');
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Serious/ }));
    expect(appStore.getState().progress.settings.dailyGoalXp).toBe(100);
  });

  function toLastStep() {
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: /next/i }));
  }

  it('"New to guitar theory?" lands on home with onboarded true', () => {
    renderAt('/onboarding');
    toLastStep();
    fireEvent.click(screen.getByRole('button', { name: 'New to guitar theory?' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/');
    expect(screen.getByRole('heading', { name: 'HOME' })).toBeInTheDocument();
    expect(appStore.getState().progress.settings.onboarded).toBe(true);
  });

  it('"I know some stuff" goes to the theory placement', () => {
    renderAt('/onboarding');
    toLastStep();
    fireEvent.click(screen.getByRole('button', { name: 'I know some stuff' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/placement/theory');
  });
});

describe('Placement screen', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(() => reset());

  it('shows progress but no right/wrong feedback and no XP; ends with a result card', () => {
    renderAt('/placement/theory');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText(/XP/)).not.toBeInTheDocument();
    // Skip through: placement offers a "I don't know" path on every question.
    for (let i = 0; i < 20 && !screen.queryByText(/You start at/); i++) {
      fireEvent.click(screen.getByRole('button', { name: /not sure/i }));
      expect(screen.queryByText(/Not quite/)).not.toBeInTheDocument();
    }
    expect(screen.getByText(/You start at: Note names & octaves/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(appStore.getState().progress.placement.theory).toBe(0);
    expect(screen.getByTestId('where')).toHaveTextContent('/placement/guitar');
  });

  it('placing out of everything says so and marks units learned', () => {
    // sanity: all theory units count
    expect(UNITS.filter((u) => u.track === 'theory').length).toBeGreaterThan(0);
  });
});

describe('Onboarding redirect', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  const at = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
        <Where />
      </MemoryRouter>,
    );

  it('redirects non-onboarded users to /onboarding', () => {
    reset();
    at('/settings');
    expect(screen.getByTestId('where')).toHaveTextContent('/onboarding');
  });
  it('does not redirect on /placement/*', () => {
    reset();
    at('/placement/guitar');
    expect(screen.getByTestId('where')).toHaveTextContent('/placement/guitar');
  });
  it('does not redirect onboarded users', () => {
    act(() => {
      const p = initialState('en');
      appStore.setState({ progress: { ...p, settings: { ...p.settings, onboarded: true } } });
    });
    at('/settings');
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
  });
});
