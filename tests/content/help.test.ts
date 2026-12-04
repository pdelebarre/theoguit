import { afterEach, describe, expect, it } from 'vitest';
import { createRng } from '../../src/content/rng';
import { explainFor, hintFor } from '../../src/content/help';
import { TEMPLATES, registerTemplates } from '../../src/content/templates';
import type { Answer, Exercise, Template } from '../../src/content/types';

const choice = (templateId: string): Exercise => ({
  id: 'x', templateId, itemId: 'i', skillId: 's', prompt: { text: { key: 'p' } },
  type: 'choice', options: [{ text: { key: 'a' } }, { text: { key: 'b' } }], correct: 0,
});
const play = (templateId: string, fallback: Exercise): Exercise => ({
  id: 'p', templateId, itemId: 'pi', skillId: 's', prompt: { text: { key: 'p' } },
  type: 'play', target: { kind: 'note', pc: 0 }, fallback,
});

const added: string[] = [];
function reg(t: Template): void {
  registerTemplates([t]);
  added.push(t.id);
}
afterEach(() => { for (const id of added.splice(0)) delete TEMPLATES[id]; });

describe('templateId', () => {
  it('every registered template stamps its own id on generated exercises (and play fallbacks)', () => {
    for (const t of Object.values(TEMPLATES)) {
      for (let seed = 1; seed <= 10; seed++) {
        const ex = t.generate(createRng(seed));
        expect(ex.templateId, t.id).toBe(t.id);
        if (ex.type === 'play') expect(ex.fallback.templateId, t.id).toBeTruthy();
      }
    }
  });
});

describe('hintFor / explainFor', () => {
  const gen = (id: string) => (): Exercise => choice(id);
  it('returns the template hint and explanation', () => {
    reg({ id: 'fx-help', skillId: 's', generate: gen('fx-help'), hint: () => ({ key: 'h' }), explain: (_e, a) => [{ key: 'e1' }, ...(a ? [{ key: 'e2' }] : [])], demo: () => null });
    expect(hintFor(choice('fx-help'))).toEqual({ key: 'h' });
    expect(explainFor(choice('fx-help'))).toEqual([{ key: 'e1' }]);
    expect(explainFor(choice('fx-help'), { type: 'choice', index: 1 })).toEqual([{ key: 'e1' }, { key: 'e2' }]);
  });

  it('returns null / [] for an unknown template or one without hooks', () => {
    reg({ id: 'fx-bare', skillId: 's', generate: gen('fx-bare') } as unknown as Template);
    expect(hintFor(choice('nope'))).toBeNull();
    expect(explainFor(choice('nope'))).toEqual([]);
    expect(hintFor(choice('fx-bare'))).toBeNull();
    expect(explainFor(choice('fx-bare'))).toEqual([]);
  });

  it('play: explanation delegates to the fallback unless answered with a play answer', () => {
    reg({ id: 'fx-fb', skillId: 's', generate: gen('fx-fb'), hint: () => ({ key: 'fb-h' }), explain: () => [{ key: 'fb-e' }], demo: () => null });
    reg({ id: 'fx-play', skillId: 's', generate: gen('fx-play'), explain: () => [{ key: 'play-e' }] } as unknown as Template);
    const ex = play('fx-play', choice('fx-fb'));
    expect(explainFor(ex)).toEqual([{ key: 'fb-e' }]);
    expect(explainFor(ex, { type: 'choice', index: 0 } as Answer)).toEqual([{ key: 'fb-e' }]);
    expect(explainFor(ex, { type: 'play', result: 'correct' })).toEqual([{ key: 'play-e' }]);
  });

  it('play: hint is the play template own hint if defined, else the fallback hint', () => {
    reg({ id: 'fx-fb2', skillId: 's', generate: gen('fx-fb2'), hint: () => ({ key: 'fb-h' }), explain: () => [], demo: () => null });
    reg({ id: 'fx-play2', skillId: 's', generate: gen('fx-play2') } as unknown as Template);
    reg({ id: 'fx-play3', skillId: 's', generate: gen('fx-play3'), hint: () => ({ key: 'own-h' }), explain: () => [], demo: () => null });
    expect(hintFor(play('fx-play2', choice('fx-fb2')))).toEqual({ key: 'fb-h' });
    expect(hintFor(play('fx-play3', choice('fx-fb2')))).toEqual({ key: 'own-h' });
  });
});
