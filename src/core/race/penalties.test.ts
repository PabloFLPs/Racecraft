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

describe('post-race penalties', () => {
  it('adds unserved time penalties and re-ranks the lead-lap finishers (Gasly, Monaco 2026)', async () => {
    const { unservedTimePenalties } = await import('./penalties.ts');
    const { applyPostRacePenalties } = await import('./analysis.ts');
    const owed = unservedTimePenalties(session([
      'FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 10 (GAS) - SPEEDING IN THE PIT LANE',
      'FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 10 (GAS) - SPEEDING IN THE PIT LANE',
      'FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 23 (ALB) - TRACK LIMITS',
      'FIA STEWARDS: PENALTY SERVED - 5 SECOND TIME PENALTY FOR CAR 23 (ALB) (15:04:34)',
    ]));
    expect([...owed]).toEqual([['GAS', 10]]);
    const base = { lapsCompleted: 78, status: 'Finished', positionAfterLap1: 3, pitStops: 1, postRacePenaltySec: 0, timingGlitch: false };
    const rows = applyPostRacePenalties([
      { ...base, driver: 'ANT', finalPosition: 1, finishSessionTimeSec: 6000, positionsGained: 2, gapToWinnerSec: 0 },
      { ...base, driver: 'GAS', finalPosition: 2, finishSessionTimeSec: 6004, positionsGained: 1, gapToWinnerSec: 4 },
      { ...base, driver: 'HAD', finalPosition: 3, finishSessionTimeSec: 6008, positionsGained: 0, gapToWinnerSec: 8 },
      { ...base, driver: 'LAP', finalPosition: 4, finishSessionTimeSec: 6100, status: '+1 Lap', lapsCompleted: 77, positionsGained: -1, gapToWinnerSec: null },
    ], owed);
    expect(rows.map((row) => [row.driver, row.finalPosition, row.gapToWinnerSec, row.postRacePenaltySec])).toEqual([
      ['ANT', 1, 0, 0], ['HAD', 2, 8, 0], ['GAS', 3, 14, 10], ['LAP', 4, null, 0],
    ]);
  });
});
