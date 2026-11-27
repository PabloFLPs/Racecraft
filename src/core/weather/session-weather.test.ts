import { describe, expect, it } from 'vitest';
import { hoursCovering, isDry, sessionWeather, summarise, type WeatherHour, type WeatherSeries } from './session-weather.ts';

const hour = (h: number, airTempC: number, extra: Partial<WeatherHour> = {}): WeatherHour => ({
  hourS: h * 3600, airTempC, humidityPct: 60, precipitationMm: 0, cloudCoverPct: 10, windKmh: 6, windFromDeg: 120, radiationWm2: 400, ...extra,
});
const day = (temps: readonly number[], extra: (h: number) => Partial<WeatherHour> = () => ({})): readonly WeatherHour[] => temps.map((t, h) => hour(h, t, extra(h)));
const series = (model: string, hours: readonly WeatherHour[]): WeatherSeries => ({ model, gridKm: 9, latitude: -18.8, longitude: -44.4, hours });
const temps = Array.from({ length: 24 }, (_, h) => 18 + h * 0.5);

describe('hoursCovering', () => {
  it('takes the hour at or before the start to the hour at or after the end (09:00–11:45 → 9, 10, 11, 12)', () => {
    expect(hoursCovering(day(temps), 9 * 3600, 11.75 * 3600).map((h) => h.hourS / 3600)).toEqual([9, 10, 11, 12]);
  });
  it('a session exactly on the hour does not take the next one', () => {
    expect(hoursCovering(day(temps), 9 * 3600, 10 * 3600).map((h) => h.hourS / 3600)).toEqual([9, 10]);
  });
});

describe('summarise', () => {
  it('ranges, mean wind, and rain without the hour before the start', () => {
    const hours = [hour(9, 23, { precipitationMm: 5, cloudCoverPct: 4 }), hour(10, 25, { precipitationMm: 0.4, cloudCoverPct: 100, windKmh: 8 }), hour(11, 26, { precipitationMm: 0.3, windKmh: 7 })];
    expect(summarise(hours)).toEqual({ airMinC: 23, airMaxC: 26, rainMm: 0.7, cloudMinPct: 4, cloudMaxPct: 100, windMeanKmh: 7 });
  });
  it('nothing to summarise → null', () => {
    expect(summarise([])).toBeNull();
  });
});

describe('sessionWeather', () => {
  it('primary hour by hour, the other model as a summary of the same window', () => {
    const weather = sessionWeather(series('ecmwf_ifs', day(temps)), [series('era5', day(temps.map((t) => t + 1)))], 9 * 3600, 11.75 * 3600);
    expect(weather?.hours).toHaveLength(4);
    expect(weather?.summary.airMinC).toBe(22.5);
    expect(weather?.crossCheck).toEqual([{ model: 'era5', gridKm: 9, summary: expect.objectContaining({ airMinC: 23.5, airMaxC: 25 }) }]);
  });
  it('no hour of the primary in the window → null', () => {
    expect(sessionWeather(series('ecmwf_ifs', []), [], 0, 3600)).toBeNull();
  });
});

describe('isDry', () => {
  it('under 0.2 mm in the window is dry', () => {
    expect(isDry({ airMinC: 20, airMaxC: 25, rainMm: 0.1, cloudMinPct: 0, cloudMaxPct: 50, windMeanKmh: 5 })).toBe(true);
    expect(isDry({ airMinC: 20, airMaxC: 25, rainMm: 0.2, cloudMinPct: 0, cloudMaxPct: 50, windMeanKmh: 5 })).toBe(false);
  });
});
