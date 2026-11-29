# Theoguit Stage 1 MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Stage 1 MVP of Theoguit: an installable, offline-capable, playful web app that teaches guitar theory levels 1–2 (Theory + Guitar tracks) in English and French, with placement, XP, streaks, mastery decay and Review, in guest mode.

**Architecture:** A static React + TypeScript PWA. A pure, fully tested theory engine (`src/theory`) generates every exercise through templates (`src/content/templates`), so answers are correct by construction. Game rules (`src/game`) are pure functions over a serializable `ProgressState`, persisted through a `ProgressStore` interface (localStorage now, Supabase in Stage 2). UI is React components over a zustand store.

**Tech Stack:** Node 22, Vite 5, React 18, TypeScript (strict), react-router-dom 6, zustand 4 (+ `persist`), i18next + react-i18next, Tone.js 15, zod 3, vite-plugin-pwa, Vitest + Testing Library + jsdom, Playwright 1.63 (pre-installed; do not reinstall browsers), @axe-core/playwright. Pin exact versions in `package.json`; commit the lockfile.

**Spec:** `docs/superpowers/specs/2026-11-29-theoguit-design.md` (Stage 1 = §7 "Stage 1 — MVP").

## Global Constraints

- Stage 1 languages: **English (`en`) and French (`fr`)** only; UI text never hard-coded — every string is an i18n key present in both `src/locales/en.json` and `src/locales/fr.json`.
- Note-name conventions supported by the formatter: `letter` (C D E), `german` (H, B=B♭, Cis/Es), `dutch` (Bes, B=B natural, Cis/Es), `solfege` (Do Ré Mi; spelling per locale). Default: `en`→`letter`, `fr`→`solfege`. Overridable in settings.
- Notes are stored canonically (`{ letter, acc, octave }`) and only formatted at render time.
- **No hearts, no lockouts.** A mistake only costs the perfect-lesson bonus; the missed exercise is re-queued at the end of the lesson.
- Streak freezes are **earned only** (1 per 7 consecutive streak days, hold max 2), never bought.
- Cross-track links are **soft**: never block a lesson; show a "learn the idea first" badge.
- No mic, no accounts, no network calls at runtime other than loading the app's own assets.
- Mobile first: works at 360px width; tap targets ≥ 44×44 CSS px; no horizontal page scroll (the fretboard may scroll inside its own container).
- Playful but original identity: no owl, no Duolingo green (`#58CC02`) or its character style. Mascot = guitar-pick character "Plec" (`src/ui/Mascot.tsx`).
- Every feature module exports `tier: 'free' | 'premium-candidate'` metadata in `src/features.ts`; all are `free` now.
- Accessibility: color is never the only signal (shape/icon/text too), all controls keyboard-operable, `prefers-reduced-motion` disables bounce animations.
- Guitar samples come from an openly licensed set; its license text is committed at `public/samples/guitar-acoustic/LICENSE.txt` and credited in `src/ui/screens/AboutScreen.tsx`.
- Standard tuning, strings numbered 1 (high E4) to 6 (low E2); fretboard drawn tab-style (string 1 on top).

## Review Focus

1. **Date boundaries for streaks** — a lesson at 23:59 and another at 00:01 local time are two different days; a DST change never counts as a missed day. → Task 8 tests `localDay` and `applyDay` across midnight and a missed-day gap of exactly one day.
2. **Corrupt or old saved progress** — a user whose localStorage holds an older schema version or invalid JSON gets their data migrated or a fresh state, never a white screen. → Task 11 tests.
3. **Enharmonic answers** — on the fretboard any position with the right pitch class (any octave unless the exercise asks for one) is correct; in spelling questions the *spelling* matters (F♯ ≠ G♭ in D major). → Task 2/6 tests.
4. **iOS Safari audio unlock** — audio only plays after a user gesture; the first tap on "Start lesson" must unlock audio, and a failed unlock must not break the lesson (audio prompts show a "tap to play" button). → Task 12 test on `ensureStarted()` idempotence and failure path.
5. **Narrow screens** — the 13-fret fretboard at 360px width stays tappable (scrolls in its container, targets ≥ 44px) and the lesson "Check" button is never covered. → Task 14 component test + Task 26 e2e at 360×740.

---

## File Structure

```
src/
  main.tsx, App.tsx, routes.tsx, features.ts
  theory/            pure music theory (no React)
    note.ts          Note type, parse, pitch class, transpose, enharmonic
    interval.ts      Interval names, semitones, between(), above()
    scale.ts         major scale spelling
    key.ts           major keys, key signatures
    chord.ts         triads, power chords, open-chord voicings
    format.ts        formatNote() per naming convention + locale
    fretboard.ts     positions, noteAt(), positionsOf()
    rhythm.ts        note values, beats
    index.ts
  content/
    types.ts         Exercise, Prompt, Template, Lesson, Unit types
    rng.ts           seeded RNG
    check.ts         answer checking
    templates/       one file per unit: t1-notes.ts … g8-power.ts, index.ts
    curriculum.ts    units, lessons, soft links (typed data)
    validate.ts      content validation (used by test)
  game/              pure rules
    progress.ts      ProgressState type + initialState
    xp.ts, streak.ts, mastery.ts, review.ts, achievements.ts, placement.ts, unlock.ts
  store/
    progressStore.ts ProgressStore interface + LocalProgressStore + migrations
    appStore.ts      zustand store wiring game rules to UI
  audio/
    engine.ts        AudioEngine interface + ToneAudioEngine + sfx
  i18n/
    index.ts         i18next init, language detection
    useNoteFormatter.ts
  locales/en.json, fr.json
  ui/
    theme.css, Button.tsx, ProgressBar.tsx, Mascot.tsx, AppShell.tsx
    fretboard/Fretboard.tsx, ChordDiagram.tsx, TabView.tsx, RhythmView.tsx
    exercises/ChoiceExercise.tsx, FretTapExercise.tsx, FretBuildExercise.tsx,
              OrderExercise.tsx, PromptView.tsx, FeedbackPanel.tsx, ExerciseView.tsx
    lesson/runner.ts, LessonScreen.tsx, EndScreen.tsx
    screens/OnboardingScreen.tsx, PlacementScreen.tsx, HomeScreen.tsx,
            SettingsScreen.tsx, AchievementsScreen.tsx, AboutScreen.tsx
tests/ (mirrors src/ for unit tests: tests/theory/*.test.ts etc.)
e2e/   Playwright specs
public/samples/guitar-acoustic/  samples + LICENSE.txt
public/icons/                    PWA icons (generated from mascot SVG)
netlify.toml, .github/workflows/ci.yml
```

---

### Task 1: Project scaffold and CI

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `vitest.setup.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`, `.gitignore`, `README.md` (replace)
- Test: `tests/App.test.tsx`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `preview`, `test` (vitest run), `test:watch`, `e2e` (playwright test), `lint` (tsc --noEmit + eslint), `typecheck`.

