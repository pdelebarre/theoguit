# Fretboard note games — design

## Why
The owner wants games next to the lessons to learn the notes on the neck. Lessons teach a note once and bring it back in reviews. A game gives quick, repeated, fun practice that a learner chooses to come back to. The games are our own design, with Plec and the app's look. They do not copy another app's characters, levels or look.

## What the owner decided
- **Three modes:** Coaching, Race against the clock, and High score.
- **Input:** tap the screen. With "Guitar in hand" (mic mode) on, play the note on the guitar instead. Mic scores get their own best-score tables.
- **Approach C:** reuse the lessons' question generators (same spelling, ranges, hints, note sound and mic detection) on a new, fast game screen.

## Approaches considered
- **A. Run games as lessons** with the existing lesson screen, only with a timer. Cheap, but the lesson screen waits for "Check" and "Continue" on every answer. That is too slow for racing.
- **B. A separate game engine** with its own note logic. Fast, but it duplicates spelling, ranges and hints, and they would drift apart.
- **C. (picked)** Lesson generators plus a new speed screen. One spelling and one note logic; the screen is tuned for speed.

## Goals
- Learners name and find notes on the neck faster.
- Each game is short: about 1 minute for Race and High score, about 3 minutes for Coaching.
- A personal best gives a reason to come back.
- Works the same with tap and with the guitar.

## Non-goals
- Online leaderboards, or scores synced to the account. Best scores stay on the device.
- Other game topics (intervals, chords, scales). They can come later.
- New sounds or graphics beyond what the app already has.

## Anti-goals
- Games must not replace lessons for the daily goal or the streak.
- A game must never ask about notes the learner has not met yet.
- A timed game must never be the only way to practise: Coaching has no clock.

## Where it lives
- **Home, Guitar tab:** a "Games" card under the warm-up chips, above the units. Tapping it opens `/games`.
  - Before lesson G2-1 is done, the card shows a lock and "Unlocks with *Notes on strings 6 & 5*".
- **`/games`:** the game hub.
  - Choose the range: "Strings 6 & 5" (unlocked when G2-1 is done) or "Whole neck" (unlocked when G5-1 is done). The last range used is remembered.
  - Choose the mode: three big cards (Coaching, Race, High score), each with a one-line description and the personal best for this range and input.
  - A "← Back" link goes to Home. The Tools button stays visible (games are not lessons).
- **`/games/:mode?range=low|neck`:** the game screen. The game screen is lazy-loaded, as the metronome is.

## Questions
Two round types, both from the lesson templates:
- **Find it:** "Find C on string 5." The learner taps a fret on that string. Built with `noteOnString` (G2-1, G5-1). Any fret 0–12 that sounds the note is correct, as in lessons.
- **Name it:** a fret is marked; the learner picks its name from 4 options. Built with `nameMarkedNote` (G2-2). That template must be exported. *(My call)* Name it asks natural notes only, as in G2-2, with neighbour wrong options that are never the same note under another spelling. Sharps and flats are asked only in Find it rounds.

**Which rounds are allowed (my call, from "never ask about notes the learner has not met"):**
- Strings 6 & 5, after G2-1: Find it only.
- Strings 6 & 5, after G2-2: Find it and Name it.
- Whole neck, after G5-1: Find it on all strings with sharps and flats, and Name it on all strings with naturals. G5-1 teaches the notes on strings 1–4 and the sharp/flat idea, and the learner already knows strings 6 & 5, so the whole neck counts as met.

**Note pools:**
- "Strings 6 & 5": strings 6 and 5, frets 0–12, natural notes only (as in G2).
- "Whole neck": all six strings, frets 0–12. Naturals are always in the pool. Sharps and flats are added once G5-1 is done (as in G5-1). That is always true for this range, so the whole neck always includes them.
- The spelling rule is unchanged: one spelling per fret per question.

Where both are allowed, rounds alternate at random between Find it and Name it, about half each. The same note never comes twice in a row.

**With Guitar in hand:** every round is Find it, answered by playing the note. Any octave of the asked note counts, because the mic cannot tell which string was played. The prompt still names a string, to guide the hand.

## The game screen
```
 ← Quit          ⏱ 0:42        ★ 1 240   ×3
 ┌───────────────────────────────────────┐
 │   Find  C  on string 5                │
 └───────────────────────────────────────┘
 [ fretboard, frets 0–12, scrolls ]
 [ Name it: 4 big name buttons ]
```
- A tap or a pick answers at once: no "Check" button.
- **Right:** a green flash on the fret, the note plays, and the next question comes after about 400 ms.
- **Wrong:** a red flash on the tapped fret; the right fret glows; the note plays; then the next question comes after about 900 ms. In Coaching, see below.
- The note names use the user's naming setting, as everywhere else.
- **Quit** asks "Leave the game? This score won't count." in Race and High score. Coaching leaves at once and keeps what was answered.
- **When the app goes to the background** (the page is hidden), a timed game pauses and shows "Paused — Resume".
- With reduced motion on, flashes become a colour change without animation.
- Screen readers: the question is announced on each new round; right or wrong is announced in a polite live region. The clock is not read out every second.

