// Curvelo relief experiment wiring (ADR 0018): OSM centreline + Copernicus GLO-30 crop → ReliefPage.
// Built only with RACECRAFT_EXPERIMENTS=1. A failed gate (TerrainError) or a missing file is a report
// failure, and no dataset is written.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildReliefPage, type ReliefPage } from '../application/build-relief-page.ts';
import { RELIEF_RULES, type Direction } from '../core/track/terrain.ts';
import { loadDemCrop, type Bounds } from './adapters/dem-geotiff.ts';
import { circuitLoop, parseOsm } from './adapters/osm.ts';

export interface TerrainCircuit {
  readonly slug: string;
  readonly circuitName: string;
  /** Published length (the timing sheets print "Curvelo 3.330m"). */
  readonly lengthM: number;
  readonly direction: Direction;
  readonly osmFile: string;
  readonly demTile: string;
}

export const CURVELO: TerrainCircuit = {
  slug: 'curvelo',
  circuitName: 'Circuito dos Cristais, Curvelo',
  lengthM: 3330,
  direction: 'anticlockwise',
  osmFile: 'curvelo.osm',
  demTile: 'Copernicus_DSM_COG_10_S19_00_W045_00_DEM',
};

/** Margin around the centreline's box for the DEM crop (≈ 330 m): room for bilinear sampling. */
const CROP_MARGIN_DEG = 0.003;

export const reliefDatasetPath = (dataDir: string, circuit: TerrainCircuit): string => join(dataDir, 'experiments', 'relief', `${circuit.slug}.json`);

export async function generateRelief(circuit: TerrainCircuit, cacheDir: string, generatedAt: Date): Promise<ReliefPage> {
  const osm = parseOsm(await readFile(join(cacheDir, 'osm', circuit.osmFile), 'utf8'));
  const loop = circuitLoop(osm, circuit.lengthM, RELIEF_RULES.maxLengthDeviation);
  const lats = loop.points.map((point) => point.lat);
  const lons = loop.points.map((point) => point.lon);
  const bounds: Bounds = {
    minLat: Math.min(...lats) - CROP_MARGIN_DEG, maxLat: Math.max(...lats) + CROP_MARGIN_DEG,
    minLon: Math.min(...lons) - CROP_MARGIN_DEG, maxLon: Math.max(...lons) + CROP_MARGIN_DEG,
  };
  const crop = await loadDemCrop(join(cacheDir, 'dem', `${circuit.slug}-crop.json`), join(cacheDir, 'dem', `${circuit.demTile}.tif`), circuit.demTile, bounds);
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
