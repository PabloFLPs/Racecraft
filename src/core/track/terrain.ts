// Relief from terrain data (ADR 0018), for circuits with no car positions (Curvelo): a centreline
// (OpenStreetMap) sampled every ~10 m on an elevation grid (Copernicus GLO-30 or SRTM, ~30 m posting).
// Low precision by construction: a surface model includes grandstands and trees. No braking model
// (D5). Pure; the adapters read the files.

export interface LatLon {
  readonly lat: number;
  readonly lon: number;
}

/** A north-up elevation grid in degrees (GeoTIFF pixel-is-area: values at cell centres). */
export interface ElevationGrid {
  /** Centre of the top-left cell. */
  readonly topLat: number;
  readonly leftLon: number;
  /** Cell size, positive degrees (latitude decreases downwards). */
  readonly stepLatDeg: number;
  readonly stepLonDeg: number;
  readonly width: number;
  readonly height: number;
  /** Row-major, top row first (m). */
  readonly values: ArrayLike<number>;
  readonly noData: number | null;
}

export type ReliefProblem =
  | { readonly code: 'length-off'; readonly lengthM: number; readonly expectedM: number; readonly deviationPct: number }
  | { readonly code: 'wrong-direction'; readonly found: Direction; readonly expected: Direction }
  | { readonly code: 'outside-grid'; readonly atDistanceM: number }
  | { readonly code: 'no-data'; readonly atDistanceM: number };

export type Direction = 'clockwise' | 'anticlockwise';

export class TerrainError extends Error {
  readonly problem: ReliefProblem;
  constructor(problem: ReliefProblem) {
    super(`Relief not published: ${JSON.stringify(problem)}`);
    this.name = 'TerrainError';
    this.problem = problem;
  }
}

export const RELIEF_RULES = {
  stepM: 10,
  /** Smoothing window (m): at least the grid's ~30 m posting. */
  smoothingM: 40,
  /** The centreline's length must be within this share of the published length. */
  maxLengthDeviation: 0.03,
  /** Estimated corners: heading change over ±halfWindowM, a corner when it turns faster than this. */
  cornerHalfWindowM: 30,
  cornerMinDegPerM: 0.25,
  cornerMinTurnDeg: 25,
} as const;

const EARTH_RADIUS_M = 6_371_008.8;
const round1 = (value: number): number => Math.round(value * 10) / 10;
const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;
const toRad = (deg: number): number => (deg * Math.PI) / 180;

/** Local east/north metres around `origin` (equirectangular: error ≪ 1 m over a few km). */
export function toLocalMetres(points: readonly LatLon[], origin: LatLon): { readonly x: number; readonly y: number }[] {
  const cosLat = Math.cos(toRad(origin.lat));
  return points.map((point) => ({ x: toRad(point.lon - origin.lon) * EARTH_RADIUS_M * cosLat, y: toRad(point.lat - origin.lat) * EARTH_RADIUS_M }));
}

const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(b.x - a.x, b.y - a.y);

/** The point halfway along an open polyline (by length). */
export function polylineMidpoint(points: readonly LatLon[]): LatLon {
  const first = points[0];
  if (first === undefined) throw new Error('Empty polyline');
  const xy = toLocalMetres(points, first);
  const lengths = xy.slice(1).map((point, index) => distance(xy[index] as { x: number; y: number }, point));
  let remaining = lengths.reduce((sum, value) => sum + value, 0) / 2;
  for (let index = 0; index < lengths.length; index++) {
    const segment = lengths[index] as number;
    if (remaining <= segment && segment > 0) {
      const a = points[index] as LatLon, b = points[index + 1] as LatLon, t = remaining / segment;
      return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
    }
    remaining -= segment;
  }
  return points.at(-1) as LatLon;
}

/**
 * The loop (open ring, race direction) rotated to start at the point nearest `anchor`, that point
 * inserted on its segment. Returns the offset from the anchor to the loop (m) so a caller can reject a
 * far anchor.
 */
