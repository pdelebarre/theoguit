import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import { initI18n } from '../../src/i18n';
import { AppShell } from '../../src/ui/AppShell';
import { appStore } from '../../src/store/appStore';

describe('AppShell', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(() => {
    document.documentElement.removeAttribute('data-theme');
    act(() => appStore.getState().setSettings({ locale: 'en', theme: 'system' }));
  });

  it('shows streak, xp and a settings link', () => {
    render(<AppShell>content</AppShell>);
    expect(screen.getByText('Streak: 0 days')).toBeInTheDocument();
    expect(screen.getByText('0 XP in total')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('applies theme to the document element, removing it for system', () => {
    render(<AppShell>x</AppShell>);
    act(() => appStore.getState().setSettings({ theme: 'dark' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    act(() => appStore.getState().setSettings({ theme: 'system' }));
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('keeps i18n language in sync with settings.locale', async () => {
    render(<AppShell>x</AppShell>);
    await act(async () => appStore.getState().setSettings({ locale: 'fr' }));
    expect(i18n.language).toBe('fr');
    expect(screen.getByRole('link', { name: 'Réglages' })).toBeInTheDocument();
    await act(async () => appStore.getState().setSettings({ locale: 'en' }));
  });
});
