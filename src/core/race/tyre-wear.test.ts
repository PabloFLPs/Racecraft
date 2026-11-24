import { describe, expect, it } from 'vitest';
import { buildSession } from './test-fixtures.ts';
import { fuelCorrectionPerLap, slope, tyreWear } from './tyre-wear.ts';

describe('slope', () => {
  it('is the least-squares slope, null when x never changes', () => {
    expect(slope([{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: 6 }])).toBeCloseTo(2);
    expect(slope([{ x: 1, y: 2 }, { x: 1, y: 3 }])).toBeNull();
  });
});

describe('tyreWear', () => {
  // AAA loses 0.1 s per lap on mediums, BBB 0.05 s; a traffic lap (+5 s) must not bend the line.
  const wearing = (start: number, perLap: number, laps: number, traffic: number | null = null) =>
    Array.from({ length: laps }, (_, i) => (i + 1 === traffic ? start + perLap * i + 5 : start + perLap * i));
  const session = buildSession([
    { driver: 'AAA', lapTimes: wearing(90, 0.1, 12), compounds: Array(12).fill('MEDIUM') },
    { driver: 'BBB', lapTimes: wearing(90.2, 0.05, 12, 6), compounds: Array(12).fill('MEDIUM') },
    { driver: 'CCC', lapTimes: wearing(91, 0.1, 5), compounds: Array(5).fill('MEDIUM') }, // too short
  ]);
  const result = tyreWear(session, [{ fromLap: 1, toLap: 12, family: 'slick' }], 0.03);

  it('fits clean laps only and adds the fuel correction', () => {
    const aaa = result.stints.find((s) => s.driver === 'AAA');
    const bbb = result.stints.find((s) => s.driver === 'BBB');
    expect(aaa?.rawSlopeSec).toBeCloseTo(0.1, 3);
    expect(aaa?.wearSecPerLap).toBeCloseTo(0.13, 3);
    expect(bbb?.rawSlopeSec).toBeCloseTo(0.05, 3);
  });
  it('leaves out stints with too few clean laps, and lists the best managed first', () => {
    expect(result.stints.map((s) => s.driver)).toEqual(['BBB', 'AAA']);
  });
  it('flags a stint that starts while the track is drying after a wet phase', () => {
    const drying = tyreWear(session, [{ fromLap: 1, toLap: 0, family: 'inter' }, { fromLap: 1, toLap: 12, family: 'slick' }], 0.03);
    expect(drying.stints.every((s) => s.dryingTrack)).toBe(true);
    expect(result.stints.some((s) => s.dryingTrack)).toBe(false);
  });
  it('spreads the race fuel allowance over the race distance', () => {
    expect(fuelCorrectionPerLap(0.03, 70, 70)).toBeCloseTo(0.03);
    expect(fuelCorrectionPerLap(0.03, 110, 0)).toBe(0);
  });
});
