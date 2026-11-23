import { describe, expect, it } from 'vitest';
import { penalties, reasonOf } from './penalties.ts';
import type { RaceSession } from './types.ts';

const session = (messages: string[]): RaceSession =>
  ({ raceControl: messages.map((message) => ({ lap: 1, category: 'Other', message })) }) as unknown as RaceSession;

describe('penalties', () => {
  it('groups repeated penalties for the same driver, length and reason', () => {
    const result = penalties(
      session([
        'FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 18 (STR) - TRACK LIMITS',
        'FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 18 (STR) - TRACK LIMITS',
        'FIA STEWARDS: 10 SECOND TIME PENALTY FOR CAR 44 (HAM) - CAUSING A COLLISON',
        'FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 18 (STR) SERVED - PENALTY SERVED',
      ]),
    );
    expect(result).toEqual([
      { driver: 'STR', seconds: 5, kind: 'time', reason: 'track-limits', rawReason: 'TRACK LIMITS', count: 2 },
      { driver: 'HAM', seconds: 10, kind: 'time', reason: 'causing-collision', rawReason: 'CAUSING A COLLISON', count: 1 },
    ]);
  });

  it('reads stop/go penalties and penalties without a reason', () => {
    const [group] = penalties(session(['FIA STEWARDS: 10 SECOND STOP/GO PENALTY FOR CAR 1 (VER)']));
    expect(group).toMatchObject({ driver: 'VER', kind: 'stop-go', reason: 'other', rawReason: '' });
  });

  it('prefers the more specific reason when several match', () => {
    expect(reasonOf('LEAVING THE TRACK AND GAINING AN ADVANTAGE')).toBe('leaving-track-advantage');
    expect(reasonOf('SOMETHING NEW')).toBe('other');
  });
});
