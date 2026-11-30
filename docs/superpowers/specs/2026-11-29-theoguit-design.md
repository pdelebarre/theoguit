# Theoguit — Design

*Date: 2026-11-29 · Status: approved (owner delegated remaining choices)*

A free, playful, Duolingo-style web app that teaches guitar players music
theory, from absolute beginner to advanced, in seven languages, with an
optional mode where the app listens to the learner's real guitar.

Markers used below: **[decided]** = decided by the owner in conversation;
**[call]** = proposal by the designer, open to correction; **[builder]** =
left to the builder.

---

## 1. Intent and why

- Guitarists of every level want theory for four reasons: **improvising**,
  **writing songs**, **understanding the songs they already play**, and
  **following a teacher / lessons**. **[decided: all four]**
- Most theory material is either dry (books, videos) or not tied to the
  fretboard. Theoguit makes it a short daily habit, ties every concept to
  the guitar neck, and checks it on the learner's real instrument.
- The feeling we want after a session: *"I got noticeably better at
  something real on my guitar"*, not just *"I protected my streak."* **[call]**

## 2. Goals, non-goals, anti-goals

**Goals**
- Public audience, beginner → advanced. **[decided]**
- Help each user find their level quickly (placement). **[decided]**
- Gamified like Duolingo: streaks and XP. **[decided]**
- Seven languages at launch: FR, EN, NL, DE, ES, IT, PT. **[decided]**
- Mic mode that checks single notes **and chords** played on a real guitar. **[decided]**
- Playful look and feel, like Duolingo. **[decided]**
- Free side project now; freemium possible later. **[decided]**

**Non-goals (for now)**
- Payments, subscriptions, ads.
- Leagues, friends, chat, leaderboards (later, when there are enough users).
- Teaching guitar *technique* (strumming, picking hand, posture). This app
  teaches theory and its application on the neck.
- Native iOS/Android store apps (a web app can be wrapped later).
- Open-ended "what chord did I just play?" recognition. The app only checks
  what it asked for.

**Anti-goals (failure even if it "works")**
- **No hearts or any lockout after mistakes.** **[decided]** Mistakes never
  stop a session.
- No pay-to-continue mechanics, even later in freemium (no buying streak
  freezes, no buying retries). **[call]**
- Mic mode must never be required: someone without a guitar at hand can
  always do any lesson by tapping. **[call]**
- No copying Duolingo's identity (owl, signature green, character style,
  names). Playful, but original. **[call]**
- Wrong theory is a failure. All generated content comes from a tested
  theory engine; correctness beats speed.

## 3. Constraints

- Hosting cost close to $0/month while it is a side project.
- Must work well on a phone browser first (daily-habit use), and also on
  desktop.
- Must work in current Chrome, Safari (incl. iOS), Firefox, Edge.
- Content volume is large (hundreds of lessons × 7 languages); the content
  system must keep translation work small.
- Must be structured so a premium tier can be added later without a
  rewrite.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A** | Installable web app (PWA): React + TypeScript + Vite, Supabase for accounts and progress, Netlify hosting | Cheapest, simplest, one codebase. Mic in mobile browsers is slightly less smooth than native; iOS Safari has audio quirks. |
| B | Next.js full-stack with own database | Better search-engine visibility for lesson pages in 7 languages; more moving parts and hosting cost than needed now. |
| C | Native mobile (Expo / React Native) | Best mic handling, app-store presence; not a web app, store fees and reviews, two platforms. |

**Picked: A.** **[decided]** It fits "free side project, maybe freemium
later" at the lowest cost and does not close the door to B (add a
pre-rendered marketing site) or C (wrap the PWA) later.

## 5. Product design

### 5.1 Structure: two tracks + application paths

**Theory track** (instrument-neutral concepts) and **Guitar track** (the
same concepts on the fretboard). Units in one track unlock matching units
in the other ("learn the idea, then find it on the neck").

Proposed curriculum map **[call — the builder/author may refine the unit
split; the order and level bands are the intent]**:

