# Theoguit — Metronome tool (design)

*Date: 2026-12-04 · Status: approved by owner ("a metronome tool next to the tuner", then "correct" on the short design below).*

## Intent
A practice metronome the learner keeps open while playing, reached like the tuner. Fun to look at, readable at a glance, rock-steady timing.

## Goals
- `/metronome` screen, linked in Settings next to "Tuner".
- 40–240 BPM: −/+ (by 1) and a slider; the Italian tempo name updates (Largo, Adagio, Andante, Moderato, Allegro, Presto…).
- Tap tempo: tapping the button sets the BPM from the recent taps.
- Time signatures 2/4, 3/4, 4/4, 6/8; beat 1 accented (higher, louder click).
- Big visual pulse per beat (beat dots) and Plec (the mascot) bobbing on the beat.
- Remembers the last BPM and time signature (on this device).
- Stops when leaving the screen (and when the page is hidden); Space toggles start/stop.
- 44px targets; reduced motion → dots light up without bounce/bob; screen readers hear start/stop and changes, never each beat.
- en + fr text.

## Non-goals
No XP, no lessons, no mic timing check (possible later), no subdivisions or sound picker.

## Approaches
- **Tone.js scheduled clicks [chosen]** — Tone is already a lazily-loaded dependency; scheduling clicks ahead on the audio clock keeps time steady even when the main thread is busy; visuals follow the scheduled beat times.
- Hand-rolled `setInterval`/`setTimeout` clicks — rejected: drifts and stutters on busy phones.
- Pre-rendered audio loops per tempo — rejected: heavy, no smooth tempo changes.

## Constraints
- Entry chunk: the metronome engine and Tone are lazy-loaded (`npm run check:chunk` stays green).
- Audio starts only from the Start tap (user gesture), reusing the app's audio unlock rules; works when sound effects are muted (it is an explicit tool, like Play buttons).
- Tempo changes while running take effect from the next beat without a restart or a doubled click.
- Settings persist in `localStorage` (per-device convenience), wrapped in try/catch; defaults 96 BPM, 4/4.

## Left to the builder
Exact visuals, click sound synthesis, tempo-name boundaries, tap-tempo averaging/reset window, 6/8 feel (6 clicks with accent on 1 and a lighter accent on 4 is fine).
