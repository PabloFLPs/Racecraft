// Adapter: TracingInsights columnar JSON -> race-debrief domain types.
// Fetching/caching lives in shared/f1-data so every app behaves the same.

import { column, DataSourceError, rawUrl, type SessionRef, type TracingInsightsClient } from '../source/client.ts';
import { isRecord, toBoolean, toNumber, toText, type Columnar } from '../source/coerce.ts';
import type { Compound, Corner, Driver, Lap, RaceControlMessage, RaceSession, RaceWeather, TelemetrySample } from '../../core/race/types.ts';
import type { QualifyingLap, QualifyingSegment } from '../../core/race/qualifying.ts';
import { median } from '../../core/race/analysis.ts';

export { DataSourceError, type SessionRef };

const COMPOUNDS: readonly Compound[] = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET', 'UNKNOWN'];
function toCompound(value: unknown): Compound {
  const text = toText(value).toUpperCase();
  return (COMPOUNDS as readonly string[]).includes(text) ? (text as Compound) : 'UNKNOWN';
}

function asColumnar(value: unknown, url: string): Columnar {
  if (!isRecord(value)) throw new DataSourceError('Expected a columnar JSON object', url);
  return value as Columnar;
}

// ---------- parsers ----------

function parseDrivers(value: unknown, url: string): Driver[] {
  if (!isRecord(value) || !Array.isArray(value['drivers'])) throw new DataSourceError('drivers.json without "drivers"', url);
  return value['drivers'].filter(isRecord).map((row) => ({
    code: toText(row['driver']),
    number: toText(row['dn']),
    firstName: toText(row['fn']),
    lastName: toText(row['ln']),
    team: toText(row['team']),
    teamColor: toText(row['tc']) || '888888',
  }));
}

function parseLaps(value: unknown, url: string): Lap[] {
  const data = asColumnar(value, url);
  const driver = column(data, 'drv', url);
  const lap = column(data, 'lap', url);
  const time = column(data, 'time', url);
  const compound = column(data, 'compound', url);
  const stint = column(data, 'stint', url);
  const life = column(data, 'life', url);
  const position = column(data, 'pos', url);
  const status = column(data, 'status', url);
  const sessionTime = column(data, 'sesT', url);
  const pitIn = column(data, 'pin', url);
  const pitOut = column(data, 'pout', url);
  const speedTrap = column(data, 'vst', url);
  const deleted = column(data, 'del', url);
  const rainfall = data['wR'] ?? [];
  // Sectors are optional: an older or partial file still loads (sectors null).
  const sectorColumn = (name: string): readonly unknown[] => (Array.isArray(data[name]) ? data[name] : []);
  const [s1, s2, s3] = [sectorColumn('s1'), sectorColumn('s2'), sectorColumn('s3')];

  return driver.map((code, index) => ({
    driver: toText(code),
    lap: toNumber(lap[index]) ?? 0,
    timeSec: toNumber(time[index]),
    compound: toCompound(compound[index]),
    stint: toNumber(stint[index]) ?? 0,
    tyreLife: toNumber(life[index]),
    position: toNumber(position[index]),
    trackStatus: toText(status[index]),
    sessionTimeEndSec: toNumber(sessionTime[index]),
    pitInSec: toNumber(pitIn[index]),
    pitOutSec: toNumber(pitOut[index]),
    topSpeedKmh: toNumber(speedTrap[index]),
    rainfall: toBoolean(rainfall[index]),
    deleted: toBoolean(deleted[index]) ?? false,
    sectorsSec: [toNumber(s1[index]), toNumber(s2[index]), toNumber(s3[index])],
  }));
}

function parseCorners(value: unknown, url: string): { corners: Corner[]; pitLossSec: number | null; pitLossUnderScSec: number | null; pitLossUnderVscSec: number | null; circuitName: string } {
  const data = asColumnar(value, url);
  const numbers = column(data, 'CornerNumber', url);
  const distances = column(data, 'Distance', url);
  const record = value as Record<string, unknown>;
  return {
    corners: numbers.map((number, index) => ({ number: toNumber(number) ?? index + 1, distanceM: toNumber(distances[index]) ?? 0 })),
    pitLossSec: toNumber(record['PitLossNormal']),
    pitLossUnderScSec: toNumber(record['PitLossSC']),
    pitLossUnderVscSec: toNumber(record['PitLossVSC']),
    circuitName: toText(record['CircuitName']),
  };
}

function parseRaceControl(value: unknown, url: string): RaceControlMessage[] {
  const data = asColumnar(value, url);
  const messages = column(data, 'msg', url);
  const laps = column(data, 'lap', url);
  return messages.map((message, index) => ({ lap: toNumber(laps[index]), message: toText(message) }));
}

const SEGMENTS: readonly QualifyingSegment[] = ['Q1', 'Q2', 'Q3'];

function parseQualifying(value: unknown, url: string): QualifyingLap[] {
  const data = asColumnar(value, url);
  const driver = column(data, 'drv', url);
  const time = column(data, 'time', url);
  const segment = column(data, 'qs', url);
  const deleted = column(data, 'del', url);
  return driver.map((code, index) => {
    const part = toText(segment[index]);
    return {
      driver: toText(code),
      segment: (SEGMENTS as readonly string[]).includes(part) ? (part as QualifyingSegment) : null,
      timeSec: toNumber(time[index]),
      deleted: toBoolean(deleted[index]) ?? false,
    };
  });
}

