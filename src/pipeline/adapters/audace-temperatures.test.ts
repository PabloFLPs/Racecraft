import { describe, expect, it } from 'vitest';
import { listedDays } from '../source/audace-temperatures.ts';
import { DataSourceError } from '../source/client.ts';
import { parseTrackTemperatureCsv } from './audace-temperatures.ts';

// Curvelo, 2026-09-05 (round 8), the first and last lines of the published file.
const SAMPLE = ['[Data];[Hora];[SF];[IM1];[IM2]', '05/09/2026;06:46;25;23;23', '05/09/2026;06:47;25;23;23', '05/09/2026;16:10;45;;45'].join('\r\n');

describe('parseTrackTemperatureCsv', () => {
  it('reads the sensors and a reading a minute; an empty cell is no reading', () => {
    const day = parseTrackTemperatureCsv(SAMPLE, 'test');
    expect(day.sensors).toEqual(['SF', 'IM1', 'IM2']);
    expect(day.readings).toEqual([
      { secondOfDay: 24_360, sensorsC: [25, 23, 23] },
      { secondOfDay: 24_420, sensorsC: [25, 23, 23] },
      { secondOfDay: 58_200, sensorsC: [45, null, 45] },
    ]);
  });
  it('a byte-order mark is fine; another layout throws', () => {
    expect(parseTrackTemperatureCsv(`﻿${SAMPLE}`, 'test').readings).toHaveLength(3);
    expect(() => parseTrackTemperatureCsv('Data;Temp\n1;2', 'test')).toThrow(DataSourceError);
  });
});

describe('listedDays', () => {
  it('the index\'s "csv" days as ISO dates', () => {
    expect([...listedDays({ dias: ['20260905'], csv: ['20260905', '20260906', 'x'] })]).toEqual(['2026-09-05', '2026-09-06']);
    expect(() => listedDays({ dias: [] })).toThrow(DataSourceError);
  });
});
