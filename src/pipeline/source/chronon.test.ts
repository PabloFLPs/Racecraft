import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHRONON_RACES, chrononCachePath, ensureChrononFiles, experimentsEnabled } from './chronon.ts';

describe('Chronon files', () => {
  it('lists the two round-1 races with their verified URLs and the inverted sprint grid', () => {
    expect(CHRONON_RACES.map((race) => [race.raceSlug, race.kind, race.invertedGridPositions])).toEqual([['corrida-1', 'sprint', 12], ['corrida-2', 'main', null]]);
    expect(CHRONON_RACES[1]?.lapSheetUrl).toBe('https://www.chronon.com.br/wp-content/uploads/2026/03/SP26_1_P2_VAV.pdf');
  });

  it('offline: reports every missing file with its URL and never downloads', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'racecraft-chronon-'));
    const first = CHRONON_RACES[0]!;
    await mkdir(join(cacheDir, 'stockcar', '2026'), { recursive: true });
    await writeFile(chrononCachePath(cacheDir, 2026, first.lapSheetUrl), '%PDF-1.7');
    const { missing } = await ensureChrononFiles([first], cacheDir, true);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toContain('SP26_1_P1_RES.pdf');
    expect(missing[0]).toContain(first.resultsUrl);
  });

  it('is on only with RACECRAFT_EXPERIMENTS=1', () => {
    expect(experimentsEnabled({ RACECRAFT_EXPERIMENTS: '1' })).toBe(true);
    expect(experimentsEnabled({ RACECRAFT_EXPERIMENTS: 'true' })).toBe(false);
    expect(experimentsEnabled({})).toBe(false);
  });
});
