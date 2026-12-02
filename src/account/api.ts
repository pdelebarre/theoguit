import type { ProgressState } from '../game/progress';

export interface AccountUser {
  id: string;
  email: string;
}
export interface RemoteProgress {
  /** Owner of the row; always the expectedUserId passed to fetchProgress. */
  userId: string;
  state: unknown;
  updatedAt: string;
}
export interface AccountApi {
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<AccountUser>;
  currentUser(): Promise<AccountUser | null>;
  onChange(cb: (u: AccountUser | null) => void): () => void;
  signOut(): Promise<void>;
  /** The progress row of `expectedUserId`; rejects (unknown) if the session belongs to someone else. */
  fetchProgress(expectedUserId: string): Promise<RemoteProgress | null>;
  /** Upsert `state` as `expectedUserId`'s progress; rejects (unknown) if the session user differs. */
  pushProgress(state: ProgressState, expectedUserId: string): Promise<void>;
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
    o.name === 'TimeoutError' ||
    (message !== undefined && /failed to fetch|networkerror|load failed|network request failed|timeouterror|timed out/i.test(message))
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

/** Every Supabase request is abandoned after this long, so a hung connection cannot block sign-out or sync. */
export const REQUEST_TIMEOUT_MS = 15000;

/** fetch with a REQUEST_TIMEOUT_MS deadline, composed with the caller's own abort signal (if any). */
export function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new DOMException('Request timed out', 'TimeoutError')), REQUEST_TIMEOUT_MS);
  const outer = init.signal ?? undefined;
  const onAbort = () => ctrl.abort(outer?.reason);
  if (outer) {
    if (outer.aborted) onAbort();
    else outer.addEventListener('abort', onAbort, { once: true });
  }
  // The caller's signal keeps working after the headers arrive (e.g. to cancel reading the body).
  return globalThis.fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(timer));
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
      global: { fetch: fetchWithTimeout },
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
        // Local scope removes this device's session before the revoke request, so signing out never depends
        // on the network: a failed revoke (offline, timeout) still leaves this device signed out.
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error && toAccountError(error).code !== 'network') throw error;
      }),
    fetchProgress: (expectedUserId) =>
      wrap(async () => {
        const { data: sess, error: sessError } = await client.auth.getSession();
        if (sessError) throw sessError;
        if (sess.session?.user.id !== expectedUserId) throw new AccountError('unknown', 'session user changed');
        const { data, error } = await client
          .from('progress')
          .select('user_id, state, updated_at')
          .eq('user_id', expectedUserId)
          .maybeSingle();
        if (error) throw error;
        if (!data) return null;
        if (data.user_id !== expectedUserId) throw new AccountError('unknown', 'progress row of another user');
        return { userId: data.user_id as string, state: data.state as unknown, updatedAt: data.updated_at as string };
      }),
    pushProgress: (state, expectedUserId) =>
      wrap(async () => {
        const { data, error: userError } = await client.auth.getUser();
        if (userError) throw userError;
        if (!data.user) throw new AccountError('unknown', 'not signed in');
        if (data.user.id !== expectedUserId) throw new AccountError('unknown', 'session user changed');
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
