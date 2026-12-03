import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalProgressStore } from '../../src/store/progressStore';
import { initialState } from '../../src/game/progress';

const KEY = 'theoguit.progress';
const corruptKeys = () => Object.keys(localStorage).filter((k) => k.startsWith(`${KEY}.corrupt-`));

describe('LocalProgressStore', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips save/load', () => {
    const s = initialState('fr');
    s.xpTotal = 42;
    const store = new LocalProgressStore();
    store.save(s);
    expect(store.load()).toEqual(s);
  });

  it('loads a legacy save without soundOn, defaulting it to true', () => {
    const legacy = initialState('fr');
    legacy.xpTotal = 77;
    legacy.settings.naming = 'german';
    const { soundOn: _omit, ...settings } = legacy.settings;
    void _omit;
    localStorage.setItem(KEY, JSON.stringify({ ...legacy, settings }));
    const loaded = new LocalProgressStore().load();
    expect(loaded).toEqual({ ...legacy, settings: { ...settings, soundOn: true } });
    expect(corruptKeys()).toHaveLength(0);
  });

  it('loads a v1 save lacking the Stage 2 fields with defaults', () => {
    const full = initialState('en');
    full.xpTotal = 12;
    const { updatedAt: _u, settingsUpdatedAt: _s, ownerId: _o, micReports: _m, resetAt: _r, ...legacy } = full;
    void [_u, _s, _o, _m, _r];
    localStorage.setItem(KEY, JSON.stringify(legacy));
    const loaded = new LocalProgressStore().load();
    expect(loaded).toEqual({
      ...legacy,
      updatedAt: '1970-01-01T00:00:00.000Z',
      settingsUpdatedAt: '1970-01-01T00:00:00.000Z',
      ownerId: null,
      micReports: [],
      resetAt: '1970-01-01T00:00:00.000Z',
    });
    expect(corruptKeys()).toHaveLength(0);
  });

  it('returns null when empty', () => {
    expect(new LocalProgressStore().load()).toBeNull();
  });

  it('bad JSON -> null and a corrupt copy is kept', () => {
    localStorage.setItem(KEY, '{bad json');
    expect(new LocalProgressStore().load()).toBeNull();
    const keys = corruptKeys();
    expect(keys).toHaveLength(1);
    expect(localStorage.getItem(keys[0]!)).toBe('{bad json');
  });

  it('unknown version -> null and a corrupt copy is kept', () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 99 }));
    expect(new LocalProgressStore().load()).toBeNull();
    expect(corruptKeys()).toHaveLength(1);
  });

  it('migrate rejects invalid shapes', () => {
    const store = new LocalProgressStore();
    expect(store.migrate({ version: 1, xpTotal: 'x' })).toBeNull();
    expect(store.migrate(null)).toBeNull();
    expect(store.migrate(initialState('en'))).toEqual(initialState('en'));
  });

  it('clear removes the saved state', () => {
    const store = new LocalProgressStore();
    store.save(initialState('en'));
    store.clear();
    expect(store.load()).toBeNull();
  });

  it('does not throw when storage throws', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(new LocalProgressStore().load()).toBeNull();
    spy.mockRestore();
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => new LocalProgressStore().save(initialState('en'))).not.toThrow();
    set.mockRestore();
  });
});
