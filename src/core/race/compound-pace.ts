// True pace by compound (ROADMAP: new feature 1). One fit per race over clean slick laps:
//   lapTime + fuel·(lap − 1) = driver_d + compound_c + wear_c · tyreAge
// The driver term absorbs who is faster; the compound term is the pace of a new tyre of that compound
// relative to the reference (the hardest compound raced); wear_c is that compound's loss per lap of age.
// Pure; the fuel correction is a parameter (application layer), as for tyre wear.

import { median } from './analysis.ts';
import type { Compound, Lap, RaceSession } from './types.ts';

export interface CompoundPaceRow {
  readonly compound: Compound;
  readonly laps: number;
  readonly drivers: number;
  /** New-tyre pace vs the reference compound, s/lap; negative = faster. 0 for the reference. */
  readonly offsetSec: number;
  /** Time lost per lap of tyre age, s/lap (net of the race-wide trend). */
  readonly wearSecPerLap: number;
  /** Standard error of offsetSec; rows above COMPOUND_PACE_RULES.maxOffsetError are not shown as numbers. */
  readonly offsetErrorSec: number;
}

export interface CompoundPace {
  readonly reference: Compound;
  readonly fuelCorrectionSecPerLap: number;
  readonly rows: readonly CompoundPaceRow[];
}

export const COMPOUND_PACE_RULES = {
  /** A compound needs this many clean laps and drivers to be fitted. */
  minLaps: 20,
  minDrivers: 3,
  /** Of those drivers, at least this many must also have clean laps on another compound (identifies the offset). */
  minBridgingDrivers: 2,
  outlierRatio: 1.03,
  /** An offset is only published when the data pins it to within this standard error (s). */
  maxOffsetError: 0.1,
} as const;

const SLICK_ORDER: readonly Compound[] = ['HARD', 'MEDIUM', 'SOFT'];
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/** Least squares by the normal equations (Gaussian elimination, partial pivoting). null when singular. */
export function leastSquares(rows: readonly (readonly number[])[], targets: readonly number[]): number[] | null {
  return fitWithErrors(rows, targets)?.coefficients ?? null;
}

/** Coefficients and their standard errors (σ² · diag((XᵀX)⁻¹), σ² = RSS / (n − p)). */
export function fitWithErrors(rows: readonly (readonly number[])[], targets: readonly number[]): { readonly coefficients: number[]; readonly standardErrors: number[] } | null {
  const size = rows[0]?.length ?? 0;
  if (rows.length <= size) return null;
  // Augmented [XᵀX | Xᵀy | I]: eliminating it gives the solution and the inverse together.
  const width = size + 1 + size;
  const a = Array.from({ length: size }, (_, i) => {
    const row = Array.from({ length: width }, () => 0);
    row[size + 1 + i] = 1;
    return row;
  });
  rows.forEach((row, r) => {
    for (let i = 0; i < size; i++) {
      const ri = row[i] ?? 0;
      if (ri === 0) continue;
      for (let j = 0; j < size; j++) a[i]![j]! += ri * (row[j] ?? 0);
      a[i]![size]! += ri * (targets[r] ?? 0);
    }
  });
  for (let col = 0; col < size; col++) {
    let pivot = col;
    for (let r = col + 1; r < size; r++) if (Math.abs(a[r]![col]!) > Math.abs(a[pivot]![col]!)) pivot = r;
    if (Math.abs(a[pivot]![col]!) < 1e-9) return null;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    for (let r = 0; r < size; r++) {
      if (r === col) continue;
      const factor = a[r]![col]! / a[col]![col]!;
      for (let c = col; c < width; c++) a[r]![c]! -= factor * a[col]![c]!;
    }
  }
  const coefficients = a.map((row, i) => row[size]! / row[i]!);
  const residual = rows.reduce((sum, row, r) => sum + ((targets[r] ?? 0) - row.reduce((acc, value, j) => acc + value * (coefficients[j] ?? 0), 0)) ** 2, 0);
  const variance = residual / (rows.length - size);
  const standardErrors = a.map((row, i) => Math.sqrt(Math.max(0, variance * (row[size + 1 + i]! / row[i]!))));
  return { coefficients, standardErrors };
}

