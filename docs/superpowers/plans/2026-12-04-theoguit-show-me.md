# "Show me" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After a wrong answer, an animated, audible step-by-step "Show me" replay of the explanation with a "Your turn!" tap; hints glow their landmark on fretboard exercises.

**Architecture:** Templates gain pure `demo(ex, answer?)` returning a `Demo` (scenes + steps) built from the theory engine; `help.ts` resolves it (play → fallback). A lazy-loaded `DemoPlayer` renders scenes with existing Fretboard/ChordDiagram/audio/Mascot.

**Tech Stack:** existing (React 18, TS strict, Vitest, Playwright 1.63 pre-installed — never `playwright install`, always `--trace off`).

**Spec:** `docs/superpowers/specs/2026-12-04-theoguit-show-me-design.md`

## Global Constraints
- All user text via i18n keys in BOTH `src/locales/en.json` and `fr.json` (parity test); French natural, tu-form; note names only via `{note}`/`{notes}`/`{list}` params, never literal.
- 44px targets, colour never sole signal, polite live captions, keyboard-operable controls.
- prefers-reduced-motion: no auto-advance, no pop/sparkle animation; all steps visible; manual step works.
- Show me / Your turn give no XP and never change lesson results.
- Not in placement. `npm run check:chunk` stays green (DemoPlayer lazy-loaded).

## Review Focus
1. Demo's final step disagreeing with the correct answer for some seed (spellings, octave wrap, enharmonic keys) → 200-seed correctness tests (Tasks 1–2).
2. Fretboard step note ≠ note at that fret, or positions outside the scene's fretRange → Task 2 tests.
3. Hint landmark glow on an accepted answer position (gives answer away) → Task 2 test.
4. Play exercise shown on screen or answered by mic: demo resolves via fallback → Task 1 help test.
5. Reduced motion / repeated Show me taps / leaving mid-animation (timers cleared, no audio after unmount) → Task 3 tests.

---

## Task 1: Demo model, resolver, theory scenes
**Files:** Modify `src/content/types.ts`, `src/content/help.ts`, `src/content/templates/theory-l1.ts`, `theory-l2.ts`, locales; Test `tests/content/demo.test.ts`, extend theory template tests.

**Interfaces — Produces (exact):**
```ts
export interface DemoStep {
  /** index into scene items (notes/fretboard/rhythm) lit at this step; cumulative display */
  focus: number[];
  caption?: Text;
  sound?: AudioCue;
}
export type DemoScene =
  | { kind: 'notes'; layout: 'line' | 'circle'; notes: Note[]; gaps?: (Text | null)[] /* label between notes[i] and notes[i+1] */ }
  | { kind: 'fretboard'; fretRange: [number, number]; strings?: StringNum[]; points: { pos: FretPos; note: Note }[] }
  | { kind: 'chord'; correct: { voicing: Voicing; name: Text; tones: Note[] }; yours?: { voicing: Voicing; name: Text } }
  | { kind: 'rhythm'; values: NoteValue[]; beatsPerBar: number };
export interface Demo {
  scene: DemoScene;
  steps: DemoStep[];          // ≥1; the last step focuses the answer
  answerFocus: number[];      // items that ARE the correct answer (glow "correct")
  yours?: number[] | { pos: FretPos; note: Note };  // learner's wrong answer, if it maps to the scene
  tapTarget?: number[] | FretPos[];  // Your-turn: chip indices or fret positions that count as right
}
```
- `Template.demo?(ex: Exercise, answer?: Answer): Demo | null` (optional on the type).
- `help.ts`: `demoFor(ex, answer?): Demo | null` with the same play→fallback rules as `explainFor`; `hintMarksFor(ex): FretPos[]` (calls optional `Template.hintMarks?(ex)`; play → fallback; default []).
- Theory templates (all in theory-l1/l2) implement `demo`: alphabet-next (circle), sharp-flat / step-* / enharmonic / interval-* / scale-* (line with half/whole or semitone gap labels), key-sig-* (line: sharps/flats in order, the counted ones as steps), rhythm-* (rhythm). Sounds: each note step plays the note (octave 4 default, ascending without wrap-down).
- [ ] Step 1 failing tests: `demoFor` resolver (fixture template; play delegates to fallback; unknown → null); per theory template over 200 seeds: demo non-null; steps ≥1; every `focus` index valid; `answerFocus` items render to the correct answer (choice: correct option note(s); order: full correct sequence for scale-order); for a wrong choice answer, `yours` is set when the option is a note in/near the scene; captions' keys exist in en+fr; rhythm: sum of values matches the explained total.
- [ ] Step 2–4: FAIL → implement → `npm run lint && npm test` PASS.
- [ ] Step 5: commit `feat(content): show-me demo model and theory scenes`.

