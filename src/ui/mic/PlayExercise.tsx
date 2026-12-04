import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Exercise } from '../../content/types';
import type { DetectState } from '../../mic/detector';
import type { MicInput } from '../../mic/input';
import { useNoteFormatter } from '../../i18n';
import { fromMidi, type PitchClass } from '../../theory';
import { appStore } from '../../store/appStore';
import { Button } from '../Button';
import { ConfirmDialog } from '../ConfirmDialog';
import '../tools/tools.css';
import type { MicLib } from './micSession';
import './mic.css';

type PlayEx = Extract<Exercise, { type: 'play' }>;

export interface PlayExerciseProps {
  exercise: PlayEx;
  mic: MicInput;
  lib: MicLib;
  onResult: (r: 'correct' | 'override') => void;
  onUseScreen: () => void;
}

const sameState = (a: DetectState, b: DetectState) => JSON.stringify(a) === JSON.stringify(b);

/** Listens for the target on the shared mic. Renders only the listening UI; the prompt is shown by ExerciseView. */
export function PlayExercise({ exercise, mic, lib, onResult, onUseScreen }: PlayExerciseProps) {
  const { t } = useTranslation();
  const fmt = useNoteFormatter();
  const [attempt, setAttempt] = useState(0);
  const [st, setSt] = useState<DetectState>({ state: 'listening' });
  const [missedOnce, setMissedOnce] = useState(false);
  /** Misses (close or timeout) in this exercise: from the second one, an out-of-tune guitar is a likely cause. */
  const [misses, setMisses] = useState(0);
  const [confirmTuner, setConfirmTuner] = useState(false);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  /** Screen-reader announcement: set on each state change (and once on entering `close`, with the names). */
  const [announce, setAnnounce] = useState('');
  const done = useRef(false);
  const live = useRef(onResult);
  live.current = onResult;

  useEffect(() => {
    setSt({ state: 'listening' });
    const detector = lib.createDetector(exercise.target, { noiseRms: lib.loadCalibration()?.noiseRms ?? 0 });
    let last: DetectState = { state: 'listening' };
    let missedThisAttempt = false;
    const off = mic.frames((f) => {
      if (done.current) return;
      const next = detector.push(f);
      if (sameState(next, last)) return;
      last = next;
      if (next.state === 'correct') {
        done.current = true;
        off();
        live.current('correct');
        return;
      }
      setSt(next);
      if (next.state !== 'listening') setMissedOnce(true);
      // Counted on entering a miss: `close` updates its note lists without being a new miss.
      if ((next.state === 'close' || next.state === 'timeout') && missedThisAttempt === false) {
        missedThisAttempt = true;
        setMisses((n) => n + 1);
      }
    });
    return off;
  }, [attempt, mic, lib, exercise.target]);

  const names = (pcs: PitchClass[]) => pcs.map((pc) => fmt(fromMidi(60 + pc, 'sharp'), { octave: false })).join(', ');
  const status =
    st.state === 'close' ? t('mic.play.close') : st.state === 'timeout' ? t('mic.play.timeout') : t('mic.play.listening');
  const noteLines =
    st.state === 'close'
      ? [
          st.heard.length > 0 ? { kind: 'heard', text: t('mic.play.heard', { notes: names(st.heard) }) } : null,
          st.missing.length > 0 ? { kind: 'missing', text: t('mic.play.missing', { notes: names(st.missing) }) } : null,
          st.extra.length > 0 ? { kind: 'extra', text: t('mic.play.extra', { notes: names(st.extra) }) } : null,
        ].filter((x): x is { kind: string; text: string } => x !== null)
      : [];
  // Announce on entering a state only: later `close` updates refresh the list silently.
  const kind = st.state;
  const entered = useRef<string>('');
  useEffect(() => {
    if (entered.current === kind) return;
    entered.current = kind;
    setAnnounce(kind === 'close' ? [status, ...noteLines.map((l) => l.text)].join(' ') : status);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- announce once per state entry, with the names of that moment
  }, [kind]);

  // The out-of-tune offer appears without focus moving: say it once, after the miss itself.
  useEffect(() => {
    if (misses === 2) setAnnounce((a) => `${a} ${t('tools.outOfTune')}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the offer first appears
  }, [misses]);

  const override = () => {
    if (done.current) return;
    done.current = true;
    appStore.getState().recordMicReport({ itemId: exercise.itemId, kind: exercise.target.kind });
    onResult('override');
  };

  return (
    <div className="play" data-state={st.state}>
      <div className="play__status">
        {st.state === 'listening' && <span className="play__pulse" aria-hidden="true" />}
        <span aria-hidden="true">🎸</span>
        <p aria-hidden="true">{status}</p>
        <p role="status" aria-live="polite" className="sr-only">{announce}</p>
      </div>
      {noteLines.length > 0 && (
        <ul className="play__notes">
          {noteLines.map((l) => <li key={l.kind} data-kind={l.kind}>{l.text}</li>)}
        </ul>
      )}
      <div className="play__actions">
        {(st.state === 'close' || st.state === 'timeout') && (
          <Button size="lg" onClick={() => setAttempt((n) => n + 1)}>{t('mic.play.tryAgain')}</Button>
        )}
        <Button variant="secondary" onClick={onUseScreen}>{t('mic.play.useScreen')}</Button>
        {missedOnce && <Button variant="ghost" onClick={override}>{t('mic.play.appWrong')}</Button>}
      </div>
      {misses >= 2 && (
        <div className="outoftune">
          <span>{t('tools.outOfTune')}</span>
          <Button variant="ghost" onClick={() => setConfirmTuner(true)}>
            <span aria-hidden="true">🎸 </span>{t('tools.openTuner')}
          </Button>
        </div>
      )}
      {confirmTuner && (
        <ConfirmDialog
          title={t('tools.leaveTitle')}
          body={t('tools.leaveBody')}
          cancelLabel={t('tools.leaveCancel')}
          confirmLabel={t('tools.leaveConfirm')}
          onCancel={() => setConfirmTuner(false)}
          onConfirm={() => navigate(`/tuner?return=${encodeURIComponent(pathname + search)}`)}
        />
      )}
    </div>
  );
}
