import i18n from 'i18next';
import { expect } from 'vitest';
import { initI18n, renderText, type NoteContextValue } from '../../../src/i18n';
import { createRng } from '../../../src/content/rng';
import { getTemplate } from '../../../src/content/templates';
import type { Exercise, Option, Param, Text } from '../../../src/content/types';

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

const hasNote = (t: Text): boolean => Object.values(t.params ?? {}).some((p) => typeof p === 'object' && 'note' in p);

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
