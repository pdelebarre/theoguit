import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAccount } from '../../src/account/useAccount';
import type { SyncService, SyncStatus } from '../../src/account/sync';
import type { AccountUser } from '../../src/account/api';

function fakeService() {
  let status: SyncStatus = 'idle';
  let user: AccountUser | null = null;
  const subs = new Set<() => void>();
  const svc = {
    status: () => status,
    user: () => user,
    lastSyncedAt: () => (status === 'synced' ? '2026-06-10T10:00:00.000Z' : null),
    subscribe: (cb: () => void) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
  } as unknown as SyncService;
  const set = (s: SyncStatus, u: AccountUser | null) => {
    status = s;
    user = u;
    for (const cb of subs) cb();
  };
  return { svc, set, subs };
}

describe('useAccount', () => {
  it('unconfigured: no service, idle, never loads', () => {
    let loads = 0;
    const load = () => { loads++; return Promise.resolve(null); };
    const { result } = renderHook(() => useAccount(load, false));
    expect(result.current).toEqual({ configured: false, user: null, status: 'idle', lastSyncedAt: null, service: null });
    expect(loads).toBe(0);
  });

  it('configured: follows the service state and unsubscribes on unmount', async () => {
    const f = fakeService();
    const load = () => Promise.resolve(f.svc);
    const { result, unmount } = renderHook(() => useAccount(load, true));
    await waitFor(() => expect(result.current.service).toBe(f.svc));
    act(() => f.set('synced', { id: 'A', email: 'a@example.com' }));
    expect(result.current.user?.id).toBe('A');
    expect(result.current.status).toBe('synced');
    expect(result.current.lastSyncedAt).toBe('2026-06-10T10:00:00.000Z');
    unmount();
    expect(f.subs.size).toBe(0);
  });
});
