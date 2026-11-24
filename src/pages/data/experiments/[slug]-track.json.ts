// The derived track (OSM centreline resampled every 10 m + Copernicus heights) offered under ODbL
// (docs/data-sources.md, ADR 0018). Built only with RACECRAFT_EXPERIMENTS=1.
import type { APIRoute, GetStaticPaths } from 'astro';
import type { ReliefPage } from '../../../application/build-relief-page.ts';
import { COPERNICUS_LIABILITY, COPERNICUS_NOTICE, DBCL_URL, ODBL_NOTE_URL, ODBL_URL, OSM_NOTICE } from '../../../lib/attributions.ts';
import { reliefPages } from '../../../lib/experiments.ts';

export const getStaticPaths = (async () => (await reliefPages()).map(({ slug, page }) => ({ params: { slug }, props: { page } }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ page: ReliefPage }> = ({ props }) => {
  const { page } = props;
  const { relief, meta } = page;
  const body = {
    description: `${meta.circuitName}: centreline from OpenStreetMap way ${meta.centreline.wayId}, resampled every ${relief.stepM} m, with heights from ${meta.elevation.source} (smoothed, low precision: a 30 m surface model).`,
    license: 'ODbL-1.0',
    licenseUrl: ODBL_URL,
    contentsLicenseUrl: DBCL_URL,
    licenseNote: ODBL_NOTE_URL,
    attribution: [OSM_NOTICE, COPERNICUS_NOTICE, COPERNICUS_LIABILITY],
    sources: { openStreetMapWay: meta.centreline.wayId, copernicusTile: meta.elevation.tile },
    generatedAt: meta.generatedAtIso,
    lengthM: relief.lengthM,
    direction: relief.direction,
    points: { distanceM: relief.distanceM, latitude: relief.latitude, longitude: relief.longitude, elevationM: relief.elevationM },
  };
  return new Response(`${JSON.stringify(body)}\n`, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
