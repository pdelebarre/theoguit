# Fretboard Note Games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add three fretboard-note games (Coaching, Race, High score) next to the lessons, played by tap or by guitar.

**Architecture:** Pure game logic (`src/games/`: pools, a time-driven game state machine, the score/XP store) builds its questions with the lessons' own note templates, so spelling, accepted frets and hints stay identical. A lazy-loaded game screen (`src/ui/games/`) drives the state machine from taps or the mic detector; a small hub picks range and mode. Progress changes go through one new store action, `finishGame`.

**Tech Stack:** React 18, TypeScript strict, zustand, i18next, Vitest, Playwright 1.63 (`--trace off`, `page.clock`), axe.

**Spec:** `docs/superpowers/specs/2026-12-05-theoguit-note-games-design.md`

## Global Constraints
- Our own design, Plec and the app's look; nothing copied from another app.
- Ranges: `low` = strings 6 & 5, frets 0–12, naturals; `neck` = all strings, frets 0–12. Find it on `neck` asks sharps and flats; Name it is always naturals only.
- Unlocks (lesson ids, `progress.skills[id].level > 0`): `low` ← G2-1; Name it on `low` ← G2-2; `neck` ← G5-1.
- Guitar input: Find it only; any octave of the asked pitch class counts.
- Spelling: one spelling per fret per question (the templates already do this).
- XP: 1 per right first-try answer, at most **20 XP per local day** from all games together, counted per device.
- Note memory: only Coaching tap answers are recorded (`recordItem`, item id `note-on-string:<string>:<fret>`, skill id from the exercise). Games never change lesson levels, unlock lessons or earn achievements.
- Best scores on the device only, key `theoguit.games`; bad or old data is dropped.
- Entry chunk stays clean: `npm run check:chunk` must pass; game screen is `lazy()`.
- English + French; the locale parity test must pass.
- 44 px targets; keys 1–4 answer Name it; reduced motion = no flash animation; axe-clean.

## Review Focus
1. **Mic denied or failing in a guitar game** → the game says so once, carries on by tap, and the result is saved as a tap score (Task 7 test).
2. **Corrupt or old `theoguit.games`** (bad JSON, wrong shape, negative scores) → treated as empty; no crash (Task 3 test).
3. **App hidden mid Race / High score** → paused; time does not run while hidden; Resume continues with the same remaining time (Task 2 + Task 6 tests).
4. **A second tap during the right/wrong flash** → ignored; only the first answer counts (Task 6 test).
5. **Deep link to a locked range** (`/games/race?range=neck` before G5-1) → redirected to `/games` (Task 5 test).

---

### Task 1: Note templates can be limited and are exported

**Files:**
- Modify: `src/content/templates/guitar-l1.ts:233-346`
- Modify: `src/mic/detector.ts:72` (option)
- Test: `tests/content/noteTemplatesLimit.test.ts`, `tests/mic/detector.test.ts` (add cases)

**Interfaces:**
- Produces:
  - `noteOnString(strings: StringNum[], skillId: string, id: string, withAccidentals = false, maxFret = 12): Template`: positions asked are limited to `fret <= maxFret`; `accept` still spans 0–12.
  - `nameMarkedNote(strings: StringNum[], skillId: string, id: string, maxFret = 12): Template`, same limit.
  - `export const nameMarkedNoteLow` (was module-private).
  - `createDetector(target, calib, opts?: { closeAfterMs?: number })`: default stays `CLOSE_AFTER_MS` (1500).

- [ ] **Step 1: Write failing tests**
  - `noteOnString([6,5],'G2-1','x',false,5)` over 200 seeds: every prompt position has fret ≤ 5, and `accept` for the same note still includes its 12th-fret twin where one exists.
  - `nameMarkedNote([1,2,3,4],'G5-1','x')`: always natural; no option has the same pitch class as the correct one.
  - Detector: with `{ closeAfterMs: 600 }`, a steady wrong note gives `close` at 600 ms, not before; without the option, still at 1500 ms.
