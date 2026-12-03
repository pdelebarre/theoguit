import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AccountError, getAccountApi } from '../../account/api';
import type { AccountApi } from '../../account/api';
import { useAccount } from '../../account/useAccount';
import type { SyncService } from '../../account/sync';
import { appStore } from '../../store/appStore';
import { Button } from '../Button';
import { ConfirmDialog } from '../ConfirmDialog';
import './account.css';

export interface AccountSectionProps {
  /** Test injection points. */
  load?: () => Promise<SyncService | null>;
  configured?: boolean;
  loadApi?: () => Promise<AccountApi | null>;
}

export function relativeTime(iso: string, locale: string, now = Date.now()): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return rtf.format(0, 'minute');
  if (minutes < 60) return rtf.format(-minutes, 'minute');
  if (minutes < 60 * 24) return rtf.format(-Math.round(minutes / 60), 'hour');
  return rtf.format(-Math.round(minutes / 1440), 'day');
}

function errorKey(e: unknown): string {
  const code = e instanceof AccountError ? e.code : 'unknown';
  return `account.errors.${code}`;
}

export function AccountSection({ load, configured, loadApi = getAccountApi }: AccountSectionProps) {
  const { t, i18n } = useTranslation();
  const account = useAccount(load, configured);
  const { service, user, status, lastSyncedAt } = account;
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };
  const getApi = async () => {
    const api = await loadApi();
    if (!api) throw new AccountError('unknown');
    return api;
  };

  const sendCode = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await (await getApi()).sendCode(email.trim());
      setCode('');
      setStep('code');
    });
  };
  const verify = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const signedIn = await (await getApi()).verifyCode(email.trim(), code.trim());
      await service?.onSignedIn(signedIn);
      setStep('email');
      setCode('');
    });
  };
  const exportData = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const payload = { exportedAt: new Date().toISOString(), account: { email: user?.email ?? '' }, progress: appStore.getState().progress };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `theoguit-progress-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  let body;
  if (!account.configured) {
    body = <p className="settings__hint">{t('account.unavailable')}</p>;
  } else if (user) {
    const offline = status === 'offline' || (typeof navigator !== 'undefined' && navigator.onLine === false);
    body = (
      <>
        <p>{t('account.signedInAs', { email: user.email })}</p>
        <p className="account__status" role="status">
          {status === 'syncing' && t('account.status.syncing')}
          {status === 'synced' && lastSyncedAt && t('account.status.synced', { time: relativeTime(lastSyncedAt, i18n.language) })}
          {status === 'synced' && !lastSyncedAt && t('account.status.syncedNow')}
          {status === 'idle' && (lastSyncedAt ? t('account.status.synced', { time: relativeTime(lastSyncedAt, i18n.language) }) : t('account.status.idle'))}
          {status === 'offline' && t('account.status.offline')}
          {status === 'error' && (
            <>
              {t('account.status.error')}{' '}
              <button type="button" className="account__link" onClick={() => void service?.syncNow()}>{t('account.retry')}</button>
            </>
          )}
        </p>
        <div className="account__actions">
          <Button variant="secondary" size="lg" disabled={status === 'syncing'} onClick={() => void service?.syncNow()}>{t('account.syncNow')}</Button>
          <Button variant="secondary" size="lg" onClick={exportData}>{t('account.export')}</Button>
          <Button variant="secondary" size="lg" disabled={busy} onClick={() => void run(async () => { await service?.signOut(); })}>{t('account.signOut')}</Button>
          <Button variant="secondary" size="lg" disabled={offline} aria-describedby={offline ? 'account-delete-hint' : undefined} onClick={() => setDeleting(true)}>{t('account.delete')}</Button>
        </div>
        {offline && <p className="settings__hint" id="account-delete-hint">{t('account.deleteOffline')}</p>}
        {deleting && (
          <ConfirmDialog
            title={t('account.deleteConfirmTitle')}
            body={t('account.deleteConfirmBody')}
            cancelLabel={t('account.deleteCancel')}
            confirmLabel={t('account.deleteConfirm')}
            onCancel={() => setDeleting(false)}
            onConfirm={() => {
              setDeleting(false);
              void run(async () => { await service?.deleteAccount(); });
            }}
          />
        )}
      </>
    );
  } else if (step === 'email') {
    body = (
      <form className="account__form" onSubmit={sendCode}>
        <p className="settings__hint">{t('account.intro')}</p>
        <label className="account__label">
          {t('account.email')}
          <input className="account__input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <Button type="submit" size="lg" disabled={busy || !email.trim()}>{t('account.sendCode')}</Button>
      </form>
    );
  } else {
    body = (
      <form className="account__form" onSubmit={verify}>
        <p>{t('account.checkEmail', { email: email.trim() })}</p>
        <p className="settings__hint">{t('account.checkEmailHint')}</p>
        <label className="account__label">
          {t('account.code')}
          <input
            className="account__input account__input--code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <Button type="submit" size="lg" disabled={busy || code.length !== 6}>{t('account.verify')}</Button>
        <Button variant="secondary" size="lg" disabled={busy} onClick={() => { setStep('email'); setError(null); }}>{t('account.otherEmail')}</Button>
      </form>
    );
  }

  return (
    <div className="settings__group account" id="account">
      <h2>{t('account.title')}</h2>
      {body}
      {error && <p className="account__error" role="alert">{t(error)}</p>}
    </div>
  );
}
