// Timing-only analyses (ADR 0016): what any series' official timing sheets support — lap times, pit
// laps, line-crossing times and sectors when present. No tyre compounds, no telemetry, no race-control
// feed. F1 keeps its own analyses; `timingSessionFromRace` maps an F1 race onto this port so the
// estimates here can be checked against F1's real track status (docs/methods.md). Pure.

import { median } from './analysis.ts';
import { fitWithErrors } from './compound-pace.ts';
import type { SectorTriple } from './sectors.ts';
import { TYRE_WEAR_RULES } from './tyre-wear.ts';
import type { RaceSession } from './types.ts';

export type Series = 'f1' | 'stock-car' | 'gtwc';

export interface TimingLap {
  readonly driver: string;
  readonly lap: number;
  readonly timeSec: number | null;
  /**
   * The source marks this lap as a pit lap (Chronon: a `p` before the lap number; F1: the in-lap).
   * A stint ends with its pit lap; the next lap starts the next stint.
   */
  readonly pit: boolean;
  /** S1–S3 (s) when the source has sectors. */
  readonly sectorsSec?: SectorTriple;
  /** Running position after this lap, when the source states it. */
  readonly positionAfterLap?: number | null;
  /** Clock time at which the car crossed the line at the end of this lap (s; one origin for all cars). */
  readonly crossingSec?: number | null;
}

/** The minimal port the timing-only analyses read. */
export interface TimingSession {
  readonly series: Series;
  readonly laps: readonly TimingLap[];
}

