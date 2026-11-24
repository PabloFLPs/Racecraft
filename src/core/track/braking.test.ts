import { describe, expect, it } from 'vitest';
import { CARS } from './physics.ts';
import type { BrakingZone } from './profile.ts';
import { challengeZones, courseStops, judgeAttempt, mergeBest, readZone, verticalExtremes, zoneScenario, type ShapeSource } from './braking.ts';

const N = 1000; // 5 km at 5 m
const shapeWith = (gradientPct: number, curvature = 0): ShapeSource => ({
  stepM: 5,
  baseAltitudeM: 0,
  gradientPct: Array.from({ length: N }, () => gradientPct),
  verticalCurvature: Array.from({ length: N }, () => curvature),
  elevationM: Array.from({ length: N }, () => 0),
});
const zone = (overrides: Partial<BrakingZone> = {}): BrakingZone => ({
  startM: 1000, endM: 1150, entryKmh: 300, exitKmh: 100, meanGradientPct: 0, meanVerticalLoadFactor: 1, cornerNumber: 1, ...overrides,
});

describe('braking lessons', () => {
  it('asks to brake earlier downhill and later uphill', () => {
    expect(readZone(shapeWith(-6), zone({ meanGradientPct: -6 })).gt3.effectM).toBeGreaterThan(2);
    expect(readZone(shapeWith(6), zone({ meanGradientPct: 6 })).gt3.effectM).toBeLessThan(-2);
    expect(readZone(shapeWith(0), zone()).gt3.effectM).toBeCloseTo(0, 5);
  });

  it('reads a crest that outweighs a climb', () => {
    const crest = -1 / 300; // 300 m vertical radius, light car on top
    const reading = readZone(shapeWith(2.5, crest), zone({ meanGradientPct: 2.5, meanVerticalLoadFactor: 0.8 }));
    expect(reading).toMatchObject({ slope: 'uphill', vertical: 'crest', twist: 'crest-beats-climb' });
  });

  it('skips zones where a GT3 barely brakes, but never returns an empty list for a track with zones', () => {
    const shape = shapeWith(0);
    const lift = zone({ entryKmh: 290, exitKmh: 250 });
    expect(challengeZones(shape, [lift, zone()])).toHaveLength(1);
    expect(challengeZones(shape, [lift])).toEqual([lift]);
  });

  it('judges attempts against the ideal point', () => {
    const scenario = zoneScenario(shapeWith(0), zone(), CARS.gt3);
    const ideal = judgeAttempt(scenario, 200).idealBrakeM;
    expect(judgeAttempt(scenario, ideal).verdict).toBe('on-target');
    expect(judgeAttempt(scenario, ideal + 30).verdict).toBe('early');
    expect(judgeAttempt(scenario, ideal - 30).verdict).toBe('overshoot');
    expect(judgeAttempt(scenario, ideal + 30).lossSec).toBeGreaterThan(0);
  });

  it('keeps the best attempt: clean beats overshoot, then less time lost', () => {
    const first = mergeBest(undefined, { ok: false, lossSec: 0 });
    expect(first).toEqual({ best: { ok: false, lossSec: 0, attempts: 1 }, improved: false });
    const clean = mergeBest(first.best, { ok: true, lossSec: 0.2 });
    expect(clean).toEqual({ best: { ok: true, lossSec: 0.2, attempts: 2 }, improved: true });
    expect(mergeBest(clean.best, { ok: true, lossSec: 0.5 })).toEqual({ best: { ok: true, lossSec: 0.2, attempts: 3 }, improved: false });
  });
});

describe('verticalExtremes', () => {
  it('finds a crest and a compression, strongest first, and ignores gentle bumps', () => {
    const n = 400; // 2 km at 5 m
    const curvature = Array.from({ length: n }, (_, i) => (i === 100 ? -1 / 400 : i === 300 ? 1 / 800 : i === 200 ? 1 / 20000 : 0));
    const extremes = verticalExtremes({ distanceM: Array.from({ length: n }, (_, i) => i * 5), verticalCurvature: curvature, referenceSpeedKmh: Array.from({ length: n }, () => 250) });
    expect(extremes.map((e) => [e.kind, e.distanceM])).toEqual([['crest', 500], ['compression', 1500]]);
    expect(extremes[0]?.load).toBeLessThan(1);
    expect(extremes[0]?.radiusM).toBeCloseTo(400, 5);
  });
});

describe('verticalExtremes ordering', () => {
  it('keeps a stronger peak even when a weaker one comes first within 250 m', () => {
    const n = 400;
    const curvature = Array.from({ length: n }, (_, i) => (i === 100 ? 1 / 3000 : i === 130 ? 1 / 600 : 0)); // 500 m and 650 m
    const extremes = verticalExtremes({ distanceM: Array.from({ length: n }, (_, i) => i * 5), verticalCurvature: curvature, referenceSpeedKmh: Array.from({ length: n }, () => 250) });
    expect(extremes.map((e) => e.distanceM)).toEqual([650]);
  });
});

describe('course stops (ROADMAP 3.2)', () => {
  // A descending track: elevation matters more the steeper the stretch, so effects differ per zone.
  const steps = Array.from({ length: N }, (_, i) => -Math.min(8, Math.floor(i / 100)));
  const shape: ShapeSource = { stepM: 5, baseAltitudeM: 0, gradientPct: steps, verticalCurvature: Array.from({ length: N }, () => 0), elevationM: Array.from({ length: N }, () => 0) };
  const at = (startM: number, entryKmh = 300, exitKmh = 100): BrakingZone => zone({ startM, endM: startM + 150, entryKmh, exitKmh, meanGradientPct: steps[startM / 5] ?? 0 });

  it('keeps at most 7 exercises, the zones where elevation matters most, in lap order', () => {
    const zones = Array.from({ length: 9 }, (_, i) => at(500 + i * 500));
    const stops = courseStops(shape, zones);
    expect(stops).toHaveLength(7);
    expect(stops.every((stop) => stop.exercise)).toBe(true);
    expect(stops.map((stop) => stop.zone.startM)).toEqual(stops.map((stop) => stop.zone.startM).toSorted((a, b) => a - b));
    expect(stops.map((stop) => stop.zoneIndex)).not.toContain(0); // flattest zone left out
  });
  it('fills up to 5 stops with zones to look at when few are in the challenge', () => {
    const zones = [at(1000), at(2000), at(3000, 290, 240), at(3500, 290, 240), at(4000, 290, 240), at(4500, 290, 250)];
    const stops = courseStops(shape, zones);
    expect(stops).toHaveLength(5);
    expect(stops.filter((stop) => stop.exercise)).toHaveLength(2);
  });
});