- [ ] **Step 1:** Scaffold Vite React-TS by hand (no interactive CLI). `tsconfig` strict, `noUncheckedIndexedAccess: true`. Vitest with `environment: 'jsdom'`, setup file importing `@testing-library/jest-dom/vitest`. Playwright config: `webServer` runs `VITE_E2E=1 npm run build && npm run preview -- --port 4173`, `use.trace: 'off'`, projects `chromium` desktop and `mobile` (`devices['Pixel 7']`).
- [ ] **Step 2: Write failing test** `tests/App.test.tsx`: `render(<App />)`; `expect(screen.getByTestId('app-root')).toBeInTheDocument()`.
- [ ] **Step 3:** Run `npm test` → FAIL (no App).
- [ ] **Step 4:** Implement `App` returning `<div data-testid="app-root">`.
- [ ] **Step 5:** Run `npm test` and `npm run build` → both PASS.
- [ ] **Step 6:** CI workflow: on push/PR, Node 22, `npm ci`, `npm run lint`, `npm test`, `npx playwright test --trace off` (with `npx playwright install --with-deps chromium` in CI only).
- [ ] **Step 7:** Commit `chore: scaffold Vite React TS app with Vitest, Playwright, CI`.

---

### Task 2: Theory engine — notes and intervals

**Files:**
- Create: `src/theory/note.ts`, `src/theory/interval.ts`, `src/theory/index.ts`
- Test: `tests/theory/note.test.ts`, `tests/theory/interval.test.ts`

**Interfaces:**
- Produces:
  - `type Letter = 'C'|'D'|'E'|'F'|'G'|'A'|'B'`
  - `type Accidental = -2|-1|0|1|2`
  - `interface Note { letter: Letter; acc: Accidental; octave?: number }` (octave optional = pitch class only)
  - `type PitchClass = number` (0–11, C=0)
  - `parseNote(s: string): Note` — accepts `"C"`, `"F#"`, `"Bb"`, `"C##"`, `"Ebb"`, `"E2"`, `"F#3"`; throws on invalid.
  - `noteToString(n: Note): string` — inverse of parse (ASCII `#`/`b`).
  - `pitchClass(n: Note): PitchClass`; `midi(n: Note): number` (requires octave; C4 = 60).
  - `fromMidi(m: number, prefer: 'sharp'|'flat'): Note`
  - `isEnharmonic(a: Note, b: Note): boolean` (same pitch class; octave ignored if either lacks it)
  - `MUSICAL_ALPHABET: Letter[]`, `nextLetter(l: Letter, steps?: number): Letter`
  - `type IntervalName = 'P1'|'m2'|'M2'|'m3'|'M3'|'P4'|'TT'|'P5'|'m6'|'M6'|'m7'|'M7'|'P8'`
  - `INTERVALS: Record<IntervalName, { semitones: number; degree: number }>` (degree = letter distance 0–7; TT is degree 3 → spelled as A4)
  - `intervalAbove(root: Note, iv: IntervalName): Note` — correct **spelling** (letter by degree, accidental by semitones); keeps octave if root has one.
  - `intervalBetween(a: Note, b: Note): IntervalName | null` — by semitones upward within an octave, `null` if the spelling doesn't match any name (e.g. C→D# is A2, not in the list).
  - `semitonesBetween(a: Note, b: Note): number` (0–11 upward, pitch classes)

- [ ] **Step 1: Write failing tests** — key assertions:
  - `parseNote('F#3')` → `{letter:'F',acc:1,octave:3}`; `parseNote('H')` throws.
  - `pitchClass(parseNote('B#'))` → `0`; `pitchClass(parseNote('Cb'))` → `11`.
  - `midi(parseNote('E2'))` → `40`; `midi(parseNote('E4'))` → `64`.
  - `isEnharmonic(parseNote('F#'), parseNote('Gb'))` → `true`.
  - `intervalAbove(parseNote('D'), 'M3')` → `F#`; `intervalAbove(parseNote('Eb'),'M3')` → `G`; `intervalAbove(parseNote('B'),'P5')` → `F#`; `intervalAbove(parseNote('F'),'TT')` → `B`; `intervalAbove(parseNote('E4'),'m2')` → `F4`; `intervalAbove(parseNote('B3'),'m2')` → `C4` (octave rolls at C).
  - `intervalBetween(parseNote('C'), parseNote('E'))` → `'M3'`; `('C','Fb')` → `null`.
  - `nextLetter('G', 2)` → `'B'`; `nextLetter('B')` → `'C'`.
