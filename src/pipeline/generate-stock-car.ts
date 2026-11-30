// Stock Car experiment wiring (ADR 0016, 0017): Chronon's two PDFs per race (or the laps CSV and the results PDF) → TimingRaceInput →
// Debrief, on every `npm run data`. Parse problems throw ChrononParseError (reported
// by the CLI); lap counts that differ between the sheets are kept in the dataset, not hidden.

import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildTimingDebrief } from '../application/build-timing-debrief.ts';
import type { Debrief, SeriesNote } from '../core/race/types.ts';
import { type ChrononLapSheet, type ChrononResult, joinAnnouncementLines, lapCountMismatches, parseAnnouncements, parseLapChart, parseLapSheet, parseQualifying, parseResults, readTextItems, toQualifyingRows, toTimingSession } from './adapters/chronon-pdf.ts';
import { parseLapsCsv } from './adapters/chronon-csv.ts';
import { parseTrackTemperatureCsv } from './adapters/audace-temperatures.ts';
import { readOpenMeteoDay } from './adapters/open-meteo.ts';
import { chrononCachePath, type ChrononRace, isCsv, racePlace } from './source/chronon.ts';
import { trackTemperatureCachePath } from './source/audace-temperatures.ts';
import { DataSourceError } from './source/client.ts';
import { openMeteoDay, WEATHER_MODELS } from './source/open-meteo.ts';
import { raceConditions, type RaceConditions } from '../core/weather/race-conditions.ts';
import type { WeatherSeries } from '../core/weather/session-weather.ts';

export const CHRONON_CREDIT = 'Chronon (cronometragem oficial da Stock Car Pro Series)';

/** data/experiments/stock-car/<year>/<round-slug>/<race-slug>.json — read by src/content.config.ts. */
export const stockCarDatasetPath = (dataDir: string, race: ChrononRace): string =>
  join(dataDir, 'experiments', 'stock-car', String(race.year), race.roundSlug, `${race.raceSlug}.json`);

/**
 * One team order for a whole round, so a team has the same colour on both race pages: teams in the
 * order of their best car in the main race, then any team that only ran the sprint.
 */
export async function roundTeamOrder(races: readonly ChrononRace[], cacheDir: string): Promise<string[]> {
  const ordered = [...races].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'main' ? -1 : 1));
  const teams: string[] = [];
  for (const race of ordered) {
    for (const row of parseResults(await readTextItems(chrononCachePath(cacheDir, race.year, race.resultsUrl)))) {
      if (row.team !== null && !teams.includes(row.team)) teams.push(row.team);
    }
  }
  return teams;
}

const place = (row: ChrononResult | undefined): number | null => (row === undefined || !row.classified ? null : row.position);

/** Cars a later revision moved down or out of the classification (the rest only moved up behind them). */
export function droppedInRevision(original: readonly ChrononResult[], revised: readonly ChrononResult[]): { readonly driver: string; readonly from: number | null; readonly to: number | null }[] {
  return original.flatMap((row) => {
    const from = place(row), to = place(revised.find((other) => other.carNumber === row.carNumber));
    return from !== null && (to === null || to > from) ? [{ driver: row.carNumber, from, to }] : [];
  });
}

/** Local time of day the race ran: the first car's start of lap 1 to the last crossing; null without times. */
export function raceWindow(sheet: ChrononLapSheet): { readonly fromS: number; readonly toS: number } | null {
  const starts = sheet.cars.flatMap((car) => {
    const first = car.laps[0];
    return first?.timeOfDaySec == null || first.lapTimeSec == null ? [] : [first.timeOfDaySec - first.lapTimeSec];
  });
  const ends = sheet.cars.flatMap((car) => car.laps.flatMap((lap) => (lap.timeOfDaySec == null ? [] : [lap.timeOfDaySec])));
  return starts.length === 0 || ends.length === 0 ? null : { fromS: Math.round(Math.min(...starts)), toS: Math.round(Math.max(...ends)) };
}

