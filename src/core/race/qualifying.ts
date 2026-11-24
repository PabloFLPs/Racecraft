// Qualifying order (ROADMAP 2.1, Pablo: "qualifying position", not the starting grid: grid penalties
// are not in the public data). Pure: works on the qualifying session's laps.

export type QualifyingSegment = 'Q1' | 'Q2' | 'Q3';

/** One qualifying lap as the pipeline reads it; `segment` comes from the feed's session part. */
export interface QualifyingLap {
  readonly driver: string;
  readonly segment: QualifyingSegment | null;
  readonly timeSec: number | null;
  readonly deleted: boolean;
}

export interface QualifyingRow {
  readonly driver: string;
  readonly position: number;
  /** Last segment the driver took part in. */
  readonly segment: QualifyingSegment;
  /** Best valid time in that segment; null = no valid time there (ranked last in the segment). */
  readonly bestSec: number | null;
}

const RANK: Readonly<Record<QualifyingSegment, number>> = { Q3: 0, Q2: 1, Q1: 2 };

/**
 * Drivers who reached Q3 first (by their best Q3 time), then those out in Q2 (best Q2 time), then
 * Q1. A deleted lap never counts. Without a valid time in their last segment a driver goes to the
 * end of that segment, in code order so the result is stable. Returns [] when no lap has a segment.
 */
export function qualifyingOrder(laps: readonly QualifyingLap[], entrants: readonly string[] = []): QualifyingRow[] {
  const reached = new Map<string, QualifyingSegment>();
  // Race entrants with no qualifying lap in the feed (did not take part) rank last, in Q1, without a time.
  if (laps.some((lap) => lap.segment !== null)) for (const driver of entrants) reached.set(driver, 'Q1');
  for (const lap of laps) {
    if (lap.segment === null) continue;
    const current = reached.get(lap.driver);
    if (current === undefined || RANK[lap.segment] <= RANK[current]) reached.set(lap.driver, lap.segment);
  }
  const rows = [...reached].map(([driver, segment]) => {
    const times = laps
      .filter((lap) => lap.driver === driver && lap.segment === segment && !lap.deleted && lap.timeSec !== null)
      .map((lap) => lap.timeSec as number);
    return { driver, segment, bestSec: times.length === 0 ? null : Math.min(...times) };
  });
  rows.sort((a, b) =>
    RANK[a.segment] - RANK[b.segment]
    || (a.bestSec ?? Infinity) - (b.bestSec ?? Infinity)
    || a.driver.localeCompare(b.driver));
  return rows.map((row, index) => ({ ...row, position: index + 1 }));
}

/**
 * Places gained from the qualifying position to the finish (+ = gained). null for a retirement, or a
 * driver missing from qualifying. Not "from the grid": penalties and pit-lane starts are not known.
 */
export function gainedFromQualifying(row: { readonly driver: string; readonly finalPosition: number; readonly status: string }, order: readonly QualifyingRow[]): number | null {
  const qualified = order.find((entry) => entry.driver === row.driver);
  if (qualified === undefined || row.status === 'DNF') return null;
  return qualified.position - row.finalPosition;
}
