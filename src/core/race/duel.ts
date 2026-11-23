// Telemetry duel: any two drivers' fastest laps on the shared grid of a TelemetrySet.

import type { Corner, DriverLapTrace } from './types.ts';

export interface DuelSegment {
  /** Seconds B loses (+) or gains (−) to A over the window. */
  readonly sec: number;
  readonly atM: number;
  readonly corner: number | null;
}

export interface DuelComparison {
  /** timeB − timeA at each grid point (s): + = B behind. */
  readonly deltaSec: readonly number[];
  readonly finalDeltaSec: number;
  /** Where B loses the most over a `windowM` stretch; null when nothing meaningful (< 0.02 s). */
  readonly biggestLoss: DuelSegment | null;
  readonly biggestGain: DuelSegment | null;
  readonly topSpeedA: number;
  readonly topSpeedB: number;
}

export const DUEL_WINDOW_M = 300;
const MEANINGFUL_SEC = 0.02;

export function nearestCorner(corners: readonly Corner[], distanceM: number): number | null {
  let best: Corner | null = null;
  for (const corner of corners) if (best === null || Math.abs(corner.distanceM - distanceM) < Math.abs(best.distanceM - distanceM)) best = corner;
  return best?.number ?? null;
}

export function compareLaps(distanceM: readonly number[], stepM: number, a: DriverLapTrace, b: DriverLapTrace, corners: readonly Corner[]): DuelComparison {
  const deltaSec = distanceM.map((_, i) => Math.round(((b.timeSec[i] ?? 0) - (a.timeSec[i] ?? 0)) * 1000) / 1000);
  const window = Math.max(1, Math.round(DUEL_WINDOW_M / stepM));
  let loss = { sec: 0, atM: 0 };
  let gain = { sec: 0, atM: 0 };
  for (let i = 0; i + window < deltaSec.length; i++) {
    const change = (deltaSec[i + window] ?? 0) - (deltaSec[i] ?? 0);
    const atM = distanceM[i + Math.floor(window / 2)] ?? 0;
    if (change > loss.sec) loss = { sec: change, atM };
    if (change < gain.sec) gain = { sec: change, atM };
  }
  const segment = (value: { sec: number; atM: number }): DuelSegment | null =>
    Math.abs(value.sec) < MEANINGFUL_SEC ? null : { sec: Math.round(value.sec * 1000) / 1000, atM: value.atM, corner: nearestCorner(corners, value.atM) };
  return {
    deltaSec,
    finalDeltaSec: deltaSec[deltaSec.length - 1] ?? 0,
    biggestLoss: segment(loss),
    biggestGain: segment(gain),
    topSpeedA: Math.max(...a.speedKmh),
    topSpeedB: Math.max(...b.speedKmh),
  };
}

/** Contiguous stretches where `isOn(i)` holds, as [startIndex, endIndex] pairs (inclusive). */
export function runsOf(length: number, isOn: (index: number) => boolean): [number, number][] {
  const runs: [number, number][] = [];
  let start: number | null = null;
  for (let i = 0; i <= length; i++) {
    const on = i < length && isOn(i);
    if (on && start === null) start = i;
    if (!on && start !== null) {
      runs.push([start, i - 1]);
      start = null;
    }
  }
  return runs;
}

/** Braking stretches from the compact "0101" brake string of a DriverLapTrace. */
export function brakeRuns(bits: string): [number, number][] {
  return runsOf(bits.length, (i) => bits[i] === '1');
}
