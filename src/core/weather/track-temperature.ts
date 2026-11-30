// Estimated asphalt surface temperature from weather-model data (ADR 0025, proposed). Nobody measures
// the track at Circuito dos Cristais in public, so this is a physical estimate, not a reading: a thin
// top layer of asphalt that the sun heats and that loses heat to the air (convection, more with wind),
// to the sky (long-wave radiation, more under a clear sky) and to the pavement below it. It is stepped
// minute by minute through the last day of hourly data, so the morning warm-up and the evening lag show.
// Calibrated (ADR 0025 addendum, 2026-11-29) against Audace Tech's measured track temperatures on 35
// Stock Car race days at 9 circuits in 2026: mean absolute error 3.5 °C, 82 % of half-hour readings
// within ±6 °C (leave-one-event-out RMSE 5.1 °C, from 5.4 uncalibrated). Worst when the weather model
// misses clouds or rain.

/** One hour of model weather, as Open-Meteo gives it. */
export interface SurfaceForcing {
  /** Unix seconds at the end of the hour (Open-Meteo's hourly time stamp). */
  readonly timeSec: number;
  readonly airC: number;
  /** Global horizontal irradiance, W/m², mean of the hour that ends at `timeSec`. */
  readonly shortwaveWm2: number;
  /** Wind at 10 m, km/h. */
  readonly windKmh: number;
  readonly cloudPct: number;
}

export const TRACK_TEMPERATURE_MODEL = {
  /** Share of sunlight the asphalt absorbs: fitted, all circuits (0.80–0.85 in every cross-validation fold). */
  absorptivity: 0.85,
  /** Long-wave emissivity of asphalt. */
  emissivity: 0.93,
  /** Heat capacity of the top 5 cm: 2,300 kg/m³ × 920 J/(kg·K) × 0.05 m. */
  layerJPerM2K: 2300 * 920 * 0.05,
  /** Conduction to the pavement below: fitted (12 in every fold; k 1.2 W/(m·K) over ~0.1 m). */
  deepWPerM2K: 12,
  /** Convective coefficient h = a + b·v (v in m/s near the ground). */
  convection: { a: 5.7, b: 3.8 },
  /** Wind near the track surface as a share of the 10 m wind: fitted (0.5 in every fold). */
  windNearGround: 0.5,
  stepSec: 60,
} as const;

/** The fitted constants a circuit or a calibration run may override. */
export interface ModelOptions {
  readonly absorptivity?: number;
  readonly windNearGround?: number;
  readonly deepWPerM2K?: number;
}

const SIGMA = 5.670374419e-8;
const K = 273.15;

/** Sky temperature (K) for long-wave exchange: Swinbank's clear sky, moved towards air temperature by cloud. */
export function skyTemperatureK(airC: number, cloudPct: number): number {
  const air = airC + K;
  const clear = 0.0552 * air ** 1.5;
  const cloud = Math.min(1, Math.max(0, cloudPct / 100));
  return ((1 - cloud) * clear ** 4 + cloud * air ** 4) ** 0.25;
}

