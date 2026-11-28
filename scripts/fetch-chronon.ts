// Downloads every Stock Car sheet in CHRONON_RACES (laps, results, qualifying, later STJD revisions) (src/pipeline/source/chronon.ts) into
// .cache/stockcar/<year>/, once each. Run on a machine that reaches chronon.com.br and
// crono.audacetech.com.br (a Mac or CI; the cloud sandboxes cannot):
//   node scripts/fetch-chronon.ts
import { join } from 'node:path';
import { CHRONON_RACES, ensureChrononFiles } from '../src/pipeline/source/chronon.ts';

const cacheDir = join(import.meta.dirname, '..', '.cache');
const { missing } = await ensureChrononFiles(CHRONON_RACES, cacheDir, false);
const files = new Set(CHRONON_RACES.flatMap((race) => [race.lapSheetUrl, race.resultsUrl, race.qualifyingUrl, race.laterRevisionUrl].filter((url) => url !== undefined)));
console.info(`${files.size - missing.length} of ${files.size} file(s) in .cache/stockcar/ (lap sheets, results, qualifying, later revisions)`);
if (missing.length > 0) {
  console.error(`${missing.length} missing:\n- ${missing.join('\n- ')}`);
  process.exitCode = 1;
}
