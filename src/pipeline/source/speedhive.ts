// MYLAPS Speedhive public results API (ADR 0020): the Not So Stock Challenge sessions published there.
// A fixed list of verified sessions, each file downloaded once into .cache/speedhive/ as JSON:
//   event-<eventId>.json                      the event (name, date, circuit, organiser, timing software)
//   <sessionId>/classification.json           the session classification (class per car)
//   <sessionId>/laps-<position>.json          each car's laps, by published position
// Only names, car numbers, classes and lap times are read: transponder and account ids are never kept.

import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { USER_AGENT } from './chronon.ts';
import { DataSourceError } from './client.ts';
import type { WeatherPlace } from './open-meteo.ts';
import { CRISTAIS } from '../../core/weather/places.ts';

export const SPEEDHIVE_API = 'https://eventresults-api.speedhive.com/api/v0.2.3/eventresults';

export interface SpeedhiveSession {
  readonly series: 'not-so-stock';
  readonly year: number;
  /** URL slug under /not-so-stock/<year>/ */
  readonly slug: string;
  readonly round: number | null;
  readonly eventId: number;
  readonly sessionId: number;
  readonly circuitName: string;
  /** Where to ask for the session's weather (ADR 0023): the circuit's centre. */
  readonly place: WeatherPlace;
}

/** The circuit's centre, from the shared place list. */
export const CRISTAIS_PLACE: WeatherPlace = { latitude: CRISTAIS.latitude, longitude: CRISTAIS.longitude, timezone: CRISTAIS.timezone };

/** Checked on 2026-11-27: the only Not So Stock session public anywhere (RaceHero closed on 2024-12-31). */
export const SPEEDHIVE_SESSIONS: readonly SpeedhiveSession[] = [
  { series: 'not-so-stock', year: 2024, slug: '2-etapa', round: 2, eventId: 2573334, sessionId: 8804340, circuitName: 'Circuito dos Cristais, Curvelo', place: CRISTAIS_PLACE },
];

export const speedhiveUrls = (session: SpeedhiveSession): { readonly event: string; readonly session: string } => ({
  event: `https://speedhive.mylaps.com/events/${session.eventId}`,
  session: `https://speedhive.mylaps.com/sessions/${session.sessionId}`,
});

const exists = (path: string): Promise<boolean> => access(path).then(() => true, () => false);

export class SpeedhiveCache {
  readonly cacheDir: string;
  readonly offline: boolean;
  constructor(cacheDir: string, offline: boolean) {
    this.cacheDir = join(cacheDir, 'speedhive');
    this.offline = offline;
  }

  /** Cached GET of an API path as JSON. Offline: only the cache; a missing file throws. */
  async json(apiPath: string, cacheName: string): Promise<unknown> {
    const path = join(this.cacheDir, ...cacheName.split('/'));
    const url = `${SPEEDHIVE_API}${apiPath}`;
    if (await exists(path)) return JSON.parse(await readFile(path, 'utf8')) as unknown;
    if (this.offline) throw new DataSourceError(`Not in cache (${path}) and offline mode is on`, url);
    const response = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
    if (!response.ok) throw new DataSourceError(`HTTP ${response.status}`, url, response.status);
    const text = await response.text();
    const parsed = JSON.parse(text) as unknown;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text, 'utf8');
    return parsed;
  }

  event(session: SpeedhiveSession): Promise<unknown> {
    return this.json(`/events/${session.eventId}?sessions=true`, `event-${session.eventId}.json`);
  }

  classification(session: SpeedhiveSession): Promise<unknown> {
    return this.json(`/sessions/${session.sessionId}/classification`, `${session.sessionId}/classification.json`);
  }

  laps(session: SpeedhiveSession, position: number): Promise<unknown> {
    return this.json(`/sessions/${session.sessionId}/lapdata/${position}/laps`, `${session.sessionId}/laps-${position}.json`);
  }
}
