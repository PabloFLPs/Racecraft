// Page model of a track-day session (Not So Stock, ADR 0020): every car's laps with their kind, runs and
// stats, class bests, cars on track over time, the highlights the page leads with, and the weather (ADR 0023).

import { sessionWeather, type SessionWeather, type WeatherSeries } from '../core/weather/session-weather.ts';
import { classBests, entryStats, lapKind, occupancy, runsOf, TRACK_DAY_RULES, type ClassBest, type EntryStats, type LapKind, type TrackDayEntry } from '../core/track-day/session.ts';

/** 2: `weather` (ADR 0023). */
export const TRACK_DAY_SCHEMA_VERSION = 2;

export interface TrackDayMeta {
  readonly slug: string;
  readonly year: number;
  readonly round: number | null;
  readonly eventName: string;
  readonly sessionName: string;
  readonly dateIso: string;
  readonly circuitName: string;
  readonly lengthKm: number;
  readonly organizer: string;
  readonly source: { readonly name: 'MYLAPS Speedhive'; readonly eventUrl: string; readonly sessionUrl: string; readonly software: string | null };
  readonly generatedAtIso: string;
}

export interface TrackDayEntryView extends TrackDayEntry {
  readonly kinds: readonly LapKind[];
  readonly runs: readonly { readonly startS: number; readonly endS: number; readonly bestS: number }[];
  readonly stats: EntryStats;
}

export interface TrackDayHighlights {
  readonly fastest: { readonly key: string; readonly timeS: number; readonly lap: number } | null;
  readonly busiest: { readonly atS: number; readonly cars: number } | null;
  readonly mostLaps: { readonly key: string; readonly laps: number } | null;
  readonly mostConsistent: { readonly key: string; readonly spreadS: number; readonly pushLaps: number } | null;
  readonly biggestGain: { readonly key: string; readonly gainS: number } | null;
}

export interface TrackDayPage {
  readonly schemaVersion: typeof TRACK_DAY_SCHEMA_VERSION;
  readonly meta: TrackDayMeta;
  readonly classes: readonly string[];
  readonly entries: readonly TrackDayEntryView[];
  readonly classBests: readonly ClassBest[];
  readonly occupancy: { readonly fromS: number; readonly stepS: number; readonly counts: readonly number[] };
  readonly highlights: TrackDayHighlights;
  /** Model weather over the session, the first series hour by hour; null when there is none. */
  readonly weather: SessionWeather | null;
  readonly rules: typeof TRACK_DAY_RULES;
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

function pick<T>(items: readonly T[], better: (a: T, b: T) => boolean): T | null {
  let found: T | null = null;
  for (const item of items) if (found === null || better(item, found)) found = item;
  return found;
}

/** `weather`: model series for the session day, the preferred one first (none → no weather section). */
export function buildTrackDayPage(meta: TrackDayMeta, classes: readonly string[], entries: readonly TrackDayEntry[], weather: readonly WeatherSeries[] = []): TrackDayPage {
  const views: TrackDayEntryView[] = entries.map((entry) => {
    const stats = entryStats(entry);
    const bestS = stats.best?.timeS;
    return {
      ...entry,
      kinds: bestS === undefined ? [] : entry.laps.map((lap) => lapKind(lap, bestS)),
      runs: runsOf(entry).map((run) => ({ startS: round3(run.startS), endS: run.endS, bestS: run.bestS })),
      stats: { ...stats, ...(stats.spreadS === null ? {} : { spreadS: round3(stats.spreadS) }), onTrackS: round3(stats.onTrackS), ...(stats.gainS === null ? {} : { gainS: round3(stats.gainS) }) },
    };
  });
  const busy = occupancy(entries);
  const peak = busy.counts.length === 0 ? -1 : busy.counts.indexOf(Math.max(...busy.counts));
  const withBest = views.flatMap((view) => (view.stats.best === null ? [] : [{ key: view.key, timeS: view.stats.best.timeS, lap: view.stats.best.lap }]));
  const consistent = views.flatMap((view) => (view.stats.spreadS === null ? [] : [{ key: view.key, spreadS: view.stats.spreadS, pushLaps: view.stats.pushLaps }]));
  const runs = views.flatMap((view) => view.runs);
  const [primary, ...others] = weather;
  const window = runs.length === 0 ? null : { fromS: Math.min(...runs.map((run) => run.startS)), toS: Math.max(...runs.map((run) => run.endS)) };
  const gains = views.flatMap((view) => (view.stats.gainS === null || view.stats.gainS <= 0 ? [] : [{ key: view.key, gainS: view.stats.gainS }]));
  return {
    schemaVersion: TRACK_DAY_SCHEMA_VERSION,
    meta,
    classes,
    entries: views,
    classBests: classBests(entries, classes),
    occupancy: busy,
    highlights: {
      fastest: pick(withBest, (a, b) => a.timeS < b.timeS),
      busiest: peak < 0 ? null : { atS: busy.fromS + peak * busy.stepS, cars: busy.counts[peak] ?? 0 },
      mostLaps: pick(views.filter((view) => view.stats.timedLaps > 0).map((view) => ({ key: view.key, laps: view.stats.timedLaps })), (a, b) => a.laps > b.laps),
      mostConsistent: pick(consistent, (a, b) => a.spreadS < b.spreadS),
      biggestGain: pick(gains, (a, b) => a.gainS > b.gainS),
    },
    weather: primary === undefined || window === null ? null : sessionWeather(primary, others, window.fromS, window.toS),
    rules: TRACK_DAY_RULES,
  };
}
