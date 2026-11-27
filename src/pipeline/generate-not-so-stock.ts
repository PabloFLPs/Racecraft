// Not So Stock Challenge sessions from MYLAPS Speedhive (ADR 0020) → data/experiments/not-so-stock/<year>/<slug>.json.

import { join } from 'node:path';
import { buildTrackDayPage, type TrackDayPage } from '../application/build-track-day.ts';
import type { TrackDayLap } from '../core/track-day/session.ts';
import { readClassification, readEvent, readLaps, toEntries } from './adapters/speedhive-session.ts';
import { SpeedhiveCache, speedhiveUrls, type SpeedhiveSession } from './source/speedhive.ts';

export const notSoStockDatasetPath = (dataDir: string, session: SpeedhiveSession): string =>
  join(dataDir, 'experiments', 'not-so-stock', String(session.year), `${session.slug}.json`);

export async function generateNotSoStockSession(session: SpeedhiveSession, cacheDir: string, generatedAt: Date, offline: boolean): Promise<TrackDayPage> {
  const cache = new SpeedhiveCache(cacheDir, offline);
  const event = readEvent(await cache.event(session), session.sessionId);
  const classification = readClassification(await cache.classification(session));
  const laps = new Map<number, readonly TrackDayLap[]>();
  // One car at a time: a fan project should not burst the API.
  for (const row of classification.rows) laps.set(row.position, readLaps(await cache.laps(session, row.position)));
  const urls = speedhiveUrls(session);
  return buildTrackDayPage(
    {
      slug: `${session.year}/${session.slug}`,
      year: session.year,
      round: session.round,
      eventName: event.name,
      sessionName: event.sessionName,
      dateIso: event.dateIso,
      circuitName: session.circuitName,
      lengthKm: event.lengthKm,
      organizer: event.organizer,
      source: { name: 'MYLAPS Speedhive', eventUrl: urls.event, sessionUrl: urls.session, software: event.software },
      generatedAtIso: generatedAt.toISOString(),
    },
    classification.classes,
    toEntries(classification, laps),
  );
}