export function timingSessionFromRace(session: RaceSession): TimingSession {
  return {
    series: 'f1',
    laps: session.laps.map((lap) => ({
      driver: lap.driver,
      lap: lap.lap,
      timeSec: lap.deleted ? null : lap.timeSec,
      pit: lap.pitInSec !== null,
      sectorsSec: lap.sectorsSec,
      positionAfterLap: lap.position,
      crossingSec: lap.sessionTimeEndSec,
    })),
  };
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

function lapsByDriver(laps: readonly TimingLap[]): Map<string, TimingLap[]> {
  const grouped = new Map<string, TimingLap[]>();
  for (const lap of laps) grouped.set(lap.driver, [...(grouped.get(lap.driver) ?? []), lap]);
  for (const list of grouped.values()) list.sort((a, b) => a.lap - b.lap);
  return grouped;
}

// ---------- stints from pit laps ----------

export interface TimingStint {
  readonly stint: number;
  readonly fromLap: number;
  readonly toLap: number;
}

export function timingStints(session: TimingSession): Record<string, TimingStint[]> {
  const out: Record<string, TimingStint[]> = {};
  for (const [driver, laps] of lapsByDriver(session.laps)) {
    const stints: TimingStint[] = [];
    let previousWasPit = false;
    for (const lap of laps) {
      const current = stints[stints.length - 1];
      if (current === undefined || previousWasPit) stints.push({ stint: stints.length + 1, fromLap: lap.lap, toLap: lap.lap });
      else stints[stints.length - 1] = { ...current, toLap: lap.lap };
      previousWasPit = lap.pit;
    }
    out[driver] = stints;
  }
  return out;
}

// ---------- lap chart from line crossings ----------

export interface TimingLapChart {
  /** Running position after each lap (index 0 = lap 1); null when the car had stopped. */
  readonly positions: Readonly<Record<string, readonly (number | null)[]>>;
  /** Seconds behind whoever crossed the line first on that lap (≥ 0). */
  readonly gapsToLeader: Readonly<Record<string, readonly (number | null)[]>>;
}

/**
 * Lap n's order is the order in which the cars completed lap n (a lapped car completes it later, so it
 * ranks behind). The source's own position is used when it gives one. Gap = crossing − first crossing.
 * null when the source has no crossing times.
 */
export function lapChartFromCrossings(session: TimingSession, totalLaps: number): TimingLapChart | null {
  if (!session.laps.some((lap) => lap.crossingSec !== undefined && lap.crossingSec !== null)) return null;
  const drivers = [...new Set(session.laps.map((lap) => lap.driver))].sort();
  const positions: Record<string, (number | null)[]> = Object.fromEntries(drivers.map((driver) => [driver, Array.from({ length: totalLaps }, () => null)]));
  const gaps: Record<string, (number | null)[]> = Object.fromEntries(drivers.map((driver) => [driver, Array.from({ length: totalLaps }, () => null)]));
  for (let lapNumber = 1; lapNumber <= totalLaps; lapNumber++) {
    const crossed = session.laps
      .filter((lap) => lap.lap === lapNumber && lap.crossingSec !== undefined && lap.crossingSec !== null)
      .sort((a, b) => (a.crossingSec as number) - (b.crossingSec as number) || a.driver.localeCompare(b.driver));
    const first = crossed[0]?.crossingSec ?? null;
    crossed.forEach((lap, index) => {
      positions[lap.driver]![lapNumber - 1] = lap.positionAfterLap ?? index + 1;
      gaps[lap.driver]![lapNumber - 1] = first === null ? null : round3((lap.crossingSec as number) - first);
    });
  }
  return { positions, gapsToLeader: gaps };
}

// ---------- slow laps: probable safety car, estimated from lap times ----------

export const SLOW_LAP_RULES = {
  /** A lap is slow when the field's median lap time is at least this share over the reference. */
  minSlowdown: 0.2,
  /** Laps with fewer timed cars than this are not judged. */
  minCars: 5,
} as const;

export interface SlowPeriod {
  readonly fromLap: number;
  readonly toLap: number;
  /** Highest field-median slowdown in the period, % over the reference (1 decimal). */
  readonly maxSlowdownPct: number;
}

/** Labelled on the page as "provável safety car (estimado pelos tempos)": there is no race-control feed. */
export interface SlowLapEstimate {
  /** Typical green-flag lap: the median of the faster half of the per-lap field medians (s). */
  readonly referenceSec: number;
  readonly thresholdPct: number;
  readonly periods: readonly SlowPeriod[];
}

/**
 * Per lap from lap 2 (a standing start is slow for everyone): the median time of the cars that did not
 * pit on that lap. The reference is the median of the faster half of those medians, so long slow
 * periods don't drag it up. Rain also slows the field: the label says "probable", not "safety car".
 */
export function estimateSlowLaps(session: TimingSession, rules: typeof SLOW_LAP_RULES = SLOW_LAP_RULES): SlowLapEstimate | null {
  const lapNumbers = [...new Set(session.laps.map((lap) => lap.lap))].filter((lap) => lap >= 2).sort((a, b) => a - b);
  const fieldMedian = new Map<number, number>();
  for (const lapNumber of lapNumbers) {
    const times = session.laps.filter((lap) => lap.lap === lapNumber && !lap.pit && lap.timeSec !== null && lap.timeSec > 0).map((lap) => lap.timeSec as number);
    if (times.length < rules.minCars) continue;
    fieldMedian.set(lapNumber, median(times) as number);
  }
  const sorted = [...fieldMedian.values()].sort((a, b) => a - b);
  const reference = median(sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2))));
  if (reference === null) return null;
  const periods: SlowPeriod[] = [];
  for (const lapNumber of lapNumbers) {
    const value = fieldMedian.get(lapNumber);
    if (value === undefined) continue;
    const slowdown = value / reference - 1;
    if (slowdown < rules.minSlowdown) continue;
    const pct = Math.round(slowdown * 1000) / 10;
    const last = periods[periods.length - 1];
    if (last !== undefined && last.toLap === lapNumber - 1) periods[periods.length - 1] = { ...last, toLap: lapNumber, maxSlowdownPct: Math.max(last.maxSlowdownPct, pct) };
    else periods.push({ fromLap: lapNumber, toLap: lapNumber, maxSlowdownPct: pct });
  }
  return { referenceSec: round3(reference), thresholdPct: Math.round(rules.minSlowdown * 100), periods };
}

export function slowLapSet(estimate: SlowLapEstimate | null): Set<number> {
  const laps = new Set<number>();
  for (const period of estimate?.periods ?? []) for (let lap = period.fromLap; lap <= period.toLap; lap++) laps.add(lap);
  return laps;
}

// ---------- clean laps, best lap per stint ----------

/**
 * Laps that show a car's pace: timed, not lap 1, not a pit lap or the lap after one (out-lap), not in a
 * slow period or the lap after it (restart), within 3% of the stint's median (traffic, incidents).
 */
