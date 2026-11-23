// Build every dataset the site needs: one debrief per published race, one track profile per circuit.
//   npm run data                         download what is missing, reuse .cache/
//   npm run data -- --offline            cache only (fails loudly on anything not cached)
//   npm run data -- --refresh            download everything again (upstream fixes data after races)
//   npm run data -- --only races|tracks --event "São Paulo Grand Prix" --generated-at 2026-01-01T00:00:00Z

import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { TrackDataError } from '../core/track/profile.ts';
import { datasetPath, writeDataset, type BuildReport } from './datasets.ts';
import { generateDebrief, generateTrack } from './generate.ts';
import { describeError, runAll } from './run-all.ts';
import { EVENTS_2026, publishedRaces } from './source/calendar.ts';
import { DataSourceError, TracingInsightsClient, type SessionRef } from './source/client.ts';

const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      year: { type: 'string', default: '2026' },
      offline: { type: 'boolean', default: false },
      refresh: { type: 'boolean', default: false },
      only: { type: 'string' },
      event: { type: 'string' },
      concurrency: { type: 'string', default: '4' },
      'generated-at': { type: 'string' },
    },
  });
  const year = Number(values.year);
  if (year !== 2026) throw new Error('Only the 2026 calendar is listed (src/pipeline/source/calendar.ts)');
  if (values.only !== undefined && values.only !== 'races' && values.only !== 'tracks') throw new Error('--only must be "races" or "tracks"');
  const generatedAt = values['generated-at'] === undefined ? new Date() : new Date(values['generated-at']);
  if (Number.isNaN(generatedAt.getTime())) throw new Error(`Invalid --generated-at: ${values['generated-at']}`);
  const concurrency = Number(values.concurrency);
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error(`--concurrency must be a positive integer, got "${values.concurrency}"`);
  if (values.offline && values.refresh) throw new Error('--offline and --refresh cannot be combined');
  const dataDir = join(repoRoot, 'data');
  const client = new TracingInsightsClient({ cacheDir: join(repoRoot, '.cache'), offline: values.offline, refresh: values.refresh });
  const startedAt = performance.now();

  const events = values.event === undefined ? EVENTS_2026 : EVENTS_2026.filter((name) => name === values.event);
  if (events.length === 0) throw new Error(`Unknown event "${values.event}". Known: ${EVENTS_2026.join(', ')}`);
  const races = await publishedRaces(client, year, events);
  const skippedEvents = events.filter((name) => !races.some((race) => race.eventName === name));
  console.info(`${races.length} race(s): ${races.map((race) => race.eventName.replace(' Grand Prix', '')).join(', ')}`);
  if (skippedEvents.length > 0) {
    console.info(`${values.offline ? 'Not in the cache' : 'Not published yet'}: ${skippedEvents.map((name) => name.replace(' Grand Prix', '')).join(', ')}`);
  }
  if (races.length === 0) throw new Error(values.offline ? 'No race in the cache: run without --offline first' : 'No published race found upstream');
  const failures: string[] = [];

  const builtRaces: string[] = [];
  if (values.only !== 'tracks') {
    const result = await runAll(races, concurrency, async (ref: SessionRef) => {
      await writeDataset(datasetPath(dataDir, 'races', year, ref.eventName), await generateDebrief(client, ref, generatedAt));
      return ref.eventName;
    });
    builtRaces.push(...result.ok);
    failures.push(...result.failed.map(({ item, error }) => `race ${item.eventName}: ${describeError(error)}`));
    console.info(`Races: ${result.ok.length} ok, ${result.failed.length} failed`);
  }

  const builtTracks: { eventName: string; session: string }[] = [];
  if (values.only !== 'races') {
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
      return { eventName: ref.eventName, session: page.meta.session };
    });
    builtTracks.push(...result.ok);
    failures.push(...result.failed.map(({ item, error }) => `track ${item.eventName}: ${describeError(error)}`));
    console.info(`Tracks: ${result.ok.length} ok, ${result.failed.length} failed`);
  }

  const report: BuildReport = { generatedAtIso: generatedAt.toISOString(), year, races: builtRaces.sort(), tracks: builtTracks.sort((a, b) => a.eventName.localeCompare(b.eventName)), failures };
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
