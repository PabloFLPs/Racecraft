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

  it('reads drive-throughs and stop-and-gos without a length', () => {
    const result = penalties(session([
      'FIA STEWARDS: DRIVE THROUGH PENALTY FOR CAR 31 (OCO) - SPEEDING IN THE PIT LANE',
      'FIA STEWARDS: STOP-AND-GO PENALTY FOR CAR 87 (BEA) - FAILING TO SERVE TIME PENALTY CORRECTLY',
    ]));
    expect(result.map((g) => [g.driver, g.kind, g.seconds, g.reason])).toEqual([['OCO', 'drive-through', 0, 'pit-speeding'], ['BEA', 'stop-go', 0, 'serving-penalty']]);
  });

  it('takes the reason from the incident message with the same clock time, and accepts "-REASON"', () => {
    const [albon, sainz] = penalties(session([
      'TURN 3 INCIDENT INVOLVING CARS 23 (ALB) AND 10 (GAS) NOTED - CAUSING A COLLISION (15:04:34)',
      'TURN 1 INCIDENT INVOLVING CAR 55 (SAI) NOTED - TRACK LIMITS (15:04:34)',
      'FIA STEWARDS: 10 SECOND TIME PENALTY FOR CAR 23 (ALB) (15:04:34)',
      'FIA STEWARDS: 10 SECOND TIME PENALTY FOR CAR 55 (SAI) -LEAVING THE TRACK AND GAINING AN ADVANTAGE ',
    ]));
    expect(albon).toMatchObject({ driver: 'ALB', reason: 'causing-collision', rawReason: 'CAUSING A COLLISION' });
    expect(sainz).toMatchObject({ driver: 'SAI', reason: 'leaving-track-advantage' });
  });

  it('keeps the incident when no message gives a reason (Albon, Silverstone 2026)', () => {
    const [albon] = penalties(session([
      'TURN 6 INCIDENT INVOLVING CARS 23 (ALB) AND 87 (BEA) NOTED (15:04:34)',
      'FIA STEWARDS: 10 SECOND TIME PENALTY FOR CAR 23 (ALB) (15:04:34)',
    ]));
    expect(albon).toMatchObject({ reason: 'incident', rawReason: 'TURN 6 INCIDENT INVOLVING CARS 23 (ALB) AND 87 (BEA)' });
  });

  it('prefers the more specific reason when several match', () => {
    expect(reasonOf('LEAVING THE TRACK AND GAINING AN ADVANTAGE')).toBe('leaving-track-advantage');
    expect(reasonOf('SOMETHING NEW')).toBe('other');
  });
});