## Modes
### Coaching
- No clock. 15 questions per session. *(My call)* Comeback questions are part of the 15, not added on top. The score is the number of the 15 answered right first time.
- **After a miss:** the right fret glows, with the same landmark hint as lessons (the octave shape or the nearest dot fret, from `hintFor` / `hintMarksFor`). The learner taps the right fret (or plays it) to go on. That tap does not count as an answer.
- **Missed notes come back** 3 questions later, then once more near the end. A note answered right twice in a row leaves the comeback list.
- Plec cheers at 5 in a row and at 10 in a row.
- **End screen:** score out of 15, and "Notes to work on": the notes missed, shown on a small fretboard. Buttons: "Play again" and "Games".

### Race against the clock
- 60 seconds. Answer as many as you can.
- A wrong answer costs 2 seconds and shows "−2 s" by the clock.
- Score = right answers. Best score per range and input.
- **End screen:** score, the personal best (with "New best!" and a Plec cheer when beaten), and the 3 most missed notes.

### High score
- **3 lives** (♥♥♥). A wrong answer or a timeout loses one. The game ends at 0.
- **Per-question timer:** a bar that empties.
  - Tap: starts at 6 s; each right answer takes 0.2 s off, down to 2.5 s.
  - Guitar: starts at 8 s, down to 4 s (time to fret and pluck, and for the mic to hear the note).
- **Points:** 100 per right answer, plus a speed bonus of up to 100 (by how much of the bar was left), times the combo multiplier.
  - Combo: ×2 after 5 right in a row, ×3 after 10, ×4 after 20. A miss resets it to ×1.
- **Rising difficulty, every 8 right answers:**
  - "Strings 6 & 5": frets 0–5 first, then 0–12.
  - "Whole neck": strings 6 & 5, then add 4, then 3, then 2 and 1, naturals only, then add sharps and flats.
- Best score per range and input. The end screen is as in Race.

## Scores and progress
- **Best scores:** saved on the device in `theoguit.games`, keyed by mode, range and input (`tap` or `mic`). Kept: best score and its date. Coaching keeps its best out of 15. Bad or old data is dropped, never shown.
- **XP:** 1 XP per right answer, in all modes. Games give at most **20 XP per day**, across all games. So a learner can meet the Casual goal (20 XP) with games, but not the Regular or Serious goals. The cap is counted per day on the device and stored with the scores. *(My call)* It uses the same day key as `xpByDay` (the local day). The cap is per device, so two devices can earn 20 each; that is accepted.
- **Note memory:** only Coaching records answers into the learner's per-note memory (`recordItem` with the same item ids as lessons, `note-on-string:<string>:<fret>`). Then notes missed in Coaching come back in reviews. Race and High score do not record, because answers under time pressure would mark notes as weak unfairly. *(My call)* Coaching answers given with the guitar are not recorded either: any octave counts, so the fret that was played is unknown.
- Games never change lesson levels, unlock lessons or earn achievements.
- A new store action `finishGame({ results, xp })` does this in one commit, the same way `finishLesson` does.

## Sound and the mic
- The note plays with the app's existing note player on every answer. The silent-switch handling (PR #9) applies.
- Guitar input reuses the mic session (`useMicSession`) and the note detector used by "play" exercises.
- *(My call)* **A miss with the guitar:** the detector's "close" result (a steady wrong note) counts as a wrong answer in every mode. The game uses a shorter wrong-note time than lessons: 0.6 s instead of 1.5 s. The detector gets this as an option; lessons keep 1.5 s. The detector's 10 s timeout is not used by the games: High score has its own bar, and Race and Coaching wait.
- The High score floor with the guitar stays 4 s: 300 ms hold plus 0.6 s for a wrong note leaves time to fret and pluck. The builder may raise it if testing on a phone shows it is too tight. The mic starts when the game starts and stops when it ends or pauses. If the mic fails or is denied, the game switches to tap for this game and says so once. A score made after that switch counts as a tap score.

## Constraints
- The entry chunk stays clean (`npm run check:chunk`): the game screen, timers and mic code load lazily.
- English and French, with the parity test.
- Same accessibility bar as the rest of the app (axe in e2e, 44 px targets, keyboard use). On a computer, the 4 name buttons answer to keys 1–4.
- Works offline (PWA).

## Left to the builder
- File layout, component split and state machine.
- The exact flash colours and animation, within the app's theme.
- Copy wording beyond what is quoted here.
- Test layout: unit tests for scoring, timers, difficulty steps, the comeback list, the XP cap and the score store; one e2e per mode with a fake clock.
