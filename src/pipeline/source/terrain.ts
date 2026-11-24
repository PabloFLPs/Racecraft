// Downloads for the terrain experiment (ADR 0018), so `.cache/` can be rebuilt on any machine with
// normal internet (a Mac, CI). The cloud sandboxes can't reach these hosts; there the files are staged.
//   OpenStreetMap: one API 0.6 `map` call for the circuit's box (data © OpenStreetMap contributors, ODbL).
//   Copernicus GLO-30: the public AWS Open Data bucket; the DEM adapter reads only the COG tiles it needs.

import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { DataSourceError } from './client.ts';
import { USER_AGENT } from './chronon.ts';

export interface Bbox {
  readonly minLat: number;
  readonly minLon: number;
  readonly maxLat: number;
  readonly maxLon: number;
}

/** OSM API 0.6 `map`: every node, way and relation in the box (limit 0.25 square degrees). */
export const osmMapUrl = (box: Bbox): string => `https://api.openstreetmap.org/api/0.6/map?bbox=${box.minLon},${box.minLat},${box.maxLon},${box.maxLat}`;

/** Copernicus DEM GLO-30 as Cloud-Optimised GeoTIFF on AWS Open Data (no account needed). */
export const copernicusTileUrl = (tile: string): string => `https://copernicus-dem-30m.s3.amazonaws.com/${tile}/${tile}.tif`;

type Fetch = (url: string, init: { readonly headers: Readonly<Record<string, string>> }) => Promise<{ readonly ok: boolean; readonly status: number; text(): Promise<string> }>;

/**
 * Makes sure the OSM export is in the cache. Returns null when it is there (or was just downloaded), or
 * a line saying why it is missing (offline, HTTP error, not an OSM file), for the run's failures.
 */
export async function ensureOsmFile(path: string, box: Bbox, offline: boolean, fetchImpl: Fetch = fetch): Promise<string | null> {
  if (await access(path).then(() => true, () => false)) return null;
  const url = osmMapUrl(box);
  if (offline) return `${path}: not in the cache (offline). Download it once from ${url}`;
  try {
    const response = await fetchImpl(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!response.ok) throw new DataSourceError(`HTTP ${response.status}`, url, response.status);
    const text = await response.text();
    if (!/^\s*<\?xml[^>]*>\s*<osm[\s>]/.test(text)) throw new DataSourceError('Not an OSM XML export', url);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text, 'utf8');
    return null;
  } catch (error: unknown) {
    return `${path}: ${error instanceof Error ? error.message : String(error)}`;
  }
}