export function startLoopAt(loop: readonly LatLon[], anchor: LatLon): { readonly points: LatLon[]; readonly offsetM: number } {
  if (loop.length < 3) throw new Error('A loop needs at least 3 points');
  const xy = toLocalMetres(loop, anchor);
  let best = { index: 0, t: 0, d: Number.POSITIVE_INFINITY };
  for (let index = 0; index < xy.length; index++) {
    const a = xy[index] as { x: number; y: number }, b = xy[(index + 1) % xy.length] as { x: number; y: number };
    const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy;
    const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / length2));
    const d = Math.hypot(a.x + t * dx, a.y + t * dy);
    if (d < best.d) best = { index, t, d };
  }
  const a = loop[best.index] as LatLon, b = loop[(best.index + 1) % loop.length] as LatLon;
  const at = { lat: a.lat + (b.lat - a.lat) * best.t, lon: a.lon + (b.lon - a.lon) * best.t };
  const after = [...loop.slice(best.index + 1), ...loop.slice(0, best.index + 1)];
  const tail = best.t === 0 ? after.slice(0, -1) : after;
  const points = best.t === 1 ? [at, ...after.slice(1)] : [at, ...tail];
  return { points, offsetM: Math.round(best.d * 10) / 10 };
}

/** Closed loop: the last point joins the first. */
export function loopLength(xy: readonly { readonly x: number; readonly y: number }[]): number {
  let total = 0;
  for (let i = 0; i < xy.length; i++) total += distance(xy[i]!, xy[(i + 1) % xy.length]!);
  return total;
}

/** Shoelace area with x east, y north: positive = anticlockwise seen from above. */
export function directionOf(xy: readonly { readonly x: number; readonly y: number }[]): Direction {
  let twiceArea = 0;
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i]!;
    const b = xy[(i + 1) % xy.length]!;
    twiceArea += a.x * b.y - b.x * a.y;
  }
  return twiceArea > 0 ? 'anticlockwise' : 'clockwise';
}

