import type { Page, Route } from '@playwright/test';

export const SUPABASE_URL = 'http://localhost:54321';
export const GOOD_CODE = '123456';

export interface RemoteRow {
  user_id: string;
  state: unknown;
  version: number;
  updated_at: string;
}

/** In-memory "database" that several browser contexts can share, like one Supabase project. */
export interface RemoteDb {
  rows: Map<string, RemoteRow>;
  deleted: string[];
}
export const createRemoteDb = (): RemoteDb => ({ rows: new Map(), deleted: [] });

export interface MockOptions {
  db?: RemoteDb;
  /** Log every request (method + path) here, for debugging the mock against supabase-js. */
  log?: string[];
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'access-control-expose-headers': '*',
};

const userIdFor = (email: string) => `user-${email.replace(/[^a-z0-9]/gi, '-')}`;
const fakeJwt = (sub: string, email: string, exp: number) => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, email, aud: 'authenticated', role: 'authenticated', exp })}.sig`;
};
const userObject = (id: string, email: string) => ({
  id,
  aud: 'authenticated',
  role: 'authenticated',
  email,
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
});

/** Emulate the Supabase endpoints the app uses (auth OTP, PostgREST progress, delete-account function). */
export async function mockSupabase(page: Page, opts: MockOptions = {}) {
  const db = opts.db ?? createRemoteDb();
  /** access tokens issued by this mock -> the user they belong to. */
  const tokens = new Map<string, { id: string; email: string }>();
  let lastEmail = '';

  const json = (route: Route, status: number, body: unknown, headers: Record<string, string> = {}) =>
    route.fulfill({ status, contentType: 'application/json', headers: { ...CORS, ...headers }, body: JSON.stringify(body) });

  const userOf = (route: Route) => {
    const auth = route.request().headers()['authorization'] ?? '';
    return tokens.get(auth.replace(/^Bearer /i, '')) ?? null;
  };

  await page.route(`${SUPABASE_URL}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    opts.log?.push(`${req.method()} ${path}${url.search}`);

    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });

    if (path === '/auth/v1/otp') {
      lastEmail = (req.postDataJSON() as { email?: string } | null)?.email ?? '';
      return json(route, 200, {});
    }
    if (path === '/auth/v1/verify') {
      const body = req.postDataJSON() as { email?: string; token?: string };
      if (body.token !== GOOD_CODE) {
        return json(route, 400, { code: 'otp_expired', error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
      }
      const email = body.email || lastEmail;
      const id = userIdFor(email);
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const access = fakeJwt(id, email, exp);
      tokens.set(access, { id, email });
      return json(route, 200, {
        access_token: access,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: exp,
        refresh_token: `refresh-${id}`,
        user: userObject(id, email),
      });
    }
    if (path === '/auth/v1/user') {
      const u = userOf(route);
      return u ? json(route, 200, userObject(u.id, u.email)) : json(route, 401, { code: 'bad_jwt', msg: 'invalid JWT' });
    }
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204, headers: CORS });
    if (path === '/auth/v1/token') {
      // Refresh: re-issue for the user encoded in the refresh token.
      const body = req.postDataJSON() as { refresh_token?: string } | null;
      const id = body?.refresh_token?.replace(/^refresh-/, '');
      const known = [...tokens.values()].find((u) => u.id === id);
      if (!known) return json(route, 400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const access = fakeJwt(known.id, known.email, exp);
      tokens.set(access, known);
      return json(route, 200, {
        access_token: access,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: exp,
        refresh_token: `refresh-${known.id}`,
        user: userObject(known.id, known.email),
      });
    }

    if (path === '/rest/v1/progress') {
      const u = userOf(route);
      if (!u) return json(route, 401, { code: 'PGRST301', message: 'JWT required' });
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object+json');
      if (req.method() === 'GET') {
        const row = db.rows.get(u.id);
        if (single) return row ? json(route, 200, row) : json(route, 406, { code: 'PGRST116', message: 'The result contains 0 rows' });
        return json(route, 200, row ? [row] : []);
      }
      if (req.method() === 'POST') {
        const body = req.postDataJSON() as Partial<RemoteRow> | Partial<RemoteRow>[];
        const rec = Array.isArray(body) ? body[0]! : body;
        // Row-level security: only the signed-in user's own row.
        if (rec.user_id !== u.id) return json(route, 403, { code: '42501', message: 'row-level security' });
        db.rows.set(u.id, { user_id: u.id, state: rec.state, version: rec.version ?? 1, updated_at: new Date().toISOString() });
        return route.fulfill({ status: 201, headers: CORS });
      }
    }

    if (path === '/functions/v1/delete-account') {
      const u = userOf(route);
      if (!u) return json(route, 401, { message: 'unauthorized' });
      db.rows.delete(u.id);
      db.deleted.push(u.id);
      return route.fulfill({ status: 204, headers: CORS });
    }

    return json(route, 404, { message: `unmocked ${req.method()} ${path}` });
  });

  return {
    db,
    /** The (single) progress row currently stored, or null. */
    remoteRow: (): RemoteRow | null => [...db.rows.values()][0] ?? null,
    /** Replace/seed the stored row of a user directly. */
    setRemote: (row: RemoteRow) => db.rows.set(row.user_id, row),
    userIdFor,
  };
}
