// "My driver": one driver the reader follows across every race page (charts, duel, tables).
import { useStoredJson } from './browser-state.ts';

export const MY_DRIVER_KEY = 'racecraft:my-driver';
const isDriverCode = (value: unknown): value is string | null => value === null || (typeof value === 'string' && /^[A-Z]{3}$/.test(value));

export function useMyDriver(): readonly [string | null, (code: string | null) => void] {
  return useStoredJson<string | null>(MY_DRIVER_KEY, null, isDriverCode);
}