const dayBefore = (dateIso: string): string => new Date(Date.parse(`${dateIso}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const exists = (path: string): Promise<boolean> => access(path).then(() => true, () => false);

export interface ConditionsOptions {
  readonly offline: boolean;
  readonly warn: (message: string) => void;
}

/**
 * Weather (Open-Meteo, the race day and the day before) and track temperature (Audace Tech's readings,
 * when cached; Racecraft's estimate) over the race. Anything that can't be had is left out and reported.
 */
export async function stockCarConditions(race: ChrononRace, sheet: ChrononLapSheet, cacheDir: string, options: ConditionsOptions): Promise<RaceConditions | null> {
  const circuit = racePlace(race);
  const window = raceWindow(sheet);
  if (circuit === null || window === null) return null;
  const label = `${race.year} ${race.roundSlug}/${race.raceSlug}`;
  const series: WeatherSeries[] = [];
  for (const { model, gridKm } of WEATHER_MODELS) {
    try {
      series.push(readOpenMeteoDay(await openMeteoDay(cacheDir, circuit, race.dateIso, model, options.offline), model, gridKm, race.dateIso));
    } catch (error: unknown) {
      if (!(error instanceof DataSourceError)) throw error;
      options.warn(`weather ${model} for stock-car ${label} left out: ${error.message}`);
    }
  }
  let previousDay: WeatherSeries | null = null;
  const preferred = WEATHER_MODELS[0];
  const before = dayBefore(race.dateIso);
  try {
    previousDay = readOpenMeteoDay(await openMeteoDay(cacheDir, circuit, before, preferred.model, options.offline), preferred.model, preferred.gridKm, before);
  } catch (error: unknown) {
    if (!(error instanceof DataSourceError)) throw error;
    options.warn(`weather ${preferred.model} for the day before stock-car ${label} left out (no track estimate): ${error.message}`);
  }
  const csvPath = trackTemperatureCachePath(cacheDir, race.dateIso);
  const readings = (await exists(csvPath)) ? parseTrackTemperatureCsv(await readFile(csvPath, 'utf8'), csvPath) : null;
  const conditions = raceConditions({
    ...window,
    series,
    previousDay,
    readings,
    model: circuit.asphaltAbsorptivity === undefined ? {} : { absorptivity: circuit.asphaltAbsorptivity },
  });
  return conditions.weather === null && conditions.trackMeasured === null && conditions.trackEstimated === null ? null : conditions;
}

export async function generateStockCarDebrief(race: ChrononRace, cacheDir: string, generatedAt: Date, teamOrder?: readonly string[], conditionsOptions?: ConditionsOptions): Promise<Debrief> {
  const lapPath = chrononCachePath(cacheDir, race.year, race.lapSheetUrl);
  const fromCsv = isCsv(race.lapSheetUrl);
  // The CSV export has the same lap table as the PDF but no lap chart (ADR 0017 addendum 2026-11-28 (2)).
  const lapItems = fromCsv ? null : await readTextItems(lapPath);
  const sheet = lapItems === null ? parseLapsCsv(await readFile(lapPath, 'utf8')) : parseLapSheet(lapItems);
  const resultItems = await readTextItems(chrononCachePath(cacheDir, race.year, race.resultsUrl));
  const results = parseResults(resultItems);
  const chart = lapItems === null ? null : parseLapChart(lapItems);
  const names = new Map(sheet.cars.map((car) => [car.carNumber, car.name]));
  const codes = [...new Set([...results.map((row) => row.carNumber), ...sheet.cars.map((car) => car.carNumber)])];
  const notes: SeriesNote[] = [
    ...(race.invertedGridPositions === null ? [] : [{ code: 'inverted-grid', positions: race.invertedGridPositions } as const]),
    ...(race.resultsRevisedIso === undefined ? [] : [{ code: 'results-revised', issuedIso: race.resultsRevisedIso } as const]),
    ...(fromCsv ? [{ code: 'laps-from-csv' } as const] : []),
    ...(race.laterRevisionUrl === undefined ? [] : [{ code: 'results-revised-later', url: race.laterRevisionUrl, dropped: droppedInRevision(results, parseResults(await readTextItems(chrononCachePath(cacheDir, race.year, race.laterRevisionUrl)))) } as const]),
  ];
  const conditions = conditionsOptions === undefined ? null : await stockCarConditions(race, sheet, cacheDir, conditionsOptions);
  const qualifying = race.qualifyingUrl === undefined ? null : toQualifyingRows(parseQualifying(await readTextItems(chrononCachePath(cacheDir, race.year, race.qualifyingUrl))));
  return buildTimingDebrief({
    series: 'stock-car',
    year: race.year,
    round: race.round,
    kind: race.kind,
    eventName: `${race.round}ª Etapa Stock Car Pro Series`,
    circuitName: race.circuitName,
    dateIso: race.dateIso,
    source: CHRONON_CREDIT,
    entries: codes.map((code) => {
      const result = results.find((row) => row.carNumber === code);
      return { code, name: result?.driver ?? names.get(code) ?? code, team: result?.team ?? null };
    }),
    results: results.map((row) => ({ code: row.carNumber, position: row.position, laps: row.laps, totalTimeSec: row.totalTimeSec, pitStops: row.pitStops, classified: row.classified, disqualified: row.disqualified })),
    session: toTimingSession(sheet),
    startOrder: chart?.byLap[0] ?? null,
    notes,
    qualifying,
    conditions,
    lapCountMismatches: lapCountMismatches(sheet, results).map((row) => ({ driver: row.carNumber, lapSheet: row.lapSheet, results: row.results })),
    ...(teamOrder === undefined ? {} : { teamOrder }),
    stewardsNotes: joinAnnouncementLines(parseAnnouncements(resultItems)),
  }, generatedAt);
}
