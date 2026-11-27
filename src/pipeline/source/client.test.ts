import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataSourceError, raceStart, TracingInsightsClient, type SessionRef } from './client.ts';

const RECENT: SessionRef = { year: 2026, eventName: 'Las Vegas Grand Prix', sessionName: 'Race' };
const OLD: SessionRef = { year: 2026, eventName: 'Australian Grand Prix', sessionName: 'Race' };

async function cacheWith(files: Record<string, unknown>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'racecraft-client-'));
  for (const [path, value] of Object.entries(files)) {
    await mkdir(join(dir, ...path.split('/').slice(0, -1)), { recursive: true });
    await writeFile(join(dir, ...path.split('/')), JSON.stringify(value), 'utf8');
  }
  return dir;
}

/** fetch stub answering every URL with `{ fresh: <url> }`, counting calls. */
function stubFetch(): { calls: string[] } {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify({ fresh: url }), { status: 200 });
  });
  return { calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('raceStart', () => {
  it('reads t0_date as UTC and ignores the microseconds', () => {
    expect(raceStart({ t0_date: '2026-03-08T03:01:06.623000' })?.toISOString()).toBe('2026-03-08T03:01:06.000Z');
  });
  it('is null when the field is missing or malformed', () => {
    expect(raceStart({})).toBeNull();
    expect(raceStart({ t0_date: 'soon' })).toBeNull();
    expect(raceStart(null)).toBeNull();
  });
});

describe('refreshSince', () => {
  const since = new Date('2026-11-17T00:00:00Z');

  it('downloads a recent race again, once per run, and keeps an older race cached', async () => {
    const cacheDir = await cacheWith({
      '2026/Las Vegas Grand Prix/Race/session_info.json': { t0_date: '2026-11-22T03:55:00.000000' },
      '2026/Las Vegas Grand Prix/Race/laps.json': { stale: true },
      '2026/Las Vegas Grand Prix/Qualifying/session_laptimes.json': { stale: true },
      '2026/Australian Grand Prix/Race/session_info.json': { t0_date: '2026-03-08T03:01:06.623000' },
      '2026/Australian Grand Prix/Race/laps.json': { stale: true },
    });
    const { calls } = stubFetch();
    const client = new TracingInsightsClient({ cacheDir, offline: false, refreshSince: since });

    expect(await client.json(RECENT, 'laps.json')).toHaveProperty('fresh');
    expect(await client.json(RECENT, 'laps.json')).toHaveProperty('fresh'); // second read: from the cache
    expect(await client.json({ ...RECENT, sessionName: 'Qualifying' }, 'session_laptimes.json')).toHaveProperty('fresh'); // same event
    expect(await client.json(OLD, 'laps.json')).toEqual({ stale: true });

    expect(calls).toHaveLength(2);
    expect(JSON.parse(await readFile(join(cacheDir, '2026', 'Las Vegas Grand Prix', 'Race', 'laps.json'), 'utf8'))).toHaveProperty('fresh');
  });

  it('an event with nothing cached is simply downloaded', async () => {
    const cacheDir = await cacheWith({});
    const { calls } = stubFetch();
    const client = new TracingInsightsClient({ cacheDir, offline: false, refreshSince: since });
    expect(await client.hasSession(RECENT)).toBe(true);
    expect(calls).toHaveLength(1);
  });

  it('cannot be combined with offline', () => {
    expect(() => new TracingInsightsClient({ cacheDir: '.', offline: true, refreshSince: since })).toThrow(DataSourceError);
  });
});