| Level | Theory track | Guitar track |
|---|---|---|
| 1 · Beginner | Note names, sharps/flats, octaves · Steps (half/whole) · Rhythm basics (beat, 4/4, note values) | Strings and frets · Notes on strings 6 & 5 · Open chords: names and shapes · Reading tab and chord diagrams |
| 2 · Beginner+ | Intervals (names, sizes, sound) · Major scale formula · Keys and key signatures (basic) | All notes on the neck · Interval shapes · Major scale in one position · Power chords and root positions |
| 3 · Intermediate | Triads (maj/min/dim/aug) · Diatonic chords and Roman numerals · Circle of fifths · Minor scales (natural, harmonic, melodic) | Triads on string sets · Barre chord families (E- and A-shape) · Pentatonic boxes 1–5 · Common progressions (I–IV–V, I–V–vi–IV, ii–V–I) |
| 4 · Intermediate+ | Seventh chords · Harmonic function (tonic/subdominant/dominant) · Cadences · Reading standard notation | CAGED system · Seventh-chord voicings (drop 2, shell voicings) · Blues scale and 12-bar blues · Arpeggios |
| 5 · Advanced | Modes · Secondary dominants · Borrowed chords / modal interchange · Extensions and alterations (9, 11, 13, b9, #11) | Modes on the neck (3-notes-per-string) · Chord-tone soloing · Extended voicings · Melodic minor and its modes |

**Cross-track unlocking is a soft link, not a hard gate.** **[call]** A
Guitar unit whose Theory unit isn't done shows a "learn the idea first"
badge and a shortcut, but stays playable. Each track's own path is
sequential. Placement and "test out" in one track never lock or unlock
the other. This avoids trapping users who place unevenly.

**Ear training** is woven into both tracks (hear an interval, a chord
quality, a progression), not a separate silo. **[call]**

**Application paths** (unlock once the core is done, roughly end of
level 2; each path has its own short units at levels 3–5): **[decided: all
four goals; split into paths is a call]**
- **Improvise** — which scale over which chord, target notes, phrasing over
  progressions.
- **Songwriting** — building progressions, borrowing chords, melody over
  chords.
- **Analyze songs** — finding the key, Roman-numeral analysis of real
  progressions (progressions only; no copyrighted songs, lyrics, or
  recordings).
- **Lesson-ready** — vocabulary, reading notation and tab, explaining what
  you play.

### 5.2 Lessons and exercises

- A **lesson** = 3–5 minutes: one optional **explanation card** (short
  text + diagram/audio), then 8–15 exercises.
- **Exercise types** (first set) **[call]**:
  1. Multiple choice (text, notation, or audio answers)
  2. Tap the note/position on an interactive fretboard
  3. Build it: place notes on the fretboard to build an interval, chord,
     or scale
  4. Listen and choose (ear training)
  5. Name it: shown a shape/diagram/notation, pick its name
  6. Order it: arrange chords into a progression / notes into a scale
  7. **Play it** (mic mode): play a note or a chord on the guitar
- Every "Play it" exercise has a tap fallback, so the lesson works without
  a guitar.
- Most exercises are **generated from templates by a theory engine**
  (e.g. "find the {interval} above {note}" with randomized, level-limited
  parameters) rather than written one by one. This keeps the curriculum
  large and the translation small.

### 5.3 Placement ("find your level") **[decided: help the user find their level; mechanism is a call]**

- First launch: *"New to guitar theory?"* → start at level 1. *"I know some
  stuff"* → adaptive placement test (~5 minutes, ~20 questions).
- Adaptive: questions get harder after correct answers and easier after
  misses. Run **separately for the Theory and Guitar tracks**, so a user can
  be advanced on chords and a beginner on notation.
- Result: all units below the placed level are marked complete (at bronze
  mastery, so they still appear in review).
- **Test out** of any single unit at any time with a short quiz.
- **Self-correcting:** if review shows repeated misses on "completed"
  material, the app suggests going back to that unit.
- Placement can be retaken from settings.

### 5.4 Game loop **[decided: no hearts, keep streaks and XP; details are calls]**

- **XP** per exercise; bonuses for first-try correct, for mic-mode answers,
  and for perfect lessons.
- **Mistakes cost nothing** except the perfect-lesson bonus. A missed
  question comes back at the end of the lesson until answered correctly.
- **Daily streak** against a daily goal the user chooses (5 / 10 / 20
  minutes or an XP equivalent). **Streak freeze**: earned by play (e.g. one
  per 7-day streak, hold max 2), never bought.
- **What a "skill" is** **[call]**: two layers. (1) A **skill** = one
  lesson-sized concept (e.g. "Notes on string 6", "Minor 3rd by ear");
  mastery, decay and the home-screen display work at this level.
  (2) Each skill tracks **items**, the smallest testable facts (e.g. "G on
  string 6, fret 3"), with per-item correct/miss history. Review sessions
  draw the weakest items from decayed skills; achievements and the "go
  back" prompt read item data.
- **Mastery per skill**: bronze → silver → gold. Skills **decay** with time
  since last practice (spaced repetition). Decayed skills feed a
  **Review** session on the home screen. This is the main pressure in the
  game, instead of hearts.
- **Achievements** tied to real milestones ("Knows every note on string 6",
  "First ii–V–I", "50 chords played into the mic").
- End-of-session screen shows **what you learned/improved**, not only XP.
- Later (not in scope now): weekly leagues, friends.

### 5.5 Mic mode ("guitar in hand") **[decided: notes and chords; method is a call]**

- **Toggle**, off by default; per-session.
- **Setup once:** mic permission → built-in tuner (tune the guitar) →
  calibration (play one note and one chord) to adjust to the mic and room.
- **Single notes:** monophonic pitch detection (e.g. YIN / McLeod via a
  library such as `pitchy`). Checks pitch class and, where the exercise
  asks for a position, the octave.
- **Chords: verification, not recognition.** The app knows which chord it
  asked for. It computes a chroma (pitch-class energy) profile of what it
  hears and compares it against the expected chord's notes, accepting the
  chord if the expected notes are present and wrong notes are weak.
  **[builder: exact algorithm and thresholds, tuned with real recordings]**
- **Feedback:** show which chord tones were heard and which were missing
  or wrong ("no 3rd heard: check your B string").
- **Forgiving:** borderline results count as a retry, not a miss. A
  **"the app was wrong"** button records the case and counts the answer as
  correct.
- Launch mic mode labeled **beta**.
- All audio analysis runs **in the browser**; no audio is uploaded or
  stored. **[call]**

### 5.6 Languages and note names **[decided: 7 languages, fully multilingual]**

- UI and content in **FR, EN, NL, DE, ES, IT, PT** at launch. Language
  picked from browser settings, changeable in settings.
- **Note-name convention** defaults by language, overridable in settings:

  | Language | Default |
  |---|---|
  | EN, NL | C D E F G A B |
  | DE | C D E F G A H (B♭ is written "B") |
  | FR, ES, IT, PT | Do Ré Mi Fa Sol La Si (spelled per language, e.g. "Re" in ES/IT/PT, "Ré" in FR) |

  **Sharps and flats** **[call]**, using each language's usual
  convention, with a short form for fretboard labels and buttons and a
  long form in explanation text:

  | Language | Short (labels) | Long (text) |
  |---|---|---|
  | EN | C♯, E♭, B♭ | C sharp, E flat |
  | DE | Cis, Es, B (= B♭), H | Cis, Es |
  | NL | Cis, Es, Bes, B (= B natural) | Cis, Es |
  | FR | Do♯, Mi♭ | Do dièse, Mi bémol |
  | ES | Do♯, Mi♭ | Do sostenido, Mi bemol |
  | IT | Do♯, Mi♭ | Do diesis, Mi bemolle |
  | PT | Dó♯, Mi♭ | Dó sustenido, Mi bemol |

  Double sharps and flats follow the same pattern (e.g. DE "Fisis", FR
  "Fa double dièse"). Exact spellings get checked by native reviewers
  during translation review.

  Notes are stored internally in one canonical form and rendered in the
  user's convention everywhere (text, fretboard labels, notation captions).
- **Translation workflow** **[call]**: English is the source. The other six
  are drafted (machine-assisted), stored as separate files per language.
  The owner reviews French and English; languages without a fluent
  reviewer launch marked **beta** with a "suggest a better translation"
  link. A glossary of music terms per language is kept so terms stay
  consistent (e.g. "power chord", "barre").
- **[open — see §8]** who reviews NL, DE, ES, IT, PT.

### 5.7 Look and feel **[decided: playful like Duolingo; specifics are calls]**

- Bright palette, rounded shapes, big tap targets, bouncy micro-animations,
  satisfying sounds on correct answers, celebratory end-of-lesson screens.
- **Original mascot**: proposed, a small guitar-pick character with a face
  that reacts to answers. **[call — open to the owner's taste]**
- Home screen: a vertical **path** of unit nodes per track (tabs for
  Theory / Guitar / Paths), streak and XP at the top, Review button.
- Light and dark themes.
- Accessible: color is never the only signal (fretboard markers also use
  shapes/labels), keyboard use on desktop, captions/text alternatives for
  audio-only questions where possible.

### 5.8 Accounts and progress **[call]**

- **Guest first:** users can start immediately; progress is saved on the
  device.
- **Create an account** (email magic link, Google) to sync across
  devices. Sign in with Apple is left out at launch because it needs a
  paid Apple Developer membership (~$99/year); add it if the app grows.
  **[call]** guest progress merges into the account.
- Supabase stores: profile, settings (language, note names, daily goal),
  per-skill mastery and last-practiced time, XP history, streak, and
  achievements.
- Works **offline** for lessons already loaded; syncs when back online.
- GDPR basics from day one (EU audience): privacy page, data export, and
  account deletion.

### 5.9 Freemium readiness **[decided: freemium maybe later; how is a call]**

- Every feature carries a tier flag (`free` / `premium-candidate`) from the
  start; everything is free for now.
- Candidates for a future premium tier: advanced application paths,
  unlimited mic-mode sessions, offline packs, leagues. Core learning
  (all tracks) stays free.

## 6. Technical design (approach A)

- **Frontend:** React + TypeScript, built with Vite, as an installable PWA
  (service worker, offline cache, home-screen install).
- **Theory engine:** a pure TypeScript module (notes, intervals, scales,
  chords, keys, fretboard mapping, note-name rendering per convention).
  Fully unit-tested; every generated exercise comes through it. **[builder:
  write it or build on a library such as `tonal`]**
- **Audio out:** Tone.js (or Web Audio directly) with sampled acoustic and
  clean electric guitar sounds for notes, chords, and progressions.
- **Audio in:** Web Audio API + AudioWorklet; pitch detection library for
  single notes; chroma analysis (own code or a library such as Meyda) for
  chords.
- **Content:** curriculum, units, lessons, and exercise templates as data
  files (JSON or YAML) in the repo; translated strings in one file per
  language (i18next or similar). Content is validated at build time (every
  template resolves, every string exists in all 7 languages, every theory
  answer checks against the engine).
- **Backend:** Supabase (Auth, Postgres with row-level security). No custom
  server for now.
- **Hosting:** Netlify for the static frontend; Supabase free tier.
- **Testing:** unit tests on the theory engine and content validation;
  end-to-end tests on key flows (first launch → placement → lesson →
  streak); recorded audio fixtures to test mic detection.
- **Privacy-friendly analytics** (no ad trackers) to see lesson
  completion and where people drop. **[builder: pick the tool]**

## 7. Release plan: staged MVP **[decided: owner delegated, "as suggested / as you see fit for an MVP"]**

The full scope is large, so it ships in stages. The code supports all 7
languages, mic mode and accounts from day one (i18n, tier flags, storage
behind an interface), but each stage only turns on what is ready.

**Stage 1 — MVP (first public release)**
- Languages: **English and French** (UI + content), note-name settings
  for both (C D E / Do Ré Mi).
- Theory and Guitar tracks, **levels 1–2**.
- Placement test for levels 1–2, and "test out" per unit.
- Exercise types 1–6 (tap modes; no mic).
- XP, streaks, earned streak freezes, mastery with decay, Review, a first
  set of achievements, end-of-session "what you learned" screen.
- **Guest mode only**: progress saved on the device (behind a storage
  interface so stage 2 can sync it).
- Playful identity: vector mascot (guitar pick), light/dark themes,
  sampled guitar playback.
- Installable PWA, works offline, hosted on Netlify.

**Stage 2**
- Mic mode (beta): tuner, calibration, single notes, open and power chords.
- Accounts (email magic link, Google) via Supabase, with guest-progress
  merge and cross-device sync; GDPR export/delete.

**Stage 3**
- Add NL, DE, ES, IT, PT (marked beta unless a reviewer is found).

**Later, in order:** levels 3 → 4 → 5 (placement extended as levels
ship), barre and seventh chords in mic mode, application paths, social
features (leagues), freemium if wanted.

## 8. Resolved questions

- **Content authoring [decided: as suggested]:** Claude drafts all content
  (explanation cards, exercise templates, glossary, translations). Theory
  in exercises is checked automatically by the engine. The owner reviews
  English and French content for clarity.
- **Translation review [decided: as suggested]:** NL, DE, ES, IT, PT
  launch as beta with a "suggest a better translation" link unless a
  reviewer turns up.
- **Art and sound [decided: as suggested]:** mascot and UI graphics as
  simple vector art made in-house; guitar sounds from free, openly
  licensed sample sets (licenses recorded in the repo).
- **Timeline:** no fixed date; staged releases above.

## 9. Left to the builder

- Exact unit and lesson breakdown within each level band; exercise counts.
- Exact XP values, decay curve, and placement algorithm parameters.
- Chord-verification algorithm and thresholds (tuned on real recordings).
- Library choices where named as examples (`tonal`, `pitchy`, Meyda,
  i18next, analytics tool).
- Visual design system details (palette, type, animation timing), within
  "playful, original, not Duolingo's identity".
- Database schema.
