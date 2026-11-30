// Re-runs the track-temperature calibration (ADR 0025 addendum) on a machine that reaches Open-Meteo and
// Audace Tech (a Mac or CI): every Stock Car race day in CHRONON_RACES with measured readings, the model on
// ECMWF IFS archive weather (the day before as spin-up), a grid of the fitted constants, and a
// leave-one-event-out check. Prints the table; changes nothing.
//   node scripts/calibrate-track-temperature.ts
// The 2026-11-29 fit used every event day (practice included) and Open-Meteo's archived best-match forecast,
// so this run (race days, ECMWF IFS archive) gives close but not identical numbers.
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { trackTemperatureAt, trackTemperatureSeries, TRACK_TEMPERATURE_MODEL, type ModelOptions, type SurfaceForcing } from '../src/core/weather/track-temperature.ts';
import { parseTrackTemperatureCsv } from '../src/pipeline/adapters/audace-temperatures.ts';
import { readOpenMeteoDay } from '../src/pipeline/adapters/open-meteo.ts';
import { ensureTrackTemperatures, trackTemperatureCachePath } from '../src/pipeline/source/audace-temperatures.ts';
import { CHRONON_RACES, racePlace } from '../src/pipeline/source/chronon.ts';
import { openMeteoDay } from '../src/pipeline/source/open-meteo.ts';

const cacheDir = join(import.meta.dirname, '..', '.cache');
const MODEL = { model: 'ecmwf_ifs', gridKm: 9 } as const;
const dayBefore = (iso: string): string => new Date(Date.parse(`${iso}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

interface Day { readonly event: string; readonly dateIso: string; readonly hours: SurfaceForcing[]; readonly measured: readonly (readonly [number, number])[] }

const races = [...new Map(CHRONON_RACES.map((race) => [race.dateIso, race])).values()];
await ensureTrackTemperatures(races.map((race) => race.dateIso), cacheDir, false);
const days: Day[] = [];
for (const race of races) {
  const place = racePlace(race);
  if (place === null) continue;
  let text: string;
  try {
    text = await readFile(trackTemperatureCachePath(cacheDir, race.dateIso), 'utf8');
  } catch {
    continue;
  }
  const readings = parseTrackTemperatureCsv(text, race.dateIso).readings;
  // Half-hour means of the per-minute sensor mean, kept when at least 10 minutes read.
  const bins = new Map<number, number[]>();
  for (const reading of readings) {
    const read = reading.sensorsC.filter((value): value is number => value !== null);
    if (read.length === 0) continue;
    const bin = Math.floor(reading.secondOfDay / 1800) * 1800 + 900;
    bins.set(bin, [...(bins.get(bin) ?? []), read.reduce((a, b) => a + b, 0) / read.length]);
  }
  const measured = [...bins].filter(([, values]) => values.length >= 10).map(([s, values]) => [s, values.reduce((a, b) => a + b, 0) / values.length] as const);
  const series = await Promise.all([dayBefore(race.dateIso), race.dateIso].map(async (iso) => readOpenMeteoDay(await openMeteoDay(cacheDir, place, iso, MODEL.model, false), MODEL.model, MODEL.gridKm, iso)));
  const hours = series.flatMap((day, i) => day.hours.map((hour) => ({ timeSec: hour.hourS + (i - 1) * 86_400, airC: hour.airTempC, shortwaveWm2: hour.radiationWm2, windKmh: hour.windKmh, cloudPct: hour.cloudCoverPct })));
  if (measured.length >= 8) days.push({ event: race.roundSlug, dateIso: race.dateIso, hours, measured });
}

if (days.length === 0) {
  console.error('No race day with both readings and weather in .cache/: run node scripts/fetch-chronon.ts and npm run data first.');
  process.exit(1);
}

const errors = (options: ModelOptions, only?: (day: Day) => boolean): number[] =>
  days.filter((day) => only?.(day) ?? true).flatMap((day) => {
    const series = trackTemperatureSeries(day.hours, 900, options);
    return day.measured.flatMap(([s, value]) => {
      const point = trackTemperatureAt(series, s);
      return point === null ? [] : [point.trackC - value];
    });
  });
const rmse = (e: readonly number[]): number => Math.sqrt(e.reduce((a, x) => a + x * x, 0) / Math.max(1, e.length));
const mae = (e: readonly number[]): number => e.reduce((a, x) => a + Math.abs(x), 0) / Math.max(1, e.length);
const within6 = (e: readonly number[]): number => e.filter((x) => Math.abs(x) <= 6).length / Math.max(1, e.length);

const grid: ModelOptions[] = [];
for (const absorptivity of [0.8, 0.85, 0.9, 0.95]) for (const windNearGround of [0.5, 0.75, 1]) for (const deepWPerM2K of [5, 8, 12]) grid.push({ absorptivity, windNearGround, deepWPerM2K });
const label = (o: ModelOptions): string => `abs ${o.absorptivity} wind ${o.windNearGround} deep ${o.deepWPerM2K}`;

console.info(`${days.length} race day(s) with readings, ${days.reduce((a, d) => a + d.measured.length, 0)} half-hours`);
const current = errors({});
console.info(`current (${label(TRACK_TEMPERATURE_MODEL)}): RMSE ${rmse(current).toFixed(2)} °C, MAE ${mae(current).toFixed(2)}, within ±6 °C ${(within6(current) * 100).toFixed(0)}%`);
const ranked = grid.map((options) => ({ options, e: errors(options) })).sort((a, b) => rmse(a.e) - rmse(b.e));
for (const { options, e } of ranked.slice(0, 5)) console.info(`  ${label(options)}: RMSE ${rmse(e).toFixed(2)}, MAE ${mae(e).toFixed(2)}, ±6 ${(within6(e) * 100).toFixed(0)}%`);
const events = [...new Set(days.map((day) => day.event))];
const held = events.flatMap((event) => {
  const best = grid.map((options) => ({ options, score: rmse(errors(options, (day) => day.event !== event)) })).sort((a, b) => a.score - b.score)[0];
  return best === undefined ? [] : errors(best.options, (day) => day.event === event);
});
console.info(`leave-one-event-out RMSE ${rmse(held).toFixed(2)} °C (current constants: ${rmse(current).toFixed(2)})`);
