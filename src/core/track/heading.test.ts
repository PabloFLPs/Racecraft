import { describe, expect, it } from 'vitest';
import { easeAngleRad, headingsRad, shortestTurnRad } from './heading.ts';

const circle = (count: number): { xs: number[]; ys: number[] } => {
  const angles = Array.from({ length: count }, (_, i) => (i / count) * 2 * Math.PI);
  return { xs: angles.map(Math.cos), ys: angles.map(Math.sin) };
};

describe('headingsRad', () => {
  it('points along a straight line', () => {
    expect(headingsRad([0, 1, 2, 3], [0, 0, 0, 0], 1, false)).toEqual([0, 0, 0, 0]);
    expect(headingsRad([0, 0, 0], [0, 1, 2], 1, false).every((h) => Math.abs(h - Math.PI / 2) < 1e-12)).toBe(true);
  });

  it('is tangent on a counter-clockwise lap, wrapping at the start line', () => {
    const { xs, ys } = circle(72);
    const headings = headingsRad(xs, ys, 2);
    // At angle a on the unit circle, the tangent (counter-clockwise) points to a + 90°.
    [0, 18, 36, 71].forEach((i) => {
      const expected = (i / 72) * 2 * Math.PI + Math.PI / 2;
      expect(Math.abs(shortestTurnRad(headings[i] ?? 0, expected))).toBeLessThan(1e-9);
    });
  });

  it('keeps the previous heading when the car does not move', () => {
    expect(headingsRad([0, 1, 1, 1, 1], [0, 0, 0, 0, 0], 1, false)).toEqual([0, 0, 0, 0, 0]);
  });

  it('handles empty and single-point paths', () => {
    expect(headingsRad([], [])).toEqual([]);
    expect(headingsRad([5], [5])).toEqual([0]);
  });
});

describe('shortestTurnRad', () => {
  it('turns the short way across ±180°', () => {
    expect(shortestTurnRad(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 12);
    expect(shortestTurnRad(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2, 12);
    expect(shortestTurnRad(0, 3 * Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(shortestTurnRad(1, 1)).toBe(0);
  });
});

describe('easeAngleRad', () => {
  it('moves part of the way, frame-rate independent', () => {
    const oneStep = easeAngleRad(0, 1, 0.1);
    const twoSteps = easeAngleRad(easeAngleRad(0, 1, 0.05), 1, 0.05);
    expect(oneStep).toBeGreaterThan(0);
    expect(oneStep).toBeLessThan(1);
    expect(twoSteps).toBeCloseTo(oneStep, 12);
  });

  it('reaches the target eventually and never overshoots', () => {
    expect(easeAngleRad(0, 1, 10)).toBeCloseTo(1, 9);
    expect(easeAngleRad(0, 1, -1)).toBe(0);
  });
});
