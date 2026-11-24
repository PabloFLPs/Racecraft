import { describe, expect, it } from 'vitest';
import { buildSession } from './test-fixtures.ts';
import {
  cleanStintLaps,
  estimateSlowLaps,
  lapChartFromCrossings,
  slowLapSet,
  stintBestLapTimes,
  stintPaceDrop,
  timingSessionFromRace,
  timingStints,
  type TimingLap,
  type TimingSession,
} from './timing.ts';

/** A timing sheet: per car, lap times and the laps the source marks with `p`. Crossings are cumulative. */
function sheet(cars: readonly { driver: string; times: readonly number[]; pits?: readonly number[]; startSec?: number }[]): TimingSession {
  const laps: TimingLap[] = [];
  for (const car of cars) {
    let clock = car.startSec ?? 0;
    car.times.forEach((time, index) => {
      clock += time;
      laps.push({ driver: car.driver, lap: index + 1, timeSec: time, pit: car.pits?.includes(index + 1) ?? false, crossingSec: clock });
    });
  }
  return { series: 'stock-car', laps };
}

const green = (count: number, base: number, step = 0): number[] => Array.from({ length: count }, (_, i) => base + i * step);

describe('timingStints', () => {
  it('ends a stint with its pit lap and starts the next one on the following lap', () => {
    const session = sheet([{ driver: '73', times: green(10, 82), pits: [4] }]);
    expect(timingStints(session)['73']).toEqual([
      { stint: 1, fromLap: 1, toLap: 4 },
      { stint: 2, fromLap: 5, toLap: 10 },
    ]);
  });
});

describe('lapChartFromCrossings', () => {
  it('orders each lap by who crossed the line first and measures gaps from the first car', () => {
    const session = sheet([
      { driver: 'A', times: [80, 80, 80] },
      { driver: 'B', times: [79, 80, 82], startSec: 0.5 },
    ]);
    const chart = lapChartFromCrossings(session, 3);
    expect(chart?.positions['B']).toEqual([1, 1, 2]);
    expect(chart?.positions['A']).toEqual([2, 2, 1]);
    expect(chart?.gapsToLeader['A']).toEqual([0.5, 0.5, 0]);
    expect(chart?.gapsToLeader['B']).toEqual([0, 0, 1.5]);
  });

  it('ranks a lapped car behind on the laps it completes, and leaves laps it never ran empty', () => {
    const session = sheet([
      { driver: 'A', times: [80, 80, 80] },
      { driver: 'L', times: [130, 130] },
    ]);
    const chart = lapChartFromCrossings(session, 3);
    expect(chart?.positions['L']).toEqual([2, 2, null]);
  });

  it('is null without crossing times', () => {
    expect(lapChartFromCrossings({ series: 'stock-car', laps: [{ driver: 'A', lap: 1, timeSec: 80, pit: false }] }, 1)).toBeNull();
  });
});

/** Eight cars, 20 laps; the listed laps are 45% slower for everyone (a safety car). */
const field = (slow: readonly number[]): TimingSession =>
  sheet(Array.from({ length: 8 }, (_, car) => ({
    driver: `C${car}`,
    times: green(20, 82 + car * 0.1).map((time, index) => (slow.includes(index + 1) ? time * 1.45 : time)),
  })));

