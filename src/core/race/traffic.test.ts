import { describe, expect, it } from 'vitest';
import { gapAhead, trafficCost } from './traffic.ts';
import type { Debrief } from './types.ts';

// Two cars, one 20-lap stint. AAA leads throughout. BBB ends laps 1–9 0.5 s behind and laps 10–20 4 s
// behind, so laps 2–10 start in traffic and laps 11–20 in clear air. BBB's pace: 90 s + 0.05 s/lap of wear, + 0.6 s in traffic.
const LAPS = 20;
const gapB = (lap: number): number => (lap < 10 ? 0.5 : 4);
const input: Pick<Debrief, 'positionsByLap' | 'gapsToLeader' | 'lapTimes' | 'stints' | 'neutralisedLaps' | 'pitStops' | 'rainByLap'> = {
  positionsByLap: { AAA: Array(LAPS).fill(1), BBB: Array(LAPS).fill(2) },
  gapsToLeader: { AAA: Array(LAPS).fill(0), BBB: Array.from({ length: LAPS }, (_, i) => gapB(i + 1)) },
  lapTimes: {
    AAA: Array.from({ length: LAPS }, (_, i) => ({ lap: i + 1, timeSec: 90, compound: 'MEDIUM' as const })),
    // Lap L starts with the gap at the end of lap L − 1.
    BBB: Array.from({ length: LAPS }, (_, i) => ({ lap: i + 1, timeSec: 90 + 0.05 * (i + 1) + (i >= 1 && gapB(i) < 1 ? 0.6 : 0), compound: 'MEDIUM' as const })),
  },
  stints: {
    AAA: [{ stint: 1, compound: 'MEDIUM', fromLap: 1, toLap: LAPS, startTyreLife: 0 }],
    BBB: [{ stint: 1, compound: 'MEDIUM', fromLap: 1, toLap: LAPS, startTyreLife: 0 }],
  },
  neutralisedLaps: [],
  pitStops: [],
  rainByLap: Array(LAPS).fill(false),
};

describe('trafficCost', () => {
  it('gap ahead: the car one place up; the leader has clear air', () => {
    expect(gapAhead(input, 'BBB', 3)).toBe(0.5);
    expect(gapAhead(input, 'AAA', 3)).toBe(Number.POSITIVE_INFINITY);
  });

  it('recovers the time lost in traffic with tyre wear taken out', () => {
    const rows = trafficCost(input);
    const bbb = rows.find((row) => row.driver === 'BBB');
    expect(bbb?.costSec).toBeCloseTo(0.6, 6);
    expect(bbb?.trafficLaps).toBe(9);
    expect(bbb?.clearLaps).toBe(10);
  });

  it('a driver never in traffic has no row (no comparison possible)', () => {
    expect(trafficCost(input).some((row) => row.driver === 'AAA')).toBe(false);
  });

  it('a lap far slower than the stint (an unflagged restart behind the safety car) is left out', () => {
    const times = input.lapTimes['BBB'] ?? [];
    const slow = { ...input, lapTimes: { ...input.lapTimes, BBB: times.map((lap) => (lap.lap === 15 ? { ...lap, timeSec: 158 } : lap)) } };
    const bbb = trafficCost(slow).find((row) => row.driver === 'BBB');
    expect(bbb?.costSec).toBeCloseTo(0.6, 6);
    expect(bbb?.clearLaps).toBe(9);
  });

  it('neutralised laps (and the one after) are left out', () => {
    const neutral = { ...input, neutralisedLaps: [3, 4, 5, 6, 7, 8].map((lap) => ({ lap, kind: 'SC' as const })) };
    const bbb = trafficCost(neutral).find((row) => row.driver === 'BBB');
    expect(bbb).toBeUndefined(); // laps 3–9 out: 2 traffic laps left (2 and 10), under the minimum of 3
  });
});
