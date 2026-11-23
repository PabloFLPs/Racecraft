import { describe, expect, it } from 'vitest';
import { distanceAtTime, ghostDurationSec, ghostFrame, roundGap, timeAtDistance } from './ghost.ts';

// 1,000 m on a 10 m grid. A runs at 50 m/s (20 s), B at 40 m/s (25 s).
const grid = Array.from({ length: 101 }, (_, i) => i * 10);
const timeA = grid.map((d) => d / 50);
const timeB = grid.map((d) => d / 40);

describe('distanceAtTime / timeAtDistance', () => {
  it('invert each other and clamp to the lap', () => {
    expect(distanceAtTime(grid, timeA, 10)).toBeCloseTo(500, 9);
    expect(distanceAtTime(grid, timeA, 10.1)).toBeCloseTo(505, 9);
    expect(timeAtDistance(grid, timeA, 505)).toBeCloseTo(10.1, 9);
    expect(distanceAtTime(grid, timeA, -1)).toBe(0);
    expect(distanceAtTime(grid, timeA, 99)).toBe(1000);
    expect(timeAtDistance(grid, timeA, 5000)).toBe(20);
  });

  it('handles empty laps and a car standing still', () => {
    expect(distanceAtTime([], [], 3)).toBe(0);
    expect(distanceAtTime([0, 10, 20], [0, 1, 1], 1)).toBe(20);
  });
});

describe('ghostFrame', () => {
  it('measures the gap in metres and in seconds at the leader position', () => {
    const frame = ghostFrame(grid, timeA, timeB, 10);
    expect(frame.distanceA).toBeCloseTo(500, 9);
    expect(frame.distanceB).toBeCloseTo(400, 9);
    expect(frame.gapM).toBeCloseTo(100, 9);
    // B reaches 500 m at 12.5 s, 2.5 s after A was there.
    expect(frame.gapSec).toBeCloseTo(2.5, 9);
  });

  it('is antisymmetric when the drivers are swapped', () => {
    const frame = ghostFrame(grid, timeB, timeA, 10);
    expect(frame.gapM).toBeCloseTo(-100, 9);
    expect(frame.gapSec).toBeCloseTo(-2.5, 9);
  });

  it('keeps the finished car at the line while the other is still running', () => {
    const frame = ghostFrame(grid, timeA, timeB, 22);
    expect(frame.distanceA).toBe(1000);
    expect(frame.distanceB).toBeCloseTo(880, 9);
    expect(frame.gapSec).toBeCloseTo(5, 9); // A crossed the line at 20 s, B will at 25 s
  });
});

describe('ghostDurationSec and roundGap', () => {
  it('runs until the slower car finishes', () => {
    expect(ghostDurationSec(timeA, timeB)).toBe(25);
  });
  it('rounds to whole metres and tenths of a second', () => {
    expect(roundGap({ distanceA: 0, distanceB: 0, gapM: 12.6, gapSec: 0.249 })).toEqual({ metres: 13, seconds: 0.2 });
  });
});
