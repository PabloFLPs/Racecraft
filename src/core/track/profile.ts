// Pure track-profile math: resample several laps onto one distance grid, smooth the height,
// derive gradient and vertical curvature, and summarise the braking zones of a reference lap.

export interface LapTrace {
  readonly label: string; // e.g. "ANT L55"
  readonly relativeDistance: readonly number[]; // 0..1
  readonly distanceM: readonly number[];
  readonly xM: readonly number[];
  readonly yM: readonly number[];
  readonly zM: readonly number[];
  readonly speedKmh: readonly number[];
  readonly brake: readonly boolean[];
}

export interface CornerMarker {
  readonly number: number;
  readonly distanceM: number;
}

export interface BrakingZone {
  readonly startM: number;
  readonly endM: number;
  readonly entryKmh: number;
  readonly exitKmh: number;
  readonly meanGradientPct: number; // negative = downhill
  readonly meanVerticalLoadFactor: number; // 1 = flat; <1 = crest (lighter); >1 = compression (heavier)
  readonly cornerNumber: number | null;
}

export interface TrackSummary {
  readonly elevationRangeM: number;
  readonly steepestDownhillPct: number;
  readonly steepestUphillPct: number;
  readonly maxVerticalLoad: number; // strongest compression at reference speed
  readonly minVerticalLoad: number; // strongest crest at reference speed
}

export interface TrackProfile {
  readonly lengthM: number;
  readonly stepM: number;
  readonly baseAltitudeM: number; // lowest point; elevation series is relative to this
  readonly distanceM: number[];
  readonly elevationM: number[];
  readonly gradientPct: number[];
  readonly verticalCurvature: number[]; // 1/m; + = compression (sag), - = crest
  readonly referenceSpeedKmh: number[];
  readonly referenceBrake: boolean[];
  readonly mapX: number[];
  readonly mapY: number[];
  readonly lapToLapElevationStdM: number; // data-quality indicator
  readonly brakingZones: BrakingZone[];
  readonly referenceLap: string;
  readonly lapsUsed: string[];
  readonly lapsRejected: string[];
  readonly summary: TrackSummary;
}

const GRAVITY = 9.81;

/** The data cannot produce a trustworthy profile (too few laps, glitchy GPS, inconsistent heights). */
export class TrackDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TrackDataError';
  }
}

/** A brake application that sheds less than this is a dab or a stability touch, not a braking zone. */
const MIN_SPEED_DROP_KMH = 10;

export function interpolate(xs: readonly number[], ys: readonly number[], at: number): number {
  if (at <= xs[0]!) return ys[0]!;
  if (at >= xs[xs.length - 1]!) return ys[ys.length - 1]!;
  let low = 0;
  let high = xs.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (xs[middle]! <= at) low = middle;
    else high = middle;
  }
  const span = xs[high]! - xs[low]!;
  const ratio = span === 0 ? 0 : (at - xs[low]!) / span;
  return ys[low]! + (ys[high]! - ys[low]!) * ratio;
}

/** Gaussian smoothing on a closed loop (a lap wraps around), sigma in metres. */
export function smoothCircular(values: readonly number[], sigmaM: number, stepM: number): number[] {
  const sigma = sigmaM / stepM;
  const radius = Math.ceil(sigma * 3);
  const kernel: number[] = [];
  for (let offset = -radius; offset <= radius; offset++) kernel.push(Math.exp(-0.5 * (offset / sigma) ** 2));
  const kernelSum = kernel.reduce((sum, weight) => sum + weight, 0);
  const count = values.length;
  return values.map((_, index) => {
    let total = 0;
    for (let offset = -radius; offset <= radius; offset++) {
      total += values[(index + offset + count) % count]! * kernel[offset + radius]!;
    }
    return total / kernelSum;
  });
}

export function derivativeCircular(values: readonly number[], stepM: number): number[] {
  const count = values.length;
  return values.map((_, index) => (values[(index + 1) % count]! - values[(index - 1 + count) % count]!) / (2 * stepM));
}

/** Rotate so the map matches the official orientation (same convention as FastF1's rotate()). */
export function rotate(x: number, y: number, degrees: number): [number, number] {
  const angle = (degrees / 180) * Math.PI;
  return [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];
}

