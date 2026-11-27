// Traffic cost (ROADMAP 2.14, proposed): how much slower a driver lapped when close behind another car
// than in clear air, within the same stint. Per stint, an ordinary least-squares fit
//   lap time = a + b · lap + c · inTraffic
// keeps tyre wear and fuel burn (the b term) out of c, the cost per lap. Only green, dry laps that are not
// lap 1, a pit in-lap or out-lap, the lap after a neutralisation, or over 7 % slower than the stint's median.
// "In traffic": under 1.0 s behind the car ahead at the start of the lap; "clear": over 2.0 s behind, or leading. Laps in between are left out.
// Dirty air, a train of cars, blue flags and defending all mix into "traffic": the page says so.

import { median } from './analysis.ts';
import type { Debrief } from './types.ts';

export const TRAFFIC_RULES = {
  trafficBelowSec: 1.0,
  clearAboveSec: 2.0,
  /** Each stint needs this many laps in both groups to count. */
  minLapsPerGroup: 3,
  /** Laps slower than this × the stint's median are left out: a restart behind the safety car that the
   * timing does not flag (Italy 2026, after the red flag) is not traffic. Traffic itself costs under 3 %. */
  outlierRatio: 1.07,
} as const;

export interface TrafficRow {
  readonly driver: string;
  /** Seconds per lap slower in traffic than in clear air (weighted over the stints used). */
  readonly costSec: number;
  readonly trafficLaps: number;
  readonly clearLaps: number;
  readonly stints: number;
}

type TrafficInput = Pick<Debrief, 'positionsByLap' | 'gapsToLeader' | 'lapTimes' | 'stints' | 'neutralisedLaps' | 'pitStops' | 'rainByLap'>;

/** Gap (s) to the car one place ahead at the end of `lap`; null when unknown, +Infinity for the leader. */
export function gapAhead(input: Pick<Debrief, 'positionsByLap' | 'gapsToLeader'>, driver: string, lap: number): number | null {
  const position = input.positionsByLap[driver]?.[lap - 1] ?? null;
  const own = input.gapsToLeader[driver]?.[lap - 1] ?? null;
  if (position === null || own === null) return null;
  if (position === 1) return Number.POSITIVE_INFINITY;
  for (const [other, positions] of Object.entries(input.positionsByLap)) {
    if (positions[lap - 1] === position - 1) {
      const theirs = input.gapsToLeader[other]?.[lap - 1] ?? null;
      return theirs === null ? null : own - theirs;
    }
  }
  return null;
}

/** 3×3 determinant (Cramer's rule). */
function det3(m: readonly (readonly number[])[]): number {
  const [a, b, c] = m as [readonly number[], readonly number[], readonly number[]];
  return (a[0] ?? 0) * ((b[1] ?? 0) * (c[2] ?? 0) - (b[2] ?? 0) * (c[1] ?? 0)) - (a[1] ?? 0) * ((b[0] ?? 0) * (c[2] ?? 0) - (b[2] ?? 0) * (c[0] ?? 0)) + (a[2] ?? 0) * ((b[0] ?? 0) * (c[1] ?? 0) - (b[1] ?? 0) * (c[0] ?? 0));
}

/** Least squares for y = a + b·x + c·t; returns c, or null when the system is singular. */
function trafficCoefficient(rows: readonly { readonly x: number; readonly t: number; readonly y: number }[]): number | null {
  // Normal equations, 3×3, solved by Cramer's rule.
  let n = 0, sx = 0, st = 0, sxx = 0, sxt = 0, stt = 0, sy = 0, sxy = 0, sty = 0;
  for (const { x, t, y } of rows) { n++; sx += x; st += t; sxx += x * x; sxt += x * t; stt += t * t; sy += y; sxy += x * y; sty += t * y; }
  const matrix = [[n, sx, st], [sx, sxx, sxt], [st, sxt, stt]];
  const det = det3(matrix);
  if (Math.abs(det) < 1e-9) return null;
  return det3([[n, sx, sy], [sx, sxx, sxy], [st, sxt, sty]]) / det;
}

export function trafficCost(input: TrafficInput, rules: typeof TRAFFIC_RULES = TRAFFIC_RULES): TrafficRow[] {
  const neutral = new Set(input.neutralisedLaps.flatMap(({ lap }) => [lap, lap + 1]));
  const rows: TrafficRow[] = [];
  for (const [driver, stints] of Object.entries(input.stints)) {
    const times = new Map((input.lapTimes[driver] ?? []).map((lap) => [lap.lap, lap.timeSec]));
    const pitLaps = new Set(input.pitStops.filter((stop) => stop.driver === driver).flatMap((stop) => [stop.inLap, stop.inLap + 1]));
    let weighted = 0, weights = 0, trafficLaps = 0, clearLaps = 0, used = 0;
    for (const stint of stints) {
      const candidates: { x: number; t: number; y: number }[] = [];
      for (let lap = Math.max(2, stint.fromLap); lap <= stint.toLap; lap++) {
        const time = times.get(lap) ?? null;
        if (time === null || neutral.has(lap) || pitLaps.has(lap) || input.rainByLap[lap - 1] === true) continue;
        const gap = gapAhead(input, driver, lap - 1);
        if (gap === null || (gap >= rules.trafficBelowSec && gap <= rules.clearAboveSec)) continue;
        candidates.push({ x: lap, t: gap < rules.trafficBelowSec ? 1 : 0, y: time });
      }
      const typical = median(candidates.map((row) => row.y)) ?? Number.POSITIVE_INFINITY;
      const sample = candidates.filter((row) => row.y <= typical * rules.outlierRatio);
      const inTraffic = sample.filter((row) => row.t === 1).length;
      const clear = sample.length - inTraffic;
      if (inTraffic < rules.minLapsPerGroup || clear < rules.minLapsPerGroup) continue;
      const cost = trafficCoefficient(sample);
      if (cost === null) continue;
      // Harmonic weight: a stint counts as much as its smaller group allows.
      const weight = (inTraffic * clear) / (inTraffic + clear);
      weighted += cost * weight;
      weights += weight;
      trafficLaps += inTraffic;
      clearLaps += clear;
      used++;
    }
    if (used > 0) rows.push({ driver, costSec: Math.round((weighted / weights) * 1000) / 1000, trafficLaps, clearLaps, stints: used });
  }
  return rows.sort((a, b) => b.costSec - a.costSec);
}
