// Tyre wear per stint (ROADMAP 2.4): how much slower each lap got as the tyre aged, corrected for the
// fuel burned. Pure; the fuel correction is a parameter (application layer, docs/methods.md).

import { median } from './analysis.ts';
import type { Compound, Lap, Phase, RaceSession } from './types.ts';

export interface TyreWearStint {
  readonly driver: string;
  readonly stint: number;
  readonly compound: Compound;
  readonly fromLap: number;
  readonly toLap: number;
  /** Clean laps used in the fit. */
  readonly laps: number;
  /** Least-squares slope of lap time over tyre age, s/lap (raw: fuel burn makes it look smaller). */
  readonly rawSlopeSec: number;
  /**
   * rawSlope + the fuel correction, s/lap. Positive: slower as the tyre aged (wear). Negative: faster
   * anyway (track rubbering in or drying, fuel saving early in the stint, clearing traffic).
   */
  readonly wearSecPerLap: number;
  /** The stint starts within 10 laps of a wet-weather phase: a drying track dominates the trend. */
  readonly dryingTrack: boolean;
}

export interface TyreWear {
  readonly fuelCorrectionSecPerLap: number;
  readonly stints: readonly TyreWearStint[];
}

export const TYRE_WEAR_RULES = {
  /** A stint needs at least this many clean laps for a slope. */
  minLaps: 6,
  /** A lap slower than this share of the stint's median is traffic or an incident, not wear. */
  outlierRatio: 1.03,
  /** Laps after a wet-weather phase during which the track is still drying. */
  dryingLaps: 10,
} as const;

const SLICKS: ReadonlySet<Compound> = new Set(['SOFT', 'MEDIUM', 'HARD']);

/** Least-squares slope of y over x; null when x does not vary. */
export function slope(points: readonly { readonly x: number; readonly y: number }[]): number | null {
  if (points.length < 2) return null;
  const meanX = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const meanY = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  const sxx = points.reduce((sum, p) => sum + (p.x - meanX) ** 2, 0);
  if (sxx === 0) return null;
  return points.reduce((sum, p) => sum + (p.x - meanX) * (p.y - meanY), 0) / sxx;
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/**
 * Per stint on slicks: clean laps only (timed, not deleted, green flag, dry, not lap 1, not an in- or
 * out-lap, within 3% of the stint median), tyre age on x (laps on the set; the lap number when the feed
 * has no tyre age), lap time on y. Stints with fewer than 6 clean laps are left out. The fuel
 * correction is the same for every driver, so it shifts all slopes equally and never changes the order.
 */
export function tyreWear(session: RaceSession, phases: readonly Phase[], fuelCorrectionSecPerLap: number): TyreWear {
  const wetEnds = phases.filter((phase) => phase.family === 'inter' || phase.family === 'wet').map((phase) => phase.toLap);
  const byDriver = new Map<string, Lap[]>();
  for (const lap of session.laps) byDriver.set(lap.driver, [...(byDriver.get(lap.driver) ?? []), lap]);
  const stints: TyreWearStint[] = [];
  for (const [driver, unsorted] of byDriver) {
    const laps = [...unsorted].sort((a, b) => a.lap - b.lap);
    const stintNumbers = [...new Set(laps.map((lap) => lap.stint))];
    for (const stint of stintNumbers) {
      const inStint = laps.filter((lap) => lap.stint === stint);
      const first = inStint[0];
      const last = inStint[inStint.length - 1];
      if (first === undefined || last === undefined || !SLICKS.has(first.compound)) continue;
      const clean = inStint.filter((lap, index) =>
        lap.timeSec !== null && !lap.deleted && lap.trackStatus === '1' && lap.rainfall !== true && lap.lap > 1
        && lap.pitInSec === null && lap.pitOutSec === null && index > 0 && index < inStint.length - 1);
      const typical = median(clean.map((lap) => lap.timeSec as number));
      if (typical === null) continue;
      const kept = clean.filter((lap) => (lap.timeSec as number) <= typical * TYRE_WEAR_RULES.outlierRatio);
      if (kept.length < TYRE_WEAR_RULES.minLaps) continue;
      const raw = slope(kept.map((lap) => ({ x: lap.tyreLife ?? lap.lap, y: lap.timeSec as number })));
      if (raw === null) continue;
      stints.push({
        driver, stint, compound: first.compound, fromLap: first.lap, toLap: last.lap, laps: kept.length,
        rawSlopeSec: round3(raw), wearSecPerLap: round3(raw + fuelCorrectionSecPerLap),
        dryingTrack: wetEnds.some((end) => first.lap > end - 1 && first.lap <= end + TYRE_WEAR_RULES.dryingLaps),
      });
    }
  }
  stints.sort((a, b) => a.compound.localeCompare(b.compound) || a.wearSecPerLap - b.wearSecPerLap || a.driver.localeCompare(b.driver));
  return { fuelCorrectionSecPerLap: round3(fuelCorrectionSecPerLap), stints };
}

/**
 * Fuel correction in s/lap: the lap-time gain per kg times the race fuel allowance spread evenly over
 * the race distance. An approximation (cars rarely start with the full allowance), stated as such.
 */
export function fuelCorrectionPerLap(secondsPerKg: number, raceFuelKg: number, raceLaps: number): number {
  return raceLaps <= 0 ? 0 : (secondsPerKg * raceFuelKg) / raceLaps;
}
