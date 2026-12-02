import type { StoreApi } from 'zustand';
import { mergeProgress } from '../game/merge';
import { initialState } from '../game/progress';
import type { ProgressState } from '../game/progress';
import { appStore } from '../store/appStore';
import type { AppState } from '../store/appStore';
import { LocalProgressStore } from '../store/progressStore';
import { AccountError, getAccountApi } from './api';
import type { AccountApi, AccountUser } from './api';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncService {
  /** Resolve the current user and, if signed in, pull + merge + push. Never rejects. */
  start(): Promise<void>;
  /** Pull, merge and push now (if signed in and online). Never rejects; see status(). */
  syncNow(): Promise<void>;
  /** Apply the ownership rules (spec 5.3b) for `user`, then pull/merge/push. Never rejects. */
  onSignedIn(user: AccountUser): Promise<void>;
  /** Sign out; local progress stays on the device as guest data (ownerId null). */
  signOut(): Promise<void>;
  /** Delete the account (online only); local progress stays as guest data. */
  deleteAccount(): Promise<void>;
  /**
   * After "Reset progress" while signed in: make the local state the account's
   * state, pushing it WITHOUT pulling/merging (so the old progress is not merged
   * back). Survives going offline: the replace is retried on the next sync.
   */
  replaceRemoteWithLocal(): Promise<void>;
  status(): SyncStatus;
  lastSyncedAt(): string | null;
  user(): AccountUser | null;
  subscribe(cb: () => void): () => void;
  /** Remove all listeners and timers. */
  stop(): void;
}

export interface SyncOptions {
  debounceMs?: number;
  storage?: Storage;
  online?: () => boolean;
}

const DIRTY_KEY = 'theoguit.sync.dirty';
const REPLACE_KEY = 'theoguit.sync.replace';
const LAST_SYNCED_KEY = 'theoguit.sync.lastSyncedAt';
const BACKUP_PREFIX = 'theoguit.progress.backup-';

