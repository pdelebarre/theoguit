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

After deploying, check in the dashboard (Edge Functions → `delete-account`):

- **Environment**: the function reads `SUPABASE_ANON_KEY`. New projects may expose the
  client key as a *publishable* key (`sb_publishable_…`) instead of the legacy anon JWT;
  make sure the variable the function reads is set and holds a key that works for
  `auth.getUser(jwt)` (set it as a function secret if the runtime does not provide it).
  `SUPABASE_SERVICE_ROLE_KEY` (or the project's *secret* key) must be present too.
- **JWT verification**: with "Verify JWT" on, the gateway rejects requests whose
  `Authorization` is not a valid legacy JWT for this project. If the project uses the new
  asymmetric signing keys and calls fail with 401 before reaching the function, turn
  "Verify JWT" off for this function: it verifies the user itself with `auth.getUser`.
- Smoke test from the app: Settings → Delete my account on a throwaway account should
  return 204 and sign the device out.

## Auth settings (spec 5.2)

- Email OTP / magic link only; other providers off.
- Signups enabled.
- **Email OTP length: 6** (Authentication → Providers → Email → "Email OTP length"). The
  app's code field accepts exactly 6 digits.
- **Email templates** (Authentication → Emails → Templates): the default templates only
  contain the link. Edit both **"Magic Link"** and **"Confirm signup"** so they also show
  the 6-digit code with `{{ .Token }}`, keeping the link (`{{ .ConfirmationURL }}`) for
  people who open the mail on the same device. New users get "Confirm signup", returning
  users get "Magic Link"; if only one is edited, half the users never see a code.
  Example body:

  ```html
  <h2>Your Theoguit code</h2>
  <p>Enter this code in the app: <strong style="font-size:1.5em">{{ .Token }}</strong></p>
  <p>Or open this link on this device: <a href="{{ .ConfirmationURL }}">Sign in</a></p>
  ```
- Site URL `http://localhost:5173`; redirect URLs `http://localhost:5173` and
  `http://localhost:4173`. Add the production Netlify URL when the app is deployed.
