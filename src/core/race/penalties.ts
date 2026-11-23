// Race penalties from race-control messages, grouped so "STR +5s, STR +5s, STR +5s" reads as one line.

import type { PenaltyGroup, PenaltyReason, RaceSession } from './types.ts';

/** Upstream wording → reason code. Order matters: the first match wins ("LEAVING THE TRACK…" before "TRACK LIMITS"). */
const REASON_PATTERNS: readonly (readonly [RegExp, PenaltyReason])[] = [
  [/LEAVING THE TRACK AND GAINING/, 'leaving-track-advantage'],
  [/TRACK LIMITS/, 'track-limits'],
  [/REJOINING UNSAFELY/, 'unsafe-rejoin'],
  [/CAUSING A COLLIS/, 'causing-collision'], // FIA messages sometimes spell it "COLLISON"
  [/FALSE START/, 'false-start'],
  [/SPEEDING/, 'pit-speeding'],
  [/UNSAFE RELEASE/, 'unsafe-release'],
  [/FORCING/, 'forcing-off'],
  [/PIT LANE/, 'pit-lane'],
  [/YELLOW/, 'yellow-flag'],
  [/SAFETY CAR/, 'safety-car'],
];

const PENALTY_MESSAGE = /(\d+) SECOND (TIME |STOP\/GO |STOP AND GO )?PENALTY FOR CAR \d+ \((\w+)\)(?: - ([^(]+))?/;

export function reasonOf(rawReason: string): PenaltyReason {
  return REASON_PATTERNS.find(([pattern]) => pattern.test(rawReason))?.[1] ?? 'other';
}

/** Penalties issued in the race (served notices are ignored), grouped by driver + seconds + kind + reason. */
export function penalties(session: RaceSession): PenaltyGroup[] {
  const groups = new Map<string, PenaltyGroup>();
  for (const { message } of session.raceControl) {
    if (/PENALTY SERVED/.test(message)) continue;
    const match = PENALTY_MESSAGE.exec(message);
    if (match === null) continue;
    const seconds = Number(match[1]);
    const kind = match[2] !== undefined && /STOP/.test(match[2]) ? 'stop-go' : 'time';
    const driver = match[3] ?? '';
    const rawReason = (match[4] ?? '').trim();
    const reason = reasonOf(rawReason);
    const key = `${driver}|${seconds}|${kind}|${reason}|${reason === 'other' ? rawReason : ''}`;
    const previous = groups.get(key);
    groups.set(key, { driver, seconds, kind, reason, rawReason, count: (previous?.count ?? 0) + 1 });
  }
  return [...groups.values()];
}
