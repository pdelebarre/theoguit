import i18n from 'i18next';
import { expect } from 'vitest';
import { initI18n, renderText, type NoteContextValue } from '../../../src/i18n';
import { createRng } from '../../../src/content/rng';
import { getTemplate } from '../../../src/content/templates';
import { demoFor } from '../../../src/content/help';
import type { Demo, DemoScene, Exercise, Option, Param, Text } from '../../../src/content/types';
import { midi, noteAt, pitchClass, positionsOf, fromMidi, type FretPos, type Note } from '../../../src/theory';
import enJson from '../../../src/locales/en.json';
import frJson from '../../../src/locales/fr.json';

export const SEEDS = 200;
export const EN: NoteContextValue = { naming: 'letter', locale: 'en' };
export const FR: NoteContextValue = { naming: 'solfege', locale: 'fr' };

export async function initHelpI18n(): Promise<void> {
  await initI18n('en');
}

/** Copy of a text with every general-rule param blanked: rules (note orders, fret counts, beat values) may legitimately mention the answer. */
export function withoutRules(text: Text): Text {
  const params: Record<string, Param> = {};
  for (const [k, v] of Object.entries(text.params ?? {})) params[k] = typeof v === 'object' && 'rule' in v ? '' : v;
  return { key: text.key, params };
}

/** rendered rule -> one value per (locale, hint key, rule): rules must not depend on the exercise. */
const ruleSeen = new Map<string, string>();
function checkRulesStable(text: Text, ctx: NoteContextValue): void {
  for (const [k, v] of Object.entries(text.params ?? {})) {
    if (typeof v !== 'object' || !('rule' in v)) continue;
    const id = `${ctx.locale}|${ctx.naming}|${text.key}|${k}|${v.rule}`;
    const out = render({ key: 'ex.common.note', params: { note: v } }, ctx); // "{{note}}" just echoes the rendered param
    const prev = ruleSeen.get(id);
    if (prev === undefined) ruleSeen.set(id, out);
    else expect(out, id).toBe(prev);
  }
}

