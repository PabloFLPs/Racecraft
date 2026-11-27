// Weather during a session from hourly model data (ADR 0023, proposed): the hours that cover the session,
// a summary, and a cross-check against a second model. Model values for a grid cell, not track readings.

/** One hour of model output. `hourS` = seconds since local midnight of the session day. */
export interface WeatherHour {
  readonly hourS: number;
  readonly airTempC: number;
  readonly humidityPct: number;
  /** Rain over the hour that ends at `hourS` (Open-Meteo convention). */
  readonly precipitationMm: number;
  readonly cloudCoverPct: number;
  readonly windKmh: number;
  /** Where the wind comes from, degrees clockwise from north. */
  readonly windFromDeg: number;
  readonly radiationWm2: number;
}

export interface WeatherSeries {
  /** Model id as the provider names it (e.g. `ecmwf_ifs`, `era5`). */
  readonly model: string;
  /** Approximate grid spacing, for the page's caveat. */
  readonly gridKm: number;
  /** Centre of the grid cell the provider used. */
  readonly latitude: number;
  readonly longitude: number;
  readonly hours: readonly WeatherHour[];
}

export interface WeatherSummary {
  readonly airMinC: number;
  readonly airMaxC: number;
  readonly rainMm: number;
  readonly cloudMinPct: number;
  readonly cloudMaxPct: number;
  readonly windMeanKmh: number;
}

export interface SessionWeather {
  readonly model: string;
  readonly gridKm: number;
  readonly latitude: number;
  readonly longitude: number;
  readonly fromS: number;
  readonly toS: number;
  readonly hours: readonly WeatherHour[];
  readonly summary: WeatherSummary;
  /** Same window in the other models: where they agree, the picture is more trustworthy. */
  readonly crossCheck: readonly { readonly model: string; readonly gridKm: number; readonly summary: WeatherSummary }[];
}

export const WEATHER_RULES = {
  /** Rain (mm in the window) below this is "dry": models drizzle a little where nothing fell. */
  dryBelowMm: 0.2,
} as const;

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** The hours that cover [fromS, toS]: from the hour at or before the start to the hour at or after the end. */
export function hoursCovering(hours: readonly WeatherHour[], fromS: number, toS: number): readonly WeatherHour[] {
  const first = Math.floor(fromS / 3600) * 3600, last = Math.ceil(toS / 3600) * 3600;
  return hours.filter((hour) => hour.hourS >= first && hour.hourS <= last);
}

export function summarise(hours: readonly WeatherHour[]): WeatherSummary | null {
  if (hours.length === 0) return null;
  const temps = hours.map((hour) => hour.airTempC), clouds = hours.map((hour) => hour.cloudCoverPct);
  // Rain is an amount over the hour before each mark, so the first hour's (before the session) is left out.
  const rain = hours.slice(1).reduce((sum, hour) => sum + hour.precipitationMm, 0);
  return {
    airMinC: Math.min(...temps),
    airMaxC: Math.max(...temps),
    rainMm: round1(rain),
    cloudMinPct: Math.min(...clouds),
    cloudMaxPct: Math.max(...clouds),
    windMeanKmh: round1(hours.reduce((sum, hour) => sum + hour.windKmh, 0) / hours.length),
  };
}

/** `primary` is shown hour by hour; `others` only as a summary beside it. Null when the primary has no hour in the window. */
export function sessionWeather(primary: WeatherSeries, others: readonly WeatherSeries[], fromS: number, toS: number): SessionWeather | null {
  const hours = hoursCovering(primary.hours, fromS, toS);
  const summary = summarise(hours);
  if (summary === null) return null;
  return {
    model: primary.model,
    gridKm: primary.gridKm,
    latitude: primary.latitude,
    longitude: primary.longitude,
    fromS,
    toS,
    hours,
    summary,
    crossCheck: others.flatMap((series) => {
      const other = summarise(hoursCovering(series.hours, fromS, toS));
      return other === null ? [] : [{ model: series.model, gridKm: series.gridKm, summary: other }];
    }),
  };
}

export const isDry = (summary: WeatherSummary, rules: typeof WEATHER_RULES = WEATHER_RULES): boolean => summary.rainMm < rules.dryBelowMm;
