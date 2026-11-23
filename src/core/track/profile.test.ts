import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { buildProfile, derivativeCircular, implausibleTraceReason, interpolate, rejectOutlierLaps, rotate, smoothCircular, verticalLoadFactor, type LapTrace } from './profile.ts';

describe('helpers', () => {
  it('interpolates linearly and clamps at the ends', () => {
    assert.equal(interpolate([0, 10], [0, 100], 2.5), 25);
    assert.equal(interpolate([0, 10], [0, 100], -5), 0);
    assert.equal(interpolate([0, 10], [0, 100], 50), 100);
  });
  it('keeps a constant signal constant when smoothing', () => {
    assert.ok(smoothCircular([5, 5, 5, 5, 5, 5, 5, 5], 10, 5).every((value) => Math.abs(value - 5) < 1e-12));
  });
  it('differentiates a ramp on the interior', () => {
    const ramp = [0, 1, 2, 3, 4, 5];
    assert.equal(derivativeCircular(ramp, 1)[2], 1);
  });
  it('rotates 90 degrees counter-clockwise', () => {
    const [x, y] = rotate(1, 0, 90);
    assert.ok(Math.abs(x) < 1e-12 && Math.abs(y - 1) < 1e-12);
  });
  it('computes the vertical load factor', () => {
    assert.equal(verticalLoadFactor(100, 0), 1);
    assert.ok(verticalLoadFactor(250, 0.001) > 1.4);
  });
});

/** A circular 2 km track with one 20 m hill (cosine bump), sampled every 4 m like real telemetry. */
function syntheticLap(label: string, noise: number): LapTrace {
  const length = 2000;
  const radius = length / (2 * Math.PI);
  const distanceM: number[] = [];
  for (let d = 0; d <= length; d += 4) distanceM.push(d);
  const height = (d: number) => 700 + (d > 500 && d < 1300 ? 10 * (1 - Math.cos(((d - 500) / 800) * 2 * Math.PI)) : 0);
  return {
    label,
    relativeDistance: distanceM.map((d) => d / length),
    distanceM,
    xM: distanceM.map((d) => radius * Math.cos(d / radius)),
    yM: distanceM.map((d) => radius * Math.sin(d / radius)),
    zM: distanceM.map((d, i) => height(d) + (i % 2 === 0 ? noise : -noise)),
    // Braking from 200 to 120 km/h between 400 and 480 m, then back up to 200.
    speedKmh: distanceM.map((d) => (d >= 400 && d <= 480 ? 200 - (d - 400) : d > 480 && d < 600 ? 120 + ((d - 480) * 80) / 120 : 200)),
    brake: distanceM.map((d) => d >= 400 && d < 480),
  };
}

describe('buildProfile', () => {
  const profile = buildProfile([syntheticLap('A', 0.2), syntheticLap('B', -0.2)], [{ number: 1, distanceM: 500 }], 0);

  it('recovers the hill height despite noise', () => {
    assert.ok(Math.abs(profile.summary.elevationRangeM - 20) < 1.5, `range ${profile.summary.elevationRangeM}`);
  });
  it('finds the climb before the descent', () => {
    const at = (d: number) => profile.gradientPct[Math.round(d / profile.stepM)]!;
    assert.ok(at(700) > 0, 'climbing at 700 m');
    assert.ok(at(1100) < 0, 'descending at 1100 m');
  });
  it('reports a crest at the top and compressions at the bottom', () => {
    const load = (d: number) => verticalLoadFactor(200, profile.verticalCurvature[Math.round(d / profile.stepM)]!);
    assert.ok(load(900) < 1, 'crest at the summit');
    assert.ok(load(520) > 1, 'compression where the climb starts');
  });
  it('summarises the braking zone and links it to the corner', () => {
    assert.equal(profile.brakingZones.length, 1);
    assert.equal(profile.brakingZones[0]!.cornerNumber, 1);
    assert.ok(profile.brakingZones[0]!.entryKmh - profile.brakingZones[0]!.exitKmh > 50);
  });
  it('ignores brake taps that do not shed speed', () => {
    const tap = (label: string): LapTrace => ({ ...syntheticLap(label, 0), speedKmh: syntheticLap(label, 0).speedKmh.map(() => 200) });
    assert.equal(buildProfile([tap('A'), tap('B')], [], 0).brakingZones.length, 0);
  });
});

describe('rejectOutlierLaps', () => {
  it('drops a lap whose GPS height is off by metres', () => {
    const good = (offset: number) => Array.from({ length: 50 }, (_, i) => 700 + Math.sin(i / 5) * 10 + offset);
    const corrupt = Array.from({ length: 50 }, (_, i) => 700 + (i % 7) * 6);
    const { kept, rejected } = rejectOutlierLaps([good(0), good(0.2), corrupt, good(-0.1)]);
    assert.deepEqual(rejected, [2]);
    assert.deepEqual(kept, [0, 1, 3]);
  });
  it('keeps everything when there is no majority', () => {
    assert.deepEqual(rejectOutlierLaps([[1, 2], [5, 9]]).rejected, []);
  });
  it('excludes the corrupt lap from the profile', () => {
    const noisy: LapTrace = { ...syntheticLap('BAD', 0), zM: syntheticLap('BAD', 0).zM.map((z, i) => z + (i % 3) * 8) };
    const profile = buildProfile([syntheticLap('A', 0.1), syntheticLap('B', -0.1), noisy, syntheticLap('C', 0)], [], 0);
    assert.deepEqual(profile.lapsRejected, ['BAD']);
    assert.ok(profile.lapToLapElevationStdM < 0.5);
  });
});

describe('implausibleTraceReason', () => {
  it('accepts a clean lap and rejects GPS glitches or a broken distance channel', () => {
    const lap = syntheticLap('A', 0);
    assert.equal(implausibleTraceReason(lap, 2000), null);
    const glitch: LapTrace = { ...lap, zM: lap.zM.map((z, i) => (i === 100 ? z + 15 : z)) };
    assert.match(implausibleTraceReason(glitch, 2000) ?? '', /height jumps/);
    assert.match(implausibleTraceReason(lap, 2300) ?? '', /lap length/);
  });
});