/**
 * Physical plausibility of one GPS trace. No race track is steeper than ~25%, so a height change larger than
 * 1 m + 25% of the distance between two samples is a GPS glitch. A lap length far from the others means a broken
 * distance channel. Returns the reason when implausible, null when fine.
 */
export function implausibleTraceReason(trace: LapTrace, expectedLengthM: number, maxSlope = 0.25, lengthTolerance = 0.03): string | null {
  const length = trace.distanceM[trace.distanceM.length - 1] ?? 0;
  if (Math.abs(length - expectedLengthM) > expectedLengthM * lengthTolerance) return `lap length ${Math.round(length)} m vs ~${Math.round(expectedLengthM)} m`;
  for (let i = 1; i < trace.zM.length; i++) {
    const jump = Math.abs(trace.zM[i]! - trace.zM[i - 1]!);
    const spacing = Math.abs(trace.distanceM[i]! - trace.distanceM[i - 1]!);
    // 1 m of GPS noise allowance + the steepest plausible road (25%) over the sample spacing.
    if (jump > 1 + maxSlope * spacing) return `height jumps ${jump.toFixed(1)} m in ${spacing.toFixed(0)} m`;
  }
  return null;
}

/**
 * Mean absolute deviation of each lap from the point-wise median of all laps. Laps deviating more than
 * max(1 m, 3 × the typical deviation) are rejected. With fewer than 3 laps there is no majority: keep all.
 */
export function rejectOutlierLaps(heights: readonly (readonly number[])[]): { kept: number[]; rejected: number[] } {
  const all = heights.map((_, index) => index);
  if (heights.length < 3) return { kept: all, rejected: [] };
  const points = heights[0]!.length;
  const pointMedian = Array.from({ length: points }, (_, i) => {
    const values = heights.map((series) => series[i]!).sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    return values.length % 2 ? values[middle]! : (values[middle - 1]! + values[middle]!) / 2;
  });
  const deviations = heights.map((series) => series.reduce((sum, value, i) => sum + Math.abs(value - pointMedian[i]!), 0) / points);
  const typical = [...deviations].sort((a, b) => a - b)[Math.floor(deviations.length / 2)]!;
  const limit = Math.max(1, typical * 3);
  const kept = all.filter((index) => deviations[index]! <= limit);
  return { kept, rejected: all.filter((index) => !kept.includes(index)) };
}

/** 1 = flat; > 1 compression (heavier); < 1 crest (lighter). Curvature in 1/m, + = sag. */
export function verticalLoadFactor(speedKmh: number, verticalCurvature: number): number {
  const speed = speedKmh / 3.6;
  return 1 + (speed * speed * verticalCurvature) / GRAVITY;
}

