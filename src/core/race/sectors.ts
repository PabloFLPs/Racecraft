// Sectors (ROADMAP: new feature 4): where in the lap each driver was quickest, and each driver's
// theoretical best lap (best three sectors) against the real best lap. Pure.

import type { Lap } from './types.ts';

export type SectorTriple = readonly [number | null, number | null, number | null];

export interface SectorDriver {
  readonly driver: string;
  /** Best time in each sector over the race (s). */
  readonly bestSec: SectorTriple;
  /** Fastest complete lap (s). */
  readonly bestLapSec: number;
  /** Sum of the three best sectors; null when a sector has no time. */
  readonly theoreticalSec: number | null;
}

export interface SectorAnalysis {
  /** Fastest time in each sector and who set it (ties: every driver, sorted by code). */
  readonly fastest: readonly { readonly sec: number; readonly drivers: readonly string[] }[];
  /** Sorted by theoretical best (drivers without one last, by best lap). */
  readonly drivers: readonly SectorDriver[];
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/**
 * Every lap that is not deleted counts (a sector's best is a best whatever the lap: in/out laps and
 * lap 1 are slow and never win a sector). Times as the timing feed rounds them (ms).
 * null when the feed has no sector times at all.
 */
/** The lap fields sectors need: F1's `Lap` has them, and so does a timing sheet's lap (ADR 0016). */
export type SectorLap = Pick<Lap, 'driver' | 'timeSec' | 'deleted' | 'sectorsSec'>;

export function sectorAnalysis(session: { readonly laps: readonly SectorLap[] }): SectorAnalysis | null {
  const byDriver = new Map<string, { best: [number | null, number | null, number | null]; bestLap: number | null }>();
  for (const lap of session.laps) {
    if (lap.deleted) continue;
    const entry = byDriver.get(lap.driver) ?? { best: [null, null, null], bestLap: null };
    lap.sectorsSec.forEach((sec, index) => {
      if (sec === null || !(sec > 0)) return;
      const current = entry.best[index] ?? null;
      if (current === null || sec < current) entry.best[index] = sec;
    });
    if (lap.timeSec !== null && (entry.bestLap === null || lap.timeSec < entry.bestLap)) entry.bestLap = lap.timeSec;
    byDriver.set(lap.driver, entry);
  }
  const drivers: SectorDriver[] = [...byDriver]
    .filter(([, entry]) => entry.bestLap !== null)
    .map(([driver, entry]) => {
      const [a, b, c] = entry.best;
      return { driver, bestSec: [a, b, c] as const, bestLapSec: entry.bestLap as number, theoreticalSec: a === null || b === null || c === null ? null : round3(a + b + c) };
    });
  if (drivers.every((entry) => entry.bestSec.every((sec) => sec === null))) return null;
  drivers.sort((x, y) => (x.theoreticalSec ?? Infinity) - (y.theoreticalSec ?? Infinity) || x.bestLapSec - y.bestLapSec || x.driver.localeCompare(y.driver));
  const fastest = [0, 1, 2].map((index) => {
    const times = drivers.flatMap((entry) => { const sec = entry.bestSec[index]; return sec === null || sec === undefined ? [] : [sec]; });
    const sec = Math.min(...times);
    return { sec, drivers: drivers.filter((entry) => entry.bestSec[index] === sec).map((entry) => entry.driver).sort() };
  });
  return { fastest, drivers };
}
