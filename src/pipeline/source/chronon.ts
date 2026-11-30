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
  /** Set when the only published results sheet is a revision by the STJD: the date it was issued. */
  readonly resultsRevisedIso?: string;
  /** The lap-by-lap PDF (VAV), or Chronon's "Laps (CSV)" export of the same table when the PDF is missing. */
  readonly lapSheetUrl: string;
  readonly resultsUrl: string;
  /** The round's final qualifying classification (QF), when the listing links the round's own file. */
  readonly qualifyingUrl?: string;
  /** A later STJD revision of these results, linked from the page; the page keeps the original (Pablo). */
  readonly laterRevisionUrl?: string;
}

const UPLOADS = 'https://www.chronon.com.br/wp-content/uploads';
/** From round 8 the results moved to Audace Tech (Chronon's new name), with new file names. */
const AUDACE = 'http://crono.audacetech.com.br/arquivos/2026';

/**
 * Qualifying (QF) and later-revision links copied from the listings on 2026-11-28. Round 7 has none: its
 * QF link points to round 4's file.
 * Round 1 checked on 2026-11-24; rounds 2–11 on 2026-11-27, each sheet's header (round, circuit, length,
 * date) read against this list. Left out: round 9 (an endurance race in pairs, two drivers per car).
 * Round 6's main race takes its laps from the listing's "Laps (CSV)" link (added 2026-11-28): its lap PDF
 * answers 404 and the PDF link points to round 2's file. The CSV equals the PDF on round 6's sprint.
 */
