import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initialState } from '../../src/game/progress';

const auth = {
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  getSession: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
};
const upsert = vi.fn();
const maybeSingle = vi.fn();
const select = vi.fn(() => ({ maybeSingle }));
const from = vi.fn(() => ({ select, upsert }));
const invoke = vi.fn();
const client = { auth, from, functions: { invoke } };
const createClient = vi.fn(() => client);
vi.mock('@supabase/supabase-js', () => ({ createClient }));

async function load() {
  return await import('../../src/account/api');
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
});

describe('configuration', () => {
  it('resolves null when env vars are empty', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    const { getAccountApi, accountsConfigured } = await load();
    expect(accountsConfigured()).toBe(false);
    expect(await getAccountApi()).toBeNull();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('creates the client once with pkce options', async () => {
    const { getAccountApi, accountsConfigured } = await load();
    expect(accountsConfigured()).toBe(true);
    const a = await getAccountApi();
    const b = await getAccountApi();
    expect(a).not.toBeNull();
    expect(b).toBe(a);
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledWith('https://x.supabase.co', 'anon', {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        detectSessionInUrl: true,
        storageKey: 'theoguit.auth',
      },
    });
  });
});

describe('auth', () => {
  it('sendCode requests an email OTP', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    const api = (await (await load()).getAccountApi())!;
    await api.sendCode('a@b.c');
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'a@b.c',
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: true },
    });
  });

  it('verifyCode returns the user', async () => {
    auth.verifyOtp.mockResolvedValue({
      data: { user: { id: 'u1', email: 'a@b.c' } },
      error: null,
    });
    const api = (await (await load()).getAccountApi())!;
    expect(await api.verifyCode('a@b.c', '123456')).toEqual({ id: 'u1', email: 'a@b.c' });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'a@b.c', token: '123456', type: 'email' });
  });

  it.each([
    [{ status: 400, code: 'otp_expired', message: 'x' }, 'invalid-code'],
    [{ status: 400, message: 'Token has expired or is invalid' }, 'invalid-code'],
    [{ status: 429, message: 'rate' }, 'rate-limited'],
    [{ status: 500, message: 'boom' }, 'unknown'],
  ])('verifyCode maps %o to %s', async (err, code) => {
    auth.verifyOtp.mockResolvedValue({ data: { user: null }, error: err });
    const api = (await (await load()).getAccountApi())!;
    await expect(api.verifyCode('a@b.c', '1')).rejects.toMatchObject({
      name: 'AccountError',
      code,
    });
  });

  it('sendCode does not map a 400 to invalid-code', async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { status: 400, code: 'validation_failed', message: 'bad email' } });
    const api = (await (await load()).getAccountApi())!;
    await expect(api.sendCode('nope')).rejects.toMatchObject({ code: 'unknown' });
  });

  it('maps a fetch TypeError to network', async () => {
    auth.verifyOtp.mockRejectedValue(new TypeError('Failed to fetch'));
    const api = (await (await load()).getAccountApi())!;
    await expect(api.verifyCode('a@b.c', '1')).rejects.toMatchObject({ code: 'network' });
  });

  it('currentUser reads the session', async () => {
    auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'u1', email: 'a@b.c' } } },
      error: null,
    });
    const api = (await (await load()).getAccountApi())!;
    expect(await api.currentUser()).toEqual({ id: 'u1', email: 'a@b.c' });
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await api.currentUser()).toBeNull();
  });

  it('onChange forwards auth state and unsubscribes', async () => {
    const unsubscribe = vi.fn();
    auth.onAuthStateChange.mockImplementation((cb: (e: string, s: unknown) => void) => {
      cb('SIGNED_IN', { user: { id: 'u1', email: 'a@b.c' } });
      cb('SIGNED_OUT', null);
      return { data: { subscription: { unsubscribe } } };
    });
    const api = (await (await load()).getAccountApi())!;
    const cb = vi.fn();
    const off = api.onChange(cb);
    expect(cb).toHaveBeenNthCalledWith(1, { id: 'u1', email: 'a@b.c' });
    expect(cb).toHaveBeenNthCalledWith(2, null);
    off();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('signOut calls auth.signOut', async () => {
    auth.signOut.mockResolvedValue({ error: null });
    const api = (await (await load()).getAccountApi())!;
    await api.signOut();
    expect(auth.signOut).toHaveBeenCalled();
  });
});

