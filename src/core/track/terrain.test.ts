import { describe, expect, it } from 'vitest';
import { buildRelief, loopGradientPct, polylineMidpoint, reliefPlan, startLoopAt, estimatedCorners, resampleLoop, sampleBilinear, smoothLoop, TerrainError, type ElevationGrid, type LatLon } from './terrain.ts';

const ORIGIN = { lat: -18.75, lon: -44.43 };
const M_PER_DEG_LAT = (6_371_008.8 * Math.PI) / 180;
const M_PER_DEG_LON = M_PER_DEG_LAT * Math.cos((ORIGIN.lat * Math.PI) / 180);
const fromMetres = (x: number, y: number): LatLon => ({ lat: ORIGIN.lat + y / M_PER_DEG_LAT, lon: ORIGIN.lon + x / M_PER_DEG_LON });

/** A closed line through `count` points; anticlockwise when angles grow. */
const circle = (radiusM: number, count: number, clockwise = false): LatLon[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = ((clockwise ? -1 : 1) * 2 * Math.PI * i) / count;
    return fromMetres(radiusM * Math.cos(angle), radiusM * Math.sin(angle));
  });

/** A 30 m (1″) grid around the origin whose height rises eastwards by `slope` m per m. */
function tiltedGrid(slope: number, halfSizeDeg = 0.008, noDataAt: number | null = null): ElevationGrid {
  const step = 1 / 3600;
  const width = Math.round((2 * halfSizeDeg) / step) + 1;
  const topLat = ORIGIN.lat + halfSizeDeg;
  const leftLon = ORIGIN.lon - halfSizeDeg;
  const values = new Float32Array(width * width);
  for (let r = 0; r < width; r++) for (let c = 0; c < width; c++) values[r * width + c] = 700 + slope * (leftLon + c * step - ORIGIN.lon) * M_PER_DEG_LON;
  if (noDataAt !== null) values[noDataAt] = -32767;
  return { topLat, leftLon, stepLatDeg: step, stepLonDeg: step, width, height: width, values, noData: -32767 };
}

const R = 3330 / (2 * Math.PI);

describe('loopGradientPct / reliefPlan', () => {
  it('reads the slope of a ramp and wraps at the start/finish line', () => {
    // 0, 1, 2, 3, 2, 1 m every 10 m: up 10% then down 10%; the first sample sees 1 ahead and 1 behind.
    expect(loopGradientPct([0, 1, 2, 3, 2, 1], 10)).toEqual([0, 10, 10, 0, -10, -10]);
    expect(loopGradientPct([5, 5], 10)).toEqual([0, 0]);
  });

  it('places the samples in metres around their mean, north up', () => {
    const plan = reliefPlan({ latitude: [0, 0.001, 0], longitude: [0, 0, 0.001] });
    expect(plan.x.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 0);
    expect((plan.y[1] as number) - (plan.y[0] as number)).toBeCloseTo(111.2, 0);
    expect((plan.x[2] as number) - (plan.x[0] as number)).toBeCloseTo(111.2, 0);
  });
});

