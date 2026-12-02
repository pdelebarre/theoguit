import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSyncService } from '../../src/account/sync';
import type { SyncService } from '../../src/account/sync';
import { AccountError } from '../../src/account/api';
import type { AccountApi, AccountUser, RemoteProgress } from '../../src/account/api';
import { createAppStore } from '../../src/store/appStore';
import type { AppState } from '../../src/store/appStore';
import type { ProgressStore } from '../../src/store/progressStore';
import { initialState } from '../../src/game/progress';
import type { ProgressState } from '../../src/game/progress';
import type { Unit } from '../../src/content/types';
import type { StoreApi } from 'zustand';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

class MemStore implements ProgressStore {
  constructor(public initial: ProgressState | null = null) {}
  load() { return this.initial; }
  save() { /* in memory only */ }
  clear() { /* nothing */ }
}

class MemStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
}

class FakeApi implements AccountApi {
  user: AccountUser | null = null;
  remote: RemoteProgress | null = null;
  pushes: ProgressState[] = [];
  fetches = 0;
  failPush = false;
  failFetch = false;
  /** When set, pushProgress waits for this before completing. */
  pushGate: Promise<void> | null = null;
  /** When set, fetchProgress waits for this before answering. */
  fetchGate: Promise<void> | null = null;
  signOutCalls = 0;
  deleteCalls = 0;
  listeners = new Set<(u: AccountUser | null) => void>();

  sendCode = vi.fn(async () => undefined);
  verifyCode = vi.fn(async () => this.user as AccountUser);
  async currentUser() { return this.user; }
  onChange(cb: (u: AccountUser | null) => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  emit(u: AccountUser | null) { this.user = u; for (const cb of this.listeners) cb(u); }
  async signOut() { this.signOutCalls++; this.user = null; }
  async fetchProgress() {
    this.fetches++;
    const snapshot = this.remote ? clone(this.remote) : null;
    if (this.fetchGate) {
      await this.fetchGate;
      if (this.failFetch) throw new AccountError('network');
      return snapshot;
    }
    if (this.failFetch) throw new AccountError('network');
    return this.remote ? clone(this.remote) : null;
  }
  async pushProgress(s: ProgressState) {
    if (this.pushGate) await this.pushGate;
    if (this.failPush) throw new AccountError('network');
    this.pushes.push(clone(s));
    this.remote = { state: clone(s), updatedAt: new Date().toISOString() };
  }
  async deleteAccount() { this.deleteCalls++; this.remote = null; }
}

const UNITS: Unit[] = [
  { id: 'u1', track: 'theory', level: 1, titleKey: 'u1', lessons: [{ id: 'u1-a', unitId: 'u1', templates: [] }] },
];
const NOW = new Date(2026, 5, 10, 12);
const A: AccountUser = { id: 'A', email: 'a@example.com' };
const B: AccountUser = { id: 'B', email: 'b@example.com' };

function progress(over: Partial<ProgressState>): ProgressState {
  return { ...initialState('en'), ...over };
}

const lesson = (store: StoreApi<AppState>) =>
  store.getState().finishLesson({
    lessonId: 'u1-a',
    mode: 'lesson',
    results: Array.from({ length: 5 }, (_, i) => ({ itemId: `i${i}`, skillId: 'u1-a', firstTry: true })),
  });

let isOnline = true;
let api: FakeApi;
let storage: MemStorage;
let services: SyncService[] = [];

function setup(local: ProgressState | null, opts: { debounceMs?: number } = {}) {
  const store = createAppStore(new MemStore(local), () => NOW, () => UNITS);
  const svc = createSyncService(api, store, { storage, online: () => isOnline, debounceMs: opts.debounceMs });
  services.push(svc);
  return { store, svc };
}

/** Let pending promise callbacks run (works with fake timers). */
async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  isOnline = true;
  api = new FakeApi();
  storage = new MemStorage();
  services = [];
});

