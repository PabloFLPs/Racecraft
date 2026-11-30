// Nearest rain to a point, read from RainViewer's radar tiles (ADR 0024 revision 4). The free tier serves
// only the "Universal Blue" colour scheme, so a pixel's colour is turned back into reflectivity (dBZ) by
// the nearest entry of RainViewer's published colour table (rainviewer_api_colors_table.csv; "smooth"
// tiles blend neighbouring colours, hence nearest, not exact). Rain = at least 20 dBZ (about 0.6 mm/h by
// Marshall–Palmer); weaker, translucent echoes are often drizzle or clutter and are ignored.

import { project, TILE_PX } from './radar-window.ts';

/** Universal Blue, dBZ 15–65 (opaque): [dBZ, r, g, b]. Below 15 the scheme is translucent grey-beige. */
const UNIVERSAL_BLUE: readonly (readonly [number, number, number, number])[] = [
  [-10, 0x63, 0x61, 0x59], [0, 0x82, 0x7b, 0x69], [5, 0x92, 0x88, 0x71], [10, 0xce, 0xc0, 0x87], [14, 0xde, 0xd0, 0x97],
  [15, 0x88, 0xdd, 0xee], [16, 0x6c, 0xd1, 0xeb], [17, 0x51, 0xc5, 0xe8], [18, 0x36, 0xba, 0xe5], [19, 0x1b, 0xae, 0xe2],
  [20, 0x00, 0xa3, 0xe0], [21, 0x00, 0x9a, 0xd5], [22, 0x00, 0x91, 0xca], [23, 0x00, 0x88, 0xbf], [24, 0x00, 0x7f, 0xb4],
  [25, 0x00, 0x77, 0xaa], [26, 0x00, 0x70, 0xa3], [27, 0x00, 0x69, 0x9c], [28, 0x00, 0x62, 0x95], [29, 0x00, 0x5b, 0x8e],
  [30, 0x00, 0x55, 0x88], [31, 0x00, 0x51, 0x80], [32, 0x00, 0x4e, 0x78], [33, 0x00, 0x4a, 0x70], [34, 0x00, 0x47, 0x68],
  [35, 0xff, 0xee, 0x00], [36, 0xff, 0xe0, 0x00], [37, 0xff, 0xd2, 0x00], [38, 0xff, 0xc5, 0x00], [39, 0xff, 0xb7, 0x00],
  [40, 0xff, 0xaa, 0x00], [41, 0xff, 0x9f, 0x00], [42, 0xff, 0x95, 0x00], [43, 0xff, 0x8b, 0x00], [44, 0xff, 0x81, 0x00],
  [45, 0xff, 0x44, 0x00], [46, 0xf2, 0x36, 0x00], [47, 0xe6, 0x28, 0x00], [48, 0xd9, 0x1b, 0x00], [49, 0xcd, 0x0d, 0x00],
  [50, 0xc1, 0x00, 0x00], [51, 0xa8, 0x00, 0x00], [52, 0x8f, 0x00, 0x00], [53, 0x76, 0x00, 0x00], [54, 0x5d, 0x00, 0x00],
  [55, 0xff, 0xaa, 0xff], [57, 0xff, 0x95, 0xff], [60, 0xff, 0x77, 0xff], [62, 0xff, 0x62, 0xff], [64, 0xff, 0x4e, 0xff],
  [65, 0xff, 0xff, 0xff],
];

export const RAIN_DBZ = 20;

/** A pixel's colour → dBZ (nearest table colour), or null for a transparent pixel. */
export function universalBlueDbz(r: number, g: number, b: number, a: number): number | null {
  if (a === 0) return null;
  let best = UNIVERSAL_BLUE[0] as readonly [number, number, number, number];
  let bestDistance = Infinity;
  for (const entry of UNIVERSAL_BLUE) {
    const distance = (entry[1] - r) ** 2 + (entry[2] - g) ** 2 + (entry[3] - b) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = entry;
    }
  }
  // Translucent pixels are the weak end of the scale (alpha grows with dBZ up to 14).
  return a < 200 ? Math.min(best[0], 14) : best[0];
}

