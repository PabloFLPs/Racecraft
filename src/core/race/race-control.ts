// Race-control timeline (ROADMAP 2.5): the messages that shaped the race, as typed events per lap.
// Pure. The upstream message is kept verbatim as data (never HTML); each locale words the kind.

import type { RaceControlMessage } from './types.ts';

export type RaceControlKind =
  | 'safety-car' | 'vsc' | 'neutral-ending' | 'red-flag' | 'start-aborted' | 'standing-start'
  | 'investigation' | 'no-action' | 'penalty' | 'penalty-served' | 'black-white' | 'reprimand';

export interface RaceControlEvent {
  readonly lap: number;
  readonly kind: RaceControlKind;
  /** Driver codes named in the message, in order ("CAR 23 (ALB)"). */
  readonly drivers: readonly string[];
  /** Upstream text, unchanged. */
  readonly message: string;
}

/** Lanes on the timeline strip: neutralisations and flags, then the stewards' decisions. */
export const RACE_CONTROL_LANE: Readonly<Record<RaceControlKind, 'track' | 'stewards'>> = {
  'safety-car': 'track', vsc: 'track', 'neutral-ending': 'track', 'red-flag': 'track', 'start-aborted': 'track', 'standing-start': 'track',
  investigation: 'stewards', 'no-action': 'stewards', penalty: 'stewards', 'penalty-served': 'stewards', 'black-white': 'stewards', reprimand: 'stewards',
};

/** Order matters: the first match wins ("PENALTY SERVED" before "PENALTY"). Unlisted messages are left out. */
const PATTERNS: readonly (readonly [RegExp, RaceControlKind])[] = [
  [/^VSC DEPLOYED|^VIRTUAL SAFETY CAR DEPLOYED/, 'vsc'],
  [/^SAFETY CAR DEPLOYED/, 'safety-car'],
  [/^VSC ENDING|^VIRTUAL SAFETY CAR ENDING|^SAFETY CAR IN THIS LAP/, 'neutral-ending'],
  [/^RED FLAG|RACE SUSPENDED/, 'red-flag'],
  [/ABORTED START|STARTING PROCEDURE SUSPENDED|DELAYED START|START DELAYED/, 'start-aborted'],
  [/^STANDING START|^ROLLING START/, 'standing-start'],
  [/PENALTY SERVED/, 'penalty-served'],
  [/FIA STEWARDS:.*REPRIMAND/, 'reprimand'],
  [/FIA STEWARDS:.*(SECOND TIME PENALTY|DRIVE THROUGH PENALTY|STOP-AND-GO PENALTY|STOP AND GO PENALTY|STOP\/GO PENALTY)/, 'penalty'],
  [/FIA STEWARDS:.*(NO FURTHER ACTION|NO FURTHER INVESTIGATION)/, 'no-action'],
  [/FIA STEWARDS:.*(UNDER INVESTIGATION|WILL BE INVESTIGATED)/, 'investigation'],
  [/^BLACK AND WHITE FLAG/, 'black-white'],
];

const DRIVER_IN_MESSAGE = /CARS? \d+ \(([A-Z]{3})\)|AND \d+ \(([A-Z]{3})\)/g;

export function driversIn(message: string): string[] {
  const codes: string[] = [];
  for (const match of message.matchAll(DRIVER_IN_MESSAGE)) {
    const code = match[1] ?? match[2];
    if (code !== undefined && !codes.includes(code)) codes.push(code);
  }
  return codes;
}

/** Messages that matter for the story, in upstream order (which is time order); repeats on one lap collapse. */
export function raceControlTimeline(messages: readonly RaceControlMessage[], totalLaps: number): RaceControlEvent[] {
  const events: RaceControlEvent[] = [];
  const seen = new Set<string>();
  for (const { lap, message } of messages) {
    if (lap === null) continue;
    const kind = PATTERNS.find(([pattern]) => pattern.test(message))?.[1];
    if (kind === undefined) continue;
    const key = `${lap}|${message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    events.push({ lap: Math.min(Math.max(1, lap), totalLaps), kind, drivers: driversIn(message), message });
  }
  return events;
}
