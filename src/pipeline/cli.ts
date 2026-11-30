// Build every dataset the site needs: one debrief per published race, one track profile per circuit.
//   npm run data                         download what is missing, reuse .cache/
//   npm run data -- --offline            cache only (fails loudly on anything not cached)
//   npm run data -- --refresh            download everything again (upstream fixes data after races)
//   npm run data -- --refresh-days 10    download again only races that started in the last 10 days (CI)
//   npm run data -- --only races|tracks --year 2025 --event "São Paulo Grand Prix" --generated-at 2026-01-01T00:00:00Z
// Every season in calendar.ts by default (races); track pages only for TRACK_SEASONS.

import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { TrackDataError } from '../core/track/profile.ts';
import { datasetPath, writeDataset, type BuildReport } from './datasets.ts';
import { generateDebrief, generateTrack } from './generate.ts';
import { describeError, runAll } from './run-all.ts';
import { EVENTS_BY_YEAR, publishedRaces, SEASONS, TRACK_SEASONS } from './source/calendar.ts';
import { DataSourceError, TracingInsightsClient, type SessionRef } from './source/client.ts';
import { CHRONON_RACES, ensureChrononFiles, raceCached } from './source/chronon.ts';
import { ensureTrackTemperatures } from './source/audace-temperatures.ts';
import { generateStockCarDebrief, roundTeamOrder, stockCarDatasetPath } from './generate-stock-car.ts';
import { generateRelief, reliefDatasetPath, TERRAIN_CIRCUITS } from './generate-relief.ts';
import { generateNotSoStockSession, notSoStockDatasetPath } from './generate-not-so-stock.ts';
import { SPEEDHIVE_SESSIONS } from './source/speedhive.ts';