- [ ] **Step 2:** Run `npx vitest run tests/theory` → FAIL.
- [ ] **Step 3:** Implement. Spelling rule for `intervalAbove`: target letter = `nextLetter(root.letter, degree)`, accidental = desired semitones − natural semitones between letters (wrap mod 12, normalized to −2…2).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(theory): notes, pitch classes and spelled intervals`.

---

### Task 3: Theory engine — scales, keys, chords, rhythm

**Files:**
- Create: `src/theory/scale.ts`, `src/theory/key.ts`, `src/theory/chord.ts`, `src/theory/rhythm.ts`
- Test: `tests/theory/scale.test.ts`, `key.test.ts`, `chord.test.ts`, `rhythm.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `MAJOR_STEPS = ['W','W','H','W','W','W','H'] as const`
  - `majorScale(tonic: Note): Note[]` — 7 spelled notes, one per letter.
  - `MAJOR_KEYS: Note[]` — C, G, D, A, E, B, F#, F, Bb, Eb, Ab, Db, Gb (Stage 1 set; no C#/Cb).
  - `keySignature(tonic: Note): { sharps: number; flats: number; accidentals: Note[] }` (accidentals in standard order F C G D A E B / B E A D G C F).
  - `keyForSignature(count: number, kind: 'sharp'|'flat'): Note`
  - `type ChordQuality = 'maj'|'min'|'5'`
  - `chordNotes(root: Note, q: ChordQuality): Note[]` (maj: 1 3 5, min: 1 b3 5, 5: 1 5)
  - `chordSymbol(root: Note, q: ChordQuality): { root: Note; suffix: '' | 'm' | '5' }` (formatting the root is Task 4's job)
  - `interface Voicing { frets: (number|null)[]; fingers?: (number|null)[] }` — index 0 = string 6 (low E) … index 5 = string 1; `null` = muted.
  - `OPEN_CHORDS: Record<'C'|'A'|'G'|'E'|'D'|'Am'|'Em'|'Dm', Voicing>` with standard shapes: C `[null,3,2,0,1,0]`, A `[null,0,2,2,2,0]`, G `[3,2,0,0,0,3]`, E `[0,2,2,1,0,0]`, D `[null,null,0,2,3,2]`, Am `[null,0,2,2,1,0]`, Em `[0,2,2,0,0,0]`, Dm `[null,null,0,2,3,1]`.
  - `type NoteValue = 'whole'|'half'|'quarter'|'eighth'`; `BEATS: Record<NoteValue, number>` (4, 2, 1, 0.5 in 4/4); `barTotal(values: NoteValue[]): number`.
- [ ] **Step 1: Write failing tests**:
  - `majorScale(parseNote('D')).map(noteToString)` → `['D','E','F#','G','A','B','C#']`; `majorScale(parseNote('F'))` includes `'Bb'` not `'A#'`; `majorScale(parseNote('Gb'))` includes `'Cb'`.
  - `keySignature(parseNote('A')).sharps` → `3`, accidentals `F# C# G#`; `keySignature(parseNote('Eb')).flats` → `3`; `keyForSignature(2,'flat')` → `Bb`.
  - `chordNotes(parseNote('A'),'min')` → `A C E`; `chordNotes(parseNote('E'),'5')` → `E B`.
  - Every `OPEN_CHORDS` voicing, mapped through standard tuning, sounds only pitch classes of its chord and contains the root (test uses Task 5's `noteAt` — **put this test in Task 5**).
  - `barTotal(['half','quarter','eighth','eighth'])` → `4`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(theory): major scales, keys, chords, rhythm values`.

---

### Task 4: Note-name formatting per convention

**Files:**
- Create: `src/theory/format.ts`
- Test: `tests/theory/format.test.ts`

**Interfaces:**
- Produces:
  - `type NoteNaming = 'letter'|'german'|'dutch'|'solfege'`
  - `type Locale = 'en'|'fr'|'nl'|'de'|'es'|'it'|'pt'`
  - `defaultNaming(locale: Locale): NoteNaming` — en→letter, nl→dutch, de→german, fr/es/it/pt→solfege.
  - `formatNote(n: Note, opts: { naming: NoteNaming; locale: Locale; form?: 'short'|'long'; octave?: boolean }): string`
- Rules (copy exactly):
  - letter short: `C♯`, `E♭`, `F𝄪`, `B𝄫` (Unicode ♯ ♭ 𝄪 𝄫). letter long (en): `C sharp`, `E flat`, `F double sharp`, `B double flat`.
  - german short=long: sharp `+is`, flat `+es`, double `isis`/`eses`; exceptions: E♭=`Es`, A♭=`As`, B♭=`B`, B=`H`, B♯=`His`, B𝄫=`Heses`, E𝄫=`Eses`, A𝄫=`Asas`.
  - dutch: same suffix rules; exceptions: E♭=`Es`, A♭=`As`, B♭=`Bes`, B=`B`, B𝄫=`Beses`.
  - solfege syllables: fr `Do Ré Mi Fa Sol La Si`; es/it `Do Re Mi Fa Sol La Si`; pt `Dó Ré Mi Fá Sol Lá Si`. Short: syllable + `♯`/`♭`/`𝄪`/`𝄫`. Long: fr `dièse`/`bémol`/`double dièse`/`double bémol`; es `sostenido`/`bemol`; it `diesis`/`bemolle`; pt `sustenido`/`bemol` (doubles: prefix `doble`/`doppio`/`dobrado` — es `doble sostenido`, it `doppio diesis`, pt `dobrado sustenido`; same for flats).
  - Long form for `letter` naming in non-English locales falls back to short.
  - `octave: true` appends the octave number in scientific pitch (`E2`, `Mi2`).
- [ ] **Step 1: Write failing tests** (table-driven), including: `formatNote(B♭,{naming:'german',locale:'de'})` → `B`; `(B,'german')` → `H`; `(B,'dutch')` → `B`; `(B♭,'dutch')` → `Bes`; `(F♯,'german')` → `Fis`; `(E♭,'german')` → `Es`; `(D,{naming:'solfege',locale:'fr'})` → `Ré`; `(D,'solfege','es')` → `Re`; `(D,'solfege','pt')` → `Ré`; `(C,'solfege','pt')` → `Dó`; `(C♯,'solfege','fr',long)` → `Do dièse`; `(E♭,'letter','en',long)` → `E flat`; `(E2,'letter',octave)` → `E2`.
- [ ] **Step 2–4:** Run FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(theory): note-name formatting for letter, German, Dutch and solfège`.

---

### Task 5: Fretboard model

**Files:**
- Create: `src/theory/fretboard.ts`
- Test: `tests/theory/fretboard.test.ts`

**Interfaces:**
- Produces:
  - `type StringNum = 1|2|3|4|5|6`
  - `interface FretPos { string: StringNum; fret: number }`
  - `STANDARD_TUNING: Record<StringNum, Note>` — 1:E4, 2:B3, 3:G3, 4:D3, 5:A2, 6:E2.
  - `MAX_FRET = 12` (exercises), `DISPLAY_FRETS = 12`
  - `noteAt(p: FretPos, prefer?: 'sharp'|'flat'): Note` (with octave)
  - `positionsOf(pc: PitchClass, range?: { strings?: StringNum[]; minFret?: number; maxFret?: number }): FretPos[]`
  - `voicingNotes(v: Voicing): Note[]` (skips muted strings; Voicing index 0 = string 6)
  - `samePos(a: FretPos, b: FretPos): boolean`
- [ ] **Step 1: Write failing tests**: `noteAt({string:6,fret:3})` → G2; `noteAt({string:2,fret:1})` → C4; `positionsOf(pitchClass(G), {strings:[6], maxFret:12})` → `[{string:6,fret:3}]` (fret 15 excluded); `positionsOf(pc(E),{strings:[1]})` → frets `[0,12]`. Plus the Task 3 open-chord test: for each `OPEN_CHORDS` entry, `voicingNotes` pitch classes ⊆ `chordNotes` pitch classes and include the root; the lowest sounding note of C, A, G, E, D, Am, Em, Dm is the root.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(theory): fretboard model and open chord voicings check`.

---

### Task 6: Exercise types, seeded RNG, answer checking

**Files:**
- Create: `src/content/types.ts`, `src/content/rng.ts`, `src/content/check.ts`, `src/content/options.ts`, `src/content/templates/index.ts`
- Test: `tests/content/rng.test.ts`, `tests/content/check.test.ts`

**Interfaces:**
- Produces (in `types.ts`):
  - `type Param = string | number | { note: Note } | { interval: IntervalName } | { chord: { root: Note; q: ChordQuality } }`
  - `interface Text { key: string; params?: Record<string, Param> }` — i18n key + params formatted at render time.
  - `type Media = { kind:'fretboard'; marks: { pos: FretPos; label?: 'note'|'root'|'dot' }[]; fretRange:[number,number] } | { kind:'chord-diagram'; voicing: Voicing } | { kind:'tab'; positions: FretPos[] } | { kind:'audio'; cue: AudioCue } | { kind:'rhythm'; values: NoteValue[] }`
  - `type AudioCue = { type:'note'; note: Note } | { type:'notes-seq'; notes: Note[] } | { type:'chord'; notes: Note[] }`
  - `interface Prompt { text: Text; media?: Media }`
  - `type Option = { text: Text } | { media: Media }`
  - `type Exercise = { id: string; itemId: string; skillId: string; prompt: Prompt } & (`
    `{ type:'choice'; options: Option[]; correct: number }`
    `| { type:'fret-tap'; fretRange:[number,number]; strings?: StringNum[]; accept: FretPos[] }`
    `| { type:'fret-build'; fretRange:[number,number]; strings?: StringNum[]; target: { pitchClasses: PitchClass[]; exactPositions?: FretPos[] } }`
    `| { type:'order'; items: Option[]; correctOrder: number[] } )`
  - `type Answer = { type:'choice'; index:number } | { type:'fret-tap'; pos: FretPos } | { type:'fret-build'; positions: FretPos[] } | { type:'order'; order:number[] }`
  - `interface Template { id: string; skillId: string; generate(rng: Rng): Exercise }`
  - `interface Lesson { id: string; unitId: string; cardKey?: string; templates: { templateId: string; count: number }[] }` (skillId = lesson id)
  - `interface Unit { id: string; track: 'theory'|'guitar'; level: 1|2; titleKey: string; lessons: Lesson[]; softPrereq?: string[] }`
- `rng.ts`: `interface Rng { next(): number; int(min:number,max:number): number; pick<T>(a: readonly T[]): T; shuffle<T>(a: readonly T[]): T[] }`; `createRng(seed: number): Rng` (mulberry32).
- `check.ts`: `checkAnswer(ex: Exercise, a: Answer): { correct: boolean; detail?: { missing?: PitchClass[]; extra?: FretPos[] } }`
  - fret-tap: correct iff `a.pos` in `accept` (templates put every valid position in `accept`).
  - fret-build: correct iff the set of pitch classes of `a.positions` equals `target.pitchClasses` (and, if `exactPositions`, the positions match as a set); `detail` lists missing pitch classes and extra positions.
  - order: exact array equality.
- `buildOptions(rng, correct: Option, distractors: Option[], n = 4): { options: Option[]; correct: number }` in `src/content/options.ts`, deduplicating by JSON.
- `src/content/templates/index.ts`: `TEMPLATES: Record<string, Template>` (empty registry now) and `getTemplate(id: string): Template` (throws on unknown id). Tasks 17–20 register their templates here.
- [ ] **Step 1: Write failing tests**: same seed → same sequence; `int(1,6)` within bounds across 1000 draws; `shuffle` is a permutation. `checkAnswer` fret-tap accepts G at `{6,3}` and rejects `{6,4}`; fret-build for E5 power chord target `{pitchClasses:[4,11]}` accepts `{6,0},{5,2}` and also `{6,0},{5,2},{4,2}` (E B E — same set); rejects `{6,0},{5,3}` with `detail.missing` = `[11]`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(content): exercise model, seeded RNG, answer checking`.

---

### Task 7: i18n setup

**Files:**
- Create: `src/i18n/index.ts`, `src/i18n/useNoteFormatter.ts`, `src/i18n/formatText.ts`, `src/locales/en.json`, `src/locales/fr.json`
- Test: `tests/i18n/formatText.test.tsx`, `tests/i18n/locales.test.ts`

**Interfaces:**
- Consumes: Task 4 `formatNote`, Task 6 `Text`, `Param`.
- Produces:
  - `SUPPORTED_LOCALES = ['en','fr'] as const` (Stage 1)
  - `detectLocale(navigatorLanguages: readonly string[]): 'en'|'fr'` — first match by language prefix, else `en`.
  - `initI18n(locale): Promise<void>`
  - `renderText(t: TFunction, text: Text, ctx: { naming: NoteNaming; locale: Locale }): string` — formats `{note}` params with `formatNote` (short form), `{interval}` via key `interval.<name>`, `{chord}` via formatted root + suffix key `chord.suffix.<q>`, then interpolates.
  - `useText(): (text: Text) => string` hook reading naming/locale from the app store (Task 11).
  - Key namespaces in JSON: `app.*`, `onboarding.*`, `home.*`, `lesson.*`, `end.*`, `settings.*`, `achievement.*`, `unit.*`, `card.*`, `ex.*` (exercise prompts), `interval.*`, `chord.*`, `mascot.*`.
- [ ] **Step 1: Write failing tests**: `detectLocale(['fr-BE','en'])` → `fr`; `(['de'])` → `en`. `renderText` with key `ex.findNote` = `"Find {{note}} on string {{string}}"` and `{note:{note:G}}, string:6`, naming solfege/fr → `"…Sol…6"` using the fr string. **Locale parity test**: the flattened key sets of `en.json` and `fr.json` are equal and no value is empty.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(i18n): i18next setup, locale parity, note-aware text rendering`.

---

### Task 8: Progress state, XP and streaks

**Files:**
- Create: `src/game/progress.ts`, `src/game/xp.ts`, `src/game/streak.ts`
- Test: `tests/game/xp.test.ts`, `tests/game/streak.test.ts`

**Interfaces:**
- Produces:
  - `type DayKey = string` (`YYYY-MM-DD`, local time)
  - `localDay(d: Date): DayKey`; `daysBetween(a: DayKey, b: DayKey): number` (calendar days, DST-safe — compute from Y/M/D, not ms).
  - `interface SkillState { level: 0|1|2|3; lastPracticed?: DayKey; intervalDays: number; lowReviews: number }`
  - `interface ItemStat { seen: number; correct: number; lastSeen: DayKey }`
  - `interface ProgressState { version: 1; settings: { locale: Locale; naming: NoteNaming; dailyGoalXp: 20|50|100; theme: 'system'|'light'|'dark'; onboarded: boolean }; xpTotal: number; xpByDay: Record<DayKey, number>; streak: { current: number; best: number; lastDay?: DayKey; freezes: number; daysSinceFreezeEarned: number }; skills: Record<string, SkillState>; items: Record<string, ItemStat>; achievements: Record<string, DayKey>; placement: { theory?: number; guitar?: number } }`
  - `initialState(locale: Locale): ProgressState`
  - XP constants: `XP_FIRST_TRY = 10`, `XP_AFTER_RETRY = 5`, `XP_PERFECT_BONUS = 10`. `lessonXp(results: { firstTry: boolean }[]): { base: number; bonus: number; total: number }` — bonus only if every result is first-try.
  - Daily goals: Casual 20 XP (~5 min), Regular 50 (~10 min), Serious 100 (~20 min).
  - `addXp(s: ProgressState, xp: number, today: DayKey): ProgressState` — updates `xpTotal`, `xpByDay`, then streak via `applyDay`.
  - `applyDay(streak, today: DayKey, goalMetToday: boolean): Streak` — rules:
    - The streak increments once per day, the first time that day's XP reaches the goal.
    - On a new day, if `daysBetween(lastDay, today) - 1` missed days ≤ `freezes`, consume that many freezes and keep the streak; otherwise reset `current` to 0 before applying today.
    - Every 7 consecutive streak days (tracked by `daysSinceFreezeEarned`) earn 1 freeze, capped at 2.
  - `streakStatus(s, today): { current: number; atRisk: boolean; goalMet: boolean }` for display (at risk = goal not yet met today and streak > 0).
- [ ] **Step 1: Write failing tests**: `lessonXp` 10 first-try → 110; with one retry → 95. `localDay(new Date(2026,0,1,23,59))` → `2026-01-01`; `daysBetween('2026-03-28','2026-03-30')` → `2` (across EU DST change). Streak: goal met two consecutive days → 2; goal met on day 1 and day 3 with 0 freezes → day 3 current = 1; with 1 freeze → 3 and freezes = 0; 7 consecutive days → freezes = 1; 21 days → freezes = 2 (cap); meeting goal twice the same day counts once.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(game): progress state, XP and streaks with earned freezes`.

---

### Task 9: Mastery, decay and Review selection

**Files:**
- Create: `src/game/mastery.ts`, `src/game/review.ts`
- Test: `tests/game/mastery.test.ts`, `tests/game/review.test.ts`

**Interfaces:**
- Consumes: Task 8 types.
- Produces:
  - `INTERVAL_BY_LEVEL = { 1: 1, 2: 3, 3: 7 }` (days); `MAX_INTERVAL = 60`.
  - `completeLesson(skill: SkillState | undefined, today: DayKey): SkillState` — level 0→1 (bronze), sets `lastPracticed`, `intervalDays = 1`. Re-doing a completed lesson counts as a review with its accuracy.
  - `applyReview(skill: SkillState, accuracy: number, today: DayKey): SkillState` — if accuracy ≥ 0.8: level up (max 3), `intervalDays = min(MAX_INTERVAL, max(INTERVAL_BY_LEVEL[newLevel], intervalDays*2))`, `lowReviews = 0`. If < 0.8: level down one (min 1), `intervalDays = 1`, `lowReviews += 1` when accuracy < 0.5.
  - `isDecayed(skill, today): boolean` — `daysBetween(lastPracticed, today) > intervalDays`.
  - `strength(skill, today): number` in [0,1] for the faded display: `1` when fresh, linearly down to `0.3` at `2 × intervalDays` overdue.
  - `needsGoBack(skill): boolean` — `lowReviews >= 2`.
  - `recordItem(items, itemId, correct, today): Record<string, ItemStat>`
  - `selectReviewItems(state: ProgressState, today: DayKey, n = 10): { skillId: string; itemId?: string }[]` — from decayed skills, most overdue first; within a skill, weakest items first (lowest `correct/seen`, then oldest `lastSeen`); if fewer than n items are known, fill with `{ skillId }` slots (template generates a fresh item). Returns `[]` when nothing is decayed.
- [ ] **Step 1: Write failing tests**: bronze lesson → `intervalDays` 1; review at 0.9 → level 2, interval 3; another → level 3, interval 7; then 14, 28, 56, 60 (cap). Review at 0.6 from level 3 → level 2, interval 1. Two reviews < 0.5 → `needsGoBack` true. `isDecayed` false the day after (interval 1, 1 day) and true 2 days later. `selectReviewItems` with one decayed skill having items accuracies 1.0, 0.2, 0.5 → order 0.2, 0.5, 1.0; nothing decayed → `[]`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(game): mastery levels, spaced decay and review selection`.

---

### Task 10: Achievements and unlocking

**Files:**
- Create: `src/game/achievements.ts`, `src/game/unlock.ts`
- Test: `tests/game/achievements.test.ts`, `tests/game/unlock.test.ts`

**Interfaces:**
- Consumes: Task 8 state, Task 6 `Unit`.
- Produces:
  - `ACHIEVEMENTS: { id: string; titleKey: string; descKey: string; test(s: ProgressState, units: Unit[]): boolean }[]` with ids: `first-lesson`, `streak-3`, `streak-7`, `xp-100`, `xp-1000`, `string-6-master` (every item `note-on-string:6:<fret>` for frets 0–12 seen with ≥1 correct and item accuracy ≥ 0.8), `first-interval-ear` (any `interval-ear:*` item correct), `level-1-complete` (all level-1 lessons of both tracks at level ≥ 1), `placement-done`.
  - `newAchievements(prev: ProgressState, next: ProgressState, units, today): string[]` — ids true in `next` and not yet recorded.
  - `lessonStatus(state, units, lessonId): 'done'|'available'|'locked'` — within a unit, lesson k is available when lesson k−1 is done; the first lesson of unit u is available when the last lesson of the previous unit **in the same track** is done (or u is first). Cross-track never locks.
  - `softPrereqMissing(state, unit): string[]` — `unit.softPrereq` ids whose lessons aren't all done.
- [ ] **Step 1: Write failing tests**: fresh state → only `T1` lesson 1 and `G1` lesson 1 available; after placement marks Theory units ≤ T3 done, `T4` lesson 1 available while Guitar is unchanged; `G6` with `softPrereq:['T4']` and T4 not done → `softPrereqMissing` = `['T4']` and status still `available` when G5 is done. `newAchievements` returns `first-lesson` once and not on the next call.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(game): achievements and progression unlocking with soft prerequisites`.

---

### Task 11: Persistence and app store

**Files:**
- Create: `src/store/progressStore.ts`, `src/store/appStore.ts`, `src/features.ts`
- Test: `tests/store/progressStore.test.ts`, `tests/store/appStore.test.ts`

**Interfaces:**
- Consumes: Tasks 8–10.
- Produces:
  - `interface ProgressStore { load(): ProgressState | null; save(s: ProgressState): void; clear(): void }`
  - `class LocalProgressStore implements ProgressStore` — key `theoguit.progress`; JSON with `version`; `migrate(raw: unknown): ProgressState | null` validates with a zod schema; invalid JSON or unknown/invalid shape → `null` (caller starts fresh) and the bad raw value is copied to `theoguit.progress.corrupt-<timestamp>`; all localStorage access wrapped in try/catch (private mode).
  - `useAppStore` (zustand) with state `progress: ProgressState` and actions: `setSettings(p: Partial<ProgressState['settings']>)`, `finishLesson(r: { lessonId: string; results: { itemId: string; firstTry: boolean }[]; mode: 'lesson'|'review'|'testout' }, now?: Date): { xp: ReturnType<typeof lessonXp>; newAchievements: string[]; streakIncreased: boolean }`, `applyPlacement(track, unitsPassed: number)`, `markTestOut(unitId)`, `resetProgress()`. Saves through the injected `ProgressStore` after every action. `createAppStore(store: ProgressStore, now: () => Date)` factory for tests.
  - `features.ts`: `FEATURES = { tracks: 'free', placement: 'free', review: 'free', achievements: 'free' } as const satisfies Record<string, 'free'|'premium-candidate'>`.
- [ ] **Step 1: Write failing tests**: round-trip save/load; `load()` with `"{bad json"` → `null` and corrupt copy written; `load()` with `{version: 99}` → `null`; storage that throws on `getItem` → `null` without throwing. `finishLesson` with 10 first-try results and goal 50 → xpTotal 110, streak 1, achievement `first-lesson`, skill level 1; `mode:'review'` with 6/10 first-try calls `applyReview(…, 0.6)`; `testout` sets every lesson of the unit to level 1.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(store): local persistence with migration and app store actions`.

---

### Task 12: Audio engine

**Files:**
- Create: `src/audio/engine.ts`, `public/samples/guitar-acoustic/*` (+ `LICENSE.txt`, `SOURCE.md`)
- Test: `tests/audio/engine.test.ts`

**Interfaces:**
- Produces:
  - `interface AudioEngine { ensureStarted(): Promise<boolean>; play(cue: AudioCue): Promise<void>; sfx(kind: 'correct'|'wrong'|'complete'): void; setMuted(m: boolean): void }`
  - `createToneEngine(): AudioEngine` — Tone.js `Sampler` with acoustic guitar samples (one sample every 3 semitones from E2 to E5 is enough; Sampler repitches). Chords strum low→high with 30 ms per string; sequences 500 ms per note. SFX synthesized with Tone synths (no files). Lazy-loads Tone on first `ensureStarted()`.
  - `createSilentEngine(): AudioEngine` (tests and when audio fails).
  - `AudioProvider` + `useAudio()` React context in the same file.
- Sample source: an openly licensed acoustic guitar sample set (e.g. the `guitar-acoustic` set from the tonejs-instruments project, CC-BY 3.0). Record source URL and license in `SOURCE.md`/`LICENSE.txt`; credit on the About screen (Task 24). Convert to `.mp3` + `.ogg`; total ≤ 1.5 MB.
- [ ] **Step 1: Write failing tests** with Tone mocked: `ensureStarted()` resolves `true` and calling it twice starts the context once; if `Tone.start` rejects, resolves `false` and later `play()` resolves without throwing; muted engine doesn't call the sampler.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(audio): sampled guitar playback and synthesized sfx`.

---

### Task 13: Visual identity and UI kit

**Files:**
- Create: `src/ui/theme.css`, `src/ui/Button.tsx`, `src/ui/ProgressBar.tsx`, `src/ui/Mascot.tsx`, `src/ui/AppShell.tsx`
- Test: `tests/ui/Mascot.test.tsx`, `tests/ui/Button.test.tsx`

**Interfaces:**
- Produces:
  - CSS tokens on `:root`: `--c-primary` (warm orange `#FF7A1A`), `--c-secondary` (violet `#7B5CFF`), `--c-success` (teal `#14B8A6`), `--c-error` (coral `#F0506E`), `--c-gold`, `--c-silver`, `--c-bronze`, `--c-bg`, `--c-surface`, `--c-text`, `--radius: 16px`, chunky 3D button shadow; dark-theme overrides under `[data-theme=dark]` and `prefers-color-scheme` when theme is `system`. Font: "Nunito" via Google Fonts with system fallback.
  - `<Button variant="primary|secondary|ghost" size="md|lg" …>` — min-height 48px, press animation off under reduced motion.
  - `<ProgressBar value={0..1} />` with `role="progressbar"` and aria values.
  - `<Mascot mood="idle|happy|encourage|celebrate|thinking" size={number} />` — inline SVG guitar pick ("Plec") with eyes and mouth varying by mood; `aria-label` from `mascot.<mood>` key.
  - `<AppShell>` top bar with streak flame + count, XP, settings link; applies theme.
- [ ] **Step 1: Write failing tests**: Mascot renders an `svg` with `aria-label` for each mood; Button is keyboard-activatable and has min-height style class.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Generate PWA icons (192, 512, maskable) from the mascot SVG into `public/icons/` (script `scripts/icons.mjs` using Playwright screenshot of the SVG).
- [ ] **Step 6:** Commit `feat(ui): theme tokens, buttons, progress bar, Plec mascot`.

---

### Task 14: Fretboard, chord diagram, tab and rhythm views

**Files:**
- Create: `src/ui/fretboard/Fretboard.tsx`, `ChordDiagram.tsx`, `TabView.tsx`, `RhythmView.tsx`
- Test: `tests/ui/Fretboard.test.tsx`, `ChordDiagram.test.tsx`

**Interfaces:**
- Consumes: Task 5, Task 6 `Media`.
- Produces:
  - `<Fretboard fretRange={[min,max]} strings?={StringNum[]} marks?={{pos,label,style:'root'|'note'|'dot'|'correct'|'wrong'}[]} selected?={FretPos[]} onTap?={(p: FretPos) => void} showNoteNames?={boolean} />` — SVG, string 1 on top, inlays at 3, 5, 7, 9 and double at 12; each string×fret cell is a `<button>`-role hit target ≥ 44px with `aria-label` like "string 6, fret 3"; arrow keys move focus between cells, Enter/Space taps. Wrapped in a horizontally scrollable container when wider than the viewport. Marks differ by shape as well as color (root = square, note = circle, wrong = ×, correct = ✓).
  - `<ChordDiagram voicing={Voicing} />` vertical diagram, x/o above nut, finger numbers optional.
  - `<TabView positions={FretPos[]} />` 6-line tab.
  - `<RhythmView values={NoteValue[]} />` simple SVG note glyphs on a one-line staff with a 4/4 sign.
- [ ] **Step 1: Write failing tests**: Fretboard `[0,12]` renders 6×13 cells; clicking cell (6,3) calls `onTap({string:6,fret:3})`; `ArrowRight` from (6,3) focuses (6,4); mark with style `root` renders a `rect` shape; rendered width at 360px container sets cells ≥ 44px (check computed min sizes via style attribute). ChordDiagram for `OPEN_CHORDS.C` shows one `x` (string 6) and two `o`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(ui): interactive fretboard, chord diagram, tab and rhythm views`.

---

### Task 15: Exercise components

**Files:**
- Create: `src/ui/exercises/PromptView.tsx`, `ChoiceExercise.tsx`, `FretTapExercise.tsx`, `FretBuildExercise.tsx`, `OrderExercise.tsx`, `FeedbackPanel.tsx`, `ExerciseView.tsx`
- Test: `tests/ui/exercises/*.test.tsx`

**Interfaces:**
- Consumes: Tasks 6, 7, 12, 14.
- Produces:
  - `<ExerciseView exercise={Exercise} onSubmit={(a: Answer) => void} feedback?={{ correct: boolean; detail?; explanation?: Text }} />` — dispatches by `type`. "Check" button disabled until an answer exists; after feedback, button becomes "Continue". Audio prompts show a play button (auto-play once if audio is started).
  - Fret-tap: one tap selects; Check submits. Fret-build: taps toggle positions (max one per string); Check submits. Order: tap items to append to the answer row; tap again to remove.
  - `FeedbackPanel`: correct → success color + ✓ icon + random `lesson.praise.<n>` text; wrong → shows the correct answer (fretboard marks / highlighted option) and `detail` (e.g. "missing: Si").
- [ ] **Step 1: Write failing tests** per component using fixture exercises: choice — selecting option 2 then Check calls `onSubmit({type:'choice',index:2})`; fret-build — tapping two cells on the same string keeps only the last; order — produces the tapped order; feedback wrong for fret-build shows missing note names formatted with the current naming.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(ui): exercise components and feedback panel`.

---

### Task 16: Lesson runner, lesson screen and end screen

**Files:**
- Create: `src/ui/lesson/runner.ts`, `LessonScreen.tsx`, `EndScreen.tsx`, `src/routes.tsx`
- Test: `tests/ui/lesson/runner.test.ts`, `tests/ui/lesson/LessonScreen.test.tsx`

**Interfaces:**
- Consumes: Tasks 6, 9, 11, 15; templates via `getTemplate(id)` (Task 6).
- Produces:
  - `buildLessonExercises(lesson: Lesson, rng: Rng): Exercise[]` — expands template counts, shuffles, avoids two identical `itemId`s in a row.
  - `buildReviewExercises(slots: ReturnType<typeof selectReviewItems>, rng): Exercise[]` — for slots with `itemId`, regenerate from the skill's templates until the itemId matches (max 20 tries, else any exercise of that skill).
  - `buildTestOutExercises(unit: Unit, rng, n = 8): Exercise[]`; pass threshold `TESTOUT_PASS = 7` of 8 first-try.
  - Runner reducer: `type RunnerState = { queue: Exercise[]; index: number; results: Map<string /*exercise id*/, { itemId: string; firstTry: boolean }>; done: boolean }`; `runnerReducer(state, action: { type:'answer'; correct: boolean } | { type:'continue' })` — a wrong answer appends the same exercise to the end of the queue; result `firstTry` is false once any attempt at that exercise was wrong; `done` when the queue is exhausted.
  - Routes: `/` home, `/onboarding`, `/placement/:track`, `/lesson/:lessonId`, `/review`, `/testout/:unitId`, `/done`, `/settings`, `/achievements`, `/about`.
  - `LessonScreen`: top progress bar (answered correct / total unique), close (✕) with a confirm dialog, optional explanation card first (`card.<lessonId>` text + media), mascot reacting to feedback; sfx on feedback; on done calls `finishLesson` and navigates to `/done` with the result.
  - `EndScreen`: XP (base + perfect bonus), accuracy, streak (with "+1" animation if increased), new achievements, and "what you learned": the lesson's skill title and its new mastery medal; for review, the list of skills strengthened.
- [ ] **Step 1: Write failing tests**: runner — 3 exercises, answers [wrong, right, right, right] → queue length 4, results firstTry [false, true, true], done after 4 answers. LessonScreen with a 2-exercise fake lesson completes and calls `finishLesson` with 2 results.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(lesson): lesson runner with retry queue, lesson and end screens`.

---

### Tasks 17–20: Content (templates, cards and strings per unit)

Each content task follows the same cycle: write template unit tests → FAIL → implement templates in `src/content/templates/<unit>.ts`, add explanation-card and prompt strings to `en.json` and `fr.json` → PASS → commit. **Every template test asserts, for 200 seeds:** the exercise's `skillId` matches, the correct answer recomputed independently through the theory engine equals the exercise's answer, choice options are unique, and `itemId` follows the given format. Templates use only Stage 1 keys (`MAJOR_KEYS`) and frets 0–12.

French content must use the French music vocabulary: *ton / demi-ton*, *tierce majeure/mineure*, *quinte juste*, *quarte juste*, *gamme majeure*, *armure*, *accord de puissance (power chord)*, *case* (fret), *corde* (string), *tablature*, *noire / blanche / ronde / croche*.

**Template IDs, item ID formats and exercise types** (lessons in Task 21 reference these ids):

| Task | Unit | Template id | Type | Item id format |
|---|---|---|---|---|
| 17 | T1 Note names & octaves | `alphabet-next` (letter after X / n steps) | choice | `alphabet-next:<L>:<n>` |
| 17 | | `sharp-flat` (note a half step above/below X, naturals + ♯/♭) | choice | `sharp-flat:<note>:<up\|down>` |
| 17 | | `enharmonic` (other name of X♯/Y♭) | choice | `enharmonic:<note>` |
| 17 | T2 Half & whole steps | `step-identify` (X→Y half/whole/neither) | choice | `step-identify:<a>:<b>` |
| 17 | | `step-apply` (whole/half step above/below X) | choice | `step-apply:<note>:<W\|H>:<dir>` |
| 17 | T3 Rhythm basics | `rhythm-beats` (beats of a note value) | choice (rhythm media) | `rhythm-beats:<value>` |
| 17 | | `rhythm-bar` (is this 4/4 bar complete? / how many beats) | choice | `rhythm-bar:<values-joined>` |
| 18 | G1 Strings & frets | `string-name` (which string is highlighted / tap string named X) | choice / fret-tap(fret 0) | `string-name:<s>` |
| 18 | | `fret-count` (which fret is marked) | choice | `fret-count:<f>` |
| 18 | G2 Notes on strings 6 & 5 | `note-on-string` (tap X on string s, 0–12) | fret-tap | `note-on-string:<s>:<fret>` |
| 18 | | `name-marked-note` (name the marked note, s ∈ {5,6}) | choice | `note-on-string:<s>:<fret>` (same item) |
| 18 | G3 Open chords | `open-chord-name` (diagram → name) | choice | `open-chord:<name>` |
| 18 | | `open-chord-ear` (hear → choose maj/min, then name) | choice (audio) | `open-chord-ear:<name>` |
| 18 | G4 Tab & diagrams | `tab-read` (tab → which string+fret / which note) | choice | `tab-read:<s>:<f>` |
| 18 | | `diagram-read` (diagram → which fret on string s) | choice | `diagram-read:<chord>:<s>` |
| 19 | T4 Intervals | `interval-semitones` | choice | `interval-semitones:<iv>` |
| 19 | | `interval-name` (X→Y is?) — m2…P8 | choice | `interval-name:<root>:<iv>` |
| 19 | | `interval-above` (the M3 above X is?) | choice | `interval-above:<root>:<iv>` |
| 19 | | `interval-ear` (hear two notes → name; set m2 M2 m3 M3 P4 P5 P8) | choice (audio) | `interval-ear:<iv>` |
| 19 | T5 Major scale | `scale-step-pattern` (which step comes n-th in W W H W W W H) | choice | `scale-step:<n>` |
| 19 | | `scale-degree` (the 6th of D major is?) | choice | `scale-degree:<key>:<deg>` |
| 19 | | `scale-order` (order the notes of X major) | order | `scale-order:<key>` |
| 19 | T6 Keys & signatures | `key-sig-count` (how many ♯/♭ in X major) | choice | `key-sig-count:<key>` |
| 19 | | `key-from-sig` (which major key has n ♯/♭) | choice | `key-from-sig:<n><s\|f>` |
| 20 | G5 All notes on the neck | `note-on-string` reused with s ∈ {1,2,3,4} | fret-tap | `note-on-string:<s>:<fret>` |
| 20 | | `note-anywhere` (tap all X between frets 0–5) | fret-build (`exactPositions`) | `note-anywhere:<pc>` |
| 20 | G6 Interval shapes | `interval-shape` (root marked on s 6/5/4 → tap the iv; P4, P5, M3, m3, P8, M2) | fret-tap (all valid positions on adjacent strings + same string in `accept`) | `interval-shape:<s>:<iv>` |
| 20 | G7 Major scale, one position | `scale-position` (build X major, root on string 6 fret 1–8, pattern span root fret −1…+3) | fret-build (pitch classes) | `scale-position:<key>` |
| 20 | | `scale-position-missing` (one note missing → tap it) | fret-tap | `scale-position-missing:<key>:<deg>` |
| 20 | G8 Power chords & roots | `power-build` (build X5, root on s 6 or 5) | fret-build (exactPositions root+5th, optional octave accepted via pitch-class check) | `power:<root>:<s>` |
| 20 | | `power-name` (shape on fretboard → name X5) | choice | `power-name:<root>:<s>` |
| 20 | | `root-find` (tap the root of this power chord) | fret-tap | `root-find:<root>:<s>` |

Explanation cards (`card.<lessonId>`): one per lesson, 2–4 short sentences plus optional media; written in en, translated to fr.

**Interfaces:**
- Consumes: Tasks 2–7. Each task registers its templates in `TEMPLATES` (Task 6).

- [ ] **Task 17** — Theory L1 (T1–T3): tests → FAIL → templates + strings → PASS → commit `feat(content): theory level 1 templates and cards`.
- [ ] **Task 18** — Guitar L1 (G1–G4): same cycle → commit `feat(content): guitar level 1 templates and cards`.
- [ ] **Task 19** — Theory L2 (T4–T6): same cycle → commit `feat(content): theory level 2 templates and cards`.
- [ ] **Task 20** — Guitar L2 (G5–G8): same cycle → commit `feat(content): guitar level 2 templates and cards`.

Distractor rules (pinned): for note answers use the correct note's neighbors (±1 and ±2 semitones, spelled with the same accidental preference) and never an enharmonic of the correct answer; for interval answers use intervals ±1 semitone; for key answers use keys ±1 in the circle of fifths.

---

### Task 21: Curriculum data and content validation

**Files:**
- Create: `src/content/curriculum.ts`, `src/content/validate.ts`
- Test: `tests/content/curriculum.test.ts`

**Interfaces:**
- Consumes: Tasks 6, 7, 17–20.
- Produces:
  - `UNITS: Unit[]` — Theory: `T1, T2, T3` (level 1), `T4, T5, T6` (level 2). Guitar: `G1, G2, G3, G4` (level 1), `G5, G6, G7, G8` (level 2). Soft prereqs: `G2→[T1]`, `G5→[T1]`, `G6→[T4]`, `G7→[T5]`, `G8→[T4]`.
  - Each unit has **3 lessons** (`<unit>-1..3`), each lesson 10–12 exercises total, combining that unit's templates (lesson 1 introduces, 2 mixes, 3 adds the harder variant/ear item).
  - `PLACEMENT_TEMPLATES: Record<unitId, string[]>` — templates used to probe each unit.
  - `validateContent(units, templates, locales): string[]` — errors for: unknown templateId; a lesson without a `card.<lessonId>` key in every locale; any `Text.key` produced by 50 seeded generations missing from a locale; duplicate lesson ids; softPrereq to unknown unit.
- [ ] **Step 1: Write failing test**: `expect(validateContent(UNITS, TEMPLATES, {en, fr})).toEqual([])`; `UNITS` has 6 theory and 8 guitar units, 42 lessons.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(content): level 1–2 curriculum and content validation`.

---

### Task 22: Home screen

**Files:**
- Create: `src/ui/screens/HomeScreen.tsx`
- Test: `tests/ui/screens/HomeScreen.test.tsx`

**Interfaces:**
- Consumes: Tasks 9, 10, 11, 21.
- Produces: `HomeScreen` with tabs **Theory | Guitar** (tab state remembered in `sessionStorage`, try/catch), vertical winding path of unit headers and lesson nodes; node states: locked (padlock icon), available (bouncing, "Start"), done (medal bronze/silver/gold by skill level; faded opacity = `strength`). Soft prereq badge "Learn the idea first → <unit title>" linking to that unit. Each unit header has a "Test out" link. A **Review** button at top shows the number of decayed skills and goes to `/review`; disabled with "Nothing to review — nice!" when none. A "go back" suggestion banner for skills with `needsGoBack`. Daily-goal ring next to the streak.
- [ ] **Step 1: Write failing tests**: fresh state shows T1-1 as available and T1-2 locked; with a decayed skill the Review button shows "1"; tab switch shows G1.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(ui): home path with tracks, medals, review and soft prerequisites`.

---

### Task 23: Onboarding, placement and test-out

**Files:**
- Create: `src/game/placement.ts`, `src/ui/screens/OnboardingScreen.tsx`, `src/ui/screens/PlacementScreen.tsx`, `src/ui/screens/TestOutScreen.tsx`
- Test: `tests/game/placement.test.ts`, `tests/ui/screens/Onboarding.test.tsx`

**Interfaces:**
- Consumes: Tasks 11, 16, 21.
- Produces:
  - `interface PlacementState { units: string[]; lo: number; hi: number; probe: number; asked: number; correctAtProbe: number; askedAtProbe: number }`
  - `startPlacement(trackUnits: string[]): PlacementState` — `lo = 0` (units known so far), `hi = units.length`, `probe = floor((lo+hi)/2)`.
  - `placementNext(s, correct: boolean): PlacementState | { done: true; unitsPassed: number }` — binary search: ask **2** questions at the probe unit; both right → `lo = probe+1`; otherwise `hi = probe`; stop when `lo >= hi` or after **12** questions per track; result `unitsPassed = lo`.
  - Onboarding steps: 1) language (default `detectLocale`), 2) note names (default `defaultNaming`, preview "C D E" vs "Do Ré Mi"), 3) daily goal (Casual/Regular/Serious), 4) "New to guitar theory?" → home; "I know some stuff" → placement Theory then Guitar → home. Sets `onboarded: true`. Mascot greets on each step.
  - Placement screen shows no XP and no right/wrong feedback per question (only progress), then a result card ("You start at: Intervals") per track; calls `applyPlacement(track, unitsPassed)` which marks those units' lessons level 1 and sets `placement-done`.
  - Test-out screen runs `buildTestOutExercises`; pass (≥ 7/8 first-try) → `markTestOut`; fail → encouraging message, nothing lost.
  - Settings "Retake placement" reuses the same flow (never lowers existing progress).
