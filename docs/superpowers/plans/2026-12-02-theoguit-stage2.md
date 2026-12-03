# Theoguit Stage 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add optional email-code/magic-link accounts with guest merge, cross-device sync and GDPR export/delete (Supabase), plus a beta mic mode (tuner, calibration, note/chord verification, "Play it" exercises), then deploy to Netlify.

**Architecture:** Server = one Supabase project `theoguit` with a single RLS-protected `progress` row per user (whole `ProgressState` JSON) and a `delete-account` Edge Function. Client keeps local-first storage; a `SyncService` merges with a pure, tested `mergeProgress`. Mic = lazy-loaded `MicInput` (getUserMedia → AnalyserNode) + pure detectors (`pitchy` for notes, own 12-bin chroma for chords) tested on fixtures rendered from the app's own CC-BY samples.

**Tech Stack:** existing (React 18, TS strict, Vite 5, zustand, zod, i18next, Tone.js, Vitest, Playwright 1.63) + `@supabase/supabase-js` 2.x and `pitchy` 4.x (pinned exact). Supabase CLI/MCP for provisioning (controller only). Netlify connector for deploy (controller only).

**Spec:** `docs/superpowers/specs/2026-12-01-theoguit-stage2-design.md` (Stage 1 spec and constraints still apply: `docs/superpowers/specs/2026-11-29-theoguit-design.md`).

## Global Constraints