- [ ] **Step 2:** `npx vitest run tests/content/noteTemplatesLimit.test.ts tests/mic/detector.test.ts`, expect FAIL.
- [ ] **Step 3:** Implement the parameters. Lessons' calls are unchanged.
- [ ] **Step 4:** Same command, expect PASS; then `npx vitest run tests/content` (snapshot/seeded lesson tests unchanged).
- [ ] **Step 5:** Commit `feat(games): limit note templates by fret; detector close time option`.

### Task 2: Pools and the game state machine

**Files:**
- Create: `src/games/pools.ts`, `src/games/game.ts`
- Test: `tests/games/pools.test.ts`, `tests/games/game.test.ts`

**Interfaces:**
- Consumes: Task 1 templates; `Rng` from `src/content/rng.ts`.
- Produces (`pools.ts`):
  - `type Range = 'low' | 'neck'; type Mode = 'coach' | 'race' | 'score'; type Input = 'tap' | 'mic'; type RoundKind = 'find' | 'name'`
  - `rangeUnlocked(range: Range, skills: Record<string, { level: number }>): boolean`
  - `roundKinds(range: Range, input: Input, skills): RoundKind[]`: mic → `['find']`; low → find, plus name once G2-2 is done; neck → both.
  - `interface Step { strings: StringNum[]; maxFret: number; accidentals: boolean }`
  - `steps(range: Range): Step[]`: low: `[{[6,5],5,false},{[6,5],12,false}]`; neck: `[{[6,5],12,false},{[6,5,4],12,false},{[6,5,4,3],12,false},{all,12,false},{all,12,true}]`. Coach and Race always use the last step.
  - `makeQuestion(step: Step, kind: RoundKind, rng: Rng): Exercise`: Find it uses `noteOnString(step.strings, skill, id, step.accidentals, step.maxFret)`; Name it uses `nameMarkedNote(step.strings, skill, id, step.maxFret)`. Skill ids: low find `G2-1`, low name `G2-2`, neck `G5-1`.
- Produces (`game.ts`), all pure, times in ms passed in by the caller:
  - Constants: `RACE_MS = 60_000`, `RACE_PENALTY_MS = 2_000`, `COACH_LEN = 15`, `LIVES = 3`, `LEVEL_EVERY = 8`, `LIMIT = { tap: { start: 6000, min: 2500 }, mic: { start: 8000, min: 4000 } }`, `LIMIT_STEP = 200`, `POINTS = 100`, `SPEED_MAX = 100`, `COMBO = [[20,4],[10,3],[5,2]]`.
  - `interface GameState { mode; range; input; kinds; question: Exercise; asked: number; right: number; streak: number; score: number; lives: number; level: number; limitMs: number; questionAt: number; endsAt: number | null; pausedAt: number | null; fixing: boolean; over: boolean; comeback: { ex: Exercise; due: number; rightInRow: number }[]; results: { itemId: string; skillId: string; firstTry: boolean }[]; missed: Record<string, number> }`
  - `createGame(cfg: { mode: Mode; range: Range; input: Input; kinds: RoundKind[] }, rng: Rng, now: number): GameState`
  - `answer(s: GameState, correct: boolean, now: number, rng: Rng): GameState`: ignored when `over`, `pausedAt !== null` or `fixing`.
  - `fix(s: GameState, rng: Rng): GameState`: Coaching only; leaves `fixing` and moves on.
  - `tick(s: GameState, now: number, rng: Rng): GameState`: Race ends at `endsAt`; High score timeout = a miss.
  - `pause(s, now)` / `resume(s, now)`: shift `endsAt` and `questionAt` by the paused time.
  - `comboOf(streak: number): 1|2|3|4`; `timeLeft(s, now): number`.

