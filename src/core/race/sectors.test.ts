import { describe, expect, it } from 'vitest';
import { sectorAnalysis } from './sectors.ts';
import { buildSession } from './test-fixtures.ts';

describe('sectorAnalysis', () => {
  const session = buildSession([
    // AAA: best lap 90.0 but its best sectors come from different laps → theoretical 89.6.
    { driver: 'AAA', lapTimes: [95, 90.2, 90.0], sectors: [[30, 40, 25], [29.6, 35.6, 25], [29.8, 35.2, 25]] },
    { driver: 'BBB', lapTimes: [95, 90.5, 90.4], sectors: [[30, 40, 25], [29.6, 35.9, 25], [30.0, 35.5, 24.9]] },
  ]);
  const result = sectorAnalysis(session);

  it('sums each driver\'s best sectors into a theoretical best and keeps the real best lap', () => {
    expect(result?.drivers.map((d) => [d.driver, d.theoreticalSec, d.bestLapSec])).toEqual([['AAA', 89.8, 90], ['BBB', 90, 90.4]]);
  });
  it('names the fastest in each sector, ties included', () => {
    expect(result?.fastest).toEqual([{ sec: 29.6, drivers: ['AAA', 'BBB'] }, { sec: 35.2, drivers: ['AAA'] }, { sec: 24.9, drivers: ['BBB'] }]);
  });
  it('ignores deleted laps and returns null without sector times', () => {
    const deleted = { ...session, laps: session.laps.map((lap) => (lap.driver === 'AAA' && lap.lap === 3 ? { ...lap, deleted: true } : lap)) };
    expect(sectorAnalysis(deleted)?.drivers.find((d) => d.driver === 'AAA')?.bestLapSec).toBe(90.2);
    const none = { ...session, laps: session.laps.map((lap) => ({ ...lap, sectorsSec: [null, null, null] as const })) };
    expect(sectorAnalysis(none)).toBeNull();
  });
});
