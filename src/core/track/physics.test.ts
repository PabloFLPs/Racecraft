import assert from 'node:assert/strict';
import { describe, expect, it } from 'vitest';
import { airDensityAt, brakingDistance, CARS, corneringLimit, deceleration, F1_ERS, GRAVITY, idealBrakePoint, realisticTerms, simulateApproach, verticalLoad, type CarModel } from './physics.ts';

// A car with no aero, so the analytic answer is (v1² - v2²) / (2·μ·g).
const brick: CarModel = { massKg: 1000, mu: 1, liftAreaM2: 0, dragAreaM2: 0, entryFactor: 1, exitFactor: 1 };

describe('deceleration', () => {
  it('equals μ·g on flat ground without aero', () => {
    assert.ok(Math.abs(deceleration(30, 0, 0, brick) - GRAVITY) < 1e-9);
  });
  it('is lower downhill and higher uphill', () => {
    assert.ok(deceleration(30, -0.1, 0, brick) < GRAVITY);
    assert.ok(deceleration(30, 0.1, 0, brick) > GRAVITY);
  });
  it('drops over a crest and rises in a compression', () => {
    assert.ok(deceleration(60, 0, -1 / 1000, brick) < deceleration(60, 0, 0, brick));
    assert.ok(deceleration(60, 0, 1 / 1000, brick) > deceleration(60, 0, 0, brick));
  });
  it('grows with speed when there is downforce', () => {
    assert.ok(deceleration(80, 0, 0, CARS.f1) > deceleration(40, 0, 0, CARS.f1));
  });
});

describe('brakingDistance', () => {
  it('matches the analytic formula for a car without aero', () => {
    const expected = ((100 / 3.6) ** 2 - (50 / 3.6) ** 2) / (2 * GRAVITY);
    assert.ok(Math.abs(brakingDistance(100, 50, 0, 0, brick) - expected) < 0.05);
  });
  it('is longer downhill, and the effect is smaller for high-downforce cars', () => {
    const relative = (car: CarModel) => brakingDistance(200, 90, -0.1, 0, car) / brakingDistance(200, 90, 0, 0, car) - 1;
    assert.ok(relative(CARS.road) > relative(CARS.gt3));
    assert.ok(relative(CARS.gt3) > relative(CARS.f1));
    assert.ok(relative(CARS.f1) > 0);
  });
  it('returns 0 when no braking is needed', () => {
    assert.equal(brakingDistance(100, 120, 0, 0, brick), 0);
  });
});

describe('verticalLoad', () => {
  it('is 1 on flat ground and follows 1 + v²κ/g', () => {
    assert.equal(verticalLoad(200, 0), 1);
    const speed = 200 / 3.6;
    assert.ok(Math.abs(verticalLoad(200, -1 / 800) - (1 - (speed * speed) / 800 / GRAVITY)) < 1e-12);
  });
});

describe('approach simulation', () => {
  const flat = { car: CARS.gt3, entryKmh: 240, targetKmh: 100, approachM: 400, gradientAt: () => 0, curvatureAt: () => 0 };
  const downhill = { ...flat, gradientAt: () => -0.08 };

  it('reaches the target exactly when braking at the ideal point', () => {
    const ideal = idealBrakePoint(flat);
    assert.ok(Math.abs(simulateApproach(flat, ideal).apexKmh - 100) < 0.5);
    assert.ok(simulateApproach(flat, ideal - 10).apexKmh > 105, 'braking 10 m later must overshoot');
  });
  it('agrees with brakingDistance on a flat track', () => {
    assert.ok(Math.abs(idealBrakePoint(flat) - brakingDistance(240, 100, 0, 0, CARS.gt3)) < 1);
  });
  it('asks for an earlier braking point downhill', () => {
    assert.ok(idealBrakePoint(downhill) > idealBrakePoint(flat) + 2);
    assert.ok(Math.abs(idealBrakePoint(downhill, true) - idealBrakePoint(flat)) < 0.5, 'flatTrack flag must ignore the slope');
  });
  it('braking early costs time', () => {
    const ideal = idealBrakePoint(flat);
    assert.ok(simulateApproach(flat, ideal + 30).timeSec > simulateApproach(flat, ideal).timeSec);
  });
});

