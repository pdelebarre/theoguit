import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '../../../src/i18n';
import { initialState } from '../../../src/game/progress';
import { appStore } from '../../../src/store/appStore';
import { AccountError } from '../../../src/account/api';
import type { AccountApi, AccountUser } from '../../../src/account/api';
import type { SyncService, SyncStatus } from '../../../src/account/sync';
import { AccountSection } from '../../../src/ui/account/AccountSection';
import { SettingsScreen } from '../../../src/ui/screens/SettingsScreen';
import { EndScreen } from '../../../src/ui/lesson/EndScreen';

function fakeService(initial: AccountUser | null = null, status: SyncStatus = 'synced') {
  let user = initial;
  let st = status;
  const subs = new Set<() => void>();
  const notify = () => subs.forEach((f) => f());
  const svc = {
    start: vi.fn(),
    syncNow: vi.fn(async () => undefined),
    onSignedIn: vi.fn(async (u: AccountUser) => {
      user = u;
      notify();
    }),
    signOut: vi.fn(async () => {
      user = null;
      notify();
    }),
    deleteAccount: vi.fn(async () => undefined),
    replaceRemoteWithLocal: vi.fn(async () => undefined),
    status: () => st,
    lastSyncedAt: () => new Date().toISOString(),
    user: () => user,
    subscribe: (cb: () => void) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    stop: vi.fn(),
  };
  return Object.assign(svc, { setStatus: (s: SyncStatus) => { st = s; notify(); } }) as typeof svc & SyncService;
}
function fakeApi(over: Partial<AccountApi> = {}): AccountApi {
  return {
    sendCode: vi.fn(async () => undefined),
    verifyCode: vi.fn(async (email: string) => ({ id: 'u1', email })),
    ...over,
  } as unknown as AccountApi;
}
function renderSection(svc: SyncService | null, api: AccountApi, configured = true) {
  return render(<AccountSection load={async () => svc} configured={configured} loadApi={async () => api} />);
}

describe('AccountSection', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(() => act(() => appStore.setState({ progress: initialState('en') })));

  it('shows unavailable text when not configured', () => {
    renderSection(null, fakeApi(), false);
    expect(screen.getByText(/Accounts are unavailable/)).toBeInTheDocument();
  });

  it('sends a code, verifies it, calls onSignedIn and shows the signed-in view', async () => {
    const svc = fakeService();
    const api = fakeApi();
    renderSection(svc, api);
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeInTheDocument());
    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('autocomplete', 'email');
    fireEvent.change(email, { target: { value: 'a@b.co' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send me a code' }));
    const code = await screen.findByLabelText('6-digit code');
    expect(code).toHaveAttribute('inputmode', 'numeric');
    expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    expect(code).toHaveAttribute('pattern', '\\d{6}');
    fireEvent.change(code, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/Signed in as a@b.co/)).toBeInTheDocument();
    expect(api.verifyCode).toHaveBeenCalledWith('a@b.co', '123456');
    expect(svc.onSignedIn).toHaveBeenCalledWith({ id: 'u1', email: 'a@b.co' });
  });

  it('shows a friendly message for an invalid code and can go back', async () => {
    const api = fakeApi({ verifyCode: vi.fn(async () => { throw new AccountError('invalid-code'); }) });
    renderSection(fakeService(), api);
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@b.co' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send me a code' }));
    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/wrong or has expired/);
    fireEvent.click(screen.getByRole('button', { name: 'Use another email' }));
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('exports progress as a dated JSON download', async () => {
    const svc = fakeService({ id: 'u1', email: 'a@b.co' });
    renderSection(svc, fakeApi());
    const create = vi.fn<(b: Blob) => string>(() => 'blob:x');
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toMatch(/^theoguit-progress-\d{4}-\d{2}-\d{2}\.json$/);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Download my data' }));
    expect(click).toHaveBeenCalled();
    const blob = create.mock.calls[0]![0];
    const json = JSON.parse(await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsText(blob); })) as Record<string, unknown>;
    expect(json.account).toEqual({ email: 'a@b.co' });
    expect(json.progress).toEqual(appStore.getState().progress);
    expect(typeof json.exportedAt).toBe('string');
    click.mockRestore();
  });

  it('asks for confirmation before deleting, then calls deleteAccount', async () => {
    const svc = fakeService({ id: 'u1', email: 'a@b.co' });
    renderSection(svc, fakeApi());
    fireEvent.click(await screen.findByRole('button', { name: 'Delete my account' }));
    expect(svc.deleteAccount).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete my account' }));
    await waitFor(() => expect(svc.deleteAccount).toHaveBeenCalled());
  });

  it('disables delete with a hint when offline', async () => {
    renderSection(fakeService({ id: 'u1', email: 'a@b.co' }, 'offline'), fakeApi());
    expect(await screen.findByRole('button', { name: 'Delete my account' })).toBeDisabled();
    expect(screen.getAllByText(/Will sync when online|Connect to the internet/).length).toBe(2);
  });

  it('error status offers retry and sign out works', async () => {
    const svc = fakeService({ id: 'u1', email: 'a@b.co' }, 'error');
    renderSection(svc, fakeApi());
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(svc.syncNow).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(svc.signOut).toHaveBeenCalled());
  });
});

