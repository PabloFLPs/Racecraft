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
  return group.reason === 'other' && group.rawReason !== '' ? `“${group.rawReason.toLowerCase()}”` : t.debrief.penalties.reason[group.reason];
}
