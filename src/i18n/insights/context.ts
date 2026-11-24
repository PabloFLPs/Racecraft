import type { Format } from '../format.ts';
import type { Messages } from '../messages/pt-br.ts';
import type { PenaltyGroup } from '../../core/race/types.ts';

/** What an insight writer needs to word a fact: names, numbers and the locale's vocabulary. */
export interface WriterContext {
  readonly name: (driverCode: string) => string;
  readonly f: Format;
  readonly t: Messages;
}

/** "+5 s", "+10 s stop and go", "drive-through", "stop and go" (no length given). */
export function penaltyLength(group: Pick<PenaltyGroup, 'seconds' | 'kind'>, t: Messages): string {
  if (group.kind === 'drive-through') return t.debrief.penalties.driveThrough;
  if (group.kind === 'stop-go') return group.seconds > 0 ? `+${group.seconds} s ${t.debrief.penalties.stopGo}` : t.debrief.penalties.stopGo;
  return `+${group.seconds} s`;
}

/** The reason in the locale's words; a reason with no code keeps the upstream wording, quoted (it is data, in English). */
export function penaltyReason(group: Pick<PenaltyGroup, 'reason' | 'rawReason'>, t: Messages): string {
  if (group.reason === 'other' && group.rawReason !== '') return `“${group.rawReason.toLowerCase()}”`;
  // The incident itself, when no message gives a reason: "incident with BEA at T6, no reason given".
  if (group.reason === 'incident') {
    const turn = /TURN (\d+)/.exec(group.rawReason)?.[1];
    const others = [...group.rawReason.matchAll(/\(([A-Z]{3})\)/g)].map((match) => match[1]).slice(1);
    return t.debrief.penalties.incidentWith(others.join(', '), turn === undefined ? null : `T${turn}`);
  }
  return t.debrief.penalties.reason[group.reason];
}