- [ ] **Step 1: Write failing tests** (seeded rng, explicit `now`):
  - pools: `rangeUnlocked('neck', {})` false, with `{'G5-1':{level:1}}` true; `roundKinds('low','tap',{'G2-1':{level:1}})` = `['find']`; mic on neck = `['find']`; 300 questions on low step 0 never exceed fret 5; neck Name it is always natural.
  - no same `itemId` twice in a row over 200 answers.
  - Race: 10 right answers then `tick` at 60 000 → `over`, `right === 10`; a wrong answer moves `endsAt` 2 000 earlier.
  - High score: first right answer at 1 000 ms after a 6 000 ms limit → `score === 100 + round(100*5000/6000) === 183`; the 5th right in a row is scored ×2; `limitMs` after 3 rights = 5 400; never below 2 500 (tap) / 4 000 (mic); `tick` past the limit costs a life and resets the streak; 3 misses → `over`; `level` rises after 8 rights and caps at `steps(range).length - 1`.
  - Coaching: a wrong answer sets `fixing`, `answer` is ignored until `fix`; the missed exercise comes back as question `asked + 3` with the same `itemId`; right twice in a row → removed from `comeback`; the game ends after exactly 15 questions; `right` counts only first-try rights.
  - pause at 10 000 and resume at 25 000 → `timeLeft` unchanged across the pause.
  - `answer` while `over` returns the same state object.
- [ ] **Step 2:** `npx vitest run tests/games`, expect FAIL.
- [ ] **Step 3:** Implement. Comeback rule: a missed question is queued `due = asked + 3`. When answered right on its comeback it is queued once more at `max(asked + 3, COACH_LEN - 2)` if that is < 15; removed after two rights in a row; a further miss requeues at `asked + 3`. Due comebacks take priority over new questions.
- [ ] **Step 4:** `npx vitest run tests/games`, expect PASS.
- [ ] **Step 5:** Commit `feat(games): pools and game state machine`.

### Task 3: Best scores, the XP cap and `finishGame`

**Files:**
- Create: `src/games/scores.ts`
- Modify: `src/store/appStore.ts` (new action), `src/game/xp.ts` (constant)
- Test: `tests/games/scores.test.ts`, `tests/store/finishGame.test.ts`

**Interfaces:**
- Produces:
  - `GAME_XP_PER_DAY = 20` in `xp.ts`.
  - `scores.ts`: `type ScoreKey = \`${Mode}:${Range}:${Input}\``; `readBest(key): { score: number; day: DayKey } | null`; `saveIfBest(key, score, day): boolean` (true = new best); `grantGameXp(wanted: number, day: DayKey): number` (returns what fits under the cap and stores the day total). Storage `theoguit.games` = `{ v: 1, best: Record<string,{score,day}>, xpDay: DayKey, xpToday: number }`; every read/write in try/catch.
  - `appStore.finishGame(r: { records: { itemId: string; skillId: string; firstTry: boolean }[]; xp: number }, at?: Date): void`: `recordItem` for each record, `addXp(xp)` once, one `commitChange`. No skills, no achievements.
- [ ] **Step 1: Failing tests:** best kept per key and only raised; `grantGameXp(15,d)` = 15 then `grantGameXp(10,d)` = 5 then 0; a new day resets; garbage JSON / `{v:2}` / negative score → `readBest` null and no throw; `finishGame` with 2 records and xp 7 raises `xpByDay[today]` by 7, updates both items, leaves `skills` and `achievements` unchanged; xp 0 still records items.
- [ ] **Step 2:** Run `npx vitest run tests/games/scores.test.ts tests/store/finishGame.test.ts`, expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command, expect PASS.
- [ ] **Step 5:** Commit `feat(games): best scores, daily game XP cap, finishGame`.

### Task 4: Copy (en + fr)

**Files:** Modify `src/locales/en.json`, `src/locales/fr.json`

