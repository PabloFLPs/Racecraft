// The window of web-map tiles around a point (ADR 0024, proposed): which tiles to draw, where they sit,
// and how far a kilometre is, in the same pixel space as the tiles (Web Mercator, 256 px tiles).

export interface RadarWindow {
  readonly zoom: number;
  /** The centre in world pixels at this zoom. */
  readonly centreX: number;
  readonly centreY: number;
  /** Half the window's side, in world pixels. */
  readonly radiusPx: number;
  readonly kmPerPx: number;
  readonly tiles: readonly { readonly x: number; readonly y: number; readonly left: number; readonly top: number }[];
}

export const TILE_PX = 256;
const EARTH_M_PER_PX_Z0 = 156_543.033_928; // equator, 256 px tiles

/** Latitude/longitude → world pixels at `zoom` (Web Mercator). */
export function project(latitude: number, longitude: number, zoom: number): { readonly x: number; readonly y: number } {
  const size = TILE_PX * 2 ** zoom;
  const sin = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

export const kmPerPixel = (latitude: number, zoom: number): number => (EARTH_M_PER_PX_Z0 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom / 1000;

/** Every tile that touches a square of `radiusKm` around the point. */
export function radarWindow(latitude: number, longitude: number, zoom: number, radiusKm: number): RadarWindow {
  const centre = project(latitude, longitude, zoom);
  const kmPerPx = kmPerPixel(latitude, zoom);
  const radiusPx = radiusKm / kmPerPx;
  const tiles: { x: number; y: number; left: number; top: number }[] = [];
  for (let x = Math.floor((centre.x - radiusPx) / TILE_PX); x <= Math.floor((centre.x + radiusPx) / TILE_PX); x++) {
    for (let y = Math.floor((centre.y - radiusPx) / TILE_PX); y <= Math.floor((centre.y + radiusPx) / TILE_PX); y++) {
      tiles.push({ x, y, left: x * TILE_PX, top: y * TILE_PX });
    }
  }
  return { zoom, centreX: centre.x, centreY: centre.y, radiusPx, kmPerPx, tiles };
}
