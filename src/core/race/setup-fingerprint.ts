// Setup fingerprint (ROADMAP 2.11): what each car's best lap shows about its trim — top speed vs
// minimum speed in fast corners, and time gained or lost in slow / medium / fast corners against the
// field median. These are *effects* of setup, energy use and driving, read from speed and elapsed
// time; the public feed has no aerodynamic data (docs/data-sources.md, Reliability).
// Thresholds: docs/adr/0009-corner-classes.md (proposed).

import { median } from './analysis.ts';
import type { Corner, CornerClass, CornerReading, SetupFingerprint, SetupFingerprintEntry, TelemetrySet } from './types.ts';

export const CORNER_CLASS_THRESHOLDS = {
  /** Field-median minimum speed at or below this is a slow corner. */
  slowMaxKmh: 120,
  /** Above slowMaxKmh and up to this: medium. Above: fast. */
  mediumMaxKmh: 200,
  /** A "corner" where the field slows by less than this is taken flat out and left out. */
  minSpeedDropKmh: 15,
  /** Each corner's segment reaches at most this far either side of the corner marker... */
  maxReachM: 150,
  /** ...and the drop is measured from the highest speed this far before the marker. */
  approachM: 300,
  /** A class needs this many corners for its time to mean anything. */
  minCornersPerClass: 2,
  /** Below this many drivers, the field median is not a reference. */
  minDrivers: 6,
} as const;

/** Car data comes every ~0.24 s: sums of time are rounded to 0.05 s, speeds to whole km/h. */
export function roundToResolution(seconds: number): number {
  const rounded = Math.round(seconds * 20) / 20;
  return Object.is(rounded, -0) ? 0 : Math.round(rounded * 100) / 100;
}

export function classOf(minSpeedKmh: number): CornerClass {
  if (minSpeedKmh <= CORNER_CLASS_THRESHOLDS.slowMaxKmh) return 'slow';
  if (minSpeedKmh <= CORNER_CLASS_THRESHOLDS.mediumMaxKmh) return 'medium';
  return 'fast';
}

/**
 * One segment per corner marker on the telemetry grid: from halfway to the previous marker to
 * halfway to the next one, capped at maxReachM either side, so neighbouring corners never share a
 * metre and each is timed once.
 */
export function cornerSegments(corners: readonly Corner[], gridLength: number, stepM: number): { readonly corner: Corner; readonly from: number; readonly to: number }[] {
  const reach = Math.round(CORNER_CLASS_THRESHOLDS.maxReachM / stepM);
  const sorted = [...corners].sort((a, b) => a.distanceM - b.distanceM);
  const segments: { corner: Corner; from: number; to: number }[] = [];
  sorted.forEach((corner, i) => {
    const at = Math.round(corner.distanceM / stepM);
    if (at < 0 || at >= gridLength) return;
    const previous = sorted[i - 1];
    const next = sorted[i + 1];
    const fromLimit = previous === undefined ? 0 : Math.floor((Math.round(previous.distanceM / stepM) + at) / 2) + 1;
    const toLimit = next === undefined ? gridLength - 1 : Math.floor((at + Math.round(next.distanceM / stepM)) / 2);
    const from = Math.max(0, fromLimit, at - reach);
    const to = Math.min(gridLength - 1, toLimit, at + reach);
    if (to > from) segments.push({ corner, from, to });
  });
  return segments;
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
const mean = (values: readonly number[]): number | null => (values.length === 0 ? null : sum(values) / values.length);

/**
 * Builds the fingerprint from the race's best-lap telemetry. null when the data can't support it:
 * unreliable or missing telemetry, fewer than minDrivers comparable laps, or no corner markers.
 */
export function setupFingerprint(telemetry: TelemetrySet | null, corners: readonly Corner[]): SetupFingerprint | null {
  const limits = CORNER_CLASS_THRESHOLDS;
  if (telemetry === null || telemetry.unreliable) return null;
  const codes = Object.keys(telemetry.drivers);
  if (codes.length < limits.minDrivers || corners.length === 0) return null;
  const count = telemetry.distanceM.length;
  const stepM = telemetry.stepM;
  const traces = codes.map((code) => telemetry.drivers[code]!);
  const medianSpeed = telemetry.distanceM.map((_, i) => median(traces.map((trace) => trace.speedKmh[i] ?? 0)) ?? 0);
  const approach = Math.round(limits.approachM / stepM);

  const readings: CornerReading[] = [];
  const timed: { readonly reading: CornerReading; readonly from: number; readonly to: number }[] = [];
  for (const { corner, from, to } of cornerSegments(corners, count, stepM)) {
    const minSpeed = Math.min(...medianSpeed.slice(from, to + 1));
    const at = Math.round(corner.distanceM / stepM);
    const entrySpeed = Math.max(...medianSpeed.slice(Math.max(0, at - approach), at + 1));
    const flatOut = entrySpeed - minSpeed < limits.minSpeedDropKmh;
    const reading: CornerReading = { number: corner.number, distanceM: corner.distanceM, minSpeedKmh: Math.round(minSpeed), cornerClass: flatOut ? null : classOf(minSpeed) };
    readings.push(reading);
    if (!flatOut) timed.push({ reading, from, to });
  }

  const cornersIn = (cornerClass: CornerClass) => timed.filter((entry) => entry.reading.cornerClass === cornerClass);
  const enough = (cornerClass: CornerClass): boolean => cornersIn(cornerClass).length >= limits.minCornersPerClass;
  const segmentTime = (code: string, from: number, to: number): number => {
    const time = telemetry.drivers[code]!.timeSec;
    return (time[to] ?? 0) - (time[from] ?? 0);
  };
  const medianSegment = new Map(timed.map(({ reading, from, to }) => [reading.number, median(codes.map((code) => segmentTime(code, from, to))) ?? 0]));
  const medianTop = median(traces.map((trace) => Math.max(...trace.speedKmh))) ?? 0;
  const fastMins = (code: string): number[] => cornersIn('fast').map(({ from, to }) => Math.min(...telemetry.drivers[code]!.speedKmh.slice(from, to + 1)));
  const medianFastMin = enough('fast') ? median(codes.map((code) => mean(fastMins(code)) ?? 0)) : null;

  const entries: SetupFingerprintEntry[] = codes.map((code) => {
    const trace = telemetry.drivers[code]!;
    const topSpeedKmh = Math.max(...trace.speedKmh);
    const fastMin = enough('fast') ? mean(fastMins(code)) : null;
    const deltaFor = (cornerClass: CornerClass): number | null => (enough(cornerClass)
      ? roundToResolution(sum(cornersIn(cornerClass).map(({ reading, from, to }) => segmentTime(code, from, to) - (medianSegment.get(reading.number) ?? 0))))
      : null);
    return {
      driver: code,
      topSpeedKmh,
      topSpeedVsMedianKmh: Math.round(topSpeedKmh - medianTop),
      fastCornerMinKmh: fastMin === null ? null : Math.round(fastMin),
      fastCornerMinVsMedianKmh: fastMin === null || medianFastMin === null ? null : Math.round(fastMin - medianFastMin),
      deltaSec: { slow: deltaFor('slow'), medium: deltaFor('medium'), fast: deltaFor('fast') },
    };
  });

  return {
    reference: 'field-median',
    corners: readings,
    cornerCounts: { slow: cornersIn('slow').length, medium: cornersIn('medium').length, fast: cornersIn('fast').length },
    medianTopSpeedKmh: Math.round(medianTop),
    medianFastCornerMinKmh: medianFastMin === null ? null : Math.round(medianFastMin),
    entries,
  };
}