describe('progress', () => {
  it('pushProgress upserts own row', async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    upsert.mockResolvedValue({ error: null });
    const api = (await (await load()).getAccountApi())!;
    const state = initialState('en');
    await api.pushProgress(state);
    expect(from).toHaveBeenCalledWith('progress');
    expect(upsert).toHaveBeenCalledWith(
      { user_id: 'u1', state, version: 1 },
      { onConflict: 'user_id' },
    );
  });

  it('pushProgress throws unknown when signed out', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const api = (await (await load()).getAccountApi())!;
    await expect(api.pushProgress(initialState('en'))).rejects.toMatchObject({ code: 'unknown' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('fetchProgress returns null with no row', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    const api = (await (await load()).getAccountApi())!;
    expect(await api.fetchProgress()).toBeNull();
    expect(select).toHaveBeenCalledWith('state, updated_at');
  });

  it('fetchProgress maps the row', async () => {
    maybeSingle.mockResolvedValue({
      data: { state: { a: 1 }, updated_at: '2026-12-01T00:00:00Z' },
      error: null,
    });
    const api = (await (await load()).getAccountApi())!;
    expect(await api.fetchProgress()).toEqual({
      state: { a: 1 },
      updatedAt: '2026-12-01T00:00:00Z',
    });
  });

  it('fetchProgress maps a network failure', async () => {
    maybeSingle.mockResolvedValue({
      data: null,
      error: { message: 'TypeError: Failed to fetch' },
    });
    const api = (await (await load()).getAccountApi())!;
    await expect(api.fetchProgress()).rejects.toMatchObject({ code: 'network' });
  });
});

describe('deleteAccount', () => {
  it('invokes the edge function', async () => {
    invoke.mockResolvedValue({ data: {}, error: null });
    const api = (await (await load()).getAccountApi())!;
    await api.deleteAccount();
    expect(invoke).toHaveBeenCalledWith('delete-account');
  });

  it('maps FunctionsFetchError and FunctionsRelayError to network', async () => {
    const api = (await (await load()).getAccountApi())!;
    for (const name of ['FunctionsFetchError', 'FunctionsRelayError']) {
      invoke.mockResolvedValue({ data: null, error: { name, message: 'x' } });
      await expect(api.deleteAccount()).rejects.toMatchObject({ code: 'network' });
    }
  });

  it('maps FunctionsHttpError 401 to unknown', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: { name: 'FunctionsHttpError', message: 'x', context: { status: 401 } },
    });
    const api = (await (await load()).getAccountApi())!;
    await expect(api.deleteAccount()).rejects.toMatchObject({ code: 'unknown' });
  });

  it('throws on error', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'nope' } });
    const api = (await (await load()).getAccountApi())!;
    await expect(api.deleteAccount()).rejects.toMatchObject({ name: 'AccountError' });
  });
});

describe('memo', () => {
  it('retries after a failed build', async () => {
    createClient.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    const { getAccountApi } = await load();
    await expect(getAccountApi()).rejects.toMatchObject({ name: 'AccountError' });
    expect(await getAccountApi()).not.toBeNull();
    expect(createClient).toHaveBeenCalledTimes(2);
  });
});

describe('toAccountError', () => {
  it('passes AccountError through', async () => {
    const { toAccountError, AccountError } = await load();
    const e = new AccountError('rate-limited');
    expect(toAccountError(e)).toBe(e);
  });
});