/** Points every `stepM` along the closed loop (the last step is shorter), with their distance. */
export function resampleLoop(xy: readonly { readonly x: number; readonly y: number }[], stepM: number): { readonly distanceM: number; readonly x: number; readonly y: number }[] {
  const total = loopLength(xy);
  const out: { distanceM: number; x: number; y: number }[] = [];
  let segment = 0;
  let segmentStart = 0;
  for (let target = 0; target < total; target += stepM) {
    for (;;) {
      const a = xy[segment % xy.length]!;
      const b = xy[(segment + 1) % xy.length]!;
      const length = distance(a, b);
      if (target <= segmentStart + length || segment >= xy.length - 1) {
        const t = length === 0 ? 0 : Math.min(1, (target - segmentStart) / length);
        out.push({ distanceM: target, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        break;
      }
      segmentStart += length;
      segment += 1;
    }
  }
  return out;
}

/** Bilinear height at a point; null outside the grid or next to a no-data cell. */
export function sampleBilinear(grid: ElevationGrid, point: LatLon): number | null {
  const column = (point.lon - grid.leftLon) / grid.stepLonDeg;
  const row = (grid.topLat - point.lat) / grid.stepLatDeg;
  const c0 = Math.floor(column);
  const r0 = Math.floor(row);
  if (c0 < 0 || r0 < 0 || c0 + 1 >= grid.width || r0 + 1 >= grid.height) return null;
  const at = (r: number, c: number): number | null => {
    const value = grid.values[r * grid.width + c];
    return value === undefined || value === grid.noData || !Number.isFinite(value) ? null : value;
  };
  const corners = [at(r0, c0), at(r0, c0 + 1), at(r0 + 1, c0), at(r0 + 1, c0 + 1)];
  if (corners.some((value) => value === null)) return null;
  const [v00, v01, v10, v11] = corners as [number, number, number, number];
  const fx = column - c0;
  const fy = row - r0;
  return v00 * (1 - fx) * (1 - fy) + v01 * fx * (1 - fy) + v10 * (1 - fx) * fy + v11 * fx * fy;
}

/** Centred moving average over a closed loop (window in samples, odd). */
export function smoothLoop(values: readonly number[], windowSamples: number): number[] {
  const half = Math.max(0, Math.floor(windowSamples / 2));
  const n = values.length;
  return values.map((_, i) => {
    let sum = 0;
    for (let k = -half; k <= half; k++) sum += values[(((i + k) % n) + n) % n]!;
    return sum / (2 * half + 1);
  });
}

export interface ReliefStats {
  readonly minM: number;
  readonly maxM: number;
  /** Sum of every rise along the lap (m). Over a closed loop the drops add up to the same. */
  readonly totalClimbM: number;
}

export function reliefStats(heights: readonly number[]): ReliefStats {
  let climb = 0;
  for (let i = 0; i < heights.length; i++) climb += Math.max(0, heights[(i + 1) % heights.length]! - heights[i]!);
  return { minM: Math.min(...heights), maxM: Math.max(...heights), totalClimbM: climb };
}

export interface EstimatedCorner {
  /** Distance of the sharpest point (m from the line's first point). */
  readonly distanceM: number;
  /** Total heading change through the corner (deg); positive = left. */
  readonly turnDeg: number;
}

const wrapAngle = (radians: number): number => Math.atan2(Math.sin(radians), Math.cos(radians));

/**
 * Corners from the line's geometry only (labelled "estimated corners": no official numbering source):
 * heading change over ±halfWindowM per metre; a run of samples turning faster than the threshold, with
 * a total turn ≥ cornerMinTurnDeg, is one corner, placed at its sharpest sample.
 */
export function estimatedCorners(samples: readonly { readonly x: number; readonly y: number }[], stepM: number, rules: typeof RELIEF_RULES = RELIEF_RULES): EstimatedCorner[] {
  const n = samples.length;
  if (n < 8) return [];
  const heading = samples.map((_, i) => {
    const next = samples[(i + 1) % n]!;
    const point = samples[i]!;
    return Math.atan2(next.y - point.y, next.x - point.x);
  });
  const half = Math.max(1, Math.round(rules.cornerHalfWindowM / stepM));
  const rate = heading.map((_, i) => wrapAngle(heading[(i + half) % n]! - heading[(i - half + n) % n]!) / (2 * half * stepM));
  const threshold = toRad(rules.cornerMinDegPerM);
  const turning = rate.map((value) => Math.abs(value) >= threshold);
  // Start the scan on a straight sample so a corner never wraps around the start.
  const start = turning.findIndex((value) => !value);
  if (start === -1) return [];
  const corners: EstimatedCorner[] = [];
  let run: number[] = [];
  const close = (): void => {
    if (run.length === 0) return;
    const sign = Math.sign(run.reduce((sum, i) => sum + rate[i]!, 0));
    const turn = run.reduce((sum, i) => sum + wrapAngle(heading[(i + 1) % n]! - heading[i]!), 0);
    const sharpest = run.reduce((best, i) => (Math.abs(rate[i]!) > Math.abs(rate[best]!) ? i : best), run[0]!);
    const turnDeg = (turn * 180) / Math.PI;
    if (Math.abs(turnDeg) >= rules.cornerMinTurnDeg && sign !== 0) corners.push({ distanceM: sharpest * stepM, turnDeg: Math.round(turnDeg) });
    run = [];
  };
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    const sameSide = run.length === 0 || Math.sign(rate[i]!) === Math.sign(rate[run[0]!]!);
    if (turning[i] && sameSide) run.push(i);
    else {
      close();
      if (turning[i]) run.push(i);
    }
  }
  close();
  return corners.sort((a, b) => a.distanceM - b.distanceM);
}

export interface Relief {
  readonly lengthM: number;
  readonly lengthDeviationPct: number;
  readonly direction: Direction;
  readonly stepM: number;
  readonly distanceM: readonly number[];
  /** Where each sample is (WGS 84, 6 decimals ≈ 0.1 m): the resampled centreline. */
  readonly latitude: readonly number[];
  readonly longitude: readonly number[];
  /** Smoothed heights (m, the grid's vertical datum), 0.1 m. */
  readonly elevationM: readonly number[];
  readonly stats: ReliefStats;
  readonly corners: readonly EstimatedCorner[];
}

/**
 * Throws TerrainError (with a code) when the line fails a gate: published nowhere in that case.
 * `centreline` is the circuit's closed line in driving order, starting anywhere.
 */
export function buildRelief(centreline: readonly LatLon[], grid: ElevationGrid, expected: { readonly lengthM: number; readonly direction: Direction }, rules: typeof RELIEF_RULES = RELIEF_RULES): Relief {
  const origin = centreline[0];
  if (origin === undefined) throw new TerrainError({ code: 'length-off', lengthM: 0, expectedM: expected.lengthM, deviationPct: 100 });
  const xy = toLocalMetres(centreline, origin);
  const lengthM = loopLength(xy);
  const deviation = (lengthM - expected.lengthM) / expected.lengthM;
  if (Math.abs(deviation) > rules.maxLengthDeviation) throw new TerrainError({ code: 'length-off', lengthM: round1(lengthM), expectedM: expected.lengthM, deviationPct: round1(deviation * 100) });
  const direction = directionOf(xy);
  if (direction !== expected.direction) throw new TerrainError({ code: 'wrong-direction', found: direction, expected: expected.direction });
  const samples = resampleLoop(xy, rules.stepM);
  const cosLat = Math.cos(toRad(origin.lat));
  const points = samples.map((sample) => ({ lat: origin.lat + (sample.y / EARTH_RADIUS_M) * (180 / Math.PI), lon: origin.lon + (sample.x / (EARTH_RADIUS_M * cosLat)) * (180 / Math.PI) }));
  const raw = samples.map((sample, index) => {
    const point = points[index] as LatLon;
    const height = sampleBilinear(grid, point);
    if (height === null) {
      const inside = point.lat <= grid.topLat && point.lon >= grid.leftLon && point.lat >= grid.topLat - grid.stepLatDeg * (grid.height - 1) && point.lon <= grid.leftLon + grid.stepLonDeg * (grid.width - 1);
      throw new TerrainError({ code: inside ? 'no-data' : 'outside-grid', atDistanceM: sample.distanceM });
    }
    return height;
  });
  const window = Math.max(3, Math.round(rules.smoothingM / rules.stepM) | 1);
  const elevation = smoothLoop(raw, window).map(round1);
  return {
    lengthM: round1(lengthM),
    lengthDeviationPct: round1(deviation * 100),
    direction,
    stepM: rules.stepM,
    distanceM: samples.map((sample) => round1(sample.distanceM)),
    latitude: points.map((point) => round6(point.lat)),
    longitude: points.map((point) => round6(point.lon)),
    elevationM: elevation,
    stats: (({ minM, maxM, totalClimbM }) => ({ minM: round1(minM), maxM: round1(maxM), totalClimbM: round1(totalClimbM) }))(reliefStats(elevation)),
    corners: estimatedCorners(samples, rules.stepM, rules),
  };
}

/**
 * Gradient (%) at each sample of a closed lap sampled every `stepM`: central difference over one step
 * either side, wrapping at the start/finish. Positive = uphill in the racing direction.
 */
export function loopGradientPct(elevationM: readonly number[], stepM: number): number[] {
  const count = elevationM.length;
  if (count < 3 || !(stepM > 0)) return elevationM.map(() => 0);
  return elevationM.map((_, index) => {
    const ahead = elevationM[(index + 1) % count] as number;
    const behind = elevationM[(index - 1 + count) % count] as number;
    return Math.round(((ahead - behind) / (2 * stepM)) * 100 * 100) / 100;
  });
}

/** Plan-view coordinates (m, x east, y north) of the relief's samples, centred on their mean point. */
export function reliefPlan(relief: Pick<Relief, 'latitude' | 'longitude'>): { readonly x: number[]; readonly y: number[] } {
  const points = relief.latitude.map((lat, index) => ({ lat, lon: relief.longitude[index] as number }));
  if (points.length === 0) return { x: [], y: [] };
  const centre = { lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length, lon: points.reduce((sum, p) => sum + p.lon, 0) / points.length };
  const local = toLocalMetres(points, centre);
  return { x: local.map((p) => Math.round(p.x * 10) / 10), y: local.map((p) => Math.round(p.y * 10) / 10) };
}
