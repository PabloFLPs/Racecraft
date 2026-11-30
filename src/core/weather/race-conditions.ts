// Conditions over a timed race (ADR 0025 addendum): the weather model's hours, the track temperature
// Audace Tech measured, and Racecraft's estimate for the same window, side by side, so a reader sees
// how far the estimate is from a thermometer on a real day.

import { sessionWeather, type SessionWeather, type WeatherHour, type WeatherSeries } from './session-weather.ts';
import { type ModelOptions, type SurfaceForcing, trackTemperatureSeries } from './track-temperature.ts';
import { type TrackTemperatureRange, type TrackTemperatureReading, trackTemperatureRange } from './track-readings.ts';

export interface RaceConditions {
  /** Local time of day, seconds: first car's start of lap 1 to the last crossing. */
  readonly fromS: number;
  readonly toS: number;
  readonly weather: SessionWeather | null;
  readonly trackMeasured: TrackTemperatureRange | null;
  /** Sensor names as the source lists them (e.g. SF, IM1, IM2). */
  readonly trackSensors: readonly string[];
  readonly trackEstimated: TrackTemperatureRange | null;
}

const forcing = (hours: readonly WeatherHour[], dayOffsetS: number): SurfaceForcing[] =>
  hours.map((hour) => ({ timeSec: hour.hourS + dayOffsetS, airC: hour.airTempC, shortwaveWm2: hour.radiationWm2, windKmh: hour.windKmh, cloudPct: hour.cloudCoverPct }));

/**
 * `primary`/`others`: the race day's model series, preferred first; `previousDay`: the preferred model's
 * day before (the estimate's spin-up; without it the estimate is left out). `readings`: the day's
 * measured track temperatures, or null.
 */
export function raceConditions(input: {
  readonly fromS: number;
  readonly toS: number;
  readonly series: readonly WeatherSeries[];
  readonly previousDay: WeatherSeries | null;
  readonly readings: { readonly sensors: readonly string[]; readonly readings: readonly TrackTemperatureReading[] } | null;
  readonly model?: ModelOptions;
}): RaceConditions {
  const [primary, ...others] = input.series;
  const weather = primary === undefined ? null : sessionWeather(primary, others, input.fromS, input.toS);
  let trackEstimated: TrackTemperatureRange | null = null;
  if (primary !== undefined && input.previousDay !== null && input.previousDay.model === primary.model) {
    const series = trackTemperatureSeries([...forcing(input.previousDay.hours, -86_400), ...forcing(primary.hours, 0)], 60, input.model);
    trackEstimated = trackTemperatureRange(series.map((point) => ({ secondOfDay: point.timeSec, sensorsC: [point.trackC] })), input.fromS, input.toS);
  }
  return {
    fromS: input.fromS,
    toS: input.toS,
    weather,
    trackMeasured: input.readings === null ? null : trackTemperatureRange(input.readings.readings, input.fromS, input.toS),
    trackSensors: input.readings?.sensors ?? [],
    trackEstimated,
  };
}
