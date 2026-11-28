// Current conditions at a circuit from Open-Meteo's forecast API (ADR 0025, proposed): what the weather
// model says now (15-minute data) and the last day of hourly data that feeds the track-temperature
// estimate. Pure: the visitor's browser fetches, this reads.

import type { SurfaceForcing } from './track-temperature.ts';

export const OPEN_METEO_FORECAST = 'https://api.open-meteo.com/v1/forecast';
const CURRENT = ['temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day', 'precipitation', 'weather_code', 'cloud_cover', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'shortwave_radiation'] as const;
const HOURLY = ['temperature_2m', 'shortwave_radiation', 'wind_speed_10m', 'cloud_cover'] as const;

/** Yesterday and today, hourly (the estimate's spin-up and today's peak), plus the current values. */
export function liveWeatherUrl(latitude: number, longitude: number, timezone: string): string {
  const query = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: CURRENT.join(','), hourly: HOURLY.join(','),
    past_days: '1', forecast_days: '1', timeformat: 'unixtime', timezone, wind_speed_unit: 'kmh',
  });
  return `${OPEN_METEO_FORECAST}?${query.toString()}`;
}

export interface CurrentConditions {
  /** Unix seconds: the start of the 15-minute slot the values describe. */
  readonly timeSec: number;
  readonly airC: number;
  readonly feelsLikeC: number | null;
  readonly humidityPct: number | null;
  readonly isDay: boolean;
  /** mm in the 15 minutes. */
  readonly precipitationMm: number;
  readonly weatherCode: number | null;
  readonly cloudPct: number;
  readonly windKmh: number;
  /** Where the wind comes FROM, degrees clockwise from north. */
  readonly windFromDeg: number | null;
  readonly gustKmh: number | null;
  readonly shortwaveWm2: number;
}

export interface LiveWeather {
  readonly current: CurrentConditions;
  readonly hours: readonly SurfaceForcing[];
  /** Seconds east of UTC at the place (fixed for the response). */
  readonly utcOffsetSec: number;
}

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const numbers = (value: unknown): (number | null)[] | null => (Array.isArray(value) ? value.map(num) : null);

/** The API's JSON → LiveWeather; null when a value the page needs is missing or not a number. */
export function readLiveWeather(raw: unknown): LiveWeather | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { current, hourly, utc_offset_seconds: offset } = raw as { current?: unknown; hourly?: unknown; utc_offset_seconds?: unknown };
  if (typeof current !== 'object' || current === null || typeof hourly !== 'object' || hourly === null) return null;
  const c = current as Record<string, unknown>;
  const timeSec = num(c.time), airC = num(c.temperature_2m), windKmh = num(c.wind_speed_10m);
  if (timeSec === null || airC === null || windKmh === null) return null;
  const h = hourly as Record<string, unknown>;
  const times = numbers(h.time), air = numbers(h.temperature_2m), sun = numbers(h.shortwave_radiation), wind = numbers(h.wind_speed_10m), cloud = numbers(h.cloud_cover);
  if (times === null || air === null || sun === null || wind === null || cloud === null) return null;
  const hours = times.flatMap((time, i): SurfaceForcing[] => {
    const a = air[i], s = sun[i], w = wind[i], k = cloud[i];
    return time === null || a == null || s == null || w == null || k == null ? [] : [{ timeSec: time, airC: a, shortwaveWm2: s, windKmh: w, cloudPct: k }];
  });
  return {
    current: {
      timeSec, airC, windKmh,
      feelsLikeC: num(c.apparent_temperature),
      humidityPct: num(c.relative_humidity_2m),
      isDay: num(c.is_day) !== 0,
      precipitationMm: num(c.precipitation) ?? 0,
      weatherCode: num(c.weather_code),
      cloudPct: num(c.cloud_cover) ?? 0,
      windFromDeg: num(c.wind_direction_10m),
      gustKmh: num(c.wind_gusts_10m),
      shortwaveWm2: num(c.shortwave_radiation) ?? 0,
    },
    hours,
    utcOffsetSec: num(offset) ?? 0,
  };
}

export type CompassPoint = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
const POINTS: readonly CompassPoint[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** 8-point compass name of a bearing (sectors of 45°, centred on each point). */
export function compassPoint(degrees: number): CompassPoint {
  const index = Math.round((((degrees % 360) + 360) % 360) / 45) % 8;
  return POINTS[index] as CompassPoint;
}

/** Beaufort force (0–12) from km/h: force n is below the n-th limit (WMO, rounded to whole km/h). */
export function beaufort(kmh: number): number {
  const limits = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  const force = limits.findIndex((limit) => kmh < limit);
  return force === -1 ? 12 : force;
}

export type WeatherKind = 'clear' | 'mostlyClear' | 'partlyCloudy' | 'overcast' | 'fog' | 'drizzle' | 'rain' | 'heavyRain' | 'showers' | 'thunderstorm' | 'snow' | 'unknown';

/** WMO weather interpretation code (as Open-Meteo returns it) → a kind the page can name. */
export function weatherKind(code: number | null): WeatherKind {
  if (code === null) return 'unknown';
  if (code === 0) return 'clear';
  if (code === 1) return 'mostlyClear';
  if (code === 2) return 'partlyCloudy';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 61 || code === 63 || code === 66) return 'rain';
  if (code === 65 || code === 67) return 'heavyRain';
  if (code >= 80 && code <= 82) return 'showers';
  if (code >= 95 && code <= 99) return 'thunderstorm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  return 'unknown';
}