- All Stage 1 global constraints hold (EN+FR keys in both `src/locales/*.json`, parity test green; 44px targets; color never sole signal; reduced motion; no runtime third-party calls **except the app's own Supabase project**).
- Guest mode stays the default; nothing in the learning flow requires sign-in or a guitar.
- The app must work fully when `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are absent (accounts section shows "Accounts unavailable").
- Only the publishable anon key in the client; service role only inside the Edge Function.
- `ProgressState.version` stays `1`; every new field is optional in the zod schema with a default so existing saves load.
- Supabase client, mic engine and `pitchy` are loaded with dynamic `import()` only when first needed (not in the initial bundle).
- No audio leaves the device; nothing is recorded or stored except detector numbers in memory and `micReports` metadata.
- Mic mode off by default, per session; every `play` exercise has a tap fallback; borderline = "try again" (never a miss); "The app was wrong" and "Use the screen instead" give no mic bonus.
- `XP_MIC_BONUS = 5`.
- Commit trailers: each agent's own attribution lines.

## Review Focus

1. **Offline sign-out / sync failure** — a lesson finished offline while signed in is saved locally, marked dirty, and pushed on the next `online` event; nothing is lost. → Task 4 test.
2. **Different account on a shared device** — signing into account B on a device holding account A's synced progress must not merge A into B; A's state goes to `theoguit.progress.backup-<A>`. → Task 4 test.
3. **Mic permission denied / no mic** — toggle turns itself off with a friendly message; lesson continues in tap mode. → Task 9 test.
4. **Silence and noise never count as correct** — silence and white noise fixtures return `listening`/`timeout`, never `correct`, for every target. → Task 6 test.
5. **Merge is commutative and idempotent** — `merge(a,b)` deep-equals `merge(b,a)` and `merge(a,a)` equals `a` (modulo timestamps) for random states. → Task 2 property test (100 seeded random states).

---

## File Structure

```
supabase/
  migrations/0001_progress.sql         progress table + RLS
  functions/delete-account/index.ts    Edge Function (Deno)
src/
  account/
    api.ts            AccountApi interface + createSupabaseAccountApi (lazy) + null when unconfigured
    sync.ts           SyncService (pull/merge/push, ownership, dirty, online)
    useAccount.ts     React hook over a small zustand store for account state
  game/merge.ts       mergeProgress (pure)
  mic/
    input.ts          MicInput: getUserMedia + AnalyserNode frames (lazy)
    pitch.ts          detectPitch(buffer, sampleRate) via pitchy
    chroma.ts         chromaFromSpectrum, verifyChord, verifyNote
    detector.ts       createDetector(target, calib) → state machine over frames
    calibration.ts    Calibration type + load/save (localStorage key theoguit.mic)
  content/templates/play.ts   play-note / play-chord / play-power templates with tap fallback
  ui/account/AccountSection.tsx   (in Settings)
  ui/mic/TunerScreen.tsx, CalibrationScreen.tsx, PlayExercise.tsx, MicToggle.tsx, mic.css
scripts/render-fixtures.mjs      renders WAV fixtures from public/samples via Playwright + OfflineAudioContext
tests/fixtures/audio/*.wav        generated fixtures (committed, small, mono 16 kHz)
```

---

### Task 1: Supabase schema and delete-account function (files only)

**Files:** Create `supabase/migrations/0001_progress.sql`, `supabase/functions/delete-account/index.ts`, `supabase/README.md`; Test `tests/supabase/migration.test.ts`.

**Interfaces:**
- Produces: table `public.progress(user_id uuid primary key references auth.users(id) on delete cascade, state jsonb not null, version int not null, updated_at timestamptz not null default now())`; RLS enabled; policies `progress_select_own`, `progress_insert_own`, `progress_update_own` each `using/with check (auth.uid() = user_id)`, granted `to authenticated`; no delete policy. Function `delete-account`: `POST` with `Authorization: Bearer <user JWT>`; `OPTIONS` CORS preflight; allowed origins from env `ALLOWED_ORIGINS` (comma-separated); verifies user via `supabase.auth.getUser(jwt)` (anon client with the header); deletes via service-role `auth.admin.deleteUser(id)`; returns 204, 401 without valid JWT, 405 for other methods.

- [ ] **Step 1: Write failing test** `tests/supabase/migration.test.ts`: reads the SQL file and asserts it contains `enable row level security`, the three policy names with `auth.uid() = user_id`, `on delete cascade`, and does NOT contain `for delete`. Reads the function file and asserts it references `SUPABASE_SERVICE_ROLE_KEY` only via `Deno.env.get`, handles `OPTIONS`, and returns `401` and `204`.
- [ ] **Step 2:** Run `npx vitest run tests/supabase` → FAIL.
- [ ] **Step 3:** Write the SQL, the function (Deno, `npm:@supabase/supabase-js@2` import), and `supabase/README.md` (how to apply: migration via Supabase tooling; function env `ALLOWED_ORIGINS`; auth settings list from spec §5.2). Exclude `supabase/functions/**` from the app's `tsc`/eslint (Deno code) via tsconfig/eslint ignores.
- [ ] **Step 4:** Run `npx vitest run tests/supabase` and `npm run lint` → PASS.
- [ ] **Step 5:** Commit `feat(supabase): progress table with RLS and delete-account function`.

---

### Task 2: Progress schema extension and mergeProgress

**Files:** Modify `src/game/progress.ts`, `src/store/progressStore.ts` (zod), `src/store/appStore.ts`; Create `src/game/merge.ts`; Test `tests/game/merge.test.ts`, extend `tests/store/progressStore.test.ts`, `tests/store/appStore.test.ts`.

**Interfaces:**
- Produces in `progress.ts`: `ProgressState` gains optional-in-schema, always-present-in-type fields `updatedAt: string` (ISO), `settingsUpdatedAt: string` (ISO), `ownerId: string | null`, `micReports: MicReport[]`; `interface MicReport { id: string; itemId: string; kind: 'note' | 'chord' | 'power'; at: string }`. `initialState` sets both timestamps to `new Date(0).toISOString()`, `ownerId: null`, `micReports: []`.
- zod defaults: `updatedAt`/`settingsUpdatedAt` default `'1970-01-01T00:00:00.000Z'`, `ownerId` default `null`, `micReports` default `[]`.
- appStore: every action that changes progress sets `updatedAt = now().toISOString()`; `setSettings` also sets `settingsUpdatedAt`. New actions: `replaceProgress(p: ProgressState): void` (saves as-is), `recordMicReport(r: Omit<MicReport,'id'|'at'>): void` (id = `crypto.randomUUID()`, at = now, keep newest 50).
- `merge.ts`: `mergeProgress(a: ProgressState, b: ProgressState): ProgressState` per spec §5.4: xpByDay per-day max; xpTotal max; streak from side with later `lastDay` (tie: higher current), `best`/`freezes` = max; skills[id] higher level, tie → later lastPracticed (whole SkillState from that side); items[id] seen=max, correct=max, lastSeen=later, skillId from later-lastSeen side; achievements union with earliest date; placement per track max; settings + settingsUpdatedAt from the later settingsUpdatedAt (tie: `a`); micReports union by id, newest 50 by `at`; updatedAt = max; ownerId = a.ownerId ?? b.ownerId; version 1.

- [ ] **Step 1: Write failing tests** `merge.test.ts`: table cases for each rule (e.g. skills `{level:2}` vs `{level:3}` → 3; items `{seen:5,correct:2,lastSeen:'2026-01-02'}` vs `{seen:3,correct:3,lastSeen:'2026-01-05'}` → `{seen:5,correct:3,lastSeen:'2026-01-05'}`; achievements `{a:'2026-01-03'}` + `{a:'2026-01-01', b:'2026-01-02'}` → `{a:'2026-01-01', b:'2026-01-02'}`; settings from later settingsUpdatedAt). Property test (Review Focus 5): 100 random states from a seeded generator → `merge(a,b)` deep-equals `merge(b,a)` except where ties pick `a` (generator avoids timestamp ties), and `merge(a,a)` deep-equals `a`. progressStore: a v1 save lacking the four new fields loads with defaults. appStore: `setSettings` bumps `settingsUpdatedAt`; `finishLesson` bumps `updatedAt` only; `recordMicReport` caps at 50.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** `npm run lint && npm test` → PASS.
- [ ] **Step 5:** Commit `feat(game): progress timestamps, mic reports and mergeProgress`.

---

### Task 3: Account API (Supabase, lazy)

**Files:** Create `src/account/api.ts`; Test `tests/account/api.test.ts`; Modify `package.json` (pin `@supabase/supabase-js`), `.env.example` (document the two vars), `src/vite-env.d.ts` (env typing).

**Interfaces:**
- Produces:
  ```ts
  interface AccountUser { id: string; email: string }
  interface RemoteProgress { state: unknown; updatedAt: string }
  interface AccountApi {
    sendCode(email: string): Promise<void>;          // signInWithOtp, emailRedirectTo = location.origin
    verifyCode(email: string, code: string): Promise<AccountUser>; // verifyOtp type 'email'
    currentUser(): Promise<AccountUser | null>;      // also completes a magic-link URL (PKCE) on first call
    onChange(cb: (u: AccountUser | null) => void): () => void;
    signOut(): Promise<void>;
    fetchProgress(): Promise<RemoteProgress | null>; // select state, updated_at for own row
    pushProgress(state: ProgressState): Promise<void>; // upsert {user_id, state, version:1}
    deleteAccount(): Promise<void>;                  // functions.invoke('delete-account')
  }
  function accountsConfigured(): boolean;            // both VITE_ vars non-empty
  function getAccountApi(): Promise<AccountApi | null>; // null if unconfigured; dynamic import of supabase-js; memoized
  class AccountError extends Error { code: 'network' | 'invalid-code' | 'rate-limited' | 'unknown' }
  ```
  Supabase client created with `auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true, storageKey: 'theoguit.auth' }`.
- [ ] **Step 1: Write failing tests** with `vi.mock('@supabase/supabase-js')`: `getAccountApi()` resolves `null` when env vars are empty (use `vi.stubEnv`); configured → client created once (memoized); `verifyCode` maps Supabase error status 400/`otp_expired` to `AccountError('invalid-code')`, 429 to `'rate-limited'`, fetch TypeError to `'network'`; `pushProgress` calls upsert with `{ user_id, state, version: 1 }` and `onConflict: 'user_id'`; `fetchProgress` returns `null` when no row.
- [ ] **Step 2–4:** FAIL → implement → `npm run lint && npm test` PASS; `npm run build` and confirm supabase-js is in a separate chunk (not in the entry chunk: check `dist/assets` entry file does not contain `supabase`).
- [ ] **Step 5:** Commit `feat(account): lazy Supabase account API`.

---

### Task 4: SyncService

**Files:** Create `src/account/sync.ts`, `src/account/useAccount.ts`; Test `tests/account/sync.test.ts`; Modify `src/main.tsx` or `src/App.tsx` (start sync on boot when configured).

**Interfaces:**
- Consumes: Task 2 `mergeProgress`, `replaceProgress`; Task 3 `AccountApi`.
- Produces:
  ```ts
  type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
  interface SyncService {
    start(): Promise<void>;        // currentUser → if signed in: pull+merge; subscribes onChange, window 'online', store changes
    syncNow(): Promise<void>;
    onSignedIn(user: AccountUser): Promise<void>; // applies ownership rules then pull/merge/push
    signOut(): Promise<void>;       // api.signOut; local ownerId=null; local data kept
    deleteAccount(): Promise<void>; // requires navigator.onLine; api.deleteAccount; ownerId=null; local kept
    status(): SyncStatus; lastSyncedAt(): string | null;
    subscribe(cb: () => void): () => void;
  }
  function createSyncService(api: AccountApi, store: StoreApi<AppState>, opts?: { debounceMs?: number; storage?: Storage; online?: () => boolean }): SyncService;
  ```
  Ownership rules (spec §5.3b): local `ownerId` null → merge(local, remote), set ownerId = user.id, push. `ownerId === user.id` → merge, push. `ownerId` other → write local JSON to `theoguit.progress.backup-<oldOwner>`, replace local with remote (or `initialState(locale)` with ownerId set if no remote), push. Dirty flag key `theoguit.sync.dirty` = '1' on any store change while signed in; cleared after successful push. Push debounced (default 1500 ms) after store changes; immediate on `online`. Remote `state` is validated with the same zod `migrate`; invalid remote → treated as no remote (logged), never crashes.
  `useAccount()` hook returns `{ configured, user, status, lastSyncedAt, service }`.
- [ ] **Step 1: Write failing tests** with a fake `AccountApi` (in-memory) and real `createAppStore`:
  - guest local + remote → merged result saved locally and pushed; ownerId set.
  - Review Focus 2: local ownerId 'A', sign in as 'B' → backup key `theoguit.progress.backup-A` holds A's state, local equals B's remote, no merge (B's xpTotal unchanged).
  - Review Focus 1: signed in, `online()` false, finishLesson → dirty='1', no push; flip online + dispatch `online` event → one push, dirty cleared.
  - push failure → status 'error', dirty stays '1'.
  - signOut → ownerId null, progress unchanged.
  - deleteAccount while offline → rejects with AccountError('network'), api not called.
  - invalid remote state → local untouched, push of local happens.
- [ ] **Step 2–4:** FAIL → implement (fake timers for debounce) → PASS; `npm run lint && npm test`.
- [ ] **Step 5:** Commit `feat(account): sync service with guest merge and ownership rules`.

---

### Task 5: Account UI

**Files:** Create `src/ui/account/AccountSection.tsx`, `src/ui/account/account.css`; Modify `src/ui/screens/SettingsScreen.tsx`, `src/ui/lesson/EndScreen.tsx` (one-time hint), locales; Test `tests/ui/account/AccountSection.test.tsx`, extend `tests/ui/lesson/EndScreen.test.tsx` (or the existing end-screen test file).

**Interfaces:**
- Consumes: Task 4 `useAccount()`, `SyncService`.
- Produces: Settings section "Save my progress" / "Sauvegarder ma progression" with states:
  1. unconfigured → text `account.unavailable`.
  2. signed out → email input (type=email, autocomplete=email) + "Send me a code" → state "check your email" with a 6-digit code input (inputmode=numeric, autocomplete=one-time-code, pattern `\d{6}`) + "Sign in" + "Use another email"; errors mapped from `AccountError.code` to friendly keys.
  3. signed in → email, status line (`account.status.synced` "Synced {{time}}" with relative time, `offline` "Will sync when online", `error` "Sync failed — Retry"), buttons Sync now, Download my data (JSON blob download `theoguit-progress-YYYY-MM-DD.json` containing `{ exportedAt, account: {email}, progress }`), Sign out, Delete my account (ConfirmDialog, disabled with hint when offline).
  End screen: after the 3rd completed lesson (count of skills with level ≥ 1 ≥ 3), when accounts are configured, not signed in, and localStorage `theoguit.hint.account` not set → small dismissible card linking to `/settings#account`; dismissing or tapping sets the key.
- [ ] **Step 1: Write failing tests** with a fake service: send code → verify with '123456' → signed-in view shows email; invalid code shows the invalid-code message; export triggers a download with the JSON shape; delete asks for confirmation and calls service.deleteAccount; offline disables delete; unconfigured shows unavailable text. End-screen hint appears once and not after dismissal.
- [ ] **Step 2–4:** FAIL → implement (+ en/fr keys) → `npm run lint && npm test` PASS.
- [ ] **Step 5:** Commit `feat(ui): account section with code sign-in, sync status, export and delete`.

---

### Task 6: Mic detectors and fixtures

**Files:** Create `src/mic/pitch.ts`, `src/mic/chroma.ts`, `src/mic/detector.ts`, `scripts/render-fixtures.mjs`, `tests/fixtures/audio/*.wav` + `tests/fixtures/audio/README.md` (provenance: rendered from public/samples, CC-BY 3.0 credit); Test `tests/mic/pitch.test.ts`, `tests/mic/chroma.test.ts`, `tests/mic/detector.test.ts`, helper `tests/mic/wav.ts` (tiny WAV reader).

**Interfaces:**
- Produces:
  ```ts
  // pitch.ts
  function detectPitch(buf: Float32Array, sampleRate: number): { freq: number; clarity: number } | null; // pitchy McLeod
  function freqToMidi(f: number): number; // float midi
  // chroma.ts
  function chromaFromSpectrum(mags: Float32Array, sampleRate: number, fftSize: number): number[]; // 12 bins, C=0, max-normalized, E2..E6 (82–1319 Hz)
  function verifyChord(chroma: number[], expected: PitchClass[], o?: { presence?: number; leak?: number }): { ok: boolean; heard: PitchClass[]; missing: PitchClass[] };
  // detector.ts
  // MicTarget is declared (type only) in src/content/types.ts by this task, so content (Task 8) and mic share it:
  type MicTarget = { kind: 'note'; pc: PitchClass } | { kind: 'chord'; pcs: PitchClass[] } | { kind: 'power'; pcs: [PitchClass, PitchClass] };
  type DetectState = { state: 'listening' } | { state: 'correct' } | { state: 'close'; heard: PitchClass[]; missing: PitchClass[] } | { state: 'timeout' };
  interface Frame { time: number; samples: Float32Array; spectrum: Float32Array; sampleRate: number; fftSize: number; rms: number }
  function createDetector(target: MicTarget, calib: { noiseRms: number }): { push(f: Frame): DetectState };
  ```
  Rules (thresholds are builder-tunable constants exported from `detector.ts`): frames with `rms < max(3 × noiseRms, 0.01)` are silence; note correct when pitch-class matches with clarity ≥ `NOTE_CLARITY` (start 0.9) for ≥ 300 ms continuous; chord correct when `verifyChord.ok` (start presence 0.25, leak 0.35) for ≥ 400 ms; `close` reported after 1.5 s of sustained non-silent sound that isn't correct, with heard/missing from the last chroma; `timeout` after 10 s from first push with no correct.
- Fixtures (rendered by `scripts/render-fixtures.mjs` using Playwright Chromium + `OfflineAudioContext` loading `public/samples/guitar-acoustic/*.mp3`, mono 16 kHz, 2.5 s): single notes E2, A2, G3, B3, E4 and C4; chords C, G, Am, E (strummed, 25 ms per string, open voicings from `OPEN_CHORDS`); power chords A5 (root string 6) and E5; wrong chord (C when E expected — reuse files); silence; white noise (-30 dBFS); E chord + noise at -25 dBFS. Commit the WAVs (each < 100 KB).
- [ ] **Step 1: Write failing tests** feeding fixtures through a test helper that slices the WAV into frames (4096-sample hops, FFT via a small radix-2 implementation in `tests/mic/fft.ts` to mimic AnalyserNode magnitudes):
  - each note fixture → `correct` for its pitch class, not `correct` for a neighbour pitch class.
  - each chord fixture → `correct` for its chord; the C fixture with target E major → not `correct` (`close` with missing including G♯).
  - power chords → `correct` for A5/E5.
  - Review Focus 4: silence and noise → never `correct` for any of 12 note targets and all chord targets; reach `timeout` at 10 s.
  - E chord + noise → `correct`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** `npm run fixtures` (new script) to render WAVs; implement detectors; tune constants until tests pass. **Step 4:** `npm run lint && npm test` PASS.
- [ ] **Step 5:** Commit `feat(mic): pitch and chord detectors with rendered fixtures`.

---

### Task 7: Mic input, calibration and tuner

**Files:** Create `src/mic/input.ts`, `src/mic/calibration.ts`, `src/ui/mic/TunerScreen.tsx`, `src/ui/mic/CalibrationScreen.tsx`, `src/ui/mic/mic.css`; Modify `src/routes.tsx` (`/tuner`, `/mic-setup`), `src/ui/screens/SettingsScreen.tsx` (Tuner link), locales; Test `tests/mic/input.test.ts`, `tests/ui/mic/Tuner.test.tsx`, `tests/ui/mic/Calibration.test.tsx`.

**Interfaces:**
- Produces:
  ```ts
  // input.ts
  type MicError = 'denied' | 'unavailable' | 'unknown';
  interface MicInput { frames(cb: (f: Frame) => void): () => void; stop(): void }
  function openMic(): Promise<MicInput>; // getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}}), AnalyserNode fftSize 8192, polled ~20 Hz via requestAnimationFrame/interval; throws MicOpenError {code: MicError}
  // calibration.ts
  interface Calibration { noiseRms: number; at: string }
  function loadCalibration(): Calibration | null; function saveCalibration(c: Calibration): void; // key 'theoguit.mic', try/catch
  ```
  `src/mic/index.ts` re-exports and is the ONLY module imported dynamically by UI (`await import('../../mic')`).
  Tuner: big nearest-note name (user naming), cents needle −50…+50, "In tune" (✓ + text) when |cents| ≤ 10; string reference row E A D G B E (tokens) tappable to play reference via `useAudio().play`.
  Calibration (spec §6.1): step 1 explanation + "Allow microphone" → step 2 "Stay quiet" 1 s measuring median RMS → step 3 "Play open string 6" (detector note E, 5 s, shows ✓) → step 4 "Strum an E chord" (detector chord E, 8 s) → done; `saveCalibration`. Steps 3–4 may be skipped ("Skip") but step 2 is required. Denied/unavailable → friendly message + back.
- [ ] **Step 1: Write failing tests**: input with a mocked `navigator.mediaDevices.getUserMedia` rejecting `NotAllowedError` → `MicOpenError('denied')`, missing `mediaDevices` → 'unavailable'; calibration load/save round-trip and corrupt value → null; Tuner renders note name and "In tune" from an injected fake frame source (components accept an optional `micFactory` prop for tests); Calibration completes with fake frames and saves noiseRms.
- [ ] **Step 2–4:** FAIL → implement (+ en/fr keys) → PASS; `npm run build` and confirm `pitchy` is not in the entry chunk.
- [ ] **Step 5:** Commit `feat(mic): microphone input, calibration and tuner`.

---

### Task 8: Play exercises (content)

**Files:** Modify `src/content/types.ts`, `src/content/check.ts`; Create `src/content/templates/play.ts`; Modify `src/content/templates/index.ts`, `src/content/curriculum.ts`, `src/ui/lesson/runner.ts`, locales; Test `tests/content/templates/play.test.ts`, extend `tests/ui/lesson/runner.test.ts`.

**Interfaces:**
- Produces:
  - `Exercise` union gains `{ type: 'play'; target: MicTarget; fallback: Exercise }` (fallback is never itself `play`); `Answer` gains `{ type: 'play'; result: 'correct' | 'override' }` (override = "The app was wrong"). `checkAnswer` for play → `{ correct: true }` for both results; `MicTarget` already exists in `src/content/types.ts` (Task 6).
  - Templates (ids, skillId, fallback template): `play-note-low` (G2-1, fallback = `note-on-string` exercise for strings 6/5), `play-note-upper` (G5-1, fallback `note-on-string-upper`), `play-chord` (G3-1, fallback `open-chord-name`, prompt media = chord diagram), `play-power` (G8-1, fallback `power-name`). Item ids: `play-note:<pc>`, `play-chord:<name>`, `play-power:<root>`. Prompts `ex.play-note.prompt` "Play {{note}} on string {{string}}", `ex.play-chord.prompt` "Play {{chord}}", `ex.play-power.prompt` "Play {{chord}}" (+ fr).
  - Lesson field `micTemplates?: { templateId: string; share: number }[]` on G2-1, G3-1, G5-1, G8-1 with `share: 0.3`.
  - `buildLessonExercises(lesson, rng, opts?: { mic?: boolean })`: when `mic`, replace `round(share × count)` exercises of the lesson with play exercises (stamped with lesson.id like others); when not, identical to today. Review/test-out never include play exercises (Stage 2).
- [ ] **Step 1: Write failing tests**: 200 seeds per play template: target pcs equal the fallback's correct answer pitch classes (note: accept pcs; chord: `chordNotes` pcs; power: root+5th); fallback type is not 'play'; item id format; keys exist en+fr. Runner: G3-1 with `mic:true` → 3 of 10 exercises are `play` (10 × 0.3), all `skillId === 'G3-1'`; `mic:false` → zero play exercises and same output as before for the same seed.
- [ ] **Step 2–4:** FAIL → implement → `npm run lint && npm test` PASS (content validation test must still pass; extend `validateContent` to check micTemplates ids exist).
- [ ] **Step 5:** Commit `feat(content): play-it exercises with tap fallbacks`.

---

### Task 9: Mic mode in lessons

**Files:** Create `src/ui/mic/MicToggle.tsx`, `src/ui/mic/PlayExercise.tsx`; Modify `src/ui/exercises/ExerciseView.tsx`, `src/ui/lesson/LessonScreen.tsx`, `src/store/appStore.ts`, `src/game/xp.ts`, locales, `src/ui/e2eHook.ts` (answer for play = `{type:'play', result:'correct'}`); Test `tests/ui/mic/PlayExercise.test.tsx`, `tests/ui/lesson/LessonScreen.test.tsx` (extend), `tests/game/xp.test.ts` (extend), `tests/store/appStore.test.ts` (extend).

**Interfaces:**
- Consumes: Tasks 6–8.
- Produces:
  - `xp.ts`: `XP_MIC_BONUS = 5`; `lessonXp(results: { firstTry: boolean; mic?: boolean }[])` adds 5 per result with `mic === true` (a mic-verified correct answer, first try or not); `base`/`bonus` unchanged, new field `micBonus`; `total` includes it.
  - `FinishInput.results[]` gains optional `mic?: boolean`.
  - Session mic state in appStore (NOT persisted): `micMode: boolean`, `setMicMode(on: boolean)`.
  - `MicToggle` in the lesson top bar: "🎸 Guitar in hand" switch (role=switch). Turning on: if no calibration → navigate to `/mic-setup?return=<path>`; else `openMic()`; on `MicOpenError` → toggle off + inline message `mic.denied` / `mic.unavailable` (Review Focus 3).
  - Lesson builds exercises with `{ mic: micMode }` at start (toggle mid-lesson affects only exercises not yet shown: play exercises shown while mic is off render their fallback).
  - `PlayExercise`: shows prompt (+ chord diagram), listening indicator (animated, reduced-motion safe), states from the detector; `correct` → submits `{type:'play', result:'correct'}` and marks result `mic: true`; `close` → shows heard ✓ / missing – note names (user naming) + "Try again" (restarts detector, not a miss); `timeout` → "Try again" + "Use the screen instead"; always-visible links: "Use the screen instead" (renders the fallback exercise in place; answered normally; result `mic: false`), "The app was wrong" (visible after any non-correct state; submits `{type:'play', result:'override'}`, `mic: false`, calls `recordMicReport`).
  - Feedback for mic-correct shows "+5 mic bonus".
- [ ] **Step 1: Write failing tests** (inject a fake detector/mic via a context provider `MicProvider` with test factory): correct → onSubmit play/correct and result mic true; close shows missing names and no submit; override → submit override + report recorded; use-screen renders fallback and its answer is submitted with mic false; denied mic → toggle off + message, lesson still answerable; `lessonXp([{firstTry:true,mic:true}, {firstTry:true}])` → total 10+10+10 bonus perfect + 5 = 35; finishLesson passes mic flags through.
- [ ] **Step 2–4:** FAIL → implement → `npm run lint && npm test` PASS.
- [ ] **Step 5:** Commit `feat(mic): guitar-in-hand mode in lessons with play-it feedback`.

---

### Task 10: End-to-end for accounts and mic

**Files:** Create `e2e/account.spec.ts`, `e2e/mic.spec.ts`, `e2e/supabase-mock.ts`; Modify `playwright.config.ts` (e2e build gets fake `VITE_SUPABASE_URL=http://localhost:54321` and anon key `e2e-anon`; chromium launch args `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`; mic spec sets `--use-file-for-fake-audio-capture=<fixture>` via a dedicated project or `test.use({ launchOptions })`).

**Interfaces:**
- `supabase-mock.ts`: `mockSupabase(page, opts)` uses `page.route('http://localhost:54321/**')` to emulate `/auth/v1/otp` (200), `/auth/v1/verify` (200 with a fake session for code '123456', 400 otherwise), `/auth/v1/user`, `/auth/v1/logout`, `/rest/v1/progress` (GET/POST upsert into an in-memory row), `/functions/v1/delete-account` (204). Exposes `remoteRow()` for assertions.
- [ ] **Step 1: Write e2e tests**:
  - account: guest finishes T1-1 → Settings → send code → enter 123456 → signed in, status synced, remote row has xpTotal 110; second browser context (new storage) signs in with same email → home shows T1-1 done; delete account → confirm → remote row gone (mock), local progress still shown.
  - account offline: signed in, `context.setOffline(true)`, finish a lesson → status "Will sync when online"; back online → remote row updated.
  - mic (chromium only, fake capture from `tests/fixtures/audio/chord-C.wav`): calibration (skip steps 3–4 allowed) → G3-1 with mic on → reach a play exercise for C (seeded; or use `__theoguitAnswer` to find one and the fixture matching it — choose a seed where the first play exercise is C) → shows correct within 10 s.
  - axe: Settings account section (signed-out and signed-in), Tuner screen → no serious/critical violations.
- [ ] **Step 2:** `npm run e2e -- --trace off` → fix root causes in owning modules until green (unit tests too).
- [ ] **Step 3:** Commit `test(e2e): accounts with mocked Supabase, mic mode with fake capture`.

---

### Task 11 (controller only): Provision Supabase and deploy to Netlify

Done by the controller with the Supabase and Netlify tools, not a subagent; each outward step is shown to the owner when executed.

- [ ] Pause project `halcova-test` (owner-approved in design).
- [ ] Create project `theoguit` (org `curly-black-dinosaur`, region `eu-west-1`, free plan); wait for ACTIVE_HEALTHY.
- [ ] Apply `supabase/migrations/0001_progress.sql`; deploy `delete-account` with env `ALLOWED_ORIGINS`; run `get_advisors` (security) → no errors.
- [ ] Auth settings: email OTP enabled, magic link + 6-digit code, Site URL = Netlify URL, redirect URLs include Netlify URL + `http://localhost:5173` + `http://localhost:4173`.
- [ ] Netlify: create/link site for the repo `main` branch, build `npm run build`, publish `dist`, env `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable key from `get_publishable_keys`); deploy after the Stage 2 PR merges (owner approves first deploy).
- [ ] Smoke test on the live URL with Playwright: app loads, offline works, Settings shows the account section (configured). Sign-in email itself is verified by the owner (real inbox).
- [ ] Owner checklist in the PR: real-guitar mic check on a phone (tuner, E chord, C chord, power chord A5), iPhone audio unlock, sign-in on phone via code.
