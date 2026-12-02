import type { MicInput } from '../../mic/input';

export type MicFactory = () => Promise<MicInput>;
/** The mic engine (and pitchy) load only when first needed, never in the entry chunk. */
export type MicModule = typeof import('../../mic');
export const loadMic = (): Promise<MicModule> => import('../../mic');

export function errorKey(e: unknown): string {
  const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : 'unknown';
  return `mic.errors.${code === 'denied' || code === 'unavailable' ? code : 'unknown'}`;
}

/** Only in-app paths: no protocol-relative URLs, backslashes or control characters. */
// eslint-disable-next-line no-control-regex
export const safeReturn = (r: string | null): string => (r && /^\/(?![/\\])[^\\\u0000-\u001f]*$/.test(r) ? r : '/settings');

/** Calls `onHidden` when the page goes to the background (the mic must not keep listening). */
export function onPageHidden(onHidden: () => void): () => void {
  const h = () => { if (document.visibilityState === 'hidden') onHidden(); };
  document.addEventListener('visibilitychange', h);
  return () => document.removeEventListener('visibilitychange', h);
}