/** Net heat into the top layer, W/m², at surface temperature `surfaceC`. */
export function netHeatFlux(surfaceC: number, forcing: Omit<SurfaceForcing, 'timeSec'>, deepC: number, options: ModelOptions = {}): number {
  const m = { ...TRACK_TEMPERATURE_MODEL, ...options };
  const wind = (Math.max(0, forcing.windKmh) / 3.6) * m.windNearGround;
  const absorbed = m.absorptivity * Math.max(0, forcing.shortwaveWm2);
  const convection = (m.convection.a + m.convection.b * wind) * (surfaceC - forcing.airC);
  const longwave = m.emissivity * SIGMA * ((surfaceC + K) ** 4 - skyTemperatureK(forcing.airC, forcing.cloudPct) ** 4);
  const ground = m.deepWPerM2K * (surfaceC - deepC);
  return absorbed - convection - longwave - ground;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * The forcing at any moment: air, wind and cloud interpolated between hourly stamps; sunlight between
 * the middles of the hours it averages (so the noon peak sits at noon, not at the end of the hour).
 */
export function forcingAt(hours: readonly SurfaceForcing[], timeSec: number): Omit<SurfaceForcing, 'timeSec'> {
  const at = (times: readonly number[], pick: (hour: SurfaceForcing) => number): number => {
    const last = hours.length - 1;
    if (timeSec <= (times[0] ?? 0)) return pick(hours[0] as SurfaceForcing);
    if (timeSec >= (times[last] ?? 0)) return pick(hours[last] as SurfaceForcing);
    let i = 0;
    while (i < last - 1 && (times[i + 1] ?? Infinity) < timeSec) i += 1;
    const t0 = times[i] ?? 0, t1 = times[i + 1] ?? t0 + 1;
    return lerp(pick(hours[i] as SurfaceForcing), pick(hours[i + 1] as SurfaceForcing), (timeSec - t0) / (t1 - t0));
  };
  const stamps = hours.map((hour) => hour.timeSec);
  const middles = hours.map((hour) => hour.timeSec - 1800);
  return {
    airC: at(stamps, (hour) => hour.airC),
    windKmh: at(stamps, (hour) => hour.windKmh),
    cloudPct: at(stamps, (hour) => hour.cloudPct),
    shortwaveWm2: at(middles, (hour) => hour.shortwaveWm2),
  };
}

export interface TrackTemperaturePoint { readonly timeSec: number; readonly trackC: number }

/**
 * Steps the top layer through `hours` (sorted, at least 2) and returns a point every `everySec`.
 * The deep pavement sits at the day's mean surface temperature (the classic result for a daily heat
 * cycle), found by running the model twice: first with the mean air temperature, then with the mean
 * surface temperature of that first run. The first hours are a spin-up: start the data a day early.
 * `options`: a circuit's own absorptivity where fitted (places.ts), or a calibration run's constants.
 */
export function trackTemperatureSeries(hours: readonly SurfaceForcing[], everySec = 900, options: ModelOptions = {}): TrackTemperaturePoint[] {
  if (hours.length < 2) return [];
  const sorted = [...hours].sort((a, b) => a.timeSec - b.timeSec);
  const start = (sorted[0] as SurfaceForcing).timeSec;
  const end = (sorted[sorted.length - 1] as SurfaceForcing).timeSec;
  const m = TRACK_TEMPERATURE_MODEL;
  const run = (deepC: number): TrackTemperaturePoint[] => {
    const points: TrackTemperaturePoint[] = [];
    let surface = (sorted[0] as SurfaceForcing).airC;
    for (let t = start; t <= end; t += m.stepSec) {
      if ((t - start) % everySec === 0) points.push({ timeSec: t, trackC: Math.round(surface * 10) / 10 });
      surface += (netHeatFlux(surface, forcingAt(sorted, t), deepC, options) * m.stepSec) / m.layerJPerM2K;
    }
    return points;
  };
  const meanAir = sorted.reduce((sum, hour) => sum + hour.airC, 0) / sorted.length;
  const first = run(meanAir);
  const lastDay = first.filter((point) => point.timeSec >= end - 86_400);
  const meanSurface = lastDay.reduce((sum, point) => sum + point.trackC, 0) / Math.max(1, lastDay.length);
  return run(meanSurface);
}

/** The point nearest `timeSec`, or null when the series doesn't reach it (more than one step away). */
export function trackTemperatureAt(series: readonly TrackTemperaturePoint[], timeSec: number, toleranceSec = 900): TrackTemperaturePoint | null {
  let best: TrackTemperaturePoint | null = null;
  for (const point of series) {
    if (best === null || Math.abs(point.timeSec - timeSec) < Math.abs(best.timeSec - timeSec)) best = point;
  }
  return best !== null && Math.abs(best.timeSec - timeSec) <= toleranceSec ? best : null;
}

/** The warmest point between two moments (inclusive), or null when none falls inside. */
export function warmest(series: readonly TrackTemperaturePoint[], fromSec: number, toSec: number): TrackTemperaturePoint | null {
  let best: TrackTemperaturePoint | null = null;
  for (const point of series) {
    if (point.timeSec < fromSec || point.timeSec > toSec) continue;
    if (best === null || point.trackC > best.trackC) best = point;
  }
  return best;
}
