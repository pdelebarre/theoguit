# Tools placement (tuner and metronome) — design

Approved by the owner on 2026-12-04, after a UX review: the tuner and metronome are things you use while you play, so they move out of Settings.

## What changes

1. **Tools button in the top bar** (tuning-fork icon, left of the gear, label "Tools"). It opens a bottom sheet (modal dialog) with two big rows:
   - 🎸 Tuner: "Pluck a string and check it"
   - ♩ Metronome: "Keep a steady beat"

   It is hidden during lessons, reviews, test-outs, placement and onboarding (`/lesson`, `/review`, `/testout`, `/placement`, `/onboarding`), where leaving would lose the lesson. The sheet has no runtime data, so the entry chunk stays free of the metronome module.
2. **"Warm up" row on Home**: one compact row with two chips, 🎸 Tune and ♩ Metronome, placed just below the tabs, so the tabs never jump when the row comes and goes. It shows on the Guitar tab, and on the Theory tab while the next lesson is in the rhythm unit (T3).
3. **Contextual entry points**:
   - The rhythm unit (T3) header on Home gets a "♩ Practise with the metronome" link.
   - Play exercise, after a second miss (`close`/`timeout` on attempt 2 or later): "Notes sound off? Your guitar may be out of tune." with an "Open the tuner" button. The button asks first ("This lesson starts over when you come back"), then opens `/tuner?return=<lesson>`.
   - When "Guitar in hand" is switched on, at most once per day (localStorage `theoguit.tuneNudge` = local day): a status line "Tuned up? Check in 10 seconds →" linking to the tuner with `return`. It asks first if the lesson already has answers, like mic setup does.
4. **Tool screens**:
   - Both honour `?return=` (validated like mic setup).
   - The "Settings" link is replaced by "← Back" (to `return`, else Home).
   - Each links to the other, passing `return` on.
5. **Settings** loses the tuner and metronome links. Everything else stays, Achievements included.
6. **Quick wins**:
   - The tuner highlights the string being tuned: the closest standard-tuning string within 3 semitones of the reading, so low E and high E differ.
   - "Start tuner" is full width.
   - The metronome's Space-key tip is hidden on touch-only devices (`@media (hover: none)`).

## Out of scope

- A bottom tab bar (revisit if more tools arrive).
- Moving Achievements.
- A tuner inside lessons.
