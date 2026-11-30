// Audace Tech's daily track-temperature CSV → readings (ADR 0025 addendum). Layout, one line a minute:
//   [Data];[Hora];[SF];[IM1];[IM2]
//   05/09/2026;06:46;25;23;23
// A sensor with no reading that minute is an empty cell.

import type { TrackTemperatureReading } from '../../core/weather/track-readings.ts';
import { DataSourceError } from '../source/client.ts';

export interface TrackTemperatureDay {
  readonly sensors: readonly string[];
  readonly readings: readonly TrackTemperatureReading[];
}

export function parseTrackTemperatureCsv(text: string, source: string): TrackTemperatureDay {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((line) => line.trim() !== '');
  const header = (lines[0] ?? '').split(';').map((cell) => cell.trim().replace(/^\[|\]$/g, ''));
  if (header[0] !== 'Data' || header[1] !== 'Hora' || header.length < 3) throw new DataSourceError(`Unexpected track temperature header "${lines[0] ?? ''}"`, source);
  const sensors = header.slice(2);
  const readings: TrackTemperatureReading[] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(';');
    const clock = /^(\d{1,2}):(\d{2})$/.exec((cells[1] ?? '').trim());
    if (clock === null) throw new DataSourceError(`Not a time "${cells[1] ?? ''}"`, source);
    const values = sensors.map((_, i) => {
      const cell = (cells[i + 2] ?? '').trim().replace(',', '.');
      if (cell === '') return null;
      const value = Number(cell);
      return Number.isFinite(value) ? value : null;
    });
    readings.push({ secondOfDay: Number(clock[1]) * 3600 + Number(clock[2]) * 60, sensorsC: values });
  }
  return { sensors, readings };
}