describe('airDensityAt', () => {
  it('matches standard values at sea level, Interlagos and Mexico City', () => {
    assert.ok(Math.abs(airDensityAt(0) - 1.225) < 1e-9);
    assert.ok(Math.abs(airDensityAt(760) - 1.12) < 0.01);
    assert.ok(Math.abs(airDensityAt(2240) - 0.94) < 0.02);
  });
  it('thin air means longer braking for a downforce car', () => {
    assert.ok(brakingDistance(300, 100, 0, 0, CARS.f1, airDensityAt(2240)) > brakingDistance(300, 100, 0, 0, CARS.f1, airDensityAt(0)));
  });
});

describe('corneringLimit', () => {
  const base = { radiusM: 100, mu: 1.7, massKg: 768, liftAreaM2: 0, airDensity: 1.225 };

  it('without downforce is the textbook v = √(μ g r)', () => {
    const limit = corneringLimit(base);
    expect(limit.kind).toBe('grip-limited');
    if (limit.kind === 'grip-limited') {
      expect(limit.speedMs).toBeCloseTo(Math.sqrt(1.7 * GRAVITY * 100), 9);
      expect(limit.lateralG).toBeCloseTo(1.7, 9);
    }
  });

  it('downforce raises the limit, more in faster (wider) corners', () => {
    const gain = (radiusM: number): number => {
      const withAero = corneringLimit({ ...base, radiusM, liftAreaM2: 4.5 });
      const without = corneringLimit({ ...base, radiusM });
      if (withAero.kind !== 'grip-limited' || without.kind !== 'grip-limited') throw new Error('expected grip-limited');
      return withAero.speedMs / without.speedMs;
    };
    expect(gain(30)).toBeGreaterThan(1);
    expect(gain(150)).toBeGreaterThan(gain(30));
  });

  it('satisfies the force balance it solves', () => {
    const input = { ...base, radiusM: 120, liftAreaM2: 4.5 };
    const limit = corneringLimit(input);
    if (limit.kind !== 'grip-limited') throw new Error('expected grip-limited');
    const v = limit.speedMs;
    expect((input.massKg * v * v) / input.radiusM).toBeCloseTo(input.mu * (input.massKg * GRAVITY + 0.5 * input.airDensity * input.liftAreaM2 * v * v), 6);
  });

  it('reports no grip limit when the denominator reaches zero, with the critical radius', () => {
    const critical = (2 * 768) / (1.7 * 1.225 * 4.5);
    expect(corneringLimit({ ...base, radiusM: critical + 1, liftAreaM2: 4.5 })).toEqual({ kind: 'no-grip-limit', criticalRadiusM: critical });
    expect(corneringLimit({ ...base, radiusM: critical - 1, liftAreaM2: 4.5 }).kind).toBe('grip-limited');
  });

  it('refuses impossible inputs instead of returning NaN', () => {
    expect(() => corneringLimit({ ...base, radiusM: 0 })).toThrow(RangeError);
    expect(() => corneringLimit({ ...base, mu: -1 })).toThrow(RangeError);
  });
});

describe('realistic terms (ROADMAP 3.3)', () => {
  const flat = { car: CARS.f1, entryKmh: 300, targetKmh: 100, approachM: 420, gradientAt: () => 0, curvatureAt: () => 0 };
  it('trail braking moves the braking point earlier than the simple model', () => {
    const simple = idealBrakePoint(flat);
    const trailing = idealBrakePoint({ ...flat, realistic: realisticTerms('gt3') });
    expect(trailing).toBeGreaterThan(simple + 5);
  });
  it('the simple model is unchanged when the terms are off', () => {
    expect(idealBrakePoint({ ...flat, realistic: null })).toBeCloseTo(idealBrakePoint(flat), 6);
    expect(simulateApproach(flat, 150).recoveredJ).toBeNull();
  });
  it('the F1 car recovers energy under braking, capped by the MGU-K power', () => {
    const scenario = { ...flat, realistic: realisticTerms('f1') };
    const run = simulateApproach(scenario, idealBrakePoint(scenario));
    expect(run.recoveredJ).toBeGreaterThan(100_000);
    // Never more than 350 kW for the whole run.
    expect(run.recoveredJ ?? 0).toBeLessThanOrEqual(F1_ERS.maxPowerW * run.timeSec);
    expect(simulateApproach({ ...flat, car: CARS.gt3, realistic: realisticTerms('gt3') }, 150).recoveredJ).toBeNull();
  });
});
