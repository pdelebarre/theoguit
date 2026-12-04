import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import { initI18n } from '../../src/i18n';
import { AppShell } from '../../src/ui/AppShell';
import { MemoryRouter, useNavigate } from 'react-router-dom';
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
    render(<MemoryRouter><AppShell>content</AppShell></MemoryRouter>);
    expect(screen.getByText('Streak: 0 days')).toBeInTheDocument();
    expect(screen.getByText('0 XP in total')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('applies theme to the document element, removing it for system', () => {
    render(<MemoryRouter><AppShell>x</AppShell></MemoryRouter>);
    act(() => appStore.getState().setSettings({ theme: 'dark' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    act(() => appStore.getState().setSettings({ theme: 'system' }));
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('keeps i18n language in sync with settings.locale', async () => {
    render(<MemoryRouter><AppShell>x</AppShell></MemoryRouter>);
    await act(async () => appStore.getState().setSettings({ locale: 'fr' }));
    expect(i18n.language).toBe('fr');
    expect(screen.getByRole('link', { name: 'Réglages' })).toBeInTheDocument();
    await act(async () => appStore.getState().setSettings({ locale: 'en' }));
  });

  it('Tools button opens a sheet with the tuner and the metronome; Escape and Close dismiss it', () => {
    render(<MemoryRouter><AppShell>x</AppShell></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    const sheet = screen.getByRole('dialog', { name: 'Tools' });
    expect(screen.getByRole('link', { name: /Tuner/ })).toHaveAttribute('href', '/tuner');
    expect(screen.getByRole('link', { name: /Metronome/ })).toHaveAttribute('href', '/metronome');
    expect(screen.getByRole('link', { name: /Tuner/ })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(sheet).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('choosing a tool closes the sheet', () => {
    render(<MemoryRouter><AppShell>x</AppShell></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    fireEvent.click(screen.getByRole('link', { name: /Metronome/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('no Tools button during lessons (leaving would lose the lesson); the gear stays', () => {
    for (const path of ['/lesson/T1-1', '/review', '/testout/T1', '/placement/theory', '/onboarding']) {
      const v = render(<MemoryRouter initialEntries={[path]}><AppShell>x</AppShell></MemoryRouter>);
      expect(screen.queryByRole('button', { name: 'Tools' })).toBeNull();
      expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();
      v.unmount();
    }
  });

  it('any navigation (the phone Back too) closes the sheet', () => {
    let go: (to: string) => void = () => undefined;
    function Nav() {
      const n = useNavigate();
      go = (to) => n(to);
      return null;
    }
    render(<MemoryRouter initialEntries={['/settings']}><AppShell><Nav /></AppShell></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    expect(screen.getByRole('button', { name: 'Tools' })).toHaveAttribute('aria-expanded', 'true');
    act(() => go('/'));
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => go('/lesson/T1-1'));
    act(() => go('/'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('on a tool opened from a lesson, the sheet keeps the way back', () => {
    render(<MemoryRouter initialEntries={['/tuner?return=%2Flesson%2FG3-1']}><AppShell>x</AppShell></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    expect(screen.getByRole('link', { name: /Metronome/ })).toHaveAttribute('href', '/metronome?return=%2Flesson%2FG3-1');
  });
});

