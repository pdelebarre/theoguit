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
export function GameMic({ question, attempt, active, onResult }: { question: Exercise; attempt: string; active: boolean; onResult: (right: boolean) => void }) {
  const { t } = useTranslation();
  const session = useMicSession();
  const live = useRef(onResult);
  live.current = onResult;
  const mic = session?.mic ?? null;
  const lib = session?.lib ?? null;
  const note = askedNote(question);

  useEffect(() => {
    if (!active || !mic || !lib || !note) return;
    const detector = lib.createDetector({ kind: 'note', pc: pitchClass(note) }, { noiseRms: lib.loadCalibration()?.noiseRms ?? 0 }, { closeAfterMs: GAME_CLOSE_MS });
    let done = false;
    const off = mic.frames((f) => {
      if (done) return;
      const s = detector.push(f);
      if (s.state === 'correct' || s.state === 'close') {
        done = true;
        off();
        live.current(s.state === 'correct');
      }
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one detector per attempt
  }, [active, mic, lib, attempt]);

  if (!session) return null;
  if (!mic) {
    return (
      <button type="button" className="chip game__listen" disabled={session.opening} onClick={() => void session.open()}>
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