export const CHRONON_RACES: readonly ChrononRace[] = [
  {
    year: 2026, round: 1, roundSlug: 'curvelo-1', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Circuito dos Cristais, Curvelo', lengthM: 3330,
    dateIso: '2026-03-07', invertedGridPositions: 12,
    lapSheetUrl: `${UPLOADS}/2026/03/SP26_1_P1_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/03/SP26_1_P1_RES.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/03/SP26_1_QF_RES_ALT.pdf`, laterRevisionUrl: `${UPLOADS}/2026/06/Stock-Prova-1-apos-STJD_CURVELO_10_06_26.pdf`,
  },
  {
    year: 2026, round: 1, roundSlug: 'curvelo-1', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Circuito dos Cristais, Curvelo', lengthM: 3330,
    dateIso: '2026-03-08', invertedGridPositions: null,
    lapSheetUrl: `${UPLOADS}/2026/03/SP26_1_P2_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/03/SP26_1_P2_RES.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/03/SP26_1_QF_RES_ALT.pdf`, laterRevisionUrl: `${UPLOADS}/2026/04/SP26_1_P2_ALTV2Stock-Prova-2-apos-STJD.pdf`,
  },
  {
    year: 2026, round: 2, roundSlug: 'cascavel-2', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Zilmar Beux, Cascavel', lengthM: 3058,
    dateIso: '2026-03-28', invertedGridPositions: 12, resultsRevisedIso: '2026-06-10',
    lapSheetUrl: `${UPLOADS}/2026/03/SP26_2_P1_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/06/Stock-Prova-1-apos-STJD_CASCAVEL_10_06_26.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/03/SP26_2_QF_RES.pdf`,
  },
  {
    year: 2026, round: 2, roundSlug: 'cascavel-2', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Zilmar Beux, Cascavel', lengthM: 3058,
    dateIso: '2026-03-29', invertedGridPositions: null, resultsRevisedIso: '2026-06-18',
    lapSheetUrl: `${UPLOADS}/2026/03/SP26_2_P2_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/06/Stock-Prova-2-apos-STJD18_06_2026.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/03/SP26_2_QF_RES.pdf`,
  },
  {
    year: 2026, round: 3, roundSlug: 'interlagos-3', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo José Carlos Pace, Interlagos', lengthM: 4309,
    dateIso: '2026-04-25', invertedGridPositions: 12,
    lapSheetUrl: `${UPLOADS}/2026/04/SP26_3_P1_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/05/SP26_3_P1_RES_ALT_14_05.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/04/SP26_3_QF_RES_ALT.pdf`,
  },
  {
    year: 2026, round: 3, roundSlug: 'interlagos-3', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo José Carlos Pace, Interlagos', lengthM: 4309,
    dateIso: '2026-04-26', invertedGridPositions: null,
    lapSheetUrl: `${UPLOADS}/2026/04/SP26_3_P2_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/05/SP26_3_P2_RES_ALT_14_05.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/04/SP26_3_QF_RES_ALT.pdf`,
  },
  {
    year: 2026, round: 4, roundSlug: 'goiania-4', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Internacional Ayrton Senna, Goiânia', lengthM: 3835,
    dateIso: '2026-05-16', invertedGridPositions: 12,
    lapSheetUrl: `${UPLOADS}/2026/05/SP26_4_P1_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/05/SP26_4_P1_RES_ALT.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/05/SP26_4_QF_RES.pdf`,
  },
  {
    year: 2026, round: 4, roundSlug: 'goiania-4', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Internacional Ayrton Senna, Goiânia', lengthM: 3835,
    dateIso: '2026-05-17', invertedGridPositions: null,
    lapSheetUrl: `${UPLOADS}/2026/05/SP26_4_P2_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/05/SP26_4_P2_RES_ALT.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/05/SP26_4_QF_RES.pdf`,
  },
  {
    year: 2026, round: 5, roundSlug: 'cuiaba-5', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Internacional de Cuiabá, Cuiabá', lengthM: 4450,
    dateIso: '2026-06-19', invertedGridPositions: 12,
    lapSheetUrl: `${UPLOADS}/2026/06/SP26_5_P1_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/06/SP26_5_P1_RES.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/06/SP26_5_QF_RES.pdf`,
  },
  {
    year: 2026, round: 5, roundSlug: 'cuiaba-5', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Internacional de Cuiabá, Cuiabá', lengthM: 4450,
    dateIso: '2026-06-20', invertedGridPositions: null,
    lapSheetUrl: `${UPLOADS}/2026/06/SP26_5_P2_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/06/SP26_5_P2_RES.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/06/SP26_5_QF_RES.pdf`,
  },
  {
    year: 2026, round: 6, roundSlug: 'velocitta-6', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Velocitta (Mogi Guaçu), Velocitta', lengthM: 3443,
    dateIso: '2026-07-25', invertedGridPositions: 12,
    lapSheetUrl: `${UPLOADS}/2026/07/SP26_6_P1_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/07/SP26_6_P1_RES_ALT.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/07/SP26_6_QF_RES.pdf`,
  },
  {
    year: 2026, round: 6, roundSlug: 'velocitta-6', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Velocitta (Mogi Guaçu), Velocitta', lengthM: 3443,
    dateIso: '2026-07-26', invertedGridPositions: null,
    lapSheetUrl: `${UPLOADS}/2026/07/SP26_6_P2_LAPS_CSV.csv`, resultsUrl: `${UPLOADS}/2026/07/SP26_6_P2_RES.pdf`,
    qualifyingUrl: `${UPLOADS}/2026/07/SP26_6_QF_RES.pdf`,
  },
  {
    year: 2026, round: 7, roundSlug: 'santa-cruz-do-sul-7', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Internacional de Santa Cruz do Sul, Santa Cruz do Sul', lengthM: 3530,
    dateIso: '2026-08-08', invertedGridPositions: 12,
    lapSheetUrl: `${UPLOADS}/2026/08/SP26_7_P1_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/08/SP26_7_P1_RES-1.pdf`,
  },
  {
    year: 2026, round: 7, roundSlug: 'santa-cruz-do-sul-7', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Internacional de Santa Cruz do Sul, Santa Cruz do Sul', lengthM: 3530,
    dateIso: '2026-08-09', invertedGridPositions: null,
    lapSheetUrl: `${UPLOADS}/2026/08/SP26_7_P2_VAV.pdf`, resultsUrl: `${UPLOADS}/2026/08/SP26_7_P2_RES.pdf`,
  },
  {
    year: 2026, round: 8, roundSlug: 'curvelo-8', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Circuito dos Cristais, Curvelo', lengthM: 3330,
    dateIso: '2026-09-05', invertedGridPositions: 12,
    lapSheetUrl: `${AUDACE}/8a-sp/Stock_Prova_1_vav.pdf`, resultsUrl: `${AUDACE}/8a-sp/Stock_Prova_1.pdf`,
    qualifyingUrl: `${AUDACE}/8a-sp/Stock_Classificatorio_Geral.pdf`,
  },
  {
    year: 2026, round: 8, roundSlug: 'curvelo-8', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Circuito dos Cristais, Curvelo', lengthM: 3330,
    dateIso: '2026-09-06', invertedGridPositions: null,
    lapSheetUrl: `${AUDACE}/8a-sp/SP26_8_P2_VAV.pdf`, resultsUrl: `${AUDACE}/8a-sp/SP26_8_P2_RES_ALT.pdf`,
    qualifyingUrl: `${AUDACE}/8a-sp/Stock_Classificatorio_Geral.pdf`,
  },
  {
    year: 2026, round: 10, roundSlug: 'cascavel-10', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Zilmar Beux, Cascavel', lengthM: 3058,
    dateIso: '2026-10-17', invertedGridPositions: 12,
    lapSheetUrl: `${AUDACE}/10a-sp/SP26_10_P1_VAV.pdf`, resultsUrl: `${AUDACE}/10a-sp/SP26_10_P1_RES_ALT.pdf`,
    qualifyingUrl: `${AUDACE}/10a-sp/SP26_10_QF_RES.pdf`,
  },
  {
    year: 2026, round: 10, roundSlug: 'cascavel-10', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Zilmar Beux, Cascavel', lengthM: 3058,
    dateIso: '2026-10-18', invertedGridPositions: null,
    lapSheetUrl: `${AUDACE}/10a-sp/SP26_10_P2_VAV.pdf`, resultsUrl: `${AUDACE}/10a-sp/RESULTADO_-_2a_CORRIDA.pdf`,
    qualifyingUrl: `${AUDACE}/10a-sp/SP26_10_QF_RES.pdf`,
  },
  {
    year: 2026, round: 11, roundSlug: 'velopark-11', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Fueltech Velopark (Nova Santa Rita), Velopark', lengthM: 2278,
    dateIso: '2026-11-14', invertedGridPositions: 12,
    lapSheetUrl: `${AUDACE}/11a-sp/SP26_11_P1_VAV.pdf`, resultsUrl: `${AUDACE}/11a-sp/SP26_11_P1_RES_ALT.pdf`,
    qualifyingUrl: `${AUDACE}/11a-sp/SP26_11_QF_RES.pdf`,
  },
  {
    year: 2026, round: 11, roundSlug: 'velopark-11', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Fueltech Velopark (Nova Santa Rita), Velopark', lengthM: 2278,
    dateIso: '2026-11-15', invertedGridPositions: null,
    lapSheetUrl: `${AUDACE}/11a-sp/SP26_11_P2_VAV.pdf`, resultsUrl: `${AUDACE}/11a-sp/SP26_11_P2_RES_ALT.pdf`,
    qualifyingUrl: `${AUDACE}/11a-sp/SP26_11_QF_RES.pdf`,
  },
];

