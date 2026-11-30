import { describe, expect, it } from 'vitest';
import { raceConditions } from './race-conditions.ts';
import type { WeatherHour, WeatherSeries } from './session-weather.ts';
import { trackTemperatureRange } from './track-readings.ts';

const day = (model: string, airC: number, peakWm2: number): WeatherSeries => ({
  model, gridKm: 9, latitude: -18.8, longitude: -44.4,
  hours: Array.from({ length: 24 }, (_, h): WeatherHour => ({ hourS: h * 3600, airTempC: airC, humidityPct: 50, precipitationMm: 0, cloudCoverPct: 10, windKmh: 8, windFromDeg: 90, radiationWm2: Math.max(0, peakWm2 * Math.sin((Math.PI * (h - 6)) / 12)) })),
});

describe('trackTemperatureRange', () => {
  it('averages the sensors that read each minute, inside the window', () => {
    const readings = [
      { secondOfDay: 36_000, sensorsC: [40, 42, null] },
      { secondOfDay: 36_060, sensorsC: [44, null, null] },
      { secondOfDay: 36_120, sensorsC: [null, null, null] },
      { secondOfDay: 50_000, sensorsC: [90, 90, 90] },
    ];
    expect(trackTemperatureRange(readings, 36_000, 37_000, 2)).toEqual({ minC: 41, maxC: 44, meanC: 42.5, minutes: 2 });
    expect(trackTemperatureRange(readings, 36_000, 37_000, 3)).toBeNull();
  });
});

describe('raceConditions', () => {
  it('weather from the models, measured and estimated track temperature over the same window', () => {
    const readings = { sensors: ['SF', 'IM1'], readings: Array.from({ length: 60 }, (_, i) => ({ secondOfDay: 46_800 + i * 60, sensorsC: [50, 52] })) };
    const conditions = raceConditions({ fromS: 46_800, toS: 50_400, series: [day('ecmwf_ifs', 28, 950), day('era5', 27, 900)], previousDay: day('ecmwf_ifs', 27, 950), readings });
    expect(conditions.weather?.model).toBe('ecmwf_ifs');
    expect(conditions.weather?.crossCheck.map((other) => other.model)).toEqual(['era5']);
    expect(conditions.trackMeasured).toEqual({ minC: 51, maxC: 51, meanC: 51, minutes: 60 });
    expect(conditions.trackSensors).toEqual(['SF', 'IM1']);
    expect(conditions.trackEstimated?.meanC).toBeGreaterThan(40);
    expect(conditions.trackEstimated?.meanC).toBeLessThan(65);
  });

  it('no previous day (or another model) → no estimate; no readings → no measurement', () => {
    const conditions = raceConditions({ fromS: 46_800, toS: 50_400, series: [day('ecmwf_ifs', 28, 950)], previousDay: day('era5', 27, 950), readings: null });
    expect(conditions.trackEstimated).toBeNull();
    expect(conditions.trackMeasured).toBeNull();
    expect(raceConditions({ fromS: 0, toS: 1, series: [], previousDay: null, readings: null }).weather).toBeNull();
  });
});
