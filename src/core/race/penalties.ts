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
  [/SERVE TIME PENALTY|SERVING A PENALTY/, 'serving-penalty'],
  [/SAFETY CAR|\bVSC\b/, 'safety-car'],
  [/ERRATICALLY/, 'erratic-driving'],
  [/CHANGE OF DIRECTION/, 'change-of-direction'],
  [/BLUE FLAG/, 'blue-flags'],
  [/START(ING)? PROCEDURE|FORMATION LAP/, 'start-procedure'],
  [/RACE DIRECTOR/, 'race-director'],
  [/INCIDENT INVOLVING/, 'incident'],
];

// "5 SECOND TIME PENALTY", "10 SECOND STOP/GO PENALTY", "DRIVE THROUGH PENALTY", "STOP-AND-GO PENALTY";
// the reason after " - " (sometimes "-REASON" with no space); the incident's clock time "(15:04:34)".
const PENALTY_MESSAGE = /(?:(\d+) SECOND (TIME |STOP\/GO |STOP AND GO |STOP-AND-GO )?|(DRIVE THROUGH|STOP-AND-GO|STOP AND GO|STOP\/GO) )PENALTY FOR CAR \d+ \((\w+)\)(?: ?- ?([^(]+))?\s*(?:\((\d\d:\d\d:\d\d)\))?/;
const INCIDENT_TIME = /\((\d\d:\d\d:\d\d)\)/;

/**
 * A penalty message without a reason (Albon, Silverstone 2026) refers to an incident by its clock
 * time; the "NOTED" / "UNDER INVESTIGATION" message for that incident, naming the same driver, has it.
 */
function reasonFromIncident(messages: readonly string[], driver: string, time: string): string {
  for (const message of messages) {
    if (message.includes('PENALTY') || !message.includes(`(${driver})`) || INCIDENT_TIME.exec(message)?.[1] !== time) continue;
    const reason = / - ([^(]+)\(/.exec(message)?.[1]?.trim();
    if (reason !== undefined && reason !== '') return reason;
  }
  // No reason anywhere: keep the incident itself ("TURN 6 INCIDENT INVOLVING CARS 23 (ALB) AND 87 (BEA)").
  const incident = messages.find((message) => !message.includes('PENALTY') && message.includes(`(${driver})`) && INCIDENT_TIME.exec(message)?.[1] === time);
  return incident === undefined ? '' : incident.replace(/^FIA STEWARDS: /, '').replace(/ (NOTED|UNDER INVESTIGATION|WILL BE INVESTIGATED.*?)? ?\(\d\d:\d\d:\d\d\)$/, '').trim();
}

export function reasonOf(rawReason: string): PenaltyReason {
  return REASON_PATTERNS.find(([pattern]) => pattern.test(rawReason))?.[1] ?? 'other';
}

/** Penalties issued in the race (served notices are ignored), grouped by driver + seconds + kind + reason. */
export function penalties(session: RaceSession): PenaltyGroup[] {
  const groups = new Map<string, PenaltyGroup>();
  const messages = session.raceControl.map((entry) => entry.message);
  for (const message of messages) {
    if (/PENALTY SERVED/.test(message)) continue;
    const match = PENALTY_MESSAGE.exec(message);
    if (match === null) continue;
    const [, secondsText, timeKind, noSecondsKind, driverCode, reasonText, incidentTime] = match;
    const seconds = secondsText === undefined ? 0 : Number(secondsText);
    const kind: PenaltyGroup['kind'] = noSecondsKind === 'DRIVE THROUGH' ? 'drive-through' : noSecondsKind !== undefined || (timeKind !== undefined && /STOP/.test(timeKind)) ? 'stop-go' : 'time';
    const driver = driverCode ?? '';
    const stated = (reasonText ?? '').trim();
    const rawReason = stated !== '' || incidentTime === undefined ? stated : reasonFromIncident(messages, driver, incidentTime);
    const reason = reasonOf(rawReason);
    const key = `${driver}|${seconds}|${kind}|${reason}|${reason === 'other' ? rawReason : ''}`;
    const previous = groups.get(key);
    groups.set(key, { driver, seconds, kind, reason, rawReason, count: (previous?.count ?? 0) + 1 });
  }
  return [...groups.values()];
}

const SERVED_TIME = /PENALTY SERVED - (\d+) SECOND TIME PENALTY FOR CAR \d+ \((\w+)\)/;

/**
 * Time penalties never served in a pit stop, per driver, in seconds: the stewards add them to the race
 * time after the finish (Gasly at Monaco 2026: two 5 s penalties, no "PENALTY SERVED"). Issued time
 * penalties minus served ones; drive-throughs and stop-and-gos are served in the race.
 */
export function unservedTimePenalties(session: RaceSession): Map<string, number> {
  const owed = new Map<string, number>();
  for (const group of penalties(session)) if (group.kind === 'time') owed.set(group.driver, (owed.get(group.driver) ?? 0) + group.seconds * group.count);
  for (const { message } of session.raceControl) {
    const served = SERVED_TIME.exec(message);
    if (served === null) continue;
    const driver = served[2] ?? '';
    owed.set(driver, (owed.get(driver) ?? 0) - Number(served[1]));
  }
  return new Map([...owed].filter(([, seconds]) => seconds > 0));
}
