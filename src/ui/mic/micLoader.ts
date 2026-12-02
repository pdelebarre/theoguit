import type { MicInput } from '../../mic/input';

/** Opens the mic (test seam for `openMic`); `opts.ctx` is the AudioContext made in the user gesture. */
export type MicFactory = (opts?: { ctx?: AudioContext }) => Promise<MicInput>;
/** Test seam: how the gesture-time AudioContext is made (null when Web Audio is missing). */
export type AudioContextFactory = () => AudioContext | null;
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

/** Makes the gesture-time AudioContext (null when Web Audio is missing). */
export function gestureContext(): AudioContext | null {
  try {
    return typeof AudioContext === 'undefined' ? null : new AudioContext();
  } catch {
    return null;
  }
}

/**
 * iOS only lets audio start inside a user gesture: call this synchronously in the click handler,
 * before any await, then pass the context to `openMic({ ctx })`, which owns it from then on.
 */
export function startGestureContext(make: AudioContextFactory = gestureContext): AudioContext | null {
  const ctx = make();
  if (ctx) {
    try {
      void Promise.resolve(ctx.resume?.()).catch(() => undefined);
    } catch {
      dropContext(ctx);
      return null;
    }
  }
  return ctx;
}

/** Closes a gesture context that was never handed to `openMic`. */
export function dropContext(ctx: AudioContext | null): void {
  if (ctx) void Promise.resolve(ctx.close()).catch(() => undefined);
}
