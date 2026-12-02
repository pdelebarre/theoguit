# Theoguit Supabase backend

## Migration

`migrations/0001_progress.sql` creates `public.progress` (one row per user, RLS on,
select/insert/update own row only, no client delete). Apply it with the Supabase tooling
(`supabase db push`, or the dashboard SQL editor / `apply_migration`). Afterwards the
security advisor check must be clean.

## Edge Function `delete-account`

`functions/delete-account/index.ts` (Deno). Called with `POST` and
`Authorization: Bearer <user JWT>`; verifies the user, deletes the auth user with the
service role (the progress row cascades) and returns 204 (401 without a valid JWT, 405 for
other methods).

Environment:

- `ALLOWED_ORIGINS`: comma-separated app origins allowed by CORS, e.g.
  `http://localhost:5173,http://localhost:4173` (add the production URL once deployed).
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: provided by the
  Supabase runtime. The service role key is used only inside this function.

Deploy: `supabase functions deploy delete-account` (JWT verification may stay on).

## Auth settings (spec 5.2)

- Email OTP / magic link only; other providers off.
- Signups enabled.
- Site URL `http://localhost:5173`; redirect URLs `http://localhost:5173` and
  `http://localhost:4173`. Add the production Netlify URL when the app is deployed.
