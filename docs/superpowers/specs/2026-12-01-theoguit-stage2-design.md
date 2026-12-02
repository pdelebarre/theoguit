# Theoguit Stage 2 — Design

*Date: 2026-12-01 · Status: draft for approval · Builds on
`2026-11-29-theoguit-design.md` (Stage 1 shipped, merged in PR #1).*

Markers: **[decided]** = decided by the owner; **[call]** = designer's
proposal; **[builder]** = left to the builder.

---

## 1. Intent

Stage 2 adds the two things that turn Theoguit from a quiz into practice
on a real instrument, and from a single-device toy into something people
keep:

1. **Mic mode (beta)** — "guitar in hand": the app listens and checks the
   note or chord the learner plays. **[decided]**
2. **Accounts** — optional sign-in so progress survives a new phone and
   syncs across devices, with GDPR export and delete. **[decided]**

Guest mode stays the default; nobody has to sign in or own a guitar to
learn. **[decided]**

## 2. Goals, non-goals, anti-goals

**Goals**
- Mic checks single notes, open chords (C A G E D Am Em Dm) and power
  chords, with a tuner and a one-time calibration. **[decided]**
- Email magic-link sign-in; guest progress merges into the account;
  progress syncs across devices; data export and account deletion.
  **[decided]**

**Non-goals (Stage 2)**
- Google / Apple sign-in (Google can be added later; owner must create an
  OAuth client). **[decided]**
- Open-ended chord recognition ("what did I play?"). The app only verifies
  what it asked for.
- Barre and seventh chords in mic mode (later stage).
- Leaderboards, friends, server-side analytics of progress.
- The other five languages (Stage 3).

**Anti-goals**
- Mic mode must never be required: every "Play it" exercise has the tap
  version as fallback, and mic mode is off by default.
- A mic misjudgement must never cost the learner: borderline = "try
  again", never a miss; "the app was wrong" always counts as correct.
- No audio leaves the device. Nothing is recorded or uploaded.
- Never lose progress: merges keep the best of both sides; sign-out keeps
  a local copy.
- No Halcova data or users mixed with Theoguit (own Supabase project).

## 3. Constraints

- Hosting stays ~$0: Supabase **free** plan. The owner's org already has
  two active projects (`halcova`, `halcova-test`); the free plan allows two
  active per org. **[decided: pause `halcova-test`, create a new
  `theoguit` project]** in an EU region (EU audience; `eu-west-1` like the
  owner's other projects). **[call]**
- Supabase's built-in email sender is rate-limited (a few emails/hour) —
  fine for testing; a custom SMTP (e.g. Resend, free tier) is a settings
  change the owner can make later, no code change. **[decided]**
- Offline-first stays: the app must work fully offline; sync happens when
  online.
- Client may only hold the **publishable (anon) key**; anything needing the
  service role (account deletion) runs server-side.
- All Stage 1 global constraints still hold (EN/FR strings in both locale
  files, mobile-first, 44px targets, color never sole signal, reduced
  motion, no third-party runtime calls except the app's own Supabase
  project).

## 4. Approaches considered

**Server storage of progress**

| | Approach | Trade-off |
|---|---|---|
| **A** | One row per user holding the whole progress JSON, row-level security "own row only"; merging done client-side with the tested game code | Simplest; export/delete trivial; no cross-user queries (leaderboards would need a later change) |
| B | Normalized tables (skills, items, achievements…) | Ready for leaderboards/stats, ~3× the work and harder sync |

**Picked: A. [decided]**

**Hearing the guitar**

| | Approach | Trade-off |
|---|---|---|
| **A** | `pitchy` (McLeod pitch method) for single notes + own 12-bin chroma (pitch-class energy) from the Web Audio FFT for chords | Tiny (~5 KB), real-time, fully testable with recorded fixtures |
| B | Meyda library for chroma | Ready-made but ~30 KB for ~60 lines of code |
| C | ML pitch model (CREPE/ml5) | Several MB, slow on phones, no chord help |

**Picked: A. [decided]**

## 5. Accounts and sync

### 5.1 User flow **[decided; wording is a call]**
- Settings → new section **"Save my progress"**: email field → "Send me a
  link" → "Check your email" state. The email contains **both** a magic
  link and a **6-digit code**; the app shows a code field so sign-in also
  works when the link opens in another browser (e.g. an installed iOS PWA,
  which opens email links in Safari, not the app). **[call]**
- Signed in: section shows the email, **Sync now**, **Download my data**,
  **Sign out**, **Delete my account** (confirm dialog, type-free: a clear
  second step).
- A small sync status line: "Synced just now" / "Will sync when online" /
  "Sync failed — retry".
- Home and lessons are unchanged; no sign-in prompts in the learning flow
  (one gentle hint on the end screen after the 3rd completed lesson:
  "Save your progress across devices →", dismissible, shown once).
  **[call]**

### 5.2 Server **[call]**
- New Supabase project `theoguit`; Auth: email OTP/magic link only,
  signups enabled, Site URL + redirect URLs: `http://localhost:5173`,
  `http://localhost:4173` now; the production Netlify URL is added when the
  app is deployed (owner's go-ahead).
- Table `public.progress`: `user_id uuid primary key references
  auth.users(id) on delete cascade`, `state jsonb not null`,
  `version int not null`, `updated_at timestamptz not null default now()`.
- RLS on; policies: select / insert / update where `auth.uid() = user_id`.
  No delete policy for clients (deletion goes through the function).
- Edge Function `delete-account`: called from the client with the user's
  session JWT (CORS limited to the app origins), verifies it, deletes the
  auth user with the service role (row cascades), returns 204.
- **Provisioning** (pause `halcova-test`, create `theoguit`, apply the
  migration, deploy the function, set auth URLs) is done by the controller
  through the Supabase tools once this design is approved; implementers
  build against a mocked client and the app runs guest-only when the
  `VITE_SUPABASE_*` env vars are absent. **[call]**
- Migrations live in the repo (`supabase/migrations/*.sql`,
  `supabase/functions/delete-account/`) and are applied via the Supabase
  tooling; `get_advisors` security check must be clean.

### 5.3 Client **[call]**
- `@supabase/supabase-js` (pinned). Config from `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY`; if missing, the account section shows
  "Accounts unavailable" and the app works as Stage 1 (guest only).
- New `ProgressStore` implementation layered on the local one:
  local save is synchronous as today; a `SyncService` pushes the latest
  state after each lesson / settings change (debounced) and on the
  `online` event, and pulls + merges on app start and after sign-in.
- A `dirty` flag (local) marks unsynced changes; nothing is lost if the
  app closes offline.
- `ProgressState` gains `updatedAt: string` (ISO) — optional in the zod
  schema with a default, so existing saves load (same pattern as
  `soundOn`).

### 5.3b Ownership on this device **[call]**
- Local state records `ownerId` (account id) once it has been synced.
- First sign-in on a device whose local state has no `ownerId` (guest):
  **merge** guest progress into the account.
- Sign-in with an account different from the local `ownerId`: **no
  merge** — the account's progress replaces local; the previous local
  state is kept in a backup key (`theoguit.progress.backup-<ownerId>`).
- Sign out: local state stays on the device as guest data (ownerId
  cleared), so the person keeps learning offline; signing back into the
  same account merges again (harmless: merge is idempotent).
- Delete account: server data is deleted; the device keeps its local copy
  as guest data. Delete is disabled while offline.

### 5.4 Merge rule **[decided: keep the best of both]**
`mergeProgress(a, b): ProgressState` — pure, commutative, idempotent,
unit-tested:
- `xpByDay`: per day, max of the two; `xpTotal`: max of the two totals.
  (Known trade-off: lessons done offline on two devices on the same day
  don't add up — acceptable; nothing is lost that was synced.)
- `streak`: the side with the later `lastDay` (tie: higher `current`);
  `best` = max; `freezes` = max.
- `skills[id]`: higher `level`; tie → later `lastPracticed`; the chosen
  side's `intervalDays`/`lowReviews` come along.
- `items[id]`: `seen` = max, `correct` = max, `lastSeen` = later, `skillId`
  from the later side. **[call]**
- `achievements`: union, earliest date per id.
- `placement[track]`: max.
- `settings` (all of them, incl. locale and naming — they sync): from the
  side with the later `settingsUpdatedAt` (a separate timestamp bumped
  only by settings changes, so a lesson on one device never overwrites
  another device's settings). **[call]**
- `micReports`: union by id, newest 50 kept.
- New optional fields (`updatedAt`, `settingsUpdatedAt`, `ownerId`,
  `micReports`) get zod defaults; `version` stays 1 (no breaking
  migration in Stage 2). `xpTotal` and `xpByDay` are merged separately;
  the daily goal reads `xpByDay`, achievements read `xpTotal`.

## 6. Mic mode

### 6.1 Entry and setup **[decided; details call]**
- Lesson screen top bar: **🎸 Guitar in hand** toggle, off by default,
  remembered for the session only.
- First time on: mic permission prompt (explained first: "Theoguit listens
  only while this is on. Audio never leaves your phone.") → **tuner**
  (shows nearest note + cents, needle, "in tune" at ±10 cents) →
  **calibration**: stay silent 1 s (noise floor), play open string 6
  (level + detection check), strum an E chord (chroma check). Calibration
  stored locally (not synced: device-specific).
- Permission denied or no mic → friendly message; toggle turns off;
  everything stays in tap mode.
- Tuner also reachable from Settings → "Tuner" at any time.

### 6.2 "Play it" exercises **[decided]**
New exercise type `play`:
- `play-note` — "Play {note} on string {s}" (G2 strings 6/5; G5 strings
  1–4). Accepts the right pitch class in **any octave** (the app cannot
  tell strings apart; beginners often play another octave). **[call]**
- `play-chord` — "Play {chord}" for open chords (G3), showing the chord
  diagram.
- `play-power` — "Play {chord5}" for power chords (G8), root on string 6
  or 5.
- Each `play` exercise carries a **tap fallback** (the existing template's
  exercise). With mic mode off the lesson simply uses the fallback, so
  lessons are unchanged for tap users.
- Lessons G2-1, G3-1, G5-1, G8-1 get "Play it" variants mixed in (≈30% of
  exercises) when mic mode is on. **[call]**

### 6.3 Detection **[decided approach; thresholds are builder]**
- Mic via `getUserMedia({ audio: { echoCancellation: false,
  noiseSuppression: false, autoGainControl: false } })` →
  `AnalyserNode` (fftSize 8192) polled at ~20 Hz (no AudioWorklet needed
  at this scale). **[call]**
- **Notes:** `pitchy` on the time-domain buffer; accept when clarity ≥
  threshold and the detected pitch class matches for ≥ 300 ms.
- **Chords:** 12-bin chroma from FFT magnitudes (E2–E6 range, harmonic
  weighting), normalized. Verified when every expected pitch class is
  ≥ `presence` of the max bin and every non-chord pitch class is ≤
  `leak`, sustained ≥ 400 ms. Power chords: root and fifth present (octave
  allowed). **[builder: thresholds tuned on fixtures]**
- Result states: `listening` → `correct` | `close` (some chord tones
  missing → "try again" + which tones were heard/missing) | `timeout`
  (10 s → "try again or tap ‘Use the screen instead’").
- The detector is a pure module (input: Float32Array buffers / FFT
  frames) tested with **audio fixtures rendered offline from the app's
  own CC-BY guitar samples** (single notes; chords = mixed samples with
  strum offsets; wrong chords; silence; added noise). **[call]** These
  cannot prove real-guitar thresholds on phones, so mic mode ships as
  **beta** and the owner does a short manual check on a real guitar +
  phone (listed in the PR).
- The mic engine and `pitchy` are **lazy-loaded** (dynamic import) only
  when mic mode is first turned on; the Supabase client is lazy-loaded
  when the account section or a sync is first needed. **[call]**

### 6.4 Feedback **[decided]**
- Correct: same celebration as Stage 1 + "+5 mic bonus".
- `close`: shows the chord tones heard (✓) and missing (–) by name in the
  user's naming; "try again"; never counts as a miss.
- **"The app was wrong"** button on any non-correct mic result: counts the
  exercise correct (first-try if it was the first attempt) **without the
  mic bonus** (so it can't be farmed), records a report (6.6).
- **"Use the screen instead"**: switches that exercise to its tap
  fallback; answered normally, no mic bonus.

### 6.5 XP **[decided]**
- Mic-answered exercise correct: normal XP + `XP_MIC_BONUS = 5`.
- Perfect-lesson bonus unchanged.

### 6.6 Reports **[call]**
- `micReports`: list of `{ id, exerciseItemId, kind, at }` kept locally
  (max 50, oldest dropped) and synced with the account (helps the owner
  tune later). No audio stored.

## 7. Delivery

One stage, shippable as one PR, built in this order **[call]**:
1. Supabase project + migration + function (owner approves the pause and
   creation when executed).
2. Merge function + sync service + account UI + export/delete.
3. Mic engine (tuner, calibration, detector with fixtures).
4. "Play it" exercises + lesson toggle + feedback + XP.
5. e2e: sign-in flow with a mocked Supabase; mic flow with a fake
   MediaStream fed from fixtures (Chromium `--use-file-for-fake-audio-capture`
   or an injected stream).
6. **Deploy to Netlify [decided]**: create/connect a Netlify site for the
   repo through the Netlify connector (owner approves the first deploy),
   set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` as build env vars,
   add the production URL to Supabase Auth Site URL + redirect URLs, and
   smoke-test sign-in (code + link) on the live site. The owner then does
   the real-guitar mic check on a phone.

## 8. Left to the builder
- Detection thresholds, polling rate, smoothing.
- Exact UI layout of tuner and calibration (playful, consistent with
  Stage 1 identity).
- Audio fixture sourcing (self-made or openly licensed, license recorded).
- Debounce timings for sync.

## 9. Open items for the owner (not blocking the build)
- Optional: custom SMTP (Resend) for real-user email volume.
