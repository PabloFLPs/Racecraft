// Synthetic text items laid out like Chronon's Orbits sheets (no real PDF in the repo). The real-file
// check is at the bottom and runs only when the PDFs are in .cache/stockcar/2026/.
import { access, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { timingStints } from '../../core/race/timing.ts';
import {
  ChrononParseError,
  lapCountMismatches,
  parseClock,
  parseDecimal,
  parseLapCell,
  parseLapSheet,
  parseResults,
  readTextItems,
  toTimingSession,
  type TextItem,
} from './chronon-pdf.ts';

const CHAR = 4.2; // approximate glyph width at the sheets' font size
const COLUMNS = [['Lap', 0], ['Time of Day', 26], ['Lap Time', 84], ['S1', 122], ['S2', 152], ['S3', 182], ['Speed', 212], ['Diff', 238], ['Gap', 262]] as const;

const item = (page: number, str: string, x: number, y: number): TextItem => ({ page, str, x, y, width: str.length * CHAR });

/** Header row of one table at slot origin x0; `splitTimeOfDay` emits "Time", "of", "Day" separately. */
function headerRow(page: number, x0: number, y: number, splitTimeOfDay = false): TextItem[] {
  return COLUMNS.flatMap(([name, offset]) => {
    if (name === 'Time of Day' && splitTimeOfDay) return [item(page, 'Time', x0 + offset, y), item(page, 'of', x0 + offset + 20, y), item(page, 'Day', x0 + offset + 30, y)];
    return [item(page, name, x0 + offset, y)];
  });
}

/** One lap row: values right-aligned to the end of their header, as Orbits prints numbers. */
function row(page: number, x0: number, y: number, cells: readonly string[]): TextItem[] {
  return cells.flatMap((cell, index) => {
    if (cell === '') return [];
    const [name, offset] = COLUMNS[index] as (typeof COLUMNS)[number];
    const headerEnd = x0 + offset + name.length * CHAR;
    return [item(page, cell, index === 0 ? x0 : headerEnd - cell.length * CHAR, y)];
  });
}

const LEFT = 30;
const RIGHT = 310;

function twoCarPage(): TextItem[] {
  return [
    item(1, '1ª Etapa Stock Car Pro Series', 200, 800),
    item(1, '(73) ENZO ELIAS', LEFT, 760), item(1, '(38) ZEZINHO MUGGIATI', RIGHT, 760),
    ...headerRow(1, LEFT, 745), ...headerRow(1, RIGHT, 745, true),
    ...row(1, LEFT, 730, ['1', '10:30:15.157', '1:26.299', '29.424', '20.484', '36.391', '133,2', '+4.311', '-3.832']),
    ...row(1, LEFT, 718, ['2', '10:31:37.624', '1:22.467', '25.630', '20.440', '36.397', '207,3', '+0.479', '+0.022']),
    ...row(1, LEFT, 706, ['p3', '10:33:30.113', '1:52.489', '25.685', '20.446', '66.358', '208,8', '+30.501', '-0.014']),
    ...row(1, RIGHT, 730, ['1', '10:30:16.000', '1:27.142', '29.900', '20.600', '36.642', '132,0', '+5.154', '-0.843']),
    ...row(1, RIGHT, 718, ['2', '10:31:38.700', '1:22.700', '25.700', '20.500', '36.500', '206,9', '+0.712', '+1.076']),
    item(1, 'ASSINADO DIGITALMENTE POR:', LEFT, 60), item(1, 'Page 1/2', 500, 40),
  ];
}

describe('cell values', () => {
  it('reads lap times, times of day and sectors', () => {
    expect(parseClock('1:22.976')).toBeCloseTo(82.976, 6);
    expect(parseClock('29.987')).toBeCloseTo(29.987, 6);
    expect(parseClock('16:14:02.171')).toBeCloseTo(16 * 3600 + 14 * 60 + 2.171, 6);
    expect(parseClock('')).toBeNull();
    expect(() => parseClock('1:2x.000')).toThrow(ChrononParseError);
  });

  it('reads decimal commas and the pit prefix', () => {
    expect(parseDecimal('242,2')).toBeCloseTo(242.2, 6);
    expect(() => parseDecimal('2,4,2')).toThrow(ChrononParseError);
    expect(parseLapCell('p17')).toEqual({ lap: 17, pit: true });
    expect(parseLapCell('17')).toEqual({ lap: 17, pit: false });
    expect(parseLapCell('Lap')).toBeNull();
  });
});

describe('parseLapSheet', () => {
  it('reads two tables side by side, a split "Time of Day" header, pit laps and decimal commas', () => {
    const sheet = parseLapSheet(twoCarPage());
    expect(sheet.cars.map((car) => [car.carNumber, car.name, car.laps.length])).toEqual([['73', 'ENZO ELIAS', 3], ['38', 'ZEZINHO MUGGIATI', 2]]);
    const lap3 = sheet.cars[0]?.laps[2];
    expect(lap3).toMatchObject({ lap: 3, pit: true, page: 1 });
    expect(lap3?.lapTimeSec).toBeCloseTo(112.489, 6);
    expect(lap3?.sectorsSec[2]).toBeCloseTo(66.358, 6);
    expect(lap3?.speedKmh).toBeCloseTo(208.8, 6);
    expect(sheet.cars[1]?.laps[0]?.timeOfDaySec).toBeCloseTo(10 * 3600 + 30 * 60 + 16, 6);
  });

  it('continues a car whose rows carry on in the next table, and starts a car stacked below another', () => {
    const page2: TextItem[] = [
      ...headerRow(2, LEFT, 745),
      ...row(2, LEFT, 730, ['3', '10:33:01.000', '1:22.300', '25.600', '20.400', '36.300', '207,0', '+0.300', '+0.100']),
      item(2, '(21) THIAGO CAMILO', LEFT, 700),
      ...headerRow(2, LEFT, 688),
      ...row(2, LEFT, 676, ['1', '10:30:17.000', '1:28.000', '30.000', '21.000', '37.000', '131,0', '+6.000', '-0.900']),
    ];
    const sheet = parseLapSheet([...twoCarPage(), ...page2]);
    expect(sheet.cars.find((car) => car.carNumber === '38')?.laps.map((lap) => lap.lap)).toEqual([1, 2, 3]);
    expect(sheet.cars.find((car) => car.carNumber === '21')?.laps.map((lap) => lap.lap)).toEqual([1]);
  });

  it('lists pages without a lap table instead of dropping them unseen', () => {
    const summary = [item(3, 'Ideal Lap', 30, 760), item(3, '1 73 ENZO ELIAS 1:21.900', 30, 740)];
    expect(parseLapSheet([...twoCarPage(), ...summary]).pagesWithoutTable).toEqual([3]);
  });

  it('throws a typed error with the page and the line for an unreadable row', () => {
    const broken = [...twoCarPage().filter((entry) => entry.str !== '1:22.467'), ...row(1, LEFT, 718, ['', '', '1:2?.467'])];
    expect(() => parseLapSheet(broken)).toThrow(/Lap Time.*page 1/);
  });

  it('throws when a lap is missing from a car (never skips silently)', () => {
    const gap = twoCarPage().map((entry) => (entry.str === 'p3' ? { ...entry, str: 'p4' } : entry));
    expect(() => parseLapSheet(gap)).toThrow(/Car 73: lap 4 after lap 2/);
  });

  it('throws when rows come before any car header', () => {
    const headless = twoCarPage().filter((entry) => !entry.str.startsWith('('));
    expect(() => parseLapSheet(headless)).toThrow(ChrononParseError);
  });
});

const RES_X = { Pos: 20, '#': 45, Driver: 70, Team: 190, Laps: 300, Total: 330, Avg: 385, Diff: 430, Gap: 465, Best: 495, BestSpd: 545, In: 595 } as const;

const at = (str: string, x: number, y: number): TextItem => item(1, str, x, y);

function resultsItems(): TextItem[] {
  const header = [at('Pos', RES_X.Pos, 700), at('#', RES_X['#'], 700), at('Driver', RES_X.Driver, 700), at('Team', RES_X.Team, 700), at('Laps', RES_X.Laps, 700),
    at('Total Time', RES_X.Total, 700), at('Avg (km/h)', RES_X.Avg, 700), at('Diff', RES_X.Diff, 700), at('Gap', RES_X.Gap, 700), at('Best Lap', RES_X.Best, 700),
    at('BestSpd (km/h)', RES_X.BestSpd, 700), at('In Pits', RES_X.In, 700)];
  const line = (y: number, cells: Partial<Record<keyof typeof RES_X, string>>) => Object.entries(cells).map(([key, value]) => at(value, RES_X[key as keyof typeof RES_X], y));
  return [
    at('1ª Etapa Stock Car Pro Series', 200, 780),
    ...header,
    ...line(680, { Pos: '1', '#': '73', Driver: 'ENZO ELIAS', Team: 'AMATTHEIS/TMG', Laps: '23', Total: '32:13.217', Avg: '142,62', Best: '1:21.988', BestSpd: '146,22', In: '1' }),
    ...line(668, { Pos: '2', '#': '38', Driver: 'ZEZINHO MUGGIATI', Team: 'TEAM RC', Laps: '23', Total: '32:15.273', Avg: '142,47', Diff: '2.056', Gap: '2.056', Best: '1:22.094', BestSpd: '146,03', In: '1' }),
    at('Not classified - 17 laps minimum', 20, 640),
    ...line(628, { '#': '21', Driver: 'THIAGO CAMILO', Team: 'MERCADO LIVRE', Laps: '9', Best: '1:22.900', In: '0' }),
  ];
}

describe('parseResults', () => {
  it('reads classified rows and the not-classified section', () => {
    const results = parseResults(resultsItems());
    expect(results.map((entry) => [entry.position, entry.carNumber, entry.laps, entry.classified])).toEqual([[1, '73', 23, true], [2, '38', 23, true], [null, '21', 9, false]]);
    expect(results[0]?.totalTimeSec).toBeCloseTo(32 * 60 + 13.217, 6);
    expect(results[0]).toMatchObject({ driver: 'ENZO ELIAS', team: 'AMATTHEIS/TMG', pitStops: 1 });
  });

  it('flags cars whose lap count differs between the two sheets', () => {
    const sheet = parseLapSheet(twoCarPage());
    expect(lapCountMismatches(sheet, parseResults(resultsItems()))).toEqual([
      { carNumber: '73', lapSheet: 3, results: 23 },
      { carNumber: '38', lapSheet: 2, results: 23 },
      { carNumber: '21', lapSheet: 0, results: 9 },
    ]);
  });

  it('throws when there is no result table', () => {
    expect(() => parseResults([item(1, 'Page 1/1', 500, 40)])).toThrow(/No result rows/);
  });
});

describe('toTimingSession', () => {
  it('feeds the timing-only core: car numbers as drivers, pit laps as stint ends', () => {
    const session = toTimingSession(parseLapSheet(twoCarPage()));
    expect(session.series).toBe('stock-car');
    expect(timingStints(session)['73']).toEqual([{ stint: 1, fromLap: 1, toLap: 3 }]);
    expect(session.laps.find((lap) => lap.driver === '38' && lap.lap === 2)?.crossingSec).toBeCloseTo(10 * 3600 + 31 * 60 + 38.7, 6);
  });
});

// ---------- a real PDF file built from the synthetic items ----------

const escapePdf = (text: string): string => text.replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)');

