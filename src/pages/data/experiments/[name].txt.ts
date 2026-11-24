// LICENSE-ODbL note served beside the derived track files (docs/data-sources.md). Experiments only.
import type { APIRoute, GetStaticPaths } from 'astro';
import { COPERNICUS_LIABILITY, COPERNICUS_NOTICE, DBCL_URL, ODBL_URL, OSM_COPYRIGHT_URL, OSM_NOTICE, trackFileUrl } from '../../../lib/attributions.ts';
import { reliefPages } from '../../../lib/experiments.ts';

export const getStaticPaths = (async () => {
  const pages = await reliefPages();
  return pages.length === 0 ? [] : [{ params: { name: 'LICENSE-ODbL' }, props: { files: pages.map(({ slug }) => trackFileUrl(slug)) } }];
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ files: readonly string[] }> = ({ props }) => {
  const text = [
    `The files ${props.files.join(', ')} are made available under the Open Database License: ${ODBL_URL}.`,
    `Any rights in individual contents of the database are licensed under the Database Contents License: ${DBCL_URL}.`,
    '',
    `They contain data from OpenStreetMap, ${OSM_NOTICE} (${OSM_COPYRIGHT_URL}), available under the ODbL.`,
    '',
    `Their heights were ${COPERNICUS_NOTICE}.`,
    COPERNICUS_LIABILITY,
    '',
    'Racecraft treats each file as a Derivative Database of OpenStreetMap (an OSM line resampled every 10 m plus terrain heights).',
    'The rest of Racecraft is not covered by this licence.',
  ].join('\n');
  return new Response(`${text}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