export function buildProfile(laps: readonly LapTrace[], corners: readonly CornerMarker[], rotationDeg: number, stepM = 5): TrackProfile {
  const reference = laps[0];
  if (reference === undefined) throw new TrackDataError('buildProfile needs at least one lap');
  const lengthM = reference.distanceM[reference.distanceM.length - 1]!;
  const distanceM: number[] = [];
  for (let distance = 0; distance < lengthM; distance += stepM) distanceM.push(distance);

  // Height from every lap, aligned by relative distance (laps differ by a few metres in length).
  const allHeights = laps.map((lap) => {
    const scaled = lap.relativeDistance.map((relative) => relative * lengthM);
    return distanceM.map((distance) => interpolate(scaled, lap.zM, distance));
  });
  // Reject laps whose GPS height disagrees with the others (a corrupt trace would invent hills).
  const { kept, rejected } = rejectOutlierLaps(allHeights);
  const heights = kept.map((index) => allHeights[index]!);
  const meanHeight = distanceM.map((_, index) => heights.reduce((sum, series) => sum + series[index]!, 0) / heights.length);
  const lapToLapElevationStdM =
    distanceM.reduce((sum, _, index) => {
      const mean = meanHeight[index]!;
      const variance = heights.reduce((acc, series) => acc + (series[index]! - mean) ** 2, 0) / heights.length;
      return sum + Math.sqrt(variance);
    }, 0) / distanceM.length;

  // GPS height is noisy at ~8 m sample spacing: smooth before differentiating, more for the 2nd derivative.
  const smoothHeight = smoothCircular(meanHeight, 15, stepM);
  const gradient = smoothCircular(derivativeCircular(smoothHeight, stepM), 15, stepM);
  const curvature = smoothCircular(derivativeCircular(gradient, stepM), 25, stepM);
  const baseAltitudeM = Math.min(...smoothHeight);

  const referenceSpeedKmh = distanceM.map((distance) => interpolate(reference.distanceM, reference.speedKmh, distance));
  const brakeAsNumber = reference.brake.map((value) => (value ? 1 : 0));
  const referenceBrake = distanceM.map((distance) => interpolate(reference.distanceM, brakeAsNumber, distance) >= 0.5);

  const rotated = distanceM.map((distance) =>
    rotate(interpolate(reference.distanceM, reference.xM, distance), interpolate(reference.distanceM, reference.yM, distance), rotationDeg),
  );

  const brakingZones: BrakingZone[] = [];
  let zoneStart: number | null = null;
  referenceBrake.forEach((braking, index) => {
    if (braking && zoneStart === null) zoneStart = index;
    const closes = (!braking || index === referenceBrake.length - 1) && zoneStart !== null;
    if (!closes || zoneStart === null) return;
    const start = zoneStart;
    const end = index;
    zoneStart = null;
    if (end - start < 4) return; // < 20 m: a dab, not a braking zone
    if (referenceSpeedKmh[start]! - referenceSpeedKmh[end]! < MIN_SPEED_DROP_KMH) return; // speed did not really drop
    const indices = Array.from({ length: end - start }, (_, offset) => start + offset);
    const meanGradient = indices.reduce((sum, i) => sum + gradient[i]!, 0) / indices.length;
    const meanLoad = indices.reduce((sum, i) => sum + verticalLoadFactor(referenceSpeedKmh[i]!, curvature[i]!), 0) / indices.length;
    const endDistance = distanceM[end]!;
    const corner = corners.find((candidate) => candidate.distanceM >= endDistance - 60 && candidate.distanceM <= endDistance + 120);
    brakingZones.push({
      startM: distanceM[start]!,
      endM: endDistance,
      entryKmh: Math.round(referenceSpeedKmh[start]!),
      exitKmh: Math.round(referenceSpeedKmh[end]!),
      meanGradientPct: Math.round(meanGradient * 1000) / 10,
      meanVerticalLoadFactor: Math.round(meanLoad * 100) / 100,
      cornerNumber: corner?.number ?? null,
    });
  });

  const round = (value: number, digits: number): number => Math.round(value * 10 ** digits) / 10 ** digits;
  const loads = referenceSpeedKmh.map((speed, index) => verticalLoadFactor(speed, curvature[index]!));
  const summary: TrackSummary = {
    elevationRangeM: round(Math.max(...smoothHeight) - baseAltitudeM, 1),
    steepestDownhillPct: round(Math.min(...gradient) * 100, 1),
    steepestUphillPct: round(Math.max(...gradient) * 100, 1),
    maxVerticalLoad: round(Math.max(...loads), 2),
    minVerticalLoad: round(Math.min(...loads), 2),
  };
  return {
    lengthM: round(lengthM, 1),
    stepM,
    baseAltitudeM: round(baseAltitudeM, 1),
    distanceM,
    elevationM: smoothHeight.map((height) => round(height - baseAltitudeM, 2)),
    gradientPct: gradient.map((value) => round(value * 100, 2)),
    verticalCurvature: curvature.map((value) => round(value, 6)),
    referenceSpeedKmh: referenceSpeedKmh.map((value) => Math.round(value)),
    referenceBrake,
    mapX: rotated.map(([x]) => round(x, 1)),
    mapY: rotated.map(([, y]) => round(y, 1)),
    lapToLapElevationStdM: round(lapToLapElevationStdM, 2),
    brakingZones,
    referenceLap: reference.label,
    lapsUsed: kept.map((index) => laps[index]!.label),
    lapsRejected: rejected.map((index) => laps[index]!.label),
    summary,
  };
}
