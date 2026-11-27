// Speedhive JSON → track-day entries (ADR 0020). The API writes lap times loosely: "2:1.036" is 2:01.036,
// "1:3:22.862" is 1 h 3 min 22.862 s, "01:58.562" pads. Times of day are local, without a zone.

import type { TrackDayEntry, TrackDayLap } from '../../core/track-day/session.ts';
import { DataSourceError } from '../source/client.ts';
import { isRecord } from '../source/coerce.ts';

/** "h:m:s.fff" | "m:s.fff" | "s.fff" → seconds. Null for an empty or zero time ("00.000"). */
export function parseSpeedhiveTime(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+(?::\d+){0,2}(?:\.\d+)?$/.test(trimmed)) throw new DataSourceError(`Unreadable lap time "${text}"`, 'speedhive');
  const parts = trimmed.split(':').map(Number);
  const seconds = parts.reduce((total, part) => total * 60 + part, 0);
  return seconds === 0 ? null : Math.round(seconds * 1000) / 1000;
}

/** "2024-04-20T09:13:45.944" → seconds since local midnight. */
export function parseClock(text: string): number {
  const match = /T(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(text);
  if (match === null) throw new DataSourceError(`Unreadable time of day "${text}"`, 'speedhive');
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Math.round(Number(match[3]) * 1000) / 1000;
}

const text = (value: unknown, what: string): string => {
  if (typeof value === 'string' && value.trim() !== '') return value.trim();
  if (typeof value === 'number') return String(value);
  throw new DataSourceError(`Missing ${what}`, 'speedhive');
};
const num = (value: unknown, what: string): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  throw new DataSourceError(`Missing ${what}`, 'speedhive');
};

export interface SpeedhiveClassification {
  readonly classes: readonly string[];
  readonly rows: readonly { readonly position: number; readonly number: string; readonly name: string; readonly carClass: string; readonly classPosition: number }[];
}

export function readClassification(raw: unknown): SpeedhiveClassification {
  if (!isRecord(raw) || !Array.isArray(raw['rows'])) throw new DataSourceError('Classification without rows', 'speedhive');
  const rows = raw['rows'].map((row: unknown) => {
    if (!isRecord(row)) throw new DataSourceError('Classification row is not an object', 'speedhive');
    return {
      position: num(row['position'], 'position'),
      number: text(row['startNumber'], 'start number'),
      name: text(row['name'], 'name'),
      carClass: text(row['resultClass'], 'class'),
      classPosition: num(row['positionInClass'], 'position in class'),
    };
  });
  const listed = Array.isArray(raw['classes']) ? raw['classes'].filter((value): value is string => typeof value === 'string') : [];
  // Classes in the published order, then any class a row has that the list missed.
  const classes = [...listed, ...[...new Set(rows.map((row) => row.carClass))].filter((name) => !listed.includes(name))];
  return { classes, rows };
}

export function readLaps(raw: unknown): TrackDayLap[] {
  if (!isRecord(raw) || !Array.isArray(raw['laps'])) throw new DataSourceError('Lap data without laps', 'speedhive');
  const laps: TrackDayLap[] = [];
  for (const lap of raw['laps']) {
    if (!isRecord(lap)) throw new DataSourceError('Lap is not an object', 'speedhive');
    const timeS = parseSpeedhiveTime(text(lap['lapTime'], 'lap time'));
    if (timeS === null) continue;
    const speed = lap['speed'];
    laps.push({ lap: num(lap['lapNr'], 'lap number'), clockS: parseClock(text(lap['timeOfDay'], 'time of day')), timeS, speedKmh: typeof speed === 'number' && speed > 0 ? speed : null });
  }
  return laps.sort((a, b) => a.lap - b.lap);
}

export function toEntries(classification: SpeedhiveClassification, lapsByPosition: ReadonlyMap<number, readonly TrackDayLap[]>): TrackDayEntry[] {
  return classification.rows.map((row) => ({
    key: String(row.position),
    number: row.number,
    name: row.name,
    carClass: row.carClass,
    position: row.position,
    classPosition: row.classPosition,
    laps: lapsByPosition.get(row.position) ?? [],
  }));
}

export interface SpeedhiveEventInfo {
  readonly name: string;
  readonly dateIso: string;
  readonly organizer: string;
  readonly lengthKm: number;
  readonly software: string | null;
  readonly sessionName: string;
}

export function readEvent(raw: unknown, sessionId: number): SpeedhiveEventInfo {
  if (!isRecord(raw)) throw new DataSourceError('Event is not an object', 'speedhive');
  const organization = isRecord(raw['organization']) ? raw['organization'] : {};
  const location = isRecord(raw['location']) ? raw['location'] : {};
  const software = isRecord(raw['uploadSoftware']) && typeof raw['uploadSoftware']['name'] === 'string' ? raw['uploadSoftware']['name'] : null;
  const groups = isRecord(raw['sessions']) && Array.isArray(raw['sessions']['groups']) ? raw['sessions']['groups'] : [];
  const sessions = groups.flatMap((group: unknown) => (isRecord(group) && Array.isArray(group['sessions']) ? group['sessions'] : []));
  const session = sessions.find((item: unknown) => isRecord(item) && item['id'] === sessionId);
  if (!isRecord(session)) throw new DataSourceError(`Session ${sessionId} is not in the event`, 'speedhive');
  const start = text(session['startTime'], 'session start');
  return {
    name: text(raw['name'], 'event name'),
    dateIso: start.slice(0, 10),
    organizer: text(organization['name'], 'organiser'),
    lengthKm: num(location['length'], 'circuit length'),
    software,
    sessionName: text(session['name'], 'session name'),
  };
}
