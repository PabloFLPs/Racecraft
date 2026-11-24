import { describe, expect, it } from 'vitest';
import { driversIn, raceControlTimeline } from './race-control.ts';

const msg = (lap: number | null, message: string) => ({ lap, message });

describe('raceControlTimeline', () => {
  const events = raceControlTimeline([
    msg(1, 'RISK OF RAIN FOR THE F1 RACE IS 80%'),
    msg(6, 'TURN 5 INCIDENT INVOLVING CAR 44 (HAM) NOTED - LEAVING THE TRACK AND GAINING AN ADVANTAGE (14:04:04)'),
    msg(7, 'FIA STEWARDS: TURN 5 INCIDENT INVOLVING CAR 44 (HAM) UNDER INVESTIGATION - LEAVING THE TRACK AND GAINING AN ADVANTAGE (14:04:04)'),
    msg(8, 'FIA STEWARDS: TURN 5 INCIDENT INVOLVING CAR 44 (HAM) NO FURTHER ACTION - LEAVING THE TRACK AND GAINING AN ADVANTAGE (14:04:04)'),
    msg(20, 'SAFETY CAR DEPLOYED'), msg(20, 'SAFETY CAR DEPLOYED'),
    msg(23, 'SAFETY CAR IN THIS LAP'),
    msg(42, 'FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 23 (ALB) - REJOINING UNSAFELY (14:50:05)'),
    msg(46, 'FIA STEWARDS: PENALTY SERVED - 5 SECOND TIME PENALTY FOR CAR 23 (ALB) (14:50:05)'),
    msg(50, 'FIA STEWARDS: DRIVE THROUGH PENALTY FOR CAR 31 (OCO) - SPEEDING IN THE PIT LANE'),
    msg(58, 'BLACK AND WHITE FLAG FOR CAR 51 (CAM) - TRACK LIMITS'),
    msg(70, 'VSC DEPLOYED'), msg(71, 'VSC ENDING'), msg(80, 'VSC ENDING'), msg(null, 'VSC DEPLOYED'),
  ], 71);

  it('keeps the messages that tell the story, typed, and drops the rest', () => {
    expect(events.map((e) => [e.lap, e.kind])).toEqual([
      [7, 'investigation'], [8, 'no-action'], [20, 'safety-car'], [23, 'neutral-ending'], [42, 'penalty'],
      [46, 'penalty-served'], [50, 'penalty'], [58, 'black-white'], [70, 'vsc'], [71, 'neutral-ending'], [71, 'neutral-ending'],
    ]);
  });
  it('collapses repeats on one lap, clamps laps to the race and keeps the upstream text', () => {
    expect(events.filter((e) => e.kind === 'safety-car')).toHaveLength(1);
    expect(events.at(-1)?.lap).toBe(71);
    expect(events[4]?.message).toBe('FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 23 (ALB) - REJOINING UNSAFELY (14:50:05)');
  });
  it('keeps aborted and delayed starts, standing restarts and reprimands', () => {
    const more = raceControlTimeline([
      msg(1, 'ABORTED START'), msg(1, 'STARTING PROCEDURE SUSPENDED'), msg(46, 'STANDING START'),
      msg(60, 'FIA STEWARDS: REPRIMAND (DRIVING) FOR CAR 44 (HAM) - DRIVING ERRATICALLY'),
    ], 71);
    expect(more.map((e) => e.kind)).toEqual(['start-aborted', 'start-aborted', 'standing-start', 'reprimand']);
    expect(more[3]?.drivers).toEqual(['HAM']);
  });
  it('names every driver in the message', () => {
    expect(driversIn('TURN 1 INCIDENT INVOLVING CARS 23 (ALB) AND 10 (GAS) NOTED (14:50:05)')).toEqual(['ALB', 'GAS']);
    expect(events[4]?.drivers).toEqual(['ALB']);
  });
});
