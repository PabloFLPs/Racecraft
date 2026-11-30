// Measured track temperatures over a session (ADR 0025 addendum): Audace Tech's minute readings from
// several sensors, reduced to what a page shows: the session's range and mean of the per-minute
// average of the sensors that read.

export interface TrackTemperatureReading {
  /** Local time of day, seconds. */
  readonly secondOfDay: number;
  /** One value per sensor; null where it did not read. */
  readonly sensorsC: readonly (number | null)[];
}

export interface TrackTemperatureRange {
  readonly minC: number;
  readonly maxC: number;
  readonly meanC: number;
  /** Minutes with at least one reading. */
  readonly minutes: number;
}

const round = (value: number): number => Math.round(value * 10) / 10;

/** Range and mean between two times of day (inclusive); null when fewer than `minMinutes` minutes read. */
export function trackTemperatureRange(readings: readonly TrackTemperatureReading[], fromS: number, toS: number, minMinutes = 5): TrackTemperatureRange | null {
  const values = readings.flatMap((reading) => {
    if (reading.secondOfDay < fromS || reading.secondOfDay > toS) return [];
    const read = reading.sensorsC.filter((value): value is number => value !== null);
    return read.length === 0 ? [] : [read.reduce((sum, value) => sum + value, 0) / read.length];
  });
  if (values.length < minMinutes) return null;
  return {
    minC: round(Math.min(...values)),
    maxC: round(Math.max(...values)),
    meanC: round(values.reduce((sum, value) => sum + value, 0) / values.length),
    minutes: values.length,
  };
}
