# Metronome Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/metronome` practice tool next to the tuner: steady clicks, tap tempo, time signatures, accented beat 1, playful visual pulse.

**Architecture:** Pure logic module (tempo names, tap tempo, beat accents, persistence) + a lazily-loaded Tone.js click engine exposing start/stop/setBpm/setMeter and a per-beat callback timed to the audio clock; a React screen renders controls and the pulse.

**Tech Stack:** existing (React 18, TS strict, Tone.js lazy, Vitest, Playwright 1.63 pre-installed — never `playwright install`, always `--trace off`).

**Spec:** `docs/superpowers/specs/2026-12-04-theoguit-metronome-design.md`

## Global Constraints
- All user text via i18n keys in BOTH `src/locales/en.json` and `fr.json` (parity test); French tu-form, U+00A0 before ':' '!' '?'.
- 44px targets, colour never sole signal, reduced motion respected, no per-beat screen-reader announcements.
- BPM clamped to 40–240 integers; defaults 96 BPM, 4/4.
- Tone and the engine never in the entry chunk (`npm run check:chunk`).

## Review Focus
1. Tempo/meter change while running → no restart gap, no doubled click, new tempo from next beat (Task 1 engine test with a fake clock).
2. Leaving the screen / page hidden / unmount while running → clicks stop, no leaked loops (Task 2 test).
3. Tap tempo with erratic taps or a long pause → resets instead of producing a silly BPM; result clamped (Task 1).
4. localStorage unavailable/corrupt → defaults, no crash (Task 1).
5. Space key toggles only when focus isn't on a slider/input that uses Space (Task 2).

---

## Task 1: Metronome logic and engine
**Files:** Create `src/metronome/logic.ts`, `src/metronome/engine.ts`; Test `tests/metronome/logic.test.ts`, `tests/metronome/engine.test.ts`.

**Interfaces — Produces:**
```ts
// logic.ts (pure)
export type Meter = '2/4' | '3/4' | '4/4' | '6/8';
export const BPM_MIN = 40, BPM_MAX = 240;
export function clampBpm(n: number): number;               // round + clamp
export function tempoName(bpm: number): string;             // i18n key suffix, e.g. 'andante'
export function beatsPerBar(m: Meter): number;              // 2,3,4,6
export function accentOf(m: Meter, beat: number): 'strong' | 'medium' | 'weak'; // beat 0 strong; 6/8 beat 3 medium
export function createTapTempo(now?: () => number): { tap(): number | null; reset(): void }; // ≥2 taps → bpm; gap >2 s resets; averages last ≤4 intervals; clamped
export interface MetronomeSettings { bpm: number; meter: Meter }
export function loadSettings(storage?: Storage): MetronomeSettings;  // defaults on missing/corrupt/throwing
export function saveSettings(s: MetronomeSettings, storage?: Storage): void; // never throws
// engine.ts (imports tone dynamically; default export for lazy import)
export interface MetronomeEngine {
  start(): Promise<boolean>; stop(): void; setBpm(bpm: number): void; setMeter(m: Meter): void;
  onBeat(cb: (beat: number, accent: 'strong'|'medium'|'weak', delayMs: number) => void): () => void; // delayMs = time until the click is heard
  dispose(): void;
}
export function createMetronomeEngine(deps?: { tone?: ToneLike }): MetronomeEngine;
```
- Engine schedules clicks on the audio clock (Tone Transport + `scheduleRepeat`/Loop, or a lookahead scheduler on `Tone.now()`); clicks synthesised (short high blip strong, lower medium/weak). setBpm while running changes from the next beat; setMeter restarts the bar at beat 0 on the next beat.
- [ ] Step 1 failing tests: logic (clamp, names at boundaries, accents, tap tempo incl. reset/erratic/clamp, load/save with throwing and corrupt storage); engine with a fake ToneLike clock: beat sequence and accents for each meter, bpm change mid-run gives the new interval from the next beat with no double/skip, stop cancels pending beats, dispose releases.
- [ ] Step 2–4 FAIL → implement → `npm run lint && npm test` PASS.
- [ ] Step 5 commit `feat(metronome): logic and click engine`.

## Task 2: Metronome screen
**Files:** Create `src/ui/metronome/MetronomeScreen.tsx`, `metronome.css`; Modify `src/routes.tsx` (lazy route `/metronome`), `src/ui/screens/SettingsScreen.tsx` (link next to Tuner), locales; Test `tests/ui/metronome/MetronomeScreen.test.tsx`, `e2e/metronome.spec.ts`.
- Screen per spec sketch: beat dots (accent shape/size, not colour only), BPM display "♩ = 96" + tempo name, −/+ and slider (aria labelled, keyboard), Tap tempo, meter segmented buttons (aria-pressed), big Start/Stop; Plec bobs on each beat (CSS class toggled by onBeat at delayMs), reduced motion: no bob/bounce, dots still light. Polite live region announces start/stop/BPM changes only. Space toggles unless focus is on the slider/an input. Persist settings on change. Stop + dispose on unmount and on `visibilitychange` hidden. Lazy-load the engine on first Start (inside the click, after `useAudio().ensureStarted()` if needed).
- [ ] Step 1 failing tests (with an injected fake engine): start/stop, −/+ clamp at 40/240, slider, tap tempo sets bpm, meter switch changes dot count, settings restored on mount, unmount stops engine, hidden page stops, Space toggles (not when slider focused), live region text, link in Settings next to Tuner. e2e: open from Settings → Metronome, Start, see dots light/advance, Stop; 360px no horizontal scroll; check:chunk green.
- [ ] Step 2–4 → `npm run lint && npm test && npm run build && npm run check:chunk && npm run e2e -- --trace off` PASS.
- [ ] Step 5 commit `feat(metronome): metronome screen next to the tuner`.