describe('EndScreen account hint', () => {
  const done = { mode: 'lesson', lessonId: 'a', skillIds: ['a'], total: 1, firstTry: 1, xp: { base: 10, bonus: 0, total: 10 }, newAchievements: [], streakIncreased: false };
  function renderEnd(svc: SyncService | null) {
    return render(
      <MemoryRouter initialEntries={[{ pathname: '/done', state: done }]}>
        <Routes>
          <Route path="/done" element={<EndScreen load={async () => svc} configured />} />
        </Routes>
      </MemoryRouter>,
    );
  }
  const skills = (n: number) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${i}`, { level: 1, lastPracticed: null }]));
  beforeAll(async () => {
    await initI18n('en');
  });
  beforeEach(() => {
    localStorage.clear();
  });
  const setSkills = (n: number) =>
    act(() => appStore.setState({ progress: { ...initialState('en'), skills: skills(n) as never } }));

  it('appears after 3 skills, once, and not after dismissal', async () => {
    setSkills(3);
    const first = renderEnd(fakeService());
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('link', { name: /Save your progress|free account/ })).toBeNull();
    expect(localStorage.getItem('theoguit.hint.account')).not.toBeNull();
    first.unmount();
    renderEnd(fakeService());
    await act(async () => undefined);
    expect(screen.queryByRole('link', { name: /free account/ })).toBeNull();
  });

  it('links to /settings#account, and is hidden with fewer than 3 skills or when signed in', async () => {
    setSkills(3);
    const r = renderEnd(fakeService());
    expect((await screen.findByRole('link', { name: /free account/ })).getAttribute('href')).toBe('/settings#account');
    r.unmount();
    setSkills(2);
    const r2 = renderEnd(fakeService());
    await act(async () => undefined);
    expect(screen.queryByRole('link', { name: /free account/ })).toBeNull();
    r2.unmount();
    setSkills(3);
    renderEnd(fakeService({ id: 'u', email: 'x@y.z' }));
    await act(async () => undefined);
    expect(screen.queryByRole('link', { name: /free account/ })).toBeNull();
  });
});

describe('Settings reset while signed in', () => {
  beforeAll(async () => {
    await initI18n('en');
  });
  it('calls replaceRemoteWithLocal synchronously right after resetProgress', async () => {
    const svc = fakeService({ id: 'u1', email: 'a@b.co' });
    const order: string[] = [];
    const reset = vi.spyOn(appStore.getState(), 'resetProgress').mockImplementation(() => { order.push('reset'); });
    svc.replaceRemoteWithLocal.mockImplementation(async () => { order.push('replace'); });
    render(
      <MemoryRouter>
        <SettingsScreen load={async () => svc} configured />
      </MemoryRouter>,
    );
    await screen.findByText(/Signed in as/);
    fireEvent.click(screen.getByRole('button', { name: 'Reset progress' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, reset everything' }));
    expect(order).toEqual(['reset', 'replace']);
    reset.mockRestore();
  });
});