describe('buildRelief', () => {
  it('samples a 3,330 m anticlockwise loop on a tilted plane: min, max and climb as geometry says', () => {
    const relief = buildRelief(circle(R, 720), tiltedGrid(0.02), { lengthM: 3330, direction: 'anticlockwise' });
    expect(relief.lengthM).toBeCloseTo(3330, -1);
    expect(relief.direction).toBe('anticlockwise');
    expect(relief.distanceM).toHaveLength(333);
    expect(relief.stats.minM).toBeCloseTo(700 - 0.02 * R, 0);
    expect(relief.stats.maxM).toBeCloseTo(700 + 0.02 * R, 0);
    expect(relief.stats.totalClimbM).toBeCloseTo(2 * 0.02 * R, 0);
  });

  it('returns where every sample is: the resampled points lie on the loop', () => {
    const relief = buildRelief(circle(R, 720), tiltedGrid(0.02), { lengthM: 3330, direction: 'anticlockwise' });
    expect(relief.latitude).toHaveLength(relief.distanceM.length);
    expect(relief.longitude).toHaveLength(relief.distanceM.length);
    relief.latitude.forEach((lat, index) => {
      const x = ((relief.longitude[index] as number) - ORIGIN.lon) * M_PER_DEG_LON;
      const y = (lat - ORIGIN.lat) * M_PER_DEG_LAT;
      expect(Math.abs(Math.hypot(x, y) - R)).toBeLessThan(0.5);
    });
  });

  it('refuses a line more than 3% off the published length, with the numbers', () => {
    expect(() => buildRelief(circle(R * 1.05, 720), tiltedGrid(0), { lengthM: 3330, direction: 'anticlockwise' })).toThrow(TerrainError);
    try {
      buildRelief(circle(R * 1.05, 720), tiltedGrid(0), { lengthM: 3330, direction: 'anticlockwise' });
    } catch (error: unknown) {
      expect(error instanceof TerrainError && error.problem.code).toBe('length-off');
      expect(error instanceof TerrainError && error.problem.code === 'length-off' && error.problem.deviationPct).toBeCloseTo(5, 0);
    }
  });

  it('refuses a line driven the wrong way', () => {
    expect(() => buildRelief(circle(R, 720, true), tiltedGrid(0), { lengthM: 3330, direction: 'anticlockwise' })).toThrow(/wrong-direction/);
  });

  it('refuses a line that leaves the grid, or crosses a no-data cell', () => {
    expect(() => buildRelief(circle(R, 720), tiltedGrid(0, 0.003), { lengthM: 3330, direction: 'anticlockwise' })).toThrow(/outside-grid/);
    const grid = tiltedGrid(0);
    // The cell under the loop's eastmost point (x = R, y = 0).
    const column = Math.round((ORIGIN.lon + R / M_PER_DEG_LON - grid.leftLon) / grid.stepLonDeg);
    const row = Math.round((grid.topLat - ORIGIN.lat) / grid.stepLatDeg);
    expect(() => buildRelief(circle(R, 720), tiltedGrid(0, 0.008, row * grid.width + column), { lengthM: 3330, direction: 'anticlockwise' })).toThrow(/no-data/);
  });
});

describe('pieces', () => {
  it('bilinear sampling is exact on a plane and null outside', () => {
    const grid = tiltedGrid(0.05);
    expect(sampleBilinear(grid, fromMetres(123, -45))).toBeCloseTo(700 + 0.05 * 123, 3);
    expect(sampleBilinear(grid, { lat: 0, lon: 0 })).toBeNull();
  });

  it('smoothing wraps around the loop', () => {
    expect(smoothLoop([0, 0, 3, 0, 0, 3], 3)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('finds the two 180° turns of a stadium-shaped loop, as left turns', () => {
    const radius = 150;
    const straight = (3330 - 2 * Math.PI * radius) / 2;
    const points: { x: number; y: number }[] = [];
    for (let s = 0; s < straight; s += 5) points.push({ x: s, y: -radius });
    for (let a = -90; a < 90; a += 2) points.push({ x: straight + radius * Math.cos((a * Math.PI) / 180), y: radius * Math.sin((a * Math.PI) / 180) });
    for (let s = straight; s > 0; s -= 5) points.push({ x: s, y: radius });
    for (let a = 90; a < 270; a += 2) points.push({ x: radius * Math.cos((a * Math.PI) / 180), y: radius * Math.sin((a * Math.PI) / 180) });
    const corners = estimatedCorners(resampleLoop(points, 10), 10);
    expect(corners).toHaveLength(2);
    for (const corner of corners) expect(corner.turnDeg).toBeGreaterThan(150);
    expect(corners[0]?.distanceM).toBeGreaterThan(straight);
    expect(corners[0]?.distanceM).toBeLessThan(straight + Math.PI * radius);
  });
});

describe('start/finish origin', () => {
  // A square 0.001° on a side, anticlockwise from the south-west corner.
  const square = [{ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }, { lat: 0.001, lon: 0.001 }, { lat: 0.001, lon: 0 }];

  it('starts the loop at the point beside the anchor, keeping the order', () => {
    const { points, offsetM } = startLoopAt(square, { lat: 0.0005, lon: 0.0012 });
    expect(points[0]).toEqual({ lat: 0.0005, lon: 0.001 });
    expect(points.slice(1)).toEqual([square[2], square[3], square[0], square[1]]);
    expect(offsetM).toBeCloseTo(22.3, 0);
  });

  it('an anchor at a corner adds no duplicate point', () => {
    const { points } = startLoopAt(square, { lat: 0.001, lon: 0.001 });
    expect(points).toHaveLength(4);
    expect(points[0]).toEqual(square[2]);
  });

  it('the midpoint of a polyline is halfway along it', () => {
    expect(polylineMidpoint([{ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }, { lat: 0, lon: 0.003 }])).toEqual({ lat: 0, lon: 0.0015 });
  });
});