afterEach(() => {
  for (const s of services) s.stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('SyncService', () => {
  it('guest local + remote: merges, saves locally, sets ownerId and pushes', async () => {
    api.user = A;
    api.remote = {
      state: progress({ xpTotal: 100, xpByDay: { '2026-06-01': 100 }, ownerId: 'A', updatedAt: '2026-06-01T00:00:00.000Z' }),
      updatedAt: '2026-06-01T00:00:00.000Z',
    };
    const { store, svc } = setup(progress({ xpTotal: 30, xpByDay: { '2026-06-09': 30 } }));
    await svc.start();
    const p = store.getState().progress;
    expect(p.ownerId).toBe('A');
    expect(p.xpTotal).toBe(100);
    expect(p.xpByDay).toEqual({ '2026-06-01': 100, '2026-06-09': 30 });
    expect(api.pushes).toHaveLength(1);
    expect(api.pushes[0]).toEqual(p);
    expect(svc.status()).toBe('synced');
    expect(svc.lastSyncedAt()).toBe(NOW.toISOString());
    expect(storage.getItem('theoguit.sync.dirty')).not.toBe('1');
  });

  it('does not loop: its own writes schedule no further push', async () => {
    api.user = A;
    api.remote = { state: progress({ xpTotal: 100, ownerId: 'A' }), updatedAt: 'x' };
    const { svc } = setup(progress({ xpTotal: 30, xpByDay: { '2026-06-09': 30 } }));
    await svc.start();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(api.pushes).toHaveLength(1);
    expect(api.fetches).toBe(1);
  });

  it('skips the push when the merged state equals the remote', async () => {
    const same = progress({ xpTotal: 40, ownerId: 'A' });
    api.user = A;
    api.remote = { state: clone(same), updatedAt: 'x' };
    const { svc } = setup(clone(same));
    await svc.start();
    expect(api.pushes).toHaveLength(0);
    expect(svc.status()).toBe('synced');
  });

  it('other owner: backs up A, replaces local with B remote, no merge', async () => {
    const aState = progress({ xpTotal: 40, ownerId: 'A', skills: { 'u1-a': { level: 2, intervalDays: 3, lowReviews: 0 } } });
    const bRemote = progress({ xpTotal: 70, ownerId: 'B', xpByDay: { '2026-06-02': 70 } });
    api.remote = { state: clone(bRemote), updatedAt: 'x' };
    const { store, svc } = setup(clone(aState));
    await svc.start();
    await svc.onSignedIn(B);

    const backup = JSON.parse(storage.getItem('theoguit.progress.backup-A') ?? 'null') as ProgressState;
    expect(backup).toEqual(aState);
    const p = store.getState().progress;
    expect(p).toEqual(bRemote);
    expect(p.skills).toEqual({});
    expect((api.remote?.state as ProgressState).xpTotal).toBe(70);
  });

  it('other owner without remote: fresh state owned by B, locale kept, backup written', async () => {
    const aState = progress({ xpTotal: 40, ownerId: 'A', settings: { ...initialState('fr').settings } });
    const { store, svc } = setup(clone(aState));
    await svc.onSignedIn(B);
    const p = store.getState().progress;
    expect(p.xpTotal).toBe(0);
    expect(p.ownerId).toBe('B');
    expect(p.settings.locale).toBe('fr');
    expect(storage.getItem('theoguit.progress.backup-A')).not.toBeNull();
    expect(api.pushes).toHaveLength(1);
    expect(api.pushes[0]?.ownerId).toBe('B');
  });

  it('other owner: an existing backup is merged, not overwritten', async () => {
    storage.setItem('theoguit.progress.backup-A', JSON.stringify(progress({ xpTotal: 90, ownerId: 'A', xpByDay: { '2026-01-01': 90 } })));
    const { svc } = setup(progress({ xpTotal: 40, ownerId: 'A', xpByDay: { '2026-06-09': 40 } }));
    await svc.onSignedIn(B);
    const backup = JSON.parse(storage.getItem('theoguit.progress.backup-A') ?? 'null') as ProgressState;
    expect(backup.xpTotal).toBe(90);
    expect(backup.xpByDay).toEqual({ '2026-01-01': 90, '2026-06-09': 40 });
  });

  it('other owner and fetch fails: local untouched and never pushed into B', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const aState = progress({ xpTotal: 40, ownerId: 'A' });
    api.failFetch = true;
    const { store, svc } = setup(clone(aState), { debounceMs: 100 });
    await svc.onSignedIn(B);
    expect(store.getState().progress).toEqual(aState);
    expect(svc.status()).toBe('error');
    lesson(store);
    await vi.advanceTimersByTimeAsync(500);
    expect(api.pushes).toHaveLength(0);
    expect(store.getState().progress.ownerId).toBe('A');
  });

  it('offline: change marks dirty and does not push; online event pushes once and clears dirty', async () => {
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A' }));
    await svc.start();
    const pushesBefore = api.pushes.length;
    isOnline = false;
    lesson(store);
    expect(storage.getItem('theoguit.sync.dirty')).toBe('1');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(api.pushes.length).toBe(pushesBefore);
    expect(svc.status()).toBe('offline');
    isOnline = true;
    window.dispatchEvent(new Event('online'));
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.pushes.length).toBe(pushesBefore + 1);
    expect(api.pushes.at(-1)?.xpTotal).toBe(store.getState().progress.xpTotal);
    expect(storage.getItem('theoguit.sync.dirty')).not.toBe('1');
    expect(svc.status()).toBe('synced');
  });

  it('debounces pushes after store changes', async () => {
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A' }));
    await svc.start();
    const before = api.pushes.length;
    lesson(store);
    await vi.advanceTimersByTimeAsync(1000);
    lesson(store);
    await vi.advanceTimersByTimeAsync(1000);
    expect(api.pushes.length).toBe(before);
    await vi.advanceTimersByTimeAsync(600);
    expect(api.pushes.length).toBe(before + 1);
    expect(api.pushes.at(-1)).toEqual(store.getState().progress);
  });

  it('push failure: status error, dirty stays', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A' }));
    await svc.start();
    api.failPush = true;
    lesson(store);
    await vi.advanceTimersByTimeAsync(2000);
    expect(svc.status()).toBe('error');
    expect(storage.getItem('theoguit.sync.dirty')).toBe('1');
  });

  it('a change made during an in-flight push keeps dirty and is pushed later', async () => {
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A' }));
    await svc.start();
    let release = () => undefined as void;
    api.pushGate = new Promise<void>((r) => { release = r; });
    lesson(store);
    await vi.advanceTimersByTimeAsync(1500); // push starts and waits
    lesson(store); // second lesson while push in flight
    const xpNow = store.getState().progress.xpTotal;
    release();
    api.pushGate = null;
    await flush();
    expect(storage.getItem('theoguit.sync.dirty')).toBe('1');
    await vi.advanceTimersByTimeAsync(1500);
    expect(api.pushes.at(-1)?.xpTotal).toBe(xpNow);
    expect(storage.getItem('theoguit.sync.dirty')).not.toBe('1');
  });

  it('signOut: ownerId null, progress unchanged, no more pushes', async () => {
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A', xpTotal: 55 }));
    await svc.start();
    const pushes = api.pushes.length;
    await svc.signOut();
    expect(api.signOutCalls).toBe(1);
    expect(store.getState().progress.ownerId).toBeNull();
    expect(store.getState().progress.xpTotal).toBe(55);
    expect(svc.user()).toBeNull();
    lesson(store);
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.pushes.length).toBe(pushes);
  });

  it('deleteAccount while offline rejects with network error and does not call the api', async () => {
    api.user = A;
    const { svc } = setup(progress({ ownerId: 'A' }));
    await svc.start();
    isOnline = false;
    await expect(svc.deleteAccount()).rejects.toMatchObject({ code: 'network' });
    await expect(svc.deleteAccount()).rejects.toBeInstanceOf(AccountError);
    expect(api.deleteCalls).toBe(0);
  });

  it('deleteAccount online: deletes, keeps local progress as guest data', async () => {
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A', xpTotal: 12 }));
    await svc.start();
    await svc.deleteAccount();
    expect(api.deleteCalls).toBe(1);
    expect(store.getState().progress.ownerId).toBeNull();
    expect(store.getState().progress.xpTotal).toBe(12);
    expect(svc.user()).toBeNull();
  });

  it('invalid remote: local untouched (bar ownerId) and local is pushed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    api.user = A;
    api.remote = { state: { version: 7, junk: true }, updatedAt: 'x' };
    const local = progress({ xpTotal: 33, xpByDay: { '2026-06-09': 33 } });
    const { store, svc } = setup(clone(local));
    await svc.start();
    expect(store.getState().progress).toEqual({ ...local, ownerId: 'A' });
    expect(api.pushes).toHaveLength(1);
    expect(api.pushes[0]).toEqual({ ...local, ownerId: 'A' });
    expect(svc.status()).toBe('synced');
  });

  it('replaceRemoteWithLocal after reset: remote becomes the fresh state and syncNow does not restore old XP', async () => {
    api.user = A;
    api.remote = { state: progress({ xpTotal: 500, ownerId: 'A', xpByDay: { '2026-06-01': 500 } }), updatedAt: 'x' };
    const { store, svc } = setup(progress({}));
    await svc.start();
    expect(store.getState().progress.xpTotal).toBe(500);
    store.getState().resetProgress();
    await svc.replaceRemoteWithLocal();
    const remote = api.remote?.state as ProgressState;
    expect(remote.xpTotal).toBe(0);
    expect(remote.xpByDay).toEqual({});
    expect(remote.ownerId).toBe('A');
    expect(store.getState().progress.ownerId).toBe('A');
    await svc.syncNow();
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.getState().progress.xpTotal).toBe(0);
    expect((api.remote?.state as ProgressState).xpTotal).toBe(0);
  });

  it('reset during an in-flight pull: the stale pull does not merge old XP back', async () => {
    api.user = A;
    api.remote = { state: progress({ xpTotal: 500, ownerId: 'A', xpByDay: { '2026-06-01': 500 } }), updatedAt: 'x' };
    const { store, svc } = setup(progress({ ownerId: 'A' }));
    await svc.start();
    let release = () => undefined as void;
    api.fetchGate = new Promise<void>((r) => { release = r; });
    const inflight = svc.syncNow(); // fetches the old 500 XP and waits
    await flush();
    store.getState().resetProgress();
    const replaced = svc.replaceRemoteWithLocal();
    api.fetchGate = null;
    release();
    await inflight;
    await replaced;
    expect(store.getState().progress.xpTotal).toBe(0);
    expect((api.remote?.state as ProgressState).xpTotal).toBe(0);
  });

  it('replaceRemoteWithLocal while offline: replaces (not merges) once back online', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    api.user = A;
    api.remote = { state: progress({ xpTotal: 500, ownerId: 'A' }), updatedAt: 'x' };
    const { store, svc } = setup(progress({}));
    await svc.start();
    isOnline = false;
    store.getState().resetProgress();
    await svc.replaceRemoteWithLocal();
    expect((api.remote?.state as ProgressState).xpTotal).toBe(500);
    isOnline = true;
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    await flush();
    expect((api.remote?.state as ProgressState).xpTotal).toBe(0);
    expect(store.getState().progress.xpTotal).toBe(0);
  });

  it('a pending replace is not applied to a different account', async () => {
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A', xpTotal: 5 }));
    await svc.start();
    isOnline = false;
    store.getState().resetProgress();
    await svc.replaceRemoteWithLocal();
    await svc.signOut();
    isOnline = true;
    api.remote = { state: progress({ xpTotal: 300, ownerId: 'B' }), updatedAt: 'x' };
    await svc.onSignedIn(B);
    expect((api.remote?.state as ProgressState).xpTotal).toBe(300);
    expect(store.getState().progress.xpTotal).toBe(300);
  });

  it('start when not signed in: just subscribes, no network, no pushes on change', async () => {
    const { store, svc } = setup(progress({}));
    await svc.start();
    expect(api.fetches).toBe(0);
    expect(svc.status()).toBe('idle');
    lesson(store);
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.pushes).toHaveLength(0);
    expect(storage.getItem('theoguit.sync.dirty')).toBeNull();
  });

  it('start never throws: currentUser failure gives status error', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    api.currentUser = () => Promise.reject(new Error('boom'));
    const { svc } = setup(progress({}));
    await expect(svc.start()).resolves.toBeUndefined();
    expect(svc.status()).toBe('error');
  });

  it('auth change to a new user (e.g. magic link) triggers sign-in sync; same-user events do not', async () => {
    const { store, svc } = setup(progress({ xpTotal: 8 }));
    await svc.start();
    const cb = vi.fn();
    svc.subscribe(cb);
    api.emit(A);
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getState().progress.ownerId).toBe('A');
    expect(api.fetches).toBe(1);
    expect(cb).toHaveBeenCalled();
    api.emit(A);
    await flush();
    expect(api.fetches).toBe(1);
  });

  it('pushes unsynced (dirty) changes left from a previous session on start', async () => {
    api.user = A;
    storage.setItem('theoguit.sync.dirty', '1');
    api.remote = { state: progress({ ownerId: 'A', xpTotal: 10 }), updatedAt: 'x' };
    const { svc } = setup(progress({ ownerId: 'A', xpTotal: 20 }));
    await svc.start();
    expect((api.remote?.state as ProgressState).xpTotal).toBe(20);
    expect(storage.getItem('theoguit.sync.dirty')).not.toBe('1');
  });
});
