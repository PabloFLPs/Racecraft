import { describe, expect, it } from 'vitest';
import { classBests, entryStats, lapKind, occupancy, runsOf, type TrackDayEntry, type TrackDayLap } from './session.ts';

const lap = (n: number, clock: string, time: number): TrackDayLap => {
  const [h, m, s] = clock.split(':').map(Number) as [number, number, number];
  return { lap: n, clockS: h * 3600 + m * 60 + s, timeS: time, speedKmh: null };
};

// Shaped like car #555 of the 2024 session: a run, a stop, another run.
const car: TrackDayEntry = {
  key: '5', number: '555', name: 'A', carClass: 'RWD-T', position: 5, classPosition: 4,
  laps: [
    lap(1, '09:04:00', 136), lap(2, '09:06:05', 125), lap(3, '09:08:07', 122), lap(4, '09:10:10', 123), lap(5, '09:12:12', 122),
    lap(6, '10:39:24', 3802), lap(7, '10:41:28', 124), lap(8, '10:43:31', 121), lap(9, '10:45:34', 123),
  ],
};

describe('track-day laps', () => {
  it('splits push, steady and stop laps against the car’s own best', () => {
    expect([136, 125, 3802, 121].map((time) => lapKind(lap(0, '00:00:00', time), 121))).toEqual(['steady', 'push', 'pit', 'push']);
  });

  it('a lap with a stop opens a new run; only its out-lap counts as time on track', () => {
    const runs = runsOf(car);
    expect(runs).toHaveLength(2);
    expect(runs[0]?.startS).toBe(9 * 3600 + 4 * 60 - 136);
    expect(runs[1]?.startS).toBeCloseTo(10 * 3600 + 39 * 60 + 24 - 121 * 1.25, 6);
    expect(runs.map((run) => run.bestS)).toEqual([122, 121]);
  });

  it('stats: timed and push laps, median, spread, runs and the gain from the first run', () => {
    const stats = entryStats(car);
    expect(stats.best?.timeS).toBe(121);
    expect(stats.timedLaps).toBe(8);
    expect(stats.pushLaps).toBe(7);
    expect(stats.pushMedianS).toBe(123);
    expect(stats.spreadS).toBeGreaterThan(1);
    expect(stats.runs).toBe(2);
    expect(stats.gainS).toBe(1);
  });

  it('a car without laps has empty stats', () => {
    const stats = entryStats({ ...car, key: 'x', laps: [] });
    expect([stats.best, stats.timedLaps, stats.runs, stats.gainS]).toEqual([null, 0, 0, null]);
  });

  it('occupancy counts cars on track minute by minute', () => {
    const other: TrackDayEntry = { ...car, key: '6', laps: [lap(1, '09:06:00', 130), lap(2, '09:08:10', 130)] };
    const { counts, fromS } = occupancy([car, other]);
    const at = (clock: string): number => counts[Math.floor((lap(0, clock, 0).clockS - fromS) / 60)] ?? -1;
    expect(at('09:05:00')).toBe(2);
    expect(at('09:30:00')).toBe(0);
  });

  it('class bests: fastest entry per class, null for a class without laps', () => {
    const fwd: TrackDayEntry = { ...car, key: '9', carClass: 'FWD', laps: [] };
    expect(classBests([car, fwd], ['RWD-T', 'FWD'])).toEqual([
      { carClass: 'RWD-T', entries: 1, fastest: { key: '5', timeS: 121 } },
      { carClass: 'FWD', entries: 1, fastest: null },
    ]);
  });
});
