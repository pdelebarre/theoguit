import type { ProgressState } from '../game/progress';

export interface AccountUser {
  id: string;
  email: string;
}
export interface RemoteProgress {
  state: unknown;
  updatedAt: string;
}
export interface AccountApi {
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<AccountUser>;
  currentUser(): Promise<AccountUser | null>;
  onChange(cb: (u: AccountUser | null) => void): () => void;
  signOut(): Promise<void>;
  fetchProgress(): Promise<RemoteProgress | null>;
  pushProgress(state: ProgressState): Promise<void>;
  deleteAccount(): Promise<void>;
}

export type AccountErrorCode = 'network' | 'invalid-code' | 'rate-limited' | 'unknown';

export class AccountError extends Error {
  code: AccountErrorCode;
  constructor(code: AccountErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'AccountError';
    this.code = code;
  }
}

/** Map any thrown/returned Supabase error to an AccountError. */
export function toAccountError(e: unknown, opts?: { context?: 'verify' }): AccountError {
  if (e instanceof AccountError) return e;
  if (e instanceof TypeError) return new AccountError('network', e.message);
  const o = (e ?? {}) as { status?: unknown; code?: unknown; message?: unknown; name?: unknown };
  const message = typeof o.message === 'string' ? o.message : undefined;
  const status = typeof o.status === 'number' ? o.status : undefined;
  const code = typeof o.code === 'string' ? o.code : undefined;
  if (o.name === 'FunctionsFetchError' || o.name === 'FunctionsRelayError') {
    return new AccountError('network', message);
  }
  if (status === 429 || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') {
    return new AccountError('rate-limited', message);
  }
  if (
    status === 0 ||
    o.name === 'AuthRetryableFetchError' ||
    (message !== undefined && /failed to fetch|networkerror|load failed|network request failed/i.test(message))
  ) {
    return new AccountError('network', message);
  }
  if (opts?.context === 'verify' && (status === 400 || code === 'otp_expired' || code === 'validation_failed')) {
    return new AccountError('invalid-code', message);
  }
  return new AccountError('unknown', message);
}

export function accountsConfigured(): boolean {
  return Boolean(import.meta.env.VITE_SUPABASE_URL) && Boolean(import.meta.env.VITE_SUPABASE_ANON_KEY);
}

function toUser(u: { id: string; email?: string | null } | null | undefined): AccountUser | null {
  return u ? { id: u.id, email: u.email ?? '' } : null;
}

let memo: Promise<AccountApi | null> | null = null;

export function getAccountApi(): Promise<AccountApi | null> {
  if (!accountsConfigured()) return Promise.resolve(null);
  memo ??= build().catch((e) => {
    memo = null;
    throw toAccountError(e);
  });
  return memo;
}

async function build(): Promise<AccountApi> {
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(
    import.meta.env.VITE_SUPABASE_URL as string,
    import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        detectSessionInUrl: true,
        storageKey: 'theoguit.auth',
      },
    },
  );

  async function wrap<T>(fn: () => Promise<T>, context?: 'verify'): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      throw toAccountError(e, { context });
    }
  }

  return {
    sendCode: (email) =>
      wrap(async () => {
        const { error } = await client.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: window.location.origin, shouldCreateUser: true },
        });
        if (error) throw error;
      }),
    verifyCode: (email, code) =>
      wrap(async () => {
        const { data, error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
        if (error) throw error;
        const user = toUser(data.user);
        if (!user) throw new AccountError('unknown');
        return user;
      }, 'verify'),
    currentUser: () =>
      wrap(async () => {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        return toUser(data.session?.user);
      }),
    onChange: (cb) => {
      const { data } = client.auth.onAuthStateChange((_event, session) => cb(toUser(session?.user)));
      return () => data.subscription.unsubscribe();
    },
    signOut: () =>
      wrap(async () => {
        const { error } = await client.auth.signOut();
        if (error) throw error;
      }),
    fetchProgress: () =>
      wrap(async () => {
        const { data, error } = await client.from('progress').select('state, updated_at').maybeSingle();
        if (error) throw error;
        return data ? { state: data.state as unknown, updatedAt: data.updated_at as string } : null;
      }),
    pushProgress: (state) =>
      wrap(async () => {
        const { data, error: userError } = await client.auth.getUser();
        if (userError) throw userError;
        if (!data.user) throw new AccountError('unknown', 'not signed in');
        const { error } = await client
          .from('progress')
          .upsert({ user_id: data.user.id, state, version: 1 }, { onConflict: 'user_id' });
        if (error) throw error;
      }),
    deleteAccount: () =>
      wrap(async () => {
        const { error } = await client.functions.invoke('delete-account');
        if (error) throw error;
      }),
  };
}
