import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHRONON_RACES, chrononCachePath, ensureChrononFiles } from './chronon.ts';

describe('Chronon files', () => {
  it('lists the round-1 races with their verified URLs and the inverted sprint grid', () => {
    expect(CHRONON_RACES.slice(0, 2).map((race) => [race.roundSlug, race.raceSlug, race.kind, race.invertedGridPositions])).toEqual([['curvelo-1', 'corrida-1', 'sprint', 12], ['curvelo-1', 'corrida-2', 'main', null]]);
    expect(CHRONON_RACES[1]?.lapSheetUrl).toBe('https://www.chronon.com.br/wp-content/uploads/2026/03/SP26_1_P2_VAV.pdf');
  });

  it('2026: 19 races in rounds 1–8, 10 and 11; round 6 without its main race, no round 9', () => {
    expect(CHRONON_RACES).toHaveLength(19);
    expect([...new Set(CHRONON_RACES.map((race) => race.round))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10, 11]);
    expect(CHRONON_RACES.filter((race) => race.round === 6).map((race) => race.raceSlug)).toEqual(['corrida-1']);
    for (const race of CHRONON_RACES) expect(race.invertedGridPositions).toBe(race.kind === 'sprint' ? 12 : null);
    expect(new Set(CHRONON_RACES.map((race) => `${race.roundSlug}/${race.raceSlug}`)).size).toBe(19);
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
