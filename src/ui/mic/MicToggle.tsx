import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { appStore } from '../../store/appStore';
import { useMicSession } from './micSession';
import './mic.css';

/**
 * "🎸 Guitar in hand" switch for the lesson top bar. On = the lesson's mic is open.
 * The session preference (appStore.micMode) decides whether the next lessons mix in "play it" exercises.
 */
export function MicToggle() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const session = useMicSession();
  if (!session) return null;
  const on = session.mic !== null;

  const toggle = async () => {
    if (on || session.opening) {
      session.close();
      appStore.getState().setMicMode(false);
      return;
    }
    const r = await session.open();
    if (r === 'on') appStore.getState().setMicMode(true);
    else if (r === 'error') appStore.getState().setMicMode(false);
    else if (r === 'setup') {
      appStore.getState().setMicMode(true);
      navigate(`/mic-setup?return=${encodeURIComponent(pathname + search)}`);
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
        <span className="mictoggle__label">{t('mic.toggle')}</span>
        <span className="mictoggle__track" aria-hidden="true"><span className="mictoggle__thumb" /></span>
      </button>
      {session.error && !on && <p role="alert" className="mic__error mictoggle__error">{t(session.error)}</p>}
    </>
  );
}
