# Theoguit

A Duolingo-style guitar theory web app (React + TypeScript + Vite PWA). Short, playful lessons on notes, intervals, scales, keys and chords. Available in English and French. This repository holds the Stage 1 MVP.

## Scripts

- `npm run dev` - start the Vite dev server
- `npm run build` - typecheck and build for production
- `npm run preview` - serve the production build
- `npm test` - run unit tests (Vitest)
- `npm run test:watch` - Vitest in watch mode
- `npm run e2e` - run Playwright end-to-end tests
- `npm run typecheck` - TypeScript check
- `npm run lint` - TypeScript check plus ESLint

## Accounts (optional)

Sign-in and cross-device sync use Supabase and are optional. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable anon key only, never the service role key). Without them the app runs fully in guest mode and the accounts section shows "Accounts unavailable". The Supabase client is loaded lazily, only when first needed. The schema is in `supabase/migrations/` and account deletion uses the `delete-account` Edge Function.
