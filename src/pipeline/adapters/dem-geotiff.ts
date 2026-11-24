// Copernicus DEM GLO-30 tile (Cloud-Optimised GeoTIFF: tiled float32, DEFLATE, floating-point
// predictor) → an ElevationGrid crop around the circuit (ADR 0018). The TIFF decoding is `geotiff`
// (MIT, pinned), allowed only in this file (tests/unit/architecture.test.ts), like pdf.js for Chronon.
// The crop is small; it is saved next to the tile so later runs don't need the 41 MB tile.

import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { ElevationGrid } from '../../core/track/terrain.ts';

export class DemError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DemError';
  }
}

export interface Bounds {
  readonly minLat: number;
  readonly maxLat: number;
  readonly minLon: number;
  readonly maxLon: number;
}

/** The crop as saved in .cache/dem/: the grid plus where it came from. */
export interface DemCrop {
  readonly kind: 'racecraft-dem-crop';
  readonly sourceTile: string;
  readonly bounds: Bounds;
  readonly grid: Omit<ElevationGrid, 'values'> & { readonly values: readonly number[] };
}

const RASTER_PIXEL_IS_POINT = 2;

/**
 * Read the cells covering `bounds` (plus one cell of margin) from a north-up WGS 84 GeoTIFF: a local
 * path, or an http(s) URL of a Cloud-Optimised GeoTIFF (only the tiles needed are requested, by range).
 */
export async function cropGeoTiff(tifPath: string, bounds: Bounds, headers: Readonly<Record<string, string>> = {}): Promise<DemCrop['grid']> {
  const { fromFile, fromUrl } = await import('geotiff');
  const tiff = /^https?:\/\//.test(tifPath) ? await fromUrl(tifPath, { headers: { ...headers }, allowFullFile: false }) : await fromFile(tifPath);
  try {
    const image = await tiff.getImage();
    const [originLon, originLat] = image.getOrigin() as [number, number];
    const [stepLon, stepLatSigned] = image.getResolution() as [number, number];
    if (!(stepLon > 0) || !(stepLatSigned < 0)) throw new DemError(`${tifPath}: not a north-up grid (resolution ${stepLon}, ${stepLatSigned})`);
    const stepLat = -stepLatSigned;
    const geoKeys = image.getGeoKeys() as Record<string, unknown> | null;
    // Pixel-is-point: the origin is the centre of the top-left cell (Copernicus DGED, Product Handbook
    // §1.2.2). Pixel-is-area: the origin is its corner, so the centre is half a cell in.
    const isPoint = geoKeys?.['GTRasterTypeGeoKey'] === RASTER_PIXEL_IS_POINT;
    const centreLon = isPoint ? originLon : originLon + stepLon / 2;
    const centreLat = isPoint ? originLat : originLat - stepLat / 2;
    const left = Math.max(0, Math.floor((bounds.minLon - centreLon) / stepLon) - 1);
    const right = Math.min(image.getWidth(), Math.ceil((bounds.maxLon - centreLon) / stepLon) + 2);
    const top = Math.max(0, Math.floor((centreLat - bounds.maxLat) / stepLat) - 1);
    const bottom = Math.min(image.getHeight(), Math.ceil((centreLat - bounds.minLat) / stepLat) + 2);
    if (left >= right || top >= bottom) throw new DemError(`${tifPath}: the bounds ${JSON.stringify(bounds)} are outside the tile`);
    const [band] = (await image.readRasters({ window: [left, top, right, bottom], samples: [0] })) as unknown as [ArrayLike<number>];
    const noData = image.getGDALNoData();
    return {
      topLat: centreLat - top * stepLat,
      leftLon: centreLon + left * stepLon,
      stepLatDeg: stepLat,
      stepLonDeg: stepLon,
      width: right - left,
      height: bottom - top,
      values: Array.from(band, (value) => Math.round(value * 100) / 100),
      noData: noData === null ? null : Number(noData),
    };
  } finally {
    tiff.close();
  }
}

function isCrop(value: unknown): value is DemCrop {
  return typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'racecraft-dem-crop';
}

/** Where to read the tile when neither the crop nor a local copy is there (null: don't download). */
export interface RemoteTile {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
}

/**
 * The saved crop when it covers `bounds`; otherwise cut it from the local tile, or from `remote` (range
 * reads), and save it. Throws DemError when none of them is available.
 */
export async function loadDemCrop(cropPath: string, tifPath: string, tileName: string, bounds: Bounds, remote: RemoteTile | null = null): Promise<DemCrop> {
  const saved = await readFile(cropPath, 'utf8').then((text) => JSON.parse(text) as unknown, (error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; // not cut yet
    throw error;
  });
  if (isCrop(saved) && saved.sourceTile === tileName && saved.bounds.minLat <= bounds.minLat && saved.bounds.maxLat >= bounds.maxLat && saved.bounds.minLon <= bounds.minLon && saved.bounds.maxLon >= bounds.maxLon) return saved;
  const tileExists = await access(tifPath).then(() => true, () => false);
  if (!tileExists && remote === null) throw new DemError(`Neither the crop (${cropPath}) nor the tile (${tifPath}) is in the cache`);
  let grid: DemCrop['grid'];
  try {
    grid = tileExists ? await cropGeoTiff(tifPath, bounds) : await cropGeoTiff((remote as RemoteTile).url, bounds, (remote as RemoteTile).headers);
  } catch (error: unknown) {
    if (error instanceof DemError) throw error;
    throw new DemError(`Could not read ${tileExists ? tifPath : (remote as RemoteTile).url}: ${error instanceof Error ? error.message : String(error)}`);
  }
  await mkdir(dirname(cropPath), { recursive: true });
  const crop: DemCrop = { kind: 'racecraft-dem-crop', sourceTile: tileName, bounds, grid };
  await writeFile(cropPath, `${JSON.stringify(crop)}\n`, 'utf8');
  return crop;
}
