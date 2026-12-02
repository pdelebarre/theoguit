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
  /** Keys matching this are dropped (silently) or throw on write. */
  failKeys: RegExp | null = null;
  failMode: 'throw' | 'drop' = 'throw';
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) {
    if (this.failKeys?.test(k)) {
      if (this.failMode === 'throw') throw new DOMException('quota', 'QuotaExceededError');
      return;
    }
    this.m.set(k, String(v));
  }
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
  onChangeCalls = 0;
  onChange(cb: (u: AccountUser | null) => void) {
    this.onChangeCalls++;
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  emit(u: AccountUser | null) { this.user = u; for (const cb of this.listeners) cb(u); }
  /** When set, signOut rejects with this (e.g. offline). */
  signOutError: Error | null = null;
  async signOut() {
    this.signOutCalls++;
    this.user = null;
    if (this.signOutError) throw this.signOutError;
  }
  fetchIds: string[] = [];
  pushIds: string[] = [];
  /** When set, fetched rows claim to belong to this user instead of the expected one. */
  remoteOwner: string | null = null;
  async fetchProgress(expectedUserId: string) {
    this.fetches++;
    this.fetchIds.push(expectedUserId);
    const snapshot = this.remote ? { ...clone(this.remote), userId: this.remoteOwner ?? expectedUserId } : null;
    if (this.fetchGate) {
      await this.fetchGate;
      if (this.failFetch) throw new AccountError('network');
      return snapshot;
    }
    if (this.failFetch) throw new AccountError('network');
    return snapshot;
  }
  async pushProgress(s: ProgressState, expectedUserId: string) {
    this.pushIds.push(expectedUserId);
    if (this.pushGate) await this.pushGate;
    if (this.failPush) throw new AccountError('network');
    this.pushes.push(clone(s));
    this.remote = { userId: expectedUserId, state: clone(s), updatedAt: new Date().toISOString() };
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
    api.remote = { userId: 'remote',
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
    api.remote = { userId: 'remote', state: progress({ xpTotal: 100, ownerId: 'A' }), updatedAt: 'x' };
    const { svc } = setup(progress({ xpTotal: 30, xpByDay: { '2026-06-09': 30 } }));
    await svc.start();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(api.pushes).toHaveLength(1);
    expect(api.fetches).toBe(1);
  });

  it('skips the push when the merged state equals the remote', async () => {
    const same = progress({ xpTotal: 40, ownerId: 'A' });
    api.user = A;
    api.remote = { userId: 'remote', state: clone(same), updatedAt: 'x' };
    const { svc } = setup(clone(same));
    await svc.start();
    expect(api.pushes).toHaveLength(0);
    expect(svc.status()).toBe('synced');
  });

  it('other owner: backs up A, replaces local with B remote, no merge', async () => {
    const aState = progress({ xpTotal: 40, ownerId: 'A', skills: { 'u1-a': { level: 2, intervalDays: 3, lowReviews: 0 } } });
    const bRemote = progress({ xpTotal: 70, ownerId: 'B', xpByDay: { '2026-06-02': 70 } });
    api.remote = { userId: 'remote', state: clone(bRemote), updatedAt: 'x' };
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
    api.remote = { userId: 'remote', state: { version: 1, junk: true }, updatedAt: 'x' };
    const local = progress({ xpTotal: 33, xpByDay: { '2026-06-09': 33 } });
    const { store, svc } = setup(clone(local));
    await svc.start();
    expect(store.getState().progress).toEqual({ ...local, ownerId: 'A' });
    expect(api.pushes).toHaveLength(1);
    expect(api.pushes[0]).toEqual({ ...local, ownerId: 'A' });
    expect(svc.status()).toBe('synced');
    expect(JSON.parse(storage.getItem('theoguit.progress.remote-invalid-A') ?? 'null')).toEqual({ version: 1, junk: true });
  });

  it('remote from a newer version (version > 1): saved aside, never overwritten, status error', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    api.user = A;
    api.remote = { userId: 'remote', state: { version: 2, xpTotal: 5000 }, updatedAt: 'x' };
    const local = progress({ xpTotal: 33 });
    const { store, svc } = setup(clone(local));
    await svc.start();
    expect(api.pushes).toHaveLength(0);
    expect((api.remote?.state as { version: number }).version).toBe(2);
    expect(store.getState().progress).toEqual(local);
    expect(svc.status()).toBe('error');
    expect(JSON.parse(storage.getItem('theoguit.progress.remote-invalid-A') ?? 'null')).toEqual({ version: 2, xpTotal: 5000 });
  });

  it('replaceRemoteWithLocal after reset: remote becomes the fresh state and syncNow does not restore old XP', async () => {
    api.user = A;
    api.remote = { userId: 'remote', state: progress({ xpTotal: 500, ownerId: 'A', xpByDay: { '2026-06-01': 500 } }), updatedAt: 'x' };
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
    api.remote = { userId: 'remote', state: progress({ xpTotal: 500, ownerId: 'A', xpByDay: { '2026-06-01': 500 } }), updatedAt: 'x' };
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
    api.remote = { userId: 'remote', state: progress({ xpTotal: 500, ownerId: 'A' }), updatedAt: 'x' };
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

  it('another device reset the account: this device\'s older progress is not merged back', async () => {
    api.user = A;
    const old = progress({ ownerId: 'A', xpTotal: 400, xpByDay: { '2026-06-01': 400 }, updatedAt: '2026-06-01T10:00:00.000Z' });
    const reset = progress({ ownerId: 'A', resetAt: '2026-06-02T10:00:00.000Z', updatedAt: '2026-06-02T10:00:00.000Z' });
    api.remote = { userId: 'remote', state: clone(reset), updatedAt: 'x' };
    const { store, svc } = setup(clone(old));
    await svc.start();
    const p = store.getState().progress;
    expect(p.xpTotal).toBe(0);
    expect(p.xpByDay).toEqual({});
    expect(p.resetAt).toBe(reset.resetAt);
    expect(api.pushes).toHaveLength(0); // merged state equals the remote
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
    api.remote = { userId: 'remote', state: progress({ xpTotal: 300, ownerId: 'B' }), updatedAt: 'x' };
    const pushesBefore = api.pushIds.length;
    await svc.onSignedIn(B);
    expect((api.remote?.state as ProgressState).xpTotal).toBe(300);
    expect(store.getState().progress).toEqual(progress({ xpTotal: 300, ownerId: 'B' }));
    expect(api.pushIds.slice(pushesBefore).every((id) => id === 'B')).toBe(true);
    expect(storage.getItem('theoguit.sync.replace')).toBeNull();
    expect(storage.getItem('theoguit.progress.backup-A')).not.toBeNull();
  });

  it('A signs out, plays as guest, B signs in: guest work backed up under A, B untouched', async () => {
    api.user = A;
    api.remote = { userId: 'remote', state: progress({ ownerId: 'A', xpTotal: 20, xpByDay: { '2026-06-01': 20 } }), updatedAt: 'x' };
    const { store, svc } = setup(progress({}));
    await svc.start();
    await svc.signOut();
    expect(storage.getItem('theoguit.sync.lastOwner')).toBe('A');
    lesson(store);
    const afterGuest = store.getState().progress;
    expect(afterGuest.xpTotal).toBeGreaterThan(20);
    const bRemote = progress({ ownerId: 'B', xpTotal: 300, xpByDay: { '2026-06-02': 300 } });
    api.remote = { userId: 'remote', state: clone(bRemote), updatedAt: 'x' };
    await svc.onSignedIn(B);
    const backup = JSON.parse(storage.getItem('theoguit.progress.backup-A') ?? 'null') as ProgressState;
    expect(backup).toEqual(afterGuest);
    expect(store.getState().progress).toEqual(bRemote);
    expect((api.remote?.state as ProgressState).xpTotal).toBe(300);
    expect(storage.getItem('theoguit.sync.lastOwner')).toBeNull();
  });

  it('A signs out, plays as guest, A signs back in: merged', async () => {
    api.user = A;
    api.remote = { userId: 'remote', state: progress({ ownerId: 'A', xpTotal: 20, xpByDay: { '2026-06-01': 20 } }), updatedAt: 'x' };
    const { store, svc } = setup(progress({}));
    await svc.start();
    await svc.signOut();
    lesson(store);
    const guestDay = Object.keys(store.getState().progress.xpByDay).find((d) => d !== '2026-06-01');
    await svc.onSignedIn(A);
    const p = store.getState().progress;
    expect(p.ownerId).toBe('A');
    expect(Object.keys(p.xpByDay).sort()).toEqual(['2026-06-01', guestDay].sort());
    expect(storage.getItem('theoguit.progress.backup-A')).toBeNull();
    expect(storage.getItem('theoguit.sync.lastOwner')).toBeNull();
    expect(api.pushes.at(-1)).toEqual(p);
  });

  it('deleteAccount clears the owner marker: the next account merges the device data (no backup-replace)', async () => {
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A', xpTotal: 12, xpByDay: { '2026-06-01': 12 } }));
    await svc.start();
    await svc.deleteAccount();
    expect(storage.getItem('theoguit.sync.lastOwner')).toBeNull();
    expect(store.getState().progress.ownerId).toBeNull();
    api.remote = { userId: 'remote', state: progress({ ownerId: 'B', xpTotal: 7, xpByDay: { '2026-06-02': 7 } }), updatedAt: 'x' };
    await svc.onSignedIn(B);
    const p = store.getState().progress;
    expect(p.ownerId).toBe('B');
    expect(Object.keys(p.xpByDay).sort()).toEqual(['2026-06-01', '2026-06-02']);
    expect(storage.getItem('theoguit.progress.backup-A')).toBeNull();
  });

  it.each(['throw', 'drop'] as const)('backup write failure (%s): error, local untouched, no push', async (mode) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    storage.failKeys = /^theoguit\.progress\.backup-/;
    storage.failMode = mode;
    const aState = progress({ xpTotal: 40, ownerId: 'A' });
    api.remote = { userId: 'remote', state: progress({ xpTotal: 70, ownerId: 'B' }), updatedAt: 'x' };
    const { store, svc } = setup(clone(aState));
    await svc.onSignedIn(B);
    expect(svc.status()).toBe('error');
    expect(store.getState().progress).toEqual(aState);
    expect(api.pushes).toHaveLength(0);
  });

  it('an unparseable existing backup is kept aside, not silently replaced', async () => {
    storage.setItem('theoguit.progress.backup-A', '{not json');
    const { svc } = setup(progress({ xpTotal: 40, ownerId: 'A' }));
    await svc.onSignedIn(B);
    const corrupt = Object.keys(Object.fromEntries(Array.from({ length: storage.length }, (_, i) => [storage.key(i), 1])))
      .filter((k) => k.startsWith('theoguit.progress.backup-A.corrupt-'));
    expect(corrupt).toHaveLength(1);
    expect(storage.getItem(corrupt[0] as string)).toBe('{not json');
    expect((JSON.parse(storage.getItem('theoguit.progress.backup-A') ?? 'null') as ProgressState).xpTotal).toBe(40);
  });

  it('binds remote calls to the signed-in user', async () => {
    api.user = A;
    const { svc } = setup(progress({ xpTotal: 3 }));
    await svc.start();
    expect(api.fetchIds).toEqual(['A']);
    expect(api.pushIds).toEqual(['A']);
  });

  it('drops a sync whose fetched row belongs to another user', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    api.user = A;
    api.remoteOwner = 'B';
    api.remote = { userId: 'remote', state: progress({ ownerId: 'B', xpTotal: 999 }), updatedAt: 'x' };
    const local = progress({ xpTotal: 3 });
    const { store, svc } = setup(clone(local));
    await svc.start();
    expect(store.getState().progress).toEqual(local);
    expect(api.pushes).toHaveLength(0);
    expect(svc.status()).toBe('error');
  });

  it('signOut offline: succeeds, clears ownership and remembers the owner', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A', xpTotal: 9 }));
    await svc.start();
    isOnline = false;
    api.signOutError = new AccountError('network');
    await expect(svc.signOut()).resolves.toBeUndefined();
    expect(api.signOutCalls).toBe(1);
    expect(svc.user()).toBeNull();
    expect(store.getState().progress.ownerId).toBeNull();
    expect(store.getState().progress.xpTotal).toBe(9);
    expect(storage.getItem('theoguit.sync.lastOwner')).toBe('A');
  });

  it('a hung sync request does not block sign-out, and its late result is dropped', async () => {
    api.user = A;
    const { store, svc } = setup(progress({ ownerId: 'A' }));
    await svc.start();
    let release = () => undefined as void;
    api.fetchGate = new Promise<void>((r) => { release = r; });
    api.remote = { userId: 'remote', state: progress({ ownerId: 'A', xpTotal: 500 }), updatedAt: 'x' };
    const inflight = svc.syncNow();
    await flush();
    const pushes = api.pushes.length;
    await svc.signOut(); // resolves while the fetch is still hanging
    expect(api.signOutCalls).toBe(1);
    expect(store.getState().progress.ownerId).toBeNull();
    expect(svc.user()).toBeNull();
    api.fetchGate = null;
    release();
    await inflight;
    expect(store.getState().progress.xpTotal).toBe(0);
    expect(store.getState().progress.ownerId).toBeNull();
    expect(api.pushes.length).toBe(pushes);
    expect(storage.getItem('theoguit.sync.lastOwner')).toBe('A');
  });

  it('start twice registers listeners once', async () => {
    api.user = A;
    const { svc } = setup(progress({ ownerId: 'A' }));
    await Promise.all([svc.start(), svc.start()]);
    await svc.start();
    expect(api.onChangeCalls).toBe(1);
    expect(api.fetches).toBe(1);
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
    api.remote = { userId: 'remote', state: progress({ ownerId: 'A', xpTotal: 10 }), updatedAt: 'x' };
    const { svc } = setup(progress({ ownerId: 'A', xpTotal: 20 }));
    await svc.start();
    expect((api.remote?.state as ProgressState).xpTotal).toBe(20);
    expect(storage.getItem('theoguit.sync.dirty')).not.toBe('1');
  });
});