export const render = (text: Text, ctx: NoteContextValue): string => renderText(i18n.getFixedT(ctx.locale), text, ctx);

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** `needle` as a whole word: not glued to letters, digits or accidentals. */
const wordRe = (needle: string, caseSensitive: boolean): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escape(needle)}(?![\\p{L}\\p{N}♯♭𝄪𝄫])`, caseSensitive ? 'u' : 'iu');

/** Notes and chords are written with capital letters, so they are matched case-sensitively (not the article "a"). */
const hasNote = (t: Text): boolean => Object.values(t.params ?? {}).some((p) => typeof p === 'object' && ('note' in p || 'chord' in p));

/** Whole-word search: notes are case-sensitive (so the article "a" is not the note A); words and numbers are not. */
export function mentions(haystack: string, option: Text, ctx: NoteContextValue): boolean {
  return wordRe(render(option, ctx), hasNote(option)).test(haystack);
}

export function optText(o: Option | undefined): Text {
  if (!o || !('text' in o)) throw new Error('text option expected');
  return o.text;
}

/** The rendered full correct sequence of an `order` exercise. */
export function orderSequence(ex: Exercise, ctx: NoteContextValue): string {
  if (ex.type !== 'order') throw new Error('order exercise expected');
  return ex.correctOrder.map((i) => render(optText(ex.items[i]), ctx)).join(' → ');
}

export function gen(id: string, seed: number): Exercise {
  return getTemplate(id).generate(createRng(seed));
}

/** Shared contract for every template with hints/explanations. */
export function checkHelpContract(ids: string[]): void {
  for (const id of ids) {
    const t = getTemplate(id);
    expect(t.hint, `${id} hint`).toBeTypeOf('function');
    expect(t.explain, `${id} explain`).toBeTypeOf('function');
    for (let seed = 0; seed < SEEDS; seed++) {
      const ex = gen(id, seed);
      const hint = (t.hint as NonNullable<typeof t.hint>)(ex);
      const lines = (t.explain as NonNullable<typeof t.explain>)(ex);
      expect(lines, `${id}#${seed} lines`).toHaveLength(1);
      for (const ctx of [EN, FR]) {
        for (const text of [hint, ...lines]) {
          const out = render(text, ctx);
          expect(out, `${id}#${seed} ${ctx.locale} ${text.key}`).not.toBe(text.key);
          expect(out).not.toContain('{{');
          expect(out).not.toMatch(/\bundefined\b|NaN/);
        }
        checkRulesStable(hint, ctx);
        const h = render(withoutRules(hint), ctx);
        if (ex.type === 'choice') {
          const right = optText(ex.options[ex.correct]);
          expect(mentions(h, right, ctx), `${id}#${seed} ${ctx.locale} hint leaks "${render(right, ctx)}": ${h}`).toBe(false);
          expect(mentions(render(lines[0] as Text, ctx), right, ctx), `${id}#${seed} ${ctx.locale} why lacks "${render(right, ctx)}"`).toBe(true);
          ex.options.forEach((_, i) => {
            if (i === ex.correct) {
              expect(t.explain?.(ex, { type: 'choice', index: i }), `${id}#${seed} correct answer`).toHaveLength(1);
              return;
            }
            const two = (t.explain as NonNullable<typeof t.explain>)(ex, { type: 'choice', index: i });
            expect(two, `${id}#${seed} wrong answer ${i}`).toHaveLength(2);
            const picked = optText(ex.options[i]);
            const second = render(two[1] as Text, ctx);
            expect(second, `${id}#${seed} ${ctx.locale} line 2`).not.toBe((two[1] as Text).key);
            expect(second).not.toContain('{{');
            expect(second).not.toMatch(/\bundefined\b|NaN/);
            expect(mentions(second, picked, ctx), `${id}#${seed} ${ctx.locale} yours lacks "${render(picked, ctx)}": ${second}`).toBe(true);
          });
        } else if (ex.type === 'order') {
          const seq = orderSequence(ex, ctx);
          expect(h).not.toContain(seq);
          expect(render(lines[0] as Text, ctx)).toContain(seq);
        }
      }
    }
  }
}

/** French + solfège: no raw keys, notes in syllables, never a bare letter name. */
export function checkFrench(ids: string[], expectSyllables: string[]): void {
  const syll = /(?<![\p{L}])(Do|Ré|Mi|Fa|Sol|La|Si)(?![\p{L}])/u;
  const letter = /(?<![\p{L}\p{N}])[A-G](?![\p{L}\p{N}])/u;
  const seen = new Set<string>();
  for (const id of ids) {
    const t = getTemplate(id);
    for (let seed = 0; seed < 40; seed++) {
      const ex = gen(id, seed);
      const wrong = ex.type === 'choice' ? { type: 'choice' as const, index: (ex.correct + 1) % ex.options.length } : undefined;
      for (const text of [t.hint?.(ex), ...(t.explain?.(ex, wrong) ?? [])]) {
        if (!text) continue;
        const out = render(text, FR);
        expect(out).not.toContain('{{');
        expect(out, out).not.toMatch(letter);
        const m = syll.exec(out);
        if (m) seen.add(m[1] as string);
      }
    }
  }
  for (const s of expectSyllables) expect([...seen], s).toContain(s);
}

/** Every position the learner could tap/build to be right (fret-tap accept list, or all positions of the target pitch classes in range). */
export function acceptedPositions(ex: Exercise): FretPos[] {
  if (ex.type === 'fret-tap') return ex.accept;
  if (ex.type === 'fret-build') {
    return ex.target.exactPositions ?? ex.target.pitchClasses.flatMap((pc) => positionsOf(pc, { strings: ex.strings, minFret: ex.fretRange[0], maxFret: ex.fretRange[1] }));
  }
  throw new Error('fret exercise expected');
}

