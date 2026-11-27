// Downloads the candidate 2026 Stock Car sheets (src/pipeline/source/chronon-candidates.ts) into
// .cache/stockcar/2026/, once each, for checking before they join the build. Run on a machine that
// reaches chronon.com.br and crono.audacetech.com.br (a Mac or CI; the cloud sandboxes cannot):
//   node scripts/fetch-chronon.ts
import { access, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CHRONON_CANDIDATES } from '../src/pipeline/source/chronon-candidates.ts';
import { chrononCachePath, USER_AGENT } from '../src/pipeline/source/chronon.ts';

const cacheDir = join(import.meta.dirname, '..', '.cache');
await mkdir(join(cacheDir, 'stockcar', '2026'), { recursive: true });
let ok = 0;
const failed: string[] = [];
for (const race of CHRONON_CANDIDATES) {
  for (const url of [race.lapSheetUrl, race.resultsUrl]) {
    const path = chrononCachePath(cacheDir, 2026, url);
    if (await access(path).then(() => true, () => false)) { ok++; continue; }
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') throw new Error('not a PDF');
      await writeFile(path, bytes);
      ok++;
    } catch (error: unknown) {
      failed.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
console.info(`${ok} file(s) in .cache/stockcar/2026/`);
if (failed.length > 0) {
  console.error(`${failed.length} failed:\n- ${failed.join('\n- ')}`);
  process.exitCode = 1;
}