const AUDACE_FILES = 'http://crono.audacetech.com.br/arquivos';
/**
 * Official starting grids (GRID PDFs), as linked from the listings on 2026-11-29, only where the link is
 * the round's own file. Left out: round 2 race 2, round 4 race 1 and round 5 race 1 (their links point to
 * 2025 files) and round 7 race 1 (its "Grid" link is the results sheet). Audace Tech's `?v=` cache-busting
 * parameter is dropped. Optional: a missing grid is a warning; the start column then stays the lap chart's.
 */
export const GRID_URLS: Readonly<Record<string, string>> = {
  'curvelo-1/corrida-1': `${UPLOADS}/2026/03/SP26_1_P1_GRID_ALT.pdf`,
  'curvelo-1/corrida-2': `${UPLOADS}/2026/03/SP26_1_P2_GRID.pdf`,
  'cascavel-2/corrida-1': `${UPLOADS}/2026/03/SP26_2_P1_GRID.pdf`,
  'interlagos-3/corrida-1': `${UPLOADS}/2026/04/SP26_3_P1_GRID_ALT.pdf`,
  'interlagos-3/corrida-2': `${UPLOADS}/2026/04/SP26_3_P2_GRID_ALT.pdf`,
  'goiania-4/corrida-2': `${UPLOADS}/2026/05/SP26_4_P2_GRID-1.pdf`,
  'cuiaba-5/corrida-2': `${UPLOADS}/2026/06/SP26_5_P2_GRID.pdf`,
  'velocitta-6/corrida-1': `${UPLOADS}/2026/07/SP26_6_P1_GRID.pdf`,
  'velocitta-6/corrida-2': `${UPLOADS}/2026/07/SP26_6_P2_GRID.pdf`,
  'santa-cruz-do-sul-7/corrida-2': `${AUDACE_FILES}/wp-content/uploads/2026/08/SP26_7_P2_GRID.pdf`,
  'curvelo-8/corrida-1': `${AUDACE_FILES}/2026/8a-sp/Stock_Grid_1.pdf`,
  'curvelo-8/corrida-2': `${AUDACE_FILES}/2026/8a-sp/Stock_Grid_2.pdf`,
  'cascavel-10/corrida-1': `${AUDACE_FILES}/2026/10a-sp/SDP26_10_P1_GRID.pdf`,
  'cascavel-10/corrida-2': `${AUDACE_FILES}/2026/10a-sp/SP26_10_P2_GRID.pdf`,
  'velopark-11/corrida-1': `${AUDACE_FILES}/2026/11a-sp/sp26_11_p1_grid_Alt.pdf`,
  'velopark-11/corrida-2': `${AUDACE_FILES}/2026/11a-sp/SP26_11_P2_GRID_ALTII.pdf`,
};
export const gridUrl = (race: ChrononRace): string | null => GRID_URLS[`${race.roundSlug}/${race.raceSlug}`] ?? null;

