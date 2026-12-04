/**
 * iPhone audio session (Safari's Audio Session API).
 *
 * Safari plays Web Audio as "ambient" by default: the ring/silent switch mutes it on the
 * iPhone speaker, while headphones (AirPods) still play. Theoguit's sounds are things the
 * learner asked to hear (Play, Show me, the metronome), so the page uses "playback",
 * which ignores the silent switch. While the microphone is open it needs "play-and-record".
 * Browsers without the API (everything but Safari) are left alone.
 */
type SessionType = 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';

let micUsers = 0;

function setType(type: SessionType): void {
  try {
    const session = (globalThis.navigator as (Navigator & { audioSession?: { type: SessionType } }) | undefined)?.audioSession;
    if (session && session.type !== type) session.type = type;
  } catch {
    /* unsupported value or a locked session: keep the browser's default */
  }
}

/** Before playing sound: play through the silent switch (unless the mic is open). */
export function preferPlayback(): void {
  if (micUsers === 0) setType('playback');
}

/** While the mic is open. Call the returned function once the mic is released (extra calls are ignored). */
export function beginMicSession(): () => void {
  micUsers++;
  setType('play-and-record');
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    micUsers = Math.max(0, micUsers - 1);
    if (micUsers === 0) setType('playback');
  };
}

export function resetAudioSessionForTests(): void {
  micUsers = 0;
}
