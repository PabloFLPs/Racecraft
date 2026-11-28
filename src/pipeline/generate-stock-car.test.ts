import { describe, expect, it } from 'vitest';
import type { ChrononResult } from './adapters/chronon-pdf.ts';
import { droppedInRevision } from './generate-stock-car.ts';

const row = (carNumber: string, position: number, classified = true): ChrononResult => ({
  position, carNumber, driver: `D${carNumber}`, team: null, laps: 20, totalTimeSec: 1800, bestLapSec: 81, pitStops: 1, classified, disqualified: false, unlabelled: { afterTeam: null, beforePits: null },
});

describe('droppedInRevision', () => {
  it('names the cars the revision moved down or out; those who only moved up are not listed', () => {
    const original = [row('11', 1), row('38', 2), row('21', 3), row('85', 4)];
    const revised = [row('11', 1), row('21', 2), row('85', 3), row('38', 4, false)];
    expect(droppedInRevision(original, revised)).toEqual([{ driver: '38', from: 2, to: null }]);
  });

  it('a time penalty: from 16th to 27th', () => {
    expect(droppedInRevision([row('85', 16), row('6', 17)], [row('6', 16), row('85', 27)])).toEqual([{ driver: '85', from: 16, to: 27 }]);
  });

  it('nothing changed → nothing listed', () => {
    expect(droppedInRevision([row('1', 1)], [row('1', 1)])).toEqual([]);
  });
});
