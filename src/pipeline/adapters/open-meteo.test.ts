import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readOpenMeteoDay } from './open-meteo.ts';

const raw = {
  latitude: -18.804922,
  longitude: -44.424774,
  hourly: {
    time: ['2024-04-20T09:00', '2024-04-20T10:00', '2024-04-21T00:00'],
    temperature_2m: [23.1, 25, 20],
    relative_humidity_2m: [68, 61, 80],
    precipitation: [0, 0.4, 0],
    cloud_cover: [4, 100, 0],
    wind_speed_10m: [6.3, 7.9, 5],
    wind_direction_10m: [114, 93, 80],
    shortwave_radiation: [478, 596, 0],
  },
};

describe('readOpenMeteoDay', () => {
  it('local hours of the requested day, as seconds since midnight', () => {
    const series = readOpenMeteoDay(raw, 'ecmwf_ifs', 9, '2024-04-20');
    expect(series.hours.map((hour) => hour.hourS)).toEqual([32_400, 36_000]);
    expect(series.hours[1]).toEqual({ hourS: 36_000, airTempC: 25, humidityPct: 61, precipitationMm: 0.4, cloudCoverPct: 100, windKmh: 7.9, windFromDeg: 93, radiationWm2: 596 });
    expect(series).toMatchObject({ model: 'ecmwf_ifs', gridKm: 9, latitude: -18.804922, longitude: -44.424774 });
  });

  it('a column of the wrong length or with a gap is refused, not guessed', () => {
    expect(() => readOpenMeteoDay({ ...raw, hourly: { ...raw.hourly, cloud_cover: [4, 100] } }, 'era5', 25, '2024-04-20')).toThrow(/cloud_cover/);
    expect(() => readOpenMeteoDay({ ...raw, hourly: { ...raw.hourly, temperature_2m: [23.1, null, 20] } }, 'era5', 25, '2024-04-20')).toThrow(/temperature_2m\[1\]/);
  });
});

const cached = '.cache/weather/2024-04-20_-18.8058_-44.408_ecmwf_ifs.json';

describe.skipIf(!existsSync(cached))('Curvelo, 2024-04-20 (real Open-Meteo file in .cache/weather/)', () => {
  it('24 local hours; 09:00 at 23.1 °C', () => {
    const series = readOpenMeteoDay(JSON.parse(readFileSync(cached, 'utf8')), 'ecmwf_ifs', 9, '2024-04-20');
    expect(series.hours).toHaveLength(24);
    expect(series.hours[9]?.airTempC).toBe(23.1);
  });
});