**Interfaces:** Produces the `games.*` keys used by Tasks 5–8: `title, card, locked` ("Unlocks with {{unit}}"), `range.low, range.neck, rangeLocked`, `mode.coach|race|score` + `.desc`, `best` ("Best: {{score}}"), `noBest`, `start`, `quit, quitTitle` ("Leave the game?"), `quitBody` ("This score won't count."), `paused` ("Paused"), `resume`, `penalty` ("−2 s"), `lives` ("{{n}} lives left"), `combo` ("×{{n}}"), `right`, `wrong` ("It was {{note}}"), `fixIt` ("Tap the glowing fret to go on"), `cheer5`, `cheer10`, `newBest` ("New best!"), `scoreOf` ("{{n}} / 15"), `workOn` ("Notes to work on"), `mostMissed`, `playAgain`, `backToGames`, `micFallback` ("Can't hear the guitar — using taps for this game"), `back`.
- [ ] Add keys to both files; `npx vitest run tests/i18n` passes; commit `feat(games): copy`.

### Task 5: Hub, Home card and routes

**Files:**
- Create: `src/ui/games/GamesHub.tsx`, `src/ui/games/games.css`
- Modify: `src/routes.tsx` (`/games`, `/games/:mode` lazy), `src/ui/screens/HomeScreen.tsx` (card under `.warmup`, Guitar tab only)
- Test: `tests/ui/games/GamesHub.test.tsx`, `tests/ui/screens/Home.test.tsx` (add)

**Interfaces:**
- Consumes: `rangeUnlocked`, `readBest`, `ScoreKey`.
- Produces: route `/games/:mode?range=low|neck`; the hub remembers the last range in `localStorage['theoguit.gamesRange']`.
- [ ] **Step 1: Failing tests:**
  - Home, Guitar tab, no G2-1: the card shows the lock and "Unlocks with *Notes on strings 6 & 5*" and is not a link. With G2-1 done it links to `/games`. Not shown on the Theory tab.
  - Hub with only G2-1: "Whole neck" disabled with its reason; three mode cards link to `/games/coach?range=low` etc.; each shows "Best: n" from storage for the current input (`micMode` → `mic` key), or the "no best yet" text.
  - The game route with a locked range or unknown mode redirects to `/games` (Review Focus 5).
- [ ] **Step 2:** Run them, expect FAIL.
- [ ] **Step 3:** Implement; the hub has the "← Back" link to `/`, as the tool screens do.
- [ ] **Step 4:** Run them, expect PASS.
- [ ] **Step 5:** Commit `feat(games): hub, home card, routes`.

### Task 6: Game screen with tap input

**Files:**
- Create: `src/ui/games/GameScreen.tsx`, `src/ui/games/GameEnd.tsx`
- Test: `tests/ui/games/GameScreen.test.tsx`

**Interfaces:**
- Consumes: Task 2 API, Task 3 `saveIfBest`, `grantGameXp`, `finishGame`; `Fretboard`, `PromptView`/`OptionContent`, `useAudio`, `hintMarksFor`, `ConfirmDialog`, `Mascot`, the e2e hook pattern in `src/ui/e2eHook.ts` (`window.__theoguitAnswer` returns `correctAnswerFor(question)`; `__theoguitSubmit` answers).
- Produces: `GameScreen` (default lazy export) reading `:mode` and `range`.
- [ ] **Step 1: Failing tests** (fake timers, `createSilentEngine`):
  - Start screen with "Start"; Start calls `audio.ensureStarted()` and shows the first question.
  - Find it: tapping an accepted fret flashes right (`data-result="right"`), calls `audio.play({type:'note'})` with that fret's note, and the next question appears after 400 ms; a wrong tap shows the right fret glowing and moves on after 900 ms.
  - A second tap within the flash is ignored (Review Focus 4).
  - Name it: 4 buttons; key `2` picks the second.
  - Coaching miss: "Tap the glowing fret to go on"; the hint marks show; tapping the right fret calls `fix`.
  - Race: the clock shows 1:00 and counts down; a wrong answer shows "−2 s"; at 0 the end screen shows the score and "New best!" on a first game; XP granted = `min(right, cap)`, and `finishGame` gets `records: []`.
  - High score: hearts and the shrinking bar (`role="progressbar"`) show; on the end screen the best is saved under `score:low:tap`.
  - Coaching end: "n / 15", the missed notes on a small fretboard; `finishGame` gets one record per first-try answer.
  - `visibilitychange` to hidden in Race shows "Paused" and stops the clock; Resume continues (Review Focus 3). Coaching is not paused.
  - Quit in Race opens the confirm; confirming goes to `/games` and calls neither `finishGame` nor `saveIfBest`. Quit in Coaching leaves at once and saves what was answered.
  - Screen reader: each new question's text is in the polite live region; the clock is not in it.