export type RainIntensity = 'light' | 'moderate' | 'heavy' | 'violent';
/** The colour bands of the scale: blue, yellow-orange, red, pink. */
export const rainIntensity = (dbz: number): RainIntensity => (dbz >= 55 ? 'violent' : dbz >= 45 ? 'heavy' : dbz >= 35 ? 'moderate' : 'light');

const R_KM = 6371.0088;
const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** Great-circle distance (km) and initial bearing (degrees from north) from a to b. */
export function distanceBearing(aLat: number, aLon: number, bLat: number, bLon: number): { readonly km: number; readonly bearingDeg: number } {
  const φ1 = rad(aLat), φ2 = rad(bLat), Δφ = rad(bLat - aLat), Δλ = rad(bLon - aLon);
  const h = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const km = 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return { km, bearingDeg: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 };
}

/** World pixel at `zoom` → latitude/longitude (inverse of `project`). */
export function unproject(x: number, y: number, zoom: number): { readonly latitude: number; readonly longitude: number } {
  const size = TILE_PX * 2 ** zoom;
  const longitude = (x / size) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / size;
  return { latitude: (180 / Math.PI) * Math.atan(Math.sinh(n)), longitude };
}

export interface TileRef { readonly x: number; readonly y: number }
/** The tiles at `zoom` that cover a circle of `radiusKm` around a point. */
export function tilesAround(latitude: number, longitude: number, radiusKm: number, zoom: number): TileRef[] {
  const kmPerPx = (156_543.033_928 * Math.cos(rad(latitude))) / 2 ** zoom / 1000;
  const centre = project(latitude, longitude, zoom);
  const r = radiusKm / kmPerPx;
  const x0 = Math.floor((centre.x - r) / TILE_PX), x1 = Math.floor((centre.x + r) / TILE_PX);
  const y0 = Math.floor((centre.y - r) / TILE_PX), y1 = Math.floor((centre.y + r) / TILE_PX);
  const tiles: TileRef[] = [];
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) tiles.push({ x, y });
  return tiles;
}

export interface TilePixels extends TileRef {
  /** RGBA, row by row, TILE_PX × TILE_PX (ImageData.data). */
  readonly rgba: ArrayLike<number>;
}

export interface NearestRain {
  readonly km: number;
  readonly bearingDeg: number;
  readonly dbz: number;
  readonly latitude: number;
  readonly longitude: number;
}

/** The nearest pixel at or above `minDbz` within `radiusKm`, or null. Colours are decoded once each. */
export function nearestRain(tiles: readonly TilePixels[], zoom: number, latitude: number, longitude: number, radiusKm: number, minDbz = RAIN_DBZ): NearestRain | null {
  const cache = new Map<number, number | null>();
  let best: NearestRain | null = null;
  for (const tile of tiles) {
    for (let py = 0; py < TILE_PX; py += 1) {
      for (let px = 0; px < TILE_PX; px += 1) {
        const i = (py * TILE_PX + px) * 4;
        const a = tile.rgba[i + 3] ?? 0;
        if (a === 0) continue;
        const r = tile.rgba[i] ?? 0, g = tile.rgba[i + 1] ?? 0, b = tile.rgba[i + 2] ?? 0;
        const key = ((r * 256 + g) * 256 + b) * 256 + a;
        let dbz = cache.get(key);
        if (dbz === undefined) {
          dbz = universalBlueDbz(r, g, b, a);
          cache.set(key, dbz);
        }
        if (dbz === null || dbz < minDbz) continue;
        const at = unproject(tile.x * TILE_PX + px + 0.5, tile.y * TILE_PX + py + 0.5, zoom);
        const { km, bearingDeg } = distanceBearing(latitude, longitude, at.latitude, at.longitude);
        if (km <= radiusKm && (best === null || km < best.km)) best = { km, bearingDeg, dbz, latitude: at.latitude, longitude: at.longitude };
      }
    }
  }
  return best;
}
