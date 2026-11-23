import { describe, expect, it } from 'vitest';
import { CAR_BODY, CAR_DETAIL, CAR_LENGTH, CAR_WIDTH, polygonsToPath } from './car-shape.ts';

describe('car shape', () => {
  const points = [...CAR_BODY, ...CAR_DETAIL].flat();

  it('fits its declared box, nose at +x', () => {
    expect(Math.max(...points.map(([x]) => x)) - Math.min(...points.map(([x]) => x))).toBe(CAR_LENGTH);
    expect(Math.max(...points.map(([, y]) => y)) - Math.min(...points.map(([, y]) => y))).toBe(CAR_WIDTH);
    // The nose (front-most body point) is narrow; the rear wing is at the back.
    const front = CAR_BODY[0]!.filter(([x]) => x === 50);
    expect(front.every(([, y]) => Math.abs(y) < 3)).toBe(true);
  });

  it('is left-right symmetric', () => {
    const key = ([x, y]: readonly [number, number]): string => `${x},${y}`;
    const all = new Set(points.map(key));
    points.forEach(([x, y]) => expect(all.has(key([x, -y]))).toBe(true));
  });

  it('writes SVG paths with y flipped', () => {
    expect(polygonsToPath([[[0, 1], [2, -3]]])).toBe('M0 -1L2 3Z');
  });
});
