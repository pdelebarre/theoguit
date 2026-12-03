# Hints and Explanations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an on-demand hint before answering and a worked explanation after a wrong answer for every exercise type, with hint use counting as "not first try".

**Architecture:** Each content template gains pure `hint(ex)` and `explain(ex, answer?)` functions computed from the theory engine and the generated exercise, returning i18n `Text`s (notes as `{note}` params). Exercises carry their `templateId`; a small `help.ts` resolves the template (play → fallback). The lesson UI adds a Hint button, shows "Why:" lines in the feedback panel, and a "Review the lesson card" dialog; the runner treats hinted answers as not first try.

**Tech Stack:** existing (React 18, TS strict, Vitest, Playwright 1.63 pre-installed — never `playwright install`, always `--trace off`).

**Spec:** `docs/superpowers/specs/2026-12-03-theoguit-hints-explanations-design.md`

## Global Constraints
- All user text via i18n keys present in BOTH `src/locales/en.json` and `src/locales/fr.json` (parity test); French natural, tu-form; note names only via `{note}` params / note tokens, never literal.
- Hint never reveals the answer: it must not contain the correct option's rendered text nor the correct note's name (tested).
- Explanation line 1 always states/derives the correct answer; optional line 2 comments on the learner's answer.
- Hint cost [decided A]: a hinted exercise counts as firstTry=false (5 XP, no perfect bonus, mastery treats as retry); mic bonus still applies to mic-verified answers.
- Hint button available in lessons, review and test-out; NOT in placement.
- 44px targets, color never sole signal, reduced motion, polite live announcements.

## Review Focus
1. Hint leaking the answer for any seed (e.g. hint for "note after G" naming A) → 200-seed leak test per template (Tasks 2–3).
2. Hinted then answered correctly still earning 10 XP / perfect bonus → runner + LessonScreen tests (Task 4).
3. Retry of a missed exercise: hint shown again with no double penalty; explanation for the retried exercise refers to that exercise → Task 4 test.
4. Play exercise hint/explanation (mic and fallback) resolves through the fallback template → Task 1 help.ts test + Task 3 play tests.
5. Solfège/French rendering of hints and explanations (e.g. "Ré", "dièse") → one fr+solfege render test per template file (Tasks 2–3).

---

## File Structure
```
src/content/types.ts          Template gains hint/explain; Exercise gains templateId
src/content/help.ts           hintFor(ex), explainFor(ex, answer?)  (play → fallback)
src/content/templates/*.ts    hint/explain for every template
src/ui/lesson/runner.ts       stamps templateId; 'hint' action → firstTry false
src/ui/exercises/HintButton.tsx, FeedbackPanel.tsx (Why: lines), ExerciseView.tsx
src/ui/lesson/CardDialog.tsx  "Review the lesson card"
tests/content/help.test.ts, tests/content/templates/*.test.ts (extended), tests/ui/...
```

---

### Task 1: Help plumbing (types, templateId, resolver)

**Files:** Modify `src/content/types.ts`, `src/ui/lesson/runner.ts`, `src/content/templates/play.ts` (only if it builds exercises without templateId); Create `src/content/help.ts`; Test `tests/content/help.test.ts`, extend `tests/ui/lesson/runner.test.ts`.

**Interfaces — Produces:**
- `Template` gains optional (made required in Task 4) `hint?(ex: Exercise): Text` and `explain?(ex: Exercise, answer?: Answer): Text[]`.
- Common Exercise fields gain `templateId: string`. Every template's `generate` sets it to its own id (update all templates mechanically; fallbacks keep their own template's id).
- `src/content/help.ts`: `hintFor(ex: Exercise): Text | null`, `explainFor(ex: Exercise, answer?: Answer): Text[]` — look up `getTemplate(ex.templateId)`; for `type: 'play'` with an answer that is not `play`, or with no answer, delegate to `ex.fallback` (hint: play template's own hint if defined, else fallback's); return null / [] when the template has none.
- [ ] Step 1: failing tests: every registered template's generated exercise (10 seeds) has `templateId === template.id`; help.ts returns the template's hint/explain via a fixture template; play delegates to fallback; unknown → null/[].
- [ ] Step 2: run → FAIL. Step 3: implement. Step 4: `npm run lint && npm test` → PASS.
- [ ] Step 5: commit `feat(content): templateId on exercises and hint/explain resolver`.

### Task 2: Theory hints and explanations (theory-l1, theory-l2)

**Files:** Modify `src/content/templates/theory-l1.ts`, `theory-l2.ts`, locales; Test extend `tests/content/templates/theory-l1.test.ts`, `theory-l2.test.ts`.

**Interfaces:** Consumes Task 1. Produces `hint` and `explain` on all 16 theory templates. Keys: `help.<templateId>.hint`, `help.<templateId>.why`, `help.<templateId>.yours` (+ variants as needed), shared words under `help.common.*`.

