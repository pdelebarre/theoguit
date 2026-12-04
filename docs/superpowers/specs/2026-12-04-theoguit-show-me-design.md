# Theoguit — "Show me": graphic, interactive explanations (design)

*Date: 2026-12-04 · Status: owner asked "The explanations are just text. How can you make this more graphic and interactive?" then "Pick and dive in. Don't forget to make this fun". All calls below are the builder's (Claude's), open to correction.*

## Intent
Text "Why:" lines explain a mistake, but guitar theory is spatial and aural. After a wrong answer the learner should *see it on the neck / on the notes* and *hear it*, step by step, then try it themselves. It must feel playful (Duolingo-like), never like a lecture.

## Behaviour
1. **▶ Show me** — after a wrong answer, the feedback panel shows a big playful "▶ Show me" button next to the existing "Why:" text (the text stays as the accessible transcript). Tapping it opens an inline animated stage (not a dialog) that walks through the explanation:
   - each step lights up (note chip or fret dot pops in), plays its sound, and shows a short caption ("+1 half step", "fret 5 = A");
   - auto-advance about every 0.7 s; controls: ⏸/▶, ◀ ▶ step, ↺ replay; the mascot is "thinking" while it plays and "celebrate"s on the final (answer) step with a small sparkle;
   - the learner's own wrong answer is shown alongside in the "wrong" style (×, never color alone) where it is cheap (a fret, an option note, a chord).
2. **Your turn!** — when the demo ends on a tappable scene (fretboard or note chips), a "Your turn: tap it!" prompt asks the learner to tap the answer they just saw. Right → "Nailed it!" + sparkle + happy mascot; wrong → gentle nudge and the target pulses. No XP (it would be gameable); it is pure practice. Skippable — Continue is always available.
3. **Hint glow** — on fretboard exercises (fret-tap, fret-build) the 💡 hint also pulses its landmark position(s) on the answer board. Landmarks are never an accepted answer position (tested).
4. Placement still has no hint and no Show me. Review and test-out get Show me like lessons.

## Approach
Same as hints: pure, seeded, tested data from each template, rendered by one UI component.
- `Template.demo?(ex, answer?): Demo | null` — scenes built from the same theory engine as `explain`, so the animation can never contradict the answer. Play exercises delegate to their fallback (like `explainFor`).
- `Demo` is a small union of scenes:
  - `notes` — a row (or, for the musical alphabet, a circle) of note chips with optional gap labels (half/whole step, semitone counts); used for alphabet, sharp/flat, steps, enharmonics, intervals, scales, key signatures (sharps/flats appearing in order).
  - `fretboard` — steps are fret positions with notes (landmark → … → answer) on a mini fretboard; used for string/fret/tab/diagram reading, notes on strings, interval shapes, scale positions, power chords, root find.
  - `chord` — correct chord diagram (+ the learner's if they chose another), chord tones as chips; strums each.
  - `rhythm` — note values fill a bar of beat boxes, counting 1-2-3-4 with a click per beat.
  - Each step: what lights up, optional sound (`AudioCue`), caption `Text`. `yours` (optional) marks the learner's answer. `tapTarget` (optional) defines the Your-turn check.
- `src/content/help.ts` gains `demoFor(ex, answer?)` and `hintMarksFor(ex): FretPos[]`.
- UI: `src/ui/demo/DemoPlayer.tsx` (+ scene components reusing `Fretboard`, `ChordDiagram`, audio engine, `Mascot`).

Alternatives rejected: hand-made animations per lesson (can't match the generated question, endless work); video/GIF clips (heavy, not localised, not in the user's note naming); a dialog-based player (hides the question and the Why text the learner is comparing against).

## Constraints
- All existing global constraints: en+fr parity, note names only via params/tokens (naming applies), 44px targets, colour never the only signal, polite live captions, keyboard-operable controls.
- **Reduced motion:** no auto-advance and no pop/sparkle animation; all steps shown statically, manual stepping still works.
- Sound only on user gesture (the Show me tap unlocks audio); muted sfx setting silences the sparkle but not the demo notes (same rule as Play buttons).
- Correctness tests per template over 200 seeds: demo exists for every template (or is an explicitly allowed null), its final step is the correct answer (pitch class / position / chord), fretboard steps' notes match `noteAt(pos)`, `tapTarget` is accepted by the exercise's own checker; hint marks never coincide with an accepted position.
- Entry chunk budget: the demo player is lazy-loaded with the feedback panel's Show me (check:chunk stays green; no Tone in entry).

## Left to the builder
Exact visuals (chip shapes, arcs, colours from the theme), captions' wording (short, fun, tu-form French), timings, sparkle style.
