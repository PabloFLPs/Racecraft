// Open-Meteo historical weather (ADR 0023): free for non-commercial use, data under CC BY 4.0
// (https://open-meteo.com/en/licence). One JSON file per day, place and model, cached in .cache/weather/.

import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { USER_AGENT } from './chronon.ts';
import { DataSourceError } from './client.ts';

export const OPEN_METEO_ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
export const OPEN_METEO_HOURLY = ['temperature_2m', 'relative_humidity_2m', 'precipitation', 'cloud_cover', 'wind_speed_10m', 'wind_direction_10m', 'shortwave_radiation'] as const;

/** Preferred first. Grid spacing from Open-Meteo's historical weather API docs. */
export const WEATHER_MODELS = [
  { model: 'ecmwf_ifs', gridKm: 9 },
  { model: 'era5', gridKm: 25 },
] as const;

export interface WeatherPlace {
  readonly latitude: number;
  readonly longitude: number;
  readonly timezone: string;
}

export function openMeteoUrl(place: WeatherPlace, dateIso: string, model: string): string {
  const query = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    start_date: dateIso,
    end_date: dateIso,
    hourly: OPEN_METEO_HOURLY.join(','),
    timezone: place.timezone,
    models: model,
  });
  return `${OPEN_METEO_ARCHIVE}?${query.toString()}`;
}

export const openMeteoCachePath = (cacheDir: string, place: WeatherPlace, dateIso: string, model: string): string =>
  join(cacheDir, 'weather', `${dateIso}_${place.latitude}_${place.longitude}_${model}.json`);

const exists = (path: string): Promise<boolean> => access(path).then(() => true, () => false);

/** Cached GET. Offline: only the cache; a missing file throws a DataSourceError. */
export async function openMeteoDay(cacheDir: string, place: WeatherPlace, dateIso: string, model: string, offline: boolean): Promise<unknown> {
  const path = openMeteoCachePath(cacheDir, place, dateIso, model);
  const url = openMeteoUrl(place, dateIso, model);
  if (await exists(path)) return JSON.parse(await readFile(path, 'utf8')) as unknown;
  if (offline) throw new DataSourceError(`Not in cache (${path}) and offline mode is on`, url);
  const response = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new DataSourceError(`HTTP ${response.status}`, url, response.status);
  const text = await response.text();
  const parsed = JSON.parse(text) as unknown;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text, 'utf8');
  return parsed;
}
