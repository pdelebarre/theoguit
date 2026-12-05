import { describe, expect, it } from 'vitest';
import { createAppStore } from '../../src/store/appStore';
import type { ProgressStore } from '../../src/store/progressStore';
import type { ProgressState } from '../../src/game/progress';

class MemStore implements ProgressStore {
  saved: ProgressState | null = null;
  saves = 0;
  load() { return null; }
  save(s: ProgressState) { this.saved = s; this.saves++; }
  clear() { this.saved = null; }
}
const NOW = new Date(2026, 11, 5, 12);
const DAY = '2026-12-05';

describe('finishGame', () => {
  it('records items, adds the XP once, and touches nothing else', () => {
    const mem = new MemStore();
    const store = createAppStore(mem, () => NOW, () => []);
    const before = store.getState().progress;
    store.getState().finishGame({
      records: [
        { itemId: 'note-on-string:6:3', skillId: 'G2-1', firstTry: true },
        { itemId: 'note-on-string:5:2', skillId: 'G2-1', firstTry: false },
      ],
      xp: 7,
    });
    const p = store.getState().progress;
    expect(p.xpByDay[DAY]).toBe(7);
    expect(p.xpTotal).toBe(7);
    expect(p.items['note-on-string:6:3']).toMatchObject({ seen: 1, correct: 1, skillId: 'G2-1' });
    expect(p.items['note-on-string:5:2']).toMatchObject({ seen: 1, correct: 0 });
    expect(p.skills).toEqual(before.skills);
    expect(p.achievements).toEqual(before.achievements);
    expect(mem.saves).toBe(1);
  });

  it('with no XP it still records the items', () => {
    const store = createAppStore(new MemStore(), () => NOW, () => []);
    store.getState().finishGame({ records: [{ itemId: 'note-on-string:6:0', skillId: 'G2-1', firstTry: true }], xp: 0 });
    const p = store.getState().progress;
    expect(p.xpTotal).toBe(0);
    expect(p.items['note-on-string:6:0']?.seen).toBe(1);
  });
});
