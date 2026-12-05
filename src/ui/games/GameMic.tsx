import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Exercise } from '../../content/types';
import { pitchClass, type Note } from '../../theory';
import { useMicSession } from '../mic/micSession';
import '../mic/mic.css';

/** A wrong note held this long is a miss in the games (lessons wait 1.5 s). */
export const GAME_CLOSE_MS = 600;

const askedNote = (ex: Exercise): Note | null => (ex.prompt.text.params?.note as { note?: Note } | undefined)?.note ?? null;

/**
 * Listens for one Find it answer on the guitar: the asked note held = right, a steady wrong note = one
 * miss. `attempt` changes for each new try (a new question, or a Coaching fix after a miss).
 */
export function GameMic({
  question,
  attempt,
  active,
  onResult,
  onListen,
}: {
  question: Exercise;
  attempt: string;
  active: boolean;
  onResult: (right: boolean) => void;
  /** Reopen the mic (from a tap: iOS needs the gesture). */
  onListen: () => void;
}) {
  const { t } = useTranslation();
  const session = useMicSession();
  const live = useRef(onResult);
  live.current = onResult;
  const mic = session?.mic ?? null;
  const lib = session?.lib ?? null;
  const note = askedNote(question);
  /** The last pitch class heard as an answer: its string may still ring into the next question. */
  const lastHeard = useRef<number | null>(null);

  useEffect(() => {
    if (!active || !mic || !lib || !note) return;
    const pc = pitchClass(note);
    // No timeout: Race and Coaching wait, High score has its own bar.
    const detector = lib.createDetector({ kind: 'note', pc }, { noiseRms: lib.loadCalibration()?.noiseRms ?? 0 }, { closeAfterMs: GAME_CLOSE_MS, timeoutMs: Infinity });
    let done = false;
    const off = mic.frames((f) => {
      if (done) return;
      const s = detector.push(f);
      if (s.state === 'close' && s.extra.length > 0 && s.extra.every((x) => x === lastHeard.current)) return; // still ringing
      if (s.state === 'correct' || s.state === 'close') {
        done = true;
        off();
        lastHeard.current = s.state === 'correct' ? pc : (s.extra[0] ?? null);
        live.current(s.state === 'correct');
      }
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one detector per attempt
  }, [active, mic, lib, attempt]);

  if (!session) return null;
  if (!mic) {
    return (
      <button type="button" className="chip game__listen" disabled={session.opening} onClick={onListen}>
        {t('games.startListening')}
      </button>
    );
  }
  return (
    <p className="game__listening">
      <span className="play__pulse" aria-hidden="true" /> {t('games.listening')}
    </p>
  );
}
