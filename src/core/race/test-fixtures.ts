// Small synthetic races for unit tests. Each car's lap times are explicit so expected values are easy to derive.

import type { Compound, Lap, RaceSession } from './types.ts';

export interface CarScript {
  readonly driver: string;
  readonly lapTimes: readonly number[]; // seconds, lap 1..n
  readonly compounds?: readonly Compound[]; // per lap; default SOFT
  readonly stints?: readonly number[]; // per lap; default derived from compound changes
  readonly pits?: readonly { readonly inLap: number; readonly pitLaneSec: number }[];
  readonly trackStatus?: readonly string[]; // per lap; default "1"
  readonly startOffsetSec?: number; // grid offset at the start
  readonly sectors?: readonly (readonly [number, number, number])[]; // per lap; default 30/40/30% of the lap
}

/** Builds laps with cumulative session times and positions computed from them (lower time = ahead). */
export function buildSession(cars: readonly CarScript[], totalLaps?: number): RaceSession {
  const laps: Lap[] = [];
  const crossings = new Map<string, number[]>();
  for (const car of cars) {
    let clock = 1000 + (car.startOffsetSec ?? 0);
    const times: number[] = [];
    let stint = 1;
    car.lapTimes.forEach((time, index) => {
      clock += time;
      times.push(clock);
      const compound = car.compounds?.[index] ?? 'SOFT';
      const previousCompound = index > 0 ? car.compounds?.[index - 1] ?? 'SOFT' : compound;
      const pittedBefore = car.pits?.some((pit) => pit.inLap === index) ?? false;
      if (car.stints === undefined && index > 0 && (compound !== previousCompound || pittedBefore)) stint += 1;
      crossings.set(car.driver, times);
      const pitIn = car.pits?.find((pit) => pit.inLap === index + 1);
      const pitOut = car.pits?.find((pit) => pit.inLap === index);
      laps.push({
        driver: car.driver,
        lap: index + 1,
        timeSec: time,
        compound,
        stint: car.stints?.[index] ?? stint,
        tyreLife: null,
        position: null,
        trackStatus: car.trackStatus?.[index] ?? '1',
        sessionTimeEndSec: clock,
        pitInSec: pitIn ? clock - 5 : null,
        pitOutSec: pitOut ? clock - time + pitOut.pitLaneSec - 5 : null,
        topSpeedKmh: 300,
        rainfall: false,
        deleted: false,
        sectorsSec: car.sectors?.[index] ?? [time * 0.3, time * 0.4, time * 0.3],
      });
    });
  }
  // Positions: order by session time at the end of each lap (laps completed first).
  const withPositions = laps.map((lap) => {
    const sameLap = laps.filter((other) => other.lap === lap.lap).sort((a, b) => (a.sessionTimeEndSec ?? 0) - (b.sessionTimeEndSec ?? 0));
    return { ...lap, position: sameLap.findIndex((other) => other.driver === lap.driver) + 1 };
  });
  return {
    year: 2026,
    eventName: 'Test Grand Prix',
    circuitName: 'Test',
    dateIso: '2026-01-01T14:00:00',
    totalLaps: totalLaps ?? Math.max(...cars.map((car) => car.lapTimes.length)),
    pitLossSec: 20,
    pitLossUnderScSec: 12,
    pitLossUnderVscSec: 14,
    drivers: cars.map((car) => ({ code: car.driver, number: '0', firstName: car.driver, lastName: car.driver, team: car.driver, teamColor: '888888' })),
    laps: withPositions,
    corners: [],
    raceControl: [],
    qualifying: null,
    weather: null,
  };
}

export const repeat = (value: number, count: number): number[] => Array.from({ length: count }, () => value);
