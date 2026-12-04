import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { beginMicSession, preferPlayback, resetAudioSessionForTests } from '../../src/audio/session';

type Nav = Navigator & { audioSession?: { type: string } };

function installSession(type = 'auto') {
  const session = { type };
  Object.defineProperty(navigator, 'audioSession', { configurable: true, value: session });
  return session;
}

beforeEach(() => resetAudioSessionForTests());
afterEach(() => {
  delete (navigator as Nav).audioSession;
});

describe('audio session (iPhone silent switch)', () => {
  it('playback ignores the silent switch: sets type "playback"', () => {
    const s = installSession('auto');
    preferPlayback();
    expect(s.type).toBe('playback');
  });

  it('does nothing (and does not throw) where the API is missing', () => {
    delete (navigator as Nav).audioSession;
    expect(() => preferPlayback()).not.toThrow();
    expect(() => beginMicSession()()).not.toThrow();
  });

  it('never throws if setting the type throws', () => {
    Object.defineProperty(navigator, 'audioSession', {
      configurable: true,
      value: {
        get type() {
          return 'auto';
        },
        set type(_v: string) {
          throw new Error('nope');
        },
      },
    });
    expect(() => preferPlayback()).not.toThrow();
  });

  it('while the mic is open: play-and-record, and playback never steals it', () => {
    const s = installSession('auto');
    const end = beginMicSession();
    expect(s.type).toBe('play-and-record');
    preferPlayback();
    expect(s.type).toBe('play-and-record');
    end();
    expect(s.type).toBe('playback');
  });

  it('two overlapping mic users: back to playback only after both end, ending twice is harmless', () => {
    const s = installSession('auto');
    const a = beginMicSession();
    const b = beginMicSession();
    a();
    a();
    expect(s.type).toBe('play-and-record');
    b();
    expect(s.type).toBe('playback');
  });
});