- [ ] **Step 1: Write failing tests**: 8 units, user who knows exactly 5 → all answers correct for units < 5 and wrong for ≥ 5 → `unitsPassed` 5 within ≤ 12 questions; knows none → 0; knows all → 8. Onboarding: choosing French switches the UI language and defaults naming to solfège; "New" path lands on home with `onboarded` true.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat: onboarding, adaptive placement and unit test-out`.

---

### Task 24: Settings, achievements and about screens

**Files:**
- Create: `src/ui/screens/SettingsScreen.tsx`, `AchievementsScreen.tsx`, `AboutScreen.tsx`
- Test: `tests/ui/screens/Settings.test.tsx`

**Interfaces:**
- Consumes: Task 11.
- Produces: Settings: language (en/fr), note naming (all four, each with a "C D E…" preview in that convention), daily goal, theme (system/light/dark), sound on/off, retake placement, reset progress (confirm dialog), links to achievements and about. Achievements: grid of all `ACHIEVEMENTS`, earned with date, unearned greyed with description. About: app purpose, sample-set credit and license, "made with" line, version.
- [ ] **Step 1: Write failing tests**: changing naming to `german` makes the preview read `C D E F G A H`; reset asks for confirmation and then restores `initialState`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(ui): settings, achievements and about screens`.

