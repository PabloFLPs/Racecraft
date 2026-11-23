// Adapter: TracingInsights telemetry/corners -> elevation-lab inputs.

import { column, DataSourceError, rawUrl, type SessionRef, type TracingInsightsClient } from '../source/client.ts';
import { isRecord, toNumber, toText, type Columnar } from '../source/coerce.ts';
import type { CornerMarker, LapTrace } from '../../core/track/profile.ts';

export interface CircuitInfo {
  readonly circuitName: string;
  readonly rotationDeg: number;
  readonly corners: CornerMarker[];
  readonly raceDateIso: string;
}

/** Fastest clean laps of the session, at most one per driver (different cars = independent GPS traces). */
export async function pickFastestLaps(client: TracingInsightsClient, ref: SessionRef, count: number): Promise<{ driver: string; lap: number }[]> {
  const data = await client.columnar(ref, 'session_laptimes.json');
  const source = rawUrl(ref, 'session_laptimes.json');
  const times = column(data, 'time', source).map(toNumber);
  const lapNumbers = column(data, 'lap', source).map(toNumber);
  const drivers = column(data, 'drv', source).map(toText);
  const deleted = data['del'] ?? [];
  const candidates = times
    .map((time, index) => ({ time, lap: lapNumbers[index] ?? null, driver: drivers[index] ?? '', deleted: deleted[index] === true || deleted[index] === 'True' }))
    .filter((row): row is { time: number; lap: number; driver: string; deleted: boolean } => row.time !== null && row.lap !== null && !row.deleted)
    .sort((a, b) => a.time - b.time);
  const chosen: { driver: string; lap: number }[] = [];
  for (const row of candidates) {
    if (chosen.some((pick) => pick.driver === row.driver)) continue;
    chosen.push({ driver: row.driver, lap: row.lap });
    if (chosen.length === count) break;
  }
  return chosen;
}

export async function loadLapTrace(client: TracingInsightsClient, ref: SessionRef, driver: string, lap: number): Promise<LapTrace> {
  const relativePath = `${driver}/${lap}_tel.json`;
  const source = rawUrl(ref, relativePath);
  const raw = await client.json(ref, relativePath);
  if (!isRecord(raw) || !isRecord(raw['tel'])) throw new DataSourceError('Telemetry file without "tel"', source);
  const data = raw['tel'] as Columnar;
  const names = ['rel_distance', 'distance', 'x', 'y', 'z', 'speed', 'brake'] as const;
  const columns = names.map((name) => column(data, name, source).map(toNumber));
  const rows = columns[0]!.map((_, index) => columns.map((values) => values[index] ?? null));
  const complete = rows.filter((row): row is number[] => row.every((value) => value !== null));
  if (complete.length < rows.length * 0.9) throw new DataSourceError(`Too many incomplete samples (${rows.length - complete.length}/${rows.length})`, source);
  // FastF1 position data is in decimetres; distance is in metres.
  return {
    label: `${driver} V${lap}`,
    relativeDistance: complete.map((row) => row[0]!),
    distanceM: complete.map((row) => row[1]!),
    xM: complete.map((row) => row[2]! / 10),
    yM: complete.map((row) => row[3]! / 10),
    zM: complete.map((row) => row[4]! / 10),
    speedKmh: complete.map((row) => row[5]!),
    brake: complete.map((row) => row[6]! >= 0.5),
  };
}

export async function loadCircuitInfo(client: TracingInsightsClient, ref: SessionRef): Promise<CircuitInfo> {
  const [corners, info] = await Promise.all([client.columnar(ref, 'corners.json'), client.json(ref, 'session_info.json')]);
  const source = rawUrl(ref, 'corners.json');
  const numbers = column(corners, 'CornerNumber', source).map(toNumber);
  const distances = column(corners, 'Distance', source).map(toNumber);
  const record = corners as Record<string, unknown>;
  const sessionInfo = isRecord(info) && isRecord(info['session_info']) ? info['session_info'] : {};
  return {
    circuitName: toText(record['CircuitName']),
    rotationDeg: toNumber(record['Rotation']) ?? 0,
    corners: numbers.map((number, index) => ({ number: number ?? index + 1, distanceM: distances[index] ?? 0 })),
    raceDateIso: toText(sessionInfo['StartDate']),
  };
}
