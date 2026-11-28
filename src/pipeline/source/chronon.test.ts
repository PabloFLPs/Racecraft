import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHRONON_RACES, chrononCachePath, ensureChrononFiles, fileName, isCsv, raceCached, raceFiles } from './chronon.ts';

describe('Chronon files', () => {
  it('lists the round-1 races with their verified URLs and the inverted sprint grid', () => {
    expect(CHRONON_RACES.slice(0, 2).map((race) => [race.roundSlug, race.raceSlug, race.kind, race.invertedGridPositions])).toEqual([['curvelo-1', 'corrida-1', 'sprint', 12], ['curvelo-1', 'corrida-2', 'main', null]]);
    expect(CHRONON_RACES[1]?.lapSheetUrl).toBe('https://www.chronon.com.br/wp-content/uploads/2026/03/SP26_1_P2_VAV.pdf');
  });

  it('2026: 20 races in rounds 1–8, 10 and 11, both races of each; no round 9', () => {
    expect(CHRONON_RACES).toHaveLength(20);
    expect([...new Set(CHRONON_RACES.map((race) => race.round))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10, 11]);
    for (const race of CHRONON_RACES) expect(race.invertedGridPositions).toBe(race.kind === 'sprint' ? 12 : null);
    expect(new Set(CHRONON_RACES.map((race) => `${race.roundSlug}/${race.raceSlug}`)).size).toBe(20);
  });

  it("round 6's main race takes its laps from the listing's CSV (its lap PDF answers 404); every other race from the PDF", () => {
    expect(CHRONON_RACES.filter((race) => isCsv(race.lapSheetUrl)).map((race) => [race.roundSlug, race.raceSlug, fileName(race.lapSheetUrl)])).toEqual([['velocitta-6', 'corrida-2', 'SP26_6_P2_LAPS_CSV.csv']]);
  });

  it('a downloaded laps CSV must start with its header, a PDF with %PDF-', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'racecraft-chronon-'));
    const race = CHRONON_RACES.find((entry) => isCsv(entry.lapSheetUrl))!;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response('<html>not found</html>')) as typeof fetch;
    try {
      const { missing } = await ensureChrononFiles([race], cacheDir, false);
      expect(missing[0]).toContain('Not a laps CSV');
      expect(missing[1]).toContain('Not a PDF');
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('round 2 uses the STJD-revised results, the only ones published, and says so', () => {
    expect(CHRONON_RACES.filter((race) => race.resultsRevisedIso !== undefined).map((race) => [race.roundSlug, race.raceSlug, race.resultsRevisedIso])).toEqual([
      ['cascavel-2', 'corrida-1', '2026-06-10'],
      ['cascavel-2', 'corrida-2', '2026-06-18'],
    ]);
  });

  it('offline: reports every missing file with its URL and never downloads', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'racecraft-chronon-'));
    const first = CHRONON_RACES[0]!;
    await mkdir(join(cacheDir, 'stockcar', '2026'), { recursive: true });
    await writeFile(chrononCachePath(cacheDir, 2026, first.lapSheetUrl), '%PDF-1.7');
    const { missing } = await ensureChrononFiles([first], cacheDir, true);
    // Round 1's sprint has four files: lap sheet (cached here), results, qualifying, the later STJD revision.
    expect(missing).toHaveLength(3);
    expect(missing[0]).toContain('SP26_1_P1_RES.pdf');
    expect(missing[0]).toContain(first.resultsUrl);
    expect(missing[1]).toContain('SP26_1_QF_RES_ALT.pdf');
    expect(missing[2]).toContain('Stock-Prova-1-apos-STJD_CURVELO_10_06_26.pdf');
  });
});

describe('raceCached', () => {
  it('true only when every file of the race is in the cache', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'racecraft-chronon-'));
    const race = CHRONON_RACES.find((entry) => entry.roundSlug === 'goiania-4' && entry.kind === 'main')!;
    await mkdir(join(cacheDir, 'stockcar', '2026'), { recursive: true });
    expect(await raceCached(race, cacheDir)).toBe(false);
    for (const url of raceFiles(race)) await writeFile(chrononCachePath(cacheDir, 2026, url), '%PDF-1.7');
    expect(await raceCached(race, cacheDir)).toBe(true);
  });
});
