// Ghost duel: two laps replayed against the same clock (time since each lap started), placed along
// the lap by distance. Pure: the island and the tests run exactly this.

/** Distance reached at elapsed time t, from a lap's elapsed time on a distance grid (non-decreasing). */
export function distanceAtTime(distanceM: readonly number[], timeSec: readonly number[], t: number): number {
  const count = Math.min(distanceM.length, timeSec.length);
  if (count === 0) return 0;
  if (t <= (timeSec[0] ?? 0)) return distanceM[0] ?? 0;
  if (t >= (timeSec[count - 1] ?? 0)) return distanceM[count - 1] ?? 0;
  // Binary search for the first grid point reached after t.
  let low = 0;
  let high = count - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((timeSec[middle] ?? 0) < t) low = middle;
    else high = middle;
  }
  const t0 = timeSec[low] ?? 0, t1 = timeSec[high] ?? 0;
  const d0 = distanceM[low] ?? 0, d1 = distanceM[high] ?? 0;
  return t1 <= t0 ? d1 : d0 + ((t - t0) / (t1 - t0)) * (d1 - d0);
}

/** Elapsed time at distance d (linear between grid points, clamped to the lap). */
export function timeAtDistance(distanceM: readonly number[], timeSec: readonly number[], d: number): number {
  const count = Math.min(distanceM.length, timeSec.length);
  if (count === 0) return 0;
  const stepM = count > 1 ? (distanceM[1] ?? 1) - (distanceM[0] ?? 0) : 1;
  const position = Math.min(count - 1, Math.max(0, (d - (distanceM[0] ?? 0)) / (stepM || 1)));
  const low = Math.floor(position);
  const high = Math.min(count - 1, low + 1);
  const share = position - low;
  return (timeSec[low] ?? 0) + ((timeSec[high] ?? 0) - (timeSec[low] ?? 0)) * share;
}

export interface GhostFrame {
  readonly distanceA: number;
  readonly distanceB: number;
  /** Metres A is ahead of B (negative: B ahead). */
  readonly gapM: number;
  /**
   * Seconds A is ahead of B (negative: B ahead): how much later the car behind reaches the point
   * where the car in front is now. Same definition as the duel's delta, read at the leader's position.
   */
  readonly gapSec: number;
}

/** Positions and gap of two laps at elapsed time t. */
export function ghostFrame(distanceM: readonly number[], timeA: readonly number[], timeB: readonly number[], t: number): GhostFrame {
  const distanceA = distanceAtTime(distanceM, timeA, t);
  const distanceB = distanceAtTime(distanceM, timeB, t);
  const gapM = distanceA - distanceB;
  const gapSec = gapM >= 0
    ? timeAtDistance(distanceM, timeB, distanceA) - timeAtDistance(distanceM, timeA, distanceA)
    : -(timeAtDistance(distanceM, timeA, distanceB) - timeAtDistance(distanceM, timeB, distanceB));
  return { distanceA, distanceB, gapM, gapSec };
}

/** Length of the replay: until the slower of the two reaches the end of the shared grid. */
export function ghostDurationSec(timeA: readonly number[], timeB: readonly number[]): number {
  return Math.max(timeA[timeA.length - 1] ?? 0, timeB[timeB.length - 1] ?? 0);
}

/**
 * The gap rounded to what the data supports: car data comes every ~0.24 s, so seconds are shown to
 * 0.1 s and metres to whole metres (docs/data-sources.md, Reliability).
 */
export function roundGap(frame: GhostFrame): { readonly metres: number; readonly seconds: number } {
  return { metres: Math.round(frame.gapM), seconds: Math.round(frame.gapSec * 10) / 10 };
}
