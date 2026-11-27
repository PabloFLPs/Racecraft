// Open-Meteo hourly JSON → a weather series (ADR 0023). Times are local ("2024-04-20T09:00") because the
// request names the time zone; only hours on the requested day are kept.

import type { WeatherHour, WeatherSeries } from '../../core/weather/session-weather.ts';
import { DataSourceError } from '../source/client.ts';
import { isRecord } from '../source/coerce.ts';

const numbers = (value: unknown, name: string, length: number): readonly number[] => {
  if (!Array.isArray(value) || value.length !== length) throw new DataSourceError(`Open-Meteo: hourly.${name} missing or of the wrong length`, 'open-meteo');
  return value.map((item, index) => {
    if (typeof item !== 'number' || !Number.isFinite(item)) throw new DataSourceError(`Open-Meteo: hourly.${name}[${index}] is not a number`, 'open-meteo');
    return item;
  });
};

export function readOpenMeteoDay(raw: unknown, model: string, gridKm: number, dateIso: string): WeatherSeries {
  if (!isRecord(raw) || !isRecord(raw['hourly'])) throw new DataSourceError('Open-Meteo: no hourly block', 'open-meteo');
  const hourly = raw['hourly'];
  const times = hourly['time'];
  if (!Array.isArray(times) || times.some((time) => typeof time !== 'string')) throw new DataSourceError('Open-Meteo: hourly.time missing', 'open-meteo');
  const n = times.length;
  const temp = numbers(hourly['temperature_2m'], 'temperature_2m', n);
  const humidity = numbers(hourly['relative_humidity_2m'], 'relative_humidity_2m', n);
  const rain = numbers(hourly['precipitation'], 'precipitation', n);
  const cloud = numbers(hourly['cloud_cover'], 'cloud_cover', n);
  const wind = numbers(hourly['wind_speed_10m'], 'wind_speed_10m', n);
  const windFrom = numbers(hourly['wind_direction_10m'], 'wind_direction_10m', n);
  const radiation = numbers(hourly['shortwave_radiation'], 'shortwave_radiation', n);
  const hours: WeatherHour[] = [];
  (times as readonly string[]).forEach((time, i) => {
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):00$/.exec(time);
    if (match === null) throw new DataSourceError(`Open-Meteo: unreadable hour "${time}"`, 'open-meteo');
    if (match[1] !== dateIso) return;
    hours.push({
      hourS: Number(match[2]) * 3600,
      airTempC: temp[i] as number,
      humidityPct: humidity[i] as number,
      precipitationMm: rain[i] as number,
      cloudCoverPct: cloud[i] as number,
      windKmh: wind[i] as number,
      windFromDeg: windFrom[i] as number,
      radiationWm2: radiation[i] as number,
    });
  });
  const latitude = raw['latitude'], longitude = raw['longitude'];
  if (typeof latitude !== 'number' || typeof longitude !== 'number') throw new DataSourceError('Open-Meteo: no latitude/longitude', 'open-meteo');
  return { model, gridKm, latitude, longitude, hours };
}
