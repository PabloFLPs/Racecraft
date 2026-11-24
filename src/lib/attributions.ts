// Notices that must appear verbatim (docs/data-sources.md). Not translated: the licences fix the wording.

/** Copernicus DEM licence, Art. 6 (b): data adapted or modified. */
export const COPERNICUS_NOTICE = 'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved';
/** Copernicus DEM licence, Art. 6 (c). */
export const COPERNICUS_LIABILITY = 'The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.';
export const OSM_NOTICE = '© OpenStreetMap contributors';
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
export const ODBL_URL = 'https://opendatacommons.org/licenses/odbl/1-0/';
export const DBCL_URL = 'https://opendatacommons.org/licenses/dbcl/1-0/';

export const trackFileUrl = (slug: string): string => `/data/experiments/${slug}-track.json`;
export const ODBL_NOTE_URL = '/data/experiments/LICENSE-ODbL.txt';
