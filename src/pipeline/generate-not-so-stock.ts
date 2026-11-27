// Not So Stock Challenge sessions from MYLAPS Speedhive (ADR 0020) → data/experiments/not-so-stock/<year>/<slug>.json.

import { join } from 'node:path';
import { buildTrackDayPage, type TrackDayPage } from '../application/build-track-day.ts';
import type { TrackDayLap } from '../core/track-day/session.ts';
import { readClassification, readEvent, readLaps, toEntries } from './adapters/speedhive-session.ts';
import { SpeedhiveCache, speedhiveUrls, type SpeedhiveSession } from './source/speedhive.ts';
import { readOpenMeteoDay } from './adapters/open-meteo.ts';
import { openMeteoDay, WEATHER_MODELS } from './source/open-meteo.ts';
import { DataSourceError } from './source/client.ts';
import type { WeatherSeries } from '../core/weather/session-weather.ts';

export const notSoStockDatasetPath = (dataDir: string, session: SpeedhiveSession): string =>
  join(dataDir, 'experiments', 'not-so-stock', String(session.year), `${session.slug}.json`);

/** Every model that answers, preferred first; a model that can't be fetched is left out and reported. */
async function sessionWeatherSeries(session: SpeedhiveSession, dateIso: string, cacheDir: string, offline: boolean, warn: (message: string) => void): Promise<readonly WeatherSeries[]> {
  const series: WeatherSeries[] = [];
  for (const { model, gridKm } of WEATHER_MODELS) {
    try {
      series.push(readOpenMeteoDay(await openMeteoDay(cacheDir, session.place, dateIso, model, offline), model, gridKm, dateIso));
    } catch (error: unknown) {
      if (!(error instanceof DataSourceError)) throw error;
      warn(`weather ${model} for ${session.year}/${session.slug} left out: ${error.message}`);
    }
  }
  return series;
}

export async function generateNotSoStockSession(session: SpeedhiveSession, cacheDir: string, generatedAt: Date, offline: boolean, warn: (message: string) => void = () => undefined): Promise<TrackDayPage> {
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
    await sessionWeatherSeries(session, event.dateIso, cacheDir, offline, warn),
  );
}
