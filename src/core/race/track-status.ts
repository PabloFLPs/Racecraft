// FastF1 track status codes, shared by every analysis: 4 = Safety Car, 5 = Red flag, 6/7 = VSC deployed/ending.

import type { Neutralisation } from './types.ts';

export function neutralisationOf(trackStatus: string): Neutralisation | null {
  if (trackStatus.includes('5')) return 'RED';
  if (trackStatus.includes('4')) return 'SC';
  if (trackStatus.includes('6') || trackStatus.includes('7')) return 'VSC';
  return null;
}
