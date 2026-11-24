// Stock Car experiment wiring (ADR 0016, 0017): Chronon's two PDFs per race → TimingRaceInput →
// Debrief. Built only with RACECRAFT_EXPERIMENTS=1. Parse problems throw ChrononParseError (reported
// by the CLI); lap counts that differ between the sheets are kept in the dataset, not hidden.

import { join } from 'node:path';
import { buildTimingDebrief } from '../application/build-timing-debrief.ts';
import type { Debrief, SeriesNote } from '../core/race/types.ts';
import { lapCountMismatches, parseLapChart, parseLapSheet, parseResults, readTextItems, toTimingSession } from './adapters/chronon-pdf.ts';
import { chrononCachePath, type ChrononRace } from './source/chronon.ts';

export const CHRONON_CREDIT = 'Chronon (cronometragem oficial da Stock Car Pro Series)';

/** data/experiments/stock-car/<year>/<round-slug>/<race-slug>.json — read by src/content.config.ts. */
export const stockCarDatasetPath = (dataDir: string, race: ChrononRace): string =>
  join(dataDir, 'experiments', 'stock-car', String(race.year), race.roundSlug, `${race.raceSlug}.json`);

export async function generateStockCarDebrief(race: ChrononRace, cacheDir: string, generatedAt: Date): Promise<Debrief> {
  const lapItems = await readTextItems(chrononCachePath(cacheDir, race.year, race.lapSheetUrl));
  const sheet = parseLapSheet(lapItems);
  const results = parseResults(await readTextItems(chrononCachePath(cacheDir, race.year, race.resultsUrl)));
  const chart = parseLapChart(lapItems);
  const names = new Map(sheet.cars.map((car) => [car.carNumber, car.name]));
  const codes = [...new Set([...results.map((row) => row.carNumber), ...sheet.cars.map((car) => car.carNumber)])];
  const notes: SeriesNote[] = race.invertedGridPositions === null ? [] : [{ code: 'inverted-grid', positions: race.invertedGridPositions }];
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
    results: results.map((row) => ({ code: row.carNumber, position: row.position, laps: row.laps, totalTimeSec: row.totalTimeSec, pitStops: row.pitStops, classified: row.classified })),
    session: toTimingSession(sheet),
    startOrder: chart?.byLap[0] ?? null,
    notes,
    lapCountMismatches: lapCountMismatches(sheet, results).map((row) => ({ driver: row.carNumber, lapSheet: row.lapSheet, results: row.results })),
  }, generatedAt);
}
