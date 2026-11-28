import { access, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseLapsCsv, splitCsvLine } from './chronon-csv.ts';
import { ChrononParseError, lapCountMismatches, parseResults, readTextItems } from './chronon-pdf.ts';

const HEADER = '"Time of Day","Lap","LeadLap","Lap Tm","Speed","S1","S1 Tm","S2","S2 Tm","S3","S3 Tm","SPT","SPT Tm"';
// Round 6 race 2, the winner's first laps as published (lap 7: into the pits, no S3; lap 8: out, no S1).
const SAMPLE = [
  HEADER,
  '121 - FELIPE BAPTISTA - Stock Car Pro',
  '"12:29:19.454","1","1","1:33.532","132,519","0,0","29.586","0,0","27.382","0,0","36.564","180,3","0.599"',
  '"12:39:57.497","7","7","1:34.508","131,151","0,0","26.898","0,0","27.161","","","205,3","0.526"',
  '"12:41:57.908","8","8","2:00.411","102,937","","","0,0","27.443","0,0","36.327","",""',
  '0 - CACA BUENO - Stock Car Pro',
  '"12:29:25.100","1","1","1:39.178","124,970","0,0","30.100","0,0","29.000","0,0","40.078","178,0","0.607"',
].join('\r\n');

describe('splitCsvLine', () => {
  it('splits quoted and bare cells, keeping empty ones', () => {
    expect(splitCsvLine('"a","","1,5",b')).toEqual(['a', '', '1,5', 'b']);
  });
});

describe('parseLapsCsv', () => {
  it('reads cars, laps, sectors, time of day and the speed trap; a lap with no S3 is the pit lap', () => {
    const sheet = parseLapsCsv(SAMPLE.replace(/"7","7"/, '"2","2"').replace(/"8","8"/, '"3","3"'));
    expect(sheet.cars.map((car) => [car.carNumber, car.name, car.laps.length])).toEqual([['121', 'FELIPE BAPTISTA', 3], ['0', 'CACA BUENO', 1]]);
    expect(sheet.cars[0]?.laps[0]).toEqual({ lap: 1, pit: false, timeOfDaySec: 44959.454, lapTimeSec: 93.532, sectorsSec: [29.586, 27.382, 36.564], speedKmh: 180.3, page: 0 });
    expect(sheet.cars[0]?.laps.map((lap) => [lap.lap, lap.pit, lap.sectorsSec[0], lap.sectorsSec[2]])).toEqual([[1, false, 29.586, 36.564], [2, true, 26.898, null], [3, false, null, 36.327]]);
  });

  it('ignores the byte-order mark the real file starts with', () => {
    expect(parseLapsCsv(`\uFEFF${SAMPLE.replace(/"7","7"/, '"2","2"').replace(/"8","8"/, '"3","3"')}`).cars).toHaveLength(2);
  });

  it('throws on a missing column, a skipped lap or a repeated car, instead of guessing', () => {
    expect(() => parseLapsCsv(SAMPLE.replace('"SPT",', '"XYZ",'))).toThrow(ChrononParseError);
    expect(() => parseLapsCsv(SAMPLE)).toThrow(/skips from lap 1 to 7/);
    expect(() => parseLapsCsv(`${SAMPLE}\r\n0 - CACA BUENO - Stock Car Pro`)).toThrow(/appears twice/);
  });
});

const cache = join(resolve(fileURLToPath(new URL('../../..', import.meta.url))), '.cache', 'stockcar', '2026');
const csvPath = join(cache, 'SP26_6_P2_LAPS_CSV.csv');
const present = await access(csvPath).then(() => true, () => false);

describe.skipIf(!present)('round 6 race 2 (real laps CSV in .cache/stockcar/2026/)', () => {
  it('27 cars; every lap count and pit count agrees with the results sheet', async () => {
    const sheet = parseLapsCsv(await readFile(csvPath, 'utf8'));
    const results = parseResults(await readTextItems(join(cache, 'SP26_6_P2_RES.pdf')));
    expect(sheet.cars).toHaveLength(27);
    expect(lapCountMismatches(sheet, results).filter((row) => row.lapSheet > 0)).toEqual([]);
    const winner = sheet.cars.find((car) => car.carNumber === '121');
    expect(winner?.laps).toHaveLength(32);
    expect(winner?.laps.filter((lap) => lap.pit).map((lap) => lap.lap)).toEqual([7]);
  });
});