/** Clean laps as for tyre wear (green, dry, not lap 1, not in/out, ≤ 3% over the stint median). */
function cleanSlickLaps(session: RaceSession): Lap[] {
  const out: Lap[] = [];
  const byStint = new Map<string, Lap[]>();
  for (const lap of session.laps) byStint.set(`${lap.driver}|${lap.stint}`, [...(byStint.get(`${lap.driver}|${lap.stint}`) ?? []), lap]);
  for (const laps of byStint.values()) {
    laps.sort((a, b) => a.lap - b.lap);
    const clean = laps.filter((lap, index) =>
      SLICK_ORDER.includes(lap.compound) && lap.timeSec !== null && !lap.deleted && lap.trackStatus === '1' && lap.rainfall !== true
      && lap.lap > 1 && lap.pitInSec === null && lap.pitOutSec === null && index > 0 && index < laps.length - 1);
    const typical = median(clean.map((lap) => lap.timeSec as number));
    if (typical === null) continue;
    out.push(...clean.filter((lap) => (lap.timeSec as number) <= typical * COMPOUND_PACE_RULES.outlierRatio));
  }
  return out;
}

export function compoundPace(session: RaceSession, fuelCorrectionSecPerLap: number): CompoundPace | null {
  let laps = cleanSlickLaps(session);
  // Keep compounds with enough laps, drivers and drivers who also ran another compound.
  for (let pass = 0; pass < 3; pass++) {
    const compounds = [...new Set(laps.map((lap) => lap.compound))];
    const usedBy = (compound: Compound): Set<string> => new Set(laps.filter((lap) => lap.compound === compound).map((lap) => lap.driver));
    const kept = compounds.filter((compound) => {
      const drivers = usedBy(compound);
      const bridging = [...drivers].filter((driver) => compounds.some((other) => other !== compound && usedBy(other).has(driver))).length;
      return laps.filter((lap) => lap.compound === compound).length >= COMPOUND_PACE_RULES.minLaps
        && drivers.size >= COMPOUND_PACE_RULES.minDrivers && bridging >= COMPOUND_PACE_RULES.minBridgingDrivers;
    });
    laps = laps.filter((lap) => kept.includes(lap.compound));
  }
  const compounds = SLICK_ORDER.filter((compound) => laps.some((lap) => lap.compound === compound));
  if (compounds.length < 2) return null;
  const reference = compounds[0] as Compound; // hardest raced
  const drivers = [...new Set(laps.map((lap) => lap.driver))].sort();
  const others = compounds.slice(1);
  // Columns: one per driver, one offset per non-reference compound, one wear slope per compound.
  const rows = laps.map((lap) => [
    ...drivers.map((driver) => (lap.driver === driver ? 1 : 0)),
    ...others.map((compound) => (lap.compound === compound ? 1 : 0)),
    ...compounds.map((compound) => (lap.compound === compound ? (lap.tyreLife ?? 0) : 0)),
    lap.lap, // one race-wide trend: fuel burn plus track evolution, fitted from the data
  ]);
  const targets = laps.map((lap) => lap.timeSec as number);
  const result = fitWithErrors(rows, targets);
  if (result === null) return null;
  const fit = result.coefficients;
  const offsetOf = (compound: Compound): number => (compound === reference ? 0 : fit[drivers.length + others.indexOf(compound)] ?? 0);
  const offsetErrorOf = (compound: Compound): number => (compound === reference ? 0 : result.standardErrors[drivers.length + others.indexOf(compound)] ?? Infinity);
  const wearOf = (compound: Compound): number => fit[drivers.length + others.length + compounds.indexOf(compound)] ?? 0;
  return {
    reference,
    fuelCorrectionSecPerLap: round3(fuelCorrectionSecPerLap),
    rows: compounds.map((compound) => {
      const own = laps.filter((lap) => lap.compound === compound);
      return { compound, laps: own.length, drivers: new Set(own.map((lap) => lap.driver)).size, offsetSec: round3(offsetOf(compound)), wearSecPerLap: round3(wearOf(compound)), offsetErrorSec: round3(offsetErrorOf(compound)) };
    }),
  };
}
