import { describe, expect, it } from 'vitest';
import { beaufort, compassPoint, liveWeatherUrl, readLiveWeather, weatherKind } from './live.ts';

// Open-Meteo for Circuito dos Cristais, 2026-11-28 03:00 BRT (trimmed to 3 hours).
const SAMPLE = {
  utc_offset_seconds: -10800,
  current: { time: 1795845600, interval: 900, temperature_2m: 21.6, relative_humidity_2m: 90, apparent_temperature: 24.3, is_day: 0, precipitation: 0, weather_code: 3, cloud_cover: 98, wind_speed_10m: 7.4, wind_direction_10m: 90, wind_gusts_10m: 12.6, shortwave_radiation: 0 },
  hourly: { time: [1795748400, 1795752000, 1795755600], temperature_2m: [22, 21.5, null], shortwave_radiation: [0, 0, 0], wind_speed_10m: [13, 13.4, 12.6], cloud_cover: [100, 100, 99] },
};

describe('readLiveWeather', () => {
  it('reads the current values and the hourly forcing, skipping hours with a gap', () => {
    const live = readLiveWeather(SAMPLE);
    expect(live?.current).toMatchObject({ timeSec: 1795845600, airC: 21.6, feelsLikeC: 24.3, humidityPct: 90, isDay: false, weatherCode: 3, windKmh: 7.4, windFromDeg: 90, gustKmh: 12.6 });
    expect(live?.hours).toEqual([
      { timeSec: 1795748400, airC: 22, shortwaveWm2: 0, windKmh: 13, cloudPct: 100 },
      { timeSec: 1795752000, airC: 21.5, shortwaveWm2: 0, windKmh: 13.4, cloudPct: 100 },
    ]);
    expect(live?.utcOffsetSec).toBe(-10800);
  });

  it('null when the shape is not the expected one', () => {
    expect(readLiveWeather(null)).toBeNull();
    expect(readLiveWeather({ current: {} , hourly: SAMPLE.hourly })).toBeNull();
    expect(readLiveWeather({ current: SAMPLE.current })).toBeNull();
  });
});

describe('liveWeatherUrl', () => {
  it('asks for yesterday and today, unix times, km/h', () => {
    const url = new URL(liveWeatherUrl(-18.8058, -44.408, 'America/Sao_Paulo'));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('past_days')).toBe('1');
    expect(url.searchParams.get('timeformat')).toBe('unixtime');
    expect(url.searchParams.get('current')).toContain('wind_direction_10m');
    expect(url.searchParams.get('hourly')).toBe('temperature_2m,shortwave_radiation,wind_speed_10m,cloud_cover');
  });
});

describe('wind and sky words', () => {
  it('8-point compass, centred sectors', () => {
    expect([0, 22, 23, 90, 180, 247, 315, 338, 360, -45].map(compassPoint)).toEqual(['N', 'N', 'NE', 'E', 'S', 'SW', 'NW', 'N', 'N', 'NW']);
  });
  it('Beaufort from km/h', () => {
    expect([0, 0.9, 1, 5.9, 6, 19.9, 20, 61.9, 62, 117.9, 118, 200].map(beaufort)).toEqual([0, 0, 1, 1, 2, 3, 4, 7, 8, 11, 12, 12]);
  });
  it('WMO weather codes', () => {
    expect([0, 1, 2, 3, 45, 53, 61, 65, 80, 95, 99, 71, 4, null].map(weatherKind)).toEqual(['clear', 'mostlyClear', 'partlyCloudy', 'overcast', 'fog', 'drizzle', 'rain', 'heavyRain', 'showers', 'thunderstorm', 'thunderstorm', 'snow', 'unknown', 'unknown']);
  });
});
