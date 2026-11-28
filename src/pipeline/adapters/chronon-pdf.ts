// Chronon timing PDFs (Stock Car Pro Series, ADR 0017) → TimingSession.
//   *_VAV.pdf  lap by lap ("volta a volta"): per car "(73) ENZO ELIAS", then rows
//              Lap · Time of Day · Lap Time · S1 · S2 · S3 · Speed · Diff · Gap   (pit laps: "p17")
//   *_RES.pdf  classification: Pos · # · Driver · Team · Laps · Total Time · … · Best Lap · … · In Pits
// Text items come from the PDF with their positions (pdf.js, `pdfjs-dist`, Apache-2.0, pinned); the
// grouping below is pure and tested on synthetic items (no real PDF in the repo). Anything that looks
// like a row but can't be read throws ChrononParseError with page and line: rows are never skipped.

import { readFile } from 'node:fs/promises';
import type { QualifyingRow } from '../../core/race/qualifying.ts';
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

/** "1:22.976", "22.976", "1:02:03.848" → seconds (to the ms); null for an empty cell. Throws on anything else. */
export function parseClock(text: string): number | null {
  const value = text.trim();
  if (value === '') return null;
  const match = /^(?:(\d+):)?(?:(\d{1,2}):)?(\d{1,2}(?:[.,]\d{1,3})?)$/.exec(value);
  if (match === null) throw new ChrononParseError(`Not a time: "${text}"`);
  const [, first, second, rest] = match;
  const seconds = Number((rest ?? '').replace(',', '.'));
  const total = second !== undefined ? Number(first) * 3600 + Number(second) * 60 + seconds : first !== undefined ? Number(first) * 60 + seconds : seconds;
  return Math.round(total * 1000) / 1000; // the sheets print milliseconds: no float noise in the datasets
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

// ---------- Lapchart (the VAV's last pages) ----------

export interface ChrononLapChart {
  /**
   * Car numbers in running order: index 0 is lap 0 (the order at the start, as the timing recorded
   * it), index n the order at the end of lap n. A car that stopped drops out of later laps.
   */
  readonly byLap: readonly (readonly string[])[];
}

const WHOLE = /^\d{1,3}$/;
const CAR_TAG = /^\((\d{1,3})\)$/;

/**
 * Pages titled "Lapchart": a row per running position (the competitor named on the row is the one
 * that started there), a column per lap; columns continue on the next page. Every cell is a car
 * number placed under the nearest lap header. Throws when a car appears twice on one lap.
 */
export function parseLapChart(items: readonly TextItem[]): ChrononLapChart | null {
  const lines = groupLines(items);
  const chartPages = new Set(lines.filter((line) => lineText(line.items) === 'Lapchart').map((line) => line.page));
  if (chartPages.size === 0) return null;
  const byLap: string[][] = [];
  for (const page of [...chartPages].sort((a, b) => a - b)) {
    const pageLines = lines.filter((line) => line.page === page);
    const titleIndex = pageLines.findIndex((line) => lineText(line.items).startsWith('Competitors'));
    const lapHeader = pageLines[titleIndex + 1];
    if (titleIndex < 0 || lapHeader === undefined || !lapHeader.items.every((word) => WHOLE.test(word.str))) {
      throw new ChrononParseError('Lapchart page without a lap header', { page });
    }
    const columns: Column[] = lapHeader.items.map((word) => ({ name: word.str, centre: centre(word), left: word.x }));
    const firstColumnLeft = Math.min(...columns.map((column) => column.left));
    for (const line of pageLines.slice(titleIndex + 2)) {
      const tagIndex = line.items.findIndex((word) => CAR_TAG.test(word.str));
      if (tagIndex < 0) continue;
      const rest = line.items.slice(tagIndex + 1);
      const rowWord = rest[0];
      if (rowWord === undefined || !WHOLE.test(rowWord.str) || rowWord.x >= firstColumnLeft - 5) {
        throw new ChrononParseError('Lapchart row without a position', { page, line: lineText(line.items) });
      }
      const row = Number(rowWord.str);
      for (const [column, car] of cellsByColumn(rest.slice(1), columns)) {
        if (!WHOLE.test(car)) throw new ChrononParseError(`Lapchart cell "${car}" under lap ${column}`, { page, line: lineText(line.items) });
        const lap = Number(column);
        (byLap[lap] ??= [])[row - 1] = car;
      }
    }
  }
  return {
    byLap: Array.from(byLap, (cars, lap) => {
      const order = (cars ?? []).filter((car): car is string => car !== undefined);
      if (new Set(order).size !== order.length) throw new ChrononParseError(`Lapchart: a car appears twice on lap ${lap}`);
      return order;
    }),
  };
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
  /** Printed with "DQ" in the position column (and in the gap column): excluded from the results. */
  readonly disqualified: boolean;
  /**
   * Two columns the sheet prints without a header, kept as printed and never displayed (meaning not
   * confirmed by Chronon): a letter after the team (S/Q/A; a number in the not-classified rows) and a
   * whole number just left of "In Pits".
   */
  readonly unlabelled: { readonly afterTeam: string | null; readonly beforePits: number | null };
}

interface ResultHeader {
  readonly driverLeft: number;
  readonly teamLeft: number;
  readonly lapsLeft: number;
}

/** How far below the "Pos … Driver … Laps" line the header block reaches ("Team", "(km/h)", "Lap"). */
const HEADER_BLOCK = 16;
/** Driver and team text end this far left of the Laps header (the unlabelled letter sits closer). */
const TEXT_MARGIN = 25;

/** The header block starts on a line reading "Pos # Driver … Laps …"; Team may sit on a lower baseline. */
function resultHeader(line: Line, lines: readonly Line[]): ResultHeader | null {
  const text = lineText(line.items);
  if (!text.startsWith('Pos') || !text.includes('Driver') || !text.includes('Laps')) return null;
  const block = lines.filter((other) => other.page === line.page && other.y <= line.y && line.y - other.y <= HEADER_BLOCK).flatMap((other) => other.items);
  const left = (name: string): number | undefined => block.find((word) => word.str === name)?.x;
  const driverLeft = left('Driver');
  const teamLeft = left('Team');
  const lapsLeft = left('Laps');
  if (driverLeft === undefined || teamLeft === undefined || lapsLeft === undefined) {
    throw new ChrononParseError('Result header without Driver, Team and Laps', { page: line.page, line: text });
  }
  return { driverLeft, teamLeft, lapsLeft };
}

const HAS_LETTER = /\p{L}/u;
/** A time as the results print it: "1:21.988", "32:13.217", "1:03:22.862", or seconds alone under a minute ("55.419", "3.634"). */
const isClock = (word: string): boolean => /^(?:\d+:\d{2}(?::\d{2})?|\d{1,2})\.\d{1,3}$/.test(word);
const isDecimalComma = (word: string): boolean => /^\d+,\d+$/.test(word);
/** Diff and gap cells: "1.650", "1:13.769", "1 Lap", "15 Laps". */
const isGapWord = (word: string): boolean => /^(?:\d+(?::\d{2})?\.\d{1,3}|\d+|Laps?)$/.test(word);

/** A team name long enough to wrap prints on its own lines, just above and/or below the row. */
function isTeamOnlyLine(line: Line, header: ResultHeader): boolean {
  return line.items.every((word) => word.x >= header.teamLeft - 2 && word.x < header.lapsLeft - TEXT_MARGIN && HAS_LETTER.test(word.str));
}

interface RawRow {
  readonly line: Line;
  readonly classified: boolean;
  readonly header: ResultHeader;
}

function readResultRow(raw: RawRow, extraTeam: readonly TextItem[]): ChrononResult | null {
  const { line, classified, header } = raw;
  const text = lineText(line.items);
  const fail = (message: string): never => {
    throw new ChrononParseError(message, { page: line.page, line: text });
  };
  const leading = line.items.filter((word) => word.x < header.driverLeft - 2);
  const words = line.items.filter((word) => word.x >= header.driverLeft - 2);
  const expectedLeading = classified ? 2 : 1;
  // A disqualified car prints "DQ" where the position goes, under "Not classified" (seen in rounds 1, 3, 6, 8).
  const disqualified = leading.length === 2 && leading[0]?.str === 'DQ' && WHOLE.test(leading[1]?.str ?? '');
  if (!disqualified && (leading.length !== expectedLeading || !leading.every((word) => WHOLE.test(word.str)))) return null; // not a row
  const isText = (word: TextItem): boolean => word.x < header.lapsLeft - TEXT_MARGIN && HAS_LETTER.test(word.str);
  const textWords = [...words.filter(isText), ...extraTeam].sort((a, b) => b.y - a.y || a.x - b.x);
  const driver = textWords.filter((word) => word.x < header.teamLeft - 2).map((word) => word.str).join(' ');
  const team = textWords.filter((word) => word.x >= header.teamLeft - 2).map((word) => word.str).join(' ');
  const tail = words.filter((word) => !isText(word)).map((word) => word.str);
  if (driver === '') fail('Result row without a driver');

  // Right to left: In Pits, the unlabelled number, best speed, best lap.
  const pitsWord = tail.pop();
  if (pitsWord === undefined || !WHOLE.test(pitsWord)) fail('In Pits not readable');
  const beforePits = tail.length > 0 && WHOLE.test(tail[tail.length - 1] ?? '') ? Number(tail.pop()) : null;
  const bestSpeed = tail.length > 0 && isDecimalComma(tail[tail.length - 1] ?? '') ? tail.pop() : undefined; // value not used
  // A car without a timed lap prints no best lap and a best speed of 0,00: the cell before is then the gap.
  const hasBest = bestSpeed !== undefined && Number(bestSpeed.replace(',', '.')) > 0;
  const bestLapWord = hasBest && isClock(tail[tail.length - 1] ?? '') ? tail.pop() : undefined;

  // Left to right: the unlabelled letter (or number), laps, total time, average speed.
  const first = tail[0];
  const second = tail[1];
  const afterTeam = first !== undefined && (/^\p{Lu}$/u.test(first) || (WHOLE.test(first) && second !== undefined && WHOLE.test(second))) ? (tail.shift() ?? null) : null;
  const lapsWord = tail.shift();
  if (lapsWord === undefined || !WHOLE.test(lapsWord)) fail('Laps not readable');
  const totalWord = tail.length > 0 && isClock(tail[0] ?? '') ? tail.shift() : undefined;
  if (tail.length > 0 && isDecimalComma(tail[0] ?? '')) tail.shift(); // average speed: not used
  const stray = tail.filter((word) => !isGapWord(word) && !(disqualified && word === 'DQ'));
  if (stray.length > 0) fail(`Unexpected cells: ${stray.join(' ')}`);
  if (classified && !disqualified && totalWord === undefined) fail('Classified row without a total time');
  const carWord = disqualified || classified ? leading[1] : leading[0];

  return {
    position: classified && !disqualified ? Number(leading[0]?.str) : null,
    carNumber: carWord?.str ?? '',
    driver,
    team: team === '' ? null : team,
    laps: Number(lapsWord),
    totalTimeSec: totalWord === undefined ? null : parseClock(totalWord),
    bestLapSec: bestLapWord === undefined ? null : parseClock(bestLapWord),
    pitStops: Number(pitsWord),
    classified: classified && !disqualified,
    disqualified,
    unlabelled: { afterTeam, beforePits },
  };
}

/**
 * Classified rows start with a position and a car number; rows after a "Not classified" line start
 * with the car number only. The header block is read once and holds for the following pages. Driver
 * and team are kept as printed; a wrapped team name is joined back from the lines next to its row.
 */
export function parseResults(items: readonly TextItem[]): ChrononResult[] {
  const lines = groupLines(items);
  const rows: RawRow[] = [];
  const orphans: { readonly line: Line; readonly header: ResultHeader }[] = [];
  let header: ResultHeader | null = null;
  let classified = true;
  let headerLines = new Set<Line>();
  for (const line of lines) {
    const found = resultHeader(line, lines);
    if (found !== null) {
      header = found;
      headerLines = new Set(lines.filter((other) => other.page === line.page && other.y <= line.y && line.y - other.y <= HEADER_BLOCK));
      continue;
    }
    if (headerLines.has(line)) continue;
    const text = lineText(line.items);
    // From round 11, Audace Tech appends its track-limits report to the results PDF: the table ends there.
    if (/^(?:AUDACETECH TrackLimit|Relatório de penalidades)/i.test(text)) break;
    if (/^not classified/i.test(text)) {
      classified = false;
      continue;
    }
    if (header === null) continue;
    if (isTeamOnlyLine(line, header)) orphans.push({ line, header });
    else rows.push({ line, classified, header });
  }
  const parsed = rows.map((row) => ({ row, result: readResultRow(row, []) }));
  const accepted = parsed.filter((entry) => entry.result !== null).map((entry) => entry.row);
  const extra = new Map<RawRow, TextItem[]>();
  for (const orphan of orphans) {
    let nearest: RawRow | undefined;
    for (const row of accepted) {
      if (row.line.page !== orphan.line.page) continue;
      if (nearest === undefined || Math.abs(row.line.y - orphan.line.y) < Math.abs(nearest.line.y - orphan.line.y)) nearest = row;
    }
    if (nearest === undefined || Math.abs(nearest.line.y - orphan.line.y) > 12) continue; // a lone text line elsewhere on the page
    extra.set(nearest, [...(extra.get(nearest) ?? []), ...orphan.line.items]);
  }
  const results = accepted.map((row) => readResultRow(row, extra.get(row) ?? []) as ChrononResult);
  if (results.length === 0) throw new ChrononParseError('No result rows found');
  const seen = new Set<string>();
  for (const result of results) {
    if (seen.has(result.carNumber)) throw new ChrononParseError(`Car ${result.carNumber} appears twice in the results`);
    seen.add(result.carNumber);
  }
  return results;
}

/**
 * The stewards' notes printed under "Announcements" (fines, drive-throughs), one entry per printed
 * line, as printed. Kept for the record; pages don't show them (no full decision feed, ADR 0017).
 */
export interface ChrononQualifyingRow {
  readonly position: number;
  readonly carNumber: string;
  /** Best time in each segment the car ran; Q1 is run in two groups, a car runs one of them. */
  readonly q1Sec: number | null;
  readonly q2Sec: number | null;
  readonly q3Sec: number | null;
}

/**
 * "Classificatório Geral" (the QF sheet): Pos, #, Driver, Team, a brand letter, then one column per
 * segment — "Q1 1ºG" / "Q1 2ºG" (or "Q1G1" / "Q1G2"), "Q2", "Q3". Times go to the segment whose header
 * centre is nearest. A car disqualified from qualifying keeps its times but is ranked last.
 */
export function parseQualifying(items: readonly TextItem[]): ChrononQualifyingRow[] {
  const lines = groupLines(items);
  const headerAt = lines.findIndex((line) => /^Pos # Driver Team\b/.test(lineText(line.items)));
  const header = lines[headerAt];
  if (header === undefined) throw new ChrononParseError('Qualifying sheet without its "Pos # Driver Team" header');
  // Segment headers: everything right of "Team"; "Q1" followed by "1ºG"/"2ºG" is one column.
  const words = header.items.slice(header.items.findIndex((word) => word.str === 'Team') + 1);
  const columns: { readonly name: 'Q1' | 'Q2' | 'Q3'; readonly centre: number }[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i] as TextItem;
    const next = words[i + 1];
    if (word.str === 'Q1' && next !== undefined && /^\dºG$/.test(next.str)) {
      columns.push({ name: 'Q1', centre: (word.x + next.x + next.width) / 2 });
      i++;
    } else if (/^Q1G\d$/.test(word.str)) columns.push({ name: 'Q1', centre: centre(word) });
    else if (word.str === 'Q2' || word.str === 'Q3') columns.push({ name: word.str, centre: centre(word) });
  }
  if (columns.filter((column) => column.name === 'Q1').length !== 2 || !columns.some((column) => column.name === 'Q2') || !columns.some((column) => column.name === 'Q3')) {
    throw new ChrononParseError('Qualifying header without the Q1 groups, Q2 and Q3', { page: header.page, line: lineText(header.items) });
  }
  const rows: ChrononQualifyingRow[] = [];
  for (const line of lines.slice(headerAt + 1)) {
    if (line.page !== header.page && lineText(line.items).startsWith('Pos # Driver')) continue;
    const [pos, car, ...rest] = line.items;
    if (pos === undefined || car === undefined || !/^\d{1,2}$/.test(pos.str) || !/^\d{1,3}$/.test(car.str)) continue;
    const times = rest.filter((word) => isClock(word.str));
    const best: Record<'Q1' | 'Q2' | 'Q3', number | null> = { Q1: null, Q2: null, Q3: null };
    for (const time of times) {
      const column = [...columns].sort((a, b) => Math.abs(a.centre - centre(time)) - Math.abs(b.centre - centre(time)))[0];
      if (column === undefined) continue;
      if (best[column.name] !== null) throw new ChrononParseError(`Two ${column.name} times in one row`, { page: line.page, line: lineText(line.items) });
      best[column.name] = parseClock(time.str);
    }
    rows.push({ position: Number(pos.str), carNumber: car.str, q1Sec: best.Q1, q2Sec: best.Q2, q3Sec: best.Q3 });
  }
  if (rows.length === 0) throw new ChrononParseError('Qualifying sheet without rows', { page: header.page });
  rows.forEach((row, index) => {
    if (row.position !== index + 1) throw new ChrononParseError(`Qualifying positions out of order at ${row.position}`, { page: header.page });
  });
  return rows;
}

/** QF rows → the debrief's qualifying order: the last segment a car ran and its time there. */
export function toQualifyingRows(rows: readonly ChrononQualifyingRow[]): QualifyingRow[] {
  return rows.map((row) => {
    const segment = row.q3Sec !== null ? 'Q3' : row.q2Sec !== null ? 'Q2' : 'Q1';
    return { driver: row.carNumber, position: row.position, segment, bestSec: segment === 'Q3' ? row.q3Sec : segment === 'Q2' ? row.q2Sec : row.q1Sec };
  });
}

export function parseAnnouncements(items: readonly TextItem[]): string[] {
  const out: string[] = [];
  let open = false;
  for (const line of groupLines(items)) {
    const text = lineText(line.items);
    if (/^announcements$/i.test(text)) {
      open = true;
      continue;
    }
    if (!open) continue;
    if (/^best lap:/i.test(text) || /^page \d/i.test(text)) {
      open = false;
      continue;
    }
    out.push(text);
  }
  return out;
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

/**
 * Printed announcement lines → one entry per note. A note starts with a car ("#24 - …") or a team
 * ("EQUIPE …", "EQUIPES …"); any other line continues the note above it (the sheet wraps long notes).
 */
export function joinAnnouncementLines(lines: readonly string[]): string[] {
  const notes: string[] = [];
  for (const line of lines) {
    const startsNote = /^#\d/.test(line) || /^EQUIPES?\b/i.test(line) || notes.length === 0;
    if (startsNote) notes.push(line);
    else notes[notes.length - 1] = `${notes[notes.length - 1] as string} ${line}`;
  }
  return notes;
}