---

### Task 25: PWA, offline and hosting config

**Files:**
- Modify: `vite.config.ts`, `index.html`
- Create: `netlify.toml`
- Test: `e2e/offline.spec.ts`

**Interfaces:**
- Produces: `vite-plugin-pwa` with `registerType: 'autoUpdate'`, manifest (`name: "Theoguit"`, `short_name: "Theoguit"`, theme color `#FF7A1A`, icons from Task 13), Workbox precache of app shell + locales + samples (`globPatterns` include `**/*.{js,css,html,svg,png,json,mp3,ogg,woff2}`). `netlify.toml`: build `npm run build`, publish `dist`, SPA redirect `/* /index.html 200`, cache headers for hashed assets.
- [ ] **Step 1: Write failing e2e test**: load app, wait for service worker ready, `context.setOffline(true)`, reload → home renders and a lesson starts.
- [ ] **Step 2–4:** FAIL → implement → PASS (`npx playwright test e2e/offline.spec.ts --trace off`).
- [ ] **Step 5:** Commit `feat: installable PWA with offline support and Netlify config`.
- Deploying to Netlify is **not** part of this task; it needs the owner's go-ahead and account.

---

### Task 26: End-to-end flows and accessibility

**Files:**
- Create: `e2e/first-lesson.spec.ts`, `e2e/placement.spec.ts`, `e2e/a11y.spec.ts`, `e2e/helpers.ts`

