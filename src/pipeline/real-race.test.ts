// Golden test on a real race, read from the local cache. Skipped (and reported as skipped) when the
// race is not cached: run `npm run data -- --event "São Paulo Grand Prix"` once to enable it.
import { createHash } from 'node:crypto';
import { access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { generateDebrief } from './generate.ts';
import { TracingInsightsClient } from './source/client.ts';

const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const cacheDir = join(repoRoot, '.cache');
const ref = { year: 2026, eventName: 'São Paulo Grand Prix', sessionName: 'Race' };
const cached = await access(join(cacheDir, '2026', ref.eventName, 'Race', 'session_laptimes.json')).then(() => true, () => false);
const at = new Date('2026-01-01T00:00:00Z');

describe.skipIf(!cached)('São Paulo GP 2026 (cached real data)', async () => {
  const client = new TracingInsightsClient({ cacheDir, offline: true });
  const debrief = await generateDebrief(client, ref, at);

  it('classifies the podium and gaps', () => {
    expect(debrief.classification.slice(0, 3).map((row) => row.driver)).toEqual(['NOR', 'VER', 'HAD']);
    expect(debrief.classification[1]?.gapToWinnerSec).toBeCloseTo(14.602, 3);
    expect(debrief.classification[2]?.gapToWinnerSec).toBeCloseTo(24.485, 3);
  });

  it('finds the three tyre phases', () => {
    expect(debrief.phases).toEqual([
      { fromLap: 1, toLap: 16, family: 'inter' },
      { fromLap: 17, toLap: 61, family: 'slick' },
      { fromLap: 62, toLap: 71, family: 'inter' },
    ]);
  });

  it('measures the first-stop pit-lane times', () => {
    const firstStop = (driver: string) => debrief.pitStops.find((stop) => stop.driver === driver)?.pitLaneSec ?? 0;
    expect(firstStop('RUS')).toBeCloseTo(24.971, 2);
    expect(firstStop('BEA')).toBeCloseTo(39.875, 2);
    expect(firstStop('HAM')).toBeCloseTo(24.375, 2);
  });

  it('has telemetry for every driver who set a lap, with P1 × P2 as the default duel', () => {
    expect(debrief.telemetry?.defaultPair).toEqual(['NOR', 'VER']);
    const withLaps = debrief.classification.filter((row) => row.lapsCompleted > 0).length;
    expect(Object.keys(debrief.telemetry?.drivers ?? {}).length + (debrief.telemetry?.missing.length ?? 0)).toBe(withLaps);
    const norris = debrief.telemetry?.drivers['NOR'];
    const verstappen = debrief.telemetry?.drivers['VER'];
    expect(norris && verstappen).toBeTruthy();
    const delta = (verstappen?.timeSec.at(-1) ?? 0) - (norris?.timeSec.at(-1) ?? 0);
    expect(Math.abs(delta - 0.148)).toBeLessThan(0.05);
  });

  it('is unchanged by the multi-series model apart from `series` and `weather` (ADR 0016, schema 13 → 14; 15 and 16 only touched timingOnly; 17 added weather; 18 and 19 only Stock Car fields)', () => {
    // Hash of this debrief built at v0.28.0 (schema 13), before `series` existed. A later, deliberate
    // change to an F1 analysis changes it too: update the hash and say why in the commit.
    const { schemaVersion, series, weather, ...rest } = debrief;
    expect(schemaVersion).toBe(21);
    expect(series).toBe('f1');
    // Schema 17 only added this field; the 0 °C sensor dropouts are not in the medians.
    expect(weather).toEqual({ trackTempC: 24.8, airTempC: 16.1, trackTempMinC: 20, trackTempMaxC: 43.6, samples: 159 });
    expect('timingOnly' in debrief).toBe(false);
    expect(createHash('sha256').update(JSON.stringify(rest)).digest('hex')).toBe('bf1bf4e6e7fcc7f0ad876ea8ed8af37492b2274820218ce1cc5a25963c859c1a');
  });

  it('is deterministic: same inputs, byte-identical dataset', async () => {
    const again = await generateDebrief(client, ref, at);
    expect(JSON.stringify(again)).toBe(JSON.stringify(debrief));
  });
});
