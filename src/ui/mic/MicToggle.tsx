import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { localDay } from '../../game/progress';
import { appStore, useAppStore } from '../../store/appStore';
import { ConfirmDialog } from '../ConfirmDialog';
import { useMicSession } from './micSession';
import { takeTuneNudge } from '../tools/links';
import './mic.css';
import '../tools/tools.css';

export interface MicToggleProps {
  /** The lesson already has answers, so leaving for mic setup (which restarts it) asks first. */
  answered?: boolean;
  /** A play exercise is on screen awaiting an answer: turning on opens the mic now, in this tap. */
  playOnScreen?: boolean;
  /** The lesson was built with play exercises; if not, turning on only affects the next lessons. */
  hasPlay?: boolean;
}

/**
 * "🎸 Guitar in hand" switch for the lesson top bar. It shows the user's intent (appStore.micMode,
 * Ruling R9): lessons started while it is on mix in "play it" exercises. The mic itself opens only
 * from a tap while a play exercise is on screen (here, or the exercise's "Start listening" button).
 */
export function MicToggle({ answered = false, playOnScreen = false, hasPlay = true }: MicToggleProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const session = useMicSession();
  const micMode = useAppStore((s) => s.micMode);
  const [confirmSetup, setConfirmSetup] = useState(false);
  const [nextLessonNote, setNextLessonNote] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [confirmTuner, setConfirmTuner] = useState(false);
  if (!session) return null;
  const on = micMode;
  const here = encodeURIComponent(pathname + search);
  const goSetup = () => navigate(`/mic-setup?return=${here}`);
  const goTuner = () => navigate(`/tuner?return=${here}`);
  /** Turned on: once a day, suggest a quick tune-up. */
  const turnedOn = () => {
    appStore.getState().setMicMode(true);
    if (takeTuneNudge(localDay(new Date()))) setNudge(true);
  };
  const needSetup = () => {
    if (answered) setConfirmSetup(true);
    else goSetup();
  };

  const toggle = async () => {
    if (on || session.opening) {
      session.close();
      setNextLessonNote(false);
      setNudge(false);
      appStore.getState().setMicMode(false);
      return;
    }
    if (playOnScreen) {
      const r = await session.open();
      if (r === 'on') turnedOn();
      else if (r === 'error') appStore.getState().setMicMode(false);
      else if (r === 'setup') needSetup();
      return;
    }
    const r = await session.ready();
    if (r === 'setup') needSetup();
    else if (r === 'ready') {
      turnedOn();
      if (!hasPlay) setNextLessonNote(true);
    }
  };

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-busy={session.opening || undefined}
        className="mictoggle"
        onPointerEnter={session.preload}
        onFocus={session.preload}
        onTouchStart={session.preload}
        onClick={() => void toggle()}
      >
        <span aria-hidden="true">🎸</span>
        <span className="mictoggle__label">{t('mic.toggle')}</span>
        <span className="mictoggle__track" aria-hidden="true"><span className="mictoggle__thumb" /></span>
      </button>
      {session.error && !on && <p role="alert" className="mic__error mictoggle__error">{t(session.error)}</p>}
      {nextLessonNote && on && !hasPlay && <p role="status" className="mictoggle__note">{t('mic.nextLesson')}</p>}
      {nudge && on && (
        <p role="status" className="mictoggle__nudge">
          <button type="button" onClick={() => (answered ? setConfirmTuner(true) : goTuner())}>
            {t('tools.nudge')}<span aria-hidden="true"> →</span>
          </button>
        </p>
      )}
      {confirmTuner && (
        <ConfirmDialog
          title={t('tools.leaveTitle')}
          body={t('tools.leaveBody')}
          cancelLabel={t('tools.leaveCancel')}
          confirmLabel={t('tools.leaveConfirm')}
          onCancel={() => setConfirmTuner(false)}
          onConfirm={goTuner}
        />
      )}
      {confirmSetup && (
        <ConfirmDialog
          title={t('mic.setupConfirm.title')}
          body={t('mic.setupConfirm.body')}
          cancelLabel={t('mic.setupConfirm.cancel')}
          confirmLabel={t('mic.setupConfirm.confirm')}
          onCancel={() => setConfirmSetup(false)}
          onConfirm={goSetup}
        />
      )}
    </>
  );
}