/** A minimal PDF 1.4 (Helvetica 8 pt, uncompressed): enough to run pdf.js on the same layout. */
function minimalPdf(items: readonly TextItem[]): string {
  const pages = [...new Set(items.map((entry) => entry.page))].sort((a, b) => a - b);
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  const kids: number[] = [];
  for (const page of pages) {
    const content = items.filter((entry) => entry.page === page).map((entry) => `BT /F1 8 Tf ${entry.x} ${entry.y} Td (${escapePdf(entry.str)}) Tj ET`).join('\n');
    kids.push(objects.length + 1);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length + 2} 0 R >>`);
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.map((kid) => `${kid} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = out.length;
    out += `${index + 1} 0 obj ${body} endobj\n`;
    return offset;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  return `${out}trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}

describe('readTextItems → parseLapSheet on a real PDF file (pdf.js widths, not the synthetic ones)', () => {
  it('reads the same cars and laps back', async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'racecraft-pdf-')), 'synthetic_VAV.pdf');
    await writeFile(path, minimalPdf(twoCarPage()), 'latin1');
    const sheet = parseLapSheet(await readTextItems(path));
    expect(sheet.cars.map((car) => [car.carNumber, car.laps.map((lap) => `${lap.pit ? 'p' : ''}${lap.lap}`).join(' ')])).toEqual([['73', '1 2 p3'], ['38', '1 2']]);
    expect(sheet.cars[1]?.laps[1]?.sectorsSec[0]).toBeCloseTo(25.7, 6);
    expect(sheet.cars[0]?.laps[0]?.speedKmh).toBeCloseTo(133.2, 6);
  });
});

// ---------- the real files, when present ----------

const repoRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const vav = join(repoRoot, '.cache', 'stockcar', '2026', 'SP26_1_P2_VAV.pdf');
const res = join(repoRoot, '.cache', 'stockcar', '2026', 'SP26_1_P2_RES.pdf');
const present = await access(vav).then(() => true, () => false);

describe.skipIf(!present)('Curvelo 2026 round 1, race 2 (real Chronon PDFs in .cache/stockcar/2026/)', () => {
  it('reads the winner\'s first lap as printed (checked by eye against the sheet, 2026-11-24)', async () => {
    const sheet = parseLapSheet(await readTextItems(vav));
    const fraga = sheet.cars.find((car) => car.carNumber === '1');
    expect(fraga?.name).toBe('FELIPE FRAGA');
    const first = fraga?.laps[0];
    expect(first?.lapTimeSec).toBeCloseTo(87.942, 3);
    expect(first?.sectorsSec[0]).toBeCloseTo(29.987, 3);
    expect(first?.speedKmh).toBeCloseTo(131.8, 1);
    expect(fraga?.laps.length).toBe(35);
  });

  it('matches the classification\'s lap counts, or reports every car that differs', async () => {
    const sheet = parseLapSheet(await readTextItems(vav));
    const results = parseResults(await readTextItems(res));
    expect(results[0]).toMatchObject({ position: 1, carNumber: '1', laps: 35 });
    expect(lapCountMismatches(sheet, results)).toEqual([]);
  });
});

if (!present) {
  // Vitest prints the describe as skipped; this says why.
  console.info(`Chronon integration test skipped: ${vav} not found (see ROADMAP 8.3 for the files to download).`);
}
