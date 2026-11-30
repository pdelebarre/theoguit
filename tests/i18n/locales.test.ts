import { describe, it, expect } from 'vitest';
import en from '../../src/locales/en.json';
import fr from '../../src/locales/fr.json';

function flatten(o: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object') Object.assign(out, flatten(v as Record<string, unknown>, key));
    else out[key] = String(v);
  }
  return out;
}

/** Keys whose value is intentionally the empty string. */
const ALLOWED_EMPTY = new Set(['chord.suffix.maj']);

describe('locales', () => {
  const a = flatten(en);
  const b = flatten(fr);
  it('en and fr have identical key sets', () => {
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
  });
  it('no value is empty except the allow-list', () => {
    for (const [name, map] of [['en', a], ['fr', b]] as const) {
      for (const [k, v] of Object.entries(map)) {
        if (!ALLOWED_EMPTY.has(k)) expect(v.trim(), `${name}:${k}`).not.toBe('');
      }
    }
    expect(a['chord.suffix.maj']).toBe('');
  });
});

describe('wording fixes', () => {
  const a = flatten(en);
  const b = flatten(fr);
  it('interval-shape prompt reads well for every interval (no "a octave", no gendered article)', () => {
    expect(a['ex.interval-shape.prompt']).toMatch(/^Tap the \{\{interval\}\} above the marked root\./);
    expect(b['ex.interval-shape.prompt']).toMatch(/^Touche l'intervalle demandé au-dessus de la fondamentale marquée : \{\{interval\}\}\./);
  });
  it('card.T5-2 explains Cb with note tokens in both languages', () => {
    for (const map of [a, b]) {
      expect(map['card.T5-2']).toContain('{{Cb}}');
      expect(map['card.T5-2']).toContain('{{Gb}}');
      expect(map['card.T5-2']).not.toMatch(/\bCb\b(?!\}\})/);
    }
  });
});
