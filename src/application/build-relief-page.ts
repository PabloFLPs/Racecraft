// Use case: a circuit's relief from terrain data (ADR 0018) for a circuit with no car positions.
// Throws TerrainError when a gate fails (length, direction, grid coverage): then nothing is published.

import { buildRelief, type Direction, type ElevationGrid, type LatLon, type Relief } from '../core/track/terrain.ts';

/** Bump when the ReliefPage shape changes (src/content.config.ts refuses other versions). */
export const RELIEF_SCHEMA_VERSION = 2;

export interface ReliefPage {
  readonly schemaVersion: typeof RELIEF_SCHEMA_VERSION;
  readonly meta: {
    readonly slug: string;
    readonly circuitName: string;
    readonly publishedLengthM: number;
    readonly generatedAtIso: string;
    /** The OpenStreetMap way the centreline comes from, as found (name as tagged, e.g. "Curvelo Short"). */
    readonly centreline: { readonly source: 'OpenStreetMap'; readonly wayId: string; readonly name: string | null };
    readonly elevation: { readonly source: 'Copernicus DEM GLO-30'; readonly tile: string };
    /** Where distance 0 is: beside the middle of the pit lane (estimated; OSM has no start/finish line). */
    readonly startFinish: { readonly method: 'pit-lane-middle'; readonly pitLaneWayId: string; readonly offsetM: number } | null;
  };
  readonly relief: Relief;
}

export interface ReliefInput {
  readonly slug: string;
  readonly circuitName: string;
  readonly publishedLengthM: number;
  readonly direction: Direction;
  readonly centreline: { readonly wayId: string; readonly name: string | null; readonly points: readonly LatLon[] };
  readonly grid: ElevationGrid;
  readonly tile: string;
  readonly startFinish: ReliefPage['meta']['startFinish'];
}

export function buildReliefPage(input: ReliefInput, generatedAt: Date): ReliefPage {
  const relief = buildRelief(input.centreline.points.slice(0, -1), input.grid, { lengthM: input.publishedLengthM, direction: input.direction });
  return {
    schemaVersion: RELIEF_SCHEMA_VERSION,
    meta: {
      slug: input.slug,
      circuitName: input.circuitName,
      publishedLengthM: input.publishedLengthM,
      generatedAtIso: generatedAt.toISOString(),
      centreline: { source: 'OpenStreetMap', wayId: input.centreline.wayId, name: input.centreline.name },
      elevation: { source: 'Copernicus DEM GLO-30', tile: input.tile },
      startFinish: input.startFinish,
    },
    relief,
  };
}
