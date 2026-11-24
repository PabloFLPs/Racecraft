// Curvelo relief experiment wiring (ADR 0018): OSM centreline + Copernicus GLO-30 crop → ReliefPage.
// Built on every `npm run data`. A failed gate (TerrainError) or a missing file is a report
// failure, and no dataset is written.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildReliefPage, type ReliefPage } from '../application/build-relief-page.ts';
import { RELIEF_RULES, type Direction } from '../core/track/terrain.ts';
import { loadDemCrop, type Bounds } from './adapters/dem-geotiff.ts';
import { USER_AGENT } from './source/chronon.ts';
import { copernicusTileUrl, ensureOsmFile, type Bbox } from './source/terrain.ts';
import { circuitLoop, parseOsm } from './adapters/osm.ts';

export interface TerrainCircuit {
  readonly slug: string;
  readonly circuitName: string;
  /** Published length (the timing sheets print "Curvelo 3.330m"). */
  readonly lengthM: number;
  readonly direction: Direction;
  readonly osmFile: string;
  /** The box the OSM export covers (downloaded with one API `map` call when missing). */
  readonly osmBbox: Bbox;
  readonly demTile: string;
}

export const CURVELO: TerrainCircuit = {
  slug: 'curvelo',
  circuitName: 'Circuito dos Cristais, Curvelo',
  lengthM: 3330,
  direction: 'anticlockwise',
  osmFile: 'curvelo.osm',
  // The bounds of the export Pablo made by hand on 2026-11-24 (same box, so the same ways).
  osmBbox: { minLat: -18.81256, minLon: -44.41734, maxLat: -18.79868, maxLon: -44.40277 },
  demTile: 'Copernicus_DSM_COG_10_S19_00_W045_00_DEM',
};

/** Margin around the centreline's box for the DEM crop (≈ 330 m): room for bilinear sampling. */
const CROP_MARGIN_DEG = 0.003;

export const reliefDatasetPath = (dataDir: string, circuit: TerrainCircuit): string => join(dataDir, 'experiments', 'relief', `${circuit.slug}.json`);

/**
 * `offline`: use only what is in `.cache/` (no OSM call, no DEM range reads). A missing file throws
 * with the URL to fetch it from.
 */
export async function generateRelief(circuit: TerrainCircuit, cacheDir: string, generatedAt: Date, offline = true): Promise<ReliefPage> {
  const osmPath = join(cacheDir, 'osm', circuit.osmFile);
  const osmProblem = await ensureOsmFile(osmPath, circuit.osmBbox, offline);
  if (osmProblem !== null) throw new Error(osmProblem);
  const osm = parseOsm(await readFile(osmPath, 'utf8'));
  const loop = circuitLoop(osm, circuit.lengthM, RELIEF_RULES.maxLengthDeviation);
  const lats = loop.points.map((point) => point.lat);
  const lons = loop.points.map((point) => point.lon);
  const bounds: Bounds = {
    minLat: Math.min(...lats) - CROP_MARGIN_DEG, maxLat: Math.max(...lats) + CROP_MARGIN_DEG,
    minLon: Math.min(...lons) - CROP_MARGIN_DEG, maxLon: Math.max(...lons) + CROP_MARGIN_DEG,
  };
  const remote = offline ? null : { url: copernicusTileUrl(circuit.demTile), headers: { 'User-Agent': USER_AGENT } };
  const crop = await loadDemCrop(join(cacheDir, 'dem', `${circuit.slug}-crop.json`), join(cacheDir, 'dem', `${circuit.demTile}.tif`), circuit.demTile, bounds, remote);
  return buildReliefPage({
    slug: circuit.slug,
    circuitName: circuit.circuitName,
    publishedLengthM: circuit.lengthM,
    direction: circuit.direction,
    centreline: { wayId: loop.wayId, name: loop.name, points: loop.points },
    grid: crop.grid,
    tile: circuit.demTile,
  }, generatedAt);
}