/**
 * The same Grand Prix's qualifying laps, or null when that session is not published (or not cached
 * offline). The page then says the qualifying position is unavailable; other errors propagate.
 */
async function loadQualifying(client: TracingInsightsClient, ref: SessionRef): Promise<QualifyingLap[] | null> {
  const qualifying = { ...ref, sessionName: 'Qualifying' };
  try {
    return parseQualifying(await client.json(qualifying, 'session_laptimes.json'), rawUrl(qualifying, 'session_laptimes.json'));
  } catch (error: unknown) {
    if (error instanceof DataSourceError && (error.status === 404 || client.options.offline)) {
      console.warn(`No qualifying for ${ref.eventName}: ${error.message}`);
      return null;
    }
    throw error;
  }
}

const tenth = (values: readonly number[]): number => Math.round((median(values) ?? 0) * 10) / 10;

/** weather.json → medians; null when the file is absent or has no temperatures. Exact zeros are sensor
 * dropouts (São Paulo 2026 reads 0 °C track mid-race) and are skipped. */
export function parseWeather(raw: unknown): RaceWeather | null {
  if (!isRecord(raw)) return null;
  const numbers = (key: string): number[] => (Array.isArray(raw[key]) ? raw[key].filter((value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value !== 0) : []);
  const track = numbers('wTT'), air = numbers('wAT');
  if (track.length === 0 || air.length === 0) return null;
  return { trackTempC: tenth(track), airTempC: tenth(air), trackTempMinC: Math.min(...track), trackTempMaxC: Math.max(...track), samples: track.length };
}

async function loadWeather(client: TracingInsightsClient, ref: SessionRef): Promise<RaceWeather | null> {
  try {
    return parseWeather(await client.json(ref, 'weather.json'));
  } catch (error: unknown) {
    if (error instanceof DataSourceError && error.status === 404) return null;
    throw error;
  }
}

export async function loadRaceSession(client: TracingInsightsClient, ref: SessionRef): Promise<RaceSession> {
  const [driversRaw, lapsRaw, cornersRaw, rcmRaw, infoRaw, qualifying] = await Promise.all([
    client.json(ref, 'drivers.json'),
    client.json(ref, 'session_laptimes.json'),
    client.json(ref, 'corners.json'),
    client.json(ref, 'rcm.json'),
    client.json(ref, 'session_info.json'),
    loadQualifying(client, ref),
  ]);
  const weather = await loadWeather(client, ref);
  const cornerData = parseCorners(cornersRaw, rawUrl(ref, 'corners.json'));
  const info = isRecord(infoRaw) ? infoRaw : {};
  const sessionInfo = isRecord(info['session_info']) ? info['session_info'] : {};
  return {
    year: ref.year,
    eventName: ref.eventName,
    circuitName: cornerData.circuitName,
    dateIso: toText(sessionInfo['StartDate']),
    totalLaps: toNumber(info['total_laps']),
    pitLossSec: cornerData.pitLossSec,
    pitLossUnderScSec: cornerData.pitLossUnderScSec,
    pitLossUnderVscSec: cornerData.pitLossUnderVscSec,
    drivers: parseDrivers(driversRaw, rawUrl(ref, 'drivers.json')),
    laps: parseLaps(lapsRaw, rawUrl(ref, 'session_laptimes.json')),
    corners: cornerData.corners,
    raceControl: parseRaceControl(rcmRaw, rawUrl(ref, 'rcm.json')),
    qualifying,
    weather,
  };
}

export async function loadLapTelemetry(client: TracingInsightsClient, ref: SessionRef, driver: string, lap: number): Promise<TelemetrySample[]> {
  const relativePath = `${driver}/${lap}_tel.json`;
  const url = rawUrl(ref, relativePath);
  const raw = await client.json(ref, relativePath);
  if (!isRecord(raw) || !isRecord(raw['tel'])) throw new DataSourceError('Telemetry file without "tel"', url);
  const data = raw['tel'] as Columnar;
  const distance = column(data, 'distance', url);
  const time = column(data, 'time', url);
  const speed = column(data, 'speed', url);
  const throttle = column(data, 'throttle', url);
  const brake = column(data, 'brake', url);
  const gear = column(data, 'gear', url);
  // Positions are optional: a lap without them still feeds the speed/time duel.
  const xs = Array.isArray(data['x']) ? data['x'] : [];
  const ys = Array.isArray(data['y']) ? data['y'] : [];
  const samples: TelemetrySample[] = [];
  distance.forEach((value, index) => {
    const distanceM = toNumber(value);
    const timeSec = toNumber(time[index]);
    const speedKmh = toNumber(speed[index]);
    if (distanceM === null || timeSec === null || speedKmh === null) return; // unusable sample, counted below
    samples.push({
      distanceM,
      timeSec,
      speedKmh,
      throttlePct: toNumber(throttle[index]) ?? 0,
      brake: toBoolean(brake[index]) ?? false,
      gear: toNumber(gear[index]) ?? 0,
      x: toNumber(xs[index]),
      y: toNumber(ys[index]),
    });
  });
  if (samples.length < distance.length * 0.9) {
    throw new DataSourceError(`Too many unusable samples (${distance.length - samples.length}/${distance.length})`, url);
  }
  return samples.sort((a, b) => a.distanceM - b.distanceM);
}
