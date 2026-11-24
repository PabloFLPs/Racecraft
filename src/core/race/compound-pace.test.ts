import { describe, expect, it } from 'vitest';
import { compoundPace, leastSquares } from './compound-pace.ts';
import { buildSession } from './test-fixtures.ts';
import type { Compound } from './types.ts';

describe('leastSquares', () => {
  it('solves an exact system and reports a singular one', () => {
    expect(leastSquares([[1, 0], [0, 1], [1, 1]], [2, 3, 5])?.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([2, 3]);
    expect(leastSquares([[1, 1], [2, 2]], [1, 2])).toBeNull();
  });
});

describe('compoundPace', () => {
  // Six drivers, two stints each: 15 laps on mediums then 15 on hards (two drivers the other way).
  // Truth: mediums 0.6 s faster new, wear 0.08 s/lap; hards wear 0.03 s/lap; driver skill 0.1 s apart;
  // fuel makes each lap 0.05 s faster.
  const fuel = 0.05;
  const car = (driver: string, skill: number, mediumFirst: boolean) => {
    const lapTimes: number[] = [];
    const compounds: Compound[] = [];
    const tyreLife: number[] = [];
    for (let lap = 1; lap <= 32; lap++) {
      const firstStint = lap <= 16;
      const compound: Compound = firstStint === mediumFirst ? 'MEDIUM' : 'HARD';
      const age = firstStint ? lap : lap - 16;
      const base = 90 + skill + (compound === 'MEDIUM' ? -0.6 + 0.08 * age : 0.03 * age) - fuel * (lap - 1);
      lapTimes.push(base);
      compounds.push(compound);
      tyreLife.push(age);
    }
    return { driver, lapTimes, compounds, stints: lapTimes.map((_, i) => (i < 16 ? 1 : 2)), tyreLife };
  };
  const cars = [car('AAA', 0, true), car('BBB', 0.1, true), car('CCC', 0.2, false), car('DDD', 0.3, true), car('EEE', 0.4, false), car('FFF', 0.5, true)];
  const session = buildSession(cars);
  const withLife = { ...session, laps: session.laps.map((lap) => ({ ...lap, tyreLife: cars.find((c) => c.driver === lap.driver)?.tyreLife[lap.lap - 1] ?? null })) };

  it('recovers the new-tyre offset and each compound\'s wear, net of drivers and fuel', () => {
    const result = compoundPace(withLife, fuel);
    expect(result?.reference).toBe('HARD');
    const medium = result?.rows.find((row) => row.compound === 'MEDIUM');
    const hard = result?.rows.find((row) => row.compound === 'HARD');
    expect(medium?.offsetSec).toBeCloseTo(-0.6, 2);
    expect(medium?.wearSecPerLap).toBeCloseTo(0.08, 2);
    expect(hard?.wearSecPerLap).toBeCloseTo(0.03, 2);
  });
  it('needs two compounds that enough drivers ran', () => {
    const oneCompound = { ...withLife, laps: withLife.laps.filter((lap) => lap.compound === 'HARD') };
    expect(compoundPace(oneCompound, fuel)).toBeNull();
  });
});