**Interfaces:**
- Consumes: everything. Only in builds made with `VITE_E2E=1` (the Playwright build, Task 1): the lesson route honors a `?seed=<n>` URL param so exercises are deterministic, and `window.__theoguitAnswer()` returns the correct `Answer` for the current exercise. Neither exists in a normal production build (guarded by `import.meta.env.VITE_E2E`).
- [ ] **Step 1: Write e2e tests**:
  - `first-lesson`: fresh visit (French browser locale) → onboarding in French, solfège default → "New" → start T1-1 → answer all correctly via hook → end screen shows `110` XP and streak 1 → home shows T1-1 medal and T1-2 available. Reload → state persists.
  - Retry flow: answer one exercise wrongly → it reappears at the end; end screen shows no perfect bonus.
  - `placement`: "I know some stuff" → answer correctly for 3 theory units → home shows T4-1 available, T1–T3 done.
  - Run at 360×740 (`mobile` project): no horizontal page scroll (`document.documentElement.scrollWidth <= innerWidth`), Check button visible in viewport on a fretboard exercise.
  - `a11y`: axe on onboarding, home, a lesson with a fretboard, settings → no serious/critical violations; full lesson completable with keyboard only.
- [ ] **Step 2:** Run `npm run e2e -- --trace off` → fix failures in the owning modules until PASS.
- [ ] **Step 3:** Run the full suite: `npm run lint && npm test && npm run e2e -- --trace off` → all PASS.
- [ ] **Step 4:** Commit `test(e2e): first lesson, retry, placement, mobile layout and accessibility`.
