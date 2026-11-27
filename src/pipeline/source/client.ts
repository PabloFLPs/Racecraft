// HTTP + on-disk cache for the public TracingInsights repos (github.com/TracingInsights/<year>, Apache-2.0).
// Shared by every app in this repo so caching, errors and URL encoding behave the same everywhere.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isRecord, type Columnar } from './coerce.ts';

export class DataSourceError extends Error {
  readonly url: string;
  readonly status: number | null;
  constructor(message: string, url: string, status: number | null = null) {
    super(`${message} (${url})`);
    this.name = 'DataSourceError';
    this.url = url;
    this.status = status;
  }
}

export interface ClientOptions {
  readonly cacheDir: string;
  readonly offline: boolean;
  /** Ignore cached files and download again (upstream data is sometimes corrected after a race). */
  readonly refresh?: boolean;
  /**
   * Ignore cached files only for events whose cached race started on or after this instant (its
   * `session_info.json` `t0_date`). TracingInsights re-publishes a race in the days after it ("full"
   * telemetry, fixes); older races stay cached. Events with nothing cached download anyway.
   */
  readonly refreshSince?: Date;
}

/** `t0_date` is written without a zone ("2026-03-08T03:01:06.623000") and is UTC. Null when unreadable. */
export function raceStart(sessionInfo: unknown): Date | null {
  const value = isRecord(sessionInfo) ? sessionInfo['t0_date'] : undefined;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) return null;
  const date = new Date(`${value.slice(0, 19)}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export interface SessionRef {
  readonly year: number;
  readonly eventName: string; // e.g. "São Paulo Grand Prix"
  readonly sessionName: string; // e.g. "Race"
}

const RAW_BASE = 'https://raw.githubusercontent.com/TracingInsights';

export function rawUrl(ref: SessionRef, relativePath: string): string {
  const parts = [ref.eventName, ref.sessionName, ...relativePath.split('/')].map(encodeURIComponent);
  return `${RAW_BASE}/${ref.year}/main/${parts.join('/')}`;
}

export class TracingInsightsClient {
  readonly options: ClientOptions;
  /** Files already downloaded in this run: a refresh fetches each file once, then reads the cache. */
  private readonly fetched = new Set<string>();
  private readonly recent = new Map<string, Promise<boolean>>();

  constructor(options: ClientOptions) {
    if (options.offline && (options.refresh === true || options.refreshSince !== undefined)) {
      throw new DataSourceError('refresh and offline cannot be combined', options.cacheDir);
    }
    this.options = options;
  }

  /** Whether this event's cached files should be downloaded again (refreshSince). */
  private isRecent(ref: SessionRef): Promise<boolean> {
    const since = this.options.refreshSince;
    if (since === undefined) return Promise.resolve(false);
    const key = `${ref.year}/${ref.eventName}`;
    let pending = this.recent.get(key);
    if (pending === undefined) {
      const infoPath = this.cachePath({ ...ref, sessionName: 'Race' }, 'session_info.json');
      pending = readFile(infoPath, 'utf8').then(
        (text) => {
          const start = raceStart(JSON.parse(text) as unknown);
          return start !== null && start.getTime() >= since.getTime();
        },
        (error: unknown) => {
          if (isRecord(error) && error['code'] === 'ENOENT') return false;
          throw error;
        },
      );
      this.recent.set(key, pending);
    }
    return pending;
  }

  private cachePath(ref: SessionRef, relativePath: string): string {
    return join(this.options.cacheDir, String(ref.year), ref.eventName, ref.sessionName, ...relativePath.split('/'));
  }

  /** Cached JSON fetch. A corrupt cache file throws (it is never silently refetched). */
  async json(ref: SessionRef, relativePath: string): Promise<unknown> {
    const url = rawUrl(ref, relativePath);
    const cachePath = this.cachePath(ref, relativePath);
    const refresh = !this.fetched.has(cachePath) && (this.options.refresh === true || (await this.isRecent(ref)));
    if (!refresh) {
      try {
        return JSON.parse(await readFile(cachePath, 'utf8')) as unknown;
      } catch (error: unknown) {
        if (!isRecord(error) || error['code'] !== 'ENOENT') throw error;
        if (this.options.offline) throw new DataSourceError('Not in cache and offline mode is on', url);
      }
    }
    const response = await fetch(url);
    if (!response.ok) throw new DataSourceError(`HTTP ${response.status}`, url, response.status);
    const text = await response.text();
    const parsed = JSON.parse(text) as unknown;
    await mkdir(dirname(cachePath), { recursive: true });
    await writeFile(cachePath, text, 'utf8');
    this.fetched.add(cachePath);
    return parsed;
  }

  async columnar(ref: SessionRef, relativePath: string): Promise<Columnar> {
    const value = await this.json(ref, relativePath);
    if (!isRecord(value)) throw new DataSourceError('Expected a columnar JSON object', rawUrl(ref, relativePath));
    return value as Columnar;
  }

  /** True when the session has been published (session_info.json exists). Other errors propagate. */
  async hasSession(ref: SessionRef): Promise<boolean> {
    try {
      await this.json(ref, 'session_info.json');
      return true;
    } catch (error: unknown) {
      if (error instanceof DataSourceError && (error.status === 404 || this.options.offline)) return false;
      throw error;
    }
  }
}

export function column(data: Columnar, name: string, source: string): readonly unknown[] {
  const values = data[name];
  if (!Array.isArray(values)) throw new DataSourceError(`Missing column "${name}"`, source);
  return values;
}