/** Downloads the grid sheets that are not cached yet; what can't be had is returned as warnings. */
export async function ensureGridSheets(races: readonly ChrononRace[], cacheDir: string, offline: boolean): Promise<{ readonly cached: number; readonly missing: readonly string[] }> {
  const missing: string[] = [];
  let cached = 0;
  for (const race of races) {
    const url = gridUrl(race);
    if (url === null) continue;
    const path = chrononCachePath(cacheDir, race.year, url);
    if (await exists(path)) {
      cached += 1;
      continue;
    }
    if (offline) {
      missing.push(`${fileName(url)}: grid not cached (offline)`);
      continue;
    }
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!response.ok) throw new DataSourceError(`HTTP ${response.status}`, url, response.status);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!looksRight(url, bytes)) throw new DataSourceError('Not a PDF', url);
      await mkdir(join(cacheDir, 'stockcar', String(race.year)), { recursive: true });
      await writeFile(path, bytes);
      cached += 1;
    } catch (error: unknown) {
      if (!(error instanceof DataSourceError) && !(error instanceof TypeError)) throw error;
      missing.push(`${fileName(url)}: ${error.message} (${url})`);
    }
  }
  return { cached, missing };
}

/** Where a circuit is, for weather and track temperature (ADR 0025 addendum). */
export interface CircuitPlace {
  readonly latitude: number;
  readonly longitude: number;
  readonly timezone: string;
  /** The circuit's own fitted asphalt absorptivity, where measured days allowed a fit. */
  readonly asphaltAbsorptivity?: number;
}