Content rules (examples are binding in spirit, wording is the builder's):
- alphabet-next: hint "After G the letters start again at A" style rule; why = the alphabet sequence from the asked note.
- sharp-flat / step-apply / step-identify: hint = half step = next fret / whole step = 2 frets, E–F and B–C have no note between; why = the chromatic path; yours = what the chosen note is (e.g. "a whole step").
- enharmonic: hint = same key/fret, two names; why = "{a} and {b} are the same sound".
- rhythm-beats / rhythm-bar: hint = beat values (whole 4, half 2, quarter 1, eighth ½); why = the sum.
- interval-*: hint = semitone count of the asked interval; why = chromatic path from root to answer with count; yours = the interval/semitones of the chosen answer.
- scale-*: hint = W W H W W W H; why = the scale spelled with steps; key-sig: hint = order of sharps (F C G D A E B) / flats (B E A D G C F); why = count/list for the key.
- [ ] Step 1: failing tests per template, 200 seeds: hint and explain exist; keys in en+fr; rendered (letter/en) hint does not contain the correct answer's rendered text (choice: correct option text; order: the full correct sequence); explain line 1 rendered contains the correct answer's rendered text; when given a wrong choice answer, explain returns 2 lines and line 2 contains that option's text. One fr+solfege render test per file (contains "Ré"/"Do" style names, no `{{`).
- [ ] Step 2–4: FAIL → implement → `npm run lint && npm test` PASS.
- [ ] Step 5: commit `feat(content): hints and explanations for theory exercises`.

### Task 3: Guitar and play hints and explanations (guitar-l1, guitar-l2, play)

**Files:** Modify `src/content/templates/guitar-l1.ts`, `guitar-l2.ts`, `play.ts`, locales; Test extend `guitar-l1.test.ts`, `guitar-l2.test.ts`, `play.test.ts`.

**Interfaces:** Consumes Task 1 (and Task 2's `help.common.*` keys). Produces hint/explain on all guitar and play templates.

Content rules:
- string-name / fret-count / tab-read / diagram-read: hint = tuning E A D G B E (low→high, string 6→1) / count frets from the nut / tab lines top = string 1; why = the specific string/fret reasoning.
- note-on-string / name-marked-note / note-on-string-upper / note-anywhere: hint = a landmark on that string (open note, fret 5, fret 12 = open) without naming the target; why = path from the nearest landmark to the answer ("{E} (open) → {F} (1) → {Fs} (2) → {G} (3)").
- open-chord-name / open-chord-ear / play-chord: hint = the chord's quality cue (major sounds bright, minor darker; or which string the root is on) without naming it; why = chord tones.
- interval-shape(-thirds): hint = interval's semitone count + "next string is usually +5 semitones (G→B: +4)"; why = fret/string path.
- scale-position(-missing): hint = W W H W W W H from the root; why = missing degree name and position.
- power-build / power-name / root-find / play-power: hint = root on the lowest note, fifth one string up two frets; why = root + fifth names.
- play-note: hint = the landmark on the asked string.
- [ ] Step 1: failing tests mirroring Task 2 (200 seeds; leak test uses the correct note name / option text; fret-tap / fret-build: hint must not contain the target note name when the prompt doesn't already show it — if the prompt names the note, the leak test checks the hint doesn't state the fret number of any accepted position). fr+solfege render test per file.
- [ ] Step 2–4: FAIL → implement → PASS.
- [ ] Step 5: commit `feat(content): hints and explanations for guitar and play exercises`.

### Task 4: Lesson UI, cost rule and card dialog

**Files:** Create `src/ui/exercises/HintButton.tsx`, `src/ui/lesson/CardDialog.tsx`; Modify `ExerciseView.tsx`, `FeedbackPanel.tsx`, `src/ui/lesson/LessonScreen.tsx`, `runner.ts`, `src/content/types.ts` (make hint/explain required), placement screen (no hint), locales, CSS; Test `tests/ui/exercises/Hint.test.tsx`, extend `LessonScreen.test.tsx`, `runner.test.ts`, `FeedbackPanel` tests, one e2e in `e2e/hints.spec.ts`.

**Interfaces:**
- Runner: new action `{ type: 'hint' }` marks the current exercise's result as `firstTry: false` (creates the entry if absent); later correct answer keeps firstTry false. Results flow unchanged into finishLesson/lessonXp (so 5 XP, no perfect bonus).
- `ExerciseView` props gain `onHint?: () => void` and `showHint?: boolean` (placement passes neither → no button). Button "💡 Hint"/"💡 Indice" (emoji aria-hidden), disabled after use; hint text appears under the prompt in a polite live region.
- `FeedbackPanel`: when incorrect, render "Why:"/"Pourquoi :" + `explainFor(ex, answer)` lines; if the lesson has a cardKey, a "Review the lesson card"/"Revoir la fiche de la leçon" button opening `CardDialog` (ConfirmDialog-style: role=dialog, aria-modal, Escape/close, focus trap/restore) with the card text rendered via noteTokens.
- Make `hint`/`explain` required on `Template`; add a registry test that every registered template has both.
- [ ] Step 1: failing tests: hint button shows hint text and dispatches; after hint + correct answer the finished lesson gives 5 XP for that exercise and no perfect bonus; wrong answer shows Why lines including the correct answer; card dialog opens/closes with Escape and restores focus; placement screen has no hint button; every template has hint & explain. e2e: in T4-2 (seeded), tap Hint, answer wrong via hook, see "Why:", Continue.
- [ ] Step 2–4: FAIL → implement → `npm run lint && npm test && npm run build && npm run check:chunk && npm run e2e -- --trace off` PASS.
- [ ] Step 5: commit `feat(lesson): hint button, explanations and lesson card review`.
