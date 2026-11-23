import { describe, expect, it } from 'vitest';
import { brakeRuns, compareLaps, runsOf } from './duel.ts';
import type { DriverLapTrace } from './types.ts';

const grid = Array.from({ length: 101 }, (_, i) => i * 10); // 1 km
const trace = (secondsPerMetre: (d: number) => number, top = 300): DriverLapTrace => {
  let elapsed = 0;
  const timeSec = grid.map((d, i) => (i === 0 ? 0 : (elapsed += secondsPerMetre(d) * 10)));
  return { lap: 10, lapTimeSec: elapsed, compound: 'MEDIUM', speedKmh: grid.map(() => top), brake: '0'.repeat(grid.length), timeSec };
};

describe('compareLaps', () => {
  it('locates where B loses time, next to the nearest corner', () => {
    const a = trace(() => 0.01);
    const b = trace((d) => (d > 400 && d <= 600 ? 0.0105 : 0.01), 290);
    const duel = compareLaps(grid, 10, a, b, [{ number: 1, distanceM: 120 }, { number: 2, distanceM: 520 }]);
    expect(duel.finalDeltaSec).toBeCloseTo(0.1, 3);
    expect(duel.biggestLoss?.corner).toBe(2);
    expect(duel.biggestGain).toBeNull();
    expect([duel.topSpeedA, duel.topSpeedB]).toEqual([300, 290]);
  });
});

describe('brakeRuns', () => {
  it('turns the compact brake string into index runs', () => {
    expect(brakeRuns('0110001')).toEqual([[1, 2], [6, 6]]);
    expect(brakeRuns('')).toEqual([]);
  });
});

describe('runsOf', () => {
  it('closes a run that reaches the end', () => {
    expect(runsOf(4, (i) => i >= 2)).toEqual([[2, 3]]);
  });
});