describe('estimateSlowLaps (probable safety car)', () => {

  it('flags a run of laps where the whole field is ≥ 20% slower, as one period', () => {
    const estimate = estimateSlowLaps(field([6, 7, 8]));
    expect(estimate?.periods).toEqual([{ fromLap: 6, toLap: 8, maxSlowdownPct: 45 }]);
    expect(estimate?.thresholdPct).toBe(20);
    expect(estimate?.referenceSec).toBeCloseTo(82.35, 2);
  });

  it('ignores lap 1 (standing start) and laps where a few cars pit', () => {
    const session = field([]);
    const slowStart = session.laps.map((lap) => (lap.lap === 1 ? { ...lap, timeSec: (lap.timeSec as number) * 1.3 } : lap));
    const someStops = slowStart.map((lap) => (lap.lap === 10 && ['C0', 'C1', 'C2'].includes(lap.driver) ? { ...lap, pit: true, timeSec: 110 } : lap));
    expect(estimateSlowLaps({ series: 'stock-car', laps: someStops })?.periods).toEqual([]);
  });

  it('does not judge a lap with too few timed cars', () => {
    const session = sheet([{ driver: 'A', times: [80, 120, 80] }, { driver: 'B', times: [80, 120, 80] }]);
    expect(estimateSlowLaps(session)).toBeNull();
  });

  it('keeps the reference on green laps when a slow period is long', () => {
    const estimate = estimateSlowLaps(field([4, 5, 6, 7, 8, 9, 10, 11]));
    expect(estimate?.referenceSec).toBeLessThan(83);
    expect(slowLapSet(estimate)).toEqual(new Set([4, 5, 6, 7, 8, 9, 10, 11]));
  });
});

describe('clean laps and best lap per stint', () => {
  it('drops lap 1, pit laps, out-laps, slow laps and the lap after them, and laps 3% over the median', () => {
    const times = [90, 82, 82, 95, 82, 82, 110, 82, 82, 82];
    const session = sheet([{ driver: 'A', times, pits: [4] }]);
    const clean = cleanStintLaps(session.laps, new Set([8])).map((lap) => lap.lap);
    // 1 start · 4 pit · 5 out-lap · 7 traffic (>3%) · 8 slow · 9 restart
    expect(clean).toEqual([2, 3, 6, 10]);
  });

  it('gives the fastest usable lap of each stint (never lap 1, a pit lap or an out-lap)', () => {
    const session = sheet([{ driver: 'A', times: [70, 82.5, 82.1, 90, 79, 81.9, 82.4], pits: [4] }]);
    expect(stintBestLapTimes(session)['A']).toEqual([
      { stint: 1, lap: 3, timeSec: 82.1 },
      { stint: 2, lap: 6, timeSec: 81.9 },
    ]);
  });
});

describe('stintPaceDrop (tyre + fuel together)', () => {
  it('measures the slope per lap of stint and publishes it when the error is small', () => {
    const session = sheet([{ driver: 'A', times: [90, ...green(12, 82, 0.05)] }]);
    const result = stintPaceDrop(session, new Set());
    expect(result.stints).toHaveLength(1);
    expect(result.stints[0]?.slopeSecPerLap).toBeCloseTo(0.05, 3);
    expect(result.stints[0]?.laps).toBe(12);
    expect(result.fieldMedianSecPerLap).toBeCloseTo(0.05, 3);
  });

  it('says "too uncertain" (null slope) when the standard error is above 0.1 s/lap', () => {
    const noisy = [90, 82, 84.4, 82.1, 84.3, 82, 84.4, 82.2];
    const result = stintPaceDrop(sheet([{ driver: 'A', times: noisy }]), new Set());
    expect(result.stints[0]?.slopeErrorSec).toBeGreaterThan(0.1);
    expect(result.stints[0]?.slopeSecPerLap).toBeNull();
    expect(result.fieldMedianSecPerLap).toBeNull();
  });

  it('skips stints with fewer than 6 clean laps', () => {
    expect(stintPaceDrop(sheet([{ driver: 'A', times: green(6, 82) }]), new Set()).stints).toEqual([]);
  });
});

describe('timingSessionFromRace', () => {
  it('maps an F1 race onto the timing port: in-laps as pit laps, deleted laps untimed', () => {
    const race = buildSession([{ driver: 'AAA', lapTimes: [90, 91, 92, 93], pits: [{ inLap: 2, pitLaneSec: 22 }] }]);
    const timing = timingSessionFromRace(race);
    expect(timing.series).toBe('f1');
    expect(timing.laps.filter((lap) => lap.pit).map((lap) => lap.lap)).toEqual([2]);
    expect(timingStints(timing)['AAA']?.map((stint) => [stint.fromLap, stint.toLap])).toEqual([[1, 2], [3, 4]]);
  });
});
