import { afterEach, describe, expect, it } from 'vitest';
import { demoFor, hintMarksFor } from '../../src/content/help';
import { TEMPLATES, registerTemplates } from '../../src/content/templates';
import type { Demo, Exercise, Template } from '../../src/content/types';

const choice = (templateId: string): Exercise => ({
  id: 'x', templateId, itemId: 'i', skillId: 's', prompt: { text: { key: 'p' } },
  type: 'choice', options: [{ text: { key: 'a' } }, { text: { key: 'b' } }], correct: 0,
});
const play = (templateId: string, fallback: Exercise): Exercise => ({
  id: 'p', templateId, itemId: 'pi', skillId: 's', prompt: { text: { key: 'p' } },
  type: 'play', target: { kind: 'note', pc: 0 }, fallback,
});
const demo = (key: string): Demo => ({
  scene: { kind: 'notes', layout: 'line', notes: [{ letter: 'C', acc: 0 }] },
  steps: [{ focus: [0], caption: { key } }],
  answerFocus: [0],
});

const added: string[] = [];
function reg(t: Template): void {
  registerTemplates([t]);
  added.push(t.id);
}
afterEach(() => { for (const id of added.splice(0)) delete TEMPLATES[id]; });
const base = (id: string): Template => ({ id, skillId: 's', generate: () => choice(id), hint: () => ({ key: 'h' }), explain: () => [], demo: () => null });

describe('demoFor', () => {
  it('returns the template demo, passing the answer through', () => {
    reg({ ...base('fx-demo'), demo: (_e, a) => demo(a?.type === 'choice' ? `picked-${a.index}` : 'none') });
    expect(demoFor(choice('fx-demo'))).toEqual(demo('none'));
    expect(demoFor(choice('fx-demo'), { type: 'choice', index: 1 })).toEqual(demo('picked-1'));
  });

  it('is null for an unknown template or one without a demo', () => {
    reg(base('fx-nodemo'));
    expect(demoFor(choice('nope'))).toBeNull();
    expect(demoFor(choice('fx-nodemo'))).toBeNull();
  });

  it('play: delegates to the fallback, whether shown on screen or answered by mic', () => {
    reg({ ...base('fx-fb'), demo: (_e, a) => demo(a?.type === 'choice' ? 'fb-picked' : 'fb') });
    reg(base('fx-play'));
    const ex = play('fx-play', choice('fx-fb'));
    expect(demoFor(ex)).toEqual(demo('fb'));
    expect(demoFor(ex, { type: 'choice', index: 1 })).toEqual(demo('fb-picked'));
    expect(demoFor(ex, { type: 'play', result: 'correct' })).toEqual(demo('fb'));
  });

  it('play: uses the play template own demo when it has one', () => {
    reg({ ...base('fx-fb2'), demo: () => demo('fb') });
    reg({ ...base('fx-play2'), demo: () => demo('own') });
    expect(demoFor(play('fx-play2', choice('fx-fb2')))).toEqual(demo('own'));
  });
});

describe('hintMarksFor', () => {
  const marks = [{ string: 6 as const, fret: 5 }];
  it('returns the template hint marks, [] without the hook or template', () => {
    reg({ ...base('fx-marks'), hintMarks: () => marks });
    reg(base('fx-nomarks'));
    expect(hintMarksFor(choice('fx-marks'))).toEqual(marks);
    expect(hintMarksFor(choice('fx-nomarks'))).toEqual([]);
    expect(hintMarksFor(choice('nope'))).toEqual([]);
  });
  it('play: own marks, else the fallback marks', () => {
    reg({ ...base('fx-mfb'), hintMarks: () => marks });
    reg(base('fx-mplay'));
    reg({ ...base('fx-mplay2'), hintMarks: () => [] });
    expect(hintMarksFor(play('fx-mplay', choice('fx-mfb')))).toEqual(marks);
    expect(hintMarksFor(play('fx-mplay2', choice('fx-mfb')))).toEqual([]);
  });
});