export function cleanStintLaps(laps: readonly TimingLap[], slowLaps: ReadonlySet<number>): TimingLap[] {
  const ordered = [...laps].sort((a, b) => a.lap - b.lap);
  const candidates = ordered.filter((lap, index) => {
    const previous = index > 0 ? ordered[index - 1] : undefined;
    return lap.timeSec !== null && lap.timeSec > 0 && lap.lap > 1 && !lap.pit && previous?.pit !== true
      && !slowLaps.has(lap.lap) && !slowLaps.has(lap.lap - 1);
  });
  const typical = median(candidates.map((lap) => lap.timeSec as number));
  if (typical === null) return [];
  return candidates.filter((lap) => (lap.timeSec as number) <= typical * TYRE_WEAR_RULES.outlierRatio);
}

function stintLaps(session: TimingSession): { driver: string; stint: TimingStint; laps: TimingLap[] }[] {
  const byDriver = lapsByDriver(session.laps);
  return Object.entries(timingStints(session)).flatMap(([driver, stints]) =>
    stints.map((stint) => ({ driver, stint, laps: (byDriver.get(driver) ?? []).filter((lap) => lap.lap >= stint.fromLap && lap.lap <= stint.toLap) })));
}

export interface StintBestLap {
  readonly stint: number;
  readonly lap: number;
  readonly timeSec: number;
}

/** Fastest timed lap of each stint that is not lap 1, a pit lap or an out-lap. */
export function stintBestLapTimes(session: TimingSession): Record<string, StintBestLap[]> {
  const out: Record<string, StintBestLap[]> = {};
  for (const { driver, stint, laps } of stintLaps(session)) {
    const usable = laps.filter((lap, index) => lap.timeSec !== null && lap.timeSec > 0 && lap.lap > 1 && !lap.pit && !(index === 0 && stint.stint > 1));
    usable.sort((a, b) => (a.timeSec as number) - (b.timeSec as number) || a.lap - b.lap);
    const best = usable[0];
    if (best === undefined) continue;
    (out[driver] ??= []).push({ stint: stint.stint, lap: best.lap, timeSec: best.timeSec as number });
  }
  return out;
}

// ---------- pace drop per lap of stint (tyre + fuel, not separable) ----------

export const STINT_PACE_RULES = {
  minLaps: TYRE_WEAR_RULES.minLaps,
  /** A slope is published only when its standard error is at most this (s/lap); else "too uncertain". */
  maxSlopeError: 0.1,
} as const;

export interface StintPace {
  readonly driver: string;
  readonly stint: number;
  readonly fromLap: number;
  readonly toLap: number;
  readonly laps: number;
  /**
   * Least-squares change in lap time per lap of the stint, s/lap; null when its standard error is above
   * STINT_PACE_RULES.maxSlopeError. Without a fuel model it mixes tyre wear (slower) and fuel burn (faster).
   */
  readonly slopeSecPerLap: number | null;
  readonly slopeErrorSec: number;
}

export interface StintPaceDrop {
  readonly stints: readonly StintPace[];
  /** Median of the published slopes; null when none passed the gate. */
  readonly fieldMedianSecPerLap: number | null;
}

export function stintPaceDrop(session: TimingSession, slowLaps: ReadonlySet<number>): StintPaceDrop {
  const stints: StintPace[] = [];
  for (const { driver, stint, laps } of stintLaps(session)) {
    const clean = cleanStintLaps(laps, slowLaps);
    if (clean.length < STINT_PACE_RULES.minLaps) continue;
    const fit = fitWithErrors(clean.map((lap) => [1, lap.lap - stint.fromLap]), clean.map((lap) => lap.timeSec as number));
    if (fit === null) continue;
    const slope = fit.coefficients[1] ?? 0;
    const error = fit.standardErrors[1] ?? Infinity;
    stints.push({
      driver, stint: stint.stint, fromLap: stint.fromLap, toLap: stint.toLap, laps: clean.length,
      slopeSecPerLap: error <= STINT_PACE_RULES.maxSlopeError ? round3(slope) : null,
      slopeErrorSec: round3(error),
    });
  }
  stints.sort((a, b) => a.driver.localeCompare(b.driver) || a.stint - b.stint);
  const published = stints.flatMap((entry) => (entry.slopeSecPerLap === null ? [] : [entry.slopeSecPerLap]));
  const middle = median(published);
  return { stints, fieldMedianSecPerLap: middle === null ? null : round3(middle) };
}