const validator = new LocalProgressStore();
/** JSON with object keys sorted, so equal states compare equal whatever their key order. */
function canonical(x: unknown): string {
  return JSON.stringify(x, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

function defaultStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createSyncService(
  api: AccountApi,
  store: StoreApi<AppState>,
  opts: SyncOptions = {},
): SyncService {
  const debounceMs = opts.debounceMs ?? 1500;
  const online = opts.online ?? (() => navigator.onLine);
  const storage = opts.storage ?? defaultStorage();

  const get = (k: string): string | null => {
    try {
      return storage?.getItem(k) ?? null;
    } catch {
      return null;
    }
  };
  const put = (k: string, v: string | null): void => {
    try {
      if (v === null) storage?.removeItem(k);
      else storage?.setItem(k, v);
    } catch {
      /* private mode / quota: flags stay best-effort */
    }
  };

  let user: AccountUser | null = null;
  let status: SyncStatus = 'idle';
  let lastSynced = get(LAST_SYNCED_KEY);
  /** Bumped on every progress change not made by this service. */
  let changeSeq = 0;
  /** Bumped when an in-flight sync must not apply its result (reset, account switch, sign-out). */
  let generation = 0;
  let applying = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let chain: Promise<void> = Promise.resolve();
  let listening = false;
  const cleanups: (() => void)[] = [];
  const listeners = new Set<() => void>();

  const notify = () => {
    for (const cb of [...listeners]) {
      try {
        cb();
      } catch (e) {
        console.warn('sync listener failed', e);
      }
    }
  };
  const setStatus = (s: SyncStatus) => {
    if (s !== status) {
      status = s;
      notify();
    }
  };
  const cancelTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  /** Write progress on behalf of the service: not a user change, so not dirty. */
  const apply = (p: ProgressState) => {
    applying = true;
    try {
      store.getState().replaceProgress(p);
    } finally {
      applying = false;
    }
  };

  /** Serialise sync work so pulls/merges/pushes never interleave. */
  const enqueue = (fn: () => Promise<void>): Promise<void> => {
    const p = chain.then(fn);
    chain = p.catch(() => undefined);
    return p;
  };

  const backupLocal = (local: ProgressState, owner: string) => {
    const key = BACKUP_PREFIX + owner;
    let prev: ProgressState | null = null;
    const text = get(key);
    if (text !== null) {
      try {
        prev = validator.migrate(JSON.parse(text));
      } catch {
        prev = null;
      }
    }
    // An older backup of the same owner is merged in, never discarded.
    put(key, JSON.stringify(prev ? mergeProgress(local, prev) : local));
  };

  const markSynced = (seq: number) => {
    if (changeSeq === seq) put(DIRTY_KEY, null);
    lastSynced = new Date().toISOString();
    put(LAST_SYNCED_KEY, lastSynced);
    status = 'synced';
    notify();
  };

  async function syncOnce(): Promise<void> {
    const u = user;
    if (!u) {
      setStatus('idle');
      return;
    }
    if (!online()) {
      setStatus('offline');
      return;
    }
    const gen = generation;
    setStatus('syncing');
    try {
      const replaceFor = get(REPLACE_KEY);
      if (replaceFor !== null && replaceFor !== u.id) put(REPLACE_KEY, null);

      if (replaceFor === u.id && store.getState().progress.ownerId === u.id) {
        // Pending "replace remote with local" (after a reset): push without pulling.
        const seq = changeSeq;
        await api.pushProgress(store.getState().progress);
        if (gen !== generation) return;
        put(REPLACE_KEY, null);
        markSynced(seq);
        return;
      }

      const raw = await api.fetchProgress();
      if (gen !== generation || user?.id !== u.id) return;
      let remote: ProgressState | null = null;
      if (raw) {
        remote = validator.migrate(raw.state);
        if (!remote) console.warn('sync: ignoring invalid remote progress');
      }

      const seq = changeSeq;
      const local = store.getState().progress;
      let next: ProgressState;
      if (local.ownerId === null || local.ownerId === u.id) {
        const owned: ProgressState = { ...local, ownerId: u.id };
        next = remote ? mergeProgress(owned, remote) : owned;
      } else {
        // Another account's progress: keep it aside, never merge across accounts.
        backupLocal(local, local.ownerId);
        next = remote
          ? { ...remote, ownerId: u.id }
          : { ...initialState(local.settings.locale), ownerId: u.id };
      }
      if (!same(next, local)) apply(next);
      if (!remote || !same(next, remote)) await api.pushProgress(next);
      if (gen !== generation) return;
      markSynced(seq);
    } catch (e) {
      if (gen !== generation) return;
      console.warn('sync failed', e);
      setStatus('error');
    }
  }

  const scheduleSync = () => {
    cancelTimer();
    timer = setTimeout(() => {
      timer = null;
      void enqueue(syncOnce);
    }, debounceMs);
  };

  const syncNow = (): Promise<void> => {
    cancelTimer();
    return enqueue(syncOnce);
  };

  const onSignedIn = (u: AccountUser): Promise<void> => {
    listen();
    if (user?.id !== u.id) generation++;
    user = u;
    notify();
    return syncNow();
  };

  /** Auth state seen from outside (session restore, magic link, expiry). */
  const handleAuth = (u: AccountUser | null) => {
    if (u) {
      if (user?.id !== u.id) void onSignedIn(u);
      return;
    }
    if (user) {
      // Session ended elsewhere: stop syncing; local ownerId is kept so a
      // different account signing in next does not merge into this one's data.
      generation++;
      cancelTimer();
      user = null;
      status = 'idle';
      notify();
    }
  };

  function listen() {
    if (listening) return;
    listening = true;
    cleanups.push(
      store.subscribe((s, prev) => {
        if (applying || s.progress === prev.progress) return;
        changeSeq++;
        if (!user) return;
        put(DIRTY_KEY, '1');
        scheduleSync();
      }),
    );
    if (typeof window !== 'undefined') {
      const onOnline = () => {
        if (user) void syncNow();
      };
      window.addEventListener('online', onOnline);
      cleanups.push(() => window.removeEventListener('online', onOnline));
    }
  }

  const clearOwnership = () => {
    generation++;
    cancelTimer();
    user = null;
    put(DIRTY_KEY, null);
    put(REPLACE_KEY, null);
    const cur = store.getState().progress;
    if (cur.ownerId !== null) apply({ ...cur, ownerId: null });
    status = 'idle';
    notify();
  };

  return {
    async start() {
      listen();
      try {
        try {
          cleanups.push(api.onChange(handleAuth));
        } catch (e) {
          console.warn('sync: auth listener failed', e);
        }
        const u = await api.currentUser();
        if (u) {
          if (user?.id !== u.id) await onSignedIn(u);
        } else if (!user) {
          setStatus('idle');
        }
      } catch (e) {
        console.warn('sync start failed', e);
        setStatus('error');
      }
    },

    syncNow,
    onSignedIn,

    async signOut() {
      await api.signOut();
      clearOwnership();
    },

    async deleteAccount() {
      if (!online()) throw new AccountError('network');
      await api.deleteAccount();
      clearOwnership();
      try {
        await api.signOut();
      } catch {
        /* the account is gone; the local session is cleared regardless */
      }
    },

    replaceRemoteWithLocal() {
      const u = user;
      if (!u) return Promise.resolve();
      generation++; // an in-flight sync must not merge the old progress back
      cancelTimer();
      put(REPLACE_KEY, u.id);
      put(DIRTY_KEY, '1');
      const cur = store.getState().progress;
      if (cur.ownerId !== u.id) apply({ ...cur, ownerId: u.id });
      return enqueue(syncOnce);
    },

    status: () => status,
    lastSyncedAt: () => lastSynced,
    user: () => user,

    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    stop() {
      cancelTimer();
      for (const c of cleanups.splice(0)) c();
      listening = false;
      listeners.clear();
    },
  };
}

let memo: Promise<SyncService | null> | null = null;

/** The app-wide sync service; null when accounts are not configured or the client failed to load. */
export function getSyncService(): Promise<SyncService | null> {
  memo ??= getAccountApi()
    .then((api) => (api ? createSyncService(api, appStore) : null))
    .catch((e: unknown) => {
      console.warn('accounts unavailable', e);
      memo = null;
      return null;
    });
  return memo;
}

/** Start the app-wide sync service if accounts are configured; never rejects. */
export async function startSync(): Promise<void> {
  try {
    const svc = await getSyncService();
    await svc?.start();
  } catch (e) {
    console.warn('sync start failed', e);
  }
}
