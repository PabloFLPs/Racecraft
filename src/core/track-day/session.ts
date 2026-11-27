// Track-day sessions (Not So Stock Challenge, ADR 0020): an open session where each car goes out in
// several runs and every lap is timed at the line. No positions on track, no sectors, no pit-lane flag:
// a car that stops in the pits shows a lap many minutes long. Everything here is read from lap times
// and the time of day each lap ended.

export interface TrackDayLap {
  readonly lap: number;
  /** When the lap ended, seconds since local midnight. */
  readonly clockS: number;
  readonly timeS: number;
  /** Average lap speed as published (km/h), null when absent. */
  readonly speedKmh: number | null;
}

export interface TrackDayEntry {
  /** Unique within the session (the published position): one name can run two cars. */
  readonly key: string;
  readonly number: string;
  readonly name: string;
  readonly carClass: string;
  readonly position: number;
  readonly classPosition: number;
  readonly laps: readonly TrackDayLap[];
}

export type LapKind = 'push' | 'steady' | 'pit';

/** Thresholds against the car's own best lap (proposed, docs/methods.md). */
export const TRACK_DAY_RULES = {
  /** Longer than this × best: the lap includes a stop (pits, paddock, red flag). */
  pitFactor: 1.5,
  /** Up to this × best: a push lap. Between the two: a steady lap (out-lap, traffic, cooling). */
  pushFactor: 1.05,
  /** Time on track assumed for a lap that includes a stop (its out-lap), × best. */
  outLapFactor: 1.25,
  /** Fewest push laps for a spread to mean something. */
  minPushForSpread: 4,
} as const;

export function bestLap(entry: TrackDayEntry): TrackDayLap | null {
  let best: TrackDayLap | null = null;
  for (const lap of entry.laps) if (best === null || lap.timeS < best.timeS) best = lap;
  return best;
}

export function lapKind(lap: TrackDayLap, bestS: number, rules: typeof TRACK_DAY_RULES = TRACK_DAY_RULES): LapKind {
  if (lap.timeS > bestS * rules.pitFactor) return 'pit';
  return lap.timeS <= bestS * rules.pushFactor ? 'push' : 'steady';
}

export interface Run {
  /** Clock (s) the car went out, estimated for the first lap after a stop. */
  readonly startS: number;
  readonly endS: number;
  readonly laps: readonly TrackDayLap[];
  readonly bestS: number;
}

/**
 * A car's runs: consecutive laps on track. A lap that includes a stop opens a new run; only its last
 * part (an out-lap, estimated as outLapFactor × best) counts as time on track.
 */
export function runsOf(entry: TrackDayEntry, rules: typeof TRACK_DAY_RULES = TRACK_DAY_RULES): Run[] {
  const best = bestLap(entry);
  if (best === null) return [];
  const runs: Run[] = [];
  let current: TrackDayLap[] = [];
  let startS = 0;
  const close = (): void => {
    const last = current.at(-1);
    if (last !== undefined) runs.push({ startS, endS: last.clockS, laps: current, bestS: Math.min(...current.map((lap) => lap.timeS)) });
    current = [];
  };
  for (const lap of entry.laps) {
    const pit = lapKind(lap, best.timeS, rules) === 'pit';
    if (pit || current.length === 0) {
      close();
      startS = lap.clockS - (pit ? Math.min(lap.timeS, best.timeS * rules.outLapFactor) : lap.timeS);
    }
    current.push(lap);
  }
  close();
  return runs;
}

export interface EntryStats {
  readonly key: string;
  readonly best: TrackDayLap | null;
  /** Laps without a stop. */
  readonly timedLaps: number;
  readonly pushLaps: number;
  /** Median push lap (s), null without push laps. */
  readonly pushMedianS: number | null;
  /** Standard deviation of push laps (s), null under minPushForSpread. */
  readonly spreadS: number | null;
  readonly runs: number;
  readonly onTrackS: number;
  /** Best of the first run minus the session best (s, ≥ 0); null with one run. */
  readonly gainS: number | null;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] as number) : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

function deviation(values: readonly number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
}

export function entryStats(entry: TrackDayEntry, rules: typeof TRACK_DAY_RULES = TRACK_DAY_RULES): EntryStats {
  const best = bestLap(entry);
  if (best === null) return { key: entry.key, best: null, timedLaps: 0, pushLaps: 0, pushMedianS: null, spreadS: null, runs: 0, onTrackS: 0, gainS: null };
  const kinds = entry.laps.map((lap) => lapKind(lap, best.timeS, rules));
  const push = entry.laps.filter((_, index) => kinds[index] === 'push').map((lap) => lap.timeS);
  const runs = runsOf(entry, rules);
  const first = runs[0];
  return {
    key: entry.key,
    best,
    timedLaps: kinds.filter((kind) => kind !== 'pit').length,
    pushLaps: push.length,
    pushMedianS: push.length === 0 ? null : median(push),
    spreadS: push.length >= rules.minPushForSpread ? deviation(push) : null,
    runs: runs.length,
    onTrackS: runs.reduce((sum, run) => sum + (run.endS - run.startS), 0),
    gainS: runs.length < 2 || first === undefined ? null : first.bestS - best.timeS,
  };
}

/** Cars on track at each step (s) of the session window, from every car's runs. */
export function occupancy(entries: readonly TrackDayEntry[], stepS = 60, rules: typeof TRACK_DAY_RULES = TRACK_DAY_RULES): { readonly fromS: number; readonly stepS: number; readonly counts: readonly number[] } {
  const runs = entries.flatMap((entry) => runsOf(entry, rules));
  if (runs.length === 0) return { fromS: 0, stepS, counts: [] };
  const fromS = Math.floor(Math.min(...runs.map((run) => run.startS)) / stepS) * stepS;
  const toS = Math.max(...runs.map((run) => run.endS));
  const counts: number[] = [];
  for (let t = fromS; t <= toS; t += stepS) counts.push(runs.filter((run) => run.startS <= t && t < run.endS).length);
  return { fromS, stepS, counts };
}

export interface ClassBest {
  readonly carClass: string;
  readonly entries: number;
  /** Fastest entry of the class (null when nobody set a lap). */
  readonly fastest: { readonly key: string; readonly timeS: number } | null;
}

export function classBests(entries: readonly TrackDayEntry[], classes: readonly string[]): ClassBest[] {
  return classes.map((carClass) => {
    const members = entries.filter((entry) => entry.carClass === carClass);
    let fastest: ClassBest['fastest'] = null;
    for (const entry of members) {
      const best = bestLap(entry);
      if (best !== null && (fastest === null || best.timeS < fastest.timeS)) fastest = { key: entry.key, timeS: best.timeS };
    }
    return { carClass, entries: members.length, fastest };
  });
}
