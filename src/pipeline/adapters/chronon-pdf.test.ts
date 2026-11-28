// Synthetic text items laid out like Chronon's Orbits sheets (no real PDF in the repo). The real-file
// check is at the bottom and runs only when the PDFs are in .cache/stockcar/2026/.
import { access, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { lapChartFromCrossings, timingStints } from '../../core/race/timing.ts';
import {
  ChrononParseError,
  lapCountMismatches,
  joinAnnouncementLines,
  parseAnnouncements,
  parseLapChart,
  parseClock,
  parseDecimal,
  parseLapCell,
  parseLapSheet,
  parseQualifying,
  parseResults,
  readTextItems,
  toQualifyingRows,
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

// Laid out as on the real RES sheets (Curvelo 2026 round 1): the header spreads over three baselines
// ("Team" 6 pt lower, "(km/h)" and "Lap" lower still), an unlabelled letter after the team, an
// unlabelled whole number left of "In Pits", and long team names wrapped above and below the row.
const at = (str: string, x: number, y: number, page = 1): TextItem => item(page, str, x, y);
const words = (text: string, x: number, y: number, page = 1): TextItem[] => {
  const out: TextItem[] = [];
  let cursor = x;
  for (const word of text.split(' ')) {
    out.push(at(word, cursor, y, page));
    cursor += (word.length + 1) * CHAR;
  }
  return out;
};

function resultsHeader(y: number): TextItem[] {
  return [
    ...words('Pos # Driver', 11, y).map((word, index) => ({ ...word, x: [11, 32, 47][index] ?? word.x })),
    at('Laps', 307, y), at('Total', 331, y), at('Time', 356, y), at('Avg', 385, y), at('Diff', 419, y), at('Gap', 454, y),
    at('Best', 489, y), at('BestSpd', 519, y), at('In', 555, y), at('Pits', 574, y),
    at('Team', 157, y - 6),
    at('(km/h)', 379, y - 12), at('Lap', 491, y - 12), at('(km/h)', 519, y - 12),
  ];
}

/** A row as printed: right-aligned numbers end where the real ones do. */
function resultRow(y: number, cells: { pos?: string; car: string; driver: string; team?: string; code?: string; laps: string; total?: string; avg?: string; diff?: string; gap?: string; best?: string; bestSpd: string; bestLapNumber: string; pits: string }, page = 1): TextItem[] {
  const right = (text: string, end: number): TextItem[] => words(text, end - text.length * CHAR, y, page);
  return [
    ...(cells.pos === undefined ? [] : right(cells.pos, 24)),
    ...right(cells.car, 42),
    ...words(cells.driver, 47, y, page),
    ...(cells.team === undefined ? [] : words(cells.team, 157, y, page)),
    ...(cells.code === undefined ? [] : right(cells.code, 290)),
    ...right(cells.laps, 322), ...(cells.total === undefined ? [] : right(cells.total, 370)), ...(cells.avg === undefined ? [] : right(cells.avg, 402)),
    ...(cells.diff === undefined ? [] : right(cells.diff, 440)), ...(cells.gap === undefined ? [] : right(cells.gap, 474)),
    ...(cells.best === undefined ? [] : right(cells.best, 512)), ...right(cells.bestSpd, 548), ...right(cells.bestLapNumber, 566), ...right(cells.pits, 588),
  ];
}

function resultsItems(): TextItem[] {
  return [
    at('1ª Etapa Stock Car Pro Series', 213, 724),
    ...resultsHeader(659),
    ...resultRow(632, { pos: '1', car: '73', driver: 'ENZO ELIAS', team: 'AMATTHEIS/TMG', code: 'S', laps: '23', total: '32:13.217', avg: '142,62', best: '1:21.988', bestSpd: '146,22', bestLapNumber: '9', pits: '1' }),
    ...resultRow(617, { pos: '2', car: '38', driver: 'ZEZINHO MUGGIATI', team: 'TEAM RC', code: 'Q', laps: '23', total: '32:15.273', avg: '142,47', diff: '2.056', gap: '2.056', best: '1:22.094', bestSpd: '146,03', bestLapNumber: '10', pits: '1' }),
    ...words('MERCADO LIVRE RACING', 157, 603),
    ...resultRow(597, { pos: '3', car: '21', driver: 'THIAGO CAMILO', code: 'S', laps: '23', total: '32:19.781', avg: '142,14', diff: '6.564', gap: '4.508', best: '1:22.155', bestSpd: '145,92', bestLapNumber: '8', pits: '1' }),
    ...words('TEAM', 157, 591),
    ...resultRow(576, { pos: '4', car: '121', driver: 'FELIPE BAPTISTA', team: 'STERLING RACING', code: 'Q', laps: '22', total: '31:40.181', avg: '138,80', diff: '1 Lap', gap: '1 Lap', best: '1:21.914', bestSpd: '146,35', bestLapNumber: '11', pits: '1' }),
    ...words('Not classified - 17 laps minimum', 11, 230),
    ...resultRow(211, { car: '90', driver: 'RICARDO MAURICIO', team: 'VALDA-CAVALEIRO', code: '1', laps: '8', total: '22:34.272', avg: '70,82', diff: '15 Laps', gap: '14 Laps', best: '1:23.523', bestSpd: '143,53', bestLapNumber: '8', pits: '1' }),
    ...resultRow(190, { car: '26', driver: 'RAFAEL MARTINS', team: 'SG28 BY RTR', laps: '4', total: '5:58.262', avg: '133,85', diff: '31 Laps', gap: '16 Laps', best: '1:26.140', bestSpd: '139,17', bestLapNumber: '2', pits: '0' }),
    ...words('Announcements', 11, 160),
    ...words('#24 - DRIVE THROUGH POR EXCESSO DE VELOCIDADE EM BOX - (65,1)', 11, 150),
    ...words('Best Lap:1 - FELIPE FRAGA 1:21.766 146.61km/h', 12, 142),
    ...words('Page 1/1', 531, 142),
  ];
}

describe('parseResults', () => {
  it('reads classified rows and the not-classified section', () => {
    const results = parseResults(resultsItems());
    expect(results.map((entry) => [entry.position, entry.carNumber, entry.laps, entry.classified])).toEqual([[1, '73', 23, true], [2, '38', 23, true], [3, '21', 23, true], [4, '121', 22, true], [null, '90', 8, false], [null, '26', 4, false]]);
    expect(results[0]?.totalTimeSec).toBeCloseTo(32 * 60 + 13.217, 6);
    expect(results[0]).toMatchObject({ driver: 'ENZO ELIAS', team: 'AMATTHEIS/TMG', pitStops: 1 });
    expect(results[3]?.bestLapSec).toBeCloseTo(81.914, 6);
  });

  it('finds the Team column on its own baseline and joins a team name wrapped above and below its row', () => {
    const camilo = parseResults(resultsItems()).find((entry) => entry.carNumber === '21');
    expect(camilo).toMatchObject({ driver: 'THIAGO CAMILO', team: 'MERCADO LIVRE RACING TEAM', laps: 23, pitStops: 1 });
  });

  it('keeps the two unlabelled columns raw, apart from the named ones', () => {
    const results = parseResults(resultsItems());
    expect(results.map((entry) => [entry.unlabelled.afterTeam, entry.unlabelled.beforePits, entry.pitStops])).toEqual([['S', 9, 1], ['Q', 10, 1], ['S', 8, 1], ['Q', 11, 1], ['1', 8, 1], [null, 2, 0]]);
  });

  it('throws a typed error for a row whose cells do not fit the sheet', () => {
    const broken = resultsItems().map((entry) => (entry.str === '146,22' ? { ...entry, str: 'abc' } : entry));
    expect(() => parseResults(broken)).toThrow(ChrononParseError);
  });

  it('flags cars whose lap count differs between the two sheets', () => {
    const sheet = parseLapSheet(twoCarPage());
    expect(lapCountMismatches(sheet, parseResults(resultsItems()))).toEqual([
      { carNumber: '73', lapSheet: 3, results: 23 },
      { carNumber: '38', lapSheet: 2, results: 23 },
      { carNumber: '21', lapSheet: 0, results: 23 },
      { carNumber: '121', lapSheet: 0, results: 22 },
      { carNumber: '90', lapSheet: 0, results: 8 },
      { carNumber: '26', lapSheet: 0, results: 4 },
    ]);
  });

  it('a car that never completed a lap: total in seconds, no best lap, its gap not taken for one', () => {
    const items = [
      ...resultsItems().filter((entry) => entry.y > 200 || entry.y < 170),
      ...resultRow(190, { car: '4', driver: 'JULIO CAMPOS', team: 'TIME LUBRAX TMG', code: '2', laps: '0', total: '3.634', avg: '0,00', diff: '27 Laps', gap: '1 Lap', bestSpd: '0,00', bestLapNumber: '0', pits: '0' }),
    ];
    expect(parseResults(items).find((entry) => entry.carNumber === '4')).toMatchObject({ laps: 0, totalTimeSec: 3.634, bestLapSec: null, classified: false });
  });

  it('a best lap under a minute (Velopark, 55.419) is read as seconds', () => {
    const items = resultsItems().map((entry) => (entry.str === '1:21.914' ? { ...entry, str: '55.419' } : entry));
    expect(parseResults(items).find((entry) => entry.carNumber === '121')?.bestLapSec).toBe(55.419);
  });

  it('stops at the track-limits report appended to the PDF', () => {
    const items = [...resultsItems(), ...words('AUDACETECH TrackLimit', 11, 120), ...resultRow(100, { pos: '44', car: '22', driver: '0', laps: '1', bestSpd: '0', bestLapNumber: '43', pits: '0' })];
    expect(parseResults(items)).toHaveLength(6);
  });

  it('throws when there is no result table', () => {
    expect(() => parseResults([item(1, 'Page 1/1', 500, 40)])).toThrow(/No result rows/);
  });
});

describe('joinAnnouncementLines', () => {
  it('joins a note wrapped over two printed lines; a car or a team starts a new note', () => {
    expect(joinAnnouncementLines([
      'EQUIPES STERLING RACING E TEAM RC - PENALIZADOS EM 5 UPS POR TREINO',
      'DE PIT STOP NO BOX ABERTO - ART. 8.2.5.4',
      '#24 - DRIVE THROUGH POR EXCESSO DE VELOCIDADE EM BOX - (65,1)',
      'EQUIPE SG28 POWERED - MULTADA',
    ])).toEqual([
      'EQUIPES STERLING RACING E TEAM RC - PENALIZADOS EM 5 UPS POR TREINO DE PIT STOP NO BOX ABERTO - ART. 8.2.5.4',
      '#24 - DRIVE THROUGH POR EXCESSO DE VELOCIDADE EM BOX - (65,1)',
      'EQUIPE SG28 POWERED - MULTADA',
    ]);
    expect(joinAnnouncementLines([])).toEqual([]);
  });
});

describe('parseAnnouncements', () => {
  it('returns the stewards\' lines as printed, without the footer', () => {
    expect(parseAnnouncements(resultsItems())).toEqual(['#24 - DRIVE THROUGH POR EXCESSO DE VELOCIDADE EM BOX - (65,1)']);
  });
});

type ChartRow = readonly [name: string, car: string, cells: readonly string[]];

/** One "Lapchart" page: a row per running position, a column per lap. */
function lapChartPage(number: number, laps: readonly number[], rows: readonly ChartRow[]): TextItem[] {
  return [
    at('Lapchart', 545, 754, number),
    ...words('Competitors Laps', 6, 673, number).map((word, index) => ({ ...word, x: index === 0 ? 6 : 149 })),
    ...laps.map((lap, index) => at(String(lap), 149 + index * 17.5, 661, number)),
    ...rows.flatMap(([name, car, cells], position) => [...words(`${name} (${car})`, 8, 650 - position * 11.4, number), at(String(position + 1), 134, 650 - position * 11.4, number),
      ...cells.map((cell, index) => at(cell, 149 + index * 17.5, 650 - position * 11.4, number))]),
  ];
}

/** Lapchart pages as printed at the end of the VAV: columns continue on the next page. */
function lapChartPages(): TextItem[] {
  return [
    ...lapChartPage(1, [0, 1, 2], [['GAETANO DI MAURO', '11', ['11', '11', '1']], ['FELIPE FRAGA', '1', ['1', '1', '11']], ['JULIO CAMPOS', '4', ['4', '4', '4']]]),
    ...lapChartPage(2, [3], [['GAETANO DI MAURO', '11', ['1']], ['FELIPE FRAGA', '1', ['4']], ['JULIO CAMPOS', '4', []]]),
  ];
}

describe('parseLapChart', () => {
  it('reads lap 0 (the start order) and every lap, across pages; stopped cars drop out', () => {
    expect(parseLapChart(lapChartPages())?.byLap).toEqual([['11', '1', '4'], ['11', '1', '4'], ['1', '11', '4'], ['1', '4']]);
  });

  it('returns null when the sheet has no Lapchart page', () => {
    expect(parseLapChart(twoCarPage())).toBeNull();
  });

  it('throws when a car appears twice on one lap', () => {
    const doubled = lapChartPages().map((entry) => (entry.page === 1 && entry.str === '4' && entry.x > 149 + 17 && entry.x < 149 + 18 ? { ...entry, str: '11' } : entry));
    expect(() => parseLapChart(doubled)).toThrow(/appears twice on lap 1/);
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
const realFile = (race: 'P1' | 'P2', kind: 'VAV' | 'RES'): string => join(repoRoot, '.cache', 'stockcar', '2026', `SP26_1_${race}_${kind}.pdf`);
const present = (await Promise.all((['P1', 'P2'] as const).flatMap((race) => [realFile(race, 'VAV'), realFile(race, 'RES')]).map((path) => access(path).then(() => true, () => false)))).every(Boolean);

async function read(race: 'P1' | 'P2') {
  const lapItems = await readTextItems(realFile(race, 'VAV'));
  return { sheet: parseLapSheet(lapItems), chart: parseLapChart(lapItems), results: parseResults(await readTextItems(realFile(race, 'RES'))) };
}

describe.skipIf(!present)('Curvelo 2026 round 1 (real Chronon PDFs in .cache/stockcar/2026/)', () => {

  it('reads the race 2 winner\'s first lap as printed (checked by eye against the sheet, 2026-11-24)', async () => {
    const { sheet } = await read('P2');
    const fraga = sheet.cars.find((car) => car.carNumber === '1');
    expect(fraga?.name).toBe('FELIPE FRAGA');
    const first = fraga?.laps[0];
    expect(first?.lapTimeSec).toBeCloseTo(87.942, 3);
    expect(first?.sectorsSec[0]).toBeCloseTo(29.987, 3);
    expect(first?.speedKmh).toBeCloseTo(131.8, 1);
    expect(fraga?.laps.length).toBe(35);
  });

  it.each(['P1', 'P2'] as const)('%s: every car, lap count and pit count agrees between the two sheets', async (race) => {
    const { sheet, results } = await read(race);
    expect(results.length).toBe(race === 'P1' ? 30 : 33);
    expect(results[0]).toMatchObject(race === 'P1' ? { position: 1, carNumber: '73', laps: 23 } : { position: 1, carNumber: '1', laps: 35 });
    expect(lapCountMismatches(sheet, results)).toEqual([]);
    // `p` laps per car = RES "In Pits" (both races, 63 cars): the p count is the stop count.
    for (const result of results) expect(sheet.cars.find((car) => car.carNumber === result.carNumber)?.laps.filter((lap) => lap.pit).length).toBe(result.pitStops);
  });

  it.each(['P1', 'P2'] as const)('%s: a p lap has no S3 and the next lap no S1 — p is the in-lap, and the stop is inside it', async (race) => {
    const { sheet } = await read(race);
    for (const car of sheet.cars) {
      car.laps.forEach((lap, index) => {
        if (!lap.pit) return;
        expect(lap.sectorsSec[2]).toBeNull();
        const next = car.laps[index + 1];
        if (next !== undefined) expect(next.sectorsSec[0]).toBeNull();
      });
    }
  });

  it.each(['P1', 'P2'] as const)('%s: the unlabelled number left of In Pits is the lap of the car\'s best lap (all cars)', async (race) => {
    const { sheet, results } = await read(race);
    for (const result of results) {
      const laps = sheet.cars.find((car) => car.carNumber === result.carNumber)?.laps ?? [];
      const best = laps.find((lap) => lap.lapTimeSec === result.bestLapSec);
      expect(best?.lap).toBe(result.unlabelled.beforePits);
    }
  });

  it.each(['P1', 'P2'] as const)('%s: positions from line crossings equal Chronon\'s own lap chart, cell by cell', async (race) => {
    const { sheet, chart } = await read(race);
    const totalLaps = Math.max(...sheet.cars.map((car) => car.laps.length));
    const ours = lapChartFromCrossings(toTimingSession(sheet), totalLaps);
    expect(chart?.byLap.length).toBe(totalLaps + 1);
    chart?.byLap.slice(1).forEach((order, index) => order.forEach((car, position) => expect(ours?.positions[car]?.[index]).toBe(position + 1)));
  });

  it('lap 0 of the lap chart is the start order: Di Mauro first in race 2 (pole after Baptista\'s exclusion), Elias first in race 1', async () => {
    expect((await read('P2')).chart?.byLap[0]?.slice(0, 2)).toEqual(['11', '1']);
    expect((await read('P1')).chart?.byLap[0]?.[0]).toBe('73');
  });
});

if (!present) {
  // Vitest prints the describe as skipped; this says why.
  console.info(`Chronon integration tests skipped: the four PDFs are not in ${join(repoRoot, '.cache', 'stockcar', '2026')} (see ROADMAP 8.3).`);
}

// Rounds 2–11 (2026-11-27): each results sheet's winner, read from the sheet by eye; and the zero-lap,
// sub-minute and appended-report cases met in Cuiabá, Velocitta and Velopark.
const LATER_WINNERS: readonly (readonly [string, string, string])[] = [
  ['Stock-Prova-1-apos-STJD_CASCAVEL_10_06_26.pdf', '85', 'GUILHERME SALAS'],
  ['Stock-Prova-2-apos-STJD18_06_2026.pdf', '33', 'NELSON PIQUET JR'],
  ['SP26_3_P1_RES_ALT_14_05.pdf', '293', 'LEONARDO REIS'],
  ['SP26_3_P2_RES_ALT_14_05.pdf', '85', 'GUILHERME SALAS'],
  ['SP26_4_P1_RES_ALT.pdf', '1', 'FELIPE FRAGA'],
  ['SP26_4_P2_RES_ALT.pdf', '11', 'GAETANO DI MAURO'],
  ['SP26_5_P1_RES.pdf', '121', 'FELIPE BAPTISTA'],
  ['SP26_5_P2_RES.pdf', '33', 'NELSON PIQUET JR'],
  ['SP26_6_P1_RES_ALT.pdf', '11', 'GAETANO DI MAURO'],
  ['SP26_6_P2_RES.pdf', '121', 'FELIPE BAPTISTA'],
  ['SP26_7_P1_RES-1.pdf', '121', 'FELIPE BAPTISTA'],
  ['SP26_7_P2_RES.pdf', '1', 'FELIPE FRAGA'],
  ['Stock_Prova_1.pdf', '293', 'LEONARDO REIS'],
  ['SP26_8_P2_RES_ALT.pdf', '30', 'CESAR RAMOS'],
  ['SP26_10_P1_RES_ALT.pdf', '1', 'FELIPE FRAGA'],
  ['RESULTADO_-_2a_CORRIDA.pdf', '83', 'GABRIEL CASAGRANDE'],
  ['SP26_11_P1_RES_ALT.pdf', '11', 'GAETANO DI MAURO'],
  ['SP26_11_P2_RES_ALT.pdf', '121', 'FELIPE BAPTISTA'],
];
const laterFile = (name: string): string => join(repoRoot, '.cache', 'stockcar', '2026', name);
const laterPresent = (await Promise.all(LATER_WINNERS.map(([name]) => access(laterFile(name)).then(() => true, () => false)))).every(Boolean);

describe.skipIf(!laterPresent)('2026 rounds 2–11 (real results sheets in .cache/stockcar/2026/)', () => {
  it.each(LATER_WINNERS)('%s: P1 is car %s, %s', async (name, car, driver) => {
    const results = parseResults(await readTextItems(laterFile(name)));
    expect(results[0]).toMatchObject({ position: 1, carNumber: car, driver });
  });

  it('Cuiabá race 2: the car that never completed a lap is kept, with no best lap', async () => {
    const campos = parseResults(await readTextItems(laterFile('SP26_5_P2_RES.pdf'))).find((entry) => entry.carNumber === '4');
    expect(campos).toMatchObject({ laps: 0, totalTimeSec: 3.634, bestLapSec: null, classified: false });
  });

  it('disqualified cars (DQ in the position column) are read, not dropped: rounds 3, 6 and 8', async () => {
    const dq = async (name: string): Promise<string[]> => parseResults(await readTextItems(laterFile(name))).filter((entry) => entry.disqualified).map((entry) => `${entry.carNumber} ${entry.driver} ${entry.laps}`);
    expect(await dq('SP26_3_P1_RES_ALT_14_05.pdf')).toEqual(['33 NELSON PIQUET JR 10']);
    expect(await dq('SP26_3_P2_RES_ALT_14_05.pdf')).toEqual(['33 NELSON PIQUET JR 31', '111 RUBENS BARRICHELLO 31']);
    expect(await dq('SP26_6_P2_RES.pdf')).toEqual(['12 LUCAS FORESTI 32']);
    expect(await dq('SP26_8_P2_RES_ALT.pdf')).toEqual(['7 SERGIO SETTE CAMARA 30']);
    const foresti = parseResults(await readTextItems(laterFile('SP26_6_P2_RES.pdf'))).find((entry) => entry.carNumber === '12');
    expect(foresti).toMatchObject({ position: null, classified: false, disqualified: true, team: 'VOGEL MOTORSPORT', pitStops: 1 });
  });

  it('Velopark race 2: the track-limits report after the results is not read as rows', async () => {
    const results = parseResults(await readTextItems(laterFile('SP26_11_P2_RES_ALT.pdf')));
    expect(results.every((entry) => entry.driver !== '')).toBe(true);
    expect(results[0]?.bestLapSec).toBeLessThan(60);
  });
});

describe('toQualifyingRows', () => {
  it('the last segment a car ran, and its time there', () => {
    expect(toQualifyingRows([
      { position: 1, carNumber: '11', q1Sec: 81.17, q2Sec: 81.007, q3Sec: 81.181 },
      { position: 2, carNumber: '111', q1Sec: 81.601, q2Sec: 81.567, q3Sec: null },
      { position: 3, carNumber: '27', q1Sec: 82.109, q2Sec: null, q3Sec: null },
      { position: 4, carNumber: '9', q1Sec: null, q2Sec: null, q3Sec: null },
    ])).toEqual([
      { driver: '11', position: 1, segment: 'Q3', bestSec: 81.181 },
      { driver: '111', position: 2, segment: 'Q2', bestSec: 81.567 },
      { driver: '27', position: 3, segment: 'Q1', bestSec: 82.109 },
      { driver: '9', position: 4, segment: 'Q1', bestSec: null },
    ]);
  });
});

// Qualifying (QF) sheets, 2026-11-28: values read off the sheet by eye.
const qualifyingFile = laterFile('SP26_1_QF_RES_ALT.pdf');
const qualifyingPresent = await access(qualifyingFile).then(() => true, () => false);

describe.skipIf(!qualifyingPresent)('Curvelo round 1 qualifying (real QF sheet in .cache/stockcar/2026/)', () => {
  it('33 cars; times land in their segment column, whichever Q1 group the car ran', async () => {
    const rows = parseQualifying(await readTextItems(qualifyingFile));
    expect(rows).toHaveLength(33);
    expect(rows[0]).toEqual({ position: 1, carNumber: '11', q1Sec: 81.17, q2Sec: 81.007, q3Sec: 81.181 }); // Q1, group 2
    expect(rows[1]).toEqual({ position: 2, carNumber: '1', q1Sec: 81.217, q2Sec: 81.108, q3Sec: 81.312 }); // Q1, group 1
    expect(rows[18]).toEqual({ position: 19, carNumber: '33', q1Sec: 81.194, q2Sec: null, q3Sec: null });
  });

  it('the car disqualified from qualifying (#121, ride height) is last, with its times kept', async () => {
    expect(parseQualifying(await readTextItems(qualifyingFile)).at(-1)).toEqual({ position: 33, carNumber: '121', q1Sec: 80.628, q2Sec: 80.745, q3Sec: 80.734 });
  });
});