/** Pitch classes named in the prompt (note params, chord roots): a hint may repeat those. */
function promptPcs(ex: Exercise): Set<number> {
  const out = new Set<number>();
  for (const p of Object.values(ex.prompt.text.params ?? {})) {
    if (typeof p !== 'object') continue;
    if ('note' in p) out.add(pitchClass(p.note));
    if ('chord' in p) out.add(pitchClass(p.chord.root));
  }
  return out;
}

/**
 * Tap/build exercises: the hint (general rules blanked) never states an accepted fret ("fret 3") and never names a target
 * note that the prompt does not already show.
 */
export function checkTapHints(ids: string[]): void {
  for (const id of ids) {
    const t = getTemplate(id);
    for (let seed = 0; seed < SEEDS; seed++) {
      const ex = gen(id, seed);
      if (ex.type !== 'fret-tap' && ex.type !== 'fret-build') continue;
      const hint = (t.hint as NonNullable<typeof t.hint>)(ex);
      const frets = new Set(acceptedPositions(ex).map((p) => p.fret));
      const shown = promptPcs(ex);
      const pcs = new Set(acceptedPositions(ex).map((p) => pitchClass(noteAt(p))));
      for (const ctx of [EN, FR]) {
        const h = render(withoutRules(hint), ctx);
        for (const f of frets) expect(h, `${id}#${seed} ${ctx.locale} states fret ${f}: ${h}`).not.toMatch(new RegExp(`(fret|case)\\s+${f}(?![\\d])`, 'i'));
        for (const pc of pcs) {
          if (shown.has(pc)) continue;
          for (const prefer of ['sharp', 'flat'] as const) {
            const n = fromMidi(60 + pc, prefer);
            const name: Text = { key: 'ex.common.note', params: { note: { note: { letter: n.letter, acc: n.acc } } } };
            expect(mentions(h, name, ctx), `${id}#${seed} ${ctx.locale} names ${render(name, ctx)}: ${h}`).toBe(false);
          }
        }
      }
    }
  }
}

// ---- Show me (demo) contract ------------------------------------------------------------------

const lookupKey = (data: unknown, key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], data);
export const hasLocaleKey = (data: unknown, key: string): boolean => ['', '_one', '_other'].some((s) => typeof lookupKey(data, key + s) === 'string');

export const sceneSize = (s: DemoScene): number =>
  s.kind === 'notes' ? s.notes.length : s.kind === 'fretboard' ? s.points.length : s.kind === 'rhythm' ? s.values.length : s.correct.tones.length;

export const sameSpelling = (a: Note, b: Note): boolean => a.letter === b.letter && a.acc === b.acc;

/** Every text a demo shows: step captions and gap labels. */
export function demoTexts(d: Demo): Text[] {
  const out: Text[] = [];
  for (const s of d.steps) if (s.caption) out.push(s.caption);
  if (d.scene.kind === 'notes') for (const g of d.scene.gaps ?? []) if (g) out.push(g);
  if (d.scene.kind === 'chord') out.push(d.scene.correct.name, ...(d.scene.yours ? [d.scene.yours.name] : []));
  return out;
}

/** The demo of an exercise; fails the test when there is none. */
export function demoOf(ex: Exercise, answer?: Parameters<typeof demoFor>[1]): Demo {
  const d = demoFor(ex, answer);
  if (!d) throw new Error(`${ex.templateId}: no demo`);
  return d;
}

/** Sounding notes of the steps (note cues only), in step order. */
export const stepMidis = (d: Demo): number[] => d.steps.flatMap((s) => (s.sound?.type === 'note' ? [midi(s.sound.note)] : []));

/**
 * Shared Show me contract over 200 seeds: a demo exists, its steps and focus indices are valid, the last step lights an answer
 * item, note-answer items spell the correct option, `yours` marks the learner's pick when it is in the scene, every caption
 * exists in en+fr and renders without raw keys, note sounds match the item they light and have an octave.
 */
