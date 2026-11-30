// Downloads every Stock Car sheet in CHRONON_RACES (laps, results, qualifying, later STJD revisions) (src/pipeline/source/chronon.ts) and the measured track temperatures of those race days into
// .cache/stockcar/<year>/, once each. Run on a machine that reaches chronon.com.br and
// crono.audacetech.com.br (a Mac or CI; the cloud sandboxes cannot):
//   node scripts/fetch-chronon.ts
import { join } from 'node:path';
import { ensureTrackTemperatures } from '../src/pipeline/source/audace-temperatures.ts';
import { CHRONON_RACES, ensureChrononFiles, ensureGridSheets, GRID_URLS, raceFiles } from '../src/pipeline/source/chronon.ts';

const cacheDir = join(import.meta.dirname, '..', '.cache');
const { missing } = await ensureChrononFiles(CHRONON_RACES, cacheDir, false);
const files = new Set(CHRONON_RACES.flatMap(raceFiles));
console.info(`${files.size - missing.length} of ${files.size} file(s) in .cache/stockcar/ (lap sheets, results, qualifying, later revisions)`);
const grids = await ensureGridSheets(CHRONON_RACES, cacheDir, false);
console.info(`${grids.cached} of ${Object.keys(GRID_URLS).length} grid sheet(s) in .cache/stockcar/${grids.missing.length === 0 ? '' : ` (not had: ${grids.missing.join('; ')})`}`);
// Audace Tech's measured track temperatures on race days (ADR 0025 addendum): context, not required.
const temperatures = await ensureTrackTemperatures(CHRONON_RACES.map((race) => race.dateIso), cacheDir, false);
console.info(`${temperatures.cached.size} race day(s) of track temperatures in .cache/track-temps/${temperatures.missing.length === 0 ? '' : ` (not had: ${temperatures.missing.join('; ')})`}`);
if (missing.length > 0) {
  console.error(`${missing.length} missing:\n- ${missing.join('\n- ')}`);
  process.exitCode = 1;
}