## Task 2: Guitar and play scenes, hint marks
**Files:** Modify `src/content/templates/guitar-l1.ts`, `guitar-l2.ts`, `play.ts`, locales; Test extend guitar/play template tests.

**Interfaces:** Consumes Task 1. Produces `demo` for every guitar/play template and `hintMarks` for templates whose exercise is fret-tap or fret-build (and play fallbacks of those).
- fretboard scenes: landmark → … → answer path (the same path `explain` describes), interval shapes (root → target), scale positions (all degrees, missing ones last), power chords/root-find (root then fifth), string-name/fret-count/tab/diagram-read (string or fret counting from nut/landmark).
- chord scenes: open-chord-name/ear/diagram-read/play-chord: correct voicing + tones; `yours` = chosen option's voicing.
- `tapTarget`: the accepted positions / correct chips.
- [ ] Step 1 failing tests (200 seeds, every guitar/play template): demo non-null; each fretboard point within fretRange and `noteAt(pos)` pitch class == point note pitch class; final step's focus contains an accepted answer position (fret-tap/build) or correct option's notes/voicing (choice); `tapTarget` positions are accepted by `checkAnswer` for the exercise; `hintMarksFor(ex)` positions never in the accepted set and each within fretRange; registry test: every registered template has `demo`.
- [ ] Step 2–4: FAIL → implement → PASS. Then make `demo` required on `Template`.
- [ ] Step 5: commit `feat(content): show-me guitar scenes and hint landmarks`.

## Task 3: DemoPlayer component
**Files:** Create `src/ui/demo/DemoPlayer.tsx`, `src/ui/demo/scenes/*.tsx`, `src/ui/demo/demo.css`, locales; Test `tests/ui/demo/DemoPlayer.test.tsx`.

**Interfaces:** `export function DemoPlayer({ demo, onDone? }: { demo: Demo; onDone?: () => void })` (default export also, for `React.lazy`).
- Renders the scene; step state; auto-advance 700 ms (fake-timer testable), controls ⏸/▶, ◀, ▶, ↺ (aria-labels, 44px); caption in a polite live region; plays `step.sound` via `useAudio().play` on each advance (the first after the user's Show me tap); mascot thinking → celebrate on last step; sparkle element on last step.
- Your turn (when `tapTarget`): after the last step, prompt "Your turn: tap it!"; tapping a chip / fret: right → "Nailed it!" + sparkle + mascot happy; wrong → "Almost! Look for the glow" and target pulses (pulse class), can retry.
- Reduced motion (`matchMedia('(prefers-reduced-motion: reduce)')`): no auto-advance, all steps shown, no sparkle animation.
- Unmount clears timers; no audio after unmount.
- [ ] Step 1 failing tests: steps advance with fake timers and call audio.play per step; pause stops; step back/forward; replay resets; caption live region text; reduced motion shows final state without timers; your-turn right/wrong flows; unmount mid-play → no further play calls; a11y: controls have names, chips/frets are buttons in your-turn.
- [ ] Step 2–4 FAIL → implement → PASS.
- [ ] Step 5: commit `feat(ui): demo player with your-turn practice`.

## Task 4: Wire into lessons, hint glow, e2e
**Files:** Modify `FeedbackPanel.tsx`, `ExerciseView.tsx` (hint glow on fret exercises), `FretTapExercise.tsx`, `FretBuildExercise.tsx`, `Fretboard.tsx` (a `pulse` mark style or `glow` prop), locales, CSS; Test extend `ExerciseView`/`Hint`/`LessonScreen` tests; `e2e/show-me.spec.ts`.
- FeedbackPanel: when incorrect and `demoFor(exercise, answer)` non-null, a "▶ Show me"/"▶ Montre-moi" button; tapping it calls `audio.ensureStarted()` and lazy-loads DemoPlayer inline below the Why lines (focus moves to the player's region heading). Not shown in placement (placement doesn't pass `exercise`).
- Hint glow: once the hint is used on fret-tap/fret-build, `hintMarksFor(ex)` positions show as pulsing landmark marks (labelled, not colour-only, e.g. 💡 or ring) on the answer board; they're not selectable as answers differently than today.
- XP unaffected: LessonScreen test that using Show me and Your turn doesn't change results/XP.
- e2e (seeded, like hints.spec): answer wrong via hook, tap Show me, see the player and its caption, step to the end, Your turn tap, see "Nailed it!", Continue. Check reduced-motion emulation renders without auto-advance.
- [ ] Steps: failing tests → implement → `npm run lint && npm test && npm run build && npm run check:chunk && npm run e2e -- --trace off` PASS.
- [ ] Commit `feat(lesson): show me replays and hint glow`.