const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      year: { type: 'string' },
      offline: { type: 'boolean', default: false },
      refresh: { type: 'boolean', default: false },
      'refresh-days': { type: 'string' },
      only: { type: 'string' },
      event: { type: 'string' },
      concurrency: { type: 'string', default: '4' },
      'generated-at': { type: 'string' },
    },
  });
  const years = values.year === undefined ? SEASONS : [Number(values.year)];
  for (const year of years) if (EVENTS_BY_YEAR[year] === undefined) throw new Error(`No calendar for ${values.year} (src/pipeline/source/calendar.ts lists ${SEASONS.join(', ')})`);
  if (values.only !== undefined && values.only !== 'races' && values.only !== 'tracks') throw new Error('--only must be "races" or "tracks"');
  const generatedAt = values['generated-at'] === undefined ? new Date() : new Date(values['generated-at']);
  if (Number.isNaN(generatedAt.getTime())) throw new Error(`Invalid --generated-at: ${values['generated-at']}`);
  const concurrency = Number(values.concurrency);
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error(`--concurrency must be a positive integer, got "${values.concurrency}"`);
  if (values.offline && values.refresh) throw new Error('--offline and --refresh cannot be combined');
  const refreshDays = values['refresh-days'] === undefined ? undefined : Number(values['refresh-days']);
  if (refreshDays !== undefined && (!Number.isFinite(refreshDays) || refreshDays <= 0)) throw new Error(`--refresh-days must be a positive number, got "${values['refresh-days']}"`);
  if (refreshDays !== undefined && values.offline) throw new Error('--offline and --refresh-days cannot be combined');
  const refreshSince = refreshDays === undefined ? undefined : new Date(generatedAt.getTime() - refreshDays * 86_400_000);
  const dataDir = join(repoRoot, 'data');
  const client = new TracingInsightsClient({
    cacheDir: join(repoRoot, '.cache'),
    offline: values.offline,
    refresh: values.refresh,
    ...(refreshSince === undefined ? {} : { refreshSince }),
  });
  const startedAt = performance.now();
  const failures: string[] = [];
  const builtRaces: string[] = [];
  const builtTracks: { year: number; eventName: string; session: string }[] = [];

  for (const year of years) {
    const calendar = EVENTS_BY_YEAR[year] ?? [];
    const events = values.event === undefined ? calendar : calendar.filter((name) => name === values.event);
    if (events.length === 0) {
      if (values.year !== undefined) throw new Error(`Unknown event "${values.event}" in ${year}. Known: ${calendar.join(', ')}`);
      continue;
    }
    const races = await publishedRaces(client, year, events);
    const skippedEvents = events.filter((name) => !races.some((race) => race.eventName === name));
    console.info(`${year}: ${races.length} race(s): ${races.map((race) => race.eventName.replace(' Grand Prix', '')).join(', ')}`);
    if (skippedEvents.length > 0) {
      console.info(`${year}: ${values.offline ? 'not in the cache' : 'not published yet'}: ${skippedEvents.map((name) => name.replace(' Grand Prix', '')).join(', ')}`);
    }
    if (races.length === 0) {
      failures.push(`${year}: ${values.offline ? 'no race in the cache: run without --offline first' : 'no published race found upstream'}`);
      continue;
    }

    if (values.only !== 'tracks') {
      const result = await runAll(races, concurrency, async (ref: SessionRef) => {
        await writeDataset(datasetPath(dataDir, 'races', year, ref.eventName), await generateDebrief(client, ref, generatedAt));
        return `${year}/${ref.eventName}`;
      });
      builtRaces.push(...result.ok);
      failures.push(...result.failed.map(({ item, error }) => `race ${year} ${item.eventName}: ${describeError(error)}`));
      console.info(`${year} races: ${result.ok.length} ok, ${result.failed.length} failed`);
    }

    if (values.only !== 'races' && TRACK_SEASONS.includes(year)) {
      // Some races lack usable position data (Monaco 2026 has none, Hungary's GPS is corrupt): fall back to Qualifying.
      const result = await runAll(races, concurrency, async (ref: SessionRef) => {
        let page;
        try {
          page = await generateTrack(client, ref, generatedAt);
        } catch (raceError: unknown) {
          if (!(raceError instanceof TrackDataError) && !(raceError instanceof DataSourceError)) throw raceError; // bugs surface as they are
          try {
            page = await generateTrack(client, { ...ref, sessionName: 'Qualifying' }, generatedAt);
          } catch (qualifyingError: unknown) {
            throw new TrackDataError(`Race: ${describeError(raceError)} | Qualifying fallback: ${describeError(qualifyingError)}`);
          }
        }
        await writeDataset(datasetPath(dataDir, 'tracks', year, ref.eventName), page);
        return { year, eventName: ref.eventName, session: page.meta.session };
      });
      builtTracks.push(...result.ok);
      failures.push(...result.failed.map(({ item, error }) => `track ${year} ${item.eventName}: ${describeError(error)}`));
      console.info(`${year} tracks: ${result.ok.length} ok, ${result.failed.length} failed`);
    }
  }

  // Experiments (ADR 0017, 0018): Stock Car debriefs from Chronon's timing PDFs and the Curvelo relief.
  // Missing files and parse errors are failures in the report, never a silent skip.
  const builtExperiments: string[] = [];
  const cacheDir = join(repoRoot, '.cache');
  const { missing } = await ensureChrononFiles(CHRONON_RACES, cacheDir, values.offline);
  failures.push(...missing.map((line) => `experiments: ${line}`));
  console.info(`experiments: Chronon files ${missing.length === 0 ? 'all cached' : `${missing.length} missing`}`);
  // Measured track temperatures (ADR 0025 addendum): optional context, so a miss is a warning, not a failure.
  const temperatures = await ensureTrackTemperatures(CHRONON_RACES.map((race) => race.dateIso), cacheDir, values.offline);
  for (const line of temperatures.missing) console.warn(`experiments: ${line}`);
  // A race with a missing file is skipped (its file is already in the failures); the others are built.
  const cachedRaces = (await Promise.all(CHRONON_RACES.map(async (race) => ((await raceCached(race, cacheDir)) ? [race] : [])))).flat();
  if (cachedRaces.length > 0) {
    const result = await runAll(cachedRaces, 1, async (race) => {
      const round = cachedRaces.filter((other) => other.year === race.year && other.roundSlug === race.roundSlug);
      await writeDataset(stockCarDatasetPath(dataDir, race), await generateStockCarDebrief(race, cacheDir, generatedAt, await roundTeamOrder(round, cacheDir), { offline: values.offline, warn: (message) => console.warn(`experiments: ${message}`) }));
      return `stock-car/${race.year}/${race.roundSlug}/${race.raceSlug}`;
    });
    builtExperiments.push(...result.ok);
    failures.push(...result.failed.map(({ item, error }) => `experiments: stock-car ${item.year} ${item.roundSlug}/${item.raceSlug}: ${describeError(error)}`));
    console.info(`experiments: ${result.ok.length} Stock Car debrief(s), ${result.failed.length} failed`);
  }
  // Curvelo reliefs (ADR 0018): the short layout and the full one. A failed gate is reported, and nothing is published.
  for (const circuit of TERRAIN_CIRCUITS) {
    try {
      const page = await generateRelief(circuit, cacheDir, generatedAt, values.offline);
      await writeDataset(reliefDatasetPath(dataDir, circuit), page);
      builtExperiments.push(`relief/${circuit.slug}`);
      console.info(`experiments: ${circuit.slug} relief ok (${page.relief.lengthM} m, ${page.relief.stats.minM}–${page.relief.stats.maxM} m)`);
    } catch (error: unknown) {
      failures.push(`experiments: relief ${circuit.slug}: ${describeError(error)}`);
    }
  }

  // Not So Stock Challenge (ADR 0020): track-day sessions from MYLAPS Speedhive.
  for (const session of SPEEDHIVE_SESSIONS) {
    try {
      const page = await generateNotSoStockSession(session, cacheDir, generatedAt, values.offline, (message) => console.warn(`experiments: ${message}`));
      await writeDataset(notSoStockDatasetPath(dataDir, session), page);
      builtExperiments.push(`not-so-stock/${page.meta.slug}`);
      console.info(`experiments: Not So Stock ${page.meta.slug} ok (${page.entries.length} cars)`);
    } catch (error: unknown) {
      failures.push(`experiments: not-so-stock ${session.year}/${session.slug}: ${describeError(error)}`);
    }
  }

  const report: BuildReport = { generatedAtIso: generatedAt.toISOString(), years: [...years], races: builtRaces.sort(), tracks: builtTracks.sort((a, b) => a.year - b.year || a.eventName.localeCompare(b.eventName)), experiments: builtExperiments.sort(), failures };
  await writeDataset(join(dataDir, 'report.json'), report);
  console.info(`Done in ${((performance.now() - startedAt) / 1000).toFixed(1)}s → ${dataDir}`);
  if (failures.length > 0) {
    console.error(`\n${failures.length} failure(s):\n- ${failures.join('\n- ')}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(describeError(error));
  process.exitCode = 1;
});
