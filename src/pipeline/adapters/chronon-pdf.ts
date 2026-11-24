// Chronon timing PDFs (Stock Car Pro Series, ADR 0017) → TimingSession.
//   *_VAV.pdf  lap by lap ("volta a volta"): per car "(73) ENZO ELIAS", then rows
//              Lap · Time of Day · Lap Time · S1 · S2 · S3 · Speed · Diff · Gap   (pit laps: "p17")
//   *_RES.pdf  classification: Pos · # · Driver · Team · Laps · Total Time · … · Best Lap · … · In Pits
// Text items come from the PDF with their positions (pdf.js, `pdfjs-dist`, Apache-2.0, pinned); the
// grouping below is pure and tested on synthetic items (no real PDF in the repo). Anything that looks
// like a row but can't be read throws ChrononParseError with page and line: rows are never skipped.

import { readFile } from 'node:fs/promises';
import type { TimingLap, TimingSession } from '../../core/race/timing.ts';

export interface TextItem {
  readonly page: number;
  readonly str: string;
  /** PDF space: origin bottom-left, y grows upwards. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

export class ChrononParseError extends Error {
  readonly page: number | null;
  readonly line: string | null;
  constructor(message: string, context: { readonly page?: number; readonly line?: string } = {}) {
    super(`${message}${context.page === undefined ? '' : ` (page ${context.page}`}${context.line === undefined ? '' : `, line "${context.line}"`}${context.page === undefined ? '' : ')'}`);
    this.name = 'ChrononParseError';
    this.page = context.page ?? null;
    this.line = context.line ?? null;
  }
}

// ---------- values ----------

/** "1:22.976", "22.976", "1:02:03.848" → seconds; null for an empty cell. Throws on anything else. */
export function parseClock(text: string): number | null {
  const value = text.trim();
  if (value === '') return null;
  const match = /^(?:(\d+):)?(?:(\d{1,2}):)?(\d{1,2}(?:[.,]\d{1,3})?)$/.exec(value);
  if (match === null) throw new ChrononParseError(`Not a time: "${text}"`);
  const [, first, second, rest] = match;
  const seconds = Number((rest ?? '').replace(',', '.'));
  if (second !== undefined) return Number(first) * 3600 + Number(second) * 60 + seconds;
  if (first !== undefined) return Number(first) * 60 + seconds;
  return seconds;
}

/** "242,2" (decimal comma) → 242.2; null for an empty cell. */
export function parseDecimal(text: string): number | null {
  const value = text.trim();
  if (value === '') return null;
  if (!/^-?\d+(?:[.,]\d+)?$/.test(value)) throw new ChrononParseError(`Not a number: "${text}"`);
  return Number(value.replace(',', '.'));
}

/** "17" or "p17" (pit lap). */
export function parseLapCell(text: string): { readonly lap: number; readonly pit: boolean } | null {
  const match = /^([pP]?)(\d{1,3})$/.exec(text.trim());
  return match === null ? null : { lap: Number(match[2]), pit: match[1] !== '' };
}

// ---------- lines and columns ----------

interface Line {
  readonly page: number;
  readonly y: number;
  readonly items: readonly TextItem[];
}

const LINE_TOLERANCE = 2;

/**
 * pdf.js merges neighbouring text runs ("Lap Time S1", "1:22.467 25.630"), so each item is split into
 * words, each placed by its share of the item's characters (digits have equal widths in these fonts).
 */
export function splitWords(item: TextItem): TextItem[] {
  const length = item.str.length;
  if (length === 0) return [];
  const words: TextItem[] = [];
  for (const match of item.str.matchAll(/\S+/g)) {
    const start = match.index;
    words.push({ page: item.page, str: match[0], x: item.x + (item.width * start) / length, y: item.y, width: (item.width * match[0].length) / length });
  }
  return words;
}

/** Words on one page with (almost) the same baseline, left to right; lines top to bottom. */
export function groupLines(items: readonly TextItem[]): Line[] {
  const byPage = new Map<number, TextItem[]>();
  for (const item of items.flatMap(splitWords)) byPage.set(item.page, [...(byPage.get(item.page) ?? []), item]);
  const lines: Line[] = [];
  for (const page of [...byPage.keys()].sort((a, b) => a - b)) {
    const sorted = [...(byPage.get(page) ?? [])].sort((a, b) => b.y - a.y || a.x - b.x);
    let current: TextItem[] = [];
    for (const item of sorted) {
      const anchor = current[0];
      if (anchor !== undefined && Math.abs(anchor.y - item.y) > LINE_TOLERANCE) {
        lines.push({ page, y: anchor.y, items: current.sort((a, b) => a.x - b.x) });
        current = [];
      }
      current.push(item);
    }
    const anchor = current[0];
    if (anchor !== undefined) lines.push({ page, y: anchor.y, items: current.sort((a, b) => a.x - b.x) });
  }
  return lines;
}

const lineText = (items: readonly TextItem[]): string => items.map((item) => item.str).join(' ');
const centre = (item: TextItem): number => item.x + item.width / 2;

interface Column {
  readonly name: string;
  readonly centre: number;
  /** Left edge of the header text. */
  readonly left: number;
}

/** Each item goes to the column whose header centre is nearest (numbers are right-aligned, headers not). */
function cellsByColumn(items: readonly TextItem[], columns: readonly Column[]): Map<string, string> {
  const cells = new Map<string, string>();
  for (const item of items) {
    let best: Column | undefined;
    for (const column of columns) if (best === undefined || Math.abs(centre(item) - column.centre) < Math.abs(centre(item) - best.centre)) best = column;
    if (best === undefined) continue;
    const previous = cells.get(best.name);
    cells.set(best.name, previous === undefined ? item.str.trim() : `${previous} ${item.str.trim()}`);
  }
  return cells;
}

// ---------- VAV (lap by lap) ----------

export interface ChrononLap {
  readonly lap: number;
  readonly pit: boolean;
  /** Time of day at the line (s since midnight). */
  readonly timeOfDaySec: number | null;
  readonly lapTimeSec: number | null;
  readonly sectorsSec: readonly [number | null, number | null, number | null];
  readonly speedKmh: number | null;
  readonly page: number;
}

export interface ChrononCar {
  readonly carNumber: string;
  readonly name: string;
  readonly laps: readonly ChrononLap[];
}

export interface ChrononLapSheet {
  readonly cars: readonly ChrononCar[];
  /** Pages with no lap table (ideal-lap summary, lap chart…), listed so nothing is dropped unseen. */
  readonly pagesWithoutTable: readonly number[];
}

const VAV_COLUMNS = ['Lap', 'Time of Day', 'Lap Time', 'S1', 'S2', 'S3', 'Speed', 'Diff', 'Gap'] as const;
const CAR_HEADER = /^\((\d{1,3})\)\s*(.*)$/;

/** Spans of words that spell each name, in order from `start`; null when the sequence breaks. */
function matchSequence(words: readonly TextItem[], start: number, names: readonly string[]): Column[] | null {
  const columns: Column[] = [];
  let cursor = start;
  for (const name of names) {
    const parts = name.split(' ');
    const slice = words.slice(cursor, cursor + parts.length);
    if (slice.map((word) => word.str).join(' ') !== name) return null;
    const first = slice[0] as TextItem;
    const last = slice[slice.length - 1] as TextItem;
    columns.push({ name, centre: (first.x + last.x + last.width) / 2, left: first.x });
    cursor += parts.length;
  }
  return columns;
}

/** Column headers on a line: every "Lap" followed by "Time of Day" … "Gap" starts one table (slot). */
function vavHeaderSlots(line: Line): Column[][] {
  const slots: Column[][] = [];
  line.items.forEach((word, index) => {
    if (word.str !== 'Lap') return;
    const columns = matchSequence(line.items, index, VAV_COLUMNS);
    if (columns !== null) slots.push(columns);
  });
  return slots;
}

/** Split a line's items between the page's slots: the boundary is halfway between one table's last
 * column header and the next table's first. */
function itemsForSlot(items: readonly TextItem[], slots: readonly Column[][], slot: number): TextItem[] {
  const boundary = (left: number): number => {
    const lastOfLeft = slots[left]?.[slots[left].length - 1]?.centre ?? Infinity;
    const firstOfRight = slots[left + 1]?.[0]?.centre ?? Infinity;
    return firstOfRight === Infinity ? Infinity : (lastOfLeft + firstOfRight) / 2;
  };
  const start = slot === 0 ? -Infinity : boundary(slot - 1);
  const end = boundary(slot);
  return items.filter((item) => centre(item) >= start && centre(item) < end);
}

function readLapRow(cells: Map<string, string>, page: number, raw: string): ChrononLap {
  const lapCell = parseLapCell(cells.get('Lap') ?? '');
  if (lapCell === null) throw new ChrononParseError('Lap number not readable', { page, line: raw });
  const read = <T>(fn: (text: string) => T, column: string): T => {
    try {
      return fn(cells.get(column) ?? '');
    } catch (error: unknown) {
      if (error instanceof ChrononParseError) throw new ChrononParseError(`${column}: ${error.message}`, { page, line: raw });
      throw error;
    }
  };
  const lapTimeSec = read(parseClock, 'Lap Time');
  if (lapTimeSec === null) throw new ChrononParseError('Lap time missing', { page, line: raw });
  return {
    lap: lapCell.lap,
    pit: lapCell.pit,
    timeOfDaySec: read(parseClock, 'Time of Day'),
    lapTimeSec,
    sectorsSec: [read(parseClock, 'S1'), read(parseClock, 'S2'), read(parseClock, 'S3')],
    speedKmh: read(parseDecimal, 'Speed'),
    page,
  };
}

/** The page's tables: one per distinct "Lap" header position (headers repeat for every car block). */
function pageSlots(pageLines: readonly Line[]): { readonly slots: Column[][]; readonly headerLines: ReadonlySet<Line> } {
  const slots: Column[][] = [];
  const headerLines = new Set<Line>();
  for (const line of pageLines) {
    const found = vavHeaderSlots(line);
    if (found.length === 0) continue;
    headerLines.add(line);
    for (const columns of found) {
      const x = columns[0]?.centre ?? 0;
      if (!slots.some((slot) => Math.abs((slot[0]?.centre ?? 0) - x) < 20)) slots.push(columns);
    }
  }
  slots.sort((a, b) => (a[0]?.centre ?? 0) - (b[0]?.centre ?? 0));
  return { slots, headerLines };
}

/**
 * Reading order is page by page, slot by slot (left table, then right), top to bottom. Rows that come
 * before any car header in a slot continue the previous car (a block split across slots or pages).
 */
export function parseLapSheet(items: readonly TextItem[]): ChrononLapSheet {
  const lines = groupLines(items);
  const pages = [...new Set(lines.map((line) => line.page))].sort((a, b) => a - b);
  const cars: { carNumber: string; name: string; laps: ChrononLap[] }[] = [];
  const pagesWithoutTable: number[] = [];
  let current: { carNumber: string; name: string; laps: ChrononLap[] } | null = null;
  for (const page of pages) {
    const pageLines = lines.filter((line) => line.page === page);
    const { slots, headerLines } = pageSlots(pageLines);
    if (slots.length === 0) {
      pagesWithoutTable.push(page);
      continue;
    }
    for (let slot = 0; slot < slots.length; slot++) {
      const columns = slots[slot] as Column[];
      for (const line of pageLines) {
        if (headerLines.has(line)) continue;
        const own = itemsForSlot(line.items, slots, slot);
        if (own.length === 0) continue;
        const text = lineText(own);
        const header = CAR_HEADER.exec(text);
        if (header !== null) {
          current = { carNumber: header[1] as string, name: (header[2] ?? '').trim(), laps: [] };
          cars.push(current);
          continue;
        }
        if (parseLapCell(own[0]?.str ?? '') === null) continue; // not a row: title, footer, signature
        if (current === null) throw new ChrononParseError('Lap row before any car header', { page, line: text });
        const row = readLapRow(cellsByColumn(own, columns), page, text);
        const previous = current.laps[current.laps.length - 1];
        const expected = (previous?.lap ?? 0) + 1;
        if (row.lap !== expected) throw new ChrononParseError(`Car ${current.carNumber}: lap ${row.lap} after lap ${previous?.lap ?? 0}`, { page, line: text });
        current.laps.push(row);
      }
    }
  }
  const seen = new Set<string>();
  for (const car of cars) {
    if (seen.has(car.carNumber)) throw new ChrononParseError(`Car ${car.carNumber} appears twice`);
    seen.add(car.carNumber);
  }
  return { cars, pagesWithoutTable };
}

// ---------- RES (classification) ----------

export interface ChrononResult {
  /** null for cars listed under "Not classified". */
  readonly position: number | null;
  readonly carNumber: string;
  readonly driver: string;
  readonly team: string | null;
  readonly laps: number | null;
  readonly totalTimeSec: number | null;
  readonly bestLapSec: number | null;
  readonly pitStops: number | null;
  readonly classified: boolean;
}

const RES_COLUMNS = ['Pos', '#', 'Driver', 'Team', 'Laps', 'Total Time', 'Avg (km/h)', 'Diff', 'Gap', 'Best Lap', 'BestSpd (km/h)', 'In Pits'] as const;

function resColumns(line: Line): Column[] | null {
  const text = lineText(line.items);
  if (!text.startsWith('Pos') || !text.includes('Driver') || !text.includes('Laps')) return null;
  const columns: Column[] = [];
  for (const name of RES_COLUMNS) {
    for (let index = 0; index < line.items.length; index++) {
      const found = matchSequence(line.items, index, [name]);
      if (found !== null && !columns.some((column) => column.name === name)) {
        columns.push(...found);
        break;
      }
    }
  }
  columns.sort((a, b) => a.centre - b.centre);
  return ['Pos', '#', 'Driver', 'Team', 'Laps'].every((name) => columns.some((column) => column.name === name)) ? columns : null;
}

/**
 * Driver and team are left-aligned free text: a word left of the Team header goes to Driver, the rest
 * up to the Laps column to Team. Every other word goes to the nearest numeric column.
 */
function resultCells(items: readonly TextItem[], columns: readonly Column[]): Map<string, string> {
  const teamLeft = columns.find((column) => column.name === 'Team')?.left ?? Infinity;
  const driverLeft = columns.find((column) => column.name === 'Driver')?.left ?? Infinity;
  const lapsLeft = columns.find((column) => column.name === 'Laps')?.left ?? Infinity;
  const numeric = columns.filter((column) => column.name !== 'Driver' && column.name !== 'Team');
  const text: TextItem[] = [];
  const rest: TextItem[] = [];
  for (const word of items) (word.x >= driverLeft - 2 && word.x < lapsLeft - 12 ? text : rest).push(word);
  const cells = cellsByColumn(rest, numeric);
  const driver = text.filter((word) => word.x < teamLeft - 2).map((word) => word.str).join(' ');
  const team = text.filter((word) => word.x >= teamLeft - 2).map((word) => word.str).join(' ');
  if (driver !== '') cells.set('Driver', driver);
  if (team !== '') cells.set('Team', team);
  return cells;
}

/**
 * Classified rows start with a position; rows after a "Not classified" line have none. A row whose car
 * number or lap count can't be read throws. Driver and team text is kept as printed.
 */
export function parseResults(items: readonly TextItem[]): ChrononResult[] {
  const lines = groupLines(items);
  const results: ChrononResult[] = [];
  let columns: Column[] | null = null;
  let classified = true;
  for (const line of lines) {
    const header = resColumns(line);
    if (header !== null) {
      columns = header;
      continue;
    }
    const text = lineText(line.items);
    if (/^not classified/i.test(text)) {
      classified = false;
      continue;
    }
    if (columns === null) continue;
    const cells = resultCells(line.items, columns);
    const carNumber = cells.get('#') ?? '';
    const pos = cells.get('Pos') ?? '';
    const looksLikeRow = /^\d{1,3}$/.test(carNumber) && (classified ? /^\d{1,3}$/.test(pos) : pos === '' || /^\d{1,3}$/.test(pos));
    if (!looksLikeRow) continue;
    const number = (column: string): number | null => {
      const value = (cells.get(column) ?? '').trim();
      if (value === '') return null;
      if (!/^\d+$/.test(value)) throw new ChrononParseError(`${column}: not a whole number "${value}"`, { page: line.page, line: text });
      return Number(value);
    };
    const clock = (column: string): number | null => {
      try {
        return parseClock(cells.get(column) ?? '');
      } catch (error: unknown) {
        if (error instanceof ChrononParseError) throw new ChrononParseError(`${column}: ${error.message}`, { page: line.page, line: text });
        throw error;
      }
    };
    results.push({
      position: classified ? Number(pos) : null,
      carNumber,
      driver: (cells.get('Driver') ?? '').trim(),
      team: (cells.get('Team') ?? '').trim() || null,
      laps: number('Laps'),
      totalTimeSec: classified ? clock('Total Time') : null,
      bestLapSec: clock('Best Lap'),
      pitStops: number('In Pits'),
      classified,
    });
  }
  if (results.length === 0) throw new ChrononParseError('No result rows found');
  return results;
}

// ---------- to the core port ----------

export function toTimingSession(sheet: ChrononLapSheet): TimingSession {
  const laps: TimingLap[] = sheet.cars.flatMap((car) =>
    car.laps.map((lap) => ({ driver: car.carNumber, lap: lap.lap, timeSec: lap.lapTimeSec, pit: lap.pit, sectorsSec: lap.sectorsSec, crossingSec: lap.timeOfDaySec })));
  return { series: 'stock-car', laps };
}

/** Cars whose lap count in the lap-by-lap sheet differs from the classification (flagged in the dataset). */
export function lapCountMismatches(sheet: ChrononLapSheet, results: readonly ChrononResult[]): { readonly carNumber: string; readonly lapSheet: number; readonly results: number | null }[] {
  const byCar = new Map(sheet.cars.map((car) => [car.carNumber, car.laps.length]));
  return results
    .filter((row) => (byCar.get(row.carNumber) ?? 0) !== row.laps)
    .map((row) => ({ carNumber: row.carNumber, lapSheet: byCar.get(row.carNumber) ?? 0, results: row.laps }));
}

// ---------- I/O ----------

/** Text items with positions, one PDF page at a time (pdf.js legacy build: the one meant for Node). */
export async function readTextItems(path: string): Promise<TextItem[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(await readFile(path));
  const loading = pdfjs.getDocument({ data, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const document = await loading.promise;
  try {
    const out: TextItem[] = [];
    for (let page = 1; page <= document.numPages; page++) {
      const content = await (await document.getPage(page)).getTextContent();
      for (const entry of content.items) {
        if (!('str' in entry)) continue; // marked-content markers carry no text
        const [, , , , x, y] = entry.transform as [number, number, number, number, number, number];
        out.push({ page, str: entry.str, x, y, width: entry.width });
      }
    }
    return out;
  } finally {
    await loading.destroy();
  }
}