- [ ] **Step 2:** `npx vitest run tests/ui/games`, expect FAIL.
- [ ] **Step 3:** Implement. Drive `tick` from one `requestAnimationFrame`/interval (≤ 100 ms) only while a timed game runs. Flash classes go in `games.css` with a `prefers-reduced-motion` branch. Plec cheers at streak 5 and 10 (Coaching) and on a new best.
- [ ] **Step 4:** `npx vitest run tests/ui/games`, expect PASS.
- [ ] **Step 5:** Commit `feat(games): game screen, tap input`.

### Task 7: Guitar input

**Files:**
- Create: `src/ui/games/GameMic.tsx`
- Modify: `src/ui/games/GameScreen.tsx` (wrap in `MicProvider` when `micMode`)
- Test: `tests/ui/games/GameMic.test.tsx`

**Interfaces:**
- Consumes: `useMicSession`, `MicProvider` test seams (`load`, `initial`), `createDetector(target, calib, { closeAfterMs: 600 })`.
- Produces: `GameMic({ question, onResult: (correct: boolean) => void, active: boolean })`: one detector per question, target `{kind:'note', pc}` from the question's prompt note; `correct` → `onResult(true)`; entering `close` → `onResult(false)`; `timeout` ignored.
- [ ] **Step 1: Failing tests:** with a fake mic feeding frames, the right pitch class held for 300 ms answers right; a wrong note held for 600 ms answers wrong once; Start opens the mic from the tap; if `open()` returns `'error'` or `'setup'`, the "using taps" message shows once, taps answer, and the result is saved under the `…:tap` key (Review Focus 1); the mic is closed on the end screen and on pause.
- [ ] **Step 2:** Run, expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run, expect PASS.
- [ ] **Step 5:** Commit `feat(games): play notes on the guitar`.

### Task 8: End-to-end, chunk check, screenshots

**Files:**
- Create: `e2e/games.spec.ts`
- Add: `docs/screenshots/games-hub.png`, `docs/screenshots/game-race.png`

- [ ] **Step 1:** Write `e2e/games.spec.ts`. Seed progress with G2-1 and G2-2 done (the helpers in `e2e/helpers.ts`). With `page.clock.install()`:
  - Coaching: answer 15 via `__theoguitSubmit` → end screen "15 / 15".
  - Race: answer 5, run the clock 60 s → end "5" and "New best!"; the hub then shows "Best: 5".
  - High score: let 3 questions time out → end screen.
  - axe scan on the hub, a running game and an end screen (`reducedMotion: 'reduce'`).
- [ ] **Step 2:** `npm run build && npx playwright test e2e/games.spec.ts --trace off`, expect PASS.
- [ ] **Step 3:** `npm run check:chunk && npm run lint && npx tsc --noEmit && npx vitest run && npx playwright test --trace off`: all pass.
- [ ] **Step 4:** Take the two screenshots (phone size) into `docs/screenshots/`.
- [ ] **Step 5:** Commit `test(games): e2e, screenshots`.