/**
 * Circuit centres by round slug without its number. Curvelo: the full layout's centreline (places.ts);
 * the others: OpenStreetMap (Nominatim) objects for each autódromo, looked up on 2026-11-29. The weather
 * model's grid is 9 km, so a few hundred metres do not matter.
 */
export const STOCK_CAR_PLACES: Readonly<Record<string, CircuitPlace>> = {
  curvelo: { latitude: -18.8058, longitude: -44.408, timezone: 'America/Sao_Paulo', asphaltAbsorptivity: 0.9 },
  cascavel: { latitude: -24.9815, longitude: -53.3813, timezone: 'America/Sao_Paulo' },
  interlagos: { latitude: -23.7018, longitude: -46.6969, timezone: 'America/Sao_Paulo' },
  goiania: { latitude: -16.7186, longitude: -49.1924, timezone: 'America/Sao_Paulo' },
  cuiaba: { latitude: -15.4522, longitude: -56.0828, timezone: 'America/Cuiaba' },
  velocitta: { latitude: -22.2889, longitude: -46.8483, timezone: 'America/Sao_Paulo' },
  'santa-cruz-do-sul': { latitude: -29.8003, longitude: -52.4364, timezone: 'America/Sao_Paulo' },
  velopark: { latitude: -29.8245, longitude: -51.3226, timezone: 'America/Sao_Paulo' },
};
export const racePlace = (race: ChrononRace): CircuitPlace | null => STOCK_CAR_PLACES[race.roundSlug.replace(/-\d+$/, '')] ?? null;

export const USER_AGENT = 'Racecraft/0 (non-commercial fan project; one download per file; https://github.com/PabloFLPs)';

export const fileName = (url: string): string => url.slice(url.lastIndexOf('/') + 1);
export const chrononCachePath = (cacheDir: string, year: number, url: string): string => join(cacheDir, 'stockcar', String(year), fileName(url));

export const isCsv = (url: string): boolean => url.toLowerCase().endsWith('.csv');
/** A PDF starts with %PDF-; a laps CSV with its "Time of Day" header. */
const looksRight = (url: string, bytes: Uint8Array): boolean =>
  isCsv(url) ? new TextDecoder().decode(bytes.slice(0, 40)).replace(/^\uFEFF/, '').startsWith('"Time of Day"') : bytes.length >= 5 && new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-';

const exists = (path: string): Promise<boolean> => access(path).then(() => true, () => false);

/** Every file a race needs: lap sheet, results, and the optional qualifying and later-revision sheets. */
export const raceFiles = (race: ChrononRace): string[] => [race.lapSheetUrl, race.resultsUrl, ...(race.qualifyingUrl === undefined ? [] : [race.qualifyingUrl]), ...(race.laterRevisionUrl === undefined ? [] : [race.laterRevisionUrl])];

/** Whether all of a race's files are in the cache (a race with one missing is skipped and reported, not the whole season). */
export async function raceCached(race: ChrononRace, cacheDir: string): Promise<boolean> {
  for (const url of raceFiles(race)) if (!(await exists(chrononCachePath(cacheDir, race.year, url)))) return false;
  return true;
}

/**
 * Makes sure every file of `races` is in the cache. Returns the files that are still missing (offline,
 * or the download failed) so the caller can report them; never retries in a loop.
 */
export async function ensureChrononFiles(races: readonly ChrononRace[], cacheDir: string, offline: boolean): Promise<{ readonly missing: readonly string[] }> {
  const missing: string[] = [];
  for (const race of races) {
    for (const url of raceFiles(race)) {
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
        if (!looksRight(url, bytes)) throw new DataSourceError(isCsv(url) ? 'Not a laps CSV' : 'Not a PDF', url);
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

