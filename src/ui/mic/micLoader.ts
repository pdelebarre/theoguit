import type { MicInput } from '../../mic/input';

export type MicFactory = () => Promise<MicInput>;
/** The mic engine (and pitchy) load only when first needed, never in the entry chunk. */
export type MicModule = typeof import('../../mic');
export const loadMic = (): Promise<MicModule> => import('../../mic');

export function errorKey(e: unknown): string {
  const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : 'unknown';
  return `mic.errors.${code === 'denied' || code === 'unavailable' ? code : 'unknown'}`;
}
