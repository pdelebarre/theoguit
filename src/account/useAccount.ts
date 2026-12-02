import { useEffect, useReducer, useState } from 'react';
import { accountsConfigured } from './api';
import type { AccountUser } from './api';
import { getSyncService } from './sync';
import type { SyncService, SyncStatus } from './sync';

export interface AccountView {
  configured: boolean;
  user: AccountUser | null;
  status: SyncStatus;
  lastSyncedAt: string | null;
  /** null while loading, or when accounts are unavailable. */
  service: SyncService | null;
}

/**
 * Account + sync state for the UI. `load` is injectable for tests; by default
 * the app-wide service (lazy, so the Supabase client stays out of the entry chunk).
 */
export function useAccount(
  load: () => Promise<SyncService | null> = getSyncService,
  configured: boolean = accountsConfigured(),
): AccountView {
  const [service, setService] = useState<SyncService | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    if (!configured) return;
    let alive = true;
    load()
      .then((s) => {
        if (alive) setService(s);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [configured, load]);

  useEffect(() => (service ? service.subscribe(rerender) : undefined), [service]);

  return {
    configured,
    user: service?.user() ?? null,
    status: service?.status() ?? 'idle',
    lastSyncedAt: service?.lastSyncedAt() ?? null,
    service,
  };
}