export function checkDemoContract(ids: string[]): void {
  const letter = /(?<![\p{L}\p{N}])[A-G](?![\p{L}\p{N}])/u;
  for (const id of ids) {
    for (let seed = 0; seed < SEEDS; seed++) {
      const ex = gen(id, seed);
      const tag = `${id}#${seed}`;
      const d = demoOf(ex);
      const n = sceneSize(d.scene);
      expect(d.steps.length, tag).toBeGreaterThanOrEqual(1);
      for (const s of d.steps) {
        expect(s.focus.length, `${tag} empty focus`).toBeGreaterThan(0);
        for (const i of s.focus) expect(i >= 0 && i < n && Number.isInteger(i), `${tag} focus ${i}/${n}`).toBe(true);
      }
      expect(d.answerFocus.length, tag).toBeGreaterThan(0);
      for (const i of d.answerFocus) expect(i >= 0 && i < n, `${tag} answerFocus ${i}`).toBe(true);
      const lit = new Set(d.steps.flatMap((s) => s.focus));
      for (const i of d.answerFocus) expect(lit.has(i), `${tag} answer ${i} never lit`).toBe(true);
      const last = d.steps[d.steps.length - 1] as Demo['steps'][number];
      expect(last.focus.some((i) => d.answerFocus.includes(i)), `${tag} last step misses the answer`).toBe(true);
      if (Array.isArray(d.tapTarget)) for (const i of d.tapTarget as number[]) expect(d.answerFocus, `${tag} tap`).toContain(i);

      if (d.scene.kind === 'notes') {
        const notes = d.scene.notes;
        if (d.scene.gaps) expect(d.scene.gaps.length, `${tag} gaps`).toBe(notes.length - 1);
        for (const s of d.steps) {
          if (s.sound?.type !== 'note') continue;
          expect(s.sound.note.octave, `${tag} octave`).toBeTypeOf('number');
          const lastFocus = notes[s.focus[s.focus.length - 1] as number] as Note;
          expect(sameSpelling(s.sound.note, lastFocus), `${tag} sound spelling`).toBe(true);
        }
        if (ex.type === 'choice') {
          const right = optText(ex.options[ex.correct]);
          const rp = right.params?.note;
          if (right.key === 'ex.common.note' && rp && typeof rp === 'object' && 'note' in rp) {
            for (const i of d.answerFocus) expect(sameSpelling(notes[i] as Note, rp.note), `${tag} answer spelling`).toBe(true);
          }
          ex.options.forEach((o, k) => {
            if (k === ex.correct) return;
            const dw = demoOf(ex, { type: 'choice', index: k });
            expect(dw.answerFocus, `${tag} wrong answer keeps the scene`).toEqual(d.answerFocus);
            const p = optText(o).params?.note;
            if (optText(o).key !== 'ex.common.note' || !p || typeof p !== 'object' || !('note' in p)) return;
            const at = notes.findIndex((m) => sameSpelling(m, p.note));
            if (at >= 0) expect(dw.yours, `${tag} yours for ${k}`).toEqual(expect.arrayContaining([at]));
            if (Array.isArray(dw.yours)) for (const i of dw.yours as number[]) expect(sameSpelling(notes[i] as Note, p.note), `${tag} yours spelling`).toBe(true);
          });
          expect(demoOf(ex, { type: 'choice', index: ex.correct }).yours, `${tag} right answer has no yours`).toBeUndefined();
        }
      }

      for (const text of demoTexts(d)) {
        expect(hasLocaleKey(enJson, text.key), `${tag} en ${text.key}`).toBe(true);
        expect(hasLocaleKey(frJson, text.key), `${tag} fr ${text.key}`).toBe(true);
        expect(text.key.startsWith('demo.'), `${tag} ${text.key}`).toBe(true);
        for (const ctx of [EN, FR]) {
          const out = render(text, ctx);
          expect(out, `${tag} ${ctx.locale} ${text.key}`).not.toBe(text.key);
          expect(out).not.toContain('{{');
          expect(out).not.toMatch(/\bundefined\b|NaN/);
          if (ctx === FR) expect(out, `${tag} fr letter: ${out}`).not.toMatch(letter);
        }
      }
    }
  }
}
