import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { initI18n } from '../src/i18n';
import { initialState } from '../src/game/progress';
import { appStore } from '../src/store/appStore';

describe('App', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  it('renders the root element with the home route', () => {
    const p = initialState('en');
    appStore.setState({ progress: { ...p, settings: { ...p.settings, onboarded: true } } });
    render(<App />);
    expect(screen.getByTestId('app-root')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });
});
