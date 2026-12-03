# Theoguit — Hints and explanations (design)

*Date: 2026-12-03 · Status: approved (owner: "Give a hint on demand before answering and explanation afterwards", hint cost option A)*

## Intent
Learners who fail a question want to understand why, and learners who are stuck want a nudge before guessing. Both must be correct theory, in the user's note naming and language, and never give the answer away before it is submitted.

## Behaviour
1. **Hint (before answering)** — a "💡 Hint" button on every exercise (lessons, review, test-out; not placement — placement measures level without help). Tapping it shows one short hint under the prompt. The hint states the rule or a landmark to use, never the answer (e.g. "A major 3rd is 4 half steps. Count up from C." / "Fret 5 on string 6 is A — count from there.").
2. **Hint cost [decided: A]** — an exercise answered after its hint was shown counts as *not first try*: 5 XP instead of 10, no perfect-lesson bonus for the lesson, and mastery/review treat it like a retry (the item comes back sooner). Mic exercises: a hint is allowed; a mic-verified answer after a hint still gets the +5 mic bonus but not first-try XP.
3. **Explanation (after a wrong answer)** — the feedback panel shows "Why:" with a short worked explanation of the correct answer (e.g. "A major 3rd is 4 half steps up from C: C → C♯ → D → D♯ → E"), plus, when cheap, one line about the learner's own answer ("You chose D♯: that's 3 half steps — a minor 3rd."). Plus a "Review the lesson card" link that opens the lesson's explanation card in a dialog without leaving the lesson (lessons only).
4. Retrying a missed exercise later in the lesson shows the hint button again (hint use on the retry has no extra cost: it is already not first try).

## Approach
Each template gains optional pure functions computed from the same theory engine and the generated exercise data, so hints and explanations can never contradict the answer:
- `hint(ex: Exercise): Text` — required for every template.
- `explain(ex: Exercise, answer?: Answer): Text[]` — required for every template; first line explains the correct answer, optional second line comments on the learner's answer.
Texts are i18n keys with params (notes as `{note}` params so naming applies). Exercises keep a reference to their template id so the UI can find hint/explain; play exercises delegate to their fallback's template.

Alternatives rejected: hand-written hint/explanation strings per lesson (generic, can't reference the actual question); showing only the lesson card (not specific to the mistake).

## Constraints
- Stage 1/2 global constraints hold (en+fr parity, note names only via params/tokens, 44px targets, color never sole signal, reduced motion, a11y: hint and explanation announced politely).
- Correctness: every hint/explanation is tested per template over 200 seeds (keys exist in both locales, params render, the hint never contains the correct option's text / correct note name, the explanation mentions the correct answer).
- No change to stored progress schema needed beyond results carrying `hinted?: boolean` (treated as firstTry false).

## Left to the builder
Exact wording of each hint/explanation (natural, short, encouraging, tu-form in French), dialog layout for the lesson card, and how "hinted" is tracked in the runner.
