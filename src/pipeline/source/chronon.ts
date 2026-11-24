// Chronon timing PDFs for the Stock Car experiments (ADR 0017). A fixed list of known files, each
// downloaded once into .cache/stockcar/<year>/ with a User-Agent that names the project: no crawling,
// no guessed URLs. The PDFs are never committed or served; only derived numbers are published.

import { access, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DataSourceError } from './client.ts';

export interface ChrononRace {
  readonly year: number;
  /** Round number in the season and the slug used in URLs (`curvelo-1`). */
  readonly round: number;
  readonly roundSlug: string;
  /** `corrida-1` (sprint) / `corrida-2` (main race). */
  readonly raceSlug: string;
  readonly kind: 'sprint' | 'main';
  readonly circuitName: string;
  readonly lengthM: number;
  readonly dateIso: string;
  /** Sprint grid: the top N of qualifying reversed (2026 sporting regulation, Art. 8.2). */
  readonly invertedGridPositions: number | null;
  readonly lapSheetUrl: string;
  readonly resultsUrl: string;
}

const UPLOADS = 'https://www.chronon.com.br/wp-content/uploads';

/** Checked to exist on 2026-11-24 (IMPLEMENTATION-CONTEXT). Round 8 is not listed: its files were not found. */
export const CHRONON_RACES: readonly ChrononRace[] = [
  {
    year: 2026, round: 1, roundSlug: 'curvelo-1', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Circuito dos Cristais, Curvelo', lengthM: 3330,
    dateIso: '2026-03-07', invertedGridPositions: 12,
    lapSheetUrl: `${UPLOADS}/2026/03/SP26_1_P1_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/03/SP26_1_P1_RES.pdf`,
  },
  {
    year: 2026, round: 1, roundSlug: 'curvelo-1', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Circuito dos Cristais, Curvelo', lengthM: 3330,
    dateIso: '2026-03-08', invertedGridPositions: null,
    lapSheetUrl: `${UPLOADS}/2026/03/SP26_1_P2_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/03/SP26_1_P2_RES.pdf`,
  },
];

export const USER_AGENT = 'Racecraft/0 (non-commercial fan project; one download per file; https://github.com/PabloFLPs)';

export const fileName = (url: string): string => url.slice(url.lastIndexOf('/') + 1);
export const chrononCachePath = (cacheDir: string, year: number, url: string): string => join(cacheDir, 'stockcar', String(year), fileName(url));

const exists = (path: string): Promise<boolean> => access(path).then(() => true, () => false);

/**
 * Makes sure every file of `races` is in the cache. Returns the files that are still missing (offline,
 * or the download failed) so the caller can report them; never retries in a loop.
 */
export async function ensureChrononFiles(races: readonly ChrononRace[], cacheDir: string, offline: boolean): Promise<{ readonly missing: readonly string[] }> {
  const missing: string[] = [];
  for (const race of races) {
    for (const url of [race.lapSheetUrl, race.resultsUrl]) {
      const path = chrononCachePath(cacheDir, race.year, url);
      if (await exists(path)) continue;
      if (offline) {
        missing.push(`${fileName(url)}: not in ${path} (offline). Download it once from ${url}`);
        continue;
      }
      try {
        const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
        if (!response.ok) throw new DataSourceError(`HTTP ${response.status}`, url, response.status);
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length < 5 || new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') throw new DataSourceError('Not a PDF', url);
        await mkdir(join(cacheDir, 'stockcar', String(race.year)), { recursive: true });
        await writeFile(path, bytes);
      } catch (error: unknown) {
        // Reported to the run's failures (data/report.json), never swallowed.
        missing.push(`${fileName(url)}: ${error instanceof Error ? error.message : String(error)} (${url})`);
      }
    }
  }
  return { missing };
}

export const experimentsEnabled = (env: Readonly<Record<string, string | undefined>>): boolean => env['RACECRAFT_EXPERIMENTS'] === '1';
