// Chronon's "Laps (CSV)" export (ADR 0017 addendum 2026-11-28 (2)): the same lap table as the VAV PDF, used
// when a race's lap PDF is missing (round 6's main race: the PDF answers 404 and the listing links round
// 2's file, but the CSV is the round's own). Checked against round 6's sprint, where both exist: all 470
// laps identical (lap, pit, lap time, three sectors, time of day, speed trap). What the CSV lacks is the
// lapchart, so lap 0 (the start order) is unknown.
//
// Layout: one header row, then per car a bare line "121 - FELIPE BAPTISTA - Stock Car Pro" followed by
// one quoted row per lap. The PDF marks a pit lap with "p"; the CSV has no mark, but the same lap is the
// one with no S3 time (the car left the track before the last timing line), on every car of the check.

import { type ChrononCar, type ChrononLap, type ChrononLapSheet, ChrononParseError, parseClock, parseDecimal } from './chronon-pdf.ts';

const COLUMNS = { timeOfDay: 'Time of Day', lap: 'Lap', lapTime: 'Lap Tm', s1: 'S1 Tm', s2: 'S2 Tm', s3: 'S3 Tm', speedTrap: 'SPT' } as const;
const CAR_LINE = /^(\d{1,3})\s+-\s+(.+?)\s+-\s+.+$/;

/** One CSV line → its cells; quotes are optional, no cell in these files contains a quote. */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = '', quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else cell += char;
  }
  cells.push(cell);
  return cells;
}

export function parseLapsCsv(text: string): ChrononLapSheet {
  // Chronon's export starts with a UTF-8 byte-order mark, which Node keeps when reading as text.
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim() !== '');
  const header = lines[0] === undefined ? [] : splitCsvLine(lines[0]);
  const index = Object.fromEntries(Object.entries(COLUMNS).map(([key, name]) => [key, header.indexOf(name)])) as Record<keyof typeof COLUMNS, number>;
  const absent = Object.entries(index).filter(([, at]) => at < 0).map(([key]) => COLUMNS[key as keyof typeof COLUMNS]);
  if (absent.length > 0) throw new ChrononParseError(`Laps CSV: missing column(s) ${absent.join(', ')}`, { line: lines[0] ?? '' });
  const cars: { carNumber: string; name: string; laps: ChrononLap[] }[] = [];
  for (const line of lines.slice(1)) {
    const car = CAR_LINE.exec(line.trim());
    if (car !== null && !line.trimStart().startsWith('"')) {
      const [, carNumber = '', name = ''] = car;
      if (cars.some((other) => other.carNumber === carNumber)) throw new ChrononParseError(`Laps CSV: car ${carNumber} appears twice`, { line });
      cars.push({ carNumber, name, laps: [] });
      continue;
    }
    const current = cars.at(-1);
    if (current === undefined) throw new ChrononParseError('Laps CSV: a lap row before any car', { line });
    const cells = splitCsvLine(line);
    const cell = (key: keyof typeof COLUMNS): string => cells[index[key]] ?? '';
    const lap = Number(cell('lap'));
    if (!Number.isInteger(lap) || lap < 1) throw new ChrononParseError(`Laps CSV: not a lap number "${cell('lap')}"`, { line });
    const s3 = parseClock(cell('s3'));
    current.laps.push({
      lap,
      pit: s3 === null,
      timeOfDaySec: parseClock(cell('timeOfDay')),
      lapTimeSec: parseClock(cell('lapTime')),
      sectorsSec: [parseClock(cell('s1')), parseClock(cell('s2')), s3],
      speedKmh: parseDecimal(cell('speedTrap')),
      page: 0,
    });
  }
  for (const car of cars) {
    car.laps.forEach((lap, i) => {
      if (lap.lap !== i + 1) throw new ChrononParseError(`Laps CSV: car ${car.carNumber} skips from lap ${i} to ${lap.lap}`);
    });
  }
  const sheet: ChrononCar[] = cars;
  return { cars: sheet, pagesWithoutTable: [] };
}
