// Track temperatures measured by Audace Tech at Stock Car events (ADR 0025 addendum): three sensors
// (start/finish and two intermediate points), one reading a minute, one CSV a day. The page
// crono.audacetech.com.br/temperaturas/ lists the days in indice.json ("csv") and links each day's
// file as tt/temperaturas<YYYY-MM-DD>.csv; only listed days are downloaded, once, into
// .cache/track-temps/. Never committed or served; the pages show derived numbers with a link.

import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { USER_AGENT } from './chronon.ts';
import { DataSourceError } from './client.ts';

export const AUDACE_TEMPERATURES_PAGE = 'http://crono.audacetech.com.br/temperaturas/';
export const AUDACE_TEMPERATURES_INDEX = 'http://crono.audacetech.com.br/temperaturas/indice.json';
export const trackTemperatureCsvUrl = (dateIso: string): string => `http://crono.audacetech.com.br/tt/temperaturas${dateIso}.csv`;
export const trackTemperatureCachePath = (cacheDir: string, dateIso: string): string => join(cacheDir, 'track-temps', `${dateIso}.csv`);
const indexCachePath = (cacheDir: string): string => join(cacheDir, 'track-temps', 'indice.json');

const exists = (path: string): Promise<boolean> => access(path).then(() => true, () => false);

/** The days the index lists with a CSV, as YYYY-MM-DD. */
export function listedDays(raw: unknown): ReadonlySet<string> {
  const csv = typeof raw === 'object' && raw !== null ? (raw as { csv?: unknown }).csv : undefined;
  if (!Array.isArray(csv)) throw new DataSourceError('Track temperature index without a "csv" list', AUDACE_TEMPERATURES_INDEX);
  return new Set(csv.filter((day): day is string => typeof day === 'string' && /^\d{8}$/.test(day)).map((day) => `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`));
}

/**
 * Makes sure each wanted day that the index lists is cached. The index is refreshed online (new events
 * add days); offline, the cached index and files are used as they are. Returns the cached days and
 * what could not be had (one line each), never throwing for a single day.
 */
export async function ensureTrackTemperatures(dates: readonly string[], cacheDir: string, offline: boolean): Promise<{ readonly cached: ReadonlySet<string>; readonly missing: readonly string[] }> {
  const missing: string[] = [];
  const cached = new Set<string>();
  let listed: ReadonlySet<string> | null = null;
  try {
    if (offline) {
      if (await exists(indexCachePath(cacheDir))) listed = listedDays(JSON.parse(await readFile(indexCachePath(cacheDir), 'utf8')) as unknown);
    } else {
      const response = await fetch(AUDACE_TEMPERATURES_INDEX, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
      if (!response.ok) throw new DataSourceError(`HTTP ${response.status}`, AUDACE_TEMPERATURES_INDEX, response.status);
      const text = await response.text();
      listed = listedDays(JSON.parse(text) as unknown);
      await mkdir(join(cacheDir, 'track-temps'), { recursive: true });
      await writeFile(indexCachePath(cacheDir), text, 'utf8');
    }
  } catch (error: unknown) {
    if (!(error instanceof DataSourceError) && !(error instanceof SyntaxError) && !(error instanceof TypeError)) throw error;
    missing.push(`track temperature index: ${error.message}`);
  }
  for (const dateIso of new Set(dates)) {
    const path = trackTemperatureCachePath(cacheDir, dateIso);
    if (await exists(path)) {
      cached.add(dateIso);
      continue;
    }
    if (listed !== null && !listed.has(dateIso)) continue; // no readings that day: nothing to fetch
    if (offline || listed === null) {
      missing.push(`${dateIso}: track temperatures not cached${offline ? ' (offline)' : ''}`);
      continue;
    }
    const url = trackTemperatureCsvUrl(dateIso);
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!response.ok) throw new DataSourceError(`HTTP ${response.status}`, url, response.status);
      const text = await response.text();
      if (!text.replace(/^﻿/, '').startsWith('[Data];[Hora]')) throw new DataSourceError('Not a track temperature CSV', url);
      await mkdir(join(cacheDir, 'track-temps'), { recursive: true });
      await writeFile(path, text, 'utf8');
      cached.add(dateIso);
    } catch (error: unknown) {
      if (!(error instanceof DataSourceError) && !(error instanceof TypeError)) throw error;
      missing.push(`${dateIso}: ${error.message}`);
    }
  }
  return { cached, missing };
}
