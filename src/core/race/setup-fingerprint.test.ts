import { describe, expect, it } from 'vitest';
import { classOf, cornerSegments, roundToResolution, setupFingerprint } from './setup-fingerprint.ts';
import type { DriverLapTrace, TelemetrySet } from './types.ts';

// A 2,000 m lap on a 10 m grid with three slow, two medium, two fast corners and one flat-out kink.
const STEP = 10;
const grid = Array.from({ length: 201 }, (_, i) => i * STEP);
const CORNERS = [
  { number: 1, distanceM: 200, minKmh: 90 }, { number: 2, distanceM: 450, minKmh: 100 }, { number: 3, distanceM: 700, minKmh: 110 },
  { number: 4, distanceM: 950, minKmh: 160 }, { number: 5, distanceM: 1200, minKmh: 170 },
  { number: 6, distanceM: 1450, minKmh: 230 }, { number: 7, distanceM: 1650, minKmh: 240 },
  { number: 8, distanceM: 1850, minKmh: 295 },
];
const STRAIGHT = 300;

/** Speed trace: straight speed with a V-shaped dip to each corner's minimum (±100 m). */
function speeds(cornerOffset: (cornerClass: 'slow' | 'medium' | 'fast' | 'flat') => number, topOffset = 0): number[] {
  return grid.map((d) => {
    let speed = STRAIGHT + topOffset;
    for (const corner of CORNERS) {
      const kind = corner.minKmh <= 120 ? 'slow' : corner.minKmh <= 200 ? 'medium' : corner.minKmh >= 290 ? 'flat' : 'fast';
      const distance = Math.abs(d - corner.distanceM);
      if (distance < 100) speed = Math.min(speed, corner.minKmh + cornerOffset(kind) + ((STRAIGHT - corner.minKmh) * distance) / 100);
    }
    return speed;
  });
}

function trace(speedKmh: number[]): DriverLapTrace {
  const timeSec = [0];
  for (let i = 1; i < grid.length; i++) timeSec.push(timeSec[i - 1]! + STEP / ((((speedKmh[i - 1] ?? 1) + (speedKmh[i] ?? 1)) / 2) / 3.6));
  return { lap: 10, lapTimeSec: timeSec[timeSec.length - 1]!, compound: 'MEDIUM', speedKmh: speedKmh.map(Math.round), brake: '0'.repeat(grid.length), timeSec };
}

function set(drivers: Record<string, DriverLapTrace>): TelemetrySet {
  return { stepM: STEP, distanceM: grid, defaultPair: null, drivers, path: null, missing: [], stintLaps: {}, unreliable: false };
}

const field: Record<string, DriverLapTrace> = Object.fromEntries(['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF'].map((code) => [code, trace(speeds(() => 0))]));
// GGG: 10 km/h quicker in fast corners, 8 km/h slower on the straights (a higher-downforce trim's effect).
field['GGG'] = trace(speeds((kind) => (kind === 'fast' ? 10 : 0), -8));
const corners = CORNERS.map(({ number, distanceM }) => ({ number, distanceM }));

describe('classOf', () => {
  it('uses the proposed thresholds (ADR 0009)', () => {
    expect([classOf(120), classOf(121), classOf(200), classOf(201)]).toEqual(['slow', 'medium', 'medium', 'fast']);
  });
});

describe('cornerSegments', () => {
  it('splits neighbours at the midpoint and caps the reach', () => {
    const segments = cornerSegments([{ number: 1, distanceM: 100 }, { number: 2, distanceM: 160 }, { number: 3, distanceM: 1000 }], 201, STEP);
    expect(segments.map(({ from, to }) => [from, to])).toEqual([[0, 13], [14, 31], [85, 115]]);
  });
  it('drops markers outside the grid', () => {
    expect(cornerSegments([{ number: 1, distanceM: 5000 }], 201, STEP)).toEqual([]);
  });
});

describe('roundToResolution', () => {
  it('rounds to 0.05 s and never returns -0', () => {
    expect(roundToResolution(0.12)).toBe(0.1);
    expect(roundToResolution(0.13)).toBe(0.15);
    expect(Object.is(roundToResolution(-0.01), 0)).toBe(true);
  });
});

describe('setupFingerprint', () => {
  const fingerprint = setupFingerprint(set(field), corners)!;

  it('classifies corners from the field median and leaves flat-out kinks out', () => {
    expect(fingerprint.corners.map((corner) => corner.cornerClass)).toEqual(['slow', 'slow', 'slow', 'medium', 'medium', 'fast', 'fast', null]);
    expect(fingerprint.cornerCounts).toEqual({ slow: 3, medium: 2, fast: 2 });
  });

  it('shows the trim effect: faster in fast corners, slower on the straights, time gained in fast corners only', () => {
    const entry = fingerprint.entries.find((row) => row.driver === 'GGG')!;
    expect(entry.topSpeedVsMedianKmh).toBe(-8);
    expect(entry.fastCornerMinVsMedianKmh).toBe(10);
    expect(entry.deltaSec.fast).toBeLessThan(0);
    expect(entry.deltaSec.slow).toBeGreaterThanOrEqual(0);
    // Every delta sits on the 0.05 s grid.
    Object.values(entry.deltaSec).forEach((value) => expect(Math.abs(((value ?? 0) * 20) % 1)).toBeLessThan(1e-9));
  });

  it('gives the median car zero everywhere', () => {
    const entry = fingerprint.entries.find((row) => row.driver === 'AAA')!;
    expect(entry.deltaSec).toEqual({ slow: 0, medium: 0, fast: 0 });
    expect(entry.topSpeedVsMedianKmh).toBe(0);
  });

  it('reports a class with too few corners as null', () => {
    const fewFast = corners.filter((corner) => corner.number < 7); // one fast corner left
    const result = setupFingerprint(set(field), fewFast)!;
    expect(result.entries[0]!.deltaSec.fast).toBeNull();
    expect(result.entries[0]!.fastCornerMinKmh).toBeNull();
    expect(result.medianFastCornerMinKmh).toBeNull();
  });

  it('refuses to run on unreliable telemetry, too few drivers or no corners', () => {
    expect(setupFingerprint(null, corners)).toBeNull();
    expect(setupFingerprint({ ...set(field), unreliable: true }, corners)).toBeNull();
    expect(setupFingerprint(set({ AAA: field['AAA']!, BBB: field['BBB']! }), corners)).toBeNull();
    expect(setupFingerprint(set(field), [])).toBeNull();
  });
});
